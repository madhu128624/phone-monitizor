# Security & Privacy Architecture

## Non-Negotiable Privacy Rules
1. Every camera session requires explicit device-owner approval via `public.respond_session_request()`.
2. Native OS permission dialogs, Android foreground services (`camera` and `location`), and system privacy indicators (Android/iOS green camera indicator and location banner) are **never** hidden, suppressed, or bypassed.
3. Location coordinates are rejected at the database RLS level whenever `devices.location_sharing_mode = 'off'` or expired.
4. Revoking any permission immediately ends active sessions and stops location sharing via the `private.on_permission_revoked()` Postgres trigger.
5. Disconnecting a device immediately revokes all permissions, pending requests, active sessions, and location sharing via `public.disconnect_device()`.

## Database & Auth Hardening
- **No `user_metadata` in RLS:** Roles are stored in `public.profiles.role`, defaulted to `'child'`, and locked against user modification by `private.prevent_role_change()`.
- **No `auth.role()`:** All RLS policies explicitly specify `TO authenticated` and wrap `auth.uid()` in `(select auth.uid())` for optimal query planning.
- **No `anon` access:** `REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;`
- **Pairing link protection:** `private.protect_device_link()` prevents direct `UPDATE devices SET parent_id = ...` hijacking; linking only occurs inside `public.redeem_pairing_code()` using CSPRNG-generated single-use 8-character codes (`extensions.gen_random_bytes`) with configurable expiry (10 minutes to 12 months). Once paired, the relationship persists until explicitly disconnected.
- **Secrets:** Never expose `SUPABASE_SERVICE_ROLE_KEY` or TURN credentials (`TURN_SERVER_CREDENTIAL`) in `apps/web` client code or `apps/mobile`. TURN servers are served strictly through the authenticated `/api/webrtc/ice` endpoint.
- **Open-redirect defense:** `/auth/confirm` allows only relative single-slash paths.
