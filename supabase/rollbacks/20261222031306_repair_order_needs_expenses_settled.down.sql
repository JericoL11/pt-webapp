-- ===========================================================================
-- ROLLBACK for 20261222031306_repair_order_needs_expenses_settled.sql
--
-- Puts guard_complete_paid() back to the version of 20261222011313: complete only when paid, with no check of pending expenses.
-- Run only if the migration causes a problem:
--
--   1. npx supabase db query --remote --yes -f supabase/rollbacks/20261222031306_repair_order_needs_expenses_settled.down.sql
--   2. npx supabase migration repair --status reverted 20261222031306 --remote
--   3. Revert the app code of this change (git revert).
-- ===========================================================================

begin;

create or replace function public.guard_complete_paid()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed'
     and new.payment_status <> 'paid'
     and (new.labor_charge + new.mobilization + new.miscellaneous) > 0 then
    raise exception 'A repair order can only be completed once it is fully paid.' using errcode = '23514';
  end if;
  return new;
end;
$$;

commit;
