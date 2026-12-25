-- Removes vehicle brands. The brands, and which vehicle had which, are lost.
drop trigger b_guard_vehicle_brand on public.vehicles;
drop function public.guard_vehicle_brand();
alter table public.vehicles drop column brand_id;
drop table public.vehicle_brands;
