-- ================================================================ El carnet crece con los niveles
-- (Edgar, 3/12: aprobó la página «El carnet crece con las estrellas» tal cual; desde la Parte 8 los niveles salen de la
-- experiencia.) Cada maid personaliza su carnet de Mi perfil desde su tablet, con su PIN. Lo que abre cada nivel:
--   desde el primer día · el color de su inicial y su cumpleaños (solo día y mes, si ella quiere)
--   1 · Debut          · una frase corta y su plato favorito
--   2 · Idol del local · avatar (8 dibujos) y colores del carnet (6)
--   3 · Estrella       · fondos con dibujo (6) (y los títulos por logros, que están apagados: Edgar, 14/12, «Quitar los títulos»)
--   4 · Superestrella  · vitrina de 3 insignias y su celebración propia
--   5 · Leyenda        · avatar y fondo dorados que brillan
-- Lo ve el equipo en las tablets (su carnet, el Top maid, los Tops y «Hoy cumple…» en la pestaña Maids). Los clientes no
-- ven nada de esto. Desde Gestión › Equipo se puede borrar una frase.
-- Los títulos quedan hechos pero apagados (pos_kv 'carnet' → "titulos": true los prende): sin ellos no se miden, no se eligen,
-- no van en la vitrina y no salen en ningún lado.
-- Se instala después de misiones.sql y drops.sql (usa sus funciones).

create table if not exists public.carnet (
  employee_id bigint primary key references public.employees(id) on delete cascade,
  color       text,                          -- color de la inicial (null: el de siempre)
  cumple      date,                          -- día y mes; el año es siempre 2000 (tiene 29 de febrero)
  frase       text,
  frase_at    timestamptz,
  plato_id    bigint references public.dishes(id) on delete set null,
  avatar      text,                          -- null: la inicial
  tema        text,                          -- colores del carnet (null: los de siempre)
  fondo       text,
  titulo      text,                          -- la clave de un título suyo (carnet_titulos)
  vitrina     text[] not null default '{}',  -- hasta 3: «pin_estrella», «tit_ramen», «tit_top_2026-11»…
  celebracion text,                          -- null: el confeti de siempre
  dorado      boolean not null default false,
  at          timestamptz not null default now());
alter table public.carnet enable row level security;   -- sin políticas: solo a través de las funciones
revoke all on public.carnet from anon, authenticated;

-- Los títulos ganados quedan para siempre (aunque cambie la meta)
create table if not exists public.carnet_titulos (
  employee_id bigint not null references public.employees(id) on delete cascade,
  clave       text not null,
  nombre      text not null,
  at          timestamptz not null default now(),
  primary key (employee_id, clave));
alter table public.carnet_titulos enable row level security;
revoke all on public.carnet_titulos from anon, authenticated;

-- Qué nivel pide cada cosa, si hay títulos (apagados: Edgar, 14/12), desde cuándo cuentan (null: todo lo que ya pasó) y sus
-- metas. Se cambian en pos_kv 'carnet' (por ejemplo {"titulos": true, "titulos_desde": "2026-12-15"} o {"metas": {"ramen": 250}}).
create or replace function public.carnet_ajustes() returns jsonb
language sql stable security definer set search_path = public as $$
  select '{"niveles": {"color": 0, "cumple": 0, "frase": 1, "plato": 1, "avatar": 2, "tema": 2, "fondo": 3, "titulo": 3,
                       "vitrina": 4, "celebracion": 4, "dorado": 5},
           "titulos": false, "titulos_desde": null, "racha_desde": "2026-12-14", "frase_max": 40, "metas": {}}'::jsonb
         || coalesce((select value from public.pos_kv where key = 'carnet'), '{}'::jsonb) $$;

-- ¿Están prendidos los títulos? (Edgar, 14/12: «Quitar los títulos»; apagados si no se dice otra cosa)
create or replace function public.carnet_con_titulos() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((public.carnet_ajustes() ->> 'titulos')::boolean, false) $$;

