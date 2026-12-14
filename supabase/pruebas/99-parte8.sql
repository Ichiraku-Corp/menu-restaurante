-- Parte 8 del plan (Edgar, 13/12): la experiencia y las misiones nuevas.
--   x1 la experiencia: +1 por mesa cobrada que abrió (la caja: por cuenta que cobró) y +5 por estrella; lo que no cuenta
--   d1 la misión del día: una para cada una, al azar (50 % fácil, 35 % regular, 15 % difícil), con 2, 3 o 5 tokens, de su
--      grupo, sin las de equipo ni las rachas; si no hay de su dificultad, la más cercana; los días de antes siguen igual
--   d2 al cumplirla: sus tokens y un ingrediente común, uno poco común o una ficha de póker («cofre de misión»); sin
--      drops, solo los tokens
--   d3 la Comandera la cambia por otra de la misma dificultad; la Carta del menú deja elegirla entre las de su dificultad
--   d4 «Vende 3 platos de tu libro» cuenta los platos de la carta que están en su libro
--   s1 la misión de la semana: qué pide (meseras: mesas, ventas, opiniones o, con páginas, cocinar; la caja: cuentas) y su
--      meta (al menos el promedio de la mejor de su grupo y al menos su promedio + 20 %, con un mínimo)
--   s2 al cumplirla: 10 tokens (los potenciadores no la multiplican), 1 Chef pack y 1 ficha, una sola vez; cuenta en el
--      Top maid; con la del día el mismo turno, el logro «Día perfecto»; se puede apagar
--   p  Gestión ve las misiones del día; las funciones nuevas no se llaman desde afuera
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
grant usage on schema prueba to anon, authenticated;
grant execute on all functions in schema prueba to anon, authenticated;
begin;
select setseed(0.58);
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala'), ('dueno@prueba.test', 'dueño') on conflict do nothing;
update public.pos_orders set status = 'anulada' where status = 'abierta';
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Mei P8', 'Maid', false, extensions.crypt('9501', extensions.gen_salt('bf'))),
  ('Nami P8', 'Maid', false, extensions.crypt('9502', extensions.gen_salt('bf'))),
  ('Sol P8', 'Maid', false, extensions.crypt('9503', extensions.gen_salt('bf'))),
  ('Rin P8', 'Maid', false, extensions.crypt('9504', extensions.gen_salt('bf'))),
  ('Hana P8', 'Maid', false, extensions.crypt('9505', extensions.gen_salt('bf'))),
  ('Zoe P8', 'Maid', false, extensions.crypt('9506', extensions.gen_salt('bf'))),
  ('Luz P8', 'Caja', true, extensions.crypt('9507', extensions.gen_salt('bf'))),
  ('Yumi P8', 'Maid', false, extensions.crypt('9508', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Mei P8') mei, (select id from public.employees where name = 'Nami P8') nami,
       (select id from public.employees where name = 'Sol P8') sol, (select id from public.employees where name = 'Rin P8') rin,
       (select id from public.employees where name = 'Hana P8') hana, (select id from public.employees where name = 'Zoe P8') zoe,
       (select id from public.employees where name = 'Luz P8') luz, (select id from public.employees where name = 'Yumi P8') yumi,
       public.mis_hoy() hoy, public.tienda_lunes(public.mis_hoy()) lunes \gset
update public.employees set juega_misiones = true where id = :luz;
insert into public.pos_sessions (opened_by) select :luz where not exists (select 1 from public.pos_sessions where status = 'abierta');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
-- Drops prendidos, sin botín ni fichas en las mesas y con lugar de sobra: las cartas que caen son solo las de las misiones
insert into public.pos_kv (key, value) values ('drops', '{"activo": true, "botin": {"por_punto": 0, "tope": 100}, "mochila": {"base": 200}, "fichas": {"chance": 0}}'::jsonb)
on conflict (key) do update set value = '{"activo": true, "botin": {"por_punto": 0, "tope": 100}, "mochila": {"base": 200}, "fichas": {"chance": 0}}'::jsonb;
insert into public.pos_kv (key, value) values ('misiones', '{}'::jsonb) on conflict (key) do nothing;
update public.pos_kv set value = (value - 'estrellas_niveles' - 'diaria' - 'semanal' - 'semanal_desde' - 'mejoras_dias')
                                 || '{"comodines": {"vitrina": 0, "duelo_hasta": 24, "activos": 3}}'::jsonb where key = 'misiones';
-- Las misiones de la prueba: atender 1, 2 y 3 comandas (fácil, regular y difícil), dos fáciles y una regular más, y las de
-- la caja. Se prenden también una de equipo y una racha: no deben salir.
update public.mis_catalogo set activa = false;
insert into public.mis_catalogo (numero, texto, nivel, dias, tipo, params, activa, para) values
  (901, 'Atiende 1 comanda en el turno', 1, 'todos', 'atendidas', '{"n": 1}', true, 'meseras'),
  (902, 'Atiende 2 comandas en el turno', 2, 'todos', 'atendidas', '{"n": 2}', true, 'meseras'),
  (903, 'Atiende 3 comandas en el turno', 3, 'todos', 'atendidas', '{"n": 3}', true, 'meseras'),
  (904, 'Vende 1 bebida', 1, 'todos', 'unidades', '{"n": 1, "cat": "Bebidas"}', true, 'meseras'),
  (905, 'Vende 1 postre', 1, 'todos', 'unidades', '{"n": 1, "cat": "Postres"}', true, 'meseras'),
  (906, 'Vende 2 postres', 2, 'todos', 'unidades', '{"n": 2, "cat": "Postres"}', true, 'meseras'),
  (907, 'Cobra 1 cuenta en el turno', 1, 'todos', 'cobradas', '{"n": 1}', true, 'cajeras'),
  (908, 'Cobra 2 cuentas en el turno', 2, 'todos', 'cobradas', '{"n": 2}', true, 'cajeras'),
  (909, 'Cobra 3 cuentas en el turno', 3, 'todos', 'cobradas', '{"n": 3}', true, 'cajeras');
update public.mis_catalogo set activa = true where numero in (86, 92);
select (select id from public.mis_catalogo where numero = 901) m901, (select id from public.mis_catalogo where numero = 902) m902,
       (select id from public.mis_catalogo where numero = 903) m903, (select id from public.mis_catalogo where numero = 905) m905,
       (select id from public.mis_catalogo where numero = 906) m906 \gset
create function pg_temp.a_las(p_dia date, p_hora numeric) returns timestamptz language sql immutable as $$
  select (p_dia + make_interval(secs => p_hora * 3600)) at time zone 'America/Caracas' $$;
-- Una mesa que abre y anota p_emp (a Ref p_precio cada plato) y cobra p_cobra con un update, como la caja: así corre lo
-- de después del cobro (las misiones y el botín)
create function pg_temp.mesa(p_emp bigint, p_platos text[], p_precio numeric, p_cobra bigint) returns bigint language plpgsql as $$
declare o bigint; d text;
begin
  insert into public.pos_orders (kind, label, status, opened_by, opened_at) values ('mesa', 'Prueba P8', 'abierta', p_emp, now() - interval '20 minutes')
  returning id into o;
  foreach d in array p_platos loop
    insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status, created_by, created_at, sent_at)
    select o, x.id, x.name, 1, p_precio, 'enviado', p_emp, now() - interval '19 minutes', now() - interval '18 minutes' from public.dishes x where x.name = d;
  end loop;
  update public.pos_orders set status = 'cobrada', closed_by = p_cobra, closed_at = now() where id = o;
  return o;
end $$;
-- Una mesa ya cobrada a esa hora (sin pasar por el cobro): un Teuchi de Ref 10
create function pg_temp.pasada(p_emp bigint, p_cuando timestamptz) returns bigint language plpgsql as $$
declare o bigint;
begin
  insert into public.pos_orders (kind, label, status, opened_by, opened_at, closed_by, closed_at)
  values ('mesa', 'Prueba P8', 'cobrada', p_emp, p_cuando - interval '25 minutes', p_emp, p_cuando) returning id into o;
  insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status, created_by, created_at, sent_at)
  select o, x.id, x.name, 1, 10, 'enviado', p_emp, p_cuando - interval '24 minutes', p_cuando - interval '22 minutes' from public.dishes x where x.name = 'Teuchi';
  return o;
