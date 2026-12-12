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
-- ---------------------------------------------------------------- S3: anotar y enviar a cocina en un solo paso
select t.id as mesa3 from public.pos_tables t where t.active and not exists (select 1 from public.pos_orders o where o.table_id = t.id and o.status = 'abierta')
  order by t.id limit 1 \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', :mesa3, '') as o3 \gset
-- Uno guardado «sin enviar» de antes y lo recién anotado (un ramen con su huevo) salen juntos en una comanda
select public.pos_add(:mesera, '2222', :o3, jsonb_build_array(jsonb_build_object('dish_id', :gy, 'qty', 1))) \g /dev/null
reset role;
select coalesce(max(id), 0) as jobs0 from public.pos_print_jobs \gset
set role authenticated;
select public.pos_enviar(:mesera, '2222', :o3, jsonb_build_array(jsonb_build_object('dish_id', :teuchi, 'variant', 'Peq', 'qty', 1, 'envio', 'srAud3Envio01'),
  jsonb_build_object('dish_id', :huevo, 'qty', 1, 'extra_de', 0, 'envio', 'srAud3Envio01'))) as r3 \gset
reset role;
select prueba.ok((:'r3'::jsonb ->> 'n')::int = 3 and (:'r3'::jsonb ->> 'platos')::int = 2 and (:'r3'::jsonb ->> 'extras')::int = 1
  and not exists (select 1 from public.pos_items where order_id = :o3 and status = 'pendiente')
  and (select count(*) from public.pos_print_jobs where printer = 'cocina' and id > :jobs0) = 1,
  'S3: lo anotado y lo guardado «sin enviar» se anotan y salen a cocina en un solo paso (2 platos + 1 extra, una comanda)');
-- Se perdió la respuesta y la tablet lo vuelve a mandar con el mismo número: no se anota ni se imprime otra vez
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_enviar(:mesera, '2222', :o3, jsonb_build_array(jsonb_build_object('dish_id', :teuchi, 'variant', 'Peq', 'qty', 1, 'envio', 'srAud3Envio01'),
  jsonb_build_object('dish_id', :huevo, 'qty', 1, 'extra_de', 0, 'envio', 'srAud3Envio01'))) as r3b \gset
reset role;
select prueba.ok((:'r3b'::jsonb ->> 'ya')::boolean and (:'r3b'::jsonb ->> 'platos')::int = 1 and (:'r3b'::jsonb ->> 'extras')::int = 1
  and (select count(*) from public.pos_items where order_id = :o3) = 3 and (select count(*) from public.pos_print_jobs where printer = 'cocina' and id > :jobs0) = 1,
  'S3: si se reintenta el mismo envío (se perdió la respuesta), no se repite: dice que ya estaba en cocina');
-- Si algo falla (un plato agotado), no queda nada a medias: ni anotado ni enviado
update public.dishes set available = false where id = :kakashi;
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.falla(format('select public.pos_enviar(%s, %L, %s, %L)', :mesera, '2222', :o3, jsonb_build_array(jsonb_build_object('dish_id', :gy, 'qty', 1),
  jsonb_build_object('dish_id', :kakashi, 'variant', 'Peq', 'qty', 1))), 'agotado', 'S3: con un plato agotado no sale nada');
reset role;
update public.dishes set available = true where id = :kakashi;
select prueba.ok((select count(*) from public.pos_items where order_id = :o3) = 3, 'S3: … y no queda nada anotado a medias');
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false);
select prueba.falla(format('select public.pos_enviar(%s, %L, %s, %L)', :mesera, '2222', :o3, '[]'), 'permission denied', 'S3: el público no puede llamarla');
reset role;
-- ---------------------------------------------------------------- S3: sin internet, lo guardado «sin enviar» sale por la laptop
select t.id as mesa3b from public.pos_tables t where t.active and not exists (select 1 from public.pos_orders o where o.table_id = t.id and o.status = 'abierta')
  order by t.id limit 1 \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', :mesa3b, '') as o3b \gset
