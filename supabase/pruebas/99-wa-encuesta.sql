-- WhatsApp con el dueño (Edgar, 14/12): encuestas con botones o lista, archivos que Claude le manda (imagen, video,
-- documento) y archivos que él manda, guardados para que Claude los lea. Solo dentro de las 24 h. Todo se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
update public.wa_settings set owner_conv = null, owner_code = '', owner_code_until = null where id = 1;
select set_config('request.jwt.claims', '{"role":"service_role"}', false);
select public.wa_ingest('584120000201', 'Sol', 'wamid.e1', 'text', 'hola') ->> 'conversation_id' as csol \gset
select public.wa_ingest('584120000202', 'Rin', 'wamid.e2', 'text', 'hola') ->> 'conversation_id' as crin \gset

-- Sin conversación del dueño todavía: nada sale
select prueba.falla($$select public.wa_dueno_encuesta('¿Cuál?', array['A', 'B'])$$, 'código de vínculo', 'sin conversación del dueño no hay encuesta');
select public.wa_dueno_codigo() as cod \gset
select public.wa_ingest('584120000202', 'Rin', 'wamid.e3', 'text', 'código ' || :'cod') is not null as x \gset
select prueba.ok((select owner_conv from public.wa_settings where id = 1) = :crin, 'Rin queda como el dueño');
select prueba.ok((select body like '%contestar las encuestas con los botones%' and body like '%dinero, las claves o borrar datos lo confirmas en la app%'
                  from public.wa_outbox where conversation_id = :crin order by id desc limit 1), 'el aviso del vínculo dice la regla nueva (encuesta del 14/12)');

