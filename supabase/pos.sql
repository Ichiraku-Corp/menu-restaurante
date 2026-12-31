-- ============================================================================
-- Sistema de ventas (punto de venta) de Ichiraku Ramen.
-- Ejecutar en Supabase → SQL Editor DESPUÉS de supabase/gestion.sql.
-- Se puede ejecutar más de una vez.
--
-- Cuentas:
--   · «sala»: la cuenta compartida de las tablets y la laptop de caja. Cada persona
--     se identifica además con su PIN de 4 dígitos (Gestión → Nómina).
--   · «impresora»: la usa el puente de impresión de la laptop de caja. Solo puede
--     leer la cola de impresión y guardar la tasa del día.
-- Todo pasa por funciones (RPC) que comprueban el dispositivo y el PIN, y dejan
-- registro de quién hizo cada cosa. Las tablas no se pueden tocar directamente.
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- Roles
alter table public.staff drop constraint if exists staff_role_check;
alter table public.staff add constraint staff_role_check
  check (role in ('dueño', 'admin', 'cajero', 'cocina', 'sala', 'impresora'));

alter table public.employees add column if not exists pos_pin_hash text;
-- La versión del PIN que ven las tablets para entrar sin internet (pos_staff): al volver a guardar el mismo PIN en el formato
-- rápido (pos_pin_probar, 5/12) se conserva la de antes; un PIN nuevo (pos_set_pin) la borra y vale la de su hash
alter table public.employees add column if not exists pos_pin_v text;
alter table public.gestion_settings add column if not exists service_pct numeric(5,2) not null default 10
  check (service_pct between 0 and 100);

-- ---------------------------------------------------------------- Tablas
create table if not exists public.pos_rates (
  rate_date  date primary key,
  eur        numeric(14,4) not null check (eur > 0),   -- Bs por 1 euro (tasa BCV)
  source     text not null default 'manual',
  updated_at timestamptz not null default now()
);
-- Dólar BCV (Bs por 1 $), lo trae la laptop junto con el euro: con él pasan a Ref las facturas de compra en bolívares
-- (inventario.sql; decidido por Edgar el 2/12). El resto del sistema sigue con el euro.
alter table public.pos_rates add column if not exists usd numeric(14,4) check (usd is null or (usd > 0 and usd < 1e9));

create table if not exists public.pos_tables (
  id       bigint generated always as identity primary key,
  area     text not null,
  number   int  not null,
  position int  not null default 0,
  active   boolean not null default true,
  unique (area, number)
);
-- Feria: 30 mesas desde el evento del 19/12 (Edgar, 17/12: «10 mesas más de Feria»; eran 20). Las que ya existen no se tocan.
insert into public.pos_tables (area, number, position)
select a.area, n, a.pos * 100 + n
from (values ('Feria', 30, 1), ('Tokio', 8, 2), ('Edo', 5, 3)) as a(area, cnt, pos),
     generate_series(1, a.cnt) n
on conflict (area, number) do nothing;

create table if not exists public.pos_sessions (
  id          bigint generated always as identity primary key,
  opened_at   timestamptz not null default now(),
  opened_by   bigint references public.employees(id) on delete set null,
  opening_usd numeric(12,2) not null default 0,
  opening_bs  numeric(14,2) not null default 0,
  closed_at   timestamptz,
  closed_by   bigint references public.employees(id) on delete set null,
  expected    jsonb,
  counted     jsonb,
  notes       text not null default '',
  status      text not null default 'abierta' check (status in ('abierta', 'cerrada'))
);
create unique index if not exists pos_sessions_one_open on public.pos_sessions ((true)) where status = 'abierta';

create table if not exists public.pos_orders (
  id              bigint generated always as identity primary key,
  kind            text not null default 'mesa' check (kind in ('mesa', 'llevar')),
  table_id        bigint references public.pos_tables(id) on delete set null,
  label           text not null default '',
  status          text not null default 'abierta' check (status in ('abierta', 'cobrada', 'anulada')),
  service_pct     numeric(5,2) not null default 0,
  discount        numeric(12,2) not null default 0 check (discount >= 0),
  discount_reason text not null default '',
  discount_by     bigint references public.employees(id) on delete set null,
  opened_by       bigint references public.employees(id) on delete set null,
  opened_at       timestamptz not null default now(),
  closed_by       bigint references public.employees(id) on delete set null,
  closed_at       timestamptz,
  session_id      bigint references public.pos_sessions(id) on delete set null,
  rate            numeric(14,4),
  void_reason     text not null default ''
);
alter table public.pos_orders drop constraint if exists pos_orders_kind_check;
alter table public.pos_orders add constraint pos_orders_kind_check check (kind in ('mesa', 'llevar', 'delivery'));
alter table public.pos_orders add column if not exists phone        text not null default '';
alter table public.pos_orders add column if not exists address      text not null default '';
alter table public.pos_orders add column if not exists delivery_fee numeric(10,2) not null default 0 check (delivery_fee >= 0);
alter table public.pos_orders add column if not exists precuenta_at timestamptz;
-- La precuenta que quedó vieja porque después se enviaron más platos (la mesa deja de estar en «pidió la cuenta»)
alter table public.pos_orders add column if not exists precuenta_vieja timestamptz;
alter table public.pos_orders add column if not exists day_number   int;   -- número de orden del día (1, 2, 3…)
alter table public.pos_orders add column if not exists customer_id  bigint references public.customers(id) on delete set null;
-- Cuenta dividida por persona: {"n": 4, "units": {"<id del plato>": [1, 3]}} (persona de cada unidad; 0 = sin asignar)
alter table public.pos_orders add column if not exists split        jsonb;
-- Delivery propio (se le paga a la empresa de delivery cada lunes) o pedido que llega por Yummy
alter table public.pos_orders add column if not exists channel      text not null default 'propio' check (channel in ('propio', 'yummy'));
-- Tarjeta de puntos: «Tarjeta entregada» al cobrar = un sello por esta compra (uno por compra de Ref 20 o más)
alter table public.pos_orders add column if not exists sello        boolean not null default false;
-- Premio de las misiones de Shibu (sale a cocina en Ref 0): queda en el cierre aparte y no cuenta como pedido en los
-- totales ni en el ticket promedio
alter table public.pos_orders add column if not exists premio       boolean not null default false;
-- El cliente no quiso dar sus datos (auditoría del 30/11, K9): el motivo que escribió la cajera; el cierre los cuenta
alter table public.pos_orders add column if not exists sin_datos    text not null default '';
-- Mesa que alguien de Caja le pasó a una maid (Edgar, 12/12): sigue contando en sus ventas, pero no da botín ni misiones
alter table public.pos_orders add column if not exists sin_juego    boolean not null default false;
-- Recargo de PayPal (Edgar 14/12, «recargo como venta»): el cliente que paga por PayPal manda 5 % más. Lo que llegó de más queda en la
-- cuenta como recargo: suma a lo vendido y al total, sin servicio ni descuento, y no es un plato (el juego y las misiones no lo cuentan).
alter table public.pos_orders add column if not exists recargo      numeric(14,2) not null default 0;
-- Feria de comida (Edgar, 14/12): el número del 1 al 30 que se le da al cliente para ubicarlo cuando toca buscarlo. Sale en la
-- tablet, en la comanda y en la precuenta. Dos pedidos abiertos no pueden tener el mismo número.
alter table public.pos_orders add column if not exists feria_num    smallint check (feria_num between 1 and 30);
create unique index if not exists pos_orders_feria_num_abierta on public.pos_orders (feria_num) where status = 'abierta' and feria_num is not null;
update public.pos_orders set channel = 'yummy' where kind = 'delivery' and channel = 'propio' and label ilike '%yummy%';
create unique index if not exists pos_orders_one_open_per_table on public.pos_orders (table_id)
  where status = 'abierta' and table_id is not null;
create index if not exists pos_orders_closed_at on public.pos_orders (closed_at);

create table if not exists public.pos_items (
  id          bigint generated always as identity primary key,
  order_id    bigint not null references public.pos_orders(id) on delete cascade,
  dish_id     bigint references public.dishes(id) on delete set null,
  name        text not null,
  variant     text not null default '',
  option      text not null default '',
  notes       text not null default '',
  qty         numeric(8,2) not null check (qty > 0),
  unit_price  numeric(10,2) not null check (unit_price >= 0),
  status      text not null default 'pendiente' check (status in ('pendiente', 'enviado', 'anulado')),
  created_by  bigint references public.employees(id) on delete set null,
  created_at  timestamptz not null default now(),
  sent_at     timestamptz,
  void_reason text not null default '',
  voided_by   bigint references public.employees(id) on delete set null,
  voided_at   timestamptz
);
create index if not exists pos_items_order on public.pos_items (order_id);

-- Métodos: en divisas (cuentan 1 a 1 con el precio Ref) o en bolívares (a la tasa del día).
create table if not exists public.pos_payments (
  id         bigint generated always as identity primary key,
  order_id   bigint not null references public.pos_orders(id) on delete cascade,
  method     text not null check (method in ('efectivo_usd', 'zelle', 'binance', 'paypal',
                                             'efectivo_bs', 'pago_movil', 'punto_debito', 'punto_credito')),
  currency   text not null check (currency in ('REF', 'BS')),
  amount     numeric(14,2) not null,          -- en su moneda; negativo = vuelto entregado
  amount_ref numeric(12,2) not null,
  rate       numeric(14,4),
  reference  text not null default '',
  created_by bigint references public.employees(id) on delete set null,
  created_at timestamptz not null default now(),
  session_id bigint references public.pos_sessions(id) on delete set null
);
create index if not exists pos_payments_session on public.pos_payments (session_id);
create index if not exists pos_payments_order on public.pos_payments (order_id);
create index if not exists pos_payments_created on public.pos_payments (created_at);
create index if not exists pos_orders_open on public.pos_orders (opened_at) where status = 'abierta';
alter table public.pos_payments add column if not exists person smallint;   -- persona que pagó (cuenta dividida)
alter table public.pos_payments add column if not exists device text not null default '';   -- equipo desde el que se cobró
alter table public.pos_payments add column if not exists alert_seen boolean not null default false;  -- aviso «cobro fuera de caja» visto

-- Cuentas pendientes del personal: consumos «a cuenta» (método 'cuenta') y abonos en caja (pagos sin pedido).
-- Saldo = suma de amount_ref de los movimientos (+ consumo, − abono o descuento). Tope por persona.
alter table public.employees add column if not exists tab_limit numeric(10,2) not null default 100;
create table if not exists public.pos_tab_moves (
  id          bigint generated always as identity primary key,
  employee_id bigint not null references public.employees(id) on delete cascade,
  kind        text not null check (kind in ('saldo_inicial', 'consumo', 'abono', 'descuento_bono', 'descuento_nomina', 'ajuste')),
  amount_ref  numeric(12,2) not null,
  order_id    bigint references public.pos_orders(id) on delete set null,
  payment_id  bigint,
  month       date,                       -- liquidación de servicio a la que pertenece (descuentos)
  note        text not null default '',
  created_by  text not null default '',
  created_at  timestamptz not null default now()
);
create index if not exists pos_tab_moves_emp on public.pos_tab_moves (employee_id);
alter table public.pos_tab_moves enable row level security;
alter table public.pos_payments alter column order_id drop not null;
alter table public.pos_payments add column if not exists tab_employee_id bigint references public.employees(id) on delete set null;
alter table public.pos_payments add column if not exists is_tip boolean not null default false;   -- propina (no cuenta para la cuenta del pedido)
alter table public.pos_payments drop constraint if exists pos_payments_method_check;
-- Punto jurídico y punto natural (Edgar, 12/12): uno por cada punto de venta, cada uno con su cierre de lote. Punto débito y
-- crédito quedan para lo ya cobrado.
alter table public.pos_payments add constraint pos_payments_method_check check (method in ('efectivo_usd', 'zelle', 'binance', 'paypal',
  'efectivo_bs', 'pago_movil', 'punto_juridico', 'punto_natural', 'punto_debito', 'punto_credito', 'cuenta', 'yummy'));
alter table public.employees add column if not exists pos_can_charge boolean not null default false; -- puede cobrar, descontar, anular y manejar caja
-- Rol fijo en el juego (Edgar, 12/12; Gestión › Equipo): 'maid' (misiones de maid), 'caja' (misiones de caja) o 'ninguno'
-- (sin misiones ni juego). Vacío = como antes: lo dice el cargo (mis_juega y mis_grupo, misiones.sql).
alter table public.employees add column if not exists rol_juego text;
alter table public.employees drop constraint if exists employees_rol_juego_check;
alter table public.employees add constraint employees_rol_juego_check check (rol_juego in ('maid', 'caja', 'ninguno'));

-- Pagos recibidos que el puente lee de Binance / PayPal (y luego Banesco) para verificar los cobros.
create table if not exists public.pos_incoming (
  id          bigint generated always as identity primary key,
  source      text not null check (source in ('binance', 'paypal', 'banesco')),
  tx_id       text not null,
  amount      numeric(14,2) not null,
  currency    text not null default '',
  payer       text not null default '',
  note        text not null default '',
  received_at timestamptz not null,
  created_at  timestamptz not null default now(),
  payment_id  bigint references public.pos_payments(id) on delete set null,
  unique (source, tx_id)
);
alter table public.pos_incoming enable row level security;
alter table public.pos_payments add column if not exists incoming_id bigint references public.pos_incoming(id) on delete set null;
-- Una transferencia recibida comprueba un solo cobro (auditoría del 17/12, para el evento): con dos cajas cobrando a la vez,
-- la misma transferencia de Binance o PayPal podía quedar como prueba de dos cobros distintos
create unique index if not exists pos_payments_incoming_unico on public.pos_payments (incoming_id) where incoming_id is not null;
-- Pagos recibidos que no son del restaurante (llegan a la misma cuenta): no se muestran ni se usan.
alter table public.pos_incoming add column if not exists ignored boolean not null default false;
alter table public.pos_incoming add column if not exists ignored_by text not null default '';
-- Comprobación de pagos anotados a mano (Binance/PayPal): 'auto' cuando aparece el pago real, 'manual' si caja lo confirma.
alter table public.pos_payments add column if not exists verified_at timestamptz;
alter table public.pos_payments add column if not exists verified_how text not null default '';
-- Salida de caja (dinero que sale del cajón: pago a motorizados, compras, adelantos): pago negativo sin pedido. Una salida con
-- tab_employee_id es un adelanto de sueldo a esa persona (auditoría del 3/12, D9): queda en su cuenta y no es un gasto.
alter table public.pos_payments add column if not exists cash_out_reason text not null default '';
-- Salida anulada (auditoría del 30/11, K8): deja de contar (monto en 0) y aquí queda lo que era, quién la anuló, cuándo y por qué
alter table public.pos_payments add column if not exists anulada jsonb;

create table if not exists public.pos_print_jobs (
  id         bigint generated always as identity primary key,
  printer    text not null check (printer in ('cocina', 'caja', 'edo')),
  body       text not null,
  status     text not null default 'pendiente' check (status in ('pendiente', 'impreso', 'error')),
  attempts   int  not null default 0,
  error      text not null default '',
  created_at timestamptz not null default now(),
  printed_at timestamptz
);
alter table public.pos_print_jobs drop constraint if exists pos_print_jobs_printer_check;
alter table public.pos_print_jobs add constraint pos_print_jobs_printer_check check (printer in ('cocina', 'caja', 'edo'));
create index if not exists pos_print_jobs_pending on public.pos_print_jobs (id) where status <> 'impreso';

create table if not exists public.pos_log (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  employee_id bigint references public.employees(id) on delete set null,
  action      text not null,
  order_id    bigint,
  detail      jsonb not null default '{}'::jsonb
);

-- Solo lectura para dueño/admin (con 2FA); el resto pasa por las funciones.
do $$
declare t text;
begin
  foreach t in array array['pos_rates', 'pos_tables', 'pos_sessions', 'pos_orders', 'pos_items',
                           'pos_payments', 'pos_print_jobs', 'pos_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "manage %1$s" on public.%1$I', t);
    execute format('create policy "manage %1$s" on public.%1$I for select to authenticated using (public.can_manage())', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;
drop policy if exists "manage pos_tables write" on public.pos_tables;
create policy "manage pos_tables write" on public.pos_tables for all to authenticated
  using (public.can_manage()) with check (public.can_manage());

-- ---------------------------------------------------------------- Ayudas
-- Tablets y caja. El dueño o un administrador también, pero solo con la verificación en dos pasos (revisión del 25/11):
-- con solo su contraseña ya no pasa por tablet (leía clientes, cierres y tickets).
create or replace function public.pos_is_device() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.staff_role(), '') in ('sala', 'cajero') or public.can_manage()
$$;

-- Comprueba dispositivo + PIN; devuelve el id del empleado o lanza un error.
-- Freno a los PIN equivocados en las funciones de la caja (alguien probando PIN contra la base, sin pasar por la pantalla).
-- La pantalla ya frena sola (pos_pin_login y pos_check_pin anotan cada error); aquí el error termina en una excepción
-- que deshace todo, así que se cuenta con secuencias, que no se deshacen: 30 PIN equivocados en un minuto → durante ese
-- minuto, un PIN equivocado dice que esperen. El PIN correcto entra igual (evento del 19/12: antes eran 10 y frenaban
-- también a quien escribía bien su PIN, con todas las cajas cobrando). Contra quien adivina PIN frena el tope por
-- persona (pos_pin_probar). ichiraku.pin_freno cambia el tope (solo la base de pruebas lo cambia).
create sequence if not exists public.pos_pin_fallos_seq;
create sequence if not exists public.pos_pin_ventana_seq;
revoke all on sequence public.pos_pin_fallos_seq, public.pos_pin_ventana_seq from anon, authenticated, public;
create or replace function public.pos_pin_frenado() returns boolean
language sql stable security definer set search_path = public as $$
  select (select case when is_called then last_value else 0 end from public.pos_pin_fallos_seq)
           >= coalesce(nullif(current_setting('ichiraku.pin_freno', true), ''), '30')::int
     and extract(epoch from clock_timestamp()) - (select last_value from public.pos_pin_ventana_seq) < 60
$$;
create or replace function public.pos_pin_fallo() returns void
language plpgsql volatile security definer set search_path = public as $$
declare t bigint := extract(epoch from clock_timestamp())::bigint;
begin
  if t - (select last_value from public.pos_pin_ventana_seq) >= 60 then
    perform setval('public.pos_pin_ventana_seq', t);
    perform setval('public.pos_pin_fallos_seq', 1, true);
  else
    perform nextval('public.pos_pin_fallos_seq');
  end if;
exception when others then null;  -- en una consulta de solo lectura no se puede contar: no pasa nada
end $$;
revoke execute on function public.pos_pin_frenado(), public.pos_pin_fallo() from anon, public, authenticated;

-- Tope por persona que no se borra solo (revisión del 25/11). El freno de arriba es de todas las tablets y se levanta
-- solo al minuto. Además, cada persona lleva la cuenta de sus PIN equivocados SEGUIDOS en secuencias suyas (que tampoco
-- se deshacen con el error): al décimo error seguido queda bloqueada 15 minutos y, mientras no acierte, después solo
-- puede probar un PIN cada 15 minutos. Vuelve a cero al acertar o cuando el dueño le pone un PIN nuevo. Repetir el mismo
-- PIN equivocado de la vez anterior no cuenta: no le dice nada nuevo a quien prueba PIN, y así una tablet que se quedó con
-- el PIN viejo y sigue llamando sola no bloquea a la persona. ichiraku.pin_tope cambia el tope de 10 (la base de pruebas lo sube).
create or replace function public.pos_pin_contador(p_emp bigint) returns void
language plpgsql volatile security definer set search_path = public as $$
declare s text;
begin
  if p_emp is null then return; end if;
  foreach s in array array['pos_pin_seguidos_' || p_emp, 'pos_pin_espera_' || p_emp, 'pos_pin_ultimo_' || p_emp] loop
    if to_regclass('public.' || s) is null then execute format('create sequence public.%I', s); end if;
    execute format('revoke all on sequence public.%I from anon, authenticated, public', s);
  end loop;
end $$;

-- Revisa el PIN de una persona contando el intento: 'ok', 'mal' o 'bloqueada' (entonces ni se mira el PIN).
create or replace function public.pos_pin_probar(p_emp bigint, p_pin text) returns text
language plpgsql volatile security definer set search_path = public, extensions as $$
declare n regclass; t regclass; u regclass;
  tope int := coalesce(nullif(current_setting('ichiraku.pin_tope', true), ''), '10')::int;
  ahora bigint := extract(epoch from clock_timestamp())::bigint; a bigint := 0; ok boolean; h text; k bigint;
begin
  -- Quien tiene PIN pero todavía no tiene contador (no se corrió el bloque de abajo): se le crea aquí. Solo a personas
  -- con PIN, para que nadie llene la base de secuencias probando ids.
  if to_regclass('public.pos_pin_ultimo_' || p_emp) is null and exists (select 1 from public.employees where id = p_emp and pos_pin_hash is not null) then
    begin perform public.pos_pin_contador(p_emp); exception when others then null; end;
  end if;
  -- El PIN probado como número, atado al PIN vigente: si el dueño se lo cambia (o la persona está inactiva) no coincide
  select e.pos_pin_hash into h from public.employees e where e.id = p_emp and e.active;
  k := case when h is not null and coalesce(p_pin, '') ~ '^[0-9]{4}$' then p_pin::int + 1 + 10001::bigint * (hashtext(h) & 1048575) end;
  n := to_regclass('public.pos_pin_seguidos_' || p_emp); t := to_regclass('public.pos_pin_espera_' || p_emp);
  u := to_regclass('public.pos_pin_ultimo_' || p_emp);
  if n is null or t is null or u is null then n := null; end if;
  if n is not null and k = coalesce(pg_sequence_last_value(u), 0) then return 'mal'; end if;   -- el mismo PIN equivocado otra vez
  if n is not null then
    a := nextval(n);                                        -- intentos seguidos sin acertar, contando este
    if a > tope then
      if ahora < coalesce(pg_sequence_last_value(t), 0) then return 'bloqueada'; end if;
      perform setval(t, ahora + 900);                       -- pasó la espera: prueba este y el siguiente en 15 minutos
    end if;
  end if;
  select exists (select 1 from public.employees e where e.id = p_emp and e.active and e.pos_pin_hash is not null
                 and e.pos_pin_hash = extensions.crypt(coalesce(p_pin, ''), e.pos_pin_hash)) into ok;
  -- El PIN en el formato rápido (bcrypt costo 4; 5/12): cada llamada de las tablets revisa el PIN y con costo 8 eran ~20 ms de
  -- servidor cada vez (el freno de un PIN de 4 cifras son los topes de intentos, no el costo). Al acertar se vuelve a guardar el
  -- mismo PIN, sin esperar si otra llamada tiene a esa persona y sin anotarlo como «PIN cambiado» en la auditoría.
  if ok and h !~ '^\$2[abxy]?\$04\$' then
    perform 1 from public.employees where id = p_emp and pos_pin_hash = h for no key update skip locked;
    if found then
      perform set_config('ichiraku.pin_rehash', '1', true);
      -- (la versión que ven las tablets no cambia: su copia para entrar sin internet sigue valiendo)
      update public.employees set pos_pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf', 4)), pos_pin_v = coalesce(pos_pin_v, left(md5(h), 8))
       where id = p_emp and pos_pin_hash = h;
      perform set_config('ichiraku.pin_rehash', '', true);
    end if;
  end if;
  if n is not null then
    if ok then perform setval(n, 1, false), setval(u, 1, false);   -- acertó: vuelve a cero
    else
      if k is not null then perform setval(u, k); end if;
      if a = tope then perform setval(t, ahora + 900); end if;      -- el décimo error seguido: 15 minutos de espera
    end if;
  end if;
  return case when ok then 'ok' else 'mal' end;
end $$;
revoke execute on function public.pos_pin_contador(bigint), public.pos_pin_probar(bigint, text) from anon, public, authenticated;
do $$
declare e bigint;
begin
  for e in select id from public.employees where pos_pin_hash is not null loop perform public.pos_pin_contador(e); end loop;
end $$;

-- «volatile» (revisión del 25/11): llamada sola, una función «stable» corre en modo de solo lectura y el freno de PIN no
-- podía anotar los intentos fallidos.
-- Por GET (o por POST a una función «stable») PostgREST abre la transacción en solo lectura: ahí un PIN equivocado no se
-- puede anotar y se podían probar los 10.000 sin freno. Sin poder anotar el intento, no se revisa el PIN.
-- El PIN correcto siempre pasa (auditoría del 17/12, para el evento del 19/12): antes, 5 errores de la persona en la
-- pantalla (aunque fueran de otra que tocó su nombre) o 10 de cualquiera en un minuto dejaban afuera también a la cajera
-- que ya estaba cobrando con su PIN. Solo la frena el tope por persona: 10 PIN distintos equivocados SEGUIDOS (protege
-- contra quien adivina; ahí ni el correcto entra hasta 15 minutos después o hasta que el dueño le ponga un PIN nuevo).
create or replace function public.pos_auth(p_emp bigint, p_pin text) returns bigint
language plpgsql volatile security definer set search_path = public, extensions as $$
declare r text;
begin
  if current_setting('transaction_read_only') = 'on' then raise exception 'El PIN no se revisa en una consulta de solo lectura'; end if;
  if not public.pos_is_device() then raise exception 'Este dispositivo no está autorizado'; end if;
  r := public.pos_pin_probar(p_emp, p_pin);
  if r = 'ok' then return p_emp; end if;
  if r = 'bloqueada' then raise exception 'Demasiados PIN equivocados seguidos: espera 15 minutos o pide al dueño un PIN nuevo.'; end if;
  if public.pos_pin_frenado() then raise exception 'Demasiados PIN equivocados en las tablets: espera un minuto y vuelve a entrar.'; end if;
  perform public.pos_pin_fallo();
  raise exception 'PIN incorrecto. Vuelve a entrar.';
end $$;

-- Solo quien tenga «puede cobrar» (Gestión → Personal) cobra, descuenta, anula pedidos y abre/cierra caja.
create or replace function public.pos_auth_charge(p_emp bigint, p_pin text) returns bigint
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public.pos_auth(p_emp, p_pin);
  if not exists (select 1 from public.employees where id = p_emp and pos_can_charge) then
    raise exception 'No tienes permiso para cobrar. Pídele a una cajera autorizada.';
  end if;
  return p_emp;
end $$;

create or replace function public.pos_tab_balance(p_emp bigint) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount_ref), 0) from public.pos_tab_moves where employee_id = p_emp
$$;
-- Lo que cuenta para el tope de «A cuenta» (Edgar, 5/12: «el tope cuenta solo las comidas»): su deuda sin los adelantos de
-- sueldo que todavía no se le descontaron. Se recorre su cuenta en orden:
-- · lo que abona en caja baja primero sus comidas (abonar siempre le libera el tope) y lo que sobre, sus adelantos;
-- · la devolución de una comida a cuenta (ajuste con su pedido) baja sus comidas;
-- · lo que se le descuenta del bono del servicio o de la quincena (o un ajuste) cubre primero sus adelantos;
-- · lo que «no alcanzó» en una quincena vuelve primero a los adelantos que esa misma quincena le había descontado.
-- Lo anulado no cuenta, ni su anulación. Siempre: comidas + adelantos pendientes = lo que debe (pos_tab_balance).
create or replace function public.pos_tab_comidas(p_emp bigint) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare m record; adel numeric := 0; resto numeric := 0; desc_adel numeric := 0; desc_q date; q date; c numeric; a numeric;
begin
  for m in select kind, amount_ref, order_id, coalesce(period, public.nom_q0((created_at at time zone 'America/Caracas')::date)) as q
           from public.pos_tab_moves
           where employee_id = p_emp and voided_at is null and kind <> 'anulacion' order by created_at, id loop
    if m.kind = 'adelanto' then adel := adel + m.amount_ref;
    elsif m.kind = 'no_alcanzo' then   -- (solo lo que descontó de adelantos esa misma quincena)
      c := case when m.q is not distinct from desc_q then least(desc_adel, m.amount_ref) else 0 end;
      desc_adel := desc_adel - c; adel := adel + c; resto := resto + m.amount_ref - c;
    elsif m.amount_ref < 0 and m.kind = 'ajuste' and m.order_id is not null then
      resto := resto + m.amount_ref;
    elsif m.amount_ref < 0 and m.kind = 'abono' then
      a := -m.amount_ref;
      c := least(greatest(resto, 0), a); resto := resto - c; a := a - c;
      c := least(adel, a); adel := adel - c; a := a - c;
      resto := resto - a;
    elsif m.amount_ref < 0 then
      c := least(adel, -m.amount_ref); adel := adel - c; resto := resto + m.amount_ref + c;
      if m.kind = 'descuento_nomina' then
        if m.q is distinct from desc_q then desc_q := m.q; desc_adel := 0; end if;
        desc_adel := desc_adel + c;
      end if;
    else resto := resto + m.amount_ref;
    end if;
  end loop;
  return resto;
end $$;

-- ¿Es un equipo de caja? «Caja» (la laptop) y «Caja 2», «Caja 3»… («Caja 1» también) (Edgar, 12/12: una 2.ª PC de caja cobra en la misma caja
-- abierta, con un solo cierre). Lo que cobran no es «cobro fuera de caja».
create or replace function public.pos_es_caja(p_nombre text) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(trim(p_nombre), '') ~* '^caja( [1-9])?$' $$;
revoke execute on function public.pos_es_caja(text) from anon, public, authenticated;

create or replace function public.pos_emp_name(p_emp bigint) returns text
language sql stable security definer set search_path = public as $$
  select case when position('·' in e.job_title) > 0 then trim(split_part(e.job_title, '·', 2))
              else split_part(trim(e.name), ' ', 1) end
  from public.employees e where e.id = p_emp
$$;

create or replace function public.pos_rate() returns numeric
language sql stable security definer set search_path = public as $$
  select eur from public.pos_rates where rate_date <= (now() at time zone 'America/Caracas')::date
  order by rate_date desc limit 1
$$;

-- La carta pública muestra el precio en bolívares: solo la tasa del día, nada más (también para el público)
create or replace function public.menu_tasa() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('rate', r.eur, 'date', r.rate_date) from public.pos_rates r
  where r.rate_date <= (now() at time zone 'America/Caracas')::date order by r.rate_date desc limit 1
$$;
revoke execute on function public.menu_tasa() from public;
grant execute on function public.menu_tasa() to anon, authenticated;

-- La tasa vigente es la del último día hábil del BCV (auditoría del 30/11, K11): el sábado, el domingo y los feriados vale la
-- del último día hábil, y solo se avisa («es de otro día») si falta la de un día hábil. Un día de semana sin tasa es feriado
-- para el BCV si ya hay una tasa de un día posterior: el BCV publica cada tarde la del próximo día hábil y se salta los feriados.
-- p_hoy: para las pruebas (por defecto, hoy en Caracas).
create or replace function public.pos_rate_vieja(p_hoy date default null) returns boolean
language sql stable set search_path = public as $$
  with h as (select coalesce(p_hoy, (now() at time zone 'America/Caracas')::date) d),
  u as (select max(r.rate_date) f from public.pos_rates r, h where r.rate_date <= h.d)
  select u.f is not null
     and not exists (select 1 from public.pos_rates r, h where r.rate_date > h.d)
     and exists (select 1 from generate_series(u.f + 1, h.d, interval '1 day') g where extract(isodow from g) < 6)
  from u, h
