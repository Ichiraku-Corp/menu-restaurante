-- Parte 3 del plan (Edgar, 12/12): arreglos rápidos del juego.
--   j1 cuando el botín de una mesa cae trae 1 ítem (70 %), 2 (19 %), 3 (10 %) o 5 (1 %)
--   j2 los packs desde 15 tokens: zona 15, Chef 20, Special 25, Idol 30
--   j3 sin fecha límite: lo del bolso y lo que espera a usarse no vence; los de botín ocupan su espacio del bolso
--   j4 el arreglo de datos: lo que hoy está vigente pasa a no vencer (lo vencido, lo usado y lo de un día quedan igual), los precios
--      nuevos y los objetos de botín que vencieron antes de tiempo vuelven sin vencer
-- (Los logros que se reclaman tocando se prueban en 99-logros.sql; el libro con la tablet de pie, en pruebas-navegador/drops.js)
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
select setseed(0.31);
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
update public.pos_orders set status = 'anulada' where status = 'abierta';
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Mei Parte3', 'Maid', false, extensions.crypt('9301', extensions.gen_salt('bf'))),
  ('Caja Parte3', 'Caja', true, extensions.crypt('9302', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Mei Parte3') mei, (select id from public.employees where name = 'Caja Parte3') caja,
       public.mis_hoy() hoy \gset
insert into public.pos_sessions (opened_by) select :caja where not exists (select 1 from public.pos_sessions where status = 'abierta');
insert into public.mis_puntos (employee_id, delta, motivo) values (:mei, 200, 'prueba');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_

-- ---------------------------------------------------------------- j1 Cuántos ítems trae el botín
select string_agg(n || ':' || c, ' ' order by n) as dist from (
  select n, count(*) c from (select public.drp_cuantos() n from generate_series(1, 20000)) x group by n) y \gset
select prueba.ok((select bool_and(case n when 1 then c between 13600 and 14400 when 2 then c between 3500 and 4100
                                         when 3 then c between 1800 and 2200 when 5 then c between 130 and 280 else false end)
                  from (select n, count(*) c from (select public.drp_cuantos() n from generate_series(1, 20000)) x group by n) y),
  'j1: de 20 000 botines, cerca de 70 % trae 1 ítem, 19 % trae 2, 10 % trae 3 y 1 % trae 5 (' || :'dist' || ')');
-- Una mesa con botín seguro (100 % por punto) y siempre 3 ítems: sus 3 cartas llegan a la mochila de quien abrió la mesa
insert into public.pos_kv (key, value) values ('drops', '{"botin": {"por_punto": 100, "tope": 100}, "mochila": {"base": 200}, "cuantos": {"3": 1}, "fichas": {"chance": 0}}'::jsonb)
on conflict (key) do update set value = '{"botin": {"por_punto": 100, "tope": 100}, "mochila": {"base": 200}, "cuantos": {"3": 1}, "fichas": {"chance": 0}}'::jsonb;
select (select t.id from public.pos_tables t where t.area = 'Tokio' order by t.number limit 1) as tokio1 \gset
insert into public.pos_orders (kind, label, status, opened_by, table_id) values ('mesa', 'Parte 3', 'abierta', :mei, :tokio1) returning id as o1 \gset
insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status, created_by)
select :o1, d.id, d.name, 1, 12, 'enviado', :mei from public.dishes d join public.categories c on c.id = d.category_id where c.name = 'Ramen' order by d.id limit 1;
update public.pos_orders set status = 'cobrada', closed_by = :mei, closed_at = now() where id = :o1;
select prueba.ok((select n = 3 and chance = 100 and jsonb_array_length(resultado) = 3 from public.drp_tiradas where order_id = :o1 and motivo = 'mesa')
  and (select count(*) = 3 from public.drp_cartas where order_id = :o1 and origen = 'mesa' and employee_id = :mei),
  'j1: si cae y le tocan 3, la mesa trae 3 cartas a la mochila de quien la abrió (una sola tirada anotada con n = 3)');
-- Sin suerte no trae nada, aunque toque 5
update public.pos_kv set value = value || '{"botin": {"por_punto": 0, "tope": 100}, "cuantos": {"5": 1}}'::jsonb where key = 'drops';
insert into public.pos_orders (kind, label, status, opened_by, table_id) values ('mesa', 'Parte 3 b', 'abierta', :mei, :tokio1) returning id as o2 \gset
insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status, created_by)
select :o2, d.id, d.name, 1, 12, 'enviado', :mei from public.dishes d join public.categories c on c.id = d.category_id where c.name = 'Ramen' order by d.id limit 1;
update public.pos_orders set status = 'cobrada', closed_by = :mei, closed_at = now() where id = :o2;
select prueba.ok(not exists (select 1 from public.drp_cartas where order_id = :o2),
  'j1: si el botín no cae, la mesa no trae nada (los 2, 3 o 5 ítems son solo cuando cae)');
