-- Caras del personal (2/12): permiso firmado, registro desde Gestión, reconocimiento en la tablet de cocina (y, más
-- adelante, en la caja) y borrado solo. Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
insert into public.staff (email, role) values ('dueno@prueba.test', 'dueño'), ('cocina@prueba.test', 'cocina'), ('tablet@prueba.test', 'sala') on conflict do nothing;
insert into public.employees (name) values ('Mei Caras'), ('Nami Caras'), ('Luz Caras');
select id as mei from public.employees where name = 'Mei Caras' \gset
select id as nami from public.employees where name = 'Nami Caras' \gset
select id as luz from public.employees where name = 'Luz Caras' \gset
select (now() at time zone 'America/Caracas')::date as hoy \gset

-- Caras de prueba: 128 números al azar por persona; cada muestra es esa cara con un poco de ruido
select setseed(0.42);
create temp table cara_base as
  select p, array_agg((random() * 0.2 - 0.1)::real order by i) v from generate_series(1, 3) p, generate_series(1, 128) i group by p;
create or replace function prueba.cara(p int) returns real[] language sql as $$
  select array_agg((b.x + (random() * 2 - 1) * 0.01)::real order by b.i) from cara_base cb, unnest(cb.v) with ordinality b(x, i) where cb.p = $1
$$;
create or replace function prueba.muestras(variadic ps int[]) returns text language sql as $$
  select jsonb_agg(to_jsonb(prueba.cara(p)) order by o)::text from unnest(ps) with ordinality u(p, o)
$$;
select prueba.muestras(1, 1, 1, 1) as mei_m \gset
select prueba.muestras(2, 2, 2) as nami_m \gset
select prueba.muestras(3, 3, 3) as luz_m \gset
select prueba.muestras(1, 3, 1) as mezcla_m \gset
select prueba.muestras(1, 1, 1) as mei_otra_vez \gset
select prueba.cara(1)::text as mei_p \gset
select prueba.cara(2)::text as nami_p \gset
select prueba.cara(3)::text as luz_p \gset
select (select array_agg(((t.x + t.y) / 2)::real order by t.i) from cara_base ca, cara_base cb, unnest(ca.v, cb.v) with ordinality t(x, y, i)
         where ca.p = 1 and cb.p = 2)::text as medio_p \gset

-- 1) Solo el dueño, con su segundo factor, ve y registra caras; las tablets no
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"cocina@prueba.test"}', false);
select prueba.falla('select public.gestion_caras()', 'Sin permiso', 'la tablet de cocina no ve la lista de caras');
select prueba.falla(format('select public.gestion_cara_permiso(%s, %L, null)', :mei, :'hoy'), 'Sin permiso', 'ni anota permisos');
select prueba.falla(format($q$select public.gestion_cara_guardar(%s, 'face-api-128', %L)$q$, :mei, :'mei_m'), 'Sin permiso', 'ni registra caras');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test"}', false);
select prueba.falla('select public.gestion_caras()', 'Sin permiso', 'el dueño sin segundo factor tampoco');

-- 2) Sin permiso firmado no se registra la cara; la fecha del permiso no puede ser futura
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false);
select prueba.falla(format($q$select public.gestion_cara_guardar(%s, 'face-api-128', %L)$q$, :mei, :'mei_m'), 'Primero anota la fecha del permiso',
  'sin permiso firmado no se registra la cara');
select prueba.falla(format('select public.gestion_cara_permiso(%s, %L::date + 1, null)', :mei, :'hoy'), 'no puede ser futura', 'la fecha del permiso no puede ser futura');
select public.gestion_cara_permiso(:mei, :'hoy', null);
select public.gestion_cara_permiso(:nami, :'hoy', :'hoy');
select public.gestion_cara_permiso(:luz, :'hoy', null);

