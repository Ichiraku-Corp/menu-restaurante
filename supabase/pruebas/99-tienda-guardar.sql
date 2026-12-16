-- Adónde va lo que se compra en la tienda (Edgar, 16/12: «si no hay espacio en el lugar de los potenciadores, pasa al
-- inventario»; «el arreglo debe ser para cualquier otro item también»; en la encuesta, «Al espacio libre». Antes, el 13/12,
-- caía primero en la mochila). Los potenciadores que ocupan un espacio:
--   1  con un espacio libre se ponen solos y hacen efecto ya; con los espacios llenos van a la mochila (ocupan un espacio de
--      la mochila, no hacen efecto) y desde ahí se ponen cuando hay lugar
--   2  con la mochila llena y un espacio libre, también se ponen solos (aunque tenga mesas abiertas: Edgar, 13/12)
--   3  con la mochila y los espacios llenos, no se compran
--   4  sacar uno de su espacio lo guarda en la mochila: necesita lugar (salvo que ya tenga uno igual guardado)
--   5  sin drops (sin mochila), como antes: entran puestos y con los espacios llenos no se compran
--   6  la Libreta de pedidos guardada da su misión extra cuando se pone
--   7  el potenciador de un pack sigue la misma regla: a un espacio libre; si no hay, a la mochila (aunque esté llena)
--   8  la tablet: el catálogo dice cuáles se guardan, la mochila cuenta los guardados y uno guardado sigue siendo «ya lo tienes»
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
grant usage on schema prueba to anon, authenticated;
grant execute on all functions in schema prueba to anon, authenticated;
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
update public.pos_orders set status = 'anulada' where status = 'abierta';
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Kai TG', 'Maid', false, extensions.crypt('9801', extensions.gen_salt('bf'))),
  ('Nami TG', 'Maid', false, extensions.crypt('9802', extensions.gen_salt('bf'))),
  ('Sol TG', 'Maid', false, extensions.crypt('9803', extensions.gen_salt('bf'))),
  ('Rin TG', 'Maid', false, extensions.crypt('9804', extensions.gen_salt('bf'))),
  ('Lu TG', 'Maid', false, extensions.crypt('9805', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Kai TG') kai, (select id from public.employees where name = 'Nami TG') nami,
       (select id from public.employees where name = 'Sol TG') sol, (select id from public.employees where name = 'Rin TG') rin,
       (select id from public.employees where name = 'Lu TG') lu, public.mis_hoy() hoy \gset
insert into public.mis_puntos (employee_id, delta, motivo) select e, 300, 'prueba' from unnest(array[:kai, :nami, :sol, :rin, :lu]::bigint[]) e;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
-- Los drops prendidos con una mochila de 3 espacios (sin los 2 por nivel), para llenarla rápido
insert into public.pos_kv (key, value) values ('drops', '{"activo": true, "mochila": {"base": 3, "por_nivel": 0}, "fichas": {"chance": 0}}'::jsonb)
on conflict (key) do update set value = excluded.value;
insert into public.pos_kv (key, value) values ('misiones', '{}'::jsonb) on conflict (key) do nothing;
-- Todo a la venta (sin sorteo ni desbloqueo por recetas), 10 por semana; la regla de las mesas abiertas como en el local
update public.pos_kv set value = (value - 'sin_mesas') || '{"comodines": {"vitrina": 0, "semana": 10, "duelo_hasta": 24, "desbloqueo": false}}'::jsonb
where key = 'misiones';
-- (la Libreta de pedidos se abre en el nivel 1: aquí, en el 0, para poder comprarla)
update public.com_catalogo set nivel = 0 where efecto = 'extra_facil';
select id as libreta from public.com_catalogo where efecto = 'extra_facil' \gset
-- Llena la mochila con cartas distintas (cada una ocupa un espacio)
create function pg_temp.llenar(p_emp bigint, p_n int) returns void language sql as $$
  insert into public.drp_cartas (employee_id, item_id, origen, visto)
  select p_emp, i.id, 'mesa', true from (select id from public.drp_items where tipo = 'ingrediente' order by id limit p_n) i $$;

-- 1) Con un espacio libre, el Gato de la suerte se pone solo y hace efecto ya; con los espacios llenos, la Gallina dorada va a
--    la mochila y desde ahí se pone cuando hay lugar
set role authenticated;
select public.com_comprar(:kai, '9801', 32) c1 \gset
reset role;
select prueba.ok(not (:'c1'::jsonb ->> 'guardado')::boolean and :'c1'::jsonb ->> 'mensaje' = 'No vence: funciona mientras ocupe su espacio de potenciador'
  and not (select fuera from public.com_compras where id = (:'c1'::jsonb ->> 'id')::bigint)
  and public.drp_pilas(:kai) = 0 and public.com_ocupados(:kai, :'hoy') = 1 and coalesce((public.drp_bolso(:kai, :'hoy') ->> 'suerte')::numeric, 0) = 0.10
  and public.mis_saldo(:kai) = 300 - 16,
  '1: con un espacio libre, lo comprado se pone solo: se cobra, hace efecto ya y no usa la mochila');
set role authenticated;
select public.com_comprar(:kai, '9801', 68) c1b \gset
select (public.drp_estado(:kai, '9801') -> 'mochila' ->> 'usados')::int usados_kai \gset
reset role;
select prueba.ok((:'c1b'::jsonb ->> 'guardado')::boolean
  and :'c1b'::jsonb ->> 'mensaje' = 'Tus espacios de potenciador están llenos: quedó en tu mochila. Ponlo en su espacio cuando hagas lugar'
  and (select fuera from public.com_compras where id = (:'c1b'::jsonb ->> 'id')::bigint) and :usados_kai = 1
  and public.drp_pilas(:kai) = 1 and public.com_ocupados(:kai, :'hoy') = 1,
  '1: con los espacios llenos, va a la mochila: la mochila lo cuenta como un espacio usado y no hace efecto todavía');
set role authenticated;
select public.drp_bolso_mover(:kai, '9801', (:'c1'::jsonb ->> 'id')::bigint, false) is not null;
select public.drp_bolso_mover(:kai, '9801', (:'c1b'::jsonb ->> 'id')::bigint, true) is not null;
reset role;
select prueba.ok(public.drp_pilas(:kai) = 1 and public.com_ocupados(:kai, :'hoy') = 1
  and not (select fuera from public.com_compras where id = (:'c1b'::jsonb ->> 'id')::bigint)
  and coalesce((public.drp_bolso(:kai, :'hoy') ->> 'suerte')::numeric, 0) = 0,
  '1: desde la mochila se pone cuando hay lugar (aquí, guardando el Gato): la Gallina queda puesta y el Gato espera en la mochila');

-- 2) Con la mochila llena, se pone solo en un espacio de potenciador libre
select pg_temp.llenar(:nami, 3);
set role authenticated;
select public.com_comprar(:nami, '9802', 68) c2 \gset
reset role;
select prueba.ok(not (:'c2'::jsonb ->> 'guardado')::boolean and :'c2'::jsonb ->> 'mensaje' = 'No vence: funciona mientras ocupe su espacio de potenciador'
  and not (select fuera from public.com_compras where id = (:'c2'::jsonb ->> 'id')::bigint) and public.com_ocupados(:nami, :'hoy') = 1 and public.drp_pilas(:nami) = 3,
  '2: con la mochila llena, la Gallina dorada se pone sola en el espacio de potenciador libre');

