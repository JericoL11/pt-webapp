-- pgTAP tests for the Step 1 schema. Run with:  npx supabase test db
-- They log in as each role and assert what that role can and cannot do. Everything runs
-- inside one transaction that is rolled back, so no data is left behind.

begin;
select * from no_plan();

-- ---------------------------------------------------------------------------
-- Test helpers (rolled back with the rest)
-- Run on a local database: `npx supabase db reset` then `npx supabase test db`. Existing rows are
-- tolerated where it matters (employees, profiles), but the report checks assume no other
-- completed repair orders exist in the current month.
-- ---------------------------------------------------------------------------
create schema tests;
grant usage on schema tests to anon, authenticated;

create function tests.id(p text) returns uuid language sql immutable as $$
  select (case p
    when 'admin'    then '11111111-1111-1111-1111-111111111111'
    when 'manager'  then '22222222-2222-2222-2222-222222222222'
    when 'sa'       then '33333333-3333-3333-3333-333333333333'
    when 'staff'    then '44444444-4444-4444-4444-444444444444'
    when 'e_admin'   then 'aaaaaaaa-0000-0000-0000-000000000001'
    when 'e_manager' then 'aaaaaaaa-0000-0000-0000-000000000002'
    when 'e_sa'      then 'aaaaaaaa-0000-0000-0000-000000000003'
    when 'e_staff'   then 'aaaaaaaa-0000-0000-0000-000000000004'
    when 'mech1'    then 'bbbbbbbb-0000-0000-0000-000000000001'
    when 'mech2'    then 'bbbbbbbb-0000-0000-0000-000000000002'
    when 'cust1'    then 'cccccccc-0000-0000-0000-000000000001'
    when 'veh1'     then 'dddddddd-0000-0000-0000-000000000001'
    when 'ro1'      then 'eeeeeeee-0000-0000-0000-000000000001'
  end)::uuid
$$;

-- Become one of the four logins (admin, manager, sa, staff), exactly as the API would.
create function tests.act_as(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', tests.id(p)::text, true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', tests.id(p), 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

create function tests.act_as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'set local role anon';
end $$;

create function tests.as_system() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

-- Run a statement under the current role and return how many rows it touched.
create function tests.rows_affected(p_sql text) returns bigint language plpgsql as $$
declare n bigint;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end $$;

grant execute on all functions in schema tests to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Fixtures, created as the system (no signed-in user)
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, aud, role) values
  (tests.id('admin'),   'admin@test.local',   'authenticated', 'authenticated'),
  (tests.id('manager'), 'manager@test.local', 'authenticated', 'authenticated'),
  (tests.id('sa'),      'sa@test.local',      'authenticated', 'authenticated'),
  (tests.id('staff'),   'staff@test.local',   'authenticated', 'authenticated');

insert into public.employees (id, employee_type, first_name, last_name, job_title) values
  (tests.id('e_admin'),   'office', 'Ada',  'Admin',   'Office administrator'),
  (tests.id('e_manager'), 'office', 'Max',  'Manager', 'Operations manager'),
  (tests.id('e_sa'),      'office', 'Sam',  'Service', 'Workshop head'),
  (tests.id('e_staff'),   'office', 'Stan', 'Staff',   'Office staff');
insert into public.employees (id, employee_type, field_position, first_name, last_name) values
  (tests.id('mech1'), 'field', 'mechanic', 'Mel', 'Mechanic'),
  (tests.id('mech2'), 'field', 'helper',   'Hal', 'Helper');

insert into public.profiles (id, employee_id, username, role) values
  (tests.id('admin'),   tests.id('e_admin'),   'ada',  'admin'),
  (tests.id('manager'), tests.id('e_manager'), 'max',  'manager'),
  (tests.id('sa'),      tests.id('e_sa'),      'sam',  'service_admin'),
  (tests.id('staff'),   tests.id('e_staff'),   'stan', 'staff');

insert into public.customers (id, name) values (tests.id('cust1'), 'Test Customer');
insert into public.vehicles (id, customer_id, plate_no) values (tests.id('veh1'), tests.id('cust1'), 'ABC 123');
insert into public.repair_orders (id, ro_no, customer_id, vehicle_id, labor_charge, mobilization, miscellaneous)
  values (tests.id('ro1'), 'RO-1', tests.id('cust1'), tests.id('veh1'), 800, 100, 100);

-- ===========================================================================
-- 1. Structure: RLS everywhere, no delete grant, nothing for anon
-- ===========================================================================
select is(
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  0::bigint, 'every public table has row level security on');

select is(
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'v')
     and has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')),
  0::bigint, 'anon has no privileges on any public table or view');

select is(
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r'
     and has_table_privilege('authenticated', c.oid, 'DELETE,TRUNCATE')),
  0::bigint, 'authenticated has no DELETE or TRUNCATE on any public table');

