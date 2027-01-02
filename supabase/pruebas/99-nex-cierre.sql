-- Nex · Cierre del día por WhatsApp (Edgar, 02/01, encuesta nex-primero): al cerrar la caja, Nex le manda a Edgar un resumen
-- corto del turno. Se arma fuera del cierre (cada 5 minutos) y espera si WhatsApp no deja escribirle. Datos inventados; todo
-- se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
select prueba.ok(public.nex_dia('2026-12-31') = 'jueves 31/12' and public.nex_dia('2027-01-03') = 'domingo 03/01', 'el día va con su nombre en español');
-- Sin cajas ni mesas abiertas de las pruebas anteriores (solo dentro de esta prueba)
update public.pos_orders set status = 'anulada' where status = 'abierta';
update public.pos_sessions set status = 'cerrada', closed_at = now() - interval '2 days' where status = 'abierta';
update public.gestion_settings set report_emails = 'dueno@prueba.test', alert_emails = 'alertas@prueba.test';
delete from public.nex_cierres;
insert into public.pos_kv (key, value) values ('nex_cierre', jsonb_build_object('activo', true, 'desde', now()))
on conflict (key) do update set value = excluded.value;
insert into public.pos_rates (rate_date, eur, source) values (public.pos_dia_turno(now()), 100, 'prueba'), (public.pos_dia_turno(now()) - 7, 100, 'prueba')
on conflict (rate_date) do update set eur = 100;

-- Edgar (inventado) vinculado como dueño del WhatsApp; escribió hace un rato (ventana de 24 h abierta)
update public.wa_settings set owner_conv = null, owner_code = '', owner_code_until = null where id = 1;
select set_config('request.jwt.claims', '{"role":"service_role"}', false);
select public.wa_ingest('584120000301', 'Dueño Prueba', 'wamid.nx1', 'text', 'hola') ->> 'conversation_id' as cdue \gset
select public.wa_dueno_codigo() as cod \gset
select public.wa_ingest('584120000301', 'Dueño Prueba', 'wamid.nx2', 'text', 'código ' || :'cod') is not null as x \gset
select prueba.ok((select owner_conv from public.wa_settings where id = 1) = :cdue, 'el dueño de prueba queda vinculado');

select (select id from public.employees where name = 'Cajera Prueba') caja, (select id from public.employees where name = 'Mesera Prueba') mesera,
       (select id from public.dishes where name = 'Gyozas' limit 1) p1, (select price from public.dishes where name = 'Gyozas' limit 1) pr1,
       (select id from public.dishes where name = 'Imo mochi' limit 1) p2,
       (select id from public.pos_tables where area = 'Tokio' and active order by number limit 1) tokio,
       (select id from public.pos_tables where area = 'Feria' and active order by number limit 1) feria \gset

-- ---------------------------------------------------------------- La semana pasada: una mesa de Tokio
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_cash_open(:caja, '1111', 0, 0) as s0 \gset
select public.pos_open(:mesera, '2222', :tokio) as l1 \gset
select public.pos_add(:mesera, '2222', :l1, jsonb_build_array(jsonb_build_object('dish_id', :p1, 'qty', 2)));
select public.pos_send(:mesera, '2222', :l1);
reset role;
select total as tl1 from public.pos_totals(:l1) \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_pay(:caja, '1111', :l1, format('[{"method":"efectivo_usd","amount":%s,"device":"Caja"}]', :tl1)::jsonb);
select public.pos_cash_close(:caja, '1111', prueba.conteo(), '') is not null as x \gset
reset role;
update public.pos_sessions set opened_at = opened_at - interval '7 days', closed_at = closed_at - interval '7 days' where id = :s0;
update public.pos_orders set opened_at = opened_at - interval '7 days', closed_at = closed_at - interval '7 days' where session_id = :s0;

