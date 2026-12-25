-- ===========================================================================
-- The Transaction No. of a repair order starts with the year: 2026-0001, 2026-0002, ... and 2027-0001 in January.
--
--  * The year is the one in which the order is saved (Philippine time), not the typed RO date.
--  * Still given by the database, never changed by anyone and never reused.
--  * Existing orders keep their digits: TRN-0007 becomes 2026-0007.
--  * Entries already in the transaction log keep the old number: the log is append-only.
-- ===========================================================================

-- 1. The last number given in each year. Internal: only assign_transaction_no() touches it. -------------------------
create table public.repair_order_transaction_counters (
  year    integer primary key,
  last_no integer not null check (last_no > 0)
);
alter table public.repair_order_transaction_counters enable row level security;
revoke all on public.repair_order_transaction_counters from public, anon, authenticated;
comment on table public.repair_order_transaction_counters is 'Last transaction number given per year; written only by assign_transaction_no().';

-- 2. Renumber the orders that exist. Not an edit by a person: keep it out of the History and the audit columns. ------
alter table public.repair_orders disable trigger user;
alter table public.repair_orders drop constraint repair_orders_transaction_no_check;

update public.repair_orders
   set transaction_no = to_char(created_at at time zone 'Asia/Manila', 'YYYY') || '-' || substring(transaction_no from 5);

alter table public.repair_orders
  add constraint repair_orders_transaction_no_check check (transaction_no ~ '^\d{4}-\d{4,}$');
alter table public.repair_orders enable trigger user;

insert into public.repair_order_transaction_counters (year, last_no)
select split_part(transaction_no, '-', 1)::integer, max(split_part(transaction_no, '-', 2)::integer)
  from public.repair_orders
 group by 1;

comment on column public.repair_orders.transaction_no is '2026-0001, ...: the order''s identity number (year saved, then a count that restarts each year), given by the database; never changes.';

-- 3. The database gives the number on insert, whatever the insert sent. The row lock on the year's counter makes two
--    orders saved at the same moment wait for each other, so they can never get the same number. ----------------------
create or replace function public.assign_transaction_no()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year integer := extract(year from now() at time zone 'Asia/Manila')::integer;
  v_no   integer;
begin
  insert into public.repair_order_transaction_counters as c (year, last_no)
  values (v_year, 1)
  on conflict (year) do update set last_no = c.last_no + 1
  returning c.last_no into v_no;

  -- lpad() cuts longer text, so it is only used below 10,000.
  new.transaction_no := v_year::text || '-' || case when v_no < 10000 then lpad(v_no::text, 4, '0') else v_no::text end;
  return new;
end;
$$;

drop sequence public.repair_order_transaction_seq;