-- Lo que se puede elegir (la tablet tiene los dibujos de cada uno)
create or replace function public.carnet_opciones() returns jsonb
language sql immutable set search_path = public as $$
  select '{"color": ["rosa", "miso", "dango", "imo", "celeste", "noche"],
           "avatar": ["ramen", "gyoza", "onigiri", "dango", "boba", "sushi", "taiyaki", "gato"],
           "tema": ["clasico", "miso", "dango", "imo", "celeste", "noche"],
           "fondo": ["puntos", "rayas", "cuadros", "estrellas", "sakura", "olas"],
           "celebracion": ["confeti", "sakura", "estrellas", "corazones", "fuegos"],
           "pines": ["estrella", "ramen", "taiyaki"]}'::jsonb $$;

-- Los títulos por logros (la tabla de la propuesta del 3/12; las metas se pueden cambiar en los ajustes). «Top maid» va
-- uno por cada mes en que salió 1.ª («Top maid de noviembre»).
create or replace function public.carnet_titulos_def()
returns table (clave text, nombre text, como text, meta int, orden int)
language sql immutable set search_path = public as $$
  values ('ramen', 'Reina del ramen', '300 ramen en tus mesas', 300, 1),
         ('dulce', 'Dulce como Dango', '400 postres o bebidas en tus mesas', 400, 2),
         ('mesa_llena', 'Mesa llena', '25 mesas cobradas en un mismo día', 25, 3),
         ('cinco', 'Cinco estrellas', '50 opiniones de 5 estrellas en tus mesas', 50, 4),
         ('racha', 'Racha de fuego', '7 días de trabajo seguidos cumpliendo tu misión del día', 7, 5),
         ('top', 'Top maid', 'Ser la 1.ª del Top maid de un mes', 1, 6),
         ('caja', 'Caja perfecta', '10 cierres de caja cuadrados', 10, 7),
         ('veterana', 'Veterana', '100 días trabajados', 100, 8),
         ('leyenda', 'Leyenda del local', 'Llegar al nivel 5 (Leyenda)', 5, 9) $$;

