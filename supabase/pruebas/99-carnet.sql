-- El carnet crece con los niveles (Edgar, 3/12; niveles por experiencia desde la Parte 8): lo que abre cada nivel, lo que se
-- puede elegir, la frase (corta, sin enlaces ni teléfonos), el plato de la carta, el cumpleaños, los títulos por logros (se
-- miden y quedan para siempre), la vitrina (pines comprados y títulos), lo que ve el equipo y lo que solo ve ella, Gestión
-- (borrar una frase) y los permisos. Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala'), ('dueno@prueba.test', 'dueño') on conflict do nothing;
-- Maids y una cajera nuevas, solo para esta prueba (nombres inventados)
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash, rol_juego) values
  ('Mei Carnet', 'Maid', false, extensions.crypt('7201', extensions.gen_salt('bf')), 'maid'),
  ('Nami Carnet', 'Maid', false, extensions.crypt('7202', extensions.gen_salt('bf')), 'maid'),
  ('Sol Carnet', 'Caja', true, extensions.crypt('7203', extensions.gen_salt('bf')), 'caja'),
  ('Kai Carnet', 'Cocina', false, extensions.crypt('7204', extensions.gen_salt('bf')), 'ninguno'),
  ('Rin Carnet', 'Maid', false, extensions.crypt('7205', extensions.gen_salt('bf')), 'maid');
select (select id from public.employees where name = 'Mei Carnet') mei, (select id from public.employees where name = 'Nami Carnet') nami,
       (select id from public.employees where name = 'Sol Carnet') sol, (select id from public.employees where name = 'Kai Carnet') kai,
       (select id from public.employees where name = 'Rin Carnet') rin, public.mis_hoy() hoy,
       (select id from public.pos_tables where area = 'Tokio' order by number limit 1) tokio1,
       (select id from public.dishes where name = 'Tonkotsu') tonkotsu, (select id from public.dishes where name = 'Taiyaki') taiyaki,
       (now() at time zone 'America/Caracas')::date as cal \gset
-- Los niveles de cada una (el más alto que ya alcanzó: nadie baja). Nami en 5, Rin en 2, Mei en 0 (todavía sin nivel).
insert into public.mis_estrellas_max (employee_id, nivel) values (:nami, 5), (:rin, 2)
  on conflict (employee_id) do update set nivel = excluded.nivel;
-- Una comanda cobrada a mano: quién la abrió, cuándo se cobró y sus platos [{"d": "Tonkotsu", "q": 2}]
create or replace function prueba.ca_comanda(p_emp bigint, p_at timestamptz, p_platos jsonb, p_mesa bigint) returns bigint
language plpgsql as $$
declare oid bigint; x jsonb;
begin
  insert into public.pos_orders (kind, table_id, status, opened_by, opened_at, closed_by, closed_at)
  values ('mesa', p_mesa, 'cobrada', p_emp, p_at - interval '30 minutes', p_emp, p_at) returning id into oid;
  for x in select * from jsonb_array_elements(p_platos) loop
    insert into public.pos_items (order_id, dish_id, name, variant, qty, unit_price, status, created_by, created_at, sent_at)
    select oid, d.id, d.name, '', coalesce((x ->> 'q')::numeric, 1), 10, 'enviado', p_emp, p_at - interval '20 minutes', p_at - interval '20 minutes'
    from public.dishes d where d.name = x ->> 'd';
  end loop;
  return oid;
end $$;
create or replace function prueba.ca_hora(p_dia date, p_min int default 0) returns timestamptz language sql as $$
  select public.mis_turno_ini(p_dia) + interval '10 hours' + make_interval(mins => p_min) $$;
create or replace function prueba.ca_titulo(p jsonb, p_clave text) returns jsonb language sql as $$
  select x from jsonb_array_elements(p -> 'titulos') x where x ->> 'clave' = p_clave $$;

set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null

-- ---------------------------------------------------------------- 1) Desde el primer día: color, frase y cumpleaños; lo demás, con su nivel
-- (21/12, la portada de idol: la frase y el plato son desde el primer día y el avatar se abre en el nivel 1; antes, 1 y 2)
select public.pos_carnet(:mei, '7201') as c0 \gset
select prueba.ok((:'c0'::jsonb ->> 'nivel')::int = 0 and (:'c0'::jsonb -> 'pide' ->> 'avatar')::int = 1 and (:'c0'::jsonb -> 'pide' ->> 'frase')::int = 0
                 and (:'c0'::jsonb -> 'pide' ->> 'dorado')::int = 5 and (:'c0'::jsonb ->> 'frase_max')::int = 40
                 and :'c0'::jsonb -> 'carnet' ->> 'avatar' is null and :'c0'::jsonb -> 'carnet' -> 'vitrina' = '[]'::jsonb,
  'su carnet: el nivel, qué pide cada cosa (avatar en el 1, frase desde el primer día, dorado en el 5) y nada elegido todavía');
