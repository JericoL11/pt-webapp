-- pgTAP tests for password reset by email (migration *_password_reset.sql).
-- Run on a local database: `npx supabase test db`. Everything is rolled back.

begin;
select * from no_plan();

create schema pr_tests;

create function pr_tests.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

create function pr_tests.as_system() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

grant usage on schema pr_tests to authenticated, service_role;
grant execute on all functions in schema pr_tests to authenticated, service_role;

-- Fixtures: an Admin with an email, a Staff login without one, an inactive login with one.
insert into auth.users (id, email, aud, role) values
  ('91000000-0000-0000-0000-000000000001', 'pr-admin@users.ptcebu.local',    'authenticated', 'authenticated'),
  ('91000000-0000-0000-0000-000000000002', 'pr-staff@users.ptcebu.local',    'authenticated', 'authenticated'),
  ('91000000-0000-0000-0000-000000000003', 'pr-inactive@users.ptcebu.local', 'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name, email) values
  ('92000000-0000-0000-0000-000000000001', 'office', 'Ana',  'Admin',    'ana@example.com'),
  ('92000000-0000-0000-0000-000000000002', 'office', 'Sid',  'Staff',    '   '),
  ('92000000-0000-0000-0000-000000000003', 'office', 'Ivan', 'Inactive', 'ivan@example.com');
insert into public.profiles (id, employee_id, username, role, is_active) values
  ('91000000-0000-0000-0000-000000000001', '92000000-0000-0000-0000-000000000001', 'pr-Admin',    'admin', true),
  ('91000000-0000-0000-0000-000000000002', '92000000-0000-0000-0000-000000000002', 'pr-staff',    'staff', true),
  ('91000000-0000-0000-0000-000000000003', '92000000-0000-0000-0000-000000000003', 'pr-inactive', 'staff', false);

-- 1. Who may call the functions
select is(has_function_privilege('anon', 'public.begin_password_reset(text, text)', 'EXECUTE'), false,
  'anon cannot call begin_password_reset');
select is(has_function_privilege('authenticated', 'public.begin_password_reset(text, text)', 'EXECUTE'), false,
  'signed-in users cannot call begin_password_reset');
select is(has_function_privilege('service_role', 'public.begin_password_reset(text, text)', 'EXECUTE'), true,
  'the server (service_role) can call begin_password_reset');
select is(has_function_privilege('authenticated', 'public.finish_password_reset(uuid, boolean)', 'EXECUTE'), false,
  'signed-in users cannot call finish_password_reset');
select is(has_table_privilege('authenticated', 'public.password_reset_requests', 'INSERT,UPDATE,DELETE'), false,
  'signed-in users cannot write the reset log');
select is(has_table_privilege('anon', 'public.password_reset_requests', 'SELECT'), false,
  'anon cannot read the reset log');

-- 2. Lookups by email address (as the server)
set local role service_role;

select results_eq(
  $$ select username, email, first_name, outcome from public.begin_password_reset(' ANA@Example.com ', '10.0.0.1') $$,
  $$ values ('pr-Admin'::text, 'ana@example.com'::text, 'Ana'::text, 'pending'::text) $$,
  'email address (any case, trimmed) finds the login and returns its username and email');

select throws_ok(
  $$ select * from public.begin_password_reset('pr-admin', '10.0.0.2') $$,
  '22023', 'an email address is required', 'a username is refused: email only');

select throws_ok(
  $$ select * from public.begin_password_reset('   ', '10.0.0.3') $$,
  '22023', 'an email address is required', 'blank input is refused');

select results_eq(
  $$ select email, outcome from public.begin_password_reset('ivan@example.com', '10.0.0.4') $$,
  $$ values (null::text, 'no_account'::text) $$,
  'email of an inactive login: no_account, nothing to send');

select results_eq(
  $$ select email, outcome from public.begin_password_reset('nobody@example.com', '10.0.0.5') $$,
  $$ values (null::text, 'no_account'::text) $$,
  'unknown email: no_account, nothing to send');

-- 3. Rate limits
select is((select outcome from public.begin_password_reset('ana@example.com', '10.0.0.6')), 'rate_limited',
  'a second request for the same account within a minute is rate limited');

select pr_tests.as_system();
update public.password_reset_requests set created_at = now() - interval '2 minutes' where username = 'pr-admin';
set local role service_role;
select is((select outcome from public.begin_password_reset('ana@example.com', '10.0.0.7')), 'pending',
  'after a minute the same account can ask again');

select pr_tests.as_system();
insert into public.password_reset_requests (username, client_ip, outcome, created_at)
  select 'flood-' || g, '10.9.9.9', 'no_account', now() - interval '5 minutes' from generate_series(1, 20) g;
set local role service_role;
select is((select outcome from public.begin_password_reset('someone-new@example.com', '10.9.9.9')), 'rate_limited',
  'twenty requests from one IP in an hour: the next is rate limited');

select pr_tests.as_system();
update public.password_reset_requests set created_at = now() - interval '2 minutes' where username = 'pr-admin';
insert into public.password_reset_requests (username, outcome, created_at)
  select 'pr-admin', 'sent', now() - interval '10 minutes' from generate_series(1, 3) g;
set local role service_role;
select is((select outcome from public.begin_password_reset('ana@example.com', '10.0.0.8')), 'rate_limited',
  'five requests for one account in an hour: the next is rate limited');

-- 4. finish_password_reset
select pr_tests.as_system();
delete from public.password_reset_requests where username = 'pr-admin';
set local role service_role;
create temp table pr_req on commit drop as
  select request_id from public.begin_password_reset('ana@example.com', '10.0.0.9');
select public.finish_password_reset((select request_id from pr_req), true);
select pr_tests.as_system();
select results_eq(
  $$ select outcome::text, finished_at is not null from public.password_reset_requests
     where id = (select request_id from pr_req) $$,
  $$ values ('sent'::text, true) $$,
  'finish_password_reset records the email as sent');

set local role service_role;
select public.finish_password_reset((select request_id from pr_req), false);
select pr_tests.as_system();
select is((select outcome::text from public.password_reset_requests where id = (select request_id from pr_req)),
  'sent', 'a finished request cannot be changed again');

-- 4b. Shared addresses and the log
-- Employees now have a unique-email index, so two logins sharing an address can no longer be
-- created through the app. begin_password_reset still refuses to guess if it ever happens
-- (for example data from before the index), so drop the index inside this rolled-back test.
select pr_tests.as_system();
drop index public.employees_email_key;
insert into auth.users (id, email, aud, role) values
  ('91000000-0000-0000-0000-000000000004', 'pr-twin1@users.ptcebu.local', 'authenticated', 'authenticated'),
  ('91000000-0000-0000-0000-000000000005', 'pr-twin2@users.ptcebu.local', 'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name, email) values
  ('92000000-0000-0000-0000-000000000004', 'office', 'Tim', 'Twin', 'shared@example.com'),
  ('92000000-0000-0000-0000-000000000005', 'office', 'Tom', 'Twin', 'Shared@Example.com');
insert into public.profiles (id, employee_id, username, role) values
  ('91000000-0000-0000-0000-000000000004', '92000000-0000-0000-0000-000000000004', 'pr-twin1', 'staff'),
  ('91000000-0000-0000-0000-000000000005', '92000000-0000-0000-0000-000000000005', 'pr-twin2', 'staff');
set local role service_role;

select results_eq(
  $$ select username, email, outcome from public.begin_password_reset('shared@example.com', '10.1.0.5') $$,
  $$ values (null::text, null::text, 'ambiguous'::text) $$,
  'email shared by two active logins: ambiguous, nothing to send');

select pr_tests.as_system();
select is(
  (select count(*) from public.password_reset_requests where username like '%@%'),
  0::bigint, 'the reset log never stores an email address');
select is(
  (select count(*) from public.password_reset_requests where username = 'email:' || md5('nobody@example.com')),
  1::bigint, 'an unknown email is logged as a fingerprint');

-- 5. Who can read the log
select pr_tests.act_as('91000000-0000-0000-0000-000000000001');
select ok((select count(*) from public.password_reset_requests) > 0, 'Admin can read the reset log');
select pr_tests.as_system();
select pr_tests.act_as('91000000-0000-0000-0000-000000000002');
select is((select count(*) from public.password_reset_requests), 0::bigint, 'Staff cannot read the reset log');
select pr_tests.as_system();

select * from finish();
rollback;
