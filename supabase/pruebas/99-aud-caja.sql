-- Auditoría del 30/11, hallazgos de caja (K1 a K12) que Edgar aprobó: lo que se arregla en la base.
-- Cada bloque va en una transacción que se deshace al final: no deja pedidos ni turnos que estorben a las demás pruebas.
-- (K6 y K12 son solo de la tablet: pruebas-navegador/aud-caja.js.)
\set ON_ERROR_STOP 1
\set QUIET 1
select (select id from public.employees where name = 'Cajera Prueba') caja, (select id from public.employees where name = 'Mesera Prueba') mesera,
       (select id from public.dishes where jsonb_array_length(coalesce(variants, '[]'::jsonb)) = 0 and available order by id limit 1) plato,
       (now() at time zone 'America/Caracas')::date hoy \gset

-- ==== K1 · «A cuenta» y Yummy no pueden pasar de lo que falta por cobrar
begin;
update public.pos_orders set status = 'anulada', closed_at = coalesce(closed_at, now()) where status = 'abierta';
update public.pos_sessions set status = 'cerrada', closed_at = now() where status = 'abierta';
update public.employees set tab_limit = 1000 where id = :mesera;
select public.pos_tab_balance(:mesera) as deuda0 \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:caja, '1111', 50, 0) as ses \gset
select public.pos_open(:mesera, '2222', null, 'K1 cuenta') as o1 \gset
select public.pos_add(:mesera, '2222', :o1, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :o1) \g /dev/null
select (public.pos_order(:o1) -> 'totals' ->> 'total')::numeric as t1 \gset
select prueba.falla(format('select public.pos_pay(%s, %L, %s, %L, %L)', :caja, '1111', :o1,
  jsonb_build_array(jsonb_build_object('method', 'cuenta', 'amount', :t1 + 20, 'tab_employee_id', :mesera, 'device', 'Caja')), 'REF'),
  'no pueden pasar de lo que falta', 'K1: «A cuenta» por Ref 20 más de lo que falta no se anota (antes salían $20 de la gaveta como vuelto)');
select public.pos_open_delivery(:mesera, '2222', 'Kai', '', '', 0, 'yummy') as oy \gset
select public.pos_add(:mesera, '2222', :oy, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :oy) \g /dev/null
select (public.pos_order(:oy) -> 'totals' ->> 'total')::numeric as ty \gset
select prueba.falla(format('select public.pos_pay(%s, %L, %s, %L, %L)', :caja, '1111', :oy,
  jsonb_build_array(jsonb_build_object('method', 'yummy', 'amount', :ty + 50, 'device', 'Caja')), 'REF'),
  'no pueden pasar de lo que falta', 'K1: Yummy tampoco pasa de lo que falta (no tenía tope)');
reset role;
select prueba.ok(not exists (select 1 from public.pos_payments where session_id = :ses and reference = 'vuelto') and public.pos_tab_balance(:mesera) = :deuda0,
  'K1: no salió ningún vuelto de la gaveta ni cambió la deuda de la compañera');
set role authenticated;
-- Lo justo sí, y si además paga en efectivo, el vuelto sale de ese efectivo
select public.pos_pay(:caja, '1111', :oy, jsonb_build_array(jsonb_build_object('method', 'yummy', 'amount', :ty, 'device', 'Caja')), 'REF') ->> 'closed' as cy \gset
select public.pos_pay(:caja, '1111', :o1, jsonb_build_array(jsonb_build_object('method', 'cuenta', 'amount', :t1, 'tab_employee_id', :mesera, 'device', 'Caja'),
                                                            jsonb_build_object('method', 'efectivo_usd', 'amount', 5, 'device', 'Caja')), 'REF') -> 'change' as ch1 \gset
reset role;
select prueba.ok(:'cy'::boolean and (:'ch1'::jsonb ->> 'amount')::numeric = 5
                 and (select sum(amount) from public.pos_payments where order_id = :o1 and method = 'efectivo_usd') = 0,
  'K1: Yummy por lo que falta cierra la cuenta; «A cuenta» por lo que falta más $5 en efectivo da $5 de vuelto (sale de ese efectivo)');
-- Cuenta dividida: el tope es lo que le falta a esa persona
set role authenticated;
select public.pos_open(:mesera, '2222', null, 'K1 dividida') as o2 \gset
select public.pos_add(:mesera, '2222', :o2, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 2))) \g /dev/null
select public.pos_send(:mesera, '2222', :o2) \g /dev/null
select (public.pos_order(:o2) -> 'items' -> 0 ->> 'id') as i2 \gset
select public.pos_set_split(:caja, '1111', :o2, jsonb_build_object('n', 2, 'units', jsonb_build_object(:'i2', '[1, 2]'::jsonb))) \g /dev/null
select (select (x ->> 'total')::numeric from jsonb_array_elements(public.pos_order(:o2) -> 'split_totals') x where (x ->> 'person')::int = 1) as p1 \gset
select prueba.falla(format('select public.pos_pay(%s, %L, %s, %L, %L, true)', :caja, '1111', :o2,
  jsonb_build_array(jsonb_build_object('method', 'cuenta', 'amount', :p1 + 3, 'person', 1, 'tab_employee_id', :mesera, 'device', 'Caja')), 'REF'),
  'no pueden pasar de lo que falta', 'K1: en una cuenta dividida, «A cuenta» no pasa de lo que le falta a esa persona');
reset role;
rollback;

\echo 'TODAS LAS PRUEBAS DE LA AUDITORÍA DE CAJA PASARON'
