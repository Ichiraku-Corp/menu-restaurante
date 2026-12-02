-- ============================================================================
-- Nómina: lo de cada quincena (Ichiraku)
--  · La quincena se paga por los días que trabajó: desde su fecha de ingreso y hasta su fecha de salida (quincena ÷ los
--    días de la quincena por día; 15 en noviembre). Quien se va sigue en la quincena en que se fue, con su «Pagar».
--  · El sueldo de cada quincena es el que valía ese día: un sueldo nuevo vale desde la quincena que se elige
--    (employee_pay) y nunca cambia una quincena ya pagada.
--  · Faltas, llegadas tarde, horas extra y bonos de cada quincena (payroll_adjustments): el dueño los anota en Gestión ›
--    Equipo › Nómina o acepta los que propone Asistencia. Adelantos y daños van a la cuenta del empleado (Equipo ›
--    Cuentas) y desde ahí pasan «A la quincena» (pos_tab_moves de tipo descuento_nomina, con su quincena).
--  · Lo que la cuenta pasa a la quincena y no alcanza a descontarse vuelve a su cuenta como deuda al marcar «Pagado».
--  · gestion_nomina(desde) trae la tasa euro BCV de hoy (y la próxima, si el BCV ya la publicó) para
--    pasar a bolívares lo que hay que pagar, y cada fila ya calculada.
--  · Al marcar «pagado» (gestion_nomina_pagar) queda cuánto se pagó, a qué tasa, en Bs, el sueldo y los días usados,
--    el detalle, quién y cuándo (payroll_payments). Una quincena pagada ya no cambia.
-- Se ejecuta después de gestion.sql, pos.sql, servicio.sql y auditoria.sql. Se puede volver a ejecutar.
-- ============================================================================

create table if not exists public.payroll_adjustments (
  id          bigint generated always as identity primary key,
  employee_id bigint not null references public.employees(id) on delete cascade,
  period      date not null check (extract(day from period) in (1, 16)),   -- inicio de la quincena
  kind        text not null check (kind in ('falta', 'descuento')),
  days        numeric(4,1) not null default 0 check (days >= 0 and days <= 16),
  amount_ref  numeric(12,2) not null check (amount_ref > 0 and amount_ref < 100000),
  reason      text not null default '' check (length(reason) <= 120),
  source      text not null default 'manual' check (source in ('manual', 'nex')),
  created_by  text not null default '',
  created_at  timestamptz not null default now()
);
create index if not exists payroll_adjustments_period on public.payroll_adjustments (period, employee_id);
-- Además de faltas (y los descuentos que se anotaban aquí antes): llegadas tarde, horas extra y bonos (auditoría del 30/11, G4).
-- Los que propone Asistencia quedan con source = 'asistencia'; el bono de la ficha, con 'ficha'.
alter table public.payroll_adjustments drop constraint if exists payroll_adjustments_kind_check;
alter table public.payroll_adjustments add constraint payroll_adjustments_kind_check check (kind in ('falta', 'descuento', 'tarde', 'extra', 'bono'));
alter table public.payroll_adjustments drop constraint if exists payroll_adjustments_source_check;
alter table public.payroll_adjustments add constraint payroll_adjustments_source_check check (source in ('manual', 'nex', 'asistencia', 'ficha'));

-- Quién lo anotó y cuándo: lo pone la base (no se puede escribir a mano ni cambiar después)
create or replace function public.payroll_adj_who() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.created_by := old.created_by; new.created_at := old.created_at;
  else
    new.created_by := coalesce(nullif(auth.jwt() ->> 'email', ''), current_user); new.created_at := now();
  end if;
  return new;
end $$;
revoke execute on function public.payroll_adj_who() from anon, public, authenticated;
drop trigger if exists payroll_adj_who on public.payroll_adjustments;
create trigger payroll_adj_who before insert or update on public.payroll_adjustments for each row execute function public.payroll_adj_who();

alter table public.payroll_adjustments enable row level security;
drop policy if exists manage_all on public.payroll_adjustments;
create policy manage_all on public.payroll_adjustments for all to authenticated using (public.can_manage()) with check (public.can_manage());
revoke all on public.payroll_adjustments from anon;

-- Queda en la auditoría quién anotó o borró cada falta o descuento
do $$
begin
  if to_regprocedure('public.audit_row()') is not null then
    drop trigger if exists audit_payroll_adjustments on public.payroll_adjustments;
    create trigger audit_payroll_adjustments after insert or update or delete on public.payroll_adjustments for each row execute function public.audit_row();
  end if;
