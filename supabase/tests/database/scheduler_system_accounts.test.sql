-- pgTAP tests: account type (user or system). A system account is never given a task, and a field employee is always a user.
-- Run on a local database: `npx supabase test db`. Everything is rolled back.

begin;
select * from no_plan();

create schema sa_tests;

create function sa_tests.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

create function sa_tests.as_system() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

grant usage on schema sa_tests to authenticated;
grant execute on all functions in schema sa_tests to authenticated;

insert into auth.users (id, email, aud, role) values
  ('e5000000-0000-0000-0000-000000000001', 'sa-manager@users.ptcebu.local', 'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name, field_position) values
  ('e6000000-0000-0000-0000-000000000001', 'office', 'Mia',   'Manager', null),
  ('e6000000-0000-0000-0000-000000000002', 'office', 'Sys',   'Account', null),
  ('e6000000-0000-0000-0000-000000000003', 'field',  'Juan',  'Mechanic', 'mechanic'),
  ('e6000000-0000-0000-0000-000000000004', 'office', 'Pat',   'Person', null);
insert into public.profiles (id, employee_id, username, role) values
  ('e5000000-0000-0000-0000-000000000001', 'e6000000-0000-0000-0000-000000000001', 'sa-manager', 'manager');

-- 1. Everyone is a user by default
select is((select account_type::text from public.employees where id = 'e6000000-0000-0000-0000-000000000002'), 'user', 'a new employee is a user by default');

-- 2. Field staff cannot be a system account
select throws_ok($$ update public.employees set account_type = 'system' where id = 'e6000000-0000-0000-0000-000000000003' $$,
  '23514', null, 'a mechanic cannot be a system account');

-- 3. An office employee can be switched to a system account, and then cannot be given a task
update public.employees set account_type = 'system' where id = 'e6000000-0000-0000-0000-000000000002';
select is((select account_type::text from public.employees where id = 'e6000000-0000-0000-0000-000000000002'), 'system', 'an office employee becomes a system account');
select sa_tests.act_as('e5000000-0000-0000-0000-000000000001');
select throws_ok($$ insert into public.schedule_tasks (task_date, employee_id, title) values (current_date, 'e6000000-0000-0000-0000-000000000002', 'Not for a system account') $$,
  '23514', 'A system account cannot be given a task. Choose a real employee.', 'a task cannot be added for a system account');
select lives_ok($$ insert into public.schedule_tasks (id, task_date, employee_id, title) values ('ec000000-0000-0000-0000-000000000001', current_date, 'e6000000-0000-0000-0000-000000000004', 'For a real person') $$,
  'a task can be added for a real employee');
select throws_ok($$ update public.schedule_tasks set employee_id = 'e6000000-0000-0000-0000-000000000002' where id = 'ec000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'a task cannot be reassigned to a system account');
select lives_ok($$ update public.schedule_tasks set title = 'Renamed' where id = 'ec000000-0000-0000-0000-000000000001' $$, 'other edits of a task still work');

-- 4. Switching someone with a pending task to a system account is refused until it is settled
select sa_tests.as_system();
select throws_ok($$ update public.employees set account_type = 'system' where id = 'e6000000-0000-0000-0000-000000000004' $$,
  '23514', 'This employee has pending tasks. Complete, cancel or reassign them first.', 'an employee with a pending task cannot become a system account');
select sa_tests.act_as('e5000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.transition_status('schedule_task', 'ec000000-0000-0000-0000-000000000001', 'completed', 'Done') $$, 'the task is completed');
select sa_tests.as_system();
select lives_ok($$ update public.employees set account_type = 'system' where id = 'e6000000-0000-0000-0000-000000000004' $$, 'once settled, the switch is allowed');

-- 5. Switching back to a user makes them assignable again
update public.employees set account_type = 'user' where id = 'e6000000-0000-0000-0000-000000000002';
select sa_tests.act_as('e5000000-0000-0000-0000-000000000001');
select lives_ok($$ insert into public.schedule_tasks (task_date, employee_id, title) values (current_date, 'e6000000-0000-0000-0000-000000000002', 'Back to a user') $$,
  'a user can be given a task again');

select * from finish();
rollback;
