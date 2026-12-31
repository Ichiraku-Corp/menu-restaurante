-- Números de las cámaras: Nex anota lo que contó en cada foto (personas, mesas ocupadas, clientes esperando, platos en el pase) y
-- cam_indicadores los da por hora, con el momento más lleno y las veces que había más mesas ocupadas que cuentas abiertas en la caja.
-- Todo en una transacción que se deshace al final. Datos inventados.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
insert into public.staff (email, role) values ('dueno@prueba.test', 'dueño'), ('puente@prueba.test', 'impresora'), ('tablet@prueba.test', 'sala')
  on conflict do nothing;
-- Dos salones solo de esta prueba (así no se mezclan con las cuentas que dejan otras pruebas): Zen con 4 mesas y Sakura con 3
insert into public.pos_tables (area, number, position) select 'Zen', n, 900 + n from generate_series(1, 4) n;
insert into public.pos_tables (area, number, position) select 'Sakura', n, 950 + n from generate_series(1, 3) n;
create function pg_temp.mesa(a text, n int) returns bigint language sql as $$ select id from public.pos_tables where area = a and number = n $$;
create function pg_temp.foto(c bigint, t timestamptz) returns bigint language sql as $$
  insert into public.cam_fotos (camara_id, motivo, pedida_at, lista_at, path) values (c, 'revision', t, t, '2026-12/' || c || '-0a1b2c3d.jpg') returning id $$;
create function pg_temp.cam(r jsonb, n text) returns jsonb language sql as $$ select e from jsonb_array_elements(r -> 'camaras') e where e ->> 'nombre' = n $$;
create function pg_temp.hora(c jsonb, h int) returns jsonb language sql as $$ select x from jsonb_array_elements(c -> 'horas') x where (x ->> 'hora')::int = h $$;

-- 1) El dueño carga las cámaras (sin revisión automática) y nada se enciende solo
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false);
select public.gestion_camara_guardar(null, 'Zen', 'salon', 51, true, true, 'Mesas del salón Zen', null) as zen \gset
select public.gestion_camara_guardar(null, 'Cámara 2', 'salon', 52, true, true, 'Mesas del salón Sakura: cuántas están ocupadas', null) as sakura \gset
select public.gestion_camara_guardar(null, 'Patio', 'salon', 53, true, true, '', null) as patio \gset
select public.gestion_camara_guardar(null, 'Cocina', 'cocina', 54, true, false, 'El pase de cocina', null) as cocina \gset
select public.gestion_camara_guardar(null, 'Caja', 'caja', 55, true, true, '', null) as caja \gset
select public.gestion_camara_guardar(null, 'Salón Tokio', 'salon', 56, true, true, '', null) as tokio \gset
select public.cam_indicadores() as r0 \gset
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.cam_pendientes() as pend \gset
reset role;
select prueba.ok((select count(*) from public.cam_fotos where motivo = 'revision') = 0 and :'pend'::jsonb = '[]'::jsonb,
  'sin revisión automática el puente no toma fotos solo (nada se enciende hasta que el dueño elija cada cuánto)');
select prueba.ok((:'r0'::jsonb ->> 'lecturas')::int = 0 and jsonb_array_length(:'r0'::jsonb -> 'sin_cuenta') = 0
  and (:'r0'::jsonb ->> 'dias')::int = 7 and (:'r0'::jsonb ->> 'hasta')::date = public.pos_dia_turno(now())
  and (select array_agg(e ->> 'nombre' order by e ->> 'nombre' collate "C") from jsonb_array_elements(:'r0'::jsonb -> 'camaras') e) = array['Cocina', 'Cámara 2', 'Patio', 'Salón Tokio', 'Zen'],
  'sin lecturas: cero, los últimos 7 días con hoy, y las cámaras del salón y la cocina (la de la caja no cuenta nada)');
