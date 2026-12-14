-- Parte 9, tanda C (Edgar aprobó el 13/12): 11 potenciadores de cocina, espejos y objetos que se usan.
--   c  el catálogo: los 11, con su precio y su rareza, desde el inicio, en los packs; ocupan un espacio y no vencen
--   q  al cocinar, si se quema: el Extintor salva todo (2 usos); la Maid Gourmet (25 %: 2), la Manopla rápida (25 %: 1) y la
--      ultra rápida (35 %: 1) tiran su suerte; nunca se salvan más cartas de las que llevaba el plato
--   g  el Gato negro michelin: −10 % de botín, −10 de quema y, puesto, no se saca ni se vende en 3 días
--   e  los espejos: copian al de la derecha (de mano) o al de la izquierda (holográfico) si suma a botín o cocina
--   d  el Bolso de otra dimensión: +5 espacios en la mochila; si se saca o se vende, se pierde lo último que entró
--   u  «Usar»: la Máquina de jugo (5 usos), el Libro de magia (puesto) y la Moneda antimateria (cara o sello)
--   s  permisos
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
grant usage on schema prueba to anon, authenticated;
grant execute on all functions in schema prueba to anon, authenticated;
begin;
select setseed(0.37);
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
update public.pos_orders set status = 'anulada' where status = 'abierta';
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Mei P9C', 'Maid', false, extensions.crypt('9711', extensions.gen_salt('bf'))),
  ('Nami P9C', 'Maid', false, extensions.crypt('9712', extensions.gen_salt('bf'))),
  ('Sol P9C', 'Maid', false, extensions.crypt('9713', extensions.gen_salt('bf'))),
  ('Rin P9C', 'Maid', false, extensions.crypt('9714', extensions.gen_salt('bf'))),
  ('Kai P9C', 'Maid', false, extensions.crypt('9715', extensions.gen_salt('bf'))),
  ('Luz P9C', 'Caja', true, extensions.crypt('9716', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Mei P9C') mei, (select id from public.employees where name = 'Nami P9C') nami,
       (select id from public.employees where name = 'Sol P9C') sol, (select id from public.employees where name = 'Rin P9C') rin,
       (select id from public.employees where name = 'Kai P9C') kai, (select id from public.employees where name = 'Luz P9C') luz,
       public.mis_hoy() hoy \gset
insert into public.pos_sessions (opened_by) select :luz where not exists (select 1 from public.pos_sessions where status = 'abierta');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
-- Los drops prendidos: la mochila (sin los espacios por nivel) y la cocina (exito 0 y piso 100: siempre se quema)
create function pg_temp.ajustes(p_base int, p_cocina jsonb default '{}'::jsonb) returns void language sql as $$
  insert into public.pos_kv (key, value) values ('drops', jsonb_build_object('activo', true, 'botin', jsonb_build_object('por_punto', 1, 'tope', 200),
                                                                            'mochila', jsonb_build_object('base', p_base, 'por_nivel', 0),
                                                                            'fichas', jsonb_build_object('chance', 0), 'cocina', p_cocina))
  on conflict (key) do update set value = excluded.value $$;
select pg_temp.ajustes(200);
insert into public.pos_kv (key, value) values ('misiones', '{}'::jsonb) on conflict (key) do nothing;
-- Pone esos potenciadores en sus espacios, en ese orden (el orden de los espacios es el de compra)
create function pg_temp.pone(p_emp bigint, p_efectos text[]) returns void language plpgsql as $$
declare e text;
begin
  delete from public.com_compras where employee_id = p_emp;
  foreach e in array p_efectos loop
    insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta)
    select p_emp, k.id, k.efecto, 0, public.mis_hoy() - 1, public.com_sin_fin() from public.com_catalogo k where k.efecto = e;
  end loop;
end $$;
create function pg_temp.compra(p_emp bigint, p_efecto text) returns bigint language sql as $$
  select id from public.com_compras where employee_id = p_emp and efecto = p_efecto order by id desc limit 1 $$;
create function pg_temp.objeto(p_emp bigint, p_pin text, p_efecto text) returns jsonb language sql as $$
  select o from jsonb_array_elements(public.drp_estado(p_emp, p_pin) -> 'bolso' -> 'objetos') o where o ->> 'efecto' = p_efecto order by (o ->> 'id')::bigint desc limit 1 $$;
-- Llena la mochila con cartas distintas (cada una ocupa un espacio)
create function pg_temp.llenar(p_emp bigint, p_n int) returns void language sql as $$
  insert into public.drp_cartas (employee_id, item_id, origen, visto)
  select p_emp, i.id, 'prueba', true from (select id from public.drp_items where tipo = 'ingrediente' order by id limit p_n) i $$;
-- Los platos de la prueba: ramen (Ref 12, 3 puntos de botín) y mesas libres
insert into public.dishes (category_id, name, price) values ((select id from public.categories where name = 'Ramen'), 'Ramen P9C', 12);
insert into public.pos_tables (area, number) select 'P9C', g from generate_series(1, 20) g;
create function pg_temp.mesa(p_emp bigint, p_n int) returns bigint language plpgsql as $$
declare o bigint; m bigint;
begin
  select t.id into m from public.pos_tables t where t.area = 'P9C'
    and not exists (select 1 from public.pos_orders x where x.table_id = t.id and x.status = 'abierta') order by t.number limit 1;
  insert into public.pos_orders (kind, table_id, opened_by, status) values ('mesa', m, p_emp, 'abierta') returning id into o;
  insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status)
  select o, d.id, d.name, p_n, d.price, 'enviado' from public.dishes d where d.name = 'Ramen P9C';
  return o;
