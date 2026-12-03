-- Hallazgos de la auditoría del 3/12 (personal, juegos e inventario): docs/auditoria-3-12-personal.md
-- Cada bloque reproduce un hallazgo y afirma lo CORRECTO: mientras no se arregle, ese bloque dice «FALLÓ: Pn …».
-- Cada bloque va en su propia transacción que se deshace al final, así un hallazgo no tapa a los demás y no queda nada.
-- ON_ERROR_STOP apagado a propósito: el archivo sigue con el bloque siguiente aunque uno falle (correr.sh sigue).
\set ON_ERROR_STOP 0
\set QUIET 1

-- ================================================================ P1: «Sé quien más vende del día» se da dos veces el mismo día
-- La caja se cierra a media tarde (cambio de turno) y se vuelve a abrir: cada cierre mide las misiones «del cierre» de todo
-- el día como si el día hubiera terminado. Al primer cierre la gana Mei; al segundo, Nami (que vendió más en la tarde).
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
update public.employees set juega_misiones = false;          -- solo juegan las de esta prueba
update public.mis_catalogo set activa = false;               -- el día no sortea otras misiones
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash, juega_misiones) values
  ('Mei P1', 'Maid nivel 1', false, extensions.crypt('8101', extensions.gen_salt('bf')), true),
  ('Nami P1', 'Maid nivel 1', false, extensions.crypt('8102', extensions.gen_salt('bf')), true),
  ('Sol P1', 'Cajera', true, extensions.crypt('8103', extensions.gen_salt('bf')), true);
select (select id from public.employees where name = 'Mei P1') mei, (select id from public.employees where name = 'Nami P1') nami,
       (select id from public.employees where name = 'Sol P1') sol, (select id from public.dishes where name = 'Tonkotsu') tonk,
       public.mis_hoy() hoy, exists (select 1 from public.pos_sessions where status = 'abierta') hay_caja \gset
update public.pos_orders set status = 'anulada' where status = 'abierta';   -- mesas que dejaron otras pruebas (traban el cierre)
delete from public.mis_dia where fecha = :'hoy';
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
\if :hay_caja
select public.pos_cash_close(:sol, '8103', '{"efectivo_usd": 0}'::jsonb, '') \g /dev/null
\endif
reset role;
insert into public.mis_dia (fecha, grupo, nivel, texto, tipo, params, puntos) values (:'hoy', 'meseras', 3, 'Sé quien más vende del día', 'top_ventas', '{}', 3);
set role authenticated;
-- Turno de la mañana: Mei vende 2 Tonkotsu grandes y la cajera cierra la caja
select public.pos_cash_open(:sol, '8103', 0, 0) \g /dev/null
select public.pos_open(:mei, '8101', null, 'P1 mañana') as o1 \gset
select public.pos_add(:mei, '8101', :o1, jsonb_build_array(jsonb_build_object('dish_id', :tonk, 'variant', 'Gr', 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8101', :o1) \g /dev/null
reset role;
select total as t1 from public.pos_totals(:o1) \gset
set role authenticated;
select public.pos_pay(:sol, '8103', :o1, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :t1, 'device', 'Caja')), 'REF', false, false) \g /dev/null
select public.pos_cash_close(:sol, '8103', jsonb_build_object('efectivo_usd', :t1), '') \g /dev/null
-- Turno de la tarde: se abre otra caja y Nami vende 4
select public.pos_cash_open(:sol, '8103', 0, 0) \g /dev/null
select public.pos_open(:nami, '8102', null, 'P1 tarde') as o2 \gset
select public.pos_add(:nami, '8102', :o2, jsonb_build_array(jsonb_build_object('dish_id', :tonk, 'variant', 'Gr', 'qty', 4))) \g /dev/null
select public.pos_send(:nami, '8102', :o2) \g /dev/null
reset role;
select total as t2 from public.pos_totals(:o2) \gset
set role authenticated;
select public.pos_pay(:sol, '8103', :o2, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :t2, 'device', 'Caja')), 'REF', false, false) \g /dev/null
select public.pos_cash_close(:sol, '8103', jsonb_build_object('efectivo_usd', :t2), '') \g /dev/null
reset role;
select string_agg(public.pos_emp_name(employee_id), ' y ' order by at) as ganadoras from public.mis_logros where fecha = :'hoy' and nivel = 3 and employee_id in (:mei, :nami) \gset
\echo P1 hoy ganaron «Sé quien más vende del día»: :ganadoras
select prueba.ok((select count(*) from public.mis_logros where fecha = :'hoy' and nivel = 3 and employee_id in (:mei, :nami)) = 1,
  'P1: «Sé quien más vende del día» se da a UNA sola maid por día, aunque la caja se cierre y se vuelva a abrir');
