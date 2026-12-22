-- ===========================================================================
-- ROLLBACK for 20261222000042_repair_order_number.sql
--
-- Removes automatic RO numbers and the set_repair_order_mechanics() function. Existing repair orders keep their numbers; new ones must be given
-- a number by hand again. Run only if the migration causes a problem:
--
--   1. npx supabase db query --remote --yes -f supabase/rollbacks/20261222000042_repair_order_number.down.sql
--   2. npx supabase migration repair --status reverted 20261222000042 --remote
--   3. Revert the app code of this step (git revert).
-- ===========================================================================

begin;

drop function if exists public.set_repair_order_mechanics(uuid, uuid[]);
drop trigger if exists b_assign_ro_no on public.repair_orders;
drop trigger if exists b_immutable_columns on public.repair_orders;
drop function if exists public.assign_ro_no();
alter table public.repair_orders alter column ro_no drop default;
drop sequence if exists public.repair_order_seq;

commit;
