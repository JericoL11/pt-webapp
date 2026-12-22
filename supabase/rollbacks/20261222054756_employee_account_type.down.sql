-- Rolls back 20261222054756_employee_account_type: removes the two guards, the constraint, the column and the type.
begin;
drop trigger if exists b_guard_account_type on public.employees;
drop trigger if exists b_guard_task_employee on public.schedule_tasks;
drop function if exists public.guard_account_type();
drop function if exists public.guard_task_employee();
alter table public.employees drop constraint if exists employees_system_is_office;
alter table public.employees drop column if exists account_type;
drop type if exists public.account_type;
commit;
