-- Database schema, part 2 of 7: employees, login profiles, role helpers.

-- ---------------------------------------------------------------------------
-- employees: one table for office staff and for field staff (mechanics, helpers).
-- Office employees are registered by Admin and may get a login (see profiles).
-- Field employees are added by Admin or Service Admin and never log in.
-- ---------------------------------------------------------------------------
create sequence public.employee_office_seq;
create sequence public.employee_field_seq;

create table public.employees (
  id            uuid primary key default gen_random_uuid(),
  employee_no   text not null unique,
  employee_type public.employee_type not null,
  first_name    text not null check (btrim(first_name) <> ''),
  last_name     text not null check (btrim(last_name) <> ''),
  job_title     text,
  field_position public.field_position,
  phone         text,
  email         text,
  hire_date     date,
  daily_rate    numeric(12, 2) check (daily_rate is null or daily_rate >= 0),
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  created_by    uuid,
  updated_at    timestamptz not null default now(),
  updated_by    uuid,
  deleted_at    timestamptz,
  constraint employees_position_matches_type check (
    (employee_type = 'field'  and field_position is not null) or
    (employee_type = 'office' and field_position is null)
  ),
  constraint employees_job_title_office_only check (employee_type = 'office' or job_title is null)
);

-- Employee numbers: EMP-0001 for office, MEC-0001 for field. Filled in when the form leaves it empty.
create function public.assign_employee_no()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.employee_no is null or btrim(new.employee_no) = '' then
    new.employee_no := case new.employee_type
      when 'office' then 'EMP-' || lpad(nextval('public.employee_office_seq')::text, 4, '0')
      else               'MEC-' || lpad(nextval('public.employee_field_seq')::text, 4, '0')
    end;
  end if;
  return new;
end;
$$;

create trigger b_assign_employee_no before insert on public.employees
  for each row execute function public.assign_employee_no();
create trigger b_immutable_columns before update on public.employees
  for each row execute function public.guard_immutable_columns('employee_type', 'employee_no');
create trigger c_set_audit_columns before insert or update on public.employees
  for each row execute function public.set_audit_columns();

create index employees_type_idx on public.employees (employee_type) where deleted_at is null;

-- ---------------------------------------------------------------------------
-- profiles: login accounts. id is the Supabase Auth user id.
-- Users sign in with a username. Supabase Auth needs an email, so the app derives a
-- hidden one from the username (lib/auth/username.ts); the username cannot change later.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id),
  employee_id uuid not null unique references public.employees (id),
  username    text not null check (username ~ '^[A-Za-z0-9._-]{3,30}$'),
  role        public.app_role not null,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  created_by  uuid references public.profiles (id),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references public.profiles (id),
  deleted_at  timestamptz
);

-- Usernames are unique regardless of case: "Admin" and "admin" are the same login.
create unique index profiles_username_key on public.profiles (lower(username));

-- employees was created first, so its audit foreign keys are added now.
alter table public.employees
  add constraint employees_created_by_fkey foreign key (created_by) references public.profiles (id),
  add constraint employees_updated_by_fkey foreign key (updated_by) references public.profiles (id);

-- A login belongs to an office employee. A user cannot demote or deactivate themselves.
create function public.guard_profiles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_type public.employee_type;
begin
  select e.employee_type into v_type from public.employees e where e.id = new.employee_id;
  if v_type is distinct from 'office' then
    raise exception 'Only office employees can have a login' using errcode = '23514';
  end if;

  if tg_op = 'UPDATE'
     and (select auth.uid()) = old.id
     and (new.role is distinct from old.role or new.is_active is false) then
    raise exception 'You cannot change your own role or deactivate your own account'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger b_guard_profiles before insert or update on public.profiles
  for each row execute function public.guard_profiles();
create trigger b_immutable_columns before update on public.profiles
  for each row execute function public.guard_immutable_columns('employee_id', 'username');
create trigger c_set_audit_columns before insert or update on public.profiles
  for each row execute function public.set_audit_columns();

-- ---------------------------------------------------------------------------
-- Role helpers used by every RLS policy. They read profiles as the owner (security definer)
-- so a policy on profiles itself cannot recurse. An inactive or missing profile has no role.
-- ---------------------------------------------------------------------------
create function public.auth_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = (select auth.uid()) and p.is_active and p.deleted_at is null
$$;

