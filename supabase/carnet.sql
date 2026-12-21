-- ================================================================ El carnet crece con los niveles
-- (Edgar, 3/12: aprobó la página «El carnet crece con las estrellas» tal cual; desde la Parte 8 los niveles salen de la
-- experiencia.) Cada maid personaliza su carnet de Mi perfil desde su tablet, con su PIN.
-- Desde el 21/12 el carnet es la «Portada de idol» de Mi perfil (Edgar eligió la «A · Portada de idol» de la página «Mi
-- perfil personalizable»): su fondo, su avatar en el marco de su nivel, su nombre en su color, su frase en un globo, su
-- estado del día, 3 datos que ella elige, la vitrina de 3 logros, su mascota, sus corazones y sus últimos regalos. Cada cosa
-- se consigue gratis, por nivel o con tokens (Edgar: «Gratis, nivel y tokens»). Algunas se abren antes que el 3/12 y nadie
-- pierde nada de lo que ya eligió:
--   desde el primer día · el color de su nombre, su frase, su estado del día, su plato favorito, su cumpleaños, 3 fondos
--                         (puntos, rayas y cuadros) y los 3 datos que muestra
--   1 · Debut          · avatar (antes en el 2) y el marco azul noche
--   2 · Idol del local · colores del carnet, la vitrina de 3 logros (antes en el 4) y el marco de plata
--   3 · Estrella       · fondos estrellas, sakura y olas, el marco de oro y el nombre con contorno (y los títulos, apagados)
--   4 · Superestrella  · su celebración, el marco arcoíris y el nombre arcoíris
--   5 · Leyenda        · avatar y fondo dorados, el marco dorado que brilla y el nombre dorado
--   con tokens         · fondos especiales, accesorios del avatar y una mascota: se compran en «Personalizar» (con su PIN,
--                         como todo) y quedan para siempre. Los precios, en pos_kv 'carnet' → "precios" (Edgar los cambia ahí)
--   de temporada       · gratis mientras dura: Navidad, del 15/12 al 6/1 (gorro navideño y fondo de Navidad). Las fechas, en
--                         pos_kv 'carnet' → "temporadas" (ahí se suman San Valentín o el aniversario)
--   Top maid           · la corona, solo para la 1.ª del Top maid del mes pasado mientras dura el mes (la «campeona»)
-- Las compañeras visitan la portada desde el Top maid: le dejan un corazón (gratis, 1 al día por perfil) o un sticker de
-- regalo (2 tokens; hasta 3 regalos al día por quien regala). Los regalos son solo de adorno: no se venden, no se cambian y no
-- le dan tokens a quien los recibe. Gastar tokens aquí no cambia el Top maid (cuenta los tokens ganados), «Mis ventas» ni la
-- experiencia. Los días son de turno (mis_hoy: hasta las 6 a. m. sigue el día anterior).
-- Lo ve el equipo en las tablets (su portada, el Top maid y los Tops). Los clientes no ven nada de esto. Solo dibujos, nunca
-- fotos. Desde Gestión › Equipo se puede borrar una frase.
-- Los títulos quedan hechos pero apagados (pos_kv 'carnet' → "titulos": true los prende): sin ellos no se miden, no se eligen,
-- no van en la vitrina y no salen en ningún lado.
-- Se instala después de misiones.sql, logros.sql y drops.sql (usa sus funciones).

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

-- La portada de idol (21/12): lo nuevo del carnet
alter table public.carnet add column if not exists marco text;        -- el marco elegido entre los que abrió (null: el de su nivel)
alter table public.carnet add column if not exists efecto text;       -- el efecto del nombre (null: solo su color)
alter table public.carnet add column if not exists accesorio text;    -- lo que lleva el avatar (null: nada)
alter table public.carnet add column if not exists mascota text;      -- su mascota (null: ninguna)
alter table public.carnet add column if not exists estado text;       -- su estado del día…
alter table public.carnet add column if not exists estado_dia date;   -- …que vale el día de turno en que lo eligió
alter table public.carnet add column if not exists datos text[];      -- los 3 datos que muestra (null: mesas, estrellas y logros)

-- Lo que compró con tokens (una vez cada cosa; queda para siempre)
create table if not exists public.carnet_compras (
  id          bigserial primary key,
  employee_id bigint not null references public.employees(id) on delete cascade,
  pieza       text not null,                 -- «fondo:tokio», «accesorio:lazo», «mascota:gato»
  precio      int not null,
  at          timestamptz not null default now(),
  unique (employee_id, pieza));
-- Los corazones: uno al día por perfil (el día de turno)
create table if not exists public.carnet_corazones (
  de          bigint not null references public.employees(id) on delete cascade,
  para        bigint not null references public.employees(id) on delete cascade,
  dia         date not null,
  at          timestamptz not null default now(),
  primary key (de, para, dia));
create index if not exists carnet_corazones_para on public.carnet_corazones (para);
-- Los regalos (stickers): solo de adorno; quien regala paga, quien recibe no gana tokens
create table if not exists public.carnet_regalos (
  id          bigserial primary key,
  de          bigint not null references public.employees(id) on delete cascade,
  para        bigint not null references public.employees(id) on delete cascade,
  sticker     text not null,
  precio      int not null,
  dia         date not null,                 -- el día de turno (para el tope de 3 al día)
  at          timestamptz not null default now());
