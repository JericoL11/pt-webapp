-- A repair order cannot be completed while it still has a pending expense. An expense is "settled" once it is completed or
-- cancelled. This extends the "complete only when paid" rule of 20261222011313: same trigger, one more condition.
--
-- The function is security definer, so it counts every pending expense of the order whoever is completing it (a Staff member
-- cannot see other people's expenses through RLS, but the rule must still hold). Reopening is not affected.

create or replace function public.guard_complete_paid()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    if new.payment_status <> 'paid' and (new.labor_charge + new.mobilization + new.miscellaneous) > 0 then
      raise exception 'A repair order can only be completed once it is fully paid.' using errcode = '23514';
    end if;
    if exists (
      select 1 from public.expenses e
      where e.repair_order_id = new.id and e.status = 'pending' and e.deleted_at is null
    ) then
      raise exception 'A repair order cannot be completed while it has pending expenses. Complete or cancel them first.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
