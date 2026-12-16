-- Auditoría del 30/11 · Gestión (G1–G15): la quincena por los días trabajados, fecha de salida, sueldos y gastos fijos
-- con fecha «desde», lo que no alcanza a descontarse, cuentas del personal (un solo lugar, anular), servicio y bonos,
-- ganancia, Excel del contador y borrado de platos y empleados. Cada bloque repite el caso de la auditoría con nombres
-- inventados y se deshace al terminar.
\set ON_ERROR_STOP 1
\set QUIET 1
insert into public.staff (email, role) values ('dueno@prueba.test', 'dueño') on conflict do nothing;
select (now() at time zone 'America/Caracas')::date as hoy \gset
-- Quincena de hoy y mes anterior (ya terminado)
select date_trunc('month', :'hoy'::date)::date + case when extract(day from :'hoy'::date) >= 16 then 15 else 0 end as qhoy,
       (date_trunc('month', :'hoy'::date) - interval '1 month')::date as mes_ant, date_trunc('month', :'hoy'::date)::date as mes_hoy \gset

-- ================================================================ G1 y G2: la quincena por los días que trabajó; quien se fue sigue en su quincena
begin;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
insert into public.employees (name, job_title, pay_quincena, start_date) values ('Sol', 'Mesonera', 150, '2026-11-23') returning id as sol \gset
insert into public.employees (name, job_title, pay_quincena) values ('Nami', 'Mesonera', 150) returning id as nami \gset
insert into public.employees (name, job_title, pay_quincena, active, end_date) values ('Luz', 'Mesonera', 150, false, '2026-11-25') returning id as luz \gset
select public.gestion_nomina('2026-11-20') as n \gset
select coalesce((select f from jsonb_array_elements(:'n'::jsonb -> 'filas') f where (f ->> 'employee_id')::bigint = :sol), '{}') as fs,
       coalesce((select f from jsonb_array_elements(:'n'::jsonb -> 'filas') f where (f ->> 'employee_id')::bigint = :nami), '{}') as fn,
       coalesce((select f from jsonb_array_elements(:'n'::jsonb -> 'filas') f where (f ->> 'employee_id')::bigint = :luz), '{}') as fl \gset
select prueba.ok((:'fs'::jsonb ->> 'base')::numeric = 80 and (:'fs'::jsonb ->> 'dias')::int = 8 and (:'fs'::jsonb ->> 'de')::int = 15
                 and :'fs'::jsonb ->> 'entro' = '2026-11-23' and (:'fs'::jsonb ->> 'cobra')::numeric = 80,
  'G1: quien entró el 23/11 con quincena de Ref 150 cobra 8 de 15 días: Ref 80 (antes: la quincena entera)');
select prueba.ok((:'fn'::jsonb ->> 'base')::numeric = 150 and (:'fn'::jsonb ->> 'dias')::int = 15 and :'fn'::jsonb ->> 'entro' is null,
  'quien trabajó toda la quincena cobra la quincena completa');
select prueba.ok((:'fl'::jsonb ->> 'trabaja')::boolean and (:'fl'::jsonb ->> 'base')::numeric = 100 and :'fl'::jsonb ->> 'salio' = '2026-11-25',
  'G2: quien salió el 25/11 (ya sin «Activo») sigue en la quincena con sus 10 de 15 días: Ref 100');
select public.gestion_nomina('2026-12-20') as n2 \gset
select prueba.ok(not exists (select 1 from jsonb_array_elements(:'n2'::jsonb -> 'filas') f where (f ->> 'employee_id')::bigint = :luz)
                 and exists (select 1 from jsonb_array_elements(:'n2'::jsonb -> 'filas') f where (f ->> 'employee_id')::bigint = :sol and (f ->> 'base')::numeric = 150 and (f ->> 'de')::int = 15),
  'en la quincena siguiente quien se fue ya no sale, y quien entró cobra completa (16 al 31/12: 15 días comerciales)');
-- G1 con mes de 30 días (Edgar lo eligió el 2/12): toda quincena vale 15 días; el 31 no suma y el último de febrero vale 30
insert into public.employees (name, job_title, pay_quincena, start_date) values ('Rin', 'Mesonera', 150, '2026-12-17') returning id as rin \gset
insert into public.employees (name, job_title, pay_quincena, start_date) values ('Kai', 'Mesonera', 150, '2027-02-20') returning id as kai2 \gset
insert into public.employees (name, job_title, pay_quincena, active, end_date) values ('Zoe', 'Mesonera', 150, false, '2027-02-27') returning id as zoe \gset
select public.nom_fila(:rin, '2026-12-16') as fr, public.nom_fila(:kai2, '2027-02-16') as fk, public.nom_fila(:zoe, '2027-02-16') as fz,
       public.nom_fila(:nami, '2027-02-16') as ff \gset
select prueba.ok((:'fr'::jsonb ->> 'dias')::int = 14 and (:'fr'::jsonb ->> 'de')::int = 15 and (:'fr'::jsonb ->> 'base')::numeric = 140,
  'G1: quien entró el 17/12 cobra 14 de 15 días (del 17 al 30; el 31 no suma): Ref 140');
