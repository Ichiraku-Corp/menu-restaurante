-- Auditoría del 3/12 · DINERO: reproducción de cada hallazgo de docs/auditoria-3-12-dinero.md.
-- Cada bloque arma su caso dentro de una transacción que se deshace (begin … rollback), mide lo que pasa y, ya fuera de la
-- transacción, afirma con prueba.ok lo CORRECTO. Hoy esas afirmaciones FALLAN: esa falla es la evidencia. Cuando se arregle
-- un hallazgo, su línea pasa a «ok».
-- No detiene correr.sh (ON_ERROR_STOP 0): cada hallazgo imprime su «FALLÓ: Dn …» y los demás siguen.
-- Correr solo: PGTZ=UTC psql -d <base> -f supabase/pruebas/98-hallazgos-dinero.sql 2>&1 | grep -E "ok:|FALLÓ|ERROR"
\set ON_ERROR_STOP 0
\set QUIET 1

create schema if not exists prueba;
create or replace function prueba.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'FALLÓ: %', msg; end if;
  raise notice 'ok: %', msg;
end $$;
-- Deja la base sin caja ni pedidos abiertos de otras pruebas (solo dentro de la transacción del bloque) y crea a Mei (sala) y a
-- Sol (caja) con PIN, la tasa de hoy en 100 Bs/€ y el servicio en 10 %. Devuelve los ids que usan los bloques.
create or replace function prueba.dinero_preparar() returns jsonb language plpgsql as $$
declare r jsonb;
begin
  update public.pos_orders set status = 'anulada' where status = 'abierta';
  update public.pos_sessions set status = 'cerrada', closed_at = now() where status = 'abierta';
  insert into public.staff (email, role) values ('tablet@prueba.test', 'sala'), ('puente@prueba.test', 'impresora'), ('dueno@prueba.test', 'dueño') on conflict do nothing;
  insert into public.gestion_settings (id) values (1) on conflict do nothing;
  update public.gestion_settings set service_pct = 10;
  insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
    ('Mei Dinero', 'Maid nivel 1', false, extensions.crypt('8101', extensions.gen_salt('bf'))),
    ('Sol Dinero', 'Caja', true, extensions.crypt('8102', extensions.gen_salt('bf')));
  insert into public.pos_rates (rate_date, eur, source) values ((now() at time zone 'America/Caracas')::date, 100, 'prueba')
    on conflict (rate_date) do update set eur = 100;
  select jsonb_build_object('mei', (select max(id) from public.employees where name = 'Mei Dinero'), 'sol', (select max(id) from public.employees where name = 'Sol Dinero'),
    'gyozas', (select id from public.dishes where name = 'Gyozas'), 'hokage', (select id from public.dishes where name = 'Hokage'),
    'mesa', (select id from public.pos_tables where active order by id limit 1), 'mesa2', (select id from public.pos_tables where active order by id limit 1 offset 1)) into r;
  return r;
end $$;
-- Ejecuta q y devuelve el error (null si no falló), sin abortar la transacción del bloque
create or replace function prueba.intentar(q text) returns text language plpgsql as $$
begin
  execute q; return null;
exception when others then return sqlerrm;
end $$;
grant usage on schema prueba to anon, authenticated;
grant execute on all functions in schema prueba to anon, authenticated;

-- ============================================================================ D1
-- Cuenta dividida: la persona 1 debe Ref 5,50 y paga con un billete de $20. La tablet le muestra «Vuelto $14,50», pero la base
-- cierra la mesa entera (Ref 11) y anota un vuelto de $9: la persona 2 ya no puede pagar su parte.
begin;
select x ->> 'mei' mei, x ->> 'sol' sol, x ->> 'gyozas' gyozas, x ->> 'mesa' mesa from prueba.dinero_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8102', 0, 0) \g /dev/null
select public.pos_open(:mei, '8101', :mesa) as o1 \gset
select public.pos_add(:mei, '8101', :o1, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8101', :o1) \g /dev/null
reset role;
select id as i1 from public.pos_items where order_id = :o1 \gset
set role authenticated;
select public.pos_set_split(:sol, '8102', :o1, jsonb_build_object('n', 2, 'units', jsonb_build_object(:'i1', '[1, 2]'::jsonb))) \g /dev/null
-- Lo que manda pos-cobro.js: la persona elegida, y p_partial = false porque $20 cubren lo que falta de toda la mesa
select public.pos_pay(:sol, '8102', :o1, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 20, 'person', 1, 'device', 'Caja')), 'REF', false) as r1 \gset
reset role;
select (select status from public.pos_orders where id = :o1) = 'abierta' as d1_abierta,
       coalesce((:'r1'::jsonb -> 'change' ->> 'amount')::numeric, 0) = 14.50 as d1_vuelto,
       (select round(total - paid, 2) from public.pos_split(:o1) where person = 2) = 5.50 as d1_p2 \gset
