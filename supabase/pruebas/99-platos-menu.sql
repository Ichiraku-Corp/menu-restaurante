-- Parte 6 del plan (Edgar, 13/12): los platos del menú en el libro de recetas.
--   m1 los 5 ingredientes nuevos son comunes (Café, Tapioca y Flor de jamaica de la Feria; Papa y Plátano de Edo), valen y
--      cuestan lo mismo que los otros comunes, y la Fruta ya no dice jamaica ni plátano
--   m2 el libro tiene 47 recetas: las 16 de antes y los 31 platos del menú en el orden de la carta (entradas, especiales,
--      ramen, sushi, postres y bebidas), cada una con su página y su plato, y con ingredientes normales que existen
--   m3 cada plato del menú va con su receta (el de su nombre y su categoría); de las 16 de antes, Gyozas, Taiyaki y Dangos
--      también; las otras 13, sin plato
--   m4 lo que vale cada plato nuevo (Parte 10: 2 veces lo que valen sus cartas al venderlas) y su página repetida (más
--      ingredientes, más vale)
--   m5 instalar drops.sql de nuevo no cambia nada; un plato que cambió de nombre en Gestión no pierde su receta; un plato que
--      se agrega después a la carta queda enlazado al instalar de nuevo, y si se borra, la receta queda sin plato
--   m6 la maid: pega la página del Bubble Tea, lo cocina con té, azúcar y tapioca, y su libro trae las 47 con su plato
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
grant usage on schema prueba to anon, authenticated;
grant execute on all functions in schema prueba to anon, authenticated;
begin;
select setseed(0.46);
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
update public.pos_orders set status = 'anulada' where status = 'abierta';
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Mei Menu', 'Maid', false, extensions.crypt('9601', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Mei Menu') mei \gset
-- Al cocinar nunca se quema (lo que se quema se prueba en 99-drops.sql) y la mochila con lugar de sobra
insert into public.pos_kv (key, value) values ('drops', '{"mochila": {"base": 200}, "cocina": {"exito": 100, "piso": 0, "repetida": 0}}'::jsonb)
on conflict (key) do update set value = '{"mochila": {"base": 200}, "cocina": {"exito": 100, "piso": 0, "repetida": 0}}'::jsonb;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
create function pg_temp.carta(p_emp bigint, p_item text) returns bigint language sql as $$
  select (public.drp_dar(p_emp, p_item, '', 'prueba', null) ->> 'id')::bigint $$;
-- Lo que vale el plato de una receta (como lo calcula drp_estado)
create function pg_temp.valor(p_receta text) returns int language sql stable as $$
  select public.drp_valor_plato((select sum((e ->> 'n')::int * public.drp_tercios_cocina(i.rareza))::int from public.drp_recetas r
                                 cross join jsonb_array_elements(r.ingredientes) e join public.drp_items i on i.id = e ->> 'item'
                                 where r.id = p_receta), false) $$;
-- Las recetas y las cartas tal como están (para ver que instalar de nuevo no cambia nada)
create function pg_temp.foto() returns jsonb language sql stable as $$
  select jsonb_build_object(
    'recetas', (select jsonb_object_agg(id, jsonb_build_array(nombre, dish_id, ingredientes, orden, activa)) from public.drp_recetas),
    'items', (select jsonb_object_agg(id, jsonb_build_array(tipo, nombre, rareza, zona, tercios, precio, base, receta, icono, insumos, orden, activo))
              from public.drp_items)) $$;

-- m1) Los ingredientes nuevos
select prueba.ok((select string_agg(id || ':' || nombre || ':' || zona || ':' || insumos, ' | ' order by orden) from public.drp_items
                  where id in ('cafe', 'tapioca', 'jamaica', 'papa', 'platano'))
     = 'cafe:Café:feria:Café | tapioca:Tapioca:feria:Perlas de tapioca | jamaica:Flor de jamaica:feria:Flor de jamaica | papa:Papa:edo:Papa | platano:Plátano:edo:Plátano maduro'
  and (select bool_and(tipo = 'ingrediente' and rareza = 'comun' and base is null and activo and icono = id)
       from public.drp_items where id in ('cafe', 'tapioca', 'jamaica', 'papa', 'platano'))
  and (select count(distinct (tercios, precio)) from public.drp_items where tipo = 'ingrediente' and rareza = 'comun') = 1
  and (select insumos from public.drp_items where id = 'fruta') = 'Mora, parchita, limón',
  'los 5 ingredientes nuevos son comunes (Café, Tapioca y Flor de jamaica de la Feria; Papa y Plátano de Edo), valen y cuestan lo mismo que los otros comunes, y la Fruta ya no dice jamaica ni plátano');

