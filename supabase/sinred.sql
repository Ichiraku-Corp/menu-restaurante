-- ============================================================================
-- Modo sin internet: pedidos, comandas y cobros por la laptop de caja (Ichiraku)
--  · Parte 2: la cajera también cobra sin internet. La laptop imprime el recibo y guarda el cobro;
--    al volver la conexión lo sube con pos_offline_pay (después de los platos de ese pedido).
--  · Si se cae el internet, las tablets mandan los pedidos al puente de la laptop por el
--    wifi del local; el puente imprime la comanda y los guarda.
--  · Cuando vuelve el internet, el puente sube cada pedido con pos_offline_sync.
--  · pos_lan_token: llave que comparten tablets y puente para que nadie más en el wifi
--    pueda mandar pedidos a la laptop.
-- Se ejecuta después de pos.sql. Se puede volver a ejecutar.
-- ============================================================================

create table if not exists public.pos_offline_entries (
  uuid       text primary key check (uuid ~ '^[A-Za-z0-9_-]{8,64}$'),
  tmp_ref    text not null default '',       -- pedido creado sin internet («sr-…»), para unir sus envíos
  order_id   bigint references public.pos_orders(id) on delete set null,
  employee_id bigint references public.employees(id) on delete set null,
  device     text not null default '',
  sent_at    timestamptz not null,           -- cuándo se mandó a cocina (hora de la tablet)
  payload    jsonb not null,
  note       text not null default '',
  synced_at  timestamptz not null default now()
);
create index if not exists pos_offline_entries_tmp on public.pos_offline_entries (tmp_ref) where tmp_ref <> '';
alter table public.pos_offline_entries add column if not exists kind text not null default 'comanda' check (kind in ('comanda', 'pago'));
-- Los platos de cada comanda subida, en el orden en que venían: un extra de una comanda posterior apunta a su plato por
-- (comanda, posición) (auditoría 30/11, S6)
alter table public.pos_offline_entries add column if not exists ids bigint[];
alter table public.pos_offline_entries enable row level security;
revoke all on public.pos_offline_entries from anon, authenticated;

-- Llave de la red local (se crea una sola vez)
create or replace function public.pos_lan_token() returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare t text;
begin
  if not (public.pos_is_device() or coalesce(public.staff_role(), '') = 'impresora') then raise exception 'Sin permiso'; end if;
  select value ->> 'token' into t from public.pos_kv where key = 'lan_token';
  if t is null then
    t := encode(extensions.gen_random_bytes(18), 'hex');
    insert into public.pos_kv (key, value) values ('lan_token', jsonb_build_object('token', t)) on conflict (key) do nothing;
    select value ->> 'token' into t from public.pos_kv where key = 'lan_token';
  end if;
  -- También la dirección de la laptop en el wifi (la informa el puente), para ofrecer el enlace local
  return jsonb_build_object('token', t,
    'ips', (select value -> 'ips' from public.pos_kv where key = 'bridge_status'),
    'port', (select value -> 'app' -> 'port' from public.pos_kv where key = 'bridge_status'));
end $$;

