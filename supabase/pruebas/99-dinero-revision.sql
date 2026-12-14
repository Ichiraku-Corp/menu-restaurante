-- Revisión nocturna del 14/12, lo de dinero (se publica cuando Edgar lo confirme en la app):
--  1. Un premio de la tarjeta de puntos (Ref 0) sin enviar no cambia de cantidad: subirla daba más platos gratis.
--  2. Yummy solo en los pedidos de Yummy y nunca como propina (el cierre no lo revisa y Yummy solo paga lo del pedido).
--  3. El cliente se anota solo en un pedido abierto: pasar pedidos cobrados a otra cédula le daba sellos a quien no los ganó.
--  4. pos_find_customer (cédula, teléfono y correo completos) ya no la llama ninguna tablet.
-- Correr sola: psql -d <base con todo instalado> -f supabase/pruebas/99-dinero-revision.sql
\set ON_ERROR_STOP 1
\set QUIET 1

create schema if not exists prueba;
create or replace function prueba.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'FALLÓ: %', msg; end if;
  raise notice 'ok: %', msg;
end $$;
create or replace function prueba.dr_preparar() returns jsonb language plpgsql as $$
begin
  update public.pos_orders set status = 'anulada' where status = 'abierta';
  update public.pos_sessions set status = 'cerrada', closed_at = now() where status = 'abierta';
  insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
  insert into public.gestion_settings (id) values (1) on conflict do nothing;
  update public.gestion_settings set service_pct = 10;
  insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
    ('Kai Revision', 'Maid nivel 1', false, extensions.crypt('8401', extensions.gen_salt('bf'))),
    ('Luz Revision', 'Caja', true, extensions.crypt('8402', extensions.gen_salt('bf')));
  insert into public.pos_rates (rate_date, eur, source) values ((now() at time zone 'America/Caracas')::date, 100, 'prueba')
    on conflict (rate_date) do update set eur = 100;
  return jsonb_build_object('kai', (select max(id) from public.employees where name = 'Kai Revision'),
    'luz', (select max(id) from public.employees where name = 'Luz Revision'),
    'agua', (select id from public.dishes where name = 'Agua'), 'gyozas', (select id from public.dishes where name = 'Gyozas'));
end $$;
create or replace function prueba.dr_intentar(q text) returns text language plpgsql as $$
begin
  execute q; return '';
exception when others then return sqlerrm;
end $$;
-- (los intentos corren como la tablet)
grant usage on schema prueba to authenticated;
grant execute on function prueba.dr_intentar(text) to authenticated;

-- ============================================================================ 1
begin;
select x ->> 'kai' kai, x ->> 'luz' luz, x ->> 'agua' agua, x ->> 'gyozas' gyozas from prueba.dr_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:luz, '8402', 0, 0) \g /dev/null
select public.pos_open(:kai, '8401', null, 'Zoe') as oa \gset
select public.pos_add(:kai, '8401', :oa, jsonb_build_array(jsonb_build_object('dish_id', :agua, 'qty', 2), jsonb_build_object('dish_id', :gyozas, 'qty', 1))) \g /dev/null
reset role;
select id as agua_linea from public.pos_items where order_id = :oa and dish_id = :agua \gset
set role authenticated;
select public.pos_canje(:luz, '8402', :oa, jsonb_build_array(jsonb_build_object('id', :agua_linea, 'qty', 2))) \g /dev/null
select prueba.dr_intentar(format('select public.pos_item_edit(%s, %L, %s, 4, %L)', :kai, '8401', :agua_linea, '')) as err_qty \gset
select prueba.dr_intentar(format('select public.pos_item_edit(%s, %L, %s, 2, %L)', :kai, '8401', :agua_linea, 'sin hielo')) as err_nota \gset
select public.pos_send(:kai, '8401', :oa) \g /dev/null
reset role;
select prueba.ok(:'err_qty' like '%premio de la tarjeta de puntos: la cantidad no se cambia%',
  'el premio de la tarjeta (2 Agua en Ref 0, sin enviar) no se puede subir a 4: ' || :'err_qty');
select prueba.ok(:'err_nota' = '' and (select notes = 'sin hielo' and qty = 2 and unit_price = 0 and status = 'enviado' from public.pos_items where id = :agua_linea),
  'la nota del premio sí se cambia, y sale a cocina con 2 en Ref 0');
rollback;

