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
select public.pos_cash_close(:caja, '1111', '{}'::jsonb, '') \g /dev/null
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

\echo 'TODAS LAS PRUEBAS DE LA AUDITORÍA DE CAJA PASARON'
