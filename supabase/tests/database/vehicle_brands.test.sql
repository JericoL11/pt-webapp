-- pgTAP tests for vehicle brands: who may add them, unique names, and switched-off brands.
-- Run on a local database: `npx supabase test db`. Everything is rolled back.

begin;
select * from no_plan();

create schema vb_tests;

create function vb_tests.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

create function vb_tests.as_system() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

grant usage on schema vb_tests to authenticated;
grant execute on all functions in schema vb_tests to authenticated;

insert into auth.users (id, email, aud, role) values
  ('c3000000-0000-0000-0000-000000000002', 'vb-manager@users.ptcebu.local', 'authenticated', 'authenticated'),
  ('c3000000-0000-0000-0000-000000000004', 'vb-staff@users.ptcebu.local',   'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name) values
  ('c4000000-0000-0000-0000-000000000002', 'office', 'Mark', 'Manager'),
  ('c4000000-0000-0000-0000-000000000004', 'office', 'Stan', 'Staff');
insert into public.profiles (id, employee_id, username, role) values
  ('c3000000-0000-0000-0000-000000000002', 'c4000000-0000-0000-0000-000000000002', 'vb-manager', 'manager'),
  ('c3000000-0000-0000-0000-000000000004', 'c4000000-0000-0000-0000-000000000004', 'vb-staff',   'staff');
insert into public.customers (id, name) values ('c5000000-0000-0000-0000-000000000001', 'VB Hauling');

select vb_tests.act_as('c3000000-0000-0000-0000-000000000002');
select lives_ok(
  $$ insert into public.vehicle_brands (id, name) values ('c6000000-0000-0000-0000-000000000001', 'VB Brand') $$,
  'a manager adds a brand');
select throws_ok(
  $$ insert into public.vehicle_brands (name) values ('  vb brand ') $$, '23505', null, 'the same name in other letters is refused');
select throws_ok(
  $$ delete from public.vehicle_brands where id = 'c6000000-0000-0000-0000-000000000001' $$, '42501', null, 'brands are not deleted');

select vb_tests.as_system();
select vb_tests.act_as('c3000000-0000-0000-0000-000000000004');
select isnt_empty($$ select 1 from public.vehicle_brands where name = 'VB Brand' $$, 'staff see brands');
select throws_ok($$ insert into public.vehicle_brands (name) values ('Staff Brand') $$, '42501', null, 'staff cannot add a brand');
select is_empty(
  $$ update public.vehicle_brands set name = 'Changed' where id = 'c6000000-0000-0000-0000-000000000001' returning 1 $$,
  'staff cannot change a brand');
select lives_ok(
  $$ insert into public.vehicles (id, customer_id, plate_no, brand_id) values
     ('c7000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', 'VB-1', 'c6000000-0000-0000-0000-000000000001') $$,
  'staff choose a brand on a vehicle');

select vb_tests.as_system();
update public.vehicle_brands set is_active = false where id = 'c6000000-0000-0000-0000-000000000001';
select vb_tests.act_as('c3000000-0000-0000-0000-000000000004');
select throws_ok(
  $$ insert into public.vehicles (customer_id, plate_no, brand_id) values
     ('c5000000-0000-0000-0000-000000000001', 'VB-2', 'c6000000-0000-0000-0000-000000000001') $$,
  '23514', null, 'a switched-off brand cannot be chosen');
select lives_ok(
  $$ update public.vehicles set notes = 'kept' where id = 'c7000000-0000-0000-0000-000000000001' $$,
  'a vehicle that already has it can still be edited');

select vb_tests.as_system();
select isnt_empty(
  $$ select 1 from public.audit_logs where table_name = 'vehicle_brands' and record_id = 'c6000000-0000-0000-0000-000000000001' and action = 'create' $$,
  'adding a brand is recorded');

-- Deleting: only a brand that no vehicle has.
select vb_tests.act_as('c3000000-0000-0000-0000-000000000002');
select throws_ok(
  $$ update public.vehicle_brands set deleted_at = now() where id = 'c6000000-0000-0000-0000-000000000001' $$,
  '23503', null, 'a brand with vehicles cannot be deleted');
select lives_ok(
  $$ insert into public.vehicle_brands (id, name) values ('c6000000-0000-0000-0000-000000000002', 'VB Unused') $$,
  'a second brand is added');
select lives_ok(
  $$ update public.vehicle_brands set deleted_at = now(), is_active = false where id = 'c6000000-0000-0000-0000-000000000002' $$,
  'an unused brand is deleted');
select lives_ok($$ insert into public.vehicle_brands (name) values ('VB Unused') $$, 'its name can be added again');
select vb_tests.as_system();

select * from finish();
rollback;
