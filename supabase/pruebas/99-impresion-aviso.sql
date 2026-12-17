-- Aviso por WhatsApp cuando no sale la impresión (17/12): la cocina estuvo sin imprimir de 12:18 a 1:47 y nadie se enteró.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
create temp table _r (n int, r jsonb);
delete from public.pos_kv where key = 'aviso_impresion';
insert into public.pos_sessions (status) select 'abierta' where not exists (select 1 from public.pos_sessions where status = 'abierta');
insert into public.pos_kv (key, value, updated_at) values ('bridge_seen', '{}', now()) on conflict (key) do update set updated_at = now();
update public.pos_print_jobs set status = 'impreso' where status <> 'impreso';
insert into _r select 0, public.pos_impresion_vigilar();
select prueba.ok((select r ->> 'accion' from _r where n = 0) = 'nada', 'con todo impreso y la laptop conectada, no avisa');
insert into public.pos_print_jobs (printer, body, created_at) values ('cocina', E'^Tokio 9\n=\n^1 Luffy\n=', now() - interval '1 minute');
insert into _r select 1, public.pos_impresion_vigilar();
select prueba.ok((select r ->> 'accion' from _r where n = 1) = 'nada', 'una comanda de hace 1 minuto todavía no es un problema');
insert into public.pos_print_jobs (printer, body, created_at) values ('cocina', E'^Edo 2\n=\n^1 Sanji\n=', now() - interval '3 minutes');
insert into public.pos_print_jobs (printer, body, created_at) values ('caja', E'^ORDEN #9\n=', now() - interval '3 minutes');
insert into _r select 2, public.pos_impresion_vigilar();
select prueba.ok((select r ->> 'accion' from _r where n = 2) = 'aviso' and (select r ->> 'clave' from _r where n = 2) = 'cocina', 'una comanda de cocina con más de 2 minutos sin salir: avisa');
select prueba.ok((select r ->> 'texto' from _r where n = 2) like '%1 comanda espera%(Edo 2)%', 'el aviso dice cuántas comandas esperan y de qué mesa es la primera');
select prueba.ok((select r ->> 'envio' from _r where n = 2) is not null, 'y dice por dónde salió el aviso');
select prueba.ok((select value ->> 'clave' from public.pos_kv where key = 'aviso_impresion') = 'cocina', 'queda anotado que ya se avisó');
insert into _r select 3, public.pos_impresion_vigilar();
select prueba.ok((select r ->> 'accion' from _r where n = 3) = 'ya avisado', 'no repite el aviso cada minuto');
update public.pos_print_jobs set status = 'impreso' where status <> 'impreso';
insert into _r select 4, public.pos_impresion_vigilar();
select prueba.ok((select r ->> 'accion' from _r where n = 4) = 'recuperado' and (select r ->> 'texto' from _r where n = 4) like '%impresora de cocina volvió a imprimir%', 'cuando sale, avisa que volvió a imprimir');
select prueba.ok(not exists (select 1 from public.pos_kv where key = 'aviso_impresion'), 'y borra la marca');
insert into _r select 5, public.pos_impresion_vigilar();
select prueba.ok((select r ->> 'accion' from _r where n = 5) = 'nada', 'después no vuelve a avisar');
update public.pos_kv set updated_at = now() - interval '5 minutes' where key = 'bridge_seen';
insert into _r select 6, public.pos_impresion_vigilar();
select prueba.ok((select r ->> 'clave' from _r where n = 6) = 'laptop' and (select r ->> 'texto' from _r where n = 6) like '%laptop de caja no busca tickets desde las%', 'la laptop sin buscar tickets hace más de 3 minutos: avisa');
update public.pos_kv set updated_at = now() where key = 'bridge_seen';
insert into _r select 7, public.pos_impresion_vigilar();
select prueba.ok((select r ->> 'accion' from _r where n = 7) = 'recuperado' and (select r ->> 'texto' from _r where n = 7) like '%laptop de caja volvió a conectarse%', 'cuando vuelve, avisa que la laptop volvió');
update public.pos_kv set updated_at = now() - interval '5 minutes' where key = 'bridge_seen';
insert into _r select 8, public.pos_impresion_vigilar();
update public.pos_sessions set status = 'cerrada', closed_at = now() where status = 'abierta';
insert into _r select 9, public.pos_impresion_vigilar();
select prueba.ok((select r ->> 'motivo' from _r where n = 9) = 'caja cerrada' and not exists (select 1 from public.pos_kv where key = 'aviso_impresion'), 'con la caja cerrada no avisa y olvida lo pendiente');
select prueba.ok(not has_function_privilege('authenticated', 'public.pos_impresion_vigilar()', 'execute') and not has_function_privilege('anon', 'public.pos_impresion_vigilar()', 'execute'), 'solo el servidor la corre');
rollback;
\echo 'TODAS LAS PRUEBAS DEL AVISO DE IMPRESIÓN PASARON'
