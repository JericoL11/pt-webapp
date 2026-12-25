-- pgTAP tests for Repair Orders: the typed RO number and the transaction number the database gives. The workflow, payment and mechanic rules are in
-- security_and_workflow.test.sql. Run on a local database: `npx supabase test db`. Everything is rolled back.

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
  ('b5000000-0000-0000-0000-000000000001', 'ro-staff@users.ptcebu.local', 'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name) values
  ('b6000000-0000-0000-0000-000000000001', 'office', 'Stan', 'Staff');
insert into public.profiles (id, employee_id, username, role) values
  ('b5000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000001', 'ro-staff', 'staff');
insert into public.customers (id, name) values ('b7000000-0000-0000-0000-000000000001', 'RO Test Customer');

select ro_tests.act_as('b5000000-0000-0000-0000-000000000001');

-- 1. The RO number is typed by staff: an order without one is refused
select throws_ok(
  $$ insert into public.repair_orders (customer_id) values ('b7000000-0000-0000-0000-000000000001') $$,
  null, null, 'an order without an RO number is refused');
select throws_ok(
  $$ insert into public.repair_orders (customer_id, ro_no) values ('b7000000-0000-0000-0000-000000000001', '  ') $$,
  '23514', null, 'a blank RO number is refused');

-- 2. The typed RO number is kept as given
select lives_ok(
  $$ insert into public.repair_orders (id, customer_id, ro_no) values ('b8000000-0000-0000-0000-000000000001', 'b7000000-0000-0000-0000-000000000001', 'TEST-RO-1') $$,
  'Staff add a repair order with its RO number');
select is((select ro_no from public.repair_orders where id = 'b8000000-0000-0000-0000-000000000001'), 'TEST-RO-1',
  'the typed RO number is kept');

-- 3. A second order with its own number
select lives_ok(
  $$ insert into public.repair_orders (id, customer_id, ro_no) values ('b8000000-0000-0000-0000-000000000002', 'b7000000-0000-0000-0000-000000000001', 'TEST-RO-2') $$,
  'a second repair order can be added');

-- 4. RO numbers are unique among live orders
select throws_ok(
  $$ insert into public.repair_orders (customer_id, ro_no) values ('b7000000-0000-0000-0000-000000000001', 'TEST-RO-1') $$,
  '23505', null, 'a second order with the same RO number is refused');

-- 5. The RO number can be corrected on a pending order
select lives_ok(
  $$ update public.repair_orders set ro_no = 'TEST-RO-1A' where id = 'b8000000-0000-0000-0000-000000000001' $$,
  'the RO number can be corrected');
select is((select ro_no from public.repair_orders where id = 'b8000000-0000-0000-0000-000000000001'), 'TEST-RO-1A',
  'the corrected RO number is saved');

-- 5b. The transaction number is given by the database (year, then a count), unique, and can never be changed
select matches((select transaction_no from public.repair_orders where id = 'b8000000-0000-0000-0000-000000000001'), '^\d{4}-\d{4,}$',
  'a new order gets a transaction number like 2026-0001');
select is((select split_part(transaction_no, '-', 1) from public.repair_orders where id = 'b8000000-0000-0000-0000-000000000001'),
  to_char(now() at time zone 'Asia/Manila', 'YYYY'), 'it starts with the current year in the Philippines');
select is(
  (select split_part(transaction_no, '-', 2)::int from public.repair_orders where id = 'b8000000-0000-0000-0000-000000000002'),
  (select split_part(transaction_no, '-', 2)::int + 1 from public.repair_orders where id = 'b8000000-0000-0000-0000-000000000001'),
  'the next order gets the next number (a refused one uses none up)');
select lives_ok(
  $$ insert into public.repair_orders (id, customer_id, ro_no, transaction_no) values ('b8000000-0000-0000-0000-000000000003', 'b7000000-0000-0000-0000-000000000001', 'TEST-RO-3', '1999-0001') $$,
  'an insert that sends its own transaction number still saves');
select isnt((select transaction_no from public.repair_orders where id = 'b8000000-0000-0000-0000-000000000003'), '1999-0001',
  'but the database gives its own number instead');
select throws_ok(
  $$ update public.repair_orders set transaction_no = '1999-9999' where id = 'b8000000-0000-0000-0000-000000000001' $$,
  null, null, 'the transaction number cannot be changed');
select throws_ok($$ select * from public.repair_order_transaction_counters $$, '42501', null, 'nobody signed in can read the counters');
select throws_ok($$ update public.repair_order_transaction_counters set last_no = 1 $$, '42501', null, 'or change them');

-- The first order of a year is 0001, and a count above 9999 is not cut short. (Orders already in this database are moved out of
-- the way first; everything here is rolled back.)
select ro_tests.as_system();
alter table public.repair_orders disable trigger user;
update public.repair_orders set transaction_no = '1900' || substring(transaction_no from 5);
alter table public.repair_orders enable trigger user;
delete from public.repair_order_transaction_counters;
insert into public.repair_orders (id, customer_id, ro_no) values ('b8000000-0000-0000-0000-000000000005', 'b7000000-0000-0000-0000-000000000001', 'TEST-RO-5');
select is((select transaction_no from public.repair_orders where id = 'b8000000-0000-0000-0000-000000000005'),
  to_char(now() at time zone 'Asia/Manila', 'YYYY') || '-0001', 'the first order of a year is number 0001');
update public.repair_order_transaction_counters set last_no = 9999;
insert into public.repair_orders (id, customer_id, ro_no) values ('b8000000-0000-0000-0000-000000000006', 'b7000000-0000-0000-0000-000000000001', 'TEST-RO-6');
select is((select transaction_no from public.repair_orders where id = 'b8000000-0000-0000-0000-000000000006'),
  to_char(now() at time zone 'Asia/Manila', 'YYYY') || '-10000', 'the count goes on after 9999');

-- 6. Mechanics are set in one call, and Staff can take one off again
select ro_tests.as_system();
insert into public.employees (id, employee_type, first_name, last_name, field_position) values
  ('b6000000-0000-0000-0000-000000000011', 'field', 'Juan', 'Mechanic', 'mechanic'),
  ('b6000000-0000-0000-0000-000000000012', 'field', 'Pedro', 'Helper', 'helper');
select ro_tests.act_as('b5000000-0000-0000-0000-000000000001');

select lives_ok(
  $$ select public.set_repair_order_mechanics('b8000000-0000-0000-0000-000000000001', array['b6000000-0000-0000-0000-000000000011','b6000000-0000-0000-0000-000000000012']::uuid[]) $$,
  'Staff assign two mechanics');
select is((select count(*)::int from public.repair_order_mechanics where repair_order_id = 'b8000000-0000-0000-0000-000000000001' and deleted_at is null), 2,
  'both are assigned');
select lives_ok(
  $$ select public.set_repair_order_mechanics('b8000000-0000-0000-0000-000000000001', array['b6000000-0000-0000-0000-000000000012']::uuid[]) $$,
  'Staff take one off again');
select is((select count(*)::int from public.repair_order_mechanics where repair_order_id = 'b8000000-0000-0000-0000-000000000001' and deleted_at is null), 1,
  'one is left');
select lives_ok(
  $$ select public.set_repair_order_mechanics('b8000000-0000-0000-0000-000000000001', array['b6000000-0000-0000-0000-000000000012','b6000000-0000-0000-0000-000000000012']::uuid[]) $$,
  'asking for the same mechanic twice is fine');
select is((select count(*)::int from public.repair_order_mechanics where repair_order_id = 'b8000000-0000-0000-0000-000000000001' and deleted_at is null), 1,
  'and still gives one row');
select throws_ok(
  $$ select public.set_repair_order_mechanics('b8000000-0000-0000-0000-000000000001', array['b6000000-0000-0000-0000-000000000001']::uuid[]) $$,
  '23514', null, 'an office employee cannot be assigned');

select lives_ok($$ select public.transition_status('repair_order', 'b8000000-0000-0000-0000-000000000001', 'completed') $$, 'Staff complete the order');
select throws_ok(
  $$ select public.set_repair_order_mechanics('b8000000-0000-0000-0000-000000000001', '{}'::uuid[]) $$,
  '23514', null, 'a completed order cannot change its mechanics');

-- 7. Payments cannot be deleted once the order is completed
select ro_tests.as_system();
insert into auth.users (id, email, aud, role) values ('b5000000-0000-0000-0000-000000000002', 'ro-manager@users.ptcebu.local', 'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name) values ('b6000000-0000-0000-0000-000000000002', 'office', 'Mark', 'Manager');
insert into public.profiles (id, employee_id, username, role) values ('b5000000-0000-0000-0000-000000000002', 'b6000000-0000-0000-0000-000000000002', 'ro-manager', 'manager');
insert into public.repair_orders (id, ro_no, customer_id, labor_charge) values ('b8000000-0000-0000-0000-000000000004', 'TEST-RO-4', 'b7000000-0000-0000-0000-000000000001', 1000);
select ro_tests.act_as('b5000000-0000-0000-0000-000000000002');
insert into public.payments (id, repair_order_id, amount) values
  ('b9000000-0000-0000-0000-000000000001', 'b8000000-0000-0000-0000-000000000004', 400),
  ('b9000000-0000-0000-0000-000000000002', 'b8000000-0000-0000-0000-000000000004', 100);

select lives_ok($$ update public.payments set deleted_at = now() where id = 'b9000000-0000-0000-0000-000000000002' $$,
  'a payment on a pending order can be deleted');
select is((select payment_status::text from public.repair_orders where id = 'b8000000-0000-0000-0000-000000000004'), 'partial',
  'the payment status follows the remaining payments');

select throws_ok($$ select public.transition_status('repair_order', 'b8000000-0000-0000-0000-000000000004', 'completed') $$,
  '23514', 'A repair order can only be completed once it is fully paid.', 'an order with a balance cannot be completed');
select lives_ok($$ insert into public.payments (repair_order_id, amount) values ('b8000000-0000-0000-0000-000000000004', 600) $$,
  'the rest is paid');
select is((select payment_status::text from public.repair_orders where id = 'b8000000-0000-0000-0000-000000000004'), 'paid',
  'and the order becomes Paid');
select throws_ok($$ insert into public.payments (repair_order_id, amount) values ('b8000000-0000-0000-0000-000000000004', 1) $$,
  '23514', 'This repair order has no balance left to pay.', 'no payment can be added when the balance is 0');
select lives_ok($$ select public.transition_status('repair_order', 'b8000000-0000-0000-0000-000000000004', 'completed') $$, 'a fully paid order is completed');
select throws_ok($$ update public.payments set deleted_at = now() where id = 'b9000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'a payment on a completed order cannot be deleted');

select throws_ok($$ select public.transition_status('repair_order', 'b8000000-0000-0000-0000-000000000004', 'pending') $$,
  '23514', 'A completed or cancelled repair order cannot be reopened', 'a Manager cannot reopen a completed order');
select is((select status::text from public.repair_orders where id = 'b8000000-0000-0000-0000-000000000004'), 'completed', 'it stays completed');
select throws_ok($$ update public.payments set deleted_at = now() where id = 'b9000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'so its payment stays locked for good');
select ro_tests.act_as('b5000000-0000-0000-0000-000000000001');


select ro_tests.as_system();
select * from finish();
rollback;