-- 3) Con la mochila y los espacios llenos no se compra; con la mochila llena y mesas abiertas, tampoco
select pg_temp.llenar(:kai, 3);
select prueba.ok(public.com_bloqueo(:kai, :'hoy', 67, 0) = 'activos' and public.com_bloqueo(:kai, :'hoy', 21, 0) = 'activos'
  and public.com_bloqueo(:nami, :'hoy', 67, 0) = 'activos',
  '3: con la mochila y los espacios llenos no se compra (la Foto de equipo tampoco)');
set role authenticated;
select prueba.falla(format('select public.com_comprar(%s, %L, 67)', :kai, '9801'), 'tu mochila y tus espacios de potenciador están llenos: haz lugar para comprarlo',
  '3: comprar con todo lleno dice que haga lugar');
reset role;
select pg_temp.llenar(:sol, 3);
insert into public.pos_orders (kind, label, status, opened_by) values ('mesa', 'Sol TG', 'abierta', :sol) returning id as osol \gset
select prueba.ok(public.com_bloqueo(:sol, :'hoy', 68, 0) is null, '2: con la mochila llena y una mesa abierta se compra igual');
set role authenticated;
select public.com_comprar(:sol, '9803', 68) c3a \gset
reset role;
select prueba.ok(not (:'c3a'::jsonb ->> 'guardado')::boolean and :'c3a'::jsonb ->> 'mensaje' = 'No vence: funciona mientras ocupe su espacio de potenciador'
  and public.com_ocupados(:sol, :'hoy') = 1,
  '2: con la mochila llena y una mesa abierta, se pone igual en el espacio libre (Edgar, 13/12)');
