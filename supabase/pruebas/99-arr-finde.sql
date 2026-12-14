-- Arreglos de la auditoría del fin de semana (3/12 en la noche, antes del 4–6/12). Todo en una transacción que se deshace.
--   F1 un plato agotado un rato no sale de «la carta» de los logros («Maratón de ramen», «Carta completa»…): se cuentan los
--      disponibles y los que se vendieron en los últimos 14 días
--   F2 «Mano amiga» (mesas de compañeras) no cuenta una mesa que fue suya y se pasó, ni una que pasó ella
--   F3 abrir y cerrar una caja vacía no cuenta para los logros de caja («Diez cierres», «Caja zen»…)
--   F4 mis_estado no espera el candado de las misiones de una maid: si otra llamada la está revisando, se salta la revisión
--      (el sábado 5/12, 14 entradas seguidas de una misma persona hicieron fila y la base las cortó a los 8 s). La espera
--      de verdad, con dos conexiones, se probó aparte (sin arreglo: cortada; con arreglo: 0,19 s); aquí se comprueba que
--      mis_estado pide no esperar.
--   F5 el tope de «A cuenta» cuenta solo las comidas (Edgar, 5/12): un adelanto de sueldo no le quita espacio. Lo que abona en
--      caja baja primero sus comidas; lo que se le descuenta del bono o de la quincena cubre primero sus adelantos (F5b)
--   F6 los Tops (día, semana y mes; líder del cierre; resumen semanal; liquidación) cuentan con la regla de «Mis ventas» y las
--      misiones (Edgar, 5/12): sin las comidas del personal «a cuenta» ni Yummy
--   F7 el PIN se guarda con bcrypt costo 4 (las tablets lo revisan en cada llamada; con costo 8 eran ~20 ms de servidor cada
--      vez): los nuevos así, y los de costo 8 se vuelven a guardar al acertar, sin anotarse como «PIN cambiado»
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Mei Finde', 'Maid', false, extensions.crypt('7101', extensions.gen_salt('bf'))),
  ('Nami Finde', 'Maid', true, extensions.crypt('7102', extensions.gen_salt('bf'))),
  ('Sol Finde', 'Caja', true, extensions.crypt('7103', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Mei Finde') mei, (select id from public.employees where name = 'Nami Finde') nami,
       (select id from public.employees where name = 'Sol Finde') sol, public.mis_hoy() hoy,
       (select id from public.dishes where name = 'Teuchi') teuchi, (select id from public.dishes where name = 'Refresco') refresco,
       (select id from public.log_catalogo where nombre = 'Caja zen') caja_zen \gset
update public.employees set juega_misiones = true where id = :sol;
update public.pos_kv set value = value || jsonb_build_object('desde', public.mis_turno_ini(:'hoy'::date - 3)) where key = 'logros';
select (select id from public.pos_tables where area = 'Tokio' order by number limit 1) tokio1,
       (select id from public.pos_tables where area = 'Tokio' order by number offset 1 limit 1) tokio2,
       (select id from public.pos_tables where area = 'Edo' order by number limit 1) edo1 \gset

-- Una comanda cobrada a mano (sin cobro ni misiones), como en 99-logros.sql
create or replace function prueba.fi_comanda(p_emp bigint, p_at timestamptz, p_platos text[]) returns bigint
language plpgsql as $$
declare oid bigint;
begin
  insert into public.pos_orders (kind, status, opened_by, opened_at, closed_by, closed_at)
  values ('llevar', 'cobrada', p_emp, p_at - interval '30 minutes', p_emp, p_at) returning id into oid;
  insert into public.pos_items (order_id, dish_id, name, variant, qty, unit_price, status, created_by, created_at, sent_at)
  select oid, d.id, d.name, '', 1, 10, 'enviado', p_emp, p_at - interval '20 minutes', p_at - interval '20 minutes'
  from public.dishes d where d.name = any (p_platos);
  return oid;
end $$;
create or replace function prueba.fi_hora(p_dia date, p_min int default 0) returns timestamptz language sql as $$
  select public.mis_turno_ini(p_dia) + interval '10 hours' + make_interval(mins => p_min) $$;

-- F1 ---------------------------------------------------------------------------------------------------------------------
-- Hace 2 días Nami vendió 4 ramen; hoy Mei vende otros 4. Los 9 ramen de la carta están disponibles.
select prueba.fi_comanda(:nami, prueba.fi_hora(:'hoy'::date - 2), array['Rengoku', 'Teuchi', 'Tonkotsu', 'Chilly D Ace']) is null;
select prueba.fi_comanda(:mei, prueba.fi_hora(:'hoy'::date, -60), array['Hokage', 'Kakashi', 'Luffy', 'Sanji']) is null;
select prueba.ok(public.log_medir(:mei) -> '76' = '[4, 9]'::jsonb, 'F1 «Maratón de ramen» pide los 9 ramen de la carta (lleva 4)');
-- Sábado en la noche se agotan los otros 5 ramen: los 4 que se vendieron hace poco siguen en la carta; el que nadie vendió
-- en 14 días (Kisame) sale
update public.dishes set available = false where name in ('Kisame', 'Rengoku', 'Teuchi', 'Tonkotsu', 'Chilly D Ace');
select prueba.ok(public.log_medir(:mei) -> '76' = '[4, 8]'::jsonb, 'F1 con 5 ramen agotados sigue pidiendo los que se venden (8), no solo los 4 disponibles');
select public.log_revisar(:mei) is null;
select prueba.ok(not exists (select 1 from public.log_ganados where employee_id = :mei and logro_id = 76),
                 'F1 vender los 4 ramen disponibles no da «Maratón de ramen»');
update public.dishes set available = true where name in ('Kisame', 'Rengoku', 'Teuchi', 'Tonkotsu', 'Chilly D Ace');

-- F2 ---------------------------------------------------------------------------------------------------------------------
-- (una caja de hoy para cobrar: lo que otra prueba dejó abierto, quizás de otro día, se cierra dentro de esta transacción)
update public.pos_orders set status = 'anulada' where status = 'abierta';
update public.pos_sessions set status = 'cerrada', closed_at = now() - interval '1 hour' where status = 'abierta';
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) is null;
select public.pos_cash_open(:sol, '7103', 0, 0) is null;
-- (a) Mei abre una mesa, anota y se la pasa a Nami («era para ella»); Nami la cobra
select public.pos_open(:mei, '7101', :tokio1, null) as o1 \gset
select public.pos_add(:mei, '7101', :o1, jsonb_build_array(jsonb_build_object('dish_id', :teuchi, 'variant', 'Peq', 'qty', 1))) is null;
select public.pos_send(:mei, '7101', :o1) is null;
select public.pos_pasar_mesa(:mei, '7101', :o1, :nami) is null;
reset role;
select total as t1 from public.pos_totals(:o1) \gset
set role authenticated;
select public.pos_pay(:nami, '7102', :o1, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :t1, 'device', 'Caja')), 'REF', false, false) is null;
-- (b) Mei abre otra mesa y anota; la cajera se la pasa a Nami (Mei se fue); Nami la cobra
select public.pos_open(:mei, '7101', :tokio2, null) as o3 \gset
select public.pos_add(:mei, '7101', :o3, jsonb_build_array(jsonb_build_object('dish_id', :refresco, 'variant', 'Lata', 'qty', 1))) is null;
select public.pos_send(:mei, '7101', :o3) is null;
select public.pos_pasar_mesa(:sol, '7103', :o3, :nami) is null;
reset role;
select total as t3 from public.pos_totals(:o3) \gset
set role authenticated;
select public.pos_pay(:nami, '7102', :o3, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :t3, 'device', 'Caja')), 'REF', false, false) is null;
reset role;
select prueba.ok(public.log_medir(:mei) -> '21' = '[0, 10]'::jsonb, 'F2 las mesas que fueron de Mei y se pasaron no son «mesas de compañeras»');
select prueba.ok((select bool_and((detail ->> 'de_id')::bigint = :mei and (detail ->> 'a_id')::bigint = :nami) from public.pos_log
                  where action = 'pasar_mesa' and order_id in (:o1, :o3)), 'F2 el registro de «Pasar» guarda de quién a quién (ids)');
