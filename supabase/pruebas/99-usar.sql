-- «Usar» (Edgar, 14/12: «se usan desde el inventario, con un botón de usar»; «al activar se consumen y desaparecen apenas se
-- cumple el efecto»; en la encuesta: los 12 de un solo uso, ocupan 1 espacio de la mochila, la Agenda y la Carta del menú
-- valen al día siguiente):
--   1  la Campana comprada espera en la mochila: ocupa 1 espacio, no vence y no hace efecto; la tablet recibe «espera»
--   2  no se compra otra igual mientras espera; «Usar» la activa (sin espacio de potenciador) y en la próxima misión triplica y
--      desaparece
--   3  el Cupcake y el Pin no piden nada al comprarlos: se elige al usarlos y se gastan ahí mismo (salen de la mochila)
--   4  la Carta del menú que espera no ofrece misiones; usada, vale mañana
--   5  la Galleta usada da su misión hoy y se gasta al cumplirla (la misión sigue en «Hoy»)
--   6  con la mochila llena no se compra; usar uno que se gasta al momento hace lugar
--   7  solo con su PIN y solo lo suyo; lo que va en un espacio de potenciador no se «usa»
--   8  sin drops (sin mochila), como antes: se usan al comprarlos
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
grant usage on schema prueba to anon, authenticated;
grant execute on all functions in schema prueba to anon, authenticated;
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
update public.pos_orders set status = 'anulada' where status = 'abierta';
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Kai US', 'Maid', false, extensions.crypt('9811', extensions.gen_salt('bf'))),
  ('Nami US', 'Maid', false, extensions.crypt('9812', extensions.gen_salt('bf'))),
  ('Sol US', 'Maid', false, extensions.crypt('9813', extensions.gen_salt('bf'))),
  ('Rin US', 'Maid', false, extensions.crypt('9814', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Kai US') kai, (select id from public.employees where name = 'Nami US') nami,
       (select id from public.employees where name = 'Sol US') sol, (select id from public.employees where name = 'Rin US') rin, public.mis_hoy() hoy \gset
insert into public.mis_puntos (employee_id, delta, motivo) select e, 300, 'prueba' from unnest(array[:kai, :nami, :sol, :rin]::bigint[]) e;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
-- Los drops prendidos con una mochila de 4 espacios (sin los 2 por nivel)
insert into public.pos_kv (key, value) values ('drops', '{"activo": true, "mochila": {"base": 4, "por_nivel": 0}, "fichas": {"chance": 0}}'::jsonb)
on conflict (key) do update set value = excluded.value;
insert into public.pos_kv (key, value) values ('misiones', '{}'::jsonb) on conflict (key) do nothing;
-- Todo a la venta (sin sorteo ni desbloqueo por recetas ni «uno por semana»), 20 por semana
update public.pos_kv set value = (value - 'sin_mesas') || '{"comodines": {"vitrina": 0, "semana": 20, "uno_semana": [], "duelo_hasta": 24, "desbloqueo": false}}'::jsonb
where key = 'misiones';
-- (los de un solo uso se abren en niveles distintos: aquí todos en el 0, para poder comprarlos)
update public.com_catalogo set nivel = 0 where public.com_se_usa(efecto);
create function pg_temp.llenar(p_emp bigint, p_n int) returns void language sql as $$
  insert into public.drp_cartas (employee_id, item_id, origen, visto)
  select p_emp, i.id, 'mesa', true from (select id from public.drp_items where tipo = 'ingrediente' order by id limit p_n) i $$;
create function pg_temp.activo(p_emp bigint, p_compra bigint) returns jsonb language sql as $$
  select x from jsonb_array_elements(public.com_estado(p_emp, public.mis_hoy(), 0) -> 'activos') x where (x ->> 'id')::bigint = p_compra $$;

-- 1) La Campana comprada espera en la mochila
set role authenticated;
select public.com_comprar(:kai, '9811', 3) c1 \gset
reset role;
select (:'c1'::jsonb ->> 'id')::bigint c1id \gset
select prueba.ok((:'c1'::jsonb ->> 'guardado')::boolean and :'c1'::jsonb ->> 'mensaje' = 'Quedó en tu mochila: tócalo y dale a «Usar» cuando quieras'
  and (select fuera and not usado and hasta = public.com_sin_fin() from public.com_compras where id = :c1id)
  and public.drp_pilas(:kai) = 1 and public.com_ocupados(:kai, :'hoy') = 0
  and not exists (select 1 from public.com_activas(:kai, :'hoy') where efecto = 'x3_proxima')
  and not (public.com_efecto(:kai, :'hoy', 1) ->> 'campanita')::boolean,
  '1: la Campana comprada espera en la mochila: ocupa 1 espacio, no vence y no hace efecto todavía');
select prueba.ok((pg_temp.activo(:kai, :c1id) ->> 'espera')::boolean and pg_temp.activo(:kai, :c1id) ->> 'texto' like 'Triplica los tokens%'
  and (pg_temp.activo(:kai, :c1id) -> 'elige') = 'null'::jsonb,
  '1: la tablet la recibe con «espera» y lo que hace (y sin nada que elegir)');

-- 2) No se compra otra igual; «Usar» la activa y en la próxima misión triplica y desaparece
select prueba.falla(format('select public.com_comprar(%s, %L, 3)', :kai, '9811'), 'Ya lo tienes en tu mochila: úsalo primero',
  '2: no se compra otra Campana mientras la otra espera en la mochila');
