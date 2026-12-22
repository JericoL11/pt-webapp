-- Rolls back the reopen guard: tasks and expenses of a finished repair order can be reopened again.
begin;

drop trigger if exists b_guard_reopen_finished_order on public.schedule_tasks;
drop trigger if exists b_guard_reopen_finished_order on public.expenses;
drop function if exists public.guard_reopen_finished_order();

commit;
