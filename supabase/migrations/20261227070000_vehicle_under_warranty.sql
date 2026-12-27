-- A vehicle's warranty is now a switch (under_warranty), not an end date. Vehicles whose warranty has not passed start
-- switched on. vehicles.warranty_until and warranty_months are no longer read or written by the app; the columns stay for
-- now, so the app that is live while this is released keeps working.

alter table public.vehicles add column under_warranty boolean not null default false;

-- The copy is not a change anyone made: keep it out of "last changed" and the History.
alter table public.vehicles disable trigger user;
update public.vehicles set under_warranty = true where warranty_until >= (now() at time zone 'Asia/Manila')::date;
alter table public.vehicles enable trigger user;