select prueba.ok((:'fk'::jsonb ->> 'dias')::int = 11 and (:'fk'::jsonb ->> 'base')::numeric = 110,
  'G1: en febrero, quien entró el 20/2 cobra 11 de 15 días (el 28 cuenta como el 30): Ref 110');
select prueba.ok((:'fz'::jsonb ->> 'dias')::int = 12 and (:'fz'::jsonb ->> 'base')::numeric = 120,
  'G1: en febrero, quien salió el 27/2 cobra 12 de 15 días: Ref 120');
select prueba.ok((:'ff'::jsonb ->> 'dias')::int = 15 and (:'ff'::jsonb ->> 'base')::numeric = 150,
  'G1: la quincena del 16 al 28/2 completa vale los 15 días: Ref 150');
select public.gestion_nomina_pagar(:luz, '2026-11-16', 100) \g /dev/null
select prueba.ok((select (amount_ref, salary_ref, base_ref, days) = (100.00, 150.00, 100.00, 10) from public.payroll_payments where employee_id = :luz and period = '2026-11-16'),
  'G2: a quien se fue se le marca «Pagar» su última quincena; queda lo pagado, el sueldo usado y los días');
select prueba.falla(format('select public.gestion_nomina_pagar(%s, %L, 150)', :sol, '2026-11-16'), 'cambió',
  'no se guarda como pagado un monto distinto del que corresponde (Ref 150 en vez de Ref 80)');
select prueba.falla(format('select public.gestion_nomina_pagar(%s, %L, 100)', :luz, '2026-11-16'), 'ya está', 'ni se paga dos veces la misma quincena');
select prueba.ok(exists (select 1 from jsonb_array_elements(public.gestion_contador('2026-11-01') -> 'nomina') y where y ->> 'empleado' = 'Luz' and (y ->> 'ref')::numeric = 100),
  'G2: lo pagado a quien se fue sale en la hoja «Nómina» del Excel del contador');
-- La tablet no paga ni ve la nómina
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', true) \g /dev/null
select prueba.falla(format('select public.gestion_nomina_pagar(%s, %L, 80)', :sol, '2026-11-16'), 'Sin permiso', 'una tablet no marca pagos de la nómina');
reset role;
rollback;

-- ================================================================ G9: el sueldo nuevo vale desde una quincena; lo pagado guarda el sueldo usado
begin;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
insert into public.employees (name, job_title, pay_quincena) values ('Rin', 'Cocinero', 150) returning id as rin \gset
select public.gestion_nomina_pagar(:rin, '2026-11-01', 150) \g /dev/null
-- Hoy se le sube el sueldo pensando en diciembre
update public.employees set pay_quincena = 180, pay_since = '2026-12-01' where id = :rin;
select (select f from jsonb_array_elements(public.gestion_nomina('2026-11-16') -> 'filas') f where (f ->> 'employee_id')::bigint = :rin) as f16,
       (select f from jsonb_array_elements(public.gestion_nomina('2026-12-01') -> 'filas') f where (f ->> 'employee_id')::bigint = :rin) as f1d,
       (select f from jsonb_array_elements(public.gestion_nomina('2026-11-01') -> 'filas') f where (f ->> 'employee_id')::bigint = :rin) as f1 \gset
select prueba.ok((:'f16'::jsonb ->> 'sueldo')::numeric = 150 and (:'f1d'::jsonb ->> 'sueldo')::numeric = 180,
  'G9: subir el sueldo «desde el 1/12» deja la quincena del 16 al 30/11 con Ref 150 (antes: salía con el nuevo)');
select prueba.ok((:'f1'::jsonb ->> 'cobra')::numeric = 150 and (select salary_ref from public.payroll_payments where employee_id = :rin and period = '2026-11-01') = 150,
  'G9: la quincena pagada guarda el sueldo con que se pagó y se sigue calculando con él (sin «cambió»)');
select prueba.falla(format('update public.employees set pay_quincena = 200, pay_since = %L where id = %s', '2026-11-01', :rin), 'ya está pagada',
  'no se cambia el sueldo de una quincena ya pagada');
select prueba.falla(format('update public.employees set pay_quincena = 200, pay_since = %L where id = %s', '2026-12-05', :rin), 'día 1 o 16',
  'el sueldo nuevo empieza con una quincena');
update public.employees set job_title = 'Cocinero jefe' where id = :rin;
select prueba.ok((select count(*) from public.employee_pay where employee_id = :rin) = 2 and (select pay_since from public.employees where id = :rin) = '2026-12-01',
  'cambiar otro dato de la ficha no toca el historial de sueldos');