-- Sube un envío a cocina hecho sin internet. Idempotente: el mismo uuid no se carga dos veces.
-- p_entry: {uuid, at, device, emp, pin, order: {id | tmp, kind, table_id, label, phone, address, delivery_fee, channel},
--          items: [{dish_id, variant, option, notes, qty, item_id?, extra_de?, extra_de_item?, extra_de_envio?, extra_de_pos?}]}
-- El uuid es el número del envío: si la tablet ya lo había anotado con internet (pos_add con ese «envio» y la respuesta se
-- perdió), esos platos no se anotan otra vez. Lo subido ya se cocinó con la comanda de papel: entra listo y servido.
-- item_id: un plato que estaba guardado «sin enviar» en la cuenta y salió por la laptop (no se anota otra vez).
-- extra_de / extra_de_item / extra_de_envio + extra_de_pos: el plato del que cuelga un extra (como con internet).
create or replace function public.pos_offline_sync(p_entry jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare e jsonb := p_entry; o jsonb := p_entry -> 'order'; uid text := p_entry ->> 'uuid'; tmp text := coalesce(p_entry -> 'order' ->> 'tmp', '');
  oid bigint; iid bigint; emp bigint; pin_ok boolean; at timestamptz; it record; d record; price numeric; n int := 0; svc numeric; note text := ''; done record;
  pid bigint; pname text; ppct numeric; dia date; ids bigint[] := '{}'; prev record; par bigint; cub bigint[]; jo record;
  propia bigint; lib_order bigint; lib_emp bigint; nueva boolean := false; platos text; cuenta text;
begin
  if not (coalesce(public.staff_role(), '') = 'impresora' or public.can_manage()) or current_setting('transaction_read_only') = 'on' then raise exception 'Sin permiso'; end if;
  select * into done from public.pos_offline_entries where uuid = uid;
  if done.uuid is not null then return jsonb_build_object('order_id', done.order_id, 'repetido', true); end if;
  emp := nullif(e ->> 'emp', '')::bigint;
  at := least(coalesce(nullif(e ->> 'at', '')::timestamptz, now()), now());
  select exists (select 1 from public.employees x where x.id = emp and x.pos_pin_hash is not null
                 and x.pos_pin_hash = extensions.crypt(coalesce(e ->> 'pin', ''), x.pos_pin_hash)) into pin_ok;
  if not pin_ok then note := 'PIN no verificado'; end if;
  if not exists (select 1 from public.employees where id = emp) then emp := null; end if;
  -- El número del día de un pedido nuevo es el de la fecha en que se mandó a cocina (un corte que pasa la medianoche no
  -- repite el número de hoy); mismo candado que pos_next_number
  dia := public.pos_dia_turno(at);   -- el número de orden sigue el día de turno, como pos_next_number
  -- Lo que trae esta comanda, para los avisos al dueño («2 × Gyozas, 1 × Ramen»)
  select string_agg(trim_scale(x.qty)::text || ' × ' || coalesce(dd.name, nullif(x.name, ''), 'plato'), ', ') into platos
  from jsonb_to_recordset(coalesce(e -> 'items', '[]'::jsonb)) as x(dish_id bigint, name text, qty numeric) left join public.dishes dd on dd.id = x.dish_id;

  -- 0) (31/12, noche) Su cuenta propia: la que dice, o la real detrás de su «sr-…» (la de una comanda suya que ya subió).
  --    Si la cajera la soltó con «Ya lo revisé: cobrar igual» antes de que esto subiera (pos_offline_liberacion) y esa cuenta
  --    ya no está abierta, los platos no van a otra cuenta de esa mesa (serían de los clientes de después, y quizá ya se
  --    anotaron a mano) ni a una cuenta nueva: se guarda como subido, con la nota, y se avisa al dueño. Si su cuenta sigue
  --    abierta, va a ella como siempre. (Una cuenta abierta sin internet que nunca llegó: su cuenta es la que se soltó.)
  if nullif(o ->> 'id', '') is not null then select id into propia from public.pos_orders where id = (o ->> 'id')::bigint; end if;
  if propia is null and tmp <> '' then
    select x.order_id into propia from public.pos_offline_entries x where x.tmp_ref = tmp and x.order_id is not null order by x.synced_at limit 1;
  end if;
  select l.order_id, l.employee_id into lib_order, lib_emp from public.pos_offline_liberacion l where l.uuid = uid order by l.at desc limit 1;
  if lib_order is not null then
    propia := coalesce(propia, lib_order);
    if not exists (select 1 from public.pos_orders where id = propia and status = 'abierta') then
      note := trim(both ' ·' from note || ' · Se soltó la cuenta con «Ya lo revisé: cobrar igual» antes de que esto subiera: estos platos no se anotaron en ninguna cuenta');
      propia := (select id from public.pos_orders where id = propia);
      insert into public.pos_offline_entries (uuid, tmp_ref, order_id, employee_id, device, sent_at, payload, note, ids)
      values (uid, tmp, propia, emp, left(coalesce(e ->> 'device', ''), 30), at, e - 'pin', note, '{}');
      insert into public.pos_log (employee_id, action, order_id, detail)
      values (emp, 'enviar_sin_internet', propia, jsonb_build_object('platos', 0, 'nota', note, 'equipo', e ->> 'device', 'soltada_por', lib_emp));
      if to_regprocedure('public.pos_alerta(text,text,text[])') is not null then
        perform public.pos_alerta('sinred-soltada-' || uid, 'Platos hechos sin internet que no se anotaron en ninguna cuenta (la cuenta ya se había soltado)',
          array[coalesce(nullif(o ->> 'label', ''), public.pos_order_label(propia), 'Pedido') || ' · ' || to_char(at at time zone 'America/Caracas', 'DD/MM HH24:MI'),
                'Platos: ' || coalesce(platos, '—'),
                'La soltó: ' || coalesce(public.pos_emp_name(lib_emp), '—') || ' («Ya lo revisé: cobrar igual»), en ' ||
                  coalesce(public.pos_order_label(propia) || coalesce(' #' || (select day_number from public.pos_orders where id = propia), ''), 'su cuenta'),
                'Revisa si se anotaron a mano antes de cobrarla: si no, quedaron sin cobrar.']);
      end if;
      return jsonb_build_object('order_id', propia, 'platos', 0, 'nota', note);
    end if;
  end if;

  -- 1) ¿A qué pedido va? Uno que ya existía, uno creado antes sin internet, o uno nuevo.
  if nullif(o ->> 'id', '') is not null then
    select id into oid from public.pos_orders where id = (o ->> 'id')::bigint and status = 'abierta';
    if oid is null then note := trim(note || ' · el pedido original ya estaba cerrado'); end if;
  end if;
  if oid is null and tmp <> '' then
    select x.order_id into oid from public.pos_offline_entries x join public.pos_orders p on p.id = x.order_id
    where x.tmp_ref = tmp and p.status = 'abierta' order by x.synced_at limit 1;
  end if;
  if oid is null and o ->> 'kind' = 'mesa' and nullif(o ->> 'table_id', '') is not null then
    select id into oid from public.pos_orders where table_id = (o ->> 'table_id')::bigint and status = 'abierta';
    if oid is null and exists (select 1 from public.pos_tables where id = (o ->> 'table_id')::bigint) then
      select coalesce(service_pct, 10) into svc from public.gestion_settings limit 1;
      perform pg_advisory_xact_lock(hashtext('pos_next_number'));
      insert into public.pos_orders (kind, table_id, service_pct, opened_by, opened_at, day_number)
      values ('mesa', (o ->> 'table_id')::bigint, coalesce(svc, 10), emp, at,
              (select coalesce(max(x.day_number), 0) + 1 from public.pos_orders x where x.opened_at >= public.pos_turno_desde(dia) and x.opened_at < public.pos_turno_desde(dia + 1))) returning id into oid;
      nueva := true;
    end if;
  end if;
  if oid is null then
    perform pg_advisory_xact_lock(hashtext('pos_next_number'));
    -- Delivery: lo que cobra el delivery y si es propio o de Yummy (el nombre se guarda sin «Delivery: », como con internet)
    insert into public.pos_orders (kind, label, phone, address, delivery_fee, channel, service_pct, opened_by, opened_at, day_number)
    values (case when o ->> 'kind' = 'delivery' then 'delivery' else 'llevar' end,
            left(coalesce(nullif(case when o ->> 'kind' = 'delivery' then regexp_replace(trim(o ->> 'label'), '^(Delivery|Yummy): *', '') else trim(o ->> 'label') end, ''), 'Sin internet'), 40),
            left(coalesce(o ->> 'phone', ''), 30), left(coalesce(o ->> 'address', ''), 200),
            case when o ->> 'kind' = 'delivery' and coalesce(o ->> 'delivery_fee', '') ~ '^[0-9]+(\.[0-9]+)?$' then least((o ->> 'delivery_fee')::numeric, 100) else 0 end,
            case when o ->> 'kind' = 'delivery' and o ->> 'channel' = 'yummy' then 'yummy' else 'propio' end,
            0, emp, at, (select coalesce(max(x.day_number), 0) + 1 from public.pos_orders x where x.opened_at >= public.pos_turno_desde(dia) and x.opened_at < public.pos_turno_desde(dia + 1))) returning id into oid;
    nueva := true;
    -- Yummy (Edgar, 12/12): sin datos del cliente ni costo de delivery; toma su número del día, como con internet
    if o ->> 'kind' = 'delivery' and o ->> 'channel' = 'yummy' then
      perform pg_advisory_xact_lock(hashtext('pos_yummy'));
      update public.pos_orders set label = public.pos_yummy_siguiente(dia)::text, phone = '', address = '', delivery_fee = 0 where id = oid;
    end if;
  end if;

  if exists (select 1 from public.pos_items where order_id = oid and envio = uid) then
    -- 2a) Este envío ya había llegado con internet (la respuesta se perdió y la tablet lo mandó por la laptop): no se anota
    --     otra vez; lo que quedó «sin enviar» es lo que salió en la comanda de la laptop
    for it in select id from public.pos_items where order_id = oid and envio = uid and status = 'pendiente' loop
      perform public.inv_consume_item(it.id, -1);
      n := n + 1;
    end loop;
    update public.pos_items set status = 'enviado', sent_at = at, ready_at = at, served_at = at where order_id = oid and envio = uid and status = 'pendiente';
    note := trim(both ' ·' from note || ' · ya había llegado con internet (no se repitió)');
    select array_agg(id order by id) into ids from public.pos_items where order_id = oid and envio = uid;
  else
  -- 2) Los platos ya salieron en cocina: entran como enviados, con el precio de la carta y la promoción que valía a esa hora (como con internet).
  --    Ya se cocinaron con la comanda de papel: entran listos y servidos (no salen pendientes en cocina ni en la pantalla de pedidos listos)
  for it in select * from jsonb_to_recordset(coalesce(e -> 'items', '[]'::jsonb))
            as x(dish_id bigint, variant text, option text, notes text, qty numeric, item_id bigint, extra_de int, extra_de_item bigint, extra_de_envio text, extra_de_pos int) loop
    -- 2b) Un plato que estaba guardado «sin enviar» en la cuenta: sin internet la tablet lo mostró y salió por la laptop. Queda
    --     enviado (no se anota ni se cobra otra vez). Si mientras tanto ya había salido con internet, no se repite
    --     (auditoría 30/11, S3). Si ya no está en la cuenta, se anota como nuevo: salió en la comanda de la laptop.
    if it.item_id is not null then
      select * into prev from public.pos_items where id = it.item_id and order_id = oid;
      if prev.id is not null then
        if prev.status = 'pendiente' then
          update public.pos_items set status = 'enviado', sent_at = at, ready_at = at, served_at = at where id = prev.id;
          perform public.inv_consume_item(prev.id, -1);
          n := n + 1;
        elsif position(case when prev.status = 'anulado' then 'se había anulado' else 'ya había salido con internet' end in note) = 0 then
          note := trim(both ' ·' from note || ' · ' || prev.name || case when prev.status = 'anulado' then ' se había anulado' else ' ya había salido con internet' end || ' (no se repitió)');
        end if;
        ids := ids || prev.id;
        continue;
      end if;
    end if;
    select * into d from public.dishes where id = it.dish_id;
    if d.id is null or coalesce(it.qty, 0) <= 0 or it.qty > 99 then ids := ids || null::bigint; continue; end if;
    price := d.price;
    if jsonb_typeof(d.variants) = 'array' and jsonb_array_length(d.variants) > 0 then
      select (v ->> 'price')::numeric into price from jsonb_array_elements(d.variants) v where v ->> 'label' = coalesce(it.variant, '');
      price := coalesce(price, d.price);
    end if;
    -- Un extra va colgado de su plato, como con internet (auditoría 30/11, S6): de uno de esta misma comanda (extra_de), de uno
    -- que ya estaba en la cuenta (extra_de_item) o de uno de una comanda anterior hecha sin internet (extra_de_envio y su
    -- posición). Tiene que ser un plato de esta cuenta, no anulado y que no sea otro extra; si no cuadra, queda suelto.
    par := null;
    if exists (select 1 from public.categories c where c.id = d.category_id and c.es_extra) then
      if it.extra_de is not null then
        if it.extra_de >= 0 and it.extra_de < coalesce(array_length(ids, 1), 0) then par := ids[it.extra_de + 1]; end if;
      elsif it.extra_de_item is not null then par := it.extra_de_item;
      elsif it.extra_de_envio is not null and it.extra_de_pos >= 0 then
        select x.ids[it.extra_de_pos + 1] into par from public.pos_offline_entries x where x.uuid = it.extra_de_envio;
      end if;
      if par is not null and not exists (
          select 1 from public.pos_items x left join public.dishes dd on dd.id = x.dish_id left join public.categories cc on cc.id = dd.category_id
          where x.id = par and x.order_id = oid and x.status <> 'anulado' and x.extra_de is null and not coalesce(cc.es_extra, false)) then
        par := null;
      end if;
    end if;
    pid := null; select x.id, x.name, x.percent into pid, pname, ppct from public.promo_de(d.id, at) x;
    insert into public.pos_items (order_id, dish_id, name, variant, option, notes, qty, unit_price, created_by, created_at, status, sent_at, promo, list_price,
                                  ready_at, served_at, envio, extra_de)
    values (oid, d.id, d.name, coalesce(it.variant, ''), left(coalesce(it.option, ''), 40), left(coalesce(trim(it.notes), ''), 120), it.qty,
            case when pid is null then price else round(price * (1 - ppct / 100), 2) end, emp, at, 'enviado', at,
            case when pid is null then '' else pname || ' -' || replace(trim_scale(ppct)::text, '.', ',') || ' %' end, price, at, at, uid, par)
    returning id into iid;
    perform public.inv_consume_item(iid, -1);
    ids := ids || iid;
    n := n + 1;
  end loop;
  end if;

  -- 3) Lo que ya había salido con internet (la respuesta se perdió y la tablet lo volvió a mandar por la laptop) y cuya comanda
  --    seguía en la cola sin imprimir (se cortó todo, también la laptop): cocina ya lo tiene en la comanda de la laptop. La de
  --    la cola ya no se imprime (salía repetida al volver el internet) y sus platos quedan listos y servidos, como lo demás que
  --    salió por la laptop (auditoría 30/11, S3). Si esa comanda ya se había impreso, no se toca nada.
  cub := ids || coalesce((select array_agg(x.item_id) from jsonb_to_recordset(coalesce(e -> 'items', '[]'::jsonb)) as x(item_id bigint)
                          where x.item_id is not null), '{}'::bigint[]);
  for jo in update public.pos_print_jobs j set status = 'impreso', attempts = j.attempts + 1, error = 'No se imprimió: ya había salido por la laptop sin internet'
            where j.status <> 'impreso' and j.items is not null and cardinality(j.items) > 0 and j.items <@ cub returning j.items loop
    update public.pos_items set ready_at = coalesce(ready_at, at), served_at = coalesce(served_at, at) where id = any(jo.items) and order_id = oid and status = 'enviado';
  end loop;

  -- Pidieron más después de la precuenta: queda vieja y la mesa deja de estar en «pidió la cuenta» (como con internet, S8)
  if n > 0 then
    update public.pos_orders set precuenta_vieja = precuenta_at, precuenta_at = null where id = oid and precuenta_at is not null and precuenta_at < at;
  end if;
  insert into public.pos_offline_entries (uuid, tmp_ref, order_id, employee_id, device, sent_at, payload, note, ids)
  values (uid, tmp, oid, emp, left(coalesce(e ->> 'device', ''), 30), at, e - 'pin', note, ids);
  insert into public.pos_log (employee_id, action, order_id, detail)
  values (emp, 'enviar_sin_internet', oid, jsonb_build_object('platos', n, 'nota', note, 'equipo', e ->> 'device'));
  -- (31/12, noche) Su cuenta propia ya estaba cerrada y los platos fueron a otra (la abierta en esa mesa o una nueva): como
  -- siempre, pero se avisa al dueño cuál la recibió, para que alguien revise que no sean de otros clientes
  if propia is not null and oid is distinct from propia and n > 0 and to_regprocedure('public.pos_alerta(text,text,text[])') is not null then
    cuenta := coalesce(public.pos_order_label(oid), 'Cuenta') || coalesce(' #' || (select day_number from public.pos_orders where id = oid), '');
    perform public.pos_alerta('sinred-otra-cuenta-' || uid, 'Platos hechos sin internet que fueron a otra cuenta: revisa que no sean de otros clientes',
      array[coalesce(nullif(o ->> 'label', ''), public.pos_order_label(propia), 'Pedido') || ' · ' || to_char(at at time zone 'America/Caracas', 'DD/MM HH24:MI'),
            'Platos: ' || coalesce(platos, '—'),
            'Su cuenta (' || coalesce(public.pos_order_label(propia) || coalesce(' #' || (select day_number from public.pos_orders where id = propia), ''), '—') ||
              ') ya estaba ' || coalesce((select status from public.pos_orders where id = propia), 'cerrada') || ': fueron a ' || cuenta ||
              case when nueva then ' (cuenta nueva)' else ' (la cuenta abierta en esa mesa)' end]);
  end if;
  return jsonb_build_object('order_id', oid, 'platos', n, 'nota', note);