end $$;
create function pg_temp.ch(p_order bigint, p_emp bigint) returns numeric language sql as $$
  select (public.drp_botin(p_order, p_emp, public.mis_hoy()) ->> 'chance')::numeric $$;
create function pg_temp.extra(p_order bigint, p_emp bigint, p_efecto text) returns jsonb language sql as $$
  select e from jsonb_array_elements(public.drp_botin(p_order, p_emp, public.mis_hoy()) -> 'extras') e where e ->> 'efecto' = p_efecto limit 1 $$;
-- Las 3 cartas del Matcha latte (té, leche y azúcar) en la mochila, y la receta en el libro
create function pg_temp.matcha(p_emp bigint) returns void language plpgsql as $$
begin
  insert into public.drp_libro (employee_id, receta_id) values (p_emp, 'matcha-latte') on conflict do nothing;
  perform public.drp_dar(p_emp, 'te', '', 'prueba', null);
  perform public.drp_dar(p_emp, 'leche', '', 'prueba', null);
  perform public.drp_dar(p_emp, 'azucar', '', 'prueba', null);
end $$;
-- Cocina el Matcha latte n veces (siempre con sus 3 cartas): cuántas salvó cada vez, quién y cuántas de esas 3 volvieron a la
-- mochila (la misión «Cocina 1 receta» puede dar un premio aparte)
create temp table r_cocina (emp bigint, i int, n int, quien text, mochila int, quemado boolean);
create function pg_temp.cocinar(p_emp bigint, p_pin text, p_n int) returns void language plpgsql as $$
declare r jsonb; i int;
begin
  for i in 1 .. p_n loop
    delete from public.drp_cartas where employee_id = p_emp and estado = 'mochila';
    perform pg_temp.matcha(p_emp);
    r := public.drp_cocinar(p_emp, p_pin, 'matcha-latte');
    insert into r_cocina values (p_emp, i, coalesce((r -> 'salvo' ->> 'n')::int, 0), r -> 'salvo' -> 'quienes' -> 0 ->> 'efecto',
      (select count(*) from public.drp_cartas where employee_id = p_emp and estado = 'mochila' and id = any (array(select jsonb_array_elements_text(r -> 'usadas')::bigint))),
      coalesce((r ->> 'quemado')::boolean, false));
  end loop;
end $$;

-- ---------------------------------------------------------------- c El catálogo
select prueba.ok((select count(*) from public.com_catalogo where id between 74 and 84 and nivel = 0 and en_packs and public.com_listo(efecto)
                    and public.com_ocupa(efecto) and public.com_no_vence(efecto) and public.com_de_botin(efecto) and public.com_movible(efecto)) = 11
  and (select string_agg(id || ':' || puntos || ':' || rareza, ' ' order by id) from public.com_catalogo where id between 74 and 84)
      = '74:6:poco 75:3:comun 76:4:poco 77:4:comun 78:8:raro 79:10:poco 80:18:raro 81:18:raro 82:6:poco 83:30:leg 84:12:raro'
  and (select count(*) from public.com_catalogo where id between 74 and 84 and texto ~ '(1 vez al día|solo para ingredientes)') = 0,
  'c: los 11 de la tanda C, con el precio y la rareza aprobados, desde el inicio, en los packs, ocupan un espacio y no vencen (sin «1 vez al día»)');
