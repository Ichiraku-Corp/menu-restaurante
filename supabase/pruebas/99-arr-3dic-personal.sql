-- Arreglos de la auditoría del 3/12 (personal, juegos e inventario), aprobados por Edgar. El documento de la auditoría
-- (docs/auditoria-3-12-personal.md) y sus reproducciones (98-hallazgos-personal.sql) están en la rama
-- claude/auditoria-3dic-personal. Cada sección reproduce un hallazgo y comprueba el arreglo, en su propia transacción que
-- se deshace al final. Las que dependen de la hora la fijan (el horario del local, las marcas de la madrugada): las
-- pruebas corren en UTC y Venezuela es UTC−4.
--   P1 las misiones del cierre se miden una sola vez por día de turno, con el último cierre (y el Duelo también)
--   P2 «Cierre de caja con diferencia menor a Ref 1» pide contar todo lo que tenía dinero esperado
--   P3 un «Salgo a descanso» repetido no cuenta el descanso dos veces
--   P4 las marcas de asistencia cuentan por día de turno (la salida de las 00:30 es del turno del día anterior)
--   P5 las misiones son del día de turno (lo cobrado pasada la medianoche es del turno que se vendió)
--   P6 el nivel de estrellas que una maid ya ganó no se pierde si un cliente cambia su opinión
--   P7 en lo de afuera, un tamaño sin receta no descuenta la receta de otro tamaño
--   P8 el día que el local no abrió (nadie marcó y no hubo caja) no es falta
--   P9 pedir un premio en su día libre no le corta la racha
\set ON_ERROR_STOP 1
\set QUIET 1

-- ================================================================ P1: las misiones del cierre, una sola vez por día de turno
-- Las misiones que «solo se saben al cerrar la caja» se medían en cada cierre, como si el día hubiera terminado: si la caja
-- se cerraba a media tarde (cambio de turno) y se volvía a abrir, «Sé quien más vende del día» la ganaba Mei en el primer
-- cierre y Nami en el segundo. Y el Duelo se resolvía en el primer cierre, con lo vendido hasta esa hora.
-- Ahora se miden con el último cierre del día: desde media hora antes de la hora de cierre del local (el horario de
-- Gestión › WhatsApp) o cuando el día de turno ya terminó. Si la caja se reabre, «Sé quien más vende del día» no se vuelve
-- a dar.
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
update public.employees set juega_misiones = false;          -- solo juegan las de esta prueba
update public.mis_catalogo set activa = false;               -- el día no sortea otras misiones
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash, juega_misiones) values
  ('Mei P1', 'Maid nivel 1', false, extensions.crypt('8101', extensions.gen_salt('bf')), true),
  ('Nami P1', 'Maid nivel 1', false, extensions.crypt('8102', extensions.gen_salt('bf')), true),
  ('Sol P1', 'Cajera', true, extensions.crypt('8103', extensions.gen_salt('bf')), true),
  ('Rin P1', 'Cajera', true, extensions.crypt('8104', extensions.gen_salt('bf')), false);
select (select id from public.employees where name = 'Mei P1') mei, (select id from public.employees where name = 'Nami P1') nami,
       (select id from public.employees where name = 'Sol P1') sol, (select id from public.employees where name = 'Rin P1') rin,
       (select id from public.dishes where name = 'Tonkotsu') tonk, public.mis_hoy() hoy,
       exists (select 1 from public.pos_sessions where status = 'abierta') hay_caja \gset
update public.pos_orders set status = 'anulada' where status = 'abierta';   -- mesas que dejaron otras pruebas (traban el cierre)
update public.gestion_settings set report_emails = '';
update public.wa_settings set hours = '{}';
delete from public.mis_dia where fecha = :'hoy';
-- (la caja que dejaron otras pruebas la cierra otra cajera)
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', true) \g /dev/null
\if :hay_caja
select public.pos_cash_close(:rin, '8104', prueba.conteo(), '') \g /dev/null
\endif
reset role;
delete from public.mis_pendientes;
delete from public.mis_cierres;
insert into public.mis_dia (fecha, grupo, nivel, texto, tipo, params, puntos) values (:'hoy', 'meseras', 3, 'Sé quien más vende del día', 'top_ventas', '{}', 3);
-- El horario del local de hoy cierra dentro de 3 horas: un cierre ahora es a media tarde (un cambio de turno)
select extract(dow from :'hoy'::date)::int as dow, to_char((now() at time zone 'America/Caracas') + interval '3 hours', 'HH24:MI') as cierra,
       case when ((now() at time zone 'America/Caracas') + interval '3 hours')::date = :'hoy'::date then '06:00' else '10:00' end as abre \gset
