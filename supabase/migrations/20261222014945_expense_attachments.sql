-- Expenses, step 7: Service Admin may edit a pending expense, and an expense can carry up to 5 attachments
-- (receipt photos and PDFs). The files live in a private Storage bucket; this table records who added what.

-- ---------------------------------------------------------------------------
-- 1. Admin, Manager and Service Admin may edit a pending expense (before: Admin and Manager only).
-- ---------------------------------------------------------------------------
drop policy expenses_update on public.expenses;
create policy expenses_update on public.expenses for update to authenticated
  using (deleted_at is null and status = 'pending' and (select public.is_back_office()))
  with check ((select public.is_back_office()));

-- ---------------------------------------------------------------------------
-- 2. expense_attachments: one row per file. The file's path is "<expense id>/<random>.<ext>" in the
--    expense-attachments bucket. Staff see the attachments of their own expenses only (the same rule as the expense itself).
-- ---------------------------------------------------------------------------
create table public.expense_attachments (
  id           uuid primary key default gen_random_uuid(),
  expense_id   uuid not null references public.expenses (id),
  storage_path text not null unique,
  file_name    text not null check (btrim(file_name) <> '' and char_length(file_name) <= 200),
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size_bytes   integer not null check (size_bytes > 0 and size_bytes <= 5242880),
  created_at   timestamptz not null default now(),
  created_by   uuid references public.profiles (id),
  updated_at   timestamptz not null default now(),
  updated_by   uuid references public.profiles (id),
  deleted_at   timestamptz,
  constraint expense_attachments_path_in_folder check (storage_path like expense_id::text || '/%')
);

create index expense_attachments_expense_idx on public.expense_attachments (expense_id) where deleted_at is null;

-- At most 5 files per expense. The expense row is locked first, so two uploads at the same moment cannot both pass.
create function public.guard_attachment_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  perform 1 from public.expenses e where e.id = new.expense_id for update;
  select count(*) into v_count from public.expense_attachments a where a.expense_id = new.expense_id and a.deleted_at is null;
  if v_count >= 5 then
    raise exception 'An expense can have at most 5 attachments.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_attachment_limit() from public, anon, authenticated;

create trigger b_guard_attachment_limit before insert on public.expense_attachments
  for each row execute function public.guard_attachment_limit();
create trigger b_guard_immutable before update on public.expense_attachments
  for each row execute function public.guard_immutable_columns('expense_id', 'storage_path', 'file_name', 'content_type', 'size_bytes');
create trigger c_set_audit_columns before insert or update on public.expense_attachments
  for each row execute function public.set_audit_columns();
create trigger z_log_audit after insert or update or delete on public.expense_attachments
  for each row execute function public.log_audit();

alter table public.expense_attachments enable row level security;
revoke all on public.expense_attachments from public, anon, authenticated;
grant select, insert, update on public.expense_attachments to authenticated;

create policy expense_attachments_select on public.expense_attachments for select to authenticated
  using (
    (select public.is_back_office())
    or (deleted_at is null and exists (select 1 from public.expenses e where e.id = expense_id))
  );
-- Anyone who can see a pending expense may add a file to it.
create policy expense_attachments_insert on public.expense_attachments for insert to authenticated
  with check (
    (select public.is_signed_in()) and deleted_at is null
    and exists (select 1 from public.expenses e where e.id = expense_id and e.status = 'pending' and e.deleted_at is null)
  );
-- Only back office removes one (a soft delete), and only while the expense is pending.
create policy expense_attachments_update on public.expense_attachments for update to authenticated
  using (
    deleted_at is null and (select public.is_back_office())
    and exists (select 1 from public.expenses e where e.id = expense_id and e.status = 'pending' and e.deleted_at is null)
  )
  with check ((select public.is_back_office()));

-- ---------------------------------------------------------------------------
-- 3. History: an attachment's changes belong to its expense (log_audit() is replaced with one new case).
-- ---------------------------------------------------------------------------
create or replace function public.log_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_row     jsonb;
  v_old     jsonb;
  v_action  public.audit_action;
  v_changed text[];
  v_old_d   jsonb;
  v_new_d   jsonb;
  v_remarks text;
  v_parent_table text;
  v_parent_id    uuid;
  v_name    text;
  v_role    public.app_role;
