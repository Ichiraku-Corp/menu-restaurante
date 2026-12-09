-- La misión de los permisos de WhatsApp (Edgar, 9/12: «juntar permisos primero», solo cajeras, todos los días, 3
-- permisos, en lugar de su misión fácil): la #115 sale siempre como la fácil de las cajeras (no a las meseras) y cuenta
-- los clientes que le dan un permiso nuevo, con teléfono, al guardar sus datos en la comanda. Volver a guardar al mismo
-- cliente no cuenta otra vez y sin teléfono no cuenta. Todo se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
insert into public.staff (email, role) values ('dueno@prueba.test', 'dueño') on conflict do nothing;
select (select id from public.employees where name = 'Cajera Prueba') caja, (select id from public.employees where name = 'Mesera Prueba') mesera \gset

-- 1) El catálogo: la #115, prendida, fácil, solo de las cajeras
select prueba.ok(exists (select 1 from public.mis_catalogo where numero = 115 and activa and nivel = 1 and para = 'cajeras' and not extra
                           and tipo = 'permisos_wa' and (params ->> 'n')::int = 3 and (params ->> 'frecuencia')::int = 100)
             and public.mis_tipo_medible('permisos_wa') and not public.mis_tipo_cierre('permisos_wa'),
  'la #115 está prendida: fácil, solo de las cajeras, pide 3 permisos y se mide durante el día');

-- 2) Sale todos los días como la misión fácil de las cajeras (dos días seguidos), y a las meseras no
delete from public.mis_dia where fecha in ('2026-12-10', '2026-12-11');
select public.mis_asignar('2026-12-10'); select public.mis_asignar('2026-12-11');
select prueba.ok((select count(*) from public.mis_dia d join public.mis_catalogo k on k.id = d.catalogo_id
                  where d.fecha in ('2026-12-10', '2026-12-11') and d.grupo = 'cajeras' and d.nivel = 1 and k.numero = 115
                    and d.texto = 'Consigue que 3 clientes acepten las promos por WhatsApp' and d.puntos = 1) = 2
             and not exists (select 1 from public.mis_dia d join public.mis_catalogo k on k.id = d.catalogo_id
                             where d.fecha in ('2026-12-10', '2026-12-11') and d.grupo = 'meseras' and k.numero = 115),
  'la #115 es la misión fácil de las cajeras todos los días (1 punto) y a las meseras no les sale');

-- 3) Lo que cuenta: los permisos nuevos con teléfono que consigue quien guarda los datos
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', null, 'Permisos 1') as o1 \gset
select public.pos_open(:mesera, '2222', null, 'Permisos 2') as o2 \gset
-- un cliente que ya vino sin dar el permiso
select public.pos_set_customer(:mesera, '2222', :o1, '', 'Dora Permisos', '0414 555 0001', '', false) ->> 'id' as dora \gset
reset role;
select public.mis_medir(:caja, public.mis_hoy(), 'permisos_wa', '{"n": 3}') as m0 \gset
set role authenticated;
-- la cajera: una nueva con permiso y teléfono (cuenta), uno con permiso sin teléfono (no cuenta), Dora que ahora sí acepta
-- (cuenta), Ana otra vez (no cuenta otra vez) y una más (cuenta): 3
select public.pos_set_customer(:caja, '1111', :o1, '', 'Ana Permisos', '0414-555.00.02', '', true) ->> 'id' as ana \gset
select public.pos_set_customer(:caja, '1111', :o2, '', 'Beto Sin Teléfono', '', 'beto@prueba.test', true) is not null;
select public.pos_set_customer(:caja, '1111', :o2, '', 'Dora Permisos', '0414 555 0001', '', true, :dora) is not null;
reset role;
select public.mis_medir(:caja, public.mis_hoy(), 'permisos_wa', '{"n": 3}') as m2 \gset
set role authenticated;
select public.pos_set_customer(:caja, '1111', :o1, '', 'Ana Permisos', '0414-555.00.02', '', true, :ana) is not null;
select public.pos_set_customer(:caja, '1111', :o2, '', 'Carla Permisos', '0412 555 0003', '', true) is not null;
-- la mesera también consigue uno: cuenta para ella, no para la cajera
select public.pos_set_customer(:mesera, '2222', :o1, '', 'Eva Permisos', '0416 555 0004', '', true) is not null;
reset role;
select public.mis_medir(:caja, public.mis_hoy(), 'permisos_wa', '{"n": 3}') as m3 \gset
select public.mis_medir(:mesera, public.mis_hoy(), 'permisos_wa', '{"n": 3}') as mm \gset
select prueba.ok((:'m0'::jsonb ->> 'actual')::int = 0 and (:'m2'::jsonb ->> 'actual')::int = 2,
  'sin permiso no cuenta; con permiso y teléfono sí (Ana y Dora), sin teléfono no (Beto): 2');
select prueba.ok((:'m3'::jsonb ->> 'actual')::int = 3 and (:'m3'::jsonb ->> 'meta')::int = 3 and (:'mm'::jsonb ->> 'actual')::int = 1,
  'volver a guardar a Ana no cuenta otra vez; con Carla la cajera llega a 3 de 3, y el de Eva es de la mesera');
select prueba.ok((select marketing_consent from public.customers where id = :dora)
             and (select count(*) from public.pos_log where action = 'cliente' and employee_id = :caja and (detail ->> 'permiso')::boolean) = 3,
  'Dora queda con el permiso dado y el registro de la caja anota los 3 permisos nuevos');

rollback;
\echo 'TODAS LAS PRUEBAS DE LA MISIÓN DE PERMISOS DE WHATSAPP PASARON'
