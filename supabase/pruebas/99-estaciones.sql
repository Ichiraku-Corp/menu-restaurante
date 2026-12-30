-- Estaciones de cocina: cada pantalla ve solo los platos de su estación (por plato, por categoría o la principal)
\set ON_ERROR_STOP 1
\set QUIET 1
select (select id from public.employees where name = 'Mesera Prueba') mesera,
       (select id from public.pos_tables where active order by id offset 3 limit 1) mesa \gset
-- Tres platos sin tamaños de tres categorías distintas
select (array_agg(d.id order by d.category_id))[1] a, (array_agg(d.id order by d.category_id))[2] b, (array_agg(d.id order by d.category_id))[3] c,
       (array_agg(d.category_id order by d.category_id))[1] cat_a, (array_agg(d.category_id order by d.category_id))[2] cat_b
  from (select distinct on (category_id) id, category_id from public.dishes where available and jsonb_array_length(coalesce(variants, '[]'::jsonb)) = 0 order by category_id, id) d \gset
insert into public.kitchen_stations (name, position) values ('Ramen', 1), ('Sushi', 2), ('Bebidas y postres', 3);
select (select id from public.kitchen_stations where name = 'Ramen') ramen, (select id from public.kitchen_stations where name = 'Sushi') sushi,
       (select id from public.kitchen_stations where name = 'Bebidas y postres') barra \gset
update public.categories set station_id = :sushi where id = :cat_a;      -- la categoría del plato A va a Sushi
update public.dishes set station_id = :barra where id = :c;              -- el plato C va a la barra aunque su categoría no
-- La categoría del plato B no tiene estación: va a la principal (Ramen, la primera)

set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', :mesa) as o \gset
select public.pos_add(:mesera, '2222', :o, jsonb_build_array(jsonb_build_object('dish_id', :a, 'qty', 1), jsonb_build_object('dish_id', :b, 'qty', 2), jsonb_build_object('dish_id', :c, 'qty', 1)));
select public.pos_send(:mesera, '2222', :o);
reset role;
select (select id from public.pos_items where order_id = :o and dish_id = :a) ia, (select id from public.pos_items where order_id = :o and dish_id = :c) ic \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select (select x from jsonb_array_elements(public.pos_kitchen(:sushi) -> 'orders') x where (x ->> 'id')::bigint = :o) ks,
       (select x from jsonb_array_elements(public.pos_kitchen(:ramen) -> 'orders') x where (x ->> 'id')::bigint = :o) kr,
       (select x from jsonb_array_elements(public.pos_kitchen(:barra) -> 'orders') x where (x ->> 'id')::bigint = :o) kb,
       (select x from jsonb_array_elements(public.pos_kitchen(null) -> 'orders') x where (x ->> 'id')::bigint = :o) kt \gset
select prueba.ok(jsonb_array_length(:'ks'::jsonb -> 'items') = 1 and :ia = (:'ks'::jsonb -> 'items' -> 0 ->> 'id')::bigint,
  'Sushi ve solo el plato de su categoría');
select prueba.ok(jsonb_array_length(:'kr'::jsonb -> 'items') = 1 and (:'kr'::jsonb -> 'items' -> 0 ->> 'qty')::numeric = 2, 'lo que no tiene estación va a la principal (Ramen)');
select prueba.ok(jsonb_array_length(:'kb'::jsonb -> 'items') = 1 and :ic = (:'kb'::jsonb -> 'items' -> 0 ->> 'id')::bigint,
  'un plato con su propia estación va a esa (la barra), aunque su categoría no');
select prueba.ok(jsonb_array_length(:'kt'::jsonb -> 'items') = 3, '«Todas» muestra el pedido completo');
select prueba.ok((:'ks'::jsonb -> 'others' ->> 'Ramen')::int = 1 and (:'ks'::jsonb -> 'others' ->> 'Bebidas y postres')::int = 1, 'cada estación ve qué más lleva el pedido en las otras');
select prueba.ok((select (s ->> 'pending')::int from jsonb_array_elements(public.pos_kitchen(null) -> 'stations') s where (s ->> 'id')::bigint = :sushi) >= 1
             and jsonb_array_length(public.pos_kitchen(null) -> 'stations') = 3, 'trae las estaciones con sus platos pendientes');
select prueba.ok(public.pos_kitchen_ready(array[(:'ks'::jsonb -> 'items' -> 0 ->> 'id')::bigint]) = 1, 'Sushi marca su plato listo');
select prueba.ok(exists (select 1 from jsonb_array_elements(public.pos_kitchen(:sushi) -> 'recent') r where (r ->> 'id')::bigint = :ia)
             and (public.pos_kitchen(:sushi) -> 'today' ->> 'count')::int + (public.pos_kitchen(:ramen) -> 'today' ->> 'count')::int + (public.pos_kitchen(:barra) -> 'today' ->> 'count')::int
                 = (public.pos_kitchen(null) -> 'today' ->> 'count')::int
             and not exists (select 1 from jsonb_array_elements(public.pos_kitchen(:ramen) -> 'recent') r where (r ->> 'id')::bigint = (:'ks'::jsonb -> 'items' -> 0 ->> 'id')::bigint),
  '«Listos» y el promedio de hoy son de cada estación');
