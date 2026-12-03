-- Auditoría del 30/11, hallazgos de caja (K1 a K12) que Edgar aprobó: lo que se arregla en la base.
-- Cada bloque va en una transacción que se deshace al final: no deja pedidos ni turnos que estorben a las demás pruebas.
-- (K6 y K12 son solo de la tablet: pruebas-navegador/aud-caja.js.)
\set ON_ERROR_STOP 1
\set QUIET 1
select (select id from public.employees where name = 'Cajera Prueba') caja, (select id from public.employees where name = 'Mesera Prueba') mesera,
       (select id from public.dishes where jsonb_array_length(coalesce(variants, '[]'::jsonb)) = 0 and available order by id limit 1) plato,
       (now() at time zone 'America/Caracas')::date hoy \gset

-- ==== K1 · «A cuenta» y Yummy no pueden pasar de lo que falta por cobrar
begin;
update public.pos_orders set status = 'anulada', closed_at = coalesce(closed_at, now()) where status = 'abierta';
update public.pos_sessions set status = 'cerrada', closed_at = now() where status = 'abierta';
update public.employees set tab_limit = 1000 where id = :mesera;
select public.pos_tab_balance(:mesera) as deuda0 \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:caja, '1111', 50, 0) as ses \gset
select public.pos_open(:mesera, '2222', null, 'K1 cuenta') as o1 \gset
select public.pos_add(:mesera, '2222', :o1, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :o1) \g /dev/null
select (public.pos_order(:o1) -> 'totals' ->> 'total')::numeric as t1 \gset
select prueba.falla(format('select public.pos_pay(%s, %L, %s, %L, %L)', :caja, '1111', :o1,
  jsonb_build_array(jsonb_build_object('method', 'cuenta', 'amount', :t1 + 20, 'tab_employee_id', :mesera, 'device', 'Caja')), 'REF'),
  'no pueden pasar de lo que falta', 'K1: «A cuenta» por Ref 20 más de lo que falta no se anota (antes salían $20 de la gaveta como vuelto)');
select public.pos_open_delivery(:mesera, '2222', 'Kai', '', '', 0, 'yummy') as oy \gset
select public.pos_add(:mesera, '2222', :oy, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :oy) \g /dev/null
select (public.pos_order(:oy) -> 'totals' ->> 'total')::numeric as ty \gset
select prueba.falla(format('select public.pos_pay(%s, %L, %s, %L, %L)', :caja, '1111', :oy,
  jsonb_build_array(jsonb_build_object('method', 'yummy', 'amount', :ty + 50, 'device', 'Caja')), 'REF'),
  'no pueden pasar de lo que falta', 'K1: Yummy tampoco pasa de lo que falta (no tenía tope)');
reset role;
select prueba.ok(not exists (select 1 from public.pos_payments where session_id = :ses and reference = 'vuelto') and public.pos_tab_balance(:mesera) = :deuda0,
  'K1: no salió ningún vuelto de la gaveta ni cambió la deuda de la compañera');
set role authenticated;
-- Lo justo sí, y si además paga en efectivo, el vuelto sale de ese efectivo
select public.pos_pay(:caja, '1111', :oy, jsonb_build_array(jsonb_build_object('method', 'yummy', 'amount', :ty, 'device', 'Caja')), 'REF') ->> 'closed' as cy \gset
select public.pos_pay(:caja, '1111', :o1, jsonb_build_array(jsonb_build_object('method', 'cuenta', 'amount', :t1, 'tab_employee_id', :mesera, 'device', 'Caja'),
                                                            jsonb_build_object('method', 'efectivo_usd', 'amount', 5, 'device', 'Caja')), 'REF') -> 'change' as ch1 \gset
reset role;
select prueba.ok(:'cy'::boolean and (:'ch1'::jsonb ->> 'amount')::numeric = 5
                 and (select sum(amount) from public.pos_payments where order_id = :o1 and method = 'efectivo_usd') = 0,
  'K1: Yummy por lo que falta cierra la cuenta; «A cuenta» por lo que falta más $5 en efectivo da $5 de vuelto (sale de ese efectivo)');
