-- Arreglos de seguridad de la revisión del 25/11: el freno del PIN (por GET, «stable» y tope por persona), el dueño sin
-- dos pasos, lo que la tablet lee sin PIN, los ayudantes de formato y el carrito de WhatsApp. Cada parte fallaba antes.
-- El freno general y los contadores por persona no se deshacen con rollback: se dejan en cero al empezar y al terminar.
\set ON_ERROR_STOP 1
\set QUIET 1
select (select id from public.employees where name = 'Cajera Prueba') caja, (select id from public.employees where name = 'Mesera Prueba') mesera \gset
select id as gyozas from public.dishes where name = 'Gyozas' \gset
create or replace function prueba.pin_en_cero(p_emp bigint) returns void language plpgsql as $$
declare s text;
begin
  foreach s in array array['public.pos_pin_seguidos_' || p_emp, 'public.pos_pin_espera_' || p_emp, 'public.pos_pin_ultimo_' || p_emp] loop
    if to_regclass(s) is not null then perform setval(s::regclass, 1, false); end if;
  end loop;
end $$;
select setval('public.pos_pin_fallos_seq', 1, false), setval('public.pos_pin_ventana_seq', 1, false),
       prueba.pin_en_cero(:caja), prueba.pin_en_cero(:mesera);

-- ---------------------------------------------------------------- u1: por GET no se revisa ningún PIN
-- PostgREST abre en solo lectura los GET (y los POST a funciones «stable»): ahí los PIN equivocados no se anotaban y se
-- probaban los 10.000 en minutos. Ahora ni el bueno ni el malo se revisan.
begin transaction read only;
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', true);
select prueba.falla(format('select public.pos_announcements(%s, %L)', :mesera, '2222'), 'solo lectura', 'por GET ni con el PIN correcto se entra (no hay forma de saber si acertó)');
select prueba.falla(format('select public.pos_announcements(%s, %L)', :mesera, '0000'), 'solo lectura', 'por GET un PIN equivocado tampoco se revisa');
select prueba.falla(format('select public.pos_check_pin(%s, %L)', :mesera, '2222'), 'solo lectura', 'pos_check_pin tampoco revisa en solo lectura');
select prueba.falla($$select public.pos_pin_login('2222', false)$$, 'solo lectura', 'ni la entrada con solo el PIN (el barrido 0000–9999)');
select prueba.falla(format('select public.wa_pending(%s, %L)', :caja, '1111'), 'solo lectura', 'ni los pedidos de WhatsApp');
select prueba.falla(format('select public.wa_inbox(%s, %L)', :caja, '1111'), 'solo lectura', 'ni la bandeja de WhatsApp');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', true);
select prueba.falla(format($$select public.pos_offline_sync('{"uuid":"solo-lectura-1","emp":%s,"pin":"2222","order":{"kind":"llevar"},"items":[]}')$$, :mesera),
  'Sin permiso', 'ni lo que sube la laptop sin internet (también trae el PIN)');
rollback;
select prueba.ok(not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.provolatile <> 'v'
     and p.prosrc ~ '(pos_auth|pos_auth_charge|pos_check_pin|pos_pin_login|pos_pin_probar)\s*\(|crypt\('),
  'ninguna función «stable» revisa un PIN (por POST también correría en solo lectura): wa_pending y wa_inbox son volatile');

-- ---------------------------------------------------------------- u1: tope por persona que no se borra solo
begin;
delete from public.pos_log where action = 'pin_fallido' and (employee_id is null or employee_id in (:caja, :mesera));
set ichiraku.pin_freno = '10';
set ichiraku.pin_tope = '10';
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.falla(format('select public.pos_announcements(%s, %L)', :mesera, lpad(g::text, 4, '0')), 'PIN incorrecto', 'PIN equivocado ' || g)
  from generate_series(1, 10) g;
