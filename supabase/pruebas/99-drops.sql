-- Drops de las mesas · Fase 1 (Edgar, 9/12; documento «Sistema de drops de las mesas — Fase 1»): el botín al cobrar (Edgar,
-- 10/12: puntos por plato y objetos de botín; las 5 estrellas y los cofres ya no tiran), las anulaciones, la mochila (vender, activar, cocinar y abrir packs), la
-- expendedora del día, el bolso, la regla de las mesas abiertas, la misión «Cocina 1 receta», los logros y Gestión.
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
grant usage on schema prueba to anon, authenticated;
grant execute on all functions in schema prueba to anon, authenticated;
begin;
select setseed(0.42);
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala'), ('dueno@prueba.test', 'dueño') on conflict do nothing;
update public.pos_orders set status = 'anulada' where status = 'abierta';
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Mei Drop', 'Maid', false, extensions.crypt('8301', extensions.gen_salt('bf'))),
  ('Nami Drop', 'Maid', false, extensions.crypt('8302', extensions.gen_salt('bf'))),
  ('Luz Drop', 'Maid', false, extensions.crypt('8303', extensions.gen_salt('bf'))),
  ('Sol Drop', 'Maid', false, extensions.crypt('8306', extensions.gen_salt('bf'))),
  ('Caja Drop', 'Caja', true, extensions.crypt('8304', extensions.gen_salt('bf'))),
  ('Kai Cocina', 'Cocinero', false, extensions.crypt('8305', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Mei Drop') mei, (select id from public.employees where name = 'Nami Drop') nami,
       (select id from public.employees where name = 'Luz Drop') luz, (select id from public.employees where name = 'Sol Drop') sol,
       (select id from public.employees where name = 'Caja Drop') caja, (select id from public.employees where name = 'Kai Cocina') kai,
       public.mis_hoy() hoy \gset
insert into public.pos_sessions (opened_by) select :caja where not exists (select 1 from public.pos_sessions where status = 'abierta');
insert into public.mis_puntos (employee_id, delta, motivo) select e, 100, 'prueba' from unnest(array[:mei, :nami, :luz]::bigint[]) e;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
-- Botín con 100 % por punto y tope 100 (cada mesa con puntos suelta un botín) para poder contar; los puntos y la chance de
-- verdad se prueban en 2 y 2b. La mochila con lugar de sobra: sus espacios se prueban en 12c
-- Al cocinar nunca se quema (éxito 100): lo que se quema se prueba en 17b. Las páginas que caen son siempre nuevas
-- (repetida 0): las repetidas se prueban en 17c
-- Cada botín que cae trae 1 ítem (cuantos): los 2, 3 o 5 ítems se prueban en 99-arreglos-juego.sql
-- Lo que sale de cada botín, como antes del 15/12 (la página al 7 % y sin tokens): la página al 20 % y los tokens directos
-- se prueban en 99-botin-tokens.sql
insert into public.pos_kv (key, value) values ('drops', '{"botin": {"por_punto": 100, "tope": 100}, "mochila": {"base": 200}, "cocina": {"exito": 100, "piso": 0, "repetida": 0}, "cuantos": {"1": 1}, "fichas": {"chance": 0}, "dist": {"comun": 0.645, "poco": 0.22, "pack": 0.05, "pagina": 0.07, "raro": 0.01, "leg": 0.005}}'::jsonb)
on conflict (key) do update set value = '{"botin": {"por_punto": 100, "tope": 100}, "mochila": {"base": 200}, "cocina": {"exito": 100, "piso": 0, "repetida": 0}, "cuantos": {"1": 1}, "fichas": {"chance": 0}, "dist": {"comun": 0.645, "poco": 0.22, "pack": 0.05, "pagina": 0.07, "raro": 0.01, "leg": 0.005}}'::jsonb;
insert into public.pos_kv (key, value) values ('misiones', '{}'::jsonb) on conflict (key) do nothing;
update public.pos_kv set value = value - 'comodines' - 'sin_mesas' - 'tienda_por_dia' - 'mejoras' where key = 'misiones';
-- Un pedido abierto de una maid: un plato de cada sección pedida, a Ref p_precio cada uno (sin mesa: para llevar)
create function pg_temp.pedido(p_emp bigint, p_area text, p_num int, p_cats text[], p_precio numeric) returns bigint
language plpgsql as $$
declare oid bigint; k text; mesa bigint;
begin
  select t.id into mesa from public.pos_tables t where t.area = p_area and t.number = p_num;
  insert into public.pos_orders (kind, label, status, opened_by, table_id)
  values (case when mesa is null then 'llevar' else 'mesa' end, 'Prueba drops', 'abierta', p_emp, mesa) returning id into oid;
  foreach k in array p_cats loop
    insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status, created_by)
    select oid, d.id, d.name, 1, p_precio, 'enviado', p_emp from public.dishes d join public.categories c on c.id = d.category_id
    where c.name = k order by d.id limit 1;
  end loop;
  return oid;
end $$;
-- Un plato del menú por su nombre, a Ref p_precio
create function pg_temp.item(p_order bigint, p_plato text, p_precio numeric, p_qty numeric default 1) returns void language sql as $$
  insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status, created_by)
  select p_order, d.id, d.name, p_qty, p_precio, 'enviado', o.opened_by from public.dishes d, public.pos_orders o
  where d.name = p_plato and o.id = p_order $$;
create function pg_temp.cobrar(p_order bigint) returns void language sql as $$
  update public.pos_orders set status = 'cobrada', closed_by = opened_by, closed_at = now() where id = p_order $$;
create function pg_temp.carta(p_emp bigint, p_item text, p_acabado text default '') returns bigint language sql as $$
  select (public.drp_dar(p_emp, p_item, p_acabado, 'prueba', null) ->> 'id')::bigint $$;
-- Saca de la mochila los ingredientes que tenga (para que cada prueba de cocina use solo las cartas que se le dan)
create function pg_temp.vaciar(p_emp bigint) returns void language sql as $$
  update public.drp_cartas c set estado = 'usada' from public.drp_items i
  where i.id = c.item_id and c.employee_id = p_emp and c.estado = 'mochila' and i.tipo = 'ingrediente' $$;

-- 1) El catálogo del documento
select prueba.ok((select count(*) from public.drp_items where tipo = 'ingrediente') = 41
  and (select count(*) from public.drp_items where tipo = 'ingrediente' and rareza = 'comun') = 21
  and (select count(*) from public.drp_items where tipo = 'ingrediente' and rareza = 'poco') = 8
  and (select count(*) from public.drp_items where tipo = 'ingrediente' and rareza = 'raro') = 7
  and (select count(*) from public.drp_items where tipo = 'ingrediente' and rareza = 'leg') = 5
  and (select count(*) from public.drp_recetas where activa) = 47 and (select count(*) from public.drp_items where tipo = 'receta') = 47
  and (select count(*) from public.drp_recetas where dish_id is not null and id in ('ramen-shoyu', 'ramen-miso', 'yakisoba', 'onigiri', 'maki-roll', 'oyakodon', 'katsudon', 'karaage', 'ebi-tempura', 'okonomiyaki', 'mochi-fresa', 'matcha-latte', 'purin')) = 0
  and (select count(*) from public.drp_items where tipo = 'plato') = 47 and (select count(*) from public.drp_items where tipo = 'pack') = 6
  and not exists (select 1 from public.drp_items i where i.tipo = 'ingrediente' and i.base is null
                  and not exists (select 1 from public.drp_recetas r cross join jsonb_array_elements(r.ingredientes) e where r.activa and e ->> 'item' = i.id))
  and not exists (select 1 from public.drp_items i where i.base is not null
                  and not exists (select 1 from public.drp_items b where b.id = i.base and b.zona = i.zona and b.base is null))
  and not exists (select 1 from public.drp_recetas r cross join jsonb_array_elements(r.ingredientes) e
                  where not exists (select 1 from public.drp_items i where i.id = e ->> 'item' and i.tipo = 'ingrediente' and i.base is null)),
  'el catálogo: 41 ingredientes (21 comunes, 8 poco comunes, 7 raros y 5 legendarios, cada premium de la zona de su normal), 47 recetas (las 16 de comida japonesa, de las que 13 no son platos del menú, y los 31 platos del menú de la Parte 6) que usan los 29 ingredientes normales, con su página y su plato, y 6 packs');
select prueba.ok((select array_agg(id order by id) from public.com_catalogo where public.com_de_botin(efecto))
      = array[32, 36, 37, 38, 39, 40, 41, 42, 43, 44] || array(select generate_series(45, 84))
  and (select bool_and(nivel = 0 and dias = 3 and public.com_listo(efecto)) from public.com_catalogo where public.com_de_botin(efecto))
  and (select string_agg(nombre || ' ' || puntos, ', ' order by id) from public.com_catalogo where id between 36 and 44)
      = 'Mazo de dangos 12, Calculabot 14, Cinta de Miso 14, Moño de Dango 12, Mando de Imo 14, Sello Hokage 19, Bento completo 16, Linterna de la tarde 9, Tarjeta de cliente 9',
  'los 10 objetos de botín (Edgar, 10/12): el Gato de la suerte y 9 nuevos, desde el inicio (nivel 0); ya no vencen y cuestan × 7 ÷ 3 días (Edgar, 13/12); más los 15 + 14 + 11 de la Parte 9');
select prueba.ok((select array_agg(id order by id) from public.com_catalogo where efecto like 'drp_%') = array[32, 33, 34, 35]
  and (select bool_and(dias = 3 and nivel is not null) from public.com_catalogo where efecto like 'drp_%')
  and (select string_agg(puntos::text, ' ' order by id) from public.com_catalogo where id between 32 and 35) = '16 12 14 19',
  'los 4 objetos del bolso en la expendedora: Gato de la suerte (16), Bolsillo extra (12), Olfato de chef (14) y Trébol de packs (19); ya no vencen (Edgar, 13/12: × 7 ÷ días)');
select prueba.ok((select not extra and activa and nivel = 1 and tipo = 'drp_cocina' from public.mis_catalogo where numero = 114)
  and (select not extra and not activa from public.mis_catalogo where numero = 58)
  and (select count(*) from public.mis_catalogo where extra) = 0
  and (select activa and not extra and nivel = 2 and tipo = 'drp_platos' and para = 'meseras' and params = '{"n": 3, "paginas": 3}'::jsonb
       from public.mis_catalogo where numero = 116),
  'Parte 8: ya no hay misión extra; «Cocina 1 receta» (#114) es una fácil más y «Vende 3 platos de tu libro» (#116), una regular; la #58 queda apagada');
-- Solo le salen a quien tiene las páginas que piden (con solo esas dos prendidas)
create temp table activas_drops as select id, activa from public.mis_catalogo;
update public.mis_catalogo set activa = (numero in (114, 116));
select public.mis_asignar_persona(:mei, :'hoy'::date + 40);
select prueba.ok(not exists (select 1 from public.mis_personal where employee_id = :mei and fecha = :'hoy'::date + 40),
  'sin páginas en el libro no le sale «Cocina 1 receta» ni «Vende 3 platos de tu libro»');
insert into public.drp_libro (employee_id, receta_id) select :mei, id from public.drp_recetas where dish_id is null order by orden limit 1;
select public.mis_asignar_persona(:mei, :'hoy'::date + 41);
select prueba.ok((select texto = 'Cocina 1 receta' and tipo = 'drp_cocina' and slot = 1 and puntos = 2 and origen = 'diaria'
                  from public.mis_personal where employee_id = :mei and fecha = :'hoy'::date + 41)
  and not exists (select 1 from public.com_candidatas(:mei, :'hoy'::date + 41, 2, 'prueba') x where x.numero = 116),
  'con una página le sale «Cocina 1 receta» (fácil, 2 tokens); «Vende 3 platos de tu libro» pide 3 páginas de platos de la carta');
insert into public.drp_libro (employee_id, receta_id) select :mei, id from public.drp_recetas where dish_id is not null order by orden limit 3;
select prueba.ok(exists (select 1 from public.com_candidatas(:mei, :'hoy'::date + 42, 2, 'prueba') x where x.numero = 116),
  'con 3 páginas de platos de la carta ya le puede salir «Vende 3 platos de tu libro»');
delete from public.drp_libro where employee_id = :mei;
delete from public.mis_personal where employee_id = :mei and fecha >= :'hoy'::date + 40;
-- De aquí en adelante, sin misiones (las de la base de la prueba se apagan) ni misión de la semana: los premios de las
-- misiones también son cartas (Parte 8; se prueban en 99-parte8.sql) y aquí se cuenta solo lo que sueltan las mesas
update public.mis_catalogo set activa = false;
update public.pos_kv set value = value || '{"semanal": {"activa": false}}' where key = 'misiones';

