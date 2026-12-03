-- =====================================================================================
-- Servicio y bonos del personal (liquidación mensual, se hace el día 5)
-- Ejecutar después de pos.sql. Idempotente.
--
-- Lo que se cobra de servicio (10 %) en el mes se reparte en porcentajes:
--   · gastos (alcaldía/impuestos, transporte, bolsas de comida, almuerzo, alquiler…)
--   · personas (bono según rendimiento: puntualidad, ventas, velocidad de cocina)
-- Las propinas registradas al cobrar se reparten en partes iguales entre las personas con % > 0.
-- Las deudas del personal (su cuenta: consumos, adelantos, daños) se descuentan del bono hasta Ref 40 (max_from_bonus);
-- lo que pase va «A la quincena» (la primera sin pagar en la que trabaja; si ya no tiene, queda en su cuenta).
-- Con deduct_debts = false el mes se paga completo y las deudas quedan pendientes en las cuentas para el siguiente pago.
-- Un mes se liquida cuando ya terminó, y no se reabre si lo que pasó a la quincena ya se descontó en una pagada.
-- La cuenta del empleado es el único lugar para daños y adelantos (auditoría del 30/11, G14); un movimiento mal anotado
-- se anula con su motivo y queda en la auditoría (G6).
-- =====================================================================================

create table if not exists public.svc_months (
  month          date primary key check (extract(day from month) = 1),
  service_manual numeric(12,2),            -- si el mes no está en el sistema de ventas (o para corregirlo)
  tips_manual    numeric(12,2),
  rate           numeric(14,4),            -- tasa BCV para pagar en Bs
  max_from_bonus numeric(10,2) not null default 50,
  status         text not null default 'borrador' check (status in ('borrador', 'liquidado')),
  notes          text not null default '',
  closed_at      timestamptz,
  closed_by      text not null default ''
);
create table if not exists public.svc_lines (
  id           bigint generated always as identity primary key,
  month        date not null references public.svc_months(month) on delete cascade,
  kind         text not null check (kind in ('gasto', 'persona')),
  employee_id  bigint references public.employees(id) on delete set null,
  label        text not null default '',
  pct          numeric(6,3) not null default 0 check (pct >= 0 and pct <= 100),
  damages      numeric(10,2) not null default 0,
  note         text not null default '',
  position     int not null default 0,
  -- se llenan al liquidar
  bonus_ref    numeric(12,2),
  tip_ref      numeric(12,2),
  debt_ref     numeric(12,2),
  from_bonus   numeric(12,2),
  to_payroll   numeric(12,2),
  pay_ref      numeric(12,2)
);
create index if not exists svc_lines_month on public.svc_lines (month);
-- Cuenta del empleado (auditoría del 30/11): adelantos y daños se anotan aquí (G14); «A la quincena» dice en qué quincena se
-- descuenta (period); lo que no alcanzó en una quincena vuelve como «no_alcanzo»; un movimiento mal anotado se anula con su
-- motivo y otro movimiento que lo compensa («anulacion», voids_id) (G6).
alter table public.pos_tab_moves add column if not exists period date;
alter table public.pos_tab_moves add column if not exists voided_at timestamptz;
alter table public.pos_tab_moves add column if not exists voided_by text;
alter table public.pos_tab_moves add column if not exists void_reason text;
alter table public.pos_tab_moves add column if not exists voids_id bigint;
alter table public.pos_tab_moves drop constraint if exists pos_tab_moves_kind_check;
alter table public.pos_tab_moves add constraint pos_tab_moves_kind_check check (kind in ('saldo_inicial', 'consumo', 'abono', 'descuento_bono', 'descuento_nomina',
  'ajuste', 'adelanto', 'dano', 'no_alcanzo', 'anulacion'));
do $$
begin
  if to_regprocedure('public.audit_row()') is not null then
    drop trigger if exists audit_pos_tab_moves on public.pos_tab_moves;
    create trigger audit_pos_tab_moves after insert or update or delete on public.pos_tab_moves for each row execute function public.audit_row();
  end if;
