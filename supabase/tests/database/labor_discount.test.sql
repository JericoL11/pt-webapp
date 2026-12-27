-- pgTAP tests for labor charges, the discount and the rule that an order's expenses wait for full payment. Run on a local database: `npx supabase test db`.
-- Everything is rolled back.

begin;
select * from no_plan();

create schema cf_tests;

create function cf_tests.act_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

create function cf_tests.as_system() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

grant usage on schema cf_tests to authenticated;
grant execute on all functions in schema cf_tests to authenticated;

insert into auth.users (id, email, aud, role) values
  ('b3000000-0000-0000-0000-000000000001', 'cf-admin@users.ptcebu.local',   'authenticated', 'authenticated'),
  ('b3000000-0000-0000-0000-000000000002', 'cf-manager@users.ptcebu.local', 'authenticated', 'authenticated'),
  ('b3000000-0000-0000-0000-000000000003', 'cf-service@users.ptcebu.local', 'authenticated', 'authenticated'),
  ('b3000000-0000-0000-0000-000000000004', 'cf-staff@users.ptcebu.local',   'authenticated', 'authenticated');
insert into public.employees (id, employee_type, first_name, last_name) values
  ('b4000000-0000-0000-0000-000000000001', 'office', 'Ann',  'Admin'),
  ('b4000000-0000-0000-0000-000000000002', 'office', 'Mark', 'Manager'),
  ('b4000000-0000-0000-0000-000000000003', 'office', 'Sara', 'Service'),
  ('b4000000-0000-0000-0000-000000000004', 'office', 'Stan', 'Staff');
insert into public.profiles (id, employee_id, username, role) values
  ('b3000000-0000-0000-0000-000000000001', 'b4000000-0000-0000-0000-000000000001', 'cf-admin',   'admin'),
  ('b3000000-0000-0000-0000-000000000002', 'b4000000-0000-0000-0000-000000000002', 'cf-manager', 'manager'),
  ('b3000000-0000-0000-0000-000000000003', 'b4000000-0000-0000-0000-000000000003', 'cf-service', 'service_admin'),
  ('b3000000-0000-0000-0000-000000000004', 'b4000000-0000-0000-0000-000000000004', 'cf-staff',   'staff');

insert into public.customers (id, name) values ('c0000000-0000-0000-0000-000000000001', 'LD Customer');

select cf_tests.act_as('b3000000-0000-0000-0000-000000000004'); -- Staff
insert into public.repair_orders (id, customer_id, ro_no, mobilization) values ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'LD-1', 1000);
insert into public.repair_order_labor (repair_order_id, description, amount) values ('c1000000-0000-0000-0000-000000000001', 'Engine', 6000), ('c1000000-0000-0000-0000-000000000001', 'Brakes', 3000);
select is((select labor_charge from public.repair_orders where id = 'c1000000-0000-0000-0000-000000000001'), 9000.00, 'labor charge is the sum of the lines');
select is((select total_quotation from public.repair_orders where id = 'c1000000-0000-0000-0000-000000000001'), 10000.00, 'and counts in the total');
select throws_ok($$update public.repair_orders set labor_charge = 1 where id = 'c1000000-0000-0000-0000-000000000001'$$, '42501', null, 'it cannot be typed over');
select throws_ok($$update public.repair_orders set discount_percent = 10 where id = 'c1000000-0000-0000-0000-000000000001'$$, '42501', null, 'Staff cannot give a discount');

