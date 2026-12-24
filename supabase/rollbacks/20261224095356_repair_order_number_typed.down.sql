-- ===========================================================================
-- ROLLBACK for 20261224095356_repair_order_number_typed.sql
--
-- Gives the database back the RO number: a new order left without one gets RO-#### (continuing after the highest RO-#### in use),
-- and the number is fixed once given. Orders keep the RO number they have. Run only if the migration causes a problem:
--
--   1. npx supabase db query --remote --yes -f supabase/rollbacks/20261224095356_repair_order_number_typed.down.sql
--      (the CLI refuses several statements in one query: if so, run it with psql)
--   2. npx supabase migration repair --status reverted 20261224095356 --remote
--   3. Revert the app code of this change (git revert).
-- ===========================================================================

begin;

create sequence public.repair_order_seq;
select setval(
  'public.repair_order_seq',
  coalesce((select max(substring(ro_no from '^RO-(\d+)$')::bigint) from public.repair_orders where ro_no ~ '^RO-\d+$'), 0) + 1,
  false
);
revoke all on sequence public.repair_order_seq from public, anon, authenticated;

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
create trigger b_immutable_columns before update on public.repair_orders
  for each row execute function public.guard_immutable_columns('ro_no');

comment on column public.repair_orders.ro_no is null;

commit;
