-- Logros de las maids (Edgar, 3/12): el catálogo aprobado (97 activos + 4 en pausa, puntos por rareza), que nada de antes
-- del inicio cuenta, que cada logro se da una sola vez y sus puntos van a la máquina sin tocar el Top maid, que los de pausa
-- nunca se dan, que de un misterioso sin ganar no sale lo que pide, el «visto» de la tablet y logros de cada tipo (platos,
-- secciones, comandas, turnos, estrellas, misiones, Top maid, caja, juegos, máquina, clientes y la meta del local).
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
-- Maids y una cajera nuevas, solo para esta prueba (nombres inventados)
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Mei Logros', 'Maid', false, extensions.crypt('7101', extensions.gen_salt('bf'))),
  ('Nami Logros', 'Maid', false, extensions.crypt('7102', extensions.gen_salt('bf'))),
  ('Sol Logros', 'Caja', true, extensions.crypt('7103', extensions.gen_salt('bf'))),
  ('Rin Logros', 'Maid', false, extensions.crypt('7104', extensions.gen_salt('bf'))),
  ('Luz Logros', 'Maid', false, extensions.crypt('7105', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Mei Logros') mei, (select id from public.employees where name = 'Nami Logros') nami,
       (select id from public.employees where name = 'Sol Logros') sol, (select id from public.employees where name = 'Rin Logros') rin,
       (select id from public.employees where name = 'Luz Logros') luz, public.mis_hoy() hoy \gset
update public.employees set juega_misiones = true where id = :sol;
-- Los logros cuentan desde hace 3 días de turno (lo de antes es de «antes de publicarlos»)
update public.pos_kv set value = value || jsonb_build_object('desde', public.mis_turno_ini(:'hoy'::date - 3)) where key = 'logros';
select public.mis_turno_ini(:'hoy'::date - 3) as desde \gset
-- Las tablas de prueba de las mesas (Tokio y Edo)
select (select id from public.pos_tables where area = 'Tokio' order by number limit 1) tokio1, (select id from public.pos_tables where area = 'Edo' order by number limit 1) edo1,
       (select id from public.pos_tables where area = 'Feria' order by number limit 1) feria1 \gset

-- Una comanda cobrada a mano (sin disparar las misiones): quién la abrió, cuándo se cobró y sus platos
-- [{"d": "Hokage", "q": 2, "v": "Gr", "p": 15, "por": <quien anotó>}]
create or replace function prueba.lg_comanda(p_emp bigint, p_at timestamptz, p_platos jsonb, p_mesa bigint default null,
                                             p_cobra bigint default null, p_cliente bigint default null) returns bigint
language plpgsql as $$
declare oid bigint; x jsonb;
begin
  insert into public.pos_orders (kind, table_id, status, opened_by, opened_at, closed_by, closed_at, customer_id)
  values (case when p_mesa is null then 'llevar' else 'mesa' end, p_mesa, 'cobrada', p_emp, p_at - interval '30 minutes', coalesce(p_cobra, p_emp), p_at, p_cliente)
  returning id into oid;
  for x in select * from jsonb_array_elements(p_platos) loop
    insert into public.pos_items (order_id, dish_id, name, variant, qty, unit_price, status, created_by, created_at, sent_at)
    select oid, d.id, d.name, coalesce(x ->> 'v', ''), coalesce((x ->> 'q')::numeric, 1), coalesce((x ->> 'p')::numeric, 10), 'enviado',
           coalesce((x ->> 'por')::bigint, p_emp), p_at - interval '20 minutes', p_at - interval '20 minutes'
    from public.dishes d where d.name = x ->> 'd';
  end loop;
  return oid;
end $$;
-- La hora de un día de turno (las 4 p. m. de Venezuela)
create or replace function prueba.lg_hora(p_dia date, p_min int default 0) returns timestamptz language sql as $$
  select public.mis_turno_ini(p_dia) + interval '10 hours' + make_interval(mins => p_min) $$;
-- Lo que lleva de un logro: [lleva, pide]
create or replace function prueba.lg_lleva(p_emp bigint, p_n int) returns jsonb language sql as $$ select public.log_medir(p_emp) -> p_n::text $$;
create or replace function prueba.lg_tiene(p_emp bigint, p_n int) returns boolean language sql as $$
  select exists (select 1 from public.log_ganados where employee_id = p_emp and logro_id = p_n) $$;

-- ---------------------------------------------------------------- 1) El catálogo: la lista aprobada
select prueba.ok((select count(*) from public.log_catalogo) = 106 and (select count(*) from public.log_catalogo where not pausa) = 102
  and (select array_agg(id order by id) from public.log_catalogo where pausa) = array[101, 102, 103, 104]
  and (select array_agg(id order by id) from public.log_catalogo where not pausa)
      = (select array_agg(g order by g) from generate_series(1, 109) g where g not in (8, 9, 61, 101, 102, 103, 104)),
  'catálogo: 97 activos (1 a 100 sin el 8, el 9 ni el 61), los 5 de drops (105 a 109, 9/12) y los 4 de puntualidad (101 a 104) en pausa');
select prueba.ok(not exists (select 1 from public.log_catalogo where puntos is distinct from public.log_puntos(rareza))
  and (select array_agg(distinct puntos order by puntos) from public.log_catalogo) = array[1, 2, 3, 5]
  and public.log_puntos('comun') = 1 and public.log_puntos('poco') = 2 and public.log_puntos('raro') = 3 and public.log_puntos('legendario') = 5,
  'catálogo: los puntos van con la rareza (Común 1, Poco común 2, Raro 3, Legendario 5)');
select prueba.ok((select nombre = 'Hokage LOVER' and rareza = 'poco' from public.log_catalogo where id = 32)
  and (select rareza = 'raro' and puntos = 3 and misterioso from public.log_catalogo where id = 33)
  and (select nombre = 'Pilar de la llama' and rareza = 'comun' and puntos = 1 from public.log_catalogo where id = 40)
  and (select count(*) from public.log_catalogo where not pausa and misterioso) > 0 and (select count(*) from public.log_catalogo where not pausa and not misterioso) > 0
  and not exists (select 1 from public.log_catalogo where misterioso and pista = ''),
  'catálogo: «Hokage LOVER», «¡Más de 9.000!» Raro (3 pts), «Pilar de la llama» Común (1 pt) y cada misterioso con su pista');
select prueba.ok((select (value ->> 'desde')::timestamptz from public.pos_kv where key = 'logros') = :'desde'::timestamptz
  and public.log_desde() = :'desde'::timestamptz, 'el inicio de los logros está guardado en pos_kv');

-- ---------------------------------------------------------------- 2) Todo logro activo se puede medir
-- Cada uno de los 102 (menos «Sala de trofeos», que cuenta los demás) sale medido para una maid o para la cajera, sin fallas
select prueba.ok((select count(*) from (select jsonb_object_keys(public.log_medir(:mei)) k union select jsonb_object_keys(public.log_medir(:sol))) z
                   where z.k ~ '^\d+$') = 101
  and not exists (select 1 from (select jsonb_object_keys(public.log_medir(:mei)) k union select jsonb_object_keys(public.log_medir(:sol))) z where z.k like '\_%'),
  'los 101 logros activos que se miden (todos menos «Sala de trofeos», con los 5 de drops) salen medidos, sin fallas');
