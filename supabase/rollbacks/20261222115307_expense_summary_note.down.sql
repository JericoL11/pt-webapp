-- Rolls back 20261222115307_expense_summary_note: removes the edit function, restores the previous transition_status() and drops the column
-- (notes already written are lost).
begin;

drop function if exists public.update_expense_summary_note(uuid, text);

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
  else
    execute format('update public.%I set status = $1 where id = $2', v_table) using p_to, p_id;
  end if;
  perform set_config('app.workflow_write', 'off', true);
  perform set_config('app.audit_remarks', '', true);
end;
$$;

alter table public.expenses drop column if exists summary_note;

commit;
