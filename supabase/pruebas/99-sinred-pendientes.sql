-- Lo que la laptop todavía no subió (31/12): mientras el puente lo tenga por subir, ninguna tablet cobra ni saca la precuenta
-- de esas cuentas (antes: cobro doble desde otra tablet, o una cuenta cobrada sin los platos pedidos por la laptop).
-- También: el puente entrega el libro de la pestaña de la laptop abierta con «Seguir por la laptop» (no tiene cuenta de sala).
\set ON_ERROR_STOP 1
\set QUIET 1
select (select id from public.employees where name = 'Mesera Prueba') mesera, (select id from public.employees where name = 'Cajera Prueba') caja,
       (select min(id) from public.dishes where available) plato,
       not exists (select 1 from public.pos_sessions where status = 'abierta') hay_que_abrir \gset
select (array_agg(id order by id))[1] t1, (array_agg(id order by id))[2] t2, (array_agg(id order by id))[3] t3 from (
  select id from public.pos_tables where active and id not in (select table_id from public.pos_orders where status = 'abierta' and table_id is not null)
  order by id desc limit 3) x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
\if :hay_que_abrir
select public.pos_cash_open(:caja, '1111', 0, 0);
\endif
-- Tres mesas abiertas con internet, cada una con un plato en cocina
select public.pos_open(:mesera, '2222', :t1) as oa \gset
select public.pos_enviar(:mesera, '2222', :oa, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)));
select public.pos_open(:mesera, '2222', :t2) as ob \gset
select public.pos_enviar(:mesera, '2222', :ob, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)));
select prueba.falla($$select public.pos_offline_pendientes('[]')$$, 'Sin permiso', 'una tablet no puede decir qué tiene la laptop por subir');
select prueba.falla(format('select public.pos_offline_bloqueo(%s, %L)', :oa, 'cobrar'), 'permission denied', 'nadie llama la revisión interna directo');
reset role;
select (select round(total - paid, 2) from public.pos_totals(:oa)) as falta_a, (select round(total - paid, 2) from public.pos_totals(:ob)) as falta_b,
       (select count(*) from public.pos_print_jobs where body like '%PRECUENTA%') as pre0 \gset

-- 1) La laptop cobró Tokio A sin internet y todavía no lo sube: ninguna tablet la cobra otra vez ni saca su precuenta
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select prueba.ok(public.pos_offline_pendientes(jsonb_build_array(
  jsonb_build_object('uuid', 'pend-pago-0001', 'type', 'pago', 'order', jsonb_build_object('id', :oa, 'label', 'Mesa A')),
  jsonb_build_object('uuid', 'pend-com-0001', 'type', 'comanda', 'order', jsonb_build_object('id', :ob, 'table_id', :t2, 'kind', 'mesa', 'label', 'Mesa B')),
  jsonb_build_object('uuid', 'pend-com-0001', 'type', 'comanda', 'order', jsonb_build_object('id', :ob, 'table_id', :t2, 'kind', 'mesa', 'label', 'Mesa B')),
  jsonb_build_object('uuid', 'no vale', 'type', 'pago', 'order', jsonb_build_object('id', :oa)))) = 2,
  'el puente cuenta lo que tiene por subir (lo repetido o mal escrito no cuenta)');
select prueba.ok(public.pos_offline_pendientes('[]'::jsonb, 'Otra laptop') = 0, 'otra laptop cuenta lo suyo (nada)...');
reset role;
select prueba.ok((select count(*) from public.pos_offline_pendiente) = 2, '...sin borrar lo que tiene esta');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.falla(format('select public.pos_pay(%s, %L, %s, %L)', :caja, '1111', :oa, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :falta_a))),
  'ya se cobró sin internet, por la laptop', 'una cuenta cobrada por la laptop que todavía no sube no se cobra otra vez desde otra tablet');
select prueba.falla(format('select public.pos_pay(%s, %L, %s, %L, %L, true)', :caja, '1111', :oa, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 1)), 'REF'),
  'no la cobres otra vez', 'ni un abono');