select prueba.ok(pg_temp.cam(:'r0', 'Zen') ->> 'salon' = 'Zen' and (pg_temp.cam(:'r0', 'Zen') ->> 'mesas_total')::int = 4
  and pg_temp.cam(:'r0', 'Cámara 2') ->> 'salon' = 'Sakura' and (pg_temp.cam(:'r0', 'Cámara 2') ->> 'mesas_total')::int = 3
  and pg_temp.cam(:'r0', 'Salón Tokio') ->> 'salon' = 'Tokio'
  and (pg_temp.cam(:'r0', 'Salón Tokio') ->> 'mesas_total')::int = (select count(*) from public.pos_tables where area = 'Tokio' and active)
  and pg_temp.cam(:'r0', 'Patio') -> 'salon' = 'null'::jsonb and pg_temp.cam(:'r0', 'Cocina') -> 'salon' = 'null'::jsonb
  and pg_temp.cam(:'r0', 'Zen') -> 'revisar_cada_min' = 'null'::jsonb,
  'cada cámara del salón se compara con las mesas de la caja que nombra (o que nombra su «qué mirar»); el Patio no tiene mesas en la caja');

-- 2) Nex anota: lo que no reconoce se descarta y lo que no es un entero de 0 a 999 queda null; sin números, como antes
select set_config('request.jwt.claims', '{"role":"service_role"}', false);
select public.cam_anotar(pg_temp.foto(:caja, now() - interval '1 hour'), '¿Hay alguien?', 'La caja está cerrada y no hay nadie.', false, 'Nex') as v1 \gset
select public.cam_anotar(pg_temp.foto(:caja, now() - interval '1 hour'), 'x', 'y', false, 'Nex',
  '{"mesas_ocupadas": 2.5, "personas": -1, "clientes_esperando": "3", "platos_en_pase": 1000, "personas_trabajando": 2, "otra": 7}') as v2 \gset
select public.cam_anotar(pg_temp.foto(:caja, now() - interval '1 hour'), 'x', 'y', false, 'Nex', '"no"') as v3 \gset
select public.cam_anotar(pg_temp.foto(:caja, now() - interval '1 hour'), 'x', 'y', false, 'Nex', '{"otra": 1}') as v4 \gset
select set_config('request.jwt.claims', '', false);
select prueba.ok((select numeros is null from public.cam_observaciones where id = :v1), 'una llamada vieja, sin números, sigue funcionando');
select prueba.ok((select numeros from public.cam_observaciones where id = :v2)
  = '{"mesas_ocupadas": null, "personas": null, "clientes_esperando": null, "platos_en_pase": null, "personas_trabajando": 2}'::jsonb,
  'solo se guardan los números conocidos y enteros de 0 a 999 (2,5 mesas, −1 personas, «3» en texto y 1000 platos quedan null)');
select prueba.ok((select bool_and(numeros is null) from public.cam_observaciones where id in (:v3, :v4)), 'algo que no es un objeto de números no se guarda');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.falla(format('select public.cam_anotar(%s, %L, %L, false, %L, %L)', :v1, 'x', 'y', 'Nex', '{"personas": 3}'), 'Sin permiso', 'solo Nex anota lo que contó');
reset role;

-- 3) Un día de prueba: el salón Zen a la 1 de la tarde de hace dos días (b), sus cuentas en la caja y lo que contó Nex
select public.pos_turno_desde(public.pos_dia_turno(now()) - 2) + interval '7 hours' as b, public.pos_dia_turno(now()) - 2 as d \gset
insert into public.pos_orders (kind, table_id, status, opened_at, closed_at) values
  ('mesa', pg_temp.mesa('Zen', 1), 'cobrada', :'b'::timestamptz - interval '60 minutes', :'b'::timestamptz + interval '30 minutes'),
  ('mesa', pg_temp.mesa('Zen', 2), 'anulada', :'b'::timestamptz - interval '20 minutes', :'b'::timestamptz + interval '120 minutes'),
  ('mesa', pg_temp.mesa('Zen', 3), 'cobrada', :'b'::timestamptz + interval '10 minutes', :'b'::timestamptz + interval '60 minutes'),
  ('mesa', pg_temp.mesa('Zen', 4), 'abierta', :'b'::timestamptz - interval '120 minutes', null),
  ('mesa', pg_temp.mesa('Zen', 1), 'cobrada', :'b'::timestamptz + interval '1 day' - interval '30 minutes', :'b'::timestamptz + interval '1 day' + interval '10 minutes'),
  ('mesa', pg_temp.mesa('Sakura', 1), 'cobrada', :'b'::timestamptz - interval '30 minutes', :'b'::timestamptz + interval '60 minutes'),
  ('llevar', null, 'cobrada', :'b'::timestamptz - interval '5 minutes', :'b'::timestamptz + interval '5 minutes');
