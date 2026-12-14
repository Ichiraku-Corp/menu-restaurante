-- El juego nunca frena un cobro (registros del 13/12): con la base lenta, revisar misiones o tirar el botín al cobrar pasaba de
-- los 8 s y la base cortaba el cobro entero. Aquí se simula una base lenta (las funciones del juego duermen) con un tope corto:
-- el cobro igual se hace; la revisión de misiones queda para el panel y el botín de la mesa queda pendiente y lo tira el panel
-- de quien la abrió, una sola vez. Cada bloque se deshace al final (incluidas las funciones dormilonas).
-- Correr sola: psql -d <base con todo instalado> -f supabase/pruebas/99-juego-no-frena.sql
\set ON_ERROR_STOP 1
\set QUIET 1

create schema if not exists prueba;
create or replace function prueba.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'FALLÓ: %', msg; end if;
  raise notice 'ok: %', msg;
end $$;
create or replace function prueba.jf_preparar() returns jsonb language plpgsql as $$
begin
  update public.pos_orders set status = 'anulada' where status = 'abierta';
  update public.pos_sessions set status = 'cerrada', closed_at = now() where status = 'abierta';
  insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
  insert into public.gestion_settings (id) values (1) on conflict do nothing;
  insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
    ('Mei Lenta', 'Maid nivel 1', false, extensions.crypt('8401', extensions.gen_salt('bf'))),
    ('Sol Lenta', 'Caja', true, extensions.crypt('8402', extensions.gen_salt('bf')));
  insert into public.pos_rates (rate_date, eur, source) values ((now() at time zone 'America/Caracas')::date, 100, 'prueba')
    on conflict (rate_date) do update set eur = 100;
  return jsonb_build_object('mei', (select max(id) from public.employees where name = 'Mei Lenta'),
    'sol', (select max(id) from public.employees where name = 'Sol Lenta'), 'gyozas', (select id from public.dishes where name = 'Gyozas'));
end $$;
create or replace function prueba.jf_intentar(q text) returns text language plpgsql as $$
begin
  execute q; return null;
exception when others then return sqlerrm;
end $$;

-- ============================================================================ 1
-- Revisar misiones tarda más que el tope del cobro: el cobro igual se hace
begin;
select x ->> 'mei' mei, x ->> 'sol' sol, x ->> 'gyozas' gyozas from prueba.jf_preparar() x \gset
-- (una secuencia cuenta las llamadas: lo que se anota en una tabla se deshace con el corte)
create sequence prueba.jf_llamadas;
create or replace function public.mis_revisar(p_emp bigint, p_fecha date, p_cierre boolean default false) returns int
language plpgsql security definer set search_path = public as $$
begin perform nextval('prueba.jf_llamadas'); perform pg_sleep(3); return 0; end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8402', 0, 0) \g /dev/null
select public.pos_open(:mei, '8401', null, 'Nami') as oa \gset
select public.pos_add(:mei, '8401', :oa, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8401', :oa) \g /dev/null
reset role;
select t.total as ta from public.pos_totals(:oa) t \gset
set role authenticated;
set statement_timeout = '1500ms';
select coalesce(prueba.jf_intentar(format('select public.pos_pay(%s, %L, %s, %L::jsonb, %L, false)', :sol, '8402', :oa,
  jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :ta, 'device', 'Caja')), 'REF')), '') as j1_error \gset
set statement_timeout = 0;
reset role;
select (select status = 'cobrada' from public.pos_orders where id = :oa) as j1_cobrada,
       (select last_value from prueba.jf_llamadas) as j1_llamadas \gset
rollback;
select prueba.ok(:'j1_error' = '', 'con la revisión de misiones lenta el cobro no da error: ' || coalesce(nullif(:'j1_error', ''), 'sin error'));
select prueba.ok(:'j1_cobrada'::boolean, 'la cuenta queda cobrada (las misiones las revisa el panel en su próxima vuelta)');
select prueba.ok(:'j1_llamadas'::int >= 1, 'sí se intentó revisar las misiones');

