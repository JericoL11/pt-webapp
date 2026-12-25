-- ===========================================================================
-- Overtime of mechanics and helpers is entered as an expense, and the app works out the amount:
--   daily rate / 8 hours x overtime hours x 1.25
--
--  1. expenses.mechanic_id: whose overtime it is.
--  2. expense_overtime: the hours and the daily rate used, readable by Admin and Service Admin only (the rate is pay).
--     The rate is kept, so a later raise does not change old overtime.
--  3. save_overtime_expense(): the only way to write an overtime expense; a trigger refuses any other change of the
--     amount, mechanic, category, date or repair order of one.
--  4. The reports count completed overtime expenses of a repair order as "mechanic overtime" (together with what was typed
--     on the order before this change), and no longer inside "actual expense", so profit subtracts them once.
-- ===========================================================================

alter table public.expenses add column mechanic_id uuid references public.employees (id);
alter table public.expenses add constraint expenses_mechanic_only_overtime check (mechanic_id is null or category = 'overtime');

-- 2. ---------------------------------------------------------------------------
create table public.expense_overtime (
  id         uuid primary key default gen_random_uuid(),
  expense_id uuid not null unique references public.expenses (id),
  hours      numeric(5, 2) not null check (hours > 0 and hours <= 24),
  daily_rate numeric(12, 2) not null check (daily_rate > 0),
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id),
  deleted_at timestamptz
);

alter table public.expense_overtime enable row level security;
revoke all on public.expense_overtime from public, anon, authenticated;
grant select, insert, update on public.expense_overtime to authenticated;
create policy expense_overtime_select on public.expense_overtime for select to authenticated
  using ((select public.auth_role()) in ('admin', 'service_admin'));
create policy expense_overtime_insert on public.expense_overtime for insert to authenticated
  with check ((select public.auth_role()) in ('admin', 'service_admin'));
create policy expense_overtime_update on public.expense_overtime for update to authenticated
  using ((select public.auth_role()) in ('admin', 'service_admin'))
  with check ((select public.auth_role()) in ('admin', 'service_admin'));

-- 3. ---------------------------------------------------------------------------
create function public.guard_overtime()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or coalesce(current_setting('app.overtime_write', true), '') = 'on' then
    return new;
  end if;

  if tg_table_name = 'expense_overtime' then
    raise exception 'Overtime is saved with save_overtime_expense()' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' then
    if new.category = 'overtime' or new.mechanic_id is not null then
      raise exception 'Overtime is saved with save_overtime_expense()' using errcode = '42501';
    end if;
  elsif (old.category = 'overtime' or new.category = 'overtime')
    and (new.category, new.amount, new.mechanic_id, new.expense_date, new.repair_order_id)
        is distinct from (old.category, old.amount, old.mechanic_id, old.expense_date, old.repair_order_id) then
    raise exception 'Overtime is saved with save_overtime_expense()' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_overtime() from public, anon, authenticated;

create trigger b_guard_overtime before insert or update on public.expenses
  for each row execute function public.guard_overtime();
create trigger b_guard_overtime before insert or update on public.expense_overtime
  for each row execute function public.guard_overtime();
create trigger c_set_audit_columns before insert or update on public.expense_overtime
  for each row execute function public.set_audit_columns();
create trigger z_log_audit after insert or update or delete on public.expense_overtime
  for each row execute function public.log_audit();

