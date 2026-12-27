-- Repair order charges have a type: spare parts or labor. The lines stay in repair_order_labor.
-- repair_orders.labor_charge stays the sum of ALL the lines, so totals, the discount and the guards are unchanged;
-- parts_charge is the spare parts share of it, and the app shows labor as labor_charge - parts_charge.

alter table public.repair_order_labor
  add column charge_type text not null default 'labor' check (charge_type in ('parts', 'labor')),
  -- How many of the part; amount is the total of the line.
  add column quantity integer not null default 1 check (quantity between 1 and 10000);
alter table public.repair_orders
  add column parts_charge numeric(12, 2) not null default 0 check (parts_charge >= 0);

create or replace function public.sync_labor_charge()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order uuid := case when tg_op = 'DELETE' then old.repair_order_id else new.repair_order_id end;
begin
  perform set_config('app.labor_write', 'on', true);
  update public.repair_orders
     set (labor_charge, parts_charge) = (
           select coalesce(sum(l.amount), 0), coalesce(sum(l.amount) filter (where l.charge_type = 'parts'), 0)
           from public.repair_order_labor l where l.repair_order_id = v_order and l.deleted_at is null)
   where id = v_order;
  perform set_config('app.labor_write', 'off', true);
  return null;
end;
$$;
-- A line keeps its type, and only the lines set the spare parts total.
create function public.guard_charge_type()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or coalesce(current_setting('app.labor_write', true), '') = 'on' then
    return new;
  end if;
  if tg_table_name = 'repair_order_labor' then
    if (new.charge_type, new.quantity) is distinct from (old.charge_type, old.quantity) then
      raise exception 'A charge is removed and added again, not edited' using errcode = '42501';
    end if;
  elsif (tg_op = 'INSERT' and new.parts_charge <> 0) or (tg_op = 'UPDATE' and new.parts_charge is distinct from old.parts_charge) then
    raise exception 'Spare parts charges are added as lines' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_charge_type() from public, anon, authenticated;
create trigger b_guard_charge_type before update on public.repair_order_labor
  for each row execute function public.guard_charge_type();
create trigger a_guard_parts_charge before insert or update on public.repair_orders
  for each row execute function public.guard_charge_type();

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
      when 'repair_order_labor' then 'Charges'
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
      when 'repair_order_labor' then (
        select concat_ws(' · ', r.ro_no, l.description)
        from public.repair_order_labor l join public.repair_orders r on r.id = l.repair_order_id where l.id = a.record_id)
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