rollback;
select prueba.ok(:'d1_abierta'::boolean and :'d1_vuelto'::boolean and :'d1_p2'::boolean,
  'D1: en una cuenta dividida, la persona que paga su parte con un billete grande recibe su vuelto (Ref 14,50) y la mesa sigue abierta con la persona 2 debiendo Ref 5,50');

-- ============================================================================ D2
-- Un cobro hecho sin internet en el turno 1 que la laptop sube cuando ya se cerró ese turno entra en la caja del turno 2: su
-- efectivo se suma a lo esperado de una gaveta que nunca lo recibió (la cajera del turno 2 sale con faltante) y el correo del
-- turno 2 no lo cuenta entre lo «hecho sin internet».
begin;
select x ->> 'mei' mei, x ->> 'sol' sol, x ->> 'gyozas' gyozas from prueba.dinero_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8102', 0, 0) as s1 \gset
reset role;
update public.pos_sessions set opened_at = now() - interval '5 hours' where id = :s1;
set role authenticated;
-- Turno 1: se cortó el internet, la laptop cobró Ref 10 en efectivo y la cajera cerró contando esos $10 (la laptop no subió nada)
select public.pos_cash_close(:sol, '8102', '{"efectivo_usd": 10}'::jsonb, 'Sobran $10: un cobro sin internet') \g /dev/null
-- Turno 2: la cajera abre con fondo 0; recién ahora la laptop sube la comanda y el cobro de hace 3 horas
select public.pos_cash_open(:sol, '8102', 0, 0) as s2 \gset
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false) \g /dev/null
select public.pos_offline_sync(jsonb_build_object('uuid', 'aud3-dinero-c1', 'at', now() - interval '3 hours', 'device', 'Caja', 'emp', :mei, 'pin', '8101',
  'order', jsonb_build_object('tmp', 'sr-aud3d1', 'kind', 'llevar', 'label', 'Rin'),
  'items', jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2)))) as c1 \gset
select public.pos_offline_pay(jsonb_build_object('uuid', 'aud3-dinero-p1', 'at', now() - interval '3 hours', 'device', 'Caja', 'emp', :sol, 'pin', '8102',
  'order', jsonb_build_object('tmp', 'sr-aud3d1', 'label', 'Rin'), 'change_currency', 'REF', 'total', 10,
  'lines', jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 10)))) as p1 \gset
reset role;
select coalesce((public.pos_cash_summary_core(:s2) -> 'methods' -> 'efectivo_usd' ->> 'amount')::numeric, 0) = 0 as d2_gaveta,
       coalesce(:'p1'::jsonb ->> 'nota', '') <> '' as d2_aviso \gset
rollback;
select prueba.ok(:'d2_gaveta'::boolean, 'D2: el efectivo de un cobro sin internet del turno anterior no se suma a lo esperado en la gaveta del turno siguiente');
select prueba.ok(:'d2_aviso'::boolean, 'D2: el cobro sin internet que llega después de cerrar su turno queda con nota (y aviso al dueño)');

