-- A simple schedule or appointment can name the customer it is for. A repair order task takes its customer from the order,
-- so it never has one of its own.
alter table public.schedule_tasks add column customer_id uuid references public.customers (id);

alter table public.schedule_tasks
  add constraint schedule_tasks_customer_not_on_order check (customer_id is null or repair_order_id is null);

create index schedule_tasks_customer_idx on public.schedule_tasks (customer_id) where deleted_at is null and customer_id is not null;
