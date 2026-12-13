-- Misión de registrar clientes nuevos (Edgar, 30/11): la #61 pide 10 de martes a viernes y 20 el sábado, el domingo y el
-- lunes (en la misión del día, en la de los pergaminos y en lo que se mide); la #62, la #111 y la #113 quedan apagadas;
-- y el SQL de datos para producción corre una sola vez. Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;

-- 1) La cantidad del día: lunes 30/11 → domingo 6/12
select prueba.ok((select string_agg(to_char(d, 'Dy') || ':' || (public.mis_params_dia(k.params, d::date) ->> 'n'), ' ' order by d)
                    from public.mis_catalogo k, generate_series(date '2026-11-30', date '2026-12-06', interval '1 day') d where k.numero = 61)
                 = 'Mon:20 Tue:10 Wed:10 Thu:10 Fri:10 Sat:20 Sun:20',
  'la #61 pide 20 el lunes, el sábado y el domingo, y 10 de martes a viernes');
select prueba.ok(public.mis_texto_dia(k.texto, k.params, '2026-12-05') = 'Registra los datos de 20 clientes nuevos'
             and public.mis_texto_dia(k.texto, k.params, '2026-12-02') = 'Registra los datos de 10 clientes nuevos'
             and not public.mis_params_dia(k.params, '2026-12-05') ? 'n_dia', 'el texto lleva la cantidad del día y los datos del día no llevan la tabla de días')
from public.mis_catalogo k where k.numero = 61;
select prueba.ok(public.mis_params_dia('{"n": 5}', '2026-12-05') = '{"n": 5}'::jsonb
             and public.mis_texto_dia('Registra 5 clientes', '{"n": 5}', '2026-12-05') = 'Registra 5 clientes'
             and public.mis_params_dia('{"n": 5, "n_dia": {"6": "x"}}', '2026-12-05') = '{"n": 5}'::jsonb,
  'las misiones sin tabla de días (o con un dato raro en ella) quedan como siempre');

-- 2) Las demás de registros, apagadas; la #98 sigue
select prueba.ok((select array_agg(numero order by numero) from public.mis_catalogo where numero in (61, 62, 98, 111, 113) and activa) = '{61,98}',
  'la #62, la #111 y la #113 quedan apagadas; la #61 y la #98 siguen prendidas');

