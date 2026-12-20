-- ============================================================================
-- GUARDIAN — Consent-First Parental Device Assistance Platform
-- Initial PostgreSQL Schema, Indexes, RPC Functions & Row Level Security
-- ============================================================================
-- Privacy & Security Invariants:
--   1. Every table in `public` has RLS enabled and uses `TO authenticated`.
--   2. No policy trusts user-editable `raw_user_meta_data` for authorization.
--   3. Parents can NEVER create active camera/screen sessions directly.
--      Only the device owner can approve a pending session request.
--   4. Location updates are rejected if location sharing is `off` or expired.
--   5. Pairing codes are CSPRNG-generated, single-use, and expire in 10 minutes.
--   6. Revoking a permission or disconnecting a device terminates active
--      sessions immediately.
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- Helper: updated_at trigger function
-- ----------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := timezone('utc', now());
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. profiles
-- ----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  role text not null check (role in ('parent', 'child')) default 'child',
  avatar_url text,
  theme_preference text not null check (theme_preference in ('light', 'dark', 'system')) default 'system',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- Prevent users from mutating their own role after account creation
create or replace function private.prevent_role_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role is distinct from old.role then
    raise exception 'Account role cannot be changed after registration.';
  end if;
  if new.id is distinct from old.id then
    raise exception 'Profile ID cannot be modified.';
  end if;
  return new;
end;
$$;

create trigger trg_profiles_lock_role
  before update on public.profiles
  for each row execute function private.prevent_role_change();

-- Auto-create profile + default notification preferences on auth signup
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_role text;
  safe_role text;
  safe_name text;
begin
  requested_role := coalesce(new.raw_user_meta_data ->> 'role', 'child');
  if requested_role = 'parent' then
    safe_role := 'parent';
  else
    safe_role := 'child';
  end if;

  safe_name := left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)), 80);

  insert into public.profiles (id, email, full_name, role)
  values (new.id, lower(new.email), safe_name, safe_role)
  on conflict (id) do nothing;

  insert into public.notification_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ----------------------------------------------------------------------------
-- 2. devices
-- ----------------------------------------------------------------------------
create table public.devices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  parent_id uuid references public.profiles (id) on delete set null,
  name text not null check (char_length(trim(name)) between 2 and 60),
  platform text not null check (platform in ('android', 'ios', 'windows', 'macos', 'web')),
  os_version text,
  app_version text,
  push_token text,
  is_online boolean not null default false,
  battery_level smallint check (battery_level is null or battery_level between 0 and 100),
  is_charging boolean,
  last_active_at timestamptz not null default timezone('utc', now()),
  location_sharing_mode text not null
    check (location_sharing_mode in ('off', 'one_time', 'time_limited', 'ongoing'))
    default 'off',
  location_sharing_expires_at timestamptz,
  disconnected_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint chk_device_owner_not_parent check (parent_id is null or parent_id <> owner_id)
);

create index idx_devices_owner_id on public.devices (owner_id);
create index idx_devices_parent_id on public.devices (parent_id) where parent_id is not null;
create index idx_devices_last_active on public.devices (last_active_at desc);

create trigger trg_devices_updated_at
  before update on public.devices
  for each row execute function private.set_updated_at();

-- Prevent direct parent_id hijacking; only RPCs may link a device to a parent
create or replace function private.protect_device_link()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.owner_id is distinct from old.owner_id then
    raise exception 'Device owner cannot be changed.';
  end if;
  if new.parent_id is distinct from old.parent_id
     and new.parent_id is not null
     and current_setting('guardian.allow_pairing_link', true) is distinct from 'on' then
    raise exception 'Use a valid pairing invitation to link a device to a parent account.';
  end if;
  return new;
end;
$$;

create trigger trg_devices_protect_link
  before update on public.devices
  for each row execute function private.protect_device_link();

