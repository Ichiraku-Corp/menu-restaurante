-- Arreglos de Gestión y reportes (revisión del 25/11): cada bloque repite lo que encontró la auditoría y comprueba el
-- arreglo. Todo en transacciones que se deshacen, menos la carrera del resumen semanal (dos conexiones de verdad), que
-- borra lo suyo al terminar.
\set ON_ERROR_STOP 1
\set QUIET 1
insert into public.staff (email, role) values ('dueno@prueba.test', 'dueño') on conflict do nothing;
select (select id from public.employees where name = 'Cajera Prueba') caja, (select id from public.employees where name = 'Mesera Prueba') mesera,
       (now() at time zone 'America/Caracas')::date hoy \gset

-- ================================================================ u14: cambiar la unidad de compra
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true) \g /dev/null
insert into public.ingredients (name, buy_unit, buy_qty, buy_price, min_qty) values ('Queso Mei', 'kg', 1, 8, 2) returning id as queso \gset
select public.register_movement(:'queso', 'compra', 5, 'kg', 'compra inicial') \g /dev/null
select public.propose_price(:'queso', 4.08, 500, 'g', null, 'n8n', 'Queso 500 g 4,08') ->> 'status' as st \gset
select prueba.ok(:'st' = 'applied' and (select (buy_unit, stock_qty, min_qty) = ('g', 5000::numeric, 2000::numeric) from public.ingredients where id = :queso),
  'un precio de n8n que pasa el queso de kg a g convierte el stock (5 kg = 5000 g) y el mínimo (2 kg = 2000 g)');
select prueba.ok((public.register_movement(:'queso', 'merma', 100, 'g', 'se dañó') ->> 'stock')::numeric = 4900, 'una merma de 100 g deja 4900 g (antes: −95)');
select prueba.ok((select qty_stock from public.inventory_movements where ingredient_id = :queso and kind = 'compra') = 5000,
  'lo anotado en el inventario también pasa a la unidad nueva (la compra de 5 kg = 5000 g)');
-- Gestión › Insumos (el formulario manda la fila con el mínimo de siempre)
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
update public.ingredients set buy_unit = 'kg', buy_qty = 1, buy_price = 8.16, min_qty = 2000 where id = :queso;
reset role;
select prueba.ok((select (stock_qty, min_qty) = (4.9::numeric, 2::numeric) from public.ingredients where id = :queso), 'en Gestión, volver a kg deja 4,9 kg y el mínimo en 2 kg');
update public.ingredients set buy_unit = 'g', buy_qty = 1000, min_qty = 1500 where id = :queso;
select prueba.ok((select (stock_qty, min_qty) = (4900::numeric, 1500::numeric) from public.ingredients where id = :queso),
  'si el mismo cambio trae el mínimo ya en la unidad nueva, se respeta (1500 g)');
select prueba.falla(format('update public.ingredients set buy_unit = %L where id = %s', 'unidad', :queso), 'cuéntalo en 0',
  'no deja pasar de peso a unidades un insumo con stock');
select (public.propose_price(:'queso', 10, 10, 'unidad', null, 'n8n', 'en unidades') ->> 'id')::bigint as pu \gset
select prueba.falla(format('select public.decide_price(%s, true)', :pu), 'cuéntalo en 0', 'ni aprobando un precio en unidades');
insert into public.ingredients (name, buy_unit, buy_qty, buy_price, min_qty) values ('Soya Mei', 'l', 1, 6, 2) returning id as soya \gset
select public.prep_save(null, 'Teriyaki Mei', 1, 'l', jsonb_build_array(jsonb_build_object('ingredient_id', :soya, 'qty', 500, 'unit', 'ml'))) as prep \gset
select prueba.falla(format('update public.ingredients set buy_unit = %L where id = %s', 'unidad', :soya), 'se usa en recetas o preparaciones',
  'ni pasar de litros a unidades un insumo que lleva una preparación');
select public.import_data('insumos', '[{"nombre":"Soya Mei","unidad":"unidad","cantidad_compra":"1","precio":"6"}]'::jsonb, false) -> 'rows' -> 0 as fila \gset
select prueba.ok(:'fila'::jsonb ->> 'st' = 'error' and (select buy_unit from public.ingredients where id = :soya) = 'l' and (select buy_price from public.ingredients where id = :prep) = 3,
  'la planilla tampoco: la fila sale con error, la unidad no cambia y la preparación conserva su costo');
select public.import_data('insumos', '[{"nombre":"Soya Mei","unidad":"ml","cantidad_compra":"1000","precio":"6"}]'::jsonb, false) \g /dev/null
select prueba.ok((select (buy_unit, min_qty) = ('ml', 2000::numeric) from public.ingredients where id = :soya),
  'la planilla de l a ml pasa el mínimo a ml (2 l = 2000 ml) y no lo borra cuando no trae la columna «minimo»');
