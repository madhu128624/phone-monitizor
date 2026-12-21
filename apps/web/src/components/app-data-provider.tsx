'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  generatePairingCode,
  type ActivityLog,
  type CameraFacing,
  type Device,
  type DevicePairing,
  type DevicePermission,
  type DevicePlatform,
  type DeviceWithDetails,
  type LocationSharingMode,
  type LocationUpdate,
  type MonitoringSession,
  type NotificationPreference,
  type PermissionFeature,
  type Profile,
  type SessionRequest,
  type SessionType,
} from '@guardian/shared';
import { createClient } from '@/lib/supabase/client';
import { getSupabasePublicConfig } from '@/lib/supabase/config';

const DEFAULT_PREFS = (userId: string): NotificationPreference => ({
  user_id: userId,
  pairing_requests: true,
  pairing_approvals: true,
  camera_requests: true,
  session_ended: true,
  permission_revoked: true,
  push_enabled: true,
  email_enabled: true,
  updated_at: new Date().toISOString(),
});

interface AppDataContextValue {
  mode: 'supabase' | 'preview';
  loading: boolean;
  error: string | null;
  clearError: () => void;
  profile: Profile | null;
  devices: DeviceWithDetails[];
  pairings: DevicePairing[];
  sessionRequests: SessionRequest[];
  sessions: MonitoringSession[];
  locationHistory: LocationUpdate[];
  activityLogs: ActivityLog[];
  notificationPrefs: NotificationPreference;
  refresh: () => Promise<void>;
  updateProfile: (updates: Pick<Profile, 'full_name' | 'theme_preference'>) => Promise<void>;
  createPairing: (
    requestedPermissions: PermissionFeature[],
    expiresInMinutes?: number
  ) => Promise<DevicePairing>;
  previewPairing: (code: string) => Promise<{
    pairing_id: string;
    parent_name: string;
    parent_email: string;
    requested_permissions: PermissionFeature[];
    expires_at: string;
  } | null>;
  redeemPairing: (input: {
    pairingCode: string;
    deviceName: string;
    platform: DevicePlatform;
    grantedPermissions: PermissionFeature[];
  }) => Promise<Device>;
  revokePairing: (pairingId: string) => Promise<void>;
  disconnectDevice: (deviceId: string) => Promise<void>;
  updatePermission: (
    deviceId: string,
    feature: PermissionFeature,
    isGranted: boolean,
    grantMode: 'session_only' | 'ongoing' | 'disabled',
    osPermissionStatus?: DevicePermission['os_permission_status']
  ) => Promise<void>;
  requestSession: (input: {
    deviceId: string;
    sessionType: SessionType;
    reason: string;
    durationMinutes: number;
    cameraFacing?: CameraFacing | null;
  }) => Promise<SessionRequest>;
  respondToRequest: (
    requestId: string,
    decision: 'approve' | 'decline'
  ) => Promise<MonitoringSession | null>;
  stopSession: (sessionId: string, reason?: string) => Promise<void>;
  setLocationSharing: (
    deviceId: string,
    mode: LocationSharingMode,
    durationMinutes?: number | null
  ) => Promise<void>;
  pushLocationUpdate: (input: {
    deviceId: string;
    latitude: number;
    longitude: number;
    accuracyMeters: number | null;
    sharingMode: Exclude<LocationSharingMode, 'off'>;
  }) => Promise<LocationUpdate>;
  deleteActivityLog: (logId: string) => Promise<void>;
  updateNotificationPrefs: (next: Partial<NotificationPreference>) => Promise<void>;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

function makePreviewSeed() {
  const now = new Date();
  const iso = (minAgo: number) => new Date(now.getTime() - minAgo * 60_000).toISOString();

  const profile: Profile = {
    id: 'preview-parent-id',
    email: 'parent@example.com',
    full_name: 'Alex Morgan',
    role: 'parent',
    avatar_url: null,
    theme_preference: 'system',
    created_at: iso(10_000),
    updated_at: iso(5),
  };

  const device1: Device = {
    id: '11111111-1111-4111-8111-111111111101',
    owner_id: 'preview-child-1',
    parent_id: profile.id,
    name: 'Maya Pixel 9',
    platform: 'android',
    os_version: 'Android 15',
    app_version: '0.1.0-dev',
    push_token: null,
    is_online: true,
    battery_level: 78,
    is_charging: false,
    last_active_at: iso(2),
    location_sharing_mode: 'off',
    location_sharing_expires_at: null,
    disconnected_at: null,
    created_at: iso(4_320),
    updated_at: iso(2),
  };

  const device2: Device = {
    id: '11111111-1111-4111-8111-111111111102',
    owner_id: 'preview-child-2',
    parent_id: profile.id,
    name: 'Leo iPhone 16',
    platform: 'ios',
    os_version: 'iOS 18',
    app_version: '0.1.0-dev',
    push_token: null,
    is_online: false,
    battery_level: 44,
    is_charging: true,
    last_active_at: iso(38),
    location_sharing_mode: 'off',
    location_sharing_expires_at: null,
    disconnected_at: null,
    created_at: iso(2_880),
    updated_at: iso(38),
  };

  const perms = (deviceId: string, cam: boolean, loc: boolean): DevicePermission[] => [
    {
      id: `${deviceId}-location`,
      device_id: deviceId,
      feature: 'location',
      is_granted: loc,
      grant_mode: loc ? 'ongoing' : 'disabled',
      os_permission_status: 'undetermined',
      granted_at: loc ? iso(1440) : null,
      revoked_at: null,
      expires_at: null,
      updated_at: iso(60),
    },
    {
      id: `${deviceId}-camera`,
      device_id: deviceId,
      feature: 'camera',
      is_granted: cam,
      grant_mode: cam ? 'session_only' : 'disabled',
      os_permission_status: 'undetermined',
      granted_at: cam ? iso(1440) : null,
      revoked_at: null,
      expires_at: null,
      updated_at: iso(60),
    },
    {
      id: `${deviceId}-notifications`,
      device_id: deviceId,
      feature: 'notifications',
      is_granted: true,
      grant_mode: 'ongoing',
      os_permission_status: 'granted',
      granted_at: iso(1440),
      revoked_at: null,
      expires_at: null,
      updated_at: iso(60),
    },
  ];

  const logs: ActivityLog[] = [
    {
      id: 'log-1',
      actor_id: profile.id,
      parent_id: profile.id,
      device_id: device1.id,
      device_name: device1.name,
      event_type: 'pairing_approved',
      summary: 'Device owner reviewed scopes and paired Maya Pixel 9.',
      authorization_status: 'authorized',
      duration_seconds: null,
      metadata: {},
      created_at: iso(120),
    },
    {
      id: 'log-2',
      actor_id: 'preview-child-2',
      parent_id: profile.id,
      device_id: device2.id,
      device_name: device2.name,
      event_type: 'pairing_approved',
      summary: 'Device owner paired Leo iPhone 16 (camera requires per-session consent).',
      authorization_status: 'authorized',
      duration_seconds: null,
      metadata: {},
      created_at: iso(240),
    },
    {
      id: 'log-3',
      actor_id: profile.id,
      parent_id: profile.id,
      device_id: null,
      device_name: null,
      event_type: 'account_login',
      summary: 'Preview session opened (connect Supabase in .env.local for live sync).',
      authorization_status: 'system',
      duration_seconds: null,
      metadata: {},
      created_at: iso(2),
    },
  ];

  return {
    profile,
    rawDevices: [device1, device2],
    permissions: [
      ...perms(device1.id, true, true),
      ...perms(device2.id, false, true),
    ],
    pairings: [] as DevicePairing[],
    sessionRequests: [] as SessionRequest[],
    sessions: [] as MonitoringSession[],
    locationHistory: [] as LocationUpdate[],
    activityLogs: logs,
    notificationPrefs: DEFAULT_PREFS(profile.id),
  };
}

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const { isConfigured } = getSupabasePublicConfig();
  const mode: 'supabase' | 'preview' = isConfigured ? 'supabase' : 'preview';

