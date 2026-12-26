-- ============================================================================
-- Cambios de ingredientes entre maids (Edgar, 21/12). En su mochila, una maid toca un ingrediente, «Cambiar», elige a una
-- compañera y uno de los ingredientes de ella: 1 por 1, de la misma rareza. Una carta con brillo se cambia por otra con el
-- mismo brillo o por una normal (Edgar, 26/12: «También por normal»): neón por neón o por normal, pero no neón por dorado. Manda la propuesta con su PIN y su carta queda reservada: no se vende, no se cocina, no
-- se usa ni se ofrece otra vez. La compañera la ve en Mi perfil y la acepta con su PIN o la rechaza; la que propuso la puede
-- cancelar. Al aceptar se cambian las dos cartas de una vez; si se rechaza, se cancela o termina el día de turno (6 a. m.),
-- la carta vuelve a la mochila. Hasta 3 cambios hechos por día cada una (un cambio aceptado cuenta para las dos) y hasta 3
-- propuestas esperando de cada una. Solo ingredientes: nunca páginas, platos, packs, fichas ni potenciadores, y nada de
-- regalos de un solo lado. Edgar ve la lista en Gestión › Equipo › Misiones (gestion_trueques), sin poder tocarla.
-- Va después de drops.sql (usa drp_*, mis_* y las cartas «reservada» y «trocada» de drp_cartas). Se puede volver a correr.
-- ============================================================================

-- Las reglas: «por_dia» cambios hechos por día de cada maid, «esperando» propuestas suyas esperando respuesta y «activo»
-- (apagado, no sale el botón «Cambiar» y no se aceptan cambios). Se cambian en pos_kv 'trueques' (por ejemplo {"por_dia": 5}).
create or replace function public.drp_trueque_reglas() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('activo', coalesce((r ->> 'activo')::boolean, true),
                            'por_dia', greatest(coalesce((r ->> 'por_dia')::int, 3), 0),
                            'esperando', greatest(coalesce((r ->> 'esperando')::int, 3), 0))
  from (select '{"activo": true, "por_dia": 3, "esperando": 3}'::jsonb || coalesce((select value from public.pos_kv where key = 'trueques'), '{}'::jsonb) as r) z $$;

-- Una fila por propuesta. «de» propone y ofrece su carta (carta_de, con el brillo «acabado», que queda reservada); a «para» le
-- pide una carta de item_para con el brillo «acabado_para» (el mismo o normal, o al revés si la suya es normal). Al aceptar se guarda qué carta de ella se fue (carta_para) y las dos que llegaron (nueva_de, la que
-- recibe «de»; nueva_para, la que recibe «para»). fecha: el día de turno en que se propuso (vence al empezar el siguiente);
-- dia: el día de turno en que se aceptó (el tope de cada día).
create table if not exists public.drp_trueques (
  id          bigserial primary key,
  de          bigint not null references public.employees(id) on delete cascade,
  para        bigint not null references public.employees(id) on delete cascade,
  fecha       date not null,
  carta_de    bigint not null references public.drp_cartas(id) on delete cascade,
  item_de     text not null references public.drp_items(id),
  acabado     text not null default '' check (acabado in ('', 'neon', 'dorado', 'especial')),
  rareza      text not null check (rareza in ('comun', 'poco', 'raro', 'leg')),
  item_para   text not null references public.drp_items(id),
  acabado_para text not null default '' check (acabado_para in ('', 'neon', 'dorado', 'especial')),
  estado      text not null default 'pendiente' check (estado in ('pendiente', 'aceptado', 'rechazado', 'cancelado', 'vencido')),
  motivo      text,                                  -- (cancelado sin que nadie lo pidiera: «sin_carta», la comanda de la carta se anuló)
  carta_para  bigint references public.drp_cartas(id) on delete set null,
  nueva_de    bigint references public.drp_cartas(id) on delete set null,
  nueva_para  bigint references public.drp_cartas(id) on delete set null,
  dia         date,
  at          timestamptz not null default now(),
  cerrado_at  timestamptz,
  check (de <> para));
