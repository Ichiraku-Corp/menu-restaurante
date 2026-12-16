-- Parte 9, tanda A (Edgar aprobó el 13/12): 15 potenciadores de botín por la mesa.
--   c  el catálogo: los 15, con su precio, su rareza, desde el inicio, en los packs; ocupan un espacio y no vencen
--   p  los de póker (Par, Trío, Doble par, Full house, Cuatro de un tipo) miran las unidades de cada plato y se suman
--   f  Familia (×1,25 con 5 productos distintos), Hielera (4 bebidas), Lord valramero (3 ramen), El rey de los juegos
--      (2 Hokage: botín seguro)
--   n  Número 2 y Número 3 (por el número de la mesa; para llevar no tiene), El sol y La luna (por la hora del cobro),
--      Lentes 3D (los lunes) y el Despertador (la primera mesa del día)
--   v  la expendedora: el espacio de botín sale por rareza (1 de cada 5 días raro, 1 de cada 20 el legendario)
--   k  1 de cada 10 packs trae un potenciador guardado, que no cuenta como compra
--   s  permisos
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
grant usage on schema prueba to anon, authenticated;
grant execute on all functions in schema prueba to anon, authenticated;
begin;
select setseed(0.19);
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
update public.pos_orders set status = 'anulada' where status = 'abierta';
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Mei P9', 'Maid', false, extensions.crypt('9601', extensions.gen_salt('bf'))),
  ('Nami P9', 'Maid', false, extensions.crypt('9602', extensions.gen_salt('bf'))),
  ('Luz P9', 'Caja', true, extensions.crypt('9603', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Mei P9') mei, (select id from public.employees where name = 'Nami P9') nami,
       (select id from public.employees where name = 'Luz P9') luz, public.mis_hoy() hoy \gset
insert into public.pos_sessions (opened_by) select :luz where not exists (select 1 from public.pos_sessions where status = 'abierta');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
insert into public.pos_kv (key, value) values ('drops', '{"activo": true, "botin": {"por_punto": 1, "tope": 200}, "mochila": {"base": 200}, "fichas": {"chance": 0}}'::jsonb)
on conflict (key) do update set value = '{"activo": true, "botin": {"por_punto": 1, "tope": 200}, "mochila": {"base": 200}, "fichas": {"chance": 0}}'::jsonb;
insert into public.pos_kv (key, value) values ('misiones', '{}'::jsonb) on conflict (key) do nothing;
-- Los platos de la prueba: ramen (Ref 12, 3 puntos), té (Ref 3, 1 punto), mochi (Ref 6, 2), gyoza (Ref 8, 2), sushi (Ref 10, 3)
insert into public.dishes (category_id, name, price) values
  ((select id from public.categories where name = 'Ramen'), 'Ramen P9', 12), ((select id from public.categories where name = 'Bebidas'), 'Té P9', 3),
  ((select id from public.categories where name = 'Postres'), 'Mochi P9', 6), ((select id from public.categories where name = 'Entradas'), 'Gyoza P9', 8),
  ((select id from public.categories where name = 'Sushi'), 'Sushi P9', 10);
select (select id from public.pos_tables where number % 2 = 0 order by id limit 1) par_t, (select id from public.pos_tables where number % 2 = 1 order by id limit 1) impar_t \gset
-- Mesas de la prueba (área «P9»): las pares y las impares del 1 al 60
insert into public.pos_tables (area, number) select 'P9', g from generate_series(1, 60) g;
-- Una mesa libre par (0) o impar (1), o un para llevar (null), con esos platos, una unidad por nombre
create function pg_temp.mesa(p_emp bigint, p_paridad int, p_platos text[]) returns bigint language plpgsql as $$
declare o bigint; n text; m bigint;
begin
  if p_paridad is not null then
    select t.id into m from public.pos_tables t where t.area = 'P9' and t.number % 2 = p_paridad
      and not exists (select 1 from public.pos_orders x where x.table_id = t.id and x.status = 'abierta') order by t.number limit 1;
  end if;
  insert into public.pos_orders (kind, table_id, opened_by, status) values (case when p_paridad is null then 'llevar' else 'mesa' end, m, p_emp, 'abierta')
  returning id into o;
  foreach n in array p_platos loop
    insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status)
    select o, d.id, d.name, 1, d.price, 'enviado' from public.dishes d where d.name = n;
  end loop;
  return o;
end $$;
-- Lo que tiene puesto: cada efecto, en un espacio (sin comprarlo)
create function pg_temp.pone(p_emp bigint, p_efectos text[]) returns void language sql as $$
  delete from public.com_compras where employee_id = p_emp;
  insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta)
  select p_emp, k.id, k.efecto, 0, public.mis_hoy() - 1, public.com_sin_fin() from unnest(p_efectos) e join public.com_catalogo k on k.efecto = e $$;