select public.pos_carnet_guardar(:mei, '7201', '{"color": "miso", "cumple": {"dia": 29, "mes": 2}}') as g1 \gset
select prueba.ok(:'g1'::jsonb ->> 'color' = 'miso' and (:'g1'::jsonb ->> 'cumple_dia')::int = 29 and (:'g1'::jsonb ->> 'cumple_mes')::int = 2,
  'en el nivel 0 ya elige el color de su inicial y su cumpleaños (el 29 de febrero también)');
select prueba.ok(public.pos_carnet_guardar(:mei, '7201', '{"frase": "Hola"}') ->> 'frase' = 'Hola', 'la frase, desde el primer día');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :mei, '7201', '{"avatar": "ramen"}'), 'Se abre en el nivel 1 (Debut)',
  'el avatar se abre en el nivel 1');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :rin, '7205', '{"fondo": "sakura"}'), 'Se abre en el nivel 3 (Estrella)',
  'con nivel 2 el fondo todavía no (nivel 3)');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :rin, '7205', '{"celebracion": "sakura"}'), 'Se abre en el nivel 4 (Superestrella)',
  'la celebración propia, en el nivel 4');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :rin, '7205', '{"dorado": true}'), 'Se abre en el nivel 5 (Leyenda)',
  'lo dorado, en el nivel 5');
select public.pos_carnet_guardar(:rin, '7205', '{"avatar": "taiyaki", "tema": "celeste", "frase": "  ¡Okaerinasai!   Prueba el Tonkotsu.  "}') as g2 \gset
select prueba.ok(:'g2'::jsonb ->> 'avatar' = 'taiyaki' and :'g2'::jsonb ->> 'tema' = 'celeste'
                 and :'g2'::jsonb ->> 'frase' = '¡Okaerinasai! Prueba el Tonkotsu.',
  'con nivel 2: avatar, colores y la frase (sin espacios de más)');

-- ---------------------------------------------------------------- 2) Lo que se puede elegir
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :rin, '7205', '{"avatar": "dragon"}'), 'Esa opción no existe',
  'solo los 8 avatares');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :rin, '7205', '{"tema": 3}'), 'Esa opción no existe',
  'los colores van por nombre');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :rin, '7205', '{"sueldo": 100}'), 'Eso no se cambia en el carnet',
  'nada fuera del carnet');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :rin, '7205', '{}'), 'No hay nada que guardar',
  'sin cambios no guarda');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :rin, '7205', '{"frase": "Escríbeme a rin@correo.com"}'), 'Sin enlaces ni correos',
  'la frase no lleva correos');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :rin, '7205', '{"frase": "Mira ichiraku.ve"}'), 'Sin enlaces ni correos',
  'ni enlaces');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :rin, '7205', '{"frase": "Llámame 0414-123.45.67"}'), 'Sin números de teléfono',
  'ni teléfonos');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :rin, '7205', '{"frase": "Una frase demasiado larga para el carnet de hoy"}'),
  'hasta 40 letras', 'hasta 40 letras');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :rin, '7205', '{"plato": 999999}'), 'Elige un plato de la carta',
  'el plato tiene que estar en la carta');
select public.pos_carnet_guardar(:rin, '7205', format('{"plato": %s}', :tonkotsu)::jsonb) as g3 \gset
select prueba.ok((:'g3'::jsonb ->> 'plato_id')::bigint = :tonkotsu and :'g3'::jsonb ->> 'plato' = 'Tonkotsu', 'su plato favorito, con su nombre');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :rin, '7205', '{"cumple": {"dia": 31, "mes": 4}}'), 'Esa fecha no existe',
  'el 31 de abril no existe');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :rin, '7205', '{"cumple": "mañana"}'), 'Elige el día y el mes',
  'el cumpleaños va con día y mes');
select public.pos_carnet_guardar(:rin, '7205', '{"frase": null, "plato": null, "avatar": null}') as g4 \gset
select prueba.ok(:'g4'::jsonb ->> 'frase' is null and :'g4'::jsonb ->> 'plato_id' is null and :'g4'::jsonb ->> 'avatar' is null and :'g4'::jsonb ->> 'tema' = 'celeste',
  'quitar deja vacío solo lo que se quitó');