-- 1) Dos o tres opciones cortas: botones
select public.wa_dueno_encuesta('¿Publico la tienda nueva hoy?', array['Sí, hoy', 'Mañana', 'No'], 'tienda') as e1 \gset
select payload as p1, body as b1, kind as k1, sent_by as s1 from public.wa_outbox where id = (:'e1'::jsonb ->> 'id')::bigint \gset
select prueba.ok(:'k1' = 'encuesta' and :'s1' = 'Claude' and (:'e1'::jsonb ->> 'clave') = 'tienda', 'la encuesta va a la cola de Edgar, firmada por Claude');
select prueba.ok(:'p1'::jsonb #>> '{interactive,type}' = 'button'
  and jsonb_array_length(:'p1'::jsonb #> '{interactive,action,buttons}') = 3
  and :'p1'::jsonb #>> '{interactive,action,buttons,0,reply,id}' = 'enc:tienda:1'
  and :'p1'::jsonb #>> '{interactive,action,buttons,2,reply,title}' = 'No'
  and :'p1'::jsonb #>> '{interactive,body,text}' = '¿Publico la tienda nueva hoy?', 'tres opciones cortas salen como botones, con su clave y su número');
select prueba.ok(:'b1' = E'¿Publico la tienda nueva hoy?\n\n1. Sí, hoy\n2. Mañana\n3. No', 'el texto guarda la pregunta y las opciones numeradas (historial)');

-- 2) Más de tres, o largas: lista (título hasta 24 letras; si no cabe, la descripción lleva el texto)
select public.wa_dueno_encuesta('¿Qué diseño prefieres?', array['Arcade', 'Revista collage', 'Pop dulce con stickers grandes en diagonal', 'Ninguno'], null) as e2 \gset
select payload as p2 from public.wa_outbox where id = (:'e2'::jsonb ->> 'id')::bigint \gset
select prueba.ok(:'p2'::jsonb #>> '{interactive,type}' = 'list'
  and jsonb_array_length(:'p2'::jsonb #> '{interactive,action,sections,0,rows}') = 4
  and length(:'e2'::jsonb ->> 'clave') = 8, 'cuatro opciones salen como lista, con una clave al azar');
select prueba.ok(length(:'p2'::jsonb #>> '{interactive,action,sections,0,rows,2,title}') <= 24
  and :'p2'::jsonb #>> '{interactive,action,sections,0,rows,2,description}' = 'Pop dulce con stickers grandes en diagonal'
  and :'p2'::jsonb #> '{interactive,action,sections,0,rows,0}' ? 'description' = false, 'una opción larga se corta en el título y va entera en la descripción');
select public.wa_dueno_encuesta('¿Cuál?', array['Una opción de más de veinte letras', 'Otra']) as e3 \gset
select prueba.ok((select payload #>> '{interactive,type}' from public.wa_outbox where id = (:'e3'::jsonb ->> 'id')::bigint) = 'list',
  'dos opciones, pero una larga, también va como lista (un botón no la mostraría entera)');
select prueba.falla($$select public.wa_dueno_encuesta('¿Cuál?', array['Sola'])$$, 'de 2 a 10', 'con una sola opción no hay encuesta');
select prueba.falla($$select public.wa_dueno_encuesta('¿Cuál?', array['1','2','3','4','5','6','7','8','9','10','11'])$$, 'de 2 a 10', 'más de 10 opciones, tampoco');
select prueba.falla($$select public.wa_dueno_encuesta('  ', array['A', 'B'])$$, 'pregunta', 'sin pregunta, tampoco');

-- 3) Archivos que Claude le manda
select public.wa_dueno_media('imagen', 'salida/2026-12/captura-1.png', 'La pantalla nueva') as m1 \gset
select prueba.ok((select kind = 'media' and payload ->> 'tipo' = 'imagen' and payload ->> 'ruta' = 'salida/2026-12/captura-1.png' and body = 'La pantalla nueva'
                  from public.wa_outbox where id = (:'m1'::jsonb ->> 'id')::bigint), 'una imagen va a la cola con su ruta y su texto');
select prueba.falla($$select public.wa_dueno_media('audio', 'salida/a.mp3')$$, 'imagen, video o documento', 'solo imagen, video o documento');
select prueba.falla($$select public.wa_dueno_media('imagen', 'entrada/a.png')$$, 'salida/', 'solo archivos de salida/');
select prueba.falla($$select public.wa_dueno_media('documento', 'salida/../secreto.pdf')$$, 'salida/', 'sin subir de carpeta');

-- 4) La cola entrega el payload a la función y, al salir, queda en el historial con su tipo
select prueba.ok(exists (select 1 from jsonb_array_elements(public.wa_outbox_next(50)) x
                         where (x ->> 'id')::bigint = (:'e1'::jsonb ->> 'id')::bigint and x #>> '{payload,interactive,type}' = 'button'),
  'la función recibe la encuesta con sus botones');
select public.wa_outbox_done((:'e1'::jsonb ->> 'id')::bigint, true, 'wamid.encuesta.out1', '') is null as x \gset
select public.wa_outbox_done((:'m1'::jsonb ->> 'id')::bigint, true, 'wamid.encuesta.out2', '') is null as x \gset
select prueba.ok((select type from public.wa_messages where wa_id = 'wamid.encuesta.out1') = 'interactive'
  and (select type from public.wa_messages where wa_id = 'wamid.encuesta.out2') = 'image', 'en el historial quedan como encuesta e imagen');

-- 5) Su respuesta vuelve como mensaje suyo con la clave y el número
select public.wa_ingest('584120000202', 'Rin', 'wamid.e4', 'interactive', 'Mañana', '{"reply_id": "enc:tienda:2"}'::jsonb) is not null as x \gset
select prueba.ok(exists (select 1 from jsonb_array_elements(public.wa_dueno_nuevos(0)) x where x ->> 'body' = 'Mañana' and x #>> '{payload,reply_id}' = 'enc:tienda:2'),
  'Claude ve qué eligió: «Mañana» (enc:tienda:2)');

-- 6) Lo que él manda queda guardado: la función anota dónde (solo en su conversación)
select public.wa_ingest('584120000202', 'Rin', 'wamid.e5', 'document', 'el menú nuevo', '{"media": {"tipo": "document", "id": "777"}}'::jsonb) is not null as x \gset
select public.wa_ingest('584120000201', 'Sol', 'wamid.e6', 'document', 'cv', '{"media": {"tipo": "document", "id": "778"}}'::jsonb) is not null as x \gset
select public.wa_dueno_archivo('wamid.e5', 'entrada/2026-12/wamid.e5.pdf', 'application/pdf', 'menu.pdf') is null as x \gset
select public.wa_dueno_archivo('wamid.e6', 'entrada/2026-12/wamid.e6.pdf', 'application/pdf', 'cv.pdf') is null as x \gset
select prueba.ok((select payload ->> 'ruta' = 'entrada/2026-12/wamid.e5.pdf' and payload ->> 'nombre' = 'menu.pdf' and payload #>> '{media,id}' = '777'
                  from public.wa_messages where wa_id = 'wamid.e5'), 'el documento del dueño queda con su ruta y su nombre');
select prueba.ok((select not (payload ? 'ruta') from public.wa_messages where wa_id = 'wamid.e6'), 'en otra conversación no se anota nada');

-- 7) Pasadas 24 h: ni encuesta ni archivo (sin plantillas: esperan a que escriba)
update public.wa_conversations set last_in_at = now() - interval '25 hours' where id = :crin;
select prueba.falla($$select public.wa_dueno_encuesta('¿Cuál?', array['A', 'B'])$$, 'espera a que escriba', 'pasadas 24 h la encuesta espera a que Edgar escriba');
select prueba.falla($$select public.wa_dueno_media('imagen', 'salida/x.png')$$, '24 horas', 'y el archivo tampoco sale');

-- 8) Nadie más las usa: ni la carta ni las tablets
select prueba.ok(not has_function_privilege('anon', 'public.wa_dueno_encuesta(text, text[], text)', 'execute')
  and not has_function_privilege('authenticated', 'public.wa_dueno_encuesta(text, text[], text)', 'execute')
  and not has_function_privilege('authenticated', 'public.wa_dueno_media(text, text, text, text)', 'execute')
  and not has_function_privilege('authenticated', 'public.wa_dueno_archivo(text, text, text, text)', 'execute')
  and has_function_privilege('service_role', 'public.wa_dueno_archivo(text, text, text, text)', 'execute'),
  'solo la sesión de Claude (encuesta y archivos) y la función (archivo que llega) las pueden usar');
select prueba.ok((select not public from storage.buckets where id = 'whatsapp-dueno'), 'el depósito de los archivos es privado');

rollback;
\echo 'TODAS LAS PRUEBAS DE LAS ENCUESTAS Y ARCHIVOS CON EL DUEÑO PASARON'
