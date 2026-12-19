-- Edgar (WhatsApp, 14/12):
-- 1) La precuenta lleva el nombre de la maid que atendió la mesa (la dueña de la mesa: quien la abrió o a quien se la pasaron).
-- 2) Feria de comida: el número del 1 al 30 que se le da al cliente para ubicarlo. Queda en el pedido, no se repite entre pedidos
--    abiertos, se puede cambiar o quitar, y sale en grande en la comanda (cocina y copia de caja) y en la precuenta.
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Maid Feria Numero', 'Maid nivel 1 · Kira', false, extensions.crypt('7373', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Cajera Prueba') caja, (select id from public.employees where name = 'Mesera Prueba') mesera,
       (select id from public.employees where name = 'Maid Feria Numero') maid,
       (select id from public.dishes where jsonb_array_length(coalesce(variants, '[]'::jsonb)) = 0 and available order by id limit 1) plato,
       not exists (select 1 from public.pos_sessions where status = 'abierta') hay_que_abrir \gset
-- (dos lugares libres de la Feria y una mesa libre de otra zona)
update public.pos_orders o set status = 'anulada' from public.pos_tables t
 where t.id = o.table_id and o.status = 'abierta' and t.id in (
   (select id from public.pos_tables where active and area = 'Feria' order by position limit 2)
   union all (select id from public.pos_tables where active and area <> 'Feria' order by position limit 1));
select (select id from public.pos_tables where active and area = 'Feria' order by position limit 1) f1,
       (select id from public.pos_tables where active and area = 'Feria' order by position offset 1 limit 1) f2,
       (select id from public.pos_tables where active and area <> 'Feria' order by position limit 1) otra \gset
-- (ningún pedido abierto de antes con números)
update public.pos_orders set feria_num = null where status = 'abierta';

set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
\if :hay_que_abrir
select public.pos_cash_open(:caja, '1111', 0, 0) \g /dev/null
\endif
select public.pos_open(:maid, '7373', :f1, '') as o1 \gset
select public.pos_open(:mesera, '2222', :f2, '') as o2 \gset
select public.pos_open(:mesera, '2222', :otra, '') as o3 \gset

-- ---------------------------------------------------------------- 1) El número queda en el pedido
select public.pos_feria_num(:maid, '7373', :o1, 12) \g /dev/null
select public.pos_order(:o1) as d1, public.pos_state() -> 'orders' as ords \gset
reset role;
select prueba.ok((:'d1'::jsonb ->> 'feria_num')::int = 12
                 and exists (select 1 from jsonb_array_elements(:'ords'::jsonb) x where (x ->> 'id')::bigint = :o1 and (x ->> 'feria_num')::int = 12)
                 and exists (select 1 from public.pos_log where order_id = :o1 and action = 'feria_num' and (detail ->> 'num')::int = 12),
  'Feria: el número queda en el pedido, la tablet lo ve en el pedido y en la lista de mesas, y queda en el registro');

-- ---------------------------------------------------------------- 2) Lo que no se puede
set role authenticated;
select prueba.falla(format('select public.pos_feria_num(%s, %L, %s, 12)', :mesera, '2222', :o2), 'ya lo tiene',
  'el mismo número no se le da a dos pedidos abiertos (dice quién lo tiene)');
select prueba.falla(format('select public.pos_feria_num(%s, %L, %s, 31)', :mesera, '2222', :o2), 'del 1 al 30', 'el número va del 1 al 30 (31 no)');
select prueba.falla(format('select public.pos_feria_num(%s, %L, %s, 0)', :mesera, '2222', :o2), 'del 1 al 30', 'el número va del 1 al 30 (0 no)');
select prueba.falla(format('select public.pos_feria_num(%s, %L, %s, 5)', :mesera, '2222', :o3), 'de la Feria', 'solo los pedidos de la Feria llevan número');
reset role;

-- ---------------------------------------------------------------- 3) Cambiarlo y quitarlo
set role authenticated;
select public.pos_feria_num(:maid, '7373', :o1, 3) \g /dev/null
select public.pos_feria_num(:mesera, '2222', :o2, 12) \g /dev/null
select (public.pos_order(:o1) ->> 'feria_num')::int as n1, (public.pos_order(:o2) ->> 'feria_num')::int as n2 \gset
select public.pos_feria_num(:mesera, '2222', :o2, null) \g /dev/null
select coalesce(public.pos_order(:o2) ->> 'feria_num', 'ninguno') as n2b \gset
reset role;
select prueba.ok(:n1 = 3 and :n2 = 12 and :'n2b' = 'ninguno', 'al cambiarle el número a uno, el viejo queda libre para otro; y se puede quitar');

