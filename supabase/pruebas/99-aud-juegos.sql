-- Arreglos de la economía de los juegos (auditoría del 30/11, decisiones de Edgar del 1/12). Cada sección reproduce lo
-- que encontró la auditoría (auditoria-30-11/economia.json) y comprueba el arreglo:
--   E3  tope de 2 estrellas por maid al día y 30 días trabajados para los regalos de nivel 4 y 5
--   E11 niveles de estrellas a las 3, 8, 15, 30 y 50 y el sorteo de cartas de su nivel o del siguiente
--   E4  la #61 es de las meseras, cada cliente nuevo cuenta para quien abrió la mesa (la caja, con la #98) y Gestión lista
--       aparte los clientes nuevos con el mismo teléfono
--   E5  «Vende más que ayer» y «…que tu promedio» sin ventas en la semana anterior
--   E6  el Top maid sin las misiones de cartas · E7 empates en el Top maid
--   E9  las misiones de cobrar de la cajera
--   E10 una misión nunca vale más de ×3
--   E14 los 7 premios que rotan salen en el sorteo de los lunes
--   E13 la Foto de equipo y la #86 piden pasar la meta del día por 10 %
--   y supabase/datos-aud-juegos.sql, que corre una sola vez en producción.
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
-- Estas pruebas son del candado por nivel de estrellas (el de antes): sin drops. El desbloqueo de objetos cocinando recetas
-- (Edgar, 9/12) se prueba en 99-drops.sql
insert into public.pos_kv (key, value) values ('drops', '{"activo": false}'::jsonb)
on conflict (key) do update set value = public.pos_kv.value || '{"activo": false}'::jsonb;
select setseed(0.30);
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Mei Juegos', 'Maid', false, extensions.crypt('6101', extensions.gen_salt('bf'))),
  ('Nami Juegos', 'Maid', false, extensions.crypt('6102', extensions.gen_salt('bf'))),
  ('Luz Juegos', 'Maid', false, extensions.crypt('6103', extensions.gen_salt('bf'))),
  ('Sol Juegos', 'Maid', false, extensions.crypt('6104', extensions.gen_salt('bf'))),
  ('Rin Juegos', 'Maid', false, extensions.crypt('6105', extensions.gen_salt('bf'))),
  ('Zoe Juegos', 'Maid', false, extensions.crypt('6107', extensions.gen_salt('bf'))),
  ('Kai Juegos', 'Cajera', true, extensions.crypt('6106', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Mei Juegos') mei, (select id from public.employees where name = 'Nami Juegos') nami,
       (select id from public.employees where name = 'Luz Juegos') luz, (select id from public.employees where name = 'Sol Juegos') sol,
       (select id from public.employees where name = 'Rin Juegos') rin, (select id from public.employees where name = 'Zoe Juegos') zoe,
       (select id from public.employees where name = 'Kai Juegos') kai, public.mis_hoy() hoy \gset
-- Solo juegan las de esta prueba (el Top maid y las compañeras no dependen de las otras pruebas)
update public.employees set juega_misiones = false where id not in (:mei, :nami, :luz, :sol, :rin, :zoe, :kai);
insert into public.pos_sessions (opened_by) select :kai where not exists (select 1 from public.pos_sessions where status = 'abierta');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
insert into public.staff (email, role) values ('dueno@prueba.test', 'dueño') on conflict do nothing;
-- Los ajustes de siempre (los de cada prueba se ponen en su sección)
insert into public.pos_kv (key, value) values ('misiones', '{}'::jsonb) on conflict (key) do nothing;
update public.pos_kv set value = value - 'estrellas_niveles' - 'mejoras' - 'comodines' - 'mejoras_dias' where key = 'misiones';
create function pg_temp.a_las(p_dia date, p_hora numeric) returns timestamptz language sql immutable as $$
  select (p_dia + make_interval(secs => p_hora * 3600)) at time zone 'America/Caracas' $$;
-- Un pedido cobrado: los platos los anota p_emp (a p_precio cada uno), la mesa la abre p_abre (si no, ella) y la cobra p_cobra
create function pg_temp.pedido(p_emp bigint, p_cuando timestamptz, p_platos text[], p_precio numeric, p_cobra bigint default null,
  p_cliente bigint default null, p_abre bigint default null) returns bigint
language plpgsql as $$
declare oid bigint; d text;
begin
  insert into public.pos_orders (kind, label, status, opened_by, opened_at, closed_by, closed_at, customer_id)
  values ('mesa', 'Prueba', 'cobrada', coalesce(p_abre, p_emp), p_cuando - interval '25 minutes', coalesce(p_cobra, p_emp), p_cuando, p_cliente)
  returning id into oid;
  foreach d in array p_platos loop
    insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status, created_by, created_at, sent_at)
    select oid, x.id, x.name, 1, p_precio, 'enviado', p_emp, p_cuando - interval '24 minutes', p_cuando - interval '22 minutes'
    from public.dishes x where x.name = d;
  end loop;
  return oid;
end $$;
-- Una opinión del QR del recibo con «p_estrellas», de un pedido que atendió p_emp, respondida a esa hora
create function pg_temp.opinion(p_emp bigint, p_estrellas int, p_cuando timestamptz) returns bigint language plpgsql as $$
declare oid bigint := pg_temp.pedido(p_emp, p_cuando - interval '10 minutes', array['Taiyaki'], 5);
begin
  insert into public.opiniones (order_id, token, rating, answered_at, created_at) values (oid, 'aud-juegos-' || oid, p_estrellas, p_cuando, p_cuando - interval '10 minutes');
  return oid;
end $$;

-- ---------------------------------------------------------------- E3) Las estrellas no se fabrican con el QR del recibo
-- Mei «califica» con 5 estrellas 5 recibos suyos hoy y 3 ayer (el QR no mira quién responde): cuentan 2 por día
-- (hoy a mediodía: lo de la madrugada es del turno del día anterior, auditoría 3/12, P5)
select count(pg_temp.opinion(:mei, 5, pg_temp.a_las(:'hoy', 12.5 + g / 60.0))) from generate_series(1, 5) g \gset x_
select count(pg_temp.opinion(:mei, 5, pg_temp.a_las(:'hoy'::date - 1, 12 + g / 60.0))) from generate_series(1, 3) g \gset x_
select public.mis_estrellas(:mei, :'hoy') as est \gset
select prueba.ok((:'est'::jsonb ->> 'total')::int = 4
  and (:'est'::jsonb ->> 'mes')::int = 2 + case when date_trunc('month', :'hoy'::date - 1) = date_trunc('month', :'hoy'::date) then 2 else 0 end,
  'E3: 8 opiniones de 5 estrellas en dos días dan 4 estrellas y no 8 como antes (tope de 2 por maid al día): da ' || (:'est'::jsonb ->> 'total'));
