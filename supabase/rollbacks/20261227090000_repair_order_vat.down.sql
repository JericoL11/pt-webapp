-- Undo 20261227090000_repair_order_vat. Totals lose their VAT; payments are kept.

CREATE OR REPLACE FUNCTION public.recalc_payment_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_paid numeric(12, 2);
  v_total numeric(12, 2) := public.order_total(new.labor_charge, new.mobilization, new.miscellaneous, new.discount_percent);
begin
  if (new.labor_charge, new.mobilization, new.miscellaneous, new.discount_percent)
     is distinct from (old.labor_charge, old.mobilization, old.miscellaneous, old.discount_percent) then
    select coalesce(sum(p.amount), 0) into v_paid
    from public.payments p
    where p.repair_order_id = new.id and p.deleted_at is null;

    new.payment_status := case
      when v_paid <= 0      then 'unpaid'::public.payment_status
      when v_paid < v_total then 'partial'::public.payment_status
      else                       'paid'::public.payment_status
    end;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.guard_complete_paid()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    if new.payment_status <> 'paid' and public.order_total(new.labor_charge, new.mobilization, new.miscellaneous, new.discount_percent) > 0 then
      raise exception 'A repair order can only be completed once it is fully paid.' using errcode = '23514';
    end if;
    if exists (
      select 1 from public.expenses e
      where e.repair_order_id = new.id and e.status = 'pending' and e.deleted_at is null
    ) then
      raise exception 'A repair order cannot be completed while it has pending expenses. Complete or cancel them first.' using errcode = '23514';
    end if;
    if exists (
      select 1 from public.schedule_tasks t
      where t.repair_order_id = new.id and t.status = 'pending' and t.deleted_at is null
    ) then
      raise exception 'A repair order cannot be completed while it has pending tasks. Complete or cancel them first.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.guard_order_money()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_paid numeric(12, 2);
begin
  if (select auth.uid()) is null or coalesce(current_setting('app.labor_write', true), '') = 'on' then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.labor_charge is distinct from old.labor_charge then
    raise exception 'Labor charges are added as lines' using errcode = '42501';
  end if;
  if (tg_op = 'INSERT' and new.discount_percent <> 0) or (tg_op = 'UPDATE' and new.discount_percent is distinct from old.discount_percent) then
    if not coalesce((select public.is_back_office()), false) then
      raise exception 'Only Admin, Manager or Service Admin can give a discount' using errcode = '42501';
    end if;
    select coalesce(sum(p.amount), 0) into v_paid from public.payments p where p.repair_order_id = new.id and p.deleted_at is null;
    if public.order_total(new.labor_charge, new.mobilization, new.miscellaneous, new.discount_percent) < v_paid then
      raise exception 'The total cannot be less than what was already paid' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.guard_labor_line()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_order public.repair_orders;
  v_paid  numeric(12, 2);
begin
  if (select auth.uid()) is null then
    return new;
  end if;
  select * into v_order from public.repair_orders ro where ro.id = new.repair_order_id for update;
  if v_order.id is null or v_order.status <> 'pending' or v_order.deleted_at is not null then
    raise exception 'Labor charges are locked on this repair order' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' then
    if (new.repair_order_id, new.amount, new.description) is distinct from (old.repair_order_id, old.amount, old.description) then
      raise exception 'A labor charge is removed and added again, not edited' using errcode = '42501';
    end if;
    if new.deleted_at is not null and old.deleted_at is null then
      select coalesce(sum(p.amount), 0) into v_paid from public.payments p where p.repair_order_id = v_order.id and p.deleted_at is null;
      if public.order_total(v_order.labor_charge - old.amount, v_order.mobilization, v_order.miscellaneous, v_order.discount_percent) < v_paid then
        raise exception 'The total cannot be less than what was already paid' using errcode = '23514';
      end if;
    end if;
  end if;
  return new;
end;
$function$;

alter table public.repair_orders alter column total_quotation set expression as (public.order_total(labor_charge, mobilization, miscellaneous, discount_percent));
alter table public.repair_orders drop column vat_amount, drop column vat_enabled;
drop function public.order_vat(numeric, numeric, boolean);
delete from supabase_migrations.schema_migrations where version = '20261227090000';
