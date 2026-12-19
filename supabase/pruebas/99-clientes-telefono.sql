-- Edgar (19/12): «el número del cliente debe salir en la comanda (solo la de caja). También alojemos ese número en una sección
-- de la tablet… así yo puedo llamar fácilmente desde el teléfono al solo presionar el número, ya sea normal o WhatsApp».
-- Para llevar, delivery y Feria. Todo en una transacción que se deshace al final. Los nombres y teléfonos son inventados.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
select (select id from public.employees where name = 'Cajera Prueba') caja, (select id from public.employees where name = 'Mesera Prueba') mesera,
       (select id from public.dishes where jsonb_array_length(coalesce(variants, '[]'::jsonb)) = 0 and available order by id limit 1) plato,
       not exists (select 1 from public.pos_sessions where status = 'abierta') hay_que_abrir \gset
-- (una mesa libre de la Feria y otra de otra zona)
update public.pos_orders o set status = 'anulada' from public.pos_tables t
 where t.id = o.table_id and o.status = 'abierta' and t.id in (
   (select id from public.pos_tables where active and area = 'Feria' order by position limit 1)
   union all (select id from public.pos_tables where active and area <> 'Feria' order by position limit 1));
update public.pos_orders set feria_num = null where status = 'abierta';
select (select id from public.pos_tables where active and area = 'Feria' order by position limit 1) feria,
       (select id from public.pos_tables where active and area <> 'Feria' order by position limit 1) otra \gset

-- ---------------------------------------------------------------- 1) El teléfono, como se marca y como se lee
select prueba.ok(public.pos_tel_norm('0424-000.00.00') = '04240000000' and public.pos_tel_norm('+58 424 000 0000') = '04240000000'
                 and public.pos_tel_norm('4240000000') = '04240000000' and public.pos_tel_norm('0058 4240000000') = '04240000000'
                 and public.pos_tel_norm('') is null and public.pos_tel_norm(null) is null and public.pos_tel_norm('123') is null,
  'el teléfono queda como se marca aquí (0424…), venga con +58, con guiones, sin el 0 o con 00 58; con menos de 7 números no es teléfono');
select prueba.ok(public.pos_tel_txt('04240000000') = '0424 000 0000' and public.pos_tel_txt('+1 305 555 0100') = '+13055550100'
                 and public.pos_tel_txt('') is null,
  'para leerlo: «0424 000 0000»; uno de afuera, con su +');
select prueba.ok(public.pos_tel_wa('0424 000 0000') = '584240000000' and public.pos_tel_wa('+58 412-1110000') = '584121110000'
                 and public.pos_tel_wa('+1 305 555 0100') = '13055550100' and public.pos_tel_wa('') is null,
  'para llamar o escribir por WhatsApp: con el código del país (58…)');

set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
\if :hay_que_abrir
select public.pos_cash_open(:caja, '1111', 0, 0) \g /dev/null
\endif

-- ---------------------------------------------------------------- 2) Para llevar: el teléfono se anota al abrir
select public.pos_open(:mesera, '2222', null, 'Dani Prueba') as l1 \gset
select public.pos_set_phone(:mesera, '2222', :l1, '0424 000 0000') as t1 \gset
select public.pos_order(:l1) ->> 'phone' as p1 \gset
reset role;
select prueba.ok(:'t1' = '0424 000 0000' and :'p1' = '04240000000', 'para llevar: el teléfono queda en el pedido (la tablet lo ve al cobrar) y vuelve listo para leer');
select prueba.ok(exists (select 1 from public.pos_log where order_id = :l1 and action = 'telefono' and (detail ->> 'tiene')::boolean)
                 and not exists (select 1 from public.pos_log where order_id = :l1 and detail::text like '%4240000000%'),
  'el registro dice que se anotó un teléfono, pero no guarda el número');
set role authenticated;
select prueba.falla(format('select public.pos_set_phone(%s, %L, %s, %L)', :mesera, '2222', :l1, '0424 12'), 'incompleto',
  'un teléfono incompleto no se guarda (dice cuántos números van)');
select public.pos_open(:mesera, '2222', :otra, '') as m1 \gset
select prueba.falla(format('select public.pos_set_phone(%s, %L, %s, %L)', :mesera, '2222', :m1, '04240000000'), 'para llevar',
  'en una mesa no se anota así (la Feria tiene su ventana del cliente y el delivery la suya)');
select prueba.falla(format('select public.pos_set_phone(%s, %L, %s, %L)', :mesera, '9999', :l1, '04240000000'), 'PIN',
  'con un PIN equivocado no se anota');