-- Gastos fijos con «desde» y «hasta»: uno nuevo de diciembre no cambia octubre; uno que terminó en octubre no sale en noviembre
insert into public.expenses (concept, amount, kind, expense_date, since) values ('Internet Rin', 40, 'fijo', '2026-12-01', '2026-12-01');
insert into public.expenses (concept, amount, kind, expense_date, until) values ('Alquiler viejo Rin', 900, 'fijo', '2026-01-01', '2026-10-01');
select prueba.ok(exists (select 1 from jsonb_array_elements(public.gestion_contador('2026-10-01') -> 'gastos') g where g ->> 'concepto' = 'Alquiler viejo Rin')
             and not exists (select 1 from jsonb_array_elements(public.gestion_contador('2026-10-01') -> 'gastos') g where g ->> 'concepto' = 'Internet Rin')
             and not exists (select 1 from jsonb_array_elements(public.gestion_contador('2026-11-01') -> 'gastos') g where g ->> 'concepto' like '%Rin')
             and exists (select 1 from jsonb_array_elements(public.gestion_contador('2026-12-01') -> 'gastos') g where g ->> 'concepto' = 'Internet Rin'),
  'G9: el Excel de octubre lleva el alquiler que terminó en octubre y no el internet nuevo de diciembre');
select prueba.falla('insert into public.expenses (concept, amount, kind, since, until) values (''Mal Rin'', 5, ''fijo'', ''2026-12-01'', ''2026-11-01'')', 'check',
  'un gasto fijo no termina antes de empezar');
-- Inicio: los gastos fijos de cada día son los de su mes
select (public.kpi_calc('2026-10-05', '2026-10-11') -> 'costos' ->> 'gastos')::numeric as g_oct, (public.kpi_calc('2026-12-07', '2026-12-13') -> 'costos' ->> 'gastos')::numeric as g_dic \gset
delete from public.expenses where concept in ('Internet Rin', 'Alquiler viejo Rin');
select prueba.ok(round(:g_oct - (public.kpi_calc('2026-10-05', '2026-10-11') -> 'costos' ->> 'gastos')::numeric, 2) = round(900 * 7 * 12 / 365.0, 2)
             and round(:g_dic - (public.kpi_calc('2026-12-07', '2026-12-13') -> 'costos' ->> 'gastos')::numeric, 2) = round(40 * 7 * 12 / 365.0, 2),
  'G9: en Inicio, una semana de octubre cuenta el alquiler viejo y una de diciembre el internet nuevo');
rollback;

-- ================================================================ G3: lo que no alcanza a descontarse vuelve a la cuenta; nada cae en una quincena pagada
begin;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
insert into public.employees (name, job_title, pay_quincena) values ('Kai', 'Mesonero', 150) returning id as kai \gset
-- Un adelanto de Ref 200 en una quincena de Ref 150 (anotado como descuento, como antes)
insert into public.payroll_adjustments (employee_id, period, kind, amount_ref, reason) values (:kai, '2026-11-16', 'descuento', 200, 'Adelanto');
select (select f from jsonb_array_elements(public.gestion_nomina('2026-11-16') -> 'filas') f where (f ->> 'employee_id')::bigint = :kai) as f \gset
select prueba.ok((:'f'::jsonb ->> 'cobra')::numeric = 0 and (:'f'::jsonb ->> 'no_alcanza')::numeric = 50, 'un adelanto de Ref 200 en una quincena de Ref 150: cobra Ref 0 y no alcanzan Ref 50');
select public.gestion_nomina_pagar(:kai, '2026-11-16', 0) \g /dev/null
select prueba.ok(public.pos_tab_balance(:kai) = 50 and exists (select 1 from public.pos_tab_moves where employee_id = :kai and kind = 'no_alcanzo' and amount_ref = 50 and period = '2026-11-16'),
  'G3: al pagar, los Ref 50 que no alcanzó a restar vuelven a su cuenta como deuda (antes se perdían)');
delete from public.payroll_payments where employee_id = :kai and period = '2026-11-16';
select prueba.ok(public.pos_tab_balance(:kai) = 0, 'si se quita «Pagado», esa deuda se deshace (al volver a pagar se anota otra vez)');
select public.gestion_nomina_pagar(:kai, '2026-11-16', 0) \g /dev/null
select prueba.falla(format('select public.svc_tab_move(%s, %L, 5, %L, %L)', :kai, 'descuento_nomina', 'tarde', '2026-11-16'), 'ya está pagada',
  'G3: no se pasa nada «A la quincena» de una quincena que ya se pagó');
select public.svc_tab_move(:kai, 'consumo', 30, 'Almuerzo') \g /dev/null
select public.svc_tab_move(:kai, 'descuento_nomina', 30, '') \g /dev/null
select period as qk from public.pos_tab_moves where employee_id = :kai and kind = 'descuento_nomina' \gset
select prueba.ok(:'qk'::date >= :'qhoy'::date and :'qk'::date <> '2026-11-16' and not exists (select 1 from public.payroll_payments where employee_id = :kai and period = :'qk'),
  'lo que se pasa «A la quincena» sin elegir cae en la primera quincena sin pagar desde hoy (' || :'qk' || '), nunca en una pagada');
select prueba.falla(format('select public.svc_tab_move(%s, %L, 500, %L)', :kai, 'descuento_nomina', 'de más'), 'debe Ref',
  'no se pasa a la quincena más de lo que debe');
