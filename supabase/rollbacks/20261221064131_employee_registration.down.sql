-- ===========================================================================
-- ROLLBACK for 20261221064131_employee_registration.sql
--
-- Removes the registration function, the password-change function, the unique email index
-- and the profiles.must_change_password column. Run only if the migration causes a problem:
--
--   1. npx supabase db query --remote --yes -f supabase/rollbacks/20261221064131_employee_registration.down.sql
--   2. npx supabase migration repair --status reverted 20261221064131 --remote
--   3. Revert the app code of this step (git revert) and regenerate types:
--      npx supabase gen types typescript --remote > lib/supabase/database.types.ts
--
-- Data note: dropping must_change_password loses the "must change password" markers of any
-- logins created or reset since the migration; those users simply stop being forced to change it.
-- ===========================================================================

begin;

drop function if exists public.register_office_employee(text, text, text, text, text, date, numeric, uuid, text, public.app_role, boolean);
drop function if exists public.finish_password_change();
drop index if exists public.employees_email_key;
alter table public.profiles drop column if exists must_change_password;

commit;
