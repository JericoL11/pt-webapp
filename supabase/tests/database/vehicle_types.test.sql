-- pgTAP tests for vehicle types, engine numbers and warranty months. Run on a local database: `npx supabase test db`.
-- Everything is rolled back.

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

select cf_tests.act_as('b3000000-0000-0000-0000-000000000004'); -- Staff
select throws_ok($$insert into public.vehicle_types (name) values ('CT crane')$$, '42501', null, 'Staff cannot add a vehicle type');
select ok((select count(*) >= 18 from public.vehicle_types), 'Staff read the types');

select cf_tests.act_as('b3000000-0000-0000-0000-000000000002'); -- Manager
insert into public.vehicle_types (name) values ('CT crane');
select throws_ok($$insert into public.vehicle_types (name) values (' ct CRANE ')$$, '23505', null, 'the same name twice is refused');
select id as type_id from public.vehicle_types where name = 'CT crane' \gset
select public.save_customer('CT Fleet', '[]'::jsonb) as customer_id \gset
insert into public.vehicles (customer_id, plate_no, engine_no, purchase_date, warranty_months, vehicle_type_id)
values (:'customer_id', 'CT-1', 'ENG-777', '2026-01-31', 12, :'type_id');
select throws_ok(format('insert into public.vehicles (customer_id, plate_no, warranty_months) values (%L, %L, 0)', :'customer_id', 'CT-2'), '23514', null, 'a warranty of 0 months is refused');

update public.vehicle_types set is_active = false where id = :'type_id';
select throws_ok(format('insert into public.vehicles (customer_id, plate_no, vehicle_type_id) values (%L, %L, %L)', :'customer_id', 'CT-3', :'type_id'), '23514', null, 'a switched-off type cannot be chosen');
select lives_ok(format('update public.vehicles set engine_no = %L where plate_no = %L and customer_id = %L', 'ENG-888', 'CT-1', :'customer_id'), 'a vehicle keeps its switched-off type');
select ok((select count(*) > 0 from public.audit_logs where table_name = 'vehicle_types' and record_id = :'type_id'), 'changes to a type are logged');
select is((select module_label from public.v_audit_log_list where table_name = 'vehicle_types' limit 1), 'Vehicle types', 'Transaction logs name the module');

update public.vehicle_types set is_active = true where id = :'type_id';
select throws_ok(format('update public.vehicle_types set deleted_at = now() where id = %L', :'type_id'), '23503', null, 'a type with vehicles cannot be deleted');
insert into public.vehicle_types (name) values ('CT unused');
select lives_ok($$update public.vehicle_types set deleted_at = now() where name = 'CT unused'$$, 'an unused type is deleted');
select lives_ok($$insert into public.vehicle_types (name) values ('CT unused')$$, 'and its name can be used again');

select * from finish();
rollback;