select prueba.ok((public.log_medir(:mei) ? '21') and not (public.log_medir(:mei) ? '29') and (public.log_medir(:sol) ? '29') and not (public.log_medir(:sol) ? '21')
  and not (public.log_medir(:mei) ? '101'),
  'cada grupo mide lo suyo: «Mano amiga» es de las meseras y «Diez cierres» de las cajeras; los de pausa no se miden');
select prueba.ok((prueba.lg_lleva(:mei, 37) ->> 1)::int = 34 and (prueba.lg_lleva(:mei, 36) ->> 1)::int = 9 and (prueba.lg_lleva(:mei, 11) ->> 1)::int = 8
  and (prueba.lg_lleva(:mei, 22) ->> 1)::int = 13 and (prueba.lg_lleva(:mei, 76) ->> 1)::int = 9,
  '«de cada plato de la carta»: 34 platos en las 6 secciones, 9 ramen y 8 bebidas; las mesas de Tokio y Edo son 13');

-- ---------------------------------------------------------------- 3) Nada de antes del inicio cuenta
select prueba.lg_comanda(:mei, :'desde'::timestamptz - interval '2 hours', '[{"d": "Hokage", "q": 3}, {"d": "Rengoku"}, {"d": "Pollo Kyojuro"}]', :tokio1) \gset x_
insert into public.jgo_partidas (employee_id, juego, resultado, at) values (:mei, 'ruleta', '{"casilla": 0, "mult": 3}', :'desde'::timestamptz - interval '1 hour');
select prueba.ok(public.log_revisar(:mei) = 0 and not exists (select 1 from public.log_ganados where employee_id = :mei)
  and (prueba.lg_lleva(:mei, 2) ->> 0)::numeric = 0 and (prueba.lg_lleva(:mei, 1) ->> 0)::numeric = 0,
  'lo vendido y jugado antes del inicio no cuenta: todas empiezan en cero');

