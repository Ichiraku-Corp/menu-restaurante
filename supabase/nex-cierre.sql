-- ============================================================================
-- Nex · Cierre del día por WhatsApp (Edgar, 02/01: «Cierre del día», la primera de la encuesta nex-primero)
-- Al cerrar la caja, Nex le manda a Edgar por WhatsApp un resumen corto del turno: lo cobrado en Ref y en Bs, los pedidos
-- y el ticket promedio, la comparación con el mismo día de la semana pasada, las áreas, cómo pagaron, lo más vendido y lo
-- que no se vendió, y lo que hay que revisar (anulaciones, descuentos, cuentas repetidas, pagos sin confirmar y diferencias
-- en la caja). El detalle completo sigue llegando al correo del cierre.
--  · Lo arma la base con los mismos números del correo (pos_session_report): sin IA, no cuesta nada.
--  · Se arma fuera del cierre (pg_cron, cada 5 minutos): nunca frena ni hace más lento cerrar la caja.
--  · WhatsApp solo deja escribirle a Edgar dentro de las 24 h desde su último mensaje: si ya pasaron, el resumen espera y
--    sale en cuanto él escriba (hasta 3 días; después queda solo en el correo). Sin plantillas (encuesta del 14/12).
--  · Solo cuenta las cajas cerradas desde que se instaló (pos_kv «nex_cierre» → desde); {"activo": false} lo apaga.
-- Se ejecuta después de pos.sql, whatsapp.sql y alertas.sql. Se puede volver a ejecutar.
-- ============================================================================

create table if not exists public.nex_cierres (
  session_id  bigint primary key references public.pos_sessions(id) on delete cascade,
  texto       text not null default '',
  estado      text not null default 'espera' check (estado in ('espera', 'enviado', 'vencido', 'error')),
  outbox_id   bigint,
  error       text not null default '',
  created_at  timestamptz not null default now(),
  sent_at     timestamptz
);
-- Sin políticas: solo lo leen y escriben las funciones de aquí (y la sesión de Claude para revisar)
alter table public.nex_cierres enable row level security;
revoke all on public.nex_cierres from anon, authenticated;

-- Encendido desde que se instala: las cajas cerradas antes no mandan nada
insert into public.pos_kv (key, value) values ('nex_cierre', jsonb_build_object('activo', true, 'desde', now()))
on conflict (key) do nothing;

-- «jueves 31/12»
create or replace function public.nex_dia(d date) returns text
language sql immutable set search_path = public as $$
  select (array['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'])[extract(dow from d)::int + 1] || ' ' || to_char(d, 'DD/MM')
$$;

create or replace function public.nex_metodo(k text) returns text
language sql immutable set search_path = public as $$
  select case k when 'yummy' then 'Yummy (por cobrar)' when 'cuenta' then 'A cuenta del personal' else public.pos_metodo_nombre(k) end
$$;