-- Una de 1 estrella hoy sí resta (el tope es para las que suman) y el nivel que alcanzó no se pierde. (Parte 8: el nivel sale
-- de la experiencia, 1 por mesa y 5 por estrella: con 8 mesas y 4 estrellas llegó a 28, el nivel 1, desde 25; con la de 1
-- estrella queda con 9 mesas y 3 estrellas, 24, pero sigue en el nivel 1)
select pg_temp.opinion(:mei, 1, pg_temp.a_las(:'hoy', 12.9)) \gset x_
select public.mis_estrellas(:mei, :'hoy') as est1 \gset
select prueba.ok((:'est1'::jsonb ->> 'total')::int = 3 and (:'est1'::jsonb ->> 'xp')::int = 24 and (:'est1'::jsonb ->> 'nivel')::int = 1,
  'E3: una opinión de 1 estrella sigue restando 1 (3 estrellas, 24 de experiencia) y el nivel 1 que alcanzó no se pierde');
-- Con los niveles de 1 en 1, Mei es nivel 5, pero con solo 2 días trabajados: sin premio gratis ni premio extra al día
update public.pos_kv set value = value || '{"estrellas_niveles": [1, 2, 3, 4, 5]}' where key = 'misiones';
select public.tienda_limites(:mei, :'hoy') as lim \gset
-- (desde el 16/12 el tope del día es 10, escondido; el premio extra suma 1: 11)
select prueba.ok(not (:'lim'::jsonb ->> 'regalo')::boolean and (:'lim'::jsonb ->> 'canjes_dia')::int = 10,
  'E3: con el nivel 5 pero 2 días trabajados no hay premio gratis ni premio extra al día (piden además 30 días trabajados)');
-- Nami: nivel 5 (5 estrellas en 3 días) y 30 días trabajados (anotó algo cobrado cada uno de los últimos 30 días)
select count(pg_temp.pedido(:nami, pg_temp.a_las(:'hoy'::date - g, 13), array['Teuchi'], 10)) from generate_series(1, 30) g \gset x_
select count(pg_temp.opinion(:nami, 5, pg_temp.a_las(:'hoy'::date - 3 + (g / 2), 15 + g / 10.0))) from generate_series(0, 4) g \gset x_
-- Luz: nivel 5 también, pero con 3 días trabajados; un premio de la máquina (pedido en Ref 0) no cuenta como día trabajado
select count(pg_temp.opinion(:luz, 5, pg_temp.a_las(:'hoy'::date - 6 + (g / 2), 15 + g / 10.0))) from generate_series(0, 4) g \gset x_
insert into public.pos_orders (kind, label, status, opened_by, opened_at, closed_by, closed_at, premio)
values ('llevar', 'Premio: Luz', 'cobrada', :luz, pg_temp.a_las(:'hoy'::date - 8, 13), :luz, pg_temp.a_las(:'hoy'::date - 8, 13.1), true) returning id as premio_luz \gset
insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status, created_by, created_at)
select :premio_luz, id, name, 1, 0, 'enviado', :luz, pg_temp.a_las(:'hoy'::date - 8, 13) from public.dishes where name = 'Taiyaki';
select prueba.ok(public.mis_dias_trabajados(:nami, :'hoy') = 30 and public.mis_dias_trabajados(:luz, :'hoy') = 3 and public.mis_dias_trabajados(:mei, :'hoy') = 2,
  'E3: días trabajados = días en que anotó algo cobrado o cobró (Nami 30, Luz 3 sin contar el premio de la máquina, Mei 2)');
