-- A mechanic's daily rate becomes an expense by itself. A task on a repair order makes a PENDING "Daily rate" expense on that
-- order. A day is 8 hours: an order is charged the hours its tasks take, and the unused hours go to shop overhead (the mechanic
-- is paid the full day either way). Above 8 hours the one day's pay is split by hours; while any task has no hours it is split
-- equally between the orders. Completed expenses never change; the pending ones take what is left. Nobody types,
-- edits or deletes these expenses: cancelling one leaves its order out. Tasks that already exist are not backfilled.

alter table public.expenses drop constraint expenses_mechanic_only_overtime;
alter table public.expenses add constraint expenses_mechanic_only_overtime
  check (mechanic_id is null or category in ('overtime', 'daily_rate'));
create unique index expenses_daily_rate_key on public.expenses (mechanic_id, repair_order_id, expense_date)
  where category = 'daily_rate' and status <> 'cancelled' and deleted_at is null;
create unique index expenses_daily_rate_overhead_key on public.expenses (mechanic_id, expense_date)
  where category = 'daily_rate' and repair_order_id is null and status <> 'cancelled' and deleted_at is null;

-- What a share was worked out from. The rate is kept, so a later raise does not change it.
create table public.expense_daily_rate (
  id             uuid primary key default gen_random_uuid(),
  expense_id     uuid not null unique references public.expenses(id),
  daily_rate     numeric(12, 2) not null,
  hours          numeric(5, 2),           -- this order's hours; null when a task has none
  hours_override numeric(5, 2) check (hours_override > 0 and hours_override <= 24),
  day_hours      numeric(6, 2),           -- all the day's hours; null when the pay is split equally
  orders         integer not null,
  created_at     timestamptz not null default now(),
  created_by     uuid references public.profiles(id),
  updated_at     timestamptz not null default now(),
  updated_by     uuid references public.profiles(id)
);
alter table public.expense_daily_rate enable row level security;
revoke all on public.expense_daily_rate from public, anon, authenticated;
grant select on public.expense_daily_rate to authenticated;
create policy expense_daily_rate_select on public.expense_daily_rate for select to authenticated using ((select public.is_back_office()));
create trigger c_set_audit_columns before insert or update on public.expense_daily_rate
  for each row execute function public.set_audit_columns();
create trigger z_log_audit after insert or update or delete on public.expense_daily_rate
  for each row execute function public.log_audit();

CREATE OR REPLACE FUNCTION public.log_audit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    when 'expense_attachments', 'expense_daily_rate' then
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
$function$;

-- Only the app's own rules write these expenses.
CREATE OR REPLACE FUNCTION public.guard_overtime()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if (select auth.uid()) is null or coalesce(current_setting('app.overtime_write', true), '') = 'on' then
    return new;
  end if;

  if tg_table_name = 'expense_overtime' then
    raise exception 'Overtime is saved with save_overtime_expense()' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' then
    if new.category = 'overtime' or (new.mechanic_id is not null and new.category <> 'daily_rate') then
      raise exception 'Overtime is saved with save_overtime_expense()' using errcode = '42501';
    end if;
  elsif (old.category = 'overtime' or new.category = 'overtime')
    and (new.category, new.amount, new.mechanic_id, new.expense_date, new.repair_order_id)
        is distinct from (old.category, old.amount, old.mechanic_id, old.expense_date, old.repair_order_id) then
    raise exception 'Overtime is saved with save_overtime_expense()' using errcode = '42501';
  end if;
  return new;
end;
$function$;

create function public.guard_daily_rate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or coalesce(current_setting('app.daily_write', true), '') = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.category = 'daily_rate' then
      raise exception 'The daily rate is added by scheduling the mechanic' using errcode = '42501';
    end if;
  elsif old.category = 'daily_rate' or new.category = 'daily_rate' then
    if (new.category, new.amount, new.mechanic_id, new.expense_date, new.repair_order_id)
         is distinct from (old.category, old.amount, old.mechanic_id, old.expense_date, old.repair_order_id)
       -- Deleting the repair order removes its expenses, this one included.
       or (new.deleted_at is distinct from old.deleted_at
           and not exists (select 1 from public.repair_orders r where r.id = new.repair_order_id and r.deleted_at is not null)) then
      raise exception 'The daily rate expense cannot be changed or deleted' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_daily_rate() from public, anon, authenticated;