-- ---------------------------------------------------------------- Hoy: tres cuentas cobradas y una anulada
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_cash_open(:caja, '1111', 0, 0) as s1 \gset
-- A: Tokio, en efectivo
select public.pos_open(:mesera, '2222', :tokio) as a \gset
select public.pos_add(:mesera, '2222', :a, jsonb_build_array(jsonb_build_object('dish_id', :p1, 'qty', 3), jsonb_build_object('dish_id', :p2, 'qty', 3)));
select public.pos_send(:mesera, '2222', :a);
reset role;
select total as ta from public.pos_totals(:a) \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_pay(:caja, '1111', :a, format('[{"method":"efectivo_usd","amount":%s,"device":"Caja"}]', :ta)::jsonb);
-- B: para llevar, los mismos platos (cuenta repetida), en pago móvil
select public.pos_open(:mesera, '2222', null, 'Nex B') as b \gset
select public.pos_add(:mesera, '2222', :b, jsonb_build_array(jsonb_build_object('dish_id', :p1, 'qty', 3), jsonb_build_object('dish_id', :p2, 'qty', 3)));
select public.pos_send(:mesera, '2222', :b);
reset role;
select total as tb, round(total * 100, 2) as tb_bs from public.pos_totals(:b) \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_pay(:caja, '1111', :b, format('[{"method":"pago_movil","amount":%s,"reference":"NX123","device":"Caja"}]', :tb_bs)::jsonb);
-- C: Feria, un plato anulado después de cocina y un descuento, en Binance sin confirmar
select public.pos_open(:mesera, '2222', :feria) as c \gset
select public.pos_add(:mesera, '2222', :c, jsonb_build_array(jsonb_build_object('dish_id', :p1, 'qty', 1)));
select public.pos_send(:mesera, '2222', :c);
reset role;
select id as anulado from public.pos_items where order_id = :c order by id desc limit 1 \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_void(:mesera, '2222', :anulado, 'Cliente se arrepintió');
select public.pos_add(:mesera, '2222', :c, jsonb_build_array(jsonb_build_object('dish_id', :p2, 'qty', 2)));
select public.pos_send(:mesera, '2222', :c);
select public.pos_discount(:caja, '1111', :c, 1, 'Cliente frecuente');
reset role;
select total as tc from public.pos_totals(:c) \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_pay(:caja, '1111', :c, format('[{"method":"binance","amount":%s,"device":"Caja"}]', :tc)::jsonb);
-- D: se anula la cuenta entera
select public.pos_open(:mesera, '2222', null, 'Nex D') as d \gset
select public.pos_add(:mesera, '2222', :d, jsonb_build_array(jsonb_build_object('dish_id', :p2, 'qty', 1)));
select public.pos_cancel(:caja, '1111', :d, 'Cliente se fue');
-- Se cierra con Ref 3 de menos en efectivo
select public.pos_cash_close(:caja, '1111', prueba.conteo(jsonb_build_object('efectivo_usd', :ta - 3)), 'Faltan 3 del vuelto de la mesa 1') is not null as x \gset
reset role;
select prueba.ok((select status from public.pos_sessions where id = :s1) = 'cerrada', 'la caja se cierra como siempre (el resumen no se arma dentro del cierre)');
select prueba.ok(not exists (select 1 from public.nex_cierres), 'al cerrar todavía no hay resumen: lo arma la vuelta de cada 5 minutos');

-- ---------------------------------------------------------------- La vuelta arma el resumen y lo manda
create temp table _nx (n int, r jsonb);
insert into _nx select 1, public.nex_cierres_revisar();
select prueba.ok((select r ->> 'armados' from _nx where n = 1) = '1' and (select r ->> 'enviados' from _nx where n = 1) = '1'
                 and (select r ->> 'ventana' from _nx where n = 1) = 'true', 'arma el resumen de la caja recién cerrada y lo manda (Edgar escribió hace poco)');
select prueba.ok(not exists (select 1 from public.nex_cierres where session_id = :s0), 'la caja de la semana pasada (cerrada antes de instalarlo) no manda nada');
select texto as t1 from public.nex_cierres where session_id = :s1 \gset
select :ta + :tb + :tc as tot, round((:ta + :tb + :tc) / 3, 2) as tick, round(((:ta + :tb + :tc) - :tl1) / :tl1 * 100) as pct,
       public.pos_dia_turno(now()) as hoy \gset