rollback;

-- ================================================================ P2: «Cierre de caja con diferencia menor a Ref 1» sin contar el efectivo
-- La cajera cierra contando solo un método que no tuvo movimiento (Zelle en 0) y deja el efectivo «sin contar» (la tablet lo
-- permite con un «¿Seguir así?»). La misión mira solo lo que se contó: queda cumplida aunque falte el efectivo.
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
update public.employees set juega_misiones = false;
update public.mis_catalogo set activa = false;
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash, juega_misiones) values
  ('Mei P2', 'Maid nivel 1', false, extensions.crypt('8201', extensions.gen_salt('bf')), true),
  ('Sol P2', 'Cajera', true, extensions.crypt('8203', extensions.gen_salt('bf')), true);
select (select id from public.employees where name = 'Mei P2') mei, (select id from public.employees where name = 'Sol P2') sol,
       (select id from public.dishes where name = 'Tonkotsu') tonk, public.mis_hoy() hoy,
       exists (select 1 from public.pos_sessions where status = 'abierta') hay_caja \gset
update public.pos_orders set status = 'anulada' where status = 'abierta';
delete from public.mis_dia where fecha = :'hoy';
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
\if :hay_caja
select public.pos_cash_close(:sol, '8203', '{"efectivo_usd": 0}'::jsonb, '') \g /dev/null
\endif
reset role;
insert into public.mis_dia (fecha, grupo, nivel, texto, tipo, params, puntos)
values (:'hoy', 'cajeras', 2, 'Cierre de caja con diferencia menor a Ref 1', 'cierre_cuadrado', '{"monto": 1}', 2);
set role authenticated;
select public.pos_cash_open(:sol, '8203', 0, 0) \g /dev/null
select public.pos_open(:mei, '8201', null, 'P2') as o1 \gset
select public.pos_add(:mei, '8201', :o1, jsonb_build_array(jsonb_build_object('dish_id', :tonk, 'variant', 'Gr', 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8201', :o1) \g /dev/null
reset role;
select total as t1 from public.pos_totals(:o1) \gset
set role authenticated;
select public.pos_pay(:sol, '8203', :o1, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :t1, 'device', 'Caja')), 'REF', false, false) \g /dev/null
-- Cierra contando solo Zelle (en 0); el efectivo (Ref :t1 esperado) queda sin contar
select public.pos_cash_close(:sol, '8203', '{"zelle": 0}'::jsonb, '') \g /dev/null
reset role;
select coalesce((select texto || ' (+' || puntos || ' puntos)' from public.mis_logros where employee_id = :sol and fecha = :'hoy' and nivel = 2), 'nada') as logro \gset
\echo P2 la cajera cerró sin contar el efectivo (Ref :t1 esperado) y ganó: :logro
select prueba.ok(not exists (select 1 from public.mis_logros where employee_id = :sol and fecha = :'hoy' and nivel = 2),
  'P2: cerrar sin contar el efectivo (que tenía dinero esperado) no cumple «Cierre de caja con diferencia menor a Ref 1»');
rollback;

-- ================================================================ P3: un «Salgo a descanso» repetido cuenta el descanso dos veces
-- La tablet manda la marca, la base la guarda, pero la respuesta no llega (internet lento): el botón se vuelve a activar y
-- la maid toca otra vez. pos_mark no revisa el orden de las marcas y perf_month empareja CADA salida con el primer regreso:
-- un descanso de 25 minutos cuenta como 50 y sale «descanso pasado» (con el máximo del mes, la deja sin servicio).
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala'), ('dueno@prueba.test', 'dueño') on conflict do nothing;
select (date_trunc('month', public.att_today()) - interval '1 month')::date + 9 as d \gset
insert into public.employees (name, job_title, pos_pin_hash, start_date, end_date, schedule) values
  ('Rin P3', 'Maid nivel 1', extensions.crypt('8301', extensions.gen_salt('bf')), :'d', :'d', '{}');
select id as rin from public.employees where name = 'Rin P3' \gset
-- La base acepta una segunda salida a descanso aunque a la maid le toque «Volví del descanso»
insert into public.attendance_events (employee_id, event_time, kind, source) values
  (:rin, now() - interval '3 hours', 'in', 'tablet'), (:rin, now() - interval '20 minutes', 'break_start', 'tablet');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_mark(:rin, '8301', 'break_start') -> 'next' as siguiente \gset
reset role;
\echo P3 la tablet aceptó otra «Salgo a descanso»; después le pide: :siguiente
delete from public.attendance_events where employee_id = :rin;
-- El día D: llegó 12:00, salió a descanso 15:00:00 (y la misma marca otra vez a las 15:00:08), volvió 15:25, se fue 22:00
insert into public.attendance_events (employee_id, event_time, kind, source)
select :rin, (:'d'::date + h::time) at time zone 'America/Caracas', k, 'tablet'
from (values ('12:00:00', 'in'), ('15:00:00', 'break_start'), ('15:00:08', 'break_start'), ('15:25:00', 'break_end'), ('22:00:00', 'out')) v(h, k);
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false) \g /dev/null
select (select x from jsonb_array_elements(public.perf_month(:'d') -> 'people') x where (x ->> 'employee_id')::bigint = :rin) as p \gset
reset role;
\echo P3 rendimiento de Rin: :p
select prueba.ok((:'p'::jsonb ->> 'break_over')::int = 0,
  'P3: un descanso de 25 minutos (con la salida marcada dos veces) no cuenta como descanso pasado');
