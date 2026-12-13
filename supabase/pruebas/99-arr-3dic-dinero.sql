-- Arreglos de la auditoría del 3/12 · DINERO (docs/auditoria-3-12-dinero.md, aprobados por Edgar): cada bloque arma su caso
-- dentro de una transacción que se deshace (begin … rollback) y, ya fuera de ella, afirma lo correcto con prueba.ok.
-- Correr sola: PGTZ=UTC psql -d <base con todo instalado> -f supabase/pruebas/99-arr-3dic-dinero.sql
\set ON_ERROR_STOP 1
\set QUIET 1

create schema if not exists prueba;
create or replace function prueba.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'FALLÓ: %', msg; end if;
  raise notice 'ok: %', msg;
end $$;
-- Deja la base sin caja ni pedidos abiertos de otras pruebas (solo dentro de la transacción del bloque) y crea a Mei (sala) y a
-- Sol (caja) con PIN, la tasa de hoy en 100 Bs/€ y el servicio en 10 %. Devuelve los ids que usan los bloques.
create or replace function prueba.d3_preparar() returns jsonb language plpgsql as $$
declare r jsonb;
begin
  update public.pos_orders set status = 'anulada' where status = 'abierta';
  update public.pos_sessions set status = 'cerrada', closed_at = now() where status = 'abierta';
  insert into public.staff (email, role) values ('tablet@prueba.test', 'sala'), ('puente@prueba.test', 'impresora'), ('dueno@prueba.test', 'dueño') on conflict do nothing;
  insert into public.gestion_settings (id) values (1) on conflict do nothing;
  update public.gestion_settings set service_pct = 10, alert_emails = 'alertas@prueba.test', report_emails = 'cierre@prueba.test', alert_cash_diff = 5;
  insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
    ('Mei Arreglo', 'Maid nivel 1', false, extensions.crypt('8201', extensions.gen_salt('bf'))),
    ('Sol Arreglo', 'Caja', true, extensions.crypt('8202', extensions.gen_salt('bf')));
  insert into public.pos_rates (rate_date, eur, source) values ((now() at time zone 'America/Caracas')::date, 100, 'prueba')
    on conflict (rate_date) do update set eur = 100;
  select jsonb_build_object('mei', (select max(id) from public.employees where name = 'Mei Arreglo'), 'sol', (select max(id) from public.employees where name = 'Sol Arreglo'),
    'gyozas', (select id from public.dishes where name = 'Gyozas'), 'hokage', (select id from public.dishes where name = 'Hokage'),
    'mesa', (select id from public.pos_tables where active order by id limit 1), 'mesa2', (select id from public.pos_tables where active order by id limit 1 offset 1)) into r;
  return r;
end $$;
-- Ejecuta q y devuelve el error (null si no falló), sin abortar la transacción del bloque
create or replace function prueba.d3_intentar(q text) returns text language plpgsql as $$
begin
  execute q; return null;
exception when others then return sqlerrm;
end $$;
-- Conteo completo para cerrar la caja (el conteo es obligatorio: efectivo $, efectivo Bs, los dos puntos y pago móvil)
create or replace function prueba.d3_conteo(p jsonb default '{}'::jsonb) returns jsonb language sql as $$
  select '{"efectivo_usd": 0, "efectivo_bs": 0, "punto_juridico": 0, "punto_natural": 0, "pago_movil": 0}'::jsonb || coalesce(p, '{}'::jsonb)
$$;
grant usage on schema prueba to anon, authenticated;
grant execute on all functions in schema prueba to anon, authenticated;

-- ============================================================================ D1
-- Cuenta dividida: la persona 1 debe Ref 5,50 y paga con un billete de $20. Lo que paga se compara con lo que le falta a ella: su
-- sobrante es su vuelto (Ref 14,50, lo que le mostró la ventana) y la mesa sigue abierta mientras la persona 2 deba algo. Antes
-- la base cerraba la mesa entera (Ref 11) con un vuelto de $9 y la persona 2 ya no podía pagar su parte.
begin;
select x ->> 'mei' mei, x ->> 'sol' sol, x ->> 'gyozas' gyozas, x ->> 'mesa' mesa, x ->> 'mesa2' mesa2 from prueba.d3_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8202', 0, 0) as s1 \gset
select public.pos_open(:mei, '8201', :mesa) as o1 \gset
select public.pos_add(:mei, '8201', :o1, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8201', :o1) \g /dev/null
reset role;
select id as i1 from public.pos_items where order_id = :o1 \gset
set role authenticated;
select public.pos_set_split(:sol, '8202', :o1, jsonb_build_object('n', 2, 'units', jsonb_build_object(:'i1', '[1, 2]'::jsonb))) \g /dev/null
-- Lo que mandaba pos-cobro.js: la persona elegida y p_partial = false porque $20 cubren lo que falta de toda la mesa
select public.pos_pay(:sol, '8202', :o1, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 20, 'person', 1, 'device', 'Caja')), 'REF', false) as r1 \gset
reset role;
select (select status from public.pos_orders where id = :o1) = 'abierta' as d1_abierta,
       coalesce((:'r1'::jsonb -> 'change' ->> 'amount')::numeric, 0) = 14.50 and :'r1'::jsonb ->> 'closed' = 'false' as d1_vuelto,
       (select round(total - paid, 2) from public.pos_split(:o1) where person = 2) = 5.50 as d1_p2,
       (select round(total - paid, 2) from public.pos_split(:o1) where person = 1) = 0 as d1_p1 \gset
-- La persona 2 paga su parte con $10: recibe su vuelto (Ref 4,50) y con eso la mesa queda cobrada
set role authenticated;
select public.pos_pay(:sol, '8202', :o1, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 10, 'person', 2, 'device', 'Caja')), 'REF', false) as r2 \gset
reset role;
select (select status from public.pos_orders where id = :o1) = 'cobrada' and :'r2'::jsonb ->> 'closed' = 'true'
         and coalesce((:'r2'::jsonb -> 'change' ->> 'amount')::numeric, 0) = 4.50 as d1_cierra,
       (public.pos_cash_summary_core(:s1) -> 'methods' -> 'efectivo_usd' ->> 'amount')::numeric = 11 as d1_gaveta \gset
-- Otra mesa dividida: la persona 1 paga menos que su parte. Sin «abono» se rechaza diciendo lo que le falta a ella; como abono, sí
set role authenticated;
select public.pos_open(:mei, '8201', :mesa2) as o2 \gset
select public.pos_add(:mei, '8201', :o2, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8201', :o2) \g /dev/null
reset role;
select id as i2 from public.pos_items where order_id = :o2 \gset
set role authenticated;
select public.pos_set_split(:sol, '8202', :o2, jsonb_build_object('n', 2, 'units', jsonb_build_object(:'i2', '[1, 2]'::jsonb))) \g /dev/null
select coalesce(prueba.d3_intentar(format('select public.pos_pay(%s, %L, %s, %L, %L, false)', :sol, '8202', :o2,
  '[{"method":"efectivo_usd","amount":3,"person":1,"device":"Caja"}]', 'REF')), '') as d1_falta \gset
select public.pos_pay(:sol, '8202', :o2, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 3, 'person', 1, 'device', 'Caja')), 'REF', true) ->> 'rest' as d1_resta \gset
reset role;
rollback;
\echo D1 · vuelto de la persona 1: :r1 · persona 2: :r2 · pagar de menos: :d1_falta
select prueba.ok(:'d1_abierta'::boolean and :'d1_vuelto'::boolean and :'d1_p2'::boolean and :'d1_p1'::boolean,
  'D1: en una cuenta dividida, la persona que paga su parte con un billete grande recibe su vuelto (Ref 14,50) y la mesa sigue abierta con la persona 2 debiendo Ref 5,50');