-- ---------------------------------------------------------------- 4) La comanda lleva el número en grande
set role authenticated;
select public.pos_add(:maid, '7373', :o1, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:maid, '7373', :o1) \g /dev/null
reset role;
select body as c1 from public.pos_print_jobs where printer = 'cocina' order by id desc limit 1 \gset
select body as k1 from public.pos_print_jobs where printer = 'caja' order by id desc limit 1 \gset
-- (Edgar, 19/12: «hay una confusión de los identificadores con los números que entregamos»: arriba va el NÚMERO del cliente y
-- la «Orden #» del sistema no sale en la Feria)
select prueba.ok(:'c1' like E'~^NÚMERO 3\n^' || public.pos_order_label(:o1) || E'\n%' and :'c1' not like '%Orden #%',
  'la comanda de cocina abre con el número del cliente en grande, después la mesa, y sin la «Orden #»');
select prueba.ok(:'k1' like E'~^NÚMERO 3\n^' || public.pos_order_label(:o1) || E'\n%' and :'k1' not like '%ORDEN #%',
  'la copia de la caja también abre con el número y no lleva la «ORDEN #»');
set role authenticated;
select public.pos_add(:maid, '7373', :o1, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:maid, '7373', :o1) \g /dev/null
reset role;
select body as c1b from public.pos_print_jobs where printer = 'cocina' order by id desc limit 1 \gset
select body as k1b from public.pos_print_jobs where printer = 'caja' order by id desc limit 1 \gset
select prueba.ok(:'c1b' like E'~^NÚMERO 3\n^' || public.pos_order_label(:o1) || E'\n^+ AGREGADO\n%' and
                 :'k1b' like E'~^NÚMERO 3\n^' || public.pos_order_label(:o1) || E'\n^+ AGREGADO\n%' and :'k1b' not like '%ORDEN #%',
  'lo que se agrega después sale con el número arriba y «+ AGREGADO», también en la de caja');
set role authenticated;
select public.pos_add(:mesera, '2222', :o3, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :o3) \g /dev/null
reset role;
select body as c3 from public.pos_print_jobs where printer = 'cocina' order by id desc limit 1 \gset
select body as k3 from public.pos_print_jobs where printer = 'caja' order by id desc limit 1 \gset
select prueba.ok(:'c3' not like '%NÚMERO%' and :'c3' like '^' || public.pos_order_label(:o3) || E'\nOrden #%',
  'la comanda de una mesa que no es de la Feria no cambia (con su «Orden #»)');
select prueba.ok(:'k3' like E'^ORDEN #%\n^' || public.pos_order_label(:o3) || E'\n%' and :'k3' not like '%NÚMERO%',
  'y su copia de caja sigue abriendo con la «ORDEN #»');

-- ---------------------------------------------------------------- 5) La precuenta: el número y la maid que atendió
set role authenticated;
select public.pos_precuenta(:mesera, '2222', :o1) \g /dev/null
reset role;
select body as p1 from public.pos_print_jobs where body like '%PRECUENTA%' order by id desc limit 1 \gset
select prueba.ok(:'p1' like E'%~^NÚMERO 3\n%' and :'p1' like E'%\n~Te atendió: Kira',
  'la precuenta de la Feria lleva el número en grande y, al final, la maid que atendió la mesa (Kira, aunque la pidió otra)');
set role authenticated;
select public.pos_precuenta(:mesera, '2222', :o3) \g /dev/null
reset role;
select body as p3 from public.pos_print_jobs where body like '%PRECUENTA%' order by id desc limit 1 \gset
select prueba.ok(:'p3' not like '%NÚMERO%' and :'p3' like E'%\n~Te atendió: ' || public.pos_emp_name(:mesera),
  'en las demás mesas la precuenta también dice quién atendió (y no lleva número)');
-- Pasar la mesa: atendió la nueva dueña
set role authenticated;
select public.pos_pasar_mesa(:maid, '7373', :o1, :mesera) \g /dev/null
select public.pos_precuenta(:mesera, '2222', :o1) \g /dev/null
reset role;
select body as p1b from public.pos_print_jobs where body like '%PRECUENTA%' order by id desc limit 1 \gset
select prueba.ok(:'p1b' like E'%\n~Te atendió: ' || public.pos_emp_name(:mesera) and :'p1b' not like '%Kira%',
  'si la mesa se pasó, la precuenta dice la maid que la tiene ahora');

-- ---------------------------------------------------------------- 6) Cerrado el pedido, el número queda libre
update public.pos_orders set status = 'anulada' where id = :o1;
set role authenticated;
select public.pos_feria_num(:mesera, '2222', :o2, 3) \g /dev/null
select (public.pos_order(:o2) ->> 'feria_num')::int as n2c \gset
reset role;
select prueba.ok(:n2c = 3, 'cuando el pedido se cierra, su número queda libre para otro cliente');
-- (y si dos tablets lo ponen a la vez, la base tampoco deja dos pedidos abiertos con el mismo número)
select prueba.falla(format('update public.pos_orders set status = %L where id = %s', 'abierta', :o1), 'pos_orders_feria_num_abierta',
  'la base no deja dos pedidos abiertos con el mismo número');

-- ---------------------------------------------------------------- 7) Permisos
select prueba.ok(has_function_privilege('authenticated', 'public.pos_feria_num(bigint, text, bigint, integer)', 'execute')
                 and not has_function_privilege('anon', 'public.pos_feria_num(bigint, text, bigint, integer)', 'execute'),
  'pos_feria_num: la tablet (con su sesión) la usa; sin sesión, no');
rollback;
\echo TODAS LAS PRUEBAS DE LA FERIA (NÚMERO) Y LA PRECUENTA PASARON