set role authenticated;
select public.com_usar(:kai, '9811', :c1id) u1 \gset
reset role;
select prueba.ok(:'u1'::jsonb ->> 'mensaje' = 'Activo: triplica tu próxima misión' and not (:'u1'::jsonb ->> 'gastado')::boolean
  and (select not fuera and not usado and desde = :'hoy'::date and hasta = public.com_sin_fin() from public.com_compras where id = :c1id)
  and exists (select 1 from public.com_activas(:kai, :'hoy') where efecto = 'x3_proxima')
  and public.com_ocupados(:kai, :'hoy') = 0 and public.drp_pilas(:kai) = 1 and not (pg_temp.activo(:kai, :c1id) ->> 'espera')::boolean,
  '2: «Usar» la activa sin ocupar un espacio de potenciador; sigue en la mochila (con «activo») hasta hacer efecto');
select prueba.falla(format('select public.com_usar(%s, %L, %s)', :kai, '9811', :c1id), 'ya está activo', '2: no se usa dos veces');
select prueba.falla(format('select public.com_comprar(%s, %L, 3)', :kai, '9811'), 'Ya tienes este potenciador activo',
  '2: tampoco se compra otra mientras está activa');
insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos) values (:kai, :'hoy', 1, 'Prueba US', 2) returning id as lg \gset
select public.com_premiar(:kai, :'hoy', 1, 2, :lg) \g /dev/null
select prueba.ok((select usado from public.com_compras where id = :c1id) and public.drp_pilas(:kai) = 0
  and (select extra from public.mis_logros where id = :lg) = 4 and pg_temp.activo(:kai, :c1id) is null,
  '2: en la próxima misión triplica (2 → 6 tokens) y desaparece de la mochila');