select prueba.ok(:'d1_cierra'::boolean and :'d1_gaveta'::boolean,
  'D1: cuando paga la última persona (con su vuelto de Ref 4,50) la mesa queda cobrada y en la gaveta quedan los $11 de la cuenta');
select prueba.ok(:'d1_falta' like 'Falta por cobrar Ref 2_50 de Persona 1%' and :d1_resta = 8,
  'D1: si la persona paga menos que su parte, sin abono se dice lo que le falta a ella (Ref 2,50); como abono queda anotado');

-- ============================================================================ D2
-- Un cobro hecho sin internet en el turno 1 que la laptop sube cuando ya se cerró ese turno va al turno 1 (el que estaba abierto a
-- esa hora), con nota y alerta al dueño; nunca suma a lo esperado en la gaveta de la caja abierta (turno 2). Lo esperado del turno
-- 1 se corrige con ese cobro: explica la sobra de ese cierre. Si ya no hay caja abierta, igual se sube a su turno.
begin;
select x ->> 'mei' mei, x ->> 'sol' sol, x ->> 'gyozas' gyozas from prueba.d3_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8202', 0, 0) as s1 \gset
reset role;
update public.pos_sessions set opened_at = now() - interval '5 hours' where id = :s1;
set role authenticated;
-- Turno 1: se cortó el internet, la laptop cobró Ref 10 en efectivo y la cajera cerró contando esos $10 (la laptop no subió nada)
select public.pos_cash_close(:sol, '8202', prueba.d3_conteo('{"efectivo_usd": 10}'), 'Sobran $10: un cobro sin internet') \g /dev/null
-- Turno 2: la cajera abre con fondo 0; recién ahora la laptop sube la comanda y el cobro de hace 3 horas
select public.pos_cash_open(:sol, '8202', 0, 0) as s2 \gset
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false) \g /dev/null
select public.pos_offline_sync(jsonb_build_object('uuid', 'arr3-dinero-c1', 'at', now() - interval '3 hours', 'device', 'Caja', 'emp', :mei, 'pin', '8201',
  'order', jsonb_build_object('tmp', 'sr-arr3d1', 'kind', 'llevar', 'label', 'Rin'),
  'items', jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2)))) ->> 'order_id' as o1 \gset
select public.pos_offline_pay(jsonb_build_object('uuid', 'arr3-dinero-p1', 'at', now() - interval '3 hours', 'device', 'Caja', 'emp', :sol, 'pin', '8202',
  'order', jsonb_build_object('tmp', 'sr-arr3d1', 'label', 'Rin'), 'change_currency', 'REF', 'total', 10,
  'lines', jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 10)))) as p1 \gset
reset role;
select coalesce((public.pos_cash_summary_core(:s2) -> 'methods' -> 'efectivo_usd' ->> 'amount')::numeric, 0) = 0 as d2_gaveta,
       (select status = 'cobrada' and session_id = :s1 from public.pos_orders where id = :o1)
         and (select bool_and(session_id = :s1) from public.pos_payments where order_id = :o1) as d2_turno1,
       (select (expected ->> 'efectivo_usd')::numeric = 10 and notes like 'Sobran $10: un cobro sin internet%Cobro sin internet subido después del cierre%' from public.pos_sessions where id = :s1) as d2_esperado,
       (select data ->> 'titulo' from public.pos_reports where data ->> 'clave' = 'sinred-pago-arr3-dinero-p1') as d2_alerta,
       (select ds.total = (select coalesce(sum(t.subtotal - t.discount + t.delivery), 0) from public.pos_orders o, public.pos_totals(o.id) t
                           -- por día de turno, como las guarda la base (de madrugada el día de calendario no coincide: auditoría A6)
                           where o.status = 'cobrada' and o.closed_at >= public.pos_turno_desde(ds.sale_date) and o.closed_at < public.pos_turno_desde(ds.sale_date + 1))
          -- (el día del turno de ese cobro, no el de ahora: entre las 6 y las 9 a. m. el cobro de hace 3 horas es del día anterior)
          from public.daily_sales ds where ds.sale_date = public.pos_dia_turno((select closed_at from public.pos_orders where id = :o1))) as d2_ventas \gset
-- Ya cerrada también la caja del turno 2, llega otro cobro sin internet del turno 1: no espera a que abran otra caja
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_close(:sol, '8202', prueba.d3_conteo(), '') \g /dev/null
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false) \g /dev/null
select public.pos_offline_sync(jsonb_build_object('uuid', 'arr3-dinero-c2', 'at', now() - interval '4 hours', 'device', 'Caja', 'emp', :mei, 'pin', '8201',
  'order', jsonb_build_object('tmp', 'sr-arr3d2', 'kind', 'llevar', 'label', 'Zoe'),
  'items', jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 1)))) ->> 'order_id' as o2 \gset
select public.pos_offline_pay(jsonb_build_object('uuid', 'arr3-dinero-p2', 'at', now() - interval '4 hours', 'device', 'Caja', 'emp', :sol, 'pin', '8202',
  'order', jsonb_build_object('tmp', 'sr-arr3d2', 'label', 'Zoe'), 'change_currency', 'REF', 'total', 5,
  'lines', jsonb_build_array(jsonb_build_object('method', 'pago_movil', 'amount', 500)))) as p2 \gset
reset role;
select (select status = 'cobrada' and session_id = :s1 from public.pos_orders where id = :o2) as d2_sin_caja,
       (select (expected ->> 'pago_movil')::numeric = 500 from public.pos_sessions where id = :s1) as d2_esperado2 \gset
rollback;
\echo D2 · nota: :p1 · alerta: :d2_alerta
select prueba.ok(:'d2_gaveta'::boolean, 'D2: el efectivo de un cobro sin internet del turno anterior no se suma a lo esperado en la gaveta del turno siguiente');
select prueba.ok(:'d2_turno1'::boolean and :'d2_esperado'::boolean,
  'D2: el cobro va al turno que estaba abierto a esa hora: su esperado pasa a $10 (cuadra con lo contado) y su nota lo explica');
select prueba.ok(:'p1'::jsonb ->> 'nota' like '%turno del%' and :'d2_alerta' like '%después del cierre%',
  'D2: el cobro sin internet que llega después de cerrar su turno queda con nota y alerta al dueño');
select prueba.ok(:'d2_ventas'::boolean, 'D2: las ventas del día en Gestión lo cuentan (ningún cierre más las va a rehacer)');
select prueba.ok(:'d2_sin_caja'::boolean and :'d2_esperado2'::boolean, 'D2: si ya no hay caja abierta, el cobro del turno cerrado se sube igual a su turno');

-- ============================================================================ D3
-- Sin internet, la tablet tenía la cuenta desactualizada: creía que eran Ref 8 (el sistema dice Ref 10), el cliente pagó con $10 y
-- la tablet le dio $2 de vuelto. Al subirlo queda anotado el vuelto que dio la tablet (la caja espera $8, lo que hay en la gaveta)
-- y, como con eso falta plata, el pedido queda abierto con lo pendiente (Ref 2) y la nota lo dice. Antes no se anotaba el vuelto:
-- la caja esperaba $10 y la nota decía «no se anotó un vuelto automático».
begin;
select x ->> 'mei' mei, x ->> 'sol' sol, x ->> 'gyozas' gyozas from prueba.d3_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8202', 0, 0) as s1 \gset
select public.pos_open(:mei, '8201', null, 'Kai') as o1 \gset
select public.pos_add(:mei, '8201', :o1, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8201', :o1) \g /dev/null
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false) \g /dev/null
select public.pos_offline_pay(jsonb_build_object('uuid', 'arr3-dinero-p11', 'at', now() - interval '5 minutes', 'device', 'Caja', 'emp', :sol, 'pin', '8202',
  'order', jsonb_build_object('id', :o1, 'label', 'Kai'), 'change_currency', 'REF', 'change', jsonb_build_object('currency', 'REF', 'amount', 2), 'total', 8,
  'lines', jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 10)))) as p11 \gset
