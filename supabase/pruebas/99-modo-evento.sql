-- Modo evento (Edgar, 19/12, para las akibas): el cliente manda su pedido desde la carta con su nombre; en la tablet sale en
-- «Solicitudes»; la mesera lo acepta con el número del carnet (o, si ya se sentó adentro, en su mesa: Edgar, 21/12) y queda copiado
-- en su comanda y enviado a cocina. Nada llega a cocina sin que ella lo acepte. Todo en una transacción que se deshace al final
-- (salvo la mesa que abre la otra conexión en la carrera de dos tablets, que se borra al terminar). Nombres y teléfonos inventados.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
select (select id from public.employees where name = 'Cajera Prueba') caja, (select id from public.employees where name = 'Mesera Prueba') mesera,
       (select id from public.dishes where name = 'Teuchi') teuchi,
       (select id from public.dishes where jsonb_array_length(coalesce(variants, '[]'::jsonb)) = 0 and available
          and not ('solo-caja' = any (tags)) and not exists (select 1 from public.categories c where c.id = category_id and c.es_extra)
        order by id limit 1) plato,
       not exists (select 1 from public.pos_sessions where status = 'abierta') hay_que_abrir \gset
select price as precio_plato from public.dishes where id = :plato \gset
select (v ->> 'price')::numeric as precio_gr from public.dishes d, jsonb_array_elements(d.variants) v where d.id = :teuchi and v ->> 'label' = 'Gr' \gset
-- (la Feria libre y sin números dados)
update public.pos_orders o set status = 'anulada' from public.pos_tables t where t.id = o.table_id and o.status = 'abierta' and t.area = 'Feria';
update public.pos_orders set feria_num = null where status = 'abierta';
delete from public.pos_kv where key = 'modo_evento';
select jsonb_build_array(jsonb_build_object('dish_id', :teuchi, 'variant', 'Gr', 'qty', 2), jsonb_build_object('dish_id', :plato, 'qty', 1, 'notes', 'sin cebollín')) as carrito \gset

-- ---------------------------------------------------------------- 1) Apagado: la carta no recibe pedidos
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false) \g /dev/null
select public.menu_evento() as on0 \gset
select prueba.falla(format('select public.feria_solicitud_crear(%L::jsonb, %L)', :'carrito', 'Dani'), 'con la mesera',
  'con el modo evento apagado, la carta no manda pedidos (se pide con la mesera)');
reset role;
select prueba.ok(not :'on0'::boolean, 'el modo evento empieza apagado');

-- ---------------------------------------------------------------- 2) Encenderlo: solo quien cobra
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
\if :hay_que_abrir
select public.pos_cash_open(:caja, '1111', 0, 0) \g /dev/null
\endif
select prueba.falla(format('select public.pos_modo_evento(%s, %L, true)', :mesera, '2222'), 'permiso para cobrar', 'quien no cobra no enciende el modo evento');
select public.pos_modo_evento(:caja, '1111', true) \g /dev/null
reset role;
select prueba.ok(public.menu_evento() and exists (select 1 from public.pos_log where action = 'modo_evento' and employee_id = :caja),
  'quien cobra lo enciende (y queda en el registro)');

-- ---------------------------------------------------------------- 3) El cliente manda su pedido desde la carta (sin sesión)
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false) \g /dev/null
select public.feria_solicitud_crear(:'carrito'::jsonb, '  Dani  ', '0424-000.0000') as r1 \gset
select public.feria_solicitud_crear(jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)), E'Rosa\n@qr x') as r2 \gset
select prueba.falla(format('select public.feria_solicitud_crear(%L::jsonb, %L)', :'carrito', 'D'), 'tu nombre', 'sin nombre (o de una letra) no se manda');
select prueba.falla(format('select public.feria_solicitud_crear(%L::jsonb, %L, %L)', :'carrito', 'Dani', '0424 12'), 'incompleto', 'un teléfono incompleto no se manda');
select prueba.falla(format('select public.feria_solicitud_crear(%L::jsonb, %L)', '[]', 'Dani'), 'vacío', 'un pedido vacío no se manda');
select prueba.falla('select count(*) from public.feria_solicitudes', 'permission denied', 'la carta no puede leer las solicitudes de otros');
select prueba.falla('select public.pos_solicitudes()', 'permission denied', 'ni ver la lista de la tablet');
reset role;
select prueba.ok(length(:'r1'::jsonb ->> 'codigo') = 4 and :'r1'::jsonb ->> 'nombre' = 'Dani'
                 and (:'r1'::jsonb ->> 'subtotal')::numeric = 2 * :precio_gr + :precio_plato,
  'el pedido llega con un código de 4 letras, el nombre limpio y el total con los precios de la base');