end $$;
-- «A la quincena» siempre cae en una quincena sin pagar en la que la persona trabaja (G3): sin quincena elegida, la primera
-- desde hoy; a quien ya no tiene quincena no se le pasa (la deuda queda en su cuenta).
create or replace function public.pos_tab_move_quincena() returns trigger
language plpgsql security definer set search_path = public as $$
declare e public.employees;
begin
  if new.kind <> 'descuento_nomina' then return new; end if;
  select * into e from public.employees where id = new.employee_id;
  if new.period is null then
    new.period := public.nom_quincena_libre(new.employee_id, (coalesce(new.created_at, now()) at time zone 'America/Caracas')::date);
    if new.period is null then
      raise exception '% no tiene quincena por cobrar (ya no trabaja aquí o ya cobró la última): la deuda queda en su cuenta', coalesce(e.name, 'Esa persona');
    end if;
  else
    new.period := public.nom_q0(new.period);
    if exists (select 1 from public.payroll_payments where employee_id = new.employee_id and period = new.period) then
      raise exception 'La quincena del % de % ya está pagada: elige otra', to_char(new.period, 'DD/MM'), e.name;
    end if;
    if not public.nom_trabaja(e.start_date, e.end_date, e.active, new.period, public.nom_q1(new.period)) then
      raise exception '% no tiene quincena del % por cobrar: la deuda queda en su cuenta', e.name, to_char(new.period, 'DD/MM');
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.pos_tab_move_quincena() from anon, public, authenticated;
drop trigger if exists pos_tab_move_quincena on public.pos_tab_moves;
create trigger pos_tab_move_quincena before insert on public.pos_tab_moves for each row execute function public.pos_tab_move_quincena();
alter table public.svc_months add column if not exists deduct_debts boolean not null default true;
alter table public.svc_months alter column max_from_bonus set default 40;
-- false = lo que el bono no cubre queda pendiente en la cuenta (se descuenta en el siguiente pago) en vez de pasar a quincena
alter table public.svc_months add column if not exists rest_to_payroll boolean not null default true;
alter table public.svc_months enable row level security;
alter table public.svc_lines enable row level security;
do $$
declare t text;
begin
  foreach t in array array['svc_months', 'svc_lines', 'pos_tab_moves'] loop
    execute format('drop policy if exists manage_all on public.%I', t);
    execute format('create policy manage_all on public.%I for all to authenticated using (public.can_manage()) with check (public.can_manage())', t);
  end loop;
end $$;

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
                'days', (select count(distinct (a.event_time at time zone 'America/Caracas')::date) from public.attendance_events a
                         where a.employee_id = e.id and (a.event_time at time zone 'America/Caracas')::date between m and m_end)
              ) order by l.kind, l.position, coalesce(e.name, l.label)), '[]'::jsonb)
              from public.svc_lines l left join public.employees e on e.id = l.employee_id where l.month = m),
    -- todo el personal (para «+ Persona»), primero los activos
    'employees', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'active', active, 'salio', end_date) order by not active, name), '[]'::jsonb)
                  from public.employees));
end $$;