-- ============================================================================ D3
-- Cobro sin internet con la cuenta desactualizada en la tablet: la tablet creía que eran Ref 8 (el sistema dice Ref 10), el
-- cliente pagó con $10 y la tablet le dio $2 de vuelto. Al subirlo, como el sistema no calcula vuelto (10 cubre justo sus 10),
-- tampoco anota el que dio la tablet: la caja espera $10 y en la gaveta hay $8.
begin;
select x ->> 'mei' mei, x ->> 'sol' sol, x ->> 'gyozas' gyozas from prueba.dinero_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8102', 0, 0) as s1 \gset
select public.pos_open(:mei, '8101', null, 'Kai') as o1 \gset
select public.pos_add(:mei, '8101', :o1, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8101', :o1) \g /dev/null
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false) \g /dev/null
select public.pos_offline_pay(jsonb_build_object('uuid', 'aud3-dinero-p11', 'at', now() - interval '5 minutes', 'device', 'Caja', 'emp', :sol, 'pin', '8102',
  'order', jsonb_build_object('id', :o1, 'label', 'Kai'), 'change_currency', 'REF', 'change', jsonb_build_object('currency', 'REF', 'amount', 2), 'total', 8,
  'lines', jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 10)))) \g /dev/null
reset role;
select (public.pos_cash_summary_core(:s1) -> 'methods' -> 'efectivo_usd' ->> 'amount')::numeric as d3_esperado \gset
rollback;
\echo D3 · la tablet dio $2 de vuelto sobre $10 · la caja espera $ :d3_esperado
select prueba.ok(:'d3_esperado'::numeric = 8, 'D3: el vuelto que dio la tablet sin internet queda anotado aunque el sistema no hubiera dado vuelto (la caja espera $8, no $10)');
-- ============================================================================ D4
-- K4 a medias: con la caja de un turno anterior todavía abierta, la base ya no deja cobrar lo de hoy ni recibir abonos del
-- personal («ciérrala con el conteo…»), pero una salida de caja de hoy sí entra en ese turno viejo y le baja lo esperado.
begin;
select x ->> 'mei' mei, x ->> 'sol' sol from prueba.dinero_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8102', 0, 0) as s1 \gset
reset role;
update public.pos_sessions set opened_at = now() - interval '30 hours' where id = :s1;   -- la caja de ayer quedó abierta
set role authenticated;
select coalesce(prueba.intentar(format('select public.pos_tab_pay(%s, %L, %s, %L, %L)', :sol, '8102', :mei, '[{"method":"efectivo_usd","amount":5}]', 'Caja')), '') as d4_abono \gset
select coalesce(prueba.intentar(format('select public.pos_cash_out(%s, %L, %L, %s, %L)', :sol, '8102', 'efectivo_usd', 20, 'Pago delivery semanal')), '') as d4_salida \gset
reset role;
select (select count(*) from public.pos_payments where session_id = :s1 and cash_out_reason <> '') as d4_salidas_viejas \gset
rollback;
\echo D4 · abono en la caja vieja: :d4_abono · salida en la caja vieja (vacío = la aceptó): :d4_salida · salidas anotadas en ese turno: :d4_salidas_viejas
select prueba.ok(:'d4_abono' <> '' and :'d4_salida' <> '' and :d4_salidas_viejas = 0,
  'D4: con la caja de un turno anterior abierta, una salida de caja de hoy se rechaza igual que un cobro o un abono');

