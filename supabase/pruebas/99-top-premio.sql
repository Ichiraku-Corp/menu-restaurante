-- El premio del Top maid del mes (Edgar, 14/12: «quedar en top maid del mes da 20 tokens + 1 item aleatorio + 1 pack
-- aleatorio»; en la encuesta: solo la 1.ª, la 2.ª y la 3.ª siguen con 6 y 3 tokens; el item y el pack por rareza, como en los
-- packs; nunca se pierden):
--   t1 la 1.ª: 20 tokens, 1 potenciador y 1 pack en su mochila (aunque esté llena); la 2.ª +6 y la 3.ª +3, sin más
--   t2 se reparte una sola vez
--   t3 la tablet lo recibe en mis_estado (top_premio.datos) para celebrarlo
--   t4 el potenciador regalado no cuenta como compra de la semana
--   t5 el pack sale por rareza: Tokio, Edo, Dessert o Chef 75 %, Special 20 % e Idol 5 %
--   t6 el potenciador sale de los que van en packs: común o poco común 75 %, raro 20 % y legendario 5 %
--   t7 con los drops apagados, la 1.ª se lleva sus tokens (sin potenciador ni pack)
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
insert into public.pos_kv (key, value) values ('drops', '{"activo": true}'::jsonb)
on conflict (key) do update set value = public.pos_kv.value || '{"activo": true}'::jsonb;
select setseed(0.31);
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Mei Top', 'Maid', false, extensions.crypt('9201', extensions.gen_salt('bf'))),
  ('Nami Top', 'Maid', false, extensions.crypt('9202', extensions.gen_salt('bf'))),
  ('Rin Top', 'Maid', false, extensions.crypt('9203', extensions.gen_salt('bf'))),
  ('Sol Top', 'Maid', false, extensions.crypt('9204', extensions.gen_salt('bf'))),
  ('Luz Top', 'Cajera', true, extensions.crypt('9205', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Mei Top') mei, (select id from public.employees where name = 'Nami Top') nami,
       (select id from public.employees where name = 'Rin Top') rin, (select id from public.employees where name = 'Sol Top') sol,
       (select id from public.employees where name = 'Luz Top') luz, public.mis_hoy() hoy \gset
update public.employees set juega_misiones = false where id not in (:mei, :nami, :rin, :sol, :luz);
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
select (date_trunc('month', :'hoy'::date) - interval '1 month')::date as pm, date_trunc('month', :'hoy'::date)::date as d1 \gset
delete from public.pos_kv where key = 'top_maid';
delete from public.mis_top_premios;
delete from public.mis_pendientes;
-- Las cajas del mes pasado, cerradas (el premio espera a que se cierre la última)
set local session_replication_role = replica;
update public.pos_sessions set status = 'cerrada', closed_by = :luz, closed_at = now() where status = 'abierta';
set local session_replication_role = origin;
-- El mes pasado: Mei 12 puntos de misiones, Nami 9 y Rin 5
insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos) values
  (:mei, :'pm', 1, 'x', 6), (:mei, :'pm'::date + 1, 2, 'x', 6), (:nami, :'pm', 1, 'x', 9), (:rin, :'pm', 1, 'x', 5);
-- La mochila de Mei, llena de más (una pila por cada ingrediente y acabado)
insert into public.drp_cartas (employee_id, item_id, acabado, tercios, origen, estado)
select :mei, i.id, a, 1, 'prueba', 'mochila' from public.drp_items i cross join unnest(array['', 'neon', 'dorado']) a where i.tipo = 'ingrediente';
select public.mis_saldo(:mei) m0, public.mis_saldo(:nami) n0, public.mis_saldo(:rin) r0 \gset

-- ---------------------------------------------------------------- t1) La 1.ª: 20 tokens, 1 potenciador y 1 pack
select public.mis_top_revisar(:'d1');
select (select id from public.mis_top_premios where mes = :'pm' and employee_id = :mei) tmei \gset
select prueba.ok((select string_agg(nombre || ':' || puesto || ':' || puntos, ',' order by puesto) from public.mis_top_premios where mes = :'pm') = 'Mei:1:20,Nami:2:6,Rin:3:3'
  and public.mis_saldo(:mei) = :m0 + 20 and public.mis_saldo(:nami) = :n0 + 6 and public.mis_saldo(:rin) = :r0 + 3,
  't1: la 1.ª gana 20 tokens, la 2.ª 6 y la 3.ª 3');
