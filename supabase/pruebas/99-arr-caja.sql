-- Arreglos de caja y cobro de la revisión del 25/11: pagos de Binance/PayPal comprobados (u2), doble toque en abonos y
-- mercancía (u5), cuenta dividida cobrada dos veces (u7), cuenta vacía con abono (u8), carreras al cobrar (i7, i8),
-- tarifa del delivery (m1), aviso de cobro fuera de caja (m6) y notas en la comanda (m8).
\set ON_ERROR_STOP 1
\set QUIET 1
select (select id from public.employees where name = 'Cajera Prueba') caja, (select id from public.employees where name = 'Mesera Prueba') mesera,
       (select id from public.dishes where jsonb_array_length(coalesce(variants, '[]'::jsonb)) = 0 and available order by id limit 1) plato,
       not exists (select 1 from public.pos_sessions where status = 'abierta') hay_que_abrir, now() as t0 \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
\if :hay_que_abrir
select public.pos_cash_open(:caja, '1111', 0, 0);
\endif

-- ---------------------------------------------------------------- u2: pagos de Binance comprobados
select public.pos_open(:mesera, '2222', null, 'Binance arr') as o1 \gset
select public.pos_add(:mesera, '2222', :o1, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 3))) \g /dev/null
select public.pos_send(:mesera, '2222', :o1) \g /dev/null
reset role;
select total as t1 from public.pos_totals(:o1) \gset
select prueba.ok(:t1 > 1, 'la cuenta de prueba tiene un total (Ref ' || :t1 || ')');
insert into public.pos_incoming (source, tx_id, amount, currency, payer, received_at) values
  ('binance', 'ARR-CAJA-POCO', round(:t1 / 6, 2), 'USDT', 'Mei', now() - interval '2 minutes'),
  ('binance', 'ARR-CAJA-DOGE', :t1, 'DOGE', 'Nami', now() - interval '2 minutes'),
  ('binance', 'ARR-CAJA-IGN', :t1, 'USDT', 'Luz', now() - interval '2 minutes'),
  ('binance', 'ARR-CAJA-OK', :t1 + 0.01, 'usdt', 'Sol', now() - interval '2 minutes');
update public.pos_incoming set ignored = true, ignored_by = 'Cajera' where tx_id = 'ARR-CAJA-IGN';
select (select id from public.pos_incoming where tx_id = 'ARR-CAJA-POCO') i_poco, (select id from public.pos_incoming where tx_id = 'ARR-CAJA-DOGE') i_doge,
       (select id from public.pos_incoming where tx_id = 'ARR-CAJA-IGN') i_ign, (select id from public.pos_incoming where tx_id = 'ARR-CAJA-OK') i_ok \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.falla(format('select public.pos_pay(%s, %L, %s, %L)', :caja, '1111', :o1,
  jsonb_build_array(jsonb_build_object('method', 'binance', 'amount', :t1, 'incoming_id', :i_poco, 'device', 'Caja'))), 'mismo monto',
  'elegir un pago recibido más chico y anotar el total no lo da por comprobado');
select prueba.falla(format('select public.pos_pay(%s, %L, %s, %L)', :caja, '1111', :o1,
  jsonb_build_array(jsonb_build_object('method', 'binance', 'amount', :t1, 'incoming_id', :i_doge, 'device', 'Caja'))), 'solo se aceptan dólares',
  'un pago recibido en otra moneda (DOGE) no comprueba el cobro');
select prueba.falla(format('select public.pos_pay(%s, %L, %s, %L)', :caja, '1111', :o1,
  jsonb_build_array(jsonb_build_object('method', 'binance', 'amount', :t1, 'incoming_id', :i_ign, 'device', 'Caja'))), 'No es del restaurante',
  'un pago marcado «No es del restaurante» no se puede usar');
select public.pos_pay(:caja, '1111', :o1, jsonb_build_array(jsonb_build_object('method', 'binance', 'amount', :t1, 'incoming_id', :i_ok, 'device', 'Caja'))) ->> 'closed' as c1 \gset
reset role;
select prueba.ok(:'c1'::boolean and (select verified_how = 'elegido' and incoming_id = :i_ok from public.pos_payments where order_id = :o1 and method = 'binance'),
  'el pago que de verdad llegó (en USDT, por el mismo monto al céntimo) sí comprueba el cobro');