select prueba.falla('insert into public.kitchen_stations (name) values (''Hack'')', 'row-level security', 'una tablet no crea estaciones');
reset role;
-- Envases y bolsas: no pasan por cocina ni frenan «¡Listo!»; la tarjeta los muestra para empacar
insert into public.categories (name, no_kitchen) values ('Empaques prueba', true) returning id as cat_emp \gset
insert into public.dishes (category_id, name, price) values (:cat_emp, 'Bolsa prueba', 0.5) returning id as bolsa \gset
insert into public.dishes (category_id, name, price, station_id) values (:cat_emp, 'Té para llevar prueba', 2, :barra) returning id as te \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', null, 'Retira con bolsa') as ol \gset
select public.pos_add(:mesera, '2222', :ol, jsonb_build_array(jsonb_build_object('dish_id', :b, 'qty', 1), jsonb_build_object('dish_id', :bolsa, 'qty', 2), jsonb_build_object('dish_id', :te, 'qty', 1)));
select public.pos_send(:mesera, '2222', :ol);
select (select x from jsonb_array_elements(public.pos_kitchen(null) -> 'orders') x where (x ->> 'id')::bigint = :ol) kl \gset
select prueba.ok(jsonb_array_length(:'kl'::jsonb -> 'items') = 2 and not exists (select 1 from jsonb_array_elements(:'kl'::jsonb -> 'items') i where i ->> 'name' = 'Bolsa prueba'),
  'la bolsa no sale como plato por preparar (el té sí: tiene su propia estación aunque su categoría no pase por cocina)');
select prueba.ok(:'kl'::jsonb -> 'pack' = '["2 × Bolsa prueba"]'::jsonb, 'la tarjeta dice qué empacar (2 × Bolsa)');
reset role;
select o.day_number nl, (select array_agg(i.id) from public.pos_items i where i.order_id = o.id and i.dish_id <> :bolsa) cocinados from public.pos_orders o where o.id = :ol \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.ok(exists (select 1 from jsonb_array_elements(public.pos_listos() -> 'preparando') x where (x ->> 'n')::int = :nl), 'el pedido sale en «Preparando»');
select public.pos_kitchen_ready(:'cocinados'::bigint[]);
select prueba.ok(exists (select 1 from jsonb_array_elements(public.pos_listos() -> 'listos') x where (x ->> 'n')::int = :nl),
  'con lo que se cocina listo, pasa a «¡Listo!» aunque nadie marque la bolsa');
reset role;
update public.dishes set available = false where category_id = :cat_emp;
-- Una estación apagada: sus platos van a la principal
update public.kitchen_stations set active = false where id = :sushi;
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_add(:mesera, '2222', :o, jsonb_build_array(jsonb_build_object('dish_id', :a, 'qty', 1)));
select public.pos_send(:mesera, '2222', :o);
-- (lo agregado después sale en su propia tarjeta: se cuentan los platos de las dos)
select prueba.ok((select sum(jsonb_array_length(x -> 'items')) from jsonb_array_elements(public.pos_kitchen(:ramen) -> 'orders') x where (x ->> 'id')::bigint = :o) = 2
             and jsonb_array_length(public.pos_kitchen(null) -> 'stations') = 2, 'si se apaga una estación, sus platos van a la principal');
reset role;
update public.pos_items set ready_at = now() where order_id = :o and ready_at is null and status = 'enviado';
-- Barra (Edgar, 29/12): lo que no pasa por cocina pero tiene su estación (postres, bebidas que se sirven desde afuera)
-- sale para preparar solo en la pantalla de esa estación: no en «Todas» ni en la comanda impresa, y no frena «¡Listo!»
insert into public.categories (name, no_kitchen, station_id) values ('Postres prueba', true, :barra) returning id as cat_pos \gset
insert into public.dishes (category_id, name, price) values (:cat_pos, 'Mochi prueba', 3) returning id as mochi \gset
insert into public.categories (name, station_id) values ('Bebidas prueba', :barra) returning id as cat_beb \gset
insert into public.dishes (category_id, name, price, no_kitchen) values (:cat_beb, 'Agua prueba', 1, true) returning id as agua \gset
insert into public.dishes (category_id, name, price, station_id) values (:cat_beb, 'Milk Tea prueba', 4, :ramen) returning id as milk \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', null, 'Retira postre') as ob \gset
select public.pos_add(:mesera, '2222', :ob, jsonb_build_array(jsonb_build_object('dish_id', :b, 'qty', 1), jsonb_build_object('dish_id', :mochi, 'qty', 2),
  jsonb_build_object('dish_id', :agua, 'qty', 1), jsonb_build_object('dish_id', :milk, 'qty', 1)));