-- ---------------------------------------------------------------- 4) Platos, secciones, comandas y turnos
select public.mis_saldo(:mei) as saldo0 \gset
-- (el Top maid de antes de diciembre de 2026, solo por misiones: desde diciembre los tokens de los logros cuentan en «tokens
-- ganados», 99-top-mezcla.sql)
insert into public.pos_kv (key, value) values ('misiones', '{}'::jsonb) on conflict (key) do nothing;
update public.pos_kv set value = value || '{"top_mezcla_desde": "2999-01-01"}' where key = 'misiones';
select coalesce(json_agg(r)::text, '[]') as top0 from public.mis_ranking_filas(:'hoy') r \gset
select prueba.lg_comanda(:mei, prueba.lg_hora(:'hoy'::date - 2), '[{"d": "Hokage", "q": 2, "p": 25}, {"d": "Rengoku", "p": 12}, {"d": "Pollo Kyojuro", "v": "Peq", "p": 8}]', :tokio1) \gset x_
select prueba.lg_comanda(:mei, prueba.lg_hora(:'hoy'::date - 2, 30), '[{"d": "Kakashi", "v": "Gr", "p": 15}, {"d": "Jugo Sakura", "p": 4}]', :edo1) \gset x_
select public.log_revisar(:mei) as nuevos1 \gset
select prueba.ok(prueba.lg_tiene(:mei, 1) and prueba.lg_tiene(:mei, 2) and prueba.lg_tiene(:mei, 40) and prueba.lg_tiene(:mei, 74) and prueba.lg_tiene(:mei, 41),
  'se ganan «Primer bocado», «Vende tu primer Hokage», «Pilar de la llama» (Rengoku y Pollo Kyojuro en una comanda), «Doble Hokage» y «Equipo 7» (Hokage, Kakashi y Jugo Sakura el mismo turno)');
select prueba.ok(not prueba.lg_tiene(:mei, 3) and prueba.lg_lleva(:mei, 3) = '[4, 150]'::jsonb and prueba.lg_lleva(:mei, 68) = '[1, 80]'::jsonb
  and prueba.lg_lleva(:mei, 32) = '[2, 15]'::jsonb and prueba.lg_lleva(:mei, 4) = '[1, 150]'::jsonb and prueba.lg_lleva(:mei, 22) = '[2, 13]'::jsonb,
  'lo que lleva: 4 de 150 ramen, 1 de 80 grandes, 2 de 15 Hokage, 1 de 150 bebidas y 2 de 13 mesas de Tokio y Edo');
-- Toda la mesa es de quien la abrió: lo que anota otra no le cuenta a ella, pero sí «Mano amiga» a la que ayudó
select prueba.lg_comanda(:nami, prueba.lg_hora(:'hoy'::date - 1), format('[{"d": "Hokage"}, {"d": "Luffy", "por": %s}, {"d": "Sanji", "por": %s}, {"d": "Chilly D Ace", "por": %s}]', :mei, :mei, :mei)::jsonb, :tokio1) \gset x_
select prueba.ok(prueba.lg_lleva(:mei, 21) = '[1, 10]'::jsonb and not prueba.lg_tiene(:mei, 75)
  and (prueba.lg_lleva(:nami, 75) ->> 0)::int = 3 and (prueba.lg_lleva(:nami, 75) ->> 1)::int = 3,
  'la mesa de Nami con platos que anotó Mei: «Sombrero de paja» es de Nami (abrió la mesa) y a Mei le suma «Mano amiga»');

-- ---------------------------------------------------------------- 5) Una sola vez, a la máquina y sin tocar el Top maid ni «Mis ventas»
select count(*) as n_mei, coalesce(sum(puntos), 0) as pts_mei from public.log_ganados where employee_id = :mei \gset
-- Parte 3 (Edgar, 12/12): los tokens se reclaman tocando en «Logros»; ya no se pagan solos al ganarlo
select prueba.ok(:nuevos1 = :n_mei and :pts_mei = (select sum(c.puntos) from public.log_ganados g join public.log_catalogo c on c.id = g.logro_id where g.employee_id = :mei)
  and public.mis_saldo(:mei) = :saldo0 and not exists (select 1 from public.mis_puntos where employee_id = :mei and motivo = 'logro')
  and not exists (select 1 from public.log_ganados where employee_id = :mei and cobrado_at is not null),
  'al ganar un logro sus tokens quedan por reclamar: todavía no llegan a la máquina');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
select public.log_lista(:mei, '7101') as lista_mei \gset
select (select min(g.id) from public.log_ganados g where g.employee_id = :mei) as g1,
       (select g.puntos from public.log_ganados g where g.employee_id = :mei order by g.id limit 1) as p1 \gset