-- Mide los títulos de una persona: lo que lleva de cada uno, y guarda los que ya ganó (quedan para siempre). Devuelve la
-- lista para la tablet: [{clave, nombre, como, lleva, meta, ganado, nuevo}]. p_nivel: su nivel (ya calculado).
-- Cuenta como «Mis ventas» y la experiencia: toda la mesa es de quien la abrió (la caja: las cuentas que cobró), sin Yummy,
-- cuentas de empleado, cortesías, premios ni las mesas que pasó la caja.
create or replace function public.carnet_titulos_medir(p_emp bigint, p_nivel int) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  aj jsonb := public.carnet_ajustes();
  hoy date := public.mis_hoy();
  desde date := coalesce(nullif(aj ->> 'titulos_desde', '')::date, date '2000-01-01');
  desde_racha date := greatest(coalesce(nullif(aj ->> 'titulos_desde', '')::date, date '2000-01-01'),
                               coalesce(nullif(aj ->> 'racha_desde', '')::date, date '2026-12-14'));
  ini timestamptz := public.mis_turno_ini(coalesce(nullif(aj ->> 'titulos_desde', '')::date, date '2000-01-01'));
  caja boolean := public.mis_grupo(p_emp) = 'cajeras';
  v_ramen numeric := 0; v_dulce numeric := 0; v_mesa int := 0; v_cinco int := 0; v_racha int := 0; v_caja int := 0; v_dias int := 0;
  lim numeric; d record; lleva numeric; meta int; sale jsonb := '[]'::jsonb;
  antes text[] := array(select t.clave from public.carnet_titulos t where t.employee_id = p_emp);   -- (para saber cuáles son nuevos)
  meses text[] := array['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
begin
  -- Reina del ramen y Dulce como Dango: lo que se vendió en sus mesas (sin los extras)
  select coalesce(sum(i.qty) filter (where i.cat = 'Ramen'), 0), coalesce(sum(i.qty) filter (where i.cat in ('Postres', 'Bebidas')), 0)
    into v_ramen, v_dulce
  from public.mis_items_rango(p_emp, desde, hoy) i where not i.es_extra;
  -- Mesa llena: el día con más cuentas cobradas
  select coalesce(max(z.n), 0) into v_mesa from (
    select public.pos_dia_turno(o.closed_at), count(*) as n from public.pos_orders o
    where o.status = 'cobrada' and o.closed_at >= ini and (case when caja then o.closed_by else o.opened_by end) = p_emp
      and not coalesce(o.premio, false) and not coalesce(o.sin_juego, false) and coalesce(o.channel, 'propio') <> 'yummy'
      and not exists (select 1 from public.pos_payments p where p.order_id = o.id and p.method in ('cuenta', 'yummy'))
      and (coalesce(o.discount, 0) <= 0 or o.discount < (select coalesce(sum(x.qty * x.unit_price), 0) from public.pos_items x
                                                         where x.order_id = o.id and x.status <> 'anulado'))
    group by 1) z;
  -- Cinco estrellas: las opiniones de 5 de las mesas que atendió
  select count(*) into v_cinco from public.opiniones op
  where op.rating = 5 and op.order_id is not null and coalesce(op.answered_at, op.created_at) >= ini
    and p_emp = any (public.opinion_atendieron(op.order_id));
  -- Racha de fuego: días trabajados seguidos con su misión del día cumplida (desde que cada una tiene la suya, Parte 8);
  -- los días que no trabajó no cortan la racha
  with dias as (
    select public.pos_dia_turno(o.closed_at) as d from public.pos_items i join public.pos_orders o on o.id = i.order_id
    where i.created_by = p_emp and i.status <> 'anulado' and i.unit_price > 0 and o.status = 'cobrada' and not coalesce(o.premio, false)
      and o.closed_at >= public.mis_turno_ini(desde_racha)
    union
    select public.pos_dia_turno(o.closed_at) from public.pos_orders o
    where o.closed_by = p_emp and o.status = 'cobrada' and not coalesce(o.premio, false) and o.closed_at >= public.mis_turno_ini(desde_racha)),
  s as (select x.d, exists (select 1 from public.mis_logros l where l.employee_id = p_emp and l.fecha = x.d and l.nivel between 1 and 3) as ok from dias x),
  g as (select s.ok, sum(case when s.ok then 0 else 1 end) over (order by s.d) as grupo from s)
  select coalesce(max(z.n), 0) into v_racha from (select count(*) as n from g where g.ok group by g.grupo) z;
  -- Caja perfecta: los cierres que cuadraron (la misma regla de la alerta del cierre y de Gestión › Inicio)
  select coalesce(max(alert_cash_diff), 5) into lim from public.gestion_settings;
  select count(*) into v_caja from public.pos_sessions s
  where s.status = 'cerrada' and s.closed_by = p_emp and s.counted is not null and s.closed_at >= ini
    and not public.pos_cierre_fuera(s.id, coalesce(lim, 5));
  -- Veterana: los días trabajados (como los regalos de nivel: anotó algo que se cobró o cobró una cuenta)
  select count(*) into v_dias from (
    select public.pos_dia_turno(o.closed_at) from public.pos_items i join public.pos_orders o on o.id = i.order_id
    where i.created_by = p_emp and i.status <> 'anulado' and i.unit_price > 0 and o.status = 'cobrada' and not coalesce(o.premio, false)
      and o.closed_at >= ini
    union
    select public.pos_dia_turno(o.closed_at) from public.pos_orders o
    where o.closed_by = p_emp and o.status = 'cobrada' and not coalesce(o.premio, false) and o.closed_at >= ini) z;

  -- Top maid: uno por cada mes en que salió 1.ª (es historia: cuenta siempre)
  insert into public.carnet_titulos (employee_id, clave, nombre)
  select p_emp, 'top_' || to_char(t.mes, 'YYYY-MM'), 'Top maid de ' || meses[extract(month from t.mes)::int]
  from public.mis_top_premios t where t.employee_id = p_emp and t.puesto = 1
  on conflict do nothing;

  for d in select * from public.carnet_titulos_def() order by orden loop
    meta := coalesce(case when (aj -> 'metas' ->> d.clave) ~ '^\d{1,6}$' then (aj -> 'metas' ->> d.clave)::int end, d.meta);
    if d.clave = 'top' then
      -- los meses que ganó (o, si todavía ninguno, lo que pide)
      if exists (select 1 from public.carnet_titulos t where t.employee_id = p_emp and t.clave like 'top\_%') then
        sale := sale || coalesce((select jsonb_agg(jsonb_build_object('clave', t.clave, 'nombre', t.nombre, 'como', d.como, 'lleva', 1, 'meta', 1,
                                                                      'ganado', true, 'nuevo', not (t.clave = any (antes))) order by t.clave)
                                  from public.carnet_titulos t where t.employee_id = p_emp and t.clave like 'top\_%'), '[]'::jsonb);
      else
        sale := sale || jsonb_build_array(jsonb_build_object('clave', 'top', 'nombre', d.nombre, 'como', d.como, 'lleva', 0, 'meta', 1, 'ganado', false, 'nuevo', false));
      end if;
      continue;
    end if;
    -- (Caja perfecta, solo para la caja o quien ya cerró alguna)
    if d.clave = 'caja' and not caja and v_caja = 0 and not exists (select 1 from public.carnet_titulos t where t.employee_id = p_emp and t.clave = 'caja') then
      continue;
    end if;
    lleva := case d.clave when 'ramen' then v_ramen when 'dulce' then v_dulce when 'mesa_llena' then v_mesa when 'cinco' then v_cinco
                          when 'racha' then v_racha when 'caja' then v_caja when 'veterana' then v_dias when 'leyenda' then coalesce(p_nivel, 0) else 0 end;
    if lleva >= meta then
      insert into public.carnet_titulos (employee_id, clave, nombre) values (p_emp, d.clave, d.nombre) on conflict do nothing;
    end if;
    sale := sale || jsonb_build_array(jsonb_build_object('clave', d.clave, 'nombre', d.nombre, 'como', d.como, 'lleva', least(lleva, meta), 'meta', meta,
      'ganado', exists (select 1 from public.carnet_titulos t where t.employee_id = p_emp and t.clave = d.clave),
      'nuevo', not (d.clave = any (antes)) and exists (select 1 from public.carnet_titulos t where t.employee_id = p_emp and t.clave = d.clave)));
  end loop;
  return sale;
end $$;

-- ¿Hoy es su cumpleaños? (día del calendario en Venezuela; quien nació un 29 de febrero lo celebra el 28 los otros años)
create or replace function public.carnet_cumple_hoy(p_cumple date) returns boolean
language sql stable set search_path = public as $$
  select p_cumple is not null and (
    to_char(p_cumple, 'MM-DD') = to_char((now() at time zone 'America/Caracas')::date, 'MM-DD')
    or (to_char(p_cumple, 'MM-DD') = '02-29' and to_char((now() at time zone 'America/Caracas')::date, 'MM-DD') = '02-28'
        and extract(day from (date_trunc('year', (now() at time zone 'America/Caracas')::date) + interval '1 month 28 days')::date) <> 29)) $$;

-- Lo que la tablet dibuja del carnet de una persona. p_todo: también lo que ve solo ella (la frase, su plato, la fecha de su
-- cumpleaños y su celebración).
create or replace function public.carnet_json(p_emp bigint, p_todo boolean) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', e.id, 'nombre', e.name, 'corto', public.pos_emp_name(e.id), 'color', c.color, 'avatar', c.avatar, 'tema', c.tema, 'fondo', c.fondo,
           'titulo', case when public.carnet_con_titulos() then c.titulo end,
           'titulo_txt', case when public.carnet_con_titulos() then (select t.nombre from public.carnet_titulos t where t.employee_id = e.id and t.clave = c.titulo) end,
           'vitrina', to_jsonb(coalesce(c.vitrina, '{}')), 'dorado', coalesce(c.dorado, false), 'cumple_hoy', public.carnet_cumple_hoy(c.cumple))
         || case when p_todo then jsonb_build_object('frase', c.frase, 'plato_id', c.plato_id,
                   'plato', (select d.name from public.dishes d where d.id = c.plato_id), 'celebracion', c.celebracion,
                   'cumple_dia', extract(day from c.cumple)::int, 'cumple_mes', extract(month from c.cumple)::int) else '{}'::jsonb end
  from public.employees e left join public.carnet c on c.employee_id = e.id
  where e.id = p_emp $$;

