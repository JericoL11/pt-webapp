-- Rollback of 20261222120654_mechanic_role: mechanic and helper logins go back to the Staff role and every rule returns to its
-- previous version. The enum value 'mechanic' (20261222120651) stays: Postgres cannot drop an enum value, and nothing uses it after this.
-- Run with: npx supabase db query --remote --yes -f supabase/rollbacks/20261222120654_mechanic_role.down.sql

-- set_repair_order_mechanics(), update_task_service_note(), transition_status(): previous versions
create or replace function public.set_repair_order_mechanics(p_repair_order_id uuid, p_employee_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[] := coalesce(p_employee_ids, '{}');
begin
  if (select public.auth_role()) is null then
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
  if not (v_role in ('admin', 'manager', 'service_admin') or (v_role = 'staff' and v_owner = v_emp)) then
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
      when 'repair_orders'  then true
      when 'expenses'       then v_role in ('admin', 'manager', 'service_admin')
      when 'schedule_tasks' then v_role in ('admin', 'manager', 'service_admin')
                                 or (v_role = 'staff' and v_owner = v_emp)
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

-- audit_logs: without the mechanic clause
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
  );

drop function public.task_order_refs(uuid[]);
drop policy employees_select_own on public.employees;

-- is_signed_in(): any active profile
create or replace function public.is_signed_in()
returns boolean
language sql
stable
set search_path = ''
as $$ select (select public.auth_role()) is not null $$;

-- guard_profiles(): first back to allowing Staff for field employees, then move their logins back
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
  if v_type = 'field' and new.role is distinct from 'staff' then
    raise exception 'A mechanic or helper login can only have the Staff role' using errcode = '23514';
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

update public.profiles p
   set role = 'staff'
  from public.employees e
 where e.id = p.employee_id and e.employee_type = 'field' and p.role = 'mechanic';
