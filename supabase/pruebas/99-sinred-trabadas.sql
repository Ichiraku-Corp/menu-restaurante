-- Lo que la base RECHAZA cuando la laptop lo sube (31/12, tarde). Un cobro hecho sin internet que la base no acepta («La caja
-- está cerrada…») nunca sube solo: el puente lo seguía contando cada minuto y su mesa quedaba frenada todo el día, también para
-- los clientes que se sentaban después. Ahora: por la mesa solo se frenan las cuentas abiertas antes (las de después, solo
-- mientras la laptop lo está subiendo de verdad), el aviso dice que la laptop NO pudo subirlo y qué hacer, y la cajera, ya
-- revisado, suelta la cuenta («Ya lo revisé: cobrar igual»): queda quién y cuándo, y se avisa al dueño.
\set ON_ERROR_STOP 1
\set QUIET 1
select (select id from public.employees where name = 'Mesera Prueba') mesera, (select id from public.employees where name = 'Cajera Prueba') caja,
       (select min(id) from public.dishes where available) plato,
       not exists (select 1 from public.pos_sessions where status = 'abierta') hay_que_abrir,
       (select coalesce(alert_emails, '') from public.gestion_settings limit 1) correos0 \gset
select (array_agg(id order by id))[1] t1, (array_agg(id order by id))[2] t2, (array_agg(id order by id))[3] t3 from (
  select id from public.pos_tables where active and id not in (select table_id from public.pos_orders where status = 'abierta' and table_id is not null)
  order by id desc limit 3) x \gset
update public.gestion_settings set alert_emails = 'alertas@prueba.test';
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
\if :hay_que_abrir
select public.pos_cash_open(:caja, '1111', 0, 0);
\endif
select public.pos_open(:mesera, '2222', :t1) as oa \gset
select public.pos_enviar(:mesera, '2222', :oa, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)));
reset role;
select (select round(total - paid, 2) from public.pos_totals(:oa)) as falta_a \gset

-- 1) La laptop cobró Mesa A sin internet y la base rechazó subirlo: el puente lo cuenta como trabado, con lo que dijo la base
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select prueba.ok(public.pos_offline_pendientes(jsonb_build_array(
  jsonb_build_object('uuid', 'trab-pago-0001', 'type', 'pago', 'at', '2026-12-31T17:10:00Z', 'trabada', true,
    'error', 'La caja está cerrada: el cobro hecho sin internet se sube cuando la abran', 'order', jsonb_build_object('id', :oa, 'table_id', :t1, 'label', 'Mesa A')))) = 1,
  'el puente cuenta el cobro que la base rechazó, marcado como trabado');
reset role;
select prueba.ok((select trabada and error like 'La caja está cerrada%' and made_at = '2026-12-31T17:10:00Z'::timestamptz from public.pos_offline_pendiente where uuid = 'trab-pago-0001'),
  'queda trabado, con el porqué y la hora en que se hizo en la laptop');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.falla(format('select public.pos_pay(%s, %L, %s, %L)', :caja, '1111', :oa, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :falta_a))),
  'La laptop NO pudo subir el cobro de «Mesa A» hecho sin internet (13:10)', 'el aviso dice claro que la laptop NO pudo subir ese cobro (de qué cuenta y de qué hora)...');
select prueba.falla(format('select public.pos_pay(%s, %L, %s, %L)', :caja, '1111', :oa, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :falta_a))),
  'la base lo rechazó («La caja está cerrada: el cobro hecho sin internet se sube cuando la abran»)', '...qué contestó la base...');
select prueba.falla(format('select public.pos_pay(%s, %L, %s, %L)', :caja, '1111', :oa, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :falta_a))),
  'No cobres esta cuenta hasta revisarlo: arregla lo que dice ese mensaje (la laptop lo vuelve a intentar sola) y, ya revisado, la cajera toca «Cobrar» y «Ya lo revisé: cobrar igual».',
  '...y qué hacer (no un «espera» sin fin)');
select prueba.falla(format('select public.pos_precuenta(%s, %L, %s)', :mesera, '2222', :oa), 'La laptop NO pudo subir', 'tampoco sale su precuenta');
reset role;
-- Al volver a contarlo, la base recuerda desde cuándo lo sabe (no se reinicia en cada aviso)
update public.pos_offline_pendiente set first_seen = now() - interval '3 hours' where uuid = 'trab-pago-0001';
select first_seen as fs0 from public.pos_offline_pendiente where uuid = 'trab-pago-0001' \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_pendientes(jsonb_build_array(
  jsonb_build_object('uuid', 'trab-pago-0001', 'type', 'pago', 'trabada', true, 'error', 'La caja está cerrada: el cobro hecho sin internet se sube cuando la abran',
    'order', jsonb_build_object('id', :oa, 'table_id', :t1, 'label', 'Mesa A'))));
reset role;
select prueba.ok((select first_seen = :'fs0'::timestamptz and made_at = '2026-12-31T17:10:00Z'::timestamptz from public.pos_offline_pendiente where uuid = 'trab-pago-0001'),
  'al volver a contarlo, la base recuerda desde cuándo lo sabe (y la hora de la laptop)');

