-- Repair order money:
--   1. Labor charges are a list (description and amount). repair_orders.labor_charge stays, as their sum, so totals, lists and
--      reports keep working.
--   2. A discount in percent, taken off all the charges. total_quotation is now the total after the discount.
--   3. An expense of a repair order is completed only once the order is fully paid (not for a cancelled order, which will
--      never be paid; shop overhead has no order).

create table public.repair_order_labor (
  id              uuid primary key default gen_random_uuid(),
  repair_order_id uuid not null references public.repair_orders (id),
  description     text not null check (btrim(description) <> '' and char_length(description) <= 200),
  amount          numeric(12, 2) not null check (amount > 0),
  created_at      timestamptz not null default now(),
  created_by      uuid references public.profiles (id),
  updated_at      timestamptz not null default now(),
  updated_by      uuid references public.profiles (id),
  deleted_at      timestamptz
);
create index repair_order_labor_order_idx on public.repair_order_labor (repair_order_id) where deleted_at is null;

-- The amounts already typed become the first line. Before the triggers, so the copy is not logged as a change.
insert into public.repair_order_labor (repair_order_id, description, amount, created_at, created_by)
select id, 'Labor charge', labor_charge, created_at, created_by from public.repair_orders where labor_charge > 0;

alter table public.repair_orders
  add column discount_percent numeric(5, 2) not null default 0 check (discount_percent >= 0 and discount_percent <= 100);

create function public.order_total(p_labor numeric, p_mobilization numeric, p_misc numeric, p_discount_percent numeric)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select (p_labor + p_mobilization + p_misc) - round((p_labor + p_mobilization + p_misc) * p_discount_percent / 100, 2)
$$;
grant execute on function public.order_total(numeric, numeric, numeric, numeric) to authenticated, service_role;

alter table public.repair_orders
  alter column total_quotation set expression as (public.order_total(labor_charge, mobilization, miscellaneous, discount_percent));
alter table public.repair_orders
  add column discount_amount numeric(12, 2)
    generated always as (round((labor_charge + mobilization + miscellaneous) * discount_percent / 100, 2)) stored;

create or replace function public.recalc_payment_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_paid numeric(12, 2);
  v_total numeric(12, 2) := public.order_total(new.labor_charge, new.mobilization, new.miscellaneous, new.discount_percent);
begin
  if (new.labor_charge, new.mobilization, new.miscellaneous, new.discount_percent)
     is distinct from (old.labor_charge, old.mobilization, old.miscellaneous, old.discount_percent) then
    select coalesce(sum(p.amount), 0) into v_paid
    from public.payments p
    where p.repair_order_id = new.id and p.deleted_at is null;

    new.payment_status := case
      when v_paid <= 0      then 'unpaid'::public.payment_status
      when v_paid < v_total then 'partial'::public.payment_status
      else                       'paid'::public.payment_status
    end;
  end if;
  return new;
end;
$$;

create or replace function public.guard_complete_paid()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    if new.payment_status <> 'paid' and public.order_total(new.labor_charge, new.mobilization, new.miscellaneous, new.discount_percent) > 0 then
      raise exception 'A repair order can only be completed once it is fully paid.' using errcode = '23514';
    end if;
    if exists (
      select 1 from public.expenses e
      where e.repair_order_id = new.id and e.status = 'pending' and e.deleted_at is null
    ) then
      raise exception 'A repair order cannot be completed while it has pending expenses. Complete or cancel them first.' using errcode = '23514';
    end if;
    if exists (
      select 1 from public.schedule_tasks t
      where t.repair_order_id = new.id and t.status = 'pending' and t.deleted_at is null
    ) then
      raise exception 'A repair order cannot be completed while it has pending tasks. Complete or cancel them first.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.guard_payment_balance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total numeric(12, 2);
  v_paid  numeric(12, 2);
begin
  select ro.total_quotation into v_total
  from public.repair_orders ro where ro.id = new.repair_order_id for update;

  select coalesce(sum(p.amount), 0) into v_paid
  from public.payments p where p.repair_order_id = new.repair_order_id and p.deleted_at is null;

  if v_total is not null and v_paid >= v_total then
    raise exception 'This repair order has no balance left to pay.' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Labor charge is the sum of the lines, and only Admin, Manager and Service Admin give a discount, never below what was paid.
create function public.guard_order_money()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_paid numeric(12, 2);
begin
  if (select auth.uid()) is null or coalesce(current_setting('app.labor_write', true), '') = 'on' then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.labor_charge is distinct from old.labor_charge then
    raise exception 'Labor charges are added as lines' using errcode = '42501';
  end if;
  if (tg_op = 'INSERT' and new.discount_percent <> 0) or (tg_op = 'UPDATE' and new.discount_percent is distinct from old.discount_percent) then
    if not coalesce((select public.is_back_office()), false) then
      raise exception 'Only Admin, Manager or Service Admin can give a discount' using errcode = '42501';
    end if;
    select coalesce(sum(p.amount), 0) into v_paid from public.payments p where p.repair_order_id = new.id and p.deleted_at is null;
    if public.order_total(new.labor_charge, new.mobilization, new.miscellaneous, new.discount_percent) < v_paid then
      raise exception 'The total cannot be less than what was already paid' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_order_money() from public, anon, authenticated;
