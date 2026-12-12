-- Parte 2 del plan (Edgar, 12/12): caja y equipo.
-- 1) Yummy sin datos del cliente: el pedido se numera solo en el día («Yummy 1, 2, 3…»).
-- 2) Feria: si el cliente no da sus datos al abrir, queda el motivo en el pedido.
-- 3) Rol fijo en Gestión (Maid, Caja o Sin misiones): manda sobre el cargo para las misiones.
-- 4) Las mesas que pasa alguien de Caja cuentan en ventas, pero no dan botín ni misiones.
-- 5) Punto jurídico y punto natural: se cobran en bolívares y van por separado en el resumen del día.
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Maid Equipo', 'Maid nivel 1 · Kira', false, extensions.crypt('7171', extensions.gen_salt('bf'))),
  ('Cocina Equipo', 'Cocinero', false, extensions.crypt('7272', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Cajera Prueba') caja, (select id from public.employees where name = 'Mesera Prueba') mesera,
       (select id from public.employees where name = 'Maid Equipo') maid, (select id from public.employees where name = 'Cocina Equipo') cocina,
       (select id from public.dishes where jsonb_array_length(coalesce(variants, '[]'::jsonb)) = 0 and available order by id limit 1) plato,
       (select t.id from public.pos_tables t where t.active and t.area = 'Feria'
          and not exists (select 1 from public.pos_orders o where o.table_id = t.id and o.status = 'abierta') order by t.position limit 1) feria,
       public.pos_yummy_siguiente() as y0,
       not exists (select 1 from public.pos_sessions where status = 'abierta') hay_que_abrir \gset

-- ---------------------------------------------------------------- 1) Yummy numerado
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
\if :hay_que_abrir
select public.pos_cash_open(:caja, '1111', 0, 0) \g /dev/null
\endif
select public.pos_open_delivery(:mesera, '2222', 'Cliente Que No Va', '04141234567', 'Calle 3', 5, 'yummy') as y1 \gset
select public.pos_open_delivery(:mesera, '2222', '', '', '', 0, 'yummy') as y2 \gset
select public.pos_order(:y1) as oy1, public.pos_state() -> 'orders' as ords \gset
reset role;
select prueba.ok((select label = :y0::text and phone = '' and address = '' and delivery_fee = 0 and channel = 'yummy' from public.pos_orders where id = :y1)
                 and (select label = (:y0 + 1)::text from public.pos_orders where id = :y2)
                 and public.pos_order_label(:y1) = 'Yummy ' || :y0 and public.pos_order_label(:y2) = 'Yummy ' || (:y0 + 1),
  'un Yummy no guarda datos del cliente y se numera solo: Yummy ' || :y0 || ' y Yummy ' || (:y0 + 1));
select prueba.ok(:'oy1'::jsonb ->> 'label' = 'Yummy ' || :y0
                 and (select x ->> 'label' from jsonb_array_elements(:'ords'::jsonb) x where (x ->> 'id')::bigint = :y2) = 'Yummy ' || (:y0 + 1),
  'la tablet ve «Yummy N» en el pedido y en la pantalla de mesas');
set role authenticated;
select prueba.falla(format('select public.pos_open_delivery(%s, %L, %L, %L, %L, 0, %L)', :mesera, '2222', '', '', '', 'propio'), 'nombre del cliente',
  'el delivery propio sí pide el nombre del cliente');
select public.pos_open_delivery(:mesera, '2222', 'Delivery Equipo', '04147654321', 'Calle 9', 2, 'propio') as dp \gset
select public.pos_set_delivery(:caja, '1111', :dp, 'Delivery Equipo', '04147654321', 'Calle 9', 0, 'yummy') \g /dev/null
reset role;
select prueba.ok((select label = (:y0 + 2)::text and phone = '' and address = '' and channel = 'yummy' from public.pos_orders where id = :dp),
  'un delivery que se pasa a Yummy toma el número que sigue y pierde los datos del cliente');
set role authenticated;
select prueba.falla(format('select public.pos_set_delivery(%s, %L, %s, null, %L, %L, 3, %L)', :caja, '1111', :dp, '', '', 'propio'), 'nombre del cliente',
  'un Yummy que se pasa a delivery propio pide el nombre');
select public.pos_set_delivery(:caja, '1111', :dp, 'Cliente Propio', '04140001111', 'Calle 1', 3, 'propio') \g /dev/null
reset role;
select prueba.ok((select label = 'Cliente Propio' and channel = 'propio' and delivery_fee = 3 from public.pos_orders where id = :dp)
                 and public.pos_order_label(:dp) = 'Delivery: Cliente Propio',
  'con el nombre, vuelve a delivery propio con sus datos');

-- ---------------------------------------------------------------- 2) Feria sin datos
set role authenticated;
select public.pos_open(:mesera, '2222', :feria, '') as of \gset
select prueba.falla(format('select public.pos_sin_datos(%s, %L, %s, %L)', :mesera, '2222', :of, 'no'), 'por qué no da sus datos',
  'el motivo de «sin datos» no puede quedar vacío');
