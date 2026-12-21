-- Database schema, part 4 of 7: repair orders, assigned mechanics, payments, expenses, schedule tasks.
--
-- Workflow columns are protected twice: a trigger refuses direct changes to status and
-- payment_status, and RLS only lets pending records be edited. Status moves through
-- transition_status() (part 6); payment_status is derived from payments by a trigger.

-- ---------------------------------------------------------------------------
-- repair_orders
-- ---------------------------------------------------------------------------
create table public.repair_orders (
  id               uuid primary key default gen_random_uuid(),
  ro_no            text not null check (btrim(ro_no) <> ''),
  doc_no           text,
  ro_date          date not null default current_date,
  customer_id      uuid not null references public.customers (id),
  vehicle_id       uuid,
  reported_problem text,
  scope_of_repair  text,
  is_warranty      boolean not null default false,
  labor_charge     numeric(12, 2) not null default 0 check (labor_charge >= 0),
  mobilization     numeric(12, 2) not null default 0 check (mobilization >= 0),
  miscellaneous    numeric(12, 2) not null default 0 check (miscellaneous >= 0),
  total_quotation  numeric(12, 2) generated always as (labor_charge + mobilization + miscellaneous) stored,
  mechanic_overtime numeric(12, 2) not null default 0 check (mechanic_overtime >= 0),
  payment_status   public.payment_status not null default 'unpaid',
  status           public.workflow_status not null default 'pending',
  remarks          text,
  created_at       timestamptz not null default now(),
  created_by       uuid references public.profiles (id),
  updated_at       timestamptz not null default now(),
  updated_by       uuid references public.profiles (id),
  deleted_at       timestamptz,
  -- the vehicle, when given, must belong to the same customer (not enforced while vehicle_id is null)
  constraint repair_orders_vehicle_customer_fkey
    foreign key (vehicle_id, customer_id) references public.vehicles (id, customer_id)
);

-- RO numbers are unique among live records; a soft-deleted number can be reused.
create unique index repair_orders_ro_no_key on public.repair_orders (ro_no) where deleted_at is null;
create index repair_orders_customer_idx on public.repair_orders (customer_id) where deleted_at is null;
create index repair_orders_vehicle_idx  on public.repair_orders (vehicle_id) where deleted_at is null;
create index repair_orders_date_idx     on public.repair_orders (ro_date) where deleted_at is null;
create index repair_orders_status_idx   on public.repair_orders (status) where deleted_at is null;

-- payment_status is derived from payments. Nobody sets it by hand (system callers excepted).
create function public.guard_payment_status_column()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is null
     or coalesce(current_setting('app.workflow_write', true), '') = 'on' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.payment_status <> 'unpaid' then
      raise exception 'Payment status is calculated from the payments' using errcode = '42501';
    end if;
  elsif new.payment_status is distinct from old.payment_status then
    raise exception 'Payment status is calculated from the payments' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- When the charges change, the same row's payment_status is recalculated.
create function public.recalc_payment_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_paid numeric(12, 2);
  v_total numeric(12, 2) := new.labor_charge + new.mobilization + new.miscellaneous;
begin
  if (new.labor_charge, new.mobilization, new.miscellaneous)
     is distinct from (old.labor_charge, old.mobilization, old.miscellaneous) then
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

-- ---------------------------------------------------------------------------
-- repair_order_mechanics: the field employees assigned to a repair order.
-- A surrogate id (instead of a composite key) so the transaction log can point at one row.
-- ---------------------------------------------------------------------------
create table public.repair_order_mechanics (
  id              uuid primary key default gen_random_uuid(),
  repair_order_id uuid not null references public.repair_orders (id),
  employee_id     uuid not null references public.employees (id),
  created_at      timestamptz not null default now(),
  created_by      uuid references public.profiles (id),
  updated_at      timestamptz not null default now(),
  updated_by      uuid references public.profiles (id),
  deleted_at      timestamptz
);

create unique index repair_order_mechanics_live_key
  on public.repair_order_mechanics (repair_order_id, employee_id) where deleted_at is null;
create index repair_order_mechanics_employee_idx on public.repair_order_mechanics (employee_id) where deleted_at is null;

create function public.guard_ro_mechanic()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_type public.employee_type;
begin
  select e.employee_type into v_type from public.employees e where e.id = new.employee_id;
  if v_type is distinct from 'field' then
    raise exception 'Only mechanics and helpers can be assigned to a repair order' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- payments (partial payments allowed)
-- ---------------------------------------------------------------------------
create table public.payments (
  id              uuid primary key default gen_random_uuid(),
  repair_order_id uuid not null references public.repair_orders (id),
  paid_on         date not null default current_date,
  amount          numeric(12, 2) not null check (amount > 0),
  reference       text,
  notes           text,
  created_at      timestamptz not null default now(),
  created_by      uuid references public.profiles (id),
  updated_at      timestamptz not null default now(),
  updated_by      uuid references public.profiles (id),
  deleted_at      timestamptz
);