end $$;

-- ---------------------------------------------------------------- x1 La experiencia
-- Zoe: 3 mesas suyas cobradas, una opinión de 5 y una de 4 en días distintos (+2 estrellas) y una de 1 (−1): 3 + 5 × 1 = 8
select pg_temp.pasada(:zoe, pg_temp.a_las(:'hoy'::date - 3, 13)) z1, pg_temp.pasada(:zoe, pg_temp.a_las(:'hoy'::date - 2, 13)) z2,
       pg_temp.pasada(:zoe, pg_temp.a_las(:'hoy'::date - 1, 13)) z3 \gset
insert into public.opiniones (order_id, token, rating, answered_at, created_at) values
  (:z1, 'p8-z1', 5, pg_temp.a_las(:'hoy'::date - 3, 14), pg_temp.a_las(:'hoy'::date - 3, 14)),
  (:z2, 'p8-z2', 4, pg_temp.a_las(:'hoy'::date - 2, 14), pg_temp.a_las(:'hoy'::date - 2, 14)),
  (:z3, 'p8-z3', 1, pg_temp.a_las(:'hoy'::date - 1, 14), pg_temp.a_las(:'hoy'::date - 1, 14));
-- Lo que no cuenta: un premio de la máquina, una mesa que le pasó la caja, un Yummy, una cuenta de empleado y una cortesía
select pg_temp.pasada(:zoe, pg_temp.a_las(:'hoy'::date - 1, 15)) n1, pg_temp.pasada(:zoe, pg_temp.a_las(:'hoy'::date - 1, 15.2)) n2,
       pg_temp.pasada(:zoe, pg_temp.a_las(:'hoy'::date - 1, 15.4)) n3, pg_temp.pasada(:zoe, pg_temp.a_las(:'hoy'::date - 1, 15.6)) n4,
       pg_temp.pasada(:zoe, pg_temp.a_las(:'hoy'::date - 1, 15.8)) n5 \gset