-- 2) Botín al cobrar (Edgar, 10/12): cada plato suma puntos según lo que se cobró (menos de Ref 5: 1; de 5 a 9: 2; de 10 a
--    15: 3; de 16 en adelante: 5; los empaques no suman) y al cobrar la mesa se tira una vez con esa chance (1 % por punto).
--    Más de 100 %: botín seguro y otra tirada con lo que sobra. (Aquí 100 % por punto: cada mesa con puntos suelta algo.)
select prueba.ok(public.drp_puntos_item(4.99, null, false) = 1 and public.drp_puntos_item(5, null, false) = 2 and public.drp_puntos_item(9.99, null, false) = 2
  and public.drp_puntos_item(10, null, false) = 3 and public.drp_puntos_item(15.99, null, false) = 3 and public.drp_puntos_item(16, null, false) = 5
  and public.drp_puntos_item(25, null, false) = 5 and public.drp_puntos_item(0, null, false) = 0 and public.drp_puntos_item(3, null, true) = 0
  and public.drp_puntos_item(25, 1::smallint, false) = 1 and public.drp_puntos_item(2, 0::smallint, false) = 0,
  'puntos de botín de un plato: menos de Ref 5, 1; de 5 a 9, 2; de 10 a 15, 3; de 16 en adelante, 5; un empaque no suma y Gestión puede fijar los de un plato');
insert into public.categories (name, no_kitchen) values ('Para llevar', true);
insert into public.dishes (category_id, name, price, no_kitchen) select id, 'Bolsa botín', 1, true from public.categories where name = 'Para llevar';
select pg_temp.pedido(:mei, 'Tokio', 1, array['Ramen', 'Bebidas', 'Ramen'], 15) o1, pg_temp.pedido(:mei, 'Feria', 1, array['Entradas', 'Ramen', 'Bebidas', 'Postres'], 10) o2,
       pg_temp.pedido(:mei, 'Tokio', 2, array['Bebidas'], 3) o3, pg_temp.pedido(:mei, null, 0, array['Ramen'], 20) o4,
       pg_temp.pedido(:mei, 'Edo', 1, array['Ramen', 'Ramen'], 30) o5,
       pg_temp.pedido(:kai, 'Edo', 2, array['Ramen'], 30) o6, pg_temp.pedido(:mei, null, 0, array['Para llevar'], 1) ob \gset
update public.pos_kv set value = value || '{"botin": {"por_punto": 1, "tope": 200}}'::jsonb where key = 'drops';
select prueba.ok((public.drp_botin(:o1, :mei, :'hoy') ->> 'puntos')::numeric = 9 and (public.drp_botin(:o1, :mei, :'hoy') ->> 'chance')::numeric = 9
  and jsonb_array_length(public.drp_botin(:o1, :mei, :'hoy') -> 'detalle') = 3
  and (public.drp_botin(:o2, :mei, :'hoy') ->> 'chance')::numeric = 12 and (public.drp_botin(:o3, :mei, :'hoy') ->> 'chance')::numeric = 1
  and (public.drp_botin(:o5, :mei, :'hoy') ->> 'chance')::numeric = 10 and (public.drp_botin(:ob, :mei, :'hoy') ->> 'chance')::numeric = 0
  and (public.drp_botin(:o1, :mei, :'hoy') ->> 'extra')::numeric = 0 and public.drp_botin(:o1, :mei, :'hoy') -> 'objetos' = '[]'::jsonb,
  'la mesa empieza en 0 % y cada punto es 1 %: 3 platos de Ref 15 = 9 %, 4 de Ref 10 = 12 %, una bebida de Ref 3 = 1 %, 2 ramen de Ref 30 = 10 %, solo la bolsa = 0 %');
update public.pos_kv set value = value || '{"botin": {"por_punto": 100, "tope": 100}}'::jsonb where key = 'drops';
select pg_temp.cobrar(o) from unnest(array[:o1, :o2, :o3, :o4, :o5, :o6, :ob]::bigint[]) o;
select prueba.ok((select n = 1 and zona = 'tokio' and motivo = 'mesa' and puntos = 9 and chance = 100 and avisado from public.drp_tiradas where order_id = :o1)
  and (select count(*) from public.drp_cartas where order_id = :o1 and origen = 'mesa') = 1
  and (select bool_and(c.tirada_id is not null and c.estado = 'mochila' and c.employee_id = :mei and (i.zona in ('tokio', 'feria') or i.tipo <> 'ingrediente'))
       from public.drp_cartas c join public.drp_items i on i.id = c.item_id where c.order_id = :o1),
  'al cobrar, una tirada con la chance de su botín (aquí 100 %): 1 carta de la lista de Tokio (ramen, postres y bebidas) en su mochila');
select prueba.ok((select n = 1 and zona = 'tokio' from public.drp_tiradas where order_id = :o2)
  and (select n = 1 and zona = 'tokio' from public.drp_tiradas where order_id = :o3)
  and (select n = 1 and zona = 'tokio' from public.drp_tiradas where order_id = :o4)
  and (select n = 1 and zona = 'edo' from public.drp_tiradas where order_id = :o5)
  and (select bool_and(i.zona = 'edo' or i.tipo <> 'ingrediente') from public.drp_cartas c join public.drp_items i on i.id = c.item_id where c.order_id = :o5)
  and not exists (select 1 from public.drp_tiradas where order_id = :o6) and not exists (select 1 from public.drp_tiradas where order_id = :ob),
  'Feria y para llevar sueltan lo de Tokio; Edo lo de Edo; ya no hay monto mínimo (una bebida de Ref 3 también tira); solo la bolsa (0 puntos) no tira; un cocinero no juega');
select prueba.ok(public.drp_mesa_cobrada(:o1) is null and (select count(*) from public.drp_tiradas where order_id = :o1) = 1,
  'cada comanda tira una sola vez');
-- más de 100 %: el botín es seguro y lo que sobra es la chance de un segundo
update public.pos_kv set value = value || '{"botin": {"por_punto": 100, "tope": 200}}'::jsonb where key = 'drops';
select pg_temp.pedido(:mei, 'Tokio', 3, array['Ramen'], 20) o7 \gset
select pg_temp.cobrar(:o7);
select prueba.ok((select n = 2 and chance = 200 and puntos = 5 from public.drp_tiradas where order_id = :o7)
  and (select count(*) from public.drp_cartas where order_id = :o7 and origen = 'mesa') = 2,
  'con 200 %: un botín seguro y un segundo con lo que pasa de 100 (aquí también seguro): 2 cartas');
-- tope del día: 30 mesas con botín por maid (aquí, las 6 que ya tiene)
update public.pos_kv set value = value || '{"tope_tiradas_dia": 6}'::jsonb where key = 'drops';
select pg_temp.pedido(:mei, 'Tokio', 4, array['Ramen'], 20) o7b \gset
select pg_temp.cobrar(:o7b);
select prueba.ok(not exists (select 1 from public.drp_tiradas where order_id = :o7b)
  and (select count(*) from public.drp_tiradas where employee_id = :mei and motivo = 'mesa') = 6,
  'tope de mesas con botín del día: la que lo pasa ya no tira');
update public.pos_kv set value = value - 'tope_tiradas_dia' where key = 'drops';
-- sin botín: la tirada queda guardada y la tablet lo avisa una vez (aquí con 0,1 %)
update public.pos_kv set value = value || '{"botin": {"por_punto": 0.05, "tope": 200}}'::jsonb where key = 'drops';
select pg_temp.pedido(:mei, 'Tokio', 7, array['Bebidas'], 3) o7c \gset
select pg_temp.cobrar(:o7c);
select id as t7c from public.drp_tiradas where order_id = :o7c \gset
select prueba.ok((select chance = 0.1 and puntos = 1 and resultado = '[]'::jsonb and not avisado from public.drp_tiradas where id = :t7c)
  and (select count(*) from jsonb_array_elements(public.drp_tablet(:mei) -> 'sin_botin') x
       where (x ->> 'tirada')::bigint = :t7c and x ->> 'mesa' = 'Tokio 7' and (x ->> 'chance')::numeric = 0.1) = 1,
  'sin botín: la tirada se guarda (1 punto, 0,1 %) y la tablet tiene el aviso «sin botín» de esa mesa');
set role authenticated;
select public.drp_botin_visto(:mei, '8301', array[:t7c]::bigint[]);
select prueba.falla(format('select public.drp_botin_visto(%s, %L, array[%s]::bigint[])', :mei, '0000', :t7c), 'PIN', 'sin el PIN no se marca');
reset role;
select prueba.ok(jsonb_array_length(public.drp_tablet(:mei) -> 'sin_botin') = 0 and (select avisado from public.drp_tiradas where id = :t7c),
  'el aviso «sin botín» ya mostrado no vuelve a salir');
update public.pos_kv set value = value || '{"botin": {"por_punto": 100, "tope": 100}}'::jsonb where key = 'drops';

-- 2b) Los objetos de botín (Edgar, 10/12) se combinan con lo que se vende: Cinta de Miso (+1 cada ramen), Moño de Dango
--     (+1 cada bebida o postre), Mando de Imo (+1 cada entrada, sushi o especial), Sello Hokage (+5 cada Hokage), Calculabot
--     (el primer plato vale doble), Bento completo (×1,5 con entrada, ramen, bebida y postre), Mazo de dangos (+5 % cada
--     Dango), Linterna de la tarde (+5 % de 3 a 6 p. m.), Tarjeta de cliente (+5 % con cliente con WhatsApp y permiso) y
--     el Gato de la suerte (+7 %)
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values ('Rin Drop', 'Maid', false, extensions.crypt('8307', extensions.gen_salt('bf')));
select id as rin from public.employees where name = 'Rin Drop' \gset
insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta)
select :rin, k.id, k.efecto, k.puntos, :'hoy', :'hoy'::date + 2 from public.com_catalogo k where public.com_de_botin(k.efecto) and k.id <= 44;
insert into public.customers (name, phone, marketing_consent) values ('Cliente botín', '04140000001', true) returning id as cli \gset
select pg_temp.pedido(:rin, 'Tokio', 6, array[]::text[], 0) o20 \gset
update public.pos_orders set customer_id = :cli where id = :o20;
select pg_temp.item(:o20, 'Chilly D Ace', 12);
select pg_temp.item(:o20, 'Hokage', 25);
select pg_temp.item(:o20, 'Dangos', 3);
select pg_temp.item(:o20, 'Limonada rosa', 3);
select pg_temp.item(:o20, 'Pollo Saiyan X', 12);
update public.pos_kv set value = value || '{"botin": {"por_punto": 1, "tope": 200}}'::jsonb where key = 'drops';
select public.drp_botin(:o20, :rin, :'hoy', (:'hoy'::date + time '16:00') at time zone 'America/Caracas') b20,
       public.drp_botin(:o20, :rin, :'hoy', (:'hoy'::date + time '20:00') at time zone 'America/Caracas') b20n \gset
select prueba.ok((select string_agg((d ->> 'puntos'), ',' order by o) from jsonb_array_elements(:'b20'::jsonb -> 'detalle') with ordinality x(d, o)) = '8,11,2,2,4'
  and (:'b20'::jsonb ->> 'puntos')::numeric = 41 and (:'b20'::jsonb ->> 'bento')::boolean
  and (:'b20'::jsonb ->> 'extra')::numeric = 22 and (:'b20'::jsonb ->> 'chance')::numeric = 63
  and jsonb_array_length(:'b20'::jsonb -> 'objetos') = 10
  and (select string_agg(e ->> 'nombre' || ' ' || (e ->> 'pct'), ', ' order by e ->> 'nombre') from jsonb_array_elements(:'b20'::jsonb -> 'extras') e)
      = 'Gato de la suerte 7, Linterna de la tarde 5, Mazo de dangos 5, Tarjeta de cliente 5'
  and (:'b20n'::jsonb ->> 'chance')::numeric = 58,
  'con los 10 objetos: ramen 3+1 y doble por ser el primero = 8, Hokage 5+1+5 = 11, Dangos 1+1, bebida 1+1, entrada 3+1; 27 ×1,5 (bento) = 41 puntos; +5 % Dango, +5 % tarde, +5 % cliente y +7 % Gato = 63 % (a las 8 p. m., 58 %)');
insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta) values (:rin, 32, 'drp_suerte', 7, :'hoy', :'hoy'::date + 2);
select (public.drp_botin(:o20, :rin, :'hoy', (:'hoy'::date + time '16:00') at time zone 'America/Caracas') ->> 'chance')::numeric as dos_gatos \gset
update public.pos_kv set value = jsonb_set(value, '{comodines}', coalesce(value -> 'comodines', '{}'::jsonb) || '{"suman": false}'::jsonb) where key = 'misiones';
select (public.drp_botin(:o20, :rin, :'hoy', (:'hoy'::date + time '16:00') at time zone 'America/Caracas') ->> 'chance')::numeric as sin_sumar \gset
update public.pos_kv set value = value #- '{comodines,suman}' where key = 'misiones';
update public.com_compras set fuera = true where employee_id = :rin and comodin_id = 42;
select (public.drp_botin(:o20, :rin, :'hoy', (:'hoy'::date + time '16:00') at time zone 'America/Caracas') ->> 'puntos')::numeric as sin_bento \gset
select prueba.ok(:dos_gatos = 70 and :sin_sumar = 63 and :sin_bento = 27,
  'dos Gatos suman +14 % (como los demás comodines; con «suman» apagado, uno); el Bento fuera del bolso ya no multiplica');
update public.pos_orders set status = 'anulada' where id = :o20;
update public.pos_kv set value = value || '{"botin": {"por_punto": 100, "tope": 100}}'::jsonb where key = 'drops';

-- 2c) Parte 7 (Edgar, 13/12): la receta de un plato en el libro de quien abrió la mesa suma +10 % de sus puntos por cada
--     nivel, desde el 1; los platos sin su receta en el libro suman lo de siempre
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values ('Zoe Drop', 'Maid', false, extensions.crypt('8319', extensions.gen_salt('bf')));
select id as zoe from public.employees where name = 'Zoe Drop' \gset
insert into public.drp_libro (employee_id, receta_id, nivel) values (:zoe, 'dango', 3), (:zoe, 'taiyaki', 5);
update public.pos_kv set value = value || '{"botin": {"por_punto": 1, "tope": 200}}'::jsonb where key = 'drops';
select pg_temp.pedido(:zoe, 'Tokio', 7, array[]::text[], 0) o21 \gset
select pg_temp.item(:o21, 'Dangos', 3, 2);
select pg_temp.item(:o21, 'Taiyaki', 12);
select pg_temp.item(:o21, 'Chilly D Ace', 12);
select public.drp_botin(:o21, :zoe, :'hoy') b21 \gset
select prueba.ok((select string_agg((d ->> 'puntos') || '/' || coalesce(d ->> 'nivel', '-'), ',' order by o)
                  from jsonb_array_elements(:'b21'::jsonb -> 'detalle') with ordinality x(d, o)) = '2.6/3,4.5/5,3/-'
  and (:'b21'::jsonb ->> 'puntos')::numeric = 10.1 and (:'b21'::jsonb ->> 'chance')::numeric = 10.1,
  'botín por nivel: 2 Dangos (1 punto) en nivel 3 = 2,6; Taiyaki (3) en nivel 5 = 4,5; Chilly D Ace sin su receta = 3; en total 10,1 %');
update public.drp_libro set nivel = 1 where employee_id = :zoe and receta_id = 'dango';
select prueba.ok((public.drp_botin(:o21, :zoe, :'hoy') ->> 'puntos')::numeric = 9.7,
  'desde el nivel 1 ya suma: los 2 Dangos en nivel 1 valen 2,2');
update public.pos_orders set status = 'anulada' where id = :o21;
update public.pos_kv set value = value || '{"botin": {"por_punto": 100, "tope": 100}}'::jsonb where key = 'drops';

-- 3) Solo la mesa da botín (Edgar, 10/12): las 5 estrellas del cliente y las misiones cumplidas ya no tiran
insert into public.opiniones (order_id, token) values (:o1, 'drp-prueba-1');
update public.opiniones set rating = 5 where order_id = :o1;
insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos) values
  (:nami, :'hoy', 1, 'Prueba fácil', 1), (:nami, :'hoy', 2, 'Prueba media', 2), (:nami, :'hoy', 3, 'Prueba difícil', 3);
select prueba.ok(not exists (select 1 from public.drp_tiradas where employee_id in (:mei, :nami) and motivo in ('cinco', 'cofre'))
  and not exists (select 1 from public.drp_cartas where employee_id in (:mei, :nami) and origen in ('cinco', 'cofre'))
  and to_regprocedure('public.drp_tras_opinion()') is null and to_regprocedure('public.drp_tras_logro()') is null,
  'solo la mesa da botín: 5 estrellas en el QR y las misiones cumplidas ya no tiran');

-- 5) La tablet: el aviso del drop (mis_estado) y la mochila (drp_estado), con PIN
set role authenticated;
select public.mis_estado(:mei, '8301') as m1 \gset
select public.drp_estado(:mei, '8301') as e1 \gset
reset role;
select prueba.ok((:'m1'::jsonb -> 'drops' ->> 'activo')::boolean and jsonb_array_length(:'m1'::jsonb -> 'drops' -> 'nuevos') > 0
  and (select bool_and(x ->> 'origen' in ('mesa', 'cinco', 'cofre')) from jsonb_array_elements(:'m1'::jsonb -> 'drops' -> 'nuevos') x)
  and exists (select 1 from jsonb_array_elements(:'m1'::jsonb -> 'drops' -> 'nuevos') x where x ->> 'mesa' = 'Tokio 1' and (x ->> 'chance')::numeric = 100)
  and (:'m1'::jsonb ->> 'mesas_abiertas')::int = 0,
  'mis_estado trae lo que soltaron sus mesas y todavía no se anunció (con la mesa, «Tokio 1», y su chance) y sus mesas abiertas');
select prueba.ok((:'e1'::jsonb ->> 'activo')::boolean
  and jsonb_array_length(:'e1'::jsonb -> 'cartas') = (select count(*) from public.drp_cartas where employee_id = :mei and estado = 'mochila')
  and (:'e1'::jsonb -> 'semana' ->> 'tope')::int = 0 and not (:'e1'::jsonb -> 'semana' ->> 'cerrada')::boolean and (:'e1'::jsonb -> 'bolso' ->> 'espacios')::int = 1
  and (:'e1'::jsonb -> 'bolso' ->> 'max')::int = 3 and (:'e1'::jsonb -> 'bolso' ->> 'precio')::int = 20
  and (:'e1'::jsonb -> 'mochila' ->> 'usados')::int = public.drp_pilas(:mei) and (:'e1'::jsonb -> 'mochila' ->> 'precio')::int = 15
  and jsonb_array_length(:'e1'::jsonb -> 'expendedora' -> 'ingredientes') = 3 and jsonb_array_length(:'e1'::jsonb -> 'expendedora' -> 'packs') = 3
  and jsonb_array_length(:'e1'::jsonb -> 'recetas') = 47
  and (select jsonb_object_agg(r ->> 'id', (r ->> 'valor')::int) from jsonb_array_elements(:'e1'::jsonb -> 'recetas') r)
      @> '{"ramen-shoyu": 16, "ramen-miso": 12, "yakisoba": 10, "onigiri": 6, "maki-roll": 10, "oyakodon": 8, "katsudon": 10, "gyozas": 10, "karaage": 6,
          "ebi-tempura": 8, "okonomiyaki": 10, "taiyaki": 8, "dango": 10, "mochi-fresa": 10, "matcha-latte": 6, "purin": 6}'::jsonb
  and (:'e1'::jsonb -> 'libro' ->> 'total')::int = 47 and (:'e1'::jsonb -> 'libro' ->> 'paginas')::int = 0,
  'la mochila: sus cartas y sus espacios, sin tope de la semana (Parte 9, Edgar 13/12), el bolso con 1 espacio (el 2.º cuesta 20 tokens; Edgar 10/12: las mejoras a la mitad), la mochila más grande 15, 3 ingredientes y 3 packs en la expendedora y las 47 recetas con lo que vale cada plato (Parte 10: 2 veces lo que valen sus ingredientes al venderlos)');
set role authenticated;
select public.drp_visto(:mei, '8301', array(select (x ->> 'id')::bigint from jsonb_array_elements(:'m1'::jsonb -> 'drops' -> 'nuevos') x), true);
reset role;
select prueba.ok(jsonb_array_length(public.drp_tablet(:mei) -> 'nuevos') = 0
  and (public.drp_tablet(:mei) ->> 'sin_ver')::int > 0,
  'el aviso ya mostrado no vuelve a salir; las cartas siguen «sin ver» en la mochila hasta que las mire');

-- 6) Vender (Parte 9, Edgar 13/12): a la mitad de lo que cuesta, hacia arriba, en tokens enteros; los packs también; sin tope,
--    salvo que Gestión ponga uno (la venta que lo pasa se hace igual y cierra la semana)
select pg_temp.carta(:luz, 'fideos') v1, pg_temp.carta(:luz, 'fideos') v2, pg_temp.carta(:luz, 'fideos') v3, pg_temp.carta(:luz, 'caldo') v4,
       pg_temp.carta(:luz, 'caldo-eterno') v5, pg_temp.carta(:luz, 'pack-tokio') v6, pg_temp.carta(:luz, 'receta-gyozas') v7,
       pg_temp.carta(:luz, 'huevo') v8, public.mis_saldo(:luz) s0 \gset
set role authenticated;
select public.drp_vender(:luz, '8303', :v1) r1 \gset
select public.drp_vender(:luz, '8303', :v2) r2 \gset
select public.drp_vender(:luz, '8303', :v3) r3 \gset
select public.drp_vender(:luz, '8303', :v4) r4 \gset
reset role;
select prueba.ok((:'r1'::jsonb ->> 'ganados')::int = 1 and (:'r1'::jsonb ->> 'guardado')::int = 0
  and (:'r2'::jsonb ->> 'ganados')::int = 1 and (:'r3'::jsonb ->> 'ganados')::int = 1 and (:'r3'::jsonb ->> 'guardado')::int = 0
  and (:'r4'::jsonb ->> 'ganados')::int = 2 and (:'r4'::jsonb ->> 'semana')::int = 15
  and public.mis_saldo(:luz) = :s0 + 5 and (select estado from public.drp_cartas where id = :v1) = 'vendida'
  and (select count(*) from public.mis_puntos where employee_id = :luz and motivo = 'drop_venta') = 4,
  'vender: cada común da 1 token entero (cuesta 2) y el poco común, 2 (cuesta 3)');
set role authenticated;
select public.drp_vender(:luz, '8303', :v6) r6 \gset
reset role;
select prueba.ok((:'r6'::jsonb ->> 'ganados')::int = 8 and (:'r6'::jsonb ->> 'semana')::int = 39, 'un pack se vende a la mitad de lo que cuesta: el Tokio pack (15) da 8');
set role authenticated;
select prueba.falla(format('select public.drp_vender(%s, %L, %s)', :luz, '8303', :v7), 'primero pega esta página', 'una página que no está en el libro no se vende');
select prueba.falla(format('select public.drp_vender(%s, %L, %s)', :luz, '8303', :v1), 'ya no está en tu mochila', 'una carta vendida no se vende otra vez');
select prueba.falla(format('select public.drp_vender(%s, %L, %s)', :mei, '8301', :v8), 'ya no está en tu mochila', 'ni se vende la carta de otra');
reset role;
update public.pos_kv set value = value || '{"tope_semana": 2}'::jsonb where key = 'drops';
set role authenticated;
select prueba.falla(format('select public.drp_vender(%s, %L, %s)', :luz, '8303', :v5), 'ya vendiste tus 2 tokens de esta semana', 'con la semana cerrada no se vende hasta el lunes');
reset role;
update public.pos_kv set value = value - 'tope_semana' where key = 'drops';
set role authenticated;
select public.drp_vender(:luz, '8303', :v5) r5 \gset
select public.drp_vender(:luz, '8303', :v8) r8 \gset
reset role;
select prueba.ok((:'r5'::jsonb ->> 'ganados')::int = 13 and not (:'r5'::jsonb ->> 'cerrada')::boolean and (:'r5'::jsonb ->> 'semana')::int = 78
  and (:'r8'::jsonb ->> 'ganados')::int = 1 and not (:'r8'::jsonb ->> 'cerrada')::boolean,
  'sin tope (Parte 9): un legendario (25) da 13 y se sigue vendiendo después de 25 tokens en la semana');

