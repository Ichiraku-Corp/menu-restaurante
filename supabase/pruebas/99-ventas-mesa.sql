-- Toda la mesa cuenta para quien la abrió (Edgar, 3/12): una mesa de Ref 10,50 donde otra compañera anotó Ref 2,50 le salía a
-- la mesera en Ref 8. Y «Pasar a otra mesera», para cuando alguien abre una mesa para otra. Todo se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Mei Mesa', 'Maid nivel 1', false, extensions.crypt('7101', extensions.gen_salt('bf'))),
  ('Nami Mesa', 'Maid nivel 1', false, extensions.crypt('7102', extensions.gen_salt('bf'))),
  ('Caja Mesa', 'Caja', true, extensions.crypt('7103', extensions.gen_salt('bf'))),
  ('Luz Mesa', 'Maid nivel 1', false, extensions.crypt('7104', extensions.gen_salt('bf')));
update public.employees set active = false, end_date = (now() at time zone 'America/Caracas')::date - 1 where name = 'Luz Mesa';
select (select id from public.employees where name = 'Mei Mesa') mei, (select id from public.employees where name = 'Nami Mesa') nami,
       (select id from public.employees where name = 'Caja Mesa') caja, (select id from public.employees where name = 'Luz Mesa') luz,
       (select id from public.dishes where name = 'Teuchi') teuchi, (select id from public.dishes where name = 'Refresco') refresco,
       (now() at time zone 'America/Caracas')::date hoy, public.mis_hoy() dia_turno,
       not exists (select 1 from public.pos_sessions where status = 'abierta') hay_que_abrir \gset
-- (las misiones y «Mis ventas» cuentan por día de turno, mis_hoy: de madrugada es el día anterior; auditoría 3/12, P5)

-- 1) Mei abre la mesa y anota un Teuchi pequeño (Ref 8); Nami le anota un refresco (Ref 2,50) en esa misma mesa
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
-- La caja abierta para cobrar (si otra prueba ya la dejó abierta, se usa esa)
\if :hay_que_abrir
select public.pos_cash_open(:caja, '7103', 0, 0);
\endif
select public.pos_open(:mei, '7101', null, 'Mesa de Mei') as o1 \gset
select public.pos_add(:mei, '7101', :o1, jsonb_build_array(jsonb_build_object('dish_id', :teuchi, 'variant', 'Peq', 'qty', 1)));
select public.pos_add(:nami, '7102', :o1, jsonb_build_array(jsonb_build_object('dish_id', :refresco, 'variant', 'Lata', 'qty', 1)));
select public.pos_send(:mei, '7101', :o1);
reset role;
select total as t1 from public.pos_totals(:o1) \gset
set role authenticated;
select public.pos_pay(:caja, '7103', :o1, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :t1, 'device', 'Caja')), 'REF', false, false);
reset role;
select prueba.ok((select coalesce(sum(monto), 0) from public.mis_items_rango(:mei, :'dia_turno', :'dia_turno')) = 10.50,
  'la mesa de Mei cuenta entera para ella: Ref 10,50, aunque Nami anotó el refresco');
select prueba.ok(not exists (select 1 from public.mis_items_rango(:nami, :'dia_turno', :'dia_turno')), 'a Nami no se le cuenta lo que anotó en la mesa de Mei');
select prueba.ok((select (x ->> 'sales')::numeric from jsonb_array_elements(public.pos_ranking(:'dia_turno', :'dia_turno')) x where (x ->> 'id')::bigint = :mei) = 10.50
  and not exists (select 1 from jsonb_array_elements(public.pos_ranking(:'dia_turno', :'dia_turno')) x where (x ->> 'id')::bigint = :nami),
  'en los Tops y en los mejores vendedores del cierre la mesa también es de Mei');

-- 2) Nami abre una mesa para la clienta de Mei y se la pasa; Mei no puede quitársela, y no se pasa a quien ya no trabaja
set role authenticated;
select public.pos_open(:nami, '7102', null, 'Mesa para Mei') as o2 \gset
select public.pos_add(:nami, '7102', :o2, jsonb_build_array(jsonb_build_object('dish_id', :teuchi, 'variant', 'Gr', 'qty', 1)));
select public.pos_send(:nami, '7102', :o2);
select prueba.falla(format('select public.pos_pasar_mesa(%s, %L, %s, %s)', :mei, '7101', :o2, :mei), 'Solo quien tiene la mesa o quien cobra',
  'Mei no puede quitarle la mesa a Nami');
select prueba.falla(format('select public.pos_pasar_mesa(%s, %L, %s, %s)', :nami, '7102', :o2, :luz), 'no está en el personal',
  'no se pasa a alguien que ya no trabaja');
select prueba.falla(format('select public.pos_pasar_mesa(%s, %L, %s, %s)', :nami, '9999', :o2, :mei), 'PIN', 'con un PIN equivocado no se pasa');
select public.pos_pasar_mesa(:nami, '7102', :o2, :mei);
select public.pos_pasar_mesa(:mei, '7101', :o2, :mei);   -- a sí misma: no cambia nada
reset role;
select prueba.ok((select opened_by from public.pos_orders where id = :o2) = :mei
  and (select count(*) from public.pos_log where order_id = :o2 and action = 'pasar_mesa') = 1
  and (select detail ->> 'a' from public.pos_log where order_id = :o2 and action = 'pasar_mesa') = public.pos_emp_name(:mei),
  'Nami le pasa la mesa a Mei y queda anotado quién la pasó y a quién');

-- 3) Quien cobra también puede pasar una mesa; ya cobrada, no se pasa
set role authenticated;
select public.pos_pasar_mesa(:caja, '7103', :o2, :nami);
select public.pos_pasar_mesa(:caja, '7103', :o2, :mei);
reset role;
select total as t2 from public.pos_totals(:o2) \gset
set role authenticated;
select public.pos_pay(:caja, '7103', :o2, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :t2, 'device', 'Caja')), 'REF', false, false);
select prueba.falla(format('select public.pos_pasar_mesa(%s, %L, %s, %s)', :caja, '7103', :o2, :nami), 'ya no está abierto', 'una mesa cobrada ya no se pasa');
reset role;
select prueba.ok((select coalesce(sum(monto), 0) from public.mis_items_rango(:mei, :'dia_turno', :'dia_turno')) = 25.50
  and not exists (select 1 from public.mis_items_rango(:nami, :'dia_turno', :'dia_turno')),
  'la mesa que le pasaron cuenta para Mei (Ref 10,50 + Ref 15) y nada para Nami, que la abrió');
select prueba.ok((select count(*) from public.pos_log where order_id = :o2 and action = 'pasar_mesa') = 3, 'cada pase queda en el registro');
select prueba.ok(not has_function_privilege('anon', 'public.pos_pasar_mesa(bigint, text, bigint, bigint)', 'execute')
  and has_function_privilege('authenticated', 'public.pos_pasar_mesa(bigint, text, bigint, bigint)', 'execute'),
  'pasar una mesa se hace solo desde las tablets, con PIN');
select set_config('request.jwt.claims', '', false);
rollback;
\echo TODAS LAS PRUEBAS DE VENTAS POR MESA PASARON