create index if not exists carnet_regalos_para on public.carnet_regalos (para, at desc);
create index if not exists carnet_regalos_de on public.carnet_regalos (de, dia);
do $$
declare t text;
begin
  foreach t in array array['carnet_compras', 'carnet_corazones', 'carnet_regalos'] loop
    execute format('alter table public.%I enable row level security', t);   -- sin políticas: solo a través de las funciones
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- Qué nivel pide cada cosa, si hay títulos (apagados: Edgar, 14/12), desde cuándo cuentan (null: todo lo que ya pasó), sus
-- metas, los precios de lo que se compra con tokens (y el del sticker de regalo), el tope de regalos al día y las temporadas.
-- Se cambian en pos_kv 'carnet', por ejemplo {"titulos": true}, {"metas": {"ramen": 250}}, {"precios": {"fondo:tokio": 8}}
-- o {"temporadas": {"san_valentin": {"nombre": "San Valentín", "desde": "02-10", "hasta": "02-15", "piezas": ["accesorio:flor"]}}}
-- (lo de «piezas» queda gratis esos días). «niveles», «precios» y «temporadas» se mezclan con los de siempre: cambiar uno no
-- borra los demás.
create or replace function public.carnet_ajustes() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  d jsonb := '{"niveles": {"color": 0, "cumple": 0, "frase": 0, "plato": 0, "estado": 0, "datos": 0, "fondo": 0, "marco": 0, "efecto": 0,
                           "accesorio": 0, "mascota": 0, "avatar": 1, "tema": 2, "vitrina": 2, "titulo": 3, "celebracion": 4, "dorado": 5},
               "titulos": false, "titulos_desde": null, "racha_desde": "2026-12-14", "frase_max": 40, "metas": {},
               "precios": {"fondo:tokio": 6, "fondo:atardecer": 6, "fondo:jardin": 6, "fondo:neon": 6,
                           "accesorio:lazo": 3, "accesorio:flor": 3, "accesorio:gafas": 4, "accesorio:bufanda": 4,
                           "accesorio:audifonos": 5, "accesorio:gorro_chef": 5,
                           "mascota:gato": 15, "mascota:perrito": 15, "mascota:conejo": 15, "mascota:panda": 15,
                           "mascota:pinguino": 15, "mascota:zorro": 15, "regalo": 2},
               "regalos_dia": 3,
               "temporadas": {"navidad": {"nombre": "Navidad", "desde": "12-15", "hasta": "01-06"}}}'::jsonb;
  k jsonb := coalesce((select value from public.pos_kv where key = 'carnet'), '{}'::jsonb);
  t jsonb; x record;
begin
  if jsonb_typeof(k) <> 'object' then k := '{}'::jsonb; end if;
  t := d -> 'temporadas';
  if jsonb_typeof(k -> 'temporadas') = 'object' then
    for x in select e.key, e.value from jsonb_each(k -> 'temporadas') e loop
      t := t || jsonb_build_object(x.key, case when jsonb_typeof(x.value) = 'object' then coalesce(t -> x.key, '{}'::jsonb) || x.value else x.value end);
    end loop;
  end if;
  return d || k || jsonb_build_object(
    'niveles', (d -> 'niveles') || case when jsonb_typeof(k -> 'niveles') = 'object' then k -> 'niveles' else '{}'::jsonb end,
    'precios', (d -> 'precios') || case when jsonb_typeof(k -> 'precios') = 'object' then k -> 'precios' else '{}'::jsonb end,
    'temporadas', t);
end $$;

-- ¿Están prendidos los títulos? (Edgar, 14/12: «Quitar los títulos»; apagados si no se dice otra cosa)
create or replace function public.carnet_con_titulos() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((public.carnet_ajustes() ->> 'titulos')::boolean, false) $$;

-- Lo que se puede elegir (la tablet tiene los dibujos de cada uno). Los fondos, marcos, efectos del nombre, accesorios y
-- mascotas dicen cómo se consiguen en carnet_catalogo.
create or replace function public.carnet_opciones() returns jsonb
language sql immutable set search_path = public as $$
  select '{"color": ["rosa", "miso", "dango", "imo", "celeste", "noche"],
           "avatar": ["ramen", "gyoza", "onigiri", "dango", "boba", "sushi", "taiyaki", "gato"],
           "tema": ["clasico", "miso", "dango", "imo", "celeste", "noche"],
           "fondo": ["puntos", "rayas", "cuadros", "estrellas", "sakura", "olas", "tokio", "atardecer", "jardin", "neon", "navidad"],
           "celebracion": ["confeti", "sakura", "estrellas", "corazones", "fuegos"],
           "pines": ["estrella", "ramen", "taiyaki"],
           "marco": ["noche", "plata", "oro", "arcoiris", "dorado"],
           "efecto": ["contorno", "arcoiris", "dorado"],
           "accesorio": ["lazo", "flor", "gafas", "bufanda", "audifonos", "gorro_chef", "gorro_navidad", "corona"],
           "mascota": ["gato", "perrito", "conejo", "panda", "pinguino", "zorro"],
           "estado": ["energia", "aprendiendo", "top", "tranquila", "feliz", "hambre", "concentrada", "lista"],
           "datos": ["mesas", "estrellas", "dias", "racha", "plato", "logros", "favorito"],
           "sticker": ["estrella", "corazon", "onigiri", "boba", "dango", "taiyaki", "ramen", "sakura"]}'::jsonb $$;