-- m2) El libro: 47 recetas en el orden de la carta
select prueba.ok((select count(*) from public.drp_recetas where activa) = 47
  and (select string_agg(id, ' ' order by orden) from public.drp_recetas where orden < 20)
     = 'ramen-shoyu ramen-miso yakisoba onigiri maki-roll oyakodon katsudon gyozas karaage ebi-tempura okonomiyaki taiyaki dango mochi-fresa matcha-latte purin'
  and (select string_agg(id, ' ' order by orden) from public.drp_recetas where orden >= 20)
     = 'pollo-saiyan pollo-kobayashi pollo-kyojuro imo-mochi asuka-corn-dog amaterasu kyubi tteokbokki '
       'ramen-hokage ramen-tonkotsu ramen-kakashi ramen-kisame ramen-chilly ramen-teuchi ramen-sanji ramen-luffy ramen-rengoku '
       'gompachiroll all-blue-roll roll-agatsuma tokyo-tiramisu fruit-sandu dorayaki japan-cake mochi '
       'limonada-rosa jugo-natural bubble-tea milk-tea te-verde jugo-sakura'
  and not exists (select 1 from public.drp_recetas r where r.activa
                  and (not exists (select 1 from public.drp_items i where i.id = 'receta-' || r.id and i.tipo = 'receta' and i.receta = r.id)
                       or not exists (select 1 from public.drp_items i where i.id = 'plato-' || r.id and i.tipo = 'plato' and i.receta = r.id and i.nombre = r.nombre)))
  and not exists (select 1 from public.drp_recetas r cross join jsonb_array_elements(r.ingredientes) e
                  where not exists (select 1 from public.drp_items i where i.id = e ->> 'item' and i.tipo = 'ingrediente' and i.base is null))
  and (select count(distinct e ->> 'item') from public.drp_recetas r cross join jsonb_array_elements(r.ingredientes) e
       where e ->> 'item' in ('cafe', 'tapioca', 'jamaica', 'papa', 'platano')) = 5,
  'el libro tiene 47 recetas: las 16 de antes y los 31 platos del menú en el orden de la carta (entradas, especiales, ramen, sushi, postres y bebidas), cada una con su página y su plato; todas usan ingredientes normales que existen, y los 5 nuevos se usan');

-- m3) Cada receta del menú con su plato. (Otras pruebas cambian nombres de platos de la carta de prueba y no lo deshacen: aquí
--     se enlazan de nuevo desde cero, como en una base recién instalada.)
update public.drp_recetas set dish_id = null where orden >= 20 or id in ('gyozas', 'taiyaki', 'dango');
\ir ../drops.sql
select prueba.ok(not exists (select 1 from public.drp_recetas r where r.orden >= 20
                   and case when r.dish_id is null then exists (select 1 from public.dishes d where d.name = r.nombre)
                            else (select d.name from public.dishes d where d.id = r.dish_id) is distinct from r.nombre end)
  and (select count(*) from public.drp_recetas where orden >= 20 and dish_id is not null) >= 25
  and (select string_agg(r.id || '=' || d.name, ' ' order by r.id) from public.drp_recetas r join public.dishes d on d.id = r.dish_id where r.orden < 20)
      = 'dango=Dangos gyozas=Gyozas taiyaki=Taiyaki'
  and (select c.name from public.drp_recetas r join public.dishes d on d.id = r.dish_id join public.categories c on c.id = d.category_id
       where r.id = 'ramen-tonkotsu') = 'Ramen',
  'cada plato del menú va con su receta (el de su nombre y su categoría; sin el plato en la carta, la receta queda sin enlace); de las 16 de antes, Gyozas, Taiyaki y Dangos también, y las otras 13 sin plato');