select public.tienda_limites(:nami, :'hoy') as limn \gset
select prueba.ok((:'limn'::jsonb ->> 'regalo')::boolean and (:'limn'::jsonb ->> 'canjes_dia')::int = 11
  and not (public.tienda_limites(:luz, :'hoy') ->> 'regalo')::boolean and (public.tienda_limites(:luz, :'hoy') ->> 'canjes_dia')::int = 10,
  'E3: con nivel 5 y 30 días trabajados, Nami tiene su premio gratis y un premio más al día; Luz (3 días) todavía no');
insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos, visto) values (:nami, :'hoy', 1, 'Prueba', 2, true), (:luz, :'hoy', 1, 'Prueba', 1, true);
select public.mis_ranking(:'hoy', :nami) as rk \gset
select prueba.ok((select (r ->> 'corona')::boolean from jsonb_array_elements(:'rk'::jsonb) r where r ->> 'nombre' = 'Nami')
  and not (select (r ->> 'corona')::boolean from jsonb_array_elements(:'rk'::jsonb) r where r ->> 'nombre' = 'Luz'),
  'E3: en el Top maid lleva corona la de nivel 5 con 30 días trabajados (Nami); la de 3 días todavía no (Luz)');
set role authenticated;
select public.mis_estado(:luz, '6103') -> 'estrellas' as el \gset
reset role;
select prueba.ok((:'el'::jsonb ->> 'nivel')::int = 5 and (:'el'::jsonb ->> 'dias')::int = 3 and (:'el'::jsonb ->> 'dias_mejoras')::int = 30,
  'E3: la tablet sabe cuántos días lleva trabajados y cuántos piden los regalos (para avisarle en su carnet)');
update public.pos_kv set value = value - 'estrellas_niveles' where key = 'misiones';

-- ---------------------------------------------------------------- E11) Niveles de estrellas más cerca y el sorteo de cartas
select prueba.ok(public.mis_ajustes() -> 'estrellas_niveles' = '[25, 150, 450, 1000, 2000]'::jsonb
  and (public.mis_estrellas(:mei, :'hoy') ->> 'nivel')::int = 1 and public.mis_estrellas(:mei, :'hoy') ->> 'nombre' = 'Debut'
  and (public.mis_estrellas(:mei, :'hoy') ->> 'siguiente')::int = 150 and (public.mis_estrellas(:mei, :'hoy') ->> 'falta')::int = 126,
  'E11 (Parte 8: por experiencia): niveles a los 25, 150, 450, 1000 y 2000; Mei sigue en Debut (ya lo alcanzó) y le faltan 126 para Idol del local');
-- El sorteo de cada día (3 objetos), el de cada maid (Edgar, 14/12; del 9/12 al 14/12, el mismo para todas): 2 de nivel 0, que compra cualquiera, y 1 de nivel 1
-- o más (con candado para quien no llega): así no sale casi todo con candado
select count(*) filter (where (k ->> 'nivel')::int = 0) as de0, count(*) filter (where (k ->> 'nivel')::int >= 1) as alto,
       count(*) filter (where (k ->> 'nivel')::int >= 1 and k ->> 'bloqueo' is not distinct from 'nivel') as candado
from generate_series(0, 59) d cross join lateral jsonb_array_elements(public.com_estado(:zoe, :'hoy'::date + d, 0) -> 'catalogo') k \gset
select prueba.ok(:de0 = 120 and :alto = 60 and :candado = 60
  and (select bool_and((select array_agg(k ->> 'id' order by k ->> 'id') from jsonb_array_elements(public.com_estado(:zoe, :'hoy'::date + d, 0) -> 'catalogo') k)
                     = (select array_agg(k ->> 'id' order by k ->> 'id') from jsonb_array_elements(public.com_estado(:zoe, :'hoy'::date + d, 4) -> 'catalogo') k))
       from generate_series(0, 9) d),
  'E11: cada día 2 objetos de nivel 0 y 1 de nivel 1 o más, los mismos con nivel 0 que con nivel 4; con nivel 0 solo ese uno sale con candado');
select prueba.ok((select bool_and(jsonb_array_length(public.com_estado(:zoe, :'hoy'::date + d, n) -> 'catalogo') = 3)
                  from generate_series(0, 9) d, unnest(array[0, 2, 5]) n),
  'E11: siguen siendo 3 cartas por día');

-- ---------------------------------------------------------------- E4) Clientes nuevos: cuentan para quien abrió la mesa
select prueba.ok((select para from public.mis_catalogo where numero = 61) = 'meseras' and (select para from public.mis_catalogo where numero = 98) = 'cajeras'
  and (select params from public.mis_catalogo where numero = 61) = '{"n": 10, "n_dia": {"1": 20, "6": 20, "7": 20}}'::jsonb,
  'E4: la #61 (clientes nuevos) es solo de las meseras, con las cantidades del 30/11; la caja sigue con la #98');
