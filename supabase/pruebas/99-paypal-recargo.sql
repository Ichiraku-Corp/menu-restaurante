-- Recargo de PayPal (Edgar 14/12, «recargo como venta»): el cliente que paga por PayPal manda 5 % más (26,40 → 27,72 y
-- 37,95 → 39,84 en diciembre) y el cobro no se confirmaba solo porque se buscaba el monto exacto. Ahora un PayPal que llega
-- hasta 6 % más (y 5 céntimos de redondeo) es ese cobro: se confirma solo, el cobro pasa a ser lo que llegó y lo de más queda
-- en la cuenta como «Recargo PayPal», que suma a lo vendido y al total, sin servicio ni descuento. Binance no cambia.
-- Cada bloque arma su caso dentro de una transacción que se deshace y, fuera de ella, afirma lo correcto.
-- Correr sola: psql -d <base con todo instalado> -f supabase/pruebas/99-paypal-recargo.sql
\set ON_ERROR_STOP 1
\set QUIET 1

create schema if not exists prueba;
create or replace function prueba.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'FALLÓ: %', msg; end if;
  raise notice 'ok: %', msg;
end $$;
-- Sin caja ni pedidos abiertos de otras pruebas (solo dentro del bloque); Mei (sala) y Sol (caja) con PIN, tasa 100 y servicio 10 %
create or replace function prueba.pp_preparar() returns jsonb language plpgsql as $$
begin
  update public.pos_orders set status = 'anulada' where status = 'abierta';
  update public.pos_sessions set status = 'cerrada', closed_at = now() where status = 'abierta';
  insert into public.staff (email, role) values ('tablet@prueba.test', 'sala'), ('puente@prueba.test', 'impresora') on conflict do nothing;
  insert into public.gestion_settings (id) values (1) on conflict do nothing;
  update public.gestion_settings set service_pct = 10;
  insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
    ('Mei Recargo', 'Maid nivel 1', false, extensions.crypt('8301', extensions.gen_salt('bf'))),
    ('Sol Recargo', 'Caja', true, extensions.crypt('8302', extensions.gen_salt('bf')));
  insert into public.pos_rates (rate_date, eur, source) values ((now() at time zone 'America/Caracas')::date, 100, 'prueba')
    on conflict (rate_date) do update set eur = 100;
  return jsonb_build_object('mei', (select max(id) from public.employees where name = 'Mei Recargo'),
    'sol', (select max(id) from public.employees where name = 'Sol Recargo'), 'gyozas', (select id from public.dishes where name = 'Gyozas'));
end $$;
create or replace function prueba.pp_intentar(q text) returns text language plpgsql as $$
begin
  execute q; return null;
exception when others then return sqlerrm;
end $$;

-- ============================================================================ 1
-- Cobro anotado por lo que vale la cuenta y, más tarde, la laptop trae el PayPal con el 5 % del cliente: se confirma solo
begin;
select x ->> 'mei' mei, x ->> 'sol' sol, x ->> 'gyozas' gyozas from prueba.pp_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8302', 0, 0) \g /dev/null
select public.pos_open(:mei, '8301', null, 'Nami') as oa \gset
select public.pos_add(:mei, '8301', :oa, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 3))) \g /dev/null
select public.pos_send(:mei, '8301', :oa) \g /dev/null
reset role;
select t.total as ta, t.subtotal - t.discount as ventas_a, t.service as serv_a from public.pos_totals(:oa) t \gset
set role authenticated;
select public.pos_pay(:sol, '8302', :oa, jsonb_build_array(jsonb_build_object('method', 'paypal', 'amount', :ta, 'device', 'Caja')), 'REF', false) \g /dev/null
-- Otro PayPal cobrado igual pero lo que llegó es 8 % más: eso no es el recargo, no se toca
select public.pos_open(:mei, '8301', null, 'Rin') as ob \gset
select public.pos_add(:mei, '8301', :ob, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8301', :ob) \g /dev/null
reset role;
select t.total as tb from public.pos_totals(:ob) t \gset
set role authenticated;
select public.pos_pay(:sol, '8302', :ob, jsonb_build_array(jsonb_build_object('method', 'paypal', 'amount', :tb, 'device', 'Caja')), 'REF', false) \g /dev/null
-- Y un Binance con 5 % de más: en Binance no hay recargo, sigue siendo el monto exacto
select public.pos_open(:mei, '8301', null, 'Kai') as oc \gset
select public.pos_add(:mei, '8301', :oc, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 1))) \g /dev/null
select public.pos_send(:mei, '8301', :oc) \g /dev/null
reset role;
select t.total as tc from public.pos_totals(:oc) t \gset
set role authenticated;
select public.pos_pay(:sol, '8302', :oc, jsonb_build_array(jsonb_build_object('method', 'binance', 'amount', :tc, 'device', 'Caja')), 'REF', false) \g /dev/null
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false) \g /dev/null
select round(:ta * 1.05, 2) as llego_a, round(:tb * 1.08, 2) as llego_b, round(:tc * 1.05, 2) as llego_c \gset
select public.pos_incoming_push(jsonb_build_array(
  jsonb_build_object('source', 'paypal', 'tx_id', 'PPNAMI0000000001', 'amount', :llego_a, 'currency', 'USD', 'payer', 'Nami', 'received_at', now() - interval '3 minutes'),
  jsonb_build_object('source', 'paypal', 'tx_id', 'PPRIN00000000002', 'amount', :llego_b, 'currency', 'USD', 'payer', 'Rin', 'received_at', now() - interval '2 minutes'),
  jsonb_build_object('source', 'binance', 'tx_id', 'BNKAI00000000003', 'amount', :llego_c, 'currency', 'USDT', 'payer', 'Kai', 'received_at', now() - interval '1 minute'))) \g /dev/null