select prueba.ok(:'t1' like '🌙 *Nex · Cierre del ' || public.nex_dia(:'hoy'::date) || E'*\nCaja cerrada a las % por ' || public.pos_emp_name(:caja) || '.%', 'empieza con el día del turno y quién cerró la caja');
select prueba.ok(:'t1' like '%💰 *Cobrado:* Ref ' || public.pos_dinero(:tot) || ' · Bs ' || public.pos_dinero(round(:tot * 100, 2)) || '%',
  'dice lo cobrado en Ref y en Bs (a la tasa del día)');
select prueba.ok(:'t1' like '%(ventas Ref % + servicio Ref %)%', 'separa las ventas del servicio');
select prueba.ok(:'t1' like '%🧾 *Pedidos:* 3 · ticket promedio Ref ' || public.pos_dinero(:tick) || '%', 'dice los pedidos cobrados (sin la anulada) y el ticket promedio');
select prueba.ok(:'t1' like '%📊 *Contra el ' || split_part(public.nex_dia(:'hoy'::date), ' ', 1) || ' pasado* (' || to_char(:'hoy'::date - 7, 'DD/MM') ||
                 ', Ref ' || public.pos_dinero(:tl1) || '): +' || :pct || ' % 📈%', 'lo compara con el mismo día de la semana pasada');
select prueba.ok(:'t1' like E'%*Por área*\n%• Tokio: 1 pedido · Ref ' || public.pos_dinero(:ta) || '%' and :'t1' like '%• Feria: 1 pedido · Ref%'
                 and :'t1' like '%• Para llevar: 1 pedido · Ref ' || public.pos_dinero(:tb) || '%', 'separa Tokio, Feria y para llevar');
select prueba.ok(:'t1' like E'%*Cómo pagaron*\n%' and :'t1' like '%• Efectivo $: Ref ' || public.pos_dinero(:ta) || '%'
                 and :'t1' like '%• Pago móvil: Bs ' || public.pos_dinero(:tb_bs) || ' (Ref ' || public.pos_dinero(:tb) || ')%'
                 and :'t1' like '%• Binance: Ref ' || public.pos_dinero(:tc) || '%', 'dice cómo pagaron (los de bolívares también en Bs)');
select prueba.ok(:'t1' like E'%🍜 *Lo más vendido*\n• %' and :'t1' like '%• Gyozas: 6 · Ref ' || public.pos_dinero(6 * :pr1) || '%',
  'lo más vendido, sin contar lo anulado');
select prueba.ok(:'t1' like '%🐢 *No se vendió:* %' and :'t1' not like '%No se vendió:%Gyozas%', 'y lo de la carta que no se vendió');
select prueba.ok(:'t1' like E'%⚠️ *Para revisar*\n%', 'trae lo que hay que revisar');
select prueba.ok(:'t1' like '%• 1 plato anulado (Ref ' || public.pos_dinero(:pr1) || '): ' || public.pos_emp_name(:mesera) || ' 1%', 'los platos anulados, cuánto valían y quién los anuló');
select prueba.ok(:'t1' like '%• 1 cuenta anulada: ' || public.pos_emp_name(:caja) || ' 1%', 'las cuentas anuladas y quién');
select prueba.ok(:'t1' like '%• 1 descuento (Ref 1,00): ' || public.pos_emp_name(:caja) || ' 1%', 'los descuentos');
select prueba.ok(:'t1' like '%• Cuenta repetida: ' || public.pos_order_label(:b) || ' igual a ' || public.pos_order_label(:a) || ' (¿se cobró dos veces?)%',
  'la cuenta cobrada igual a otra (la alerta de cuenta repetida)');
