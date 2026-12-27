-- Vehicles: an engine number, the date of purchase with the warranty length in months (the app works the last day of the
-- warranty out from them; warranty_until is still what counts), and vehicle types as a list the shop keeps
-- (Vehicles > Vehicle types), like the brands. vehicles.unit_type is copied into the new list and is no longer read or
-- written by the app; the column stays for now, so the app that is live while this is released keeps working.

create table public.vehicle_types (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (btrim(name) <> '' and char_length(name) <= 60),
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id),
  -- Only a type that no vehicle has can be deleted (soft); its History stays.
  deleted_at timestamptz
);
create unique index vehicle_types_name_key on public.vehicle_types (lower(btrim(name))) where deleted_at is null;

-- A starting list, then every other type already typed on a vehicle.
insert into public.vehicle_types (name) values
  ('Aluminum van'), ('Backhoe'), ('Boom truck'), ('Cargo truck'), ('Dump truck'), ('Excavator'), ('Flatbed truck'), ('Forklift'), ('Light truck'), ('Loader'), ('Pickup'), ('Prime mover'), ('Refrigerated van'), ('Tanker'), ('Tractor head'), ('Transit mixer'), ('Water truck'), ('Wing van');
insert into public.vehicle_types (name)
select min(left(btrim(unit_type), 60)) from public.vehicles
where btrim(coalesce(unit_type, '')) <> ''
group by lower(left(btrim(unit_type), 60))
on conflict do nothing;

alter table public.vehicles
  add column vehicle_type_id uuid references public.vehicle_types (id),
  add column engine_no       text check (char_length(engine_no) <= 60),
  add column purchase_date   date,
  add column warranty_months integer check (warranty_months between 1 and 600);
create index vehicles_type_idx on public.vehicles (vehicle_type_id) where deleted_at is null;

-- The copy is not a change anyone made: keep it out of "last changed" and the History.
alter table public.vehicles disable trigger user;
update public.vehicles v set vehicle_type_id = y.id
from public.vehicle_types y
where lower(btrim(y.name)) = lower(left(btrim(v.unit_type), 60));
alter table public.vehicles enable trigger user;

create function public.guard_vehicle_type()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.vehicle_type_id is not null
     and (tg_op = 'INSERT' or new.vehicle_type_id is distinct from old.vehicle_type_id)
     and not exists (select 1 from public.vehicle_types y where y.id = new.vehicle_type_id and y.is_active and y.deleted_at is null) then
    raise exception 'This vehicle type is switched off' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_vehicle_type() from public, anon, authenticated;
create trigger b_guard_vehicle_type before insert or update on public.vehicles
  for each row execute function public.guard_vehicle_type();

create function public.guard_vehicle_type_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.deleted_at is not null and old.deleted_at is null and exists (
    select 1 from public.vehicles v join public.customers c on c.id = v.customer_id
    where v.vehicle_type_id = new.id and v.deleted_at is null and c.deleted_at is null
  ) then
    raise exception 'This vehicle type has vehicles' using errcode = '23503';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_vehicle_type_delete() from public, anon, authenticated;
create trigger b_guard_vehicle_type_delete before update on public.vehicle_types
  for each row execute function public.guard_vehicle_type_delete();

alter table public.vehicle_types enable row level security;
revoke all on public.vehicle_types from public, anon, authenticated;
grant select, insert, update on public.vehicle_types to authenticated;
create policy vehicle_types_select on public.vehicle_types for select to authenticated
  using ((select public.is_signed_in()));
create policy vehicle_types_insert on public.vehicle_types for insert to authenticated
  with check ((select public.is_back_office()));
create policy vehicle_types_update on public.vehicle_types for update to authenticated
  using ((select public.is_back_office()) and deleted_at is null) with check ((select public.is_back_office()));

create trigger c_set_audit_columns before insert or update on public.vehicle_types
  for each row execute function public.set_audit_columns();
create trigger z_log_audit after insert or update or delete on public.vehicle_types
  for each row execute function public.log_audit();

-- The Repair orders search also finds an engine number.
create or replace view public.v_repair_order_list with (security_invoker = on) as
select
  r.id,
  r.ro_no,
  r.ro_date,
  r.created_at,
  c.name as customer_name,
  coalesce(v.plate_no, v.chassis_no, v.serial_no) as vehicle_label,
  r.is_warranty,
  r.status,
  r.payment_status,
  r.total_quotation,
  lower(concat_ws(' ',
    r.transaction_no, r.ro_no, r.doc_no, c.name, v.plate_no, v.chassis_no, v.serial_no, v.engine_no,
    r.status::text, r.payment_status::text,
    case when r.is_warranty then 'warranty' end
  )) as search_text,
  r.transaction_no,
  v.chassis_no
from public.repair_orders r
left join public.customers c on c.id = r.customer_id
left join public.vehicles v on v.id = r.vehicle_id
where r.deleted_at is null;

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
      when 'vehicle_types' then 'Vehicle types'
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
      when 'vehicle_types' then (select y.name from public.vehicle_types y where y.id = a.record_id)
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
