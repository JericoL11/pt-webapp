-- The per-mechanic report now counts the work that was really done: completed scheduled tasks of mechanics and
-- helpers on completed repair orders. The app no longer writes repair_order_mechanics (people are put on an order
-- through scheduled tasks), so the old view would have shown nothing.
--
-- A "job" is one completed repair order a person worked on (at least one completed task of theirs on it).
-- The order's quotation is shared equally between the distinct people who completed a task on it.
-- `tasks` is how many completed tasks the person did on those orders.

drop view if exists public.v_mechanic_jobs;

create view public.v_mechanic_jobs with (security_invoker = on) as
with worked as (
  select t.repair_order_id, t.employee_id, count(*) as tasks
  from public.schedule_tasks t
  join public.employees e on e.id = t.employee_id and e.employee_type = 'field'
  where t.status = 'completed' and t.deleted_at is null and t.repair_order_id is not null
  group by t.repair_order_id, t.employee_id
), shared as (
  select w.*, count(*) over (partition by w.repair_order_id) as mechanic_count
  from worked w
)
select
  date_trunc('month', ro.ro_date)::date as month,
  s.employee_id,
  e.employee_no,
  btrim(e.first_name || ' ' || e.last_name) as mechanic_name,
  e.field_position,
  count(*) as jobs,
  sum(ro.total_quotation / s.mechanic_count) as revenue,
  sum(s.tasks) as tasks
from shared s
join public.repair_orders ro on ro.id = s.repair_order_id
join public.employees e on e.id = s.employee_id
where ro.deleted_at is null and ro.status = 'completed'
  and (select public.is_back_office())
group by 1, 2, 3, 4, 5;

revoke all on public.v_mechanic_jobs from public, anon, authenticated;
grant select on public.v_mechanic_jobs to authenticated;
