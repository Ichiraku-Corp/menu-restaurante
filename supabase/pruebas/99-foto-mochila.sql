-- La Foto de equipo y el Control de consola con los espacios de potenciador llenos (Edgar, 16/12, por WhatsApp: «No me deja
-- comprar la foto de equipo. Recuerda que si no hay espacio en el lugar de los potenciadores, pasa al inventario»). Valen el
-- día que se ponen: con un espacio libre se ponen solos, como antes; con los espacios llenos esperan en la mochila.
--   1  con los espacios llenos y lugar en la mochila se compran: quedan guardados (no vencen) y todavía no valen
--   2  la Foto guardada no cuenta como la de hoy: otra compañera la compra y la pone; la meta no paga por la guardada; y si hoy
--      no se pueden poner (el local ya pasó la meta, ya hay Foto, pasó la hora del reto), también van a la mochila aunque haya
--      un espacio libre
--   3  ponerla desde la mochila: necesita un espacio libre; no se pone si hoy ya hay Foto o si el local ya pasó la meta;
--      puesta vale hoy y ya no se saca ni se vende; guardada, sí se vende
--   4  el Control de consola guardado: la retada se entera cuando se pone (hasta la hora límite) y el reto cuenta desde ahí
--   5  con la mochila también llena, o sin drops (sin mochila), no se compran (como antes)
--   6  lo que ve la tablet: la mochila los cuenta y los deja poner; el Control dice a quién reta
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
grant usage on schema prueba to anon, authenticated;
grant execute on all functions in schema prueba to anon, authenticated;
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
update public.pos_orders set status = 'anulada' where status = 'abierta';
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Kira FM', 'Maid', false, extensions.crypt('9811', extensions.gen_salt('bf'))),
  ('Mina FM', 'Maid', false, extensions.crypt('9812', extensions.gen_salt('bf'))),
  ('Tao FM', 'Maid', false, extensions.crypt('9813', extensions.gen_salt('bf'))),
  ('Rui FM', 'Maid', false, extensions.crypt('9814', extensions.gen_salt('bf'))),
  ('Lia FM', 'Maid', false, extensions.crypt('9816', extensions.gen_salt('bf'))),
  ('Caja FM', 'Caja', true, extensions.crypt('9815', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Kira FM') kira, (select id from public.employees where name = 'Mina FM') mina,
       (select id from public.employees where name = 'Tao FM') tao, (select id from public.employees where name = 'Rui FM') rui,
       (select id from public.employees where name = 'Lia FM') lia, (select id from public.employees where name = 'Caja FM') caja, public.mis_hoy() hoy \gset
insert into public.pos_sessions (opened_by) select :caja where not exists (select 1 from public.pos_sessions where status = 'abierta');
insert into public.mis_puntos (employee_id, delta, motivo) select e, 300, 'prueba' from unnest(array[:kira, :mina, :tao, :rui, :lia]::bigint[]) e;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
-- Los drops prendidos con una mochila de 3 espacios; la máquina con todo a la venta, 1 espacio de potenciador y sin hora límite
insert into public.pos_kv (key, value) values ('drops', '{"activo": true, "mochila": {"base": 3, "por_nivel": 0}, "fichas": {"chance": 0}}'::jsonb)
on conflict (key) do update set value = excluded.value;
insert into public.pos_kv (key, value) values ('misiones', '{}'::jsonb) on conflict (key) do nothing;
update public.pos_kv set value = (value - 'sin_mesas') || '{"comodines": {"vitrina": 0, "duelo_hasta": 24, "desbloqueo": false, "activos": 1}}'::jsonb
where key = 'misiones';
-- Sin meta del día (la de verdad sale de las ventas de las semanas anteriores)
create or replace function public.meta_dia(p_dia date default null) returns jsonb language sql stable as $$ select '{"meta": null}'::jsonb $$;
create function pg_temp.a_las(p_dia date, p_hora int) returns timestamptz language sql immutable as $$
  select (p_dia + make_time(p_hora, 0, 0)) at time zone 'America/Caracas' $$;
-- Un pedido cobrado de una maid (cada plato a Ref 5)
create function pg_temp.pedido(p_emp bigint, p_cuando timestamptz, p_platos text[]) returns bigint
language plpgsql as $$
declare oid bigint; d text;
begin
  insert into public.pos_orders (kind, label, status, opened_by, opened_at, closed_by, closed_at)
  values ('mesa', 'Prueba', 'cobrada', p_emp, p_cuando - interval '25 minutes', p_emp, p_cuando) returning id into oid;
  foreach d in array p_platos loop
    insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status, created_by, created_at, sent_at)
    select oid, x.id, x.name, 1, 5, 'enviado', p_emp, p_cuando - interval '24 minutes', p_cuando - interval '22 minutes'
    from public.dishes x where x.name = d;
  end loop;
  return oid;
end $$;
-- Un Gato de la suerte puesto en su único espacio (Kira, Tao y Rui los tienen llenos; Mina, libre)
create function pg_temp.gato(p_emp bigint) returns bigint language sql as $$
  insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta, fuera, datos)
  values (p_emp, 32, 'drp_suerte', 0, public.mis_hoy(), public.com_sin_fin(), false, '{}') returning id $$;
