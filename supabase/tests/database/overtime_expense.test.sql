-- pgTAP tests for overtime entered as an expense: the amount (daily rate / 8 x hours x 1.25), who may enter and see it,
-- that nothing else can change it, and that profit subtracts it once. Everything is rolled back.

begin;
select * from no_plan();

create schema ot_tests;
create function ot_tests.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;
create function ot_tests.as_system() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
grant usage on schema ot_tests to authenticated;
grant execute on all functions in schema ot_tests to authenticated;

insert into auth.users (id, email, aud, role) values
  ('d5000000-0000-0000-0000-000000000001', 'ot-service@users.ptcebu.local', 'authenticated', 'authenticated'),
  ('d5000000-0000-0000-0000-000000000002', 'ot-manager@users.ptcebu.local', 'authenticated', 'authenticated'),
  ('d5000000-0000-0000-0000-000000000003', 'ot-staff@users.ptcebu.local',   'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name) values
  ('d6000000-0000-0000-0000-000000000001', 'office', 'Sara', 'Service'),
  ('d6000000-0000-0000-0000-000000000002', 'office', 'Mara', 'Manager'),
  ('d6000000-0000-0000-0000-000000000003', 'office', 'Stan', 'Staff');
insert into public.profiles (id, employee_id, username, role) values
  ('d5000000-0000-0000-0000-000000000001', 'd6000000-0000-0000-0000-000000000001', 'ot-service', 'service_admin'),
  ('d5000000-0000-0000-0000-000000000002', 'd6000000-0000-0000-0000-000000000002', 'ot-manager', 'manager'),
  ('d5000000-0000-0000-0000-000000000003', 'd6000000-0000-0000-0000-000000000003', 'ot-staff', 'staff');
insert into public.employees (id, employee_type, first_name, last_name, field_position, daily_rate) values
  ('d6000000-0000-0000-0000-000000000011', 'field', 'Rey', 'Rated', 'mechanic', 650),
  ('d6000000-0000-0000-0000-000000000012', 'field', 'Nina', 'Norate', 'helper', null);
insert into public.customers (id, name) values ('d7000000-0000-0000-0000-000000000001', 'OT Test Customer');
insert into public.repair_orders (id, customer_id, ro_no, ro_date, labor_charge, mechanic_overtime) values
  ('d8000000-0000-0000-0000-000000000001', 'd7000000-0000-0000-0000-000000000001', 'OT-RO-1', '1990-05-05', 10000, 100);

select ot_tests.act_as('d5000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.save_overtime_expense('1990-05-05', 'd6000000-0000-0000-0000-000000000011', 2, 'd8000000-0000-0000-0000-000000000001') $$,
  'Service Admin enters overtime');
select is((select amount from public.expenses where mechanic_id = 'd6000000-0000-0000-0000-000000000011'), 203.13,
  '650 / 8 x 2 x 1.25 = 203.13');
select is((select daily_rate from public.expense_overtime where expense_id in (select id from public.expenses where mechanic_id = 'd6000000-0000-0000-0000-000000000011')), 650.00, 'the rate used is kept');
select throws_ok($$ select public.save_overtime_expense('1990-05-05', 'd6000000-0000-0000-0000-000000000012', 2) $$,
  'P0001', 'This mechanic has no daily rate', 'a mechanic with no rate is refused');
select throws_ok($$ select public.save_overtime_expense('1990-05-05', 'd6000000-0000-0000-0000-000000000011', 25) $$,
  '22023', null, 'more than 24 hours is refused');
select throws_ok($$ update public.expenses set amount = 999 where mechanic_id is not null $$, '42501', null, 'the amount cannot be typed over');
select throws_ok($$ update public.expense_overtime set hours = 20 $$, '42501', null, 'nor the hours changed directly');
select throws_ok($$ insert into public.expenses (category, amount) values ('overtime', 50) $$, '42501', null, 'an overtime expense cannot be added directly');

-- One overtime record per mechanic on a repair order.
select throws_ok($$ select public.save_overtime_expense('1990-05-06', 'd6000000-0000-0000-0000-000000000011', 1, 'd8000000-0000-0000-0000-000000000001') $$,
  '23505', 'This mechanic already has overtime on this repair order', 'a second record for the same mechanic and order is refused');
select lives_ok($$ select public.save_overtime_expense('1990-05-06', 'd6000000-0000-0000-0000-000000000011', 1) $$,
  'shop overhead has no order, so no limit');
select ot_tests.as_system();
update public.expenses set deleted_at = now() where mechanic_id = 'd6000000-0000-0000-0000-000000000011' and repair_order_id is null;
select ot_tests.act_as('d5000000-0000-0000-0000-000000000001');
select is((select mechanic_name from public.v_expense_list where repair_order_id = 'd8000000-0000-0000-0000-000000000001'), 'Rey Rated',
  'the Expenses list names the mechanic');

-- A raise does not change the saved overtime; editing the hours keeps the rate.
select ot_tests.as_system();
update public.employees set daily_rate = 800 where id = 'd6000000-0000-0000-0000-000000000011';
select ot_tests.act_as('d5000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.save_overtime_expense('1990-05-05', 'd6000000-0000-0000-0000-000000000011', 4,
    'd8000000-0000-0000-0000-000000000001', null, (select id from public.expenses where mechanic_id = 'd6000000-0000-0000-0000-000000000011' and repair_order_id is not null)) $$,
  'the hours can be corrected');
