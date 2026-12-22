-- Repair order numbers: RO-0001, RO-0002, ... filled in by the database when the form leaves ro_no empty,
-- the same way employee numbers work. A number cannot be changed once the order exists.

create sequence public.repair_order_seq;

-- Continue after any RO-#### number that already exists (none are expected on a fresh start).
select setval(
  'public.repair_order_seq',
  coalesce((select max(substring(ro_no from '^RO-(\d+)$')::bigint) from public.repair_orders where ro_no ~ '^RO-\d+$'), 0) + 1,
  false
);

create function public.assign_ro_no()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.ro_no is null or btrim(new.ro_no) = '' then
    new.ro_no := 'RO-' || lpad(nextval('public.repair_order_seq')::text, 4, '0');
  end if;
  return new;
end;
$$;

-- ro_no is "not null" with a non-blank check, so the column default lets an insert leave it out.
alter table public.repair_orders alter column ro_no set default '';

create trigger b_assign_ro_no before insert on public.repair_orders
  for each row execute function public.assign_ro_no();
create trigger b_immutable_columns before update on public.repair_orders
  for each row execute function public.guard_immutable_columns('ro_no');

revoke all on function public.assign_ro_no() from public, anon, authenticated;
revoke all on sequence public.repair_order_seq from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Assigned mechanics, set in one call.
-- Any role may edit a pending repair order, but taking a mechanic off it is a soft delete, and the
-- select policy hides soft-deleted rows from everyone but back office, so a direct update by Staff is
-- refused. This function does the whole change as its owner after checking the caller and the order,
-- so it also keeps the list all-or-nothing. The audit triggers still log who made the change.
-- ---------------------------------------------------------------------------
create function public.set_repair_order_mechanics(p_repair_order_id uuid, p_employee_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[] := coalesce(p_employee_ids, '{}');
begin
  if (select public.auth_role()) is null then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  perform 1 from public.repair_orders ro
   where ro.id = p_repair_order_id and ro.status = 'pending' and ro.deleted_at is null
     for update;
  if not found then
    raise exception 'Only a pending repair order can be changed' using errcode = '23514';
  end if;

  update public.repair_order_mechanics m
     set deleted_at = now()
   where m.repair_order_id = p_repair_order_id and m.deleted_at is null
     and not (m.employee_id = any (v_ids));

  insert into public.repair_order_mechanics (repair_order_id, employee_id)
  select distinct p_repair_order_id, e
    from unnest(v_ids) as e
   where not exists (
     select 1 from public.repair_order_mechanics m
      where m.repair_order_id = p_repair_order_id and m.employee_id = e and m.deleted_at is null
   );
end;
$$;

revoke all on function public.set_repair_order_mechanics(uuid, uuid[]) from public, anon;
grant execute on function public.set_repair_order_mechanics(uuid, uuid[]) to authenticated;