-- Runs as the caller, so Row Level Security still applies; the rate comes from field_daily_rates().
create function public.save_overtime_expense(
  p_expense_date    date,
  p_mechanic_id     uuid,
  p_hours           numeric,
  p_repair_order_id uuid default null,
  p_description     text default null,
  p_id              uuid default null
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id     uuid := p_id;
  v_rate   numeric(12, 2);
  v_amount numeric(12, 2);
begin
  if coalesce((select public.auth_role()) in ('admin', 'service_admin'), false) is false then
    raise exception 'Only Admin and Service Admin can enter overtime' using errcode = '42501';
  end if;
  if p_hours is null or p_hours <= 0 or p_hours > 24 then
    raise exception 'Overtime hours must be above 0 and at most 24' using errcode = '22023';
  end if;

  -- Editing keeps the rate that was used, unless the overtime moves to someone else.
  if p_id is not null then
    select o.daily_rate into v_rate
      from public.expense_overtime o
      join public.expenses e on e.id = o.expense_id
     where o.expense_id = p_id and e.mechanic_id = p_mechanic_id;
  end if;
  if v_rate is null then
    select r.daily_rate into v_rate from public.field_daily_rates(p_mechanic_id) r;
  end if;
  if v_rate is null or v_rate <= 0 then
    raise exception 'This mechanic has no daily rate' using errcode = 'P0001';
  end if;
  v_amount := round(v_rate / 8 * p_hours * 1.25, 2);

  perform set_config('app.overtime_write', 'on', true);
  if p_id is null then
    insert into public.expenses (repair_order_id, expense_date, category, amount, description, mechanic_id)
    values (p_repair_order_id, p_expense_date, 'overtime', v_amount, p_description, p_mechanic_id)
    returning id into v_id;
  else
    update public.expenses
       set repair_order_id = p_repair_order_id, expense_date = p_expense_date, category = 'overtime', amount = v_amount,
           description = p_description, mechanic_id = p_mechanic_id
     where id = p_id and status = 'pending' and deleted_at is null;
    if not found then
      raise exception 'Only a pending expense can be edited' using errcode = 'P0002';
    end if;
  end if;

  insert into public.expense_overtime (expense_id, hours, daily_rate)
  values (v_id, p_hours, v_rate)
  on conflict (expense_id) do update set hours = excluded.hours, daily_rate = excluded.daily_rate;
  perform set_config('app.overtime_write', 'off', true);

  return v_id;
end;
$$;
revoke all on function public.save_overtime_expense(date, uuid, numeric, uuid, text, uuid) from public, anon;
grant execute on function public.save_overtime_expense(date, uuid, numeric, uuid, text, uuid) to authenticated;

-- The hours and rate are pay: a Manager does not read their log either.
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
        table_name in ('customers', 'vehicles', 'repair_orders', 'repair_order_mechanics', 'payments')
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

-- 4. ---------------------------------------------------------------------------
create or replace view public.v_repair_order_totals with (security_invoker = on) as
select
  ro.id as repair_order_id,
  ro.ro_no,
  ro.customer_id,
  ro.status,
  ro.payment_status,
  ro.total_quotation,
  -- What was typed on the order before overtime became an expense, plus its completed overtime expenses.
  (ro.mechanic_overtime + case when (select public.is_back_office()) then coalesce(e.overtime, 0) else 0 end)::numeric(12, 2) as mechanic_overtime,
  case when (select public.is_back_office())
       then coalesce(e.actual_expense, 0) end as actual_expense,
  case when (select public.is_back_office())
       then ro.total_quotation - ro.mechanic_overtime - coalesce(e.overtime, 0) - coalesce(e.actual_expense, 0) end as profit,
  coalesce(p.amount_paid, 0) as amount_paid,
  ro.total_quotation - coalesce(p.amount_paid, 0) as balance
from public.repair_orders ro
left join lateral (
  select sum(x.amount) filter (where x.category <> 'overtime') as actual_expense,
         sum(x.amount) filter (where x.category = 'overtime') as overtime
  from public.expenses x
  where x.repair_order_id = ro.id and x.status = 'completed' and x.deleted_at is null
) e on true
left join lateral (
  select sum(pm.amount) as amount_paid
  from public.payments pm
  where pm.repair_order_id = ro.id and pm.deleted_at is null
) p on true
where ro.deleted_at is null;

create or replace view public.v_monthly_pnl with (security_invoker = on) as
with by_ro as (
  select
    date_trunc('month', ro.ro_date)::date as month,
    count(*)                              as ro_count,
    sum(ro.total_quotation)               as total_quotation,
    sum(ro.mechanic_overtime + coalesce(e.overtime, 0)) as mechanic_overtime,
    sum(coalesce(e.actual_expense, 0))    as actual_expense
  from public.repair_orders ro
  left join lateral (
    select sum(x.amount) filter (where x.category <> 'overtime') as actual_expense,
           sum(x.amount) filter (where x.category = 'overtime') as overtime
    from public.expenses x
    where x.repair_order_id = ro.id and x.status = 'completed' and x.deleted_at is null
  ) e on true
  where ro.deleted_at is null and ro.status = 'completed' and (select public.is_back_office())
  group by 1
),
overhead as (
  select date_trunc('month', x.expense_date)::date as month, sum(x.amount) as overhead_expense
  from public.expenses x
  where x.repair_order_id is null and x.status = 'completed' and x.deleted_at is null
    and (select public.is_back_office())
  group by 1
)
select
  coalesce(r.month, o.month)                                   as month,
  coalesce(r.ro_count, 0)                                      as ro_count,
  coalesce(r.total_quotation, 0)                               as total_quotation,
  coalesce(r.mechanic_overtime, 0)                             as mechanic_overtime,
  coalesce(r.actual_expense, 0)                                as actual_expense,
  coalesce(r.total_quotation, 0) - coalesce(r.mechanic_overtime, 0) - coalesce(r.actual_expense, 0) as profit,
  coalesce(o.overhead_expense, 0)                              as overhead_expense,
  coalesce(r.total_quotation, 0) - coalesce(r.mechanic_overtime, 0) - coalesce(r.actual_expense, 0)
    - coalesce(o.overhead_expense, 0)                          as net_profit
from by_ro r
full join overhead o on o.month = r.month;