rollback;

-- ================================================================ P4: salir después de medianoche tapa la falta (y la tardanza) del día siguiente
-- Kai trabaja el día D hasta las 00:30 (el turno cierra pasada la medianoche, como prevé la caja: pos_dia_turno). Esa salida
-- cae en el día D+1, y en D+1 (cuando tenía horario y NO vino) perf_month la toma como «primera marca»: día trabajado y sin falta.
begin;
insert into public.staff (email, role) values ('dueno@prueba.test', 'dueño') on conflict do nothing;
select (date_trunc('month', public.att_today()) - interval '1 month')::date + 9 as d \gset
insert into public.employees (name, job_title, start_date, end_date, schedule) values
  ('Kai P4', 'Maid nivel 1', :'d', :'d'::date + 1,
   '{"1": {"in": "12:00", "out": "23:00"}, "2": {"in": "12:00", "out": "23:00"}, "3": {"in": "12:00", "out": "23:00"}, "4": {"in": "12:00", "out": "23:00"},
     "5": {"in": "12:00", "out": "23:00"}, "6": {"in": "12:00", "out": "23:00"}, "7": {"in": "12:00", "out": "23:00"}}');
select id as kai from public.employees where name = 'Kai P4' \gset
insert into public.attendance_events (employee_id, event_time, kind, source) values
  (:kai, (:'d'::date + time '11:55') at time zone 'America/Caracas', 'in', 'tablet'),
  (:kai, (:'d'::date + 1 + time '00:30') at time zone 'America/Caracas', 'out', 'tablet');   -- salida del turno de D
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false) \g /dev/null
select (select x from jsonb_array_elements(public.perf_month(:'d') -> 'people') x where (x ->> 'employee_id')::bigint = :kai) as p \gset
reset role;
\echo P4 rendimiento de Kai: :p
select prueba.ok((:'p'::jsonb ->> 'absent')::int = 1 and (:'p'::jsonb ->> 'worked')::int = 1,
  'P4: la salida de las 00:30 es del turno de D; el día D+1, que tenía horario y no vino, es falta (1 día trabajado y 1 falta)');