-- ---------------------------------------------------------------- La portada de idol: cómo se consigue cada pieza
-- «como»: gratis (desde el primer día), nivel (desde «nivel»; los niveles no bajan), tokens (se compra una vez: el precio
-- está en los ajustes), temporada (gratis mientras dura su temporada), top (la corona: la 1.ª del Top maid del mes pasado,
-- mientras dura el mes) y regalo (los stickers que se regalan en una visita).
create or replace function public.carnet_catalogo()
returns table (tipo text, clave text, nombre text, como text, nivel int, temporada text, orden int)
language sql immutable set search_path = public as $$
  values ('fondo', 'puntos', 'Puntos', 'gratis', 0, null::text, 1), ('fondo', 'rayas', 'Rayas', 'gratis', 0, null, 2),
         ('fondo', 'cuadros', 'Cuadros', 'gratis', 0, null, 3), ('fondo', 'estrellas', 'Estrellas', 'nivel', 3, null, 4),
         ('fondo', 'sakura', 'Sakura', 'nivel', 3, null, 5), ('fondo', 'olas', 'Olas', 'nivel', 3, null, 6),
         ('fondo', 'tokio', 'Noche de Tokio', 'tokens', 0, null, 7), ('fondo', 'atardecer', 'Atardecer', 'tokens', 0, null, 8),
         ('fondo', 'jardin', 'Jardín japonés', 'tokens', 0, null, 9), ('fondo', 'neon', 'Neón', 'tokens', 0, null, 10),
         ('fondo', 'navidad', 'Navidad', 'temporada', 0, 'navidad', 11),
         ('marco', 'noche', 'Azul noche', 'nivel', 1, null, 21), ('marco', 'plata', 'Plata', 'nivel', 2, null, 22),
         ('marco', 'oro', 'Oro', 'nivel', 3, null, 23), ('marco', 'arcoiris', 'Arcoíris', 'nivel', 4, null, 24),
         ('marco', 'dorado', 'Dorado que brilla', 'nivel', 5, null, 25),
         ('efecto', 'contorno', 'Contorno', 'nivel', 3, null, 31), ('efecto', 'arcoiris', 'Arcoíris', 'nivel', 4, null, 32),
         ('efecto', 'dorado', 'Dorado', 'nivel', 5, null, 33),
         ('accesorio', 'lazo', 'Lazo', 'tokens', 0, null, 41), ('accesorio', 'flor', 'Flor', 'tokens', 0, null, 42),
         ('accesorio', 'gafas', 'Gafas', 'tokens', 0, null, 43), ('accesorio', 'bufanda', 'Bufanda', 'tokens', 0, null, 44),
         ('accesorio', 'audifonos', 'Audífonos', 'tokens', 0, null, 45), ('accesorio', 'gorro_chef', 'Gorrito de chef', 'tokens', 0, null, 46),
         ('accesorio', 'gorro_navidad', 'Gorro navideño', 'temporada', 0, 'navidad', 47),
         ('accesorio', 'corona', 'Corona de la Top maid', 'top', 0, null, 48),
         ('mascota', 'gato', 'Gato', 'tokens', 0, null, 51), ('mascota', 'perrito', 'Perrito', 'tokens', 0, null, 52),
         ('mascota', 'conejo', 'Conejo', 'tokens', 0, null, 53), ('mascota', 'panda', 'Panda', 'tokens', 0, null, 54),
         ('mascota', 'pinguino', 'Pingüino', 'tokens', 0, null, 55), ('mascota', 'zorro', 'Zorro', 'tokens', 0, null, 56),
         ('sticker', 'estrella', 'Estrella', 'regalo', 0, null, 61), ('sticker', 'corazon', 'Corazón', 'regalo', 0, null, 62),
         ('sticker', 'onigiri', 'Onigiri', 'regalo', 0, null, 63), ('sticker', 'boba', 'Boba', 'regalo', 0, null, 64),
         ('sticker', 'dango', 'Dango', 'regalo', 0, null, 65), ('sticker', 'taiyaki', 'Taiyaki', 'regalo', 0, null, 66),
         ('sticker', 'ramen', 'Ramen', 'regalo', 0, null, 67), ('sticker', 'sakura', 'Sakura', 'regalo', 0, null, 68) $$;

-- El precio en tokens de una pieza («fondo:tokio») o del sticker de regalo («regalo»), de los ajustes; si ahí no hay un número,
-- el de siempre
create or replace function public.carnet_precio(p_pieza text) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(case when (public.carnet_ajustes() -> 'precios' ->> p_pieza) ~ '^\d{1,4}$' then (public.carnet_ajustes() -> 'precios' ->> p_pieza)::int end,
                  case when p_pieza = 'regalo' then 2 when p_pieza like 'mascota:%' then 15 when p_pieza like 'fondo:%' then 6 else 4 end) $$;

-- Las temporadas de ese día (de turno), de los ajustes: {"desde": "MM-DD", "hasta": "MM-DD"} (si «desde» va después de
-- «hasta», cruza el año nuevo, como Navidad). «hasta»: su último día (para decir hasta cuándo es gratis); «piezas»: lo que
-- además queda gratis esos días.
create or replace function public.carnet_temporadas(p_dia date)
returns table (clave text, nombre text, hasta date, piezas jsonb)
language plpgsql stable security definer set search_path = public as $$
declare x record; d text := to_char(p_dia, 'MM-DD'); a text; b text; h date;
  fmt text := '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$';
begin
  for x in select e.key, e.value from jsonb_each(coalesce(public.carnet_ajustes() -> 'temporadas', '{}'::jsonb)) e loop
    if jsonb_typeof(x.value) <> 'object' then continue; end if;
    a := x.value ->> 'desde'; b := x.value ->> 'hasta';
    if coalesce(a, '') !~ fmt or coalesce(b, '') !~ fmt then continue; end if;
    if (a <= b and d between a and b) or (a > b and (d >= a or d <= b)) then
      h := make_date(extract(year from p_dia)::int, substr(b, 1, 2)::int, 1) + (substr(b, 4, 2)::int - 1);
      if h < p_dia then h := make_date(extract(year from p_dia)::int + 1, substr(b, 1, 2)::int, 1) + (substr(b, 4, 2)::int - 1); end if;
      clave := x.key; nombre := coalesce(nullif(x.value ->> 'nombre', ''), x.key); hasta := h;
      piezas := case when jsonb_typeof(x.value -> 'piezas') = 'array' then x.value -> 'piezas' else '[]'::jsonb end;
      return next;
    end if;
  end loop;
