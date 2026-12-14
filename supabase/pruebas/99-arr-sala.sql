-- Arreglos de sala, cocina y sin internet (auditoría del 25/11): cola de impresión, envíos repetidos, delivery sin internet,
-- lo subido tras un corte y la versión del PIN. Todo en una transacción que se deshace al final (no cambia los datos de las demás pruebas).
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
select (select id from public.employees where name = 'Mesera Prueba') mesera, (select id from public.employees where name = 'Cajera Prueba') caja,
       (select id from public.dishes where name = 'Gyozas') gy, (select price from public.dishes where name = 'Gyozas') pgy,
       not exists (select 1 from public.pos_sessions where status = 'abierta') hay_que_abrir \gset
update public.dishes set available = true where id = :gy;
\if :hay_que_abrir
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_cash_open(:caja, '1111', 0, 0);
reset role;
\endif

-- ---------------------------------------------------------------- u9: una impresora que falla no frena a las demás
savepoint u9;
update public.pos_print_jobs set status = 'impreso' where status <> 'impreso';
insert into public.pos_print_jobs (printer, body) select 'caja', 'COPIA ' || g from generate_series(1, 12) g;
insert into public.pos_print_jobs (printer, body) values ('cocina', 'COMANDA-A');
insert into public.pos_print_jobs (printer, body, status, attempts, error) values ('cocina', 'COMANDA-APAGADA', 'error', 25, 'Cocina: no responde'),
  ('caja', 'RECIBO-VIEJO', 'error', 25, 'Caja: no responde');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select prueba.ok(exists (select 1 from public.pos_print_next(10) x where x.body = 'COMANDA-A'),
  'doce tickets de caja atascados no tapan la comanda de cocina (cada impresora tiene su fila)');
select prueba.ok((select count(*) from public.pos_print_next(10) x where x.printer = 'caja') = 10, 'de cada impresora salen a lo más los que se piden');
select prueba.ok(exists (select 1 from public.pos_print_next(10) x where x.body = 'COMANDA-APAGADA'),
  'una comanda de cocina no se da por perdida: con la impresora apagada mucho rato se sigue reintentando');
select prueba.ok(not exists (select 1 from public.pos_print_next(10) x where x.body = 'RECIBO-VIEJO'), 'un ticket de caja sí se deja tras 20 intentos (como antes)');
select prueba.ok((select array_agg(x.id order by x.id) = array_agg(x.id) from public.pos_print_next(10) x), 'salen en orden');
-- «Reimprimir lo que no salió» desde el aviso de la tablet
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.falla(format('select public.pos_print_retry(%s, %L)', :mesera, '0000'), 'PIN', 'reimprimir pide el PIN');
select public.pos_print_retry(:mesera, '2222') as rr \gset
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select prueba.ok(:rr = 2 and exists (select 1 from public.pos_print_next(50) x where x.body = 'RECIBO-VIEJO' and x.attempts = 0),
  '«Reimprimir lo que no salió» vuelve a poner en la cola el ticket que se había dejado');
reset role;
rollback to savepoint u9;

-- ---------------------------------------------------------------- u10/u11: el número del envío
select t.id as mesa from public.pos_tables t where t.active and not exists (select 1 from public.pos_orders o where o.table_id = t.id and o.status = 'abierta')
  order by t.id limit 1 \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', :mesa, '') as o \gset
-- Con internet: la tablet anota 2 Gyozas (envío «srEnvioPrueba01») y se pierde la respuesta
select public.pos_add(:mesera, '2222', :o, jsonb_build_array(jsonb_build_object('dish_id', :gy, 'qty', 2, 'envio', 'srEnvioPrueba01'))) as n1 \gset
select public.pos_add(:mesera, '2222', :o, jsonb_build_array(jsonb_build_object('dish_id', :gy, 'qty', 2, 'envio', 'srEnvioPrueba01'))) as n2 \gset
reset role;
select prueba.ok(:n1 = 1 and :n2 = 0 and (select count(*) from public.pos_items where order_id = :o) = 1,
  'si la tablet reintenta con internet el mismo envío, no se anota dos veces');