rollback;

-- ================================================================ i1: números de la planilla
begin;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
select prueba.ok(public.imp_num('1.000') = 1000 and public.imp_num('2.500') = 2500 and public.imp_num('12.345.678') = 12345678
  and public.imp_num('1.000,00') = 1000 and public.imp_num('12,50') = 12.5 and public.imp_num('3.20') = 3.2 and public.imp_num('0.500') = 0.5
  and public.imp_num('1,234.5') = 1234.5 and public.imp_num('0,9') = 0.9,
  'la planilla lee «1.000» y «2.500» como mil y dos mil quinientos, y sigue leyendo «12,50», «3.20», «0,9» y «1,234.5»');
select public.import_data('insumos', '[{"nombre":"Harina Nami","unidad":"g","cantidad_compra":"1.000","precio":"1,20"}]'::jsonb, true) -> 'rows' -> 0 ->> 'msg' as msg \gset
select prueba.ok(:'msg' = 'Harina Nami · 1.000 g a Ref 1,20', 'la vista previa muestra el número ya entendido, como se escribe aquí: «' || :'msg' || '»');
select public.import_data('insumos', '[{"nombre":"Harina Nami","unidad":"g","cantidad_compra":"1.000","precio":"1,20"}]'::jsonb, false) \g /dev/null
select prueba.ok((select buy_qty from public.ingredients where name = 'Harina Nami') = 1000, 'y carga 1000 g (antes: 1 g, el kilo a Ref 1200)');
select public.import_data('recetas', '[{"plato":"Gyozas","insumo":"Harina Nami","cantidad":"1.250","unidad":"g"}]'::jsonb, true) -> 'rows' -> 0 ->> 'msg' as msg \gset
select prueba.ok(:'msg' like '%Harina Nami 1.250 g', 'en las recetas la vista previa también dice la cantidad entendida: «' || :'msg' || '»');
rollback;

-- ================================================================ i11: precios pendientes del mismo insumo
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true) \g /dev/null
insert into public.ingredients (name, buy_unit, buy_qty, buy_price) values ('Pollo Sol', 'kg', 1, 5) returning id as pollo \gset
select (public.propose_price(:'pollo', 6.00, 1, 'kg', null, 'n8n', 'lunes: pollo 6') ->> 'id')::bigint as a \gset
select (public.propose_price(:'pollo', 7.50, 1, 'kg', null, 'n8n', 'jueves: pollo 7,50') ->> 'id')::bigint as b \gset
select prueba.ok((select status from public.price_updates where id = :a) = 'rejected' and (select status from public.price_updates where id = :b) = 'pending',
  'al llegar un precio nuevo del mismo insumo, el pendiente de antes queda reemplazado');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
select public.decide_price(:b, true) \g /dev/null
select prueba.falla(format('select public.decide_price(%s, true)', :a), 'ya no está pendiente', 'el de antes ya no se puede aprobar');
select prueba.ok((select buy_price from public.ingredients where id = :pollo) = 7.50, 'aprobando en el orden de la lista queda el precio más nuevo (7,50)');
select (public.propose_price(:'pollo', 9.00, 1, 'kg', null, 'n8n', 'viernes') ->> 'id')::bigint as c \gset
update public.price_updates set created_at = now() - interval '1 hour' where id = :c;
update public.ingredients set buy_price = 8 where id = :pollo;   -- después, el precio se cambió a mano en Gestión
select prueba.falla(format('select public.decide_price(%s, true)', :c), 'quedó viejo', 'un pendiente más viejo que un cambio a mano no lo pisa');
rollback;

-- ================================================================ i12: guardar una receta es todo o nada
begin;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
select (select min(id) from public.dishes) as plato, (select min(id) from public.ingredients where not is_prep and buy_unit in ('kg', 'g')) as ing \gset
select public.recipe_save(:plato, 'Rin', jsonb_build_array(jsonb_build_object('ingredient_id', :ing, 'qty', 120, 'unit', 'g'),
                                                          jsonb_build_object('ingredient_id', :ing, 'qty', 30, 'unit', 'g'))) as n \gset
select prueba.ok(:n = 2 and (select count(*) from public.recipe_items where dish_id = :plato and variant = 'Rin') = 2, 'la receta se guarda en un solo pedido');
select prueba.falla(format('select public.recipe_save(%s, %L, %L::jsonb)', :plato, 'Rin',
  jsonb_build_array(jsonb_build_object('ingredient_id', :ing, 'qty', 1200000000, 'unit', 'g'))), 'overflow', 'una cantidad imposible no se guarda');
select prueba.ok((select string_agg(trim_scale(qty)::text, ',' order by position) from public.recipe_items where dish_id = :plato and variant = 'Rin') = '120,30',
  'y la receta queda como estaba (antes quedaba vacía)');