-- ============================================================================ D5
-- Correo del lunes: el recuadro grande «Ventas» (y el asunto, las ventas por día, por tipo y el ticket promedio) suma el 10 % de
-- servicio, que es del personal. En el mismo correo, los indicadores dicen «Ventas (con IVA, sin servicio)» con otro número.
-- Se usa una semana sin otros pedidos (8 al 14/3/2027) para que solo cuente el de la prueba.
begin;
select x ->> 'mei' mei, x ->> 'sol' sol, x ->> 'gyozas' gyozas, x ->> 'mesa' mesa from prueba.dinero_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8102', 0, 0) \g /dev/null
select public.pos_open(:mei, '8101', :mesa) as o1 \gset
select public.pos_add(:mei, '8101', :o1, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8101', :o1) \g /dev/null
select public.pos_pay(:sol, '8102', :o1, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 11, 'device', 'Caja')), 'REF', false) \g /dev/null
reset role;
-- La mesa (Ref 10 de platos + Ref 1 de servicio) se cobró el miércoles 10/3/2027 a las 8 p. m.
update public.pos_orders set opened_at = timestamp '2027-03-10 19:30' at time zone 'America/Caracas', closed_at = timestamp '2027-03-10 20:00' at time zone 'America/Caracas' where id = :o1;
select public.pos_sync_day(date '2027-03-10') \g /dev/null
select public.pos_week_report(date '2027-03-08') as sem, public.kpi_semana(date '2027-03-08') as kpi \gset
select (:'sem'::jsonb -> 'totals' ->> 'total')::numeric as d5_sem_total, (:'kpi'::jsonb -> 'actual' -> 'ventas' ->> 'total')::numeric as d5_kpi_total,
       (:'sem'::jsonb -> 'totals' ->> 'avg')::numeric as d5_sem_avg, (:'kpi'::jsonb -> 'actual' -> 'ventas' ->> 'ticket')::numeric as d5_kpi_ticket \gset
rollback;
\echo D5 · correo semanal: Ventas :d5_sem_total y ticket :d5_sem_avg · indicadores del mismo correo: Ventas :d5_kpi_total y ticket :d5_kpi_ticket
select prueba.ok(:'d5_sem_total'::numeric = :'d5_kpi_total'::numeric and :'d5_sem_total'::numeric = 10,
  'D5: el correo del lunes dice «Ventas» Ref 10 (sin el servicio del personal), lo mismo que sus indicadores');
select prueba.ok(:'d5_sem_avg'::numeric = :'d5_kpi_ticket'::numeric, 'D5: el ticket promedio del correo del lunes es el mismo que el de sus indicadores');

-- ============================================================================ D6
-- Turno que cruza la medianoche: la caja del miércoles 24/3/2027 abre a las 6 p. m., cobra Ref 10 a las 11 p. m. y Ref 25 a las
-- 12:30 a. m. y cierra a la 1 a. m. El cierre (y la regla del día del turno, K4) dice Ref 35 para ese turno; Gestión › Ventas,
-- Inicio, la meta del día y los indicadores dicen Ref 10 el 24 y Ref 25 el jueves 25 (un día en que quizá ni se abrió).
begin;
select x ->> 'mei' mei, x ->> 'sol' sol, x ->> 'gyozas' gyozas, x ->> 'hokage' hokage from prueba.dinero_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8102', 0, 0) as s1 \gset
select public.pos_open(:mei, '8101', null, 'Kai') as oa \gset
select public.pos_add(:mei, '8101', :oa, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8101', :oa) \g /dev/null
select public.pos_pay(:sol, '8102', :oa, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 10, 'device', 'Caja')), 'REF', false) \g /dev/null
select public.pos_open(:mei, '8101', null, 'Zoe') as ob \gset
select public.pos_add(:mei, '8101', :ob, jsonb_build_array(jsonb_build_object('dish_id', :hokage, 'qty', 1))) \g /dev/null
select public.pos_send(:mei, '8101', :ob) \g /dev/null
select public.pos_pay(:sol, '8102', :ob, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 25, 'device', 'Caja')), 'REF', false) \g /dev/null
reset role;
update public.pos_sessions set opened_at = timestamp '2027-03-24 18:00' at time zone 'America/Caracas' where id = :s1;
update public.pos_orders set opened_at = timestamp '2027-03-24 22:30' at time zone 'America/Caracas', closed_at = timestamp '2027-03-24 23:00' at time zone 'America/Caracas' where id = :oa;
update public.pos_orders set opened_at = timestamp '2027-03-24 23:50' at time zone 'America/Caracas', closed_at = timestamp '2027-03-25 00:30' at time zone 'America/Caracas' where id = :ob;
set role authenticated;
-- El cierre rehace las ventas de los días de sus pedidos (lo mismo que hace a la 1 a. m. del 25)
select public.pos_cash_close(:sol, '8102', '{"efectivo_usd": 35}'::jsonb, '') \g /dev/null
reset role;
select (public.pos_cash_summary_core(:s1) ->> 'sales')::numeric + (public.pos_cash_summary_core(:s1) ->> 'delivery')::numeric as d6_cierre,
       public.pos_dia_turno(timestamp '2027-03-25 00:30' at time zone 'America/Caracas') as d6_dia_turno_b,
       coalesce((select total from public.daily_sales where sale_date = date '2027-03-24'), 0) as d6_ventas_24,
       coalesce((select total from public.daily_sales where sale_date = date '2027-03-25'), 0) as d6_ventas_25,
       (public.meta_dia(date '2027-03-24') ->> 'vendido')::numeric as d6_meta_24 \gset
