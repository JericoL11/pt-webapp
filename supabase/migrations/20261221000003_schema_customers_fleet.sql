-- Database schema, part 3 of 7: customers (with VIP flag) and their vehicles.

create table public.customers (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (btrim(name) <> ''),
  contact_person text,
  phone          text,
  email          text,
  address        text,
  is_vip         boolean not null default false,
  vip_updated_by uuid references public.profiles (id),
  vip_updated_at timestamptz,
  created_at     timestamptz not null default now(),
  created_by     uuid references public.profiles (id),
  updated_at     timestamptz not null default now(),
  updated_by     uuid references public.profiles (id),
  deleted_at     timestamptz
);

-- Only Admin or Service Admin may set or change is_vip, on insert and on update.
-- Everyone else inserts a regular customer and cannot flip the flag.
-- vip_updated_by / vip_updated_at are stamped here and can never be written by a client.
create function public.guard_customer_vip()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_changed boolean;
begin
  v_changed := case tg_op when 'INSERT' then new.is_vip else new.is_vip is distinct from old.is_vip end;

  if v_changed then
    if v_uid is not null
       and not coalesce((select public.auth_role()) in ('admin', 'service_admin'), false) then
      raise exception 'Only Admin or Service Admin can change the VIP status' using errcode = '42501';
    end if;
    new.vip_updated_by := v_uid;
    new.vip_updated_at := now();
  elsif tg_op = 'UPDATE' then
    new.vip_updated_by := old.vip_updated_by;
    new.vip_updated_at := old.vip_updated_at;
  else
    new.vip_updated_by := null;
    new.vip_updated_at := null;
  end if;
  return new;
end;
$$;

create trigger b_guard_customer_vip before insert or update on public.customers
  for each row execute function public.guard_customer_vip();
create trigger c_set_audit_columns before insert or update on public.customers
  for each row execute function public.set_audit_columns();

create index customers_name_idx on public.customers (lower(name)) where deleted_at is null;
create index customers_vip_idx  on public.customers (is_vip) where is_vip and deleted_at is null;

create table public.vehicles (
  id             uuid primary key default gen_random_uuid(),
  customer_id    uuid not null references public.customers (id),
  unit_type      text,
  make_model     text,
  plate_no       text,
  chassis_no     text,
  serial_no      text,
  warranty_until date,
  notes          text,
  created_at     timestamptz not null default now(),
  created_by     uuid references public.profiles (id),
  updated_at     timestamptz not null default now(),
  updated_by     uuid references public.profiles (id),
  deleted_at     timestamptz,
  -- lets repair_orders prove that its vehicle belongs to its customer
  constraint vehicles_id_customer_key unique (id, customer_id),
  constraint vehicles_identifier_required check (
    coalesce(btrim(plate_no), '') <> '' or
    coalesce(btrim(chassis_no), '') <> '' or
    coalesce(btrim(serial_no), '') <> ''
  )
);

create trigger c_set_audit_columns before insert or update on public.vehicles
  for each row execute function public.set_audit_columns();

create index vehicles_customer_idx on public.vehicles (customer_id) where deleted_at is null;
create index vehicles_plate_idx    on public.vehicles (lower(plate_no)) where deleted_at is null;

revoke all on function public.guard_customer_vip() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- RLS. Everyone signed in can read, create and edit. Only back office (Admin, Manager,
-- Service Admin) can soft delete, and only they can see soft-deleted rows.
-- ---------------------------------------------------------------------------
alter table public.customers enable row level security;
alter table public.vehicles  enable row level security;

revoke all on public.customers, public.vehicles from public, anon, authenticated;
grant select, insert, update on public.customers to authenticated;
grant select, insert, update on public.vehicles  to authenticated;

create policy customers_select on public.customers for select to authenticated
  using ((select public.is_signed_in()) and (deleted_at is null or (select public.is_back_office())));
create policy customers_insert on public.customers for insert to authenticated
  with check ((select public.is_signed_in()) and deleted_at is null);
create policy customers_update on public.customers for update to authenticated
  using ((select public.is_signed_in()) and deleted_at is null)
  with check ((select public.is_signed_in()) and (deleted_at is null or (select public.is_back_office())));

create policy vehicles_select on public.vehicles for select to authenticated
  using ((select public.is_signed_in()) and (deleted_at is null or (select public.is_back_office())));
create policy vehicles_insert on public.vehicles for insert to authenticated
  with check ((select public.is_signed_in()) and deleted_at is null);
create policy vehicles_update on public.vehicles for update to authenticated
  using ((select public.is_signed_in()) and deleted_at is null)
  with check ((select public.is_signed_in()) and (deleted_at is null or (select public.is_back_office())));