-- Los datos del resumen de una caja, en un solo JSON (una sola consulta: también sirve para ver una muestra sin instalar nada).
-- Mismos números que el correo del cierre (pos_session_report) más la semana pasada, lo más y lo menos vendido de la carta,
-- las cuentas repetidas que avisó la alerta y las diferencias de la caja.
create or replace function public.nex_cierre_datos(p_session bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  with s as (select * from public.pos_sessions where id = p_session),
  r as (select public.pos_session_report(p_session) as r),
  dd as (select public.pos_dia_turno(s.opened_at) as d1 from s),
  -- Lo vendido de la carta: platos y bebidas, sin extras, envases ni tienda (ni lo anulado ni los premios)
  vend as (select i.name, i.dish_id, sum(i.qty) cant, sum(i.qty * i.unit_price) monto
           from public.pos_items i join public.pos_orders o on o.id = i.order_id
           left join public.dishes d on d.id = i.dish_id left join public.categories c on c.id = d.category_id
           where o.session_id = p_session and o.status = 'cobrada' and not o.premio and i.status <> 'anulado'
             and coalesce(c.name, '') not in ('Extras', 'Para llevar', 'Tienda')
           group by i.name, i.dish_id),
  platos as (select name, sum(cant) cant, sum(monto) monto from vend group by name),
  antes as (select ps.id from public.pos_sessions ps, dd where public.pos_dia_turno(ps.opened_at) = dd.d1 - 7)
  select jsonb_build_object(
    'caja', s.id, 'dia', dd.d1,
    'cerrada_dia', (s.closed_at at time zone 'America/Caracas')::date,
    'cerrada_hora', to_char(s.closed_at at time zone 'America/Caracas', 'HH24:MI'),
    'por', r.r -> 'session' ->> 'closed_by', 'nota', nullif(btrim(coalesce(r.r -> 'session' ->> 'notes', '')), ''),
    'tasa', coalesce((select x.eur from public.pos_rates x where x.rate_date <= dd.d1 order by x.rate_date desc limit 1), public.pos_rate(), 0),
    'totals', r.r -> 'totals', 'by_kind', r.r -> 'by_kind', 'methods', r.r -> 'methods', 'tips', r.r -> 'tips',
    'top', (select coalesce(jsonb_agg(jsonb_build_object('name', q.name, 'cant', q.cant, 'monto', q.monto) order by q.monto desc, q.cant desc, q.name), '[]'::jsonb)
            from (select * from platos order by monto desc, cant desc, name limit 3) q),
    'menos', (select coalesce(jsonb_agg(jsonb_build_object('name', q.name, 'cant', q.cant) order by q.cant, q.monto, q.name), '[]'::jsonb)
              from (select * from platos order by cant, monto, name limit 3) q),
    'no_vendido', (select coalesce(jsonb_agg(q.name order by q.price desc, q.name), '[]'::jsonb)
                   from (select d.name, max(d.price) price from public.dishes d join public.categories c on c.id = d.category_id
                         where d.available and c.name not in ('Extras', 'Para llevar', 'Tienda')
                           and not exists (select 1 from vend v where v.dish_id = d.id or v.name = d.name)
                         group by d.name) q),
    'mejor', r.r -> 'tops' -> 'day' -> 0,
    'antes', jsonb_build_object('dia', dd.d1 - 7, 'hubo', exists (select 1 from antes),
               'total', (select coalesce(sum(tt.total), 0) from public.pos_orders o cross join lateral public.pos_totals(o.id) tt
                         where o.session_id in (select id from antes) and o.status = 'cobrada' and not o.premio)),
    'voids', r.r -> 'voids', 'cancelled', r.r -> 'cancelled', 'discounts', r.r -> 'discounts',
    -- Cuentas repetidas: las que avisó la alerta (alertas.sql, «repetida-<pedido>») de los pedidos de esta caja
    'repetidas', (select coalesce(jsonb_agg(jsonb_build_object('cuenta', public.pos_order_label(q.pid),
                    'igual', coalesce(nullif(regexp_replace(split_part(q.l2, ' · ', 1), '^Igual a ', ''), ''), 'otra')) order by q.pid), '[]'::jsonb)
                  from (select substring(rp.data ->> 'clave' from '^repetida-(\d+)$')::bigint pid, max(rp.data -> 'lineas' ->> 1) l2
                        from public.pos_reports rp
                        where rp.data ->> 'kind' = 'alerta' and rp.data ->> 'clave' ~ '^repetida-\d+$'
                          and substring(rp.data ->> 'clave' from '^repetida-(\d+)$')::bigint in (select o.id from public.pos_orders o where o.session_id = p_session)
                        group by 1) q),
    -- Diferencias de la caja (contado − esperado) desde Ref 1 por método, y si no cuadra según la regla de las alertas
    'difs', (select coalesce(jsonb_agg(jsonb_build_object('metodo', d.metodo, 'bs', d.bs, 'dif', d.dif, 'ref', round(d.ref, 2)) order by d.orden), '[]'::jsonb)
             from public.pos_cierre_difs(p_session) d where abs(d.ref) >= 1),
    'no_cuadra', public.pos_cierre_fuera(p_session, coalesce((select g.alert_cash_diff from public.gestion_settings g limit 1), 5)),
    'unverified', r.r -> 'unverified',
    'manual', (select coalesce(jsonb_agg(v), '[]'::jsonb) from jsonb_array_elements(coalesce(r.r -> 'manual', '[]'::jsonb)) v
               where (v ->> 'at')::timestamptz >= s.opened_at),
    'off_caja', jsonb_array_length(coalesce(r.r -> 'off_caja', '[]'::jsonb)),
    'sinred_faltan', jsonb_array_length(coalesce(r.r -> 'sinred' -> 'faltan', '[]'::jsonb)),
    'correo', exists (select 1 from public.gestion_settings g where trim(coalesce(g.report_emails, '')) <> ''))
  from s, r, dd
$$;

-- El mensaje de WhatsApp (*negrita*) a partir de esos datos
create or replace function public.nex_cierre_formato(p jsonb) returns text
language plpgsql stable set search_path = public as $$
declare
  v_d1 date := (p ->> 'dia')::date; v_tasa numeric := coalesce((p ->> 'tasa')::numeric, 0);
  v_tot numeric := coalesce((p -> 'totals' ->> 'total')::numeric, 0); v_n int := coalesce((p -> 'totals' ->> 'orders')::int, 0);
  v_serv numeric := coalesce((p -> 'totals' ->> 'service')::numeric, 0); v_deliv numeric := coalesce((p -> 'totals' ->> 'delivery')::numeric, 0);
  v_antes numeric := coalesce((p -> 'antes' ->> 'total')::numeric, 0); v_dia_antes text := public.nex_dia(v_d1 - 7);
  v_pct int; v_t text; v_lin text; v_quien text; v_cant numeric; v_monto numeric; v_rev text[] := '{}'; v_no_n int;
begin
  v_t := '🌙 *Nex · Cierre del ' || public.nex_dia(v_d1) || '*' || E'\n' ||
         case when p ->> 'cerrada_hora' is null then 'Caja todavía abierta'
              else 'Caja cerrada ' || case when (p ->> 'cerrada_dia')::date <> v_d1 then 'el ' || to_char((p ->> 'cerrada_dia')::date, 'DD/MM') || ' ' else '' end ||
                   'a las ' || (p ->> 'cerrada_hora') || coalesce(' por ' || nullif(p ->> 'por', ''), '') end || '.';
  if v_n = 0 and v_tot = 0 then return v_t || E'\n\nNo hubo ventas en este turno.'; end if;

  -- Lo cobrado, los pedidos y el ticket promedio
  v_t := v_t || E'\n\n💰 *Cobrado:* Ref ' || public.pos_dinero(v_tot) ||
         case when v_tasa > 0 then ' · Bs ' || public.pos_dinero(round(v_tot * v_tasa, 2)) else '' end;
  if v_serv > 0 or v_deliv > 0 then
    v_t := v_t || E'\n(ventas Ref ' || public.pos_dinero((p -> 'totals' ->> 'sales')::numeric) ||
           case when v_serv > 0 then ' + servicio Ref ' || public.pos_dinero(v_serv) else '' end ||
           case when v_deliv > 0 then ' + delivery Ref ' || public.pos_dinero(v_deliv) else '' end || ')';
  end if;
  v_t := v_t || E'\n🧾 *Pedidos:* ' || v_n || case when v_n > 0 then ' · ticket promedio Ref ' || public.pos_dinero(round(v_tot / v_n, 2)) else '' end;

  -- El mismo día de la semana pasada
  if not coalesce((p -> 'antes' ->> 'hubo')::boolean, false) then
    v_t := v_t || E'\n📊 El ' || split_part(v_dia_antes, ' ', 1) || ' pasado (' || split_part(v_dia_antes, ' ', 2) || ') no se abrió la caja.';
  elsif v_antes <= 0 then
    v_t := v_t || E'\n📊 El ' || split_part(v_dia_antes, ' ', 1) || ' pasado (' || split_part(v_dia_antes, ' ', 2) || ') no hubo ventas.';
  else
    v_pct := round((v_tot - v_antes) / v_antes * 100);
    v_t := v_t || E'\n📊 *Contra el ' || split_part(v_dia_antes, ' ', 1) || ' pasado* (' || split_part(v_dia_antes, ' ', 2) || ', Ref ' ||
           public.pos_dinero(v_antes) || '): ' ||
           case when v_pct > 0 then '+' || v_pct || ' % 📈' when v_pct < 0 then v_pct || ' % 📉' else 'igual' end;
  end if;

  -- Por área (Tokio, Edo, Feria, Delivery, Yummy, Para llevar)
  select string_agg('• ' || (k ->> 'kind') || ': ' || (k ->> 'orders') || case when (k ->> 'orders')::int = 1 then ' pedido' else ' pedidos' end ||
                    ' · Ref ' || public.pos_dinero((k ->> 'total')::numeric), E'\n' order by (k ->> 'total')::numeric desc)
    into v_lin from jsonb_array_elements(coalesce(p -> 'by_kind', '[]'::jsonb)) k;
  if v_lin is not null then v_t := v_t || E'\n\n*Por área*\n' || v_lin; end if;

  -- Cómo pagaron (los de bolívares también en Bs, para cuadrar con el banco)
  select string_agg('• ' || public.nex_metodo(m ->> 'method') || ': ' ||
                    case when m ->> 'currency' = 'BS' then 'Bs ' || public.pos_dinero((m ->> 'amount')::numeric) || ' (Ref ' || public.pos_dinero((m ->> 'amount_ref')::numeric) || ')'
                         else 'Ref ' || public.pos_dinero((m ->> 'amount_ref')::numeric) end, E'\n' order by (m ->> 'amount_ref')::numeric desc)
    into v_lin from jsonb_array_elements(coalesce(p -> 'methods', '[]'::jsonb)) m
    where coalesce((m ->> 'amount_ref')::numeric, 0) <> 0;
  if v_lin is not null then v_t := v_t || E'\n\n*Cómo pagaron*\n' || v_lin; end if;
  if coalesce((p ->> 'tips')::numeric, 0) > 0 then v_t := v_t || E'\n💝 Propinas: Ref ' || public.pos_dinero((p ->> 'tips')::numeric); end if;

  -- Lo más vendido (en Ref) y lo que no se vendió de la carta
  select string_agg('• ' || (x ->> 'name') || ': ' || trim_scale((x ->> 'cant')::numeric)::text || ' · Ref ' || public.pos_dinero((x ->> 'monto')::numeric), E'\n' order by n)
    into v_lin from jsonb_array_elements(coalesce(p -> 'top', '[]'::jsonb)) with ordinality t(x, n);
  if v_lin is not null then v_t := v_t || E'\n\n🍜 *Lo más vendido*\n' || v_lin; end if;
  v_no_n := jsonb_array_length(coalesce(p -> 'no_vendido', '[]'::jsonb));
  if v_no_n > 0 then
    select string_agg(x, ', ' order by n) into v_lin from jsonb_array_elements_text(p -> 'no_vendido') with ordinality t(x, n) where n <= 4;
    v_t := v_t || E'\n🐢 *No se vendió:* ' || v_lin || case when v_no_n > 4 then ' y ' || (v_no_n - 4) || ' más' else '' end;
  else
    select string_agg((x ->> 'name') || ' (' || trim_scale((x ->> 'cant')::numeric)::text || ')', ', ' order by n) into v_lin
    from jsonb_array_elements(coalesce(p -> 'menos', '[]'::jsonb)) with ordinality t(x, n);
    if v_lin is not null then v_t := v_t || E'\n🐢 *Lo que menos salió:* ' || v_lin; end if;
  end if;
  if (p -> 'mejor' ->> 'name') is not null then
    v_t := v_t || E'\n⭐ *Mejor vendedora:* ' || (p -> 'mejor' ->> 'name') || ' · Ref ' || public.pos_dinero((p -> 'mejor' ->> 'sales')::numeric);
  end if;

  -- Para revisar
  select coalesce(sum((v ->> 'qty')::numeric), 0), coalesce(sum((v ->> 'amount')::numeric), 0) into v_cant, v_monto
  from jsonb_array_elements(coalesce(p -> 'voids', '[]'::jsonb)) v;
  if v_cant > 0 then
    select string_agg(q.quien || ' ' || trim_scale(q.c)::text, ', ' order by q.c desc, q.quien) into v_quien
    from (select coalesce(nullif(v ->> 'by', ''), 'sin nombre') quien, sum((v ->> 'qty')::numeric) c from jsonb_array_elements(p -> 'voids') v group by 1) q;
    v_rev := v_rev || ('• ' || trim_scale(v_cant)::text || case when v_cant = 1 then ' plato anulado' else ' platos anulados' end ||
                       ' (Ref ' || public.pos_dinero(v_monto) || '): ' || v_quien);
  end if;
  if jsonb_array_length(coalesce(p -> 'cancelled', '[]'::jsonb)) > 0 then
    select string_agg(q.quien || ' ' || q.c, ', ' order by q.c desc, q.quien) into v_quien
    from (select coalesce(nullif(v ->> 'by', ''), 'sin nombre') quien, count(*) c from jsonb_array_elements(p -> 'cancelled') v group by 1) q;
    v_rev := v_rev || ('• ' || jsonb_array_length(p -> 'cancelled') ||
                       case when jsonb_array_length(p -> 'cancelled') = 1 then ' cuenta anulada: ' else ' cuentas anuladas: ' end || v_quien);
  end if;
  if jsonb_array_length(coalesce(p -> 'discounts', '[]'::jsonb)) > 0 then
    select coalesce(sum((v ->> 'amount')::numeric), 0) into v_monto from jsonb_array_elements(p -> 'discounts') v;
    select string_agg(q.quien || ' ' || q.c, ', ' order by q.c desc, q.quien) into v_quien
    from (select coalesce(nullif(v ->> 'by', ''), 'sin nombre') quien, count(*) c from jsonb_array_elements(p -> 'discounts') v group by 1) q;
    v_rev := v_rev || ('• ' || jsonb_array_length(p -> 'discounts') || case when jsonb_array_length(p -> 'discounts') = 1 then ' descuento' else ' descuentos' end ||
                       ' (Ref ' || public.pos_dinero(v_monto) || '): ' || v_quien);
  end if;
  select string_agg((x ->> 'cuenta') || ' igual a ' || (x ->> 'igual'), '; ' order by n) into v_lin
  from jsonb_array_elements(coalesce(p -> 'repetidas', '[]'::jsonb)) with ordinality t(x, n);
  if v_lin is not null then v_rev := v_rev || ('• Cuenta repetida: ' || v_lin || ' (¿se cobró dos veces?)'); end if;
  select string_agg(public.pos_metodo_nombre(x ->> 'metodo') || ': ' || case when (x ->> 'dif')::numeric < 0 then 'faltan ' else 'sobran ' end ||
                    case when (x ->> 'bs')::boolean then 'Bs ' || public.pos_dinero(abs((x ->> 'dif')::numeric)) || ' (Ref ' || public.pos_dinero(abs((x ->> 'ref')::numeric)) || ')'
                         else public.pos_dinero(abs((x ->> 'dif')::numeric)) end, '; ' order by n)
    into v_lin from jsonb_array_elements(coalesce(p -> 'difs', '[]'::jsonb)) with ordinality t(x, n);
  if v_lin is not null then
    v_rev := v_rev || (case when coalesce((p ->> 'no_cuadra')::boolean, false) then '• La caja no cuadra: ' else '• Caja: ' end || v_lin);
  end if;
  select string_agg(q.c || ' de ' || public.nex_metodo(q.metodo) || ' (Ref ' || public.pos_dinero(q.monto) || ')', ', ' order by q.metodo) into v_lin
  from (select v ->> 'method' metodo, count(*) c, sum((v ->> 'amount')::numeric) monto
        from jsonb_array_elements(coalesce(p -> 'unverified', '[]'::jsonb)) v group by 1) q;
  if v_lin is not null then v_rev := v_rev || ('• Pagos sin confirmar: ' || v_lin); end if;
  select string_agg(q.c || ' de ' || public.nex_metodo(q.metodo), ', ' order by q.metodo) into v_lin
  from (select v ->> 'method' metodo, count(*) c from jsonb_array_elements(coalesce(p -> 'manual', '[]'::jsonb)) v group by 1) q;
  if v_lin is not null then v_rev := v_rev || ('• Confirmados a mano, sin el aviso de la plataforma: ' || v_lin); end if;
  if coalesce((p -> 'totals' ->> 'sin_datos')::int, 0) > 0 then
    v_rev := v_rev || ('• ' || (p -> 'totals' ->> 'sin_datos') || case when (p -> 'totals' ->> 'sin_datos')::int = 1 then ' cobro' else ' cobros' end || ' sin datos del cliente');
  end if;
  if coalesce((p ->> 'off_caja')::int, 0) > 0 then
    v_rev := v_rev || ('• ' || (p ->> 'off_caja') || case when (p ->> 'off_caja')::int = 1 then ' cobro hecho fuera de la caja' else ' cobros hechos fuera de la caja' end);
  end if;
  if coalesce((p ->> 'sinred_faltan')::int, 0) > 0 then
    v_rev := v_rev || ('• ' || (p ->> 'sinred_faltan') || ' cosas hechas sin internet que no llegaron a la laptop');
  end if;

  if array_length(v_rev, 1) > 0 then
    v_t := v_t || E'\n\n⚠️ *Para revisar*\n' || array_to_string(v_rev, E'\n');
  else
    v_t := v_t || E'\n\n✅ *Nada raro:* sin anulaciones, descuentos ni diferencias en la caja.';
  end if;
  -- Lo que escribió quien cerró (suele explicar una diferencia: 30/12, «no coloqué el fondo de caja»)
  if p ->> 'nota' is not null then
    v_t := v_t || E'\n📝 *Nota del cierre:* «' || case when length(p ->> 'nota') > 200 then left(p ->> 'nota', 199) || '…' else p ->> 'nota' end || '»';
  end if;
  if coalesce((p ->> 'correo')::boolean, false) then v_t := v_t || E'\n\nEl detalle completo está en tu correo.'; end if;
  return left(v_t, 4000);
end $$;

create or replace function public.nex_cierre_texto(p_session bigint) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.pos_sessions where id = p_session) then raise exception 'No existe la caja %', p_session; end if;
  return public.nex_cierre_formato(public.nex_cierre_datos(p_session));
