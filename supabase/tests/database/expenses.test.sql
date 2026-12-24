-- pgTAP tests for Expenses: Service Admin editing, and the attachments (table, limit, storage rules, history).
-- The expense workflow and Staff visibility are in security_and_workflow.test.sql.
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

create function ex_tests.rows_affected(p_sql text) returns bigint language plpgsql as $$
declare n bigint;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end $$;

grant usage on schema ex_tests to authenticated;
grant execute on all functions in schema ex_tests to authenticated;

insert into auth.users (id, email, aud, role) values
  ('c5000000-0000-0000-0000-000000000001', 'ex-staff@users.ptcebu.local',   'authenticated', 'authenticated'),
  ('c5000000-0000-0000-0000-000000000002', 'ex-staff2@users.ptcebu.local',  'authenticated', 'authenticated'),
  ('c5000000-0000-0000-0000-000000000003', 'ex-service@users.ptcebu.local', 'authenticated', 'authenticated'),
  ('c5000000-0000-0000-0000-000000000004', 'ex-manager@users.ptcebu.local', 'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name) values
  ('c6000000-0000-0000-0000-000000000001', 'office', 'Stan',  'Staff'),
  ('c6000000-0000-0000-0000-000000000002', 'office', 'Sue',   'Staff'),
  ('c6000000-0000-0000-0000-000000000003', 'office', 'Sam',   'Service'),
  ('c6000000-0000-0000-0000-000000000004', 'office', 'Mia',   'Manager');
insert into public.profiles (id, employee_id, username, role) values
  ('c5000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 'ex-staff',   'staff'),
  ('c5000000-0000-0000-0000-000000000002', 'c6000000-0000-0000-0000-000000000002', 'ex-staff2',  'staff'),
  ('c5000000-0000-0000-0000-000000000003', 'c6000000-0000-0000-0000-000000000003', 'ex-service', 'service_admin'),
  ('c5000000-0000-0000-0000-000000000004', 'c6000000-0000-0000-0000-000000000004', 'ex-manager', 'manager');

-- Stan (staff) adds an expense.
select ex_tests.act_as('c5000000-0000-0000-0000-000000000001');
insert into public.expenses (id, category, amount, description) values
  ('c8000000-0000-0000-0000-000000000001', 'parts', 500, 'Hydraulic hose');

-- 1. Service Admin may edit a pending expense; Staff may not
select ex_tests.as_system();
select ex_tests.act_as('c5000000-0000-0000-0000-000000000003');
select is(ex_tests.rows_affected($$ update public.expenses set amount = 550 where id = 'c8000000-0000-0000-0000-000000000001' $$),
  1::bigint, 'service admin can edit a pending expense');
select ex_tests.as_system();
select ex_tests.act_as('c5000000-0000-0000-0000-000000000001');
select is(ex_tests.rows_affected($$ update public.expenses set amount = 1 where id = 'c8000000-0000-0000-0000-000000000001' $$),
  0::bigint, 'staff still cannot edit an expense');

-- 2. Staff add attachments to their own pending expense
select lives_ok($$ insert into public.expense_attachments (id, expense_id, storage_path, file_name, content_type, size_bytes)
  values ('c9000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001',
          'c8000000-0000-0000-0000-000000000001/a1.jpg', 'receipt.jpg', 'image/jpeg', 250000) $$,
  'staff add an attachment to their own pending expense');
select throws_ok($$ insert into public.expense_attachments (expense_id, storage_path, file_name, content_type, size_bytes)
  values ('c8000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001/a2.gif', 'x.gif', 'image/gif', 1000) $$,
  '23514', null, 'a GIF is refused');
select throws_ok($$ insert into public.expense_attachments (expense_id, storage_path, file_name, content_type, size_bytes)
  values ('c8000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001/a3.pdf', 'big.pdf', 'application/pdf', 6000000) $$,
  '23514', null, 'a file over 5 MB is refused');
select throws_ok($$ insert into public.expense_attachments (expense_id, storage_path, file_name, content_type, size_bytes)
  values ('c8000000-0000-0000-0000-000000000001', 'somewhere-else/a4.jpg', 'x.jpg', 'image/jpeg', 1000) $$,
  '23514', null, 'the path must sit in the expense''s own folder');

select ex_tests.as_system();
select ex_tests.act_as('c5000000-0000-0000-0000-000000000002');
select throws_ok($$ insert into public.expense_attachments (expense_id, storage_path, file_name, content_type, size_bytes)
  values ('c8000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001/d1.jpg', 'd.jpg', 'image/jpeg', 1000) $$,
  '42501', null, 'another staff member cannot add to it');
select ex_tests.as_system();
select ex_tests.act_as('c5000000-0000-0000-0000-000000000001');

-- 3. At most 5 per expense
select lives_ok($$ insert into public.expense_attachments (expense_id, storage_path, file_name, content_type, size_bytes)
  select 'c8000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001/b' || n || '.jpg', 'b.jpg', 'image/jpeg', 1000
  from generate_series(1, 4) n $$, 'four more make five');
select throws_ok($$ insert into public.expense_attachments (expense_id, storage_path, file_name, content_type, size_bytes)
  values ('c8000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001/c1.jpg', 'c.jpg', 'image/jpeg', 1000) $$,
  '23514', 'An expense can have at most 5 attachments.', 'a sixth is refused');

-- 4. Who sees them
select is((select count(*) from public.expense_attachments), 5::bigint, 'the owner sees the five attachments');
select ex_tests.as_system();
select ex_tests.act_as('c5000000-0000-0000-0000-000000000002');
select is((select count(*) from public.expense_attachments), 0::bigint, 'another staff member sees none');
select ex_tests.as_system();
select ex_tests.act_as('c5000000-0000-0000-0000-000000000004');
select is((select count(*) from public.expense_attachments), 5::bigint, 'a manager sees them all');

-- 5. Removing: back office only, as a soft delete
select ex_tests.as_system();
select ex_tests.act_as('c5000000-0000-0000-0000-000000000001');
select is(ex_tests.rows_affected($$ update public.expense_attachments set deleted_at = now() where id = 'c9000000-0000-0000-0000-000000000001' $$),
  0::bigint, 'staff cannot remove an attachment');
select ex_tests.as_system();
select ex_tests.act_as('c5000000-0000-0000-0000-000000000003');
select is(ex_tests.rows_affected($$ update public.expense_attachments set deleted_at = now() where id = 'c9000000-0000-0000-0000-000000000001' $$),
  1::bigint, 'service admin can remove one');
select throws_ok($$ update public.expense_attachments set file_name = 'other.jpg' where file_name = 'b.jpg' $$,
  '23514', null, 'a file''s name and path cannot be changed');
select lives_ok($$ insert into public.expense_attachments (expense_id, storage_path, file_name, content_type, size_bytes)
  values ('c8000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001/e1.jpg', 'e.jpg', 'image/jpeg', 1000) $$,
  'a removed attachment frees a place');

-- 6. History: attachment changes show under the expense
select ex_tests.as_system();
select ex_tests.act_as('c5000000-0000-0000-0000-000000000001');
select ok((select count(*) from public.audit_logs where parent_table = 'expenses' and parent_id = 'c8000000-0000-0000-0000-000000000001' and table_name = 'expense_attachments') >= 6,
  'staff see the attachment history of their own expense');
select ex_tests.as_system();
select ex_tests.act_as('c5000000-0000-0000-0000-000000000002');
select is((select count(*) from public.audit_logs where table_name = 'expense_attachments'), 0::bigint,
  'another staff member sees no attachment history');

-- 7. Storage rules: the bucket is private, and files follow the expense rules
select ex_tests.as_system();
select is((select public from storage.buckets where id = 'expense-attachments'), false, 'the bucket is private');
select is((select file_size_limit from storage.buckets where id = 'expense-attachments'), 5242880::bigint, 'the bucket limits a file to 5 MB');
select ex_tests.act_as('c5000000-0000-0000-0000-000000000001');
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('expense-attachments', 'c8000000-0000-0000-0000-000000000001/a1.jpg', 'c5000000-0000-0000-0000-000000000001') $$,
  'staff upload into their own pending expense folder');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('expense-attachments', 'c8000000-0000-0000-0000-0000000000ff/x.jpg', 'c5000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'staff cannot upload into a folder of an expense they cannot see');
select is((select count(*) from storage.objects where bucket_id = 'expense-attachments'), 1::bigint, 'staff see their file');
select ex_tests.as_system();
select ex_tests.act_as('c5000000-0000-0000-0000-000000000002');
select is((select count(*) from storage.objects where bucket_id = 'expense-attachments'), 0::bigint, 'another staff member sees no file');
-- Storage does not allow deleting rows with SQL (only through its API), so the delete rule is checked as a policy;
-- the API behaviour is checked in the app test.
select ex_tests.as_system();
select is((select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname in ('expense_files_select', 'expense_files_insert', 'expense_files_delete')),
  3::bigint, 'the three storage rules exist (read, add, remove)');
select ex_tests.act_as('c5000000-0000-0000-0000-000000000003');

-- 8. Once the expense is completed its attachments are locked
select ex_tests.as_system();
insert into public.expenses (id, category, amount, description, created_by) values
  ('c8000000-0000-0000-0000-000000000002', 'fuel', 100, 'Diesel', 'c5000000-0000-0000-0000-000000000001');
insert into public.expense_attachments (id, expense_id, storage_path, file_name, content_type, size_bytes) values
  ('c9000000-0000-0000-0000-000000000009', 'c8000000-0000-0000-0000-000000000002', 'c8000000-0000-0000-0000-000000000002/g1.jpg', 'g.jpg', 'image/jpeg', 1000);
select ex_tests.act_as('c5000000-0000-0000-0000-000000000003');
select lives_ok($$ select public.transition_status('expense', 'c8000000-0000-0000-0000-000000000002', 'completed') $$, 'service admin completes the expense');
select throws_ok($$ insert into public.expense_attachments (expense_id, storage_path, file_name, content_type, size_bytes)
  values ('c8000000-0000-0000-0000-000000000002', 'c8000000-0000-0000-0000-000000000002/f1.jpg', 'f.jpg', 'image/jpeg', 1000) $$,
  '42501', null, 'no attachment can be added to a completed expense');
select is(ex_tests.rows_affected($$ update public.expense_attachments set deleted_at = now() where id = 'c9000000-0000-0000-0000-000000000009' $$),
  0::bigint, 'or removed from it');

-- 9. A repair order cannot be completed while it has a pending expense (completed or cancelled expenses are settled)
select ex_tests.as_system();
insert into public.customers (id, name) values ('ca000000-0000-0000-0000-000000000001', 'Expense rule customer');
insert into public.repair_orders (id, ro_no, customer_id, labor_charge, mobilization, miscellaneous) values
  ('cb000000-0000-0000-0000-000000000001', 'T-0001', 'ca000000-0000-0000-0000-000000000001', 0, 0, 0),
  ('cb000000-0000-0000-0000-000000000002', 'T-0002', 'ca000000-0000-0000-0000-000000000001', 0, 0, 0);
-- the pending expense belongs to another staff member, so Stan cannot see it: the rule must still hold
insert into public.expenses (id, category, amount, description, repair_order_id, created_by) values
  ('c8000000-0000-0000-0000-000000000010', 'parts', 300, 'Pending part', 'cb000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000002'),
  ('c8000000-0000-0000-0000-000000000011', 'fuel', 80, 'Pending fuel', 'cb000000-0000-0000-0000-000000000002', 'c5000000-0000-0000-0000-000000000002');

select ex_tests.act_as('c5000000-0000-0000-0000-000000000001');
select is((select count(*) from public.expenses where id = 'c8000000-0000-0000-0000-000000000010'), 0::bigint, 'Stan cannot see the other staff member''s expense');
select throws_ok($$ select public.transition_status('repair_order', 'cb000000-0000-0000-0000-000000000001', 'completed') $$,
  '23514', 'A repair order cannot be completed while it has pending expenses. Complete or cancel them first.',
  'an order with a pending expense cannot be completed, even by someone who cannot see that expense');

select ex_tests.as_system();
select ex_tests.act_as('c5000000-0000-0000-0000-000000000004');
select throws_ok($$ select public.transition_status('repair_order', 'cb000000-0000-0000-0000-000000000001', 'completed') $$,
  '23514', null, 'and not by a Manager either');
select lives_ok($$ select public.transition_status('expense', 'c8000000-0000-0000-0000-000000000010', 'completed') $$, 'the Manager completes the expense');
select lives_ok($$ select public.transition_status('repair_order', 'cb000000-0000-0000-0000-000000000001', 'completed') $$,
  'now the order can be completed (the expense is settled)');
select throws_ok($$ select public.transition_status('repair_order', 'cb000000-0000-0000-0000-000000000001', 'pending') $$, '23514', null, 'a completed order cannot be reopened');

-- a cancelled expense is settled too
select throws_ok($$ select public.transition_status('repair_order', 'cb000000-0000-0000-0000-000000000002', 'completed') $$, '23514', null, 'the second order is blocked by its pending expense');
select lives_ok($$ select public.transition_status('expense', 'c8000000-0000-0000-0000-000000000011', 'cancelled', 'Bought by mistake') $$, 'the Manager cancels the expense');
select lives_ok($$ select public.transition_status('repair_order', 'cb000000-0000-0000-0000-000000000002', 'completed') $$, 'a cancelled expense does not block completion');

select ex_tests.as_system();
select * from finish();
rollback;