select prueba.ok((select telefono from public.feria_solicitudes where codigo = :'r1'::jsonb ->> 'codigo') = '04240000000'
                 and (select nombre from public.feria_solicitudes where codigo = :'r2'::jsonb ->> 'codigo') = 'Rosa @qr x',
  'el teléfono queda solo con números y un nombre con saltos de línea queda en una línea');
update public.dishes set available = false where id = :plato;
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false) \g /dev/null
select prueba.falla(format('select public.feria_solicitud_crear(%L::jsonb, %L)', :'carrito', 'Luis'), 'agotado', 'lo agotado no se puede pedir');
reset role;
update public.dishes set available = true where id = :plato;

-- ---------------------------------------------------------------- 4) La tablet ve las solicitudes, la primera arriba
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_solicitudes() as lista \gset
reset role;
select (select id from public.feria_solicitudes where codigo = :'r1'::jsonb ->> 'codigo') s1,
       (select id from public.feria_solicitudes where codigo = :'r2'::jsonb ->> 'codigo') s2 \gset
select prueba.ok((:'lista'::jsonb ->> 'on')::boolean and jsonb_array_length(:'lista'::jsonb -> 'lista') = 2
                 and (:'lista'::jsonb -> 'lista' -> 0 ->> 'id')::bigint = :s1 and (:'lista'::jsonb -> 'lista' -> 0 ->> 'tel')::boolean
                 and :'lista'::jsonb -> 'lista' -> 0 ->> 'nombre' = 'Dani'
                 and :'lista'::jsonb -> 'lista' -> 0 -> 'items' @> jsonb_build_array(jsonb_build_object('name', 'Teuchi', 'variant', 'Gr', 'qty', 2))
                 and :'lista'::jsonb::text not like '%0424%',
  'la tablet ve las solicitudes por orden de llegada, con el nombre y lo que pidió (el teléfono no se muestra)');

-- ---------------------------------------------------------------- 5) Aceptar: se abre en la Feria con el número del carnet
set role authenticated;
select public.pos_solicitud_aceptar(:mesera, '2222', :s1, 7) as o1 \gset
select public.pos_order(:o1) as d1 \gset
reset role;
select prueba.ok((select t.area = 'Feria' and t.number = 7 from public.pos_orders o join public.pos_tables t on t.id = o.table_id where o.id = :o1)
                 and (select feria_num = 7 and label = 'Dani' and phone = '04240000000' and opened_by = :mesera and status = 'abierta'
                      from public.pos_orders where id = :o1),
  'al aceptar, el pedido se abre en la Feria (en el lugar del mismo número), con el carnet 7, el nombre, el teléfono y la mesera');
-- (Edgar, 19/12, en el evento: un pedido aceptado quedó 25 minutos sin enviar; ahora sale a cocina al aceptarlo)
select prueba.ok((select count(*) from public.pos_items where order_id = :o1 and status = 'enviado') = 2
                 and not exists (select 1 from public.pos_items where order_id = :o1 and status = 'pendiente')
                 and (select sum(qty * unit_price) from public.pos_items where order_id = :o1) = 2 * :precio_gr + :precio_plato
                 and exists (select 1 from public.pos_items where order_id = :o1 and notes = 'sin cebollín'),
  'lo que pidió el cliente queda en la comanda y ya enviado a cocina, con sus notas');
select prueba.ok((select status = 'aceptada' and order_id = :o1 and atendida_por = :mesera from public.feria_solicitudes where id = :s1)
                 and exists (select 1 from public.pos_print_jobs where printer = 'cocina' and body like E'~^NÚMERO 7\n^Feria 7\n%' and created_at > now() - interval '1 minute')
                 and exists (select 1 from public.pos_print_jobs where printer = 'caja' and body like '%Cliente: Dani%' and created_at > now() - interval '1 minute'),
  'la solicitud queda aceptada y la comanda sale sola: en cocina con el número del carnet y en caja con el cliente');
