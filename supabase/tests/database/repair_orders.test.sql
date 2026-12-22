-- pgTAP tests for Repair Orders: automatic RO numbers. The workflow, payment and mechanic rules are in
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

-- 1. A repair order added without a number gets RO-#### from the database
select lives_ok(
  $$ insert into public.repair_orders (id, customer_id) values ('b8000000-0000-0000-0000-000000000001', 'b7000000-0000-0000-0000-000000000001') $$,
  'Staff add a repair order without typing a number');
select matches(
  (select ro_no from public.repair_orders where id = 'b8000000-0000-0000-0000-000000000001'),
  '^RO-\d{4,}$', 'the number looks like RO-0001');

-- 2. The next one gets a different, higher number
select lives_ok(
  $$ insert into public.repair_orders (id, customer_id) values ('b8000000-0000-0000-0000-000000000002', 'b7000000-0000-0000-0000-000000000001') $$,
  'a second repair order can be added');
select ok(
  (select substring(b.ro_no from 4)::bigint > substring(a.ro_no from 4)::bigint
     from public.repair_orders a, public.repair_orders b
    where a.id = 'b8000000-0000-0000-0000-000000000001' and b.id = 'b8000000-0000-0000-0000-000000000002'),
  'the second number is higher than the first');

-- 3. A number typed on purpose (an old order from the Excel files) is kept
select lives_ok(
  $$ insert into public.repair_orders (id, customer_id, ro_no) values ('b8000000-0000-0000-0000-000000000003', 'b7000000-0000-0000-0000-000000000001', 'RO-9001') $$,
  'an order with its own number is accepted');
select is((select ro_no from public.repair_orders where id = 'b8000000-0000-0000-0000-000000000003'), 'RO-9001',
  'its own number is kept');

-- 4. The number cannot be changed afterwards
select throws_ok(
  $$ update public.repair_orders set ro_no = 'RO-5555' where id = 'b8000000-0000-0000-0000-000000000001' $$,
  null, null, 'the RO number cannot be changed');

-- 5. Mechanics are set in one call, and Staff can take one off again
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

-- 6. Payments cannot be deleted once the order is completed
select ro_tests.as_system();
insert into auth.users (id, email, aud, role) values ('b5000000-0000-0000-0000-000000000002', 'ro-manager@users.ptcebu.local', 'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name) values ('b6000000-0000-0000-0000-000000000002', 'office', 'Mark', 'Manager');
insert into public.profiles (id, employee_id, username, role) values ('b5000000-0000-0000-0000-000000000002', 'b6000000-0000-0000-0000-000000000002', 'ro-manager', 'manager');
insert into public.repair_orders (id, customer_id, labor_charge) values ('b8000000-0000-0000-0000-000000000004', 'b7000000-0000-0000-0000-000000000001', 1000);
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

-- 7. The sequence is not readable by users
select throws_ok($$ select nextval('public.repair_order_seq') $$, '42501', null, 'users cannot draw numbers from the sequence');

select ro_tests.as_system();
select * from finish();
rollback;
