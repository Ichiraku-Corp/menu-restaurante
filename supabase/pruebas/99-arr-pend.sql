-- Pendientes del 5/12 (Edgar: «hagamos todo»). Todo en una transacción que se deshace.
--   P1 (A2) un descuento con nada enviado todavía (los platos siguen en el carrito de la tablet) se guardaba en Ref 0 sin avisar
--      y se cobraba la cuenta completa: ahora pide enviarlos primero. Con platos enviados se aplica hasta el subtotal, como
--      siempre (D10: sin rechazarlo, así se regala una cuenta entera)
--   P2 mis_estado mide cada misión una sola vez (mis_revisar la medía para ver si se cumplió y la pantalla la volvía a medir);
--      la racha se mide de nuevo porque depende de lo que se acaba de cumplir. Después, mis_revisar (un cobro en la misma
--      transacción) vuelve a medir de verdad
--   P3 (H6) Rendimiento del mes: las ventas por persona van por día de turno y con la regla de «Mis ventas» y los Tops (lo
--      cobrado a las 00:30 del día 1 es del mes anterior; su propia comida «a cuenta» no cuenta)
--   P4 el número de orden («ORDEN #») sigue el día de turno: pasada la medianoche no vuelve a 1, con o sin internet
--   P5 los productos de la tienda del menú cuentan para quien los anota (Edgar, 6/12) y el historial de «Mis ventas» dice lo
--      que pagó el cliente (con servicio y delivery)
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Luz Pend', 'Caja', true, extensions.crypt('7301', extensions.gen_salt('bf', 4)));
select (select id from public.employees where name = 'Luz Pend') luz, (select id from public.dishes where name = 'Teuchi') teuchi \gset

-- ============================================================================ P1
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) is null;
select public.pos_open(:luz, '7301', null, 'Kai') as o1 \gset
select prueba.falla(format('select public.pos_discount(%s, %L, %s, %s, %L)', :luz, '7301', :o1, 5, 'Cortesía de la casa'),
  'Todavía no hay platos enviados', 'P1 un descuento con nada enviado todavía pide enviar los platos primero (antes quedaba en Ref 0)');
select public.pos_discount(:luz, '7301', :o1, 0, '') is null;
select public.pos_add(:luz, '7301', :o1, jsonb_build_array(jsonb_build_object('dish_id', :teuchi, 'variant', 'Peq', 'qty', 1))) \g /dev/null
select public.pos_send(:luz, '7301', :o1) \g /dev/null
select public.pos_discount(:luz, '7301', :o1, 5, 'Cortesía de la casa') is null;
reset role;
select prueba.ok((select discount from public.pos_orders where id = :o1) = 5 and (select t.discount from public.pos_totals(:o1) t) = 5,
  'P1 quitarlo (0) se puede siempre y, enviado el plato, el mismo descuento se guarda y se aplica (Ref 5)');
set role authenticated;
select public.pos_discount(:luz, '7301', :o1, 1000, 'Cortesía del dueño') is null;
reset role;
select prueba.ok((select discount from public.pos_orders where id = :o1) = (select t.subtotal from public.pos_totals(:o1) t)
                 and (select t.total from public.pos_totals(:o1) t) = 0,
  'P1 uno mayor que la cuenta se sigue aplicando hasta el subtotal, sin rechazarlo (D10), y la cuenta queda en Ref 0');