reset role;
select setval('public.pos_pin_ventana_seq', extract(epoch from clock_timestamp())::bigint - 61);   -- pasa el minuto del freno general
set role authenticated;
select prueba.falla(format('select public.pos_announcements(%s, %L)', :mesera, '2222'), '15 minutos',
  'tras 10 PIN equivocados seguidos, ni con su PIN entra hasta 15 minutos después (antes bastaba esperar el minuto del freno general)');
select prueba.ok((public.pos_check_pin(:mesera, '2222') ->> 'error') like '%15 minutos%', 'tampoco tocando su nombre');
select prueba.ok((public.pos_pin_login('2222') ->> 'error') like '%15 minutos%', 'ni con solo el PIN');
select prueba.ok(public.pos_announcements(:caja, '1111') is not null, 'las demás personas siguen entrando');
reset role;
-- Pasan los 15 minutos: puede probar uno; si se equivoca, otros 15 (el contador no volvió a cero solo)
select setval(('public.pos_pin_espera_' || :mesera)::regclass, extract(epoch from clock_timestamp())::bigint - 1);
set role authenticated;
select prueba.falla(format('select public.pos_announcements(%s, %L)', :mesera, '0011'), 'PIN incorrecto', 'pasados los 15 minutos puede probar un PIN');
select prueba.falla(format('select public.pos_announcements(%s, %L)', :mesera, '2222'), '15 minutos', 'si se equivocó, otros 15 minutos: el contador no se borra solo con el tiempo');
reset role;
-- El dueño le pone un PIN nuevo: queda desbloqueada
select set_config('request.jwt.claims', '{"role":"service_role"}', false);
select public.pos_set_pin(:mesera, '2222');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.ok(public.pos_announcements(:mesera, '2222') is not null, 'con un PIN nuevo del dueño vuelve a entrar');
-- Uso normal: equivocarse un par de veces y acertar no bloquea, y acertar deja el contador en cero
select prueba.falla(format('select public.pos_announcements(%s, %L)', :mesera, '0012'), 'PIN incorrecto', 'se equivoca una vez');
select prueba.ok((public.pos_check_pin(:mesera, '0013') ->> 'error') = 'PIN incorrecto', 'y otra en la pantalla');
select prueba.ok(public.pos_announcements(:mesera, '2222') is not null, 'y entra con su PIN como siempre');
reset role;
-- Una tablet que se quedó con el PIN viejo y sigue llamando sola (siempre el mismo PIN): no bloquea a la persona
set ichiraku.pin_freno = '100000';   -- aquí solo se mira el tope por persona
set role authenticated;
select prueba.falla(format('select public.pos_announcements(%s, %L)', :mesera, '7777'), 'PIN incorrecto', 'la tablet vieja llama con el PIN de antes (' || g || ')')
  from generate_series(1, 15) g;
select prueba.ok(public.pos_announcements(:mesera, '2222') is not null, 'repetir el mismo PIN equivocado no cuenta: sigue entrando con el suyo');
reset role;
select prueba.ok(pg_sequence_last_value(('public.pos_pin_seguidos_' || :mesera)::regclass) is null, 'al acertar, su contador vuelve a cero');
select set_config('request.jwt.claims', '', false);
rollback;
reset ichiraku.pin_freno;
reset ichiraku.pin_tope;
select setval('public.pos_pin_fallos_seq', 1, false), setval('public.pos_pin_ventana_seq', 1, false),
       prueba.pin_en_cero(:caja), prueba.pin_en_cero(:mesera);