create trigger a_guard_order_money before insert or update on public.repair_orders
  for each row execute function public.guard_order_money();

-- A line is added or removed only while its order is pending, and removing one never leaves the total below what was paid.
create function public.guard_labor_line()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.repair_orders;
  v_paid  numeric(12, 2);
begin
  if (select auth.uid()) is null then
    return new;
  end if;
  select * into v_order from public.repair_orders ro where ro.id = new.repair_order_id for update;
  if v_order.id is null or v_order.status <> 'pending' or v_order.deleted_at is not null then
    raise exception 'Labor charges are locked on this repair order' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' then
    if (new.repair_order_id, new.amount, new.description) is distinct from (old.repair_order_id, old.amount, old.description) then
      raise exception 'A labor charge is removed and added again, not edited' using errcode = '42501';
    end if;
    if new.deleted_at is not null and old.deleted_at is null then
      select coalesce(sum(p.amount), 0) into v_paid from public.payments p where p.repair_order_id = v_order.id and p.deleted_at is null;
      if public.order_total(v_order.labor_charge - old.amount, v_order.mobilization, v_order.miscellaneous, v_order.discount_percent) < v_paid then
        raise exception 'The total cannot be less than what was already paid' using errcode = '23514';
      end if;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_labor_line() from public, anon, authenticated;

create function public.sync_labor_charge()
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
     set labor_charge = (select coalesce(sum(l.amount), 0) from public.repair_order_labor l where l.repair_order_id = v_order and l.deleted_at is null)
   where id = v_order;
  perform set_config('app.labor_write', 'off', true);
  return null;
end;
$$;
revoke all on function public.sync_labor_charge() from public, anon, authenticated;

create trigger b_guard_labor_line before insert or update on public.repair_order_labor
  for each row execute function public.guard_labor_line();
create trigger c_set_audit_columns before insert or update on public.repair_order_labor
  for each row execute function public.set_audit_columns();
create trigger y_sync_labor_charge after insert or update or delete on public.repair_order_labor
  for each row execute function public.sync_labor_charge();
create trigger z_log_audit after insert or update or delete on public.repair_order_labor
  for each row execute function public.log_audit();

-- An order saved with a labor charge already in it (the app that is live during this release, or a data import) gets its line.
create function public.add_first_labor_line()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.labor_charge > 0 and new.status = 'pending' and new.deleted_at is null then
    insert into public.repair_order_labor (repair_order_id, description, amount) values (new.id, 'Labor charge', new.labor_charge);
  end if;
  return null;
end;
$$;
revoke all on function public.add_first_labor_line() from public, anon, authenticated;
create trigger x_add_first_labor_line after insert on public.repair_orders
  for each row execute function public.add_first_labor_line();

alter table public.repair_order_labor enable row level security;
revoke all on public.repair_order_labor from public, anon, authenticated;
grant select, insert, update on public.repair_order_labor to authenticated;
-- Everyone who edits a repair order adds and removes its charges. A removed line stays readable, so removing needs no higher role.
create policy repair_order_labor_select on public.repair_order_labor for select to authenticated
  using ((select public.is_signed_in()));
create policy repair_order_labor_insert on public.repair_order_labor for insert to authenticated
  with check ((select public.is_signed_in()) and deleted_at is null);
create policy repair_order_labor_update on public.repair_order_labor for update to authenticated
  using ((select public.is_signed_in()) and deleted_at is null)
  with check ((select public.is_signed_in()));

-- An expense of a repair order waits for the customer's full payment.
create function public.guard_expense_needs_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null
     and new.status = 'completed' and old.status is distinct from 'completed' and new.repair_order_id is not null
     and exists (
       select 1 from public.repair_orders ro
       where ro.id = new.repair_order_id and ro.status <> 'cancelled'
         and ro.total_quotation > (select coalesce(sum(p.amount), 0) from public.payments p where p.repair_order_id = ro.id and p.deleted_at is null)
     ) then
    raise exception 'The repair order must be fully paid first' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_expense_needs_payment() from public, anon, authenticated;
create trigger b_guard_expense_needs_payment before update on public.expenses
  for each row execute function public.guard_expense_needs_payment();

-- History and Transaction logs.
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
    when 'payments', 'repair_order_mechanics', 'repair_order_labor' then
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
        table_name in ('customers', 'customer_contacts', 'vehicles', 'repair_orders', 'repair_order_mechanics', 'repair_order_labor', 'payments')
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
      when 'repair_order_labor' then 'Labor charges'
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