create trigger b_guard_daily_rate before insert or update on public.expenses
  for each row execute function public.guard_daily_rate();

-- Works out the whole of one mechanic's day again.
create function public.sync_daily_rate(p_mechanic uuid, p_date date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rate      numeric(12, 2);
  v_day       jsonb;
  v_orders    integer;
  v_by_hours  boolean;
  v_day_hours numeric;
  v_left      numeric(12, 2);
  v_weights   numeric;
  v_pending   integer;
  v_done      numeric(12, 2);
  v_wanted    numeric;
  v_full_day  numeric;
  v_split     boolean;
  v_given     numeric(12, 2) := 0;
  v_share     numeric(12, 2);
  v_n         integer := 0;
  v_keep      uuid[] := '{}';
  v_id        uuid;
  r           record;
begin
  if p_mechanic is null or p_date is null
     or not exists (select 1 from public.employees e where e.id = p_mechanic and e.employee_type = 'field') then
    return;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('daily_rate ' || p_mechanic::text || p_date::text, 0));

  -- The orders that share the day: not cancelled, pending (or already charged), and not one whose expense was cancelled.
  with live as (
    select x.id, x.repair_order_id, x.status, d.hours_override
      from public.expenses x left join public.expense_daily_rate d on d.expense_id = x.id
     where x.category = 'daily_rate' and x.mechanic_id = p_mechanic and x.expense_date = p_date and x.deleted_at is null
  ), work as (
    select t.repair_order_id as ro,
           case when bool_and(t.start_time is not null and t.end_time is not null)
                then round((sum(extract(epoch from (t.end_time - t.start_time))) / 3600)::numeric, 2) end as hours
      from public.schedule_tasks t
     where t.employee_id = p_mechanic and t.task_date = p_date and t.repair_order_id is not null
       and t.deleted_at is null and t.status <> 'cancelled'
     group by 1
  )
  select coalesce(jsonb_agg(jsonb_build_object('ro', w.ro, 'hours', coalesce(l.hours_override, w.hours), 'expense', l.id, 'done', coalesce(l.status = 'completed', false))
                            order by o.created_at, w.ro), '[]'::jsonb)
    into v_day
    from work w
    join public.repair_orders o on o.id = w.ro and o.deleted_at is null and o.status <> 'cancelled'
    left join live l on l.repair_order_id = w.ro and l.status <> 'cancelled'
   where l.id is not null
      or (o.status = 'pending' and not exists (select 1 from live c where c.repair_order_id = w.ro and c.status = 'cancelled'));

  select count(*), coalesce(bool_and(j.hours is not null), false), sum(j.hours)
    into v_orders, v_by_hours, v_day_hours
    from jsonb_to_recordset(v_day) as j(hours numeric);

  select d.daily_rate into v_rate
    from public.expenses x join public.expense_daily_rate d on d.expense_id = x.id
   where x.category = 'daily_rate' and x.mechanic_id = p_mechanic and x.expense_date = p_date and x.deleted_at is null and x.status <> 'cancelled'
   order by (x.status = 'completed') desc, x.created_at
   limit 1;
  if v_rate is null then
    select e.daily_rate into v_rate from public.employees e where e.id = p_mechanic;
  end if;

  select coalesce(sum(x.amount), 0), v_rate - coalesce(sum(x.amount), 0) into v_done, v_left
    from public.expenses x
   where x.category = 'daily_rate' and x.mechanic_id = p_mechanic and x.expense_date = p_date and x.deleted_at is null and x.status = 'completed';

  -- A day is 8 hours. When the day's hours reach it (or are unknown) the pending orders take all that is left.
  v_full_day := case when v_by_hours then greatest(8, v_day_hours) end;

  select count(*), sum(case when v_by_hours then j.hours else 1 end), sum(round(v_rate * j.hours / v_full_day, 2))
    into v_pending, v_weights, v_wanted
    from jsonb_to_recordset(v_day) as j(hours numeric, done boolean)
   where not j.done;

  perform set_config('app.daily_write', 'on', true);
  -- Under 8 hours each order pays only for its own; also shared out when completed ones already took more than that leaves.
  v_split := not v_by_hours or v_day_hours >= 8 or coalesce(v_wanted, 0) > v_left;
  if coalesce(v_left, 0) > 0 then
    for r in select * from jsonb_to_recordset(v_day) as j(ro uuid, hours numeric, expense uuid, done boolean) loop
      continue when r.done;
      v_n := v_n + 1;
      -- The last one takes the rounding, so the shares add up to the day's pay exactly.
      v_share := case when not v_split then round(v_rate * r.hours / v_full_day, 2)
                      when v_n = v_pending then v_left - v_given
                      else round(v_left * (case when v_by_hours then r.hours else 1 end) / v_weights, 2) end;
      v_given := v_given + v_share;
      continue when v_share <= 0;
      v_id := r.expense;
      if v_id is null then
        insert into public.expenses (repair_order_id, expense_date, category, amount, mechanic_id)
        values (r.ro, p_date, 'daily_rate', v_share, p_mechanic)
        returning id into v_id;
      else
        update public.expenses set amount = v_share where id = v_id and amount is distinct from v_share;
      end if;
      insert into public.expense_daily_rate as d (expense_id, daily_rate, hours, day_hours, orders)
      values (v_id, v_rate, r.hours, v_full_day, v_orders)
      on conflict (expense_id) do update
        set hours = excluded.hours, day_hours = excluded.day_hours, orders = excluded.orders
        where (d.hours, d.day_hours, d.orders) is distinct from (excluded.hours, excluded.day_hours, excluded.orders);
      v_keep := v_keep || v_id;
    end loop;

    -- What no order takes is shop overhead: the hours the mechanic was paid for but not scheduled on one.
    v_share := v_left - v_given;
    if v_share > 0 and (v_orders > 0 or v_done > 0)
       and not exists (select 1 from public.expenses c where c.category = 'daily_rate' and c.mechanic_id = p_mechanic and c.expense_date = p_date
                          and c.repair_order_id is null and c.status = 'cancelled' and c.deleted_at is null) then
      select x.id into v_id from public.expenses x
       where x.category = 'daily_rate' and x.mechanic_id = p_mechanic and x.expense_date = p_date
         and x.repair_order_id is null and x.status = 'pending' and x.deleted_at is null;
      if v_id is null then
        insert into public.expenses (expense_date, category, amount, mechanic_id)
        values (p_date, 'daily_rate', v_share, p_mechanic)
        returning id into v_id;
      else
        update public.expenses set amount = v_share where id = v_id and amount is distinct from v_share;
      end if;
      insert into public.expense_daily_rate as d (expense_id, daily_rate, hours, day_hours, orders)
      values (v_id, v_rate, greatest(0, v_full_day - v_day_hours), v_full_day, v_orders)
      on conflict (expense_id) do update
        set hours = excluded.hours, day_hours = excluded.day_hours, orders = excluded.orders
        where (d.hours, d.day_hours, d.orders) is distinct from (excluded.hours, excluded.day_hours, excluded.orders);
      v_keep := v_keep || v_id;
    end if;
  end if;
  -- A pending share whose order no longer takes part leaves the list.
  update public.expenses set deleted_at = now()
   where category = 'daily_rate' and mechanic_id = p_mechanic and expense_date = p_date and deleted_at is null
     and status = 'pending' and id <> all (v_keep);
  perform set_config('app.daily_write', 'off', true);