-- ---------------------------------------------------------------- u4: el dueño sin el código de dos pasos
begin;
insert into public.staff (email, role) values ('dueno@prueba.test', 'dueño'), ('puente@prueba.test', 'impresora') on conflict do nothing;
update public.pos_reports set status = 'enviado' where status <> 'enviado';   -- solo el de esta prueba queda por enviar
insert into public.pos_reports (recipients, data) values ('dueno@prueba.test', '{"kind":"cierre"}') returning id as rep \gset
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal1"}', true);
select prueba.ok(not public.pos_is_device(), 'con solo la contraseña del dueño no se pasa por tablet');
select prueba.falla('select public.pos_order(1)', 'no está autorizado', 'ni se leen pedidos ni clientes');
select prueba.falla('select public.pos_lan_token()', 'Sin permiso', 'ni la llave de la red local');
select prueba.falla('select count(*) from public.pos_report_next(0)', 'Sin permiso', 'ni se apartan los cierres por enviar');
select prueba.falla(format('select public.pos_report_done(%s, true, %L)', :rep, ''), 'Sin permiso', 'ni se marcan enviados');
select prueba.falla('select count(*) from public.pos_print_next(50)', 'Sin permiso', 'ni se lee la cola de impresión');
select prueba.falla($$select public.pos_print_done(1, true, '')$$, 'Sin permiso', 'ni se marca impresa');
select prueba.falla($$select public.pos_incoming_push('[{"source":"paypal","tx_id":"FALSO-1","amount":55,"currency":"USD","received_at":"2026-11-25T12:00:00Z"}]')$$,
  'Sin permiso', 'ni se suben pagos recibidos falsos');
select prueba.falla($$select public.pos_incoming_checked('paypal', '')$$, 'Sin permiso', 'ni se dice que el puente revisó los pagos');
select prueba.falla($$select public.pos_bridge_check(1, '{"ips":["10.6.6.6"]}')$$, 'Sin permiso', 'ni se cambia la dirección de la laptop');
select prueba.falla($$select public.pos_offline_sync('{"uuid":"aal1-prueba-1","order":{"kind":"llevar"},"items":[]}')$$, 'Sin permiso', 'ni se suben pedidos sin internet');
select prueba.falla($$select public.pos_offline_pay('{"uuid":"aal1-prueba-2","order":{},"lines":[]}')$$, 'Sin permiso', 'ni cobros sin internet');
-- Con el código (aal2) es Gestión: sí puede
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true);
select prueba.ok(public.pos_is_device(), 'con los dos pasos el dueño sí usa la caja');
select prueba.ok((select count(*) from public.pos_report_next(0) where id = :rep) = 1, 'y aparta los cierres por enviar');
-- La laptop (cuenta impresora) sigue igual
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', true);
select public.pos_report_done(:rep, true, '');
select prueba.ok((select count(*) from public.pos_print_next(1)) >= 0 and public.pos_bridge_check(999999, '{}') is null, 'el puente lee la cola y revisa si hay versión nueva');
reset role;
select prueba.ok((select status = 'enviado' and sent_by = 'laptop' from public.pos_reports where id = :rep), 'y marca el cierre enviado');
rollback;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------- u15: lo que la tablet ve sin PIN
begin;
insert into public.staff (email, role) values ('dueno@prueba.test', 'dueño') on conflict do nothing;
insert into public.customers (name, doc_id, phone, email) values ('Rin Prueba', 'V77665544', '584140007766', 'rin@prueba.test') returning id as cli \gset
insert into public.pos_orders (kind, label, status, opened_at, closed_at, customer_id)
  values ('llevar', 'Pedido de hace días', 'cobrada', now() - interval '3 days', now() - interval '3 days', :cli) returning id as viejo \gset
insert into public.pos_orders (kind, label, customer_id) values ('llevar', 'Pedido abierto', :cli) returning id as abierto \gset
insert into public.pos_sessions (status, opened_at, closed_at) values ('cerrada', now() - interval '3 days', now() - interval '3 days' + interval '8 hours')
  returning id as turno_viejo \gset
select not exists (select 1 from public.pos_sessions where status = 'abierta') as hay_que_abrir \gset
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', true);
\if :hay_que_abrir
select public.pos_cash_open(:caja, '1111', 0, 0);
\endif
select prueba.ok(public.pos_order(:viejo) is null, 'la tablet ya no lee pedidos cobrados de otros días (antes se recorrían todos y se juntaban clientes)');
select public.pos_order(:abierto) as o \gset
select prueba.ok((:'o'::jsonb -> 'client' ->> 'name') = 'Rin Prueba' and (:'o'::jsonb -> 'client' ->> 'phone') = '584140007766',
  'en un pedido abierto ve el nombre y el teléfono del cliente (los pide para cobrar)');