-- Lo que el puente sube de Binance se empareja solo con los cobros anotados a mano: solo si llegó en dólares
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', null, 'Binance auto arr') as o2 \gset
select public.pos_add(:mesera, '2222', :o2, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 2))) \g /dev/null
select public.pos_send(:mesera, '2222', :o2) \g /dev/null
reset role;
select total as t2 from public.pos_totals(:o2) \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_pay(:caja, '1111', :o2, jsonb_build_array(jsonb_build_object('method', 'binance', 'amount', :t2, 'device', 'Caja'))) \g /dev/null
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_incoming_push(jsonb_build_array(jsonb_build_object('source', 'binance', 'tx_id', 'ARR-CAJA-AUTO-DOGE', 'amount', :t2, 'currency', 'DOGE', 'received_at', now()))) \g /dev/null
reset role;
select prueba.ok((select verified_at is null and incoming_id is null from public.pos_payments where order_id = :o2 and method = 'binance'),
  'un pago recibido en DOGE por el mismo monto no comprueba solo un cobro de Binance');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_incoming_push(jsonb_build_array(jsonb_build_object('source', 'binance', 'tx_id', 'ARR-CAJA-AUTO-USDT', 'amount', :t2, 'currency', 'USDT', 'received_at', now()))) \g /dev/null
reset role;
select prueba.ok((select verified_how = 'auto' and incoming_id = (select id from public.pos_incoming where tx_id = 'ARR-CAJA-AUTO-USDT')
                  from public.pos_payments where order_id = :o2 and method = 'binance'),
  'el que llega en USDT por el mismo monto sí lo comprueba solo');

-- ---------------------------------------------------------------- u5: el mismo abono o la misma mercancía, dos veces
insert into public.pos_tab_moves (employee_id, kind, amount_ref, note, created_by) values (:mesera, 'consumo', 40, 'prueba arreglos de caja', 'prueba');
select public.pos_tab_balance(:mesera) as deuda0 \gset
-- El efectivo esperado se lee aquí directo (como el dueño): con pedidos abiertos de otras pruebas no se puede «Revisar» el cierre
-- (auditoría del 30/11, K3), y antes de revisarlo la tablet no lo recibe (cierre ciego)
select coalesce((public.pos_cash_summary_core((select id from public.pos_sessions where status = 'abierta')) -> 'methods' -> 'efectivo_usd' ->> 'amount')::numeric, 0) as ef0 \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_tab_pay(:caja, '1111', :mesera, '[{"method": "efectivo_usd", "amount": 20}]', 'Caja', 'arrcaja-abono-1') as ab1 \gset
select public.pos_tab_pay(:caja, '1111', :mesera, '[{"method": "efectivo_usd", "amount": 20}]', 'Caja', 'arrcaja-abono-1') as ab2 \gset
reset role;
select coalesce((public.pos_cash_summary_core((select id from public.pos_sessions where status = 'abierta')) -> 'methods' -> 'efectivo_usd' ->> 'amount')::numeric, 0) as ef1 \gset
select prueba.ok((:'ab2'::jsonb ->> 'repetido')::boolean and (:'ab2'::jsonb ->> 'paid')::numeric = 20 and public.pos_tab_balance(:mesera) = :deuda0 - 20
                 and :ef1 = :ef0 + 20 and (:'ab2'::jsonb ->> 'balance')::numeric = :deuda0 - 20,
  'el mismo abono que llega dos veces (doble toque) se anota una vez: la deuda baja Ref 20 y la caja espera $20, no $40');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_tab_pay(:caja, '1111', :mesera, '[{"method": "efectivo_usd", "amount": 20}]', 'Caja', 'arrcaja-abono-2') as ab3 \gset
select prueba.falla(format('select public.pos_tab_pay(%s, %L, %s, %L, %L, %L)', :caja, '1111', :mesera, '[{"method": "efectivo_usd", "amount": 1}]', 'Caja', 'x'),
  'no válido', 'un id de operación raro no se acepta');
reset role;
select prueba.ok(not coalesce((:'ab3'::jsonb ->> 'repetido')::boolean, false) and public.pos_tab_balance(:mesera) = :deuda0 - 40,
  'otro abono (otra operación) sí se anota');