-- 3) Registro: varias muestras de una misma cara; mezcladas no; una cara ya registrada a nombre de otra persona, tampoco
select public.gestion_cara_guardar(:mei, 'face-api-128', :'mei_m'::jsonb) as n_mei \gset
select public.gestion_cara_guardar(:nami, 'face-api-128', :'nami_m'::jsonb) as n_nami \gset
select prueba.falla(format($q$select public.gestion_cara_guardar(%s, 'face-api-128', %L)$q$, :nami, :'mezcla_m'), 'no parecen de la misma cara',
  'muestras de dos caras distintas no se aceptan');
select prueba.falla(format($q$select public.gestion_cara_guardar(%s, 'face-api-128', %L)$q$, :luz, :'mei_otra_vez'), 'se parece demasiado a la de Mei',
  'la cara de Mei no se puede registrar a nombre de Luz');
select prueba.falla(format($q$select public.gestion_cara_guardar(%s, 'face-api-128', %L)$q$, :mei, '[[1,2],[3,4],[5,6]]'), 'Muestra no válida',
  'muestras de 2 números no se aceptan');
select prueba.falla(format($q$select public.gestion_cara_guardar(%s, 'face-api-128', %L)$q$, :mei, '[]'), 'de 3 a 8 muestras', 'hacen falta al menos 3 muestras');
select prueba.falla(format($q$select public.gestion_cara_guardar(%s, 'Modelo Raro', %L)$q$, :mei, :'mei_m'), 'Modelo no válido', 'el nombre del modelo se revisa');
select public.gestion_caras() as lista \gset
reset role;
select prueba.ok(:n_mei = 4 and :n_nami = 3, 'se guardan las muestras de Mei (4) y de Nami (3)');
select prueba.ok((select count(*) from public.emp_caras where employee_id = :nami) = 3 and (select count(*) from public.emp_caras where employee_id = :mei) = 4,
  'un registro que falla no borra las muestras que ya estaban');
select prueba.ok(position('rasgos' in :'lista') = 0
  and (select (x ->> 'muestras')::int from jsonb_array_elements(:'lista'::jsonb) x where (x ->> 'id')::bigint = :mei) = 4
  and (select x ->> 'permiso_caja' from jsonb_array_elements(:'lista'::jsonb) x where (x ->> 'id')::bigint = :nami) = :'hoy',
  'Gestión ve permisos y muestras, nunca los rasgos de la cara');

-- 4) La tablet de cocina reconoce solo a quien firmó el permiso de Nex; la caja, solo a quien firmó el de la caja
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"cocina@prueba.test"}', false);
select public.cara_quien_es('nex', 'face-api-128', :'mei_p'::real[]) as r1 \gset
select public.cara_quien_es('nex', 'face-api-128', :'luz_p'::real[]) as r2 \gset
select public.cara_quien_es('nex', 'face-api-128', :'nami_p'::real[]) as r3 \gset
select prueba.falla(format($q$select public.cara_quien_es('caja', 'face-api-128', %L::real[])$q$, :'mei_p'), 'Sin permiso', 'la tablet de cocina no pregunta por la caja');
select prueba.falla($q$select public.cara_quien_es('nex', 'face-api-128', '{1,2,3}'::real[])$q$, 'Cara no válida', 'un vector corto no se acepta');
select prueba.falla(format($q$select public.cara_quien_es('salon', 'face-api-128', %L::real[])$q$, :'mei_p'), 'Lugar no válido', 'solo Nex y la caja');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.falla(format($q$select public.cara_quien_es('nex', 'face-api-128', %L::real[])$q$, :'mei_p'), 'Sin permiso', 'una tablet de sala no usa el reconocimiento de Nex');
select public.cara_quien_es('caja', 'face-api-128', :'mei_p'::real[]) as r4 \gset
select public.cara_quien_es('caja', 'face-api-128', :'nami_p'::real[]) as r5 \gset
reset role;
select prueba.ok((:'r1'::jsonb ->> 'resultado') = 'ok' and (:'r1'::jsonb ->> 'employee_id')::bigint = :mei and (:'r1'::jsonb ->> 'nombre') = 'Mei',
  'Nex reconoce a Mei y dice solo su primer nombre');