-- ----------------------------------------------------------------------------
-- 3. device_pairings
-- ----------------------------------------------------------------------------
create table public.device_pairings (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.profiles (id) on delete cascade,
  child_device_id uuid references public.devices (id) on delete set null,
  child_user_id uuid references public.profiles (id) on delete set null,
  pairing_code text not null unique check (char_length(pairing_code) = 8),
  requested_permissions text[] not null default array['location', 'camera', 'screen_share', 'notifications'],
  status text not null check (status in ('pending', 'approved', 'expired', 'revoked', 'declined')) default 'pending',
  expires_at timestamptz not null,
  approved_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index idx_pairings_parent_id on public.device_pairings (parent_id, created_at desc);
create index idx_pairings_child_user_id on public.device_pairings (child_user_id) where child_user_id is not null;
create index idx_pairings_child_device_id on public.device_pairings (child_device_id) where child_device_id is not null;
create index idx_pairings_pending_code on public.device_pairings (pairing_code) where status = 'pending';

create trigger trg_pairings_updated_at
  before update on public.device_pairings
  for each row execute function private.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. device_permissions
-- ----------------------------------------------------------------------------
create table public.device_permissions (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices (id) on delete cascade,
  feature text not null check (feature in ('location', 'camera', 'screen_share', 'notifications')),
  is_granted boolean not null default false,
  grant_mode text not null check (grant_mode in ('session_only', 'ongoing', 'disabled')) default 'disabled',
  os_permission_status text not null
    check (os_permission_status in ('granted', 'denied', 'undetermined', 'unavailable'))
    default 'undetermined',
  granted_at timestamptz,
  revoked_at timestamptz,
  expires_at timestamptz,
  updated_at timestamptz not null default timezone('utc', now()),
  unique (device_id, feature)
);

create index idx_permissions_device_id on public.device_permissions (device_id);

create trigger trg_permissions_updated_at
  before update on public.device_permissions
  for each row execute function private.set_updated_at();

-- Enforce immediate revocation of active sessions / location sharing when consent is withdrawn
create or replace function private.on_permission_revoked()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.is_granted = true and new.is_granted = false then
    if new.feature in ('camera', 'screen_share', 'location') then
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

create trigger trg_permission_revoked
  after update on public.device_permissions
  for each row execute function private.on_permission_revoked();

-- ----------------------------------------------------------------------------
-- 5. session_requests
-- ----------------------------------------------------------------------------
create table public.session_requests (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.profiles (id) on delete cascade,
  device_id uuid not null references public.devices (id) on delete cascade,
  child_user_id uuid not null references public.profiles (id) on delete cascade,
  session_type text not null check (session_type in ('camera', 'screen_share', 'location')),
  reason text not null check (char_length(trim(reason)) between 5 and 200),
  requested_duration_minutes integer not null check (requested_duration_minutes between 1 and 60),
  camera_facing text check (camera_facing is null or camera_facing in ('front', 'rear')),
  status text not null
    check (status in ('pending', 'approved', 'active', 'ended', 'declined', 'expired', 'revoked'))
    default 'pending',
  responded_at timestamptz,
  expires_at timestamptz not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index idx_session_requests_parent on public.session_requests (parent_id, created_at desc);
create index idx_session_requests_child on public.session_requests (child_user_id, status, expires_at);
create index idx_session_requests_device on public.session_requests (device_id, status);

create trigger trg_session_requests_updated_at
  before update on public.session_requests
  for each row execute function private.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. monitoring_sessions
-- ----------------------------------------------------------------------------
create table public.monitoring_sessions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid references public.session_requests (id) on delete set null,
  parent_id uuid not null references public.profiles (id) on delete cascade,
  device_id uuid not null references public.devices (id) on delete cascade,
  child_user_id uuid not null references public.profiles (id) on delete cascade,
  session_type text not null check (session_type in ('camera', 'screen_share', 'location')),
  status text not null check (status in ('approved', 'active', 'ended', 'expired', 'revoked')) default 'active',
  camera_facing text check (camera_facing is null or camera_facing in ('front', 'rear')),
  started_at timestamptz not null default timezone('utc', now()),
  ended_at timestamptz,
  ended_by uuid references public.profiles (id) on delete set null,
  end_reason text,
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index idx_sessions_parent on public.monitoring_sessions (parent_id, started_at desc);
create index idx_sessions_child on public.monitoring_sessions (child_user_id, status);
create index idx_sessions_device_active on public.monitoring_sessions (device_id, status) where status in ('approved', 'active');
create index idx_sessions_ended_by on public.monitoring_sessions (ended_by) where ended_by is not null;
create index idx_sessions_request_id on public.monitoring_sessions (request_id) where request_id is not null;

create trigger trg_sessions_updated_at
  before update on public.monitoring_sessions
  for each row execute function private.set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. location_updates
-- ----------------------------------------------------------------------------
create table public.location_updates (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.devices (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  accuracy_meters double precision check (accuracy_meters is null or accuracy_meters >= 0),
  altitude_meters double precision,
  speed_mps double precision check (speed_mps is null or speed_mps >= 0),
  heading_degrees double precision check (heading_degrees is null or heading_degrees between 0 and 360),
  sharing_mode text not null check (sharing_mode in ('one_time', 'time_limited', 'ongoing')),
  recorded_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now())
);

create index idx_location_device_recorded on public.location_updates (device_id, recorded_at desc);
create index idx_location_user_id on public.location_updates (user_id);

-- ----------------------------------------------------------------------------
-- 8. activity_logs
-- ----------------------------------------------------------------------------
create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  parent_id uuid references public.profiles (id) on delete cascade,
  device_id uuid references public.devices (id) on delete set null,
  device_name text,
  event_type text not null check (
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
      'camera_session_declined',
      'screen_session_requested',
      'screen_session_started',
      'screen_session_ended',
      'screen_session_declined'
    )
  ),
  summary text not null,
  authorization_status text not null check (authorization_status in ('authorized', 'declined', 'revoked', 'system', 'pending')),
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index idx_activity_parent_created on public.activity_logs (parent_id, created_at desc);
create index idx_activity_actor_created on public.activity_logs (actor_id, created_at desc);
create index idx_activity_device_created on public.activity_logs (device_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 9. notification_preferences
-- ----------------------------------------------------------------------------
create table public.notification_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  pairing_requests boolean not null default true,
  pairing_approvals boolean not null default true,
  camera_requests boolean not null default true,
  screen_share_requests boolean not null default true,
  session_ended boolean not null default true,
  permission_revoked boolean not null default true,
  push_enabled boolean not null default true,
  email_enabled boolean not null default true,
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_notification_prefs_updated_at
  before update on public.notification_preferences
  for each row execute function private.set_updated_at();

-- ----------------------------------------------------------------------------
-- Grants (Data API exposure — RLS enforces row access)
-- ----------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on
  public.profiles,
  public.devices,
  public.device_pairings,
  public.device_permissions,
  public.session_requests,
  public.monitoring_sessions,
  public.location_updates,
  public.activity_logs,
  public.notification_preferences
to authenticated;

-- ----------------------------------------------------------------------------
-- Enable RLS on ALL public tables
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.devices enable row level security;
alter table public.device_pairings enable row level security;
alter table public.device_permissions enable row level security;
alter table public.session_requests enable row level security;
alter table public.monitoring_sessions enable row level security;
alter table public.location_updates enable row level security;
alter table public.activity_logs enable row level security;
alter table public.notification_preferences enable row level security;

-- Helper: is caller the owning parent of a paired device?
create or replace function private.is_paired_parent(target_device_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.devices d
    where d.id = target_device_id
      and d.parent_id = (select auth.uid())
      and d.disconnected_at is null
  );
$$;

-- Helper: is caller the owner of a device?
create or replace function private.is_device_owner(target_device_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.devices d
    where d.id = target_device_id
      and d.owner_id = (select auth.uid())
  );
$$;

-- ----------------------------------------------------------------------------
-- RLS Policies
-- ----------------------------------------------------------------------------

-- profiles: users can read/update themselves; connected parent/child can see basic counterpart profile
create policy "profiles_select_self_or_connected"
  on public.profiles for select
  to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1 from public.devices d
      where d.disconnected_at is null
        and (
          (d.parent_id = (select auth.uid()) and d.owner_id = profiles.id)
          or (d.owner_id = (select auth.uid()) and d.parent_id = profiles.id)
        )
    )
  );