-- Guardar el borrador: datos del mes + líneas (reemplaza las líneas)
create or replace function public.svc_month_save(p_month date, p_data jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare m date := date_trunc('month', p_month)::date;
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  if (select status from public.svc_months where month = m) = 'liquidado' then raise exception 'Ese mes ya está liquidado'; end if;
  update public.svc_months set service_manual = nullif(p_data ->> 'service_manual', '')::numeric, tips_manual = nullif(p_data ->> 'tips_manual', '')::numeric,
    rate = coalesce(nullif(p_data ->> 'rate', '')::numeric, rate), notes = coalesce(p_data ->> 'notes', notes),
    deduct_debts = coalesce((p_data ->> 'deduct_debts')::boolean, deduct_debts),
    rest_to_payroll = coalesce((p_data ->> 'rest_to_payroll')::boolean, rest_to_payroll),
    max_from_bonus = coalesce(abs(nullif(p_data ->> 'max_from_bonus', '')::numeric), max_from_bonus) where month = m;
  delete from public.svc_lines where month = m;
  insert into public.svc_lines (month, kind, employee_id, label, pct, damages, note, position)
  select m, x.kind, x.employee_id, coalesce(x.label, ''), coalesce(x.pct, 0), coalesce(x.damages, 0), coalesce(x.note, ''), coalesce(x.position, 0)
  from jsonb_to_recordset(coalesce(p_data -> 'lines', '[]'::jsonb)) as x(kind text, employee_id bigint, label text, pct numeric, damages numeric, note text, position int)
  where x.kind in ('gasto', 'persona');
end $$;

-- Liquidar: calcula bonos, propinas y descuentos; registra los descuentos en las cuentas del personal. Solo un mes que ya
-- terminó (G5): el servicio de lo que queda del mes quedaría fuera para siempre.
create or replace function public.svc_month_close(p_month date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m date := date_trunc('month', p_month)::date; mi record; svc numeric; tips numeric; n int; l record; tot jsonb; q date;
  bonus numeric; tip numeric; debt numeric; fb numeric; tp numeric; who text := coalesce(auth.jwt() ->> 'email', 'administración');
  hoy date := (now() at time zone 'America/Caracas')::date;
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  select * into mi from public.svc_months where month = m for update;
  if mi.month is null then raise exception 'Primero abre el mes'; end if;
  if mi.status = 'liquidado' then raise exception 'Ese mes ya está liquidado'; end if;
  if (m + interval '1 month')::date > hoy then
    raise exception 'Ese mes todavía no termina: se liquida desde el %', to_char((m + interval '1 month')::date, 'DD/MM');
  end if;
  if (select sum(pct) from public.svc_lines where month = m) > 100.0001 then raise exception 'Los porcentajes suman más de 100 %%'; end if;
  tot := public.svc_totales(m);
  svc := coalesce(mi.service_manual, (tot ->> 'service_pos')::numeric + (tot ->> 'service_hist')::numeric, 0);
  tips := coalesce(mi.tips_manual, (tot ->> 'tips_pos')::numeric, 0);
  select count(*) into n from public.svc_lines where month = m and kind = 'persona' and pct > 0;
  for l in select * from public.svc_lines where month = m loop
    bonus := round(svc * l.pct / 100, 2);
    tip := case when l.kind = 'persona' and l.pct > 0 and n > 0 then round(tips / n, 2) else 0 end;
    debt := 0; fb := 0; tp := 0;
    if l.kind = 'persona' and l.employee_id is not null then
      debt := greatest(public.pos_tab_balance(l.employee_id), 0) + l.damages;
      if mi.deduct_debts then
        fb := least(debt, mi.max_from_bonus, bonus + tip);
        tp := case when mi.rest_to_payroll then debt - fb else 0 end;
        -- a la primera quincena sin pagar en la que trabaja; quien ya no tiene quincena lo deja en su cuenta (G3)
        q := case when tp > 0 then public.nom_quincena_libre(l.employee_id, hoy) end;
        if q is null then tp := 0; end if;
      end if;  -- si no se descuenta, la deuda queda pendiente en la cuenta
      if fb > 0 then insert into public.pos_tab_moves (employee_id, kind, amount_ref, month, note, created_by)
        values (l.employee_id, 'descuento_bono', -fb, m, 'Descontado del bono de servicio ' || to_char(m, 'MM/YYYY'), who); end if;
      if tp > 0 then insert into public.pos_tab_moves (employee_id, kind, amount_ref, month, period, note, created_by)
        values (l.employee_id, 'descuento_nomina', -tp, m, q, 'A la quincena (pasa del tope de Ref ' || trim_scale(mi.max_from_bonus) || ' del bono)', who); end if;
      if l.damages > 0 then  -- los daños de antes (escritos en la liquidación) se suman a la cuenta para que el descuento cuadre
        insert into public.pos_tab_moves (employee_id, kind, amount_ref, month, note, created_by) values (l.employee_id, 'ajuste', l.damages, m, 'Daños ' || to_char(m, 'MM/YYYY'), who);
      end if;
    end if;
    update public.svc_lines set bonus_ref = bonus, tip_ref = tip, debt_ref = debt, from_bonus = fb, to_payroll = tp, pay_ref = bonus + tip - fb where id = l.id;
  end loop;
  update public.svc_months set status = 'liquidado', closed_at = now(), closed_by = who,
    service_manual = coalesce(service_manual, svc), tips_manual = coalesce(tips_manual, tips) where month = m;
  return public.svc_month(m);
end $$;

-- Reabrir una liquidación (deshace los descuentos registrados en las cuentas). No si lo que pasó a la quincena ya se
-- descontó en una quincena pagada (G7): al liquidar otra vez se cobraría dos veces.
create or replace function public.svc_month_reopen(p_month date) returns void
language plpgsql security definer set search_path = public as $$
declare m date := date_trunc('month', p_month)::date; bloq text;
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  select string_agg(distinct coalesce(public.pos_emp_name(t.employee_id), e.name) || ' (' || to_char(t.q, 'DD/MM') || ')', ', ') into bloq
  from (select mv.employee_id, coalesce(mv.period, date_trunc('month', mv.created_at at time zone 'America/Caracas')::date
               + case when extract(day from mv.created_at at time zone 'America/Caracas') >= 16 then 15 else 0 end) q
        from public.pos_tab_moves mv where mv.month = m and mv.kind = 'descuento_nomina' and mv.voided_at is null) t
  join public.employees e on e.id = t.employee_id
  where exists (select 1 from public.payroll_payments p where p.employee_id = t.employee_id and p.period = t.q);
  if bloq is not null then
    raise exception 'No se puede reabrir: lo que pasó a la quincena ya se descontó en la quincena pagada de %. Si hay que corregir, hazlo con un ajuste en su cuenta.', bloq;
  end if;
  delete from public.pos_tab_moves where kind = 'anulacion' and voids_id in
    (select id from public.pos_tab_moves where month = m and kind in ('descuento_bono', 'descuento_nomina', 'ajuste'));
  delete from public.pos_tab_moves where month = m and kind in ('descuento_bono', 'descuento_nomina', 'ajuste');
  update public.svc_lines set bonus_ref = null, tip_ref = null, debt_ref = null, from_bonus = null, to_payroll = null, pay_ref = null where month = m;
  update public.svc_months set status = 'borrador', closed_at = null, closed_by = '' where month = m;
end $$;

-- Parte del servicio de un mes que es del personal (G12): la de su liquidación (ya liquidada: lo que se les dio) o su
-- borrador; si el mes no tiene, el % de Ajustes como estimado. Ganancia, Inicio y el Excel usan esta misma regla.
create or replace function public.svc_parte_personal(p_mes date, out pct numeric, out fuente text, out ref numeric)
language plpgsql stable security definer set search_path = public as $$
declare m date := date_trunc('month', p_mes)::date; st text;
begin
  select status into st from public.svc_months where month = m;
  if st is null then
    select service_staff_pct into pct from public.gestion_settings where id = 1;
    pct := coalesce(pct, 15); fuente := 'ajustes'; ref := null;
  else
    select coalesce(sum(l.pct), 0), case when st = 'liquidado' then coalesce(sum(l.bonus_ref), 0) end into pct, ref
      from public.svc_lines l where l.month = m and l.kind = 'persona';
    fuente := case when st = 'liquidado' then 'liquidado' else 'borrador' end;
  end if;
end $$;

-- Cuentas del personal en Gestión (cada movimiento con su número, su quincena y si se puede anular)
create or replace function public.svc_tabs() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_manage_or_service() then raise exception 'Sin permiso'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name, 'alias', public.pos_emp_name(e.id), 'active', e.active, 'salio', e.end_date,
            'limit', e.tab_limit, 'balance', public.pos_tab_balance(e.id),
            'moves', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'at', m.created_at, 'kind', m.kind, 'amount', m.amount_ref, 'note', m.note, 'by', m.created_by,
                         'period', m.period, 'month', m.month, 'voided_at', m.voided_at, 'void_reason', m.void_reason, 'voided_by', m.voided_by, 'voids_id', m.voids_id,
                         'puede_anular', public.svc_tab_anulable(m.id) is null)
                       order by m.created_at desc, m.id desc), '[]'::jsonb) from (select * from public.pos_tab_moves where employee_id = e.id order by created_at desc, id desc limit 40) m))
          order by public.pos_tab_balance(e.id) desc, e.name), '[]'::jsonb)
          from public.employees e where e.active or public.pos_tab_balance(e.id) <> 0);  -- quien ya no trabaja aquí solo aparece mientras deba algo
