-- ===========================================================================
-- ROLLBACK for 20261225030200_transaction_no_by_year.sql
--
-- Back to TRN-####. Orders of 2026 keep their digits; an order whose digits are already taken (a later year) gets the next free number.
--
--   1. npx supabase db query --remote --yes -f supabase/rollbacks/20261225030200_transaction_no_by_year.down.sql
--   2. npx supabase migration repair --status reverted 20261225030200 --remote
--   3. Revert the app code of this change (git revert).
-- ===========================================================================

begin;

create sequence public.repair_order_transaction_seq;
revoke all on sequence public.repair_order_transaction_seq from public, anon, authenticated;

alter table public.repair_orders disable trigger user;
alter table public.repair_orders drop constraint repair_orders_transaction_no_check;

update public.repair_orders ro
   set transaction_no = 'TRN-' || n.digits
  from (
    select id, split_part(transaction_no, '-', 2) as digits,
           row_number() over (partition by split_part(transaction_no, '-', 2)::integer order by transaction_no) as rn
      from public.repair_orders
  ) n
 where n.id = ro.id and n.rn = 1;

select setval('public.repair_order_transaction_seq',
  coalesce((select max(substring(transaction_no from 5)::bigint) from public.repair_orders where transaction_no like 'TRN-%'), 0) + 1, false);

update public.repair_orders ro
   set transaction_no = n.transaction_no
  from (
    select s.id, 'TRN-' || lpad(nextval('public.repair_order_transaction_seq')::text, 4, '0') as transaction_no
      from (select id from public.repair_orders where transaction_no not like 'TRN-%' order by created_at, id) s
  ) n
 where n.id = ro.id;

alter table public.repair_orders
  add constraint repair_orders_transaction_no_check check (transaction_no ~ '^TRN-\d{4,}$');
alter table public.repair_orders enable trigger user;
comment on column public.repair_orders.transaction_no is 'TRN-0001, ...: the order''s identity number, given by the database; never changes.';

create or replace function public.assign_transaction_no()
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

drop table public.repair_order_transaction_counters;

commit;