-- Quien ya no trabaja aquí y cobró su última quincena: lo que debe se queda en su cuenta
insert into public.employees (name, job_title, pay_quincena, active, end_date) values ('Zoe', 'Mesonera', 150, false, '2026-11-20') returning id as zoe \gset
select public.gestion_nomina_pagar(:zoe, '2026-11-16', 50) \g /dev/null
select public.svc_tab_move(:zoe, 'consumo', 14, 'Refresco') \g /dev/null
select prueba.falla(format('select public.svc_tab_move(%s, %L, 14, %L)', :zoe, 'descuento_nomina', 'x'), 'no tiene quincena',
  'G3: a quien ya no trabaja aquí y ya cobró no se le pasa nada «A la quincena» (antes salía «debe (sin quincena)» y se borraba)');
select prueba.ok(public.pos_tab_balance(:zoe) = 14, 'y su deuda sigue en su cuenta');
-- La liquidación tampoco le pasa a la quincena lo que el bono no cubre: queda en la cuenta
delete from public.svc_months where month = '2025-06-01';
select public.svc_month('2025-06-01') \g /dev/null
select public.svc_month_save('2025-06-01', jsonb_build_object('service_manual', '100', 'lines', jsonb_build_array(jsonb_build_object('kind', 'persona', 'employee_id', :zoe, 'pct', 10)))) \g /dev/null
select public.svc_month_close('2025-06-01') \g /dev/null
select prueba.ok((select (from_bonus, to_payroll) = (10.00, 0.00) from public.svc_lines where month = '2025-06-01' and employee_id = :zoe) and public.pos_tab_balance(:zoe) = 4,
  'G3: al liquidar, a quien ya no tiene quincena se le descuenta del bono y el resto (Ref 4) queda en su cuenta');
-- Una falta no se vuelve deuda (en una quincena sin nada más de Kai: un mes después de la que recibió lo pasado «A la
-- quincena». Antes era la del 16/12, que desde ese día es la primera sin pagar y tiene esos Ref 30)
select (:'qk'::date + interval '1 month')::date as qf \gset
insert into public.payroll_adjustments (employee_id, period, kind, days, amount_ref, reason) values (:kai, :'qf', 'falta', 16, 999, 'Mal escrita');
select (select f from jsonb_array_elements(public.gestion_nomina(:'qf') -> 'filas') f where (f ->> 'employee_id')::bigint = :kai) as f \gset
select prueba.ok((:'f'::jsonb ->> 'cobra')::numeric = 0 and (:'f'::jsonb ->> 'no_alcanza')::numeric = 0, 'las faltas bajan lo que cobra hasta 0, pero no son deuda');
rollback;

-- ================================================================ G4: tardanzas, horas extra y bonos entran en lo que se paga
begin;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
insert into public.employees (name, job_title, pay_quincena, monthly_extra) values ('Mei', 'Maid', 150, 40) returning id as mei \gset
select (select f from jsonb_array_elements(public.gestion_nomina('2026-11-16') -> 'filas') f where (f ->> 'employee_id')::bigint = :mei) as f \gset
select prueba.ok((:'f'::jsonb ->> 'bono_ficha')::numeric = 20, 'G4: el bono de la ficha (Ref 40 al mes) se propone por quincena (Ref 20)');
insert into public.payroll_adjustments (employee_id, period, kind, days, amount_ref, reason, source) values
  (:mei, '2026-11-16', 'falta', 1, 11.54, 'Asistencia: lun 23/11', 'asistencia'),
  (:mei, '2026-11-16', 'tarde', 0, 2.88, 'Asistencia: 2 llegadas tarde', 'asistencia'),
  (:mei, '2026-11-16', 'extra', 0, 8.65, 'Asistencia: 5 h extra', 'asistencia'),
  (:mei, '2026-11-16', 'bono', 0, 20, 'Bono de la ficha', 'ficha');
select (select f from jsonb_array_elements(public.gestion_nomina('2026-11-16') -> 'filas') f where (f ->> 'employee_id')::bigint = :mei) as f \gset
select prueba.ok((:'f'::jsonb ->> 'cobra')::numeric = 164.23 and (:'f'::jsonb ->> 'mas')::numeric = 28.65 and (:'f'::jsonb ->> 'menos')::numeric = 14.42
                 and (:'f'::jsonb ->> 'bono_ficha')::numeric = 0,
  'G4: a pagar = 150 − falta 11,54 − tardanzas 2,88 + extra 8,65 + bono 20 = Ref 164,23 (antes no se podía sumar nada)');
select public.gestion_nomina_pagar(:mei, '2026-11-16', 164.23) \g /dev/null
select prueba.ok((select amount_ref from public.payroll_payments where employee_id = :mei and period = '2026-11-16') = 164.23, 'y eso es lo que queda como pagado');
select prueba.falla(format('insert into public.payroll_adjustments (employee_id, period, kind, amount_ref) values (%s, %L, %L, 5)', :mei, '2026-11-16', 'bono'), 'ya está pagada',
  'no se anota nada en una quincena ya pagada');
select prueba.falla(format('delete from public.payroll_adjustments where employee_id = %s and kind = %L', :mei, 'extra'), 'ya está pagada', 'ni se borra');
rollback;

