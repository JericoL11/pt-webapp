-- Repair orders get two numbers:
--   transaction_no  TRN-0001, TRN-0002, ... given by the database on insert; it never changes.
--   ro_no           the RO number staff type from the paper repair order: required, unique among live orders,
--                   and editable while the order is pending (like any other field).
-- Until now ro_no was the database's number (RO-0001, ...). Existing orders keep their ro_no as it is and get the
-- matching transaction number (RO-0007 -> TRN-0007); any other order gets the next number from the sequence.

-- 1. The new column, filled for the orders that exist ------------------------------------------------------------
alter table public.repair_orders add column transaction_no text;

-- Filling it is not an edit by anyone: keep it out of the History and the audit columns.
alter table public.repair_orders disable trigger c_set_audit_columns;
alter table public.repair_orders disable trigger z_log_audit;

-- RO-#### becomes TRN-#### (the first order with that number, should two share one).
update public.repair_orders ro
   set transaction_no = 'TRN-' || m.digits
  from (
    select id, substring(ro_no from '^RO-(\d+)$') as digits,
           row_number() over (partition by substring(ro_no from '^RO-(\d+)$') order by deleted_at nulls first, created_at, id) as rn
      from public.repair_orders
     where ro_no ~ '^RO-\d+$'
  ) m
 where m.id = ro.id and m.rn = 1;

-- The sequence continues after the highest number in use.
select setval(
  'public.repair_order_seq',
  greatest(
    (select last_value from public.repair_order_seq),
    coalesce((select max(substring(transaction_no from 5)::bigint) from public.repair_orders where transaction_no is not null), 0)
  ),
  true
);

-- Every other order, oldest first.
update public.repair_orders ro
   set transaction_no = n.transaction_no
  from (
    select s.id, 'TRN-' || lpad(nextval('public.repair_order_seq')::text, 4, '0') as transaction_no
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

comment on column public.repair_orders.transaction_no is 'TRN-0001, ...: given by the database, never changes.';
comment on column public.repair_orders.ro_no is 'The RO number typed from the paper repair order; unique among live orders.';

-- 2. The database numbers the transaction, not the RO ----------------------------------------------------------------
drop trigger b_assign_ro_no on public.repair_orders;
drop function public.assign_ro_no();

create function public.assign_transaction_no()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Always the database's number, whatever the insert sent.
  new.transaction_no := 'TRN-' || lpad(nextval('public.repair_order_seq')::text, 4, '0');
  return new;
end;
$$;

create trigger b_assign_transaction_no before insert on public.repair_orders
  for each row execute function public.assign_transaction_no();

revoke all on function public.assign_transaction_no() from public, anon, authenticated;

-- ro_no must now be given on every insert (it no longer defaults to blank for the old trigger to fill).
alter table public.repair_orders alter column ro_no drop default;

-- 3. The transaction number is the one that cannot change; the RO number can be corrected ----------------------------
drop trigger b_immutable_columns on public.repair_orders;
create trigger b_immutable_columns before update on public.repair_orders
  for each row execute function public.guard_immutable_columns('transaction_no');