update public.wa_settings set hours = jsonb_build_object(:'dow', jsonb_build_array(:'abre', :'cierra'));
-- Mei reta a Nami con el Control de consola antes de empezar
insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta, datos, at)
values (:mei, 23, 'duelo', 2, :'hoy', :'hoy', jsonb_build_object('rival', :nami), now() - interval '1 hour') returning id as duelo \gset
-- Turno de la mañana: Mei vende 2 Tonkotsu grandes y la cajera cierra la caja (cambio de turno)
set role authenticated;
select public.pos_cash_open(:sol, '8103', 0, 0) \g /dev/null
select public.pos_open(:mei, '8101', null, 'P1 mañana') as o1 \gset
select public.pos_add(:mei, '8101', :o1, jsonb_build_array(jsonb_build_object('dish_id', :tonk, 'variant', 'Gr', 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8101', :o1) \g /dev/null
reset role;
select total as t1 from public.pos_totals(:o1) \gset
set role authenticated;
select public.pos_pay(:sol, '8103', :o1, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :t1, 'device', 'Caja')), 'REF', false, false) \g /dev/null
select public.pos_cash_close(:sol, '8103', prueba.conteo(jsonb_build_object('efectivo_usd', :t1)), '') \g /dev/null
-- (su tablet pregunta por su estado: lo pendiente de un día que no terminó espera al último cierre)
select public.mis_estado(:mei, '8101') \g /dev/null
reset role;
select prueba.ok(not exists (select 1 from public.mis_logros where fecha = :'hoy' and employee_id in (:mei, :nami, :sol))
  and exists (select 1 from public.mis_pendientes where employee_id = :mei and fecha = :'hoy')
  and not exists (select 1 from public.mis_cierres where fecha = :'hoy') and not (select usado from public.com_compras where id = :duelo),
  'P1: un cierre a media tarde no mide las misiones del cierre ni resuelve el Duelo (antes Mei ganaba «Sé quien más vende del día» ahí); quedan para el último cierre');
-- Turno de la tarde: se abre otra caja y Nami vende 4; el local ya cerró y la cajera cierra (el último cierre del día)
set role authenticated;
select public.pos_cash_open(:sol, '8103', 0, 0) \g /dev/null
select public.pos_open(:nami, '8102', null, 'P1 tarde') as o2 \gset
select public.pos_add(:nami, '8102', :o2, jsonb_build_array(jsonb_build_object('dish_id', :tonk, 'variant', 'Gr', 'qty', 4))) \g /dev/null
select public.pos_send(:nami, '8102', :o2) \g /dev/null
reset role;
select total as t2 from public.pos_totals(:o2) \gset
update public.wa_settings set hours = '{}';
set role authenticated;
select public.pos_pay(:sol, '8103', :o2, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :t2, 'device', 'Caja')), 'REF', false, false) \g /dev/null
select public.pos_cash_close(:sol, '8103', prueba.conteo(jsonb_build_object('efectivo_usd', :t2)), '') \g /dev/null
reset role;
select coalesce(string_agg(public.pos_emp_name(employee_id), ' y ' order by at), 'nadie') as ganadoras
from public.mis_logros where fecha = :'hoy' and nivel = 3 and employee_id in (:mei, :nami) \gset
select prueba.ok(exists (select 1 from public.mis_logros where fecha = :'hoy' and nivel = 3 and employee_id = :nami)
  and not exists (select 1 from public.mis_logros where fecha = :'hoy' and nivel = 3 and employee_id = :mei)
  and not exists (select 1 from public.mis_pendientes where fecha = :'hoy') and exists (select 1 from public.mis_cierres where fecha = :'hoy'),
  'P1: con el último cierre del día, «Sé quien más vende del día» la gana solo Nami, la que más vendió en todo el día (antes Mei y Nami): ' || :'ganadoras');
select prueba.ok((select usado and datos ->> 'resultado' = 'perdio' from public.com_compras where id = :duelo),
  'P1: el Duelo se resuelve con el último cierre del día, con lo de la tarde (Nami vendió más: Mei pierde el reto)');
-- La caja se reabre otra vez y Mei vende más que nadie: «Sé quien más vende del día» no se vuelve a dar
set role authenticated;
select public.pos_cash_open(:sol, '8103', 0, 0) \g /dev/null
select public.pos_open(:mei, '8101', null, 'P1 noche') as o3 \gset
select public.pos_add(:mei, '8101', :o3, jsonb_build_array(jsonb_build_object('dish_id', :tonk, 'variant', 'Gr', 'qty', 6))) \g /dev/null
select public.pos_send(:mei, '8101', :o3) \g /dev/null
reset role;
select total as t3 from public.pos_totals(:o3) \gset
set role authenticated;
select public.pos_pay(:sol, '8103', :o3, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :t3, 'device', 'Caja')), 'REF', false, false) \g /dev/null
select public.pos_cash_close(:sol, '8103', prueba.conteo(jsonb_build_object('efectivo_usd', :t3)), '') \g /dev/null
reset role;
select prueba.ok((select count(*) from public.mis_logros where fecha = :'hoy' and nivel = 3 and employee_id in (:mei, :nami)) = 1
  and public.mis_venta_dia(:mei, :'hoy') > public.mis_venta_dia(:nami, :'hoy'),
  'P1: si la caja se reabre después del último cierre, «Sé quien más vende del día» no se le da a una segunda maid');
-- Cuándo un cierre es el último del día (el martes 1/12/2026 el local abre de 11:30 a 20:30; el viernes 4/12, de 12:00 a 2:00)
update public.wa_settings set hours = '{"2": ["11:30", "20:30"], "5": ["12:00", "02:00"]}';
select prueba.ok(not public.mis_cierre_final('2026-12-01', '2026-12-01 15:00-04') and not public.mis_cierre_final('2026-12-01', '2026-12-01 19:59-04')
  and public.mis_cierre_final('2026-12-01', '2026-12-01 20:00-04') and public.mis_cierre_final('2026-12-01', '2026-12-02 01:00-04')
  and public.mis_cierre_final('2026-12-01', '2026-12-02 07:00-04')
  and not public.mis_cierre_final('2026-12-04', '2026-12-04 23:00-04') and public.mis_cierre_final('2026-12-04', '2026-12-05 01:30-04')
  and public.mis_cierre_final('2026-12-02', '2026-12-02 12:00-04'),
  'P1: el cierre es el último del día desde media hora antes de la hora de cierre del local (también si cierra pasada la medianoche), cuando el día de turno ya terminó o si ese día no tiene horario');
rollback;

-- ================================================================ P2: el cierre cuadrado pide contar todo lo que tenía dinero esperado
-- La misión de la cajera miraba solo los métodos contados: cerrando con Zelle en 0 y el efectivo «sin contar» (la tablet lo
-- deja con un «¿Seguir así?»), la diferencia contada era 0 y la ganaba. Con el conteo obligatorio (Edgar, 3/12) la caja ya no
-- cierra sin el efectivo, el punto de débito y el pago móvil; queda Zelle, Binance, PayPal o el punto de crédito con dinero
-- esperado y sin contar.
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
update public.employees set juega_misiones = false;          -- solo juegan las de esta prueba
update public.mis_catalogo set activa = false;               -- el día no sortea otras misiones
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash, juega_misiones) values
  ('Mei P2', 'Maid nivel 1', false, extensions.crypt('8201', extensions.gen_salt('bf')), true),
  ('Sol P2', 'Cajera', true, extensions.crypt('8203', extensions.gen_salt('bf')), true),
  ('Rin P2', 'Cajera', true, extensions.crypt('8204', extensions.gen_salt('bf')), false);
