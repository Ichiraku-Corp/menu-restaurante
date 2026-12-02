-- ============================================================================
-- Auditoría del 30/11 · Gestión, para producción. Corre UNA SOLA VEZ (queda la marca «aud_gestion» en pos_kv): volver a
-- correrlo no hace nada. Va después de aplicar gestion.sql, servicio.sql, datos.sql, inicio.sql, nomina.sql y contador.sql.
--   · G2: quien ya estaba inactivo sin fecha de salida recibe una: el día de su última marca de asistencia o, si no marcaba,
--     el día antes de que lo desactivaran (según la auditoría). Si se le pagó una quincena que termina después, el último día
--     de esa quincena. Así sigue en la quincena en que se fue, con su «Pagar». Si no hay cómo saberlo, queda sin fecha (no
--     sale en ninguna quincena, como antes). La fecha se revisa y se corrige en su ficha.
--   · G3: lo que se pasó «A la quincena» y nunca se descontó (llegó con la quincena ya pagada, o la persona ya no tenía
--     quincena) se anula y vuelve a su cuenta como deuda; lo que no alcanzó a descontarse en una quincena pagada en Ref 0,
--     también vuelve a su cuenta.
--   · G14: los daños escritos en el borrador de una liquidación del servicio pasan a la cuenta del empleado (como «Daño»).
-- Nada de lo ya pagado (quincenas, liquidaciones cerradas) cambia de monto.
-- ============================================================================
do $$
declare r record; fin date; baja date; n2 int := 0; n2x int := 0; n3 int := 0; n3b int := 0; n14 int := 0; f jsonb; q date;
begin
  if exists (select 1 from public.pos_kv where key = 'aud_gestion') then
    raise notice 'Ya estaba aplicado (aud_gestion): no se cambió nada';
    return;
  end if;

  -- G2: fecha de salida de quien ya estaba inactivo
  for r in select e.id, e.name, e.start_date,
      (select max((a.event_time at time zone 'America/Caracas')::date) from public.attendance_events a where a.employee_id = e.id) as ult_marca,
      (select max(l.at) from public.audit_log l where l.tbl = 'employees' and l.row_id = e.id::text and l.action = 'cambio' and l.new_data ->> 'active' = 'false') as baja_at,
      (select max(p.period) from public.payroll_payments p where p.employee_id = e.id) as ult_pago
    from public.employees e where not e.active and e.end_date is null order by e.id loop
    baja := (r.baja_at at time zone 'America/Caracas')::date;
    fin := case when r.ult_marca is not null and (baja is null or r.ult_marca <= baja) then r.ult_marca when baja is not null then baja - 1 end;
    if fin is not null and r.ult_pago is not null and public.nom_q1(r.ult_pago) > fin then fin := public.nom_q1(r.ult_pago); end if;
    if fin is not null and r.start_date is not null and fin < r.start_date then fin := r.start_date; end if;
    if fin is null then
      n2x := n2x + 1;
      raise notice 'G2: % (inactivo) queda sin fecha de salida: no hay marcas ni registro de cuándo se desactivó', r.name;
      continue;
    end if;
    update public.employees set end_date = fin where id = r.id;
    n2 := n2 + 1;
    raise notice 'G2: % salió el % (%)', r.name, to_char(fin, 'DD/MM/YYYY'),
      case when r.ult_marca is not null and fin = r.ult_marca then 'su última marca' when fin = baja - 1 then 'el día antes de desactivarlo' else 'su última quincena pagada' end;
  end loop;

  -- G3: «A la quincena» que nunca se descontó → se anula y vuelve a la cuenta
  for r in select m.*, e.name, coalesce(m.period, public.nom_q0((m.created_at at time zone 'America/Caracas')::date)) as q,
             e.start_date, e.end_date, e.active
           from public.pos_tab_moves m join public.employees e on e.id = m.employee_id
           where m.kind = 'descuento_nomina' and m.voided_at is null order by m.id loop
    if exists (select 1 from public.payroll_payments p where p.employee_id = r.employee_id and p.period = r.q and p.paid_at < r.created_at) then
      update public.pos_tab_moves set voided_at = now(), voided_by = 'auditoría 30/11',
        void_reason = 'No se descontó: llegó con la quincena del ' || to_char(r.q, 'DD/MM') || ' ya pagada' where id = r.id;
    elsif not public.nom_trabaja(r.start_date, r.end_date, r.active, r.q, public.nom_q1(r.q))
          and not exists (select 1 from public.payroll_payments p where p.employee_id = r.employee_id and p.period = r.q) then
      update public.pos_tab_moves set voided_at = now(), voided_by = 'auditoría 30/11',
        void_reason = 'No se descontó: no tenía quincena del ' || to_char(r.q, 'DD/MM') where id = r.id;
    else
      continue;
    end if;
    insert into public.pos_tab_moves (employee_id, kind, amount_ref, voids_id, note, created_by)
    values (r.employee_id, 'anulacion', -r.amount_ref, r.id, 'Vuelve a su cuenta: no se descontó en la quincena del ' || to_char(r.q, 'DD/MM'), 'auditoría 30/11');
    n3 := n3 + 1;
    raise notice 'G3: Ref % de % vuelven a su cuenta (no se descontaron en la quincena del %)', public.pos_money(-r.amount_ref), r.name, to_char(r.q, 'DD/MM');
  end loop;
  -- G3: lo que no alcanzó en una quincena pagada en Ref 0 (antes «descuentos de más», que se perdían)
  for r in select p.employee_id, p.period, e.name from public.payroll_payments p join public.employees e on e.id = p.employee_id
           where p.amount_ref = 0 and not exists (select 1 from public.pos_tab_moves m where m.employee_id = p.employee_id and m.kind = 'no_alcanzo' and m.period = p.period)
           order by p.period, p.employee_id loop
    f := public.nom_fila(r.employee_id, r.period);
    if coalesce((f ->> 'no_alcanza')::numeric, 0) > 0 then
      insert into public.pos_tab_moves (employee_id, kind, amount_ref, period, note, created_by)
      values (r.employee_id, 'no_alcanzo', (f ->> 'no_alcanza')::numeric, r.period,
              'No alcanzó en la quincena del ' || to_char(r.period, 'DD/MM') || ' al ' || to_char(public.nom_q1(r.period), 'DD/MM') || ': sigue en su cuenta', 'auditoría 30/11');
      n3b := n3b + 1;
      raise notice 'G3: Ref % de % no alcanzaron en la quincena del % y vuelven a su cuenta', public.pos_money((f ->> 'no_alcanza')::numeric), r.name, to_char(r.period, 'DD/MM');
    end if;
  end loop;

  -- G14: daños del borrador de la liquidación → cuenta del empleado
  for r in select l.id, l.employee_id, l.damages, l.month, e.name from public.svc_lines l join public.svc_months m on m.month = l.month
           join public.employees e on e.id = l.employee_id where m.status = 'borrador' and l.damages > 0 order by l.month, l.id loop
    insert into public.pos_tab_moves (employee_id, kind, amount_ref, note, created_by)
    values (r.employee_id, 'dano', r.damages, 'Daños de ' || to_char(r.month, 'MM/YYYY') || ' (estaban en el borrador del servicio)', 'auditoría 30/11');
    update public.svc_lines set damages = 0 where id = r.id;
    n14 := n14 + 1;
    raise notice 'G14: Ref % de daños de % pasan a su cuenta', public.pos_money(r.damages), r.name;
  end loop;

  insert into public.pos_kv (key, value) values ('aud_gestion', jsonb_build_object('fecha', (now() at time zone 'America/Caracas')::date,
    'salidas', n2, 'sin_fecha', n2x, 'devueltos', n3, 'no_alcanzo', n3b, 'danos', n14));
  raise notice 'Listo: % fechas de salida (% sin datos), % descuentos devueltos a la cuenta, % «no alcanzó», % daños a la cuenta', n2, n2x, n3, n3b, n14;
end $$;
-- Para revisar:
-- select name, active, start_date, end_date from public.employees where not active or end_date is not null order by end_date desc nulls last;
-- select e.name, m.kind, m.amount_ref, m.note, m.void_reason from public.pos_tab_moves m join public.employees e on e.id = m.employee_id
--  where m.created_by = 'auditoría 30/11' or m.voided_by = 'auditoría 30/11' order by m.id;