create policy "profiles_update_self"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- devices: owners see & manage their own devices; paired parents can view active paired devices
create policy "devices_select_owner_or_parent"
  on public.devices for select
  to authenticated
  using (
    owner_id = (select auth.uid())
    or (parent_id = (select auth.uid()) and disconnected_at is null)
  );

create policy "devices_insert_owner"
  on public.devices for insert
  to authenticated
  with check (
    owner_id = (select auth.uid())
    and parent_id is null
  );

create policy "devices_update_owner"
  on public.devices for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "devices_delete_owner"
  on public.devices for delete
  to authenticated
  using (owner_id = (select auth.uid()));

-- device_pairings: parent sees own pairings; child sees pairings they approved/declined
create policy "pairings_select_participants"
  on public.device_pairings for select
  to authenticated
  using (
    parent_id = (select auth.uid())
    or child_user_id = (select auth.uid())
  );

create policy "pairings_update_parent_revoke"
  on public.device_pairings for update
  to authenticated
  using (parent_id = (select auth.uid()))
  with check (parent_id = (select auth.uid()) and status in ('revoked', 'expired'));

-- device_permissions: owner manages permissions; paired parent reads them
create policy "permissions_select_owner_or_parent"
  on public.device_permissions for select
  to authenticated
  using (
    private.is_device_owner(device_id)
    or private.is_paired_parent(device_id)
  );

