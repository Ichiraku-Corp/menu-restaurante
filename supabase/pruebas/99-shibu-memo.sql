-- Panel de Shibu más rápido (Edgar, 6/12: tardaba 0,9 s y a veces 8). Dentro de mis_estado la vitrina de la semana, el
-- costo y los puntos de cada premio y las estrellas se calculan una vez por llamada (mis_memo). Lo que muestra es lo mismo,
-- cada llamada calcula con lo de ese momento y afuera de mis_estado no queda nada guardado. Todo se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
-- La máquina de toda la semana, como antes (drops 9/12: la expendedora muestra 3 premios por día; eso se prueba en 99-drops.sql)
insert into public.pos_kv (key, value) values ('misiones', '{"tienda_por_dia": 0}'::jsonb)
on conflict (key) do update set value = public.pos_kv.value || '{"tienda_por_dia": 0}'::jsonb;
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Maid Memo', 'Maid nivel 1', false, extensions.crypt('5151', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Maid Memo') maid, public.mis_hoy() hoy \gset
-- Un premio fijo de la máquina (siempre está)
select v.item_id as item from public.tienda_vitrina(:'hoy'::date) v order by v.ventana <> 'fija', v.item_id limit 1 \gset

-- 1) Afuera de mis_estado la memoria no guarda nada y cada función calcula como siempre
select public.mis_memo_poner('prueba', '1'::jsonb) \g /dev/null
select prueba.ok(public.mis_memo('prueba') is null and coalesce(current_setting('ichiraku.mis_memo', true), '') = '',
  'afuera de mis_estado la memoria no guarda nada');

-- 2) Dentro de una llamada (ichiraku.mis_cache = '1') los puntos de un premio se calculan una vez, y afuera con lo de ahora
select set_config('ichiraku.mis_cache', '1', true), set_config('ichiraku.mis_memo', '', true) \g /dev/null
select public.tienda_puntos(:item) as p1, (select count(*) from public.tienda_rota_orden(:'hoy'::date)) as rotan \gset
update public.tienda_items set dish_id = null, puntos = 77 where id = :item;
select prueba.ok(public.tienda_puntos(:item) = :p1 and public.mis_memo('puntos|' || :item) is not null
  and public.mis_memo('rota|' || :'hoy') is not null and (select count(*) from public.tienda_rota_orden(:'hoy'::date)) = :rotan,
  'dentro de una llamada, los puntos de un premio y la vitrina de la semana se calculan una sola vez');
select set_config('ichiraku.mis_cache', '', true), set_config('ichiraku.mis_memo', '', true) \g /dev/null
select prueba.ok(public.tienda_puntos(:item) = 77, 'afuera de la llamada, los puntos salen de lo que hay ahora');

-- 3) El panel muestra lo mismo que calculan las funciones solas, y la llamada siguiente ve los cambios
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.mis_estado(:maid, '5151') as est \gset
reset role;
select coalesce(jsonb_agg(jsonb_build_object('id', v.item_id, 'puntos', public.tienda_puntos(v.item_id)) order by v.item_id), '[]'::jsonb) as solas
from public.tienda_vitrina(:'hoy'::date) v \gset
select prueba.ok((select coalesce(jsonb_agg(jsonb_build_object('id', (x ->> 'id')::bigint, 'puntos', (x ->> 'puntos')::int) order by (x ->> 'id')::bigint), '[]'::jsonb)
                  from jsonb_array_elements(:'est'::jsonb -> 'tienda') x where not coalesce((x ->> 'extra')::boolean, false)) = :'solas'::jsonb
  and (:'est'::jsonb -> 'estrellas' ->> 'total')::int = (public.mis_estrellas(:maid, :'hoy'::date) ->> 'total')::int,
  'el panel muestra los mismos premios, puntos y estrellas que las funciones solas');
update public.tienda_items set puntos = 55 where id = :item;
set role authenticated;
select public.mis_estado(:maid, '5151') as est2 \gset
reset role;
select prueba.ok((select (x ->> 'puntos')::int from jsonb_array_elements(:'est2'::jsonb -> 'tienda') x where (x ->> 'id')::bigint = :item limit 1) = 55,
  'dos llamadas en la misma transacción: la segunda ve el cambio de puntos (cada llamada empieza con la memoria vacía)');
select prueba.ok(coalesce(current_setting('ichiraku.mis_memo', true), '') = '' and coalesce(current_setting('ichiraku.mis_cache', true), '') = '',
  'al terminar mis_estado la memoria queda vacía y apagada');

-- 4) Nadie la llama desde afuera
select prueba.ok(not has_function_privilege('anon', 'public.mis_memo(text)', 'execute')
  and not has_function_privilege('authenticated', 'public.mis_memo(text)', 'execute')
  and not has_function_privilege('anon', 'public.mis_memo_poner(text, jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.mis_memo_poner(text, jsonb)', 'execute'),
  'la memoria del panel no se puede llamar desde las tablets ni desde afuera');

rollback;
\echo TODAS LAS PRUEBAS DE LA MEMORIA DEL PANEL DE SHIBU PASARON
