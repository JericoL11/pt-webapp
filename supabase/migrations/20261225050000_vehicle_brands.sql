-- Vehicle brands: a list the shop keeps (Vehicles > Brands). A vehicle points to one; renaming a brand renames it everywhere.
-- A brand is never deleted, only switched off: an inactive brand cannot be chosen again but stays on the vehicles that have it.

create table public.vehicle_brands (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (btrim(name) <> '' and char_length(name) <= 60),
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);
-- "Isuzu" and "ISUZU " are the same brand.
create unique index vehicle_brands_name_key on public.vehicle_brands (lower(btrim(name)));

alter table public.vehicles add column brand_id uuid references public.vehicle_brands (id);
create index vehicles_brand_idx on public.vehicles (brand_id) where deleted_at is null;

create function public.guard_vehicle_brand()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.brand_id is not null
     and (tg_op = 'INSERT' or new.brand_id is distinct from old.brand_id)
     and not exists (select 1 from public.vehicle_brands b where b.id = new.brand_id and b.is_active) then
    raise exception 'This brand is switched off' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_vehicle_brand() from public, anon, authenticated;
create trigger b_guard_vehicle_brand before insert or update on public.vehicles
  for each row execute function public.guard_vehicle_brand();

alter table public.vehicle_brands enable row level security;
revoke all on public.vehicle_brands from public, anon, authenticated;
grant select, insert, update on public.vehicle_brands to authenticated;

create policy vehicle_brands_select on public.vehicle_brands for select to authenticated
  using ((select public.is_signed_in()));
create policy vehicle_brands_insert on public.vehicle_brands for insert to authenticated
  with check ((select public.is_back_office()));
create policy vehicle_brands_update on public.vehicle_brands for update to authenticated
  using ((select public.is_back_office())) with check ((select public.is_back_office()));

create trigger c_set_audit_columns before insert or update on public.vehicle_brands
  for each row execute function public.set_audit_columns();
create trigger z_log_audit after insert or update or delete on public.vehicle_brands
  for each row execute function public.log_audit();

-- A starting list; the shop adds its own on the Brands page.
insert into public.vehicle_brands (name) values
  ('Caterpillar'), ('Daewoo'), ('Dongfeng'), ('FAW'), ('Ford'), ('Foton'), ('Fuso'), ('Hino'), ('Hyundai'), ('Isuzu'),
  ('JAC'), ('Kia'), ('Komatsu'), ('LiuGong'), ('Mitsubishi'), ('Nissan'), ('SDLG'), ('Shacman'), ('Sinotruk'), ('Toyota'),
  ('UD Trucks'), ('XCMG');