-- Cuenta dividida: el tope es lo que le falta a esa persona
set role authenticated;
select public.pos_open(:mesera, '2222', null, 'K1 dividida') as o2 \gset
select public.pos_add(:mesera, '2222', :o2, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 2))) \g /dev/null
select public.pos_send(:mesera, '2222', :o2) \g /dev/null
select (public.pos_order(:o2) -> 'items' -> 0 ->> 'id') as i2 \gset
select public.pos_set_split(:caja, '1111', :o2, jsonb_build_object('n', 2, 'units', jsonb_build_object(:'i2', '[1, 2]'::jsonb))) \g /dev/null
select (select (x ->> 'total')::numeric from jsonb_array_elements(public.pos_order(:o2) -> 'split_totals') x where (x ->> 'person')::int = 1) as p1 \gset
select prueba.falla(format('select public.pos_pay(%s, %L, %s, %L, %L, true)', :caja, '1111', :o2,
  jsonb_build_array(jsonb_build_object('method', 'cuenta', 'amount', :p1 + 3, 'person', 1, 'tab_employee_id', :mesera, 'device', 'Caja')), 'REF'),
  'no pueden pasar de lo que falta', 'K1: en una cuenta dividida, «A cuenta» no pasa de lo que le falta a esa persona');
reset role;
rollback;

-- ==== K2 · el mismo cobro que llega dos veces (respuesta perdida) se anota una sola vez
begin;
update public.pos_orders set status = 'anulada', closed_at = coalesce(closed_at, now()) where status = 'abierta';
update public.pos_sessions set status = 'cerrada', closed_at = now() where status = 'abierta';
insert into public.pos_rates (rate_date, eur, source) values (:'hoy', 100, 'prueba') on conflict (rate_date) do update set eur = 100, source = 'prueba';
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:caja, '1111', 0, 0) as ses \gset
select public.pos_open(:mesera, '2222', null, 'K2 entre dos') as o \gset
select public.pos_add(:mesera, '2222', :o, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 2))) \g /dev/null
select public.pos_send(:mesera, '2222', :o) \g /dev/null
select (public.pos_order(:o) -> 'totals' ->> 'total')::numeric as t \gset
select jsonb_build_array(jsonb_build_object('method', 'punto_debito', 'amount', round(:t / 2 * 100, 2), 'device', 'Caja')) as abono \gset
select public.pos_pay(p_emp => :caja, p_pin => '1111', p_order => :o, p_payments => :'abono', p_partial => true, p_op => 'audcajaK2abono01') as r1 \gset
-- La respuesta se perdió y la tablet (o la laptop) manda lo mismo otra vez
select public.pos_pay(p_emp => :caja, p_pin => '1111', p_order => :o, p_payments => :'abono', p_partial => true, p_op => 'audcajaK2abono01') as r2 \gset
reset role;
select prueba.ok((:'r2'::jsonb ->> 'repetido')::boolean and (:'r2'::jsonb ->> 'closed')::boolean is false
                 and (select count(*) from public.pos_payments where order_id = :o) = 1 and (select status from public.pos_orders where id = :o) = 'abierta',
  'K2: el abono repetido con el mismo número de operación se anota una vez y la mesa sigue abierta (antes la cerraba)');
set role authenticated;
-- Otro abono de verdad (otra operación) sí se anota y cierra la cuenta
select public.pos_pay(p_emp => :caja, p_pin => '1111', p_order => :o, p_payments => :'abono', p_partial => true, p_op => 'audcajaK2abono02') ->> 'closed' as c3 \gset
reset role;
select prueba.ok(:'c3'::boolean and (select count(*) from public.pos_payments where order_id = :o) = 2, 'K2: la segunda persona (otra operación) sí paga y se cierra');
rollback;

-- ==== K3 · «Revisar» no se gasta con pedidos abiertos, y el primer conteo guarda lo esperado en ese momento
begin;
update public.pos_orders set status = 'anulada', closed_at = coalesce(closed_at, now()) where status = 'abierta';
update public.pos_sessions set status = 'cerrada', closed_at = now() where status = 'abierta';
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:caja, '1111', 20, 0) as ses \gset
select public.pos_open(:mesera, '2222', null, 'K3 abierta') as o \gset
select public.pos_add(:mesera, '2222', :o, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :o) \g /dev/null
select (public.pos_order(:o) -> 'totals' ->> 'total')::numeric as t \gset
select prueba.falla(format('select public.pos_cash_blind(%s, %L, %L)', :caja, '1111', '{"efectivo_usd": 0}'), '1 pedido abierto',
  'K3: con un pedido abierto no se guarda el conteo ciego («Revisar y enviar»)');