select prueba.ok((:'lista_mei'::jsonb ->> 'por_cobrar')::int = :n_mei and (:'lista_mei'::jsonb ->> 'pendientes')::int = :pts_mei
  and (:'lista_mei'::jsonb ->> 'puntos')::int = 0
  and (select count(*) = :n_mei from jsonb_array_elements(:'lista_mei'::jsonb -> 'lista') x where (x ->> 'cobrar')::boolean and x ->> 'id' is not null),
  'la sección «Logros» dice cuántos hay por reclamar y cuántos tokens, y cada ganado trae su botón «Reclamar»');
select public.log_reclamar(:mei, '7101', :g1) as r1 \gset
select prueba.ok((:'r1'::jsonb ->> 'reclamados')::int = 1 and (:'r1'::jsonb ->> 'tokens')::int = :p1 and (:'r1'::jsonb ->> 'saldo')::int = :saldo0 + :p1
  and public.mis_saldo(:mei) = :saldo0 + :p1
  and (select count(*) = 1 and sum(delta) = :p1 and min(ref_id) = :g1 from public.mis_puntos where employee_id = :mei and motivo = 'logro'),
  'al tocar «Reclamar» sus tokens van a la máquina (mis_puntos, motivo «logro», ref = el logro ganado)');
select prueba.falla(format('select public.log_reclamar(%s, %L, %s)', :mei, '7101', :g1), 'ya está reclamado', 'un logro se reclama una sola vez');
select prueba.falla(format('select public.log_reclamar(%s, %L, %s)', :nami, '7102', :g1), 'ya está reclamado', 'nadie reclama el logro de otra');
select public.log_reclamar(:mei, '7101') as r2 \gset
select prueba.ok((:'r2'::jsonb ->> 'reclamados')::int = :n_mei - 1 and public.mis_saldo(:mei) = :saldo0 + :pts_mei
  and (select count(*) = :n_mei and sum(delta) = :pts_mei from public.mis_puntos where employee_id = :mei and motivo = 'logro')
  and not exists (select 1 from public.mis_puntos p where p.motivo = 'logro' and not exists (select 1 from public.log_ganados g where g.id = p.ref_id))
  and (public.log_lista(:mei, '7101') ->> 'por_cobrar')::int = 0 and (public.log_lista(:mei, '7101') ->> 'puntos')::int = :pts_mei
  and (public.log_reclamar(:mei, '7101') ->> 'reclamados')::int = 0,
  '«Reclamar todo» cobra los que faltan; después no queda nada por reclamar');
select set_config('request.jwt.claims', '', false) \gset x_
select prueba.ok(public.log_revisar(:mei) = 0 and (select count(*) from public.log_ganados where employee_id = :mei) = :n_mei
  and public.mis_saldo(:mei) = :saldo0 + :pts_mei,
  'volver a medir no da nada dos veces');
select prueba.ok((select coalesce(json_agg(r)::text, '[]') from public.mis_ranking_filas(:'hoy') r) = :'top0'
  and not exists (select 1 from public.mis_logros where employee_id = :mei),
  'los puntos de los logros no cambian el Top maid por misiones (la regla de antes de diciembre)');
update public.pos_kv set value = value - 'top_mezcla_desde' where key = 'misiones';

-- ---------------------------------------------------------------- 6) Estrellas (hasta 2 por día, como en el carnet)
do $$
declare d int; o bigint; e bigint := (select id from public.employees where name = 'Rin Logros'); k int := 0;
begin
  for d in 1..3 loop
    for k in 1..(case when d = 1 then 3 else 2 end) loop
      o := prueba.lg_comanda(e, prueba.lg_hora(public.mis_hoy() - d, k), '[{"d": "Gyozas"}]');
      insert into public.opiniones (order_id, token, rating, answered_at) values (o, 'lg-' || o, 5, prueba.lg_hora(public.mis_hoy() - d, k + 5));
    end loop;
  end loop;
  -- una de antes del inicio (no cuenta)
  o := prueba.lg_comanda(e, prueba.lg_hora(public.mis_hoy() - 5), '[{"d": "Gyozas"}]');
  insert into public.opiniones (order_id, token, rating, answered_at) values (o, 'lg-' || o, 5, prueba.lg_hora(public.mis_hoy() - 5, 5));
end $$;
select prueba.ok(prueba.lg_lleva(:rin, 16) = '[6, 5]'::jsonb and (prueba.lg_lleva(:rin, 78) ->> 0)::int between 2 and 6,
  'estrellas: 7 opiniones de 5 en 3 días cuentan 6 (hasta 2 por día) y la de antes del inicio no cuenta');
select public.log_revisar(:rin) \gset x_
select prueba.ok(prueba.lg_tiene(:rin, 16) and not prueba.lg_tiene(:rin, 43), 'se gana «Cinco estrellas» (y no «Brillo propio», que pide 20)');

