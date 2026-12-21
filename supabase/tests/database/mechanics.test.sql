-- pgTAP tests for the Mechanics module (field employees: mechanics and helpers).
-- Run on a local database: `npx supabase test db`. Everything is rolled back.

begin;
select * from no_plan();

create schema mc_tests;

create function mc_tests.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

create function mc_tests.as_system() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

grant usage on schema mc_tests to authenticated;
grant execute on all functions in schema mc_tests to authenticated;

-- One login per role, each with its own employee record.
insert into auth.users (id, email, aud, role) values
  ('a3000000-0000-0000-0000-000000000001', 'mc-admin@users.ptcebu.local',   'authenticated', 'authenticated'),
  ('a3000000-0000-0000-0000-000000000002', 'mc-manager@users.ptcebu.local', 'authenticated', 'authenticated'),
  ('a3000000-0000-0000-0000-000000000003', 'mc-service@users.ptcebu.local', 'authenticated', 'authenticated'),
  ('a3000000-0000-0000-0000-000000000004', 'mc-staff@users.ptcebu.local',   'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name) values
  ('a4000000-0000-0000-0000-000000000001', 'office', 'Ann',  'Admin'),
  ('a4000000-0000-0000-0000-000000000002', 'office', 'Mark', 'Manager'),
  ('a4000000-0000-0000-0000-000000000003', 'office', 'Sara', 'Service'),
  ('a4000000-0000-0000-0000-000000000004', 'office', 'Stan', 'Staff');
insert into public.profiles (id, employee_id, username, role) values
  ('a3000000-0000-0000-0000-000000000001', 'a4000000-0000-0000-0000-000000000001', 'mc-admin',   'admin'),
  ('a3000000-0000-0000-0000-000000000002', 'a4000000-0000-0000-0000-000000000002', 'mc-manager', 'manager'),
  ('a3000000-0000-0000-0000-000000000003', 'a4000000-0000-0000-0000-000000000003', 'mc-service', 'service_admin'),
  ('a3000000-0000-0000-0000-000000000004', 'a4000000-0000-0000-0000-000000000004', 'mc-staff',   'staff');

-- 1. Service Admin adds a mechanic (the number is filled in and the audit columns are stamped)
select mc_tests.act_as('a3000000-0000-0000-0000-000000000003');
select lives_ok(
  $$ insert into public.employees (id, employee_type, employee_no, first_name, last_name, field_position, daily_rate)
     values ('a5000000-0000-0000-0000-000000000001', 'field', '', 'Mel', 'Mechanic', 'senior_mechanic', null) $$,
  'Service Admin can add a mechanic with no daily rate');
select mc_tests.as_system();
select matches(
  (select employee_no from public.employees where id = 'a5000000-0000-0000-0000-000000000001'), '^MEC-[0-9]{4}$',
  'a blank number becomes the next MEC- number');
select is(
  (select created_by from public.employees where id = 'a5000000-0000-0000-0000-000000000001'),
  'a3000000-0000-0000-0000-000000000003'::uuid, 'created_by is the Service Admin, set by the database');

-- 2. Who may change mechanics
select mc_tests.act_as('a3000000-0000-0000-0000-000000000002');
select is_empty(
  $$ update public.employees set phone = '0917' where id = 'a5000000-0000-0000-0000-000000000001' returning id $$,
  'Manager cannot edit a mechanic (no row is updated)');
select mc_tests.as_system();
select mc_tests.act_as('a3000000-0000-0000-0000-000000000004');
select is_empty(
  $$ update public.employees set phone = '0917' where id = 'a5000000-0000-0000-0000-000000000001' returning id $$,
  'Staff cannot edit a mechanic (no row is updated)');
select throws_ok(
  $$ insert into public.employees (employee_type, employee_no, first_name, last_name, field_position)
     values ('field', '', 'No', 'Way', 'helper') $$,
  '42501', null, 'Staff cannot add a mechanic');
select mc_tests.as_system();
select mc_tests.act_as('a3000000-0000-0000-0000-000000000003');
select is_empty(
  $$ update public.employees set phone = '0917' where id = 'a4000000-0000-0000-0000-000000000004' returning id $$,
  'Service Admin cannot edit an office employee');
select lives_ok(
  $$ update public.employees set phone = '0917 555 0100', field_position = 'helper' where id = 'a5000000-0000-0000-0000-000000000001' $$,
  'Service Admin can edit a mechanic');
select mc_tests.as_system();
select is(
  (select updated_by from public.employees where id = 'a5000000-0000-0000-0000-000000000001'),
  'a3000000-0000-0000-0000-000000000003'::uuid, 'updated_by follows the editor');

-- 3. Soft delete: the row stays, everyone but back office stops seeing it
select mc_tests.act_as('a3000000-0000-0000-0000-000000000003');
select lives_ok(
  $$ update public.employees set deleted_at = now(), is_active = false where id = 'a5000000-0000-0000-0000-000000000001' $$,
  'Service Admin can soft delete a mechanic');
select throws_ok($$ delete from public.employees where id = 'a5000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'a hard delete is blocked for everyone');
select mc_tests.as_system();
select mc_tests.act_as('a3000000-0000-0000-0000-000000000004');
select is((select count(*) from public.employees where id = 'a5000000-0000-0000-0000-000000000001'), 0::bigint,
  'Staff no longer see a deleted mechanic');
select mc_tests.as_system();
select mc_tests.act_as('a3000000-0000-0000-0000-000000000002');
select is((select count(*) from public.employees where id = 'a5000000-0000-0000-0000-000000000001'), 1::bigint,
  'back office can still read it (the record is kept for the history)');
select mc_tests.as_system();

-- 4. The history records what happened
select is(
  (select count(*) from public.audit_logs where table_name = 'employees' and record_id = 'a5000000-0000-0000-0000-000000000001'),
  3::bigint, 'the log has the create, the edit and the delete');
select ok(
  (select 'phone' = any (changed_fields) and 'field_position' = any (changed_fields) from public.audit_logs
    where table_name = 'employees' and record_id = 'a5000000-0000-0000-0000-000000000001' and action = 'update'
    order by id limit 1),
  'the edit lists the fields that changed');

select * from finish();
rollback;
