-- Los 4 riesgos urgentes de la caja que el dueño mandó arreglar el 29/11 (revisión de lo que una cajera podría aprovechar).
\set ON_ERROR_STOP 1
\set QUIET 1

-- ---------------------------------------------------------------- c4 · «Ya lo vi, llegó» solo el dueño, en Gestión
-- La cajera podía dar por bueno un Binance o PayPal que nunca llegó (por ejemplo, le pagaron en efectivo y se quedó el
-- dinero). Ahora lo confirma solo el dueño; lo confirmado a mano sigue en el correo del cierre hasta que aparece el pago de
-- verdad, y entonces pasa a 'auto'.
begin;
insert into public.staff (email, role) values ('dueno@prueba.test', 'dueño'), ('admin@prueba.test', 'admin') on conflict do nothing;
select (select id from public.employees where name = 'Cajera Prueba') caja \gset
insert into public.pos_sessions (opened_by) select :caja where not exists (select 1 from public.pos_sessions where status = 'abierta');
select id as ses from public.pos_sessions where status = 'abierta' \gset
insert into public.pos_orders (label, status, closed_at, session_id) values ('Binance a mano', 'cobrada', now(), :ses) returning id as o \gset
insert into public.pos_payments (order_id, method, currency, amount, amount_ref, reference, created_by, session_id, created_at)
values (:o, 'binance', 'REF', 50, 50, '123', :caja, :ses, now() - interval '30 minutes') returning id as pid \gset

set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.falla(format('select public.pos_payment_verify(%s, %L, %s)', :caja, '1111', :pid), 'solo el dueño',
  'la cajera ya no puede confirmar a mano un Binance desde la tablet');
select prueba.falla(format('select public.pos_payment_verify_owner(%s)', :pid), 'solo el dueño', 'la sesión de las tablets tampoco con la función del dueño');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"admin@prueba.test","aal":"aal2"}', false);
select prueba.falla(format('select public.pos_payment_verify_owner(%s)', :pid), 'solo el dueño', 'una cuenta «admin» de Gestión tampoco: solo el dueño');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test"}', false);
select prueba.falla(format('select public.pos_payment_verify_owner(%s)', :pid), 'solo el dueño', 'el dueño sin la sesión verificada por código (2FA) no puede');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false);
select prueba.ok(public.pos_payment_verify_owner(:pid), 'el dueño, con 2FA, confirma a mano el Binance en Gestión');
select prueba.ok(not public.pos_payment_verify_owner(:pid), 'confirmarlo otra vez no cambia nada (ya estaba confirmado)');
reset role;
select prueba.ok((select verified_how = 'manual: el dueño' and verified_at is not null and incoming_id is null from public.pos_payments where id = :pid),
  'queda como «manual: el dueño», sin pago recibido que lo respalde');
select prueba.ok(exists (select 1 from public.pos_log where action = 'pago_confirmado' and (detail ->> 'pago')::bigint = :pid and detail ->> 'por' = 'dueño'),
  'queda en el registro quién lo confirmó');
select public.pos_session_report(:ses) as rep \gset
select prueba.ok(exists (select 1 from jsonb_array_elements(:'rep'::jsonb -> 'manual') x where x ->> 'reference' = '123' and x ->> 'how' = 'manual: el dueño')
                 and not exists (select 1 from jsonb_array_elements(:'rep'::jsonb -> 'unverified') x where x ->> 'reference' = '123'),
  'el correo del cierre lo muestra en «confirmados a mano» (y ya no en «sin confirmar»)');
select prueba.ok(exists (select 1 from jsonb_array_elements(:'rep'::jsonb -> 'orders') x
                         where x ->> 'payments' like '%binance 50.00 #123 (confirmado a mano)%'),
  'el detalle del pedido en el correo dice que el pago se confirmó a mano');
-- Llega el pago de verdad: se empareja aunque ya estuviera confirmado a mano y deja de salir como «a mano»
insert into public.pos_incoming (source, tx_id, amount, currency, received_at) values ('binance', 'TX-123-REAL', 50, 'USDT', now() - interval '25 minutes');
select public.pos_match_incoming() >= 1 as emparejo \gset
select prueba.ok(:'emparejo'::boolean and (select verified_how = 'auto' and incoming_id is not null from public.pos_payments where id = :pid),
  'al llegar el pago de verdad se empareja y pasa a «auto»');
select prueba.ok(not exists (select 1 from jsonb_array_elements(public.pos_session_report(:ses) -> 'manual') x where x ->> 'reference' = '123'),
  'y ya no sale como confirmado a mano en el correo');
rollback;

