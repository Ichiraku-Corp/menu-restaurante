-- Parte 9 · precios de venta (Edgar, 13/12): todo se vende a la mitad de lo que cuesta en la tienda, redondeado hacia arriba;
-- las fichas de póker, a 1 token; las páginas y los platos, como antes; sin tope semanal; y los potenciadores de los espacios
-- también se venden.
--   p  los precios: ingredientes por rareza, packs y fichas; lo que dice la tienda (drp_precios); las páginas, igual
--   v  vender: un común da 1 token entero, un raro 4, un legendario 13; un pack, la mitad de su precio; una ficha, 1 (la negra
--      que ya empezó, no); sin tope: se vende más de 15 tokens en la semana
--   g  Gestión cambia lo que cuesta y la venta sale sola (también la de las cartas que ya están en las mochilas)
--   o  los potenciadores: la mitad de su precio, hacia arriba; salen de los espacios y suman los tokens; puesto y con mesa
--      abierta, no; guardado, sí; la Foto de equipo no se vende; drp_estado dice en cuánto
--   s  permisos
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
grant usage on schema prueba to anon, authenticated;
grant execute on all functions in schema prueba to anon, authenticated;
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala'), ('dueno@prueba.test', 'dueño') on conflict do nothing;
update public.pos_orders set status = 'anulada' where status = 'abierta';
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Rin Venta', 'Maid', false, extensions.crypt('9701', extensions.gen_salt('bf'))),
  ('Kai Venta', 'Maid', false, extensions.crypt('9702', extensions.gen_salt('bf'))),
  ('Zoe Venta', 'Caja', true, extensions.crypt('9703', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Rin Venta') rin, (select id from public.employees where name = 'Kai Venta') kai,
       (select id from public.employees where name = 'Zoe Venta') zoe, public.mis_hoy() hoy \gset
insert into public.pos_sessions (opened_by) select :zoe where not exists (select 1 from public.pos_sessions where status = 'abierta');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
insert into public.pos_kv (key, value) values ('drops', '{"activo": true, "mochila": {"base": 200}}'::jsonb)
on conflict (key) do update set value = '{"activo": true, "mochila": {"base": 200}}'::jsonb;
insert into public.pos_kv (key, value) values ('misiones', '{}'::jsonb) on conflict (key) do nothing;
update public.pos_kv set value = value - 'sin_mesas' where key = 'misiones';
-- Una carta en la mochila de Rin
create function pg_temp.carta(p_item text) returns bigint language sql as $$
  select (public.drp_dar((select id from public.employees where name = 'Rin Venta'), p_item, '', 'prueba', null) ->> 'id')::bigint $$;

-- ---------------------------------------------------------------- p Los precios
select prueba.ok((select string_agg(rareza || ':' || precio || ':' || tercios, ' ' order by array_position(array['comun', 'poco', 'raro', 'leg'], rareza))
                  from (select distinct rareza, precio, tercios from public.drp_items where tipo = 'ingrediente') z) = 'comun:2:3 poco:3:6 raro:8:12 leg:25:39'
  and (select string_agg(id || ':' || precio || ':' || tercios, ' ' order by orden) from public.drp_items where tipo = 'pack')
      = 'pack-tokio:15:24 pack-dessert:15:24 pack-edo:15:24 pack-chef:20:21 pack-special:25:21 pack-idol:30:30'
  and (select bool_and(tercios = 3) from public.drp_items where tipo = 'ficha')
  and public.drp_precios() -> 'vende' = '{"comun": 3, "poco": 6, "raro": 12, "leg": 39}'::jsonb
  and (public.drp_ajustes() ->> 'tope_semana')::int = 0,
  'p: el común cuesta 2 y el poco común 3 (Edgar); se vende a la mitad, hacia arriba: común 1, poco común 2, raro 4, legendario 13; los packs Tokio, Dessert y Edo 8 y (Parte 10) Chef 7, Special 7 e Idol 10; las fichas 1; sin tope');
select prueba.ok((select min(tercios) || '-' || max(tercios) from public.drp_items where tipo = 'receta') = '3-9'
  and (select bool_and(tercios = 0) from public.drp_items where tipo = 'plato'),
  'p: las páginas valen lo de antes (1 a 3 tokens) y los platos, lo que les da su receta al cocinarlos');

-- ---------------------------------------------------------------- v Vender
select pg_temp.carta('fideos') c1, pg_temp.carta('caldo') c2, pg_temp.carta('chashu') c3, pg_temp.carta('caldo-eterno') c4,
       pg_temp.carta('pack-tokio') c5, pg_temp.carta('pack-idol') c6, pg_temp.carta('ficha-roja') c7, pg_temp.carta('ficha-negra') c8 \gset
select prueba.ok((select string_agg(tercios::text, ' ' order by id) from public.drp_cartas where id in (:c1, :c2, :c3, :c4, :c5, :c6, :c7, :c8)) = '3 6 12 39 24 30 3 3',
  'v: las cartas nuevas traen su valor: fideos 1, caldo 2, chashu 4, caldo eterno 13, Tokio pack 8, Idol pack 10 (Parte 10) y las fichas 1');
select public.mis_saldo(:rin) s0 \gset
set role authenticated;
select public.drp_vender(:rin, '9701', :c1) v1 \gset
select public.drp_vender(:rin, '9701', :c3) v3 \gset
select public.drp_vender(:rin, '9701', :c4) v4 \gset
select public.drp_vender(:rin, '9701', :c5) v5 \gset
select public.drp_vender(:rin, '9701', :c6) v6 \gset
select public.drp_vender(:rin, '9701', :c7) v7 \gset
reset role;
select prueba.ok((:'v1'::jsonb ->> 'ganados')::int = 1 and (:'v3'::jsonb ->> 'ganados')::int = 4 and (:'v4'::jsonb ->> 'ganados')::int = 13
  and (:'v5'::jsonb ->> 'ganados')::int = 8 and (:'v6'::jsonb ->> 'ganados')::int = 10 and (:'v7'::jsonb ->> 'ganados')::int = 1
  and (:'v7'::jsonb ->> 'guardado')::int = 0 and public.mis_saldo(:rin) = :s0 + 37,
  'v: se cobra en tokens enteros: común 1, raro 4, legendario 13, Tokio pack 8, Idol pack 10 (Parte 10) y ficha roja 1');
select prueba.ok(not (:'v7'::jsonb ->> 'cerrada')::boolean and (:'v7'::jsonb ->> 'tope')::int = 0 and (:'v7'::jsonb ->> 'semana')::int = 111,
  'v: sin tope: vendió 37 tokens en la semana y puede seguir vendiendo');
insert into public.jgo_partidas (employee_id, juego, apuesta, resultado, estado) values (:rin, 'blackjack', 'ficha', jsonb_build_object('ficha', :c8), 'terminada');
set role authenticated;
select prueba.falla(format('select public.drp_vender(%s, %L, %s)', :rin, '9701', :c8), 'Esta ficha ya empezó', 'v: la ficha negra que ya empezó no se vende: se juegan sus manos');
select public.drp_vender(:rin, '9701', :c2) v2 \gset
reset role;
select prueba.ok((:'v2'::jsonb ->> 'ganados')::int = 2, 'v: el poco común (caldo, cuesta 3) se vende en 2 tokens');

-- ---------------------------------------------------------------- g Gestión
select pg_temp.carta('fideos') c9 \gset
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false) \gset x_
select public.gestion_drops_precios('{"vende": {"comun": 300}, "cuesta": {"comun": 3}, "packs": [{"id": "pack-tokio", "precio": 21}]}'::jsonb) gp \gset
select prueba.ok((:'gp'::jsonb -> 'vende' ->> 'comun')::int = 6 and (select tercios from public.drp_items where id = 'fideos') = 6
  and (select tercios from public.drp_items where id = 'pack-tokio') = 33 and (select tercios from public.drp_cartas where id = :c9) = 6,
  'g: Gestión cambia lo que cuesta (común 3, Tokio pack 21) y la venta sale sola (2 y 11 tokens), también la de las cartas que ya están en la mochila; «vende» no se usa');
select public.gestion_drops_precios('{"cuesta": {"comun": 2}, "packs": [{"id": "pack-tokio", "precio": 15}]}'::jsonb) is not null;
select prueba.ok((select tercios from public.drp_items where id = 'fideos') = 3 and (select tercios from public.drp_cartas where id = :c9) = 3,
  'g: y vuelve: el común cuesta 2 y se vende en 1');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_

-- ---------------------------------------------------------------- o Los potenciadores
insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta, fuera) values
  (:rin, 56, 'bt_sol', 15, :'hoy', public.com_sin_fin(), false),
  (:rin, 45, 'bt_par', 0, :'hoy', public.com_sin_fin(), true),
  (:rin, 53, 'bt_rey', 0, :'hoy', public.com_sin_fin(), true),
  (:rin, 21, 'bandera', 1, :'hoy', :'hoy', false);
