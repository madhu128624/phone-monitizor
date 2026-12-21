-- ============================================================================
-- PHONE MONITIZOR — Remove Obsolete Screen-Sharing Schema, Fields & Logic
-- Focuses the platform strictly on:
--   1. Remote Camera Assistance (with explicit consent & OS indicators)
--   2. Live Location Sharing (with ongoing/timed/one-time owner control)
-- ============================================================================

-- 1. Clean any legacy screen_share records before tightening constraints
delete from public.monitoring_sessions where session_type = 'screen_share';
delete from public.session_requests where session_type = 'screen_share';
delete from public.device_permissions where feature = 'screen_share';
delete from public.activity_logs
where event_type in (
  'screen_session_requested',
  'screen_session_started',
  'screen_session_ended',
  'screen_session_declined'
);

update public.device_pairings
set requested_permissions = array_remove(requested_permissions, 'screen_share')
where 'screen_share' = any(requested_permissions);

-- Ensure no pairing ends up with an empty permission list after cleanup
update public.device_pairings
set requested_permissions = array['location', 'camera', 'notifications']
where requested_permissions is null or array_length(requested_permissions, 1) is null;

-- 2. Drop obsolete column from notification_preferences
alter table public.notification_preferences
  drop column if exists screen_share_requests;

-- 3. Update default permissions for new pairing codes
alter table public.device_pairings
  alter column requested_permissions
  set default array['location', 'camera', 'notifications'];

-- 4. Replace CHECK constraints on device_permissions, session_requests,
--    monitoring_sessions, and activity_logs idempotently
do $$
declare
  v_con record;
begin
  for v_con in
    select c.conname, t.relname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and c.contype = 'c'
      and (
        (t.relname = 'device_permissions' and pg_get_constraintdef(c.oid) like '%screen_share%')
        or (t.relname = 'session_requests' and pg_get_constraintdef(c.oid) like '%screen_share%')
        or (t.relname = 'monitoring_sessions' and pg_get_constraintdef(c.oid) like '%screen_share%')
        or (t.relname = 'activity_logs' and pg_get_constraintdef(c.oid) like '%screen_session%')
      )
  loop
    execute format('alter table public.%I drop constraint if exists %I', v_con.relname, v_con.conname);
  end loop;
end;
$$;

alter table public.device_permissions
  add constraint device_permissions_feature_check
  check (feature in ('location', 'camera', 'notifications'));

alter table public.session_requests
  add constraint session_requests_session_type_check
  check (session_type in ('camera', 'location'));

alter table public.monitoring_sessions
  add constraint monitoring_sessions_session_type_check
  check (session_type in ('camera', 'location'));

alter table public.activity_logs
  add constraint activity_logs_event_type_check
  check (
    event_type in (
      'account_login',
      'account_logout',
      'pairing_created',
      'pairing_approved',
      'pairing_declined',
      'pairing_revoked',
      'device_registered',
      'device_disconnected',
      'permission_granted',
      'permission_revoked',
      'location_sharing_started',
      'location_sharing_stopped',
      'location_shared_once',
      'camera_session_requested',
      'camera_session_started',
      'camera_session_ended',
      'camera_session_declined'
    )
  );

-- 5. Update trigger & RPC functions without screen_share references
create or replace function private.on_permission_revoked()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.is_granted = true and new.is_granted = false then
    if new.feature in ('camera', 'location') then
      update public.monitoring_sessions
      set status = 'revoked',
          ended_at = timezone('utc', now()),
          ended_by = auth.uid(),
          end_reason = format('%s permission revoked by device owner', new.feature),
          duration_seconds = greatest(0, floor(extract(epoch from (timezone('utc', now()) - started_at)))::integer)
      where device_id = new.device_id
        and session_type = new.feature
        and status in ('approved', 'active');

      update public.session_requests
      set status = 'revoked',
          responded_at = timezone('utc', now())
      where device_id = new.device_id
        and session_type = new.feature
        and status = 'pending';
    end if;

    if new.feature = 'location' then
      update public.devices
      set location_sharing_mode = 'off',
          location_sharing_expires_at = null
      where id = new.device_id;
    end if;
  end if;
  return new;
end;
$$;

drop function if exists public.create_pairing_code(text[], integer);

