-- Top maid por puntaje (Edgar, 14/12 y 15/12 por WhatsApp, «es desde ya»): desde diciembre de 2026 el puesto sale de un
-- puntaje de 0 a 100 con ticket promedio 60 % (con 30 mesas o más), misiones 15 %, logros 5 % y estrellas 20 % (tokens y
-- nivel, 0); en cada parte la mejor del mes se lleva la parte completa y las demás, en proporción. Hasta noviembre, por los
-- tokens de las misiones.
--   r  la regla: desde cuándo, los pesos y el mínimo de mesas (y lo que no es un número vuelve al de fábrica)
--   t  el ticket: solo mesas de comer aquí, cobradas, sin Yummy, premios ni cuentas de empleado, con el servicio
--   k  los tokens del mes: sin juegos, empates, fichas, devoluciones ni recargas
--   p  las partes, el puntaje y el puesto; con la mezcla entra también la que tiene mesas aunque no sume misiones
--   v  sin la mezcla (el mes antes del cambio) el puesto sigue por los tokens de misiones
--   z  el premio del mes se reparte por el puntaje; la tablet recibe todo; nadie de afuera llama a las funciones
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
grant usage on schema prueba to anon, authenticated;
grant execute on all functions in schema prueba to anon, authenticated;
-- (las secuencias no vuelven atrás con el rollback: se guardan aquí y se dejan como estaban, para que las pruebas que
--  siguen den con los mismos números de siempre; el sorteo de la tienda, por ejemplo, sale del número de cada maid)
create temp table sec_antes as select format('%I.%I', schemaname, sequencename) as s, last_value, start_value
  from pg_sequences where schemaname not in ('pg_catalog', 'information_schema');
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Ana T5', 'Maid', false, extensions.crypt('9601', extensions.gen_salt('bf'))),
  ('Bea T5', 'Maid', false, extensions.crypt('9602', extensions.gen_salt('bf'))),
  ('Cata T5', 'Maid', false, extensions.crypt('9603', extensions.gen_salt('bf'))),
  ('Dani T5', 'Caja', true, extensions.crypt('9604', extensions.gen_salt('bf'))),
  ('Eli T5', 'Maid', false, extensions.crypt('9605', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Ana T5') ana, (select id from public.employees where name = 'Bea T5') bea,
       (select id from public.employees where name = 'Cata T5') cata, (select id from public.employees where name = 'Dani T5') dani,
       (select id from public.employees where name = 'Eli T5') eli,
       -- un mes de prueba lejos de hoy (y de los datos de las otras pruebas), y el siguiente
       date_trunc('month', public.mis_hoy() + 400)::date mes, (date_trunc('month', public.mis_hoy() + 400) + interval '1 month')::date sig \gset
update public.employees set juega_misiones = true where id = :dani;
-- Solo las de esta prueba juegan (las de las otras pruebas no entran al Top maid del mes de prueba)
update public.employees set active = false where name not like '% T5' and active;
insert into public.pos_kv (key, value) values ('misiones', '{}'::jsonb) on conflict (key) do nothing;
-- Niveles por experiencia muy altos: el nivel de cada una es el guardado (Ana 2, Bea 1, Cata ninguno)
update public.pos_kv set value = (value - 'top_mezcla_desde' - 'top_pesos' - 'top_min_mesas')
                                 || '{"estrellas_niveles": [1000, 2000, 3000, 4000, 5000]}'::jsonb where key = 'misiones';
insert into public.mis_estrellas_max (employee_id, nivel) values (:ana, 2), (:bea, 1);
create function pg_temp.a_las(p_dia date, p_hora numeric) returns timestamptz language sql immutable as $$
  select (p_dia + make_interval(secs => p_hora * 3600)) at time zone 'America/Caracas' $$;
-- Mesas ya cobradas de p_emp ese día, cada una con un plato de Ref p_precio y 10 % de servicio (como el recibo)
create function pg_temp.mesas(p_emp bigint, p_n int, p_precio numeric, p_dia date, p_kind text default 'mesa', p_channel text default 'propio',
                              p_premio boolean default false) returns bigint language plpgsql as $$
declare o bigint; k int;
begin
  for k in 1 .. p_n loop
    insert into public.pos_orders (kind, label, status, opened_by, opened_at, closed_by, closed_at, service_pct, channel, premio)
    values (p_kind, 'Prueba T5', 'cobrada', p_emp, pg_temp.a_las(p_dia, 13) - interval '30 minutes', p_emp, pg_temp.a_las(p_dia, 13),
            10, p_channel, p_premio) returning id into o;
    insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status, created_by, created_at, sent_at)
    select o, x.id, x.name, 1, p_precio, 'enviado', p_emp, pg_temp.a_las(p_dia, 12.6), pg_temp.a_las(p_dia, 12.7)
    from public.dishes x where x.name = 'Teuchi';
  end loop;
  return o;
end $$;

-- ---------------------------------------------------------------- r) La regla
select prueba.ok(not (public.mis_top_regla('2026-11-30') ->> 'mezcla')::boolean and (public.mis_top_regla('2026-12-01') ->> 'mezcla')::boolean
                 and (public.mis_top_regla('2027-03-20') ->> 'mezcla')::boolean and public.mis_top_regla('2027-01-01') ->> 'desde' = '2026-12-01',
  'r: noviembre de 2026 fue por misiones y desde diciembre de 2026 va por el puntaje');