select set_config('request.jwt.claims', '{"role":"service_role"}', false);
--  13:00: 4 mesas ocupadas y 3 con cuenta (Zen 1, 2 y 4) → una sin cuenta
select public.cam_anotar(pg_temp.foto(:zen, :'b'::timestamptz), 'Mesas', 'Cuatro mesas ocupadas y dos clientes en la puerta.', false, 'revisión automática',
  '{"personas": 9, "mesas_ocupadas": 4, "clientes_esperando": 2}') as z1 \gset
--  13:30: la cuenta de Zen 1 se cobró justo a esa hora (ya no cuenta) y la de Zen 3 se abrió a las 13:10 → 3 de 3, ninguna sin cuenta
select public.cam_anotar(pg_temp.foto(:zen, :'b'::timestamptz + interval '30 minutes'), 'Mesas', 'Tres mesas ocupadas.', false, 'revisión automática',
  '{"personas": 7, "mesas_ocupadas": 3, "clientes_esperando": 0}') as z2 \gset
--  15:05: no se distinguían las mesas → no se compara
select public.cam_anotar(pg_temp.foto(:zen, :'b'::timestamptz + interval '125 minutes'), 'Mesas', 'Hay reflejo en el vidrio: no se ven bien las mesas.', false, 'Nex',
  '{"personas": 5, "mesas_ocupadas": null, "clientes_esperando": null}') as z3 \gset
--  al día siguiente a las 13:00: 3 ocupadas y 2 con cuenta (Zen 4 y la nueva de Zen 1) → una sin cuenta
select public.cam_anotar(pg_temp.foto(:zen, :'b'::timestamptz + interval '1 day'), 'Mesas', 'Tres mesas ocupadas y un cliente esperando.', false, 'revisión automática',
  '{"personas": 4, "mesas_ocupadas": 3, "clientes_esperando": 1}') as z4 \gset
select public.cam_anotar(pg_temp.foto(:sakura, :'b'::timestamptz + interval '5 minutes'), 'Mesas', 'Una pareja en una mesa.', false, 'revisión automática',
  '{"personas": 2, "mesas_ocupadas": 1, "clientes_esperando": 0}') as s1 \gset
select public.cam_anotar(pg_temp.foto(:patio, :'b'::timestamptz), 'Mesas', 'Dos mesas con clientes.', false, 'Nex', '{"personas": 3, "mesas_ocupadas": 2, "clientes_esperando": 0}') as p1 \gset
select public.cam_anotar(pg_temp.foto(:cocina, :'b'::timestamptz), 'Pase', 'Tres platos en el pase.', false, 'revisión automática', '{"platos_en_pase": 3, "personas_trabajando": 2}') as c1 \gset
select public.cam_anotar(pg_temp.foto(:cocina, :'b'::timestamptz + interval '30 minutes'), 'Pase', 'Cinco platos esperando.', true, 'revisión automática',
  '{"platos_en_pase": 5, "personas_trabajando": 3}') as c2 \gset
select public.cam_anotar(pg_temp.foto(:cocina, :'b'::timestamptz + interval '7 hours'), 'Pase', 'Un plato en el pase.', false, 'revisión automática',
  '{"platos_en_pase": 1, "personas_trabajando": 2}') as c3 \gset
select set_config('request.jwt.claims', '', false);