end;
$$;
revoke all on function public.sync_daily_rate(uuid, date) from public, anon, authenticated;

create function public.task_daily_rate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    -- Completing a task changes nothing about the pay.
    if (old.employee_id, old.task_date, old.repair_order_id, old.start_time, old.end_time, old.deleted_at, old.status = 'cancelled')
         is not distinct from
       (new.employee_id, new.task_date, new.repair_order_id, new.start_time, new.end_time, new.deleted_at, new.status = 'cancelled') then
      return null;
    end if;
    if old.repair_order_id is not null then
      perform public.sync_daily_rate(old.employee_id, old.task_date);
    end if;
  end if;
  if new.repair_order_id is not null then
    perform public.sync_daily_rate(new.employee_id, new.task_date);
  end if;
  return null;
end;
$$;
revoke all on function public.task_daily_rate() from public, anon, authenticated;
create trigger y_daily_rate after insert or update on public.schedule_tasks
  for each row execute function public.task_daily_rate();

-- A cancelled or deleted order gives its share back to the other orders of the day.
create function public.order_daily_rate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  if (new.status = 'cancelled' and old.status <> 'cancelled') or (new.deleted_at is not null and old.deleted_at is null) then
    for r in select distinct t.employee_id, t.task_date from public.schedule_tasks t where t.repair_order_id = new.id loop
      perform public.sync_daily_rate(r.employee_id, r.task_date);
    end loop;
  end if;
  return null;
