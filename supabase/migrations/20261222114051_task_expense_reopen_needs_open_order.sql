-- ============================================================================
-- A scheduled task or an expense can be reopened only while its repair order is still open (not completed, not cancelled).
-- Once the order is finished, its tasks and expenses are final too. The trigger runs for everyone, Admin included. Tasks and expenses
-- without a repair order (overhead, simple schedules) can still be reopened. Cancelling or completing is not affected.
-- ============================================================================

create function public.guard_reopen_finished_order()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'pending' and old.status is distinct from 'pending' and new.repair_order_id is not null
     and exists (select 1 from public.repair_orders o where o.id = new.repair_order_id and o.status in ('completed', 'cancelled')) then
    raise exception 'A task or expense of a completed or cancelled repair order cannot be reopened' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger b_guard_reopen_finished_order before update of status on public.schedule_tasks
  for each row execute function public.guard_reopen_finished_order();
create trigger b_guard_reopen_finished_order before update of status on public.expenses
  for each row execute function public.guard_reopen_finished_order();