select prueba.falla(format('select public.pos_cash_preview(%s, %L, %L)', :caja, '1111', '{}'), '1 pedido abierto', 'K3: ni la vista previa del cierre');
reset role;
select prueba.ok((select blind_at is null from public.pos_sessions where id = :ses), 'K3: el conteo ciego sigue sin gastar: el efectivo esperado no se ve');
set role authenticated;
select public.pos_pay(:caja, '1111', :o, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :t, 'device', 'Caja')), 'REF') \g /dev/null
select public.pos_cash_blind(:caja, '1111', format('{"efectivo_usd": %s}', :t + 20)::jsonb) \g /dev/null
reset role;
select prueba.ok((select (blind_expected ->> 'efectivo_usd')::numeric = :t + 20 and (blind_expected ->> 'efectivo_bs')::numeric = 0 from public.pos_sessions where id = :ses),
  'K3: junto al primer conteo queda lo esperado en ese momento ($ ' || (:t + 20) || ': fondo de $20 + lo cobrado)');
-- Después de «Revisar» llega otro cliente y paga en efectivo: el conteo final es otro, pero la diferencia no cambió
set role authenticated;
select public.pos_open(:mesera, '2222', null, 'K3 después') as o2 \gset
select public.pos_add(:mesera, '2222', :o2, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :o2) \g /dev/null
select public.pos_pay(:caja, '1111', :o2, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :t, 'device', 'Caja')), 'REF') \g /dev/null
select public.pos_cash_close(:caja, '1111', prueba.conteo(format('{"efectivo_usd": %s}', 2 * :t + 20)::jsonb), '') \g /dev/null
reset role;
select data -> 'session' as s from public.pos_reports where session_id = :ses and data ->> 'kind' is null order by id desc limit 1 \gset
select prueba.ok((:'s'::jsonb -> 'blind_expected' ->> 'efectivo_usd')::numeric = :t + 20 and (:'s'::jsonb -> 'blind_count' ->> 'efectivo_usd')::numeric = :t + 20
                 and (:'s'::jsonb -> 'expected' ->> 'efectivo_usd')::numeric = 2 * :t + 20 and (:'s'::jsonb -> 'counted' ->> 'efectivo_usd')::numeric = 2 * :t + 20,
  'K3: el correo trae lo esperado al primer conteo y al cierre, para comparar las diferencias y no los conteos');
rollback;

-- ==== K4 · una caja que quedó abierta de un turno anterior
begin;
update public.pos_orders set status = 'anulada', closed_at = coalesce(closed_at, now()) where status = 'abierta';
update public.pos_sessions set status = 'cerrada', closed_at = now() where status = 'abierta';
-- Mei abrió hace dos días a las 18:02 y no se cerró; una mesa de esa noche quedó abierta
insert into public.pos_sessions (opened_by, opened_at, opening_usd) values (:caja, (:'hoy'::date - 2 + time '18:02') at time zone 'America/Caracas', 30) returning id as sv \gset
insert into public.pos_orders (kind, label, opened_by, opened_at, service_pct) values ('llevar', 'K4 de esa noche', :mesera, (:'hoy'::date - 2 + time '21:00') at time zone 'America/Caracas', 0)
  returning id as oa \gset
insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status, created_by, sent_at)
  select :oa, id, name, 1, 10, 'enviado', :mesera, now() - interval '40 hours' from public.dishes where id = :plato;
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_open(:mesera, '2222', null, 'K4 de hoy') as oh \gset
select public.pos_add(:mesera, '2222', :oh, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :oh) \g /dev/null
select (public.pos_order(:oh) -> 'totals' ->> 'total')::numeric as th \gset
select public.pos_state() -> 'session' as st \gset
select prueba.ok((:'st'::jsonb ->> 'vieja')::boolean, 'K4: la tablet sabe que la caja abierta es de un turno anterior');
select prueba.ok((public.pos_cash_summary() ->> 'vieja')::boolean, 'K4: y el arqueo también lo dice');
select prueba.falla(format('select public.pos_pay(%s, %L, %s, %L)', :caja, '1111', :oh, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :th, 'device', 'Caja'))),
  'ciérrala con el conteo', 'K4: lo de hoy no se cobra dentro del turno de hace dos días');
