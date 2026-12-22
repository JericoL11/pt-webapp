-- ===========================================================================
-- ROLLBACK for 20261222014945_expense_attachments.sql
--
-- Removes the attachments table, the storage rules and the bucket, puts back the previous log_audit() and audit policy,
-- and makes expense editing Admin and Manager only again. Files already uploaded are deleted with the bucket.
--
--   1. npx supabase db query --remote --yes -f supabase/rollbacks/20261222014945_expense_attachments.down.sql
--   2. npx supabase migration repair --status reverted 20261222014945 --remote
--   3. Revert the app code of this change (git revert) and regenerate types.
-- ===========================================================================

begin;

drop policy if exists expense_files_select on storage.objects;
drop policy if exists expense_files_insert on storage.objects;
drop policy if exists expense_files_delete on storage.objects;
-- Storage refuses plain deletes unless this setting is on (it protects against orphaned files).
set local storage.allow_delete_query = 'true';
delete from storage.objects where bucket_id = 'expense-attachments';
delete from storage.buckets where id = 'expense-attachments';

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
        or (table_name = 'schedule_tasks'
            and exists (select 1 from public.schedule_tasks t where t.id = audit_logs.record_id))
      )
    )
  );

create or replace function public.log_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_row     jsonb;
  v_old     jsonb;
  v_action  public.audit_action;
  v_changed text[];
  v_old_d   jsonb;
  v_new_d   jsonb;
  v_remarks text;
  v_parent_table text;
  v_parent_id    uuid;
  v_name    text;
  v_role    public.app_role;
begin
  if tg_op = 'INSERT' then
    v_row := to_jsonb(new);
    v_action := 'create';
    v_new_d := v_row;
  elsif tg_op = 'DELETE' then
    v_row := to_jsonb(old);
    v_action := 'delete';
    v_old_d := v_row;
  else
    v_row := to_jsonb(new);
    v_old := to_jsonb(old);

    select array_agg(k order by k) into v_changed
    from jsonb_object_keys(v_row) as k
    where k not in ('updated_at', 'updated_by') and (v_row -> k) is distinct from (v_old -> k);

    if v_changed is null then
      return null;
    end if;

    if v_old ->> 'deleted_at' is null and v_row ->> 'deleted_at' is not null then
      v_action := 'delete';
      v_old_d := v_old;
    elsif v_changed = array['status'] then
      v_action := 'status_change';
      v_old_d := jsonb_build_object('status', v_old -> 'status');
      v_new_d := jsonb_build_object('status', v_row -> 'status');
      v_remarks := nullif(btrim(coalesce(current_setting('app.audit_remarks', true), '')), '');
    else
      v_action := 'update';
      select jsonb_object_agg(k, v_old -> k), jsonb_object_agg(k, v_row -> k)
        into v_old_d, v_new_d
      from unnest(v_changed) as k;
    end if;
  end if;

  -- the record this one belongs to, so its details page can show child changes too
  case tg_table_name
    when 'payments', 'repair_order_mechanics' then
      v_parent_table := 'repair_orders';  v_parent_id := (v_row ->> 'repair_order_id')::uuid;
    when 'expenses', 'schedule_tasks' then
      if v_row ->> 'repair_order_id' is not null then
        v_parent_table := 'repair_orders'; v_parent_id := (v_row ->> 'repair_order_id')::uuid;
      end if;
    when 'vehicles', 'repair_orders' then
      v_parent_table := 'customers';      v_parent_id := (v_row ->> 'customer_id')::uuid;
    when 'profiles' then
      v_parent_table := 'employees';      v_parent_id := (v_row ->> 'employee_id')::uuid;
    else
      null;
  end case;

  if v_uid is not null then
    select p.role, btrim(e.first_name || ' ' || e.last_name)
      into v_role, v_name
    from public.profiles p
    join public.employees e on e.id = p.employee_id
    where p.id = v_uid;
  end if;

  insert into public.audit_logs (
    table_name, record_id, parent_table, parent_id, action, changed_fields,
    old_data, new_data, remarks, actor_id, actor_name, actor_role
  ) values (
    tg_table_name, (v_row ->> 'id')::uuid, v_parent_table, v_parent_id, v_action, v_changed,
    v_old_d, v_new_d, v_remarks,
    case when v_role is not null then v_uid end, v_name, v_role
  );

  return null;
end;
$$;

drop table public.expense_attachments;
drop function public.guard_attachment_limit();

drop policy expenses_update on public.expenses;
create policy expenses_update on public.expenses for update to authenticated
  using (deleted_at is null and status = 'pending' and (select public.auth_role()) in ('admin', 'manager'))
  with check ((select public.auth_role()) in ('admin', 'manager'));

commit;