reset role;
select (public.pos_cash_summary_core(:s1) -> 'methods' -> 'efectivo_usd' ->> 'amount')::numeric as d3_esperado,
       (select status from public.pos_orders where id = :o1) as d3_estado,
       (select round(total - paid, 2) from public.pos_totals(:o1)) as d3_pendiente,
       (select bool_and(created_at < now() - interval '4 minutes') from public.pos_payments where order_id = :o1) as d3_hora,
       exists (select 1 from public.pos_reports where data ->> 'clave' = 'sinred-pago-arr3-dinero-p11') as d3_alerta \gset
rollback;
\echo D3 · la tablet dio $2 de vuelto sobre $10 · la caja espera $ :d3_esperado · pedido :d3_estado con Ref :d3_pendiente pendiente · nota: :p11
select prueba.ok(:d3_esperado = 8 and :'d3_hora'::boolean,
  'D3: el vuelto que dio la tablet sin internet queda anotado aunque el sistema no hubiera dado vuelto (la caja espera $8, no $10), a la hora del cobro');
select prueba.ok(:'d3_estado' = 'abierta' and :d3_pendiente = 2 and :'p11'::jsonb ->> 'nota' like '%vuelto que dio la tablet%' and :'p11'::jsonb ->> 'nota' like '%quedan Ref 2%por cobrar%'
  and :'d3_alerta'::boolean, 'D3: como con ese vuelto falta plata, el pedido queda abierto con lo pendiente (Ref 2) y la nota y la alerta lo dicen');

-- ============================================================================ D4
-- K4 completo: con la caja de un turno anterior todavía abierta, una salida de caja de hoy (por ejemplo, el pago semanal del
-- delivery) se rechaza igual que un cobro o un abono del personal, y tampoco se registra ahí la devolución al anular un pedido de
-- hoy. Lo que es de ese turno (un pedido abierto ayer) sí se puede anular con su devolución, para poder cerrarlo.
begin;
select x ->> 'mei' mei, x ->> 'sol' sol, x ->> 'gyozas' gyozas from prueba.d3_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8202', 0, 0) as s1 \gset
-- Dos pedidos para llevar con un abono cada uno y sin platos (anularlos registra la devolución): uno de hoy y uno de ayer
select public.pos_open(:mei, '8201', null, 'Kai') as o_hoy \gset
select public.pos_add(:mei, '8201', :o_hoy, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8201', :o_hoy) \g /dev/null
select public.pos_pay(:sol, '8202', :o_hoy, '[{"method":"efectivo_usd","amount":4,"device":"Caja"}]'::jsonb, 'REF', true) \g /dev/null
select public.pos_open(:mei, '8201', null, 'Zoe') as o_ayer \gset
select public.pos_add(:mei, '8201', :o_ayer, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8201', :o_ayer) \g /dev/null
select public.pos_pay(:sol, '8202', :o_ayer, '[{"method":"efectivo_usd","amount":3,"device":"Caja"}]'::jsonb, 'REF', true) \g /dev/null
reset role;
select id as i_hoy from public.pos_items where order_id = :o_hoy \gset
select id as i_ayer from public.pos_items where order_id = :o_ayer \gset
set role authenticated;
select public.pos_void(:sol, '8202', :i_hoy, 'Se fue el cliente') \g /dev/null
select public.pos_void(:sol, '8202', :i_ayer, 'Se fue el cliente') \g /dev/null
reset role;
-- La caja y el pedido «de ayer» van dentro del turno anterior a cualquier hora que se corra la prueba (con «hace 30 y 29 horas»,
-- entre las 11:00 y las 12:00 de Caracas la caja caía antes de las 6 a. m. y el pedido después: quedaban en turnos distintos)
update public.pos_sessions set opened_at = public.pos_turno_desde(public.pos_dia_turno(now()) - 1) + interval '1 hour' where id = :s1;   -- la caja de ayer quedó abierta
update public.pos_orders set opened_at = public.pos_turno_desde(public.pos_dia_turno(now()) - 1) + interval '2 hours' where id = :o_ayer;
set role authenticated;
select coalesce(prueba.d3_intentar(format('select public.pos_tab_pay(%s, %L, %s, %L, %L)', :sol, '8202', :mei, '[{"method":"efectivo_usd","amount":5}]', 'Caja')), '') as d4_abono \gset
select coalesce(prueba.d3_intentar(format('select public.pos_cash_out(%s, %L, %L, %s, %L)', :sol, '8202', 'efectivo_usd', 20, 'Pago delivery semanal')), '') as d4_salida \gset
select coalesce(prueba.d3_intentar(format('select public.pos_cancel(%s, %L, %s, %L)', :sol, '8202', :o_hoy, 'Se fue el cliente')), '') as d4_devolucion_hoy \gset
select coalesce(prueba.d3_intentar(format('select public.pos_cancel(%s, %L, %s, %L)', :sol, '8202', :o_ayer, 'Se fue el cliente')), '') as d4_devolucion_ayer \gset
reset role;
select (select count(*) from public.pos_payments where session_id = :s1 and cash_out_reason <> '') as d4_salidas_viejas,
       (select status from public.pos_orders where id = :o_hoy) as d4_hoy, (select status from public.pos_orders where id = :o_ayer) as d4_ayer,
       (select coalesce(sum(amount), 0) from public.pos_payments where order_id = :o_ayer) as d4_ayer_neto \gset
rollback;
\echo D4 · abono: :d4_abono · salida: :d4_salida · devolución de hoy: :d4_devolucion_hoy · salidas anotadas en ese turno: :d4_salidas_viejas
select prueba.ok(:'d4_abono' like 'La caja abierta es del turno del %' and :'d4_salida' like 'La caja abierta es del turno del %' and :d4_salidas_viejas = 0,
  'D4: con la caja de un turno anterior abierta, una salida de caja de hoy se rechaza igual que un cobro o un abono (y no queda anotada en ese turno)');
select prueba.ok(:'d4_devolucion_hoy' like 'La caja abierta es del turno del %' and :'d4_hoy' = 'abierta',
  'D4: tampoco se registra en ese turno la devolución al anular un pedido de hoy');
select prueba.ok(:'d4_devolucion_ayer' = '' and :'d4_ayer' = 'anulada' and :d4_ayer_neto = 0,
  'D4: el pedido que quedó abierto de ese turno sí se anula con su devolución, para poder cerrarlo');

-- ============================================================================ D5
-- Correo del lunes: el recuadro grande «Ventas» (y el asunto, las ventas por día, por tipo, el ticket promedio y la comparación con
-- la semana anterior) es lo mismo que «Ventas» en Gestión y en los indicadores del mismo correo: con IVA, sin el 10 % de servicio
-- (es del personal; va aparte en «Servicio acumulado»), con el delivery. Semana del 8 al 14/3/2027 y la anterior (1 al 7/3).
begin;
select x ->> 'mei' mei, x ->> 'sol' sol, x ->> 'gyozas' gyozas, x ->> 'hokage' hokage, x ->> 'mesa' mesa, x ->> 'mesa2' mesa2 from prueba.d3_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8202', 0, 0) \g /dev/null
select public.pos_open(:mei, '8201', :mesa) as o1 \gset
select public.pos_add(:mei, '8201', :o1, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8201', :o1) \g /dev/null
select public.pos_pay(:sol, '8202', :o1, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 11, 'device', 'Caja')), 'REF', false) \g /dev/null
select public.pos_open(:mei, '8201', :mesa2) as o2 \gset
select public.pos_add(:mei, '8201', :o2, jsonb_build_array(jsonb_build_object('dish_id', :hokage, 'qty', 1))) \g /dev/null
select public.pos_send(:mei, '8201', :o2) \g /dev/null
select public.pos_pay(:sol, '8202', :o2, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 27.5, 'device', 'Caja')), 'REF', false) \g /dev/null
reset role;
-- La mesa de Ref 10 + Ref 1 de servicio se cobró el miércoles 10/3/2027; la de Ref 25 + 2,50, el miércoles anterior (3/3)
update public.pos_orders set opened_at = timestamp '2027-03-10 19:30' at time zone 'America/Caracas', closed_at = timestamp '2027-03-10 20:00' at time zone 'America/Caracas' where id = :o1;
update public.pos_orders set opened_at = timestamp '2027-03-03 19:30' at time zone 'America/Caracas', closed_at = timestamp '2027-03-03 20:00' at time zone 'America/Caracas' where id = :o2;
select public.pos_sync_day(date '2027-03-10') \g /dev/null
select public.pos_sync_day(date '2027-03-03') \g /dev/null
select public.pos_week_report(date '2027-03-08') as sem, public.kpi_semana(date '2027-03-08') as kpi \gset
select (:'sem'::jsonb -> 'totals' ->> 'total')::numeric as d5_sem_total, (:'kpi'::jsonb -> 'actual' -> 'ventas' ->> 'total')::numeric as d5_kpi_total,
       (:'sem'::jsonb -> 'totals' ->> 'avg')::numeric as d5_sem_avg, (:'kpi'::jsonb -> 'actual' -> 'ventas' ->> 'ticket')::numeric as d5_kpi_ticket,
       (:'sem'::jsonb -> 'totals' ->> 'service')::numeric as d5_sem_servicio, (:'sem'::jsonb ->> 'prev_total')::numeric as d5_prev,
       (:'kpi'::jsonb -> 'anterior' -> 'ventas' ->> 'total')::numeric as d5_kpi_prev,
       (:'sem'::jsonb -> 'days' -> 0 ->> 'total')::numeric as d5_dia, (:'sem'::jsonb -> 'by_kind' -> 0 ->> 'total')::numeric as d5_tipo \gset