-- Correrlo otra vez no suma el recargo dos veces
reset role;
select public.pos_match_incoming() \g /dev/null
set role authenticated;
reset role;
select (select verified_how = 'auto' and incoming_id is not null and amount = :llego_a and amount_ref = :llego_a from public.pos_payments where order_id = :oa and method = 'paypal') as p1_confirmado,
       (select recargo from public.pos_orders where id = :oa) as p1_recargo,
       (select t.total = :llego_a and t.paid = :llego_a and t.subtotal - t.discount = :ventas_a + round(:llego_a - :ta, 2) and t.service = :serv_a from public.pos_totals(:oa) t) as p1_totales,
       (select count(*) from public.pos_log where action = 'recargo_paypal' and order_id = :oa) as p1_log,
       (select verified_at is null and incoming_id is null and amount = :tb from public.pos_payments where order_id = :ob and method = 'paypal') as p1_ocho,
       (select recargo = 0 from public.pos_orders where id = :ob) as p1_ocho_sin,
       (select verified_at is null and amount = :tc from public.pos_payments where order_id = :oc and method = 'binance') as p1_binance,
       (select recargo = 0 from public.pos_orders where id = :oc) as p1_binance_sin,
       ((public.pos_session_report((select session_id from public.pos_orders where id = :oa)) -> 'totals' ->> 'sales')::numeric) as p1_ventas_caja,
       (select sum(t.subtotal - t.discount) from public.pos_orders o, public.pos_totals(o.id) t where o.id in (:oa, :ob, :oc)) as p1_ventas_esperadas,
       (select (m ->> 'amount')::numeric from jsonb_array_elements(public.pos_session_report((select session_id from public.pos_orders where id = :oa)) -> 'methods') m
         where m ->> 'method' = 'paypal') as p1_paypal_caja \gset
rollback;
select prueba.ok(:'p1_confirmado'::boolean, 'un PayPal que llega con el 5 % del cliente se confirma solo y el cobro pasa a ser lo que llegó');
select prueba.ok(:'p1_recargo'::numeric = round(:'llego_a'::numeric - :'ta'::numeric, 2) and :'p1_log'::int = 1,
  'lo de más queda en la cuenta como recargo, una sola vez aunque se vuelva a emparejar');
select prueba.ok(:'p1_totales'::boolean, 'el recargo suma a lo vendido y al total de la cuenta, sin servicio; lo pagado cuadra con el total');
select prueba.ok(:'p1_ventas_caja'::numeric = :'p1_ventas_esperadas'::numeric,
  'las ventas del cierre de caja incluyen el recargo');
select prueba.ok(:'p1_paypal_caja'::numeric = :'llego_a'::numeric + :'tb'::numeric,
  'en el cierre, PayPal suma lo que de verdad llegó (cuadra con la cuenta de PayPal)');
select prueba.ok(:'p1_ocho'::boolean and :'p1_ocho_sin'::boolean, 'un PayPal con 8 % de más no es el recargo: no se confirma ni se toca la cuenta');
select prueba.ok(:'p1_binance'::boolean and :'p1_binance_sin'::boolean, 'en Binance no hay recargo: con 5 % de más no se confirma');

-- ============================================================================ 2
-- La caja elige el PayPal que llegó al instante (aviso de PayPal) con el 5 % de más: el cobro se hace por la cuenta, la cuenta se
-- cierra sin vuelto y el recargo sale en el recibo. Uno con 8 % de más se rechaza como antes.
begin;
select x ->> 'mei' mei, x ->> 'sol' sol, x ->> 'gyozas' gyozas from prueba.pp_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8302', 0, 0) \g /dev/null
select public.pos_open(:mei, '8301', null, 'Sol') as oa \gset
select public.pos_add(:mei, '8301', :oa, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8301', :oa) \g /dev/null
reset role;
select t.total as ta from public.pos_totals(:oa) t \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false) \g /dev/null
select round(:ta * 1.05, 2) as llego_a, round(:ta * 1.08, 2) as llego_x \gset
select public.pos_incoming_push(jsonb_build_array(
  jsonb_build_object('source', 'paypal', 'tx_id', 'PPSOL00000000004', 'amount', :llego_a, 'currency', 'USD', 'payer', 'Sol', 'received_at', now()),
  jsonb_build_object('source', 'paypal', 'tx_id', 'PPLUZ00000000005', 'amount', :llego_x, 'currency', 'USD', 'payer', 'Luz', 'received_at', now()))) \g /dev/null