-- ---------------------------------------------------------------- 3) La copia de caja lleva el cliente y su teléfono; la de cocina no
select public.pos_add(:mesera, '2222', :l1, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :l1) \g /dev/null
reset role;
select body as c1 from public.pos_print_jobs where printer = 'cocina' order by id desc limit 1 \gset
select body as k1 from public.pos_print_jobs where printer = 'caja' order by id desc limit 1 \gset
select prueba.ok(:'k1' ~ E'\nHora: [0-9]{2}:[0-9]{2} +Maid: [^\n]*\nCliente: Dani Prueba +Tel\\. 0424 000 0000\n=\n',
  'la copia de caja lleva, debajo de la hora, «Cliente: Dani Prueba … Tel. 0424 000 0000»');
select prueba.ok(length(split_part(split_part(:'k1', E'Cliente: ', 2), E'\n', 1)) + length('Cliente: ') <= 48, 'esa línea cabe en el ancho del papel (48)');
select prueba.ok(:'c1' not like '%0424%' and :'c1' not like '%Cliente%', 'la comanda de cocina no lleva el teléfono (Edgar: «solo la de caja»)');

-- Sin teléfono: la copia queda como antes
set role authenticated;
select public.pos_open(:mesera, '2222', null, 'Sin Tel') as l2 \gset
select public.pos_add(:mesera, '2222', :l2, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :l2) \g /dev/null
reset role;
select body as k2 from public.pos_print_jobs where printer = 'caja' order by id desc limit 1 \gset
select prueba.ok(:'k2' ~ E'\nHora: [0-9]{2}:[0-9]{2} +Maid: [^\n]*\n=\n' and :'k2' not like '%Cliente%' and :'k2' not like '%Tel.%',
  'un para llevar sin teléfono sale como antes (sin línea del cliente)');

-- Quitar el teléfono (vacío) y volver a ponerlo
set role authenticated;
select public.pos_set_phone(:mesera, '2222', :l2, '+58 412 111 0000') as t2 \gset
select public.pos_set_phone(:mesera, '2222', :l1, '') as t3 \gset
select public.pos_order(:l1) ->> 'phone' as p3 \gset
reset role;
select prueba.ok(:'t2' = '0412 111 0000' and :'t3' = '' and :'p3' = '', 'se le puede poner el teléfono después de enviar y también quitarlo (vacío)');

-- Un nombre con saltos de línea no se vuelve una orden de impresión
set role authenticated;
select public.pos_open(:mesera, '2222', null, E'Ana\n@qr x') as l3 \gset
select public.pos_set_phone(:mesera, '2222', :l3, '04141234567') \g /dev/null
select public.pos_add(:mesera, '2222', :l3, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :l3) \g /dev/null
reset role;
select body as k3 from public.pos_print_jobs where printer = 'caja' order by id desc limit 1 \gset
select prueba.ok(:'k3' ~ E'\nCliente: Ana @qr x +Tel\\. 0414 123 4567\n' and :'k3' !~ E'\n@qr', 'un nombre con saltos de línea sale en una sola línea (la laptop no lo lee como orden)');

-- ---------------------------------------------------------------- 4) Feria: el cliente que se anotó al abrir
set role authenticated;
select public.pos_open(:mesera, '2222', :feria, '') as f1 \gset
select public.pos_set_customer(:mesera, '2222', :f1, '', 'Rosa Feria', '0416-555-0001') \g /dev/null
select public.pos_add(:mesera, '2222', :f1, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :f1) \g /dev/null
reset role;
select body as cf from public.pos_print_jobs where printer = 'cocina' order by id desc limit 1 \gset
select body as kf from public.pos_print_jobs where printer = 'caja' order by id desc limit 1 \gset
select prueba.ok(:'kf' ~ E'\nCliente: Rosa Feria +Tel\\. 0416 555 0001\n=\n' and :'cf' not like '%0416%',
  'Feria: la copia de caja lleva el nombre y el teléfono que se anotaron al abrir; la de cocina no');