select public.pos_send(:mesera, '2222', :ob);
reset role;
select (select id from public.pos_items where order_id = :ob and dish_id = :mochi) imochi, (select id from public.pos_items where order_id = :ob and dish_id = :agua) iagua,
       (select id from public.pos_items where order_id = :ob and dish_id = :milk) imilk, (select id from public.pos_items where order_id = :ob and dish_id = :b) ib,
       (select day_number from public.pos_orders where id = :ob) nb \gset
select prueba.ok(not public.pos_a_cocina(:imochi) and not public.pos_a_cocina(:iagua) and public.pos_a_cocina(:imilk) and public.pos_a_cocina(:ib),
  'el postre y el agua no salen en la comanda impresa de cocina; el Milk Tea y el plato sí');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select (select x from jsonb_array_elements(public.pos_kitchen(:barra) -> 'orders') x where (x ->> 'id')::bigint = :ob) bb,
       (select x from jsonb_array_elements(public.pos_kitchen(null) -> 'orders') x where (x ->> 'id')::bigint = :ob) bt,
       (select x from jsonb_array_elements(public.pos_kitchen(:ramen) -> 'orders') x where (x ->> 'id')::bigint = :ob) br,
       (select s from jsonb_array_elements(public.pos_kitchen(null) -> 'stations') s where (s ->> 'id')::bigint = :barra) sb \gset
select prueba.ok(jsonb_array_length(:'bb'::jsonb -> 'items') = 2
             and :'bb'::jsonb -> 'items' @> jsonb_build_array(jsonb_build_object('id', :imochi, 'qty', 2), jsonb_build_object('id', :iagua, 'qty', 1)),
  'la barra ve para preparar el postre y el agua (y nada de la cocina)');
select prueba.ok(:'bb'::jsonb -> 'pack' = '[]'::jsonb, 'en la barra no se repiten como «Empacar»');
select prueba.ok((:'bb'::jsonb -> 'others' ->> 'Ramen')::int = 2, 'la barra ve que el pedido lleva 2 cosas en la cocina');
select prueba.ok(jsonb_array_length(:'bt'::jsonb -> 'items') = 2
             and :'bt'::jsonb -> 'items' @> jsonb_build_array(jsonb_build_object('id', :ib), jsonb_build_object('id', :imilk))
             and :'bt'::jsonb -> 'pack' = '[]'::jsonb and (:'bt'::jsonb -> 'others' ->> 'Bebidas y postres')::int = 2,
  '«Todas» (la cocina) no los muestra para preparar ni para empacar: solo dice que el pedido lleva 2 cosas en la barra');
select prueba.ok(jsonb_array_length(:'br'::jsonb -> 'items') = 2 and :'br'::jsonb -> 'items' @> jsonb_build_array(jsonb_build_object('id', :imilk)),
  'el Milk Tea de la cocina sale en la estación principal, no en la barra');
select prueba.ok((:'sb'::jsonb ->> 'pending')::int - (:'sb'::jsonb ->> 'todas')::int = 2, 'la barra cuenta sus 2 pendientes, pero no suman en «Todas»');
select prueba.ok(public.pos_kitchen_ready(array[:imochi]::bigint[]) = 1, 'la barra marca el postre listo');
select prueba.ok(exists (select 1 from jsonb_array_elements(public.pos_kitchen(:barra) -> 'recent') r where (r ->> 'id')::bigint = :imochi)
             and not exists (select 1 from jsonb_array_elements(public.pos_kitchen(null) -> 'recent') r where (r ->> 'id')::bigint = :imochi)
             and (public.pos_kitchen(:barra) -> 'today' ->> 'count')::int >= 1,
  'el postre listo sale en los «Listos» de la barra, no en los de la cocina');
select public.pos_kitchen_ready(array[:ib, :imilk]::bigint[]);
select prueba.ok(exists (select 1 from jsonb_array_elements(public.pos_listos() -> 'listos') x where (x ->> 'n')::int = :nb),
  'con lo de la cocina listo, el pedido pasa a «¡Listo!» aunque la barra no haya marcado el agua');
reset role;
update public.pos_items set ready_at = now() where order_id = :ob and ready_at is null and status = 'enviado';
update public.dishes set available = false where id in (:mochi, :agua, :milk);
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false);
select prueba.falla('select count(*) from public.kitchen_stations', 'permission denied', 'el público no ve las estaciones');
reset role;
delete from public.kitchen_stations;
select prueba.ok((select count(*) from public.categories where station_id is not null) = 0 and (select count(*) from public.dishes where station_id is not null) = 0,
  'al borrar las estaciones, platos y categorías quedan sin estación');
select set_config('request.jwt.claims', '', false);
\echo 'TODAS LAS PRUEBAS DE ESTACIONES PASARON'
