-- pgTAP tests: an expense can carry an optional summary note, written when it is completed and correctable afterwards.
-- Run on a local database: `npx supabase test db`. Everything is rolled back.

begin;
select * from no_plan();

create schema sn_tests;

create function sn_tests.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

create function sn_tests.as_system() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

grant usage on schema sn_tests to authenticated;
grant execute on all functions in schema sn_tests to authenticated;

insert into auth.users (id, email, aud, role) values
  ('f7000000-0000-0000-0000-000000000001', 'sn-manager@users.ptcebu.local', 'authenticated', 'authenticated'),
  ('f7000000-0000-0000-0000-000000000002', 'sn-staff@users.ptcebu.local', 'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name, field_position) values
  ('f8000000-0000-0000-0000-000000000001', 'office', 'Mia', 'Manager', null),
  ('f8000000-0000-0000-0000-000000000002', 'office', 'Sam', 'Staff', null);
insert into public.profiles (id, employee_id, username, role) values
  ('f7000000-0000-0000-0000-000000000001', 'f8000000-0000-0000-0000-000000000001', 'sn-manager', 'manager'),
  ('f7000000-0000-0000-0000-000000000002', 'f8000000-0000-0000-0000-000000000002', 'sn-staff', 'staff');
insert into public.expenses (id, category, amount) values
  ('fe000000-0000-0000-0000-000000000001', 'parts', 100),   -- completed with a note
  ('fe000000-0000-0000-0000-000000000002', 'parts', 100),   -- completed without a note
  ('fe000000-0000-0000-0000-000000000003', 'parts', 100);   -- stays pending

select sn_tests.act_as('f7000000-0000-0000-0000-000000000001');

-- 1. Completing with a note stores it; without one is fine
select lives_ok($$ select public.transition_status('expense', 'fe000000-0000-0000-0000-000000000001', 'completed', '  Bought 2 filters  ') $$, 'an expense can be completed with a note');
select lives_ok($$ select public.transition_status('expense', 'fe000000-0000-0000-0000-000000000002', 'completed') $$, 'an expense can be completed without a note');
select is((select summary_note from public.expenses where id = 'fe000000-0000-0000-0000-000000000001'), 'Bought 2 filters', 'the note is saved, trimmed');
select is((select summary_note from public.expenses where id = 'fe000000-0000-0000-0000-000000000002'), null, 'no note stays empty');

-- 2. Correcting it, and clearing it
select lives_ok($$ select public.update_expense_summary_note('fe000000-0000-0000-0000-000000000001', 'Bought 3 filters') $$, 'back office can correct the note');
select is((select summary_note from public.expenses where id = 'fe000000-0000-0000-0000-000000000001'), 'Bought 3 filters', 'the corrected note is saved');
select lives_ok($$ select public.update_expense_summary_note('fe000000-0000-0000-0000-000000000001', '   ') $$, 'the note may be cleared');
select is((select summary_note from public.expenses where id = 'fe000000-0000-0000-0000-000000000001'), null, 'a blank note becomes empty');
select lives_ok($$ select public.update_expense_summary_note('fe000000-0000-0000-0000-000000000002', 'Added later') $$, 'a note can be added later');

-- 3. Only a completed expense has a note
select throws_ok($$ select public.update_expense_summary_note('fe000000-0000-0000-0000-000000000003', 'Too early') $$,
  '23514', 'Only a completed expense has a summary note', 'a pending expense has no note');

-- 4. A reopened expense keeps its note
select public.transition_status('expense', 'fe000000-0000-0000-0000-000000000002', 'pending');
select is((select summary_note from public.expenses where id = 'fe000000-0000-0000-0000-000000000002'), 'Added later', 'a reopened expense keeps its note');

-- 5. The log records every version, so the History can say it was updated
select sn_tests.as_system();
select ok(exists (select 1 from public.audit_logs where table_name = 'expenses' and record_id = 'fe000000-0000-0000-0000-000000000001' and 'summary_note' = any (changed_fields)), 'the History records a changed summary note');

-- 6. Staff cannot edit it
select sn_tests.act_as('f7000000-0000-0000-0000-000000000002');
select throws_ok($$ select public.update_expense_summary_note('fe000000-0000-0000-0000-000000000002', 'Sneaky') $$,
  '42501', 'Your role cannot make this change', 'Staff cannot write an expense note');

select * from finish();
rollback;
