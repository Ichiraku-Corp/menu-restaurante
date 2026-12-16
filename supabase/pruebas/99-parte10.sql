-- Parte 10 del plan: la economía del juego (encuesta de Edgar, 14/12: el botín queda como está, las páginas pasan a 7 %, el
-- plato vale 2 veces sus ingredientes y los packs Chef, Special e Idol se venden por lo que traen):
--   p1 el botín sigue igual (1 punto = 1 %; 1, 2, 3 o 5 puntos por plato) y de lo que cae, 7 % son páginas y 64,5 % comunes;
--      la «dist» suma 1 y, en 3.000 tiradas seguras, las páginas salen cerca de 7 de cada 100
--   p2 un plato vale 2 veces lo que valen sus ingredientes al venderlos: Yakisoba (3 comunes y 1 poco común) 10, el Matcha
--      latte con un té dorado 18 (el triple), y el libro muestra ese mismo valor
--   p3 los packs Chef, Special e Idol se venden por 7, 7 y 10 tokens; Tokio, Dessert y Edo siguen a la mitad de lo que cuestan
--      (8); al instalar, las cartas que ya están en las mochilas toman el valor nuevo; si Gestión cambia el precio del Chef, su
--      venta sigue en 7 (y Gestión lo ve como fijo); vender un Chef pack da 7 tokens
--   p4 un potenciador que sale de una ficha no cuenta como compra de la semana
--   p5 la Taza de Shibu dice «Duplica los tokens de tus misiones» (puesta, duplica todos los días)
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
insert into public.pos_kv (key, value) values ('drops', '{"activo": true, "cocina": {"exito": 100, "piso": 0}}'::jsonb)
on conflict (key) do update set value = public.pos_kv.value || '{"activo": true, "cocina": {"exito": 100, "piso": 0}}'::jsonb;
select setseed(0.1014);
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala'), ('dueno@prueba.test', 'dueño') on conflict do nothing;
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Mei Diez', 'Maid', false, extensions.crypt('9301', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Mei Diez') mei, public.mis_hoy() hoy \gset
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
create function pg_temp.carta(p_emp bigint, p_item text, p_acabado text default '') returns bigint language sql as $$
  insert into public.drp_cartas (employee_id, item_id, acabado, tercios, origen, estado)
  select p_emp, i.id, p_acabado, i.tercios, 'prueba', 'mochila' from public.drp_items i where i.id = p_item returning id $$;

-- ---------------------------------------------------------------- p1) Lo que cae
-- (Edgar, 15/12: la página pasó a 20 % y entraron los tokens directos, 10 %, los dos sacados del común; ver 99-botin-tokens.sql)
select prueba.ok((public.drp_ajustes() -> 'dist' ->> 'pagina')::numeric = 0.20 and (public.drp_ajustes() -> 'dist' ->> 'comun')::numeric = 0.415
  and (public.drp_ajustes() -> 'dist' ->> 'tokens')::numeric = 0.10
  and (select sum(v::numeric) from jsonb_each_text(public.drp_ajustes() -> 'dist') e(k, v)) = 1
  and (public.drp_ajustes() -> 'botin' ->> 'por_punto')::numeric = 1
  and public.drp_puntos_item(4.5, null, false) = 1 and public.drp_puntos_item(9, null, false) = 2
  and public.drp_puntos_item(12, null, false) = 3 and public.drp_puntos_item(20, null, false) = 5,
  'p1: el botín sigue igual (1 punto = 1 %; 1, 2, 3 o 5 puntos por plato) y de lo que cae, 20 % son páginas, 10 % tokens y 41,5 % comunes');
create temp table caidas as select jsonb_array_elements(public.drp_tirar(:mei, 'tokio', 3000, 1, 'prueba', null, :'hoy', '{"seguro": true}'::jsonb)) c;
select prueba.ok((select count(*) from caidas) = 3000
  and abs((select count(*) from caidas where c ->> 'tipo' = 'receta') / 3000.0 - 0.20) < 0.03
  and abs((select count(*) from caidas where c ->> 'tipo' = 'tokens') / 3000.0 - 0.10) < 0.02,
  'p1: en 3.000 tiradas seguras las páginas salen cerca de 20 de cada 100 y los tokens cerca de 10 (salieron '
    || (select count(*) from caidas where c ->> 'tipo' = 'receta') || ' y ' || (select count(*) from caidas where c ->> 'tipo' = 'tokens') || ')');
delete from public.drp_cartas where employee_id = :mei;
delete from public.mis_puntos where employee_id = :mei and motivo = 'drp_tokens';

-- ---------------------------------------------------------------- p2) El plato vale 2 veces sus ingredientes
insert into public.drp_libro (employee_id, receta_id) values (:mei, 'yakisoba'), (:mei, 'matcha-latte');
select pg_temp.carta(:mei, 'fideos') a1, pg_temp.carta(:mei, 'verduras') a2, pg_temp.carta(:mei, 'cerdo') a3, pg_temp.carta(:mei, 'salsas') a4 \gset
set role authenticated;
select public.drp_estado(:mei, '9301') e1 \gset
select public.drp_cocinar(:mei, '9301', 'yakisoba') c1 \gset
reset role;
select prueba.ok((:'c1'::jsonb ->> 'vale')::int = 10
  and (select tercios from public.drp_cartas where id = (:'c1'::jsonb -> 'plato' ->> 'id')::bigint) = 30
  and (select (r ->> 'valor')::int from jsonb_array_elements(:'e1'::jsonb -> 'recetas') r where r ->> 'id' = 'yakisoba') = 10,
  'p2: la Yakisoba (fideos, verduras y salsas, 1 token cada uno, y cerdo, 2) vale 10 tokens, y el libro ya lo decía');