select prueba.falla(format('select public.pos_tab_pay(%s, %L, %s, %L)', :caja, '1111', :mesera, '[{"method": "efectivo_usd", "amount": 5}]'),
  'ciérrala con el conteo', 'K4: tampoco los abonos del personal');
select prueba.falla(format('select public.pos_cash_open(%s, %L, 0, 0)', :caja, '1111'), 'del ' || to_char(:'hoy'::date - 2, 'DD/MM'),
  'K4: «Abrir caja» dice de qué día es la caja que sigue abierta');
-- La mesa de esa noche sí se cobra (para poder cerrar), y el cierre no lo traban los pedidos de hoy
select public.pos_pay(:caja, '1111', :oa, '[{"method": "efectivo_usd", "amount": 10, "device": "Caja"}]', 'REF') ->> 'closed' as ca \gset
select public.pos_cash_close(:caja, '1111', prueba.conteo('{"efectivo_usd": 40}'), 'Cierre del turno anterior') ->> 'status' as cerr \gset
select public.pos_cash_open(:caja, '1111', 20, 0) as nueva \gset
select public.pos_pay(:caja, '1111', :oh, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :th, 'device', 'Caja'))) ->> 'closed' as ch \gset
reset role;
select prueba.ok(:'ca'::boolean and :'cerr' = 'cerrada' and :'ch'::boolean
                 and (select session_id from public.pos_orders where id = :oa) = :sv and (select session_id from public.pos_orders where id = :oh) = :nueva
                 and (select status from public.pos_orders where id = :oh) = 'cobrada',
  'K4: se cobra lo de esa noche, se cierra ese turno con su conteo (los pedidos de hoy no lo traban) y lo de hoy se cobra en la caja de hoy');
select prueba.ok(not (public.pos_cash_summary_core(:nueva) ->> 'vieja')::boolean, 'K4: la caja de hoy no es vieja');
-- Un turno que cierra pasada la medianoche no es «de otro día»
select prueba.ok(public.pos_dia_turno('2026-11-30 00:30-04') = '2026-11-29' and public.pos_dia_turno('2026-11-29 18:02-04') = '2026-11-29'
                 and public.pos_dia_turno('2026-11-30 11:00-04') = '2026-11-30' and not public.pos_caja_vieja(now() - interval '3 hours'),
  'K4: el turno que abrió a las 18:02 y cierra a las 00:30 es del mismo día; al día siguiente a las 11:00 ya es otro');
rollback;

-- ==== K5 · un faltante en efectivo no se tapa con un sobrante en otro método
begin;
update public.pos_orders set status = 'anulada', closed_at = coalesce(closed_at, now()) where status = 'abierta';
update public.pos_sessions set status = 'cerrada', closed_at = now() where status = 'abierta';
insert into public.pos_rates (rate_date, eur, source) values (:'hoy', 100, 'prueba') on conflict (rate_date) do update set eur = 100, source = 'prueba';
update public.gestion_settings set alert_emails = 'alertas@prueba.test', alert_cash_diff = 5;
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:caja, '1111', 60, 0) as ses \gset
select public.pos_open(:mesera, '2222', null, 'K5 efectivo') as o \gset
select public.pos_add(:mesera, '2222', :o, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :o) \g /dev/null
select (public.pos_order(:o) -> 'totals' ->> 'total')::numeric as t \gset
select public.pos_pay(:caja, '1111', :o, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :t, 'device', 'Caja'))) \g /dev/null
-- Faltan $50 en la gaveta y en pago móvil se anotan Bs 5.000 (Ref 50) de más: la suma da Ref 0
select public.pos_cash_close(:caja, '1111', prueba.conteo(format('{"efectivo_usd": %s, "pago_movil": 5000}', 10 + :t)::jsonb), '') \g /dev/null
reset role;
select prueba.ok(exists (select 1 from public.pos_reports where data ->> 'kind' = 'alerta' and data ->> 'clave' = 'cierre-' || :ses
                         and data ->> 'titulo' like '%Efectivo $%' and data -> 'lineas' ->> 1 like '%Efectivo $: falta $ 50,00%'
                         and data -> 'lineas' ->> 1 like '%Pago móvil: sobra Bs 5.000,00%'),
  'K5: le llega la alerta al dueño aunque la suma dé cero: falta efectivo y sobra pago móvil');
