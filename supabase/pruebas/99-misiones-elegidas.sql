-- Misiones elegidas por Edgar (24/11): lo que aprobó está prendido con sus cambios; meseras y cajeras tienen sus misiones;
-- cada una, su misión del día (Parte 8, Edgar 13/12: al azar, 50 % fácil, 35 % regular y 15 % difícil; ya no hay extra);
-- una misión con «frecuencia» sale ese % de los días; el plato de la semana y la promo del
-- día; y las formas nuevas de medir (clientes que vuelven, opiniones, rachas, cierre de caja cuadrado…).
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
select setseed(0.24);

-- 1) La selección quedó como la decidió Edgar
select prueba.ok((select value ->> 'fecha' from public.pos_kv where key = 'misiones_elegidas') = '2026-11-24'
  and (select count(*) from public.mis_catalogo where activa) = 73,
  'la selección de Edgar está aplicada: 73 misiones prendidas (las 78 del 30/11 menos la #15, #40, #44, #48, #54 y #55 (E2) y la #99 (E9), apagadas el 1/12, más la #115 de los permisos de WhatsApp del 9/12 y la #116 de los platos del libro de la Parte 8)');
select prueba.ok(not exists (select 1 from public.mis_catalogo where activa and numero in
    (4, 6, 38, 39, 49, 50, 51, 57, 66, 67, 68, 70, 71, 74, 78, 79, 80, 81, 82, 84, 85, 90, 93, 95, 96, 100)),
  'las rechazadas, las pendientes y las que esperan (semanales #70 y #71, anulación por error #80) quedan apagadas');
select prueba.ok(not exists (select 1 from public.mis_catalogo where activa and not public.mis_tipo_medible(tipo)),
  'todas las prendidas se pueden medir');
select prueba.ok((select texto = 'Cierra 3 comandas de $30 o más' and params ->> 'n' = '3' from public.mis_catalogo where numero = 1)
  and (select dias = 'todos' from public.mis_catalogo where numero = 3)
  and (select nivel = 1 from public.mis_catalogo where numero = 23)
  and (select params ->> 'monto' = '18' from public.mis_catalogo where numero = 20)
  and (select texto = 'Vende 2 postres en una misma comanda' from public.mis_catalogo where numero = 29)
  and (select params -> 'nombres' = '["Gyozas"]'::jsonb from public.mis_catalogo where numero = 40)
  and (select nivel = 3 from public.mis_catalogo where numero = 94),
  'los cambios de Edgar están: 3 comandas en la #1, todos los días en la #3, nivel 1 en la #23, $18 en la #20 (1/12), 2 postres en la #29 (1/12), Gyozas en la #40, nivel 3 en la #94');
select prueba.ok((select activa and nivel = 3 and tipo = 'equipo_meta' and params ->> 'pct' = '150' and para = 'todas' from public.mis_catalogo where numero = 101),
  'la #101 que pidió Edgar (el local pasa la meta por 50 % = 3 puntos) está prendida para todas');
select prueba.ok((select array_agg(numero order by numero) from public.mis_catalogo where activa and para = 'cajeras') = '{75,97,98,108,109,110,112,115}'
  and not exists (select 1 from public.mis_catalogo where extra)
  and public.mis_ajustes() ->> 'plato_semana' = 'Tonkotsu',
  'las de caja son para las cajeras, ya no hay misión extra (Parte 8) y el plato de la semana es Tonkotsu');
-- Cada tipo de día, las meseras y las cajeras tienen misión fácil, media y difícil (sin contar las que dependen de algo)
select prueba.ok(not exists (
    select 1 from unnest(array['flojos', 'normales', 'fuertes']) t cross join unnest(array['meseras', 'cajeras']) g cross join generate_series(1, 3) n
    where not exists (select 1 from public.mis_catalogo k
                      where k.activa and not k.extra and k.nivel = n and k.para in ('todas', g) and k.dias in ('todos', t)
                        and not k.params ? 'frecuencia' and not coalesce((k.params ->> 'promo')::boolean, false)
                        and not coalesce((k.params ->> 'semana')::boolean, false))),
  'todos los días, meseras y cajeras tienen para elegir misión fácil, media y difícil');