-- 3) La misión del día (Parte 8: la de cada una): si le sale la #61, sale con la cantidad de ese día (sábado 5/12 y
--    miércoles 2/12). Desde el 1/12 es solo de las meseras (auditoría 30/11, E4): a las cajeras no les sale. (Para la prueba
--    solo queda prendida la #61: a la mesera le toca esa, sea cual sea su dificultad.)
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Mei Registros', 'Maid', false, extensions.crypt('8801', extensions.gen_salt('bf'))),
  ('Luz Registros', 'Caja', true, extensions.crypt('8802', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Mei Registros') as mesera, (select id from public.employees where name = 'Luz Registros') as cajera \gset
update public.employees set juega_misiones = true where id = :cajera;
create temp table activas_antes as select id, activa from public.mis_catalogo;
update public.mis_catalogo set activa = (numero = 61);
delete from public.mis_dia where fecha in ('2026-12-05', '2026-12-02');
select public.mis_asignar_persona(e, d::date) from unnest(array[:mesera, :cajera]::bigint[]) e, unnest(array['2026-12-05', '2026-12-02']) d;
select prueba.ok((select string_agg(fecha || ': ' || texto || ' (' || (params ->> 'n') || ')', ' | ' order by fecha)
                    from public.mis_personal where employee_id = :mesera and fecha in ('2026-12-05', '2026-12-02'))
                 = '2026-12-02: Registra los datos de 10 clientes nuevos (10) | 2026-12-05: Registra los datos de 20 clientes nuevos (20)'
             and not exists (select 1 from public.mis_personal where employee_id = :cajera and fecha in ('2026-12-05', '2026-12-02')),
  'la misión del día sale con 20 el sábado y con 10 el miércoles, a la mesera; a la cajera no le sale');
update public.mis_catalogo k set activa = a.activa from activas_antes a where a.id = k.id;

-- 4) Lo que se mide es la cantidad del día: con 12 clientes nuevos, el miércoles se cumple y el sábado no (las mesas las
--    abrió ella: desde el 1/12 cada cliente nuevo cuenta para quien abrió la mesa)
select set_config('ichiraku.prueba_cnt', '0', true);
do $$
declare e bigint := (select id from public.employees where public.mis_juega(id) order by id limit 1); o bigint; k bigint; i int;
begin
  for i in 1..12 loop
    insert into public.customers (name, phone, created_at) values ('Cliente ' || i, '0414' || lpad(i::text, 7, '0'), '2026-12-02 15:00-04') returning id into k;
    insert into public.pos_orders (kind, status, customer_id, opened_by, closed_by, closed_at, opened_at) values ('mesa', 'cobrada', k, e, e, '2026-12-02 15:30-04', '2026-12-02 15:00-04') returning id into o;
  end loop;
  perform set_config('ichiraku.prueba_cnt', e::text, true);
end $$;
select prueba.ok(public.mis_medir(current_setting('ichiraku.prueba_cnt')::bigint, '2026-12-02', 'clientes_nuevos',
                   (select params from public.mis_personal where employee_id = :mesera and fecha = '2026-12-02')) = '{"actual": 12, "meta": 10}'::jsonb,
  'el miércoles, con 12 clientes nuevos registrados, la meta es 10: cumplida');
select prueba.ok((public.mis_medir(current_setting('ichiraku.prueba_cnt')::bigint, '2026-12-02', 'clientes_nuevos',
                   (select params from public.mis_personal where employee_id = :mesera and fecha = '2026-12-05')) ->> 'meta') = '20',
  'con los datos del sábado, la meta es 20');

-- 5) Las de los pergaminos (misión propia) también salen con la cantidad del día
select public.com_poner_mision(current_setting('ichiraku.prueba_cnt')::bigint, '2026-11-30', 11, 1, 'extra_facil', null, true,
         (select id from public.mis_catalogo where numero = 61)) ->> 'texto' as pergamino \gset
select prueba.ok(:'pergamino' = 'Registra los datos de 20 clientes nuevos'
  and (select params ->> 'n' from public.mis_personal where employee_id = current_setting('ichiraku.prueba_cnt')::bigint and fecha = '2026-11-30' and slot = 11) = '20',
  'la misión de un pergamino el lunes 30/11 también pide 20');

-- 6) El SQL de datos para producción: deja la #61 y las apagadas como pidió Edgar, una sola vez
update public.mis_catalogo set texto = 'Registra los datos de 3 clientes nuevos', params = '{"n": 3}' where numero = 61;
update public.mis_catalogo set activa = true where numero in (62, 111, 113);
delete from public.pos_kv where key = 'misiones_registros';
\ir ../datos-misiones-registros.sql
select prueba.ok((select params = '{"n": 10, "n_dia": {"1": 20, "6": 20, "7": 20}}'::jsonb and texto = 'Registra los datos de 10 clientes nuevos' from public.mis_catalogo where numero = 61)
  and not exists (select 1 from public.mis_catalogo where numero in (62, 111, 113) and activa),
  'supabase/datos-misiones-registros.sql pone la #61 con 10 o 20 según el día y apaga la #62, la #111 y la #113');
update public.mis_catalogo set activa = true where numero = 62;
\ir ../datos-misiones-registros.sql
select prueba.ok((select activa from public.mis_catalogo where numero = 62),
  'corre una sola vez: si después se prende una desde Gestión, volver a correrlo no la apaga');

rollback;
\echo 'TODAS LAS PRUEBAS DE LA MISIÓN DE REGISTROS PASARON'
