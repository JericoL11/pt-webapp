-- ============================================================================
-- Mechanic logins see only their own tasks.
--
-- A mechanic or helper (a field employee) used to sign in as Staff, so they could open, edit and complete any repair order,
-- see payments and customers, and enter expenses. They now get their own role, 'mechanic', which may only:
--   * read their own scheduled tasks and complete them (with the service note), and correct that note afterwards;
--   * read the History of those tasks;
--   * read their own employee record (their name in the app) and the number and status of the repair orders they have a
--     task on (through task_order_refs(), never the order's money).
-- Everything else is refused by default: is_signed_in() now means "signed in with an office role", and every policy that
-- opened a table to any login is built on it.
--
--   1. guard_profiles(): a field employee's login is always 'mechanic'; an office employee's never is.
--   2. Existing mechanic and helper logins move from 'staff' to 'mechanic' (logged in the History).
--   3. is_signed_in() = admin, manager, service_admin or staff.
--   4. employees: a mechanic reads their own row.
--   5. task_order_refs(): number and status of the repair orders behind the caller's tasks.
--   6. audit_logs: a mechanic reads the History of their own tasks.
--   7. transition_status(): a mechanic completes only their own task; repair orders need an office role.
--   8. update_task_service_note(): the person assigned may be Staff or a mechanic.
--   9. set_repair_order_mechanics(): office roles only.
-- ============================================================================

-- 1. ---------------------------------------------------------------------------
create or replace function public.guard_profiles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_type public.employee_type;
begin
  select e.employee_type into v_type from public.employees e where e.id = new.employee_id;
  if v_type is null then
    raise exception 'A login needs an employee' using errcode = '23514';
  end if;
  if v_type = 'field' and new.role is distinct from 'mechanic' then
    raise exception 'A mechanic or helper login can only have the Mechanic role' using errcode = '23514';
  end if;
  if v_type = 'office' and new.role = 'mechanic' then
    raise exception 'The Mechanic role is only for mechanics and helpers' using errcode = '23514';
  end if;

  if tg_op = 'UPDATE'
     and (select auth.uid()) = old.id
     and (new.role is distinct from old.role or new.is_active is false) then
    raise exception 'You cannot change your own role or deactivate your own account'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

-- 2. ---------------------------------------------------------------------------
update public.profiles p
   set role = 'mechanic'
  from public.employees e
 where e.id = p.employee_id and e.employee_type = 'field' and p.role is distinct from 'mechanic';

-- 3. ---------------------------------------------------------------------------
-- Signed in with an active profile and an office role. A mechanic login is signed in too, but every rule that opens a table
-- to "anyone signed in" means the office, so the mechanic is left out here and given only what the rules below allow.
create or replace function public.is_signed_in()
returns boolean
language sql
stable
set search_path = ''
as $$ select coalesce((select public.auth_role()) in ('admin', 'manager', 'service_admin', 'staff'), false) $$;

-- 4. ---------------------------------------------------------------------------
create policy employees_select_own on public.employees for select to authenticated
  using (deleted_at is null and id = (select public.auth_employee_id()));

-- 5. ---------------------------------------------------------------------------
-- The number and status of repair orders, for the task pages. The office sees every order it can open; a mechanic only the
-- orders they have a task on. It returns no money, so a mechanic never sees what the customer is charged.
create function public.task_order_refs(p_ids uuid[])
returns table (id uuid, ro_no text, status public.workflow_status)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.ro_no, o.status
    from public.repair_orders o
   where o.id = any (coalesce(p_ids, '{}'))
     and (
       ((select public.is_signed_in()) and (o.deleted_at is null or (select public.is_back_office())))
       or ((select public.auth_role()) = 'mechanic' and o.deleted_at is null and exists (
             select 1 from public.schedule_tasks t
              where t.repair_order_id = o.id and t.deleted_at is null and t.employee_id = (select public.auth_employee_id())))
     )
$$;
revoke all on function public.task_order_refs(uuid[]) from public, anon;
grant execute on function public.task_order_refs(uuid[]) to authenticated;

-- 6. ---------------------------------------------------------------------------
drop policy audit_logs_select on public.audit_logs;
create policy audit_logs_select on public.audit_logs for select to authenticated
  using (
    (select public.auth_role()) = 'admin'
    or ((select public.auth_role()) in ('manager', 'service_admin') and table_name <> 'profiles')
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

-- 7. ---------------------------------------------------------------------------
-- transition_status(): identical to the previous version (20261222115307), except who may complete:
-- a repair order needs an office role, and a task may be completed by its own Staff or mechanic.
create or replace function public.transition_status(
  p_entity  text,
  p_id      uuid,
  p_to      public.workflow_status,
  p_remarks text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role    public.app_role := (select public.auth_role());
  v_emp     uuid := (select public.auth_employee_id());
  v_table   text;
  v_from    public.workflow_status;
  v_owner   uuid;
  v_remarks text := nullif(btrim(p_remarks), '');
  v_allowed boolean;
begin
  if v_role is null then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  v_table := case p_entity
    when 'repair_order'  then 'repair_orders'
    when 'expense'       then 'expenses'
    when 'schedule_task' then 'schedule_tasks'
  end;
  if v_table is null then
    raise exception 'Unknown entity: %', p_entity using errcode = '22023';
  end if;

  -- lock the row and read where it stands now
  if v_table = 'schedule_tasks' then
    select t.status, t.employee_id into v_from, v_owner
    from public.schedule_tasks t where t.id = p_id and t.deleted_at is null for update;
  else
    execute format('select status from public.%I where id = $1 and deleted_at is null for update', v_table)
      into v_from using p_id;
  end if;
  if v_from is null then
    raise exception 'Record not found' using errcode = 'P0002';
  end if;

  if not (
    (v_from = 'pending' and p_to in ('completed', 'cancelled'))
    or (v_from in ('completed', 'cancelled') and p_to = 'pending')
  ) then
    raise exception 'A % record cannot move to %', v_from, p_to using errcode = '23514';
  end if;

  if p_to = 'completed' then
    v_allowed := case v_table
      when 'repair_orders'  then v_role in ('admin', 'manager', 'service_admin', 'staff')
      when 'expenses'       then v_role in ('admin', 'manager', 'service_admin')
      when 'schedule_tasks' then v_role in ('admin', 'manager', 'service_admin')
                                 or (v_role in ('staff', 'mechanic') and v_owner = v_emp)
    end;
  else
    v_allowed := v_role in ('admin', 'manager', 'service_admin');
  end if;
  if not v_allowed then
    raise exception 'Your role cannot make this change' using errcode = '42501';
  end if;

  if p_to = 'cancelled' and v_remarks is null then
    raise exception 'A reason is required to cancel' using errcode = '23514';
  end if;

  -- the log_audit() trigger reads these two settings and records the reason
  perform set_config('app.workflow_write', 'on', true);
  perform set_config('app.audit_remarks', coalesce(v_remarks, ''), true);
  if v_table = 'schedule_tasks' and p_to = 'completed' then
    update public.schedule_tasks set status = p_to, service_note = v_remarks where id = p_id;
  elsif v_table = 'expenses' and p_to = 'completed' then
    update public.expenses set status = p_to, summary_note = v_remarks where id = p_id;
  else
    execute format('update public.%I set status = $1 where id = $2', v_table) using p_to, p_id;
  end if;
  perform set_config('app.workflow_write', 'off', true);
  perform set_config('app.audit_remarks', '', true);
end;
$$;

-- 8. ---------------------------------------------------------------------------
create or replace function public.update_task_service_note(p_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role   public.app_role := (select public.auth_role());
  v_emp    uuid := (select public.auth_employee_id());
  v_status public.workflow_status;
  v_owner  uuid;
  v_note   text := nullif(btrim(p_note), '');
  v_field  boolean;
begin
  if v_role is null then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select t.status, t.employee_id into v_status, v_owner
  from public.schedule_tasks t where t.id = p_id and t.deleted_at is null for update;
  if v_status is null then
    raise exception 'Record not found' using errcode = 'P0002';
  end if;
  if not (v_role in ('admin', 'manager', 'service_admin') or (v_role in ('staff', 'mechanic') and v_owner = v_emp)) then
    raise exception 'Your role cannot make this change' using errcode = '42501';
  end if;
  if v_status <> 'completed' then
    raise exception 'Only a completed task has a service note' using errcode = '23514';
  end if;
  select (e.employee_type = 'field') into v_field from public.employees e where e.id = v_owner;
  if v_field and v_note is null then
    raise exception 'A service note is required to complete a mechanic''s task' using errcode = '23514';
  end if;
  update public.schedule_tasks set service_note = v_note where id = p_id;
end;
$$;

-- 9. ---------------------------------------------------------------------------
create or replace function public.set_repair_order_mechanics(p_repair_order_id uuid, p_employee_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[] := coalesce(p_employee_ids, '{}');
begin
  if not (select public.is_signed_in()) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  perform 1 from public.repair_orders ro
   where ro.id = p_repair_order_id and ro.status = 'pending' and ro.deleted_at is null
     for update;
  if not found then
    raise exception 'Only a pending repair order can be changed' using errcode = '23514';
  end if;

  update public.repair_order_mechanics m
     set deleted_at = now()
   where m.repair_order_id = p_repair_order_id and m.deleted_at is null
     and not (m.employee_id = any (v_ids));

  insert into public.repair_order_mechanics (repair_order_id, employee_id)
  select distinct p_repair_order_id, e
    from unnest(v_ids) as e
   where not exists (
     select 1 from public.repair_order_mechanics m
      where m.repair_order_id = p_repair_order_id and m.employee_id = e and m.deleted_at is null
   );
end;
$$;
