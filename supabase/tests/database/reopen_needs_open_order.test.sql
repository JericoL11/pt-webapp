-- pgTAP tests: a task or an expense can be reopened only while its repair order is open.
-- Run on a local database: `npx supabase test db`. Everything is rolled back.

begin;
select * from no_plan();

create schema ro_tests;

create function ro_tests.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

create function ro_tests.as_system() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

grant usage on schema ro_tests to authenticated;
grant execute on all functions in schema ro_tests to authenticated;

insert into auth.users (id, email, aud, role) values
  ('f5000000-0000-0000-0000-000000000001', 'ro-manager@users.ptcebu.local', 'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name, field_position) values
  ('f6000000-0000-0000-0000-000000000001', 'office', 'Mia', 'Manager', null),
  ('f6000000-0000-0000-0000-000000000002', 'office', 'Olga', 'Office', null);
insert into public.profiles (id, employee_id, username, role) values
  ('f5000000-0000-0000-0000-000000000001', 'f6000000-0000-0000-0000-000000000001', 'ro-manager', 'manager');
insert into public.customers (id, name) values ('fa000000-0000-0000-0000-000000000001', 'Reopen rule customer');
insert into public.repair_orders (id, ro_no, customer_id, labor_charge, mobilization, miscellaneous) values
  ('fb000000-0000-0000-0000-000000000001', 'T-0001', 'fa000000-0000-0000-0000-000000000001', 0, 0, 0),   -- stays open
  ('fb000000-0000-0000-0000-000000000002', 'T-0002', 'fa000000-0000-0000-0000-000000000001', 0, 0, 0),   -- will be completed
  ('fb000000-0000-0000-0000-000000000003', 'T-0003', 'fa000000-0000-0000-0000-000000000001', 0, 0, 0);   -- will be cancelled
insert into public.schedule_tasks (id, task_date, employee_id, repair_order_id, title) values
  ('fc000000-0000-0000-0000-000000000001', current_date, 'f6000000-0000-0000-0000-000000000002', 'fb000000-0000-0000-0000-000000000001', 'Open order task'),
  ('fc000000-0000-0000-0000-000000000002', current_date, 'f6000000-0000-0000-0000-000000000002', 'fb000000-0000-0000-0000-000000000002', 'Task of the order to complete'),
  ('fc000000-0000-0000-0000-000000000004', current_date, 'f6000000-0000-0000-0000-000000000002', null, 'Simple schedule');
insert into public.expenses (id, category, amount, repair_order_id) values
  ('fd000000-0000-0000-0000-000000000001', 'parts', 100, 'fb000000-0000-0000-0000-000000000001'),
  ('fd000000-0000-0000-0000-000000000002', 'parts', 100, 'fb000000-0000-0000-0000-000000000002'),
  ('fd000000-0000-0000-0000-000000000003', 'parts', 100, 'fb000000-0000-0000-0000-000000000003'),
  ('fd000000-0000-0000-0000-000000000004', 'parts', 100, null);

select ro_tests.act_as('f5000000-0000-0000-0000-000000000001');

-- Settle every task and expense, then finish two of the orders. The cancelled order's task is added pending and gets cancelled with it.
select public.transition_status('schedule_task', id, 'completed') from public.schedule_tasks where title in ('Open order task', 'Task of the order to complete', 'Simple schedule');
select public.transition_status('expense', id, 'completed') from public.expenses where id in ('fd000000-0000-0000-0000-000000000001', 'fd000000-0000-0000-0000-000000000002', 'fd000000-0000-0000-0000-000000000004');
select public.transition_status('expense', 'fd000000-0000-0000-0000-000000000003', 'cancelled', 'Not needed');
select ro_tests.as_system();
insert into public.schedule_tasks (id, task_date, employee_id, repair_order_id, title) values
  ('fc000000-0000-0000-0000-000000000003', current_date, 'f6000000-0000-0000-0000-000000000002', 'fb000000-0000-0000-0000-000000000003', 'Task of the order to cancel');
select ro_tests.act_as('f5000000-0000-0000-0000-000000000001');
select public.transition_status('repair_order', 'fb000000-0000-0000-0000-000000000002', 'completed');
select public.transition_status('repair_order', 'fb000000-0000-0000-0000-000000000003', 'cancelled', 'Customer left');

-- 1. Open order: its task and expense can be reopened
select lives_ok($$ select public.transition_status('schedule_task', 'fc000000-0000-0000-0000-000000000001', 'pending') $$, 'a task of an open order can be reopened');
select lives_ok($$ select public.transition_status('expense', 'fd000000-0000-0000-0000-000000000001', 'pending') $$, 'an expense of an open order can be reopened');

-- 2. Completed order: nothing under it can be reopened
select throws_ok($$ select public.transition_status('schedule_task', 'fc000000-0000-0000-0000-000000000002', 'pending') $$,
  '23514', 'A task or expense of a completed or cancelled repair order cannot be reopened', 'a task of a completed order cannot be reopened');
select throws_ok($$ select public.transition_status('expense', 'fd000000-0000-0000-0000-000000000002', 'pending') $$,
  '23514', 'A task or expense of a completed or cancelled repair order cannot be reopened', 'an expense of a completed order cannot be reopened');

-- 3. Cancelled order: same (its pending task was cancelled with it)
select throws_ok($$ select public.transition_status('schedule_task', 'fc000000-0000-0000-0000-000000000003', 'pending') $$,
  '23514', 'A task or expense of a completed or cancelled repair order cannot be reopened', 'a task of a cancelled order cannot be reopened');
select throws_ok($$ select public.transition_status('expense', 'fd000000-0000-0000-0000-000000000003', 'pending') $$,
  '23514', 'A task or expense of a completed or cancelled repair order cannot be reopened', 'an expense of a cancelled order cannot be reopened');

-- 4. Without a repair order nothing changes
select lives_ok($$ select public.transition_status('schedule_task', 'fc000000-0000-0000-0000-000000000004', 'pending') $$, 'a simple schedule can be reopened');
select lives_ok($$ select public.transition_status('expense', 'fd000000-0000-0000-0000-000000000004', 'pending') $$, 'an overhead expense can be reopened');

-- A completed or cancelled order takes no more expenses
select throws_ok($$ insert into public.expenses (category, amount, repair_order_id) values ('parts', 50, 'fb000000-0000-0000-0000-000000000002') $$,
  '23514', 'A completed or cancelled repair order takes no more expenses', 'no expense is added to a completed order');
select throws_ok($$ insert into public.expenses (category, amount, repair_order_id) values ('parts', 50, 'fb000000-0000-0000-0000-000000000003') $$,
  '23514', 'A completed or cancelled repair order takes no more expenses', 'no expense is added to a cancelled order');
select lives_ok($$ insert into public.expenses (id, category, amount, repair_order_id) values ('fd000000-0000-0000-0000-000000000005', 'parts', 50, 'fb000000-0000-0000-0000-000000000001') $$,
  'an expense is added to an open order');
select throws_ok($$ update public.expenses set repair_order_id = 'fb000000-0000-0000-0000-000000000002' where id = 'fd000000-0000-0000-0000-000000000005' $$,
  '23514', 'A completed or cancelled repair order takes no more expenses', 'an expense cannot be moved onto a completed order');

select * from finish();
rollback;