select (select id from public.com_compras where employee_id = :rin and comodin_id = 56) o_sol, (select id from public.com_compras where employee_id = :rin and comodin_id = 45) o_par,
       (select id from public.com_compras where employee_id = :rin and comodin_id = 53) o_rey, (select id from public.com_compras where employee_id = :rin and comodin_id = 21) o_foto \gset
set role authenticated;
select public.drp_estado(:rin, '9701') e0 \gset
reset role;
select prueba.ok((select jsonb_object_agg(o ->> 'comodin', o -> 'venta') from jsonb_array_elements(:'e0'::jsonb -> 'bolso' -> 'objetos') o) @> '{"56": 8, "45": 4, "53": 6}'::jsonb
  and not (:'e0'::jsonb -> 'semana' ->> 'cerrada')::boolean,
  'o: la tablet sabe en cuánto se vende cada potenciador (la mitad, hacia arriba: El sol 8, Par 4, El rey 6) y que la semana no se cierra');
insert into public.pos_orders (kind, label, status, opened_by) values ('mesa', 'Rin abierta', 'abierta', :rin) returning id as orin \gset
select public.mis_saldo(:rin) s1 \gset
set role authenticated;
select prueba.falla(format('select public.drp_vender_objeto(%s, %L, %s)', :rin, '9701', :o_sol),
  'con mesas abiertas no se cambian los potenciadores puestos', 'o: con una mesa propia abierta, uno puesto no se vende');
