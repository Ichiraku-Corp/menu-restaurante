-- Lo que la laptop sube DESPUÉS de que la cajera soltó la cuenta con «Ya lo revisé: cobrar igual» (31/12, noche). Antes, si su
-- cuenta ya estaba cobrada, los platos iban a la cuenta abierta en esa mesa (la de los clientes de después) o a una cuenta
-- nueva, y quizá ya se habían anotado a mano. Ahora no se anotan en ninguna cuenta: quedan como subidos, con una nota, y se
-- avisa al dueño. Sin soltar, si su cuenta ya estaba cerrada, van como siempre a la cuenta abierta en esa mesa (o a una nueva),
-- pero se avisa al dueño cuál la recibió. Lo de siempre no cambia.
\set ON_ERROR_STOP 1
\set QUIET 1
select (select id from public.employees where name = 'Mesera Prueba') mesera, (select id from public.employees where name = 'Cajera Prueba') caja,
       (select min(id) from public.dishes where available) plato,
       not exists (select 1 from public.pos_sessions where status = 'abierta') hay_que_abrir,
       (select coalesce(alert_emails, '') from public.gestion_settings limit 1) correos0 \gset
select (array_agg(id order by id))[1] t1, (array_agg(id order by id))[2] t2, (array_agg(id order by id))[3] t3, (array_agg(id order by id))[4] t4,
       (array_agg(id order by id))[5] t5, (array_agg(id order by id))[6] t6, (array_agg(id order by id))[7] t7, (array_agg(id order by id))[8] t8 from (
  select id from public.pos_tables where active and id not in (select table_id from public.pos_orders where status = 'abierta' and table_id is not null)
  order by id desc limit 8) x \gset
update public.gestion_settings set alert_emails = 'alertas@prueba.test';
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
\if :hay_que_abrir
select public.pos_cash_open(:caja, '1111', 0, 0);
\endif
-- Cuentas abiertas con internet, cada una con un plato en cocina
select public.pos_open(:mesera, '2222', :t1) as oa \gset
select public.pos_enviar(:mesera, '2222', :oa, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)));
select public.pos_open(:mesera, '2222', :t3) as oe \gset
select public.pos_enviar(:mesera, '2222', :oe, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)));
select public.pos_open(:mesera, '2222', :t4) as of \gset
select public.pos_enviar(:mesera, '2222', :of, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)));
select public.pos_open(:mesera, '2222', :t5) as oh \gset
select public.pos_enviar(:mesera, '2222', :oh, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)));
select public.pos_open(:mesera, '2222', :t6) as oi \gset
select public.pos_enviar(:mesera, '2222', :oi, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)));
reset role;

-- 1) La base rechazó subir unos platos de Mesa A; la cajera la soltó («Ya lo revisé: cobrar igual»), anotó los platos a mano
--    (como dice el aviso) y la cobró. Se sientan clientes nuevos. Después se arregla y la laptop sube esos platos.
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_pendientes(jsonb_build_array(jsonb_build_object('uuid', 'solt-com-0001', 'type', 'comanda', 'trabada', true, 'error', 'Ese plato ya no está en la carta',
  'order', jsonb_build_object('id', :oa, 'table_id', :t1, 'kind', 'mesa', 'label', 'Mesa A'))));
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_offline_liberar(:caja, '1111', :oa) as lib1 \gset
select public.pos_enviar(:mesera, '2222', :oa, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 2)));
reset role;
select (select round(total - paid, 2) from public.pos_totals(:oa)) as falta_a \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_pay(:caja, '1111', :oa, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :falta_a, 'device', 'Caja'))) as pa \gset
select public.pos_open(:mesera, '2222', :t1) as ob \gset
reset role;
select prueba.ok((:'lib1'::jsonb ->> 'liberadas')::int = 1 and (:'pa'::jsonb ->> 'closed')::boolean and :ob <> :oa, 'preparación: Mesa A soltada, anotada a mano y cobrada; clientes nuevos en esa mesa');
select (select count(*) from public.pos_items where order_id = :oa) as items_a0, (select count(*) from public.pos_orders where table_id = :t1) as cuentas_t1 \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_sync(jsonb_build_object('uuid', 'solt-com-0001', 'emp', :mesera, 'pin', '2222', 'device', 'Tablet',
  'order', jsonb_build_object('id', :oa, 'table_id', :t1, 'kind', 'mesa', 'label', 'Mesa A'), 'items', jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 2)))) as s1 \gset