rollback;

-- ================================================================ P5: lo cobrado pasada la medianoche cuenta para las misiones del día siguiente
-- Una mesa del turno de D se cobra a las 00:20 (la caja dice que es del turno de D: pos_dia_turno). Para las misiones es del
-- día D+1: no le suma a Mei en D, y le cumple de una vez la misión de D+1 (puntos y ficha) antes de empezar ese día.
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
update public.employees set juega_misiones = false;
update public.mis_catalogo set activa = false;
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash, juega_misiones) values
  ('Mei P5', 'Maid nivel 1', false, extensions.crypt('8501', extensions.gen_salt('bf')), true),
  ('Sol P5', 'Cajera', true, extensions.crypt('8503', extensions.gen_salt('bf')), true);
select (select id from public.employees where name = 'Mei P5') mei, (select id from public.employees where name = 'Sol P5') sol,
       (select id from public.dishes where name = 'Tonkotsu') tonk, public.mis_hoy() - 2 as d,
       not exists (select 1 from public.pos_sessions where status = 'abierta') hay_que_abrir \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
\if :hay_que_abrir
select public.pos_cash_open(:sol, '8503', 0, 0) \g /dev/null
\endif
select public.pos_open(:mei, '8501', null, 'P5') as o1 \gset
select public.pos_add(:mei, '8501', :o1, jsonb_build_array(jsonb_build_object('dish_id', :tonk, 'variant', 'Gr', 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8501', :o1) \g /dev/null
reset role;
select total as t1 from public.pos_totals(:o1) \gset
set role authenticated;
select public.pos_pay(:sol, '8503', :o1, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :t1, 'device', 'Caja')), 'REF', false, false) \g /dev/null
reset role;
-- La mesa se abrió el día D a las 23:30 y se cobró a las 00:20 (ya es D+1 en el reloj, pero sigue siendo el turno de D)
update public.pos_orders set opened_at = (:'d'::date + time '23:30') at time zone 'America/Caracas',
                             closed_at = (:'d'::date + 1 + time '00:20') at time zone 'America/Caracas' where id = :o1;
update public.pos_items set created_at = (:'d'::date + time '23:35') at time zone 'America/Caracas',
                            sent_at = (:'d'::date + time '23:36') at time zone 'America/Caracas' where order_id = :o1;
delete from public.mis_logros where employee_id = :mei;
delete from public.mis_dia where fecha = :'d'::date + 1;
insert into public.mis_dia (fecha, grupo, nivel, texto, tipo, params, puntos)
values (:'d'::date + 1, 'meseras', 1, 'Cierra 1 comanda de $20 o más', 'comandas', '{"n": 1, "monto": 20}', 1);
select public.mis_revisar(:mei, :'d'::date + 1, false) \g /dev/null
select (select public.pos_dia_turno(closed_at) from public.pos_orders where id = :o1) as dia_turno,
       public.mis_venta_dia(:mei, :'d') as venta_d, public.mis_venta_dia(:mei, :'d'::date + 1) as venta_d1 \gset
select coalesce((select texto || ' (+' || puntos || ' punto y 1 ficha)' from public.mis_logros where employee_id = :mei and fecha = :'d'::date + 1), 'nada') as logro \gset
\echo P5 la caja dice que la mesa es del turno del :dia_turno ; misiones: venta del día D = :venta_d, del día D+1 = :venta_d1 ; misión de D+1 cumplida: :logro
select prueba.ok(public.mis_venta_dia(:mei, :'d') > 0
  and not exists (select 1 from public.mis_logros where employee_id = :mei and fecha = :'d'::date + 1),
  'P5: la mesa cobrada a las 00:20 cuenta para las misiones del turno de D (como en la caja) y no cumple la misión de D+1');
rollback;

-- ================================================================ P6: un nivel de estrellas ganado se pierde si el cliente cambia su opinión
-- «El total puede bajar, pero un nivel ganado no se pierde» (misiones.sql). Pero el nivel se recalcula cada vez con las notas
-- de hoy: si un cliente cambia su 5 por un 1 (opinion_enviar deja cambiarla 3 veces en 30 días), la historia se reescribe.
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash, juega_misiones) values
  ('Zoe P6', 'Maid nivel 1', false, extensions.crypt('8601', extensions.gen_salt('bf')), true);