create index payments_repair_order_idx on public.payments (repair_order_id) where deleted_at is null;

-- Recalculates the repair order's payment_status after every change to its payments.
create function public.sync_payment_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[] := '{}';
begin
  if tg_op in ('INSERT', 'UPDATE') then v_ids := v_ids || new.repair_order_id; end if;
  if tg_op in ('UPDATE', 'DELETE') then v_ids := v_ids || old.repair_order_id; end if;

  perform set_config('app.workflow_write', 'on', true);
  update public.repair_orders ro
  set payment_status = s.new_status
  from (
    select r.id,
           case
             when coalesce(p.paid, 0) <= 0              then 'unpaid'::public.payment_status
             when coalesce(p.paid, 0) < r.total_quotation then 'partial'::public.payment_status
             else                                            'paid'::public.payment_status
           end as new_status
    from public.repair_orders r
    left join lateral (
      select sum(x.amount) as paid
      from public.payments x
      where x.repair_order_id = r.id and x.deleted_at is null
    ) p on true
    where r.id = any (v_ids)
  ) s
  where ro.id = s.id and ro.payment_status is distinct from s.new_status;
  perform set_config('app.workflow_write', 'off', true);

  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- expenses: per repair order, or shop overhead when repair_order_id is null.
-- Only completed expenses count toward profit.
-- ---------------------------------------------------------------------------
create table public.expenses (
  id              uuid primary key default gen_random_uuid(),
  repair_order_id uuid references public.repair_orders (id),
  expense_date    date not null default current_date,
  category        public.expense_category not null,
  description     text,
  amount          numeric(12, 2) not null check (amount > 0),
  status          public.workflow_status not null default 'pending',
  created_at      timestamptz not null default now(),
  created_by      uuid references public.profiles (id),
  updated_at      timestamptz not null default now(),
  updated_by      uuid references public.profiles (id),
  deleted_at      timestamptz
);

create index expenses_repair_order_idx on public.expenses (repair_order_id) where deleted_at is null;
create index expenses_date_idx         on public.expenses (expense_date) where deleted_at is null;
create index expenses_status_idx       on public.expenses (status) where deleted_at is null;
create index expenses_created_by_idx   on public.expenses (created_by) where deleted_at is null;

-- ---------------------------------------------------------------------------
-- schedule_tasks: daily tasks for an employee, optionally linked to a repair order.
-- ---------------------------------------------------------------------------
create table public.schedule_tasks (
  id              uuid primary key default gen_random_uuid(),
  task_date       date not null,
  start_time      time,
  end_time        time,
  employee_id     uuid not null references public.employees (id),
  repair_order_id uuid references public.repair_orders (id),
  title           text not null check (btrim(title) <> ''),
  location        text,
  notes           text,
  status          public.workflow_status not null default 'pending',
  created_at      timestamptz not null default now(),
  created_by      uuid references public.profiles (id),
  updated_at      timestamptz not null default now(),
  updated_by      uuid references public.profiles (id),
  deleted_at      timestamptz,
  constraint schedule_tasks_time_order check (start_time is null or end_time is null or end_time > start_time)
);

create index schedule_tasks_date_idx     on public.schedule_tasks (task_date) where deleted_at is null;
create index schedule_tasks_employee_idx on public.schedule_tasks (employee_id, task_date) where deleted_at is null;
create index schedule_tasks_ro_idx       on public.schedule_tasks (repair_order_id) where deleted_at is null;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
create trigger a_guard_status before insert or update on public.repair_orders
  for each row execute function public.guard_status_column();
create trigger a_guard_payment_status before insert or update on public.repair_orders
  for each row execute function public.guard_payment_status_column();
create trigger b_recalc_payment_status before update on public.repair_orders
  for each row execute function public.recalc_payment_status();
create trigger c_set_audit_columns before insert or update on public.repair_orders
  for each row execute function public.set_audit_columns();

create trigger b_guard_ro_mechanic before insert or update on public.repair_order_mechanics
  for each row execute function public.guard_ro_mechanic();
create trigger b_immutable_columns before update on public.repair_order_mechanics
  for each row execute function public.guard_immutable_columns('repair_order_id');
create trigger c_set_audit_columns before insert or update on public.repair_order_mechanics
  for each row execute function public.set_audit_columns();

create trigger b_immutable_columns before update on public.payments
  for each row execute function public.guard_immutable_columns('repair_order_id');
create trigger c_set_audit_columns before insert or update on public.payments
  for each row execute function public.set_audit_columns();
create trigger y_sync_payment_status after insert or update or delete on public.payments
  for each row execute function public.sync_payment_status();

create trigger a_guard_status before insert or update on public.expenses
  for each row execute function public.guard_status_column();
create trigger c_set_audit_columns before insert or update on public.expenses
  for each row execute function public.set_audit_columns();

create trigger a_guard_status before insert or update on public.schedule_tasks
  for each row execute function public.guard_status_column();
create trigger c_set_audit_columns before insert or update on public.schedule_tasks
  for each row execute function public.set_audit_columns();

