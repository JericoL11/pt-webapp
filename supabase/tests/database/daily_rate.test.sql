-- pgTAP tests for the automatic daily rate expense. Everything is rolled back.

begin;
select * from no_plan();

create schema dr_tests;
create function dr_tests.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;
create function dr_tests.as_system() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
grant usage on schema dr_tests to authenticated;
grant execute on all functions in schema dr_tests to authenticated;

insert into auth.users (id, email, aud, role) values
  ('e5000000-0000-0000-0000-000000000001', 'dr-manager@users.ptcebu.local', 'authenticated', 'authenticated'),
  ('e5000000-0000-0000-0000-000000000002', 'dr-staff@users.ptcebu.local',   'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name) values
  ('e6000000-0000-0000-0000-000000000001', 'office', 'Mara', 'Manager'),
  ('e6000000-0000-0000-0000-000000000002', 'office', 'Stan', 'Staff');
insert into public.profiles (id, employee_id, username, role) values
  ('e5000000-0000-0000-0000-000000000001', 'e6000000-0000-0000-0000-000000000001', 'dr-manager', 'manager'),
  ('e5000000-0000-0000-0000-000000000002', 'e6000000-0000-0000-0000-000000000002', 'dr-staff', 'staff');
insert into public.employees (id, employee_type, first_name, last_name, field_position, daily_rate) values
  ('e6000000-0000-0000-0000-000000000011', 'field', 'Dario', 'Rated', 'mechanic', 800),
  ('e6000000-0000-0000-0000-000000000012', 'field', 'Nora', 'Norate', 'helper', null);
insert into public.customers (id, name) values ('e7000000-0000-0000-0000-000000000001', 'DR Test Customer');
insert into public.repair_orders (id, customer_id, ro_no, ro_date, labor_charge) values
  ('e8000000-0000-0000-0000-000000000001', 'e7000000-0000-0000-0000-000000000001', 'DR-RO-1', '1991-05-05', 10000),
  ('e8000000-0000-0000-0000-000000000002', 'e7000000-0000-0000-0000-000000000001', 'DR-RO-2', '1991-05-05', 10000),
  ('e8000000-0000-0000-0000-000000000003', 'e7000000-0000-0000-0000-000000000001', 'DR-RO-3', '1991-05-05', 10000);

-- The amount of the live share of an order, and its expense id.
create function dr_tests.share(p_ro int) returns numeric language sql security definer as $$
  select amount from public.expenses where category = 'daily_rate' and deleted_at is null and status <> 'cancelled'
    and repair_order_id = ('e8000000-0000-0000-0000-00000000000' || p_ro)::uuid $$;
create function dr_tests.overhead() returns numeric language sql security definer as $$
  select sum(amount) from public.expenses where category = 'daily_rate' and deleted_at is null and status <> 'cancelled'
    and repair_order_id is null and mechanic_id = 'e6000000-0000-0000-0000-000000000011' and expense_date = '1991-05-05' $$;
create function dr_tests.id_of(p_ro int) returns uuid language sql security definer as $$
  select id from public.expenses where category = 'daily_rate' and deleted_at is null
    and repair_order_id = ('e8000000-0000-0000-0000-00000000000' || p_ro)::uuid $$;
grant execute on all functions in schema dr_tests to authenticated;

select dr_tests.act_as('e5000000-0000-0000-0000-000000000001');
insert into public.schedule_tasks (id, employee_id, task_date, start_time, end_time, repair_order_id, title) values
  ('e9000000-0000-0000-0000-000000000001', 'e6000000-0000-0000-0000-000000000011', '1991-05-05', '08:00', '14:00', 'e8000000-0000-0000-0000-000000000001', 'one');
select is(dr_tests.share(1), 600.00, 'one order pays for its 6 of 8 hours');
select is((select amount from public.expenses where category = 'daily_rate' and deleted_at is null and repair_order_id is null
            and mechanic_id = 'e6000000-0000-0000-0000-000000000011' and expense_date = '1991-05-05'), 200.00, 'the 2 unused hours are shop overhead');
insert into public.schedule_tasks (id, employee_id, task_date, repair_order_id, title) values
  ('e9000000-0000-0000-0000-000000000002', 'e6000000-0000-0000-0000-000000000011', '1991-05-05', 'e8000000-0000-0000-0000-000000000002', 'two');
select is(array[dr_tests.share(1), dr_tests.share(2)], array[400.00, 400.00], 'split equally while hours are missing');
update public.schedule_tasks set start_time = '14:00', end_time = '16:00' where id = 'e9000000-0000-0000-0000-000000000002';
select is(array[dr_tests.share(1), dr_tests.share(2)], array[600.00, 200.00], '6 and 2 hours');
select is(dr_tests.overhead(), null, 'a full 8 hours leaves no overhead');
select lives_ok($$ select public.set_daily_rate_hours(dr_tests.id_of(1), 4) $$, 'a Manager corrects the hours');
select is(array[dr_tests.share(1), dr_tests.share(2)], array[400.00, 200.00], 'under 8 hours each order pays for its own');
select is(dr_tests.overhead(), 200.00, 'and the rest is overhead');
select public.set_daily_rate_hours(dr_tests.id_of(1), null);
select is(dr_tests.share(1), 600.00, 'blank goes back to the hours of the tasks');

select throws_ok($$ update public.expenses set amount = 1 where id = dr_tests.id_of(1) $$, '42501', null, 'the amount cannot be typed');
select throws_ok($$ update public.expenses set deleted_at = now() where id = dr_tests.id_of(1) $$, '42501', null, 'nor deleted');
select throws_ok($$ insert into public.expenses (category, amount) values ('daily_rate', 5) $$, '42501', null, 'nor added by hand');

insert into public.schedule_tasks (employee_id, task_date, repair_order_id, title) values
  ('e6000000-0000-0000-0000-000000000012', '1991-05-05', 'e8000000-0000-0000-0000-000000000001', 'no rate');
select is((select count(*)::int from public.expenses where mechanic_id = 'e6000000-0000-0000-0000-000000000012'), 0, 'no rate, no expense');
select is((select has_rate from public.daily_rate_notes(array['e6000000-0000-0000-0000-000000000012']::uuid[], '1991-05-05')), false, 'and the app is told');

-- A completed share never changes.
select dr_tests.as_system();
insert into public.payments (repair_order_id, amount) values ('e8000000-0000-0000-0000-000000000001', 10000);
select dr_tests.act_as('e5000000-0000-0000-0000-000000000001');
select public.transition_status('expense', dr_tests.id_of(1), 'completed');
insert into public.schedule_tasks (id, employee_id, task_date, start_time, end_time, repair_order_id, title) values
  ('e9000000-0000-0000-0000-000000000003', 'e6000000-0000-0000-0000-000000000011', '1991-05-05', '16:00', '18:00', 'e8000000-0000-0000-0000-000000000003', 'three');
select is(array[dr_tests.share(1), dr_tests.share(2), dr_tests.share(3)], array[600.00, 100.00, 100.00], 'the rest is shared by the pending ones');
select is(dr_tests.overhead(), null, 'more than 8 hours, nothing unused');

select public.transition_status('schedule_task', 'e9000000-0000-0000-0000-000000000003', 'cancelled', 'not needed');
select is(dr_tests.share(3), null, 'a cancelled task takes its share away');
select is(dr_tests.share(2), 200.00, 'and gives it back');

select public.transition_status('repair_order', 'e8000000-0000-0000-0000-000000000002', 'cancelled', 'customer left');
select is(dr_tests.share(2), null, 'a cancelled order has no share');
select is(dr_tests.share(1), 600.00, 'the completed one stays');

select dr_tests.act_as('e5000000-0000-0000-0000-000000000002');
select is((select count(*)::int from public.expenses where category = 'daily_rate'), 0, 'Staff see no daily rate');
select is((select count(*)::int from public.expense_daily_rate), 0, 'nor its working');
select throws_ok($$ select public.set_daily_rate_hours(gen_random_uuid(), 1) $$, '42501', null, 'Staff cannot set hours');

-- Deleting an order removes its share too.
select dr_tests.as_system();
select dr_tests.act_as('e5000000-0000-0000-0000-000000000001');
insert into public.schedule_tasks (employee_id, task_date, repair_order_id, title) values
  ('e6000000-0000-0000-0000-000000000011', '1991-06-06', 'e8000000-0000-0000-0000-000000000003', 'later');
select is(dr_tests.share(3), 800.00, 'another day without hours takes the full rate');
select lives_ok($$ update public.repair_orders set deleted_at = now() where id = 'e8000000-0000-0000-0000-000000000003' $$, 'the order can still be deleted');
select is(dr_tests.share(3), null, 'and its share is gone');

select dr_tests.as_system();
select * from finish();
rollback;