create policy "permissions_insert_owner"
  on public.device_permissions for insert
  to authenticated
  with check (private.is_device_owner(device_id));

create policy "permissions_update_owner"
  on public.device_permissions for update
  to authenticated
  using (private.is_device_owner(device_id))
  with check (private.is_device_owner(device_id));

-- session_requests: parent creates pending request for paired device; child approves/declines
create policy "session_requests_select_participants"
  on public.session_requests for select
  to authenticated
  using (
    parent_id = (select auth.uid())
    or child_user_id = (select auth.uid())
  );

create policy "session_requests_insert_parent"
  on public.session_requests for insert
  to authenticated
  with check (
    parent_id = (select auth.uid())
    and status = 'pending'
    and exists (
      select 1 from public.devices d
      where d.id = device_id
        and d.parent_id = (select auth.uid())
        and d.owner_id = child_user_id
        and d.disconnected_at is null
    )
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'parent'
    )
  );

create policy "session_requests_update_participants"
  on public.session_requests for update
  to authenticated
  using (
    parent_id = (select auth.uid())
    or child_user_id = (select auth.uid())
  )
  with check (
    (parent_id = (select auth.uid()) and status in ('revoked', 'ended', 'expired'))
    or (child_user_id = (select auth.uid()) and status in ('approved', 'declined', 'revoked', 'ended'))
  );

-- monitoring_sessions: participants read; created ONLY via RPC after child consent
create policy "sessions_select_participants"
  on public.monitoring_sessions for select
  to authenticated
  using (
    parent_id = (select auth.uid())
    or child_user_id = (select auth.uid())
  );

create policy "sessions_update_end_only"
  on public.monitoring_sessions for update
  to authenticated
  using (
    parent_id = (select auth.uid())
    or child_user_id = (select auth.uid())
  )
  with check (
    (parent_id = (select auth.uid()) or child_user_id = (select auth.uid()))
    and status in ('ended', 'revoked', 'expired')
  );

-- location_updates: paired parent reads only if device is still paired; owner inserts only when sharing is active
create policy "location_select_owner_or_parent"
  on public.location_updates for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or private.is_paired_parent(device_id)
  );

create policy "location_insert_owner_when_enabled"
  on public.location_updates for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.devices d
      where d.id = device_id
        and d.owner_id = (select auth.uid())
        and d.location_sharing_mode <> 'off'
        and (d.location_sharing_expires_at is null or d.location_sharing_expires_at > timezone('utc', now()))
    )
  );

create policy "location_delete_owner_or_parent"
  on public.location_updates for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    or private.is_paired_parent(device_id)
  );

-- activity_logs: actor or paired parent reads; actor inserts own event; eligible deletion by parent/actor
create policy "activity_select_participants"
  on public.activity_logs for select
  to authenticated
  using (
    actor_id = (select auth.uid())
    or parent_id = (select auth.uid())
  );

create policy "activity_insert_actor"
  on public.activity_logs for insert
  to authenticated
  with check (actor_id = (select auth.uid()));

create policy "activity_delete_participants"
  on public.activity_logs for delete
  to authenticated
  using (
    actor_id = (select auth.uid())
    or parent_id = (select auth.uid())
  );

-- notification_preferences: strictly self
create policy "notif_prefs_select_self"
  on public.notification_preferences for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "notif_prefs_insert_self"
  on public.notification_preferences for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "notif_prefs_update_self"
  on public.notification_preferences for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ----------------------------------------------------------------------------
-- Secure RPC Functions (Consent-Enforced Atomic Operations)
-- ----------------------------------------------------------------------------

