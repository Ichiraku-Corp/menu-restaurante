-- Parte 9, tanda B (Edgar aprobó el 13/12): 14 potenciadores de contadores y azar.
--   c  el catálogo: los 14, con su precio y su rareza, desde el inicio, en los packs; ocupan un espacio y no vencen; el vale
--   b  el botín de la mesa: Jarra de propinas (−10 %, nunca menos de 0), Gallina dorada y Guantelete de maid (×1,5; el
--      guantelete solo si es el único puesto), Dado de pan (+1 a 6 %), Dado d20, Ensayo y error, Señorita mochi y los Guantes
--   m  los contadores al cobrar: Reloj de arena (pack), tarjetas (ingrediente y se gastan), Tarro de galletas (tokens),
--      Neko cola (vale), Jarra de propinas (token) y Señorita mochi (bono); la Gallina dorada se rompe 1 de cada 5 botines
--   a  si la comanda se anula: sale lo que dio y los tokens se descuentan una sola vez
--   v  el vale de refresco: se canjea por un refresco a cocina (Ref 0, premio) y no se vende
--   e  la Membresía: «Cambiar» gratis 1 vez al día
--   k  el Dado de pan al cocinar: +1 a 6 % de que salga bien, sin bajar del piso
--   s  permisos
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
grant usage on schema prueba to anon, authenticated;
grant execute on all functions in schema prueba to anon, authenticated;
begin;
select setseed(0.29);
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
update public.pos_orders set status = 'anulada' where status = 'abierta';
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Mei P9B', 'Maid', false, extensions.crypt('9701', extensions.gen_salt('bf'))),
  ('Nami P9B', 'Maid', false, extensions.crypt('9702', extensions.gen_salt('bf'))),
  ('Sol P9B', 'Maid', false, extensions.crypt('9703', extensions.gen_salt('bf'))),
  ('Rin P9B', 'Maid', false, extensions.crypt('9704', extensions.gen_salt('bf'))),
  ('Luz P9B', 'Caja', true, extensions.crypt('9705', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Mei P9B') mei, (select id from public.employees where name = 'Nami P9B') nami,
       (select id from public.employees where name = 'Sol P9B') sol, (select id from public.employees where name = 'Rin P9B') rin,
       (select id from public.employees where name = 'Luz P9B') luz, public.mis_hoy() hoy \gset
insert into public.pos_sessions (opened_by) select :luz where not exists (select 1 from public.pos_sessions where status = 'abierta');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
create function pg_temp.ajustes(p_por_punto numeric) returns void language sql as $$
  insert into public.pos_kv (key, value) values ('drops', jsonb_build_object('activo', true, 'botin', jsonb_build_object('por_punto', p_por_punto, 'tope', 200),
                                                                            'mochila', jsonb_build_object('base', 200), 'fichas', jsonb_build_object('chance', 0)))
  on conflict (key) do update set value = excluded.value $$;
select pg_temp.ajustes(1);
insert into public.pos_kv (key, value) values ('misiones', '{}'::jsonb) on conflict (key) do nothing;
-- Los platos de la prueba: ramen (Ref 12, 3 puntos), té (Ref 3, 1 punto), mochi (postre, Ref 6, 2) y el Refresco de la carta
insert into public.dishes (category_id, name, price) values
  ((select id from public.categories where name = 'Ramen'), 'Ramen P9B', 12), ((select id from public.categories where name = 'Bebidas'), 'Té P9B', 3),
  ((select id from public.categories where name = 'Postres'), 'Mochi P9B', 6);
insert into public.pos_tables (area, number) select 'P9B', g from generate_series(1, 60) g;
-- Una mesa libre con esos platos (una unidad por nombre)
create function pg_temp.mesa(p_emp bigint, p_platos text[]) returns bigint language plpgsql as $$
declare o bigint; n text; m bigint;
begin
  select t.id into m from public.pos_tables t where t.area = 'P9B'
    and not exists (select 1 from public.pos_orders x where x.table_id = t.id and x.status = 'abierta') order by t.number limit 1;
  insert into public.pos_orders (kind, table_id, opened_by, status) values ('mesa', m, p_emp, 'abierta') returning id into o;
  foreach n in array p_platos loop
    insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status)
    select o, d.id, d.name, 1, d.price, 'enviado' from public.dishes d where d.name = n order by d.id limit 1;
  end loop;
  return o;
end $$;
-- Cobrarla (el cobro dispara la tirada del botín y los contadores). La hora del cobro queda antes de now(), que en una
-- transacción no avanza, para que las mesas «de antes» lo sean.
create function pg_temp.cobrar(p_order bigint) returns void language sql as $$
  update public.pos_orders set status = 'cobrada', closed_by = (select id from public.employees where name = 'Luz P9B'),
    closed_at = greatest(public.mis_turno_ini(public.mis_hoy()) + interval '1 second', clock_timestamp() - interval '1 hour') where id = p_order $$;
-- Lo que tiene puesto: cada efecto, en un espacio (sin comprarlo)
create function pg_temp.pone(p_emp bigint, p_efectos text[]) returns void language sql as $$
  delete from public.com_compras where employee_id = p_emp;
  insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta)
  select p_emp, k.id, k.efecto, 0, public.mis_hoy() - 1, public.com_sin_fin() from unnest(p_efectos) e join public.com_catalogo k on k.efecto = e $$;