-- ---------------------------------------------------------------- c3 · canjes de la tarjeta en el correo y aviso si pasan de 2
-- Antes: con el PIN de cajera se dejaban platos en Ref 0 todas las veces que quisiera, sin aviso y sin salir en el correo.
begin;
select (select id from public.employees where name = 'Cajera Prueba') caja, (select id from public.employees where name = 'Mesera Prueba') mesera,
       (select id from public.dishes where name = 'Limonada rosa') limonada \gset
update public.gestion_settings set alert_emails = 'alertas@prueba.test';
update public.pos_sessions set status = 'cerrada', closed_at = now() where status = 'abierta';   -- un turno nuevo, solo con estos canjes
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_cash_open(:caja, '1111', 0, 0) as ses \gset
-- Tres cuentas seguidas con 2 limonadas canjeadas, cobradas en Ref 0
select public.pos_open(:mesera, '2222', null, 'Canje 1') as k1 \gset
select public.pos_add(:mesera, '2222', :k1, jsonb_build_array(jsonb_build_object('dish_id', :limonada, 'qty', 2)));
select public.pos_send(:mesera, '2222', :k1);
reset role;
select id as l1 from public.pos_items where order_id = :k1 \gset
set role authenticated;
select public.pos_canje(:caja, '1111', :k1, jsonb_build_array(jsonb_build_object('id', :l1, 'qty', 2))) ->> 'valor' as v1 \gset
select public.pos_pay(:caja, '1111', :k1, '[]'::jsonb) ->> 'closed' as c1 \gset
select public.pos_open(:mesera, '2222', null, 'Canje 2') as k2 \gset
select public.pos_add(:mesera, '2222', :k2, jsonb_build_array(jsonb_build_object('dish_id', :limonada, 'qty', 2)));
select public.pos_send(:mesera, '2222', :k2);
reset role;
select id as l2 from public.pos_items where order_id = :k2 \gset
set role authenticated;
select public.pos_canje(:caja, '1111', :k2, jsonb_build_array(jsonb_build_object('id', :l2, 'qty', 2)));
select public.pos_pay(:caja, '1111', :k2, '[]'::jsonb);
reset role;
select prueba.ok(not exists (select 1 from public.pos_reports where data ->> 'kind' = 'alerta' and data ->> 'clave' like 'canjes-%'),
  'con 2 canjes en el turno todavía no se avisa al dueño');
set role authenticated;
select public.pos_open(:mesera, '2222', null, 'Canje 3') as k3 \gset
select public.pos_add(:mesera, '2222', :k3, jsonb_build_array(jsonb_build_object('dish_id', :limonada, 'qty', 2)));
select public.pos_send(:mesera, '2222', :k3);
reset role;
select id as l3 from public.pos_items where order_id = :k3 \gset
set role authenticated;
select public.pos_canje(:caja, '1111', :k3, jsonb_build_array(jsonb_build_object('id', :l3, 'qty', 2)));
select public.pos_pay(:caja, '1111', :k3, '[]'::jsonb);
reset role;
select prueba.ok(:'c1'::boolean and (select count(*) from public.pos_orders where id in (:k1, :k2, :k3) and status = 'cobrada') = 3,
  'las tres cuentas con canje se cobran en Ref 0');
select data as al from public.pos_reports where data ->> 'kind' = 'alerta' and data ->> 'clave' like 'canjes-%' order by id desc limit 1 \gset
select prueba.ok(:'al'::jsonb ->> 'titulo' = 'Ya van 3 canjes de la tarjeta de puntos en este turno'
                 and jsonb_array_length(:'al'::jsonb -> 'lineas') = 3
                 and (:'al'::jsonb -> 'lineas' ->> 2) like '%2 Limonada rosa · valía Ref 4,00 · Cajera%',
  'al tercer canje del turno le llega un aviso al dueño con la lista (cuenta, premio, lo que valía y quién)');
select public.pos_session_report(:ses) as rep \gset
select prueba.ok(jsonb_array_length(:'rep'::jsonb -> 'canjes') = 3
                 and (select bool_and((x ->> 'valor')::numeric = 4 and x ->> 'premio' = '2 Limonada rosa' and x ->> 'by' like 'Cajera%')
                      from jsonb_array_elements(:'rep'::jsonb -> 'canjes') x),
  'el correo del cierre trae los 3 canjes: qué se regaló, cuánto valía (Ref 4 cada uno) y quién lo hizo');
rollback;

