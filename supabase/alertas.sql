-- ============================================================================
-- Alertas al correo del dueño (Ichiraku)
--  · Cierre de caja que no cuadra por más de lo indicado en Gestión → Dinero → Ventas (Ajustes); Ref 5 si no se cambia
--    (igual que la regla del cierre: si pasa de Ref 5, se explica en la nota). En total o en un solo método.
--  · Platos anulados después de ir a cocina: uno caro (Ref 20 o más) o el tercero del día.
--  · Descuentos grandes: Ref 15 o más, o más del 25 % de la cuenta.
--  · La laptop de caja sin conectarse 15 minutos con la caja abierta.
--  · Más de 2 canjes de la tarjeta de puntos en un turno (cada uno de más vuelve a avisar).
--  · Una cuenta cobrada igual a otra cobrada hace menos de 45 minutos (la caja además pregunta antes de cobrarla).
--  · Lo que las tablets le dejaron a la laptop sin internet y la laptop no subió (sinred.sql, pos_offline_revisar).
--  Van por la misma cola de correos del cierre (pos_reports): las envía el servidor (función «correo») y,
--  de respaldo, la laptop. La de «laptop sin conexión» solo la puede enviar el servidor (necesita las
--  claves del correo en Supabase → Edge Functions → Secrets).
-- Se ejecuta después de pos.sql y correo.sql. Se puede volver a ejecutar.
-- ============================================================================

alter table public.gestion_settings add column if not exists alert_emails text not null default '';
alter table public.gestion_settings add column if not exists alert_cash_diff numeric(10,2) not null default 5;

-- Encola una alerta. La misma clave no se repite en 12 horas. Sin correos configurados, no hace nada.
create or replace function public.pos_alerta(p_clave text, p_titulo text, p_lineas text[]) returns boolean
language plpgsql security definer set search_path = public as $$
declare rcp text;
begin
  select coalesce(nullif(trim(alert_emails), ''), trim(report_emails)) into rcp from public.gestion_settings limit 1;
  if coalesce(rcp, '') = '' then return false; end if;
  if exists (select 1 from public.pos_reports where data ->> 'kind' = 'alerta' and data ->> 'clave' = p_clave
             and created_at > now() - interval '12 hours') then return false; end if;
  insert into public.pos_reports (session_id, recipients, data)
  values ((select id from public.pos_sessions where status = 'abierta' limit 1), rcp,
          jsonb_build_object('kind', 'alerta', 'clave', p_clave, 'titulo', p_titulo, 'lineas', to_jsonb(coalesce(p_lineas, '{}'::text[])), 'at', now()));
  return true;
end $$;
revoke execute on function public.pos_alerta(text, text, text[]) from anon, public, authenticated;

create or replace function public.pos_metodo_nombre(k text) returns text
language sql immutable set search_path = public as $$
  select case k when 'efectivo_usd' then 'Efectivo $' when 'efectivo_bs' then 'Efectivo Bs' when 'pago_movil' then 'Pago móvil'
                when 'punto_juridico' then 'Punto jurídico' when 'punto_natural' then 'Punto natural'
                when 'punto_debito' then 'Punto débito' when 'punto_credito' then 'Punto crédito' when 'zelle' then 'Zelle'
                when 'binance' then 'Binance' when 'paypal' then 'PayPal' else k end
$$;
create or replace function public.pos_hora(t timestamptz) returns text
language sql stable set search_path = public as $$ select to_char(t at time zone 'America/Caracas', 'DD/MM HH24:MI') $$;
-- Montos como en los correos del cierre: 1.234,56
create or replace function public.pos_dinero(x numeric) returns text
language sql immutable set search_path = public as $$ select translate(to_char(coalesce(x, 0), 'FM999G999G990D00'), ',.', '.,') $$;