create function pg_temp.ch(p_order bigint, p_emp bigint, p_fecha date, p_hora text default '2026-12-15 14:00') returns numeric language sql as $$
  select (public.drp_botin(p_order, p_emp, p_fecha, (p_hora || ' America/Caracas')::timestamptz) ->> 'chance')::numeric $$;
select (date_trunc('week', :'hoy'::date + 7))::date lunes, (date_trunc('week', :'hoy'::date + 7))::date + 1 martes \gset

-- ---------------------------------------------------------------- c El catálogo
select prueba.ok((select count(*) from public.com_catalogo where id between 45 and 59 and nivel = 0 and en_packs and public.com_listo(efecto)
                    and public.com_ocupa(efecto) and public.com_no_vence(efecto) and public.com_de_botin(efecto)) = 15
  and (select string_agg(id || ':' || puntos || ':' || rareza, ' ' order by id) from public.com_catalogo where id between 45 and 59)
      = '45:7:comun 46:6:comun 47:8:poco 48:7:comun 49:6:comun 50:8:poco 51:6:comun 52:7:comun 53:12:leg 54:9:poco 55:10:poco 56:15:raro 57:15:raro 58:10:poco 59:10:poco'
  and (select count(*) from public.com_catalogo where id < 45 and en_packs) = 0 and (select count(*) from public.com_catalogo where id < 45 and rareza <> 'comun') = 0,
  'c: los 15 potenciadores de la tanda A, con el precio y la rareza aprobados, desde el inicio, en los packs, ocupan un espacio y no vencen (los de antes quedan comunes y sin packs)');

-- ---------------------------------------------------------------- p Los de póker
select pg_temp.mesa(:mei, 0, array['Ramen P9', 'Ramen P9', 'Té P9']) p1,
       pg_temp.mesa(:mei, 0, array['Ramen P9', 'Ramen P9', 'Ramen P9', 'Té P9']) p2,
       pg_temp.mesa(:mei, 0, array['Ramen P9', 'Ramen P9', 'Ramen P9', 'Ramen P9']) p3,
       pg_temp.mesa(:mei, 0, array['Ramen P9', 'Ramen P9', 'Té P9', 'Té P9']) p4,
       pg_temp.mesa(:mei, 0, array['Ramen P9', 'Ramen P9', 'Ramen P9', 'Té P9', 'Té P9']) p5,
       pg_temp.mesa(:mei, 0, array['Ramen P9', 'Té P9', 'Mochi P9']) p6 \gset
select pg_temp.pone(:mei, '{}');
select prueba.ok(pg_temp.ch(:p1, :mei, :'martes') = 7 and pg_temp.ch(:p5, :mei, :'martes') = 11,
  'p: sin potenciadores, la mesa tiene solo sus puntos (2 ramen y un té: 7 %; 3 ramen y 2 tés: 11 %)');
select pg_temp.pone(:mei, '{bt_par}');
select prueba.ok(pg_temp.ch(:p1, :mei, :'martes') = 9 and pg_temp.ch(:p6, :mei, :'martes') = 6
  and public.drp_botin(:p1, :mei, :'martes') -> 'extras' @> '[{"efecto": "bt_par", "pct": 2, "nombre": "Par"}]'::jsonb
  and public.drp_botin(:p1, :mei, :'martes') -> 'objetos' = '["Par"]'::jsonb,
  'p: Par: +2 % con 2 del mismo plato (9 %); sin repetidos no suma; la lista de la mesa lo nombra');
select pg_temp.pone(:mei, '{bt_par,bt_trio,bt_cuatro}');
select prueba.ok(pg_temp.ch(:p1, :mei, :'martes') = 9 and pg_temp.ch(:p2, :mei, :'martes') = 10 + 5 and pg_temp.ch(:p3, :mei, :'martes') = 12 + 15,
  'p: Trío (+3 %) con 3 iguales y Cuatro de un tipo (+10 %) con 4, y se suman con el Par: 2 iguales 9 %, 3 iguales 15 %, 4 iguales 27 %');