insert into public.ingredients (name, buy_unit, buy_qty, buy_price, zone, inv_active, stock_qty) values ('Vaso arreglos caja', 'unidad', 1, 1, 'afuera', true, 50);
select id as vaso from public.ingredients where name = 'Vaso arreglos caja' \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_purchase(:caja, '1111', jsonb_build_array(jsonb_build_object('id', :vaso, 'qty', 5)), null, 'arrcaja-compra-1') as n1 \gset
select public.pos_purchase(:caja, '1111', jsonb_build_array(jsonb_build_object('id', :vaso, 'qty', 5)), null, 'arrcaja-compra-1') as n2 \gset
reset role;
select prueba.ok(:n1 = 1 and :n2 = 1 and (select stock_qty from public.ingredients where id = :vaso) = 55,
  'la misma mercancía registrada dos veces (doble toque) suma una vez: 50 + 5 = 55');

-- ---------------------------------------------------------------- u7: cuenta dividida, el cobro de una persona llega dos veces
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', null, 'Dividida arr') as o3 \gset
select public.pos_add(:mesera, '2222', :o3, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 2))) \g /dev/null
select public.pos_send(:mesera, '2222', :o3) \g /dev/null
select (public.pos_order(:o3) -> 'items' -> 0 ->> 'id') as i3 \gset
select public.pos_set_split(:caja, '1111', :o3, jsonb_build_object('n', 2, 'units', jsonb_build_object(:'i3', '[1, 2]'::jsonb)));
select (select (x ->> 'total')::numeric from jsonb_array_elements(public.pos_order(:o3) -> 'split_totals') x where (x ->> 'person')::int = 1) p1,
       (select (x ->> 'total')::numeric from jsonb_array_elements(public.pos_order(:o3) -> 'split_totals') x where (x ->> 'person')::int = 2) p2 \gset
select public.pos_pay(:caja, '1111', :o3, jsonb_build_array(jsonb_build_object('method', 'punto_debito', 'amount', round(:p1 * public_rate.r, 2), 'person', 1, 'device', 'Caja')), 'REF', true) ->> 'closed' as c3a
  from (select (public.pos_state() ->> 'rate')::numeric r) public_rate \gset
select prueba.falla(format('select public.pos_pay(%s, %L, %s, %L, %L, true)', :caja, '1111', :o3,
  jsonb_build_array(jsonb_build_object('method', 'punto_debito', 'amount', round(:p1 * (public.pos_state() ->> 'rate')::numeric, 2), 'person', 1, 'device', 'Caja')), 'REF'),
  'Persona 1 ya pagó', 'si el cobro de la persona 1 llega otra vez (respuesta perdida o dos tablets) no se cobra de nuevo');
reset role;
select prueba.ok(not :'c3a'::boolean and (select status from public.pos_orders where id = :o3) = 'abierta'
                 and (select count(*) from public.pos_payments where order_id = :o3) = 1,
  'la cuenta sigue abierta esperando a la persona 2 (antes se cerraba entera)');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_pay(:caja, '1111', :o3, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :p2, 'person', 2, 'device', 'Caja')), 'REF', true) ->> 'closed' as c3b \gset
reset role;
select prueba.ok(:'c3b'::boolean and (select status from public.pos_orders where id = :o3) = 'cobrada', 'cuando paga la persona 2 se cierra la cuenta');

-- ---------------------------------------------------------------- u8: cuenta con abono que se queda sin platos
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select coalesce((public.pos_cash_summary() -> 'methods' -> 'pago_movil' ->> 'amount')::numeric, 0) as pm0 \gset
select public.pos_open_delivery(:mesera, '2222', 'Kai', '04140000001', 'Calle 1', 0, 'propio') as o4 \gset
select public.pos_add(:mesera, '2222', :o4, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 2))) \g /dev/null
select public.pos_send(:mesera, '2222', :o4) \g /dev/null
-- Pagó por adelantado Bs 1.000 por pago móvil
select public.pos_pay(:caja, '1111', :o4, '[{"method": "pago_movil", "amount": 1000, "device": "Caja"}]', 'REF', true) \g /dev/null
select prueba.falla(format('select public.pos_cancel(%s, %L, %s, %L)', :caja, '1111', :o4, 'Cliente canceló'), 'ya tiene pagos',
  'con platos en la cuenta, un pedido con pagos no se anula (se cobra)');