update public.drp_cartas set estado = 'vendida' where id = (select max(id) from public.drp_cartas where employee_id = :sol and estado = 'mochila');
set role authenticated;
select public.com_comprar(:sol, '9803', 67) c3 \gset
reset role;
select prueba.ok((:'c3'::jsonb ->> 'guardado')::boolean and public.drp_pilas(:sol) = 3 and public.com_ocupados(:sol, :'hoy') = 1,
  '1: con los espacios llenos y lugar en la mochila, la Jarra de propinas va a la mochila aunque tenga mesas abiertas');
update public.pos_orders set status = 'anulada' where id = :osol;

-- 4) Sacarlo de su espacio lo guarda en la mochila: necesita lugar, salvo que ya tenga uno igual guardado
set role authenticated;
select prueba.falla(format('select public.drp_bolso_mover(%s, %L, %s, false)', :kai, '9801', :'c1b'::jsonb ->> 'id'),
  'tu mochila está llena: haz lugar para guardar el potenciador', '4: con la mochila llena no se saca un potenciador de su espacio');
reset role;
insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta, fuera, datos)
values (:kai, 68, 'bt_gallina', 0, :'hoy', public.com_sin_fin(), true, '{"pack": 1}');
set role authenticated;
select public.drp_bolso_mover(:kai, '9801', (:'c1b'::jsonb ->> 'id')::bigint, false) is not null as saca \gset
reset role;
select prueba.ok(:'saca' and public.drp_pilas(:kai) = 5 and public.com_ocupados(:kai, :'hoy') = 0,
  '4: con otra Gallina igual guardada, se saca igual: van juntas en el mismo espacio');

-- 5) Sin drops (sin mochila), como antes
update public.pos_kv set value = value || '{"activo": false}'::jsonb where key = 'drops';
set role authenticated;
select public.com_comprar(:rin, '9804', 32) c5 \gset
select prueba.falla(format('select public.com_comprar(%s, %L, 33)', :rin, '9804'), 'tus espacios de potenciador están llenos (tienes 1)',
  '5: sin drops, con los espacios llenos no se compra (como antes)');
reset role;
select prueba.ok(not (:'c5'::jsonb ->> 'guardado')::boolean and :'c5'::jsonb ->> 'mensaje' = 'No vence: funciona mientras ocupe su espacio de potenciador'
  and public.com_ocupados(:rin, :'hoy') = 1,
  '5: sin drops, lo comprado entra puesto (como antes)');
update public.pos_kv set value = value || '{"activo": true}'::jsonb where key = 'drops';