-- 2) «Ya lo revisé: cobrar igual»: solo quien puede cobrar, con su PIN
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.falla(format('select public.pos_offline_liberar(%s, %L, %s)', :mesera, '2222', :oa), 'No tienes permiso para cobrar', 'una mesera no suelta la cuenta (solo ve el aviso)');
select prueba.falla(format('select public.pos_offline_liberar(%s, %L, %s)', :caja, '9999', :oa), 'PIN incorrecto', 'ni con un PIN equivocado');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select prueba.falla(format('select public.pos_offline_liberar(%s, %L, %s)', :caja, '1111', :oa), 'no está autorizado', 'ni desde la laptop (el puente)');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_offline_liberar(:caja, '1111', :oa) as lib \gset
reset role;
select prueba.ok((:'lib'::jsonb ->> 'liberadas')::int = 1 and :'lib'::jsonb -> 'uuids' ? 'trab-pago-0001', 'la cajera, con su PIN, la suelta');
select prueba.ok(exists (select 1 from public.pos_offline_liberacion where order_id = :oa and uuid = 'trab-pago-0001' and employee_id = :caja and at > now() - interval '1 minute'),
  'queda quién la soltó y cuándo');
select prueba.ok(exists (select 1 from public.pos_log where action = 'liberar_sin_internet' and order_id = :oa and employee_id = :caja and detail -> 'uuids' ? 'trab-pago-0001'
                         and detail::text like '%La caja está cerrada%'), 'y en el registro de la caja, con qué se soltó');
select prueba.ok(exists (select 1 from public.pos_reports where data ->> 'kind' = 'alerta' and data ->> 'clave' = 'sinred-liberada-' || :oa || '-trab-pago-0001'
                         and data::text like '%La soltó: Cajera%' and data::text like '%Cobro de Mesa A (31/12 13:10): la base lo rechazó%'), 'y se avisa al dueño (quién la soltó y qué faltaba subir)');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_pay(:caja, '1111', :oa, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :falta_a, 'device', 'Caja'))) as pa \gset
reset role;
select prueba.ok((:'pa'::jsonb ->> 'closed')::boolean, 'ya soltada, la cuenta se cobra');

-- 3) Los clientes que se sientan después en esa mesa no quedan frenados por lo trabado (antes: toda la noche)
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', :t1) as ob \gset
select public.pos_enviar(:mesera, '2222', :ob, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1)));
reset role;
select (select round(total - paid, 2) from public.pos_totals(:ob)) as falta_b \gset
select prueba.ok(public.pos_offline_bloqueo(:ob, 'cobrar') is null, 'la cuenta de los clientes que se sentaron después en esa mesa no se frena');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_precuenta(:mesera, '2222', :ob);
select public.pos_pay(:caja, '1111', :ob, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :falta_b, 'device', 'Caja'))) as pb \gset
reset role;
select prueba.ok((:'pb'::jsonb ->> 'closed')::boolean, 'se les saca la precuenta y se les cobra');

-- 4) Una mesa atendida por la laptop (cuenta abierta sin internet) con platos que la base rechazó: la cuenta que ya estaba
--    abierta antes en esa mesa sí se frena (podría ser la misma gente), la de clientes nuevos no
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_pendientes(jsonb_build_array(
  jsonb_build_object('uuid', 'trab-pago-0001', 'type', 'pago', 'trabada', true, 'error', 'La caja está cerrada: el cobro hecho sin internet se sube cuando la abran',
    'order', jsonb_build_object('id', :oa, 'table_id', :t1, 'label', 'Mesa A')),
  jsonb_build_object('uuid', 'trab-com-0002', 'type', 'comanda', 'trabada', true, 'error', 'Ese plato ya no está en la carta', 'at', '2026-12-31T18:05:00Z',
    'order', jsonb_build_object('tmp', 'sr-trab22', 'kind', 'mesa', 'table_id', :t2, 'label', 'Mesa C'))));
reset role;
update public.pos_offline_pendiente set first_seen = now() - interval '2 hours' where uuid = 'trab-com-0002';
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', :t2) as oc \gset
reset role;
select prueba.ok(public.pos_offline_bloqueo(:oc, 'cobrar') is null, 'en una mesa con platos trabados de la laptop, la cuenta abierta después no se frena');
update public.pos_orders set opened_at = now() - interval '3 hours' where id = :oc;
select prueba.ok(public.pos_offline_bloqueo(:oc, 'cobrar') like 'La laptop NO pudo subir platos de «Mesa C» pedidos sin internet (14:05): la base los rechazó («Ese plato ya no está en la carta»). Si se cobra ahora, quedarían sin cobrar: %anótalos en la cuenta%',
  'la que ya estaba abierta antes sí, con el aviso de revisar (y anotar los platos)');
select prueba.ok(public.pos_offline_bloqueo(:oc, 'precuenta') like '%La precuenta saldría sin ellos: %', 'y en la precuenta lo mismo');