rollback;
\echo D5 · correo semanal: Ventas :d5_sem_total (anterior :d5_prev), ticket :d5_sem_avg, servicio :d5_sem_servicio · indicadores: Ventas :d5_kpi_total (anterior :d5_kpi_prev), ticket :d5_kpi_ticket
select prueba.ok(:d5_sem_total = :d5_kpi_total and :d5_sem_total = 10 and :d5_sem_servicio = 1,
  'D5: el correo del lunes dice «Ventas» Ref 10 (sin el servicio del personal), lo mismo que sus indicadores; el servicio (Ref 1) va aparte');
select prueba.ok(:d5_sem_avg = :d5_kpi_ticket, 'D5: el ticket promedio del correo del lunes es el mismo que el de sus indicadores');
select prueba.ok(:d5_prev = :d5_kpi_prev and :d5_prev = 25 and :d5_dia = 10 and :d5_tipo = 10,
  'D5: la semana anterior (Ref 25), las ventas por día y por tipo de pedido tampoco suman el servicio');

-- ============================================================================ D6
-- Día del turno en todas partes (Edgar, 3/12): lo vendido después de medianoche cuenta para el día de su turno (antes de las 6 a. m.
-- es del día anterior), como ya hacía el cierre. Turno del miércoles 24/3/2027: abre a las 6 p. m., cobra una mesa de Ref 10 + 1 de
-- servicio a las 11 p. m. y un para llevar de Ref 25 a las 12:30 a. m. Turno del miércoles 31/3: una mesa de Ref 10 + 1 a las
-- 12:30 a. m. del 1/4 (cambia el mes). Gestión › Ventas, la meta, los indicadores, el resumen semanal, el Excel del contador, el
-- servicio del mes y los Tops dicen lo mismo que el cierre.
begin;
select x ->> 'mei' mei, x ->> 'sol' sol, x ->> 'gyozas' gyozas, x ->> 'hokage' hokage, x ->> 'mesa' mesa, x ->> 'mesa2' mesa2 from prueba.d3_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8202', 0, 0) as s1 \gset
select public.pos_open(:mei, '8201', :mesa) as oa \gset
select public.pos_add(:mei, '8201', :oa, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8201', :oa) \g /dev/null
select public.pos_pay(:sol, '8202', :oa, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 11, 'device', 'Caja')), 'REF', false) \g /dev/null
select public.pos_open(:mei, '8201', null, 'Zoe') as ob \gset
-- El Hokage lo anota y lo envía Sol en el pedido que abrió Mei: en los Tops, todo el pedido cuenta para quien lo abrió (3/12)
select public.pos_add(:sol, '8202', :ob, jsonb_build_array(jsonb_build_object('dish_id', :hokage, 'qty', 1))) \g /dev/null
select public.pos_send(:sol, '8202', :ob) \g /dev/null
select public.pos_pay(:sol, '8202', :ob, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 25, 'device', 'Caja')), 'REF', false) \g /dev/null
select public.pos_open(:mei, '8201', :mesa2) as oc \gset
select public.pos_add(:mei, '8201', :oc, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8201', :oc) \g /dev/null
select public.pos_pay(:sol, '8202', :oc, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 11, 'device', 'Caja')), 'REF', false) \g /dev/null
reset role;
update public.pos_sessions set opened_at = timestamp '2027-03-24 18:00' at time zone 'America/Caracas' where id = :s1;
update public.pos_orders set opened_at = timestamp '2027-03-24 22:30' at time zone 'America/Caracas', closed_at = timestamp '2027-03-24 23:00' at time zone 'America/Caracas' where id = :oa;
update public.pos_orders set opened_at = timestamp '2027-03-24 23:50' at time zone 'America/Caracas', closed_at = timestamp '2027-03-25 00:30' at time zone 'America/Caracas' where id = :ob;
update public.pos_orders set opened_at = timestamp '2027-03-31 23:40' at time zone 'America/Caracas', closed_at = timestamp '2027-04-01 00:30' at time zone 'America/Caracas' where id = :oc;
update public.pos_payments set created_at = (select closed_at from public.pos_orders where id = order_id) where order_id in (:oa, :ob, :oc);
set role authenticated;
-- El cierre rehace las ventas de los días de sus pedidos (lo mismo que hace a la 1 a. m.)
select public.pos_cash_close(:sol, '8202', prueba.d3_conteo('{"efectivo_usd": 47}'), '') \g /dev/null
reset role;
select coalesce((select total from public.daily_sales where sale_date = date '2027-03-24'), 0) as d6_ventas_24,
       coalesce((select tickets from public.daily_sales where sale_date = date '2027-03-24'), 0) as d6_pedidos_24,
       not exists (select 1 from public.daily_sales where sale_date in (date '2027-03-25', date '2027-04-01')) as d6_sin_25,
       coalesce((select total from public.daily_sales where sale_date = date '2027-03-31'), 0) as d6_ventas_31,
       (public.meta_dia(date '2027-03-24') ->> 'vendido')::numeric as d6_meta_24, (public.meta_dia(date '2027-03-24') ->> 'pedidos')::int as d6_meta_pedidos,
       (public.kpi_calc(date '2027-03-24', date '2027-03-24') -> 'ventas' ->> 'total')::numeric as d6_kpi_24,
       (public.kpi_calc(date '2027-03-24', date '2027-03-24') -> 'ventas' -> 'canales' -> 'llevar' ->> 'ventas')::numeric as d6_kpi_llevar,
       (public.kpi_calc(date '2027-03-25', date '2027-03-25') -> 'ventas' ->> 'total')::numeric as d6_kpi_25,
       (select (d ->> 'total')::numeric from jsonb_array_elements(public.pos_week_report(date '2027-03-22') -> 'days') d where d ->> 'day' = '2027-03-24') as d6_semana_24,
       jsonb_array_length(public.pos_week_report(date '2027-03-22') -> 'days') as d6_semana_dias,
       (public.svc_totales(date '2027-03-01') ->> 'service_pos')::numeric as d6_svc_marzo, (public.svc_totales(date '2027-04-01') ->> 'service_pos')::numeric as d6_svc_abril,
       (public.pos_ranking(date '2027-03-24', date '2027-03-24') -> 0 ->> 'sales')::numeric as d6_top_24,
       (public.pos_ranking(date '2027-03-24', date '2027-03-24') -> 0 ->> 'id')::bigint = :mei
         and (public.pos_ranking(date '2027-03-24', date '2027-03-24') -> 0 ->> 'orders')::int = 2
         and jsonb_array_length(public.pos_ranking(date '2027-03-24', date '2027-03-24')) = 1 as d6_top_quien,
       public.pos_ranking(date '2027-03-25', date '2027-03-25') = '[]'::jsonb as d6_top_25_vacio \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false) \g /dev/null