create function public.auth_employee_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.employee_id
  from public.profiles p
  where p.id = (select auth.uid()) and p.is_active and p.deleted_at is null
$$;

-- Signed in with an active profile (any of the four roles).
create function public.is_signed_in()
returns boolean
language sql
stable
set search_path = ''
as $$ select (select public.auth_role()) is not null $$;

-- Admin, Manager or Service Admin: reports, profit figures and soft deletes.
create function public.is_back_office()
returns boolean
language sql
stable
set search_path = ''
as $$ select coalesce((select public.auth_role()) in ('admin', 'manager', 'service_admin'), false) $$;

-- Who may add or edit an employee of this type: Admin any; Service Admin field only.
create function public.can_manage_employee(p_type public.employee_type)
returns boolean
language sql
stable
set search_path = ''
as $$
  select case (select public.auth_role())
    when 'admin'         then true
    when 'service_admin' then p_type = 'field'
    else false
  end
$$;

-- ---------------------------------------------------------------------------
-- bootstrap_admin(): creates the first Admin's employee record and login profile.
-- Called once by `npm run create-admin` (scripts/create-admin.mjs) with the secret key, after
-- that script has created the Auth user. Refuses when an Admin already exists, so it cannot
-- be used to add more admins; later logins are created by Admin in the app.
-- ---------------------------------------------------------------------------
create function public.bootstrap_admin(
  p_user_id    uuid,
  p_username   text,
  p_first_name text,
  p_last_name  text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_employee_id uuid;
begin
  if exists (select 1 from public.profiles p where p.role = 'admin' and p.deleted_at is null) then
    raise exception 'An Admin login already exists' using errcode = '23505';
  end if;

  insert into public.employees (employee_type, first_name, last_name, job_title)
  values ('office', p_first_name, p_last_name, 'System administrator')
  returning id into v_employee_id;

  insert into public.profiles (id, employee_id, username, role)
  values (p_user_id, v_employee_id, p_username, 'admin');

  return v_employee_id;
end;
$$;

revoke all on function public.assign_employee_no() from public, anon, authenticated;
revoke all on function public.guard_profiles()     from public, anon, authenticated;
revoke all on function public.auth_role()          from public, anon;
revoke all on function public.auth_employee_id()   from public, anon;
revoke all on function public.is_signed_in()       from public, anon;
revoke all on function public.is_back_office()     from public, anon;
revoke all on function public.can_manage_employee(public.employee_type) from public, anon;
revoke all on function public.bootstrap_admin(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.bootstrap_admin(uuid, text, text, text) to service_role;
grant execute on function public.auth_role()          to authenticated;
grant execute on function public.auth_employee_id()   to authenticated;
grant execute on function public.is_signed_in()       to authenticated;
grant execute on function public.is_back_office()     to authenticated;
grant execute on function public.can_manage_employee(public.employee_type) to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security. No grants and no policies for anon. No delete grant for anyone:
-- records are soft deleted (deleted_at).
-- ---------------------------------------------------------------------------
alter table public.employees enable row level security;
alter table public.profiles  enable row level security;

-- Start from nothing: the project's default privileges may hand out more than we want.
revoke all on public.employees, public.profiles from public, anon, authenticated;
revoke all on sequence public.employee_office_seq, public.employee_field_seq from public, anon, authenticated;
grant select, insert, update on public.employees to authenticated;
grant select, insert, update on public.profiles  to authenticated;

-- employees: everyone signed in can read; Admin manages office staff, Admin and Service Admin manage field staff.
create policy employees_select on public.employees for select to authenticated
  using ((select public.is_signed_in()) and (deleted_at is null or (select public.is_back_office())));
create policy employees_insert on public.employees for insert to authenticated
  with check (public.can_manage_employee(employee_type) and deleted_at is null);
create policy employees_update on public.employees for update to authenticated
  using (deleted_at is null and public.can_manage_employee(employee_type))
  with check (public.can_manage_employee(employee_type));

-- profiles: Admin reads and manages all; everyone else reads only their own row.
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.auth_role()) = 'admin');
create policy profiles_insert on public.profiles for insert to authenticated
  with check ((select public.auth_role()) = 'admin');
create policy profiles_update on public.profiles for update to authenticated
  using ((select public.auth_role()) = 'admin')
  with check ((select public.auth_role()) = 'admin');