-- 7) Activar: la página pasa al libro (una repetida sube 1 nivel su receta: Parte 7); el especial se vuelve un legendario al azar
select pg_temp.carta(:mei, 'receta-matcha-latte') p1, pg_temp.carta(:mei, 'receta-matcha-latte') p2, pg_temp.carta(:mei, 'azucar', 'especial') x1,
       pg_temp.carta(:mei, 'azucar') x2 \gset
set role authenticated;
select public.drp_activar(:mei, '8301', :p1) a1 \gset
select public.drp_activar(:mei, '8301', :p2) a1b \gset
select public.drp_activar(:mei, '8301', :x1) a2 \gset
select prueba.falla(format('select public.drp_activar(%s, %L, %s)', :mei, '8301', :x2), 'no se activa', 'un ingrediente normal no se activa');
reset role;
select prueba.ok(:'a1'::jsonb ->> 'libro' = 'matcha-latte' and (:'a1'::jsonb ->> 'paginas')::int = 1 and (:'a1'::jsonb ->> 'total')::int = 47
  and exists (select 1 from public.drp_libro where employee_id = :mei and receta_id = 'matcha-latte')
  and (select estado from public.drp_cartas where id = :p1) = 'usada',
  'la página del Matcha latte pasa a su libro (1 de 47)');
select prueba.ok((:'a1b'::jsonb ->> 'subio')::boolean and (:'a1b'::jsonb ->> 'nivel')::int = 2 and :'a1b'::jsonb -> 'receta' ->> 'id' = 'matcha-latte'
  and (select nivel from public.drp_libro where employee_id = :mei and receta_id = 'matcha-latte') = 2
  and (select estado = 'usada' and (datos ->> 'subio')::boolean from public.drp_cartas where id = :p2),
  'una página repetida sube 1 nivel su receta (Parte 7): el Matcha latte pasa al nivel 2');
select prueba.ok((select i.rareza = 'leg' and i.tipo = 'ingrediente' and c.origen = 'especial' and c.estado = 'mochila'
                  from public.drp_cartas c join public.drp_items i on i.id = c.item_id where c.id = (:'a2'::jsonb -> 'carta' ->> 'id')::bigint)
  and (select estado from public.drp_cartas where id = :x1) = 'usada',
  'el azúcar especial se vuelve una copia de un legendario al azar');

-- 8) Cocinar: solo lo del libro; 2 veces lo que valen sus cartas al venderlas (Parte 10); dorado ×3; el neón tapa cualquier ingrediente
delete from public.mis_dia where fecha = :'hoy' and grupo = 'meseras' and nivel = 0;
insert into public.mis_dia (fecha, grupo, nivel, texto, tipo, params, puntos) values (:'hoy', 'meseras', 0, 'Cocina 1 receta', 'drp_cocina', '{"n": 1}', 1);
select pg_temp.vaciar(:mei);
select pg_temp.carta(:mei, 'te') k1, pg_temp.carta(:mei, 'leche') k2, pg_temp.carta(:mei, 'azucar') k3 \gset
set role authenticated;
select public.drp_cocinar(:mei, '8301', 'matcha-latte') c1 \gset
reset role;
select prueba.ok((:'c1'::jsonb ->> 'vale')::int = 6 and (:'c1'::jsonb ->> 'primera')::boolean
  and (select tercios = 18 and acabado = '' and estado = 'mochila' and origen = 'cocina' from public.drp_cartas where id = (:'c1'::jsonb -> 'plato' ->> 'id')::bigint)
  and (select bool_and(estado = 'usada') from public.drp_cartas where id in (:k1, :k2, :k3))
  and exists (select 1 from public.mis_logros where employee_id = :mei and fecha = :'hoy' and nivel = 0),
  'cocinar el Matcha latte (té, leche y azúcar, 1 token cada uno al venderlos): un plato que vale 6 tokens, la primera vez, y la misión extra «Cocina 1 receta» se cumple al momento');
select pg_temp.vaciar(:mei);
select pg_temp.carta(:mei, 'te', 'dorado') k4, pg_temp.carta(:mei, 'leche') k5, pg_temp.carta(:mei, 'azucar') k6 \gset
set role authenticated;
select public.drp_cocinar(:mei, '8301', 'matcha-latte') c2 \gset
reset role;
select prueba.ok((:'c2'::jsonb ->> 'vale')::int = 18 and not (:'c2'::jsonb ->> 'primera')::boolean
  and (select acabado from public.drp_cartas where id = (:'c2'::jsonb -> 'plato' ->> 'id')::bigint) = 'dorado',
  'con un té dorado el plato sale dorado y vale el triple (18)');
select pg_temp.vaciar(:mei);
select pg_temp.carta(:mei, 'arroz', 'neon') k7, pg_temp.carta(:mei, 'leche') k8, pg_temp.carta(:mei, 'azucar') k9 \gset
set role authenticated;
select public.drp_cocinar(:mei, '8301', 'matcha-latte') c3 \gset
reset role;
select prueba.ok((:'c3'::jsonb ->> 'vale')::int = 6 and (select estado from public.drp_cartas where id = :k7) = 'usada',
  'sin té, un arroz neón lo tapa (y el plato se valora con lo que vale el neón)');
select pg_temp.carta(:mei, 'receta-matcha-latte') p3 \gset
set role authenticated;
select prueba.falla(format('select public.drp_activar(%s, %L, %s)', :mei, '8301', :p3), 'ya está en nivel 5', 'en nivel 5 una página repetida ya no sube: se vende');
select public.drp_estado(:mei, '8301') e8 \gset
reset role;
select prueba.ok((:'c1'::jsonb ->> 'nivel_antes')::int = 2 and (:'c1'::jsonb ->> 'nivel')::int = 3 and (:'c1'::jsonb ->> 'subio')::boolean
  and (:'c2'::jsonb ->> 'nivel')::int = 4 and (:'c3'::jsonb ->> 'nivel')::int = 5
  and (select nivel from public.drp_libro where employee_id = :mei and receta_id = 'matcha-latte') = 5
  and (select (r ->> 'nivel')::int from jsonb_array_elements(:'e8'::jsonb -> 'recetas') r where r ->> 'id' = 'matcha-latte') = 5
  and (select r -> 'nivel' from jsonb_array_elements(:'e8'::jsonb -> 'recetas') r where r ->> 'id' = 'gyozas') = 'null'::jsonb
  and (select (c ->> 'nivel')::int from jsonb_array_elements(:'e8'::jsonb -> 'cartas') c where (c ->> 'id')::bigint = :p3) = 5,
  'cada plato que sale bien sube 1 nivel su receta (Parte 7): el Matcha latte pasa del 2 al 5 con 3 platos, y la tablet lo sabe (también en la página repetida)');
insert into public.drp_libro (employee_id, receta_id) values (:mei, 'ramen-shoyu');
select pg_temp.vaciar(:mei);
select pg_temp.carta(:mei, 'fideos') l1, pg_temp.carta(:mei, 'caldo-eterno') l2, pg_temp.carta(:mei, 'cerdo') l3, pg_temp.carta(:mei, 'naruto') l4,
       pg_temp.carta(:mei, 'cebollin') l5 \gset
set role authenticated;
select prueba.falla(format('select public.drp_cocinar(%s, %L, %L, %L)', :mei, '8301', 'ramen-shoyu', array[:l1, :l2, :l3]::text), 'elige 5 cartas', 'si elige cartas, tienen que ser las que pide la receta');
select prueba.falla(format('select public.drp_cocinar(%s, %L, %L, %L)', :mei, '8301', 'ramen-shoyu', array[:l1, :l2, :l3, :l4, :l1]::text), 'elige 5 cartas', 'sin repetir cartas');
select public.drp_cocinar(:mei, '8301', 'ramen-shoyu', array[:l1, :l2, :l3, :l4, :l5]) c4 \gset
select prueba.falla(format('select public.drp_cocinar(%s, %L, %L)', :mei, '8301', 'ramen-shoyu'), 'te faltan ingredientes: fideos', 'sin ingredientes dice cuáles faltan');
select prueba.falla(format('select public.drp_cocinar(%s, %L, %L)', :mei, '8301', 'gyozas'), 'todavía no está en tu libro', 'solo se cocina lo que está en el libro');
reset role;
select prueba.ok((:'c4'::jsonb ->> 'vale')::int = 38 and :'c4'::jsonb -> 'plato' ->> 'rareza' = 'leg'
  and (select datos ->> 'rareza' from public.drp_cartas where id = (:'c4'::jsonb -> 'plato' ->> 'id')::bigint) = 'leg',
  'un Ramen shoyu con caldo eterno vale 38 tokens (2 veces lo que valen sus cartas: 1 + 13 + 2 + 2 + 1) y sale con el marco morado de su carta más rara');
select pg_temp.carta(:mei, 'fruta') j1, pg_temp.carta(:mei, 'fruta') j2, pg_temp.carta(:mei, 'arroz') j3 \gset
insert into public.drp_libro (employee_id, receta_id) values (:mei, 'onigiri');
set role authenticated;
select prueba.falla(format('select public.drp_cocinar(%s, %L, %L, %L)', :mei, '8301', 'onigiri', array[:j1, :j2, :j3]::text), 'no sirve', 'una carta que no es de la receta (y no es neón) no sirve');
reset role;

-- 9) Abrir packs: la más rara al final
select pg_temp.carta(:nami, 'pack-tokio') q1, pg_temp.carta(:nami, 'pack-chef') q2, pg_temp.carta(:nami, 'pack-special') q3,
       pg_temp.carta(:nami, 'pack-idol') q4, pg_temp.carta(:nami, 'fideos') q5 \gset
set role authenticated;
select public.drp_abrir(:nami, '8302', :q1) b1 \gset
select public.drp_abrir(:nami, '8302', :q2) b2 \gset
select public.drp_abrir(:nami, '8302', :q3) b3 \gset
select public.drp_abrir(:nami, '8302', :q4) b4 \gset
select prueba.falla(format('select public.drp_abrir(%s, %L, %s)', :nami, '8302', :q1), 'ya no está en tu mochila', 'un pack se abre una sola vez');
select prueba.falla(format('select public.drp_abrir(%s, %L, %s)', :nami, '8302', :q5), 'no es un pack', 'un ingrediente no se abre');
reset role;
select prueba.ok(jsonb_array_length(:'b1'::jsonb -> 'cartas') = 5
  and (select bool_and(i.zona in ('tokio', 'feria')) from jsonb_array_elements(:'b1'::jsonb -> 'cartas') x join public.drp_items i on i.id = x ->> 'item')
  and (select count(*) from jsonb_array_elements(:'b1'::jsonb -> 'cartas') x where x ->> 'rareza' = 'comun') = 3
  and (select public.drp_rango(:'b1'::jsonb -> 'cartas' -> 4 ->> 'rareza')) >= 1
  and (select bool_and(public.drp_rango(:'b1'::jsonb -> 'cartas' -> 4 ->> 'rareza') >= public.drp_rango(x ->> 'rareza'))
       from jsonb_array_elements(:'b1'::jsonb -> 'cartas') x)
  and (select estado from public.drp_cartas where id = :q1) = 'usada',
  'Tokio pack: 5 cartas de ramen, postres y bebidas (3 comunes, 1 poco común y 1 sorpresa), la más rara al final');
select prueba.ok(jsonb_array_length(:'b2'::jsonb -> 'cartas') = 5
  and (select count(*) from jsonb_array_elements(:'b2'::jsonb -> 'cartas') x where x ->> 'tipo' = 'receta') = 1
  and (select count(*) from jsonb_array_elements(:'b2'::jsonb -> 'cartas') x where x ->> 'tipo' = 'ingrediente') = 4,
  'Chef pack: 1 página que no tiene y 4 ingredientes');
select prueba.ok(jsonb_array_length(:'b3'::jsonb -> 'cartas') = 5
  and exists (select 1 from jsonb_array_elements(:'b3'::jsonb -> 'cartas') x where x ->> 'acabado' in ('neon', 'dorado', 'especial')),
  'Special pack: 5 cartas, una con neón, dorado o especial');
select prueba.ok(jsonb_array_length(:'b4'::jsonb -> 'cartas') = 3
  and (select count(*) from jsonb_array_elements(:'b4'::jsonb -> 'cartas') x where x ->> 'rareza' = 'poco') = 2
  and (:'b4'::jsonb -> 'cartas' -> 2 ->> 'rareza') in ('raro', 'leg'),
  'Pack Legendario: 2 poco comunes y al final 1 raro asegurado (o legendario)');