select (select (d ->> 'ventas')::numeric from jsonb_array_elements(public.gestion_contador(date '2027-03-01') -> 'dias') d where d ->> 'fecha' = '2027-03-24') as d6_excel_24,
       (select (d ->> 'tickets')::int from jsonb_array_elements(public.gestion_contador(date '2027-03-01') -> 'dias') d where d ->> 'fecha' = '2027-03-24') as d6_excel_pedidos,
       (select (d ->> 'servicio')::numeric from jsonb_array_elements(public.gestion_contador(date '2027-03-01') -> 'dias') d where d ->> 'fecha' = '2027-03-31') as d6_excel_31,
       not exists (select 1 from jsonb_array_elements(public.gestion_contador(date '2027-03-01') -> 'dias') d where d ->> 'fecha' = '2027-03-25')
         and not exists (select 1 from jsonb_array_elements(public.gestion_contador(date '2027-04-01') -> 'dias') d where d ->> 'fecha' = '2027-04-01') as d6_excel_sin \gset
reset role;
select (public.pos_cash_summary_core(:s1) ->> 'sales')::numeric + (public.pos_cash_summary_core(:s1) ->> 'delivery')::numeric as d6_cierre,
       public.pos_dia_turno(timestamp '2027-03-25 00:30' at time zone 'America/Caracas') as d6_dia_turno_b \gset
rollback;
\echo D6 · cierre del turno: :d6_cierre · Ventas en Gestión: 24 → :d6_ventas_24 (:d6_pedidos_24 pedidos), 31 → :d6_ventas_31 · meta del 24: :d6_meta_24 · indicadores 24 → :d6_kpi_24, 25 → :d6_kpi_25 · semana: :d6_semana_24 · Excel: :d6_excel_24 · servicio marzo :d6_svc_marzo, abril :d6_svc_abril · Top del 24: :d6_top_24
select prueba.ok(:d6_ventas_24 = 35 and :d6_pedidos_24 = 2 and :'d6_sin_25'::boolean and :d6_ventas_31 = 10 and :'d6_dia_turno_b' = '2027-03-24',
  'D6: lo cobrado después de medianoche cuenta para el día de su turno en Gestión › Ventas (Ref 35 el 24; nada el 25 ni el 1/4)');
select prueba.ok(:d6_meta_24 = 35 and :d6_meta_pedidos = 2, 'D6: y en la meta del día (Ref 35 el 24)');
select prueba.ok(:d6_kpi_24 = 35 and :d6_kpi_llevar = 25 and :d6_kpi_25 = 0, 'D6: y en los indicadores (Ref 35 el 24, Ref 0 el 25)');
select prueba.ok(:d6_semana_24 = 35 and :d6_semana_dias = 1, 'D6: y en el resumen semanal (un solo día, el 24, con Ref 35)');
select prueba.ok(:d6_excel_24 = 35 and :d6_excel_pedidos = 2 and :d6_excel_31 = 1 and :'d6_excel_sin'::boolean,
  'D6: y en el Excel del contador (el 24 con Ref 35 y 2 pedidos; el servicio del 31 queda en marzo)');
select prueba.ok(:d6_svc_marzo = 2 and :d6_svc_abril = 0, 'D6: el servicio de lo cobrado a las 12:30 a. m. del 1/4 es del mes del turno (marzo) en la liquidación');
select prueba.ok(:d6_top_24 = 35 and :'d6_top_quien'::boolean and :'d6_top_25_vacio'::boolean,
  'D6: en los Tops (tablet, cierre y resumen semanal) lo cobrado a las 12:30 a. m. cuenta en el día del turno (Mei, Ref 35 el 24; nada el 25), todo el pedido para quien lo abrió');

-- Los días de antes: una sola vez, al instalar, se rehacen las ventas de los días con cobros entre las 12 y las 6 a. m. (antes se
-- guardaban con el día del calendario). Sin tocar el inventario.
begin;
select x ->> 'mei' mei, x ->> 'sol' sol, x ->> 'gyozas' gyozas, x ->> 'hokage' hokage from prueba.d3_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8202', 0, 0) as s2 \gset
select public.pos_open(:mei, '8201', null, 'Rin') as od \gset
select public.pos_add(:mei, '8201', :od, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8201', :od) \g /dev/null
select public.pos_pay(:sol, '8202', :od, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 10, 'device', 'Caja')), 'REF', false) \g /dev/null
select public.pos_open(:mei, '8201', null, 'Luz') as oe \gset
select public.pos_add(:mei, '8201', :oe, jsonb_build_array(jsonb_build_object('dish_id', :hokage, 'qty', 1))) \g /dev/null
select public.pos_send(:mei, '8201', :oe) \g /dev/null
select public.pos_pay(:sol, '8202', :oe, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 25, 'device', 'Caja')), 'REF', false) \g /dev/null
reset role;
update public.pos_orders set closed_at = timestamp '2027-05-04 22:00' at time zone 'America/Caracas' where id = :od;
update public.pos_orders set closed_at = timestamp '2027-05-05 00:30' at time zone 'America/Caracas' where id = :oe;
-- Como quedaban antes, con el día del calendario (y el consumo de inventario de cada día)
insert into public.daily_sales (sale_date, total, service_amount, by_method, tickets, source, notes) values
  (date '2027-05-04', 10, 0, '{}', 1, 'pos', 'Sistema de ventas propio'), (date '2027-05-05', 25, 0, '{}', 1, 'pos', 'Sistema de ventas propio');
insert into public.ingredients (name, buy_unit, buy_qty, buy_price) values ('Harina del 3/12', 'kg', 1, 1) returning id as ing \gset
insert into public.inventory_movements (ingredient_id, kind, qty, unit, qty_stock, stock_after, source, reason)
  values (:ing, 'consumo', -1, 'kg', -1, 0, 'ventas:2027-05-05', 'prueba');
select count(*) as inv_antes from public.inventory_movements where source = 'ventas:2027-05-05' \gset
select public.pos_dia_turno_rehacer() as d6_rehechos \gset
select coalesce((select total from public.daily_sales where sale_date = date '2027-05-04'), 0) as d6_mig_4,
       not exists (select 1 from public.daily_sales where sale_date = date '2027-05-05') as d6_mig_sin_5,
       (select count(*) from public.inventory_movements where source = 'ventas:2027-05-05') = :inv_antes as d6_mig_inv,
       exists (select 1 from public.pos_kv where key = 'ventas_dia_turno') as d6_mig_marca \gset
rollback;
\echo D6 · días de antes: :d6_rehechos días rehechos · 4/5 → :d6_mig_4
select prueba.ok(:d6_mig_4 = 35 and :'d6_mig_sin_5'::boolean and :'d6_mig_inv'::boolean and :'d6_mig_marca'::boolean,
  'D6: los días de antes se rehacen una vez con el día del turno (el 4/5 queda con Ref 35 y el 5/5 sin ventas), sin tocar el inventario');