-- ================================================================ G5: no se liquida un mes que no terminó
begin;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
delete from public.svc_months where month in (:'mes_hoy', :'mes_ant');
select public.svc_month(:'mes_hoy') \g /dev/null
select prueba.falla(format('select public.svc_month_close(%L)', :'mes_hoy'), 'todavía no termina', 'G5: el mes en curso no se puede liquidar (el servicio de la tarde quedaría fuera)');
select prueba.ok((select status from public.svc_months where month = :'mes_hoy') = 'borrador', 'y queda en borrador');
select public.svc_month(:'mes_ant') \g /dev/null
select prueba.ok((public.svc_month_close(:'mes_ant') -> 'info' ->> 'status') = 'liquidado', 'el mes que ya terminó sí se liquida');
rollback;

-- ================================================================ G6: un movimiento mal anotado se anula con su motivo
begin;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
insert into public.employees (name, job_title, pay_quincena) values ('Luz', 'Mesonera', 150) returning id as luz \gset
select public.svc_tab_move(:luz, 'consumo', 60, 'Almuerzos') \g /dev/null
select public.svc_tab_move(:luz, 'descuento_nomina', 50, 'Era 5') \g /dev/null
select id as mal from public.pos_tab_moves where employee_id = :luz and kind = 'descuento_nomina' \gset
select prueba.falla(format('select public.svc_tab_anular(%s, %L)', :mal, ' '), 'motivo', 'para anular hay que decir por qué');
select public.svc_tab_anular(:mal, 'Se anotó Ref 50 en vez de Ref 5') \g /dev/null
select prueba.ok(public.pos_tab_balance(:luz) = 60 and (select voided_at is not null and void_reason = 'Se anotó Ref 50 en vez de Ref 5' from public.pos_tab_moves where id = :mal),
  'G6: «A la quincena» de Ref 50 mal anotado se anula y la cuenta vuelve a Ref 60');
select prueba.ok(not exists (select 1 from jsonb_array_elements(public.gestion_nomina(:'qhoy') -> 'cuentas') c where (c ->> 'employee_id')::bigint = :luz),
  'G6: y Nómina ya no le resta esos Ref 50');
select prueba.ok((select count(*) from public.audit_log where tbl = 'pos_tab_moves' and row_id = :'mal' and action = 'cambio' and who = 'dueno@prueba.test') = 1,
  'la anulación queda en la auditoría con quién la hizo');
select prueba.falla(format('select public.svc_tab_anular(%s, %L)', :mal, 'otra vez'), 'ya está anulado', 'no se anula dos veces');
select public.svc_tab_move(:luz, 'descuento_nomina', 5, 'El bueno') \g /dev/null
select prueba.ok(public.svc_tab_move(:luz, 'ajuste', -5, 'Corrección') = 50, 'G6: un ajuste negativo resta (Ref 55 − 5 = Ref 50)');
select id as bueno from public.pos_tab_moves where employee_id = :luz and kind = 'descuento_nomina' and voided_at is null \gset
select public.gestion_nomina_pagar(:luz, :'qhoy', 145) \g /dev/null
select prueba.falla(format('select public.svc_tab_anular(%s, %L)', :bueno, 'tarde'), 'ya se pagó', 'lo que ya se descontó en una quincena pagada no se anula');
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', true) \g /dev/null
select prueba.falla(format('select public.svc_tab_anular(%s, %L)', :bueno, 'x'), 'Sin permiso', 'una tablet no anula movimientos');
reset role;
rollback;

-- ================================================================ G7: no se reabre una liquidación cuyo descuento ya se pagó en una quincena
begin;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
delete from public.svc_months where month = :'mes_ant';
insert into public.employees (name, job_title, pay_quincena) values ('Mei', 'Maid', 150) returning id as mei \gset
select public.svc_tab_move(:mei, 'consumo', 70, 'Cuenta del mes') \g /dev/null
select public.svc_month(:'mes_ant') \g /dev/null
select public.svc_month_save(:'mes_ant', jsonb_build_object('service_manual', '1000', 'lines', jsonb_build_array(jsonb_build_object('kind', 'persona', 'employee_id', :mei, 'pct', 10)))) \g /dev/null
select public.svc_month_close(:'mes_ant') \g /dev/null
select period as qd, note from public.pos_tab_moves where employee_id = :mei and kind = 'descuento_nomina' \gset
select prueba.ok(:'note' like 'A la quincena%', 'G14: lo que pasa a la quincena se llama igual en todas partes: «' || :'note' || '»');
select public.gestion_nomina_pagar(:mei, :'qd', 120) \g /dev/null
select prueba.falla(format('select public.svc_month_reopen(%L)', :'mes_ant'), 'ya se descontó', 'G7: no se reabre si lo que pasó a la quincena ya se descontó en una pagada (se cobraría dos veces)');
select prueba.ok((select status from public.svc_months where month = :'mes_ant') = 'liquidado' and public.pos_tab_balance(:mei) = 0, 'la liquidación y la cuenta quedan como estaban');
delete from public.payroll_payments where employee_id = :mei and period = :'qd';
select public.svc_month_reopen(:'mes_ant') \g /dev/null
select prueba.ok(public.pos_tab_balance(:mei) = 70, 'sin la quincena pagada sí se reabre y la cuenta vuelve a Ref 70');
rollback;