select prueba.ok((select string_agg(efecto, ' ' order by id) from public.com_catalogo where id between 32 and 84 and public.com_copiable(efecto))
      = 'drp_suerte drp_olfato bt_mazo bt_calc bt_miso bt_dango bt_imo bt_hokage bt_bento bt_linterna bt_cliente bt_par bt_trio bt_doble_par '
        'bt_full bt_cuatro bt_familia bt_hielera bt_valramero bt_rey bt_num2 bt_num3 bt_sol bt_luna bt_lentes bt_despertador bt_ensayo bt_gallina '
        'bt_dado_pan bt_d20 bt_guantes bt_gourmet bt_manopla bt_manopla_ultra bt_gato_negro',
  'c: los espejos copian lo que suma a botín y cocina (no los contadores, el Guantelete, la Membresía, lo que tiene usos, el Bolso ni otro espejo)');

-- ---------------------------------------------------------------- q Al cocinar, si se quema
select pg_temp.ajustes(200, '{"exito": 0, "piso": 100}');
-- Sin nada que salve: se pierden las 3
select pg_temp.pone(:mei, '{}');
select pg_temp.cocinar(:mei, '9711', 1);
select prueba.ok((select quemado and n = 0 and mochila = 0 from r_cocina where emp = :mei), 'q: sin potenciadores, el plato quemado gasta sus 3 cartas');
-- El Extintor: salva las 3 y gasta 1 de sus 2 usos; con el segundo se acaba
delete from r_cocina;
select pg_temp.pone(:mei, '{bt_extintor}');
select pg_temp.cocinar(:mei, '9711', 1);
select prueba.ok((select quemado and n = 3 and mochila = 3 and quien = 'bt_extintor' from r_cocina where emp = :mei and i = 1)
  and (select (datos ->> 'usos')::int = 1 and not usado from public.com_compras where id = pg_temp.compra(:mei, 'bt_extintor'))
  and (pg_temp.objeto(:mei, '9711', 'bt_extintor') ->> 'usos')::int = 1 and (pg_temp.objeto(:mei, '9711', 'bt_extintor') ->> 'usos_max')::int = 2
  and (select count(*) from public.drp_cartas where employee_id = :mei and estado = 'mochila' and datos ? 'salvada' and not datos ? 'quemada') = 3
  and (select count(*) from public.drp_cartas where employee_id = :mei and estado = 'quemada' and item_id = 'plato-matcha-latte') = 2,
  'q: el Extintor salva las 3 cartas (vuelven a la mochila), el plato queda quemado y le queda 1 de 2 usos (la tablet lo muestra)');
delete from r_cocina;
select pg_temp.cocinar(:mei, '9711', 2);
select prueba.ok((select n = 3 from r_cocina where emp = :mei and i = 1) and (select n = 0 and mochila = 0 from r_cocina where emp = :mei and i = 2)
  and (select usado and (datos ->> 'usos')::int = 2 from public.com_compras where id = pg_temp.compra(:mei, 'bt_extintor')),
  'q: con el segundo uso el Extintor se gasta; después ya no salva nada');