select pg_temp.pone(:mei, '{bt_doble_par}');
select prueba.ok(pg_temp.ch(:p4, :mei, :'martes') = 8 + 8 and pg_temp.ch(:p1, :mei, :'martes') = 7,
  'p: Doble par: +8 % con 2 pares de platos distintos (2 ramen y 2 tés: 16 %); con un solo par no suma');
select pg_temp.pone(:mei, '{bt_full}');
select prueba.ok(pg_temp.ch(:p5, :mei, :'martes') = 11 + 12 and pg_temp.ch(:p3, :mei, :'martes') = 12
  and public.drp_botin(:p5, :mei, :'martes') -> 'extras' @> '[{"efecto": "bt_full", "puntos": 12}]'::jsonb
  and (public.drp_botin(:p5, :mei, :'martes') ->> 'puntos')::numeric = 23,
  'p: Full house: +12 puntos con 3 de un plato y 2 de otro (23 %); 4 iguales no es full house');
select pg_temp.pone(:mei, '{bt_par,bt_trio,bt_doble_par,bt_full}');
select prueba.ok(pg_temp.ch(:p5, :mei, :'martes') = 11 + 12 + 2 + 3 + 8,
  'p: se suman: un full house también cumple Par, Trío y Doble par (11 + 12 + 2 + 3 + 8 = 36 %)');
select pg_temp.pone(:mei, '{bt_par,bt_par}');
select prueba.ok(pg_temp.ch(:p1, :mei, :'martes') = 7 + 4, 'p: dos Par puestos suman dos veces (+4 %)');

-- ---------------------------------------------------------------- f Familia, Hielera, Lord valramero y El rey de los juegos
select pg_temp.mesa(:mei, 0, array['Ramen P9', 'Té P9', 'Mochi P9', 'Gyoza P9', 'Sushi P9']) f1,
       pg_temp.mesa(:mei, 0, array['Té P9', 'Té P9', 'Té P9', 'Té P9']) f2,
       pg_temp.mesa(:mei, 0, array['Té P9', 'Té P9', 'Té P9']) f3,
       pg_temp.mesa(:mei, 0, array['Hokage', 'Hokage']) f4,
       pg_temp.mesa(:mei, 0, array['Hokage', 'Té P9']) f5 \gset
select pg_temp.pone(:mei, '{bt_familia}');
select prueba.ok(pg_temp.ch(:f1, :mei, :'martes') = 13.8 and pg_temp.ch(:p6, :mei, :'martes') = 6
  and public.drp_botin(:f1, :mei, :'martes') -> 'extras' @> '[{"efecto": "bt_familia", "mult": 1.25}]'::jsonb,
  'f: Familia: con 5 platos distintos la chance vale ×1,25 (11 puntos → 13,8 %); con 3 distintos no');
select pg_temp.pone(:mei, '{bt_familia,bt_par}');
select prueba.ok(pg_temp.ch(:f1, :mei, :'martes') = 13.8, 'f: Familia multiplica lo que suman los demás (sin repetidos, el Par no suma)');
select pg_temp.pone(:mei, '{bt_hielera,bt_valramero}');
select prueba.ok(pg_temp.ch(:f2, :mei, :'martes') = 4 + 6 and pg_temp.ch(:f3, :mei, :'martes') = 3
  and pg_temp.ch(:p2, :mei, :'martes') = 10 + 10 and pg_temp.ch(:p1, :mei, :'martes') = 7,
  'f: Hielera (+6 %) con 4 bebidas o más (3 no) y Lord valramero (+10 %) con 3 ramen o más (2 no)');
select pg_temp.pone(:mei, '{bt_rey}');
select prueba.ok(pg_temp.ch(:f4, :mei, :'martes') = 100 and pg_temp.ch(:f5, :mei, :'martes') = 6
  and public.drp_botin(:f4, :mei, :'martes') -> 'extras' @> '[{"efecto": "bt_rey", "seguro": true}]'::jsonb,
  'f: El rey de los juegos: con 2 Hokage el botín es seguro (100 %); con 1 Hokage, solo sus puntos');