select pg_temp.gato(:kira) gkira, pg_temp.gato(:tao) gtao, pg_temp.gato(:rui) grui \gset

-- 1) Con los espacios llenos y lugar en la mochila, se compran y quedan guardados
select prueba.ok(public.com_bloqueo(:kira, :'hoy', 21, 0) is null and public.com_bloqueo(:rui, :'hoy', 23, 0) is null,
  '1: con los espacios llenos y lugar en la mochila, la Foto de equipo y el Control de consola se pueden comprar');
set role authenticated;
select public.com_comprar(:kira, '9811', 21) f1 \gset
select public.com_comprar(:tao, '9813', 21) f2 \gset
reset role;
select (:'f1'::jsonb ->> 'id')::bigint fkira, (:'f2'::jsonb ->> 'id')::bigint ftao \gset
select prueba.ok((:'f1'::jsonb ->> 'guardado')::boolean
  and :'f1'::jsonb ->> 'mensaje' = 'Quedó en tu mochila: el día que la pongas en su espacio de potenciador, si el local pasa la meta por 10 %, todas ganan +1'
  and (select fuera and hasta = public.com_sin_fin() and not usado from public.com_compras where id = :fkira)
  and public.mis_saldo(:kira) = 299 and public.drp_pilas(:kira) = 1 and public.com_ocupados(:kira, :'hoy') = 1,
  '1: la Foto queda en la mochila sin vencer (ocupa 1 espacio de la mochila), se cobra y el Gato sigue puesto');
select prueba.ok(public.com_bloqueo(:kira, :'hoy', 21, 0) = 'activo',
  '1: con una Foto guardada no se compra otra (una de cada una, como los demás)');

-- 2) La guardada no es la Foto de hoy: Mina (con su espacio libre) la compra y queda puesta; la meta no paga la guardada
select prueba.ok(public.com_estado(:kira, :'hoy', 0) -> 'bandera' = 'null'::jsonb and public.com_bloqueo(:mina, :'hoy', 21, 0) is null,
  '2: guardada no cuenta como la Foto de hoy: otra compañera todavía puede comprarla');
create or replace function public.meta_dia(p_dia date default null) returns jsonb language sql stable as $$ select '{"meta": 10, "vendido": 500}'::jsonb $$;
select public.com_bandera(e, :'hoy') from unnest(array[:kira, :tao]::bigint[]) e;
select prueba.ok(not exists (select 1 from public.mis_puntos where motivo = 'bandera' and employee_id in (:kira, :tao)),
  '2: aunque el local pase la meta, la Foto guardada no paga');
-- Con la meta ya pasada por 10 %, la Foto no se pone hoy: Lia (con su espacio libre) la compra igual y va a la mochila
select prueba.ok(public.com_bloqueo(:lia, :'hoy', 21, 0) is null, '2: con la meta ya pasada y lugar en la mochila, la Foto se compra igual');
set role authenticated;
select public.com_comprar(:lia, '9816', 21) f3 \gset
reset role;
select prueba.ok((:'f3'::jsonb ->> 'guardado')::boolean
  and :'f3'::jsonb ->> 'mensaje' = 'Hoy el local ya pasó la meta por 10 %: tu Foto de equipo quedó en tu mochila para ponerla otro día'
  and public.com_ocupados(:lia, :'hoy') = 0 and public.com_estado(:lia, :'hoy', 0) -> 'bandera' = 'null'::jsonb,
  '2: con la meta ya pasada, la Foto va a la mochila aunque haya un espacio libre (hoy saldría gratis)');

-- 3) Ponerla desde la mochila
set role authenticated;
select prueba.falla(format('select public.drp_bolso_mover(%s, %L, %s, true)', :kira, '9811', :fkira),
  'tus espacios de potenciador están llenos', '3: con los espacios llenos no se pone');
select public.drp_bolso_mover(:kira, '9811', :gkira, false) is not null;
select prueba.falla(format('select public.drp_bolso_mover(%s, %L, %s, true)', :kira, '9811', :fkira),
  'el local ya pasó la meta de hoy por 10 %: ponla otro día', '3: si el local ya pasó la meta por 10 %, la Foto no se pone (saldría gratis)');
