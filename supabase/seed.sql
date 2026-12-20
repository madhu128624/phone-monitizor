-- ============================================================================
-- GUARDIAN — Seed file (safe placeholder)
-- Auth users are created via Supabase Auth signup or Dashboard > Authentication.
-- Because `profiles.id` references `auth.users(id)`, populate test accounts via
-- the registration UI so the `private.handle_new_user()` trigger creates both
-- `public.profiles` and `public.notification_preferences` securely.
-- ============================================================================
select 'GUARDIAN schema ready — register Parent and Child accounts via Auth UI.' as status;