delete from public.pos_kv where key = 'drops';

-- ---------------------------------------------------------------- j2 Packs desde 15 tokens
select prueba.ok((select string_agg(id || '=' || precio, ' ' order by orden) from public.drp_items where tipo = 'pack')
                 = 'pack-tokio=15 pack-dessert=15 pack-edo=15 pack-chef=20 pack-special=25 pack-idol=30',
  'j2: los packs cuestan 15 (Tokio, Dessert y Edo), 20 (Chef), 25 (Special) y 30 (Idol)');

-- ---------------------------------------------------------------- j3 Sin fecha límite
insert into public.pos_kv (key, value) values ('misiones', '{}'::jsonb) on conflict (key) do nothing;
update public.pos_kv set value = value || '{"estrellas_niveles": [0, 0, 0, 0, 0], "comodines": {"vitrina": 0, "activos": 10, "activos_max": 10, "semana": 20, "suman": true, "uno_semana": [], "desbloqueo": false}}'::jsonb
where key = 'misiones';
select public.com_comprar(:mei, '9301', 6) as c_coletero, public.com_comprar(:mei, '9301', 3) as c_campana \gset
-- (lo que va en un espacio de potenciador cae primero en la mochila: Edgar, 13/12; aquí se pone en su espacio)
select public.drp_bolso_mover(:mei, '9301', (:'c_coletero'::jsonb ->> 'id')::bigint, true) is not null as puesto_coletero \gset
-- (la Campana espera en la mochila hasta que la maid toca «Usar»: Edgar, 14/12)
select public.com_usar(:mei, '9301', (:'c_campana'::jsonb ->> 'id')::bigint) as u_campana \gset
select prueba.ok(:'puesto_coletero' and :'c_coletero'::jsonb ->> 'mensaje' = 'Quedó en tu mochila: ponlo en su espacio de potenciador cuando quieras'
  and :'c_campana'::jsonb ->> 'mensaje' = 'Quedó en tu mochila: tócalo y dale a «Usar» cuando quieras'
  and :'u_campana'::jsonb ->> 'mensaje' = 'Activo: triplica tu próxima misión'
  and (select hasta = public.com_sin_fin() from public.com_compras where id = (:'c_coletero'::jsonb ->> 'id')::bigint)
  and (select hasta = public.com_sin_fin() from public.com_compras where id = (:'c_campana'::jsonb ->> 'id')::bigint),
  'j3: el Coletero (va a la mochila y se pone en su espacio de potenciador) y la Campana (espera a usarse) ya no vencen');
select prueba.ok(exists (select 1 from public.com_activas(:mei, :'hoy'::date + 60) a where a.efecto = 'mas1_mision')
  and exists (select 1 from public.com_activas(:mei, :'hoy'::date + 60) a where a.efecto = 'x3_proxima'),
  'j3: dentro de dos meses siguen activos (mientras no se usen)');
select public.com_ocupados(:mei, :'hoy') as ocup0 \gset
select public.com_comprar(:mei, '9301', 36) as c_mazo \gset
select public.drp_bolso_mover(:mei, '9301', (:'c_mazo'::jsonb ->> 'id')::bigint, true) is not null as puesto_mazo \gset
select prueba.ok(:'puesto_mazo' and public.com_ocupados(:mei, :'hoy') = :ocup0 + 1
  and (select hasta = public.com_sin_fin() from public.com_compras where id = (:'c_mazo'::jsonb ->> 'id')::bigint),
  'j3: un objeto de botín (Mazo de dangos) no vence y, puesto, ocupa su espacio de potenciador');
select prueba.ok(exists (select 1 from jsonb_array_elements(public.com_estado(:mei, :'hoy', 0) -> 'activos') x
                         where (x ->> 'sin_fin')::boolean and x ->> 'efecto' = 'bt_mazo'),
  'j3: la tablet recibe «sin_fin» para mostrar «No vence»');
select prueba.falla(format('select public.com_comprar(%s, %L, 36)', :mei, '9301'), 'activo', 'j3: el mismo potenciador no se tiene dos veces');
-- La Agenda de mañana y la Carta del menú siguen siendo de mañana, y la Foto de equipo de hoy
select public.com_comprar(:mei, '9301', 9) as c_agenda \gset
-- (Edgar, 14/12: espera en la mochila; al tocar «Usar» vale para el día siguiente)
select public.com_usar(:mei, '9301', (:'c_agenda'::jsonb ->> 'id')::bigint) \g /dev/null
select prueba.ok((select desde = :'hoy'::date + 1 and hasta = :'hoy'::date + 1 from public.com_compras where id = (:'c_agenda'::jsonb ->> 'id')::bigint),
  'j3: la Agenda de mañana sigue valiendo solo mañana');