reset role;
select prueba.ok((:'s1'::jsonb ->> 'platos')::int = 0 and (:'s1'::jsonb ->> 'order_id')::bigint = :oa
  and :'s1'::jsonb ->> 'nota' like '%Se soltó la cuenta con «Ya lo revisé: cobrar igual» antes de que esto subiera: estos platos no se anotaron en ninguna cuenta%',
  'lo que sube después de soltar la cuenta: 0 platos, con la nota (y su cuenta)');
select prueba.ok((select count(*) from public.pos_items where order_id = :ob) = 0, 'no va a la cuenta de los clientes que se sentaron después');
select prueba.ok((select count(*) from public.pos_items where order_id = :oa) = :items_a0 and (select count(*) from public.pos_orders where table_id = :t1) = :cuentas_t1,
  'ni se repite en su cuenta (ya se anotó a mano) ni se abre una cuenta nueva');
select prueba.ok(exists (select 1 from public.pos_offline_entries where uuid = 'solt-com-0001' and order_id = :oa and ids = '{}' and note like '%Se soltó la cuenta%'),
  'queda como subido, con la nota');
select prueba.ok((select count(*) from public.pos_reports where data ->> 'kind' = 'alerta' and data ->> 'clave' = 'sinred-soltada-solt-com-0001'
                  and data::text like '%Mesa A%' and data::text like '%Platos: 2 × %' and data::text like '%La soltó: Cajera%') = 1,
  'se avisa al dueño: qué cuenta, qué platos y quién la soltó');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select prueba.ok((public.pos_offline_sync(jsonb_build_object('uuid', 'solt-com-0001', 'emp', :mesera, 'pin', '2222', 'device', 'Tablet',
  'order', jsonb_build_object('id', :oa, 'table_id', :t1, 'kind', 'mesa', 'label', 'Mesa A'), 'items', jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 2)))) ->> 'repetido')::boolean,
  'si llega otra vez, no hace nada (ya está subido)');
reset role;
select prueba.ok((select count(*) from public.pos_reports where data ->> 'clave' = 'sinred-soltada-solt-com-0001') = 1 and (select count(*) from public.pos_items where order_id = :ob) = 0,
  '...ni avisa otra vez ni anota nada');

-- 2) Lo mismo con una cuenta abierta sin internet («sr-…»): su primera comanda ya subió; la segunda la base la rechazó
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select (public.pos_offline_sync(jsonb_build_object('uuid', 'solt-com-0002', 'emp', :mesera, 'pin', '2222', 'device', 'Tablet',
  'order', jsonb_build_object('tmp', 'sr-solt22', 'kind', 'mesa', 'table_id', :t2, 'label', 'Mesa C'), 'items', jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)))) ->> 'order_id')::bigint as oc \gset
select public.pos_offline_pendientes(jsonb_build_array(jsonb_build_object('uuid', 'solt-com-0003', 'type', 'comanda', 'trabada', true, 'error', 'Ese plato ya no está en la carta',
  'order', jsonb_build_object('tmp', 'sr-solt22', 'table_id', :t2, 'kind', 'mesa', 'label', 'Mesa C'))));
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_offline_liberar(:caja, '1111', :oc) as lib2 \gset
reset role;
select (select round(total - paid, 2) from public.pos_totals(:oc)) as falta_c \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_pay(:caja, '1111', :oc, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :falta_c, 'device', 'Caja')));
select public.pos_open(:mesera, '2222', :t2) as od \gset
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_sync(jsonb_build_object('uuid', 'solt-com-0003', 'emp', :mesera, 'pin', '2222', 'device', 'Tablet',
  'order', jsonb_build_object('tmp', 'sr-solt22', 'kind', 'mesa', 'table_id', :t2, 'label', 'Mesa C'), 'items', jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)))) as s3 \gset
reset role;
select prueba.ok((:'lib2'::jsonb ->> 'liberadas')::int = 1 and (:'s3'::jsonb ->> 'platos')::int = 0 and (:'s3'::jsonb ->> 'order_id')::bigint = :oc
  and (select count(*) from public.pos_items where order_id = :od) = 0 and (select count(*) from public.pos_orders where table_id = :t2) = 2,
  'con una cuenta abierta sin internet, lo que sube después de soltarla tampoco va a los clientes de después (ni a una cuenta nueva)');