-- ================================================================ G8: quien entra o sale después de abrir el borrador
begin;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
delete from public.svc_months where month = :'mes_ant';
insert into public.employees (name, job_title, pay_quincena) values ('Kai', 'Mesonero', 150) returning id as kai \gset
select public.svc_month(:'mes_ant') \g /dev/null
insert into public.employees (name, job_title, pay_quincena, start_date) values ('Nami', 'Mesonera', 150, :'mes_ant'::date + 20) returning id as nami \gset
update public.employees set active = false, end_date = :'mes_ant'::date + 25 where id = :kai;
select public.svc_month(:'mes_ant') as m \gset
select prueba.ok(exists (select 1 from jsonb_array_elements(:'m'::jsonb -> 'lines') l where (l ->> 'employee_id')::bigint = :nami and (l ->> 'pct')::numeric = 0),
  'G8: quien entró después de abrir el mes aparece con 0 % al volver a abrirlo');
select prueba.ok(exists (select 1 from jsonb_array_elements(:'m'::jsonb -> 'lines') l where (l ->> 'employee_id')::bigint = :kai and not (l ->> 'active')::boolean
                         and (l ->> 'salio')::date = :'mes_ant'::date + 25), 'G8: quien se fue después queda marcado (inactivo, con su fecha de salida)');
select prueba.ok(exists (select 1 from jsonb_array_elements(:'m'::jsonb -> 'employees') x where (x ->> 'id')::bigint = :kai),
  'G8: para «+ Persona» se puede elegir a cualquiera del personal');
rollback;

-- ================================================================ G10: no se elimina a quien tiene cuenta, marcas o liquidaciones
begin;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
insert into public.employees (name, job_title) values ('Kai', 'Mesonero') returning id as kai \gset
insert into public.employees (name, job_title) values ('Zoe', 'Mesonera') returning id as zoe \gset
insert into public.employees (name, job_title) values ('Rin', 'Cocinero') returning id as rin \gset
select public.svc_tab_move(:kai, 'consumo', 30, 'Debe') \g /dev/null
insert into public.attendance_events (employee_id, event_time, kind, source) values (:zoe, now() - interval '3 days', 'in', 'prueba');
select prueba.falla(format('delete from public.employees where id = %s', :kai), 'No se puede eliminar', 'G10: no se elimina a una mesonera que se fue debiendo Ref 30 (antes se borraba la deuda)');
select prueba.ok(public.pos_tab_balance(:kai) = 30, 'y su deuda sigue ahí');
select prueba.falla(format('delete from public.employees where id = %s', :zoe), 'marcas de asistencia', 'ni a quien tiene marcas de asistencia');
delete from public.employees where id = :rin;
select prueba.ok(not exists (select 1 from public.employees where id = :rin), 'una ficha sin historial (creada por error) sí se elimina');
rollback;

-- ================================================================ G11 y G12: salidas de caja y la parte del personal del servicio
begin;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
update public.gestion_settings set service_staff_pct = 15 where id = 1;
insert into public.daily_sales (sale_date, total, service_amount, by_method, tickets, source) values ('2026-05-05', 500, 100, '{"efectivo": 500}', 10, 'pos')
  on conflict (sale_date) do update set total = excluded.total, service_amount = excluded.service_amount, by_method = excluded.by_method, tickets = excluded.tickets, source = excluded.source;
select (public.kpi_calc('2026-05-04', '2026-05-10') -> 'costos') as k0 \gset
insert into public.pos_payments (order_id, method, currency, amount, amount_ref, reference, cash_out_reason, created_at)
  values (null, 'efectivo_usd', 'REF', -30, -30, 'salida', 'Hielo y gas Mei', '2026-05-06 14:00-04');
select (public.kpi_calc('2026-05-04', '2026-05-10') -> 'costos') as k1 \gset
select prueba.ok((:'k1'::jsonb ->> 'salidas')::numeric = 30 and (:'k0'::jsonb ->> 'queda')::numeric - (:'k1'::jsonb ->> 'queda')::numeric = 30,
  'G11: «Lo que queda» de Inicio resta las salidas de caja (Ref 30), como el Excel');
select prueba.ok(exists (select 1 from jsonb_array_elements(public.gestion_contador('2026-05-01') -> 'gastos') g where g ->> 'concepto' = 'Hielo y gas Mei' and g ->> 'clase' = 'salida' and (g ->> 'monto')::numeric = 30),
  'G11: el Excel separa las salidas de caja de los gastos anotados');
select prueba.ok((:'k0'::jsonb ->> 'servicio_local')::numeric = 85, 'sin liquidación del mes, la parte del local es el estimado de Ajustes (85 %)');
delete from public.svc_months where month = '2026-05-01';
select public.svc_month('2026-05-01') \g /dev/null
select public.svc_month_save('2026-05-01', jsonb_build_object('lines', jsonb_build_array(jsonb_build_object('kind', 'gasto', 'label', 'Gastos', 'pct', 77),
  jsonb_build_object('kind', 'persona', 'employee_id', (select min(id) from public.employees where active), 'pct', 23)))) \g /dev/null
