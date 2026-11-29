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
