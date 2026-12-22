-- Rollback: deleting a repair order no longer removes its expenses and tasks. Rows already removed stay removed
-- (restore one by clearing its deleted_at if you need it back).
begin;
drop trigger if exists y_remove_children on public.repair_orders;
drop function if exists public.remove_children_of_repair_order();
commit;
