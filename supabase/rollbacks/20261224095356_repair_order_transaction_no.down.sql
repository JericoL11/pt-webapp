-- ===========================================================================
-- ROLLBACK for 20261224095356_repair_order_transaction_no.sql
--
-- Removes transaction numbers and gives the database back the RO number (RO-####, fixed once given). Orders keep the
-- RO number they have; the TRN-#### numbers are dropped. Run only if the migration causes a problem:
--
--   1. npx supabase db query --remote --yes -f supabase/rollbacks/20261224095356_repair_order_transaction_no.down.sql
--   2. npx supabase migration repair --status reverted 20261224095356 --remote
--   3. Revert the app code of this change (git revert).
-- ===========================================================================

begin;

drop trigger if exists b_immutable_columns on public.repair_orders;
create trigger b_immutable_columns before update on public.repair_orders
  for each row execute function public.guard_immutable_columns('ro_no');

drop trigger if exists b_assign_transaction_no on public.repair_orders;
drop function if exists public.assign_transaction_no();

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
revoke all on function public.assign_ro_no() from public, anon, authenticated;

alter table public.repair_orders alter column ro_no set default '';
create trigger b_assign_ro_no before insert on public.repair_orders
  for each row execute function public.assign_ro_no();

comment on column public.repair_orders.ro_no is null;
alter table public.repair_orders drop column if exists transaction_no;

commit;
