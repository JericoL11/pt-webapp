-- A completed or cancelled repair order takes no more expenses: none is added to it, and none is moved onto it.
-- Expenses already on the order can still be completed or cancelled. System writes (imports, demo data) are not blocked.
create function public.guard_expense_needs_open_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or new.repair_order_id is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.repair_order_id is not distinct from old.repair_order_id then
    return new;
  end if;
  if exists (select 1 from public.repair_orders ro where ro.id = new.repair_order_id and ro.status <> 'pending') then
    raise exception 'A completed or cancelled repair order takes no more expenses' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_expense_needs_open_order() from public, anon, authenticated;
create trigger b_guard_expense_needs_open_order before insert or update of repair_order_id on public.expenses
  for each row execute function public.guard_expense_needs_open_order();