create function pg_temp.datos(p_emp bigint, p_efecto text, p_datos jsonb) returns void language sql as $$
  update public.com_compras set datos = coalesce(datos, '{}'::jsonb) || p_datos where employee_id = p_emp and efecto = p_efecto $$;
create function pg_temp.cuenta(p_emp bigint, p_efecto text, p_clave text default 'cuenta') returns int language sql as $$
  select (datos ->> p_clave)::int from public.com_compras where employee_id = p_emp and efecto = p_efecto order by id desc limit 1 $$;
create function pg_temp.bt(p_order bigint, p_emp bigint, p_tiros jsonb default null) returns jsonb language sql as $$
  select public.drp_botin(p_order, p_emp, public.mis_hoy(), null, p_tiros) $$;
create function pg_temp.ch(p_order bigint, p_emp bigint, p_tiros jsonb default null) returns numeric language sql as $$
  select (pg_temp.bt(p_order, p_emp, p_tiros) ->> 'chance')::numeric $$;
create function pg_temp.extra(p_order bigint, p_emp bigint, p_efecto text, p_tiros jsonb default null) returns jsonb language sql as $$
  select e from jsonb_array_elements(pg_temp.bt(p_order, p_emp, p_tiros) -> 'extras') e where e ->> 'efecto' = p_efecto limit 1 $$;

-- ---------------------------------------------------------------- c El catálogo
select prueba.ok((select count(*) from public.com_catalogo where id between 60 and 73 and nivel = 0 and en_packs and public.com_listo(efecto)
                    and public.com_ocupa(efecto) and public.com_no_vence(efecto) and public.com_de_botin(efecto) and public.com_movible(efecto)) = 14
  and (select string_agg(id || ':' || puntos || ':' || rareza, ' ' order by id) from public.com_catalogo where id between 60 and 73)
      = '60:32:leg 61:1:comun 62:2:poco 63:17:raro 64:16:raro 65:8:comun 66:14:raro 67:10:poco 68:4:poco 69:12:poco 70:12:poco 71:15:raro 72:6:comun 73:15:raro'
  and (select string_agg(coalesce(public.com_meta(efecto)::text, '-'), ' ' order by id) from public.com_catalogo where id between 60 and 73)
      = '30 3 5 - - 10 15 5 - - - - - -',
  'c: los 14 potenciadores de la tanda B, con el precio y la rareza aprobados, desde el inicio, en los packs, ocupan un espacio y no vencen; los contadores llegan a 30, 3, 5, 10, 15 y 5');