end $$;
-- ¿Esa pieza es gratis ese día por una temporada?
create or replace function public.carnet_de_temporada(p_tipo text, p_clave text, p_dia date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.carnet_temporadas(p_dia) t
                 where t.piezas ? (p_tipo || ':' || p_clave)
                    or exists (select 1 from public.carnet_catalogo() k where k.tipo = p_tipo and k.clave = p_clave and k.temporada = t.clave)) $$;

-- ¿Es la Top maid del mes? La 1.ª del Top maid del mes pasado (la «campeona» de mis_estado; con empate, todas las primeras),
-- mientras dura el mes. El premio se reparte la primera vez que una tablet revisa las misiones del mes nuevo (mis_top_revisar).
create or replace function public.carnet_campeona(p_emp bigint, p_dia date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.mis_top_premios t where t.employee_id = p_emp and t.puesto = 1
                 and t.mes = (date_trunc('month', p_dia) - interval '1 month')::date) $$;

-- ¿Puede ponerse esa pieza hoy? null: sí; si no, el aviso. p_nivel: su nivel (null: no se mira, porque los niveles no bajan:
-- así se revisa lo que ya tiene puesto).
create or replace function public.carnet_pieza_falta(p_emp bigint, p_tipo text, p_clave text, p_nivel int) returns text
language plpgsql stable security definer set search_path = public as $$
declare k record; f date := public.mis_hoy();
  nombres text[] := array['Debut', 'Idol del local', 'Estrella', 'Superestrella', 'Leyenda'];
begin
  select c.* into k from public.carnet_catalogo() c where c.tipo = p_tipo and c.clave = p_clave and c.como <> 'regalo';
  if not found then return 'Esa opción no existe'; end if;
  if k.como = 'gratis' then return null; end if;
  if k.como = 'nivel' then
    if p_nivel is null or p_nivel >= k.nivel then return null; end if;
    return format('Se abre en el nivel %s (%s)', k.nivel, nombres[greatest(1, least(5, k.nivel))]);
  end if;
  if public.carnet_de_temporada(p_tipo, p_clave, f) then return null; end if;
  if k.como = 'tokens' then
    if exists (select 1 from public.carnet_compras c where c.employee_id = p_emp and c.pieza = p_tipo || ':' || p_clave) then return null; end if;
    return 'Todavía no la tienes: se compra con tokens';
  end if;
  if k.como = 'top' then
    if public.carnet_campeona(p_emp, f) then return null; end if;
    return 'La corona es solo de la Top maid del mes';
  end if;
  return format('Solo en %s', coalesce((select t.value ->> 'nombre' from jsonb_each(public.carnet_ajustes() -> 'temporadas') t
                                        where t.key = k.temporada and jsonb_typeof(t.value) = 'object'), 'su temporada'));
end $$;

-- Los datos que puede mostrar (elige 3): sus mesas atendidas y sus estrellas de los clientes (las de mis_estrellas), los días
-- en el equipo (desde su fecha de ingreso en Gestión › Equipo o, sin ella, desde el primer día que trabajó), su racha de
-- misiones (días trabajados seguidos con su misión del día cumplida, hasta hoy; hoy no corta mientras no la cumpla, y los días
-- que no trabajó no cortan), el plato que más vende este mes, sus logros ganados y su plato favorito (el de su carnet)
create or replace function public.carnet_dias_equipo(p_emp bigint) returns int
language sql stable security definer set search_path = public as $$
  select case when z.d is null then 0 else greatest(1, public.mis_hoy() - z.d + 1) end from (
    select coalesce(e.start_date,
      least((select public.pos_dia_turno(min(o.closed_at)) from public.pos_orders o where o.status = 'cobrada' and o.opened_by = p_emp),
            (select public.pos_dia_turno(min(o.closed_at)) from public.pos_orders o where o.status = 'cobrada' and o.closed_by = p_emp),
            (select min(l.fecha) from public.mis_logros l where l.employee_id = p_emp))) as d
    from public.employees e where e.id = p_emp) z $$;
create or replace function public.carnet_racha(p_emp bigint) returns int
language plpgsql stable security definer set search_path = public as $$
declare f date := public.mis_hoy(); x record; n int := 0;
begin
  for x in
    with dias as (
      select public.pos_dia_turno(o.closed_at) as dia from public.pos_orders o
      where o.status = 'cobrada' and o.opened_by = p_emp and o.closed_at >= public.mis_turno_ini(f - 120)
      union
      select public.pos_dia_turno(o.closed_at) from public.pos_orders o
      where o.status = 'cobrada' and o.closed_by = p_emp and o.closed_at >= public.mis_turno_ini(f - 120)
      union
      select l.fecha from public.mis_logros l where l.employee_id = p_emp and l.fecha >= f - 120)
    select d.dia, exists (select 1 from public.mis_logros l where l.employee_id = p_emp and l.fecha = d.dia and l.nivel between 1 and 3) as ok
    from dias d where d.dia <= f order by d.dia desc
  loop
    if x.ok then n := n + 1;
    elsif x.dia = f then continue;   -- (hoy todavía la puede cumplir)
    else exit; end if;
  end loop;
  return n;