select public.recipe_save(:plato, 'Rin', jsonb_build_array(jsonb_build_object('ingredient_id', :ing, 'qty', 90, 'unit', 'g'))) \g /dev/null
select prueba.ok((select string_agg(trim_scale(qty)::text, ',') from public.recipe_items where dish_id = :plato and variant = 'Rin') = '90', 'guardar de nuevo la reemplaza completa');
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', true) \g /dev/null
select prueba.falla(format('select public.recipe_save(%s, %L, %L::jsonb)', :plato, 'Rin', '[]'), 'Sin permiso', 'una tablet no cambia recetas');
rollback;

-- ================================================================ i14: el empleado de una merma
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true) \g /dev/null
insert into public.employees (name, job_title) values ('Kai', 'Cocinero') returning id as kai \gset
insert into public.employees (name, job_title, device_user_id) values ('Zoe', 'Mesonera', :'kai') returning id as zoe \gset
insert into public.ingredients (name, buy_unit, buy_qty, buy_price) values ('Cebollín Kai', 'kg', 1, 3) returning id as ceb \gset
select prueba.ok((public.register_movement(:'ceb', 'merma', 0.5, 'kg', 'se dañó', :'kai', 'nex') ->> 'employee_id')::bigint = :kai,
  'Gestión y Nex mandan el id: la merma queda a nombre de Kai aunque el nº del equipo facial de Zoe sea ese mismo número');
select prueba.ok((public.register_movement(:'ceb', 'merma', 0.1, 'kg', 'n8n', null, 'n8n', :'kai') ->> 'employee_id')::bigint = :zoe,
  'n8n manda el nº del equipo facial aparte (p_device_user): queda a nombre de Zoe');
select prueba.ok((public.register_movement(:'ceb', 'merma', 0.1, 'kg', 'por nombre', 'kai') ->> 'employee_id')::bigint = :kai, 'el nombre exacto sigue sirviendo');
rollback;

-- ================================================================ i15: la tablet no anota inventario sin PIN
begin;
insert into public.ingredients (name, buy_unit, buy_qty, buy_price, zone) values ('Agua Luz', 'unidad', 1, 0.5, 'afuera') returning id as agua \gset
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', true) \g /dev/null
select prueba.falla(format('select public.register_movement(%L, %L, 999, null, %L, null, %L)', :agua, 'compra', 'nada llegó', 'pos'), 'Sin permiso',
  'la cuenta «sala» de las tablets ya no anota compras directo, sin PIN y a nombre de cualquiera');
select prueba.falla(format('select public.register_movement(%L, %L, 1, null, %L, null, %L)', :agua, 'conteo', 'x', 'pos'), 'Sin permiso', 'ni conteos');
select prueba.falla(format('select public.inv_move(%L, %L, 1, null, %L, null, %L)', :agua, 'compra', 'x', 'pos'), 'permission denied', 'ni llama a la versión interna');
select public.pos_purchase(:caja, '1111', jsonb_build_array(jsonb_build_object('id', :agua, 'qty', 24))) \g /dev/null
select public.pos_count(:mesera, '2222', jsonb_build_array(jsonb_build_object('id', :agua, 'qty', 20))) \g /dev/null
reset role;
select prueba.ok((select stock_qty from public.ingredients where id = :agua) = 20
  and exists (select 1 from public.inventory_movements where ingredient_id = :agua and kind = 'compra' and qty = 24 and employee_id = :caja)
  and exists (select 1 from public.inventory_movements where ingredient_id = :agua and kind = 'conteo' and qty = 20 and employee_id = :mesera),
  'con PIN la tablet sí anota lo que llegó y los conteos, a nombre de quien puso el PIN');
rollback;

-- ================================================================ i18: «Cerrar caja» desde cualquier equipo de caja
begin;
insert into public.staff (email, role) values ('cajero@prueba.test', 'cajero') on conflict (email) do update set role = 'cajero';
update public.pos_orders set status = 'anulada', closed_at = coalesce(closed_at, now()) where status = 'abierta';
update public.pos_sessions set status = 'cerrada', closed_at = now() where status = 'abierta';
insert into public.ingredients (name, buy_unit, buy_qty, buy_price, zone, inv_active, stock_qty) values ('Refresco Luz', 'unidad', 1, 0.8, 'afuera', true, 10)
  returning id as refresco \gset
-- Turno con una venta: el cierre la pasa a Ventas e Inventario (apply_sales_consumption) y cuenta lo de afuera (register_movement)
insert into public.pos_sessions (opened_by, opening_usd, opening_bs) values (:caja, 0, 0) returning id as s1 \gset
insert into public.pos_orders (kind, label, status, opened_by, opened_at, closed_by, closed_at, session_id, service_pct)
  values ('llevar', 'Cierre Luz', 'cobrada', :mesera, now(), :caja, now(), :s1, 0) returning id as o1 \gset
insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status, created_by) values (:o1, :plato, 'Plato Luz', 1, 10, 'enviado', :mesera);
insert into public.pos_payments (order_id, method, currency, amount, amount_ref, created_by, session_id, device) values (:o1, 'efectivo_usd', 'REF', 10, 10, :caja, :s1, 'Caja');
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"cajero@prueba.test"}', true) \g /dev/null
select public.pos_cash_close(:caja, '1111', prueba.conteo(jsonb_build_object('efectivo_usd', 10, '_inv', jsonb_build_object(:'refresco', 7))), '') ->> 'status' as st \gset
reset role;
select prueba.ok(:'st' = 'cerrada' and (select stock_qty from public.ingredients where id = :refresco) = 7
  and exists (select 1 from public.inventory_movements where ingredient_id = :refresco and kind = 'conteo' and employee_id = :caja)
  and (select source from public.daily_sales where sale_date = public.pos_dia_turno(now())) = 'pos',   -- día de turno (de madrugada, el de ayer)
  'la caja se cierra desde un equipo con la cuenta «cajero» (antes: «Sin permiso»), con el conteo de afuera y las ventas del día');
insert into public.pos_sessions (opened_by, opening_usd, opening_bs) values (:caja, 0, 0) returning id as s2 \gset
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', true) \g /dev/null
select public.pos_cash_close(:caja, '1111', prueba.conteo(jsonb_build_object('efectivo_usd', 0, '_inv', jsonb_build_object(:'refresco', 6))), '') ->> 'status' as st \gset
reset role;
insert into public.pos_sessions (opened_by, opening_usd, opening_bs) values (:caja, 0, 0) returning id as s3 \gset
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
select public.pos_cash_close(:caja, '1111', prueba.conteo('{"efectivo_usd": 0}'), '') ->> 'status' as st2 \gset
reset role;
select prueba.ok(:'st' = 'cerrada' and :'st2' = 'cerrada' and (select stock_qty from public.ingredients where id = :refresco) = 6,
  'y sigue cerrándose desde la cuenta «sala» y desde la del dueño');
select prueba.ok(not has_function_privilege('authenticated', 'public.inv_move(text, text, numeric, text, text, bigint, text)', 'execute')
  and not has_function_privilege('anon', 'public.inv_sales_consumption(date)', 'execute') and not has_function_privilege('authenticated', 'public.inv_sales_consumption(date)', 'execute'),
  'las versiones internas que usa el cierre no las llama nadie de afuera');
rollback;

-- ================================================================ m3: el cierre después de medianoche cuenta el día y el mes del turno
begin;
insert into public.employees (name, job_title) values ('Mei', 'Maid') returning id as mei \gset
-- Turno del último día del mes pasado (5 p. m.) que se cierra a las 00:15 del día 1; Mei vende Ref 50 por Yummy a las 10 p. m.
-- y Ref 50 en una mesa a las 10:30 p. m.
select (date_trunc('month', now() at time zone 'America/Caracas') - interval '1 day')::date as fin \gset
insert into public.pos_sessions (opened_by, opened_at, status, closed_at)
  values (:caja, (:'fin'::date + time '17:00') at time zone 'America/Caracas', 'cerrada', (:'fin'::date + 1 + time '00:15') at time zone 'America/Caracas') returning id as sm \gset
insert into public.pos_orders (kind, label, status, opened_by, opened_at, closed_by, closed_at, session_id, service_pct)
  values ('llevar', 'Turno Mei', 'cobrada', :mei, (:'fin'::date + time '21:30') at time zone 'America/Caracas', :caja,
          (:'fin'::date + time '22:00') at time zone 'America/Caracas', :sm, 0) returning id as om \gset
insert into public.pos_items (order_id, name, qty, unit_price, status, created_by) values (:om, 'Gyozas', 10, 5, 'enviado', :mei);
insert into public.pos_payments (order_id, method, currency, amount, amount_ref, created_by, session_id, created_at)
  values (:om, 'yummy', 'REF', 50, 50, :caja, :sm, (:'fin'::date + time '22:00') at time zone 'America/Caracas');
-- y Ref 50 en una mesa a las 10:30 p. m. (desde el 5/12 los Tops cuentan como «Mis ventas»: Yummy no entra en los Tops)
insert into public.pos_orders (kind, label, status, opened_by, opened_at, closed_by, closed_at, session_id, service_pct)
  values ('mesa', 'Mesa de Mei', 'cobrada', :mei, (:'fin'::date + time '22:00') at time zone 'America/Caracas', :caja,
          (:'fin'::date + time '22:30') at time zone 'America/Caracas', :sm, 0) returning id as om2 \gset
insert into public.pos_items (order_id, name, qty, unit_price, status, created_by) values (:om2, 'Gyozas', 10, 5, 'enviado', :mei);
insert into public.pos_payments (order_id, method, currency, amount, amount_ref, created_by, session_id, created_at)
  values (:om2, 'efectivo_usd', 'REF', 50, 50, :caja, :sm, (:'fin'::date + time '22:30') at time zone 'America/Caracas');
