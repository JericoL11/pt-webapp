-- Undo 20261227060000_vehicle_brand_delete. Deleted brands come back switched off, renamed so their names cannot clash.

drop trigger b_guard_vehicle_brand_delete on public.vehicle_brands;
drop function public.guard_vehicle_brand_delete();

create or replace function public.guard_vehicle_brand()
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

drop policy vehicle_brands_update on public.vehicle_brands;
create policy vehicle_brands_update on public.vehicle_brands for update to authenticated
  using ((select public.is_back_office())) with check ((select public.is_back_office()));

alter table public.vehicle_brands disable trigger user;
update public.vehicle_brands set name = left(name, 40) || ' (deleted ' || left(id::text, 8) || ')' where deleted_at is not null;
alter table public.vehicle_brands enable trigger user;

drop index public.vehicle_brands_name_key;
alter table public.vehicle_brands drop column deleted_at;
create unique index vehicle_brands_name_key on public.vehicle_brands (lower(btrim(name)));

delete from supabase_migrations.schema_migrations where version = '20261227060000';