end $$;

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
                            when 'punto_juridico' then 'Punto jurídico Bs ' when 'punto_natural' then 'Punto natural Bs '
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

do $$
begin
  revoke execute on function public.pos_offline_pay(jsonb) from anon, public;
  grant execute on function public.pos_offline_pay(jsonb) to authenticated;
  revoke execute on function public.pos_lan_token() from anon, public;
  grant execute on function public.pos_lan_token() to authenticated;
  revoke execute on function public.pos_offline_sync(jsonb) from anon, public;
  grant execute on function public.pos_offline_sync(jsonb) to authenticated;
end $$;

-- ---------------------------------------------------------------- Libro de cada tablet (dueño, 29/11, c1)
-- Sin internet, lo vendido quedaba solo en los archivos de la laptop: quien la usara podía borrar una línea, o anotarla como
-- subida, y esa venta nunca llegaba al sistema (las tablets borraban su copia al volver el internet). Ahora cada tablet lleva
-- la lista de lo que le dejó a la laptop (cada comanda y cada cobro, con su número) y al volver el internet la entrega aquí.
-- Si la laptop no sube algo de esa lista, se avisa al dueño (pos_offline_revisar, cada 5 minutos) y sale en el correo del cierre.
create table if not exists public.pos_offline_tablet (
  uuid        text primary key check (uuid ~ '^[A-Za-z0-9_-]{8,64}$'),
  kind        text not null check (kind in ('comanda', 'pago')),
  device      text not null default '',
  at          timestamptz not null,
  label       text not null default '',
  total       numeric(12,2),
  items       int not null default 0,
  employee_id bigint references public.employees(id) on delete set null,
  reported_at timestamptz not null default now(),
  alerted_at  timestamptz
);
create index if not exists pos_offline_tablet_at on public.pos_offline_tablet (at);
alter table public.pos_offline_tablet enable row level security;
revoke all on public.pos_offline_tablet from anon, authenticated;