rollback;

-- ==== K7 · una tasa escrita a mano que se aleja más de 20 % de la del BCV no entra
begin;
delete from public.pos_rates where source like 'bcv%' or rate_date >= :'hoy'::date - 1;
insert into public.pos_rates (rate_date, eur, source) values (:'hoy'::date - 1, 288.9, 'bcv'), (:'hoy', 289.56, 'bcv');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select prueba.falla(format('select public.pos_set_rate(289561, %L, %s, %L)', 'manual', :caja, '1111'), '20 %',
  'K7: «289.561» leído como 289 mil no se guarda (antes quedaba la carta y los cobros mil veces más caros)');
select prueba.falla(format('select public.pos_set_rate(200, %L, %s, %L)', 'manual', :caja, '1111'), '20 %', 'K7: ni una que se aleje más de 20 % hacia abajo');
select public.pos_set_rate(289.561, 'manual', :caja, '1111') \g /dev/null
select prueba.falla(format('select public.pos_set_rate(28.9561, %L, %s, %L)', 'manual', :caja, '1111'), '20 %',
  'K7: con la de hoy ya corregida a mano, se sigue comparando con la última del BCV');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false) \g /dev/null
select public.pos_set_rate(400, 'bcv', null, null, :'hoy'::date + 1) \g /dev/null
reset role;
select prueba.ok((select eur from public.pos_rates where rate_date = :'hoy') = 289.561 and (select eur from public.pos_rates where rate_date = :'hoy'::date + 1) = 400,
  'K7: la escrita bien entra con sus decimales, y la del BCV que trae la laptop entra aunque salte mucho');
rollback;

-- ==== K8 · una salida de caja se puede anular con motivo
begin;
update public.pos_orders set status = 'anulada', closed_at = coalesce(closed_at, now()) where status = 'abierta';
update public.pos_sessions set status = 'cerrada', closed_at = now() where status = 'abierta';
insert into public.pos_rates (rate_date, eur, source) values (:'hoy', 100, 'prueba') on conflict (rate_date) do update set eur = 100, source = 'prueba';
insert into public.staff (email, role) values ('dueno@prueba.test', 'dueño') on conflict (email) do update set role = 'dueño';
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:caja, '1111', 10, 1000) as ses \gset
select public.pos_cash_out(:caja, '1111', 'efectivo_usd', 500, 'Pago del delivery') \g /dev/null
reset role;
select id as sal from public.pos_payments where session_id = :ses and cash_out_reason = 'Pago del delivery' \gset
select (public.pos_cash_summary_core(:ses) -> 'methods' -> 'efectivo_usd' ->> 'amount')::numeric as usd0 \gset
set role authenticated;
select prueba.falla(format('select public.pos_cash_out_void(%s, %L, %s, %L)', :mesera, '2222', :sal, 'Era en bolívares'), 'permiso', 'K8: anular una salida pide quien cobra');
select prueba.falla(format('select public.pos_cash_out_void(%s, %L, %s, %L)', :caja, '1111', :sal, ''), 'motivo', 'K8: y el motivo');
select public.pos_cash_out_void(:caja, '1111', :sal, 'Era en bolívares, no en dólares') \g /dev/null
select prueba.falla(format('select public.pos_cash_out_void(%s, %L, %s, %L)', :caja, '1111', :sal, 'Otra vez'), 'ya está anulada', 'K8: una salida anulada no se anula dos veces');
select public.pos_cash_out(:caja, '1111', 'efectivo_bs', 500, 'Pago del delivery') \g /dev/null
reset role;
select coalesce((public.pos_cash_summary_core(:ses) -> 'methods' -> 'efectivo_usd' ->> 'amount')::numeric, 0) as usd1,
       (public.pos_cash_summary_core(:ses) -> 'methods' -> 'efectivo_bs' ->> 'amount')::numeric as bs1 \gset
