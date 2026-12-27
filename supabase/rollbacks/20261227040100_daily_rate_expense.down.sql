-- Undo 20261227040100_daily_rate_expense. The daily rate expenses it made are removed (soft delete); their log entries stay.
begin;

drop trigger z_daily_rate on public.repair_orders;
drop trigger y_daily_rate on public.schedule_tasks;
drop trigger y_daily_rate on public.expenses;
drop trigger b_guard_daily_rate on public.expenses;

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
                    WHEN 'expenses'::text THEN ( SELECT concat_ws(' · '::text, COALESCE(x.description, initcap((x.category)::text)), to_char((x.expense_date)::timestamp with time zone, 'Mon FMDD, YYYY'::text)) AS concat_ws
                       FROM expenses x
                      WHERE (x.id = a.record_id))
                    WHEN 'expense_overtime'::text THEN ( SELECT concat_ws(' '::text, e.first_name, e.last_name) AS concat_ws
                       FROM ((expense_overtime o
                         JOIN expenses x ON ((x.id = o.expense_id)))
                         JOIN employees e ON ((e.id = x.mechanic_id)))
                      WHERE (o.id = a.record_id))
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
            ELSE NULL::text
        END, COALESCE(r.ro_no, 'overhead'::text), u.full_name, (e.status)::text, m.first_name, m.last_name)) AS search_text,
    NULLIF(concat_ws(' '::text, m.first_name, m.last_name), ''::text) AS mechanic_name
   FROM (((expenses e
     LEFT JOIN repair_orders r ON ((r.id = e.repair_order_id)))
     LEFT JOIN v_user_names u ON ((u.id = e.created_by)))
     LEFT JOIN employees m ON ((m.id = e.mechanic_id)))
  WHERE (e.deleted_at IS NULL);

drop function public.order_daily_rate();
drop function public.task_daily_rate();
drop function public.expense_status_daily_rate();
drop function public.set_daily_rate_hours(uuid, numeric);
drop function public.daily_rate_notes(uuid[], date);
drop function public.sync_daily_rate(uuid, date);
drop function public.guard_daily_rate();
drop table public.expense_daily_rate;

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
$function$;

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
$function$;

alter table public.expenses disable trigger user;
update public.expenses set deleted_at = coalesce(deleted_at, now()), mechanic_id = null, category = 'other',
       description = coalesce(description, 'Daily rate')
 where category = 'daily_rate';
alter table public.expenses enable trigger user;

drop index public.expenses_daily_rate_key;
drop index public.expenses_daily_rate_overhead_key;
alter table public.expenses drop constraint expenses_mechanic_only_overtime;
alter table public.expenses add constraint expenses_mechanic_only_overtime check (mechanic_id is null or category = 'overtime');

drop policy expenses_select on public.expenses;
create policy expenses_select on public.expenses for select to authenticated using ((( SELECT is_back_office() AS is_back_office) OR (( SELECT is_signed_in() AS is_signed_in) AND (deleted_at IS NULL) AND (created_by = ( SELECT auth.uid() AS uid)))));

delete from supabase_migrations.schema_migrations where version = '20261227040100';
commit;
