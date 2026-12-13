-- Parte 4 del plan (Edgar, 12–13/12): las fichas de póker y los juegos con ficha.
--   f1 cada mesa cobrada tiene una tirada aparte de ficha (15 %), de color al azar, aunque la mesa no suelte botín
--   f2 la tragaperras con la ficha amarilla: la tabla «más tokens», los carretes y el premio
--   f3 cada premio: tokens, ingredientes, receta, pack y potenciador (al bolso, o afuera si está lleno)
--   f4 la ruleta con la ficha roja: 12 casillas, 5 de Shibu
--   f5 el blackjack con la ficha negra: 3 manos, ganar +2, blackjack +3, el empate no devuelve nada y no gasta el Omamori;
--      la ficha se queda en la mochila (con las manos que lleva) hasta que se reparte la 3.ª
--   f6 las reglas: una ficha se usa una vez, solo la dueña, sin mesas abiertas, con los juegos encendidos y con espacio
--   f7 si se anula la mesa, la ficha sale de la mochila; Gestión cambia la chance; permisos
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
select setseed(0.44);
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
update public.pos_orders set status = 'anulada' where status = 'abierta';
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Mei Fichas', 'Maid', false, extensions.crypt('9401', extensions.gen_salt('bf'))),
  ('Nami Fichas', 'Maid', false, extensions.crypt('9402', extensions.gen_salt('bf'))),
  ('Caja Fichas', 'Caja', true, extensions.crypt('9403', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Mei Fichas') mei, (select id from public.employees where name = 'Nami Fichas') nami,
       (select id from public.employees where name = 'Caja Fichas') caja, public.mis_hoy() hoy \gset
insert into public.pos_sessions (opened_by) select :caja where not exists (select 1 from public.pos_sessions where status = 'abierta');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
-- Sin botín (0 % por punto) y ficha segura: lo que cae es solo la ficha
insert into public.pos_kv (key, value) values ('drops', '{"botin": {"por_punto": 0, "tope": 100}, "mochila": {"base": 200}, "fichas": {"chance": 100}}'::jsonb)
on conflict (key) do update set value = '{"botin": {"por_punto": 0, "tope": 100}, "mochila": {"base": 200}, "fichas": {"chance": 100}}'::jsonb;
create function pg_temp.mesa(p_emp bigint, p_label text) returns bigint language plpgsql as $$
declare o bigint;
begin
  insert into public.pos_orders (kind, label, status, opened_by, table_id)
  values ('mesa', p_label, 'abierta', p_emp, (select t.id from public.pos_tables t where t.area = 'Tokio' order by t.number limit 1)) returning id into o;
  insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status, created_by)
  select o, d.id, d.name, 1, 12, 'enviado', p_emp from public.dishes d join public.categories c on c.id = d.category_id where c.name = 'Ramen' order by d.id limit 1;
  update public.pos_orders set status = 'cobrada', closed_by = p_emp, closed_at = now() where id = o;
  return o;
end $$;

-- ---------------------------------------------------------------- f1 La ficha en la mesa
select pg_temp.mesa(:mei, 'Fichas 1') as o1 \gset
select prueba.ok((select chance = 0 and n = 0 and jsonb_array_length(resultado) = 1 and resultado -> 0 ->> 'tipo' = 'ficha' and avisado
                  from public.drp_tiradas where order_id = :o1 and motivo = 'mesa')
  and (select count(*) = 1 and bool_and(c.item_id in ('ficha-roja', 'ficha-negra', 'ficha-amarilla') and c.estado = 'mochila' and c.origen = 'mesa'
                                        and c.tirada_id is not null)
       from public.drp_cartas c where c.order_id = :o1 and c.employee_id = :mei),
  'f1: una mesa sin botín igual tira la ficha: cae una (roja, negra o amarilla) en la mochila de quien abrió la mesa');
select prueba.ok(exists (select 1 from jsonb_array_elements(public.drp_tablet(:mei) -> 'nuevos') x where x ->> 'tipo' = 'ficha' and (x ->> 'order_id')::bigint = :o1)
  and (select jsonb_array_length(public.drp_tablet(:mei) -> 'sin_botin') = 0),
  'f1: la tablet la anuncia como cualquier drop (y no dice «sin botín esta vez»)');
select prueba.ok((select bool_and(x ->> 'tipo' <> 'ficha' or x ->> 'item' like 'ficha-%') from jsonb_array_elements(public.drp_mochila(:mei)) x)
  and exists (select 1 from jsonb_array_elements(public.drp_mochila(:mei)) x where x ->> 'tipo' = 'ficha' and x ->> 'nombre' like 'Ficha %'),
  'f1: en la mochila se ve como «Ficha …», de tipo ficha');
-- Los 3 colores salen parejos (1 de cada 3)
update public.pos_kv set value = value || '{"tope_tiradas_dia": 200}'::jsonb where key = 'drops';
-- (solo las de las mesas: con 90 mesas también puede cumplir su misión del día o la de la semana, que dan fichas: Parte 8)
select count(*) as antes_f from public.drp_cartas where employee_id = :nami and item_id like 'ficha-%' and origen = 'mesa' \gset
select pg_temp.mesa(:nami, 'Fichas color ' || g) from generate_series(1, 90) g \g /dev/null
select string_agg(item_id || '=' || n, ' ' order by item_id) as colores from (
  select item_id, count(*) n from public.drp_cartas where employee_id = :nami and item_id like 'ficha-%' and origen = 'mesa' group by item_id) z \gset
select prueba.ok((select count(*) = 3 and min(n) >= 15 and max(n) <= 50 and sum(n) = 90 from (
                    select count(*) n from public.drp_cartas where employee_id = :nami and item_id like 'ficha-%' and origen = 'mesa' group by item_id) z),
  'f1: en 90 mesas salen las tres, parejas (' || :'colores' || ')');
update public.drp_cartas set estado = 'vendida' where employee_id = :nami and item_id like 'ficha-%';
-- Con la chance en 0 y sin botín, la mesa no tira nada (como antes)
update public.pos_kv set value = value || '{"fichas": {"chance": 0}}'::jsonb where key = 'drops';
select pg_temp.mesa(:mei, 'Fichas 2') as o2 \gset
select prueba.ok(not exists (select 1 from public.drp_tiradas where order_id = :o2) and not exists (select 1 from public.drp_cartas where order_id = :o2),
  'f1: con la chance en 0, una mesa sin botín no tira nada');
-- Con botín y ficha: primero el botín y al final la ficha
update public.pos_kv set value = value || '{"botin": {"por_punto": 100, "tope": 100}, "cuantos": {"1": 1}, "fichas": {"chance": 100}}'::jsonb where key = 'drops';
select pg_temp.mesa(:mei, 'Fichas 3') as o3 \gset
select prueba.ok((select n = 1 and chance = 100 and jsonb_array_length(resultado) = 2 and resultado -> 1 ->> 'tipo' = 'ficha' and resultado -> 0 ->> 'tipo' <> 'ficha'
                  from public.drp_tiradas where order_id = :o3),
  'f1: una mesa con botín seguro trae su carta y, aparte, la ficha (va al final)');
update public.pos_kv set value = value || '{"botin": {"por_punto": 0, "tope": 100}, "fichas": {"chance": 0}}'::jsonb where key = 'drops';
-- Si se anula la mesa, la ficha sale de la mochila
update public.pos_orders set status = 'anulada' where id = :o1;
select prueba.ok((select bool_and(estado = 'anulada') from public.drp_cartas where order_id = :o1),
  'f7: si se anula la mesa, su ficha sale de la mochila');

-- ---------------------------------------------------------------- f2 La tragaperras con la ficha amarilla
select string_agg(t || '=' || n, ' ' order by t) as tabla from (
  select public.jgo_ficha_trag_premio(r / 100.0) t, count(*) n from generate_series(0, 9999) r group by 1) z \gset
select prueba.ok(:'tabla' = 'comun1=4000 comun2=2000 pack=100 potenciador=400 raro=500 tok1=1500 tok2=1000 tok3=500',
  'f2: la tabla «más tokens»: 40 % un común, 20 % dos comunes, 15 % +1, 10 % +2, 5 % +3, 5 % un raro, 4 % un potenciador y 1 % un Tokio pack (' || :'tabla' || ')');
select prueba.ok((select bool_and(public.jgo_ficha_carretes(t) = '["estrella", "estrella", "estrella"]'::jsonb) from unnest(array['raro', 'potenciador', 'pack']) t)
  and (select bool_and((select count(*) from jsonb_array_elements_text(public.jgo_ficha_carretes(t)) s where s = 'moneda') = 2
                       and (select count(*) from jsonb_array_elements_text(public.jgo_ficha_carretes(t)) s where s in ('moneda', 'shibu', 'sushi', 'taiyaki', 'dango')) = 3)
       from unnest(array['tok1', 'tok2', 'tok3', 'tok1', 'tok2']) t)
  and (select bool_and((select count(*) from jsonb_array_elements_text(public.jgo_ficha_carretes(t)) s where s = 'ramen') = 2)
       from unnest(array['comun1', 'comun2', 'comun1', 'comun2']) t),
  'f2: los carretes: lo valioso son tres estrellas; los tokens, dos monedas y otro símbolo; los ingredientes, dos ramen y otro');
select (public.drp_dar(:mei, 'ficha-amarilla', '', 'prueba', null) ->> 'id')::bigint as fa \gset
select public.mis_saldo(:mei) as s0, (select count(*) from public.drp_cartas where employee_id = :mei and origen = 'ficha') as c0,
       (select count(*) from public.com_compras where employee_id = :mei) as b0 \gset
set role authenticated;
select public.jgo_ficha_tragamonedas(:mei, '9401', :fa) as t1 \gset
reset role;
select prueba.ok((select estado = 'usada' and usado_at is not null from public.drp_cartas where id = :fa)
  and jsonb_array_length(:'t1'::jsonb -> 'carretes') = 3 and (:'t1'::jsonb ->> 'ficha')::bigint = :fa
  and exists (select 1 from public.jgo_partidas p where p.employee_id = :mei and p.juego = 'tragamonedas' and p.apuesta = 'ficha' and (p.resultado ->> 'ficha')::bigint = :fa
                and p.resultado -> 'dio' = :'t1'::jsonb -> 'premio')
  and case :'t1'::jsonb -> 'premio' ->> 'tipo'
        when 'tokens' then public.mis_saldo(:mei) = :s0 + (:'t1'::jsonb -> 'premio' ->> 'n')::int
                           and exists (select 1 from public.mis_puntos where employee_id = :mei and motivo = 'ficha:tragamonedas')
        when 'cartas' then (select count(*) from public.drp_cartas where employee_id = :mei and origen = 'ficha') = :c0 + jsonb_array_length(:'t1'::jsonb -> 'premio' -> 'cartas')
                           and public.mis_saldo(:mei) = :s0
        when 'objeto' then (select count(*) from public.com_compras where employee_id = :mei) = :b0 + 1
        else false end,
  'f2: usar la ficha amarilla: sale de la mochila, gira una vez sin cobrar tokens y da su premio (' || (:'t1'::jsonb ->> 'mensaje') || ')');
set role authenticated;
select prueba.falla(format('select public.jgo_ficha_tragamonedas(%s, %L, %s)', :mei, '9401', :fa), 'Esa ficha ya se usó', 'f6: la misma ficha no se usa dos veces');
reset role;

-- ---------------------------------------------------------------- f3 Cada premio
insert into public.jgo_partidas (employee_id, juego, apuesta) values (:mei, 'tragamonedas', 'ficha') returning id as px \gset
select public.mis_saldo(:mei) as s1 \gset
select public.jgo_ficha_premio(:mei, 'tragamonedas', 'tok2', :px) as p1 \gset
select prueba.ok(:'p1'::jsonb = '{"tipo": "tokens", "n": 2}'::jsonb and public.mis_saldo(:mei) = :s1 + 2
                 and (select premio = 2 from public.jgo_partidas where id = :px) and public.jgo_ficha_texto(:'p1'::jsonb) = '¡+2 tokens!',
  'f3: tokens: van a su saldo («¡+2 tokens!»)');
select public.jgo_ficha_premio(:mei, 'tragamonedas', 'comun2', :px) as p2 \gset
select prueba.ok(:'p2'::jsonb ->> 'tipo' = 'cartas' and jsonb_array_length(:'p2'::jsonb -> 'cartas') = 2
                 and (select count(distinct item_id) = 1 and bool_and(i.tipo = 'ingrediente' and i.rareza = 'comun' and c.origen = 'ficha' and c.estado = 'mochila' and c.acabado = '')
                      from public.drp_cartas c join public.drp_items i on i.id = c.item_id
                      where c.id in (select (x ->> 'id')::bigint from jsonb_array_elements(:'p2'::jsonb -> 'cartas') x))
                 and public.jgo_ficha_texto(:'p2'::jsonb) like '¡2 × % para tu mochila!',
  'f3: dos comunes: dos del mismo ingrediente común (van juntas en un espacio): «' || public.jgo_ficha_texto(:'p2'::jsonb) || '»');
select public.jgo_ficha_premio(:mei, 'tragamonedas', 'raro', :px) as p3 \gset
select prueba.ok((select i.rareza = 'raro' from public.drp_items i where i.id = :'p3'::jsonb -> 'cartas' -> 0 ->> 'item'),
  'f3: un ingrediente raro');
select public.jgo_ficha_premio(:mei, 'ruleta', 'receta', :px) as p4 \gset
select public.jgo_ficha_premio(:mei, 'tragamonedas', 'pack', :px) as p5 \gset
select prueba.ok(:'p4'::jsonb -> 'cartas' -> 0 ->> 'tipo' = 'receta' and :'p5'::jsonb -> 'cartas' -> 0 ->> 'item' = 'pack-tokio',
  'f3: una página de receta y un Tokio pack');
select string_agg(i.rareza, ' ') as rarezas from (
  select public.jgo_ficha_ingrediente(:mei, null) it from generate_series(1, 400)) z join public.drp_items i on i.id = z.it \gset
select prueba.ok((select count(*) filter (where r = 'comun') between 230 and 330 and count(*) filter (where r = 'poco') between 50 and 115
                         and count(*) filter (where r in ('raro', 'leg')) between 15 and 65
                  from unnest(string_to_array(:'rarezas', ' ')) r),
  'f3: el ingrediente al azar de la ruleta sale casi siempre común, a veces poco común y pocas veces raro o legendario');
-- El potenciador: un objeto del Shibu Mart de los que ella podría comprar, al bolso y sin vencer (el bolso empieza vacío)
delete from public.com_compras where employee_id = :mei;
select public.jgo_ficha_premio(:mei, 'tragamonedas', 'potenciador', :px) as p6 \gset
select prueba.ok(:'p6'::jsonb ->> 'tipo' = 'objeto'
                 and (select c.puntos = 0 and c.hasta = public.com_sin_fin() and not c.usado and (c.datos ->> 'ficha')::boolean and public.com_movible(c.efecto)
                             and not c.fuera and k.nivel <= public.mis_nivel(:mei, :'hoy'::date)
                      from public.com_compras c join public.com_catalogo k on k.id = c.comodin_id where c.id = (:'p6'::jsonb -> 'objeto' ->> 'id')::bigint)
                 and public.jgo_ficha_texto(:'p6'::jsonb) like '¡% para tu espacio de potenciador!',
  'f3: un potenciador a su alcance, gratis y sin vencer, a su espacio de potenciador («' || public.jgo_ficha_texto(:'p6'::jsonb) || '»)');
-- Con los espacios de potenciador llenos, queda guardado
select public.jgo_ficha_premio(:mei, 'tragamonedas', 'potenciador', :px) as p7 \gset
select prueba.ok((:'p7'::jsonb -> 'objeto' ->> 'fuera')::boolean and public.jgo_ficha_texto(:'p7'::jsonb) like '%quedó guardado%',
  'f3: con los espacios de potenciador llenos, queda guardado hasta que le haga lugar');
select prueba.ok(public.jgo_ficha_premio(:mei, 'ruleta', 'shibu', :px) = '{"tipo": "nada"}'::jsonb
                 and public.jgo_ficha_texto('{"tipo": "nada"}'::jsonb) = 'Salió Shibu: sin premio esta vez',
  'f3: Shibu: nada');

-- ---------------------------------------------------------------- f4 La ruleta con la ficha roja
select prueba.ok((select count(*) = 12 and count(*) filter (where x = 'shibu') = 5 and count(*) filter (where x = 'ingrediente') = 2
                         and count(*) filter (where x in ('tok1', 'tok2', 'tok5')) = 3 and count(*) filter (where x = 'receta') = 1
                         and count(*) filter (where x = 'potenciador') = 1
                  from jsonb_array_elements_text(public.jgo_ficha_casillas()) x),
  'f4: la rueda «más Shibu»: 12 casillas, 5 de Shibu, 2 de ingrediente, 3 de tokens (+1, +2, +5), 1 receta y 1 potenciador');
select (public.drp_dar(:mei, 'ficha-roja', '', 'prueba', null) ->> 'id')::bigint as fr \gset
set role authenticated;
select public.jgo_ficha_ruleta(:mei, '9401', :fr) as r1 \gset
reset role;
select prueba.ok((select estado = 'usada' from public.drp_cartas where id = :fr)
  and (:'r1'::jsonb ->> 'casilla')::int between 0 and 11 and :'r1'::jsonb -> 'casillas' = public.jgo_ficha_casillas()
  and (select p.resultado ->> 'premio' = public.jgo_ficha_casillas() ->> ((:'r1'::jsonb ->> 'casilla')::int)
              and (p.resultado ->> 'mult')::int = case when p.resultado ->> 'premio' like 'tok%' then substr(p.resultado ->> 'premio', 4)::int
                                                         when p.resultado ->> 'premio' = 'shibu' then 0 else 1 end
       from public.jgo_partidas p where p.employee_id = :mei and p.juego = 'ruleta' and (p.resultado ->> 'ficha')::bigint = :fr)
  and (:'r1'::jsonb -> 'premio' ->> 'tipo') = case public.jgo_ficha_casillas() ->> ((:'r1'::jsonb ->> 'casilla')::int)
        when 'shibu' then 'nada' when 'potenciador' then 'objeto' when 'ingrediente' then 'cartas' when 'receta' then 'cartas' else 'tokens' end,
  'f4: usar la ficha roja: una tirada, la casilla que sale da lo que dice la rueda (' || (:'r1'::jsonb ->> 'mensaje') || ')');

-- ---------------------------------------------------------------- f5 El blackjack con la ficha negra
select (public.drp_dar(:mei, 'ficha-negra', '', 'prueba', null) ->> 'id')::bigint as fn \gset
insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta)
select :mei, k.id, k.efecto, 0, :'hoy'::date, public.com_sin_fin() from public.com_catalogo k where k.efecto = 'ficha_dorada' returning id as omamori \gset
-- La mano que se repartió, con las cartas que la prueba quiere (si fue un blackjack de entrada, se deshace lo que pagó)
create function pg_temp.mano(p_carta bigint, j jsonb, c jsonb, p_mazo jsonb) returns bigint language plpgsql as $$
declare pid bigint;
begin
  select id into pid from public.jgo_partidas where (resultado ->> 'ficha')::bigint = p_carta order by id desc limit 1;
  delete from public.mis_puntos where ref_id = pid and motivo = 'ficha:blackjack';
  update public.jgo_partidas set estado = 'jugando', premio = 0, mazo = p_mazo,
    resultado = (resultado - 'final' - 'dorada') || jsonb_build_object('jugador', j, 'crupier', c) where id = pid;
  return pid;