select public.pos_session_report(:sm) as rep \gset
select prueba.ok(:'rep'::jsonb -> 'tops' -> 'day' @> jsonb_build_array(jsonb_build_object('id', :mei, 'sales', 50))
  and :'rep'::jsonb -> 'tops' -> 'month' @> jsonb_build_array(jsonb_build_object('id', :mei, 'sales', 50)),
  'el correo del cierre de las 00:15 cuenta en «Hoy» y «Este mes» lo del turno (antes salían vacíos)');
select prueba.ok((:'rep'::jsonb -> 'yummy_mes' ->> 'ref')::numeric >= 50 and (:'rep'::jsonb -> 'yummy_mes' ->> 'pedidos')::int >= 1, 'y «Yummy del mes» es el del mes del turno');
-- El ticket del cierre (sin correos configurados, se imprime): turno de ayer que se cierra hoy
update public.gestion_settings set report_emails = '' where id = 1;
update public.pos_orders set status = 'anulada', closed_at = coalesce(closed_at, now()) where status = 'abierta';
update public.pos_sessions set status = 'cerrada', closed_at = now() where status = 'abierta';
insert into public.pos_sessions (opened_by, opened_at, opening_usd, opening_bs) values (:caja, (:'hoy'::date - 1 + time '17:00') at time zone 'America/Caracas', 0, 0)
  returning id as sy \gset
insert into public.pos_orders (kind, label, status, opened_by, opened_at, closed_by, closed_at, session_id, service_pct)
  values ('llevar', 'Ayer Mei', 'cobrada', :mei, (:'hoy'::date - 1 + time '21:30') at time zone 'America/Caracas', :caja,
          (:'hoy'::date - 1 + time '22:00') at time zone 'America/Caracas', :sy, 0) returning id as oy \gset
insert into public.pos_items (order_id, name, qty, unit_price, status, created_by) values (:oy, 'Gyozas', 2, 9, 'enviado', :mei);
insert into public.pos_payments (order_id, method, currency, amount, amount_ref, created_by, session_id, device) values (:oy, 'efectivo_usd', 'REF', 18, 18, :caja, :sy, 'Caja');
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', true) \g /dev/null
select public.pos_cash_close(:caja, '1111', prueba.conteo('{"efectivo_usd": 18}'), '') \g /dev/null
reset role;
select prueba.ok((select body from public.pos_print_jobs where printer = 'caja' and body like '^CIERRE DE CAJA%' order by id desc limit 1) ~ '\n[123]\. Mei ',
  'el ticket del cierre pone en «Mejores vendedores» a quien vendió en el turno, aunque se cierre al día siguiente');
rollback;

-- ================================================================ i19: el resumen semanal suma lo cobrado por método, sin vueltos
begin;
select (date_trunc('week', now() at time zone 'America/Caracas') - interval '70 days')::date as lun \gset
insert into public.employees (name, job_title) values ('Nami', 'Maid') returning id as nami \gset
-- Ref 15 pagados con $20 (vuelto $5)
insert into public.pos_orders (kind, label, status, opened_by, opened_at, closed_at, service_pct)
  values ('llevar', 'Semana A', 'cobrada', :nami, (:'lun'::date + 1 + time '13:00') at time zone 'America/Caracas', (:'lun'::date + 1 + time '13:30') at time zone 'America/Caracas', 0)
  returning id as w1 \gset
insert into public.pos_items (order_id, name, qty, unit_price, status, created_by) values (:w1, 'Plato', 1, 15, 'enviado', :nami);
insert into public.pos_payments (order_id, method, currency, amount, amount_ref, reference, created_by, created_at) values
  (:w1, 'efectivo_usd', 'REF', 20, 20, '', :caja, (:'lun'::date + 1 + time '13:30') at time zone 'America/Caracas'),
  (:w1, 'efectivo_usd', 'REF', -5, -5, 'vuelto', :caja, (:'lun'::date + 1 + time '13:30') at time zone 'America/Caracas');
-- Ref 10 pagados con $12: el vuelto de $2 queda de propina
insert into public.pos_orders (kind, label, status, opened_by, opened_at, closed_at, service_pct)
  values ('llevar', 'Semana B', 'cobrada', :nami, (:'lun'::date + 2 + time '13:00') at time zone 'America/Caracas', (:'lun'::date + 2 + time '13:30') at time zone 'America/Caracas', 0)
  returning id as w2 \gset