end $$;

-- Pagos de la quincena: uno por persona; desmarcar el pago lo borra
create table if not exists public.payroll_payments (
  employee_id bigint not null references public.employees(id) on delete restrict,   -- un pago hecho no se borra con la ficha
  period      date not null check (extract(day from period) in (1, 16)),
  amount_ref  numeric(12,2) not null check (amount_ref >= 0 and amount_ref < 100000),
  rate        numeric(14,4) check (rate > 0),
  amount_bs   numeric(16,2) check (amount_bs >= 0),
  paid_by     text not null default '',
  paid_at     timestamptz not null default now(),
  primary key (employee_id, period)
);
-- Lo que se usó para pagar (G9): el sueldo de esa quincena, lo que tocaba por los días trabajados, los días y el detalle
alter table public.payroll_payments add column if not exists salary_ref numeric(12,2);
alter table public.payroll_payments add column if not exists base_ref numeric(12,2);
alter table public.payroll_payments add column if not exists days int;
alter table public.payroll_payments add column if not exists detail jsonb;
create or replace function public.payroll_pay_who() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then new.paid_by := old.paid_by; new.paid_at := old.paid_at;
  else new.paid_by := coalesce(nullif(auth.jwt() ->> 'email', ''), current_user); new.paid_at := now(); end if;
  return new;
end $$;
revoke execute on function public.payroll_pay_who() from anon, public, authenticated;
drop trigger if exists payroll_pay_who on public.payroll_payments;
create trigger payroll_pay_who before insert or update on public.payroll_payments for each row execute function public.payroll_pay_who();
alter table public.payroll_payments enable row level security;
drop policy if exists manage_all on public.payroll_payments;
create policy manage_all on public.payroll_payments for all to authenticated using (public.can_manage()) with check (public.can_manage());
revoke all on public.payroll_payments from anon;
do $$
begin
  if to_regprocedure('public.audit_row()') is not null then
    drop trigger if exists audit_payroll_payments on public.payroll_payments;
    create trigger audit_payroll_payments after insert or update or delete on public.payroll_payments for each row execute function public.audit_row();
  end if;
end $$;

-- ---------------------------------------------------------------- Quincenas (auditoría del 30/11: G1, G2, G3, G9)
-- Inicio y fin de la quincena de una fecha
create or replace function public.nom_q0(p date) returns date language sql immutable set search_path = public as $$
  select date_trunc('month', p)::date + case when extract(day from p) >= 16 then 15 else 0 end $$;
create or replace function public.nom_q1(p date) returns date language sql immutable set search_path = public as $$
  select case when extract(day from p) < 16 then date_trunc('month', p)::date + 14 else (date_trunc('month', p) + interval '1 month - 1 day')::date end $$;
-- Día comercial (mes de 30 días, como se paga la nómina en Venezuela; Edgar lo eligió el 2/12): cada quincena son 15 días,
-- el 31 cuenta como el 30 y el último día de febrero también
create or replace function public.nom_dia_com(p date) returns int language sql immutable set search_path = public as $$
  select case when extract(month from p) = 2 and p = (date_trunc('month', p) + interval '1 month - 1 day')::date then 30
              else least(extract(day from p)::int, 30) end $$;
-- ¿Trabaja en la quincena d0–d1? Desde su ingreso y hasta su salida; quien está inactivo sin fecha de salida, no
create or replace function public.nom_trabaja(p_start date, p_end date, p_active boolean, p_d0 date, p_d1 date) returns boolean
language sql immutable set search_path = public as $$
  select (p_start is null or p_start <= p_d1) and (p_end is null or p_end >= p_d0) and (p_active or p_end is not null) $$;