-- Lo guardado «sin enviar» en la mesa (al salir, o porque el internet se cayó justo al enviar): un ramen con su huevo y gyozas
select public.pos_add(:mesera, '2222', :o3b, jsonb_build_array(jsonb_build_object('dish_id', :teuchi, 'variant', 'Gr', 'qty', 1),
  jsonb_build_object('dish_id', :huevo, 'qty', 1, 'extra_de', 0), jsonb_build_object('dish_id', :gy, 'qty', 2))) \g /dev/null
select public.pos_precuenta(:mesera, '2222', :o3b) \g /dev/null
reset role;
update public.pos_orders set precuenta_at = now() - interval '30 minutes' where id = :o3b;
select (select id from public.pos_items where order_id = :o3b and dish_id = :teuchi) t3b, (select id from public.pos_items where order_id = :o3b and dish_id = :huevo) h3b,
       (select id from public.pos_items where order_id = :o3b and dish_id = :gy) g3b, (select subtotal from public.pos_totals(:o3b)) sub3b \gset
-- Sin internet, la tablet los mostró y los mandó por la laptop (con el id de cada uno), más un plato nuevo
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_sync(jsonb_build_object('uuid', 'srAud3bEnv1', 'at', now() - interval '12 minutes', 'device', 'Tablet', 'emp', :mesera, 'pin', '2222',
  'order', jsonb_build_object('id', :o3b, 'kind', 'mesa', 'table_id', :mesa3b, 'label', 'Mesa'),
  'items', jsonb_build_array(jsonb_build_object('item_id', :t3b, 'dish_id', :teuchi, 'name', 'Teuchi', 'variant', 'Gr', 'qty', 1),
    jsonb_build_object('item_id', :h3b, 'dish_id', :huevo, 'name', 'Extra huevo aud', 'qty', 1, 'extra_de', 0),
    jsonb_build_object('item_id', :g3b, 'dish_id', :gy, 'name', 'Gyozas', 'qty', 2),
    jsonb_build_object('dish_id', :kakashi, 'name', 'Kakashi', 'variant', 'Peq', 'qty', 1)))) as r3b \gset
reset role;
select prueba.ok((select count(*) from public.pos_items where order_id = :o3b) = 4
  and (select bool_and(status = 'enviado' and sent_at < now() - interval '11 minutes' and ready_at = sent_at and served_at = sent_at) from public.pos_items where order_id = :o3b)
  and (select subtotal from public.pos_totals(:o3b)) = :sub3b + (select qty * unit_price from public.pos_items where order_id = :o3b and dish_id = :kakashi),
  'S3: lo que estaba «sin enviar» y salió por la laptop queda enviado (no se anota dos veces ni se cobra dos veces); el plato nuevo se suma');
select prueba.ok((select precuenta_at is null and precuenta_vieja is not null from public.pos_orders where id = :o3b),
  'S8: y si ya habían pedido la precuenta, queda vieja (pidieron más)');
-- Si mientras tanto alguien ya lo había enviado con internet, no se repite
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_sync(jsonb_build_object('uuid', 'srAud3bEnv2', 'at', now() - interval '6 minutes', 'device', 'Tablet', 'emp', :mesera, 'pin', '2222',
  'order', jsonb_build_object('id', :o3b, 'kind', 'mesa', 'table_id', :mesa3b, 'label', 'Mesa'),
  'items', jsonb_build_array(jsonb_build_object('item_id', :g3b, 'dish_id', :gy, 'name', 'Gyozas', 'qty', 2)))) as r3c \gset
reset role;
select prueba.ok((select count(*) from public.pos_items where order_id = :o3b) = 4 and :'r3c'::jsonb ->> 'nota' like '%ya había salido%',
  'S3: un plato que ya había salido con internet no se repite al subir (queda la nota)');
