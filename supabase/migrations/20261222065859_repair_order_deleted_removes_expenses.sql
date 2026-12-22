-- ===========================================================================
-- Deleting a repair order also removes its expenses and its scheduled tasks.
-- A repair order is deleted with a soft delete (deleted_at). Its expenses stayed in the Expenses list, and its tasks stayed on the
-- Scheduler (cancelled), tied to an order that no longer exists. Now the same change soft-deletes every expense and every
-- scheduled task of the order, whatever its status, so they leave the lists, the totals and the calendar. Each record's
-- History keeps its entries and gets a "deleted" entry. Attachments of those expenses stay with them (the files are not
-- removed). Cancelling an order does not touch its expenses; it still cancels its pending tasks (trigger y_cancel_tasks).
-- ===========================================================================

create function public.remove_children_of_repair_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    update public.expenses set deleted_at = new.deleted_at
    where repair_order_id = new.id and deleted_at is null;
    update public.schedule_tasks set deleted_at = new.deleted_at
    where repair_order_id = new.id and deleted_at is null;
  end if;
  return new;
end;
$$;

revoke all on function public.remove_children_of_repair_order() from public, anon, authenticated;

create trigger y_remove_children after update of deleted_at on public.repair_orders
  for each row execute function public.remove_children_of_repair_order();
