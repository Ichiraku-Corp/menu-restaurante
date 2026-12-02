-- Arreglos de sala y cocina (auditoría del 30/11): S1 a S10, S12, S14 y S15. Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
select (select id from public.employees where name = 'Mesera Prueba') mesera, (select id from public.employees where name = 'Cajera Prueba') caja,
       (select id from public.dishes where name = 'Gyozas') gy, (select price from public.dishes where name = 'Gyozas') pgy,
       (select id from public.dishes where name = 'Teuchi') teuchi, (select id from public.dishes where name = 'Kakashi') kakashi,
       not exists (select 1 from public.pos_sessions where status = 'abierta') hay_que_abrir \gset
update public.dishes set available = true where id in (:gy, :teuchi, :kakashi);
-- Extras (como en el local: una categoría «es_extra» y el ramen que los ofrece)
update public.categories set con_extras = true where name in ('Ramen', 'Especiales');
insert into public.categories (name, position, es_extra) values ('Extras aud', 51, true) returning id as cext \gset
insert into public.dishes (category_id, name, price, tags, position) values (:cext, 'Extra huevo aud', 1, '{solo-caja}', 1) returning id as huevo \gset
insert into public.dishes (category_id, name, price, tags, position) values (:cext, 'Extra pollo aud', 4, '{solo-caja}', 2) returning id as pollo \gset
\if :hay_que_abrir
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_cash_open(:caja, '1111', 0, 0) \g /dev/null
reset role;
\endif
-- ---------------------------------------------------------------- S1: un plato «sin enviar» se cambia (cantidad y nota) sin borrarse
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', null, 'Sol') as o1 \gset
-- Lo que quedó guardado «sin enviar» (al salir, al tomar la mesa otra persona…): 2 Teuchi Gr, uno por plato con huevo, y un pollo aparte
select public.pos_add(:mesera, '2222', :o1, jsonb_build_array(jsonb_build_object('dish_id', :teuchi, 'variant', 'Gr', 'qty', 2),
  jsonb_build_object('dish_id', :huevo, 'qty', 2, 'extra_de', 0), jsonb_build_object('dish_id', :pollo, 'qty', 1, 'extra_de', 0))) \g /dev/null
reset role;
select (select id from public.pos_items where order_id = :o1 and dish_id = :teuchi) t1, (select id from public.pos_items where order_id = :o1 and dish_id = :huevo) h1,
       (select id from public.pos_items where order_id = :o1 and dish_id = :pollo) p1 \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_item_edit(:mesera, '2222', :t1, 3, '  bien caliente ') \g /dev/null
reset role;
select prueba.ok((select qty = 3 and notes = 'bien caliente' and status = 'pendiente' from public.pos_items where id = :t1),
  'S1: el plato sin enviar se cambia (3 en vez de 2, con su nota) y sigue en la cuenta');
select prueba.ok((select qty from public.pos_items where id = :h1) = 3 and (select qty from public.pos_items where id = :p1) = 1,
  'S1: el extra que iba uno por plato sigue la cantidad nueva; el que iba aparte se queda como estaba');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.falla(format('select public.pos_item_edit(%s, %L, %s, 0, %L)', :mesera, '2222', :t1, ''), 'Cantidad', 'S1: la cantidad tiene que ser de 1 o más');
select prueba.falla(format('select public.pos_item_edit(%s, %L, %s, 1, %L)', :mesera, '9999', :t1, ''), 'PIN', 'S1: cambiarlo pide el PIN');
select public.pos_send(:mesera, '2222', :o1) \g /dev/null
select prueba.falla(format('select public.pos_item_edit(%s, %L, %s, 1, %L)', :mesera, '2222', :t1, ''), 'ya salió a cocina',
  'S1: lo que ya salió a cocina no se cambia así (se anula con motivo)');
