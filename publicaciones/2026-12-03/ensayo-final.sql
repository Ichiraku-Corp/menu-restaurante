-- Publicación de la noche del 3/12 (aprobada por Edgar): ventas por mesa + «Pasar», los arreglos de la auditoría del 3/12
-- y los logros de las maids (claude/logros @ 735cbfa). Una sola transacción, con la caja cerrada.
begin;
set local lock_timeout = '5s';

-- ======== 1) Ventas por mesa
-- ===== asistencia.sql: 1 sentencia(s)
-- Rendimiento del mes por persona, con las reglas de gestion_settings.perf_rules
create or replace function public.perf_month(p_month date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m0 date := date_trunc('month', p_month)::date; m1 date := (date_trunc('month', p_month) + interval '1 month - 1 day')::date;
  st record; rules jsonb; tol int; brk int; out jsonb := '[]'::jsonb; e record; d date; sc jsonb; sin int; fmin int;
  late int; absent int; bover int; nouni int; worked int; reasons jsonb; sales numeric; bsum int; since date;
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  select * into st from public.gestion_settings limit 1;
  rules := coalesce(st.perf_rules, '{}'::jsonb); tol := coalesce(st.late_tolerance_min, 5); brk := coalesce(st.break_minutes, 30);
  -- Solo se mide desde el primer día con marcas de asistencia: antes no hay con qué comparar
  select min((event_time at time zone 'America/Caracas')::date) into since from public.attendance_events;
  if since is null or since > m1 then
    return jsonb_build_object('month', m0, 'rules', rules, 'break_minutes', brk, 'no_data', true, 'people', '[]'::jsonb);
  end if;
  for e in select * from public.employees where active or exists (select 1 from public.attendance_events a where a.employee_id = employees.id
             and (a.event_time at time zone 'America/Caracas')::date between m0 and m1) order by name loop
    late := 0; absent := 0; bover := 0; worked := 0;
    -- Desde su fecha de ingreso y hasta su fecha de salida: fuera de eso no trabajaba aquí y no son faltas (revisión del 25/11
    -- y auditoría del 30/11, G2)
    d := greatest(m0, since, coalesce(e.start_date, m0));
    while d <= least(m1, public.att_today(), coalesce(e.end_date, m1)) loop
      sc := e.schedule -> extract(isodow from d)::int::text;
      select min(extract(hour from event_time at time zone 'America/Caracas') * 60 + extract(minute from event_time at time zone 'America/Caracas'))::int
        into fmin from public.attendance_events where employee_id = e.id and (event_time at time zone 'America/Caracas')::date = d and kind <> 'break_end' and kind <> 'break_start';
      if fmin is not null then worked := worked + 1; end if;
      if sc is not null and sc ? 'in' then
        sin := split_part(sc ->> 'in', ':', 1)::int * 60 + split_part(sc ->> 'in', ':', 2)::int;
        if fmin is null and d < public.att_today() then absent := absent + 1;
        elsif fmin is not null and fmin > sin + tol then late := late + 1; end if;
      end if;
      -- Descanso del día: suma de cada salida a descanso hasta su regreso
      select coalesce(sum(extract(epoch from (select min(b.event_time) from public.attendance_events b where b.employee_id = e.id and b.kind = 'break_end' and b.event_time > a.event_time) - a.event_time) / 60), 0)::int
        into bsum from public.attendance_events a where a.employee_id = e.id and a.kind = 'break_start' and (a.event_time at time zone 'America/Caracas')::date = d;
      if bsum > brk + tol then bover := bover + 1; end if;
      d := d + 1;
    end loop;
    select count(*) into nouni from public.uniform_checks where employee_id = e.id and not ok and day between m0 and m1;
    select coalesce(sum(i.qty * i.unit_price), 0) into sales from public.pos_items i join public.pos_orders o on o.id = i.order_id
      where o.opened_by = e.id and i.status <> 'anulado' and o.status = 'cobrada' and (o.closed_at at time zone 'America/Caracas')::date between m0 and m1;
    reasons := '[]'::jsonb;
    if late > coalesce((rules ->> 'max_late')::int, 999) then reasons := reasons || to_jsonb(late || ' llegadas tarde'); end if;
    if absent > coalesce((rules ->> 'max_absent')::int, 999) then reasons := reasons || to_jsonb(absent || ' faltas'); end if;
    if bover > coalesce((rules ->> 'max_break_over')::int, 999) then reasons := reasons || to_jsonb(bover || ' descansos pasados'); end if;
    if nouni > coalesce((rules ->> 'max_no_uniform')::int, 999) then reasons := reasons || to_jsonb(nouni || ' días sin uniforme'); end if;
    out := out || jsonb_build_object('employee_id', e.id, 'name', coalesce(public.pos_emp_name(e.id), e.name), 'worked', worked, 'late', late, 'absent', absent, 'break_over', bover,
      'no_uniform', nouni, 'sales', round(sales, 2), 'ok', jsonb_array_length(reasons) = 0, 'reasons', reasons);
  end loop;
  return jsonb_build_object('month', m0, 'rules', rules, 'break_minutes', brk, 'since', greatest(m0, since), 'people', out);
end $$;

-- ===== pos.sql: 4 sentencia(s)
-- ---------------------------------------------------------------- Mejores vendedores (incentivos)
-- Toda la mesa cuenta para quien la abrió (Edgar, 3/12; antes cada plato contaba para quien lo anotó en la tablet);
-- solo pedidos cobrados y sin anulaciones.
-- Ventas en Ref con IVA, sin el 10 % de servicio.
-- Tops de ventas (día, semana y mes en la tablet, el cierre y el resumen semanal): solo el personal activo.
create or replace function public.pos_ranking(p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.opened_by, 'name', public.pos_emp_name(x.opened_by), 'sales', x.sales, 'items', x.items, 'orders', x.orders)
                  order by x.sales desc, x.items desc), '[]'::jsonb)
  from (select o.opened_by, round(sum(i.qty * i.unit_price), 2) sales, sum(i.qty) items, count(distinct i.order_id) orders
        from public.pos_items i join public.pos_orders o on o.id = i.order_id
        join public.employees e on e.id = o.opened_by and e.active   -- quien ya no trabaja no sale en los Tops (dueño, 28/11)
        where o.status = 'cobrada' and not o.premio and i.status <> 'anulado' and o.opened_by is not null
          and (o.closed_at at time zone 'America/Caracas')::date between p_from and p_to
        group by o.opened_by) x
$$;

-- Las tablets (sesión de sala, sin PIN) solo ven los pedidos abiertos y los de hoy, y del cliente solo lo que la caja usa
-- para cobrar (nombre y teléfono): antes se recorrían todos los ids y se juntaban cédulas, teléfonos, correos y direcciones
-- (revisión del 25/11). Gestión (dueño con dos pasos) ve todo.
create or replace function public.pos_order(p_order bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb; jefe boolean := public.can_manage();
begin
  if not public.pos_is_device() then raise exception 'Este dispositivo no está autorizado'; end if;
  select jsonb_build_object(
    'id', o.id, 'kind', o.kind, 'table_id', o.table_id, 'label', public.pos_order_label(o.id), 'status', o.status, 'day_number', o.day_number,
    'service_pct', o.service_pct, 'discount_reason', o.discount_reason, 'opened_at', o.opened_at, 'sello', o.sello,
    'customer', o.label, 'phone', o.phone, 'address', o.address, 'delivery_fee', o.delivery_fee, 'precuenta_at', o.precuenta_at,
    'precuenta_vieja', o.precuenta_vieja,
    'client', (select jsonb_build_object('id', c.id, 'name', c.name, 'phone', c.phone)
                      || case when jefe then jsonb_build_object('doc_id', c.doc_id, 'email', c.email) else '{}'::jsonb end
               from public.customers c where c.id = o.customer_id),
    'opened_by', public.pos_emp_name(o.opened_by), 'opened_by_id', o.opened_by,
    'totals', (select to_jsonb(x) from public.pos_totals(o.id) x),
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', i.id, 'dish_id', i.dish_id, 'name', i.name, 'variant', i.variant, 'option', i.option, 'notes', i.notes,
                'qty', i.qty, 'unit_price', i.unit_price, 'promo', i.promo, 'status', i.status, 'void_reason', i.void_reason,
                'canje', i.canje is not null, 'extra_de', i.extra_de, 'by', public.pos_emp_name(i.created_by)) order by i.id), '[]'::jsonb)
              from public.pos_items i where i.order_id = o.id),
    'split', o.split, 'channel', o.channel,
    'split_totals', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.pos_split(o.id) x),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('method', p.method, 'currency', p.currency, 'amount', p.amount,
                   'amount_ref', p.amount_ref, 'reference', p.reference, 'person', p.person) order by p.id), '[]'::jsonb)
                 from public.pos_payments p where p.order_id = o.id)
  ) into r from public.pos_orders o where o.id = p_order
    and (jefe or o.status = 'abierta'
         or (coalesce(o.closed_at, o.opened_at) at time zone 'America/Caracas')::date = (now() at time zone 'America/Caracas')::date);
  return r;
end $$;

-- Pasar la mesa a otra mesera (Edgar, 3/12): toda la mesa cuenta para quien la abrió, así que si una la abrió para otra,
-- se pasa. Puede hacerlo quien la tiene o quien cobra; solo con la mesa abierta y a alguien activo con PIN.
create or replace function public.pos_pasar_mesa(p_emp bigint, p_pin text, p_order bigint, p_a bigint)
returns void language plpgsql security definer set search_path = public as $$
declare o record;
begin
  perform public.pos_auth(p_emp, p_pin);
  select * into o from public.pos_orders where id = p_order for update;
  if o.id is null or o.status <> 'abierta' then raise exception 'Ese pedido ya no está abierto'; end if;
  if o.opened_by is distinct from p_emp and not exists (select 1 from public.employees where id = p_emp and pos_can_charge) then
    raise exception 'Solo quien tiene la mesa o quien cobra puede pasarla';
  end if;
  if not exists (select 1 from public.employees where id = p_a and active and pos_pin_hash is not null) then
    raise exception 'Esa persona no está en el personal de sala';
  end if;
  if o.opened_by = p_a then return; end if;
  update public.pos_orders set opened_by = p_a where id = p_order;
  insert into public.pos_log (employee_id, action, order_id, detail)
  values (p_emp, 'pasar_mesa', p_order, jsonb_build_object('de', public.pos_emp_name(o.opened_by), 'a', public.pos_emp_name(p_a)));
end $$;

-- Permisos solo de la función nueva (el bloque general de pos.sql no se re-corre)
revoke execute on function public.pos_pasar_mesa(bigint, text, bigint, bigint) from anon, public;
grant execute on function public.pos_pasar_mesa(bigint, text, bigint, bigint) to authenticated;

-- ===== misiones.sql: 2 sentencia(s)
-- ---------------------------------------------------------------- Lo que cuenta para las misiones
-- Lo que vendió una persona en pedidos cobrados entre dos días (los dos incluidos): toda la mesa cuenta para quien la
-- abrió, aunque otra compañera anote algo en ella (Edgar, 3/12; antes contaba quien anotó cada plato, y una mesa de
-- Ref 10,50 le salía en Ref 7). Si alguien abre una mesa para otra, se pasa con «Pasar a otra mesera» (pos_pasar_mesa).
-- No cuentan los platos anulados, los de Ref 0 (canjes y premios), Yummy ni el consumo de empleados. Es la regla de las
-- misiones, de «Mis ventas», de los Tops y de los mejores vendedores del cierre.
-- Cada plato cuenta lo que de verdad se cobró por él: el descuento del pedido se reparte entre sus platos (en proporción a
-- lo que vale cada uno) y los pedidos que quedan en Ref 0 (cortesías) no cuentan (auditoría 25/11, s1).
create or replace function public.mis_items_rango(p_emp bigint, p_desde date, p_hasta date)
returns table (order_id bigint, qty numeric, monto numeric, dish_id bigint, nombre text, variant text, promo text,
               es_extra boolean, cat text, kind text, abierta timestamptz, cerrada timestamptz, enviada timestamptz,
               fecha date, mesa text, numero int)
language sql stable security definer set search_path = public as $$
  select i.order_id, i.qty, case when dc.disc > 0 then round(i.qty * i.unit_price * (1 - dc.disc / dc.sub), 2) else i.qty * i.unit_price end,
         i.dish_id, coalesce(d.name, i.name), coalesce(i.variant, ''), coalesce(i.promo, ''),
         coalesce(c.es_extra, false) or i.extra_de is not null, coalesce(c.name, ''), o.kind, o.opened_at, o.closed_at, i.sent_at,
         (o.closed_at at time zone 'America/Caracas')::date,
         case when o.kind = 'delivery' then 'Delivery' when o.kind = 'llevar' then 'Para llevar'
              when t.id is not null then t.area || ' ' || t.number else 'Mesa' end,
         o.day_number
  from public.pos_orders o
  join public.pos_items i on i.order_id = o.id
  -- El descuento del pedido (como en pos_totals: nunca más que el subtotal) y el subtotal, solo si hay descuento
  cross join lateral (select case when o.discount > 0 then least(o.discount, s.sub) else 0 end as disc, s.sub
                      from (select case when o.discount > 0
                                        then (select coalesce(sum(x.qty * x.unit_price), 0) from public.pos_items x where x.order_id = o.id and x.status <> 'anulado')
                                        else 1 end as sub) s) dc
  left join public.pos_tables t on t.id = o.table_id
  left join public.dishes d on d.id = i.dish_id
  left join public.categories c on c.id = d.category_id
  where o.status = 'cobrada'
    and o.closed_at >= (p_desde::timestamp at time zone 'America/Caracas') and o.closed_at < ((p_hasta + 1)::timestamp at time zone 'America/Caracas')
    and o.opened_by = p_emp and i.status <> 'anulado' and i.unit_price > 0
    and coalesce(o.channel, 'propio') <> 'yummy'
    and not exists (select 1 from public.pos_payments p where p.order_id = o.id and p.method in ('cuenta', 'yummy'))
    and dc.sub > dc.disc   -- cortesía: el descuento cubre todo el pedido
$$;

-- Cuánto lleva y cuánto pide la misión: {"actual": 2, "meta": 3}
create or replace function public.mis_medir(p_emp bigint, p_fecha date, p_tipo text, p_params jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare n numeric := coalesce((p_params ->> 'n')::numeric, 1); v_monto numeric := coalesce((p_params ->> 'monto')::numeric, 0);
  a numeric := 0; m numeric := n; x record; nombres text[]; desde int := (p_params ->> 'desde')::int; hasta int := (p_params ->> 'hasta')::int;
  dia0 timestamptz := p_fecha::timestamp at time zone 'America/Caracas'; dia1 timestamptz := (p_fecha + 1)::timestamp at time zone 'America/Caracas';
  meta numeric; previo numeric;
begin
  if p_params ? 'nombres' then select array_agg(value) into nombres from jsonb_array_elements_text(p_params -> 'nombres'); end if;
  if coalesce((p_params ->> 'semana')::boolean, false) then
    nombres := array[nullif(public.mis_ajustes() ->> 'plato_semana', '')];
  end if;
  case p_tipo
  when 'comandas' then
    select count(*) into a from public.mis_comandas(p_emp, p_fecha) c
    where c.monto >= v_monto
      and (desde is null or extract(hour from c.cerrada at time zone 'America/Caracas') >= desde)
      and (hasta is null or extract(hour from c.cerrada at time zone 'America/Caracas') < hasta);
  when 'atendidas' then select count(*) into a from public.mis_comandas(p_emp, p_fecha);
  when 'ventas' then a := round(public.mis_venta_dia(p_emp, p_fecha), 2); m := v_monto;
  when 'unidades' then
    select coalesce(sum(i.qty), 0) into a from public.mis_items(p_emp, p_fecha) i
    where (not p_params ? 'cat' or i.cat = p_params ->> 'cat')
      and (not coalesce((p_params ->> 'grande')::boolean, false) or i.variant ilike 'gr%')
      and (not coalesce((p_params ->> 'extras')::boolean, false) or i.es_extra)
      and (not coalesce((p_params ->> 'promo')::boolean, false) or i.promo <> '')
      and (nombres is null or i.nombre = any (nombres));
  when 'distintos' then
    select count(distinct i.dish_id) into a from public.mis_items(p_emp, p_fecha) i where i.cat = p_params ->> 'cat';
  when 'secciones' then
    select count(distinct i.cat) into a from public.mis_items(p_emp, p_fecha) i
    where i.cat in ('Entradas', 'Ramen', 'Sushi', 'Especiales', 'Postres', 'Bebidas');
  when 'comandas_con' then
    select count(*) into a from public.mis_comandas(p_emp, p_fecha) c
    where case p_params ->> 'con' when 'postre' then c.postres >= 1 when '2postres' then c.postres >= 2
               when 'postres' then c.postres >= coalesce((p_params ->> 'min')::numeric, 2)
               when 'bebida_ramen' then c.bebida and c.ramen when 'completa' then c.entrada and c.ramen and c.bebida and c.postres >= 1 else false end;
  when 'promedio' then
    select case when count(*) >= coalesce((p_params ->> 'minimo')::int, 1) then round(avg(c.monto), 2) else 0 end into a
    from public.mis_comandas(p_emp, p_fecha) c;
    m := v_monto;
  when 'primera' then
    select coalesce((select c.monto from public.mis_comandas(p_emp, p_fecha) c order by c.cerrada limit 1), 0) into a; m := v_monto;
  when 'platos_comanda' then
    select count(*) into a from public.mis_comandas(p_emp, p_fecha) c where c.platos >= coalesce((p_params ->> 'platos')::numeric, 1);
  when 'vs_ayer', 'vs_semana' then
    -- «ayer»: el último día anterior en que vendió algo (máximo una semana atrás); «la semana»: el promedio de los días que
    -- vendió en los 7 anteriores. Si en esos 7 días no vendió nada (nueva o volviendo de días libres), se compara con su
    -- promedio de los días que vendió en los últimos 28; si tampoco vendió, no hay con qué comparar y ese día no se puede
    -- cumplir: la meta queda vacía, «sin avance» (antes la meta era Ref 0,01 y se regalaba; auditoría 30/11, E5).
    -- Las misiones son del grupo y del día, así que esto se resuelve aquí, en la medición.
    if p_tipo = 'vs_ayer' then
      select z.v into previo from (select g, public.mis_venta_dia(p_emp, p_fecha - g) v from generate_series(1, 7) g) z where z.v > 0 order by z.g limit 1;
    else
      select avg(v) into previo from (select public.mis_venta_dia(p_emp, p_fecha - g) v from generate_series(1, 7) g) z where v > 0;
    end if;
    if previo is null then
      select avg(z.v) into previo from (select r.fecha, sum(r.monto) v from public.mis_items_rango(p_emp, p_fecha - 28, p_fecha - 1) r group by r.fecha) z
      where z.v > 0;
    end if;
    a := public.mis_venta_dia(p_emp, p_fecha); m := round(previo, 2) + 0.01;
  when 'top_ventas' then
    a := public.mis_venta_dia(p_emp, p_fecha);
    select coalesce(max(public.mis_venta_dia(e.id, p_fecha)), 0) into m from public.employees e where public.mis_juega(e.id) and e.id <> p_emp;
    m := greatest(m + 0.01, 0.01);
  when 'equipo_meta' then
    meta := (public.meta_dia(p_fecha) ->> 'meta')::numeric;
    a := coalesce((public.meta_dia(p_fecha) ->> 'vendido')::numeric, 0);
    m := case when meta is null then 1e12 else round(meta * coalesce((p_params ->> 'pct')::numeric, 100) / 100, 2) end;
  when 'equipo_unidades' then
    select coalesce(sum(i.qty), 0) into a from public.employees e cross join lateral public.mis_items(e.id, p_fecha) i
    where public.mis_juega(e.id) and (not p_params ? 'cat' or i.cat = p_params ->> 'cat');
  when 'sellos' then
    select count(*) into a from public.pos_orders o where o.closed_by = p_emp and o.status = 'cobrada' and o.sello
      and o.closed_at >= dia0 and o.closed_at < dia1;
  when 'clientes_nuevos' then
    -- Cada cliente nuevo (registrado ese día) cuenta una sola vez: para la mesera, si ella abrió la mesa (la #61); para la
    -- cajera, si ella cobró la cuenta (la #98, «al cobrar»). Antes contaba para quien cobró y para cada una que anotó en el
    -- pedido, y la caja se llevaba casi todos (auditoría 30/11, E4).
    select count(distinct o.customer_id) into a from public.pos_orders o join public.customers k on k.id = o.customer_id
    where o.status = 'cobrada' and o.closed_at >= dia0 and o.closed_at < dia1 and k.created_at >= dia0 and k.created_at < dia1
      and case when public.mis_grupo(p_emp) = 'cajeras' then o.closed_by = p_emp else o.opened_by = p_emp end;
  when 'para_llevar' then select count(*) into a from public.mis_comandas(p_emp, p_fecha) c where c.kind = 'llevar';
  when 'delivery' then
    select count(*) into a from public.pos_orders o where o.kind = 'delivery' and coalesce(o.channel, 'propio') = 'propio' and o.status = 'cobrada'
      and (o.opened_by = p_emp or o.closed_by = p_emp) and o.closed_at >= dia0 and o.closed_at < dia1;
  when 'rapidas' then
    select count(*) into a from public.mis_comandas(p_emp, p_fecha) c
    where c.enviada is not null and c.enviada - c.abierta <= make_interval(mins => coalesce((p_params ->> 'minutos')::int, 5));
  when 'express' then
    select count(*) into a from public.mis_comandas(p_emp, p_fecha) c
    where c.cerrada - c.abierta <= make_interval(mins => coalesce((p_params ->> 'minutos')::int, 30));
  when 'sin_anulaciones' then
    -- 1 si trabajó y no le anularon nada en el día
    select case when exists (select 1 from public.mis_items(p_emp, p_fecha)) and not exists (
             select 1 from public.pos_items i where i.created_by = p_emp and i.status = 'anulado' and i.voided_at >= dia0 and i.voided_at < dia1)
           then 1 else 0 end into a;
    m := 1;
  when 'proporcion' then
    -- al cierre: postre en al menos «pct» % de sus comandas, con un mínimo de comandas (la 45)
    select case when count(*) >= coalesce((p_params ->> 'minimo')::int, 1)
                 and count(*) filter (where c.postres >= 1) * 100 >= coalesce((p_params ->> 'pct')::numeric, 50) * count(*) then 1 else 0 end
      into a from public.mis_comandas(p_emp, p_fecha) c;
    m := 1;
  when 'vuelven' then
    -- clientes que ya habían venido antes (con «visitas»: los que llegan a esa visita o más), en los pedidos de hoy de sus mesas
    -- (las 63, 64 y 65; los clientes salen de los datos que se piden al cobrar)
    select count(distinct o.customer_id) into a from public.pos_orders o
    where o.customer_id is not null and o.status = 'cobrada' and o.closed_at >= dia0 and o.closed_at < dia1
      and o.opened_by = p_emp
      and (select count(*) from public.pos_orders o2 where o2.customer_id = o.customer_id and o2.status = 'cobrada' and o2.closed_at < o.closed_at)
          >= coalesce((p_params ->> 'visitas')::int, 2) - 1;
  when 'opiniones' then
    -- opiniones que los clientes respondieron hoy (QR del recibo), con «estrellas» o más, de pedidos de sus mesas (la 69)
    select count(*) into a from public.opiniones op
    where op.answered_at >= dia0 and op.answered_at < dia1 and op.rating >= coalesce((p_params ->> 'estrellas')::int, 5)
      and exists (select 1 from public.pos_orders oo where oo.id = op.order_id and oo.opened_by = p_emp);
  when 'nombrada' then
    -- una opinión de hoy, de un pedido suyo, que dice su nombre (el primero, como palabra entera) (la 72)
    select count(*) into a from public.opiniones op
    where op.answered_at >= dia0 and op.answered_at < dia1 and op.comment <> ''
      and exists (select 1 from public.pos_orders oo where oo.id = op.order_id and oo.opened_by = p_emp)
      and op.comment ~* ('\m' || regexp_replace(split_part(trim(coalesce((select e.name from public.employees e where e.id = p_emp), '')), ' ', 1),
                                                 '([^[:alnum:]])', '\\\1', 'g') || '\M');
  when 'sin_quejas' then
    -- al cierre: al menos «minimo» opiniones de hoy en sus pedidos y ninguna de 3 estrellas o menos (la 73)
    select case when count(*) >= coalesce((p_params ->> 'minimo')::int, 2) and count(*) filter (where op.rating <= 3) = 0 then 1 else 0 end
      into a from public.opiniones op
    where op.answered_at >= dia0 and op.answered_at < dia1 and op.rating is not null
      and exists (select 1 from public.pos_orders oo where oo.id = op.order_id and oo.opened_by = p_emp);
    m := 1;
  when 'racha' then
    -- días de trabajo seguidos, hasta hoy, en que cumplió la misión de «nivel» (o al menos una, si no dice nivel) (las 91 y 92).
    -- Cuenta como día de trabajo el día en que anotó o cobró algo; la racha se completa cuando hoy también está cumplido.
    m := coalesce((p_params ->> 'dias')::numeric, 3);
    declare dia date; hoy_ok boolean := false; rid bigint; relojes bigint[] := '{}';
    begin
      for dia in
        select z.d from (
          select (i.created_at at time zone 'America/Caracas')::date d from public.pos_items i
          where i.created_by = p_emp and i.status <> 'anulado' and i.created_at >= ((p_fecha - 30)::timestamp at time zone 'America/Caracas') and i.created_at < dia1
          union
          select (o.closed_at at time zone 'America/Caracas')::date from public.pos_orders o
          where o.closed_by = p_emp and o.status = 'cobrada' and o.closed_at >= ((p_fecha - 30)::timestamp at time zone 'America/Caracas') and o.closed_at < dia1
          union select p_fecha) z
        order by z.d desc
      loop
        if exists (select 1 from public.mis_logros l where l.employee_id = p_emp and l.fecha = dia
                   and (not p_params ? 'nivel' or l.nivel = (p_params ->> 'nivel')::int)) then
          a := a + 1;
          if dia = p_fecha then hoy_ok := true; end if;
        elsif dia <> p_fecha then
          -- Reloj de arena (comodín): un día sin cumplir no corta la racha si un reloj suyo cubre ese día (uno por reloj)
          select rj.id into rid from public.com_compras rj where rj.employee_id = p_emp and rj.efecto = 'reloj' and dia between rj.desde and rj.hasta
            and not (rj.id = any (relojes)) order by rj.id limit 1;
          exit when rid is null;
          relojes := relojes || rid;
        end if;
        exit when a >= m;
      end loop;
      if not hoy_ok then a := least(a, m - 1); end if;
    end;
  when 'cierre_cuadrado' then
    -- al cierre (cajera): cerró la caja de ese día, contó algo y la diferencia total quedó por debajo de «monto» Ref (la 97)
    select case when exists (
             select 1 from public.pos_sessions s
             where s.closed_by = p_emp and s.status = 'cerrada' and (s.opened_at at time zone 'America/Caracas')::date = p_fecha
               and exists (select 1 from jsonb_object_keys(s.counted) k where k not like '\_%' and jsonb_typeof(s.counted -> k) = 'number')
               and (select coalesce(sum(abs((s.counted ->> k)::numeric - coalesce((s.expected ->> k)::numeric, 0))
                              / case when k in ('efectivo_bs', 'pago_movil', 'punto_debito', 'punto_credito') then nullif(public.pos_rate(), 0) else 1 end), 0)
                    from jsonb_object_keys(s.counted) k where k not like '\_%' and jsonb_typeof(s.counted -> k) = 'number')
                   < coalesce((p_params ->> 'monto')::numeric, 1))
           then 1 else 0 end into a;
    m := 1;
  when 'sin_bajas' then
    -- al cierre: 1 si cerró al menos «minimo» comandas y ninguna suya quedó por debajo de «monto»
    select case when count(*) >= coalesce((p_params ->> 'minimo')::int, 1) and min(c.monto) >= v_monto then 1 else 0 end into a
    from public.mis_comandas(p_emp, p_fecha) c;
    m := 1;
  when 'cobradas' then
    -- cuentas que ella cobró (las cajeras); con «kind», solo las de ese tipo (para llevar); con «cliente», solo las que
    -- llevan los datos del cliente (#108 a #112)
    select count(*) into a from public.mis_cobradas(p_emp, p_fecha) k
    where (not p_params ? 'kind' or k.kind = p_params ->> 'kind') and (not coalesce((p_params ->> 'cliente')::boolean, false) or k.cliente);
  when 'cobradas_datos' then
    -- al cierre: los datos del cliente en «pct» % o más de las cuentas que cobró, con un mínimo de cuentas (#113)
    select case when count(*) >= coalesce((p_params ->> 'minimo')::int, 1)
                 and count(*) filter (where k.cliente) * 100 >= coalesce((p_params ->> 'pct')::numeric, 90) * count(*) then 1 else 0 end
      into a from public.mis_cobradas(p_emp, p_fecha) k;
    m := 1;
  else a := 0; m := 1e12;  -- todavía no se puede medir
  end case;
  return jsonb_build_object('actual', coalesce(a, 0), 'meta', m);
end $$;

-- ======== 2) Arreglos de la auditoría del 3/12
-- ===== pos.sql: 34 sentencia(s)
-- Desde cuándo va el día del turno d (6 a. m. de Caracas): lo del día del turno d está entre pos_turno_desde(d) y
-- pos_turno_desde(d + 1). Con esta misma regla cuentan los días Gestión › Ventas, la meta, los indicadores, el servicio del mes, el
-- resumen semanal, el Excel del contador y los Tops (auditoría del 3/12, D6, decidido por Edgar): lo vendido después de
-- medianoche es del día de su turno, como en el cierre.
create or replace function public.pos_turno_desde(d date) returns timestamptz
language sql stable set search_path = public as $$ select (d + time '06:00') at time zone 'America/Caracas' $$;

revoke execute on function public.pos_rate_vieja(date), public.pos_dia_turno(timestamptz), public.pos_turno_desde(date), public.pos_caja_vieja(timestamptz),
  public.pos_abiertos_turno(bigint) from anon, public, authenticated;

-- ---------------------------------------------------------------- Mejores vendedores (incentivos)
-- Toda la mesa cuenta para quien la abrió (Edgar, 3/12; antes cada plato contaba para quien lo anotó en la tablet);
-- solo pedidos cobrados y sin anulaciones.
-- Ventas en Ref con IVA, sin el 10 % de servicio.
-- Tops de ventas (día, semana y mes en la tablet, el cierre y el resumen semanal): solo el personal activo. Días del turno (D6).
create or replace function public.pos_ranking(p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.opened_by, 'name', public.pos_emp_name(x.opened_by), 'sales', x.sales, 'items', x.items, 'orders', x.orders)
                  order by x.sales desc, x.items desc), '[]'::jsonb)
  from (select o.opened_by, round(sum(i.qty * i.unit_price), 2) sales, sum(i.qty) items, count(distinct i.order_id) orders
        from public.pos_items i join public.pos_orders o on o.id = i.order_id
        join public.employees e on e.id = o.opened_by and e.active   -- quien ya no trabaja no sale en los Tops (dueño, 28/11)
        where o.status = 'cobrada' and not o.premio and i.status <> 'anulado' and o.opened_by is not null
          and o.closed_at >= public.pos_turno_desde(p_from) and o.closed_at < public.pos_turno_desde(p_to + 1)
        group by o.opened_by) x
$$;

create or replace function public.pos_tops() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d date := public.pos_dia_turno(now());   -- el día del turno: pasada la medianoche sigue siendo el de hoy
begin
  if not (public.pos_is_device() or public.can_manage()) then raise exception 'Sin permiso'; end if;
  return jsonb_build_object(
    'day',   jsonb_build_object('from', d, 'to', d, 'rows', public.pos_ranking(d, d)),
    'week',  jsonb_build_object('from', date_trunc('week', d)::date, 'to', d, 'rows', public.pos_ranking(date_trunc('week', d)::date, d)),
    'month', jsonb_build_object('from', date_trunc('month', d)::date, 'to', d, 'rows', public.pos_ranking(date_trunc('month', d)::date, d)));
end $$;

-- El descuento es sobre el subtotal (sin el servicio): se guarda como mucho el subtotal (auditoría del 3/12, D10; antes se guardaba
-- lo escrito, por ejemplo Ref 11 para regalar una cuenta de Ref 10 + 1 de servicio, y la caja, el correo y los indicadores
-- decían Ref 11 aunque se descontaron Ref 10). Si después se anulan platos, en todas partes cuenta el descuento aplicado
-- (pos_totals), que nunca pasa del subtotal.
create or replace function public.pos_discount(p_emp bigint, p_pin text, p_order bigint, p_amount numeric, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare sub numeric; amt numeric;
begin
  perform public.pos_auth_charge(p_emp, p_pin);
  p_amount := coalesce(p_amount, 0);  -- vacío = sin descuento
  if p_amount < 0 or not public.pos_num_ok(p_amount, 1e7) then raise exception 'Monto no válido'; end if;
  if p_amount > 0 and length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Escribe el motivo del descuento'; end if;
  perform 1 from public.pos_orders where id = p_order and status = 'abierta' for update;
  if not found then raise exception 'El pedido ya está cerrado'; end if;
  select t.subtotal into sub from public.pos_totals(p_order) t;
  amt := round(least(p_amount, greatest(coalesce(sub, 0), 0)), 2);
  update public.pos_orders set discount = amt, discount_reason = case when amt > 0 then trim(coalesce(p_reason, '')) else '' end, discount_by = p_emp
  where id = p_order and status = 'abierta';
  insert into public.pos_log (employee_id, action, order_id, detail)
  values (p_emp, 'descuento', p_order, jsonb_build_object('monto', amt, 'motivo', trim(coalesce(p_reason, '')))
          || case when round(p_amount, 2) <> amt then jsonb_build_object('escrito', round(p_amount, 2)) else '{}'::jsonb end);
end $$;

-- El cobro en sí. Lo usan pos_pay (la caja, con PIN) y pos_offline_pay (lo cobrado sin internet, que ya se imprimió en la
-- laptop: p_offline no vuelve a imprimir y deja la hora real del cobro).
-- p_tablet (solo sin internet, cuando lo que cobró la tablet no es lo que dice el sistema): {"total": lo que cobró la tablet,
-- "vuelto": si dio vuelto}. Entonces el vuelto es el que dio la tablet (lo pagado de más sobre SU total), haya o no vuelto según
-- el sistema, y no otro; si con eso falta plata, el pedido queda abierto con lo pendiente (auditoría del 3/12, D3).
drop function if exists public.pos_pay_core(bigint, bigint, jsonb, text, boolean, timestamptz, boolean);

create or replace function public.pos_pay_core(p_emp bigint, p_order bigint, p_payments jsonb, p_change_currency text, p_partial boolean, p_at timestamptz, p_offline boolean,
                                               p_tablet jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o record; t record; sess bigint; rt numeric; p record; cur text; ref numeric; paid numeric := 0; over numeric; chg jsonb := null; due numeric; who int; pover numeric := 0; inc record; pid bigint; tips numeric := 0;
  lm text; lc text;  -- método y moneda del último pago (para el vuelto que queda de propina)
  ya int; devname text; dev text; seen boolean; src text;
  sopen timestamptz; cy numeric; py int; lim numeric;
begin
  select * into o from public.pos_orders where id = p_order for update;
  if o.id is null or o.status <> 'abierta' then raise exception 'El pedido ya está cerrado'; end if;
  -- Sin internet el dinero ya se recibió: se anota igual (si quedó algo sin enviar, el pedido sigue abierto y se avisa)
  if not coalesce(p_offline, false) and exists (select 1 from public.pos_items where order_id = p_order and status = 'pendiente') then
    raise exception 'Hay platos sin enviar a cocina: envíalos o quítalos antes de cobrar';
  end if;
  -- Cuenta dividida: a una persona que ya pagó su parte no se le cobra otra vez (revisión del 25/11). Con un reintento tras
  -- perder la respuesta, o dos tablets a la vez, el segundo cobro cerraba la cuenta entera y la otra persona no pagaba.
  -- Se mira dentro del bloqueo del pedido: el segundo cobro espera al primero y ya lo ve.
  if coalesce((o.split ->> 'n')::int, 0) >= 2 then
    select min(x.person) into ya from public.pos_split(p_order) x
    where x.person > 0 and x.paid > 0.009 and round(x.total - x.paid, 2) <= 0.02
      and x.person in (select y.person from jsonb_to_recordset(coalesce(p_payments, '[]'::jsonb)) as y(person int, amount numeric)
                       where y.amount is not null and round(y.amount, 2) > 0);
    if ya is not null then raise exception 'Persona % ya pagó su parte: no se cobró otra vez', ya; end if;
  end if;
  -- Sin internet (auditoría del 3/12, D2): el cobro va al turno que estaba abierto a esa hora aunque ya se haya cerrado (la laptop lo
  -- sube cuando vuelve el internet, a veces al día siguiente), nunca a la caja abierta de otro turno, cuya gaveta no lo recibió
  -- (antes descuadraba dos cierres: uno sobraba y el otro faltaba). Si a esa hora no había caja abierta: la caja abierta si es del
  -- mismo día del turno; si no, el último turno antes de esa hora.
  if coalesce(p_offline, false) and p_at is not null then
    select id, opened_at into sess, sopen from public.pos_sessions
    where opened_at <= p_at and (closed_at is null or closed_at >= p_at) order by opened_at desc limit 1;
    if sess is null then
      select id, opened_at into sess, sopen from public.pos_sessions where status = 'abierta' and public.pos_dia_turno(opened_at) = public.pos_dia_turno(p_at);
    end if;
    if sess is null then
      select id, opened_at into sess, sopen from public.pos_sessions where opened_at <= p_at order by opened_at desc limit 1;
    end if;
  end if;
  if sess is null then select id, opened_at into sess, sopen from public.pos_sessions where status = 'abierta'; end if;
  if sess is null then raise exception 'La caja está cerrada: ábrela antes de cobrar'; end if;
  -- K4 (auditoría del 30/11): si la caja abierta es de un turno anterior, lo de hoy no se cobra dentro de ese turno (cuyo efectivo
  -- probablemente ya se retiró): primero se cierra con el conteo y se abre la de hoy. Lo que quedó abierto de ese turno sí se
  -- cobra, para poder cerrarlo. Lo cobrado sin internet ya se recibió: se anota igual.
  if not coalesce(p_offline, false) and public.pos_caja_vieja(sopen) and public.pos_dia_turno(o.opened_at) > public.pos_dia_turno(sopen) then
    raise exception 'La caja abierta es del turno del %: ciérrala con el conteo en «Caja» y abre la de hoy antes de cobrar',
      to_char(sopen at time zone 'America/Caracas', 'DD/MM');
  end if;
  select * into t from public.pos_totals(p_order);
  due := round(t.total - t.paid, 2);
  -- K1 (auditoría del 30/11): «A cuenta» y Yummy no dan vuelto. Juntos no pasan de lo que falta por cobrar (de esa persona, en una
  -- cuenta dividida): el vuelto solo sale de lo pagado en efectivo, tarjeta o divisas. Antes, «A cuenta» por Ref 30 en una cuenta de
  -- Ref 10 sacaba $20 de la gaveta como vuelto.
  select coalesce(sum(round(x.amount, 2)), 0), max(x.person) into cy, py
  from jsonb_to_recordset(case when jsonb_typeof(p_payments) = 'array' then p_payments else '[]'::jsonb end) as x(method text, amount numeric, person int, tip boolean)
  where x.method in ('cuenta', 'yummy') and not coalesce(x.tip, false) and x.amount is not null and round(x.amount, 2) > 0;
  if cy > 0 then
    lim := due;
    if coalesce((o.split ->> 'n')::int, 0) >= 2 and py between 1 and (o.split ->> 'n')::int then
      select round(x.total - x.paid, 2) into lim from public.pos_split(p_order) x where x.person = py;
    end if;
    if cy > greatest(coalesce(lim, 0), 0) + 0.009 then
      raise exception '«A cuenta» y Yummy no pueden pasar de lo que falta por cobrar (Ref %): el vuelto solo sale de efectivo, tarjeta o divisas',
        public.pos_money(greatest(coalesce(lim, 0), 0));
    end if;
  end if;
  rt := public.pos_rate();
  -- Un cobro hecho sin internet vale a la tasa del día en que se cobró, no a la del día en que se sube
  if coalesce(p_offline, false) and p_at is not null then
    rt := coalesce((select eur from public.pos_rates where rate_date <= (p_at at time zone 'America/Caracas')::date order by rate_date desc limit 1), rt);
  end if;
  for p in select * from jsonb_to_recordset(coalesce(p_payments, '[]'::jsonb)) as x(method text, amount numeric, reference text, person int, incoming_id bigint, device text, tip boolean, tab_employee_id bigint,
                                                                                  device_id text) loop
    if p.amount is null or round(p.amount, 2) <= 0 then continue; end if;
    if not public.pos_num_ok(p.amount) then raise exception 'Monto no válido'; end if;
    if coalesce(p.method, '') not in ('efectivo_usd', 'zelle', 'binance', 'paypal', 'efectivo_bs', 'pago_movil', 'punto_debito', 'punto_credito', 'cuenta', 'yummy') then
      raise exception 'Método de pago no válido: %', coalesce(nullif(p.method, ''), 'vacío');
    end if;
    if p.method = 'cuenta' and coalesce(p.tip, false) then raise exception 'La propina no puede ir a cuenta'; end if;
    if p.person is not null and (p.person < 1 or p.person > coalesce((o.split ->> 'n')::int, 0)) then p.person := null; end if;
    who := coalesce(p.person, who);
    -- Yummy: se anota en Ref; Yummy le paga al restaurante después por pago móvil (queda «por cobrar», no va en la gaveta)
    cur := case when p.method in ('efectivo_usd', 'zelle', 'binance', 'paypal', 'cuenta', 'yummy') then 'REF' else 'BS' end;
    if cur = 'BS' and rt is null then raise exception 'Falta la tasa del día para cobrar en bolívares'; end if;
    ref := case when cur = 'REF' then round(p.amount, 2) else round(p.amount / rt, 2) end;
    if p.method = 'cuenta' then
      -- Consumo a cuenta de un empleado, con tope
      if p.tab_employee_id is null or not exists (select 1 from public.employees where id = p.tab_employee_id and active) then
        raise exception 'Elige a qué empleado se carga la cuenta';
      end if;
      if public.pos_tab_balance(p.tab_employee_id) + ref > (select tab_limit from public.employees where id = p.tab_employee_id) + 0.009 then
        raise exception '% llegaría a Ref % de deuda y su tope es Ref %: que abone primero', public.pos_emp_name(p.tab_employee_id),
          public.pos_money(public.pos_tab_balance(p.tab_employee_id) + ref), public.pos_money((select tab_limit from public.employees where id = p.tab_employee_id));
      end if;
    else p.tab_employee_id := null;
    end if;
    if p.incoming_id is not null then
      select * into inc from public.pos_incoming where id = p.incoming_id for update;
      if inc.id is null or inc.source <> p.method then raise exception 'Ese pago recibido no corresponde a %', p.method; end if;
      if inc.payment_id is not null then raise exception 'Ese pago de % ya se usó en otra cuenta', inc.source; end if;
      src := case inc.source when 'paypal' then 'PayPal' when 'binance' then 'Binance' else inc.source end;
      -- Queda comprobado solo si es lo que de verdad llegó (revisión del 25/11: se elegía un pago de 5 y se anotaban 50, o
      -- uno en otra moneda): el mismo monto, en dólares, y que no se haya marcado «No es del restaurante»
      if inc.ignored then raise exception 'Ese pago de % está marcado «No es del restaurante»: no se puede usar', src; end if;
      if upper(trim(inc.currency)) not in ('USD', 'USDT', 'USDC') then
        raise exception 'Ese pago de % llegó en % y solo se aceptan dólares (USD, USDT o USDC)', src,
          coalesce(nullif(trim(inc.currency), ''), 'una moneda desconocida');
      end if;
      if abs(inc.amount - round(p.amount, 2)) > 0.01 then
        raise exception 'Ese pago de % es de % y aquí dice %: tiene que ser el mismo monto que llegó', src,
          public.pos_money(inc.amount), public.pos_money(p.amount);
      end if;
      p.reference := inc.tx_id;
    end if;
    -- «Cobro fuera de caja»: el nombre del equipo sale de su registro (pos_devices, por el id que manda la tablet) y no del
    -- nombre que escribe la tablet (revisión del 25/11: un equipo que mandaba «Caja» apagaba el aviso). Lo cobrado sin
    -- internet lo sube la laptop de caja con el nombre del equipo, como antes.
    devname := null;
    if not coalesce(p_offline, false) and nullif(trim(p.device_id), '') is not null then
      select nullif(trim(d.name), '') into devname from public.pos_devices d where d.id = trim(p.device_id);
    end if;
    dev := left(coalesce(devname, nullif(trim(p.device), ''), 'Sin nombre'), 30);
    seen := case when coalesce(p_offline, false) then coalesce(trim(p.device), '') = 'Caja' else coalesce(devname, '') = 'Caja' end;
    insert into public.pos_payments (order_id, method, currency, amount, amount_ref, rate, reference, created_by, session_id, person, incoming_id, device, alert_seen,
                                     is_tip, tab_employee_id)
    values (p_order, p.method, cur, round(p.amount, 2), ref, case when cur = 'BS' then rt end, left(coalesce(trim(p.reference), ''), 40), p_emp, sess, p.person, p.incoming_id,
            dev, seen, coalesce(p.tip, false), p.tab_employee_id)
    returning id into pid;
    if p.incoming_id is not null then
      update public.pos_incoming set payment_id = pid where id = p.incoming_id;
      update public.pos_payments set verified_at = now(), verified_how = 'elegido' where id = pid;
    end if;
    if p.method = 'cuenta' then
      insert into public.pos_tab_moves (employee_id, kind, amount_ref, order_id, payment_id, note, created_by)
      values (p.tab_employee_id, 'consumo', ref, p_order, pid, public.pos_order_label(p_order), coalesce(public.pos_emp_name(p_emp), ''));
    end if;
    if coalesce(p.tip, false) then tips := tips + ref; continue; end if;  -- la propina no paga la cuenta
    if p.method <> 'cuenta' then lm := p.method; lc := cur; end if;
    paid := paid + ref;
  end loop;
  if paid <= 0 then
    -- Cuenta en Ref 0 (un canje de la tarjeta de puntos o una cortesía con todo descontado): se cierra sin pago
    if due > 0.009 then raise exception 'Escribe el monto a cobrar'; end if;
    if not exists (select 1 from public.pos_items where order_id = p_order and status <> 'anulado') then
      raise exception 'La cuenta está vacía: anúlala en vez de cobrarla';
    end if;
  end if;
  perform public.pos_match_incoming();  -- si el pago real ya había llegado, queda comprobado de una vez
  -- Sin internet con la cuenta desactualizada en la tablet (D3): el vuelto es el que dio la tablet, ni más ni menos
  if p_tablet is not null then
    pover := case when coalesce((p_tablet ->> 'vuelto')::boolean, false) and coalesce(p_tablet ->> 'total', '') ~ '^[0-9]+(\.[0-9]+)?$'
                  then greatest(round(paid - (p_tablet ->> 'total')::numeric, 2), 0) else 0 end;
    if pover > 0.02 then
      chg := case when p_change_currency = 'PROPINA' then public.pos_change_to_tip(p_order, pover, lm, lc, rt, p_emp, sess, null)
                  else public.pos_give_change(p_order, pover, coalesce(p_change_currency, 'REF'), rt, p_emp, sess, null) end;
      paid := paid - pover;
    else pover := 0;
    end if;
  -- Cuenta dividida (auditoría del 3/12, D1): lo que paga una persona se compara con lo que le falta a ella (pos_split), no con lo
  -- que le falta a la mesa: lo que sobra es su vuelto y la mesa sigue abierta mientras otra persona deba algo. Antes, la persona
  -- que pagaba su parte con un billete que cubría toda la mesa la cerraba entera (con otro vuelto) y la otra ya no pagaba la suya.
  elsif who is not null then
    select round(x.paid - x.total, 2) into pover from public.pos_split(p_order) x where x.person = who;
    pover := coalesce(pover, 0);
    if pover < -0.02 and not coalesce(p_partial, false) then
      raise exception 'Falta por cobrar Ref % de %', public.pos_money(-pover), public.pos_person_name(who);
    end if;
    if pover > 0.02 then
      chg := case when p_change_currency = 'PROPINA' then public.pos_change_to_tip(p_order, pover, lm, lc, rt, p_emp, sess, who)
                  else public.pos_give_change(p_order, pover, coalesce(p_change_currency, 'REF'), rt, p_emp, sess, who) end;
      paid := paid - pover;
    else pover := 0;
    end if;
  end if;
  if paid < due - 0.02 then
    -- Lo que paga una persona de una cuenta dividida es su parte: la mesa sigue abierta (abono) aunque no se haya marcado
    if not coalesce(p_partial, false) and who is null and p_tablet is null then raise exception 'Falta por cobrar Ref %', public.pos_money(due - paid); end if;
    if not p_offline then
    perform public.pos_print('caja', '^ABONO' || case when who is not null then E'\n^' || upper(public.pos_person_name(who)) else '' end || E'\n' || public.pos_order_label(p_order) || '   ' || public.pos_now_txt() || E'\n=\n' ||
      public.pos_line('Abonado ahora', 'Ref ' || public.pos_money(paid)) || E'\n' ||
      case when pover > 0 then public.pos_line(case when chg ->> 'currency' = 'PROPINA' then 'Propina (vuelto)' else 'Vuelto' end, case chg ->> 'currency' when 'BS' then 'Bs ' || public.pos_money((chg ->> 'amount')::numeric)
        when 'MOVIL' then 'Bs ' || public.pos_money((chg ->> 'amount')::numeric) || ' p. movil' 
        when 'MIX' then '$ ' || public.pos_money((chg ->> 'usd')::numeric) || ' + Bs ' || public.pos_money((chg ->> 'bs')::numeric)
        else 'Ref ' || public.pos_money((chg ->> 'amount')::numeric) end) || E'\n' else '' end ||
      public.pos_line('Total de la cuenta', 'Ref ' || public.pos_money(t.total)) || E'\n^' ||
      public.pos_line('RESTA', 'Ref ' || public.pos_money(due - paid), 24) || E'\n\nNo es factura fiscal.');
    end if;
    insert into public.pos_log (employee_id, action, order_id, detail) values (p_emp, 'abono', p_order, jsonb_build_object('monto', paid, 'sin_internet', p_offline));
    if p_offline then update public.pos_payments set created_at = p_at where order_id = p_order and created_at = now(); end if;
    return jsonb_build_object('total', t.total, 'paid', paid, 'rest', round(due - paid, 2), 'change', chg, 'closed', false, 'session', sess);
  end if;
  over := round(paid - due, 2);
  -- Con p_tablet no se da otro vuelto: la tablet no lo dio (lo pagado de más queda en la cuenta, D3)
  if over > 0.02 and p_tablet is null then
    chg := case when p_change_currency = 'PROPINA' then public.pos_change_to_tip(p_order, over, lm, lc, rt, p_emp, sess, who)
                else public.pos_give_change(p_order, over, coalesce(p_change_currency, 'REF'), rt, p_emp, sess, who) end;
  end if;
  update public.pos_orders set status = 'cobrada', closed_by = p_emp, closed_at = p_at, session_id = sess, rate = rt where id = p_order;
  if p_offline then update public.pos_payments set created_at = p_at where order_id = p_order and created_at = now();
  else
  -- Recibo: el shiba arriba (como la precuenta) y el QR de opinión abajo; la comanda de cocina no lleva el shiba
  perform public.pos_print('caja', E'@logo\n' || public.pos_bill_text(p_order, 'RECIBO - no es factura fiscal') || E'\n=\n' ||
    coalesce((select string_agg(public.pos_line(case when p2.person is not null then 'P' || p2.person || ' ' else '' end || case when p2.is_tip then 'Propina ' else '' end || case p2.method when 'efectivo_usd' then 'Efectivo $' when 'efectivo_bs' then 'Efectivo Bs'
               when 'pago_movil' then 'Pago movil' when 'punto_debito' then 'Punto debito' when 'punto_credito' then 'Punto credito'
               else initcap(p2.method) end || case when p2.reference = 'vuelto' then ' (vuelto)' else '' end,
             case when p2.currency = 'BS' then 'Bs ' else 'Ref ' end || public.pos_money(p2.amount)), E'\n' order by p2.id)
     from public.pos_payments p2 where p2.order_id = p_order and p2.reference <> 'vuelto>propina'), public.pos_line('Sin pago', 'Ref 0,00')) || public.opinion_qr(p_order));
  end if;
  insert into public.pos_log (employee_id, action, order_id, detail) values (p_emp, case when p_offline then 'cobrar_sin_internet' else 'cobrar' end, p_order, jsonb_build_object('total', t.total));
  return jsonb_build_object('total', t.total, 'paid', paid, 'rest', 0, 'change', chg, 'closed', true, 'session', sess);
end $$;

revoke execute on function public.pos_pay_core(bigint, bigint, jsonb, text, boolean, timestamptz, boolean, jsonb) from anon, public, authenticated;

-- Anular un pedido. Una mesa abierta por error (sin platos ni pagos) se borra. Con pagos, solo si ya no le queda ningún plato
-- (revisión del 25/11: un delivery pagado por adelantado al que se le anuló el plato no se podía cobrar, ni anular, ni cerrar
-- la caja): se anula y queda registrada la devolución de lo pagado, por el mismo medio y con el motivo.
create or replace function public.pos_cancel(p_emp bigint, p_pin text, p_order bigint, p_reason text default '')
returns void language plpgsql security definer set search_path = public as $$
declare o record; sent int; pend int; sess bigint; sopen timestamptz; r record; why text := trim(coalesce(p_reason, '')); dev jsonb := '[]'::jsonb;
begin
  perform public.pos_auth_charge(p_emp, p_pin);
  -- Bloqueado mientras se anula: si lo están cobrando en ese momento, se espera y se vuelve a mirar
  select * into o from public.pos_orders where id = p_order for update;
  if o.id is null then return; end if;
  if o.status <> 'abierta' then raise exception 'El pedido ya está cerrado'; end if;
  if exists (select 1 from public.pos_payments where order_id = p_order) then
    if exists (select 1 from public.pos_items where order_id = p_order and status <> 'anulado') then
      raise exception 'Este pedido ya tiene pagos: no se puede anular';
    end if;
    if length(why) < 3 then raise exception 'Escribe el motivo de la devolución'; end if;
    select id, opened_at into sess, sopen from public.pos_sessions where status = 'abierta';
    if sess is null then raise exception 'La caja está cerrada: ábrela para registrar la devolución'; end if;
    -- K4 (auditoría del 3/12, D4): la devolución de un pedido de hoy no sale de la caja de un turno anterior; la de un pedido de
    -- ese turno sí (para poder cerrarlo), como al cobrar
    if public.pos_caja_vieja(sopen) and public.pos_dia_turno(o.opened_at) > public.pos_dia_turno(sopen) then
      raise exception 'La caja abierta es del turno del %: ciérrala con el conteo en «Caja» y abre la de hoy antes de registrar la devolución',
        to_char(sopen at time zone 'America/Caracas', 'DD/MM');
    end if;
    -- Lo que entró por cada medio sale por el mismo (un pago negativo con el motivo): así lo esperado en la caja cuadra
    for r in select p.method, p.currency, p.is_tip, p.tab_employee_id, sum(p.amount) amt, sum(p.amount_ref) aref, max(p.rate) rate
             from public.pos_payments p where p.order_id = p_order
             group by p.method, p.currency, p.is_tip, p.tab_employee_id having sum(p.amount) <> 0 or sum(p.amount_ref) <> 0
             order by p.method loop
      insert into public.pos_payments (order_id, method, currency, amount, amount_ref, rate, reference, created_by, session_id, alert_seen,
                                       is_tip, tab_employee_id, verified_at, verified_how)
      values (p_order, r.method, r.currency, -r.amt, -r.aref, r.rate, left('Devolución: ' || why, 80), p_emp, sess, true,
              r.is_tip, r.tab_employee_id, now(), 'devolución');
      -- Lo cargado a la cuenta de un empleado deja de ser deuda suya
      if r.method = 'cuenta' and r.tab_employee_id is not null then
        insert into public.pos_tab_moves (employee_id, kind, amount_ref, order_id, note, created_by)
        values (r.tab_employee_id, 'ajuste', -r.aref, p_order, 'Devolución: ' || coalesce(public.pos_order_label(p_order), ''), coalesce(public.pos_emp_name(p_emp), ''));
      end if;
      dev := dev || jsonb_build_object('metodo', r.method, 'monto', -r.amt, 'ref', -r.aref);
    end loop;
  elsif not exists (select 1 from public.pos_items where order_id = p_order) then
    -- mesa abierta por error, sin platos: se borra (no cuenta como anulación)
    delete from public.pos_orders where id = p_order; return;
  end if;
  select count(*) into sent from public.pos_items where order_id = p_order and status = 'enviado';
  -- Con platos guardados «sin enviar» también es un pedido de verdad: se pide el motivo (auditoría 30/11, S14; antes se
  -- anulaba como «pedido vacío», sin motivo)
  select count(*) into pend from public.pos_items where order_id = p_order and status = 'pendiente';
  if (sent > 0 or pend > 0) and length(why) < 3 then raise exception 'Escribe el motivo de la anulación'; end if;
  if sent > 0 then
    -- En la comanda, el nombre del pedido y el motivo van en una sola línea (la laptop no los lee como órdenes de impresión)
    perform public.pos_print('cocina', '^ANULAR PEDIDO' || E'\n' || regexp_replace(public.pos_order_label(p_order), E'[[:cntrl:]\u2028\u2029]+', ' ', 'g') || E'\n' ||
      public.pos_now_txt() || E'\nMotivo: ' || regexp_replace(why, E'[[:cntrl:]\u2028\u2029]+', ' ', 'g') || E'\n=');
  end if;
  perform public.inv_consume_item(i.id, 1) from public.pos_items i where i.order_id = p_order and i.status = 'enviado';
  update public.pos_items set status = 'anulado', void_reason = why, voided_by = p_emp, voided_at = now()
  where order_id = p_order and status = 'enviado';
  delete from public.pos_items where order_id = p_order and status = 'pendiente';
  update public.pos_orders set status = 'anulada', void_reason = why, closed_by = p_emp, closed_at = now(),
    session_id = (select id from public.pos_sessions where status = 'abierta')
  where id = p_order and status = 'abierta';
  if not found then raise exception 'El pedido ya está cerrado'; end if;
  insert into public.pos_log (employee_id, action, order_id, detail)
  values (p_emp, 'anular_pedido', p_order, jsonb_build_object('motivo', why, 'platos_enviados', sent, 'platos_sin_enviar', pend)
          || case when jsonb_array_length(dev) > 0 then jsonb_build_object('devolucion', dev) else '{}'::jsonb end);
end $$;

-- Salidas de caja de un turno, con el monto en positivo y en su moneda. Las anuladas (auditoría del 30/11, K8) salen con el monto
-- que tenían y quién, cuándo y por qué se anularon (ya no cuentan en lo esperado).
create or replace function public.pos_salidas(p_session bigint) returns jsonb
language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'method', p.method,
           'amount', case when p.anulada is not null then (p.anulada ->> 'monto')::numeric else -p.amount end,
           'reason', p.cash_out_reason, 'by', public.pos_emp_name(p.created_by), 'at', p.created_at, 'adelanto', p.tab_employee_id is not null,
           'anulada', case when p.anulada is not null then jsonb_build_object('motivo', p.anulada ->> 'motivo',
                             'por', public.pos_emp_name((p.anulada ->> 'por')::bigint), 'at', p.anulada ->> 'at') end)
         order by p.created_at), '[]'::jsonb)
  from public.pos_payments p where p.session_id = p_session and p.cash_out_reason <> ''
$$;

-- Todo el arqueo de un turno, sin filtrar: solo lo usan otras funciones (pos_cash_summary, la vista previa y el cierre).
create or replace function public.pos_cash_summary_core(p_session bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s record; r jsonb;
begin
  select * into s from public.pos_sessions where id = p_session;
  if s.id is null then return null; end if;
  select jsonb_build_object(
    'id', s.id, 'status', s.status, 'opened_at', s.opened_at, 'closed_at', s.closed_at,
    'blind_at', s.blind_at, 'blind_by', public.pos_emp_name(s.blind_by), 'blind_count', s.blind_count,
    'opened_by', public.pos_emp_name(s.opened_by), 'opening_usd', s.opening_usd, 'opening_bs', s.opening_bs,
    'methods', (select coalesce(jsonb_object_agg(m.method, jsonb_build_object('currency', m.currency, 'amount', m.amount, 'amount_ref', m.amount_ref)), '{}'::jsonb)
                from (select method, min(currency) currency, sum(amount) amount, sum(amount_ref) amount_ref
                      from public.pos_payments where session_id = s.id group by method) m),
    'orders', (select count(*) from public.pos_orders where session_id = s.id and status = 'cobrada' and not premio),
    'sales', (select coalesce(sum(t.subtotal - t.discount), 0) from public.pos_orders o, public.pos_totals(o.id) t where o.session_id = s.id and o.status = 'cobrada'),
    'service', (select coalesce(sum(t.service), 0) from public.pos_orders o, public.pos_totals(o.id) t where o.session_id = s.id and o.status = 'cobrada'),
    'delivery', (select coalesce(sum(t.delivery), 0) from public.pos_orders o, public.pos_totals(o.id) t where o.session_id = s.id and o.status = 'cobrada'),
    -- Lo que de verdad se descontó (D10): el descuento aplicado, que no pasa del subtotal
    'discounts', (select coalesce(jsonb_agg(jsonb_build_object('order', public.pos_order_label(o.id), 'amount', t.discount, 'reason', o.discount_reason,
                    'by', public.pos_emp_name(o.discount_by))), '[]'::jsonb)
                  from public.pos_orders o cross join lateral public.pos_totals(o.id) t where o.session_id = s.id and t.discount > 0 and o.status = 'cobrada'),
    'voids', (select coalesce(jsonb_agg(jsonb_build_object('order', public.pos_order_label(i.order_id), 'item', i.name ||
                case when i.variant <> '' then ' ' || i.variant else '' end, 'qty', i.qty, 'amount', i.qty * i.unit_price,
                'reason', i.void_reason, 'by', public.pos_emp_name(i.voided_by), 'at', i.voided_at) order by i.voided_at), '[]'::jsonb)
              from public.pos_items i where i.status = 'anulado' and i.voided_at >= s.opened_at and i.voided_at <= coalesce(s.closed_at, now())),
    -- Los que traban el cierre (con platos o pagos); con la caja de un turno anterior, los de hoy no (K4)
    'open_orders', public.pos_abiertos_turno(s.id),
    'vieja', public.pos_caja_vieja(s.opened_at),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('method', p.method, 'amount', p.amount, 'ref', p.reference, 'at', p.created_at,
                   'label', coalesce(public.pos_order_label(p.order_id), case when p.cash_out_reason <> '' then case when p.anulada is not null then 'Salida anulada: ' else 'Salida: ' end || p.cash_out_reason
                            when p.tab_employee_id is not null then 'Abono de ' || public.pos_emp_name(p.tab_employee_id) else '' end),
                   'by', public.pos_emp_name(p.created_by)) order by p.created_at), '[]'::jsonb)
                 from public.pos_payments p where p.session_id = s.id and p.method <> 'cuenta'),
    -- Salidas: las anuladas (K8) salen con su monto de antes y quién, cuándo y por qué se anularon
    'outs', public.pos_salidas(s.id),
    'sellos', (select count(*) from public.pos_orders where session_id = s.id and status = 'cobrada' and sello),
    -- Cobros sin datos del cliente (K9)
    'sin_datos', (select count(*) from public.pos_orders where session_id = s.id and status = 'cobrada' and sin_datos <> ''),
    'canjes', (select jsonb_build_object('cuentas', count(distinct i.order_id), 'valor', coalesce(round(sum(i.qty * (i.canje ->> 'precio')::numeric), 2), 0))
               from public.pos_items i join public.pos_orders o on o.id = i.order_id
               where o.session_id = s.id and o.status = 'cobrada' and i.canje is not null and i.status <> 'anulado'),
    -- Premios de las misiones que salieron en este turno (quién, qué y lo que vale en la carta)
    'premios', (select coalesce(jsonb_agg(jsonb_build_object('quien', public.pos_emp_name(i.created_by),
                  'premio', i.name || case when i.variant <> '' then ' ' || i.variant else '' end, 'qty', i.qty,
                  'valor', round(i.qty * coalesce(i.list_price, 0), 2), 'at', o.closed_at) order by o.closed_at, i.id), '[]'::jsonb)
                from public.pos_items i join public.pos_orders o on o.id = i.order_id
                where o.session_id = s.id and o.status = 'cobrada' and o.premio and i.status <> 'anulado'),
    'expected', s.expected, 'counted', s.counted, 'notes', s.notes
  ) into r;
  return r;
end $$;

-- Rehace las ventas de un día en la gestión (Ventas e Inventario) a partir de los pedidos cobrados. El día es el del turno
-- (auditoría del 3/12, D6): lo cobrado antes de las 6 a. m. cuenta para el día anterior, como en el cierre.
-- Un día cargado a mano en Gestión (o por n8n) no se pisa (revisión del 25/11: uno cargado de noche con la fecha de
-- mañana se borraba con el cierre siguiente): queda como está, con una nota de lo que cobró la caja ese día. Si se
-- borra en Gestión, vuelve lo de la caja (disparador daily_sales_caja, abajo). Un día sin pedidos cobrados no queda con
-- ventas en 0: se quita la fila de la caja (por ejemplo, el día del calendario al que antes iba lo de pasada la medianoche).
-- p_inventario = false: no rehace el consumo de inventario del día (lo usa pos_dia_turno_rehacer con los días de antes).
drop function if exists public.pos_sync_day(date);

create or replace function public.pos_sync_day(p_date date, p_inventario boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare caja numeric; t0 timestamptz := public.pos_turno_desde(p_date); t1 timestamptz := public.pos_turno_desde(p_date + 1);
begin
  if exists (select 1 from public.daily_sales where sale_date = p_date and source <> 'pos') then
    select coalesce(sum(t.subtotal - t.discount + t.delivery), 0) into caja from public.pos_orders o, public.pos_totals(o.id) t
    where o.status = 'cobrada' and o.closed_at >= t0 and o.closed_at < t1;
    update public.daily_sales set notes = left(trim(regexp_replace(notes, '\s*\[Caja: [^]]*\]', '', 'g') || ' [Caja: también cobró Ref ' ||
      replace(round(caja, 2)::text, '.', ',') || ' este día y no se sumó. Si este día era de la caja, bórralo y vuelve lo de la caja]'), 500)
    where sale_date = p_date;
    return;
  end if;
  if not exists (select 1 from public.pos_orders o where o.status = 'cobrada' and o.closed_at >= t0 and o.closed_at < t1) then
    delete from public.daily_sales where sale_date = p_date and source = 'pos';   -- sus platos (sales_items) se van con ella
    if coalesce(p_inventario, true) then perform public.inv_sales_consumption(p_date); end if;
    return;
  end if;
  insert into public.daily_sales (sale_date, total, service_amount, by_method, tickets, source, notes, updated_at)
  select p_date,
    coalesce(sum(t.subtotal - t.discount + t.delivery), 0), coalesce(sum(t.service), 0),
    coalesce((select jsonb_object_agg(k, v) from (
      select case p.method when 'punto_debito' then 'debito' when 'punto_credito' then 'credito' when 'pago_movil' then 'pago_movil'
                           when 'efectivo_usd' then 'efectivo' when 'efectivo_bs' then 'efectivo' when 'yummy' then 'yummy' else 'otros' end k, round(sum(p.amount_ref), 2) v
      from public.pos_payments p join public.pos_orders o2 on o2.id = p.order_id
      where o2.status = 'cobrada' and o2.closed_at >= t0 and o2.closed_at < t1 group by 1) m), '{}'::jsonb),
    count(*) filter (where not o.premio), 'pos', 'Sistema de ventas propio', now()
  from public.pos_orders o, public.pos_totals(o.id) t
  where o.status = 'cobrada' and o.closed_at >= t0 and o.closed_at < t1
  on conflict (sale_date) do update set total = excluded.total, service_amount = excluded.service_amount, by_method = excluded.by_method,
    tickets = excluded.tickets, source = excluded.source, notes = excluded.notes, updated_at = now();
  delete from public.sales_items where sale_date = p_date;
  insert into public.sales_items (sale_date, dish_id, dish_name, variant, qty, amount)
  select p_date, i.dish_id, i.name, i.variant, sum(i.qty), sum(i.qty * i.unit_price)
  from public.pos_items i join public.pos_orders o on o.id = i.order_id
  where o.status = 'cobrada' and i.status <> 'anulado' and o.closed_at >= t0 and o.closed_at < t1
  group by i.dish_id, i.name, i.variant;
  -- la versión interna: el cierre se hace desde la cuenta «sala», «cajero» o la del dueño (con PIN de cajera)
  if coalesce(p_inventario, true) then perform public.inv_sales_consumption(p_date); end if;
end $$;

-- Borrar en Gestión un día cargado a mano que también tiene pedidos cobrados en la caja: vuelve lo de la caja
create or replace function public.daily_sales_caja() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.source <> 'pos' and exists (select 1 from public.pos_orders o where o.status = 'cobrada'
       and o.closed_at >= public.pos_turno_desde(old.sale_date) and o.closed_at < public.pos_turno_desde(old.sale_date + 1)) then
    perform public.pos_sync_day(old.sale_date);
  end if;
  return null;
end $$;

create or replace function public.pos_session_report(p_session bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  with s as (select * from public.pos_sessions where id = p_session),
  -- «Hoy» y «el mes» son los del turno (el día del turno en que se abrió) hasta su cierre: cerrar a las 00:15 del 01/12 cuenta
  -- noviembre (revisión del 25/11; con el día del turno de todas partes, auditoría del 3/12, D6)
  dd as (select d1, greatest(d1, d2) d2 from (select public.pos_dia_turno(opened_at) d1, public.pos_dia_turno(coalesce(closed_at, now())) d2 from s) x),
  o as (select o.*, t.subtotal, t.discount as disc, t.service, t.delivery, t.total from public.pos_orders o, public.pos_totals(o.id) t
        where o.session_id = p_session),
  it as (select i.*, o.status as ostatus, o.premio as opremio from public.pos_items i join o on o.id = i.order_id)
  select jsonb_build_object(
    'session', (select jsonb_build_object('id', s.id, 'opened_at', s.opened_at, 'closed_at', s.closed_at, 'opened_by', public.pos_emp_name(s.opened_by),
                 'closed_by', public.pos_emp_name(s.closed_by), 'opening_usd', s.opening_usd, 'opening_bs', s.opening_bs,
                 'expected', s.expected, 'counted', s.counted, 'notes', s.notes,
                 'blind_count', s.blind_count, 'blind_at', s.blind_at, 'blind_by', public.pos_emp_name(s.blind_by), 'blind_expected', s.blind_expected) from s),
    'rate', public.pos_rate(),
    'totals', (select jsonb_build_object('orders', count(*) filter (where status = 'cobrada' and not premio), 'cancelled', count(*) filter (where status = 'anulada'),
                 'sales', coalesce(sum(subtotal - disc) filter (where status = 'cobrada'), 0), 'discounts', coalesce(sum(disc) filter (where status = 'cobrada'), 0),
                 'service', coalesce(sum(service) filter (where status = 'cobrada'), 0), 'delivery', coalesce(sum(delivery) filter (where status = 'cobrada'), 0),
                 'total', coalesce(sum(total) filter (where status = 'cobrada'), 0),
                 'sin_datos', count(*) filter (where status = 'cobrada' and sin_datos <> '')) from o),
    -- Cobros a clientes que no quisieron dar sus datos (auditoría del 30/11, K9): cuál, por qué y quién cobró
    'sin_datos', (select coalesce(jsonb_agg(jsonb_build_object('order', public.pos_order_label(o.id), 'reason', o.sin_datos, 'total', o.total,
                    'by', public.pos_emp_name(o.closed_by), 'at', o.closed_at) order by o.closed_at), '[]'::jsonb)
                  from o where o.status = 'cobrada' and o.sin_datos <> ''),
    'methods', (select coalesce(jsonb_agg(jsonb_build_object('method', method, 'currency', currency, 'amount', amount, 'amount_ref', amount_ref, 'count', n) order by amount_ref desc), '[]'::jsonb)
                from (select method, min(currency) currency, sum(amount) amount, sum(amount_ref) amount_ref, count(*) n from public.pos_payments where session_id = p_session group by method) m),
    'by_kind', (select coalesce(jsonb_agg(jsonb_build_object('kind', k, 'orders', n, 'total', tt) order by tt desc), '[]'::jsonb)
                from (select case when o.kind = 'mesa' then coalesce(t.area, 'Mesa') when o.kind = 'delivery' then case when o.channel = 'yummy' then 'Yummy' else 'Delivery' end else 'Para llevar' end k, count(*) n, sum(o.total) tt
                      from o left join public.pos_tables t on t.id = o.table_id where o.status = 'cobrada' and not o.premio group by 1) x),
    'dishes', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'variant', variant, 'qty', q, 'amount', a) order by a desc), '[]'::jsonb)
               from (select name, variant, sum(qty) q, sum(qty * unit_price) a from it where status <> 'anulado' and ostatus = 'cobrada' and not opremio group by name, variant) x),
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('name', n, 'orders', c, 'total', tt) order by tt desc), '[]'::jsonb)
              from (select public.pos_emp_name(opened_by) n, count(*) c, sum(total) tt from o where status = 'cobrada' and not premio group by opened_by) x),
    'hours', (select coalesce(jsonb_agg(jsonb_build_object('hour', h, 'orders', c, 'total', tt) order by h), '[]'::jsonb)
              from (select extract(hour from closed_at at time zone 'America/Caracas')::int h, count(*) c, sum(total) tt from o where status = 'cobrada' and not premio group by 1) x),
    'orders', (select coalesce(jsonb_agg(jsonb_build_object('label', public.pos_order_label(o.id), 'status', o.status, 'opened_at', o.opened_at, 'closed_at', o.closed_at,
                 'waiter', public.pos_emp_name(o.opened_by), 'cashier', public.pos_emp_name(o.closed_by), 'total', o.total, 'service', o.service,
                 'client', (select c.name || coalesce(' (' || c.doc_id || ')', '') from public.customers c where c.id = o.customer_id),
                 'discount', o.disc, 'delivery', o.delivery, 'void_reason', o.void_reason,
                 'items', (select string_agg(trim_scale(i.qty)::text || ' ' || i.name || case when i.variant <> '' then ' ' || i.variant else '' end ||
                            case when i.status = 'anulado' then ' (anulado)' else '' end, ', ' order by i.id) from it i where i.order_id = o.id),
                 'payments', (select string_agg(p.method || ' ' || p.amount || case when p.is_tip then ' (propina)' else '' end ||
                               case when p.tab_employee_id is not null then ' (' || public.pos_emp_name(p.tab_employee_id) || ')' else '' end ||
                               case when p.reference not in ('', 'vuelto') then ' #' || p.reference
                               when p.reference = 'vuelto' then ' (vuelto)' else '' end ||
                               case when p.verified_how like 'manual%' and p.incoming_id is null then ' (confirmado a mano)' else '' end,
                               ', ' order by p.id) from public.pos_payments p where p.order_id = o.id)
               ) order by o.closed_at), '[]'::jsonb) from o where not o.premio),
    'premios', (select coalesce(jsonb_agg(jsonb_build_object('quien', public.pos_emp_name(i.created_by),
                  'premio', i.name || case when i.variant <> '' then ' ' || i.variant else '' end, 'qty', i.qty,
                  'valor', round(i.qty * coalesce(i.list_price, 0), 2), 'at', o.closed_at) order by o.closed_at, i.id), '[]'::jsonb)
                from it i join o on o.id = i.order_id where o.premio and o.status = 'cobrada' and i.status <> 'anulado'),
    'voids', (select coalesce(jsonb_agg(jsonb_build_object('order', public.pos_order_label(i.order_id), 'item', i.name || case when i.variant <> '' then ' ' || i.variant else '' end,
                'qty', i.qty, 'amount', i.qty * i.unit_price, 'reason', i.void_reason, 'by', public.pos_emp_name(i.voided_by), 'at', i.voided_at) order by i.voided_at), '[]'::jsonb)
              from public.pos_items i, s where i.status = 'anulado' and i.voided_at between s.opened_at and coalesce(s.closed_at, now())),
    'discounts', (select coalesce(jsonb_agg(jsonb_build_object('order', public.pos_order_label(id), 'amount', disc, 'reason', discount_reason, 'by', public.pos_emp_name(discount_by))), '[]'::jsonb)
                  from o where disc > 0 and status = 'cobrada'),
    -- Canjes de la tarjeta de puntos (dueño, 29/11): qué se regaló, cuánto valía, a qué cliente y quién lo hizo
    'canjes', (select coalesce(jsonb_agg(jsonb_build_object('order', public.pos_order_label(c.order_id), 'premio', c.premio, 'valor', c.valor,
                 'client', (select cu.name || coalesce(' (' || cu.doc_id || ')', '') from o join public.customers cu on cu.id = o.customer_id where o.id = c.order_id),
                 'by', public.pos_emp_name(l.employee_id), 'at', coalesce(l.at, c.closed_at)) order by coalesce(l.at, c.closed_at)), '[]'::jsonb)
               from (select i.order_id, min(o.closed_at) closed_at, round(sum(i.qty * (i.canje ->> 'precio')::numeric), 2) valor,
                            string_agg(trim_scale(i.qty)::text || ' ' || i.name || case when i.variant <> '' then ' ' || i.variant else '' end, ', ' order by i.id) premio
                     from it i join o on o.id = i.order_id where i.canje is not null and i.status <> 'anulado' and o.status = 'cobrada' group by i.order_id) c
               left join lateral (select x.employee_id, x.at from public.pos_log x where x.action = 'canje_tarjeta' and x.order_id = c.order_id
                                  order by x.at desc, x.id desc limit 1) l on true),
    'cancelled', (select coalesce(jsonb_agg(jsonb_build_object('order', public.pos_order_label(id), 'reason', void_reason, 'by', public.pos_emp_name(closed_by))), '[]'::jsonb)
                  from o where status = 'anulada'),
    'cashiers', (select coalesce(jsonb_agg(jsonb_build_object('name', n, 'method', m, 'count', c, 'amount', a, 'amount_ref', ar) order by n, ar desc), '[]'::jsonb)
                 from (select public.pos_emp_name(p.created_by) n, p.method m, count(*) filter (where p.amount > 0) c, sum(p.amount) a, sum(p.amount_ref) ar
                       from public.pos_payments p where p.session_id = p_session group by 1, 2) x),
    'off_caja', (select coalesce(jsonb_agg(jsonb_build_object('order', public.pos_order_label(p.order_id), 'by', public.pos_emp_name(p.created_by), 'device', p.device,
                   'method', p.method, 'amount', p.amount, 'amount_ref', p.amount_ref, 'at', p.created_at) order by p.created_at), '[]'::jsonb)
                 from public.pos_payments p where p.session_id = p_session and p.device <> 'Caja' and p.amount > 0),
    'tips', (select coalesce(sum(amount_ref), 0) from public.pos_payments where session_id = p_session and is_tip),
    -- Lo vendido por Yummy en el mes del turno (cada mes arranca de cero)
    'yummy_mes', (select jsonb_build_object('ref', coalesce(round(sum(p.amount_ref), 2), 0), 'pedidos', count(distinct p.order_id))
                  from public.pos_payments p join public.pos_orders yo on yo.id = p.order_id, dd
                  where p.method = 'yummy' and yo.status = 'cobrada'
                    and yo.closed_at >= public.pos_turno_desde(date_trunc('month', dd.d1)::date) and yo.closed_at < public.pos_turno_desde(dd.d2 + 1)),
    'outs', public.pos_salidas(p_session),
    'unverified', (select coalesce(jsonb_agg(jsonb_build_object('label', coalesce(public.pos_order_label(p.order_id), 'Abono'), 'method', p.method,
                     'amount', p.amount, 'reference', p.reference, 'by', public.pos_emp_name(p.created_by), 'at', p.created_at) order by p.created_at), '[]'::jsonb)
                   from public.pos_payments p where p.session_id = p_session and p.method in ('binance', 'paypal') and p.amount > 0 and p.verified_at is null),
    -- Confirmados a mano y sin el pago en la plataforma (dueño, 29/11): salen en cada cierre mientras se siguen buscando (4 días)
    'manual', (select coalesce(jsonb_agg(jsonb_build_object('label', coalesce(public.pos_order_label(p.order_id), 'Abono'), 'method', p.method,
                 'amount', p.amount, 'reference', p.reference, 'by', public.pos_emp_name(p.created_by), 'at', p.created_at,
                 'how', p.verified_how, 'verified_at', p.verified_at) order by p.created_at), '[]'::jsonb)
               from public.pos_payments p, s where p.method in ('binance', 'paypal') and p.amount > 0 and p.incoming_id is null
                 and p.verified_how like 'manual%' and p.created_at <= coalesce(s.closed_at, now())
                 and p.created_at > coalesce(s.closed_at, now()) - interval '4 days'),
    'tabs', (select coalesce(jsonb_agg(jsonb_build_object('name', public.pos_emp_name(m.employee_id), 'kind', m.kind, 'amount', m.amount_ref,
               'note', m.note, 'balance', public.pos_tab_balance(m.employee_id)) order by m.created_at), '[]'::jsonb)
             from public.pos_tab_moves m, s where m.kind in ('consumo', 'abono') and m.created_at between s.opened_at and coalesce(s.closed_at, now())),
    'tops', (select jsonb_build_object(
               'day', public.pos_ranking(d1, d2), 'week', public.pos_ranking(date_trunc('week', d1)::date, d2), 'month', public.pos_ranking(date_trunc('month', d1)::date, d2))
             from dd),
    'sinred', (select public.pos_sinred_resumen(s.opened_at, coalesce(s.closed_at, now())) from s)
  )
$$;

-- p_counted: {"efectivo_usd": 120, "efectivo_bs": 3500, "pago_movil": 15000, "punto_debito": 8000, ...} (en su moneda)
-- Conteo obligatorio (aprobado por Edgar el 3/12): no se cierra sin contar efectivo $, efectivo Bs, punto débito y pago móvil
-- (0 vale, vacío no). El mensaje dice cuáles faltan. Antes la tablet preguntaba «¿Seguir así?» y se cerraba sin contarlos.
create or replace function public.pos_cash_close(p_emp bigint, p_pin text, p_counted jsonb, p_notes text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare s record; sm jsonb; exp jsonb; body text; d date; k text; rcp text; d1 date; d2 date; falta text[];
  names jsonb := '{"efectivo_usd":"Efectivo $","zelle":"Zelle","binance":"Binance","paypal":"PayPal","efectivo_bs":"Efectivo Bs",
                   "pago_movil":"Pago movil","punto_debito":"Punto debito","punto_credito":"Punto credito","cuenta":"A cuenta","yummy":"Yummy (por cobrar)"}';
begin
  perform public.pos_auth_charge(p_emp, p_pin);
  select * into s from public.pos_sessions where status = 'abierta' for update;
  if s.id is null then raise exception 'La caja no está abierta'; end if;
  -- «Hoy», la semana y el mes de «Mejores vendedores» son los del turno, aunque se cierre después de medianoche
  d1 := public.pos_dia_turno(s.opened_at); d2 := greatest(d1, public.pos_dia_turno(now()));
  if p_counted is not null and jsonb_typeof(p_counted) <> 'object' then raise exception 'El conteo no es válido'; end if;
  if exists (select 1 from jsonb_each(coalesce(p_counted, '{}'::jsonb)) e
             where e.key not like '\_%' and (jsonb_typeof(e.value) not in ('number', 'null')
                   or (jsonb_typeof(e.value) = 'number' and not public.pos_num_ok((e.value #>> '{}')::numeric, 1e12)))) then
    raise exception 'El conteo tiene un monto que no es válido';
  end if;
  select array_agg(n order by o) into falta
  from (values (1, 'efectivo_usd', 'Efectivo $'), (2, 'efectivo_bs', 'Efectivo Bs'), (3, 'punto_debito', 'Punto débito'), (4, 'pago_movil', 'Pago móvil')) m(o, k, n)
  where jsonb_typeof(coalesce(p_counted, '{}'::jsonb) -> m.k) is distinct from 'number';
  if falta is not null then
    raise exception 'Para cerrar falta contar: %. Escribe lo contado en cada uno (0 si no hay nada)',
      case when cardinality(falta) = 1 then falta[1] else array_to_string(falta[1:cardinality(falta) - 1], ', ') || ' y ' || falta[cardinality(falta)] end;
  end if;
  -- Mesas abiertas por error (sin platos ni pagos) se borran; si la caja es de un turno anterior, las de hoy no (K4: las están usando)
  delete from public.pos_orders o where o.status = 'abierta' and not exists (select 1 from public.pos_items i where i.order_id = o.id)
    and not exists (select 1 from public.pos_payments p where p.order_id = o.id)
    and not (public.pos_caja_vieja(s.opened_at) and public.pos_dia_turno(o.opened_at) > public.pos_dia_turno(s.opened_at));
  if public.pos_abiertos_turno(s.id) > 0 then raise exception 'Hay mesas abiertas: cóbralas o anúlalas antes de cerrar'; end if;
  perform public.pos_cash_blind_save(s.id, p_emp, p_counted);   -- sin «Revisar» antes (página vieja): el conteo del cierre es el primero
  sm := public.pos_cash_summary_core(s.id);
  -- esperado por método, en su moneda (el efectivo incluye el fondo inicial)
  select jsonb_object_agg(m, round(coalesce((sm -> 'methods' -> m ->> 'amount')::numeric, 0)
           + case m when 'efectivo_usd' then s.opening_usd when 'efectivo_bs' then s.opening_bs else 0 end, 2))
    into exp from jsonb_object_keys(names) m;
  update public.pos_sessions set status = 'cerrada', closed_at = now(), closed_by = p_emp, expected = exp,
    counted = (coalesce(p_counted, '{}'::jsonb) - '_inv') || jsonb_build_object('_inv',
               public.pos_inv_close(p_counted -> '_inv', p_emp::text, true)),
    notes = coalesce(p_notes, '') where id = s.id;
  body := '^CIERRE DE CAJA' || E'\n' || 'Apertura: ' || to_char(s.opened_at at time zone 'America/Caracas', 'DD/MM HH24:MI') ||
    ' ' || coalesce(public.pos_emp_name(s.opened_by), '') || E'\nCierre:   ' || public.pos_now_txt() || ' ' || coalesce(public.pos_emp_name(p_emp), '') ||
    E'\n=\n' || public.pos_line('Pedidos cobrados', (sm ->> 'orders')) || E'\n' ||
    public.pos_line('Ventas (con IVA)', 'Ref ' || public.pos_money((sm ->> 'sales')::numeric)) || E'\n' ||
    public.pos_line('Servicio', 'Ref ' || public.pos_money((sm ->> 'service')::numeric)) || E'\n' ||
    public.pos_line('Delivery', 'Ref ' || public.pos_money((sm ->> 'delivery')::numeric)) || E'\n' ||
    case when coalesce((sm ->> 'sin_datos')::int, 0) > 0 then public.pos_line('Sin datos del cliente', sm ->> 'sin_datos') || E'\n' else '' end || '=' || E'\n' ||
    public.pos_line('Metodo', 'Esperado / Contado') || E'\n';
  foreach k in array array['efectivo_usd', 'efectivo_bs', 'pago_movil', 'punto_debito', 'punto_credito', 'zelle', 'binance', 'paypal'] loop
    if coalesce((exp ->> k)::numeric, 0) = 0 and not (coalesce(p_counted, '{}'::jsonb) ? k) then continue; end if;
    body := body || public.pos_line(names ->> k || case when k in ('efectivo_bs', 'pago_movil', 'punto_debito', 'punto_credito') then ' (Bs)' else ' ($)' end,
      public.pos_money((exp ->> k)::numeric) || ' / ' || case when p_counted ? k then public.pos_money((p_counted ->> k)::numeric) else 'sin contar' end) ||
      case when p_counted ? k and abs((p_counted ->> k)::numeric - (exp ->> k)::numeric) >= 0.01
           then E'\n' || public.pos_line('  Diferencia', public.pos_money((p_counted ->> k)::numeric - (exp ->> k)::numeric)) else '' end || E'\n';
  end loop;
  if coalesce((exp ->> 'yummy')::numeric, 0) > 0 then
    body := body || public.pos_line('Yummy (por cobrar)', 'Ref ' || public.pos_money((exp ->> 'yummy')::numeric)) || E'\n';
  end if;
  body := body || '=' || E'\n^ANULACIONES' || E'\n' ||
    coalesce((select string_agg(public.pos_line(trim_scale((v ->> 'qty')::numeric)::text || ' ' || (v ->> 'item'), 'Ref ' || public.pos_money((v ->> 'amount')::numeric)) ||
              E'\n  ' || (v ->> 'order') || ' - ' || coalesce(v ->> 'by', '') || E'\n  Motivo: ' || (v ->> 'reason'), E'\n')
              from jsonb_array_elements(sm -> 'voids') v), 'Ninguna') ||
    E'\n=\n^DESCUENTOS\n' ||
    coalesce((select string_agg(public.pos_line(v ->> 'order', 'Ref ' || public.pos_money((v ->> 'amount')::numeric)) ||
              E'\n  ' || coalesce(v ->> 'by', '') || ' - Motivo: ' || (v ->> 'reason'), E'\n')
              from jsonb_array_elements(sm -> 'discounts') v), 'Ninguno') ||
    case when jsonb_array_length(coalesce(sm -> 'premios', '[]'::jsonb)) > 0 then E'\n=\n^PREMIOS DE MISIONES\n' ||
      (select string_agg(public.pos_line(trim_scale((v ->> 'qty')::numeric)::text || ' ' || (v ->> 'premio'), 'Ref ' || public.pos_money((v ->> 'valor')::numeric)) ||
              E'\n  ' || coalesce(v ->> 'quien', ''), E'\n') from jsonb_array_elements(sm -> 'premios') v) else '' end ||
    case when coalesce(p_notes, '') <> '' then E'\n=\nNotas: ' || p_notes else '' end || E'\n=';
  -- Mejores vendedores (día, semana y mes del turno)
  body := body || E'\n^MEJORES VENDEDORES\n' ||
    coalesce((select string_agg(case r.n when 1 then '1. ' when 2 then '2. ' else '3. ' end || public.pos_line(r.v ->> 'name', 'Ref ' || public.pos_money((r.v ->> 'sales')::numeric), 45), E'\n' order by r.n)
              from (select v, row_number() over () n from jsonb_array_elements(public.pos_ranking(d1, d2)) v limit 3) r), 'Sin ventas hoy') ||
    E'\n' || public.pos_line('Lider de la semana', coalesce((public.pos_ranking(date_trunc('week', d1)::date, d2) -> 0 ->> 'name') || ' Ref ' || public.pos_money((public.pos_ranking(date_trunc('week', d1)::date, d2) -> 0 ->> 'sales')::numeric), '-')) ||
    E'\n' || public.pos_line('Lider del mes', coalesce((public.pos_ranking(date_trunc('month', d1)::date, d2) -> 0 ->> 'name') || ' Ref ' || public.pos_money((public.pos_ranking(date_trunc('month', d1)::date, d2) -> 0 ->> 'sales')::numeric), '-')) || E'\n=';
  insert into public.pos_log (employee_id, action, detail) values (p_emp, 'cerrar_caja', jsonb_build_object('sesion', s.id));
  select trim(report_emails) into rcp from public.gestion_settings limit 1;
  if coalesce(rcp, '') <> '' then
    -- Sin papel: el reporte completo va al correo (la cajera lo revisó en pantalla antes de cerrar)
    insert into public.pos_reports (session_id, recipients, data) values (s.id, rcp, public.pos_session_report(s.id));
  else
    perform public.pos_print('caja', body);  -- sin correos configurados: se imprime como antes
  end if;
  -- Las ventas de los días (del turno, D6) de sus pedidos
  for d in select distinct public.pos_dia_turno(closed_at) from public.pos_orders where session_id = s.id and status = 'cobrada' loop
    perform public.pos_sync_day(d);
  end loop;
  return public.pos_cash_summary(s.id);
end $$;

-- Diferencias de un cierre por método (contado − esperado), en su moneda y en Ref (los métodos en bolívares a la tasa del día del
-- cierre), en el orden de la caja. Un cierre no cuadra si la suma pasa del límite o si un solo método pasa del límite (auditoría
-- del 30/11, K5: un faltante en efectivo tapado con bolívares de más en pago móvil): la misma regla para la alerta del cierre, los
-- indicadores de Gestión › Inicio y el correo del lunes (auditoría del 3/12, D7).
create or replace function public.pos_cierre_difs(p_session bigint)
returns table (metodo text, orden int, bs boolean, dif numeric, ref numeric)
language sql stable security definer set search_path = public as $$
  select k, coalesce(array_position(array['efectivo_usd', 'efectivo_bs', 'pago_movil', 'punto_debito', 'punto_credito', 'zelle', 'binance', 'paypal'], k), 99),
         k in ('efectivo_bs', 'pago_movil', 'punto_debito', 'punto_credito'),
         (s.counted ->> k)::numeric - coalesce((s.expected ->> k)::numeric, 0),
         ((s.counted ->> k)::numeric - coalesce((s.expected ->> k)::numeric, 0))
           / case when k in ('efectivo_bs', 'pago_movil', 'punto_debito', 'punto_credito') then nullif(r.rt, 0) else 1 end
  from public.pos_sessions s
  cross join lateral (select coalesce((select x.eur from public.pos_rates x where x.rate_date <= (coalesce(s.closed_at, now()) at time zone 'America/Caracas')::date
                                       order by x.rate_date desc limit 1), public.pos_rate()) rt) r
  cross join lateral jsonb_object_keys(case when jsonb_typeof(s.counted) = 'object' then s.counted else '{}'::jsonb end) k
  where s.id = p_session and k not like '\_%' and jsonb_typeof(s.counted -> k) = 'number'
$$;

create or replace function public.pos_cierre_fuera(p_session bigint, p_lim numeric) returns boolean
language sql stable security definer set search_path = public as $$
  select abs(coalesce(round(sum(d.ref), 2), 0)) > coalesce(p_lim, 5) or coalesce(bool_or(abs(d.ref) > coalesce(p_lim, 5)), false)
  from public.pos_cierre_difs(p_session) d
$$;

revoke execute on function public.pos_cierre_difs(bigint), public.pos_cierre_fuera(bigint, numeric) from anon, public, authenticated;

drop function if exists public.pos_cash_out(bigint, text, text, numeric, text, text);

create or replace function public.pos_cash_out(p_emp bigint, p_pin text, p_method text, p_amount numeric, p_reason text, p_photo text default null,
                                               p_adelanto_de bigint default null)
returns void language plpgsql security definer set search_path = public as $$
declare sess bigint; sopen timestamptz; rt numeric; cur text; pid bigint;
begin
  perform public.pos_auth_charge(p_emp, p_pin);
  if coalesce(p_method, '') not in ('efectivo_usd', 'efectivo_bs') then raise exception 'Las salidas de caja son solo de efectivo'; end if;
  if coalesce(round(p_amount, 2), 0) <= 0 then raise exception 'Escribe el monto'; end if;
  if not public.pos_num_ok(p_amount) then raise exception 'Monto no válido'; end if;
  if p_adelanto_de is not null then
    if not exists (select 1 from public.employees where id = p_adelanto_de and active) then raise exception 'Elige a quién se le da el adelanto'; end if;
    p_reason := 'Adelanto de sueldo a ' || coalesce(public.pos_emp_name(p_adelanto_de), 'personal');
  end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Escribe el motivo (ej.: pago delivery semanal, compra de hielo)'; end if;
  select id, opened_at into sess, sopen from public.pos_sessions where status = 'abierta';
  if sess is null then raise exception 'La caja está cerrada'; end if;
  -- K4 (auditoría del 3/12, D4): con la caja de un turno anterior abierta, la salida de hoy no entra en ese turno (le bajaba lo
  -- esperado a un cierre que no era el suyo), igual que un cobro o un abono del personal
  if public.pos_caja_vieja(sopen) then
    raise exception 'La caja abierta es del turno del %: ciérrala con el conteo en «Caja» y abre la de hoy antes de registrar la salida',
      to_char(sopen at time zone 'America/Caracas', 'DD/MM');
  end if;
  rt := public.pos_rate();
  cur := case when p_method = 'efectivo_usd' then 'REF' else 'BS' end;
  if cur = 'BS' and rt is null then raise exception 'Falta la tasa del día'; end if;
  if p_photo is not null and not public.pos_factura_ok(p_photo) then raise exception 'La foto de la factura no es válida'; end if;
  insert into public.pos_payments (order_id, method, currency, amount, amount_ref, rate, reference, created_by, session_id, device, alert_seen, cash_out_reason, verified_at, verified_how,
                                   tab_employee_id)
  values (null, p_method, cur, -round(p_amount, 2), -round(case when cur = 'REF' then p_amount else p_amount / rt end, 2), case when cur = 'BS' then rt end,
          'salida', p_emp, sess, 'Caja', true, left(trim(p_reason), 80), now(), 'salida', p_adelanto_de)
  returning id into pid;
  if p_adelanto_de is not null then
    insert into public.pos_tab_moves (employee_id, kind, amount_ref, payment_id, note, created_by)
    values (p_adelanto_de, 'adelanto', round(case when cur = 'REF' then p_amount else p_amount / rt end, 2), pid,
            'Adelanto de sueldo en caja (' || case when cur = 'REF' then '$ ' else 'Bs ' end || public.pos_money(round(p_amount, 2)) || ')',
            coalesce(public.pos_emp_name(p_emp), ''));
  end if;
  if p_photo is not null then
    insert into public.pos_facturas (kind, path, payment_id, detail, created_by, session_id)
    values ('salida', p_photo, pid, jsonb_build_object('metodo', p_method, 'monto', round(p_amount, 2), 'motivo', left(trim(p_reason), 80)), p_emp, sess);
  end if;
  insert into public.pos_log (employee_id, action, detail) values (p_emp, 'salida_caja', jsonb_build_object('metodo', p_method, 'monto', p_amount, 'motivo', trim(p_reason), 'foto', p_photo is not null)
    || case when p_adelanto_de is not null then jsonb_build_object('adelanto_de', p_adelanto_de) else '{}'::jsonb end);
end $$;

-- Anular una salida de caja con motivo (auditoría del 30/11, K8): una salida mal escrita (moneda o monto) o repetida por un corte
-- de internet no tenía cómo corregirse. Solo las del turno abierto. Deja de contar en lo esperado (monto en 0); lo que era, quién
-- la anuló, cuándo y por qué queda en la salida y en el registro de la caja, y el correo del cierre la muestra tachada.
create or replace function public.pos_cash_out_void(p_emp bigint, p_pin text, p_payment bigint, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p record; why text := trim(coalesce(p_reason, '')); m record; no text;
begin
  perform public.pos_auth_charge(p_emp, p_pin);
  select * into p from public.pos_payments where id = p_payment for update;
  if p.id is null or p.cash_out_reason = '' then raise exception 'Eso no es una salida de caja'; end if;
  if p.anulada is not null then raise exception 'Esa salida ya está anulada'; end if;
  if not exists (select 1 from public.pos_sessions where id = p.session_id and status = 'abierta') then
    raise exception 'Solo se anulan salidas de la caja abierta';
  end if;
  if length(why) < 3 then raise exception 'Escribe el motivo (ej.: era en bolívares, se registró dos veces)'; end if;
  -- Un adelanto (D9) también se anula en la cuenta de la persona, con su motivo y otro movimiento que lo compensa (como en Gestión)
  for m in select * from public.pos_tab_moves where payment_id = p.id and kind = 'adelanto' and voided_at is null for update loop
    no := public.svc_tab_anulable(m.id);
    if no is not null then raise exception 'El adelanto ya no se puede anular desde la caja: %', no; end if;
    update public.pos_tab_moves set voided_at = now(), voided_by = coalesce(public.pos_emp_name(p_emp), 'caja'), void_reason = left(why, 160) where id = m.id;
    insert into public.pos_tab_moves (employee_id, kind, amount_ref, voids_id, note, created_by)
    values (m.employee_id, 'anulacion', -m.amount_ref, m.id, 'Anula: ' || left(why, 160), coalesce(public.pos_emp_name(p_emp), 'caja'));
  end loop;
  update public.pos_payments set amount = 0, amount_ref = 0,
    anulada = jsonb_build_object('monto', -p.amount, 'ref', -p.amount_ref, 'motivo', left(why, 120), 'por', p_emp, 'at', now())
  where id = p.id;
  insert into public.pos_log (employee_id, action, detail)
  values (p_emp, 'anular_salida', jsonb_build_object('salida', p.id, 'metodo', p.method, 'monto', -p.amount, 'motivo_salida', p.cash_out_reason,
                                                     'motivo', left(why, 120), 'registro', public.pos_emp_name(p.created_by)));
  return jsonb_build_object('id', p.id, 'method', p.method, 'amount', -p.amount);
end $$;

-- Empareja los pagos anotados a mano con lo que de verdad llegó: misma plataforma y monto, en dólares (USD, USDT o USDC), y la
-- referencia si se escribió; si no, el pago recibido más cercano en hora (12 h antes a 6 h después).
-- Auditoría del 3/12 (D8): primero los cobros cuya referencia coincide con un pago recibido (en cualquier orden) y después los
-- demás por monto y hora; un pago recibido cuya referencia está escrita en otro cobro pendiente nunca se le da a un cobro sin
-- esa referencia. Antes se recorría del cobro más viejo al más nuevo y un Binance de $10 sin referencia se quedaba con el pago
-- que traía la referencia de otro cobro de $10 (el bueno quedaba «sin confirmar»).
-- Una referencia cuenta con 4 caracteres o más (se puede escribir a medias: los últimos caracteres del número).
create or replace function public.pos_ref_coincide(p_ref text, p_tx text) returns boolean
language sql immutable set search_path = public as $$
  select length(trim(coalesce(p_ref, ''))) >= 4 and coalesce(p_tx, '') <> ''
     and (position(lower(trim(p_ref)) in lower(p_tx)) > 0 or position(lower(p_tx) in lower(trim(p_ref))) > 0)
$$;

revoke execute on function public.pos_ref_coincide(text, text) from anon, public, authenticated;

create or replace function public.pos_match_incoming() returns int
language plpgsql security definer set search_path = public as $$
declare p record; i record; n int := 0; paso int;
begin
  -- También lo confirmado a mano (dueño, 29/11): al aparecer el pago de verdad deja de salir como «confirmado a mano».
  for paso in 1 .. 2 loop   -- 1: los que coinciden por referencia · 2: los demás, por monto y hora
    for p in select * from public.pos_payments
             where method in ('binance', 'paypal') and amount > 0 and incoming_id is null and (verified_at is null or verified_how like 'manual%')
               and created_at > now() - interval '4 days' and (paso = 2 or length(trim(reference)) >= 4)
             order by created_at loop
      select x.* into i from public.pos_incoming x
      where x.source = p.method and x.payment_id is null and not x.ignored and abs(x.amount - p.amount) < 0.01
        and upper(trim(x.currency)) in ('USD', 'USDT', 'USDC')   -- solo dólares (revisión del 25/11: 55 DOGE comprobaba «Binance 55»)
        and x.received_at between p.created_at - interval '12 hours' and p.created_at + interval '6 hours'
        and (paso = 2 or public.pos_ref_coincide(p.reference, x.tx_id))
        -- El pago que trae la referencia de otro cobro pendiente es de ese cobro
        and (public.pos_ref_coincide(p.reference, x.tx_id) or not exists (
              select 1 from public.pos_payments q
              where q.id <> p.id and q.method = p.method and q.amount > 0 and q.incoming_id is null
                and (q.verified_at is null or q.verified_how like 'manual%') and q.created_at > now() - interval '4 days'
                and public.pos_ref_coincide(q.reference, x.tx_id)))
      order by public.pos_ref_coincide(p.reference, x.tx_id) desc, abs(extract(epoch from x.received_at - p.created_at))
      limit 1;
      if i.id is not null then
        update public.pos_incoming set payment_id = p.id where id = i.id;
        update public.pos_payments set incoming_id = i.id, verified_at = now(), verified_how = 'auto',
          reference = case when reference = '' then left(i.tx_id, 40) else reference end where id = p.id;
        n := n + 1;
      end if;
    end loop;
  end loop;
  return n;
end $$;

-- p_sign: -1 descuenta (venta), +1 devuelve (anulación)
-- La receta es la del tamaño vendido o, si no hay, la receta sin tamaño del plato. La de otro tamaño no se usa (auditoría
-- 3/12, P7; la misma regla que inv_sales_consumption): un tamaño sin receta no descuenta nada.
create or replace function public.inv_consume_item(p_item bigint, p_sign int) returns void
language plpgsql security definer set search_path = public as $$
declare it record; rv text; r record; q numeric; newstock numeric;
begin
  select i.* into it from public.pos_items i where i.id = p_item;
  if it.dish_id is null then return; end if;
  rv := coalesce((select ri.variant from public.recipe_items ri where ri.dish_id = it.dish_id and ri.variant = it.variant limit 1),
                 (select ri.variant from public.recipe_items ri where ri.dish_id = it.dish_id and ri.variant = '' limit 1));
  if rv is null then return; end if;
  for r in select g.*, ri.qty rq, ri.unit ru from public.recipe_items ri join public.ingredients g on g.id = ri.ingredient_id
           where ri.dish_id = it.dish_id and ri.variant = rv and g.zone = 'afuera' and g.inv_active
             and public.unit_family(ri.unit) = public.unit_family(g.buy_unit) loop
    q := round(it.qty * r.rq * public.unit_factor(r.ru) / public.unit_factor(r.buy_unit) / (1 - least(r.waste_pct, 89.99) / 100), 3);
    update public.ingredients set stock_qty = stock_qty + p_sign * q where id = r.id returning stock_qty into newstock;
    insert into public.inventory_movements (ingredient_id, kind, qty, unit, qty_stock, stock_after, cost, delta, reason, source)
    values (r.id, case when p_sign < 0 then 'consumo' else 'ajuste' end, q, r.buy_unit, q, newstock, round(q * r.buy_price / r.buy_qty, 2), p_sign * q,
            case when p_sign < 0 then 'Venta: ' else 'Anulado: ' end || it.name || ' · ' || public.pos_order_label(it.order_id), 'pos-item:' || it.id);
  end loop;
end $$;

-- ---------------------------------------------------------------- Resumen semanal (llega por correo cada lunes)
-- Semana de lunes a domingo (hora de Caracas). El delivery se le paga a una sola empresa cada lunes.
-- «Ventas» (el total, por día, por tipo, el ticket promedio y la semana anterior) es lo mismo que Ventas en Gestión y en los
-- indicadores: con IVA, sin el 10 % de servicio (es del personal: va aparte), con el delivery (auditoría del 3/12, D5).
create or replace function public.pos_week_report(p_from date) returns jsonb
language sql stable security definer set search_path = public as $$
  -- Los días son los del turno (D6): lo de pasada la medianoche del domingo es de esta semana
  with w as (select p_from d1, p_from + 6 d2, public.pos_turno_desde(p_from) t1, public.pos_turno_desde(p_from + 7) t2),
  o as (select o.*, t.subtotal - t.discount + t.delivery as total, t.service, t.discount disc, public.pos_dia_turno(o.closed_at) dia
        from public.pos_orders o cross join lateral public.pos_totals(o.id) t, w
        where o.status = 'cobrada' and not o.premio and o.closed_at >= w.t1 and o.closed_at < w.t2),
  pay as (select p.* from public.pos_payments p, w where p.created_at >= w.t1 and p.created_at < w.t2),
  ses as (select s.* from public.pos_sessions s, w where s.status = 'cerrada' and s.closed_at >= w.t1 and s.closed_at < w.t2)
  select jsonb_build_object(
    'kind', 'semanal', 'from', (select d1 from w), 'to', (select d2 from w),
    'totals', (select jsonb_build_object('orders', count(*), 'total', coalesce(sum(total), 0), 'service', coalesce(sum(service), 0),
                 'discounts', coalesce(sum(disc), 0), 'delivery', coalesce(sum(delivery_fee), 0),
                 'avg', case when count(*) > 0 then round(sum(total) / count(*), 2) else 0 end) from o),
    'prev_total', (select coalesce(sum(t.subtotal - t.discount + t.delivery), 0) from public.pos_orders x cross join lateral public.pos_totals(x.id) t, w
                   where x.status = 'cobrada' and x.closed_at >= public.pos_turno_desde(w.d1 - 7) and x.closed_at < w.t1),
    'cancelled', (select count(*) from public.pos_orders x, w where x.status = 'anulada'
                  and coalesce(x.closed_at, x.opened_at) >= w.t1 and coalesce(x.closed_at, x.opened_at) < w.t2),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', dia, 'orders', n, 'total', tot) order by dia), '[]'::jsonb)
             from (select dia, count(*) n, sum(total) tot from o group by dia) x),
    'by_kind', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'orders', n, 'total', tot) order by tot desc), '[]'::jsonb)
                from (select case when kind = 'delivery' and channel = 'yummy' then 'yummy' else kind end kind, count(*) n, sum(total) tot from o group by 1) x),
    -- Lo cobrado por método, ya sin los vueltos; las propinas y los abonos del personal van aparte (revisión del 25/11:
    -- un cobro de 15 con un billete de $20 contaba 20)
    'methods', (select coalesce(jsonb_agg(jsonb_build_object('method', method, 'count', n, 'amount', a, 'amount_ref', r) order by r desc), '[]'::jsonb)
                from (select method, count(*) filter (where amount > 0) n, sum(amount) a, sum(amount_ref) r from pay
                      where not is_tip and cash_out_reason = '' and not (order_id is null and tab_employee_id is not null) group by method) x),
    'abonos', (select jsonb_build_object('count', count(*), 'amount_ref', coalesce(sum(amount_ref), 0))
               from pay where order_id is null and tab_employee_id is not null and amount > 0),
    'delivery', (select jsonb_build_object('orders', count(*), 'fees', coalesce(sum(delivery_fee), 0)) from o where kind = 'delivery' and channel = 'propio' and delivery_fee > 0),
    'outs', (select coalesce(jsonb_agg(jsonb_build_object('at', created_at, 'method', method, 'amount', -amount, 'amount_ref', -amount_ref,
               'reason', cash_out_reason, 'by', public.pos_emp_name(created_by)) order by created_at), '[]'::jsonb)
             from pay where amount < 0 and cash_out_reason <> ''),
    'tips', (select coalesce(sum(amount_ref), 0) from pay where is_tip),
    'dishes', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'qty', q, 'amount', a) order by q desc, a desc), '[]'::jsonb)
               from (select i.name, sum(i.qty) q, round(sum(i.qty * i.unit_price), 2) a from public.pos_items i join o on o.id = i.order_id
                     where i.status <> 'anulado' group by i.name order by 2 desc, 3 desc limit 12) x),
    'voids', (select jsonb_build_object('count', count(*), 'amount', coalesce(round(sum(i.qty * i.unit_price), 2), 0))
              from public.pos_items i join public.pos_orders x on x.id = i.order_id, w
              where i.status = 'anulado' and x.opened_at >= w.t1 and x.opened_at < w.t2),
    'sellers', public.pos_ranking(p_from, p_from + 6),
    'kitchen', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'count', n, 'avg', a, 'max', mx) order by a desc), '[]'::jsonb)
                from (select i.name, count(*) n, round(avg(extract(epoch from i.ready_at - i.sent_at) / 60)::numeric, 1) a,
                             round(max(extract(epoch from i.ready_at - i.sent_at) / 60)::numeric, 1) mx
                      from public.pos_items i, w where i.ready_at is not null and i.ready_at - i.sent_at < interval '3 hours'
                        and i.sent_at >= w.t1 and i.sent_at < w.t2 group by i.name order by 3 desc limit 10) x),
    'sessions', (select coalesce(jsonb_agg(jsonb_build_object('closed_at', closed_at, 'by', public.pos_emp_name(closed_by), 'notes', notes,
                   'diffs', diffs, 'diff_ref', diff_ref) order by closed_at), '[]'::jsonb)
                 from (select s.closed_at, s.closed_by, s.notes,
                         coalesce((select jsonb_object_agg(d.metodo, round(d.dif, 2)) from public.pos_cierre_difs(s.id) d), '{}'::jsonb) diffs,
                         coalesce((select round(sum(d.ref), 2) from public.pos_cierre_difs(s.id) d), 0) diff_ref
                       from ses s) x),
    'rate', public.pos_rate()
  )
$$;

-- El puente la llama cada minuto: desde el lunes a las 8 a. m. deja en cola el resumen de la semana pasada (una sola vez).
create or replace function public.pos_week_queue() returns boolean
language plpgsql security definer set search_path = public as $$
declare nowc timestamp := now() at time zone 'America/Caracas'; d1 date; rcp text; kpis jsonb;
begin
  -- La laptop entra como «impresora»; el dueño o el admin, solo con el segundo paso (2FA)
  if not (coalesce(auth.jwt() ->> 'role', '') = 'service_role' or coalesce(public.staff_role(), '') = 'impresora' or public.can_manage()) then raise exception 'Sin permiso'; end if;
  d1 := date_trunc('week', nowc)::date - 7;
  if extract(isodow from nowc) = 1 and extract(hour from nowc) < 8 then return false; end if;
  -- La laptop (cada minuto) y la función «correo» (cada 5) pueden llegar a la vez: una espera a la otra y ve su resumen
  perform pg_advisory_xact_lock(hashtext('pos_week_queue'));
  if exists (select 1 from public.pos_reports where data ->> 'kind' = 'semanal' and data ->> 'from' = d1::text) then return false; end if;
  if not exists (select 1 from public.pos_orders where status = 'cobrada'
                 and closed_at >= public.pos_turno_desde(d1) and closed_at < public.pos_turno_desde(d1 + 7)) then return false; end if;
  select trim(report_emails) into rcp from public.gestion_settings limit 1;
  if coalesce(rcp, '') = '' then return false; end if;
  -- Indicadores de la semana contra la anterior (inicio.sql); si fallaran, el resumen sale igual sin ellos
  begin kpis := public.kpi_semana(d1); exception when others then kpis := null; end;
  insert into public.pos_reports (recipients, data)
  values (rcp, public.pos_week_report(d1) || case when kpis is null then '{}'::jsonb else jsonb_build_object('kpis', kpis) end);
  return true;
end $$;

-- Permisos solo de las firmas nuevas (el bloque general de pos.sql no se re-corre)
revoke execute on function public.pos_cash_out(bigint, text, text, numeric, text, text, bigint) from anon, public;
grant execute on function public.pos_cash_out(bigint, text, text, numeric, text, text, bigint) to authenticated;
revoke execute on function public.pos_sync_day(date, boolean) from anon, public;

revoke execute on function public.pos_pay_core(bigint, bigint, jsonb, text, boolean, timestamptz, boolean, jsonb) from anon, public, authenticated;

revoke execute on function public.pos_sync_day(date, boolean) from authenticated;

-- ---------------------------------------------------------------- Ventas de los días de antes con el día del turno (D6)
-- Una sola vez (al instalar este cambio): las ventas de los días de antes se guardaban con el día del calendario. Se rehacen con el
-- día del turno los días con cobros entre las 12 y las 6 a. m. (su día del turno y su día del calendario), sin tocar el inventario
-- (su consumo de esos días queda como estaba). Devuelve cuántos días rehizo y deja la marca 'ventas_dia_turno'.
create or replace function public.pos_dia_turno_rehacer() returns int
language plpgsql security definer set search_path = public as $$
declare d date; n int := 0;
begin
  for d in select distinct z.d from (
             select public.pos_dia_turno(o.closed_at) d from public.pos_orders o
             where o.status = 'cobrada' and o.closed_at is not null and (o.closed_at at time zone 'America/Caracas')::time < time '06:00'
             union
             select (o.closed_at at time zone 'America/Caracas')::date from public.pos_orders o
             where o.status = 'cobrada' and o.closed_at is not null and (o.closed_at at time zone 'America/Caracas')::time < time '06:00') z
           order by 1 loop
    perform public.pos_sync_day(d, false);
    n := n + 1;
  end loop;
  insert into public.pos_kv (key, value) values ('ventas_dia_turno', jsonb_build_object('at', now(), 'dias', n))
  on conflict (key) do update set value = excluded.value, updated_at = now();
  return n;
end $$;

revoke execute on function public.pos_dia_turno_rehacer() from anon, public, authenticated;

do $$
begin
  if not exists (select 1 from public.pos_kv where key = 'ventas_dia_turno') then perform public.pos_dia_turno_rehacer(); end if;
end $$;

-- ===== servicio.sql: 3 sentencia(s)
-- Servicio y propinas cobrados por mes en el sistema de ventas (más los meses cargados a mano). El mes es el del día del turno
-- (auditoría del 3/12, D6): lo cobrado a las 12:30 a. m. del día 1 es del mes anterior, como en el cierre.
create or replace function public.svc_monthly() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_manage_or_service() then raise exception 'Sin permiso'; end if;
  return (with ord as (
      select date_trunc('month', public.pos_dia_turno(o.closed_at))::date as m, count(*) as orders,
             sum(t.subtotal - t.discount) as sales, sum(t.service) as service_pos
      from public.pos_orders o, public.pos_totals(o.id) t where o.status = 'cobrada' group by 1),
    tip as (select date_trunc('month', public.pos_dia_turno(created_at))::date as m, sum(amount_ref) as tips_pos
            from public.pos_payments where is_tip group by 1),
    -- Los días con pedidos cobrados en la caja ya cuentan en service_pos: su fila de Ventas no se suma otra vez
    -- (aunque se haya guardado a mano desde Gestión; revisión del 25/11)
    dcaja as (select distinct public.pos_dia_turno(closed_at) as d from public.pos_orders where status = 'cobrada'),
    hist as (select date_trunc('month', sale_date)::date as m, sum(service_amount) as service_hist, sum(total) as sales_hist
             from public.daily_sales where source <> 'pos' and sale_date not in (select d from dcaja where d is not null) group by 1),
    allm as (select m from ord union select m from tip union select m from hist union select month from public.svc_months)
    select coalesce(jsonb_agg(jsonb_build_object('month', a.m, 'orders', coalesce(ord.orders, 0), 'sales', coalesce(ord.sales, 0),
             'service_pos', coalesce(ord.service_pos, 0), 'tips_pos', coalesce(tip.tips_pos, 0),
             'service_hist', coalesce(hist.service_hist, 0), 'sales_hist', coalesce(hist.sales_hist, 0),
             'service_manual', sm.service_manual, 'tips_manual', sm.tips_manual, 'status', sm.status,
             -- parte del personal (G12): el % de sus personas y, ya liquidado, lo que se les dio
             'staff_pct', case when sm.month is not null then (select coalesce(sum(l.pct), 0) from public.svc_lines l where l.month = a.m and l.kind = 'persona') end,
             'staff_ref', case when sm.status = 'liquidado' then (select coalesce(sum(l.bonus_ref), 0) from public.svc_lines l where l.month = a.m and l.kind = 'persona') end) order by a.m desc), '[]'::jsonb)
    from allm a left join ord on ord.m = a.m left join tip on tip.m = a.m left join hist on hist.m = a.m left join public.svc_months sm on sm.month = a.m);
end $$;

-- Servicio y propinas de un mes (sin crear nada). Días del turno (auditoría del 3/12, D6): lo cobrado a las 12:30 a. m. del día 1
-- es del mes anterior.
create or replace function public.svc_totales(p_month date) returns jsonb
language sql stable security definer set search_path = public as $$
  with b as (select date_trunc('month', p_month)::date m, (date_trunc('month', p_month) + interval '1 month - 1 day')::date m_end),
  r as (select b.m, b.m_end, public.pos_turno_desde(b.m) t0, public.pos_turno_desde(b.m_end + 1) t1 from b)
  select jsonb_build_object(
    'service_pos', (select coalesce(sum(t.service), 0) from r, public.pos_orders o, public.pos_totals(o.id) t
                    where o.status = 'cobrada' and o.closed_at >= r.t0 and o.closed_at < r.t1),
    'tips_pos', (select coalesce(sum(amount_ref), 0) from r, public.pos_payments where is_tip and created_at >= r.t0 and created_at < r.t1),
    'service_hist', (select coalesce(sum(ds.service_amount), 0) from r, public.daily_sales ds where ds.source <> 'pos' and ds.sale_date between r.m and r.m_end
                       and not exists (select 1 from public.pos_orders o where o.status = 'cobrada'
                                       and o.closed_at >= public.pos_turno_desde(ds.sale_date)
                                       and o.closed_at < public.pos_turno_desde(ds.sale_date + 1))))
  from r
$$;

-- Todo lo que hace falta para la liquidación de un mes (crea el borrador si no existe). Mientras es borrador, quien trabajó
-- en el mes y no estaba aparece con 0 % (G8); quien ya no trabaja aquí queda marcado con su fecha de salida.
create or replace function public.svc_month(p_month date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m date := date_trunc('month', p_month)::date; last date; m_end date := (date_trunc('month', p_month) + interval '1 month - 1 day')::date; tot jsonb;
begin
  if not public.can_manage_or_service() then raise exception 'Sin permiso'; end if;
  if not exists (select 1 from public.svc_months where month = m) then
    insert into public.svc_months (month, rate) values (m, public.pos_rate());
    select max(month) into last from public.svc_months where month < m;
    if last is not null then  -- copia los porcentajes del mes anterior
      insert into public.svc_lines (month, kind, employee_id, label, pct, position)
      select m, l.kind, l.employee_id, l.label, l.pct, l.position from public.svc_lines l
      left join public.employees e on e.id = l.employee_id
      where l.month = last and (l.kind = 'gasto' or e.active);
    else
      insert into public.svc_lines (month, kind, label, pct, position) values
        (m, 'gasto', 'Alcaldía e impuestos', 20, 1), (m, 'gasto', 'Transporte', 5, 2), (m, 'gasto', 'Bolsas de comida', 10, 3),
        (m, 'gasto', 'Almuerzo', 20, 4), (m, 'gasto', 'Alquiler', 22, 5);
    end if;
  end if;
  -- toda persona activa que trabajó en el mes aparece (con 0 % si es nueva), también si entró después de abrir el borrador.
  -- Quien ya no trabaja aquí no entra aunque deba: su deuda queda en su cuenta (se puede agregar con «+ Persona»).
  if (select status from public.svc_months where month = m) = 'borrador' then
    insert into public.svc_lines (month, kind, employee_id, label, pct, position)
    select m, 'persona', e.id, e.name, 0, 100 + e.id from public.employees e
    where e.active and coalesce(e.job_title, '') not ilike 'soci%' and (e.start_date is null or e.start_date <= m_end)
      and not exists (select 1 from public.svc_lines l where l.month = m and l.employee_id = e.id);
  end if;
  tot := public.svc_totales(m);
  return jsonb_build_object(
    'month', m,
    'info', (select to_jsonb(x) from public.svc_months x where x.month = m),
    'service_pos', tot -> 'service_pos', 'tips_pos', tot -> 'tips_pos', 'service_hist', tot -> 'service_hist',
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'kind', l.kind, 'employee_id', l.employee_id,
                'label', coalesce(e.name, l.label), 'alias', case when e.id is not null then public.pos_emp_name(e.id) end,
                'job', e.job_title, 'active', e.active, 'salio', e.end_date, 'entro', case when e.start_date between m and m_end then e.start_date end,
                'pct', l.pct, 'damages', l.damages, 'note', l.note,
                'bonus_ref', l.bonus_ref, 'tip_ref', l.tip_ref, 'debt_ref', l.debt_ref, 'from_bonus', l.from_bonus, 'to_payroll', l.to_payroll, 'pay_ref', l.pay_ref,
                'debt_now', case when e.id is not null then public.pos_tab_balance(e.id) end,
                'sales', (select (r ->> 'sales')::numeric from jsonb_array_elements(public.pos_ranking(m, m_end)) r where (r ->> 'id')::bigint = e.id),
                'days', (select count(distinct public.pos_dia_turno(a.event_time)) from public.attendance_events a   -- por día de turno (P4)
                         where a.employee_id = e.id and public.pos_dia_turno(a.event_time) between m and m_end)
              ) order by l.kind, l.position, coalesce(e.name, l.label)), '[]'::jsonb)
              from public.svc_lines l left join public.employees e on e.id = l.employee_id where l.month = m),
    -- todo el personal (para «+ Persona»), primero los activos
    'employees', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'active', active, 'salio', end_date) order by not active, name), '[]'::jsonb)
                  from public.employees));
end $$;

-- ===== asistencia.sql: 7 sentencia(s)
-- Hoy es el día de turno, como en la caja (pos_dia_turno): lo que pasa antes de las 6 a. m. es del día anterior. Un turno
-- que termina pasada la medianoche sigue siendo de su día: la salida de las 00:30 no tapa la falta del día siguiente ni
-- suma un día trabajado de más (auditoría 3/12, P4).
create or replace function public.att_today() returns date
language sql stable set search_path = public as $$ select ((now() at time zone 'America/Caracas') - interval '6 hours')::date $$;

-- Marcas del día de turno de una persona y qué le toca marcar ahora (y la última, para pos_mark)
create or replace function public.att_estado(p_emp bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare evs jsonb; last_kind text;
begin
  select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'at', event_time) order by event_time), '[]'::jsonb),
         (array_agg(kind order by event_time desc))[1]
    into evs, last_kind
    from public.attendance_events where employee_id = p_emp and public.pos_dia_turno(event_time) = public.att_today();
  return jsonb_build_object('name', public.pos_emp_name(p_emp), 'events', evs, 'last', last_kind,
    'next', case when last_kind is null or last_kind = 'out' then jsonb_build_array('in')
                 when last_kind = 'break_start' then jsonb_build_array('break_end')
                 else jsonb_build_array('break_start', 'out') end);
end $$;

revoke execute on function public.att_estado(bigint) from anon, public, authenticated;

create or replace function public.pos_mark_status(p_emp bigint, p_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.pos_auth(p_emp, p_pin);
  return public.att_estado(p_emp) - 'last';
end $$;

-- Solo se guarda la marca que le toca (auditoría 3/12, P3: la tablet solo escondía los botones). Si la respuesta no llegó y
-- toca otra vez la misma, o la marca en otra tablet, ya quedó: no se guarda dos veces (antes un «Salgo a descanso»
-- repetido contaba el descanso dos veces). Una marca que no le toca no se guarda y se le dice cuál le toca.
create or replace function public.pos_mark(p_emp bigint, p_pin text, p_kind text, p_device text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare st jsonb;
begin
  perform public.pos_auth(p_emp, p_pin);
  if p_kind not in ('in', 'out', 'break_start', 'break_end') then raise exception 'Marca no válida'; end if;
  perform pg_advisory_xact_lock(hashtext('pos_mark'), p_emp::int);   -- dos tablets a la vez: la segunda ve la primera
  st := public.att_estado(p_emp);
  if st ->> 'last' is not distinct from p_kind then return st - 'last'; end if;
  if not ((st -> 'next') ? p_kind) then
    raise exception 'Ahora te toca marcar %', (select string_agg(case k when 'in' then '«Llegué»' when 'out' then '«Me voy»'
                                                                   when 'break_start' then '«Salgo a descanso»' else '«Volví del descanso»' end, ' o ')
                                              from jsonb_array_elements_text(st -> 'next') k);
  end if;
  insert into public.attendance_events (employee_id, event_time, kind, source, device_ref)
  values (p_emp, date_trunc('second', now()), p_kind, 'tablet', left(coalesce(p_device, ''), 30))
  on conflict (employee_id, event_time) do nothing;
  return public.att_estado(p_emp) - 'last';
end $$;

-- Uniformes de hoy: quién marcó llegada y si vino con uniforme (lo anota quien puede cobrar)
create or replace function public.pos_uniform_list(p_emp bigint, p_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.pos_auth_charge(p_emp, p_pin);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'name', coalesce(public.pos_emp_name(e.id), e.name), 'full_name', e.name,
            'ok', u.ok, 'note', u.note) order by e.name), '[]'::jsonb)
          from public.employees e left join public.uniform_checks u on u.employee_id = e.id and u.day = public.att_today()
          where e.active and exists (select 1 from public.attendance_events a where a.employee_id = e.id
                                     and public.pos_dia_turno(a.event_time) = public.att_today()));
end $$;

-- Rendimiento del mes por persona, con las reglas de gestion_settings.perf_rules. Las marcas cuentan por día de turno
-- (pos_dia_turno, como la caja): la salida de las 00:30 es del turno que empezó el día anterior (auditoría 3/12, P4).
create or replace function public.perf_month(p_month date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m0 date := date_trunc('month', p_month)::date; m1 date := (date_trunc('month', p_month) + interval '1 month - 1 day')::date;
  st record; rules jsonb; tol int; brk int; out jsonb := '[]'::jsonb; e record; d date; sc jsonb; sin int; fmin int;
  late int; absent int; bover int; nouni int; worked int; reasons jsonb; sales numeric; bsum int; since date; t0 timestamptz; t1 timestamptz;
  abiertos date[];
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  select * into st from public.gestion_settings limit 1;
  rules := coalesce(st.perf_rules, '{}'::jsonb); tol := coalesce(st.late_tolerance_min, 5); brk := coalesce(st.break_minutes, 30);
  -- Solo se mide desde el primer día con marcas de asistencia: antes no hay con qué comparar
  select public.pos_dia_turno(min(event_time)) into since from public.attendance_events;
  if since is null or since > m1 then
    return jsonb_build_object('month', m0, 'rules', rules, 'break_minutes', brk, 'no_data', true, 'people', '[]'::jsonb);
  end if;
  -- Los días en que el local abrió: alguien marcó o se abrió la caja (por día de turno). El día que no abrió (un feriado,
  -- el 24 o el 31 de diciembre) no es falta para nadie (auditoría 3/12, P8)
  select coalesce(array_agg(distinct z.dia), '{}') into abiertos from (
    select public.pos_dia_turno(a.event_time) dia from public.attendance_events a
    where a.event_time >= (m0 + time '06:00') at time zone 'America/Caracas' and a.event_time < (m1 + 1 + time '06:00') at time zone 'America/Caracas'
    union all
    select public.pos_dia_turno(s.opened_at) from public.pos_sessions s
    where s.opened_at >= (m0 + time '06:00') at time zone 'America/Caracas' and s.opened_at < (m1 + 1 + time '06:00') at time zone 'America/Caracas') z;
  for e in select * from public.employees where active or exists (select 1 from public.attendance_events a where a.employee_id = employees.id
             and public.pos_dia_turno(a.event_time) between m0 and m1) order by name loop
    late := 0; absent := 0; bover := 0; worked := 0;
    -- Desde su fecha de ingreso y hasta su fecha de salida: fuera de eso no trabajaba aquí y no son faltas (revisión del 25/11
    -- y auditoría del 30/11, G2)
    d := greatest(m0, since, coalesce(e.start_date, m0));
    while d <= least(m1, public.att_today(), coalesce(e.end_date, m1)) loop
      sc := e.schedule -> extract(isodow from d)::int::text;
      -- El turno del día d: de las 6 a. m. de d a las 6 a. m. del día siguiente (pos_dia_turno(event_time) = d)
      t0 := (d + time '06:00') at time zone 'America/Caracas'; t1 := (d + 1 + time '06:00') at time zone 'America/Caracas';
      -- La primera marca del turno, en minutos desde la medianoche de su día (pasada la medianoche: 24 h y más)
      select floor(min(extract(epoch from (event_time at time zone 'America/Caracas') - d::timestamp)) / 60)::int
        into fmin from public.attendance_events where employee_id = e.id and event_time >= t0 and event_time < t1 and kind <> 'break_end' and kind <> 'break_start';
      if fmin is not null then worked := worked + 1; end if;
      if sc is not null and sc ? 'in' then
        sin := split_part(sc ->> 'in', ':', 1)::int * 60 + split_part(sc ->> 'in', ':', 2)::int;
        if fmin is null and d < public.att_today() and d = any (abiertos) then absent := absent + 1;
        elsif fmin is not null and fmin > sin + tol then late := late + 1; end if;
      end if;
      -- Descanso del día: cada regreso con la última salida a descanso antes de él, del mismo turno y después del regreso
      -- anterior. Una salida o un regreso marcados dos veces no cuentan el mismo tramo dos veces, y una salida sin regreso
      -- no se empareja con el de otro día (auditoría 3/12, P3)
      select coalesce(sum(extract(epoch from b.event_time - s.t) / 60), 0)::int into bsum
      from public.attendance_events b
      cross join lateral (
        select max(a.event_time) t from public.attendance_events a
        where a.employee_id = e.id and a.kind = 'break_start' and a.event_time >= t0 and a.event_time < b.event_time
          and a.event_time > coalesce((select max(c.event_time) from public.attendance_events c
                                       where c.employee_id = e.id and c.kind = 'break_end' and c.event_time >= t0 and c.event_time < b.event_time), '-infinity')) s
      where b.employee_id = e.id and b.kind = 'break_end' and b.event_time >= t0 and b.event_time < t1 and s.t is not null;
      if bsum > brk + tol then bover := bover + 1; end if;
      d := d + 1;
    end loop;
    select count(*) into nouni from public.uniform_checks where employee_id = e.id and not ok and day between m0 and m1;
    select coalesce(sum(i.qty * i.unit_price), 0) into sales from public.pos_items i join public.pos_orders o on o.id = i.order_id
      where o.opened_by = e.id and i.status <> 'anulado' and o.status = 'cobrada' and (o.closed_at at time zone 'America/Caracas')::date between m0 and m1;
    reasons := '[]'::jsonb;
    if late > coalesce((rules ->> 'max_late')::int, 999) then reasons := reasons || to_jsonb(late || ' llegadas tarde'); end if;
    if absent > coalesce((rules ->> 'max_absent')::int, 999) then reasons := reasons || to_jsonb(absent || ' faltas'); end if;
    if bover > coalesce((rules ->> 'max_break_over')::int, 999) then reasons := reasons || to_jsonb(bover || ' descansos pasados'); end if;
    if nouni > coalesce((rules ->> 'max_no_uniform')::int, 999) then reasons := reasons || to_jsonb(nouni || ' días sin uniforme'); end if;
    out := out || jsonb_build_object('employee_id', e.id, 'name', coalesce(public.pos_emp_name(e.id), e.name), 'worked', worked, 'late', late, 'absent', absent, 'break_over', bover,
      'no_uniform', nouni, 'sales', round(sales, 2), 'ok', jsonb_array_length(reasons) = 0, 'reasons', reasons);
  end loop;
  return jsonb_build_object('month', m0, 'rules', rules, 'break_minutes', brk, 'since', greatest(m0, since), 'people', out);
end $$;

-- ===== datos.sql: 1 sentencia(s)
-- Unidades vendidas por plato y variante en un período (pedidos cobrados, sin anulados)
create or replace function public.menu_sales(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('dish_id', dish_id, 'variant', variant, 'units', units, 'revenue', revenue)), '[]'::jsonb)
          from (select i.dish_id, i.variant, sum(i.qty) as units, sum(i.qty * i.unit_price) as revenue
                from public.pos_items i join public.pos_orders o on o.id = i.order_id
                where i.status <> 'anulado' and o.status = 'cobrada' and i.dish_id is not null
                  and o.closed_at >= public.pos_turno_desde(p_from) and o.closed_at < public.pos_turno_desde(p_to + 1)   -- días del turno (D6)
                group by 1, 2) s);
end $$;

-- ===== sinred.sql: 1 sentencia(s)
-- Sube un cobro hecho sin internet. Idempotente por uuid. Los montos de la nota (llega en la alerta al dueño) van como en sus
-- correos (1.234,56): pos_dinero es de alertas.sql, que se instala después (se busca al cobrar, no al crear la función). Va después de los envíos de ese pedido (el puente sube en orden).
-- p_entry: {uuid, at, device, emp, emp_name, pin, order: {id | tmp, label}, lines: [{method, amount, reference, tip}], change_currency, change, total}
-- El dinero ya se recibió: si algo no cuadra (PIN, pedido ya cobrado, falta plata) igual queda anotado y se avisa al dueño.
-- Si el total que cobró la tablet no es el que dice el sistema, no se anota un vuelto calculado aquí (no es el que se dio):
-- queda el vuelto que dio la tablet, una nota y una alerta.
create or replace function public.pos_offline_pay(p_entry jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare e jsonb := p_entry; uid text := p_entry ->> 'uuid'; tmp text := coalesce(p_entry -> 'order' ->> 'tmp', '');
  oid bigint; emp bigint; pin_ok boolean; at timestamptz; note text := ''; done record; st text; r jsonb := null; lines jsonb;
  due numeric; tab numeric; cc text; chg jsonb; pid0 bigint; ses record; tarde boolean := false; fuera boolean; det text; k record;
begin
  if not (coalesce(public.staff_role(), '') = 'impresora' or public.can_manage()) or current_setting('transaction_read_only') = 'on' then raise exception 'Sin permiso'; end if;
  if uid is null or uid !~ '^[A-Za-z0-9_-]{8,64}$' then raise exception 'Falta el identificador del cobro'; end if;
  select * into done from public.pos_offline_entries where uuid = uid;
  if done.uuid is not null then return jsonb_build_object('order_id', done.order_id, 'repetido', true); end if;
  at := least(coalesce(nullif(e ->> 'at', '')::timestamptz, now()), now());
  -- Un cobro del turno que estaba abierto a esa hora se sube a ese turno aunque ya esté cerrado (D2): no espera a que abran otra
  -- caja. Si a esa hora no había caja abierta, espera a que abran una (como antes).
  if not exists (select 1 from public.pos_sessions where status = 'abierta')
     and not exists (select 1 from public.pos_sessions where opened_at <= at and closed_at >= at) then
    raise exception 'La caja está cerrada: el cobro hecho sin internet se sube cuando la abran';
  end if;
  emp := nullif(e ->> 'emp', '')::bigint;
  select exists (select 1 from public.employees x where x.id = emp and x.pos_pin_hash is not null
                 and x.pos_pin_hash = extensions.crypt(coalesce(e ->> 'pin', ''), x.pos_pin_hash)) into pin_ok;
  if not pin_ok then note := 'PIN no verificado'; end if;
  if not exists (select 1 from public.employees where id = emp) then emp := null;
  elsif not exists (select 1 from public.employees where id = emp and pos_can_charge) then note := note || ' · no tiene permiso para cobrar'; end if;
  -- El pedido: uno que ya existía, o uno creado sin internet (sus platos ya se subieron con pos_offline_sync)
  if nullif(e -> 'order' ->> 'id', '') is not null then oid := (e -> 'order' ->> 'id')::bigint; end if;
  if oid is null and tmp <> '' then
    select x.order_id into oid from public.pos_offline_entries x where x.tmp_ref = tmp and x.kind = 'comanda' and x.order_id is not null order by x.synced_at limit 1;
  end if;
  select status into st from public.pos_orders where id = oid;
  if st is null then note := note || ' · no se encontró el pedido';
  elsif st <> 'abierta' then note := note || ' · el pedido ya estaba ' || st || ' (no se anotó de nuevo)';
  else
    -- A cuenta de empleado necesita revisar su tope en línea: sin internet no se acepta
    select coalesce(jsonb_agg(x || jsonb_build_object('device', left(coalesce(nullif(e ->> 'device', ''), 'Sin internet'), 30))), '[]'::jsonb) into lines
    from jsonb_array_elements(coalesce(e -> 'lines', '[]'::jsonb)) x where coalesce(x ->> 'method', '') <> 'cuenta';
    -- Lo que faltaba por cobrar según el sistema y según la tablet (su «total»)
    select round(t.total - t.paid, 2) into due from public.pos_totals(oid) t;
    tab := case when coalesce(e ->> 'total', '') ~ '^[0-9]+(\.[0-9]+)?$' then round((e ->> 'total')::numeric, 2) end;
    cc := coalesce(nullif(e ->> 'change_currency', ''), 'REF');
    select coalesce(max(id), 0) into pid0 from public.pos_payments;
    begin
      -- No cuadra (p. ej. la tablet cobró el delivery y el pedido subió sin él, o tenía la cuenta desactualizada): el vuelto es el que
      -- dio la tablet (lo cobrado de más sobre SU total), haya calculado vuelto el sistema o no; si con eso falta plata, el pedido
      -- queda abierto con lo pendiente (auditoría del 3/12, D3: antes, si el sistema no daba vuelto, el de la tablet no se anotaba)
      r := public.pos_pay_core(emp, oid, lines, cc, true, at, true,
             case when tab is not null and abs(due - tab) > 0.02 then jsonb_build_object('total', tab, 'vuelto', jsonb_typeof(e -> 'change') = 'object') end);
      if coalesce((e ->> 'sello')::boolean, false) and (select t.total from public.pos_totals(oid) t) >= 19.995 and not public.pos_es_yummy(oid) then
        update public.pos_orders set sello = true where id = oid;
      end if;
      if tab is not null and abs(due - tab) > 0.02 then
        chg := case when jsonb_typeof(r -> 'change') = 'object' then r -> 'change' end;
        note := note || ' · no cuadra: el sistema decía Ref ' || public.pos_dinero(due) || ' y la tablet cobró Ref ' || public.pos_dinero(tab) ||
          case when chg is null then ' (la tablet no dio vuelto)'
               else '; se anotó el vuelto que dio la tablet (' ||
                 case chg ->> 'currency' when 'BS' then 'Bs ' || public.pos_dinero((chg ->> 'amount')::numeric)
                   when 'MOVIL' then 'Bs ' || public.pos_dinero((chg ->> 'amount')::numeric) || ' por pago móvil'
                   when 'MIX' then '$ ' || public.pos_dinero((chg ->> 'usd')::numeric) || ' + Bs ' || public.pos_dinero((chg ->> 'bs')::numeric)
                   when 'PROPINA' then 'Ref ' || public.pos_dinero((chg ->> 'amount')::numeric) || ' que quedaron de propina'
                   else '$ ' || public.pos_dinero((chg ->> 'amount')::numeric) end || ')' end;
      end if;
      if not coalesce((r ->> 'closed')::boolean, false) then
        note := note || ' · quedan Ref ' || public.pos_dinero((r ->> 'rest')::numeric) || ' por cobrar (sin internet se cobró menos de lo que dice el sistema)';
      end if;
      -- El turno al que fue (D2). Si ya estaba cerrado, lo esperado de ese cierre sube con este cobro (explica su sobra o su
      -- faltante), su nota lo dice, sus ventas del día se rehacen (ningún cierre más lo va a hacer) y el dueño recibe la alerta.
      select * into ses from public.pos_sessions where id = (r ->> 'session')::bigint;
      fuera := ses.id is not null and not (ses.opened_at <= at and (ses.closed_at is null or ses.closed_at >= at));
      tarde := ses.status = 'cerrada';
      if tarde then
        select string_agg(case x.method when 'efectivo_usd' then 'Efectivo $ ' when 'efectivo_bs' then 'Efectivo Bs ' when 'pago_movil' then 'Pago móvil Bs '
                            when 'punto_debito' then 'Punto débito Bs ' when 'punto_credito' then 'Punto crédito Bs ' when 'zelle' then 'Zelle $ '
                            when 'binance' then 'Binance $ ' when 'paypal' then 'PayPal $ ' when 'yummy' then 'Yummy Ref ' else x.method || ' ' end || public.pos_dinero(x.monto), ', ' order by x.method)
          into det from (select p.method, sum(p.amount) monto from public.pos_payments p
                         where p.order_id = oid and p.id > pid0 and p.session_id = ses.id group by p.method having sum(p.amount) <> 0) x;
        for k in select p.method, sum(p.amount) monto from public.pos_payments p where p.order_id = oid and p.id > pid0 and p.session_id = ses.id group by p.method loop
          update public.pos_sessions set expected = jsonb_set(coalesce(expected, '{}'::jsonb), array[k.method],
                   to_jsonb(round(coalesce((expected ->> k.method)::numeric, 0) + k.monto, 2))) where id = ses.id;
        end loop;
        update public.pos_sessions set notes = left(trim(notes || ' [Cobro sin internet subido después del cierre: ' ||
                 coalesce(public.pos_order_label(oid), 'Pedido') || ', ' || to_char(at at time zone 'America/Caracas', 'HH24:MI') || ', ' || coalesce(det, 'sin pagos') || ']'), 2000)
        where id = ses.id;
        if coalesce((r ->> 'closed')::boolean, false) then
          perform public.pos_sync_day(public.pos_dia_turno(at));
        end if;
        note := note || ' · ' || case when fuera then 'se cobró cuando no había caja abierta: se anotó en el último turno antes de esa hora, el del '
                                      else 'es del turno del ' end || to_char(ses.opened_at at time zone 'America/Caracas', 'DD/MM') ||
          ' (cerró ' || coalesce(public.pos_emp_name(ses.closed_by), '—') || ' a las ' || to_char(ses.closed_at at time zone 'America/Caracas', 'HH24:MI') ||
          '): llegó después del cierre y se anotó en ese turno, no en la caja abierta. Lo esperado de ese cierre sube ' || coalesce(det, 'Ref 0') ||
          ': explica la sobra (o el faltante) de ese cierre';
      end if;   -- en la caja abierta (aunque la hora de la laptop sea un poco anterior a la apertura): como siempre, sin nota
    exception when others then note := note || ' · no se pudo anotar el cobro: ' || sqlerrm;
    end;
  end if;
  note := trim(both ' ·' from note);
  insert into public.pos_offline_entries (uuid, tmp_ref, order_id, employee_id, device, sent_at, payload, note, kind)
  values (uid, tmp, oid, emp, left(coalesce(e ->> 'device', ''), 30), at, e - 'pin', note, 'pago');
  insert into public.pos_log (employee_id, action, order_id, detail)
  values (emp, 'cobro_sin_internet', oid, jsonb_build_object('nota', note, 'equipo', e ->> 'device'));
  if note <> '' and to_regprocedure('public.pos_alerta(text,text,text[])') is not null then
    perform public.pos_alerta('sinred-pago-' || uid, case when tarde then 'Cobro sin internet que llegó después del cierre de su turno' else 'Revisa un cobro hecho sin internet' end,
      array[coalesce(public.pos_order_label(oid), nullif(e -> 'order' ->> 'label', ''), 'Pedido') || ' · ' || to_char(at at time zone 'America/Caracas', 'DD/MM HH24:MI'),
            'Qué pasó: ' || note, 'Cobró: ' || coalesce(public.pos_emp_name(emp), nullif(e ->> 'emp_name', ''), '—')]);
  end if;
  return jsonb_build_object('order_id', oid, 'nota', note, 'cobro', r);
end $$;

-- ===== inicio.sql: 5 sentencia(s)
-- ============================================================================
-- Gestión → Inicio: lo del día en una sola consulta (Ichiraku)
--  · Ventas de hoy contra el mismo día de la semana pasada, pedidos, ticket promedio y mesas abiertas.
--    Ventas = lo cobrado sin el servicio (con el delivery): la misma cifra de Ventas y de la meta del día.
--    «Hoy» y cada día son los del turno (auditoría del 3/12, D6): lo cobrado antes de las 6 a. m. cuenta para el día anterior.
--  · Estado: caja, laptop de caja, impresora y el último cierre (si su correo salió).
--  · Alertas: lo que queda poco afuera, precios por aprobar y pagos por comprobar.
-- Solo dueño/admin con 2FA. Se ejecuta después de pos.sql y gestion.sql. Se puede volver a ejecutar.
-- ============================================================================

create or replace function public.gestion_inicio() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare hoy date := public.pos_dia_turno(now()); r jsonb;
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  with dia as (
    select d, (select coalesce(sum(t.subtotal - t.discount + t.delivery), 0) from public.pos_orders o cross join lateral public.pos_totals(o.id) t
               where o.status = 'cobrada' and o.closed_at >= public.pos_turno_desde(d) and o.closed_at < public.pos_turno_desde(d + 1)) as ventas,
              (select count(*) from public.pos_orders o where o.status = 'cobrada' and not o.premio
                and o.closed_at >= public.pos_turno_desde(d) and o.closed_at < public.pos_turno_desde(d + 1)) as pedidos
    from (values (hoy), (hoy - 7)) v(d)
  ), ult as (
    select s.*, (select status from public.pos_reports pr where pr.session_id = s.id order by pr.id desc limit 1) as correo
    from public.pos_sessions s where s.status = 'cerrada' order by s.closed_at desc limit 1
  )
  select jsonb_build_object(
    'hoy', hoy,
    'ventas', (select ventas from dia where d = hoy), 'pedidos', (select pedidos from dia where d = hoy),
    'ventas_semana_pasada', (select ventas from dia where d = hoy - 7), 'pedidos_semana_pasada', (select pedidos from dia where d = hoy - 7),
    'abiertas', (select count(*) from public.pos_orders where status = 'abierta'),
    'abiertas_monto', (select coalesce(sum(t.total - t.paid), 0) from public.pos_orders o cross join lateral public.pos_totals(o.id) t where o.status = 'abierta'),
    'caja', (select jsonb_build_object('abierta_desde', opened_at, 'por', public.pos_emp_name(opened_by)) from public.pos_sessions where status = 'abierta' limit 1),
    'ultimo_cierre', (select jsonb_build_object('at', closed_at, 'por', public.pos_emp_name(closed_by), 'notas', notes, 'correo', correo) from ult),
    'laptop', (select updated_at from public.pos_kv where key = 'bridge_seen'),
    'impresion_atrasada', (select count(*) from public.pos_print_jobs where status = 'pendiente' and created_at between now() - interval '1 day' and now() - interval '1 minute'),
    'poco_afuera', (select coalesce(jsonb_agg(name order by name), '[]'::jsonb) from public.ingredients where zone = 'afuera' and inv_active and (stock_qty <= 0 or stock_qty <= min_qty)),
    'precios_por_aprobar', (select count(*) from public.price_updates where status = 'pending'),
    'pagos_por_comprobar', (select count(*) from public.pos_payments where method in ('binance', 'paypal') and verified_at is null and amount > 0 and created_at > now() - interval '2 days'),
    'top_hoy', (select coalesce(jsonb_agg(jsonb_build_object('name', x.name, 'qty', x.q) order by x.q desc), '[]'::jsonb) from (
                 select i.name, sum(i.qty) q from public.pos_items i join public.pos_orders o on o.id = i.order_id
                 where i.status <> 'anulado' and i.created_at >= public.pos_turno_desde(hoy) and i.created_at < public.pos_turno_desde(hoy + 1)
                 group by 1 order by 2 desc limit 5) x)
  ) into r;
  return r;
end $$;

create or replace function public.kpi_calc(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  st public.gestion_settings%rowtype;
  dias int := greatest(p_to - p_from + 1, 0);
  ivaf numeric; v record; f record; canales jsonb; s record; o record; k record;
  netas numeric; pct_ins numeric; ins_est numeric; nomina numeric; fijos numeric; variables numeric; perdidas numeric;
  comisiones numeric; srv_local numeric; queda numeric; salidas numeric;
  t0 timestamptz := public.pos_turno_desde(p_from); t1 timestamptz := public.pos_turno_desde(p_to + 1);   -- días del turno (D6)
begin
  select * into st from public.gestion_settings where id = 1;
  ivaf := 1 + coalesce(st.iva_pct, 16) / 100;
  -- Ventas
  select coalesce(sum(total), 0) total, coalesce(sum(service_amount), 0) servicio, coalesce(sum(tickets), 0) pedidos,
         coalesce(sum((by_method ->> 'debito')::numeric), 0) debito, coalesce(sum((by_method ->> 'credito')::numeric), 0) credito,
         coalesce(sum((by_method ->> 'pago_movil')::numeric), 0) pago_movil
    into v from public.daily_sales where sale_date between p_from and p_to;
  select coalesce(jsonb_object_agg(x.kind, jsonb_build_object('pedidos', x.n, 'ventas', round(x.monto, 2))), '{}'::jsonb) into canales
  from (select o2.kind, count(*) n, sum(t.subtotal - t.discount + t.delivery) monto
        from public.pos_orders o2 cross join lateral public.pos_totals(o2.id) t
        where o2.status = 'cobrada' and o2.closed_at >= t0 and o2.closed_at < t1 group by o2.kind) x;
  -- Costos y margen
  select coalesce(sum(x.qty * x.uc) filter (where x.uc is not null), 0) costo,
         coalesce(sum(x.amount) filter (where x.uc is not null), 0) cubierto, coalesce(sum(x.amount), 0) vendido
    into f
  from (select si.dish_id, si.variant, sum(si.qty) qty, sum(si.amount) amount, public.kpi_costo_unidad(si.dish_id, si.variant) uc
        from public.sales_items si where si.sale_date between p_from and p_to group by si.dish_id, si.variant) x;
  netas := v.total / ivaf;
  pct_ins := case when f.cubierto > 0 then f.costo / (f.cubierto / ivaf) * 100 end;
  ins_est := coalesce(netas * pct_ins / 100, 0);
  -- Nómina de cada día: el sueldo que valía ese día, de quien trabajaba ese día (desde su ingreso hasta su salida)
  select coalesce(sum(sd.pay * 2 + sd.extra), 0) * 12 / 365 into nomina
    from generate_series(p_from, p_to, interval '1 day') g(d)
    join public.employees e on (e.start_date is null or e.start_date <= g.d::date)
                           and (case when e.end_date is not null then e.end_date >= g.d::date else e.active end)
    cross join lateral public.emp_sueldo(e.id, g.d::date) sd;
  -- Gastos fijos de cada día: los que se pagaban ese mes
  select coalesce(sum(x.amount), 0) * 12 / 365 into fijos
    from generate_series(p_from, p_to, interval '1 day') g(d)
    join public.expenses x on x.kind = 'fijo' and (x.since is null or x.since <= g.d::date)
                          and (x.until is null or x.until >= date_trunc('month', g.d)::date);
  select coalesce(sum(x.amount), 0) into variables from public.expenses x where x.kind <> 'fijo' and x.expense_date between p_from and p_to;
  -- Salidas de caja (hielo, gas, transporte… lo que salió de la gaveta), como en el Excel del contador. Sin los adelantos de sueldo
  -- (auditoría del 3/12, D9): ya están dentro de la nómina, que se cuenta con el sueldo completo
  select coalesce(sum(-p.amount_ref), 0) into salidas from public.pos_payments p
   where p.cash_out_reason <> '' and p.tab_employee_id is null and p.created_at >= t0 and p.created_at < t1;
  -- Mermas y faltantes de inventario: por el día del calendario, como en Gestión › Inventario y Ganancia
  select coalesce(sum(abs(m.cost)) filter (where m.kind = 'merma' or (m.kind = 'conteo' and m.delta < 0)), 0) into perdidas
    from public.inventory_movements m where (m.created_at at time zone 'America/Caracas')::date between p_from and p_to;
  comisiones := v.debito * coalesce(st.fee_debito, 0) / 100 + v.credito * coalesce(st.fee_credito, 0) / 100 + v.pago_movil * coalesce(st.fee_pago_movil, 0) / 100;
  select coalesce(sum(ds.service_amount * (1 - sp.pct / 100)), 0) into srv_local
    from public.daily_sales ds cross join lateral public.svc_parte_personal(ds.sale_date) sp where ds.sale_date between p_from and p_to;
  queda := netas + srv_local - comisiones - ins_est - nomina - fijos - variables - perdidas - salidas;
  -- Servicio
  select round(avg(extract(epoch from (i.ready_at - i.sent_at)) / 60)::numeric, 1) cocina, count(*) cocina_n into s
    from public.pos_items i
   where i.status <> 'anulado' and i.sent_at is not null and i.ready_at > i.sent_at and i.ready_at < i.sent_at + interval '2 hours'
     and i.sent_at >= t0 and i.sent_at < t1;
  select round(avg(extract(epoch from (o2.closed_at - o2.opened_at)) / 60)::numeric) mesa, count(*) mesa_n into o
    from public.pos_orders o2
   where o2.status = 'cobrada' and o2.kind = 'mesa' and o2.closed_at >= t0 and o2.closed_at < t1
     and o2.closed_at between o2.opened_at + interval '2 minutes' and o2.opened_at + interval '6 hours';
  -- Control (descuentos de todos los pedidos cobrados, no solo de mesa): lo que de verdad se descontó (D10)
  select (select coalesce(sum(t.discount), 0) from public.pos_orders o2 cross join lateral public.pos_totals(o2.id) t
           where o2.status = 'cobrada' and o2.closed_at >= t0 and o2.closed_at < t1) descuentos,
         (select count(*) from public.pos_items i where i.status = 'anulado' and i.sent_at is not null
           and i.voided_at >= t0 and i.voided_at < t1) anulados_n,
         (select coalesce(sum(i.qty * i.unit_price), 0) from public.pos_items i where i.status = 'anulado' and i.sent_at is not null
           and i.voided_at >= t0 and i.voided_at < t1) anulados_monto
    into k;
  return jsonb_build_object(
    'desde', p_from, 'hasta', p_to, 'dias', dias,
    'ventas', jsonb_build_object('total', round(v.total, 2), 'pedidos', v.pedidos,
                                 'ticket', case when v.pedidos > 0 then round(v.total / v.pedidos, 2) end, 'canales', canales),
    'costos', jsonb_build_object(
      'insumos_pct', round(pct_ins, 1), 'cobertura_pct', case when f.vendido > 0 then round(f.cubierto / f.vendido * 100) end,
      'insumos', round(ins_est, 2), 'nomina', round(nomina, 2), 'nomina_pct', case when netas > 0 then round(nomina / netas * 100, 1) end,
      'gastos', round(fijos + variables, 2), 'salidas', round(salidas, 2), 'comisiones', round(comisiones, 2), 'perdidas', round(perdidas, 2),
      'servicio_local', round(srv_local, 2), 'netas', round(netas, 2),
      'queda', round(queda, 2), 'queda_pct', case when netas > 0 then round(queda / netas * 100, 1) end),
    'servicio', jsonb_build_object('cocina_min', s.cocina, 'cocina_n', s.cocina_n, 'mesa_min', o.mesa, 'mesa_n', o.mesa_n,
      'calificacion', (select round(avg(op.rating), 2) from public.opiniones op
                        where op.rating is not null and op.created_at >= t0 and op.created_at < t1),
      'calificaron', (select count(*) from public.opiniones op
                       where op.rating is not null and op.created_at >= t0 and op.created_at < t1),
      'recibos_qr', (select count(*) from public.opiniones op where op.created_at >= t0 and op.created_at < t1)),
    'control', jsonb_build_object(
      'descuentos', round(k.descuentos, 2), 'descuentos_pct', case when v.total > 0 then round(k.descuentos / v.total * 100, 1) end,
      'anulados', k.anulados_n, 'anulados_monto', round(k.anulados_monto, 2),
      'cierres', (select count(*) from public.pos_sessions ps where ps.status = 'cerrada'
                   and ps.closed_at >= t0 and ps.closed_at < t1),
      -- Con la regla de la alerta del cierre: la suma o un solo método pasan del límite (auditoría del 3/12, D7)
      'cierres_fuera', (select count(*) from public.pos_sessions ps where ps.status = 'cerrada'
                         and ps.closed_at >= t0 and ps.closed_at < t1
                         and public.pos_cierre_fuera(ps.id, coalesce(st.alert_cash_diff, 5))),
      'diferencia', (select round(coalesce(sum(public.kpi_diferencia_caja(ps.id)), 0), 2) from public.pos_sessions ps where ps.status = 'cerrada'
                      and ps.closed_at >= t0 and ps.closed_at < t1))
  );
end $$;

-- Diferencia de un cierre en Ref (contado − esperado; los métodos en bolívares a la tasa de ese día), como el aviso del cierre
create or replace function public.kpi_diferencia_caja(p_session bigint) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(d.ref), 0) from public.pos_cierre_difs(p_session) d
$$;

-- Gestión › Inicio: los últimos 7 o 30 días completos (hasta ayer) contra los 7 o 30 anteriores
create or replace function public.gestion_kpis(p_dias int default 7) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare n int := case when p_dias = 30 then 30 else 7 end; b date := public.pos_dia_turno(now()) - 1; a date;   -- hasta ayer (día del turno)
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  a := b - n + 1;
  return jsonb_build_object('dias', n, 'actual', public.kpi_calc(a, b), 'anterior', public.kpi_calc(a - n, a - 1));
end $$;

-- Los últimos 7 o 30 días completos (los mismos de gestion_kpis): ventas de cada día contra el mismo día de la semana del año
-- pasado, cobros por método (lo anotado en cada cierre) y los 10 platos que más venden con lo que deja cada uno (sin IVA).
create or replace function public.gestion_panel(p_dias int default 7) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare n int := case when p_dias = 30 then 30 else 7 end; b date := public.pos_dia_turno(now()) - 1; a date;
  st public.gestion_settings%rowtype; ivaf numeric;
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  a := b - n + 1;
  select * into st from public.gestion_settings where id = 1;
  ivaf := 1 + coalesce(st.iva_pct, 16) / 100;
  return jsonb_build_object(
    'dias', n, 'desde', a, 'hasta', b,
    'metas', jsonb_build_object('insumos_pct', coalesce(st.meta_insumos_pct, 35), 'nomina_pct', coalesce(st.meta_nomina_pct, 25),
                                'comisiones_pct', coalesce(st.meta_comisiones_pct, 2), 'cocina_min', coalesce(st.meta_cocina_min, 15),
                                'calificacion', coalesce(st.meta_calificacion, 4.5)),
    'serie', (select jsonb_agg(jsonb_build_object('dia', g.d, 'ventas', ds.total, 'ventas_ant', dp.total) order by g.d)
              from (select generate_series(a, b, interval '1 day')::date d) g
              left join public.daily_sales ds on ds.sale_date = g.d
              left join public.daily_sales dp on dp.sale_date = g.d - 364),
    'metodos', (select coalesce(jsonb_agg(jsonb_build_object('metodo', x.k, 'ref', round(x.v, 2)) order by x.v desc), '[]'::jsonb)
                from (select m.key k, sum(m.value::numeric) v
                      from public.daily_sales ds2 cross join lateral jsonb_each_text(coalesce(ds2.by_method, '{}'::jsonb)) m
                      where ds2.sale_date between a and b and m.value ~ '^-?[0-9]+(\.[0-9]+)?$'
                      group by m.key having sum(m.value::numeric) > 0) x),
    'platos', (select coalesce(jsonb_agg(jsonb_build_object(
                  'plato', y.nombre || case when coalesce(y.variant, '') <> '' then ' ' || y.variant else '' end,
                  'cant', y.q, 'ventas', round(y.amt, 2), 'precio', round(y.amt / y.q, 2), 'costo', round(y.uc, 2),
                  'costo_pct', round(y.uc / (y.amt / y.q / ivaf) * 100),
                  'deja', round(y.amt / y.q / ivaf - y.uc, 2)) order by y.amt desc), '[]'::jsonb)
               from (select si.dish_id, si.variant, max(coalesce(d.name, si.dish_name)) nombre, sum(si.qty) q, sum(si.amount) amt,
                            public.kpi_costo_unidad(si.dish_id, si.variant) uc
                     from public.sales_items si left join public.dishes d on d.id = si.dish_id
                     where si.sale_date between a and b and si.qty > 0 and si.amount > 0
                     group by si.dish_id, si.variant order by sum(si.amount) desc limit 10) y));
end $$;

-- ===== alertas.sql: 2 sentencia(s)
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

-- ===== meta.sql: 1 sentencia(s)
create or replace function public.meta_dia(p_dia date default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d date := coalesce(p_dia, public.pos_dia_turno(now())); prom numeric; n int; pct numeric; v numeric; k int;
begin
  select avg(s.total), count(*) into prom, n from public.daily_sales s
   where s.sale_date between d - 56 and d - 1 and extract(isodow from s.sale_date) = extract(isodow from d) and s.total > 0;
  select coalesce(max(meta_pct), 0) into pct from public.gestion_settings;
  select coalesce(sum(t.subtotal - t.discount + t.delivery), 0), count(*) filter (where not o.premio) into v, k
    from public.pos_orders o cross join lateral public.pos_totals(o.id) t
   where o.status = 'cobrada' and o.closed_at >= public.pos_turno_desde(d) and o.closed_at < public.pos_turno_desde(d + 1);
  return jsonb_build_object('dia', d, 'vendido', round(v, 2), 'pedidos', k, 'promedio', round(prom, 2), 'dias', n, 'pct', pct,
    'meta', case when n > 0 then ceil(prom * (1 + pct / 100) / 5) * 5 end);
end $$;

-- ===== contador.sql: 1 sentencia(s)
-- ============================================================================
-- Resumen del mes para el contador (Ichiraku)
--  · Gestión → Dinero → Ventas → «Excel para el contador» arma un .xlsx con: resumen, ventas por día
--    (base imponible e IVA incluido en los precios, servicio, delivery), cobros por método (con lo
--    cobrado en divisas: base del IGTF, si aplica), gastos (los fijos que se pagaban ese mes, los del mes y,
--    aparte, las salidas de caja) y la nómina marcada como pagada. En Ref y en Bs a la tasa euro BCV de cada día.
--  · La parte del servicio del personal sale de la liquidación del mes (o del % de Ajustes como estimado), con las
--    mismas palabras que Ganancia (auditoría del 30/11: G9, G11 y G12).
--  · Los adelantos de sueldo (los que salieron de la gaveta y los anotados en Equipo › Cuentas) van en su propia lista, no
--    entre los gastos (auditoría del 3/12, D9): la nómina va como se pagó, ya sin lo que se descontó de esos adelantos.
--  · Los días de Syth (antes del sistema propio) solo traen el total y el servicio.
--  · Cada día es el del turno (auditoría del 3/12, D6, decidido por Edgar): lo cobrado antes de las 6 a. m. cuenta para el día
--    anterior, como en el cierre de caja y en Gestión.
-- Se ejecuta después de gestion.sql, pos.sql y nomina.sql. Se puede volver a ejecutar.
-- ============================================================================

create or replace function public.gestion_contador(p_mes date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m0 date; m1 date; t0 timestamptz; t1 timestamptz; r jsonb;
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  m0 := date_trunc('month', coalesce(p_mes, (now() at time zone 'America/Caracas')::date))::date;
  m1 := (m0 + interval '1 month - 1 day')::date;
  t0 := public.pos_turno_desde(m0); t1 := public.pos_turno_desde(m1 + 1);
  with ped as (
    select o.id, o.premio, public.pos_dia_turno(o.closed_at) d, t.subtotal - t.discount neto, t.service serv, t.delivery deliv
    from public.pos_orders o cross join lateral public.pos_totals(o.id) t
    where o.status = 'cobrada' and o.closed_at >= t0 and o.closed_at < t1
  ), pd as (
    -- Los premios de las misiones (Ref 0) no son pedidos, como en Gestión › Ventas y el cierre (auditoría del 3/12, D11)
    select d, count(*) filter (where not premio) n, sum(neto) neto, sum(serv) serv, sum(deliv) deliv from ped group by d
  ), pg as (
    select ped.d, p.method, sum(p.amount_ref) ref, sum(p.amount) monto
    from public.pos_payments p join ped on ped.id = p.order_id where not p.is_tip group by 1, 2
  ), dia as (
    select g::date d, (select eur from public.pos_rates x where x.rate_date <= g::date order by x.rate_date desc limit 1) tasa
    from generate_series(m0, m1, interval '1 day') g
  )
  select jsonb_build_object(
    'mes', m0, 'hasta', m1,
    'iva_pct', coalesce((select max(iva_pct) from public.gestion_settings), 16),
    'dias', coalesce((select jsonb_agg(jsonb_build_object(
        'fecha', dia.d, 'tasa', dia.tasa, 'fuente', case when pd.d is not null then 'pos' else coalesce(ds.source, 'syth') end,
        'tickets', coalesce(pd.n, ds.tickets, 0),
        'ventas', round(coalesce(pd.neto, ds.total, 0), 2), 'servicio', round(coalesce(pd.serv, ds.service_amount, 0), 2), 'delivery', round(coalesce(pd.deliv, 0), 2),
        'metodos', coalesce((select jsonb_object_agg(pg.method, jsonb_build_object('ref', round(pg.ref, 2), 'monto', round(pg.monto, 2))) from pg where pg.d = dia.d), '{}'::jsonb))
        order by dia.d)
      from dia left join pd on pd.d = dia.d left join public.daily_sales ds on ds.sale_date = dia.d
      where pd.d is not null or coalesce(ds.total, 0) > 0), '[]'::jsonb),
    'gastos', coalesce((select jsonb_agg(g order by g ->> 'fecha', g ->> 'concepto') from (
        select jsonb_build_object('fecha', case when e.kind = 'fijo' then m0 else e.expense_date end, 'concepto', e.concept,
               'tipo', case when e.kind = 'fijo' then 'Fijo del mes' else 'Gasto' end, 'clase', case when e.kind = 'fijo' then 'fijo' else 'variable' end,
               'monto', round(e.amount, 2), 'factura', false) g
        from public.expenses e
        where (e.kind = 'fijo' and (e.since is null or e.since <= m1) and (e.until is null or e.until >= m0))
           or (e.kind <> 'fijo' and e.expense_date between m0 and m1)
        union all
        select jsonb_build_object('fecha', public.pos_dia_turno(p.created_at), 'concepto', p.cash_out_reason,
               'tipo', 'Salida de caja (' || public.pos_metodo_nombre(p.method) || ')', 'clase', 'salida', 'monto', round(-p.amount_ref, 2),
               'factura', exists (select 1 from public.pos_facturas f where f.payment_id = p.id))
        -- las salidas anuladas (auditoría del 30/11, K8) no son gastos, ni los adelantos de sueldo (van aparte, D9)
        from public.pos_payments p where p.cash_out_reason <> '' and p.anulada is null and p.tab_employee_id is null and p.created_at >= t0 and p.created_at < t1) x), '[]'::jsonb),
    'adelantos', coalesce((select jsonb_agg(jsonb_build_object('fecha', public.pos_dia_turno(m.created_at), 'empleado', e.name, 'ref', m.amount_ref,
                   'como', case when p.id is not null then 'Salida de caja (' || public.pos_metodo_nombre(p.method) || ' ' || public.pos_money(-p.amount) || ')'
                                else 'Anotado en Equipo › Cuentas' end, 'nota', m.note) order by m.created_at, m.id)
                 from public.pos_tab_moves m join public.employees e on e.id = m.employee_id
                 left join public.pos_payments p on p.id = m.payment_id and p.cash_out_reason <> ''
                 where m.kind = 'adelanto' and m.voided_at is null and m.created_at >= t0 and m.created_at < t1), '[]'::jsonb),
    'nomina', coalesce((select jsonb_agg(jsonb_build_object('quincena', y.period, 'empleado', e.name, 'ref', y.amount_ref, 'tasa', y.rate, 'bs', y.amount_bs,
                 'sueldo', y.salary_ref, 'dias', y.days, 'fecha', (y.paid_at at time zone 'America/Caracas')::date) order by y.period, e.name)
               from public.payroll_payments y join public.employees e on e.id = y.employee_id where y.period between m0 and m1), '[]'::jsonb),
    'servicio_personal', (select jsonb_build_object('pct', sp.pct, 'fuente', sp.fuente, 'ref', sp.ref) from public.svc_parte_personal(m0) sp)
  ) into r;
  return r;
end $$;

-- ===== misiones.sql: 39 sentencia(s)
-- Hoy en Venezuela, y qué tipo de día es (con los datos de noviembre: martes y miércoles flojos, sábado y domingo fuertes).
-- Hoy es el día de turno, como en la caja (pos_dia_turno): lo que pasa antes de las 6 a. m. es del día anterior. Una mesa del
-- turno que se cobra pasada la medianoche cuenta para las misiones del día en que se vendió, y a medianoche no cambian las
-- misiones ni se reinician los premios del día ni el tope de los juegos (Edgar, 3/12; auditoría 3/12, P5).
create or replace function public.mis_hoy() returns date language sql stable set search_path = public as $$
  select ((now() at time zone 'America/Caracas') - interval '6 hours')::date $$;

-- Cuándo empieza el día de turno p_fecha: a las 6 a. m. (hora de Venezuela); termina cuando empieza el siguiente
create or replace function public.mis_turno_ini(p_fecha date) returns timestamptz language sql stable set search_path = public as $$
  select (p_fecha + time '06:00') at time zone 'America/Caracas' $$;

revoke execute on function public.mis_turno_ini(date) from anon, public, authenticated;

create or replace function public.jgo_ganado_hoy(p_emp bigint) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(delta), 0)::int from public.mis_puntos
  where employee_id = p_emp and motivo like 'juego:%' and delta > 0
    and at >= public.mis_turno_ini(public.mis_hoy()) and at < public.mis_turno_ini(public.mis_hoy() + 1) $$;

-- ---------------------------------------------------------------- Lo que cuenta para las misiones
-- Lo que vendió una persona en pedidos cobrados entre dos días (los dos incluidos): toda la mesa cuenta para quien la
-- abrió, aunque otra compañera anote algo en ella (Edgar, 3/12; antes contaba quien anotó cada plato, y una mesa de
-- Ref 10,50 le salía en Ref 7). Si alguien abre una mesa para otra, se pasa con «Pasar a otra mesera» (pos_pasar_mesa).
-- No cuentan los platos anulados, los de Ref 0 (canjes y premios), Yummy ni el consumo de empleados. Es la regla de las
-- misiones, de «Mis ventas», de los Tops y de los mejores vendedores del cierre.
-- Cada plato cuenta lo que de verdad se cobró por él: el descuento del pedido se reparte entre sus platos (en proporción a
-- lo que vale cada uno) y los pedidos que quedan en Ref 0 (cortesías) no cuentan (auditoría 25/11, s1).
-- Los días son de turno (P5): lo cobrado a las 00:20 es del día anterior.
create or replace function public.mis_items_rango(p_emp bigint, p_desde date, p_hasta date)
returns table (order_id bigint, qty numeric, monto numeric, dish_id bigint, nombre text, variant text, promo text,
               es_extra boolean, cat text, kind text, abierta timestamptz, cerrada timestamptz, enviada timestamptz,
               fecha date, mesa text, numero int)
language sql stable security definer set search_path = public as $$
  select i.order_id, i.qty, case when dc.disc > 0 then round(i.qty * i.unit_price * (1 - dc.disc / dc.sub), 2) else i.qty * i.unit_price end,
         i.dish_id, coalesce(d.name, i.name), coalesce(i.variant, ''), coalesce(i.promo, ''),
         coalesce(c.es_extra, false) or i.extra_de is not null, coalesce(c.name, ''), o.kind, o.opened_at, o.closed_at, i.sent_at,
         public.pos_dia_turno(o.closed_at),
         case when o.kind = 'delivery' then 'Delivery' when o.kind = 'llevar' then 'Para llevar'
              when t.id is not null then t.area || ' ' || t.number else 'Mesa' end,
         o.day_number
  from public.pos_orders o
  join public.pos_items i on i.order_id = o.id
  -- El descuento del pedido (como en pos_totals: nunca más que el subtotal) y el subtotal, solo si hay descuento
  cross join lateral (select case when o.discount > 0 then least(o.discount, s.sub) else 0 end as disc, s.sub
                      from (select case when o.discount > 0
                                        then (select coalesce(sum(x.qty * x.unit_price), 0) from public.pos_items x where x.order_id = o.id and x.status <> 'anulado')
                                        else 1 end as sub) s) dc
  left join public.pos_tables t on t.id = o.table_id
  left join public.dishes d on d.id = i.dish_id
  left join public.categories c on c.id = d.category_id
  where o.status = 'cobrada'
    and o.closed_at >= public.mis_turno_ini(p_desde) and o.closed_at < public.mis_turno_ini(p_hasta + 1)
    and o.opened_by = p_emp and i.status <> 'anulado' and i.unit_price > 0
    and coalesce(o.channel, 'propio') <> 'yummy'
    and not exists (select 1 from public.pos_payments p where p.order_id = o.id and p.method in ('cuenta', 'yummy'))
    and dc.sub > dc.disc   -- cortesía: el descuento cubre todo el pedido
$$;

-- Si trabajó ese día (anotó algo o cobró algo; pedir un premio de la máquina no cuenta): las misiones de equipo, las del
-- cierre y la Bandera del equipo solo se dan a quien trabajó
create or replace function public.mis_trabajo(p_emp bigint, p_fecha date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.mis_items(p_emp, p_fecha))
      or exists (select 1 from public.pos_orders o where o.closed_by = p_emp and o.status = 'cobrada' and not coalesce(o.premio, false)
                 and o.closed_at >= public.mis_turno_ini(p_fecha) and o.closed_at < public.mis_turno_ini(p_fecha + 1))
$$;

-- Las cuentas que una persona cobró en un día (las cajeras): sin premios de la máquina, cortesías en Ref 0, Yummy ni
-- consumo del personal, como la regla de las misiones (auditoría 25/11, e3: misiones de caja que dependen de la cajera)
create or replace function public.mis_cobradas(p_emp bigint, p_fecha date)
returns table (order_id bigint, kind text, cliente boolean)
language sql stable security definer set search_path = public as $$
  select o.id, o.kind, o.customer_id is not null from public.pos_orders o
  where o.closed_by = p_emp and o.status = 'cobrada' and not coalesce(o.premio, false)
    and o.closed_at >= public.mis_turno_ini(p_fecha) and o.closed_at < public.mis_turno_ini(p_fecha + 1)
    and coalesce(o.channel, 'propio') <> 'yummy'
    and not exists (select 1 from public.pos_payments p where p.order_id = o.id and p.method in ('cuenta', 'yummy'))
    and (select t.total from public.pos_totals(o.id) t) > 0
$$;

-- Cuánto lleva y cuánto pide la misión: {"actual": 2, "meta": 3}
create or replace function public.mis_medir(p_emp bigint, p_fecha date, p_tipo text, p_params jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare n numeric := coalesce((p_params ->> 'n')::numeric, 1); v_monto numeric := coalesce((p_params ->> 'monto')::numeric, 0);
  a numeric := 0; m numeric := n; x record; nombres text[]; desde int := (p_params ->> 'desde')::int; hasta int := (p_params ->> 'hasta')::int;
  dia0 timestamptz := public.mis_turno_ini(p_fecha); dia1 timestamptz := public.mis_turno_ini(p_fecha + 1);   -- el día de turno (P5)
  meta numeric; previo numeric;
begin
  if p_params ? 'nombres' then select array_agg(value) into nombres from jsonb_array_elements_text(p_params -> 'nombres'); end if;
  if coalesce((p_params ->> 'semana')::boolean, false) then
    nombres := array[nullif(public.mis_ajustes() ->> 'plato_semana', '')];
  end if;
  case p_tipo
  when 'comandas' then
    -- (la hora del turno: pasada la medianoche sigue la noche, 24, 25…; las 00:20 no son «antes de las 3 p. m.»)
    select count(*) into a from public.mis_comandas(p_emp, p_fecha) c
    where c.monto >= v_monto
      and (desde is null or extract(hour from (c.cerrada at time zone 'America/Caracas') - interval '6 hours') + 6 >= desde)
      and (hasta is null or extract(hour from (c.cerrada at time zone 'America/Caracas') - interval '6 hours') + 6 < hasta);
  when 'atendidas' then select count(*) into a from public.mis_comandas(p_emp, p_fecha);
  when 'ventas' then a := round(public.mis_venta_dia(p_emp, p_fecha), 2); m := v_monto;
  when 'unidades' then
    select coalesce(sum(i.qty), 0) into a from public.mis_items(p_emp, p_fecha) i
    where (not p_params ? 'cat' or i.cat = p_params ->> 'cat')
      and (not coalesce((p_params ->> 'grande')::boolean, false) or i.variant ilike 'gr%')
      and (not coalesce((p_params ->> 'extras')::boolean, false) or i.es_extra)
      and (not coalesce((p_params ->> 'promo')::boolean, false) or i.promo <> '')
      and (nombres is null or i.nombre = any (nombres));
  when 'distintos' then
    select count(distinct i.dish_id) into a from public.mis_items(p_emp, p_fecha) i where i.cat = p_params ->> 'cat';
  when 'secciones' then
    select count(distinct i.cat) into a from public.mis_items(p_emp, p_fecha) i
    where i.cat in ('Entradas', 'Ramen', 'Sushi', 'Especiales', 'Postres', 'Bebidas');
  when 'comandas_con' then
    select count(*) into a from public.mis_comandas(p_emp, p_fecha) c
    where case p_params ->> 'con' when 'postre' then c.postres >= 1 when '2postres' then c.postres >= 2
               when 'postres' then c.postres >= coalesce((p_params ->> 'min')::numeric, 2)
               when 'bebida_ramen' then c.bebida and c.ramen when 'completa' then c.entrada and c.ramen and c.bebida and c.postres >= 1 else false end;
  when 'promedio' then
    select case when count(*) >= coalesce((p_params ->> 'minimo')::int, 1) then round(avg(c.monto), 2) else 0 end into a
    from public.mis_comandas(p_emp, p_fecha) c;
    m := v_monto;
  when 'primera' then
    select coalesce((select c.monto from public.mis_comandas(p_emp, p_fecha) c order by c.cerrada limit 1), 0) into a; m := v_monto;
  when 'platos_comanda' then
    select count(*) into a from public.mis_comandas(p_emp, p_fecha) c where c.platos >= coalesce((p_params ->> 'platos')::numeric, 1);
  when 'vs_ayer', 'vs_semana' then
    -- «ayer»: el último día anterior en que vendió algo (máximo una semana atrás); «la semana»: el promedio de los días que
    -- vendió en los 7 anteriores. Si en esos 7 días no vendió nada (nueva o volviendo de días libres), se compara con su
    -- promedio de los días que vendió en los últimos 28; si tampoco vendió, no hay con qué comparar y ese día no se puede
    -- cumplir: la meta queda vacía, «sin avance» (antes la meta era Ref 0,01 y se regalaba; auditoría 30/11, E5).
    -- Las misiones son del grupo y del día, así que esto se resuelve aquí, en la medición.
    if p_tipo = 'vs_ayer' then
      select z.v into previo from (select g, public.mis_venta_dia(p_emp, p_fecha - g) v from generate_series(1, 7) g) z where z.v > 0 order by z.g limit 1;
    else
      select avg(v) into previo from (select public.mis_venta_dia(p_emp, p_fecha - g) v from generate_series(1, 7) g) z where v > 0;
    end if;
    if previo is null then
      select avg(z.v) into previo from (select r.fecha, sum(r.monto) v from public.mis_items_rango(p_emp, p_fecha - 28, p_fecha - 1) r group by r.fecha) z
      where z.v > 0;
    end if;
    a := public.mis_venta_dia(p_emp, p_fecha); m := round(previo, 2) + 0.01;
  when 'top_ventas' then
    a := public.mis_venta_dia(p_emp, p_fecha);
    select coalesce(max(public.mis_venta_dia(e.id, p_fecha)), 0) into m from public.employees e where public.mis_juega(e.id) and e.id <> p_emp;
    m := greatest(m + 0.01, 0.01);
  when 'equipo_meta' then
    meta := (public.meta_dia(p_fecha) ->> 'meta')::numeric;
    a := coalesce((public.meta_dia(p_fecha) ->> 'vendido')::numeric, 0);
    m := case when meta is null then 1e12 else round(meta * coalesce((p_params ->> 'pct')::numeric, 100) / 100, 2) end;
  when 'equipo_unidades' then
    select coalesce(sum(i.qty), 0) into a from public.employees e cross join lateral public.mis_items(e.id, p_fecha) i
    where public.mis_juega(e.id) and (not p_params ? 'cat' or i.cat = p_params ->> 'cat');
  when 'sellos' then
    select count(*) into a from public.pos_orders o where o.closed_by = p_emp and o.status = 'cobrada' and o.sello
      and o.closed_at >= dia0 and o.closed_at < dia1;
  when 'clientes_nuevos' then
    -- Cada cliente nuevo (registrado ese día) cuenta una sola vez: para la mesera, si ella abrió la mesa (la #61); para la
    -- cajera, si ella cobró la cuenta (la #98, «al cobrar»). Antes contaba para quien cobró y para cada una que anotó en el
    -- pedido, y la caja se llevaba casi todos (auditoría 30/11, E4).
    select count(distinct o.customer_id) into a from public.pos_orders o join public.customers k on k.id = o.customer_id
    where o.status = 'cobrada' and o.closed_at >= dia0 and o.closed_at < dia1 and k.created_at >= dia0 and k.created_at < dia1
      and case when public.mis_grupo(p_emp) = 'cajeras' then o.closed_by = p_emp else o.opened_by = p_emp end;
  when 'para_llevar' then select count(*) into a from public.mis_comandas(p_emp, p_fecha) c where c.kind = 'llevar';
  when 'delivery' then
    select count(*) into a from public.pos_orders o where o.kind = 'delivery' and coalesce(o.channel, 'propio') = 'propio' and o.status = 'cobrada'
      and (o.opened_by = p_emp or o.closed_by = p_emp) and o.closed_at >= dia0 and o.closed_at < dia1;
  when 'rapidas' then
    select count(*) into a from public.mis_comandas(p_emp, p_fecha) c
    where c.enviada is not null and c.enviada - c.abierta <= make_interval(mins => coalesce((p_params ->> 'minutos')::int, 5));
  when 'express' then
    select count(*) into a from public.mis_comandas(p_emp, p_fecha) c
    where c.cerrada - c.abierta <= make_interval(mins => coalesce((p_params ->> 'minutos')::int, 30));
  when 'sin_anulaciones' then
    -- 1 si trabajó y no le anularon nada en el día
    select case when exists (select 1 from public.mis_items(p_emp, p_fecha)) and not exists (
             select 1 from public.pos_items i where i.created_by = p_emp and i.status = 'anulado' and i.voided_at >= dia0 and i.voided_at < dia1)
           then 1 else 0 end into a;
    m := 1;
  when 'proporcion' then
    -- al cierre: postre en al menos «pct» % de sus comandas, con un mínimo de comandas (la 45)
    select case when count(*) >= coalesce((p_params ->> 'minimo')::int, 1)
                 and count(*) filter (where c.postres >= 1) * 100 >= coalesce((p_params ->> 'pct')::numeric, 50) * count(*) then 1 else 0 end
      into a from public.mis_comandas(p_emp, p_fecha) c;
    m := 1;
  when 'vuelven' then
    -- clientes que ya habían venido antes (con «visitas»: los que llegan a esa visita o más), en los pedidos de hoy de sus mesas
    -- (las 63, 64 y 65; los clientes salen de los datos que se piden al cobrar)
    select count(distinct o.customer_id) into a from public.pos_orders o
    where o.customer_id is not null and o.status = 'cobrada' and o.closed_at >= dia0 and o.closed_at < dia1
      and o.opened_by = p_emp
      and (select count(*) from public.pos_orders o2 where o2.customer_id = o.customer_id and o2.status = 'cobrada' and o2.closed_at < o.closed_at)
          >= coalesce((p_params ->> 'visitas')::int, 2) - 1;
  when 'opiniones' then
    -- opiniones que los clientes respondieron hoy (QR del recibo), con «estrellas» o más, de pedidos de sus mesas (la 69)
    select count(*) into a from public.opiniones op
    where op.answered_at >= dia0 and op.answered_at < dia1 and op.rating >= coalesce((p_params ->> 'estrellas')::int, 5)
      and exists (select 1 from public.pos_orders oo where oo.id = op.order_id and oo.opened_by = p_emp);
  when 'nombrada' then
    -- una opinión de hoy, de un pedido suyo, que dice su nombre (el primero, como palabra entera) (la 72)
    select count(*) into a from public.opiniones op
    where op.answered_at >= dia0 and op.answered_at < dia1 and op.comment <> ''
      and exists (select 1 from public.pos_orders oo where oo.id = op.order_id and oo.opened_by = p_emp)
      and op.comment ~* ('\m' || regexp_replace(split_part(trim(coalesce((select e.name from public.employees e where e.id = p_emp), '')), ' ', 1),
                                                 '([^[:alnum:]])', '\\\1', 'g') || '\M');
  when 'sin_quejas' then
    -- al cierre: al menos «minimo» opiniones de hoy en sus pedidos y ninguna de 3 estrellas o menos (la 73)
    select case when count(*) >= coalesce((p_params ->> 'minimo')::int, 2) and count(*) filter (where op.rating <= 3) = 0 then 1 else 0 end
      into a from public.opiniones op
    where op.answered_at >= dia0 and op.answered_at < dia1 and op.rating is not null
      and exists (select 1 from public.pos_orders oo where oo.id = op.order_id and oo.opened_by = p_emp);
    m := 1;
  when 'racha' then
    -- días de trabajo seguidos, hasta hoy, en que cumplió la misión de «nivel» (o al menos una, si no dice nivel) (las 91 y 92).
    -- Cuenta como día de trabajo el día en que anotó o cobró algo; la racha se completa cuando hoy también está cumplido.
    -- Pedir un premio de la máquina no es trabajar (auditoría 3/12, P9: en su día libre le cortaba la racha): cuentan los
    -- platos con precio en pedidos que no son premios ni se anularon, y las cuentas cobradas que no son premios, como en
    -- mis_trabajo y mis_dias_trabajados.
    m := coalesce((p_params ->> 'dias')::numeric, 3);
    declare dia date; hoy_ok boolean := false; rid bigint; relojes bigint[] := '{}';
    begin
      for dia in
        select z.d from (
          select public.pos_dia_turno(i.created_at) d from public.pos_items i join public.pos_orders o on o.id = i.order_id
          where i.created_by = p_emp and i.status <> 'anulado' and i.unit_price > 0 and not coalesce(o.premio, false) and o.status <> 'anulada'
            and i.created_at >= public.mis_turno_ini(p_fecha - 30) and i.created_at < dia1
          union
          select public.pos_dia_turno(o.closed_at) from public.pos_orders o
          where o.closed_by = p_emp and o.status = 'cobrada' and not coalesce(o.premio, false)
            and o.closed_at >= public.mis_turno_ini(p_fecha - 30) and o.closed_at < dia1
          union select p_fecha) z
        order by z.d desc
      loop
        if exists (select 1 from public.mis_logros l where l.employee_id = p_emp and l.fecha = dia
                   and (not p_params ? 'nivel' or l.nivel = (p_params ->> 'nivel')::int)) then
          a := a + 1;
          if dia = p_fecha then hoy_ok := true; end if;
        elsif dia <> p_fecha then
          -- Reloj de arena (comodín): un día sin cumplir no corta la racha si un reloj suyo cubre ese día (uno por reloj)
          select rj.id into rid from public.com_compras rj where rj.employee_id = p_emp and rj.efecto = 'reloj' and dia between rj.desde and rj.hasta
            and not (rj.id = any (relojes)) order by rj.id limit 1;
          exit when rid is null;
          relojes := relojes || rid;
        end if;
        exit when a >= m;
      end loop;
      if not hoy_ok then a := least(a, m - 1); end if;
    end;
  when 'cierre_cuadrado' then
    -- al cierre (cajera): cerró la caja de ese día, contó algo y la diferencia total quedó por debajo de «monto» Ref (la 97).
    -- Todo lo que se cuenta en la gaveta y tenía dinero esperado tiene que estar contado: cerrando con el efectivo «sin
    -- contar» la diferencia contada daba 0 y la ganaba (auditoría 3/12, P2). Lo que va a cuenta del personal y lo de Yummy
    -- por cobrar no se cuentan.
    select case when exists (
             select 1 from public.pos_sessions s
             where s.closed_by = p_emp and s.status = 'cerrada' and public.pos_dia_turno(s.opened_at) = p_fecha
               and exists (select 1 from jsonb_object_keys(s.counted) k where k not like '\_%' and jsonb_typeof(s.counted -> k) = 'number')
               and not exists (select 1 from jsonb_each(case when jsonb_typeof(s.expected) = 'object' then s.expected else '{}'::jsonb end) esp
                               where esp.key in ('efectivo_usd', 'efectivo_bs', 'pago_movil', 'punto_debito', 'punto_credito', 'zelle', 'binance', 'paypal')
                                 and jsonb_typeof(esp.value) = 'number' and abs((esp.value #>> '{}')::numeric) >= 0.01
                                 and jsonb_typeof(s.counted -> esp.key) is distinct from 'number')
               and (select coalesce(sum(abs((s.counted ->> k)::numeric - coalesce((s.expected ->> k)::numeric, 0))
                              / case when k in ('efectivo_bs', 'pago_movil', 'punto_debito', 'punto_credito') then nullif(public.pos_rate(), 0) else 1 end), 0)
                    from jsonb_object_keys(s.counted) k where k not like '\_%' and jsonb_typeof(s.counted -> k) = 'number')
                   < coalesce((p_params ->> 'monto')::numeric, 1))
           then 1 else 0 end into a;
    m := 1;
  when 'sin_bajas' then
    -- al cierre: 1 si cerró al menos «minimo» comandas y ninguna suya quedó por debajo de «monto»
    select case when count(*) >= coalesce((p_params ->> 'minimo')::int, 1) and min(c.monto) >= v_monto then 1 else 0 end into a
    from public.mis_comandas(p_emp, p_fecha) c;
    m := 1;
  when 'cobradas' then
    -- cuentas que ella cobró (las cajeras); con «kind», solo las de ese tipo (para llevar); con «cliente», solo las que
    -- llevan los datos del cliente (#108 a #112)
    select count(*) into a from public.mis_cobradas(p_emp, p_fecha) k
    where (not p_params ? 'kind' or k.kind = p_params ->> 'kind') and (not coalesce((p_params ->> 'cliente')::boolean, false) or k.cliente);
  when 'cobradas_datos' then
    -- al cierre: los datos del cliente en «pct» % o más de las cuentas que cobró, con un mínimo de cuentas (#113)
    select case when count(*) >= coalesce((p_params ->> 'minimo')::int, 1)
                 and count(*) filter (where k.cliente) * 100 >= coalesce((p_params ->> 'pct')::numeric, 90) * count(*) then 1 else 0 end
      into a from public.mis_cobradas(p_emp, p_fecha) k;
    m := 1;
  else a := 0; m := 1e12;  -- todavía no se puede medir
  end case;
  return jsonb_build_object('actual', coalesce(a, 0), 'meta', m);
end $$;

-- Las misiones del cierre (y el Duelo) se miden una sola vez por día de turno, con el último cierre de caja del día (Edgar,
-- 3/12; auditoría 3/12, P1). Antes se medían en cada cierre, como si el día hubiera terminado: si la caja se cerraba a
-- media tarde (un cambio de turno) y se volvía a abrir, «Sé quien más vende del día» la ganaba una maid en el primer
-- cierre y otra en el segundo, y las demás se daban con lo vendido hasta media tarde.
-- Los días de turno que ya tuvieron su último cierre:
create table if not exists public.mis_cierres (
  fecha date primary key,
  at    timestamptz not null default now());

alter table public.mis_cierres enable row level security;

-- ¿Este cierre de caja (a la hora p_at) es el último del día de turno p_fecha? Sí desde media hora antes de la hora de cierre
-- del local (el horario de Gestión › WhatsApp; si cierra pasada la medianoche, la del día siguiente), cuando el día de
-- turno ya terminó o si ese día no tiene horario. Un cierre antes de eso (un cambio de turno) deja las misiones del cierre
-- para el último cierre del día o, si no lo hay, para el día siguiente.
create or replace function public.mis_cierre_final(p_fecha date, p_at timestamptz default now()) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare h jsonb; abre time; cierra time;
begin
  if public.pos_dia_turno(p_at) > p_fecha then return true; end if;
  select s.hours -> extract(dow from p_fecha)::int::text into h from public.wa_settings s where s.id = 1;
  if h is null or jsonb_typeof(h) <> 'array' or coalesce(jsonb_typeof(h -> 1), '') <> 'string' then return true; end if;
  begin
    abre := coalesce((h ->> 0)::time, time '00:00'); cierra := (h ->> 1)::time;
  exception when others then return true;   -- un horario mal escrito: como antes, cada cierre cuenta
  end;
  return p_at >= ((p_fecha + case when cierra <= abre then 1 else 0 end) + cierra) at time zone 'America/Caracas' - interval '30 minutes';
end $$;

-- ¿Ya se pueden medir las misiones del cierre de ese día de turno? Cuando el día ya terminó, o cuando ya tuvo su último
-- cierre y no quedó otra caja abierta de ese día
create or replace function public.mis_dia_cerrado(p_fecha date) returns boolean
language sql stable security definer set search_path = public as $$
  select p_fecha < public.mis_hoy()
      or (exists (select 1 from public.mis_cierres c where c.fecha = p_fecha)
          and not exists (select 1 from public.pos_sessions s where s.status = 'abierta' and public.pos_dia_turno(s.opened_at) = p_fecha)) $$;

create or replace function public.mis_pendientes_revisar(p_emp bigint) returns void
language plpgsql security definer set search_path = public as $$
declare pf date;
begin
  for pf in select fecha from public.mis_pendientes where employee_id = p_emp and public.mis_dia_cerrado(fecha) order by fecha limit 3 loop
    if public.mis_revisar(p_emp, pf, true) >= 0 then delete from public.mis_pendientes where employee_id = p_emp and fecha = pf; end if;
  end loop;
end $$;

-- Devuelve las misiones nuevas cumplidas, o -1 si no pudo revisar (otra tablet estaba revisando a esta maid)
create or replace function public.mis_revisar(p_emp bigint, p_fecha date, p_cierre boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare d record; r jsonb; lid bigint; nuevos int := 0;
begin
  if not public.mis_juega(p_emp) or not coalesce((public.mis_ajustes() ->> 'activo')::boolean, true) then return 0; end if;
  if not public.mis_candado('mis_revisar', p_emp) then return -1; end if;
  perform public.com_asignar(p_emp, p_fecha);   -- las misiones extra de los pergaminos de ese día
  for d in select * from public.com_misiones(p_emp, p_fecha) order by slot loop
    if exists (select 1 from public.mis_logros where employee_id = p_emp and fecha = p_fecha and nivel = d.slot) then continue; end if;
    if public.mis_tipo_opinion(d.tipo) then continue; end if;   -- las de opiniones no dan puntos (en pausa, i17)
    if public.mis_tipo_cierre(d.tipo) and not p_cierre then continue; end if;
    -- «Sé quien más vende del día» se da a una sola por día: si la caja se reabre después del último cierre, no se le
    -- vuelve a dar a otra (P1)
    if d.tipo = 'top_ventas' and public.mis_top_ventas_dado(p_fecha, p_emp) then continue; end if;
    if (d.tipo like 'equipo_%' or public.mis_tipo_cierre(d.tipo)) and not public.mis_trabajo(p_emp, p_fecha) then continue; end if;
    r := public.mis_medir_seguro(p_emp, p_fecha, d.tipo, d.params);
    if (r ->> 'actual')::numeric >= (r ->> 'meta')::numeric then
      insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos) values (p_emp, p_fecha, d.slot, d.texto, d.puntos)
        on conflict do nothing returning id into lid;
      if lid is not null then
        insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, d.puntos, 'mision', lid);
        insert into public.mis_fichas (employee_id, delta, motivo, ref_id) values (p_emp, 1, 'mision', lid);
        perform public.com_premiar(p_emp, p_fecha, d.nivel, d.puntos, lid);   -- comodines: ×2, ×3 y +1 (van aparte)
        nuevos := nuevos + 1;
      end if;
    end if;
  end loop;
  perform public.com_hora_feliz(p_emp, p_fecha);
  perform public.com_bandera(p_emp, p_fecha);
  return nuevos;
end $$;

-- Al cobrar un pedido: se revisan las misiones de quienes anotaron, abrieron o cobraron ese pedido.
-- Nunca frena un cobro (revisión del 25/11): cualquier problema se ignora, no espera candados de otras tablets y tiene
-- un tope de 1 segundo. Las demás maids (equipo, bandera) se revisan solas en su tablet cada 30 s y al cerrar la caja.
-- Cada maid va por su cuenta: si la revisión de una falla, las demás igual reciben lo suyo (tercer revisor, 25/11).
create or replace function public.mis_tras_cobro() returns trigger
language plpgsql security definer set search_path = public as $$
declare f date; e bigint; t0 timestamptz := clock_timestamp();
begin
  begin
    perform set_config('ichiraku.mis_sin_espera', '1', true);
    f := public.pos_dia_turno(new.closed_at);   -- el día de turno (P5): la mesa cobrada a las 00:20 es del día anterior
    begin perform public.mis_asignar(f); exception when others then null; end;
    for e in
      select distinct x from (
        select i.created_by x from public.pos_items i where i.order_id = new.id
        union select new.opened_by union select new.closed_by) z
      where x is not null
    loop
      exit when clock_timestamp() - t0 > interval '1 second';
      begin perform public.mis_revisar(e, f, false); exception when others then null; end;
    end loop;
  exception when others then null;
  end;
  perform set_config('ichiraku.mis_sin_espera', '', true);
  return null;
end $$;

-- Al cerrar la caja: si es el último cierre del día de turno (mis_cierre_final), se miden las misiones del final del día
-- para todas las que trabajaron y se resuelve el Duelo; si no (un cambio de turno), quedan pendientes para el último
-- cierre (P1). También se miden las pendientes de días anteriores (ya terminaron). Nunca frena el cierre: no espera
-- candados y tiene un tope de 2 segundos; las que no alcance quedan pendientes y las revisa su tablet.
-- Las pendientes se anotan primero y aparte, y cada maid va por su cuenta: si la revisión de una falla, las demás igual
-- quedan revisadas y la suya la termina su tablet (tercer revisor, 25/11).
create or replace function public.mis_tras_cierre() returns trigger
language plpgsql security definer set search_path = public as $$
declare f date; e record; t0 timestamptz := clock_timestamp(); fin boolean;
begin
  perform set_config('ichiraku.mis_sin_espera', '1', true);
  f := public.pos_dia_turno(new.opened_at);
  begin fin := public.mis_cierre_final(f, now()); exception when others then fin := true; end;
  begin
    delete from public.mis_pendientes where fecha < f - 7;
    insert into public.mis_pendientes (employee_id, fecha) select id, f from public.employees where public.mis_juega(id) on conflict do nothing;
    -- (si no es el último, el que se creyó último no lo era: la caja se volvió a abrir ese día)
    if fin then insert into public.mis_cierres (fecha) values (f) on conflict (fecha) do update set at = now();
    else delete from public.mis_cierres where fecha = f; end if;
  exception when others then null;
  end;
  begin
    for e in select p.employee_id, p.fecha from public.mis_pendientes p where p.fecha < f or (fin and p.fecha = f) order by p.fecha, p.employee_id loop
      exit when clock_timestamp() - t0 > interval '2 seconds';
      begin
        if public.mis_revisar(e.employee_id, e.fecha, true) >= 0 then delete from public.mis_pendientes where employee_id = e.employee_id and fecha = e.fecha; end if;
      exception when others then null;
      end;
    end loop;
    -- Duelo amistoso: quién vendió más ese día (con el último cierre; si no, al día siguiente, mis_estado)
    if fin and clock_timestamp() - t0 < interval '2 seconds' then perform public.com_resolver_duelos(f); end if;
  exception when others then null;
  end;
  perform set_config('ichiraku.mis_sin_espera', '', true);
  return null;
end $$;

-- El nivel que dan las estrellas más altas a las que llegó (con los niveles de los ajustes)
create or replace function public.mis_nivel_de(p_maximo int) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from jsonb_array_elements_text(coalesce(public.mis_ajustes() -> 'estrellas_niveles', '[3, 8, 15, 30, 50]'::jsonb)) x
  where x::int <= coalesce(p_maximo, 0) $$;

-- El nivel más alto que alcanzó cada maid (auditoría 3/12, P6). Solo sube: el nivel de una maid es el mayor entre este y
-- el que dan sus estrellas. Antes se recalculaba con las notas de hoy, y si un cliente cambiaba su 5 por un 1 la maid
-- perdía un nivel que ya había ganado (y lo que abre: la ventana premium, las cartas, los regalos de nivel). Se guarda
-- cada vez que un cliente da o cambia una opinión y cada vez que la tablet le muestra su nivel.
create table if not exists public.mis_estrellas_max (
  employee_id bigint primary key references public.employees(id) on delete cascade,
  nivel       int not null default 0,
  at          timestamptz not null default now());

alter table public.mis_estrellas_max enable row level security;

create or replace function public.mis_estrellas_guardar(p_emps bigint[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.mis_estrellas_max (employee_id, nivel)
  select e.employee_id, public.mis_nivel_de(e.maximo) from public.mis_estrellas_todas(public.mis_hoy()) e
  where e.employee_id = any (coalesce(p_emps, '{}')) and public.mis_nivel_de(e.maximo) > 0
  on conflict (employee_id) do update set nivel = excluded.nivel, at = now() where mis_estrellas_max.nivel < excluded.nivel;
end $$;

-- Al dar o cambiar una opinión: el nivel de las maids que atendieron esa mesa (nunca frena la opinión del cliente)
create or replace function public.mis_estrellas_tras_opinion() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    perform public.mis_estrellas_guardar(public.opinion_atendieron(new.order_id));
  exception when others then null;
  end;
  return null;
end $$;

drop trigger if exists mis_estrellas_tras_opinion on public.opiniones;

create trigger mis_estrellas_tras_opinion after insert or update of rating on public.opiniones
  for each row when (new.rating is not null and new.order_id is not null) execute function public.mis_estrellas_tras_opinion();

-- Al instalar: el nivel que cada una tiene hoy queda guardado (desde aquí solo sube)
do $$ begin perform public.mis_estrellas_guardar(array(select id from public.employees)); end $$;

-- Para la tablet: total, las del mes, el nivel (con su nombre) y cuántas faltan para el siguiente
create or replace function public.mis_estrellas(p_emp bigint, p_fecha date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r record; niv int[]; n int; sig int;
  nombres text[] := array['Debut', 'Idol del local', 'Estrella', 'Superestrella', 'Leyenda'];
begin
  select array_agg(x::int order by x::int) into niv
  from jsonb_array_elements_text(coalesce(public.mis_ajustes() -> 'estrellas_niveles', '[3, 8, 15, 30, 50]'::jsonb)) x;
  select * into r from public.mis_estrellas_todas(p_fecha) e where e.employee_id = p_emp;
  -- El nivel no baja: el mayor entre el que dan sus estrellas y el más alto que ya alcanzó (P6)
  n := greatest((select count(*) from unnest(niv) v where v <= coalesce(r.maximo, 0))::int,
                least(coalesce((select g.nivel from public.mis_estrellas_max g where g.employee_id = p_emp), 0), coalesce(array_length(niv, 1), 0)));
  sig := niv[n + 1];
  return jsonb_build_object('total', coalesce(r.total, 0), 'mes', coalesce(r.mes, 0), 'nivel', n,
    'nombre', case when n > 0 then nombres[least(n, 5)] else '' end,
    'siguiente', sig, 'siguiente_nombre', case when sig is not null then nombres[least(n + 1, 5)] end,
    'falta', case when sig is not null then greatest(1, sig - coalesce(r.total, 0)) end,
    'niveles', to_jsonb(niv), 'nombres', to_jsonb(nombres));
end $$;

-- Días trabajados hasta ese día: los días en que anotó algo que se cobró o cobró una cuenta (un premio de la máquina no
-- cuenta). Los regalos de los niveles altos de estrellas los piden además de las estrellas (auditoría 30/11, E3).
create or replace function public.mis_dias_trabajados(p_emp bigint, p_fecha date) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from (
    select public.pos_dia_turno(o.closed_at) from public.pos_items i join public.pos_orders o on o.id = i.order_id
    where i.created_by = p_emp and i.status <> 'anulado' and i.unit_price > 0 and o.status = 'cobrada' and not coalesce(o.premio, false)
      and o.closed_at < public.mis_turno_ini(p_fecha + 1)
    union
    select public.pos_dia_turno(o.closed_at) from public.pos_orders o
    where o.closed_by = p_emp and o.status = 'cobrada' and not coalesce(o.premio, false)
      and o.closed_at < public.mis_turno_ini(p_fecha + 1)) d $$;

-- Para la tablet: «yo» marca a quien pregunta
create or replace function public.mis_ranking(p_fecha date, p_emp bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('puesto', r.puesto, 'nombre', r.nombre, 'puntos', r.puntos, 'yo', r.employee_id = p_emp,
                                               'estrellas', coalesce(s.total, 0),
                                               'corona', public.mis_mejora_ok(r.employee_id, p_fecha, 'corona',
                                                 greatest(public.mis_nivel_de(s.maximo),
                                                          coalesce((select g.nivel from public.mis_estrellas_max g where g.employee_id = r.employee_id), 0))),
                                               'insignias', coalesce((select jsonb_agg(distinct c.datos ->> 'insignia') from public.com_compras c
                                                                      where c.employee_id = r.employee_id and c.efecto = 'insignia'), '[]'::jsonb))
                            order by r.puesto, r.nombre), '[]'::jsonb)
  from public.mis_ranking_filas(p_fecha) r left join public.mis_estrellas_todas(p_fecha) s on s.employee_id = r.employee_id
$$;

-- El mes tiene que estar contado completo antes de repartir (auditoría 25/11, s2): mientras siga abierta una caja de ese mes
-- (su cierre todavía no midió las misiones del último día) no se reparte; las misiones del cierre que quedaron pendientes
-- de ese mes se revisan aquí primero, y si alguna no se pudo revisar, el premio espera a la próxima vez.
create or replace function public.mis_top_revisar(p_fecha date) returns void
language plpgsql security definer set search_path = public as $$
declare v_mes date := (date_trunc('month', p_fecha) - interval '1 month')::date; v_fin date := date_trunc('month', p_fecha)::date;
  premios jsonb := public.mis_ajustes() -> 'premios_top'; pend record; espera text;
begin
  if exists (select 1 from public.pos_kv where key = 'top_maid' and (value ->> 'mes')::date >= v_mes) then return; end if;
  if exists (select 1 from public.pos_sessions s where s.status = 'abierta' and s.opened_at < public.mis_turno_ini(v_fin)) then return; end if;
  perform pg_advisory_xact_lock(hashtext('mis_top_revisar'));
  if exists (select 1 from public.pos_kv where key = 'top_maid' and (value ->> 'mes')::date >= v_mes) then return; end if;
  -- (sin esperar candados: si otra tablet está revisando a esa maid, queda pendiente y se reparte en la próxima vuelta)
  espera := current_setting('ichiraku.mis_sin_espera', true);
  perform set_config('ichiraku.mis_sin_espera', '1', true);
  for pend in select p.employee_id, p.fecha from public.mis_pendientes p where p.fecha >= v_mes and p.fecha < v_fin order by p.fecha, p.employee_id loop
    begin
      if public.mis_revisar(pend.employee_id, pend.fecha, true) >= 0 then
        delete from public.mis_pendientes where employee_id = pend.employee_id and fecha = pend.fecha;
      end if;
    exception when others then null;
    end;
  end loop;
  perform set_config('ichiraku.mis_sin_espera', coalesce(espera, ''), true);
  if exists (select 1 from public.mis_pendientes where fecha >= v_mes and fecha < v_fin) then return; end if;
  with ins as (
    insert into public.mis_top_premios (mes, employee_id, puesto, puntos, nombre)
    select v_mes, r.employee_id, r.puesto, (premios ->> (r.puesto - 1))::int, r.nombre
    from public.mis_ranking_filas(v_mes) r
    where r.puesto <= 3 and coalesce((premios ->> (r.puesto - 1))::int, 0) > 0
    on conflict (mes, employee_id) do nothing
    returning id, employee_id, puntos)
  insert into public.mis_puntos (employee_id, delta, motivo, ref_id) select employee_id, puntos, 'top_maid', id from ins;
  insert into public.pos_kv (key, value) values ('top_maid', jsonb_build_object('mes', v_mes))
  on conflict (key) do update set value = excluded.value, updated_at = now();
end $$;

-- Unidades que quedan esta semana de un premio que rota (null: los demás no se acaban)
create or replace function public.tienda_quedan(p_item bigint, p_fecha date) returns int
language sql stable security definer set search_path = public as $$
  select case when t.ventana = 'rota' then greatest(0,
           coalesce(t.por_semana, (public.mis_ajustes() ->> 'rota_por_semana')::int, 5)
           - (select count(*) from public.tienda_canjes c where c.item_id = t.id and c.estado <> 'rechazado'
                and public.pos_dia_turno(c.at) between public.tienda_lunes(p_fecha) and public.tienda_lunes(p_fecha) + 6)::int) end
  from public.tienda_items t where t.id = p_item
$$;

-- Lo que llevan gastado todas en el mes (insumos de los premios que salieron)
create or replace function public.tienda_gasto_mes(p_fecha date) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(c.costo), 0) from public.tienda_canjes c
  where c.estado <> 'rechazado' and c.at >= public.mis_turno_ini(date_trunc('month', p_fecha)::date)
    and c.at < public.mis_turno_ini((date_trunc('month', p_fecha) + interval '1 month')::date)
$$;

-- Cómo va una maid con los topes de la máquina
create or replace function public.tienda_limites(p_emp bigint, p_fecha date) returns jsonb
language sql stable security definer set search_path = public as $$
  with aj as (select public.mis_ajustes() a),
  c as (select * from public.tienda_canjes where employee_id = p_emp and estado <> 'rechazado')
  select jsonb_build_object(
    'canjes_hoy', (select count(*) from c where public.pos_dia_turno(c.at) = p_fecha),   -- el día de turno (P5)
    -- Mejora de nivel (Edgar, 25/11): desde el nivel 4 de estrellas (y 30 días trabajados), un premio más al día
    'canjes_dia', (select coalesce((a ->> 'canjes_dia')::int, 2) from aj)
                  + case when public.mis_mejora_ok(p_emp, p_fecha, 'canje') then 1 else 0 end,
    'grande_puntos', (select coalesce((a ->> 'grande_puntos')::int, 15) from aj),
    'grande_semana', (select count(*) from c where not c.regalo
                        and coalesce(public.tienda_puntos(c.item_id), c.puntos) >= (select coalesce((a ->> 'grande_puntos')::int, 15) from aj)
                        and public.pos_dia_turno(c.at) between public.tienda_lunes(p_fecha) and public.tienda_lunes(p_fecha) + 6),
    'grandes_semana', (select coalesce((a ->> 'grandes_semana')::int, 1) from aj),
    'gasto_mes', public.tienda_gasto_mes(p_fecha),
    'tope_mes', (select nullif(coalesce((a ->> 'tope_mes_usd')::numeric, 0), 0) from aj),
    -- Nivel 4 de estrellas y 30 días trabajados (mejora «gratis»): un premio gratis, una sola vez
    'regalo', public.mis_mejora_ok(p_emp, p_fecha, 'gratis')
              and not exists (select 1 from public.tienda_canjes x where x.employee_id = p_emp and x.regalo and x.estado <> 'rechazado'))
$$;

-- ¿Otra maid ya ganó ese día una misión «Sé quien más vende del día»? (se da a una sola por día; P1)
create or replace function public.mis_top_ventas_dado(p_fecha date, p_emp bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.mis_logros l
                 where l.fecha = p_fecha and l.employee_id <> p_emp
                   and exists (select 1 from public.com_misiones(l.employee_id, p_fecha) d where d.slot = l.nivel and d.tipo = 'top_ventas')) $$;

-- Control de consola (el duelo): al cerrar la caja (o al día siguiente) se compara lo que vendió cada una ese día DESDE QUE
-- SE COMPRÓ LA CARTA, lo que mandó a cocina después del reto (auditoría 25/11, s5: antes contaba todo el día y se ganaba
-- comprándola al final). Si la retada no trabajó después del reto, se devuelven los puntos.
create or replace function public.com_resolver_duelos(p_fecha date) returns void
language plpgsql security definer set search_path = public as $$
declare c record; va numeric; vb numeric; rival bigint; nom text;
begin
  for c in select * from public.com_compras where efecto = 'duelo' and not usado and desde <= p_fecha order by id for update loop
    rival := (c.datos ->> 'rival')::bigint; nom := coalesce(public.pos_emp_name(rival), 'tu compañera');
    select coalesce(sum(m.monto), 0) into va from public.mis_items(c.employee_id, c.desde) m where m.enviada >= c.at;
    select coalesce(sum(m.monto), 0) into vb from public.mis_items(rival, c.desde) m where m.enviada >= c.at;
    if not exists (select 1 from public.mis_items(rival, c.desde) m where m.enviada >= c.at)
       and not exists (select 1 from public.pos_orders o where o.closed_by = rival and o.status = 'cobrada' and not coalesce(o.premio, false)
                         and o.closed_at >= c.at and o.closed_at < public.mis_turno_ini(c.desde + 1)) then
      update public.com_compras set usado = true, usado_at = now(), datos = datos || jsonb_build_object('resultado', 'no_trabajo') where id = c.id;
      if c.puntos > 0 then insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (c.employee_id, c.puntos, 'comodin_devuelto', c.id); end if;
      insert into public.com_avisos (employee_id, icono, texto)
      values (c.employee_id, '🎮', nom || ' no trabajó después de tu reto: te devolvimos ' || c.puntos || ' puntos');
    else
      update public.com_compras set usado = true, usado_at = now(),
        datos = datos || jsonb_build_object('resultado', case when va > vb then 'gano' else 'perdio' end, 'ventas', va, 'ventas_rival', vb) where id = c.id;
      if va > vb then
        insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (c.employee_id, 4, 'duelo', c.id);
        insert into public.com_avisos (employee_id, icono, texto) values (c.employee_id, '🎮', '¡Ganaste el reto contra ' || nom || '! +4 puntos');
      else
        insert into public.com_avisos (employee_id, icono, texto) values (c.employee_id, '🎮', 'El reto contra ' || nom || ' fue para ella esta vez');
      end if;
    end if;
  end loop;
end $$;

-- Por qué un comodín no se puede comprar ahora (sin contar los puntos): null si se puede
create or replace function public.com_bloqueo(p_emp bigint, p_fecha date, p_comodin int, p_nivel int) returns text
language sql stable security definer set search_path = public as $$
  with r as (select public.com_reglas() j),
  sem as (select c.* from public.com_compras c where c.employee_id = p_emp
            and public.pos_dia_turno(c.at) between public.tienda_lunes(p_fecha) and public.tienda_lunes(p_fecha) + 6)
  select case
    when k.nivel is null or not public.com_listo(k.efecto) then 'no'
    when coalesce((select (j ->> 'vitrina')::int from r), 3) > 0 and not (k.id = any (public.com_sorteo(p_emp, p_fecha, p_nivel))) then 'sorteo'
    when coalesce((select (j ->> 'vitrina')::int from r), 3) > 0
         and exists (select 1 from public.com_compras c where c.employee_id = p_emp and c.comodin_id = k.id
                       and public.pos_dia_turno(c.at) = p_fecha) then 'comprado'
    when coalesce(p_nivel, 0) < k.nivel then 'nivel'
    when (select count(*) from sem) >= coalesce((select (j ->> 'semana')::int from r), 3) then 'semana'
    when exists (select 1 from jsonb_array_elements_text(coalesce((select j -> 'uno_semana' from r), '[]'::jsonb)) u where u::int = k.id)
         and exists (select 1 from sem where sem.comodin_id = k.id) then 'uno_semana'
    when not public.com_instantaneo(k.efecto)
         and exists (select 1 from public.com_compras c where c.employee_id = p_emp and c.comodin_id = k.id and not c.usado and c.hasta >= p_fecha) then 'activo'
    when not public.com_instantaneo(k.efecto) and public.com_ocupados(p_emp, p_fecha) >= coalesce((select (j ->> 'activos')::int from r), 2) then 'activos'
    -- El Control de consola se compra hasta su hora límite (auditoría 25/11, s5), con la hora del turno: pasada la
    -- medianoche (24, 25…) sigue siendo tarde hasta que empieza el turno siguiente (P5). Con 24, sin hora límite.
    when k.efecto = 'duelo' and p_fecha = public.mis_hoy() and public.com_duelo_hasta() < 24
         and extract(hour from (now() at time zone 'America/Caracas') - interval '6 hours') + 6 >= public.com_duelo_hasta() then 'tarde'
    when k.efecto = 'bandera' and exists (select 1 from public.com_compras c where c.efecto = 'bandera' and c.desde = p_fecha) then 'bandera'
    -- La Foto de equipo no se vende si el local ya pasó la meta de hoy por 10 %, lo que ella pide (auditoría 25/11, s7)
    when k.efecto = 'bandera' and (select (m ->> 'meta') is not null and coalesce((m ->> 'vendido')::numeric, 0) >= round((m ->> 'meta')::numeric * 1.10, 2)
                                   from (select public.meta_dia(p_fecha) as m) z) then 'meta'
    when k.efecto = 'insignia'
         and (select count(distinct c.datos ->> 'insignia') from public.com_compras c where c.employee_id = p_emp and c.efecto = 'insignia') >= 3 then 'insignias'
    when k.efecto = 'cambio' and not exists (
           select 1 from public.com_misiones(p_emp, p_fecha) d
           where d.slot between 1 and 3
             and not exists (select 1 from public.mis_logros l where l.employee_id = p_emp and l.fecha = p_fecha and l.nivel = d.slot)) then 'sin_misiones'
  end
  from public.com_catalogo k where k.id = p_comodin
$$;

-- Todo lo de los comodines para la tablet
create or replace function public.com_estado(p_emp bigint, p_fecha date, p_nivel int) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'catalogo', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'nombre', k.nombre, 'texto', k.texto, 'icono', k.icono, 'efecto', k.efecto,
                    'nivel', k.nivel, 'puntos', k.puntos, 'dias', k.dias, 'bloqueo', public.com_bloqueo(p_emp, p_fecha, k.id, p_nivel),
                    'elige', case when k.efecto in ('regalo', 'duelo') then 'companera' when k.efecto = 'insignia' then 'insignia'
                                  when k.efecto = 'cambio' then 'mision' end)
                  order by k.nivel, k.orden)
                from public.com_catalogo k where k.nivel is not null and public.com_listo(k.efecto)
                  and (coalesce((public.com_reglas() ->> 'vitrina')::int, 3) = 0 or k.id = any (public.com_sorteo(p_emp, p_fecha, p_nivel)))), '[]'::jsonb),
    'vitrina', coalesce((public.com_reglas() ->> 'vitrina')::int, 3),
    'activos', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'comodin', c.comodin_id, 'nombre', k.nombre, 'icono', k.icono, 'efecto', c.efecto,
                    'desde', c.desde, 'hasta', c.hasta, 'empieza', c.desde > p_fecha, 'dias', c.hasta - greatest(c.desde, p_fecha) + 1,
                    'ocupa', not public.com_instantaneo(c.efecto),
                    'con', case when c.efecto = 'duelo' then public.pos_emp_name((c.datos ->> 'rival')::bigint) end)
                  order by c.desde, c.hasta, c.id)
                from public.com_compras c join public.com_catalogo k on k.id = c.comodin_id
                where c.employee_id = p_emp and not c.usado and c.hasta >= p_fecha), '[]'::jsonb),
    'reglas', public.com_reglas(),
    'semana', (select count(*) from public.com_compras c where c.employee_id = p_emp
                 and public.pos_dia_turno(c.at) between public.tienda_lunes(p_fecha) and public.tienda_lunes(p_fecha) + 6),
    'ocupados', public.com_ocupados(p_emp, p_fecha),
    'insignias', coalesce((select jsonb_agg(distinct c.datos ->> 'insignia') from public.com_compras c where c.employee_id = p_emp and c.efecto = 'insignia'), '[]'::jsonb),
    -- «anota»: si toma pedidos (las meseras); al Control de consola solo se reta a quien anota (s5)
    'companeras', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'nombre', public.pos_emp_name(e.id), 'anota', public.mis_grupo(e.id) = 'meseras')
                                     order by public.pos_emp_name(e.id))
                  from public.employees e where e.id <> p_emp and public.mis_juega(e.id)), '[]'::jsonb),
    'avisos', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'icono', a.icono, 'texto', a.texto) order by a.at)
                from public.com_avisos a where a.employee_id = p_emp and not a.visto), '[]'::jsonb),
    'hora_feliz', (select coalesce(sum(p.delta), 0) from public.mis_puntos p where p.employee_id = p_emp and p.motivo = 'hora_feliz:' || p_fecha::text),
    'bandera', (select jsonb_build_object('de', public.pos_emp_name(c.employee_id), 'mia', c.employee_id = p_emp,
                  'cumplida', exists (select 1 from public.mis_puntos p where p.motivo = 'bandera' and p.ref_id = c.id and p.employee_id = p_emp))
                from public.com_compras c where c.efecto = 'bandera' and c.desde = p_fecha order by c.id limit 1),
    'duelos', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'reta', c.employee_id = p_emp,
                  'con', public.pos_emp_name(case when c.employee_id = p_emp then (c.datos ->> 'rival')::bigint else c.employee_id end)) order by c.id)
                from public.com_compras c where c.efecto = 'duelo' and c.desde = p_fecha and not c.usado
                  and (c.employee_id = p_emp or (c.datos ->> 'rival')::bigint = p_emp)), '[]'::jsonb),
    'mapa', (select jsonb_build_object('compra', c.id,
                'actual', (select d.texto from public.com_misiones(p_emp, p_fecha) d where d.slot = 2),
                'hecha', exists (select 1 from public.mis_logros l where l.employee_id = p_emp and l.fecha = p_fecha and l.nivel = 2),
                'opciones', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'texto', o.texto
                                || case when coalesce((o.params ->> 'semana')::boolean, false) then ' (' || coalesce(public.mis_ajustes() ->> 'plato_semana', '') || ')' else '' end))
                              from (select x.* from public.com_candidatas(p_emp, p_fecha, 2, 'mapa-' || c.id::text) x limit 3) o), '[]'::jsonb))
             from public.com_compras c
             where c.employee_id = p_emp and c.efecto = 'mapa' and not c.usado and p_fecha between c.desde and c.hasta order by c.id limit 1))
$$;

create or replace function public.mis_estado(p_emp bigint, p_pin text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare f date := public.mis_hoy(); aj jsonb := public.mis_ajustes(); juega boolean; est jsonb; lim jsonb; niv int; extra_id bigint; cupon boolean;
begin
  perform public.pos_auth(p_emp, p_pin);
  juega := public.mis_juega(p_emp);
  if not juega or not coalesce((aj ->> 'activo')::boolean, true) then
    return jsonb_build_object('juega', false, 'activo', coalesce((aj ->> 'activo')::boolean, true));
  end if;
  -- Cada paso por su cuenta: si uno falla (una misión mal configurada, por ejemplo), la tablet igual muestra lo demás
  begin perform public.mis_asignar(f); exception when others then null; end;
  begin perform public.mis_pendientes_revisar(p_emp); exception when others then null; end;   -- lo que el cierre no alcanzó
  begin perform public.com_resolver_duelos(f - 1); exception when others then null; end;   -- duelos de días anteriores
  begin perform public.mis_revisar(p_emp, f, false); exception when others then null; end;
  begin perform public.mis_top_revisar(f); exception when others then null; end;
  begin perform public.mis_estrellas_guardar(array[p_emp]); exception when others then null; end;   -- el nivel que se le muestra queda (P6)
  est := public.mis_estrellas(p_emp, f); niv := coalesce((est ->> 'nivel')::int, 0);
  -- Los días que lleva trabajados y los que piden los regalos de los niveles altos (el carnet le avisa cuántos faltan; E3)
  est := est || jsonb_build_object('dias', public.mis_dias_trabajados(p_emp, f), 'dias_mejoras', public.mis_mejoras_dias());
  lim := public.tienda_limites(p_emp, f);
  extra_id := case when public.mis_mejora('ventana') is not null then public.tienda_vitrina_extra(f) end;
  cupon := not coalesce((lim ->> 'regalo')::boolean, false) and exists (select 1 from public.com_activas(p_emp, f) x where x.efecto = 'cupon');
  return jsonb_build_object(
    'juega', true, 'activo', true, 'fecha', f, 'tipo_dia', public.mis_tipo_dia(f),
    'nombre', (select name from public.employees where id = p_emp),
    'saludo_hoy', exists (select 1 from public.mis_saludos where employee_id = p_emp and fecha = f),
    -- Sus misiones (las del grupo, la que cambió y las de los pergaminos) con su avance y lo que les suman los comodines
    'misiones', coalesce((select jsonb_agg(jsonb_build_object('nivel', d.nivel, 'slot', d.slot, 'origen', d.origen, 'texto', d.texto, 'puntos', d.puntos,
                  'sorpresa', coalesce((d.params ->> 'sorpresa')::boolean, false), 'tipo', d.tipo,
                  'actual', (m ->> 'actual')::numeric, 'meta', (m ->> 'meta')::numeric, 'al_cierre', public.mis_tipo_cierre(d.tipo),
                  'equipo', d.tipo like 'equipo_%', 'extra', d.slot = 0, 'hecha', l.id is not null, 'comodin', coalesce(l.extra, 0),
                  'efecto', case when l.id is null then public.com_efecto(p_emp, f, d.nivel) end)
                  order by d.slot = 0, d.slot)
                from public.com_misiones(p_emp, f) d
                left join public.mis_logros l on l.employee_id = p_emp and l.fecha = f and l.nivel = d.slot
                cross join lateral (select public.mis_medir_seguro(p_emp, f, d.tipo, d.params) m) z), '[]'::jsonb),
    'grupo', public.mis_grupo(p_emp),
    'nuevos', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'nivel', coalesce(p.nivel, l.nivel), 'slot', l.nivel, 'texto', l.texto,
                  'puntos', l.puntos, 'comodin', l.extra, 'origen', p.origen) order by l.at)
                from public.mis_logros l
                left join public.mis_personal p on p.employee_id = l.employee_id and p.fecha = l.fecha and p.slot = l.nivel and l.nivel >= 10
                where l.employee_id = p_emp and not l.visto), '[]'::jsonb),
    'puntos', public.mis_saldo(p_emp), 'fichas', public.mis_fichas_saldo(p_emp),
    -- La máquina de esta semana: precio en puntos (carta × 2; con el Cupón, 30 % menos), ventana (y la extra de nivel 2),
    -- unidades que quedan, por qué no se puede pedir y en qué nivel se abre
    'tienda', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'nombre', t.nombre, 'puntos', public.tienda_puntos(t.id),
                  'precio', case when cupon then greatest(1, round(public.tienda_puntos(t.id) * 0.7))::int else public.tienda_puntos(t.id) end,
                  'dish_id', t.dish_id, 'ventana', t.ventana, 'extra', v.extra, 'quedan', public.tienda_quedan(t.id, f),
                  'bloqueo', public.tienda_bloqueo(t.id, f, lim, est),
                  'abre', case when t.ventana = 'premium' then public.mis_mejora('premium') when v.extra then public.mis_mejora('ventana') end)
                order by case t.ventana when 'fija' then 0 when 'rota' then 1 else 2 end, v.extra, t.orden, t.nombre)
                from (select x.item_id, false as extra from public.tienda_vitrina(f) x
                      union all select extra_id, true where extra_id is not null) v
                join public.tienda_items t on t.id = v.item_id), '[]'::jsonb),
    'cupon', cupon,
    'regalo', coalesce((lim ->> 'regalo')::boolean, false),
    'canjes_hoy', (lim ->> 'canjes_hoy')::int, 'canjes_dia', (lim ->> 'canjes_dia')::int,
    'premium_nivel', coalesce((aj ->> 'premium_nivel')::int, 2),
    'mejoras', coalesce(aj -> 'mejoras', '{}'::jsonb) || jsonb_build_object('premium', public.mis_mejora('premium')),
    'estrellas', est,
    'comodines', public.com_estado(p_emp, f, niv),
    'canjes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'nombre', c.nombre, 'puntos', c.puntos, 'estado', c.estado, 'at', c.at,
                  'regalo', c.regalo, 'nota', c.nota) order by c.at desc)
                from (select * from public.tienda_canjes where employee_id = p_emp order by at desc limit 10) c), '[]'::jsonb),
    'ranking', public.mis_ranking(f, p_emp),
    'premios_top', coalesce(aj -> 'premios_top', '[10, 6, 3]'::jsonb),
    'top_premio', (select jsonb_build_object('id', t.id, 'mes', t.mes, 'puesto', t.puesto, 'puntos', t.puntos)
                   from public.mis_top_premios t where t.employee_id = p_emp and not t.visto order by t.mes desc limit 1),
    'campeona', (select jsonb_build_object('mes', t.mes, 'nombre', t.nombre) from public.mis_top_premios t
                 where t.mes = (date_trunc('month', f) - interval '1 month')::date and t.puesto = 1 order by t.nombre limit 1),
    'juegos', jsonb_build_object('activo', coalesce((aj ->> 'juegos')::boolean, true), 'tope_dia', public.jgo_tope(p_emp),
                                 'ganado_hoy', public.jgo_ganado_hoy(p_emp)));
end $$;

-- ---------------------------------------------------------------- Gestión
create or replace function public.gestion_misiones() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare f date := public.mis_hoy(); m0 date := date_trunc('month', public.mis_hoy())::date;
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  return jsonb_build_object(
    'ajustes', public.mis_ajustes(), 'tipo_dia', public.mis_tipo_dia(f),
    'hoy', coalesce((select jsonb_agg(to_jsonb(d) order by d.nivel) from public.mis_dia d where d.fecha = f), '[]'::jsonb),
    'catalogo', coalesce((select jsonb_agg(to_jsonb(k) || jsonb_build_object('medible', public.mis_tipo_medible(k.tipo)) order by k.numero nulls last, k.id)
                          from public.mis_catalogo k), '[]'::jsonb),
    'personas', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'nombre', e.name, 'puntos', public.mis_saldo(e.id), 'fichas', public.mis_fichas_saldo(e.id),
                            'misiones_mes', (select count(*) from public.mis_logros l where l.employee_id = e.id and l.fecha >= m0),
                            'puntos_mes', (select coalesce(sum(p.delta), 0) from public.mis_puntos p where p.employee_id = e.id and p.delta > 0 and p.at >= public.mis_turno_ini(m0)),
                            'estrellas', public.mis_estrellas(e.id, f))
                          order by e.name) from public.employees e where public.mis_juega(e.id)), '[]'::jsonb),
    'canjes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'quien', e.name, 'nombre', c.nombre, 'puntos', c.puntos, 'estado', c.estado, 'at', c.at) order by c.at desc)
                        from (select * from public.tienda_canjes order by at desc limit 50) c join public.employees e on e.id = c.employee_id), '[]'::jsonb),
    'tienda', coalesce((select jsonb_agg(to_jsonb(t) || jsonb_build_object('puntos_carta', public.tienda_puntos(t.id), 'costo', public.tienda_costo(t.id),
                          'en_maquina', exists (select 1 from public.tienda_vitrina(f) v where v.item_id = t.id), 'quedan', public.tienda_quedan(t.id, f))
                        order by t.orden, t.puntos) from public.tienda_items t), '[]'::jsonb),
    'gasto_mes', public.tienda_gasto_mes(f),
    'comodines', coalesce((select jsonb_agg(to_jsonb(k) order by k.nivel nulls last, k.orden) from public.com_catalogo k), '[]'::jsonb),
    'com_compras', coalesce((select jsonb_agg(jsonb_build_object('quien', e.name, 'nombre', k.nombre, 'puntos', c.puntos, 'at', c.at) order by c.at desc)
                  from (select * from public.com_compras order by at desc limit 50) c join public.employees e on e.id = c.employee_id
                  join public.com_catalogo k on k.id = c.comodin_id), '[]'::jsonb));
end $$;

-- ---------------------------------------------------------------- Permisos: las funciones internas no se llaman desde afuera
revoke execute on function public.mis_ajustes(), public.mis_juega(bigint), public.mis_saldo(bigint), public.mis_fichas_saldo(bigint),
  public.jgo_ganado_hoy(bigint), public.mis_items(bigint, date), public.mis_items_rango(bigint, date, date), public.mis_comandas(bigint, date), public.mis_venta_dia(bigint, date),
  public.mis_trabajo(bigint, date), public.mis_medir(bigint, date, text, jsonb), public.mis_medir_seguro(bigint, date, text, jsonb), public.mis_asignar(date), public.mis_revisar(bigint, date, boolean),
  public.mis_tras_cobro(), public.mis_tras_cierre(), public.jgo_gastar_ficha(bigint, text), public.jgo_pagar(bigint, text, int, bigint),
  public.jgo_contadores(bigint), public.jgo_bj_vista(bigint), public.jgo_bj_terminar(bigint, text), public.jgo_ruleta_casillas(),
  public.mis_grupo(bigint), public.mis_azar(date, bigint), public.mis_hay_promo(date), public.mis_ranking(date, bigint),
  public.mis_ranking_filas(date), public.mis_top_revisar(date),
  public.opinion_atendieron(bigint), public.mis_estrellas_todas(date), public.mis_estrellas(bigint, date),
  public.mis_nivel_de(int), public.mis_estrellas_guardar(bigint[]), public.mis_estrellas_tras_opinion(),
  public.mis_cierre_final(date, timestamptz), public.mis_dia_cerrado(date), public.mis_top_ventas_dado(date, bigint),
  public.tienda_precio_carta(bigint, text), public.tienda_puntos(bigint), public.tienda_costo(bigint), public.tienda_lunes(date),
  public.tienda_quincena(date), public.tienda_vitrina(date), public.tienda_quedan(bigint, date), public.tienda_gasto_mes(date),
  public.tienda_limites(bigint, date), public.tienda_bloqueo(bigint, date, jsonb, jsonb),
  public.mis_mejora(text), public.mis_nivel(bigint, date), public.com_listo(text), public.com_instantaneo(text), public.com_reglas(), public.com_sorteo(bigint, date, int),
  public.mis_candado(text, bigint), public.mis_pendientes_revisar(bigint),
  public.com_activas(bigint, date), public.com_ocupados(bigint, date), public.com_misiones(bigint, date), public.com_candidatas(bigint, date, int, text),
  public.com_poner_mision(bigint, date, int, int, text, bigint, boolean, bigint), public.com_asignar(bigint, date),
  public.com_efecto(bigint, date, int, boolean), public.com_premiar(bigint, date, int, int, bigint), public.com_hora_feliz(bigint, date),
  public.com_bandera(bigint, date), public.com_resolver_duelos(date), public.com_bloqueo(bigint, date, int, int), public.com_estado(bigint, date, int),
  public.tienda_vitrina_extra(date), public.tienda_entregar(bigint, text, bigint, int, boolean, text, boolean), public.tienda_sorpresa(bigint, text, int),
  public.jgo_tope(bigint), public.jgo_casillas(bigint), public.jgo_dorada(bigint, boolean),
  public.mis_tipo_opinion(text), public.mis_cobradas(bigint, date), public.tienda_rota_orden(date), public.com_duelo_hasta(),
  public.mis_params_dia(jsonb, date), public.mis_texto_dia(text, jsonb, date),
  public.mis_dias_trabajados(bigint, date), public.mis_mejoras_dias(), public.mis_mejora_ok(bigint, date, text, int)
  from anon, public, authenticated;

-- Las tablas de Shibu solo se tocan por las funciones (RLS sin políticas y sin permisos directos, como las de la caja)
do $$
declare t text;
begin
  foreach t in array array['mis_catalogo', 'mis_dia', 'mis_logros', 'mis_saludos', 'mis_puntos', 'mis_fichas', 'tienda_items', 'tienda_canjes',
                           'jgo_partidas', 'com_catalogo', 'com_compras', 'mis_personal', 'com_avisos', 'mis_top_premios', 'mis_pendientes',
                           'mis_estrellas_max', 'mis_cierres'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ======== 3) Logros de las maids
-- ===== misiones.sql: 4 sentencia(s)
-- Cuántos logros ganó cada una (Edgar, 3/12: el total junto a cada nombre del Top maid). Los logros son de logros.sql, que
-- se instala después: mientras su tabla no exista, null (la tablet no muestra el total)
create or replace function public.mis_ranking_logros(p_emp bigint) returns int
language plpgsql stable security definer set search_path = public as $$
begin
  return (select count(*)::int from public.log_ganados g where g.employee_id = p_emp);
exception when undefined_table then return null;
end $$;

-- Para la tablet: «yo» marca a quien pregunta
create or replace function public.mis_ranking(p_fecha date, p_emp bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('puesto', r.puesto, 'nombre', r.nombre, 'puntos', r.puntos, 'yo', r.employee_id = p_emp,
                                               'estrellas', coalesce(s.total, 0), 'logros', public.mis_ranking_logros(r.employee_id),
                                               'corona', public.mis_mejora_ok(r.employee_id, p_fecha, 'corona',
                                                 greatest(public.mis_nivel_de(s.maximo),
                                                          coalesce((select g.nivel from public.mis_estrellas_max g where g.employee_id = r.employee_id), 0))),
                                               'insignias', coalesce((select jsonb_agg(distinct c.datos ->> 'insignia') from public.com_compras c
                                                                      where c.employee_id = r.employee_id and c.efecto = 'insignia'), '[]'::jsonb))
                            order by r.puesto, r.nombre), '[]'::jsonb)
  from public.mis_ranking_filas(p_fecha) r left join public.mis_estrellas_todas(p_fecha) s on s.employee_id = r.employee_id
$$;

create or replace function public.mis_estado(p_emp bigint, p_pin text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare f date := public.mis_hoy(); aj jsonb := public.mis_ajustes(); juega boolean; est jsonb; lim jsonb; niv int; extra_id bigint; cupon boolean; lg jsonb;
begin
  perform public.pos_auth(p_emp, p_pin);
  juega := public.mis_juega(p_emp);
  if not juega or not coalesce((aj ->> 'activo')::boolean, true) then
    return jsonb_build_object('juega', false, 'activo', coalesce((aj ->> 'activo')::boolean, true));
  end if;
  -- Cada paso por su cuenta: si uno falla (una misión mal configurada, por ejemplo), la tablet igual muestra lo demás
  begin perform public.mis_asignar(f); exception when others then null; end;
  begin perform public.mis_pendientes_revisar(p_emp); exception when others then null; end;   -- lo que el cierre no alcanzó
  begin perform public.com_resolver_duelos(f - 1); exception when others then null; end;   -- duelos de días anteriores
  begin perform public.mis_revisar(p_emp, f, false); exception when others then null; end;
  begin perform public.mis_top_revisar(f); exception when others then null; end;
  begin perform public.mis_estrellas_guardar(array[p_emp]); exception when others then null; end;   -- el nivel que se le muestra queda (P6)
  -- Sus logros (logros.sql): se miden como mucho cada 2 minutos y van los nuevos que su tablet todavía no anunció. Si
  -- logros.sql no está instalado o algo falla, la tablet sigue igual, sin la sección
  begin lg := public.log_tablet(p_emp); exception when others then lg := null; end;
  est := public.mis_estrellas(p_emp, f); niv := coalesce((est ->> 'nivel')::int, 0);
  -- Los días que lleva trabajados y los que piden los regalos de los niveles altos (el carnet le avisa cuántos faltan; E3)
  est := est || jsonb_build_object('dias', public.mis_dias_trabajados(p_emp, f), 'dias_mejoras', public.mis_mejoras_dias());
  lim := public.tienda_limites(p_emp, f);
  extra_id := case when public.mis_mejora('ventana') is not null then public.tienda_vitrina_extra(f) end;
  cupon := not coalesce((lim ->> 'regalo')::boolean, false) and exists (select 1 from public.com_activas(p_emp, f) x where x.efecto = 'cupon');
  return jsonb_build_object(
    'juega', true, 'activo', true, 'fecha', f, 'tipo_dia', public.mis_tipo_dia(f),
    'nombre', (select name from public.employees where id = p_emp),
    'saludo_hoy', exists (select 1 from public.mis_saludos where employee_id = p_emp and fecha = f),
    -- Sus misiones (las del grupo, la que cambió y las de los pergaminos) con su avance y lo que les suman los comodines
    'misiones', coalesce((select jsonb_agg(jsonb_build_object('nivel', d.nivel, 'slot', d.slot, 'origen', d.origen, 'texto', d.texto, 'puntos', d.puntos,
                  'sorpresa', coalesce((d.params ->> 'sorpresa')::boolean, false), 'tipo', d.tipo,
                  'actual', (m ->> 'actual')::numeric, 'meta', (m ->> 'meta')::numeric, 'al_cierre', public.mis_tipo_cierre(d.tipo),
                  'equipo', d.tipo like 'equipo_%', 'extra', d.slot = 0, 'hecha', l.id is not null, 'comodin', coalesce(l.extra, 0),
                  'efecto', case when l.id is null then public.com_efecto(p_emp, f, d.nivel) end)
                  order by d.slot = 0, d.slot)
                from public.com_misiones(p_emp, f) d
                left join public.mis_logros l on l.employee_id = p_emp and l.fecha = f and l.nivel = d.slot
                cross join lateral (select public.mis_medir_seguro(p_emp, f, d.tipo, d.params) m) z), '[]'::jsonb),
    'grupo', public.mis_grupo(p_emp),
    'nuevos', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'nivel', coalesce(p.nivel, l.nivel), 'slot', l.nivel, 'texto', l.texto,
                  'puntos', l.puntos, 'comodin', l.extra, 'origen', p.origen) order by l.at)
                from public.mis_logros l
                left join public.mis_personal p on p.employee_id = l.employee_id and p.fecha = l.fecha and p.slot = l.nivel and l.nivel >= 10
                where l.employee_id = p_emp and not l.visto), '[]'::jsonb),
    'puntos', public.mis_saldo(p_emp), 'fichas', public.mis_fichas_saldo(p_emp),
    -- La máquina de esta semana: precio en puntos (carta × 2; con el Cupón, 30 % menos), ventana (y la extra de nivel 2),
    -- unidades que quedan, por qué no se puede pedir y en qué nivel se abre
    'tienda', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'nombre', t.nombre, 'puntos', public.tienda_puntos(t.id),
                  'precio', case when cupon then greatest(1, round(public.tienda_puntos(t.id) * 0.7))::int else public.tienda_puntos(t.id) end,
                  'dish_id', t.dish_id, 'ventana', t.ventana, 'extra', v.extra, 'quedan', public.tienda_quedan(t.id, f),
                  'bloqueo', public.tienda_bloqueo(t.id, f, lim, est),
                  'abre', case when t.ventana = 'premium' then public.mis_mejora('premium') when v.extra then public.mis_mejora('ventana') end)
                order by case t.ventana when 'fija' then 0 when 'rota' then 1 else 2 end, v.extra, t.orden, t.nombre)
                from (select x.item_id, false as extra from public.tienda_vitrina(f) x
                      union all select extra_id, true where extra_id is not null) v
                join public.tienda_items t on t.id = v.item_id), '[]'::jsonb),
    'cupon', cupon,
    'regalo', coalesce((lim ->> 'regalo')::boolean, false),
    'canjes_hoy', (lim ->> 'canjes_hoy')::int, 'canjes_dia', (lim ->> 'canjes_dia')::int,
    'premium_nivel', coalesce((aj ->> 'premium_nivel')::int, 2),
    'mejoras', coalesce(aj -> 'mejoras', '{}'::jsonb) || jsonb_build_object('premium', public.mis_mejora('premium')),
    'estrellas', est,
    'comodines', public.com_estado(p_emp, f, niv),
    'canjes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'nombre', c.nombre, 'puntos', c.puntos, 'estado', c.estado, 'at', c.at,
                  'regalo', c.regalo, 'nota', c.nota) order by c.at desc)
                from (select * from public.tienda_canjes where employee_id = p_emp order by at desc limit 10) c), '[]'::jsonb),
    'ranking', public.mis_ranking(f, p_emp),
    'premios_top', coalesce(aj -> 'premios_top', '[10, 6, 3]'::jsonb),
    'top_premio', (select jsonb_build_object('id', t.id, 'mes', t.mes, 'puesto', t.puesto, 'puntos', t.puntos)
                   from public.mis_top_premios t where t.employee_id = p_emp and not t.visto order by t.mes desc limit 1),
    'campeona', (select jsonb_build_object('mes', t.mes, 'nombre', t.nombre) from public.mis_top_premios t
                 where t.mes = (date_trunc('month', f) - interval '1 month')::date and t.puesto = 1 order by t.nombre limit 1),
    'juegos', jsonb_build_object('activo', coalesce((aj ->> 'juegos')::boolean, true), 'tope_dia', public.jgo_tope(p_emp),
                                 'ganado_hoy', public.jgo_ganado_hoy(p_emp)),
    'logros', lg);
end $$;

-- ---------------------------------------------------------------- Permisos: las funciones internas no se llaman desde afuera
revoke execute on function public.mis_ajustes(), public.mis_juega(bigint), public.mis_saldo(bigint), public.mis_fichas_saldo(bigint),
  public.jgo_ganado_hoy(bigint), public.mis_items(bigint, date), public.mis_items_rango(bigint, date, date), public.mis_comandas(bigint, date), public.mis_venta_dia(bigint, date),
  public.mis_trabajo(bigint, date), public.mis_medir(bigint, date, text, jsonb), public.mis_medir_seguro(bigint, date, text, jsonb), public.mis_asignar(date), public.mis_revisar(bigint, date, boolean),
  public.mis_tras_cobro(), public.mis_tras_cierre(), public.jgo_gastar_ficha(bigint, text), public.jgo_pagar(bigint, text, int, bigint),
  public.jgo_contadores(bigint), public.jgo_bj_vista(bigint), public.jgo_bj_terminar(bigint, text), public.jgo_ruleta_casillas(),
  public.mis_grupo(bigint), public.mis_azar(date, bigint), public.mis_hay_promo(date), public.mis_ranking(date, bigint),
  public.mis_ranking_filas(date), public.mis_top_revisar(date),
  public.opinion_atendieron(bigint), public.mis_estrellas_todas(date), public.mis_estrellas(bigint, date),
  public.mis_nivel_de(int), public.mis_estrellas_guardar(bigint[]), public.mis_estrellas_tras_opinion(),
  public.mis_cierre_final(date, timestamptz), public.mis_dia_cerrado(date), public.mis_top_ventas_dado(date, bigint),
  public.tienda_precio_carta(bigint, text), public.tienda_puntos(bigint), public.tienda_costo(bigint), public.tienda_lunes(date),
  public.tienda_quincena(date), public.tienda_vitrina(date), public.tienda_quedan(bigint, date), public.tienda_gasto_mes(date),
  public.tienda_limites(bigint, date), public.tienda_bloqueo(bigint, date, jsonb, jsonb),
  public.mis_mejora(text), public.mis_nivel(bigint, date), public.com_listo(text), public.com_instantaneo(text), public.com_reglas(), public.com_sorteo(bigint, date, int),
  public.mis_candado(text, bigint), public.mis_pendientes_revisar(bigint),
  public.com_activas(bigint, date), public.com_ocupados(bigint, date), public.com_misiones(bigint, date), public.com_candidatas(bigint, date, int, text),
  public.com_poner_mision(bigint, date, int, int, text, bigint, boolean, bigint), public.com_asignar(bigint, date),
  public.com_efecto(bigint, date, int, boolean), public.com_premiar(bigint, date, int, int, bigint), public.com_hora_feliz(bigint, date),
  public.com_bandera(bigint, date), public.com_resolver_duelos(date), public.com_bloqueo(bigint, date, int, int), public.com_estado(bigint, date, int),
  public.tienda_vitrina_extra(date), public.tienda_entregar(bigint, text, bigint, int, boolean, text, boolean), public.tienda_sorpresa(bigint, text, int),
  public.jgo_tope(bigint), public.jgo_casillas(bigint), public.jgo_dorada(bigint, boolean),
  public.mis_tipo_opinion(text), public.mis_cobradas(bigint, date), public.tienda_rota_orden(date), public.com_duelo_hasta(),
  public.mis_params_dia(jsonb, date), public.mis_texto_dia(text, jsonb, date),
  public.mis_dias_trabajados(bigint, date), public.mis_mejoras_dias(), public.mis_mejora_ok(bigint, date, text, int),
  public.mis_ranking_logros(bigint)
  from anon, public, authenticated;

-- ===== logros.sql: 28 sentencia(s)
-- ============================================================================
-- Logros de las maids (Edgar, 3/12: «100 logros de las maids», la lista aprobada: 97 activos + 4 en pausa)
-- Cada maid gana logros con lo que ya hace en el local: lo que vende, sus estrellas, sus misiones, el Top maid, la caja,
-- los juegos y la máquina. Cada logro da puntos de la máquina según su rareza (Común 1, Poco común 2, Raro 3, Legendario
-- 5), en el mismo saldo de las misiones (mis_puntos, motivo 'logro'); no cuentan para el Top maid ni para «Mis ventas».
-- Cuentan desde que se instalaron (pos_kv 'logros' → desde, se guarda una sola vez): nada de antes, todas empiezan en cero.
-- Los misteriosos se ven como «???» con su pista hasta ganarlos; ahí se revela el nombre. Los 4 de puntualidad (101 a 104)
-- esperan las marcas de asistencia: quedan en el catálogo, pero no se miden, no se dan y no se muestran.
-- Cuándo se miden: cuando la tablet de la maid pregunta por su estado (mis_estado, cada 30 s), como mucho cada 2 minutos
-- por persona (log_revisar_si_toca). Nunca al cobrar ni al cerrar la caja: lo de ese momento lo recoge la siguiente vuelta.
-- La tablet anuncia cada logro nuevo (solo en la tablet de esa maid) y lo marca visto (log_visto). Todo por funciones con
-- PIN (pos_auth), como el resto de Shibu.
-- ============================================================================

-- ---------------------------------------------------------------- Ajustes y desde cuándo cuentan
-- pos_kv 'logros': {"desde": "<cuándo se instaló>", "activo": true, "revisar_seg": 120}
create or replace function public.log_ajustes() returns jsonb
language sql stable security definer set search_path = public as $$
  select '{"activo": true, "revisar_seg": 120}'::jsonb || coalesce((select value from public.pos_kv where key = 'logros'), '{}'::jsonb) $$;

-- Desde cuándo cuentan (sin fecha guardada, nada cuenta)
create or replace function public.log_desde() returns timestamptz
language sql stable security definer set search_path = public as $$
  select coalesce((public.log_ajustes() ->> 'desde')::timestamptz, 'infinity'::timestamptz) $$;

-- Puntos de la máquina por rareza (Edgar, 3/12)
create or replace function public.log_puntos(p_rareza text) returns int language sql immutable set search_path = public as $$
  select case p_rareza when 'comun' then 1 when 'poco' then 2 when 'raro' then 3 when 'legendario' then 5 end $$;

-- ---------------------------------------------------------------- Tablas
-- El catálogo: la lista de Edgar. Cada logro se mide con un «tipo» y sus «params» (log_medir): para cambiar un número
-- (150 ramen, 15 cierres…) basta cambiar params, sin código nuevo.
create table if not exists public.log_catalogo (
  id          int primary key,                      -- número en la lista de Edgar (1 a 104; el 8, el 9 y el 61 no quedaron)
  nombre      text not null,
  rareza      text not null check (rareza in ('comun', 'poco', 'raro', 'legendario')),
  puntos      int not null check (puntos between 0 and 50),
  condicion   text not null,                       -- lo que hay que hacer (de un misterioso, la tablet lo ve solo al ganarlo)
  pista       text not null default '',            -- lo que ve la maid de un misterioso antes de ganarlo
  misterioso  boolean not null default false,
  para        text not null default 'todas' check (para in ('todas', 'meseras', 'cajeras')),
  pausa       boolean not null default false,      -- en pausa: no se mide, no se da y no se muestra
  tipo        text not null,
  params      jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now());

-- Los que ganó cada una (cada logro una sola vez), con los puntos que dio y si la tablet ya lo anunció
create table if not exists public.log_ganados (
  id          bigserial primary key,
  employee_id bigint not null references public.employees(id) on delete cascade,
  logro_id    int not null references public.log_catalogo(id),
  puntos      int not null,
  at          timestamptz not null default now(),
  visto       boolean not null default false,
  unique (employee_id, logro_id));

create index if not exists log_ganados_nuevos on public.log_ganados (employee_id) where not visto;

-- La última medición de cada una: cuándo (para no medir más de una vez cada 2 minutos) y cuánto lleva de cada logro
-- pendiente ({"3": [57, 150]}: lleva 57 de 150), lo que la tablet muestra en la sección «Logros»
create table if not exists public.log_revision (
  employee_id bigint primary key references public.employees(id) on delete cascade,
  at          timestamptz not null default now(),
  avance      jsonb not null default '{}'::jsonb);

-- Si el local pasó la meta de cada día de turno ya terminado (meta_dia, guardado una vez: es igual para todas)
create table if not exists public.log_dias (
  fecha   date primary key,
  vendido numeric(12,2) not null default 0,
  meta    numeric(12,2),
  paso    boolean not null default false,
  at      timestamptz not null default now());

-- Para medir rápido lo de cada una desde que empezaron los logros
create index if not exists pos_orders_abierto_por on public.pos_orders (opened_by, closed_at) where status = 'cobrada';

create index if not exists jgo_partidas_emp on public.jgo_partidas (employee_id, at);

-- ---------------------------------------------------------------- La lista aprobada (Edgar, 3/12)
-- Al volver a aplicar este archivo, cada logro queda como en esta lista (es la que vale). Los puntos van con la rareza.
insert into public.log_catalogo (id, nombre, rareza, puntos, condicion, pista, misterioso, para, pausa, tipo, params) values
  (1, 'Primer bocado', 'comun', 1, 'Una comanda que abriste queda cobrada.', '', false, 'todas', false, 'comandas', '{"n": 1}'),
  (2, 'Vende tu primer Hokage', 'comun', 1, 'Vende 1 Hokage.', '', false, 'todas', false, 'unidades', '{"n": 1, "nombres": ["Hokage"]}'),
  (3, '¡Itadakimasu!', 'comun', 1, 'Vende 150 ramen.', '', false, 'todas', false, 'unidades', '{"n": 150, "cat": "Ramen"}'),
  (4, '¡Kanpai!', 'comun', 1, 'Vende 150 bebidas.', '', false, 'todas', false, 'unidades', '{"n": 150, "cat": "Bebidas"}'),
  (5, 'Dulce comienzo', 'comun', 1, 'Vende 40 postres.', 'Lo dulce también suma.', true, 'todas', false, 'unidades', '{"n": 40, "cat": "Postres"}'),
  (6, 'Toque especial', 'comun', 1, 'Vende 25 especiales.', 'Lo especial, muchas veces.', true, 'todas', false, 'unidades', '{"n": 25, "cat": "Especiales"}'),
  (7, 'Rollito a rollito', 'comun', 1, 'Vende 15 sushis.', 'Poco a poco, roll a roll.', true, 'todas', false, 'unidades', '{"n": 15, "cat": "Sushi"}'),
  (10, 'Mesa de dulces', 'comun', 1, 'Vende 3 de cada postre: Dangos, Fruit Sandu, Dorayaki, Taiyaki y Japan Cake.', 'Varios de cada dulce.', true, 'todas', false, 'cada', '{"n": 3, "nombres": ["Dangos", "Fruit Sandu", "Dorayaki", "Taiyaki", "Japan Cake"]}'),
  (11, 'Barra completa', 'comun', 1, 'Vende 5 de cada bebida de la carta.', 'Toda la barra, varias veces.', true, 'todas', false, 'cada', '{"n": 5, "cats": ["Bebidas"]}'),
  (12, 'Trío especial', 'comun', 1, 'Vende 3 de cada especial: Amaterasu, Kyubi y Tteokbokki.', 'Cada especial, tres veces.', true, 'todas', false, 'cada', '{"n": 3, "nombres": ["Amaterasu", "Kyubi", "Tteokbokki"]}'),
  (13, 'Para picar', 'comun', 1, 'Vende 2 de cada entrada: Pollo Saiyan, Pollo Kobayashi, Pollo Kyojuro, Gyozas, Imo mochi y Asuka Corn Dog.', 'Todo lo que va antes del ramen.', true, 'todas', false, 'cada', '{"n": 2, "nombres": ["Pollo Saiyan", "Pollo Kobayashi", "Pollo Kyojuro", "Gyozas", "Imo mochi", "Asuka Corn Dog"]}'),
  (14, 'Ruta del picante', 'comun', 1, 'Vende 3 de cada picante: Pollo Kyojuro, Kakashi, Chilly D Ace y Tteokbokki.', '¡Karai! Lo que pica, varias veces.', true, 'todas', false, 'cada', '{"n": 3, "nombres": ["Pollo Kyojuro", "Kakashi", "Chilly D Ace", "Tteokbokki"]}'),
  (15, 'Ramen de Navidad', 'comun', 1, 'Vende 30 ramen entre el 24 y el 31 de diciembre.', 'Tazones calentitos en fiestas.', true, 'todas', false, 'unidades_fechas', '{"n": 30, "cat": "Ramen", "mes": 12, "dia_desde": 24, "dia_hasta": 31}'),
  (16, 'Cinco estrellas', 'comun', 1, 'Gana 5 estrellas.', '', false, 'todas', false, 'estrellas', '{"n": 5}'),
  (17, 'Okaerinasai', 'comun', 1, 'Un cliente vuelve contigo por primera vez.', 'Alguien regresa a tu mesa.', true, 'todas', false, 'vuelven', '{"n": 1}'),
  (18, 'Quince sellos', 'comun', 1, 'Entrega 15 sellos de la tarjeta de puntos (compras de Ref 20 o más).', '', false, 'todas', false, 'sellos', '{"n": 15}'),
  (19, 'Mucho gusto', 'comun', 1, 'Registra 50 clientes nuevos en comandas que abriste o cobraste.', 'Hajimemashite, muchas veces.', true, 'todas', false, 'clientes_nuevos', '{"n": 50}'),
  (20, 'Cuentas claras', 'comun', 1, '3 comandas tuyas se cobran con la cuenta dividida por persona.', 'Cada quien paga lo suyo.', true, 'todas', false, 'divididas', '{"n": 3}'),
  (21, 'Mano amiga', 'comun', 1, 'Anota platos en 10 mesas de compañeras.', '', false, 'meseras', false, 'mesas_companeras', '{"n": 10}'),
  (22, 'Recorrido completo', 'comun', 1, 'Atiende las 13 mesas de Tokio y Edo, cada una al menos una vez.', 'Dos zonas, todas sus mesas.', true, 'meseras', false, 'mesas_zonas', '{"areas": ["Tokio", "Edo"]}'),
  (23, 'Meta cumplida', 'comun', 1, 'El local pasa la meta del día en 10 turnos que trabajaste.', 'Cuando gana el equipo, ganas tú.', true, 'todas', false, 'meta_turnos', '{"n": 10}'),
  (24, 'Recluta de Shibu', 'comun', 1, 'Cumple 8 misiones.', '', false, 'todas', false, 'misiones', '{"n": 8}'),
  (25, 'Sin miedo', 'comun', 1, 'Cumple 2 misiones difíciles.', '', false, 'todas', false, 'misiones', '{"n": 2, "nivel": 3}'),
  (26, 'Diez fichas', 'comun', 1, 'Juega 10 partidas.', '', false, 'todas', false, 'partidas', '{"n": 10}'),
  (27, 'Tres antojos', 'comun', 1, 'Canjea 3 premios en la máquina.', '', false, 'todas', false, 'canjes', '{"n": 3}'),
  (28, 'Tres comodines', 'comun', 1, 'Compra 3 comodines.', 'La máquina guarda más que comida.', true, 'todas', false, 'comodines', '{"n": 3}'),
  (29, 'Diez cierres', 'comun', 1, 'Cierra 10 cajas.', '', false, 'cajeras', false, 'cierres', '{"n": 10}'),
  (30, 'Ramen viajero', 'comun', 1, 'Cobra 20 pedidos de delivery (propio o Yummy).', 'Ramen que sale de viaje.', true, 'cajeras', false, 'delivery', '{"n": 20}'),
  (31, 'Fábrica de ramen', 'poco', 2, 'Vende 400 ramen.', '', false, 'todas', false, 'unidades', '{"n": 400, "cat": "Ramen"}'),
  (32, 'Hokage LOVER', 'poco', 2, 'Vende 15 Hokage.', '', false, 'todas', false, 'unidades', '{"n": 15, "nombres": ["Hokage"]}'),
  (33, '¡Más de 9.000!', 'raro', 3, 'Vende más de $9.000 en total.', 'Tu nivel de ventas es de más de...', true, 'todas', false, 'ventas', '{"monto": 9000, "mas_de": true}'),
  (34, 'Que nadie tenga sed', 'poco', 2, 'Vende 500 bebidas.', 'Vasos y más vasos.', true, 'todas', false, 'unidades', '{"n": 500, "cat": "Bebidas"}'),
  (35, 'Dulce tentación', 'poco', 2, 'Vende 120 postres.', 'Muchos, muchos antojos dulces.', true, 'todas', false, 'unidades', '{"n": 120, "cat": "Postres"}'),
  (36, 'Los nueve tazones', 'poco', 2, 'Vende 5 de cada ramen de la carta.', 'Cada ramen, varias veces.', true, 'todas', false, 'cada', '{"n": 5, "cats": ["Ramen"]}'),
  (37, 'Carta completa', 'poco', 2, 'Vende 3 de cada plato de las 6 secciones de la carta (hoy son 34).', '', false, 'todas', false, 'cada', '{"n": 3, "cats": ["Entradas", "Ramen", "Sushi", "Especiales", "Postres", "Bebidas"]}'),
  (38, 'Ronda de ramen', 'poco', 2, 'Una comanda tuya con 5 ramen o más.', 'Una mesa con mucha, mucha hambre.', true, 'todas', false, 'comanda_unidades', '{"n": 5, "cat": "Ramen"}'),
  (39, 'Recuerdo de Ichiraku', 'poco', 2, 'Vende una Camisa, Pulsera o Llavero de la Tienda.', 'Algo de Ichiraku para llevar a casa.', true, 'todas', false, 'unidades', '{"n": 1, "nombres": ["Camisa", "Pulsera", "Llavero"]}'),
  (40, 'Pilar de la llama', 'comun', 1, 'Una comanda tuya con Rengoku y Pollo Kyojuro.', 'Dos platos, un mismo héroe.', true, 'todas', false, 'comanda_platos', '{"nombres": ["Rengoku", "Pollo Kyojuro"]}'),
  (41, 'Equipo 7', 'poco', 2, 'Vende Hokage, Kakashi y Jugo Sakura en un mismo turno.', 'El sensei, Sakura y el futuro Hokage, el mismo día.', true, 'todas', false, 'turno_platos', '{"nombres": ["Hokage", "Kakashi", "Jugo Sakura"]}'),
  (42, 'Nueve colas', 'poco', 2, 'Vende Kyubi en 9 turnos distintos.', 'Una cola por turno, hasta juntarlas todas.', true, 'todas', false, 'dias_con', '{"n": 9, "nombres": ["Kyubi"]}'),
  (43, 'Brillo propio', 'poco', 2, 'Gana 20 estrellas.', '', false, 'todas', false, 'estrellas', '{"n": 20}'),
  (44, 'Semana estelar', 'poco', 2, 'Gana estrellas en 3 turnos distintos de una misma semana (lunes a domingo).', 'Brilla varios días de la misma semana.', true, 'todas', false, 'estrellas_dias_semana', '{"n": 3}'),
  (45, 'Clientela fiel', 'poco', 2, '4 clientes distintos vuelven contigo.', '', false, 'todas', false, 'vuelven', '{"n": 4}'),
  (46, 'Mes sin nubes', 'poco', 2, 'Un mes con 8 opiniones o más en tus pedidos y ninguna de 1 o 2 estrellas.', 'Un mes entero de cielo despejado.', true, 'todas', false, 'opiniones_mes', '{"n": 8, "mala": 2}'),
  (47, 'Lluvia de sellos', 'poco', 2, 'Entrega 60 sellos de la tarjeta de puntos.', 'Tarjetas cada vez más llenas.', true, 'todas', false, 'sellos', '{"n": 60}'),
  (48, 'Equipo dango', 'poco', 2, 'Anota platos en 25 mesas de compañeras.', 'Como los dangos: juntas saben mejor.', true, 'meseras', false, 'mesas_companeras', '{"n": 25}'),
  (49, 'Tres zonas', 'poco', 2, 'Atiende mesas en Feria, Tokio y Edo en un mismo turno, 5 veces.', 'Un paseo por todo el local, varias veces.', true, 'meseras', false, 'zonas_turno', '{"n": 5, "areas": ["Feria", "Tokio", "Edo"]}'),
  (50, 'Aprendiz de Shibu', 'poco', 2, 'Cumple 25 misiones.', '', false, 'todas', false, 'misiones', '{"n": 25}'),
  (51, 'Mes activo', 'poco', 2, 'Cumple al menos una misión en 12 turnos de un mismo mes.', 'Shibu te ve muy seguido este mes.', true, 'todas', false, 'misiones_mes', '{"n": 12}'),
  (52, 'En el podio', 'poco', 2, 'Termina un mes entre las 3 primeras del Top maid.', '', false, 'meseras', false, 'top', '{"puesto": 3}'),
  (53, 'Duelo ganado', 'poco', 2, 'Gana un duelo del Control de consola.', 'Reta a una compañera... y gana.', true, 'todas', false, 'duelo', '{"n": 1}'),
  (54, 'Regalo de amiga', 'poco', 2, 'Regala un Cupcake para una amiga a una compañera.', 'Algo dulce para alguien del equipo.', true, 'todas', false, 'regalo', '{"n": 1}'),
  (55, 'Giro dorado', 'poco', 2, 'Saca la casilla x3 en la ruleta.', 'La ruleta tiene una casilla muy generosa.', true, 'todas', false, 'ruleta', '{"mult": 3}'),
  (56, 'Blackjack natural', 'poco', 2, 'Haz 21 con tus 2 primeras cartas.', 'Las dos primeras cartas lo dicen todo.', true, 'todas', false, 'bj_natural', '{"n": 1}'),
  (57, 'Racha de cartas', 'poco', 2, 'Gana 3 manos de blackjack seguidas.', 'La suerte se sienta contigo un rato.', true, 'todas', false, 'bj_racha', '{"n": 3}'),
  (58, 'Maestra del arcade', 'poco', 2, 'Gana al menos una vez en tragamonedas, ruleta y blackjack.', 'Tres juegos, tres victorias.', true, 'todas', false, 'arcade', '{}'),
  (59, 'Antojo divino', 'poco', 2, 'Canjea el Amaterasu en la máquina.', 'El premio más caro de la máquina.', true, 'todas', false, 'canje_plato', '{"nombres": ["Amaterasu"]}'),
  (60, 'Cinco antojos', 'poco', 2, 'Canjea 5 premios distintos en la máquina.', 'Prueba un poco de todo en la máquina.', true, 'todas', false, 'canjes_distintos', '{"n": 5}'),
  (62, 'Fin de semana cuadrado', 'poco', 2, 'Cierres de sábado y domingo del mismo fin de semana, los dos con diferencia menor a Ref 1 en el conteo a ciegas.', 'Los días más locos, la caja más tranquila.', true, 'cajeras', false, 'finde_cuadrado', '{"dif": 1}'),
  (63, 'Llaves de la caja', 'poco', 2, 'Cierra 25 cajas.', 'La caja ya te reconoce.', true, 'cajeras', false, 'cierres', '{"n": 25}'),
  (64, 'Ruta Ichiraku', 'poco', 2, 'Cobra 50 pedidos de delivery.', 'Muchos ramen de viaje.', true, 'cajeras', false, 'delivery', '{"n": 50}'),
  (65, 'Como en casa', 'poco', 2, 'Trabaja 30 turnos.', 'Ya te sabes el camino de memoria.', true, 'todas', false, 'turnos', '{"n": 30}'),
  (66, 'Mil tazones', 'raro', 3, 'Vende 1.000 ramen.', '', false, 'todas', false, 'unidades', '{"n": 1000, "cat": "Ramen"}'),
  (67, 'Noche de ramen', 'raro', 3, 'Vende 30 ramen en un mismo turno.', '', false, 'todas', false, 'turno_unidades', '{"n": 30, "cat": "Ramen"}'),
  (68, 'Tazón gigante', 'raro', 3, 'Vende 80 ramen grandes.', 'Los grandes pesan más... en el marcador.', true, 'todas', false, 'unidades', '{"n": 80, "cat": "Ramen", "grande": true}'),
  (69, 'Especialista', 'raro', 3, 'Vende 200 especiales.', 'Amaterasu, Kyubi y compañía, muchas veces.', true, 'todas', false, 'unidades', '{"n": 200, "cat": "Especiales"}'),
  (70, 'Maestra del roll', 'raro', 3, 'Vende 100 sushis.', 'Rolls y más rolls.', true, 'todas', false, 'unidades', '{"n": 100, "cat": "Sushi"}'),
  (71, 'Pastelería Ichiraku', 'raro', 3, 'Vende 300 postres.', 'Ya pareces la pastelera de la casa.', true, 'todas', false, 'unidades', '{"n": 300, "cat": "Postres"}'),
  (72, 'Un mar de bebidas', 'raro', 3, 'Vende 1.500 bebidas.', 'Vasos, vasos y más vasos.', true, 'todas', false, 'unidades', '{"n": 1500, "cat": "Bebidas"}'),
  (73, 'Mesa banquete', 'raro', 3, 'Una comanda tuya con entrada, ramen, sushi, especial, postre y bebida.', 'Una sola mesa que lo prueba todo.', true, 'todas', false, 'comanda_secciones', '{"cats": ["Entradas", "Ramen", "Sushi", "Especiales", "Postres", "Bebidas"]}'),
  (74, 'Doble Hokage', 'raro', 3, 'Una comanda tuya con 2 Hokage o más.', 'Dos líderes en la misma mesa.', true, 'todas', false, 'comanda_unidades', '{"n": 2, "nombres": ["Hokage"]}'),
  (75, 'Sombrero de paja', 'raro', 3, 'Una comanda tuya con Luffy, Sanji y Chilly D Ace.', 'Media tripulación en una sola mesa.', true, 'todas', false, 'comanda_platos', '{"nombres": ["Luffy", "Sanji", "Chilly D Ace"]}'),
  (76, 'Maratón de ramen', 'raro', 3, 'Vende los 9 ramen en un mismo turno.', 'Todos los tazones en un solo día.', true, 'todas', false, 'turno_todos', '{"cat": "Ramen"}'),
  (77, 'Cielo estrellado', 'raro', 3, 'Gana 50 estrellas.', '', false, 'todas', false, 'estrellas', '{"n": 50}'),
  (78, 'Semana brillante', 'raro', 3, 'Gana 8 estrellas en una misma semana (lunes a domingo).', 'Una semana llena de estrellas.', true, 'todas', false, 'estrellas_semana', '{"n": 8}'),
  (79, 'Cliente número diez', 'raro', 3, 'Abre la comanda de un cliente registrado en su 10.ª visita a Ichiraku.', 'Una visita muy redonda.', true, 'todas', false, 'visita', '{"n": 10}'),
  (80, 'Diez días de oro', 'raro', 3, 'El local pasa la meta 10 días seguidos y trabajaste al menos 6 de ellos.', 'Días seguidos en que todo sale bien.', true, 'todas', false, 'meta_seguidos', '{"n": 10, "trabajo": 6}'),
  (81, 'Día perfecto', 'raro', 3, 'Cumple las 3 misiones del día: fácil, media y difícil.', '', false, 'todas', false, 'dia_perfecto', '{"n": 1}'),
  (82, 'Mano derecha de Shibu', 'raro', 3, 'Cumple 60 misiones.', 'Shibu ya casi te respeta. Casi.', true, 'todas', false, 'misiones', '{"n": 60}'),
  (83, 'Racha de diez', 'raro', 3, '10 turnos seguidos con al menos una misión cumplida.', 'Shibu no te ve fallar.', true, 'todas', false, 'racha_misiones', '{"n": 10}'),
  (84, 'Remontada', 'raro', 3, 'Termina un mes en el podio del Top maid después de quedar fuera el mes anterior.', 'De afuera del podio... para adentro.', true, 'meseras', false, 'remontada', '{"n": 1}'),
  (85, 'Tres iguales', 'raro', 3, 'Saca 3 símbolos iguales en la tragamonedas.', 'Cuando la tragamonedas se alinea.', true, 'todas', false, 'tres_iguales', '{"n": 1}'),
  (86, 'Caja zen', 'raro', 3, '5 cierres seguidos con diferencia menor a Ref 1 en el conteo a ciegas.', '', false, 'cajeras', false, 'cierres_seguidos', '{"n": 5, "dif": 1}'),
  (87, 'Quince al céntimo', 'raro', 3, '15 cierres con diferencia menor a Ref 0,10 en el conteo a ciegas.', 'Exacta, una y otra vez.', true, 'cajeras', false, 'cierres_dif', '{"n": 15, "dif": 0.1}'),
  (88, 'Veterana de caja', 'raro', 3, 'Cierra 60 cajas.', 'Muchos, muchos cierres.', true, 'cajeras', false, 'cierres', '{"n": 60}'),
  (89, 'Cien despachos', 'raro', 3, 'Cobra 100 pedidos de delivery.', 'Ichiraku llega lejos.', true, 'cajeras', false, 'delivery', '{"n": 100}'),
  (90, 'Toda una sempai', 'raro', 3, 'Trabaja 100 turnos.', 'Ya las nuevas te piden consejos.', true, 'todas', false, 'turnos', '{"n": 100}'),
  (91, 'Sé la Top maid del mes', 'legendario', 5, 'Termina un mes en el puesto 1 del Top maid (con empate, lo ganan las dos).', '', false, 'meseras', false, 'top', '{"puesto": 1}'),
  (92, 'Heredera de Teuchi', 'legendario', 5, 'Vende 3.000 ramen.', '', false, 'todas', false, 'unidades', '{"n": 3000, "cat": "Ramen"}'),
  (93, 'Voluntad de fuego', 'legendario', 5, 'Vende 100 Hokage.', 'El sombrero de Hokage, una y otra vez.', true, 'todas', false, 'unidades', '{"n": 100, "nombres": ["Hokage"]}'),
  (94, 'Maestra de la carta', 'legendario', 5, 'Vende 40 de cada plato de las 6 secciones de la carta.', 'Cada plato de la carta, muchas veces.', true, 'todas', false, 'cada', '{"n": 40, "cats": ["Entradas", "Ramen", "Sushi", "Especiales", "Postres", "Bebidas"]}'),
  (95, 'Constelación Ichiraku', 'legendario', 5, 'Gana 120 estrellas.', '', false, 'todas', false, 'estrellas', '{"n": 120}'),
  (96, 'Imán de clientes', 'legendario', 5, '30 clientes distintos vuelven contigo.', 'Medio Ichiraku vuelve por ti.', true, 'todas', false, 'vuelven', '{"n": 30}'),
  (97, 'Alma del equipo', 'legendario', 5, 'Anota platos en 120 mesas de compañeras.', 'Siempre estás cuando el equipo te necesita.', true, 'meseras', false, 'mesas_companeras', '{"n": 120}'),
  (98, 'Shibu se rinde', 'legendario', 5, 'Cumple 200 misiones.', '', false, 'todas', false, 'misiones', '{"n": 200}'),
  (99, 'Mes de caja perfecta', 'legendario', 5, 'Un mes con 15 cierres o más, todos con diferencia menor a Ref 1 en el conteo a ciegas.', '', false, 'cajeras', false, 'mes_caja', '{"n": 15, "dif": 1}'),
  (100, 'Sala de trofeos', 'legendario', 5, 'Gana 60 logros.', 'Tu vitrina ya no cabe en la tablet.', true, 'todas', false, 'logros', '{"n": 60}'),
  (101, 'A tiempo', 'comun', 1, 'Llega a tiempo en 15 turnos.', '', false, 'todas', true, 'asistencia', '{"n": 15, "que": "a_tiempo"}'),
  (102, 'Recarga completa', 'comun', 1, 'Marca la salida y el regreso de tu descanso en 15 turnos.', 'Hasta las heroínas recargan energía.', true, 'todas', true, 'asistencia', '{"n": 15, "que": "descanso"}'),
  (103, 'Tren bala', 'poco', 2, '40 turnos seguidos sin llegar tarde.', '', false, 'todas', true, 'asistencia', '{"n": 40, "que": "racha_puntual"}'),
  (104, 'Trimestre puntual', 'raro', 3, '3 meses seguidos sin llegar tarde ni faltar (mínimo 18 turnos cada mes).', '', false, 'todas', true, 'asistencia', '{"meses": 3, "minimo": 18, "que": "trimestre"}')

on conflict (id) do update set nombre = excluded.nombre, rareza = excluded.rareza, puntos = excluded.puntos, condicion = excluded.condicion,
  pista = excluded.pista, misterioso = excluded.misterioso, para = excluded.para, pausa = excluded.pausa, tipo = excluded.tipo,
  params = excluded.params, updated_at = now()
  where (log_catalogo.nombre, log_catalogo.rareza, log_catalogo.puntos, log_catalogo.condicion, log_catalogo.pista, log_catalogo.misterioso,
         log_catalogo.para, log_catalogo.pausa, log_catalogo.tipo, log_catalogo.params)
        is distinct from (excluded.nombre, excluded.rareza, excluded.puntos, excluded.condicion, excluded.pista, excluded.misterioso,
                          excluded.para, excluded.pausa, excluded.tipo, excluded.params);

-- Desde cuándo cuentan: el momento en que se instalaron, guardado una sola vez (al volver a aplicar este archivo no cambia)
insert into public.pos_kv (key, value) values ('logros', jsonb_build_object('desde', now()))
on conflict (key) do update set value = jsonb_build_object('desde', now()) || coalesce(public.pos_kv.value, '{}'::jsonb), updated_at = now()
  where public.pos_kv.value is null or not (public.pos_kv.value ? 'desde');

-- ---------------------------------------------------------------- Ayudantes
-- Los logros que le faltan a una persona: los que no están en pausa, los de su grupo (meseras o cajeras) y los que no ganó
create or replace function public.log_pendientes(p_emp bigint) returns setof public.log_catalogo
language sql stable security definer set search_path = public as $$
  select c.* from public.log_catalogo c
  where not c.pausa and (c.para = 'todas' or c.para = public.mis_grupo(p_emp))
    and not exists (select 1 from public.log_ganados g where g.employee_id = p_emp and g.logro_id = c.id) $$;

-- La diferencia del conteo a ciegas de un cierre, en Ref: el primer conteo del efectivo ($ y Bs, el que se guarda antes de
-- ver lo esperado) contra lo esperado en ese momento, los Bs a la tasa de ese día. Null si no hubo conteo a ciegas o si
-- quedó sin contar algo que tenía dinero esperado (así un cierre sin contar no gana)
create or replace function public.log_dif_ciega(p_conteo jsonb, p_esperado jsonb, p_tasa numeric) returns numeric
language sql immutable set search_path = public as $$
  select case
    when jsonb_typeof(p_conteo) is distinct from 'object' then null
    when exists (select 1 from unnest(array['efectivo_usd', 'efectivo_bs']) k
                 where jsonb_typeof(p_conteo -> k) is distinct from 'number'
                   and abs(coalesce(case when jsonb_typeof(p_esperado -> k) = 'number' then (p_esperado ->> k)::numeric end, 0)) >= 0.01) then null
    else abs(coalesce(case when jsonb_typeof(p_conteo -> 'efectivo_usd') = 'number' then (p_conteo ->> 'efectivo_usd')::numeric end, 0)
             - coalesce(case when jsonb_typeof(p_esperado -> 'efectivo_usd') = 'number' then (p_esperado ->> 'efectivo_usd')::numeric end, 0))
       + (select case when b < 0.005 then 0 else b / nullif(p_tasa, 0) end
          from (select abs(coalesce(case when jsonb_typeof(p_conteo -> 'efectivo_bs') = 'number' then (p_conteo ->> 'efectivo_bs')::numeric end, 0)
                           - coalesce(case when jsonb_typeof(p_esperado -> 'efectivo_bs') = 'number' then (p_esperado ->> 'efectivo_bs')::numeric end, 0)) as b) z)
  end $$;

-- ¿Ya lo cumplió? [lleva, pide]; con «mas_de», hay que pasar el número (¡Más de 9.000!)
create or replace function public.log_cumple(p_params jsonb, p_par jsonb) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(jsonb_typeof(p_par -> 0) = 'number' and jsonb_typeof(p_par -> 1) = 'number' and (p_par ->> 1)::numeric > 0
     and case when coalesce((p_params ->> 'mas_de')::boolean, false) then (p_par ->> 0)::numeric > (p_par ->> 1)::numeric
              else (p_par ->> 0)::numeric >= (p_par ->> 1)::numeric end, false) $$;

-- Los días de turno que trabajó desde p_desde: anotó algo que se cobró o cobró una cuenta (un premio de la máquina no
-- cuenta), como mis_dias_trabajados
create or replace function public.log_trabajo(p_emp bigint, p_desde timestamptz) returns table (dia date)
language sql stable security definer set search_path = public as $$
  select public.pos_dia_turno(o.closed_at) from public.pos_items i join public.pos_orders o on o.id = i.order_id
  where i.created_by = p_emp and i.created_at >= p_desde - interval '1 day' and i.status <> 'anulado' and i.unit_price > 0
    and o.status = 'cobrada' and not coalesce(o.premio, false) and o.closed_at >= p_desde
  union
  select public.pos_dia_turno(o.closed_at) from public.pos_orders o
  where o.closed_by = p_emp and o.status = 'cobrada' and not coalesce(o.premio, false) and o.closed_at >= p_desde $$;

-- El primer día de turno entero desde que empezaron los logros (los de la meta del local se cuentan por días enteros)
create or replace function public.log_dia_inicio() returns date
language sql stable security definer set search_path = public as $$
  select case when public.mis_turno_ini(public.pos_dia_turno(d)) >= d then public.pos_dia_turno(d) else public.pos_dia_turno(d) + 1 end
  from (select public.log_desde() d) z where z.d < 'infinity'::timestamptz $$;

-- Guarda si el local pasó la meta en los días que ya terminaron (10 por vuelta como mucho; el de hoy se mira en vivo)
create or replace function public.log_dias_llenar() returns void
language plpgsql security definer set search_path = public as $$
declare d date; m jsonb; ini date := public.log_dia_inicio(); n int := 0;
begin
  if ini is null then return; end if;
  for d in select g::date from generate_series(ini::timestamp, (public.mis_hoy() - 1)::timestamp, interval '1 day') g
           where not exists (select 1 from public.log_dias x where x.fecha = g::date) order by 1 loop
    exit when n >= 10;
    m := public.meta_dia(d);
    insert into public.log_dias (fecha, vendido, meta, paso)
    values (d, coalesce((m ->> 'vendido')::numeric, 0), (m ->> 'meta')::numeric,
            (m ->> 'meta') is not null and coalesce((m ->> 'vendido')::numeric, 0) >= (m ->> 'meta')::numeric)
    on conflict (fecha) do nothing;
    n := n + 1;
  end loop;
end $$;

-- ---------------------------------------------------------------- Medir
-- Cuánto lleva de cada logro que le falta: {"<id>": [lleva, pide], …}. Todo desde que empezaron los logros (log_desde), con
-- consultas por grupo de logros (las ventas, los clientes, las estrellas, las misiones, el Top maid, la caja, los juegos, la
-- máquina y los turnos): cada grupo se mide solo si le falta alguno de ese grupo, y si un grupo falla, los demás siguen
-- (queda «_falla_<grupo>» con el error). Lo que vendió es lo de las mesas que abrió (mis_items_rango, la regla de las
-- misiones y de «Mis ventas»); un logro «en una comanda», «en un mismo turno» o «en una semana» lleva su mejor marca.
create or replace function public.log_medir(p_emp bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_desde timestamptz := public.log_desde(); v_d0 date; v_dini date; v_hoy date := public.mis_hoy(); v_res jsonb := '{}'::jsonb; v_parte jsonb; v_tipos text[];
begin
  if v_desde > now() then return v_res; end if;
  v_d0 := public.pos_dia_turno(v_desde); v_dini := public.log_dia_inicio();
  select array_agg(distinct p.tipo) into v_tipos from public.log_pendientes(p_emp) p;
  if v_tipos is null then return v_res; end if;

  -- 1) Ventas: unidades, de cada plato, en una comanda, en un mismo turno, entre fechas y el total vendido
  if v_tipos && array['comandas', 'unidades', 'ventas', 'cada', 'comanda_unidades', 'comanda_platos', 'comanda_secciones',
                    'turno_unidades', 'turno_platos', 'turno_todos', 'dias_con', 'unidades_fechas'] then
    begin
      with v as materialized (
             select i.order_id, i.qty, i.monto, i.nombre, i.cat, i.fecha, coalesce(i.variant, '') ilike 'gr%' as gr
             from public.mis_items_rango(p_emp, v_d0, v_hoy) i where i.cerrada >= v_desde),
           c as materialized (
             select p.id, p.tipo, p.params, coalesce((p.params ->> 'n')::numeric, 1) as n, p.params ->> 'cat' as cat,
                    coalesce((p.params ->> 'grande')::boolean, false) as grande,
                    array(select jsonb_array_elements_text(coalesce(p.params -> 'nombres', '[]'::jsonb))) as nombres,
                    array(select jsonb_array_elements_text(coalesce(p.params -> 'cats', '[]'::jsonb))) as cats
             from public.log_pendientes(p_emp) p),
           -- lo vendido por plato, y por plato y día de turno (se cuentan una vez y cada logro lee de aquí)
           vp as materialized (select v.cat, v.nombre, v.gr, sum(v.qty) as q from v group by 1, 2, 3),
           vd as materialized (select v.fecha, v.cat, v.nombre, v.gr, sum(v.qty) as q from v group by 1, 2, 3, 4),
           -- la carta de hoy (los platos disponibles), para «de cada plato de la carta»
           carta as (select k.name as cat, d.name as nombre from public.dishes d join public.categories k on k.id = d.category_id
                     where d.available and not coalesce(k.es_extra, false))
      -- (un plato cuenta para un logro por su sección «cat», por su nombre «nombres», como en la carta, y si es grande «grande»)
      select coalesce(jsonb_object_agg(z.id, z.par), '{}'::jsonb) into v_parte from (
        select c.id, jsonb_build_array((select count(distinct v.order_id) from v), c.n) as par from c where c.tipo = 'comandas'
        union all
        select c.id, jsonb_build_array((select coalesce(sum(vp.q), 0) from vp where (c.cat is null or vp.cat = c.cat)
               and (cardinality(c.nombres) = 0 or vp.nombre = any (c.nombres)) and (not c.grande or vp.gr)), c.n)
        from c where c.tipo = 'unidades'
        union all
        select c.id, jsonb_build_array((select coalesce(round(sum(v.monto), 2), 0) from v), coalesce((c.params ->> 'monto')::numeric, 0))
        from c where c.tipo = 'ventas'
        union all
        -- de cada plato de la lista (o de la carta de hoy en esas secciones): cuántos platos ya llegaron a n
        select c.id, jsonb_build_array(count(*) filter (where s.q >= c.n), count(*))
        from c cross join lateral (
          select y.nombre, coalesce((select sum(vp.q) from vp where vp.nombre = y.nombre), 0) as q
          from (select unnest(c.nombres) as nombre union select carta.nombre from carta where carta.cat = any (c.cats)) y) s
        where c.tipo = 'cada' group by c.id, c.n
        union all
        -- en una sola comanda (la mejor)
        select c.id, jsonb_build_array(coalesce((select max(t.q) from (select sum(v.qty) as q from v where (c.cat is null or v.cat = c.cat)
               and (cardinality(c.nombres) = 0 or v.nombre = any (c.nombres)) and (not c.grande or v.gr) group by v.order_id) t), 0), c.n)
        from c where c.tipo = 'comanda_unidades'
        union all
        select c.id, jsonb_build_array(coalesce((select max(t.k) from (select count(distinct v.nombre) as k from v
               where v.nombre = any (c.nombres) group by v.order_id) t), 0), cardinality(c.nombres))
        from c where c.tipo = 'comanda_platos'
        union all
        select c.id, jsonb_build_array(coalesce((select max(t.k) from (select count(distinct v.cat) as k from v
               where v.cat = any (c.cats) group by v.order_id) t), 0), cardinality(c.cats))
        from c where c.tipo = 'comanda_secciones'
        union all
        -- en un mismo turno (el mejor)
        select c.id, jsonb_build_array(coalesce((select max(t.q) from (select sum(vd.q) as q from vd where (c.cat is null or vd.cat = c.cat)
               and (cardinality(c.nombres) = 0 or vd.nombre = any (c.nombres)) and (not c.grande or vd.gr) group by vd.fecha) t), 0), c.n)
        from c where c.tipo = 'turno_unidades'
        union all
        select c.id, jsonb_build_array(coalesce((select max(t.k) from (select count(distinct vd.nombre) as k from vd
               where vd.nombre = any (c.nombres) group by vd.fecha) t), 0), cardinality(c.nombres))
        from c where c.tipo = 'turno_platos'
        union all
        -- todos los platos de la carta de esa sección en un mismo turno
        select c.id, jsonb_build_array(coalesce((select max(t.k) from (select count(distinct vd.nombre) as k from vd
               where vd.cat = c.cat and vd.nombre in (select carta.nombre from carta where carta.cat = c.cat) group by vd.fecha) t), 0),
               (select count(*) from carta where carta.cat = c.cat))
        from c where c.tipo = 'turno_todos'
        union all
        select c.id, jsonb_build_array((select count(distinct vd.fecha) from vd where (c.cat is null or vd.cat = c.cat)
               and (cardinality(c.nombres) = 0 or vd.nombre = any (c.nombres)) and (not c.grande or vd.gr)), c.n)
        from c where c.tipo = 'dias_con'
        union all
        -- entre dos fechas del año (las del mismo año juntas)
        select c.id, jsonb_build_array(coalesce((select max(t.q) from (select sum(vd.q) as q from vd
               where (c.cat is null or vd.cat = c.cat) and (cardinality(c.nombres) = 0 or vd.nombre = any (c.nombres)) and (not c.grande or vd.gr)
                 and extract(month from vd.fecha) = (c.params ->> 'mes')::int
                 and extract(day from vd.fecha) between (c.params ->> 'dia_desde')::int and (c.params ->> 'dia_hasta')::int
               group by extract(year from vd.fecha)) t), 0), c.n)
        from c where c.tipo = 'unidades_fechas') z;
      v_res := v_res || v_parte;
    exception when others then v_res := v_res || jsonb_build_object('_falla_ventas', sqlerrm);
    end;
  end if;

  -- 2) Clientes y mesas: los que vuelven con ella, la visita número 10, los clientes nuevos, los sellos, las cuentas
  --    divididas, las mesas de compañeras y las zonas del local
  if v_tipos && array['vuelven', 'visita', 'clientes_nuevos', 'sellos', 'divididas', 'mesas_companeras', 'mesas_zonas', 'zonas_turno'] then
    begin
      with c as materialized (
             select p.id, p.tipo, p.params, coalesce((p.params ->> 'n')::numeric, 1) as n,
                    array(select jsonb_array_elements_text(coalesce(p.params -> 'areas', '[]'::jsonb))) as areas
             from public.log_pendientes(p_emp) p),
           -- las cuentas que ella abrió (toda la mesa es de quien la abrió) y se cobraron
           mias as materialized (
             select o.id, o.customer_id, o.table_id, o.split, public.pos_dia_turno(o.closed_at) as dia
             from public.pos_orders o
             where o.opened_by = p_emp and o.status = 'cobrada' and not coalesce(o.premio, false) and o.closed_at >= v_desde)
      select coalesce(jsonb_object_agg(z.id, z.par), '{}'::jsonb) into v_parte from (
        -- un cliente que ella atendió vuelve otro día y lo atiende ella
        select c.id, jsonb_build_array((select count(distinct t.customer_id) from (select m.customer_id, m.dia,
               min(m.dia) over (partition by m.customer_id) as primero from mias m where m.customer_id is not null) t where t.dia > t.primero), c.n) as par
        from c where c.tipo = 'vuelven'
        union all
        -- abrió la comanda de un cliente en su visita número n a Ichiraku (sus días con una cuenta cobrada, con toda su historia)
        select c.id, jsonb_build_array((select count(*) from (
                 select k.customer_id, k.dia, dense_rank() over (partition by k.customer_id order by k.dia) as num
                 from (select distinct o.customer_id, public.pos_dia_turno(o.closed_at) as dia from public.pos_orders o
                       where o.status = 'cobrada' and o.customer_id in (select m.customer_id from mias m where m.customer_id is not null)) k) n
               join (select distinct m.customer_id, m.dia from mias m where m.customer_id is not null) m on m.customer_id = n.customer_id and m.dia = n.dia
               where n.num = c.n), 1)
        from c where c.tipo = 'visita'
        union all
        -- clientes registrados desde el inicio, en una cuenta de ese mismo día que ella abrió o cobró
        select c.id, jsonb_build_array((select count(distinct k.id) from public.customers k join public.pos_orders o on o.customer_id = k.id
               where k.created_at >= v_desde and o.status = 'cobrada' and (o.opened_by = p_emp or o.closed_by = p_emp)
                 and public.pos_dia_turno(o.closed_at) = public.pos_dia_turno(k.created_at)), c.n)
        from c where c.tipo = 'clientes_nuevos'
        union all
        -- sellos de la tarjeta de puntos en cuentas que ella abrió o cobró
        select c.id, jsonb_build_array((select count(*) from public.pos_orders o where o.sello and o.status = 'cobrada' and o.closed_at >= v_desde
               and (o.opened_by = p_emp or o.closed_by = p_emp)), c.n)
        from c where c.tipo = 'sellos'
        union all
        select c.id, jsonb_build_array((select count(*) from mias m where coalesce((m.split ->> 'n')::int, 0) >= 2), c.n)
        from c where c.tipo = 'divididas'
        union all
        -- mesas que abrió otra en las que ella anotó platos
        select c.id, jsonb_build_array((select count(distinct o.id) from public.pos_items i join public.pos_orders o on o.id = i.order_id
               where i.created_by = p_emp and i.created_at >= v_desde and i.status <> 'anulado' and i.unit_price > 0
                 and o.status = 'cobrada' and o.kind = 'mesa' and o.opened_by <> p_emp and o.closed_at >= v_desde), c.n)
        from c where c.tipo = 'mesas_companeras'
        union all
        select c.id, jsonb_build_array((select count(distinct t.id) from mias m join public.pos_tables t on t.id = m.table_id
               where t.active and t.area = any (c.areas)),
               (select count(*) from public.pos_tables t where t.active and t.area = any (c.areas)))
        from c where c.tipo = 'mesas_zonas'
        union all
        select c.id, jsonb_build_array((select count(*) from (select m.dia from mias m join public.pos_tables t on t.id = m.table_id
               where t.area = any (c.areas) group by m.dia having count(distinct t.area) = cardinality(c.areas)) d), c.n)
        from c where c.tipo = 'zonas_turno') z;
      v_res := v_res || v_parte;
    exception when others then v_res := v_res || jsonb_build_object('_falla_clientes', sqlerrm);
    end;
  end if;

  -- 3) Estrellas (las de los clientes, como en su carnet: +1 por opinión de 4 o 5 en una mesa que atendió, hasta 2 por día)
  --    y opiniones del mes en las mesas que abrió
  if v_tipos && array['estrellas', 'estrellas_semana', 'estrellas_dias_semana', 'opiniones_mes'] then
    begin
      with c as materialized (select p.id, p.tipo, p.params, coalesce((p.params ->> 'n')::numeric, 1) as n from public.log_pendientes(p_emp) p),
           ops as materialized (
             select o.order_id, o.rating, coalesce(o.answered_at, o.updated_at, o.created_at) as at from public.opiniones o
             where o.rating is not null and o.order_id in (select i.order_id from public.pos_items i
               where i.created_by = p_emp and i.created_at >= v_desde - interval '1 day' and i.status <> 'anulado')),
           f as (select ops.order_id, ops.at, case when ops.rating >= 4 then 1 when ops.rating <= 2 then -1 else 0 end as d
                 from ops where p_emp = any (public.opinion_atendieron(ops.order_id))),
           t as (select f.at, case when f.d > 0 and row_number() over (partition by (f.at at time zone 'America/Caracas')::date, f.d > 0
                                                                       order by f.at, f.order_id) > 2 then 0 else f.d end as d from f),
           g as materialized (select public.pos_dia_turno(t.at) as dia from t where t.d > 0 and t.at >= v_desde),
           om as (select (date_trunc('month', o.answered_at at time zone 'America/Caracas'))::date as mes, o.rating
                  from public.opiniones o join public.pos_orders po on po.id = o.order_id
                  where po.opened_by = p_emp and o.rating is not null and o.created_at >= v_desde - interval '1 day' and o.answered_at >= v_desde)
      select coalesce(jsonb_object_agg(z.id, z.par), '{}'::jsonb) into v_parte from (
        select c.id, jsonb_build_array((select count(*) from g), c.n) as par from c where c.tipo = 'estrellas'
        union all
        select c.id, jsonb_build_array(coalesce((select max(w.k) from (select count(*) as k from g group by date_trunc('week', g.dia::timestamp)) w), 0), c.n)
        from c where c.tipo = 'estrellas_semana'
        union all
        select c.id, jsonb_build_array(coalesce((select max(w.k) from (select count(distinct g.dia) as k from g group by date_trunc('week', g.dia::timestamp)) w), 0), c.n)
        from c where c.tipo = 'estrellas_dias_semana'
        union all
        -- meses ya terminados con n opiniones o más en sus mesas y ninguna de «mala» estrellas o menos
        select c.id, jsonb_build_array((select count(*) from (select om.mes, count(*) as k, count(*) filter (where om.rating <= coalesce((c.params ->> 'mala')::int, 2)) as malas
               from om group by om.mes) m
               where m.mes < date_trunc('month', now() at time zone 'America/Caracas')::date and m.k >= c.n and m.malas = 0), 1)
        from c where c.tipo = 'opiniones_mes') z;
      v_res := v_res || v_parte;
    exception when others then v_res := v_res || jsonb_build_object('_falla_estrellas', sqlerrm);
    end;
  end if;

  -- 4) Misiones cumplidas (mis_logros: las del día, la extra y las de las cartas; las difíciles son las de nivel 3)
  if v_tipos && array['misiones', 'dia_perfecto', 'misiones_mes', 'racha_misiones'] then
    begin
      with c as materialized (select p.id, p.tipo, p.params, coalesce((p.params ->> 'n')::numeric, 1) as n from public.log_pendientes(p_emp) p),
           l as materialized (
             select l.fecha, l.nivel as slot, coalesce(p.nivel, case when l.nivel between 1 and 3 then l.nivel end) as nivel
             from public.mis_logros l
             left join public.mis_personal p on p.employee_id = l.employee_id and p.fecha = l.fecha and p.slot = l.nivel and l.nivel >= 10
             where l.employee_id = p_emp and l.at >= v_desde)
      select coalesce(jsonb_object_agg(z.id, z.par), '{}'::jsonb) into v_parte from (
        select c.id, jsonb_build_array((select count(*) from l where not c.params ? 'nivel' or l.nivel = (c.params ->> 'nivel')::int), c.n) as par
        from c where c.tipo = 'misiones'
        union all
        -- días con las 3 del día cumplidas (fácil, media y difícil)
        select c.id, jsonb_build_array((select count(*) from (select l.fecha from l where l.slot between 1 and 3 group by l.fecha
               having count(distinct l.slot) = 3) d), c.n)
        from c where c.tipo = 'dia_perfecto'
        union all
        select c.id, jsonb_build_array(coalesce((select max(m.k) from (select count(distinct l.fecha) as k from l
               group by date_trunc('month', l.fecha::timestamp)) m), 0), c.n)
        from c where c.tipo = 'misiones_mes'
        union all
        -- turnos seguidos (los que trabajó; sus días libres no cortan) con al menos una misión cumplida: la racha más larga
        select c.id, jsonb_build_array(coalesce((select max(t.k) from (select count(*) as k from (
                 select s.con, sum(case when s.con then 0 else 1 end) over (order by s.dia) as grupo
                 from (select w.dia, exists (select 1 from l where l.fecha = w.dia) as con
                       from (select lt.dia from public.log_trabajo(p_emp, v_desde) lt union select l.fecha from l) w) s) q
               where q.con group by q.grupo) t), 0), c.n)
        from c where c.tipo = 'racha_misiones') z;
      v_res := v_res || v_parte;
    exception when others then v_res := v_res || jsonb_build_object('_falla_misiones', sqlerrm);
    end;
  end if;

  -- 5) Top maid: el podio de cada mes queda en mis_top_premios cuando se reparte (al empezar el mes siguiente)
  if v_tipos && array['top', 'remontada'] then
    begin
      with c as materialized (select p.id, p.tipo, p.params from public.log_pendientes(p_emp) p)
      select coalesce(jsonb_object_agg(z.id, z.par), '{}'::jsonb) into v_parte from (
        select c.id, jsonb_build_array((select count(*) from public.mis_top_premios t where t.employee_id = p_emp and t.at >= v_desde
               and t.puesto <= coalesce((c.params ->> 'puesto')::int, 3)), 1) as par
        from c where c.tipo = 'top'
        union all
        -- en el podio un mes en que el anterior hubo podio, ella sumó puntos de misiones y no quedó entre las 3
        select c.id, jsonb_build_array((select count(*) from public.mis_top_premios t where t.employee_id = p_emp and t.at >= v_desde and t.puesto <= 3
               and exists (select 1 from public.mis_top_premios a where a.mes = (t.mes - interval '1 month')::date)
               and not exists (select 1 from public.mis_top_premios a where a.mes = (t.mes - interval '1 month')::date and a.employee_id = p_emp and a.puesto <= 3)
               and exists (select 1 from public.mis_logros l where l.employee_id = p_emp and l.nivel <= 3 and l.puntos > 0
                           and l.fecha >= (t.mes - interval '1 month')::date and l.fecha < t.mes)), 1)
        from c where c.tipo = 'remontada') z;
      v_res := v_res || v_parte;
    exception when others then v_res := v_res || jsonb_build_object('_falla_top', sqlerrm);
    end;
  end if;

  -- 6) Caja: los cierres que hizo, su conteo a ciegas y los delivery que cobró
  if v_tipos && array['cierres', 'cierres_dif', 'cierres_seguidos', 'finde_cuadrado', 'mes_caja', 'delivery'] then
    begin
      with c as materialized (select p.id, p.tipo, p.params, coalesce((p.params ->> 'n')::numeric, 1) as n,
                                     coalesce((p.params ->> 'dif')::numeric, 1) as dif from public.log_pendientes(p_emp) p),
           s as materialized (
             select s.id, s.closed_at, public.pos_dia_turno(s.opened_at) as dia,
                    public.log_dif_ciega(s.blind_count, s.blind_expected,
                      (select rt.eur from public.pos_rates rt where rt.rate_date <= (s.closed_at at time zone 'America/Caracas')::date
                       order by rt.rate_date desc limit 1)) as dif
             from public.pos_sessions s where s.closed_by = p_emp and s.status = 'cerrada' and s.closed_at >= v_desde)
      select coalesce(jsonb_object_agg(z.id, z.par), '{}'::jsonb) into v_parte from (
        select c.id, jsonb_build_array((select count(*) from s), c.n) as par from c where c.tipo = 'cierres'
        union all
        select c.id, jsonb_build_array((select count(*) from s where s.dif < c.dif), c.n) from c where c.tipo = 'cierres_dif'
        union all
        -- cierres seguidos (los suyos, en orden) con diferencia menor: la racha más larga
        select c.id, jsonb_build_array(coalesce((select max(t.k) from (select count(*) as k from (
                 select coalesce(s.dif < c.dif, false) as ok, sum(case when s.dif < c.dif then 0 else 1 end) over (order by s.closed_at, s.id) as grupo from s) q
               where q.ok group by q.grupo) t), 0), c.n)
        from c where c.tipo = 'cierres_seguidos'
        union all
        -- un sábado y el domingo siguiente (días de turno) con cierres suyos, todos con diferencia menor
        select c.id, jsonb_build_array((select count(*) from (select s.dia, bool_and(coalesce(s.dif < c.dif, false)) as ok from s group by s.dia) d
               where d.ok and extract(isodow from d.dia) = 6
                 and exists (select 1 from s s2 where s2.dia = d.dia + 1)
                 and not exists (select 1 from s s2 where s2.dia = d.dia + 1 and not coalesce(s2.dif < c.dif, false))), 1)
        from c where c.tipo = 'finde_cuadrado'
        union all
        -- un mes ya terminado con n cierres o más, todos con diferencia menor
        select c.id, jsonb_build_array((select count(*) from (select date_trunc('month', s.dia::timestamp)::date as mes, count(*) as k,
               bool_and(coalesce(s.dif < c.dif, false)) as ok from s group by 1) m
               where m.k >= c.n and m.ok and (m.mes + interval '1 month')::date <= v_hoy), 1)
        from c where c.tipo = 'mes_caja'
        union all
        select c.id, jsonb_build_array((select count(*) from public.pos_orders o where o.closed_by = p_emp and o.status = 'cobrada' and o.kind = 'delivery'
               and not coalesce(o.premio, false) and o.closed_at >= v_desde), c.n)
        from c where c.tipo = 'delivery') z;
      v_res := v_res || v_parte;
    exception when others then v_res := v_res || jsonb_build_object('_falla_caja', sqlerrm);
    end;
  end if;

  -- 7) Juegos: partidas, la casilla x3, el blackjack natural, las manos ganadas seguidas y ganar en los tres
  if v_tipos && array['partidas', 'ruleta', 'bj_natural', 'bj_racha', 'arcade', 'tres_iguales'] then
    begin
      with c as materialized (select p.id, p.tipo, p.params, coalesce((p.params ->> 'n')::numeric, 1) as n from public.log_pendientes(p_emp) p),
           j as materialized (
             select p.id, p.juego, p.resultado, p.estado, p.at,
                    coalesce(case p.juego
                      when 'tragamonedas' then (p.resultado -> 'carretes' ->> 0) = (p.resultado -> 'carretes' ->> 1)
                                            or (p.resultado -> 'carretes' ->> 1) = (p.resultado -> 'carretes' ->> 2)
                                            or (p.resultado -> 'carretes' ->> 0) = (p.resultado -> 'carretes' ->> 2)
                      when 'ruleta' then coalesce((p.resultado ->> 'mult')::int, 0) > 0
                      else p.estado = 'terminada' and p.resultado ->> 'final' in ('gano', 'blackjack') end, false) as gano
             from public.jgo_partidas p where p.employee_id = p_emp and p.at >= v_desde)
      select coalesce(jsonb_object_agg(z.id, z.par), '{}'::jsonb) into v_parte from (
        select c.id, jsonb_build_array((select count(*) from j), c.n) as par from c where c.tipo = 'partidas'
        union all
        select c.id, jsonb_build_array((select count(*) from j where j.juego = 'ruleta'
               and coalesce((j.resultado ->> 'mult')::int, 0) >= coalesce((c.params ->> 'mult')::int, 3)), 1)
        from c where c.tipo = 'ruleta'
        union all
        -- 21 con las 2 primeras cartas
        select c.id, jsonb_build_array((select count(*) from j where j.juego = 'blackjack' and jsonb_typeof(j.resultado -> 'jugador') = 'array'
               and jsonb_array_length(j.resultado -> 'jugador') >= 2
               and public.jgo_bj_total(jsonb_build_array(j.resultado -> 'jugador' -> 0, j.resultado -> 'jugador' -> 1)) = 21), c.n)
        from c where c.tipo = 'bj_natural'
        union all
        -- manos de blackjack ganadas seguidas (un empate o una perdida cortan): la racha más larga
        select c.id, jsonb_build_array(coalesce((select max(t.k) from (select count(*) as k from (
                 select j.gano, sum(case when j.gano then 0 else 1 end) over (order by j.at, j.id) as grupo
                 from j where j.juego = 'blackjack' and j.estado = 'terminada') q
               where q.gano group by q.grupo) t), 0), c.n)
        from c where c.tipo = 'bj_racha'
        union all
        select c.id, jsonb_build_array((select count(distinct j.juego) from j where j.gano), 3) from c where c.tipo = 'arcade'
        union all
        select c.id, jsonb_build_array((select count(*) from j where j.juego = 'tragamonedas'
               and (j.resultado -> 'carretes' ->> 0) = (j.resultado -> 'carretes' ->> 1) and (j.resultado -> 'carretes' ->> 1) = (j.resultado -> 'carretes' ->> 2)), c.n)
        from c where c.tipo = 'tres_iguales') z;
      v_res := v_res || v_parte;
    exception when others then v_res := v_res || jsonb_build_object('_falla_juegos', sqlerrm);
    end;
  end if;

  -- 8) La máquina: premios canjeados (los que no se rechazaron) y cartas compradas, regaladas o ganadas
  if v_tipos && array['canjes', 'canje_plato', 'canjes_distintos', 'comodines', 'regalo', 'duelo'] then
    begin
      with c as materialized (
             select p.id, p.tipo, p.params, coalesce((p.params ->> 'n')::numeric, 1) as n,
                    array(select jsonb_array_elements_text(coalesce(p.params -> 'nombres', '[]'::jsonb))) as nombres
             from public.log_pendientes(p_emp) p),
           k as materialized (
             select t.id, t.item_id, t.nombre, coalesce(d.name, t.nombre) as plato from public.tienda_canjes t
             left join public.tienda_items ti on ti.id = t.item_id left join public.dishes d on d.id = ti.dish_id
             where t.employee_id = p_emp and t.estado <> 'rechazado' and t.at >= v_desde),
           cm as materialized (select cx.efecto, cx.datos, cx.at, cx.usado_at from public.com_compras cx
                               where cx.employee_id = p_emp and (cx.at >= v_desde or cx.usado_at >= v_desde))
      select coalesce(jsonb_object_agg(z.id, z.par), '{}'::jsonb) into v_parte from (
        select c.id, jsonb_build_array((select count(*) from k), c.n) as par from c where c.tipo = 'canjes'
        union all
        select c.id, jsonb_build_array((select count(*) from k where k.plato = any (c.nombres) or k.nombre = any (c.nombres)), c.n)
        from c where c.tipo = 'canje_plato'
        union all
        select c.id, jsonb_build_array((select count(distinct coalesce(k.item_id::text, k.nombre)) from k), c.n) from c where c.tipo = 'canjes_distintos'
        union all
        select c.id, jsonb_build_array((select count(*) from cm where cm.at >= v_desde), c.n) from c where c.tipo = 'comodines'
        union all
        select c.id, jsonb_build_array((select count(*) from cm where cm.efecto = 'regalo' and cm.at >= v_desde), c.n) from c where c.tipo = 'regalo'
        union all
        select c.id, jsonb_build_array((select count(*) from cm where cm.efecto = 'duelo' and cm.datos ->> 'resultado' = 'gano' and cm.usado_at >= v_desde), c.n)
        from c where c.tipo = 'duelo') z;
      v_res := v_res || v_parte;
    exception when others then v_res := v_res || jsonb_build_object('_falla_maquina', sqlerrm);
    end;
  end if;

  -- 9) Turnos trabajados y la meta del local (los días ya terminados están en log_dias; el de hoy se mira en vivo)
  if v_tipos && array['turnos', 'meta_turnos', 'meta_seguidos'] then
    begin
      with c as materialized (select p.id, p.tipo, p.params, coalesce((p.params ->> 'n')::numeric, 1) as n from public.log_pendientes(p_emp) p),
           w as materialized (select lt.dia from public.log_trabajo(p_emp, v_desde) lt),
           mh as (select public.meta_dia(v_hoy) as m),
           dd as materialized (
             select ld.fecha, ld.vendido, ld.paso from public.log_dias ld where ld.fecha >= v_dini and ld.fecha < v_hoy
             union all
             select v_hoy, coalesce((mh.m ->> 'vendido')::numeric, 0),
                    (mh.m ->> 'meta') is not null and coalesce((mh.m ->> 'vendido')::numeric, 0) >= (mh.m ->> 'meta')::numeric
             from mh where v_hoy >= v_dini),
           -- los días (en que se vendió) que el local pasó la meta, en tramos de días seguidos
           pp as materialized (
             select q.fecha, q.trabajo, q.isla, row_number() over (partition by q.isla order by q.fecha) as k
             from (select dd.fecha, dd.paso, w.dia is not null as trabajo, sum(case when dd.paso then 0 else 1 end) over (order by dd.fecha) as isla
                   from dd left join w on w.dia = dd.fecha where dd.vendido > 0) q
             where q.paso)
      select coalesce(jsonb_object_agg(z.id, z.par), '{}'::jsonb) into v_parte from (
        select c.id, jsonb_build_array((select count(*) from w), c.n) as par from c where c.tipo = 'turnos'
        union all
        select c.id, jsonb_build_array((select count(*) from dd join w on w.dia = dd.fecha where dd.paso), c.n) from c where c.tipo = 'meta_turnos'
        union all
        -- n días seguidos pasando la meta, con al menos «trabajo» de ellos trabajados por ella
        select c.id, jsonb_build_array((select count(*) from pp a
               where (select count(*) from pp b where b.isla = a.isla and b.k between a.k and a.k + c.n - 1) = c.n
                 and (select count(*) from pp b where b.isla = a.isla and b.k between a.k and a.k + c.n - 1 and b.trabajo)
                     >= coalesce((c.params ->> 'trabajo')::int, 0)), 1)
        from c where c.tipo = 'meta_seguidos') z;
      v_res := v_res || v_parte;
    exception when others then v_res := v_res || jsonb_build_object('_falla_turnos', sqlerrm);
    end;
  end if;
  return v_res;
end $$;

-- Mide a una persona y le da los logros que ya cumplió (cada uno una sola vez): sus puntos van a la máquina (mis_puntos,
-- motivo 'logro', ref_id = el logro ganado). Al final, «Sala de trofeos» con los que ya tiene. Guarda lo que lleva de cada
-- uno (log_revision) para la sección «Logros». Devuelve cuántos ganó, o -1 si otra tablet la estaba midiendo.
create or replace function public.log_revisar(p_emp bigint) returns int
language plpgsql security definer set search_path = public as $$
declare m jsonb; c record; gid bigint; nuevos int := 0; total int;
begin
  if not public.mis_juega(p_emp) or not coalesce((public.log_ajustes() ->> 'activo')::boolean, true) or public.log_desde() > now() then return 0; end if;
  if not pg_try_advisory_xact_lock(hashtext('log_revisar'), p_emp::int) then return -1; end if;
  begin perform public.log_dias_llenar(); exception when others then null; end;
  m := public.log_medir(p_emp);
  for c in select p.* from public.log_pendientes(p_emp) p order by p.tipo = 'logros', p.id loop
    if c.tipo = 'logros' then
      select count(*) into total from public.log_ganados where employee_id = p_emp;
      m := m || jsonb_build_object(c.id::text, jsonb_build_array(total, coalesce((c.params ->> 'n')::int, 1)));
    end if;
    if public.log_cumple(c.params, m -> c.id::text) then
      gid := null;
      insert into public.log_ganados (employee_id, logro_id, puntos) values (p_emp, c.id, c.puntos)
      on conflict (employee_id, logro_id) do nothing returning id into gid;
      if gid is not null then
        if c.puntos > 0 then insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, c.puntos, 'logro', gid); end if;
        nuevos := nuevos + 1;
      end if;
    end if;
  end loop;
  insert into public.log_revision (employee_id, at, avance) values (p_emp, now(), m)
  on conflict (employee_id) do update set at = excluded.at, avance = excluded.avance;
  return nuevos;
end $$;

-- Lo mismo, pero como mucho una vez cada «revisar_seg» segundos por persona (2 minutos): la tablet pregunta cada 30 s
create or replace function public.log_revisar_si_toca(p_emp bigint) returns int
language plpgsql security definer set search_path = public as $$
declare seg int := coalesce(case when (public.log_ajustes() ->> 'revisar_seg') ~ '^\d{1,6}$' then (public.log_ajustes() ->> 'revisar_seg')::int end, 120);
begin
  if exists (select 1 from public.log_revision r where r.employee_id = p_emp and r.at > now() - make_interval(secs => seg)) then return 0; end if;
  return public.log_revisar(p_emp);
end $$;

-- ---------------------------------------------------------------- Para la tablet
-- Lo que va en mis_estado (cada 30 s): cuántos ganó de cuántos (los de su grupo, sin los de pausa) y los nuevos que la
-- tablet todavía no anunció. Null si los logros están apagados o no juega (la tablet no muestra la sección).
create or replace function public.log_tablet(p_emp bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g text;
begin
  if not coalesce((public.log_ajustes() ->> 'activo')::boolean, true) or public.log_desde() = 'infinity'::timestamptz or not public.mis_juega(p_emp) then
    return null;
  end if;
  begin perform public.log_revisar_si_toca(p_emp); exception when others then null; end;
  g := public.mis_grupo(p_emp);
  return (select jsonb_build_object('ganados', count(x.gid), 'total', count(*), 'puntos', coalesce(sum(x.gpts), 0), 'ultimo', max(x.gat),
            'nuevos', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'n', n.logro_id, 'nombre', n.nombre, 'rareza', n.rareza, 'puntos', n.puntos))
                                from (select gg.id, gg.logro_id, cc.nombre, cc.rareza, gg.puntos from public.log_ganados gg join public.log_catalogo cc on cc.id = gg.logro_id
                                      where gg.employee_id = p_emp and not gg.visto order by gg.at, gg.id limit 20) n), '[]'::jsonb))
          from (select c.id, gg.id as gid, gg.at as gat, gg.puntos as gpts from public.log_catalogo c
                left join public.log_ganados gg on gg.logro_id = c.id and gg.employee_id = p_emp
                where (not c.pausa and (c.para = 'todas' or c.para = g)) or gg.id is not null) x);
end $$;

-- La sección «Logros» de Mi perfil: todos los suyos (los de su grupo, sin los de pausa, y los que ya ganó). Los ganados con
-- su fecha; los que se ven, con lo que piden y cuánto lleva (si se cuenta); de un misterioso sin ganar va solo su pista:
-- ni el nombre ni lo que pide salen de la base.
create or replace function public.log_lista(p_emp bigint, p_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g text; av jsonb;
  mejor text[] := array['comanda_unidades', 'comanda_platos', 'comanda_secciones', 'turno_unidades', 'turno_platos', 'turno_todos', 'unidades_fechas',
                        'estrellas_semana', 'estrellas_dias_semana', 'misiones_mes', 'racha_misiones', 'cierres_seguidos', 'bj_racha'];
begin
  perform public.pos_auth(p_emp, p_pin);
  if not public.mis_juega(p_emp) then raise exception 'Los logros son para las meseras y cajeras'; end if;
  begin perform public.log_revisar_si_toca(p_emp); exception when others then null; end;
  g := public.mis_grupo(p_emp);
  select r.avance into av from public.log_revision r where r.employee_id = p_emp;
  av := coalesce(av, '{}'::jsonb);
  return (select jsonb_build_object('ganados', count(x.gid), 'total', count(*), 'puntos', coalesce(sum(x.gpts), 0), 'grupo', g,
            'lista', coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
              'n', x.id, 'rareza', x.rareza, 'puntos', x.puntos, 'misterioso', x.misterioso, 'ganado', x.gid is not null, 'at', x.gat,
              'nombre', case when x.gid is not null or not x.misterioso then x.nombre end,
              'texto', case when x.gid is not null or not x.misterioso then x.condicion end,
              'pista', case when x.gid is null and x.misterioso and x.pista <> '' then x.pista end,
              'actual', case when x.ve then (av -> x.id::text ->> 0)::numeric end,
              'meta', case when x.ve then (av -> x.id::text ->> 1)::numeric end,
              'mejor', case when x.ve and x.tipo = any (mejor) then true end)) order by x.id), '[]'::jsonb))
          from (select c.*, gg.id as gid, gg.at as gat, gg.puntos as gpts,
                       gg.id is null and not c.misterioso and jsonb_typeof(av -> c.id::text -> 1) = 'number' and (av -> c.id::text ->> 1)::numeric > 1 as ve
                from public.log_catalogo c left join public.log_ganados gg on gg.logro_id = c.id and gg.employee_id = p_emp
                where (not c.pausa and (c.para = 'todas' or c.para = g)) or gg.id is not null) x);
end $$;

-- La tablet ya anunció estos logros
create or replace function public.log_visto(p_emp bigint, p_pin text, p_ids bigint[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.pos_auth(p_emp, p_pin);
  update public.log_ganados set visto = true where employee_id = p_emp and id = any (coalesce(p_ids, '{}'::bigint[])) and not visto;
end $$;

-- ---------------------------------------------------------------- Permisos
revoke execute on function public.log_ajustes(), public.log_desde(), public.log_puntos(text), public.log_pendientes(bigint),
  public.log_dif_ciega(jsonb, jsonb, numeric), public.log_cumple(jsonb, jsonb),
  public.log_trabajo(bigint, timestamptz), public.log_dia_inicio(), public.log_dias_llenar(), public.log_medir(bigint),
  public.log_revisar(bigint), public.log_revisar_si_toca(bigint), public.log_tablet(bigint)
  from anon, public, authenticated;

do $$
declare t text;
begin
  foreach t in array array['log_catalogo', 'log_ganados', 'log_revision', 'log_dias'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

revoke execute on function public.log_lista(bigint, text), public.log_visto(bigint, text, bigint[]) from anon, public;

grant execute on function public.log_lista(bigint, text), public.log_visto(bigint, text, bigint[]) to authenticated, service_role;

-- Revisión dentro del ensayo: al final lanza un error a propósito para que nada quede guardado
do $v$
declare r jsonb;
begin
  r := jsonb_build_object(
    'pasar_mesa', (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'pos_pasar_mesa'),
    'pasar_auth', has_function_privilege('authenticated', 'public.pos_pasar_mesa(bigint, text, bigint, bigint)', 'execute'),
    'pasar_anon', has_function_privilege('anon', 'public.pos_pasar_mesa(bigint, text, bigint, bigint)', 'execute'),
    'internas_cerradas', not (has_function_privilege('authenticated', 'public.pos_emp_name(bigint)', 'execute')
                              or has_function_privilege('authenticated', 'public.pos_bill_text(bigint, text)', 'execute')
                              or has_function_privilege('authenticated', 'public.mis_items_rango(bigint, date, date)', 'execute')),
    'regla_misiones', (select prosrc like '%o.opened_by = p_emp%' from pg_proc where oid = 'public.mis_items_rango(bigint, date, date)'::regprocedure),
    'regla_tops', (select prosrc like '%group by o.opened_by%' from pg_proc where oid = 'public.pos_ranking(date, date)'::regprocedure),
    'pedido_trae_dueña', (select prosrc like '%opened_by_id%' from pg_proc where oid = 'public.pos_order(bigint)'::regprocedure),
    'mesas_22_11', (select jsonb_object_agg(split_part(e.name, ' ', 1), x.monto) from (
                      select e2.id, (select coalesce(sum(m.monto), 0) from public.mis_items_rango(e2.id, date '2026-11-22', date '2026-11-22') m) monto
                      from public.employees e2 where e2.active and e2.pos_pin_hash is not null) x join public.employees e on e.id = x.id where x.monto > 0),
    'salida_adelanto_auth', has_function_privilege('authenticated', 'public.pos_cash_out(bigint, text, text, numeric, text, text, bigint)', 'execute'),
    'salida_adelanto_anon', has_function_privilege('anon', 'public.pos_cash_out(bigint, text, text, numeric, text, text, bigint)', 'execute'),
    'salida_vieja', (select count(*) from pg_proc where oid = to_regprocedure('public.pos_cash_out(bigint, text, text, numeric, text, text)')),
    'sync_day_cerrada', not (has_function_privilege('anon', 'public.pos_sync_day(date, boolean)', 'execute')
                             or has_function_privilege('authenticated', 'public.pos_sync_day(date, boolean)', 'execute')),
    'internas_cerradas', not (has_function_privilege('authenticated', 'public.pos_emp_name(bigint)', 'execute')
                              or has_function_privilege('authenticated', 'public.pos_bill_text(bigint, text)', 'execute')
                              or has_function_privilege('authenticated', 'public.pos_pay_core(bigint, bigint, jsonb, text, boolean, timestamptz, boolean, jsonb)', 'execute')
                              or has_function_privilege('authenticated', 'public.mis_cierre_final(date, timestamptz)', 'execute')
                              or has_function_privilege('authenticated', 'public.att_estado(bigint)', 'execute')),
    'tablas_nuevas', (select jsonb_object_agg(relname, relrowsecurity) from pg_class where relnamespace = 'public'::regnamespace and relname in ('mis_cierres', 'mis_estrellas_max')),
    'niveles_guardados', (select count(*) from public.mis_estrellas_max),
    'disparador_estrellas', (select count(*) from pg_trigger where tgname = 'mis_estrellas_tras_opinion'),
    'migracion_d6', (select value from public.pos_kv where key = 'ventas_dia_turno'),
    'dia_turno', jsonb_build_object('mis_hoy', public.mis_hoy(), 'att_today', public.att_today(), 'pos', public.pos_dia_turno(now())),
    'conteo_obligatorio', (select prosrc like '%Para cerrar falta contar%' from pg_proc where oid = 'public.pos_cash_close(bigint, text, jsonb, text)'::regprocedure),
    'logros_catalogo', (select jsonb_build_object('activos', count(*) filter (where not pausa), 'pausa', count(*) filter (where pausa),
                          'pts', sum(puntos) filter (where not pausa)) from public.log_catalogo),
    'logros_desde', (select value ->> 'desde' from public.pos_kv where key = 'logros'),
    'logros_rpc', jsonb_build_object('lista_auth', has_function_privilege('authenticated', 'public.log_lista(bigint, text)', 'execute'),
                                     'lista_anon', has_function_privilege('anon', 'public.log_lista(bigint, text)', 'execute'),
                                     'medir_auth', has_function_privilege('authenticated', 'public.log_medir(bigint)', 'execute'),
                                     'ranking_logros_auth', has_function_privilege('authenticated', 'public.mis_ranking_logros(bigint)', 'execute')),
    'logros_tablas_rls', (select jsonb_object_agg(relname, relrowsecurity) from pg_class where relnamespace = 'public'::regnamespace and relname like 'log\_%' and relkind = 'r'),
    'logros_estado', (select prosrc like '%log_tablet%' from pg_proc where oid = 'public.mis_estado(bigint, text)'::regprocedure));
  raise exception 'ENSAYO_OK %', r;
end $v$;