-- Un día cualquiera más adelante: 3 clientes nuevos. A en una mesa que abrió Sol (Rin también anotó un plato) y cobró Kai;
-- B en una que abrió Rin (Sol anotó un plato) y cobró Kai; C en una mesa que Sol abrió y cobró
select (:'hoy'::date + 40) as f4 \gset
insert into public.customers (name, phone, created_at) values ('Cliente Aud A', '04140006001', pg_temp.a_las(:'f4', 11)) returning id as ca \gset
insert into public.customers (name, phone, created_at) values ('Cliente Aud B', '04140006002', pg_temp.a_las(:'f4', 11)) returning id as cb \gset
insert into public.customers (name, phone, created_at) values ('Cliente Aud C', '04140006003', pg_temp.a_las(:'f4', 11)) returning id as cc \gset
select pg_temp.pedido(:sol, pg_temp.a_las(:'f4', 12), array['Teuchi'], 10, :kai, :ca) as oa \gset
select pg_temp.pedido(:rin, pg_temp.a_las(:'f4', 12.5), array['Teuchi'], 10, :kai, :cb) as ob \gset
select pg_temp.pedido(:sol, pg_temp.a_las(:'f4', 13), array['Teuchi'], 10, null, :cc) as oc \gset
insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status, created_by, created_at, sent_at)
select o.id, x.id, x.name, 1, 4, 'enviado', o.quien, pg_temp.a_las(:'f4', 11.9), pg_temp.a_las(:'f4', 11.95)
from (values (:oa::bigint, :rin::bigint), (:ob, :sol)) o(id, quien) cross join public.dishes x where x.name = 'Té Verde';
select prueba.ok((public.mis_medir(:sol, :'f4', 'clientes_nuevos', '{"n": 10}') ->> 'actual')::int = 2
  and (public.mis_medir(:rin, :'f4', 'clientes_nuevos', '{"n": 10}') ->> 'actual')::int = 1,
  'E4: cada cliente nuevo cuenta solo para la mesera que abrió la mesa (Sol 2, Rin 1), no para cada una que anotó (antes Sol 3 y Rin 2): Sol '
  || (public.mis_medir(:sol, :'f4', 'clientes_nuevos', '{"n": 10}') ->> 'actual'));
select prueba.ok((public.mis_medir(:kai, :'f4', 'clientes_nuevos', '{"n": 5}') ->> 'actual')::int = 2,
  'E4: para la cajera (#98, datos al cobrar) cuentan los de las cuentas que ella cobró (2)');
-- Gestión › Clientes: los clientes nuevos con el mismo teléfono creados el mismo día, solo para revisar (no se unen)
insert into public.customers (name, phone, doc_id, created_at) values
  ('Rep Aud Uno', '0414-555.61.07', 'V30611001', pg_temp.a_las(:'hoy', 0.05)),
  ('Rep Aud Dos', '04145556107', 'V30611002', pg_temp.a_las(:'hoy', 0.06)),
  ('Rep Aud Tres', '+58 414 5556107', null, pg_temp.a_las(:'hoy'::date - 3, 12)),
  ('Otro Aud', '04145556199', 'V30611003', pg_temp.a_las(:'hoy', 0.07));
select pg_temp.pedido(:sol, pg_temp.a_las(:'hoy', 12.3), array['Teuchi'], 10, :kai, (select id from public.customers where name = 'Rep Aud Dos')) \gset x_
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false) \gset x_
set role authenticated;
select public.gestion_clientes_mismo_telefono() as mt \gset
select public.gestion_clientes_repetidos() as rep \gset
reset role;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
select prueba.ok((select count(*) from jsonb_array_elements(:'mt'::jsonb) g where g::text like '%Rep Aud%') = 1
  and (select string_agg(c ->> 'name', ',' order by c ->> 'name') from jsonb_array_elements(:'mt'::jsonb) g, jsonb_array_elements(g -> 'clientes') c
       where g::text like '%Rep Aud%') = 'Rep Aud Dos,Rep Aud Uno'
  and (select (g ->> 'dia')::date = :'hoy'::date from jsonb_array_elements(:'mt'::jsonb) g where g::text like '%Rep Aud%')
  and (select c ->> 'atendio' from jsonb_array_elements(:'mt'::jsonb) g, jsonb_array_elements(g -> 'clientes') c where c ->> 'name' = 'Rep Aud Dos') = 'Sol'
  and :'mt'::text not like '%Otro Aud%' and :'rep'::text not like '%Rep Aud%',
  'E4: Gestión lista aparte a los 2 clientes nuevos con el mismo teléfono creados hoy (con quién abrió la mesa), sin el de otro día; repetidos siguen siendo solo por cédula');
set role authenticated;
select prueba.falla('select public.gestion_clientes_mismo_telefono()', 'Sin permiso', 'E4: la tablet no ve esa lista');
reset role;

