-- Removes the demo data added by seed-demo-data.sql, and only that: rows whose id starts with 'de000000-', plus anything that was
-- added later to a demo repair order, customer or employee (a payment, an expense, a task), plus the History (audit log) entries
-- of those rows. Nothing else is touched. Safe to run when there is no demo data. The rows are deleted for good (no soft delete).
-- Run: npx supabase db query --linked -f supabase/demo/remove-demo-data.sql   (or --local; see supabase/demo/README.md)

do $demo$
declare
  t text;
  tables text[] := array['employees', 'customers', 'vehicles', 'repair_orders', 'payments', 'expenses', 'expense_attachments', 'schedule_tasks', 'audit_logs'];
  n_orders int;
begin
  select count(*) into n_orders from public.repair_orders where id::text like 'de000000-%';

  -- Skip the app's own triggers (they would refuse deleting, or write History for the delete). Foreign keys stay on, so the
  -- order below matters. If anything fails the whole block is rolled back, including this.
  foreach t in array tables loop
    execute format('alter table public.%I disable trigger user', t);
  end loop;

  delete from public.audit_logs
   where record_id::text like 'de000000-%' or parent_id::text like 'de000000-%'
      or record_id in (select id from public.payments where repair_order_id::text like 'de000000-%')
      or record_id in (select id from public.expenses where repair_order_id::text like 'de000000-%')
      or record_id in (select id from public.schedule_tasks where repair_order_id::text like 'de000000-%' or employee_id::text like 'de000000-%');

  delete from public.expense_attachments
   where expense_id in (select id from public.expenses where id::text like 'de000000-%' or repair_order_id::text like 'de000000-%');
  delete from public.schedule_tasks
   where id::text like 'de000000-%' or repair_order_id::text like 'de000000-%' or employee_id::text like 'de000000-%';
  delete from public.payments where id::text like 'de000000-%' or repair_order_id::text like 'de000000-%';
  delete from public.expenses where id::text like 'de000000-%' or repair_order_id::text like 'de000000-%';
  delete from public.repair_orders where id::text like 'de000000-%' or customer_id::text like 'de000000-%';
  delete from public.vehicles where id::text like 'de000000-%' or customer_id::text like 'de000000-%';
  delete from public.customers where id::text like 'de000000-%';
  delete from public.employees where id::text like 'de000000-%';

  foreach t in array tables loop
    execute format('alter table public.%I enable trigger user', t);
  end loop;

  raise notice 'Demo data removed (% demo repair orders were found).', n_orders;
end
$demo$;
