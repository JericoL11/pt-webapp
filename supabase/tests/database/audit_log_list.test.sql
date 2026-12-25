-- pgTAP tests for the Transaction logs view: plain words to search, and the reader's own rights.
-- Run on a local database: `npx supabase test db`. Everything is rolled back.

begin;
select * from no_plan();

create schema al_tests;

create function al_tests.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

create function al_tests.as_system() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

grant usage on schema al_tests to authenticated;
grant execute on all functions in schema al_tests to authenticated;

insert into auth.users (id, email, aud, role) values
  ('d3000000-0000-0000-0000-000000000001', 'al-admin@users.ptcebu.local', 'authenticated', 'authenticated'),
  ('d3000000-0000-0000-0000-000000000004', 'al-staff@users.ptcebu.local', 'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name) values
  ('d4000000-0000-0000-0000-000000000001', 'office', 'Ann',  'Admin'),
  ('d4000000-0000-0000-0000-000000000004', 'office', 'Stan', 'Staff');
insert into public.profiles (id, employee_id, username, role) values
  ('d3000000-0000-0000-0000-000000000001', 'd4000000-0000-0000-0000-000000000001', 'al-admin', 'admin'),
  ('d3000000-0000-0000-0000-000000000004', 'd4000000-0000-0000-0000-000000000004', 'al-staff', 'staff');
insert into public.customers (id, name) values ('d5000000-0000-0000-0000-000000000001', 'AL Hauling');
update public.customers set phone = '09171234567' where id = 'd5000000-0000-0000-0000-000000000001';

select al_tests.act_as('d3000000-0000-0000-0000-000000000001');
select results_eq(
  $$ select module_label, action_label, record_label from public.v_audit_log_list
     where record_id = 'd5000000-0000-0000-0000-000000000001' and action = 'create' $$,
  $$ values ('Customers'::text, 'Created'::text, 'AL Hauling'::text) $$,
  'an entry reads in plain words with the record''s name');
select isnt_empty(
  $$ select 1 from public.v_audit_log_list where search_text like '%al hauling%' and search_text like '%updated%' and search_text like '%phone%' $$,
  'the record, the action and the changed field can be searched');
select isnt_empty($$ select 1 from public.v_audit_log_list where table_name = 'employees' $$, 'an admin sees employee entries');

select al_tests.as_system();
select al_tests.act_as('d3000000-0000-0000-0000-000000000004');
select is_empty($$ select 1 from public.v_audit_log_list where table_name in ('employees', 'profiles') $$, 'staff still cannot read entries RLS hides');
select throws_ok($$ delete from public.v_audit_log_list $$, null, null, 'the view cannot be written');

select * from finish();
rollback;