-- ---------------------------------------------------------------- E5) «Vende más que ayer» sin ventas en la semana anterior
-- Más adelante: Sol vendió Ref 40 hace 10 días y Ref 60 hace 20 (nada en los 7 días anteriores); Rin vendió Ref 30 ayer;
-- Luz no vendió nada en los últimos 28 días. Las tres venden Ref 8 ese día.
select (:'hoy'::date + 200) as f5 \gset
select pg_temp.pedido(:sol, pg_temp.a_las(:'f5'::date - 10, 13), array['Teuchi'], 40), pg_temp.pedido(:sol, pg_temp.a_las(:'f5'::date - 20, 13), array['Teuchi'], 60),
       pg_temp.pedido(:rin, pg_temp.a_las(:'f5'::date - 1, 13), array['Teuchi'], 30), pg_temp.pedido(:luz, pg_temp.a_las(:'f5'::date - 40, 13), array['Teuchi'], 50) \gset x_
select count(pg_temp.pedido(e, pg_temp.a_las(:'f5', 13), array['Teuchi'], 8)) from unnest(array[:sol, :rin, :luz]::bigint[]) e \gset x_
select prueba.ok(public.mis_medir(:sol, :'f5', 'vs_ayer', '{}') = '{"actual": 8, "meta": 50.01}'::jsonb
  and public.mis_medir(:sol, :'f5', 'vs_semana', '{}') = '{"actual": 8, "meta": 50.01}'::jsonb,
  'E5: sin ventas en los 7 días anteriores, «Vende más que ayer» y «Vende más que tu promedio» comparan con su promedio de los últimos 28 días (Ref 50; antes la meta era Ref 0,01): meta '
  || (public.mis_medir(:sol, :'f5', 'vs_ayer', '{}') ->> 'meta'));
select prueba.ok(public.mis_medir(:rin, :'f5', 'vs_ayer', '{}') = '{"actual": 8, "meta": 30.01}'::jsonb,
  'E5: con ventas en la semana, sigue comparando con el último día en que vendió (Ref 30)');
select prueba.ok(public.mis_medir(:luz, :'f5', 'vs_ayer', '{}') = '{"actual": 8, "meta": null}'::jsonb
  and public.mis_medir(:luz, :'f5', 'vs_semana', '{}') = '{"actual": 8, "meta": null}'::jsonb,
  'E5: sin ventas en los últimos 28 días no hay con qué comparar: ese día no se pueden cumplir (sin meta)');
-- Las misiones del día son del grupo: hoy le tocan a Zoe, que nunca vendió y hoy vende Ref 8
delete from public.mis_dia where fecha = :'hoy' and grupo = 'meseras';
insert into public.mis_dia (fecha, grupo, nivel, texto, tipo, params, puntos) values
  (:'hoy', 'meseras', 1, 'Vende $5000 en el turno', 'ventas', '{"monto": 5000}', 1),
  (:'hoy', 'meseras', 2, 'Vende más que tu promedio de la semana pasada', 'vs_semana', '{}', 2),
  (:'hoy', 'meseras', 3, 'Vende más que ayer', 'vs_ayer', '{}', 3);
select pg_temp.pedido(:zoe, pg_temp.a_las(:'hoy', 12.2), array['Teuchi'], 8) \gset x_
set role authenticated;
select public.mis_estado(:zoe, '6107') as ez \gset
reset role;
select prueba.ok(not exists (select 1 from public.mis_logros where employee_id = :zoe and fecha = :'hoy')
  and (select bool_and(m ->> 'meta' is null and (m ->> 'actual')::numeric = 8 and not (m ->> 'hecha')::boolean)
       from jsonb_array_elements(:'ez'::jsonb -> 'misiones') m where m ->> 'tipo' in ('vs_ayer', 'vs_semana')),
  'E5: Zoe (sin ventas antes) no gana las 2 misiones por vender Ref 8 y su tablet las ve sin meta (antes ganaba 5 puntos)');

-- ---------------------------------------------------------------- E6) El Top maid cuenta solo las misiones del día
-- (E6 y E7 prueban la regla de los tokens de misiones, la de hasta diciembre de 2026, aunque los meses de la prueba ya sean
-- de 2027: la de 5 partes, que va desde enero, tiene su propia prueba en 99-top-mezcla.sql)
update public.pos_kv set value = value || '{"top_mezcla_desde": "2999-01-01"}' where key = 'misiones';
-- Un mes más adelante: Rin cumplió sus 3 misiones del día (1 + 2 + 3) y la extra (1), y 3 de cartas (Libreta 1, Cuaderno 3,
-- Galleta 5: lugares 11, 13 y 15); Zoe, 8 puntos de misiones del día
select date_trunc('month', :'hoy'::date + 70)::date as m6 \gset
insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos, visto) values
  (:rin, :'m6', 1, 'x', 1, true), (:rin, :'m6', 2, 'x', 2, true), (:rin, :'m6', 3, 'x', 3, true), (:rin, :'m6', 0, 'x', 1, true),
  (:rin, :'m6', 11, 'x', 1, true), (:rin, :'m6', 13, 'x', 3, true), (:rin, :'m6', 15, 'x', 5, true),
  (:zoe, :'m6', 1, 'x', 2, true), (:zoe, :'m6'::date + 1, 3, 'x', 3, true), (:zoe, :'m6'::date + 2, 3, 'x', 3, true);
