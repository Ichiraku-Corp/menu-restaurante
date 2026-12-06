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
--  · Las compras cargadas con la foto de la factura (Gestión › Inventario, inventario.sql) van entre los gastos como «Compra con
--    factura», en Ref y con IVA. Solo aquí: Ganancia ya resta el costo por receta (Edgar, 2/12). Su IGTF va como gasto normal.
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
        from public.pos_payments p where p.cash_out_reason <> '' and p.anulada is null and p.tab_employee_id is null and p.created_at >= t0 and p.created_at < t1
        union all
        select jsonb_build_object('fecha', c.fecha, 'concepto', 'Compra a ' || coalesce(s.name, c.proveedor) || case when c.numero <> '' then ' · factura ' || c.numero else '' end,
               'tipo', 'Compra con factura', 'clase', 'compra', 'monto', c.total_ref, 'factura', c.foto is not null)
        from public.inv_compras c left join public.suppliers s on s.id = c.supplier_id
        where c.estado = 'confirmada' and c.fecha between m0 and m1) x), '[]'::jsonb),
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
revoke execute on function public.gestion_contador(date) from anon, public;
grant execute on function public.gestion_contador(date) to authenticated;