select (select id from public.employees where name = 'Mei P2') mei, (select id from public.employees where name = 'Sol P2') sol,
       (select id from public.employees where name = 'Rin P2') rin,
       (select id from public.dishes where name = 'Tonkotsu') tonk, public.mis_hoy() hoy,
       exists (select 1 from public.pos_sessions where status = 'abierta') hay_caja \gset
update public.pos_orders set status = 'anulada' where status = 'abierta';   -- mesas que dejaron otras pruebas (traban el cierre)
update public.gestion_settings set report_emails = '';
update public.wa_settings set hours = '{}';   -- sin horario del local: cada cierre cuenta como el último del día (P1)
delete from public.mis_dia where fecha = :'hoy';
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', true) \g /dev/null
-- (la caja que dejaron otras pruebas la cierra otra cajera)
\if :hay_caja
select public.pos_cash_close(:rin, '8204', prueba.conteo(), '') \g /dev/null
\endif
reset role;
insert into public.mis_dia (fecha, grupo, nivel, texto, tipo, params, puntos)
values (:'hoy', 'cajeras', 2, 'Cierre de caja con diferencia menor a Ref 1', 'cierre_cuadrado', '{"monto": 1}', 2);
-- Una venta de Ref 30 por Zelle; la cajera cierra contando lo obligatorio (todo en 0) pero no Zelle
set role authenticated;
select public.pos_cash_open(:sol, '8203', 0, 0) \g /dev/null
select public.pos_open(:mei, '8201', null, 'P2') as o1 \gset
select public.pos_add(:mei, '8201', :o1, jsonb_build_array(jsonb_build_object('dish_id', :tonk, 'variant', 'Gr', 'qty', 2))) \g /dev/null
select public.pos_send(:mei, '8201', :o1) \g /dev/null
reset role;
select total as t1 from public.pos_totals(:o1) \gset
set role authenticated;
select public.pos_pay(:sol, '8203', :o1, jsonb_build_array(jsonb_build_object('method', 'zelle', 'amount', :t1, 'device', 'Caja')), 'REF', false, false) \g /dev/null
select public.pos_cash_close(:sol, '8203', prueba.conteo(), '') \g /dev/null
reset role;
select prueba.ok(not exists (select 1 from public.mis_logros where employee_id = :sol and fecha = :'hoy' and nivel = 2)
  and (public.mis_medir(:sol, :'hoy', 'cierre_cuadrado', '{"monto": 1}') ->> 'actual')::int = 0,
  'P2: cerrar sin contar Zelle (Ref ' || :t1 || ' esperado) no cumple «Cierre de caja con diferencia menor a Ref 1» (antes la ganaba)');
-- Otra caja el mismo día: ahora cuenta el efectivo (y Zelle, sin movimiento, puede quedar sin contar)
set role authenticated;
select public.pos_cash_open(:sol, '8203', 0, 0) \g /dev/null
select public.pos_open(:mei, '8201', null, 'P2 b') as o2 \gset
select public.pos_add(:mei, '8201', :o2, jsonb_build_array(jsonb_build_object('dish_id', :tonk, 'variant', 'Gr', 'qty', 1))) \g /dev/null
select public.pos_send(:mei, '8201', :o2) \g /dev/null
reset role;
select total as t2 from public.pos_totals(:o2) \gset
set role authenticated;
select public.pos_pay(:sol, '8203', :o2, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :t2, 'device', 'Caja')), 'REF', false, false) \g /dev/null
select public.pos_cash_close(:sol, '8203', prueba.conteo(jsonb_build_object('efectivo_usd', :t2::numeric + 0.5)), '') \g /dev/null
reset role;
select prueba.ok(exists (select 1 from public.mis_logros where employee_id = :sol and fecha = :'hoy' and nivel = 2),
  'P2: contando el efectivo (Ref 0,50 de diferencia) sí la cumple');
-- Lo que no se cuenta en la gaveta (a cuenta del personal y Yummy por cobrar) no hace falta contarlo; un método en
-- bolívares con dinero esperado, sí
delete from public.mis_logros where employee_id = :sol;
update public.pos_sessions set expected = '{"efectivo_usd": 20, "pago_movil": 0, "cuenta": 12, "yummy": 30}', counted = '{"efectivo_usd": 20, "_inv": []}'
where closed_by = :sol;
select prueba.ok((public.mis_medir(:sol, :'hoy', 'cierre_cuadrado', '{"monto": 1}') ->> 'actual')::int = 1,
  'P2: lo que va a cuenta del personal o queda por cobrar a Yummy no se pide contar');
update public.pos_sessions set expected = '{"efectivo_usd": 20, "punto_debito": 3000}' where closed_by = :sol;
select prueba.ok((public.mis_medir(:sol, :'hoy', 'cierre_cuadrado', '{"monto": 1}') ->> 'actual')::int = 0,
  'P2: con el punto de débito esperado y sin contar, no la cumple');
rollback;

-- ================================================================ P3: un «Salgo a descanso» repetido no cuenta el descanso dos veces
-- pos_mark guardaba cualquier marca, aunque no fuera la que le tocaba (la tablet solo esconde los botones). Si la respuesta
-- de «Salgo a descanso» no llegaba, el botón se volvía a activar y la maid tocaba otra vez: quedaban dos salidas, y el
-- rendimiento emparejaba cada una con el mismo regreso (25 minutos contaban como 50: «descanso pasado»).
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala'), ('dueno@prueba.test', 'dueño') on conflict do nothing;
select (date_trunc('month', public.att_today()) - interval '1 month')::date + 9 as d,
       (public.att_today() + time '06:00') at time zone 'America/Caracas' as ini \gset
insert into public.employees (name, job_title, pos_pin_hash, start_date, schedule) values
  ('Rin P3', 'Maid nivel 1', extensions.crypt('8301', extensions.gen_salt('bf')), :'d', '{}');
