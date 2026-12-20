import type { DevicePlatform, PermissionFeature } from '../types/index';

export const APP_NAME = 'Phone Monitizor';
export const APP_TAGLINE = 'Consent-first family device assistance';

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
    description: 'Allow one-time live camera viewing requests approved directly on the device.',
    consentNote: 'Requires explicit approval for every session and shows the native OS camera indicator at all times.',
  },
  screen_share: {
    feature: 'screen_share',
    label: 'Screen Sharing',
    shortLabel: 'Screen',
    description: 'Allow live screen assistance using the operating system consent prompt.',
    consentNote: 'Uses Android MediaProjection, iOS ReplayKit, or desktop display capture with visible system indicators.',
  },
  notifications: {
    feature: 'notifications',
    label: 'Session Alerts',
    shortLabel: 'Alerts',
    description: 'Receive immediate alerts for pairing requests, active sessions, and revocations.',
    consentNote: 'Keeps both parent and device owner informed whenever access starts, ends, or changes.',
  },
};

export interface PlatformCapability {
  platform: DevicePlatform;
  label: string;
  camera: string;
  screenShare: string;
  location: string;
  notes: string;
}

export const PLATFORM_CAPABILITIES: Record<DevicePlatform, PlatformCapability> = {
  android: {
    platform: 'android',
    label: 'Android',
    camera: 'Native camera permission (expo-camera / CameraX)',
    screenShare: 'Native MediaProjection with system consent dialog & foreground service notification',
    location: 'Native ACCESS_FINE_LOCATION / foreground service banner',
    notes: 'Requires Expo Development Build (APK/AAB). Never suppresses Android privacy indicators.',
  },
  ios: {
    platform: 'ios',
    label: 'iPhone',
    camera: 'Native AVCaptureDevice permission with green OS indicator',
    screenShare: 'ReplayKit Broadcast Upload Extension with red system broadcast bar',
    location: 'Native CoreLocation permission with blue status indicator',
    notes: 'Requires Xcode / EAS iOS build and App Group container for the Broadcast Upload Extension.',
  },
  windows: {
    platform: 'windows',
    label: 'Windows',
    camera: 'Browser / desktop camera prompt with hardware LED',
    screenShare: 'getDisplayMedia() picker with system sharing border & Stop button',
    location: 'Geolocation API permission prompt',
    notes: 'Supported cleanly inside modern Chromium, Edge, and Firefox browsers.',
  },
  macos: {
    platform: 'macos',
    label: 'macOS',
    camera: 'Native / browser camera prompt with green indicator light',
    screenShare: 'Screen Recording TCC permission + display capture picker',
    location: 'CoreLocation / browser geolocation permission',
    notes: 'Browser dashboard works across Safari, Chrome, and Arc with visible OS menu bar indicators.',
  },
  web: {
    platform: 'web',
    label: 'Web Browser',
    camera: 'getUserMedia() explicit browser prompt',
    screenShare: 'getDisplayMedia() explicit picker',
    location: 'Browser Geolocation API (foreground only)',
    notes: 'Full mobile background capabilities require the native Android/iOS companion app.',
  },
};

export const PRIVACY_COMMITMENTS = [
  'Every camera and screen-sharing session requires explicit device-owner approval.',
  'Operating-system privacy indicators, notifications, and permission dialogs are never hidden or bypassed.',
  'Location is never collected or stored when location sharing is turned off.',
  'Revoking a permission or tapping Stop Sharing terminates active sessions immediately.',
  'Every pairing, approval, session, and revocation is recorded in a transparent activity log.',
] as const;

export const ALLOWED_PAIRING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
