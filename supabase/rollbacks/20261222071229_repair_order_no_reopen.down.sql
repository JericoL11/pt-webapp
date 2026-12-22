-- Rollback: a completed or cancelled repair order can be reopened again (by Admin, Manager and Service Admin).
begin;
drop trigger if exists b_guard_no_reopen on public.repair_orders;
drop function if exists public.guard_repair_order_no_reopen();
commit;
