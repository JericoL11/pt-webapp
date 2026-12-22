-- ===========================================================================
-- ROLLBACK for 20261222011313_payments_locked_after_complete.sql
--
-- Lets payments be deleted again on a completed repair order, lets an unpaid order be completed, and lets a payment be added when the balance is 0. Run only if the migration causes a problem:
--
--   1. npx supabase db query --remote --yes -f supabase/rollbacks/20261222011313_payments_locked_after_complete.down.sql
--   2. npx supabase migration repair --status reverted 20261222011313 --remote
--   3. Revert the app code of this change (git revert).
-- ===========================================================================

begin;

drop trigger if exists b_guard_payment_balance on public.payments;
drop function if exists public.guard_payment_balance();
drop trigger if exists b_guard_complete_paid on public.repair_orders;
drop function if exists public.guard_complete_paid();
drop trigger if exists b_guard_payment_delete on public.payments;
drop function if exists public.guard_payment_delete();

commit;