select count(*) as abiertos_antes from public.pos_orders where status = 'abierta' \gset
set role authenticated;
select prueba.falla(format('select public.pos_solicitud_aceptar(%s, %L, %s, 8)', :mesera, '2222', :s1), 'ya la atendió', 'la misma solicitud no se acepta dos veces');
select prueba.falla(format('select public.pos_solicitud_aceptar(%s, %L, %s, 7)', :mesera, '2222', :s2), 'ya lo tiene', 'el número de un carnet que está en uso no se repite');
select prueba.falla(format('select public.pos_solicitud_aceptar(%s, %L, %s, 31)', :mesera, '2222', :s2), 'del 1 al 30', 'el carnet va del 1 al 30');
select prueba.falla(format('select public.pos_solicitud_aceptar(%s, %L, %s, 5)', :mesera, '9999', :s2), 'PIN', 'con un PIN equivocado no se acepta');
reset role;
select prueba.ok((select count(*) from public.pos_orders where status = 'abierta') = :abiertos_antes
                 and (select status from public.feria_solicitudes where id = :s2) = 'pendiente',
  'si no se pudo aceptar, no queda ningún pedido abierto a medias y la solicitud sigue esperando');

-- ---------------------------------------------------------------- 6) Enviar a cocina, la copia de caja y «Clientes»
set role authenticated;
select public.pos_add(:mesera, '2222', :o1, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :o1) \g /dev/null
select public.pos_clientes_hoy(:caja, '1111') as cli \gset
reset role;
select body as c1 from public.pos_print_jobs where printer = 'cocina' order by id desc limit 1 \gset
select body as k1 from public.pos_print_jobs where printer = 'caja' order by id desc limit 1 \gset
select prueba.ok(:'c1' like E'~^NÚMERO 7\n^Feria 7\n%' and :'k1' ~ E'\nCliente: Dani +Tel\\. 0424 000 0000\n',
  'al enviar sale la comanda con el número del carnet, y la copia de caja con el cliente y su teléfono');
select prueba.ok(exists (select 1 from jsonb_array_elements(:'cli'::jsonb) x where (x ->> 'id')::bigint = :o1 and x ->> 'name' = 'Dani'
                         and (x ->> 'feria')::int = 7 and x ->> 'tel' = '0424 000 0000'),
  'en «Clientes» la caja lo encuentra por el carnet 7 y el nombre');

-- ---------------------------------------------------------------- 7) Descartar, lo viejo y el freno
set role authenticated;
select public.pos_solicitud_descartar(:mesera, '2222', :s2) \g /dev/null
select prueba.falla(format('select public.pos_solicitud_descartar(%s, %L, %s)', :mesera, '2222', :s2), 'ya la atendió', 'lo descartado no se descarta otra vez');
reset role;
insert into public.feria_solicitudes (codigo, nombre, items, subtotal, created_at) values ('VIEJ', 'Viejo', '[]', 0, now() - interval '4 hours');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_solicitudes() as lista2 \gset
reset role;
select prueba.ok((select status from public.feria_solicitudes where id = :s2) = 'descartada' and jsonb_array_length(:'lista2'::jsonb -> 'lista') = 0,
  'lo descartado sale de la lista, y lo que tiene más de 3 horas esperando tampoco sale');
insert into public.feria_solicitudes (codigo, nombre, items, subtotal) select 'X' || g, 'Prueba ' || g, '[]', 0 from generate_series(1, 40) g;
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false) \g /dev/null
select prueba.falla(format('select public.feria_solicitud_crear(%L::jsonb, %L)', :'carrito', 'Ana'), 'muchos pedidos', 'con 40 pedidos en el último minuto, la carta pide esperar (freno contra abusos)');
reset role;
delete from public.feria_solicitudes where codigo like 'X%';

-- ---------------------------------------------------------------- 8) Sin lugares libres en la Feria
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false) \g /dev/null
select public.feria_solicitud_crear(:'carrito'::jsonb, 'Lleno') as r3 \gset
reset role;
insert into public.pos_orders (kind, table_id, service_pct, opened_by, day_number)
select 'mesa', t.id, 10, :mesera, null from public.pos_tables t
where t.area = 'Feria' and t.active and not exists (select 1 from public.pos_orders o where o.table_id = t.id and o.status = 'abierta');
select id as s3 from public.feria_solicitudes where codigo = :'r3'::jsonb ->> 'codigo' \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select prueba.falla(format('select public.pos_solicitud_aceptar(%s, %L, %s, 3)', :mesera, '2222', :s3),
  'No hay lugares libres', 'si todos los lugares de la Feria están ocupados, avisa que cobren o cierren uno');