update public.pos_orders set premio = true where id = :n1;
update public.pos_orders set sin_juego = true where id = :n2;
update public.pos_orders set channel = 'yummy' where id = :n3;
insert into public.pos_payments (order_id, method, currency, amount, amount_ref) values (:n4, 'cuenta', 'REF', 10, 10);
update public.pos_orders set discount = 10 where id = :n5;
select public.mis_estrellas(:zoe, :'hoy') as ez \gset
select prueba.ok((:'ez'::jsonb ->> 'mesas')::int = 3 and (:'ez'::jsonb ->> 'total')::int = 1 and (:'ez'::jsonb ->> 'xp')::int = 8
  and (:'ez'::jsonb ->> 'nivel')::int = 0 and (:'ez'::jsonb ->> 'siguiente')::int = 25 and (:'ez'::jsonb ->> 'falta')::int = 17
  and :'ez'::jsonb -> 'niveles' = '[25, 150, 450, 1000, 2000]'::jsonb,
  'x1: 3 mesas cobradas que abrió y 1 estrella (2 buenas y 1 mala) son 8 de experiencia: nivel 0, le faltan 17 para el 1 (25); no cuentan el premio, la mesa que pasó la caja, el Yummy, la cuenta de empleado ni la cortesía');

-- ---------------------------------------------------------------- d1 La misión del día de cada una
select public.mis_asignar_persona(:mei, :'hoy'), public.mis_asignar_persona(:mei, :'hoy'), public.mis_asignar_persona(:luz, :'hoy') \g /dev/null
select prueba.ok((select count(*) = 1 and bool_and(slot = nivel and origen = 'diaria' and puntos = (array[2, 3, 5])[nivel]
                         and catalogo_id in (select id from public.mis_catalogo where numero between 901 and 906))
                  from public.mis_personal where employee_id = :mei and fecha = :'hoy')
  and (select count(*) = 1 and bool_and(catalogo_id in (select id from public.mis_catalogo where numero between 907 and 909))
       from public.mis_personal where employee_id = :luz and fecha = :'hoy'),
  'd1: cada una tiene una sola misión del día (aunque se pida dos veces), de su grupo, en el lugar de su dificultad, con 2, 3 o 5 tokens');
-- En 200 días: unas 50 % fáciles, 35 % regulares y 15 % difíciles; nunca la de equipo ni la racha; sin repetir la de ayer
select public.mis_asignar_persona(:nami, d::date) from generate_series('2035-01-01'::date, '2035-01-01'::date + 199, interval '1 day') d \g /dev/null
select string_agg(nivel || ':' || n, ' ' order by nivel) as reparto from (select nivel, count(*) n from public.mis_personal
  where employee_id = :nami and fecha between '2035-01-01' and '2035-01-01'::date + 199 group by nivel) z \gset
select prueba.ok((select count(*) = 200 and count(*) filter (where nivel = 1) between 75 and 125 and count(*) filter (where nivel = 2) between 45 and 95
                         and count(*) filter (where nivel = 3) between 12 and 48
                         and bool_and(catalogo_id in (select id from public.mis_catalogo where numero between 901 and 906))
                  from public.mis_personal where employee_id = :nami and fecha between '2035-01-01' and '2035-01-01'::date + 199),
  'd1: en 200 días la dificultad sale al azar en esa proporción (' || :'reparto' || ') y nunca la de equipo ni la racha');
select prueba.ok(not exists (select 1 from public.mis_personal a join public.mis_personal b on b.employee_id = a.employee_id and b.fecha = a.fecha + 1
                             where a.employee_id = :nami and a.fecha between '2035-01-01' and '2035-01-01'::date + 198
                               and a.catalogo_id = b.catalogo_id and b.nivel in (1, 2)),
  'd1: no repite la de ayer cuando hay otra de esa dificultad (hay 3 fáciles y 2 regulares)');
-- Si no hay de la dificultad que le tocó, le sale la más cercana: con solo fáciles prendidas, todas fáciles
update public.mis_catalogo set activa = false where numero in (902, 903, 906);
select public.mis_asignar_persona(:nami, d::date) from generate_series('2036-01-01'::date, '2036-01-01'::date + 29, interval '1 day') d \g /dev/null
select prueba.ok((select count(*) = 30 and bool_and(nivel = 1 and slot = 1 and puntos = 2) from public.mis_personal
                  where employee_id = :nami and fecha between '2036-01-01' and '2036-01-01'::date + 29),
  'd1: si no hay de la dificultad que le tocó, sale la más cercana (aquí, todas fáciles)');