select prueba.ok((:'r2'::jsonb ->> 'resultado') = 'nadie' and not (:'r2'::jsonb ? 'employee_id'), 'una cara sin registrar no es nadie del equipo');
select prueba.ok((:'r3'::jsonb ->> 'employee_id')::bigint = :nami, 'Nex reconoce a Nami');
select prueba.ok((:'r4'::jsonb ->> 'resultado') = 'nadie', 'en la caja no se reconoce a quien solo firmó el permiso de Nex');
select prueba.ok((:'r5'::jsonb ->> 'employee_id')::bigint = :nami, 'en la caja sí se reconoce a quien firmó ese permiso');

-- 5) Una cara a medio camino entre dos personas no se adivina: «dudoso» (que toque su nombre)
insert into public.pos_kv (key, value) values ('cara_ajustes', '{"umbral": 0.9}') on conflict (key) do update set value = excluded.value;
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"cocina@prueba.test"}', false);
select public.cara_quien_es('nex', 'face-api-128', :'medio_p'::real[]) as r6 \gset
reset role;
delete from public.pos_kv where key = 'cara_ajustes';
select prueba.ok((:'r6'::jsonb ->> 'resultado') = 'dudoso' and not (:'r6'::jsonb ? 'employee_id'), 'una cara entre Mei y Nami queda como dudosa');

-- 6) El registro dice quién y cuándo, sin caras; más de 60 intentos en un minuto se frenan
select prueba.ok((select count(*) from public.cara_registro where employee_id = :mei and resultado = 'ok' and lugar = 'nex') = 1
  and (select count(*) from public.cara_registro where resultado = 'dudoso' and employee_id is null) = 1, 'queda anotado cada reconocimiento');
select prueba.ok(not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cara_registro' and data_type = 'ARRAY'),
  'el registro no guarda caras');
insert into public.cara_registro (lugar, resultado) select 'nex', 'nadie' from generate_series(1, 60);
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"cocina@prueba.test"}', false);
select prueba.falla(format($q$select public.cara_quien_es('nex', 'face-api-128', %L::real[])$q$, :'mei_p'), 'Demasiados intentos', 'más de 60 intentos en un minuto se frenan');
reset role;
delete from public.cara_registro where distancia is null;

-- 6b) Registro en la tablet de cocina con el código que da el dueño: 10 minutos, una sola vez, uno a la vez
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false);
select public.gestion_cara_codigo(:luz) ->> 'codigo' as cod_viejo \gset
select public.gestion_cara_codigo(:luz) as cod_j \gset
select :'cod_j'::jsonb ->> 'codigo' as cod \gset
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.falla(format('select public.cara_codigo_ver(%L)', :'cod'), 'Sin permiso', 'una tablet de sala no usa los códigos de registro');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"cocina@prueba.test"}', false);
select public.cara_codigo_ver(:'cod_viejo') as v1 \gset
select public.cara_codigo_ver(:'cod') as v2 \gset
select public.cara_codigo_guardar(:'cod', 'face-api-128', :'luz_m'::jsonb) as g1 \gset
select public.cara_codigo_guardar(:'cod', 'face-api-128', :'luz_m'::jsonb) as g2 \gset
reset role;
select prueba.ok(:'cod' ~ '^[0-9]{6}$' and (:'cod_j'::jsonb ->> 'nombre') = 'Luz'
  and (:'cod_j'::jsonb ->> 'vence_at')::timestamptz = now() + interval '10 minutes', 'el dueño recibe un código de 6 números para Luz que dura 10 minutos');
select prueba.ok(:'v1'::jsonb ? 'error', 'pedir un código nuevo vence el anterior');
select prueba.ok((:'v2'::jsonb ->> 'nombre') = 'Luz', 'con el código, la tablet sabe que es Luz');
select prueba.ok((:'g1'::jsonb ->> 'muestras')::int = 3 and (select count(*) from public.emp_caras where employee_id = :luz) = 3,
  'la tablet de cocina registra la cara de Luz con el código');
