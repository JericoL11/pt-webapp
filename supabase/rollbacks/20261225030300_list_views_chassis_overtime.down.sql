-- ===========================================================================
-- ROLLBACK for 20261225030300_list_views_chassis_overtime.sql
--
-- Both list views as they were before (no chassis_no column, no Overtime word).
--
--   1. npx supabase db query --remote --yes -f supabase/rollbacks/20261225030300_list_views_chassis_overtime.down.sql
--   2. npx supabase migration repair --status reverted 20261225030300 --remote
--   3. Revert the app code of this change (git revert).
-- ===========================================================================

begin;

drop view if exists public.v_repair_order_list;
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
    r.transaction_no, r.ro_no, r.doc_no, c.name, v.plate_no, v.chassis_no, v.serial_no,
    r.status::text, r.payment_status::text,
    case when r.is_warranty then 'warranty' end
  )) as search_text,
  r.transaction_no
from public.repair_orders r
left join public.customers c on c.id = r.customer_id
left join public.vehicles v on v.id = r.vehicle_id
where r.deleted_at is null;
comment on view public.v_repair_order_list is 'Repair orders list page: one row per live order with a lower-case search_text.';
revoke all on public.v_repair_order_list from public, anon, authenticated;
grant select on public.v_repair_order_list to authenticated;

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

commit;
