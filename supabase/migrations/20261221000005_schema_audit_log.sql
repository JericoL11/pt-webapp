-- Database schema, part 5 of 7: the transaction log (audit_logs) and the trigger that fills it.

create table public.audit_logs (
  id             bigint generated always as identity primary key,
  table_name     text not null,
  record_id      uuid not null,
  parent_table   text,
  parent_id      uuid,
  action         public.audit_action not null,
  changed_fields text[],
  old_data       jsonb,
  new_data       jsonb,
  remarks        text,
  actor_id       uuid references public.profiles (id),
  -- the actor's name at the time of the change, so history stays readable for roles
  -- that cannot read profiles
  actor_name     text,
  actor_role     public.app_role,
  created_at     timestamptz not null default now()
);

create index audit_logs_record_idx  on public.audit_logs (table_name, record_id, created_at desc);
create index audit_logs_parent_idx  on public.audit_logs (parent_table, parent_id);
create index audit_logs_actor_idx   on public.audit_logs (actor_id);
create index audit_logs_created_idx on public.audit_logs (created_at);

-- ---------------------------------------------------------------------------
-- log_audit(): one trigger function for every business table.
--   insert                         -> create (whole row in new_data)
--   update, only status changed    -> status_change (remarks from app.audit_remarks)
--   update, deleted_at set         -> delete (soft delete; whole old row in old_data)
--   other update                   -> update (only the changed fields in old_data / new_data)
--   update that changes nothing    -> not logged
--   hard delete (system only)      -> delete
-- updated_at and updated_by are ignored when deciding what changed.
-- ---------------------------------------------------------------------------
create function public.log_audit()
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

revoke all on function public.log_audit() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The log is append-only: nobody (not even Admin, not even with SQL) can change or remove a row
-- without first dropping this trigger.
-- ---------------------------------------------------------------------------
create function public.prevent_audit_log_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_logs is append-only' using errcode = '42501';
end;
$$;

create trigger audit_logs_no_update_delete before update or delete on public.audit_logs
  for each row execute function public.prevent_audit_log_changes();
create trigger audit_logs_no_truncate before truncate on public.audit_logs
  for each statement execute function public.prevent_audit_log_changes();

revoke all on function public.prevent_audit_log_changes() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Attach log_audit() to every business table.
-- ---------------------------------------------------------------------------
create trigger z_log_audit after insert or update or delete on public.employees
  for each row execute function public.log_audit();
create trigger z_log_audit after insert or update or delete on public.profiles
  for each row execute function public.log_audit();
create trigger z_log_audit after insert or update or delete on public.customers
  for each row execute function public.log_audit();
create trigger z_log_audit after insert or update or delete on public.vehicles
  for each row execute function public.log_audit();
create trigger z_log_audit after insert or update or delete on public.repair_orders
  for each row execute function public.log_audit();
create trigger z_log_audit after insert or update or delete on public.repair_order_mechanics
  for each row execute function public.log_audit();
create trigger z_log_audit after insert or update or delete on public.payments
  for each row execute function public.log_audit();
create trigger z_log_audit after insert or update or delete on public.expenses
  for each row execute function public.log_audit();
create trigger z_log_audit after insert or update or delete on public.schedule_tasks
  for each row execute function public.log_audit();

-- ---------------------------------------------------------------------------
-- RLS: read only. There is no insert/update/delete grant or policy; only the trigger writes.
--   Admin          every row
--   Manager and Service Admin   every table except profiles
--   Staff          the records they can open (customers, vehicles, repair orders and their
--                  mechanics and payments, their own expenses, their own schedule tasks)
-- ---------------------------------------------------------------------------
alter table public.audit_logs enable row level security;
revoke all on public.audit_logs from public, anon, authenticated;
grant select on public.audit_logs to authenticated;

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

-- ---------------------------------------------------------------------------
-- v_user_names: id -> display name for every login, so any role can show "created by" and
-- "last updated by". Deliberately a definer view (it runs as its owner and ignores RLS on
-- profiles and employees); it exposes only the id and the full name.
-- ---------------------------------------------------------------------------
create view public.v_user_names as
select p.id, btrim(e.first_name || ' ' || e.last_name) as full_name
from public.profiles p
join public.employees e on e.id = p.employee_id;

revoke all on public.v_user_names from public, anon, authenticated;
grant select on public.v_user_names to authenticated;