select (public.pos_order(:o4) -> 'items' -> 0 ->> 'id')::bigint as i4 \gset
select public.pos_void(:caja, '1111', :i4, 'Se agotó') \g /dev/null
select prueba.falla(format('select public.pos_pay(%s, %L, %s, %L)', :caja, '1111', :o4, '[]'), 'está vacía', 'la cuenta sin platos no se cobra');
select prueba.falla(format('select public.pos_cancel(%s, %L, %s, %L)', :caja, '1111', :o4, ''), 'motivo de la devolución',
  'para anularla con el abono hay que escribir el motivo de la devolución');
select public.pos_cancel(:caja, '1111', :o4, 'Se agotó el plato');
select coalesce((public.pos_cash_summary() -> 'methods' -> 'pago_movil' ->> 'amount')::numeric, 0) as pm1 \gset
reset role;
select prueba.ok((select status from public.pos_orders where id = :o4) = 'anulada'
                 and (select sum(amount) = 0 and sum(amount_ref) = 0 from public.pos_payments where order_id = :o4)
                 and exists (select 1 from public.pos_payments where order_id = :o4 and method = 'pago_movil' and amount = -1000 and reference = 'Devolución: Se agotó el plato'),
  'la cuenta vacía con abono se anula y queda la devolución: pago móvil Bs -1.000 con su motivo (y ya no traba el cierre)');
select prueba.ok(:pm1 = :pm0, 'en la caja, lo esperado por pago móvil vuelve a lo de antes del abono (entró y salió)');
-- Si el abono se había cargado a la cuenta de un empleado, se le quita de su deuda
select public.pos_tab_balance(:mesera) as deuda1 \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', null, 'A cuenta arr') as o5 \gset
select public.pos_add(:mesera, '2222', :o5, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :o5) \g /dev/null
select public.pos_pay(:caja, '1111', :o5, jsonb_build_array(jsonb_build_object('method', 'cuenta', 'amount', 1, 'tab_employee_id', :mesera, 'device', 'Caja')), 'REF', true) \g /dev/null
select (public.pos_order(:o5) -> 'items' -> 0 ->> 'id')::bigint as i5 \gset
select public.pos_void(:caja, '1111', :i5, 'Era de otra mesa') \g /dev/null
select public.pos_cancel(:caja, '1111', :o5, 'Era de otra mesa');
reset role;
select prueba.ok(public.pos_tab_balance(:mesera) = :deuda1 and (select status from public.pos_orders where id = :o5) = 'anulada',
  'si el abono era a cuenta de un empleado, se le quita de su deuda');

-- ---------------------------------------------------------------- m1: tarifa y canal del delivery
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open_delivery(:caja, '1111', 'Zoe', '04141111112', 'Calle 2', 3, 'propio') as o6 \gset
select public.pos_set_delivery(:mesera, '2222', :o6, 'Zoe', '04141111112', 'Calle 2, casa 5', 3, 'propio');
select prueba.falla(format('select public.pos_set_delivery(%s, %L, %s, %L, %L, %L, 0, %L)', :mesera, '2222', :o6, 'Zoe', '04141111112', 'Calle 2, casa 5', 'propio'),
  'cajera autorizada', 'una mesera sin permiso de cobrar no le quita la tarifa al delivery');
select prueba.falla(format('select public.pos_set_delivery(%s, %L, %s, %L, %L, %L, 3, %L)', :mesera, '2222', :o6, 'Zoe', '04141111112', 'Calle 2, casa 5', 'yummy'),
  'cajera autorizada', 'ni lo pasa a Yummy');
select public.pos_set_delivery(:caja, '1111', :o6, 'Zoe', '04141111112', 'Calle 2, casa 5', 0, 'propio');
select public.pos_cancel(:caja, '1111', :o6, '');
reset role;
select prueba.ok((select count(*) from public.pos_log where order_id = :o6 and action = 'cambiar_delivery') = 1
                 and exists (select 1 from public.pos_log where order_id = :o6 and action = 'cambiar_delivery' and employee_id = :caja
                             and (detail ->> 'tarifa_antes')::numeric = 3 and (detail ->> 'tarifa')::numeric = 0),
  'la mesera sí corrige la dirección; la cajera cambia la tarifa y queda registrado quién, de cuánto a cuánto');