-- ---------------------------------------------------------------- c2 · cierre ciego de verdad
-- Antes: cualquier tablet, sin PIN, pedía a la base cuánto efectivo debía haber (pos_cash_summary), y la vista previa con el PIN
-- de cajera lo daba a cualquier hora; el «primer conteo» vivía solo en la memoria de la página.
begin;
select (select id from public.employees where name = 'Cajera Prueba') caja, (select id from public.employees where name = 'Mesera Prueba') mesera \gset
update public.pos_sessions set status = 'cerrada', closed_at = now() where status = 'abierta';
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_cash_open(:caja, '1111', 20, 0) as ses \gset
select public.pos_open(:mesera, '2222', null, 'Ciego') as o \gset
select public.pos_add(:mesera, '2222', :o, jsonb_build_array(jsonb_build_object('dish_id', (select min(id) from public.dishes where jsonb_array_length(variants) = 0 and available), 'qty', 1)));
select public.pos_send(:mesera, '2222', :o);
reset role;
select total as t from public.pos_totals(:o) \gset
set role authenticated;
select public.pos_pay(:caja, '1111', :o, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :t, 'device', 'Caja')));
select public.pos_cash_summary() as sm \gset
select prueba.ok(:'sm'::jsonb -> 'methods' -> 'efectivo_usd' is null and :'sm'::jsonb ->> 'sales' is null and :'sm'::jsonb ->> 'service' is null
                 and :'sm'::jsonb ->> 'delivery' is null and (:'sm'::jsonb ->> 'ciego')::boolean
                 and not exists (select 1 from jsonb_array_elements(:'sm'::jsonb -> 'payments') x where x ->> 'method' in ('efectivo_usd', 'efectivo_bs')),
  'antes del primer conteo, la tablet (sin PIN) no recibe el efectivo cobrado, sus pagos, ni las ventas, el servicio o el delivery');
select prueba.ok((:'sm'::jsonb ->> 'orders')::int >= 1 and :'sm'::jsonb ->> 'opening_usd' is not null, 'sí ve cuántos pedidos van y el fondo que ella misma abrió');
select prueba.falla(format('select public.pos_cash_blind(%s, %L, %L)', :mesera, '2222', '{"efectivo_usd": 1}'), 'permiso', 'guardar el conteo pide el PIN de quien cobra');
select public.pos_cash_blind(:caja, '1111', format('{"efectivo_usd": %s}', :t + 15)::jsonb) as rev \gset
select prueba.ok((:'rev'::jsonb -> 'methods' -> 'efectivo_usd' ->> 'amount')::numeric = :t and (:'rev'::jsonb ->> 'sales')::numeric > 0
                 and :'rev'::jsonb ->> 'blind_at' is not null and :'rev'::jsonb ->> 'ciego' is null,
  'al guardar el primer conteo («Revisar y enviar») ya llega lo esperado');
select prueba.ok((public.pos_cash_summary() -> 'methods' -> 'efectivo_usd' ->> 'amount')::numeric = :t, 'y desde entonces el arqueo llega completo (aunque se recargue la página)');
select public.pos_cash_blind(:caja, '1111', format('{"efectivo_usd": %s}', :t + 20)::jsonb);
reset role;
select prueba.ok((select (blind_count ->> 'efectivo_usd')::numeric = :t + 15 and blind_count ? 'efectivo_bs' and blind_count ->> 'efectivo_bs' is null and blind_by = :caja
                  from public.pos_sessions where id = :ses),
  'el primer conteo queda guardado en la base con quién lo hizo, y no se cambia si se vuelve a «Revisar»');
select prueba.ok(exists (select 1 from public.pos_log where action = 'conteo_ciego' and employee_id = :caja), 'queda en el registro');
update public.pos_orders set status = 'anulada' where status = 'abierta';   -- las que dejaron abiertas otras pruebas
set role authenticated;
select public.pos_cash_close(:caja, '1111', format('{"efectivo_usd": %s}', :t + 20)::jsonb, 'Recontado') ->> 'id' as cerrada \gset
reset role;
select data as rep from public.pos_reports where session_id = :ses and data ->> 'kind' is null order by id desc limit 1 \gset
select prueba.ok((:'rep'::jsonb -> 'session' -> 'blind_count' ->> 'efectivo_usd')::numeric = :t + 15
                 and (:'rep'::jsonb -> 'session' -> 'counted' ->> 'efectivo_usd')::numeric = :t + 20 and :'rep'::jsonb -> 'session' ->> 'blind_by' like 'Cajera%',
  'el correo del cierre lleva el primer conteo (antes de ver lo esperado) y el conteo final');
-- Sin «Revisar» antes (página vieja): la vista previa guarda el conteo de ese momento como primero
update public.pos_sessions set status = 'cerrada', closed_at = now() where status = 'abierta';
set role authenticated;
select public.pos_cash_open(:caja, '1111', 0, 0) as ses2 \gset
select public.pos_cash_preview(:caja, '1111', '{}'::jsonb) -> 'session' as pv \gset
reset role;
select prueba.ok((select blind_at is not null and blind_count ->> 'efectivo_usd' is null from public.pos_sessions where id = :ses2)
                 and :'pv'::jsonb ->> 'blind_at' is not null,
  'ver la vista previa sin haber contado deja anotado «sin contar» a esa hora (el dueño lo ve en el correo)');
rollback;
