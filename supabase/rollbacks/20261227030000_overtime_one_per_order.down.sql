-- Undo 20261227030000_overtime_one_per_order.
begin;

drop trigger b_guard_one_overtime on public.expenses;
drop function public.guard_one_overtime();

drop view public.v_expense_list;
create view public.v_expense_list with (security_invoker = on) as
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
    coalesce(r.ro_no, 'overhead'), u.full_name, e.status::text
  )) as search_text
from public.expenses e
left join public.repair_orders r on r.id = e.repair_order_id
left join public.v_user_names u on u.id = e.created_by
where e.deleted_at is null;

revoke all on public.v_expense_list from public, anon, authenticated;
grant select on public.v_expense_list to authenticated;

delete from supabase_migrations.schema_migrations where version = '20261227030000';
commit;