create or replace function public.create_pairing_code(
  p_requested_permissions text[] default array['location', 'camera', 'notifications'],
  p_expires_in_minutes integer default 129600
)
returns public.device_pairings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_code text;
  v_attempt integer := 0;
  v_clean_perms text[];
  v_ttl_minutes integer;
  v_result public.device_pairings;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select role into v_role from public.profiles where id = v_uid;
  if v_role <> 'parent' then
    raise exception 'Only parent accounts can generate pairing invitations.';
  end if;

  v_ttl_minutes := least(greatest(coalesce(p_expires_in_minutes, 129600), 10), 525600);

  select array_agg(distinct p) into v_clean_perms
  from unnest(coalesce(p_requested_permissions, array[]::text[])) as p
  where p in ('location', 'camera', 'notifications');

  if v_clean_perms is null or array_length(v_clean_perms, 1) = 0 then
    raise exception 'Select at least one valid permission to request.';
  end if;

  loop
    v_attempt := v_attempt + 1;
    v_bytes := extensions.gen_random_bytes(8);
    v_code := '';
    for i in 0..7 loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % length(v_alphabet)) + 1, 1);
    end loop;

    exit when not exists (select 1 from public.device_pairings where pairing_code = v_code);
    if v_attempt >= 10 then
      raise exception 'Could not allocate a unique pairing code. Please try again.';
    end if;
  end loop;

  insert into public.device_pairings (parent_id, pairing_code, requested_permissions, status, expires_at)
  values (v_uid, v_code, v_clean_perms, 'pending', timezone('utc', now()) + make_interval(mins => v_ttl_minutes))
  returning * into v_result;

  insert into public.activity_logs (actor_id, parent_id, event_type, summary, authorization_status, metadata)
  values (
    v_uid,
    v_uid,
    'pairing_created',
    format('Created a pairing invitation valid for %s minute(s).', v_ttl_minutes),
    'pending',
    jsonb_build_object('requested_permissions', v_clean_perms, 'expires_at', v_result.expires_at, 'ttl_minutes', v_ttl_minutes)
  );

  return v_result;
end;
$$;

create or replace function public.redeem_pairing_code(
  p_pairing_code text,
  p_device_name text,
  p_platform text,
  p_os_version text default null,
  p_app_version text default null,
  p_granted_permissions text[] default array[]::text[]
)
returns public.devices
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_pairing_code, ''), '[\s-]', '', 'g'));
  v_pairing public.device_pairings;
  v_device public.devices;
  v_feat text;
  v_granted boolean;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  if p_platform not in ('android', 'ios', 'windows', 'macos', 'web') then
    raise exception 'Unsupported device platform.';
  end if;

  select * into v_pairing
  from public.device_pairings
  where pairing_code = v_code
  for update;

  if not found then
    raise exception 'Pairing code not found.';
  end if;

  if v_pairing.status <> 'pending' then
    raise exception 'This pairing code has already been used or revoked.';
  end if;

  if v_pairing.expires_at <= timezone('utc', now()) then
    update public.device_pairings set status = 'expired' where id = v_pairing.id;
    raise exception 'This pairing code has expired. Request a new code.';
  end if;

  if v_pairing.parent_id = v_uid then
    raise exception 'A parent account cannot pair with itself as a child device.';
  end if;

  insert into public.devices (owner_id, parent_id, name, platform, os_version, app_version, is_online, last_active_at)
  values (v_uid, v_pairing.parent_id, left(trim(p_device_name), 60), p_platform, p_os_version, p_app_version, true, timezone('utc', now()))
  returning * into v_device;

  foreach v_feat in array array['location', 'camera', 'notifications'] loop
    v_granted := v_feat = any(coalesce(p_granted_permissions, array[]::text[]))
      and v_feat = any(v_pairing.requested_permissions);

    insert into public.device_permissions (device_id, feature, is_granted, grant_mode, granted_at)
    values (
      v_device.id,
      v_feat,
      v_granted,
      case when v_granted and v_feat in ('location', 'notifications') then 'ongoing'
           when v_granted then 'session_only'
           else 'disabled' end,
      case when v_granted then timezone('utc', now()) else null end
    );
  end loop;

  update public.device_pairings
  set status = 'approved',
      child_device_id = v_device.id,
      child_user_id = v_uid,
      approved_at = timezone('utc', now())
  where id = v_pairing.id;

  insert into public.activity_logs (actor_id, parent_id, device_id, device_name, event_type, summary, authorization_status, metadata)
  values (
    v_uid,
    v_pairing.parent_id,
    v_device.id,
    v_device.name,
    'pairing_approved',
    format('Device "%s" approved pairing with selected permissions.', v_device.name),
    'authorized',
    jsonb_build_object('granted_permissions', coalesce(p_granted_permissions, array[]::text[]), 'platform', p_platform)
  );

  return v_device;