select id as rin from public.employees where name = 'Rin P3' \gset
-- Hoy llegó y salió a descanso; la respuesta no llegó y vuelve a tocar «Salgo a descanso»
insert into public.attendance_events (employee_id, event_time, kind, source) values
  (:rin, :'ini'::timestamptz + (now() - :'ini'::timestamptz) * 0.3, 'in', 'tablet'),
  (:rin, :'ini'::timestamptz + (now() - :'ini'::timestamptz) * 0.6, 'break_start', 'tablet');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', true) \g /dev/null
select public.pos_mark(:rin, '8301', 'break_start') as r1 \gset
reset role;
select prueba.ok(:'r1'::jsonb -> 'next' = '["break_end"]'::jsonb and jsonb_array_length(:'r1'::jsonb -> 'events') = 2
  and (select count(*) from public.attendance_events where employee_id = :rin and kind = 'break_start') = 1,
  'P3: la misma marca repetida («Salgo a descanso» otra vez) ya quedó: no se guarda dos veces y le sigue tocando volver');
set role authenticated;
select prueba.falla(format('select public.pos_mark(%s, %L, %L)', :rin, '8301', 'out'), 'Volví del descanso',
  'P3: la marca que no le toca no se guarda (con el descanso abierto, primero «Volví del descanso»)');
select prueba.ok(public.pos_mark(:rin, '8301', 'break_end') -> 'next' = '["break_start", "out"]'::jsonb, 'P3: la que le toca sí');
reset role;
-- El rendimiento empareja cada regreso con la última salida antes de él (del mismo turno): el día D llegó a las 12:00,
-- salió a descanso a las 15:00:00 y otra vez a las 15:00:08 (de antes de este arreglo), volvió a las 15:25 y se fue a las 22:00
delete from public.attendance_events where employee_id = :rin;
insert into public.attendance_events (employee_id, event_time, kind, source)
select :rin, (:'d'::date + h::interval) at time zone 'America/Caracas', k, 'tablet'
from (values ('12:00:00', 'in'), ('15:00:00', 'break_start'), ('15:00:08', 'break_start'), ('15:25:00', 'break_end'), ('22:00:00', 'out'),
             -- D+1: el regreso marcado dos veces (25 minutos, no 50)
             ('1 day 12:00:00', 'in'), ('1 day 15:00:00', 'break_start'), ('1 day 15:25:00', 'break_end'), ('1 day 15:25:05', 'break_end'),
             ('1 day 22:00:00', 'out'),
             -- D+2: dos descansos de 20 minutos (40 en el día: sí se pasa de 30)
             ('2 days 12:00:00', 'in'), ('2 days 15:00:00', 'break_start'), ('2 days 15:20:00', 'break_end'), ('2 days 18:00:00', 'break_start'),
             ('2 days 18:20:00', 'break_end'), ('2 days 22:00:00', 'out'),
             -- D+3: salió a descanso y no marcó el regreso; el D+4 sí: no se empareja con un regreso de otro día
             ('3 days 12:00:00', 'in'), ('3 days 15:00:00', 'break_start'), ('4 days 12:00:00', 'in'), ('4 days 15:00:00', 'break_start'),
             ('4 days 15:20:00', 'break_end'), ('4 days 22:00:00', 'out')) v(h, k);
update public.gestion_settings set break_minutes = 30, late_tolerance_min = 5;
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
select (select x from jsonb_array_elements(public.perf_month(:'d') -> 'people') x where (x ->> 'employee_id')::bigint = :rin) as p \gset
reset role;
select prueba.ok((:'p'::jsonb ->> 'break_over')::int = 1,
  'P3: un descanso de 25 minutos con la salida o el regreso marcados dos veces no es «descanso pasado» (antes contaba 50), dos de 20 en el día sí, y una salida sin regreso no se empareja con el regreso de otro día: 1 en el mes, da ' || (:'p'::jsonb ->> 'break_over'));
rollback;

-- ================================================================ P4: las marcas cuentan por día de turno
-- El rendimiento tomaba, para cada día del calendario, la primera marca. Si el turno termina pasada la medianoche, la
-- salida de las 00:30 caía en el día siguiente: ese día (con horario y sin venir) contaba como trabajado, sin falta ni
-- tardanza, y la liquidación del servicio contaba un día de más.
begin;
insert into public.staff (email, role) values ('dueno@prueba.test', 'dueño'), ('tablet@prueba.test', 'sala') on conflict do nothing;
select (date_trunc('month', public.att_today()) - interval '1 month')::date + 9 as d \gset
insert into public.employees (name, job_title, pos_pin_hash, start_date, end_date, schedule) values
  ('Kai P4', 'Maid nivel 1', extensions.crypt('8401', extensions.gen_salt('bf')), :'d', :'d'::date + 1,
   '{"1": {"in": "12:00", "out": "23:00"}, "2": {"in": "12:00", "out": "23:00"}, "3": {"in": "12:00", "out": "23:00"}, "4": {"in": "12:00", "out": "23:00"},
     "5": {"in": "12:00", "out": "23:00"}, "6": {"in": "12:00", "out": "23:00"}, "7": {"in": "12:00", "out": "23:00"}}');
insert into public.employees (name, job_title, start_date, schedule) values ('Mei P4', 'Maid nivel 1', :'d', '{}');
select (select id from public.employees where name = 'Kai P4') kai, (select id from public.employees where name = 'Mei P4') mei \gset
-- Kai trabaja el día D de 11:55 a 00:30 (el turno cierra pasada la medianoche); el día D+1 tenía horario y no vino (el
-- local abrió: Mei sí marcó)
insert into public.attendance_events (employee_id, event_time, kind, source) values
  (:kai, (:'d'::date + time '11:55') at time zone 'America/Caracas', 'in', 'tablet'),
  (:kai, (:'d'::date + 1 + time '00:30') at time zone 'America/Caracas', 'out', 'tablet'),
  (:mei, (:'d'::date + 1 + time '11:50') at time zone 'America/Caracas', 'in', 'tablet');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