-- 1) Cierre que no cuadra: en total, o en un solo método (auditoría del 30/11, K5: faltaban $50 en la gaveta y se anotaban Bs que
--    valían Ref 50 de más en pago móvil; la suma daba Ref 0 y no avisaba)
create or replace function public.alerta_cierre() returns trigger
language plpgsql security definer set search_path = public as $$
declare dif numeric; lim numeric; det text; uno text;
begin
  if new.status <> 'cerrada' or old.status = 'cerrada' or new.counted is null then return null; end if;
  select coalesce(alert_cash_diff, 5) into lim from public.gestion_settings limit 1;
  lim := coalesce(lim, 5);
  -- Las diferencias y la regla («no cuadra») son las mismas de los indicadores (pos_cierre_difs y pos_cierre_fuera, D7)
  if not public.pos_cierre_fuera(new.id, lim) then return null; end if;
  select coalesce(round(sum(d.ref), 2), 0),
         string_agg(public.pos_metodo_nombre(d.metodo) || ': ' || case when d.dif >= 0 then 'sobra ' else 'falta ' end ||
                    case when d.bs then 'Bs ' else '$ ' end || public.pos_dinero(abs(d.dif)), ' · ' order by d.orden) filter (where abs(d.dif) >= 0.01),
         string_agg(public.pos_metodo_nombre(d.metodo), ', ' order by d.orden) filter (where abs(d.ref) > lim)
    into dif, det, uno
  from public.pos_cierre_difs(new.id) d;
  perform public.pos_alerta('cierre-' || new.id,
    case when abs(dif) > lim then 'El cierre de caja no cuadra: ' || case when dif > 0 then 'sobran' else 'faltan' end || ' Ref ' || public.pos_dinero(abs(dif))
         else 'El cierre de caja no cuadra en ' || uno || ' (la suma da Ref ' || public.pos_dinero(dif) || ')' end,
    array['Cerró: ' || coalesce(public.pos_emp_name(new.closed_by), '—') || ' · ' || public.pos_hora(new.closed_at),
          'Diferencia por método: ' || coalesce(det, '—'),
          'Nota del cierre: ' || coalesce(nullif(trim(new.notes), ''), '(sin nota)')]);
  return null;
end $$;
drop trigger if exists alerta_cierre on public.pos_sessions;
create trigger alerta_cierre after update of status on public.pos_sessions for each row execute function public.alerta_cierre();
revoke execute on function public.alerta_cierre() from anon, public, authenticated;

-- 2) Platos anulados después de ir a cocina
create or replace function public.alerta_anulado() returns trigger
language plpgsql security definer set search_path = public as $$
declare monto numeric := round(new.qty * new.unit_price, 2); hoy date := (now() at time zone 'America/Caracas')::date; n int; lista text[];
begin
  if new.status <> 'anulado' or old.status <> 'enviado' then return null; end if;
  if monto >= 20 then
    perform public.pos_alerta('anulado-' || new.id, 'Se anuló un plato que ya estaba en cocina (Ref ' || public.pos_dinero(monto) || ')',
      array[trim_scale(new.qty)::text || ' × ' || new.name || case when new.variant <> '' then ' ' || new.variant else '' end || ' · ' || public.pos_order_label(new.order_id),
            'Motivo: ' || coalesce(nullif(trim(new.void_reason), ''), '—'), 'Lo anuló: ' || coalesce(public.pos_emp_name(new.voided_by), '—') || ' · ' || public.pos_hora(coalesce(new.voided_at, now()))]);
  end if;
  select count(*), array_agg(trim_scale(i.qty)::text || ' × ' || i.name || ' · ' || public.pos_order_label(i.order_id) || ' · ' || coalesce(nullif(trim(i.void_reason), ''), 'sin motivo')
                             || ' (' || coalesce(public.pos_emp_name(i.voided_by), '—') || ')' order by i.voided_at)
    into n, lista
  from public.pos_items i where i.status = 'anulado' and i.sent_at is not null and (coalesce(i.voided_at, now()) at time zone 'America/Caracas')::date = hoy;
  if n >= 3 then   -- al cancelar un pedido entero se anulan varios a la vez (la misma alerta no se repite en 12 horas)
    perform public.pos_alerta('anulados-' || hoy, 'Ya van 3 platos anulados hoy después de ir a cocina', lista);
  end if;
  return null;
