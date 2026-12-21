import type { DevicePlatform, PermissionFeature } from '../types/index.ts';

export const APP_NAME = 'Phone Monitizor';
export const APP_TAGLINE = 'Consent-first family camera & location assistance';

export const PAIRING_CODE_LENGTH = 8;
export const PAIRING_CODE_TTL_MINUTES = 129600; // 3 months default
export const SESSION_REQUEST_TTL_MINUTES = 5;

export const PAIRING_EXPIRY_OPTIONS = [
  { label: '10 minutes', shortLabel: '10-minute', minutes: 10 },
  { label: '24 hours', shortLabel: '24-hour', minutes: 1440 },
  { label: '7 days', shortLabel: '7-day', minutes: 10080 },
  { label: '1 month (30 days)', shortLabel: '1-month', minutes: 43200 },
  { label: '3 months (90 days)', shortLabel: '3-month', minutes: 129600 },
  { label: '6 months (180 days)', shortLabel: '6-month', minutes: 259200 },
  { label: '12 months (1 year)', shortLabel: '12-month', minutes: 525600 },
] as const;

export const SESSION_DURATION_OPTIONS = [5, 10, 15, 30, 60] as const;
export const LOCATION_DURATION_OPTIONS = [
  { label: 'One-time share', value: 'one_time', minutes: 0 },
  { label: '15 minutes', value: 'time_limited', minutes: 15 },
  { label: '1 hour', value: 'time_limited', minutes: 60 },
  { label: '8 hours', value: 'time_limited', minutes: 480 },
  { label: 'Ongoing until stopped', value: 'ongoing', minutes: null },
] as const;

export interface PermissionMeta {
  feature: PermissionFeature;
  label: string;
  shortLabel: string;
  description: string;
  consentNote: string;
}

export const PERMISSION_META: Record<PermissionFeature, PermissionMeta> = {
  location: {
    feature: 'location',
    label: 'Location Sharing',
    shortLabel: 'Location',
    description: 'Share current GPS coordinates during one-time, timed, or ongoing sessions.',
    consentNote: 'Never collects coordinates when sharing is off. Device owner sees an active banner and can stop anytime.',
  },
  camera: {
    feature: 'camera',
    label: 'Camera Assistance',
    shortLabel: 'Camera',
    description: 'Allow live camera assistance sessions approved transparently by the device owner.',
    consentNote: 'Uses native OS camera permissions and keeps the system camera privacy indicator visible at all times.',
  },
  notifications: {
    feature: 'notifications',
    label: 'Session Alerts',
    shortLabel: 'Alerts',
    description: 'Receive immediate alerts for pairing events, camera requests, and revocations.',
    consentNote: 'Keeps both parent and device owner informed whenever access starts, ends, or changes.',
  },
};

export interface PlatformCapability {
  platform: DevicePlatform;
  label: string;
  camera: string;
  location: string;
  notes: string;
}

export const PLATFORM_CAPABILITIES: Record<DevicePlatform, PlatformCapability> = {
  android: {
    platform: 'android',
    label: 'Android',
    camera: 'Native Android camera permission + foreground camera service with visible OS indicator',
    location: 'Native ACCESS_FINE_LOCATION + foreground location service banner',
    notes: 'Requires Expo Development Build (APK/AAB). Never hides Android camera or location indicators.',
  },
  ios: {
    platform: 'ios',
    label: 'iPhone',
    camera: 'Native AVCaptureDevice permission with green OS indicator',
    location: 'Native CoreLocation permission with blue status indicator',
    notes: 'Requires Xcode / EAS iOS build with transparent camera and location permissions.',
  },
  windows: {
    platform: 'windows',
    label: 'Windows',
    camera: 'Browser camera prompt with hardware LED over WebRTC',
    location: 'Geolocation API permission prompt',
    notes: 'Parent dashboard works cleanly in Chrome, Edge, and Firefox across networks.',
  },
  macos: {
    platform: 'macos',
    label: 'macOS',
    camera: 'Browser camera prompt with green indicator light over WebRTC',
    location: 'CoreLocation / browser geolocation permission',
    notes: 'Parent dashboard works across Safari, Chrome, and Arc with visible OS indicators.',
  },
  web: {
    platform: 'web',
    label: 'Web Browser',
    camera: 'getUserMedia() explicit browser prompt over WebRTC',
    location: 'Browser Geolocation API (foreground only)',
    notes: 'Full Android background foreground-service capabilities run in the native companion app.',
  },
};

export const PRIVACY_COMMITMENTS = [
  'Devices pair once with explicit owner review and stay linked until disconnected.',
  'Camera assistance uses native camera permissions, foreground indicators, and instant Stop controls.',
  'Operating-system camera and location privacy indicators are never hidden or bypassed.',
  'Location is never collected or stored when location sharing is turned off.',
  'Revoking a permission or disconnecting terminates active camera and location sessions immediately.',
] as const;

export const ALLOWED_PAIRING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