-- 2) Cada una recibe su misión del día (Parte 8): una sola, de su grupo, al azar (50 % fácil, 35 % regular y 15 % difícil),
--    en el lugar de su dificultad, con 2, 3 o 5 tokens
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Nami Elegidas', 'Maid nivel 1', false, extensions.crypt('7676', extensions.gen_salt('bf'))),
  ('Luz Elegidas', 'Caja', true, extensions.crypt('7777', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Nami Elegidas') nami, (select id from public.employees where name = 'Luz Elegidas') luz \gset
update public.employees set juega_misiones = true where id = :luz;
select '2031-03-04'::date as dia \gset
select public.mis_asignar_persona(:nami, :'dia'), public.mis_asignar_persona(:luz, :'dia');
select prueba.ok((select count(*) from public.mis_personal where employee_id = :nami and fecha = :'dia') = 1
  and (select count(*) from public.mis_personal where employee_id = :luz and fecha = :'dia') = 1
  and (select bool_and(slot between 1 and 3 and slot = nivel and origen = 'diaria' and puntos = (array[2, 3, 5])[nivel])
       from public.mis_personal where fecha = :'dia' and employee_id in (:nami, :luz))
  and not exists (select 1 from public.mis_dia where fecha = :'dia'),
  'cada día, cada una tiene una sola misión del día, en el lugar de su dificultad, con 2, 3 o 5 tokens (ya no hay misiones del grupo)');
select prueba.ok(not exists (select 1 from public.mis_personal p join public.mis_catalogo k on k.id = p.catalogo_id
                             where p.fecha = :'dia' and ((p.employee_id = :nami and k.para = 'cajeras') or (p.employee_id = :luz and k.para = 'meseras'))),
  'a las meseras no les tocan misiones de caja ni a las cajeras las de mesera');
-- En 300 días: la dificultad sale al azar, más o menos en esa proporción, y nunca una de equipo, una racha, una de
-- opiniones (en pausa, i17) ni una de cocinar (Nami no tiene páginas en el libro)
select count(public.mis_asignar_persona(:nami, d::date)) from generate_series('2034-01-01'::date, '2034-01-01'::date + 299, interval '1 day') d \gset x_
select string_agg(nivel || ':' || n, ' ' order by nivel) as reparto from (
  select nivel, count(*) n from public.mis_personal where employee_id = :nami and fecha between '2034-01-01' and '2034-01-01'::date + 299 group by nivel) z \gset
select prueba.ok((select count(*) = 300 and count(*) filter (where nivel = 1) between 120 and 180 and count(*) filter (where nivel = 2) between 75 and 135
                         and count(*) filter (where nivel = 3) between 25 and 65
                  from public.mis_personal where employee_id = :nami and fecha between '2034-01-01' and '2034-01-01'::date + 299),
  'en 300 días le tocan unas 50 % fáciles, 35 % regulares y 15 % difíciles (' || :'reparto' || ')');
select prueba.ok(not exists (select 1 from public.mis_personal p where p.employee_id = :nami and p.fecha between '2034-01-01' and '2034-01-01'::date + 299
                             and (p.tipo like 'equipo\_%' or p.tipo = 'racha' or public.mis_tipo_opinion(p.tipo) or p.tipo in ('drp_cocina', 'drp_platos'))),
  'no le salen las de equipo, las rachas, las de opiniones ni las de cocinar (no tiene páginas en el libro)');
select prueba.ok(not exists (select 1 from public.mis_personal a join public.mis_personal b on b.employee_id = a.employee_id and b.fecha = a.fecha + 1
                             where a.employee_id = :nami and a.fecha between '2034-01-01' and '2034-01-01'::date + 298 and a.catalogo_id = b.catalogo_id
                               and (select count(*) from public.com_candidatas(:nami, b.fecha, b.nivel, 'x') c
                                    where c.nivel = b.nivel and c.dias in ('todos', public.mis_tipo_dia(b.fecha))) > 0),
  'no repite la misión de ayer cuando hay otra de esa dificultad');
select prueba.ok(public.mis_grupo((select id from public.employees where job_title ~* '^\s*caj' limit 1)) = 'cajeras'
  and public.mis_grupo((select id from public.employees where coalesce(job_title, '') !~* '^\s*caj' limit 1)) = 'meseras',
  'quien tiene cargo de caja va con las cajeras; las demás, con las meseras');

-- 3) Una misión con «frecuencia» sale ese porcentaje de los días (así salía la #43 hasta el 1/12: se prueba con ella)
update public.mis_catalogo set params = params || '{"frecuencia": 40}' where numero = 43;
select id as m43 from public.mis_catalogo where numero = 43 \gset
select prueba.ok((select count(*) filter (where public.mis_azar(d::date, :m43) < 40) between 100 and 140
                  from generate_series('2031-01-01'::date, '2031-10-27'::date, interval '1 day') d),
  'la #43 toca en unos 40 de cada 100 días');
select min(d::date) as dia_si from generate_series('2032-01-01'::date, '2032-03-01'::date, interval '1 day') d
  where public.mis_azar(d::date, :m43) < 40 and public.mis_tipo_dia(d::date) = 'normales' \gset
select min(d::date) as dia_no from generate_series('2032-01-01'::date, '2032-03-01'::date, interval '1 day') d
  where public.mis_azar(d::date, :m43) >= 40 \gset
-- (para la prueba solo quedan prendidas las regulares de las meseras: a Nami le toca una regular)
create temp table activas_antes as select id, activa from public.mis_catalogo;
update public.mis_catalogo set activa = false where nivel <> 2 and para in ('todas', 'meseras');
select public.mis_asignar_persona(:nami, :'dia_si'), public.mis_asignar_persona(:nami, :'dia_no');
select prueba.ok((select catalogo_id = :m43 from public.mis_personal where employee_id = :nami and fecha = :'dia_si')
  and (select catalogo_id is distinct from :m43 from public.mis_personal where employee_id = :nami and fecha = :'dia_no'),
  'el día que le toca, la #43 sale primero entre las regulares; el día que no, no sale');
update public.mis_catalogo k set activa = a.activa from activas_antes a where a.id = k.id;

-- 4) El plato de la semana va en el texto; sin plato no sale. La promo del día solo sale con una promo activa. (Para la
--    prueba solo queda prendida la de cada caso: a Nami le toca esa o ninguna.)
update public.mis_catalogo set activa = (numero = 52);
select public.mis_asignar_persona(:nami, '2031-05-06');
select prueba.ok((select texto from public.mis_personal where employee_id = :nami and fecha = '2031-05-06') = 'Vende 1 del plato de la semana (Tonkotsu)',
  'la misión del plato de la semana dice cuál es: «Vende 1 del plato de la semana (Tonkotsu)»');
update public.pos_kv set value = value || '{"plato_semana": ""}' where key = 'misiones';
select public.mis_asignar_persona(:nami, '2031-05-07');
select prueba.ok(not exists (select 1 from public.mis_personal where employee_id = :nami and fecha = '2031-05-07'),
  'sin plato de la semana elegido, esa misión no sale');
update public.mis_catalogo set activa = (numero = 54);
delete from public.promos;
select public.mis_asignar_persona(:nami, '2031-05-13');   -- martes (flojo) sin promo
insert into public.promos (name, percent, days, start_time, end_time, category_ids)
values ('Martes de prueba', 10, '{2}', '12:00', '22:00', array[(select id from public.categories where name = 'Ramen')]);
select public.mis_asignar_persona(:nami, '2031-05-20');   -- martes con promo
select prueba.ok(not exists (select 1 from public.mis_personal where employee_id = :nami and fecha = '2031-05-13')
  and (select k.numero from public.mis_personal p join public.mis_catalogo k on k.id = p.catalogo_id where p.employee_id = :nami and p.fecha = '2031-05-20') = 54,
  'la misión de la promo del día solo sale el día que hay una promo activa');

-- 5) Las formas nuevas de medir, con pedidos de prueba de una maid y una cajera nuevas
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Sakura Prueba', 'Maid nivel 2', false, extensions.crypt('7171', extensions.gen_salt('bf'))),
  ('Caja Prueba', 'Caja', true, extensions.crypt('7272', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Sakura Prueba') maid, (select id from public.employees where name = 'Caja Prueba') caja,
       public.mis_hoy() hoy \gset
-- La cajera de prueba no se llama «Cajera…»: se le activa a mano (en producción entra sola por su cargo)
update public.employees set juega_misiones = true where id = :caja;
-- Horas fijas del día de hoy en Venezuela (así la prueba no depende de la hora a la que corre)
create function pg_temp.a_las(p_dia date, p_hora int) returns timestamptz language sql immutable as $$
  select (p_dia + make_time(p_hora, 0, 0)) at time zone 'America/Caracas' $$;
create function pg_temp.pedido(p_emp bigint, p_cuando timestamptz, p_platos text[], p_cliente bigint default null) returns bigint
language plpgsql as $$
declare oid bigint; d text;
begin
  insert into public.pos_orders (kind, label, status, opened_by, opened_at, closed_by, closed_at, customer_id)
  values ('mesa', 'Prueba', 'cobrada', p_emp, p_cuando - interval '25 minutes', p_emp, p_cuando, p_cliente) returning id into oid;
  foreach d in array p_platos loop
    insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status, created_by, created_at, sent_at)
    select oid, x.id, x.name, 1, 5, 'enviado', p_emp, p_cuando - interval '24 minutes', p_cuando - interval '22 minutes'
    from public.dishes x where x.name = d;
  end loop;
  return oid;
end $$;
-- La #29: 4 postres en una misma comanda
select pg_temp.pedido(:maid, pg_temp.a_las(:'hoy', 11), array['Dorayaki', 'Taiyaki', 'Dangos', 'Dorayaki', 'Teuchi']) as o1 \gset
select prueba.ok((public.mis_medir(:maid, :'hoy', 'comandas_con', '{"n": 1, "con": "postres", "min": 4}') ->> 'actual')::int = 1
  and (public.mis_medir(:maid, :'hoy', 'comandas_con', '{"n": 1, "con": "postres", "min": 5}') ->> 'actual')::int = 0,
  'la #29 cuenta la comanda con 4 postres (y no si pide 5)');
-- La #45: postre en la mitad de sus comandas (con mínimo de comandas)
select pg_temp.pedido(:maid, pg_temp.a_las(:'hoy', 12), array['Teuchi', 'Té Verde']) as o2 \gset
select prueba.ok((public.mis_medir(:maid, :'hoy', 'proporcion', '{"con": "postre", "pct": 50, "minimo": 2}') ->> 'actual')::int = 1
  and (public.mis_medir(:maid, :'hoy', 'proporcion', '{"con": "postre", "pct": 60, "minimo": 2}') ->> 'actual')::int = 0
  and (public.mis_medir(:maid, :'hoy', 'proporcion', '{"con": "postre", "pct": 50, "minimo": 6}') ->> 'actual')::int = 0
  and public.mis_tipo_cierre('proporcion'),
  'la #45: postre en la mitad de sus comandas (1 de 2 = 50 %), con el mínimo de comandas, al cerrar la caja');
-- Las #63–65: clientes que vuelven
insert into public.customers (name, phone) values ('Cliente que vuelve', '04140000001') returning id as cli \gset
select pg_temp.pedido(:maid, pg_temp.a_las(:'hoy'::date - 10, 12), array['Teuchi'], :cli);
select pg_temp.pedido(:maid, pg_temp.a_las(:'hoy'::date - 5, 12), array['Teuchi'], :cli);
select pg_temp.pedido(:maid, pg_temp.a_las(:'hoy', 13), array['Teuchi'], :cli) as o3 \gset
select prueba.ok((public.mis_medir(:maid, :'hoy', 'vuelven', '{"n": 2}') ->> 'actual')::int = 1
  and (public.mis_medir(:maid, :'hoy', 'vuelven', '{"n": 1, "visitas": 3}') ->> 'actual')::int = 1
  and (public.mis_medir(:maid, :'hoy', 'vuelven', '{"n": 1, "visitas": 5}') ->> 'actual')::int = 0,
  'las #63–65 cuentan al cliente que vuelve (es su 3.ª visita: no llega a la 5.ª)');
-- Las #69, #72 y #73: opiniones que los clientes respondieron hoy, en pedidos donde ella anotó
insert into public.opiniones (order_id, token, rating, comment, answered_at) values
  (:o1, 'tok-prueba-1', 5, 'Sakura nos atendió increíble', now()),
  (:o2, 'tok-prueba-2', 4, 'Muy rico todo', now());
select prueba.ok((public.mis_medir(:maid, :'hoy', 'opiniones', '{"n": 1, "estrellas": 5}') ->> 'actual')::int = 1
  and (public.mis_medir(:maid, :'hoy', 'nombrada', '{"n": 1}') ->> 'actual')::int = 1
  and (public.mis_medir(:maid, :'hoy', 'sin_quejas', '{"minimo": 2}') ->> 'actual')::int = 1,
  'la #69 cuenta la opinión de 5 estrellas, la #72 la que la nombra y la #73 se cumple sin opiniones de 3 estrellas o menos');
insert into public.opiniones (order_id, token, rating, comment, answered_at) values (:o3, 'tok-prueba-3', 3, 'Tardó un poco', now());
select prueba.ok((public.mis_medir(:maid, :'hoy', 'sin_quejas', '{"minimo": 2}') ->> 'actual')::int = 0
  and (public.mis_medir(:caja, :'hoy', 'nombrada', '{"n": 1}') ->> 'actual')::int = 0,
  'con una opinión de 3 estrellas ya no se cumple la #73; y nadie gana por una opinión que nombra a otra');
-- Las #91 y #92: rachas de días de trabajo seguidos
insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos)
select :maid, :'hoy'::date - g, 1, 'Fácil de prueba', 1 from generate_series(1, 2) g;
select pg_temp.pedido(:maid, pg_temp.a_las(:'hoy'::date - 1, 12), array['Teuchi']);
select pg_temp.pedido(:maid, pg_temp.a_las(:'hoy'::date - 2, 12), array['Teuchi']);
select prueba.ok((public.mis_medir(:maid, :'hoy', 'racha', '{"dias": 3, "nivel": 1}') ->> 'actual')::int = 2,
  'la racha de la #91 lleva 2 de 3 mientras hoy no cumpla la fácil');
insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos) values (:maid, :'hoy', 1, 'Fácil de hoy', 1);
select prueba.ok((public.mis_medir(:maid, :'hoy', 'racha', '{"dias": 3, "nivel": 1}') ->> 'actual')::int = 3
  and (public.mis_medir(:maid, :'hoy', 'racha', '{"dias": 5}') ->> 'actual')::int = 3,
  'con la fácil de hoy, la #91 llega a 3 días seguidos; la #92 lleva 3 de 5');
-- Un día que trabajó sin cumplir corta la racha (los días que no trabajó no cuentan)
delete from public.mis_logros where employee_id = :maid and fecha = :'hoy'::date - 2;
select prueba.ok((public.mis_medir(:maid, :'hoy', 'racha', '{"dias": 3, "nivel": 1}') ->> 'actual')::int = 2,
  'un día de trabajo sin cumplir corta la racha');
-- La #97: cierre de caja cuadrado (la cajera)
insert into public.pos_sessions (opened_by, opened_at, status, closed_by, closed_at, expected, counted)
values (:caja, pg_temp.a_las(:'hoy', 9), 'cerrada', :caja, pg_temp.a_las(:'hoy', 22), '{"efectivo_usd": 100, "pago_movil": 5000}', '{"efectivo_usd": 100.5, "pago_movil": 5000, "_inv": {}}');
select prueba.ok((public.mis_medir(:caja, :'hoy', 'cierre_cuadrado', '{"monto": 1}') ->> 'actual')::int = 1
  and (public.mis_medir(:caja, :'hoy', 'cierre_cuadrado', '{"monto": 0.5}') ->> 'actual')::int = 0
  and (public.mis_medir(:maid, :'hoy', 'cierre_cuadrado', '{"monto": 1}') ->> 'actual')::int = 0
  and public.mis_tipo_cierre('cierre_cuadrado'),
  'la #97: la cajera que cerró con diferencia menor a Ref 1 la cumple (al cerrar la caja); con Ref 0,50 de diferencia no llega a Ref 0,50');