select prueba.ok(:usd0 = -500 and :usd1 = 0 and :bs1 = -500, 'K8: anulada la salida de $500, el efectivo $ esperado vuelve a lo de antes y queda la de Bs 500 bien escrita');
select public.pos_session_report(:ses) as rep \gset
select prueba.ok((select count(*) = 2 and count(*) filter (where x -> 'anulada' ->> 'motivo' = 'Era en bolívares, no en dólares' and x -> 'anulada' ->> 'por' like 'Cajera%'
                                                       and (x ->> 'amount')::numeric = 500 and x ->> 'method' = 'efectivo_usd') = 1
                  from jsonb_array_elements(:'rep'::jsonb -> 'outs') x),
  'K8: el cierre muestra las dos salidas: la anulada con su monto, quién y por qué');
select prueba.ok(exists (select 1 from public.pos_log where action = 'anular_salida' and employee_id = :caja and (detail ->> 'monto')::numeric = 500
                         and detail ->> 'motivo' = 'Era en bolívares, no en dólares'), 'K8: la anulación queda en el registro de la caja');
set role authenticated;
select public.pos_open(:mesera, '2222', null, 'K8 cobro') as o \gset
select public.pos_add(:mesera, '2222', :o, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :o) \g /dev/null
select public.pos_pay(:caja, '1111', :o, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', (public.pos_order(:o) -> 'totals' ->> 'total')::numeric, 'device', 'Caja'))) \g /dev/null
reset role;
select id as cobro from public.pos_payments where order_id = :o \gset
set role authenticated;
select prueba.falla(format('select public.pos_cash_out_void(%s, %L, %s, %L)', :caja, '1111', :cobro, 'No era'), 'no es una salida', 'K8: un cobro no se anula como salida');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false) \g /dev/null
select public.gestion_contador(:'hoy'::date) -> 'gastos' as g \gset
reset role;
select prueba.ok((select count(*) from jsonb_array_elements(:'g'::jsonb) x where x ->> 'concepto' = 'Pago del delivery') = 1,
  'K8: al contador le llega solo la salida que vale (la anulada no es un gasto)');
rollback;

-- ==== K9 · cobrar a un cliente que no quiere dar sus datos, con motivo, contado en el cierre
begin;
update public.pos_orders set status = 'anulada', closed_at = coalesce(closed_at, now()) where status = 'abierta';
update public.pos_sessions set status = 'cerrada', closed_at = now() where status = 'abierta';
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:caja, '1111', 0, 0) as ses \gset
select public.pos_open(:mesera, '2222', null, 'K9 sin datos') as o \gset
select public.pos_add(:mesera, '2222', :o, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :o) \g /dev/null
select jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', (public.pos_order(:o) -> 'totals' ->> 'total')::numeric, 'device', 'Caja')) as pago \gset
select prueba.falla(format('select public.pos_pay(p_emp => %s, p_pin => %L, p_order => %s, p_payments => %L, p_sin_datos => %L)', :caja, '1111', :o, :'pago', 'x'),
  'motivo', 'K9: sin motivo no se cobra como «no quiere dar datos»');
select public.pos_pay(p_emp => :caja, p_pin => '1111', p_order => :o, p_payments => :'pago', p_sin_datos => 'No quiso dar sus datos') \g /dev/null
reset role;
select prueba.ok((select sin_datos = 'No quiso dar sus datos' and status = 'cobrada' from public.pos_orders where id = :o)
                 and exists (select 1 from public.pos_log where action = 'cobro_sin_datos' and order_id = :o and employee_id = :caja),
  'K9: el pedido queda cobrado con el motivo y queda en el registro');
select prueba.ok((public.pos_cash_summary_core(:ses) ->> 'sin_datos')::int = 1, 'K9: «Caja» lo cuenta en el resumen del turno');
select public.pos_session_report(:ses) as rep \gset
select prueba.ok((:'rep'::jsonb -> 'totals' ->> 'sin_datos')::int = 1 and :'rep'::jsonb -> 'sin_datos' -> 0 ->> 'reason' = 'No quiso dar sus datos'
                 and :'rep'::jsonb -> 'sin_datos' -> 0 ->> 'by' like 'Cajera%' and :'rep'::jsonb -> 'sin_datos' -> 0 ->> 'order' = 'Para llevar: K9 sin datos',
  'K9: el correo del cierre los cuenta y dice cuál, por qué y quién cobró');
