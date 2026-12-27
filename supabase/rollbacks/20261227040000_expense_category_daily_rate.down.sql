-- Undo 20261227040000_expense_category_daily_rate. Roll back 20261227040100 first.
-- Postgres cannot remove an enum value; an unused one is harmless, so only the record of the migration is removed.

delete from supabase_migrations.schema_migrations where version = '20261227040000';