select (select id from public.employees where name = 'Zoe P6') zoe, (select id from public.dishes where name = 'Tonkotsu') tonk \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_open(:zoe, '8601', null, 'P6 a') as oa \gset
select public.pos_add(:zoe, '8601', :oa, jsonb_build_array(jsonb_build_object('dish_id', :tonk, 'variant', 'Gr', 'qty', 1))) \g /dev/null
select public.pos_open(:zoe, '8601', null, 'P6 b') as ob \gset
select public.pos_add(:zoe, '8601', :ob, jsonb_build_array(jsonb_build_object('dish_id', :tonk, 'variant', 'Gr', 'qty', 1))) \g /dev/null
select public.pos_open(:zoe, '8601', null, 'P6 c') as oc \gset
select public.pos_add(:zoe, '8601', :oc, jsonb_build_array(jsonb_build_object('dish_id', :tonk, 'variant', 'Gr', 'qty', 1))) \g /dev/null
reset role;
-- Tres clientes le dan 5 estrellas en tres días distintos: llega a 3 ⭐, el nivel 1 («Debut»)
insert into public.opiniones (order_id, token, rating, answered_at, updated_at, created_at) values
  (:oa, 'p6-a', 5, now() - interval '5 days', now() - interval '5 days', now() - interval '5 days'),
  (:ob, 'p6-b', 5, now() - interval '4 days', now() - interval '4 days', now() - interval '4 days'),
  (:oc, 'p6-c', 5, now() - interval '3 days', now() - interval '3 days', now() - interval '3 days');
select (public.mis_estrellas(:zoe, public.mis_hoy()) ->> 'nivel')::int as nivel_antes \gset
-- El segundo cliente cambia su 5 por un 1
select public.opinion_enviar('p6-b', 1, 'cambié de opinión') \g /dev/null
select (public.mis_estrellas(:zoe, public.mis_hoy()) ->> 'nivel')::int as nivel_despues \gset
\echo P6 nivel de Zoe antes: :nivel_antes, después de que el cliente cambió su opinión: :nivel_despues
select prueba.ok(:nivel_antes = 1 and :nivel_despues = 1, 'P6: el nivel de estrellas que Zoe ya ganó no se pierde cuando un cliente cambia su opinión');
rollback;

-- ================================================================ P7: un tamaño sin receta descuenta la receta de OTRO tamaño en lo de afuera
-- La regla del 25/11 (inv_sales_consumption y 99-arr-gestion.sql): un tamaño sin receta no descuenta nada (sale «sin receta»).
-- inv_consume_item (lo de afuera, al enviar) todavía cae en la receta de cualquier otro tamaño (min(variant)).
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Luz P7', 'Maid nivel 1', false, extensions.crypt('8701', extensions.gen_salt('bf')));
select id as luz from public.employees where name = 'Luz P7' \gset
insert into public.ingredients (name, buy_unit, buy_qty, buy_price, zone, inv_active, stock_qty) values ('Lata P7', 'unidad', 1, 1, 'afuera', true, 10)
  returning id as lata \gset