-- ---------------------------------------------------------------- 7) Misiones
insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos, at)
select :nami, :'hoy'::date - d, s, 'Misión de prueba', s, prueba.lg_hora(:'hoy'::date - d, s) from generate_series(1, 3) d cross join generate_series(1, 3) s;
-- una de antes del inicio no cuenta
insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos, at) values (:nami, :'hoy'::date - 6, 1, 'Misión vieja', 1, :'desde'::timestamptz - interval '3 days');
-- (y una de hoy cumplida antes del inicio, para que Nami salga en el Top maid de este mes aunque hoy sea día 1)
insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos, at) values (:nami, :'hoy', 0, 'Misión extra', 1, :'desde'::timestamptz - interval '1 hour');
select public.log_revisar(:nami) \gset x_
select prueba.ok(prueba.lg_tiene(:nami, 24) and prueba.lg_tiene(:nami, 25) and prueba.lg_tiene(:nami, 81) and not prueba.lg_tiene(:nami, 50)
  and prueba.lg_lleva(:nami, 50) = '[9, 25]'::jsonb,
  'misiones: 9 cumplidas dan «Recluta de Shibu» (8), «Sin miedo» (2 difíciles) y «Día perfecto»; van 9 de 25 (la de antes no cuenta)');

-- ---------------------------------------------------------------- 8) Top maid (el podio que se reparte al empezar el mes)
insert into public.mis_top_premios (mes, employee_id, puesto, puntos, nombre, at) values
  ('2026-09-01', :nami, 1, 10, 'Nami', :'desde'::timestamptz - interval '60 days'),
  ('2026-10-01', :rin, 1, 10, 'Rin', :'desde'::timestamptz + interval '1 hour'),
  ('2026-10-01', :nami, 2, 6, 'Nami', :'desde'::timestamptz + interval '1 hour');
-- Rin sumó puntos de misiones en septiembre y no quedó en el podio: en octubre remonta
insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos, at) values (:rin, '2026-09-15', 1, 'Misión de septiembre', 1, :'desde'::timestamptz - interval '70 days');
select public.log_revisar(:rin) \gset x_
select public.log_revisar(:nami) \gset x_
select prueba.ok(prueba.lg_tiene(:rin, 91) and prueba.lg_tiene(:rin, 52) and prueba.lg_tiene(:rin, 84)
  and prueba.lg_tiene(:nami, 52) and not prueba.lg_tiene(:nami, 91) and not prueba.lg_tiene(:nami, 84),
  'Top maid: Rin, 1.ª de octubre, gana «Sé la Top maid del mes», «En el podio» y «Remontada»; Nami, 2.ª, solo «En el podio» (su 1.º puesto fue antes del inicio)');

-- ---------------------------------------------------------------- 9) Caja: cierres y conteo a ciegas
insert into public.pos_rates (rate_date, eur, source) values (:'hoy'::date - 20, 100, 'prueba') on conflict (rate_date) do update set eur = 100;
insert into public.pos_sessions (opened_at, opened_by, closed_at, closed_by, status, blind_count, blind_expected)
select prueba.lg_hora(:'hoy'::date - 2, k * 10) - interval '5 hours', :sol, prueba.lg_hora(:'hoy'::date - 2, k * 10), :sol, 'cerrada',
       jsonb_build_object('efectivo_usd', 100 + case when k = 6 then 3 else 0.3 end, 'efectivo_bs', 1050), jsonb_build_object('efectivo_usd', 100, 'efectivo_bs', 1000)
from generate_series(1, 6) k;
-- y una de antes del inicio
insert into public.pos_sessions (opened_at, opened_by, closed_at, closed_by, status, blind_count, blind_expected)
values (:'desde'::timestamptz - interval '9 hours', :sol, :'desde'::timestamptz - interval '1 hour', :sol, 'cerrada', '{"efectivo_usd": 1, "efectivo_bs": 0}', '{"efectivo_usd": 1, "efectivo_bs": 0}');
-- cada una con su cobro (una caja vacía no cuenta como cierre: arreglo del finde, 99-arr-finde.sql F3)
with s as (select id, closed_at, row_number() over (order by id) as k from public.pos_sessions where closed_by = :sol and status = 'cerrada'),
     o as (insert into public.pos_orders (kind, status, opened_by, opened_at, closed_by, closed_at)
           select 'llevar', 'cobrada', :sol, s.closed_at - interval '2 hours', :sol, s.closed_at - interval '1 hour' from s order by s.k returning id),
     ok as (select id, row_number() over (order by id) as k from o)