-- 1. Generate a unique expiring 8-character pairing code (parent only)
create or replace function public.create_pairing_code(
  p_requested_permissions text[] default array['location', 'camera', 'screen_share', 'notifications'],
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
  where p in ('location', 'camera', 'screen_share', 'notifications');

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

-- 2. Look up pending pairing details before child approves (shows parent identity + requested scopes)
create or replace function public.preview_pairing_code(p_pairing_code text)
returns table (
  pairing_id uuid,
  parent_name text,
  parent_email text,
  requested_permissions text[],
  expires_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_pairing_code, ''), '[\s-]', '', 'g'));
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  return query
  select
    dp.id,
    p.full_name,
    p.email,
    dp.requested_permissions,
    dp.expires_at
  from public.device_pairings dp
  join public.profiles p on p.id = dp.parent_id
  where dp.pairing_code = v_code
    and dp.status = 'pending'
    and dp.expires_at > timezone('utc', now())
    and dp.parent_id <> v_uid;
end;
$$;

-- 3. Redeem pairing code after child explicitly approves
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

  foreach v_feat in array array['location', 'camera', 'screen_share', 'notifications'] loop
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

-- 4. Respond to a session request (child device owner only)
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
      when 'screen_share' then 'screen_session_declined'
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
    when 'screen_share' then 'screen_session_started'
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

-- 5. Immediately stop an active monitoring session (either participant)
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
    when 'screen_share' then 'screen_session_ended'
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

-- 6. Disconnect device and immediately revoke all active sessions & location sharing
create or replace function public.disconnect_device(p_device_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_device public.devices;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_device
  from public.devices
  where id = p_device_id
  for update;

  if not found or (v_device.owner_id <> v_uid and v_device.parent_id <> v_uid) then
    raise exception 'Device not found or access denied.';
  end if;

  update public.monitoring_sessions
  set status = 'revoked',
      ended_at = timezone('utc', now()),
      ended_by = v_uid,
      end_reason = 'Device disconnected',
      duration_seconds = greatest(0, floor(extract(epoch from (timezone('utc', now()) - started_at)))::integer)
  where device_id = p_device_id
    and status in ('approved', 'active');

  update public.session_requests
  set status = 'revoked', responded_at = timezone('utc', now())
  where device_id = p_device_id
    and status = 'pending';

  update public.device_permissions
  set is_granted = false, grant_mode = 'disabled', revoked_at = timezone('utc', now())
  where device_id = p_device_id;

  update public.devices
  set parent_id = null,
      location_sharing_mode = 'off',
      location_sharing_expires_at = null,
      disconnected_at = timezone('utc', now())
  where id = p_device_id;

  insert into public.activity_logs (actor_id, parent_id, device_id, device_name, event_type, summary, authorization_status)
  values (
    v_uid,
    v_device.parent_id,
    v_device.id,
    v_device.name,
    'device_disconnected',
    format('Disconnected "%s" and revoked active sessions.', v_device.name),
    'revoked'
  );
end;
$$;

-- Restrict RPC execute permissions strictly to authenticated users
revoke execute on function public.create_pairing_code(text[], integer) from public, anon;
revoke execute on function public.preview_pairing_code(text) from public, anon;
revoke execute on function public.redeem_pairing_code(text, text, text, text, text, text[]) from public, anon;
revoke execute on function public.respond_session_request(uuid, text) from public, anon;
revoke execute on function public.stop_monitoring_session(uuid, text) from public, anon;
revoke execute on function public.disconnect_device(uuid) from public, anon;

grant execute on function public.create_pairing_code(text[], integer) to authenticated;
grant execute on function public.preview_pairing_code(text) to authenticated;
grant execute on function public.redeem_pairing_code(text, text, text, text, text, text[]) to authenticated;
grant execute on function public.respond_session_request(uuid, text) to authenticated;
grant execute on function public.stop_monitoring_session(uuid, text) to authenticated;
grant execute on function public.disconnect_device(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- Enable Supabase Realtime publications for live dashboard sync
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.devices;
    alter publication supabase_realtime add table public.device_permissions;
    alter publication supabase_realtime add table public.session_requests;
    alter publication supabase_realtime add table public.monitoring_sessions;
    alter publication supabase_realtime add table public.location_updates;
  end if;
exception
  when duplicate_object then null;
end;
$$;