select prueba.ok((public.kpi_calc('2026-05-04', '2026-05-10') -> 'costos' ->> 'servicio_local')::numeric = 77,
  'G12: con la liquidación del mes (23 % para el personal), Inicio cuenta para el local el 77 % del servicio (antes el 85 % de Ajustes)');
select prueba.ok((select (x ->> 'staff_pct')::numeric from jsonb_array_elements(public.svc_monthly()) x where (x ->> 'month')::date = '2026-05-01') = 23,
  'la lista de meses del servicio trae la parte del personal (para Ganancia)');
select public.gestion_contador('2026-05-01') -> 'servicio_personal' as sp \gset
select prueba.ok((:'sp'::jsonb ->> 'pct')::numeric = 23 and :'sp'::jsonb ->> 'fuente' = 'borrador', 'G12: el Excel usa la misma parte del personal (23 %, del borrador)');
select public.svc_month_save('2026-05-01', jsonb_build_object('service_manual', '100', 'lines', jsonb_build_array(jsonb_build_object('kind', 'gasto', 'label', 'Gastos', 'pct', 77),
  jsonb_build_object('kind', 'persona', 'employee_id', (select min(id) from public.employees where active), 'pct', 23)))) \g /dev/null
select public.svc_month_close('2026-05-01') \g /dev/null
select public.gestion_contador('2026-05-01') -> 'servicio_personal' as sp \gset
select prueba.ok((:'sp'::jsonb ->> 'ref')::numeric = 23 and :'sp'::jsonb ->> 'fuente' = 'liquidado', 'liquidado: lo que de verdad se le dio al personal (Ref 23)');
rollback;

-- ================================================================ G14: daños y adelantos van a la cuenta del empleado
begin;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
insert into public.employees (name, job_title, pay_quincena) values ('Sol', 'Mesonera', 150) returning id as sol \gset
select public.svc_tab_move(:sol, 'adelanto', 20, 'Adelanto del 10/11') \g /dev/null
select public.svc_tab_move(:sol, 'dano', 8, 'Plato roto') \g /dev/null
select prueba.ok(public.pos_tab_balance(:sol) = 28 and (select count(*) from public.pos_tab_moves where employee_id = :sol and kind in ('adelanto', 'dano')) = 2,
  'G14: el adelanto y el daño se anotan en la cuenta del empleado (Ref 28)');
select prueba.ok((select count(*) from jsonb_array_elements(public.svc_tabs()) t, jsonb_array_elements(t -> 'moves') m where (t ->> 'id')::bigint = :sol and m ? 'id') = 2,
  'Cuentas trae cada movimiento con su número (para anularlo)');
rollback;

-- ================================================================ G15: no se elimina un plato con receta o ventas
begin;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
select min(id) as cat from public.categories \gset
insert into public.dishes (category_id, name, price) values (:cat, 'Ramen Mei', 10) returning id as ramen \gset
insert into public.dishes (category_id, name, price) values (:cat, 'Té Mei', 3) returning id as te \gset
insert into public.dishes (category_id, name, price) values (:cat, 'Prueba Mei', 3) returning id as nada \gset
insert into public.ingredients (name, buy_unit, buy_qty, buy_price) values ('Fideos Mei', 'kg', 1, 4) returning id as fid \gset
insert into public.recipe_items (dish_id, variant, ingredient_id, qty, unit) values (:ramen, '', :fid, 120, 'g');
insert into public.daily_sales (sale_date, total) values ('2025-02-02', 30) on conflict (sale_date) do nothing;
insert into public.sales_items (sale_date, dish_id, dish_name, qty, amount) values ('2025-02-02', :te, 'Té Mei', 10, 30);
select prueba.falla(format('delete from public.dishes where id = %s', :ramen), 'Agotado', 'G15: un plato con receta no se elimina: se ofrece «Agotado» (antes se borraba la receta)');
select prueba.ok((select count(*) from public.recipe_items where dish_id = :ramen) = 1, 'y su receta sigue');
select prueba.falla(format('delete from public.dishes where id = %s', :te), 'ventas', 'ni uno con ventas (sus meses pasados perderían el costo)');
select prueba.falla(format('delete from public.categories where id = %s', :cat), 'Agotado', 'ni borrando su categoría');
delete from public.dishes where id = :nada;
select prueba.ok(not exists (select 1 from public.dishes where id = :nada), 'un plato sin receta ni ventas sí se elimina');
rollback;