select is((select amount from public.expenses where mechanic_id = 'd6000000-0000-0000-0000-000000000011' and repair_order_id is not null), 406.25, 'at the old rate: 650 / 8 x 4 x 1.25');

select ot_tests.act_as('d5000000-0000-0000-0000-000000000002');
select throws_ok($$ select public.save_overtime_expense('1990-05-05', 'd6000000-0000-0000-0000-000000000011', 1) $$,
  '42501', null, 'a Manager cannot enter overtime');
select is((select amount from public.expenses where mechanic_id = 'd6000000-0000-0000-0000-000000000011' and repair_order_id is not null), 406.25, 'a Manager sees the amount');
select is((select count(*)::int from public.expense_overtime), 0, 'but not the hours or rate');
select is((select count(*)::int from public.audit_logs where table_name = 'expense_overtime'), 0, 'not even in the log');
select throws_ok($$ update public.expenses set amount = 1 where mechanic_id = 'd6000000-0000-0000-0000-000000000011' and repair_order_id is not null $$, '42501', null, 'a Manager cannot change the amount');
-- An order's expense is completed only once the order is fully paid.
select ot_tests.as_system();
insert into public.payments (repair_order_id, amount) values ('d8000000-0000-0000-0000-000000000001', 10000);
select ot_tests.act_as('d5000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.transition_status('expense', (select id from public.expenses where mechanic_id = 'd6000000-0000-0000-0000-000000000011' and repair_order_id is not null), 'completed') $$,
  'a Manager can complete it');

select is((select mechanic_overtime from public.v_repair_order_totals where repair_order_id = 'd8000000-0000-0000-0000-000000000001'), 506.25,
  'the order shows the old typed overtime plus the expense');
select is((select actual_expense from public.v_repair_order_totals where repair_order_id = 'd8000000-0000-0000-0000-000000000001'), 0::numeric,
  'the overtime is not also an actual expense');
select is((select profit from public.v_repair_order_totals where repair_order_id = 'd8000000-0000-0000-0000-000000000001'), 9493.75,
  'so profit subtracts it once');

select ot_tests.as_system();
alter table public.repair_orders disable trigger user;
update public.repair_orders set status = 'completed' where id = 'd8000000-0000-0000-0000-000000000001';
alter table public.repair_orders enable trigger user;
select ot_tests.act_as('d5000000-0000-0000-0000-000000000002');
select is((select mechanic_overtime from public.v_monthly_pnl where month = '1990-05-01'), 506.25, 'the monthly report shows it as overtime');
select is((select profit from public.v_monthly_pnl where month = '1990-05-01'), 9493.75, 'and subtracts it once');

select ot_tests.act_as('d5000000-0000-0000-0000-000000000003');
select throws_ok($$ select public.save_overtime_expense('1990-05-05', 'd6000000-0000-0000-0000-000000000011', 1) $$,
  '42501', null, 'Staff cannot enter overtime');

select ot_tests.as_system();
select * from finish();
rollback;