rollback;
\echo D6 · cierre del turno del 24: :d6_cierre · día del turno del cobro de las 12:30: :d6_dia_turno_b · Ventas en Gestión: 24 → :d6_ventas_24 · 25 → :d6_ventas_25 · meta del 24: :d6_meta_24
select prueba.ok(:'d6_ventas_24'::numeric = :'d6_cierre'::numeric and :'d6_meta_24'::numeric = :'d6_cierre'::numeric,
  'D6: lo cobrado después de medianoche cuenta para el día de su turno también en Gestión › Ventas y en la meta del día (Ref 35 el 24)');

-- ============================================================================ D7
-- K5 quedó en la alerta pero no en los indicadores: faltan $50 en la gaveta y sobran Bs 5.000 (Ref 50) en pago móvil. Al dueño le
-- llega «El cierre de caja no cuadra en Efectivo $, Pago móvil», pero Gestión › Inicio y el correo del lunes cuentan ese cierre como
-- uno que cuadra («Cierres de caja que no cuadran: 0 de 1»). Se lleva el cierre al 31/3/2027 para que sea el único de ese día.
begin;
select x ->> 'mei' mei, x ->> 'sol' sol from prueba.dinero_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8102', 50, 0) as s1 \gset
select public.pos_cash_close(:sol, '8102', '{"efectivo_usd": 0, "pago_movil": 5000}'::jsonb, 'Revisar') \g /dev/null
reset role;
select exists (select 1 from public.pos_reports where data ->> 'kind' = 'alerta' and data ->> 'clave' = 'cierre-' || :s1) as d7_alerta \gset
update public.pos_sessions set closed_at = timestamp '2027-03-31 23:00' at time zone 'America/Caracas' where id = :s1;
select (public.kpi_calc(date '2027-03-31', date '2027-03-31') -> 'control' ->> 'cierres')::int as d7_cierres,
       (public.kpi_calc(date '2027-03-31', date '2027-03-31') -> 'control' ->> 'cierres_fuera')::int as d7_fuera \gset
rollback;
\echo D7 · alerta enviada: :d7_alerta · indicadores: :d7_fuera de :d7_cierres cierres no cuadran
select prueba.ok(:'d7_alerta'::boolean and :d7_fuera = 1,
  'D7: el cierre al que le faltan $50 en efectivo (aunque sobren Ref 50 en pago móvil) cuenta como «no cuadra» en los indicadores, igual que en la alerta');

