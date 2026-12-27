-- Overtime: one record per mechanic on a repair order, and the Expenses list shows (and finds) whose overtime it is.
-- A trigger, not a unique index: orders that already have two records keep them; only new ones are refused.
-- A cancelled or deleted record does not count.

create function public.guard_one_overtime()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.category <> 'overtime' or new.repair_order_id is null or new.mechanic_id is null
     or new.status = 'cancelled' or new.deleted_at is not null then
    return new;
  end if;
  -- An ordinary edit or completion of a record that is already counted is left alone.
  if tg_op = 'UPDATE' and old.status <> 'cancelled' and old.deleted_at is null and old.category = 'overtime'
     and old.repair_order_id is not distinct from new.repair_order_id and old.mechanic_id is not distinct from new.mechanic_id then
    return new;
  end if;
  -- Two people saving at once wait for each other.
  perform pg_advisory_xact_lock(hashtextextended(new.repair_order_id::text || new.mechanic_id::text, 0));
  if exists (select 1 from public.expenses x
              where x.repair_order_id = new.repair_order_id and x.mechanic_id = new.mechanic_id and x.category = 'overtime'
                and x.status <> 'cancelled' and x.deleted_at is null and x.id <> new.id) then
    raise exception 'This mechanic already has overtime on this repair order' using errcode = '23505';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_one_overtime() from public, anon, authenticated;

create trigger b_guard_one_overtime before insert or update on public.expenses
  for each row execute function public.guard_one_overtime();

create or replace view public.v_expense_list with (security_invoker = on) as
select
  e.id,
  e.expense_date,
  e.created_at,
  e.category,
  case e.category
    when 'parts' then 'Parts'
    when 'fuel' then 'Fuel'
    when 'meals' then 'Meals'
    when 'transportation' then 'Transportation'
    when 'tools' then 'Tools'
    when 'outsourced' then 'Outsourced work'
    when 'overtime' then 'Overtime'
    else 'Other'
  end as category_label,
  e.description,
  e.amount,
  e.status,
  e.repair_order_id,
  r.ro_no,
  e.created_by,
  u.full_name as entered_by,
  lower(concat_ws(' ',
    e.description, e.category::text,
    case e.category when 'outsourced' then 'outsourced work' end,
    coalesce(r.ro_no, 'overhead'), u.full_name, e.status::text, m.first_name, m.last_name
  )) as search_text,
  nullif(concat_ws(' ', m.first_name, m.last_name), '') as mechanic_name
from public.expenses e
left join public.repair_orders r on r.id = e.repair_order_id
left join public.v_user_names u on u.id = e.created_by
left join public.employees m on m.id = e.mechanic_id
where e.deleted_at is null;