end $$;

-- Anotar en la cuenta: abono (pagó), adelanto, daño, consumo, saldo inicial, ajuste (+ o −) o «A la quincena» (se le descuenta
-- al pagarle, en la quincena elegida o en la primera sin pagar; nunca más de lo que debe).
drop function if exists public.svc_tab_move(bigint, text, numeric, text);
create or replace function public.svc_tab_move(p_emp bigint, p_kind text, p_amount numeric, p_note text default '', p_period date default null) returns numeric
language plpgsql security definer set search_path = public as $$
declare amt numeric;
begin
  if not public.can_manage_or_service() then raise exception 'Sin permiso'; end if;
  if p_kind not in ('saldo_inicial', 'abono', 'descuento_nomina', 'ajuste', 'consumo', 'adelanto', 'dano') then raise exception 'Tipo no válido'; end if;
  if p_amount is null or p_amount = 0 or not abs(p_amount) < 100000 then raise exception 'Escribe el monto'; end if;
  amt := case when p_kind in ('abono', 'descuento_nomina') then -abs(p_amount) when p_kind = 'ajuste' then p_amount else abs(p_amount) end;
  if p_kind = 'descuento_nomina' and abs(p_amount) > public.pos_tab_balance(p_emp) + 0.009 then
    raise exception '% debe Ref %: a la quincena se pasa como máximo eso. ¿Un adelanto o un daño? Anótalo primero en su cuenta.',
      coalesce(public.pos_emp_name(p_emp), 'Esa persona'), public.pos_money(greatest(public.pos_tab_balance(p_emp), 0));
  end if;
  insert into public.pos_tab_moves (employee_id, kind, amount_ref, period, note, created_by)
  values (p_emp, p_kind, amt, case when p_kind = 'descuento_nomina' then p_period end,
          left(coalesce(p_note, ''), 200), coalesce(auth.jwt() ->> 'email', 'administración'));
  return public.pos_tab_balance(p_emp);