-- 3) El Cupcake y el Pin: se elige al usarlos y se gastan ahí mismo
set role authenticated;
select public.com_comprar(:kai, '9811', 22) c2, public.com_comprar(:kai, '9811', 30) c3 \gset
reset role;
select (:'c2'::jsonb ->> 'id')::bigint c2id, (:'c3'::jsonb ->> 'id')::bigint c3id, public.mis_saldo(:nami) nami0 \gset
select prueba.ok((select bool_and(fuera and not usado) from public.com_compras where id in (:c2id, :c3id))
  and public.mis_saldo(:nami) = :nami0 and public.drp_pilas(:kai) = 2
  and pg_temp.activo(:kai, :c2id) ->> 'elige' = 'companera' and pg_temp.activo(:kai, :c3id) ->> 'elige' = 'insignia'
  and (select x -> 'elige' from jsonb_array_elements(public.com_estado(:kai, :'hoy', 0) -> 'catalogo') x where (x ->> 'id')::int = 22) = 'null'::jsonb,
  '3: el Cupcake y el Pin no piden nada al comprarlos: esperan en la mochila y la tablet sabe qué se elige al usarlos');
select prueba.falla(format('select public.com_usar(%s, %L, %s)', :kai, '9811', :c2id), 'Elige a una compañera', '3: el Cupcake pide a quién');
select prueba.falla(format('select public.com_usar(%s, %L, %s, %L)', :kai, '9811', :c3id, '{"insignia": "dragon"}'), 'Elige tu insignia',
  '3: el Pin pide una de las 3 insignias');
set role authenticated;
select public.com_usar(:kai, '9811', :c2id, jsonb_build_object('para', :nami)) u2,
       public.com_usar(:kai, '9811', :c3id, '{"insignia": "ramen"}') u3 \gset
reset role;
select prueba.ok(public.mis_saldo(:nami) = :nami0 + 3 and (:'u2'::jsonb ->> 'gastado')::boolean and (:'u3'::jsonb ->> 'gastado')::boolean
  and :'u2'::jsonb ->> 'mensaje' = 'Le regalaste 3 tokens a Nami' and public.com_estado(:kai, :'hoy', 0) -> 'insignias' = '["ramen"]'::jsonb
  and public.drp_pilas(:kai) = 0 and pg_temp.activo(:kai, :c2id) is null and pg_temp.activo(:kai, :c3id) is null,
  '3: al usarlos, el Cupcake regala 3 tokens a Nami y el Pin da la insignia; los dos se gastan y salen de la mochila');

-- 4) La Carta del menú: esperando no ofrece misiones; usada, vale mañana
set role authenticated;
select public.com_comprar(:sol, '9813', 12) c4 \gset
reset role;
select (:'c4'::jsonb ->> 'id')::bigint c4id \gset
select prueba.ok(jsonb_typeof(public.com_estado(:sol, :'hoy', 0) -> 'mapa') = 'null',
  '4: la Carta del menú que espera en la mochila no ofrece elegir misión');
select prueba.falla(format('select public.com_elegir_mapa(%s, %L, %s, null)', :sol, '9813', :c4id), 'ya no vale',
  '4: ni se puede elegir con ella antes de usarla');
set role authenticated;
select public.com_usar(:sol, '9813', :c4id) u4 \gset
reset role;
select prueba.ok(:'u4'::jsonb ->> 'mensaje' = 'Activo: vale para mañana'
  and (select desde = :'hoy'::date + 1 and hasta = :'hoy'::date + 1 and not fuera from public.com_compras where id = :c4id)
  and jsonb_typeof(public.com_estado(:sol, :'hoy'::date + 1, 0) -> 'mapa') = 'object'
  and (pg_temp.activo(:sol, :c4id) ->> 'empieza')::boolean,
  '4: usada, la Carta del menú vale mañana (Edgar eligió «al día siguiente»): ese día ofrece elegir la misión');

-- 5) La Galleta: usada, da su misión hoy; al cumplirla se gasta y la misión queda
set role authenticated;
select public.com_comprar(:sol, '9813', 10) c5 \gset
reset role;
select (:'c5'::jsonb ->> 'id')::bigint c5id \gset
select prueba.ok(not exists (select 1 from public.mis_personal where employee_id = :sol and fecha = :'hoy' and slot = 15),
  '5: la Galleta en la mochila todavía no da su misión');