reset role;

-- ---------------------------------------------------------------- 9) Mesa adentro (Edgar, 21/12): el cliente ya se sentó en Tokio o en Edo
-- La mesera toca su mesa en vez de darle carnet: el pedido se abre ahí, con su nombre y su teléfono, y sale a cocina en el mismo
-- paso. Paga en su mesa como cualquier mesa. (La Feria sigue llena de la prueba anterior: adentro se puede igual.)
select (select id from public.pos_tables where area = 'Tokio' and number = 2) tokio2, (select id from public.pos_tables where area = 'Tokio' and number = 3) tokio3,
       (select id from public.pos_tables where area = 'Edo' and number = 5) edo5, (select id from public.pos_tables where area = 'Feria' and number = 4) feria4,
       (select max(id) + 1000 from public.pos_tables) mesa_no \gset
-- (Tokio 2 y Tokio 3 libres; Edo 5 queda fuera de uso durante la prueba)
update public.pos_orders set status = 'anulada' where status = 'abierta' and table_id in (:tokio2, :tokio3, :edo5);
update public.pos_tables set active = false where id = :edo5;
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false) \g /dev/null
select public.feria_solicitud_crear(:'carrito'::jsonb, 'Mei', '0424 000 0000') as r4 \gset
select public.feria_solicitud_crear(jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)), 'Nami') as r5 \gset
reset role;
select (select id from public.feria_solicitudes where codigo = :'r4'::jsonb ->> 'codigo') s4,
       (select id from public.feria_solicitudes where codigo = :'r5'::jsonb ->> 'codigo') s5 \gset
-- Tokio 3 ya tiene un pedido abierto (una mesa de siempre, abierta con la tablet)
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_open(:mesera, '2222', :tokio3) as o_t3 \gset
reset role;
select count(*) as abiertos_antes2, (select count(*) from public.pos_log where action = 'solicitud_aceptar') as log_antes2 from public.pos_orders where status = 'abierta' \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select prueba.falla(format('select public.pos_solicitud_aceptar_mesa(%s, %L, %s, %s)', :mesera, '2222', :s4, :feria4), 'es de la Feria',
  'un lugar de la Feria no se elige como mesa de adentro (en la Feria va el carnet)');
select prueba.falla(format('select public.pos_solicitud_aceptar_mesa(%s, %L, %s, %s)', :mesera, '2222', :s4, :tokio3), 'La mesa Tokio 3 ya está ocupada: elige otra',
  'una mesa con un pedido abierto no se elige: «La mesa Tokio 3 ya está ocupada: elige otra»');
select prueba.falla(format('select public.pos_solicitud_aceptar_mesa(%s, %L, %s, %s)', :mesera, '2222', :s4, :edo5), 'no existe o ya no se usa', 'una mesa que ya no se usa, tampoco');
select prueba.falla(format('select public.pos_solicitud_aceptar_mesa(%s, %L, %s, %s)', :mesera, '2222', :s4, :mesa_no), 'no existe o ya no se usa', 'ni una que no existe');
select prueba.falla(format('select public.pos_solicitud_aceptar_mesa(%s, %L, %s, null)', :mesera, '2222', :s4), 'no existe o ya no se usa', 'ni sin mesa');
select prueba.falla(format('select public.pos_solicitud_aceptar_mesa(%s, %L, %s, %s)', :mesera, '9999', :s4, :tokio2), 'PIN', 'con un PIN equivocado no se acepta');
select prueba.falla(format('select public.pos_solicitud_aceptar_mesa(%s, %L, %s, %s)', :mesera, '2222', :s1, :tokio2), 'ya la atendió', 'lo ya aceptado en la Feria no se acepta otra vez adentro');
select prueba.falla(format('select public.pos_solicitud_aceptar_mesa(%s, %L, %s, %s)', :mesera, '2222', :s2, :tokio2), 'ya la atendió', 'ni lo descartado');
reset role;
select prueba.ok((select count(*) from public.pos_orders where status = 'abierta') = :abiertos_antes2
                 and not exists (select 1 from public.pos_orders where table_id = :tokio2 and status = 'abierta')
                 and (select status from public.feria_solicitudes where id = :s4) = 'pendiente'
                 and (select count(*) from public.pos_log where action = 'solicitud_aceptar') = :log_antes2,
  'si no se pudo aceptar adentro, no se abre nada y la solicitud sigue esperando');