-- 4) Lo que ve el dueño en Gestión (los últimos 7 días)
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false);
select public.cam_indicadores() as r \gset
reset role;
select pg_temp.cam(:'r', 'Zen') as zr, pg_temp.cam(:'r', 'Cocina') as cr \gset
select prueba.ok((:'r'::jsonb ->> 'lecturas')::int = 9 and (:'zr'::jsonb ->> 'lecturas')::int = 4 and (:'cr'::jsonb ->> 'lecturas')::int = 3,
  'cuenta las lecturas con números de las cámaras del salón y la cocina (no las de la caja)');
select prueba.ok(pg_temp.hora(:'zr', 13) = '{"hora": 13, "lecturas": 3, "mesas_ocupadas": 3.3, "mesas_ocupadas_max": 4, "personas": 6.7, "personas_max": 9,
    "clientes_esperando": 1.0, "clientes_esperando_max": 2, "mesas_con_cuenta": 2.7, "veces_sin_cuenta": 2}'::jsonb,
  'Zen a la 1: 3,3 mesas ocupadas en promedio (hasta 4), 6,7 clientes, 1 esperando, 2,7 mesas con cuenta y 2 veces con mesas sin cuenta');
select prueba.ok(pg_temp.hora(:'zr', 15) = '{"hora": 15, "lecturas": 1, "personas": 5, "personas_max": 5, "veces_sin_cuenta": 0}'::jsonb,
  'lo que la foto no mostraba (las mesas a las 3) no se promedia ni se compara: no se inventa');
select prueba.ok((:'zr'::jsonb -> 'mas_lleno') - 'at' = jsonb_build_object('dia', :'d'::date, 'hora', '13:00', 'mesas_ocupadas', 4, 'personas', 9, 'clientes_esperando', 2)
  and :'zr'::jsonb -> 'mas_esperando' ->> 'hora' = '13:00' and (:'zr'::jsonb ->> 'veces_sin_cuenta')::int = 2,
  'el momento más lleno de Zen: hace dos días a la 1, con 4 mesas; el de más clientes esperando, también');
select prueba.ok((select array_agg((x ->> 'hora')::int) from jsonb_array_elements(:'cr'::jsonb -> 'horas') x) = array[13, 20]
  and pg_temp.hora(:'cr', 13) = '{"hora": 13, "lecturas": 2, "platos_en_pase": 4.0, "platos_en_pase_max": 5, "personas_trabajando": 2.5}'::jsonb
  and (:'cr'::jsonb -> 'mas_lleno' ->> 'platos_en_pase')::int = 5 and :'cr'::jsonb -> 'mas_lleno' ->> 'hora' = '13:30'
  and :'cr'::jsonb -> 'veces_sin_cuenta' = 'null'::jsonb,
  'el pase: 4 platos esperando a la 1 (hasta 5, a la 1 y media) y 1 a las 8; la cocina no se compara con la caja');
select prueba.ok(pg_temp.hora(pg_temp.cam(:'r', 'Cámara 2'), 13) ->> 'veces_sin_cuenta' = '0' and pg_temp.hora(pg_temp.cam(:'r', 'Cámara 2'), 13) ->> 'mesas_con_cuenta' = '1.0'
  and pg_temp.hora(pg_temp.cam(:'r', 'Patio'), 13) = '{"hora": 13, "lecturas": 1, "mesas_ocupadas": 2.0, "mesas_ocupadas_max": 2, "personas": 3.0, "personas_max": 3,
    "clientes_esperando": 0.0, "clientes_esperando_max": 0}'::jsonb,
  'Sakura tenía su mesa con cuenta (no cuenta como sin cuenta) y el Patio cuenta mesas sin compararse');