select prueba.ok((select string_agg(nombre || ':' || puntos || ':' || puesto, ',' order by puesto) from public.mis_ranking_filas(:'m6')) = 'Zoe:8:1,Rin:7:2',
  'E6: el Top maid cuenta solo las misiones del día y la extra (Rin 7), no las que se compran con cartas (antes Rin 16 y primera): '
  || (select string_agg(nombre || ':' || puntos, ',' order by puesto) from public.mis_ranking_filas(:'m6')));

-- ---------------------------------------------------------------- E7) Empates en el Top maid
-- Otro mes: Mei 10, Nami 6, Luz 6, Sol 3 y Rin 1. Con empate en el 2.º puesto, la siguiente queda 3.ª y cobra su premio
select date_trunc('month', :'hoy'::date + 130)::date as m7, (date_trunc('month', :'hoy'::date + 130) + interval '1 month')::date as d7 \gset
insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos, visto) values
  (:mei, :'m7', 1, 'x', 10, true), (:nami, :'m7', 1, 'x', 6, true), (:luz, :'m7', 1, 'x', 6, true), (:sol, :'m7', 1, 'x', 3, true), (:rin, :'m7', 1, 'x', 1, true);
select prueba.ok((select string_agg(nombre || ':' || puesto, ',' order by puesto, nombre) from public.mis_ranking_filas(:'m7')) = 'Mei:1,Luz:2,Nami:2,Sol:3,Rin:4',
  'E7: con empate las dos comparten el 2.º puesto y la siguiente queda 3.ª (antes 4.ª): '
  || (select string_agg(nombre || ':' || puesto, ',' order by puesto, nombre) from public.mis_ranking_filas(:'m7')));
-- El reparto al empezar el mes siguiente (sin cajas abiertas de ese mes)
delete from public.pos_kv where key = 'top_maid';
delete from public.mis_pendientes;
set local session_replication_role = replica;
update public.pos_sessions set status = 'cerrada', closed_by = :kai, closed_at = now() where status = 'abierta';
set local session_replication_role = origin;
select public.mis_top_revisar(:'d7');
select prueba.ok((select string_agg(nombre || ':' || puesto || ':' || puntos, ',' order by puesto, nombre) from public.mis_top_premios where mes = :'m7')
                 = 'Mei:1:20,Luz:2:6,Nami:2:6,Sol:3:3'
  and (select sum(delta) from public.mis_puntos where motivo = 'top_maid' and employee_id = :sol) = 3,
  'E7: el reparto da +20 a la 1.ª (Edgar, 14/12), +6 a cada una de las empatadas en el 2.º y +3 a la siguiente (antes la 3.ª no cobraba)');
insert into public.pos_sessions (opened_by) values (:kai);   -- la caja de hoy, para lo que sigue
update public.pos_kv set value = value - 'top_mezcla_desde' where key = 'misiones';

-- ---------------------------------------------------------------- E9) Las misiones de cobrar de la cajera
select prueba.ok((select string_agg(numero || ':' || texto || ':' || (params ->> 'n'), ' | ' order by numero) from public.mis_catalogo where numero in (108, 110, 112))
                 = '108:Cobra 25 cuentas en el turno:25 | 110:Cobra 35 cuentas en el turno:35 | 112:Cobra 45 cuentas en el turno:45'
  and (select activa and para = 'cajeras' from public.mis_catalogo where numero = 108) and (select activa from public.mis_catalogo where numero = 110)
  and (select activa from public.mis_catalogo where numero = 112) and not (select activa from public.mis_catalogo where numero = 99),
  'E9: la cajera cobra 25, 35 y 45 cuentas en sus misiones (antes 12, 20 y 30) y la de delivery propio (#99) quedó apagada');

-- ---------------------------------------------------------------- E10) El multiplicador de una misión nunca pasa de ×3
-- Zoe con la Taza (×2 hoy), la Diadema (×2) y la Campana (×3 a la próxima)
insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta) values
  (:zoe, 2, 'x2_hoy', 3, :'hoy', :'hoy'), (:zoe, 1, 'x2_todo', 20, :'hoy', :'hoy'::date + 6), (:zoe, 3, 'x3_proxima', 4, :'hoy', :'hoy'::date + 6);
select prueba.ok((public.com_efecto(:zoe, :'hoy', 1) ->> 'mult')::int = 3 and (public.com_efecto(:zoe, :'hoy', 1, true) ->> 'mult')::int = 3,
  'E10: con la Taza y la Diadema la misión vale ×3 (antes ×4), y con la Campana también ×3 (antes ×12): ×'
  || (public.com_efecto(:zoe, :'hoy', 1, true) ->> 'mult'));
insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos) values (:zoe, :'hoy', 12, 'Una misión media de 2 puntos', 2) returning id as lz \gset
select public.com_premiar(:zoe, :'hoy', 2, 2, :lz) as extra_z \gset
select prueba.ok(:extra_z = 4 and (select extra from public.mis_logros where id = :lz) = 4
  and (select usado from public.com_compras where employee_id = :zoe and efecto = 'x3_proxima'),
  'E10: al cumplir una misión de 2 puntos con las tres cartas suma 4 más (×3 = 6 en total) y la Campana se gasta');
delete from public.com_compras where employee_id = :zoe;
insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta) values (:zoe, 2, 'x2_hoy', 3, :'hoy', :'hoy');
select prueba.ok((public.com_efecto(:zoe, :'hoy', 1) ->> 'mult')::int = 2 and (public.com_efecto(:zoe, :'hoy', 1, true) ->> 'mult')::int = 2,
  'E10: una sola carta sigue valiendo lo suyo (la Taza, ×2)');
delete from public.com_compras where employee_id = :zoe;

-- ---------------------------------------------------------------- E14) Los 7 premios que rotan salen en el sorteo de los lunes
select count(distinct v.item_id) as rotan_salen, (select count(*) from public.tienda_items where activo and ventana = 'rota') as rotan
from generate_series(0, 39) w cross join lateral public.tienda_vitrina('2027-01-04'::date + 7 * w) v where v.ventana = 'rota' \gset
select prueba.ok(:rotan = 7 and :rotan_salen = 7,
  'E14: en 40 semanas salen en la máquina los 7 premios que rotan (antes solo los 5 más baratos por punto): salen ' || :rotan_salen);
select prueba.ok((select bool_and(public.tienda_vitrina_extra('2027-01-04'::date + 7 * w) is not null
                                  and (select count(*) from public.tienda_vitrina('2027-01-04'::date + 7 * w) v where v.ventana = 'rota') = 3)
                  from generate_series(0, 39) w),
  'E14: cada semana siguen siendo 3 en la máquina y la ventana extra');
-- E14 empieza el lunes 7/12/2026 (Edgar, 2/12): la semana del 30/11 conserva la vitrina de la regla de antes (las 5 más
-- baratas por punto) y desde el 7/12 entran al sorteo los 7
with r as (select t.id, public.tienda_costo(t.id) / greatest(public.tienda_puntos(t.id), 1) as cpp from public.tienda_items t where t.activo and t.ventana = 'rota'),
     b as (select r.id, row_number() over (order by r.cpp, r.id) as barata from r),
     viejo as (select b.id, row_number() over (order by b.barata > 3 + 2, md5('2026-11-30#' || b.id::text)) as n from b),
     nuevo as (select b.id, row_number() over (order by b.barata > 3 + 4, md5('2026-12-07#' || b.id::text)) as n from b)
select (select array_agg(item_id order by item_id) from public.tienda_rota_orden('2026-12-02') where n <= 3)
         = (select array_agg(id order by id) from viejo where n <= 3) as semana_vieja,
       (select array_agg(item_id order by item_id) from public.tienda_rota_orden('2026-12-09') where n <= 3)
         = (select array_agg(id order by id) from nuevo where n <= 3) as semana_nueva \gset
select prueba.ok(:'semana_vieja'::boolean and :'semana_nueva'::boolean,
  'E14 empieza el lunes 7/12: la semana del 30/11 conserva su vitrina (no cambia a mitad de semana) y la del 7/12 ya sortea entre los 7');

-- ---------------------------------------------------------------- E13) La Foto de equipo y la #86 piden pasar la meta por 10 %
select prueba.ok((select texto = 'Equipo: el local pasa la meta del día por 10 %' and params = '{"pct": 110}'::jsonb and activa from public.mis_catalogo where numero = 86)
  and (select texto from public.com_catalogo where id = 21) = 'Si hoy el local pasa la meta del día por 10 %, cada maid que trabajó hoy gana +1 token (la compra una, ganan todas las que trabajaron)',
  'E13: la #86 pide pasar la meta del día por 10 % y la Foto de equipo lo dice');
-- (la máquina con todas las cartas: el sorteo de cada maid se prueba en E11)
update public.pos_kv set value = value || '{"comodines": {"vitrina": 0, "duelo_hasta": 24}}'::jsonb where key = 'misiones';
-- Una meta de prueba de Ref 300: el local va en Ref 320 (pasó la meta, pero no por 10 %)
create or replace function public.meta_dia(p_dia date default null) returns jsonb language sql stable as $$ select '{"meta": 300, "vendido": 320}'::jsonb $$;
select prueba.ok(public.mis_medir(:sol, :'hoy', 'equipo_meta', '{"pct": 110}') = '{"actual": 320, "meta": 330.00}'::jsonb
  and public.com_bloqueo(:rin, :'hoy', 21, 0) is null,
  'E13: con Ref 320 de Ref 300 la #86 todavía no se cumple (pide Ref 330) y la Foto de equipo todavía se vende');
insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta) values (:rin, 21, 'bandera', 1, :'hoy', :'hoy') returning id as foto \gset
select public.com_bandera(:sol, :'hoy');
select prueba.ok(not exists (select 1 from public.mis_puntos where motivo = 'bandera' and ref_id = :foto),
  'E13: con la meta pasada por menos del 10 % la Foto de equipo no paga (antes +1 a cada una)');