select prueba.falla(format('select public.pos_precuenta(%s, %L, %s)', :mesera, '2222', :oa), 'ya se cobró sin internet', 'ni se saca su precuenta');
-- 2) Platos pedidos por la laptop en Tokio B que todavía no suben: no se cobra (quedarían sin cobrar) ni se saca la precuenta
select prueba.falla(format('select public.pos_pay(%s, %L, %s, %L)', :caja, '1111', :ob, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :falta_b))),
  'quedarían sin cobrar', 'una cuenta con platos pedidos por la laptop que todavía no suben no se cobra');
select prueba.falla(format('select public.pos_precuenta(%s, %L, %s)', :mesera, '2222', :ob), 'la precuenta saldría sin ellos', 'ni se saca su precuenta (saldría incompleta)');
reset role;
select prueba.ok((select count(*) from public.pos_payments where order_id in (:oa, :ob)) = 0 and (select count(*) from public.pos_print_jobs where body like '%PRECUENTA%') = :pre0,
  'no quedó ningún pago ni precuenta de esas cuentas');

-- 3) La laptop sube: lo subido deja de frenar enseguida (sin esperar al próximo aviso del puente)
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_pay(jsonb_build_object('uuid', 'pend-pago-0001', 'emp', :caja, 'pin', '1111', 'device', 'Caja',
  'order', jsonb_build_object('id', :oa, 'label', 'Mesa A'), 'lines', jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :falta_a)), 'total', :falta_a)) as pa \gset
select public.pos_offline_sync(jsonb_build_object('uuid', 'pend-com-0001', 'emp', :mesera, 'pin', '2222', 'device', 'Tablet',
  'order', jsonb_build_object('id', :ob, 'kind', 'mesa', 'table_id', :t2, 'label', 'Mesa B'), 'items', jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 2)))) as sb \gset
reset role;
select prueba.ok((select status from public.pos_orders where id = :oa) = 'cobrada' and (select count(*) from public.pos_payments where order_id = :oa and amount > 0) = 1,
  'el cobro de la laptop se sube una sola vez: Mesa A queda cobrada con un solo pago');
select (select round(total - paid, 2) from public.pos_totals(:ob)) as falta_b2 \gset
select prueba.ok(:falta_b2 > :falta_b, 'los platos de la laptop llegan a Mesa B (su total sube)');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.falla(format('select public.pos_pay(%s, %L, %s, %L)', :caja, '1111', :oa, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :falta_a))),
  'El pedido ya está cerrado', 'después, la otra tablet ve que Mesa A ya está cobrada');
select public.pos_precuenta(:mesera, '2222', :ob);
select public.pos_pay(:caja, '1111', :ob, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :falta_b2, 'device', 'Caja'))) as pb \gset
reset role;
select prueba.ok((:'pb'::jsonb ->> 'closed')::boolean and (select status from public.pos_orders where id = :ob) = 'cobrada',
  'Mesa B ya se cobra entera (con los platos de la laptop) y su precuenta sale');

-- 4) Una mesa atendida por la laptop (cuenta abierta sin internet) y abierta otra vez con internet: esa cuenta tampoco se
--    cobra hasta que suba lo de la laptop, que va a ella
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_pendientes(jsonb_build_array(
  jsonb_build_object('uuid', 'pend-com-0002', 'type', 'comanda', 'order', jsonb_build_object('tmp', 'sr-mesa77', 'kind', 'mesa', 'table_id', :t3, 'label', 'Mesa C')),
  jsonb_build_object('uuid', 'pend-com-0003', 'type', 'comanda', 'order', jsonb_build_object('tmp', 'sr-llevar9', 'kind', 'llevar', 'label', 'Para llevar: Ana')),
  jsonb_build_object('uuid', 'pend-pago-0003', 'type', 'pago', 'order', jsonb_build_object('tmp', 'sr-llevar9', 'label', 'Para llevar: Ana'))));
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', :t3) as oc \gset
select public.pos_enviar(:mesera, '2222', :oc, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)));
reset role;
select (select round(total - paid, 2) from public.pos_totals(:oc)) as falta_c \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.falla(format('select public.pos_pay(%s, %L, %s, %L)', :caja, '1111', :oc, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :falta_c))),
  'quedarían sin cobrar', 'la cuenta abierta con internet en una mesa atendida por la laptop no se cobra todavía');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_sync(jsonb_build_object('uuid', 'pend-com-0002', 'emp', :mesera, 'pin', '2222',
  'order', jsonb_build_object('tmp', 'sr-mesa77', 'kind', 'mesa', 'table_id', :t3, 'label', 'Mesa C'), 'items', jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)))) as sc \gset