update public.mis_catalogo set activa = true where numero in (902, 903, 906);
-- Un día que empezó con las misiones del grupo (antes de la Parte 8) se queda con ellas
insert into public.mis_dia (fecha, grupo, nivel, texto, tipo, params, puntos) values ('2037-01-05', 'meseras', 2, 'Del grupo', 'atendidas', '{"n": 2}', 2);
select public.mis_asignar_persona(:mei, '2037-01-05') \g /dev/null
select prueba.ok(not exists (select 1 from public.mis_personal where employee_id = :mei and fecha = '2037-01-05')
  and (select array_agg(texto) from public.com_misiones(:mei, '2037-01-05')) = '{"Del grupo"}',
  'd1: un día que empezó con las misiones del grupo (antes de la Parte 8) se queda con ellas');

-- ---------------------------------------------------------------- d2 Cumplir la misión del día
-- Para la prueba se fija la de cada una: Mei, la difícil (3 comandas); Nami, la fácil (1); Sol, la regular (2)
delete from public.mis_personal where fecha = :'hoy' and employee_id in (:mei, :nami, :sol);
select public.com_poner_mision(:mei, :'hoy', 3, 3, 'diaria', null, true, :m903), public.com_poner_mision(:nami, :'hoy', 1, 1, 'diaria', null, true, :m901),
       public.com_poner_mision(:sol, :'hoy', 2, 2, 'diaria', null, true, :m902) \g /dev/null
select public.mis_saldo(:mei) m0, public.mis_saldo(:nami) n0, public.mis_saldo(:sol) s0 \gset
select pg_temp.mesa(:mei, array['Teuchi'], 10, :luz) from generate_series(1, 2) \g /dev/null
select prueba.ok(not exists (select 1 from public.mis_logros where employee_id = :mei and fecha = :'hoy'),
  'd2: con 2 comandas, la difícil (3) todavía no');
select pg_temp.mesa(:mei, array['Teuchi'], 10, :luz) \g /dev/null
select id as lm from public.mis_logros where employee_id = :mei and fecha = :'hoy' and nivel = 3 \gset
select prueba.ok(public.mis_saldo(:mei) = :m0 + 5
  and (select count(*) = 1 and bool_and(c.item_id like 'ficha-%' and c.estado = 'mochila' and (c.datos ->> 'logro')::bigint = :lm)
       from public.drp_cartas c where c.employee_id = :mei and c.origen = 'cofre'),
  'd2: al cobrar la 3.ª comanda se cumple la difícil: 5 tokens y una ficha de póker en la mochila («cofre de misión»)');
select prueba.ok(exists (select 1 from jsonb_array_elements(public.drp_tablet(:mei) -> 'nuevos') x where x ->> 'origen' = 'cofre' and x ->> 'tipo' = 'ficha'),
  'd2: la tablet la anuncia como un cofre de misión');
select pg_temp.mesa(:nami, array['Teuchi'], 10, :luz) \g /dev/null
select pg_temp.mesa(:sol, array['Teuchi'], 10, :luz) from generate_series(1, 2) \g /dev/null
select prueba.ok(public.mis_saldo(:nami) = :n0 + 2 and public.mis_saldo(:sol) = :s0 + 3
  and (select count(*) = 1 and bool_and(i.tipo = 'ingrediente' and i.rareza = 'comun') from public.drp_cartas c join public.drp_items i on i.id = c.item_id
       where c.employee_id = :nami and c.origen = 'cofre')
  and (select count(*) = 1 and bool_and(i.tipo = 'ingrediente' and i.rareza = 'poco') from public.drp_cartas c join public.drp_items i on i.id = c.item_id
       where c.employee_id = :sol and c.origen = 'cofre'),
  'd2: la fácil da 2 tokens y un ingrediente común; la regular, 3 tokens y uno poco común');
-- Sin drops, la misión da solo sus tokens
update public.pos_kv set value = value || '{"activo": false}' where key = 'drops';
delete from public.mis_personal where fecha = :'hoy' and employee_id = :rin;
select public.com_poner_mision(:rin, :'hoy', 1, 1, 'diaria', null, true, :m901) \g /dev/null
select public.mis_saldo(:rin) as r0 \gset
select pg_temp.mesa(:rin, array['Teuchi'], 10, :luz) \g /dev/null
select prueba.ok(public.mis_saldo(:rin) = :r0 + 2 and not exists (select 1 from public.drp_cartas where employee_id = :rin),
  'd2: con los drops apagados, la misión da solo sus tokens');
