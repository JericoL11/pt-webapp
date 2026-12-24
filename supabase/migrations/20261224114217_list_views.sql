-- List views for the Repair orders and Expenses pages, which page, search, sort and count on the server.
-- Each row carries what the list shows plus `search_text`: every word a person might type (number, customer, plate,
-- chassis and serial numbers, status words), in lower case. The page asks for one page of rows at a time.
-- Both are security_invoker, so the caller's own RLS on the tables underneath applies (Staff see only their own expenses).

create view public.v_repair_order_list with (security_invoker = on) as
select
  r.id,
  r.ro_no,
  r.ro_date,
  r.created_at,
  c.name as customer_name,
  coalesce(v.plate_no, v.chassis_no, v.serial_no) as vehicle_label,
  r.is_warranty,
  r.status,
  r.payment_status,
  r.total_quotation,
  lower(concat_ws(' ',
    r.ro_no, r.doc_no, c.name, v.plate_no, v.chassis_no, v.serial_no,
    r.status::text, r.payment_status::text,
    case when r.is_warranty then 'warranty' end
  )) as search_text
from public.repair_orders r
left join public.customers c on c.id = r.customer_id
left join public.vehicles v on v.id = r.vehicle_id
where r.deleted_at is null;

comment on view public.v_repair_order_list is 'Repair orders list page: one row per live order with a lower-case search_text.';

-- The category words match CATEGORY_LABELS in features/expenses/expenses.schema.ts.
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

comment on view public.v_expense_list is 'Expenses list page: one row per live expense with a lower-case search_text.';

revoke all on public.v_repair_order_list, public.v_expense_list from public, anon, authenticated;
grant select on public.v_repair_order_list, public.v_expense_list to authenticated;

-- The lists sort newest first by default.
create index if not exists repair_orders_list_order_idx on public.repair_orders (ro_date desc, created_at desc) where deleted_at is null;
create index if not exists expenses_list_order_idx on public.expenses (expense_date desc, created_at desc) where deleted_at is null;