select is(
  has_table_privilege('authenticated', 'public.audit_logs', 'INSERT,UPDATE,DELETE,TRUNCATE'),
  false, 'authenticated can only SELECT audit_logs');

select is(
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef
     and has_function_privilege('anon', p.oid, 'EXECUTE')),
  0::bigint, 'anon cannot execute any security definer function');

select matches(
  (select employee_no from public.employees where id = tests.id('e_admin')), '^EMP-[0-9]{4}$',
  'office employees get EMP- numbers');
select matches(
  (select employee_no from public.employees where id = tests.id('mech1')), '^MEC-[0-9]{4}$',
  'field employees get MEC- numbers');

-- ===========================================================================
-- 2. Anonymous visitors get nothing
-- ===========================================================================
select tests.act_as_anon();
select throws_ok($$ select * from public.customers $$, '42501', null, 'anon cannot read customers');
select throws_ok($$ select * from public.audit_logs $$, '42501', null, 'anon cannot read audit_logs');
select throws_ok($$ select * from public.v_monthly_pnl $$, '42501', null, 'anon cannot read report views');
select throws_ok($$ select public.transition_status('repair_order', tests.id('ro1'), 'completed') $$,
  '42501', null, 'anon cannot call transition_status');
select tests.as_system();

-- ===========================================================================
-- 3. Employees
-- ===========================================================================
select tests.act_as('staff');
select ok((select count(*) from public.employees) >= 6, 'staff can read the employee list');
select throws_ok($$ insert into public.employees (employee_type, first_name, last_name) values ('office', 'X', 'Y') $$,
  '42501', null, 'staff cannot add an office employee');
select throws_ok($$ insert into public.employees (employee_type, field_position, first_name, last_name) values ('field', 'mechanic', 'X', 'Y') $$,
  '42501', null, 'staff cannot add a mechanic');
select tests.as_system();

select tests.act_as('manager');
select throws_ok($$ insert into public.employees (employee_type, field_position, first_name, last_name) values ('field', 'mechanic', 'X', 'Y') $$,
  '42501', null, 'manager cannot add a mechanic');
select is(tests.rows_affected($$ update public.employees set phone = '1' where id = tests.id('mech1') $$),
  0::bigint, 'manager cannot edit a mechanic');
select tests.as_system();

select tests.act_as('sa');
select lives_ok($$ insert into public.employees (id, employee_type, field_position, first_name, last_name, daily_rate)
  values ('bbbbbbbb-0000-0000-0000-000000000003', 'field', 'senior_mechanic', 'Sen', 'Mechanic', null) $$,
  'service admin can add a mechanic, daily_rate is optional');
select throws_ok($$ insert into public.employees (employee_type, first_name, last_name) values ('office', 'X', 'Y') $$,
  '42501', null, 'service admin cannot add an office employee');
select is(tests.rows_affected($$ update public.employees set phone = '1' where id = tests.id('e_staff') $$),
  0::bigint, 'service admin cannot edit an office employee');
select is(tests.rows_affected($$ update public.employees set daily_rate = 900 where id = tests.id('mech1') $$),
  1::bigint, 'service admin can edit a mechanic');
select throws_ok($$ update public.employees set employee_type = 'office', field_position = null where id = tests.id('mech1') $$,
  '23514', null, 'an employee cannot change from field to office');
select tests.as_system();

select tests.act_as('admin');
select lives_ok($$ insert into public.employees (employee_type, first_name, last_name) values ('office', 'New', 'Hire') $$,
  'admin can add an office employee');
select throws_ok($$ insert into public.employees (employee_type, first_name, last_name) values ('field', 'No', 'Position') $$,
  '23514', null, 'a field employee needs a position');
select throws_ok($$ insert into public.employees (employee_type, field_position, first_name, last_name) values ('office', 'mechanic', 'A', 'B') $$,
  '23514', null, 'an office employee cannot have a field position');
select tests.as_system();

-- ===========================================================================
-- 4. Login profiles
-- ===========================================================================
select tests.act_as('staff');
select is((select count(*) from public.profiles), 1::bigint, 'staff see only their own profile');
select tests.as_system();
select tests.act_as('manager');
select is((select count(*) from public.profiles), 1::bigint, 'manager sees only their own profile');
select throws_ok($$ insert into public.profiles (id, employee_id, username, role) values (tests.id('staff'), tests.id('e_staff'), 'stan2', 'admin') $$,
  '42501', null, 'manager cannot create a login');
select is(tests.rows_affected($$ update public.profiles set role = 'admin' where id = tests.id('manager') $$),
  0::bigint, 'manager cannot promote themselves');
select tests.as_system();
select tests.act_as('staff');
select is(tests.rows_affected($$ update public.profiles set role = 'admin' where id = tests.id('staff') $$),
  0::bigint, 'staff cannot promote themselves');