-- La tablet entrega su lista (sin PIN: también una tablet bloqueada). p_items: [{uuid, tipo: comanda|pago, at, label, total, n, emp}]
-- Solo las tablets: la laptop no (es justo lo que se revisa). Lo que antes llegó por la laptop (pos_offline_report_puente) lo
-- corrige la tablet, que es la que vale.
alter table public.pos_offline_tablet add column if not exists via text not null default 'tablet' check (via in ('tablet', 'laptop'));
create or replace function public.pos_offline_libro(p_device text, p_items jsonb, p_via text) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 500 then raise exception 'La lista no es válida'; end if;
  insert into public.pos_offline_tablet (uuid, kind, device, at, label, total, items, employee_id, via)
  select distinct on (e ->> 'uuid') e ->> 'uuid', e ->> 'tipo', left(coalesce(nullif(trim(p_device), ''), 'Sin nombre'), 30),
         case when coalesce(e ->> 'at', '') ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:?\d{2})$'
              then least(greatest((e ->> 'at')::timestamptz, now() - interval '30 days'), now()) else now() end,
         left(coalesce(e ->> 'label', ''), 60),
         case when coalesce(e ->> 'total', '') ~ '^-?\d{1,9}(\.\d+)?$' then round((e ->> 'total')::numeric, 2) end,
         case when coalesce(e ->> 'n', '') ~ '^\d{1,4}$' then (e ->> 'n')::int else 0 end,
         (select x.id from public.employees x where x.id::text = e ->> 'emp'),
         case when p_via = 'laptop' then 'laptop' else 'tablet' end
  from jsonb_array_elements(p_items) with ordinality as x(e, i)
  where jsonb_typeof(e) = 'object' and coalesce(e ->> 'uuid', '') ~ '^[A-Za-z0-9_-]{8,64}$' and e ->> 'tipo' in ('comanda', 'pago')
  order by e ->> 'uuid', i   -- repetido en la lista: vale el primero (como antes)
  on conflict (uuid) do update set kind = excluded.kind, device = excluded.device, at = excluded.at, label = excluded.label, total = excluded.total,
                                   items = excluded.items, employee_id = excluded.employee_id, via = excluded.via
  where public.pos_offline_tablet.via = 'laptop' and excluded.via = 'tablet';
  get diagnostics n = row_count;
  return n;
