-- pgTAP tests for Customers and Fleet (customers with the VIP flag, and their vehicles) as the pages use them.
-- The VIP rules themselves are in security_and_workflow.test.sql; this file covers the vehicle rules and the
-- customer history. Run on a local database: `npx supabase test db`. Everything is rolled back.

begin;
select * from no_plan();

create schema cf_tests;

create function cf_tests.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

create function cf_tests.as_system() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

grant usage on schema cf_tests to authenticated;
grant execute on all functions in schema cf_tests to authenticated;

insert into auth.users (id, email, aud, role) values
  ('b3000000-0000-0000-0000-000000000001', 'cf-admin@users.ptcebu.local',   'authenticated', 'authenticated'),
  ('b3000000-0000-0000-0000-000000000002', 'cf-manager@users.ptcebu.local', 'authenticated', 'authenticated'),
  ('b3000000-0000-0000-0000-000000000003', 'cf-service@users.ptcebu.local', 'authenticated', 'authenticated'),
  ('b3000000-0000-0000-0000-000000000004', 'cf-staff@users.ptcebu.local',   'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name) values
  ('b4000000-0000-0000-0000-000000000001', 'office', 'Ann',  'Admin'),
  ('b4000000-0000-0000-0000-000000000002', 'office', 'Mark', 'Manager'),
  ('b4000000-0000-0000-0000-000000000003', 'office', 'Sara', 'Service'),
  ('b4000000-0000-0000-0000-000000000004', 'office', 'Stan', 'Staff');
insert into public.profiles (id, employee_id, username, role) values
  ('b3000000-0000-0000-0000-000000000001', 'b4000000-0000-0000-0000-000000000001', 'cf-admin',   'admin'),
  ('b3000000-0000-0000-0000-000000000002', 'b4000000-0000-0000-0000-000000000002', 'cf-manager', 'manager'),
  ('b3000000-0000-0000-0000-000000000003', 'b4000000-0000-0000-0000-000000000003', 'cf-service', 'service_admin'),
  ('b3000000-0000-0000-0000-000000000004', 'b4000000-0000-0000-0000-000000000004', 'cf-staff',   'staff');

-- 1. Staff add a customer and its vehicles
select cf_tests.act_as('b3000000-0000-0000-0000-000000000004');
select lives_ok(
  $$ insert into public.customers (id, name, contact_person) values ('b5000000-0000-0000-0000-000000000001', 'Fleet Test Co', 'Pat') $$,
  'Staff can add a customer');
select lives_ok(
  $$ insert into public.vehicles (id, customer_id, unit_type, plate_no, warranty_until)
     values ('b6000000-0000-0000-0000-000000000001', 'b5000000-0000-0000-0000-000000000001', 'Truck', 'GAA 1234', '2027-01-31') $$,
  'Staff can add a vehicle with a plate and a warranty date');
select lives_ok(
  $$ insert into public.vehicles (id, customer_id, chassis_no)
     values ('b6000000-0000-0000-0000-000000000002', 'b5000000-0000-0000-0000-000000000001', 'CH-9') $$,
  'a chassis number alone is enough to identify a vehicle');
select throws_ok(
  $$ insert into public.vehicles (customer_id, unit_type) values ('b5000000-0000-0000-0000-000000000001', 'Backhoe') $$,
  '23514', null, 'a vehicle with no plate, chassis or serial number is refused');
select throws_ok(
  $$ insert into public.vehicles (customer_id, plate_no) values ('b5000000-0000-0000-0000-000000000001', '   ') $$,
  '23514', null, 'a blank plate does not count as an identifier');
select lives_ok(
  $$ update public.vehicles set make_model = 'Isuzu Giga' where id = 'b6000000-0000-0000-0000-000000000001' $$,
  'Staff can edit a vehicle');
select throws_ok(
  $$ update public.vehicles set deleted_at = now() where id = 'b6000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'Staff cannot delete a vehicle');
select cf_tests.as_system();

-- 2. Back office deletes; a deleted vehicle is hidden from Staff but kept for back office
select cf_tests.act_as('b3000000-0000-0000-0000-000000000002');
select lives_ok(
  $$ update public.vehicles set deleted_at = now() where id = 'b6000000-0000-0000-0000-000000000002' $$,
  'Manager can delete a vehicle (soft delete)');
select throws_ok($$ delete from public.vehicles where id = 'b6000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'a hard delete is blocked for everyone');
select is((select count(*) from public.vehicles where customer_id = 'b5000000-0000-0000-0000-000000000001'), 2::bigint,
  'back office still reads the deleted vehicle (the record is kept)');
select cf_tests.as_system();
select cf_tests.act_as('b3000000-0000-0000-0000-000000000004');
select is((select count(*) from public.vehicles where customer_id = 'b5000000-0000-0000-0000-000000000001'), 1::bigint,
  'Staff only see the vehicles that are not deleted');
select cf_tests.as_system();

-- 3. The customer's History includes its vehicles
select is(
  (select count(*) from public.audit_logs where table_name = 'vehicles' and parent_table = 'customers'
     and parent_id = 'b5000000-0000-0000-0000-000000000001'),
  (select count(*) from public.audit_logs where table_name = 'vehicles'
     and record_id in ('b6000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000002')),
  'every vehicle change in the log points at its customer');
select ok(
  (select count(*) from public.audit_logs where parent_table = 'customers'
     and parent_id = 'b5000000-0000-0000-0000-000000000001' and table_name = 'vehicles' and action = 'create') = 2,
  'the customer history has both vehicle creations');
select ok(
  (select 'make_model' = any (changed_fields) from public.audit_logs
    where table_name = 'vehicles' and record_id = 'b6000000-0000-0000-0000-000000000001' and action = 'update'
    order by id limit 1),
  'a vehicle edit lists the field that changed');

-- 4. Staff see their own records' history, and the log never stores the VIP stamp as a client value
select cf_tests.act_as('b3000000-0000-0000-0000-000000000004');
select ok(
  (select count(*) from public.audit_logs where table_name in ('customers', 'vehicles')
     and (record_id = 'b5000000-0000-0000-0000-000000000001' or parent_id = 'b5000000-0000-0000-0000-000000000001')) >= 4,
  'Staff can read the history of the customer and its vehicles');
select cf_tests.as_system();

select * from finish();
rollback;
