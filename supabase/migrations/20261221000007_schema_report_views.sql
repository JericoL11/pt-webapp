-- Database schema, part 7 of 7: report views.
--
-- Every view is security_invoker, so the caller's own RLS applies to the tables underneath.
-- The report views also check the role, so Staff get no rows (and no profit figures).
--
-- Profit = total quotation - mechanic overtime - actual expense (completed expenses only).
-- Reports count COMPLETED repair orders only; pending and cancelled ones are left out.
-- Months follow the repair order date, like the monthly sheets in the client's workbook.

-- Per repair order. Open to every role, but the cost and profit columns are null for Staff.
create view public.v_repair_order_totals with (security_invoker = on) as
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

-- Per month: matches the SUMMARY sheet (quotation, expenses, profit). Shop overhead
-- (expenses with no repair order) is shown separately.
create view public.v_monthly_pnl with (security_invoker = on) as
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

-- Completed repair orders with an unpaid balance, and how long they have been waiting.
create view public.v_collectibles with (security_invoker = on) as
select
  ro.id as repair_order_id,
  ro.ro_no,
  ro.ro_date,
  ro.customer_id,
  c.name as customer_name,
  t.total_quotation,
  t.amount_paid,
  t.balance,
  ro.payment_status,
  (current_date - ro.ro_date) as days_outstanding
from public.repair_orders ro
join public.v_repair_order_totals t on t.repair_order_id = ro.id
join public.customers c on c.id = ro.customer_id
where ro.deleted_at is null and ro.status = 'completed' and t.balance > 0
  and (select public.is_back_office());

-- Jobs and revenue per mechanic per month. A repair order with several mechanics shares its
-- revenue equally between them.
create view public.v_mechanic_jobs with (security_invoker = on) as
select
  date_trunc('month', ro.ro_date)::date as month,
  m.employee_id,
  e.employee_no,
  btrim(e.first_name || ' ' || e.last_name) as mechanic_name,
  e.field_position,
  count(*) as jobs,
  sum(ro.total_quotation / n.mechanic_count) as revenue
from public.repair_order_mechanics m
join public.repair_orders ro on ro.id = m.repair_order_id
join public.employees e on e.id = m.employee_id
join lateral (
  select count(*) as mechanic_count
  from public.repair_order_mechanics m2
  where m2.repair_order_id = ro.id and m2.deleted_at is null
) n on true
where m.deleted_at is null and ro.deleted_at is null and ro.status = 'completed'
  and (select public.is_back_office())
group by 1, 2, 3, 4, 5;

-- Revenue and profit per customer.
create view public.v_customer_revenue with (security_invoker = on) as
select
  c.id as customer_id,
  c.name as customer_name,
  c.is_vip,
  count(*) as ro_count,
  sum(t.total_quotation) as total_quotation,
  sum(t.profit) as profit,
  sum(t.amount_paid) as amount_paid,
  sum(t.balance) as balance
from public.v_repair_order_totals t
join public.customers c on c.id = t.customer_id
where t.status = 'completed' and (select public.is_back_office())
group by c.id, c.name, c.is_vip;

-- Under-warranty vs out-of-warranty jobs per month.
create view public.v_warranty_summary with (security_invoker = on) as
select
  date_trunc('month', ro.ro_date)::date as month,
  count(*) filter (where ro.is_warranty)     as warranty_jobs,
  count(*) filter (where not ro.is_warranty) as non_warranty_jobs,
  count(*)                                   as total_jobs,
  coalesce(sum(ro.total_quotation) filter (where ro.is_warranty), 0)     as warranty_quotation,
  coalesce(sum(ro.total_quotation) filter (where not ro.is_warranty), 0) as non_warranty_quotation
from public.repair_orders ro
where ro.deleted_at is null and ro.status = 'completed' and (select public.is_back_office())
group by 1;

-- Status changes only (from, to, reason, who, when). Same visibility as audit_logs.
create view public.v_workflow_history with (security_invoker = on) as
select
  a.id,
  a.table_name,
  a.record_id,
  a.parent_table,
  a.parent_id,
  a.old_data ->> 'status' as from_status,
  a.new_data ->> 'status' as to_status,
  a.remarks,
  a.actor_id,
  a.actor_name,
  a.actor_role,
  a.created_at
from public.audit_logs a
where a.action = 'status_change';

revoke all on public.v_repair_order_totals, public.v_monthly_pnl, public.v_collectibles,
  public.v_mechanic_jobs, public.v_customer_revenue, public.v_warranty_summary,
  public.v_workflow_history from public, anon, authenticated;
grant select on public.v_repair_order_totals, public.v_monthly_pnl, public.v_collectibles,
  public.v_mechanic_jobs, public.v_customer_revenue, public.v_warranty_summary,
  public.v_workflow_history to authenticated;