end;
$$;
revoke all on function public.order_daily_rate() from public, anon, authenticated;
create trigger z_daily_rate after update of status, deleted_at on public.repair_orders
  for each row execute function public.order_daily_rate();

-- Cancelling or reopening a share moves the others.
create function public.expense_status_daily_rate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.category = 'daily_rate' and new.status is distinct from old.status and new.status <> 'completed' then
    perform public.sync_daily_rate(new.mechanic_id, new.expense_date);
  end if;
  return null;
end;
$$;
revoke all on function public.expense_status_daily_rate() from public, anon, authenticated;
create trigger y_daily_rate after update of status on public.expenses
  for each row execute function public.expense_status_daily_rate();

-- Correcting the hours of a pending share; blank goes back to the hours of the tasks.
create function public.set_daily_rate_hours(p_expense_id uuid, p_hours numeric default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mechanic uuid;
  v_date     date;
begin
  if coalesce((select public.auth_role()) in ('admin', 'manager', 'service_admin'), false) is false then
    raise exception 'Your role cannot make this change' using errcode = '42501';
  end if;
  if p_hours is not null and (p_hours <= 0 or p_hours > 24) then
    raise exception 'Hours must be above 0 and at most 24' using errcode = '22023';
  end if;
  select mechanic_id, expense_date into v_mechanic, v_date from public.expenses
   where id = p_expense_id and category = 'daily_rate' and repair_order_id is not null and status = 'pending' and deleted_at is null for update;
  if not found then
    raise exception 'Only a pending daily rate can be changed' using errcode = 'P0002';
  end if;
  update public.expense_daily_rate set hours_override = p_hours where expense_id = p_expense_id;
  perform public.sync_daily_rate(v_mechanic, v_date);
end;
$$;
revoke all on function public.set_daily_rate_hours(uuid, numeric) from public, anon;
grant execute on function public.set_daily_rate_hours(uuid, numeric) to authenticated;

-- For the message after scheduling: who has no daily rate, and on how many orders each one's day is split. No pay amounts.
create function public.daily_rate_notes(p_mechanics uuid[], p_date date)
returns table (mechanic_name text, has_rate boolean, orders integer)
language sql
stable
security definer
set search_path = ''
as $$
  select btrim(e.first_name || ' ' || e.last_name), coalesce(e.daily_rate, 0) > 0,
         (select count(*)::int from public.expenses x
           where x.category = 'daily_rate' and x.mechanic_id = e.id and x.expense_date = p_date and x.deleted_at is null and x.status <> 'cancelled')
    from public.employees e
   where (select public.is_back_office()) and e.employee_type = 'field' and e.id = any (p_mechanics)
$$;
revoke all on function public.daily_rate_notes(uuid[], date) from public, anon;
grant execute on function public.daily_rate_notes(uuid[], date) to authenticated;

-- Pay is not for Staff, whoever's action made the expense.
drop policy expenses_select on public.expenses;
create policy expenses_select on public.expenses for select to authenticated
  using ((select public.is_back_office())
         or ((select public.is_signed_in()) and deleted_at is null and created_by = (select auth.uid()) and category <> 'daily_rate'));

create or replace view public.v_expense_list with (security_invoker=on) as
 SELECT e.id,
    e.expense_date,
    e.created_at,
    e.category,
        CASE e.category
            WHEN 'parts'::expense_category THEN 'Parts'::text
            WHEN 'fuel'::expense_category THEN 'Fuel'::text
            WHEN 'meals'::expense_category THEN 'Meals'::text
            WHEN 'transportation'::expense_category THEN 'Transportation'::text
            WHEN 'tools'::expense_category THEN 'Tools'::text
            WHEN 'outsourced'::expense_category THEN 'Outsourced work'::text
            WHEN 'overtime'::expense_category THEN 'Overtime'::text
            WHEN 'daily_rate'::expense_category THEN 'Daily rate'::text
            ELSE 'Other'::text
        END AS category_label,
    e.description,
    e.amount,
    e.status,
    e.repair_order_id,
    r.ro_no,
    e.created_by,
    u.full_name AS entered_by,
    lower(concat_ws(' '::text, e.description, (e.category)::text,
        CASE e.category
            WHEN 'outsourced'::expense_category THEN 'outsourced work'::text
            WHEN 'daily_rate'::expense_category THEN 'daily rate'::text
            ELSE NULL::text
        END, COALESCE(r.ro_no, 'overhead'::text), u.full_name, (e.status)::text, m.first_name, m.last_name)) AS search_text,
    NULLIF(concat_ws(' '::text, m.first_name, m.last_name), ''::text) AS mechanic_name
   FROM (((expenses e
     LEFT JOIN repair_orders r ON ((r.id = e.repair_order_id)))
     LEFT JOIN v_user_names u ON ((u.id = e.created_by)))
     LEFT JOIN employees m ON ((m.id = e.mechanic_id)))
  WHERE (e.deleted_at IS NULL);

create or replace view public.v_audit_log_list with (security_invoker=on) as
 WITH named AS (
         SELECT a.id,
            a.created_at,
            a.action,
            a.table_name,
            a.record_id,
            a.actor_name,
            a.actor_role,
            a.changed_fields,
            a.old_data,
            a.new_data,
            a.remarks,
                CASE a.table_name
                    WHEN 'customers'::text THEN 'Customers'::text
                    WHEN 'vehicles'::text THEN 'Vehicles'::text
                    WHEN 'customer_contacts'::text THEN 'Customer contacts'::text
                    WHEN 'vehicle_brands'::text THEN 'Vehicle brands'::text
                    WHEN 'vehicle_types'::text THEN 'Vehicle types'::text
                    WHEN 'employees'::text THEN 'Employees'::text
                    WHEN 'profiles'::text THEN 'Users'::text
                    WHEN 'repair_orders'::text THEN 'Repair orders'::text
                    WHEN 'repair_order_mechanics'::text THEN 'Repair order mechanics'::text
                    WHEN 'payments'::text THEN 'Payments'::text
                    WHEN 'repair_order_labor'::text THEN 'Labor charges'::text
                    WHEN 'expenses'::text THEN 'Expenses'::text
                    WHEN 'expense_overtime'::text THEN 'Overtime'::text
                    WHEN 'expense_daily_rate'::text THEN 'Daily rate'::text
                    WHEN 'expense_attachments'::text THEN 'Expense files'::text
                    WHEN 'schedule_tasks'::text THEN 'Tasks'::text
                    ELSE a.table_name
                END AS module_label,
                CASE (a.action)::text
                    WHEN 'create'::text THEN 'Created'::text
                    WHEN 'update'::text THEN 'Updated'::text
                    WHEN 'status_change'::text THEN 'Status changed'::text
                    ELSE 'Deleted'::text
                END AS action_label,
                CASE a.table_name
                    WHEN 'customers'::text THEN ( SELECT c.name
                       FROM customers c
                      WHERE (c.id = a.record_id))
                    WHEN 'vehicles'::text THEN ( SELECT COALESCE(v.plate_no, v.chassis_no, v.serial_no) AS "coalesce"
                       FROM vehicles v
                      WHERE (v.id = a.record_id))
                    WHEN 'customer_contacts'::text THEN ( SELECT k.name
                       FROM customer_contacts k
                      WHERE (k.id = a.record_id))
                    WHEN 'vehicle_types'::text THEN ( SELECT y.name
                       FROM vehicle_types y
                      WHERE (y.id = a.record_id))
                    WHEN 'vehicle_brands'::text THEN ( SELECT b.name
                       FROM vehicle_brands b
                      WHERE (b.id = a.record_id))
                    WHEN 'employees'::text THEN ( SELECT concat_ws(' '::text, e.first_name, e.last_name) AS concat_ws
                       FROM employees e
                      WHERE (e.id = a.record_id))
                    WHEN 'profiles'::text THEN ( SELECT p.username
                       FROM profiles p
                      WHERE (p.id = a.record_id))
                    WHEN 'repair_orders'::text THEN ( SELECT r.ro_no
                       FROM repair_orders r
                      WHERE (r.id = a.record_id))
                    WHEN 'repair_order_mechanics'::text THEN ( SELECT concat_ws(' · '::text, r.ro_no, concat_ws(' '::text, e.first_name, e.last_name)) AS concat_ws
                       FROM ((repair_order_mechanics m
                         LEFT JOIN repair_orders r ON ((r.id = m.repair_order_id)))
                         LEFT JOIN employees e ON ((e.id = m.employee_id)))
                      WHERE (m.id = a.record_id))
                    WHEN 'repair_order_labor'::text THEN ( SELECT concat_ws(' · '::text, r.ro_no, l.description) AS concat_ws
                       FROM (repair_order_labor l
                         JOIN repair_orders r ON ((r.id = l.repair_order_id)))
                      WHERE (l.id = a.record_id))
                    WHEN 'payments'::text THEN ( SELECT r.ro_no
                       FROM (payments p
                         JOIN repair_orders r ON ((r.id = p.repair_order_id)))
                      WHERE (p.id = a.record_id))
                    WHEN 'expenses'::text THEN ( SELECT concat_ws(' · '::text, COALESCE(x.description, initcap(replace((x.category)::text, '_'::text, ' '::text))), to_char((x.expense_date)::timestamp with time zone, 'Mon FMDD, YYYY'::text)) AS concat_ws
                       FROM expenses x
                      WHERE (x.id = a.record_id))
                    WHEN 'expense_overtime'::text THEN ( SELECT concat_ws(' '::text, e.first_name, e.last_name) AS concat_ws
                       FROM ((expense_overtime o
                         JOIN expenses x ON ((x.id = o.expense_id)))
                         JOIN employees e ON ((e.id = x.mechanic_id)))
                      WHERE (o.id = a.record_id))
                    WHEN 'expense_daily_rate'::text THEN ( SELECT concat_ws(' '::text, e.first_name, e.last_name) AS concat_ws
                       FROM ((expense_daily_rate d
                         JOIN expenses x ON ((x.id = d.expense_id)))
                         JOIN employees e ON ((e.id = x.mechanic_id)))
                      WHERE (d.id = a.record_id))
                    WHEN 'expense_attachments'::text THEN ( SELECT f.file_name
                       FROM expense_attachments f
                      WHERE (f.id = a.record_id))
                    WHEN 'schedule_tasks'::text THEN ( SELECT t.title
                       FROM schedule_tasks t
                      WHERE (t.id = a.record_id))
                    ELSE NULL::text
                END AS record_label
           FROM audit_logs a
        )
 SELECT id,
    created_at,
    action,
    table_name,
    record_id,
    actor_name,
    actor_role,
    changed_fields,
    old_data,
    new_data,
    remarks,
    module_label,
    action_label,
    record_label,
    lower(concat_ws(' '::text, module_label, action_label, record_label, actor_name, replace((actor_role)::text, '_'::text, ' '::text), replace(replace(array_to_string(changed_fields, ' '::text), '_id'::text, ''::text), '_'::text, ' '::text), remarks)) AS search_text
   FROM named n;