end $$;
drop trigger if exists alerta_anulado on public.pos_items;
create trigger alerta_anulado after update of status on public.pos_items for each row execute function public.alerta_anulado();
revoke execute on function public.alerta_anulado() from anon, public, authenticated;

-- 3) Descuentos grandes
create or replace function public.alerta_descuento() returns trigger
language plpgsql security definer set search_path = public as $$
declare sub numeric; d numeric;
begin
  if new.discount <= coalesce(old.discount, 0) then return null; end if;
  -- Lo que de verdad se descuenta: nunca más que el subtotal (auditoría del 3/12, D10)
  select subtotal, discount into sub, d from public.pos_totals(new.id);
  if d < 15 and d <= coalesce(sub, 0) * 0.25 then return null; end if;
  perform public.pos_alerta('descuento-' || new.id || '-' || d,
    'Descuento grande: Ref ' || public.pos_dinero(d) || case when sub > 0 then ' (' || round(d / sub * 100) || ' % de la cuenta)' else '' end,
    array[public.pos_order_label(new.id) || ' · cuenta de Ref ' || public.pos_dinero(sub),
          'Motivo: ' || coalesce(nullif(trim(new.discount_reason), ''), '—'), 'Lo hizo: ' || coalesce(public.pos_emp_name(new.discount_by), '—') || ' · ' || public.pos_hora(now())]);
  return null;
end $$;
drop trigger if exists alerta_descuento on public.pos_orders;
create trigger alerta_descuento after update of discount on public.pos_orders for each row execute function public.alerta_descuento();
revoke execute on function public.alerta_descuento() from anon, public, authenticated;

-- 4) Canjes de la tarjeta de puntos: más de 2 en el turno (dueño, 29/11). Cada canje de más vuelve a avisar, con la lista de
--    todos los del turno (hora, cuenta, premio, lo que valía y quién lo hizo). Sin caja abierta se cuentan los del día.
create or replace function public.alerta_canje() returns trigger
language plpgsql security definer set search_path = public as $$
declare desde timestamptz; n int; lista text[];
begin
  select opened_at into desde from public.pos_sessions where status = 'abierta' limit 1;
  desde := coalesce(desde, date_trunc('day', now() at time zone 'America/Caracas') at time zone 'America/Caracas');
  select count(*), array_agg(public.pos_hora(l.at) || ' · ' || coalesce(public.pos_order_label(l.order_id), '—') || ' · ' ||
                             coalesce((select string_agg(trim_scale((e ->> 'cantidad')::numeric)::text || ' ' || (e ->> 'plato'), ', ')
                                       from jsonb_array_elements(case when jsonb_typeof(l.detail -> 'platos') = 'array' then l.detail -> 'platos' else '[]'::jsonb end) e),
                                      l.detail ->> 'premio', '—') ||
                             ' · valía Ref ' || public.pos_dinero(coalesce((l.detail ->> 'valor')::numeric, 0)) || ' · ' || coalesce(public.pos_emp_name(l.employee_id), '—')
                             order by l.at, l.id)
    into n, lista
  from public.pos_log l where l.action = 'canje_tarjeta' and l.at >= desde;
  if n > 2 then
    perform public.pos_alerta('canjes-' || extract(epoch from desde)::bigint || '-' || n,
      'Ya van ' || n || ' canjes de la tarjeta de puntos en este turno', lista);
  end if;
  return null;
end $$;
drop trigger if exists alerta_canje on public.pos_log;
create trigger alerta_canje after insert on public.pos_log for each row when (new.action = 'canje_tarjeta') execute function public.alerta_canje();
revoke execute on function public.alerta_canje() from anon, public, authenticated;