-- ---------------------------------------------------------------- m6: el nombre del equipo sale de su registro
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_device_hello('arrcajatableta01', 'prueba', 'Tablet Arr') as dn1, public.pos_device_hello('arrcajalaptop01', 'prueba', 'Caja') as dn2 \gset
select public.pos_open(:mesera, '2222', null, 'Equipo arr 1') as o7 \gset
select public.pos_open(:mesera, '2222', null, 'Equipo arr 2') as o8 \gset
select public.pos_open(:mesera, '2222', null, 'Equipo arr 3') as o9 \gset
select public.pos_add(:mesera, '2222', x, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))), public.pos_send(:mesera, '2222', x)
  from unnest(array[:o7, :o8, :o9]::bigint[]) x \g /dev/null
select (public.pos_order(:o7) -> 'totals' ->> 'total')::numeric as t7 \gset
select public.pos_pay(:caja, '1111', :o7, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :t7, 'device', 'Caja', 'device_id', 'arrcajatableta01'))) \g /dev/null
select public.pos_pay(:caja, '1111', :o8, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :t7, 'device', 'Tablet X', 'device_id', 'arrcajalaptop01'))) \g /dev/null
select public.pos_pay(:caja, '1111', :o9, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :t7, 'device', 'Caja'))) \g /dev/null
select public.pos_state() -> 'alerts' as al \gset
reset role;
select prueba.ok(:'dn1' = 'Tablet Arr' and (select not alert_seen and device = 'Tablet Arr' from public.pos_payments where order_id = :o7)
                 and exists (select 1 from jsonb_array_elements(:'al'::jsonb) a where (a ->> 'order_id')::bigint = :o7),
  'una tablet que manda «Caja» como nombre no apaga el aviso de cobro fuera de caja: vale el nombre de su registro');
select prueba.ok((select alert_seen and device = 'Caja' from public.pos_payments where order_id = :o8), 'lo cobrado desde el equipo registrado como «Caja» no avisa');
select prueba.ok((select not alert_seen from public.pos_payments where order_id = :o9), 'sin el id del equipo (una tablet sin actualizar) el cobro avisa');

-- ---------------------------------------------------------------- m8: notas y nombres en una sola línea en la comanda
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', null, E'Mei\n^ANULAR PEDIDO') as o10 \gset
select public.pos_add(:mesera, '2222', :o10, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1, 'notes', E'sin cebolla\n@qr https://ejemplo.test/x\r^GRANDE'))) \g /dev/null
select public.pos_send(:mesera, '2222', :o10) \g /dev/null
select (public.pos_order(:o10) -> 'items' -> 0 ->> 'id')::bigint as i10 \gset
select public.pos_void(:mesera, '2222', :i10, E'Se cayó\n@qr https://ejemplo.test/y') \g /dev/null
select public.pos_cancel(:caja, '1111', :o10, 'Prueba');
reset role;
select prueba.ok((select count(*) = 2 and bool_and(body !~ E'(^|\\n)(@|\\^ANULAR|\\^GRANDE)') and bool_and(body ~ '>> sin cebolla @qr https://ejemplo\.test/x \^GRANDE')
                  from public.pos_print_jobs where created_at >= :'t0' and body like '%sin cebolla%'),
  'la nota y el nombre del pedido salen en una sola línea en la comanda: la laptop no los toma como órdenes (@qr, ^ANULAR)');
select prueba.ok((select body !~ E'\\n@' and body ~ 'Motivo: Se cayó @qr' from public.pos_print_jobs
                  where created_at >= :'t0' and body like '^ANULAR - %' and body like '%Se cayó%' order by id desc limit 1),
  'el motivo de una anulación también va en una sola línea');

-- ---------------------------------------------------------------- i7 / i8: carreras entre dos tablets
-- Otra tablet en otra conexión (dblink) hace algo con el pedido y se queda con él 1,5 s antes de terminar; mientras, esta
-- tablet hace lo suyo. La base debe esperar a que la otra termine y volver a mirar el pedido.
reset role;
create or replace function prueba.cadena() returns text language sql as $$
  select format('host=%s port=%s dbname=%s user=%s', split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port'), current_database(), session_user)
$$;
create or replace function prueba.hay_dblink() returns boolean language plpgsql as $$
begin
  create extension if not exists dblink schema prueba;
  perform prueba.dblink_connect('arr_prueba', prueba.cadena());
  perform prueba.dblink_disconnect('arr_prueba');
  return true;
exception when others then
  raise notice 'sin dblink (%): se saltan las pruebas de dos tablets a la vez', sqlerrm;
  return false;
end $$;
select prueba.hay_dblink() as hay_dblink \gset
\if :hay_dblink
create or replace function prueba.otra_tablet() returns int language plpgsql as $$
declare pid int;
begin
  if 'arr_b' = any (coalesce(prueba.dblink_get_connections(), '{}')) then perform prueba.dblink_disconnect('arr_b'); end if;
  perform prueba.dblink_connect('arr_b', prueba.cadena());
  perform * from prueba.dblink('arr_b', $q$select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false)$q$) as t(x text);
  perform prueba.dblink_exec('arr_b', 'set role authenticated');
  select x into pid from prueba.dblink('arr_b', 'select pg_backend_pid()') as t(x int);
  return pid;