select prueba.ok((select count(*) from public.pos_reports where data ->> 'clave' = 'sinred-soltada-solt-com-0003') = 1, 'y también se avisa');

-- 3) Se soltó pero su cuenta sigue abierta: va a ella, como siempre
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_pendientes(jsonb_build_array(jsonb_build_object('uuid', 'solt-com-0004', 'type', 'comanda', 'trabada', true, 'error', 'Ese plato ya no está en la carta',
  'order', jsonb_build_object('id', :oe, 'table_id', :t3, 'kind', 'mesa', 'label', 'Mesa E'))));
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_offline_liberar(:caja, '1111', :oe) as lib3 \gset
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_sync(jsonb_build_object('uuid', 'solt-com-0004', 'emp', :mesera, 'pin', '2222', 'device', 'Tablet',
  'order', jsonb_build_object('id', :oe, 'table_id', :t3, 'kind', 'mesa', 'label', 'Mesa E'), 'items', jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 2)))) as s4 \gset
reset role;
select prueba.ok((:'lib3'::jsonb ->> 'liberadas')::int = 1 and (:'s4'::jsonb ->> 'order_id')::bigint = :oe and (:'s4'::jsonb ->> 'platos')::int = 1
  and (select count(*) from public.pos_items where order_id = :oe) = 2 and coalesce(:'s4'::jsonb ->> 'nota', '') not like '%Se soltó%',
  'soltada pero todavía abierta: los platos van a su cuenta, como siempre');

-- 4) Sin soltar, con su cuenta ya cerrada (la laptop no avisó a tiempo): va a la cuenta abierta en esa mesa, como siempre, y se
--    avisa al dueño cuál la recibió (para revisar que no sean de otros clientes). Si no hay ninguna abierta, a una nueva.
select (select round(total - paid, 2) from public.pos_totals(:of)) as falta_f, (select round(total - paid, 2) from public.pos_totals(:oh)) as falta_h \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_pay(:caja, '1111', :of, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :falta_f, 'device', 'Caja')));
select public.pos_pay(:caja, '1111', :oh, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :falta_h, 'device', 'Caja')));
select public.pos_open(:mesera, '2222', :t4) as og \gset
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_sync(jsonb_build_object('uuid', 'solt-com-0005', 'emp', :mesera, 'pin', '2222', 'device', 'Tablet',
  'order', jsonb_build_object('id', :of, 'table_id', :t4, 'kind', 'mesa', 'label', 'Mesa F'), 'items', jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)))) as s5 \gset
select public.pos_offline_sync(jsonb_build_object('uuid', 'solt-com-0006', 'emp', :mesera, 'pin', '2222', 'device', 'Tablet',
  'order', jsonb_build_object('id', :oh, 'table_id', :t5, 'kind', 'mesa', 'label', 'Mesa H'), 'items', jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)))) as s6 \gset
reset role;
select prueba.ok((:'s5'::jsonb ->> 'order_id')::bigint = :og and (:'s5'::jsonb ->> 'platos')::int = 1 and :'s5'::jsonb ->> 'nota' like '%el pedido original ya estaba cerrado%',
  'sin soltar: va a la cuenta abierta en esa mesa, como antes');
select prueba.ok((select count(*) from public.pos_reports where data ->> 'kind' = 'alerta' and data ->> 'clave' = 'sinred-otra-cuenta-solt-com-0005'
                  and data::text like '%Platos: 1 × %' and data::text like '%ya estaba cobrada: fueron a %(la cuenta abierta en esa mesa)%') = 1,
  'y se avisa al dueño qué cuenta los recibió');
select (:'s6'::jsonb ->> 'order_id')::bigint as onueva \gset
select prueba.ok(:onueva <> :oh and (select table_id = :t5 and status = 'abierta' from public.pos_orders where id = :onueva)
  and (select count(*) from public.pos_reports where data ->> 'clave' = 'sinred-otra-cuenta-solt-com-0006' and data::text like '%(cuenta nueva)%') = 1,
  'sin cuenta abierta en esa mesa va a una nueva, como antes, y el aviso dice que es nueva');

-- 5) Lo de siempre no cambia ni avisa: su cuenta abierta, una cuenta abierta sin internet («sr-…», primera y segunda comanda) y
--    los mismos clientes abiertos otra vez con internet mientras la laptop subía (va a esa cuenta)
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_sync(jsonb_build_object('uuid', 'solt-com-0007', 'emp', :mesera, 'pin', '2222', 'device', 'Tablet',
  'order', jsonb_build_object('id', :oi, 'table_id', :t6, 'kind', 'mesa', 'label', 'Mesa I'), 'items', jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)))) as s7 \gset
