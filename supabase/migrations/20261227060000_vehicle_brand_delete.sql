-- A brand that no vehicle has can be deleted (soft), like a vehicle type; its History stays. A brand in use is only switched off.

alter table public.vehicle_brands add column deleted_at timestamptz;

-- A deleted brand's name can be added again.
drop index public.vehicle_brands_name_key;
create unique index vehicle_brands_name_key on public.vehicle_brands (lower(btrim(name))) where deleted_at is null;

create or replace function public.guard_vehicle_brand()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.brand_id is not null
     and (tg_op = 'INSERT' or new.brand_id is distinct from old.brand_id)
     and not exists (select 1 from public.vehicle_brands b where b.id = new.brand_id and b.is_active and b.deleted_at is null) then
    raise exception 'This brand is switched off' using errcode = '23514';
  end if;
  return new;
end;
$$;

create function public.guard_vehicle_brand_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.deleted_at is not null and old.deleted_at is null and exists (
    select 1 from public.vehicles v join public.customers c on c.id = v.customer_id
    where v.brand_id = new.id and v.deleted_at is null and c.deleted_at is null
  ) then
    raise exception 'This brand has vehicles' using errcode = '23503';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_vehicle_brand_delete() from public, anon, authenticated;
create trigger b_guard_vehicle_brand_delete before update on public.vehicle_brands
  for each row execute function public.guard_vehicle_brand_delete();

drop policy vehicle_brands_update on public.vehicle_brands;
create policy vehicle_brands_update on public.vehicle_brands for update to authenticated
  using ((select public.is_back_office()) and deleted_at is null) with check ((select public.is_back_office()));
