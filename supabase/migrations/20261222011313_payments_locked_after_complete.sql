-- Three rules that keep a repair order's money right:
--   0. A payment cannot be added once there is no balance left to pay.
--   1. A repair order can only be completed once it is fully paid (a zero-charge order has nothing to pay).
--   2. A payment can only be deleted (soft delete) while its repair order is pending.
-- Once the order is completed the payments are final: payments can still be added, but not taken away.
-- A Manager can reopen the order first if a payment was recorded by mistake. Cancelled orders were already
-- locked by the payments update policy.

create function public.guard_payment_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.workflow_status;
begin
  if new.deleted_at is not null and old.deleted_at is null then
    select ro.status into v_status from public.repair_orders ro where ro.id = new.repair_order_id;
    if v_status is distinct from 'pending' then
      raise exception 'Payments cannot be deleted after the repair order is completed. Reopen it first.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger b_guard_payment_delete before update on public.payments
  for each row execute function public.guard_payment_delete();

revoke all on function public.guard_payment_delete() from public, anon, authenticated;

-- 1. Complete only when paid. Runs on every status change, whoever makes it (transition_status included).
create function public.guard_complete_paid()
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

create trigger b_guard_complete_paid before update on public.repair_orders
  for each row execute function public.guard_complete_paid();

revoke all on function public.guard_complete_paid() from public, anon, authenticated;

-- 0. No payment when the balance is 0. The order row is locked first, so two payments at the same moment cannot both pass.
create function public.guard_payment_balance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total numeric(12, 2);
  v_paid  numeric(12, 2);
begin
  select ro.labor_charge + ro.mobilization + ro.miscellaneous into v_total
  from public.repair_orders ro where ro.id = new.repair_order_id for update;

  select coalesce(sum(p.amount), 0) into v_paid
  from public.payments p where p.repair_order_id = new.repair_order_id and p.deleted_at is null;

  if v_total is not null and v_paid >= v_total then
    raise exception 'This repair order has no balance left to pay.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger b_guard_payment_balance before insert on public.payments
  for each row execute function public.guard_payment_balance();

revoke all on function public.guard_payment_balance() from public, anon, authenticated;