end $$;
-- La otra tablet hace «q» y se queda con el pedido bloqueado 1,5 s; vuelve cuando ya lo tiene
create or replace function prueba.mientras(p_pid int, q text) returns void language plpgsql as $$
declare i int := 0;
begin
  perform prueba.dblink_send_query('arr_b', format('do $x$ begin %s; perform pg_sleep(1.5); end $x$', q));
  loop
    exit when exists (select 1 from pg_stat_activity a where a.pid = p_pid and a.wait_event = 'PgSleep');
    i := i + 1;
    if i > 1000 then raise exception 'la otra tablet no llegó a tomar el pedido'; end if;
    perform pg_sleep(0.01);
  end loop;
end $$;
-- Cómo le fue a la otra tablet: «DO» si terminó bien, o su error
create or replace function prueba.resultado() returns text language plpgsql as $$
declare r text; e text;
begin
  select x into r from prueba.dblink_get_result('arr_b', false) as t(x text);
  e := prueba.dblink_error_message('arr_b');
  perform * from prueba.dblink_get_result('arr_b', false) as t(x text);
  return case when coalesce(e, 'OK') = 'OK' then coalesce(r, 'OK') else e end;
end $$;
select prueba.otra_tablet() as pidb \gset

-- 1) La caja cobra mientras una mesera agrega un plato: el plato no entra a la cuenta cobrada
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', null, 'Carrera cobro arr') as c1 \gset
select public.pos_add(:mesera, '2222', :c1, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 2))) \g /dev/null
select public.pos_send(:mesera, '2222', :c1) \g /dev/null
select (public.pos_order(:c1) -> 'totals' ->> 'total')::numeric as tc1 \gset
reset role;
select prueba.mientras(:pidb, format('perform public.pos_pay(%s, %L, %s, %L)', :caja, '1111', :c1,
  jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :tc1, 'device', 'Caja'))));
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.falla(format('select public.pos_add(%s, %L, %s, %L)', :mesera, '2222', :c1, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))),
  'ya está cerrado', 'agregar un plato mientras la caja cobra: espera al cobro y no entra a la cuenta ya cobrada');
reset role;
select prueba.resultado() as rc1 \gset
select prueba.ok(:'rc1' = 'DO' and (select status from public.pos_orders where id = :c1) = 'cobrada'
                 and (select t.total = t.paid from public.pos_totals(:c1) t), 'la cuenta queda cobrada por lo que tenía (total = pagado)');

-- 2) La caja cobra mientras otra tablet anula un plato: la anulación espera y ya no se puede
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', null, 'Carrera anular arr') as c2 \gset
select public.pos_add(:mesera, '2222', :c2, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1), jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :c2) \g /dev/null
select (public.pos_order(:c2) -> 'totals' ->> 'total')::numeric as tc2, (public.pos_order(:c2) -> 'items' -> 1 ->> 'id')::bigint as ic2 \gset
reset role;
select prueba.mientras(:pidb, format('perform public.pos_pay(%s, %L, %s, %L)', :caja, '1111', :c2,
  jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :tc2, 'device', 'Caja'))));
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.falla(format('select public.pos_void(%s, %L, %s, %L)', :mesera, '2222', :ic2, 'El cliente no lo quiso'),
  'ya está cerrado', 'anular un plato mientras la caja cobra: espera al cobro y ya no se anula');
reset role;
select prueba.resultado() as rc2 \gset
select prueba.ok(:'rc2' = 'DO' and (select t.total = t.paid from public.pos_totals(:c2) t), 'la cuenta cobrada no queda pagada de más ni de menos');