end $$;
select public.mis_saldo(:mei) as s2 \gset
set role authenticated;
select public.jgo_ficha_bj(:mei, '9401', :fn) as b1 \gset
reset role;
select prueba.ok((select estado = 'mochila' and visto from public.drp_cartas where id = :fn) and :'b1'::jsonb -> 'ficha' = jsonb_build_object('carta', :fn, 'mano', 1, 'de', 3)
                 and public.mis_saldo(:mei) = :s2,
  'f5: la ficha negra reparte la 1.ª de 3 manos sin cobrar tokens (y se queda en la mochila)');
-- 1.ª mano: 20 contra 17 → gana +2
select pg_temp.mano(:fn, '["10♠", "Q♥"]', '["10♣", "7♦"]', '["5♠"]') as m1 \gset
set role authenticated;
select public.jgo_bj_accion(:mei, '9401', :m1, 'plantarse', 2) as a1 \gset
reset role;
select prueba.ok(:'a1'::jsonb ->> 'estado' = 'gano' and (:'a1'::jsonb ->> 'premio')::int = 2 and public.mis_saldo(:mei) = :s2 + 2
                 and :'a1'::jsonb ->> 'mensaje' = '¡Le ganaste al crupier! +2 tokens'
                 and exists (select 1 from public.mis_puntos where employee_id = :mei and motivo = 'ficha:blackjack' and delta = 2 and ref_id = :m1),
  'f5: ganar una mano de la ficha da +2 tokens');