select pg_temp.pone(:mei, '{bt_rey,bt_familia}');
update public.pos_items set qty = 15 where order_id = :f4;  -- 2 líneas × 15 Hokage × 5 puntos = 150
select prueba.ok(pg_temp.ch(:f4, :mei, :'martes') = 150, 'f: con más de 100 % de puntos, El rey no la baja (150 %: botín seguro y 50 % de un 2.º)');

-- ---------------------------------------------------------------- n Número 2 y 3, El sol, La luna, Lentes 3D y Despertador
select pg_temp.mesa(:mei, 0, array['Té P9', 'Té P9', 'Mochi P9']) n1,
       pg_temp.mesa(:mei, 1, array['Té P9', 'Té P9', 'Mochi P9']) n2,
       pg_temp.mesa(:mei, null, array['Té P9', 'Té P9', 'Mochi P9']) n3 \gset
select pg_temp.pone(:mei, '{bt_num2}');
select prueba.ok(pg_temp.ch(:n1, :mei, :'martes') = 4 + 3 and pg_temp.ch(:n2, :mei, :'martes') = 4 and pg_temp.ch(:n3, :mei, :'martes') = 4,
  'n: Número 2: en mesa par, +1 % por cada producto (3 productos: +3 %); en mesa impar o para llevar, nada');
select pg_temp.pone(:mei, '{bt_num3}');
select prueba.ok(pg_temp.ch(:n2, :mei, :'martes') = 4 + 3 and pg_temp.ch(:n1, :mei, :'martes') = 4 and pg_temp.ch(:n3, :mei, :'martes') = 4,
  'n: Número 3: en mesa impar, +1 % por producto; en mesa par o para llevar, nada');
select pg_temp.pone(:mei, '{bt_sol,bt_luna}');
select prueba.ok(pg_temp.ch(:n1, :mei, :'martes', '2026-12-15 11:29') = 4 and pg_temp.ch(:n1, :mei, :'martes', '2026-12-15 11:30') = 13
  and pg_temp.ch(:n1, :mei, :'martes', '2026-12-15 16:59') = 13 and pg_temp.ch(:n1, :mei, :'martes', '2026-12-15 17:00') = 14
  and pg_temp.ch(:n1, :mei, :'martes', '2026-12-15 22:29') = 14 and pg_temp.ch(:n1, :mei, :'martes', '2026-12-15 22:30') = 4,
  'n: El sol: +9 puntos de 11:30 a. m. a 5 p. m.; La luna: +10 de 5 p. m. a 10:30 p. m. (hora de Venezuela del cobro)');
select pg_temp.pone(:mei, '{bt_lentes}');
select prueba.ok(pg_temp.ch(:n1, :mei, :'lunes') = 4 + 15 and pg_temp.ch(:n1, :mei, :'martes') = 4,
  'n: Lentes 3D: los lunes cada mesa suma +15 puntos; los martes, nada');
select pg_temp.pone(:mei, '{bt_despertador}');
select prueba.ok(pg_temp.ch(:n1, :mei, :'hoy') = 4 + 20, 'n: Despertador: su primera mesa del día suma +20 puntos');
insert into public.pos_orders (kind, table_id, opened_by, status, opened_at, closed_at)
values ('mesa', :par_t, :mei, 'cobrada', greatest(public.mis_turno_ini(:'hoy'), now() - interval '30 minutes'),
        greatest(public.mis_turno_ini(:'hoy') + interval '1 second', now() - interval '1 minute'));
select prueba.ok(pg_temp.ch(:n1, :mei, :'hoy') = 4, 'n: si ya se le cobró otra mesa hoy, ya no es la primera: no suma');
select pg_temp.pone(:nami, '{bt_despertador}');
select pg_temp.mesa(:nami, 0, array['Té P9']) n4 \gset
select prueba.ok(pg_temp.ch(:n4, :nami, :'hoy') = 1 + 20,
  'n: el Despertador es de cada maid: la primera mesa de otra también suma');

-- ---------------------------------------------------------------- v La expendedora: el espacio de botín por rareza
create temp table sorteos as
select g, (select k.rareza from unnest(public.com_sorteo(:mei, '2040-01-01'::date + g, 0)) x(id) join public.com_catalogo k on k.id = x.id
           where public.com_de_botin(k.efecto) limit 1) rareza