reset role;
select (select id from public.pos_incoming where tx_id = 'PPSOL00000000004') as inc_a, (select id from public.pos_incoming where tx_id = 'PPLUZ00000000005') as inc_x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select prueba.pp_intentar(format('select public.pos_pay(%s, %L, %s, %L::jsonb, %L, false)', :sol, '8302', :oa,
  jsonb_build_array(jsonb_build_object('method', 'paypal', 'amount', :ta, 'incoming_id', :inc_x, 'device', 'Caja')), 'REF')) as p2_error \gset
select public.pos_pay(:sol, '8302', :oa, jsonb_build_array(jsonb_build_object('method', 'paypal', 'amount', :ta, 'incoming_id', :inc_a, 'device', 'Caja')), 'REF', false) as p2_r \gset
reset role;
select (select status = 'cobrada' and recargo = round(:llego_a - :ta, 2) from public.pos_orders where id = :oa) as p2_cuenta,
       (select verified_how = 'elegido' and amount = :llego_a from public.pos_payments where order_id = :oa and method = 'paypal' and amount > 0) as p2_pago,
       (select count(*) from public.pos_payments where order_id = :oa and reference = 'vuelto') as p2_vueltos,
       (select t.total = t.paid from public.pos_totals(:oa) t) as p2_cuadra,
       (select body like '%Recargo PayPal%' from public.pos_print_jobs where printer = 'caja' order by id desc limit 1) as p2_recibo \gset
rollback;
select prueba.ok(:'p2_error' like '%tiene que ser el mismo monto que llegó%', 'la caja no puede usar un PayPal con 8 % de más: ' || coalesce(:'p2_error', 'sin error'));
select prueba.ok(:'p2_cuenta'::boolean and :'p2_pago'::boolean, 'la caja elige el PayPal con el 5 % de más: se cobra por la cuenta y el recargo queda en ella');
select prueba.ok(:'p2_vueltos'::int = 0 and :'p2_cuadra'::boolean, 'sin vuelto: lo pagado cuadra con el total (con el recargo)');
select prueba.ok(:'p2_recibo'::boolean, 'el recibo dice «Recargo PayPal»');

-- ============================================================================ 3
-- Un abono por PayPal (cuenta todavía abierta) con el recargo: el recargo espera a que la cuenta se cobre entera
begin;
select x ->> 'mei' mei, x ->> 'sol' sol, x ->> 'gyozas' gyozas from prueba.pp_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8302', 0, 0) \g /dev/null
select public.pos_open(:mei, '8301', null, 'Zoe') as oa \gset
select public.pos_add(:mei, '8301', :oa, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 4))) \g /dev/null
select public.pos_send(:mei, '8301', :oa) \g /dev/null
reset role;
select t.total as ta, round(t.total / 2, 2) as mitad from public.pos_totals(:oa) t \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false) \g /dev/null
select round(:mitad * 1.05, 2) as llego \gset
select public.pos_incoming_push(jsonb_build_array(
  jsonb_build_object('source', 'paypal', 'tx_id', 'PPZOE00000000006', 'amount', :llego, 'currency', 'USD', 'payer', 'Zoe', 'received_at', now()))) \g /dev/null
reset role;
select id as inc_z from public.pos_incoming where tx_id = 'PPZOE00000000006' \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_pay(:sol, '8302', :oa, jsonb_build_array(jsonb_build_object('method', 'paypal', 'amount', :mitad, 'incoming_id', :inc_z, 'device', 'Caja')), 'REF', true) \g /dev/null
reset role;
select public.pos_match_incoming() \g /dev/null
set role authenticated;
reset role;
select (select status = 'abierta' and recargo = 0 from public.pos_orders where id = :oa) as p3_espera \gset
set role authenticated;
select public.pos_pay(:sol, '8302', :oa, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', round(:ta - :mitad, 2), 'device', 'Caja')), 'REF', false) \g /dev/null
reset role;
select (select status = 'cobrada' and recargo = round(:llego - :mitad, 2) from public.pos_orders where id = :oa) as p3_cobrada,
       (select t.total = t.paid from public.pos_totals(:oa) t) as p3_cuadra \gset
rollback;
select prueba.ok(:'p3_espera'::boolean, 'con la cuenta abierta (un abono) el recargo todavía no se pone');
select prueba.ok(:'p3_cobrada'::boolean and :'p3_cuadra'::boolean, 'al cobrarse la cuenta entera, el recargo del abono por PayPal queda en ella y cuadra');

select prueba.ok(public.pos_paypal_recargo_ok(37.95, 39.84) and public.pos_paypal_recargo_ok(26.40, 27.72)
  and not public.pos_paypal_recargo_ok(37.95, 37.95) and not public.pos_paypal_recargo_ok(37.95, 40.99) and not public.pos_paypal_recargo_ok(0, 1),
  'los dos PayPal de diciembre son recargo; el monto exacto, más de 6 % o un cobro en cero no');
\echo 'TODAS LAS PRUEBAS DEL RECARGO DE PAYPAL PASARON'