select prueba.ok((select tipo = 'vale' and tercios = 0 and activo from public.drp_items where id = 'vale-refresco'),
  'c: el vale de refresco es una carta que no se vende (0 tercios)');

-- ---------------------------------------------------------------- b El botín de la mesa
select pg_temp.mesa(:mei, array['Té P9B']) b1, pg_temp.mesa(:mei, array['Ramen P9B', 'Ramen P9B', 'Ramen P9B', 'Ramen P9B']) b2 \gset
select pg_temp.pone(:mei, '{}');
select prueba.ok(pg_temp.ch(:b1, :mei) = 1 and pg_temp.ch(:b2, :mei) = 12, 'b: sin potenciadores, el té da 1 % y 4 ramen 12 %');
select pg_temp.pone(:mei, '{bt_jarra}');
select prueba.ok(pg_temp.ch(:b1, :mei) = 0 and pg_temp.ch(:b2, :mei) = 2 and pg_temp.extra(:b2, :mei, 'bt_jarra') ->> 'texto' = '−10 %',
  'b: Jarra de propinas: −10 % (el té queda en 0, nunca menos; 4 ramen, 2 %)');
select pg_temp.pone(:mei, '{bt_gallina}');
select prueba.ok(pg_temp.ch(:b2, :mei) = 18 and (pg_temp.extra(:b2, :mei, 'bt_gallina') ->> 'mult')::numeric = 1.5, 'b: Gallina dorada: ×1,5 (12 → 18)');
select pg_temp.pone(:mei, '{bt_guantelete}');
select prueba.ok(pg_temp.ch(:b2, :mei) = 18, 'b: Guantelete de maid solo: ×1,5');
select pg_temp.pone(:mei, '{bt_guantelete, bt_par}');
select prueba.ok(pg_temp.ch(:b2, :mei) = 14 and pg_temp.extra(:b2, :mei, 'bt_guantelete') is null,
  'b: con otro potenciador puesto (Par), el guantelete no multiplica: 12 + 2 = 14');
select pg_temp.pone(:mei, '{bt_dado_pan}');
select prueba.ok(pg_temp.ch(:b2, :mei) = 12 and pg_temp.extra(:b2, :mei, 'bt_dado_pan') ->> 'texto' = '+1 a 6 %'
  and pg_temp.ch(:b2, :mei, '{"pan": 4}') = 16 and (pg_temp.extra(:b2, :mei, 'bt_dado_pan', '{"pan": 4}') ->> 'pct')::numeric = 4,
  'b: Dado de pan: antes de cobrar dice «+1 a 6 %»; al cobrar suma lo que salió (4 → 16 %)');
select pg_temp.pone(:mei, '{bt_d20}');
select prueba.ok(pg_temp.ch(:b2, :mei) = 12 and pg_temp.extra(:b2, :mei, 'bt_d20') ->> 'texto' = 'Se tira al cobrar'
  and pg_temp.ch(:b2, :mei, '{"d20": [1]}') = 0 and pg_temp.ch(:b2, :mei, '{"d20": [20]}') = 100
  and pg_temp.ch(:b2, :mei, '{"d20": [15]}') = 18 and pg_temp.ch(:b2, :mei, '{"d20": [5]}') = 6 and pg_temp.ch(:b2, :mei, '{"d20": [10]}') = 12
  and pg_temp.extra(:b2, :mei, 'bt_d20', '{"d20": [15]}') ->> 'texto' = 'd20: 15 · ×1,5',
  'b: Dado d20: 1 = sin botín, 20 = seguro, 15 = ×1,5, 5 = ×0,5, 10 = igual (antes de cobrar, «Se tira al cobrar»)');
