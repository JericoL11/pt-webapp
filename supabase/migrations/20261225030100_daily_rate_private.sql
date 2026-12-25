-- ===========================================================================
-- The daily rate of mechanics and helpers can now be typed in the app, so the database keeps it private:
-- only Admin and Service Admin (who manage field employees) can read it.
--
--  1. employees.daily_rate can no longer be selected directly by a signed-in user. Every other column still can.
--     Row Level Security works on rows, not columns, so this is a column grant. Writing it is unchanged: the
--     insert and update policies already allow only Admin, and Service Admin for field employees.
--  2. field_daily_rates(): how the app reads the rates; it returns nothing to any other role.
--  3. audit_logs keeps old and new values, the rate included: a Manager no longer reads the log of employees, and a
--     Service Admin reads it for field employees only. (No page shows either of them more than that.)
--
-- A column added to employees later needs its own `grant select (<column>) on public.employees to authenticated`.
-- ===========================================================================

-- 1. ---------------------------------------------------------------------------
revoke select on public.employees from authenticated;
grant select (
  id, employee_no, employee_type, first_name, last_name, job_title, field_position, phone, email, hire_date,
  is_active, account_type, created_at, created_by, updated_at, updated_by, deleted_at
) on public.employees to authenticated;

-- 2. ---------------------------------------------------------------------------
create function public.field_daily_rates(p_employee_id uuid default null)
returns table (employee_id uuid, daily_rate numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.daily_rate
    from public.employees e
   where (select public.auth_role()) in ('admin', 'service_admin')
     and e.employee_type = 'field'
     and e.deleted_at is null
     and e.daily_rate is not null
     and (p_employee_id is null or e.id = p_employee_id)
$$;
revoke all on function public.field_daily_rates(uuid) from public, anon;
grant execute on function public.field_daily_rates(uuid) to authenticated;
comment on function public.field_daily_rates(uuid) is 'Daily rates of mechanics and helpers, for Admin and Service Admin only.';

-- 3. ---------------------------------------------------------------------------
-- Identical to 20261222120654_mechanic_role, except the back office line.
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