insert into public.repair_orders (id, customer_id, ro_no) values ('c1000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'LD-2');
insert into public.repair_order_labor (repair_order_id, charge_type, description, amount) values ('c1000000-0000-0000-0000-000000000002', 'parts', 'Filter', 200), ('c1000000-0000-0000-0000-000000000002', 'labor', 'Fitting', 300);
select results_eq($$select labor_charge, parts_charge, total_quotation from public.repair_orders where id = 'c1000000-0000-0000-0000-000000000002'$$, $$values (500.00, 200.00, 500.00)$$, 'spare parts are a share of the charges');
select throws_ok($$update public.repair_orders set parts_charge = 1 where id = 'c1000000-0000-0000-0000-000000000002'$$, '42501', null, 'the spare parts total cannot be typed over');
select throws_ok($$update public.repair_order_labor set charge_type = 'labor' where description = 'Filter'$$, '42501', null, 'a line keeps its type');
select throws_ok($$update public.repair_order_labor set quantity = 2 where description = 'Filter'$$, '42501', null, 'and its quantity');

select cf_tests.act_as('b3000000-0000-0000-0000-000000000004'); -- Staff
update public.repair_orders set vat_enabled = true, mobilization = 100 where id = 'c1000000-0000-0000-0000-000000000002';
select results_eq($$select vat_amount, total_quotation from public.repair_orders where id = 'c1000000-0000-0000-0000-000000000002'$$, $$values (60.00, 660.00)$$, 'VAT is on spare parts and labor, not mobilization');
insert into public.payments (repair_order_id, amount) values ('c1000000-0000-0000-0000-000000000002', 600);
select is((select payment_status::text from public.repair_orders where id = 'c1000000-0000-0000-0000-000000000002'), 'partial', 'the VAT must be paid too');
insert into public.payments (repair_order_id, amount) values ('c1000000-0000-0000-0000-000000000002', 60);
select throws_ok($$update public.repair_orders set vat_enabled = false where id = 'c1000000-0000-0000-0000-000000000002'$$, '23514', null, 'VAT cannot be removed below what was paid');

select cf_tests.act_as('b3000000-0000-0000-0000-000000000002'); -- Manager
update public.repair_orders set discount_percent = 10 where id = 'c1000000-0000-0000-0000-000000000001';
select is((select total_quotation from public.repair_orders where id = 'c1000000-0000-0000-0000-000000000001'), 9000.00, '10% comes off all the charges');
select is((select discount_amount from public.repair_orders where id = 'c1000000-0000-0000-0000-000000000001'), 1000.00, 'the amount taken off');
insert into public.expenses (id, repair_order_id, category, amount) values ('c2000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'parts', 500);
insert into public.payments (repair_order_id, amount) values ('c1000000-0000-0000-0000-000000000001', 4000);
select throws_ok($$select public.transition_status('expense', 'c2000000-0000-0000-0000-000000000001', 'completed')$$, '23514', 'The repair order must be fully paid first', 'a part payment is not enough');
select throws_ok($$update public.repair_orders set discount_percent = 70 where id = 'c1000000-0000-0000-0000-000000000001'$$, '23514', null, 'a discount cannot go below what was paid');
select throws_ok($$update public.repair_order_labor set deleted_at = now() where description = 'Engine' and repair_order_id = 'c1000000-0000-0000-0000-000000000001'$$, '23514', null, 'nor can removing a charge');
insert into public.payments (repair_order_id, amount) values ('c1000000-0000-0000-0000-000000000001', 5000);
select is((select payment_status::text from public.repair_orders where id = 'c1000000-0000-0000-0000-000000000001'), 'paid', 'paying the discounted total pays the order');
select lives_ok($$select public.transition_status('expense', 'c2000000-0000-0000-0000-000000000001', 'completed')$$, 'now the expense can be completed');
select is((select profit from public.v_repair_order_totals where repair_order_id = 'c1000000-0000-0000-0000-000000000001'), 8500.00, 'profit is from the discounted total');
select lives_ok($$insert into public.expenses (category, amount) values ('fuel', 10)$$, 'overhead is entered');
select lives_ok($$select public.transition_status('expense', (select id from public.expenses where amount = 10 and repair_order_id is null), 'completed')$$, 'and completed without any order');
select lives_ok($$select public.transition_status('repair_order', 'c1000000-0000-0000-0000-000000000001', 'completed')$$, 'the order is completed');
select throws_ok($$insert into public.repair_order_labor (repair_order_id, description, amount) values ('c1000000-0000-0000-0000-000000000001', 'Late', 1)$$, '23514', null, 'its charges are locked');
select ok((select count(*) > 0 from public.audit_logs where table_name = 'repair_order_labor' and parent_id = 'c1000000-0000-0000-0000-000000000001'), 'the History gets the charges');

select * from finish();
rollback;