select public.pos_sin_datos(:mesera, '2222', :of, 'No quiso dar sus datos') \g /dev/null
select public.pos_order(:of) as oof \gset
reset role;
select prueba.ok(:'oof'::jsonb ->> 'sin_datos' = 'No quiso dar sus datos'
                 and exists (select 1 from public.pos_log where order_id = :of and action = 'abrir_sin_datos'),
  'en la Feria, «sin datos» deja el motivo en el pedido (la tablet ya no lo pide al cobrar) y queda en el registro');
set role authenticated;
select public.pos_open(:mesera, '2222', null, 'Con cliente') as oc \gset
select public.pos_set_customer(:mesera, '2222', :oc, '', 'Cliente Equipo', '04145550000', '', false, null, 'nuevo') \g /dev/null
select prueba.falla(format('select public.pos_sin_datos(%s, %L, %s, %L)', :mesera, '2222', :oc, 'No quiso'), 'ya tiene cliente',
  'un pedido que ya tiene cliente no pasa a «sin datos»');
reset role;

-- ---------------------------------------------------------------- 3) Rol fijo
select prueba.ok(public.mis_juega(:mesera) and public.mis_grupo(:mesera) = 'meseras' and public.mis_grupo(:caja) = 'cajeras'
                 and not public.mis_juega(:cocina) and public.pos_rol_caja(:caja) and not public.pos_rol_caja(:mesera),
  'sin rol fijo, como antes: lo dice el cargo');
update public.employees set rol_juego = 'ninguno' where id = :mesera;
update public.employees set rol_juego = 'maid' where id = :cocina;
update public.employees set rol_juego = 'caja' where id = :maid;
select prueba.ok(not public.mis_juega(:mesera) and public.mis_juega(:cocina) and public.mis_grupo(:cocina) = 'meseras'
                 and public.mis_juega(:maid) and public.mis_grupo(:maid) = 'cajeras' and public.pos_rol_caja(:maid),
  'con rol fijo manda el rol: Sin misiones no juega, Maid juega con las maids y Caja con las cajeras, diga lo que diga el cargo');
select prueba.falla(format('update public.employees set rol_juego = %L where id = %s', 'jefa', :mesera), 'rol_juego',
  'el rol solo puede ser Maid, Caja o Sin misiones');
update public.employees set rol_juego = 'maid' where id = :mesera;
update public.employees set rol_juego = 'maid' where id = :maid;
update public.employees set rol_juego = null where id = :cocina;
set role authenticated;
select public.pos_pin_login('7171', false) as lmaid, public.pos_pin_login('1111', false) as lcaja \gset
reset role;
select prueba.ok(not (:'lmaid'::jsonb ->> 'es_caja')::boolean and (:'lcaja'::jsonb ->> 'es_caja')::boolean,
  'al entrar, la tablet sabe quién es de Caja (para avisarlo al pasar una mesa)');