-- Aceptar en Tokio 2
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_solicitud_aceptar_mesa(:mesera, '2222', :s4, :tokio2) as o4 \gset
select public.pos_state() -> 'orders' as ords4 \gset
reset role;
select prueba.ok((select table_id = :tokio2 and kind = 'mesa' and feria_num is null and label = 'Mei' and phone = '04240000000' and opened_by = :mesera
                         and status = 'abierta' and day_number is not null and customer_id is null
                         and service_pct = (select coalesce(service_pct, 10) from public.gestion_settings limit 1)
                  from public.pos_orders where id = :o4),
  'adentro, el pedido se abre en Tokio 2 sin carnet, con el nombre, el teléfono, la mesera y el servicio de las mesas');
select prueba.ok((select count(*) from public.pos_items where order_id = :o4 and status = 'enviado') = 2
                 and not exists (select 1 from public.pos_items where order_id = :o4 and status = 'pendiente')
                 and (select sum(qty * unit_price) from public.pos_items where order_id = :o4) = 2 * :precio_gr + :precio_plato
                 and exists (select 1 from public.pos_items where order_id = :o4 and notes = 'sin cebollín'),
  'lo que pidió queda en su mesa y ya salió a cocina, con sus notas');
select array_agg(id) as its4 from public.pos_items where order_id = :o4 \gset
select prueba.ok((select status = 'aceptada' and order_id = :o4 and atendida_por = :mesera and atendida_at is not null from public.feria_solicitudes where id = :s4)
                 and exists (select 1 from public.pos_log where action = 'abrir' and order_id = :o4 and employee_id = :mesera)
                 and exists (select 1 from public.pos_log where action = 'enviar' and order_id = :o4 and employee_id = :mesera)
                 and exists (select 1 from public.pos_log where action = 'solicitud_aceptar' and order_id = :o4 and employee_id = :mesera
                             and (detail ->> 'solicitud')::bigint = :s4 and (detail ->> 'mesa')::bigint = :tokio2),
  'la solicitud queda aceptada con su pedido; en el registro, «abrir», el envío y «solicitud_aceptar» con la solicitud y la mesa');
select prueba.ok(exists (select 1 from public.pos_print_jobs where printer = 'cocina' and items && :'its4'::bigint[] and body like E'^Tokio 2\nOrden #%' and body not like '%NÚMERO%')
                 and exists (select 1 from public.pos_print_jobs where printer = 'caja' and items && :'its4'::bigint[] and body like E'^ORDEN #%\n^Tokio 2\n%' and body not like '%Cliente:%'),
  'la comanda sale sola, como la de cualquier mesa: «Tokio 2» y su orden, sin carnet');
select prueba.ok((select x ->> 'customer' = 'Mei' from jsonb_array_elements(:'ords4'::jsonb) x where (x ->> 'id')::bigint = :o4)
                 and (select x -> 'customer' = 'null'::jsonb from jsonb_array_elements(:'ords4'::jsonb) x where (x ->> 'id')::bigint = :o_t3),
  'en el mapa de mesas la tablet ve el nombre del cliente del QR (una mesa de siempre no trae nombre)');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select prueba.falla(format('select public.pos_solicitud_aceptar_mesa(%s, %L, %s, %s)', :mesera, '2222', :s4, :tokio3), 'ya la atendió', 'la misma solicitud no se acepta dos veces');
select prueba.falla(format('select public.pos_solicitud_aceptar(%s, %L, %s, 9)', :mesera, '2222', :s4), 'ya la atendió', 'ni después en la Feria con un carnet');
select prueba.falla(format('select public.pos_solicitud_aceptar_mesa(%s, %L, %s, %s)', :mesera, '2222', :s5, :tokio2), 'La mesa Tokio 2 ya está ocupada: elige otra',
  'otro pedido del QR no se abre en Tokio 2 mientras Mei sigue ahí');
reset role;

