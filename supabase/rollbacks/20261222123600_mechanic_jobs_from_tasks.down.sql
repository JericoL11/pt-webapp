-- Rollback of 20261222123600_mechanic_jobs_from_tasks: the per-mechanic report reads repair_order_mechanics again.
-- Run with: npx supabase db query --remote --yes -f supabase/rollbacks/20261222123600_mechanic_jobs_from_tasks.down.sql

drop view if exists public.v_mechanic_jobs;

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

revoke all on public.v_mechanic_jobs from public, anon, authenticated;
grant select on public.v_mechanic_jobs to authenticated;