-- …y como se cayó el internet, la mesera lo reintentó por la laptop con el mismo número: al subirlo no se repite
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_sync(jsonb_build_object('uuid', 'srEnvioPrueba01', 'at', now() - interval '3 minutes', 'device', 'Tablet', 'emp', :mesera, 'pin', '2222',
  'order', jsonb_build_object('id', :o, 'kind', 'mesa', 'table_id', :mesa, 'label', 'Mesa'),
  'items', jsonb_build_array(jsonb_build_object('dish_id', :gy, 'name', 'Gyozas', 'qty', 2, 'unit_price', :pgy)))) as r1 \gset
reset role;
select prueba.ok((select count(*) from public.pos_items where order_id = :o) = 1 and (select subtotal from public.pos_totals(:o)) = 2 * :pgy,
  'un envío que llegó con internet y se reintentó por la laptop no se duplica al subir (subtotal Ref ' || 2 * :pgy || ', no el doble)');
select prueba.ok((select bool_and(status = 'enviado' and sent_at < now() - interval '2 minutes') from public.pos_items where order_id = :o)
  and :'r1'::jsonb ->> 'nota' like '%ya había llegado con internet%', 'lo que quedó «sin enviar» sale con la hora de la comanda de la laptop, y queda la nota');
-- Al revés: la laptop subió primero un envío y después la tablet lo reintenta con internet con el mismo número
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_sync(jsonb_build_object('uuid', 'srEnvioPrueba02', 'emp', :mesera, 'pin', '2222', 'order', jsonb_build_object('id', :o, 'kind', 'mesa', 'table_id', :mesa),
  'items', jsonb_build_array(jsonb_build_object('dish_id', :gy, 'name', 'Gyozas', 'qty', 1)))) \g /dev/null
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_add(:mesera, '2222', :o, jsonb_build_array(jsonb_build_object('dish_id', :gy, 'qty', 1, 'envio', 'srEnvioPrueba02'))) as n3 \gset
reset role;
select prueba.ok(:n3 = 0 and (select count(*) from public.pos_items where order_id = :o) = 2, 'y si la laptop lo subió primero, el reintento con internet tampoco lo repite');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_add(:mesera, '2222', :o, jsonb_build_array(jsonb_build_object('dish_id', :gy, 'qty', 1))) as n4 \gset
reset role;
select prueba.ok(:n4 = 1, 'sin número de envío (tablets viejas) se anota como siempre');

-- ---------------------------------------------------------------- m5: lo subido tras un corte llega listo y servido
-- (hace 40 minutos, o 3 si eso cae en el turno de ayer: entre las 6:00 y las 6:40 de Caracas tomaba el número de otro día y se
-- confundía con un pedido de hoy en «Preparando»)
select case when public.pos_dia_turno(now() - interval '40 minutes') = public.pos_dia_turno(now()) then now() - interval '40 minutes'
            else now() - interval '3 minutes' end as corte_at \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select (public.pos_offline_sync(jsonb_build_object('uuid', 'srArrCocina01', 'at', :'corte_at'::timestamptz, 'device', 'Tablet', 'emp', :mesera, 'pin', '2222',
  'order', jsonb_build_object('tmp', 'sr-880001', 'kind', 'llevar', 'label', 'Luis'),
  'items', jsonb_build_array(jsonb_build_object('dish_id', :gy, 'name', 'Gyozas', 'qty', 1)))) ->> 'order_id')::bigint as oc \gset
reset role;
select day_number as noc from public.pos_orders where id = :oc \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.ok(not exists (select 1 from jsonb_array_elements(public.pos_kitchen() -> 'orders') x where (x ->> 'id')::bigint = :oc),
  'lo hecho sin internet (ya se cocinó con la comanda de papel) no sale pendiente en la pantalla de cocina');
select prueba.ok(not exists (select 1 from jsonb_array_elements(public.pos_listos() -> 'preparando') x where (x ->> 'n')::int = :noc),
  'ni como «Preparando» en la pantalla de pedidos listos');