-- 10) La expendedora del día (Edgar, 14/12: la de cada maid); cada oferta una vez por maid y por día
select prueba.ok((select count(*) from public.drp_vitrina(:'hoy', :luz)) = 6
  and (select array_agg(ref order by fila, slot) from public.drp_vitrina(:'hoy', :luz)) = (select array_agg(ref order by fila, slot) from public.drp_vitrina(:'hoy', :luz))
  and (select bool_and(precio > 0) from public.drp_vitrina(:'hoy', :luz))
  and (select rareza from public.drp_items where id = (select ref from public.drp_vitrina(:'hoy', :luz) where fila = 'ingredientes' and slot = 1)) = 'comun'
  and (select rareza from public.drp_items where id = (select ref from public.drp_vitrina(:'hoy', :luz) where fila = 'ingredientes' and slot = 3)) in ('raro', 'leg')
  and (select count(distinct (select string_agg(ref, ',' order by fila, slot) from public.drp_vitrina(:'hoy'::date + d, :luz))) from generate_series(0, 6) d) > 1,
  'la expendedora de la maid: 3 ingredientes (común, poco común y raro o legendario) y 3 packs, con precio, que cambian con el día');
-- Los precios, de la máquina de Luz (la que ve ella; sin maid sale otra)
select public.mis_saldo(:luz) s1, (select precio from public.drp_vitrina(:'hoy', :luz) where fila = 'packs' and slot = 1) pp,
       (select precio from public.drp_vitrina(:'hoy', :luz) where fila = 'ingredientes' and slot = 1) pi \gset
set role authenticated;
select public.drp_comprar(:luz, '8303', 'ingredientes', 1) t1 \gset
select public.drp_comprar(:luz, '8303', 'packs', 1) t2 \gset
select prueba.falla(format('select public.drp_comprar(%s, %L, %L, 1)', :luz, '8303', 'packs'), 'ya la compraste hoy', 'cada oferta, una vez al día');
select prueba.falla(format('select public.drp_comprar(%s, %L, %L, 1)', :luz, '8303', 'comida'), 'su botón de siempre', 'la comida y los objetos se compran con su botón de siempre');
select prueba.falla(format('select public.drp_comprar(%s, %L, %L, 9)', :luz, '8303', 'packs'), 'ya no está', 'una oferta que no existe');
select prueba.falla(format('select public.drp_comprar(%s, %L, %L, 2)', :sol, '8306', 'packs'), 'te faltan', 'sin puntos no se compra');
reset role;
select prueba.ok(:pi = 2 and public.mis_saldo(:luz) = :s1 - :pi - :pp
  and (select origen = 'tienda' and estado = 'mochila' from public.drp_cartas where id = (:'t1'::jsonb -> 'carta' ->> 'id')::bigint)
  and (select i.tipo from public.drp_cartas c join public.drp_items i on i.id = c.item_id where c.id = (:'t2'::jsonb -> 'carta' ->> 'id')::bigint) = 'pack',
  'comprar un ingrediente (el común cuesta 2: Parte 9) y un pack: van a la mochila y se descuentan los puntos');

-- 11) Mesas abiertas (Edgar, 13/12): con una mesa propia abierta la mochila se ve, se vende y se juega igual; lo único que
--     espera a que la termine es poner o sacar potenciadores de sus espacios (se prueba en 12, con el Gato de Luz)
select pg_temp.pedido(:sol, 'Feria', 9, array['Ramen'], 12) o8 \gset
insert into public.mis_puntos (employee_id, delta, motivo) values (:sol, 5, 'prueba');
select pg_temp.carta(:sol, 'fideos') w1 \gset
set role authenticated;
select public.drp_vender(:sol, '8306', :w1) is not null as vendio \gset
select public.jgo_tragamonedas(:sol, '8306') is not null as jugo \gset
select (public.drp_estado(:sol, '8306') ->> 'mesas_abiertas')::int as ma \gset
reset role;
select prueba.ok(:'vendio' and :'jugo' and :ma = 1,
  'con una mesa propia abierta se vende y se juega igual (Edgar, 13/12), y la mochila dice cuántas mesas le quedan');
select pg_temp.cobrar(:o8);

-- 12) El bolso (Edgar, 9/12): empieza con 1 espacio y cada espacio más se compra en la expendedora (20 y 40 tokens desde el 10/12), hasta
--     3; el nivel ya no suma. Los de un solo uso no ocupan; sacar uno deja lugar, pero ya no hace efecto
update public.pos_kv set value = value || '{"comodines": {"vitrina": 0, "semana": 10, "duelo_hasta": 24}}'::jsonb where key = 'misiones';
insert into public.mis_puntos (employee_id, delta, motivo) values (:luz, 160, 'prueba');
select public.mis_saldo(:luz) b0 \gset
select prueba.ok(public.com_espacios_de(:luz) = 1 and public.drp_precio_ampliar(:luz, 'bolso') = 20
  and public.com_ocupa('drp_suerte') and public.com_ocupa('x2_hoy') and not public.com_ocupa('x3_proxima') and not public.com_ocupa('mapa')
  and not public.com_ocupa('sorpresa') and not public.com_ocupa('cambio') and public.com_movible('drp_trebol') and not public.com_movible('bandera'),
  'el bolso empieza con 1 espacio (el nivel ya no suma) y el 2.º cuesta 20 tokens; ocupan los que duran, no los de un solo uso (Campana, Carta del menú, Galleta, Comandera)');
set role authenticated;
select public.drp_ampliar(:luz, '8303', 'bolso') am1 \gset
select public.drp_ampliar(:luz, '8303', 'bolso') am2 \gset
select prueba.falla(format('select public.drp_ampliar(%s, %L, %L)', :luz, '8303', 'bolso'), 'ya tienes todos los espacios de potenciador', 'los espacios de potenciador llegan hasta 3');
select prueba.falla(format('select public.drp_ampliar(%s, %L, %L)', :luz, '8303', 'cofre'), 'no se amplía', 'solo se amplían la mochila y el bolso');
reset role;
select prueba.ok((:'am1'::jsonb ->> 'espacios')::int = 2 and (:'am1'::jsonb ->> 'pagado')::int = 20 and (:'am2'::jsonb ->> 'espacios')::int = 3
  and (:'am2'::jsonb ->> 'pagado')::int = 40 and :'am2'::jsonb -> 'precio' = 'null'::jsonb and public.mis_saldo(:luz) = :b0 - 60
  and (select count(*) from public.mis_ampliaciones where employee_id = :luz and tipo = 'bolso') = 2,
  'comprar espacios del bolso: el 2.º cuesta 20 y el 3.º 40 (se descuentan de sus tokens), y ahí se acaba');
set role authenticated;
select public.com_comprar(:luz, '8303', 32) g1 \gset
select public.com_comprar(:luz, '8303', 33) g2 \gset
select public.com_comprar(:luz, '8303', 2) g3 \gset
select public.com_comprar(:luz, '8303', 3) is not null as campana \gset
-- lo que dura se pone solo en un espacio libre (Edgar, 16/12; ver 99-tienda-guardar.sql): ponerlo otra vez no cambia nada
select public.drp_bolso_mover(:luz, '8303', (:'g1'::jsonb ->> 'id')::bigint, true) is not null;
select public.drp_bolso_mover(:luz, '8303', (:'g2'::jsonb ->> 'id')::bigint, true) is not null;
select public.drp_bolso_mover(:luz, '8303', (:'g3'::jsonb ->> 'id')::bigint, true) is not null;
select public.com_comprar(:luz, '8303', 6) g6 \gset
select prueba.falla(format('select public.drp_bolso_mover(%s, %L, %s, true)', :luz, '8303', :'g6'::jsonb ->> 'id'), 'tus espacios de potenciador están llenos',
  'con los espacios de potenciador llenos no se pone otro que dura');
reset role;
select prueba.ok(not (:'g1'::jsonb ->> 'guardado')::boolean and (:'g6'::jsonb ->> 'guardado')::boolean and public.com_ocupados(:luz, :'hoy') = 3
  and (select fuera from public.com_compras where id = (:'g6'::jsonb ->> 'id')::bigint),
  'lo que dura se pone solo en un espacio libre y, con los espacios llenos, el Coletero espera en la mochila');
select prueba.ok(:'campana' and (public.drp_bolso(:luz, :'hoy') ->> 'suerte')::numeric = 0.10 and (public.drp_bolso(:luz, :'hoy') ->> 'bolsillo')::boolean,
  'la Campana de cocina (un solo uso) entra igual; el Gato de la suerte y el Bolsillo extra, puestos, están activos');
-- con una mesa propia abierta, lo puesto no se cambia (Edgar, 13/12)
insert into public.pos_orders (kind, label, status, opened_by) values ('mesa', 'Luz abierta', 'abierta', :luz) returning id as oluz \gset
set role authenticated;
select prueba.falla(format('select public.drp_bolso_mover(%s, %L, %s, false)', :luz, '8303', :'g1'::jsonb ->> 'id'),
  'con mesas abiertas no se cambian los potenciadores puestos: te queda 1 abierta', 'con una mesa propia abierta no se saca ni se pone un potenciador');
reset role;
update public.pos_orders set status = 'anulada' where id = :oluz;
set role authenticated;
select public.drp_bolso_mover(:luz, '8303', (:'g1'::jsonb ->> 'id')::bigint, false) is not null;
select public.drp_bolso_mover(:luz, '8303', (:'g6'::jsonb ->> 'id')::bigint, true) is not null as coletero \gset
select prueba.falla(format('select public.drp_bolso_mover(%s, %L, %s, true)', :luz, '8303', :'g1'::jsonb ->> 'id'), 'tus espacios de potenciador están llenos',
  'para volver a poner el Gato hay que sacar otro');
reset role;
select prueba.ok(:'coletero' and coalesce((public.drp_bolso(:luz, :'hoy') ->> 'suerte')::numeric, 0) = 0
  and (select fuera and hasta = public.com_sin_fin() from public.com_compras where id = (:'g1'::jsonb ->> 'id')::bigint)
  and public.com_ocupados(:luz, :'hoy') = 3,
  'el Gato en la mochila ya no hace efecto y espera sin vencer (Parte 3, Edgar 12/12); su lugar lo ocupó el Coletero');

-- 12c) La mochila tiene espacios (Edgar, 9/12): 10 al empezar (las cartas iguales van juntas), +2 por nivel y +4 por cada
--      «Mochila más grande» (30, 60 y 100 puntos, hasta 3). Lo que suelta una mesa y no cabe se pierde (el aviso lo dice);
--      comprar o abrir un pack que no cabe no se hace
update public.pos_kv set value = value || '{"mochila": {"base": 10, "por_nivel": 2, "mejora": 4, "precios": [30, 60, 100]}}'::jsonb where key = 'drops';
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values ('Kiki Drop', 'Maid', false, extensions.crypt('8307', extensions.gen_salt('bf')));
select id as kiki from public.employees where name = 'Kiki Drop' \gset
insert into public.mis_puntos (employee_id, delta, motivo) values (:kiki, 200, 'prueba');
select prueba.ok(public.drp_espacios(:kiki, 0) = 10 and public.drp_espacios(:kiki, 2) = 14 and public.drp_pilas(:kiki) = 0,
  'la mochila empieza con 10 espacios y suma 2 en cada nivel (en el nivel 2, 14)');
select count(pg_temp.carta(:kiki, x)) from unnest(array['arroz', 'nori', 'salsas', 'pollo', 'verduras', 'queso', 'empanizado', 'camaron', 'masa-gyoza', 'camaron-tempura']) x;
select pg_temp.carta(:kiki, 'arroz') is not null;
select prueba.ok(public.drp_pilas(:kiki) = 10 and (select count(*) from public.drp_cartas where employee_id = :kiki and estado = 'mochila') = 11,
  '10 cartas distintas y otro arroz: 11 cartas en 10 espacios (los 2 arroces van juntos)');
select public.drp_dar(:kiki, 'fideos', '', 'mesa', null) d1, public.drp_dar(:kiki, 'arroz', '', 'mesa', null) d2 \gset
select prueba.ok((:'d1'::jsonb ->> 'perdida')::boolean and not (:'d2'::jsonb ->> 'perdida')::boolean
  and (select estado from public.drp_cartas where id = (:'d1'::jsonb ->> 'id')::bigint) = 'perdida'
  and exists (select 1 from jsonb_array_elements(public.drp_tablet(:kiki) -> 'nuevos') n where (n ->> 'perdida')::boolean and n ->> 'item' = 'fideos'),
  'con la mochila llena, los fideos que suelta una mesa se pierden (y el aviso lo dice); otro arroz sí entra en su pila');