update public.pos_kv set value = value || '{"activo": true}' where key = 'drops';
select prueba.ok((public.mis_estrellas(:luz, :'hoy') ->> 'mesas')::int = 7 and (public.mis_estrellas(:luz, :'hoy') ->> 'xp')::int = 7,
  'x1: la experiencia de la cajera son las cuentas que cobró (7)');

-- ---------------------------------------------------------------- d3 La Comandera y la Carta del menú
-- Yumi tiene la regular (2 comandas): con la Comandera la cambia por la otra regular (2 postres), en su lugar y con sus 3 tokens
delete from public.mis_personal where fecha = :'hoy' and employee_id = :yumi;
select public.com_poner_mision(:yumi, :'hoy', 2, 2, 'diaria', null, true, :m902) \g /dev/null
insert into public.mis_puntos (employee_id, delta, motivo) values (:yumi, 100, 'prueba');
set role authenticated;
select public.com_comprar(:yumi, '9508', 11) as cm \gset
-- (Edgar, 14/12: la Comandera espera en la mochila; la misión se elige al tocar «Usar»)
select public.com_usar(:yumi, '9508', (:'cm'::jsonb ->> 'id')::bigint, '{"nivel": 2}') as cmu \gset
reset role;
select prueba.ok((select catalogo_id = :m906 and slot = 2 and nivel = 2 and puntos = 3 and origen = 'cambio'
                  from public.mis_personal where employee_id = :yumi and fecha = :'hoy')
  and (select count(*) from public.mis_personal where employee_id = :yumi and fecha = :'hoy' and slot between 1 and 3) = 1,
  'd3: la Comandera cambia su misión del día por otra de la misma dificultad, en el mismo lugar y con los mismos tokens (3)');
-- La Carta del menú, el día que vale: Zoe tiene la fácil y elige entre las otras fáciles (no las regulares ni la difícil)
select public.com_poner_mision(:zoe, :'hoy', 1, 1, 'diaria', null, true, :m901) \g /dev/null
insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta) values (:zoe, 12, 'mapa', 0, :'hoy', :'hoy') returning id as mapa \gset
select public.com_estado(:zoe, :'hoy', 0) -> 'mapa' as cm2 \gset
select prueba.ok((:'cm2'::jsonb ->> 'slot')::int = 1 and :'cm2'::jsonb ->> 'actual' = 'Atiende 1 comanda en el turno'
  and (select array_agg(o ->> 'texto' order by o ->> 'texto') from jsonb_array_elements(:'cm2'::jsonb -> 'opciones') o) = '{"Vende 1 bebida","Vende 1 postre"}',
  'd3: la Carta del menú le ofrece las otras de su dificultad (fáciles)');
set role authenticated;
select prueba.falla(format('select public.com_elegir_mapa(%s, %L, %s, %s)', :zoe, '9506', :mapa, :m906), 'no está en tu carta',
  'd3: no puede elegir una de otra dificultad');
select public.com_elegir_mapa(:zoe, '9506', :mapa, :m905) \g /dev/null
reset role;
select prueba.ok((select texto = 'Vende 1 postre' and slot = 1 and puntos = 2 and origen = 'mapa' from public.mis_personal where employee_id = :zoe and fecha = :'hoy')
  and (select usado from public.com_compras where id = :mapa),
  'd3: elige una y queda como su misión del día (fácil, 2 tokens)');

-- ---------------------------------------------------------------- d4 «Vende 3 platos de tu libro»
-- Sol tiene en su libro las páginas del Taiyaki, el Dorayaki y el Té Verde (platos de la carta): cuentan los que vende de esos
insert into public.drp_libro (employee_id, receta_id) select :sol, id from public.drp_recetas where id in ('taiyaki', 'dorayaki', 'te-verde');
select pg_temp.mesa(:sol, array['Taiyaki', 'Dorayaki', 'Teuchi'], 5, :luz) \g /dev/null
select prueba.ok((public.mis_medir(:sol, :'hoy', 'drp_platos', '{"n": 3}') ->> 'actual')::numeric = 2
  and public.mis_tipo_medible('drp_platos') and public.mis_libro_paginas(:sol, true) = 3 and public.mis_libro_ok(:sol, 'drp_platos', '{"n": 3}')
  and not public.mis_libro_ok(:sol, 'drp_platos', '{"n": 3, "paginas": 4}'),
  'd4: cuenta los platos de la carta que están en su libro (el Taiyaki y el Dorayaki; el Teuchi no) y le puede salir con 3 páginas de esos platos');