select prueba.ok((:'r'::jsonb ->> 'sin_cuenta_total')::int = 2
  and (select array_agg(e - 'at' - 'resumen' - 'foto' order by ord) from jsonb_array_elements(:'r'::jsonb -> 'sin_cuenta') with ordinality s(e, ord))
    = array[jsonb_build_object('dia', :'d'::date + 1, 'hora', '13:00', 'camara', 'Zen', 'salon', 'Zen', 'mesas_ocupadas', 3, 'mesas_con_cuenta', 2, 'diferencia', 1),
            jsonb_build_object('dia', :'d'::date, 'hora', '13:00', 'camara', 'Zen', 'salon', 'Zen', 'mesas_ocupadas', 4, 'mesas_con_cuenta', 3, 'diferencia', 1)]
  and (:'r'::jsonb -> 'sin_cuenta' -> 1 ->> 'resumen') = 'Cuatro mesas ocupadas y dos clientes en la puerta.'
  and (:'r'::jsonb -> 'sin_cuenta' -> 1 ->> 'foto') like '2026-12/%',
  'las mesas ocupadas sin cuenta: lo más reciente primero, con la diferencia, lo que vio Nex y la foto');
update public.cam_fotos set borrada_at = now(), path = null where id = (select foto_id from public.cam_observaciones where id = :z1);
set role authenticated;
select public.cam_indicadores() as r2 \gset
reset role;
select prueba.ok(:'r2'::jsonb -> 'sin_cuenta' -> 1 -> 'foto' = 'null'::jsonb and (:'r2'::jsonb -> 'sin_cuenta' -> 1 ->> 'hora') = '13:00',
  'si la foto ya se borró (a los 7 días), el momento sigue con su hora pero sin foto');

-- 5) Fechas: un solo día, al revés, sin pasar de hoy y hasta 92 días
select public.pos_dia_turno(now()) as hoy \gset
set role authenticated;
select public.cam_indicadores(:'d'::date, :'d'::date) as r3 \gset
select public.cam_indicadores(:'hoy'::date, :'hoy'::date - 3) as r4 \gset
select public.cam_indicadores(:'hoy'::date - 400, :'hoy'::date + 10) as r5 \gset
reset role;
select prueba.ok((:'r3'::jsonb ->> 'dias')::int = 1 and (pg_temp.cam(:'r3', 'Zen') ->> 'lecturas')::int = 3 and (pg_temp.hora(pg_temp.cam(:'r3', 'Zen'), 13) ->> 'lecturas')::int = 2
  and (:'r3'::jsonb ->> 'sin_cuenta_total')::int = 1, 'un solo día: solo sus lecturas y sus mesas sin cuenta');
select prueba.ok((:'r4'::jsonb ->> 'desde')::date = public.pos_dia_turno(now()) - 3 and (:'r4'::jsonb ->> 'hasta')::date = public.pos_dia_turno(now())
  and (:'r5'::jsonb ->> 'hasta')::date = public.pos_dia_turno(now()) and (:'r5'::jsonb ->> 'dias')::int = 92,
  'las fechas al revés se acomodan, no pasan de hoy y son hasta 92 días');

-- 6) Solo el dueño con los dos pasos (o Nex)
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.falla('select public.cam_indicadores()', 'Sin permiso', 'la tablet no ve los números de las cámaras');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal1"}', false);
select prueba.falla('select public.cam_indicadores()', 'Sin permiso', 'el dueño sin los dos pasos tampoco');
select set_config('request.jwt.claims', '{"role":"service_role"}', false);
select public.cam_indicadores() as r6 \gset
reset role;
select prueba.ok((:'r6'::jsonb ->> 'lecturas')::int = 9, 'Nex (service_role) sí los ve');
select prueba.ok(not has_function_privilege('anon', 'public.cam_indicadores(date, date)', 'execute')
  and not has_function_privilege('anon', 'public.cam_anotar(bigint, text, text, boolean, text, jsonb)', 'execute')
  and to_regprocedure('public.cam_anotar(bigint, text, text, boolean, text)') is null,
  'el público no las llama, y la versión vieja de cam_anotar ya no está (se cambió, no se duplicó)');
select set_config('request.jwt.claims', '', false);
rollback;
\echo TODAS LAS PRUEBAS DE LOS NÚMEROS DE LAS CÁMARAS PASARON