$$;

-- Día del turno (auditoría del 30/11, K4): el de Caracas, pero lo que pasa antes de las 6 a. m. cuenta para el día anterior (un
-- turno que cierra pasada la medianoche sigue siendo de su día).
create or replace function public.pos_dia_turno(t timestamptz) returns date
language sql stable set search_path = public as $$ select ((t at time zone 'America/Caracas') - interval '6 hours')::date $$;
-- Desde cuándo va el día del turno d (6 a. m. de Caracas): lo del día del turno d está entre pos_turno_desde(d) y
-- pos_turno_desde(d + 1). Con esta misma regla cuentan los días Gestión › Ventas, la meta, los indicadores, el servicio del mes, el
-- resumen semanal, el Excel del contador y los Tops (auditoría del 3/12, D6, decidido por Edgar): lo vendido después de
-- medianoche es del día de su turno, como en el cierre.
create or replace function public.pos_turno_desde(d date) returns timestamptz
language sql stable set search_path = public as $$ select (d + time '06:00') at time zone 'America/Caracas' $$;
-- La caja abierta es de un turno anterior: se abrió otro día de turno y hace más de 6 horas (una caja que se abrió a las 5:50
-- no pasa a ser «de ayer» a las 6:00).
create or replace function public.pos_caja_vieja(p_opened timestamptz) returns boolean
language sql stable set search_path = public as $$
  select p_opened is not null and public.pos_dia_turno(p_opened) < public.pos_dia_turno(now()) and p_opened < now() - interval '6 hours'
$$;
-- Pedidos abiertos que traban el cierre del turno p_session (y «Revisar y enviar», K3): los que tienen platos o pagos. Si la caja
-- es de un turno anterior (K4), los que se abrieron en el turno de hoy sin pagos en ese turno no la traban: se cobran en la caja de hoy.
create or replace function public.pos_abiertos_turno(p_session bigint) returns int
language sql stable set search_path = public as $$
  select count(*)::int from public.pos_orders o, public.pos_sessions s
  where s.id = p_session and o.status = 'abierta'
    and (exists (select 1 from public.pos_items i where i.order_id = o.id) or exists (select 1 from public.pos_payments p where p.order_id = o.id))
    and not (public.pos_caja_vieja(s.opened_at) and public.pos_dia_turno(o.opened_at) > public.pos_dia_turno(s.opened_at)
             and not exists (select 1 from public.pos_payments p where p.order_id = o.id and p.session_id = s.id))
$$;
revoke execute on function public.pos_rate_vieja(date), public.pos_dia_turno(timestamptz), public.pos_turno_desde(date), public.pos_caja_vieja(timestamptz),
  public.pos_abiertos_turno(bigint) from anon, public, authenticated;

create or replace function public.pos_money(x numeric) returns text
language sql immutable as $$ select to_char(coalesce(x, 0), 'FM999G999G990D00') $$;

-- Un número de verdad y de tamaño razonable: abs(NaN) e infinito nunca son menores que el máximo.
create or replace function public.pos_num_ok(x numeric, maximo numeric default 1e9) returns boolean
language sql immutable set search_path = public as $$ select x is not null and abs(x) < maximo $$;

create or replace function public.pos_order_label(p_order bigint) returns text
language sql stable security definer set search_path = public as $$
  select case when o.kind = 'mesa' then coalesce(t.area || ' ' || t.number, 'Mesa')
              when o.kind = 'delivery' and o.channel = 'yummy' and o.label ~ '^[0-9]+$' then 'Yummy ' || o.label   -- 12/12: se numera solo
              when o.kind = 'delivery' then case when o.channel = 'yummy' then 'Yummy' else 'Delivery' end || case when o.label <> '' then ': ' || o.label else '' end
              else 'Para llevar' || case when o.label <> '' then ': ' || o.label else '' end end
  from public.pos_orders o left join public.pos_tables t on t.id = o.table_id where o.id = p_order
$$;

-- subtotal (con IVA) · descuento · servicio · delivery · total · pagado
drop function if exists public.pos_totals(bigint);
create or replace function public.pos_totals(p_order bigint)
returns table (subtotal numeric, discount numeric, service numeric, delivery numeric, total numeric, paid numeric)
language sql stable security definer set search_path = public as $$
  with s as (
    select coalesce(sum(i.qty * i.unit_price) filter (where i.status <> 'anulado'), 0) as sub, o.discount, o.service_pct, o.delivery_fee, o.recargo
    from public.pos_orders o left join public.pos_items i on i.order_id = o.id
    where o.id = p_order group by o.id
  ), b as (select sub, least(discount, sub) as disc, service_pct, delivery_fee, coalesce(recargo, 0) as rec from s)
  -- El recargo de PayPal (Edgar 14/12) es venta: va en el subtotal y en el total, pero no lleva servicio ni descuento
  select round(sub, 2) + round(rec, 2), round(disc, 2), round((sub - disc) * service_pct / 100, 2), round(delivery_fee, 2),
         round(sub - disc, 2) + round((sub - disc) * service_pct / 100, 2) + round(delivery_fee, 2) + round(rec, 2),
         coalesce((select sum(amount_ref) from public.pos_payments where order_id = p_order and not is_tip), 0) from b
$$;

-- Nombre de cada persona en una cuenta dividida (el color es el mismo de la pantalla)
create or replace function public.pos_person_name(p int) returns text
language sql immutable as $$
  select case when p between 1 and 8
    then 'Persona ' || p || ' - ' || (array['Azul', 'Rojo', 'Verde', 'Naranja', 'Morado', 'Rosado', 'Turquesa', 'Amarillo'])[p]
    else 'Sin asignar' end
$$;

-- Unidades de cada plato con su persona (2 Gyozas = 2 unidades que pueden ser de personas distintas)
create or replace function public.pos_split_units(p_order bigint)
returns table (item_id bigint, unit int, person int, name text, variant text, price numeric)
language sql stable security definer set search_path = public as $$
  select i.id, k, coalesce((o.split -> 'units' -> i.id::text ->> (k - 1))::int, 0),
         i.name, i.variant, round(i.unit_price * least(1, i.qty - (k - 1)), 2)
  from public.pos_orders o join public.pos_items i on i.order_id = o.id and i.status <> 'anulado'
  cross join lateral generate_series(1, ceil(i.qty)::int) k
  where o.id = p_order
$$;

-- Cuánto le toca a cada persona: sus platos + su parte del descuento y del servicio (proporcional)
-- + delivery en partes iguales. Los céntimos de redondeo los absorbe la última persona.
create or replace function public.pos_split(p_order bigint)
returns table (person int, subtotal numeric, discount numeric, service numeric, delivery numeric, total numeric, paid numeric)
language plpgsql stable security definer set search_path = public as $$
declare o record; t record; n int; r record; acc numeric := 0; lastp int;
begin
  select * into o from public.pos_orders where id = p_order;
  n := coalesce((o.split ->> 'n')::int, 0);
  if n < 2 then return; end if;
  select * into t from public.pos_totals(p_order);
  select max(u.person) into lastp from public.pos_split_units(p_order) u where u.person > 0;
  for r in
    select g.p, coalesce(sum(u.price), 0) as sub
    from (select generate_series(1, n) p union select 0 where exists (select 1 from public.pos_split_units(p_order) x where x.person = 0)) g
    left join public.pos_split_units(p_order) u on u.person = g.p
    group by g.p order by case when g.p = 0 then 99 else g.p end
  loop
    person := r.p; subtotal := round(r.sub, 2);
    discount := case when t.subtotal - o.recargo > 0 then round(t.discount * r.sub / (t.subtotal - o.recargo), 2) else 0 end;  -- sin el recargo de PayPal
    service := round((subtotal - discount) * o.service_pct / 100, 2);
    delivery := case when r.p > 0 then round(t.delivery / n, 2) else 0 end;
    total := subtotal - discount + service + delivery;
    if r.p = lastp and r.p > 0 and not exists (select 1 from public.pos_split_units(p_order) x where x.person = 0) then
      total := t.total - acc;  -- cuadra los céntimos
    end if;
    acc := acc + total;
    paid := coalesce((select sum(amount_ref) from public.pos_payments where order_id = p_order and pos_payments.person = r.p and not is_tip), 0);
    return next;
  end loop;
end $$;

create or replace function public.pos_print(p_printer text, p_body text) returns void
language sql security definer set search_path = public as $$
  insert into public.pos_print_jobs (printer, body) values (p_printer, p_body)
$$;

create or replace function public.pos_now_txt() returns text
language sql stable as $$ select to_char(now() at time zone 'America/Caracas', 'DD/MM/YYYY HH24:MI') $$;

-- El ancho tiene tope (revisión del 25/11): con un ancho de 200 millones, repeat() armaba 200 MB. Los tickets usan 24 a 48.
create or replace function public.pos_line(l text, r text, w int default 48) returns text
language sql immutable as $$
  select case when length(l) + length(r) + 1 > a.w then left(l, greatest(a.w - length(r) - 1, 1)) else l end
         || repeat(' ', greatest(a.w - least(length(l), greatest(a.w - length(r) - 1, 1)) - length(r), 1)) || r
  from (select least(greatest(coalesce(w, 48), 1), 200) as w) a
$$;

-- Siguiente número de orden del día de turno (desde las 6 a. m. de Caracas, como el cierre y los reportes; D6): pasada la
-- medianoche sigue la numeración de la noche en vez de volver a 1 (pendientes del 5/12: un pedido de las 00:05 salía
-- «ORDEN #1» y en la pantalla de pedidos listos podía cruzarse con otro de la misma noche).
create or replace function public.pos_next_number() returns int
language plpgsql volatile security definer set search_path = public as $$
declare d date := public.pos_dia_turno(now());
begin
  -- Dos pedidos abiertos a la vez no se llevan el mismo número (es el que el cliente busca en la pantalla de pedidos listos)
  perform pg_advisory_xact_lock(hashtext('pos_next_number'));
  return (select coalesce(max(day_number), 0) + 1 from public.pos_orders
          where opened_at >= public.pos_turno_desde(d) and opened_at < public.pos_turno_desde(d + 1));
end $$;

-- ---------------------------------------------------------------- Mejores vendedores (incentivos)
-- Toda la mesa cuenta para quien la abrió (Edgar, 3/12; antes cada plato contaba para quien lo anotó en la tablet);
-- solo pedidos cobrados y sin anulaciones.
-- Ventas en Ref con IVA, sin el 10 % de servicio.
-- Tops de ventas (día, semana y mes en la tablet, el cierre y el resumen semanal): solo el personal activo. Días del turno (D6).
-- Lo vendido por cada mesera con la misma regla de «Mis ventas» y las misiones (mis_items_rango; Edgar, 5/12): toda la mesa
-- cuenta para quien la abrió, sin las comidas del personal («a cuenta»), Yummy, premios ni cortesías, y con el descuento
-- repartido; por día de turno. Quien ya no trabaja no sale en los Tops (dueño, 28/11). Todas en un solo recorrido
-- (mis_items_rango_todos): antes era uno por persona, 14 por Top (colapso del 16/12). Con ventas y platos iguales, primero
-- la de menor id, para que el orden no cambie entre una llamada y otra. (plpgsql: mis_items_rango_todos está en
-- misiones.sql, que se instala después)
create or replace function public.pos_ranking(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', public.pos_emp_name(x.id), 'sales', x.sales, 'items', x.items, 'orders', x.orders)
                          order by x.sales desc, x.items desc, x.id), '[]'::jsonb)
          from (select e.id, round(sum(m.monto), 2) sales, sum(m.qty) items, count(distinct m.order_id) orders
                from public.mis_items_rango_todos(p_from, p_to) m join public.employees e on e.id = m.emp
                where e.active
                group by e.id) x);
end $$;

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

-- Extras (proteína, huevo, maíz…): son platos de una categoría marcada «es_extra» (no salen en la carta: solo-caja).
-- Los platos de las categorías «con_extras» (Ramen, Especiales) los ofrecen en su ventanita. Cada extra va en su
-- propia línea (con su precio, receta y costo) colgada del plato que lo lleva: pos_items.extra_de.
alter table public.categories add column if not exists es_extra boolean not null default false;
alter table public.categories add column if not exists con_extras boolean not null default false;
alter table public.pos_items add column if not exists extra_de bigint references public.pos_items(id) on delete set null;
create index if not exists pos_items_extra_de on public.pos_items (extra_de) where extra_de is not null;

-- Los platos más pedidos de los últimos días (para la fila «Lo más pedido» al tomar el pedido). Los extras no cuentan.
create or replace function public.pos_top_dishes(p_days int default 30) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.pos_is_device() then coalesce((select jsonb_agg(x.dish_id order by x.q desc) from (
    select i.dish_id, sum(i.qty) q from public.pos_items i
    where i.status <> 'anulado' and i.dish_id is not null and i.extra_de is null and i.created_at > now() - make_interval(days => greatest(coalesce(p_days, 30), 1))
      and not exists (select 1 from public.dishes dd join public.categories cc on cc.id = dd.category_id where dd.id = i.dish_id and cc.es_extra)
    group by 1 order by 2 desc limit 12) x), '[]'::jsonb) end
$$;

-- Notas rápidas: las notas para cocina más usadas de cada plato (y de toda la carta) en los últimos días, para tocarlas
-- en vez de escribirlas. Cuentan las que se usaron 2 veces o más; se agrupan sin importar mayúsculas ni espacios.
create or replace function public.pos_notas(p_days int default 60) returns jsonb
language sql stable security definer set search_path = public as $$
  with n as (
    select i.dish_id, lower(regexp_replace(trim(i.notes), '\s+', ' ', 'g')) k, regexp_replace(trim(i.notes), '\s+', ' ', 'g') t
    from public.pos_items i
    where coalesce(trim(i.notes), '') <> '' and length(trim(i.notes)) <= 40
      and i.created_at > now() - make_interval(days => greatest(coalesce(p_days, 60), 1))
  ), g as (select dish_id, k, count(*) c, mode() within group (order by t) t from n group by dish_id, k)
  select case when public.pos_is_device() then jsonb_build_object(
    'platos', coalesce((select jsonb_object_agg(z.dish_id, z.l) from (
                select y.dish_id, jsonb_agg(y.t order by y.c desc, y.t) l from (
                  select dish_id, t, c, row_number() over (partition by dish_id order by c desc, t) rn from g where dish_id is not null and c >= 2) y
                where y.rn <= 6 group by y.dish_id) z), '{}'::jsonb),
    -- en toda la carta: la forma de escribirla que más se usó (no la primera por orden alfabético, que depende del idioma de la base)
    'todas', coalesce((select jsonb_agg(w.t order by w.c desc, w.t) from (
                select k, count(*) c, mode() within group (order by t) t from n group by k having count(*) >= 3 order by 2 desc, 3 limit 8) w), '[]'::jsonb)) end
$$;

-- ---------------------------------------------------------------- Lectura
-- pin_v: versión del PIN (cambia cada vez que se le pone PIN, aunque sea el mismo; no dice nada del PIN; volver a guardarlo en el
-- formato rápido no la cambia: pos_pin_v). La tablet borra
-- la copia que guarda para entrar sin internet de quien ya no sale aquí o tiene otra versión.
drop function if exists public.pos_staff();
create or replace function public.pos_staff() returns table (id bigint, name text, can_charge boolean, pin_v text)
language sql stable security definer set search_path = public as $$
  select e.id, public.pos_emp_name(e.id), e.pos_can_charge, coalesce(e.pos_pin_v, left(md5(e.pos_pin_hash), 8)) from public.employees e
  where public.pos_is_device() and e.active and e.pos_pin_hash is not null order by 2
$$;

create or replace function public.pos_check_pin(p_emp bigint, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare ok boolean; r text;
begin
  -- Como pos_auth: en una consulta de solo lectura (GET) no se revisa el PIN
  if current_setting('transaction_read_only') = 'on' then raise exception 'El PIN no se revisa en una consulta de solo lectura'; end if;
  if not public.pos_is_device() then return jsonb_build_object('ok', false, 'error', 'Este dispositivo no está autorizado'); end if;
  -- (evento 19/12: ya no hay tope de 5 errores en 10 minutos antes de mirar el PIN; el correcto entra)
  r := public.pos_pin_probar(p_emp, p_pin);   -- el tope por persona (pos_auth) vale también aquí
  if r = 'bloqueada' then return jsonb_build_object('ok', false, 'error', 'Demasiados PIN equivocados seguidos: espera 15 minutos o pide al dueño un PIN nuevo.'); end if;
  ok := r = 'ok';
  insert into public.pos_log (employee_id, action) values (p_emp, case when ok then 'entrada' else 'pin_fallido' end);
  return case when ok then jsonb_build_object('ok', true, 'name', public.pos_emp_name(p_emp),
                                              'can_charge', (select pos_can_charge from public.employees where id = p_emp),
                                              'es_caja', public.pos_rol_caja(p_emp))
              else jsonb_build_object('ok', false, 'error', 'PIN incorrecto') end;
end $$;

-- Entrar solo con el PIN, sin tocar antes el nombre: los PIN son únicos (pos_set_pin no deja repetir), así que el PIN
-- dice quién es. Con p_entrar = false solo identifica (para marcar llegada o salida) y no cuenta como entrada.
-- Si dos personas tuvieran el mismo PIN (puesto antes de esa regla) se pide tocar el nombre.
-- Contra adivinanzas: 30 PIN sin dueño en 10 minutos (entre todas las tablets; eran 10 hasta el evento del 19/12) cierran
-- la entrada directa un rato; tocando el nombre se sigue entrando, con el tope por persona (10 PIN equivocados seguidos).
create or replace function public.pos_pin_login(p_pin text, p_entrar boolean default true) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare fails int; ids bigint[];
begin
  -- Por GET (solo lectura) los PIN sin dueño no se anotaban y se probaban los 10.000 en minutos (revisión del 25/11)
  if current_setting('transaction_read_only') = 'on' then raise exception 'El PIN no se revisa en una consulta de solo lectura'; end if;
  if not public.pos_is_device() then return jsonb_build_object('ok', false, 'error', 'Este dispositivo no está autorizado'); end if;
  if coalesce(p_pin, '') !~ '^[0-9]{4}$' then return jsonb_build_object('ok', false, 'error', 'PIN incorrecto'); end if;
  select count(*) into fails from public.pos_log where employee_id is null and action = 'pin_fallido' and at > now() - interval '10 minutes';
  if fails >= 30 then return jsonb_build_object('ok', false, 'elegir', true, 'error', 'Demasiados intentos: toca tu nombre y escribe tu PIN'); end if;
  select array_agg(e.id order by e.id) into ids from public.employees e
   where e.active and e.pos_pin_hash is not null and e.pos_pin_hash = extensions.crypt(p_pin, e.pos_pin_hash);
  if ids is null then
    insert into public.pos_log (employee_id, action, detail) values (null, 'pin_fallido', jsonb_build_object('directo', true));
    return jsonb_build_object('ok', false, 'error', 'PIN incorrecto');
  end if;
  if array_length(ids, 1) > 1 then return jsonb_build_object('ok', false, 'elegir', true, 'error', 'Ese PIN lo tienen dos personas: toca tu nombre'); end if;
  -- El tope por persona también vale aquí (y acertar lo deja en cero); los errores anotados en la pantalla ya no la frenan
  if public.pos_pin_probar(ids[1], p_pin) = 'bloqueada' then
    return jsonb_build_object('ok', false, 'error', 'Demasiados PIN equivocados seguidos: espera 15 minutos o pide al dueño un PIN nuevo.');
  end if;
  if coalesce(p_entrar, true) then insert into public.pos_log (employee_id, action) values (ids[1], 'entrada'); end if;
  return jsonb_build_object('ok', true, 'id', ids[1], 'name', public.pos_emp_name(ids[1]),
                            'can_charge', (select pos_can_charge from public.employees where id = ids[1]),
                            'es_caja', public.pos_rol_caja(ids[1]));   -- rol Caja (12/12): sus mesas pasadas no dan botín
end $$;

-- ---------------------------------------------------------------- Quién está tomando el pedido
-- La tablet que tiene abierta una mesa avisa cada 8 segundos; a los 30 sin aviso, la mesa queda libre sola (tablet apagada,
-- sin señal). Si otra persona entra a la misma mesa, su tablet le pregunta y, si entra igual, a la primera se le cierra la
-- mesa: lo que tenía anotado sin enviar se guarda en la mesa como «sin enviar». Sin internet no aplica.
create table if not exists public.pos_atendiendo (
  order_id    bigint primary key references public.pos_orders(id) on delete cascade,
  employee_id bigint references public.employees(id) on delete cascade,
  device      text not null default '',
  started_at  timestamptz not null default now(),
  seen_at     timestamptz not null default now()
);
alter table public.pos_atendiendo enable row level security;   -- sin políticas: solo por las funciones
revoke all on public.pos_atendiendo from anon, authenticated;

-- Abrir o seguir en una mesa. p_tomar = false: si la tiene otra persona, devuelve quién ({ok: false, por}).
-- p_tomar = true: se la quita (queda en el registro de la caja) y devuelve a quién ({ok: true, quitada_a}).
create or replace function public.pos_atender(p_emp bigint, p_pin text, p_order bigint, p_device text, p_tomar boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a record; dev text := left(coalesce(nullif(trim(p_device), ''), '?'), 60); fresca boolean;
begin
  perform public.pos_auth(p_emp, p_pin);
  if not exists (select 1 from public.pos_orders where id = p_order and status = 'abierta') then return jsonb_build_object('ok', true, 'cerrada', true); end if;
  -- Inicios de sesión lentos (Edgar 14/12): las filas viejas se limpian 1 de cada 50 avisos (antes en cada aviso de cada
  -- tablet, cada 8 s). Y el aviso solo no espera si otra tablet está tocando esta mesa en este mismo instante: se salta y el
  -- próximo (8 s después) vuelve a mirar; con la base lenta, los avisos hacían fila (13/12 a las 21:41). Tomar la mesa sí espera.
  if random() < 0.02 then delete from public.pos_atendiendo where seen_at < now() - interval '12 hours'; end if;
  if coalesce(p_tomar, false) then
    select * into a from public.pos_atendiendo where order_id = p_order for update;
  else
    select * into a from public.pos_atendiendo where order_id = p_order for update skip locked;
    if a.order_id is null and exists (select 1 from public.pos_atendiendo where order_id = p_order) then
      return jsonb_build_object('ok', true, 'luego', true);
    end if;
  end if;
  fresca := a.order_id is not null and a.seen_at > now() - interval '30 seconds';
  if not fresca or (a.employee_id = p_emp and a.device = dev) then
    insert into public.pos_atendiendo (order_id, employee_id, device, started_at, seen_at) values (p_order, p_emp, dev, now(), now())
    on conflict (order_id) do update set seen_at = now(), employee_id = excluded.employee_id, device = excluded.device,
      started_at = case when fresca then pos_atendiendo.started_at else now() end;
    return jsonb_build_object('ok', true);
  end if;
  if not coalesce(p_tomar, false) then
    return jsonb_build_object('ok', false, 'por', coalesce(public.pos_emp_name(a.employee_id), 'Otra persona'), 'desde', a.started_at);
  end if;
  update public.pos_atendiendo set employee_id = p_emp, device = dev, started_at = now(), seen_at = now() where order_id = p_order;
  insert into public.pos_log (employee_id, action, order_id, detail)
  values (p_emp, 'tomar_mesa', p_order, jsonb_build_object('a', public.pos_emp_name(a.employee_id), 'mesa', public.pos_order_label(p_order)));
  return jsonb_build_object('ok', true, 'quitada_a', coalesce(public.pos_emp_name(a.employee_id), 'Otra persona'));
end $$;

-- Salir de la mesa (volver al mapa): queda libre de inmediato si la tenía esta tablet
create or replace function public.pos_soltar(p_emp bigint, p_pin text, p_order bigint, p_device text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.pos_auth(p_emp, p_pin);
  delete from public.pos_atendiendo where order_id = p_order and employee_id = p_emp and device = left(coalesce(nullif(trim(p_device), ''), '?'), 60);
end $$;
revoke execute on function public.pos_atender(bigint, text, bigint, text, boolean) from anon, public;
revoke execute on function public.pos_soltar(bigint, text, bigint, text) from anon, public;
grant execute on function public.pos_atender(bigint, text, bigint, text, boolean) to authenticated;
grant execute on function public.pos_soltar(bigint, text, bigint, text) to authenticated;

create or replace function public.pos_state() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.pos_is_device() then raise exception 'Este dispositivo no está autorizado'; end if;
  select jsonb_build_object(
    'rate', public.pos_rate(),
    'rate_date', (select max(rate_date) from public.pos_rates where rate_date <= (now() at time zone 'America/Caracas')::date),
    -- K11: true solo si falta la tasa de un día hábil (el fin de semana y los feriados vale la del último día hábil)
    'rate_vieja', public.pos_rate_vieja(),
    'service_pct', coalesce((select service_pct from public.gestion_settings limit 1), 10),
    -- vieja (K4): la caja abierta es de un turno anterior; quien cobra tiene que cerrarla con el conteo antes de cobrar lo de hoy
    'session', (select jsonb_build_object('id', s.id, 'opened_at', s.opened_at, 'opened_by', public.pos_emp_name(s.opened_by),
                                          'vieja', public.pos_caja_vieja(s.opened_at))
                from public.pos_sessions s where s.status = 'abierta'),
    'tables', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'area', t.area, 'number', t.number) order by t.position), '[]'::jsonb)
               from public.pos_tables t where t.active),
    -- Prueba de carga del 12/12: las tablets piden esto cada 5 s. Los platos de cada cuenta se cuentan en una sola pasada y la
    -- etiqueta y el nombre se arman aquí mismo (igual que pos_order_label y pos_emp_name; 99-dia-fuerte.sql compara que coincidan):
    -- unas 10 consultas menos por cuenta abierta, ~20 % más rápido con 27 cuentas abiertas
    'orders', (select coalesce(jsonb_agg(jsonb_build_object(
                 'id', o.id, 'kind', o.kind, 'table_id', o.table_id,
                 'label', case when o.kind = 'mesa' then coalesce((select t.area || ' ' || t.number from public.pos_tables t where t.id = o.table_id), 'Mesa')
                               when o.kind = 'delivery' and o.channel = 'yummy' and o.label ~ '^[0-9]+$' then 'Yummy ' || o.label
                               when o.kind = 'delivery' then case when o.channel = 'yummy' then 'Yummy' else 'Delivery' end || case when o.label <> '' then ': ' || o.label else '' end
                               else 'Para llevar' || case when o.label <> '' then ': ' || o.label else '' end end,
                 'day_number', o.day_number, 'opened_at', o.opened_at,
                 'opened_by', (select case when position('·' in e.job_title) > 0 then trim(split_part(e.job_title, '·', 2)) else split_part(trim(e.name), ' ', 1) end
                               from public.employees e where e.id = o.opened_by),
                 'opened_by_id', o.opened_by,
                 -- (lo mismo que pos_totals: subtotal sin anulados, descuento hasta el subtotal, servicio y delivery redondeados)
                 'total', round(it.sub - least(o.discount, it.sub), 2) + round((it.sub - least(o.discount, it.sub)) * o.service_pct / 100, 2) + round(o.delivery_fee, 2),
                 'paid', coalesce((select sum(p.amount_ref) from public.pos_payments p where p.order_id = o.id and not p.is_tip), 0),
                 'precuenta_at', o.precuenta_at, 'phone', o.phone, 'channel', o.channel, 'feria_num', o.feria_num,
                 -- El nombre del cliente de una mesa que llegó desde el QR (modo evento): en las mesas de adentro sale debajo del número
                 -- (Edgar, 21/12). Las demás mesas no tienen nombre (null); el de para llevar y delivery ya va en la etiqueta.
                 'customer', case when o.kind = 'mesa' and o.label <> '' then o.label end,
                 'pending', it.pending, 'items', it.items,
                 -- Listos en cocina: los platos y, aparte, sus extras (auditoría 30/11, S15: un ramen con dos extras decía «3 platos»)
                 'ready', it.ready, 'ready_x', it.ready_x,
                 -- Quién está tomando el pedido ahora (avisó en los últimos 30 s)
                 'atiende', (select jsonb_build_object('id', a.employee_id, 'name', public.pos_emp_name(a.employee_id), 'dev', a.device, 'desde', a.started_at)
                             from public.pos_atendiendo a where a.order_id = o.id and a.seen_at > now() - interval '30 seconds')) order by o.opened_at), '[]'::jsonb)
               from public.pos_orders o
               cross join lateral (select coalesce(sum(i.qty * i.unit_price) filter (where i.status <> 'anulado'), 0) as sub,
                                          count(*) filter (where i.status = 'pendiente') as pending,
                                          count(*) filter (where i.status <> 'anulado') as items,
                                          count(*) filter (where i.status = 'enviado' and i.ready_at is not null and i.served_at is null and i.extra_de is null) as ready,
                                          count(*) filter (where i.status = 'enviado' and i.ready_at is not null and i.served_at is null and i.extra_de is not null) as ready_x
                                   from public.pos_items i where i.order_id = o.id) it
               where o.status = 'abierta'),
    'printer_backlog', (select count(*) from public.pos_print_jobs where status <> 'impreso' and created_at > now() - interval '1 day'),
    'unverified', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'method', p.method, 'amount', p.amount, 'reference', p.reference,
                    'label', coalesce(public.pos_order_label(p.order_id), 'Abono'), 'by', public.pos_emp_name(p.created_by), 'at', p.created_at) order by p.created_at), '[]'::jsonb)
                   from public.pos_payments p where p.method in ('binance', 'paypal') and p.amount > 0 and p.verified_at is null
                     and p.created_at > now() - interval '4 days'
                     and p.created_at < now() - case when p.method = 'paypal' then interval '3 hours' else interval '20 minutes' end),
    'low_stock', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'stock', stock_qty, 'min', min_qty, 'unit', buy_unit) order by stock_qty), '[]'::jsonb)
                  from public.ingredients where zone = 'afuera' and inv_active and (stock_qty <= 0 or stock_qty <= min_qty)),
    'alerts', (select coalesce(jsonb_agg(jsonb_build_object('order_id', x.order_id, 'label', public.pos_order_label(x.order_id), 'by', public.pos_emp_name(x.created_by),
                 'device', x.device, 'amount_ref', x.ref, 'at', x.at) order by x.at), '[]'::jsonb)
               from (select order_id, created_by, device, sum(amount_ref) ref, max(created_at) at from public.pos_payments
                     where not alert_seen and amount > 0 and created_at > now() - interval '18 hours' group by order_id, created_by, device) x),
    'printer_oldest', (select min(created_at) from public.pos_print_jobs where status = 'pendiente' and created_at > now() - interval '1 day'),
    -- Para el indicador «Laptop · Impresora» de la tablet
    'bridge_seen', (select updated_at from public.pos_kv where key = 'bridge_seen'),
    -- Para llevar y delivery ya cobrados, con todo listo en cocina y sin entregar: la caja los marca «Entregado» o «Despachado»
    -- (los para llevar salen así de la pantalla de pedidos listos). El delivery cobrado al enviarlo (Yummy) también: antes
    -- ninguna tablet avisaba que había salido de cocina (auditoría 30/11, S7)
    'entregar', (select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'n', z.n, 'label', z.label, 'kind', z.kind, 'at', z.listo_at) order by z.listo_at), '[]'::jsonb) from (
        select o.id, o.day_number n, public.pos_order_label(o.id) label, o.kind, max(i.ready_at) listo_at
        from public.pos_orders o join public.pos_items i on i.order_id = o.id and i.status = 'enviado'
        left join public.dishes dd on dd.id = i.dish_id left join public.categories cc on cc.id = dd.category_id
        where o.kind in ('llevar', 'delivery') and o.status = 'cobrada' and o.opened_at > now() - interval '12 hours'
          and not (coalesce(dd.no_kitchen, false) or (dd.station_id is null and coalesce(cc.no_kitchen, false)))
        group by o.id
        having count(*) filter (where i.ready_at is null) = 0 and count(*) filter (where i.served_at is null) > 0 and max(i.ready_at) > now() - interval '30 minutes') z),
    'printer_error', (select count(*) from public.pos_print_jobs where status = 'error' and created_at > now() - interval '1 hour'),
    'printer_error_msg', (select error from public.pos_print_jobs where status = 'error' and created_at > now() - interval '1 hour' order by id desc limit 1)
  ) into r;
  return r;