end $$;
create or replace function public.pos_offline_report(p_device text, p_items jsonb) returns int
language plpgsql security definer set search_path = public as $$
begin
  if not public.pos_is_device() then raise exception 'Este dispositivo no está autorizado'; end if;
  return public.pos_offline_libro(p_device, p_items, 'tablet');
end $$;
-- (31/12) La pestaña de la laptop abierta con «Seguir por la laptop» no tiene la cuenta de sala: su libro lo entrega el puente
-- (antes solo volvía por la pestaña de siempre y, si esa se había cerrado o era la app instalada, se quedaba en la tablet).
-- Queda marcado «lo entregó la laptop»; si después lo entrega la tablet, vale el de la tablet.
create or replace function public.pos_offline_report_puente(p_device text, p_items jsonb) returns int
language plpgsql security definer set search_path = public as $$
begin
  if not (coalesce(public.staff_role(), '') = 'impresora' or public.can_manage()) or current_setting('transaction_read_only') = 'on' then raise exception 'Sin permiso'; end if;
  return public.pos_offline_libro(p_device, p_items, 'laptop');
end $$;

-- Lo que las tablets le dejaron a la laptop y la laptop no subió: aviso al dueño, una vez por cosa. Se espera a que la laptop haya
-- tenido tiempo (entregado hace más de 20 minutos y la laptop conectada al menos 10 minutos después), para no avisar mientras sube.
create or replace function public.pos_offline_revisar() returns int
language plpgsql security definer set search_path = public as $$
declare visto timestamptz; ids text[]; lista text[]; n int;
begin
  select updated_at into visto from public.pos_kv where key = 'bridge_seen';
  if visto is null then return 0; end if;
  select array_agg(t.uuid order by t.at),
         array_agg(to_char(t.at at time zone 'America/Caracas', 'DD/MM HH24:MI') || ' · ' || case t.kind when 'pago' then 'Cobro' else 'Comanda' end || ' · ' ||
                   coalesce(nullif(t.label, ''), '—') ||
                   case when t.kind = 'pago' and t.total is not null then ' · Ref ' || translate(to_char(t.total, 'FM999G999G990D00'), ',.', '.,')
                        when t.items > 0 then ' · ' || t.items || case when t.items = 1 then ' plato' else ' platos' end else '' end ||
                   ' · tablet ' || coalesce(nullif(t.device, ''), '—') || coalesce(' · ' || public.pos_emp_name(t.employee_id), '') ||
                   case when t.via = 'laptop' then ' · lo entregó la laptop' else '' end order by t.at)
    into ids, lista
  from public.pos_offline_tablet t
  where t.alerted_at is null and t.reported_at < now() - interval '20 minutes' and visto > t.reported_at + interval '10 minutes'
    and not exists (select 1 from public.pos_offline_entries e where e.uuid = t.uuid);
  n := coalesce(array_length(ids, 1), 0);
  if n = 0 then return 0; end if;
  if to_regprocedure('public.pos_alerta(text,text,text[])') is not null then
    perform public.pos_alerta('sinred-falta-' || ids[1] || '-' || n,
      'La laptop no subió ' || n || case when n = 1 then ' cosa hecha' else ' cosas hechas' end || ' sin internet',
      array['Las tablets se las dejaron a la laptop durante el corte y ella no las subió al volver el internet (o se borraron de su archivo).'] || lista);
  end if;
  update public.pos_offline_tablet set alerted_at = now() where uuid = any(ids);
  return n;