-- La Manopla rápida (25 %: 1), la ultra rápida (35 %: 1) y la Maid Gourmet (25 %: 2), en 60 platos quemados cada una
delete from r_cocina;
select pg_temp.pone(:nami, '{bt_manopla}');
select pg_temp.cocinar(:nami, '9712', 60);
select pg_temp.pone(:sol, '{bt_manopla_ultra}');
select pg_temp.cocinar(:sol, '9713', 60);
select pg_temp.pone(:rin, '{bt_gourmet}');
select pg_temp.cocinar(:rin, '9714', 60);
select prueba.ok((select bool_and(quemado) from r_cocina)
  and (select count(*) filter (where n > 0) between 5 and 27 and count(*) filter (where n not in (0, 1)) = 0 from r_cocina where emp = :nami)
  and (select count(*) filter (where n > 0) between 10 and 34 and count(*) filter (where n not in (0, 1)) = 0 from r_cocina where emp = :sol)
  and (select count(*) filter (where n > 0) between 5 and 27 and count(*) filter (where n not in (0, 2)) = 0 from r_cocina where emp = :rin)
  and (select count(*) filter (where n <> mochila) = 0 from r_cocina),
  'q: la Manopla salva 1 (' || (select count(*) filter (where n > 0) from r_cocina where emp = :nami) || ' de 60), la ultra 1 ('
  || (select count(*) filter (where n > 0) from r_cocina where emp = :sol) || ' de 60) y la Gourmet 2 ('
  || (select count(*) filter (where n > 0) from r_cocina where emp = :rin) || ' de 60); lo salvado vuelve a la mochila');
-- Con 3 Maid Gourmet nunca se salvan más de las 3 cartas del plato
delete from r_cocina;
select pg_temp.pone(:rin, '{bt_gourmet, bt_gourmet, bt_gourmet}');
select pg_temp.cocinar(:rin, '9714', 30);
select prueba.ok((select max(n) = 3 and count(*) filter (where n not in (0, 2, 3)) = 0 from r_cocina where emp = :rin),
  'q: con 3 Maid Gourmet se salvan como mucho las 3 cartas del plato');
select pg_temp.ajustes(200);

-- ---------------------------------------------------------------- g El Gato negro michelin
select pg_temp.mesa(:luz, 4) b4 \gset
select pg_temp.pone(:kai, '{}');
select (public.drp_quema(:kai, :'hoy', 1) ->> 'quema')::int q0 \gset
select pg_temp.pone(:kai, '{bt_gato_negro}');
select prueba.ok(pg_temp.ch(:b4, :kai) = 2 and pg_temp.extra(:b4, :kai, 'bt_gato_negro') ->> 'texto' = '−10 %'
  and (public.drp_quema(:kai, :'hoy', 1) ->> 'quema')::int = :q0 - 10 and (public.drp_quema(:kai, :'hoy', 1) ->> 'negro')::boolean,
  'g: el Gato negro michelin resta 10 % de botín (4 ramen: 12 → 2) y baja 10 la chance de quemarse');
select (pg_temp.objeto(:kai, '9715', 'bt_gato_negro') ->> 'fijo_hasta')::date fijo \gset
select prueba.ok(:'fijo'::date = :'hoy'::date + 2, 'g: puesto hoy, queda fijo hoy y los 2 días siguientes (la tablet dice hasta cuándo)');
select pg_temp.compra(:kai, 'bt_gato_negro') cp_kai_bt_gato_negro \gset
set role authenticated;
select prueba.falla(format('select public.drp_bolso_mover(%s, %L, %s, false)', :kai, '9715', :cp_kai_bt_gato_negro),
  'El Gato negro michelin no se puede sacar hasta el ' || to_char(:'hoy'::date + 3, 'DD/MM'), 'g: mientras está fijo no se saca');
select prueba.falla(format('select public.drp_vender_objeto(%s, %L, %s)', :kai, '9715', :cp_kai_bt_gato_negro),
  'El Gato negro michelin no se puede sacar hasta el ' || to_char(:'hoy'::date + 3, 'DD/MM'), 'g: mientras está fijo no se vende');
reset role;
-- Pasados los 3 días se saca; si se vuelve a poner, queda fijo otros 3
update public.com_compras set datos = datos || jsonb_build_object('fijo_hasta', :'hoy'::date - 1) where id = pg_temp.compra(:kai, 'bt_gato_negro');
select pg_temp.compra(:kai, 'bt_gato_negro') cp_kai_bt_gato_negro \gset
set role authenticated;
select public.drp_bolso_mover(:kai, '9715', :cp_kai_bt_gato_negro, false) is not null;
reset role;
select prueba.ok((select fuera from public.com_compras where id = pg_temp.compra(:kai, 'bt_gato_negro')) and pg_temp.ch(:b4, :kai) = 12,
  'g: pasados sus 3 días se saca (guardado no resta botín)');