-- 6) La tablet le muestra su misión del día (una, de su grupo) y la de la semana (Parte 8)
delete from public.mis_dia where fecha = :'hoy';
delete from public.mis_personal where fecha = :'hoy' and employee_id in (:maid, :caja);
update public.mis_catalogo set activa = true where numero in (1, 2, 3, 58, 75, 97, 98);
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.mis_estado(:maid, '7171') as em \gset
select public.mis_estado(:caja, '7272') as ec \gset
reset role;
select prueba.ok(:'em'::jsonb ->> 'grupo' = 'meseras' and :'ec'::jsonb ->> 'grupo' = 'cajeras'
  and jsonb_array_length(:'em'::jsonb -> 'misiones') = 1 and jsonb_array_length(:'ec'::jsonb -> 'misiones') = 1
  and not (:'em'::jsonb -> 'misiones' -> 0 ->> 'extra')::boolean
  and not exists (select 1 from jsonb_array_elements(:'em'::jsonb -> 'misiones') x
                  where x ->> 'texto' in (select texto from public.mis_catalogo where para = 'cajeras'))
  and :'em'::jsonb -> 'semana' ->> 'tipo' in ('mesas', 'ventas', 'opiniones') and :'ec'::jsonb -> 'semana' ->> 'tipo' = 'cobradas',
  'la tablet le muestra su misión del día (una, sin las de caja ni la extra) y su misión de la semana (la cajera: cobrar cuentas)');