begin
  if tg_op = 'INSERT' then
    v_row := to_jsonb(new);
    v_action := 'create';
    v_new_d := v_row;
  elsif tg_op = 'DELETE' then
    v_row := to_jsonb(old);
    v_action := 'delete';
    v_old_d := v_row;
  else
    v_row := to_jsonb(new);
    v_old := to_jsonb(old);

    select array_agg(k order by k) into v_changed
    from jsonb_object_keys(v_row) as k
    where k not in ('updated_at', 'updated_by') and (v_row -> k) is distinct from (v_old -> k);

    if v_changed is null then
      return null;
    end if;

    if v_old ->> 'deleted_at' is null and v_row ->> 'deleted_at' is not null then
      v_action := 'delete';
      v_old_d := v_old;
    elsif v_changed = array['status'] then
      v_action := 'status_change';
      v_old_d := jsonb_build_object('status', v_old -> 'status');
      v_new_d := jsonb_build_object('status', v_row -> 'status');
      v_remarks := nullif(btrim(coalesce(current_setting('app.audit_remarks', true), '')), '');
    else
      v_action := 'update';
      select jsonb_object_agg(k, v_old -> k), jsonb_object_agg(k, v_row -> k)
        into v_old_d, v_new_d
      from unnest(v_changed) as k;
    end if;
  end if;

  -- the record this one belongs to, so its details page can show child changes too
  case tg_table_name
    when 'payments', 'repair_order_mechanics' then
      v_parent_table := 'repair_orders';  v_parent_id := (v_row ->> 'repair_order_id')::uuid;
    when 'expenses', 'schedule_tasks' then
      if v_row ->> 'repair_order_id' is not null then
        v_parent_table := 'repair_orders'; v_parent_id := (v_row ->> 'repair_order_id')::uuid;
      end if;
    when 'expense_attachments' then
      v_parent_table := 'expenses';       v_parent_id := (v_row ->> 'expense_id')::uuid;
    when 'vehicles', 'repair_orders' then
      v_parent_table := 'customers';      v_parent_id := (v_row ->> 'customer_id')::uuid;
    when 'profiles' then
      v_parent_table := 'employees';      v_parent_id := (v_row ->> 'employee_id')::uuid;
    else
      null;
  end case;

  if v_uid is not null then
    select p.role, btrim(e.first_name || ' ' || e.last_name)
      into v_role, v_name
    from public.profiles p
    join public.employees e on e.id = p.employee_id
    where p.id = v_uid;
  end if;

  insert into public.audit_logs (
    table_name, record_id, parent_table, parent_id, action, changed_fields,
    old_data, new_data, remarks, actor_id, actor_name, actor_role
  ) values (
    tg_table_name, (v_row ->> 'id')::uuid, v_parent_table, v_parent_id, v_action, v_changed,
    v_old_d, v_new_d, v_remarks,
    case when v_role is not null then v_uid end, v_name, v_role
  );

  return null;
end;
$$;

-- Staff may read the history of attachments on the expenses they can see.
drop policy audit_logs_select on public.audit_logs;
create policy audit_logs_select on public.audit_logs for select to authenticated
  using (
    (select public.auth_role()) = 'admin'
    or ((select public.auth_role()) in ('manager', 'service_admin') and table_name <> 'profiles')
    or (
      (select public.auth_role()) = 'staff'
      and (
        table_name in ('customers', 'vehicles', 'repair_orders', 'repair_order_mechanics', 'payments')
        or (table_name = 'expenses'
            and exists (select 1 from public.expenses x where x.id = audit_logs.record_id))
        or (table_name = 'expense_attachments'
            and exists (select 1 from public.expenses x where x.id = audit_logs.parent_id))
        or (table_name = 'schedule_tasks'
            and exists (select 1 from public.schedule_tasks t where t.id = audit_logs.record_id))
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 4. The private Storage bucket. 5 MB per file; JPEG, PNG, WebP or PDF only (the bucket itself refuses anything else).
--    The first folder of a file's path is its expense id, so the rules below follow the expense rules:
--    read what you can see, add to a pending expense, and (back office only) remove from a pending expense.
--    There is no update rule: a file is never replaced.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('expense-attachments', 'expense-attachments', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy expense_files_select on storage.objects for select to authenticated
  using (
    bucket_id = 'expense-attachments'
    and exists (select 1 from public.expenses e where e.id::text = (storage.foldername(name))[1])
  );
create policy expense_files_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'expense-attachments' and (select public.is_signed_in())
    and exists (select 1 from public.expenses e
                where e.id::text = (storage.foldername(name))[1] and e.status = 'pending' and e.deleted_at is null)
  );
create policy expense_files_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'expense-attachments' and (select public.is_back_office())
    and exists (select 1 from public.expenses e
                where e.id::text = (storage.foldername(name))[1] and e.status = 'pending' and e.deleted_at is null)
  );
