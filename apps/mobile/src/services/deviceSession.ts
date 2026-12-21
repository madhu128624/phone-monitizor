import { supabase } from '@/lib/supabase';

export type MobilePermissionFeature = 'location' | 'camera' | 'notifications';

export interface MobileDeviceRecord {
  id: string;
  owner_id: string;
  parent_id: string | null;
  name: string;
  platform: string;
  location_sharing_mode: 'off' | 'one_time' | 'time_limited' | 'ongoing';
  location_sharing_expires_at: string | null;
  disconnected_at: string | null;
  last_active_at: string;
}

export interface MobilePermissionRecord {
  id: string;
  device_id: string;
  feature: MobilePermissionFeature;
  is_granted: boolean;
  grant_mode: 'session_only' | 'ongoing' | 'disabled';
  os_permission_status: 'granted' | 'denied' | 'undetermined' | 'unavailable';
}

export interface MobileSessionRequest {
  id: string;
  parent_id: string;
  device_id: string;
  child_user_id: string;
  session_type: 'camera' | 'location';
  reason: string;
  requested_duration_minutes: number;
  camera_facing: 'front' | 'rear' | null;
  status: string;
  expires_at: string;
  created_at: string;
}

export interface MobileMonitoringSession {
  id: string;
  request_id: string | null;
  parent_id: string;
  device_id: string;
  child_user_id: string;
  session_type: 'camera' | 'location';
  status: string;
  camera_facing: 'front' | 'rear' | null;
  started_at: string;
}

export async function fetchPairedDeviceForCurrentUser(): Promise<{
  userId: string | null;
  device: MobileDeviceRecord | null;
  permissions: MobilePermissionRecord[];
  parentName: string | null;
  parentEmail: string | null;
}> {
  if (!supabase) {
    return {
      userId: null,
      device: null,
      permissions: [],
      parentName: null,
      parentEmail: null,
    };
  }

  const { data: userRes } = await supabase.auth.getUser();
  const userId = userRes.user?.id ?? null;
  if (!userId) {
    return { userId: null, device: null, permissions: [], parentName: null, parentEmail: null };
  }

  const { data: devRows } = await supabase
    .from('devices')
    .select('*')
    .eq('owner_id', userId)
    .is('disconnected_at', null)
    .order('created_at', { ascending: false })
    .limit(1);

  const device = (devRows?.[0] as MobileDeviceRecord | undefined) ?? null;
  if (!device) {
    return { userId, device: null, permissions: [], parentName: null, parentEmail: null };
  }

  const [{ data: perms }, { data: parentProf }] = await Promise.all([
    supabase.from('device_permissions').select('*').eq('device_id', device.id),
    device.parent_id
      ? supabase.from('profiles').select('full_name, email').eq('id', device.parent_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  return {
    userId,
    device,
    permissions: (perms ?? []) as MobilePermissionRecord[],
    parentName: (parentProf as { full_name?: string } | null)?.full_name ?? null,
    parentEmail: (parentProf as { email?: string } | null)?.email ?? null,
  };
}

export async function upsertDevicePermission(
  deviceId: string,
  feature: MobilePermissionFeature,
  isGranted: boolean,
  osStatus: 'granted' | 'denied' | 'undetermined'
) {
  if (!supabase) return;
  const nowIso = new Date().toISOString();
  await supabase.from('device_permissions').upsert(
    {
      device_id: deviceId,
      feature,
      is_granted: isGranted,
      grant_mode: isGranted
        ? feature === 'camera'
          ? 'session_only'
          : 'ongoing'
        : 'disabled',
      os_permission_status: osStatus,
      granted_at: isGranted ? nowIso : null,
      revoked_at: isGranted ? null : nowIso,
    },
    { onConflict: 'device_id,feature' }
  );
}

export async function syncDeviceLocationState(
  deviceId: string,
  mode: 'off' | 'one_time' | 'ongoing'
) {
  if (!supabase) return;
  await supabase
    .from('devices')
    .update({
      location_sharing_mode: mode,
      location_sharing_expires_at: null,
      is_online: true,
      last_active_at: new Date().toISOString(),
    })
    .eq('id', deviceId);
}

export async function insertDeviceLocationUpdate(input: {
  deviceId: string;
  userId: string;
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  sharingMode: 'one_time' | 'ongoing';
}) {
  if (!supabase) return;
  await supabase.from('location_updates').insert({
    device_id: input.deviceId,
    user_id: input.userId,
    latitude: input.latitude,
    longitude: input.longitude,
    accuracy_meters: input.accuracyMeters,
    sharing_mode: input.sharingMode,
    recorded_at: new Date().toISOString(),
  });
}

export async function disconnectPairedDevice(deviceId: string) {
  if (!supabase) return;
  const { error } = await supabase.rpc('disconnect_device', { p_device_id: deviceId });
  if (error) throw error;
}