reset role;
select prueba.ok((:'sc'::jsonb ->> 'order_id')::bigint = :oc, 'lo de la laptop va a la cuenta abierta de esa mesa');
select (select round(total - paid, 2) from public.pos_totals(:oc)) as falta_c2 \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_pay(:caja, '1111', :oc, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :falta_c2, 'device', 'Caja'))) as pc \gset
reset role;
select prueba.ok((:'pc'::jsonb ->> 'closed')::boolean and :falta_c2 > :falta_c, 'cuando sube, se cobra entera (con lo de la laptop)');

-- 5) Una cuenta abierta sin internet que ya empezó a subir (sus platos sí, su cobro todavía no): no se cobra con internet
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_sync(jsonb_build_object('uuid', 'pend-com-0003', 'emp', :mesera, 'pin', '2222',
  'order', jsonb_build_object('tmp', 'sr-llevar9', 'kind', 'llevar', 'label', 'Para llevar: Ana'), 'items', jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)))) as sd \gset
reset role;
select (:'sd'::jsonb ->> 'order_id')::bigint as od \gset
select (select round(total - paid, 2) from public.pos_totals(:od)) as falta_d \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.falla(format('select public.pos_pay(%s, %L, %s, %L)', :caja, '1111', :od, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :falta_d))),
  'ya se cobró sin internet', 'el para llevar abierto sin internet, con sus platos ya arriba y el cobro todavía en la laptop, no se cobra otra vez');
-- El puente vuelve a contar su lista, ya sin el cobro (se borró de su archivo): se suelta
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select prueba.ok(public.pos_offline_pendientes('[]'::jsonb) = 0, 'con la lista vacía del puente no queda nada pendiente');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_pay(:caja, '1111', :od, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :falta_d, 'device', 'Caja'))) as pd \gset
reset role;
select prueba.ok((:'pd'::jsonb ->> 'closed')::boolean, 'y la cuenta se cobra');

-- 6) Si el puente deja de avisar 12 horas (laptop apagada o rota), se suelta
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', :t1) as oe \gset
reset role;
insert into public.pos_offline_pendiente (uuid, kind, order_id, label, reported_at) values ('pend-vieja-0001', 'pago', :oe, 'Mesa E', now() - interval '13 hours');
select prueba.ok(public.pos_offline_bloqueo(:oe, 'cobrar') is null, 'lo que el puente avisó hace más de 12 horas ya no frena');
update public.pos_offline_pendiente set reported_at = now() - interval '11 hours' where uuid = 'pend-vieja-0001';
select prueba.ok(public.pos_offline_bloqueo(:oe, 'cobrar') like 'Esta cuenta ya se cobró sin internet%', 'lo de hace 11 horas sí');
delete from public.pos_offline_pendiente where uuid = 'pend-vieja-0001';
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_cancel(:caja, '1111', :oe, '');
reset role;