select prueba.ok(not (:'o'::jsonb -> 'client' ? 'doc_id') and not (:'o'::jsonb -> 'client' ? 'email'), 'pero no la cédula ni el correo');
select prueba.ok(public.pos_cash_summary() is not null, 've el arqueo de la caja abierta');
select prueba.falla(format('select public.pos_cash_summary(%s)', :turno_viejo), 'Sin permiso', 'pero no el de turnos anteriores');
select prueba.ok(public.pos_tabs_list() = '[]'::jsonb, 'sin PIN no ve lo que debe el personal');
select prueba.falla(format('select public.pos_tabs_list(%s, %L)', :mesera, '2222'), 'permiso para cobrar', 'con el PIN de quien no cobra, tampoco');
select prueba.ok(jsonb_typeof(public.pos_tabs_list(:caja, '1111') -> 0 -> 'balance') = 'number', 'con el PIN de quien cobra, sí (abonos y «a cuenta»)');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true);
select prueba.ok((public.pos_order(:viejo) -> 'client' ->> 'doc_id') = 'V77665544', 'Gestión (dueño con dos pasos) ve todo el pedido');
select prueba.ok((public.pos_cash_summary(:turno_viejo) ->> 'id')::bigint = :turno_viejo, 'y el arqueo de cualquier turno');
rollback;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------- i16: ayudantes de formato
select prueba.ok(not exists (select 1 from unnest(array['public.pos_line(text, text, integer)', 'public.pos_money(numeric)', 'public.pos_doc(text)',
                                                       'public.pos_person_name(integer)', 'public.pos_now_txt()']) f, unnest(array['anon', 'authenticated']) r
                             where has_function_privilege(r, f::regprocedure, 'execute')),
  'ni el público ni las cuentas llaman directo a pos_line, pos_money, pos_doc, pos_person_name y pos_now_txt');
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false);
select prueba.falla($$select length(public.pos_line('a', 'b', 20000000))$$, 'permission denied', 'el público no arma textos gigantes con pos_line');
reset role;
select set_config('request.jwt.claims', '', false);
select prueba.ok(length(public.pos_line('a', 'b', 5000000)) <= 200, 'y el ancho tiene tope aunque se lo pida una función');
select prueba.ok(public.pos_line('Total', 'Ref 10,00') = 'Total' || repeat(' ', 34) || 'Ref 10,00' and length(public.pos_line('Plato', 'Ref 1,00', 24)) = 24,
  'los tickets salen igual (48 y 24 columnas)');
-- Las funciones que NO son definer corren con los permisos de quien llama (no saltan la seguridad por filas), pero igual
-- gastan memoria y tiempo: el público solo llama las de cálculo revisadas. Una nueva se revoca o se revisa y se añade aquí.
select prueba.ok(
  (select coalesce(array_agg(p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')'), '{}')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and not p.prosecdef and p.prorettype <> 'trigger'::regtype
      and has_function_privilege('anon', p.oid, 'execute')
      and p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' <> all (array[
        'ann_for(p_aud text, p_job text)', 'att_today()', 'imp_family(u text)', 'imp_norm(p text)', 'imp_num(p text)', 'imp_unit(p text)',
        'jgo_bj_mensaje(p_estado text, p_premio integer)', 'jgo_bj_total(p_cartas jsonb)', 'mis_hoy()', 'mis_tipo_cierre(p_tipo text)',
        'mis_tipo_dia(p_fecha date)', 'mis_tipo_medible(p_tipo text)', 'phone_key(p text)', 'pos_dinero(x numeric)', 'pos_factura_ok(p text)',
        'pos_fold(p text)', 'pos_hora(t timestamp with time zone)', 'pos_metodo_nombre(k text)', 'pos_num_ok(x numeric, maximo numeric)',
        'prep_cost(p_prep bigint)', 'unit_factor(u text)', 'unit_family(u text)'])) = '{}'::text[],
  'el público solo llama funciones sin permisos elevados de la lista revisada (cálculos cortos)');