-- ============================================================================ 2
-- Tirar el botín de la mesa tarda más que el tope: el cobro se hace y la mesa queda pendiente; el panel la tira una sola vez
begin;
select x ->> 'mei' mei, x ->> 'sol' sol, x ->> 'gyozas' gyozas from prueba.jf_preparar() x \gset
create table prueba.jf_tiradas (order_id bigint, at timestamptz default clock_timestamp());
create or replace function public.mis_revisar(p_emp bigint, p_fecha date, p_cierre boolean default false) returns int
language plpgsql security definer set search_path = public as $$ begin return 0; end $$;
create or replace function public.drp_mesa_cobrada(p_order bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  if coalesce(current_setting('prueba.jf_lenta', true), '') = '1' then perform pg_sleep(3); end if;
  insert into prueba.jf_tiradas (order_id) values (p_order);
  return null;
end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8402', 0, 0) \g /dev/null
select public.pos_open(:mei, '8401', null, 'Rin') as ob \gset
select public.pos_add(:mei, '8401', :ob, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8401', :ob) \g /dev/null
reset role;
select t.total as tb from public.pos_totals(:ob) t \gset
select set_config('prueba.jf_lenta', '1', false) \g /dev/null
set role authenticated;
set statement_timeout = '1500ms';
select coalesce(prueba.jf_intentar(format('select public.pos_pay(%s, %L, %s, %L::jsonb, %L, false)', :sol, '8402', :ob,
  jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :tb, 'device', 'Caja')), 'REF')), '') as j2_error \gset
set statement_timeout = 0;
reset role;
select set_config('prueba.jf_lenta', '', false) \g /dev/null
select (select status = 'cobrada' from public.pos_orders where id = :ob) as j2_cobrada,
       (select count(*) from public.drp_mesas_pendientes where order_id = :ob) as j2_pendiente,
       (select count(*) from prueba.jf_tiradas where order_id = :ob) as j2_tiradas_antes \gset
select public.drp_pendientes_revisar(:mei) as j2_revisadas \gset
select public.drp_pendientes_revisar(:mei) as j2_revisadas_2 \gset
select (select count(*) from public.drp_mesas_pendientes where order_id = :ob) as j2_queda,
       (select count(*) from prueba.jf_tiradas where order_id = :ob) as j2_tiradas \gset
rollback;
select prueba.ok(:'j2_error' = '', 'con el botín lento el cobro no da error: ' || coalesce(nullif(:'j2_error', ''), 'sin error'));
select prueba.ok(:'j2_cobrada'::boolean and :'j2_pendiente'::int = 1 and :'j2_tiradas_antes'::int = 0,
  'la cuenta queda cobrada y la mesa queda pendiente de botín');
select prueba.ok(:'j2_revisadas'::int = 1 and :'j2_revisadas_2'::int = 0 and :'j2_queda'::int = 0 and :'j2_tiradas'::int = 1,
  'el panel de quien abrió la mesa tira el botín pendiente una sola vez');

-- ============================================================================ 3
-- Sin lentitud todo sigue igual: el botín se tira al cobrar y no queda nada pendiente
begin;
select x ->> 'mei' mei, x ->> 'sol' sol, x ->> 'gyozas' gyozas from prueba.jf_preparar() x \gset
create table prueba.jf_tiradas (order_id bigint, at timestamptz default clock_timestamp());
create or replace function public.drp_mesa_cobrada(p_order bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin insert into prueba.jf_tiradas (order_id) values (p_order); return null; end $$;
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_cash_open(:sol, '8402', 0, 0) \g /dev/null
select public.pos_open(:mei, '8401', null, 'Kai') as oc \gset
select public.pos_add(:mei, '8401', :oc, jsonb_build_array(jsonb_build_object('dish_id', :gyozas, 'qty', 1))) \g /dev/null
select public.pos_send(:mei, '8401', :oc) \g /dev/null
reset role;
select t.total as tc from public.pos_totals(:oc) t \gset
set role authenticated;
select public.pos_pay(:sol, '8402', :oc, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :tc, 'device', 'Caja')), 'REF', false) \g /dev/null
reset role;
select (select count(*) from prueba.jf_tiradas where order_id = :oc) as j3_tiradas,
       (select count(*) from public.drp_mesas_pendientes where order_id = :oc) as j3_pendiente \gset
rollback;
select prueba.ok(:'j3_tiradas'::int = 1 and :'j3_pendiente'::int = 0, 'sin lentitud, el botín se tira al cobrar como siempre y no queda pendiente');
select prueba.ok(not has_table_privilege('authenticated', 'public.drp_mesas_pendientes', 'select')
  and not has_function_privilege('authenticated', 'public.drp_pendientes_revisar(bigint)', 'execute'),
  'las mesas pendientes y su revisión no se pueden tocar desde una tablet');
\echo 'TODAS LAS PRUEBAS DE QUE EL JUEGO NO FRENA LOS COBROS PASARON'