select pg_temp.carta(:mei, 'te', 'dorado') b1, pg_temp.carta(:mei, 'leche') b2, pg_temp.carta(:mei, 'azucar') b3 \gset
set role authenticated;
select public.drp_cocinar(:mei, '9301', 'matcha-latte') c2 \gset
reset role;
select prueba.ok((:'c2'::jsonb ->> 'vale')::int = 18 and (select acabado from public.drp_cartas where id = (:'c2'::jsonb -> 'plato' ->> 'id')::bigint) = 'dorado',
  'p2: con un té dorado el Matcha latte (3 comunes: 6 tokens) vale el triple, 18');

-- ---------------------------------------------------------------- p3) Lo que vale un pack al venderlo
select prueba.ok((select string_agg(id || ' ' || tercios / 3, ', ' order by id) from public.drp_items where tipo = 'pack')
    = 'pack-chef 7, pack-dessert 8, pack-edo 8, pack-idol 10, pack-special 7, pack-tokio 8'
  and (select string_agg(x ->> 'id' || ':' || (x ->> 'vende') || ':' || (x ->> 'fija'), ' ' order by x ->> 'id') from jsonb_array_elements(public.drp_precios() -> 'packs') x)
    = 'pack-chef:7:true pack-dessert:8:false pack-edo:8:false pack-idol:10:true pack-special:7:true pack-tokio:8:false',
  'p3: el Chef, el Special y el Idol se venden por 7, 7 y 10 (lo que traen); Tokio, Dessert y Edo, por 8 (la mitad de 15), y Gestión sabe cuáles son fijos');
-- una carta de antes (con el valor viejo) y otra instalación: toma el valor nuevo
insert into public.drp_cartas (employee_id, item_id, tercios, origen, estado) values (:mei, 'pack-special', 39, 'prueba', 'mochila') returning id as vieja \gset
\ir ../drops.sql
select prueba.ok((select tercios from public.drp_cartas where id = :vieja) = 21,
  'p3: al instalar, un Special pack que ya estaba en una mochila pasa a venderse por 7');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false) \gset x_
select public.gestion_drops_precios('{"packs": [{"id": "pack-chef", "precio": 24}, {"id": "pack-edo", "precio": 17}]}'::jsonb) gp \gset
select prueba.ok((select precio || ' ' || tercios from public.drp_items where id = 'pack-chef') = '24 21'
  and (select precio || ' ' || tercios from public.drp_items where id = 'pack-edo') = '17 27',
  'p3: si Gestión sube el Chef pack a 24, se sigue vendiendo por 7; el Edo a 17 pasa a venderse por 9 (la mitad, hacia arriba)');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
select pg_temp.carta(:mei, 'pack-chef') ch, public.mis_saldo(:mei) s0 \gset
set role authenticated;
select public.drp_vender(:mei, '9301', :ch) v1 \gset
reset role;
select prueba.ok((:'v1'::jsonb ->> 'ganados')::int = 7 and public.mis_saldo(:mei) = :s0 + 7, 'p3: vender un Chef pack da 7 tokens');

-- ---------------------------------------------------------------- p4) El potenciador de una ficha no gasta una compra del día
-- (desde el 16/12 no hay tope por semana: el que queda es el escondido de cada día, «dia»)
insert into public.pos_kv (key, value) values ('misiones', '{}'::jsonb) on conflict (key) do nothing;
update public.pos_kv set value = value || '{"comodines": {"desbloqueo": false, "vitrina": 0, "dia": 1}}'::jsonb where key = 'misiones';
select (select k.id from public.com_catalogo k where k.nivel is not null and public.com_listo(k.efecto) order by k.nivel, k.id limit 1) kx \gset
insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta, fuera, datos)
select :mei, k.id, k.efecto, 0, :'hoy', public.com_sin_fin(), true, '{"partida": 1, "juego": "ruleta", "ficha": true}'::jsonb
from public.com_catalogo k where public.com_movible(k.efecto) and k.id <> :kx order by k.id limit 1;
select coalesce(public.com_bloqueo(:mei, :'hoy', :kx, 9), 'libre') b1 \gset
insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta, fuera, datos)
select :mei, k.id, k.efecto, 5, :'hoy', :'hoy'::date + 6, true, '{}'::jsonb from public.com_catalogo k
where public.com_movible(k.efecto) and k.id <> :kx order by k.id desc limit 1;
select coalesce(public.com_bloqueo(:mei, :'hoy', :kx, 9), 'libre') b2 \gset
select prueba.ok(:'b1' = 'libre' and :'b2' = 'dia',
  'p4: con el tope del día en 1, el potenciador que salió de una ficha no lo gasta (después de comprar uno: «' || :'b2' || '»)');

-- ---------------------------------------------------------------- p5) La Taza de Shibu
select prueba.ok((select texto from public.com_catalogo where efecto = 'x2_hoy') = 'Duplica los tokens de tus misiones',
  'p5: la Taza de Shibu dice «Duplica los tokens de tus misiones» (puesta, duplica todos los días)');

rollback;
