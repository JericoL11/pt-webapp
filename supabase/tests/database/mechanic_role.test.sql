-- pgTAP tests: a mechanic login sees and does only their own tasks.
-- Run on a local database: `npx supabase test db`. Everything is rolled back.

begin;
select * from no_plan();

create schema mr_tests;

create function mr_tests.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

create function mr_tests.as_system() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

grant usage on schema mr_tests to authenticated;
grant execute on all functions in schema mr_tests to authenticated;

insert into auth.users (id, email, aud, role) values
  ('f5000000-0000-0000-0000-000000000001', 'mr-mech@users.ptcebu.local',  'authenticated', 'authenticated'),
  ('f5000000-0000-0000-0000-000000000002', 'mr-staff@users.ptcebu.local', 'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name, field_position) values
  ('f6000000-0000-0000-0000-000000000001', 'field',  'Juan',  'Mechanic', 'mechanic'),
  ('f6000000-0000-0000-0000-000000000002', 'field',  'Pedro', 'Helper',   'helper'),
  ('f6000000-0000-0000-0000-000000000003', 'office', 'Olga',  'Office',   null);
insert into public.profiles (id, employee_id, username, role) values
  ('f5000000-0000-0000-0000-000000000001', 'f6000000-0000-0000-0000-000000000001', 'mr-juan', 'mechanic'),
  ('f5000000-0000-0000-0000-000000000002', 'f6000000-0000-0000-0000-000000000003', 'mr-olga', 'staff');
insert into public.customers (id, name) values ('fa000000-0000-0000-0000-000000000001', 'Mechanic role customer');
insert into public.repair_orders (id, ro_no, customer_id, labor_charge, mobilization, miscellaneous) values
  ('fb000000-0000-0000-0000-000000000001', 'T-0001', 'fa000000-0000-0000-0000-000000000001', 0, 0, 0),  -- Juan has a task on it
  ('fb000000-0000-0000-0000-000000000002', 'T-0002', 'fa000000-0000-0000-0000-000000000001', 0, 0, 0);  -- Juan has no task on it
insert into public.schedule_tasks (id, task_date, employee_id, repair_order_id, title) values
  ('fc000000-0000-0000-0000-000000000001', current_date, 'f6000000-0000-0000-0000-000000000001', 'fb000000-0000-0000-0000-000000000001', 'Juan''s task'),
  ('fc000000-0000-0000-0000-000000000002', current_date, 'f6000000-0000-0000-0000-000000000002', 'fb000000-0000-0000-0000-000000000001', 'Pedro''s task');

-- 1. What a mechanic can read ---------------------------------------------------------------
select mr_tests.act_as('f5000000-0000-0000-0000-000000000001');
select is((select count(*) from public.employees)::int, 1, 'a mechanic reads only their own employee record');
select is((select count(*) from public.schedule_tasks)::int, 1, 'a mechanic reads only their own task');
select is((select count(*) from public.repair_orders)::int, 0, 'a mechanic cannot read repair orders');
select is((select count(*) from public.customers)::int, 0, 'a mechanic cannot read customers');
select is((select count(*) from public.vehicles)::int, 0, 'a mechanic cannot read vehicles');
select is((select count(*) from public.payments)::int, 0, 'a mechanic cannot read payments');
select is((select count(*) from public.expenses)::int, 0, 'a mechanic cannot read expenses');
select is(
  (select array_agg(id) from public.task_order_refs(array['fb000000-0000-0000-0000-000000000001', 'fb000000-0000-0000-0000-000000000002']::uuid[])),
  array['fb000000-0000-0000-0000-000000000001']::uuid[],
  'task_order_refs gives a mechanic only the order behind their own task');

-- 2. What a mechanic cannot write -----------------------------------------------------------
select throws_ok($$ insert into public.customers (name) values ('Not allowed') $$,
  '42501', null, 'a mechanic cannot add a customer');
select throws_ok($$ insert into public.repair_orders (customer_id) values ('fa000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'a mechanic cannot add a repair order');
select throws_ok($$ insert into public.expenses (expense_date, category, amount) values (current_date, 'parts', 100) $$,
  '42501', null, 'a mechanic cannot add an expense');
select throws_ok($$ select public.transition_status('repair_order', 'fb000000-0000-0000-0000-000000000001', 'completed') $$,
  '42501', 'Your role cannot make this change', 'a mechanic cannot complete a repair order');
select throws_ok($$ select public.set_repair_order_mechanics('fb000000-0000-0000-0000-000000000001', array['f6000000-0000-0000-0000-000000000001']::uuid[]) $$,
  '42501', null, 'a mechanic cannot change the mechanics of an order');
select throws_ok($$ select public.transition_status('schedule_task', 'fc000000-0000-0000-0000-000000000002', 'completed', 'Not mine') $$,
  null, null, 'a mechanic cannot complete someone else''s task');
select throws_ok($$ select public.transition_status('schedule_task', 'fc000000-0000-0000-0000-000000000001', 'cancelled', 'No') $$,
  '42501', 'Your role cannot make this change', 'a mechanic cannot cancel their own task');

-- 3. What a mechanic can do: complete their own task with a note, then correct it ----------
select lives_ok($$ select public.transition_status('schedule_task', 'fc000000-0000-0000-0000-000000000001', 'completed', 'Changed the oil') $$,
  'a mechanic completes their own task');
select lives_ok($$ select public.update_task_service_note('fc000000-0000-0000-0000-000000000001', 'Changed the oil and the filter') $$,
  'a mechanic corrects their own service note');
select is((select count(*) from public.audit_logs where record_id = 'fc000000-0000-0000-0000-000000000001')::int > 0, true,
  'a mechanic reads the History of their own task');
select is((select count(*) from public.audit_logs where record_id = 'fb000000-0000-0000-0000-000000000001')::int, 0,
  'a mechanic cannot read the History of a repair order');

-- 4. Office Staff keep what they had ---------------------------------------------------------
select mr_tests.act_as('f5000000-0000-0000-0000-000000000002');
select is((select count(*) from public.repair_orders where id in ('fb000000-0000-0000-0000-000000000001', 'fb000000-0000-0000-0000-000000000002'))::int, 2,
  'office Staff still read every repair order');
select is((select count(*) from public.task_order_refs(array['fb000000-0000-0000-0000-000000000001', 'fb000000-0000-0000-0000-000000000002']::uuid[]))::int, 2,
  'task_order_refs gives office Staff every order');
select lives_ok($$ insert into public.customers (name) values ('Staff can add') $$, 'office Staff still add customers');

select mr_tests.as_system();
select * from finish();
rollback;