select (select x from jsonb_array_elements(public.perf_month(:'d') -> 'people') x where (x ->> 'employee_id')::bigint = :kai) as p,
       (select x from jsonb_array_elements(public.svc_month(:'d') -> 'lines') x where (x ->> 'employee_id')::bigint = :kai) as l \gset
reset role;
select prueba.ok((:'p'::jsonb ->> 'worked')::int = 1 and (:'p'::jsonb ->> 'absent')::int = 1 and (:'p'::jsonb ->> 'late')::int = 0,
  'P4: la salida de las 00:30 es del turno de D: 1 día trabajado y el D+1, que tenía horario y no vino, es falta (antes 2 trabajados y 0 faltas)');
select prueba.ok((:'l'::jsonb ->> 'days')::int = 1, 'P4: la liquidación del servicio cuenta 1 día con marcas, no 2');
-- Llegar pasada la medianoche es llegar tarde a ese turno (antes las 00:30 eran «antes de las 12:00»)
delete from public.attendance_events where employee_id = :kai;
insert into public.attendance_events (employee_id, event_time, kind, source) values
  (:kai, (:'d'::date + time '11:55') at time zone 'America/Caracas', 'in', 'tablet'),
  (:kai, (:'d'::date + time '23:10') at time zone 'America/Caracas', 'out', 'tablet'),
  (:kai, (:'d'::date + 2 + time '00:30') at time zone 'America/Caracas', 'in', 'tablet'),
  (:kai, (:'d'::date + 2 + time '01:30') at time zone 'America/Caracas', 'out', 'tablet');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
select (select x from jsonb_array_elements(public.perf_month(:'d') -> 'people') x where (x ->> 'employee_id')::bigint = :kai) as p \gset
reset role;
select prueba.ok((:'p'::jsonb ->> 'worked')::int = 2 and (:'p'::jsonb ->> 'absent')::int = 0 and (:'p'::jsonb ->> 'late')::int = 1,
  'P4: si el D+1 llegó a las 00:30 (de la madrugada del D+2), ese turno cuenta como trabajado y con llegada tarde');
-- En la tablet, «hoy» es el día de turno: lo marcado desde las 6 a. m. (las marcas de la madrugada siguen en el mismo turno)
select (public.att_today() + time '06:00') at time zone 'America/Caracas' as ini \gset
insert into public.attendance_events (employee_id, event_time, kind, source) values
  (:kai, :'ini'::timestamptz - interval '1 minute', 'out', 'tablet'),
  (:kai, :'ini'::timestamptz + (now() - :'ini'::timestamptz) / 2, 'in', 'tablet');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', true) \g /dev/null
select public.pos_mark_status(:kai, '8401') as st \gset
reset role;
select prueba.ok(jsonb_array_length(:'st'::jsonb -> 'events') = 1 and :'st'::jsonb -> 'next' = '["break_start", "out"]'::jsonb
  and public.att_today() = public.pos_dia_turno(now()),
  'P4: la tablet muestra las marcas del día de turno (la salida de las 5:59 a. m. es del turno anterior) y le toca salir a descanso o irse');
rollback;

-- ================================================================ P5: las misiones son del día de turno
-- Las misiones, «Mis ventas» y los límites del día usaban el día del calendario: una mesa del turno de D cobrada a las 00:20
-- contaba para D+1 (no le sumaba a la maid en D y le cumplía de una vez misiones de D+1), y a medianoche se reiniciaban
-- los premios del día de la máquina y el tope de los juegos. La caja ya la cuenta en el turno de D (pos_dia_turno).
begin;
update public.employees set juega_misiones = false;
update public.mis_catalogo set activa = false;
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash, juega_misiones) values
  ('Mei P5', 'Maid nivel 1', false, extensions.crypt('8501', extensions.gen_salt('bf')), true),
  ('Sol P5', 'Cajera', true, extensions.crypt('8503', extensions.gen_salt('bf')), true);
select (select id from public.employees where name = 'Mei P5') mei, (select id from public.employees where name = 'Sol P5') sol,
       public.mis_hoy() - 2 as d, public.mis_hoy() as s \gset
-- Un pedido de Ref p_precio que anota y abre p_emp y cobra p_cobra (el cobro dispara la revisión de las misiones)
create function pg_temp.pedido_p5(p_emp bigint, p_cobra bigint, p_abre timestamptz, p_cobro timestamptz, p_precio numeric) returns bigint
language plpgsql as $$
declare oid bigint;
begin
  insert into public.pos_orders (kind, label, status, opened_by, opened_at) values ('mesa', 'P5', 'abierta', p_emp, p_abre) returning id into oid;
  insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status, created_by, created_at, sent_at)
  select oid, x.id, x.name, 1, p_precio, 'enviado', p_emp, p_abre + interval '5 minutes', p_abre + interval '6 minutes' from public.dishes x where x.name = 'Tonkotsu';
  update public.pos_orders set status = 'cobrada', closed_by = p_cobra, closed_at = p_cobro where id = oid;
  return oid;
end $$;
delete from public.mis_dia where fecha in (:'d', :'d'::date + 1);
insert into public.mis_dia (fecha, grupo, nivel, texto, tipo, params, puntos) values
  (:'d', 'meseras', 1, 'Cierra 1 comanda de $20 o más', 'comandas', '{"n": 1, "monto": 20}', 1),
  (:'d'::date + 1, 'meseras', 1, 'Cierra 1 comanda de $20 o más', 'comandas', '{"n": 1, "monto": 20}', 1),
  (:'d', 'cajeras', 1, 'Cobra 1 cuenta en el turno', 'cobradas', '{"n": 1}', 1),
  (:'d'::date + 1, 'cajeras', 1, 'Cobra 1 cuenta en el turno', 'cobradas', '{"n": 1}', 1);
-- La mesa se abrió el día D a las 23:30 y se cobró a las 00:20 (ya es D+1 en el reloj, pero sigue siendo el turno de D)
select pg_temp.pedido_p5(:mei, :sol, (:'d'::date + time '23:30') at time zone 'America/Caracas',
                         (:'d'::date + 1 + time '00:20') at time zone 'America/Caracas', 30) as o1 \gset