select prueba.ok(:'g2'::jsonb ? 'error', 'el código sirve una sola vez');
select prueba.ok(not exists (select 1 from public.cara_codigos where position(:'cod' in codigo_hash) > 0 or sal = :'cod'), 'el código no queda guardado, solo su huella');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false);
select public.gestion_cara_codigo(:luz) ->> 'codigo' as cod3 \gset
select set_config('request.jwt.claims', '{"role":"authenticated","email":"cocina@prueba.test"}', false);
select lpad(((:'cod3'::int + 1) % 1000000)::text, 6, '0') as malo \gset
select public.cara_codigo_ver(:'malo') as x1 \gset
select public.cara_codigo_ver(:'malo') as x2 \gset
select public.cara_codigo_ver('12345') as x3 \gset
select public.cara_codigo_ver(:'malo') as x4 \gset
select public.cara_codigo_ver(:'malo') as x5 \gset
select public.cara_codigo_ver(:'cod3') as v3 \gset
reset role;
select prueba.ok(:'x1'::jsonb ? 'error' and :'x3'::jsonb ? 'error' and :'v3'::jsonb ? 'error', 'después de 5 códigos equivocados, el código vigente ya no sirve');

-- 7) Retirar los permisos, desactivar o pasar la fecha de salida borra la cara en el acto; el registro viejo, a los 30 días
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false);
select public.gestion_cara_guardar(:luz, 'face-api-128', :'luz_m'::jsonb) as n_luz \gset
select public.gestion_cara_permiso(:nami, null, null);
reset role;
select prueba.ok(:n_luz = 3 and not exists (select 1 from public.emp_caras where employee_id = :nami), 'al retirar los dos permisos se borra la cara de Nami');
update public.employees set active = false where id = :mei;
select prueba.ok(not exists (select 1 from public.emp_caras where employee_id = :mei), 'al desactivar a Mei se borra su cara');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false);
select prueba.falla(format('select public.gestion_cara_codigo(%s)', :mei), 'Primero anota la fecha del permiso', 'a quien ya no está activa no se le da código');
reset role;
update public.employees set end_date = :'hoy'::date + 3 where id = :luz;
select prueba.ok(exists (select 1 from public.emp_caras where employee_id = :luz), 'con la salida dentro de 3 días, la cara sigue hasta ese día');
update public.employees set end_date = :'hoy'::date - 1 where id = :luz;
select prueba.ok(not exists (select 1 from public.emp_caras where employee_id = :luz), 'con la salida ya pasada, la cara se borra');
insert into public.cara_registro (at, lugar, resultado) values (now() - interval '31 days', 'nex', 'nadie');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false);
select public.gestion_caras() is not null as hay_lista \gset
reset role;
select prueba.ok(not exists (select 1 from public.cara_registro where at < now() - interval '30 days'), 'el registro de más de 30 días se borra solo');

-- 8) Nadie lee las caras directo de la tabla, y desde internet no se puede preguntar por caras
select prueba.ok(not has_table_privilege('authenticated', 'public.emp_caras', 'select') and not has_table_privilege('anon', 'public.emp_caras', 'select')
  and not has_table_privilege('authenticated', 'public.cara_registro', 'select') and not has_table_privilege('authenticated', 'public.cara_codigos', 'select'),
  'nadie lee las caras, el registro ni los códigos directo de la tabla');
select prueba.ok(not has_function_privilege('authenticated', 'public.cara_codigo_valido(text)', 'execute')
  and not has_function_privilege('authenticated', 'public.cara_guardar_muestras(bigint, text, jsonb)', 'execute'),
  'nadie se salta el código ni el permiso llamando a las funciones internas');
select prueba.ok(not has_function_privilege('anon', 'public.cara_quien_es(text, text, real[])', 'execute')
  and not has_function_privilege('anon', 'public.gestion_cara_guardar(bigint, text, jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.cara_limpiar()', 'execute')
  and not has_function_privilege('authenticated', 'public.cara_distancia(real[], real[])', 'execute'),
  'desde internet no se pregunta por caras, y las funciones internas no se llaman desde afuera');
select set_config('request.jwt.claims', '', false);
rollback;
\echo TODAS LAS PRUEBAS DE CARAS PASARON