-- ============================================================================ D8
-- Verificación automática de Binance: Nami cobró Binance $10 sin referencia (o anotó Binance un pago que no fue por Binance) y
-- más tarde Rin cobró otro Binance $10 con la referencia TXAUD3B. Llega UN solo pago a Binance, el TXAUD3B. El emparejamiento
-- se lo da al cobro más viejo (el sin referencia) y deja «sin confirmar» al que sí trae la referencia exacta.
begin;
select x ->> 'mei' mei, x ->> 'sol' sol, x ->> 'gyozas' gyozas from prueba.dinero_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8102', 0, 0) \g /dev/null
select public.pos_open(:mei, '8101', null, 'Nami') as oa \gset
select public.pos_add(:mei, '8101', :oa, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8101', :oa) \g /dev/null
select public.pos_pay(:sol, '8102', :oa, jsonb_build_array(jsonb_build_object('method', 'binance', 'amount', 10, 'device', 'Caja')), 'REF', false) \g /dev/null
select public.pos_open(:mei, '8101', null, 'Rin') as ob \gset
select public.pos_add(:mei, '8101', :ob, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8101', :ob) \g /dev/null
select public.pos_pay(:sol, '8102', :ob, jsonb_build_array(jsonb_build_object('method', 'binance', 'amount', 10, 'reference', 'TXAUD3B', 'device', 'Caja')), 'REF', false) \g /dev/null
reset role;
update public.pos_payments set created_at = now() - interval '40 minutes' where order_id = :oa;
update public.pos_payments set created_at = now() - interval '10 minutes' where order_id = :ob;
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false) \g /dev/null
select public.pos_incoming_push(jsonb_build_array(jsonb_build_object('source', 'binance', 'tx_id', 'TXAUD3B', 'amount', 10, 'currency', 'USDT',
  'payer', 'Rin', 'received_at', now() - interval '8 minutes'))) \g /dev/null
reset role;
select (select verified_at is not null from public.pos_payments where order_id = :ob and method = 'binance') as d8_rin,
       (select verified_at is null from public.pos_payments where order_id = :oa and method = 'binance') as d8_nami \gset
rollback;
select prueba.ok(:'d8_rin'::boolean and :'d8_nami'::boolean,
  'D8: el pago que llegó a Binance con la referencia TXAUD3B confirma el cobro que tiene esa referencia, no otro del mismo monto');

-- ============================================================================ D9
-- Un adelanto que sale de la gaveta resta dos veces en Gestión: como «Salida de caja» y dentro de la nómina, que se cuenta con el
-- sueldo completo (el adelanto se le descuenta después en la quincena). En el Excel del contador resta una sola vez (la nómina va
-- neta). Se mira «Lo que queda» de los indicadores del 7/4/2027 antes y después del adelanto de $20 a Mei.
begin;
select x ->> 'mei' mei, x ->> 'sol' sol from prueba.dinero_preparar() x \gset
update public.employees set pay_quincena = 150 where id = :mei;
select (public.kpi_calc(date '2027-04-07', date '2027-04-07') -> 'costos' ->> 'queda')::numeric as d9_antes \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8102', 100, 0) \g /dev/null
-- La cajera le da $20 de la gaveta (salida, con su motivo) y el dueño lo anota en la cuenta de Mei para descontarlo de su quincena
select public.pos_cash_out(:sol, '8102', 'efectivo_usd', 20, 'Adelanto de sueldo a Mei') \g /dev/null
reset role;
update public.pos_payments set created_at = timestamp '2027-04-07 15:00' at time zone 'America/Caracas' where cash_out_reason = 'Adelanto de sueldo a Mei';
insert into public.pos_tab_moves (employee_id, kind, amount_ref, note, created_by) values (:mei, 'adelanto', 20, 'Adelanto de sueldo', 'dueno@prueba.test');
select (public.kpi_calc(date '2027-04-07', date '2027-04-07') -> 'costos' ->> 'queda')::numeric as d9_despues,
       (public.kpi_calc(date '2027-04-07', date '2027-04-07') -> 'costos' ->> 'salidas')::numeric as d9_salidas \gset
rollback;
\echo D9 · «Lo que queda» del día: antes :d9_antes · después del adelanto :d9_despues (salidas :d9_salidas)
select prueba.ok(:'d9_despues'::numeric = :'d9_antes'::numeric,
  'D9: un adelanto de sueldo que sale de la gaveta no es un gasto más: «Lo que queda» no baja por él (ya está en la nómina)');

-- ============================================================================ D10
-- Descuento mayor que la cuenta (la cajera escribe el total con servicio para regalarla: Ref 11 en una cuenta de Ref 10 + 1):
-- la base aplica Ref 10, pero el cierre impreso, la lista de descuentos del correo, la pantalla de la caja y los indicadores de
-- Gestión dicen Ref 11; los totales del correo y el resumen semanal dicen Ref 10. Se usa el 17/3/2027 (día sin otros pedidos).
begin;
select x ->> 'mei' mei, x ->> 'sol' sol, x ->> 'gyozas' gyozas, x ->> 'mesa' mesa from prueba.dinero_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8102', 0, 0) as s1 \gset
select public.pos_open(:mei, '8101', :mesa) as o1 \gset
select public.pos_add(:mei, '8101', :o1, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8101', :o1) \g /dev/null
select public.pos_discount(:sol, '8102', :o1, 11, 'Cortesía de la casa') \g /dev/null
select public.pos_pay(:sol, '8102', :o1, '[]'::jsonb, 'REF', false) \g /dev/null
reset role;
update public.pos_orders set closed_at = timestamp '2027-03-17 20:00' at time zone 'America/Caracas' where id = :o1;
select (select t.discount from public.pos_totals(:o1) t) as d10_aplicado,
       (public.pos_cash_summary_core(:s1) -> 'discounts' -> 0 ->> 'amount')::numeric as d10_caja,
       (public.pos_session_report(:s1) -> 'discounts' -> 0 ->> 'amount')::numeric as d10_correo_lista,
       (public.pos_session_report(:s1) -> 'totals' ->> 'discounts')::numeric as d10_correo_total,
       (public.kpi_calc(date '2027-03-17', date '2027-03-17') -> 'control' ->> 'descuentos')::numeric as d10_kpi,
       (public.pos_week_report(date '2027-03-15') -> 'totals' ->> 'discounts')::numeric as d10_semana \gset
rollback;
\echo D10 · aplicado :d10_aplicado · caja :d10_caja · lista del correo :d10_correo_lista · total del correo :d10_correo_total · indicadores :d10_kpi · semana :d10_semana
select prueba.ok(:'d10_caja'::numeric = :'d10_aplicado'::numeric and :'d10_correo_lista'::numeric = :'d10_aplicado'::numeric
  and :'d10_kpi'::numeric = :'d10_aplicado'::numeric and :'d10_correo_total'::numeric = :'d10_aplicado'::numeric and :'d10_semana'::numeric = :'d10_aplicado'::numeric,
  'D10: un descuento mayor que la cuenta sale en todas partes con lo que de verdad se descontó (Ref 10)');

-- ============================================================================ D11
-- El Excel del contador cuenta como pedidos los premios de las misiones (Ref 0); Gestión › Ventas, Inicio y el cierre no.
-- Día de prueba: 14/4/2027, con un pedido normal y un premio.
begin;
select x ->> 'mei' mei, x ->> 'sol' sol, x ->> 'gyozas' gyozas from prueba.dinero_preparar() x \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8102', 0, 0) as s1 \gset
select public.pos_open(:mei, '8101', null, 'Luz') as o1 \gset
select public.pos_add(:mei, '8101', :o1, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8101', :o1) \g /dev/null
select public.pos_pay(:sol, '8102', :o1, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 10, 'device', 'Caja')), 'REF', false) \g /dev/null
select public.pos_open(:mei, '8101', null, 'Premio de Mei') as o2 \gset
select public.pos_add(:mei, '8101', :o2, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 1))) \g /dev/null
select public.pos_send(:mei, '8101', :o2) \g /dev/null
reset role;
-- Lo que deja la tienda de misiones: el premio en Ref 0, cobrado y marcado como premio
update public.pos_items set unit_price = 0 where order_id = :o2;
update public.pos_orders set status = 'cobrada', premio = true, closed_by = :sol, session_id = :s1, rate = 100 where id = :o2;
update public.pos_orders set closed_at = timestamp '2027-04-14 20:00' at time zone 'America/Caracas' where id in (:o1, :o2);
select public.pos_sync_day(date '2027-04-14') \g /dev/null
select tickets as d11_gestion from public.daily_sales where sale_date = date '2027-04-14' \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false) \g /dev/null
select (d ->> 'tickets')::int as d11_excel from jsonb_array_elements(public.gestion_contador(date '2027-04-01') -> 'dias') d where d ->> 'fecha' = '2027-04-14' \gset
reset role;
rollback;
\echo D11 · pedidos del 14/4: Gestión :d11_gestion · Excel del contador :d11_excel
select prueba.ok(:d11_excel = :d11_gestion, 'D11: el Excel del contador cuenta los mismos pedidos que Gestión (sin los premios de Ref 0)');

