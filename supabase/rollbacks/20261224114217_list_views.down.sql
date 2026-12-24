-- Rollback for 20261224114217_list_views.sql: removes the list views and their sort indexes.
begin;
drop view if exists public.v_expense_list;
drop view if exists public.v_repair_order_list;
drop index if exists public.repair_orders_list_order_idx;
drop index if exists public.expenses_list_order_idx;
delete from supabase_migrations.schema_migrations where version = '20261224114217';
commit;