select tests.as_system();

select tests.act_as('admin');
select ok((select count(*) from public.profiles) >= 4, 'admin sees every profile');
select throws_ok($$ update public.profiles set role = 'staff' where id = tests.id('admin') $$,
  '42501', null, 'admin cannot demote themselves');
select throws_ok($$ update public.profiles set is_active = false where id = tests.id('admin') $$,
  '42501', null, 'admin cannot deactivate themselves');
select lives_ok($$ update public.profiles set role = 'service_admin' where id = tests.id('staff') $$,
  'admin can change another login''s role');
select tests.as_system();
update public.profiles set role = 'staff' where id = tests.id('staff');

select throws_ok($$ insert into public.profiles (id, employee_id, username, role) values (tests.id('staff'), tests.id('mech1'), 'mel', 'manager') $$,
  '23514', null, 'a field employee login can only have the Staff role');
select throws_ok($$ update public.profiles set username = 'renamed' where id = tests.id('staff') $$,
  '23514', null, 'a username cannot be changed');

-- usernames are unique regardless of case
insert into auth.users (id, email, aud, role) values
  ('aaaaaaaa-0000-0000-0000-0000000000f1', 'dup@test.local', 'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name) values
  ('aaaaaaaa-0000-0000-0000-0000000000f2', 'office', 'Dup', 'User');
select throws_ok($$ insert into public.profiles (id, employee_id, username, role)
  values ('aaaaaaaa-0000-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-0000000000f2', 'ADA', 'staff') $$,
  '23505', null, 'a username is unique regardless of case');
select throws_ok($$ insert into public.profiles (id, employee_id, username, role)
  values ('aaaaaaaa-0000-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-0000000000f2', 'has space', 'staff') $$,
  '23514', null, 'a username has no spaces');

-- bootstrap_admin: only the server (secret key) may call it, and only while no Admin exists
select throws_ok($$ select public.bootstrap_admin('aaaaaaaa-0000-0000-0000-0000000000f1', 'boss', 'B', 'Oss') $$,
  '23505', null, 'bootstrap_admin refuses when an Admin already exists');
select ok(not has_function_privilege('authenticated', 'public.bootstrap_admin(uuid, text, text, text)', 'execute'),
  'signed-in users cannot call bootstrap_admin');
select ok(not has_function_privilege('anon', 'public.bootstrap_admin(uuid, text, text, text)', 'execute'),
  'anonymous users cannot call bootstrap_admin');

-- an inactive login has no role at all
update public.profiles set is_active = false where id = tests.id('staff');
select tests.act_as('staff');
select is((select count(*) from public.customers), 0::bigint, 'a deactivated login sees nothing');
select throws_ok($$ insert into public.customers (name) values ('Nope') $$, '42501', null, 'a deactivated login cannot write');
select tests.as_system();
update public.profiles set is_active = true where id = tests.id('staff');

-- ===========================================================================
-- 5. Customers and the VIP flag
-- ===========================================================================
select tests.act_as('staff');
select lives_ok($$ insert into public.customers (id, name) values ('cccccccc-0000-0000-0000-000000000002', 'Staff Customer') $$,
  'staff can create a regular customer');
select throws_ok($$ insert into public.customers (name, is_vip) values ('Sneaky VIP', true) $$,
  '42501', null, 'staff cannot create a VIP customer');
select throws_ok($$ update public.customers set is_vip = true where id = tests.id('cust1') $$,
  '42501', null, 'staff cannot make a customer VIP');
select lives_ok($$ update public.customers set phone = '0917' where id = tests.id('cust1') $$,
  'staff can edit other customer details');
select throws_ok($$ update public.customers set deleted_at = now() where id = tests.id('cust1') $$,
  '42501', null, 'staff cannot delete a customer');
select tests.as_system();

select tests.act_as('manager');
select throws_ok($$ update public.customers set is_vip = true where id = tests.id('cust1') $$,
  '42501', null, 'manager cannot make a customer VIP');
select tests.as_system();

select tests.act_as('sa');
select lives_ok($$ insert into public.customers (id, name, is_vip) values ('cccccccc-0000-0000-0000-000000000003', 'VIP Customer', true) $$,
  'service admin can create a VIP customer');
select is((select vip_updated_by from public.customers where id = 'cccccccc-0000-0000-0000-000000000003'),
  tests.id('sa'), 'VIP stamp records who set it');
select lives_ok($$ update public.customers set is_vip = true where id = tests.id('cust1') $$,
  'service admin can make a customer VIP');
select tests.as_system();

select tests.act_as('staff');
select lives_ok($$ update public.customers set vip_updated_by = null, vip_updated_at = null, name = 'Test Customer' where id = tests.id('cust1') $$,
  'staff can save the customer form again');
select is((select vip_updated_by from public.customers where id = tests.id('cust1')), tests.id('sa'),
  'the VIP stamp cannot be overwritten by a client');
select is((select is_vip from public.customers where id = tests.id('cust1')), true, 'and the flag is unchanged');
select tests.as_system();

select tests.act_as('admin');
select lives_ok($$ update public.customers set is_vip = false where id = tests.id('cust1') $$, 'admin can clear VIP');
select tests.as_system();

-- soft delete: only back office, and only they can still see the row
select tests.act_as('manager');
select lives_ok($$ update public.customers set deleted_at = now() where id = 'cccccccc-0000-0000-0000-000000000002' $$,
  'manager can soft delete a customer');
select is((select count(*) from public.customers where id = 'cccccccc-0000-0000-0000-000000000002'), 1::bigint,
  'back office can still see the soft-deleted customer');
select tests.as_system();
select tests.act_as('staff');
select is((select count(*) from public.customers where id = 'cccccccc-0000-0000-0000-000000000002'), 0::bigint,
  'staff no longer see the soft-deleted customer');
select tests.as_system();

-- ===========================================================================
-- 6. Vehicles and repair orders
-- ===========================================================================
select tests.act_as('staff');
select throws_ok($$ insert into public.vehicles (customer_id, unit_type) values (tests.id('cust1'), 'dump truck') $$,
  '23514', null, 'a vehicle needs a plate, chassis or serial number');
select lives_ok($$ insert into public.vehicles (id, customer_id, chassis_no) values ('dddddddd-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000003', 'C123') $$,
  'staff can add a vehicle with only a chassis number');
select throws_ok($$ insert into public.repair_orders (ro_no, customer_id, vehicle_id) values ('RO-X', tests.id('cust1'), 'dddddddd-0000-0000-0000-000000000002') $$,
  '23503', null, 'a repair order cannot use another customer''s vehicle');
select lives_ok($$ insert into public.repair_orders (id, ro_no, customer_id, labor_charge, mobilization, miscellaneous)
  values ('eeeeeeee-0000-0000-0000-000000000002', 'RO-2', tests.id('cust1'), 1000, 0, 0) $$,
  'staff can create a repair order');
select is((select total_quotation from public.repair_orders where id = 'eeeeeeee-0000-0000-0000-000000000002'), 1000.00::numeric,
  'total quotation is labor + mobilization + miscellaneous');
select throws_ok($$ insert into public.repair_orders (ro_no, customer_id) values ('RO-2', tests.id('cust1')) $$,
  '23505', null, 'repair order numbers are unique');
select throws_ok($$ insert into public.repair_orders (ro_no, customer_id, status) values ('RO-3', tests.id('cust1'), 'completed') $$,
  '42501', null, 'a new repair order must start as pending');
select throws_ok($$ insert into public.repair_orders (ro_no, customer_id, payment_status) values ('RO-3', tests.id('cust1'), 'paid') $$,
  '42501', null, 'a new repair order cannot start as paid');
select throws_ok($$ update public.repair_orders set status = 'completed' where id = tests.id('ro1') $$,
  '42501', null, 'status cannot be changed by a plain update');
select throws_ok($$ update public.repair_orders set payment_status = 'paid' where id = tests.id('ro1') $$,
  '42501', null, 'payment status cannot be changed by a plain update');
select throws_ok($$ update public.repair_orders set mobilization = -5 where id = tests.id('ro1') $$,
  '23514', null, 'charges cannot be negative');
select lives_ok($$ insert into public.repair_order_mechanics (repair_order_id, employee_id) values (tests.id('ro1'), tests.id('mech1')) $$,
  'a mechanic can be assigned to a repair order');
select throws_ok($$ insert into public.repair_order_mechanics (repair_order_id, employee_id) values (tests.id('ro1'), tests.id('mech1')) $$,
  '23505', null, 'the same mechanic cannot be assigned twice');
select throws_ok($$ insert into public.repair_order_mechanics (repair_order_id, employee_id) values (tests.id('ro1'), tests.id('e_staff')) $$,
  '23514', null, 'an office employee cannot be assigned as a mechanic');
select tests.as_system();

-- ===========================================================================
-- 7. Payments drive payment_status
-- ===========================================================================
select tests.act_as('staff');
select lives_ok($$ insert into public.payments (id, repair_order_id, amount) values ('99999999-0000-0000-0000-000000000001', tests.id('ro1'), 400) $$,
  'staff can record a payment');
select is((select payment_status::text from public.repair_orders where id = tests.id('ro1')), 'partial', 'a part payment makes the order partial');
select lives_ok($$ insert into public.payments (id, repair_order_id, amount) values ('99999999-0000-0000-0000-000000000002', tests.id('ro1'), 600) $$,
  'staff can record the balance');
select is((select payment_status::text from public.repair_orders where id = tests.id('ro1')), 'paid', 'full payment makes the order paid');
select lives_ok($$ insert into public.repair_order_labor (repair_order_id, description, amount) values (tests.id('ro1'), 'Extra work', 500) $$,
  'staff can raise the labor charge');
select is((select payment_status::text from public.repair_orders where id = tests.id('ro1')), 'partial', 'changing the charges recalculates payment status');
select throws_ok($$ update public.payments set deleted_at = now() where id = '99999999-0000-0000-0000-000000000002' $$,
  '42501', null, 'staff cannot delete a payment');
select throws_ok($$ update public.payments set repair_order_id = 'eeeeeeee-0000-0000-0000-000000000002' where id = '99999999-0000-0000-0000-000000000002' $$,
  '23514', null, 'a payment cannot be moved to another repair order');
select throws_ok($$ insert into public.payments (repair_order_id, amount) values (tests.id('ro1'), 0) $$,
  '23514', null, 'a payment must be more than zero');
select tests.as_system();

select tests.act_as('manager');
select lives_ok($$ update public.payments set deleted_at = now() where id = '99999999-0000-0000-0000-000000000001' $$,
  'manager can delete a payment');
select is((select payment_status::text from public.repair_orders where id = tests.id('ro1')), 'partial', 'still partial after deleting a payment');
select lives_ok($$ update public.payments set deleted_at = now() where id = '99999999-0000-0000-0000-000000000002' $$,
  'manager can delete the other payment');
select is((select payment_status::text from public.repair_orders where id = tests.id('ro1')), 'unpaid', 'no live payments means unpaid');
select tests.as_system();

-- ===========================================================================
-- 8. Expenses
-- ===========================================================================
select tests.act_as('staff');
select lives_ok($$ insert into public.expenses (id, repair_order_id, category, amount, description)
  values ('88888888-0000-0000-0000-000000000001', tests.id('ro1'), 'parts', 200, 'Filter') $$,
  'staff can create an expense');
select throws_ok($$ insert into public.expenses (category, amount, status) values ('fuel', 50, 'completed') $$,
  '42501', null, 'an expense must start as pending');
select tests.as_system();
select tests.act_as('sa');
select lives_ok($$ insert into public.expenses (id, category, amount, description)
  values ('88888888-0000-0000-0000-000000000002', 'fuel', 300, 'Shop overhead') $$,
  'service admin can create an expense');
select tests.as_system();

select tests.act_as('staff');
select is((select count(*) from public.expenses), 1::bigint, 'staff see only the expenses they entered');
select is(tests.rows_affected($$ update public.expenses set amount = 1 where id = '88888888-0000-0000-0000-000000000001' $$),
  0::bigint, 'staff cannot edit an expense');
select throws_ok($$ select public.transition_status('expense', '88888888-0000-0000-0000-000000000001', 'completed') $$,
  '42501', null, 'staff cannot complete an expense');
select tests.as_system();

-- ro1 is paid for a moment, so its expense can be completed; the extra payment is taken out again below.
alter table public.payments disable trigger z_log_audit; -- not a payment anyone made: keep it out of the counts below
insert into public.payments (id, repair_order_id, amount) values ('99999999-0000-0000-0000-0000000000ff', tests.id('ro1'), 1500);

select tests.act_as('sa');
select is((select count(*) from public.expenses), 2::bigint, 'service admin sees every expense');
select is(tests.rows_affected($$ update public.expenses set description = description where id = '88888888-0000-0000-0000-000000000001' $$),
  1::bigint, 'service admin can edit a pending expense');
select lives_ok($$ select public.transition_status('expense', '88888888-0000-0000-0000-000000000001', 'completed') $$,
  'service admin can complete an expense');
select lives_ok($$ select public.transition_status('expense', '88888888-0000-0000-0000-000000000002', 'completed') $$,
  'service admin can complete the overhead expense');
select tests.as_system();
delete from public.payments where id = '99999999-0000-0000-0000-0000000000ff';
alter table public.payments enable trigger z_log_audit;

select tests.act_as('manager');
select is(tests.rows_affected($$ update public.expenses set description = 'Oil filter' where id = '88888888-0000-0000-0000-000000000002' $$),
  0::bigint, 'a completed expense is read-only');
select tests.as_system();

-- ===========================================================================
-- 9. Schedule tasks
-- ===========================================================================
select tests.act_as('staff');
select throws_ok($$ insert into public.schedule_tasks (task_date, employee_id, title) values (current_date, tests.id('e_staff'), 'Self assigned') $$,
  '42501', null, 'staff cannot create schedule tasks');
select tests.as_system();

select tests.act_as('manager');
select lives_ok($$ insert into public.schedule_tasks (id, task_date, start_time, end_time, employee_id, repair_order_id, title)
  values ('77777777-0000-0000-0000-000000000001', current_date, '08:00', '10:00', tests.id('e_staff'), tests.id('ro1'), 'File quotation') $$,
  'manager can assign a task to staff');
select lives_ok($$ insert into public.schedule_tasks (id, task_date, employee_id, title)
  values ('77777777-0000-0000-0000-000000000002', current_date, tests.id('mech1'), 'Change oil') $$,
  'manager can assign a task to a mechanic');
select throws_ok($$ insert into public.schedule_tasks (task_date, start_time, end_time, employee_id, title)
  values (current_date, '10:00', '09:00', tests.id('mech1'), 'Backwards') $$,
  '23514', null, 'a task must end after it starts');
select is((select count(*) from public.schedule_tasks), 2::bigint, 'manager sees every task');
select tests.as_system();

select tests.act_as('staff');
select is((select count(*) from public.schedule_tasks), 1::bigint, 'staff see only their own tasks');
select throws_ok($$ select public.transition_status('schedule_task', '77777777-0000-0000-0000-000000000002', 'completed', 'Done') $$,
  '42501', null, 'staff cannot complete someone else''s task');
select throws_ok($$ select public.transition_status('schedule_task', '77777777-0000-0000-0000-000000000001', 'cancelled', 'no') $$,
  '42501', null, 'staff cannot cancel their own task');
select lives_ok($$ select public.transition_status('schedule_task', '77777777-0000-0000-0000-000000000001', 'completed') $$,
  'staff can complete their own task');
select is(tests.rows_affected($$ update public.schedule_tasks set title = 'Changed' where id = '77777777-0000-0000-0000-000000000001' $$),
  0::bigint, 'staff cannot edit a task');
select tests.as_system();

-- ===========================================================================
-- 10. Workflow rules
-- ===========================================================================
select tests.act_as('manager');
select throws_ok($$ select public.transition_status('repair_order', 'eeeeeeee-0000-0000-0000-000000000002', 'cancelled') $$,
  '23514', null, 'cancelling needs a reason');
select throws_ok($$ select public.transition_status('repair_order', 'eeeeeeee-0000-0000-0000-000000000002', 'cancelled', '   ') $$,
  '23514', null, 'a blank reason does not count');
select lives_ok($$ select public.transition_status('repair_order', 'eeeeeeee-0000-0000-0000-000000000002', 'cancelled', 'Customer changed their mind') $$,
  'manager can cancel with a reason');
select is((select status::text from public.repair_orders where id = 'eeeeeeee-0000-0000-0000-000000000002'), 'cancelled', 'the order is cancelled');
select throws_ok($$ select public.transition_status('repair_order', 'eeeeeeee-0000-0000-0000-000000000002', 'completed') $$,
  '23514', null, 'a cancelled order cannot jump to completed');
select throws_ok($$ insert into public.payments (repair_order_id, amount) values ('eeeeeeee-0000-0000-0000-000000000002', 10) $$,
  '42501', null, 'a cancelled order takes no payments');
select is(tests.rows_affected($$ update public.repair_orders set remarks = 'x' where id = 'eeeeeeee-0000-0000-0000-000000000002' $$),
  0::bigint, 'a cancelled order is read-only');
select throws_ok($$ select public.transition_status('repair_order', 'eeeeeeee-0000-0000-0000-000000000002', 'pending') $$,
  '23514', null, 'a cancelled order cannot be reopened, not even by a manager');
select throws_ok($$ select public.transition_status('widget', tests.id('ro1'), 'completed') $$,
  '22023', null, 'an unknown entity is refused');
select throws_ok($$ select public.transition_status('repair_order', '00000000-0000-0000-0000-000000000000', 'completed') $$,
  'P0002', null, 'a missing record is refused');
select tests.as_system();

-- ro1 has a balance here. The "complete only when paid" rule has its own tests in repair_orders.test.sql; it is
-- switched off for this block so the reports below still get a completed order with a balance (like imported history).
alter table public.repair_orders disable trigger b_guard_complete_paid;

select tests.act_as('staff');
select throws_ok($$ select public.transition_status('repair_order', tests.id('ro1'), 'cancelled', 'because') $$,
  '42501', null, 'staff cannot cancel');
select lives_ok($$ select public.transition_status('repair_order', tests.id('ro1'), 'completed') $$,
  'staff can complete a repair order');
select is(tests.rows_affected($$ update public.repair_orders set remarks = 'late edit' where id = tests.id('ro1') $$),
  0::bigint, 'a completed order is read-only');
select throws_ok($$ select public.transition_status('repair_order', tests.id('ro1'), 'pending') $$,
  '42501', null, 'staff cannot reopen');
select tests.as_system();

select tests.act_as('sa');
select throws_ok($$ select public.transition_status('repair_order', tests.id('ro1'), 'pending', 'Wrong labor charge') $$,
  '23514', null, 'not even a service admin can reopen a completed order');
select tests.as_system();

-- ===========================================================================
-- 11. Transaction log
-- ===========================================================================
select is(
  (select count(*) from public.audit_logs where table_name = 'customers' and record_id = tests.id('cust1') and action = 'create'),
  1::bigint, 'creating a customer is logged');

select is(
  (select actor_name from public.audit_logs
   where table_name = 'customers' and record_id = 'cccccccc-0000-0000-0000-000000000003' and action = 'create'),
  'Sam Service', 'the log keeps the actor''s name');
select is(
  (select actor_role::text from public.audit_logs
   where table_name = 'customers' and record_id = 'cccccccc-0000-0000-0000-000000000003' and action = 'create'),
  'service_admin', 'and the role at the time');

select is(
  (select changed_fields from public.audit_logs
   where table_name = 'repair_orders' and record_id = tests.id('ro1') and action = 'update'
     and 'labor_charge' = any (changed_fields) order by id limit 1),
  array['labor_charge', 'payment_status', 'total_quotation']::text[],
  'an update lists the fields that changed (updated_at is ignored)');
select is(
  (select old_data ->> 'labor_charge' from public.audit_logs
   where table_name = 'repair_orders' and record_id = tests.id('ro1') and action = 'update'
     and 'labor_charge' = any (changed_fields) order by id limit 1),
  '800.00', 'the log keeps the old value');
select is(
  (select new_data ->> 'labor_charge' from public.audit_logs
   where table_name = 'repair_orders' and record_id = tests.id('ro1') and action = 'update'
     and 'labor_charge' = any (changed_fields) order by id limit 1),
  '1300.00', 'and the new value');

select is(
  (select count(*) from public.audit_logs where table_name = 'payments' and parent_table = 'repair_orders' and parent_id = tests.id('ro1')),
  4::bigint, 'payment changes are logged under their repair order (2 creates, 2 soft deletes)');
select is(
  (select count(*) from public.audit_logs where table_name = 'payments' and action = 'delete'),
  2::bigint, 'soft-deleting a payment is logged as a delete');

create temp table _log_count as select count(*) as n from public.audit_logs;
update public.customers set name = name where id = tests.id('cust1');
select is((select count(*) from public.audit_logs), (select n from _log_count),
  'an update that changes nothing is not logged');

select is(
  (select count(*) from public.audit_logs where table_name = 'repair_orders' and record_id = tests.id('ro1') and action = 'status_change'),
  1::bigint, 'the status move is logged as status_change (complete)');

select is(
  (select remarks from public.audit_logs
   where table_name = 'repair_orders' and record_id = 'eeeeeeee-0000-0000-0000-000000000002'
     and action = 'status_change' and new_data ->> 'status' = 'cancelled'),
  'Customer changed their mind', 'the cancel reason is logged');
select is(
  (select old_data ->> 'status' || ' -> ' || (new_data ->> 'status') from public.audit_logs
   where table_name = 'repair_orders' and record_id = 'eeeeeeee-0000-0000-0000-000000000002'
     and action = 'status_change' and new_data ->> 'status' = 'cancelled'),
  'pending -> cancelled', 'with the from and to status');
select is(
  (select remarks from public.audit_logs
   where table_name = 'repair_orders' and record_id = tests.id('ro1')
     and action = 'status_change' and new_data ->> 'status' = 'completed' order by id desc limit 1),
  null::text, 'a reason from one move does not leak into the next');

select throws_ok($$ update public.audit_logs set remarks = 'edited' $$, '42501', null, 'not even the system can edit the log');
select throws_ok($$ delete from public.audit_logs $$, '42501', null, 'or delete from it');
select throws_ok($$ truncate public.audit_logs $$, '42501', null, 'or empty it');

select tests.act_as('admin');
select throws_ok($$ update public.audit_logs set remarks = 'edited' $$, '42501', null, 'admin cannot edit the log');
select throws_ok($$ delete from public.audit_logs $$, '42501', null, 'admin cannot delete from the log');
select ok((select count(*) from public.audit_logs where table_name = 'profiles') > 0, 'admin can read profile changes');
select tests.as_system();

select tests.act_as('manager');
select is((select count(*) from public.audit_logs where table_name = 'profiles'), 0::bigint, 'manager cannot read profile changes');
select ok((select count(*) from public.audit_logs where table_name = 'repair_orders') > 0, 'manager can read repair order history');
select tests.as_system();

select tests.act_as('staff');
select throws_ok($$ insert into public.audit_logs (table_name, record_id, action) values ('customers', tests.id('cust1'), 'create') $$,
  '42501', null, 'staff cannot write to the log');
select is((select count(*) from public.audit_logs where table_name = 'profiles'), 0::bigint, 'staff cannot read profile changes');
select is((select count(*) from public.audit_logs where table_name = 'employees'), 0::bigint, 'staff cannot read employee changes');
select ok((select count(*) from public.audit_logs where table_name = 'customers') > 0, 'staff can read customer history');
select is((select count(distinct record_id) from public.audit_logs where table_name = 'expenses'), 1::bigint, 'staff see history for their own expense only');
select is((select count(*) from public.audit_logs where table_name = 'schedule_tasks' and record_id = '77777777-0000-0000-0000-000000000002'),
  0::bigint, 'staff cannot read history of someone else''s task');
select ok((select count(*) from public.v_workflow_history) > 0, 'status history is readable through v_workflow_history');
select tests.as_system();

-- names for the "created by" line are readable by everyone
select tests.act_as('staff');
select is((select full_name from public.v_user_names where id = tests.id('admin')), 'Ada Admin', 'any role can look up a user''s name');
select tests.as_system();

-- ===========================================================================
-- 12. Reports
-- ===========================================================================
-- ro1 is completed (quotation 1500, no live payments). Give it overtime and an expense.
update public.repair_orders set mechanic_overtime = 100 where id = tests.id('ro1');
update public.expenses set repair_order_id = tests.id('ro1') where id = '88888888-0000-0000-0000-000000000001';

select tests.act_as('staff');
select is((select count(*) from public.v_monthly_pnl), 0::bigint, 'staff get no monthly P&L rows');
select is((select count(*) from public.v_collectibles), 0::bigint, 'staff get no collectibles');
select is((select count(*) from public.v_customer_revenue), 0::bigint, 'staff get no customer revenue');
select is((select count(*) from public.v_mechanic_jobs), 0::bigint, 'staff get no mechanic report');
select is((select count(*) from public.v_warranty_summary), 0::bigint, 'staff get no warranty report');
select is((select profit from public.v_repair_order_totals where repair_order_id = tests.id('ro1')), null::numeric,
  'staff cannot see profit on a repair order');
select is((select actual_expense from public.v_repair_order_totals where repair_order_id = tests.id('ro1')), null::numeric,
  'or its actual expense');
select is((select balance from public.v_repair_order_totals where repair_order_id = tests.id('ro1')), 1500.00::numeric,
  'but they can see the balance');
select tests.as_system();

select tests.act_as('manager');
select is((select profit from public.v_repair_order_totals where repair_order_id = tests.id('ro1')), 1200.00::numeric,
  'profit = quotation 1500 - overtime 100 - completed expense 200');
select is((select total_quotation from public.v_monthly_pnl where month = date_trunc('month', current_date)::date), 1500.00::numeric,
  'monthly P&L counts completed repair orders only');
select is((select profit from public.v_monthly_pnl where month = date_trunc('month', current_date)::date), 1200.00::numeric,
  'monthly profit matches the per-order profit');
select is((select overhead_expense from public.v_monthly_pnl where month = date_trunc('month', current_date)::date), 300.00::numeric,
  'shop overhead is shown separately');
select is((select net_profit from public.v_monthly_pnl where month = date_trunc('month', current_date)::date), 900.00::numeric,
  'net profit subtracts the overhead');
select is((select count(*) from public.v_collectibles where repair_order_id = tests.id('ro1')), 1::bigint,
  'a completed order with a balance is a collectible');
select is((select balance from public.v_collectibles where repair_order_id = tests.id('ro1')), 1500.00::numeric, 'for the full balance');
select is((select count(*) from public.v_collectibles where repair_order_id = 'eeeeeeee-0000-0000-0000-000000000002'), 0::bigint,
  'a pending order is not a collectible');
select is((select count(*) from public.v_mechanic_jobs where employee_id = tests.id('mech1')), 0::bigint,
  'the mechanic report counts completed tasks, not the repair_order_mechanics list (see mechanic_jobs_report.test.sql)');
select is((select ro_count from public.v_customer_revenue where customer_id = tests.id('cust1')), 1::bigint, 'the customer report counts the order');
select is((select non_warranty_jobs from public.v_warranty_summary where month = date_trunc('month', current_date)::date), 1::bigint,
  'the warranty report splits the jobs');
select tests.as_system();

-- cancelled orders drop out of every report (the no-reopen rule is switched off here only to move a completed order to cancelled)
alter table public.repair_orders disable trigger b_guard_no_reopen;
select tests.act_as('manager');
select lives_ok($$ select public.transition_status('repair_order', tests.id('ro1'), 'pending', 'reopen to cancel') $$, 'reopen the completed order');
select lives_ok($$ select public.transition_status('repair_order', tests.id('ro1'), 'cancelled', 'test') $$, 'then cancel it');
select is((select count(*) from public.v_monthly_pnl where total_quotation > 0), 0::bigint, 'a cancelled order leaves the monthly P&L');
select is((select count(*) from public.v_customer_revenue), 0::bigint, 'and the customer report');
select tests.as_system();

select * from finish();
rollback;
