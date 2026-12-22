-- ===========================================================================
-- Mechanic logins: a mechanic or helper (a "field" employee) can be given a login, always with the Staff role.
-- Staff see only their own tasks, so a mechanic who signs in opens "My tasks today".
-- An office employee keeps any role. Only Admin creates logins (profiles insert policy, unchanged).
-- ===========================================================================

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
  if v_type is null then
    raise exception 'A login needs an employee' using errcode = '23514';
  end if;
  if v_type = 'field' and new.role is distinct from 'staff' then
    raise exception 'A mechanic or helper login can only have the Staff role' using errcode = '23514';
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
