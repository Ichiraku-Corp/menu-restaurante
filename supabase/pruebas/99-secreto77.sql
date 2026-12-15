-- El Secreto 77 (Edgar, 15/12, encuesta por WhatsApp «secreto77»: «Sí, así»):
--   a  al enviar a cocina, si la cuenta de la mesa queda justo en $77,00 (con el servicio), la dueña de la mesa gana 1 ficha
--      de póker al azar (roja, negra o amarilla) en su mochila; su tablet la anuncia como «secreto 77» con la mesa
--   b  una sola vez por mesa: otro envío con la cuenta en 77 (después de anular un plato) no da otra ficha
--   c  cuenta el total, con o sin servicio: una cuenta de $70 sin servicio no da nada; al llegar a $77 en otro envío, sí
--   d  no cuentan los premios de la tienda, las mesas que pasó la caja, Yummy, quien no juega ni con el juego apagado
--   e  si el secreto falla, la comanda sale igual
-- Todo en una transacción que se deshace al final (y las secuencias quedan como estaban).
\set ON_ERROR_STOP 1
\set QUIET 1
grant usage on schema prueba to anon, authenticated;
grant execute on all functions in schema prueba to anon, authenticated;
create temp table sec_antes as select format('%I.%I', schemaname, sequencename) as s, last_value, start_value
  from pg_sequences where schemaname not in ('pg_catalog', 'information_schema');
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
update public.pos_orders set status = 'anulada' where status = 'abierta';
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Mei S7', 'Maid', false, extensions.crypt('9771', extensions.gen_salt('bf'))),
  ('Nami S7', 'Maid', false, extensions.crypt('9772', extensions.gen_salt('bf'))),
  ('Caja S7', 'Caja', true, extensions.crypt('9773', extensions.gen_salt('bf'))),
  ('Chef S7', 'Cocina', false, extensions.crypt('9774', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Mei S7') mei, (select id from public.employees where name = 'Nami S7') nami,
       (select id from public.employees where name = 'Caja S7') caja, (select id from public.employees where name = 'Chef S7') chef \gset
insert into public.pos_sessions (opened_by) select :caja where not exists (select 1 from public.pos_sessions where status = 'abierta');
insert into public.pos_kv (key, value) values ('misiones', '{}'::jsonb) on conflict (key) do nothing;
delete from public.pos_kv where key = 'drops';
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
-- Una mesa abierta por p_emp en Tokio p_num con su servicio (sin platos)
create function pg_temp.mesa(p_emp bigint, p_num int, p_servicio numeric) returns bigint
language plpgsql as $$
declare oid bigint;
begin
  insert into public.pos_orders (kind, label, status, opened_by, table_id, service_pct)
  values ('mesa', 'Prueba secreto 77', 'abierta', p_emp,
          (select t.id from public.pos_tables t where t.area = 'Tokio' and t.number = p_num), p_servicio) returning id into oid;
  return oid;
end $$;
-- Un plato del menú a Ref p_precio, anotado y sin enviar
create function pg_temp.plato(p_order bigint, p_precio numeric) returns bigint
language sql as $$
  insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status, created_by)
  select p_order, d.id, d.name, 1, p_precio, 'pendiente', o.opened_by from public.dishes d join public.categories c on c.id = d.category_id
  cross join public.pos_orders o where o.id = p_order and c.name = 'Ramen' order by d.id limit 1
  returning id $$;
create function pg_temp.fichas(p_order bigint) returns int language sql as $$
  select count(*)::int from public.drp_cartas where order_id = p_order and datos ->> 'secreto' = '77' $$;

-- a) $70 + 10 % de servicio = $77,00 al enviar: la dueña gana una ficha
select pg_temp.mesa(:mei, 5, 10) as o1 \gset
select pg_temp.plato(:o1, 50), pg_temp.plato(:o1, 20);
set role authenticated;
select public.pos_enviar(:mei, '9771', :o1) as r1 \gset
reset role;
select prueba.ok((:'r1'::jsonb ->> 'n')::int = 2 and (select total from public.pos_totals(:o1)) = 77.00,
  'a: la comanda sale (2 platos) y la cuenta queda en $77,00');
select prueba.ok((select count(*) = 1 and bool_and(c.employee_id = :mei and c.item_id in ('ficha-roja', 'ficha-negra', 'ficha-amarilla')
                  and c.origen = 'especial' and c.estado = 'mochila')
                  from public.drp_cartas c where c.order_id = :o1 and c.datos ->> 'secreto' = '77'),
  'a: la dueña de la mesa gana 1 ficha de póker al azar en su mochila');
select prueba.ok((select count(*) = 1 from jsonb_array_elements(public.drp_tablet(:mei) -> 'nuevos') x
                  where x ->> 'secreto' = '77' and x ->> 'mesa' = 'Tokio 5' and x ->> 'tipo' = 'ficha' and x ->> 'origen' = 'especial'),
  'a: su tablet la anuncia como «secreto 77» con la mesa');