insert into public.pos_items (order_id, name, qty, unit_price, status, created_by) values (:w2, 'Plato', 1, 10, 'enviado', :nami);
insert into public.pos_payments (order_id, method, currency, amount, amount_ref, reference, created_by, created_at, is_tip) values
  (:w2, 'efectivo_usd', 'REF', 12, 12, '', :caja, (:'lun'::date + 2 + time '13:30') at time zone 'America/Caracas', false),
  (:w2, 'efectivo_usd', 'REF', -2, -2, 'vuelto>propina', :caja, (:'lun'::date + 2 + time '13:30') at time zone 'America/Caracas', false),
  (:w2, 'efectivo_usd', 'REF', 2, 2, 'propina (vuelto)', :caja, (:'lun'::date + 2 + time '13:30') at time zone 'America/Caracas', true);
-- Nami abona Ref 10 a su cuenta por pago móvil y sale $3 de la gaveta para hielo
insert into public.pos_payments (order_id, method, currency, amount, amount_ref, rate, reference, created_by, created_at, tab_employee_id) values
  (null, 'pago_movil', 'BS', 1000, 10, 100, '', :caja, (:'lun'::date + 3 + time '13:00') at time zone 'America/Caracas', :nami);
insert into public.pos_payments (order_id, method, currency, amount, amount_ref, reference, created_by, created_at, cash_out_reason) values
  (null, 'efectivo_usd', 'REF', -3, -3, 'salida', :caja, (:'lun'::date + 3 + time '14:00') at time zone 'America/Caracas', 'Hielo');
select public.pos_week_report(:'lun') as wk \gset
select prueba.ok((select (x ->> 'amount_ref')::numeric from jsonb_array_elements(:'wk'::jsonb -> 'methods') x where x ->> 'method' = 'efectivo_usd') = 25,
  'el resumen semanal suma en efectivo lo cobrado: Ref 25 (15 + 10), sin los vueltos ni la propina (antes: Ref 34)');
select prueba.ok(not exists (select 1 from jsonb_array_elements(:'wk'::jsonb -> 'methods') x where x ->> 'method' = 'pago_movil'),
  'el abono del personal a su cuenta no sale como cobro de ventas');
select prueba.ok((:'wk'::jsonb ->> 'tips')::numeric = 2 and (:'wk'::jsonb -> 'abonos' ->> 'amount_ref')::numeric = 10 and (:'wk'::jsonb -> 'abonos' ->> 'count')::int = 1,
  'las propinas (Ref 2) y los abonos (Ref 10) van aparte');
rollback;

-- ================================================================ i9: el cierre no pisa un día cargado a mano
begin;
select (:'hoy'::date + 20) as dia \gset
select set_config('request.jwt.claims', '{"role":"service_role"}', true) \g /dev/null
select public.upsert_daily_sales(:'dia', 640, 64, '{"efectivo": 300, "pago_movil": 404}'::jsonb, 40, '[]'::jsonb, 'manual', 'día sin caja') \g /dev/null
insert into public.pos_orders (kind, label, status, opened_at, closed_at, service_pct)
  values ('llevar', 'Pisado', 'cobrada', (:'dia'::date + time '13:00') at time zone 'America/Caracas', (:'dia'::date + time '13:20') at time zone 'America/Caracas', 0) returning id as op \gset
insert into public.pos_items (order_id, name, qty, unit_price, status) values (:op, 'Agua', 1, 12, 'enviado');
select public.pos_sync_day(:'dia') \g /dev/null
select prueba.ok((select (total, source) = (640.00, 'manual') and notes like 'día sin caja [Caja: también cobró Ref 12,00%' from public.daily_sales where sale_date = :'dia'),
  'el cierre de caja no pisa un día cargado a mano: se queda con sus Ref 640 y una nota de lo que cobró la caja');
select public.pos_sync_day(:'dia') \g /dev/null
select prueba.ok((select notes from public.daily_sales where sale_date = :'dia') ~ '^día sin caja \[Caja: [^]]*\]$', 'la nota no se repite si se cierra otra vez');
delete from public.daily_sales where sale_date = :'dia';
select prueba.ok((select (total, source) = (12.00, 'pos') from public.daily_sales where sale_date = :'dia'), 'si se borra en Gestión, vuelve lo que cobró la caja');
rollback;

-- ================================================================ u13: los días de la caja no se pisan y su servicio no se suma dos veces
begin;
select (:'hoy'::date - 150) as d5 \gset
insert into public.pos_orders (kind, label, status, opened_at, closed_at, service_pct)
  values ('llevar', 'Día caja', 'cobrada', (:'d5'::date + time '13:00') at time zone 'America/Caracas', (:'d5'::date + time '13:30') at time zone 'America/Caracas', 10) returning id as od \gset
insert into public.pos_items (order_id, name, qty, unit_price, status) values (:od, 'Plato', 2, 10, 'enviado');
select public.pos_sync_day(:'d5') \g /dev/null
select set_config('request.jwt.claims', '{"role":"service_role"}', true) \g /dev/null
select prueba.falla(format('select public.upsert_daily_sales(%L, 22, 2, %L::jsonb, 1, %L::jsonb, %L, %L)', :'d5', '{"efectivo": 22}', '[]', 'manual', 'solo una nota'),
  'vienen de la caja', 'un día que llenó la caja no se pisa desde Dinero › Ventas');