select public.pos_carnet_guardar(:rin, '7205', '{"avatar": "gato", "frase": "Cada mesa es una partida nueva."}') \g /dev/null

-- ---------------------------------------------------------------- 2b) Sin títulos (Edgar, 14/12: «Quitar los títulos»): apagados si no se dice otra cosa
select public.pos_carnet(:nami, '7202') as s0 \gset
select prueba.ok(not (:'s0'::jsonb ->> 'con_titulos')::boolean and :'s0'::jsonb -> 'titulos' = '[]'::jsonb, 'sin títulos: no se miden ni se muestran');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :nami, '7202', '{"titulo": "ramen"}'), 'Eso no se cambia en el carnet',
  'sin títulos no se elige ninguno');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :nami, '7202', '{"vitrina": ["tit_ramen"]}'), 'Esa insignia no es tuya todavía',
  'ni va uno en la vitrina');
reset role;
select prueba.ok(not exists (select 1 from public.carnet_titulos where employee_id = :nami), 'y no se guarda ninguno');

-- ---------------------------------------------------------------- 3) Títulos por logros (prendidos): se miden, se guardan y quedan para siempre
-- Metas chicas para la prueba, y los títulos cuentan desde hace 5 días (la racha también)
insert into public.pos_kv (key, value) values ('carnet', jsonb_build_object('titulos', true, 'titulos_desde', :'hoy'::date - 5, 'racha_desde', :'hoy'::date - 5,
  'metas', jsonb_build_object('ramen', 3, 'dulce', 2, 'mesa_llena', 2, 'cinco', 2, 'racha', 2, 'caja', 1, 'veterana', 2)))
  on conflict (key) do update set value = excluded.value;
-- Nami: lo de antes del inicio no cuenta; después, 3 ramen y 1 postre en dos mesas el mismo día; otro día una más
select prueba.ca_comanda(:nami, prueba.ca_hora(:'hoy'::date - 9), '[{"d": "Tonkotsu", "q": 5}, {"d": "Taiyaki", "q": 4}]', :tokio1) \g /dev/null
select prueba.ca_comanda(:nami, prueba.ca_hora(:'hoy'::date - 2), '[{"d": "Tonkotsu", "q": 2}]', :tokio1) as o1 \gset
select prueba.ca_comanda(:nami, prueba.ca_hora(:'hoy'::date - 2, 30), '[{"d": "Hokage"}, {"d": "Taiyaki"}]', :tokio1) as o2 \gset
select prueba.ca_comanda(:nami, prueba.ca_hora(:'hoy'::date - 1), '[{"d": "Agua"}]', :tokio1) as o3 \gset
-- Dos opiniones de 5 en sus mesas (y una de 4, que no cuenta)
insert into public.opiniones (order_id, token, rating, answered_at) values
  (:o1, 'carnet-prueba-1', 5, now()), (:o2, 'carnet-prueba-2', 5, now()), (:o3, 'carnet-prueba-3', 4, now());
-- Su misión del día cumplida los dos días que trabajó (racha de 2)
insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos) values
  (:nami, :'hoy'::date - 2, 1, 'Misión de prueba', 2), (:nami, :'hoy'::date - 1, 2, 'Misión de prueba', 3);
-- Fue la 1.ª del Top maid de noviembre
insert into public.mis_top_premios (mes, employee_id, puesto, puntos, nombre) values (date '2026-11-01', :nami, 1, 20, 'Nami Carnet');
-- Sol (caja) cerró dos cajas: una cuadró y la otra no
insert into public.pos_sessions (opened_at, opened_by, closed_at, closed_by, expected, counted, status) values
  (now() - interval '2 days', :sol, now() - interval '2 days' + interval '8 hours', :sol, '{"efectivo_usd": 50}', '{"efectivo_usd": 50}', 'cerrada'),
  (now() - interval '1 day', :sol, now() - interval '1 day' + interval '8 hours', :sol, '{"efectivo_usd": 50}', '{"efectivo_usd": 20}', 'cerrada');

set role authenticated;
select public.pos_carnet(:nami, '7202') as t1 \gset
select public.pos_carnet(:nami, '7202') as t2 \gset
select prueba.ok(prueba.ca_titulo(:'t1', 'ramen') @> '{"lleva": 3, "meta": 3, "ganado": true, "nuevo": true, "nombre": "Reina del ramen"}'
                 and prueba.ca_titulo(:'t1', 'dulce') @> '{"lleva": 2, "meta": 2, "ganado": true}',
  'Reina del ramen (3 de 3) y Dulce como Dango (postres y bebidas): solo lo de después del inicio, y salen como nuevos');