end $$;

-- ¿Por qué no se puede anular este movimiento? (null: sí se puede)
create or replace function public.svc_tab_anulable(p_move bigint) returns text
language plpgsql stable security definer set search_path = public as $$
declare m public.pos_tab_moves;
begin
  select * into m from public.pos_tab_moves where id = p_move;
  if m.id is null then return 'Ese movimiento ya no está'; end if;
  if m.voided_at is not null then return 'Ese movimiento ya está anulado'; end if;
  if m.kind = 'anulacion' then return 'Una anulación no se anula: anota el movimiento otra vez'; end if;
  if m.kind = 'no_alcanzo' then return 'Esto lo anotó la nómina al pagar: se deshace quitando «Pagado» de esa quincena'; end if;
  if m.month is not null then return 'Es de la liquidación del servicio de ' || to_char(m.month, 'MM/YYYY') || ': se deshace reabriéndola'; end if;
  if m.kind = 'descuento_nomina' and exists (select 1 from public.payroll_payments p where p.employee_id = m.employee_id
       and p.period = coalesce(m.period, public.nom_q0((m.created_at at time zone 'America/Caracas')::date))) then
    return 'Ya se pagó la quincena en que se descontó: corrige con un ajuste en su cuenta';
  end if;
  return null;
end $$;

-- Anular un movimiento mal anotado (G6): queda marcado con su motivo y otro movimiento lo compensa; si era «A la quincena»,
-- Nómina deja de restarlo. Todo queda en la auditoría.
create or replace function public.svc_tab_anular(p_move bigint, p_reason text) returns numeric
language plpgsql security definer set search_path = public as $$
declare m public.pos_tab_moves; why text := left(trim(coalesce(p_reason, '')), 160); no text; who text := coalesce(auth.jwt() ->> 'email', 'administración');
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  if length(why) < 3 then raise exception 'Escribe el motivo de la anulación'; end if;
  select * into m from public.pos_tab_moves where id = p_move for update;
  no := public.svc_tab_anulable(p_move);
  if no is not null then raise exception '%', no; end if;
  update public.pos_tab_moves set voided_at = now(), voided_by = who, void_reason = why where id = p_move;
  insert into public.pos_tab_moves (employee_id, kind, amount_ref, voids_id, note, created_by)
  values (m.employee_id, 'anulacion', -m.amount_ref, m.id, 'Anula: ' || why, who);
  return public.pos_tab_balance(m.employee_id);
end $$;

do $$
declare f text;
begin
  foreach f in array array['svc_monthly()', 'svc_month(date)', 'svc_month_save(date, jsonb)', 'svc_month_close(date)', 'svc_month_reopen(date)',
                           'svc_tabs()', 'svc_tab_move(bigint, text, numeric, text, date)', 'svc_tab_anular(bigint, text)'] loop
    execute format('revoke execute on function public.%s from anon, public', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
  -- Ayudantes internos
  foreach f in array array['svc_totales(date)', 'svc_parte_personal(date)', 'svc_tab_anulable(bigint)'] loop
    execute format('revoke execute on function public.%s from anon, public, authenticated', f);
  end loop;
end $$;