reset role;
create or replace function public.meta_dia(p_dia date default null) returns jsonb language sql stable as $$ select '{"meta": null}'::jsonb $$;
set role authenticated;
select public.drp_bolso_mover(:kira, '9811', :fkira, true) p1 \gset
reset role;
select prueba.ok(:'p1'::jsonb ->> 'mensaje' = 'Foto de equipo puesta: si hoy el local pasa la meta por 10 %, todas ganan +1'
  and not (:'p1'::jsonb ->> 'fuera')::boolean
  and (select not fuera and desde = :'hoy'::date and hasta = :'hoy'::date from public.com_compras where id = :fkira)
  and public.com_ocupados(:kira, :'hoy') = 1
  and (public.com_estado(:kira, :'hoy', 0) -> 'bandera' ->> 'mia')::boolean
  and public.com_estado(:mina, :'hoy', 0) -> 'bandera' ->> 'de' = 'Kira',
  '3: puesta, vale hoy (desde y hasta hoy) y todas la ven como la Foto de equipo de hoy');
select prueba.ok(public.com_bloqueo(:mina, :'hoy', 21, 0) is null, '3: con la Foto de hoy puesta, Mina igual puede comprar una (para otro día)');
set role authenticated;
select public.com_comprar(:mina, '9812', 21) f4 \gset
reset role;
select prueba.ok((:'f4'::jsonb ->> 'guardado')::boolean
  and :'f4'::jsonb ->> 'mensaje' = 'Hoy ya hay Foto de equipo: la tuya quedó en tu mochila para ponerla otro día'
  and public.com_ocupados(:mina, :'hoy') = 0 and public.com_estado(:mina, :'hoy', 0) -> 'bandera' ->> 'de' = 'Kira',
  '3: con la Foto de hoy puesta, la de Mina va a la mochila aunque tenga su espacio libre; la de hoy sigue siendo la de Kira');
set role authenticated;
select prueba.falla(format('select public.drp_bolso_mover(%s, %L, %s, false)', :kira, '9811', :fkira),
  'ese potenciador no se saca de su espacio', '3: puesta, ya no se saca');
select prueba.falla(format('select public.drp_vender_objeto(%s, %L, %s)', :kira, '9811', :fkira),
  'ese potenciador no se vende', '3: puesta, tampoco se vende');
select public.drp_bolso_mover(:tao, '9813', :gtao, false) is not null;
select prueba.falla(format('select public.drp_bolso_mover(%s, %L, %s, true)', :tao, '9813', :ftao),
  'hoy ya hay foto de equipo', '3: si hoy ya hay Foto de equipo puesta, la guardada se pone otro día');
select public.drp_vender_objeto(:tao, '9813', :ftao) v1 \gset
reset role;
select prueba.ok((:'v1'::jsonb ->> 'ganados')::int = 1 and public.mis_saldo(:tao) = 300
  and (select usado from public.com_compras where id = :ftao) and public.drp_pilas(:tao) = 1,
  '3: guardada, se vende como los demás potenciadores (a la mitad, redondeado hacia arriba)');

-- 4) El Control de consola guardado
set role authenticated;
select public.com_comprar(:rui, '9814', 23, jsonb_build_object('para', :mina)) d1 \gset
reset role;
select (:'d1'::jsonb ->> 'id')::bigint drui \gset
-- (comprado a las 11 a. m.)
update public.com_compras set at = pg_temp.a_las(:'hoy', 11) where id = :drui;
select prueba.ok((:'d1'::jsonb ->> 'guardado')::boolean
  and :'d1'::jsonb ->> 'mensaje' = 'Quedó en tu mochila: el reto con Mina empieza cuando lo pongas en su espacio de potenciador'
  and not exists (select 1 from public.com_avisos where employee_id = :mina and texto like '%te retó%')
  and jsonb_array_length(public.com_estado(:mina, :'hoy', 0) -> 'duelos') = 0,
  '4: guardado, el reto todavía no empieza: a la retada no le llega nada');
select public.com_resolver_duelos(:'hoy');
select prueba.ok((select not usado and fuera from public.com_compras where id = :drui), '4: al cerrar la caja, el reto guardado sigue esperando');
-- (con la hora límite pasada no se pone; comprado a esa hora, va a la mochila aunque haya un espacio libre)
update public.pos_kv set value = jsonb_set(value, '{comodines,duelo_hasta}', '6') where key = 'misiones';
set role authenticated;
select public.com_comprar(:mina, '9812', 23, jsonb_build_object('para', :kira)) d3 \gset
reset role;
select prueba.ok((:'d3'::jsonb ->> 'guardado')::boolean
  and :'d3'::jsonb ->> 'mensaje' = 'Hoy ya pasó la hora del reto: quedó en tu mochila. El reto con Kira empieza el día que lo pongas en su espacio de potenciador'
  and public.com_ocupados(:mina, :'hoy') = 0 and not exists (select 1 from public.com_avisos where employee_id = :kira and texto like '%te retó%'),
  '4: pasada la hora del reto, el Control de consola va a la mochila aunque haya un espacio libre (y la retada no se entera todavía)');