select prueba.ok(prueba.ca_titulo(:'t1', 'mesa_llena') @> '{"lleva": 2, "ganado": true}' and prueba.ca_titulo(:'t1', 'cinco') @> '{"lleva": 2, "ganado": true}'
                 and prueba.ca_titulo(:'t1', 'racha') @> '{"lleva": 2, "ganado": true}' and prueba.ca_titulo(:'t1', 'veterana') @> '{"lleva": 2, "ganado": true}'
                 and prueba.ca_titulo(:'t1', 'leyenda') @> '{"lleva": 5, "ganado": true}',
  'Mesa llena (2 mesas el mismo día), Cinco estrellas (las de 4 no cuentan), Racha de fuego, Veterana y Leyenda del local');
select prueba.ok(prueba.ca_titulo(:'t1', 'top_2026-11') @> '{"nombre": "Top maid de noviembre", "ganado": true}' and prueba.ca_titulo(:'t1', 'top') is null
                 and prueba.ca_titulo(:'t1', 'caja') is null,
  'Top maid lleva el mes que ganó; Caja perfecta no le sale a una maid que nunca cerró caja');
reset role;
select prueba.ok(prueba.ca_titulo(:'t2', 'ramen') @> '{"ganado": true, "nuevo": false}'
                 and (select count(*) from public.carnet_titulos where employee_id = :nami) = 8,
  'la segunda vez ya no son nuevos; quedan guardados los 8');
set role authenticated;
select public.pos_carnet(:sol, '7203') as t3 \gset
select public.pos_carnet(:mei, '7201') as t4 \gset
select prueba.ok(prueba.ca_titulo(:'t3', 'caja') @> '{"lleva": 1, "meta": 1, "ganado": true}' and prueba.ca_titulo(:'t4', 'top') @> '{"lleva": 0, "ganado": false}'
                 and prueba.ca_titulo(:'t4', 'ramen') @> '{"lleva": 0, "ganado": false}',
  'Caja perfecta: el cierre que cuadró (el que no cuadró no cuenta); a quien no ganó nada le sale lo que pide');
-- Aunque suba la meta, lo ganado se queda
reset role;
update public.pos_kv set value = value || '{"metas": {"ramen": 500}}' where key = 'carnet';
set role authenticated;
select public.pos_carnet(:nami, '7202') as t5 \gset
select prueba.ok(prueba.ca_titulo(:'t5', 'ramen') @> '{"lleva": 3, "meta": 500, "ganado": true}', 'el título ganado queda aunque la meta suba');

-- ---------------------------------------------------------------- 4) Título y vitrina: solo lo suyo
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :rin, '7205', '{"titulo": "ramen"}'), 'Se abre en el nivel 3',
  'el título se elige desde el nivel 3');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :nami, '7202', '{"titulo": "caja"}'), 'Ese título no es tuyo todavía',
  'solo un título que ganó');
-- Nami compró el Pin de honor con la estrella
reset role;
insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta, usado, datos)
select :nami, c.id, 'insignia', 0, :'hoy'::date, :'hoy'::date, true, '{"insignia": "estrella"}' from public.com_catalogo c where c.efecto = 'insignia' limit 1;
set role authenticated;
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :nami, '7202', '{"vitrina": ["pin_ramen"]}'), 'Esa insignia no es tuya todavía',
  'en la vitrina, solo los pines que compró');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :nami, '7202', '{"vitrina": ["pin_estrella", "tit_ramen", "tit_cinco", "tit_racha"]}'),
  'caben 3', 'la vitrina lleva 3');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :nami, '7202', '{"vitrina": ["tit_ramen", "tit_ramen"]}'), 'ya está en la vitrina',
  'sin repetir');
select public.pos_carnet_guardar(:nami, '7202', '{"titulo": "top_2026-11", "vitrina": ["pin_estrella", "tit_ramen", "tit_top_2026-11"], "celebracion": "sakura",
                                                  "dorado": true, "avatar": "ramen", "fondo": "estrellas", "frase": "Cada mesa es una partida nueva."}') as g5 \gset