-- ============================================================================ D7
-- K5 quedó en la alerta pero no en los indicadores: faltan $50 en la gaveta y sobran Bs 5.000 (Ref 50) en pago móvil. Al dueño le
-- llega «El cierre de caja no cuadra en Efectivo $, Pago móvil» y ahora Gestión › Inicio y el correo del lunes también lo cuentan
-- como uno que no cuadra (la misma regla, en una sola función). Un segundo cierre que cuadra no cuenta. Día: 31/3/2027.
begin;
select x ->> 'mei' mei, x ->> 'sol' sol from prueba.d3_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8202', 50, 0) as s1 \gset
select public.pos_cash_close(:sol, '8202', prueba.d3_conteo('{"efectivo_usd": 0, "pago_movil": 5000}'), 'Revisar') \g /dev/null
select public.pos_cash_open(:sol, '8202', 20, 0) as s2 \gset
select public.pos_cash_close(:sol, '8202', prueba.d3_conteo('{"efectivo_usd": 20}'), '') \g /dev/null
reset role;
select exists (select 1 from public.pos_reports where data ->> 'kind' = 'alerta' and data ->> 'clave' = 'cierre-' || :s1
               and data ->> 'titulo' like '%no cuadra en Efectivo $, Pago móvil%') as d7_alerta,
       not exists (select 1 from public.pos_reports where data ->> 'kind' = 'alerta' and data ->> 'clave' = 'cierre-' || :s2) as d7_sin_alerta2 \gset
update public.pos_sessions set closed_at = timestamp '2027-03-31 23:00' at time zone 'America/Caracas' where id = :s1;
update public.pos_sessions set closed_at = timestamp '2027-03-31 23:30' at time zone 'America/Caracas' where id = :s2;
select (public.kpi_calc(date '2027-03-31', date '2027-03-31') -> 'control' ->> 'cierres')::int as d7_cierres,
       (public.kpi_calc(date '2027-03-31', date '2027-03-31') -> 'control' ->> 'cierres_fuera')::int as d7_fuera,
       (public.kpi_calc(date '2027-03-31', date '2027-03-31') -> 'control' ->> 'diferencia')::numeric as d7_diferencia \gset
rollback;
\echo D7 · alerta enviada: :d7_alerta · indicadores: :d7_fuera de :d7_cierres cierres no cuadran (diferencia total Ref :d7_diferencia)
select prueba.ok(:'d7_alerta'::boolean and :'d7_sin_alerta2'::boolean, 'D7: la alerta sale para el cierre que no cuadra por método y no para el que cuadra');
select prueba.ok(:d7_cierres = 2 and :d7_fuera = 1 and :d7_diferencia = 0,
  'D7: el cierre al que le faltan $50 en efectivo (aunque sobren Ref 50 en pago móvil) cuenta como «no cuadra» en los indicadores, igual que en la alerta (1 de 2; la suma da Ref 0)');

-- ============================================================================ D8
-- Verificación automática de Binance: Nami cobró Binance $10 sin referencia (o anotó Binance un pago que no fue por Binance) y
-- más tarde Rin cobró otro Binance $10 con la referencia TXAUD3B. Llega UN solo pago a Binance, el TXAUD3B: confirma el cobro de
-- Rin (el que trae esa referencia) y no el de Nami, aunque el de Nami sea más viejo. Un cobro sin referencia sigue
-- confirmándose por monto y hora cuando el pago no es de otro cobro (Luz), y una referencia escrita a medias (los últimos
-- caracteres) también cuenta: el pago de Kai es de Kai aunque Zoe cobró otro $20 sin referencia más cerca de esa hora.
begin;
select x ->> 'mei' mei, x ->> 'sol' sol, x ->> 'gyozas' gyozas from prueba.d3_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8202', 0, 0) \g /dev/null
select public.pos_open(:mei, '8201', null, 'Nami') as oa \gset
select public.pos_add(:mei, '8201', :oa, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8201', :oa) \g /dev/null
select public.pos_pay(:sol, '8202', :oa, jsonb_build_array(jsonb_build_object('method', 'binance', 'amount', 10, 'device', 'Caja')), 'REF', false) \g /dev/null
select public.pos_open(:mei, '8201', null, 'Rin') as ob \gset
select public.pos_add(:mei, '8201', :ob, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8201', :ob) \g /dev/null
select public.pos_pay(:sol, '8202', :ob, jsonb_build_array(jsonb_build_object('method', 'binance', 'amount', 10, 'reference', 'TXAUD3B', 'device', 'Caja')), 'REF', false) \g /dev/null
select public.pos_open(:mei, '8201', null, 'Luz') as oc \gset
select public.pos_add(:mei, '8201', :oc, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 3))) \g /dev/null
select public.pos_send(:mei, '8201', :oc) \g /dev/null
select public.pos_pay(:sol, '8202', :oc, jsonb_build_array(jsonb_build_object('method', 'binance', 'amount', 15, 'device', 'Caja')), 'REF', false) \g /dev/null
select public.pos_open(:mei, '8201', null, 'Kai') as od \gset
select public.pos_add(:mei, '8201', :od, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 4))) \g /dev/null
select public.pos_send(:mei, '8201', :od) \g /dev/null
select public.pos_pay(:sol, '8202', :od, jsonb_build_array(jsonb_build_object('method', 'binance', 'amount', 20, 'reference', '77KAI2', 'device', 'Caja')), 'REF', false) \g /dev/null
select public.pos_open(:mei, '8201', null, 'Zoe') as oe \gset
select public.pos_add(:mei, '8201', :oe, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 4))) \g /dev/null
select public.pos_send(:mei, '8201', :oe) \g /dev/null
select public.pos_pay(:sol, '8202', :oe, jsonb_build_array(jsonb_build_object('method', 'binance', 'amount', 20, 'device', 'Caja')), 'REF', false) \g /dev/null
reset role;
update public.pos_payments set created_at = now() - interval '40 minutes' where order_id = :oa;
update public.pos_payments set created_at = now() - interval '10 minutes' where order_id = :ob;
update public.pos_payments set created_at = now() - interval '30 minutes' where order_id = :oc;
update public.pos_payments set created_at = now() - interval '20 minutes' where order_id = :od;
update public.pos_payments set created_at = now() - interval '26 minutes' where order_id = :oe;
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false) \g /dev/null
select public.pos_incoming_push(jsonb_build_array(
  jsonb_build_object('source', 'binance', 'tx_id', 'TXAUD3B', 'amount', 10, 'currency', 'USDT', 'payer', 'Rin', 'received_at', now() - interval '8 minutes'),
  jsonb_build_object('source', 'binance', 'tx_id', 'TXLUZ15', 'amount', 15, 'currency', 'USDT', 'payer', 'Luz', 'received_at', now() - interval '29 minutes'),
  -- el de Kai llega a una hora más cerca del cobro de Zoe (sin referencia): la referencia escrita a medias lo une al de Kai
  jsonb_build_object('source', 'binance', 'tx_id', 'M8877KAI2', 'amount', 20, 'currency', 'USDT', 'payer', 'Kai', 'received_at', now() - interval '25 minutes'))) \g /dev/null
reset role;
select (select verified_at is not null and incoming_id = (select id from public.pos_incoming where tx_id = 'TXAUD3B') from public.pos_payments where order_id = :ob and method = 'binance') as d8_rin,
       (select verified_at is null and incoming_id is null from public.pos_payments where order_id = :oa and method = 'binance') as d8_nami,
       (select verified_how = 'auto' and incoming_id = (select id from public.pos_incoming where tx_id = 'TXLUZ15') from public.pos_payments where order_id = :oc and method = 'binance') as d8_luz,
       (select verified_how = 'auto' and incoming_id = (select id from public.pos_incoming where tx_id = 'M8877KAI2') from public.pos_payments where order_id = :od and method = 'binance') as d8_kai,
       (select verified_at is null from public.pos_payments where order_id = :oe and method = 'binance') as d8_zoe \gset