-- ============================================================================ 2
begin;
select x ->> 'kai' kai, x ->> 'luz' luz, x ->> 'agua' agua, x ->> 'gyozas' gyozas from prueba.dr_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:luz, '8402', 0, 0) \g /dev/null
-- Un para llevar normal (Feria): pagarlo «por Yummy» ya no pasa
select public.pos_open(:kai, '8401', null, 'Sol') as ob \gset
select public.pos_add(:kai, '8401', :ob, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:kai, '8401', :ob) \g /dev/null
reset role;
select t.total as tb from public.pos_totals(:ob) t \gset
set role authenticated;
select prueba.dr_intentar(format('select public.pos_pay(%s, %L, %s, %L::jsonb, %L, false)', :luz, '8402', :ob,
  jsonb_build_array(jsonb_build_object('method', 'yummy', 'amount', :tb, 'device', 'Caja')), 'REF')) as err_otro \gset
-- Un pedido de Yummy: se cobra por Yummy como siempre, pero la propina no puede ir por Yummy
select public.pos_open_delivery(:kai, '8401', '', '', '', 0, 'yummy') as oy \gset
select public.pos_add(:kai, '8401', :oy, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 1))) \g /dev/null
select public.pos_send(:kai, '8401', :oy) \g /dev/null
reset role;
select t.total as ty from public.pos_totals(:oy) t \gset
set role authenticated;
select prueba.dr_intentar(format('select public.pos_pay(%s, %L, %s, %L::jsonb, %L, false)', :luz, '8402', :oy,
  jsonb_build_array(jsonb_build_object('method', 'yummy', 'amount', :ty, 'device', 'Caja'), jsonb_build_object('method', 'yummy', 'amount', 1, 'tip', true, 'device', 'Caja')), 'REF')) as err_propina \gset
select prueba.dr_intentar(format('select public.pos_pay(%s, %L, %s, %L::jsonb, %L, false)', :luz, '8402', :oy,
  jsonb_build_array(jsonb_build_object('method', 'yummy', 'amount', :ty, 'device', 'Caja')), 'REF')) as err_yummy \gset
reset role;
select prueba.ok(:'err_otro' like 'Yummy solo se usa en los pedidos de Yummy%' and (select status from public.pos_orders where id = :ob) = 'abierta',
  'un para llevar normal no se puede cobrar «por Yummy» (el cierre no lo revisa): ' || :'err_otro');
select prueba.ok(:'err_propina' = 'La propina no puede ir por Yummy', 'la propina no puede ir por Yummy: ' || :'err_propina');
select prueba.ok(:'err_yummy' = '' and (select status from public.pos_orders where id = :oy) = 'cobrada'
  and (select count(*) from public.pos_payments where order_id = :oy and method = 'yummy') = 1, 'un pedido de Yummy se sigue cobrando por Yummy');
rollback;

-- ============================================================================ 3
begin;
select x ->> 'kai' kai, x ->> 'luz' luz, x ->> 'agua' agua, x ->> 'gyozas' gyozas from prueba.dr_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:luz, '8402', 0, 0) \g /dev/null
select public.pos_open(:kai, '8401', null, 'Rin') as oc \gset
select public.pos_add(:kai, '8401', :oc, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:kai, '8401', :oc) \g /dev/null
select public.pos_set_customer(:kai, '8401', :oc, 'V-30111222', 'Rin Revision', '04141110000', '', false) \g /dev/null
reset role;
select t.total as tc from public.pos_totals(:oc) t \gset
set role authenticated;
select public.pos_pay(:luz, '8402', :oc, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :tc, 'device', 'Caja')), 'REF', true) \g /dev/null
select prueba.dr_intentar(format('select public.pos_set_customer(%s, %L, %s, %L, %L, %L, %L, false)', :kai, '8401', :oc, 'V-30999888', 'Nami Amiga', '04149990000', '')) as err_cobrada \gset
reset role;
select prueba.ok((select c.name from public.pos_orders o join public.customers c on c.id = o.customer_id where o.id = :oc) = 'Rin Revision',
  'en el pedido abierto se anota el cliente como siempre');
select prueba.ok(:'err_cobrada' = 'Ese pedido ya está cerrado: el cliente se anota antes de cobrar'
  and (select c.name from public.pos_orders o join public.customers c on c.id = o.customer_id where o.id = :oc) = 'Rin Revision',
  'un pedido ya cobrado no se pasa a otra cédula (sus sellos siguen con quien lo pagó): ' || :'err_cobrada');
rollback;

-- ============================================================================ 4
select prueba.ok(not has_function_privilege('authenticated', 'public.pos_find_customer(bigint, text, text)', 'execute')
  and not has_function_privilege('anon', 'public.pos_find_customer(bigint, text, text)', 'execute'),
  'pos_find_customer (cédula, teléfono y correo completos) ya no la puede llamar una tablet');