end $$;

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
    'precuenta_vieja', o.precuenta_vieja, 'feria_num', o.feria_num,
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
    'split', o.split, 'channel', o.channel, 'sin_datos', o.sin_datos, 'sin_juego', o.sin_juego,
    'split_totals', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.pos_split(o.id) x),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('method', p.method, 'currency', p.currency, 'amount', p.amount,
                   'amount_ref', p.amount_ref, 'reference', p.reference, 'person', p.person) order by p.id), '[]'::jsonb)
                 from public.pos_payments p where p.order_id = o.id)
  ) into r from public.pos_orders o where o.id = p_order
    and (jefe or o.status = 'abierta'
         or (coalesce(o.closed_at, o.opened_at) at time zone 'America/Caracas')::date = (now() at time zone 'America/Caracas')::date);
  return r;
end $$;

-- ---------------------------------------------------------------- Pedidos
create or replace function public.pos_open(p_emp bigint, p_pin text, p_table bigint default null, p_label text default '')
returns bigint language plpgsql security definer set search_path = public as $$
declare oid bigint; svc numeric;
begin
  perform public.pos_auth(p_emp, p_pin);
  if p_table is not null then
    select id into oid from public.pos_orders where table_id = p_table and status = 'abierta';
    if oid is not null then return oid; end if;
    if not exists (select 1 from public.pos_tables where id = p_table and active) then raise exception 'Mesa no encontrada'; end if;
    select coalesce(service_pct, 10) into svc from public.gestion_settings limit 1;
    begin
      insert into public.pos_orders (kind, table_id, service_pct, opened_by, day_number) values ('mesa', p_table, coalesce(svc, 10), p_emp, public.pos_next_number()) returning id into oid;
    exception when unique_violation then
      -- Otra tablet abrió esta mesa en el mismo instante: se entra a esa
      select id into oid from public.pos_orders where table_id = p_table and status = 'abierta';
      return oid;
    end;
  else
    insert into public.pos_orders (kind, label, service_pct, opened_by, day_number) values ('llevar', left(coalesce(trim(p_label), ''), 40), 0, p_emp, public.pos_next_number()) returning id into oid;
  end if;
  insert into public.pos_log (employee_id, action, order_id) values (p_emp, 'abrir', oid);
  return oid;
end $$;

-- p_items: [{"dish_id": 1, "variant": "Peq", "option": "Fresa", "notes": "sin cebollín", "qty": 2}]
-- ---------------------------------------------------------------- Promociones programadas
-- Happy hour y similares: un % menos en ciertos platos o categorías, ciertos días y horas (hora de Venezuela).
-- La caja lo aplica sola al anotar el plato (queda en la línea, p. ej. «Happy hour -20 %») y la carta lo anuncia.
-- Se crean en Gestión (supabase/promos.sql).
create table if not exists public.promos (
  id           bigint generated always as identity primary key,
  name         text not null check (length(trim(name)) between 2 and 40),
  percent      numeric(5,2) not null check (percent > 0 and percent <= 90),
  days         int[] not null default '{1,2,3,4,5,6,7}' check (cardinality(days) between 1 and 7 and days <@ array[1,2,3,4,5,6,7]),
  start_time   time not null,
  end_time     time not null,
  date_from    date,
  date_to      date,
  dish_ids     bigint[] not null default '{}',
  category_ids bigint[] not null default '{}',
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (end_time > start_time),
  check (date_to is null or date_from is null or date_to >= date_from),
  check (cardinality(dish_ids) + cardinality(category_ids) > 0)
);
alter table public.promos enable row level security;
drop policy if exists "manage promos" on public.promos;
create policy "manage promos" on public.promos for select to authenticated using (public.can_manage());
revoke all on public.promos from anon;
revoke insert, update, delete, truncate on public.promos from authenticated;
alter table public.pos_items add column if not exists promo text not null default '';
alter table public.pos_items add column if not exists list_price numeric(10,2);
-- Premio de la tarjeta de puntos cobrado en Ref 0: lo que costaba antes del canje ({precio, promo, list_price, de})
alter table public.pos_items add column if not exists canje jsonb;

-- La mejor promoción que aplica a un plato en un momento (ninguna fila si no hay)
create or replace function public.promo_de(p_dish bigint, p_at timestamptz default now())
returns table (id bigint, name text, percent numeric)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.percent
  from public.promos p join public.dishes d on d.id = p_dish
  where p.active
    and extract(isodow from p_at at time zone 'America/Caracas')::int = any (p.days)
    and (p_at at time zone 'America/Caracas')::time >= p.start_time and (p_at at time zone 'America/Caracas')::time < p.end_time
    and (p.date_from is null or (p_at at time zone 'America/Caracas')::date >= p.date_from)
    and (p.date_to is null or (p_at at time zone 'America/Caracas')::date <= p.date_to)
    and (d.id = any (p.dish_ids) or d.category_id = any (p.category_ids))
  order by p.percent desc, p.id
  limit 1
$$;
revoke execute on function public.promo_de(bigint, timestamptz) from anon, public, authenticated;