from generate_series(0, 599) g;
select string_agg(rareza || ':' || n, ' ' order by rareza) dist from (select rareza, count(*) n from sorteos group by 1) z \gset
select prueba.ok((select count(*) filter (where rareza = 'leg') between 15 and 50 and count(*) filter (where rareza = 'raro') between 90 and 150
                    and count(*) filter (where rareza is null) = 0 from sorteos),
  'v: el espacio de botín: 1 de cada 20 días el legendario y 1 de cada 5 un raro; los demás días, común o poco común (' || :'dist' || ')');
select prueba.ok((select count(*) from (select distinct x.id from sorteos s, unnest(public.com_sorteo(:mei, '2040-01-01'::date + s.g, 0)) x(id)
                                          join public.com_catalogo k on k.id = x.id where k.id between 45 and 59) z) = 15,
  'v: en 600 días salieron los 15 de la tanda A en la expendedora');
select prueba.ok(cardinality(public.com_sorteo(:mei, '2040-01-01', 0)) = 3
  and (select count(*) from generate_series(0, 29) g
       where public.com_sorteo(:mei, '2040-01-01'::date + g, 0) <> public.com_sorteo(:nami, '2040-01-01'::date + g, 0)) >= 25,
  'v: la máquina sigue con 3 potenciadores por día, distintos para cada maid (Edgar, 14/12; sin «Cambiar»)');

-- ---------------------------------------------------------------- k Los packs
select pg_temp.pone(:mei, '{}');
update public.pos_kv set value = value || '{"pack_potenciador": 100}' where key = 'drops';
select (public.drp_dar(:mei, 'pack-tokio', '', 'prueba', null) ->> 'id')::bigint pk1 \gset
select public.drp_abrir(:mei, '9601', :pk1) ab1 \gset
select prueba.ok((:'ab1'::jsonb -> 'potenciador' ->> 'comodin')::int between 45 and 59
  and jsonb_array_length(:'ab1'::jsonb -> 'cartas') = 5
  and exists (select 1 from public.com_compras c where c.employee_id = :mei and c.id = (:'ab1'::jsonb -> 'potenciador' ->> 'id')::bigint
                and not c.fuera and c.puntos = 0 and (c.datos ->> 'pack')::bigint = :pk1 and c.hasta = public.com_sin_fin()),
  'k: un pack puede traer, además de sus 5 cartas, un potenciador de la tanda A, sin costo y, con un espacio libre, puesto (Edgar, 16/12) («' ||
  (:'ab1'::jsonb -> 'potenciador' ->> 'nombre') || '»)');
update public.pos_kv set value = value || '{"pack_potenciador": 0}' where key = 'drops';
select (public.drp_dar(:mei, 'pack-tokio', '', 'prueba', null) ->> 'id')::bigint pk2 \gset
select prueba.ok(not (public.drp_abrir(:mei, '9601', :pk2) ? 'potenciador'), 'k: con «pack_potenciador» en 0, el pack no trae potenciador');
-- Lo que sale de un pack no cuenta como compra: ni para el tope de la semana ni para «ya lo compraste hoy»
update public.pos_kv set value = value || '{"comodines": {"semana": 1}}' where key = 'misiones';
select k.id hoy_id from unnest(public.com_sorteo(:mei, :'hoy', 0)) x(id) join public.com_catalogo k on k.id = x.id limit 1 \gset
insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta, fuera, datos)
select :mei, k.id, k.efecto, 0, :'hoy', public.com_sin_fin(), true, '{"pack": 1}' from public.com_catalogo k where k.id = :hoy_id;
select prueba.ok(coalesce(public.com_bloqueo(:mei, :'hoy', :hoy_id, 5), 'libre') not in ('semana', 'comprado'),
  'k: el potenciador de un pack no cuenta como compra (ni el tope de la semana ni «ya lo compraste hoy»)');
update public.pos_kv set value = value - 'comodines' where key = 'misiones';

-- ---------------------------------------------------------------- s Permisos
select prueba.ok(not has_function_privilege('authenticated', 'public.drp_pack_potenciador(bigint,bigint)', 'execute')
  and not has_function_privilege('anon', 'public.drp_pack_potenciador(bigint,bigint)', 'execute'),
  's: el potenciador de los packs solo lo da la base');

reset role;
select set_config('request.jwt.claims', '', false) \gset x_
rollback;
\echo TODAS LAS PRUEBAS DE LA TANDA A DE LA PARTE 9 PASARON