select pg_temp.pone(:mei, '{bt_d20, bt_rey}');
select pg_temp.mesa(:mei, array['Ramen P9B']) b3 \gset
insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status)
select :b3, d.id, d.name, 2, 25, 'enviado' from public.dishes d where d.name ilike 'hokage%' order by d.id limit 1;
select prueba.ok(pg_temp.ch(:b3, :mei, '{"d20": [1]}') = 0, 'b: el 1 del d20 deja sin botín aunque El rey de los juegos lo asegure');
select pg_temp.pone(:mei, '{bt_mochi}');
select pg_temp.datos(:mei, 'bt_mochi', '{"bono": 7}');
select prueba.ok(pg_temp.ch(:b2, :mei) = 19 and (pg_temp.extra(:b2, :mei, 'bt_mochi') ->> 'puntos')::int = 7, 'b: Señorita mochi: suma el bono que juntó (+7)');
select pg_temp.pone(:mei, '{bt_guantes}');
select prueba.ok(pg_temp.ch(:b2, :mei) = 12 and pg_temp.extra(:b2, :mei, 'bt_guantes') ->> 'texto' = '5 % de 1 ítem más',
  'b: Guantes mágicos: no cambia la chance; avisa el 5 % de 1 ítem más');
-- Ensayo y error: +1 por cada mesa suya cobrada hoy antes que esta
select pg_temp.pone(:nami, '{bt_ensayo}');
select pg_temp.mesa(:nami, array['Té P9B']) e1, pg_temp.mesa(:nami, array['Té P9B']) e2, pg_temp.mesa(:nami, array['Ramen P9B']) e3 \gset
select prueba.ok(pg_temp.ch(:e3, :nami) = 3, 'b: Ensayo y error: la primera mesa del día no suma');
select pg_temp.cobrar(:e1); select pg_temp.cobrar(:e2);
select prueba.ok(pg_temp.ch(:e3, :nami) = 5 and (pg_temp.extra(:e3, :nami, 'bt_ensayo') ->> 'puntos')::int = 2
  and (select (o ->> 'bono')::int from jsonb_array_elements(public.drp_estado(:nami, '9702') -> 'bolso' -> 'objetos') o where o ->> 'efecto' = 'bt_ensayo') = 2,
  'b: después de 2 mesas cobradas hoy, la tercera suma +2 (y la tablet lo muestra)');

-- ---------------------------------------------------------------- m Los contadores al cobrar
select pg_temp.pone(:sol, '{bt_reloj, bt_tarjeta, bt_tarjeta_oro, bt_galletas, bt_neko, bt_jarra, bt_mochi}');
select pg_temp.datos(:sol, 'bt_reloj', '{"cuenta": 29}'), pg_temp.datos(:sol, 'bt_tarjeta', '{"cuenta": 2}'),
       pg_temp.datos(:sol, 'bt_tarjeta_oro', '{"cuenta": 4}'), pg_temp.datos(:sol, 'bt_galletas', '{"cuenta": 8}'),
       pg_temp.datos(:sol, 'bt_neko', '{"cuenta": 13}'), pg_temp.datos(:sol, 'bt_jarra', '{"cuenta": 4}'), pg_temp.datos(:sol, 'bt_mochi', '{"bono": 3}');