create or replace function public.meta_dia(p_dia date default null) returns jsonb language sql stable as $$ select '{"meta": 300, "vendido": 331}'::jsonb $$;
select public.com_bandera(:sol, :'hoy');
select prueba.ok(exists (select 1 from public.mis_puntos where motivo = 'bandera' and ref_id = :foto and employee_id = :sol)
  and exists (select 1 from public.com_avisos where employee_id = :sol and texto = '¡El local pasó la meta por 10 %! La Foto de equipo de Rin te dio +1 token'),
  'E13: al pasar la meta por 10 % (Ref 331 de 300) paga +1 a quien trabajó y se lo avisa');
select prueba.ok(public.com_bloqueo(:nami, :'hoy', 21, 0) = 'bandera', 'E13: (ese día ya no se vende otra Foto de equipo)');
delete from public.com_compras where id = :foto;
select prueba.ok(public.com_bloqueo(:nami, :'hoy', 21, 0) = 'meta',
  'E13: con la meta ya pasada por 10 % la Foto de equipo no se vende (ya no se puede perder)');

-- ---------------------------------------------------------------- supabase/datos-aud-juegos.sql: una sola vez en producción
-- Una base con lo de antes (como estaba en producción lo que cambia cada arreglo)
update public.pos_kv set value = value || '{"estrellas_niveles": [5, 15, 30, 60, 100]}' where key = 'misiones';
update public.mis_catalogo set para = 'todas' where numero = 61;
update public.mis_catalogo k set texto = x.texto, params = x.params::jsonb, activa = true
from (values (108, 'Cobra 12 cuentas en el turno', '{"n": 12}'), (110, 'Cobra 20 cuentas en el turno', '{"n": 20}'),
             (112, 'Cobra 30 cuentas en el turno', '{"n": 30}'), (99, 'Despacha 5 pedidos de delivery propio', '{"n": 5}')) x(numero, texto, params)
where k.numero = x.numero;
update public.mis_catalogo set texto = 'Equipo: el local llega a la meta del día', params = '{"pct": 100}' where numero = 86;
delete from public.pos_kv where key = 'aud_juegos';
\ir ../datos-aud-juegos.sql
select prueba.ok(public.mis_ajustes() -> 'estrellas_niveles' = '[3, 8, 15, 30, 50]'::jsonb and exists (select 1 from public.pos_kv where key = 'aud_juegos'),
  'supabase/datos-aud-juegos.sql pone los niveles de estrellas a las 3, 8, 15, 30 y 50 (E11) y deja su marca');
select prueba.ok((select para from public.mis_catalogo where numero = 61) = 'meseras',
  'supabase/datos-aud-juegos.sql deja la #61 solo para las meseras (E4)');
select prueba.ok((select string_agg(numero || ':' || texto || ':' || (params ->> 'n'), ' | ' order by numero) from public.mis_catalogo where numero in (108, 110, 112))
                 = '108:Cobra 25 cuentas en el turno:25 | 110:Cobra 35 cuentas en el turno:35 | 112:Cobra 45 cuentas en el turno:45'
  and not (select activa from public.mis_catalogo where numero = 99),
  'supabase/datos-aud-juegos.sql pone las de cobrar de la cajera en 25, 35 y 45 cuentas y apaga la #99 (E9)');
select prueba.ok((select texto = 'Equipo: el local pasa la meta del día por 10 %' and params = '{"pct": 110}'::jsonb from public.mis_catalogo where numero = 86),
  'supabase/datos-aud-juegos.sql pone la #86 al 110 % de la meta (E13)');
update public.pos_kv set value = value || '{"estrellas_niveles": [4, 9, 16, 31, 51]}' where key = 'misiones';
\ir ../datos-aud-juegos.sql
select prueba.ok(public.mis_ajustes() -> 'estrellas_niveles' = '[4, 9, 16, 31, 51]'::jsonb,
  'corre una sola vez: si después se cambia algo, volver a correrlo no lo deshace');
update public.pos_kv set value = value - 'estrellas_niveles' where key = 'misiones';

-- ---------------------------------------------------------------- Permisos: las funciones nuevas no se llaman desde afuera
set role authenticated;
select prueba.falla(format('select public.mis_dias_trabajados(%s, current_date)', :mei), 'permission denied', 'la tablet no llama a mis_dias_trabajados');
select prueba.falla(format('select public.mis_mejora_ok(%s, current_date, %L)', :mei, 'gratis'), 'permission denied', 'ni a mis_mejora_ok');
select prueba.falla(format('select public.com_sorteo(%s, current_date, 0)', :mei), 'permission denied', 'ni al sorteo de cartas');
reset role;
set role anon;
select prueba.falla('select public.gestion_clientes_mismo_telefono()', 'permission denied', 'el público no ve la lista de clientes con el mismo teléfono');
reset role;
rollback;
\echo 'TODAS LAS PRUEBAS DE LA ECONOMÍA DE LOS JUEGOS (AUDITORÍA 30/11) PASARON'