-- ============================================================================ P2
insert into public.employees (name, job_title, pos_pin_hash) values ('Rin Pend', 'Maid', extensions.crypt('7302', extensions.gen_salt('bf', 4)));
select id as rin from public.employees where name = 'Rin Pend' \gset
-- Se cuentan las medidas con un envoltorio de mis_medir (solo en esta transacción)
alter function public.mis_medir(bigint, date, text, jsonb) rename to mis_medir_real;
create function public.mis_medir(p_emp bigint, p_fecha date, p_tipo text, p_params jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform set_config('prueba.medidas', (coalesce(nullif(current_setting('prueba.medidas', true), ''), '0')::int + 1)::text, true);
  return public.mis_medir_real(p_emp, p_fecha, p_tipo, p_params);
end $$;
select set_config('prueba.medidas', '0', true) is null;
set role authenticated;
select jsonb_array_length(public.mis_estado(:rin, '7302') -> 'misiones') as n_mis \gset
reset role;
select current_setting('prueba.medidas')::int as n_medidas,
       (select count(*) from public.com_misiones(:rin, public.mis_hoy()) d where d.tipo = 'racha') as n_racha \gset
\echo P2 · misiones :n_mis · medidas :n_medidas · rachas :n_racha
select prueba.ok(:n_mis > 0 and :n_medidas <= :n_mis + :n_racha,
  'P2 mis_estado mide cada misión una sola vez (' || :n_medidas || ' medidas para ' || :n_mis || ' misiones)');
select prueba.ok(coalesce(current_setting('ichiraku.mis_cache', true), '') = '' and coalesce(current_setting('ichiraku.mis_medidas', true), '') = '',
  'P2 al terminar, mis_estado apaga la memoria de medidas (lo que venga después en la misma transacción mide de verdad)');
select set_config('prueba.medidas', '0', true) is null;
select public.mis_revisar(:rin, public.mis_hoy(), false) is null;
select prueba.ok(current_setting('prueba.medidas')::int > 0, 'P2 y mis_revisar, fuera de mis_estado, vuelve a medir');

-- ============================================================================ P3
create or replace function prueba.pe_cuenta(p_emp bigint, p_at timestamptz, p_monto numeric) returns bigint
language plpgsql as $$
declare oid bigint;
begin
  insert into public.pos_orders (kind, status, opened_by, opened_at, closed_by, closed_at)
  values ('llevar', 'cobrada', p_emp, p_at - interval '30 minutes', p_emp, p_at) returning id into oid;
  insert into public.pos_items (order_id, dish_id, name, variant, qty, unit_price, status, created_by, created_at, sent_at)
  select oid, d.id, d.name, '', 1, p_monto, 'enviado', p_emp, p_at - interval '20 minutes', p_at - interval '20 minutes'
  from public.dishes d where d.name = 'Teuchi';
  return oid;
end $$;
insert into public.staff (email, role) values ('dueno@prueba.test', 'dueño') on conflict do nothing;
insert into public.attendance_events (employee_id, event_time, kind, source) values (:luz, timestamp '2027-05-10 12:00' at time zone 'America/Caracas', 'in', 'tablet');
select prueba.pe_cuenta(:luz, timestamp '2027-05-31 23:00' at time zone 'America/Caracas', 10) is null;
select prueba.pe_cuenta(:luz, timestamp '2027-06-01 00:30' at time zone 'America/Caracas', 20) is null;   -- turno del 31/5: es de mayo
select prueba.pe_cuenta(:luz, timestamp '2027-06-01 12:00' at time zone 'America/Caracas', 40) is null;
select prueba.pe_cuenta(:luz, timestamp '2027-05-20 13:00' at time zone 'America/Caracas', 80) as consumo \gset
insert into public.pos_payments (order_id, method, currency, amount, amount_ref, tab_employee_id) values (:consumo, 'cuenta', 'REF', 80, 80, :luz);
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) is null;
select (select (x ->> 'sales')::numeric from jsonb_array_elements(public.perf_month(date '2027-05-01') -> 'people') x where (x ->> 'employee_id')::bigint = :luz) as mayo,
       (select (x ->> 'sales')::numeric from jsonb_array_elements(public.perf_month(date '2027-06-01') -> 'people') x where (x ->> 'employee_id')::bigint = :luz) as junio \gset
reset role;
\echo P3 · mayo :mayo · junio :junio
select prueba.ok(:mayo = 30 and :junio = 40, 'P3 Rendimiento del mes: ventas por día de turno y con la regla de «Mis ventas» (mayo ' || :mayo || ' = 10 + 20 de las 00:30; junio ' || :junio || '; su comida a cuenta no cuenta)');

-- ============================================================================ P4
insert into public.staff (email, role) values ('puente@prueba.test', 'impresora') on conflict do nothing;
select public.pos_turno_desde(public.pos_dia_turno(now())) as t0 \gset
insert into public.pos_orders (kind, label, status, opened_by, opened_at, day_number) values
  ('llevar', 'Zoe', 'anulada', :luz, :'t0'::timestamptz + interval '1 minute', 900),
  ('llevar', 'Zoe', 'anulada', :luz, :'t0'::timestamptz - interval '1 minute', 5000);