select pg_temp.compra(:kai, 'bt_gato_negro') cp_kai_bt_gato_negro \gset
set role authenticated;
select public.drp_bolso_mover(:kai, '9715', :cp_kai_bt_gato_negro, true) is not null;
reset role;
select prueba.ok((select not fuera and (datos ->> 'fijo_hasta')::date = :'hoy'::date + 2 from public.com_compras where id = pg_temp.compra(:kai, 'bt_gato_negro')),
  'g: al volver a ponerlo queda fijo otros 3 días');

-- ---------------------------------------------------------------- e Los espejos
select pg_temp.pone(:kai, '{}');
select prueba.ok(pg_temp.ch(:b4, :kai) = 12, 'e: sin potenciadores, 4 ramen dan 12 %');
select pg_temp.pone(:kai, '{bt_espejo_der, drp_suerte}');
select prueba.ok(pg_temp.ch(:b4, :kai) = 26 and (pg_temp.extra(:b4, :kai, 'drp_suerte') ->> 'pct')::numeric = 14
  and pg_temp.objeto(:kai, '9715', 'bt_espejo_der') -> 'copia' ->> 'nombre' = 'Gato de la suerte',
  'e: el Espejo de mano copia al Gato de la suerte de su derecha: +7 % dos veces (la tablet dice qué copia)');
select pg_temp.pone(:kai, '{drp_suerte, bt_espejo_der}');
select prueba.ok(pg_temp.ch(:b4, :kai) = 19 and pg_temp.objeto(:kai, '9715', 'bt_espejo_der') -> 'copia' = 'null'::jsonb,
  'e: a la derecha del último no hay nada: el espejo de mano no hace nada');
select pg_temp.pone(:kai, '{drp_suerte, bt_espejo_izq}');
select prueba.ok(pg_temp.ch(:b4, :kai) = 26, 'e: el Espejo holográfico copia al de su izquierda');
select pg_temp.pone(:kai, '{bt_espejo_der, bt_jarra}');
select prueba.ok(pg_temp.ch(:b4, :kai) = 2 and pg_temp.objeto(:kai, '9715', 'bt_espejo_der') -> 'copia' = 'null'::jsonb,
  'e: la Jarra de propinas (un contador) no se copia: −10 % una sola vez');
select pg_temp.pone(:kai, '{bt_espejo_der, bt_gato_negro}');
select prueba.ok(pg_temp.ch(:b4, :kai) = 0 and (public.drp_quema(:kai, :'hoy', 1) ->> 'quema')::int = :q0 - 20,
  'e: copiando al Gato negro: −20 % de botín (nunca menos de 0) y −20 de quema');
select pg_temp.pone(:kai, '{bt_gourmet, bt_espejo_izq}');
select prueba.ok((select count(*) = 2 and count(copia) = 1 from public.com_efectivas(:kai, :'hoy') where efecto = 'bt_gourmet'),
  'e: copiando a la Maid Gourmet, al cocinar hay 2 que tiran su suerte');
-- Copiando el Dado d20, la mesa cobrada tira 2 dados
select pg_temp.pone(:kai, '{bt_espejo_der, bt_d20}');
select pg_temp.mesa(:kai, 1) b5 \gset
update public.pos_orders set status = 'cobrada', closed_by = :luz,
  closed_at = greatest(public.mis_turno_ini(public.mis_hoy()) + interval '1 second', clock_timestamp() - interval '1 hour') where id = :b5;
select prueba.ok((select jsonb_array_length(datos -> 'tiros' -> 'd20') = 2 from public.drp_tiradas where order_id = :b5 and motivo = 'mesa'),
  'e: copiando al Dado d20, al cobrar la mesa se tiran 2 dados');

-- ---------------------------------------------------------------- d El Bolso de otra dimensión
select pg_temp.ajustes(3);
select pg_temp.pone(:sol, '{bt_bolso_dim}');
delete from public.drp_cartas where employee_id = :sol;
select pg_temp.llenar(:sol, 8);
select prueba.ok(public.drp_espacios(:sol, 0) = 8 and public.drp_pilas(:sol) = 8
  and (pg_temp.objeto(:sol, '9713', 'bt_bolso_dim') -> 'pierde' ->> 'sacar')::int = 6
  and (pg_temp.objeto(:sol, '9713', 'bt_bolso_dim') -> 'pierde' ->> 'vender')::int = 5,
  'd: puesto, el Bolso suma 5 espacios (3 → 8); la tablet sabe cuántas cartas se pierden si lo saca (6) o lo vende (5)');