select prueba.ok(:'t1' like '%• Caja: Efectivo $: faltan 3,00%', 'la diferencia de la caja por método');
select prueba.ok(:'t1' like '%• Pagos sin confirmar: 1 de Binance (Ref ' || public.pos_dinero(:tc) || ')%', 'los pagos de Binance sin confirmar');
select prueba.ok(:'t1' like E'%\n📝 *Nota del cierre:* «Faltan 3 del vuelto de la mesa 1»\n%', 'trae la nota de quien cerró (suele explicar la diferencia)');
select prueba.ok(:'t1' like E'%\n\nEl detalle completo está en tu correo.', 'termina diciendo que el detalle está en el correo');
select prueba.ok(length(:'t1') < 2500, 'es corto para WhatsApp (' || length(:'t1') || ' letras)');
select prueba.ok((select count(*) from public.wa_outbox o join public.nex_cierres nc on nc.outbox_id = o.id
                  where nc.session_id = :s1 and nc.estado = 'enviado' and o.conversation_id = :cdue and o.sent_by = 'Nex' and o.body = :'t1'
                    and o.status = 'pendiente') = 1, 'va a la cola de WhatsApp del dueño, firmado por Nex');
insert into _nx select 2, public.nex_cierres_revisar();
select prueba.ok((select r ->> 'armados' from _nx where n = 2) = '0' and (select r ->> 'enviados' from _nx where n = 2) = '0'
                 and (select count(*) from public.wa_outbox where sent_by = 'Nex') = 1, 'la vuelta siguiente no lo repite');

-- ---------------------------------------------------------------- Sin la ventana de 24 h: espera a que Edgar escriba
update public.wa_conversations set last_in_at = now() - interval '25 hours' where id = :cdue;
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_cash_open(:caja, '1111', 0, 0) as s2 \gset
select public.pos_cash_close(:caja, '1111', prueba.conteo(), '') is not null as x \gset
reset role;
insert into _nx select 3, public.nex_cierres_revisar();
select prueba.ok((select r ->> 'armados' from _nx where n = 3) = '1' and (select r ->> 'enviados' from _nx where n = 3) = '0'
                 and (select estado from public.nex_cierres where session_id = :s2) = 'espera'
                 and (select count(*) from public.wa_outbox where sent_by = 'Nex') = 1, 'si Edgar no escribió en 24 h, el resumen espera (WhatsApp no deja sin plantilla)');
select prueba.ok((select texto from public.nex_cierres where session_id = :s2) like E'%\n\nNo hubo ventas en este turno.', 'un turno sin ventas lo dice en una línea');
select public.wa_ingest('584120000301', 'Dueño Prueba', 'wamid.nx3', 'text', 'Buenas noches') is not null as x \gset
insert into _nx select 4, public.nex_cierres_revisar();
select prueba.ok((select r ->> 'enviados' from _nx where n = 4) = '1' and (select estado from public.nex_cierres where session_id = :s2) = 'enviado'
                 and (select count(*) from public.wa_outbox where sent_by = 'Nex') = 2, 'en cuanto Edgar escribe, sale en la vuelta siguiente');

-- ---------------------------------------------------------------- Lo viejo no sale, y se puede apagar
insert into public.nex_cierres (session_id, texto, created_at) values (:s0, 'viejo', now() - interval '4 days');
insert into _nx select 5, public.nex_cierres_revisar();
select prueba.ok((select r ->> 'vencidos' from _nx where n = 5) = '1' and (select estado from public.nex_cierres where session_id = :s0) = 'vencido'
                 and not exists (select 1 from public.wa_outbox where body = 'viejo'), 'lo que esperó más de 3 días ya no sale (queda en el correo)');
update public.pos_kv set value = value || '{"activo": false}' where key = 'nex_cierre';
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_cash_open(:caja, '1111', 0, 0) as s3 \gset
select public.pos_cash_close(:caja, '1111', prueba.conteo(), '') is not null as x \gset
reset role;
insert into _nx select 6, public.nex_cierres_revisar();
select prueba.ok((select r ->> 'accion' from _nx where n = 6) = 'apagado' and not exists (select 1 from public.nex_cierres where session_id = :s3),
  'apagado, no arma ni manda nada');

-- ---------------------------------------------------------------- Permisos
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.falla('select public.nex_cierres_revisar()', 'permission denied', 'una tablet no puede correr la vuelta');
select prueba.falla('select public.nex_cierre_texto(1)', 'permission denied', 'ni leer el resumen de una caja');
select prueba.falla('select public.nex_cierre_datos(1)', 'permission denied', 'ni sus datos');
select prueba.falla('select count(*) from public.nex_cierres', 'permission denied', 'ni la tabla de los resúmenes');
reset role;
rollback;