-- Otra tablet abre una mesa en el mismo instante (otra conexión de verdad, con dblink): esta espera a que la otra termine y avisa
-- que la mesa ya está ocupada, sin abrir nada (la base no deja dos pedidos abiertos en una mesa)
create or replace function prueba.ev_dblink() returns text language plpgsql as $$
begin
  begin
    create extension if not exists dblink with schema extensions;
  exception when others then
    raise notice 'sin dblink (%): se salta la prueba de dos tablets a la vez', sqlerrm;
    return '';
  end;
  return (select n.nspname from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = 'dblink');
end $$;
select coalesce(prueba.ev_dblink(), '') as dbl \gset
select :'dbl' <> '' as hay_dblink \gset
\if :hay_dblink
select format('host=%s port=%s dbname=%s user=%s', coalesce(nullif(split_part(current_setting('unix_socket_directories'), ',', 1), ''), 'localhost'),
              current_setting('port'), current_database(), current_user) as cx \gset
select :"dbl".dblink_connect('ev_b', :'cx') \g /dev/null
select x as pid_b from :"dbl".dblink('ev_b', 'select pg_backend_pid()') as t(x int) \gset
-- (una mesa de adentro libre para las dos conexiones: la otra no ve lo que esta prueba todavía no confirmó)
select x as mesa_b from :"dbl".dblink('ev_b', format($q$select min(t.id) from public.pos_tables t where t.active and t.area <> 'Feria' and t.id not in (%s, %s, %s)
  and not exists (select 1 from public.pos_orders o where o.table_id = t.id and o.status = 'abierta')$q$, :tokio2, :tokio3, :edo5)) as t(x bigint) \gset
select area || ' ' || number as mesa_b_txt from public.pos_tables where id = :mesa_b \gset
select prueba.ok(not exists (select 1 from public.pos_orders where table_id = :mesa_b and status = 'abierta'), 'la mesa de la carrera (' || :'mesa_b_txt' || ') empieza libre');
select set_config('ev.pid_b', :'pid_b', false) \g /dev/null
select :"dbl".dblink_send_query('ev_b', format($q$do $x$ begin insert into public.pos_orders (kind, table_id, service_pct, label) values ('mesa', %s, 10, 'Otra tablet'); perform pg_sleep(1.5); end $x$$q$, :mesa_b)) \g /dev/null
do $$
declare i int := 0;
begin
  loop
    exit when exists (select 1 from pg_stat_activity a where a.pid = current_setting('ev.pid_b')::int and a.wait_event = 'PgSleep');
    i := i + 1;
    if i > 1000 then raise exception 'la otra tablet no llegó a abrir la mesa'; end if;
    perform pg_sleep(0.01);
  end loop;
end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select prueba.falla(format('select public.pos_solicitud_aceptar_mesa(%s, %L, %s, %s)', :mesera, '2222', :s5, :mesa_b), 'La mesa ' || :'mesa_b_txt' || ' ya está ocupada: elige otra',
  'si otra tablet abre esa mesa en el mismo instante, espera a que termine y avisa que ya está ocupada');
reset role;
select x as res_b from :"dbl".dblink_get_result('ev_b') as t(x text) \gset
select count(*) from :"dbl".dblink_get_result('ev_b') as t(x text) \g /dev/null
select prueba.ok(:'res_b' = 'DO' and (select count(*) from public.pos_orders where table_id = :mesa_b and status = 'abierta') = 1
                 and (select status from public.feria_solicitudes where id = :s5) = 'pendiente',
  'en esa mesa queda solo el pedido de la otra tablet, y la solicitud sigue esperando');
-- (lo que confirmó la otra conexión no se deshace con esta prueba: se borra)
select :"dbl".dblink_exec('ev_b', format($q$delete from public.pos_orders where table_id = %s and status = 'abierta' and label = 'Otra tablet'$q$, :mesa_b)) \g /dev/null
select :"dbl".dblink_disconnect('ev_b') \g /dev/null
\else
\echo 'saltada: dos tablets abriendo la misma mesa a la vez (falta dblink)'
\endif