-- (las que esperan son pocas: así el aviso de mis_estado y lo que vence son una cuenta chica, aunque la tabla crezca)
create index if not exists drp_trueques_pend on public.drp_trueques (fecha) where estado = 'pendiente';
create index if not exists drp_trueques_para_pend on public.drp_trueques (para) where estado = 'pendiente';
create index if not exists drp_trueques_de_pend on public.drp_trueques (de) where estado = 'pendiente';
create unique index if not exists drp_trueques_carta_pend on public.drp_trueques (carta_de) where estado = 'pendiente';
create index if not exists drp_trueques_dia on public.drp_trueques (dia) where estado = 'aceptado';
create index if not exists drp_trueques_fecha on public.drp_trueques (fecha);
alter table public.drp_trueques add column if not exists acabado_para text not null default '';   -- (bases de prueba de antes del 26/12)
alter table public.drp_trueques enable row level security;   -- sin políticas: solo a través de las funciones
revoke all on public.drp_trueques from anon, authenticated;

-- ---------------------------------------------------------------- Lo que usan las demás
-- La rareza y el brillo como se dicen («común», «neón»)
create or replace function public.drp_trueque_rareza(p text) returns text
language sql immutable set search_path = public as $$
  select case p when 'comun' then 'común' when 'poco' then 'poco común' when 'raro' then 'raro' when 'leg' then 'legendario' else coalesce(p, '') end $$;
create or replace function public.drp_trueque_nombre(p_item text, p_acabado text) returns text
language sql stable security definer set search_path = public as $$
  select i.nombre || case coalesce(p_acabado, '') when 'neon' then ' neón' when 'dorado' then ' dorado' when 'especial' then ' especial' else '' end
  from public.drp_items i where i.id = p_item $$;
-- ¿Se pueden cambiar dos cartas con estos brillos? El mismo brillo, o una de las dos normal (neón por dorado, no)
create or replace function public.drp_trueque_brillo_ok(a text, b text) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(a, '') = coalesce(b, '') or coalesce(a, '') = '' or coalesce(b, '') = '' $$;
-- Un ingrediente como lo dibuja la tablet (su pixel art sale de «item» y «acabado»)
create or replace function public.drp_trueque_cosa(p_item text, p_acabado text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('item', i.id, 'tipo', i.tipo, 'nombre', i.nombre, 'rareza', i.rareza, 'zona', i.zona, 'icono', i.icono, 'base', i.base,
                            'tercios', i.tercios, 'acabado', coalesce(p_acabado, ''))
  from public.drp_items i where i.id = p_item $$;
-- Una propuesta: quién propone y a quién, lo que da la que propone («da») y lo que pide («pide»)
create or replace function public.drp_trueque_json(t public.drp_trueques) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', t.id, 'estado', case when t.estado = 'pendiente' and t.fecha < public.mis_hoy() then 'vencido' else t.estado end,
    'motivo', t.motivo, 'fecha', t.fecha, 'dia', t.dia, 'at', t.at, 'cerrado_at', t.cerrado_at,
    'de', jsonb_build_object('id', t.de, 'nombre', public.pos_emp_name(t.de)), 'para', jsonb_build_object('id', t.para, 'nombre', public.pos_emp_name(t.para)),
    'da', public.drp_trueque_cosa(t.item_de, t.acabado) || jsonb_build_object('carta', t.carta_de), 'pide', public.drp_trueque_cosa(t.item_para, t.acabado_para)) $$;
-- Los cambios hechos (aceptados) de una maid en un día de turno: los que propuso y los que aceptó
create or replace function public.drp_trueques_hechos(p_emp bigint, p_dia date) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.drp_trueques t where t.estado = 'aceptado' and t.dia = p_dia and (t.de = p_emp or t.para = p_emp) $$;
-- Sus propuestas esperando respuesta
create or replace function public.drp_trueques_esperando(p_emp bigint) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.drp_trueques t where t.estado = 'pendiente' and t.de = p_emp $$;