-- 5) Laptop sin conexión con la caja abierta (se revisa cada 5 minutos)
create or replace function public.pos_alertas_revisar() returns void
language plpgsql security definer set search_path = public as $$
declare visto timestamptz; abiertos int;
begin
  -- Lo hecho sin internet que la laptop no subió (sinred.sql), aunque la caja ya esté cerrada
  if to_regprocedure('public.pos_offline_revisar()') is not null then perform public.pos_offline_revisar(); end if;
  if not exists (select 1 from public.pos_sessions where status = 'abierta') then return; end if;
  select updated_at into visto from public.pos_kv where key = 'bridge_seen';
  if visto is null or visto > now() - interval '15 minutes' then return; end if;
  select count(*) into abiertos from public.pos_orders where status = 'abierta';
  perform public.pos_alerta('laptop-' || extract(epoch from visto)::bigint,
    'La laptop de caja no se conecta desde ' || to_char(visto at time zone 'America/Caracas', 'HH24:MI'),
    array['La caja sigue abierta' || case when abiertos > 0 then ' y hay ' || abiertos || ' pedido' || case when abiertos = 1 then '' else 's' end || ' abierto' || case when abiertos = 1 then '' else 's' end else '' end || '.',
          'Mientras tanto no salen comandas ni tickets por la impresora.',
          'Revisa que la laptop esté encendida, con internet y con el puente abierto.']);
end $$;
revoke execute on function public.pos_alertas_revisar() from anon, public, authenticated;
grant execute on function public.pos_alertas_revisar() to service_role;
do $$
begin
  if to_regclass('cron.job') is not null then
    perform cron.unschedule(jobid) from cron.job where jobname = 'ichiraku-alertas';
    perform cron.schedule('ichiraku-alertas', '*/5 * * * *', 'select public.pos_alertas_revisar()');
  end if;
end $$;

-- 6) La impresión, cada minuto, por WhatsApp a Edgar (17/12: la impresora de cocina estuvo sin imprimir de 12:18 a 1:47 y nadie
--    se enteró; el correo de «laptop sin conexión» tarda 15 minutos y en pleno servicio nadie lo ve). Con la caja abierta avisa:
--    · si la laptop no busca tickets hace más de 3 minutos (dormida, apagada o sin internet: no sale nada),
--    · si una comanda de cocina lleva más de 2 minutos sin salir y la laptop ya la intentó (la impresora no contesta), o
--    · si la laptop se conecta pero no saca los tickets: hay alguno de hace más de 2 minutos que ni intentó y no salió nada en
--      esos 2 minutos (con la laptop bien, los toma en 2 segundos).
--    Un aviso por problema y, cuando se arregla, otro que lo dice. Después de un aviso de la laptop, el «volvió» espera a que su
--    latido avance (se anota cada 20 s), siga al día y haya tomado los tickets que esperaban; mientras tanto no culpa a ninguna
--    impresora (26/12: la laptop volvió unos segundos, salió «volvió» y luego «la impresora de cocina no imprime», y era la
--    laptop). WhatsApp solo deja escribirle dentro de las 24 h desde su último mensaje: si no se puede, va por correo
--    (pos_alerta). Devuelve lo que hizo (para las pruebas y para revisar a mano).
create or replace function public.pos_impresion_vigilar() returns jsonb
language plpgsql security definer set search_path = public as $$
declare st jsonb; visto timestamptz; n int := 0; n_err int := 0; n_caja int := 0; quietos int := 0; prim record;
        clave text; texto text; envio text;