select (public.svc_month(:'d5') ->> 'service_hist')::numeric as h0 \gset
-- Así quedaba antes un día de la caja guardado sin cambios en Gestión
update public.daily_sales set source = 'manual', total = 42 where sale_date = :'d5';
select (public.svc_month(:'d5') ->> 'service_hist')::numeric as h1, (public.svc_month(:'d5') ->> 'service_pos')::numeric as sp \gset
select prueba.ok(:h1 = :h0 and :sp >= 2, 'Servicio y bonos no suma otra vez el servicio de un día de la caja guardado a mano');
select prueba.ok((select (x ->> 'service_hist')::numeric from jsonb_array_elements(public.svc_monthly()) x where (x ->> 'month')::date = date_trunc('month', :'d5'::date)::date) = :h0,
  'ni en la lista de meses');
rollback;

-- ================================================================ i10: las faltas cuentan desde la fecha de ingreso
begin;
select (date_trunc('month', now() at time zone 'America/Caracas') - interval '2 months')::date as m2 \gset
insert into public.employees (name, job_title, active, schedule, start_date) values ('Luz', 'Mesonera', true, '{}'::jsonb, '2025-01-01') returning id as luz \gset
insert into public.attendance_events (employee_id, event_time, kind, source) values (:luz, (:'m2'::date + time '12:00') at time zone 'America/Caracas', 'in', 'prueba');
insert into public.employees (name, job_title, active, start_date, schedule) values ('Sol', 'Mesonera', true, :'m2'::date + 19,
  '{"1":{"in":"12:00","out":"22:00"},"2":{"in":"12:00","out":"22:00"},"3":{"in":"12:00","out":"22:00"},"4":{"in":"12:00","out":"22:00"},"5":{"in":"12:00","out":"22:00"},"6":{"in":"12:00","out":"22:00"}}')
  returning id as sol \gset
insert into public.attendance_events (employee_id, event_time, kind, source)
select :sol, (d::date + time '11:55') at time zone 'America/Caracas', 'in', 'prueba'
from generate_series(:'m2'::date + 19, (:'m2'::date + interval '1 month - 1 day')::date, interval '1 day') d where extract(isodow from d) <> 7;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
select p ->> 'absent' as faltas, p ->> 'ok' as cumple from jsonb_array_elements(public.perf_month(:'m2') -> 'people') p where (p ->> 'employee_id')::bigint = :sol \gset
select prueba.ok(:faltas = 0 and :'cumple'::boolean, 'quien entra a mitad de mes no tiene faltas por los días antes de su ingreso y cumple (antes: «No cumple»)');
rollback;

-- ================================================================ i23: renombrar un tamaño se lleva su receta
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true) \g /dev/null
insert into public.ingredients (name, buy_unit, buy_qty, buy_price, inv_active, stock_qty) values ('Fideos Rin', 'kg', 1, 4, true, 10) returning id as fid \gset
insert into public.dishes (category_id, name, price, variants, available) select min(id), 'Ramen Rin', 8, '[{"label":"Peq","price":8},{"label":"Gr","price":12}]', true from public.categories
  returning id as ramen \gset
insert into public.recipe_items (dish_id, variant, ingredient_id, qty, unit) values (:ramen, 'Peq', :fid, 100, 'g'), (:ramen, 'Gr', :fid, 250, 'g');
update public.dishes set variants = '[{"label":"Pequeño","price":8},{"label":"Gr","price":12}]' where id = :ramen;
select prueba.ok((select string_agg(variant || ' ' || trim_scale(qty), ', ' order by variant) from public.recipe_items where dish_id = :ramen) = 'Gr 250, Pequeño 100',
  'renombrar un tamaño en la carta (Peq → Pequeño) se lleva su receta');
select public.upsert_daily_sales('2025-03-03', 80, 0, '{}'::jsonb, 10, '[{"name":"Ramen Rin","variant":"Pequeño","qty":10,"amount":80}]'::jsonb, 'prueba', '') \g /dev/null
select prueba.ok((select -sum(delta) from public.inventory_movements where ingredient_id = :fid and kind = 'consumo') = 1,
  '10 «Pequeño» vendidos descuentan 1 kg de fideos (su receta), no 2,5 kg (la del Gr)');
update public.dishes set variants = '[{"label":"Gr","price":12},{"label":"Pequeño","price":8}]' where id = :ramen;
select prueba.ok((select string_agg(variant, ',' order by variant) from public.recipe_items where dish_id = :ramen) = 'Gr,Pequeño', 'cambiar el orden de los tamaños no mueve las recetas');
insert into public.dishes (category_id, name, price, variants, available) select min(id), 'Udon Rin', 8, '[{"label":"Peq","price":8},{"label":"Gr","price":12}]', true from public.categories
  returning id as udon \gset