-- Número del envío (la tablet pone el mismo «envio» en cada plato de un envío): si la respuesta se pierde y la tablet lo
-- reintenta, con internet o por la laptop (pos_offline_sync), el servidor lo reconoce y no anota los platos dos veces.
alter table public.pos_items add column if not exists envio text;
-- Un extra lleva "extra_de": la posición (desde 0) de su plato en esta misma lista, o "extra_de_item": el id de un
-- plato que ya está en la cuenta (el extra que piden cuando el plato ya salió a cocina).
-- pos_add_core y pos_send_core hacen el trabajo sin revisar el PIN: los llaman pos_add, pos_send y pos_enviar (que lo
-- revisan una sola vez). Nadie los llama directo.
create or replace function public.pos_add_core(p_emp bigint, p_order bigint, p_items jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare it record; d record; price numeric; n int := 0; pid bigint; pname text; ppct numeric; ids bigint[] := '{}'; par bigint; nid bigint;
  env text := nullif(left(coalesce(p_items -> 0 ->> 'envio', ''), 64), '');
begin
  -- El pedido queda bloqueado mientras se agrega (revisión del 25/11): si la caja lo está cobrando en ese momento, se espera
  -- a que termine y se vuelve a mirar; así no entra un plato a una cuenta ya cobrada.
  perform 1 from public.pos_orders where id = p_order and status = 'abierta' for update;
  if not found then raise exception 'El pedido ya está cerrado'; end if;
  if env is not null and exists (select 1 from public.pos_items where order_id = p_order and envio = env) then return 0; end if;  -- ya había llegado
  for it in select * from jsonb_to_recordset(coalesce(p_items, '[]'::jsonb))
            as x(dish_id bigint, variant text, option text, notes text, qty numeric, extra_de int, extra_de_item bigint) loop
    select * into d from public.dishes where id = it.dish_id;
    if d.id is null then raise exception 'Plato no encontrado'; end if;
    if not d.available then raise exception '% está agotado', d.name; end if;
    -- un sabor que hoy no hay (Edgar, 9/12)
    if coalesce(it.option, '') <> '' and it.option = any (coalesce(d.options_out, '{}')) then
      raise exception '% de % está agotado: elige otro', it.option, d.name; end if;
    if coalesce(round(it.qty, 2), 0) <= 0 or it.qty > 99 then raise exception 'Cantidad no válida'; end if;
    price := d.price;
    if jsonb_typeof(d.variants) = 'array' and jsonb_array_length(d.variants) > 0 then
      select (v ->> 'price')::numeric into price from jsonb_array_elements(d.variants) v where v ->> 'label' = coalesce(it.variant, '');
      if price is null then raise exception 'Elige el tamaño de %', d.name; end if;
    end if;
    par := null;
    if it.extra_de is not null or it.extra_de_item is not null then
      if not exists (select 1 from public.categories c where c.id = d.category_id and c.es_extra) then raise exception '% no es un extra', d.name; end if;
      if it.extra_de is not null then
        if it.extra_de < 0 or it.extra_de >= n then raise exception 'El extra % no tiene plato', d.name; end if;
        par := ids[it.extra_de + 1];
      else
        select x.id into par from public.pos_items x where x.id = it.extra_de_item and x.order_id = p_order and x.status <> 'anulado';
        if par is null then raise exception 'El plato de % ya no está en la cuenta', d.name; end if;
      end if;
      if exists (select 1 from public.pos_items x left join public.dishes dd on dd.id = x.dish_id left join public.categories cc on cc.id = dd.category_id
                 where x.id = par and (x.extra_de is not null or coalesce(cc.es_extra, false))) then
        raise exception 'Un extra va con un plato, no con otro extra';
      end if;
    end if;
    pid := null; select x.id, x.name, x.percent into pid, pname, ppct from public.promo_de(d.id) x;
    insert into public.pos_items (order_id, dish_id, name, variant, option, notes, qty, unit_price, created_by, promo, list_price, extra_de, envio)
    values (p_order, d.id, d.name, coalesce(it.variant, ''), left(coalesce(it.option, ''), 40), left(coalesce(trim(it.notes), ''), 120), it.qty,
            case when pid is null then price else round(price * (1 - ppct / 100), 2) end, p_emp,
            case when pid is null then '' else pname || ' -' || replace(trim_scale(ppct)::text, '.', ',') || ' %' end, price, par, env)
    returning id into nid;
    ids := ids || nid;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.pos_add_core(bigint, bigint, jsonb) from anon, public, authenticated;
create or replace function public.pos_add(p_emp bigint, p_pin text, p_order bigint, p_items jsonb)
returns int language plpgsql security definer set search_path = public as $$
begin
  perform public.pos_auth(p_emp, p_pin);
  return public.pos_add_core(p_emp, p_order, p_items);
end $$;

-- Cada comanda en la cola de impresión sabe qué platos lleva (auditoría 30/11, S5): si la laptop estuvo apagada, al volver
-- no imprime las que cocina ya marcó listas y las demás salen con «ATRASADA» (pos_print_next).
alter table public.pos_print_jobs add column if not exists items bigint[];

-- Teléfono del cliente (Edgar, 19/12): los dígitos como se marcan en Venezuela (04241234567); los de afuera, tal cual.
-- Con menos de 7 dígitos no es un teléfono (null).
create or replace function public.pos_tel_norm(p text) returns text
language sql immutable set search_path = public as $$
  select case when length(d) < 7 then null
              when d ~ '^(00)?58[0-9]{10}$' then '0' || right(d, 10)   -- 58424… o 0058424… → 0424…
              when d ~ '^[24][0-9]{9}$' then '0' || d                 -- 424… (sin el 0) → 0424…
              else d end
  from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') d) x
$$;
-- Para leerlo: «0424 123 4567»; los de afuera con su «+».
create or replace function public.pos_tel_txt(p text) returns text
language sql immutable set search_path = public as $$
  select case when t ~ '^0[0-9]{10}$' then substr(t, 1, 4) || ' ' || substr(t, 5, 3) || ' ' || substr(t, 8, 4)
              when t is not null and coalesce(p, '') ~ '^\s*\+' then '+' || t else t end
  from (select public.pos_tel_norm(p) t) x
$$;
-- Para llamarlo o escribirle por WhatsApp desde la tablet: con el código del país (584241234567)
create or replace function public.pos_tel_wa(p text) returns text
language sql immutable set search_path = public as $$
  select case when t ~ '^0[0-9]{10}$' then '58' || substr(t, 2) when t ~ '^[1-9][0-9]{7,14}$' then t end
  from (select public.pos_tel_norm(p) t) x
$$;

-- La línea del cliente en la copia de caja (Edgar, 19/12: «el número del cliente debe salir en la comanda», solo en la de
-- caja): en los pedidos para llevar, delivery y de la Feria, el nombre y el teléfono, para llamarlo o escribirle cuando esté
-- listo. Sin teléfono no hay línea (en la Feria sale el nombre solo). El nombre va en una sola línea, sin caracteres de control
-- (como todo lo que escribe la tablet), y nunca frena el envío: si algo falla, la copia sale como antes.
create or replace function public.pos_cliente_linea(p_order bigint) returns text
language plpgsql stable security definer set search_path = public as $$
declare r record; nom text; tel text;
begin
  select o.kind, o.label, o.phone, t.area, c.name as cname, c.phone as cphone, c.wa_phone into r
  from public.pos_orders o left join public.pos_tables t on t.id = o.table_id left join public.customers c on c.id = o.customer_id
  where o.id = p_order;
  if r.kind is null or not (r.kind in ('llevar', 'delivery') or r.area is not distinct from 'Feria') then return ''; end if;
  tel := public.pos_tel_txt(coalesce(nullif(trim(r.phone), ''), nullif(trim(r.cphone), ''), r.wa_phone));
  nom := nullif(trim(regexp_replace(coalesce(nullif(trim(r.cname), ''),
           case when r.kind = 'delivery' and r.label ~ '^[0-9]+$' then '' else r.label end, ''), E'[[:cntrl:]\u2028\u2029]+', ' ', 'g')), '');
  if tel is null then
    return case when r.area is not distinct from 'Feria' and nom is not null then 'Cliente: ' || left(nom, 38) || E'\n' else '' end;
  end if;
  return case when nom is null then 'Tel. ' || tel else public.pos_line('Cliente: ' || left(nom, 24), 'Tel. ' || tel) end || E'\n';
exception when others then
  return '';
end $$;

-- Envía a cocina lo pendiente e imprime la comanda.
-- Lo que escribe la tablet (notas, opción, nombre del cliente) va en una sola línea: sin saltos ni caracteres de control,
-- para que la laptop no lo lea como una orden de impresión («@qr…», «^ANULAR…») (revisión del 25/11).
create or replace function public.pos_send_core(p_emp bigint, p_order bigint)
returns int language plpgsql security definer set search_path = public as $$
declare body text; n int; num int; added boolean; lines text; st text; lbl text; ids bigint[];
        knd text; fnum int;
begin
  -- Bloqueado mientras se envía: dos «Enviar» a la vez del mismo pedido no imprimen dos comandas ni descuentan dos veces
  -- el inventario (el segundo espera y ya no encuentra nada pendiente); y un pedido ya cobrado no se envía.
  select status, day_number, kind, feria_num into st, num, knd, fnum from public.pos_orders where id = p_order for update;
  if st is distinct from 'abierta' then raise exception 'El pedido ya está cerrado'; end if;
  select count(*), array_agg(id order by id) into n, ids from public.pos_items where order_id = p_order and status = 'pendiente';
  if n = 0 then return 0; end if;
  lbl := regexp_replace(coalesce(public.pos_order_label(p_order), ''), E'[[:cntrl:]\u2028\u2029]+', ' ', 'g');
  added := exists (select 1 from public.pos_items x where x.order_id = p_order and x.status in ('enviado', 'anulado'));
  -- Los extras salen debajo de su plato («  + Extra huevo»; con número solo si no es uno por plato).
  -- Si el plato ya había salido, el extra sale solo y dice para cuál es.
  -- Orden (Edgar, 17/12: «es más fácil de leer»): por categoría según categories.comanda_pos (Entradas, Ramen, Especiales,
  -- Sushi, Bebidas) y, dentro de cada una, como se anotó; cada extra va con su plato.
  -- Las dos comandas, cocina y caja, llevan todo: bebidas, postres y envases también (Edgar, 19/12, en el evento: «haz que todas
  -- las comandas muestren todo, algunas comandas no se envían y otras no tienen la bebida»).
  with l as (
    select i.id,
           coalesce(ch.comanda_pos, 1000 + ch.position, 9999) as orden,
           case when p.status = 'pendiente' then p.id else i.id end as grupo,
           case when p.status = 'pendiente' then
             '  + ' || case when i.qty <> p.qty then trim_scale(i.qty)::text || ' ' else '' end || i.name ||
             case when i.notes <> '' then E'\n    >> ' || regexp_replace(i.notes, E'[[:cntrl:]\u2028\u2029]+', ' ', 'g') else '' end
           else
             '^' || trim_scale(i.qty)::text || ' ' || i.name ||
             case when i.variant <> '' then ' ' || i.variant else '' end ||
             case when i.option <> '' then E'\n  ' || regexp_replace(i.option, E'[[:cntrl:]\u2028\u2029]+', ' ', 'g') else '' end ||
             case when i.notes <> '' then E'\n  >> ' || regexp_replace(i.notes, E'[[:cntrl:]\u2028\u2029]+', ' ', 'g') else '' end ||
             case when p.id is not null then E'\n  >> para ' || trim_scale(p.qty)::text || ' ' || p.name || case when p.variant <> '' then ' ' || p.variant else '' end else '' end
           end as txt
    from public.pos_items i left join public.pos_items p on p.id = i.extra_de
    left join public.dishes dh on dh.id = coalesce(p.dish_id, i.dish_id)
    left join public.categories ch on ch.id = dh.category_id
    where i.order_id = p_order and i.status = 'pendiente')
  select string_agg(l.txt, E'\n' order by l.orden, l.grupo, l.id) into lines from l;
  -- Feria (Edgar, 19/12: «hay una confusión de los identificadores con los números que entregamos»): arriba y en grande va
  -- solo el NÚMERO que tiene el cliente, y la «Orden #» del sistema no sale, para que nadie llame por el número equivocado.
  body := case when fnum is not null then '~^NÚMERO ' || fnum || E'\n' else '' end || '^' || lbl || E'\n' ||
          case when added then E'^+ AGREGADO\n' else '' end ||
          case when fnum is null then coalesce('Orden #' || num || '   ', '') else '' end ||
          public.pos_now_txt() || '  ' || coalesce(public.pos_emp_name(p_emp), '') || E'\n=\n' || lines || E'\n=' ||
          -- Para llevar y delivery: al final, en grande y centrado, «PARA LLEVAR» (Edgar, 9/12: así la cocina ve de un vistazo
          -- qué se empaca). Las mesas no cambian.
          case when knd in ('llevar', 'delivery') then E'\n~^PARA LLEVAR' else '' end;
  -- inventario de afuera: se descuenta al enviar
  perform public.inv_consume_item(i.id, -1) from public.pos_items i where i.order_id = p_order and i.status = 'pendiente';
  update public.pos_items set status = 'enviado', sent_at = now() where order_id = p_order and status = 'pendiente';
  -- Pidieron más después de la precuenta: la mesa deja de estar en «pidió la cuenta» y la precuenta queda vieja (la tablet
  -- avisa que hay que imprimir otra, con el total nuevo) (auditoría 30/11, S8)
  update public.pos_orders set precuenta_vieja = precuenta_at, precuenta_at = null where id = p_order and precuenta_at is not null;
  -- A cocina le sale comanda siempre, aunque el envío sea solo de bebidas o postres (Edgar, 19/12)
  insert into public.pos_print_jobs (printer, body, items) values ('cocina', body, ids);
  -- Copia para la comandera de pedidos de afuera (impresora de caja). Para llevar, delivery y Feria: debajo de la hora, el
  -- cliente y su teléfono (Edgar, 19/12; la de cocina no cambia)
  -- (En la Feria, arriba el NÚMERO del cliente y sin «ORDEN #», como en la de cocina: Edgar, 19/12)
  insert into public.pos_print_jobs (printer, body, items) values ('caja',
    case when fnum is not null then '~^NÚMERO ' || fnum || E'\n^' || lbl || E'\n' || case when added then E'^+ AGREGADO\n' else '' end
         else '^ORDEN #' || coalesce(num::text, '-') || case when added then ' (+ agregado)' else '' end || E'\n^' || lbl || E'\n' end ||
    public.pos_line('Hora: ' || to_char(now() at time zone 'America/Caracas', 'HH24:MI'),
    'Maid: ' || coalesce(public.pos_emp_name(p_emp), '')) || E'\n' || coalesce(public.pos_cliente_linea(p_order), '') || E'=\n' || lines || E'\n=', ids);
  insert into public.pos_log (employee_id, action, order_id, detail) values (p_emp, 'enviar', p_order, jsonb_build_object('platos', n));
  -- Secreto 77 (Edgar, 15/12): si la cuenta quedó justo en $77,00, la dueña de la mesa gana una ficha de póker (drops.sql).
  -- Nunca frena el envío: si algo falla ahí, la comanda sale igual.
  begin perform public.drp_secreto77(p_order); exception when others then null; end;
  return n;
end $$;
revoke execute on function public.pos_send_core(bigint, bigint) from anon, public, authenticated;
create or replace function public.pos_send(p_emp bigint, p_pin text, p_order bigint)
returns int language plpgsql security definer set search_path = public as $$
begin
  perform public.pos_auth(p_emp, p_pin);
  return public.pos_send_core(p_emp, p_order);
end $$;

-- Anotar y enviar a cocina en un solo paso (auditoría 30/11, S3). Antes la tablet hacía dos llamadas (anotar y enviar): si
-- el internet se caía entre las dos, lo anotado quedaba «sin enviar» en la base y la tablet, ya sin internet, no lo veía ni
-- lo podía mandar por la laptop. Ahora se hace todo o nada. Devuelve cuántas líneas salieron, cuántas son platos y cuántas
-- extras. Si llega otra vez el mismo envío (se perdió la respuesta y la tablet reintenta con el mismo número), no se anota
-- ni se imprime de nuevo: dice lo que ya había salido («ya»).
create or replace function public.pos_enviar(p_emp bigint, p_pin text, p_order bigint, p_items jsonb default '[]'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare env text := nullif(left(coalesce(p_items -> 0 ->> 'envio', ''), 64), ''); n int; pl int; ex int; ya boolean := false;
begin
  perform public.pos_auth(p_emp, p_pin);
  if jsonb_typeof(p_items) = 'array' and jsonb_array_length(p_items) > 0 then
    ya := env is not null and exists (select 1 from public.pos_items where order_id = p_order and envio = env);
    perform public.pos_add_core(p_emp, p_order, p_items);
  end if;
  select count(*) filter (where extra_de is null), count(*) filter (where extra_de is not null) into pl, ex
  from public.pos_items where order_id = p_order and status = 'pendiente';
  n := public.pos_send_core(p_emp, p_order);
  if n = 0 and ya then
    select count(*), count(*) filter (where extra_de is null), count(*) filter (where extra_de is not null) into n, pl, ex
    from public.pos_items where order_id = p_order and envio = env and status <> 'anulado';
    return jsonb_build_object('n', n, 'platos', pl, 'extras', ex, 'ya', true);
  end if;
  return jsonb_build_object('n', n, 'platos', case when n > 0 then pl else 0 end, 'extras', case when n > 0 then ex else 0 end, 'ya', false);
end $$;

-- Quitar un plato: si no se ha enviado se borra; si ya está en cocina se anula con motivo.
create or replace function public.pos_void(p_emp bigint, p_pin text, p_item bigint, p_reason text default '')
returns text language plpgsql security definer set search_path = public as $$
declare it record; k record; extras text := ''; oid bigint; st text; why text;
begin
  perform public.pos_auth(p_emp, p_pin);
  select order_id into oid from public.pos_items where id = p_item;
  if oid is null then raise exception 'Plato no encontrado'; end if;
  -- El pedido queda bloqueado mientras se anula (como al agregar, enviar y cobrar): si la caja lo está cobrando, se espera
  -- y se vuelve a mirar (revisión del 25/11: anular durante el cobro dejaba la cuenta cobrada de menos)
  select status into st from public.pos_orders where id = oid for update;
  if st is distinct from 'abierta' then raise exception 'El pedido ya está cerrado'; end if;
  select * into it from public.pos_items where id = p_item;
  if it.id is null then raise exception 'Plato no encontrado'; end if;
  if it.status = 'pendiente' then
    delete from public.pos_items where extra_de = p_item and status = 'pendiente';   -- sus extras sin enviar se van con él
    delete from public.pos_items where id = p_item; return 'quitado';
  end if;
  if it.status = 'anulado' then return 'ya anulado'; end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Escribe el motivo de la anulación'; end if;
  update public.pos_items set status = 'anulado', void_reason = trim(p_reason), voided_by = p_emp, voided_at = now() where id = p_item;
  perform public.inv_consume_item(p_item, 1);  -- devuelve lo de afuera
  -- Sus extras: los que no habían salido se quitan; los que ya estaban en cocina se anulan con el mismo motivo
  delete from public.pos_items where extra_de = p_item and status = 'pendiente';
  for k in select * from public.pos_items where extra_de = p_item and status = 'enviado' order by id loop
    update public.pos_items set status = 'anulado', void_reason = trim(p_reason), voided_by = p_emp, voided_at = now() where id = k.id;
    perform public.inv_consume_item(k.id, 1);
    extras := extras || E'\n  + ' || trim_scale(k.qty)::text || ' ' || k.name;
    insert into public.pos_log (employee_id, action, order_id, detail)
    values (p_emp, 'anular_plato', k.order_id, jsonb_build_object('plato', k.name, 'variante', k.variant, 'cantidad', k.qty,
            'monto', k.qty * k.unit_price, 'motivo', trim(p_reason)));
  end loop;
  -- En la comanda, el motivo y el nombre del pedido van en una sola línea (la laptop no los lee como órdenes de impresión)
  why := regexp_replace(trim(p_reason), E'[[:cntrl:]\u2028\u2029]+', ' ', 'g');
  -- A cocina siempre: desde el 19/12 su comanda lleva todo, bebidas y postres también (Edgar, en el evento)
  perform public.pos_print('cocina', '^ANULAR - ' || regexp_replace(public.pos_order_label(it.order_id), E'[[:cntrl:]\u2028\u2029]+', ' ', 'g') || E'\n' ||
    public.pos_now_txt() || E'\n=\n^' ||
    trim_scale(it.qty)::text || ' ' || it.name || case when it.variant <> '' then ' ' || it.variant else '' end || extras ||
    E'\nMotivo: ' || why || E'\n=');
  insert into public.pos_log (employee_id, action, order_id, detail)
  values (p_emp, 'anular_plato', it.order_id, jsonb_build_object('plato', it.name, 'variante', it.variant, 'cantidad', it.qty,
          'monto', it.qty * it.unit_price, 'motivo', trim(p_reason)));
  return 'anulado';
end $$;

-- Cambiar un plato que todavía no salió a cocina (cantidad y nota), sin borrarlo (auditoría 30/11, S1: tocar un plato
-- «sin enviar» lo borraba al instante). Los extras que iban uno por plato (con su misma cantidad) siguen la cantidad nueva.
create or replace function public.pos_item_edit(p_emp bigint, p_pin text, p_item bigint, p_qty numeric, p_notes text default '')
returns int language plpgsql security definer set search_path = public as $$
declare it record; oid bigint; st text;
begin
  perform public.pos_auth(p_emp, p_pin);
  select order_id into oid from public.pos_items where id = p_item;
  if oid is null then raise exception 'Plato no encontrado'; end if;
  select status into st from public.pos_orders where id = oid for update;   -- como al anotar, enviar y cobrar
  if st is distinct from 'abierta' then raise exception 'El pedido ya está cerrado'; end if;
  select * into it from public.pos_items where id = p_item;
  if it.status <> 'pendiente' then raise exception 'Ese plato ya salió a cocina: para cambiarlo, anúlalo con motivo'; end if;
  if p_qty is null or round(p_qty, 2) <= 0 or p_qty > 99 then raise exception 'Cantidad no válida'; end if;
  -- Un premio de la tarjeta de puntos (Ref 0) no cambia de cantidad (revisión del 14/12: subirla antes de enviarlo daba más
  -- platos gratis). Para más, se anota otro plato; para deshacerlo, «Quitar canje». La nota sí se cambia.
  if it.canje is not null and round(p_qty, 2) <> it.qty then
    raise exception '«%» es un premio de la tarjeta de puntos: la cantidad no se cambia. Para pedir más, anota otro plato.', it.name;
  end if;
  update public.pos_items set qty = round(p_qty, 2) where extra_de = p_item and status = 'pendiente' and qty = it.qty;
  update public.pos_items set qty = round(p_qty, 2), notes = left(coalesce(trim(p_notes), ''), 120) where id = p_item;
  return 1;
end $$;

-- El descuento es sobre el subtotal (sin el servicio): se guarda como mucho el subtotal (auditoría del 3/12, D10; antes se guardaba
-- lo escrito, por ejemplo Ref 11 para regalar una cuenta de Ref 10 + 1 de servicio, y la caja, el correo y los indicadores
-- decían Ref 11 aunque se descontaron Ref 10). Si después se anulan platos, en todas partes cuenta el descuento aplicado
-- (pos_totals), que nunca pasa del subtotal. Sin nada enviado todavía (los platos siguen en el carrito de la tablet) se guardaba
-- Ref 0 sin avisar y se cobraba la cuenta completa: ahora pide enviarlos primero (auditoría del fin de semana, A2; Edgar, 5/12).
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
  if p_amount > 0 and coalesce(sub, 0) <= 0 then
    raise exception 'Todavía no hay platos enviados en esta cuenta: envíalos primero y después pon el descuento.';
  end if;
  amt := round(least(p_amount, greatest(coalesce(sub, 0), 0)), 2);
  update public.pos_orders set discount = amt, discount_reason = case when amt > 0 then trim(coalesce(p_reason, '')) else '' end, discount_by = p_emp
  where id = p_order and status = 'abierta';
  insert into public.pos_log (employee_id, action, order_id, detail)
  values (p_emp, 'descuento', p_order, jsonb_build_object('monto', amt, 'motivo', trim(coalesce(p_reason, '')))
          || case when round(p_amount, 2) <> amt then jsonb_build_object('escrito', round(p_amount, 2)) else '{}'::jsonb end);
end $$;

-- ---------------------------------------------------------------- Tarjeta de puntos: canje del premio
-- Con 3 sellos regalan 2 bebidas, 2 ramen pequeños o 6 taiyakis. El premio ya está en la cuenta: el canje lo deja en Ref 0
-- (si la línea tiene más unidades, el premio pasa a su propia línea) y guarda lo que costaba para poder quitarlo.
-- p_items: [{"id": <plato de la cuenta>, "qty": 2}, …]
create or replace function public.pos_canje(p_emp bigint, p_pin text, p_order bigint, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o record; x record; it record; n int := 0; tipo text := null; t text; valor numeric := 0; det jsonb := '[]'::jsonb;
begin
  perform public.pos_auth_charge(p_emp, p_pin);
  select * into o from public.pos_orders where id = p_order for update;
  if o.id is null or o.status <> 'abierta' then raise exception 'El pedido ya está cerrado'; end if;
  if coalesce((o.split ->> 'n')::int, 0) >= 2 then raise exception 'Quita la división de la cuenta antes del canje'; end if;
  for x in select (e ->> 'id')::bigint as id, coalesce((e ->> 'qty')::numeric, 0) as qty from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) e loop
    if x.qty <= 0 then continue; end if;
    select i.*, c.name as cat into it from public.pos_items i
      left join public.dishes d on d.id = i.dish_id left join public.categories c on c.id = d.category_id
    where i.id = x.id and i.order_id = p_order for update of i;
    if it.id is null or it.status = 'anulado' then raise exception 'Ese plato ya no está en la cuenta'; end if;
    if it.canje is not null then raise exception '«%» ya es un canje', it.name; end if;
    if x.qty <> trunc(x.qty) or x.qty > it.qty then raise exception 'Cantidad no válida para «%»', it.name; end if;
    t := case when lower(coalesce(it.cat, '')) = 'bebidas' then 'bebida'
              when lower(coalesce(it.cat, '')) = 'ramen' and it.variant = 'Peq' then 'ramen'
              when lower(it.name) = 'taiyaki' then 'taiyaki' end;
    if t is null then
      raise exception '«%» no entra en el canje: son 2 bebidas, 2 ramen pequeños o 6 taiyakis', it.name || case when it.variant <> '' then ' ' || it.variant else '' end;
    end if;
    if tipo is not null and tipo <> t then raise exception 'El canje es de un solo tipo: 2 bebidas, 2 ramen pequeños o 6 taiyakis'; end if;
    tipo := t; n := n + x.qty::int;
    if x.qty < it.qty then
      update public.pos_items set qty = qty - x.qty where id = it.id;
      insert into public.pos_items (order_id, dish_id, name, variant, option, notes, qty, unit_price, status, created_by, created_at, sent_at, ready_at, served_at,
                                    promo, list_price, canje)
      values (p_order, it.dish_id, it.name, it.variant, it.option, it.notes, x.qty, 0, it.status, it.created_by, it.created_at, it.sent_at, it.ready_at, it.served_at,
              'Canje tarjeta de puntos', coalesce(it.list_price, it.unit_price),
              jsonb_build_object('precio', it.unit_price, 'promo', it.promo, 'list_price', it.list_price, 'de', it.id));
    else
      update public.pos_items set unit_price = 0, promo = 'Canje tarjeta de puntos', list_price = coalesce(it.list_price, it.unit_price),
        canje = jsonb_build_object('precio', it.unit_price, 'promo', it.promo, 'list_price', it.list_price)
      where id = it.id;
    end if;
    valor := valor + x.qty * it.unit_price;
    det := det || jsonb_build_object('plato', it.name || case when it.variant <> '' then ' ' || it.variant else '' end, 'cantidad', x.qty);
  end loop;
  if n = 0 then raise exception 'Elige el premio'; end if;
  if (tipo in ('bebida', 'ramen') and n <> 2) or (tipo = 'taiyaki' and n <> 6) then
    raise exception 'El premio es de % y elegiste %', case tipo when 'bebida' then '2 bebidas' when 'ramen' then '2 ramen pequeños' else '6 taiyakis' end, n;
  end if;
  insert into public.pos_log (employee_id, action, order_id, detail)
  values (p_emp, 'canje_tarjeta', p_order, jsonb_build_object('premio', tipo, 'platos', det, 'valor', round(valor, 2)));
  return jsonb_build_object('premio', tipo, 'unidades', n, 'valor', round(valor, 2));
end $$;

-- Deshacer el canje de una cuenta abierta: cada premio vuelve a su precio (y a su línea de origen, si salió de una)
create or replace function public.pos_canje_quitar(p_emp bigint, p_pin text, p_order bigint)
returns int language plpgsql security definer set search_path = public as $$
declare it record; n int := 0; de bigint;
begin
  perform public.pos_auth_charge(p_emp, p_pin);
  if not exists (select 1 from public.pos_orders where id = p_order and status = 'abierta' for update) then raise exception 'El pedido ya está cerrado'; end if;
  for it in select * from public.pos_items where order_id = p_order and canje is not null order by id for update loop
    de := nullif(it.canje ->> 'de', '')::bigint;
    if de is not null and exists (select 1 from public.pos_items x where x.id = de and x.order_id = p_order and x.canje is null and x.status = it.status
                                  and x.unit_price = (it.canje ->> 'precio')::numeric) then
      update public.pos_items set qty = qty + it.qty where id = de;
      delete from public.pos_items where id = it.id;
    else
      update public.pos_items set unit_price = (it.canje ->> 'precio')::numeric, promo = coalesce(it.canje ->> 'promo', ''),
        list_price = (it.canje ->> 'list_price')::numeric, canje = null
      where id = it.id;
    end if;
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'Esta cuenta no tiene canje'; end if;
  insert into public.pos_log (employee_id, action, order_id, detail) values (p_emp, 'quitar_canje', p_order, jsonb_build_object('lineas', n));
  return n;
end $$;

-- Dividir la cuenta por persona (lo hace caja al cobrar). p_split null o n < 2 = quitar la división.
create or replace function public.pos_set_split(p_emp bigint, p_pin text, p_order bigint, p_split jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare n int; clean jsonb := '{}'::jsonb; it record; arr jsonb; v int; k int;
begin
  perform public.pos_auth(p_emp, p_pin);
  -- Bloqueado como al cobrar (revisión del 25/11): si lo están cobrando, se espera y se vuelve a mirar
  perform 1 from public.pos_orders where id = p_order and status = 'abierta' for update;
  if not found then raise exception 'El pedido ya está cerrado'; end if;
  n := coalesce((p_split ->> 'n')::int, 0);
  if n < 2 then
    update public.pos_orders set split = null where id = p_order;
    insert into public.pos_log (employee_id, action, order_id, detail) values (p_emp, 'dividir', p_order, jsonb_build_object('personas', 0));
    return;
  end if;
  if n > 8 then raise exception 'Máximo 8 personas'; end if;
  -- Solo se guardan platos de este pedido y personas válidas
  for it in select i.id, ceil(i.qty)::int as units from public.pos_items i where i.order_id = p_order and i.status <> 'anulado' loop
    arr := '[]'::jsonb;
    for k in 0 .. it.units - 1 loop
      v := coalesce((p_split -> 'units' -> it.id::text ->> k)::int, 0);
      if v < 0 or v > n then v := 0; end if;
      arr := arr || to_jsonb(v);
    end loop;
    clean := clean || jsonb_build_object(it.id::text, arr);
  end loop;
  update public.pos_orders set split = jsonb_build_object('n', n, 'units', clean) where id = p_order;
  insert into public.pos_log (employee_id, action, order_id, detail) values (p_emp, 'dividir', p_order, jsonb_build_object('personas', n));
end $$;

create or replace function public.pos_move(p_emp bigint, p_pin text, p_order bigint, p_table bigint)
returns void language plpgsql security definer set search_path = public as $$
declare old text;
begin
  perform public.pos_auth(p_emp, p_pin);
  if exists (select 1 from public.pos_orders where table_id = p_table and status = 'abierta') then raise exception 'Esa mesa está ocupada'; end if;
  old := public.pos_order_label(p_order);
  update public.pos_orders set table_id = p_table, kind = 'mesa' where id = p_order and status = 'abierta' and kind = 'mesa';
  if not found then raise exception 'No se puede mover este pedido'; end if;
  perform public.pos_print('cocina', '^CAMBIO DE MESA' || E'\n' || old || ' -> ' || public.pos_order_label(p_order) || E'\n' || public.pos_now_txt() || E'\n=');
  insert into public.pos_log (employee_id, action, order_id, detail) values (p_emp, 'mover', p_order, jsonb_build_object('de', old));
end $$;

-- Pasar la mesa a otra mesera (Edgar, 3/12): toda la mesa cuenta para quien la abrió, así que si una la abrió para otra,
-- se pasa. Puede hacerlo quien la tiene o quien cobra; solo con la mesa abierta y a alguien activo con PIN.
-- ¿Es de Caja? El rol fijo de Gestión (Edgar, 12/12) o, sin rol, el cargo (como mis_grupo en misiones.sql)
create or replace function public.pos_rol_caja(p_emp bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select coalesce(e.rol_juego = 'caja', coalesce(e.job_title, '') ~* '^\s*caj') from public.employees e where e.id = p_emp), false) $$;
revoke execute on function public.pos_rol_caja(bigint) from anon, public, authenticated;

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
  -- La pasa alguien de Caja (Edgar, 12/12): sigue contando en las ventas de quien la recibe, pero no da botín ni misiones
  update public.pos_orders set opened_by = p_a, sin_juego = sin_juego or public.pos_rol_caja(p_emp) where id = p_order;
  insert into public.pos_log (employee_id, action, order_id, detail)
  values (p_emp, 'pasar_mesa', p_order, jsonb_build_object('de', public.pos_emp_name(o.opened_by), 'a', public.pos_emp_name(p_a),
                                                           'de_id', o.opened_by, 'a_id', p_a, 'sin_juego', public.pos_rol_caja(p_emp)));
end $$;

-- Feria (Edgar, 12/12): al abrir el pedido se piden teléfono y nombre; si el cliente no quiere darlos, queda el motivo
-- (como al cobrar, K9) y al cobrar ya no se vuelven a pedir.
create or replace function public.pos_sin_datos(p_emp bigint, p_pin text, p_order bigint, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare m text := left(trim(coalesce(p_motivo, '')), 120);
begin
  perform public.pos_auth(p_emp, p_pin);
  if length(m) < 3 then raise exception 'Escribe por qué no da sus datos'; end if;
  update public.pos_orders set sin_datos = m where id = p_order and status = 'abierta' and customer_id is null;
  if not found then raise exception 'Ese pedido ya no está abierto o ya tiene cliente'; end if;
  insert into public.pos_log (employee_id, action, order_id, detail) values (p_emp, 'abrir_sin_datos', p_order, jsonb_build_object('motivo', m));
end $$;

-- Feria (Edgar, 14/12): el número del 1 al 30 que se le dio al cliente (null lo quita). Solo en un pedido abierto de la Feria y
-- sin repetir el de otro pedido abierto (el índice pos_orders_feria_num_abierta también lo cuida si dos tablets lo ponen a la vez).
create or replace function public.pos_feria_num(p_emp bigint, p_pin text, p_order bigint, p_num integer)
returns void language plpgsql security definer set search_path = public as $$
declare o record; otro text;
begin
  perform public.pos_auth(p_emp, p_pin);
  if p_num is not null and (p_num < 1 or p_num > 30) then raise exception 'El número va del 1 al 30'; end if;
  select x.id, x.status, x.feria_num, t.area into o
  from public.pos_orders x left join public.pos_tables t on t.id = x.table_id where x.id = p_order for update of x;
  if o.id is null then raise exception 'Pedido no encontrado'; end if;
  if o.status <> 'abierta' then raise exception 'Ese pedido ya no está abierto'; end if;
  if o.area is distinct from 'Feria' then raise exception 'El número es para los pedidos de la Feria'; end if;
  if o.feria_num is not distinct from p_num then return; end if;
  if p_num is not null then
    select public.pos_order_label(x.id) into otro from public.pos_orders x where x.status = 'abierta' and x.feria_num = p_num and x.id <> p_order limit 1;
    if otro is not null then raise exception 'El número % ya lo tiene %, que sigue abierta: elige otro', p_num, otro; end if;
  end if;
  begin
    update public.pos_orders set feria_num = p_num where id = p_order;
  exception when unique_violation then
    raise exception 'El número % se lo acaban de dar a otro pedido: elige otro', p_num;
  end;
  insert into public.pos_log (employee_id, action, order_id, detail) values (p_emp, 'feria_num', p_order, jsonb_build_object('num', p_num, 'antes', o.feria_num));
end $$;

-- Teléfono del cliente de un pedido para llevar (Edgar, 19/12): se pide al abrirlo, junto al nombre, para llamarlo o escribirle
-- cuando esté listo. Sale en la copia de caja y en «Clientes»; al cobrar, la ventana del cliente ya lo busca por ese número.
-- Vacío lo quita. Solo en un pedido para llevar abierto (el delivery tiene su ventana y la Feria, la del cliente). El registro
-- no guarda el número.
create or replace function public.pos_set_phone(p_emp bigint, p_pin text, p_order bigint, p_phone text)
returns text language plpgsql security definer set search_path = public as $$
declare o record; tel text := left(regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g'), 20);
        dig int := length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'));
begin
  perform public.pos_auth(p_emp, p_pin);
  if dig = 0 then tel := ''; end if;
  if dig > 0 and dig < 10 then raise exception 'Ese teléfono está incompleto: escribe los 11 números (por ejemplo 0414 1234567)'; end if;
  if dig > 15 then raise exception 'Ese teléfono tiene demasiados números'; end if;
  select id, kind, status, phone into o from public.pos_orders where id = p_order for update;
  if o.id is null then raise exception 'Pedido no encontrado'; end if;
  if o.status <> 'abierta' then raise exception 'Ese pedido ya no está abierto'; end if;
  if o.kind <> 'llevar' then raise exception 'Aquí se anota el teléfono de los pedidos para llevar'; end if;
  if o.phone is distinct from tel then
    update public.pos_orders set phone = tel where id = p_order;
    insert into public.pos_log (employee_id, action, order_id, detail)
    values (p_emp, 'telefono', p_order, jsonb_build_object('tenia', coalesce(o.phone, '') <> '', 'tiene', tel <> ''));
  end if;
  return coalesce(public.pos_tel_txt(tel), '');
end $$;

-- «Clientes» en la tablet (Edgar, 19/12: «alojemos ese número en una sección de la tablet… así yo puedo llamar fácilmente
-- desde el teléfono al solo presionar el número, ya sea normal o WhatsApp»): los pedidos para llevar, delivery y de la Feria
-- del día de turno, los abiertos primero y los más nuevos arriba, con el nombre, el teléfono, la hora en que pidió y la maid.
-- El teléfono va completo, así que solo lo ve quien cobra (la ficha del cliente se lo tapa a los demás: revisión del 14/12).
create or replace function public.pos_clientes_hoy(p_emp bigint, p_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare desde timestamptz := public.pos_turno_desde(public.pos_dia_turno(now())); r jsonb;
begin
  perform public.pos_auth_charge(p_emp, p_pin);
  select coalesce(jsonb_agg(x.j order by x.abierta desc, x.at desc, x.id desc), '[]'::jsonb) into r from (
    select o.id, o.status = 'abierta' as abierta, o.opened_at as at, jsonb_build_object(
      'id', o.id, 'kind', o.kind, 'n', o.day_number, 'feria', o.feria_num, 'abierta', o.status = 'abierta', 'at', o.opened_at,
      'label', public.pos_order_label(o.id),
      'name', nullif(trim(regexp_replace(coalesce(nullif(trim(c.name), ''),
                case when o.kind = 'delivery' and o.label ~ '^[0-9]+$' then '' else o.label end, ''), E'[[:cntrl:]\u2028\u2029]+', ' ', 'g')), ''),
      'tel', public.pos_tel_txt(ph.p), 'wa', public.pos_tel_wa(ph.p),
      'maid', public.pos_emp_name(o.opened_by), 'sin_datos', o.sin_datos <> '') as j
    from public.pos_orders o
    left join public.pos_tables t on t.id = o.table_id
    left join public.customers c on c.id = o.customer_id
    cross join lateral (select coalesce(nullif(trim(o.phone), ''), nullif(trim(c.phone), ''), c.wa_phone) as p) ph
    where o.opened_at >= desde and o.status <> 'anulada' and (o.kind in ('llevar', 'delivery') or t.area = 'Feria')
    order by o.opened_at desc limit 400) x;
  return r;
end $$;
-- Para saber rápido qué mesas se pasaron (los logros de «mesas de compañeras» no cuentan las que fueron suyas)
create index if not exists pos_log_pasar on public.pos_log (order_id) where action = 'pasar_mesa';

create or replace function public.pos_bill_text(p_order bigint, p_title text) returns text
language sql stable security definer set search_path = public as $$
  with t as (select * from public.pos_totals(p_order)), o as (select * from public.pos_orders where id = p_order),
       r as (select coalesce(o.rate, public.pos_rate()) as rate from o)
  select E'~^ICHIRAKU RAMEN\n~' || p_title || E'\n' ||
    -- Para llevar y delivery: el número que el cliente busca en la pantalla de pedidos listos, en grande (auditoría 30/11, S10)
    case when o.kind in ('llevar', 'delivery') and o.day_number is not null then '~^ORDEN #' || o.day_number || E'\n' else '' end ||
    -- Feria (Edgar, 14/12): el número que tiene el cliente, en grande
    case when o.feria_num is not null then '~^NÚMERO ' || o.feria_num || E'\n' else '' end ||
    public.pos_order_label(p_order) || '   ' || public.pos_now_txt() || E'\n=\n' ||
    case when coalesce((o.split ->> 'n')::int, 0) < 2 then
    coalesce((select string_agg(public.pos_line(trim_scale(g.q)::text || ' ' || g.name ||
                case when g.variant <> '' then ' ' || g.variant else '' end, public.pos_money(g.amt)) ||
                case when g.promo <> '' then E'\n  ' || g.promo else '' end, E'\n' order by g.first)
              from (select i.name, i.variant, i.promo, sum(i.qty) q, sum(i.qty * i.unit_price) amt, min(i.id) first
                    from public.pos_items i where i.order_id = p_order and i.status <> 'anulado'
                    group by i.name, i.variant, i.unit_price, i.promo) g), '') || E'\n=\n'
    else
    -- Cuenta dividida: una sección por persona con sus platos y lo que le toca pagar
    (select string_agg(
       '~^' || upper(public.pos_person_name(sp.person)) || E'\n' ||
       coalesce((select string_agg(public.pos_line(g.q || ' ' || g.name || case when g.variant <> '' then ' ' || g.variant else '' end,
                   public.pos_money(g.amt)), E'\n' order by g.first)
                 from (select u.name, u.variant, count(*) q, sum(u.price) amt, min(u.item_id) first
                       from public.pos_split_units(p_order) u where u.person = sp.person group by u.name, u.variant) g), '') || E'\n' ||
       case when sp.discount > 0 then public.pos_line('  Descuento', '-' || public.pos_money(sp.discount)) || E'\n' else '' end ||
       case when sp.service > 0 then public.pos_line('  Servicio ' || trim_scale(o.service_pct)::text || '%', public.pos_money(sp.service)) || E'\n' else '' end ||
       case when sp.delivery > 0 then public.pos_line('  Delivery', public.pos_money(sp.delivery)) || E'\n' else '' end ||
       '~^Ref ' || public.pos_money(sp.total) || E'\n' ||
       case when sp.paid >= sp.total - 0.02 and sp.total > 0 then E'~(PAGADO)\n'
            when r.rate is not null then '~Bs ' || public.pos_money(round((sp.total - sp.paid) * r.rate, 2)) || E'\n' else '' end ||
       E'=\n', '' order by case when sp.person = 0 then 99 else sp.person end)
     from public.pos_split(p_order) sp)
    end ||
    case when o.recargo > 0 then public.pos_line('Recargo PayPal', public.pos_money(o.recargo)) || E'\n' else '' end ||
    public.pos_line('Subtotal', 'Ref ' || public.pos_money(t.subtotal)) || E'\n' ||
    case when t.discount > 0 then public.pos_line('Descuento', '-Ref ' || public.pos_money(t.discount)) || E'\n' else '' end ||
    case when t.service > 0 then public.pos_line('Servicio ' || trim_scale(o.service_pct)::text || '%', 'Ref ' || public.pos_money(t.service)) || E'\n' else '' end ||
    case when t.delivery > 0 then public.pos_line('Delivery', 'Ref ' || public.pos_money(t.delivery)) || E'\n' else '' end ||
    E'=\n~^TOTAL  Ref ' || public.pos_money(t.total) || E'\n' ||
    case when r.rate is not null then E'~^Bs ' || public.pos_money(round(t.total * r.rate, 2)) || E'\n~(tasa ' || public.pos_money(r.rate) || E')\n=\n' else E'=\n' end ||
    case when t.paid > 0 and t.paid < t.total - 0.02 then public.pos_line('Pagado', 'Ref ' || public.pos_money(t.paid)) || E'\n' ||
      E'~^RESTA  Ref ' || public.pos_money(t.total - t.paid) || E'\n' else '' end ||
    coalesce((select 'Cliente: ' || c.name || case when coalesce(c.doc_id, '') <> '' then '  CI/RIF: ' || c.doc_id else '' end || E'\n'
              from public.customers c where c.id = o.customer_id and o.kind <> 'delivery'), '') ||
    case when o.kind = 'delivery' then 'Cliente: ' || o.label || case when o.phone <> '' then '  Tel: ' || o.phone else '' end ||
      case when o.address <> '' then E'\nDireccion: ' || o.address else '' end || E'\n' else '' end ||
    '~Precios con IVA incluido.'
  from t, o, r
$$;

create or replace function public.pos_precuenta(p_emp bigint, p_pin text, p_order bigint)
returns void language plpgsql security definer set search_path = public as $$
declare bloq text;
begin
  perform public.pos_auth(p_emp, p_pin);
  if not exists (select 1 from public.pos_orders where id = p_order) then raise exception 'Pedido no encontrado'; end if;
  -- (31/12) Lo que la laptop todavía no subió de esta cuenta (sinred.sql): la precuenta saldría sin lo pedido sin internet
  if to_regprocedure('public.pos_offline_bloqueo(bigint,text)') is not null then
    bloq := public.pos_offline_bloqueo(p_order, 'precuenta');
    if bloq is not null then raise exception '%', bloq; end if;
  end if;
  -- Dos toques seguidos (o dos tablets a la vez) imprimen una sola precuenta
  if exists (select 1 from public.pos_orders where id = p_order and precuenta_at > now() - interval '5 seconds') then return; end if;
  update public.pos_orders set precuenta_at = now(), precuenta_vieja = null where id = p_order;
  -- Las mesas de Edo (arriba) imprimen la precuenta en su propia impresora.
  perform public.pos_print(case when exists (select 1 from public.pos_orders o join public.pos_tables t on t.id = o.table_id where o.id = p_order and t.area = 'Edo')
                                then 'edo' else 'caja' end,
                           E'@logo\n' || public.pos_bill_text(p_order, 'PRECUENTA - no es factura') ||
                           -- (Edgar, 14/12) la maid que atendió la mesa: la dueña de la mesa (quien la abrió o a quien se la pasaron)
                           coalesce((select E'\n~Te atendió: ' || public.pos_emp_name(o.opened_by) from public.pos_orders o where o.id = p_order), ''));
  insert into public.pos_log (employee_id, action, order_id) values (p_emp, 'precuenta', p_order);
end $$;

-- p_payments: [{"method": "pago_movil", "amount": 1520.50, "reference": "1234"}, {"method": "efectivo_usd", "amount": 20}]
-- p_change_currency: en qué se entrega el vuelto si sobra ('REF' = dólares en efectivo, 'BS' = bolívares en efectivo).
-- p_partial = true: abono (por ejemplo, cada persona paga su parte); el pedido sigue abierto hasta completar.
drop function if exists public.pos_pay(bigint, text, bigint, jsonb, text);
-- Vuelto: en $ (REF), en Bs (BS) o mixto (MIX: los dólares enteros en efectivo y lo que sobra en bolívares)
create or replace function public.pos_give_change(p_order bigint, p_over numeric, p_cur text, p_rate numeric, p_emp bigint, p_sess bigint, p_person int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare usd numeric; rest numeric;
begin
  if coalesce(p_over, 0) <= 0.02 then return null; end if;
  if p_cur = 'MIX' and p_rate is not null and floor(p_over) >= 1 and p_over - floor(p_over) > 0.009 then
    usd := floor(p_over); rest := round(p_over - usd, 2);
    insert into public.pos_payments (order_id, method, currency, amount, amount_ref, reference, created_by, session_id, person)
    values (p_order, 'efectivo_usd', 'REF', -usd, -usd, 'vuelto', p_emp, p_sess, p_person);
    insert into public.pos_payments (order_id, method, currency, amount, amount_ref, rate, reference, created_by, session_id, person)
    values (p_order, 'efectivo_bs', 'BS', -round(rest * p_rate, 2), -rest, p_rate, 'vuelto', p_emp, p_sess, p_person);
    return jsonb_build_object('currency', 'MIX', 'amount', p_over, 'usd', usd, 'bs', round(rest * p_rate, 2));
  elsif p_cur = 'MOVIL' and p_rate is not null then
    -- El vuelto se le manda por pago móvil: sale de la cuenta del negocio, así el cierre del pago móvil cuadra
    insert into public.pos_payments (order_id, method, currency, amount, amount_ref, rate, reference, created_by, session_id, person)
    values (p_order, 'pago_movil', 'BS', -round(p_over * p_rate, 2), -p_over, p_rate, 'vuelto', p_emp, p_sess, p_person);
    return jsonb_build_object('currency', 'MOVIL', 'amount', round(p_over * p_rate, 2));
  elsif p_cur in ('BS', 'MIX') and p_rate is not null and not (p_cur = 'MIX' and p_over - floor(p_over) <= 0.009) then
    insert into public.pos_payments (order_id, method, currency, amount, amount_ref, rate, reference, created_by, session_id, person)
    values (p_order, 'efectivo_bs', 'BS', -round(p_over * p_rate, 2), -p_over, p_rate, 'vuelto', p_emp, p_sess, p_person);
    return jsonb_build_object('currency', 'BS', 'amount', round(p_over * p_rate, 2));
  end if;
  insert into public.pos_payments (order_id, method, currency, amount, amount_ref, reference, created_by, session_id, person)
  values (p_order, 'efectivo_usd', 'REF', -p_over, -p_over, 'vuelto', p_emp, p_sess, p_person);
  return jsonb_build_object('currency', 'REF', 'amount', p_over);
end $$;

-- El cliente deja el vuelto de propina: el dinero queda en la gaveta (mismo método con que pagó) y cuenta como propina
create or replace function public.pos_change_to_tip(p_order bigint, p_over numeric, p_method text, p_cur text, p_rate numeric, p_emp bigint, p_sess bigint, p_person int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare amt numeric;
begin
  if coalesce(p_over, 0) <= 0.02 then return null; end if;
  if p_method is null then raise exception 'No se sabe con qué pagó: elige otra forma de vuelto'; end if;
  amt := case when p_cur = 'BS' then round(p_over * p_rate, 2) else p_over end;
  insert into public.pos_payments (order_id, method, currency, amount, amount_ref, rate, reference, created_by, session_id, person)
  values (p_order, p_method, p_cur, -amt, -p_over, case when p_cur = 'BS' then p_rate end, 'vuelto>propina', p_emp, p_sess, p_person);
  insert into public.pos_payments (order_id, method, currency, amount, amount_ref, rate, reference, created_by, session_id, person, is_tip)
  values (p_order, p_method, p_cur, amt, p_over, case when p_cur = 'BS' then p_rate end, 'propina (vuelto)', p_emp, p_sess, p_person, true);
  return jsonb_build_object('currency', 'PROPINA', 'amount', p_over);
end $$;

-- Opinión del cliente: el recibo lleva un código QR con un enlace único del pedido (opinion.html?t=…) para calificar la
-- visita. La página y la pestaña Clientes › Opiniones de Gestión usan las funciones de opiniones.sql.
alter table public.gestion_settings add column if not exists opinion_qr boolean not null default true;      -- imprimir el QR en el recibo
alter table public.gestion_settings add column if not exists opinion_google text not null default '';       -- enlace de reseñas de Google
alter table public.gestion_settings add column if not exists opinion_alerta boolean not null default true;  -- 1–2 estrellas: alerta al correo
create table if not exists public.opiniones (
  order_id    bigint primary key references public.pos_orders(id) on delete cascade,
  token       text not null unique,
  created_at  timestamptz not null default now(),   -- cuando se imprimió el recibo con el QR
  rating      int check (rating between 1 and 5),
  comment     text not null default '' check (length(comment) <= 500),
  name        text not null default '' check (length(name) <= 60),
  phone       text not null default '' check (length(phone) <= 30),
  answered_at timestamptz,
  updated_at  timestamptz,
  edits       int not null default 0
);
create index if not exists opiniones_created_idx on public.opiniones (created_at);
alter table public.opiniones enable row level security;   -- sin políticas: solo se usa a través de las funciones
revoke all on public.opiniones from anon, authenticated;

-- Quién atendió el pedido, para el recibo y la página de opinión: quienes anotaron platos que no se anularon (como en las
-- misiones), primero quien abrió la mesa y después quien anotó más; hasta 3 nombres, como salen en la tablet (pos_emp_name)
create or replace function public.opinion_atendio(p_order bigint) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(b.nombre order by b.orden) filter (where b.orden <= 3), '{}') from (
    select a.nombre, row_number() over (order by a.abrio desc, a.n desc, a.primero) as orden from (
      select replace(public.pos_emp_name(i.created_by), '|', '/') as nombre, bool_or(i.created_by = o.opened_by) as abrio, count(*) as n, min(i.id) as primero
      from public.pos_items i join public.pos_orders o on o.id = i.order_id
      where i.order_id = p_order and i.status <> 'anulado' and i.created_by is not null
      group by i.created_by) a
    where coalesce(a.nombre, '') <> '') b $$;
revoke execute on function public.opinion_atendio(bigint) from anon, public, authenticated;

-- Las líneas del QR para el final del recibo ('' si está apagado en Gestión, si el puente aún no sabe imprimir QR
-- —el enlace saldría como texto— o si fue consumo de un empleado a su cuenta).
-- Con el puente nuevo (resena) va el bloque «¿Te gusta Ichiraku?» con quién atendió, las estrellas y el QR (Edgar, 25/11):
-- «@resena enlace nombre|nombre». Con el viejo, el texto y el QR solos, como antes.
create or replace function public.opinion_qr(p_order bigint) returns text
language plpgsql security definer set search_path = public as $$
declare tk text; enlace text;
begin
  -- Privacidad (privacidad.html): el nombre y WhatsApp que dejaron para que los contacten se borran a los 12 meses
  update public.opiniones set name = '', phone = '' where answered_at < now() - interval '12 months' and (name <> '' or phone <> '');
  if not coalesce((select opinion_qr from public.gestion_settings limit 1), false) then return ''; end if;
  if coalesce((select value ->> 'qr' from public.pos_kv where key = 'bridge_status'), '') <> 'true' then return ''; end if;
  if not exists (select 1 from public.pos_payments where order_id = p_order and method <> 'cuenta' and not is_tip) then return ''; end if;
  insert into public.opiniones (order_id, token) values (p_order, translate(encode(extensions.gen_random_bytes(9), 'base64'), '+/', '-_'))
  on conflict (order_id) do nothing;
  select token into tk from public.opiniones where order_id = p_order;
  enlace := 'https://ichiraku-corp.github.io/menu-restaurante/opinion.html?t=' || tk;
  if coalesce((select value ->> 'resena' from public.pos_kv where key = 'bridge_status'), '') = 'true' then
    return E'\n\n@resena ' || enlace || coalesce(' ' || nullif(array_to_string(public.opinion_atendio(p_order), '|'), ''), '');
  end if;
  return E'\n\n~Como te fue? Cuentanos en 1 minuto\n@qr ' || enlace;
end $$;
revoke execute on function public.opinion_qr(bigint) from anon, public, authenticated;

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
    if coalesce(p.method, '') not in ('efectivo_usd', 'zelle', 'binance', 'paypal', 'efectivo_bs', 'pago_movil', 'punto_juridico', 'punto_natural',
                                      'punto_debito', 'punto_credito', 'cuenta', 'yummy') then
      raise exception 'Método de pago no válido: %', coalesce(nullif(p.method, ''), 'vacío');
    end if;
    if p.method = 'cuenta' and coalesce(p.tip, false) then raise exception 'La propina no puede ir a cuenta'; end if;
    -- Yummy (revisión del 14/12): solo en los pedidos de Yummy y nunca como propina. Yummy le paga al local lo del pedido; anotado
    -- en otra cuenta, o como propina que se reparte al equipo, el cierre no lo revisa y el dinero no entra nunca.
    if p.method = 'yummy' and coalesce(p.tip, false) then raise exception 'La propina no puede ir por Yummy'; end if;
    -- (lo cobrado sin internet entra igual, para no trabar la subida: lo revisa el cierre)
    if p.method = 'yummy' and coalesce(o.channel, '') <> 'yummy' and not coalesce(p_offline, false) then
      raise exception 'Yummy solo se usa en los pedidos de Yummy (Delivery → Nuevo delivery → Yummy)';
    end if;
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
      -- Dos cajas cargando a la misma persona a la vez (auditoría del 17/12): se la toma con candado antes de mirar su tope,
      -- así la segunda espera a la primera y ya ve ese consumo (antes las dos pasaban y juntas superaban el tope)
      perform 1 from public.employees where id = p.tab_employee_id for no key update;
      -- (el tope cuenta lo que debe sin los adelantos de sueldo pendientes: pos_tab_comidas)
      if public.pos_tab_comidas(p.tab_employee_id) + ref > (select tab_limit from public.employees where id = p.tab_employee_id) + 0.009 then
        raise exception '% llegaría a Ref % de deuda en comidas y su tope es Ref %: que abone primero', public.pos_emp_name(p.tab_employee_id),
          public.pos_money(public.pos_tab_comidas(p.tab_employee_id) + ref), public.pos_money((select tab_limit from public.employees where id = p.tab_employee_id));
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
      -- PayPal con el recargo del cliente (Edgar 14/12): puede haber llegado hasta 6 % más. El cobro queda por la cuenta y, ya
      -- cobrada, lo de más pasa a ser su recargo (pos_recargos_paypal, al final de este cobro)
      if abs(inc.amount - round(p.amount, 2)) > 0.01 and not (p.method = 'paypal' and public.pos_paypal_recargo_ok(p.amount, inc.amount)) then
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
    seen := case when coalesce(p_offline, false) then public.pos_es_caja(p.device) else public.pos_es_caja(devname) end;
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
  -- Un PayPal elegido que llegó con el recargo del cliente (Edgar 14/12): con la cuenta ya cobrada, el recargo queda en ella y sale en el recibo
  perform public.pos_recargos_paypal(p_order);
  if p_offline then update public.pos_payments set created_at = p_at where order_id = p_order and created_at = now();
  else
  -- Recibo: el shiba arriba (como la precuenta) y el QR de opinión abajo; la comanda de cocina no lleva el shiba
  perform public.pos_print('caja', E'@logo\n' || public.pos_bill_text(p_order, 'RECIBO - no es factura fiscal') || E'\n=\n' ||
    coalesce((select string_agg(public.pos_line(case when p2.person is not null then 'P' || p2.person || ' ' else '' end || case when p2.is_tip then 'Propina ' else '' end || case p2.method when 'efectivo_usd' then 'Efectivo $' when 'efectivo_bs' then 'Efectivo Bs'
               when 'pago_movil' then 'Pago movil' when 'punto_juridico' then 'Punto juridico' when 'punto_natural' then 'Punto natural'
               when 'punto_debito' then 'Punto debito' when 'punto_credito' then 'Punto credito'
               else initcap(p2.method) end || case when p2.reference = 'vuelto' then ' (vuelto)' else '' end,
             case when p2.currency = 'BS' then 'Bs ' else 'Ref ' end || public.pos_money(p2.amount)), E'\n' order by p2.id)
     from public.pos_payments p2 where p2.order_id = p_order and p2.reference <> 'vuelto>propina'), public.pos_line('Sin pago', 'Ref 0,00')) || public.opinion_qr(p_order));
  end if;
  insert into public.pos_log (employee_id, action, order_id, detail) values (p_emp, case when p_offline then 'cobrar_sin_internet' else 'cobrar' end, p_order, jsonb_build_object('total', t.total));
  return jsonb_build_object('total', t.total, 'paid', paid, 'rest', 0, 'change', chg, 'closed', true, 'session', sess);
end $$;
revoke execute on function public.pos_pay_core(bigint, bigint, jsonb, text, boolean, timestamptz, boolean, jsonb) from anon, public, authenticated;

-- p_sello: la casilla «Tarjeta entregada» (un sello por compra). null = no se toca (las tablets viejas no la mandan).
drop function if exists public.pos_pay(bigint, text, bigint, jsonb, text, boolean);
-- Pedido de Yummy: abierto como Yummy o cobrado con Yummy (no lleva sello de la tarjeta de puntos)
create or replace function public.pos_es_yummy(p_order bigint) returns boolean
language sql stable set search_path = public as $$
  select coalesce((select o.channel = 'yummy' from public.pos_orders o where o.id = p_order), false)
      or exists (select 1 from public.pos_payments y where y.order_id = p_order and y.method = 'yummy')
$$;
revoke execute on function public.pos_es_yummy(bigint) from anon, public, authenticated;

-- Auditoría del 30/11:
--   p_op (K2): número de la operación. Si el mismo cobro llega dos veces (la respuesta se perdió en un corte y se repitió), se
--     anota una sola vez y devuelve lo de la primera, con «repetido». Antes, repetir el abono de una persona cerraba la mesa.
--   p_total y p_rate (K10): lo que mostraba la ventana de cobro (lo que faltaba por cobrar de la cuenta) y la tasa con que se
--     calculó. Si mientras tanto otra tablet agregó un plato, se abonó algo o cambió la tasa (y se paga o se da vuelto en
--     bolívares), se rechaza con «La cuenta cambió: revísala» y la tablet vuelve a leer la cuenta.
--   p_sin_datos (K9): el cliente no quiso dar sus datos; el motivo queda en el pedido y el cierre los cuenta.
drop function if exists public.pos_pay(bigint, text, bigint, jsonb, text, boolean, boolean);
create or replace function public.pos_pay(p_emp bigint, p_pin text, p_order bigint, p_payments jsonb, p_change_currency text default 'REF', p_partial boolean default false,
                                          p_sello boolean default null, p_op text default null, p_total numeric default null, p_rate numeric default null,
                                          p_sin_datos text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb; prev jsonb; tv record; rt numeric; motivo text := nullif(trim(coalesce(p_sin_datos, '')), ''); bloq text;
begin
  perform public.pos_auth_charge(p_emp, p_pin);
  prev := public.pos_op_visto(p_op, 'cobro');
  if prev is not null then return prev; end if;
  -- (31/12) La laptop todavía tiene un cobro o platos de esta cuenta hechos sin internet (sinred.sql): desde cualquier tablet o
  -- teléfono se cobraba otra vez (dos pagos) o se cobraba sin esos platos. Se cobra cuando la laptop termine de subirlos.
  if to_regprocedure('public.pos_offline_bloqueo(bigint,text)') is not null then
    bloq := public.pos_offline_bloqueo(p_order, 'cobrar');
    if bloq is not null then raise exception '%', bloq; end if;
  end if;
  if motivo is not null and length(motivo) < 3 then raise exception 'Escribe el motivo por el que el cliente no da sus datos'; end if;
  -- Bloqueado mientras se compara: lo que cambie otra tablet espera a este cobro
  perform 1 from public.pos_orders where id = p_order for update;
  if p_total is not null then
    select * into tv from public.pos_totals(p_order);
    if tv.total is not null and abs(round(tv.total - tv.paid, 2) - round(p_total, 2)) > 0.009 then
      raise exception 'La cuenta cambió: revísala (ahora falta Ref %)', public.pos_money(tv.total - tv.paid);
    end if;
  end if;
  rt := public.pos_rate();
  if p_rate is not null and rt is distinct from round(p_rate, 4)
     and (coalesce(p_change_currency, '') in ('BS', 'MIX', 'MOVIL')
          or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p_payments) = 'array' then p_payments else '[]'::jsonb end) x
                     where x ->> 'method' in ('efectivo_bs', 'pago_movil', 'punto_juridico', 'punto_natural', 'punto_debito', 'punto_credito'))) then
    raise exception 'La cuenta cambió: revísala (la tasa ahora es % Bs por €)', coalesce(replace(trim_scale(rt)::text, '.', ','), 'ninguna');
  end if;
  r := public.pos_pay_core(p_emp, p_order, p_payments, p_change_currency, p_partial, now(), false);
  -- Un sello por compra de Ref 20 o más: por debajo no se anota aunque llegue marcado. Los pedidos de Yummy no llevan sello.
  if p_sello is not null then
    update public.pos_orders set sello = p_sello and (select t.total from public.pos_totals(p_order) t) >= 19.995 and not public.pos_es_yummy(p_order)
    where id = p_order;
  end if;
  if motivo is not null then
    update public.pos_orders set sin_datos = left(motivo, 120) where id = p_order and customer_id is null;
    if found then
      insert into public.pos_log (employee_id, action, order_id, detail) values (p_emp, 'cobro_sin_datos', p_order, jsonb_build_object('motivo', left(motivo, 120)));
    end if;
  end if;
  if p_op is not null then update public.pos_ops set result = r where id = p_op; end if;
  return r;
end $$;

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
  -- A cocina si le había salido algo de este pedido (desde el 19/12 su comanda lleva todo: Edgar, en el evento)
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

-- ---------------------------------------------------------------- Tasa del día
-- p_date: «fecha valor» del BCV (publica en la tarde la tasa del día siguiente). Solo el puente puede fijarla;
-- desde la sala siempre es la de hoy.
-- p_usd: el dólar BCV del mismo día (solo lo manda la laptop; si no viene, queda el que estaba).
drop function if exists public.pos_set_rate(numeric, text, bigint, text);
drop function if exists public.pos_set_rate(numeric, text, bigint, text, date);
create or replace function public.pos_set_rate(p_rate numeric, p_source text default 'bcv', p_emp bigint default null, p_pin text default null, p_date date default null,
                                               p_usd numeric default null)
returns void language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'America/Caracas')::date; bcv numeric; mano boolean := coalesce(public.staff_role(), '') <> 'impresora'; usd numeric;
begin
  if mano then perform public.pos_auth_charge(p_emp, p_pin);
  elsif p_date is not null and p_date between d - 7 and d + 7 then d := p_date; end if;
  if coalesce(p_rate, 0) <= 0 or not public.pos_num_ok(p_rate) then raise exception 'Tasa no válida'; end if;
  -- K7 (auditoría del 30/11): la tasa escrita a mano no se aleja más de 20 % de la última del BCV (la que trae la laptop, de
  -- los últimos 30 días). Antes «289.561» se guardaba como 289 mil y todo lo de bolívares, también la carta, salía mil veces
  -- más caro. La del BCV que trae la laptop entra siempre (puede saltar de verdad).
  if mano then
    select eur into bcv from public.pos_rates where source like 'bcv%' and rate_date <= d and rate_date > d - 30 order by rate_date desc limit 1;
    if bcv is not null and abs(p_rate - bcv) > bcv * 0.2 then
      raise exception 'La tasa % Bs por € se aleja más de 20 %% de la última del BCV (%): revisa cómo la escribiste',
        replace(trim_scale(round(p_rate, 4))::text, '.', ','), replace(trim_scale(bcv)::text, '.', ',');
    end if;
  end if;
  -- El dólar solo desde la laptop y si tiene sentido junto al euro del mismo día (el euro vale entre 0,8 y 2 dólares)
  if not mano and p_usd is not null and public.pos_num_ok(p_usd) and p_usd between p_rate * 0.5 and p_rate * 1.25 then usd := round(p_usd, 4); end if;
  insert into public.pos_rates (rate_date, eur, usd, source, updated_at)
  values (d, round(p_rate, 4), usd, coalesce(p_source, 'manual'), now())
  on conflict (rate_date) do update set eur = excluded.eur, usd = coalesce(excluded.usd, pos_rates.usd), source = excluded.source, updated_at = now();
  insert into public.pos_log (employee_id, action, detail) values (p_emp, 'tasa', jsonb_strip_nulls(jsonb_build_object('eur', p_rate, 'usd', usd, 'fuente', p_source, 'fecha', d)));
end $$;

-- ---------------------------------------------------------------- Caja
create or replace function public.pos_cash_open(p_emp bigint, p_pin text, p_usd numeric default 0, p_bs numeric default 0)
returns bigint language plpgsql security definer set search_path = public as $$
declare sid bigint; ab timestamptz;
begin
  perform public.pos_auth_charge(p_emp, p_pin);
  select opened_at into ab from public.pos_sessions where status = 'abierta';
  -- K4: si la que sigue abierta es de un turno anterior, se dice de qué día es
  if found and public.pos_caja_vieja(ab) then
    raise exception 'La caja del % sigue abierta: ciérrala con el conteo antes de abrir la de hoy', to_char(ab at time zone 'America/Caracas', 'DD/MM');
  end if;
  if found then raise exception 'La caja ya está abierta'; end if;
  if coalesce(p_usd, 0) < 0 or coalesce(p_bs, 0) < 0 or not public.pos_num_ok(coalesce(p_usd, 0)) or not public.pos_num_ok(coalesce(p_bs, 0)) then
    raise exception 'Fondo de caja no válido';
  end if;
  insert into public.pos_sessions (opened_by, opening_usd, opening_bs) values (p_emp, coalesce(p_usd, 0), coalesce(p_bs, 0)) returning id into sid;
  insert into public.pos_log (employee_id, action, detail) values (p_emp, 'abrir_caja', jsonb_build_object('fondo_usd', p_usd, 'fondo_bs', p_bs));
  return sid;
end $$;

-- Cierre ciego de verdad (dueño, 29/11, c2): el primer conteo del efectivo, con quién y a qué hora, se guarda en la base antes
-- de que la tablet reciba lo esperado (pos_cash_blind). Hasta entonces pos_cash_summary no entrega a las tablets nada con lo que
-- se saque el efectivo esperado. El correo del cierre muestra ese primer conteo junto al final.
alter table public.pos_sessions add column if not exists blind_count jsonb;
alter table public.pos_sessions add column if not exists blind_at timestamptz;
alter table public.pos_sessions add column if not exists blind_by bigint references public.employees(id) on delete set null;
-- Lo esperado en la gaveta cuando se guardó ese primer conteo (auditoría del 30/11, K3): si después se cobra o sale efectivo, el
-- correo compara las diferencias (conteo menos esperado) y no los conteos, que cambian de verdad
alter table public.pos_sessions add column if not exists blind_expected jsonb;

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
revoke execute on function public.pos_salidas(bigint) from anon, public, authenticated;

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
    -- Las cajas en las que se cobró en este turno (con dos, el cierre pide contar las dos gavetas juntas: 12/12)
    'cajas', (select coalesce(jsonb_agg(x.d order by x.d), '[]'::jsonb)
              from (select min(trim(p.device)) d from public.pos_payments p
                    where p.session_id = s.id and public.pos_es_caja(p.device) and p.method <> 'cuenta'
                    group by lower(trim(p.device))) x),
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
revoke execute on function public.pos_cash_summary_core(bigint) from anon, public, authenticated;

create or replace function public.pos_cash_summary(p_session bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s record; r jsonb;
begin
  if not (public.pos_is_device() or public.can_manage()) then raise exception 'Sin permiso'; end if;
  select * into s from public.pos_sessions where id = coalesce(p_session, (select id from public.pos_sessions where status = 'abierta'));
  if s.id is null then return null; end if;
  -- Las tablets solo ven el arqueo de la caja abierta (o el de la que pos_cash_close acaba de cerrar en esta misma
  -- operación: su closed_at es now()). Los turnos anteriores, solo Gestión (revisión del 25/11).
  if not public.can_manage() and s.status <> 'abierta' and s.closed_at is distinct from now() then raise exception 'Sin permiso'; end if;
  r := public.pos_cash_summary_core(s.id);
  -- Cierre ciego: mientras no esté guardado el primer conteo, a las tablets no les llega el efectivo cobrado ni sus pagos, ni
  -- las ventas, el servicio o el delivery del turno (con ellos y lo demás se sacaba el efectivo esperado). Lo de banco y
  -- divisas digitales sí: se revisa contra el teléfono y el lote del punto.
  if not public.can_manage() and s.status = 'abierta' and s.blind_at is null then
    r := r || jsonb_build_object(
      'methods', coalesce(r -> 'methods', '{}'::jsonb) - 'efectivo_usd' - 'efectivo_bs',
      'payments', (select coalesce(jsonb_agg(x.v order by x.n), '[]'::jsonb) from jsonb_array_elements(coalesce(r -> 'payments', '[]'::jsonb)) with ordinality x(v, n)
                   where x.v ->> 'method' not in ('efectivo_usd', 'efectivo_bs')),
      'sales', null, 'service', null, 'delivery', null, 'ciego', true);
  end if;
  return r;
end $$;

-- Guarda el primer conteo del efectivo de un turno (solo la primera vez): lo llaman pos_cash_blind, la vista previa y el cierre.
create or replace function public.pos_cash_blind_save(p_session bigint, p_emp bigint, p_counted jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare c jsonb := '{}'::jsonb; k text; v jsonb;
begin
  foreach k in array array['efectivo_usd', 'efectivo_bs'] loop
    v := case when jsonb_typeof(p_counted) = 'object' then p_counted -> k end;
    c := c || jsonb_build_object(k, case when jsonb_typeof(v) = 'number' and public.pos_num_ok((v #>> '{}')::numeric, 1e12) then v else 'null'::jsonb end);
  end loop;
  -- K3: junto al conteo, lo esperado en la gaveta en ese momento (fondo + lo cobrado en efectivo − vueltos y salidas)
  update public.pos_sessions s set blind_count = c, blind_at = now(), blind_by = p_emp,
    blind_expected = jsonb_build_object(
      'efectivo_usd', round(s.opening_usd + coalesce((select sum(p.amount) from public.pos_payments p where p.session_id = s.id and p.method = 'efectivo_usd'), 0), 2),
      'efectivo_bs', round(s.opening_bs + coalesce((select sum(p.amount) from public.pos_payments p where p.session_id = s.id and p.method = 'efectivo_bs'), 0), 2))
  where s.id = p_session and s.blind_at is null;
  if found then insert into public.pos_log (employee_id, action, detail) values (p_emp, 'conteo_ciego', c); end if;
end $$;
revoke execute on function public.pos_cash_blind_save(bigint, bigint, jsonb) from anon, public, authenticated;

-- Con pedidos abiertos no se revisa el cierre (auditoría del 30/11, K3): el conteo ciego se gastaba si alguien tocaba «Revisar»
-- antes de tiempo, y todo lo cobrado después salía en rojo en el correo. Lo usan pos_cash_blind y la vista previa.
create or replace function public.pos_revisar_listo(p_session bigint) returns void
language plpgsql stable set search_path = public as $$
declare n int := public.pos_abiertos_turno(p_session);
begin
  if n = 1 then raise exception 'Hay 1 pedido abierto: cóbralo o anúlalo antes de revisar el cierre (al revisar se guarda el conteo)'; end if;
  if n > 1 then raise exception 'Hay % pedidos abiertos: cóbralos o anúlalos antes de revisar el cierre (al revisar se guarda el conteo)', n; end if;
end $$;
revoke execute on function public.pos_revisar_listo(bigint) from anon, public, authenticated;

-- La cajera terminó de contar el efectivo sin ver lo esperado («Revisar y enviar»): se guarda ese primer conteo y desde ese
-- momento la tablet recibe todo el arqueo. Si ya estaba guardado no se cambia: lo que se escriba después es el conteo final y
-- el correo muestra los dos.
create or replace function public.pos_cash_blind(p_emp bigint, p_pin text, p_counted jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare s record;
begin
  perform public.pos_auth_charge(p_emp, p_pin);
  select * into s from public.pos_sessions where status = 'abierta' for update;
  if s.id is null then raise exception 'La caja no está abierta'; end if;
  perform public.pos_revisar_listo(s.id);
  perform public.pos_cash_blind_save(s.id, p_emp, p_counted);
  return public.pos_cash_summary(s.id);
end $$;
revoke execute on function public.pos_cash_blind(bigint, text, jsonb) from anon, public;
grant execute on function public.pos_cash_blind(bigint, text, jsonb) to authenticated;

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
      select case p.method when 'punto_juridico' then 'juridico' when 'punto_natural' then 'natural'
                           when 'punto_debito' then 'debito' when 'punto_credito' then 'credito' when 'pago_movil' then 'pago_movil'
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
drop trigger if exists daily_sales_caja on public.daily_sales;
create trigger daily_sales_caja after delete on public.daily_sales
  for each row execute function public.daily_sales_caja();
revoke execute on function public.daily_sales_caja() from public, anon, authenticated;

-- ---------------------------------------------------------------- Reporte detallado del cierre (para el correo)
alter table public.gestion_settings add column if not exists report_emails text not null default '';
create table if not exists public.pos_reports (
  id         bigint generated always as identity primary key,
  session_id bigint references public.pos_sessions(id) on delete cascade,
  recipients text not null,
  data       jsonb not null,
  status     text not null default 'pendiente' check (status in ('pendiente', 'enviado', 'error')),
  attempts   int  not null default 0,
  error      text not null default '',
  created_at timestamptz not null default now(),
  sent_at    timestamptz
);
alter table public.pos_reports enable row level security;
drop policy if exists "manage pos_reports" on public.pos_reports;
create policy "manage pos_reports" on public.pos_reports for select to authenticated using (public.can_manage());
revoke all on public.pos_reports from anon;

-- Lo hecho sin internet en el turno (dueño, 29/11, c1): cuántas comandas y cobros subió la laptop y lo que las tablets le dejaron
-- y todavía no subió. Las tablas son de sinred.sql (se instala después): plpgsql para no pedirlas al crear la función.
create or replace function public.pos_sinred_resumen(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if to_regclass('public.pos_offline_tablet') is null or to_regclass('public.pos_offline_entries') is null then return null; end if;
  return jsonb_build_object(
    'comandas', (select count(*) from public.pos_offline_entries where kind = 'comanda' and sent_at between p_from and p_to),
    'cobros', (select count(*) from public.pos_offline_entries where kind = 'pago' and sent_at between p_from and p_to),
    'cobrado', (select coalesce(round(sum((payload ->> 'total')::numeric), 2), 0) from public.pos_offline_entries
                where kind = 'pago' and sent_at between p_from and p_to and coalesce(payload ->> 'total', '') ~ '^-?\d{1,9}(\.\d+)?$'),
    'faltan', (select coalesce(jsonb_agg(jsonb_build_object('at', t.at, 'kind', t.kind, 'label', t.label, 'total', t.total, 'items', t.items,
                 'device', t.device, 'by', public.pos_emp_name(t.employee_id)) order by t.at), '[]'::jsonb)
               from public.pos_offline_tablet t where t.at between p_from and p_to
                 and not exists (select 1 from public.pos_offline_entries e where e.uuid = t.uuid)));
end $$;
revoke execute on function public.pos_sinred_resumen(timestamptz, timestamptz) from anon, public, authenticated;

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
                 from public.pos_payments p where p.session_id = p_session and not public.pos_es_caja(p.device) and p.amount > 0),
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

-- Quien envía (el servidor con la función «correo», o la laptop como respaldo) aparta cada reporte por 5 minutos:
-- así dos no mandan el mismo correo. p_min_age: la laptop solo toma los que llevan un rato sin salir, pero
-- únicamente si el servidor está enviando de verdad (el último correo que salió lo envió el servidor). Si no
-- (por ejemplo, faltan las claves del correo en Supabase), la laptop envía al momento: la cajera apaga la
-- laptop poco después de cerrar y el cierre no puede quedarse esperando hasta el día siguiente.
alter table public.pos_reports add column if not exists claimed_at timestamptz;
alter table public.pos_reports add column if not exists sent_by text not null default '';   -- 'servidor' o 'laptop'
drop function if exists public.pos_report_next();
create or replace function public.pos_report_next(p_min_age int default 0) returns setof public.pos_reports
language plpgsql security definer set search_path = public as $$
declare espera int := greatest(coalesce(p_min_age, 0), 0);
begin
  -- El puente, la función correo o Gestión; el dueño solo con la verificación en dos pasos (revisión del 25/11)
  if not (coalesce(auth.jwt() ->> 'role', '') = 'service_role' or coalesce(public.staff_role(), '') = 'impresora' or public.can_manage()) then raise exception 'Sin permiso'; end if;
  if espera > 0 and coalesce((select sent_by from public.pos_reports where status = 'enviado' and sent_at is not null order by sent_at desc, id desc limit 1), '') <> 'servidor' then
    espera := 0;
  end if;
  return query update public.pos_reports r set claimed_at = now()
    where r.id in (select x.id from public.pos_reports x
                   where (x.status = 'pendiente' or (x.status = 'error' and x.attempts < 10))
                     and (x.claimed_at is null or x.claimed_at < now() - interval '5 minutes')
                     -- si ya falló un intento, la laptop no espera: muchas noches se apaga a los pocos minutos del cierre
                     and (x.status = 'error' or x.created_at <= now() - make_interval(secs => espera))
                   order by x.id limit 5 for update skip locked)
    returning r.*;
end $$;
create or replace function public.pos_report_done(p_id bigint, p_ok boolean, p_error text default '') returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (coalesce(auth.jwt() ->> 'role', '') = 'service_role' or coalesce(public.staff_role(), '') = 'impresora' or public.can_manage()) then raise exception 'Sin permiso'; end if;
  update public.pos_reports set status = case when p_ok then 'enviado' else 'error' end, attempts = attempts + 1, claimed_at = null,
    error = case when p_ok then '' else left(coalesce(p_error, ''), 300) end, sent_at = case when p_ok then now() end,
    sent_by = case when not p_ok then sent_by when coalesce(auth.jwt() ->> 'role', '') = 'service_role' then 'servidor' else 'laptop' end
  where id = p_id;
end $$;

-- p_counted: {"efectivo_usd": 120, "efectivo_bs": 3500, "pago_movil": 15000, "punto_debito": 8000, ...} (en su moneda)
-- Conteo obligatorio (aprobado por Edgar el 3/12): no se cierra sin contar efectivo $, efectivo Bs, punto débito y pago móvil
-- (0 vale, vacío no). El mensaje dice cuáles faltan. Antes la tablet preguntaba «¿Seguir así?» y se cerraba sin contarlos.
create or replace function public.pos_cash_close(p_emp bigint, p_pin text, p_counted jsonb, p_notes text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare s record; sm jsonb; exp jsonb; body text; d date; k text; rcp text; d1 date; d2 date; falta text[];
  names jsonb := '{"efectivo_usd":"Efectivo $","zelle":"Zelle","binance":"Binance","paypal":"PayPal","efectivo_bs":"Efectivo Bs",
                   "pago_movil":"Pago movil","punto_juridico":"Punto juridico","punto_natural":"Punto natural",
                   "punto_debito":"Punto debito","punto_credito":"Punto credito","cuenta":"A cuenta","yummy":"Yummy (por cobrar)"}';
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
  -- (12/12: el lote de cada punto, jurídico y natural, por separado)
  from (values (1, 'efectivo_usd', 'Efectivo $'), (2, 'efectivo_bs', 'Efectivo Bs'), (3, 'punto_juridico', 'Punto jurídico'), (4, 'punto_natural', 'Punto natural'),
               (5, 'pago_movil', 'Pago móvil')) m(o, k, n)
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
  foreach k in array array['efectivo_usd', 'efectivo_bs', 'pago_movil', 'punto_juridico', 'punto_natural', 'punto_debito', 'punto_credito', 'zelle', 'binance', 'paypal'] loop
    if coalesce((exp ->> k)::numeric, 0) = 0 and not (coalesce(p_counted, '{}'::jsonb) ? k) then continue; end if;
    body := body || public.pos_line(names ->> k || case when k in ('efectivo_bs', 'pago_movil', 'punto_juridico', 'punto_natural', 'punto_debito', 'punto_credito') then ' (Bs)' else ' ($)' end,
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
  select k, coalesce(array_position(array['efectivo_usd', 'efectivo_bs', 'pago_movil', 'punto_juridico', 'punto_natural', 'punto_debito', 'punto_credito',
                                          'zelle', 'binance', 'paypal'], k), 99),
         k in ('efectivo_bs', 'pago_movil', 'punto_juridico', 'punto_natural', 'punto_debito', 'punto_credito'),
         (s.counted ->> k)::numeric - coalesce((s.expected ->> k)::numeric, 0),
         ((s.counted ->> k)::numeric - coalesce((s.expected ->> k)::numeric, 0))
           / case when k in ('efectivo_bs', 'pago_movil', 'punto_juridico', 'punto_natural', 'punto_debito', 'punto_credito') then nullif(r.rt, 0) else 1 end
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

create or replace function public.pos_alerts_seen(p_emp bigint, p_pin text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.pos_auth_charge(p_emp, p_pin);
  update public.pos_payments set alert_seen = true where not alert_seen;
  insert into public.pos_log (employee_id, action) values (p_emp, 'avisos_vistos');
end $$;

-- ---- Salidas de caja (solo efectivo) y mesas abiertas por error
-- Fotos de facturas (salidas de caja y mercancía que llegó). La imagen vive en el bucket privado «facturas»
-- (supabase/facturas.sql); aquí queda a qué corresponde. Solo el dueño las ve, en Gestión.
create table if not exists public.pos_facturas (
  id          bigserial primary key,
  kind        text not null check (kind in ('salida', 'compra')),
  path        text not null unique,
  payment_id  bigint references public.pos_payments(id) on delete set null,
  detail      jsonb not null default '{}'::jsonb,
  created_by  bigint references public.employees(id),
  session_id  bigint references public.pos_sessions(id),
  created_at  timestamptz not null default now()
);
alter table public.pos_facturas enable row level security;
revoke all on public.pos_facturas from anon, authenticated;
-- Ruta que arma la caja: «AAAA-MM/32 letras hexadecimales.jpg» (nada más se acepta)
create or replace function public.pos_factura_ok(p text) returns boolean
language sql immutable set search_path = public as $$ select coalesce(p ~ '^[0-9]{4}-[0-9]{2}/[0-9a-f]{32}\.jpg$', false) $$;

-- p_adelanto_de: «Salida de caja · adelanto» (auditoría del 3/12, D9): el adelanto de sueldo que se le da de la gaveta a esa
-- persona. Además de la salida, queda en su cuenta (pos_tab_moves «adelanto», como los que se anotan en Equipo › Cuentas) para
-- descontárselo del bono del servicio o de la quincena, y no se resta como gasto en Ganancia, el Resumen ni los indicadores (ya está
-- dentro de la nómina). El motivo lo pone la base: «Adelanto de sueldo a …».
drop function if exists public.pos_cash_out(bigint, text, text, numeric, text);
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
-- Salir de una mesa abierta por error (sin platos ni pagos): se borra sin dejar rastro de «anulada»
create or replace function public.pos_drop_empty(p_emp bigint, p_pin text, p_order bigint) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform public.pos_auth(p_emp, p_pin);
  delete from public.pos_orders o where o.id = p_order and o.status = 'abierta'
    and not exists (select 1 from public.pos_items i where i.order_id = o.id)
    and not exists (select 1 from public.pos_payments p where p.order_id = o.id);
  return found;
end $$;

-- ---- Cuentas del personal en caja
-- Lo que debe cada persona, solo con el PIN de quien cobra (revisión del 25/11): antes cualquier tablet, sin PIN, leía las
-- deudas de todo el personal. La versión sin PIN queda para una página vieja todavía abierta: devuelve la lista vacía.
create or replace function public.pos_tabs_list() returns jsonb
language sql stable set search_path = public as $$ select '[]'::jsonb $$;
create or replace function public.pos_tabs_list(p_emp bigint, p_pin text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public.pos_auth_charge(p_emp, p_pin);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'name', public.pos_emp_name(e.id), 'full_name', e.name,
           'balance', public.pos_tab_balance(e.id), 'comidas', public.pos_tab_comidas(e.id), 'limit', e.tab_limit)
           order by public.pos_tab_balance(e.id) desc, e.name), '[]'::jsonb)
          from public.employees e where e.active or public.pos_tab_balance(e.id) <> 0);
end $$;
revoke execute on function public.pos_tabs_list(bigint, text) from anon, public;
grant execute on function public.pos_tabs_list(bigint, text) to authenticated;
-- Operaciones que la tablet manda con un id propio (abonos, mercancía que llegó): si la misma llega dos veces (doble toque,
-- o reintento después de perder la respuesta) la segunda no se vuelve a anotar y devuelve lo de la primera (revisión del 25/11).
create table if not exists public.pos_ops (
  id         text primary key,
  kind       text not null,
  result     jsonb,
  created_at timestamptz not null default now()
);
create index if not exists pos_ops_created on public.pos_ops (created_at);
alter table public.pos_ops enable row level security;   -- sin políticas: solo a través de las funciones
revoke all on public.pos_ops from anon, authenticated;
-- null si la operación es nueva (queda apartada hasta el final de la transacción); si ya se hizo, lo que devolvió entonces.
-- Si dos llegan a la vez, la segunda espera a que la primera termine (índice único) y ve su resultado.
create or replace function public.pos_op_visto(p_op text, p_kind text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare r record;
begin
  if p_op is null then return null; end if;
  if p_op !~ '^[A-Za-z0-9_-]{8,64}$' then raise exception 'Identificador de la operación no válido'; end if;
  insert into public.pos_ops (id, kind) values (p_op, p_kind) on conflict (id) do nothing;
  if found then
    delete from public.pos_ops where created_at < now() - interval '7 days';
    return null;
  end if;
  select * into r from public.pos_ops where id = p_op;
  if r.kind <> p_kind then raise exception 'Identificador de la operación repetido'; end if;
  return coalesce(r.result, '{}'::jsonb) || jsonb_build_object('repetido', true);
end $$;
revoke execute on function public.pos_op_visto(text, text) from anon, public, authenticated;

-- Abono a la cuenta de un empleado: entra a la caja (cuenta en el arqueo) y baja su saldo.
-- p_op: id de la operación que manda la tablet (el mismo abono que llega dos veces se anota una sola vez).
drop function if exists public.pos_tab_pay(bigint, text, bigint, jsonb, text);
create or replace function public.pos_tab_pay(p_emp bigint, p_pin text, p_tab bigint, p_payments jsonb, p_device text default '', p_op text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare sess bigint; rt numeric; p record; cur text; ref numeric; tot numeric := 0; pid bigint; prev jsonb; res jsonb;
begin
  perform public.pos_auth_charge(p_emp, p_pin);
  if not exists (select 1 from public.employees where id = p_tab) then raise exception 'Empleado no encontrado'; end if;
  prev := public.pos_op_visto(p_op, 'abono');
  if prev is not null then return prev || jsonb_build_object('balance', public.pos_tab_balance(p_tab)); end if;
  select id into sess from public.pos_sessions where status = 'abierta';
  if sess is null then raise exception 'La caja está cerrada: ábrela antes de recibir abonos'; end if;
  -- K4: con la caja de un turno anterior abierta, lo de hoy no entra en ese turno
  if public.pos_caja_vieja((select opened_at from public.pos_sessions where id = sess)) then
    raise exception 'La caja abierta es del turno del %: ciérrala con el conteo en «Caja» y abre la de hoy antes de cobrar',
      (select to_char(opened_at at time zone 'America/Caracas', 'DD/MM') from public.pos_sessions where id = sess);
  end if;
  rt := public.pos_rate();
  for p in select * from jsonb_to_recordset(coalesce(p_payments, '[]'::jsonb)) as x(method text, amount numeric, reference text) loop
    if p.amount is null or round(p.amount, 2) <= 0 or p.method = 'cuenta' then continue; end if;
    if not public.pos_num_ok(p.amount) then raise exception 'Monto no válido'; end if;
    if coalesce(p.method, '') not in ('efectivo_usd', 'zelle', 'binance', 'paypal', 'efectivo_bs', 'pago_movil', 'punto_juridico', 'punto_natural',
                                      'punto_debito', 'punto_credito') then
      raise exception 'Método de pago no válido: %', coalesce(nullif(p.method, ''), 'vacío');
    end if;
    cur := case when p.method in ('efectivo_usd', 'zelle', 'binance', 'paypal') then 'REF' else 'BS' end;
    if cur = 'BS' and rt is null then raise exception 'Falta la tasa del día para cobrar en bolívares'; end if;
    ref := case when cur = 'REF' then round(p.amount, 2) else round(p.amount / rt, 2) end;
    insert into public.pos_payments (order_id, method, currency, amount, amount_ref, rate, reference, created_by, session_id, device, alert_seen, tab_employee_id)
    values (null, p.method, cur, round(p.amount, 2), ref, case when cur = 'BS' then rt end, left(coalesce(trim(p.reference), ''), 40), p_emp, sess,
            left(coalesce(nullif(trim(p_device), ''), 'Sin nombre'), 30), true, p_tab) returning id into pid;
    insert into public.pos_tab_moves (employee_id, kind, amount_ref, payment_id, note, created_by)
    values (p_tab, 'abono', -ref, pid, 'Abono en caja', coalesce(public.pos_emp_name(p_emp), ''));
    tot := tot + ref;
  end loop;
  if tot <= 0 then raise exception 'Escribe el monto del abono'; end if;
  insert into public.pos_log (employee_id, action, detail) values (p_emp, 'abono_cuenta', jsonb_build_object('empleado', p_tab, 'monto', tot));
  res := jsonb_build_object('paid', tot, 'balance', public.pos_tab_balance(p_tab));
  if p_op is not null then update public.pos_ops set result = res where id = p_op; end if;
  return res;
end $$;

-- Vista previa del reporte de cierre (lo mismo que llegará al correo) con lo que la cajera contó.
create or replace function public.pos_cash_preview(p_emp bigint, p_pin text, p_counted jsonb, p_notes text default '')
returns jsonb language plpgsql volatile security definer set search_path = public as $$   -- volatile: el freno de PIN cuenta los intentos
declare s record; sm jsonb; exp jsonb; r jsonb;
begin
  perform public.pos_auth_charge(p_emp, p_pin);
  select * into s from public.pos_sessions where status = 'abierta' for update;
  if s.id is null then raise exception 'La caja no está abierta'; end if;
  perform public.pos_revisar_listo(s.id);   -- K3: con pedidos abiertos tampoco
  -- Ver la vista previa es ver lo esperado: si el primer conteo no estaba guardado, es lo que se contó hasta aquí (a esta hora)
  perform public.pos_cash_blind_save(s.id, p_emp, p_counted);
  sm := public.pos_cash_summary_core(s.id);
  select jsonb_object_agg(m, round(coalesce((sm -> 'methods' -> m ->> 'amount')::numeric, 0)
           + case m when 'efectivo_usd' then s.opening_usd when 'efectivo_bs' then s.opening_bs else 0 end, 2))
    into exp from unnest(array['efectivo_usd', 'zelle', 'binance', 'paypal', 'efectivo_bs', 'pago_movil', 'punto_juridico', 'punto_natural',
                               'punto_debito', 'punto_credito']) m;
  r := public.pos_session_report(s.id);
  return jsonb_set(r, '{session}', (r -> 'session') || jsonb_build_object('expected', exp,
         'counted', (coalesce(p_counted, '{}'::jsonb) - '_inv') || jsonb_build_object('_inv', public.pos_inv_close(p_counted -> '_inv', '', false)),
         'notes', coalesce(p_notes, ''), 'closed_at', now(), 'closed_by', public.pos_emp_name(p_emp)))
         || jsonb_build_object('recipients', (select trim(report_emails) from public.gestion_settings limit 1), 'preview', true);
end $$;

-- ---------------------------------------------------------------- Puente de impresión (cuenta «impresora»)
create or replace function public.pos_print_next(p_limit int default 10)
returns setof public.pos_print_jobs language plpgsql security definer set search_path = public as $$
begin
  if not (coalesce(public.staff_role(), '') = 'impresora' or public.can_manage()) then raise exception 'Sin permiso'; end if;
  -- Latido de la laptop (la tablet muestra «Laptop ●»): se anota cada 20 s como mucho, no en cada vuelta
  if coalesce(public.staff_role(), '') = 'impresora' then
    insert into public.pos_kv (key, value) values ('bridge_seen', jsonb_build_object('at', now()))
    on conflict (key) do update set value = excluded.value, updated_at = now() where pos_kv.updated_at < now() - interval '20 seconds';
  end if;
  -- Comandas que esperaban en la cola (la laptop estuvo apagada o sin internet, o la impresora sin papel) y que cocina ya
  -- terminó por la pantalla de comandas: ya no se imprimen, para que nadie las vuelva a preparar (auditoría 30/11, S5). Se
  -- mira solo lo que pasa por cocina (no las bolsas y envases); lo anulado también cuenta como terminado.
  update public.pos_print_jobs j set status = 'impreso', attempts = j.attempts + 1, error = 'No se imprimió: cocina ya lo tenía listo'
  where j.status <> 'impreso' and j.items is not null and j.created_at > now() - interval '1 day'
    and exists (select 1 from public.pos_items i left join public.dishes dd on dd.id = i.dish_id left join public.categories cc on cc.id = dd.category_id
                where i.id = any(j.items) and not (coalesce(dd.no_kitchen, false) or (dd.station_id is null and coalesce(cc.no_kitchen, false))))
    and not exists (select 1 from public.pos_items i left join public.dishes dd on dd.id = i.dish_id left join public.categories cc on cc.id = dd.category_id
                    where i.id = any(j.items) and i.status = 'enviado' and i.ready_at is null
                      and not (coalesce(dd.no_kitchen, false) or (dd.station_id is null and coalesce(cc.no_kitchen, false))));
  -- Cada impresora con su propia fila (hasta p_limit trabajos de cada una): una impresora apagada no tapa a las demás.
  -- Las comandas de cocina nunca se dan por perdidas: se reintentan hasta que salgan; lo demás, hasta 20 intentos.
  -- Lo de cocina (y la copia de las comandas en caja) que sale con más de 2 minutos de atraso lleva arriba, en grande,
  -- «ATRASADA: enviada hace 18 min» y lo que cocina ya tiene listo o se anuló: así no se toma como un pedido nuevo.
  return query select j.id, j.printer,
      case when (j.printer = 'cocina' or j.items is not null) and j.created_at < now() - interval '2 minutes' then
        '^ATRASADA: enviada hace ' ||
        case when now() - j.created_at < interval '1 hour' then floor(extract(epoch from now() - j.created_at) / 60)::int || ' min'
             else floor(extract(epoch from now() - j.created_at) / 3600)::int || ' h ' ||
                  lpad((floor(extract(epoch from now() - j.created_at) / 60)::int % 60)::text, 2, '0') || ' min' end || E'\n' ||
        coalesce((select 'YA LISTO: ' || string_agg(trim_scale(i.qty)::text || ' ' || i.name || case when i.variant <> '' then ' ' || i.variant else '' end, ', ' order by i.id) || E'\n'
                  from public.pos_items i where i.id = any(j.items) and i.extra_de is null and i.status = 'enviado' and i.ready_at is not null), '') ||
        coalesce((select 'ANULADO: ' || string_agg(trim_scale(i.qty)::text || ' ' || i.name || case when i.variant <> '' then ' ' || i.variant else '' end, ', ' order by i.id) || E'\n'
                  from public.pos_items i where i.id = any(j.items) and i.extra_de is null and i.status = 'anulado'), '') ||
        E'=\n' || j.body
      else j.body end,
      j.status, j.attempts, j.error, j.created_at, j.printed_at, j.items
    from public.pos_print_jobs j where j.id in (
      select x.id from (select j2.id, row_number() over (partition by j2.printer order by j2.id) n from public.pos_print_jobs j2
                        where (j2.status = 'pendiente' or (j2.status = 'error' and (j2.printer = 'cocina' or j2.attempts < 20)))
                          and j2.created_at > now() - interval '1 day') x
      where x.n <= greatest(1, least(coalesce(p_limit, 10), 50)))
    order by j.id;
end $$;

create or replace function public.pos_print_done(p_id bigint, p_ok boolean, p_error text default '')
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (coalesce(public.staff_role(), '') = 'impresora' or public.can_manage()) then raise exception 'Sin permiso'; end if;
  update public.pos_print_jobs set status = case when p_ok then 'impreso' else 'error' end, attempts = attempts + 1,
    error = case when p_ok then '' else left(coalesce(p_error, ''), 300) end, printed_at = case when p_ok then now() end
  where id = p_id;
end $$;

-- «Reimprimir lo que no salió» (aviso de la impresora en las tablets): lo que dio error en las últimas 2 horas vuelve a la cola
-- desde cero, también lo que ya se había dejado tras 20 intentos (las comandas de cocina nunca se dejan: salen solas).
create or replace function public.pos_print_retry(p_emp bigint, p_pin text) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform public.pos_auth(p_emp, p_pin);
  update public.pos_print_jobs set status = 'pendiente', attempts = 0 where status = 'error' and created_at > now() - interval '2 hours';
  get diagnostics n = row_count;
  insert into public.pos_log (employee_id, action, detail) values (p_emp, 'reimprimir', jsonb_build_object('trabajos', n));
  return n;
end $$;
revoke execute on function public.pos_print_retry(bigint, text) from anon, public;
grant execute on function public.pos_print_retry(bigint, text) to authenticated;

-- ---------------------------------------------------------------- PIN (dueño/admin desde Gestión, o n8n)
create or replace function public.pos_set_pin(p_emp bigint, p_pin text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.can_manage_or_service() then raise exception 'Sin permiso'; end if;
  if p_pin is null or p_pin = '' then update public.employees set pos_pin_hash = null, pos_pin_v = null where id = p_emp; return; end if;
  if p_pin !~ '^[0-9]{4}$' then raise exception 'El PIN debe tener 4 dígitos'; end if;
  if exists (select 1 from public.employees where id <> p_emp and pos_pin_hash is not null and pos_pin_hash = extensions.crypt(p_pin, pos_pin_hash)) then
    raise exception 'Ese PIN ya lo usa otra persona: elige otro';
  end if;
  update public.employees set pos_pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf', 4)), pos_pin_v = null where id = p_emp;   -- costo 4 (5/12)
  -- PIN nuevo: su contador de PIN equivocados seguidos empieza de cero (así el dueño la desbloquea)
  if found then
    perform public.pos_pin_contador(p_emp);
    perform setval(('public.pos_pin_seguidos_' || p_emp)::regclass, 1, false), setval(('public.pos_pin_ultimo_' || p_emp)::regclass, 1, false);
  end if;
end $$;

-- ---------------------------------------------------------------- Delivery
drop function if exists public.pos_open_delivery(bigint, text, text, text, text, numeric);
-- El número de Yummy que sigue en el turno (Edgar, 12/12: «Yummy 1, 2, 3…»; cada día empieza en 1). Quien lo llama toma
-- antes el candado 'pos_yummy' (dos cajas a la vez no sacan el mismo número). p_dia: el día del turno (lo hecho sin internet
-- sube con el de su día); vacío = hoy.
drop function if exists public.pos_yummy_siguiente();   -- (la primera versión, sin el día)
create or replace function public.pos_yummy_siguiente(p_dia date default null) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(max(o.label::int), 0) + 1 from public.pos_orders o
  where o.kind = 'delivery' and o.channel = 'yummy' and o.label ~ '^[0-9]{1,6}$'
    and o.opened_at >= public.pos_turno_desde(coalesce(p_dia, public.pos_dia_turno(now())))
    and o.opened_at < public.pos_turno_desde(coalesce(p_dia, public.pos_dia_turno(now())) + 1) $$;
revoke execute on function public.pos_yummy_siguiente(date) from anon, public, authenticated;

create or replace function public.pos_open_delivery(p_emp bigint, p_pin text, p_name text, p_phone text default '', p_address text default '', p_fee numeric default 0, p_channel text default 'propio')
returns bigint language plpgsql security definer set search_path = public as $$
declare oid bigint;
begin
  perform public.pos_auth(p_emp, p_pin);
  if p_channel = 'yummy' then
    -- Yummy (Edgar, 12/12): no se anotan datos del cliente (eso es solo para el delivery propio); se numera solo
    perform pg_advisory_xact_lock(hashtext('pos_yummy'));
    insert into public.pos_orders (kind, label, phone, address, delivery_fee, service_pct, opened_by, day_number, channel)
    values ('delivery', public.pos_yummy_siguiente()::text, '', '', 0, 0, p_emp, public.pos_next_number(), 'yummy')
    returning id into oid;
    insert into public.pos_log (employee_id, action, order_id) values (p_emp, 'abrir', oid);
    return oid;
  end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Escribe el nombre del cliente'; end if;
  if p_fee is not null and not public.pos_num_ok(p_fee, 10000) then raise exception 'Tarifa de delivery no válida'; end if;
  insert into public.pos_orders (kind, label, phone, address, delivery_fee, service_pct, opened_by, day_number, channel)
  values ('delivery', left(trim(p_name), 40), left(trim(coalesce(p_phone, '')), 30), left(trim(coalesce(p_address, '')), 200), greatest(coalesce(p_fee, 0), 0), 0, p_emp, public.pos_next_number(),
          'propio')
  returning id into oid;
  insert into public.pos_log (employee_id, action, order_id) values (p_emp, 'abrir', oid);
  return oid;
end $$;

drop function if exists public.pos_set_delivery(bigint, text, bigint, text, text, text, numeric);
-- La tarifa y el canal (propio o Yummy) cambian lo que se cobra: cambiarlos lo hace quien puede cobrar y queda en el registro
-- (revisión del 25/11). El nombre, el teléfono y la dirección los corrige cualquiera.
create or replace function public.pos_set_delivery(p_emp bigint, p_pin text, p_order bigint, p_name text, p_phone text, p_address text, p_fee numeric, p_channel text default null)
returns void language plpgsql security definer set search_path = public as $$
declare o record; fee numeric; chan text;
begin
  perform public.pos_auth(p_emp, p_pin);
  if p_fee is not null and not public.pos_num_ok(p_fee, 10000) then raise exception 'Tarifa de delivery no válida'; end if;
  select * into o from public.pos_orders where id = p_order for update;
  if o.id is null or o.status <> 'abierta' or o.kind <> 'delivery' then raise exception 'No se puede cambiar este pedido'; end if;
  fee := round(greatest(coalesce(p_fee, 0), 0), 2);
  chan := case when p_channel in ('propio', 'yummy') then p_channel else o.channel end;
  if fee <> o.delivery_fee or chan <> o.channel then
    if not exists (select 1 from public.employees where id = p_emp and pos_can_charge) then
      raise exception 'Cambiar la tarifa del delivery o pasarlo a Yummy lo hace una cajera autorizada';
    end if;
    insert into public.pos_log (employee_id, action, order_id, detail)
    values (p_emp, 'cambiar_delivery', p_order, jsonb_build_object('tarifa_antes', o.delivery_fee, 'tarifa', fee, 'canal_antes', o.channel, 'canal', chan));
  end if;
  if chan = 'yummy' then
    -- Yummy (12/12): sin datos del cliente ni costo de delivery; conserva su número o toma el que sigue
    if o.channel <> 'yummy' or o.label !~ '^[0-9]+$' then
      perform pg_advisory_xact_lock(hashtext('pos_yummy'));
      update public.pos_orders set label = public.pos_yummy_siguiente()::text where id = p_order;
    end if;
    update public.pos_orders set phone = '', address = '', delivery_fee = 0, channel = 'yummy' where id = p_order;
    return;
  end if;
  if length(trim(coalesce(p_name, case when o.channel = 'yummy' then '' else o.label end))) < 2 then raise exception 'Escribe el nombre del cliente'; end if;
  update public.pos_orders set label = left(trim(coalesce(p_name, label)), 40), phone = left(trim(coalesce(p_phone, '')), 30),
    address = left(trim(coalesce(p_address, '')), 200), delivery_fee = fee, channel = chan
  where id = p_order;
end $$;

-- ---------------------------------------------------------------- Datos del cliente (al cobrar)
create or replace function public.pos_doc(p text) returns text
language sql immutable as $$ select nullif(upper(regexp_replace(coalesce(p, ''), '[\s.\-]', '', 'g')), '') $$;

create or replace function public.pos_customer_id(d text) returns bigint
language sql stable security definer set search_path = public as $$
  select id from public.customers
  where d is not null and regexp_replace(doc_id, '^[VEJGP]', '') = regexp_replace(d, '^[VEJGP]', '')
  order by (doc_id = d) desc, id limit 1
$$;

-- Busca un cliente por cédula o RIF exactos (para autocompletar).
create or replace function public.pos_find_customer(p_emp bigint, p_pin text, p_doc text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d text := public.pos_doc(p_doc); r jsonb;
begin
  perform public.pos_auth(p_emp, p_pin);
  if d is null or length(d) < 5 then return null; end if;
  select jsonb_build_object('id', id, 'name', name, 'doc_id', doc_id, 'phone', phone, 'email', email, 'marketing_consent', marketing_consent)
    into r from public.customers where id = public.pos_customer_id(d);
  return r;
end $$;

-- Guarda (o actualiza) el cliente y lo une al pedido.
--  · p_customer: el cliente que eligió el cajero en el buscador (se le completan o corrigen los datos escritos).
--  · p_modo 'revisar': si la cédula o el teléfono ya son de un cliente, no guarda nada y devuelve
--    {conflicto: su ficha, por: 'cedula' | 'telefono'} para que el cajero diga si es la misma persona.
--  · p_modo 'nuevo': crea un cliente nuevo aunque el teléfono ya sea de otro (otra persona con el mismo teléfono).
--  · Sin p_customer ni p_modo: como antes (reconoce por cédula y, si no, por teléfono). Lo usan WhatsApp y las cajas viejas.
drop function if exists public.pos_set_customer(bigint, text, bigint, text, text, text, text, boolean);
create or replace function public.pos_set_customer(p_emp bigint, p_pin text, p_order bigint, p_doc text, p_name text,
  p_phone text default '', p_email text default '', p_consent boolean default false, p_customer bigint default null, p_modo text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare d text := public.pos_doc(p_doc); cid bigint; otro bigint; por text; k text := public.phone_key(p_phone);
        tel text := left(regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g'), 20); mail text := left(lower(trim(coalesce(p_email, ''))), 120);
        antes boolean := false; tel_antes text := ''; permiso boolean := false;
begin
  perform public.pos_auth(p_emp, p_pin);
  -- Solo en un pedido abierto (revisión del 14/12): los sellos de la tarjeta se cuentan por cliente, y pasar pedidos ya cobrados
  -- a otra cédula le daba sellos, y un canje gratis, a quien no los ganó. La tablet solo lo usa con el pedido abierto.
  perform 1 from public.pos_orders where id = p_order and status = 'abierta' for update;
  if not found then raise exception 'Ese pedido ya está cerrado: el cliente se anota antes de cobrar'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Escribe el nombre del cliente'; end if;
  if p_customer is not null then
    select id into cid from public.customers where id = p_customer;
    if cid is null then raise exception 'Ese cliente ya no está: búscalo otra vez'; end if;
    otro := public.pos_customer_id(d);
    if otro is not null and otro <> cid then
      raise exception 'Esa cédula es de otro cliente (%): búscalo con la cédula', (select name from public.customers where id = otro);
    end if;
  else
    cid := public.pos_customer_id(d);   -- la cédula manda
    if cid is not null then por := 'cedula'; end if;
    if cid is null and k is not null and coalesce(p_modo, '') <> 'nuevo' then
      -- Sin cédula (o con una que no está), el teléfono reconoce al cliente que ya vino, si no tiene otra cédula
      select id into cid from public.customers where public.phone_key(phone) = k and (d is null or doc_id is null) order by id limit 1;
      if cid is not null then por := 'telefono'; end if;
    end if;
    if cid is not null and p_modo = 'revisar' then
      return jsonb_build_object('conflicto', (select public.pos_customer_card(c) from public.customers c where c.id = cid), 'por', por);
    end if;
  end if;
  if cid is null then
    insert into public.customers (doc_id, name, phone, email, registered_at, source, marketing_consent, consent_at)
    values (d, left(trim(p_name), 80), tel, mail, (now() at time zone 'America/Caracas')::date, 'pos', coalesce(p_consent, false), case when p_consent then now() end)
    returning id into cid;
    permiso := coalesce(p_consent, false) and tel <> '';
  else
    select marketing_consent, coalesce(phone, '') into antes, tel_antes from public.customers where id = cid;
    -- (un permiso nuevo: el cliente no lo había dado y tiene teléfono; volver a guardarlo no cuenta otra vez)
    permiso := coalesce(p_consent, false) and not coalesce(antes, false) and coalesce(nullif(tel, ''), tel_antes) <> '';
    update public.customers set name = left(trim(p_name), 80), doc_id = coalesce(doc_id, d),
      phone = coalesce(nullif(tel, ''), phone), email = coalesce(nullif(mail, ''), email),
      marketing_consent = marketing_consent or coalesce(p_consent, false),
      consent_at = case when p_consent and not marketing_consent then now() else consent_at end
    where id = cid;
  end if;
  update public.pos_orders set customer_id = cid where id = p_order;
  -- El registro dice si quien lo guardó consiguió un permiso de WhatsApp nuevo (la misión #115 de las cajeras, Edgar 9/12)
  insert into public.pos_log (employee_id, action, order_id, detail)
  values (p_emp, 'cliente', p_order, jsonb_build_object('cliente', cid) || case when permiso then '{"permiso": true}'::jsonb else '{}'::jsonb end);
  return jsonb_build_object('id', cid);
end $$;

-- ---------------------------------------------------------------- Agotados (desde la caja)
create or replace function public.pos_set_available(p_emp bigint, p_pin text, p_dish bigint, p_available boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.pos_auth(p_emp, p_pin);
  update public.dishes set available = coalesce(p_available, true) where id = p_dish;
  insert into public.pos_log (employee_id, action, detail) values (p_emp, case when p_available then 'disponible' else 'agotado' end, jsonb_build_object('plato', p_dish));
end $$;

-- Los sabores que no hay de un plato con opciones (Edgar, 9/12): la caja, en «Platos agotados», toca el plato y marca cuáles
-- no hay. Si no hay ninguno («NINGUNO»), el plato entero queda agotado, como al tocar un plato sin opciones; si marca que
-- hay de todo, vuelven todos. Solo cuentan las opciones que el plato tiene.
create or replace function public.pos_set_options_out(p_emp bigint, p_pin text, p_dish bigint, p_out text[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare d public.dishes; fuera text[]; ninguno boolean;
begin
  perform public.pos_auth(p_emp, p_pin);
  select * into d from public.dishes where id = p_dish for update;
  if d.id is null then raise exception 'Plato no encontrado'; end if;
  if cardinality(d.options) = 0 then raise exception '% no tiene sabores para elegir', d.name; end if;
  fuera := array(select o from unnest(d.options) with ordinality u(o, k) where o = any (coalesce(p_out, '{}')) order by k);
  ninguno := cardinality(fuera) >= cardinality(d.options);
  update public.dishes set available = not ninguno, options_out = case when ninguno then '{}' else fuera end where id = d.id;
  insert into public.pos_log (employee_id, action, detail)
  values (p_emp, case when ninguno then 'agotado' else 'sabores' end, jsonb_build_object('plato', d.id, 'sin', to_jsonb(fuera)));
  return jsonb_build_object('available', not ninguno, 'options_out', to_jsonb(case when ninguno then '{}' else fuera end));
end $$;

-- ---------------------------------------------------------------- Conteo de inventario (desde la caja)
create or replace function public.pos_inventory() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.pos_is_device() then coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'unit', buy_unit,
    'stock', stock_qty, 'min', min_qty) order by name), '[]'::jsonb) end from public.ingredients
$$;
-- p_counts: [{"id": 3, "qty": 4.5}] en la unidad de compra del insumo
create or replace function public.pos_count(p_emp bigint, p_pin text, p_counts jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare c record; n int := 0; who text;
begin
  perform public.pos_auth(p_emp, p_pin);
  select name into who from public.employees where id = p_emp;
  for c in select * from jsonb_to_recordset(coalesce(p_counts, '[]'::jsonb)) as x(id bigint, qty numeric) loop
    if c.qty is null or c.qty < 0 then continue; end if;
    if not public.pos_num_ok(c.qty, 1e6) then raise exception 'Cantidad no válida'; end if;
    perform public.inv_move(c.id::text, 'conteo', c.qty, null, 'Conteo desde caja', p_emp, 'pos');
    n := n + 1;
  end loop;
  insert into public.pos_log (employee_id, action, detail) values (p_emp, 'conteo', jsonb_build_object('insumos', n));
  return n;
end $$;

-- ---------------------------------------------------------------- Pagos recibidos (verificación)
create table if not exists public.pos_kv (key text primary key, value jsonb, updated_at timestamptz not null default now());
alter table public.pos_kv enable row level security;

-- El puente sube lo que llegó a Binance / PayPal; se ignoran los que ya estaban.
create or replace function public.pos_incoming_push(p_rows jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not (coalesce(public.staff_role(), '') = 'impresora' or public.can_manage()) then raise exception 'Sin permiso'; end if;
  insert into public.pos_incoming (source, tx_id, amount, currency, payer, note, received_at)
  select x.source, x.tx_id, round(x.amount, 2), coalesce(x.currency, ''), left(coalesce(x.payer, ''), 80), left(coalesce(x.note, ''), 120), x.received_at
  from jsonb_to_recordset(coalesce(p_rows, '[]'::jsonb)) as x(source text, tx_id text, amount numeric, currency text, payer text, note text, received_at timestamptz)
  where x.source in ('binance', 'paypal', 'banesco') and coalesce(x.tx_id, '') <> '' and x.amount > 0
  on conflict (source, tx_id) do nothing;
  get diagnostics n = row_count;
  perform public.pos_match_incoming();
  return n;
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
-- ¿Lo que llegó por PayPal es el cobro más el recargo del cliente? (Edgar 14/12: paga 5 % más; se acepta hasta 6 % y 5 céntimos
-- de redondeo). Lo exacto no es recargo.
create or replace function public.pos_paypal_recargo_ok(p_cobro numeric, p_llego numeric) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(p_cobro, 0) > 0 and coalesce(p_llego, 0) > round(p_cobro, 2) + 0.009 and p_llego <= round(p_cobro * 1.06, 2) + 0.05
$$;
revoke execute on function public.pos_paypal_recargo_ok(numeric, numeric) from anon, public, authenticated;

-- Recargo de PayPal (Edgar 14/12, «recargo como venta»): cuando la cuenta ya está cobrada, lo que llegó de más queda en ella como
-- recargo y el cobro pasa a ser lo que de verdad llegó (así cuadra con la cuenta de PayPal y con el cierre). p_order: solo esa cuenta.
create or replace function public.pos_recargos_paypal(p_order bigint default null) returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; rec numeric;
begin
  for r in select y.id, y.order_id, y.amount, x.amount as llego from public.pos_payments y
           join public.pos_incoming x on x.id = y.incoming_id join public.pos_orders o on o.id = y.order_id
           where y.method = 'paypal' and y.amount > 0 and not y.is_tip and o.status = 'cobrada' and (p_order is null or y.order_id = p_order)
             and y.created_at > now() - interval '4 days' and public.pos_paypal_recargo_ok(y.amount, x.amount)
           order by y.id for update of y skip locked loop
    rec := round(r.llego - r.amount, 2);
    update public.pos_orders set recargo = recargo + rec where id = r.order_id;
    update public.pos_payments set amount = r.llego, amount_ref = r.llego where id = r.id;
    insert into public.pos_log (action, order_id, detail)
    values ('recargo_paypal', r.order_id, jsonb_build_object('pago', r.id, 'cobrado', r.amount, 'llego', r.llego, 'recargo', rec));
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.pos_recargos_paypal(bigint) from anon, public, authenticated;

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
      where x.source = p.method and x.payment_id is null and not x.ignored
        -- el mismo monto o, en PayPal, el monto más el recargo del cliente (Edgar 14/12)
        and (abs(x.amount - p.amount) < 0.01 or (p.method = 'paypal' and public.pos_paypal_recargo_ok(p.amount, x.amount)))
        and upper(trim(x.currency)) in ('USD', 'USDT', 'USDC')   -- solo dólares (revisión del 25/11: 55 DOGE comprobaba «Binance 55»)
        and x.received_at between p.created_at - interval '12 hours' and p.created_at + interval '6 hours'
        and (paso = 2 or public.pos_ref_coincide(p.reference, x.tx_id))
        -- El pago que trae la referencia de otro cobro pendiente es de ese cobro
        and (public.pos_ref_coincide(p.reference, x.tx_id) or not exists (
              select 1 from public.pos_payments q
              where q.id <> p.id and q.method = p.method and q.amount > 0 and q.incoming_id is null
                and (q.verified_at is null or q.verified_how like 'manual%') and q.created_at > now() - interval '4 days'
                and public.pos_ref_coincide(q.reference, x.tx_id)))
      order by public.pos_ref_coincide(p.reference, x.tx_id) desc, abs(x.amount - p.amount) < 0.01 desc, abs(extract(epoch from x.received_at - p.created_at))
      limit 1
      -- Con varias cajas cobrando a la vez (evento del 19/12) esto corre al mismo tiempo en varias: la transferencia y el cobro
      -- se toman con candado y se vuelve a mirar que sigan libres. Lo que otra caja tiene tomado se salta (sin esperar) y queda
      -- para la próxima vuelta. Antes, dos cajas podían usar la misma transferencia para dos cobros.
      for update of x skip locked;
      if i.id is not null then
        perform 1 from public.pos_payments where id = p.id and incoming_id is null for update skip locked;
        if found then
          update public.pos_incoming set payment_id = p.id where id = i.id and payment_id is null;
          if found then
            update public.pos_payments set incoming_id = i.id, verified_at = now(), verified_how = 'auto',
              reference = case when reference = '' then left(i.tx_id, 40) else reference end where id = p.id;
            n := n + 1;
          end if;
        end if;
      end if;
    end loop;
  end loop;
  perform public.pos_recargos_paypal();  -- lo que llegó con recargo a una cuenta ya cobrada
  return n;
end $$;

-- Pago recibido por la notificación instantánea de PayPal (función paypal-ipn, con la llave de servicio)
create or replace function public.pos_incoming_ipn(p_row jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then raise exception 'Sin permiso'; end if;
  insert into public.pos_incoming (source, tx_id, amount, currency, payer, note, received_at)
  select 'paypal', p_row ->> 'tx_id', round((p_row ->> 'amount')::numeric, 2), coalesce(p_row ->> 'currency', ''),
         left(coalesce(p_row ->> 'payer', ''), 80), left(coalesce(p_row ->> 'note', ''), 120), (p_row ->> 'received_at')::timestamptz
  where coalesce(p_row ->> 'tx_id', '') <> '' and (p_row ->> 'amount')::numeric > 0
  on conflict (source, tx_id) do nothing;
  get diagnostics n = row_count;
  perform public.pos_match_incoming();
  insert into public.pos_kv (key, value) values ('incoming_ipn_paypal', to_jsonb(now()))
  on conflict (key) do update set value = excluded.value, updated_at = now();
  return n;
end $$;
revoke execute on function public.pos_incoming_ipn(jsonb) from anon, public, authenticated;
grant execute on function public.pos_incoming_ipn(jsonb) to service_role;

-- «No es del restaurante»: ocultar un pago recibido externo
create or replace function public.pos_incoming_ignore(p_emp bigint, p_pin text, p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.pos_auth_charge(p_emp, p_pin);
  update public.pos_incoming set ignored = true, ignored_by = coalesce(public.pos_emp_name(p_emp), '') where id = p_id and payment_id is null;
  insert into public.pos_log (employee_id, action, detail) values (p_emp, 'pago_externo', jsonb_build_object('incoming', p_id));
end $$;

-- «Ya lo vi, llegó» ya no se hace en la tablet (dueño, 29/11): la misma cajera que cobró podía dar por bueno un Binance o
-- PayPal que nunca llegó (por ejemplo, le pagaron en efectivo y se quedó el dinero). Lo confirma solo el dueño, en Gestión
-- (pos_payment_verify_owner). La función queda para que una tablet con la página vieja reciba un mensaje claro (sin permisos
-- elevados: no toca nada).
create or replace function public.pos_payment_verify(p_emp bigint, p_pin text, p_payment bigint) returns void
language plpgsql security invoker set search_path = public as $$
begin
  raise exception 'Solo el dueño puede confirmar a mano un pago de Binance o PayPal (en Gestión)';
end $$;

-- El dueño confirma a mano, en Gestión › Dinero › Ventas, un pago que vio en su teléfono y que no apareció solo. Queda como
-- «manual: el dueño» y el correo del cierre lo sigue mostrando como confirmado a mano hasta que llegue el pago de verdad
-- (pos_match_incoming lo sigue buscando y, al encontrarlo, pasa a 'auto').
create or replace function public.pos_payment_verify_owner(p_payment bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.can_manage() or not exists (select 1 from public.staff where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
                                            and role = 'dueño') then
    raise exception 'Solo el dueño puede confirmar a mano un pago';
  end if;
  update public.pos_payments set verified_at = now(), verified_how = 'manual: el dueño'
  where id = p_payment and verified_at is null and method in ('binance', 'paypal') and amount > 0;
  get diagnostics n = row_count;
  if n > 0 then
    insert into public.pos_log (action, detail) values ('pago_confirmado', jsonb_build_object('pago', p_payment, 'por', 'dueño'));
  end if;
  return n > 0;
end $$;
revoke execute on function public.pos_payment_verify_owner(bigint) from anon, public;
grant execute on function public.pos_payment_verify_owner(bigint) to authenticated;

-- Lo que llegó en las últimas 36 h y todavía no se ha usado en ninguna cuenta.
create or replace function public.pos_incoming_list(p_source text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.pos_is_device() then raise exception 'Este dispositivo no está autorizado'; end if;
  return jsonb_build_object(
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'tx_id', i.tx_id, 'amount', i.amount, 'currency', i.currency,
               'payer', i.payer, 'note', i.note, 'received_at', i.received_at) order by i.received_at desc), '[]'::jsonb)
             from public.pos_incoming i where i.source = p_source and i.payment_id is null and not i.ignored and i.received_at > now() - interval '36 hours'),
    'last_sync', (select max(created_at) from public.pos_incoming where source = p_source),
    'checked_at', (select (value #>> '{}')::timestamptz from public.pos_kv where key = 'incoming_checked_' || p_source),
    'error', (select value #>> '{}' from public.pos_kv where key = 'incoming_error_' || p_source));
end $$;

-- El puente avisa cuándo revisó por última vez (aunque no haya llegado nada nuevo).
create or replace function public.pos_incoming_checked(p_source text, p_error text default '')
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (coalesce(public.staff_role(), '') = 'impresora' or public.can_manage()) then raise exception 'Sin permiso'; end if;
  insert into public.pos_kv (key, value) values ('incoming_checked_' || p_source, to_jsonb(now()))
  on conflict (key) do update set value = excluded.value, updated_at = now();
  insert into public.pos_kv (key, value) values ('incoming_error_' || p_source, to_jsonb(coalesce(p_error, '')))
  on conflict (key) do update set value = excluded.value, updated_at = now();
end $$;

-- ---------------------------------------------------------------- Equipos (caja y tablets)
-- Cada equipo guarda un identificador al azar y se reporta; el nombre («Caja», «Tablet 1»…) se asigna
-- desde administración y cada equipo lo toma solo. Va en cada cobro para detectar cobros fuera de la caja.
create table if not exists public.pos_devices (
  id         text primary key,
  name       text not null default '',
  user_agent text not null default '',
  first_seen timestamptz not null default now(),
  last_seen  timestamptz not null default now()
);
alter table public.pos_devices enable row level security;
create or replace function public.pos_device_hello(p_id text, p_ua text default '', p_local_name text default '')
returns text language plpgsql security definer set search_path = public as $$
declare n text;
begin
  if not public.pos_is_device() then raise exception 'Este dispositivo no está autorizado'; end if;
  if coalesce(p_id, '') !~ '^[a-z0-9]{8,40}$' then raise exception 'Identificador de equipo no válido'; end if;
  insert into public.pos_devices (id, name, user_agent) values (p_id, left(coalesce(trim(p_local_name), ''), 30), left(coalesce(p_ua, ''), 200))
  on conflict (id) do update set last_seen = now(), user_agent = excluded.user_agent,
     name = case when pos_devices.name = '' then excluded.name else pos_devices.name end
  returning name into n;
  return n;
end $$;

-- ---------------------------------------------------------------- Inventario de afuera (en tiempo real)
-- Al enviar un pedido se descuentan los insumos «afuera» de su receta; al anular un plato enviado se devuelven.
-- Si un insumo llega a 0 los platos que lo usan se marcan agotados solos (y vuelven solos al reponer).
create table if not exists public.inv_soldout_auto (
  dish_id       bigint primary key references public.dishes(id) on delete cascade,
  ingredient_id bigint references public.ingredients(id) on delete cascade,
  at            timestamptz not null default now()
);
alter table public.inv_soldout_auto enable row level security;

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

-- Se dispara con cada cambio de stock: agota o repone los platos que dependen del insumo
create or replace function public.inv_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare d record;
begin
  if new.zone <> 'afuera' or not new.inv_active then return new; end if;
  if new.stock_qty <= 0.0001 then
    for d in select distinct ri.dish_id from public.recipe_items ri join public.dishes x on x.id = ri.dish_id
             where ri.ingredient_id = new.id and x.available loop
      update public.dishes set available = false where id = d.dish_id;
      insert into public.inv_soldout_auto (dish_id, ingredient_id) values (d.dish_id, new.id) on conflict (dish_id) do nothing;
      insert into public.pos_log (action, detail) values ('agotado_auto', jsonb_build_object('plato', d.dish_id, 'insumo', new.name));
    end loop;
  else
    for d in select a.dish_id from public.inv_soldout_auto a where a.ingredient_id = new.id loop
      -- vuelve a la carta solo si ningún otro insumo de afuera de ese plato está en 0
      if not exists (select 1 from public.recipe_items ri join public.ingredients g on g.id = ri.ingredient_id
                     where ri.dish_id = d.dish_id and g.id <> new.id and g.zone = 'afuera' and g.inv_active and g.stock_qty <= 0.0001) then
        update public.dishes set available = true where id = d.dish_id;
        delete from public.inv_soldout_auto where dish_id = d.dish_id;
        insert into public.pos_log (action, detail) values ('disponible_auto', jsonb_build_object('plato', d.dish_id, 'insumo', new.name));
      end if;
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists ingredients_inv_check on public.ingredients;
create trigger ingredients_inv_check after update of stock_qty, inv_active, zone on public.ingredients
  for each row execute function public.inv_check();

-- Lo de afuera para la caja: compras que llegan y conteo al cerrar
create or replace function public.pos_outside() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.pos_is_device() then coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'unit', buy_unit,
    'stock', stock_qty, 'min', min_qty, 'active', inv_active) order by name), '[]'::jsonb) end
  from public.ingredients where zone = 'afuera'
$$;
-- p_items: [{"id": 3, "qty": 24}] en la unidad de compra
-- p_op: id de la operación que manda la tablet (la misma mercancía que llega dos veces se suma una sola vez)
drop function if exists public.pos_purchase(bigint, text, jsonb);
drop function if exists public.pos_purchase(bigint, text, jsonb, text);
create or replace function public.pos_purchase(p_emp bigint, p_pin text, p_items jsonb, p_photo text default null, p_op text default null) returns int
language plpgsql security definer set search_path = public as $$
declare c record; n int := 0; who text; prev jsonb;
begin
  perform public.pos_auth_charge(p_emp, p_pin);
  if p_photo is not null and not public.pos_factura_ok(p_photo) then raise exception 'La foto de la factura no es válida'; end if;
  prev := public.pos_op_visto(p_op, 'mercancia');
  if prev is not null then return coalesce((prev ->> 'n')::int, 0); end if;
  select name into who from public.employees where id = p_emp;
  for c in select * from jsonb_to_recordset(coalesce(p_items, '[]'::jsonb)) as x(id bigint, qty numeric) loop
    if c.qty is null or c.qty <= 0 then continue; end if;
    if not public.pos_num_ok(c.qty, 1e6) then raise exception 'Cantidad no válida'; end if;
    perform public.inv_move(c.id::text, 'compra', c.qty, null, 'Llegó mercancía (caja)', p_emp, 'pos');
    n := n + 1;
  end loop;
  if p_photo is not null then
    insert into public.pos_facturas (kind, path, detail, created_by, session_id)
    values ('compra', p_photo, jsonb_build_object('insumos', (
              select coalesce(jsonb_agg(jsonb_build_object('nombre', i.name, 'cantidad', x.qty, 'unidad', i.buy_unit) order by i.name), '[]'::jsonb)
              from jsonb_to_recordset(coalesce(p_items, '[]'::jsonb)) as x(id bigint, qty numeric) join public.ingredients i on i.id = x.id where x.qty > 0)),
            p_emp, (select id from public.pos_sessions where status = 'abierta'));
  end if;
  insert into public.pos_log (employee_id, action, detail) values (p_emp, 'mercancia', jsonb_build_object('insumos', n, 'foto', p_photo is not null));
  if p_op is not null then update public.pos_ops set result = jsonb_build_object('n', n) where id = p_op; end if;
  return n;
end $$;
-- Conteo de afuera al cerrar: arma la lista esperado/contado y (si p_apply) lo registra
create or replace function public.pos_inv_close(p_counts jsonb, p_who text, p_apply boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; out jsonb := '[]'::jsonb; c numeric;
begin
  for r in select * from public.ingredients where zone = 'afuera' order by name loop
    c := nullif(coalesce(p_counts, '{}'::jsonb) ->> r.id::text, '')::numeric;
    out := out || jsonb_build_object('id', r.id, 'name', r.name, 'unit', r.buy_unit, 'expected', case when r.inv_active then r.stock_qty end, 'counted', c, 'min', r.min_qty);
    if p_apply and c is not null and c >= 0 then
      -- p_who: el id de quien cierra (pos_cash_close); la versión interna, porque el cierre se hace con PIN desde cualquier equipo de caja
      perform public.inv_move(r.id::text, 'conteo', c, null, 'Conteo al cerrar caja',
        case when p_who ~ '^\d{1,18}$' then p_who::bigint else (select min(id) from public.employees where name = p_who) end, 'pos');
    end if;
  end loop;
  return out;
end $$;

-- ---------------------------------------------------------------- Actualizaciones automáticas del puente
-- Cada versión trae solo los archivos que cambian (contenido en base64 + sha256). Solo se escribe con la
-- llave de servicio (sin políticas RLS); el puente la lee con su cuenta «impresora» y avisa qué versión tiene.
create table if not exists public.pos_bridge_releases (
  version    int primary key,
  notes      text not null default '',
  files      jsonb not null,            -- [{"path": "puente.js", "sha256": "...", "b64": "..."}]
  created_at timestamptz not null default now()
);
alter table public.pos_bridge_releases enable row level security;

create or replace function public.pos_bridge_check(p_version int, p_info jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if not (coalesce(public.staff_role(), '') = 'impresora' or public.can_manage()) then raise exception 'Sin permiso'; end if;
  insert into public.pos_kv (key, value) values ('bridge_status', jsonb_build_object('version', p_version, 'at', now()) || coalesce(p_info, '{}'::jsonb))
  on conflict (key) do update set value = excluded.value, updated_at = now();
  select * into r from public.pos_bridge_releases where version > coalesce(p_version, 0) order by version desc limit 1;
  if r.version is null then return null; end if;
  -- Se mandan todos los archivos que cambiaron desde la versión que tiene el puente (el más nuevo de cada uno)
  return jsonb_build_object('version', r.version, 'notes', r.notes, 'files',
    (select jsonb_agg(f.file) from (
       select distinct on (x->>'path') x as file
       from public.pos_bridge_releases b, jsonb_array_elements(b.files) x
       where b.version > coalesce(p_version, 0) order by x->>'path', b.version desc) f));
end $$;

-- Impresoras por la red, dichas desde la base (17/12): la impresora de cocina quedó con otra dirección y Windows le mandaba
-- las comandas a la vieja (no salían). La laptop pregunta cada 30 s qué impresoras usar directo por su IP y el puerto 9100
-- (pos_kv «impresoras_red», p. ej. {"cocina": {"ip": "192.168.1.15", "port": 9100}, "buscar": ["192.168.1.15"]}); si se le
-- pidió buscar, cuenta en qué direcciones responde una impresora (pos_kv «impresoras_sondeo»).
create or replace function public.pos_bridge_printers(p_report jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not (coalesce(public.staff_role(), '') = 'impresora' or public.can_manage()) then raise exception 'Sin permiso'; end if;
  if p_report is not null then
    if jsonb_typeof(p_report) <> 'object' or length(p_report::text) > 4000 then raise exception 'Informe de impresoras no válido'; end if;
    insert into public.pos_kv (key, value) values ('impresoras_sondeo', p_report || jsonb_build_object('recibido', now()))
    on conflict (key) do update set value = excluded.value, updated_at = now();
  end if;
  return coalesce((select value from public.pos_kv where key = 'impresoras_red' and jsonb_typeof(value) = 'object'), '{}'::jsonb);
end $$;
revoke execute on function public.pos_bridge_printers(jsonb) from anon, public;
grant execute on function public.pos_bridge_printers(jsonb) to authenticated;

-- ---------------------------------------------------------------- Pantalla de cocina (comandas digitales con su tiempo)
-- Cada plato enviado aparece en la pantalla de cocina; al tocarlo queda «listo» (ready_at) y la mesera lo ve en su tablet
-- hasta que marca «servido» (served_at). Con sent_at → ready_at se mide el tiempo real de cada plato.
alter table public.pos_items add column if not exists ready_at  timestamptz;
alter table public.pos_items add column if not exists served_at timestamptz;
create index if not exists pos_items_kitchen on public.pos_items (sent_at) where status = 'enviado' and ready_at is null;

-- Estaciones de cocina (ramen, sushi, bebidas…): cada pantalla de comandas elige la suya y ve solo sus platos.
-- La estación de un plato es la del plato; si no tiene, la de su categoría; si no, la primera estación activa.
-- Sin estaciones creadas, la pantalla muestra todo (como antes).
create table if not exists public.kitchen_stations (
  id         bigint generated always as identity primary key,
  name       text not null unique check (length(trim(name)) between 1 and 40),
  position   int not null default 0,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.kitchen_stations enable row level security;
drop policy if exists "manage kitchen_stations" on public.kitchen_stations;
create policy "manage kitchen_stations" on public.kitchen_stations for all to authenticated using (public.can_manage()) with check (public.can_manage());
revoke all on public.kitchen_stations from anon;
alter table public.categories add column if not exists station_id bigint references public.kitchen_stations(id) on delete set null;
alter table public.dishes add column if not exists station_id bigint references public.kitchen_stations(id) on delete set null;
-- Lo que no se prepara (envases, bolsas…): no sale como pendiente en las pantallas de cocina ni frena «¡Listo!»;
-- la tarjeta lo muestra como «Empacar». Por categoría o por plato (un plato con su propia estación sí pasa por cocina).
alter table public.categories add column if not exists no_kitchen boolean not null default false;
alter table public.dishes add column if not exists no_kitchen boolean not null default false;
-- Lugar de cada categoría en la comanda impresa (Edgar, 17/12: «Entrada, luego ramen, luego especiales, luego sushi, luego
-- bebidas: es más fácil de leer»). Sin número, va después, en el orden de la carta.
alter table public.categories add column if not exists comanda_pos smallint;

-- ¿Este plato sale en la comanda de cocina? (Edgar, 17/12) No salen los que «no pasan por cocina» (Gestión › Estaciones):
-- las bebidas que se entregan desde afuera, los postres, los envases y lo de la tienda. Un extra sale si sale su plato
-- (y él mismo no está marcado). La copia de caja y la cuenta no cambian: ahí sale todo.
create or replace function public.pos_a_cocina(p_item bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select not (coalesce(dh.no_kitchen, false) or (dh.station_id is null and coalesce(ch.no_kitchen, false)))
           and not (coalesce(di.no_kitchen, false) or (di.station_id is null and coalesce(ci.no_kitchen, false)))
    from public.pos_items i
    left join public.pos_items p on p.id = i.extra_de
    left join public.dishes dh on dh.id = coalesce(p.dish_id, i.dish_id)
    left join public.categories ch on ch.id = dh.category_id
    left join public.dishes di on di.id = i.dish_id
    left join public.categories ci on ci.id = di.category_id
    where i.id = p_item), true)
$$;
revoke execute on function public.pos_a_cocina(bigint) from anon, public, authenticated;

-- Para las comandas «SIN INTERNET» de la laptop (puente.js): el lugar de cada plato en la comanda y si va a cocina, como
-- en pos_send_core (desde el 19/12 todo va a cocina: Edgar, en el evento). La laptop lo pide cada 5 minutos y lo guarda para
-- cuando no haya internet.
create or replace function public.pos_bridge_menu() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not (coalesce(public.staff_role(), '') = 'impresora' or public.can_manage()) then raise exception 'Sin permiso'; end if;
  return coalesce((select jsonb_object_agg(d.id::text, jsonb_build_array(coalesce(c.comanda_pos, 1000 + c.position, 9999), true))
                   from public.dishes d left join public.categories c on c.id = d.category_id), '{}'::jsonb);
end $$;
revoke execute on function public.pos_bridge_menu() from anon, public;
grant execute on function public.pos_bridge_menu() to authenticated;

drop function if exists public.pos_kitchen();
create or replace function public.pos_kitchen(p_station bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d date := (now() at time zone 'America/Caracas')::date; t0 timestamptz; def bigint; r jsonb;
begin
  if not public.pos_is_device() then raise exception 'Este dispositivo no está autorizado'; end if;
  t0 := d::timestamp at time zone 'America/Caracas';
  select id into def from public.kitchen_stations where active order by position, id limit 1;
  with it0 as (   -- platos pendientes o listos hoy, cada uno con su estación (y si se prepara o no)
    select i.*, coalesce(sd.id, sc.id, def) st,
           coalesce(dd.no_kitchen, false) or (dd.station_id is null and coalesce(cc.no_kitchen, false)) as skip,
           -- Lo que no pasa por cocina pero tiene su estación (Edgar, 29/12: la barra hace los postres y sirve las bebidas de
           -- afuera): sale para preparar solo en la pantalla de esa estación; no en la vista de toda la cocina («Cocina») ni en
           -- la comanda impresa, y no frena «¡Listo!»
           (coalesce(dd.no_kitchen, false) or (dd.station_id is null and coalesce(cc.no_kitchen, false))) and coalesce(sd.id, sc.id) is not null as barra
    from public.pos_items i
    left join public.dishes dd on dd.id = i.dish_id
    left join public.kitchen_stations sd on sd.id = dd.station_id and sd.active
    left join public.categories cc on cc.id = dd.category_id
    left join public.kitchen_stations sc on sc.id = cc.station_id and sc.active
    where (i.status = 'enviado' and i.ready_at is null and i.sent_at > now() - interval '12 hours') or i.ready_at >= t0
  ), it as (select * from it0 where not it0.skip or it0.barra),
  pend as (
    select it.* from it join public.pos_orders o on o.id = it.order_id
    where it.status = 'enviado' and it.ready_at is null and it.sent_at > now() - interval '12 hours' and o.status <> 'anulada'
  )
  select jsonb_build_object(
    'now', now(), 'station', p_station,
    -- «todas»: lo que esa estación suma en «Todas» (sin lo de la barra)
    'stations', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'pending', (select count(*) from pend where pend.st = s.id and pend.extra_de is null),
                   'todas', (select count(*) from pend where pend.st = s.id and pend.extra_de is null and not pend.barra)) order by s.position, s.id)
                 from public.kitchen_stations s where s.active), '[]'::jsonb),
    -- Una tarjeta por envío (auditoría 30/11, S4): lo que una mesa agrega después sale en su propia tarjeta, con su hora y
    -- marcada «+ AGREGADO», y la fila va por la hora de cada envío (antes se sumaba al final de la comanda vieja, con el reloj
    -- de la primera). Los platos de un mismo envío tienen la misma hora (sent_at). Lo que el pedido lleva en otras estaciones
    -- y lo que hay que empacar va en la primera tarjeta del pedido.
    'orders', (select coalesce(jsonb_agg(q.x order by q.s, q.oid), '[]'::jsonb) from (
      select p.sent_at s, o.id oid, jsonb_build_object('id', o.id, 'label', public.pos_order_label(o.id), 'kind', o.kind, 'day_number', o.day_number,
               'feria_num', o.feria_num,   -- (Feria, 14/12: el número que tiene el cliente, para llevarle el plato)
               'waiter', public.pos_emp_name(o.opened_by), 'first_sent', p.sent_at, 'sent', p.sent_at,
               'added', exists (select 1 from public.pos_items y where y.order_id = o.id and y.status in ('enviado', 'anulado') and y.sent_at < p.sent_at),
               'items', jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'variant', p.variant, 'option', p.option, 'notes', p.notes,
                          'qty', p.qty, 'sent_at', p.sent_at, 'extra_de', p.extra_de,
                          'para', (select trim_scale(pp.qty)::text || ' ' || pp.name || case when pp.variant <> '' then ' ' || pp.variant else '' end
                                   from public.pos_items pp where pp.id = p.extra_de)) order by p.id),
               -- Lo que el mismo pedido tiene pendiente en otras estaciones (para coordinar la salida); en la vista de toda la
               -- cocina, lo que tiene en la barra
               'others', case when p.sent_at = min(min(p.sent_at)) over (partition by o.id) then
                          (select coalesce(jsonb_object_agg(s2.name, z.n), '{}'::jsonb) from (
                            select p2.st, count(*) n from pend p2 where p2.order_id = o.id
                              and ((p_station is not null and p2.st is distinct from p_station) or (p_station is null and p2.barra)) group by p2.st) z
                          join public.kitchen_stations s2 on s2.id = z.st) else '{}'::jsonb end,
               -- Envases, bolsas…: no se marcan, solo se avisan para empacar (lo de la barra no: lo hace la barra)
               'pack', case when p.sent_at = min(min(p.sent_at)) over (partition by o.id) then
                        (select coalesce(jsonb_agg(trim_scale(k.qty)::text || ' × ' || k.name || case when k.variant <> '' then ' ' || k.variant else '' end order by k.id), '[]'::jsonb)
                         from it0 k where k.skip and not k.barra and k.order_id = o.id and k.status = 'enviado' and k.ready_at is null) else '[]'::jsonb end) x
      from pend p join public.pos_orders o on o.id = p.order_id
      where (p_station is null and not p.barra) or p.st = p_station
      group by o.id, p.sent_at) q),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'name', z.name, 'qty', z.qty, 'label', public.pos_order_label(z.order_id),
                 'minutes', round(extract(epoch from z.ready_at - z.sent_at) / 60, 1)) order by z.ready_at desc), '[]'::jsonb)
               from (select * from it where it.ready_at > now() - interval '15 minutes' and ((p_station is null and not it.barra) or it.st = p_station)
                       -- los platos y los extras que salieron en su propia tarjeta (agregados después): se pueden deshacer
                       and (it.extra_de is null or not exists (select 1 from public.pos_items pp where pp.id = it.extra_de and pp.sent_at = it.sent_at))
                     order by it.ready_at desc limit 8) z),
    'today', (select jsonb_build_object('count', count(*), 'avg', round(avg(extract(epoch from it.ready_at - it.sent_at) / 60)::numeric, 1))
              from it where it.ready_at >= t0 and it.extra_de is null and ((p_station is null and not it.barra) or it.st = p_station))
  ) into r;
  return r;
end $$;

-- Marcar platos listos (la cocina no usa PIN: un toque). Sirve también para «deshacer» un toque equivocado.
create or replace function public.pos_kitchen_ready(p_items bigint[], p_ready boolean default true) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.pos_is_device() then raise exception 'Este dispositivo no está autorizado'; end if;
  -- Con el plato van sus extras de la misma tarjeta (mismo envío); un extra agregado después está en su propia tarjeta y se
  -- marca allí (auditoría 30/11, S4)
  if p_ready then
    update public.pos_items x set ready_at = now() where x.status = 'enviado' and x.ready_at is null
      and (x.id = any(p_items) or exists (select 1 from public.pos_items pp where pp.id = x.extra_de and pp.id = any(p_items) and pp.sent_at = x.sent_at));
  else
    update public.pos_items x set ready_at = null, served_at = null where x.ready_at > now() - interval '15 minutes'
      and (x.id = any(p_items) or exists (select 1 from public.pos_items pp where pp.id = x.extra_de and pp.id = any(p_items) and pp.sent_at = x.sent_at));
  end if;
  get diagnostics n = row_count; return n;
end $$;

-- Pantalla de pedidos para llevar (TV o tablet de cara al cliente): «Preparando» y «¡Listo! Pasa a retirar»
-- con el número del pedido del día. Sale de «Listo» al marcarlo entregado en la caja o a los 30 minutos.
-- Si en 90 minutos nadie lo marcó listo en la pantalla de cocina, deja de salir en «Preparando» (ya se entregó sin marcarlo).
create or replace function public.pos_listos() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.pos_is_device() then raise exception 'Este dispositivo no está autorizado'; end if;
  with o as (
    select o.id, o.day_number n, min(i.sent_at) enviado, max(i.sent_at) ultimo,
           count(*) filter (where i.ready_at is null) falta, count(*) filter (where i.ready_at is not null and i.served_at is null) por_entregar, max(i.ready_at) listo_at
    from public.pos_orders o join public.pos_items i on i.order_id = o.id and i.status = 'enviado'
    left join public.dishes dd on dd.id = i.dish_id left join public.categories cc on cc.id = dd.category_id
    where o.kind = 'llevar' and o.status <> 'anulada' and o.opened_at > now() - interval '12 hours' and o.day_number is not null
      and not (coalesce(dd.no_kitchen, false) or (dd.station_id is null and coalesce(cc.no_kitchen, false)))   -- envases y bolsas no frenan «¡Listo!»
    group by o.id, o.day_number
  )
  select jsonb_build_object('now', now(),
    'preparando', coalesce((select jsonb_agg(jsonb_build_object('n', n) order by enviado) from o where falta > 0 and ultimo > now() - interval '90 minutes'), '[]'::jsonb),
    'listos', coalesce((select jsonb_agg(jsonb_build_object('n', n, 'at', listo_at) order by listo_at desc)
                        from o where falta = 0 and por_entregar > 0 and listo_at > now() - interval '30 minutes'), '[]'::jsonb)) into r;
  return r;
end $$;

-- La mesera confirma que ya llevó a la mesa lo que estaba listo
create or replace function public.pos_served(p_emp bigint, p_pin text, p_order bigint) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform public.pos_auth(p_emp, p_pin);
  update public.pos_items set served_at = now() where order_id = p_order and ready_at is not null and served_at is null;
  get diagnostics n = row_count; return n;
end $$;

-- Tiempo promedio por plato (desde que se envía hasta que cocina lo marca listo)
create or replace function public.pos_dish_times(p_days int default 30) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', name, 'count', n, 'avg', a, 'max', mx) order by a desc), '[]'::jsonb)
  from (select name, count(*) n, round(avg(extract(epoch from ready_at - sent_at) / 60)::numeric, 1) a,
               round(max(extract(epoch from ready_at - sent_at) / 60)::numeric, 1) mx
        from public.pos_items where ready_at is not null and sent_at > now() - make_interval(days => greatest(coalesce(p_days, 30), 1))
          and ready_at - sent_at < interval '3 hours' and (public.pos_is_device() or public.can_manage()) group by name) x
$$;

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

-- ---------------------------------------------------------------- Modo evento: pedidos desde el QR de la carta (Edgar, 19/12)
-- Para las akibas, donde las colas son muy grandes: el cliente arma su pedido en la carta (el QR) y lo manda con su nombre (y su
-- teléfono, si quiere). En la tablet sale en «Solicitudes» (zona Feria), por orden de llegada. La mesera lo llama por su nombre,
-- confirma, le da el carnet (el número del 1 al 30) y lo acepta: el pedido queda copiado en su comanda y sale a cocina en el mismo
-- paso (desde el 19/12); lo que venda de más (entradas, bebidas, postres) sale aparte. Después el cliente paga en caja con su número.
-- Si el cliente ya está sentado adentro (Tokio o Edo), la mesera toca su mesa en vez de darle carnet y él paga en su mesa (Edgar,
-- 21/12). El cliente no elige nada: solo la mesera.
-- Nada llega a cocina sin que una mesera lo acepte; los precios y los agotados los revisa la base (wa_check_items), al pedir y al
-- aceptar. Solo recibe pedidos con el modo evento encendido (pos_kv 'modo_evento', lo enciende o apaga quien cobra).
create table if not exists public.feria_solicitudes (
  id           bigint generated always as identity primary key,
  codigo       text not null,
  nombre       text not null,
  telefono     text not null default '',
  items        jsonb not null,
  subtotal     numeric(12,2) not null,
  client_hash  text not null default '',
  status       text not null default 'pendiente' check (status in ('pendiente', 'aceptada', 'descartada')),
  order_id     bigint references public.pos_orders(id) on delete set null,
  atendida_por bigint references public.employees(id) on delete set null,
  atendida_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists feria_solicitudes_pendientes on public.feria_solicitudes (created_at) where status = 'pendiente';
create index if not exists feria_solicitudes_quien on public.feria_solicitudes (client_hash, created_at) where client_hash <> '';
-- Mesa del QR (Edgar, 22/12 y 23/12): las mesas de Tokio y Edo tienen su propio QR (la carta con ?mesa=T4 o ?mesa=E2; la Feria no).
-- Con el modo evento encendido, el pedido que el cliente manda desde ese QR llega con su mesa, para que la mesera lo acepte ahí con
-- un toque (y, si esa mesa ya tiene su cuenta abierta, se suma a esa cuenta).
alter table public.feria_solicitudes add column if not exists mesa_id bigint references public.pos_tables(id) on delete set null;
alter table public.feria_solicitudes enable row level security;

-- ¿Está encendido el modo evento? (la carta lo pregunta para mostrar «Enviar mi pedido a la mesera»)
create or replace function public.menu_evento() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select value = 'true'::jsonb from public.pos_kv where key = 'modo_evento'), false)
$$;

-- El cliente manda su pedido desde la carta. Freno contra abusos como el del pedido por WhatsApp: muchos en un minuto desde
-- cualquier lado, o muchos seguidos desde la misma conexión (más alto que allá: en un evento muchos comparten la misma red o el
-- mismo wifi: 30 cada 10 minutos alcanza para la hora pico de un evento de 250 pedidos).
-- p_mesa: el código del QR de la mesa (T1–T8 Tokio, E1–E5 Edo). Uno que no es de una mesa de adentro se ignora: el pedido llega
-- igual, sin mesa, y la mesera elige dónde (como antes). La carta vieja, sin p_mesa, sigue funcionando.
drop function if exists public.feria_solicitud_crear(jsonb, text, text);
create or replace function public.feria_solicitud_crear(p_items jsonb, p_nombre text, p_telefono text default '', p_mesa text default '')
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare nom text := left(trim(regexp_replace(coalesce(p_nombre, ''), E'[[:cntrl:]\u2028\u2029]+', ' ', 'g')), 40);
        tel text := left(regexp_replace(coalesce(p_telefono, ''), '[^0-9+]', '', 'g'), 20);
        dig int := length(regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g'));
        mcod text := upper(left(regexp_replace(coalesce(p_mesa, ''), '[^A-Za-z0-9]', '', 'g'), 4)); mid bigint; mnom text;
        items jsonb; h jsonb; quien text := ''; cod text; alfabeto text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; i int; intentos int := 0;
begin
  if not public.menu_evento() then raise exception 'Por ahora el pedido se hace con la mesera'; end if;
  if length(nom) < 2 then raise exception 'Escribe tu nombre para que la mesera te llame'; end if;
  if dig > 0 and dig < 10 then raise exception 'Ese teléfono está incompleto: escribe los 11 números (por ejemplo 0414 1234567)'; end if;
  if dig > 15 then raise exception 'Ese teléfono tiene demasiados números'; end if;
  if dig = 0 then tel := ''; end if;
  if (select count(*) from public.feria_solicitudes where created_at > now() - interval '1 minute') >= 40 then
    raise exception 'Hay muchos pedidos en este momento: intenta en un minuto o pídelo con la mesera';
  end if;
  begin h := nullif(current_setting('request.headers', true), '')::jsonb; exception when others then h := null; end;
  quien := coalesce(nullif(trim(h ->> 'cf-connecting-ip'), ''), nullif(trim(h ->> 'x-real-ip'), ''),
                    nullif(trim(split_part(h ->> 'x-forwarded-for', ',', 1)), ''), '');
  if quien <> '' then
    quien := md5('feria_solicitudes:' || quien);
    if (select count(*) from public.feria_solicitudes where client_hash = quien and created_at > now() - interval '10 minutes') >= 30 then
      raise exception 'Mandaste muchos pedidos seguidos: pídeselo a la mesera';
    end if;
  end if;
  items := public.wa_check_items(p_items);
  if mcod ~ '^[TE][0-9]{1,2}$' then
    select t.id, t.area || ' ' || t.number into mid, mnom from public.pos_tables t
    where t.active and t.area = case left(mcod, 1) when 'T' then 'Tokio' else 'Edo' end and t.number = substr(mcod, 2)::int;
  end if;
  loop
    cod := '';
    for i in 1..4 loop cod := cod || substr(alfabeto, 1 + floor(random() * length(alfabeto))::int, 1); end loop;
    exit when not exists (select 1 from public.feria_solicitudes s where s.codigo = cod and s.status = 'pendiente');
    intentos := intentos + 1;
    if intentos > 10 then raise exception 'No se pudo mandar el pedido: intenta de nuevo'; end if;
  end loop;
  insert into public.feria_solicitudes (codigo, nombre, telefono, items, subtotal, client_hash, mesa_id)
  values (cod, nom, tel, items, public.wa_items_total(items), quien, mid);
  return jsonb_build_object('codigo', cod, 'nombre', nom, 'subtotal', public.wa_items_total(items), 'mesa', mnom);
end $$;

-- «Solicitudes» en la tablet: las que esperan (de las últimas 3 horas), la primera que llegó arriba, como la fila.
-- El teléfono no se muestra (solo si lo dejó); pasa al pedido al aceptar.
create or replace function public.pos_solicitudes() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.pos_is_device() then raise exception 'Este dispositivo no está autorizado'; end if;
  return jsonb_build_object('on', public.menu_evento(), 'lista', coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id, 'codigo', s.codigo, 'nombre', s.nombre, 'tel', s.telefono <> '',
             'subtotal', s.subtotal, 'at', s.created_at,
             'mesa', case when t.id is not null then jsonb_build_object('id', t.id, 'area', t.area, 'nombre', t.area || ' ' || t.number) end,
             'items', (select coalesce(jsonb_agg(jsonb_build_object('name', x ->> 'name', 'variant', x ->> 'variant', 'option', x ->> 'option',
                                                                      'notes', x ->> 'notes', 'qty', (x ->> 'qty')::numeric)), '[]'::jsonb)
                       from jsonb_array_elements(s.items) x)) order by s.created_at, s.id)
    from public.feria_solicitudes s left join public.pos_tables t on t.id = s.mesa_id and t.active
    where s.status = 'pendiente' and s.created_at > now() - interval '3 hours'), '[]'::jsonb));
end $$;

-- Aceptar: abre el pedido en un lugar libre de la Feria (el del mismo número del carnet si está libre), con el nombre y el
-- teléfono del cliente y el número del carnet, copia lo que pidió y lo envía a cocina (se revisan otra vez precios y agotados).
-- De dónde vino el pedido queda en la solicitud (order_id) y en el registro («solicitud_aceptar»).
-- Todo o nada: si el número ya lo tiene otro pedido abierto o algo se agotó, no se abre nada.
create or replace function public.pos_solicitud_aceptar(p_emp bigint, p_pin text, p_id bigint, p_num integer)
returns bigint language plpgsql security definer set search_path = public as $$
declare s record; t record; items jsonb; pid bigint; svc numeric;
begin
  perform public.pos_auth(p_emp, p_pin);
  if p_num is null or p_num < 1 or p_num > 30 then raise exception 'El número del carnet va del 1 al 30'; end if;
  select * into s from public.feria_solicitudes where id = p_id for update;
  if s.id is null or s.status <> 'pendiente' then raise exception 'Esta solicitud ya la atendió otra persona'; end if;
  items := public.wa_check_items(s.items);
  select coalesce(service_pct, 10) into svc from public.gestion_settings limit 1;
  for t in select x.id from public.pos_tables x
           where x.active and x.area = 'Feria' and not exists (select 1 from public.pos_orders o where o.table_id = x.id and o.status = 'abierta')
           order by (x.number = p_num) desc, x.position, x.id loop
    begin
      insert into public.pos_orders (kind, table_id, service_pct, opened_by, day_number, label, phone)
      values ('mesa', t.id, coalesce(svc, 10), p_emp, public.pos_next_number(), s.nombre, s.telefono) returning id into pid;
      exit;
    exception when unique_violation then
      null;   -- otra tablet abrió ese lugar en el mismo instante: el siguiente
    end;
  end loop;
  if pid is null then raise exception 'No hay lugares libres en la Feria: cobra o cierra uno primero'; end if;
  insert into public.pos_log (employee_id, action, order_id) values (p_emp, 'abrir', pid);
  perform public.pos_feria_num(p_emp, p_pin, pid, p_num);
  perform public.pos_add(p_emp, p_pin, pid, items);
  -- Sale a cocina en el mismo paso (Edgar, 19/12, en el evento: un pedido aceptado quedó 25 minutos sin enviar y otro no
  -- salía). Lo que la mesera agregue después sale aparte, como «+ AGREGADO».
  perform public.pos_send_core(p_emp, pid);
  update public.feria_solicitudes set status = 'aceptada', order_id = pid, atendida_por = p_emp, atendida_at = now() where id = s.id;
  insert into public.pos_log (employee_id, action, order_id, detail) values (p_emp, 'solicitud_aceptar', pid, jsonb_build_object('solicitud', s.id));
  return pid;
end $$;

-- Aceptar en una mesa de adentro (Edgar, 21/12): el cliente ya está sentado en Tokio o en Edo (cualquier mesa que no sea de la
-- Feria). La mesera toca la mesa donde se sentó y el pedido se abre ahí, sin carnet, con su nombre y su teléfono (si lo dejó),
-- copia lo que pidió y lo envía a cocina en el mismo paso, como en la Feria (se revisan otra vez precios y agotados). Paga en su
-- mesa como cualquier mesa, con el servicio de siempre. Es otra función y no otra forma de pos_solicitud_aceptar: con dos del
-- mismo nombre la tablet (PostgREST) no sabría cuál llamar. De dónde vino queda en la solicitud (order_id) y en el registro
-- («solicitud_aceptar», con la solicitud y la mesa).
-- Si el pedido vino del QR de esa misma mesa y la mesa ya tiene su cuenta abierta (otra ronda del mismo grupo; Edgar, 23/12), se
-- suma a esa cuenta en vez de abrir otra.
-- Todo o nada: si la mesa ya tiene un pedido abierto (y el pedido no es del QR de esa mesa), si se la abren en el mismo instante
-- desde otra tablet o si algo se agotó, no se abre ni se suma nada y la solicitud sigue esperando.
create or replace function public.pos_solicitud_aceptar_mesa(p_emp bigint, p_pin text, p_id bigint, p_table bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare s record; t record; items jsonb; pid bigint; svc numeric; mesa text; suma boolean := false;
begin
  perform public.pos_auth(p_emp, p_pin);
  select * into s from public.feria_solicitudes where id = p_id for update;
  if s.id is null or s.status <> 'pendiente' then raise exception 'Esta solicitud ya la atendió otra persona'; end if;
  select x.id, x.area, x.number, x.active into t from public.pos_tables x where x.id = p_table;
  if t.id is null or not t.active then raise exception 'Esa mesa no existe o ya no se usa: elige otra'; end if;
  if t.area = 'Feria' then raise exception 'Ese lugar es de la Feria: en la Feria se acepta con el número del carnet'; end if;
  mesa := t.area || ' ' || t.number;
  select o.id into pid from public.pos_orders o where o.table_id = t.id and o.status = 'abierta' for update;
  if pid is not null then
    -- ocupada: solo se suma si el pedido vino del QR de esta misma mesa
    if s.mesa_id is distinct from t.id then raise exception 'La mesa % ya está ocupada: elige otra', mesa; end if;
    suma := true;
  end if;
  items := public.wa_check_items(s.items);
  if not suma then
    select coalesce(service_pct, 10) into svc from public.gestion_settings limit 1;
    begin
      insert into public.pos_orders (kind, table_id, service_pct, opened_by, day_number, label, phone)
      values ('mesa', t.id, coalesce(svc, 10), p_emp, public.pos_next_number(), s.nombre, s.telefono) returning id into pid;
    exception when unique_violation then
      -- otra tablet abrió esa mesa en el mismo instante
      raise exception 'La mesa % ya está ocupada: elige otra', mesa;
    end;
    insert into public.pos_log (employee_id, action, order_id) values (p_emp, 'abrir', pid);
  end if;
  perform public.pos_add(p_emp, p_pin, pid, items);
  -- Sale a cocina en el mismo paso, como en la Feria (si se sumó a una cuenta, sale como «+ AGREGADO», junto con lo que esa mesa
  -- tuviera sin enviar); lo que la mesera agregue después sale aparte
  perform public.pos_send_core(p_emp, pid);
  update public.feria_solicitudes set status = 'aceptada', order_id = pid, atendida_por = p_emp, atendida_at = now() where id = s.id;
  insert into public.pos_log (employee_id, action, order_id, detail)
  values (p_emp, 'solicitud_aceptar', pid, jsonb_build_object('solicitud', s.id, 'mesa', t.id) || case when suma then '{"suma": true}'::jsonb else '{}'::jsonb end);
  return pid;
end $$;

-- Descartar (repetida, de broma, o el cliente se fue)
create or replace function public.pos_solicitud_descartar(p_emp bigint, p_pin text, p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.pos_auth(p_emp, p_pin);
  update public.feria_solicitudes set status = 'descartada', atendida_por = p_emp, atendida_at = now() where id = p_id and status = 'pendiente';
  if not found then raise exception 'Esta solicitud ya la atendió otra persona'; end if;
  insert into public.pos_log (employee_id, action, detail) values (p_emp, 'solicitud_descartar', jsonb_build_object('solicitud', p_id));
end $$;

-- Encender o apagar el modo evento (quien cobra)
create or replace function public.pos_modo_evento(p_emp bigint, p_pin text, p_on boolean)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  perform public.pos_auth_charge(p_emp, p_pin);
  insert into public.pos_kv (key, value, updated_at) values ('modo_evento', to_jsonb(coalesce(p_on, false)), now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
  insert into public.pos_log (employee_id, action, detail) values (p_emp, 'modo_evento', jsonb_build_object('on', coalesce(p_on, false)));
  return coalesce(p_on, false);
end $$;

-- ---------------------------------------------------------------- Permisos de las funciones
do $$
declare f text;
begin
  foreach f in array array[
    'pos_is_device()', 'pos_auth(bigint, text)', 'pos_emp_name(bigint)', 'pos_rate()', 'pos_order_label(bigint)', 'pos_totals(bigint)',
    'pos_print(text, text)', 'pos_next_number()', 'pos_staff()', 'pos_check_pin(bigint, text)', 'pos_pin_login(text, boolean)', 'pos_state()', 'pos_order(bigint)',
    'pos_open(bigint, text, bigint, text)', 'pos_add(bigint, text, bigint, jsonb)', 'pos_send(bigint, text, bigint)',
    'pos_enviar(bigint, text, bigint, jsonb)', 'pos_item_edit(bigint, text, bigint, numeric, text)',
    'pos_void(bigint, text, bigint, text)', 'pos_discount(bigint, text, bigint, numeric, text)', 'pos_move(bigint, text, bigint, bigint)', 'pos_pasar_mesa(bigint, text, bigint, bigint)', 'pos_sin_datos(bigint, text, bigint, text)', 'pos_feria_num(bigint, text, bigint, integer)',
    'pos_set_phone(bigint, text, bigint, text)', 'pos_clientes_hoy(bigint, text)',
    'pos_solicitudes()', 'pos_solicitud_aceptar(bigint, text, bigint, integer)', 'pos_solicitud_aceptar_mesa(bigint, text, bigint, bigint)',
    'pos_solicitud_descartar(bigint, text, bigint)', 'pos_modo_evento(bigint, text, boolean)',
    'pos_bill_text(bigint, text)', 'pos_precuenta(bigint, text, bigint)', 'pos_pay(bigint, text, bigint, jsonb, text, boolean, boolean, text, numeric, numeric, text)',
    'pos_canje(bigint, text, bigint, jsonb)', 'pos_canje_quitar(bigint, text, bigint)',
    'pos_open_delivery(bigint, text, text, text, text, numeric, text)', 'pos_set_delivery(bigint, text, bigint, text, text, text, numeric, text)',
    'pos_set_available(bigint, text, bigint, boolean)', 'pos_set_options_out(bigint, text, bigint, text[])',
    'pos_set_customer(bigint, text, bigint, text, text, text, text, boolean, bigint, text)', 'pos_inventory()', 'pos_count(bigint, text, jsonb)',
    'pos_session_report(bigint)', 'pos_report_next(integer)', 'pos_report_done(bigint, boolean, text)', 'pos_ranking(date, date)', 'pos_tops()', 'pos_top_dishes(integer)', 'pos_notas(integer)',
    'pos_cancel(bigint, text, bigint, text)', 'pos_set_rate(numeric, text, bigint, text, date, numeric)', 'pos_cash_open(bigint, text, numeric, numeric)',
    'pos_cash_summary(bigint)', 'pos_sync_day(date, boolean)', 'pos_cash_close(bigint, text, jsonb, text)', 'pos_print_next(int)',
    'pos_print_done(bigint, boolean, text)', 'pos_set_pin(bigint, text)', 'pos_set_split(bigint, text, bigint, jsonb)',
    'pos_split(bigint)', 'pos_split_units(bigint)', 'pos_person_name(int)', 'pos_incoming_push(jsonb)', 'pos_incoming_list(text)',
    'pos_incoming_checked(text, text)', 'pos_bridge_check(int, jsonb)', 'pos_alerts_seen(bigint, text)',
    'pos_cash_preview(bigint, text, jsonb, text)', 'pos_auth_charge(bigint, text)', 'pos_device_hello(text, text, text)',
    'pos_tabs_list()', 'pos_tab_pay(bigint, text, bigint, jsonb, text, text)', 'pos_tab_balance(bigint)', 'pos_outside()',
    'pos_purchase(bigint, text, jsonb, text, text)', 'pos_incoming_ignore(bigint, text, bigint)', 'pos_payment_verify(bigint, text, bigint)',
    'pos_cash_out(bigint, text, text, numeric, text, text, bigint)', 'pos_cash_out_void(bigint, text, bigint, text)', 'pos_drop_empty(bigint, text, bigint)', 'pos_week_report(date)', 'pos_week_queue()', 'pos_kitchen(bigint)', 'pos_listos()', 'pos_kitchen_ready(bigint[], boolean)', 'pos_served(bigint, text, bigint)', 'pos_dish_times(integer)'] loop
    execute format('revoke execute on function public.%s from anon, public', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
-- Funciones internas: solo las llaman otras funciones.
revoke execute on function public.pos_print(text, text) from authenticated;
-- Ninguna pantalla la usa (la tablet busca con pos_customer_search, que tapa los datos) y daba la cédula, el teléfono y el correo
-- completos a cualquier PIN (revisión del 14/12)
revoke execute on function public.pos_find_customer(bigint, text, text) from anon, public, authenticated;
revoke execute on function public.pos_pay_core(bigint, bigint, jsonb, text, boolean, timestamptz, boolean, jsonb) from anon, public, authenticated;
revoke execute on function public.inv_consume_item(bigint, int) from anon, public, authenticated;
revoke execute on function public.pos_match_incoming() from anon, public, authenticated;
revoke execute on function public.pos_inv_close(jsonb, text, boolean) from anon, public, authenticated;
revoke execute on function public.pos_sync_day(date, boolean) from authenticated;
revoke execute on function public.pos_bill_text(bigint, text) from authenticated;
revoke execute on function public.pos_session_report(bigint) from authenticated;
revoke execute on function public.pos_next_number() from authenticated;
revoke execute on function public.pos_ranking(date, date) from authenticated;
revoke execute on function public.pos_week_report(date) from authenticated;
revoke execute on function public.pos_customer_id(text) from anon, public, authenticated;
revoke execute on function public.pos_give_change(bigint, numeric, text, numeric, bigint, bigint, int) from anon, public, authenticated;
revoke execute on function public.pos_change_to_tip(bigint, numeric, text, text, numeric, bigint, bigint, int) from anon, public, authenticated;
-- Ayudantes internos: los usan otras funciones; ningún equipo los llama directo.
revoke execute on function public.pos_tab_balance(bigint) from anon, public, authenticated;
revoke execute on function public.pos_tab_comidas(bigint) from anon, public, authenticated;
revoke execute on function public.pos_emp_name(bigint) from anon, public, authenticated;
revoke execute on function public.pos_order_label(bigint) from anon, public, authenticated;
revoke execute on function public.pos_split(bigint) from anon, public, authenticated;
revoke execute on function public.pos_split_units(bigint) from anon, public, authenticated;
revoke execute on function public.pos_totals(bigint) from anon, public, authenticated;
revoke execute on function public.pos_rate() from anon, public, authenticated;
-- Ayudantes de formato de tickets y comandas (revisión del 25/11): los usan solo funciones con permisos elevados, que
-- siguen pudiendo. Abiertos al público, pos_line con un ancho gigante armaba cientos de megas.
revoke execute on function public.pos_line(text, text, integer), public.pos_money(numeric), public.pos_doc(text),
  public.pos_person_name(integer), public.pos_now_txt() from anon, public, authenticated;
-- (el teléfono del cliente y su línea en la copia de caja: solo las usan otras funciones)
revoke execute on function public.pos_tel_norm(text), public.pos_tel_txt(text), public.pos_tel_wa(text), public.pos_cliente_linea(bigint)
  from anon, public, authenticated;
-- (la carta, sin sesión: preguntar si está el modo evento y mandar el pedido; lo demás del modo evento, solo la tablet)
revoke execute on function public.menu_evento(), public.feria_solicitud_crear(jsonb, text, text, text) from public;
grant execute on function public.menu_evento(), public.feria_solicitud_crear(jsonb, text, text, text) to anon, authenticated;
-- Tablas internas (sin políticas): nadie entra directo, solo a través de las funciones.
do $$
declare t text;
begin
  foreach t in array array['pos_bridge_releases', 'pos_devices', 'pos_incoming', 'pos_kv', 'inv_soldout_auto', 'feria_solicitudes'] loop
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
  foreach t in array array['pos_tab_moves', 'svc_lines', 'svc_months'] loop
    if to_regclass('public.' || t) is not null then execute format('revoke all on public.%I from anon', t); end if;
  end loop;
  -- TRUNCATE no respeta las políticas de fila: nadie desde la app lo necesita.
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('revoke truncate, references, trigger on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- Revisión de seguridad de Supabase (asesor)
-- Funciones auxiliares con search_path fijo (no dependen de quién las llama).
do $$
declare f text;
begin
  foreach f in array array['unit_family(text)', 'unit_factor(text)', 'touch_updated_at()', 'pos_now_txt()', 'pos_line(text, text, integer)',
                           'pos_money(numeric)', 'pos_person_name(integer)', 'pos_doc(text)'] loop
    if to_regprocedure('public.' || f) is not null then execute format('alter function public.%s set search_path = public', f); end if;
  end loop;
  -- Sin sesión iniciada no se llama a nada de esto (los disparadores siguen funcionando: no necesitan este permiso).
  foreach f in array array['can_manage()', 'can_manage_or_service()', 'inv_check()', 'log_price_change()'] loop
    if to_regprocedure('public.' || f) is not null then execute format('revoke execute on function public.%s from anon, public', f); end if;
  end loop;
  -- Las políticas de las tablas usan estas dos con la sesión iniciada: se dejan para authenticated.
  grant execute on function public.can_manage() to authenticated;
  if to_regprocedure('public.can_manage_or_service()') is not null then grant execute on function public.can_manage_or_service() to authenticated; end if;
  foreach f in array array['inv_check()', 'log_price_change()', 'touch_updated_at()'] loop
    if to_regprocedure('public.' || f) is not null then execute format('revoke execute on function public.%s from authenticated', f); end if;
  end loop;
end $$;

-- Para contar rápido los PIN equivocados de cada persona (pos_auth lo mira en cada llamada)
create index if not exists pos_log_pin_fallido on public.pos_log (employee_id, at) where action = 'pin_fallido';

-- ---------------------------------------------------------------- Números siempre de verdad
-- Montos y cantidades nunca son NaN, infinito ni absurdos, venga de donde venga (abs(NaN) no es menor que nada).
do $$
declare c record;
begin
  for c in select * from (values
      ('pos_payments', 'pos_payments_numeros', 'abs(amount) < 1e12 and abs(amount_ref) < 1e12 and abs(coalesce(rate, 0)) < 1e12'),
      ('pos_orders', 'pos_orders_numeros', 'abs(discount) < 1e12 and abs(coalesce(delivery_fee, 0)) < 1e12 and abs(coalesce(rate, 0)) < 1e12 and abs(coalesce(service_pct, 0)) <= 100'),
      ('pos_items', 'pos_items_numeros', 'abs(qty) < 1e6 and abs(unit_price) < 1e12 and abs(coalesce(list_price, 0)) < 1e12'),
      ('pos_rates', 'pos_rates_numeros', 'abs(eur) < 1e12'),
      ('pos_tab_moves', 'pos_tab_moves_numeros', 'abs(amount_ref) < 1e12'),
      ('pos_sessions', 'pos_sessions_numeros', 'abs(coalesce(opening_usd, 0)) < 1e12 and abs(coalesce(opening_bs, 0)) < 1e12'),
      ('ingredients', 'ingredients_numeros', 'abs(coalesce(stock_qty, 0)) < 1e9'),
      ('inventory_movements', 'inventory_movements_numeros', 'abs(qty) < 1e9 and abs(coalesce(qty_stock, 0)) < 1e9 and abs(coalesce(stock_after, 0)) < 1e9')
    ) as t(tabla, nombre, regla) loop
    if not exists (select 1 from pg_constraint where conname = c.nombre) then
      execute format('alter table public.%I add constraint %I check (%s)', c.tabla, c.nombre, c.regla);
    end if;
  end loop;
end $$;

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
