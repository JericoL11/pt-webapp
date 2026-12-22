-- How many demo rows are in the database right now (all zeros = clean).
select 'customers' as what, count(*) as demo_rows from public.customers where id::text like 'de000000-%'
union all select 'employees', count(*) from public.employees where id::text like 'de000000-%'
union all select 'vehicles', count(*) from public.vehicles where id::text like 'de000000-%'
union all select 'repair orders', count(*) from public.repair_orders where id::text like 'de000000-%'
union all select 'payments', count(*) from public.payments where id::text like 'de000000-%' or repair_order_id::text like 'de000000-%'
union all select 'expenses', count(*) from public.expenses where id::text like 'de000000-%' or repair_order_id::text like 'de000000-%'
union all select 'scheduled tasks', count(*) from public.schedule_tasks where id::text like 'de000000-%' or repair_order_id::text like 'de000000-%'
union all select 'history entries', count(*) from public.audit_logs where record_id::text like 'de000000-%' or parent_id::text like 'de000000-%';