-- Si sale a atender, la ficha sigue en su mochila con la mano que lleva; la mano a medias se termina antes de repartir otra
select prueba.ok((select (x ->> 'manos')::int = 1 from jsonb_array_elements(public.drp_mochila(:mei)) x where (x ->> 'id')::bigint = :fn)
                 and (select count(*) = 0 from jsonb_array_elements(public.drp_mochila(:mei)) x where x ? 'manos' and x ->> 'item' <> 'ficha-negra'),
  'f5: después de la 1.ª mano, la mochila muestra la ficha negra con 1 mano jugada (solo ella lleva «manos»)');
-- 2.ª mano: 17 contra 17 → empate: no devuelve nada
set role authenticated;
select public.jgo_ficha_bj(:mei, '9401', :fn) as b2 \gset
reset role;
select pg_temp.mano(:fn, '["10♠", "7♥"]', '["10♣", "7♦"]', '["5♠"]') as m2 \gset
set role authenticated;
select public.jgo_bj_accion(:mei, '9401', :m2, 'plantarse', 2) as a2 \gset
reset role;
select prueba.ok((:'b2'::jsonb -> 'ficha' ->> 'mano')::int = 2 and :'a2'::jsonb ->> 'estado' = 'empate' and public.mis_saldo(:mei) = :s2 + 2
                 and (select estado = 'mochila' from public.drp_cartas where id = :fn)
                 and :'a2'::jsonb ->> 'mensaje' = 'Empate: esta mano no da premio'
                 and not exists (select 1 from public.mis_puntos where employee_id = :mei and motivo = 'empate' and ref_id = :m2),
  'f5: el empate de una mano de ficha no devuelve nada (la mano era gratis)');
