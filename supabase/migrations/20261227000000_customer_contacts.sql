-- Customers: several contact persons each (position, name, phone; one of them is the main one) and a TIN number.
-- customers.contact_person is copied into the contacts and is no longer read or written by the app. The column stays for now,
-- so the app that is live while this is released keeps working.

alter table public.customers add column tin text check (char_length(tin) <= 30);

create table public.customer_contacts (
  id          uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id),
  position    text check (char_length(position) <= 60),
  name        text not null check (btrim(name) <> '' and char_length(name) <= 120),
  phone       text,
  is_main     boolean not null default false,
  created_at  timestamptz not null default now(),
  created_by  uuid references public.profiles (id),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references public.profiles (id),
  deleted_at  timestamptz
);
create index customer_contacts_customer_idx on public.customer_contacts (customer_id) where deleted_at is null;
create unique index customer_contacts_main_key on public.customer_contacts (customer_id) where is_main and deleted_at is null;

-- Before the triggers, so copying the old names does not show up as new entries in every History.
insert into public.customer_contacts (customer_id, name, is_main, created_at, created_by)
select id, left(btrim(contact_person), 120), true, created_at, created_by
from public.customers
where btrim(coalesce(contact_person, '')) <> '';

create trigger c_set_audit_columns before insert or update on public.customer_contacts
  for each row execute function public.set_audit_columns();
create trigger z_log_audit after insert or update or delete on public.customer_contacts
  for each row execute function public.log_audit();

-- Everyone signed in may add, edit and remove contacts, as they may edit the customer. A removed contact is only marked
-- (deleted_at); it stays readable so that removing one does not need a higher role. The app never shows removed ones.
alter table public.customer_contacts enable row level security;
revoke all on public.customer_contacts from public, anon, authenticated;
grant select, insert, update on public.customer_contacts to authenticated;
create policy customer_contacts_select on public.customer_contacts for select to authenticated
  using ((select public.is_signed_in()));
create policy customer_contacts_insert on public.customer_contacts for insert to authenticated
  with check ((select public.is_signed_in()) and deleted_at is null);
create policy customer_contacts_update on public.customer_contacts for update to authenticated
  using ((select public.is_signed_in()) and deleted_at is null)
  with check ((select public.is_signed_in()));

