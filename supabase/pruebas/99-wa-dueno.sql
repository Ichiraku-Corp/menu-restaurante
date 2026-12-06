-- WhatsApp: la conversación del dueño con Claude (Edgar, 3/12 y 6/12: «que pudiéramos hablar por WhatsApp»).
-- Vínculo con un código de un solo uso, el bot no le contesta, las cajeras no la ven, Claude lee lo nuevo y le
-- escribe dentro de las 24 h, y la cola no envía dos veces el mismo mensaje. Todo se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
select (select id from public.employees where name = 'Cajera Prueba') caja \gset
update public.wa_settings set owner_conv = null, owner_code = '', owner_code_until = null where id = 1;

-- Llegan dos conversaciones: una clienta (Mei) y el dueño (Kai), los dos todavía como clientes
select set_config('request.jwt.claims', '{"role":"service_role"}', false);
select public.wa_ingest('584120000101', 'Mei', 'wamid.d1', 'text', 'hola') ->> 'conversation_id' as cmei \gset
select public.wa_ingest('584120000102', 'Kai', 'wamid.d2', 'text', 'hola') as r0 \gset
select :'r0'::jsonb ->> 'conversation_id' as ckai \gset
select prueba.ok(not (:'r0'::jsonb ->> 'bot_paused')::boolean and not (public.wa_dueno_estado() ->> 'vinculada')::boolean,
  'antes del vínculo, el dueño es una conversación más (el bot le contesta) y no hay conversación del dueño');

-- El código: 6 cifras, vale 30 minutos
select public.wa_dueno_codigo() as cod \gset
select prueba.ok(:'cod' ~ '^[0-9]{6}$' and (public.wa_dueno_estado() ->> 'codigo_vigente')::boolean, 'Claude genera un código de 6 cifras que vale 30 minutos');
select prueba.ok(not ((public.wa_ingest('584120000101', 'Mei', 'wamid.d3', 'text', '123456 ' || :'cod' || '9') ->> 'bot_paused')::boolean)
  and (select owner_conv from public.wa_settings where id = 1) is null, 'un número parecido al código (otra cifra pegada) no vincula');
select public.wa_ingest('584120000102', 'Kai', 'wamid.d4', 'text', 'Mi código: ' || :'cod') as r1 \gset
select prueba.ok((:'r1'::jsonb ->> 'bot_paused')::boolean and (:'r1'::jsonb ->> 'dueno')::boolean
  and (select owner_conv from public.wa_settings where id = 1) = :ckai
  and (select owner_code from public.wa_settings where id = 1) = '',
  'con el código, esa conversación pasa a ser la del dueño: el bot no le contesta y el código ya no sirve');
select prueba.ok((select sent_by = 'Claude' and body like '✅ Listo: desde este WhatsApp hablas con Claude%' from public.wa_outbox
                  where conversation_id = :ckai order by id desc limit 1), 'le llega la confirmación, firmada por Claude');
select prueba.ok(not ((public.wa_ingest('584120000101', 'Mei', 'wamid.d5', 'text', :'cod') ->> 'bot_paused')::boolean)
  and (select owner_conv from public.wa_settings where id = 1) = :ckai, 'el mismo código desde otro teléfono ya no hace nada');

-- Lo que escribe el dueño: no pasa por el bot ni cuenta como cliente sin leer
select public.wa_ingest('584120000102', 'Kai', 'wamid.d6', 'text', '¿Cómo van las ventas de hoy?') as r2 \gset
select prueba.ok((:'r2'::jsonb ->> 'bot_paused')::boolean and (select unread from public.wa_conversations where id = :ckai) = 0,
  'los mensajes del dueño no los contesta el bot y no quedan «sin leer» para la caja');
select public.wa_dueno_nuevos(0) as n0 \gset
select prueba.ok(jsonb_array_length(:'n0'::jsonb) = 3 and :'n0'::jsonb -> 2 ->> 'body' = '¿Cómo van las ventas de hoy?'
  and not exists (select 1 from jsonb_array_elements(:'n0'::jsonb) x where x ->> 'body' = '123456 ' || :'cod' || '9'),
  'Claude lee lo que escribió el dueño, en orden (y nada de otras conversaciones)');
select prueba.ok(jsonb_array_length(public.wa_dueno_nuevos(((:'n0'::jsonb) -> 2 ->> 'id')::bigint)) = 0, 'después del último, no hay nada nuevo');