-- 3.ª mano: 16 + 10 → se pasa: pierde, y el Omamori no se gasta
set role authenticated;
select public.jgo_ficha_bj(:mei, '9401', :fn) as b3 \gset
reset role;
select pg_temp.mano(:fn, '["10♠", "6♥"]', '["10♣", "7♦"]', '["K♠", "5♣"]') as m3 \gset
set role authenticated;
select public.jgo_bj_accion(:mei, '9401', :m3, 'pedir', 2) as a3 \gset
reset role;
select prueba.ok((:'b3'::jsonb -> 'ficha' ->> 'mano')::int = 3 and :'a3'::jsonb ->> 'estado' = 'perdio' and public.mis_saldo(:mei) = :s2 + 2
                 and (select estado = 'usada' and usado_at is not null from public.drp_cartas where id = :fn)
                 and not exists (select 1 from jsonb_array_elements(public.drp_mochila(:mei)) x where (x ->> 'id')::bigint = :fn)
                 and (select not usado from public.com_compras where id = :omamori) and not (:'a3'::jsonb ->> 'dorada')::boolean,
  'f5: perder una mano de ficha no gasta el Omamori de la suerte (no había token que devolver); con la 3.ª mano la ficha sale de la mochila');
set role authenticated;
select prueba.falla(format('select public.jgo_ficha_bj(%s, %L, %s)', :mei, '9401', :fn), 'Ya jugaste las 3 manos de esta ficha', 'f5: después de 3 manos la ficha se terminó');
reset role;
-- Blackjack con ficha paga 3
select (public.drp_dar(:mei, 'ficha-negra', '', 'prueba', null) ->> 'id')::bigint as fn2 \gset
set role authenticated;
select public.jgo_ficha_bj(:mei, '9401', :fn2) \g /dev/null
reset role;
select pg_temp.mano(:fn2, '["A♠", "K♥"]', '["10♣", "7♦"]', '["5♠"]') as m4 \gset
select public.mis_saldo(:mei) as s3 \gset
select public.jgo_bj_terminar(:m4, 'blackjack');
select prueba.ok((select premio = 3 and resultado ->> 'final' = 'blackjack' from public.jgo_partidas where id = :m4)
                 and public.mis_saldo(:mei) = :s3 + 3
                 and public.jgo_bj_texto(public.jgo_bj_vista(:m4)) = '¡Blackjack! +3 tokens',
  'f5: un blackjack con ficha da +3 tokens');