revoke all on function public.guard_payment_status_column() from public, anon, authenticated;
revoke all on function public.recalc_payment_status()       from public, anon, authenticated;
revoke all on function public.guard_ro_mechanic()           from public, anon, authenticated;
revoke all on function public.sync_payment_status()         from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- Back office = Admin, Manager, Service Admin. A completed or cancelled record is read-only
-- until it is reopened, so every update policy also requires status = 'pending'.
-- ---------------------------------------------------------------------------
alter table public.repair_orders          enable row level security;
alter table public.repair_order_mechanics enable row level security;
alter table public.payments               enable row level security;
alter table public.expenses               enable row level security;
alter table public.schedule_tasks         enable row level security;

revoke all on public.repair_orders, public.repair_order_mechanics, public.payments,
  public.expenses, public.schedule_tasks from public, anon, authenticated;

grant select, insert, update on public.repair_orders          to authenticated;
grant select, insert, update on public.repair_order_mechanics to authenticated;
grant select, insert, update on public.payments               to authenticated;
grant select, insert, update on public.expenses               to authenticated;
grant select, insert, update on public.schedule_tasks         to authenticated;

-- repair_orders: all roles create and edit pending orders; back office soft deletes.
create policy repair_orders_select on public.repair_orders for select to authenticated
  using ((select public.is_signed_in()) and (deleted_at is null or (select public.is_back_office())));
create policy repair_orders_insert on public.repair_orders for insert to authenticated
  with check ((select public.is_signed_in()) and deleted_at is null and status = 'pending');
create policy repair_orders_update on public.repair_orders for update to authenticated
  using ((select public.is_signed_in()) and deleted_at is null and status = 'pending')
  with check ((select public.is_signed_in()) and (deleted_at is null or (select public.is_back_office())));

-- repair_order_mechanics: part of editing a pending repair order, so any role may add or remove.
create policy ro_mechanics_select on public.repair_order_mechanics for select to authenticated
  using ((select public.is_signed_in()) and (deleted_at is null or (select public.is_back_office())));
create policy ro_mechanics_insert on public.repair_order_mechanics for insert to authenticated
  with check (
    (select public.is_signed_in()) and deleted_at is null
    and exists (select 1 from public.repair_orders ro
                where ro.id = repair_order_id and ro.status = 'pending' and ro.deleted_at is null)
  );
create policy ro_mechanics_update on public.repair_order_mechanics for update to authenticated
  using (
    (select public.is_signed_in()) and deleted_at is null
    and exists (select 1 from public.repair_orders ro
                where ro.id = repair_order_id and ro.status = 'pending' and ro.deleted_at is null)
  )
  with check ((select public.is_signed_in()));

-- payments: collected after completion too, so only cancelled repair orders refuse payments.
create policy payments_select on public.payments for select to authenticated
  using ((select public.is_signed_in()) and (deleted_at is null or (select public.is_back_office())));
create policy payments_insert on public.payments for insert to authenticated
  with check (
    (select public.is_signed_in()) and deleted_at is null
    and exists (select 1 from public.repair_orders ro
                where ro.id = repair_order_id and ro.status <> 'cancelled' and ro.deleted_at is null)
  );
create policy payments_update on public.payments for update to authenticated
  using (
    (select public.is_signed_in()) and deleted_at is null
    and exists (select 1 from public.repair_orders ro
                where ro.id = repair_order_id and ro.status <> 'cancelled' and ro.deleted_at is null)
  )
  with check ((select public.is_signed_in()) and (deleted_at is null or (select public.is_back_office())));

-- expenses: Admin and Manager have full access; Service Admin and Staff can create.
-- Staff see only the expenses they entered, so cost figures do not leak margins.
create policy expenses_select on public.expenses for select to authenticated
  using (
    (select public.is_back_office())
    or ((select public.is_signed_in()) and deleted_at is null and created_by = (select auth.uid()))
  );
create policy expenses_insert on public.expenses for insert to authenticated
  with check ((select public.is_signed_in()) and deleted_at is null and status = 'pending');
create policy expenses_update on public.expenses for update to authenticated
  using (deleted_at is null and status = 'pending' and (select public.auth_role()) in ('admin', 'manager'))
  with check ((select public.auth_role()) in ('admin', 'manager'));

-- schedule_tasks: back office assigns anyone; Staff read their own tasks and change their status
-- through transition_status() (there is no staff update policy).
create policy schedule_tasks_select on public.schedule_tasks for select to authenticated
  using (
    (select public.is_back_office())
    or (deleted_at is null and employee_id = (select public.auth_employee_id()))
  );
create policy schedule_tasks_insert on public.schedule_tasks for insert to authenticated
  with check ((select public.is_back_office()) and deleted_at is null and status = 'pending');
create policy schedule_tasks_update on public.schedule_tasks for update to authenticated
  using ((select public.is_back_office()) and deleted_at is null and status = 'pending')
  with check ((select public.is_back_office()));