insert into public.pos_payments (order_id, method, currency, amount, amount_ref, created_by, created_at, session_id)
select ok.id, 'efectivo_usd', 'REF', 10, 10, :sol, s.closed_at - interval '1 hour', s.id from ok join s using (k);
select prueba.ok(prueba.lg_lleva(:sol, 29) = '[6, 10]'::jsonb and prueba.lg_lleva(:sol, 87) = '[0, 15]'::jsonb,
  'caja: 6 cierres desde el inicio; con $0,30 y Bs 50 (Ref 0,50) de diferencia ninguno queda «al céntimo»');
select public.log_revisar(:sol) \gset x_
select prueba.ok(prueba.lg_tiene(:sol, 86) and not prueba.lg_tiene(:sol, 29) and not prueba.lg_tiene(:sol, 21),
  '«Caja zen»: 5 cierres seguidos con menos de Ref 1 de diferencia en el conteo a ciegas (la cajera no gana los de meseras)');
select prueba.ok(public.log_dif_ciega('{"efectivo_usd": 10}', '{"efectivo_usd": 10, "efectivo_bs": 500}', 100) is null
  and public.log_dif_ciega(null, '{}', 100) is null and public.log_dif_ciega('{"efectivo_usd": 9, "efectivo_bs": 300}', '{"efectivo_usd": 10, "efectivo_bs": 500}', 100) = 3,
  'conteo a ciegas: sin contar algo con dinero esperado no cuenta; $1 + Bs 200 a 100 = Ref 3');

-- ---------------------------------------------------------------- 10) Juegos y máquina
insert into public.jgo_partidas (employee_id, juego, resultado, estado, at) values
  (:nami, 'ruleta', '{"casilla": 0, "mult": 3}', 'terminada', prueba.lg_hora(:'hoy'::date - 1)),
  (:nami, 'tragamonedas', '{"carretes": ["ramen", "ramen", "ramen"]}', 'terminada', prueba.lg_hora(:'hoy'::date - 1, 1)),
  (:nami, 'blackjack', '{"jugador": ["A♠", "K♥"], "crupier": ["9♣", "7♦"], "final": "blackjack"}', 'terminada', prueba.lg_hora(:'hoy'::date - 1, 2));
insert into public.tienda_canjes (employee_id, item_id, nombre, puntos, estado, at)
select :nami, t.id, t.nombre, 10, 'entregado', prueba.lg_hora(:'hoy'::date - 1, 3) from public.tienda_items t where t.nombre in ('Amaterasu', 'Taiyaki', 'Gyozas');
insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta, usado, usado_at, datos, at) values
  (:nami, 22, 'regalo', 4, :'hoy'::date - 1, :'hoy'::date - 1, true, prueba.lg_hora(:'hoy'::date - 1, 4), format('{"para": %s}', :mei)::jsonb, prueba.lg_hora(:'hoy'::date - 1, 4)),
  (:nami, 23, 'duelo', 2, :'hoy'::date - 1, :'hoy'::date - 1, true, prueba.lg_hora(:'hoy'::date - 1, 6), format('{"rival": %s, "resultado": "gano"}', :mei)::jsonb, prueba.lg_hora(:'hoy'::date - 1, 5)),
  (:nami, 2, 'x2_hoy', 3, :'hoy'::date - 1, :'hoy'::date - 1, false, null, '{}', prueba.lg_hora(:'hoy'::date - 1, 7));
select public.log_revisar(:nami) \gset x_
select prueba.ok(prueba.lg_tiene(:nami, 55) and prueba.lg_tiene(:nami, 85) and prueba.lg_tiene(:nami, 56) and prueba.lg_tiene(:nami, 58)
  and prueba.lg_lleva(:nami, 26) = '[3, 10]'::jsonb,
  'juegos: «Giro dorado» (x3), «Tres iguales», «Blackjack natural» y «Maestra del arcade»; van 3 de 10 partidas');
select prueba.ok(prueba.lg_tiene(:nami, 27) and prueba.lg_tiene(:nami, 59) and prueba.lg_tiene(:nami, 28) and prueba.lg_tiene(:nami, 54) and prueba.lg_tiene(:nami, 53)
  and prueba.lg_lleva(:nami, 60) = '[3, 5]'::jsonb,
  'máquina: «Tres antojos», «Antojo divino» (el Amaterasu), «Tres comodines», «Regalo de amiga» y «Duelo ganado»; 3 de 5 premios distintos');