select public.drp_vender_objeto(:rin, '9701', :o_par) w1 \gset
reset role;
select prueba.ok((:'w1'::jsonb ->> 'ganados')::int = 4 and public.mis_saldo(:rin) = :s1 + 4
  and (select usado and (datos ->> 'venta')::int = 4 from public.com_compras where id = :o_par)
  and exists (select 1 from public.mis_puntos where employee_id = :rin and motivo = 'com_venta' and ref_id = :o_par and delta = 4),
  'o: uno guardado sí se vende con la mesa abierta: el Par (7) da 4 tokens y sale de los espacios');
update public.pos_orders set status = 'anulada' where id = :orin;
set role authenticated;
select public.drp_vender_objeto(:rin, '9701', :o_sol) w2 \gset
select public.drp_vender_objeto(:rin, '9701', :o_rey) w3 \gset
select prueba.falla(format('select public.drp_vender_objeto(%s, %L, %s)', :rin, '9701', :o_foto), 'Ese potenciador no se vende', 'o: la Foto de equipo no se vende');
select prueba.falla(format('select public.drp_vender_objeto(%s, %L, %s)', :rin, '9701', :o_sol), 'ya no está en tus espacios', 'o: el que ya vendió no se vende dos veces');
select prueba.falla(format('select public.drp_vender_objeto(%s, %L, %s)', :kai, '9702', :o_rey), 'ya no está en tus espacios', 'o: otra maid no vende los potenciadores de Rin');
select prueba.falla(format('select public.drp_vender_objeto(%s, %L, %s)', :rin, '0000', :o_foto), 'PIN', 'o: sin el PIN correcto no se vende');
select public.drp_estado(:rin, '9701') e1 \gset
reset role;
select prueba.ok((:'w2'::jsonb ->> 'ganados')::int = 8 and (:'w3'::jsonb ->> 'ganados')::int = 6 and public.mis_saldo(:rin) = :s1 + 18
  and (select array_agg((o ->> 'comodin')::int order by (o ->> 'comodin')::int) from jsonb_array_elements(:'e1'::jsonb -> 'bolso' -> 'objetos') o) = array[21],
  'o: sin mesas abiertas, El sol (15) da 8 y El rey (12) da 6 aunque salió gratis; en los espacios queda solo la Foto de equipo');

-- ---------------------------------------------------------------- s Permisos
select prueba.ok(has_function_privilege('authenticated', 'public.drp_vender_objeto(bigint,text,bigint)', 'execute')
  and not has_function_privilege('anon', 'public.drp_vender_objeto(bigint,text,bigint)', 'execute'),
  's: la tablet vende potenciadores con el PIN; sin sesión, no');

reset role;
select set_config('request.jwt.claims', '', false) \gset x_
rollback;
\echo TODAS LAS PRUEBAS DE LOS PRECIOS DE VENTA DE LA PARTE 9 PASARON
