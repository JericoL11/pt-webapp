-- pgTAP tests for employee registration (migration *_employee_registration.sql).
-- Run on a local database: `npx supabase test db`. Everything is rolled back.

begin;
select * from no_plan();

create schema er_tests;

create function er_tests.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

create function er_tests.as_system() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

create function er_tests.rows_affected(p_sql text) returns bigint language plpgsql as $$
declare n bigint;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end $$;

grant usage on schema er_tests to authenticated, anon;
grant execute on all functions in schema er_tests to authenticated, anon;

-- Fixtures: an Admin, a Service Admin and a Staff login, plus two future Auth users for new logins.
insert into auth.users (id, email, aud, role) values
  ('a1000000-0000-0000-0000-000000000001', 'er-admin@users.ptcebu.local', 'authenticated', 'authenticated'),
  ('a1000000-0000-0000-0000-000000000002', 'er-sa@users.ptcebu.local',    'authenticated', 'authenticated'),
  ('a1000000-0000-0000-0000-000000000003', 'er-staff@users.ptcebu.local', 'authenticated', 'authenticated'),
  ('a1000000-0000-0000-0000-000000000004', 'er-new1@users.ptcebu.local',  'authenticated', 'authenticated'),
  ('a1000000-0000-0000-0000-000000000005', 'er-new2@users.ptcebu.local',  'authenticated', 'authenticated'),
  ('a1000000-0000-0000-0000-000000000006', 'er-new3@users.ptcebu.local',  'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name) values
  ('a2000000-0000-0000-0000-000000000001', 'office', 'Ada', 'Admin'),
  ('a2000000-0000-0000-0000-000000000002', 'office', 'Sam', 'Service'),
  ('a2000000-0000-0000-0000-000000000003', 'office', 'Stan', 'Staff');
insert into public.profiles (id, employee_id, username, role) values
  ('a1000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001', 'er-admin', 'admin'),
  ('a1000000-0000-0000-0000-000000000002', 'a2000000-0000-0000-0000-000000000002', 'er-sa',    'service_admin'),
  ('a1000000-0000-0000-0000-000000000003', 'a2000000-0000-0000-0000-000000000003', 'er-staff', 'staff');

-- 1. Grants
select is(has_function_privilege('anon', 'public.register_office_employee(text, text, text, text, text, date, numeric, uuid, text, public.app_role, boolean)', 'EXECUTE'), false,
  'anon cannot call register_office_employee');
select is(has_function_privilege('anon', 'public.finish_password_change()', 'EXECUTE'), false,
  'anon cannot call finish_password_change');
select is(has_function_privilege('authenticated', 'public.finish_password_change()', 'EXECUTE'), true,
  'signed-in users can call finish_password_change');

-- 2. Admin registers an employee with a login
select er_tests.act_as('a1000000-0000-0000-0000-000000000001');

select results_eq(
  $$ select out_employee_no ~ '^EMP-[0-9]{4}$' from public.register_office_employee(
       '  Lara ', ' Lopez ', 'Cashier', '0917 000 0001', 'lara@example.com', '2026-01-05', 650,
       'a1000000-0000-0000-0000-000000000004', 'lara.lopez', 'staff', true) $$,
  $$ values (true) $$,
  'Admin registers an office employee with a login and gets an EMP- number');

select results_eq(
  $$ select e.first_name, e.last_name, e.job_title, e.employee_type::text, e.created_by = 'a1000000-0000-0000-0000-000000000001'::uuid
       from public.employees e where lower(e.email) = 'lara@example.com' $$,
  $$ values ('Lara'::text, 'Lopez'::text, 'Cashier'::text, 'office'::text, true) $$,
  'names are trimmed and the Admin is stamped as creator');

select results_eq(
  $$ select p.username, p.role::text, p.must_change_password, p.is_active, p.created_by = 'a1000000-0000-0000-0000-000000000001'::uuid
       from public.profiles p where p.id = 'a1000000-0000-0000-0000-000000000004' $$,
  $$ values ('lara.lopez'::text, 'staff'::text, true, true, true) $$,
  'the login profile is created with must_change_password set');

select er_tests.as_system();
select is((select count(*) from public.audit_logs where table_name = 'employees' and action = 'create'
             and new_data ->> 'email' = 'lara@example.com'), 1::bigint, 'the employee creation is in the transaction log');
select is((select count(*) from public.audit_logs where table_name = 'profiles' and action = 'create'
             and record_id = 'a1000000-0000-0000-0000-000000000004'), 1::bigint, 'the login creation is in the transaction log');

-- 3. Admin registers an employee without a login
select er_tests.act_as('a1000000-0000-0000-0000-000000000001');
select results_eq(
  $$ select out_employee_no is not null from public.register_office_employee('No', 'Login') $$,
  $$ values (true) $$, 'an employee can be registered without a login');
select is((select count(*) from public.profiles where employee_id in (select id from public.employees where first_name = 'No' and last_name = 'Login')),
  0::bigint, 'no profile is created when no login is asked for');

-- 4. Validation
create temp table er_before on commit drop as
  select count(*) as n from public.employees where first_name = 'Dup' and last_name in ('Email', 'User');
select throws_ok(
  $$ select * from public.register_office_employee('A', 'B', p_user_id => 'a1000000-0000-0000-0000-000000000005') $$,
  '22023', 'A login needs a username and a role', 'a login without a username and role is refused');

select throws_ok(
  $$ select * from public.register_office_employee('Dup', 'Email', p_email => ' LARA@example.com ') $$,
  '23505', null, 'a second active employee with the same email (any case) is refused');

select throws_ok(
  $$ select * from public.register_office_employee('Dup', 'User', p_user_id => 'a1000000-0000-0000-0000-000000000005', p_username => 'LARA.LOPEZ', p_role => 'staff') $$,
  '23505', null, 'a username that exists in another case is refused');

-- the failed attempts above rolled back their own work; nothing half-created remains
select is((select count(*) from public.employees where first_name = 'Dup' and last_name in ('Email', 'User')), (select n from er_before),
  'a failed registration leaves no employee behind');

-- 5. Other roles cannot register
select er_tests.as_system();
select er_tests.act_as('a1000000-0000-0000-0000-000000000002');
select throws_ok(
  $$ select * from public.register_office_employee('Sa', 'Try') $$,
  '42501', null, 'Service Admin cannot register office employees');
select er_tests.as_system();
select er_tests.act_as('a1000000-0000-0000-0000-000000000003');
select throws_ok(
  $$ select * from public.register_office_employee('Staff', 'Try') $$,
  '42501', null, 'Staff cannot register office employees');
select er_tests.as_system();

-- 6. finish_password_change clears only the caller's own flag
update public.profiles set must_change_password = true
 where id in ('a1000000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000004');
select er_tests.act_as('a1000000-0000-0000-0000-000000000003');
select public.finish_password_change();
select er_tests.as_system();
select results_eq(
  $$ select id::text, must_change_password from public.profiles
      where id in ('a1000000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000004') order by id $$,
  $$ values ('a1000000-0000-0000-0000-000000000003'::text, false), ('a1000000-0000-0000-0000-000000000004'::text, true) $$,
  'finish_password_change clears the caller''s flag and nobody else''s');

-- 7. Staff and Service Admin cannot set the flag on others (profiles are Admin-only)
select er_tests.act_as('a1000000-0000-0000-0000-000000000002');
select is(er_tests.rows_affected($$ update public.profiles set must_change_password = true where username = 'er-staff' $$), 0::bigint,
  'Service Admin cannot change profiles');

select * from finish();
rollback;