select pg_temp.ajustes(0);   -- sin chance de botín: la mesa no suelta nada, pero los contadores igual avanzan
select pg_temp.mesa(:sol, array['Té P9B']) m0 \gset
select pg_temp.cobrar(:m0);
select prueba.ok(pg_temp.cuenta(:sol, 'bt_reloj') = 0 and pg_temp.cuenta(:sol, 'bt_tarjeta_oro') = 4 and pg_temp.cuenta(:sol, 'bt_galletas') = 8
  and pg_temp.cuenta(:sol, 'bt_jarra') = 0 and pg_temp.cuenta(:sol, 'bt_mochi', 'bono') = 4
  and (select count(*) from public.drp_cartas c join public.drp_items i on i.id = c.item_id where c.order_id = :m0 and c.origen = 'mesa' and i.tipo = 'pack'
       and c.datos ->> 'por' = 'bt_reloj' and c.estado = 'mochila') = 1
  and (select count(*) from public.drp_cartas c join public.drp_items i on i.id = c.item_id where c.order_id = :m0 and i.tipo = 'ingrediente'
       and i.rareza = 'comun' and c.datos ->> 'por' = 'bt_tarjeta') = 1
  and (select usado from public.com_compras where employee_id = :sol and efecto = 'bt_tarjeta')
  and (select count(*) from public.mis_puntos where employee_id = :sol and ref_id = :m0 and motivo = 'com_jarra' and delta = 1) = 1
  and (select jsonb_array_length(resultado) = 2 and chance = 0 and not (datos ->> 'cayo')::boolean from public.drp_tiradas where order_id = :m0),
  'm: una mesa de Ref 3 sin botín: el Reloj (29 → 30) da un pack y vuelve a 0, la tarjeta regular da un común y se gasta, la jarra da 1 token, la dorada no cuenta (menos de $20) y la mochi suma +1');
select pg_temp.mesa(:sol, array['Ramen P9B', 'Ramen P9B', 'Mochi P9B', 'Mochi P9B', 'Mochi P9B', 'Refresco', 'Refresco']) m1 \gset
select pg_temp.cobrar(:m1);
select prueba.ok((select count(*) from public.drp_cartas c join public.drp_items i on i.id = c.item_id where c.order_id = :m1 and i.tipo = 'ingrediente'
       and c.datos ->> 'por' = 'bt_tarjeta_oro') = 1
  and (select usado from public.com_compras where employee_id = :sol and efecto = 'bt_tarjeta_oro')
  and pg_temp.cuenta(:sol, 'bt_galletas') = 1 and pg_temp.cuenta(:sol, 'bt_neko') = 0 and pg_temp.cuenta(:sol, 'bt_reloj') = 1
  and (select count(*) from public.mis_puntos where employee_id = :sol and ref_id = :m1 and motivo = 'com_galletas' and delta = 1) = 1
  and (select count(*) from public.drp_cartas where order_id = :m1 and item_id = 'vale-refresco' and estado = 'mochila' and datos ->> 'por' = 'bt_neko') = 1
  and pg_temp.cuenta(:sol, 'bt_mochi', 'bono') = 5 and pg_temp.cuenta(:sol, 'bt_jarra') = 1,
  'm: una mesa de $47 con 3 postres y 2 refrescos: la dorada (4 → 5) da un ingrediente y se gasta, el tarro (8 + 3) da 1 token y queda en 1, la Neko cola (13 + 2) da un vale');
select prueba.ok((select (o ->> 'cuenta')::int = 1 and (o ->> 'meta')::int = 30 from jsonb_array_elements(public.drp_estado(:sol, '9703') -> 'bolso' -> 'objetos') o
                  where o ->> 'efecto' = 'bt_reloj')
  and (select (o ->> 'bono')::int from jsonb_array_elements(public.drp_estado(:sol, '9703') -> 'bolso' -> 'objetos') o where o ->> 'efecto' = 'bt_mochi') = 5
  and not exists (select 1 from jsonb_array_elements(public.drp_estado(:sol, '9703') -> 'bolso' -> 'objetos') o where o ->> 'efecto' like 'bt_tarjeta%'),
  'm: la tablet recibe cada contador con su meta (Reloj 1 de 30), el bono de la mochi, y las tarjetas gastadas ya no están');
select pg_temp.ajustes(100);   -- botín seguro: la mochi vuelve a 0
select pg_temp.mesa(:sol, array['Té P9B']) m2 \gset
select pg_temp.cobrar(:m2);
select prueba.ok(pg_temp.cuenta(:sol, 'bt_mochi', 'bono') = 0 and (select (datos ->> 'cayo')::boolean from public.drp_tiradas where order_id = :m2),
  'm: cuando la mesa suelta botín, la Señorita mochi vuelve a 0');