-- Las propuestas de un día de turno que ya terminó vencen y las que perdieron su carta (se anuló la comanda que la dio) se
-- cancelan: la carta reservada vuelve a la mochila. Las que esperan son pocas, así que sin nada viejo no hace nada. Las que
-- otra llamada está moviendo en ese momento (aceptar, rechazar, cancelar) se saltan: esa llamada decide.
create or replace function public.drp_trueques_vencer() returns int
language plpgsql volatile security definer set search_path = public as $$
declare f date := public.mis_hoy(); t record; n int := 0;
begin
  if not exists (select 1 from public.drp_trueques x where x.estado = 'pendiente') then return 0; end if;   -- (casi siempre: por índice)
  for t in select x.id, x.carta_de, x.fecha < f as viejo from public.drp_trueques x left join public.drp_cartas c on c.id = x.carta_de
           where x.estado = 'pendiente' and (x.fecha < f or c.estado is distinct from 'reservada' or c.employee_id is distinct from x.de)
           order by x.id for update of x skip locked loop
    update public.drp_trueques set estado = case when t.viejo then 'vencido' else 'cancelado' end,
      motivo = case when t.viejo then null else 'sin_carta' end, cerrado_at = now() where id = t.id;
    update public.drp_cartas set estado = 'mochila' where id = t.carta_de and estado = 'reservada';
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------- El aviso de Mi perfil (dentro de mis_estado, sin PIN: ya lo pidió)
-- Las propuestas de hoy que le llegaron, para el aviso («Nami te propone un cambio») y el puntito de Mi perfil. Es liviano:
-- las que esperan van por índice y casi siempre son cero. Sin las reglas prendidas va {"activo": false} (sin botón «Cambiar»).
create or replace function public.drp_trueques_aviso(p_emp bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare f date := public.mis_hoy(); r jsonb := public.drp_trueque_reglas();
begin
  if not (r ->> 'activo')::boolean then return jsonb_build_object('activo', false); end if;
  perform public.drp_trueques_vencer();
  return jsonb_build_object('activo', true,
    'llegan', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'de', public.pos_emp_name(t.de), 'da', public.drp_trueque_nombre(t.item_de, t.acabado),
                          'da_item', t.item_de, 'pide', public.drp_trueque_nombre(t.item_para, t.acabado_para), 'pide_item', t.item_para, 'acabado', t.acabado,
                          'acabado_para', t.acabado_para) order by t.id)
                        from public.drp_trueques t where t.para = p_emp and t.estado = 'pendiente' and t.fecha = f), '[]'::jsonb));
end $$;

