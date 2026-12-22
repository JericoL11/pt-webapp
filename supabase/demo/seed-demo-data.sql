-- DEMO DATA for looking at the Reports page and the Excel exports. NOT a migration: nothing runs it automatically
-- (`supabase db reset` only loads supabase/seed.sql, which does not exist).
--
-- Every demo row has an id that starts with 'de000000-' and a visible tag ([DEMO] before a customer's name, (DEMO) after an
-- employee's last name, "Demo:" in expense descriptions, RO-D### repair order numbers), so supabase/demo/remove-demo-data.sql
-- can delete exactly these rows and nothing else. Safe to run twice: if demo data is already there it changes nothing.
--
-- What it adds (dates are relative to today, so the default Reports period shows them):
--   20 customers (3 VIP) with a unit each · 20 mechanics and helpers (14 + 6)
--   20 recent repair orders (14 completed and paid, 3 pending, 3 cancelled)         -> Repair orders, Monthly P&L, Warranty
--   20 older completed repair orders with a balance (10 partial, 10 unpaid), spread over the aging groups -> Collectibles
--   completed tasks of 2 people on every completed order (all 20 people appear)      -> Per mechanic
--   about 20 completed expenses in the last three months plus those of the older orders -> Expenses by category
-- Run: npx supabase db query --linked -f supabase/demo/seed-demo-data.sql   (or --local; see supabase/demo/README.md)

do $demo$
declare
  t text;
begin
  if exists (select 1 from public.customers where id::text like 'de000000-%') then
    raise notice 'Demo data is already there. Nothing was changed.';
    return;
  end if;

  -- Skip only the app's own triggers (numbering, status guards, audit log) while the rows go in. Foreign keys stay on.
  -- If anything below fails the whole block is rolled back, including this.
  foreach t in array array['employees', 'customers', 'vehicles', 'repair_orders', 'payments', 'expenses', 'schedule_tasks'] loop
    execute format('alter table public.%I disable trigger user', t);
  end loop;

  -- 20 mechanics and helpers ----------------------------------------------------------------------------------------------
  insert into public.employees (id, employee_no, employee_type, first_name, last_name, field_position)
  select ('de000000-0000-0000-0001-' || lpad(n::text, 12, '0'))::uuid,
         'MEC-' || (9900 + n),
         'field',
         (array['Felipe','Randy','Angelo','Ronil','Jilbert','Roel','Richard','Nick','Jopeter','Rogien',
                'Mario','Nena','Hugo','Ramil','Dante','Carlo','Benjie','Arnel','Lito','Jun'])[n],
         (array['Reyes','Santos','Cruz','Bautista','Ocampo','Garcia','Mendoza','Torres','Flores','Ramos',
                'Aquino','Villanueva','Castillo','Navarro','Salazar','Domingo','Pascual','Soriano','Mercado','Lim'])[n] || ' (DEMO)',
         (case when n <= 14 then 'mechanic' else 'helper' end)::public.field_position
  from generate_series(1, 20) n;

  -- 20 customers (3 VIP), one unit each -----------------------------------------------------------------------------------
  insert into public.customers (id, name, is_vip, address)
  select ('de000000-0000-0000-0002-' || lpad(n::text, 12, '0'))::uuid,
         '[DEMO] ' || (array['Cebu Logistics Inc.','Visayas Haulers','Mactan Freight Co.','Vineyard Construction Inc.','Co Ban Kiat Hardware',
                             'S.Y Builders and Developers','Cordova Total Services','Borgonia Trucking','Phil. Yousheng Construction','Lapu-Lapu Aggregates',
                             'Metro Cebu Ready Mix','Southern Cargo Lines','Talisay Quarry Corp.','Minglanilla Transport','Danao Heavy Equipment',
                             'Consolacion Builders','Toledo Mining Services','Carcar Cement Haulers','Naga Road Works','Bogo Farm Supply'])[n],
         n in (1, 7, 13),
         'Cebu'
  from generate_series(1, 20) n;

  insert into public.vehicles (id, customer_id, unit_type, make_model, plate_no)
  select ('de000000-0000-0000-0003-' || lpad(n::text, 12, '0'))::uuid,
         ('de000000-0000-0000-0002-' || lpad(n::text, 12, '0'))::uuid,
         (array['Prime mover','Dump truck','Tractor head','Boom truck','Delivery van'])[(n % 5) + 1],
         (array['Sinotruck N7 380HP','Sinotruck Howo','NKK 6330','LW300FN','Foton Tornado'])[(n % 5) + 1],
         'DMO ' || (1000 + n)
  from generate_series(1, 20) n;

  -- 40 repair orders: 1..20 recent (14 completed and paid, 3 pending, 3 cancelled), 21..40 older, completed, with a balance ----
  insert into public.repair_orders (id, ro_no, doc_no, ro_date, customer_id, vehicle_id, reported_problem, scope_of_repair, is_warranty,
                                    labor_charge, mobilization, miscellaneous, mechanic_overtime, status, payment_status)
  select ('de000000-0000-0000-0004-' || lpad(seq::text, 12, '0'))::uuid,
         'RO-D' || lpad(seq::text, 3, '0'),
         'DOC-D' || lpad(seq::text, 3, '0'),
         case when seq <= 20 then current_date - (seq * 4 + 2) else current_date - (8 + (seq - 20) * 6) end,
         ('de000000-0000-0000-0002-' || lpad(c::text, 12, '0'))::uuid,
         ('de000000-0000-0000-0003-' || lpad(c::text, 12, '0'))::uuid,
         (array['Change oil service','Low power','Brake noise','Overheating','Transmission slipping','Electrical fault'])[(seq % 6) + 1],
         (array['Change oil and filters','Checked fuse box, scanned with OBD tool','Replaced brake pads and drums','Flushed radiator, replaced thermostat',
                'Rebuilt transmission','Repaired wiring and replaced relay'])[(seq % 6) + 1],
         seq % 5 = 0,
         8000 + (seq * 1350 % 24000),
         (seq % 3) * 1000,
         (seq % 4) * 500,
         (seq % 6) * 250,
         (case when seq <= 14 or seq > 20 then 'completed' when seq <= 17 then 'pending' else 'cancelled' end)::public.workflow_status,
         (case when seq <= 14 then 'paid' when seq <= 20 then 'unpaid' when seq % 2 = 1 then 'partial' else 'unpaid' end)::public.payment_status
  from (select s as seq,
               case when s <= 20 then ((s - 1) % 20) + 1 else (((s - 20) + 9) % 20) + 1 end as c
        from generate_series(1, 40) s) o;

  -- payments: the recent completed orders are paid in full, every second older order has paid 40% -------------------------------
  insert into public.payments (id, repair_order_id, paid_on, amount, reference)
  select ('de000000-0000-0000-0005-' || lpad(ro.seq::text, 12, '0'))::uuid,
         ro.id,
         ro.ro_date + case when ro.seq <= 20 then 5 else 7 end,
         case when ro.seq <= 20 then ro.total_quotation else round(ro.total_quotation * 0.4, 2) end,
         'DEMO-PAY-' || ro.seq
  from (select r.*, substring(r.ro_no from 5)::int as seq from public.repair_orders r where r.id::text like 'de000000-%') ro
  where ro.seq <= 14 or (ro.seq > 20 and ro.seq % 2 = 1);

  -- completed tasks: two people on each completed order (all 20 people appear), one pending task on each pending order --------
  insert into public.schedule_tasks (id, task_date, employee_id, repair_order_id, title, status, service_note)
  select ('de000000-0000-0000-0007-' || lpad((ro.seq * 10 + k)::text, 12, '0'))::uuid,
         ro.ro_date,
         ('de000000-0000-0000-0001-' || lpad((((ro.seq * 2 - 2 + k - 1) % 20) + 1)::text, 12, '0'))::uuid,
         ro.id,
         case k when 1 then 'Repair work' else 'Road test and clean up' end,
         'completed',
         'Demo: work completed and tested.'
  from (select r.*, substring(r.ro_no from 5)::int as seq from public.repair_orders r where r.id::text like 'de000000-%') ro
  cross join generate_series(1, 2) k
  where ro.status = 'completed';

  insert into public.schedule_tasks (id, task_date, employee_id, repair_order_id, title, status)
  select ('de000000-0000-0000-0007-' || lpad((ro.seq * 10 + 1)::text, 12, '0'))::uuid,
         current_date + (ro.seq - 14),
         ('de000000-0000-0000-0001-' || lpad((((ro.seq - 1) % 20) + 1)::text, 12, '0'))::uuid,
         ro.id,
         'Repair work',
         'pending'
  from (select r.*, substring(r.ro_no from 5)::int as seq from public.repair_orders r where r.id::text like 'de000000-%') ro
  where ro.status = 'pending';

  -- expenses: one on every completed order, one pending on each pending order, and shop overhead ------------------------------
  insert into public.expenses (id, repair_order_id, expense_date, category, description, amount, status)
  select ('de000000-0000-0000-0006-' || lpad(ro.seq::text, 12, '0'))::uuid,
         ro.id,
         ro.ro_date,
         (array['parts','fuel','meals','transportation','tools','outsourced','parts'])[(ro.seq % 7) + 1]::public.expense_category,
         'Demo: ' || (array['spare parts','fuel for the service truck','crew meals','delivery of parts','tools','machine shop work','spare parts'])[(ro.seq % 7) + 1],
         800 + (ro.seq * 377 % 5000),
         (case when ro.status = 'pending' then 'pending' else 'completed' end)::public.workflow_status
  from (select r.*, substring(r.ro_no from 5)::int as seq from public.repair_orders r where r.id::text like 'de000000-%') ro
  where ro.status <> 'cancelled';

  insert into public.expenses (id, repair_order_id, expense_date, category, description, amount, status)
  select ('de000000-0000-0000-0006-' || lpad((100 + k)::text, 12, '0'))::uuid,
         null,
         current_date - (k * 9),
         (array['other','fuel','transportation','tools','meals','other','parts','fuel'])[k]::public.expense_category,
         'Demo: ' || (array['shop electricity','shop truck fuel','parts delivery','small tools','staff meals','shop water','shop supplies','wrong entry'])[k],
         500 + k * 410,
         (case when k = 7 then 'pending' when k = 8 then 'cancelled' else 'completed' end)::public.workflow_status
  from generate_series(1, 8) k;

  foreach t in array array['employees', 'customers', 'vehicles', 'repair_orders', 'payments', 'expenses', 'schedule_tasks'] loop
    execute format('alter table public.%I enable trigger user', t);
  end loop;

  raise notice 'Demo data added: 20 customers, 20 mechanics and helpers, 40 repair orders. Remove it with supabase/demo/remove-demo-data.sql.';
end
$demo$;