-- Historial de sueldos: cada fila vale desde el inicio de una quincena (la primera, «desde siempre», es el 1/1/2000)
create table if not exists public.employee_pay (
  id            bigint generated always as identity primary key,
  employee_id   bigint not null references public.employees(id) on delete cascade,
  since         date not null check (extract(day from since) in (1, 16)),
  pay_quincena  numeric(12,2) not null check (pay_quincena >= 0),
  monthly_extra numeric(12,2) not null default 0 check (monthly_extra >= 0),
  created_by    text not null default '',
  created_at    timestamptz not null default now(),
  unique (employee_id, since)
);
alter table public.employee_pay enable row level security;
drop policy if exists manage_all on public.employee_pay;
create policy manage_all on public.employee_pay for select to authenticated using (public.can_manage());
revoke all on public.employee_pay from anon;
revoke insert, update, delete on public.employee_pay from authenticated;   -- se escribe solo al guardar la ficha
do $$
begin
  if to_regprocedure('public.audit_row()') is not null then
    drop trigger if exists audit_employee_pay on public.employee_pay;
    create trigger audit_employee_pay after insert or update or delete on public.employee_pay for each row execute function public.audit_row();
  end if;
end $$;
-- Las fichas de antes: su sueldo de hoy vale desde siempre (nada cambia)
insert into public.employee_pay (employee_id, since, pay_quincena, monthly_extra, created_by)
select e.id, date '2000-01-01', e.pay_quincena, e.monthly_extra, 'ficha' from public.employees e
where not exists (select 1 from public.employee_pay p where p.employee_id = e.id);