-- ---------------------------------------------------------------- Funciones de la tablet (con el PIN de la maid)
-- Lo de sus cambios para la mochila: los que hizo hoy y el tope, sus propuestas esperando (con la carta reservada, que la
-- mochila muestra apagada), las que le llegaron (con cuántas tiene de lo que le piden) y lo que pasó hoy con las demás
create or replace function public.drp_trueques(p_emp bigint, p_pin text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare f date := public.mis_hoy(); r jsonb := public.drp_trueque_reglas();
begin
  perform public.pos_auth(p_emp, p_pin);
  if not public.mis_juega(p_emp) then return jsonb_build_object('activo', false); end if;
  perform public.drp_trueques_vencer();
  return jsonb_build_object('activo', (r ->> 'activo')::boolean, 'fecha', f, 'hoy', public.drp_trueques_hechos(p_emp, f),
    'por_dia', (r -> 'por_dia'), 'esperando_max', (r -> 'esperando'),
    'mias', coalesce((select jsonb_agg(public.drp_trueque_json(t) order by t.id) from public.drp_trueques t where t.de = p_emp and t.estado = 'pendiente'), '[]'::jsonb),
    'llegan', coalesce((select jsonb_agg(public.drp_trueque_json(t) || jsonb_build_object(
                          'tiene', (select count(*) from public.drp_cartas c where c.employee_id = p_emp and c.estado = 'mochila' and c.item_id = t.item_para
                                      and c.acabado = t.acabado_para),
                          'hoy_de', public.drp_trueques_hechos(t.de, f)) order by t.id)
                        from public.drp_trueques t where t.para = p_emp and t.estado = 'pendiente'), '[]'::jsonb),
    'cerrados', coalesce((select jsonb_agg(public.drp_trueque_json(t) order by t.cerrado_at desc, t.id desc) from (
                          select x.* from public.drp_trueques x where (x.de = p_emp or x.para = p_emp) and x.estado <> 'pendiente' and x.fecha >= f - 1
                            and x.cerrado_at >= public.mis_turno_ini(f) order by x.cerrado_at desc, x.id desc limit 6) t), '[]'::jsonb));
end $$;

-- Para elegir: las compañeras que juegan (activas, meseras y cajeras) y, de cada una, sus ingredientes de la misma rareza con
-- un brillo que se pueda cambiar por el de la carta que ofrece (el mismo o normal; si la suya es normal, cualquiera), cada
-- brillo aparte y sin el mismo ingrediente (cambiarlo por otro igual no sirve), con cuántas tiene
create or replace function public.drp_trueque_opciones(p_emp bigint, p_pin text, p_carta bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare f date := public.mis_hoy(); r jsonb := public.drp_trueque_reglas(); c public.drp_cartas; it public.drp_items; rz text;
begin
  perform public.pos_auth(p_emp, p_pin);
  perform public.drp_puede(p_emp);
  if not (r ->> 'activo')::boolean then raise exception 'Los cambios están apagados por ahora'; end if;
  perform public.drp_trueques_vencer();
  select * into c from public.drp_cartas where id = p_carta and employee_id = p_emp;
  if c.id is null or c.estado <> 'mochila' then raise exception 'Esa carta ya no está en tu mochila'; end if;
  select * into it from public.drp_items where id = c.item_id;
  if it.tipo <> 'ingrediente' then raise exception 'Solo se cambian ingredientes'; end if;
  rz := coalesce(c.datos ->> 'rareza', it.rareza);
  return jsonb_build_object('carta', public.drp_trueque_cosa(it.id, c.acabado) || jsonb_build_object('id', c.id, 'rareza', rz),
    'hoy', public.drp_trueques_hechos(p_emp, f), 'por_dia', r -> 'por_dia', 'esperando', public.drp_trueques_esperando(p_emp), 'esperando_max', r -> 'esperando',
    'companeras', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'nombre', public.pos_emp_name(e.id), 'hoy', public.drp_trueques_hechos(e.id, f),
                     'ingredientes', coalesce((select jsonb_agg(public.drp_trueque_cosa(z.item_id, z.acabado) || jsonb_build_object('n', z.n)
                                                                 order by i.orden, i.id, array_position(array['', 'neon', 'dorado', 'especial'], z.acabado))
                                               from (select x.item_id, x.acabado, count(*)::int as n from public.drp_cartas x join public.drp_items y on y.id = x.item_id
                                                     where x.employee_id = e.id and x.estado = 'mochila' and y.tipo = 'ingrediente'
                                                       and public.drp_trueque_brillo_ok(c.acabado, x.acabado)
                                                       and coalesce(x.datos ->> 'rareza', y.rareza) = rz and x.item_id <> c.item_id
                                                     group by x.item_id, x.acabado) z
                                               join public.drp_items i on i.id = z.item_id), '[]'::jsonb))
                     order by public.pos_emp_name(e.id), e.id)
                   from public.employees e where e.id <> p_emp and public.mis_juega(e.id)), '[]'::jsonb));
end $$;