-- ---------------------------------------------------------------- 9b) Mesa del QR (Edgar, 22/12 y 23/12)
-- Cada mesa de Tokio y Edo tiene su QR (la carta con ?mesa=T4 o ?mesa=E2; la Feria no). Con el modo evento, el pedido llega con su
-- mesa; si esa mesa ya tiene su cuenta abierta (otra ronda del mismo grupo), al aceptarlo se suma a esa cuenta.
select (select id from public.pos_tables where area = 'Tokio' and number = 5) tokio5 \gset
update public.pos_orders set status = 'anulada' where status = 'abierta' and table_id = :tokio5;
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false) \g /dev/null
select public.feria_solicitud_crear(jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 2)), 'Luz', '', 'T3') as q1 \gset
select public.feria_solicitud_crear(jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)), 'Sol', '', ' t5 ') as q2 \gset
select public.feria_solicitud_crear(jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)), 'Rin', '', 'T2') as q3 \gset
select public.feria_solicitud_crear(:'carrito'::jsonb, 'Kai', '', 'F4') as q4 \gset
select public.feria_solicitud_crear(:'carrito'::jsonb, 'Zoe', '', 'E5') as q5 \gset
select public.feria_solicitud_crear(:'carrito'::jsonb, 'Mei', '', 'T99') as q6 \gset
select public.feria_solicitud_crear(:'carrito'::jsonb, 'Nami', '', 'X1;drop') as q7 \gset
reset role;
select (select id from public.feria_solicitudes where codigo = :'q1'::jsonb ->> 'codigo') sq1,
       (select id from public.feria_solicitudes where codigo = :'q2'::jsonb ->> 'codigo') sq2,
       (select id from public.feria_solicitudes where codigo = :'q3'::jsonb ->> 'codigo') sq3,
       (select id from public.feria_solicitudes where codigo = :'q4'::jsonb ->> 'codigo') sq4 \gset
select prueba.ok(:'q1'::jsonb ->> 'mesa' = 'Tokio 3' and :'q2'::jsonb ->> 'mesa' = 'Tokio 5' and :'q3'::jsonb ->> 'mesa' = 'Tokio 2'
                 and (select mesa_id from public.feria_solicitudes where id = :sq1) = :tokio3
                 and (select mesa_id from public.feria_solicitudes where id = :sq2) = :tokio5,
  'el pedido del QR de una mesa llega con su mesa («T3» es Tokio 3, y « t5 » también se entiende: Tokio 5)');
select prueba.ok(jsonb_typeof(:'q4'::jsonb -> 'mesa') = 'null' and jsonb_typeof(:'q5'::jsonb -> 'mesa') = 'null'
                 and jsonb_typeof(:'q6'::jsonb -> 'mesa') = 'null' and jsonb_typeof(:'q7'::jsonb -> 'mesa') = 'null'
                 and (select count(*) from public.feria_solicitudes
                      where codigo in (:'q4'::jsonb ->> 'codigo', :'q5'::jsonb ->> 'codigo', :'q6'::jsonb ->> 'codigo', :'q7'::jsonb ->> 'codigo')
                        and mesa_id is null and status = 'pendiente') = 4,
  'un código que no es de una mesa de adentro (la Feria, una mesa fuera de uso, una que no existe o basura) se ignora: el pedido llega igual, sin mesa');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_solicitudes() as lista3 \gset
reset role;
select prueba.ok((select x -> 'mesa' from jsonb_array_elements(:'lista3'::jsonb -> 'lista') x where (x ->> 'id')::bigint = :sq1)
                   = jsonb_build_object('id', :tokio3, 'area', 'Tokio', 'nombre', 'Tokio 3')
                 and (select jsonb_typeof(x -> 'mesa') from jsonb_array_elements(:'lista3'::jsonb -> 'lista') x where (x ->> 'id')::bigint = :sq4) = 'null',
  'la tablet ve la mesa del QR en cada pedido (y nada en los que no traen mesa)');
-- Aceptar en su mesa, que ya tiene su cuenta (Tokio 3, abierta en la parte 9): se suma a esa cuenta
select count(*) as abiertos_antes3, (select count(*) from public.pos_items where order_id = :o_t3) as items_t3_antes,
       (select count(*) from public.pos_log where action = 'abrir' and order_id = :o_t3) as abrir_t3_antes
from public.pos_orders where status = 'abierta' \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_solicitud_aceptar_mesa(:mesera, '2222', :sq1, :tokio3) as oq1 \gset
reset role;
select prueba.ok(:oq1 = :o_t3 and (select count(*) from public.pos_orders where status = 'abierta') = :abiertos_antes3
                 and (select count(*) from public.pos_items where order_id = :o_t3) = :items_t3_antes + 1
                 and exists (select 1 from public.pos_items where order_id = :o_t3 and dish_id = :plato and qty = 2 and status = 'enviado'),
  'el pedido del QR de Tokio 3 se suma a la cuenta abierta de Tokio 3 (no abre otra) y ya salió a cocina');