select public.pos_offline_sync(jsonb_build_object('uuid', 'solt-com-0008', 'emp', :mesera, 'pin', '2222', 'device', 'Tablet',
  'order', jsonb_build_object('tmp', 'sr-solt77', 'kind', 'mesa', 'table_id', :t7, 'label', 'Mesa K'), 'items', jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)))) as s8 \gset
select public.pos_offline_sync(jsonb_build_object('uuid', 'solt-com-0009', 'emp', :mesera, 'pin', '2222', 'device', 'Tablet',
  'order', jsonb_build_object('tmp', 'sr-solt77', 'kind', 'mesa', 'table_id', :t7, 'label', 'Mesa K'), 'items', jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)))) as s9 \gset
select public.pos_offline_pendientes(jsonb_build_array(jsonb_build_object('uuid', 'solt-com-0010', 'type', 'comanda',
  'order', jsonb_build_object('tmp', 'sr-solt88', 'table_id', :t8, 'kind', 'mesa', 'label', 'Mesa J'))));
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', :t8) as oj \gset
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_sync(jsonb_build_object('uuid', 'solt-com-0010', 'emp', :mesera, 'pin', '2222', 'device', 'Tablet',
  'order', jsonb_build_object('tmp', 'sr-solt88', 'kind', 'mesa', 'table_id', :t8, 'label', 'Mesa J'), 'items', jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)))) as s10 \gset
reset role;
select (:'s8'::jsonb ->> 'order_id')::bigint as ok8 \gset
select prueba.ok((:'s7'::jsonb ->> 'order_id')::bigint = :oi and (:'s7'::jsonb ->> 'platos')::int = 1 and (select count(*) from public.pos_items where order_id = :oi) = 2,
  'con su cuenta abierta, los platos van a ella');
select prueba.ok((select table_id = :t7 and status = 'abierta' from public.pos_orders where id = :ok8) and (:'s9'::jsonb ->> 'order_id')::bigint = :ok8
  and (select count(*) from public.pos_items where order_id = :ok8) = 2, 'una cuenta abierta sin internet: la primera comanda la crea y la segunda va a la misma');
select prueba.ok((:'s10'::jsonb ->> 'order_id')::bigint = :oj and (select count(*) from public.pos_items where order_id = :oj) = 1,
  'los mismos clientes abiertos otra vez con internet: lo de la laptop va a esa cuenta');
select prueba.ok(not exists (select 1 from public.pos_reports where data ->> 'clave' in ('sinred-otra-cuenta-solt-com-0004', 'sinred-soltada-solt-com-0004', 'sinred-otra-cuenta-solt-com-0007',
                   'sinred-otra-cuenta-solt-com-0008', 'sinred-otra-cuenta-solt-com-0009', 'sinred-otra-cuenta-solt-com-0010', 'sinred-otra-cuenta-solt-com-0002')),
  'y nada de eso avisa al dueño');

-- Limpieza: se cobra o se anula lo abierto aquí y se borra lo de prueba
delete from public.pos_offline_pendiente where uuid like 'solt-%';
select jsonb_object_agg(x.id::text, (select round(t.total - t.paid, 2) from public.pos_totals(x.id) t)) as faltas
from unnest(array[:oe, :og, :onueva, :oi, :ok8, :oj]::bigint[]) x(id) \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_pay(:caja, '1111', k::bigint, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', v::numeric, 'device', 'Caja')))
from jsonb_each_text(:'faltas'::jsonb) as f(k, v);
select public.pos_cancel(:caja, '1111', :ob, '');
select public.pos_cancel(:caja, '1111', :od, '');
reset role;
delete from public.pos_offline_liberacion where order_id in (:oa, :oc, :oe);
delete from public.pos_reports where data ->> 'clave' like 'sinred-soltada-solt-%' or data ->> 'clave' like 'sinred-otra-cuenta-solt-%' or data ->> 'clave' like 'sinred-liberada-%';
update public.gestion_settings set alert_emails = :'correos0';
select prueba.ok(true, 'TODAS LAS PRUEBAS DE LO QUE SUBE DESPUÉS DE SOLTAR UNA CUENTA PASARON');
