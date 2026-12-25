-- ===========================================================================
-- ROLLBACK for 20261225030000_expense_category_overtime.sql
--
-- Postgres cannot remove an enum value, and an unused one is harmless, so the value itself stays. This only moves the
-- expenses that use it to 'other', so the previous app code can show them. Run it before reverting the app code:
--
--   1. npx supabase db query --remote --yes -f supabase/rollbacks/20261225030000_expense_category_overtime.down.sql
--   2. npx supabase migration repair --status reverted 20261225030000 --remote
-- ===========================================================================

begin;

-- Completed and cancelled expenses are locked, and this is not an edit by a person: skip the app's own triggers.
alter table public.expenses disable trigger user;
update public.expenses
   set description = coalesce(nullif(btrim(description), ''), 'Overtime'), category = 'other'
 where category::text = 'overtime';
alter table public.expenses enable trigger user;

commit;