-- ================================================================ datos-aud-gestion.sql: fechas de salida, descuentos que nunca se aplicaron y daños del borrador
begin;
delete from public.pos_kv where key = 'aud_gestion';
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
-- Dos personas que se desactivaron hoy sin cobrar la quincena: Kai marcó asistencia hasta hace 5 días; Zoe no usa la tablet
insert into public.employees (name, job_title, pay_quincena) values ('Kai', 'Mesonero', 150) returning id as kai \gset
insert into public.employees (name, job_title, pay_quincena) values ('Zoe', 'Mesonera', 150) returning id as zoe \gset
insert into public.attendance_events (employee_id, event_time, kind, source)
  values (:kai, ((:'hoy'::date - 6) + time '12:00') at time zone 'America/Caracas', 'in', 'prueba'),
         (:kai, ((:'hoy'::date - 5) + time '12:00') at time zone 'America/Caracas', 'in', 'prueba');
update public.employees set active = false where id in (:kai, :zoe);
-- Un descuento que llegó después de pagar la quincena (antes solo salía «cambió») y uno de alguien sin quincena
insert into public.employees (name, job_title, pay_quincena) values ('Mei', 'Maid', 150) returning id as mei \gset
select public.gestion_nomina_pagar(:mei, :'qhoy', 150) \g /dev/null
-- (así quedaban antes: sin quincena elegida; se anotan como ajuste y se pasan a «A la quincena» para no pasar por la regla nueva)
insert into public.pos_tab_moves (employee_id, kind, amount_ref, note, created_by) values (:mei, 'consumo', 10, 'Almuerzo', 'prueba'), (:mei, 'ajuste', -10, 'Pasa a la quincena', 'prueba');
update public.pos_tab_moves set kind = 'descuento_nomina', period = null, created_at = now() + interval '1 second' where employee_id = :mei and kind = 'ajuste';
insert into public.employees (name, job_title, pay_quincena, active) values ('Rin', 'Cocinero', 150, false) returning id as rin \gset
insert into public.pos_tab_moves (employee_id, kind, amount_ref, note, created_by) values (:rin, 'consumo', 12, 'Almuerzo', 'prueba'), (:rin, 'ajuste', -12, 'Pasa a la quincena', 'prueba');
update public.pos_tab_moves set kind = 'descuento_nomina', period = null where employee_id = :rin and kind = 'ajuste';
-- Una quincena pagada en Ref 0 con descuentos de más (antes se perdían)
insert into public.employees (name, job_title, pay_quincena) values ('Sol', 'Mesonera', 100) returning id as sol \gset
insert into public.payroll_adjustments (employee_id, period, kind, amount_ref, reason) values (:sol, '2026-11-01', 'descuento', 130, 'Adelanto grande');
insert into public.payroll_payments (employee_id, period, amount_ref) values (:sol, '2026-11-01', 0);
-- Daños escritos en el borrador de la liquidación (ahora van a la cuenta)
insert into public.employees (name, job_title, pay_quincena) values ('Nami', 'Mesonera', 150) returning id as nami \gset
delete from public.svc_months where month = '2025-07-01';
insert into public.svc_months (month) values ('2025-07-01');
insert into public.svc_lines (month, kind, employee_id, label, pct, damages) values ('2025-07-01', 'persona', :nami, 'Nami', 5, 12);
\ir ../datos-aud-gestion.sql
select prueba.ok((select end_date from public.employees where id = :kai) = :'hoy'::date - 5 and (select end_date from public.employees where id = :zoe) = :'hoy'::date - 1,
  'G2: a quien ya estaba inactivo se le pone de salida su última marca (Kai) o el día antes de desactivarlo (Zoe)');
select prueba.ok(exists (select 1 from jsonb_array_elements(public.gestion_nomina(:'hoy'::date - 1) -> 'filas') f where (f ->> 'employee_id')::bigint = :zoe and (f ->> 'trabaja')::boolean),
  'G2: y siguen en la quincena en que se fueron, con su «Pagar»');
select prueba.ok((select voided_at is not null from public.pos_tab_moves where employee_id = :mei and kind = 'descuento_nomina') and public.pos_tab_balance(:mei) = 10
             and (select voided_at is not null from public.pos_tab_moves where employee_id = :rin and kind = 'descuento_nomina') and public.pos_tab_balance(:rin) = 12,
  'G3: los descuentos que nunca se aplicaron (llegaron con la quincena pagada o sin quincena) vuelven a la cuenta como deuda');
select prueba.ok(public.pos_tab_balance(:sol) = 30, 'G3: lo que no alcanzó en una quincena ya pagada (Ref 30) vuelve a su cuenta');
select prueba.ok(public.pos_tab_balance(:nami) = 12 and (select damages from public.svc_lines where month = '2025-07-01' and employee_id = :nami) = 0,
  'G14: los daños escritos en el borrador del servicio pasan a la cuenta del empleado');
select pos_tab_balance(:sol) + pos_tab_balance(:nami) + pos_tab_balance(:mei) as antes \gset
\ir ../datos-aud-gestion.sql
select prueba.ok(public.pos_tab_balance(:sol) + public.pos_tab_balance(:nami) + public.pos_tab_balance(:mei) = :antes, 'correrlo otra vez no cambia nada');
rollback;
select set_config('request.jwt.claims', '', false) \g /dev/null

\echo 'TODAS LAS PRUEBAS DE LA AUDITORÍA DE GESTIÓN PASARON'