begin
  select value into st from public.pos_kv where key = 'aviso_impresion';
  if not exists (select 1 from public.pos_sessions where status = 'abierta') then
    delete from public.pos_kv where key = 'aviso_impresion';
    return jsonb_build_object('accion', 'nada', 'motivo', 'caja cerrada');
  end if;
  select updated_at into visto from public.pos_kv where key = 'bridge_seen';
  -- Lo que espera hace más de 2 minutos (y menos de 2 horas): comandas de cocina (las que la laptop ya intentó, aparte),
  -- tickets de las otras impresoras que la laptop intentó y no salieron, y trabajos que la laptop ni intentó.
  select count(*) filter (where j.printer = 'cocina'), count(*) filter (where j.printer = 'cocina' and j.attempts > 0),
         count(*) filter (where j.printer <> 'cocina' and j.attempts > 0), count(*) filter (where j.attempts = 0)
    into n, n_err, n_caja, quietos
  from public.pos_print_jobs j
  where j.status <> 'impreso' and j.created_at < now() - interval '2 minutes' and j.created_at > now() - interval '2 hours';
  if visto is null or visto < now() - interval '3 minutes' then
    clave := 'laptop';
    -- No se sabe si falla la laptop, el internet del local o el servidor (anoche del 29/12 fue el servidor): se dice cómo distinguirlo
    texto := '⚠️ La laptop de caja no llega al servidor desde las ' || coalesce(to_char(visto at time zone 'America/Caracas', 'HH24:MI'), '(nunca)') ||
             ': no está sacando las comandas ni los tickets que llegan por internet.' || E'\n\n' ||
             '• Si las tablets tampoco cargan, se cayó el internet del local o el servidor, no la laptop: sigan como dice el aviso de las tablets o con el Plan B en papel.' || E'\n' ||
             '• Si las tablets sí funcionan, revisa la laptop: que esté encendida, sin dormir (no cierres la tapa), con internet y conectada a la red de la cocina (ICHIRAKU).';
    if st ? 'vuelta' then   -- se asomó unos segundos y se volvió a ir: se espera otra vez a que vuelva de verdad
      update public.pos_kv set value = value - 'vuelta' - 'vuelta_visto' where key = 'aviso_impresion';
    end if;
  elsif st ->> 'clave' = 'laptop' then
    -- Ya se avisó de la laptop y ahora aparece: se anota cuándo y, en las vueltas siguientes, se espera a que siga de verdad.
    if not (st ? 'vuelta') then
      update public.pos_kv set value = value || jsonb_build_object('vuelta', now(), 'vuelta_visto', visto) where key = 'aviso_impresion';
      return jsonb_build_object('accion', 'esperando', 'clave', 'laptop');
    end if;
    if visto <= (st ->> 'vuelta_visto')::timestamptz or visto < now() - interval '1 minute'
       or (st ->> 'vuelta')::timestamptz > now() - interval '50 seconds' or quietos > 0 then
      return jsonb_build_object('accion', 'esperando', 'clave', 'laptop');
    end if;
    -- Volvió de verdad: abajo sale el «volvió» (clave vacía). Si una impresora sigue fallando, se avisa en la vuelta siguiente.
  elsif n_err > 0 then
    select j.created_at, regexp_replace(split_part(j.body, E'\n', 1), '^[~^]+', '') as mesa into prim
    from public.pos_print_jobs j
    where j.printer = 'cocina' and j.status <> 'impreso' and j.created_at < now() - interval '2 minutes' and j.created_at > now() - interval '2 hours'
    order by j.id limit 1;
    clave := 'cocina';
    texto := '⚠️ La impresora de cocina no imprime: ' || n || case when n = 1 then ' comanda espera' else ' comandas esperan' end ||
             ' desde las ' || to_char(prim.created_at at time zone 'America/Caracas', 'HH24:MI') || ' (' || left(coalesce(nullif(prim.mesa, ''), 'sin nombre'), 40) || ').' || E'\n\n' ||
             case when n_caja > 0 then
               'Tampoco ' || case when n_caja = 1 then 'sale 1 ticket' else 'salen ' || n_caja || ' tickets' end || ' de caja: revisa que las impresoras tengan luz y papel. ' ||
               'Mientras tanto lleven los pedidos a cocina anotados a mano.'
             else
               'Lleven a cocina la copia que sale en caja. Revisa que la impresora esté encendida y con papel, y que la laptop siga conectada a la red ICHIRAKU.'
             end;
  elsif quietos > 0 and not exists (select 1 from public.pos_print_jobs j where j.printed_at > now() - interval '2 minutes') then
    select j.created_at, regexp_replace(split_part(j.body, E'\n', 1), '^[~^]+', '') as mesa into prim
    from public.pos_print_jobs j
    where j.status <> 'impreso' and j.attempts = 0 and j.created_at < now() - interval '2 minutes' and j.created_at > now() - interval '2 hours'
    order by j.id limit 1;
    clave := 'laptop';
    texto := '⚠️ La laptop de caja se conecta, pero no está sacando los tickets: ' || quietos || case when quietos = 1 then ' espera' else ' esperan' end ||
             ' desde las ' || to_char(prim.created_at at time zone 'America/Caracas', 'HH24:MI') || ' (' || left(coalesce(nullif(prim.mesa, ''), 'sin nombre'), 40) || ').' ||
             ' Mientras tanto no salen comandas ni tickets.' || E'\n\n' ||
             'Revisa que su internet no se esté cortando y que siga conectada a la red de la cocina (ICHIRAKU). Si sigue igual, reiníciala.';
  end if;
  if clave is null then
    if st is null then return jsonb_build_object('accion', 'nada'); end if;
    clave := st ->> 'clave';
    texto := '✅ ' || case clave when 'laptop' then 'La laptop de caja volvió a conectarse' else 'La impresora de cocina volvió a imprimir' end ||
             ' (' || to_char(now() at time zone 'America/Caracas', 'HH24:MI') || ').';
    delete from public.pos_kv where key = 'aviso_impresion';
  elsif st is not null and st ->> 'clave' = clave then
    return jsonb_build_object('accion', 'ya avisado', 'clave', clave);
  else
    insert into public.pos_kv (key, value) values ('aviso_impresion', jsonb_build_object('clave', clave, 'at', now()))
    on conflict (key) do update set value = excluded.value, updated_at = now();
  end if;
  begin
    perform public.wa_dueno_enviar(texto);
    envio := 'whatsapp';
  exception when others then
    begin
      envio := case when public.pos_alerta('impresion-' || clave || '-' || to_char(now(), 'YYYYMMDDHH24MI'), split_part(texto, E'\n', 1), array[texto]) then 'correo' else 'sin destino' end;
    exception when others then envio := 'no se pudo: ' || left(sqlerrm, 200);
    end;
  end;
  return jsonb_build_object('accion', case when texto like '✅%' then 'recuperado' else 'aviso' end,
                            'clave', clave, 'envio', envio, 'texto', texto);
