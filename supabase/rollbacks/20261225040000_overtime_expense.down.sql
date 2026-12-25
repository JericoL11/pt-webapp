-- ===========================================================================
-- ROLLBACK for 20261225040000_overtime_expense.sql
--
-- Overtime expenses stay as ordinary expenses of category 'overtime' with their amounts; the hours and rates are lost.
-- The reports count them inside "actual expense" again, so profit does not change.
--
--   1. npx supabase db query --remote --yes -f supabase/rollbacks/20261225040000_overtime_expense.down.sql
--   2. npx supabase migration repair --status reverted 20261225040000 --remote
--   3. Revert the app code of this change (git revert).
-- ===========================================================================

begin;

create or replace view public.v_repair_order_totals with (security_invoker = on) as
select
  ro.id as repair_order_id,
  ro.ro_no,
  ro.customer_id,
  ro.status,
  ro.payment_status,
  ro.total_quotation,
  ro.mechanic_overtime,
  case when (select public.is_back_office())
       then coalesce(e.actual_expense, 0) end as actual_expense,
  case when (select public.is_back_office())
       then ro.total_quotation - ro.mechanic_overtime - coalesce(e.actual_expense, 0) end as profit,
  coalesce(p.amount_paid, 0) as amount_paid,
  ro.total_quotation - coalesce(p.amount_paid, 0) as balance
from public.repair_orders ro
left join lateral (
  select sum(x.amount) as actual_expense
  from public.expenses x
  where x.repair_order_id = ro.id and x.status = 'completed' and x.deleted_at is null
) e on true
left join lateral (
  select sum(pm.amount) as amount_paid
  from public.payments pm
  where pm.repair_order_id = ro.id and pm.deleted_at is null
) p on true
where ro.deleted_at is null;

create or replace view public.v_monthly_pnl with (security_invoker = on) as
with by_ro as (
  select
    date_trunc('month', ro.ro_date)::date as month,
    count(*)                              as ro_count,
    sum(ro.total_quotation)               as total_quotation,
    sum(ro.mechanic_overtime)             as mechanic_overtime,
    sum(coalesce(e.actual_expense, 0))    as actual_expense
  from public.repair_orders ro
  left join lateral (
    select sum(x.amount) as actual_expense
    from public.expenses x
    where x.repair_order_id = ro.id and x.status = 'completed' and x.deleted_at is null
  ) e on true
  where ro.deleted_at is null and ro.status = 'completed' and (select public.is_back_office())
  group by 1
),
overhead as (
  select date_trunc('month', x.expense_date)::date as month, sum(x.amount) as overhead_expense
  from public.expenses x
  where x.repair_order_id is null and x.status = 'completed' and x.deleted_at is null
    and (select public.is_back_office())
  group by 1
)
select
  coalesce(r.month, o.month)                                   as month,
  coalesce(r.ro_count, 0)                                      as ro_count,
  coalesce(r.total_quotation, 0)                               as total_quotation,
  coalesce(r.mechanic_overtime, 0)                             as mechanic_overtime,
  coalesce(r.actual_expense, 0)                                as actual_expense,
  coalesce(r.total_quotation, 0) - coalesce(r.mechanic_overtime, 0) - coalesce(r.actual_expense, 0) as profit,
  coalesce(o.overhead_expense, 0)                              as overhead_expense,
  coalesce(r.total_quotation, 0) - coalesce(r.mechanic_overtime, 0) - coalesce(r.actual_expense, 0)
    - coalesce(o.overhead_expense, 0)                          as net_profit
from by_ro r
full join overhead o on o.month = r.month;

drop function if exists public.save_overtime_expense(date, uuid, numeric, uuid, text, uuid);
drop table if exists public.expense_overtime;
drop trigger if exists b_guard_overtime on public.expenses;
drop function if exists public.guard_overtime();
alter table public.expenses drop constraint if exists expenses_mechanic_only_overtime;
alter table public.expenses drop column if exists mechanic_id;

drop policy audit_logs_select on public.audit_logs;
create policy audit_logs_select on public.audit_logs for select to authenticated
  using (
    (select public.auth_role()) = 'admin'
    or ((select public.auth_role()) in ('manager', 'service_admin') and table_name not in ('profiles', 'employees'))
    or (
      (select public.auth_role()) = 'service_admin'
      and table_name = 'employees'
      and exists (select 1 from public.employees e where e.id = audit_logs.record_id and e.employee_type = 'field')
    )
    or (
      (select public.auth_role()) = 'staff'
      and (
        table_name in ('customers', 'vehicles', 'repair_orders', 'repair_order_mechanics', 'payments')
        or (table_name = 'expenses'
            and exists (select 1 from public.expenses x where x.id = audit_logs.record_id))
        or (table_name = 'expense_attachments'
            and exists (select 1 from public.expenses x where x.id = audit_logs.parent_id))
        or (table_name = 'schedule_tasks'
            and exists (select 1 from public.schedule_tasks t where t.id = audit_logs.record_id))
      )
    )
    or (
      (select public.auth_role()) = 'mechanic'
      and table_name = 'schedule_tasks'
      and exists (select 1 from public.schedule_tasks t where t.id = audit_logs.record_id)
    )
  );

commit;