end $$;

do $$
begin
  revoke execute on function public.pos_offline_report(text, jsonb) from anon, public;
  grant execute on function public.pos_offline_report(text, jsonb) to authenticated;
  revoke execute on function public.pos_offline_report_puente(text, jsonb) from anon, public;
  grant execute on function public.pos_offline_report_puente(text, jsonb) to authenticated;
  revoke execute on function public.pos_offline_libro(text, jsonb, text) from anon, public, authenticated;
  revoke execute on function public.pos_offline_revisar() from anon, public, authenticated;
  grant execute on function public.pos_offline_revisar() to service_role;
end $$;

-- ---------------------------------------------------------------- Lo que la laptop todavía no subió (31/12)
-- Con «Seguir por la laptop», una cuenta se cobraba por la laptop y, al volver el servidor, otra tablet (o un teléfono con
-- datos) la veía abierta y la cobraba otra vez: dos pagos. Y una cuenta con platos pedidos por la laptop se cobraba con
-- internet antes de que la laptop los subiera: al subirlos quedaban en una cuenta nueva, sin cobrar. Ahora el puente, cada vez
-- que llega a la base, cuenta lo que todavía tiene por subir (pos_offline_pendientes) y la base no deja cobrar ni sacar la
-- precuenta de esas cuentas (ni de la cuenta abierta en esas mesas) hasta que lo suba (pos_offline_bloqueo, en pos_pay y
-- pos_precuenta). Lo ya subido deja de contar enseguida, sin esperar al próximo aviso del puente. Si el puente deja de avisar
-- 12 horas (laptop apagada o rota), se suelta: para entonces ya llegó la alerta de lo que no subió (pos_offline_revisar).
create table if not exists public.pos_offline_pendiente (
  uuid        text primary key check (uuid ~ '^[A-Za-z0-9_-]{8,64}$'),
  kind        text not null check (kind in ('comanda', 'pago')),
  order_id    bigint,                       -- la cuenta que ya existía con internet
  tmp_ref     text not null default '',     -- la cuenta abierta sin internet («sr-…»)
  table_id    bigint,                       -- su mesa
  label       text not null default '',
  puente      text not null default '',     -- la laptop que lo tiene (si algún día hay dos, cada una cuenta lo suyo)
  reported_at timestamptz not null default now()
);
create index if not exists pos_offline_pendiente_order on public.pos_offline_pendiente (order_id) where order_id is not null;
create index if not exists pos_offline_pendiente_table on public.pos_offline_pendiente (table_id) where table_id is not null;
alter table public.pos_offline_pendiente enable row level security;
revoke all on public.pos_offline_pendiente from anon, authenticated;
-- (31/12, tarde) Lo que la base RECHAZA al subirlo (4xx: «La caja está cerrada…») nunca sube solo: el puente lo seguía contando
-- cada minuto y la mesa quedaba frenada todo el día, también para los clientes que se sentaban después. Ahora:
--  · first_seen: la primera vez que la base supo de eso (hora de la base). Por la mesa solo se frenan las cuentas abiertas antes;
--    las abiertas después, solo mientras la laptop lo está subiendo de verdad (avisó hace poco y la base no lo rechazó).
--  · trabada y error: la base lo rechazó y por qué; el aviso dice que hay que revisarlo (no «espera»).
--  · made_at: cuándo se hizo en la laptop (hora de la laptop), para el aviso.
alter table public.pos_offline_pendiente add column if not exists first_seen timestamptz not null default now();
alter table public.pos_offline_pendiente add column if not exists made_at timestamptz;
alter table public.pos_offline_pendiente add column if not exists trabada boolean not null default false;
alter table public.pos_offline_pendiente add column if not exists error text not null default '';
-- La cajera (o quien puede cobrar), ya revisado, suelta una cuenta: «Ya lo revisé: cobrar igual». Vale para lo que la frenaba en
-- ese momento (si después llega otra cosa por subir de esa cuenta, frena otra vez). Queda quién y cuándo (y en pos_log).
create table if not exists public.pos_offline_liberacion (
  order_id    bigint not null,
  uuid        text not null,
  employee_id bigint references public.employees(id) on delete set null,
  at          timestamptz not null default now(),
  primary key (order_id, uuid)
);
alter table public.pos_offline_liberacion enable row level security;
revoke all on public.pos_offline_liberacion from anon, authenticated;