-- ---------------------------------------------------------------- 11) Clientes y la meta del local
insert into public.customers (name, phone) values ('Zoe Cliente Logros', '04140000001'), ('Kai Cliente Logros', '04140000002');
select (select id from public.customers where name = 'Zoe Cliente Logros') zoe, (select id from public.customers where name = 'Kai Cliente Logros') kai \gset
-- Zoe vuelve con Mei otro día; Kai vino 9 días antes del inicio (con Nami) y en su 10.ª visita lo atiende Mei
select prueba.lg_comanda(:mei, prueba.lg_hora(:'hoy'::date - 2, 50), '[{"d": "Gyozas"}]', null, null, :zoe) \gset x_
select prueba.lg_comanda(:mei, prueba.lg_hora(:'hoy'::date - 1, 50), '[{"d": "Gyozas"}]', null, null, :zoe) \gset x_
select count(prueba.lg_comanda(:nami, prueba.lg_hora(:'hoy'::date - 20 + d), '[{"d": "Gyozas"}]', null, null, :kai)) from generate_series(0, 8) d \gset x_
select prueba.lg_comanda(:mei, prueba.lg_hora(:'hoy'::date - 1, 70), '[{"d": "Gyozas"}]', null, null, :kai) \gset x_
-- la meta del local: pasó los 3 días desde el inicio (log_dias guarda los días ya terminados)
insert into public.log_dias (fecha, vendido, meta, paso) select :'hoy'::date - d, 500, 400, true from generate_series(1, 3) d
on conflict (fecha) do update set vendido = 500, meta = 400, paso = true;
select prueba.ok(prueba.lg_lleva(:mei, 17) = '[1, 1]'::jsonb and prueba.lg_lleva(:mei, 79) = '[1, 1]'::jsonb and prueba.lg_lleva(:mei, 45) = '[1, 4]'::jsonb
  and (prueba.lg_lleva(:mei, 23) ->> 0)::int = 2 and (prueba.lg_lleva(:mei, 65) ->> 0)::int = 2,
  'clientes: Zoe vuelve con Mei («Okaerinasai»), Kai en su 10.ª visita («Cliente número diez»); la meta pasó en sus 2 turnos trabajados');

-- ---------------------------------------------------------------- 12) Pausa, umbrales como datos y «Sala de trofeos»
-- Uno en pausa no se da aunque se cumpla (se le pone una regla que Mei ya cumple) ni se le muestra; sin pausa, sí
update public.log_catalogo set tipo = 'comandas', params = '{"n": 1}' where id = 101;
select public.log_revisar(:mei) \gset x_
select prueba.ok(not prueba.lg_tiene(:mei, 101), 'un logro en pausa no se da aunque se cumpla');
-- Un número del catálogo se cambia sin código: «Sala de trofeos» pide 5 en vez de 60
update public.log_catalogo set params = '{"n": 5}' where id = 100;
update public.log_catalogo set pausa = false where id = 101;
select public.log_revisar(:mei) \gset x_
select prueba.ok(prueba.lg_tiene(:mei, 101) and prueba.lg_tiene(:mei, 100), 'sin la pausa sí se da; y con el número cambiado en el catálogo, «Sala de trofeos» sale con 5 logros');
update public.log_catalogo set pausa = true where id = 101;

-- ---------------------------------------------------------------- 13) Lo que ve la tablet
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
select public.log_lista(:nami, '7102') as lista, public.mis_estado(:nami, '7102') as est, public.log_lista(:sol, '7103') as lista_caja \gset
reset role;
select prueba.ok((:'lista'::jsonb ->> 'total')::int = 92 and (:'lista_caja'::jsonb ->> 'total')::int = 94
  and jsonb_array_length(:'lista'::jsonb -> 'lista') = 92
  and not exists (select 1 from jsonb_array_elements(:'lista'::jsonb -> 'lista') x where (x ->> 'n')::int in (29, 62, 101, 102, 103, 104))
  and exists (select 1 from jsonb_array_elements(:'lista_caja'::jsonb -> 'lista') x where (x ->> 'n')::int = 29)
  and not exists (select 1 from jsonb_array_elements(:'lista_caja'::jsonb -> 'lista') x where (x ->> 'n')::int in (21, 91, 101)),
  'la maid ve sus 92 (sin los de caja ni los de pausa; con los 5 de drops) y la cajera sus 94 (sin los de meseras)');
-- Un misterioso sin ganar: «???» y su pista; nada de lo que pide
select prueba.ok((select x ->> 'nombre' is null and x ->> 'texto' is null and x ->> 'pista' = 'Lo dulce también suma.' and not (x ? 'meta') and not (x ? 'actual')
                  from jsonb_array_elements(:'lista'::jsonb -> 'lista') x where (x ->> 'n')::int = 5)
  and position('40 postres' in :'lista') = 0 and position('Dulce comienzo' in :'lista') = 0
  and not exists (select 1 from jsonb_array_elements(:'lista'::jsonb -> 'lista') x, public.log_catalogo c
                  where c.id = (x ->> 'n')::int and c.misterioso and not (x ->> 'ganado')::boolean and position(c.condicion in :'lista') > 0),
  'de un misterioso sin ganar solo sale su pista: ni el nombre ni lo que pide');
