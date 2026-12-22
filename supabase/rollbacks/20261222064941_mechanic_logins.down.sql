-- Rollback of 20261222064941_mechanic_logins: only office employees can have a login again.
-- Remove the logins of mechanics and helpers first (Admin: Users & roles, switch them off and delete in Auth),
-- because this does not touch existing rows.
begin;

create or replace function public.guard_profiles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_type public.employee_type;
begin
  select e.employee_type into v_type from public.employees e where e.id = new.employee_id;
  if v_type is distinct from 'office' then
    raise exception 'Only office employees can have a login' using errcode = '23514';
  end if;

  if tg_op = 'UPDATE'
     and (select auth.uid()) = old.id
     and (new.role is distinct from old.role or new.is_active is false) then
    raise exception 'You cannot change your own role or deactivate your own account'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

commit;