select prueba.ok((select status = 'aceptada' and order_id = :o_t3 and atendida_por = :mesera from public.feria_solicitudes where id = :sq1)
                 and exists (select 1 from public.pos_log where action = 'solicitud_aceptar' and order_id = :o_t3
                             and (detail ->> 'solicitud')::bigint = :sq1 and (detail ->> 'suma')::boolean)
                 and (select count(*) from public.pos_log where action = 'abrir' and order_id = :o_t3) = :abrir_t3_antes,
  'la solicitud queda aceptada en esa cuenta, el registro dice que se sumó y no se «abrió» otra vez la mesa');
-- En otra mesa ocupada no se suma; en su mesa libre se abre como siempre
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select prueba.falla(format('select public.pos_solicitud_aceptar_mesa(%s, %L, %s, %s)', :mesera, '2222', :sq3, :tokio3), 'La mesa Tokio 3 ya está ocupada: elige otra',
  'el pedido del QR de Tokio 2 no se suma a la cuenta de otra mesa (Tokio 3)');
select public.pos_solicitud_aceptar_mesa(:mesera, '2222', :sq2, :tokio5) as oq2 \gset
reset role;
select prueba.ok((select table_id = :tokio5 and label = 'Sol' and status = 'abierta' and opened_by = :mesera from public.pos_orders where id = :oq2)
                 and exists (select 1 from public.pos_log where action = 'abrir' and order_id = :oq2)
                 and not exists (select 1 from public.pos_log where action = 'solicitud_aceptar' and order_id = :oq2 and detail ? 'suma'),
  'si su mesa está libre, el pedido se abre ahí como cualquier pedido del QR');

-- ---------------------------------------------------------------- 10) Apagar y permisos
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_modo_evento(:caja, '1111', false) \g /dev/null
reset role;
select prueba.ok(not public.menu_evento(), 'quien cobra lo apaga');
select prueba.ok(has_function_privilege('anon', 'public.menu_evento()', 'execute') and has_function_privilege('anon', 'public.feria_solicitud_crear(jsonb, text, text, text)', 'execute')
                 and not has_function_privilege('anon', 'public.pos_solicitudes()', 'execute')
                 and not has_function_privilege('anon', 'public.pos_solicitud_aceptar(bigint, text, bigint, integer)', 'execute')
                 and not has_function_privilege('anon', 'public.pos_solicitud_descartar(bigint, text, bigint)', 'execute')
                 and not has_function_privilege('anon', 'public.pos_modo_evento(bigint, text, boolean)', 'execute')
                 and has_function_privilege('authenticated', 'public.pos_solicitud_aceptar(bigint, text, bigint, integer)', 'execute'),
  'la carta (sin sesión) solo pregunta si está el modo evento y manda su pedido; aceptar, descartar y encender, solo la tablet');
select prueba.ok(not has_function_privilege('anon', 'public.pos_solicitud_aceptar_mesa(bigint, text, bigint, bigint)', 'execute')
                 and has_function_privilege('authenticated', 'public.pos_solicitud_aceptar_mesa(bigint, text, bigint, bigint)', 'execute')
                 and (select proacl::text from pg_proc where oid = 'public.pos_solicitud_aceptar_mesa(bigint, text, bigint, bigint)'::regprocedure)
                     = (select proacl::text from pg_proc where oid = 'public.pos_solicitud_aceptar(bigint, text, bigint, integer)'::regprocedure)
                 and (select prosecdef and proconfig = array['search_path=public'] from pg_proc where oid = 'public.pos_solicitud_aceptar_mesa(bigint, text, bigint, bigint)'::regprocedure),
  'aceptar en una mesa de adentro tiene los mismos permisos que aceptar en la Feria: solo la tablet, nunca la carta sin sesión');
select prueba.ok(not has_table_privilege('anon', 'public.feria_solicitudes', 'select') and not has_table_privilege('anon', 'public.feria_solicitudes', 'insert')
                 and not has_table_privilege('authenticated', 'public.feria_solicitudes', 'select'),
  'nadie entra directo a la tabla de solicitudes (solo por las funciones)');
rollback;
\echo TODAS LAS PRUEBAS DEL MODO EVENTO (PEDIDOS DESDE EL QR) PASARON
