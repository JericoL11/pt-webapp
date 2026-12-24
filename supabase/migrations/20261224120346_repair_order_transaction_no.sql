-- Repair orders get back the Transaction No., the order's identity number in the system:
--   transaction_no  TRN-0001, TRN-0002, ... given by the database on insert; it never changes and is never reused.
--   ro_no           stays the RO number staff type from the paper repair order (required, unique among live orders, editable while pending).
-- Existing orders whose RO number is the old automatic one keep the same digits (RO-0007 -> TRN-0007); every other order gets the
-- next number, oldest first.

-- 1. The numbering ---------------------------------------------------------------------------------------------------
create sequence public.repair_order_transaction_seq;
revoke all on sequence public.repair_order_transaction_seq from public, anon, authenticated;

-- 2. The new column, filled for the orders that exist ------------------------------------------------------------
alter table public.repair_orders add column transaction_no text;

-- Filling it is not an edit by anyone: keep it out of the History and the audit columns.
alter table public.repair_orders disable trigger c_set_audit_columns;
alter table public.repair_orders disable trigger z_log_audit;

-- RO-#### becomes TRN-#### (the first order with that number, should two share one).
update public.repair_orders ro
   set transaction_no = 'TRN-' || m.digits
  from (
    select id, substring(ro_no from '^RO-(\d+)$') as digits,
           row_number() over (partition by substring(ro_no from '^RO-(\d+)$')::bigint order by deleted_at nulls first, created_at, id) as rn
      from public.repair_orders
     where ro_no ~ '^RO-\d{4,}$'
  ) m
 where m.id = ro.id and m.rn = 1;

-- The sequence continues after the highest number in use.
select setval(
  'public.repair_order_transaction_seq',
  coalesce((select max(substring(transaction_no from 5)::bigint) from public.repair_orders where transaction_no is not null), 0) + 1,
  false
);

-- Every other order, oldest first.
update public.repair_orders ro
   set transaction_no = n.transaction_no
  from (
    select s.id, 'TRN-' || lpad(nextval('public.repair_order_transaction_seq')::text, 4, '0') as transaction_no
      from (select id from public.repair_orders where transaction_no is null order by created_at, id) s
  ) n
 where n.id = ro.id;

alter table public.repair_orders enable trigger c_set_audit_columns;
alter table public.repair_orders enable trigger z_log_audit;

-- The default only lets an insert leave the column out; the trigger below always sets the real number.
alter table public.repair_orders
  alter column transaction_no set default '',
  alter column transaction_no set not null,
  add constraint repair_orders_transaction_no_check check (transaction_no ~ '^TRN-\d{4,}$');

-- Never reused, not even by a deleted order.
create unique index repair_orders_transaction_no_key on public.repair_orders (transaction_no);

comment on column public.repair_orders.transaction_no is 'TRN-0001, ...: the order''s identity number, given by the database; never changes.';

-- 3. The database gives the number on insert, whatever the insert sent -----------------------------------------------
create function public.assign_transaction_no()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.transaction_no := 'TRN-' || lpad(nextval('public.repair_order_transaction_seq')::text, 4, '0');
  return new;
end;
$$;
revoke all on function public.assign_transaction_no() from public, anon, authenticated;

create trigger b_assign_transaction_no before insert on public.repair_orders
  for each row execute function public.assign_transaction_no();

-- 4. It can never be changed afterwards (the RO number still can, while the order is pending) ------------------------
create trigger b_immutable_columns before update on public.repair_orders
  for each row execute function public.guard_immutable_columns('transaction_no');

-- 5. The Repair orders list shows it and its search finds it ---------------------------------------------------------
create or replace view public.v_repair_order_list with (security_invoker = on) as
select
  r.id,
  r.ro_no,
  r.ro_date,
  r.created_at,
  c.name as customer_name,
  coalesce(v.plate_no, v.chassis_no, v.serial_no) as vehicle_label,
  r.is_warranty,
  r.status,
  r.payment_status,
  r.total_quotation,
  lower(concat_ws(' ',
    r.transaction_no, r.ro_no, r.doc_no, c.name, v.plate_no, v.chassis_no, v.serial_no,
    r.status::text, r.payment_status::text,
    case when r.is_warranty then 'warranty' end
  )) as search_text,
  r.transaction_no
from public.repair_orders r
left join public.customers c on c.id = r.customer_id
left join public.vehicles v on v.id = r.vehicle_id
where r.deleted_at is null;