select prueba.ok(exists (select 1 from public.mis_logros where employee_id = :mei and fecha = :'d' and nivel = 1)
  and not exists (select 1 from public.mis_logros where employee_id = :mei and fecha = :'d'::date + 1)
  and exists (select 1 from public.mis_logros where employee_id = :sol and fecha = :'d' and nivel = 1)
  and not exists (select 1 from public.mis_logros where employee_id = :sol and fecha = :'d'::date + 1),
  'P5: la mesa cobrada a las 00:20 cumple las misiones del turno de D (la de Mei y la de la cajera), no las de D+1');
select public.mis_revisar(:mei, :'d'::date + 1, true) \g /dev/null
select public.mis_revisar(:sol, :'d'::date + 1, true) \g /dev/null
select prueba.ok(public.mis_venta_dia(:mei, :'d') = 30 and public.mis_venta_dia(:mei, :'d'::date + 1) = 0
  and (select fecha from public.mis_items_rango(:mei, :'d'::date - 1, :'d'::date + 1) where order_id = :o1) = :'d'
  and exists (select 1 from public.mis_cobradas(:sol, :'d') where order_id = :o1) and not exists (select 1 from public.mis_cobradas(:sol, :'d'::date + 1))
  and public.mis_trabajo(:sol, :'d') and not public.mis_trabajo(:sol, :'d'::date + 1) and not public.mis_trabajo(:mei, :'d'::date + 1)
  and not exists (select 1 from public.mis_logros where employee_id in (:mei, :sol) and fecha = :'d'::date + 1),
  'P5: lo vendido y lo cobrado a las 00:20 es del turno de D (Mis ventas, las misiones y «trabajó ese día»), como en la caja');
-- Otra comanda a las 9 p. m. del mismo turno: un solo día trabajado; «después de las 8 p. m.» cuenta las dos y «antes de las
-- 3 p. m.» ninguna (las 00:20 son de la madrugada del turno, no de la mañana)
select pg_temp.pedido_p5(:mei, :sol, (:'d'::date + time '20:30') at time zone 'America/Caracas', (:'d'::date + time '21:00') at time zone 'America/Caracas', 25) \g /dev/null
select prueba.ok(public.mis_dias_trabajados(:mei, :'d'::date + 1) = 1
  and (public.mis_medir(:mei, :'d', 'comandas', '{"n": 2, "monto": 20, "desde": 20}') ->> 'actual')::int = 2
  and (public.mis_medir(:mei, :'d', 'comandas', '{"n": 1, "monto": 20, "hasta": 15}') ->> 'actual')::int = 0,
  'P5: el turno que cierra pasada la medianoche es un solo día trabajado, y sus horas siguen la noche (00:20 es «después de las 8 p. m.»)');
-- Hoy también es el día de turno: lo de la madrugada (antes de las 6 a. m.) es del turno que empezó el día anterior
insert into public.mis_puntos (employee_id, delta, motivo, at) values
  (:mei, 1, 'juego:ruleta', (:'s'::date + 1 + time '01:00') at time zone 'America/Caracas'),
  (:mei, 2, 'juego:ruleta', (:'s'::date + time '05:00') at time zone 'America/Caracas');
insert into public.tienda_canjes (employee_id, nombre, puntos, estado, at) values
  (:mei, 'Premio P5', 3, 'entregado', (:'s'::date + 1 + time '01:00') at time zone 'America/Caracas'),
  (:mei, 'Premio P5', 3, 'entregado', (:'s'::date + time '05:00') at time zone 'America/Caracas');
select prueba.ok(public.mis_hoy() = public.pos_dia_turno(now()) and public.jgo_ganado_hoy(:mei) = 1
  and (public.tienda_limites(:mei, :'s') ->> 'canjes_hoy')::int = 1,
  'P5: lo ganado jugando y los premios del día de la máquina se reinician a las 6 a. m., no a medianoche');
rollback;

-- ================================================================ P6: un nivel de estrellas ganado no se pierde
-- «El total puede bajar, pero un nivel ganado no se pierde» (misiones.sql). Pero el nivel se recalculaba con las notas de
-- hoy: si un cliente cambiaba su 5 por un 1 (opinion_enviar deja cambiarla 3 veces en 30 días), la historia se reescribía.
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash, juega_misiones) values
  ('Zoe P6', 'Maid nivel 1', false, extensions.crypt('8601', extensions.gen_salt('bf')), true);
select (select id from public.employees where name = 'Zoe P6') zoe, (select id from public.dishes where name = 'Tonkotsu') tonk \gset
update public.pos_kv set value = value - 'estrellas_niveles' where key = 'misiones';   -- los niveles de siempre: 3, 8, 15, 30 y 50
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', true) \g /dev/null
select public.pos_open(:zoe, '8601', null, 'P6 a') as oa \gset
select public.pos_add(:zoe, '8601', :oa, jsonb_build_array(jsonb_build_object('dish_id', :tonk, 'variant', 'Gr', 'qty', 1))) \g /dev/null
select public.pos_open(:zoe, '8601', null, 'P6 b') as ob \gset
select public.pos_add(:zoe, '8601', :ob, jsonb_build_array(jsonb_build_object('dish_id', :tonk, 'variant', 'Gr', 'qty', 1))) \g /dev/null
select public.pos_open(:zoe, '8601', null, 'P6 c') as oc \gset
select public.pos_add(:zoe, '8601', :oc, jsonb_build_array(jsonb_build_object('dish_id', :tonk, 'variant', 'Gr', 'qty', 1))) \g /dev/null
reset role;
-- Tres clientes le dan 5 estrellas en tres días distintos: 3 ⭐ (Parte 8: 15 de experiencia; sus mesas siguen abiertas y no
-- suman). Para la prueba el nivel 1 («Debut») es a los 15: llega al nivel 1
insert into public.pos_kv (key, value) values ('misiones', '{}'::jsonb) on conflict (key) do nothing;
update public.pos_kv set value = value || '{"estrellas_niveles": [15, 150, 450, 1000, 2000]}' where key = 'misiones';
insert into public.opiniones (order_id, token, rating, answered_at, updated_at, created_at) values
  (:oa, 'p6-a', 5, now() - interval '5 days', now() - interval '5 days', now() - interval '5 days'),
  (:ob, 'p6-b', 5, now() - interval '4 days', now() - interval '4 days', now() - interval '4 days'),
  (:oc, 'p6-c', 5, now() - interval '3 days', now() - interval '3 days', now() - interval '3 days');