rollback;
select prueba.ok(:'d8_rin'::boolean and :'d8_nami'::boolean,
  'D8: el pago que llegó a Binance con la referencia TXAUD3B confirma el cobro que tiene esa referencia (Rin), no otro del mismo monto más viejo (Nami)');
select prueba.ok(:'d8_luz'::boolean, 'D8: un cobro sin referencia se sigue confirmando por monto y hora cuando el pago no es de otro cobro');
select prueba.ok(:'d8_kai'::boolean and :'d8_zoe'::boolean,
  'D8: una referencia escrita a medias (los últimos caracteres) también une el cobro con su pago, aunque otro cobro sin referencia esté más cerca en hora');

-- ============================================================================ D9
-- Adelanto de sueldo que sale de la gaveta: una «Salida de caja · adelanto» que elige a la persona, crea el movimiento en su cuenta
-- (para descontárselo del bono o de la quincena) y no se resta como gasto en los indicadores, Ganancia ni el Resumen (ya está dentro
-- de la nómina, que se cuenta con el sueldo completo). En el Excel del contador va en su propia línea. Una salida común (hielo) sí
-- resta. Anular la salida del adelanto también lo anula en su cuenta. Día: 7/4/2027.
begin;
select x ->> 'mei' mei, x ->> 'sol' sol from prueba.d3_preparar() x \gset
update public.employees set pay_quincena = 150 where id = :mei;
select (public.kpi_calc(date '2027-04-07', date '2027-04-07') -> 'costos' ->> 'queda')::numeric as d9_antes \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8202', 100, 0) as s1 \gset
select coalesce(prueba.d3_intentar(format('select public.pos_cash_out(%s, %L, %L, 20, %L, null, %s)', :sol, '8202', 'efectivo_usd', '', 999999)), '') as d9_nadie \gset
select public.pos_cash_out(:sol, '8202', 'efectivo_usd', 20, '', null, :mei) \g /dev/null
select public.pos_cash_out(:sol, '8202', 'efectivo_usd', 5, 'Compra de hielo') \g /dev/null
reset role;
select id as pago_adelanto, cash_out_reason as d9_motivo from public.pos_payments where session_id = :s1 and tab_employee_id = :mei \gset
select (select count(*) from public.pos_tab_moves where employee_id = :mei and kind = 'adelanto' and amount_ref = 20 and payment_id = :pago_adelanto) = 1
         and public.pos_tab_balance(:mei) = 20 as d9_cuenta,
       (public.pos_cash_summary_core(:s1) -> 'methods' -> 'efectivo_usd' ->> 'amount')::numeric = -25 as d9_gaveta \gset
update public.pos_payments set created_at = timestamp '2027-04-07 15:00' at time zone 'America/Caracas' where session_id = :s1 and cash_out_reason <> '';
update public.pos_tab_moves set created_at = timestamp '2027-04-07 15:00' at time zone 'America/Caracas' where payment_id = :pago_adelanto;
select (public.kpi_calc(date '2027-04-07', date '2027-04-07') -> 'costos' ->> 'queda')::numeric as d9_despues,
       (public.kpi_calc(date '2027-04-07', date '2027-04-07') -> 'costos' ->> 'salidas')::numeric as d9_salidas \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false) \g /dev/null
select public.gestion_contador(date '2027-04-01') as xl \gset
reset role;
select not exists (select 1 from jsonb_array_elements(:'xl'::jsonb -> 'gastos') g where g ->> 'concepto' like 'Adelanto%')
         and exists (select 1 from jsonb_array_elements(:'xl'::jsonb -> 'gastos') g where g ->> 'concepto' = 'Compra de hielo') as d9_excel_gastos,
       (select count(*) from jsonb_array_elements(:'xl'::jsonb -> 'adelantos') a where a ->> 'empleado' = 'Mei Arreglo' and (a ->> 'ref')::numeric = 20
          and a ->> 'como' like 'Salida de caja%') = 1 as d9_excel_adelanto \gset
-- La cajera se equivocó: anula la salida del adelanto y también se anula en la cuenta de Mei
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_out_void(:sol, '8202', :pago_adelanto, 'Era para el viernes') \g /dev/null
reset role;
select public.pos_tab_balance(:mei) = 0 and exists (select 1 from public.pos_tab_moves where payment_id = :pago_adelanto and voided_at is not null)
         and exists (select 1 from public.pos_tab_moves where employee_id = :mei and kind = 'anulacion' and amount_ref = -20) as d9_anulado \gset
rollback;
\echo D9 · «Lo que queda» del día: antes :d9_antes · después del adelanto de $20 y $5 de hielo :d9_despues (salidas :d9_salidas) · motivo: :d9_motivo · a alguien que no está: :d9_nadie
select prueba.ok(:'d9_motivo' = 'Adelanto de sueldo a Mei' and :'d9_cuenta'::boolean and :'d9_gaveta'::boolean,
  'D9: la «Salida de caja · adelanto» sale de la gaveta y crea el adelanto en la cuenta de la persona elegida (Mei debe Ref 20)');
select prueba.ok(:'d9_nadie' <> '', 'D9: un adelanto tiene que ser para alguien del personal');
select prueba.ok(:d9_salidas = 5 and :d9_despues = :d9_antes - 5,
  'D9: el adelanto no es un gasto más: «Lo que queda» solo baja por la salida común (Ref 5 de hielo), no por el adelanto (ya está en la nómina)');
select prueba.ok(:'d9_excel_gastos'::boolean and :'d9_excel_adelanto'::boolean,
  'D9: en el Excel del contador el adelanto va en su propia línea, no entre los gastos (el hielo sí)');
select prueba.ok(:'d9_anulado'::boolean, 'D9: anular la salida del adelanto también lo anula en la cuenta de la persona');

-- ============================================================================ D10
-- Descuento mayor que la cuenta (la cajera escribe el total con servicio para regalarla: Ref 11 en una cuenta de Ref 10 + 1): se
-- guarda como mucho el subtotal (Ref 10, sin rechazarlo) y en todas partes sale lo que de verdad se descontó. También si después
-- de descontar se anula un plato y el descuento queda más grande que la cuenta. Se usa el 17/3/2027 (día sin otros pedidos).
begin;
select x ->> 'mei' mei, x ->> 'sol' sol, x ->> 'gyozas' gyozas, x ->> 'hokage' hokage, x ->> 'mesa' mesa from prueba.d3_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8202', 0, 0) as s1 \gset
select public.pos_open(:mei, '8201', :mesa) as o1 \gset
select public.pos_add(:mei, '8201', :o1, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8201', :o1) \g /dev/null
select public.pos_discount(:sol, '8202', :o1, 11, 'Cortesía de la casa') \g /dev/null
reset role;
select discount as d10_guardado from public.pos_orders where id = :o1 \gset
select (data ->> 'titulo') as d10_alerta from public.pos_reports where data ->> 'kind' = 'alerta' and data ->> 'clave' like 'descuento-' || :o1 || '-%' order by id desc limit 1 \gset
set role authenticated;
select public.pos_pay(:sol, '8202', :o1, '[]'::jsonb, 'REF', false) \g /dev/null
-- Otra cuenta: Ref 8 de descuento sobre Gyozas + Hokage (Ref 30); después se anula el Hokage y la cuenta queda en Ref 5
select public.pos_open(:mei, '8201', null, 'Kai') as o2 \gset
select public.pos_add(:mei, '8201', :o2, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 1), jsonb_build_object('dish_id', :hokage, 'qty', 1))) \g /dev/null
select public.pos_send(:mei, '8201', :o2) \g /dev/null
select public.pos_discount(:sol, '8202', :o2, 8, 'Cliente frecuente') \g /dev/null
reset role;
select id as i_hokage from public.pos_items where order_id = :o2 and dish_id = :hokage \gset
set role authenticated;
select public.pos_void(:sol, '8202', :i_hokage, 'Se acabó el Hokage') \g /dev/null
select public.pos_pay(:sol, '8202', :o2, '[]'::jsonb, 'REF', false) ->> 'closed' as d10_cerrada2 \gset
reset role;
update public.pos_orders set closed_at = timestamp '2027-03-17 20:00' at time zone 'America/Caracas' where id in (:o1, :o2);
select (select t.discount from public.pos_totals(:o1) t) as d10_aplicado, (select t.discount from public.pos_totals(:o2) t) as d10_aplicado2,
       (select sum((d ->> 'amount')::numeric) from jsonb_array_elements(public.pos_cash_summary_core(:s1) -> 'discounts') d) as d10_caja,
       (select sum((d ->> 'amount')::numeric) from jsonb_array_elements(public.pos_session_report(:s1) -> 'discounts') d) as d10_correo_lista,
       (select sum((d ->> 'discount')::numeric) from jsonb_array_elements(public.pos_session_report(:s1) -> 'orders') d) as d10_correo_pedidos,
       (public.pos_session_report(:s1) -> 'totals' ->> 'discounts')::numeric as d10_correo_total,
       (public.kpi_calc(date '2027-03-17', date '2027-03-17') -> 'control' ->> 'descuentos')::numeric as d10_kpi,
       (public.pos_week_report(date '2027-03-15') -> 'totals' ->> 'discounts')::numeric as d10_semana \gset
