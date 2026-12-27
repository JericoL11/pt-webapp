-- Undo 20261227070000_vehicle_under_warranty. Switches changed since are lost; the old warranty dates are untouched.
alter table public.vehicles drop column under_warranty;
delete from supabase_migrations.schema_migrations where version = '20261227070000';
