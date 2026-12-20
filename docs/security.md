# Security & Privacy Architecture

## Non-Negotiable Privacy Rules
1. Every camera and screen-sharing session requires explicit device-owner approval via `public.respond_session_request()`.
2. Native OS permission dialogs and privacy indicators (Android camera/location green dot, foreground service notification, MediaProjection dialog, iOS green camera dot, ReplayKit red recording bar) are **never** hidden, suppressed, or bypassed.
3. Location coordinates are rejected at the database RLS level whenever `devices.location_sharing_mode = 'off'` or expired.
4. Revoking any permission immediately ends active sessions and stops location sharing via the `private.on_permission_revoked()` Postgres trigger.
5. Disconnecting a device immediately revokes all permissions, pending requests, active sessions, and location sharing via `public.disconnect_device()`.

## Database & Auth Hardening
- **No `user_metadata` in RLS:** Roles are stored in `public.profiles.role`, defaulted to `'child'`, and locked against user modification by `private.prevent_role_change()`.
- **No `auth.role()`:** All RLS policies explicitly specify `TO authenticated` and wrap `auth.uid()` in `(select auth.uid())` for optimal query planning.
- **No `anon` access:** `REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;`
- **Pairing link protection:** `private.protect_device_link()` prevents direct `UPDATE devices SET parent_id = ...` hijacking; linking only occurs inside `public.redeem_pairing_code()` using CSPRNG-generated single-use 8-character codes (`extensions.gen_random_bytes`) that expire in 10 minutes.
- **Secrets:** Never expose `SUPABASE_SERVICE_ROLE_KEY` in `apps/web` client code or `apps/mobile`. Only `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` / `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are used client-side.
- **Open-redirect defense:** `/auth/confirm` allows only relative single-slash paths.
