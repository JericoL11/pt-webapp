-- ===========================================================================
-- Employee registration (Step 3)
--
--  1. profiles.must_change_password: set when an Admin creates a login or resets a password
--     with a temporary one; the app keeps the user on /settings until they choose their own.
--  2. finish_password_change(): the signed-in user clears their own flag after changing it.
--  3. register_office_employee(): creates an office employee and, optionally, their login
--     profile in ONE transaction. It runs as the caller (security invoker), so RLS still
--     decides: only Admin can insert office employees and profiles. The Auth user is created
--     by the server first (secret key) and passed in as p_user_id.
--  4. One active employee per email address (case-insensitive), so a password-reset email
--     always identifies a single person.
-- ===========================================================================

alter table public.profiles
  add column must_change_password boolean not null default false;

create function public.finish_password_change()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.profiles
     set must_change_password = false
   where id = (select auth.uid())
     and must_change_password;
$$;

revoke all on function public.finish_password_change() from public, anon;
grant execute on function public.finish_password_change() to authenticated;

create unique index employees_email_key
  on public.employees (lower(btrim(email)))
  where deleted_at is null and email is not null and btrim(email) <> '';

create function public.register_office_employee(
  p_first_name  text,
  p_last_name   text,
  p_job_title   text default null,
  p_phone       text default null,
  p_email       text default null,
  p_hire_date   date default null,
  p_daily_rate  numeric default null,
  p_user_id     uuid default null,
  p_username    text default null,
  p_role        public.app_role default null,
  p_must_change_password boolean default true
)
returns table (out_employee_id uuid, out_employee_no text)
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  v_no text;
begin
  if p_user_id is not null and (nullif(btrim(coalesce(p_username, '')), '') is null or p_role is null) then
    raise exception 'A login needs a username and a role' using errcode = '22023';
  end if;

  insert into public.employees (employee_type, first_name, last_name, job_title, phone, email, hire_date, daily_rate)
  values ('office', btrim(p_first_name), btrim(p_last_name), nullif(btrim(coalesce(p_job_title, '')), ''),
          nullif(btrim(coalesce(p_phone, '')), ''), nullif(btrim(coalesce(p_email, '')), ''), p_hire_date, p_daily_rate)
  returning id, employee_no into v_id, v_no;

  if p_user_id is not null then
    insert into public.profiles (id, employee_id, username, role, must_change_password)
    values (p_user_id, v_id, btrim(p_username), p_role, p_must_change_password);
  end if;

  return query select v_id, v_no;
end;
$$;

revoke all on function public.register_office_employee(text, text, text, text, text, date, numeric, uuid, text, public.app_role, boolean)
  from public, anon;
grant execute on function public.register_office_employee(text, text, text, text, text, date, numeric, uuid, text, public.app_role, boolean)
  to authenticated;
