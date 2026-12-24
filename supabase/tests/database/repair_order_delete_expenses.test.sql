-- pgTAP tests: deleting a repair order also removes its expenses and its scheduled tasks; cancelling it does not remove them.
-- Run on a local database: `npx supabase test db`. Everything is rolled back.

begin;
select * from no_plan();

create schema ex_tests;
create function ex_tests.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;
create function ex_tests.as_system() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
grant usage on schema ex_tests to authenticated;
grant execute on all functions in schema ex_tests to authenticated;

insert into auth.users (id, email, aud, role) values ('e5000000-0000-0000-0000-000000000001', 'ex-manager@users.ptcebu.local', 'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name) values ('e6000000-0000-0000-0000-000000000001', 'office', 'Mia', 'Manager');
insert into public.profiles (id, employee_id, username, role) values ('e5000000-0000-0000-0000-000000000001', 'e6000000-0000-0000-0000-000000000001', 'ex-manager', 'manager');

insert into public.customers (id, name) values ('ea000000-0000-0000-0000-000000000001', 'Expense cascade customer');
insert into public.repair_orders (id, ro_no, customer_id, labor_charge, mobilization, miscellaneous) values
  ('eb000000-0000-0000-0000-000000000001', 'T-0001', 'ea000000-0000-0000-0000-000000000001', 0, 0, 0),
  ('eb000000-0000-0000-0000-000000000002', 'T-0002', 'ea000000-0000-0000-0000-000000000001', 0, 0, 0);
insert into public.expenses (id, repair_order_id, category, description, amount) values
  ('ec000000-0000-0000-0000-000000000001', 'eb000000-0000-0000-0000-000000000001', 'parts', 'Pending on order 1', 100),
  ('ec000000-0000-0000-0000-000000000002', 'eb000000-0000-0000-0000-000000000001', 'fuel',  'Completed on order 1', 50),
  ('ec000000-0000-0000-0000-000000000003', 'eb000000-0000-0000-0000-000000000002', 'parts', 'Pending on order 2', 70),
  ('ec000000-0000-0000-0000-000000000004', null,                                   'other', 'Shop overhead', 30);
insert into public.employees (id, employee_type, first_name, last_name, field_position) values ('e6000000-0000-0000-0000-000000000002', 'field', 'Juan', 'Mechanic', 'mechanic');
insert into public.schedule_tasks (id, task_date, employee_id, repair_order_id, title) values
  ('ed000000-0000-0000-0000-000000000001', current_date, 'e6000000-0000-0000-0000-000000000002', 'eb000000-0000-0000-0000-000000000001', 'Pending task on order 1'),
  ('ed000000-0000-0000-0000-000000000002', current_date, 'e6000000-0000-0000-0000-000000000002', 'eb000000-0000-0000-0000-000000000001', 'Done task on order 1'),
  ('ed000000-0000-0000-0000-000000000003', current_date, 'e6000000-0000-0000-0000-000000000002', 'eb000000-0000-0000-0000-000000000002', 'Task on order 2'),
  ('ed000000-0000-0000-0000-000000000004', current_date, 'e6000000-0000-0000-0000-000000000002', null, 'Task for no order');
select ex_tests.act_as('e5000000-0000-0000-0000-000000000001');
select public.transition_status('expense', 'ec000000-0000-0000-0000-000000000002', 'completed');
select public.transition_status('schedule_task', 'ed000000-0000-0000-0000-000000000002', 'completed', 'Done');

-- Cancelling an order leaves its expenses alone
select public.transition_status('repair_order', 'eb000000-0000-0000-0000-000000000002', 'cancelled', 'Customer changed their mind');
select is((select count(*)::int from public.expenses where repair_order_id = 'eb000000-0000-0000-0000-000000000002' and deleted_at is null), 1,
  'cancelling an order keeps its expenses');

select is((select count(*)::int from public.schedule_tasks where repair_order_id = 'eb000000-0000-0000-0000-000000000002' and deleted_at is null), 1,
  'cancelling an order keeps its tasks (as cancelled)');

-- Deleting an order removes every expense of it, whatever its status, and only those
update public.repair_orders set deleted_at = now() where id = 'eb000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.expenses where repair_order_id = 'eb000000-0000-0000-0000-000000000001' and deleted_at is null), 0,
  'deleting an order removes its pending and completed expenses');
select is((select count(*)::int from public.expenses where repair_order_id = 'eb000000-0000-0000-0000-000000000001'), 2,
  'the expenses stay in the records (soft delete)');
select is((select count(*)::int from public.expenses where id in ('ec000000-0000-0000-0000-000000000003', 'ec000000-0000-0000-0000-000000000004') and deleted_at is null), 2,
  'expenses of other orders and shop overhead are untouched');
select is((select count(*)::int from public.audit_logs where table_name = 'expenses' and record_id = 'ec000000-0000-0000-0000-000000000001' and action = 'delete'), 1,
  'the expense History records the removal');
select is((select status::text from public.expenses where id = 'ec000000-0000-0000-0000-000000000002'), 'completed',
  'a completed expense keeps its status');

select is((select count(*)::int from public.schedule_tasks where repair_order_id = 'eb000000-0000-0000-0000-000000000001' and deleted_at is null), 0,
  'deleting an order removes its pending and completed tasks');
select is((select count(*)::int from public.schedule_tasks where repair_order_id = 'eb000000-0000-0000-0000-000000000001'), 2,
  'the tasks stay in the records (soft delete)');
select is((select count(*)::int from public.schedule_tasks where id in ('ed000000-0000-0000-0000-000000000003', 'ed000000-0000-0000-0000-000000000004') and deleted_at is null), 2,
  'tasks of other orders and tasks without an order are untouched');
select is((select count(*)::int from public.audit_logs where table_name = 'schedule_tasks' and record_id = 'ed000000-0000-0000-0000-000000000001' and action = 'delete'), 1,
  'the task History records the removal');

select * from finish();