-- ---------------------------------------------------------------- 4) Mesas pasadas por Caja
set role authenticated;
select public.pos_open(:caja, '1111', null, 'Pasada por caja') as op \gset
select public.pos_add(:caja, '1111', :op, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 2))), public.pos_send(:caja, '1111', :op) \g /dev/null
select public.pos_pasar_mesa(:caja, '1111', :op, :maid) \g /dev/null
select public.pos_open(:mesera, '2222', null, 'Pasada entre maids') as om \gset
select public.pos_add(:mesera, '2222', :om, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))), public.pos_send(:mesera, '2222', :om) \g /dev/null
select public.pos_pasar_mesa(:mesera, '2222', :om, :maid) \g /dev/null
select public.pos_order(:op) as oop \gset
reset role;
select prueba.ok((select sin_juego and opened_by = :maid from public.pos_orders where id = :op)
                 and (select not sin_juego and opened_by = :maid from public.pos_orders where id = :om)
                 and (:'oop'::jsonb ->> 'sin_juego')::boolean
                 and exists (select 1 from public.pos_log where order_id = :op and action = 'pasar_mesa' and (detail ->> 'sin_juego')::boolean),
  'la mesa que pasa alguien de Caja queda marcada; la que una maid le pasa a otra, no');
select total as tp from public.pos_totals(:op) \gset
select total as tm from public.pos_totals(:om) \gset
select public.pos_rate() as rt \gset
set role authenticated;
select public.pos_pay(:caja, '1111', :op, jsonb_build_array(jsonb_build_object('method', 'punto_juridico', 'amount', round(:tp * :rt, 2), 'device', 'Caja')),
                      p_sin_datos => 'prueba equipo') \g /dev/null
select public.pos_pay(:caja, '1111', :om, jsonb_build_array(jsonb_build_object('method', 'punto_natural', 'amount', round(:tm * :rt, 2), 'device', 'Caja')),
                      p_sin_datos => 'prueba equipo') \g /dev/null
reset role;
select public.pos_dia_turno(now()) as hoy \gset
select prueba.ok((select status = 'cobrada' from public.pos_orders where id = :op)
                 and exists (select 1 from public.mis_items_rango(:maid, :'hoy'::date, :'hoy'::date) r where r.order_id = :op)
                 and not exists (select 1 from public.mis_items(:maid, :'hoy'::date) r where r.order_id = :op)
                 and exists (select 1 from public.mis_items(:maid, :'hoy'::date) r where r.order_id = :om),
  'la mesa pasada por Caja cuenta en las ventas de la maid, pero no en sus misiones; la pasada entre maids cuenta en las dos');
select prueba.ok(public.drp_monto_orden(:op) is null and public.drp_monto_orden(:om) is not null
                 and not exists (select 1 from public.drp_tiradas where order_id = :op),
  'la mesa pasada por Caja no da botín');

-- ---------------------------------------------------------------- 5) Punto jurídico y punto natural
select prueba.ok((select currency = 'BS' and method = 'punto_juridico' from public.pos_payments where order_id = :op and amount > 0 limit 1)
                 and (select currency = 'BS' from public.pos_payments where order_id = :om and method = 'punto_natural' and amount > 0 limit 1),
  'el punto jurídico y el natural se cobran en bolívares');
set role authenticated;
select public.pos_cash_summary() -> 'methods' as met \gset
reset role;
select prueba.ok(:'met'::jsonb ? 'punto_juridico' and :'met'::jsonb ? 'punto_natural',
  'el resumen de la caja trae cada punto por separado (para anotar el lote de cada uno)');
select public.pos_sync_day(:'hoy'::date, false) \g /dev/null
select prueba.ok((select by_method ? 'juridico' and by_method ? 'natural' from public.daily_sales where sale_date = :'hoy'::date),
  'el resumen del día en Gestión separa el punto jurídico del natural');
set role authenticated;
select prueba.falla(format('select public.pos_pay(%s, %L, %s, %L)', :caja, '1111', :oc,
  jsonb_build_array(jsonb_build_object('method', 'punto_raro', 'amount', 10, 'device', 'Caja'))), 'no válido',
  'un método de pago que no existe no se acepta');
reset role;

rollback;
\echo TODAS LAS PRUEBAS DE CAJA Y EQUIPO PASARON