-- m4) Lo que vale cada plato y su página
select prueba.ok(pg_temp.valor('ramen-hokage') = 20 and pg_temp.valor('ramen-tonkotsu') = 16 and pg_temp.valor('pollo-saiyan') = 8
  and pg_temp.valor('kyubi') = 12 and pg_temp.valor('dorayaki') = 10 and pg_temp.valor('bubble-tea') = 6 and pg_temp.valor('te-verde') = 4
  and (select string_agg(i.id || ' ' || i.tercios, ', ' order by i.id) from public.drp_items i
       where i.id in ('receta-ramen-hokage', 'receta-milk-tea', 'receta-te-verde'))
      = 'receta-milk-tea 6, receta-ramen-hokage 9, receta-te-verde 3',
  'el plato vale 2 veces lo que valen sus cartas al venderlas (Hokage 20, Tonkotsu 16, Kyubi 12, Dorayaki 10, Pollo Saiyan 8, Bubble Tea 6, Té Verde 4) y la página repetida vale más si lleva más ingredientes (2 o 3: 1 token; 4: 2; 5 o más: 3)');

-- m5) Instalar de nuevo
reset role;
select pg_temp.foto() antes \gset
\ir ../drops.sql
select prueba.ok(pg_temp.foto() = :'antes'::jsonb, 'instalar drops.sql de nuevo no cambia ninguna receta ni ninguna carta');
select dish_id bubble from public.drp_recetas where id = 'bubble-tea' \gset
update public.dishes set name = 'Bubble Tea Nami' where id = :bubble;
-- (un plato del menú que no está en esta carta de prueba: se agrega después)
select (select id from public.categories where name = 'Postres') postres \gset
insert into public.dishes (category_id, name, price) values (:postres, 'Mochi', 3) returning id as mochi \gset
\ir ../drops.sql
select prueba.ok((select dish_id from public.drp_recetas where id = 'bubble-tea') = :bubble
  and (select dish_id from public.drp_recetas where id = 'mochi') = :mochi,
  'instalar de nuevo: el Bubble Tea que cambió de nombre en Gestión no pierde su receta, y el Mochi que se agregó a la carta queda con la suya');
delete from public.dishes where id = :mochi;
select prueba.ok((select dish_id is null and activa from public.drp_recetas where id = 'mochi'), 'si el plato se borra de la carta, la receta sigue en el libro, sin plato');

-- m6) La maid: pega la página del Bubble Tea y lo cocina
select pg_temp.carta(:mei, 'receta-bubble-tea') pag \gset
set role authenticated;
select public.drp_activar(:mei, '9601', :pag) a1 \gset
reset role;
select prueba.ok(:'a1'::jsonb ->> 'libro' = 'bubble-tea' and (:'a1'::jsonb ->> 'paginas')::int = 1 and (:'a1'::jsonb ->> 'total')::int = 47,
  'la página del Bubble Tea se pega en su libro (1 de 47)');
select pg_temp.carta(:mei, 'te') k1, pg_temp.carta(:mei, 'azucar') k2, pg_temp.carta(:mei, 'tapioca') k3 \gset
set role authenticated;
select public.drp_cocinar(:mei, '9601', 'bubble-tea') c1 \gset
select public.drp_estado(:mei, '9601') e1 \gset
reset role;
select prueba.ok((:'c1'::jsonb ->> 'vale')::int = 6
  and (select item_id = 'plato-bubble-tea' and origen = 'cocina' and estado = 'mochila' from public.drp_cartas where id = (:'c1'::jsonb -> 'plato' ->> 'id')::bigint)
  and (select bool_and(estado = 'usada') from public.drp_cartas where id in (:k1, :k2, :k3)),
  'cocina el Bubble Tea con té, azúcar y tapioca: el plato va a su mochila y vale 6 tokens (2 veces lo que valen las 3 cartas)');
select prueba.ok(jsonb_array_length(:'e1'::jsonb -> 'recetas') = 47
  and (select (r ->> 'dish_id')::bigint from jsonb_array_elements(:'e1'::jsonb -> 'recetas') r where r ->> 'id' = 'bubble-tea') = :bubble
  and (select (r ->> 'tiene')::boolean and (r ->> 'cocinadas')::int = 1 from jsonb_array_elements(:'e1'::jsonb -> 'recetas') r where r ->> 'id' = 'bubble-tea')
  and (select count(*) from jsonb_array_elements(:'e1'::jsonb -> 'recetas') r where r ->> 'dish_id' is not null)
      = (select count(*) from public.drp_recetas where dish_id is not null)
  and (:'e1'::jsonb -> 'libro' ->> 'total')::int = 47 and (:'e1'::jsonb -> 'libro' ->> 'paginas')::int = 1,
  'en la tablet, el libro trae las 47 recetas con su plato del menú (la fila de comida de la máquina usa su dibujo) y el Bubble Tea cocinado una vez');

rollback;
\echo TODAS LAS PRUEBAS DE LOS PLATOS DEL MENÚ PASARON
