-- pgTAP tests: a mechanic or helper can have a login, always with the Mechanic role.
-- Run on a local database: `npx supabase test db`. Everything is rolled back.

begin;
select * from no_plan();

insert into auth.users (id, email, aud, role) values
  ('f5000000-0000-0000-0000-000000000001', 'ml-mech@users.ptcebu.local', 'authenticated', 'authenticated'),
  ('f5000000-0000-0000-0000-000000000002', 'ml-mech2@users.ptcebu.local', 'authenticated', 'authenticated'),
  ('f5000000-0000-0000-0000-000000000003', 'ml-office@users.ptcebu.local', 'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name, field_position) values
  ('f6000000-0000-0000-0000-000000000001', 'field',  'Juan',  'Mechanic', 'mechanic'),
  ('f6000000-0000-0000-0000-000000000002', 'field',  'Pedro', 'Helper',   'helper'),
  ('f6000000-0000-0000-0000-000000000003', 'office', 'Olga',  'Office',   null);

-- 1. A mechanic can get a Mechanic login
select lives_ok($$ insert into public.profiles (id, employee_id, username, role) values ('f5000000-0000-0000-0000-000000000001', 'f6000000-0000-0000-0000-000000000001', 'ml-juan', 'mechanic') $$,
  'a mechanic can have a Mechanic login');

-- 2. But no other role
select throws_ok($$ insert into public.profiles (id, employee_id, username, role) values ('f5000000-0000-0000-0000-000000000002', 'f6000000-0000-0000-0000-000000000002', 'ml-pedro', 'manager') $$,
  '23514', 'A mechanic or helper login can only have the Mechanic role', 'a mechanic cannot be given the Manager role');
select throws_ok($$ insert into public.profiles (id, employee_id, username, role) values ('f5000000-0000-0000-0000-000000000002', 'f6000000-0000-0000-0000-000000000002', 'ml-pedro', 'admin') $$,
  '23514', null, 'a mechanic cannot be given the Admin role');
select throws_ok($$ insert into public.profiles (id, employee_id, username, role) values ('f5000000-0000-0000-0000-000000000002', 'f6000000-0000-0000-0000-000000000002', 'ml-pedro', 'staff') $$,
  '23514', null, 'a mechanic cannot be given the Staff role');
select throws_ok($$ update public.profiles set role = 'service_admin' where employee_id = 'f6000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'a mechanic login cannot be promoted later');

-- 3. An office employee keeps every role
select throws_ok($$ insert into public.profiles (id, employee_id, username, role) values ('f5000000-0000-0000-0000-000000000003', 'f6000000-0000-0000-0000-000000000003', 'ml-olga', 'mechanic') $$,
  '23514', 'The Mechanic role is only for mechanics and helpers', 'an office employee cannot be a Mechanic');
select lives_ok($$ insert into public.profiles (id, employee_id, username, role) values ('f5000000-0000-0000-0000-000000000003', 'f6000000-0000-0000-0000-000000000003', 'ml-olga', 'manager') $$,
  'an office employee can still be a Manager');

-- 4. A login still needs an employee
select throws_ok($$ insert into public.profiles (id, employee_id, username, role) values ('f5000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-000000000000', 'ml-ghost', 'staff') $$,
  null, null, 'a login for a missing employee is refused');

-- 5. A mechanic with a login still can be given a task
select lives_ok($$ insert into public.schedule_tasks (task_date, employee_id, title) values (current_date, 'f6000000-0000-0000-0000-000000000001', 'For a mechanic with a login') $$,
  'a mechanic with a login can be given a task');

select * from finish();