-- La frase: hasta 40 letras, sin enlaces, correos ni teléfonos. Devuelve la frase limpia (null: sin frase) o el error.
create or replace function public.carnet_frase_limpia(p text, out frase text, out error text)
language plpgsql stable set search_path = public as $$
declare mx int := coalesce((public.carnet_ajustes() ->> 'frase_max')::int, 40);
begin
  frase := nullif(btrim(regexp_replace(regexp_replace(coalesce(p, ''), '[[:cntrl:]]', ' ', 'g'), '\s+', ' ', 'g')), '');
  if frase is null then return; end if;
  if char_length(frase) > mx then error := format('La frase es de hasta %s letras', mx);
  elsif frase ~* '(https?:|www\.|wa\.me|t\.me|\m[a-z0-9-]+\.(com|net|org|ve|me|ly|io|app|co|info|link)\M|@)' then error := 'Sin enlaces ni correos en la frase';
  elsif (select count(*) from regexp_matches(frase, '[0-9]', 'g')) >= 7 then error := 'Sin números de teléfono en la frase';
  end if;
end $$;

-- ---------------------------------------------------------------- Lo que pide la tablet (con el PIN de la maid)
-- Su carnet para «Personalizar»: su nivel, qué pide cada cosa, lo que ya eligió, sus títulos (se miden aquí) y sus pines
create or replace function public.pos_carnet(p_emp bigint, p_pin text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare est jsonb; niv int; aj jsonb := public.carnet_ajustes();
begin
  perform public.pos_auth(p_emp, p_pin);
  if not public.mis_juega(p_emp) then raise exception 'El carnet es de quienes juegan las misiones'; end if;
  est := public.mis_estrellas(p_emp, public.mis_hoy());
  niv := coalesce((est ->> 'nivel')::int, 0);
  return jsonb_build_object('nivel', niv, 'xp', coalesce((est ->> 'xp')::int, 0), 'niveles', est -> 'niveles', 'nombres', est -> 'nombres',
    'pide', aj -> 'niveles', 'frase_max', coalesce((aj ->> 'frase_max')::int, 40),
    'con_titulos', public.carnet_con_titulos(),
    'titulos', case when public.carnet_con_titulos() then public.carnet_titulos_medir(p_emp, niv) else '[]'::jsonb end,
    'pines', coalesce((select jsonb_agg(distinct x.datos ->> 'insignia') from public.com_compras x where x.employee_id = p_emp and x.efecto = 'insignia'), '[]'::jsonb),
    'carnet', public.carnet_json(p_emp, true));
end $$;

-- Guarda lo que cambió (p_cambios: {"avatar": "ramen", "frase": "…", "cumple": {"dia": 5, "mes": 3}, "vitrina": [...]}; null o
-- "" quita). Cada cosa pide su nivel. Devuelve el carnet como queda.
create or replace function public.pos_carnet_guardar(p_emp bigint, p_pin text, p_cambios jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  aj jsonb := public.carnet_ajustes(); pide jsonb; op jsonb := public.carnet_opciones(); niv int; k text; v jsonb; txt text;
  nombres text[] := array['Debut', 'Idol del local', 'Estrella', 'Superestrella', 'Leyenda'];
  fr record; dd int; mm int; vit text[]; x text; pid bigint;
begin
  perform public.pos_auth(p_emp, p_pin);
  if not public.mis_juega(p_emp) then raise exception 'El carnet es de quienes juegan las misiones'; end if;
  if p_cambios is null or jsonb_typeof(p_cambios) <> 'object' or p_cambios = '{}'::jsonb then raise exception 'No hay nada que guardar'; end if;
  pide := aj -> 'niveles';
  niv := public.mis_nivel(p_emp, public.mis_hoy());
  insert into public.carnet (employee_id) values (p_emp) on conflict do nothing;
  for k, v in select key, value from jsonb_each(p_cambios) loop
    if not (pide ? k) then raise exception 'Eso no se cambia en el carnet'; end if;
    if niv < (pide ->> k)::int then
      raise exception 'Se abre en el nivel % (%)', (pide ->> k)::int, nombres[greatest(1, least(5, (pide ->> k)::int))];
    end if;
    txt := case when jsonb_typeof(v) = 'string' then nullif(v #>> '{}', '') end;
    if k in ('color', 'avatar', 'tema', 'fondo', 'celebracion') then
      if jsonb_typeof(v) not in ('string', 'null') or (txt is not null and not (op -> k) ? txt) then raise exception 'Esa opción no existe'; end if;
      execute format('update public.carnet set %I = $1 where employee_id = $2', k) using txt, p_emp;
    elsif k = 'dorado' then
      if jsonb_typeof(v) <> 'boolean' then raise exception 'Esa opción no existe'; end if;
      update public.carnet set dorado = (v #>> '{}')::boolean where employee_id = p_emp;
    elsif k = 'frase' then
      if jsonb_typeof(v) not in ('string', 'null') then raise exception 'Escribe la frase'; end if;
      select * into fr from public.carnet_frase_limpia(txt);
      if fr.error is not null then raise exception '%', fr.error; end if;
      update public.carnet set frase = fr.frase, frase_at = case when fr.frase is null then null else now() end where employee_id = p_emp;
    elsif k = 'plato' then
      if jsonb_typeof(v) = 'null' or txt is null and jsonb_typeof(v) = 'string' then pid := null;
      elsif jsonb_typeof(v) = 'number' and (v #>> '{}') ~ '^\d{1,12}$' then pid := (v #>> '{}')::bigint;
      else raise exception 'Elige un plato de la carta'; end if;
      if pid is not null and not exists (select 1 from public.dishes d join public.categories c on c.id = d.category_id
                                         where d.id = pid and c.name not in ('Tienda', 'Extras', 'Para llevar') and not coalesce(c.es_extra, false)) then
        raise exception 'Elige un plato de la carta';
      end if;
      update public.carnet set plato_id = pid where employee_id = p_emp;
    elsif k = 'cumple' then
      if jsonb_typeof(v) = 'null' then update public.carnet set cumple = null where employee_id = p_emp;
      else
        if jsonb_typeof(v) <> 'object' or coalesce(v ->> 'dia', '') !~ '^\d{1,2}$' or coalesce(v ->> 'mes', '') !~ '^\d{1,2}$' then
          raise exception 'Elige el día y el mes de tu cumpleaños'; end if;
        dd := (v ->> 'dia')::int; mm := (v ->> 'mes')::int;
        if mm not between 1 and 12 or dd < 1 or dd > extract(day from (make_date(2000, mm, 1) + interval '1 month - 1 day'))::int then
          raise exception 'Esa fecha no existe'; end if;
        update public.carnet set cumple = make_date(2000, mm, dd) where employee_id = p_emp;
      end if;
    elsif k = 'titulo' then
      if not public.carnet_con_titulos() then raise exception 'Eso no se cambia en el carnet'; end if;
      if jsonb_typeof(v) not in ('string', 'null') then raise exception 'Ese título no es tuyo todavía'; end if;
      if txt is not null and not exists (select 1 from public.carnet_titulos t where t.employee_id = p_emp and t.clave = txt) then
        raise exception 'Ese título no es tuyo todavía'; end if;
      update public.carnet set titulo = txt where employee_id = p_emp;
    elsif k = 'vitrina' then
      if jsonb_typeof(v) = 'null' then vit := '{}';
      elsif jsonb_typeof(v) <> 'array' or jsonb_array_length(v) > 3 then raise exception 'En la vitrina caben 3 insignias';
      else
        select array_agg(e) into vit from jsonb_array_elements_text(v) e;
        vit := coalesce(vit, '{}');
        if (select count(distinct e) from unnest(vit) e) <> coalesce(array_length(vit, 1), 0) then raise exception 'Esa insignia ya está en la vitrina'; end if;
        foreach x in array vit loop
          if not ((x like 'pin\_%' and exists (select 1 from public.com_compras c where c.employee_id = p_emp and c.efecto = 'insignia'
                                                                                and 'pin_' || (c.datos ->> 'insignia') = x))
                  or (x like 'tit\_%' and public.carnet_con_titulos()
                      and exists (select 1 from public.carnet_titulos t where t.employee_id = p_emp and 'tit_' || t.clave = x))) then
            raise exception 'Esa insignia no es tuya todavía';
          end if;
        end loop;
      end if;
      update public.carnet set vitrina = vit where employee_id = p_emp;
    end if;
  end loop;
  update public.carnet set at = now() where employee_id = p_emp;
  insert into public.pos_log (employee_id, action, detail)
  values (p_emp, 'carnet', jsonb_build_object('cambios', (select jsonb_agg(key order by key) from jsonb_object_keys(p_cambios) key)));
  return public.carnet_json(p_emp, true);
end $$;

-- Lo del equipo que se ve en las tablets: el avatar, los colores, el título y la vitrina de cada una, y quién cumple años hoy.
-- «yo»: el suyo completo (para su carnet, su celebración y el saludo de Shibu en su cumpleaños).
create or replace function public.pos_carnets(p_emp bigint, p_pin text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public.pos_auth(p_emp, p_pin);
  return jsonb_build_object('fecha', (now() at time zone 'America/Caracas')::date,
    'todas', coalesce((select jsonb_agg(public.carnet_json(e.id, false) order by e.id) from public.employees e
                       where e.active and exists (select 1 from public.carnet c where c.employee_id = e.id)), '[]'::jsonb),
    'yo', public.carnet_json(p_emp, true));
end $$;

-- ---------------------------------------------------------------- Gestión › Equipo
-- La frase de una persona (para verla y borrarla si no quieres verla)
create or replace function public.gestion_carnet(p_emp bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  return (select jsonb_build_object('frase', c.frase, 'frase_at', c.frase_at) from public.carnet c where c.employee_id = p_emp);
end $$;
create or replace function public.gestion_carnet_borrar_frase(p_emp bigint) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  update public.carnet set frase = null, frase_at = null, at = now() where employee_id = p_emp and frase is not null;
  if found then insert into public.pos_log (employee_id, action, detail) values (p_emp, 'carnet_frase_borrada', jsonb_build_object('por', 'gestion')); end if;
end $$;

-- Permisos: la tablet usa las de pos_ (con el PIN) y Gestión las de gestion_ (revisan quién es); lo demás, solo por dentro
revoke execute on function public.carnet_ajustes(), public.carnet_con_titulos(), public.carnet_opciones(), public.carnet_titulos_def(), public.carnet_titulos_medir(bigint, int),
  public.carnet_cumple_hoy(date), public.carnet_json(bigint, boolean), public.carnet_frase_limpia(text)
  from public, anon, authenticated;
revoke execute on function public.pos_carnet(bigint, text), public.pos_carnet_guardar(bigint, text, jsonb), public.pos_carnets(bigint, text),
  public.gestion_carnet(bigint), public.gestion_carnet_borrar_frase(bigint) from public, anon;
grant execute on function public.pos_carnet(bigint, text), public.pos_carnet_guardar(bigint, text, jsonb), public.pos_carnets(bigint, text),
  public.gestion_carnet(bigint), public.gestion_carnet_borrar_frase(bigint) to authenticated;