-- ---------------------------------------------------------------- s1 La misión de la semana: qué pide y su meta
-- Lo que pide sale al azar, fijo para cada semana: a una mesera sin páginas en el libro le tocan mesas, ventas u opiniones
-- (nunca cocinar); con páginas, también cocinar; a la cajera, siempre cobrar cuentas
select public.mis_semana_asignar(:nami, '2040-01-02'::date + 7 * g) from generate_series(0, 59) g \g /dev/null
select string_agg(tipo || ':' || n, ' ' order by tipo) as tipos from (select tipo, count(*) n from public.mis_semana where employee_id = :nami and lunes >= '2040-01-02' group by tipo) z \gset
select prueba.ok((select array_agg(distinct tipo order by tipo) from public.mis_semana where employee_id = :nami and lunes >= '2040-01-02') = '{mesas,opiniones,ventas}'
  and (select count(*) from public.mis_semana where employee_id = :nami and lunes >= '2040-01-02') = 60,
  's1: a una mesera sin páginas en el libro le toca atender mesas, vender o juntar opiniones (' || :'tipos' || ')');
insert into public.drp_libro (employee_id, receta_id) values (:yumi, 'katsudon');
select public.mis_semana_asignar(:yumi, '2040-01-02'::date + 7 * g) from generate_series(0, 59) g \g /dev/null
select prueba.ok(exists (select 1 from public.mis_semana where employee_id = :yumi and lunes >= '2040-01-02' and tipo = 'cocinar' and meta = 2
                                                         and texto = 'Cocina 2 recetas esta semana'),
  's1: con páginas en el libro también le puede tocar cocinar recetas (2 como mínimo)');
select public.mis_semana_asignar(:luz, :'hoy') \g /dev/null
select prueba.ok((select tipo = 'cobradas' and meta = 40 and texto = 'Cobra 40 cuentas esta semana' and puntos = 10
                  from public.mis_semana where employee_id = :luz and lunes = :'lunes'),
  's1: a la cajera le toca cobrar cuentas: 40 como mínimo, por 10 tokens');
-- La meta sale de las 4 semanas anteriores que trabajó + 20 %: Hana atendió 20, 30 y 25 mesas de Ref 10 (una semana no
-- trabajó): su promedio, 25 mesas y Ref 250; la meta, 30 mesas, Ref 300 o 2 opiniones (no tuvo; es el mínimo)
select pg_temp.pasada(:hana, pg_temp.a_las(:'lunes'::date - 28 + g % 5, 12 + g / 10.0)) from generate_series(1, 20) g \g /dev/null
select pg_temp.pasada(:hana, pg_temp.a_las(:'lunes'::date - 21 + g % 5, 12 + g / 10.0)) from generate_series(1, 30) g \g /dev/null
select pg_temp.pasada(:hana, pg_temp.a_las(:'lunes'::date - 7 + g % 5, 12 + g / 10.0)) from generate_series(1, 25) g \g /dev/null
select public.mis_semana_asignar(:hana, :'hoy') \g /dev/null
select tipo as sh_tipo, base as sh_base, meta as sh_meta, texto as sh_texto from public.mis_semana where employee_id = :hana and lunes = :'lunes' \gset
select prueba.ok(:sh_base = case :'sh_tipo' when 'mesas' then 25 when 'ventas' then 250 else 0 end
  and :sh_meta = case :'sh_tipo' when 'mesas' then 30 when 'ventas' then 300 when 'opiniones' then 2 end
  and :'sh_texto' = case :'sh_tipo' when 'mesas' then 'Atiende 30 mesas esta semana' when 'ventas' then 'Vende $300 esta semana'
                                    else 'Junta 2 opiniones buenas esta semana' end,
  's1: la mejor, su promedio de las semanas que trabajó + 20 %: «' || :'sh_texto' || '» (su promedio: ' || :'sh_base' || ')');
-- Rin vende poco (5 mesas de Ref 10 en una semana): su meta no es su promedio + 20 % sino lo de la mejor (Hana): 25 mesas;
-- en ventas, Ref 250 de Hana, pero el mínimo es Ref 300; en opiniones nadie tiene, queda el mínimo (2)
select pg_temp.pasada(:rin, pg_temp.a_las(:'lunes'::date - 14 + g % 5, 12 + g / 10.0)) from generate_series(1, 5) g \g /dev/null
delete from public.mis_semana where employee_id = :rin and lunes = :'lunes';
select public.mis_semana_asignar(:rin, :'hoy') \g /dev/null
select tipo as sr_tipo, base as sr_base, meta as sr_meta from public.mis_semana where employee_id = :rin and lunes = :'lunes' \gset
select prueba.ok(:sr_base = case :'sr_tipo' when 'mesas' then 5 when 'ventas' then 50 else 0 end
  and :sr_meta = case :'sr_tipo' when 'mesas' then 25 when 'ventas' then 300 when 'opiniones' then 2 end,
  's1: a la que vende poco no le toca una meta baja: lo de la mejor (' || :'sr_tipo' || ': ' || :'sr_meta' || '; su promedio: ' || :'sr_base' || ')');