select prueba.ok(public.pos_next_number() = 901, 'P4 el siguiente número de orden cuenta todo el día de turno (desde las 6 a. m.), no el de ayer');
insert into public.pos_orders (kind, label, status, opened_by, opened_at, day_number)
  values ('llevar', 'Kai', 'anulada', :luz, timestamp '2026-07-10 23:30' at time zone 'America/Caracas', 77);   -- (en el pasado: el puente no acepta horas futuras)
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false) is null;
select (public.pos_offline_sync(jsonb_build_object('uuid', 'pend-num-0010', 'at', timestamp '2026-07-11 00:10' at time zone 'America/Caracas', 'device', 'Tablet',
  'emp', :luz, 'pin', '7301', 'order', jsonb_build_object('tmp', 'sr-pend-0010', 'kind', 'llevar', 'label', 'Rin'),
  'items', jsonb_build_array(jsonb_build_object('dish_id', :teuchi, 'name', 'Teuchi', 'qty', 1)))) ->> 'order_id')::bigint as onoche \gset
reset role;
select prueba.ok((select day_number from public.pos_orders where id = :onoche) = 78,
  'P4 sin internet, un pedido de las 00:10 sigue la numeración de esa noche (78), no vuelve a 1');

-- ============================================================================ P5
insert into public.categories (name) select 'Tienda' where not exists (select 1 from public.categories where name = 'Tienda');
insert into public.dishes (name, price, category_id) values ('Pulsera Pend', 3, (select id from public.categories where name = 'Tienda' order by id limit 1))
  returning id as pulsera \gset
insert into public.pos_orders (kind, label, status, opened_by, opened_at, closed_by, closed_at, service_pct)
  values ('llevar', 'Zoe', 'cobrada', :rin, now() - interval '30 minutes', :luz, now(), 10) returning id as ot \gset
insert into public.pos_items (order_id, dish_id, name, variant, qty, unit_price, status, created_by, created_at, sent_at) values
  (:ot, :teuchi, 'Teuchi', '', 1, 10, 'enviado', :rin, now() - interval '25 minutes', now() - interval '25 minutes'),
  (:ot, :pulsera, 'Pulsera Pend', '', 1, 3, 'enviado', :luz, now() - interval '5 minutes', now() - interval '5 minutes');
select prueba.ok((select coalesce(sum(monto), 0) from public.mis_items_rango(:rin, public.mis_hoy(), public.mis_hoy()) where order_id = :ot) = 10
                 and (select coalesce(sum(monto), 0) from public.mis_items_rango(:luz, public.mis_hoy(), public.mis_hoy()) where order_id = :ot) = 3,
  'P5 la pulsera que anotó la cajera en la cuenta de la maid cuenta para la cajera (Ref 3); el resto de la cuenta, para la maid (Ref 10)');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) is null;
select (select x from jsonb_array_elements(public.mis_ventas(:rin, '7302') -> 'comandas') x where (x ->> 'id')::bigint = :ot) as hrin,
       (select x from jsonb_array_elements(public.mis_ventas(:luz, '7301') -> 'comandas') x where (x ->> 'id')::bigint = :ot) as hluz \gset
reset role;
\echo P5 · maid :hrin · cajera :hluz
select prueba.ok((:'hrin'::jsonb ->> 'monto')::numeric = 10 and (:'hrin'::jsonb ->> 'pagado')::numeric = (select total from public.pos_totals(:ot))
                 and (select total from public.pos_totals(:ot)) = 14.30,
  'P5 en el historial de la maid, su cuenta dice lo que pagó el cliente: Ref 14,30 (Ref 13 + 10 % de servicio); sus ventas siguen en Ref 10');
select prueba.ok((:'hluz'::jsonb ->> 'monto')::numeric = 3 and (:'hluz'::jsonb ->> 'pagado')::numeric = 3,
  'P5 en el historial de la cajera, esa cuenta (que no es suya) dice solo lo de su pulsera: Ref 3');

select set_config('request.jwt.claims', '', false) is null;
rollback;