-- 7) El libro de la pestaña de la laptop sin cuenta de sala lo entrega el puente, con el nombre de la tablet (marcado: lo entregó
--    la laptop). La laptop sigue sin poder entregar libros como tablet, y si después lo entrega la tablet, vale el de la tablet.
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select prueba.ok(public.pos_offline_report_puente('Tablet Edo', jsonb_build_array(jsonb_build_object('uuid', 'libro-puente-0001', 'tipo', 'pago', 'at', '2026-12-31T01:00:00Z',
  'label', 'Edo 2', 'total', 12.5, 'n', 2), jsonb_build_object('uuid', 'libro-puente-0001', 'tipo', 'pago', 'total', 1))) = 1, 'el puente entrega el libro de la pestaña de la laptop (lo repetido, una vez)');
select prueba.falla($$select public.pos_offline_report('Caja', '[]')$$, 'no está autorizado', 'la laptop sigue sin entregar libros como tablet');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.falla($$select public.pos_offline_report_puente('Caja', '[]')$$, 'Sin permiso', 'y una tablet no entrega libros como laptop');
reset role;
select prueba.ok((select device = 'Tablet Edo' and kind = 'pago' and total = 12.5 and via = 'laptop' from public.pos_offline_tablet where uuid = 'libro-puente-0001'),
  'queda con el nombre de la tablet que lo hizo, marcado «lo entregó la laptop»');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.ok(public.pos_offline_report('Tablet Edo', jsonb_build_array(jsonb_build_object('uuid', 'libro-puente-0001', 'tipo', 'pago', 'label', 'Edo 2', 'total', 12.5, 'n', 2))) = 1,
  'si después lo entrega la tablet...');
reset role;
select prueba.ok((select via = 'tablet' from public.pos_offline_tablet where uuid = 'libro-puente-0001'), '...vale el de la tablet');
delete from public.pos_offline_tablet where uuid = 'libro-puente-0001';   -- (no queda para el resumen del turno de otras pruebas)
set role anon;
select prueba.falla($$select public.pos_offline_report_puente('x', '[]')$$, 'permission denied', 'sin cuenta no se entrega nada');
select prueba.falla($$select public.pos_offline_pendientes('[]')$$, 'permission denied', 'ni se dice qué tiene la laptop');
reset role;
-- 8) Un envío a cocina sin respuesta que pasó a la laptop con su número (y el que estaba en camino llega tarde con internet): en
--    cualquier orden, los platos quedan una sola vez
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', :t2) as of1 \gset
select public.pos_enviar(:mesera, '2222', :of1, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 2, 'envio', 'envio-dudoso-0001')));
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_sync(jsonb_build_object('uuid', 'envio-dudoso-0001', 'emp', :mesera, 'pin', '2222',
  'order', jsonb_build_object('id', :of1, 'kind', 'mesa', 'table_id', :t2), 'items', jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 2)))) as sf \gset
reset role;
select prueba.ok((select count(*) from public.pos_items where order_id = :of1 and status <> 'anulado') = 1 and :'sf'::jsonb ->> 'nota' like '%ya había llegado con internet%',
  'llegó primero el envío con internet: la copia de la laptop (mismo número) no lo repite');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', :t3) as og1 \gset
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_sync(jsonb_build_object('uuid', 'envio-dudoso-0002', 'emp', :mesera, 'pin', '2222',
  'order', jsonb_build_object('id', :og1, 'kind', 'mesa', 'table_id', :t3), 'items', jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))));
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_enviar(:mesera, '2222', :og1, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1, 'envio', 'envio-dudoso-0002'))) as eg \gset
reset role;
select prueba.ok((select count(*) from public.pos_items where order_id = :og1 and status <> 'anulado') = 1 and (:'eg'::jsonb ->> 'ya')::boolean,
  'llegó primero la copia de la laptop: el envío que llega tarde con internet (mismo número) no lo repite');
-- (las cuentas de prueba no quedan abiertas: otras pruebas cierran la caja)
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_cancel(:caja, '1111', :of1, 'Prueba del envío sin respuesta');
select public.pos_cancel(:caja, '1111', :og1, 'Prueba del envío sin respuesta');
reset role;
\echo 'TODAS LAS PRUEBAS DE LO PENDIENTE DE LA LAPTOP PASARON'