update public.gestion_settings set report_emails = '' where id = 1;
set role authenticated;
select public.pos_cash_close(:caja, '1111', prueba.conteo(), '') \g /dev/null
reset role;
select prueba.ok((select body from public.pos_print_jobs where printer = 'caja' and body like '^CIERRE DE CAJA%' order by id desc limit 1) ~ 'Sin datos del cliente +1',
  'K9: y el cierre impreso (sin correos configurados) también');
rollback;

-- ==== K10 · si cambió la cuenta o la tasa mientras se cobraba, se avisa
begin;
update public.pos_orders set status = 'anulada', closed_at = coalesce(closed_at, now()) where status = 'abierta';
update public.pos_sessions set status = 'cerrada', closed_at = now() where status = 'abierta';
insert into public.pos_rates (rate_date, eur, source) values (:'hoy', 100, 'prueba') on conflict (rate_date) do update set eur = 100, source = 'prueba';
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:caja, '1111', 0, 0) as ses \gset
select public.pos_open(:mesera, '2222', null, 'K10') as o \gset
select public.pos_add(:mesera, '2222', :o, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :o) \g /dev/null
select (public.pos_order(:o) -> 'totals' ->> 'total')::numeric as t \gset
-- Mientras la cajera cobra, otra tablet le agrega un plato
select public.pos_add(:mesera, '2222', :o, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :o) \g /dev/null
select prueba.falla(format('select public.pos_pay(p_emp => %s, p_pin => %L, p_order => %s, p_payments => %L, p_partial => true, p_total => %s, p_rate => 100)', :caja, '1111', :o,
  jsonb_build_array(jsonb_build_object('method', 'punto_debito', 'amount', :t * 100, 'device', 'Caja')), :t), 'La cuenta cambió', 'K10: si le agregaron un plato, el cobro se rechaza con «La cuenta cambió»');
select (public.pos_order(:o) -> 'totals' ->> 'total')::numeric as t2 \gset
-- A medianoche entra la tasa del día siguiente
reset role;
update public.pos_rates set eur = 110 where rate_date = :'hoy';
set role authenticated;
select prueba.falla(format('select public.pos_pay(p_emp => %s, p_pin => %L, p_order => %s, p_payments => %L, p_total => %s, p_rate => 100)', :caja, '1111', :o,
  jsonb_build_array(jsonb_build_object('method', 'punto_debito', 'amount', :t2 * 100, 'device', 'Caja')), :t2), 'La cuenta cambió', 'K10: si cambió la tasa y se paga en bolívares, también');
select public.pos_pay(p_emp => :caja, p_pin => '1111', p_order => :o, p_payments => jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :t2, 'device', 'Caja')),
                      p_total => :t2, p_rate => 100) ->> 'closed' as c \gset
reset role;
select prueba.ok(:'c'::boolean, 'K10: si se paga en dólares la tasa no cambia nada y se cobra');
rollback;

-- ==== K11 · la tasa del viernes vale el fin de semana y los feriados
begin;
delete from public.pos_rates;
-- El BCV publicó el jueves 26/11 la del viernes 27 y el viernes en la tarde la del lunes 30
insert into public.pos_rates (rate_date, eur, source) values ('2026-11-26', 287, 'bcv'), ('2026-11-27', 288, 'bcv'), ('2026-11-30', 289, 'bcv');
select prueba.ok(not public.pos_rate_vieja('2026-11-28') and not public.pos_rate_vieja('2026-11-29') and not public.pos_rate_vieja('2026-11-30'),
  'K11: el sábado y el domingo vale la del viernes (y el lunes la suya): no dice «es de otro día»');
delete from public.pos_rates where rate_date = '2026-11-30';
select prueba.ok(not public.pos_rate_vieja('2026-11-29') and public.pos_rate_vieja('2026-11-30'),
  'K11: si el lunes (día hábil) no tiene la suya, sí avisa');
-- Lunes 30 feriado: el viernes el BCV publicó la del martes 1/12
insert into public.pos_rates (rate_date, eur, source) values ('2026-12-01', 290, 'bcv');
select prueba.ok(not public.pos_rate_vieja('2026-11-30'), 'K11: un feriado (el BCV saltó al martes) usa la del último día hábil sin avisar');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select prueba.ok(public.pos_state() ? 'rate_vieja', 'K11: la tablet recibe si la tasa está vieja');
reset role;
rollback;

\echo 'TODAS LAS PRUEBAS DE LA AUDITORÍA DE CAJA PASARON'