-- 6) La Libreta de pedidos en la mochila no da su misión extra hasta que se pone
set role authenticated;
select public.com_comprar(:rin, '9804', :libreta) c6 \gset
reset role;
select prueba.ok((:'c6'::jsonb ->> 'guardado')::boolean
  and not exists (select 1 from public.mis_personal p where p.employee_id = :rin and p.fecha = :'hoy' and p.slot = 11),
  '6: la Libreta de pedidos va a la mochila y no da la misión extra (ni dice que la dio)');
set role authenticated;
select public.drp_bolso_mover(:rin, '9804', (:'c5'::jsonb ->> 'id')::bigint, false) is not null;
select public.drp_bolso_mover(:rin, '9804', (:'c6'::jsonb ->> 'id')::bigint, true) is not null;
reset role;
select public.com_asignar(:rin, :'hoy');
select prueba.ok(exists (select 1 from public.mis_personal p where p.employee_id = :rin and p.fecha = :'hoy' and p.slot = 11),
  '6: puesta en su espacio, la Libreta da su misión extra');

-- 7) El potenciador de un pack, igual: a un espacio libre (aunque tenga mesas abiertas); si no hay, a la mochila, aunque
--    esté llena (usa un espacio de más)
insert into public.pos_orders (kind, label, status, opened_by) values ('mesa', 'Kai TG', 'abierta', :kai) returning id as okai \gset
select (public.drp_pack_potenciador(:rin, 0) ->> 'fuera')::boolean p1, (public.drp_pack_potenciador(:nami, 0) ->> 'fuera')::boolean p2,
       (public.drp_pack_potenciador(:kai, 0) ->> 'fuera')::boolean p3, (public.drp_pack_potenciador(:lu, 0) ->> 'fuera')::boolean p4 \gset
update public.pos_orders set status = 'anulada' where id = :okai;
select prueba.ok(:'p1' and :'p2' and not :'p3' and not :'p4' and public.com_ocupados(:kai, :'hoy') = 1
  and public.com_ocupados(:lu, :'hoy') = 1 and public.drp_pilas(:lu) = 0,
  '7: el del pack se pone en un espacio libre (Lu, con la mochila vacía; Kai, con la mochila llena y una mesa abierta); con los espacios llenos va a la mochila (Rin), aunque esté llena (Nami)');

-- 8) Lo que ve la tablet
select prueba.ok((select bool_and(case when x ->> 'efecto' in ('bandera', 'duelo', 'regalo', 'premio_sorpresa') then not (x ->> 'movible')::boolean
                                       when x ->> 'efecto' in ('drp_suerte', 'bt_gallina', 'x2_hoy') then (x ->> 'movible')::boolean else true end)
                  from jsonb_array_elements(public.com_estado(:kai, :'hoy', 0) -> 'catalogo') x)
  and (select count(*) from jsonb_array_elements(public.com_estado(:kai, :'hoy', 0) -> 'catalogo') x where x ? 'movible')
      = jsonb_array_length(public.com_estado(:kai, :'hoy', 0) -> 'catalogo'),
  '8: el catálogo de la tablet dice cuáles se guardan en la mochila');
select prueba.ok(public.com_bloqueo(:sol, :'hoy', 67, 0) = 'activo'
  and exists (select 1 from jsonb_array_elements(public.com_estado(:sol, :'hoy', 0) -> 'activos') x where (x ->> 'comodin')::int = 67 and (x ->> 'fuera')::boolean),
  '8: la Jarra en la mochila sigue siendo «ya la tienes» (una de cada una) y la tablet la ve guardada');
select prueba.ok(not has_function_privilege('authenticated', 'public.com_mochila(bigint)', 'execute') and not has_function_privilege('anon', 'public.com_mochila(bigint)', 'execute'),
  '8: lo de la mochila de la tienda es interno');

rollback;
\echo TODAS LAS PRUEBAS DE LA TIENDA QUE GUARDA EN LA MOCHILA PASARON
