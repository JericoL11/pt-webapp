-- pgTAP tests: a mechanic's task needs a service note before it is completed.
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
  ('e5000000-0000-0000-0000-000000000001', 'sn-service@users.ptcebu.local', 'authenticated', 'authenticated'),
  ('e5000000-0000-0000-0000-000000000002', 'sn-staff@users.ptcebu.local',   'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name, field_position) values
  ('e6000000-0000-0000-0000-000000000001', 'office', 'Sara', 'Service', null),
  ('e6000000-0000-0000-0000-000000000002', 'office', 'Stan', 'Staff', null),
  ('e6000000-0000-0000-0000-000000000003', 'field',  'Juan', 'Mechanic', 'mechanic');
insert into public.profiles (id, employee_id, username, role) values
  ('e5000000-0000-0000-0000-000000000001', 'e6000000-0000-0000-0000-000000000001', 'sn-service', 'service_admin'),
  ('e5000000-0000-0000-0000-000000000002', 'e6000000-0000-0000-0000-000000000002', 'sn-staff',   'staff');
insert into public.schedule_tasks (id, task_date, employee_id, title) values
  ('e7000000-0000-0000-0000-000000000001', current_date, 'e6000000-0000-0000-0000-000000000003', 'Mechanic task A'),
  ('e7000000-0000-0000-0000-000000000002', current_date, 'e6000000-0000-0000-0000-000000000003', 'Mechanic task B'),
  ('e7000000-0000-0000-0000-000000000003', current_date, 'e6000000-0000-0000-0000-000000000003', 'Mechanic task C'),
  ('e7000000-0000-0000-0000-000000000004', current_date, 'e6000000-0000-0000-0000-000000000002', 'Office task');

select sn_tests.act_as('e5000000-0000-0000-0000-000000000001');

-- 1. A mechanic's task cannot be completed without a note (none, blank or spaces)
select throws_ok($$ select public.transition_status('schedule_task', 'e7000000-0000-0000-0000-000000000001', 'completed') $$,
  '23514', 'A service note is required to complete a mechanic''s task', 'no note: refused');
select throws_ok($$ select public.transition_status('schedule_task', 'e7000000-0000-0000-0000-000000000001', 'completed', '   ') $$,
  '23514', 'A service note is required to complete a mechanic''s task', 'a blank note: refused');
select is((select status::text from public.schedule_tasks where id = 'e7000000-0000-0000-0000-000000000001'), 'pending', 'the task is still pending');

-- 2. With a note it is completed and the note is kept
select lives_ok($$ select public.transition_status('schedule_task', 'e7000000-0000-0000-0000-000000000001', 'completed', '  Replaced the brake pads; advise a check in 5,000 km.  ') $$,
  'with a note it is completed');
select is((select service_note from public.schedule_tasks where id = 'e7000000-0000-0000-0000-000000000001'),
  'Replaced the brake pads; advise a check in 5,000 km.', 'the note is saved, trimmed');

-- 3. The History records the note (the completion is logged as a change of the status and the service note)
select sn_tests.as_system();
select is((select new_data->>'service_note' from public.audit_logs
           where table_name = 'schedule_tasks' and record_id = 'e7000000-0000-0000-0000-000000000001' and 'service_note' = any(changed_fields)
           order by id desc limit 1),
  'Replaced the brake pads; advise a check in 5,000 km.', 'the History shows the note');
select sn_tests.act_as('e5000000-0000-0000-0000-000000000001');

-- 4. Cancelling needs no note, and a cancel reason is not saved as a service note
select lives_ok($$ select public.transition_status('schedule_task', 'e7000000-0000-0000-0000-000000000002', 'cancelled', 'No longer needed') $$, 'cancelling needs no service note');
select is((select service_note from public.schedule_tasks where id = 'e7000000-0000-0000-0000-000000000002'), null, 'the cancel reason is not a service note');

-- 5. A reopened task keeps its note, and completing it again needs a note
select lives_ok($$ select public.transition_status('schedule_task', 'e7000000-0000-0000-0000-000000000001', 'pending') $$, 'reopen');
select is((select service_note from public.schedule_tasks where id = 'e7000000-0000-0000-0000-000000000001'),
  'Replaced the brake pads; advise a check in 5,000 km.', 'the note is kept when reopened');
select throws_ok($$ select public.transition_status('schedule_task', 'e7000000-0000-0000-0000-000000000001', 'completed') $$,
  '23514', 'A service note is required to complete a mechanic''s task', 'completing again without a note is refused');
select lives_ok($$ select public.transition_status('schedule_task', 'e7000000-0000-0000-0000-000000000001', 'completed', 'Checked again, all good') $$, 'completed again with a new note');

-- 6. A completed task is locked: the note cannot be edited
update public.schedule_tasks set service_note = 'Changed' where id = 'e7000000-0000-0000-0000-000000000001';
select is((select service_note from public.schedule_tasks where id = 'e7000000-0000-0000-0000-000000000001'), 'Checked again, all good',
  'a completed task cannot be edited, the note included');

-- 7. Office staff do not need a note, but may give one
select sn_tests.as_system();
select sn_tests.act_as('e5000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.transition_status('schedule_task', 'e7000000-0000-0000-0000-000000000004', 'completed') $$, 'an office task needs no note');
select is((select service_note from public.schedule_tasks where id = 'e7000000-0000-0000-0000-000000000004'), null, 'and has none');


-- 8. A completed task's note can be corrected (back office, or the person it belongs to), and the History keeps both versions
select sn_tests.as_system();
select sn_tests.act_as('e5000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.update_task_service_note('e7000000-0000-0000-0000-000000000001', '  Checked again and changed the filter too.  ') $$, 'the Service Admin corrects a mechanic''s note');
select is((select service_note from public.schedule_tasks where id = 'e7000000-0000-0000-0000-000000000001'), 'Checked again and changed the filter too.', 'the new note is saved, trimmed');
select throws_ok($$ select public.update_task_service_note('e7000000-0000-0000-0000-000000000001', '   ') $$,
  '23514', 'A service note is required to complete a mechanic''s task', 'a mechanic''s note cannot be blanked');
select throws_ok($$ select public.update_task_service_note('e7000000-0000-0000-0000-000000000003', 'x') $$,
  '23514', 'Only a completed task has a service note', 'a pending task has no note to edit');
select throws_ok($$ select public.update_task_service_note('e7000000-0000-0000-0000-000000000002', 'x') $$,
  '23514', 'Only a completed task has a service note', 'nor a cancelled one');
select sn_tests.as_system();
select is((select count(*) from public.audit_logs where table_name = 'schedule_tasks' and record_id = 'e7000000-0000-0000-0000-000000000001' and 'service_note' = any(changed_fields)),
  3::bigint, 'the History has every version of the note (completed, completed again, corrected)');
select sn_tests.act_as('e5000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.update_task_service_note('e7000000-0000-0000-0000-000000000004', 'Delivered on time.') $$, 'staff correct the note of their own task');
select throws_ok($$ select public.update_task_service_note('e7000000-0000-0000-0000-000000000001', 'sneaky') $$,
  '42501', 'Your role cannot make this change', 'staff cannot edit the note of someone else''s task');
select sn_tests.as_system();
select throws_ok($$ select public.update_task_service_note('e7000000-0000-0000-0000-000000000001', 'no login') $$,
  '42501', 'Not allowed', 'nobody signed in: refused');

select * from finish();
rollback;