select prueba.ok(public.mis_top_regla('2027-01-01') -> 'pesos' = '{"misiones": 15, "ticket": 60, "nivel": 0, "tokens": 0, "logros": 5, "estrellas": 20}'::jsonb
                 and (public.mis_top_regla('2027-01-01') ->> 'min_mesas')::int = 30,
  'r: ticket 60, misiones 15, logros 5 y estrellas 20 (suman 100; tokens y nivel, 0); el ticket cuenta desde 30 mesas');
update public.pos_kv set value = value || '{"top_pesos": {"ticket": "mucho", "nivel": 20}, "top_min_mesas": "x", "top_mezcla_desde": "pronto"}'::jsonb where key = 'misiones';
select prueba.ok((public.mis_top_regla('2027-01-01') -> 'pesos' ->> 'ticket')::numeric = 60 and (public.mis_top_regla('2027-01-01') -> 'pesos' ->> 'nivel')::numeric = 20
                 and (public.mis_top_regla('2027-01-01') ->> 'min_mesas')::int = 30 and public.mis_top_regla('2027-01-01') ->> 'desde' = '2026-12-01',
  'r: los pesos y el mínimo se cambian en los ajustes; lo que no es un número vuelve al de fábrica');
update public.pos_kv set value = value - 'top_pesos' - 'top_min_mesas' - 'top_mezcla_desde' where key = 'misiones';

-- ---------------------------------------------------------------- Los datos del mes de prueba
-- Misiones del día: Ana 20 (y 50 de una carta, que no cuenta), Bea 10, Cata nada. Dani (caja) 30: no entra.
insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos, visto) values
  (:ana, :'mes', 1, 'x', 12, true), (:ana, :'mes'::date + 1, 2, 'x', 8, true), (:ana, :'mes'::date + 2, 13, 'x', 50, true),
  (:bea, :'mes', 1, 'x', 10, true), (:dani, :'mes', 1, 'x', 30, true);
-- Mesas: Ana 30 de Ref 20 (22 con servicio); Bea 40 de Ref 30 (33); Cata 10 de Ref 50 (menos de 30: su ticket no cuenta).
-- Bea además tiene mesas que no cuentan: una de Yummy, un premio, una para llevar, una pagada con cuenta de empleado,
-- una anulada y una del mes anterior, todas de Ref 100.
select pg_temp.mesas(:ana, 30, 20, :'mes'::date + 3) a1, pg_temp.mesas(:bea, 40, 30, :'mes'::date + 4) b1,
       pg_temp.mesas(:cata, 10, 50, :'mes'::date + 5) c1,
       pg_temp.mesas(:bea, 1, 100, :'mes'::date + 6, 'mesa', 'yummy') bx1, pg_temp.mesas(:bea, 1, 100, :'mes'::date + 6, 'mesa', 'propio', true) bx2,
       pg_temp.mesas(:bea, 1, 100, :'mes'::date + 6, 'llevar') bx3, pg_temp.mesas(:bea, 1, 100, :'mes'::date + 6) bx4,
       pg_temp.mesas(:bea, 1, 100, :'mes'::date + 6) bx5, pg_temp.mesas(:bea, 1, 100, :'mes'::date - 3) bx6 \gset
insert into public.pos_payments (order_id, method, currency, amount, amount_ref, tab_employee_id) values (:bx4, 'cuenta', 'REF', 110, 110, :bea);
update public.pos_orders set status = 'anulada' where id = :bx5;
-- Tokens del mes: Ana gana 25 (misión 20 y logro 5; el juego y la recarga no cuentan), Bea 50 (misión 10 y venta a la
-- máquina 40; lo del mes anterior no cuenta), Cata gasta en la tienda (no suma)
insert into public.mis_puntos (employee_id, delta, motivo, at) values
  (:ana, 20, 'mision', pg_temp.a_las(:'mes', 20)), (:ana, 5, 'logro:3', pg_temp.a_las(:'mes'::date + 1, 20)),
  (:ana, 100, 'juego:slot', pg_temp.a_las(:'mes'::date + 1, 21)), (:ana, 100, 'recarga_prueba', pg_temp.a_las(:'mes'::date + 1, 21)),
  (:ana, 9, 'empate', pg_temp.a_las(:'mes'::date + 1, 21)), (:ana, 9, 'devolucion', pg_temp.a_las(:'mes'::date + 1, 21)),
  (:bea, 10, 'mision', pg_temp.a_las(:'mes', 20)), (:bea, 40, 'drop_venta', pg_temp.a_las(:'mes'::date + 2, 20)),
  (:bea, 70, 'mision', pg_temp.a_las(:'mes'::date - 2, 20)),
  (:cata, -10, 'canje', pg_temp.a_las(:'mes'::date + 2, 20));