select prueba.ok(exists (select 1 from public.com_compras c join public.com_catalogo k on k.id = c.comodin_id
                         where c.employee_id = :mei and (c.datos ->> 'top_maid')::bigint = :tmei and c.puntos = 0 and k.en_packs)
  and (select datos -> 'potenciador' ->> 'id' from public.mis_top_premios where id = :tmei)::bigint
      = (select c.id from public.com_compras c where c.employee_id = :mei and (c.datos ->> 'top_maid')::bigint = :tmei),
  't1: la 1.ª se lleva 1 potenciador de los que van en packs, gratis, y queda anotado en su premio');
select prueba.ok((select count(*) from public.drp_cartas c join public.drp_items i on i.id = c.item_id
                  where c.employee_id = :mei and c.origen = 'premio' and c.estado = 'mochila' and i.tipo = 'pack' and i.activo
                    and (c.datos ->> 'top_maid')::bigint = :tmei) = 1
  and (select datos -> 'pack' ->> 'item' from public.mis_top_premios where id = :tmei) like 'pack-%'
  and not ((select datos -> 'pack' ->> 'perdida' from public.mis_top_premios where id = :tmei))::boolean,
  't1: y 1 pack en su mochila, aunque la mochila esté llena (nunca se pierde)');
select prueba.ok((select bool_and(datos = '{}'::jsonb) from public.mis_top_premios where mes = :'pm' and puesto > 1)
  and not exists (select 1 from public.com_compras where employee_id in (:nami, :rin) and datos ? 'top_maid')
  and not exists (select 1 from public.drp_cartas where employee_id in (:nami, :rin) and origen = 'premio'),
  't1: la 2.ª y la 3.ª, solo sus tokens');

-- ---------------------------------------------------------------- t2) Una sola vez
select public.mis_top_revisar(:'d1');
select public.mis_top_revisar(:'d1');
select prueba.ok((select count(*) from public.mis_top_premios where mes = :'pm') = 3 and public.mis_saldo(:mei) = :m0 + 20
  and (select count(*) from public.com_compras where datos ? 'top_maid') = 1 and (select count(*) from public.drp_cartas where origen = 'premio') = 1,
  't2: volver a revisar no repite el premio');

-- ---------------------------------------------------------------- t3) La tablet lo recibe para celebrarlo
select public.mis_estado(:mei, '9201') -> 'top_premio' tp \gset
select prueba.ok((:'tp'::jsonb ->> 'puntos')::int = 20 and (:'tp'::jsonb ->> 'puesto')::int = 1
  and :'tp'::jsonb -> 'datos' -> 'potenciador' ->> 'nombre' is not null and :'tp'::jsonb -> 'datos' -> 'pack' ->> 'nombre' like '% pack',
  't3: mis_estado manda el premio con su potenciador y su pack (' || coalesce(:'tp'::jsonb -> 'datos' -> 'potenciador' ->> 'nombre', '') || ', '
  || coalesce(:'tp'::jsonb -> 'datos' -> 'pack' ->> 'nombre', '') || ')');