insert into public.dishes (category_id, name, price, variants, available)
select min(id), 'Refresco P7', 3, '[{"label":"Lata","price":3},{"label":"Botella","price":5}]', true from public.categories returning id as refr \gset
insert into public.recipe_items (dish_id, variant, ingredient_id, qty, unit) values (:refr, 'Lata', :lata, 1, 'unidad');   -- solo la Lata tiene receta
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select public.pos_open(:luz, '8701', null, 'P7') as o1 \gset
select public.pos_add(:luz, '8701', :o1, jsonb_build_array(jsonb_build_object('dish_id', :refr, 'variant', 'Botella', 'qty', 2))) \g /dev/null
select public.pos_send(:luz, '8701', :o1) \g /dev/null
reset role;
select stock_qty as quedan from public.ingredients where id = :lata \gset
\echo P7 latas en inventario después de vender 2 Botellas (que no tienen receta): :quedan (eran 10)
select prueba.ok((select stock_qty from public.ingredients where id = :lata) = 10,
  'P7: vender 2 Botellas (tamaño sin receta) no descuenta latas de la receta de la Lata');
rollback;

-- ================================================================ P8: el día que el local no abrió cuenta como falta para todas
-- No hay cómo decir «ese día cerramos» (feriado, 24 o 31 de diciembre): si nadie marcó y la caja no se abrió, a cada una con
-- horario ese día le sale una falta. Con la regla de 1 falta al mes, todas pasan a «No cumple» (y el botón «Poner 0 %»).
begin;
insert into public.staff (email, role) values ('dueno@prueba.test', 'dueño') on conflict do nothing;
select (date_trunc('month', public.att_today()) - interval '1 month')::date + 9 as d \gset
insert into public.employees (name, job_title, start_date, end_date, schedule) values
  ('Kai P8', 'Maid nivel 1', :'d', :'d'::date + 2,
   '{"1": {"in": "12:00"}, "2": {"in": "12:00"}, "3": {"in": "12:00"}, "4": {"in": "12:00"}, "5": {"in": "12:00"}, "6": {"in": "12:00"}, "7": {"in": "12:00"}}');
select id as kai from public.employees where name = 'Kai P8' \gset
-- Trabajó D y D+2; el día D+1 el local no abrió: nadie marcó y no hubo caja
delete from public.attendance_events where (event_time at time zone 'America/Caracas')::date = :'d'::date + 1;
delete from public.pos_sessions where (opened_at at time zone 'America/Caracas')::date = :'d'::date + 1;
insert into public.attendance_events (employee_id, event_time, kind, source) values
  (:kai, (:'d'::date + time '11:55') at time zone 'America/Caracas', 'in', 'tablet'),
  (:kai, (:'d'::date + time '22:00') at time zone 'America/Caracas', 'out', 'tablet'),
  (:kai, (:'d'::date + 2 + time '11:55') at time zone 'America/Caracas', 'in', 'tablet'),
  (:kai, (:'d'::date + 2 + time '22:00') at time zone 'America/Caracas', 'out', 'tablet');
update public.gestion_settings set perf_rules = '{"max_late": 3, "max_absent": 0, "max_break_over": 3, "max_no_uniform": 2}';
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false) \g /dev/null
select (select x from jsonb_array_elements(public.perf_month(:'d') -> 'people') x where (x ->> 'employee_id')::bigint = :kai) as p \gset
reset role;
\echo P8 rendimiento de Kai (el día D+1 el local no abrió): :p
select prueba.ok((:'p'::jsonb ->> 'absent')::int = 0, 'P8: el día que el local no abrió (nadie marcó, no hubo caja) no es falta');
rollback;

