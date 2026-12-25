-- Rolls back 20261225060718_task_customer: removes the customer of a task (those choices are lost). The constraint and index go with the column.
begin;
alter table public.schedule_tasks drop column if exists customer_id;
commit;