-- Estrellas: Ana 2 (dos días), Bea 3 (tres días), Cata 1
insert into public.opiniones (order_id, token, rating, answered_at, created_at)
select o.id, 't5-' || o.id, 5, o.closed_at + interval '1 hour', o.closed_at
from (select id, closed_at, opened_by, row_number() over (partition by opened_by order by id) as n from public.pos_orders
      where label = 'Prueba T5' and status = 'cobrada' and kind = 'mesa' and channel = 'propio' and not premio) o
where (o.opened_by = :ana and o.n <= 2) or (o.opened_by = :bea and o.n <= 3) or (o.opened_by = :cata and o.n = 1);
-- Logros: Ana 2, Bea 1
insert into public.log_ganados (employee_id, logro_id, puntos)
select x.emp, k.id, 1 from (values (:ana, 1), (:ana, 2), (:bea, 1)) x(emp, n)
join (select id, row_number() over (order by id) as n from public.log_catalogo) k on k.n = x.n;
-- (las de Ana y Bea en días distintos: cada día cuentan solo 2 de las que suman)
update public.opiniones p set answered_at = p.answered_at + make_interval(days => (x.n - 1)::int)
from (select o.id, row_number() over (partition by o.opened_by order by o.id) as n from public.pos_orders o
      join public.opiniones q on q.order_id = o.id where o.label = 'Prueba T5') x where x.id = p.order_id;

-- ---------------------------------------------------------------- t) El ticket y k) los tokens
select prueba.ok((select string_agg(nombre || ':' || mesas || ':' || ticket, ',' order by nombre) from public.mis_top_filas(:'mes'))
                 = 'Ana:30:22.00,Bea:40:33.00,Cata:10:55.00',
  't: el ticket es el total promedio con servicio de las mesas de comer aquí (sin Yummy, premios, llevar, cuenta de empleado, anuladas ni otros meses): '
  || (select string_agg(nombre || ':' || mesas || ':' || ticket, ',' order by nombre) from public.mis_top_filas(:'mes')));
select prueba.ok((select string_agg(nombre || ':' || tokens || ':' || nivel || ':' || estrellas, ',' order by nombre) from public.mis_top_filas(:'mes'))
                 = 'Ana:25:2:2,Bea:50:1:3,Cata:0:0:1',
  'k: los tokens del mes sin juegos, empates, devoluciones ni recargas; el nivel guardado y las estrellas: '
  || (select string_agg(nombre || ':' || tokens || ':' || nivel || ':' || estrellas, ',' order by nombre) from public.mis_top_filas(:'mes')));

-- ---------------------------------------------------------------- p) Las partes, el puntaje y el puesto
-- Ana: misiones 15 × 20/20 = 15 · ticket 60 × 22/33 = 40 · logros 5 × 2/2 = 5 · estrellas 20 × 2/3 = 13,3 → 73,3
-- Bea: 7,5 · 60 · 2,5 · 20 → 90.  Cata: 0 · 0 (10 mesas) · 0 · 20 × 1/3 = 6,7 → 6,7
select prueba.ok((select partes from public.mis_top_filas(:'mes') where employee_id = :ana)
                 = '{"misiones": 15.0, "ticket": 40.0, "nivel": 0.0, "tokens": 0.0, "logros": 5.0, "estrellas": 13.3}'::jsonb
                 and (select puntaje from public.mis_top_filas(:'mes') where employee_id = :ana) = 73.3,
  'p: lo que suma cada parte de Ana y su puntaje (la mejor de cada parte = la parte completa): '
  || (select partes::text || ' = ' || puntaje from public.mis_top_filas(:'mes') where employee_id = :ana));
select prueba.ok((select string_agg(nombre || ':' || puntaje || ':' || puesto, ',' order by puesto) from public.mis_top_filas(:'mes'))
                 = 'Bea:90.0:1,Ana:73.3:2,Cata:6.7:3'
                 and (select bool_and(mezcla) from public.mis_top_filas(:'mes')),
  'p: con la mezcla Bea (mejor ticket) va 1.ª aunque Ana tenga más misiones; Cata entra con sus mesas; la caja y la que no hizo nada, no: '
  || (select string_agg(nombre || ':' || puntaje || ':' || puesto, ',' order by puesto) from public.mis_top_filas(:'mes')));
