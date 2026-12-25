-- pgTAP tests: the customer of a task. Run on a local database: `npx supabase test db`. Everything is rolled back.
begin;
select plan(3);

insert into public.employees (id, employee_type, first_name, last_name) values
  ('c6000000-0000-0000-0000-000000000001', 'office', 'Tess', 'Customer');
insert into public.customers (id, name) values ('c7000000-0000-0000-0000-000000000001', 'Task Customer Co');
insert into public.repair_orders (id, ro_no, customer_id) values ('c8000000-0000-0000-0000-000000000001', 'RO-TASKCUSTOMER', 'c7000000-0000-0000-0000-000000000001');

select lives_ok(
  $$insert into public.schedule_tasks (task_date, employee_id, title, customer_id)
    values ('2030-01-01', 'c6000000-0000-0000-0000-000000000001', 'Site visit', 'c7000000-0000-0000-0000-000000000001')$$,
  'a simple schedule can name a customer');
select lives_ok(
  $$insert into public.schedule_tasks (task_date, employee_id, title)
    values ('2030-01-01', 'c6000000-0000-0000-0000-000000000001', 'Meeting')$$,
  'the customer is optional');
select throws_ok(
  $$insert into public.schedule_tasks (task_date, employee_id, title, customer_id, repair_order_id)
    values ('2030-01-01', 'c6000000-0000-0000-0000-000000000001', 'Repair', 'c7000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'a repair order task has no customer of its own');

select * from finish();
rollback;