end;
$$;

create or replace function public.respond_session_request(
  p_request_id uuid,
  p_decision text
)
returns public.monitoring_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_req public.session_requests;
  v_device_name text;
  v_session public.monitoring_sessions;
  v_event text;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  if p_decision not in ('approve', 'decline') then
    raise exception 'Decision must be approve or decline.';
  end if;

  select * into v_req
  from public.session_requests
  where id = p_request_id
  for update;

  if not found or v_req.child_user_id <> v_uid then
    raise exception 'Session request not found or not authorized.';
  end if;

  if v_req.status <> 'pending' then
    raise exception 'Session request is no longer pending.';
  end if;

  if v_req.expires_at <= timezone('utc', now()) then
    update public.session_requests set status = 'expired' where id = v_req.id;
    raise exception 'Session request has expired.';
  end if;

  select name into v_device_name from public.devices where id = v_req.device_id;

  if p_decision = 'decline' then
    update public.session_requests
    set status = 'declined', responded_at = timezone('utc', now())
    where id = v_req.id;

    v_event := case v_req.session_type
      when 'camera' then 'camera_session_declined'
      else 'location_sharing_stopped'
    end;

    insert into public.activity_logs (actor_id, parent_id, device_id, device_name, event_type, summary, authorization_status)
    values (v_uid, v_req.parent_id, v_req.device_id, v_device_name, v_event, format('Declined %s request on %s.', v_req.session_type, v_device_name), 'declined');

    return null;
  end if;

  update public.session_requests
  set status = 'approved', responded_at = timezone('utc', now())
  where id = v_req.id;

  insert into public.monitoring_sessions (request_id, parent_id, device_id, child_user_id, session_type, status, camera_facing, started_at)
  values (v_req.id, v_req.parent_id, v_req.device_id, v_uid, v_req.session_type, 'active', v_req.camera_facing, timezone('utc', now()))
  returning * into v_session;

  v_event := case v_req.session_type
    when 'camera' then 'camera_session_started'
    else 'location_sharing_started'
  end;

  insert into public.activity_logs (actor_id, parent_id, device_id, device_name, event_type, summary, authorization_status, metadata)
  values (
    v_uid,
    v_req.parent_id,
    v_req.device_id,
    v_device_name,
    v_event,
    format('Approved %s session on %s (%sm max).', v_req.session_type, v_device_name, v_req.requested_duration_minutes),
    'authorized',
    jsonb_build_object('session_id', v_session.id, 'duration_minutes', v_req.requested_duration_minutes)
  );

  return v_session;
end;
$$;

create or replace function public.stop_monitoring_session(
  p_session_id uuid,
  p_reason text default 'Stopped by user'
)
returns public.monitoring_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_session public.monitoring_sessions;
  v_device_name text;
  v_dur integer;
  v_event text;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_session
  from public.monitoring_sessions
  where id = p_session_id
  for update;

  if not found or (v_session.parent_id <> v_uid and v_session.child_user_id <> v_uid) then
    raise exception 'Session not found or access denied.';
  end if;

  if v_session.status in ('ended', 'revoked', 'expired') then
    return v_session;
  end if;

  v_dur := greatest(0, floor(extract(epoch from (timezone('utc', now()) - v_session.started_at)))::integer);

  update public.monitoring_sessions
  set status = case when v_session.child_user_id = v_uid then 'revoked' else 'ended' end,
      ended_at = timezone('utc', now()),
      ended_by = v_uid,
      end_reason = left(coalesce(nullif(trim(p_reason), ''), 'Stopped by user'), 120),
      duration_seconds = v_dur
  where id = v_session.id
  returning * into v_session;

  select name into v_device_name from public.devices where id = v_session.device_id;

  v_event := case v_session.session_type
    when 'camera' then 'camera_session_ended'
    else 'location_sharing_stopped'
  end;

  insert into public.activity_logs (actor_id, parent_id, device_id, device_name, event_type, summary, authorization_status, duration_seconds)
  values (
    v_uid,
    v_session.parent_id,
    v_session.device_id,
    v_device_name,
    v_event,
    format('Ended %s session on %s.', v_session.session_type, v_device_name),
    case when v_session.child_user_id = v_uid then 'revoked' else 'authorized' end,
    v_dur
  );

  return v_session;
end;
$$;

revoke execute on function public.create_pairing_code(text[], integer) from public, anon;
grant execute on function public.create_pairing_code(text[], integer) to authenticated;