set role authenticated;
select public.drp_bolso_mover(:rui, '9814', :grui, false) is not null;
select prueba.falla(format('select public.drp_bolso_mover(%s, %L, %s, true)', :rui, '9814', :drui),
  'el control de consola se pone hasta las 6 a. m.: ponlo mañana', '4: pasada la hora límite, el Control de consola no se pone');
reset role;
update public.pos_kv set value = jsonb_set(value, '{comodines,duelo_hasta}', '24') where key = 'misiones';
set role authenticated;
select public.drp_bolso_mover(:rui, '9814', :drui, true) p2 \gset
reset role;
select prueba.ok(:'p2'::jsonb ->> 'mensaje' = 'Reto con Mina: si desde ahora vendes más que ella, ganas 4 tokens'
  and (select not fuera and desde = :'hoy'::date and hasta = :'hoy'::date and datos ? 'inicio' from public.com_compras where id = :drui)
  and exists (select 1 from public.com_avisos where employee_id = :mina and texto = 'Rui te retó con el Control de consola: ¡desde ahora, que gane la que más venda!')
  and (select d ->> 'con' = 'Rui' and not (d ->> 'reta')::boolean from jsonb_array_elements(public.com_estado(:mina, :'hoy', 0) -> 'duelos') d),
  '4: puesto, el reto empieza y a la retada le llega el aviso');
-- El reto cuenta desde que se puso (aquí, a las 4 p. m.): lo que Mina vendió a las 2 p. m. no entra
update public.com_compras set datos = datos || jsonb_build_object('inicio', pg_temp.a_las(:'hoy', 16)) where id = :drui;
select pg_temp.pedido(:mina, pg_temp.a_las(:'hoy', 14), array['Teuchi']);
select public.mis_saldo(:rui) as ru0 \gset
select public.com_resolver_duelos(:'hoy');
select prueba.ok((select usado and datos ->> 'resultado' = 'no_trabajo' from public.com_compras where id = :drui) and public.mis_saldo(:rui) = :ru0 + 2,
  '4: el reto cuenta desde que se puso, no desde que se compró (Mina no vendió después: se devuelven los tokens)');

-- 5) Con la mochila también llena, o sin drops, no se compran (como antes)
insert into public.drp_cartas (employee_id, item_id, origen, visto)
select :rui, i.id, 'mesa', true from (select id from public.drp_items where tipo = 'ingrediente' order by id limit 3) i;
select pg_temp.gato(:rui) is not null;
select prueba.ok(public.com_mochila(:rui) = 'llena' and public.com_bloqueo(:rui, :'hoy', 21, 0) = 'activos' and public.com_bloqueo(:rui, :'hoy', 23, 0) = 'activos',
  '5: con la mochila y los espacios llenos, no se compran');
update public.pos_kv set value = value || '{"activo": false}'::jsonb where key = 'drops';
select prueba.ok(public.com_bloqueo(:kira, :'hoy', 23, 0) = 'activos', '5: sin drops (sin mochila), con los espacios llenos no se compran (como antes)');
update public.pos_kv set value = value || '{"activo": true}'::jsonb where key = 'drops';

-- 6) Lo que ve la tablet
set role authenticated;
select public.drp_bolso_mover(:tao, '9813', :gtao, true) is not null;
select public.com_comprar(:tao, '9813', 23, jsonb_build_object('para', :kira)) d2 \gset
select public.drp_estado(:tao, '9813') et \gset
select public.drp_estado(:kira, '9811') ek \gset
reset role;
select prueba.ok((select (o ->> 'movible')::boolean and (o ->> 'un_dia')::boolean and (o ->> 'fuera')::boolean and o ->> 'con' = 'Kira'
                  from jsonb_array_elements(:'et'::jsonb -> 'bolso' -> 'objetos') o where (o ->> 'id')::bigint = (:'d2'::jsonb ->> 'id')::bigint)
  and (select not (o ->> 'movible')::boolean and (o ->> 'un_dia')::boolean and not (o ->> 'fuera')::boolean
       from jsonb_array_elements(:'ek'::jsonb -> 'bolso' -> 'objetos') o where (o ->> 'id')::bigint = :fkira)
  and (:'et'::jsonb -> 'mochila' ->> 'usados')::int = public.drp_pilas(:tao),
  '6: en la mochila se pueden poner y el Control dice a quién reta; puesta, la Foto ya no se mueve; la mochila los cuenta');

rollback;
\echo TODAS LAS PRUEBAS DE LA FOTO DE EQUIPO Y EL CONTROL DE CONSOLA EN LA MOCHILA PASARON