select prueba.ok(:'g5'::jsonb ->> 'titulo_txt' = 'Top maid de noviembre' and :'g5'::jsonb -> 'vitrina' = '["pin_estrella", "tit_ramen", "tit_top_2026-11"]'::jsonb
                 and :'g5'::jsonb ->> 'celebracion' = 'sakura' and (:'g5'::jsonb ->> 'dorado')::boolean and :'g5'::jsonb ->> 'fondo' = 'estrellas',
  'Leyenda: su título, la vitrina con su pin y sus títulos, la celebración y lo dorado');
reset role;
select prueba.ok(exists (select 1 from public.pos_log where employee_id = :nami and action = 'carnet' and detail -> 'cambios' ? 'vitrina'),
  'cada cambio queda en el registro');

-- ---------------------------------------------------------------- 5) Lo que ve el equipo y lo que solo ve ella
reset role;
update public.carnet set cumple = make_date(2000, extract(month from :'cal'::date)::int, extract(day from :'cal'::date)::int) where employee_id = :rin;
set role authenticated;
select public.pos_carnets(:mei, '7201') as eq \gset
select prueba.ok(exists (select 1 from jsonb_array_elements(:'eq'::jsonb -> 'todas') x
                         where (x ->> 'id')::bigint = :nami and x ->> 'titulo_txt' = 'Top maid de noviembre' and x ->> 'avatar' = 'ramen' and (x ->> 'dorado')::boolean)
                 and exists (select 1 from jsonb_array_elements(:'eq'::jsonb -> 'todas') x where (x ->> 'id')::bigint = :rin and (x ->> 'cumple_hoy')::boolean)
                 and not exists (select 1 from jsonb_array_elements(:'eq'::jsonb -> 'todas') x where x ? 'frase' or x ? 'plato_id' or x ? 'cumple_dia' or x ? 'celebracion')
                 and (:'eq'::jsonb -> 'yo' ->> 'id')::bigint = :mei and :'eq'::jsonb -> 'yo' ? 'cumple_dia',
  'el equipo ve avatar, título, lo dorado y quién cumple hoy; la frase, el plato, la fecha y la celebración solo los ve ella');
select prueba.ok(not exists (select 1 from jsonb_array_elements(:'eq'::jsonb -> 'todas') x where (x ->> 'id')::bigint = :kai),
  'quien no tiene carnet no sale');
-- Si se apagan los títulos, el que había elegido deja de salir (sin borrarlo)
reset role;
update public.pos_kv set value = value || '{"titulos": false}' where key = 'carnet';
set role authenticated;
select public.pos_carnets(:mei, '7201') as eq2 \gset
select prueba.ok(exists (select 1 from jsonb_array_elements(:'eq2'::jsonb -> 'todas') x
                         where (x ->> 'id')::bigint = :nami and x ->> 'titulo_txt' is null and x ->> 'titulo' is null and x ->> 'avatar' = 'ramen'),
  'con los títulos apagados, el título de cada una deja de salir');
reset role;
update public.pos_kv set value = value || '{"titulos": true}' where key = 'carnet';
set role authenticated;
select prueba.falla(format('select public.pos_carnet(%s, %L)', :kai, '7204'), 'El carnet es de quienes juegan', 'cocina no tiene carnet');
select prueba.falla(format('select public.pos_carnet(%s, %L)', :mei, '0000'), 'PIN', 'con el PIN de ella');
select prueba.falla('select * from public.carnet', 'permission denied', 'la tabla no se lee desde la tablet');
select prueba.falla(format('select public.carnet_json(%s, true)', :nami), 'permission denied', 'ni el carnet completo de otra');
select prueba.falla(format('select public.carnet_titulos_medir(%s, 5)', :nami), 'permission denied', 'ni medir títulos por fuera');

-- ---------------------------------------------------------------- 6) Gestión › Equipo: ver y borrar una frase
select prueba.falla(format('select public.gestion_carnet_borrar_frase(%s)', :nami), 'Sin permiso', 'la tablet no borra frases');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false) \g /dev/null
select prueba.ok(public.gestion_carnet(:nami) ->> 'frase' = 'Cada mesa es una partida nueva.', 'Gestión ve la frase');
select public.gestion_carnet_borrar_frase(:nami) \g /dev/null
select prueba.ok(public.gestion_carnet(:nami) ->> 'frase' is null, 'y la borra');
reset role;
select prueba.ok(exists (select 1 from public.pos_log where employee_id = :nami and action = 'carnet_frase_borrada'), 'queda en el registro');
set role anon;
select prueba.falla(format('select public.pos_carnets(%s, %L)', :mei, '7201'), 'permission denied', 'nadie de afuera lo pide');
reset role;

select prueba.ok(true, 'PASARON las pruebas del carnet');
rollback;