-- ---------------------------------------------------------------- 5) Delivery propio: el de su ventana; una mesa normal, nada
set role authenticated;
select public.pos_open_delivery(:mesera, '2222', 'Luis Delivery', '0412 222 0002', 'Calle 1', 2, 'propio') as d1 \gset
select public.pos_add(:mesera, '2222', :d1, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :d1) \g /dev/null
reset role;
select body as kd from public.pos_print_jobs where printer = 'caja' order by id desc limit 1 \gset
select prueba.ok(:'kd' ~ E'\nCliente: Luis Delivery +Tel\\. 0412 222 0002\n=\n', 'delivery propio: también sale el cliente con su teléfono');
set role authenticated;
select public.pos_set_customer(:mesera, '2222', :m1, '', 'Pedro Mesa', '04245550003') \g /dev/null
select public.pos_add(:mesera, '2222', :m1, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :m1) \g /dev/null
reset role;
select body as km from public.pos_print_jobs where printer = 'caja' order by id desc limit 1 \gset
select prueba.ok(:'km' not like '%Cliente%' and :'km' not like '%0424%', 'una mesa que no es de la Feria no lleva la línea, aunque tenga cliente');

-- ---------------------------------------------------------------- 6) «Clientes» en la tablet: solo quien cobra
set role authenticated;
select prueba.falla(format('select public.pos_clientes_hoy(%s, %L)', :mesera, '2222'), 'permiso para cobrar',
  'quien no cobra no ve la lista (los teléfonos van completos)');
select public.pos_clientes_hoy(:caja, '1111') as lista \gset
reset role;
update public.pos_orders set status = 'cobrada' where id = :l2;
set role authenticated;
select public.pos_clientes_hoy(:caja, '1111') as lista2 \gset
reset role;
select prueba.ok((select count(*) from jsonb_array_elements(:'lista'::jsonb) x where (x ->> 'id')::bigint in (:l1, :l2, :l3, :f1, :d1)) = 5
                 and not exists (select 1 from jsonb_array_elements(:'lista'::jsonb) x where (x ->> 'id')::bigint = :m1),
  'la lista trae los para llevar, la Feria y el delivery de hoy, y no las mesas normales');
select prueba.ok(exists (select 1 from jsonb_array_elements(:'lista'::jsonb) x where (x ->> 'id')::bigint = :f1
                   and x ->> 'name' = 'Rosa Feria' and x ->> 'tel' = '0416 555 0001' and x ->> 'wa' = '584165550001'
                   and (x ->> 'n')::int > 0 and x ->> 'maid' = public.pos_emp_name(:mesera) and (x ->> 'abierta')::boolean and x ->> 'at' is not null),
  'cada cliente con su nombre, teléfono para leer, número para WhatsApp, número de orden, maid y hora en que pidió');
select prueba.ok(exists (select 1 from jsonb_array_elements(:'lista'::jsonb) x where (x ->> 'id')::bigint = :l1 and x ->> 'tel' is null and x ->> 'name' = 'Dani Prueba'),
  'sin teléfono, sale igual (con su nombre) para poder anotárselo');
select prueba.ok((select max(ord) from jsonb_array_elements(:'lista2'::jsonb) with ordinality t(x, ord) where (x ->> 'abierta')::boolean)
                 < (select min(ord) from jsonb_array_elements(:'lista2'::jsonb) with ordinality t(x, ord) where not (x ->> 'abierta')::boolean)
                 and exists (select 1 from jsonb_array_elements(:'lista2'::jsonb) x where (x ->> 'id')::bigint = :l2 and not (x ->> 'abierta')::boolean),
  'los abiertos van primero; los ya cobrados siguen en la lista');
update public.pos_orders set status = 'anulada' where id = :l3;
set role authenticated;
select public.pos_clientes_hoy(:caja, '1111') as lista3 \gset
reset role;
select prueba.ok(not exists (select 1 from jsonb_array_elements(:'lista3'::jsonb) x where (x ->> 'id')::bigint = :l3), 'los anulados no salen');

-- ---------------------------------------------------------------- 7) Permisos
select prueba.ok(has_function_privilege('authenticated', 'public.pos_set_phone(bigint, text, bigint, text)', 'execute')
                 and has_function_privilege('authenticated', 'public.pos_clientes_hoy(bigint, text)', 'execute')
                 and not has_function_privilege('anon', 'public.pos_set_phone(bigint, text, bigint, text)', 'execute')
                 and not has_function_privilege('anon', 'public.pos_clientes_hoy(bigint, text)', 'execute'),
  'la tablet (con su sesión y un PIN) las usa; sin sesión, no');
select prueba.ok(not has_function_privilege('anon', 'public.pos_cliente_linea(bigint)', 'execute')
                 and not has_function_privilege('authenticated', 'public.pos_cliente_linea(bigint)', 'execute'),
  'la línea del cliente (que lee el teléfono de cualquier pedido) solo la usa el envío a cocina');
rollback;
\echo TODAS LAS PRUEBAS DEL TELÉFONO DEL CLIENTE (COMANDA DE CAJA Y «CLIENTES») PASARON