-- ---------------------------------------------------------------- s2 Cumplir la misión de la semana
-- Con la Taza de Shibu puesta (duplica sus misiones de hoy) y la fácil del día (1 comanda), que cumple el mismo turno.
-- Hoy atiende 30 mesas de Ref 10 y 2 de ellas tienen opinión de 5: cumple la de la semana, le haya tocado lo que le tocó.
insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta) values (:hana, 2, 'x2_hoy', 0, :'hoy', :'hoy');
delete from public.mis_personal where fecha = :'hoy' and employee_id = :hana;
select public.com_poner_mision(:hana, :'hoy', 1, 1, 'diaria', null, true, :m901) \g /dev/null
select public.mis_saldo(:hana) as h0 \gset
select pg_temp.pasada(:hana, pg_temp.a_las(:'hoy', 12 + g / 100.0)) from generate_series(1, 30) g \g /dev/null
insert into public.opiniones (order_id, token, rating, answered_at, created_at)
select o.id, 'p8-h' || o.id, 5, pg_temp.a_las(:'hoy', 13), pg_temp.a_las(:'hoy', 13)
from (select id from public.pos_orders where opened_by = :hana and closed_at >= public.mis_turno_ini(:'hoy') order by id limit 2) o;
select public.mis_revisar(:hana, :'hoy', false) as rv \gset
select id as lsem from public.mis_logros where employee_id = :hana and fecha = :'hoy' and nivel = 20 \gset
select prueba.ok(:rv = 2 and (select logro_id = :lsem from public.mis_semana where employee_id = :hana and lunes = :'lunes')
  and (select puntos = 10 and extra = 0 from public.mis_logros where id = :lsem)
  and public.mis_saldo(:hana) = :h0 + 2 * 2 + 10,
  's2: cumple la del día (2 tokens, ×2 con la Taza) y la de la semana: 10 tokens, que la Taza no multiplica');
select prueba.ok((select count(*) filter (where c.item_id = 'pack-chef') = 1 and count(*) filter (where c.item_id like 'ficha-%') = 1 and count(*) = 2
                         and bool_and(c.origen = 'cofre' and c.datos ->> 'mision' = 'semana')
                  from public.drp_cartas c where c.employee_id = :hana and (c.datos ->> 'logro')::bigint = :lsem),
  's2: y en la mochila, 1 Chef pack y 1 ficha de póker');
select public.mis_revisar(:hana, :'hoy', false) as rv2 \gset
select prueba.ok(:rv2 = 0 and (select count(*) from public.mis_logros where employee_id = :hana and nivel = 20) = 1 and public.mis_saldo(:hana) = :h0 + 14,
  's2: se da una sola vez por semana');
select prueba.ok((select puntos from public.mis_ranking_filas(:'hoy') where employee_id = :hana) = 12,
  's2: en el Top maid cuentan la del día (2) y la de la semana (10); lo que sumó la Taza, no');
set role authenticated;
select public.mis_estado(:hana, '9505') as eh \gset
reset role;
select prueba.ok((:'eh'::jsonb -> 'semana' ->> 'hecha')::boolean and (:'eh'::jsonb -> 'semana' ->> 'actual')::numeric >= (:'eh'::jsonb -> 'semana' ->> 'meta')::numeric
  and :'eh'::jsonb -> 'semana' ->> 'texto' = :'sh_texto' and (:'eh'::jsonb -> 'semana' ->> 'puntos')::int = 10
  and (:'eh'::jsonb -> 'semana' ->> 'domingo')::date = :'lunes'::date + 6
  and exists (select 1 from jsonb_array_elements(:'eh'::jsonb -> 'nuevos') n where (n ->> 'slot')::int = 20 and (n ->> 'puntos')::int = 10),
  's2: la tablet ve su misión de la semana cumplida y la celebra (lugar 20)');
select prueba.ok(exists (select 1 from public.log_ganados where employee_id = :hana and logro_id = 81)
                 or coalesce((public.log_medir(:hana) -> '81' ->> 0)::int, 0) >= 1,
  's2: la del día y la de la semana el mismo turno dan el logro «Día perfecto»');
-- Se puede apagar: sin la misión de la semana, la tablet no la muestra y no se da
update public.pos_kv set value = value || '{"semanal": {"activa": false}}' where key = 'misiones';
select prueba.ok(public.mis_semana_estado(:luz, :'hoy') is null and not public.mis_semana_revisar(:luz, :'hoy'),
  's2: con «activa» en false, la misión de la semana no se muestra ni se da');
update public.pos_kv set value = value - 'semanal' where key = 'misiones';

-- ---------------------------------------------------------------- datos-parte8.sql: una sola vez en producción
-- Una base como la de producción antes de la Parte 8 (las metas de antes y niveles de estrellas guardados en los ajustes)
update public.mis_catalogo k set texto = x.texto, params = x.params::jsonb, nivel = x.nivel
from (values (46, 'Vende 1 ramen grande', '{"n": 1, "cat": "Ramen", "grande": true}', 1),
             (3, 'Cierra 5 comandas de $30 o más', '{"n": 5, "monto": 30, "n_dia": {"1": 3, "2": 2, "3": 2, "4": 3, "5": 3}}', 3),
             (53, 'Vende 2 del plato de la semana', '{"n": 2, "semana": true}', 2),
             (77, 'En 18 mesas, manda la comanda antes de 5 minutos', '{"n": 18, "minutos": 5}', 3)) x(numero, texto, params, nivel)
