-- ============================================================================
-- The service note of a completed task can be corrected.
-- A completed task is locked (no update policy applies to it), so the note gets its own function: update_task_service_note()
-- changes only that column, on a completed task, for back office or for the person the task is assigned to. A mechanic's or helper's
-- task keeps needing a note (it cannot be blanked); an office task may be left without one. Every change is in the History (log_audit).
-- ============================================================================

create function public.update_task_service_note(p_id uuid, p_note text)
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

revoke all on function public.update_task_service_note(uuid, text) from public, anon;
grant execute on function public.update_task_service_note(uuid, text) to authenticated;
