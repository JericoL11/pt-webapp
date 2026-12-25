-- pgTAP tests for the list views behind the Repair orders and Expenses pages (v_repair_order_list, v_expense_list):
-- what the search text holds, soft-deleted rows left out, and each caller's own RLS (Staff see only their own expenses).
-- Run on a local database: `npx supabase test db`. Everything is rolled back. Checks look only at this file's rows,
-- so they pass whatever else the database holds.

begin;
select * from no_plan();

create schema lv_tests;

create function lv_tests.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

create function lv_tests.as_system() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

grant usage on schema lv_tests to authenticated;
grant execute on all functions in schema lv_tests to authenticated;

insert into auth.users (id, email, aud, role) values
  ('c5000000-0000-0000-0000-000000000001', 'lv-staff1@users.ptcebu.local', 'authenticated', 'authenticated'),
  ('c5000000-0000-0000-0000-000000000002', 'lv-staff2@users.ptcebu.local', 'authenticated', 'authenticated'),
  ('c5000000-0000-0000-0000-000000000003', 'lv-manager@users.ptcebu.local', 'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name) values
  ('c6000000-0000-0000-0000-000000000001', 'office', 'Lia', 'Staffone'),
  ('c6000000-0000-0000-0000-000000000002', 'office', 'Leo', 'Stafftwo'),
  ('c6000000-0000-0000-0000-000000000003', 'office', 'Mara', 'Manager');
insert into public.profiles (id, employee_id, username, role) values
  ('c5000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 'lv-staff1', 'staff'),
  ('c5000000-0000-0000-0000-000000000002', 'c6000000-0000-0000-0000-000000000002', 'lv-staff2', 'staff'),
  ('c5000000-0000-0000-0000-000000000003', 'c6000000-0000-0000-0000-000000000003', 'lv-manager', 'manager');
insert into public.customers (id, name) values ('c7000000-0000-0000-0000-000000000001', 'Listview Haulers');
insert into public.vehicles (id, customer_id, plate_no, chassis_no) values
  ('c9000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-000000000001', 'LVP 4821', 'CHS-LV-77');
insert into public.repair_orders (id, customer_id, vehicle_id, ro_no, doc_no, is_warranty) values
  ('c8000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-000000000001', 'c9000000-0000-0000-0000-000000000001', 'LV-RO-1', 'DOC-LV-9', true),
  ('c8000000-0000-0000-0000-000000000002', 'c7000000-0000-0000-0000-000000000001', null, 'LV-RO-2', null, false);
insert into public.expenses (id, category, amount, description, repair_order_id, created_by) values
  ('ca000000-0000-0000-0000-000000000001', 'outsourced', 500, 'Listview welding', 'c8000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001'),
  ('ca000000-0000-0000-0000-000000000002', 'fuel', 300, 'Listview diesel', null, 'c5000000-0000-0000-0000-000000000002'),
  ('ca000000-0000-0000-0000-000000000003', 'overtime', 250, 'Listview late shift', 'c8000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000003');

-- 1. Repair orders: one row per live order, with every searchable word in lower case
select lv_tests.act_as('c5000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.v_repair_order_list where id in ('c8000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000002')), 2,
  'Staff see both test orders in the list view');
select is((select vehicle_label from public.v_repair_order_list where id = 'c8000000-0000-0000-0000-000000000001'), 'LVP 4821',
  'the vehicle label is the plate');
select is((select chassis_no from public.v_repair_order_list where id = 'c8000000-0000-0000-0000-000000000001'), 'CHS-LV-77',
  'the chassis number is shown, even when the unit has a plate');
select is((select customer_name from public.v_repair_order_list where id = 'c8000000-0000-0000-0000-000000000001'), 'Listview Haulers',
  'the customer name is shown');
select ok((select search_text from public.v_repair_order_list where id = 'c8000000-0000-0000-0000-000000000001')
  like all (array['%lv-ro-1%', '%doc-lv-9%', to_char(now() at time zone 'Asia/Manila', '"%"YYYY"-%"'), '%listview haulers%', '%lvp 4821%', '%chs-lv-77%', '%pending%', '%unpaid%', '%warranty%']),
  'the search text holds the RO, transaction and document numbers, customer, plate, chassis, status, payment and warranty');
select ok((select search_text from public.v_repair_order_list where id = 'c8000000-0000-0000-0000-000000000002') not like '%warranty%',
  'an order that is not under warranty does not match "warranty"');

-- 2. A soft-deleted order leaves the list
select lv_tests.as_system();
update public.repair_orders set deleted_at = now() where id = 'c8000000-0000-0000-0000-000000000002';
select lv_tests.act_as('c5000000-0000-0000-0000-000000000003');
select is((select count(*)::int from public.v_repair_order_list where id = 'c8000000-0000-0000-0000-000000000002'), 0,
  'a deleted order is not in the list view, even for back office');

-- 3. Expenses: Staff see only their own, back office see all, with the entered-by name and the order number
select lv_tests.act_as('c5000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.v_expense_list where id in ('ca000000-0000-0000-0000-000000000001', 'ca000000-0000-0000-0000-000000000002')), 1,
  'Staff see only their own expense in the list view');
select lv_tests.act_as('c5000000-0000-0000-0000-000000000003');
select is((select count(*)::int from public.v_expense_list where id in ('ca000000-0000-0000-0000-000000000001', 'ca000000-0000-0000-0000-000000000002')), 2,
  'a Manager sees both expenses');
select is((select ro_no || ' / ' || entered_by || ' / ' || category_label from public.v_expense_list where id = 'ca000000-0000-0000-0000-000000000001'),
  'LV-RO-1 / Lia Staffone / Outsourced work', 'an expense shows its order, who entered it and the category word');
select ok((select search_text from public.v_expense_list where id = 'ca000000-0000-0000-0000-000000000002')
  like all (array['%listview diesel%', '%fuel%', '%overhead%', '%leo stafftwo%', '%pending%']),
  'the search text holds the description, category, "overhead", who entered it and the status');

select is((select category_label from public.v_expense_list where id = 'ca000000-0000-0000-0000-000000000003'), 'Overtime',
  'an overtime expense shows its category word');
select ok((select search_text from public.v_expense_list where id = 'ca000000-0000-0000-0000-000000000003') like '%overtime%',
  'and a search for overtime finds it');

-- 4. Signed-out visitors cannot read either view
select lv_tests.as_system();
set local role anon;
select throws_ok($$ select 1 from public.v_repair_order_list limit 1 $$, '42501', null, 'anon cannot read the repair order list view');
select throws_ok($$ select 1 from public.v_expense_list limit 1 $$, '42501', null, 'anon cannot read the expense list view');

select * from finish();
rollback;
