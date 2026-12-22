-- ===========================================================================
-- A completed or cancelled repair order can never be reopened.
-- Completing an order locks its money (payments, costs, tasks); cancelling it cancels its tasks. Reopening would undo that
-- after the fact, so the order stays finished. A mistake is fixed with a new order. This applies to repair orders only:
-- expenses and scheduled tasks can still be reopened. The trigger runs for everyone, including Admin.
-- ===========================================================================

create function public.guard_repair_order_no_reopen()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status in ('completed', 'cancelled') and new.status = 'pending' then
    raise exception 'A completed or cancelled repair order cannot be reopened' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_repair_order_no_reopen() from public, anon, authenticated;

create trigger b_guard_no_reopen before update of status on public.repair_orders
  for each row execute function public.guard_repair_order_no_reopen();