select (public.mis_estrellas(:zoe, public.mis_hoy()) ->> 'nivel')::int as nivel_antes \gset
-- El segundo cliente cambia su 5 por un 1 (desde la página de opinión, como el público)
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true) \g /dev/null
select public.opinion_enviar('p6-b', 1, 'cambié de opinión') \g /dev/null
reset role;
select public.mis_estrellas(:zoe, public.mis_hoy()) as est \gset
select prueba.ok(:nivel_antes = 1 and (:'est'::jsonb ->> 'nivel')::int = 1 and :'est'::jsonb ->> 'nombre' = 'Debut'
  and public.mis_nivel(:zoe, public.mis_hoy()) = 1,
  'P6: el nivel 1 que Zoe ya ganó no se pierde cuando un cliente cambia su 5 por un 1 (antes bajaba a 0)');
select prueba.ok((:'est'::jsonb ->> 'total')::int = 1 and (:'est'::jsonb ->> 'xp')::int = 5 and (:'est'::jsonb ->> 'siguiente')::int = 150
  and (:'est'::jsonb ->> 'falta')::int = 145,
  'P6: las estrellas y la experiencia sí bajan (1 ⭐, 5 de experiencia) y le faltan 145 para el nivel 2 (150)');
-- Lo guardado solo sube: si vuelve a subir, sube; y un nivel más bajo nunca lo pisa
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true) \g /dev/null
select public.opinion_enviar('p6-b', 5, 'era un 5') \g /dev/null
reset role;
select prueba.ok((public.mis_estrellas(:zoe, public.mis_hoy()) ->> 'nivel')::int = 1 and (public.mis_estrellas(:zoe, public.mis_hoy()) ->> 'total')::int = 3,
  'P6: si el cliente vuelve a cambiarla a 5, sigue en el nivel 1 con 3 ⭐');
update public.pos_kv set value = value || '{"estrellas_niveles": [1, 2, 3, 4, 5]}' where key = 'misiones';
select prueba.ok((public.mis_estrellas(:zoe, public.mis_hoy()) ->> 'nivel')::int = 5,
  'P6: con niveles más bajos sube con la experiencia que tiene (15: nivel 5)');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', true) \g /dev/null
select public.mis_estado(:zoe, '8601') -> 'estrellas' as e3 \gset
reset role;
update public.pos_kv set value = value - 'estrellas_niveles' where key = 'misiones';
select prueba.ok((:'e3'::jsonb ->> 'nivel')::int = 5 and (public.mis_estrellas(:zoe, public.mis_hoy()) ->> 'nivel')::int = 5,
  'P6: el nivel que la tablet le mostró queda guardado: si los niveles vuelven a subir, no lo pierde');
select prueba.ok(not has_table_privilege('authenticated', 'public.mis_estrellas_max', 'select')
  and not has_table_privilege('anon', 'public.mis_estrellas_max', 'select'),
  'P6: lo guardado no se lee ni se cambia desde afuera');
rollback;

-- ================================================================ P7: un tamaño sin receta no descuenta nada en lo de afuera
-- La regla del 25/11 (inv_sales_consumption): un tamaño sin receta no descuenta nada. El inventario de afuera, que se
-- descuenta al enviar el pedido, caía en la receta de cualquier otro tamaño: vender 2 Botellas descontaba 2 latas.
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Luz P7', 'Maid nivel 1', false, extensions.crypt('8701', extensions.gen_salt('bf')));
select id as luz from public.employees where name = 'Luz P7' \gset
insert into public.ingredients (name, buy_unit, buy_qty, buy_price, zone, inv_active, stock_qty)
values ('Lata P7', 'unidad', 1, 1, 'afuera', true, 10) returning id as lata \gset
insert into public.ingredients (name, buy_unit, buy_qty, buy_price, zone, inv_active, stock_qty)
values ('Vaso P7', 'unidad', 1, 0.1, 'afuera', true, 10) returning id as vaso \gset
-- Un refresco con tamaños Lata y Botella: solo la Lata tiene receta
insert into public.dishes (category_id, name, price, variants, available)
select min(id), 'Refresco P7', 3, '[{"label":"Lata","price":3},{"label":"Botella","price":5}]', true from public.categories returning id as refr \gset
insert into public.recipe_items (dish_id, variant, ingredient_id, qty, unit) values (:refr, 'Lata', :lata, 1, 'unidad');
-- Un té con tamaños y la receta sin tamaño (vale para todos)
insert into public.dishes (category_id, name, price, variants, available)
select min(id), 'Té P7', 2, '[{"label":"Peq","price":2},{"label":"Gr","price":3}]', true from public.categories returning id as te \gset
insert into public.recipe_items (dish_id, variant, ingredient_id, qty, unit) values (:te, '', :vaso, 1, 'unidad');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', true) \g /dev/null
select public.pos_open(:luz, '8701', null, 'P7') as o1 \gset
select public.pos_add(:luz, '8701', :o1, jsonb_build_array(jsonb_build_object('dish_id', :refr, 'variant', 'Botella', 'qty', 2))) \g /dev/null
select public.pos_send(:luz, '8701', :o1) \g /dev/null
reset role;
select prueba.ok((select stock_qty from public.ingredients where id = :lata) = 10
  and not exists (select 1 from public.inventory_movements where ingredient_id = :lata),
  'P7: vender 2 Botellas (tamaño sin receta) no descuenta latas de la receta de la Lata (antes quedaban 8)');