rollback;
\echo D10 · guardado :d10_guardado · aplicado :d10_aplicado + :d10_aplicado2 · caja :d10_caja · lista del correo :d10_correo_lista · pedidos del correo :d10_correo_pedidos · total del correo :d10_correo_total · indicadores :d10_kpi · semana :d10_semana
select prueba.ok(:d10_guardado = 10 and :d10_aplicado = 10, 'D10: un descuento mayor que la cuenta se guarda como mucho por el subtotal (Ref 10, sin rechazarlo) y la cuenta queda en Ref 0');
select prueba.ok(:'d10_alerta' like '%Ref 10,00 (100 %', 'D10: la alerta del descuento grande dice lo que se descontó (Ref 10, el 100 % de la cuenta)');
select prueba.ok(:'d10_cerrada2'::boolean and :d10_aplicado2 = 5, 'D10: si después se anula un plato y el descuento pasa de la cuenta, se aplica hasta el subtotal (Ref 5) y la cuenta se cierra en Ref 0');
select prueba.ok(:d10_caja = 15 and :d10_correo_lista = 15 and :d10_correo_pedidos = 15 and :d10_correo_total = 15 and :d10_kpi = 15 and :d10_semana = 15,
  'D10: la caja, el cierre, el correo (lista, pedidos y total), los indicadores y el resumen semanal dicen lo mismo: Ref 15 descontados (10 + 5)');

-- ============================================================================ D11
-- El Excel del contador contaba como pedidos los premios de las misiones (Ref 0); Gestión › Ventas, Inicio y el cierre no.
-- Día de prueba: 14/4/2027, con un pedido normal y un premio.
begin;
select x ->> 'mei' mei, x ->> 'sol' sol, x ->> 'gyozas' gyozas from prueba.d3_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8202', 0, 0) as s1 \gset
select public.pos_open(:mei, '8201', null, 'Luz') as o1 \gset
select public.pos_add(:mei, '8201', :o1, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8201', :o1) \g /dev/null
select public.pos_pay(:sol, '8202', :o1, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 10, 'device', 'Caja')), 'REF', false) \g /dev/null
select public.pos_open(:mei, '8201', null, 'Premio de Mei') as o2 \gset
select public.pos_add(:mei, '8201', :o2, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 1))) \g /dev/null
select public.pos_send(:mei, '8201', :o2) \g /dev/null
reset role;
-- Lo que deja la tienda de misiones: el premio en Ref 0, cobrado y marcado como premio
update public.pos_items set unit_price = 0 where order_id = :o2;
update public.pos_orders set status = 'cobrada', premio = true, closed_by = :sol, session_id = :s1, rate = 100 where id = :o2;
update public.pos_orders set closed_at = timestamp '2027-04-14 20:00' at time zone 'America/Caracas' where id in (:o1, :o2);
select public.pos_sync_day(date '2027-04-14') \g /dev/null
select tickets as d11_gestion from public.daily_sales where sale_date = date '2027-04-14' \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false) \g /dev/null
select (d ->> 'tickets')::int as d11_excel, (d ->> 'ventas')::numeric as d11_excel_ventas
  from jsonb_array_elements(public.gestion_contador(date '2027-04-01') -> 'dias') d where d ->> 'fecha' = '2027-04-14' \gset
reset role;
rollback;
select prueba.ok(:d11_excel = :d11_gestion and :d11_excel = 1,
  'D11: el Excel del contador cuenta los mismos pedidos que Gestión (1: sin el premio de Ref 0 de las misiones)');
select prueba.ok(:d11_excel_ventas = 10, 'D11: y las ventas del día en el Excel siguen siendo las del pedido normal (Ref 10)');

-- ============================================================================ Conteo obligatorio
-- Aprobado por Edgar el 3/12: la caja no se cierra sin contar efectivo $, efectivo Bs, punto (débito) y pago móvil. 0 vale, vacío
-- no. La base lo rechaza con un mensaje que nombra lo que falta (la tablet tampoco avanza sin contarlos).
begin;
select x ->> 'mei' mei, x ->> 'sol' sol from prueba.d3_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8202', 0, 0) as s1 \gset
select coalesce(prueba.d3_intentar(format('select public.pos_cash_close(%s, %L, %L)', :sol, '8202', '{"efectivo_usd": 0}')), '') as c_falta3 \gset
select coalesce(prueba.d3_intentar(format('select public.pos_cash_close(%s, %L, %L)', :sol, '8202',
  '{"efectivo_usd": 0, "efectivo_bs": null, "punto_juridico": 0, "punto_natural": 0, "pago_movil": 0}')), '') as c_vacio \gset
select coalesce(prueba.d3_intentar(format('select public.pos_cash_close(%s, %L, %L)', :sol, '8202', '{}')), '') as c_nada \gset
select coalesce(prueba.d3_intentar(format('select public.pos_cash_close(%s, %L, null)', :sol, '8202')), '') as c_null \gset
reset role;
select status = 'abierta' as c_sigue from public.pos_sessions where id = :s1 \gset
set role authenticated;
select public.pos_cash_close(:sol, '8202', '{"efectivo_usd": 0, "efectivo_bs": 0, "punto_juridico": 0, "punto_natural": 0, "pago_movil": 0}'::jsonb, '') ->> 'status' as c_cerro \gset
reset role;
rollback;
\echo Conteo obligatorio · solo efectivo $: :c_falta3 · Bs vacío: :c_vacio
select prueba.ok(:'c_falta3' like 'Para cerrar falta contar: Efectivo Bs, Punto jurídico, Punto natural y Pago móvil.%(0 si no hay nada)%',
  'Conteo obligatorio: sin contar efectivo Bs, los dos puntos y pago móvil no se cierra, y el mensaje dice cuáles faltan');
select prueba.ok(:'c_vacio' like 'Para cerrar falta contar: Efectivo Bs.%' and :'c_nada' like 'Para cerrar falta contar: Efectivo $, Efectivo Bs, Punto jurídico, Punto natural y Pago móvil.%'
  and :'c_null' like 'Para cerrar falta contar: Efectivo $,%', 'Conteo obligatorio: vacío no vale (ni el conteo sin nada)');
select prueba.ok(:'c_sigue'::boolean and :'c_cerro' = 'cerrada', 'Conteo obligatorio: con los cinco contados (0 vale) la caja se cierra');

\echo TODAS LAS PRUEBAS DE LOS ARREGLOS DEL 3/12 (DINERO) PASARON