-- Sueldo y bonos al mes que valían en una fecha
create or replace function public.emp_sueldo(p_emp bigint, p_fecha date, out pay numeric, out extra numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  select h.pay_quincena, h.monthly_extra into pay, extra from public.employee_pay h where h.employee_id = p_emp
   order by h.since <= p_fecha desc, case when h.since <= p_fecha then h.since end desc, h.since limit 1;
  if not found then select e.pay_quincena, e.monthly_extra into pay, extra from public.employees e where e.id = p_emp; end if;
  pay := coalesce(pay, 0); extra := coalesce(extra, 0);
end $$;

-- Al guardar la ficha: un sueldo (o bono al mes) distinto vale desde la quincena de pay_since. Sin fecha, desde la primera
-- quincena sin pagar. Nunca desde una quincena ya pagada: esa se pagó con el sueldo de antes.
create or replace function public.emp_pay_track() returns trigger
language plpgsql security definer set search_path = public as $$
declare x date; ult date; who text := coalesce(nullif(auth.jwt() ->> 'email', ''), current_user);
begin
  if tg_op = 'INSERT' then
    insert into public.employee_pay (employee_id, since, pay_quincena, monthly_extra, created_by)
    values (new.id, coalesce(new.pay_since, date '2000-01-01'), new.pay_quincena, new.monthly_extra, who)
    on conflict (employee_id, since) do nothing;
    return null;
  end if;
  if (new.pay_quincena, new.monthly_extra) is not distinct from (old.pay_quincena, old.monthly_extra) then
    new.pay_since := old.pay_since;   -- sin cambio de sueldo, su «desde» no se toca
    return new;
  end if;
  if to_regclass('public.payroll_payments') is not null then
    select max(period) into ult from public.payroll_payments where employee_id = new.id;
  end if;
  x := coalesce(new.pay_since, case when ult is null then date '2000-01-01' else public.nom_q0(public.nom_q1(ult) + 1) end);
  if extract(day from x) not in (1, 16) then raise exception 'El sueldo nuevo vale desde el inicio de una quincena (día 1 o 16)'; end if;
  if ult is not null and x <= ult then
    raise exception 'La quincena del % de % ya está pagada con el sueldo de antes: el nuevo puede valer desde la quincena del %',
      to_char(ult, 'DD/MM'), new.name, to_char(public.nom_q0(public.nom_q1(ult) + 1), 'DD/MM');
  end if;
  -- lo de antes de x queda (si la ficha no tenía historial, su sueldo de antes vale desde siempre)
  if x > date '2000-01-01' and not exists (select 1 from public.employee_pay where employee_id = new.id and since < x) then
    insert into public.employee_pay (employee_id, since, pay_quincena, monthly_extra, created_by)
    values (new.id, date '2000-01-01', old.pay_quincena, old.monthly_extra, who);
  end if;
  -- un sueldo nuevo reemplaza los que estaban programados para después
  delete from public.employee_pay where employee_id = new.id and since > x;
  insert into public.employee_pay (employee_id, since, pay_quincena, monthly_extra, created_by)
  values (new.id, x, new.pay_quincena, new.monthly_extra, who)
  on conflict (employee_id, since) do update set pay_quincena = excluded.pay_quincena, monthly_extra = excluded.monthly_extra,
    created_by = excluded.created_by, created_at = now();
  new.pay_since := case when x = date '2000-01-01' then null else x end;
  return new;
end $$;
revoke execute on function public.emp_pay_track() from anon, public, authenticated;
drop trigger if exists emp_pay_alta on public.employees;
create trigger emp_pay_alta after insert on public.employees for each row execute function public.emp_pay_track();
drop trigger if exists emp_pay_cambio on public.employees;
create trigger emp_pay_cambio before update of pay_quincena, monthly_extra, pay_since on public.employees for each row execute function public.emp_pay_track();

-- Una quincena ya pagada no cambia: no se le anotan ni se le borran faltas, extras ni bonos (primero se quita «Pagado»).
-- Corre con los permisos de quien anota: quien no puede ver la nómina recibe el «no» de siempre (seguridad por filas).
create or replace function public.payroll_adj_pagada() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if tg_op <> 'INSERT' and exists (select 1 from public.payroll_payments where employee_id = old.employee_id and period = old.period) then
    raise exception 'La quincena del % ya está pagada: para cambiarla, primero quita «Pagado»', to_char(old.period, 'DD/MM');
  end if;
  if tg_op <> 'DELETE' and exists (select 1 from public.payroll_payments where employee_id = new.employee_id and period = new.period) then
    raise exception 'La quincena del % ya está pagada: para cambiarla, primero quita «Pagado»', to_char(new.period, 'DD/MM');
  end if;
  return coalesce(new, old);
end $$;
revoke execute on function public.payroll_adj_pagada() from anon, public, authenticated;
drop trigger if exists payroll_adj_pagada on public.payroll_adjustments;
create trigger payroll_adj_pagada before insert or update or delete on public.payroll_adjustments for each row execute function public.payroll_adj_pagada();

-- Quitar «Pagado» deshace lo que había vuelto a su cuenta por no alcanzar (al pagar otra vez se anota de nuevo)
create or replace function public.payroll_pay_borrado() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.pos_tab_moves where employee_id = old.employee_id and kind = 'no_alcanzo' and period = old.period;
  return null;
end $$;
revoke execute on function public.payroll_pay_borrado() from anon, public, authenticated;
drop trigger if exists payroll_pay_borrado on public.payroll_payments;
create trigger payroll_pay_borrado after delete on public.payroll_payments for each row execute function public.payroll_pay_borrado();

-- Lo de una persona en una quincena, ya calculado (Nómina, el pago y las pruebas usan esto mismo):
--  base: el sueldo de esa quincena ÷ 15 por los días que trabajó (días comerciales: nom_dia_com) · mas: horas extra y bonos · menos: faltas y llegadas tarde (no
--  bajan de 0) · deudas: descuentos anotados antes aquí y lo que su cuenta pasa «A la quincena» · cobra: lo que queda ·
--  no_alcanza: deuda que no se pudo descontar (vuelve a su cuenta al pagar) · bono_ficha: el bono de la ficha que toca
--  en la quincena, mientras no se haya aceptado.
create or replace function public.nom_fila(p_emp bigint, p_desde date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e public.employees; d0 date := public.nom_q0(p_desde); d1 date := public.nom_q1(p_desde); de int; f date; t date; dias int := 0;
  s record; trabaja boolean; base numeric := 0; a record; cta numeric; bruto numeric; menos numeric; tras numeric; deudas numeric; cobra numeric;
begin
  select * into e from public.employees where id = p_emp;
  if e.id is null then return null; end if;
  de := 15;   -- mes de 30 días: toda quincena vale 15 días (2/12)
  trabaja := public.nom_trabaja(e.start_date, e.end_date, e.active, d0, d1);
  select * into s from public.emp_sueldo(p_emp, d0);
  if trabaja then
    f := greatest(d0, coalesce(e.start_date, d0)); t := least(d1, coalesce(e.end_date, d1));
    dias := greatest(public.nom_dia_com(t) - public.nom_dia_com(f) + 1, 0);
    base := case when dias >= de then s.pay else round(s.pay * dias / de, 2) end;
  end if;
  select coalesce(sum(amount_ref) filter (where kind in ('falta', 'tarde')), 0) as menos, coalesce(sum(amount_ref) filter (where kind = 'descuento'), 0) as deuda,
         coalesce(sum(amount_ref) filter (where kind in ('extra', 'bono')), 0) as mas, count(*) filter (where kind = 'bono' and source = 'ficha') as ficha
    into a from public.payroll_adjustments where employee_id = p_emp and period = d0;
  select coalesce(sum(-m.amount_ref), 0) into cta from public.pos_tab_moves m
   where m.employee_id = p_emp and m.kind = 'descuento_nomina' and m.voided_at is null
     and coalesce(m.period, public.nom_q0((m.created_at at time zone 'America/Caracas')::date)) = d0;
  bruto := base + a.mas;
  menos := least(a.menos, bruto);
  tras := bruto - menos;
  deudas := a.deuda + cta;
  cobra := greatest(tras - deudas, 0);
  return jsonb_build_object('employee_id', p_emp, 'trabaja', trabaja, 'paga', trabaja and (s.pay > 0 or bruto > 0),
    'sueldo', s.pay, 'extra_mes', s.extra, 'desde', case when trabaja then f end, 'hasta', case when trabaja then t end, 'dias', dias, 'de', de,
    'entro', case when e.start_date > d0 and e.start_date <= d1 then e.start_date end, 'salio', case when e.end_date between d0 and d1 then e.end_date end,
    'base', base, 'mas', a.mas, 'menos', a.menos, 'deudas', deudas, 'cuenta', cta, 'cobra', cobra, 'no_alcanza', deudas - (tras - cobra),
    'bono_ficha', case when trabaja and s.extra > 0 and a.ficha = 0 then round(s.extra / 2 * dias / de, 2) else 0 end,
    'pagado', exists (select 1 from public.payroll_payments where employee_id = p_emp and period = d0));
end $$;

-- Primera quincena, desde la de p_desde, en la que la persona trabaja y que no está pagada (null si ya no tiene)
create or replace function public.nom_quincena_libre(p_emp bigint, p_desde date) returns date
language plpgsql stable security definer set search_path = public as $$
declare e public.employees; d0 date := public.nom_q0(p_desde); i int;
begin
  select * into e from public.employees where id = p_emp;
  if e.id is null or (not e.active and e.end_date is null) then return null; end if;
  for i in 1 .. 24 loop
    if e.end_date is not null and d0 > e.end_date then return null; end if;
    if public.nom_trabaja(e.start_date, e.end_date, e.active, d0, public.nom_q1(d0))
       and not exists (select 1 from public.payroll_payments where employee_id = p_emp and period = d0) then
      return d0;
    end if;
    d0 := public.nom_q0(public.nom_q1(d0) + 1);
  end loop;
  return null;
end $$;

-- Todo lo de una quincena: tasa del día, faltas y demás anotados, lo que viene de las cuentas de empleados, lo ya pagado
-- y la fila calculada de cada persona que trabajó en ella (o tiene algo anotado o pagado)
create or replace function public.gestion_nomina(p_desde date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d0 date; d1 date; hoy date := (now() at time zone 'America/Caracas')::date;
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  p_desde := coalesce(p_desde, hoy);
  d0 := public.nom_q0(p_desde); d1 := public.nom_q1(p_desde);
  return jsonb_build_object(
    'desde', d0, 'hasta', d1, 'dias', d1 - d0 + 1,
    'tasa', (select jsonb_build_object('fecha', rate_date, 'eur', eur) from public.pos_rates where rate_date <= hoy order by rate_date desc limit 1),
    'proxima', (select jsonb_build_object('fecha', rate_date, 'eur', eur) from public.pos_rates where rate_date > hoy order by rate_date limit 1),
    'ajustes', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'employee_id', a.employee_id, 'kind', a.kind, 'days', a.days, 'amount', a.amount_ref,
                 'reason', a.reason, 'source', a.source, 'por', a.created_by, 'at', a.created_at) order by a.created_at, a.id)
               from public.payroll_adjustments a where a.period = d0), '[]'::jsonb),
    'cuentas', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'employee_id', m.employee_id, 'amount', -m.amount_ref, 'note', m.note, 'at', m.created_at,
                 'month', m.month) order by m.created_at, m.id)
               from public.pos_tab_moves m where m.kind = 'descuento_nomina' and m.voided_at is null
                 and coalesce(m.period, public.nom_q0((m.created_at at time zone 'America/Caracas')::date)) = d0), '[]'::jsonb),
    'pagos', coalesce((select jsonb_agg(jsonb_build_object('employee_id', p.employee_id, 'amount', p.amount_ref, 'rate', p.rate, 'bs', p.amount_bs,
                 'sueldo', p.salary_ref, 'base', p.base_ref, 'dias', p.days, 'detalle', p.detail, 'por', p.paid_by, 'at', p.paid_at) order by p.paid_at)
               from public.payroll_payments p where p.period = d0), '[]'::jsonb),
    'filas', coalesce((select jsonb_agg(public.nom_fila(e.id, d0) order by e.name, e.id) from public.employees e
               where public.nom_trabaja(e.start_date, e.end_date, e.active, d0, d1)
                  or exists (select 1 from public.payroll_adjustments a where a.employee_id = e.id and a.period = d0)
                  or exists (select 1 from public.payroll_payments p where p.employee_id = e.id and p.period = d0)
                  or exists (select 1 from public.pos_tab_moves m where m.employee_id = e.id and m.kind = 'descuento_nomina' and m.voided_at is null
                             and coalesce(m.period, public.nom_q0((m.created_at at time zone 'America/Caracas')::date)) = d0)), '[]'::jsonb));