-- 3) La caja cobra mientras otra tablet divide la cuenta por persona: la división espera y ya no cambia la cuenta cobrada
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', null, 'Carrera dividir arr') as c5 \gset
select public.pos_add(:mesera, '2222', :c5, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 2))) \g /dev/null
select public.pos_send(:mesera, '2222', :c5) \g /dev/null
select (public.pos_order(:c5) -> 'totals' ->> 'total')::numeric as tc5, (public.pos_order(:c5) -> 'items' -> 0 ->> 'id') as ic5 \gset
reset role;
select prueba.mientras(:pidb, format('perform public.pos_pay(%s, %L, %s, %L)', :caja, '1111', :c5,
  jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :tc5, 'device', 'Caja'))));
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.falla(format('select public.pos_set_split(%s, %L, %s, %L)', :caja, '1111', :c5, jsonb_build_object('n', 2, 'units', jsonb_build_object(:'ic5', '[1, 2]'::jsonb))),
  'ya está cerrado', 'dividir la cuenta mientras la caja la cobra: espera al cobro y ya no la cambia');
reset role;
select prueba.resultado() as rc5 \gset
select prueba.ok(:'rc5' = 'DO' and (select split is null and status = 'cobrada' from public.pos_orders where id = :c5), 'la cuenta queda como se cobró');

-- 4) Dos «Enviar» a la vez del mismo pedido: una sola comanda y el inventario se descuenta una vez
insert into public.recipe_items (dish_id, variant, ingredient_id, qty, unit) values (:plato, '', :vaso, 1, 'unidad');
select stock_qty as s0 from public.ingredients where id = :vaso \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', null, 'Envio doble arr') as c3 \gset
select public.pos_add(:mesera, '2222', :c3, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 2))) \g /dev/null
reset role;
select prueba.mientras(:pidb, format('perform public.pos_send(%s, %L, %s)', :mesera, '2222', :c3));
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_send(:mesera, '2222', :c3) as n3 \gset
reset role;
select prueba.resultado() as rc3 \gset
select prueba.ok(:'rc3' = 'DO' and :n3 = 0 and (select count(*) from public.pos_print_jobs where printer = 'cocina' and created_at >= :'t0' and body like '%Envio doble arr%') = 1,
  'dos «Enviar» a la vez del mismo pedido: sale una sola comanda');
select prueba.ok((select stock_qty from public.ingredients where id = :vaso) = :s0 - 2, 'y el inventario de afuera se descuenta una sola vez (2 vasos, no 4)');
delete from public.recipe_items where dish_id = :plato and ingredient_id = :vaso;
select prueba.dblink_disconnect('arr_b') \g /dev/null
\else
\echo 'saltadas: carreras entre dos tablets (falta dblink)'
\endif

-- 5) Un pedido ya cobrado no se envía a cocina aunque le quede algo pendiente (datos viejos de antes del arreglo)
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', null, 'Cobrada pendiente arr') as c4 \gset
select public.pos_add(:mesera, '2222', :c4, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :c4) \g /dev/null
select public.pos_pay(:caja, '1111', :c4, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', (public.pos_order(:c4) -> 'totals' ->> 'total')::numeric, 'device', 'Caja'))) \g /dev/null
reset role;
insert into public.pos_items (order_id, dish_id, name, qty, unit_price, created_by) select :c4, id, name, 1, price, :mesera from public.dishes where id = :plato;
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.falla(format('select public.pos_send(%s, %L, %s)', :mesera, '2222', :c4), 'ya está cerrado', 'un pedido ya cobrado no se envía a cocina');
reset role;
select prueba.ok((select count(*) from public.pos_print_jobs where printer = 'cocina' and created_at >= :'t0' and body like '%Cobrada pendiente arr%') = 1,
  'y no sale otra comanda');
delete from public.pos_items where order_id = :c4 and status = 'pendiente';

-- Limpieza: lo de prueba no estorba a las demás pruebas
delete from public.pos_incoming where tx_id like 'ARR-CAJA-%' and payment_id is null;
update public.ingredients set inv_active = false where id = :vaso;
\if :hay_dblink
drop extension if exists dblink;
\endif
select set_config('request.jwt.claims', '', false);

\echo 'TODAS LAS PRUEBAS DE LOS ARREGLOS DE CAJA PASARON'