-- ================================================================ P9: pedir un premio en su día libre le corta la racha
-- La racha cuenta como «día de trabajo» cualquier día en que anotó un plato o cerró un pedido, también el pedido del premio
-- de la máquina (Ref 0). mis_trabajo y mis_dias_trabajados ya no lo cuentan («pedir un premio de la máquina no cuenta»).
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash, juega_misiones) values
  ('Nami P9', 'Maid nivel 1', false, extensions.crypt('8901', extensions.gen_salt('bf')), true),
  ('Sol P9', 'Cajera', true, extensions.crypt('8903', extensions.gen_salt('bf')), true);
select (select id from public.employees where name = 'Nami P9') nami, (select id from public.employees where name = 'Sol P9') sol,
       (select id from public.dishes where name = 'Tonkotsu') tonk, (select id from public.dishes where name = 'Taiyaki') taiyaki,
       public.mis_hoy() hoy, not exists (select 1 from public.pos_sessions where status = 'abierta') hay_que_abrir \gset
insert into public.tienda_items (nombre, puntos, dish_id, ventana) values ('Taiyaki P9', 5, :taiyaki, 'fija') returning id as premio \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
\if :hay_que_abrir
select public.pos_cash_open(:sol, '8903', 0, 0) \g /dev/null
\endif
-- Trabajó hace 3 días, hace 2 días y hoy (anotó en sus mesas); ayer era su día libre, pero pasó y pidió su premio
select public.pos_open(:nami, '8901', null, 'P9 a') as oa \gset
select public.pos_add(:nami, '8901', :oa, jsonb_build_array(jsonb_build_object('dish_id', :tonk, 'variant', 'Gr', 'qty', 1))) \g /dev/null
select public.pos_open(:nami, '8901', null, 'P9 b') as ob \gset
select public.pos_add(:nami, '8901', :ob, jsonb_build_array(jsonb_build_object('dish_id', :tonk, 'variant', 'Gr', 'qty', 1))) \g /dev/null
select public.pos_open(:nami, '8901', null, 'P9 c') as oc \gset
select public.pos_add(:nami, '8901', :oc, jsonb_build_array(jsonb_build_object('dish_id', :tonk, 'variant', 'Gr', 'qty', 1))) \g /dev/null
reset role;
select public.tienda_entregar(:nami, '8901', :premio, 0, false, '', false) -> 'order_id' as op \gset
update public.pos_items set created_at = (:'hoy'::date - 3 + time '13:00') at time zone 'America/Caracas' where order_id = :oa;
update public.pos_items set created_at = (:'hoy'::date - 2 + time '13:00') at time zone 'America/Caracas' where order_id = :ob;
update public.pos_items set created_at = (:'hoy'::date - 1 + time '13:00') at time zone 'America/Caracas' where order_id = :op;
update public.pos_orders set opened_at = (:'hoy'::date - 1 + time '13:00') at time zone 'America/Caracas',
                             closed_at = (:'hoy'::date - 1 + time '13:01') at time zone 'America/Caracas' where id = :op;
delete from public.mis_logros where employee_id = :nami;
insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos) values
  (:nami, :'hoy'::date - 3, 1, 'fácil', 1), (:nami, :'hoy'::date - 2, 1, 'fácil', 1), (:nami, :'hoy', 1, 'fácil', 1);
select public.mis_medir(:nami, :'hoy', 'racha', '{"dias": 3, "nivel": 1}') as r \gset
\echo P9 racha de Nami (3 días de trabajo seguidos con la fácil; ayer solo pidió un premio): :r
select prueba.ok((:'r'::jsonb ->> 'actual')::int >= 3, 'P9: el día libre en que solo pidió un premio no le corta la racha de 3 días con la misión fácil');
rollback;
