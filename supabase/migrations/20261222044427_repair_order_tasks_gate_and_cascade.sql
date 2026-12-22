-- Scheduled tasks and repair orders, the way work-order software usually does it:
--   1. A repair order cannot be completed while it still has a pending scheduled task. A task is "settled" once it is completed
--      or cancelled. This adds one more condition to the same trigger function as 20261222031306 (paid, no pending expense).
--   2. Cancelling a repair order (or deleting a pending one) cancels its pending tasks. Nothing was done, so nothing is
--      marked as done. Reopening an order does not bring its tasks back.
--
-- Both functions are security definer, so they see every task of the order whoever is acting (RLS would hide other people's
-- tasks from Staff, but the rule must still hold).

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
    if exists (
      select 1 from public.schedule_tasks t
      where t.repair_order_id = new.id and t.status = 'pending' and t.deleted_at is null
    ) then
      raise exception 'A repair order cannot be completed while it has pending tasks. Complete or cancel them first.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create function public.cancel_tasks_of_repair_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason        text;
  v_prev_write    text := coalesce(current_setting('app.workflow_write', true), '');
  v_prev_remarks  text := coalesce(current_setting('app.audit_remarks', true), '');
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    v_reason := 'Repair order ' || new.ro_no || ' was cancelled';
  elsif new.deleted_at is not null and old.deleted_at is null then
    v_reason := 'Repair order ' || new.ro_no || ' was deleted';
  else
    return new;
  end if;

  -- The tasks' own status guard and log_audit() read these two settings. Put back what the order's own change set, because the
  -- order's log_audit() (trigger z_) runs after this one and records the person's reason for the order.
  perform set_config('app.workflow_write', 'on', true);
  perform set_config('app.audit_remarks', v_reason, true);
  update public.schedule_tasks set status = 'cancelled'
  where repair_order_id = new.id and status = 'pending' and deleted_at is null;
  perform set_config('app.workflow_write', v_prev_write, true);
  perform set_config('app.audit_remarks', v_prev_remarks, true);
  return new;
end;
$$;

revoke all on function public.cancel_tasks_of_repair_order() from public, anon, authenticated;

create trigger y_cancel_tasks after update of status, deleted_at on public.repair_orders
  for each row execute function public.cancel_tasks_of_repair_order();