-- 5) Lo que la laptop está subiendo ahora (no rechazado, avisado hace poco) sigue frenando también la cuenta abierta después en
--    esa mesa: al subirlo, va a ella. Si la laptop deja de avisar más de 5 minutos (apagada), ya no frena a los de después.
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_pendientes(jsonb_build_array(
  jsonb_build_object('uuid', 'trab-pago-0001', 'type', 'pago', 'trabada', true, 'error', 'La caja está cerrada: el cobro hecho sin internet se sube cuando la abran',
    'order', jsonb_build_object('id', :oa, 'table_id', :t1, 'label', 'Mesa A')),
  jsonb_build_object('uuid', 'trab-com-0002', 'type', 'comanda', 'trabada', true, 'error', 'Ese plato ya no está en la carta',
    'order', jsonb_build_object('tmp', 'sr-trab22', 'kind', 'mesa', 'table_id', :t2, 'label', 'Mesa C')),
  jsonb_build_object('uuid', 'trabt-com-0003', 'type', 'comanda', 'order', jsonb_build_object('tmp', 'sr-fresca3', 'kind', 'mesa', 'table_id', :t3, 'label', 'Mesa D'))));
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', :t3) as od \gset
reset role;
select prueba.ok(public.pos_offline_bloqueo(:od, 'cobrar') like 'Esta cuenta tiene platos pedidos sin internet%', 'lo que la laptop está subiendo frena la cuenta abierta después en esa mesa (al subir va a ella)');
update public.pos_offline_pendiente set reported_at = now() - interval '10 minutes', first_seen = now() - interval '1 hour' where uuid = 'trabt-com-0003';
select prueba.ok(public.pos_offline_bloqueo(:od, 'cobrar') is null, 'con la laptop sin avisar hace 10 minutos, los clientes de después ya no quedan frenados');
update public.pos_orders set opened_at = now() - interval '2 hours' where id = :od;
select prueba.ok(public.pos_offline_bloqueo(:od, 'cobrar') like 'Esta cuenta tiene platos pedidos sin internet%', 'la cuenta abierta antes sí (hasta 12 horas, como siempre)');

-- 6) Soltar vale para lo que frenaba en ese momento: si después llega otra cosa por subir de esa cuenta, frena otra vez
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_offline_liberar(:caja, '1111', :od) as lib2 \gset
reset role;
select prueba.ok((:'lib2'::jsonb ->> 'liberadas')::int = 1 and public.pos_offline_bloqueo(:od, 'cobrar') is null, 'soltar una cuenta que la laptop todavía no subía también se puede (laptop apagada)...');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select public.pos_offline_pendientes(jsonb_build_array(
  jsonb_build_object('uuid', 'trab-pago-0001', 'type', 'pago', 'trabada', true, 'error', 'La caja está cerrada: el cobro hecho sin internet se sube cuando la abran',
    'order', jsonb_build_object('id', :oa, 'table_id', :t1, 'label', 'Mesa A')),
  jsonb_build_object('uuid', 'trab-com-0002', 'type', 'comanda', 'trabada', true, 'error', 'Ese plato ya no está en la carta',
    'order', jsonb_build_object('tmp', 'sr-trab22', 'kind', 'mesa', 'table_id', :t2, 'label', 'Mesa C')),
  jsonb_build_object('uuid', 'trabt-com-0003', 'type', 'comanda', 'order', jsonb_build_object('tmp', 'sr-fresca3', 'kind', 'mesa', 'table_id', :t3, 'label', 'Mesa D')),
  jsonb_build_object('uuid', 'trabt-pago-0004', 'type', 'pago', 'order', jsonb_build_object('id', :od, 'table_id', :t3, 'label', 'Mesa D'))));
reset role;
select prueba.ok(public.pos_offline_bloqueo(:od, 'cobrar') like 'Esta cuenta ya se cobró sin internet%', '...pero lo que llega después de esa cuenta frena otra vez');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_offline_liberar(:caja, '1111', :ob) as lib3 \gset
reset role;
select prueba.ok((:'lib3'::jsonb ->> 'liberadas')::int = 0 and not exists (select 1 from public.pos_log where action = 'liberar_sin_internet' and order_id = :ob),
  'con nada que soltar no anota nada');
set role anon;
select prueba.falla(format('select public.pos_offline_liberar(%s, %L, %s)', :caja, '1111', :od), 'permission denied', 'sin cuenta no se suelta nada');
reset role;
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.falla(format('select public.pos_offline_frena(%s)', :od), 'permission denied', 'lo interno nadie lo llama directo');
select public.pos_cancel(:caja, '1111', :oc, '');
select public.pos_cancel(:caja, '1111', :od, '');
reset role;
delete from public.pos_offline_pendiente where uuid in ('trab-pago-0001', 'trab-com-0002', 'trabt-com-0003', 'trabt-pago-0004');
delete from public.pos_offline_liberacion where order_id in (:oa, :ob, :oc, :od);
delete from public.pos_reports where data ->> 'clave' like 'sinred-liberada-%';
update public.gestion_settings set alert_emails = :'correos0';
select prueba.ok(true, 'TODAS LAS PRUEBAS DE LO QUE LA BASE RECHAZÓ DE LA LAPTOP PASARON');