end $$;
revoke execute on function public.pos_impresion_vigilar() from anon, public, authenticated;
grant execute on function public.pos_impresion_vigilar() to service_role;
do $$
begin
  if to_regclass('cron.job') is not null then
    perform cron.unschedule(jobid) from cron.job where jobname = 'ichiraku-impresion';
    perform cron.schedule('ichiraku-impresion', '* * * * *', 'select public.pos_impresion_vigilar()');
  end if;
end $$;

-- 7) Cuenta repetida (Edgar, 22/12: «Hacer la alerta»). El 21/12 la cuenta de Tokio 3 se volvió a montar en Feria 1 y se cobró
--    dos veces (el cierre quedó con Ref 27,50 de más en lo esperado). «Igual» = los mismos platos y cantidades (sin los anulados),
--    cobrada hace menos de 45 minutos. Solo cuentas desde Ref 10 con 2 platos distintos o más, o desde Ref 20: en el último mes
--    hubo 34 pares de cuentas iguales en 30 minutos y casi todas eran de un plato barato (2 Rengoku) de clientes distintos; con
--    esta regla solo salía la repetida del 21/12. La caja pregunta antes de cobrar (pos_cuenta_parecida, pos-cobro.js); si igual
--    se cobra, avisa al correo de alertas.
create or replace function public.pos_firma_cuenta(p_order bigint)
returns table (firma text, platos int, subtotal numeric)
language sql stable security definer set search_path = public as $$
  select string_agg(x.k || '=' || trim_scale(x.q)::text, ';' order by x.k), count(*)::int, coalesce(sum(x.a), 0)
  from (select coalesce(i.dish_id::text, i.name) || '|' || coalesce(i.variant, '') k, sum(i.qty) q, sum(i.qty * i.unit_price) a
        from public.pos_items i where i.order_id = p_order and i.status <> 'anulado' group by 1) x
