-- Employee account type: a real person ("user") or a system account ("system", for example the Admin who runs the app or a
-- test login). Only real people are scheduled: a system account never gets a task and never appears in the Scheduler.
-- Every existing employee stays a "user"; the Admin marks system accounts on the employee's edit form.

create type public.account_type as enum ('user', 'system');

alter table public.employees
  add column account_type public.account_type not null default 'user',
  -- Field staff (mechanics and helpers) are always real people.
  add constraint employees_system_is_office check (account_type = 'user' or employee_type = 'office');

-- A task can be given only to a real person. Security definer so it also works when the caller cannot read the employee.
create function public.guard_task_employee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.employees e where e.id = new.employee_id and e.account_type = 'system') then
    raise exception 'A system account cannot be given a task. Choose a real employee.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_task_employee() from public, anon, authenticated;

create trigger b_guard_task_employee
  before insert or update of employee_id on public.schedule_tasks
  for each row execute function public.guard_task_employee();

-- Switching someone to a system account is refused while they still have pending tasks (settle or reassign them first).
create function public.guard_account_type()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.account_type = 'system' and old.account_type <> 'system'
     and exists (select 1 from public.schedule_tasks t where t.employee_id = new.id and t.status = 'pending' and t.deleted_at is null) then
    raise exception 'This employee has pending tasks. Complete, cancel or reassign them first.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_account_type() from public, anon, authenticated;

create trigger b_guard_account_type
  before update of account_type on public.employees
  for each row execute function public.guard_account_type();