select array_agg(id order by id) ids8 from public.drp_cartas where employee_id = :sol and estado = 'mochila' \gset
select pg_temp.compra(:sol, 'bt_bolso_dim') cp_sol_bt_bolso_dim \gset
set role authenticated;
select public.drp_bolso_mover(:sol, '9713', :cp_sol_bt_bolso_dim, false) sacar \gset
reset role;
select prueba.ok((:'sacar'::jsonb -> 'perdidas' ->> 'n')::int = 6 and public.drp_espacios(:sol, 0) = 3 and public.drp_pilas(:sol) = 3
  and (select array_agg(id order by id) from public.drp_cartas where employee_id = :sol and estado = 'mochila') = (:'ids8'::bigint[])[1:2]
  and (select count(*) from public.drp_cartas where employee_id = :sol and estado = 'perdida' and datos ? 'sin_lugar') = 6,
  'd: con la mochila llena el Bolso se saca igual: se pierden las 6 cartas que entraron último y queda todo en 3 espacios');
select pg_temp.compra(:sol, 'bt_bolso_dim') cp_sol_bt_bolso_dim \gset
set role authenticated;
select public.drp_bolso_mover(:sol, '9713', :cp_sol_bt_bolso_dim, true) is not null;
reset role;
insert into public.drp_cartas (employee_id, item_id, origen, visto)
select :sol, i.id, 'prueba', true from (select id from public.drp_items where tipo = 'ingrediente' order by id desc limit 6) i;
select pg_temp.compra(:sol, 'bt_bolso_dim') cp_sol_bt_bolso_dim \gset
set role authenticated;
select public.drp_vender_objeto(:sol, '9713', :cp_sol_bt_bolso_dim) vender \gset
reset role;
select prueba.ok((:'vender'::jsonb -> 'perdidas' ->> 'n')::int = 5 and public.drp_pilas(:sol) = 3 and public.drp_espacios(:sol, 0) = 3,
  'd: si se vende puesto, también se pierde lo que no cabe (5 cartas)');
select pg_temp.ajustes(200);

-- ---------------------------------------------------------------- u «Usar»
-- La Máquina de jugo: el té (común) pasa a ser otro líquido común, con el mismo acabado; 5 usos
select pg_temp.pone(:rin, '{bt_jugo}');
delete from public.drp_cartas where employee_id = :rin;
select (public.drp_dar(:rin, 'te', 'neon', 'prueba', null) ->> 'id')::bigint te1 \gset
select pg_temp.compra(:rin, 'bt_jugo') cp_rin_bt_jugo \gset
set role authenticated;
select public.drp_usar_objeto(:rin, '9714', :cp_rin_bt_jugo, :te1) j1 \gset
reset role;
select prueba.ok(:'j1'::jsonb -> 'carta' ->> 'item' in ('leche', 'cafe', 'salsas') and :'j1'::jsonb -> 'carta' ->> 'acabado' = 'neon'
  and (select estado = 'usada' from public.drp_cartas where id = :te1)
  and (select origen = 'objeto' and estado = 'mochila' from public.drp_cartas where id = (:'j1'::jsonb -> 'carta' ->> 'id')::bigint)
  and (:'j1'::jsonb -> 'objeto' ->> 'usos')::int = 1 and (pg_temp.objeto(:rin, '9714', 'bt_jugo') ->> 'usos')::int = 1
  and (pg_temp.objeto(:rin, '9714', 'bt_jugo') ->> 'usable')::boolean,
  'u: la Máquina de jugo cambia el té neón por ' || (:'j1'::jsonb -> 'carta' ->> 'item') || ' neón y gasta 1 de sus 5 usos');
select (public.drp_dar(:rin, 'caldo', '', 'prueba', null) ->> 'id')::bigint caldo, (public.drp_dar(:rin, 'pack-tokio', '', 'prueba', null) ->> 'id')::bigint pack \gset
select pg_temp.compra(:rin, 'bt_jugo') cp_rin_bt_jugo \gset
set role authenticated;
select prueba.falla(format('select public.drp_usar_objeto(%s, %L, %s, %s)', :rin, '9714', :cp_rin_bt_jugo, :caldo),
  'No hay otro líquido de esa rareza', 'u: el Caldo es el único líquido poco común: no se cambia');
