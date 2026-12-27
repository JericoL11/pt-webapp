-- Undoes 20261227010000_vehicle_types_engine. The chosen type's name goes back into vehicles.unit_type; engine numbers, purchase dates and
-- warranty months are lost. Log entries about vehicle types stay (the log is append-only).
begin;

alter table public.vehicles disable trigger user;
update public.vehicles v set unit_type = y.name from public.vehicle_types y where y.id = v.vehicle_type_id;
alter table public.vehicles enable trigger user;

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
    r.transaction_no, r.ro_no, r.doc_no, c.name, v.plate_no, v.chassis_no, v.serial_no,
    r.status::text, r.payment_status::text,
    case when r.is_warranty then 'warranty' end
  )) as search_text,
  r.transaction_no,
  v.chassis_no
from public.repair_orders r
left join public.customers c on c.id = r.customer_id
left join public.vehicles v on v.id = r.vehicle_id
where r.deleted_at is null;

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

drop trigger b_guard_vehicle_type on public.vehicles;
drop function public.guard_vehicle_type();
alter table public.vehicles
  drop column vehicle_type_id,
  drop column engine_no,
  drop column purchase_date,
  drop column warranty_months;
drop table public.vehicle_types;
drop function public.guard_vehicle_type_delete();

delete from supabase_migrations.schema_migrations where version = '20261227010000';
commit;