-- ---------------------------------------------------------------- S3: el envío llegó con internet y también salió por la laptop
-- Se cortó todo justo al enviar: el servidor lo tenía (con su comanda en la cola, la laptop tampoco tenía internet) y la tablet
-- lo volvió a mandar por la laptop con el mismo número. Al subirlo, la comanda de la cola ya no se imprime (salía repetida).
select t.id as mesa3c from public.pos_tables t where t.active and not exists (select 1 from public.pos_orders o where o.table_id = t.id and o.status = 'abierta')
  order by t.id limit 1 \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', :mesa3c, '') as o3c \gset
select public.pos_enviar(:mesera, '2222', :o3c, jsonb_build_array(jsonb_build_object('dish_id', :gy, 'qty', 2, 'envio', 'srAud3cEnv1'))) \g /dev/null
reset role;
select (select id from public.pos_items where order_id = :o3c) i3c \gset
select prueba.ok((select count(*) from public.pos_print_jobs where :i3c = any(items) and status = 'pendiente') = 2,
  'S3: (el envío llegó al servidor: su comanda de cocina y su copia de caja esperan en la cola)');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_sync(jsonb_build_object('uuid', 'srAud3cEnv1', 'at', now() - interval '3 minutes', 'device', 'Tablet', 'emp', :mesera, 'pin', '2222',
  'order', jsonb_build_object('id', :o3c, 'kind', 'mesa', 'table_id', :mesa3c, 'label', 'Mesa'),
  'items', jsonb_build_array(jsonb_build_object('dish_id', :gy, 'name', 'Gyozas', 'qty', 2)))) \g /dev/null
reset role;
select prueba.ok((select count(*) from public.pos_items where order_id = :o3c) = 1
  and (select bool_and(status = 'impreso' and error like '%ya había salido por la laptop%') from public.pos_print_jobs where :i3c = any(items))
  and (select ready_at is not null and served_at is not null from public.pos_items where id = :i3c),
  'S3: si un envío que llegó con internet también salió por la laptop, al subirlo su comanda de la cola ya no se imprime (no sale repetida en cocina)');
-- Lo guardado «sin enviar» que se envió con internet (se perdió la respuesta) y la tablet mandó por la laptop con su id
select t.id as mesa3d from public.pos_tables t where t.active and not exists (select 1 from public.pos_orders o where o.table_id = t.id and o.status = 'abierta')
  order by t.id limit 1 \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', :mesa3d, '') as o3d \gset