-- ---------------------------------------------------------------- j4 El arreglo de datos al publicar
insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta, usado, datos) values
  (:mei, 31, 'hora_feliz', 5, :'hoy'::date - 1, :'hoy'::date + 1, false, '{"prueba": "vigente"}'),
  (:mei, 32, 'drp_suerte', 7, :'hoy'::date - 5, :'hoy'::date - 3, false, '{"prueba": "vencido"}'),
  (:mei, 19, 'ficha_dorada', 1, :'hoy'::date - 2, :'hoy'::date + 4, true, '{"prueba": "usado"}'),
  (:mei, 21, 'bandera', 1, :'hoy', :'hoy', false, '{"prueba": "bandera"}');
-- Los precios de antes (como en producción) y los objetos de botín que vencieron el mismo día de la compra (el error de antes):
-- Nami tiene lugar en el bolso; Rin lo tiene lleno (1 espacio, con el Reloj adentro). El Moño de Rin que duró sus 3 días no se toca.
update public.com_catalogo set puntos = v.p from (values (1, 20), (2, 3), (3, 4), (6, 6), (37, 6), (39, 5)) v(id, p) where com_catalogo.id = v.id;
insert into public.employees (name, job_title, pos_can_charge) values ('Nami Parte3', 'Maid', false), ('Rin Parte3', 'Maid', false);
select (select id from public.employees where name = 'Nami Parte3') nami, (select id from public.employees where name = 'Rin Parte3') rin \gset
update public.pos_kv set value = jsonb_set(value, '{comodines}', (value -> 'comodines') || '{"activos": 1, "activos_max": 3}'::jsonb) where key = 'misiones';
insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta, usado, datos) values
  (:nami, 39, 'bt_dango', 5, :'hoy'::date - 2, :'hoy'::date - 2, false, '{"prueba": "bt-nami"}'),
  (:rin, 31, 'hora_feliz', 5, :'hoy'::date - 1, :'hoy'::date + 1, false, '{"prueba": "rin-reloj"}'),
  (:rin, 37, 'bt_calc', 6, :'hoy'::date - 1, :'hoy'::date - 1, false, '{"prueba": "bt-rin"}'),
  (:rin, 39, 'bt_dango', 5, :'hoy'::date - 3, :'hoy'::date - 1, false, '{"prueba": "bt-bien"}');
\i datos-parte3.sql
select prueba.ok((select string_agg(id || '=' || puntos, ' ' order by id) from public.com_catalogo where id in (1, 2, 3, 6, 37, 39))
                 = '1=20 2=21 3=4 6=14 37=14 39=12',
  'j4: los precios nuevos (× 7 ÷ días): Taza 21, Coletero 14, Calculabot 14 y Moño de Dango 12; la Diadema sigue en 20 y la Campana en 4');
select prueba.ok((select hasta = public.com_sin_fin() and not fuera from public.com_compras where datos ->> 'prueba' = 'bt-nami')
  and (select hasta = public.com_sin_fin() and fuera from public.com_compras where datos ->> 'prueba' = 'bt-rin')
  and (select hasta = public.com_sin_fin() and not fuera from public.com_compras where datos ->> 'prueba' = 'rin-reloj')
  and (select hasta = :'hoy'::date - 1 from public.com_compras where datos ->> 'prueba' = 'bt-bien'),
  'j4: los objetos de botín que vencieron el mismo día vuelven sin vencer (afuera si el bolso está lleno); el que duró sus 3 días no se toca');
select prueba.ok((select count(*) = 1 from public.com_avisos where employee_id = :nami and texto like 'Te devolvimos tu Moño de Dango:%Ahora no vence.')
  and (select count(*) = 1 from public.com_avisos where employee_id = :rin and texto like 'Te devolvimos tu Calculabot:%'),
  'j4: a cada una le llega un aviso de lo que se le devolvió');
select prueba.ok((select hasta = public.com_sin_fin() from public.com_compras where datos ->> 'prueba' = 'vigente')
  and (select hasta = :'hoy'::date - 3 from public.com_compras where datos ->> 'prueba' = 'vencido')
  and (select hasta = :'hoy'::date + 4 from public.com_compras where datos ->> 'prueba' = 'usado')
  and (select hasta = :'hoy'::date from public.com_compras where datos ->> 'prueba' = 'bandera'),
  'j4: al publicar, lo vigente del bolso pasa a no vencer; lo vencido, lo usado y la Foto de equipo (de hoy) quedan igual');
\i datos-parte3.sql
select prueba.ok((select string_agg(id || '=' || precio, ' ' order by orden) from public.drp_items where tipo = 'pack')
                 = 'pack-tokio=15 pack-dessert=15 pack-edo=15 pack-chef=20 pack-special=25 pack-idol=30'
  and (select count(*) = 2 from public.com_avisos where employee_id in (:nami, :rin)),
  'j4: el arreglo de datos se puede volver a correr: deja los precios de los packs y no repite los avisos');

rollback;
\echo 'TODAS LAS PRUEBAS DE LA PARTE 3 PASARON'