-- (c) Nami abre su mesa y Mei le ayuda anotando un refresco: esa sí cuenta
set role authenticated;
select public.pos_open(:nami, '7102', :edo1, null) as o2 \gset
select public.pos_add(:mei, '7101', :o2, jsonb_build_array(jsonb_build_object('dish_id', :refresco, 'variant', 'Lata', 'qty', 1))) is null;
select public.pos_send(:nami, '7102', :o2) is null;
reset role;
select total as t2 from public.pos_totals(:o2) \gset
set role authenticated;
select public.pos_pay(:nami, '7102', :o2, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :t2, 'device', 'Caja')), 'REF', false, false) is null;
reset role;
select prueba.ok(public.log_medir(:mei) -> '21' = '[1, 10]'::jsonb, 'F2 anotar en la mesa de una compañera sí cuenta para «Mano amiga»');

-- F3 ---------------------------------------------------------------------------------------------------------------------
-- Sin nada abierto y los logros contando desde hace un minuto: la cajera abre y cierra 5 cajas vacías
update public.pos_orders set status = 'anulada' where status = 'abierta';
update public.pos_sessions set status = 'cerrada', closed_at = now() - interval '1 hour' where status = 'abierta';
update public.pos_kv set value = value || jsonb_build_object('desde', now() - interval '1 minute') where key = 'logros';
set role authenticated;
select public.pos_cash_open(:sol, '7103', 0, 0) is null; select public.pos_cash_close(:sol, '7103', prueba.conteo(), '') is null;
select public.pos_cash_open(:sol, '7103', 0, 0) is null; select public.pos_cash_close(:sol, '7103', prueba.conteo(), '') is null;
select public.pos_cash_open(:sol, '7103', 0, 0) is null; select public.pos_cash_close(:sol, '7103', prueba.conteo(), '') is null;
select public.pos_cash_open(:sol, '7103', 0, 0) is null; select public.pos_cash_close(:sol, '7103', prueba.conteo(), '') is null;
select public.pos_cash_open(:sol, '7103', 0, 0) is null; select public.pos_cash_close(:sol, '7103', prueba.conteo(), '') is null;
reset role;
select prueba.ok(public.log_medir(:sol) -> '29' = '[0, 10]'::jsonb, 'F3 cinco cajas vacías no son cierres para los logros');
select public.log_revisar(:sol) is null;
select prueba.ok(not exists (select 1 from public.log_ganados where employee_id = :sol and logro_id = :caja_zen),
                 'F3 cajas vacías no dan «Caja zen»');