where k.numero = x.numero;
update public.mis_catalogo set params = '{"n": 9, "cat": "Postres"}' where numero = 28;   -- (alguien ya la cambió: se respeta)
update public.pos_kv set value = value || '{"estrellas_niveles": [3, 8, 15, 30, 50]}' where key = 'misiones';
delete from public.pos_kv where key = 'parte8';
\ir ../datos-parte8.sql
select prueba.ok((select texto = 'Vende 2 ramen grandes' and params ->> 'n' = '2' from public.mis_catalogo where numero = 46)
  and (select texto = 'Cierra 4 comandas de $30 o más' and params ->> 'n' = '4' and params -> 'n_dia' ->> '2' = '2' from public.mis_catalogo where numero = 3)
  and public.mis_texto_dia((select texto from public.mis_catalogo where numero = 3), (select params from public.mis_catalogo where numero = 3), '2026-12-15') = 'Cierra 2 comandas de $30 o más'
  and (select nivel = 3 from public.mis_catalogo where numero = 53)
  and (select params ->> 'n' = '14' and texto = 'En 14 mesas, manda la comanda antes de 5 minutos' from public.mis_catalogo where numero = 77)
  and (select params = '{"n": 9, "cat": "Postres"}'::jsonb from public.mis_catalogo where numero = 28)
  and not (select value ? 'estrellas_niveles' from public.pos_kv where key = 'misiones')
  and public.mis_ajustes() -> 'estrellas_niveles' = '[25, 150, 450, 1000, 2000]'::jsonb
  and exists (select 1 from public.pos_kv where key = 'parte8'),
  'datos-parte8.sql sube la #46, baja la #3 (entre semana sigue con lo suyo) y la #77, pasa la #53 a difícil, respeta la que alguien cambió (#28), quita los niveles de estrellas guardados y deja su marca');
-- La misión de la semana empieza el lunes que viene (hoy, si hoy es lunes): la de la semana ya empezada no se da
select (public.mis_ajustes() ->> 'semanal_desde')::date desde, public.tienda_lunes(public.mis_hoy()) esta \gset
delete from public.mis_semana where employee_id = :sol;
select public.mis_semana_asignar(:sol, public.mis_hoy());
select public.mis_semana_asignar(:sol, :'desde'::date + 2);
select prueba.ok(:'desde'::date = :'esta'::date + case when :'esta'::date < public.mis_hoy() then 7 else 0 end
  and extract(isodow from :'desde'::date) = 1
  and exists (select 1 from public.mis_semana where employee_id = :sol and lunes = :'desde'::date)
  and (:'esta'::date = :'desde'::date or (not exists (select 1 from public.mis_semana where employee_id = :sol and lunes = :'esta'::date)
                                          and public.mis_semana_estado(:sol, public.mis_hoy()) is null)),
  'datos-parte8.sql: la misión de la semana empieza el lunes ' || :'desde' || '; la de la semana ya empezada no se da ni se muestra');
update public.mis_catalogo set params = '{"n": 1, "cat": "Ramen", "grande": true}' where numero = 46;
\ir ../datos-parte8.sql
select prueba.ok((select params ->> 'n' = '1' from public.mis_catalogo where numero = 46), 'datos-parte8.sql corre una sola vez');

-- ---------------------------------------------------------------- p Gestión y permisos
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false) \gset x_
select public.gestion_misiones() -> 'hoy' as gh \gset
select prueba.ok(exists (select 1 from jsonb_array_elements(:'gh'::jsonb) x where (x ->> 'employee_id')::bigint = :mei and x ->> 'texto' = 'Atiende 3 comandas en el turno'
                         and (x ->> 'puntos')::int = 5),
  'p: Gestión ve la misión del día de cada una');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
set role authenticated;
select prueba.falla(format('select public.mis_asignar_persona(%s, current_date)', :mei), 'permission denied', 'p: la tablet no llama a mis_asignar_persona');
select prueba.falla(format('select public.mis_semana_revisar(%s, current_date)', :mei), 'permission denied', 'p: ni a mis_semana_revisar');
select prueba.falla(format('select public.mis_semana_valor(%s, current_date, current_date, %L)', :mei, 'mesas'), 'permission denied', 'p: ni a mis_semana_valor');
select prueba.falla(format('select public.drp_premio_semana(%s, 1)', :mei), 'permission denied', 'p: ni a los premios de las misiones');
reset role;
select set_config('request.jwt.claims', '', false) \gset x_
rollback;
\echo TODAS LAS PRUEBAS DE LA PARTE 8 PASARON