-- Claude le contesta dentro de las 24 h
select public.wa_dueno_enviar('Hoy van Ref 120. ¡Buen día!') as e1 \gset
select prueba.ok((select sent_by = 'Claude' and status = 'pendiente' and body = 'Hoy van Ref 120. ¡Buen día!' from public.wa_outbox where id = (:'e1'::jsonb ->> 'id')::bigint),
  'la respuesta de Claude va a la cola de esa conversación');
select prueba.falla($$select public.wa_dueno_enviar('   ')$$, 'vacío', 'un mensaje vacío no sale');
update public.wa_conversations set last_in_at = now() - interval '25 hours' where id = :ckai;
select prueba.falla($$select public.wa_dueno_enviar('¿Sigues ahí?')$$, '24 horas', 'pasadas 24 h desde su último mensaje, WhatsApp no deja escribirle sin plantilla');
select prueba.ok(not (public.wa_dueno_estado() ->> 'ventana_abierta')::boolean, 'el estado dice que la ventana de 24 h está cerrada');
update public.wa_conversations set last_in_at = now() where id = :ckai;

-- La caja no ve ni toca la conversación del dueño
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.ok(not exists (select 1 from jsonb_array_elements(public.wa_inbox(:caja, '1111')) x where (x ->> 'id')::bigint = :ckai)
  and exists (select 1 from jsonb_array_elements(public.wa_inbox(:caja, '1111')) x where (x ->> 'id')::bigint = :cmei),
  'la bandeja de la caja muestra a la clienta pero no la conversación del dueño');
select prueba.falla(format('select public.wa_thread(%s, %L, %s)', :caja, '1111', :ckai), 'privada', 'la caja no abre la conversación del dueño');
select prueba.falla(format('select public.wa_reply(%s, %L, %s, %L)', :caja, '1111', :ckai, 'hola'), 'privada', 'ni le escribe');
select prueba.falla(format('select public.wa_set_paused(%s, %L, %s, false)', :caja, '1111', :ckai), 'privada', 'ni le reactiva el bot');
select prueba.falla('select public.wa_dueno_nuevos(0)', 'permission denied', 'la tablet no lee lo que el dueño le escribe a Claude');
select prueba.falla($$select public.wa_dueno_enviar('x')$$, 'permission denied', 'ni le escribe como Claude');
select prueba.falla('select public.wa_dueno_codigo()', 'permission denied', 'ni pide códigos de vínculo');
reset role;
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false);
select prueba.falla('select public.wa_dueno_estado()', 'permission denied', 'el público tampoco');
reset role;

-- La cola: un envío aparta lo que toma (dos envíos a la vez no mandan dos veces lo mismo); lo que falla se reintenta
select set_config('request.jwt.claims', '{"role":"service_role"}', false);
select public.wa_outbox_next(50) as q1 \gset
select prueba.ok(jsonb_array_length(:'q1'::jsonb) >= 2 and jsonb_array_length(public.wa_outbox_next(50)) = 0,
  'lo que un envío tomó no lo toma otro envío al mismo tiempo');
select public.wa_outbox_done(((:'q1'::jsonb) -> 0 ->> 'id')::bigint, false, '', 'timeout');
select prueba.ok((select (x ->> 'id') from jsonb_array_elements(public.wa_outbox_next(50)) x limit 1) = (:'q1'::jsonb) -> 0 ->> 'id',
  'si falló, el siguiente envío lo reintenta');
update public.wa_outbox set claimed_at = now() - interval '3 minutes' where id = ((:'q1'::jsonb) -> 1 ->> 'id')::bigint;
select prueba.ok(exists (select 1 from jsonb_array_elements(public.wa_outbox_next(50)) x where x ->> 'id' = (:'q1'::jsonb) -> 1 ->> 'id'),
  'si un envío se cortó sin terminar, a los 2 minutos se vuelve a intentar');

-- Un código vencido no vincula
update public.wa_settings set owner_conv = null where id = 1;
select public.wa_dueno_codigo() as cod2 \gset
update public.wa_settings set owner_code_until = now() - interval '1 minute' where id = 1;
select prueba.ok(not ((public.wa_ingest('584120000101', 'Mei', 'wamid.d9', 'text', :'cod2') ->> 'bot_paused')::boolean)
  and (select owner_conv from public.wa_settings where id = 1) is null, 'un código vencido (más de 30 minutos) no vincula');
rollback;
\echo 'TODAS LAS PRUEBAS DE LA CONVERSACIÓN DEL DUEÑO PASARON'