reset role;
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false);
select prueba.falla(format('select public.pos_item_edit(%s, %L, %s, 1, %L)', :mesera, '2222', :t1, ''), 'permission denied', 'S1: el público no puede llamarla');
reset role;
-- ---------------------------------------------------------------- S10: el número de la orden en el recibo y la precuenta
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', null, 'Zoe') as o10 \gset
select public.pos_add(:mesera, '2222', :o10, jsonb_build_array(jsonb_build_object('dish_id', :gy, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :o10) \g /dev/null
select public.pos_precuenta(:mesera, '2222', :o10) \g /dev/null
reset role;
select day_number as n10 from public.pos_orders where id = :o10 \gset
select body as pre10 from public.pos_print_jobs where printer = 'caja' and body like '%PRECUENTA%Para llevar: Zoe%' order by id desc limit 1 \gset
select prueba.ok(:'pre10' like E'@logo\n~^ICHIRAKU RAMEN\n~PRECUENTA - no es factura\n~^ORDEN #' || :n10 || E'\nPara llevar: Zoe%',
  'S10: la precuenta de un pedido para llevar dice «ORDEN #' || :n10 || '» en grande, arriba (el número de la pantalla de listos)');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select (public.pos_order(:o10) -> 'totals' ->> 'total')::numeric as t10 \gset
select public.pos_pay(:caja, '1111', :o10, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :t10))) \g /dev/null
select public.pos_open_delivery(:caja, '1111', 'Luz', '04141234500', 'Centro', 2, 'propio') as od10 \gset
select public.pos_add(:mesera, '2222', :od10, jsonb_build_array(jsonb_build_object('dish_id', :gy, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :od10) \g /dev/null
select public.pos_precuenta(:mesera, '2222', :od10) \g /dev/null
reset role;
select body as rec10 from public.pos_print_jobs where printer = 'caja' and body like '%RECIBO%Para llevar: Zoe%' order by id desc limit 1 \gset
select day_number as nd10 from public.pos_orders where id = :od10 \gset
select prueba.ok(:'rec10' like E'@logo\n~^ICHIRAKU RAMEN\n~RECIBO - no es factura fiscal\n~^ORDEN #' || :n10 || E'\n%',
  'S10: el recibo también (antes solo decía «Para llevar: Zoe»)');
select prueba.ok((select body from public.pos_print_jobs where printer = 'caja' and body like '%PRECUENTA%Delivery: Luz%' order by id desc limit 1)
  like E'%~PRECUENTA - no es factura\n~^ORDEN #' || :nd10 || E'\nDelivery: Luz%', 'S10: y el delivery');
-- En la mesa no hace falta: el cliente no busca su número en la pantalla
select t.id as mesa10 from public.pos_tables t where t.active and not exists (select 1 from public.pos_orders o where o.table_id = t.id and o.status = 'abierta')
  order by t.id limit 1 \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', :mesa10, '') as om10 \gset
select public.pos_add(:mesera, '2222', :om10, jsonb_build_array(jsonb_build_object('dish_id', :gy, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :om10) \g /dev/null
select public.pos_precuenta(:mesera, '2222', :om10) \g /dev/null
reset role;
select prueba.ok((select body from public.pos_print_jobs where printer in ('caja', 'edo') and body like '%PRECUENTA%' || public.pos_order_label(:om10) || '%'
                  order by id desc limit 1) not like '%ORDEN #%', 'S10: la precuenta de una mesa sigue sin el número');
-- ---------------------------------------------------------------- S14: anular una cuenta con platos sin enviar pide el motivo
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', null, 'Rin') as o14 \gset
select public.pos_add(:mesera, '2222', :o14, jsonb_build_array(jsonb_build_object('dish_id', :gy, 'qty', 3))) \g /dev/null
select prueba.falla(format('select public.pos_cancel(%s, %L, %s, %L)', :caja, '1111', :o14, ''), 'motivo',
  'S14: anular una cuenta con platos guardados «sin enviar» pide el motivo (antes se anulaba sin motivo)');
select public.pos_cancel(:caja, '1111', :o14, 'Se fue sin pedir') \g /dev/null
-- Una mesa abierta por error, sin ningún plato, se sigue borrando sin motivo
select public.pos_open(:mesera, '2222', null, 'Vacía') as o14b \gset
select public.pos_cancel(:caja, '1111', :o14b, '') \g /dev/null
reset role;
select prueba.ok((select status = 'anulada' and void_reason = 'Se fue sin pedir' from public.pos_orders where id = :o14)
  and exists (select 1 from public.pos_log where order_id = :o14 and action = 'anular_pedido' and detail ->> 'motivo' = 'Se fue sin pedir'
              and (detail ->> 'platos_sin_enviar')::int = 1),
  'S14: queda anulada con su motivo en el cierre, y dice cuántos platos sin enviar tenía');
select prueba.ok(not exists (select 1 from public.pos_orders where id = :o14b), 'S14: una cuenta vacía se sigue borrando sin pedir motivo');
rollback;
\echo 'TODAS LAS PRUEBAS DE LOS ARREGLOS DE SALA DEL 30/11 PASARON'