end $$;
create or replace function public.carnet_plato_top(p_emp bigint) returns text
language sql stable security definer set search_path = public as $$
  select i.nombre from public.mis_items_rango(p_emp, date_trunc('month', public.mis_hoy())::date, public.mis_hoy()) i
  where not i.es_extra and coalesce(i.cat, '') <> 'Tienda'
  group by i.nombre order by sum(i.qty) desc, i.nombre limit 1 $$;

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
-- cumpleaños, su celebración y el estado que eligió hoy).
-- De la portada (21/12): el marco, el efecto del nombre, la mascota, los datos que muestra y, si valen hoy, el fondo y el
-- accesorio (lo de temporada fuera de su temporada y la corona fuera de su mes no salen, pero quedan elegidos) y su estado
-- del día («cumple» sale solo el día de su cumpleaños).
create or replace function public.carnet_json(p_emp bigint, p_todo boolean) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', e.id, 'nombre', e.name, 'corto', public.pos_emp_name(e.id), 'color', c.color, 'avatar', c.avatar, 'tema', c.tema,
           'fondo', case when c.fondo is not null and public.carnet_pieza_falta(e.id, 'fondo', c.fondo, null) is null then c.fondo end,
           'titulo', case when public.carnet_con_titulos() then c.titulo end,
           'titulo_txt', case when public.carnet_con_titulos() then (select t.nombre from public.carnet_titulos t where t.employee_id = e.id and t.clave = c.titulo) end,
           'vitrina', to_jsonb(coalesce(c.vitrina, '{}')), 'dorado', coalesce(c.dorado, false), 'cumple_hoy', public.carnet_cumple_hoy(c.cumple),
           'marco', c.marco, 'efecto', c.efecto, 'mascota', c.mascota,
           'accesorio', case when c.accesorio is not null and public.carnet_pieza_falta(e.id, 'accesorio', c.accesorio, null) is null then c.accesorio end,
           'estado', case when public.carnet_cumple_hoy(c.cumple) then 'cumple' when c.estado_dia = public.mis_hoy() then c.estado end,
           'datos', to_jsonb(coalesce(c.datos, array['mesas', 'estrellas', 'logros'])))
         || case when p_todo then jsonb_build_object('frase', c.frase, 'plato_id', c.plato_id,
                   'plato', (select d.name from public.dishes d where d.id = c.plato_id), 'celebracion', c.celebracion,
                   'cumple_dia', extract(day from c.cumple)::int, 'cumple_mes', extract(month from c.cumple)::int,
                   'estado_elegido', case when c.estado_dia = public.mis_hoy() then c.estado end,
                   'fondo_elegido', c.fondo, 'accesorio_elegido', c.accesorio) else '{}'::jsonb end
  from public.employees e left join public.carnet c on c.employee_id = e.id
  where e.id = p_emp $$;

-- Lo que la portada lleva además del carnet: los valores de los datos que eligió mostrar, los corazones, los últimos 6
-- regalos (quién los mandó, solo para ella: p_duena) y los nombres de lo que tiene en la vitrina. p_est: sus estrellas
-- (mis_estrellas) para las mesas y las estrellas; sin ellas (su propia portada) esos dos los pone la tablet con mis_estado.
create or replace function public.carnet_portada(p_emp bigint, p_duena boolean, p_est jsonb default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare ds text[]; vit text[]; v jsonb := '{}'::jsonb; k text;
begin
  select coalesce(c.datos, array['mesas', 'estrellas', 'logros']), coalesce(c.vitrina, '{}') into ds, vit
  from public.employees e left join public.carnet c on c.employee_id = e.id where e.id = p_emp;
  foreach k in array coalesce(ds, '{}') loop
    v := v || case k
      when 'mesas' then case when p_est is not null then jsonb_build_object('mesas', coalesce((p_est ->> 'mesas')::int, 0)) else '{}'::jsonb end
      when 'estrellas' then case when p_est is not null then jsonb_build_object('estrellas', coalesce((p_est ->> 'total')::int, 0)) else '{}'::jsonb end
      when 'logros' then jsonb_build_object('logros', (select count(*) from public.log_ganados g where g.employee_id = p_emp))
      when 'dias' then jsonb_build_object('dias', public.carnet_dias_equipo(p_emp))
      when 'racha' then jsonb_build_object('racha', public.carnet_racha(p_emp))
      when 'plato' then jsonb_build_object('plato', public.carnet_plato_top(p_emp))
      when 'favorito' then jsonb_build_object('favorito', (select d.name from public.carnet c join public.dishes d on d.id = c.plato_id where c.employee_id = p_emp))
      else '{}'::jsonb end;
  end loop;
  return jsonb_build_object('datos_val', v,
    'corazones', (select count(*) from public.carnet_corazones h where h.para = p_emp),
    'regalos', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'sticker', r.sticker, 'at', r.at)
                                          || case when p_duena then jsonb_build_object('de', public.pos_emp_name(r.de)) else '{}'::jsonb end
                                          order by r.at desc, r.id desc)
                         from (select * from public.carnet_regalos x where x.para = p_emp order by x.at desc, x.id desc limit 6) r), '[]'::jsonb),
    'regalos_total', (select count(*) from public.carnet_regalos r where r.para = p_emp),
    'vitrina', coalesce((select jsonb_agg(jsonb_build_object('k', x.k, 'nombre', coalesce(lc.nombre, t.nombre,
                                                              case when x.k like 'pin\_%' then 'Pin ' || substr(x.k, 5) end), 'rareza', lc.rareza) order by x.o)
                         from unnest(vit) with ordinality x(k, o)
                         left join public.log_catalogo lc on lc.id = case when x.k ~ '^log_[0-9]{1,6}$' then substr(x.k, 5)::int end
                         left join public.carnet_titulos t on t.employee_id = p_emp and x.k = 'tit_' || t.clave
                         where x.k not like 'tit\_%' or public.carnet_con_titulos()), '[]'::jsonb));
