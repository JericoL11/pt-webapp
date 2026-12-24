-- ===========================================================================
-- ROLLBACK for 20261224120346_repair_order_transaction_no.sql
--
-- Removes the Transaction No. (TRN-####) again; the typed RO number stays as it is. Run only if the migration causes a problem:
--
--   1. npx supabase db query --remote --yes -f supabase/rollbacks/20261224120346_repair_order_transaction_no.down.sql
--   2. npx supabase migration repair --status reverted 20261224120346 --remote
--   3. Revert the app code of this change (git revert).
-- ===========================================================================

begin;

-- The list view as 20261224114217_list_views made it (without transaction_no).
drop view if exists public.v_repair_order_list;
create view public.v_repair_order_list with (security_invoker = on) as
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
    r.ro_no, r.doc_no, c.name, v.plate_no, v.chassis_no, v.serial_no,
    r.status::text, r.payment_status::text,
    case when r.is_warranty then 'warranty' end
  )) as search_text
from public.repair_orders r
left join public.customers c on c.id = r.customer_id
left join public.vehicles v on v.id = r.vehicle_id
where r.deleted_at is null;
comment on view public.v_repair_order_list is 'Repair orders list page: one row per live order with a lower-case search_text.';
revoke all on public.v_repair_order_list from public, anon, authenticated;
grant select on public.v_repair_order_list to authenticated;

drop trigger if exists b_immutable_columns on public.repair_orders;
drop trigger if exists b_assign_transaction_no on public.repair_orders;
drop function if exists public.assign_transaction_no();
alter table public.repair_orders drop column if exists transaction_no;
drop sequence if exists public.repair_order_transaction_seq;

commit;
