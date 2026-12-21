-- Database schema, part 1 of 7: enums and generic trigger functions.
--
-- Trigger order on every business table (Postgres fires same-event triggers in name order):
--   a_guard_*      before insert/update   refuse direct writes to workflow columns
--   b_*            before insert/update   table specific rules
--   c_set_audit_columns  before insert/update   stamps created_by / updated_by / updated_at
--   z_log_audit    after insert/update/delete   writes the transaction log

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.app_role         as enum ('admin', 'manager', 'service_admin', 'staff');
create type public.employee_type    as enum ('office', 'field');
create type public.field_position   as enum ('mechanic', 'senior_mechanic', 'helper');
create type public.workflow_status  as enum ('pending', 'completed', 'cancelled');
create type public.payment_status   as enum ('unpaid', 'partial', 'paid');
create type public.expense_category as enum ('parts', 'fuel', 'meals', 'transportation', 'tools', 'outsourced', 'other');
create type public.audit_action     as enum ('create', 'update', 'delete', 'status_change');

-- ---------------------------------------------------------------------------
-- set_audit_columns(): who created the row and who touched it last.
-- A signed-in user can never choose these values: they always come from the JWT.
-- A system caller (service role, SQL editor, the Excel import) has no auth.uid(); it may
-- pass created_by explicitly, otherwise the columns stay null.
-- ---------------------------------------------------------------------------
create function public.set_audit_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.created_by := coalesce(v_uid, new.created_by);
    new.updated_at := new.created_at;
    new.updated_by := new.created_by;
  else
    new.id         := old.id;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_at := now();
    new.updated_by := v_uid;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- guard_immutable_columns('col', ...): refuse to change the named columns after insert.
-- ---------------------------------------------------------------------------
create function public.guard_immutable_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_col text;
begin
  foreach v_col in array tg_argv loop
    if to_jsonb(new) -> v_col is distinct from to_jsonb(old) -> v_col then
      raise exception '% cannot be changed once the record is created', v_col
        using errcode = '23514';
    end if;
  end loop;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- guard_status_column(): status moves only through transition_status().
-- Signed-in users may insert 'pending' rows only. System callers (no auth.uid()) are exempt,
-- which is what the Excel import needs to load completed history.
-- ---------------------------------------------------------------------------
create function public.guard_status_column()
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
    if new.status <> 'pending' then
      raise exception 'New records must start as pending' using errcode = '42501';
    end if;
  elsif new.status is distinct from old.status then
    raise exception 'Status can only be changed with transition_status()' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Internal trigger functions are never called through the API.
revoke all on function public.set_audit_columns()        from public, anon, authenticated;
revoke all on function public.guard_immutable_columns()  from public, anon, authenticated;
revoke all on function public.guard_status_column()      from public, anon, authenticated;