-- El puente cuenta su lista entera (lo que no está en ella ya no está pendiente). p_items: [{uuid, type: comanda|pago,
-- order: {id | tmp, table_id, label}, at, trabada, error}]; p_puente: el nombre de la laptop. Devuelve cuántas cosas le quedan
-- pendientes.
create or replace function public.pos_offline_pendientes(p_items jsonb, p_puente text default '') returns int
language plpgsql security definer set search_path = public as $$
declare n int; pt text := left(coalesce(trim(p_puente), ''), 60);
begin
  if not (coalesce(public.staff_role(), '') = 'impresora' or public.can_manage()) or current_setting('transaction_read_only') = 'on' then raise exception 'Sin permiso'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 3000 then raise exception 'La lista no es válida'; end if;
  delete from public.pos_offline_pendiente p
  where (p.puente = pt and not exists (select 1 from jsonb_array_elements(p_items) e where jsonb_typeof(e) = 'object' and e ->> 'uuid' = p.uuid))
     or exists (select 1 from public.pos_offline_entries x where x.uuid = p.uuid);
  insert into public.pos_offline_pendiente (uuid, kind, order_id, tmp_ref, table_id, label, puente, reported_at, made_at, trabada, error)
  select distinct on (e ->> 'uuid') e ->> 'uuid', case when e ->> 'type' = 'pago' then 'pago' else 'comanda' end,
         case when coalesce(e -> 'order' ->> 'id', '') ~ '^\d{1,18}$' then (e -> 'order' ->> 'id')::bigint end,
         case when coalesce(e -> 'order' ->> 'tmp', '') ~ '^sr-[A-Za-z0-9]{4,40}$' then e -> 'order' ->> 'tmp' else '' end,
         case when coalesce(e -> 'order' ->> 'table_id', '') ~ '^\d{1,18}$' then (e -> 'order' ->> 'table_id')::bigint end,
         left(coalesce(e -> 'order' ->> 'label', ''), 60), pt, now(),
         case when coalesce(e ->> 'at', '') ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:?\d{2})$'
              then least(greatest((e ->> 'at')::timestamptz, now() - interval '30 days'), now() + interval '1 day') end,
         coalesce(e ->> 'trabada', '') = 'true', case when coalesce(e ->> 'trabada', '') = 'true' then left(coalesce(e ->> 'error', ''), 200) else '' end
  from jsonb_array_elements(p_items) e
  where jsonb_typeof(e) = 'object' and coalesce(e ->> 'uuid', '') ~ '^[A-Za-z0-9_-]{8,64}$'
    and not exists (select 1 from public.pos_offline_entries x where x.uuid = e ->> 'uuid')
  on conflict (uuid) do update set kind = excluded.kind, order_id = excluded.order_id, tmp_ref = excluded.tmp_ref, table_id = excluded.table_id,
                                   label = excluded.label, puente = excluded.puente, reported_at = excluded.reported_at,
                                   made_at = coalesce(excluded.made_at, public.pos_offline_pendiente.made_at), trabada = excluded.trabada, error = excluded.error;
                                   -- (first_seen no cambia: es la primera vez que la base supo de eso)
  select count(*) into n from public.pos_offline_pendiente where puente = pt;
  return n;
end $$;

-- Lo de la laptop que frena esta cuenta ahora: la cuenta misma, la que se abrió sin internet y ya empezó a subir (su «sr-…»),
-- o algo de su mesa (al subirlo, lo de esa mesa va a la cuenta abierta en ella). Por la mesa (31/12, tarde): las cuentas
-- abiertas antes de que la base supiera de eso, siempre; las abiertas después (otros clientes), solo mientras la laptop lo está
-- subiendo (avisó en los últimos 5 minutos y la base no lo rechazó). Lo liberado para esta cuenta («Ya lo revisé») no frena.
create or replace function public.pos_offline_frena(p_order bigint) returns setof public.pos_offline_pendiente
language sql stable security definer set search_path = public as $$
  select p.* from public.pos_orders o
  join public.pos_offline_pendiente p
    on p.order_id = o.id
    or (o.table_id is not null and p.table_id = o.table_id
        and (o.opened_at < p.first_seen or (not p.trabada and p.reported_at > now() - interval '5 minutes')))
    or (p.tmp_ref <> '' and exists (select 1 from public.pos_offline_entries x where x.tmp_ref = p.tmp_ref and x.order_id = o.id))
  where o.id = p_order
    and p.reported_at > now() - interval '12 hours'
    and not exists (select 1 from public.pos_offline_entries e where e.uuid = p.uuid)
    and not exists (select 1 from public.pos_offline_liberacion l where l.order_id = o.id and l.uuid = p.uuid)
$$;

