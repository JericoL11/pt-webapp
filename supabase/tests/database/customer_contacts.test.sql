-- pgTAP tests for customer contacts, the TIN number and save_customer(). Run on a local database: `npx supabase test db`.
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

select public.save_customer('CT Hauling', '[{"name":"Ana","position":"CEO","phone":"09171234567"},{"name":"Ben","isMain":true}]'::jsonb, '123-456-789-000') as id \gset
select is((select tin from public.customers where id = :'id'), '123-456-789-000', 'Staff adds a customer with a TIN');
select is((select count(*)::int from public.customer_contacts where customer_id = :'id' and deleted_at is null), 2, 'and its two contacts');
select is((select name from public.customer_contacts where customer_id = :'id' and is_main), 'Ben', 'the marked contact is the main one');

select id as ana from public.customer_contacts where customer_id = :'id' and name = 'Ana' \gset
select public.save_customer('CT Hauling', jsonb_build_array(jsonb_build_object('id', :'ana', 'name', 'Ana', 'position', 'Accounting')), null, null, null, null, null, :'id');
select is((select count(*)::int from public.customer_contacts where customer_id = :'id' and deleted_at is null), 1, 'a contact left out is removed');
select is((select position || ' ' || is_main from public.customer_contacts where id = :'ana'), 'Accounting true', 'the only contact becomes the main one');

select throws_ok(format('select public.save_customer(%L, %L::jsonb, p_id := %L)', 'CT Hauling', '[{"name":" "}]', :'id'), '23514', null, 'a contact needs a name');
select is((select count(*)::int from public.customer_contacts where customer_id = :'id' and deleted_at is null), 1, 'a refused save changes nothing');
select throws_ok(format('select public.save_customer(%L, %L::jsonb, p_is_vip := true)', 'CT VIP', '[]'), '42501', null, 'Staff cannot make a VIP');
select throws_ok(format('delete from public.customer_contacts where id = %L', :'ana'), '42501', null, 'contacts are never hard deleted');

select ok((select count(*) > 0 from public.audit_logs where table_name = 'customer_contacts' and parent_table = 'customers' and parent_id = :'id'),
  'the customer History gets the contact changes, and Staff can read them');
select is((select module_label from public.v_audit_log_list where table_name = 'customer_contacts' limit 1), 'Customer contacts', 'Transaction logs name the module');

select cf_tests.as_system();
set local role anon;
select throws_ok($$select public.save_customer('x', '[]'::jsonb)$$, '42501', null, 'nobody signed out saves a customer');

select * from finish();
rollback;