-- 7) Top maid del mes: las meseras por los puntos de misiones del mes (sin juegos, sin el mes pasado y sin cajeras)
delete from public.mis_logros where employee_id in (:maid, :caja);
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Hana Prueba', 'Maid · Hana', false, extensions.crypt('7373', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Hana Prueba') hana, date_trunc('month', :'hoy'::date)::date ini \gset
insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos) values
  (:maid, :'ini', 1, 'Fácil', 1), (:maid, :'ini', 3, 'Difícil', 3),
  (:hana, :'ini', 2, 'Media', 2), (:hana, :'ini'::date - 1, 3, 'Del mes pasado', 3),
  (:caja, :'ini', 3, 'Difícil de caja', 3);
insert into public.mis_puntos (employee_id, delta, motivo) values (:hana, 3, 'juego:ruleta');
create function pg_temp.del_top(p_rk jsonb, p_nombre text) returns jsonb language sql immutable as $$
  select x from jsonb_array_elements(p_rk) x where x ->> 'nombre' = p_nombre $$;
-- (el orden por misiones: la regla de antes de diciembre de 2026; la de ahora, por puntaje, en 99-top-mezcla.sql)
insert into public.pos_kv (key, value) values ('misiones', '{}'::jsonb) on conflict (key) do nothing;
update public.pos_kv set value = value || '{"top_mezcla_desde": "2999-01-01"}' where key = 'misiones';
select public.mis_ranking(:'hoy', :hana) as rk \gset
select prueba.ok((pg_temp.del_top(:'rk', 'Sakura') ->> 'puntos')::int = 4 and (pg_temp.del_top(:'rk', 'Hana') ->> 'puntos')::int = 2
  and (pg_temp.del_top(:'rk', 'Sakura') ->> 'puesto')::int < (pg_temp.del_top(:'rk', 'Hana') ->> 'puesto')::int
  and (pg_temp.del_top(:'rk', 'Hana') ->> 'yo')::boolean and not (pg_temp.del_top(:'rk', 'Sakura') ->> 'yo')::boolean
  and pg_temp.del_top(:'rk', 'Caja') is null,
  'el Top maid ordena a las meseras por los puntos de misiones del mes; no cuentan los juegos, el mes pasado ni la cajera');
insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos) values (:hana, :'hoy', 1, 'Fácil de hoy', 2);
select public.mis_ranking(:'hoy', :hana) as rk \gset
select prueba.ok((pg_temp.del_top(:'rk', 'Hana') ->> 'puesto')::int = (pg_temp.del_top(:'rk', 'Sakura') ->> 'puesto')::int,
  'con los mismos puntos, las dos comparten el puesto');
update public.pos_kv set value = value - 'top_mezcla_desde' where key = 'misiones';
set role authenticated;
select public.mis_estado(:hana, '7373') as eh \gset
reset role;
select prueba.ok((pg_temp.del_top(:'eh'::jsonb -> 'ranking', 'Hana') ->> 'yo')::boolean,
  'la tablet recibe el Top maid con su puesto marcado');

-- 8) Premio del Top maid al empezar el mes: +10, +6 y +3 a las 3 primeras del mes anterior, una sola vez
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Rin Prueba', 'Maid · Rin', false, extensions.crypt('7474', extensions.gen_salt('bf'))),
  ('Yumi Prueba', 'Maid · Yumi', false, extensions.crypt('7575', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Rin Prueba') rin, (select id from public.employees where name = 'Yumi Prueba') yumi,
       (date_trunc('month', :'hoy'::date) - interval '1 month')::date pm \gset
delete from public.mis_logros where employee_id in (:maid, :hana, :caja, :rin, :yumi);
delete from public.mis_top_premios;
delete from public.pos_kv where key = 'top_maid';
-- (El día 1 del mes, el mis_estado de arriba ya repartió el premio del mes pasado con los datos de antes: se borra para que
-- esta prueba no dependa de la fecha; el 01/01 el CI falló por eso)
delete from public.mis_puntos where motivo = 'top_maid';
insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos) values
  (:maid, :'pm', 1, 'Fácil', 3), (:maid, :'pm', 2, 'Media', 3), (:hana, :'pm', 1, 'Fácil', 4),
  (:rin, :'pm', 1, 'Fácil', 2), (:yumi, :'pm', 1, 'Fácil', 1), (:caja, :'pm', 3, 'Difícil de caja', 9);
select public.mis_top_revisar(:'hoy');
select public.mis_top_revisar(:'hoy');
select prueba.ok((select string_agg(nombre || ':' || puesto || ':' || puntos, ',' order by puesto) from public.mis_top_premios where mes = :'pm') = 'Sakura:1:20,Hana:2:6,Rin:3:3'
  and (select sum(delta) from public.mis_puntos where motivo = 'top_maid') = 29 and (select count(*) from public.mis_puntos where motivo = 'top_maid') = 3,
  'al empezar el mes, las 3 primeras del Top maid del mes pasado ganan +20 (Edgar, 14/12), +6 y +3 puntos (una sola vez; la 4.ª y la cajera no)');
set role authenticated;
select public.mis_estado(:maid, '7171') as es \gset
reset role;
select prueba.ok((:'es'::jsonb -> 'top_premio' ->> 'puesto')::int = 1 and (:'es'::jsonb -> 'top_premio' ->> 'puntos')::int = 20
  and :'es'::jsonb -> 'campeona' ->> 'nombre' = 'Sakura',
  'la ganadora recibe su premio en la tablet y todas ven quién fue la Top maid del mes pasado');
set role authenticated;
select public.mis_top_visto(:maid, '7171', (:'es'::jsonb -> 'top_premio' ->> 'id')::bigint);
select public.mis_estado(:maid, '7171') as es \gset
reset role;
select prueba.ok(:'es'::jsonb -> 'top_premio' = 'null'::jsonb or :'es'::jsonb -> 'top_premio' is null,
  'después de verlo, el premio no se vuelve a celebrar');
select set_config('request.jwt.claims', '', false);
rollback;
\echo TODAS LAS PRUEBAS DE LAS MISIONES ELEGIDAS PASARON
