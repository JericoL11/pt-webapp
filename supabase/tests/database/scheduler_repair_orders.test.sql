-- pgTAP tests: scheduled tasks and repair orders (a pending task blocks completing the order; cancelling or deleting the order
-- cancels its pending tasks). The task rules themselves are in security_and_workflow.test.sql.
-- Run on a local database: `npx supabase test db`. Everything is rolled back.

begin;
select * from no_plan();

create schema st_tests;

create function st_tests.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

create function st_tests.as_system() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

grant usage on schema st_tests to authenticated;
grant execute on all functions in schema st_tests to authenticated;

insert into auth.users (id, email, aud, role) values
  ('d5000000-0000-0000-0000-000000000001', 'st-staff@users.ptcebu.local',   'authenticated', 'authenticated'),
  ('d5000000-0000-0000-0000-000000000002', 'st-manager@users.ptcebu.local', 'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name, field_position) values
  ('d6000000-0000-0000-0000-000000000001', 'office', 'Stan', 'Staff', null),
  ('d6000000-0000-0000-0000-000000000002', 'office', 'Mia',  'Manager', null),
  ('d6000000-0000-0000-0000-000000000003', 'field',  'Juan', 'Mechanic', 'mechanic');
insert into public.profiles (id, employee_id, username, role) values
  ('d5000000-0000-0000-0000-000000000001', 'd6000000-0000-0000-0000-000000000001', 'st-staff',   'staff'),
  ('d5000000-0000-0000-0000-000000000002', 'd6000000-0000-0000-0000-000000000002', 'st-manager', 'manager');

insert into public.customers (id, name) values ('da000000-0000-0000-0000-000000000001', 'Task rule customer');
insert into public.repair_orders (id, ro_no, customer_id, labor_charge, mobilization, miscellaneous) values
  ('db000000-0000-0000-0000-000000000001', 'T-0001', 'da000000-0000-0000-0000-000000000001', 0, 0, 0),
  ('db000000-0000-0000-0000-000000000002', 'T-0002', 'da000000-0000-0000-0000-000000000001', 0, 0, 0),
  ('db000000-0000-0000-0000-000000000003', 'T-0003', 'da000000-0000-0000-0000-000000000001', 0, 0, 0);
insert into public.schedule_tasks (id, task_date, employee_id, repair_order_id, title) values
  ('dc000000-0000-0000-0000-000000000001', current_date, 'd6000000-0000-0000-0000-000000000003', 'db000000-0000-0000-0000-000000000001', 'Pending task, order 1'),
  ('dc000000-0000-0000-0000-000000000002', current_date, 'd6000000-0000-0000-0000-000000000003', 'db000000-0000-0000-0000-000000000002', 'Pending task, order 2'),
  ('dc000000-0000-0000-0000-000000000003', current_date, 'd6000000-0000-0000-0000-000000000003', 'db000000-0000-0000-0000-000000000002', 'Task to complete, order 2'),
  ('dc000000-0000-0000-0000-000000000004', current_date, 'd6000000-0000-0000-0000-000000000003', 'db000000-0000-0000-0000-000000000003', 'Pending task, order 3');

-- 1. A pending task blocks completing the order, for Staff (who cannot see that task) and for a Manager
select st_tests.act_as('d5000000-0000-0000-0000-000000000001');
select is((select count(*) from public.schedule_tasks where id = 'dc000000-0000-0000-0000-000000000001'), 0::bigint, 'Stan cannot see a task of another employee');
select throws_ok($$ select public.transition_status('repair_order', 'db000000-0000-0000-0000-000000000001', 'completed') $$,
  '23514', 'A repair order cannot be completed while it has pending tasks. Complete or cancel them first.',
  'an order with a pending task cannot be completed, even by someone who cannot see that task');
select st_tests.as_system();
select st_tests.act_as('d5000000-0000-0000-0000-000000000002');
select throws_ok($$ select public.transition_status('repair_order', 'db000000-0000-0000-0000-000000000001', 'completed') $$,
  '23514', null, 'and not by a Manager either');

-- 2. Completed or cancelled tasks are settled
select lives_ok($$ select public.transition_status('schedule_task', 'dc000000-0000-0000-0000-000000000003', 'completed', 'Done') $$, 'the Manager completes one task of order 2');
select throws_ok($$ select public.transition_status('repair_order', 'db000000-0000-0000-0000-000000000002', 'completed') $$, '23514', null, 'one task done, one still pending: order 2 is blocked');
select lives_ok($$ select public.transition_status('schedule_task', 'dc000000-0000-0000-0000-000000000002', 'cancelled', 'No longer needed') $$, 'the Manager cancels the other task');
select lives_ok($$ select public.transition_status('repair_order', 'db000000-0000-0000-0000-000000000002', 'completed') $$, 'every task settled: order 2 can be completed');

-- 3. A completed order cannot be reopened, so its tasks stay as they are
select throws_ok($$ select public.transition_status('repair_order', 'db000000-0000-0000-0000-000000000002', 'pending') $$, '23514', null, 'order 2 cannot be reopened');
select is((select status::text from public.schedule_tasks where id = 'dc000000-0000-0000-0000-000000000003'), 'completed', 'its completed task stays completed');
select is((select status::text from public.schedule_tasks where id = 'dc000000-0000-0000-0000-000000000002'), 'cancelled', 'and its cancelled task stays cancelled');

-- 4. Cancelling an order cancels its pending tasks, and leaves the settled ones alone
select lives_ok($$ select public.transition_status('repair_order', 'db000000-0000-0000-0000-000000000001', 'cancelled', 'Customer called off') $$, 'the Manager cancels order 1');
select is((select status::text from public.schedule_tasks where id = 'dc000000-0000-0000-0000-000000000001'), 'cancelled', 'its pending task was cancelled with it');
select st_tests.as_system();
select is((select remarks from public.audit_logs where table_name = 'schedule_tasks' and record_id = 'dc000000-0000-0000-0000-000000000001' and action = 'status_change' order by id desc limit 1),
  (select 'Repair order ' || ro_no || ' was cancelled' from public.repair_orders where id = 'db000000-0000-0000-0000-000000000001'), 'the task History says why');
select is((select remarks from public.audit_logs where table_name = 'repair_orders' and record_id = 'db000000-0000-0000-0000-000000000001' and action = 'status_change' order by id desc limit 1),
  'Customer called off', 'the order History keeps the person''s own reason');

-- 5. Deleting a pending order cancels its pending tasks too
select st_tests.act_as('d5000000-0000-0000-0000-000000000002');
select lives_ok($$ update public.repair_orders set deleted_at = now() where id = 'db000000-0000-0000-0000-000000000003' $$, 'the Manager deletes order 3');
select st_tests.as_system();
select is((select status::text from public.schedule_tasks where id = 'dc000000-0000-0000-0000-000000000004'), 'cancelled', 'its pending task was cancelled');

select * from finish();
rollback;
