export type UserRole = 'parent' | 'child';

export type DevicePlatform = 'android' | 'ios' | 'windows' | 'macos' | 'web';

export type PairingStatus = 'pending' | 'approved' | 'expired' | 'revoked' | 'declined';

export type PermissionFeature = 'location' | 'camera' | 'screen_share' | 'notifications';

export type LocationSharingMode = 'off' | 'one_time' | 'time_limited' | 'ongoing';

export type SessionType = 'camera' | 'screen_share' | 'location';

export type SessionStatus =
  | 'pending'
  | 'approved'
  | 'active'
  | 'ended'
  | 'declined'
  | 'expired'
  | 'revoked';

export type CameraFacing = 'front' | 'rear';

export type AuthorizationStatus = 'authorized' | 'declined' | 'revoked' | 'system' | 'pending';

export type ActivityEventType =
  | 'account_login'
  | 'account_logout'
  | 'pairing_created'
  | 'pairing_approved'
  | 'pairing_declined'
  | 'pairing_revoked'
  | 'device_registered'
  | 'device_disconnected'
  | 'permission_granted'
  | 'permission_revoked'
  | 'location_sharing_started'
  | 'location_sharing_stopped'
  | 'location_shared_once'
  | 'camera_session_requested'
  | 'camera_session_started'
  | 'camera_session_ended'
  | 'camera_session_declined'
  | 'screen_session_requested'
  | 'screen_session_started'
  | 'screen_session_ended'
  | 'screen_session_declined';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  avatar_url: string | null;
  theme_preference: 'light' | 'dark' | 'system';
  created_at: string;
  updated_at: string;
}

export interface Device {
  id: string;
  owner_id: string;
  parent_id: string | null;
  name: string;
  platform: DevicePlatform;
  os_version: string | null;
  app_version: string | null;
  push_token: string | null;
  is_online: boolean;
  battery_level: number | null;
  is_charging: boolean | null;
  last_active_at: string;
  location_sharing_mode: LocationSharingMode;
  location_sharing_expires_at: string | null;
  disconnected_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DevicePairing {
  id: string;
  parent_id: string;
  child_device_id: string | null;
  child_user_id: string | null;
  pairing_code: string;
  requested_permissions: PermissionFeature[];
  status: PairingStatus;
  expires_at: string;
  approved_at: string | null;
  revoked_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DevicePermission {
  id: string;
  device_id: string;
  feature: PermissionFeature;
  is_granted: boolean;
  grant_mode: 'session_only' | 'ongoing' | 'disabled';
  os_permission_status: 'granted' | 'denied' | 'undetermined' | 'unavailable';
  granted_at: string | null;
  revoked_at: string | null;
  expires_at: string | null;
  updated_at: string;
}

export interface SessionRequest {
  id: string;
  parent_id: string;
  device_id: string;
  child_user_id: string;
  session_type: SessionType;
  reason: string;
  requested_duration_minutes: number;
  camera_facing: CameraFacing | null;
  status: SessionStatus;
  responded_at: string | null;
  expires_at: string;
  created_at: string;
  updated_at: string;
}

export interface MonitoringSession {
  id: string;
  request_id: string | null;
  parent_id: string;
  device_id: string;
  child_user_id: string;
  session_type: SessionType;
  status: Exclude<SessionStatus, 'pending' | 'declined'>;
  camera_facing: CameraFacing | null;
  started_at: string;
  ended_at: string | null;
  ended_by: string | null;
  end_reason: string | null;
  duration_seconds: number | null;
  created_at: string;
  updated_at: string;
}

export interface LocationUpdate {
  id: string;
  device_id: string;
  user_id: string;
  latitude: number;
  longitude: number;
  accuracy_meters: number | null;
  altitude_meters: number | null;
  speed_mps: number | null;
  heading_degrees: number | null;
  sharing_mode: Exclude<LocationSharingMode, 'off'>;
  recorded_at: string;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  actor_id: string | null;
  parent_id: string | null;
  device_id: string | null;
  device_name: string | null;
  event_type: ActivityEventType;
  summary: string;
  authorization_status: AuthorizationStatus;
  duration_seconds: number | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface NotificationPreference {
  user_id: string;
  pairing_requests: boolean;
  pairing_approvals: boolean;
  camera_requests: boolean;
  screen_share_requests: boolean;
  session_ended: boolean;
  permission_revoked: boolean;
  push_enabled: boolean;
  email_enabled: boolean;
  updated_at: string;
}

/**
 * Connected device enriched with its latest permission flags and latest location
 * for dashboard cards (only populated when explicitly authorized).
 */
export interface DeviceWithDetails extends Device {
  permissions: DevicePermission[];
  latest_location: LocationUpdate | null;
  active_session: MonitoringSession | null;
  pending_request_count: number;
}

/**
 * WebRTC signaling payload sent over authenticated Supabase Realtime channels
 * scoped per authorized session: `guardian:session:${sessionId}`.
 */
export type WebRTCSignalMessage =
  | {
      type: 'offer';
      sessionId: string;
      senderId: string;
      senderRole: UserRole;
      sdp: { type: 'offer'; sdp: string };
      sentAt: string;
    }
  | {
      type: 'answer';
      sessionId: string;
      senderId: string;
      senderRole: UserRole;
      sdp: { type: 'answer'; sdp: string };
      sentAt: string;
    }
  | {
      type: 'ice-candidate';
      sessionId: string;
      senderId: string;
      senderRole: UserRole;
      candidate: {
        candidate: string;
        sdpMid: string | null;
        sdpMLineIndex: number | null;
        usernameFragment?: string | null;
      };
      sentAt: string;
    }
  | {
      type: 'session-control';
      sessionId: string;
      senderId: string;
      senderRole: UserRole;
      action: 'stop' | 'camera-flipped' | 'peer-ready' | 'track-ended';
      cameraFacing?: CameraFacing;
      sentAt: string;
    };
