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
revoke execute on function public.gestion_inicio() from anon, public;
grant execute on function public.gestion_inicio() to authenticated;

-- ============================================================================
-- Indicadores (KPI) de un período de días completos: Gestión › Inicio (últimos 7 o 30 días) y el resumen del lunes.
--  · Ventas: como en la pestaña Ventas (cobrado con IVA, sin el servicio, con el delivery), pedidos, ticket promedio
--    y cuánto fue mesa, para llevar y delivery.
--  · Costos y margen: % de insumos según las recetas (sobre lo vendido que tiene receta), % de nómina (la de cada día: los
--    sueldos que valían ese día, de quien trabajaba ese día), gastos (los fijos de cada mes repartidos por día + variables
--    del período), salidas de caja y lo que queda: la cuenta de «Utilidad neta» de Ganancia, con los insumos estimados para
--    todo lo vendido. El servicio del local es lo que no es del personal según la liquidación de cada mes (o el % de Ajustes
--    si el mes no tiene). Auditoría del 30/11: G9, G11 y G12.
--  · Servicio: minutos de cocina (de enviado a listo), minutos por mesa (de abrir a cobrar) y calificación de clientes.
--  · Control: descuentos, platos anulados después de ir a cocina y diferencias de los cierres de caja.
--  · Los días son los del turno (auditoría del 3/12, D6): lo de antes de las 6 a. m. cuenta para el día anterior.
-- ============================================================================

-- Costo de insumos de 1 unidad vendida de un plato (y tamaño), como en Gestión: si ese tamaño no tiene receta se usa
-- la del plato sin tamaño o la del primer tamaño que la tenga. Null si no hay receta o una línea no tiene unidad compatible.
create or replace function public.kpi_costo_unidad(p_dish bigint, p_variant text) returns numeric
language sql stable security definer set search_path = public as $$
  with v as (
    select coalesce(
      (select coalesce(p_variant, '') where exists (select 1 from public.recipe_items where dish_id = p_dish and variant = coalesce(p_variant, ''))),
      (select '' where exists (select 1 from public.recipe_items where dish_id = p_dish and variant = '')),
      (select e.x ->> 'label' from public.dishes d
         cross join lateral jsonb_array_elements(case when jsonb_typeof(d.variants) = 'array' then d.variants else '[]'::jsonb end) with ordinality e(x, n)
        where d.id = p_dish and exists (select 1 from public.recipe_items r where r.dish_id = p_dish and r.variant = e.x ->> 'label')
        order by e.n limit 1)) as var
  ), l as (
    select r.qty * public.unit_factor(r.unit)
             * case when i.buy_qty * public.unit_factor(i.buy_unit) > 0
                    then i.buy_price / (i.buy_qty * public.unit_factor(i.buy_unit)) / (1 - least(i.waste_pct, 89.99) / 100) else 0 end as c,
           public.unit_family(r.unit) = public.unit_family(i.buy_unit) as ok
    from v join public.recipe_items r on r.dish_id = p_dish and r.variant = v.var
    join public.ingredients i on i.id = r.ingredient_id
  )
  select case when count(*) = 0 or bool_or(not ok) then null else sum(c) end from l
$$;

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
         -- (12/12: el punto jurídico y el natural pagan la comisión del punto de débito)
         coalesce(sum(coalesce((by_method ->> 'debito')::numeric, 0) + coalesce((by_method ->> 'juridico')::numeric, 0)
                      + coalesce((by_method ->> 'natural')::numeric, 0)), 0) debito,
         coalesce(sum((by_method ->> 'credito')::numeric), 0) credito,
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

-- Resumen del lunes: la semana (lunes a domingo) contra la anterior
create or replace function public.kpi_semana(p_lunes date) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('dias', 7, 'actual', public.kpi_calc(p_lunes, p_lunes + 6), 'anterior', public.kpi_calc(p_lunes - 7, p_lunes - 1))
$$;

revoke execute on function public.kpi_costo_unidad(bigint, text), public.kpi_calc(date, date), public.kpi_diferencia_caja(bigint),
  public.kpi_semana(date) from anon, public, authenticated;
revoke execute on function public.gestion_kpis(int) from anon, public;
grant execute on function public.gestion_kpis(int) to authenticated;

-- ---------------------------------------------------------------- Inicio › Panel: metas del semáforo y datos de los gráficos
-- Metas (se cambian en Gestión › Ajustes): insumos y nómina como % de lo vendido sin IVA, comisiones del banco como % de las
-- ventas, tiempo de cocina en minutos y la calificación promedio de las opiniones. Los cierres: la meta es que todos cuadren.
alter table public.gestion_settings add column if not exists meta_insumos_pct numeric(5,1) not null default 35;
alter table public.gestion_settings add column if not exists meta_nomina_pct numeric(5,1) not null default 25;
alter table public.gestion_settings add column if not exists meta_comisiones_pct numeric(5,1) not null default 2;
alter table public.gestion_settings add column if not exists meta_cocina_min numeric(5,1) not null default 15;
alter table public.gestion_settings add column if not exists meta_calificacion numeric(3,1) not null default 4.5;
alter table public.gestion_settings drop constraint if exists gestion_settings_metas_panel_check;
alter table public.gestion_settings add constraint gestion_settings_metas_panel_check check (
  meta_insumos_pct between 1 and 100 and meta_nomina_pct between 1 and 100 and meta_comisiones_pct between 0 and 20
  and meta_cocina_min between 1 and 120 and meta_calificacion between 1 and 5);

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
revoke execute on function public.gestion_panel(int) from anon, public;
grant execute on function public.gestion_panel(int) to authenticated;
