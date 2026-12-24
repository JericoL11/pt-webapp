-- pgTAP tests: the per-mechanic report (v_mechanic_jobs) counts completed tasks of mechanics and helpers on completed orders.
-- Run on a local database: `npx supabase test db`. Everything is rolled back.

begin;
select * from no_plan();

create schema mj_tests;

create function mj_tests.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

create function mj_tests.as_system() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

grant usage on schema mj_tests to authenticated;
grant execute on all functions in schema mj_tests to authenticated;

insert into auth.users (id, email, aud, role) values
  ('e5000000-0000-0000-0000-000000000001', 'mj-manager@users.ptcebu.local', 'authenticated', 'authenticated'),
  ('e5000000-0000-0000-0000-000000000002', 'mj-staff@users.ptcebu.local', 'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name, field_position) values
  ('e6000000-0000-0000-0000-000000000001', 'office', 'Mia', 'Manager', null),
  ('e6000000-0000-0000-0000-000000000002', 'office', 'Sam', 'Staff', null),
  ('e6000000-0000-0000-0000-000000000003', 'field', 'Mel', 'Mechanic', 'mechanic'),
  ('e6000000-0000-0000-0000-000000000004', 'field', 'Hal', 'Helper', 'helper');
insert into public.profiles (id, employee_id, username, role) values
  ('e5000000-0000-0000-0000-000000000001', 'e6000000-0000-0000-0000-000000000001', 'mj-manager', 'manager'),
  ('e5000000-0000-0000-0000-000000000002', 'e6000000-0000-0000-0000-000000000002', 'mj-staff', 'staff');
insert into public.customers (id, name) values ('ea000000-0000-0000-0000-000000000001', 'Mechanic report customer');
insert into public.repair_orders (id, ro_no, customer_id, labor_charge, mobilization, miscellaneous) values
  ('eb000000-0000-0000-0000-000000000001', 'T-0001', 'ea000000-0000-0000-0000-000000000001', 1000, 0, 0),  -- mechanic + helper, completed
  ('eb000000-0000-0000-0000-000000000002', 'T-0002', 'ea000000-0000-0000-0000-000000000001', 600, 0, 0),   -- mechanic only, completed
  ('eb000000-0000-0000-0000-000000000003', 'T-0003', 'ea000000-0000-0000-0000-000000000001', 800, 0, 0);   -- stays pending
insert into public.payments (repair_order_id, amount) values
  ('eb000000-0000-0000-0000-000000000001', 1000),
  ('eb000000-0000-0000-0000-000000000002', 600);
insert into public.schedule_tasks (id, task_date, employee_id, repair_order_id, title) values
  ('ec000000-0000-0000-0000-000000000001', current_date, 'e6000000-0000-0000-0000-000000000003', 'eb000000-0000-0000-0000-000000000001', 'Mechanic task 1'),
  ('ec000000-0000-0000-0000-000000000002', current_date, 'e6000000-0000-0000-0000-000000000003', 'eb000000-0000-0000-0000-000000000001', 'Mechanic task 2'),
  ('ec000000-0000-0000-0000-000000000003', current_date, 'e6000000-0000-0000-0000-000000000004', 'eb000000-0000-0000-0000-000000000001', 'Helper task'),
  ('ec000000-0000-0000-0000-000000000004', current_date, 'e6000000-0000-0000-0000-000000000003', 'eb000000-0000-0000-0000-000000000002', 'Second order task'),
  ('ec000000-0000-0000-0000-000000000005', current_date, 'e6000000-0000-0000-0000-000000000003', 'eb000000-0000-0000-0000-000000000003', 'Pending order task'),
  ('ec000000-0000-0000-0000-000000000006', current_date, 'e6000000-0000-0000-0000-000000000003', null, 'Simple schedule');
-- The old table is no longer what the report reads: this row must change nothing.
insert into public.repair_order_mechanics (repair_order_id, employee_id) values
  ('eb000000-0000-0000-0000-000000000003', 'e6000000-0000-0000-0000-000000000004');

select mj_tests.act_as('e5000000-0000-0000-0000-000000000001');
select public.transition_status('schedule_task', id, 'completed', 'Done') from public.schedule_tasks
  where id <> 'ec000000-0000-0000-0000-000000000005';
select public.transition_status('repair_order', 'eb000000-0000-0000-0000-000000000001', 'completed');
select public.transition_status('repair_order', 'eb000000-0000-0000-0000-000000000002', 'completed');

-- 1. Counts come from completed tasks on completed orders ---------------------------------
select is((select jobs from public.v_mechanic_jobs where employee_id = 'e6000000-0000-0000-0000-000000000003'), 2::bigint,
  'the mechanic did two completed orders (the pending order and the simple schedule do not count)');
select is((select tasks from public.v_mechanic_jobs where employee_id = 'e6000000-0000-0000-0000-000000000003'), 3::numeric,
  'with three completed tasks on them');
select is((select revenue from public.v_mechanic_jobs where employee_id = 'e6000000-0000-0000-0000-000000000003'), 1100.00::numeric,
  'half of the first order (500) plus the whole second order (600)');
select is((select jobs from public.v_mechanic_jobs where employee_id = 'e6000000-0000-0000-0000-000000000004'), 1::bigint,
  'the helper did one completed order');
select is((select revenue from public.v_mechanic_jobs where employee_id = 'e6000000-0000-0000-0000-000000000004'), 500.00::numeric,
  'and shares its quotation equally');
select is((select count(*) from public.v_mechanic_jobs where employee_id = 'e6000000-0000-0000-0000-000000000002'), 0::bigint,
  'office staff never appear in the mechanic report');

-- 2. A cancelled task does not count ------------------------------------------------------
select mj_tests.as_system();
insert into public.schedule_tasks (id, task_date, employee_id, repair_order_id, title, status) values
  ('ec000000-0000-0000-0000-000000000007', current_date, 'e6000000-0000-0000-0000-000000000004', 'eb000000-0000-0000-0000-000000000002', 'Cancelled helper task', 'cancelled');
select mj_tests.act_as('e5000000-0000-0000-0000-000000000001');
select is((select jobs from public.v_mechanic_jobs where employee_id = 'e6000000-0000-0000-0000-000000000004'), 1::bigint,
  'a cancelled task does not add a job for the helper');
select is((select revenue from public.v_mechanic_jobs where employee_id = 'e6000000-0000-0000-0000-000000000003'), 1100.00::numeric,
  'and does not change how the quotation is shared');

-- 3. Who may read it ----------------------------------------------------------------------
select mj_tests.as_system();
select mj_tests.act_as('e5000000-0000-0000-0000-000000000002');
select is((select count(*) from public.v_mechanic_jobs), 0::bigint, 'staff get no rows from the mechanic report');
select mj_tests.as_system();
select throws_ok($$ set local role anon; select count(*) from public.v_mechanic_jobs $$, '42501', null, 'anon cannot read the mechanic report');

select * from finish();
rollback;