select prueba.falla(format('select public.drp_usar_objeto(%s, %L, %s, %s)', :rin, '9714', :cp_rin_bt_jugo, :pack),
  'Elige un ingrediente', 'u: solo con ingredientes');
reset role;
update public.com_compras set fuera = true where id = pg_temp.compra(:rin, 'bt_jugo');
do $$
declare e bigint := (select id from public.employees where name = 'Rin P9C'); i int;
begin
  for i in 1 .. 4 loop
    perform public.drp_usar_objeto(e, '9714', pg_temp.compra(e, 'bt_jugo'), (public.drp_dar(e, 'leche', '', 'prueba', null) ->> 'id')::bigint);
  end loop;
end $$;
select prueba.ok((select usado and (datos ->> 'usos')::int = 5 from public.com_compras where id = pg_temp.compra(:rin, 'bt_jugo')),
  'u: guardada en la mochila también se usa; con el quinto uso se gasta');
-- Con la mochila llena, si la carta no queda sola en su pila, pide lugar antes
select pg_temp.pone(:rin, '{bt_jugo}');
delete from public.drp_cartas where employee_id = :rin;
select pg_temp.ajustes(2);
select (public.drp_dar(:rin, 'te', '', 'prueba', null) ->> 'id')::bigint te2 \gset
select public.drp_dar(:rin, 'te', '', 'prueba', null) is not null, public.drp_dar(:rin, 'azucar', '', 'prueba', null) is not null;
select pg_temp.compra(:rin, 'bt_jugo') cp_rin_bt_jugo \gset
set role authenticated;
select prueba.falla(format('select public.drp_usar_objeto(%s, %L, %s, %s)', :rin, '9714', :cp_rin_bt_jugo, :te2),
  'Tu mochila está llena: haz lugar para usar Máquina de jugo', 'u: con la mochila llena y la carta en una pila de 2, pide lugar antes');
reset role;
select pg_temp.ajustes(200);
-- El Libro de magia: solo puesto, con ingredientes sin acabado; cara o sello
select pg_temp.pone(:rin, '{bt_libro_magia}');
delete from public.drp_cartas where employee_id = :rin;
select (public.drp_dar(:rin, 'te', 'dorado', 'prueba', null) ->> 'id')::bigint tedor, (public.drp_dar(:rin, 'te', '', 'prueba', null) ->> 'id')::bigint te3 \gset
select pg_temp.compra(:rin, 'bt_libro_magia') cp_rin_bt_libro_magia \gset
set role authenticated;
select prueba.falla(format('select public.drp_usar_objeto(%s, %L, %s, %s, %L)', :rin, '9714', :cp_rin_bt_libro_magia, :tedor, 'cara'),
  'Elige un ingrediente sin neón, dorado ni especial', 'u: el Libro de magia no se usa con un ingrediente que ya tiene acabado');
select prueba.falla(format('select public.drp_usar_objeto(%s, %L, %s, %s)', :rin, '9714', :cp_rin_bt_libro_magia, :te3),
  'Elige cara o sello', 'u: hay que elegir cara o sello');
reset role;
update public.com_compras set fuera = true where id = pg_temp.compra(:rin, 'bt_libro_magia');
select pg_temp.compra(:rin, 'bt_libro_magia') cp_rin_bt_libro_magia \gset
set role authenticated;
select prueba.falla(format('select public.drp_usar_objeto(%s, %L, %s, %s, %L)', :rin, '9714', :cp_rin_bt_libro_magia, :te3, 'cara'),
  'Pon el Libro de magia en un espacio de potenciador para usarlo', 'u: guardado, el Libro de magia no se usa');
