drop trigger if exists b_guard_expense_needs_open_order on public.expenses;
drop function if exists public.guard_expense_needs_open_order();
delete from supabase_migrations.schema_migrations where version = '20261227050000';