insert into public.recipe_items (dish_id, variant, ingredient_id, qty, unit) values (:udon, 'Gr', :fid, 300, 'g');
select public.upsert_daily_sales('2025-03-04', 32, 0, '{}'::jsonb, 4, '[{"name":"Udon Rin","variant":"Peq","qty":4,"amount":32}]'::jsonb, 'prueba', '') \g /dev/null
select prueba.ok(not exists (select 1 from public.inventory_movements where ingredient_id = :fid and kind = 'consumo' and source = 'ventas:2025-03-04'),
  'un tamaño sin receta no descuenta en silencio la receta de otro tamaño (en Carta › Platos sale «sin receta»)');
rollback;

-- ================================================================ m7: el resumen semanal, una sola vez y solo con permiso
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal1"}', true) \g /dev/null
select prueba.falla('select public.pos_week_queue()', 'Sin permiso', 'sin el segundo paso (2FA), el dueño no arma el resumen semanal');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
select prueba.ok(public.pos_week_queue() is not null, 'con el segundo paso, sí');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', true) \g /dev/null
select prueba.ok(public.pos_week_queue() is not null, 'y la laptop (cuenta «impresora») también');
rollback;

-- La laptop (cada minuto) y la función «correo» (cada 5) a la vez: dos conexiones de verdad con dblink
select extract(isodow from now() at time zone 'America/Caracas') = 1 and extract(hour from now() at time zone 'America/Caracas') < 8 as temprano,
       (date_trunc('week', now() at time zone 'America/Caracas')::date - 7) as sem \gset
\if :temprano
\echo 'ok: (lunes antes de las 8 a. m.: el resumen semanal todavía no sale; la carrera se prueba otro día)'
\else
create extension if not exists dblink with schema extensions;
select format('host=%s port=%s dbname=%s user=%s', coalesce(nullif(split_part(current_setting('unix_socket_directories'), ',', 1), ''), 'localhost'),
              current_setting('port'), current_database(), current_user) as cx \gset
select coalesce(trim(report_emails), '') as correos0 from public.gestion_settings where id = 1 \gset
update public.gestion_settings set report_emails = 'semanal@prueba.test' where id = 1;
delete from public.pos_reports where data ->> 'kind' = 'semanal' and data ->> 'from' = :'sem';
insert into public.pos_orders (kind, label, status, opened_at, closed_at, service_pct)
  values ('llevar', 'Semanal Zoe', 'cobrada', (:'sem'::date + 2 + time '13:00') at time zone 'America/Caracas', (:'sem'::date + 2 + time '13:30') at time zone 'America/Caracas', 0)
  returning id as osem \gset
select extensions.dblink_connect('m7a', :'cx'), extensions.dblink_connect('m7b', :'cx') \g /dev/null
select * from extensions.dblink('m7a', $$select set_config('request.jwt.claims', '{"role":"service_role"}', false)$$) as t(x text) \g /dev/null
select * from extensions.dblink('m7b', $$select set_config('request.jwt.claims', '{"role":"service_role"}', false)$$) as t(x text) \g /dev/null
-- A deja el resumen en cola y todavía no confirma; B llega mientras tanto
select extensions.dblink_exec('m7a', 'begin') \g /dev/null
select r as a_res from extensions.dblink('m7a', 'select public.pos_week_queue()') as t(r boolean) \gset
select extensions.dblink_send_query('m7b', 'select public.pos_week_queue()') \g /dev/null
select pg_sleep(0.5) \g /dev/null
select extensions.dblink_is_busy('m7b') = 1 as b_espera \gset
select extensions.dblink_exec('m7a', 'commit') \g /dev/null
select r as b_res from extensions.dblink_get_result('m7b') as t(r boolean) \gset
select count(*) from extensions.dblink_get_result('m7b') as t(r boolean) \g /dev/null
select extensions.dblink_disconnect('m7a'), extensions.dblink_disconnect('m7b') \g /dev/null
select count(*) as n_sem from public.pos_reports where data ->> 'kind' = 'semanal' and data ->> 'from' = :'sem' \gset
delete from public.pos_reports where data ->> 'kind' = 'semanal' and data ->> 'from' = :'sem';
delete from public.pos_orders where id = :osem;
update public.gestion_settings set report_emails = :'correos0' where id = 1;
select prueba.ok(:'a_res'::boolean and :'b_espera'::boolean and not :'b_res'::boolean and :n_sem = 1,
  'si la laptop y la función «correo» llegan a la vez, la segunda espera a la primera y el resumen semanal sale una sola vez (' || :n_sem || ')');
\endif

\echo 'TODAS LAS PRUEBAS DE LOS ARREGLOS DE GESTIÓN PASARON'