-- ---------------------------------------------------------------- t4) El potenciador regalado no cuenta como compra
insert into public.pos_kv (key, value) values ('misiones', '{}'::jsonb) on conflict (key) do nothing;
-- (desde el 16/12 no hay tope por semana: el que queda es el escondido de cada día, «dia»)
update public.pos_kv set value = value || '{"comodines": {"desbloqueo": false, "vitrina": 0, "dia": 1}}'::jsonb where key = 'misiones';
select (select k.id from public.com_catalogo k where k.nivel is not null and public.com_listo(k.efecto) order by k.nivel, k.id limit 1) kx \gset
select public.com_bloqueo(:mei, :'hoy', :kx, 9) b1 \gset
insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta, fuera, datos)
select :mei, k.id, k.efecto, 5, :'hoy', :'hoy'::date + 6, true, '{}'::jsonb from public.com_catalogo k where k.id = :kx;
select public.com_bloqueo(:mei, :'hoy', :kx, 9) b2 \gset
select prueba.ok(:'b1' is distinct from 'dia' and :'b2' = 'dia',
  't4: con el tope del día en 1, el regalo del Top maid no lo gasta (después de comprar uno: «' || :'b2' || '»)');

-- ---------------------------------------------------------------- t5) El pack, por rareza
create temp table packs as select public.drp_pack_azar() p from generate_series(1, 4000);
select prueba.ok(abs((select count(*) from packs x join public.drp_items i on i.id = x.p where i.rareza = 'poco') / 4000.0 - 0.75) < 0.03
  and abs((select count(*) from packs x join public.drp_items i on i.id = x.p where i.rareza = 'raro') / 4000.0 - 0.20) < 0.025
  and abs((select count(*) from packs x join public.drp_items i on i.id = x.p where i.rareza = 'leg') / 4000.0 - 0.05) < 0.015
  and (select count(distinct p) from packs x join public.drp_items i on i.id = x.p where i.rareza = 'poco')
      = (select count(*) from public.drp_items where tipo = 'pack' and activo and rareza = 'poco')
  and not exists (select 1 from packs x where x.p not in (select id from public.drp_items where tipo = 'pack' and activo)),
  't5: el pack sale 75 % uno de los poco comunes (Tokio, Edo, Dessert o Chef), 20 % Special y 5 % Idol (' ||
  (select string_agg(p || ' ' || n, ', ' order by p) from (select p, count(*) n from packs group by p) z) || ')');

-- ---------------------------------------------------------------- t6) El potenciador, por rareza y de los que van en packs
select array_agg(public.drp_potenciador_azar(:sol, '{"prueba": true}'::jsonb) ->> 'rareza') rz from generate_series(1, 3000) \gset
create temp table pots as select unnest(:'rz'::text[]) r;
select prueba.ok(abs((select count(*) from pots where r in ('comun', 'poco')) / 3000.0 - 0.75) < 0.03
  and abs((select count(*) from pots where r = 'raro') / 3000.0 - 0.20) < 0.025
  and abs((select count(*) from pots where r = 'leg') / 3000.0 - 0.05) < 0.015
  and not exists (select 1 from public.com_compras c join public.com_catalogo k on k.id = c.comodin_id where c.employee_id = :sol and not k.en_packs),
  't6: el potenciador sale de los que van en packs: común o poco común 75 %, raro 20 %, legendario 5 % (' ||
  (select string_agg(r || ' ' || n, ', ' order by r) from (select r, count(*) n from pots group by r) z) || ')');

-- ---------------------------------------------------------------- t7) Con los drops apagados, solo los tokens
update public.pos_kv set value = value || '{"activo": false}'::jsonb where key = 'drops';
select prueba.ok(public.drp_premio_top(:nami, 0) is null, 't7: con los drops apagados no hay potenciador ni pack (la 1.ª se lleva sus 20 tokens)');
update public.pos_kv set value = value || '{"activo": true}'::jsonb where key = 'drops';

-- ---------------------------------------------------------------- Permisos: todo es interno
select prueba.ok(not has_function_privilege('authenticated', 'public.drp_premio_top(bigint, bigint)', 'execute')
  and not has_function_privilege('authenticated', 'public.drp_pack_azar()', 'execute')
  and not has_function_privilege('authenticated', 'public.drp_potenciador_azar(bigint, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.drp_premio_top(bigint, bigint)', 'execute'),
  'p: el premio y los sorteos son internos (solo los llama la base)');

rollback;
\echo TODAS LAS PRUEBAS DEL PREMIO DEL TOP MAID PASARON