-- Proponer: ofrece su carta p_carta a p_para y le pide una de p_item con el brillo p_acabado (sin decirlo: el mismo de la suya,
-- como las tablets de antes del 26/12). Su carta queda reservada.
drop function if exists public.drp_trueque_proponer(bigint, text, bigint, bigint, text);
create or replace function public.drp_trueque_proponer(p_emp bigint, p_pin text, p_carta bigint, p_para bigint, p_item text,
                                                        p_acabado text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare f date := public.mis_hoy(); r jsonb := public.drp_trueque_reglas(); c public.drp_cartas; it public.drp_items; pi public.drp_items;
  rz text; nom text; tid bigint; ap text;
begin
  perform public.pos_auth(p_emp, p_pin);
  perform public.drp_puede(p_emp);
  if not (r ->> 'activo')::boolean then raise exception 'Los cambios están apagados por ahora'; end if;
  perform public.drp_trueques_vencer();
  perform pg_advisory_xact_lock(hashtext('mochila'), p_emp::int);
  select * into c from public.drp_cartas where id = p_carta and employee_id = p_emp for update;
  if c.id is null or c.estado <> 'mochila' then raise exception 'Esa carta ya no está en tu mochila'; end if;
  select * into it from public.drp_items where id = c.item_id;
  if it.tipo <> 'ingrediente' then
    raise exception 'Solo se cambian ingredientes: las páginas, los platos, los packs y las fichas no'; end if;
  if p_para is null or p_para = p_emp or not public.mis_juega(p_para) then raise exception 'Elige a una compañera que juegue'; end if;
  nom := public.pos_emp_name(p_para);
  select * into pi from public.drp_items where id = p_item;
  if pi.id is null or pi.tipo <> 'ingrediente' then raise exception 'Elige uno de los ingredientes de %', nom; end if;
  if pi.id = it.id then raise exception 'Elige un ingrediente distinto al tuyo'; end if;
  rz := coalesce(c.datos ->> 'rareza', it.rareza);
  if pi.rareza <> rz then
    raise exception 'Solo se cambia por un ingrediente de la misma rareza: tu % es %', it.nombre, public.drp_trueque_rareza(rz); end if;
  ap := coalesce(p_acabado, c.acabado);
  if ap not in ('', 'neon', 'dorado', 'especial') then raise exception 'Elige uno de los ingredientes de %', nom; end if;
  if not public.drp_trueque_brillo_ok(c.acabado, ap) then
    raise exception 'Una carta con brillo se cambia por otra con el mismo brillo o por una normal: % por % no', public.drp_trueque_nombre(it.id, c.acabado),
      public.drp_trueque_nombre(pi.id, ap); end if;
  if not exists (select 1 from public.drp_cartas x where x.employee_id = p_para and x.estado = 'mochila' and x.item_id = pi.id
                   and x.acabado = ap and coalesce(x.datos ->> 'rareza', pi.rareza) = rz) then
    raise exception '% ya no tiene %', nom, public.drp_trueque_nombre(pi.id, ap); end if;
  if public.drp_trueques_esperando(p_emp) >= (r ->> 'esperando')::int then
    raise exception 'Ya tienes % propuestas esperando: cancela una o espera a que te respondan', r ->> 'esperando'; end if;
  if public.drp_trueques_hechos(p_emp, f) >= (r ->> 'por_dia')::int then
    raise exception 'Ya hiciste tus % cambios de hoy: mañana puedes cambiar otra vez', r ->> 'por_dia'; end if;
  if public.drp_trueques_hechos(p_para, f) >= (r ->> 'por_dia')::int then
    raise exception '% ya hizo sus % cambios de hoy: prueba mañana', nom, r ->> 'por_dia'; end if;
  insert into public.drp_trueques (de, para, fecha, carta_de, item_de, acabado, rareza, item_para, acabado_para)
  values (p_emp, p_para, f, c.id, it.id, c.acabado, rz, pi.id, ap) returning id into tid;
  update public.drp_cartas set estado = 'reservada', visto = true, avisado = true where id = c.id;
  return (select public.drp_trueque_json(t) from public.drp_trueques t where t.id = tid)
         || jsonb_build_object('esperando', public.drp_trueques_esperando(p_emp), 'esperando_max', r -> 'esperando');
end $$;

-- Aceptar (la compañera, con su PIN): se vuelve a revisar todo con las dos mochilas trabadas (en el mismo orden, así dos
-- cambios a la vez no se traban): que siga esperando y sea de hoy, que la carta reservada siga ahí, que ella tenga todavía
-- el ingrediente (la carta que se va es la más vieja de esa pila), la misma rareza, el tope del día de las dos y el lugar en
-- las dos mochilas (si no cabe, no se hace y lo dice). Las dos cartas quedan «trocada» y a cada una le llega la carta de la
-- otra como nueva («trueque»: no cuenta para los logros ni como botín).
create or replace function public.drp_trueque_aceptar(p_emp bigint, p_pin text, p_trueque bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare f date := public.mis_hoy(); r jsonb := public.drp_trueque_reglas(); t public.drp_trueques; cd public.drp_cartas; cp public.drp_cartas;
  nom text; lim int; a_de int; a_para int; n_de jsonb; n_para jsonb; da text; pide text;
begin
  perform public.pos_auth(p_emp, p_pin);
  perform public.drp_puede(p_emp);
  if not (r ->> 'activo')::boolean then raise exception 'Los cambios están apagados por ahora'; end if;
  select * into t from public.drp_trueques where id = p_trueque;
  if t.id is null or t.para <> p_emp then raise exception 'Ese cambio no es para ti'; end if;
  perform pg_advisory_xact_lock(hashtext('mochila'), least(t.de, t.para)::int);
  perform pg_advisory_xact_lock(hashtext('mochila'), greatest(t.de, t.para)::int);
  select * into t from public.drp_trueques where id = p_trueque for update;
  nom := public.pos_emp_name(t.de);
  if t.estado = 'aceptado' then raise exception 'Ese cambio ya se hizo'; end if;
  if t.estado = 'rechazado' then raise exception 'Ya rechazaste ese cambio'; end if;
  if t.estado = 'cancelado' then raise exception '% canceló ese cambio', nom; end if;
  if t.estado = 'vencido' or t.fecha < f then raise exception 'Ese cambio venció: las propuestas duran hasta que termina el día'; end if;
  da := public.drp_trueque_nombre(t.item_de, t.acabado); pide := public.drp_trueque_nombre(t.item_para, t.acabado_para);
  select * into cd from public.drp_cartas where id = t.carta_de for update;
  if cd.id is null or cd.estado <> 'reservada' or cd.employee_id <> t.de then
    raise exception 'La carta de % ya no está: este cambio no se puede hacer', nom; end if;
  select c.* into cp from public.drp_cartas c where c.employee_id = p_emp and c.estado = 'mochila' and c.item_id = t.item_para and c.acabado = t.acabado_para
  order by c.id limit 1 for update;
  if cp.id is null then raise exception 'Ya no tienes % para este cambio: puedes rechazarlo', pide; end if;
  if coalesce(cd.datos ->> 'rareza', (select i.rareza from public.drp_items i where i.id = cd.item_id))
     is distinct from coalesce(cp.datos ->> 'rareza', (select i.rareza from public.drp_items i where i.id = cp.item_id)) then
    raise exception 'Solo se cambian ingredientes de la misma rareza'; end if;
  if not public.drp_trueque_brillo_ok(cd.acabado, cp.acabado) then
    raise exception 'Una carta con brillo se cambia por otra con el mismo brillo o por una normal'; end if;
  lim := (r ->> 'por_dia')::int;
  if public.drp_trueques_hechos(p_emp, f) >= lim then raise exception 'Ya hiciste tus % cambios de hoy: mañana puedes cambiar otra vez', lim; end if;
  if public.drp_trueques_hechos(t.de, f) >= lim then raise exception '% ya hizo sus % cambios de hoy: este cambio no se puede hacer', nom, lim; end if;
  a_de := public.drp_pilas(t.de); a_para := public.drp_pilas(p_emp);
  update public.drp_cartas set estado = 'trocada', usado_at = now(), visto = true, avisado = true,
    datos = datos || jsonb_build_object('trueque', t.id, 'a', t.para) where id = cd.id;
  update public.drp_cartas set estado = 'trocada', usado_at = now(), visto = true, avisado = true,
    datos = datos || jsonb_build_object('trueque', t.id, 'a', t.de) where id = cp.id;
  n_para := public.drp_dar(p_emp, cd.item_id, cd.acabado, 'trueque', null, jsonb_strip_nulls(jsonb_build_object('trueque', t.id, 'de', cd.id, 'rareza', cd.datos ->> 'rareza')));
  n_de := public.drp_dar(t.de, cp.item_id, cp.acabado, 'trueque', null, jsonb_strip_nulls(jsonb_build_object('trueque', t.id, 'de', cp.id, 'rareza', cp.datos ->> 'rareza')));
  -- (llegan como nuevas en la mochila, sin el aviso de 3 segundos del botín)
  update public.drp_cartas set avisado = true where id in ((n_para ->> 'id')::bigint, (n_de ->> 'id')::bigint);
  perform public.drp_revisar_espacio(p_emp, a_para, format('Tu mochila está llena: haz espacio para %s (vende o cocina una carta) y vuelve a aceptar', da));
  perform public.drp_revisar_espacio(t.de, a_de, format('%s no tiene espacio en su mochila para %s: dile que haga espacio y vuelve a aceptar', nom, pide));
  update public.drp_trueques set estado = 'aceptado', dia = f, cerrado_at = now(), carta_para = cp.id,
    nueva_de = (n_de ->> 'id')::bigint, nueva_para = (n_para ->> 'id')::bigint where id = t.id;
  return (select public.drp_trueque_json(x) from public.drp_trueques x where x.id = t.id)
         || jsonb_build_object('recibes', n_para, 'hoy', public.drp_trueques_hechos(p_emp, f), 'por_dia', lim);
end $$;

-- Rechazar (la compañera) o cancelar (la que propuso): la carta reservada vuelve a la mochila de la que propuso
create or replace function public.drp_trueque_cerrar(p_emp bigint, p_trueque bigint, p_estado text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare t public.drp_trueques;
begin
  select * into t from public.drp_trueques where id = p_trueque for update;
  if t.id is null or (p_estado = 'rechazado' and t.para <> p_emp) or (p_estado = 'cancelado' and t.de <> p_emp) then
    raise exception 'Ese cambio no es tuyo'; end if;
  if t.estado = 'aceptado' then raise exception 'Ese cambio ya se hizo'; end if;
  if t.estado <> 'pendiente' then return public.drp_trueque_json(t); end if;   -- (ya estaba cerrado: no hay nada que hacer)
  update public.drp_trueques set estado = p_estado, cerrado_at = now() where id = t.id returning * into t;
  update public.drp_cartas set estado = 'mochila' where id = t.carta_de and estado = 'reservada';
  return public.drp_trueque_json(t);
end $$;
create or replace function public.drp_trueque_rechazar(p_emp bigint, p_pin text, p_trueque bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public.pos_auth(p_emp, p_pin);
  return public.drp_trueque_cerrar(p_emp, p_trueque, 'rechazado');
end $$;
create or replace function public.drp_trueque_cancelar(p_emp bigint, p_pin text, p_trueque bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public.pos_auth(p_emp, p_pin);
  return public.drp_trueque_cerrar(p_emp, p_trueque, 'cancelado');
end $$;

-- ---------------------------------------------------------------- Gestión › Equipo › Misiones: la lista (solo para ver)
-- Desde un día (por omisión, el lunes de esta semana), las más nuevas primero: cuándo, quién con quién, qué por qué y cómo quedó
create or replace function public.gestion_trueques(p_desde date default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d0 date := coalesce(p_desde, public.tienda_lunes(public.mis_hoy()));
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  return jsonb_build_object('desde', d0, 'hoy', public.mis_hoy(), 'reglas', public.drp_trueque_reglas(),
    'lista', coalesce((select jsonb_agg(public.drp_trueque_json(t) order by t.at desc, t.id desc)
                       from (select x.* from public.drp_trueques x where x.fecha >= d0 order by x.at desc, x.id desc limit 300) t), '[]'::jsonb));
end $$;

revoke execute on function public.drp_trueque_reglas(), public.drp_trueque_rareza(text), public.drp_trueque_nombre(text, text),
  public.drp_trueque_brillo_ok(text, text), public.drp_trueque_cosa(text, text), public.drp_trueque_json(public.drp_trueques), public.drp_trueques_hechos(bigint, date),
  public.drp_trueques_esperando(bigint), public.drp_trueques_vencer(), public.drp_trueques_aviso(bigint),
  public.drp_trueque_cerrar(bigint, bigint, text)
  from anon, public, authenticated;
do $$
declare f text;
begin
  foreach f in array array['drp_trueques(bigint, text)', 'drp_trueque_opciones(bigint, text, bigint)',
                           'drp_trueque_proponer(bigint, text, bigint, bigint, text, text)', 'drp_trueque_aceptar(bigint, text, bigint)',
                           'drp_trueque_rechazar(bigint, text, bigint)', 'drp_trueque_cancelar(bigint, text, bigint)', 'gestion_trueques(date)'] loop
    execute format('revoke execute on function public.%s from anon, public', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