-- ¿Tiene esta cuenta algo que la laptop todavía no subió? Devuelve el aviso para la tablet (o null). p_para: 'cobrar' o
-- 'precuenta'. Lo que la base rechazó (trabado) lo dice claro: la laptop NO pudo subirlo y hay que revisarlo.
create or replace function public.pos_offline_bloqueo(p_order bigint, p_para text default 'cobrar') returns text
language plpgsql stable security definer set search_path = public as $$
declare n int; pago boolean; t record; nt int;
begin
  select count(*), coalesce(bool_or(f.kind = 'pago'), false), count(*) filter (where f.trabada) into n, pago, nt from public.pos_offline_frena(p_order) f;
  if n = 0 then return null; end if;
  if nt > 0 then
    -- Lo trabado primero (y el cobro antes que los platos): qué es, de qué cuenta, a qué hora, y qué dijo la base
    select f.* into t from public.pos_offline_frena(p_order) f where f.trabada order by (f.kind = 'pago') desc, f.first_seen limit 1;
    return 'La laptop NO pudo subir ' || case when t.kind = 'pago' then 'el cobro' else 'platos' end ||
           ' de «' || coalesce(nullif(t.label, ''), 'esta cuenta') || '» ' || case when t.kind = 'pago' then 'hecho' else 'pedidos' end || ' sin internet' ||
           coalesce(' (' || to_char(t.made_at at time zone 'America/Caracas', 'HH24:MI') || ')', '') ||
           ': la base ' || case when t.kind = 'pago' then 'lo' else 'los' end || ' rechazó («' || coalesce(nullif(t.error, ''), 'sin detalle') || '»)' ||
           case when nt > 1 then ' (y ' || (nt - 1) || ' más)' else '' end || '. ' ||
           case when t.kind = 'pago' then 'No cobres esta cuenta hasta revisarlo: '
                when p_para = 'precuenta' then 'La precuenta saldría sin ellos: '
                else 'Si se cobra ahora, quedarían sin cobrar: ' end ||
           'arregla lo que dice ese mensaje (la laptop lo vuelve a intentar sola)' ||
           case when t.kind = 'pago' then '' else ' o anótalos en la cuenta' end ||
           ' y, ya revisado, la cajera toca «Cobrar» y «Ya lo revisé: cobrar igual».';
  end if;
  if pago then
    return 'Esta cuenta ya se cobró sin internet, por la laptop, y la laptop todavía no lo sube: no la cobres otra vez. ' ||
           'Espera a que la laptop termine de subirlo (tiene que estar encendida y con internet).';
  end if;
  return 'Esta cuenta tiene platos pedidos sin internet, por la laptop, que todavía no se suben: ' ||
         case when p_para = 'precuenta' then 'la precuenta saldría sin ellos. ' else 'si se cobra ahora, quedarían sin cobrar. ' end ||
         'Espera a que la laptop termine de subirlos (tiene que estar encendida y con internet).';
end $$;

-- «Ya lo revisé: cobrar igual»: quien puede cobrar (con su PIN, como al cobrar) suelta lo que frena esta cuenta ahora. Queda
-- quién y cuándo (pos_offline_liberacion y pos_log) y se avisa al dueño. Devuelve {liberadas, uuids}.
create or replace function public.pos_offline_liberar(p_emp bigint, p_pin text, p_order bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ids text[]; n int; lineas text[]; lbl text;
begin
  perform public.pos_auth_charge(p_emp, p_pin);
  if current_setting('transaction_read_only') = 'on' then raise exception 'Sin permiso'; end if;
  perform 1 from public.pos_orders where id = p_order for update;
  select coalesce(array_agg(f.uuid order by f.first_seen), '{}'),
         coalesce(array_agg(case when f.kind = 'pago' then 'Cobro' else 'Platos' end || ' de ' || coalesce(nullif(f.label, ''), '—') ||
                            coalesce(' (' || to_char(f.made_at at time zone 'America/Caracas', 'DD/MM HH24:MI') || ')', '') || ': ' ||
                            case when f.trabada then 'la base lo rechazó («' || coalesce(nullif(f.error, ''), 'sin detalle') || '»)' else 'la laptop todavía no lo subía' end
                            order by f.first_seen), '{}')
    into ids, lineas
  from public.pos_offline_frena(p_order) f;
  n := coalesce(array_length(ids, 1), 0);
  if n = 0 then return jsonb_build_object('liberadas', 0, 'uuids', '[]'::jsonb); end if;
  insert into public.pos_offline_liberacion (order_id, uuid, employee_id) select p_order, u, p_emp from unnest(ids) u on conflict do nothing;
  insert into public.pos_log (employee_id, action, order_id, detail)
  values (p_emp, 'liberar_sin_internet', p_order, jsonb_build_object('uuids', to_jsonb(ids), 'que', to_jsonb(lineas)));
  if to_regprocedure('public.pos_alerta(text,text,text[])') is not null then
    lbl := coalesce(public.pos_order_label(p_order), 'Cuenta ' || p_order);
    perform public.pos_alerta('sinred-liberada-' || p_order || '-' || ids[1], 'Se soltó una cuenta que la laptop no había subido: revísala',
      array[lbl || ' · ' || to_char(now() at time zone 'America/Caracas', 'DD/MM HH24:MI'), 'La soltó: ' || coalesce(public.pos_emp_name(p_emp), '—') || ' («Ya lo revisé: cobrar igual»)']
      || lineas);
  end if;
  return jsonb_build_object('liberadas', n, 'uuids', to_jsonb(ids));
end $$;

do $$
begin
  revoke execute on function public.pos_offline_pendientes(jsonb, text) from anon, public;
  grant execute on function public.pos_offline_pendientes(jsonb, text) to authenticated;
  revoke execute on function public.pos_offline_bloqueo(bigint, text) from anon, public, authenticated;
  revoke execute on function public.pos_offline_frena(bigint) from anon, public, authenticated;
  revoke execute on function public.pos_offline_liberar(bigint, text, bigint) from anon, public;
  grant execute on function public.pos_offline_liberar(bigint, text, bigint) to authenticated;
end $$;