-- b) Una sola vez por mesa
select pg_temp.plato(:o1, 10) as p10 \gset
set role authenticated;
select public.pos_enviar(:mei, '9771', :o1) is not null as e2 \gset
select public.pos_void(:mei, '9771', :p10, 'Prueba: se anula') is not null as v2 \gset
reset role;
select pg_temp.plato(:o1, 0);
set role authenticated;
select public.pos_enviar(:mei, '9771', :o1) as r3 \gset
reset role;
select prueba.ok((:'r3'::jsonb ->> 'n')::int = 1 and (select total from public.pos_totals(:o1)) = 77.00 and pg_temp.fichas(:o1) = 1,
  'b: con la cuenta otra vez en $77,00 (se anuló un plato y salió otro envío) no da otra ficha');

-- c) Cuenta el total: $70 sin servicio no da nada; al llegar a $77 en otro envío, sí
select pg_temp.mesa(:nami, 6, 0) as o2 \gset
select pg_temp.plato(:o2, 70);
set role authenticated;
select public.pos_enviar(:nami, '9772', :o2) is not null as e4 \gset
reset role;
select prueba.ok(pg_temp.fichas(:o2) = 0, 'c: una cuenta de $70 (sin servicio) no da ficha');
select pg_temp.plato(:o2, 7);
set role authenticated;
select public.pos_enviar(:nami, '9772', :o2) is not null as e5 \gset
reset role;
select prueba.ok(pg_temp.fichas(:o2) = 1 and (select employee_id from public.drp_cartas where order_id = :o2 and datos ->> 'secreto' = '77') = :nami,
  'c: al llegar a $77,00 en otro envío, gana la ficha');

-- d) No cuentan: premio de la tienda, mesa que pasó la caja, Yummy, quien no juega, juego apagado
select pg_temp.mesa(:mei, 7, 10) as o3 \gset
update public.pos_orders set premio = true where id = :o3;
select pg_temp.mesa(:mei, 8, 10) as o4 \gset
update public.pos_orders set sin_juego = true where id = :o4;
select pg_temp.mesa(:mei, 9, 10) as o5 \gset
update public.pos_orders set channel = 'yummy' where id = :o5;
select pg_temp.mesa(:chef, 10, 10) as o6 \gset
select pg_temp.plato(o, 70) from unnest(array[:o3, :o4, :o5, :o6]::bigint[]) o;
set role authenticated;
select public.pos_enviar(:mei, '9771', :o3) is not null as e6, public.pos_enviar(:mei, '9771', :o4) is not null as e7,
       public.pos_enviar(:mei, '9771', :o5) is not null as e8, public.pos_enviar(:chef, '9774', :o6) is not null as e9 \gset
reset role;
select prueba.ok((select bool_and((select total from public.pos_totals(o)) = 77.00 and pg_temp.fichas(o) = 0)
                  from unnest(array[:o3, :o4, :o5, :o6]::bigint[]) o),
  'd: en $77,00, no dan ficha el premio de la tienda, la mesa que pasó la caja, Yummy ni la mesa de quien no juega');
insert into public.pos_kv (key, value) values ('drops', '{"activo": false}'::jsonb);
select pg_temp.mesa(:mei, 11, 10) as o7 \gset
select pg_temp.plato(:o7, 70);
set role authenticated;
select public.pos_enviar(:mei, '9771', :o7) is not null as e10 \gset
reset role;
select prueba.ok(pg_temp.fichas(:o7) = 0, 'd: con el juego apagado no hay secreto');
delete from public.pos_kv where key = 'drops';

-- e) Si el secreto falla, la comanda sale igual
alter function public.drp_secreto77(bigint) rename to drp_secreto77_prueba;
select pg_temp.mesa(:mei, 12, 10) as o8 \gset
select pg_temp.plato(:o8, 70);
set role authenticated;
select public.pos_enviar(:mei, '9771', :o8) as r11 \gset
reset role;
alter function public.drp_secreto77_prueba(bigint) rename to drp_secreto77;
select prueba.ok((:'r11'::jsonb ->> 'n')::int = 1 and pg_temp.fichas(:o8) = 0
  and (select count(*) from public.pos_items where order_id = :o8 and status = 'enviado') = 1
  and exists (select 1 from public.pos_print_jobs j where j.printer = 'cocina' and j.items @> (select array_agg(id) from public.pos_items where order_id = :o8)),
  'e: si el secreto falla, la comanda sale igual (se imprime y queda enviada)');

-- (sin permiso desde afuera)
set role authenticated;
select prueba.ok(not has_function_privilege('public.drp_secreto77(bigint)', 'execute'), 'la tablet no puede llamar al secreto directo');
reset role;
rollback;
select count(setval(s::regclass, coalesce(last_value, start_value), last_value is not null)) as n from sec_antes \gset sec_
drop table sec_antes;