select public.pos_add(:mesera, '2222', :o3d, jsonb_build_array(jsonb_build_object('dish_id', :teuchi, 'variant', 'Gr', 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :o3d) \g /dev/null
reset role;
select (select id from public.pos_items where order_id = :o3d) i3d \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_sync(jsonb_build_object('uuid', 'srAud3dEnv1', 'at', now() - interval '2 minutes', 'device', 'Tablet', 'emp', :mesera, 'pin', '2222',
  'order', jsonb_build_object('id', :o3d, 'kind', 'mesa', 'table_id', :mesa3d, 'label', 'Mesa'),
  'items', jsonb_build_array(jsonb_build_object('item_id', :i3d, 'dish_id', :teuchi, 'name', 'Teuchi', 'variant', 'Gr', 'qty', 1)))) \g /dev/null
reset role;
select prueba.ok((select count(*) from public.pos_items where order_id = :o3d) = 1
  and (select bool_and(status = 'impreso' and error like '%ya había salido por la laptop%') from public.pos_print_jobs where :i3d = any(items)),
  'S3: igual con lo guardado «sin enviar» que salió con internet y también por la laptop');
-- Si la comanda de la cola ya se había impreso (la laptop sí tenía internet), no se toca nada: cocina trabaja con esa
select t.id as mesa3e from public.pos_tables t where t.active and not exists (select 1 from public.pos_orders o where o.table_id = t.id and o.status = 'abierta')
  order by t.id limit 1 \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', :mesa3e, '') as o3e \gset
select public.pos_enviar(:mesera, '2222', :o3e, jsonb_build_array(jsonb_build_object('dish_id', :kakashi, 'variant', 'Peq', 'qty', 1, 'envio', 'srAud3eEnv1'))) \g /dev/null
reset role;
select (select id from public.pos_items where order_id = :o3e) i3e \gset
update public.pos_print_jobs set status = 'impreso', printed_at = now() where :i3e = any(items);
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_sync(jsonb_build_object('uuid', 'srAud3eEnv1', 'at', now() - interval '1 minutes', 'device', 'Tablet', 'emp', :mesera, 'pin', '2222',
  'order', jsonb_build_object('id', :o3e, 'kind', 'mesa', 'table_id', :mesa3e, 'label', 'Mesa'),
  'items', jsonb_build_array(jsonb_build_object('dish_id', :kakashi, 'name', 'Kakashi', 'variant', 'Peq', 'qty', 1)))) \g /dev/null
reset role;
select prueba.ok((select ready_at is null from public.pos_items where id = :i3e)
  and (select bool_and(error = '') from public.pos_print_jobs where :i3e = any(items)),
  'S3: si esa comanda ya se había impreso, no se toca (el plato sigue pendiente en cocina)');
-- ---------------------------------------------------------------- S4: cocina: lo que se agrega después sale en su propia tarjeta
select t.id as mesa4 from public.pos_tables t where t.active and not exists (select 1 from public.pos_orders o where o.table_id = t.id and o.status = 'abierta')
  order by t.id limit 1 \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', :mesa4, '') as o4 \gset
-- 12:00: un ramen con su huevo
select public.pos_add(:mesera, '2222', :o4, jsonb_build_array(jsonb_build_object('dish_id', :teuchi, 'variant', 'Gr', 'qty', 1),
  jsonb_build_object('dish_id', :huevo, 'qty', 1, 'extra_de', 0))) \g /dev/null
select public.pos_send(:mesera, '2222', :o4) \g /dev/null
reset role;
update public.pos_items set sent_at = now() - interval '15 minutes' where order_id = :o4;   -- salió hace 15 minutos
-- Otra mesa pide 5 minutos después
select t.id as mesa4b from public.pos_tables t where t.active and not exists (select 1 from public.pos_orders o where o.table_id = t.id and o.status = 'abierta')
  order by t.id limit 1 \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', :mesa4b, '') as o4b \gset
select public.pos_add(:mesera, '2222', :o4b, jsonb_build_array(jsonb_build_object('dish_id', :kakashi, 'variant', 'Peq', 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :o4b) \g /dev/null
reset role;
update public.pos_items set sent_at = now() - interval '10 minutes' where order_id = :o4b;
select id as teu4 from public.pos_items where order_id = :o4 and dish_id = :teuchi \gset
-- 12:15: la primera mesa agrega gyozas y un huevo más para el ramen, mientras el ramen sigue en cocina
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_add(:mesera, '2222', :o4, jsonb_build_array(jsonb_build_object('dish_id', :gy, 'qty', 2),
  jsonb_build_object('dish_id', :huevo, 'qty', 1, 'extra_de_item', :teu4))) \g /dev/null
select public.pos_send(:mesera, '2222', :o4) \g /dev/null
select public.pos_kitchen(null) -> 'orders' as k4 \gset
reset role;
select prueba.ok((select count(*) from jsonb_array_elements(:'k4'::jsonb) c where (c ->> 'id')::bigint = :o4) = 2,
  'S4: lo agregado después sale en cocina en su propia tarjeta (antes se mezclaba al final de la comanda vieja)');
select prueba.ok((select bool_and(case when (c ->> 'added')::boolean then (c ->> 'sent')::timestamptz > now() - interval '1 minute'
                                       and jsonb_array_length(c -> 'items') = 2 and c -> 'items' -> 1 ->> 'para' = '1 Teuchi Gr'
                                  else (c ->> 'sent')::timestamptz < now() - interval '14 minutes' and jsonb_array_length(c -> 'items') = 2 end)
                    and count(*) filter (where (c ->> 'added')::boolean) = 1
                  from jsonb_array_elements(:'k4'::jsonb) c where (c ->> 'id')::bigint = :o4),
  'S4: la tarjeta nueva dice «+ AGREGADO», tiene su propia hora (no la de hace 15 minutos) y el huevo dice para cuál ramen es');
select prueba.ok((select array_agg((c ->> 'id')::bigint || ':' || coalesce(c ->> 'added', 'false') order by k) from jsonb_array_elements(:'k4'::jsonb) with ordinality x(c, k)
                  where (c ->> 'id')::bigint in (:o4, :o4b)) = array[:o4 || ':false', :o4b || ':false', :o4 || ':true'],
  'S4: la fila va por la hora de cada envío: lo agregado queda detrás de la mesa que pidió antes');
-- Marcar el ramen listo se lleva el huevo que salió con él, no el huevo agregado (está en otra tarjeta)
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_kitchen_ready(array[:teu4]::bigint[]) as n4 \gset
reset role;
select prueba.ok(:n4 = 2 and (select count(*) from public.pos_items where order_id = :o4 and dish_id = :huevo and ready_at is null) = 1,
  'S4: el ramen listo se lleva el huevo de su tarjeta; el huevo agregado se marca en la suya');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.ok(exists (select 1 from jsonb_array_elements(public.pos_kitchen(null) -> 'orders') c where (c ->> 'id')::bigint = :o4 and (c ->> 'added')::boolean
                         and (select count(*) from jsonb_array_elements(c -> 'items') i where i ->> 'name' = 'Extra huevo aud') = 1),
  'S4: … y el huevo agregado sigue en su tarjeta');
reset role;
-- ---------------------------------------------------------------- S5: si la laptop estuvo apagada, las comandas atrasadas
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', null, 'Nami S5') as o5 \gset
select public.pos_add(:mesera, '2222', :o5, jsonb_build_array(jsonb_build_object('dish_id', :teuchi, 'variant', 'Gr', 'qty', 1),
  jsonb_build_object('dish_id', :huevo, 'qty', 1, 'extra_de', 0), jsonb_build_object('dish_id', :gy, 'qty', 2))) \g /dev/null
select public.pos_send(:mesera, '2222', :o5) \g /dev/null
select public.pos_open(:mesera, '2222', null, 'Mei S5') as o5b \gset
select public.pos_add(:mesera, '2222', :o5b, jsonb_build_array(jsonb_build_object('dish_id', :gy, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :o5b) \g /dev/null
select public.pos_open(:mesera, '2222', null, 'Luz S5') as o5c \gset
select public.pos_add(:mesera, '2222', :o5c, jsonb_build_array(jsonb_build_object('dish_id', :gy, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :o5c) \g /dev/null
reset role;
-- La laptop estuvo apagada: lo de antes quedó en la cola (lo demás ya había salido)
update public.pos_print_jobs set status = 'impreso' where status <> 'impreso';
update public.pos_print_jobs set status = 'pendiente', created_at = now() - interval '18 minutes'
 where items && (select array_agg(id) from public.pos_items where order_id in (:o5, :o5b));
update public.pos_print_jobs set status = 'pendiente' where items && (select array_agg(id) from public.pos_items where order_id = :o5c);
-- En cocina ya marcaron listo lo de Mei y el ramen de Nami (con su huevo); las gyozas de Nami no
select id as teu5 from public.pos_items where order_id = :o5 and dish_id = :teuchi \gset
update public.pos_items set ready_at = now() - interval '5 minutes' where order_id = :o5b or id = :teu5 or extra_de = :teu5;
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') as cola5 from public.pos_print_next(10) x \gset
reset role;
select prueba.ok(not exists (select 1 from jsonb_array_elements(:'cola5'::jsonb) j where j ->> 'body' like '%Para llevar: Mei S5%')
  and (select bool_and(status = 'impreso' and error like 'No se imprimió%') from public.pos_print_jobs where body like '%Para llevar: Mei S5%'),
  'S5: la comanda que cocina ya marcó lista no se vuelve a imprimir al volver la laptop (queda anotado por qué)');
select prueba.ok((select bool_and(j ->> 'body' like E'^ATRASADA: enviada hace 18 min\n%' and j ->> 'body' like E'%\nYA LISTO: 1 Teuchi Gr\n%')
                    and count(*) = 2 from jsonb_array_elements(:'cola5'::jsonb) j where j ->> 'body' like '%Para llevar: Nami S5%'),
  'S5: la atrasada sale con «ATRASADA: enviada hace 18 min» en grande y dice lo que ya está listo (la de cocina y la copia de caja)');
select prueba.ok((select bool_and(j ->> 'body' not like '%ATRASADA%') and count(*) = 2 from jsonb_array_elements(:'cola5'::jsonb) j where j ->> 'body' like '%Para llevar: Luz S5%'),
  'S5: la comanda recién enviada sale como siempre');
select prueba.ok((select body from public.pos_print_jobs where body like '%Para llevar: Nami S5%' and printer = 'cocina') not like '%ATRASADA%',
  'S5: el aviso se arma al imprimir: la comanda guardada no cambia');
-- ---------------------------------------------------------------- S6: sin internet, cada extra sigue colgado de su plato
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
-- Comanda 1 hecha sin internet (pedido nuevo): un ramen con huevo y pollo, y unas gyozas
select (public.pos_offline_sync(jsonb_build_object('uuid', 'srAud6Env01', 'at', now() - interval '20 minutes', 'device', 'Tablet', 'emp', :mesera, 'pin', '2222',
  'order', jsonb_build_object('tmp', 'sr-660001', 'kind', 'llevar', 'label', 'Kai S6'),
  'items', jsonb_build_array(jsonb_build_object('dish_id', :teuchi, 'name', 'Teuchi', 'variant', 'Gr', 'qty', 1),
    jsonb_build_object('dish_id', :huevo, 'name', 'Extra huevo aud', 'qty', 1, 'extra_de', 0),
    jsonb_build_object('dish_id', :pollo, 'name', 'Extra pollo aud', 'qty', 1, 'extra_de', 0),
    jsonb_build_object('dish_id', :gy, 'name', 'Gyozas', 'qty', 2)))) ->> 'order_id')::bigint as o6 \gset
-- Comanda 2, después: otro huevo para el ramen de la comanda 1, y un pollo que dice ser de las gyozas… desde una posición que no existe
select public.pos_offline_sync(jsonb_build_object('uuid', 'srAud6Env02', 'at', now() - interval '15 minutes', 'device', 'Tablet', 'emp', :mesera, 'pin', '2222',
  'order', jsonb_build_object('tmp', 'sr-660001', 'kind', 'llevar', 'label', 'Kai S6'),
  'items', jsonb_build_array(jsonb_build_object('dish_id', :huevo, 'name', 'Extra huevo aud', 'qty', 1, 'extra_de_envio', 'srAud6Env01', 'extra_de_pos', 0),
    jsonb_build_object('dish_id', :pollo, 'name', 'Extra pollo aud', 'qty', 1, 'extra_de', 5)))) \g /dev/null
reset role;
select id as teu6 from public.pos_items where order_id = :o6 and dish_id = :teuchi \gset
select prueba.ok((select count(*) from public.pos_items where order_id = :o6 and extra_de = :teu6) = 3,
  'S6: los extras pedidos sin internet quedan colgados de su ramen al subirse (los de la misma comanda y el de una comanda de después)');
select prueba.ok((select extra_de is null from public.pos_items where order_id = :o6 and dish_id = :pollo and envio = 'srAud6Env02'),
  'S6: un extra que apunta a un plato que no existe queda suelto, sin frenar la subida');
-- Un pedido que ya existía con internet: el extra sin internet para un plato que ya estaba en la cuenta
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', null, 'Zoe S6') as o6b \gset
select public.pos_add(:mesera, '2222', :o6b, jsonb_build_array(jsonb_build_object('dish_id', :kakashi, 'variant', 'Peq', 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :o6b) \g /dev/null
reset role;
select id as kak6 from public.pos_items where order_id = :o6b and dish_id = :kakashi \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_sync(jsonb_build_object('uuid', 'srAud6Env03', 'at', now() - interval '5 minutes', 'device', 'Tablet', 'emp', :mesera, 'pin', '2222',
  'order', jsonb_build_object('id', :o6b, 'kind', 'llevar', 'label', 'Para llevar: Zoe S6'),
  'items', jsonb_build_array(jsonb_build_object('dish_id', :huevo, 'name', 'Extra huevo aud', 'qty', 1, 'extra_de_item', :kak6),
    jsonb_build_object('dish_id', :pollo, 'name', 'Extra pollo aud', 'qty', 1, 'extra_de_item', :teu6)))) \g /dev/null
reset role;
select prueba.ok((select extra_de from public.pos_items where order_id = :o6b and dish_id = :huevo) = :kak6
  and (select extra_de is null from public.pos_items where order_id = :o6b and dish_id = :pollo),
  'S6: … también el de un plato que ya estaba en la cuenta (y uno que apunta a un plato de otra cuenta queda suelto)');
-- ---------------------------------------------------------------- S7: un delivery ya cobrado avisa cuando sale de cocina
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open_delivery(:caja, '1111', 'Kai', '04141234501', 'Este', 0, 'yummy') as od7 \gset
select public.pos_add(:caja, '1111', :od7, jsonb_build_array(jsonb_build_object('dish_id', :gy, 'qty', 2))) \g /dev/null
select public.pos_send(:caja, '1111', :od7) \g /dev/null
select (public.pos_order(:od7) -> 'totals' ->> 'total')::numeric as t7 \gset
select public.pos_pay(:caja, '1111', :od7, jsonb_build_array(jsonb_build_object('method', 'yummy', 'amount', :t7))) \g /dev/null
select prueba.ok(not exists (select 1 from jsonb_array_elements(public.pos_state() -> 'entregar') x where (x ->> 'id')::bigint = :od7),
  'S7: mientras cocina lo prepara, no sale en «Listos para despachar»');
reset role;
select array_agg(id) as it7 from public.pos_items where order_id = :od7 \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_kitchen_ready(:'it7'::bigint[]) \g /dev/null
select x as ent7 from jsonb_array_elements(public.pos_state() -> 'entregar') x where (x ->> 'id')::bigint = :od7 \gset
reset role;
-- (desde el 12/12 un Yummy no guarda el nombre del cliente: se numera solo, «Yummy N»)
select prueba.ok(:'ent7'::jsonb ->> 'kind' = 'delivery' and :'ent7'::jsonb ->> 'label' ~ '^Yummy [0-9]+$',
  'S7: el delivery de Yummy ya cobrado sale en la lista de listos de la caja cuando cocina lo marca listo (antes solo para llevar)');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_served(:caja, '1111', :od7) \g /dev/null
select prueba.ok(not exists (select 1 from jsonb_array_elements(public.pos_state() -> 'entregar') x where (x ->> 'id')::bigint = :od7),
  'S7: al marcarlo «Despachado» sale de la lista');
select prueba.ok(not exists (select 1 from jsonb_array_elements(public.pos_listos() -> 'listos') x where (x ->> 'n')::int = (select day_number from public.pos_orders where id = :od7))
  and not exists (select 1 from jsonb_array_elements(public.pos_listos() -> 'preparando') x where (x ->> 'n')::int = (select day_number from public.pos_orders where id = :od7)),
  'S7: la pantalla de pedidos listos (la del cliente) sigue solo con para llevar');
reset role;
-- ---------------------------------------------------------------- S8: platos enviados después de la precuenta
select t.id as mesa8 from public.pos_tables t where t.active and not exists (select 1 from public.pos_orders o where o.table_id = t.id and o.status = 'abierta')
  order by t.id limit 1 \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', :mesa8, '') as o8 \gset
select public.pos_add(:mesera, '2222', :o8, jsonb_build_array(jsonb_build_object('dish_id', :gy, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :o8) \g /dev/null
select public.pos_precuenta(:mesera, '2222', :o8) \g /dev/null
reset role;
update public.pos_orders set precuenta_at = now() - interval '2 minutes' where id = :o8;   -- la pidieron hace 2 minutos
select precuenta_at as pc8 from public.pos_orders where id = :o8 \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_add(:mesera, '2222', :o8, jsonb_build_array(jsonb_build_object('dish_id', :gy, 'qty', 2))) \g /dev/null
select public.pos_send(:mesera, '2222', :o8) \g /dev/null
select x as st8 from jsonb_array_elements(public.pos_state() -> 'orders') x where (x ->> 'id')::bigint = :o8 \gset
select public.pos_order(:o8) as ord8 \gset
reset role;
select prueba.ok(:'st8'::jsonb -> 'precuenta_at' = 'null'::jsonb,
  'S8: si piden más después de la precuenta, la mesa deja de estar en «pidió la cuenta» (no sale en «Mesas esperando»)');
select prueba.ok((:'ord8'::jsonb ->> 'precuenta_vieja')::timestamptz = :'pc8'::timestamptz and :'ord8'::jsonb -> 'precuenta_at' = 'null'::jsonb,
  'S8: la cuenta sabe que la precuenta de antes quedó vieja (para avisar que hay que imprimir otra)');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_precuenta(:mesera, '2222', :o8) \g /dev/null
select public.pos_order(:o8) as ord8b \gset
reset role;
select prueba.ok(:'ord8b'::jsonb -> 'precuenta_vieja' = 'null'::jsonb and :'ord8b'::jsonb -> 'precuenta_at' <> 'null'::jsonb
  and (select count(*) from public.pos_print_jobs where body like '%PRECUENTA%' and body like '%' || public.pos_order_label(:o8) || '%') >= 2,
  'S8: la precuenta nueva sale enseguida (con el total nuevo) y ya no hay precuenta vieja');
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
-- ---------------------------------------------------------------- S15: los extras no cuentan como platos listos
select t.id as mesa15 from public.pos_tables t where t.active and not exists (select 1 from public.pos_orders o where o.table_id = t.id and o.status = 'abierta')
  order by t.id limit 1 \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', :mesa15, '') as o15 \gset
select public.pos_add(:mesera, '2222', :o15, jsonb_build_array(jsonb_build_object('dish_id', :teuchi, 'variant', 'Gr', 'qty', 1),
  jsonb_build_object('dish_id', :huevo, 'qty', 1, 'extra_de', 0), jsonb_build_object('dish_id', :pollo, 'qty', 1, 'extra_de', 0))) \g /dev/null
select public.pos_send(:mesera, '2222', :o15) \g /dev/null
reset role;
select id as teu15 from public.pos_items where order_id = :o15 and dish_id = :teuchi \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_kitchen_ready(array[:teu15]::bigint[]) \g /dev/null
select x as st15 from jsonb_array_elements(public.pos_state() -> 'orders') x where (x ->> 'id')::bigint = :o15 \gset
reset role;
select prueba.ok((:'st15'::jsonb ->> 'ready')::int = 1 and (:'st15'::jsonb ->> 'ready_x')::int = 2,
  'S15: un ramen con dos extras listo cuenta 1 plato listo y 2 extras aparte (antes: «3 platos»)');
rollback;
\echo 'TODAS LAS PRUEBAS DE LOS ARREGLOS DE SALA DEL 30/11 PASARON'