end $$;
revoke execute on function public.gestion_nomina(date) from anon, public;
grant execute on function public.gestion_nomina(date) to authenticated;

-- Marcar «Pagado»: la base vuelve a calcular la quincena y guarda solo si es lo que se vio (p_visto). Queda el monto, la tasa
-- de hoy, los Bs, el sueldo y los días usados y el detalle; lo que no alcanzó a descontarse vuelve a su cuenta como deuda.
create or replace function public.gestion_nomina_pagar(p_emp bigint, p_desde date, p_visto numeric) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d0 date := public.nom_q0(p_desde); f jsonb; tasa numeric; nombre text; cobra numeric;
  hoy date := (now() at time zone 'America/Caracas')::date; who text := coalesce(nullif(auth.jwt() ->> 'email', ''), current_user);
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  select name into nombre from public.employees where id = p_emp;
  if nombre is null then raise exception 'Ese empleado ya no está'; end if;
  if exists (select 1 from public.payroll_payments where employee_id = p_emp and period = d0) then
    raise exception 'La quincena del % de % ya está marcada como pagada', to_char(d0, 'DD/MM'), nombre;
  end if;
  f := public.nom_fila(p_emp, d0);
  if not coalesce((f ->> 'trabaja')::boolean, false) then raise exception '% no trabajó en la quincena del %', nombre, to_char(d0, 'DD/MM'); end if;
  cobra := (f ->> 'cobra')::numeric;
  if p_visto is null or abs(cobra - p_visto) > 0.009 then
    raise exception 'La quincena de % cambió mientras tanto: ahora son Ref %. Revísala y vuelve a tocar «Pagar».', nombre, public.pos_money(cobra);
  end if;
  select eur into tasa from public.pos_rates where rate_date <= hoy order by rate_date desc limit 1;
  insert into public.payroll_payments (employee_id, period, amount_ref, rate, amount_bs, salary_ref, base_ref, days, detail)
  values (p_emp, d0, cobra, tasa, case when tasa is not null then round(cobra * tasa, 2) end, (f ->> 'sueldo')::numeric, (f ->> 'base')::numeric, (f ->> 'dias')::int, f);
  if (f ->> 'no_alcanza')::numeric > 0 then
    insert into public.pos_tab_moves (employee_id, kind, amount_ref, period, note, created_by)
    values (p_emp, 'no_alcanzo', (f ->> 'no_alcanza')::numeric, d0,
            'No alcanzó en la quincena del ' || to_char(d0, 'DD/MM') || ' al ' || to_char(public.nom_q1(d0), 'DD/MM') || ': sigue en su cuenta', who);
  end if;
  return f || jsonb_build_object('pagado', true);
end $$;

do $$
declare f text;
begin
  foreach f in array array['gestion_nomina_pagar(bigint, date, numeric)'] loop
    execute format('revoke execute on function public.%s from anon, public', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  -- Ayudantes internos: solo las funciones de la base los usan
  foreach f in array array['nom_fila(bigint, date)', 'nom_quincena_libre(bigint, date)', 'emp_sueldo(bigint, date)'] loop
    execute format('revoke execute on function public.%s from anon, public, authenticated', f);
  end loop;
  foreach f in array array['nom_q0(date)', 'nom_q1(date)', 'nom_dia_com(date)', 'nom_trabaja(date, date, boolean, date, date)'] loop
    execute format('revoke execute on function public.%s from anon, public', f);
  end loop;
end $$;