set role authenticated;
select prueba.falla(format('select public.drp_comprar(%s, %L, %L, 1)', :kiki, '8307', 'packs'), 'tu mochila está llena', 'con la mochila llena no se compra algo que no cabe');
reset role;
select pg_temp.carta(:kiki, 'pack-tokio') pk \gset
set role authenticated;
select prueba.falla(format('select public.drp_abrir(%s, %L, %s)', :kiki, '8307', :pk), 'no te caben las cartas del pack', 'un pack cuyas cartas no caben no se abre');
select public.drp_ampliar(:kiki, '8307', 'mochila') m1 \gset
select public.drp_ampliar(:kiki, '8307', 'mochila') m2 \gset
select public.drp_abrir(:kiki, '8307', :pk) ab \gset
select public.drp_ampliar(:kiki, '8307', 'mochila') m3 \gset
select prueba.falla(format('select public.drp_ampliar(%s, %L, %L)', :kiki, '8307', 'mochila'), 'ya está al máximo', 'la Mochila más grande se compra hasta 3 veces');
select public.drp_estado(:kiki, '8307') ek \gset
reset role;
select prueba.ok((select estado from public.drp_cartas where id = :pk) = 'usada' and jsonb_array_length(:'ab'::jsonb -> 'cartas') = 5
  and (:'m1'::jsonb ->> 'pagado')::int = 30 and (:'m1'::jsonb ->> 'espacios')::int = 14 and (:'m2'::jsonb ->> 'pagado')::int = 60
  and (:'m2'::jsonb ->> 'espacios')::int = 18 and (:'m3'::jsonb ->> 'pagado')::int = 100 and (:'m3'::jsonb ->> 'espacios')::int = 22
  and public.mis_saldo(:kiki) = 200 - 190
  and (:'ek'::jsonb -> 'mochila' ->> 'espacios')::int = 22 and (:'ek'::jsonb -> 'mochila' ->> 'usados')::int = public.drp_pilas(:kiki)
  and (:'ek'::jsonb -> 'mochila' ->> 'mejoras')::int = 3 and :'ek'::jsonb -> 'mochila' -> 'precio' = 'null'::jsonb,
  'la Mochila más grande da +4 espacios (30, 60 y 100 puntos): con 18 espacios el pack ya se abre; con la 3.ª tiene 22 y ahí se acaba');
update public.pos_kv set value = value || '{"mochila": {"base": 200}}'::jsonb where key = 'drops';

-- 12b) Las reglas del 9/12: el Dessert pack trae solo postres y bebidas; una mesa de Edo suelta solo lo de Edo; los
--      nombres nuevos y el Camarón tempura (ya no hay Langostino)
select pg_temp.carta(:nami, 'pack-dessert') qd \gset
set role authenticated;
select public.drp_abrir(:nami, '8302', :qd) bd \gset
reset role;
select prueba.ok(jsonb_array_length(:'bd'::jsonb -> 'cartas') = 5
  and (select bool_and(i.zona = 'feria') from jsonb_array_elements(:'bd'::jsonb -> 'cartas') x join public.drp_items i on i.id = x ->> 'item'),
  'Dessert pack: 5 cartas, todas de postres y bebidas');
select prueba.ok(public.drp_zona_orden(:o6) = 'edo' and public.drp_zonas('edo') = array['edo'] and public.drp_zonas('tokio') = array['tokio', 'feria']
  and public.drp_zonas(public.drp_zona_azar()) = array['tokio', 'feria', 'edo'],
  'Edo suelta lo de Edo; Tokio (y Feria, para llevar y delivery) ramen, postres y bebidas; «de cualquier zona» es de todas');
select prueba.ok((select string_agg(nombre, ', ' order by orden) from public.drp_items where tipo = 'pack')
                 = 'Tokio pack, Dessert pack, Edo pack, Chef pack, Special pack, Idol pack'
  and exists (select 1 from public.drp_items where id = 'camaron-tempura' and rareza = 'raro' and base = 'camaron')
  and not exists (select 1 from public.drp_items where id in ('langostino', 'pack-feria', 'pack-brillante', 'pack-legendario')),
  'los packs se llaman Tokio, Dessert, Edo, Chef, Special e Idol pack, y el raro del camarón es el Camarón tempura');

-- 13) La lista de la mesa: sus puntos de botín plato por plato, la chance al cobrar y lo que sale de cada botín
select pg_temp.pedido(:nami, 'Tokio', 5, array['Ramen', 'Bebidas'], 12) o9 \gset
update public.pos_kv set value = value || '{"botin": {"por_punto": 1, "tope": 200}}'::jsonb where key = 'drops';
set role authenticated;
select public.drp_lista(:nami, '8302', :o9) li \gset
select public.drp_lista(:mei, '8301', :o1) li1 \gset
reset role;
select prueba.ok(:'li'::jsonb ->> 'zona' = 'tokio' and (:'li'::jsonb ->> 'puntos')::numeric = 6 and (:'li'::jsonb ->> 'chance')::numeric = 6
  and jsonb_array_length(:'li'::jsonb -> 'detalle') = 2 and (:'li'::jsonb -> 'detalle' -> 0 ->> 'puntos')::numeric = 3
  and :'li'::jsonb -> 'hecha' = 'null'::jsonb and not (:'li'::jsonb ->> 'no_cuenta')::boolean and (:'li'::jsonb ->> 'por_punto')::numeric = 1
  and (:'li'::jsonb -> 'por_botin' ->> 'comun')::numeric = 0.645 and (:'li'::jsonb -> 'por_botin' ->> 'poco')::numeric = 0.22
  and (:'li'::jsonb -> 'por_botin' ->> 'pack')::numeric = 0.05 and (:'li'::jsonb -> 'por_botin' ->> 'pagina')::numeric = 0.07
  and (:'li'::jsonb -> 'por_botin' ->> 'raro')::numeric = 0.01 and (:'li'::jsonb -> 'por_botin' ->> 'leg')::numeric = 0.005
  and jsonb_array_length(:'li'::jsonb -> 'items') = 27 and :'li'::jsonb -> 'zonas' = '["tokio", "feria"]'::jsonb,
  'la lista de una mesa de Tokio con 2 platos de Ref 12: 6 puntos = 6 % de botín, plato por plato; de cada botín 64,5 % común, 22 % poco común, 5 % pack, 7 % página (Parte 10), 1 % raro y 0,5 % legendario; sus 27 ingredientes (Tokio y Feria, con el café, la tapioca y la jamaica de la Parte 6)');
select prueba.ok((:'li1'::jsonb -> 'hecha' ->> 'chance')::numeric = 100 and (:'li1'::jsonb -> 'hecha' ->> 'cartas')::int = 1,
  'la lista de una mesa ya cobrada dice con qué chance tiró y qué salió');
update public.pos_orders set channel = 'yummy' where id = :o9;
set role authenticated;
select (public.drp_lista(:nami, '8302', :o9) ->> 'no_cuenta')::boolean as yummy \gset
reset role;
update public.pos_orders set channel = 'propio' where id = :o9;
select prueba.ok(:'yummy', 'la lista avisa que un pedido de Yummy no da botín');
-- Las probabilidades de verdad: 3.000 tiradas al 20 % sueltan unas 600 cartas
select jsonb_array_length(public.drp_tirar(:caja, 'edo', 3000, 0.20, 'prueba', null, :'hoy')) as sim \gset
select prueba.ok(:sim between 520 and 680, 'al 20 %, 3.000 tiradas soltaron ' || :sim || ' cartas (se esperan unas 600)');
update public.pos_kv set value = value || '{"botin": {"por_punto": 100, "tope": 100}}'::jsonb where key = 'drops';

-- 14) La comida de la expendedora: 3 premios por día, de los de la semana
insert into public.tienda_items (nombre, puntos, ventana) values ('Prueba drop A', 5, 'fija'), ('Prueba drop B', 6, 'fija'), ('Prueba drop C', 7, 'fija'), ('Prueba drop D', 8, 'fija');
select prueba.ok((select count(*) from public.tienda_hoy(:'hoy')) = 3
  and not exists (select 1 from public.tienda_hoy(:'hoy') h where h.item_id not in (select v.item_id from public.tienda_vitrina(:'hoy') v union select public.tienda_vitrina_extra(:'hoy')))
  and (select count(*) from public.tienda_hoy(:'hoy') h join public.tienda_items t on t.id = h.item_id where t.ventana = 'premium' or h.extra) <= 1,
  'la comida de hoy: 3 de los premios de la semana (con nivel, como mucho uno)');
select (select v.item_id from public.tienda_vitrina(:'hoy') v where v.item_id not in (select h.item_id from public.tienda_hoy(:'hoy') h) limit 1) fuera_hoy \gset
set role authenticated;
select prueba.falla(format('select public.tienda_canjear(%s, %L, %s)', :mei, '8301', :fuera_hoy), 'no está hoy en la máquina', 'un premio de la semana que no salió hoy no se pide');
select jsonb_array_length(public.mis_estado(:mei, '8301') -> 'tienda') as nt \gset
reset role;
update public.pos_kv set value = value || '{"tienda_por_dia": 0}'::jsonb where key = 'misiones';
select prueba.ok(:nt = 3 and (select count(*) from public.tienda_hoy(:'hoy'))
                    = (select count(*) from public.tienda_vitrina(:'hoy'))
                      + case when public.mis_mejora('ventana') is not null and public.tienda_vitrina_extra(:'hoy') is not null then 1 else 0 end,
  'la tablet ve esos 3; con «tienda_por_dia» en 0, vuelven todos los de la semana (con la ventana extra)');
update public.pos_kv set value = value - 'tienda_por_dia' where key = 'misiones';

-- 15) Anular una comanda cobrada: sus cartas salen de la mochila y lo vendido se descuenta
select pg_temp.pedido(:sol, 'Edo', 3, array['Ramen'], 12) o10 \gset
select pg_temp.cobrar(:o10);
select (public.drp_dar(:sol, 'caldo', '', 'mesa', :o10) ->> 'id')::bigint as z1 \gset
delete from public.drp_ventas where employee_id = :sol;
set role authenticated;
select public.drp_vender(:sol, '8306', :z1) is not null;
reset role;
select public.mis_saldo(:sol) s2 \gset
update public.pos_orders set status = 'anulada' where id = :o10;
select prueba.ok((select bool_and(estado = 'anulada') from public.drp_cartas where order_id = :o10 and origen in ('mesa', 'cinco'))
  and public.mis_saldo(:sol) = :s2 - 2 and exists (select 1 from public.mis_puntos where employee_id = :sol and motivo = 'drop_anulado' and ref_id = :o10),
  'al anular una comanda cobrada, sus cartas salen de la mochila y lo que dio la que ya se vendió se descuenta (el caldo, 2 tokens: Parte 9)');

-- 16) Los logros nuevos: primera receta, libro completo, primer pack, primer raro y cien drops
select public.log_revisar(:mei) is not null, public.log_revisar(:nami) is not null;
select prueba.ok(exists (select 1 from public.log_ganados where employee_id = :mei and logro_id = 105)
  and exists (select 1 from public.log_ganados where employee_id = :mei and logro_id = 108)
  and exists (select 1 from public.log_ganados where employee_id = :nami and logro_id = 107)
  and not exists (select 1 from public.log_ganados where employee_id = :mei and logro_id in (106, 109))
  and (public.log_medir(:mei) -> '106') = '[3, 47]'::jsonb,
  'logros: Mei gana «Primera receta» y «Primer raro», Nami «Primer pack»; el libro completo va 3 de 47');

-- 17) Gestión: el resumen por maid y los ajustes con sus límites
-- (un drop de mesa que va seguro a «Últimos» de Gestión: el azar de las mesas de arriba puede no dar ningún raro, pack ni
-- página; desde la Parte 6 el catálogo es más grande y las tiradas de esta prueba salen distintas)
select public.drp_dar(:sol, 'chashu', '', 'mesa', null) is not null as dado \gset
update public.pos_kv set value = value || '{"botin": {"por_punto": 1, "tope": 200}}'::jsonb where key = 'drops';
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false) \gset x_
set role authenticated;
select public.gestion_drops() gd \gset
select prueba.falla($q$select public.gestion_drops_ajustes('{"dist": {"comun": 0.5, "poco": 0.2, "pack": 0.05, "pagina": 0.015, "raro": 0.01, "leg": 0.005}}')$q$,
  'tiene que sumar 1', 'la «dist» tiene que sumar 1');