$$;
revoke execute on function public.pos_firma_cuenta(bigint) from anon, public, authenticated;

-- La cuenta cobrada más reciente igual a p_order en los 45 minutos antes de p_hasta (o null)
create or replace function public.pos_cuenta_igual(p_order bigint, p_hasta timestamptz default now())
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare f record; r jsonb;
begin
  select * into f from public.pos_firma_cuenta(p_order);
  if f.firma is null or f.subtotal < 10 or (f.platos < 2 and f.subtotal < 20) then return null; end if;
  select jsonb_build_object('id', o.id, 'label', public.pos_order_label(o.id),
                            'minutos', greatest(0, floor(extract(epoch from p_hasta - o.closed_at) / 60))::int,
                            'total', (select t.total from public.pos_totals(o.id) t), 'cobro', public.pos_emp_name(o.closed_by))
    into r
  from public.pos_orders o
  where o.closed_at >= p_hasta - interval '45 minutes' and o.closed_at <= p_hasta and o.id <> p_order
    and o.status = 'cobrada' and not o.premio
    and (select g.firma from public.pos_firma_cuenta(o.id) g) = f.firma
  order by o.closed_at desc limit 1;
  return r;
end $$;
revoke execute on function public.pos_cuenta_igual(bigint, timestamptz) from anon, public, authenticated;

-- Para la caja, antes de cobrar toda la cuenta
create or replace function public.pos_cuenta_parecida(p_emp bigint, p_pin text, p_order bigint)
returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.pos_auth_charge(p_emp, p_pin);
  return public.pos_cuenta_igual(p_order);
end $$;
revoke execute on function public.pos_cuenta_parecida(bigint, text, bigint) from anon, public;
grant execute on function public.pos_cuenta_parecida(bigint, text, bigint) to authenticated, service_role;

-- Si igual se cobró, aviso al correo (nunca frena el cobro)
create or replace function public.alerta_repetida() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  begin
    r := public.pos_cuenta_igual(new.id, coalesce(new.closed_at, now()));
    if r is not null then
      perform public.pos_alerta('repetida-' || new.id,
        'Se cobró una cuenta igual a otra de hace ' || (r ->> 'minutos') || ' min',
        array[public.pos_order_label(new.id) || ' · Ref ' || public.pos_dinero((select t.total from public.pos_totals(new.id) t)) ||
                ' · cobró ' || coalesce(public.pos_emp_name(new.closed_by), '—') || ' · ' || public.pos_hora(coalesce(new.closed_at, now())),
              'Igual a ' || coalesce(r ->> 'label', '—') || ' · Ref ' || public.pos_dinero((r ->> 'total')::numeric) || ' · cobró ' || coalesce(r ->> 'cobro', '—'),
              'Los mismos platos. Si era la misma cuenta, hay que anular una de las dos.']);
    end if;
  exception when others then raise warning 'alerta de cuenta repetida: %', sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists alerta_repetida on public.pos_orders;
create trigger alerta_repetida after update of status on public.pos_orders for each row
  when (new.status = 'cobrada' and old.status is distinct from 'cobrada') execute function public.alerta_repetida();
revoke execute on function public.alerta_repetida() from anon, public, authenticated;