set role authenticated;
select public.com_usar(:sol, '9813', :c5id) u5 \gset
reset role;
select prueba.ok(:'u5'::jsonb ->> 'mensaje' = 'Ya tienes tu misión extra de hoy'
  and exists (select 1 from public.mis_personal where employee_id = :sol and fecha = :'hoy' and slot = 15 and compra_id = :c5id),
  '5: usada, la Galleta da su misión extra de hoy');
insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos) values (:sol, :'hoy', 15, 'Prueba galleta', 3);
select public.com_gastar_mision(:sol, :'hoy', 15) \g /dev/null
select prueba.ok((select usado from public.com_compras where id = :c5id) and pg_temp.activo(:sol, :c5id) is null
  and exists (select 1 from public.com_misiones(:sol, :'hoy') where slot = 15),
  '5: al cumplir su misión, la Galleta se gasta y sale de la mochila; la misión sigue en «Hoy»');

-- 6) Mochila llena: no se compra; usar uno que se gasta al momento hace lugar
select pg_temp.llenar(:rin, 3);
set role authenticated;
select public.com_comprar(:rin, '9814', 30) c6 \gset
reset role;
select (:'c6'::jsonb ->> 'id')::bigint c6id \gset
select prueba.ok(public.drp_pilas(:rin) = 4 and public.com_mochila(:rin) = 'llena'
  and (select x ->> 'bloqueo' from jsonb_array_elements(public.com_estado(:rin, :'hoy', 0) -> 'catalogo') x where (x ->> 'id')::int = 20) = 'mochila',
  '6: con el Pin, la mochila de Rin quedó llena (4 de 4): la máquina marca el Espejito como «sin lugar»');
select prueba.falla(format('select public.com_comprar(%s, %L, 20)', :rin, '9814'), 'Tu mochila está llena', '6: con la mochila llena no se compra');
set role authenticated;
select public.com_usar(:rin, '9814', :c6id, '{"insignia": "estrella"}') \g /dev/null
select public.com_comprar(:rin, '9814', 20) c7 \gset
reset role;
select prueba.ok((:'c7'::jsonb ->> 'guardado')::boolean and public.drp_pilas(:rin) = 4,
  '6: usar el Pin hizo lugar y el Espejito entra a la mochila');

-- 7) Solo con su PIN y solo lo suyo; lo del espacio de potenciador no se «usa»
select prueba.falla(format('select public.com_usar(%s, %L, %s)', :rin, '0000', (:'c7'::jsonb ->> 'id')), 'PIN', '7: sin su PIN no se usa');
select prueba.falla(format('select public.com_usar(%s, %L, %s)', :kai, '9811', (:'c7'::jsonb ->> 'id')), 'ya no está en tu mochila',
  '7: una maid no usa lo de otra');
set role authenticated;
select public.com_comprar(:kai, '9811', 32) c8 \gset
reset role;
select prueba.falla(format('select public.com_usar(%s, %L, %s)', :kai, '9811', (:'c8'::jsonb ->> 'id')), 'espacio de potenciador',
  '7: el Gato de la suerte (va en un espacio de potenciador) no se «usa»: se pone');

-- 8) Sin drops, como antes: se usa al comprarlo
update public.pos_kv set value = value || '{"activo": false}'::jsonb where key = 'drops';
set role authenticated;
select public.com_comprar(:nami, '9812', 19) c9 \gset
reset role;
select prueba.ok(not (:'c9'::jsonb ->> 'guardado')::boolean
  and (select not fuera and hasta = public.com_sin_fin() from public.com_compras where id = (:'c9'::jsonb ->> 'id')::bigint)
  and exists (select 1 from public.com_activas(:nami, :'hoy') where efecto = 'ficha_dorada'),
  '8: sin drops (sin mochila), el Omamori queda activo al comprarlo, como antes');

rollback;
select 'TODAS LAS PRUEBAS DE «USAR» PASARON' as resultado;