select pg_temp.ajustes(1);
-- La Gallina dorada: nunca se rompe sin botín; con botín, 1 de cada 5 veces
select pg_temp.pone(:rin, '{bt_gallina}');
select pg_temp.mesa(:rin, array['Té P9B']) g1 \gset
select count(*) from generate_series(1, 40) g, lateral public.drp_contadores(:rin, :g1, :'hoy', 'tokio', false) \g /dev/null
select (select usado from public.com_compras where employee_id = :rin and efecto = 'bt_gallina') rota_sin \gset
do $$ declare i int := 0; begin
  while i < 120 and not (select usado from public.com_compras c join public.employees e on e.id = c.employee_id where e.name = 'Rin P9B' and c.efecto = 'bt_gallina') loop
    perform public.drp_contadores((select id from public.employees where name = 'Rin P9B'), null, public.mis_hoy(), 'tokio', true); i := i + 1;
  end loop;
  perform set_config('prueba.gallina', i::text, true);
end $$;
select prueba.ok(not :'rota_sin'::boolean and current_setting('prueba.gallina')::int between 1 and 119,
  'm: la Gallina dorada no se rompe en mesas sin botín, y con botín se rompe (esta vez a los ' || current_setting('prueba.gallina') || ')');

-- ---------------------------------------------------------------- v El vale de refresco
select (select id from public.drp_cartas where order_id = :m1 and item_id = 'vale-refresco') vale1 \gset
set role authenticated;
select public.drp_canjear(:sol, '9703', :vale1) cj \gset
reset role;
select prueba.ok((select estado = 'usada' from public.drp_cartas where id = :vale1)
  and (select o.premio and o.status = 'cobrada' from public.pos_orders o where o.id = (:'cj'::jsonb ->> 'order_id')::bigint)
  and (select count(*) = 1 and bool_and(i.unit_price = 0 and i.notes = 'Vale de refresco de Sol P9B' and d.name = 'Refresco')
       from public.pos_items i join public.dishes d on d.id = i.dish_id where i.order_id = (:'cj'::jsonb ->> 'order_id')::bigint)
  and (select count(*) from public.tienda_canjes where employee_id = :sol and puntos = 0 and nota = 'Vale de refresco') = 1,
  'v: el vale se canjea: sale un refresco a cocina como premio (Ref 0) y la carta queda usada');
select (public.drp_dar(:sol, 'vale-refresco', '', 'prueba', null) ->> 'id')::bigint vale2,
       (select c.id from public.drp_cartas c where c.employee_id = :sol and c.item_id <> 'vale-refresco' and c.estado = 'mochila' limit 1) otra \gset
set role authenticated;
select prueba.falla(format('select public.drp_vender(%s, %L, %s)', :sol, '9703', :vale2), 'no se vende', 'v: el vale no se vende');
select prueba.falla(format('select public.drp_canjear(%s, %L, %s)', :sol, '9703', :otra), 'no se canjea', 'v: solo los vales se canjean');
reset role;

-- ---------------------------------------------------------------- a Si la comanda se anula
update public.pos_orders set status = 'anulada' where id = :m0;
select prueba.ok((select bool_and(estado = 'anulada') from public.drp_cartas where order_id = :m0)
  and (select coalesce(sum(delta), 0) from public.mis_puntos where ref_id = :m0 and motivo in ('com_galletas', 'com_jarra', 'com_anulado')) = 0,
  'a: si se anula la mesa, salen el pack y el ingrediente que dio, y el token de la jarra se descuenta');
update public.pos_orders set status = 'cobrada' where id = :m0;
update public.pos_orders set status = 'anulada' where id = :m0;
select prueba.ok((select count(*) from public.mis_puntos where ref_id = :m0 and motivo = 'com_anulado') = 1,
  'a: anularla otra vez no descuenta de nuevo');