end $$;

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
-- Su carnet para «Personalizar»: su nivel, qué pide cada cosa, lo que ya eligió, sus títulos (se miden aquí) y sus pines.
-- De la portada (21/12): cada pieza con cómo se consigue, su precio y si ya la tiene («falta»: null si se la puede poner; si
-- no, el aviso), las temporadas de hoy, si es la Top maid del mes, sus tokens, los logros que ganó (para la vitrina) y lo
-- que lleva su portada.
create or replace function public.pos_carnet(p_emp bigint, p_pin text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare est jsonb; niv int; aj jsonb := public.carnet_ajustes(); f date := public.mis_hoy();
begin
  perform public.pos_auth(p_emp, p_pin);
  if not public.mis_juega(p_emp) then raise exception 'El carnet es de quienes juegan las misiones'; end if;
  est := public.mis_estrellas(p_emp, f);
  niv := coalesce((est ->> 'nivel')::int, 0);
  return jsonb_build_object('nivel', niv, 'xp', coalesce((est ->> 'xp')::int, 0), 'niveles', est -> 'niveles', 'nombres', est -> 'nombres',
    'pide', aj -> 'niveles', 'frase_max', coalesce((aj ->> 'frase_max')::int, 40),
    'con_titulos', public.carnet_con_titulos(),
    'titulos', case when public.carnet_con_titulos() then public.carnet_titulos_medir(p_emp, niv) else '[]'::jsonb end,
    'pines', coalesce((select jsonb_agg(distinct x.datos ->> 'insignia') from public.com_compras x where x.employee_id = p_emp and x.efecto = 'insignia'), '[]'::jsonb),
    'carnet', public.carnet_json(p_emp, true),
    'catalogo', (select jsonb_agg(jsonb_build_object('tipo', k.tipo, 'clave', k.clave, 'nombre', k.nombre, 'como', k.como, 'nivel', k.nivel,
                   'precio', case when k.como = 'tokens' then public.carnet_precio(k.tipo || ':' || k.clave) end,
                   'comprada', exists (select 1 from public.carnet_compras c where c.employee_id = p_emp and c.pieza = k.tipo || ':' || k.clave),
                   'temporada', public.carnet_de_temporada(k.tipo, k.clave, f),
                   'falta', public.carnet_pieza_falta(p_emp, k.tipo, k.clave, niv)) order by k.orden)
                 from public.carnet_catalogo() k where k.como <> 'regalo'),
    'temporadas', coalesce((select jsonb_agg(jsonb_build_object('clave', t.clave, 'nombre', t.nombre, 'hasta', t.hasta)) from public.carnet_temporadas(f) t), '[]'::jsonb),
    'campeona', public.carnet_campeona(p_emp, f),
    'saldo', public.mis_saldo(p_emp),
    'logros', coalesce((select jsonb_agg(jsonb_build_object('k', 'log_' || g.logro_id, 'nombre', c.nombre, 'rareza', c.rareza) order by g.at desc, g.id desc)
                        from public.log_ganados g join public.log_catalogo c on c.id = g.logro_id where g.employee_id = p_emp), '[]'::jsonb),
    'portada', public.carnet_portada(p_emp, true, est));
end $$;

-- Guarda lo que cambió (p_cambios: {"avatar": "ramen", "frase": "…", "cumple": {"dia": 5, "mes": 3}, "vitrina": [...]}; null o
-- "" quita). Cada cosa pide su nivel; los fondos, marcos, efectos, accesorios y mascotas, además, lo de cada pieza (su nivel,
-- haberla comprado, su temporada o ser la Top maid del mes). Devuelve el carnet como queda.
create or replace function public.pos_carnet_guardar(p_emp bigint, p_pin text, p_cambios jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  aj jsonb := public.carnet_ajustes(); pide jsonb; op jsonb := public.carnet_opciones(); niv int; k text; v jsonb; txt text;
  nombres text[] := array['Debut', 'Idol del local', 'Estrella', 'Superestrella', 'Leyenda'];
  fr record; dd int; mm int; vit text[]; x text; pid bigint; falta text; ds text[];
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
    if k in ('color', 'avatar', 'tema', 'celebracion') then
      if jsonb_typeof(v) not in ('string', 'null') or (txt is not null and not (op -> k) ? txt) then raise exception 'Esa opción no existe'; end if;
      execute format('update public.carnet set %I = $1 where employee_id = $2', k) using txt, p_emp;
    elsif k in ('fondo', 'marco', 'efecto', 'accesorio', 'mascota') then
      if jsonb_typeof(v) not in ('string', 'null') then raise exception 'Esa opción no existe'; end if;
      if txt is not null then
        falta := public.carnet_pieza_falta(p_emp, k, txt, niv);
        if falta is not null then raise exception '%', falta; end if;
      end if;
      execute format('update public.carnet set %I = $1 where employee_id = $2', k) using txt, p_emp;
    elsif k = 'estado' then
      if jsonb_typeof(v) not in ('string', 'null') or (txt is not null and not (op -> 'estado') ? txt) then raise exception 'Ese estado no existe'; end if;
      update public.carnet set estado = txt, estado_dia = case when txt is null then null else public.mis_hoy() end where employee_id = p_emp;
    elsif k = 'datos' then
      if jsonb_typeof(v) = 'null' then ds := null;
      elsif jsonb_typeof(v) <> 'array' or jsonb_array_length(v) > 3 then raise exception 'Elige hasta 3 datos';
      else
        select coalesce(array_agg(e), '{}') into ds from jsonb_array_elements_text(v) e;
        if (select count(distinct e) from unnest(ds) e) <> coalesce(array_length(ds, 1), 0) then raise exception 'Ese dato ya está elegido'; end if;
        if exists (select 1 from unnest(ds) e where not (op -> 'datos') ? e) then raise exception 'Ese dato no existe'; end if;
      end if;
      update public.carnet set datos = ds where employee_id = p_emp;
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
                      and exists (select 1 from public.carnet_titulos t where t.employee_id = p_emp and 'tit_' || t.clave = x))
                  -- (21/12) los logros que ganó
                  or (x ~ '^log_[0-9]{1,6}$' and exists (select 1 from public.log_ganados g where g.employee_id = p_emp
                                                                                   and g.logro_id = case when x ~ '^log_[0-9]{1,6}$' then substr(x, 5)::int end))) then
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
-- «yo»: el suyo completo (para su portada, su celebración y el saludo de Shibu en su cumpleaños), con lo de su portada
-- (corazones, regalos y sus datos; las mesas y las estrellas las pone la tablet con mis_estado, que ya las trae).
create or replace function public.pos_carnets(p_emp bigint, p_pin text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public.pos_auth(p_emp, p_pin);
  return jsonb_build_object('fecha', (now() at time zone 'America/Caracas')::date,
    'todas', coalesce((select jsonb_agg(public.carnet_json(e.id, false) order by e.id) from public.employees e
                       where e.active and exists (select 1 from public.carnet c where c.employee_id = e.id)), '[]'::jsonb),
    'yo', public.carnet_json(p_emp, true) || jsonb_build_object('portada', public.carnet_portada(p_emp, true, null)));
end $$;

-- ---------------------------------------------------------------- La portada de idol: visitas, compras, corazones y regalos
-- La portada de una compañera (al tocar su nombre en el Top maid): solo para mirar. Se pide al abrirla (la tablet la guarda
-- un minuto). Lleva su carnet y su frase, su nivel y su experiencia (sin sus tokens), sus datos, sus corazones y sus regalos
-- (sin quién los mandó, salvo en la propia) y lo de quien visita: si hoy ya le dio su corazón, cuántos regalos dio hoy, el tope, el
-- precio del sticker y sus tokens.
create or replace function public.pos_portada(p_emp bigint, p_pin text, p_de bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare f date := public.mis_hoy(); est jsonb; aj jsonb := public.carnet_ajustes();
begin
  perform public.pos_auth(p_emp, p_pin);
  if not public.mis_juega(p_emp) then raise exception 'El carnet es de quienes juegan las misiones'; end if;
  if p_de is null or not public.mis_juega(p_de) then raise exception 'Esa portada no está'; end if;
  est := public.mis_estrellas(p_de, f);
  -- (su frase va en el globo de su portada: el equipo la ve al visitarla)
  return public.carnet_json(p_de, false) || jsonb_build_object('frase', (select c.frase from public.carnet c where c.employee_id = p_de),
    'nivel', coalesce((est ->> 'nivel')::int, 0), 'xp', coalesce((est ->> 'xp')::int, 0), 'siguiente', est -> 'siguiente',
    'nivel_nombre', est ->> 'nombre',
    'portada', public.carnet_portada(p_de, p_de = p_emp, est),
    'visita', jsonb_build_object('propia', p_de = p_emp,
      'corazon_hoy', exists (select 1 from public.carnet_corazones h where h.de = p_emp and h.para = p_de and h.dia = f),
      'regalos_hoy', (select count(*) from public.carnet_regalos r where r.de = p_emp and r.dia = f),
      'tope', coalesce(case when (aj ->> 'regalos_dia') ~ '^\d{1,2}$' then (aj ->> 'regalos_dia')::int end, 3),
      'precio', public.carnet_precio('regalo'), 'saldo', public.mis_saldo(p_emp)));
end $$;

-- Comprar una pieza con tokens («fondo:tokio», «accesorio:lazo», «mascota:gato») y ponérsela. Se paga una sola vez: con dos
-- toques seguidos (o dos tablets a la vez) la segunda no cobra («ya»). Los tokens se gastan de a uno, con el mismo candado
-- que la máquina, los potenciadores y los drops, y salen de su saldo (mis_puntos, motivo «perfil_compra»): el Top maid solo
-- cuenta los tokens ganados, así que no cambia. p_precio: el que vio en la confirmación (si cambió, no compra).
create or replace function public.pos_portada_comprar(p_emp bigint, p_pin text, p_pieza text, p_precio int default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare k record; v_tipo text := split_part(coalesce(p_pieza, ''), ':', 1); v_clave text := split_part(coalesce(p_pieza, ''), ':', 2);
  v_precio int; v_saldo int; cid bigint;
begin
  perform public.pos_auth(p_emp, p_pin);
  if not public.mis_juega(p_emp) then raise exception 'El carnet es de quienes juegan las misiones'; end if;
  select c.* into k from public.carnet_catalogo() c where c.tipo = v_tipo and c.clave = v_clave and c.como = 'tokens';
  if not found then raise exception 'Eso no se compra con tokens'; end if;
  perform pg_advisory_xact_lock(hashtext('puntos'), p_emp::int);   -- sus puntos se mueven de a uno (tienda, comodines, drops, portada)
  if exists (select 1 from public.carnet_compras c where c.employee_id = p_emp and c.pieza = v_tipo || ':' || v_clave) then
    return jsonb_build_object('ya', true, 'pieza', v_tipo || ':' || v_clave, 'nombre', k.nombre, 'precio', 0, 'saldo', public.mis_saldo(p_emp),
                              'carnet', public.carnet_json(p_emp, true));
  end if;
  v_precio := public.carnet_precio(v_tipo || ':' || v_clave);
  if p_precio is not null and p_precio <> v_precio then raise exception 'El precio cambió: ahora cuesta % tokens', v_precio; end if;
  v_saldo := public.mis_saldo(p_emp);
  if v_saldo < v_precio then raise exception 'Te faltan % tokens para %', v_precio - v_saldo, k.nombre; end if;
  insert into public.carnet_compras (employee_id, pieza, precio) values (p_emp, v_tipo || ':' || v_clave, v_precio) returning id into cid;
  if v_precio > 0 then insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, -v_precio, 'perfil_compra', cid); end if;
  -- (y se la pone)
  insert into public.carnet (employee_id) values (p_emp) on conflict do nothing;
  execute format('update public.carnet set %I = $1, at = now() where employee_id = $2', v_tipo) using v_clave, p_emp;
  insert into public.pos_log (employee_id, action, detail)
  values (p_emp, 'carnet_compra', jsonb_build_object('pieza', v_tipo || ':' || v_clave, 'precio', v_precio));
  return jsonb_build_object('ya', false, 'pieza', v_tipo || ':' || v_clave, 'nombre', k.nombre, 'precio', v_precio, 'saldo', public.mis_saldo(p_emp),
                            'carnet', public.carnet_json(p_emp, true));
end $$;

-- Dejarle un corazón a una compañera: gratis, uno al día (de turno) por perfil
create or replace function public.pos_portada_corazon(p_emp bigint, p_pin text, p_para bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public.pos_auth(p_emp, p_pin);
  if not public.mis_juega(p_emp) then raise exception 'El carnet es de quienes juegan las misiones'; end if;
  if p_para is null or not public.mis_juega(p_para) then raise exception 'Esa portada no está'; end if;
  if p_para = p_emp then raise exception 'Tus corazones son para tus compañeras'; end if;
  insert into public.carnet_corazones (de, para, dia) values (p_emp, p_para, public.mis_hoy()) on conflict do nothing;
  if not found then raise exception 'Hoy ya le diste tu corazón: mañana puedes darle otro'; end if;
  return jsonb_build_object('corazones', (select count(*) from public.carnet_corazones h where h.para = p_para));
end $$;

-- Regalarle un sticker a una compañera: cuesta 2 tokens (los ajustes: precios → regalo) a quien regala y como mucho 3 al día
-- (de turno) por quien regala. Es solo de adorno: quien lo recibe no gana tokens y no lo puede vender ni cambiar.
create or replace function public.pos_portada_regalo(p_emp bigint, p_pin text, p_para bigint, p_sticker text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare f date := public.mis_hoy(); aj jsonb := public.carnet_ajustes(); v_precio int := public.carnet_precio('regalo'); v_tope int; n int; v_saldo int; rid bigint;
begin
  perform public.pos_auth(p_emp, p_pin);
  if not public.mis_juega(p_emp) then raise exception 'El carnet es de quienes juegan las misiones'; end if;
  if p_para is null or not public.mis_juega(p_para) then raise exception 'Esa portada no está'; end if;
  if p_para = p_emp then raise exception 'Tus regalos son para tus compañeras'; end if;
  if not exists (select 1 from public.carnet_catalogo() k where k.tipo = 'sticker' and k.clave = p_sticker) then raise exception 'Ese sticker no existe'; end if;
  v_tope := coalesce(case when (aj ->> 'regalos_dia') ~ '^\d{1,2}$' then (aj ->> 'regalos_dia')::int end, 3);
  perform pg_advisory_xact_lock(hashtext('puntos'), p_emp::int);   -- (el tope y el saldo, de a uno)
  select count(*) into n from public.carnet_regalos r where r.de = p_emp and r.dia = f;
  if n >= v_tope then raise exception 'Hoy ya diste % regalos: mañana puedes dar más', v_tope; end if;
  v_saldo := public.mis_saldo(p_emp);
  if v_saldo < v_precio then raise exception 'Te faltan % tokens para regalar', v_precio - v_saldo; end if;
  insert into public.carnet_regalos (de, para, sticker, precio, dia) values (p_emp, p_para, p_sticker, v_precio, f) returning id into rid;
  if v_precio > 0 then insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, -v_precio, 'perfil_regalo', rid); end if;
  insert into public.pos_log (employee_id, action, detail)
  values (p_emp, 'carnet_regalo', jsonb_build_object('para', p_para, 'sticker', p_sticker, 'precio', v_precio));
  return jsonb_build_object('id', rid, 'saldo', public.mis_saldo(p_emp), 'regalos_hoy', n + 1, 'tope', v_tope,
                            'regalos', public.carnet_portada(p_para, false, null) -> 'regalos');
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
  public.carnet_cumple_hoy(date), public.carnet_json(bigint, boolean), public.carnet_frase_limpia(text),
  public.carnet_catalogo(), public.carnet_precio(text), public.carnet_temporadas(date), public.carnet_de_temporada(text, text, date),
  public.carnet_campeona(bigint, date), public.carnet_pieza_falta(bigint, text, text, int), public.carnet_dias_equipo(bigint),
  public.carnet_racha(bigint), public.carnet_plato_top(bigint), public.carnet_portada(bigint, boolean, jsonb)
  from public, anon, authenticated;
revoke execute on function public.pos_carnet(bigint, text), public.pos_carnet_guardar(bigint, text, jsonb), public.pos_carnets(bigint, text),
  public.pos_portada(bigint, text, bigint), public.pos_portada_comprar(bigint, text, text, int), public.pos_portada_corazon(bigint, text, bigint),
  public.pos_portada_regalo(bigint, text, bigint, text),
  public.gestion_carnet(bigint), public.gestion_carnet_borrar_frase(bigint) from public, anon;
grant execute on function public.pos_carnet(bigint, text), public.pos_carnet_guardar(bigint, text, jsonb), public.pos_carnets(bigint, text),
  public.pos_portada(bigint, text, bigint), public.pos_portada_comprar(bigint, text, text, int), public.pos_portada_corazon(bigint, text, bigint),
  public.pos_portada_regalo(bigint, text, bigint, text),
  public.gestion_carnet(bigint), public.gestion_carnet_borrar_frase(bigint) to authenticated;