-- A customer and its contacts are saved together, or not at all. Runs as the caller, so Row Level Security and the VIP guard
-- still apply. p_is_vip null leaves VIP as it is. p_contacts is the whole list: a contact left out of it is removed.
create function public.save_customer(
  p_name     text,
  p_contacts jsonb,
  p_tin      text default null,
  p_phone    text default null,
  p_email    text default null,
  p_address  text default null,
  p_is_vip   boolean default null,
  p_id       uuid default null
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id    uuid := p_id;
  v_item  jsonb;
  v_index bigint;
  v_main  bigint;
  v_keep  uuid[];
begin
  if p_id is null then
    -- VIP is only named when it is set, so a role that may not set it can still add a customer.
    insert into public.customers (name, tin, phone, email, address, is_vip)
    values (p_name, p_tin, p_phone, p_email, p_address, coalesce(p_is_vip, false))
    returning id into v_id;
  else
    update public.customers
       set name = p_name, tin = p_tin, phone = p_phone, email = p_email, address = p_address, is_vip = coalesce(p_is_vip, is_vip)
     where id = p_id and deleted_at is null;
    if not found then
      raise exception 'Customer not found' using errcode = 'P0002';
    end if;
  end if;

  -- Exactly one main contact: the first one marked, else the first in the list.
  select coalesce(min(t.ordinality) filter (where (t.value ->> 'isMain')::boolean), 1) into v_main
    from jsonb_array_elements(p_contacts) with ordinality as t;
  select coalesce(array_agg((t.value ->> 'id')::uuid) filter (where coalesce(t.value ->> 'id', '') <> ''), '{}') into v_keep
    from jsonb_array_elements(p_contacts) as t;

  update public.customer_contacts set deleted_at = now()
   where customer_id = v_id and deleted_at is null and id <> all (v_keep);
  -- The old main one gives up the mark first, so two contacts never hold it at once.
  update public.customer_contacts set is_main = false
   where customer_id = v_id and deleted_at is null and is_main
     and id is distinct from nullif(p_contacts -> (v_main::int - 1) ->> 'id', '')::uuid;

  for v_item, v_index in select t.value, t.ordinality from jsonb_array_elements(p_contacts) with ordinality as t loop
    if coalesce(v_item ->> 'id', '') = '' then
      insert into public.customer_contacts (customer_id, position, name, phone, is_main)
      values (v_id, v_item ->> 'position', v_item ->> 'name', v_item ->> 'phone', v_index = v_main);
    else
      update public.customer_contacts
         set position = v_item ->> 'position', name = v_item ->> 'name', phone = v_item ->> 'phone', is_main = (v_index = v_main)
       where id = (v_item ->> 'id')::uuid and customer_id = v_id and deleted_at is null;
      if not found then
        raise exception 'Contact not found' using errcode = 'P0002';
      end if;
    end if;
  end loop;

  return v_id;
end;
$$;
revoke all on function public.save_customer(text, jsonb, text, text, text, text, boolean, uuid) from public, anon;
grant execute on function public.save_customer(text, jsonb, text, text, text, text, boolean, uuid) to authenticated;

-- The History of a customer includes its contacts.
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
    when 'expense_attachments' then
      v_parent_table := 'expenses';       v_parent_id := (v_row ->> 'expense_id')::uuid;
    when 'customer_contacts', 'vehicles', 'repair_orders' then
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

drop policy audit_logs_select on public.audit_logs;
create policy audit_logs_select on public.audit_logs for select to authenticated
  using (
    (select public.auth_role()) = 'admin'
    or ((select public.auth_role()) in ('manager', 'service_admin') and table_name not in ('profiles', 'employees', 'expense_overtime'))
    or ((select public.auth_role()) = 'service_admin' and table_name = 'expense_overtime')
    or (
      (select public.auth_role()) = 'service_admin'
      and table_name = 'employees'
      and exists (select 1 from public.employees e where e.id = audit_logs.record_id and e.employee_type = 'field')
    )
    or (
      (select public.auth_role()) = 'staff'
      and (
        table_name in ('customers', 'customer_contacts', 'vehicles', 'repair_orders', 'repair_order_mechanics', 'payments')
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

-- Transaction logs know the new table.
create or replace view public.v_audit_log_list with (security_invoker = on) as
with named as (
  select
    a.id, a.created_at, a.action, a.table_name, a.record_id, a.actor_name, a.actor_role, a.changed_fields, a.old_data, a.new_data, a.remarks,
    case a.table_name
      when 'customers' then 'Customers'
      when 'vehicles' then 'Vehicles'
      when 'customer_contacts' then 'Customer contacts'
      when 'vehicle_brands' then 'Vehicle brands'
      when 'employees' then 'Employees'
      when 'profiles' then 'Users'
      when 'repair_orders' then 'Repair orders'
      when 'repair_order_mechanics' then 'Repair order mechanics'
      when 'payments' then 'Payments'
      when 'expenses' then 'Expenses'
      when 'expense_overtime' then 'Overtime'
      when 'expense_attachments' then 'Expense files'
      when 'schedule_tasks' then 'Tasks'
      else a.table_name
    end as module_label,
    case a.action::text
      when 'create' then 'Created'
      when 'update' then 'Updated'
      when 'status_change' then 'Status changed'
      else 'Deleted'
    end as action_label,
    case a.table_name
      when 'customers' then (select c.name from public.customers c where c.id = a.record_id)
      when 'vehicles' then (select coalesce(v.plate_no, v.chassis_no, v.serial_no) from public.vehicles v where v.id = a.record_id)
      when 'customer_contacts' then (select k.name from public.customer_contacts k where k.id = a.record_id)
      when 'vehicle_brands' then (select b.name from public.vehicle_brands b where b.id = a.record_id)
      when 'employees' then (select concat_ws(' ', e.first_name, e.last_name) from public.employees e where e.id = a.record_id)
      when 'profiles' then (select p.username from public.profiles p where p.id = a.record_id)
      when 'repair_orders' then (select r.ro_no from public.repair_orders r where r.id = a.record_id)
      when 'repair_order_mechanics' then (
        select concat_ws(' · ', r.ro_no, concat_ws(' ', e.first_name, e.last_name))
        from public.repair_order_mechanics m
        left join public.repair_orders r on r.id = m.repair_order_id
        left join public.employees e on e.id = m.employee_id
        where m.id = a.record_id)
      when 'payments' then (
        select r.ro_no from public.payments p join public.repair_orders r on r.id = p.repair_order_id where p.id = a.record_id)
      when 'expenses' then (
        select concat_ws(' · ', coalesce(x.description, initcap(x.category::text)), to_char(x.expense_date, 'Mon FMDD, YYYY'))
        from public.expenses x where x.id = a.record_id)
      when 'expense_overtime' then (
        select concat_ws(' ', e.first_name, e.last_name)
        from public.expense_overtime o
        join public.expenses x on x.id = o.expense_id
        join public.employees e on e.id = x.mechanic_id
        where o.id = a.record_id)
      when 'expense_attachments' then (select f.file_name from public.expense_attachments f where f.id = a.record_id)
      when 'schedule_tasks' then (select t.title from public.schedule_tasks t where t.id = a.record_id)
    end as record_label
  from public.audit_logs a
)
select
  n.*,
  lower(concat_ws(' ',
    n.module_label, n.action_label, n.record_label, n.actor_name, replace(n.actor_role::text, '_', ' '),
    replace(replace(array_to_string(n.changed_fields, ' '), '_id', ''), '_', ' '), n.remarks
  )) as search_text
from named n;