reset role;
select prueba.ok((select bool_and(ready_at = sent_at and served_at = sent_at) from public.pos_items where order_id = :oc), 'queda listo y servido a la hora de la comanda');
-- Un corte que pasa la medianoche: lo pedido ayer a las 23:50 lleva el número de ayer (ayer iban por el 50); el de hoy no se repite
insert into public.pos_orders (kind, label, service_pct, opened_at, day_number, status)
values ('llevar', 'Ayer', 0, ((now() at time zone 'America/Caracas')::date - 1 + time '21:00') at time zone 'America/Caracas', 50, 'anulada');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select (public.pos_offline_sync(jsonb_build_object('uuid', 'srArrNoche01', 'at', ((now() at time zone 'America/Caracas')::date - 1 + time '23:50') at time zone 'America/Caracas',
  'device', 'Tablet', 'emp', :mesera, 'pin', '2222', 'order', jsonb_build_object('tmp', 'sr-990001', 'kind', 'llevar', 'label', 'Noche'),
  'items', jsonb_build_array(jsonb_build_object('dish_id', :gy, 'name', 'Gyozas', 'qty', 1)))) ->> 'order_id')::bigint as o1 \gset
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', null, 'Hoy') as o2 \gset
reset role;
select prueba.ok((select day_number from public.pos_orders where id = :o1) = 51
  and (select count(*) from public.pos_orders where day_number = (select day_number from public.pos_orders where id = :o2)
       and (opened_at at time zone 'America/Caracas')::date = (now() at time zone 'America/Caracas')::date) = 1
  and (select day_number from public.pos_orders where id = :o2) <> 51,
  'lo hecho sin internet antes de medianoche lleva el número de ese día (51) y el número de hoy no se repite');

-- ---------------------------------------------------------------- u12: delivery sin internet (lo que cobra el delivery y el canal)
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
-- Lo que guarda la laptop ahora: el costo del delivery y el canal en el pedido
select (public.pos_offline_sync(jsonb_build_object('uuid', 'srArrDeliv01', 'at', now() - interval '20 minutes', 'device', 'Caja', 'emp', :caja, 'pin', '1111',
  'order', jsonb_build_object('tmp', 'sr-777001', 'kind', 'delivery', 'label', 'Delivery: Ana', 'phone', '0414', 'address', 'Centro', 'delivery_fee', 3, 'channel', 'propio'),
  'items', jsonb_build_array(jsonb_build_object('dish_id', :gy, 'name', 'Gyozas', 'qty', 2)))) ->> 'order_id')::bigint as od \gset
select public.pos_offline_pay(jsonb_build_object('uuid', 'spArrDeliv01', 'at', now() - interval '10 minutes', 'device', 'Caja', 'emp', :caja, 'pin', '1111',
  'order', jsonb_build_object('tmp', 'sr-777001', 'label', 'Delivery: Ana'), 'lines', jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 2 * :pgy + 3)),
  'change_currency', 'REF', 'change', null, 'total', 2 * :pgy + 3)) as pd \gset
reset role;
select prueba.ok((select delivery_fee = 3 and channel = 'propio' and label = 'Ana' from public.pos_orders where id = :od),
  'el delivery hecho sin internet sube con lo que cobra el delivery y su canal, con el nombre como con internet');
select prueba.ok((select status from public.pos_orders where id = :od) = 'cobrada' and :'pd'::jsonb ->> 'nota' = ''
  and not exists (select 1 from public.pos_payments where order_id = :od and amount < 0), 'cobrado completo, sin vuelto ni notas');
-- Una entrada de una laptop vieja (sin el costo del delivery): la tablet cobró Ref 13 y el sistema dice Ref 10
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select (public.pos_offline_sync(jsonb_build_object('uuid', 'srArrDeliv02', 'at', now() - interval '20 minutes', 'device', 'Caja', 'emp', :caja, 'pin', '1111',
  'order', jsonb_build_object('tmp', 'sr-777002', 'kind', 'delivery', 'label', 'Delivery: Bea'),
  'items', jsonb_build_array(jsonb_build_object('dish_id', :gy, 'name', 'Gyozas', 'qty', 2)))) ->> 'order_id')::bigint as od2 \gset