update public.pos_orders set status = 'anulada' where id = :m1;
select prueba.ok((select estado from public.drp_cartas where id = :vale1) = 'usada'
  and (select coalesce(sum(delta), 0) from public.mis_puntos where ref_id = :m1 and motivo in ('com_galletas', 'com_jarra', 'com_anulado')) = 0,
  'a: el vale que ya se canjeó queda canjeado; el token del tarro se descuenta');

-- ---------------------------------------------------------------- e La Membresía
select pg_temp.pone(:rin, '{bt_membresia}');
insert into public.mis_puntos (employee_id, delta, motivo) values (:rin, 20, 'prueba');
select public.mis_saldo(:rin) s0, (public.drp_estado(:rin, '9704') -> 'cambio' ->> 'gratis')::boolean g0 \gset
set role authenticated;
select public.drp_cambiar_maquina(:rin, '9704') r1 \gset
select public.drp_cambiar_maquina(:rin, '9704') r2 \gset
reset role;
select prueba.ok(:'g0'::boolean and (:'r1'::jsonb ->> 'pagado')::int = 0 and not (:'r1'::jsonb ->> 'gratis')::boolean
  and (:'r2'::jsonb ->> 'pagado')::int = 5 and public.mis_saldo(:rin) = :s0 - 5
  and not (public.drp_estado(:rin, '9704') -> 'cambio' ->> 'gratis')::boolean,
  'e: con la Membresía, la primera vuelta del día es gratis y la segunda cuesta 5');
select pg_temp.pone(:rin, '{bt_membresia, bt_membresia}');
select prueba.ok(public.drp_cambio_gratis(:rin, :'hoy'), 'e: con 2 Membresías, 2 vueltas gratis');

-- ---------------------------------------------------------------- k El Dado de pan al cocinar
select pg_temp.pone(:mei, '{bt_dado_pan}');
delete from public.drp_cartas where employee_id = :mei;
insert into public.drp_libro (employee_id, receta_id) values (:mei, 'matcha-latte') on conflict do nothing;
select public.drp_dar(:mei, 'te', '', 'prueba', null) \g /dev/null
select public.drp_dar(:mei, 'leche', '', 'prueba', null) \g /dev/null
select public.drp_dar(:mei, 'azucar', '', 'prueba', null) \g /dev/null
select (public.drp_quema(:mei, :'hoy', 1) ->> 'quema')::int q0, (public.drp_quema(:mei, :'hoy', 1) ->> 'piso')::int piso \gset
set role authenticated;
select public.drp_cocinar(:mei, '9701', 'matcha-latte') ck \gset
reset role;
select prueba.ok((:'ck'::jsonb ->> 'dado_pan')::int between 1 and 6
  and (:'ck'::jsonb ->> 'quema')::int = greatest(:q0 - (:'ck'::jsonb ->> 'dado_pan')::int, :piso),
  'k: al cocinar, el Dado de pan baja la chance de quemar entre 1 y 6 (salió ' || (:'ck'::jsonb ->> 'dado_pan') || ': ' || :q0 || ' → ' || (:'ck'::jsonb ->> 'quema') || ' %)');

-- ---------------------------------------------------------------- s Permisos
select prueba.ok(not has_function_privilege('authenticated', 'public.drp_contadores(bigint, bigint, date, text, boolean)', 'execute')
  and not has_function_privilege('authenticated', 'public.drp_cambio_gratis(bigint, date)', 'execute')
  and not has_function_privilege('authenticated', 'public.drp_botin(bigint, bigint, date, timestamptz, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.drp_canjear(bigint, text, bigint)', 'execute')
  and has_function_privilege('authenticated', 'public.drp_canjear(bigint, text, bigint)', 'execute')
  and to_regprocedure('public.drp_botin(bigint, bigint, date, timestamptz)') is null,
  's: los contadores, el botín y la Membresía son internos; canjear el vale, solo con sesión; el botín viejo de 4 datos ya no existe');

rollback;
\echo TODAS LAS PRUEBAS DE LA PARTE 9 (TANDA B) PASARON
