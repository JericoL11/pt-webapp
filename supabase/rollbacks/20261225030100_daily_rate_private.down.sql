-- ===========================================================================
-- ROLLBACK for 20261225030100_daily_rate_private.sql
--
-- Any office login can read employees.daily_rate directly again. Saved rates are kept.
--
--   1. npx supabase db query --remote --yes -f supabase/rollbacks/20261225030100_daily_rate_private.down.sql
--   2. npx supabase migration repair --status reverted 20261225030100 --remote
--   3. Revert the app code of this change (git revert).
-- ===========================================================================

begin;

drop policy audit_logs_select on public.audit_logs;
create policy audit_logs_select on public.audit_logs for select to authenticated
  using (
    (select public.auth_role()) = 'admin'
    or ((select public.auth_role()) in ('manager', 'service_admin') and table_name <> 'profiles')
    or (
      (select public.auth_role()) = 'staff'
      and (
        table_name in ('customers', 'vehicles', 'repair_orders', 'repair_order_mechanics', 'payments')
        or (table_name = 'expenses'
            and exists (select 1 from public.expenses x where x.id = audit_logs.record_id))
        or (table_name = 'expense_attachments'
            and exists (select 1 from public.expenses x where x.id = audit_logs.parent_id))
        or (table_name = 'schedule_tasks'
            and exists (select 1 from public.schedule_tasks t where t.id = audit_logs.record_id))
      )
    )
    or (
      (select public.auth_role()) = 'mechanic'
      and table_name = 'schedule_tasks'
      and exists (select 1 from public.schedule_tasks t where t.id = audit_logs.record_id)
    )
  );

drop function if exists public.field_daily_rates(uuid);
grant select on public.employees to authenticated;

commit;