-- Una caja con un cobro sí cuenta
set role authenticated;
select public.pos_cash_open(:sol, '7103', 0, 0) is null;
select public.pos_open(:sol, '7103', null, 'Para llevar') as o4 \gset
select public.pos_add(:sol, '7103', :o4, jsonb_build_array(jsonb_build_object('dish_id', :refresco, 'variant', 'Lata', 'qty', 1))) is null;
select public.pos_send(:sol, '7103', :o4) is null;
reset role;
select total as t4 from public.pos_totals(:o4) \gset
set role authenticated;
select public.pos_pay(:sol, '7103', :o4, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :t4, 'device', 'Caja')), 'REF', false, false) is null;
select public.pos_cash_close(:sol, '7103', prueba.conteo(jsonb_build_object('efectivo_usd', :t4)), '') is null;
reset role;
select prueba.ok(public.log_medir(:sol) -> '29' = '[1, 10]'::jsonb, 'F3 una caja con cobros sí cuenta como cierre');

-- F4 ---------------------------------------------------------------------------------------------------------------------
select prueba.ok(coalesce(current_setting('ichiraku.mis_sin_espera', true), '') <> '1', 'F4 (antes de mis_estado los candados esperan)');
set role authenticated;
select (public.mis_estado(:mei, '7101') ->> 'juega') as juega \gset
reset role;
select prueba.ok(:'juega' = 'true' and current_setting('ichiraku.mis_sin_espera', true) = '1',
                 'F4 mis_estado revisa sin esperar candados (si otra llamada revisa a esa maid, se salta)');