select prueba.falla($q$select public.gestion_drops_ajustes('{"base": 2}')$q$, 'de 0 a 1', 'la base va de 0 a 1');
select prueba.falla($q$select public.gestion_drops_ajustes('{"botin": {"por_punto": 20, "tope": 200}}')$q$, 'por_punto (de 0,1 a 10', 'el botín por punto va de 0,1 a 10 %');
select prueba.falla($q$select public.gestion_drops_ajustes('{"botin": {"por_punto": 1, "tope": "mucho"}}')$q$, 'tope (de 100 a 300', 'el tope del botín es un número');
select (public.gestion_drops_ajustes('{"botin": {"por_punto": 2}}') -> 'botin') as gb \gset
select prueba.ok((:'gb'::jsonb ->> 'por_punto')::numeric = 2 and (:'gb'::jsonb ->> 'tope')::numeric = 200, 'cambiar solo el % por punto deja el tope como estaba');
select public.gestion_drops_ajustes('{"tope_semana": 20, "cualquier_cosa": 1}') ga \gset
-- los precios: por rareza (venta en tercios y expendedora en puntos) y cada pack; un valor malo no cambia nada
select prueba.falla($q$select public.gestion_drops_precios('{"vende": {"comun": 2}, "cuesta": {"raro": 0}}')$q$, 'expendedora (raro)', 'la expendedora no regala: de 1 punto para arriba');
select public.gestion_drops_precios('{"vende": {"poco": 1.5}}') is not null as gv \gset
select prueba.falla($q$select public.gestion_drops_precios('{"packs": [{"id": "pack-nada", "precio": 5}]}')$q$, 'no existe', 'un pack que no existe no se toca');
select public.gestion_drops_precios('{"vende": {"comun": 2}, "cuesta": {"raro": 9}, "packs": [{"id": "pack-tokio", "precio": 8}]}') gp \gset
reset role;
select prueba.ok((select tercios from public.drp_items where id = 'fideos') = 3 and (select tercios from public.drp_items where id = 'nori') = 3
  and (select precio from public.drp_items where id = 'chashu') = 9 and (select tercios from public.drp_items where id = 'chashu') = 15
  and (select precio from public.drp_items where id = 'pack-tokio') = 8 and (select tercios from public.drp_items where id = 'pack-tokio') = 12
  and (select precio from public.drp_items where id = 'pack-dessert') = 15 and (select tercios from public.drp_items where id = 'caldo') = 6
  and (:'gp'::jsonb -> 'vende' ->> 'comun')::int = 3 and (:'gp'::jsonb -> 'packs' -> 0 ->> 'precio')::int = 8
  and (:'gd'::jsonb -> 'precios' -> 'vende' ->> 'leg')::int = 39,
  'Gestión cambia lo que cuesta por rareza y cada pack (lo demás queda igual): la venta sale sola, la mitad hacia arriba (raro 9 → 5, Tokio 8 → 4); «vende» no se usa');
select prueba.ok((select (m ->> 'drops')::int > 0 and (m ->> 'cocinadas')::int = 4 and (m ->> 'tiradas')::int = 7 and (m ->> 'con_botin')::int = 6
                  from jsonb_array_elements(:'gd'::jsonb -> 'maids') m where (m ->> 'id')::bigint = :mei)
  and jsonb_array_length(:'gd'::jsonb -> 'ultimos') > 0
  and (public.drp_ajustes() ->> 'tope_semana')::int = 20 and not (public.drp_ajustes() ? 'cualquier_cosa'),
  'Gestión ve las mesas con botín, los drops y lo cocinado de cada maid; guarda un ajuste válido y descarta las claves que no existen');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
set role authenticated;
select prueba.falla('select public.gestion_drops()', 'sin permiso', 'la tablet no entra a Gestión');
select prueba.falla($q$select public.gestion_drops_precios('{"vende": {"comun": 30}}')$q$, 'sin permiso', 'ni cambia los precios');
reset role;

-- 17b) Cocinar puede quemar (Edgar, 9/12): 60 % que baja 10 por cada nivel de la «Sartén de chef» y 10 por el Gato de la
--      suerte y 10 por el Olfato de chef en el bolso, nunca por debajo de 10 %; quemado = se gastan las cartas y no sale nada
--      (sí cuenta para «Cocina 1 receta»). Y cada receta nueva que sale bien desbloquea 1 objeto de la máquina (Edgar, 10/12:
--      también la 1.ª), en el orden de la lista (los de nivel 0 son de todas desde el inicio)
select prueba.ok((select count(*) from public.com_desbloqueos where employee_id = :mei) = 2
  and (select count(*) from public.com_desbloqueos where employee_id = :mei and receta = 'matcha-latte') = 1
  and (select count(*) from public.com_desbloqueos where employee_id = :mei and receta = 'ramen-shoyu') = 1
  and jsonb_array_length(:'c1'::jsonb -> 'desbloqueados') = 1 and jsonb_array_length(:'c2'::jsonb -> 'desbloqueados') = 0
  and jsonb_array_length(:'c4'::jsonb -> 'desbloqueados') = 1,
  'la 1.ª receta nueva que le salió (Matcha latte) desbloqueó 1 objeto; repetirla, ninguno; la 2.ª (Ramen shoyu), 1');
select prueba.ok((select array_agg(comodin_id order by comodin_id) from public.com_desbloqueos where employee_id = :mei)
  = (select array_agg(id order by id) from (select k.id from public.com_catalogo k where k.nivel > 0 and public.com_listo(k.efecto)
                                            order by k.nivel, k.orden, k.id limit 2) z)
  and public.com_libre(:mei, 32) and public.com_libre(:nami, 2),
  'se desbloquean en el orden de la lista (primero los de nivel 1); los de nivel 0 (Gato, Taza…) son de todas desde el inicio');
select (select k.id from public.com_catalogo k where k.nivel > 0 and public.com_listo(k.efecto) and not public.com_libre(:mei, k.id) order by k.nivel, k.orden, k.id limit 1) sig,
       (select k.id from public.com_catalogo k where k.nivel > 0 and public.com_listo(k.efecto) and not public.com_libre(:mei, k.id) order by k.nivel, k.orden, k.id offset 2 limit 1) tercero,
       (select min(comodin_id) from public.com_desbloqueos where employee_id = :mei) libre1,
       public.com_estado(:mei, :'hoy', 0) ce \gset
select prueba.ok((select k ->> 'bloqueo' from jsonb_array_elements(:'ce'::jsonb -> 'catalogo') k where (k ->> 'id')::int = :sig) = 'receta'
  and (select (k ->> 'falta')::int from jsonb_array_elements(:'ce'::jsonb -> 'catalogo') k where (k ->> 'id')::int = :sig) = 1
  and (select (k ->> 'falta')::int from jsonb_array_elements(:'ce'::jsonb -> 'catalogo') k where (k ->> 'id')::int = :tercero) = 3
  and (select k ->> 'bloqueo' from jsonb_array_elements(:'ce'::jsonb -> 'catalogo') k where (k ->> 'id')::int = :libre1) is distinct from 'receta'
  and (select k ->> 'falta' from jsonb_array_elements(:'ce'::jsonb -> 'catalogo') k where (k ->> 'id')::int = :libre1) is null
  and (select k ->> 'bloqueo' from jsonb_array_elements(:'ce'::jsonb -> 'catalogo') k where (k ->> 'id')::int = 32) is distinct from 'receta',
  'en la máquina, lo que falta tiene candado «receta» y dice cuántas recetas nuevas faltan (1, 2, 3…); lo desbloqueado y lo base, no (y el nivel de estrellas ya no pone candado)');
select prueba.ok(jsonb_array_length(public.com_proximos(:nami)) = 1 and jsonb_array_length(public.com_proximos(:mei)) = 1
  and (public.drp_estado(:mei, '8301') -> 'objetos' ->> 'libres')::int
      = (select count(*) from public.com_catalogo k where k.nivel = 0 and public.com_listo(k.efecto)) + 2,
  'la próxima receta nueva desbloquea 1, también la primera; la tablet sabe cuántos tiene');
insert into public.mis_puntos (employee_id, delta, motivo) values (:mei, 100, 'prueba');
set role authenticated;
select prueba.falla(format('select public.com_comprar(%s, %L, %s)', :mei, '8301', :sig), 'todavía no está desbloqueado', 'un objeto con candado no se compra');
reset role;
-- Se quema: éxito 0 (y piso 100) para que pase siempre
update public.pos_kv set value = value || '{"cocina": {"exito": 0, "piso": 100}}'::jsonb where key = 'drops';
insert into public.drp_libro (employee_id, receta_id) values (:mei, 'yakisoba') on conflict do nothing;
select pg_temp.vaciar(:mei);
select pg_temp.carta(:mei, 'fideos') y1, pg_temp.carta(:mei, 'verduras') y2, pg_temp.carta(:mei, 'cerdo') y3, pg_temp.carta(:mei, 'salsas') y4 \gset
select count(*) as desb0 from public.com_desbloqueos where employee_id = :mei \gset
select (public.mis_medir(:mei, :'hoy', 'drp_cocina', '{"n": 1}') ->> 'actual')::int as coc0 \gset
set role authenticated;
select public.drp_cocinar(:mei, '8301', 'yakisoba') q1 \gset
select public.drp_estado(:mei, '8301') eq \gset
reset role;
select prueba.ok((:'q1'::jsonb ->> 'quemado')::boolean and (:'q1'::jsonb ->> 'quema')::int = 100 and :'q1'::jsonb -> 'plato' is null
  and (select bool_and(estado = 'usada' and (datos ->> 'quemada')::boolean) from public.drp_cartas where id in (:y1, :y2, :y3, :y4))
  and (select count(*) from public.drp_cartas where employee_id = :mei and item_id = 'plato-yakisoba' and estado = 'quemada' and tercios = 0) = 1
  and not exists (select 1 from public.drp_cartas where employee_id = :mei and item_id = 'plato-yakisoba' and estado = 'mochila'),
  'se quemó: se gastaron las 4 cartas y no salió nada (el plato queda «quemada», sin valor y fuera de la mochila)');
select prueba.ok((select (r ->> 'cocinadas')::int = 0 and (r ->> 'quemadas')::int = 1 from jsonb_array_elements(:'eq'::jsonb -> 'recetas') r where r ->> 'id' = 'yakisoba')
  and (select count(*) from public.com_desbloqueos where employee_id = :mei) = :desb0
  and (public.mis_medir(:mei, :'hoy', 'drp_cocina', '{"n": 1}') ->> 'actual')::int = :coc0 + 1,
  'el libro dice 1 quemada y 0 cocinadas; quemada no desbloquea objetos, pero sí cuenta para «Cocina 1 receta»');
update public.pos_kv set value = value || '{"cocina": {"exito": 100, "piso": 0}}'::jsonb where key = 'drops';
select pg_temp.carta(:mei, 'fideos'), pg_temp.carta(:mei, 'verduras'), pg_temp.carta(:mei, 'cerdo'), pg_temp.carta(:mei, 'salsas');
set role authenticated;
select public.drp_cocinar(:mei, '8301', 'yakisoba') q2 \gset
reset role;
select prueba.ok((:'q2'::jsonb ->> 'primera')::boolean and jsonb_array_length(:'q2'::jsonb -> 'desbloqueados') = 1
  and (select count(*) from public.com_desbloqueos where employee_id = :mei) = :desb0 + 1
  and (:'q1'::jsonb ->> 'nivel')::int = 1 and (:'q2'::jsonb ->> 'nivel_antes')::int = 1 and (:'q2'::jsonb ->> 'nivel')::int = 2,
  'la 1.ª vez que el Yakisoba sale bien cuenta como receta nueva (la quemada no) y desbloquea 1 objeto; la quemada no le sube el nivel y la buena sí (nivel 2)');