end $$;

-- Cada 5 minutos: arma el resumen de las cajas recién cerradas y manda lo que espera si WhatsApp deja.
-- Devuelve lo que hizo (para las pruebas y para revisar a mano).
create or replace function public.nex_cierres_revisar() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_cfg jsonb; v_desde timestamptz; v_ses record; v_c record; v_conv bigint; v_ultimo timestamptz; v_oid bigint;
        v_armados int := 0; v_enviados int := 0; v_vencidos int := 0; v_abierta boolean;
begin
  select value into v_cfg from public.pos_kv where key = 'nex_cierre';
  if v_cfg is null or not coalesce((v_cfg ->> 'activo')::boolean, false) then return jsonb_build_object('accion', 'apagado'); end if;
  v_desde := greatest(coalesce((v_cfg ->> 'desde')::timestamptz, now()), now() - interval '3 days');
  -- 1) El resumen de las cajas cerradas que todavía no tienen (de a 3 por vuelta)
  for v_ses in select ps.id from public.pos_sessions ps
               where ps.status = 'cerrada' and ps.closed_at >= v_desde
                 and not exists (select 1 from public.nex_cierres nc where nc.session_id = ps.id)
               order by ps.id limit 3 loop
    begin
      insert into public.nex_cierres (session_id, texto) values (v_ses.id, public.nex_cierre_texto(v_ses.id)) on conflict (session_id) do nothing;
    exception when others then
      insert into public.nex_cierres (session_id, estado, error) values (v_ses.id, 'error', left(sqlerrm, 500)) on conflict (session_id) do nothing;
    end;
    v_armados := v_armados + 1;
  end loop;
  -- 2) Lo que espera hace más de 3 días ya no sale (queda en el correo)
  update public.nex_cierres set estado = 'vencido' where estado = 'espera' and created_at < now() - interval '3 days';
  get diagnostics v_vencidos = row_count;
  -- 3) Sale lo que espera si Edgar escribió en las últimas 24 h (si no, WhatsApp no deja sin plantilla)
  select c.id, c.last_in_at into v_conv, v_ultimo
  from public.wa_settings st join public.wa_conversations c on c.id = st.owner_conv where st.id = 1;
  v_abierta := v_conv is not null and coalesce(v_ultimo > now() - interval '24 hours', false);
  if v_abierta then
    for v_c in select nc.session_id, nc.texto from public.nex_cierres nc where nc.estado = 'espera' order by nc.session_id limit 3 loop
      v_oid := public.wa_queue(v_conv, v_c.texto, 'Nex');
      update public.nex_cierres set estado = 'enviado', outbox_id = v_oid, sent_at = now(), error = '' where session_id = v_c.session_id;
      v_enviados := v_enviados + 1;
    end loop;
    if v_enviados > 0 then perform public.wa_avisar(); end if;
  end if;
  return jsonb_build_object('accion', 'ok', 'armados', v_armados, 'enviados', v_enviados, 'vencidos', v_vencidos, 'ventana', v_abierta);
end $$;

revoke execute on function public.nex_dia(date), public.nex_metodo(text), public.nex_cierre_datos(bigint), public.nex_cierre_formato(jsonb),
  public.nex_cierre_texto(bigint), public.nex_cierres_revisar() from anon, public, authenticated;
grant execute on function public.nex_cierre_datos(bigint), public.nex_cierre_texto(bigint), public.nex_cierres_revisar() to service_role;

do $$
begin
  if to_regclass('cron.job') is not null then
    perform cron.unschedule(jobid) from cron.job where jobname = 'ichiraku-nex-cierre';
    perform cron.schedule('ichiraku-nex-cierre', '*/5 * * * *', 'select public.nex_cierres_revisar()');
  end if;
end $$;