select prueba.ok((select string_agg(nombre || ':' || puntos || ':' || puesto, ',' order by puesto) from public.mis_ranking_filas(:'mes'))
                 = 'Bea:10:1,Ana:20:2,Cata:0:3',
  'p: el ranking de siempre (el del premio) ya trae el puesto con la mezcla');
-- Con 45 mesas mínimo, nadie llega: el ticket no cuenta para ninguna y Ana pasa adelante (por misiones y logros)
update public.pos_kv set value = value || '{"top_min_mesas": 45}'::jsonb where key = 'misiones';
select prueba.ok((select string_agg(nombre || ':' || puntaje || ':' || puesto, ',' order by puesto) from public.mis_top_filas(:'mes'))
                 = 'Ana:33.3:1,Bea:30.0:2,Cata:6.7:3',
  'p: sin el mínimo de mesas el ticket no suma: ' || (select string_agg(nombre || ':' || puntaje || ':' || puesto, ',' order by puesto) from public.mis_top_filas(:'mes')));
update public.pos_kv set value = value - 'top_min_mesas' where key = 'misiones';

-- ---------------------------------------------------------------- v) El mes antes del cambio: como siempre
update public.pos_kv set value = value || jsonb_build_object('top_mezcla_desde', :'sig') where key = 'misiones';
select prueba.ok((select string_agg(nombre || ':' || puntos || ':' || puesto, ',' order by puesto) from public.mis_top_filas(:'mes')) = 'Ana:20:1,Bea:10:2'
                 and not (select bool_or(mezcla) from public.mis_top_filas(:'mes'))
                 and (select puntaje from public.mis_top_filas(:'mes') where employee_id = :bea) = 90.0,
  'v: antes del cambio el puesto va por los tokens de misiones y solo entran las que suman misiones (el puntaje se calcula igual, para mostrarlo)');
update public.pos_kv set value = value - 'top_mezcla_desde' where key = 'misiones';

-- ---------------------------------------------------------------- z) El premio y la tablet
delete from public.pos_kv where key = 'top_maid';
delete from public.mis_pendientes;
set local session_replication_role = replica;
update public.pos_sessions set status = 'cerrada', closed_by = :dani, closed_at = now() where status = 'abierta';
set local session_replication_role = origin;
select public.mis_top_revisar(:'sig');
select prueba.ok((select string_agg(nombre || ':' || puesto || ':' || puntos, ',' order by puesto) from public.mis_top_premios where mes = :'mes')
                 = 'Bea:1:20,Ana:2:6,Cata:3:3',
  'z: el premio del mes con la mezcla: +20 a la 1.ª por puntaje, +6 a la 2.ª y +3 a la 3.ª');
select public.mis_ranking(:'mes', :ana) as rk \gset
select prueba.ok((select (r ->> 'yo')::boolean and (r ->> 'mesas')::int = 30 and (r ->> 'ticket')::numeric = 22 and (r ->> 'puntaje')::numeric = 73.3
                         and (r -> 'partes' ->> 'ticket')::numeric = 40 and (r ->> 'mezcla')::boolean and (r ->> 'tokens')::int = 25
                         and (r ->> 'logros')::int = 2 and (r -> 'partes' ->> 'logros')::numeric = 5
                         and (r ->> 'nivel')::int = 2 and (r ->> 'puesto')::int = 2
                  from jsonb_array_elements(:'rk'::jsonb) r where r ->> 'nombre' = 'Ana')
                 and (select string_agg(r ->> 'nombre', ',') from jsonb_array_elements(:'rk'::jsonb) r) = 'Bea,Ana,Cata',
  'z: la tablet recibe las mesas, el ticket, el nivel, los tokens, lo de cada parte, el puntaje y el orden por puesto');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
select prueba.ok(public.mis_estado(:ana, '9601') -> 'top_regla' ->> 'min_mesas' = '30',
  'z: el estado de Shibu manda la regla del Top maid (pesos, mínimo de mesas y si va por el puntaje)');
set role authenticated;
select prueba.falla(format('select public.mis_top_filas(%L)', :'mes'), 'permission denied', 'z: la tablet no llama a mis_top_filas');
select prueba.falla(format('select public.mis_top_regla(%L)', :'mes'), 'permission denied', 'z: ni a mis_top_regla');
reset role;
select set_config('request.jwt.claims', '', false) \gset x_
rollback;
select count(setval(s::regclass, coalesce(last_value, start_value), last_value is not null)) as n from sec_antes \gset sec_
drop table sec_antes;
\echo TODAS LAS PRUEBAS DEL TOP MAID CON 5 PARTES PASARON