-- Cuánto se quema (Parte 7, Edgar 13/12): sale el 25 % + 1 % por nivel del plato + 5 % por nivel de estrellas + 10 por
-- nivel de la Sartén + 10 el Gato + 10 el Olfato puestos; se quema el resto, nunca menos de 10
update public.pos_kv set value = value || '{"cocina": {"exito": 25, "por_nivel": 1, "estrella": 5, "mejora": 10, "suerte": 10, "piso": 10, "precios": [50, 100, 150], "cada_dias": 1}}'::jsonb where key = 'drops';
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values ('Zoe Estrellas', 'Maid', false, extensions.crypt('8320', extensions.gen_salt('bf')));
select id as zoe2 from public.employees where name = 'Zoe Estrellas' \gset
select (public.drp_quema(:zoe2, :'hoy') ->> 'quema')::int ze0, (public.drp_quema(:zoe2, :'hoy', 5) ->> 'quema')::int ze0b, public.mis_nivel(:zoe2, :'hoy') zn0 \gset
insert into public.mis_estrellas_max (employee_id, nivel) values (:zoe2, 2);
select (public.drp_quema(:zoe2, :'hoy') ->> 'quema')::int ze2, (public.drp_quema(:zoe2, :'hoy', 5) ->> 'quema')::int ze2b, public.mis_nivel(:zoe2, :'hoy') zn2,
       public.drp_quema(:zoe2, :'hoy', 3) zj \gset
select prueba.ok(:zn0 = 0 and :ze0 = 74 and :ze0b = 70 and :zn2 = 2 and :ze2 = 64 and :ze2b = 60
  and (:'zj'::jsonb ->> 'quema')::int = 62 and (:'zj'::jsonb ->> 'plato')::int = 3 and (:'zj'::jsonb ->> 'estrellas')::int = 2
  and (:'zj'::jsonb ->> 'exito')::int = 25,
  'sin estrellas, un plato de nivel 1 se quema el 74 % (sale 26) y uno de nivel 5, el 70; con 2 niveles de estrellas, 64 y 60 (sale 36 y 40)');
delete from public.mis_estrellas_max where employee_id = :zoe2;
update public.pos_kv set value = value || '{"cocina": {"estrella": 0}}'::jsonb where key = 'drops';
select (public.drp_quema(:nami, :'hoy') ->> 'quema')::int qn0 \gset
insert into public.mis_ampliaciones (employee_id, tipo, puntos) values (:nami, 'cocina', 50), (:nami, 'cocina', 100);
select (public.drp_quema(:nami, :'hoy') ->> 'quema')::int qn2 \gset
insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta) values (:nami, 32, 'drp_suerte', 7, :'hoy', :'hoy');
select (public.drp_quema(:nami, :'hoy') ->> 'quema')::int qng \gset
insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta) values (:nami, 34, 'drp_olfato', 6, :'hoy', :'hoy');
select (public.drp_quema(:nami, :'hoy') ->> 'quema')::int qngo, public.drp_quema(:nami, :'hoy') qj \gset
insert into public.mis_ampliaciones (employee_id, tipo, puntos) values (:nami, 'cocina', 150);
select (public.drp_quema(:nami, :'hoy') ->> 'quema')::int qn3 \gset
update public.com_compras set fuera = true where employee_id = :nami and comodin_id = 34;
select (public.drp_quema(:nami, :'hoy') ->> 'quema')::int qfuera \gset
select prueba.ok(:qn0 = 74 and :qn2 = 54 and :qng = 44 and :qngo = 34 and :qn3 = 24 and :qfuera = 34
  and (:'qj'::jsonb ->> 'gato')::boolean and (:'qj'::jsonb ->> 'olfato')::boolean and (:'qj'::jsonb ->> 'nivel')::int = 2,
  'un plato de nivel 1 se quema 74 %; con la Sartén nivel 2, 54; con el Gato, 44; con el Olfato, 34; con la Sartén al 3, 24; el Olfato fuera ya no cuenta (34)');
update public.com_compras set fuera = false where employee_id = :nami and comodin_id = 34;
update public.pos_kv set value = value || '{"cocina": {"suerte": 20}}'::jsonb where key = 'drops';
select prueba.ok((public.drp_quema(:nami, :'hoy') ->> 'quema')::int = 10, 'nunca baja de 10 %: la Sartén al 3 con el Gato y el Olfato (74 − 30 − 40) se queda en 10');
-- La Sartén: sale en la máquina 1 de cada 3 días (uno al azar de cada 3 días seguidos, igual para todas) y ese día se sube un nivel
update public.pos_kv set value = value || '{"cocina": {"cada_dias": 3}}'::jsonb where key = 'drops';
select prueba.ok((select bool_and(n = 1) from (
    select count(*) filter (where public.drp_cocina_sale(b + k)) as n
    from (select date '2024-01-01' + ((date '2026-12-01' - date '2024-01-01') / 3) * 3 + 3 * g as b from generate_series(0, 29) g) x, generate_series(0, 2) k
    group by b) z),
  'la Sartén sale exactamente 1 día de cada 3 (90 días seguidos)');
select min(n) as n_no from generate_series(2, 60) n
where (:'hoy'::date - date '2024-01-01') % n <> public.mis_azar(date '2024-01-01' + ((:'hoy'::date - date '2024-01-01') / n) * n, 9001) % n \gset
update public.pos_kv set value = jsonb_set(value, '{cocina,cada_dias}', to_jsonb(:n_no)) where key = 'drops';
insert into public.mis_puntos (employee_id, delta, motivo) values (:luz, 400, 'prueba');
set role authenticated;
select prueba.falla(format('select public.drp_ampliar(%s, %L, %L)', :luz, '8303', 'cocina'), 'no está hoy en la máquina', 'el día que no sale, la Sartén no se compra');
reset role;
update public.pos_kv set value = jsonb_set(value, '{cocina,cada_dias}', '1') where key = 'drops';
set role authenticated;
select public.drp_ampliar(:luz, '8303', 'cocina') s1 \gset
select (public.drp_estado(:luz, '8303') -> 'cocina') ecoc \gset
reset role;
select prueba.ok(not public.drp_cocina_hoy(:luz, :'hoy'), 'el mismo día puede subir otro nivel (Edgar, 16/12: sin el tope de uno por día)');
select prueba.ok((:'s1'::jsonb ->> 'pagado')::int = 25 and (:'s1'::jsonb ->> 'nivel')::int = 1 and (:'s1'::jsonb ->> 'precio')::int = 50
  and (:'ecoc'::jsonb ->> 'quema')::int = 64 and (:'ecoc'::jsonb ->> 'sale')::boolean and not (:'ecoc'::jsonb ->> 'hoy')::boolean
  and (:'ecoc'::jsonb ->> 'nivel')::int = 1 and (:'ecoc'::jsonb ->> 'max')::int = 3,
  'el día que sale, el 1.er nivel cuesta 25 tokens (el 2.º, 50; Edgar 10/12: la mitad): ahora un plato de nivel 1 se quema el 64 % (75 − 1 − 10), y la tablet lo sabe');
update public.mis_ampliaciones set at = at - interval '2 days' where employee_id = :luz and tipo = 'cocina';
set role authenticated;
select public.drp_ampliar(:luz, '8303', 'cocina') s2 \gset
reset role;
update public.mis_ampliaciones set at = at - interval '2 days' where employee_id = :luz and tipo = 'cocina';
set role authenticated;
select public.drp_ampliar(:luz, '8303', 'cocina') s3 \gset
reset role;
update public.mis_ampliaciones set at = at - interval '2 days' where employee_id = :luz and tipo = 'cocina';
set role authenticated;
select prueba.falla(format('select public.drp_ampliar(%s, %L, %L)', :luz, '8303', 'cocina'), 'ya está al máximo', 'la Sartén llega hasta el nivel 3');
reset role;
select prueba.ok((:'s2'::jsonb ->> 'pagado')::int = 50 and (:'s3'::jsonb ->> 'pagado')::int = 75 and (:'s3'::jsonb ->> 'quema')::int = 44
  and :'s3'::jsonb -> 'precio' = 'null'::jsonb,
  'la Sartén cuesta 25, 50 y 75 tokens; al nivel 3, un plato de nivel 1 se quema el 44 % (75 − 1 − 30)');

-- 17c) Páginas repetidas (Parte 7, Edgar 13/12): si ya tiene páginas en el libro, 1 de cada 4 es de una receta suya que no
--      llega a nivel 5 (contando las repetidas que ya esperan en su mochila); las demás, de recetas que no tiene
select pg_temp.carta(:mei, 'receta-yakisoba'), pg_temp.carta(:mei, 'receta-yakisoba'), pg_temp.carta(:mei, 'receta-yakisoba');
update public.pos_kv set value = value || '{"cocina": {"repetida": 100}}'::jsonb where key = 'drops';
select array_agg(distinct substr(public.drp_pagina(:mei), 8)) as rep from generate_series(1, 60) \gset
update public.pos_kv set value = value || '{"cocina": {"repetida": 0}}'::jsonb where key = 'drops';
select array_agg(distinct substr(public.drp_pagina(:mei), 8)) as nuevas from generate_series(1, 60) \gset
select prueba.ok(cardinality(:'rep'::text[]) >= 1
  and (:'rep'::text[] <@ (select array_agg(receta_id) from public.drp_libro where employee_id = :mei and nivel < 5))
  and not ('matcha-latte' = any (:'rep'::text[])) and not ('yakisoba' = any (:'rep'::text[]))
  and not (:'nuevas'::text[] && (select array_agg(receta_id) from public.drp_libro where employee_id = :mei)),
  'las repetidas son de recetas de su libro bajo nivel 5 (no el Matcha latte en 5, ni el Yakisoba en 2 con 3 repetidas esperando); las demás, nuevas');
update public.drp_cartas set estado = 'usada' where employee_id = :mei and item_id = 'receta-yakisoba' and estado = 'mochila';
update public.pos_kv set value = value || '{"cocina": {"repetida": 25}}'::jsonb where key = 'drops';
select count(*) filter (where (select true from public.drp_libro l where l.employee_id = :mei and 'receta-' || l.receta_id = p.pg)) as n_rep
from (select public.drp_pagina(:mei) as pg from generate_series(1, 2000)) p \gset
select prueba.ok(:n_rep between 400 and 600, format('con «repetida» 25, 1 de cada 4 páginas es repetida (%s de 2000)', :n_rep));
update public.pos_kv set value = value || '{"cocina": {"repetida": 0}}'::jsonb where key = 'drops';

-- 18) Drops apagados, quién juega y permisos
update public.pos_kv set value = value || '{"activo": false}'::jsonb where key = 'drops';
select pg_temp.pedido(:nami, 'Edo', 4, array['Ramen'], 30) o11 \gset
select pg_temp.cobrar(:o11);
select pg_temp.carta(:nami, 'nori') n1 \gset
set role authenticated;
select prueba.falla(format('select public.drp_vender(%s, %L, %s)', :nami, '8302', :n1), 'apagados', 'con los drops apagados la mochila espera');
select prueba.falla(format('select public.drp_vender(%s, %L, %s)', :kai, '8305', :n1), 'es para las meseras y cajeras', 'la mochila es de las meseras y cajeras');
select (public.drp_estado(:kai, '8305') ->> 'juega')::boolean as kj \gset
reset role;
select prueba.ok(not exists (select 1 from public.drp_tiradas where order_id = :o11) and not :'kj',
  'con los drops apagados una mesa cobrada no tira; un cocinero no tiene mochila');
select prueba.ok(not has_function_privilege('anon', 'public.drp_dar(bigint, text, text, text, bigint, jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.drp_dar(bigint, text, text, text, bigint, jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.drp_tirar(bigint, text, integer, numeric, text, bigint, date, jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.drp_tablet(bigint)', 'execute')
  and not has_function_privilege('anon', 'public.drp_vender(bigint, text, bigint)', 'execute')
  and has_function_privilege('authenticated', 'public.drp_vender(bigint, text, bigint)', 'execute')
  and has_function_privilege('authenticated', 'public.drp_estado(bigint, text)', 'execute')
  and has_function_privilege('authenticated', 'public.drp_botin_visto(bigint, text, bigint[])', 'execute')
  and not has_function_privilege('authenticated', 'public.drp_botin(bigint, bigint, date, timestamptz, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.drp_botin_visto(bigint, text, bigint[])', 'execute')
  and not has_function_privilege('authenticated', 'public.com_de_botin(text)', 'execute')
  and not has_table_privilege('authenticated', 'public.drp_cartas', 'select')
  and not has_function_privilege('authenticated', 'public.mis_mesas_abiertas(bigint)', 'execute')
  and not has_function_privilege('authenticated', 'public.drp_precios()', 'execute')
  and has_function_privilege('authenticated', 'public.gestion_drops_precios(jsonb)', 'execute'),
  'permisos: nadie da cartas ni tira desde afuera; la tablet solo llama a las funciones con PIN; las tablas no se leen directo');
rollback;
\echo 'TODAS LAS PRUEBAS DE DROPS PASARON'
