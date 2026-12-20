import { z } from 'zod';

export const userRoleSchema = z.enum(['parent', 'child']);
export const devicePlatformSchema = z.enum(['android', 'ios', 'windows', 'macos', 'web']);
export const permissionFeatureSchema = z.enum(['location', 'camera', 'screen_share', 'notifications']);
export const locationSharingModeSchema = z.enum(['off', 'one_time', 'time_limited', 'ongoing']);
export const sessionTypeSchema = z.enum(['camera', 'screen_share', 'location']);
export const cameraFacingSchema = z.enum(['front', 'rear']);

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
});

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Enter your full name.').max(80, 'Name is too long.'),
    email: z.string().trim().email('Enter a valid email address.'),
    password: z
      .string()
      .min(8, 'Use at least 8 characters.')
      .regex(/[A-Z]/, 'Include at least one uppercase letter.')
      .regex(/[0-9]/, 'Include at least one number.'),
    confirmPassword: z.string(),
    role: userRoleSchema,
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
});

export const createPairingSchema = z.object({
  requestedPermissions: z
    .array(permissionFeatureSchema)
    .min(1, 'Select at least one permission to request.'),
});

export const redeemPairingSchema = z.object({
  pairingCode: z
    .string()
    .trim()
    .toUpperCase()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .refine((v) => /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/.test(v), {
      message: 'Enter a valid 8-character pairing code.',
    }),
  deviceName: z.string().trim().min(2, 'Name this device.').max(60, 'Device name is too long.'),
  platform: devicePlatformSchema,
  osVersion: z.string().trim().max(40).optional(),
  appVersion: z.string().trim().max(30).optional(),
  grantedPermissions: z.array(permissionFeatureSchema).default([]),
});

export const createSessionRequestSchema = z.object({
  deviceId: z.string().uuid('Select a valid connected device.'),
  sessionType: sessionTypeSchema,
  reason: z
    .string()
    .trim()
    .min(5, 'Briefly explain why you are requesting access.')
    .max(200, 'Keep the reason under 200 characters.'),
  requestedDurationMinutes: z.number().int().min(1).max(60),
  cameraFacing: cameraFacingSchema.nullable().optional(),
});

export const respondSessionRequestSchema = z.object({
  requestId: z.string().uuid(),
  decision: z.enum(['approve', 'decline']),
});

export const updatePermissionSchema = z.object({
  deviceId: z.string().uuid(),
  feature: permissionFeatureSchema,
  isGranted: z.boolean(),
  grantMode: z.enum(['session_only', 'ongoing', 'disabled']),
  expiresAt: z.string().datetime().nullable().optional(),
});

export const locationUpdateSchema = z.object({
  deviceId: z.string().uuid(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracyMeters: z.number().nonnegative().max(100000).nullable().optional(),
  altitudeMeters: z.number().nullable().optional(),
  speedMps: z.number().nonnegative().nullable().optional(),
  headingDegrees: z.number().min(0).max(360).nullable().optional(),
  sharingMode: z.enum(['one_time', 'time_limited', 'ongoing']),
});

export const notificationPreferencesSchema = z.object({
  pairing_requests: z.boolean(),
  pairing_approvals: z.boolean(),
  camera_requests: z.boolean(),
  screen_share_requests: z.boolean(),
  session_ended: z.boolean(),
  permission_revoked: z.boolean(),
  push_enabled: z.boolean(),
  email_enabled: z.boolean(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type CreatePairingInput = z.infer<typeof createPairingSchema>;
export type RedeemPairingInput = z.infer<typeof redeemPairingSchema>;
export type CreateSessionRequestInput = z.infer<typeof createSessionRequestSchema>;
export type UpdatePermissionInput = z.infer<typeof updatePermissionSchema>;
export type LocationUpdateInput = z.infer<typeof locationUpdateSchema>;