-- Las manos de antes (pagadas) siguen igual: ganar +1 y el empate devuelve el token
select prueba.ok(public.jgo_bj_texto('{"estado": "empate", "premio": 0}'::jsonb) = 'Empate: vuelve tu token'
                 and public.jgo_bj_texto('{"estado": "gano", "premio": 1}'::jsonb) = '¡Le ganaste al crupier! +1 token',
  'f5: sin ficha, los mensajes de siempre');

-- ---------------------------------------------------------------- f6 Las reglas
select (public.drp_dar(:mei, 'ficha-amarilla', '', 'prueba', null) ->> 'id')::bigint as fa2 \gset
set role authenticated;
select prueba.falla(format('select public.jgo_ficha_tragamonedas(%s, %L, %s)', :nami, '9402', :fa2), 'Esa ficha no está en tu mochila', 'f6: otra maid no puede usar la ficha de Mei');
select prueba.falla(format('select public.jgo_ficha_ruleta(%s, %L, %s)', :mei, '9401', :fa2), 'Esa ficha no está en tu mochila', 'f6: la ficha amarilla no abre la ruleta');
select prueba.falla(format('select public.jgo_ficha_tragamonedas(%s, %L, %s)', :mei, '0000', :fa2), 'PIN', 'f6: con un PIN equivocado no se juega');
reset role;
-- Con una mesa propia abierta también se juega (Edgar, 13/12)
insert into public.pos_orders (kind, label, status, opened_by) values ('mesa', 'Fichas abierta', 'abierta', :mei) returning id as oab \gset
select (public.drp_dar(:mei, 'ficha-amarilla', '', 'prueba', null) ->> 'id')::bigint as fa3 \gset
set role authenticated;
select public.jgo_ficha_tragamonedas(:mei, '9401', :fa3) is not null as jugo_mesa \gset
reset role;
select prueba.ok(:'jugo_mesa' and (select estado <> 'mochila' from public.drp_cartas where id = :fa3), 'f6: con una mesa propia abierta, la ficha se juega igual');
update public.pos_orders set status = 'anulada' where id = :oab;
-- Con los juegos apagados tampoco
insert into public.pos_kv (key, value) values ('misiones', '{"juegos": false}'::jsonb) on conflict (key) do update set value = public.pos_kv.value || '{"juegos": false}'::jsonb;
set role authenticated;
select prueba.falla(format('select public.jgo_ficha_tragamonedas(%s, %L, %s)', :mei, '9401', :fa2), 'apagados', 'f6: con los juegos apagados no se juega');
reset role;
update public.pos_kv set value = value - 'juegos' where key = 'misiones';
-- Con la mochila llena: la ficha queda en la mochila y se avisa antes de tirar
update public.pos_kv set value = value || '{"mochila": {"base": 1, "por_nivel": 0}}'::jsonb where key = 'drops';
set role authenticated;
select prueba.falla(format('select public.jgo_ficha_tragamonedas(%s, %L, %s)', :mei, '9401', :fa2), 'Tu mochila está llena', 'f6: con la mochila llena se avisa antes de tirar');
reset role;
select prueba.ok((select estado = 'mochila' from public.drp_cartas where id = :fa2),
  'f6: y la ficha sigue en la mochila');