select public.pos_offline_pay(jsonb_build_object('uuid', 'spArrDeliv02', 'at', now() - interval '10 minutes', 'device', 'Caja', 'emp', :caja, 'pin', '1111',
  'order', jsonb_build_object('tmp', 'sr-777002', 'label', 'Delivery: Bea'), 'lines', jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 2 * :pgy + 3)),
  'change_currency', 'REF', 'change', null, 'total', 2 * :pgy + 3)) as pd2 \gset
reset role;
select prueba.ok(not exists (select 1 from public.pos_payments where order_id = :od2 and amount < 0),
  'si el total no cuadra con lo cobrado, no se anota un vuelto que no se dio (antes: vuelto de −3)');
-- Un Yummy hecho sin internet (12/12): sube sin datos del cliente ni costo de delivery y con su número del día
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select (public.pos_offline_sync(jsonb_build_object('uuid', 'srArrDeliv03', 'at', now() - interval '20 minutes', 'device', 'Caja', 'emp', :caja, 'pin', '1111',
  'order', jsonb_build_object('tmp', 'sr-777003', 'kind', 'delivery', 'label', 'Yummy (sin internet)', 'phone', '0414', 'address', 'Centro', 'delivery_fee', 3, 'channel', 'yummy'),
  'items', jsonb_build_array(jsonb_build_object('dish_id', :gy, 'name', 'Gyozas', 'qty', 2)))) ->> 'order_id')::bigint as od3 \gset
reset role;
select prueba.ok((select channel = 'yummy' and label ~ '^[0-9]+$' and phone = '' and address = '' and delivery_fee = 0 from public.pos_orders where id = :od3)
                 and public.pos_order_label(:od3) ~ '^Yummy [0-9]+$',
  'un Yummy hecho sin internet sube sin datos del cliente ni costo de delivery, con su número del día');
select prueba.ok(:'pd2'::jsonb ->> 'nota' like '%no cuadra%' and exists (select 1 from public.pos_reports where data ->> 'clave' = 'sinred-pago-spArrDeliv02'),
  'queda una nota y una alerta para el dueño');
-- No cuadra y la tablet sí dio vuelto (pagó con 20 una cuenta de 13 según la tablet): queda el vuelto que se dio (7), no el calculado (10)
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select (public.pos_offline_sync(jsonb_build_object('uuid', 'srArrDeliv03', 'at', now() - interval '20 minutes', 'device', 'Caja', 'emp', :caja, 'pin', '1111',
  'order', jsonb_build_object('tmp', 'sr-777003', 'kind', 'delivery', 'label', 'Delivery: Cris'),
  'items', jsonb_build_array(jsonb_build_object('dish_id', :gy, 'name', 'Gyozas', 'qty', 2)))) ->> 'order_id')::bigint as od3 \gset
select public.pos_offline_pay(jsonb_build_object('uuid', 'spArrDeliv03', 'at', now() - interval '10 minutes', 'device', 'Caja', 'emp', :caja, 'pin', '1111',
  'order', jsonb_build_object('tmp', 'sr-777003', 'label', 'Delivery: Cris'), 'lines', jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 20)),
  'change_currency', 'REF', 'change', jsonb_build_object('currency', 'REF', 'amount', 20 - (2 * :pgy + 3), 'text', '$'), 'total', 2 * :pgy + 3)) as pd3 \gset
reset role;
select prueba.ok((select sum(amount) from public.pos_payments where order_id = :od3 and amount < 0) = -(20 - (2 * :pgy + 3))
  and (select bool_and(created_at < now() - interval '5 minutes') from public.pos_payments where order_id = :od3),
  'si no cuadra pero la tablet dio vuelto, queda el vuelto que dio (Ref ' || 20 - (2 * :pgy + 3) || '), a la hora del cobro');

-- ---------------------------------------------------------------- i3: la versión del PIN
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select pin_v as v1 from public.pos_staff() where id = :mesera \gset
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', false);
select public.pos_set_pin(:mesera, '2222');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select pin_v as v2 from public.pos_staff() where id = :mesera \gset
reset role;
select prueba.ok(length(:'v1') = 8 and :'v1' <> :'v2', 'la versión del PIN cambia cada vez que le ponen PIN (aunque sea el mismo): la tablet borra su copia');
rollback;
\echo 'TODAS LAS PRUEBAS DE LOS ARREGLOS DE SALA PASARON'