-- Uno ganado: con su nombre, lo que pedía y la fecha; uno visible por ganar: lo que pide y cuánto lleva
select prueba.ok((select (x ->> 'ganado')::boolean and x ->> 'nombre' = 'Giro dorado' and x ->> 'texto' = 'Saca la casilla x3 en la ruleta.' and x ? 'at'
                  from jsonb_array_elements(:'lista'::jsonb -> 'lista') x where (x ->> 'n')::int = 55)
  and (select x ->> 'nombre' = 'Aprendiz de Shibu' and (x ->> 'actual')::int = 9 and (x ->> 'meta')::int = 25 and not (x ->> 'ganado')::boolean
       from jsonb_array_elements(:'lista'::jsonb -> 'lista') x where (x ->> 'n')::int = 50),
  'un misterioso ganado revela su nombre y lo que pedía (con la fecha); uno visible muestra cuánto lleva (9 de 25 misiones)');
select prueba.ok((:'est'::jsonb -> 'logros' ->> 'ganados')::int = (select count(*) from public.log_ganados where employee_id = :nami)
  and (:'est'::jsonb -> 'logros' ->> 'total')::int = 92
  and jsonb_array_length(:'est'::jsonb -> 'logros' -> 'nuevos') = (select count(*) from public.log_ganados where employee_id = :nami)
  and (select (x ->> 'puntos')::int = 2 and x ->> 'rareza' = 'poco' from jsonb_array_elements(:'est'::jsonb -> 'logros' -> 'nuevos') x where (x ->> 'n')::int = 55)
  and (select (r ->> 'logros')::int from jsonb_array_elements(:'est'::jsonb -> 'ranking') r where (r ->> 'yo')::boolean)
      = (select count(*)::int from public.log_ganados where employee_id = :nami),
  'mis_estado trae sus logros (cuántos de cuántos y los nuevos para anunciar) y el Top maid el total de cada una');
-- «Visto»: la tablet los anuncia una vez; los de otra no se tocan
select array_agg(id)::text as ids_nami from public.log_ganados where employee_id = :nami \gset
select array_agg(id)::text as ids_mei from public.log_ganados where employee_id = :mei \gset
set role authenticated;
select public.log_visto(:nami, '7102', :'ids_nami'::bigint[]) \gset x_
select public.log_visto(:nami, '7102', :'ids_mei'::bigint[]) \gset x_
select public.mis_estado(:nami, '7102') as est2 \gset
reset role;
select prueba.ok(jsonb_array_length(:'est2'::jsonb -> 'logros' -> 'nuevos') = 0 and not exists (select 1 from public.log_ganados where employee_id = :nami and not visto)
  and exists (select 1 from public.log_ganados where employee_id = :mei and not visto),
  'visto: los anunciados ya no vuelven, y una maid no marca los de otra');

-- ---------------------------------------------------------------- 14) Cada 2 minutos como mucho, y solo por las funciones con PIN
select prueba.ok(public.log_revisar(:luz) = 0, 'Luz se mide sin nada todavía') \gset x_
select prueba.lg_comanda(:luz, prueba.lg_hora(:'hoy'::date - 1, 90), '[{"d": "Hokage"}]') \gset x_
select prueba.ok(public.log_revisar_si_toca(:luz) = 0 and not prueba.lg_tiene(:luz, 1),
  'si ya se midió hace menos de 2 minutos, mis_estado no la vuelve a medir');
delete from public.log_revision where employee_id = :luz;
select prueba.ok(public.log_revisar_si_toca(:luz) >= 1 and prueba.lg_tiene(:luz, 1) and prueba.lg_tiene(:luz, 2), 'pasado ese tiempo, se mide y gana lo nuevo');
set role authenticated;
select prueba.falla(format('select public.log_lista(%s, %L)', :mei, '0000'), 'pin', 'la lista de logros pide el PIN de la maid');
reset role;
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false) \gset x_
select prueba.falla(format('select public.log_lista(%s, %L)', :mei, '7101'), 'permission denied', 'el público no llama a la lista de logros');
select prueba.falla('select count(*) from public.log_ganados', 'permission denied', 'el público no lee los logros ganados');
reset role;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
set role authenticated;
select prueba.falla(format('select public.log_revisar(%s)', :mei), 'permission denied', 'la tablet no mide ni da logros directo (solo por mis_estado y log_lista)');
select prueba.falla('select count(*) from public.log_catalogo', 'permission denied', 'la tablet no lee el catálogo (lo que piden los misteriosos) directo');
reset role;
select set_config('request.jwt.claims', '', false) \gset x_

rollback;
\echo 'TODAS LAS PRUEBAS DE LOGROS PASARON'