update public.pos_kv set value = value || '{"mochila": {"base": 200, "por_nivel": 2}}'::jsonb where key = 'drops';

-- ---------------------------------------------------------------- f7 Gestión y permisos
select prueba.falla($q$select public.gestion_drops_ajustes('{"fichas": {"chance": 150}}'::jsonb)$q$, 'Sin permiso', 'f7: (sin sesión de Gestión no se cambia)');
delete from public.pos_kv where key = 'drops';
select prueba.ok((public.drp_ajustes() -> 'fichas' ->> 'chance')::numeric = 15, 'f7: la chance de la ficha empieza en 15 %');
select prueba.ok(not has_function_privilege('anon', 'public.jgo_ficha_tragamonedas(bigint,text,bigint)', 'execute')
  and has_function_privilege('authenticated', 'public.jgo_ficha_tragamonedas(bigint,text,bigint)', 'execute')
  and has_function_privilege('authenticated', 'public.jgo_ficha_ruleta(bigint,text,bigint)', 'execute')
  and has_function_privilege('authenticated', 'public.jgo_ficha_bj(bigint,text,bigint)', 'execute')
  and not has_function_privilege('authenticated', 'public.jgo_ficha_premio(bigint,text,text,bigint)', 'execute')
  and not has_function_privilege('authenticated', 'public.jgo_ficha_usar(bigint,bigint,text,boolean)', 'execute')
  and not has_function_privilege('anon', 'public.jgo_ficha_reglas(bigint)', 'execute'),
  'f7: las tablets usan las 3 fichas con su PIN; lo de adentro (dar el premio, gastar la ficha) no se llama desde afuera');

rollback;
\echo TODAS LAS PRUEBAS DE LAS FICHAS DE PÓKER PASARON
