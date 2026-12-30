-- Aviso por WhatsApp cuando no sale la impresión (17/12): la cocina estuvo sin imprimir de 12:18 a 1:47 y nadie se enteró.
-- 30/12: no culpa a la impresora de cocina cuando la laptop vuelve solo unos segundos (26/12), y avisa cuando la laptop se
-- conecta pero no saca los tickets.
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
-- La laptop intentó la comanda y la impresora de cocina no contestó; lo de caja sí salió
insert into public.pos_print_jobs (printer, body, created_at, status, attempts, error) values ('cocina', E'^Edo 2\n=\n^1 Sanji\n=', now() - interval '3 minutes', 'error', 3, 'Cocina: connect ETIMEDOUT');
insert into public.pos_print_jobs (printer, body, created_at, status, attempts, printed_at) values ('caja', E'^ORDEN #9\n=', now() - interval '3 minutes', 'impreso', 1, now() - interval '170 seconds');
insert into _r select 2, public.pos_impresion_vigilar();
select prueba.ok((select r ->> 'accion' from _r where n = 2) = 'aviso' and (select r ->> 'clave' from _r where n = 2) = 'cocina', 'una comanda que la laptop intentó y lleva más de 2 minutos sin salir: avisa de la impresora de cocina');
select prueba.ok((select r ->> 'texto' from _r where n = 2) like '%1 comanda espera%(Edo 2)%', 'el aviso dice cuántas comandas esperan y de qué mesa es la primera');
select prueba.ok((select r ->> 'texto' from _r where n = 2) like '%copia que sale en caja%', 'con la caja imprimiendo, pide llevar a cocina la copia de caja');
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
select prueba.ok((select r ->> 'clave' from _r where n = 6) = 'laptop' and (select r ->> 'texto' from _r where n = 6) like '%laptop de caja no llega al servidor desde las%', 'la laptop sin buscar tickets hace más de 3 minutos: avisa');
select prueba.ok((select r ->> 'texto' from _r where n = 6) like '%tablets tampoco cargan, se cayó el internet del local o el servidor, no la laptop%' and (select r ->> 'texto' from _r where n = 6) like '%Plan B en papel%', 'y dice cómo saber si es el internet o el servidor, sin culpar de entrada a la laptop');
-- 26/12: la laptop se asoma unos segundos, con una comanda esperando, y se vuelve a ir
insert into public.pos_print_jobs (printer, body, created_at) values ('cocina', E'^Para llevar: Premio\n=\n^1 Zoro\n=', now() - interval '3 minutes');
update public.pos_kv set updated_at = now() - interval '10 seconds' where key = 'bridge_seen';
insert into _r select 7, public.pos_impresion_vigilar();
select prueba.ok((select r ->> 'accion' from _r where n = 7) = 'esperando' and (select value ? 'vuelta' from public.pos_kv where key = 'aviso_impresion'), 'cuando la laptop aparece no dice todavía que volvió: anota cuándo y espera');
update public.pos_kv set value = value || jsonb_build_object('vuelta', now() - interval '65 seconds') where key = 'aviso_impresion';
insert into _r select 8, public.pos_impresion_vigilar();
select prueba.ok((select r ->> 'accion' from _r where n = 8) = 'esperando', 'un minuto después su latido no avanzó (vino unos segundos): sigue esperando y no culpa a la impresora de cocina');
update public.pos_kv set updated_at = now() - interval '4 minutes' where key = 'bridge_seen';
insert into _r select 9, public.pos_impresion_vigilar();
select prueba.ok((select r ->> 'accion' from _r where n = 9) = 'ya avisado' and not (select value ? 'vuelta' from public.pos_kv where key = 'aviso_impresion'), 'se volvió a ir: no repite el aviso y olvida que la vio');
-- Vuelve de verdad: primero tiene que tomar la comanda que espera, y su latido tiene que avanzar
update public.pos_kv set updated_at = now() - interval '5 seconds' where key = 'bridge_seen';
insert into _r select 10, public.pos_impresion_vigilar();
update public.pos_kv set value = value || jsonb_build_object('vuelta', now() - interval '65 seconds', 'vuelta_visto', now() - interval '60 seconds') where key = 'aviso_impresion';
insert into _r select 11, public.pos_impresion_vigilar();
select prueba.ok((select r ->> 'accion' from _r where n = 10) = 'esperando' and (select r ->> 'accion' from _r where n = 11) = 'esperando', 'conectada, pero con una comanda que todavía no intentó: espera');
update public.pos_print_jobs set status = 'impreso', attempts = 1, printed_at = now() where status <> 'impreso';
update public.pos_kv set value = value || jsonb_build_object('vuelta_visto', now() - interval '5 seconds') where key = 'aviso_impresion';
insert into _r select 12, public.pos_impresion_vigilar();
select prueba.ok((select r ->> 'accion' from _r where n = 12) = 'esperando', 'sin un latido nuevo desde que apareció, todavía no dice que volvió');
update public.pos_kv set value = value || jsonb_build_object('vuelta', now() - interval '20 seconds', 'vuelta_visto', now() - interval '60 seconds') where key = 'aviso_impresion';
insert into _r select 13, public.pos_impresion_vigilar();
select prueba.ok((select r ->> 'accion' from _r where n = 13) = 'esperando', 'apareció hace menos de un minuto: todavía espera');
update public.pos_kv set value = value || jsonb_build_object('vuelta', now() - interval '65 seconds') where key = 'aviso_impresion';
insert into _r select 14, public.pos_impresion_vigilar();
select prueba.ok((select r ->> 'accion' from _r where n = 14) = 'recuperado' and (select r ->> 'texto' from _r where n = 14) like '%laptop de caja volvió a conectarse%', 'sigue conectada y sacó lo que esperaba: avisa que la laptop volvió');
select prueba.ok(not exists (select 1 from public.pos_kv where key = 'aviso_impresion'), 'y borra la marca');
-- Conectada, pero no saca nada: una comanda y un ticket de caja sin intentar hace 3 minutos, y nada impreso en esos 2 minutos
update public.pos_print_jobs set printed_at = now() - interval '10 minutes' where printed_at > now() - interval '2 minutes';
insert into public.pos_print_jobs (printer, body, created_at) values ('cocina', E'^Tokio 4\n=\n^1 Nami\n=', now() - interval '3 minutes'), ('caja', E'^ORDEN #12\n=', now() - interval '3 minutes');
insert into _r select 15, public.pos_impresion_vigilar();
select prueba.ok((select r ->> 'clave' from _r where n = 15) = 'laptop' and (select r ->> 'texto' from _r where n = 15) like '%no está sacando los tickets: 2 esperan%(Tokio 4)%', 'conectada pero sin sacar los tickets: avisa de la laptop y dice cuántos esperan');
select prueba.ok((select r ->> 'texto' from _r where n = 15) not like '%impresora de cocina%', 'y no culpa a la impresora de cocina');
-- Mientras saca lo que se juntó (algo salió hace 30 s), lo que espera su turno no es un aviso
delete from public.pos_kv where key = 'aviso_impresion';
insert into public.pos_print_jobs (printer, body, created_at, status, attempts, printed_at) values ('caja', E'^ORDEN #13\n=', now() - interval '1 minute', 'impreso', 1, now() - interval '30 seconds');
insert into _r select 16, public.pos_impresion_vigilar();
select prueba.ok((select r ->> 'accion' from _r where n = 16) = 'nada', 'si la laptop está sacando lo que se juntó, no avisa');
-- La impresora de cocina falla y las comandas nuevas esperan detrás: es la impresora, no la laptop
update public.pos_print_jobs set printed_at = now() - interval '10 minutes' where printed_at > now() - interval '2 minutes';
update public.pos_print_jobs set status = 'error', attempts = 2, error = 'Cocina: connect ETIMEDOUT' where printer = 'cocina' and status <> 'impreso';
insert into public.pos_print_jobs (printer, body, created_at) values ('cocina', E'^Edo 5\n=\n^1 Usopp\n=', now() - interval '150 seconds');
insert into _r select 17, public.pos_impresion_vigilar();
select prueba.ok((select r ->> 'clave' from _r where n = 17) = 'cocina' and (select r ->> 'texto' from _r where n = 17) like '%2 comandas esperan%(Tokio 4)%', 'la impresora de cocina no saca las comandas (y hay otras detrás): avisa de la impresora de cocina');
-- Si tampoco sale lo de caja, no pide llevar la copia de caja
delete from public.pos_kv where key = 'aviso_impresion';
update public.pos_print_jobs set status = 'error', attempts = 2, error = 'Caja: impresora sin conexión' where printer = 'caja' and status <> 'impreso';
insert into _r select 18, public.pos_impresion_vigilar();
select prueba.ok((select r ->> 'texto' from _r where n = 18) like '%Tampoco sale 1 ticket de caja%' and (select r ->> 'texto' from _r where n = 18) not like '%copia que sale en caja%', 'si tampoco sale lo de caja, pide revisar la luz y anotar a mano');
update public.pos_kv set updated_at = now() - interval '5 minutes' where key = 'bridge_seen';
insert into _r select 19, public.pos_impresion_vigilar();
update public.pos_sessions set status = 'cerrada', closed_at = now() where status = 'abierta';
insert into _r select 20, public.pos_impresion_vigilar();
select prueba.ok((select r ->> 'motivo' from _r where n = 20) = 'caja cerrada' and not exists (select 1 from public.pos_kv where key = 'aviso_impresion'), 'con la caja cerrada no avisa y olvida lo pendiente');
select prueba.ok(not has_function_privilege('authenticated', 'public.pos_impresion_vigilar()', 'execute') and not has_function_privilege('anon', 'public.pos_impresion_vigilar()', 'execute'), 'solo el servidor la corre');
rollback;
\echo 'TODAS LAS PRUEBAS DEL AVISO DE IMPRESIÓN PASARON'