reset role;
update public.com_compras set fuera = false where id = pg_temp.compra(:rin, 'bt_libro_magia');
create temp table r_usar (efecto text, gano boolean, lado text, salio text, estado text, acabado text, n_igual int);
do $$
declare e bigint := (select id from public.employees where name = 'Rin P9C'); i int; c bigint; r jsonb; lado text;
begin
  for i in 1 .. 40 loop
    delete from public.drp_cartas where employee_id = e;
    c := (public.drp_dar(e, 'te', '', 'prueba', null) ->> 'id')::bigint;
    lado := case when i % 2 = 0 then 'cara' else 'sello' end;
    r := public.drp_usar_objeto(e, '9714', pg_temp.compra(e, 'bt_libro_magia'), c, lado);
    insert into r_usar select 'libro', (r ->> 'gano')::boolean, lado, r ->> 'salio', x.estado, x.acabado, 0 from public.drp_cartas x where x.id = c;
  end loop;
end $$;
select prueba.ok((select count(*) filter (where gano) between 8 and 32 and count(*) filter (where not gano) between 8 and 32
                         and bool_and(gano = (salio = lado)) and bool_and(salio in ('cara', 'sello'))
                         and bool_and(case when gano then estado = 'mochila' and acabado in ('neon', 'dorado', 'especial') else estado = 'perdida' end)
                  from r_usar where efecto = 'libro')
  and (select not usado from public.com_compras where id = pg_temp.compra(:rin, 'bt_libro_magia')),
  'u: Libro de magia: acertó ' || (select count(*) filter (where gano) from r_usar where efecto = 'libro') || ' de 40 (neón, dorado o especial) y lo demás se perdió; no se gasta');
-- La Moneda antimateria: guardada también; si acierta, la carta se duplica en la misma pila
select pg_temp.pone(:rin, '{bt_moneda}');
update public.com_compras set fuera = true where id = pg_temp.compra(:rin, 'bt_moneda');
do $$
declare e bigint := (select id from public.employees where name = 'Rin P9C'); i int; c bigint; r jsonb; lado text;
begin
  for i in 1 .. 40 loop
    delete from public.drp_cartas where employee_id = e;
    c := (public.drp_dar(e, 'leche', 'neon', 'prueba', null) ->> 'id')::bigint;
    lado := case when i % 3 = 0 then 'cara' else 'sello' end;
    r := public.drp_usar_objeto(e, '9714', pg_temp.compra(e, 'bt_moneda'), c, lado);
    insert into r_usar select 'moneda', (r ->> 'gano')::boolean, lado, r ->> 'salio', x.estado, x.acabado,
      (select count(*) from public.drp_cartas y where y.employee_id = e and y.estado = 'mochila' and y.item_id = 'leche' and y.acabado = 'neon')
    from public.drp_cartas x where x.id = c;
  end loop;
end $$;
select prueba.ok((select count(*) filter (where gano) between 8 and 32 and count(*) filter (where not gano) between 8 and 32
                         and bool_and(gano = (salio = lado))
                         and bool_and(case when gano then estado = 'mochila' and n_igual = 2 else estado = 'perdida' and n_igual = 0 end)
                  from r_usar where efecto = 'moneda'),
  'u: Moneda antimateria: acertó ' || (select count(*) filter (where gano) from r_usar where efecto = 'moneda') || ' de 40 (la carta se duplicó) y lo demás se perdió');

-- ---------------------------------------------------------------- s Permisos
select prueba.ok(has_function_privilege('authenticated', 'public.drp_usar_objeto(bigint, text, bigint, bigint, text)', 'execute')
  and not has_function_privilege('anon', 'public.drp_usar_objeto(bigint, text, bigint, bigint, text)', 'execute')
  and not has_function_privilege('authenticated', 'public.drp_rescate(bigint, date, bigint[])', 'execute')
  and not has_function_privilege('authenticated', 'public.drp_recortar(bigint)', 'execute')
  and not has_function_privilege('authenticated', 'public.drp_pierde(bigint, bigint, boolean)', 'execute')
  and not has_function_privilege('authenticated', 'public.com_efectivas(bigint, date)', 'execute')
  and not has_function_privilege('authenticated', 'public.com_copiable(text)', 'execute')
  and not has_function_privilege('authenticated', 'public.drp_dimension()', 'execute')
  and not has_function_privilege('authenticated', 'public.com_fijar()', 'execute'),
  's: «Usar» es con sesión (adentro, el PIN); lo demás es interno');

rollback;
\echo TODAS LAS PRUEBAS DE LA PARTE 9 (TANDA C) PASARON
