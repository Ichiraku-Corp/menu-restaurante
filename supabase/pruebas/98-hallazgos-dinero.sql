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
  insert into public.staff (email, role) values ('tablet@prueba.test', 'sala'), ('puente@prueba.test', 'impresora') on conflict do nothing;
  insert into public.gestion_settings (id) values (1) on conflict do nothing;
  update public.gestion_settings set service_pct = 10;
  insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
    ('Mei Dinero', 'Maid nivel 1', false, extensions.crypt('8101', extensions.gen_salt('bf'))),
    ('Sol Dinero', 'Caja', true, extensions.crypt('8102', extensions.gen_salt('bf')));
  insert into public.pos_rates (rate_date, eur, source) values ((now() at time zone 'America/Caracas')::date, 100, 'prueba')
    on conflict (rate_date) do update set eur = 100;
  select jsonb_build_object('mei', (select id from public.employees where name = 'Mei Dinero'), 'sol', (select id from public.employees where name = 'Sol Dinero'),
    'gyozas', (select id from public.dishes where name = 'Gyozas'), 'hokage', (select id from public.dishes where name = 'Hokage'),
    'mesa', (select id from public.pos_tables where active order by id limit 1), 'mesa2', (select id from public.pos_tables where active order by id limit 1 offset 1)) into r;
  return r;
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
select (:'sem'::jsonb -> 'totals' ->> 'total')::numeric as d3_sem_total, (:'kpi'::jsonb -> 'actual' -> 'ventas' ->> 'total')::numeric as d3_kpi_total,
       (:'sem'::jsonb -> 'totals' ->> 'avg')::numeric as d3_sem_avg, (:'kpi'::jsonb -> 'actual' -> 'ventas' ->> 'ticket')::numeric as d3_kpi_ticket \gset
rollback;
\echo D3 · correo semanal: Ventas :d3_sem_total y ticket :d3_sem_avg · indicadores del mismo correo: Ventas :d3_kpi_total y ticket :d3_kpi_ticket
select prueba.ok(:'d3_sem_total'::numeric = :'d3_kpi_total'::numeric and :'d3_sem_total'::numeric = 10,
  'D3: el correo del lunes dice «Ventas» Ref 10 (sin el servicio del personal), lo mismo que sus indicadores');
select prueba.ok(:'d3_sem_avg'::numeric = :'d3_kpi_ticket'::numeric, 'D3: el ticket promedio del correo del lunes es el mismo que el de sus indicadores');

-- ============================================================================ D4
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
select (select t.discount from public.pos_totals(:o1) t) as d4_aplicado,
       (public.pos_cash_summary_core(:s1) -> 'discounts' -> 0 ->> 'amount')::numeric as d4_caja,
       (public.pos_session_report(:s1) -> 'discounts' -> 0 ->> 'amount')::numeric as d4_correo_lista,
       (public.pos_session_report(:s1) -> 'totals' ->> 'discounts')::numeric as d4_correo_total,
       (public.kpi_calc(date '2027-03-17', date '2027-03-17') -> 'control' ->> 'descuentos')::numeric as d4_kpi,
       (public.pos_week_report(date '2027-03-15') -> 'totals' ->> 'discounts')::numeric as d4_semana \gset
rollback;
\echo D4 · aplicado :d4_aplicado · caja :d4_caja · lista del correo :d4_correo_lista · total del correo :d4_correo_total · indicadores :d4_kpi · semana :d4_semana
select prueba.ok(:'d4_caja'::numeric = :'d4_aplicado'::numeric and :'d4_correo_lista'::numeric = :'d4_aplicado'::numeric
  and :'d4_kpi'::numeric = :'d4_aplicado'::numeric and :'d4_correo_total'::numeric = :'d4_aplicado'::numeric and :'d4_semana'::numeric = :'d4_aplicado'::numeric,
  'D4: un descuento mayor que la cuenta sale en todas partes con lo que de verdad se descontó (Ref 10)');