set role authenticated;
select public.pos_add(:luz, '8701', :o1, jsonb_build_array(jsonb_build_object('dish_id', :refr, 'variant', 'Lata', 'qty', 3),
                                                       jsonb_build_object('dish_id', :te, 'variant', 'Gr', 'qty', 2))) \g /dev/null
select public.pos_send(:luz, '8701', :o1) \g /dev/null
reset role;
select prueba.ok((select stock_qty from public.ingredients where id = :lata) = 7 and (select stock_qty from public.ingredients where id = :vaso) = 8,
  'P7: la Lata sí descuenta su receta (3 latas) y la receta sin tamaño vale para cualquier tamaño (2 vasos)');
rollback;

-- ================================================================ P8: el día que el local no abrió no es falta
-- No hay cómo decir «ese día cerramos» (feriado, 24 o 31 de diciembre): si nadie marcó y la caja no se abrió, a cada una con
-- horario ese día le salía una falta (con la regla de 1 falta al mes, todas en «No cumple» y el botón «Poner 0 %»).
begin;
insert into public.staff (email, role) values ('dueno@prueba.test', 'dueño') on conflict do nothing;
-- (un mes de hace tiempo: sin otras marcas ni cajas)
select date '2024-03-11' as d \gset
insert into public.employees (name, job_title, start_date, end_date, schedule) values
  ('Kai P8', 'Maid nivel 1', :'d', :'d'::date + 3,
   '{"1": {"in": "12:00"}, "2": {"in": "12:00"}, "3": {"in": "12:00"}, "4": {"in": "12:00"}, "5": {"in": "12:00"}, "6": {"in": "12:00"}, "7": {"in": "12:00"}}'),
  ('Mei P8', 'Maid nivel 1', :'d', null, '{}');
select (select id from public.employees where name = 'Kai P8') kai, (select id from public.employees where name = 'Mei P8') mei \gset
-- Kai trabajó D y D+2; el D+1 el local no abrió (nadie marcó, no hubo caja); el D+3 abrió (Mei marcó) y Kai no vino
delete from public.attendance_events where public.pos_dia_turno(event_time) between :'d' and :'d'::date + 3;
delete from public.pos_sessions where public.pos_dia_turno(opened_at) between :'d' and :'d'::date + 3;
insert into public.attendance_events (employee_id, event_time, kind, source) values
  (:kai, (:'d'::date + time '11:55') at time zone 'America/Caracas', 'in', 'tablet'),
  (:kai, (:'d'::date + time '22:00') at time zone 'America/Caracas', 'out', 'tablet'),
  (:kai, (:'d'::date + 2 + time '11:55') at time zone 'America/Caracas', 'in', 'tablet'),
  (:kai, (:'d'::date + 2 + time '22:00') at time zone 'America/Caracas', 'out', 'tablet'),
  (:mei, (:'d'::date + 3 + time '11:50') at time zone 'America/Caracas', 'in', 'tablet');
update public.gestion_settings set perf_rules = '{"max_late": 3, "max_absent": 1, "max_break_over": 3, "max_no_uniform": 2}';
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
select (select x from jsonb_array_elements(public.perf_month(:'d') -> 'people') x where (x ->> 'employee_id')::bigint = :kai) as p \gset
reset role;
select prueba.ok((:'p'::jsonb ->> 'worked')::int = 2 and (:'p'::jsonb ->> 'absent')::int = 1 and (:'p'::jsonb ->> 'ok')::boolean,
  'P8: el día que el local no abrió no es falta; el día que abrió (Mei marcó) y Kai no vino, sí: 1 falta y cumple (antes 2 y «No cumple»)');
-- Si ese día se abrió la caja, el local abrió aunque nadie marcara: es falta
insert into public.pos_sessions (opened_by, opened_at, status, closed_by, closed_at)
values (:mei, (:'d'::date + 1 + time '11:00') at time zone 'America/Caracas', 'cerrada', :mei, (:'d'::date + 1 + time '21:00') at time zone 'America/Caracas');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
select (select x from jsonb_array_elements(public.perf_month(:'d') -> 'people') x where (x ->> 'employee_id')::bigint = :kai) as p \gset
reset role;
select prueba.ok((:'p'::jsonb ->> 'absent')::int = 2 and :'p'::jsonb -> 'reasons' = '["2 faltas"]'::jsonb,
  'P8: si ese día se abrió la caja (aunque nadie marcara), el local abrió y es falta');
rollback;

-- ================================================================ P9: pedir un premio en su día libre no corta la racha
-- La racha contaba como día de trabajo cualquier día en que anotó un plato o cerró un pedido, también el pedido del premio
-- de la máquina (Ref 0). mis_trabajo y mis_dias_trabajados ya no lo contaban.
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
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', true) \g /dev/null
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
select prueba.ok((public.mis_medir(:nami, :'hoy', 'racha', '{"dias": 3, "nivel": 1}') ->> 'actual')::int = 3,
  'P9: el día libre en que solo pidió su premio no le corta la racha de 3 días con la misión fácil (antes llevaba 1)');
-- Una mesa que anotó ayer y se anuló entera tampoco es un día de trabajo; un plato de verdad, sí (y sin la fácil corta la racha)
update public.pos_items set created_at = (:'hoy'::date - 1 + time '14:00') at time zone 'America/Caracas' where order_id = :oc;
update public.pos_orders set status = 'anulada', void_reason = 'prueba' where id = :oc;
select prueba.ok((public.mis_medir(:nami, :'hoy', 'racha', '{"dias": 3, "nivel": 1}') ->> 'actual')::int = 3,
  'P9: una mesa anulada entera tampoco cuenta como día de trabajo');
update public.pos_orders set status = 'abierta', void_reason = '' where id = :oc;
select prueba.ok((public.mis_medir(:nami, :'hoy', 'racha', '{"dias": 3, "nivel": 1}') ->> 'actual')::int = 1,
  'P9: si ayer anotó un plato de verdad y no cumplió la fácil, la racha se corta como siempre');
rollback;