-- F5 ---------------------------------------------------------------------------------------------------------------------
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values ('Luz Finde', 'Maid', false, extensions.crypt('7104', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Luz Finde') luz \gset
update public.employees set tab_limit = 100 where id = :luz;
-- Luz ya debe Ref 52,60 de sus comidas
insert into public.pos_tab_moves (employee_id, kind, amount_ref, note, created_by, created_at) values (:luz, 'saldo_inicial', 52.60, 'prueba', 'prueba', now() - interval '2 days');
set role authenticated;
select public.pos_cash_open(:sol, '7103', 100, 0) is null;
-- La cajera le da un adelanto de sueldo de $50 con el botón nuevo
select public.pos_cash_out(:sol, '7103', 'efectivo_usd', 50, 'x', null, :luz) is null;
reset role;
select prueba.ok(public.pos_tab_balance(:luz) = 102.60 and public.pos_tab_comidas(:luz) = 52.60,
                 'F5 después del adelanto debe Ref 102,60, pero para el tope cuentan Ref 52,60 (sus comidas)');
-- Come un Teuchi pequeño y lo carga a su cuenta: entra
set role authenticated;
select public.pos_open(:luz, '7104', null, 'Comida de Luz') as o5 \gset
select public.pos_add(:luz, '7104', :o5, jsonb_build_array(jsonb_build_object('dish_id', :teuchi, 'variant', 'Peq', 'qty', 1))) is null;
select public.pos_send(:luz, '7104', :o5) is null;
reset role;
select total as t5 from public.pos_totals(:o5) \gset
set role authenticated;
select public.pos_pay(:sol, '7103', :o5, jsonb_build_array(jsonb_build_object('method', 'cuenta', 'amount', :t5, 'tab_employee_id', :luz, 'device', 'Caja')), 'REF', false, false) is null;
select (select x from jsonb_array_elements(public.pos_tabs_list(:sol, '7103')) x where (x ->> 'id')::bigint = :luz) as fila \gset
reset role;
select prueba.ok((select status from public.pos_orders where id = :o5) = 'cobrada', 'F5 con el adelanto, su comida a cuenta entra (antes se rechazaba y trababa el cierre)');
select prueba.ok((:'fila'::jsonb ->> 'balance')::numeric = 102.60 + :t5 and (:'fila'::jsonb ->> 'comidas')::numeric = 52.60 + :t5,
                 'F5 la lista de la tablet trae lo que debe y lo que cuenta para el tope');
-- La liquidación le descuenta Ref 60 del bono: cubre primero el adelanto (50) y después Ref 10 de comidas
insert into public.pos_tab_moves (employee_id, kind, amount_ref, note, created_by) values (:luz, 'descuento_bono', -60, 'prueba', 'prueba');
select prueba.ok(public.pos_tab_comidas(:luz) = 52.60 + :t5 - 10 and public.pos_tab_balance(:luz) = public.pos_tab_comidas(:luz),
                 'F5 lo descontado cubre primero el adelanto: después solo queda deuda de comidas');
-- Un adelanto anulado no cuenta, ni su anulación
insert into public.pos_tab_moves (employee_id, kind, amount_ref, note, created_by, voided_at) values (:luz, 'adelanto', 30, 'prueba', 'prueba', now()) returning id as anulado \gset
insert into public.pos_tab_moves (employee_id, kind, amount_ref, voids_id, note, created_by) values (:luz, 'anulacion', -30, :anulado, 'prueba', 'prueba');
select prueba.ok(public.pos_tab_comidas(:luz) = 52.60 + :t5 - 10, 'F5 un adelanto anulado no cambia lo que cuenta para el tope');
-- El tope sigue frenando las comidas: con tope Ref 55, otra comida de Ref 8 ya no entra
update public.employees set tab_limit = 55 where id = :luz;
set role authenticated;
select public.pos_open(:luz, '7104', null, 'Otra comida de Luz') as o6 \gset
select public.pos_add(:luz, '7104', :o6, jsonb_build_array(jsonb_build_object('dish_id', :teuchi, 'variant', 'Peq', 'qty', 1))) is null;
select public.pos_send(:luz, '7104', :o6) is null;
reset role;
select total as t6 from public.pos_totals(:o6) \gset
set role authenticated;
select prueba.falla(format('select public.pos_pay(%s, %L, %s, %L::jsonb, %L, false, false)', :sol, '7103', :o6,
                           jsonb_build_array(jsonb_build_object('method', 'cuenta', 'amount', :t6, 'tab_employee_id', :luz, 'device', 'Caja')), 'REF'),
                    'llegaría a Ref', 'F5 el tope sigue frenando las comidas de más');
reset role;

-- F6 ---------------------------------------------------------------------------------------------------------------------
select coalesce((select (x ->> 'sales')::numeric from jsonb_array_elements(public.pos_ranking(:'hoy', :'hoy')) x where (x ->> 'id')::bigint = :nami), 0) as s0 \gset
-- Nami: una mesa de Ref 20, una comida del personal «a cuenta» de Ref 8 y un pedido de Yummy de Ref 12, cobrados hoy
-- (a la hora del día del turno, como F1: con «hace 40 minutos», entre las 6:00 y las 6:40 de Caracas caían en el turno de ayer)
insert into public.pos_orders (label, kind, status, opened_by, opened_at, closed_by, closed_at)
values ('Mesa F6', 'mesa', 'cobrada', :nami, prueba.fi_hora(:'hoy'::date, -40), :nami, prueba.fi_hora(:'hoy'::date, -10)) returning id as f6a \gset
insert into public.pos_items (order_id, name, qty, unit_price, status, created_by) values (:f6a, 'Plato F6', 2, 10, 'enviado', :nami);
insert into public.pos_orders (label, kind, status, opened_by, opened_at, closed_by, closed_at)
values ('Comida de Luz', 'llevar', 'cobrada', :nami, prueba.fi_hora(:'hoy'::date, -40), :nami, prueba.fi_hora(:'hoy'::date, -10)) returning id as f6b \gset
insert into public.pos_items (order_id, name, qty, unit_price, status, created_by) values (:f6b, 'Comida F6', 1, 8, 'enviado', :nami);
insert into public.pos_payments (order_id, method, currency, amount, amount_ref, tab_employee_id) values (:f6b, 'cuenta', 'REF', 8, 8, :luz);
insert into public.pos_orders (label, kind, channel, status, opened_by, opened_at, closed_by, closed_at)
values ('Yummy F6', 'delivery', 'yummy', 'cobrada', :nami, prueba.fi_hora(:'hoy'::date, -40), :nami, prueba.fi_hora(:'hoy'::date, -10)) returning id as f6c \gset
insert into public.pos_items (order_id, name, qty, unit_price, status, created_by) values (:f6c, 'Yummy F6', 1, 12, 'enviado', :nami);
select prueba.ok((select (x ->> 'sales')::numeric from jsonb_array_elements(public.pos_ranking(:'hoy', :'hoy')) x where (x ->> 'id')::bigint = :nami) = :s0 + 20,
                 'F6 en los Tops a Nami le suma la mesa (Ref 20), no la comida del personal «a cuenta» ni el pedido de Yummy');
select prueba.ok(not exists (select 1 from jsonb_array_elements(public.pos_ranking(:'hoy', :'hoy')) x
                             where (x ->> 'sales')::numeric <> (select round(coalesce(sum(m.monto), 0), 2) from public.mis_items_rango((x ->> 'id')::bigint, :'hoy', :'hoy') m))
                 and jsonb_array_length(public.pos_ranking(:'hoy', :'hoy')) > 0,
                 'F6 en los Tops cada una tiene lo mismo que en «Mis ventas» y las misiones');

-- F7 ---------------------------------------------------------------------------------------------------------------------
-- Una persona con el PIN guardado con costo 8 (como todas en producción hasta el 5/12)
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values ('Zoe Finde', 'Maid', false, extensions.crypt('7105', extensions.gen_salt('bf', 8)));
select (select id from public.employees where name = 'Zoe Finde') zoe \gset
select prueba.ok((select pos_pin_hash like '$2a$08$%' from public.employees where id = :zoe), 'F7 (empieza con el PIN en costo 8)');
-- (cada llamada en su propia sentencia: lo que cambia la función se ve en la sentencia siguiente)
select public.pos_pin_probar(:zoe, '9999') as r_mal \gset
select prueba.ok(:'r_mal' = 'mal' and (select pos_pin_hash like '$2a$08$%' from public.employees where id = :zoe), 'F7 un PIN equivocado no cambia nada');
select public.pos_pin_probar(:zoe, '7105') as r_ok \gset
select prueba.ok(:'r_ok' = 'ok' and (select pos_pin_hash like '$2a$04$%' from public.employees where id = :zoe),
                 'F7 al acertar, su PIN queda guardado en el formato rápido (costo 4)');
select prueba.ok(public.pos_pin_probar(:zoe, '7105') = 'ok' and public.pos_pin_probar(:zoe, '7106') = 'mal',
                 'F7 y sigue siendo el mismo PIN: el bueno entra y uno equivocado no');
select prueba.ok(not exists (select 1 from public.audit_log where tbl = 'employees' and row_id = :'zoe' and new_data ->> 'pos_pin' = 'PIN cambiado'),
                 'F7 la auditoría no lo anota como «PIN cambiado»');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) is null;
select public.pos_pin_login('7105', false) as login \gset
reset role;
select prueba.ok((:'login'::jsonb ->> 'ok')::boolean and (:'login'::jsonb ->> 'id')::bigint = :zoe, 'F7 entrar solo con el PIN sigue funcionando');
select prueba.ok((select prosrc like '%gen_salt(''bf'', 4)%' from pg_proc where oid = 'public.pos_set_pin(bigint, text)'::regprocedure),
                 'F7 los PIN nuevos se guardan con costo 4');

-- F5b (revisión de Fable, 5/12): qué paga qué en el tope de «A cuenta»
insert into public.employees (name, job_title, pos_can_charge) values ('Rin Finde', 'Maid', false);
select (select id from public.employees where name = 'Rin Finde') rin \gset
insert into public.pos_tab_moves (employee_id, kind, amount_ref, order_id, note, created_by, created_at) values
  (:rin, 'saldo_inicial', 52.60, null, 'prueba', 'prueba', now() - interval '60 minutes'),
  (:rin, 'adelanto', 50, null, 'prueba', 'prueba', now() - interval '50 minutes'),
  (:rin, 'consumo', 40, :o5, 'prueba', 'prueba', now() - interval '40 minutes'),
  (:rin, 'ajuste', -40, :o5, 'Devolución', 'prueba', now() - interval '35 minutes');
select prueba.ok(public.pos_tab_comidas(:rin) = 52.60 and public.pos_tab_balance(:rin) = 102.60,
                 'F5b la devolución de una comida a cuenta baja sus comidas, no su adelanto');
insert into public.pos_tab_moves (employee_id, kind, amount_ref, note, created_by, created_at) values (:rin, 'abono', -30, 'prueba', 'prueba', now() - interval '30 minutes');
select prueba.ok(public.pos_tab_comidas(:rin) = 22.60 and public.pos_tab_balance(:rin) = 72.60,
                 'F5b lo que abona en caja baja primero sus comidas (abonar le libera el tope)');
insert into public.pos_tab_moves (employee_id, kind, amount_ref, period, note, created_by, created_at) values (:rin, 'descuento_nomina', -60, date '2026-12-01', 'prueba', 'prueba', now() - interval '20 minutes');
select prueba.ok(public.pos_tab_comidas(:rin) = 12.60 and public.pos_tab_balance(:rin) = 12.60,
                 'F5b lo que se le descuenta de la quincena cubre primero el adelanto (50) y después sus comidas (10)');
insert into public.pos_tab_moves (employee_id, kind, amount_ref, period, note, created_by, created_at) values (:rin, 'no_alcanzo', 50, date '2026-12-01', 'prueba', 'prueba', now() - interval '10 minutes');
select prueba.ok(public.pos_tab_comidas(:rin) = 12.60 and public.pos_tab_balance(:rin) = 62.60,
                 'F5b lo que no alcanzó en la quincena vuelve primero al adelanto que esa quincena le había descontado');
insert into public.pos_tab_moves (employee_id, kind, amount_ref, note, created_by, created_at) values (:rin, 'abono', -70, 'prueba', 'prueba', now() - interval '5 minutes');
select prueba.ok(public.pos_tab_comidas(:rin) = -7.40 and public.pos_tab_balance(:rin) = -7.40,
                 'F5b un abono que pasa lo que debe cubre comidas, después el adelanto, y lo demás queda a su favor');

-- F5c (segunda revisión de Fable): lo que no alcanzó vuelve a los adelantos solo si los descontó esa misma quincena
insert into public.employees (name, job_title, pos_can_charge) values ('Kai Finde', 'Maid', false);
select (select id from public.employees where name = 'Kai Finde') kai \gset
insert into public.pos_tab_moves (employee_id, kind, amount_ref, period, note, created_by, created_at) values
  (:kai, 'adelanto', 50, null, 'prueba', 'prueba', now() - interval '60 minutes'),
  (:kai, 'descuento_nomina', -50, date '2026-11-16', 'prueba', 'prueba', now() - interval '50 minutes'),
  (:kai, 'consumo', 30, null, 'prueba', 'prueba', now() - interval '40 minutes'),
  (:kai, 'descuento_nomina', -30, date '2026-12-01', 'prueba', 'prueba', now() - interval '30 minutes'),
  (:kai, 'no_alcanzo', 30, date '2026-12-01', 'prueba', 'prueba', now() - interval '20 minutes');
select prueba.ok(public.pos_tab_comidas(:kai) = 30 and public.pos_tab_balance(:kai) = 30,
                 'F5c lo que no alcanzó en una quincena que no descontó adelantos vuelve a las comidas (el adelanto ya se pagó antes)');

-- F7b (segunda revisión de Fable): volver a guardar el mismo PIN no borra la copia para entrar sin internet de las tablets
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values ('Sol Copia', 'Maid', false, extensions.crypt('7107', extensions.gen_salt('bf', 8)));
select (select id from public.employees where name = 'Sol Copia') solc \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) is null;
select pin_v as v0 from public.pos_staff() where id = :solc \gset
reset role;
select public.pos_pin_probar(:solc, '7107') as r7 \gset
set role authenticated;
select pin_v as v1 from public.pos_staff() where id = :solc \gset
reset role;
select prueba.ok(:'r7' = 'ok' and (select pos_pin_hash like '$2a$04$%' from public.employees where id = :solc) and :'v0' = :'v1',
                 'F7b al volver a guardar el mismo PIN en el formato rápido, la versión que ven las tablets no cambia');
select set_config('request.jwt.claims', '{"role":"service_role"}', false) is null;
select public.pos_set_pin(:solc, '7108');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) is null;
select pin_v as v2 from public.pos_staff() where id = :solc \gset
reset role;
select prueba.ok(:'v2' <> :'v1' and (select new_data ->> 'pos_pin' from public.audit_log where tbl = 'employees' and row_id = :'solc' order by id desc limit 1) = 'PIN cambiado'
                 and not exists (select 1 from public.audit_log where tbl = 'employees' and row_id = :'solc' and (new_data ? 'pos_pin_v' or old_data ? 'pos_pin_v')),
                 'F7b un PIN nuevo sí cambia la versión y se anota «PIN cambiado» (sin la versión en la auditoría)');
select set_config('request.jwt.claims', '', false) is null;
rollback;
