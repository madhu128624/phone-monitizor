import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPairingSchema,
  createSessionRequestSchema,
  locationUpdateSchema,
  notificationPreferencesSchema,
  permissionFeatureSchema,
  redeemPairingSchema,
  sessionTypeSchema,
  formatDuration,
  formatPairingCode,
  formatTimer,
  generatePairingCode,
  getSignalChannelName,
  normalizePairingCode,
} from '../src/index.ts';

test('permissionFeatureSchema allows only location, camera, notifications (no screen_share)', () => {
  assert.equal(permissionFeatureSchema.safeParse('location').success, true);
  assert.equal(permissionFeatureSchema.safeParse('camera').success, true);
  assert.equal(permissionFeatureSchema.safeParse('notifications').success, true);
  assert.equal(permissionFeatureSchema.safeParse('screen_share').success, false);
});

test('sessionTypeSchema allows only camera and location (no screen_share)', () => {
  assert.equal(sessionTypeSchema.safeParse('camera').success, true);
  assert.equal(sessionTypeSchema.safeParse('location').success, true);
  assert.equal(sessionTypeSchema.safeParse('screen_share').success, false);
});

test('createSessionRequestSchema validates camera assistance requests', () => {
  const ok = createSessionRequestSchema.safeParse({
    deviceId: '11111111-1111-4111-8111-111111111101',
    sessionType: 'camera',
    reason: 'Checking room setup via camera.',
    requestedDurationMinutes: 10,
    cameraFacing: 'rear',
  });
  assert.equal(ok.success, true);

  const rejectedScreen = createSessionRequestSchema.safeParse({
    deviceId: '11111111-1111-4111-8111-111111111101',
    sessionType: 'screen_share',
    reason: 'Legacy screen share should be rejected.',
    requestedDurationMinutes: 10,
  });
  assert.equal(rejectedScreen.success, false);
});

test('locationUpdateSchema validates GPS bounds and sharing modes', () => {
  const valid = locationUpdateSchema.safeParse({
    deviceId: '11111111-1111-4111-8111-111111111101',
    latitude: 17.808335,
    longitude: 83.199716,
    accuracyMeters: 24,
    sharingMode: 'ongoing',
  });
  assert.equal(valid.success, true);

  const invalidLat = locationUpdateSchema.safeParse({
    deviceId: '11111111-1111-4111-8111-111111111101',
    latitude: 120,
    longitude: 83.199716,
    sharingMode: 'ongoing',
  });
  assert.equal(invalidLat.success, false);

  const invalidMode = locationUpdateSchema.safeParse({
    deviceId: '11111111-1111-4111-8111-111111111101',
    latitude: 17.8,
    longitude: 83.2,
    sharingMode: 'off',
  });
  assert.equal(invalidMode.success, false);
});

test('createPairingSchema & redeemPairingSchema handle once-per-device pairing codes', () => {
  const req = createPairingSchema.safeParse({
    requestedPermissions: ['location', 'camera', 'notifications'],
  });
  assert.equal(req.success, true);

  const rawCode = generatePairingCode();
  assert.equal(rawCode.length, 8);
  const formatted = formatPairingCode(rawCode);
  assert.equal(formatted.length, 9);
  assert.equal(normalizePairingCode(formatted), rawCode);

  const redeemed = redeemPairingSchema.safeParse({
    pairingCode: formatted.toLowerCase(),
    deviceName: 'Maya Pixel 9',
    platform: 'android',
    grantedPermissions: ['location', 'camera', 'notifications'],
  });
  assert.equal(redeemed.success, true);
});

test('notificationPreferencesSchema omits obsolete screen_share_requests', () => {
  const parsed = notificationPreferencesSchema.safeParse({
    pairing_requests: true,
    pairing_approvals: true,
    camera_requests: true,
    session_ended: true,
    permission_revoked: true,
    push_enabled: true,
    email_enabled: true,
  });
  assert.equal(parsed.success, true);
});

test('utility formatters and WebRTC channel names work accurately', () => {
  assert.equal(formatDuration(125), '2m 05s');
  assert.equal(formatTimer(65), '01:05');
  assert.equal(
    getSignalChannelName('abc-123'),
    'guardian:session:abc-123'
  );
});
