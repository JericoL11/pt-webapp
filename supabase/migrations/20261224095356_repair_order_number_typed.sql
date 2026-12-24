-- The RO number (ro_no) is typed by staff from the paper repair order instead of being given by the database (RO-0001, ...).
-- It is required (the column is not null with a non-blank check), unique among live orders (repair_orders_ro_no_key), and can
-- be corrected while the order is pending, like any other field. Existing orders keep the number they have.

-- 1. The database no longer fills in a number -------------------------------------------------------------------------
drop trigger b_assign_ro_no on public.repair_orders;
drop function public.assign_ro_no();
drop sequence public.repair_order_seq;

-- ro_no must now be given on every insert (it no longer defaults to blank for the old trigger to fill).
alter table public.repair_orders alter column ro_no drop default;

-- 2. The number can be corrected (it was the only column this trigger kept fixed) --------------------------------------
drop trigger b_immutable_columns on public.repair_orders;

comment on column public.repair_orders.ro_no is 'The RO number typed from the paper repair order; unique among live orders.';