  const [loading, setLoading] = useState(mode === 'supabase');
  const [error, setError] = useState<string | null>(null);

  const [previewSeed] = useState(() => (mode === 'preview' ? makePreviewSeed() : null));

  const [profile, setProfile] = useState<Profile | null>(() => previewSeed?.profile ?? null);
  const [rawDevices, setRawDevices] = useState<Device[]>(() => previewSeed?.rawDevices ?? []);
  const [permissions, setPermissions] = useState<DevicePermission[]>(
    () => previewSeed?.permissions ?? []
  );
  const [pairings, setPairings] = useState<DevicePairing[]>([]);
  const [sessionRequests, setSessionRequests] = useState<SessionRequest[]>([]);
  const [sessions, setSessions] = useState<MonitoringSession[]>([]);
  const [locationHistory, setLocationHistory] = useState<LocationUpdate[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>(
    () => previewSeed?.activityLogs ?? []
  );
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreference>(
    () => previewSeed?.notificationPrefs ?? DEFAULT_PREFS('preview-parent-id')
  );

  const clearError = useCallback(() => setError(null), []);

  const refresh = useCallback(async () => {
    if (mode !== 'supabase') {
      setLoading(false);
      return;
    }

    const supabase = createClient();
    if (!supabase) return;

    try {
      setLoading(true);
      const { data: userRes } = await supabase.auth.getUser();
      const user = userRes.user;
      if (!user) {
        setProfile(null);
        setRawDevices([]);
        setPermissions([]);
        setPairings([]);
        setSessionRequests([]);
        setSessions([]);
        setLocationHistory([]);
        setActivityLogs([]);
        return;
      }

      const [
        profRes,
        devRes,
        permRes,
        pairRes,
        reqRes,
        sessRes,
        locRes,
        logRes,
        prefRes,
      ] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        supabase.from('devices').select('*').is('disconnected_at', null).order('last_active_at', { ascending: false }),
        supabase.from('device_permissions').select('*'),
        supabase.from('device_pairings').select('*').order('created_at', { ascending: false }).limit(25),
        supabase.from('session_requests').select('*').order('created_at', { ascending: false }).limit(40),
        supabase.from('monitoring_sessions').select('*').order('started_at', { ascending: false }).limit(40),
        supabase.from('location_updates').select('*').order('recorded_at', { ascending: false }).limit(100),
        supabase.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(100),
        supabase.from('notification_preferences').select('*').eq('user_id', user.id).maybeSingle(),
      ]);

      if (profRes.data) setProfile(profRes.data as Profile);
      if (devRes.data) setRawDevices(devRes.data as Device[]);
      if (permRes.data) {
        setPermissions(
          (permRes.data as DevicePermission[]).filter(
            (p) => p.feature === 'location' || p.feature === 'camera' || p.feature === 'notifications'
          )
        );
      }
      if (pairRes.data) {
        setPairings(
          (pairRes.data as DevicePairing[]).map((p) => {
            const cleaned = Array.isArray(p.requested_permissions)
              ? p.requested_permissions.filter(
                  (f): f is PermissionFeature =>
                    f === 'location' || f === 'camera' || f === 'notifications'
                )
              : [];
            return {
              ...p,
              requested_permissions:
                cleaned.length > 0 ? cleaned : ['location', 'camera', 'notifications'],
            };
          })
        );
      }
      if (reqRes.data) {
        setSessionRequests(
          (reqRes.data as SessionRequest[]).filter(
            (r) => r.session_type === 'camera' || r.session_type === 'location'
          )
        );
      }
      if (sessRes.data) {
        setSessions(
          (sessRes.data as MonitoringSession[]).filter(
            (s) => s.session_type === 'camera' || s.session_type === 'location'
          )
        );
      }
      if (locRes.data) setLocationHistory(locRes.data as LocationUpdate[]);
      if (logRes.data) {
        setActivityLogs(
          (logRes.data as ActivityLog[]).filter(
            (l) => !String(l.event_type ?? '').startsWith('screen_session')
          )
        );
      }
      if (prefRes.data) {
        setNotificationPrefs(prefRes.data as NotificationPreference);
      } else {
        setNotificationPrefs(DEFAULT_PREFS(user.id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data from Supabase.');
    } finally {
      setLoading(false);
    }
  }, [mode]);

  useEffect(() => {
    if (mode !== 'supabase') return;
    const timer = setTimeout(() => {
      void refresh();
    }, 0);
    const supabase = createClient();
    if (!supabase) {
      return () => clearTimeout(timer);
    }

    const { data: authSub } = supabase.auth.onAuthStateChange(() => {
      void refresh();
    });

    // Live realtime refresh for paired devices, consent requests, active sessions & locations
    const channel = supabase
      .channel('pm-dashboard-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'devices' }, () => void refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'device_permissions' }, () => void refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'session_requests' }, () => void refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'monitoring_sessions' }, () => void refresh())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'location_updates' }, () => void refresh())
      .subscribe();

    return () => {
      clearTimeout(timer);
      authSub.subscription.unsubscribe();
      void supabase.removeChannel(channel);
    };
  }, [mode, refresh]);

  const devices: DeviceWithDetails[] = useMemo(() => {
    return rawDevices.map((d) => {
      const devicePerms = permissions.filter((p) => p.device_id === d.id);
      const latestLoc =
        d.location_sharing_mode !== 'off'
          ? locationHistory.find((l) => l.device_id === d.id) ?? null
          : null;
      const activeSession =
        sessions.find((s) => s.device_id === d.id && (s.status === 'active' || s.status === 'approved')) ??
        null;
      const pendingCount = sessionRequests.filter(
        (r) => r.device_id === d.id && r.status === 'pending'
      ).length;

      return {
        ...d,
        permissions: devicePerms,
        latest_location: latestLoc,
        active_session: activeSession,
        pending_request_count: pendingCount,
      };
    });
  }, [rawDevices, permissions, locationHistory, sessions, sessionRequests]);

  const appendPreviewLog = useCallback(
    (entry: Omit<ActivityLog, 'id' | 'created_at'>) => {
      setActivityLogs((prev) => [
        {
          ...entry,
          id: `log-${globalThis.crypto.randomUUID()}`,
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
    },
    []
  );

  const updateProfile = useCallback(
    async (updates: Pick<Profile, 'full_name' | 'theme_preference'>) => {
      if (mode === 'preview') {
        setProfile((prev) =>
          prev ? { ...prev, ...updates, updated_at: new Date().toISOString() } : prev
        );
        return;
      }
      const supabase = createClient();
      if (!supabase || !profile) return;
      const { error: err } = await supabase
        .from('profiles')
        .update({ full_name: updates.full_name, theme_preference: updates.theme_preference })
        .eq('id', profile.id);
      if (err) throw err;
      await refresh();
    },
    [mode, profile, refresh]
  );

  const createPairing = useCallback(
    async (
      requestedPermissions: PermissionFeature[],
      expiresInMinutes = 129600
    ): Promise<DevicePairing> => {
      const safeMinutes = Math.min(Math.max(Math.round(expiresInMinutes), 10), 525600);
      if (mode === 'preview') {
        const now = new Date();
        const pairing: DevicePairing = {
          id: globalThis.crypto.randomUUID(),
          parent_id: profile?.id ?? 'preview-parent-id',
          child_device_id: null,
          child_user_id: null,
          pairing_code: generatePairingCode(),
          requested_permissions: requestedPermissions,
          status: 'pending',
          expires_at: new Date(now.getTime() + safeMinutes * 60_000).toISOString(),
          approved_at: null,
          revoked_at: null,
          created_at: now.toISOString(),
          updated_at: now.toISOString(),
        };
        setPairings((prev) => [pairing, ...prev]);
        appendPreviewLog({
          actor_id: profile?.id ?? null,
          parent_id: profile?.id ?? null,
          device_id: null,
          device_name: null,
          event_type: 'pairing_created',
          summary: `Created expiring pairing code (${requestedPermissions.length} scopes requested).`,
          authorization_status: 'pending',
          duration_seconds: null,
          metadata: { requested_permissions: requestedPermissions, expires_in_minutes: safeMinutes },
        });
        return pairing;
      }

      const supabase = createClient();
      if (!supabase) throw new Error('Supabase is not configured.');
      const { data, error: err } = await supabase.rpc('create_pairing_code', {
        p_requested_permissions: requestedPermissions,
        p_expires_in_minutes: safeMinutes,
      });
      if (err) throw err;
      await refresh();
      return data as DevicePairing;
    },
    [mode, profile, appendPreviewLog, refresh]
  );

  const previewPairing = useCallback(
    async (code: string) => {
      const normalized = code.toUpperCase().replace(/[\s-]/g, '');
      if (mode === 'preview') {
        const match = pairings.find(
          (p) =>
            p.pairing_code === normalized &&
            p.status === 'pending' &&
            Date.parse(p.expires_at) > Date.now()
        );
        if (!match) return null;
        return {
          pairing_id: match.id,
          parent_name: profile?.full_name ?? 'Alex Morgan',
          parent_email: profile?.email ?? 'parent@example.com',
          requested_permissions: match.requested_permissions,
          expires_at: match.expires_at,
        };
      }
      const supabase = createClient();
      if (!supabase) throw new Error('Supabase is not configured.');
      const { data, error: err } = await supabase.rpc('preview_pairing_code', {
        p_pairing_code: normalized,
      });
      if (err) throw err;
      const rows = (data ?? []) as Array<{
        pairing_id: string;
        parent_name: string;
        parent_email: string;
        requested_permissions: string[] | null;
        expires_at: string;
      }>;
      const first = rows[0];
      if (!first) return null;
      const fallbackFeatures: PermissionFeature[] = ['location', 'camera', 'notifications'];
      const filteredPerms = (
        Array.isArray(first.requested_permissions) ? first.requested_permissions : []
      ).filter(
        (f): f is PermissionFeature =>
          f === 'location' || f === 'camera' || f === 'notifications'
      );
      return {
        ...first,
        requested_permissions:
          filteredPerms.length > 0 ? filteredPerms : fallbackFeatures,
      };
    },
    [mode, pairings, profile]
  );

  const redeemPairing = useCallback(
    async (input: {
      pairingCode: string;
      deviceName: string;
      platform: DevicePlatform;
      grantedPermissions: PermissionFeature[];
    }): Promise<Device> => {
      const normalized = input.pairingCode.toUpperCase().replace(/[\s-]/g, '');
      if (mode === 'preview') {
        const match = pairings.find(
          (p) => p.pairing_code === normalized && p.status === 'pending'
        );
        if (!match) {
          throw new Error('Pairing code not found or already used. Create one in My Devices first.');
        }
        const nowIso = new Date().toISOString();
        const device: Device = {
          id: globalThis.crypto.randomUUID(),
          owner_id: 'preview-child-local',
          parent_id: match.parent_id,
          name: input.deviceName,
          platform: input.platform,
          os_version: 'Browser / Companion',
          app_version: '0.1.0',
          push_token: null,
          is_online: true,
          battery_level: null,
          is_charging: null,
          last_active_at: nowIso,
          location_sharing_mode: 'off',
          location_sharing_expires_at: null,
          disconnected_at: null,
          created_at: nowIso,
          updated_at: nowIso,
        };
        const newPerms: DevicePermission[] = (
          ['location', 'camera', 'notifications'] as PermissionFeature[]
        ).map((feat) => {
          const granted =
            input.grantedPermissions.includes(feat) &&
            match.requested_permissions.includes(feat);
          return {
            id: `${device.id}-${feat}`,
            device_id: device.id,
            feature: feat,
            is_granted: granted,
            grant_mode: granted
              ? feat === 'location' || feat === 'notifications'
                ? 'ongoing'
                : 'session_only'
              : 'disabled',
            os_permission_status: 'undetermined',
            granted_at: granted ? nowIso : null,
            revoked_at: null,
            expires_at: null,
            updated_at: nowIso,
          };
        });
        setRawDevices((prev) => [device, ...prev]);
        setPermissions((prev) => [...prev, ...newPerms]);
        setPairings((prev) =>
          prev.map((p) =>
            p.id === match.id
              ? { ...p, status: 'approved', child_device_id: device.id, approved_at: nowIso }
              : p
          )
        );
        appendPreviewLog({
          actor_id: device.owner_id,
          parent_id: match.parent_id,
          device_id: device.id,
          device_name: device.name,
          event_type: 'pairing_approved',
          summary: `Paired "${device.name}" with ${input.grantedPermissions.length} granted permission(s).`,
          authorization_status: 'authorized',
          duration_seconds: null,
          metadata: {},
        });
        return device;
      }

      const supabase = createClient();
      if (!supabase) throw new Error('Supabase is not configured.');
      const { data, error: err } = await supabase.rpc('redeem_pairing_code', {
        p_pairing_code: normalized,
        p_device_name: input.deviceName,
        p_platform: input.platform,
        p_os_version: typeof navigator !== 'undefined' ? navigator.platform : null,
        p_app_version: '0.1.0',
        p_granted_permissions: input.grantedPermissions,
      });
      if (err) throw err;
      await refresh();
      return data as Device;
    },
    [mode, pairings, appendPreviewLog, refresh]
  );

  const revokePairing = useCallback(
    async (pairingId: string) => {
      if (mode === 'preview') {
        setPairings((prev) =>
          prev.map((p) =>
            p.id === pairingId ? { ...p, status: 'revoked', revoked_at: new Date().toISOString() } : p
          )
        );
        return;
      }
      const supabase = createClient();
      if (!supabase) return;
      const { error: err } = await supabase
        .from('device_pairings')
        .update({ status: 'revoked', revoked_at: new Date().toISOString() })
        .eq('id', pairingId);
      if (err) throw err;
      await refresh();
    },
    [mode, refresh]
  );

  const disconnectDevice = useCallback(
    async (deviceId: string) => {
      if (mode === 'preview') {
        const dev = rawDevices.find((d) => d.id === deviceId);
        setRawDevices((prev) => prev.filter((d) => d.id !== deviceId));
        setSessions((prev) =>
          prev.map((s) =>
            s.device_id === deviceId && (s.status === 'active' || s.status === 'approved')
              ? { ...s, status: 'revoked', ended_at: new Date().toISOString(), end_reason: 'Device disconnected' }
              : s
          )
        );
        setSessionRequests((prev) =>
          prev.map((r) => (r.device_id === deviceId && r.status === 'pending' ? { ...r, status: 'revoked' } : r))
        );
        appendPreviewLog({
          actor_id: profile?.id ?? null,
          parent_id: profile?.id ?? null,
          device_id: deviceId,
          device_name: dev?.name ?? 'Device',
          event_type: 'device_disconnected',
          summary: `Disconnected "${dev?.name ?? 'device'}" and immediately revoked all active sessions.`,
          authorization_status: 'revoked',
          duration_seconds: null,
          metadata: {},
        });
        return;
      }

      const supabase = createClient();
      if (!supabase) return;
      const { error: err } = await supabase.rpc('disconnect_device', { p_device_id: deviceId });
      if (err) throw err;
      await refresh();
    },
    [mode, rawDevices, profile, appendPreviewLog, refresh]
  );

  const updatePermission = useCallback(
    async (
      deviceId: string,
      feature: PermissionFeature,
      isGranted: boolean,
      grantMode: 'session_only' | 'ongoing' | 'disabled',
      osPermissionStatus?: DevicePermission['os_permission_status']
    ) => {
      const nowIso = new Date().toISOString();
      if (mode === 'preview') {
        const dev = rawDevices.find((d) => d.id === deviceId);
        setPermissions((prev) =>
          prev.map((p) =>
            p.device_id === deviceId && p.feature === feature
              ? {
                  ...p,
                  is_granted: isGranted,
                  grant_mode: isGranted ? grantMode : 'disabled',
                  os_permission_status: osPermissionStatus ?? p.os_permission_status,
                  granted_at: isGranted ? nowIso : p.granted_at,
                  revoked_at: isGranted ? null : nowIso,
                  updated_at: nowIso,
                }
              : p
          )
        );
        if (!isGranted) {
          setSessions((prev) =>
            prev.map((s) =>
              s.device_id === deviceId && s.session_type === feature && s.status === 'active'
                ? { ...s, status: 'revoked', ended_at: nowIso, end_reason: `${feature} revoked` }
                : s
            )
          );
          if (feature === 'location') {
            setRawDevices((prev) =>
              prev.map((d) =>
                d.id === deviceId
                  ? { ...d, location_sharing_mode: 'off', location_sharing_expires_at: null }
                  : d
              )
            );
          }
        }
        appendPreviewLog({
          actor_id: profile?.id ?? null,
          parent_id: profile?.id ?? null,
          device_id: deviceId,
          device_name: dev?.name ?? null,
          event_type: isGranted ? 'permission_granted' : 'permission_revoked',
          summary: `${isGranted ? 'Enabled' : 'Revoked'} ${feature.replace('_', ' ')} permission on ${dev?.name ?? 'device'}.`,
          authorization_status: isGranted ? 'authorized' : 'revoked',
          duration_seconds: null,
          metadata: { feature, grant_mode: grantMode, os_permission_status: osPermissionStatus },
        });
        return;
      }

      const supabase = createClient();
      if (!supabase) return;
      const payload: Record<string, unknown> = {
        device_id: deviceId,
        feature,
        is_granted: isGranted,
        grant_mode: isGranted ? grantMode : 'disabled',
        granted_at: isGranted ? nowIso : null,
        revoked_at: isGranted ? null : nowIso,
      };
      if (osPermissionStatus) {
        payload.os_permission_status = osPermissionStatus;
      }
      const { error: err } = await supabase
        .from('device_permissions')
        .upsert(payload, { onConflict: 'device_id,feature' });
      if (err) throw err;
      await refresh();
    },
    [mode, rawDevices, profile, appendPreviewLog, refresh]
  );

  const requestSession = useCallback(
    async (input: {
      deviceId: string;
      sessionType: SessionType;
      reason: string;
      durationMinutes: number;
      cameraFacing?: CameraFacing | null;
    }): Promise<SessionRequest> => {
      const dev = rawDevices.find((d) => d.id === input.deviceId);
      if (!dev) throw new Error('Device not found.');

      if (mode === 'preview') {
        const now = new Date();
        const req: SessionRequest = {
          id: globalThis.crypto.randomUUID(),
          parent_id: profile?.id ?? 'preview-parent-id',
          device_id: dev.id,
          child_user_id: dev.owner_id,
          session_type: input.sessionType,
          reason: input.reason,
          requested_duration_minutes: input.durationMinutes,
          camera_facing: input.cameraFacing ?? null,
          status: 'pending',
          responded_at: null,
          expires_at: new Date(now.getTime() + 5 * 60_000).toISOString(),
          created_at: now.toISOString(),
          updated_at: now.toISOString(),
        };
        setSessionRequests((prev) => [req, ...prev]);
        appendPreviewLog({
          actor_id: profile?.id ?? null,
          parent_id: profile?.id ?? null,
          device_id: dev.id,
          device_name: dev.name,
          event_type:
            input.sessionType === 'camera'
              ? 'camera_session_requested'
              : 'location_sharing_started',
          summary: `Requested ${input.sessionType.replace('_', ' ')} session on ${dev.name}: "${input.reason}"`,
          authorization_status: 'pending',
          duration_seconds: null,
          metadata: { duration_minutes: input.durationMinutes },
        });
        return req;
      }

      const supabase = createClient();
      if (!supabase || !profile) throw new Error('Sign in required.');
      const { data, error: err } = await supabase
        .from('session_requests')
        .insert({
          parent_id: profile.id,
          device_id: dev.id,
          child_user_id: dev.owner_id,
          session_type: input.sessionType,
          reason: input.reason,
          requested_duration_minutes: input.durationMinutes,
          camera_facing: input.cameraFacing ?? null,
          status: 'pending',
          expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
        })
        .select('*')
        .single();
      if (err) throw err;
      await refresh();
      return data as SessionRequest;
    },
    [mode, rawDevices, profile, appendPreviewLog, refresh]
  );

  const respondToRequest = useCallback(
    async (
      requestId: string,
      decision: 'approve' | 'decline'
    ): Promise<MonitoringSession | null> => {
      if (mode === 'preview') {
        const req = sessionRequests.find((r) => r.id === requestId);
        if (!req) throw new Error('Request not found.');
        const nowIso = new Date().toISOString();
        const dev = rawDevices.find((d) => d.id === req.device_id);
        setSessionRequests((prev) =>
          prev.map((r) =>
            r.id === requestId
              ? { ...r, status: decision === 'approve' ? 'approved' : 'declined', responded_at: nowIso }
              : r
          )
        );
        if (decision === 'decline') {
          appendPreviewLog({
            actor_id: req.child_user_id,
            parent_id: req.parent_id,
            device_id: req.device_id,
            device_name: dev?.name ?? null,
            event_type:
              req.session_type === 'camera'
                ? 'camera_session_declined'
                : 'location_sharing_stopped',
            summary: `Device owner declined ${req.session_type.replace('_', ' ')} request on ${dev?.name ?? 'device'}.`,
            authorization_status: 'declined',
            duration_seconds: null,
            metadata: {},
          });
          return null;
        }
        const session: MonitoringSession = {
          id: globalThis.crypto.randomUUID(),
          request_id: req.id,
          parent_id: req.parent_id,
          device_id: req.device_id,
          child_user_id: req.child_user_id,
          session_type: req.session_type,
          status: 'active',
          camera_facing: req.camera_facing,
          started_at: nowIso,
          ended_at: null,
          ended_by: null,
          end_reason: null,
          duration_seconds: null,
          created_at: nowIso,
          updated_at: nowIso,
        };
        setSessions((prev) => [session, ...prev]);
        appendPreviewLog({
          actor_id: req.child_user_id,
          parent_id: req.parent_id,
          device_id: req.device_id,
          device_name: dev?.name ?? null,
          event_type:
            req.session_type === 'camera'
              ? 'camera_session_started'
              : 'location_sharing_started',
          summary: `Approved ${req.session_type.replace('_', ' ')} session on ${dev?.name ?? 'device'}.`,
          authorization_status: 'authorized',
          duration_seconds: null,
          metadata: {},
        });
        return session;
      }

      const supabase = createClient();
      if (!supabase) throw new Error('Supabase is not configured.');
      const { data, error: err } = await supabase.rpc('respond_session_request', {
        p_request_id: requestId,
        p_decision: decision,
      });
      if (err) throw err;
      await refresh();
      return (data as MonitoringSession | null) ?? null;
    },
    [mode, sessionRequests, rawDevices, appendPreviewLog, refresh]
  );

  const stopSession = useCallback(
    async (sessionId: string, reason = 'Stopped by user') => {
      if (mode === 'preview') {
        const target = sessions.find((s) => s.id === sessionId);
        if (!target) return;
        const now = Date.now();
        const dur = Math.max(0, Math.floor((now - Date.parse(target.started_at)) / 1000));
        const dev = rawDevices.find((d) => d.id === target.device_id);
        setSessions((prev) =>
          prev.map((s) =>
            s.id === sessionId
              ? {
                  ...s,
                  status: 'ended',
                  ended_at: new Date(now).toISOString(),
                  end_reason: reason,
                  duration_seconds: dur,
                }
              : s
          )
        );
        appendPreviewLog({
          actor_id: profile?.id ?? null,
          parent_id: target.parent_id,
          device_id: target.device_id,
          device_name: dev?.name ?? null,
          event_type:
            target.session_type === 'camera' ? 'camera_session_ended' : 'location_sharing_stopped',
          summary: `Ended ${target.session_type.replace('_', ' ')} session on ${dev?.name ?? 'device'}.`,
          authorization_status: 'authorized',
          duration_seconds: dur,
          metadata: { reason },
        });
        return;
      }
      const supabase = createClient();
      if (!supabase) return;
      const { error: err } = await supabase.rpc('stop_monitoring_session', {
        p_session_id: sessionId,
        p_reason: reason,
      });
      if (err) throw err;
      await refresh();
    },
    [mode, sessions, rawDevices, profile, appendPreviewLog, refresh]
  );

  const setLocationSharing = useCallback(
    async (deviceId: string, nextMode: LocationSharingMode, durationMinutes?: number | null) => {
      const expiresAt =
        nextMode === 'time_limited' && durationMinutes
          ? new Date(Date.now() + durationMinutes * 60_000).toISOString()
          : null;

      if (mode === 'preview') {
        const dev = rawDevices.find((d) => d.id === deviceId);
        setRawDevices((prev) =>
          prev.map((d) =>
            d.id === deviceId
              ? { ...d, location_sharing_mode: nextMode, location_sharing_expires_at: expiresAt }
              : d
          )
        );
        appendPreviewLog({
          actor_id: profile?.id ?? null,
          parent_id: profile?.id ?? null,
          device_id: deviceId,
          device_name: dev?.name ?? null,
          event_type: nextMode === 'off' ? 'location_sharing_stopped' : 'location_sharing_started',
          summary:
            nextMode === 'off'
              ? `Stopped location sharing on ${dev?.name ?? 'device'}.`
              : `Location sharing set to ${nextMode.replace('_', ' ')} on ${dev?.name ?? 'device'}.`,
          authorization_status: nextMode === 'off' ? 'revoked' : 'authorized',
          duration_seconds: null,
          metadata: { mode: nextMode, expires_at: expiresAt },
        });
        return;
      }

      const supabase = createClient();
      if (!supabase) return;
      const { error: err } = await supabase
        .from('devices')
        .update({
          location_sharing_mode: nextMode,
          location_sharing_expires_at: expiresAt,
        })
        .eq('id', deviceId);
      if (err) throw err;
      await refresh();
    },
    [mode, rawDevices, profile, appendPreviewLog, refresh]
  );

  const pushLocationUpdate = useCallback(
    async (input: {
      deviceId: string;
      latitude: number;
      longitude: number;
      accuracyMeters: number | null;
      sharingMode: Exclude<LocationSharingMode, 'off'>;
    }): Promise<LocationUpdate> => {
      const nowIso = new Date().toISOString();
      if (mode === 'preview') {
        const loc: LocationUpdate = {
          id: globalThis.crypto.randomUUID(),
          device_id: input.deviceId,
          user_id: profile?.id ?? 'preview-parent-id',
          latitude: input.latitude,
          longitude: input.longitude,
          accuracy_meters: input.accuracyMeters,
          altitude_meters: null,
          speed_mps: null,
          heading_degrees: null,
          sharing_mode: input.sharingMode,
          recorded_at: nowIso,
          created_at: nowIso,
        };
        setLocationHistory((prev) => [loc, ...prev]);
        setRawDevices((prev) =>
          prev.map((d) =>
            d.id === input.deviceId
              ? { ...d, location_sharing_mode: input.sharingMode, last_active_at: nowIso, is_online: true }
              : d
          )
        );
        return loc;
      }

      const supabase = createClient();
      if (!supabase || !profile) throw new Error('Sign in required.');
      const { data, error: err } = await supabase
        .from('location_updates')
        .insert({
          device_id: input.deviceId,
          user_id: profile.id,
          latitude: input.latitude,
          longitude: input.longitude,
          accuracy_meters: input.accuracyMeters,
          sharing_mode: input.sharingMode,
          recorded_at: nowIso,
        })
        .select('*')
        .single();
      if (err) throw err;
      await refresh();
      return data as LocationUpdate;
    },
    [mode, profile, refresh]
  );

  const deleteActivityLog = useCallback(
    async (logId: string) => {
      if (mode === 'preview') {
        setActivityLogs((prev) => prev.filter((l) => l.id !== logId));
        return;
      }
      const supabase = createClient();
      if (!supabase) return;
      const { error: err } = await supabase.from('activity_logs').delete().eq('id', logId);
      if (err) throw err;
      await refresh();
    },
    [mode, refresh]
  );

  const updateNotificationPrefs = useCallback(
    async (next: Partial<NotificationPreference>) => {
      const merged: NotificationPreference = {
        ...notificationPrefs,
        ...next,
        updated_at: new Date().toISOString(),
      };
      setNotificationPrefs(merged);
      if (mode !== 'supabase' || !profile) return;
      const supabase = createClient();
      if (!supabase) return;
      const { error: err } = await supabase
        .from('notification_preferences')
        .upsert({ ...merged, user_id: profile.id });
      if (err) throw err;
    },
    [mode, notificationPrefs, profile]
  );

  const value = useMemo<AppDataContextValue>(
    () => ({
      mode,
      loading,
      error,
      clearError,
      profile,
      devices,
      pairings,
      sessionRequests,
      sessions,
      locationHistory,
      activityLogs,
      notificationPrefs,
      refresh,
      updateProfile,
      createPairing,
      previewPairing,
      redeemPairing,
      revokePairing,
      disconnectDevice,
      updatePermission,
      requestSession,
      respondToRequest,
      stopSession,
      setLocationSharing,
      pushLocationUpdate,
      deleteActivityLog,
      updateNotificationPrefs,
    }),
    [
      mode,
      loading,
      error,
      clearError,
      profile,
      devices,
      pairings,
      sessionRequests,
      sessions,
      locationHistory,
      activityLogs,
      notificationPrefs,
      refresh,
      updateProfile,
      createPairing,
      previewPairing,
      redeemPairing,
      revokePairing,
      disconnectDevice,
      updatePermission,
      requestSession,
      respondToRequest,
      stopSession,
      setLocationSharing,
      pushLocationUpdate,
      deleteActivityLog,
      updateNotificationPrefs,
    ]
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used inside AppDataProvider');
  return ctx;
}
