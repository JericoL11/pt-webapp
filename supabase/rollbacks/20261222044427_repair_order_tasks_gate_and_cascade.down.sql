-- Undo 20261222044427: drop the cascade and put back the previous guard_complete_paid() (paid, and no pending expense).
-- Tasks that were cancelled by the cascade stay cancelled.
begin;

drop trigger if exists y_cancel_tasks on public.repair_orders;
drop function if exists public.cancel_tasks_of_repair_order();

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

commit;