-- ---------------------------------------------------------------- w1 y w2: el carrito de WhatsApp de la carta
begin;
insert into public.categories (name, position, es_extra) values ('Extras seguridad', 99, true) returning id as cext \gset
insert into public.dishes (category_id, name, price, tags, position) values (:cext, 'Extra huevo seguridad', 1, '{}', 1) returning id as huevo \gset
insert into public.dishes (category_id, name, price, tags, position)
  values ((select category_id from public.dishes where id = :gyozas), 'Bolsa seguridad', 0.5, '{solo-caja}', 99) returning id as bolsa \gset
update public.dishes set available = true where id = :gyozas;
select price as precio_gyozas from public.dishes where id = :gyozas \gset
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select prueba.falla(format('select public.wa_cart_create(''[{"dish_id": %s, "qty": 1}]'')', :bolsa), 'no está en la carta', 'por WhatsApp no se pide lo «solo-caja» (envases, bolsa)');
select prueba.falla(format('select public.wa_cart_create(''[{"dish_id": %s, "qty": 1}, {"dish_id": %s, "qty": 1}]'')', :gyozas, :huevo), 'extra',
  'ni un extra suelto');
-- w1: tope por cliente (la dirección que pasa PostgREST), además del de todos
select set_config('request.headers', '{"x-forwarded-for": "203.0.113.7, 10.0.0.1"}', true);
select count(public.wa_cart_create(format('[{"dish_id": %s, "qty": 1}]', :gyozas)::jsonb)) from generate_series(1, 20) \gset
select prueba.falla(format('select public.wa_cart_create(''[{"dish_id": %s, "qty": 1}]'')', :gyozas), 'muchos pedidos seguidos',
  'un mismo cliente no arma más de 20 carritos en 10 minutos (antes llenaba el tope de todos)');
select set_config('request.headers', '{"cf-connecting-ip": "198.51.100.20", "x-forwarded-for": "203.0.113.7"}', true);
select prueba.ok(public.wa_cart_create(format('[{"dish_id": %s, "qty": 1}]', :gyozas)::jsonb) ? 'code', 'otro cliente sigue pidiendo');
select set_config('request.headers', '', true);
reset role;
select prueba.ok((select count(*) from public.wa_carts where client_hash <> '' and created_at = now()) = 21, 'del cliente solo se guarda la huella');
select prueba.ok(not exists (select 1 from public.wa_carts where client_hash like '%203.0.113.7%' or client_hash like '%198.51%'), 'nunca la dirección');
update public.wa_carts set created_at = now() - interval '11 minutes' where client_hash <> '';
select public.wa_cart_create(format('[{"dish_id": %s, "qty": 1}]', :gyozas)::jsonb) is not null as otro \gset
select prueba.ok(not exists (select 1 from public.wa_carts where client_hash <> ''), 'y la huella se borra a los 10 minutos');
-- w2: el subtotal con la promoción vigente, igual que la carta y la caja
insert into public.promos (name, percent, days, start_time, end_time, dish_ids)
  values ('Promo seguridad', 15, '{1,2,3,4,5,6,7}', '00:00', '23:59:59.999', array[:gyozas]::bigint[]);
set local role anon;
select public.wa_cart_create(format('[{"dish_id": %s, "qty": 2}]', :gyozas)::jsonb) as c \gset
reset role;
select prueba.ok((:'c'::jsonb ->> 'subtotal')::numeric = 2 * round(:precio_gyozas * 0.85, 2),
  'el subtotal del carrito usa la promoción de ahora, como la carta (antes cobraba el precio lleno)');
rollback;

select setval('public.pos_pin_fallos_seq', 1, false), setval('public.pos_pin_ventana_seq', 1, false),
       prueba.pin_en_cero(:caja), prueba.pin_en_cero(:mesera);
\echo 'TODAS LAS PRUEBAS DE LOS ARREGLOS DE SEGURIDAD PASARON'
