-- ============================================================================
-- Misiones de Shibu (pedido de Edgar, 24/11/2026)
-- Cada día Shibu da 3 misiones a las meseras y cajeras: fácil (1 punto), media (2) y difícil (3).
-- Desde la Parte 8 (Edgar, 13/12): cada una tiene su misión del día, al azar (fácil, regular o difícil: 2, 3 o 5 tokens y
-- un ingrediente o una ficha de póker), y su misión de la semana, con una meta que sale de su propio promedio.
-- El sistema las mide solo con lo que cada una anota y cobra. Cada misión cumplida da sus puntos, que sirven para la
-- tienda de premios (la maid compra y el premio sale a cocina) y para los juegos: una sola moneda (Edgar, 3/12 y 6/12).
-- Cada jugada cuesta 1 punto y lo que se gana vuelve al mismo saldo, sin tope por día. Las fichas de antes ya no se usan.
-- Las tablets solo llegan aquí por funciones con PIN (pos_auth); Gestión, con can_manage.
-- ============================================================================

-- ---------------------------------------------------------------- Ajustes y quién juega
-- pos_kv 'misiones': {"activo": true, "juegos": true, "tope_juegos": 3, "plato_semana": "Tonkotsu"}
-- (dentro de mis_estado, ichiraku.mis_cache = '1', se calcula una vez y se guarda en ichiraku.mis_aj: antes se leía unas 95
-- veces por llamada; prueba de carga del 12/12)
create or replace function public.mis_ajustes() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare memo boolean := coalesce(current_setting('ichiraku.mis_cache', true), '') = '1'; v jsonb;
begin
  if memo and coalesce(current_setting('ichiraku.mis_aj', true), '') <> '' then return current_setting('ichiraku.mis_aj')::jsonb; end if;
  -- (Edgar, 16/12: «sin límite, de ningún tipo de compra… 10 diario, pero sin decirlo en ningún momento») la comida:
  -- sin tope del mes (0), 10 premios al día que la tablet no dice y sin «1 grande por semana» ni unidades por semana
  -- («grandes_semana» y «rota_por_semana» quedan para los ajustes guardados; tienda_bloqueo y tienda_quedan ya no los usan)
  v := '{"activo": true, "juegos": true, "tope_juegos": 3, "plato_semana": "", "premios_top": [20, 6, 3],
         "tope_mes_usd": 0, "canjes_dia": 10, "grande_puntos": 25, "grandes_semana": 1, "punto_usd": 0.25,
         "rota_ventanas": 3, "rota_por_semana": 5, "premium_nivel": 2, "estrellas_niveles": [25, 150, 450, 1000, 2000],
         "comodines": {"activos": 1, "activos_max": 3, "bolso_precios": [20, 40], "semana": 3, "suman": true, "uno_semana": [22, 23], "vitrina": 3},
         "mejoras": {"bronce": 1, "nombre": 1, "ventana": 2, "plata": 3, "oro": 4, "canje": 4, "gratis": 4, "animado": 5, "llavero": 5, "corona": 5},
         "mejoras_dias": 30, "diaria": {"prob": [50, 35, 15], "puntos": [2, 3, 5]}, "semanal": {"activa": true, "mas": 20, "puntos": 10}}'::jsonb
       || coalesce((select value from public.pos_kv where key = 'misiones'), '{}'::jsonb);
  if memo then perform set_config('ichiraku.mis_aj', v::text, true); end if;
  return v;
end $$;
-- Memoria de una llamada a mis_estado (Edgar, 6/12: el panel de Shibu tardaba 0,9 s y a veces 8). Dentro de mis_estado
-- (ichiraku.mis_cache = '1') la vitrina de la semana, el costo y los puntos de cada premio y las estrellas de todas se
-- calculaban decenas de veces cada uno; ahora se calculan una vez por llamada y se reutilizan: nada de eso cambia dentro de
-- la llamada. Afuera de mis_estado cada función calcula como siempre. Vive solo en la transacción y mis_estado la vacía al
-- empezar y al terminar.
create or replace function public.mis_memo(p_clave text) returns jsonb
language sql stable set search_path = public as $$
  select case when coalesce(current_setting('ichiraku.mis_cache', true), '') = '1'
              then nullif(current_setting('ichiraku.mis_memo', true), '')::jsonb -> p_clave end $$;
create or replace function public.mis_memo_poner(p_clave text, p_valor jsonb) returns jsonb
language plpgsql volatile set search_path = public as $$
begin
  if p_clave is not null and coalesce(current_setting('ichiraku.mis_cache', true), '') = '1' then
    perform set_config('ichiraku.mis_memo', (coalesce(nullif(current_setting('ichiraku.mis_memo', true), '')::jsonb, '{}'::jsonb)
                                             || jsonb_build_object(p_clave, coalesce(p_valor, 'null'::jsonb)))::text, true);
  end if;
  return p_valor;
end $$;

-- En qué nivel de estrellas se abre cada mejora (Edgar, 25/11; null = apagada): marcos bronce, plata, oro y animado; Shibu
-- la llama por su nombre; una ventana más que rota; un premio más al día; el premio gratis; el regalo de Leyenda (llavero
-- o pulsera) y la corona en el Top maid. La ventana premium sigue en premium_nivel.
-- Los regalos de los niveles altos (premio gratis, un premio más al día, llavero o pulsera y corona) piden además
-- «mejoras_dias» días trabajados (30; auditoría 30/11, E3): mis_mejora_ok. Los niveles de estrellas bajaron a las 3, 8, 15,
-- 30 y 50 (antes 5, 15, 30, 60 y 100; auditoría 30/11, E11).
create or replace function public.mis_mejora(p_clave text) returns int
language sql stable security definer set search_path = public as $$
  select case when p_clave = 'premium' then coalesce((public.mis_ajustes() ->> 'premium_nivel')::int, 2)
              else (public.mis_ajustes() -> 'mejoras' ->> p_clave)::int end $$;

-- Juegan las meseras (Maid…) y las cajeras; se puede forzar por persona con employees.juega_misiones
alter table public.employees add column if not exists juega_misiones boolean;
-- Para medir rápido lo de cada maid (sin estos, la racha y varias misiones leían toda la tabla de platos)
create index if not exists pos_items_creado_por on public.pos_items (created_by, created_at);
create index if not exists pos_orders_cobrado_por on public.pos_orders (closed_by, closed_at) where status = 'cobrada';
-- Con rol fijo en Gestión (employees.rol_juego, Edgar 12/12) manda el rol: «Maid» y «Caja» juegan, «Sin misiones» no.
-- Sin rol, como antes: el cargo (o juega_misiones).
create or replace function public.mis_juega(p_emp bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select e.active and case when e.rol_juego is not null then e.rol_juego in ('maid', 'caja')
                                            else coalesce(e.juega_misiones, coalesce(e.job_title, '') ~* '^\s*(maid|meser|cajer)') end
                   from public.employees e where e.id = p_emp), false)
$$;

-- Sus comandas abiertas (las que abrió y todavía no se cobran). Con «sin_mesas» en los ajustes (sí, si no se dice), los
-- potenciadores puestos no se cambian mientras tenga comandas propias abiertas; lo demás (juegos, mochila, libro, packs y
-- máquina) se usa igual (Edgar 13/12; del 9/12 al 13/12 todo eso esperaba a que las terminara).
create or replace function public.mis_mesas_abiertas(p_emp bigint) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.pos_orders o where o.opened_by = p_emp and o.status = 'abierta' $$;
create or replace function public.mis_sin_mesas() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((public.mis_ajustes() ->> 'sin_mesas')::boolean, true) $$;

-- Meseras o cajeras: cada grupo tiene sus misiones del día (las de caja solo las puede cumplir quien cobra)
-- (con rol fijo manda el rol: «Caja» = cajeras; sin rol, el cargo; igual que pos_rol_caja en pos.sql)
create or replace function public.mis_grupo(p_emp bigint) returns text
language sql stable security definer set search_path = public as $$
  select case when public.pos_rol_caja(p_emp) then 'cajeras' else 'meseras' end
$$;
-- Un número del 0 al 99, fijo para cada día y misión (para las que salen con una frecuencia, como la #43 al 40 %)
create or replace function public.mis_azar(p_fecha date, p_id bigint) returns int language sql immutable set search_path = public as $$
  select (('x' || substr(md5(p_fecha::text || '#' || p_id::text), 1, 7))::bit(28)::int % 100) $$;
-- ¿Hay una promoción activa ese día? (las misiones de «la promo del día» solo salen así)
create or replace function public.mis_hay_promo(p_fecha date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.promos p where p.active and extract(isodow from p_fecha)::int = any (p.days)
                 and (p.date_from is null or p.date_from <= p_fecha) and (p.date_to is null or p.date_to >= p_fecha)) $$;

-- Hoy en Venezuela, y qué tipo de día es (con los datos de noviembre: martes y miércoles flojos, sábado y domingo fuertes).
-- Hoy es el día de turno, como en la caja (pos_dia_turno): lo que pasa antes de las 6 a. m. es del día anterior. Una mesa del
-- turno que se cobra pasada la medianoche cuenta para las misiones del día en que se vendió, y a medianoche no cambian las
-- misiones ni se reinician los premios del día ni el tope de los juegos (Edgar, 3/12; auditoría 3/12, P5).
create or replace function public.mis_hoy() returns date language sql stable set search_path = public as $$
  select ((now() at time zone 'America/Caracas') - interval '6 hours')::date $$;
-- Cuándo empieza el día de turno p_fecha: a las 6 a. m. (hora de Venezuela); termina cuando empieza el siguiente
create or replace function public.mis_turno_ini(p_fecha date) returns timestamptz language sql stable set search_path = public as $$
  select (p_fecha + time '06:00') at time zone 'America/Caracas' $$;
revoke execute on function public.mis_turno_ini(date) from anon, public, authenticated;
create or replace function public.mis_tipo_dia(p_fecha date) returns text language sql immutable set search_path = public as $$
  select case extract(isodow from p_fecha)::int when 2 then 'flojos' when 3 then 'flojos' when 6 then 'fuertes' when 7 then 'fuertes' else 'normales' end
$$;

-- ---------------------------------------------------------------- Tablas
create table if not exists public.mis_catalogo (
  id         bigserial primary key,
  numero     int unique,                       -- número en la lista de Edgar (1 a 100)
  texto      text not null,
  nivel      smallint not null check (nivel between 1 and 3),
  dias       text not null default 'todos' check (dias in ('todos', 'flojos', 'normales', 'fuertes')),
  tipo       text not null,
  params     jsonb not null default '{}'::jsonb,
  activa     boolean not null default false,
  updated_at timestamptz not null default now());
-- Para quién es (todas, solo meseras o solo cajeras) y si es la misión extra que sale todos los días (la 4.ª)
alter table public.mis_catalogo add column if not exists para  text not null default 'todas' check (para in ('todas', 'meseras', 'cajeras'));
alter table public.mis_catalogo add column if not exists extra boolean not null default false;

-- Las misiones de cada día: 3 (fácil, media y difícil) + la extra (nivel 0), unas para las meseras y otras para las cajeras
create table if not exists public.mis_dia (
  fecha       date not null,
  grupo       text not null default 'meseras' check (grupo in ('meseras', 'cajeras')),
  nivel       smallint not null check (nivel between 0 and 3),
  catalogo_id bigint references public.mis_catalogo(id) on delete set null,
  texto       text not null,
  tipo        text not null,
  params      jsonb not null default '{}'::jsonb,
  puntos      int not null,
  primary key (fecha, grupo, nivel));
-- (por si la tabla venía de antes, con las mismas 3 para todas)
alter table public.mis_dia add column if not exists grupo text not null default 'meseras';
do $$
begin
  if (select array_length(conkey, 1) from pg_constraint where conname = 'mis_dia_pkey' and conrelid = 'public.mis_dia'::regclass) <> 3 then
    alter table public.mis_dia drop constraint mis_dia_pkey;
    alter table public.mis_dia add primary key (fecha, grupo, nivel);
  end if;
  alter table public.mis_dia drop constraint if exists mis_dia_nivel_check;
  alter table public.mis_dia add constraint mis_dia_nivel_check check (nivel between 0 and 3);
end $$;

create table if not exists public.mis_logros (
  id          bigserial primary key,
  employee_id bigint not null references public.employees(id) on delete cascade,
  fecha       date not null,
  nivel       smallint not null,
  texto       text not null,
  puntos      int not null,
  at          timestamptz not null default now(),
  visto       boolean not null default false,
  unique (employee_id, fecha, nivel));

-- La bienvenida de Shibu sale la primera vez del día
create table if not exists public.mis_saludos (
  employee_id bigint not null references public.employees(id) on delete cascade,
  fecha       date not null,
  primary key (employee_id, fecha));

-- Movimientos: el saldo es la suma (misiones y juegos suman; canjes restan; un canje rechazado devuelve)
create table if not exists public.mis_puntos (
  id          bigserial primary key,
  employee_id bigint not null references public.employees(id) on delete cascade,
  delta       int not null,
  motivo      text not null,
  ref_id      bigint,
  at          timestamptz not null default now());
create table if not exists public.mis_fichas (
  id          bigserial primary key,
  employee_id bigint not null references public.employees(id) on delete cascade,
  delta       int not null,
  motivo      text not null,
  ref_id      bigint,
  at          timestamptz not null default now());
create index if not exists mis_puntos_emp on public.mis_puntos (employee_id, at);
create index if not exists mis_fichas_emp on public.mis_fichas (employee_id, at);

create table if not exists public.tienda_items (
  id         bigserial primary key,
  nombre     text not null unique,
  puntos     int not null check (puntos between 1 and 1000),
  dish_id    bigint references public.dishes(id) on delete set null,
  variant    text not null default '',
  activo     boolean not null default true,
  orden      int not null default 0,
  created_at timestamptz not null default now());

create table if not exists public.tienda_canjes (
  id           bigserial primary key,
  employee_id  bigint not null references public.employees(id) on delete cascade,
  item_id      bigint references public.tienda_items(id) on delete set null,
  nombre       text not null,
  puntos       int not null,
  estado       text not null default 'pendiente' check (estado in ('pendiente', 'entregado', 'rechazado')),
  at           timestamptz not null default now(),
  resuelto_at  timestamptz,
  resuelto_por bigint references public.employees(id) on delete set null,
  order_id     bigint references public.pos_orders(id) on delete set null,
  nota         text not null default '');

create table if not exists public.jgo_partidas (
  id          bigserial primary key,
  employee_id bigint not null references public.employees(id) on delete cascade,
  juego       text not null check (juego in ('tragamonedas', 'ruleta', 'blackjack')),
  apuesta     text not null default '',
  resultado   jsonb not null default '{}'::jsonb,
  premio      int not null default 0,
  estado      text not null default 'terminada' check (estado in ('jugando', 'terminada')),
  mazo        jsonb,                              -- blackjack: cartas que quedan (nunca sale a la tablet)
  at          timestamptz not null default now());

alter table public.mis_catalogo enable row level security;
alter table public.mis_dia enable row level security;
alter table public.mis_logros enable row level security;
alter table public.mis_saludos enable row level security;
alter table public.mis_puntos enable row level security;
alter table public.mis_fichas enable row level security;
alter table public.tienda_items enable row level security;
alter table public.tienda_canjes enable row level security;
alter table public.jgo_partidas enable row level security;

-- ---------------------------------------------------------------- Comodines (Edgar, 25/11: página «Niveles y comodines»)
-- Objetos que la maid compra con puntos en la máquina y que mejoran su día: más puntos en sus misiones, misiones extra,
-- ayudas, juegos, equipo, la máquina y lucirse. Cada uno sale desde un nivel de estrellas (0 = desde el inicio).
-- Las funciones están más abajo (sección «Comodines: lo que hacen»).
create table if not exists public.com_catalogo (
  id         int primary key,                   -- número en la lista de Edgar (1 a 31)
  nombre     text not null,
  texto      text not null,                     -- lo que hace, como lo lee la maid en la máquina
  icono      text not null default '',
  efecto     text not null,
  nivel      smallint check (nivel between 0 and 5),   -- desde qué nivel de estrellas sale; null = no va en la máquina
  puntos     int not null check (puntos between 0 and 100),
  dias       int check (dias between 1 and 30),
  orden      int not null default 0,
  updated_at timestamptz not null default now());
-- Parte 9 (Edgar, 13/12): la rareza de cada potenciador (cuánto sale en la expendedora: común, poco común, raro o legendario)
-- y si también puede salir dentro de un pack
alter table public.com_catalogo add column if not exists rareza text not null default 'comun';
alter table public.com_catalogo drop constraint if exists com_catalogo_rareza_check;
alter table public.com_catalogo add constraint com_catalogo_rareza_check check (rareza in ('comun', 'poco', 'raro', 'leg'));
alter table public.com_catalogo add column if not exists en_packs boolean not null default false;

create table if not exists public.com_compras (
  id          bigserial primary key,
  employee_id bigint not null references public.employees(id) on delete cascade,
  comodin_id  int not null references public.com_catalogo(id),
  efecto      text not null,
  puntos      int not null,
  desde       date not null,                    -- primer día en que vale
  hasta       date not null,                    -- último día en que vale
  usado       boolean not null default false,   -- los de una vez (Campanita, Ficha dorada, Carta, Cupón, Mapa, Duelo): ya se usó
  usado_at    timestamptz,
  datos       jsonb not null default '{}'::jsonb,   -- para quién (Regalo, Duelo), qué misión salió, la insignia, el resultado…
  at          timestamptz not null default now());
create index if not exists com_compras_emp on public.com_compras (employee_id, hasta);
-- El bolso (drops, Edgar 9/12): «fuera» = la maid lo sacó del bolso; no hace efecto, pero sigue contando sus días
alter table public.com_compras add column if not exists fuera boolean not null default false;
-- Lo que la maid amplía para siempre en la expendedora (Edgar, 9/12): los espacios del bolso (empieza con 1 y se compran
-- hasta 3), la «Mochila más grande» de los drops (+4 espacios cada una, hasta 3 veces) y la «Sartén de chef» (cada nivel
-- baja 10 % la probabilidad de quemar al cocinar, hasta 3 niveles)
create table if not exists public.mis_ampliaciones (
  id          bigserial primary key,
  employee_id bigint not null references public.employees(id) on delete cascade,
  tipo        text not null check (tipo in ('bolso', 'mochila', 'cocina')),
  puntos      int not null default 0,
  at          timestamptz not null default now());
alter table public.mis_ampliaciones drop constraint if exists mis_ampliaciones_tipo_check;
alter table public.mis_ampliaciones add constraint mis_ampliaciones_tipo_check check (tipo in ('bolso', 'mochila', 'cocina'));
create index if not exists mis_ampliaciones_emp on public.mis_ampliaciones (employee_id, tipo);
alter table public.mis_ampliaciones enable row level security;
-- Los objetos de la máquina que cada maid desbloqueó cocinando (drops, Edgar 9/12): los de nivel 0 son de todas desde el
-- inicio (los base); los demás se desbloquean con cada receta nueva del libro que le sale bien, en el orden del nivel y de
-- la lista. «receta»: la que lo desbloqueó.
create table if not exists public.com_desbloqueos (
  employee_id bigint not null references public.employees(id) on delete cascade,
  comodin_id  int not null references public.com_catalogo(id) on delete cascade,
  receta      text,
  at          timestamptz not null default now(),
  primary key (employee_id, comodin_id));
alter table public.com_desbloqueos enable row level security;

-- Misiones propias de una maid: su misión del día (Parte 8: slot 1, 2 o 3 según la dificultad, origen «diaria»; la que
-- cambió con la Comandera o eligió con la Carta del menú la reemplaza; antes de la Parte 8 reemplazaban la del grupo de ese
-- nivel) y las de los pergaminos (slot 11 fácil, 12 y 14 medias, 13 difícil, 15 sorpresa).
-- Al cumplirlas, mis_logros guarda el slot en «nivel».
create table if not exists public.mis_personal (
  employee_id bigint not null references public.employees(id) on delete cascade,
  fecha       date not null,
  slot        smallint not null,
  nivel       smallint not null check (nivel between 1 and 3),
  catalogo_id bigint references public.mis_catalogo(id) on delete set null,
  texto       text not null,
  tipo        text not null,
  params      jsonb not null default '{}'::jsonb,
  puntos      int not null,
  origen      text not null,
  compra_id   bigint references public.com_compras(id) on delete set null,
  primary key (employee_id, fecha, slot));

-- La misión de la semana de cada una (Parte 8, Edgar 13/12): de lunes a domingo, con su meta. Al cumplirla, mis_logros la
-- guarda con «nivel» 20 el día en que se cumplió (y aquí queda cuál fue).
create table if not exists public.mis_semana (
  employee_id bigint not null references public.employees(id) on delete cascade,
  lunes       date not null,
  tipo        text not null check (tipo in ('mesas', 'ventas', 'opiniones', 'cocinar', 'cobradas')),
  base        numeric not null default 0,      -- su promedio de las semanas anteriores (sin el +20 %)
  meta        numeric not null,
  texto       text not null,
  puntos      int not null,
  logro_id    bigint references public.mis_logros(id) on delete set null,
  at          timestamptz not null default now(),
  primary key (employee_id, lunes));
alter table public.mis_semana enable row level security;

-- Avisos chicos para la tablet: un regalo que le llegó, un duelo, la bandera del equipo
create table if not exists public.com_avisos (
  id          bigserial primary key,
  employee_id bigint not null references public.employees(id) on delete cascade,
  icono       text not null default '',
  texto       text not null,
  at          timestamptz not null default now(),
  visto       boolean not null default false);
create index if not exists com_avisos_emp on public.com_avisos (employee_id, visto);

-- Lo que sumaron los comodines a una misión cumplida (va aparte: el Top maid cuenta solo los puntos de la misión)
alter table public.mis_logros add column if not exists extra int not null default 0;

alter table public.com_catalogo enable row level security;
alter table public.com_compras enable row level security;
alter table public.mis_personal enable row level security;
alter table public.com_avisos enable row level security;

-- La lista de Edgar con lo que decidió el 25/11 (nivel null = no va). Gestión puede cambiar nivel, puntos y días.
-- Al volver a aplicar este archivo, el nombre, el texto y el ícono de cada carta se ponen al día con los aprobados
-- (auditoría 25/11, s9: quedaban nombres viejos en las bases que ya tenían el catálogo); nivel, puntos y días no se tocan.
-- (Parte 3, Edgar 13/12: lo del bolso ya no vence, así que cuesta «precio × 7 ÷ días»; la Taza queda a 21. En una base que ya
-- existe, los precios los pone datos-parte3.sql: esta lista solo actualiza nombre, texto e ícono.)
insert into public.com_catalogo (id, nombre, texto, icono, efecto, nivel, puntos, dias, orden) values
  (1,  'Diadema dorada', 'Duplica los tokens de tus misiones', '👑', 'x2_todo', 3, 20, 7, 11),
  (2,  'Taza de Shibu', 'Duplica los tokens de tus misiones', '☕', 'x2_hoy', 0, 21, 1, 12),
  (3,  'Campana de cocina', 'Triplica los tokens de la próxima misión que cumplas (×3 es el tope, aunque tengas otro potenciador que duplica)', '🛎️', 'x3_proxima', 0, 4, null, 13),
  (4,  'Delantal estrella', 'Duplica los tokens de tu misión difícil', '⭐', 'x2_dificil', 1, 11, 5, 14),
  (5,  'Abanico de fin de semana', 'Duplica los tokens de tus misiones el sábado y el domingo (ocupa su espacio de potenciador desde que lo compras)', '🎐', 'x2_finde', 2, 16, null, 15),
  (6,  'Coletero rosa', '+1 token por cada misión que cumplas', '🎀', 'mas1_mision', 0, 14, 3, 16),
  (31, 'Reloj de la hora feliz', 'De 3 a 5 p. m., cada mesa tuya de Ref 25 o más que se cobre en esa hora te da +1 token (máximo 3 al día)', '🕒', 'hora_feliz', 0, 12, 3, 17),
  (7,  'Libreta de pedidos', 'Una misión fácil más cada día (1 token)', '🗒️', 'extra_facil', 1, 5, 3, 21),
  (8,  'Cuaderno de retos', 'Una misión difícil más cada día (3 tokens)', '📓', 'extra_dificil', 2, 16, 3, 22),
  (9,  'Agenda de mañana', 'Mañana tienes dos misiones medias más (2 tokens cada una)', '📒', 'doble_media', 1, 3, null, 23),
  (10, 'Galleta de la fortuna', 'Te da una misión extra hoy, con premio sorpresa de 1 a 5 tokens', '🥠', 'sorpresa', 0, 3, null, 24),
  (11, 'Comandera nueva', 'Cambia tu misión del día por otra de la misma dificultad', '🧾', 'cambio', 0, 2, null, 31),
  (12, 'Carta del menú', 'Mañana eliges tu misión del día entre 3', '📋', 'mapa', 1, 3, null, 32),
  (13, 'Batería portátil', 'Si un día no cumples, tu racha no se corta (vale para un día, desde ayer hasta 6 días después)', '🔋', 'reloj', 2, 5, null, 33),
  (14, 'Paraguas', 'Si un día no cumples ninguna misión, igual ganas 1 token', '☂️', 'paraguas', null, 4, 5, 34),
  (15, 'Segunda oportunidad', 'La misión que quedó a menos del 20 % de la meta al cerrar la caja cuenta como cumplida', '🔁', 'segunda', null, 6, null, 35),
  (16, 'Monedero de fichas', 'Te da 3 fichas para jugar', '👛', 'fichas3', 0, 3, null, 41),
  (17, 'Funda con trébol', 'La ruleta gana 1 de cada 3 veces (normal: 1 de cada 5)', '🍀', 'trebol', 1, 16, 3, 42),
  (18, 'Pase de arcade', 'Hoy puedes ganar hasta 5 tokens jugando, en vez de 3', '🎟️', 'tope5', 3, 2, 1, 43),
  (19, 'Omamori de la suerte', 'Si pierdes tu próxima jugada, te devuelve el token', '🧿', 'ficha_dorada', 0, 1, null, 44),
  (20, 'Espejito de bolsillo', 'En tu próxima mano de blackjack ves la carta tapada del crupier', '🪞', 'carta', 1, 2, null, 45),
  (21, 'Foto de equipo', 'Si hoy el local pasa la meta del día por 10 %, cada maid que trabajó hoy gana +1 token (la compra una, ganan todas las que trabajaron)', '📸', 'bandera', 0, 1, 1, 51),
  (22, 'Cupcake para una amiga', 'Le regalas 3 tokens a otra maid', '🧁', 'regalo', 2, 4, null, 52),
  (23, 'Control de consola', 'Retas a una compañera: si desde ahora hasta el cierre vendes más que ella, ganas 4 tokens (ella no pierde nada; si empatan, nadie gana)', '🎮', 'duelo', 0, 2, 1, 53),
  (24, 'Tarjeta de sellos', 'Tu próxima comida de la máquina (fila A) cuesta 30 % menos', '🎫', 'cupon', 2, 2, 7, 61),
  (25, 'Cápsula gachapón', 'Te da un premio de comida al azar de la máquina: puede valer más o menos de lo que pagaste (cuenta como 1 de tus 2 premios del día)', '🔮', 'premio_sorpresa', 1, 7, null, 62),
  (26, 'Té de la tarde', 'Un Té Verde gratis cada día', '🍵', 'te', null, 10, 3, 63),
  (27, 'Corona en Tops', 'Tu nombre sale con corona en «Tops»', '👑', 'corona', null, 5, 7, 71),
  (28, 'Marco dorado', 'Tu tarjeta de Shibu y tu chapita se ven doradas', '🖼️', 'marco', null, 3, 7, 72),
  (29, 'Ya no eres novata', 'Shibu te llama por tu nombre en vez de «novata»', '📛', 'nombre', null, 4, 7, 73),
  (30, 'Pin de honor', 'Una insignia para siempre en tu carnet: estrella, ramen o taiyaki', '📍', 'insignia', 4, 12, null, 74)
on conflict (id) do update set nombre = excluded.nombre, texto = excluded.texto, icono = excluded.icono
  where (com_catalogo.nombre, com_catalogo.texto, com_catalogo.icono) is distinct from (excluded.nombre, excluded.texto, excluded.icono);

-- ---------------------------------------------------------------- Saldos
create or replace function public.mis_saldo(p_emp bigint) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(delta), 0)::int from public.mis_puntos where employee_id = p_emp $$;
create or replace function public.mis_fichas_saldo(p_emp bigint) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(delta), 0)::int from public.mis_fichas where employee_id = p_emp $$;
create or replace function public.jgo_ganado_hoy(p_emp bigint) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(delta), 0)::int from public.mis_puntos
  where employee_id = p_emp and motivo like 'juego:%' and delta > 0
    and at >= public.mis_turno_ini(public.mis_hoy()) and at < public.mis_turno_ini(public.mis_hoy() + 1) $$;

-- ---------------------------------------------------------------- Lo que cuenta para las misiones
-- Lo que vendió una persona en pedidos cobrados entre dos días (los dos incluidos): toda la mesa cuenta para quien la
-- abrió, aunque otra compañera anote algo en ella (Edgar, 3/12; antes contaba quien anotó cada plato, y una mesa de
-- Ref 10,50 le salía en Ref 7). Si alguien abre una mesa para otra, se pasa con «Pasar a otra mesera» (pos_pasar_mesa).
-- No cuentan los platos anulados, los de Ref 0 (canjes y premios), Yummy ni el consumo de empleados. Es la regla de las
-- misiones, de «Mis ventas», de los Tops y de los mejores vendedores del cierre.
-- Cada plato cuenta lo que de verdad se cobró por él: el descuento del pedido se reparte entre sus platos (en proporción a
-- lo que vale cada uno) y los pedidos que quedan en Ref 0 (cortesías) no cuentan (auditoría 25/11, s1).
-- Los días son de turno (P5): lo cobrado a las 00:20 es del día anterior.
-- Los productos de la tienda del menú (categoría «Tienda»: camisa, pulsera, llavero) cuentan para quien los anota, no para
-- quien abrió la cuenta (Edgar, 6/12: la cajera los cobra aparte o en mesas ajenas).
-- Todo lo vendido entre dos días, con la persona a la que cuenta cada plato (emp), en un solo recorrido. Es la regla de
-- arriba para todas a la vez: los Tops (pos_ranking) la usan así, porque antes recorrían el mes una vez por persona
-- (14 maids × día, semana y mes: 42 vueltas, unos 177.000 bloques y 80 ms cada Top; colapso del 16/12). Con p_emp da solo
-- lo de esa persona (es mis_items_rango), así las dos cuentan siempre igual y lo de una sola cuesta lo mismo que antes.
drop function if exists public.mis_items_rango_todos(date, date);   -- (la primera versión del 17/12, sin p_emp)
create or replace function public.mis_items_rango_todos(p_desde date, p_hasta date, p_emp bigint default null)
returns table (emp bigint, order_id bigint, qty numeric, monto numeric, dish_id bigint, nombre text, variant text, promo text,
               es_extra boolean, cat text, kind text, abierta timestamptz, cerrada timestamptz, enviada timestamptz,
               fecha date, mesa text, numero int)
language sql stable security definer set search_path = public as $$
  select case when c.name = 'Tienda' then i.created_by else o.opened_by end,
         i.order_id, i.qty, case when dc.disc > 0 then round(i.qty * i.unit_price * (1 - dc.disc / dc.sub), 2) else i.qty * i.unit_price end,
         i.dish_id, coalesce(d.name, i.name), coalesce(i.variant, ''), coalesce(i.promo, ''),
         coalesce(c.es_extra, false) or i.extra_de is not null, coalesce(c.name, ''), o.kind, o.opened_at, o.closed_at, i.sent_at,
         public.pos_dia_turno(o.closed_at),
         case when o.kind = 'delivery' then 'Delivery' when o.kind = 'llevar' then 'Para llevar'
              when t.id is not null then t.area || ' ' || t.number else 'Mesa' end,
         o.day_number
  from public.pos_orders o
  join public.pos_items i on i.order_id = o.id
  -- El descuento del pedido (como en pos_totals: nunca más que el subtotal) y el subtotal, solo si hay descuento
  cross join lateral (select case when o.discount > 0 then least(o.discount, s.sub) else 0 end as disc, s.sub
                      from (select case when o.discount > 0
                                        then (select coalesce(sum(x.qty * x.unit_price), 0) from public.pos_items x where x.order_id = o.id and x.status <> 'anulado')
                                        else 1 end as sub) s) dc
  left join public.pos_tables t on t.id = o.table_id
  left join public.dishes d on d.id = i.dish_id
  left join public.categories c on c.id = d.category_id
  where o.status = 'cobrada'
    and o.closed_at >= public.mis_turno_ini(p_desde) and o.closed_at < public.mis_turno_ini(p_hasta + 1)
    and (p_emp is null or (case when c.name = 'Tienda' then i.created_by else o.opened_by end) = p_emp)
    and i.status <> 'anulado' and i.unit_price > 0
    and coalesce(o.channel, 'propio') <> 'yummy'
    and not exists (select 1 from public.pos_payments p where p.order_id = o.id and p.method in ('cuenta', 'yummy'))
    and dc.sub > dc.disc   -- cortesía: el descuento cubre todo el pedido
$$;

create or replace function public.mis_items_rango(p_emp bigint, p_desde date, p_hasta date)
returns table (order_id bigint, qty numeric, monto numeric, dish_id bigint, nombre text, variant text, promo text,
               es_extra boolean, cat text, kind text, abierta timestamptz, cerrada timestamptz, enviada timestamptz,
               fecha date, mesa text, numero int)
language sql stable security definer set search_path = public as $$
  select r.order_id, r.qty, r.monto, r.dish_id, r.nombre, r.variant, r.promo, r.es_extra, r.cat, r.kind, r.abierta, r.cerrada,
         r.enviada, r.fecha, r.mesa, r.numero
  from public.mis_items_rango_todos(p_desde, p_hasta, p_emp) r
  where r.emp = p_emp   -- (sin persona, nada: como siempre)
$$;

-- Comandas de una persona en un día: lo que ella anotó en pedidos cobrados ese día (con la misma regla)
create or replace function public.mis_items(p_emp bigint, p_fecha date)
returns table (order_id bigint, qty numeric, monto numeric, dish_id bigint, nombre text, variant text, promo text,
               es_extra boolean, cat text, kind text, abierta timestamptz, cerrada timestamptz, enviada timestamptz)
language sql stable security definer set search_path = public as $$
  select r.order_id, r.qty, r.monto, r.dish_id, r.nombre, r.variant, r.promo, r.es_extra, r.cat, r.kind, r.abierta, r.cerrada, r.enviada
  from public.mis_items_rango(p_emp, p_fecha, p_fecha) r
  -- Las mesas que le pasó alguien de Caja cuentan en sus ventas, pero no en las misiones (Edgar, 12/12)
  where not exists (select 1 from public.pos_orders o where o.id = r.order_id and o.sin_juego)
$$;

create or replace function public.mis_comandas(p_emp bigint, p_fecha date)
returns table (order_id bigint, monto numeric, platos numeric, postres numeric, bebida boolean, ramen boolean, entrada boolean,
               kind text, abierta timestamptz, cerrada timestamptz, enviada timestamptz)
language sql stable security definer set search_path = public as $$
  select order_id, sum(monto), coalesce(sum(qty) filter (where not es_extra), 0), coalesce(sum(qty) filter (where cat = 'Postres'), 0),
         bool_or(cat = 'Bebidas'), bool_or(cat = 'Ramen'), bool_or(cat = 'Entradas'), min(kind), min(abierta), max(cerrada), min(enviada)
  from public.mis_items(p_emp, p_fecha) group by order_id
$$;

-- Venta de una persona en un día (para comparar con ayer o con la semana)
create or replace function public.mis_venta_dia(p_emp bigint, p_fecha date) returns numeric
language sql stable security definer set search_path = public as $$ select coalesce(sum(monto), 0) from public.mis_items(p_emp, p_fecha) $$;

-- Si trabajó ese día (anotó algo o cobró algo; pedir un premio de la máquina no cuenta): las misiones de equipo, las del
-- cierre y la Bandera del equipo solo se dan a quien trabajó
create or replace function public.mis_trabajo(p_emp bigint, p_fecha date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.mis_items(p_emp, p_fecha))
      or exists (select 1 from public.pos_orders o where o.closed_by = p_emp and o.status = 'cobrada' and not coalesce(o.premio, false)
                 and o.closed_at >= public.mis_turno_ini(p_fecha) and o.closed_at < public.mis_turno_ini(p_fecha + 1))
$$;

-- Tipos que se pueden medir hoy; los demás quedan «pendiente» (no se pueden activar)
create or replace function public.mis_tipo_medible(p_tipo text) returns boolean language sql immutable set search_path = public as $$
  select p_tipo in ('comandas', 'atendidas', 'ventas', 'unidades', 'distintos', 'secciones', 'comandas_con', 'promedio', 'primera',
                    'platos_comanda', 'vs_ayer', 'vs_semana', 'top_ventas', 'equipo_meta', 'equipo_unidades', 'sellos', 'clientes_nuevos',
                    'para_llevar', 'delivery', 'rapidas', 'express', 'sin_anulaciones', 'sin_bajas', 'proporcion', 'vuelven', 'opiniones',
                    'nombrada', 'sin_quejas', 'racha', 'cierre_cuadrado', 'cobradas', 'cobradas_datos', 'drp_cocina', 'permisos_wa',
                    'drp_platos')
$$;
-- Las que solo se saben al cerrar la caja
create or replace function public.mis_tipo_cierre(p_tipo text) returns boolean language sql immutable set search_path = public as $$
  select p_tipo in ('top_ventas', 'sin_anulaciones', 'sin_bajas', 'proporcion', 'sin_quejas', 'cierre_cuadrado', 'cobradas_datos') $$;
-- Las que cuentan opiniones de los clientes (#69, #72 y #73) quedan en pausa: una mesera podía calificar su propio recibo
-- con el QR y cumplirlas (auditoría 25/11, i17). No salen en el sorteo del día, no se ofrecen con las cartas, no se
-- muestran ni dan puntos hasta que exista una confirmación del dueño de cada opinión.
create or replace function public.mis_tipo_opinion(p_tipo text) returns boolean language sql immutable set search_path = public as $$
  select p_tipo in ('opiniones', 'nombrada', 'sin_quejas') $$;

-- Las cuentas que una persona cobró en un día (las cajeras): sin premios de la máquina, cortesías en Ref 0, Yummy ni
-- consumo del personal, como la regla de las misiones (auditoría 25/11, e3: misiones de caja que dependen de la cajera)
create or replace function public.mis_cobradas(p_emp bigint, p_fecha date)
returns table (order_id bigint, kind text, cliente boolean)
language sql stable security definer set search_path = public as $$
  select o.id, o.kind, o.customer_id is not null from public.pos_orders o
  where o.closed_by = p_emp and o.status = 'cobrada' and not coalesce(o.premio, false)
    and o.closed_at >= public.mis_turno_ini(p_fecha) and o.closed_at < public.mis_turno_ini(p_fecha + 1)
    and coalesce(o.channel, 'propio') <> 'yummy'
    and not exists (select 1 from public.pos_payments p where p.order_id = o.id and p.method in ('cuenta', 'yummy'))
    and (select t.total from public.pos_totals(o.id) t) > 0
$$;

-- Cuánto lleva y cuánto pide la misión: {"actual": 2, "meta": 3}
create or replace function public.mis_medir(p_emp bigint, p_fecha date, p_tipo text, p_params jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare n numeric := coalesce((p_params ->> 'n')::numeric, 1); v_monto numeric := coalesce((p_params ->> 'monto')::numeric, 0);
  a numeric := 0; m numeric := n; x record; nombres text[]; desde int := (p_params ->> 'desde')::int; hasta int := (p_params ->> 'hasta')::int;
  dia0 timestamptz := public.mis_turno_ini(p_fecha); dia1 timestamptz := public.mis_turno_ini(p_fecha + 1);   -- el día de turno (P5)
  meta numeric; previo numeric;
begin
  if p_params ? 'nombres' then select array_agg(value) into nombres from jsonb_array_elements_text(p_params -> 'nombres'); end if;
  if coalesce((p_params ->> 'semana')::boolean, false) then
    nombres := array[nullif(public.mis_ajustes() ->> 'plato_semana', '')];
  end if;
  case p_tipo
  when 'comandas' then
    -- (la hora del turno: pasada la medianoche sigue la noche, 24, 25…; las 00:20 no son «antes de las 3 p. m.»)
    select count(*) into a from public.mis_comandas(p_emp, p_fecha) c
    where c.monto >= v_monto
      and (desde is null or extract(hour from (c.cerrada at time zone 'America/Caracas') - interval '6 hours') + 6 >= desde)
      and (hasta is null or extract(hour from (c.cerrada at time zone 'America/Caracas') - interval '6 hours') + 6 < hasta);
  when 'atendidas' then select count(*) into a from public.mis_comandas(p_emp, p_fecha);
  when 'ventas' then a := round(public.mis_venta_dia(p_emp, p_fecha), 2); m := v_monto;
  when 'unidades' then
    select coalesce(sum(i.qty), 0) into a from public.mis_items(p_emp, p_fecha) i
    where (not p_params ? 'cat' or i.cat = p_params ->> 'cat')
      and (not coalesce((p_params ->> 'grande')::boolean, false) or i.variant ilike 'gr%')
      and (not coalesce((p_params ->> 'extras')::boolean, false) or i.es_extra)
      and (not coalesce((p_params ->> 'promo')::boolean, false) or i.promo <> '')
      and (nombres is null or i.nombre = any (nombres));
  when 'distintos' then
    select count(distinct i.dish_id) into a from public.mis_items(p_emp, p_fecha) i where i.cat = p_params ->> 'cat';
  when 'secciones' then
    select count(distinct i.cat) into a from public.mis_items(p_emp, p_fecha) i
    where i.cat in ('Entradas', 'Ramen', 'Sushi', 'Especiales', 'Postres', 'Bebidas');
  when 'comandas_con' then
    select count(*) into a from public.mis_comandas(p_emp, p_fecha) c
    where case p_params ->> 'con' when 'postre' then c.postres >= 1 when '2postres' then c.postres >= 2
               when 'postres' then c.postres >= coalesce((p_params ->> 'min')::numeric, 2)
               when 'bebida_ramen' then c.bebida and c.ramen when 'completa' then c.entrada and c.ramen and c.bebida and c.postres >= 1 else false end;
  when 'promedio' then
    select case when count(*) >= coalesce((p_params ->> 'minimo')::int, 1) then round(avg(c.monto), 2) else 0 end into a
    from public.mis_comandas(p_emp, p_fecha) c;
    m := v_monto;
  when 'primera' then
    select coalesce((select c.monto from public.mis_comandas(p_emp, p_fecha) c order by c.cerrada limit 1), 0) into a; m := v_monto;
  when 'platos_comanda' then
    select count(*) into a from public.mis_comandas(p_emp, p_fecha) c where c.platos >= coalesce((p_params ->> 'platos')::numeric, 1);
  when 'vs_ayer', 'vs_semana' then
    -- «ayer»: el último día anterior en que vendió algo (máximo una semana atrás); «la semana»: el promedio de los días que
    -- vendió en los 7 anteriores. Si en esos 7 días no vendió nada (nueva o volviendo de días libres), se compara con su
    -- promedio de los días que vendió en los últimos 28; si tampoco vendió, no hay con qué comparar y ese día no se puede
    -- cumplir: la meta queda vacía, «sin avance» (antes la meta era Ref 0,01 y se regalaba; auditoría 30/11, E5).
    -- Las misiones son del grupo y del día, así que esto se resuelve aquí, en la medición.
    if p_tipo = 'vs_ayer' then
      select z.v into previo from (select g, public.mis_venta_dia(p_emp, p_fecha - g) v from generate_series(1, 7) g) z where z.v > 0 order by z.g limit 1;
    else
      select avg(v) into previo from (select public.mis_venta_dia(p_emp, p_fecha - g) v from generate_series(1, 7) g) z where v > 0;
    end if;
    if previo is null then
      select avg(z.v) into previo from (select r.fecha, sum(r.monto) v from public.mis_items_rango(p_emp, p_fecha - 28, p_fecha - 1) r
                                        where not exists (select 1 from public.pos_orders o where o.id = r.order_id and o.sin_juego)
                                        group by r.fecha) z
      where z.v > 0;
    end if;
    a := public.mis_venta_dia(p_emp, p_fecha); m := round(previo, 2) + 0.01;
  when 'top_ventas' then
    a := public.mis_venta_dia(p_emp, p_fecha);
    select coalesce(max(public.mis_venta_dia(e.id, p_fecha)), 0) into m from public.employees e where public.mis_juega(e.id) and e.id <> p_emp;
    m := greatest(m + 0.01, 0.01);
  when 'equipo_meta' then
    meta := (public.meta_dia(p_fecha) ->> 'meta')::numeric;
    a := coalesce((public.meta_dia(p_fecha) ->> 'vendido')::numeric, 0);
    m := case when meta is null then 1e12 else round(meta * coalesce((p_params ->> 'pct')::numeric, 100) / 100, 2) end;
  when 'equipo_unidades' then
    select coalesce(sum(i.qty), 0) into a from public.employees e cross join lateral public.mis_items(e.id, p_fecha) i
    where public.mis_juega(e.id) and (not p_params ? 'cat' or i.cat = p_params ->> 'cat');
  when 'sellos' then
    select count(*) into a from public.pos_orders o where o.closed_by = p_emp and o.status = 'cobrada' and o.sello
      and o.closed_at >= dia0 and o.closed_at < dia1;
  when 'clientes_nuevos' then
    -- Cada cliente nuevo (registrado ese día) cuenta una sola vez: para la mesera, si ella abrió la mesa (la #61); para la
    -- cajera, si ella cobró la cuenta (la #98, «al cobrar»). Antes contaba para quien cobró y para cada una que anotó en el
    -- pedido, y la caja se llevaba casi todos (auditoría 30/11, E4).
    select count(distinct o.customer_id) into a from public.pos_orders o join public.customers k on k.id = o.customer_id
    where o.status = 'cobrada' and o.closed_at >= dia0 and o.closed_at < dia1 and k.created_at >= dia0 and k.created_at < dia1
      and case when public.mis_grupo(p_emp) = 'cajeras' then o.closed_by = p_emp else o.opened_by = p_emp end;
  when 'para_llevar' then select count(*) into a from public.mis_comandas(p_emp, p_fecha) c where c.kind = 'llevar';
  when 'delivery' then
    select count(*) into a from public.pos_orders o where o.kind = 'delivery' and coalesce(o.channel, 'propio') = 'propio' and o.status = 'cobrada'
      and (o.opened_by = p_emp or o.closed_by = p_emp) and o.closed_at >= dia0 and o.closed_at < dia1;
  when 'rapidas' then
    select count(*) into a from public.mis_comandas(p_emp, p_fecha) c
    where c.enviada is not null and c.enviada - c.abierta <= make_interval(mins => coalesce((p_params ->> 'minutos')::int, 5));
  when 'express' then
    select count(*) into a from public.mis_comandas(p_emp, p_fecha) c
    where c.cerrada - c.abierta <= make_interval(mins => coalesce((p_params ->> 'minutos')::int, 30));
  when 'sin_anulaciones' then
    -- 1 si trabajó y no le anularon nada en el día
    select case when exists (select 1 from public.mis_items(p_emp, p_fecha)) and not exists (
             select 1 from public.pos_items i where i.created_by = p_emp and i.status = 'anulado' and i.voided_at >= dia0 and i.voided_at < dia1)
           then 1 else 0 end into a;
    m := 1;
  when 'proporcion' then
    -- al cierre: postre en al menos «pct» % de sus comandas, con un mínimo de comandas (la 45)
    select case when count(*) >= coalesce((p_params ->> 'minimo')::int, 1)
                 and count(*) filter (where c.postres >= 1) * 100 >= coalesce((p_params ->> 'pct')::numeric, 50) * count(*) then 1 else 0 end
      into a from public.mis_comandas(p_emp, p_fecha) c;
    m := 1;
  when 'vuelven' then
    -- clientes que ya habían venido antes (con «visitas»: los que llegan a esa visita o más), en los pedidos de hoy de sus mesas
    -- (las 63, 64 y 65; los clientes salen de los datos que se piden al cobrar)
    select count(distinct o.customer_id) into a from public.pos_orders o
    where o.customer_id is not null and o.status = 'cobrada' and o.closed_at >= dia0 and o.closed_at < dia1
      and o.opened_by = p_emp
      and (select count(*) from public.pos_orders o2 where o2.customer_id = o.customer_id and o2.status = 'cobrada' and o2.closed_at < o.closed_at)
          >= coalesce((p_params ->> 'visitas')::int, 2) - 1;
  when 'opiniones' then
    -- opiniones que los clientes respondieron hoy (QR del recibo), con «estrellas» o más, de pedidos de sus mesas (la 69)
    select count(*) into a from public.opiniones op
    where op.answered_at >= dia0 and op.answered_at < dia1 and op.rating >= coalesce((p_params ->> 'estrellas')::int, 5)
      and exists (select 1 from public.pos_orders oo where oo.id = op.order_id and oo.opened_by = p_emp);
  when 'nombrada' then
    -- una opinión de hoy, de un pedido suyo, que dice su nombre (el primero, como palabra entera) (la 72)
    select count(*) into a from public.opiniones op
    where op.answered_at >= dia0 and op.answered_at < dia1 and op.comment <> ''
      and exists (select 1 from public.pos_orders oo where oo.id = op.order_id and oo.opened_by = p_emp)
      and op.comment ~* ('\m' || regexp_replace(split_part(trim(coalesce((select e.name from public.employees e where e.id = p_emp), '')), ' ', 1),
                                                 '([^[:alnum:]])', '\\\1', 'g') || '\M');
  when 'sin_quejas' then
    -- al cierre: al menos «minimo» opiniones de hoy en sus pedidos y ninguna de 3 estrellas o menos (la 73)
    select case when count(*) >= coalesce((p_params ->> 'minimo')::int, 2) and count(*) filter (where op.rating <= 3) = 0 then 1 else 0 end
      into a from public.opiniones op
    where op.answered_at >= dia0 and op.answered_at < dia1 and op.rating is not null
      and exists (select 1 from public.pos_orders oo where oo.id = op.order_id and oo.opened_by = p_emp);
    m := 1;
  when 'racha' then
    -- días de trabajo seguidos, hasta hoy, en que cumplió la misión de «nivel» (o al menos una, si no dice nivel) (las 91 y 92).
    -- Cuenta como día de trabajo el día en que anotó o cobró algo; la racha se completa cuando hoy también está cumplido.
    -- Pedir un premio de la máquina no es trabajar (auditoría 3/12, P9: en su día libre le cortaba la racha): cuentan los
    -- platos con precio en pedidos que no son premios ni se anularon, y las cuentas cobradas que no son premios, como en
    -- mis_trabajo y mis_dias_trabajados.
    m := coalesce((p_params ->> 'dias')::numeric, 3);
    declare dia date; hoy_ok boolean := false; rid bigint; relojes bigint[] := '{}';
    begin
      for dia in
        select z.d from (
          select public.pos_dia_turno(i.created_at) d from public.pos_items i join public.pos_orders o on o.id = i.order_id
          where i.created_by = p_emp and i.status <> 'anulado' and i.unit_price > 0 and not coalesce(o.premio, false) and o.status <> 'anulada'
            and i.created_at >= public.mis_turno_ini(p_fecha - 30) and i.created_at < dia1
          union
          select public.pos_dia_turno(o.closed_at) from public.pos_orders o
          where o.closed_by = p_emp and o.status = 'cobrada' and not coalesce(o.premio, false)
            and o.closed_at >= public.mis_turno_ini(p_fecha - 30) and o.closed_at < dia1
          union select p_fecha) z
        order by z.d desc
      loop
        if exists (select 1 from public.mis_logros l where l.employee_id = p_emp and l.fecha = dia
                   and (not p_params ? 'nivel' or l.nivel = (p_params ->> 'nivel')::int)) then
          a := a + 1;
          if dia = p_fecha then hoy_ok := true; end if;
        elsif dia <> p_fecha then
          -- Reloj de arena (comodín): un día sin cumplir no corta la racha si un reloj suyo cubre ese día (uno por reloj)
          select rj.id into rid from public.com_compras rj where rj.employee_id = p_emp and rj.efecto = 'reloj' and dia between rj.desde and rj.hasta
            and not rj.fuera and not (rj.id = any (relojes)) order by rj.id limit 1;
          exit when rid is null;
          relojes := relojes || rid;
        end if;
        exit when a >= m;
      end loop;
      if not hoy_ok then a := least(a, m - 1); end if;
    end;
  when 'cierre_cuadrado' then
    -- al cierre (cajera): cerró la caja de ese día, contó algo y la diferencia total quedó por debajo de «monto» Ref (la 97).
    -- Todo lo que se cuenta en la gaveta y tenía dinero esperado tiene que estar contado: cerrando con el efectivo «sin
    -- contar» la diferencia contada daba 0 y la ganaba (auditoría 3/12, P2). Lo que va a cuenta del personal y lo de Yummy
    -- por cobrar no se cuentan.
    select case when exists (
             select 1 from public.pos_sessions s
             where s.closed_by = p_emp and s.status = 'cerrada' and public.pos_dia_turno(s.opened_at) = p_fecha
               and exists (select 1 from jsonb_object_keys(s.counted) k where k not like '\_%' and jsonb_typeof(s.counted -> k) = 'number')
               and not exists (select 1 from jsonb_each(case when jsonb_typeof(s.expected) = 'object' then s.expected else '{}'::jsonb end) esp
                               where esp.key in ('efectivo_usd', 'efectivo_bs', 'pago_movil', 'punto_juridico', 'punto_natural', 'punto_debito', 'punto_credito',
                                                 'zelle', 'binance', 'paypal')
                                 and jsonb_typeof(esp.value) = 'number' and abs((esp.value #>> '{}')::numeric) >= 0.01
                                 and jsonb_typeof(s.counted -> esp.key) is distinct from 'number')
               and (select coalesce(sum(abs((s.counted ->> k)::numeric - coalesce((s.expected ->> k)::numeric, 0))
                              / case when k in ('efectivo_bs', 'pago_movil', 'punto_juridico', 'punto_natural', 'punto_debito', 'punto_credito')
                                     then nullif(public.pos_rate(), 0) else 1 end), 0)
                    from jsonb_object_keys(s.counted) k where k not like '\_%' and jsonb_typeof(s.counted -> k) = 'number')
                   < coalesce((p_params ->> 'monto')::numeric, 1))
           then 1 else 0 end into a;
    m := 1;
  when 'sin_bajas' then
    -- al cierre: 1 si cerró al menos «minimo» comandas y ninguna suya quedó por debajo de «monto»
    select case when count(*) >= coalesce((p_params ->> 'minimo')::int, 1) and min(c.monto) >= v_monto then 1 else 0 end into a
    from public.mis_comandas(p_emp, p_fecha) c;
    m := 1;
  when 'cobradas' then
    -- cuentas que ella cobró (las cajeras); con «kind», solo las de ese tipo (para llevar); con «cliente», solo las que
    -- llevan los datos del cliente (#108 a #112)
    select count(*) into a from public.mis_cobradas(p_emp, p_fecha) k
    where (not p_params ? 'kind' or k.kind = p_params ->> 'kind') and (not coalesce((p_params ->> 'cliente')::boolean, false) or k.cliente);
  when 'cobradas_datos' then
    -- al cierre: los datos del cliente en «pct» % o más de las cuentas que cobró, con un mínimo de cuentas (#113)
    select case when count(*) >= coalesce((p_params ->> 'minimo')::int, 1)
                 and count(*) filter (where k.cliente) * 100 >= coalesce((p_params ->> 'pct')::numeric, 90) * count(*) then 1 else 0 end
      into a from public.mis_cobradas(p_emp, p_fecha) k;
    m := 1;
  when 'drp_cocina' then
    -- recetas que cocinó ese día con las cartas de su mochila (drops.sql: cada plato cocinado es una carta de la cocina)
    select count(*) into a from public.drp_cartas c
    where c.employee_id = p_emp and c.origen = 'cocina' and c.at >= dia0 and c.at < dia1;
  when 'permisos_wa' then
    -- clientes que ese día le dieron un permiso nuevo para las promos por WhatsApp (con teléfono) al guardar sus datos en la
    -- comanda (pos_set_customer lo anota; volver a guardar al mismo cliente no cuenta otra vez) (la #115)
    select count(*) into a from public.pos_log l
    where l.employee_id = p_emp and l.action = 'cliente' and coalesce((l.detail ->> 'permiso')::boolean, false) and l.at >= dia0 and l.at < dia1;
  when 'drp_platos' then
    -- platos del menú que están en su libro de recetas (drops.sql: cada receta puede ser un plato de la carta) que vendió ese
    -- día, con la regla de «Mis ventas» (Parte 8)
    select coalesce(sum(i.qty), 0) into a from public.mis_items(p_emp, p_fecha) i
    where i.dish_id in (select r.dish_id from public.drp_libro l join public.drp_recetas r on r.id = l.receta_id
                        where l.employee_id = p_emp and r.dish_id is not null);
  else a := 0; m := 1e12;  -- todavía no se puede medir
  end case;
  return jsonb_build_object('actual', coalesce(a, 0), 'meta', m);
end $$;

-- ---------------------------------------------------------------- Cantidad según el día de la semana
-- Algunas misiones piden una cantidad distinta según el día (Edgar, 30/11: «registra los datos de 10 clientes nuevos» de
-- martes a viernes y 20 el sábado, el domingo y el lunes). En el catálogo, params.n es la cantidad de siempre y
-- params.n_dia la de algunos días: {"1": 20, "6": 20, "7": 20} (1 = lunes … 7 = domingo). La misión de ese día sale con
-- la cantidad del día en sus datos (lo que mide mis_medir) y en su texto.
create or replace function public.mis_params_dia(p_params jsonb, p_fecha date) returns jsonb
language sql immutable set search_path = public as $$
  select case when jsonb_typeof(p_params -> 'n_dia' -> extract(isodow from p_fecha)::int::text) = 'number'
              then (p_params - 'n_dia') || jsonb_build_object('n', p_params -> 'n_dia' -> extract(isodow from p_fecha)::int::text)
              else coalesce(p_params, '{}'::jsonb) - 'n_dia' end $$;
create or replace function public.mis_texto_dia(p_texto text, p_params jsonb, p_fecha date) returns text
language sql immutable set search_path = public as $$
  select case when jsonb_typeof(p_params -> 'n') = 'number' and public.mis_params_dia(p_params, p_fecha) -> 'n' <> p_params -> 'n'
              then regexp_replace(p_texto, '\m' || (p_params ->> 'n') || '\M', public.mis_params_dia(p_params, p_fecha) ->> 'n')
              else p_texto end $$;

-- ---------------------------------------------------------------- La misión del día (Parte 8, Edgar 13/12)
-- Cada una tiene su propia misión del día, al azar: 50 % fácil, 35 % regular y 15 % difícil («diaria» en los ajustes). Se
-- elige la primera vez que se revisan sus misiones ese día, entre las activas para su grupo (meseras o cajeras) y ese tipo
-- de día, sin repetir la de ayer si hay otra; si no hay ninguna de esa dificultad, sale la más cercana. Las de un tipo de día
-- concreto van primero ese día; las que tienen «frecuencia» salen ese porcentaje de los días (y ese día van primero); las del
-- plato de la semana, solo si hay plato elegido; las de la promo del día, solo si hay promo; las de cocinar y las de los
-- platos del libro, solo si tiene las páginas que piden (mis_libro_ok). Las de equipo y las rachas ya no salen: con una misión
-- para cada una no tienen sentido. Va en mis_personal (slot = su dificultad, origen «diaria») y paga 2, 3 o 5 tokens, más un
-- ingrediente común, uno poco común o una ficha de póker (drp_premio_mision, en drops.sql).
-- Hasta el 13/12 eran 3 iguales para todo el grupo más la extra (mis_dia, que eligía mis_asignar): los días de antes siguen así.
drop function if exists public.mis_asignar(date);

-- Las páginas de su libro de recetas (drops.sql); con p_platos, solo las de recetas que son un plato de la carta
create or replace function public.mis_libro_paginas(p_emp bigint, p_platos boolean default false) returns int
language plpgsql stable security definer set search_path = public as $$
begin
  return (select count(*)::int from public.drp_libro l join public.drp_recetas r on r.id = l.receta_id
          where l.employee_id = p_emp and (not p_platos or r.dish_id is not null));
exception when undefined_table then return 0;
end $$;
-- ¿Le puede tocar esta misión? Cocinar pide al menos 1 página en el libro; vender platos del libro, al menos 3 páginas de
-- platos de la carta («paginas» en la misión cambia cuántas)
create or replace function public.mis_libro_ok(p_emp bigint, p_tipo text, p_params jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select case p_tipo when 'drp_cocina' then public.mis_libro_paginas(p_emp, false) >= greatest(coalesce((p_params ->> 'paginas')::int, 1), 1)
                     when 'drp_platos' then public.mis_libro_paginas(p_emp, true) >= greatest(coalesce((p_params ->> 'paginas')::int, 3), 1)
                     else true end $$;

create or replace function public.mis_asignar_persona(p_emp bigint, p_fecha date) returns void
language plpgsql security definer set search_path = public as $$
declare aj jsonb := public.mis_ajustes(); pr jsonb := coalesce(aj -> 'diaria' -> 'prob', '[50, 35, 15]'::jsonb);
  t text := public.mis_tipo_dia(p_fecha); plato text := coalesce(aj ->> 'plato_semana', ''); g text; promo boolean;
  r int; n int; p1 int; p2 int; pref int[]; ayer bigint; c record;
begin
  -- un día que empezó con las misiones del grupo (antes de la Parte 8) se queda con ellas
  if exists (select 1 from public.mis_dia d where d.fecha = p_fecha) then return; end if;
  if exists (select 1 from public.mis_personal p where p.employee_id = p_emp and p.fecha = p_fecha and p.slot between 1 and 3) then return; end if;
  g := public.mis_grupo(p_emp); promo := public.mis_hay_promo(p_fecha);
  p1 := coalesce((pr ->> 0)::int, 50); p2 := coalesce((pr ->> 1)::int, 35);
  r := ('x' || substr(md5(p_fecha::text || '#diaria#' || p_emp::text), 1, 7))::bit(28)::int % 100;   -- fijo para ella y ese día
  n := case when r < p1 then 1 when r < p1 + p2 then 2 else 3 end;
  pref := case n when 1 then array[1, 2, 3] when 2 then array[2, 1, 3] else array[3, 2, 1] end;
  select p.catalogo_id into ayer from public.mis_personal p
  where p.employee_id = p_emp and p.fecha = p_fecha - 1 and p.slot between 1 and 3 order by p.slot limit 1;
  select k.* into c from public.mis_catalogo k
  where k.activa and not k.extra and k.para in ('todas', g) and k.dias in ('todos', t) and public.mis_tipo_medible(k.tipo)
    and not public.mis_tipo_opinion(k.tipo) and k.tipo not like 'equipo\_%' and k.tipo <> 'racha'
    and (not coalesce((k.params ->> 'semana')::boolean, false) or plato <> '')
    and (not coalesce((k.params ->> 'promo')::boolean, false) or promo)
    and (not k.params ? 'frecuencia' or public.mis_azar(p_fecha, k.id) < (k.params ->> 'frecuencia')::int)
    and public.mis_libro_ok(p_emp, k.tipo, k.params)
  order by array_position(pref, k.nivel::int), (k.params ? 'frecuencia') desc, (k.id is not distinct from ayer), (k.dias = t) desc,
           md5(p_fecha::text || '-' || p_emp::text || '-' || k.id::text)
  limit 1;
  if c.id is null then return; end if;
  perform public.com_poner_mision(p_emp, p_fecha, c.nivel, c.nivel, 'diaria', null, false, c.id);
end $$;

-- ---------------------------------------------------------------- La misión de la semana (Parte 8, Edgar 13/12)
-- Una para cada una, de lunes a domingo. Su meta: al menos el promedio de la mejor de su grupo en eso, y al menos su propio
-- promedio + 20 % («semanal» en los ajustes); los promedios son de las 4 semanas anteriores, las que trabajó cada una (Edgar,
-- 13/12: «el promedio de venta siempre debe ser similar al más alto, no le pongas metas bajas a las vendedoras malas»). Así la
-- mejor, y quien esté cerca, tiene que superarse un 20 %, y las demás llegar a lo de la mejor. Las meseras: atender mesas, vender, juntar
-- opiniones buenas o cocinar recetas (esta, si tiene páginas en el libro); las cajeras: cobrar cuentas. Premio: 10 tokens,
-- 1 Chef pack y 1 ficha de póker (drp_premio_semana, en drops.sql). Los potenciadores no la multiplican. Con «activa» en
-- false («semanal» en los ajustes) no se da ni se muestra. La primera es la de la semana que empieza después de publicarla
-- («semanal_desde» en los ajustes, lo pone datos-parte8.sql): la de una semana ya empezada no se da.
create or replace function public.mis_semana_activa() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((public.mis_ajustes() -> 'semanal' ->> 'activa')::boolean, true) $$;

-- Lo que hizo de p_desde a p_hasta (días de turno) en lo que pide la misión de la semana. Las mesas y las cuentas son las de
-- la experiencia (sin Yummy, cuentas de empleado, cortesías, premios ni las que pasó la caja); las ventas, las de «Mis
-- ventas» que dan juego; las opiniones buenas (4 o 5 estrellas) cuentan hasta 2 por día, como las estrellas; cocinar, cada
-- receta que cocinó (también las que se quemaron, como en «Cocina 1 receta»).
create or replace function public.mis_semana_valor(p_emp bigint, p_desde date, p_hasta date, p_tipo text) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare ini timestamptz := public.mis_turno_ini(p_desde); fin timestamptz := public.mis_turno_ini(p_hasta + 1); a numeric := 0;
begin
  if p_tipo in ('mesas', 'cobradas') then
    select count(*) into a from public.pos_orders o
    where o.status = 'cobrada' and o.closed_at >= ini and o.closed_at < fin
      and case when p_tipo = 'mesas' then o.opened_by = p_emp else o.closed_by = p_emp end
      and not coalesce(o.premio, false) and not coalesce(o.sin_juego, false) and coalesce(o.channel, 'propio') <> 'yummy'
      and not exists (select 1 from public.pos_payments p where p.order_id = o.id and p.method in ('cuenta', 'yummy'))
      and (coalesce(o.discount, 0) <= 0 or o.discount < (select coalesce(sum(x.qty * x.unit_price), 0) from public.pos_items x
                                                         where x.order_id = o.id and x.status <> 'anulado'));
  elsif p_tipo = 'ventas' then
    select coalesce(round(sum(r.monto), 2), 0) into a from public.mis_items_rango(p_emp, p_desde, p_hasta) r
    where not exists (select 1 from public.pos_orders o where o.id = r.order_id and o.sin_juego);
  elsif p_tipo = 'opiniones' then
    select count(*) into a from (
      select row_number() over (partition by (coalesce(q.answered_at, q.updated_at, q.created_at) at time zone 'America/Caracas')::date
                                order by coalesce(q.answered_at, q.updated_at, q.created_at), q.order_id) as k
      from public.opiniones q
      where q.rating >= 4 and q.order_id is not null
        and coalesce(q.answered_at, q.updated_at, q.created_at) >= ini and coalesce(q.answered_at, q.updated_at, q.created_at) < fin
        and p_emp = any (public.opinion_atendieron(q.order_id))) z
    where z.k <= 2;
  elsif p_tipo = 'cocinar' then
    select count(*) into a from public.drp_cartas c where c.employee_id = p_emp and c.origen = 'cocina' and c.at >= ini and c.at < fin;
  end if;
  return coalesce(a, 0);
end $$;

-- ¿Trabajó esa semana? (anotó o cobró algo, como en mis_trabajo)
create or replace function public.mis_semana_trabajo(p_emp bigint, p_lunes date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.pos_items i join public.pos_orders o on o.id = i.order_id
                 where i.created_by = p_emp and i.status <> 'anulado' and i.unit_price > 0 and not coalesce(o.premio, false)
                   and i.created_at >= public.mis_turno_ini(p_lunes) and i.created_at < public.mis_turno_ini(p_lunes + 7))
      or exists (select 1 from public.pos_orders o where o.closed_by = p_emp and o.status = 'cobrada' and not coalesce(o.premio, false)
                 and o.closed_at >= public.mis_turno_ini(p_lunes) and o.closed_at < public.mis_turno_ini(p_lunes + 7)) $$;

-- Se elige la primera vez que se revisan sus misiones en la semana: qué pide (al azar, fijo para esa semana: meseras, mesas
-- 35 %, ventas 35 %, opiniones 15 % y cocinar 15 %; sin páginas en el libro, cocinar no sale) y su meta, que nunca baja de
-- 15 mesas, $300, 2 opiniones, 2 recetas o 40 cuentas. Las ventas se redondean a $10.
create or replace function public.mis_semana_asignar(p_emp bigint, p_fecha date) returns void
language plpgsql security definer set search_path = public as $$
declare l date := public.tienda_lunes(p_fecha); aj jsonb := public.mis_ajustes() -> 'semanal'; v_tipo text; r int;
  v_base numeric; v_top numeric; v_meta numeric; mas numeric := coalesce((aj ->> 'mas')::numeric, 20); minimo numeric; txt text;
begin
  if not public.mis_semana_activa() or exists (select 1 from public.mis_semana s where s.employee_id = p_emp and s.lunes = l) then return; end if;
  if l < coalesce(nullif(public.mis_ajustes() ->> 'semanal_desde', '')::date, l) then return; end if;
  if public.mis_grupo(p_emp) = 'cajeras' then v_tipo := 'cobradas';
  else
    r := ('x' || substr(md5(l::text || '#semana#' || p_emp::text), 1, 7))::bit(28)::int
         % case when public.mis_libro_paginas(p_emp, false) > 0 then 100 else 85 end;
    v_tipo := case when r < 35 then 'mesas' when r < 70 then 'ventas' when r < 85 then 'opiniones' else 'cocinar' end;
  end if;
  select avg(public.mis_semana_valor(p_emp, w.d, w.d + 6, v_tipo)) into v_base
  from (select (l - 7 * g)::date as d from generate_series(1, 4) g) w where public.mis_semana_trabajo(p_emp, w.d);
  -- el de la mejor de su grupo en eso (de las que siguen activas y juegan)
  select max(t.a) into v_top from (
    select avg(public.mis_semana_valor(e.id, w.d, w.d + 6, v_tipo)) a
    from public.employees e cross join (select (l - 7 * g)::date as d from generate_series(1, 4) g) w
    where e.active and public.mis_juega(e.id) and public.mis_grupo(e.id) = public.mis_grupo(p_emp) and public.mis_semana_trabajo(e.id, w.d)
    group by e.id) t;
  minimo := case v_tipo when 'mesas' then 15 when 'ventas' then 300 when 'opiniones' then 2 when 'cocinar' then 2 else 40 end;
  v_meta := greatest(minimo, case when v_tipo = 'ventas' then ceil(coalesce(v_base, 0) * (1 + mas / 100) / 10) * 10
                                  else ceil(coalesce(v_base, 0) * (1 + mas / 100)) end,
                             case when v_tipo = 'ventas' then ceil(coalesce(v_top, 0) / 10) * 10 else ceil(coalesce(v_top, 0)) end);
  txt := case v_tipo when 'mesas' then 'Atiende ' || v_meta || ' mesas esta semana'
                     when 'ventas' then 'Vende $' || v_meta || ' esta semana'
                     when 'opiniones' then 'Junta ' || v_meta || ' opiniones buenas esta semana'
                     when 'cocinar' then 'Cocina ' || v_meta || ' recetas esta semana'
                     else 'Cobra ' || v_meta || ' cuentas esta semana' end;
  insert into public.mis_semana (employee_id, lunes, tipo, base, meta, texto, puntos)
  values (p_emp, l, v_tipo, round(coalesce(v_base, 0), 2), v_meta, txt, greatest(coalesce((aj ->> 'puntos')::int, 10), 0))
  on conflict do nothing;
end $$;

-- ¿La cumplió? (con lo hecho hasta el día p_fecha). Devuelve true si la cumplió ahora. La llama mis_revisar (con su candado).
create or replace function public.mis_semana_revisar(p_emp bigint, p_fecha date) returns boolean
language plpgsql security definer set search_path = public as $$
declare l date := public.tienda_lunes(p_fecha); s public.mis_semana; lid bigint;
begin
  if not public.mis_semana_activa() then return false; end if;
  perform public.mis_semana_asignar(p_emp, p_fecha);
  select * into s from public.mis_semana where employee_id = p_emp and lunes = l;
  if s.employee_id is null or s.logro_id is not null then return false; end if;
  if public.mis_semana_valor(p_emp, l, p_fecha, s.tipo) < s.meta then return false; end if;
  insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos) values (p_emp, p_fecha, 20, s.texto, s.puntos)
    on conflict do nothing returning id into lid;
  if lid is null then return false; end if;
  update public.mis_semana set logro_id = lid where employee_id = p_emp and lunes = l;
  if s.puntos > 0 then insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, s.puntos, 'mision', lid); end if;
  begin perform public.drp_premio_semana(p_emp, lid); exception when others then null; end;   -- (sin drops: solo los tokens)
  return true;
end $$;

-- Para la tablet (null si todavía no tiene o si algo falla: la tablet sigue sin la tarjeta)
create or replace function public.mis_semana_estado(p_emp bigint, p_fecha date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.mis_semana;
begin
  if not public.mis_semana_activa() then return null; end if;
  select * into s from public.mis_semana where employee_id = p_emp and lunes = public.tienda_lunes(p_fecha);
  if s.employee_id is null then return null; end if;
  return jsonb_build_object('tipo', s.tipo, 'texto', s.texto, 'meta', s.meta, 'base', s.base, 'puntos', s.puntos,
                            'actual', public.mis_semana_valor(p_emp, s.lunes, p_fecha, s.tipo), 'hecha', s.logro_id is not null,
                            'lunes', s.lunes, 'domingo', s.lunes + 6, 'quedan', s.lunes + 6 - p_fecha);
exception when others then return null;
end $$;

-- Revisa las misiones de una persona y anota las que cumplió (cada una una sola vez): sus puntos. Con comodines:
-- también sus misiones propias, lo que suman (×2, ×3, +1), la Hora feliz y la Bandera del equipo. Desde la Parte 8 también le
-- pone su misión del día (y la de la semana) si todavía no la tiene, y al cumplir la del día le da además su ítem.
-- p_cierre = true al cerrar la caja (ahí se miden las que solo se saben al final del día).
-- Candados de las misiones. Dentro de un cobro o de un cierre de caja nunca se espera (revisión del 25/11): si otra
-- tablet está revisando lo mismo en ese momento, se salta y la revisión siguiente lo hace. Afuera se espera como siempre.
create or replace function public.mis_candado(p_clave text, p_id bigint) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('ichiraku.mis_sin_espera', true) = '1' then return pg_try_advisory_xact_lock(hashtext(p_clave), p_id::int); end if;
  perform pg_advisory_xact_lock(hashtext(p_clave), p_id::int);
  return true;
end $$;

-- Las misiones del final del día que el cierre de caja no alcanzó a revisar (tiene un tope de tiempo) o que esperan el
-- último cierre del día: las revisa la tablet de cada maid la próxima vez que pregunta por su estado, cuando su día ya
-- tuvo su último cierre o ya terminó (mis_dia_cerrado)
create table if not exists public.mis_pendientes (
  employee_id bigint not null references public.employees(id) on delete cascade,
  fecha       date not null,
  creada      timestamptz not null default now(),
  primary key (employee_id, fecha)
);

-- Las misiones del cierre (y el Duelo) se miden una sola vez por día de turno, con el último cierre de caja del día (Edgar,
-- 3/12; auditoría 3/12, P1). Antes se medían en cada cierre, como si el día hubiera terminado: si la caja se cerraba a
-- media tarde (un cambio de turno) y se volvía a abrir, «Sé quien más vende del día» la ganaba una maid en el primer
-- cierre y otra en el segundo, y las demás se daban con lo vendido hasta media tarde.
-- Los días de turno que ya tuvieron su último cierre:
create table if not exists public.mis_cierres (
  fecha date primary key,
  at    timestamptz not null default now());
alter table public.mis_cierres enable row level security;
-- ¿Este cierre de caja (a la hora p_at) es el último del día de turno p_fecha? Sí desde media hora antes de la hora de cierre
-- del local (el horario de Gestión › WhatsApp; si cierra pasada la medianoche, la del día siguiente), cuando el día de
-- turno ya terminó o si ese día no tiene horario. Un cierre antes de eso (un cambio de turno) deja las misiones del cierre
-- para el último cierre del día o, si no lo hay, para el día siguiente.
create or replace function public.mis_cierre_final(p_fecha date, p_at timestamptz default now()) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare h jsonb; abre time; cierra time;
begin
  if public.pos_dia_turno(p_at) > p_fecha then return true; end if;
  select s.hours -> extract(dow from p_fecha)::int::text into h from public.wa_settings s where s.id = 1;
  if h is null or jsonb_typeof(h) <> 'array' or coalesce(jsonb_typeof(h -> 1), '') <> 'string' then return true; end if;
  begin
    abre := coalesce((h ->> 0)::time, time '00:00'); cierra := (h ->> 1)::time;
  exception when others then return true;   -- un horario mal escrito: como antes, cada cierre cuenta
  end;
  return p_at >= ((p_fecha + case when cierra <= abre then 1 else 0 end) + cierra) at time zone 'America/Caracas' - interval '30 minutes';
end $$;
-- ¿Ya se pueden medir las misiones del cierre de ese día de turno? Cuando el día ya terminó, o cuando ya tuvo su último
-- cierre y no quedó otra caja abierta de ese día
create or replace function public.mis_dia_cerrado(p_fecha date) returns boolean
language sql stable security definer set search_path = public as $$
  select p_fecha < public.mis_hoy()
      or (exists (select 1 from public.mis_cierres c where c.fecha = p_fecha)
          and not exists (select 1 from public.pos_sessions s where s.status = 'abierta' and public.pos_dia_turno(s.opened_at) = p_fecha)) $$;

create or replace function public.mis_pendientes_revisar(p_emp bigint) returns void
language plpgsql security definer set search_path = public as $$
declare pf date;
begin
  for pf in select fecha from public.mis_pendientes where employee_id = p_emp and public.mis_dia_cerrado(fecha) order by fecha limit 3 loop
    if public.mis_revisar(p_emp, pf, true) >= 0 then delete from public.mis_pendientes where employee_id = p_emp and fecha = pf; end if;
  end loop;
end $$;

-- La misma medida, pero si una misión quedó mal escrita (un texto donde va un número, por ejemplo) da «sin avance» en vez
-- de fallar: esa misión no tumba a las demás ni la pantalla de la maid (tercer revisor, 25/11).
-- Dentro de mis_estado (ichiraku.mis_cache = '1') cada misión se mide una sola vez: mis_revisar la mide para ver si se cumplió
-- y la pantalla reutiliza esa medida (antes se medía dos veces en cada llamada; pendientes del 5/12). La racha se mide siempre
-- de nuevo: depende de las misiones que mis_revisar acaba de dar por cumplidas.
create or replace function public.mis_medir_seguro(p_emp bigint, p_fecha date, p_tipo text, p_params jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare usa boolean := coalesce(current_setting('ichiraku.mis_cache', true), '') = '1' and p_tipo <> 'racha'; k text; c jsonb; r jsonb;
begin
  if usa then
    k := md5(concat_ws('|', p_emp, p_fecha, p_tipo, p_params::text));
    c := coalesce(nullif(current_setting('ichiraku.mis_medidas', true), '')::jsonb, '{}'::jsonb);
    if c ? k then return c -> k; end if;
  end if;
  begin
    r := public.mis_medir(p_emp, p_fecha, p_tipo, p_params);
  exception when others then
    r := jsonb_build_object('actual', 0, 'meta', 1, 'error', true);
  end;
  if usa then perform set_config('ichiraku.mis_medidas', (c || jsonb_build_object(k, r))::text, true); end if;
  return r;
end $$;

-- Devuelve las misiones nuevas cumplidas, o -1 si no pudo revisar (otra tablet estaba revisando a esta maid)
create or replace function public.mis_revisar(p_emp bigint, p_fecha date, p_cierre boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare d record; r jsonb; lid bigint; nuevos int := 0;
begin
  if not public.mis_juega(p_emp) or not coalesce((public.mis_ajustes() ->> 'activo')::boolean, true) then return 0; end if;
  if not public.mis_candado('mis_revisar', p_emp) then return -1; end if;
  perform public.com_asignar(p_emp, p_fecha);   -- las misiones extra de los pergaminos de ese día
  begin perform public.mis_asignar_persona(p_emp, p_fecha); exception when others then null; end;   -- su misión del día (Parte 8)
  for d in select * from public.com_misiones(p_emp, p_fecha) order by slot loop
    if exists (select 1 from public.mis_logros where employee_id = p_emp and fecha = p_fecha and nivel = d.slot) then continue; end if;
    if public.mis_tipo_opinion(d.tipo) then continue; end if;   -- las de opiniones no dan puntos (en pausa, i17)
    if public.mis_tipo_cierre(d.tipo) and not p_cierre then continue; end if;
    -- «Sé quien más vende del día» se da a una sola por día: si la caja se reabre después del último cierre, no se le
    -- vuelve a dar a otra (P1)
    if d.tipo = 'top_ventas' and public.mis_top_ventas_dado(p_fecha, p_emp) then continue; end if;
    if (d.tipo like 'equipo_%' or public.mis_tipo_cierre(d.tipo)) and not public.mis_trabajo(p_emp, p_fecha) then continue; end if;
    r := public.mis_medir_seguro(p_emp, p_fecha, d.tipo, d.params);
    if (r ->> 'actual')::numeric >= (r ->> 'meta')::numeric then
      insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos) values (p_emp, p_fecha, d.slot, d.texto, d.puntos)
        on conflict do nothing returning id into lid;
      if lid is not null then
        insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, d.puntos, 'mision', lid);
        perform public.com_premiar(p_emp, p_fecha, d.nivel, d.puntos, lid);   -- comodines: ×2, ×3 y +1 (van aparte)
        if d.slot >= 11 then perform public.com_gastar_mision(p_emp, p_fecha, d.slot); end if;   -- (Galleta y Agenda: se gastan)
        -- la misión del día da además un ingrediente común, uno poco común o una ficha de póker (Parte 8; las del grupo de
        -- los días de antes, no). Si algo falla, la misión igual queda cumplida.
        if d.slot between 1 and 3 and d.origen <> 'dia' then
          begin perform public.drp_premio_mision(p_emp, d.nivel, lid); exception when others then null; end;
        end if;
        nuevos := nuevos + 1;
      end if;
    end if;
  end loop;
  -- la misión de la semana (Parte 8)
  begin
    if public.mis_semana_revisar(p_emp, p_fecha) then nuevos := nuevos + 1; end if;
  exception when others then null;
  end;
  perform public.com_hora_feliz(p_emp, p_fecha);
  perform public.com_bandera(p_emp, p_fecha);
  return nuevos;
end $$;

-- Al cobrar un pedido: se revisan las misiones de quienes anotaron, abrieron o cobraron ese pedido.
-- Nunca frena un cobro (revisión del 25/11): cualquier problema se ignora, no espera candados de otras tablets y tiene
-- un tope de 1 segundo. Las demás maids (equipo, bandera) se revisan solas en su tablet cada minuto y al cerrar la caja.
-- Cada maid va por su cuenta: si la revisión de una falla, las demás igual reciben lo suyo (tercer revisor, 25/11).
create or replace function public.mis_tras_cobro() returns trigger
language plpgsql security definer set search_path = public as $$
declare f date; e bigint; t0 timestamptz := clock_timestamp(); cortado boolean := false;
begin
  -- El juego nunca frena un cobro (registros del 13/12: con la base lenta, dos cobros se cortaron a los 8 s midiendo misiones).
  -- Esta revisión solo adelanta lo que el panel de cada una (mis_estado) revisa igual en su próxima vuelta: si el cobro ya
  -- viene lento se salta, y si la base corta por tiempo mientras revisa, se deja para el panel y el cobro sigue.
  if clock_timestamp() - statement_timestamp() > interval '2 seconds' then return null; end if;
  begin
    perform set_config('ichiraku.mis_sin_espera', '1', true);
    f := public.pos_dia_turno(new.closed_at);   -- el día de turno (P5): la mesa cobrada a las 00:20 es del día anterior
    for e in
      select distinct x from (
        select i.created_by x from public.pos_items i where i.order_id = new.id
        union select new.opened_by union select new.closed_by) z
      where x is not null
    loop
      exit when cortado or clock_timestamp() - t0 > interval '1 second' or clock_timestamp() - statement_timestamp() > interval '3 seconds';
      begin perform public.mis_revisar(e, f, false);
      exception when query_canceled then cortado := true; when others then null;
      end;
    end loop;
  exception when query_canceled then null; when others then null;
  end;
  perform set_config('ichiraku.mis_sin_espera', '', true);
  return null;
end $$;
drop trigger if exists mis_tras_cobro on public.pos_orders;
create trigger mis_tras_cobro after update of status on public.pos_orders
  for each row when (new.status = 'cobrada' and old.status is distinct from 'cobrada') execute function public.mis_tras_cobro();

-- Al cerrar la caja: si es el último cierre del día de turno (mis_cierre_final), se miden las misiones del final del día
-- para todas las que trabajaron y se resuelve el Duelo; si no (un cambio de turno), quedan pendientes para el último
-- cierre (P1). También se miden las pendientes de días anteriores (ya terminaron). Nunca frena el cierre: no espera
-- candados y tiene un tope de 2 segundos; las que no alcance quedan pendientes y las revisa su tablet.
-- Las pendientes se anotan primero y aparte, y cada maid va por su cuenta: si la revisión de una falla, las demás igual
-- quedan revisadas y la suya la termina su tablet (tercer revisor, 25/11).
create or replace function public.mis_tras_cierre() returns trigger
language plpgsql security definer set search_path = public as $$
declare f date; e record; t0 timestamptz := clock_timestamp(); fin boolean;
begin
  perform set_config('ichiraku.mis_sin_espera', '1', true);
  f := public.pos_dia_turno(new.opened_at);
  begin fin := public.mis_cierre_final(f, now()); exception when query_canceled then fin := true; when others then fin := true; end;
  begin
    delete from public.mis_pendientes where fecha < f - 7;
    insert into public.mis_pendientes (employee_id, fecha) select id, f from public.employees where public.mis_juega(id) on conflict do nothing;
    -- (si no es el último, el que se creyó último no lo era: la caja se volvió a abrir ese día)
    if fin then insert into public.mis_cierres (fecha) values (f) on conflict (fecha) do update set at = now();
    else delete from public.mis_cierres where fecha = f; end if;
  exception when query_canceled then null; when others then null;
  end;
  begin
    for e in select p.employee_id, p.fecha from public.mis_pendientes p where p.fecha < f or (fin and p.fecha = f) order by p.fecha, p.employee_id loop
      exit when clock_timestamp() - t0 > interval '2 seconds' or clock_timestamp() - statement_timestamp() > interval '4 seconds';
      begin
        if public.mis_revisar(e.employee_id, e.fecha, true) >= 0 then delete from public.mis_pendientes where employee_id = e.employee_id and fecha = e.fecha; end if;
      exception when query_canceled then exit; when others then null;
      end;
    end loop;
    -- Duelo amistoso: quién vendió más ese día (con el último cierre; si no, al día siguiente, mis_estado)
    if fin and clock_timestamp() - t0 < interval '2 seconds' then perform public.com_resolver_duelos(f); end if;
  exception when others then null;
  end;
  perform set_config('ichiraku.mis_sin_espera', '', true);
  return null;
end $$;
drop trigger if exists mis_tras_cierre on public.pos_sessions;
create trigger mis_tras_cierre after update of status on public.pos_sessions
  for each row when (new.status = 'cerrada' and old.status is distinct from 'cerrada') execute function public.mis_tras_cierre();

-- ---------------------------------------------------------------- Para la tablet
-- Todo lo que la tablet muestra: misiones con su avance, puntos, tienda y misiones recién cumplidas (para celebrar).
-- ---------------------------------------------------------------- Estrellas de los clientes (Edgar, 25/11)
-- Cada opinión de 4 o 5 estrellas suma 1 estrella a cada maid que atendió la mesa (las mismas del recibo: «Te atendieron
-- Mei y Nami»); una de 1 o 2 resta 1; una de 3 no cambia nada. El total puede bajar, pero un nivel ganado no se pierde:
-- el nivel sale de lo más alto a lo que llegó. Niveles a las 3, 8, 15, 30 y 50 (pos_kv 'misiones' → estrellas_niveles;
-- antes 5, 15, 30, 60 y 100, auditoría 30/11, E11). Como basta el enlace del QR del recibo para opinar, cada maid suma
-- como máximo 2 estrellas por día (auditoría 30/11, E3: con 15 comandas al día se fabricaban niveles en una semana).
create or replace function public.opinion_atendieron(p_order bigint) returns bigint[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(b.emp order by b.orden) filter (where b.orden <= 3), '{}') from (
    select a.emp, row_number() over (order by a.abrio desc, a.n desc, a.primero) as orden from (
      select i.created_by as emp, bool_or(i.created_by = o.opened_by) as abrio, count(*) as n, min(i.id) as primero
      from public.pos_items i join public.pos_orders o on o.id = i.order_id
      where i.order_id = p_order and i.status <> 'anulado' and i.created_by is not null
      group by i.created_by) a
    where coalesce(public.pos_emp_name(a.emp), '') <> '') b $$;

-- Las estrellas de cada maid: el total, las del mes (por la fecha en que el cliente respondió) y lo más alto que llegó.
-- De las que suman, cuentan las 2 primeras de cada día (hora de Venezuela); las que restan cuentan todas.
-- (dentro de mis_estado se calcula una vez por llamada: mis_memo)
create or replace function public.mis_estrellas_todas(p_fecha date)
returns table (employee_id bigint, total int, mes int, maximo int)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare m jsonb := public.mis_memo('estrellas|' || p_fecha);
begin
  if m is null then
    select coalesce(jsonb_agg(jsonb_build_object('employee_id', z.emp, 'total', z.total, 'mes', z.mes, 'maximo', z.maximo)), '[]'::jsonb) into m from (
      with f as (
        select x.emp, case when o.rating >= 4 then 1 when o.rating <= 2 then -1 else 0 end as d,
               coalesce(o.answered_at, o.updated_at, o.created_at) as at, o.order_id
        from public.opiniones o cross join lateral unnest(public.opinion_atendieron(o.order_id)) as x(emp)
        where o.rating is not null and o.order_id is not null),
      t as (select f.emp, f.at, f.order_id,
                   case when f.d > 0 and row_number() over (partition by f.emp, (f.at at time zone 'America/Caracas')::date, f.d > 0
                                                           order by f.at, f.order_id) > 2 then 0 else f.d end as d
            from f),
      a as (select emp, d, at, sum(d) over (partition by emp order by at, order_id rows unbounded preceding) as acum from t)
      select emp, sum(d)::int as total,
             coalesce(sum(d) filter (where at >= (date_trunc('month', p_fecha)::timestamp at time zone 'America/Caracas')), 0)::int as mes,
             greatest(0, max(acum))::int as maximo
      from a group by emp) z;
    perform public.mis_memo_poner('estrellas|' || p_fecha, m);
  end if;
  return query select x.employee_id, x.total, x.mes, x.maximo from jsonb_to_recordset(m) as x(employee_id bigint, total int, mes int, maximo int);
end $$;

-- La experiencia de cada una (Parte 8, Edgar 13/12): el nivel ya no sale de las estrellas sino de la experiencia. +1 por cada
-- mesa cobrada que abrió (la caja: por cada cuenta que cobró) y +5 por cada estrella de los clientes (las de arriba: +1 por
-- opinión de 4 o 5, hasta 2 por día; −1 por opinión de 1 o 2). Cuenta todo, desde el principio. Las mesas son como las de
-- «Mis ventas», sin Yummy, cuentas de empleado, cortesías, premios ni las que pasó la caja (esas no dan juego: Edgar 12/12).
-- Niveles a los 25, 150, 450, 1000 y 2000 (pos_kv 'misiones' → estrellas_niveles). «mes»: lo que juntó en el mes.
-- (dentro de mis_estado se calcula una vez por llamada: mis_memo)
create or replace function public.mis_experiencia_todas(p_fecha date)
returns table (employee_id bigint, xp int, mes int, mesas int)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare m jsonb := public.mis_memo('xp|' || p_fecha);
  ini timestamptz := date_trunc('month', p_fecha)::timestamp at time zone 'America/Caracas'; fin timestamptz := public.mis_turno_ini(p_fecha + 1);
begin
  if m is null then
    select coalesce(jsonb_agg(jsonb_build_object('employee_id', z.emp, 'xp', z.xp, 'mes', z.mes, 'mesas', z.mesas)), '[]'::jsonb) into m from (
      with o as (
        select o.opened_by, o.closed_by, o.closed_at >= ini as del_mes
        from public.pos_orders o
        where o.status = 'cobrada' and o.closed_at < fin and not coalesce(o.premio, false) and not coalesce(o.sin_juego, false)
          and coalesce(o.channel, 'propio') <> 'yummy'
          and not exists (select 1 from public.pos_payments p where p.order_id = o.id and p.method in ('cuenta', 'yummy'))
          -- cortesía: el descuento cubre todo el pedido
          and (coalesce(o.discount, 0) <= 0 or o.discount < (select coalesce(sum(x.qty * x.unit_price), 0) from public.pos_items x
                                                             where x.order_id = o.id and x.status <> 'anulado'))),
      a as (select o.opened_by as emp, count(*) as n, count(*) filter (where o.del_mes) as n_mes from o where o.opened_by is not null group by 1),
      c as (select o.closed_by as emp, count(*) as n, count(*) filter (where o.del_mes) as n_mes from o where o.closed_by is not null group by 1),
      q as (select e.id as emp, public.mis_grupo(e.id) = 'cajeras' as caja from public.employees e),
      t as (select q.emp, case when q.caja then coalesce(c.n, 0) else coalesce(a.n, 0) end as mesas,
                   case when q.caja then coalesce(c.n_mes, 0) else coalesce(a.n_mes, 0) end as mesas_mes
            from q left join a on a.emp = q.emp left join c on c.emp = q.emp)
      select t.emp, (t.mesas + 5 * coalesce(s.total, 0))::int as xp, (t.mesas_mes + 5 * coalesce(s.mes, 0))::int as mes, t.mesas::int as mesas
      from t left join public.mis_estrellas_todas(p_fecha) s on s.employee_id = t.emp
      where t.mesas > 0 or s.employee_id is not null) z;
    perform public.mis_memo_poner('xp|' || p_fecha, m);
  end if;
  return query select x.employee_id, x.xp, x.mes, x.mesas from jsonb_to_recordset(m) as x(employee_id bigint, xp int, mes int, mesas int);
end $$;

-- El nivel que da una cantidad de experiencia (con los niveles de los ajustes; antes, de estrellas)
create or replace function public.mis_nivel_de(p_maximo int) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from jsonb_array_elements_text(coalesce(public.mis_ajustes() -> 'estrellas_niveles', '[25, 150, 450, 1000, 2000]'::jsonb)) x
  where x::int <= coalesce(p_maximo, 0) $$;

-- El nivel más alto que alcanzó cada maid (auditoría 3/12, P6). Solo sube: el nivel de una maid es el mayor entre este y
-- el que dan sus estrellas. Antes se recalculaba con las notas de hoy, y si un cliente cambiaba su 5 por un 1 la maid
-- perdía un nivel que ya había ganado (y lo que abre: la ventana premium, las cartas, los regalos de nivel). Se guarda
-- cada vez que un cliente da o cambia una opinión y cada vez que la tablet le muestra su nivel.
create table if not exists public.mis_estrellas_max (
  employee_id bigint primary key references public.employees(id) on delete cascade,
  nivel       int not null default 0,
  at          timestamptz not null default now());
alter table public.mis_estrellas_max enable row level security;
create or replace function public.mis_estrellas_guardar(p_emps bigint[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.mis_estrellas_max (employee_id, nivel)
  select e.employee_id, public.mis_nivel_de(e.xp) from public.mis_experiencia_todas(public.mis_hoy()) e
  where e.employee_id = any (coalesce(p_emps, '{}')) and public.mis_nivel_de(e.xp) > 0
  on conflict (employee_id) do update set nivel = excluded.nivel, at = now() where mis_estrellas_max.nivel < excluded.nivel;
end $$;
-- Al dar o cambiar una opinión: el nivel de las maids que atendieron esa mesa (nunca frena la opinión del cliente)
create or replace function public.mis_estrellas_tras_opinion() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    perform public.mis_estrellas_guardar(public.opinion_atendieron(new.order_id));
  exception when others then null;
  end;
  return null;
end $$;
drop trigger if exists mis_estrellas_tras_opinion on public.opiniones;
create trigger mis_estrellas_tras_opinion after insert or update of rating on public.opiniones
  for each row when (new.rating is not null and new.order_id is not null) execute function public.mis_estrellas_tras_opinion();
-- Al instalar: el nivel que cada una tiene hoy queda guardado (desde aquí solo sube)
do $$ begin perform public.mis_estrellas_guardar(array(select id from public.employees)); end $$;

-- Para la tablet: total, las del mes, el nivel (con su nombre) y cuántas faltan para el siguiente
create or replace function public.mis_estrellas(p_emp bigint, p_fecha date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r record; x record; niv int[]; n int; sig int;
  nombres text[] := array['Debut', 'Idol del local', 'Estrella', 'Superestrella', 'Leyenda'];
begin
  select array_agg(v::int order by v::int) into niv
  from jsonb_array_elements_text(coalesce(public.mis_ajustes() -> 'estrellas_niveles', '[25, 150, 450, 1000, 2000]'::jsonb)) v;
  select * into r from public.mis_estrellas_todas(p_fecha) e where e.employee_id = p_emp;
  select * into x from public.mis_experiencia_todas(p_fecha) e where e.employee_id = p_emp;
  -- El nivel sale de la experiencia (Parte 8) y no baja: el mayor entre el que da y el más alto que ya alcanzó (P6).
  -- «total» y «mes» siguen siendo las estrellas (las muestra el Top maid); «xp», «xp_mes», «siguiente» y «falta», experiencia.
  n := greatest((select count(*) from unnest(niv) v where v <= coalesce(x.xp, 0))::int,
                least(coalesce((select g.nivel from public.mis_estrellas_max g where g.employee_id = p_emp), 0), coalesce(array_length(niv, 1), 0)));
  sig := niv[n + 1];
  return jsonb_build_object('total', coalesce(r.total, 0), 'mes', coalesce(r.mes, 0), 'xp', coalesce(x.xp, 0), 'xp_mes', coalesce(x.mes, 0),
    'mesas', coalesce(x.mesas, 0), 'nivel', n,
    'nombre', case when n > 0 then nombres[least(n, 5)] else '' end,
    'siguiente', sig, 'siguiente_nombre', case when sig is not null then nombres[least(n + 1, 5)] end,
    'falta', case when sig is not null then greatest(1, sig - coalesce(x.xp, 0)) end,
    'niveles', to_jsonb(niv), 'nombres', to_jsonb(nombres));
end $$;

-- Días trabajados hasta ese día: los días en que anotó algo que se cobró o cobró una cuenta (un premio de la máquina no
-- cuenta). Los regalos de los niveles altos de estrellas los piden además de las estrellas (auditoría 30/11, E3).
create or replace function public.mis_dias_trabajados(p_emp bigint, p_fecha date) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from (
    select public.pos_dia_turno(o.closed_at) from public.pos_items i join public.pos_orders o on o.id = i.order_id
    where i.created_by = p_emp and i.status <> 'anulado' and i.unit_price > 0 and o.status = 'cobrada' and not coalesce(o.premio, false)
      and o.closed_at < public.mis_turno_ini(p_fecha + 1)
    union
    select public.pos_dia_turno(o.closed_at) from public.pos_orders o
    where o.closed_by = p_emp and o.status = 'cobrada' and not coalesce(o.premio, false)
      and o.closed_at < public.mis_turno_ini(p_fecha + 1)) d $$;
-- Cuántos días trabajados piden los regalos de los niveles altos (pos_kv 'misiones' → mejoras_dias; 30 si no es un número)
create or replace function public.mis_mejoras_dias() returns int
language sql stable security definer set search_path = public as $$
  select case when (public.mis_ajustes() ->> 'mejoras_dias') ~ '^\d{1,4}$' then (public.mis_ajustes() ->> 'mejoras_dias')::int else 30 end $$;
-- ¿Ya tiene esa mejora de nivel? El nivel de estrellas que pide (p_nivel: el suyo, si ya se sabe) y, para los regalos de
-- los niveles altos —el premio gratis, un premio más al día, el llavero o la pulsera y la corona—, además los días
-- trabajados (Edgar, 1/12: «piden además 30 días trabajados»).
create or replace function public.mis_mejora_ok(p_emp bigint, p_fecha date, p_clave text, p_nivel int default null) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare n int := public.mis_mejora(p_clave);
begin
  if n is null or coalesce(p_nivel, public.mis_nivel(p_emp, p_fecha)) < n then return false; end if;
  if p_clave in ('gratis', 'canje', 'llavero', 'corona') then return public.mis_dias_trabajados(p_emp, p_fecha) >= public.mis_mejoras_dias(); end if;
  return true;
end $$;

-- Top maid del mes (pedido de Edgar, 24/11): las meseras que juegan, ordenadas por los puntos que ganaron con las misiones
-- del día en el mes (por el día de la misión; la que cambió con la Comandera o eligió con la Carta del menú va en el lugar
-- de la del día). No cuentan las misiones extra que se compran con cartas (lugares 11 a 15 en mis_logros; auditoría
-- 30/11, E6), los juegos (son suerte) ni se resta lo que gastaron en la tienda. Las cajeras no entran. Desde la Parte 8
-- cuenta también la misión de la semana (lugar 20), el día en que se cumple.
-- Con empate, el mismo puesto, y la siguiente queda en el puesto siguiente (1, 2, 2, 3) y cobra su premio (auditoría
-- 30/11, E7: con rank() quedaba 4.ª y no cobraba el de la 3.ª).
--
-- Top maid por puntaje (Edgar, 14/12 por WhatsApp: «misiones 15, 50 % ticket, 10 % nivel, 10 % monedas y estrellas 15 %»,
-- y para las monedas, «tokens ganados»; el 15/12: «es desde ya, y el % que le di al nivel, ahora va a ticket» y «ya no
-- cuenta tokens. Pon logros en su lugar, pero con solo 5 %. El resto, agrégalo a estrellas», confirmado en las encuestas).
-- Desde diciembre de 2026 el puesto (y con él el premio del mes) sale de un puntaje de 0 a 100 que junta las partes del
-- mes. En cada una, la mejor del mes se lleva la parte completa y las demás, en proporción:
--   · ticket 60 %: lo que deja en promedio cada mesa que abrió en el mes (comer aquí, cobrada, sin premios, sin Yummy y
--     sin cuentas de empleado; el total con servicio, como en el recibo). Solo cuenta con 30 mesas o más en el mes;
--   · misiones 15 %: los tokens de las misiones del día, como arriba;
--   · logros 5 %: cuántos logros tiene (los de la columna LOGROS);
--   · estrellas 20 %: sus estrellas, las que muestra el Top maid;
--   · tokens y nivel, 0 % (se calculan igual: con peso, tokens son los que ganó en el mes sin juegos, empates, fichas,
--     devoluciones ni recargas de prueba, y el nivel, el que nunca baja).
-- Hasta noviembre de 2026 se ordenaba y se premiaba por los tokens de las misiones.
-- Los pesos, el mínimo de mesas y el primer mes con la mezcla se cambian en pos_kv 'misiones' → top_pesos, top_min_mesas
-- y top_mezcla_desde. Con la mezcla entran también las que tienen mesas aunque no sumen tokens de misiones.
create or replace function public.mis_top_regla(p_fecha date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a jsonb := public.mis_ajustes(); d date; w jsonb := '{}'::jsonb; k text;
begin
  d := case when (a ->> 'top_mezcla_desde') ~ '^\d{4}-\d{2}-\d{2}$' then (a ->> 'top_mezcla_desde')::date else date '2026-12-01' end;
  -- (un peso que no sea un número se toma como el de fábrica)
  foreach k in array array['misiones', 'ticket', 'nivel', 'tokens', 'logros', 'estrellas'] loop
    w := w || jsonb_build_object(k, case when (a -> 'top_pesos' ->> k) ~ '^\d{1,3}(\.\d+)?$' then (a -> 'top_pesos' ->> k)::numeric
                                         else ('{"misiones": 15, "ticket": 60, "nivel": 0, "tokens": 0, "logros": 5, "estrellas": 20}'::jsonb ->> k)::numeric end);
  end loop;
  return jsonb_build_object('mezcla', date_trunc('month', p_fecha)::date >= d, 'desde', d, 'pesos', w,
                            'min_mesas', case when (a ->> 'top_min_mesas') ~ '^\d{1,4}$' then (a ->> 'top_min_mesas')::int else 30 end);
end $$;

-- Las filas del Top maid de un mes, con las 5 partes. «partes» es lo que suma cada una (con su peso, ya en puntos de 0 a
-- su peso) y «puntaje», la suma: las dos con 1 decimal, así lo que se ve suma justo el puntaje. «puesto» va por los tokens
-- de misiones hasta noviembre de 2026 y por el puntaje desde diciembre («mezcla»). El nivel y las estrellas se miden al día de
-- hoy, o al último del mes si el mes ya pasó (el premio se reparte con el mes cerrado).
drop function if exists public.mis_top_filas(date);   -- (15/12: con los logros; las de SQL que la usan no se tocan)
create or replace function public.mis_top_filas(p_fecha date)
returns table (employee_id bigint, nombre text, puntos int, mesas int, ticket numeric, nivel int, tokens int, estrellas int,
               logros int, partes jsonb, puntaje numeric, mezcla boolean, puesto int)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  g jsonb := public.mis_top_regla(p_fecha);
  mz boolean := coalesce((g ->> 'mezcla')::boolean, false);
  minm int := coalesce((g ->> 'min_mesas')::int, 30);
  wm numeric := coalesce((g -> 'pesos' ->> 'misiones')::numeric, 0);
  wt numeric := coalesce((g -> 'pesos' ->> 'ticket')::numeric, 0);
  wn numeric := coalesce((g -> 'pesos' ->> 'nivel')::numeric, 0);
  wk numeric := coalesce((g -> 'pesos' ->> 'tokens')::numeric, 0);
  we numeric := coalesce((g -> 'pesos' ->> 'estrellas')::numeric, 0);
  wl numeric := coalesce((g -> 'pesos' ->> 'logros')::numeric, 0);
  m0 date := date_trunc('month', p_fecha)::date;
  m1 date := (date_trunc('month', p_fecha) + interval '1 month')::date;
  t0 timestamptz := public.mis_turno_ini(date_trunc('month', p_fecha)::date);
  t1 timestamptz := public.mis_turno_ini((date_trunc('month', p_fecha) + interval '1 month')::date);
  f date := greatest(p_fecha, least((date_trunc('month', p_fecha) + interval '1 month')::date - 1, public.mis_hoy()));
  tope int := coalesce(jsonb_array_length(public.mis_ajustes() -> 'estrellas_niveles'), 5);
begin
  return query
  with mis as (
    select l.employee_id as emp, sum(l.puntos)::int as p
    from public.mis_logros l
    where l.fecha >= m0 and l.fecha < m1 and (l.nivel <= 3 or l.nivel = 20)
    group by l.employee_id),
  o as (
    select o.id, o.opened_by as emp, o.discount, o.service_pct, o.delivery_fee, o.recargo
    from public.pos_orders o
    where o.status = 'cobrada' and o.kind = 'mesa' and coalesce(o.channel, 'propio') = 'propio' and not coalesce(o.premio, false)
      and o.closed_at >= t0 and o.closed_at < t1 and o.opened_by is not null
      and not exists (select 1 from public.pos_payments y where y.order_id = o.id and y.method in ('cuenta', 'yummy'))),
  -- el total de cada mesa, como pos_totals (subtotal − descuento + servicio + delivery + recargo), en una sola pasada
  s as (
    select o.emp, o.discount, o.service_pct, o.delivery_fee, o.recargo, coalesce(sum(i.qty * i.unit_price), 0) as sub
    from o left join public.pos_items i on i.order_id = o.id and i.status <> 'anulado'
    group by o.id, o.emp, o.discount, o.service_pct, o.delivery_fee, o.recargo),
  tt as (
    select s.emp, round(s.sub - least(s.discount, s.sub), 2) + round((s.sub - least(s.discount, s.sub)) * s.service_pct / 100, 2)
                  + round(s.delivery_fee, 2) + round(coalesce(s.recargo, 0), 2) as tot
    from s),
  tk as (select tt.emp, count(*)::int as n, avg(tt.tot) as t from tt where tt.tot > 0 group by tt.emp),
  tok as (
    select y.employee_id as emp, sum(y.delta)::int as k
    from public.mis_puntos y
    where y.at >= t0 and y.at < t1 and y.delta > 0
      and split_part(y.motivo, ':', 1) not in ('juego', 'jugada', 'empate', 'ficha', 'fichas_a_puntos', 'devolucion', 'recarga_prueba')
    group by y.employee_id),
  b as (
    select e.id as emp, public.pos_emp_name(e.id) as nom, coalesce(mis.p, 0) as p, coalesce(tk.n, 0) as n, tk.t,
           greatest(public.mis_nivel_de(coalesce(x.xp, 0)), least(coalesce(gm.nivel, 0), tope)) as niv,
           coalesce(tok.k, 0) as k, coalesce(st.total, 0) as est, public.mis_ranking_logros(e.id) as lg
    from public.employees e
    left join mis on mis.emp = e.id
    left join tk on tk.emp = e.id
    left join tok on tok.emp = e.id
    left join public.mis_experiencia_todas(f) x on x.employee_id = e.id
    left join public.mis_estrellas_todas(f) st on st.employee_id = e.id
    left join public.mis_estrellas_max gm on gm.employee_id = e.id
    where public.mis_juega(e.id) and public.mis_grupo(e.id) = 'meseras'
      and (coalesce(mis.p, 0) > 0 or (mz and coalesce(tk.n, 0) > 0))),
  c as (select b.*, case when b.n >= minm then coalesce(b.t, 0) else 0 end as t_ok from b),
  mx as (select max(c.p) as p, max(c.t_ok) as t, max(c.niv) as niv, max(c.k) as k, max(greatest(c.est, 0)) as est, max(coalesce(c.lg, 0)) as lg from c),
  pt as (
    select c.*,
      round(case when mx.p > 0 then wm * greatest(c.p, 0)::numeric / mx.p else 0 end, 1) as pm,
      round(case when mx.t > 0 then wt * c.t_ok::numeric / mx.t else 0 end, 1) as ptk,
      round(case when mx.niv > 0 then wn * c.niv::numeric / mx.niv else 0 end, 1) as pn,
      round(case when mx.k > 0 then wk * c.k::numeric / mx.k else 0 end, 1) as pk,
      round(case when mx.est > 0 then we * greatest(c.est, 0)::numeric / mx.est else 0 end, 1) as pe,
      round(case when mx.lg > 0 then wl * coalesce(c.lg, 0)::numeric / mx.lg else 0 end, 1) as pl
    from c cross join mx),
  q as (select pt.*, pt.pm + pt.ptk + pt.pn + pt.pk + pt.pe + pt.pl as tot from pt)
  select q.emp, q.nom, q.p, q.n, round(q.t, 2), q.niv, q.k, q.est, q.lg,
         jsonb_build_object('misiones', q.pm, 'ticket', q.ptk, 'nivel', q.pn, 'tokens', q.pk, 'logros', q.pl, 'estrellas', q.pe),
         q.tot, mz, (dense_rank() over (order by case when mz then q.tot else q.p::numeric end desc))::int
  from q
  where q.p > 0 or q.tot > 0;
end $$;

-- Las de siempre (el premio del mes, mis_top_revisar, y las pruebas): el puesto ya viene con la regla del mes
create or replace function public.mis_ranking_filas(p_fecha date)
returns table (employee_id bigint, nombre text, puntos int, puesto int)
language sql stable security definer set search_path = public as $$
  select t.employee_id, t.nombre, t.puntos, t.puesto from public.mis_top_filas(p_fecha) t
$$;
-- Cuántos logros ganó cada una (Edgar, 3/12: el total junto a cada nombre del Top maid). Los logros son de logros.sql, que
-- se instala después: mientras su tabla no exista, null (la tablet no muestra el total)
create or replace function public.mis_ranking_logros(p_emp bigint) returns int
language plpgsql stable security definer set search_path = public as $$
begin
  return (select count(*)::int from public.log_ganados g where g.employee_id = p_emp);
exception when undefined_table then return null;
end $$;
-- Para la tablet: «yo» marca a quien pregunta. Con las 5 partes (Edgar, 14/12): las mesas y el ticket del mes, el nivel, los
-- tokens ganados en el mes, lo que suma cada parte («partes») y el puntaje; «mezcla»: el puesto va por el puntaje (desde diciembre).
-- «id»: para abrir su portada al tocar su nombre (21/12)
create or replace function public.mis_ranking(p_fecha date, p_emp bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('puesto', r.puesto, 'id', r.employee_id, 'nombre', r.nombre, 'puntos', r.puntos, 'yo', r.employee_id = p_emp,
                                               'estrellas', r.estrellas, 'logros', r.logros,
                                               'corona', public.mis_mejora_ok(r.employee_id, p_fecha, 'corona', r.nivel),
                                               'insignias', coalesce((select jsonb_agg(distinct c.datos ->> 'insignia') from public.com_compras c
                                                                      where c.employee_id = r.employee_id and c.efecto = 'insignia'), '[]'::jsonb),
                                               'mesas', r.mesas, 'ticket', r.ticket, 'nivel', r.nivel, 'tokens', r.tokens,
                                               'partes', r.partes, 'puntaje', r.puntaje, 'mezcla', r.mezcla)
                            order by r.puesto, r.nombre), '[]'::jsonb)
  from public.mis_top_filas(p_fecha) r
$$;

-- Premio del Top maid (Edgar, 24/11): al empezar un mes, las 3 primeras del mes anterior ganan puntos extra para la tienda
-- (+20, +6 y +3; se cambian en pos_kv 'misiones' → premios_top). Desde el 14/12 (Edgar: «quedar en top maid del mes da 20
-- tokens + 1 item aleatorio + 1 pack aleatorio»), la 1.ª además se lleva 1 potenciador y 1 pack al azar, por rareza como
-- en los packs (drp_premio_top, en drops.sql), a su mochila: nunca se pierden. Quedan en mis_top_premios.datos. Se reparte una sola vez, la primera vez que una tablet
-- revisa las misiones en el mes nuevo. Con empate, cada una gana el premio de su puesto y la siguiente, el del puesto
-- siguiente (mis_ranking_filas: 1, 2, 2, 3). Queda como historia del Top maid.
create table if not exists public.mis_top_premios (
  id          bigserial primary key,
  mes         date not null,
  employee_id bigint not null references public.employees(id) on delete cascade,
  puesto      int not null,
  puntos      int not null,
  nombre      text not null,
  at          timestamptz not null default now(),
  visto       boolean not null default false,
  unique (mes, employee_id));
alter table public.mis_top_premios enable row level security;
alter table public.mis_top_premios add column if not exists datos jsonb not null default '{}'::jsonb;   -- (14/12) el potenciador y el pack de la 1.ª

-- El mes tiene que estar contado completo antes de repartir (auditoría 25/11, s2): mientras siga abierta una caja de ese mes
-- (su cierre todavía no midió las misiones del último día) no se reparte; las misiones del cierre que quedaron pendientes
-- de ese mes se revisan aquí primero, y si alguna no se pudo revisar, el premio espera a la próxima vez.
create or replace function public.mis_top_revisar(p_fecha date) returns void
language plpgsql security definer set search_path = public as $$
declare v_mes date := (date_trunc('month', p_fecha) - interval '1 month')::date; v_fin date := date_trunc('month', p_fecha)::date;
  premios jsonb := public.mis_ajustes() -> 'premios_top'; pend record; espera text; t record;
begin
  if exists (select 1 from public.pos_kv where key = 'top_maid' and (value ->> 'mes')::date >= v_mes) then return; end if;
  if exists (select 1 from public.pos_sessions s where s.status = 'abierta' and s.opened_at < public.mis_turno_ini(v_fin)) then return; end if;
  perform pg_advisory_xact_lock(hashtext('mis_top_revisar'));
  if exists (select 1 from public.pos_kv where key = 'top_maid' and (value ->> 'mes')::date >= v_mes) then return; end if;
  -- (sin esperar candados: si otra tablet está revisando a esa maid, queda pendiente y se reparte en la próxima vuelta)
  espera := current_setting('ichiraku.mis_sin_espera', true);
  perform set_config('ichiraku.mis_sin_espera', '1', true);
  for pend in select p.employee_id, p.fecha from public.mis_pendientes p where p.fecha >= v_mes and p.fecha < v_fin order by p.fecha, p.employee_id loop
    begin
      if public.mis_revisar(pend.employee_id, pend.fecha, true) >= 0 then
        delete from public.mis_pendientes where employee_id = pend.employee_id and fecha = pend.fecha;
      end if;
    exception when others then null;
    end;
  end loop;
  perform set_config('ichiraku.mis_sin_espera', coalesce(espera, ''), true);
  if exists (select 1 from public.mis_pendientes where fecha >= v_mes and fecha < v_fin) then return; end if;
  with ins as (
    insert into public.mis_top_premios (mes, employee_id, puesto, puntos, nombre)
    select v_mes, r.employee_id, r.puesto, (premios ->> (r.puesto - 1))::int, r.nombre
    from public.mis_ranking_filas(v_mes) r
    where r.puesto <= 3 and coalesce((premios ->> (r.puesto - 1))::int, 0) > 0
    on conflict (mes, employee_id) do nothing
    returning id, employee_id, puntos)
  insert into public.mis_puntos (employee_id, delta, motivo, ref_id) select employee_id, puntos, 'top_maid', id from ins;
  -- (Edgar, 14/12) la 1.ª (con empate, cada una de las primeras) también se lleva 1 potenciador y 1 pack al azar a su mochila
  if to_regprocedure('public.drp_premio_top(bigint, bigint)') is not null then
    for t in select p.id, p.employee_id from public.mis_top_premios p where p.mes = v_mes and p.puesto = 1 and p.datos = '{}'::jsonb order by p.id loop
      update public.mis_top_premios set datos = coalesce(public.drp_premio_top(t.employee_id, t.id), '{}'::jsonb) where id = t.id;
    end loop;
  end if;
  insert into public.pos_kv (key, value) values ('top_maid', jsonb_build_object('mes', v_mes))
  on conflict (key) do update set value = excluded.value, updated_at = now();
end $$;

-- La ganadora ya vio su premio (la tablet se lo celebra una sola vez)
create or replace function public.mis_top_visto(p_emp bigint, p_pin text, p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.pos_auth(p_emp, p_pin);
  update public.mis_top_premios set visto = true where id = p_id and employee_id = p_emp;
end $$;

-- ---------------------------------------------------------------- Economía de la expendedora (Edgar, 25/11)
-- Doc «Economía de puntos y estrellas de las maids». Lo que eligió Edgar:
--  · Cada premio cuesta en tokens su precio en la carta entre «punto_usd» (Edgar, 10/12: 1 token = $0,25 de carta; el 9/12,
--    $0,30, y antes, medio dólar), mínimo 3.
--  · Tope del mes: $60 en insumos (costo de la receta). Al llegar, la máquina «se recarga» y vuelve el día 1.
--  · Los puntos no vencen.
-- Y además: 2 premios al día por maid, 1 premio grande (25 tokens o más: $6,25 de carta) por semana, y la máquina con ventanas fijas,
-- 3 que rotan cada lunes (5 unidades por semana para todas) y 1 premium que cambia cada 2 semanas y se abre con el
-- nivel 2 de estrellas. Todo se cambia en pos_kv 'misiones' (gestion_misiones_ajustes).
alter table public.tienda_items add column if not exists ventana text not null default 'fija';
alter table public.tienda_items add column if not exists por_semana int;
do $$
begin
  alter table public.tienda_items drop constraint if exists tienda_items_ventana_check;
  alter table public.tienda_items add constraint tienda_items_ventana_check check (ventana in ('fija', 'rota', 'premium'));
end $$;
alter table public.tienda_canjes add column if not exists costo numeric(10,2) not null default 0;
alter table public.tienda_canjes add column if not exists regalo boolean not null default false;

-- Precio de un plato (y tamaño) en la carta
create or replace function public.tienda_precio_carta(p_dish bigint, p_variant text) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select (e.x ->> 'price')::numeric from public.dishes d
       cross join lateral jsonb_array_elements(case when jsonb_typeof(d.variants) = 'array' then d.variants else '[]'::jsonb end) e(x)
      where d.id = p_dish and coalesce(p_variant, '') <> '' and e.x ->> 'label' = p_variant limit 1),
    (select d.price from public.dishes d where d.id = p_dish))
$$;
-- Tokens de un premio: su precio en la carta entre «punto_usd» ($0,25), redondeado, mínimo 3. Los que no son de la carta,
-- los que se anotaron.
-- (dentro de mis_estado se calcula una vez por premio: mis_memo)
create or replace function public.tienda_puntos(p_item bigint) returns int
language plpgsql stable security definer set search_path = public as $$
declare m jsonb := public.mis_memo('puntos|' || p_item); v int;
begin
  if m is not null then return (m #>> '{}')::int; end if;
  select case when t.dish_id is not null and coalesce(public.tienda_precio_carta(t.dish_id, t.variant), 0) > 0
              then greatest(3, round(public.tienda_precio_carta(t.dish_id, t.variant)
                                     / greatest(coalesce((public.mis_ajustes() ->> 'punto_usd')::numeric, 0.25), 0.01))::int)
              else t.puntos end into v
  from public.tienda_items t where t.id = p_item;
  perform public.mis_memo_poner('puntos|' || p_item, to_jsonb(v));
  return v;
end $$;
-- Lo que le cuesta a Ichiraku en insumos: la receta; sin receta, la meta de insumos de Gestión (35 %) sobre el precio
-- (dentro de mis_estado se calcula una vez por premio: mis_memo)
create or replace function public.tienda_costo(p_item bigint) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare m jsonb := public.mis_memo('costo|' || p_item); v numeric;
begin
  if m is not null then return (m #>> '{}')::numeric; end if;
  select round(coalesce(public.kpi_costo_unidad(t.dish_id, t.variant),
                        coalesce((select g.meta_insumos_pct from public.gestion_settings g limit 1), 35) / 100.0
                          * coalesce(public.tienda_precio_carta(t.dish_id, t.variant), 0)), 2) into v
  from public.tienda_items t where t.id = p_item;
  perform public.mis_memo_poner('costo|' || p_item, to_jsonb(v));
  return v;
end $$;
-- La semana va de lunes a domingo; la ventana premium cambia cada 2 semanas (desde el lunes 5 de enero de 2026)
create or replace function public.tienda_lunes(p_fecha date) returns date language sql immutable set search_path = public as $$
  select (p_fecha - (extract(isodow from p_fecha)::int - 1))::date $$;
create or replace function public.tienda_quincena(p_fecha date) returns date language sql immutable set search_path = public as $$
  select (date '2026-01-05' + ((public.tienda_lunes(p_fecha) - date '2026-01-05') / 14) * 14)::date $$;
-- Las que rotan, en el orden de esa semana (n = 1, 2, 3…). Prefieren las que le cuestan poco al local por punto
-- (tienda_costo / puntos; auditoría 25/11, e5): salen al azar de las («rota_ventanas» + 4) más baratas por punto, así cada
-- semana igual cambian; las más caras por punto van al final y solo salen si no hay otras. Con «+ 4» entran al sorteo los
-- 7 premios que rotan (antes «+ 2»: Bubble Tea y Limonada rosa nunca salían; auditoría 30/11, E14). La regla nueva empieza el
-- lunes 7/12/2026 (Edgar, 2/12): la semana del 30/11 conserva su vitrina, para que nada cambie a mitad de semana.
-- (dentro de mis_estado se calcula una vez por semana pedida: mis_memo)
create or replace function public.tienda_rota_orden(p_fecha date)
returns table (item_id bigint, n bigint)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare m jsonb := public.mis_memo('rota|' || p_fecha);
begin
  if m is null then
    select coalesce(jsonb_agg(jsonb_build_object('item_id', z.id, 'n', z.orden)), '[]'::jsonb) into m from (
      with r as (select t.id, public.tienda_costo(t.id) / greatest(public.tienda_puntos(t.id), 1) as cpp
                 from public.tienda_items t where t.activo and t.ventana = 'rota'),
      b as (select r.id, row_number() over (order by r.cpp, r.id) as barata from r)
      select b.id, row_number() over (order by b.barata > greatest(0, coalesce((public.mis_ajustes() ->> 'rota_ventanas')::int, 3))
                                                             + case when public.tienda_lunes(p_fecha) < date '2026-12-07' then 2 else 4 end,
                                               md5(public.tienda_lunes(p_fecha)::text || '#' || b.id::text)) as orden
      from b) z;
    perform public.mis_memo_poner('rota|' || p_fecha, m);
  end if;
  return query select x.item_id, x.n from jsonb_to_recordset(m) as x(item_id bigint, n bigint);
end $$;
-- Lo que hay en la máquina esa semana: todas las fijas, 3 de las que rotan y 1 premium. La elección es la misma para
-- todas durante la semana (sale de la fecha, no de quién mira)
create or replace function public.tienda_vitrina(p_fecha date)
returns table (item_id bigint, ventana text)
language sql stable security definer set search_path = public as $$
  select t.id, t.ventana from public.tienda_items t where t.activo and t.ventana = 'fija'
  union all
  select o.item_id, 'rota' from public.tienda_rota_orden(p_fecha) o
  where o.n <= greatest(0, coalesce((public.mis_ajustes() ->> 'rota_ventanas')::int, 3))
  union all
  (select t.id, t.ventana from public.tienda_items t where t.activo and t.ventana = 'premium'
   order by md5(public.tienda_quincena(p_fecha)::text || '#' || t.id::text) limit 1)
$$;
-- La ventana extra (mejora de nivel 2 de estrellas, Edgar 25/11): la que sigue a las que rotan esa semana
create or replace function public.tienda_vitrina_extra(p_fecha date) returns bigint
language sql stable security definer set search_path = public as $$
  select o.item_id from public.tienda_rota_orden(p_fecha) o
  where o.n = greatest(0, coalesce((public.mis_ajustes() ->> 'rota_ventanas')::int, 3)) + 1
$$;
-- La comida de hoy en la expendedora (drops, Edgar 9/12: 4 filas con 3 ofertas por día, iguales para todas): 3 de los
-- premios de la semana (tienda_vitrina y la ventana extra), sorteados con la fecha; de los que se abren con un nivel de
-- estrellas (el premium y la ventana extra) sale uno como mucho. «tienda_por_dia» en los ajustes: 3; 0 = toda la semana.
create or replace function public.tienda_hoy(p_fecha date)
returns table (item_id bigint, ventana text, extra boolean)
language sql stable security definer set search_path = public as $$
  with v as (select x.item_id, x.ventana, false as extra from public.tienda_vitrina(p_fecha) x
             union all
             select e.id, 'rota', true from (select public.tienda_vitrina_extra(p_fecha) as id) e
             where e.id is not null and public.mis_mejora('ventana') is not null),
       n as (select coalesce((public.mis_ajustes() ->> 'tienda_por_dia')::int, 3) as k),
       r as (select v.item_id, v.ventana, v.extra, md5(p_fecha::text || '#' || v.item_id::text) as o,
                    row_number() over (partition by (v.ventana = 'premium' or v.extra) order by md5(p_fecha::text || '#' || v.item_id::text)) as rp
             from v)
  select r.item_id, r.ventana, r.extra from r, n
  where n.k <= 0
     or r.item_id in (select r2.item_id from r r2 where not ((r2.ventana = 'premium' or r2.extra) and r2.rp > 1)
                      order by r2.o limit greatest((select k from n), 0))
$$;
-- Unidades que quedan esta semana de un premio que rota. Desde el 16/12 (Edgar: sin límites de compra) ya no se acaban:
-- siempre null (la tablet no muestra «Quedan»). Queda para quien la llama.
create or replace function public.tienda_quedan(p_item bigint, p_fecha date) returns int
language sql stable security definer set search_path = public as $$
  select null::int
$$;
-- Lo que llevan gastado todas en el mes (insumos de los premios que salieron)
create or replace function public.tienda_gasto_mes(p_fecha date) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(c.costo), 0) from public.tienda_canjes c
  where c.estado <> 'rechazado' and c.at >= public.mis_turno_ini(date_trunc('month', p_fecha)::date)
    and c.at < public.mis_turno_ini((date_trunc('month', p_fecha) + interval '1 month')::date)
$$;
-- Cómo va una maid con los topes de la máquina
create or replace function public.tienda_limites(p_emp bigint, p_fecha date) returns jsonb
language sql stable security definer set search_path = public as $$
  with aj as (select public.mis_ajustes() a),
  c as (select * from public.tienda_canjes where employee_id = p_emp and estado <> 'rechazado')
  select jsonb_build_object(
    'canjes_hoy', (select count(*) from c where public.pos_dia_turno(c.at) = p_fecha),   -- el día de turno (P5)
    -- Mejora de nivel (Edgar, 25/11): desde el nivel 4 de estrellas (y 30 días trabajados), un premio más al día
    'canjes_dia', (select coalesce((a ->> 'canjes_dia')::int, 10) from aj)
                  + case when public.mis_mejora_ok(p_emp, p_fecha, 'canje') then 1 else 0 end,
    'grande_puntos', (select coalesce((a ->> 'grande_puntos')::int, 15) from aj),
    'grande_semana', (select count(*) from c where not c.regalo
                        and coalesce(public.tienda_puntos(c.item_id), c.puntos) >= (select coalesce((a ->> 'grande_puntos')::int, 15) from aj)
                        and public.pos_dia_turno(c.at) between public.tienda_lunes(p_fecha) and public.tienda_lunes(p_fecha) + 6),
    'grandes_semana', (select coalesce((a ->> 'grandes_semana')::int, 1) from aj),
    'gasto_mes', public.tienda_gasto_mes(p_fecha),
    'tope_mes', (select nullif(coalesce((a ->> 'tope_mes_usd')::numeric, 0), 0) from aj),
    -- Nivel 4 de estrellas y 30 días trabajados (mejora «gratis»): un premio gratis, una sola vez
    'regalo', public.mis_mejora_ok(p_emp, p_fecha, 'gratis')
              and not exists (select 1 from public.tienda_canjes x where x.employee_id = p_emp and x.regalo and x.estado <> 'rechazado'))
$$;
-- Por qué un premio no se puede pedir ahora (sin contar los puntos): null si se puede
create or replace function public.tienda_bloqueo(p_item bigint, p_fecha date, p_lim jsonb, p_est jsonb) returns text
language sql stable security definer set search_path = public as $$
  select case
    when (p_lim ->> 'tope_mes') is not null and (p_lim ->> 'gasto_mes')::numeric + public.tienda_costo(t.id) > (p_lim ->> 'tope_mes')::numeric then 'recarga'
    -- (Edgar, 16/12) el tope del día es escondido (10) y ya no hay «1 grande por semana» ni unidades por semana
    when (p_lim ->> 'canjes_hoy')::int >= (p_lim ->> 'canjes_dia')::int then 'hoy'
    when t.ventana = 'premium' and coalesce((p_est ->> 'nivel')::int, 0) < coalesce((public.mis_ajustes() ->> 'premium_nivel')::int, 2) then 'nivel'
    when t.id = public.tienda_vitrina_extra(p_fecha) and coalesce((p_est ->> 'nivel')::int, 0) < coalesce(public.mis_mejora('ventana'), 99) then 'nivel'
  end
  from public.tienda_items t where t.id = p_item
$$;

-- ---------------------------------------------------------------- Comodines: lo que hacen (Edgar, 25/11)
-- Reglas (pos_kv 'misiones' → comodines): 2 activos a la vez, 3 comprados por semana, los que duplican se suman
-- (×2 y ×2 = ×4), pero una misión nunca vale más de ×3 (com_efecto; auditoría 30/11, E10), y el Regalo y el Duelo, uno
-- por semana cada uno. El mismo comodín no se tiene dos veces activo.
-- Una sola moneda (6/12): el Monedero de fichas (fichas3) y el Pase de arcade (tope5) ya no están en la máquina.
-- Los que se usan al comprarlos (fichas, regalo, premio sorpresa, insignia, ficha de cambio) y el Reloj de arena, que
-- solo guarda la racha, no ocupan lugar entre los activos.
create or replace function public.mis_nivel(p_emp bigint, p_fecha date) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((public.mis_estrellas(p_emp, p_fecha) ->> 'nivel')::int, 0) $$;
create or replace function public.com_listo(p_efecto text) returns boolean language sql immutable set search_path = public as $$
  select p_efecto in ('x2_todo', 'x2_hoy', 'x3_proxima', 'x2_dificil', 'x2_finde', 'mas1_mision', 'hora_feliz', 'extra_facil', 'extra_dificil',
                      'doble_media', 'sorpresa', 'cambio', 'mapa', 'reloj', 'trebol', 'ficha_dorada', 'carta', 'bandera',
                      'regalo', 'duelo', 'cupon', 'premio_sorpresa', 'insignia',
                      'drp_suerte', 'drp_bolsillo', 'drp_olfato', 'drp_trebol',
                      'bt_mazo', 'bt_calc', 'bt_miso', 'bt_dango', 'bt_imo', 'bt_hokage', 'bt_bento', 'bt_linterna', 'bt_cliente',
                      'bt_par', 'bt_trio', 'bt_doble_par', 'bt_full', 'bt_cuatro', 'bt_familia', 'bt_hielera', 'bt_valramero',
                      'bt_rey', 'bt_num2', 'bt_num3', 'bt_sol', 'bt_luna', 'bt_lentes', 'bt_despertador',
                      'bt_reloj', 'bt_tarjeta', 'bt_tarjeta_oro', 'bt_ensayo', 'bt_mochi', 'bt_galletas', 'bt_neko', 'bt_jarra',
                      'bt_gallina', 'bt_guantelete', 'bt_dado_pan', 'bt_d20', 'bt_guantes', 'bt_membresia',
                      'bt_gourmet', 'bt_manopla', 'bt_manopla_ultra', 'bt_extintor', 'bt_gato_negro', 'bt_bolso_dim', 'bt_espejo_der',
                      'bt_espejo_izq', 'bt_jugo', 'bt_libro_magia', 'bt_moneda') $$;
-- Los objetos de botín por mesa (Edgar, 10/12): el Gato y los 9 nuevos
create or replace function public.com_de_botin(p_efecto text) returns boolean language sql immutable set search_path = public as $$
  select p_efecto = 'drp_suerte' or p_efecto like 'bt\_%' $$;
create or replace function public.com_instantaneo(p_efecto text) returns boolean language sql immutable set search_path = public as $$
  select p_efecto in ('fichas3', 'regalo', 'premio_sorpresa', 'insignia', 'cambio', 'reloj') $$;
-- duelo_hasta: hasta qué hora (de 0 a 24, hora de Venezuela) se puede comprar el Control de consola (auditoría 25/11, s5)
-- (dentro de mis_estado se calcula una vez y se guarda en ichiraku.com_reg: antes ~180 veces por llamada; prueba de carga, 12/12)
create or replace function public.com_reglas() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare memo boolean := coalesce(current_setting('ichiraku.mis_cache', true), '') = '1'; v jsonb;
begin
  if memo and coalesce(current_setting('ichiraku.com_reg', true), '') <> '' then return current_setting('ichiraku.com_reg')::jsonb; end if;
  -- (Edgar, 16/12: «sin límite, de ningún tipo de compra… 10 diario, pero sin decirlo en ningún momento») «dia»: el tope
  -- escondido de potenciadores comprados por día; «semana» y «uno_semana» ya no se usan (quedan para los ajustes guardados)
  v := '{"activos": 1, "activos_max": 3, "bolso_precios": [20, 40], "semana": 3, "suman": true, "uno_semana": [22, 23], "vitrina": 3, "duelo_hasta": 18,
         "desbloqueo": true, "desbloquea_primera": 1, "desbloquea_cada": 1, "dia": 10}'::jsonb
       || coalesce(public.mis_ajustes() -> 'comodines', '{}'::jsonb);
  if memo then perform set_config('ichiraku.com_reg', v::text, true); end if;
  return v;
end $$;
-- La hora límite del Control de consola (si en los ajustes no es un número de 0 a 24, la de siempre: 6 p. m.)
create or replace function public.com_duelo_hasta() returns int
language sql stable security definer set search_path = public as $$
  select case when h ~ '^\d{1,2}$' then case when h::int <= 24 then h::int else 18 end else 18 end
  from (select public.com_reglas() ->> 'duelo_hasta' as h) z $$;
-- El sorteo de la máquina: los objetos del día («vitrina» en los ajustes: 3; 0 = todos). Edgar, 14/12: distintos para cada
-- maid (del 9/12 al 14/12 fueron los mismos para todas): salen de su semilla (drp_semilla: la fecha, su id y la vuelta de
-- «Cambiar»): todos menos uno de nivel 0, que puede comprar cualquiera, y uno de nivel 1 o más, con candado para quien no
-- llega (así no sale casi todo con candado; auditoría 30/11, E11). No cambia en el día, salvo cuando ella «Cambia» la
-- máquina. p_nivel ya no cambia el sorteo (queda para no tocar a quien la llama). (La de antes, sin el nivel, se borra
-- al final del archivo, cuando ya nadie la llama.)
-- Depende solo del día, de la maid y de su vuelta (el catálogo y las reglas no cambian dentro de una llamada): dentro de
-- mis_estado se calcula una vez (mis_memo); antes se recalculaba por cada objeto del catálogo, unas 40 veces por llamada
-- (prueba de carga, 12/12)
create or replace function public.com_sorteo(p_emp bigint, p_fecha date, p_nivel int) returns int[]
language plpgsql stable security definer set search_path = public as $$
declare clave text := 'sorteo|' || p_fecha || '|' || coalesce(p_emp::text, ''); m jsonb := public.mis_memo(clave); ids int[]; sem text := p_fecha::text;
  tier text;
begin
  if m is not null then return array(select x::int from jsonb_array_elements_text(m) with ordinality t(x, n) order by n); end if;
  -- (drops.sql se instala después de este archivo: sin ella, la máquina del día)
  if to_regprocedure('public.drp_semilla(bigint,date)') is not null then sem := public.drp_semilla(p_emp, p_fecha); end if;
  -- Edgar, 10/12: 1 de botín, 1 base y 1 que se desbloquea (con «vitrina» más grande, los que sobran son base)
  -- Parte 9 (Edgar, 13/12): el de botín sale por rareza: cada día uno común o poco común (el común, el doble de seguido);
  -- 1 de cada 5 días, uno raro; 1 de cada 20 días, el legendario. Si no hay ninguno de esa rareza, uno común o poco común.
  tier := case when ('x' || substr(md5(sem || '#botin'), 1, 7))::bit(28)::int % 100 < 5 then 'leg'
               when ('x' || substr(md5(sem || '#botin'), 1, 7))::bit(28)::int % 100 < 25 then 'raro' else 'comun' end;
  if tier <> 'comun' and not exists (select 1 from public.com_catalogo k where k.nivel is not null and public.com_listo(k.efecto)
                                       and public.com_de_botin(k.efecto) and k.rareza = tier) then tier := 'comun'; end if;
  with k as (select k.id, k.nivel, k.rareza, public.com_de_botin(k.efecto) as botin, md5(sem || ':objeto:' || k.id::text) o
             from public.com_catalogo k where k.nivel is not null and public.com_listo(k.efecto)),
       n as (select greatest(coalesce((public.com_reglas() ->> 'vitrina')::int, 3), 0) as v)
  select coalesce(array_agg(x.id order by x.p, x.o), '{}') into ids from (
    (select k.id, k.o, 0 as p from k where k.botin and case when tier = 'comun' then k.rareza in ('comun', 'poco') else k.rareza = tier end
     order by -ln((('x' || substr(k.o, 1, 7))::bit(28)::int + 1)::numeric / 268435457) / case k.rareza when 'comun' then 2 else 1 end, k.o
     limit least((select v from n), 1))
    union all
    (select k.id, k.o, 1 as p from k where k.nivel = 0 and not k.botin order by k.o limit greatest((select v from n) - 2, 0))
    union all
    (select k.id, k.o, 2 as p from k where k.nivel >= 1 and not k.botin order by k.o limit case when (select v from n) >= 2 then 1 else 0 end)) x;
  perform public.mis_memo_poner(clave, to_jsonb(ids));
  return ids;
end $$;

-- ---------------------------------------------------------------- Objetos que se desbloquean cocinando (Edgar, 9/12)
-- Los de nivel 0 (los base) son de todas desde el inicio. Los demás se desbloquean con cada receta nueva del libro que le
-- sale bien a la maid (repetir una receta no cuenta; un plato quemado tampoco): cada una da 1 («desbloquea_primera» la
-- primera, «desbloquea_cada» las siguientes; Edgar, 10/12: la 1.ª también da 1, así cada una de las 16 recetas desbloquea uno). El orden sigue el nivel de la lista y después su orden. Con el
-- desbloqueo, el nivel de estrellas ya no pone candado a los objetos (Edgar: «solo cuenta cocinar»). Vale solo con los drops
-- encendidos (sin drops nadie puede cocinar): apagados, vuelve el candado de nivel de antes.
create or replace function public.com_desbloqueo_activo() returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce((public.com_reglas() ->> 'desbloqueo')::boolean, true) or to_regprocedure('public.drp_ajustes()') is null then return false; end if;
  return coalesce((public.drp_ajustes() ->> 'activo')::boolean, false);
end $$;
-- ¿Lo tiene desbloqueado? (los base, sí)
create or replace function public.com_libre(p_emp bigint, p_comodin int) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select coalesce(k.nivel, 0) <= 0 from public.com_catalogo k where k.id = p_comodin), true)
      or exists (select 1 from public.com_desbloqueos d where d.employee_id = p_emp and d.comodin_id = p_comodin) $$;
-- Su fila: los que le faltan desbloquear, en orden (pos 1 = el próximo)
create or replace function public.com_fila_desbloqueo(p_emp bigint) returns table (comodin_id int, pos int)
language sql stable security definer set search_path = public as $$
  select k.id, (row_number() over (order by k.nivel, k.orden, k.id))::int
  from public.com_catalogo k
  where k.nivel > 0 and public.com_listo(k.efecto)
    and not exists (select 1 from public.com_desbloqueos d where d.employee_id = p_emp and d.comodin_id = k.id) $$;
-- Cuántas recetas nuevas le faltan para desbloquearlo (null: ya lo tiene o no va en la máquina)
create or replace function public.com_falta(p_emp bigint, p_comodin int) returns int
language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from public.com_desbloqueos d where d.employee_id = p_emp) then ceil(f.pos::numeric / z.cada)::int
              when f.pos <= z.prim then 1
              else 1 + ceil((f.pos - z.prim)::numeric / z.cada)::int end
  from public.com_fila_desbloqueo(p_emp) f,
       (select greatest(coalesce((r ->> 'desbloquea_primera')::int, 1), 1) as prim, greatest(coalesce((r ->> 'desbloquea_cada')::int, 1), 1) as cada
        from (select public.com_reglas() as r) y) z
  where f.comodin_id = p_comodin and not public.com_libre(p_emp, p_comodin) $$;
-- Lo que desbloquea su próxima receta nueva (en orden)
create or replace function public.com_proximos(p_emp bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'nombre', k.nombre, 'icono', k.icono, 'texto', k.texto) order by f.pos), '[]'::jsonb)
  from public.com_fila_desbloqueo(p_emp) f join public.com_catalogo k on k.id = f.comodin_id
  where f.pos <= (select case when exists (select 1 from public.com_desbloqueos d where d.employee_id = p_emp)
                              then greatest(coalesce((r ->> 'desbloquea_cada')::int, 1), 1)
                              else greatest(coalesce((r ->> 'desbloquea_primera')::int, 1), 1) end
                  from (select public.com_reglas() as r) y) $$;
-- Le salió bien una receta nueva: desbloquea lo que sigue en su fila (p_todo: todo lo que falta, al completar el libro).
-- Devuelve lo desbloqueado, para el aviso «OBJETO DESBLOQUEADO» de la tablet.
create or replace function public.com_desbloquear(p_emp bigint, p_receta text, p_todo boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare nuevos jsonb;
begin
  if not public.com_desbloqueo_activo() then return '[]'::jsonb; end if;
  if coalesce(p_todo, false) then
    select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'nombre', k.nombre, 'icono', k.icono, 'texto', k.texto) order by f.pos), '[]'::jsonb) into nuevos
    from public.com_fila_desbloqueo(p_emp) f join public.com_catalogo k on k.id = f.comodin_id;
  else
    nuevos := public.com_proximos(p_emp);
  end if;
  insert into public.com_desbloqueos (employee_id, comodin_id, receta)
  select p_emp, (x ->> 'id')::int, p_receta from jsonb_array_elements(nuevos) x
  on conflict do nothing;
  return nuevos;
end $$;

-- El bolso (drops, Edgar 9/12): reemplaza los «2 comodines activos». Empieza con «activos» espacios (1) y los demás se
-- compran en la expendedora hasta «activos_max» (3): ver com_espacios_de. Ocupan espacio los objetos que duran (puntos dobles, misiones extra, juegos, equipo y
-- los 4 de drops); los de un solo uso (Campana, Comandera, Carta del menú, Galleta y parecidos) se usan como antes, sin
-- ocupar. Solo lo que está en el bolso hace efecto: lo que la maid saca (fuera) sigue contando sus días.
-- Los de botín por mesa (bt_*) también van en el bolso desde la Parte 3 (Edgar, 12/12): ya no vencen, así que ocupan su espacio
create or replace function public.com_ocupa(p_efecto text) returns boolean language sql immutable set search_path = public as $$
  select p_efecto in ('x2_todo', 'x2_hoy', 'x2_dificil', 'x2_finde', 'mas1_mision', 'hora_feliz', 'extra_facil', 'extra_dificil',
                      'trebol', 'bandera', 'duelo', 'tope5', 'paraguas', 'te', 'drp_suerte', 'drp_bolsillo', 'drp_olfato', 'drp_trebol',
                      'bt_mazo', 'bt_calc', 'bt_miso', 'bt_dango', 'bt_imo', 'bt_hokage', 'bt_bento', 'bt_linterna', 'bt_cliente',
                      'bt_par', 'bt_trio', 'bt_doble_par', 'bt_full', 'bt_cuatro', 'bt_familia', 'bt_hielera', 'bt_valramero',
                      'bt_rey', 'bt_num2', 'bt_num3', 'bt_sol', 'bt_luna', 'bt_lentes', 'bt_despertador',
                      'bt_reloj', 'bt_tarjeta', 'bt_tarjeta_oro', 'bt_ensayo', 'bt_mochi', 'bt_galletas', 'bt_neko', 'bt_jarra',
                      'bt_gallina', 'bt_guantelete', 'bt_dado_pan', 'bt_d20', 'bt_guantes', 'bt_membresia',
                      'bt_gourmet', 'bt_manopla', 'bt_manopla_ultra', 'bt_extintor', 'bt_gato_negro', 'bt_bolso_dim', 'bt_espejo_der',
                      'bt_espejo_izq', 'bt_jugo', 'bt_libro_magia', 'bt_moneda') $$;
-- Sin fecha límite (Parte 3, Edgar 12/12): lo que va en el bolso funciona mientras esté adentro y lo que espera a usarse
-- (Campana, Omamori, Espejito, Tarjeta de sellos) se queda hasta usarlo. Se guarda este día como «hasta» (las cuentas de
-- días siguen funcionando) y la tablet dice «No vence».
create or replace function public.com_sin_fin() returns date language sql immutable set search_path = public as $$ select date '2099-12-31' $$;
create or replace function public.com_no_vence(p_efecto text) returns boolean language sql immutable set search_path = public as $$
  select (public.com_ocupa(p_efecto) and p_efecto not in ('bandera', 'duelo')) or p_efecto in ('x3_proxima', 'ficha_dorada', 'carta', 'cupon') $$;
-- Los que se pueden sacar y volver a poner (la Foto de equipo y el Control de consola duran solo ese día y son de todas:
-- guardados en la mochila se ponen, pero puestos ya no se sacan; Edgar, 16/12)
create or replace function public.com_movible(p_efecto text) returns boolean language sql immutable set search_path = public as $$
  select public.com_ocupa(p_efecto) and p_efecto not in ('bandera', 'duelo') $$;
-- «Usar» (Edgar, 14/12: «se usan desde el inventario, con un botón de usar»; «al activar se consumen y desaparecen apenas se
-- cumple el efecto»). Los de un solo uso que se venden (Campana, Omamori, Espejito, Tarjeta de sellos, Galleta, Agenda, Carta
-- del menú, Batería, Comandera, Cupcake, Cápsula y Pin): con los drops, al comprarlos esperan en la mochila (fuera) y ocupan
-- 1 espacio; com_usar los activa. Sin drops se usan al comprarlos, como antes.
create or replace function public.com_se_usa(p_efecto text) returns boolean language sql immutable set search_path = public as $$
  select not public.com_ocupa(p_efecto) and public.com_listo(p_efecto) $$;
create or replace function public.com_con_mochila() returns boolean language plpgsql stable set search_path = public as $$
begin
  return to_regprocedure('public.drp_ajustes()') is not null and coalesce((public.drp_ajustes() ->> 'activo')::boolean, false);
end $$;
-- Lo que se elige para usarlo: a quién (Cupcake y Control de consola), qué insignia (Pin) o qué misión (Comandera)
create or replace function public.com_elige(p_efecto text) returns text language sql immutable set search_path = public as $$
  select case when p_efecto in ('regalo', 'duelo') then 'companera' when p_efecto = 'insignia' then 'insignia' when p_efecto = 'cambio' then 'mision' end $$;
-- La Galleta y la Agenda se gastan cuando se cumplen todas sus misiones extra de ese día (Edgar, 14/12: «desaparecen apenas se
-- cumple el efecto»); las misiones siguen en «Hoy»
create or replace function public.com_gastar_mision(p_emp bigint, p_fecha date, p_slot int) returns void
language sql security definer set search_path = public as $$
  update public.com_compras x set usado = true, usado_at = now()
  from public.mis_personal mp
  where mp.employee_id = p_emp and mp.fecha = p_fecha and mp.slot = p_slot and x.id = mp.compra_id
    and not x.usado and x.efecto in ('sorpresa', 'doble_media')
    and not exists (select 1 from public.mis_personal o where o.employee_id = p_emp and o.fecha = p_fecha and o.compra_id = x.id
                      and not exists (select 1 from public.mis_logros l where l.employee_id = p_emp and l.fecha = p_fecha and l.nivel = o.slot)) $$;
-- Los espacios del bolso (Edgar, 9/12): empieza con 1 y cada espacio más se compra en la expendedora, hasta 3. (El nivel
-- ya no suma un espacio.) com_espacios(nivel) queda solo por compatibilidad: devuelve el de base.
create or replace function public.com_espacios(p_nivel int) returns int
language sql stable security definer set search_path = public as $$
  select greatest(coalesce((r ->> 'activos')::int, 1), 1) from (select public.com_reglas() as r) z $$;
create or replace function public.com_espacios_de(p_emp bigint) returns int
language sql stable security definer set search_path = public as $$
  select least(greatest(coalesce((r ->> 'activos_max')::int, 3), 1),
               greatest(coalesce((r ->> 'activos')::int, 1), 1)
               + (select count(*)::int from public.mis_ampliaciones m where m.employee_id = p_emp and m.tipo = 'bolso'))
  from (select public.com_reglas() as r) z $$;
-- Los que valen ese día (los de una vez, mientras no se usen), si están en el bolso
create or replace function public.com_activas(p_emp bigint, p_fecha date) returns setof public.com_compras
language sql stable security definer set search_path = public as $$
  select * from public.com_compras where employee_id = p_emp and not usado and p_fecha between desde and hasta and not fuera $$;
-- Los espacios del bolso ocupados: comprados, sin terminar y dentro (también los que empiezan después, como el Abanico)
create or replace function public.com_ocupados(p_emp bigint, p_fecha date) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.com_compras
  where employee_id = p_emp and not usado and hasta >= p_fecha and public.com_ocupa(efecto) and not fuera $$;
-- Parte 9, tanda C (Edgar, 13/12): lo que copian los espejos: lo que suma a botín o a cocina. No se copian los contadores
-- (Reloj de arena, tarjetas, Tarro, Neko cola, Jarra, Señorita mochi), el Guantelete (es para cuando va solo), la Membresía,
-- lo que tiene usos (Extintor, Máquina de jugo, Libro de magia, Moneda antimateria), el Bolso de otra dimensión ni otro espejo
create or replace function public.com_copiable(p_efecto text) returns boolean language sql immutable set search_path = public as $$
  select (public.com_de_botin(p_efecto) or p_efecto = 'drp_olfato')
     and p_efecto not in ('bt_reloj', 'bt_tarjeta', 'bt_tarjeta_oro', 'bt_galletas', 'bt_neko', 'bt_jarra', 'bt_mochi', 'bt_guantelete',
                          'bt_membresia', 'bt_extintor', 'bt_bolso_dim', 'bt_espejo_der', 'bt_espejo_izq', 'bt_jugo', 'bt_libro_magia',
                          'bt_moneda') $$;
-- Lo que hace efecto ese día, con los espejos. Los puestos van en el orden de sus espacios (desde, hasta, id: como los muestra
-- la tablet). El Espejo de mano copia al de su derecha (el siguiente) y el holográfico al de su izquierda (el anterior), si
-- ese hace efecto ese día y es copiable: el espejo vale como otro igual (su id, el efecto y el objeto del copiado; «copia» es
-- el id del copiado). Si al lado no hay nada que copiar, el espejo no hace nada. Los contadores y lo que se gasta siguen
-- mirando com_activas (los de verdad).
create or replace function public.com_efectivas(p_emp bigint, p_fecha date)
returns table (id bigint, efecto text, comodin_id int, copia bigint)
language sql stable security definer set search_path = public as $$
  with p as (select c.id, c.efecto, c.comodin_id, c.desde, c.hasta, row_number() over (order by c.desde, c.hasta, c.id) as n
             from public.com_compras c
             where c.employee_id = p_emp and not c.usado and c.hasta >= p_fecha and not c.fuera and public.com_ocupa(c.efecto))
  select a.id, coalesce(v.efecto, a.efecto), coalesce(v.comodin_id, a.comodin_id), v.id
  from public.com_activas(p_emp, p_fecha) a
  left join p pa on pa.id = a.id
  left join p v on a.efecto in ('bt_espejo_der', 'bt_espejo_izq')
                 and v.n = pa.n + case when a.efecto = 'bt_espejo_der' then 1 else -1 end
                 and p_fecha between v.desde and v.hasta and public.com_copiable(v.efecto) $$;

-- Las misiones de una maid ese día: su misión del día (Parte 8: en mis_personal, slot 1 a 3 = su dificultad; la que cambió
-- con la Comandera o eligió con la Carta del menú la reemplaza) y las de los pergaminos (slot 11 a 15). Los días de antes de
-- la Parte 8, las de su grupo (mis_dia, con la que cambió o eligió en su lugar). slot = lo que se guarda en mis_logros.nivel;
-- nivel = 0 la extra del día (antes), 1 fácil, 2 regular (antes «media»), 3 difícil.
-- Las de opiniones (en pausa, i17) no salen aunque se hayan sorteado antes de la pausa.
create or replace function public.com_misiones(p_emp bigint, p_fecha date)
returns table (slot smallint, nivel smallint, texto text, tipo text, params jsonb, puntos int, origen text)
language sql stable security definer set search_path = public as $$
  select d.nivel, d.nivel, coalesce(p.texto, d.texto), coalesce(p.tipo, d.tipo), coalesce(p.params, d.params), coalesce(p.puntos, d.puntos),
         coalesce(p.origen, 'dia')
  from public.mis_dia d
  left join public.mis_personal p on p.employee_id = p_emp and p.fecha = d.fecha and p.slot = d.nivel
  where d.fecha = p_fecha and d.grupo = public.mis_grupo(p_emp) and not public.mis_tipo_opinion(coalesce(p.tipo, d.tipo))
  union all
  select p.slot, p.nivel, p.texto, p.tipo, p.params, p.puntos, p.origen
  from public.mis_personal p
  where p.employee_id = p_emp and p.fecha = p_fecha and not public.mis_tipo_opinion(p.tipo)
    and (p.slot >= 10 or (p.slot between 1 and 3 and not exists (select 1 from public.mis_dia d where d.fecha = p_fecha)))
$$;
-- El lugar (1, 2 o 3) de su misión del día, el que cambian la Comandera y la Carta del menú; los días de antes de la Parte 8,
-- el de la media (2)
create or replace function public.mis_diaria_slot(p_emp bigint, p_fecha date) returns int
language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from public.mis_dia d where d.fecha = p_fecha) then 2
              else coalesce((select min(d.slot)::int from public.com_misiones(p_emp, p_fecha) d where d.slot between 1 and 3), 2) end $$;

-- ¿Otra maid ya ganó ese día una misión «Sé quien más vende del día»? (se da a una sola por día; P1)
create or replace function public.mis_top_ventas_dado(p_fecha date, p_emp bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.mis_logros l
                 where l.fecha = p_fecha and l.employee_id <> p_emp
                   and exists (select 1 from public.com_misiones(l.employee_id, p_fecha) d where d.slot = l.nivel and d.tipo = 'top_ventas')) $$;

-- Misiones que le pueden tocar con un comodín: activas, de su grupo y del tipo de día, que se midan solas, que no sean
-- de equipo ni rachas, y que no tenga ya ese día. El orden sale de «p_sal» (fijo: siempre las mismas para lo mismo).
create or replace function public.com_candidatas(p_emp bigint, p_fecha date, p_nivel int, p_sal text) returns setof public.mis_catalogo
language sql stable security definer set search_path = public as $$
  select x.* from public.mis_catalogo x
  where x.activa and not x.extra and x.para in ('todas', public.mis_grupo(p_emp)) and x.dias in ('todos', public.mis_tipo_dia(p_fecha))
    and public.mis_tipo_medible(x.tipo) and not public.mis_tipo_opinion(x.tipo) and x.tipo not like 'equipo\_%' and x.tipo <> 'racha'
    and public.mis_libro_ok(p_emp, x.tipo, x.params)   -- cocinar y los platos del libro, solo con páginas (Parte 8)
    and (p_nivel = 0 or x.nivel = p_nivel)
    and (not coalesce((x.params ->> 'semana')::boolean, false) or coalesce(public.mis_ajustes() ->> 'plato_semana', '') <> '')
    and (not coalesce((x.params ->> 'promo')::boolean, false) or public.mis_hay_promo(p_fecha))
    and not exists (select 1 from public.mis_dia d where d.fecha = p_fecha and d.grupo = public.mis_grupo(p_emp) and d.catalogo_id = x.id)
    and not exists (select 1 from public.mis_personal p where p.employee_id = p_emp and p.fecha = p_fecha and p.catalogo_id = x.id)
  order by md5(p_sal || '-' || x.id::text)
$$;

-- Le pone una misión propia (o la cambia, con p_reemplazar). El Pergamino sorpresa da de 1 a 5 puntos (sale de la compra);
-- la misión del día (slot 1 a 3, Parte 8), 2, 3 o 5 según la dificultad («diaria» → «puntos» en los ajustes); las de los
-- pergaminos, su nivel.
create or replace function public.com_poner_mision(p_emp bigint, p_fecha date, p_slot int, p_nivel int, p_origen text, p_compra bigint,
  p_reemplazar boolean default false, p_catalogo bigint default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k record; pts int; txt text; plato text := coalesce(public.mis_ajustes() ->> 'plato_semana', '');
begin
  if not p_reemplazar and exists (select 1 from public.mis_personal where employee_id = p_emp and fecha = p_fecha and slot = p_slot) then return null; end if;
  select x.* into k from public.com_candidatas(p_emp, p_fecha, p_nivel, p_fecha::text || '-' || p_emp::text || '-' || p_slot::text || '-' || coalesce(p_compra, 0)::text) x
  where p_catalogo is null or x.id = p_catalogo limit 1;
  if k.id is null then return null; end if;
  pts := case when p_origen = 'sorpresa' then 1 + (('x' || substr(md5(coalesce(p_compra, 0)::text || '#sorpresa'), 1, 7))::bit(28)::int % 5)
              when p_slot between 1 and 3 then coalesce((public.mis_ajustes() -> 'diaria' -> 'puntos' ->> (k.nivel - 1))::int, (array[2, 3, 5])[k.nivel])
              else k.nivel end;
  txt := public.mis_texto_dia(k.texto, k.params, p_fecha) || case when coalesce((k.params ->> 'semana')::boolean, false) then ' (' || plato || ')' else '' end;
  insert into public.mis_personal (employee_id, fecha, slot, nivel, catalogo_id, texto, tipo, params, puntos, origen, compra_id)
  values (p_emp, p_fecha, p_slot, k.nivel, k.id, txt, k.tipo,
          public.mis_params_dia(k.params, p_fecha) || case when p_origen = 'sorpresa' then '{"sorpresa": true}'::jsonb else '{}'::jsonb end, pts, p_origen, p_compra)
  on conflict (employee_id, fecha, slot) do update set nivel = excluded.nivel, catalogo_id = excluded.catalogo_id, texto = excluded.texto,
    tipo = excluded.tipo, params = excluded.params, puntos = excluded.puntos, origen = excluded.origen, compra_id = excluded.compra_id;
  return jsonb_build_object('slot', p_slot, 'nivel', k.nivel, 'texto', txt, 'puntos', pts);
end $$;

-- Las misiones de los pergaminos que valen ese día (se ponen la primera vez que la tablet pregunta)
create or replace function public.com_asignar(p_emp bigint, p_fecha date) returns void
language plpgsql security definer set search_path = public as $$
declare c record; s record;
begin
  for c in select * from public.com_activas(p_emp, p_fecha) where efecto in ('extra_facil', 'extra_dificil', 'doble_media', 'sorpresa') order by id loop
    for s in select * from (values ('extra_facil', 11, 1), ('doble_media', 12, 2), ('extra_dificil', 13, 3), ('doble_media', 14, 2), ('sorpresa', 15, 0)) v(efecto, slot, nivel)
             where v.efecto = c.efecto loop
      perform public.com_poner_mision(p_emp, p_fecha, s.slot, s.nivel, c.efecto, c.id);
    end loop;
  end loop;
end $$;

-- Cuánto multiplican los comodines activos una misión de ese nivel ese día, y cuánto suman (+1 del Lazo rosa).
-- La Campanita (×3 a la próxima) solo entra al cumplir (p_campanita); en la tablet se muestra aparte.
-- Juntas, las cartas nunca pasan de ×3 (Edgar, 1/12: la Taza más la Campana daban ×6 y una misión de 3 puntos pagaba 18).
create or replace function public.com_efecto(p_emp bigint, p_fecha date, p_nivel int, p_campanita boolean default false) returns jsonb
language sql stable security definer set search_path = public as $$
  with m as (
    select (case c.efecto when 'x2_todo' then 2 when 'x2_hoy' then 2
                          when 'x3_proxima' then case when p_campanita then 3 else 1 end
                          when 'x2_dificil' then case when p_nivel = 3 then 2 else 1 end
                          when 'x2_finde' then case when extract(isodow from p_fecha) in (6, 7) then 2 else 1 end
                          else 1 end)::numeric as x,
           case when c.efecto = 'mas1_mision' then 1 else 0 end as mas
    from public.com_activas(p_emp, p_fecha) c)
  select jsonb_build_object(
    'mult', least(3, case when coalesce((public.com_reglas() ->> 'suman')::boolean, true) then coalesce((select round(exp(sum(ln(x)))) from m), 1)
                          else coalesce((select max(x) from m), 1) end),
    'mas', coalesce((select sum(mas) from m), 0),
    'campanita', exists (select 1 from public.com_activas(p_emp, p_fecha) c where c.efecto = 'x3_proxima'))
$$;

-- Al cumplir una misión: lo que suman los comodines va aparte (motivo «comodin») y la Campanita se gasta
create or replace function public.com_premiar(p_emp bigint, p_fecha date, p_nivel int, p_base int, p_logro bigint) returns int
language plpgsql security definer set search_path = public as $$
declare e jsonb := public.com_efecto(p_emp, p_fecha, p_nivel, true); v_extra int; camp bigint;
begin
  select c.id into camp from public.com_activas(p_emp, p_fecha) c where c.efecto = 'x3_proxima' order by c.id limit 1;
  if camp is not null then
    update public.com_compras set usado = true, usado_at = now(), datos = datos || jsonb_build_object('logro', p_logro) where id = camp and not usado;
    if not found then e := public.com_efecto(p_emp, p_fecha, p_nivel, false); end if;   -- otra revisión la gastó: sin el ×3
  end if;
  v_extra := (round(p_base * (e ->> 'mult')::numeric) - p_base)::int + (e ->> 'mas')::int;
  if v_extra > 0 then
    update public.mis_logros set extra = v_extra where id = p_logro;
    insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, v_extra, 'comodin', p_logro);
  end if;
  return v_extra;
end $$;

-- Hora feliz: de 3 a 5 p. m., cada comanda suya (lo que ella anotó) de Ref 25 o más da +1, máximo 3 al día. Solo las
-- comandas cerradas después de comprar el reloj (auditoría 25/11, s7: no paga las que ya pasaron).
create or replace function public.com_hora_feliz(p_emp bigint, p_fecha date) returns void
language plpgsql security definer set search_path = public as $$
declare c record; n int; ya int;
begin
  select * into c from public.com_activas(p_emp, p_fecha) x where x.efecto = 'hora_feliz' order by x.id limit 1;
  if c.id is null then return; end if;
  if not public.mis_candado('hora_feliz', p_emp) then return; end if;
  select least(3, count(*))::int into n from public.mis_comandas(p_emp, p_fecha) m
  where m.monto >= 25 and extract(hour from m.cerrada at time zone 'America/Caracas') between 15 and 16 and m.cerrada >= c.at;
  select coalesce(sum(delta), 0)::int into ya from public.mis_puntos where employee_id = p_emp and motivo = 'hora_feliz:' || p_fecha::text;
  if n > ya then insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, n - ya, 'hora_feliz:' || p_fecha::text, c.id); end if;
end $$;

-- Foto de equipo (la bandera): si hoy el local pasa la meta del día por 10 %, cada maid que trabajó gana +1 (una vez).
-- La que espera en la mochila no cuenta: vale el día que se pone en su espacio (Edgar, 16/12).
-- Con llegar a la meta (68 % de los días) salía casi gratis (Edgar, 1/12; auditoría 30/11, E13).
create or replace function public.com_bandera(p_emp bigint, p_fecha date) returns void
language plpgsql security definer set search_path = public as $$
declare c record; m jsonb;
begin
  select * into c from public.com_compras x where x.efecto = 'bandera' and x.desde = p_fecha and not x.fuera order by x.id limit 1;
  if c.id is null or not public.mis_juega(p_emp) or not public.mis_trabajo(p_emp, p_fecha) then return; end if;
  if not public.mis_candado('bandera', p_emp) then return; end if;
  if exists (select 1 from public.mis_puntos where employee_id = p_emp and motivo = 'bandera' and ref_id = c.id) then return; end if;
  m := public.meta_dia(p_fecha);
  if (m ->> 'meta') is null or coalesce((m ->> 'vendido')::numeric, 0) < round((m ->> 'meta')::numeric * 1.10, 2) then return; end if;
  insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, 1, 'bandera', c.id);
  insert into public.com_avisos (employee_id, icono, texto)
  values (p_emp, '📸', '¡El local pasó la meta por 10 %! La Foto de equipo de ' || coalesce(public.pos_emp_name(c.employee_id), 'una compañera') || ' te dio +1 token');
end $$;

-- Control de consola (el duelo): al cerrar la caja (o al día siguiente) se compara lo que vendió cada una ese día DESDE QUE
-- SE COMPRÓ LA CARTA, lo que mandó a cocina después del reto (auditoría 25/11, s5: antes contaba todo el día y se ganaba
-- comprándola al final). Si la retada no trabajó después del reto, se devuelven los puntos.
create or replace function public.com_resolver_duelos(p_fecha date) returns void
language plpgsql security definer set search_path = public as $$
declare c record; va numeric; vb numeric; rival bigint; nom text; ini timestamptz;
begin
  -- (Edgar, 16/12) el que espera en la mochila todavía no empezó; el que se puso desde la mochila cuenta desde que se puso («inicio»)
  for c in select * from public.com_compras where efecto = 'duelo' and not usado and not fuera and desde <= p_fecha order by id for update loop
    rival := (c.datos ->> 'rival')::bigint; nom := coalesce(public.pos_emp_name(rival), 'tu compañera');
    ini := coalesce((c.datos ->> 'inicio')::timestamptz, c.at);
    select coalesce(sum(m.monto), 0) into va from public.mis_items(c.employee_id, c.desde) m where m.enviada >= ini;
    select coalesce(sum(m.monto), 0) into vb from public.mis_items(rival, c.desde) m where m.enviada >= ini;
    if not exists (select 1 from public.mis_items(rival, c.desde) m where m.enviada >= ini)
       and not exists (select 1 from public.pos_orders o where o.closed_by = rival and o.status = 'cobrada' and not coalesce(o.premio, false)
                         and o.closed_at >= ini and o.closed_at < public.mis_turno_ini(c.desde + 1)) then
      update public.com_compras set usado = true, usado_at = now(), datos = datos || jsonb_build_object('resultado', 'no_trabajo') where id = c.id;
      if c.puntos > 0 then insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (c.employee_id, c.puntos, 'comodin_devuelto', c.id); end if;
      insert into public.com_avisos (employee_id, icono, texto)
      values (c.employee_id, '🎮', nom || ' no trabajó después de tu reto: te devolvimos ' || c.puntos || ' tokens');
    else
      update public.com_compras set usado = true, usado_at = now(),
        datos = datos || jsonb_build_object('resultado', case when va > vb then 'gano' else 'perdio' end, 'ventas', va, 'ventas_rival', vb) where id = c.id;
      if va > vb then
        insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (c.employee_id, 4, 'duelo', c.id);
        insert into public.com_avisos (employee_id, icono, texto) values (c.employee_id, '🎮', '¡Ganaste el reto contra ' || nom || '! +4 tokens');
      else
        insert into public.com_avisos (employee_id, icono, texto) values (c.employee_id, '🎮', 'El reto contra ' || nom || ' fue para ella esta vez');
      end if;
    end if;
  end loop;
end $$;

-- La mochila para lo que se compra (Edgar, 13/12: «al comprar, va automáticamente al inventario»): 'libre' si le queda un
-- espacio, 'llena' si no; null sin drops (no hay mochila: lo comprado se pone como antes). Los potenciadores guardados ocupan
-- espacio en la mochila (drp_pilas).
create or replace function public.com_mochila(p_emp bigint) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if to_regprocedure('public.drp_ajustes()') is null or not coalesce((public.drp_ajustes() ->> 'activo')::boolean, false) then return null; end if;
  return case when public.drp_pilas(p_emp) < public.drp_espacios(p_emp, public.mis_nivel(p_emp, public.mis_hoy())) then 'libre' else 'llena' end;
end $$;

-- Desde cuándo corre la vuelta de la máquina que ve la maid (Edgar, 16/12): lo que compró queda «Comprado» hasta que
-- «Cambia» la máquina; sin cambios (o sin drops), desde que empezó el día. (drops.sql se instala después: plpgsql)
create or replace function public.com_vuelta_ini(p_emp bigint, p_fecha date) returns timestamptz
language plpgsql stable security definer set search_path = public as $$
begin
  if to_regclass('public.drp_cambios') is null then return '-infinity'; end if;
  return coalesce((select max(c.at) from public.drp_cambios c where c.employee_id = p_emp and c.fecha = p_fecha), '-infinity');
end $$;

-- Por qué la Foto de equipo o el Control de consola no se pueden poner hoy: el Control, pasada su hora límite (auditoría
-- 25/11, s5: con la hora del turno, pasada la medianoche sigue siendo tarde hasta que empieza el turno siguiente, P5; con 24,
-- sin hora límite); la Foto, si hoy ya hay una puesta o si el local ya pasó la meta por 10 % (saldría gratis, s7). Edgar,
-- 16/12: entonces esperan en la mochila para otro día (com_comprar) y se ponen cuando se pueda (drp_bolso_mover)
create or replace function public.com_hoy_no(p_efecto text, p_fecha date) returns text
language plpgsql stable security definer set search_path = public as $$
declare m jsonb;
begin
  if p_efecto = 'duelo' then
    if p_fecha = public.mis_hoy() and public.com_duelo_hasta() < 24
       and extract(hour from (now() at time zone 'America/Caracas') - interval '6 hours') + 6 >= public.com_duelo_hasta() then return 'tarde'; end if;
  elsif p_efecto = 'bandera' then
    if exists (select 1 from public.com_compras c where c.efecto = 'bandera' and c.desde = p_fecha and not c.fuera) then return 'bandera'; end if;
    m := public.meta_dia(p_fecha);
    if (m ->> 'meta') is not null and coalesce((m ->> 'vendido')::numeric, 0) >= round((m ->> 'meta')::numeric * 1.10, 2) then return 'meta'; end if;
  end if;
  return null;
end $$;

-- Por qué un comodín no se puede comprar ahora (sin contar los puntos): null si se puede
-- (Edgar, 16/12: «sin límite, de ningún tipo de compra… 10 diario, pero sin decirlo en ningún momento»): ya no hay 3 por
-- semana ni «uno por semana»; cada objeto de la máquina se compra una vez por vuelta («Cambiar» saca otros) y, escondido,
-- hasta 10 al día («dia» en las reglas; la tablet solo dice «vuelve mañana»)
create or replace function public.com_bloqueo(p_emp bigint, p_fecha date, p_comodin int, p_nivel int) returns text
language sql stable security definer set search_path = public as $$
  with r as (select public.com_reglas() j),
  hoy as (select c.* from public.com_compras c where c.employee_id = p_emp and not (c.datos ?| array['pack', 'top_maid', 'ficha'])
            and public.pos_dia_turno(c.at) = p_fecha)
  select case
    when k.nivel is null or not public.com_listo(k.efecto) then 'no'
    when coalesce((select (j ->> 'vitrina')::int from r), 3) > 0 and not (k.id = any (public.com_sorteo(p_emp, p_fecha, p_nivel))) then 'sorteo'
    when coalesce((select (j ->> 'vitrina')::int from r), 3) > 0
         and exists (select 1 from hoy where hoy.comodin_id = k.id and hoy.at >= public.com_vuelta_ini(p_emp, p_fecha)) then 'comprado'
    -- Con los drops: se compra si está desbloqueado (cocinando); sin drops, el candado de nivel de estrellas de antes
    when public.com_desbloqueo_activo() and not public.com_libre(p_emp, k.id) then 'receta'
    when not public.com_desbloqueo_activo() and coalesce(p_nivel, 0) < k.nivel then 'nivel'
    when (select count(*) from hoy) >= greatest(coalesce((select (j ->> 'dia')::int from r), 10), 1) then 'dia'
    -- (14/12) de los de un solo uso, uno igual a la vez en la mochila: también los que se usaban al comprarlos
    when exists (select 1 from public.com_compras c where c.employee_id = p_emp and c.comodin_id = k.id and not c.usado and c.hasta >= p_fecha
                   and (not public.com_instantaneo(k.efecto) or (c.fuera and public.com_se_usa(k.efecto)))) then 'activo'
    -- (Edgar, 14/12) los de un solo uso esperan en la mochila: sin lugar no se compran
    when public.com_se_usa(k.efecto) and public.com_mochila(p_emp) = 'llena' then 'mochila'
    -- Lo que se puede guardar va a la mochila; si está llena, a un espacio de potenciador libre (aunque tenga mesas abiertas);
    -- si tampoco hay, no se compra (Edgar, 13/12). La Foto de equipo y el Control de consola, al revés: se ponen solos en un
    -- espacio libre y, con los espacios llenos, esperan en la mochila (Edgar, 16/12: «si no hay espacio en el lugar de los
    -- potenciadores, pasa al inventario»). Sin drops, como antes: con los espacios llenos no se compran.
    when public.com_ocupa(k.efecto) and public.com_ocupados(p_emp, p_fecha) >= public.com_espacios_de(p_emp)
         and coalesce(public.com_mochila(p_emp), 'llena') = 'llena' then 'activos'
    -- La Foto de equipo y el Control de consola que hoy no se pueden poner (com_hoy_no: el Control pasada su hora límite; la
    -- Foto si hoy ya hay una o si el local ya pasó la meta por 10 %) esperan en la mochila para otro día (Edgar, 16/12); sin
    -- lugar en la mochila (o sin drops) no se compran, como antes, y se dice por qué
    when k.efecto in ('bandera', 'duelo') and coalesce(public.com_mochila(p_emp), 'llena') = 'llena' and public.com_hoy_no(k.efecto, p_fecha) is not null
      then public.com_hoy_no(k.efecto, p_fecha)
    when k.efecto = 'insignia'
         and (select count(distinct c.datos ->> 'insignia') from public.com_compras c where c.employee_id = p_emp and c.efecto = 'insignia')
             + (select count(*) from public.com_compras c where c.employee_id = p_emp and c.efecto = 'insignia' and c.fuera and not c.usado) >= 3 then 'insignias'
    -- (la Comandera que espera en la mochila se compra igual: se usa otro día)
    when k.efecto = 'cambio' and not public.com_con_mochila() and not exists (
           select 1 from public.com_misiones(p_emp, p_fecha) d
           where d.slot between 1 and 3
             and not exists (select 1 from public.mis_logros l where l.employee_id = p_emp and l.fecha = p_fecha and l.nivel = d.slot)) then 'sin_misiones'
  end
  from public.com_catalogo k where k.id = p_comodin
$$;

-- Todo lo de los comodines para la tablet
create or replace function public.com_estado(p_emp bigint, p_fecha date, p_nivel int) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'catalogo', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'nombre', k.nombre, 'texto', k.texto, 'icono', k.icono, 'efecto', k.efecto,
                    'nivel', k.nivel, 'puntos', k.puntos, 'dias', k.dias, 'rareza', k.rareza, 'bloqueo', public.com_bloqueo(p_emp, p_fecha, k.id, p_nivel),
                    'falta', public.com_falta(p_emp, k.id), 'movible', public.com_movible(k.efecto),
                    'elige', case when not (public.com_se_usa(k.efecto) and public.com_con_mochila()) then public.com_elige(k.efecto) end)
                  order by k.nivel, k.orden)
                from public.com_catalogo k where k.nivel is not null and public.com_listo(k.efecto)
                  and (coalesce((public.com_reglas() ->> 'vitrina')::int, 3) = 0 or k.id = any (public.com_sorteo(p_emp, p_fecha, p_nivel)))), '[]'::jsonb),
    'vitrina', coalesce((public.com_reglas() ->> 'vitrina')::int, 3),
    'activos', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'comodin', c.comodin_id, 'nombre', k.nombre, 'icono', k.icono, 'efecto', c.efecto,
                    'rareza', k.rareza, 'de_pack', c.datos ? 'pack',
                    'desde', c.desde, 'hasta', c.hasta, 'empieza', c.desde > p_fecha, 'dias', c.hasta - greatest(c.desde, p_fecha) + 1,
                    'sin_fin', c.hasta >= public.com_sin_fin(),
                    'ocupa', public.com_ocupa(c.efecto), 'fuera', c.fuera, 'movible', public.com_movible(c.efecto),
                    -- (14/12) los de un solo uso: si esperan en la mochila a que la maid toque «Usar», qué se elige y lo que hacen
                    'espera', c.fuera and public.com_se_usa(c.efecto), 'elige', case when c.fuera then public.com_elige(c.efecto) end, 'texto', k.texto,
                    'con', case when c.efecto = 'duelo' then public.pos_emp_name((c.datos ->> 'rival')::bigint) end)
                  order by c.desde, c.hasta, c.id)
                from public.com_compras c join public.com_catalogo k on k.id = c.comodin_id
                where c.employee_id = p_emp and not c.usado and c.hasta >= p_fecha), '[]'::jsonb),
    'reglas', public.com_reglas(),
    'semana', (select count(*) from public.com_compras c where c.employee_id = p_emp
                 and public.pos_dia_turno(c.at) between public.tienda_lunes(p_fecha) and public.tienda_lunes(p_fecha) + 6),
    'ocupados', public.com_ocupados(p_emp, p_fecha),
    'espacios', public.com_espacios_de(p_emp),
    'insignias', coalesce((select jsonb_agg(distinct c.datos ->> 'insignia') from public.com_compras c where c.employee_id = p_emp and c.efecto = 'insignia'), '[]'::jsonb),
    -- «anota»: si toma pedidos (las meseras); al Control de consola solo se reta a quien anota (s5)
    'companeras', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'nombre', public.pos_emp_name(e.id), 'anota', public.mis_grupo(e.id) = 'meseras')
                                     order by public.pos_emp_name(e.id))
                  from public.employees e where e.id <> p_emp and public.mis_juega(e.id)), '[]'::jsonb),
    'avisos', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'icono', a.icono, 'texto', a.texto) order by a.at)
                from public.com_avisos a where a.employee_id = p_emp and not a.visto), '[]'::jsonb),
    'hora_feliz', (select coalesce(sum(p.delta), 0) from public.mis_puntos p where p.employee_id = p_emp and p.motivo = 'hora_feliz:' || p_fecha::text),
    'bandera', (select jsonb_build_object('de', public.pos_emp_name(c.employee_id), 'mia', c.employee_id = p_emp,
                  'cumplida', exists (select 1 from public.mis_puntos p where p.motivo = 'bandera' and p.ref_id = c.id and p.employee_id = p_emp))
                from public.com_compras c where c.efecto = 'bandera' and c.desde = p_fecha and not c.fuera order by c.id limit 1),
    'duelos', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'reta', c.employee_id = p_emp,
                  'con', public.pos_emp_name(case when c.employee_id = p_emp then (c.datos ->> 'rival')::bigint else c.employee_id end)) order by c.id)
                from public.com_compras c where c.efecto = 'duelo' and c.desde = p_fecha and not c.usado and not c.fuera
                  and (c.employee_id = p_emp or (c.datos ->> 'rival')::bigint = p_emp)), '[]'::jsonb),
    -- la Carta del menú (Parte 8): elige su misión del día entre 3 de la misma dificultad
    'mapa', (select jsonb_build_object('compra', c.id, 'slot', z.slot,
                'actual', (select d.texto from public.com_misiones(p_emp, p_fecha) d where d.slot = z.slot),
                'hecha', exists (select 1 from public.mis_logros l where l.employee_id = p_emp and l.fecha = p_fecha and l.nivel = z.slot),
                'opciones', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'texto', o.texto
                                || case when coalesce((o.params ->> 'semana')::boolean, false) then ' (' || coalesce(public.mis_ajustes() ->> 'plato_semana', '') || ')' else '' end))
                              from (select x.* from public.com_candidatas(p_emp, p_fecha, z.slot, 'mapa-' || c.id::text) x limit 3) o), '[]'::jsonb))
             from public.com_compras c cross join (select public.mis_diaria_slot(p_emp, p_fecha) as slot) z
             where c.employee_id = p_emp and c.efecto = 'mapa' and not c.usado and not c.fuera and p_fecha between c.desde and c.hasta order by c.id limit 1))
$$;

-- Saca un premio de la máquina a cocina (Ref 0, como pedido para llevar marcado como premio) y lo deja en el cierre.
-- p_descontar: si descuenta los puntos aquí (el Premio sorpresa ya los pagó como comodín).
create or replace function public.tienda_entregar(p_emp bigint, p_pin text, p_item bigint, p_pts int, p_regalo boolean, p_nota text, p_descontar boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare it record; cid bigint; oid bigint; sess bigint; quien text; nota text;
begin
  select * into it from public.tienda_items where id = p_item;
  select id into sess from public.pos_sessions where status = 'abierta' order by id desc limit 1 for key share;
  if sess is null then raise exception 'La caja está cerrada: los premios se piden con la caja abierta'; end if;
  select name into quien from public.employees where id = p_emp;
  insert into public.tienda_canjes (employee_id, item_id, nombre, puntos, estado, resuelto_at, resuelto_por, costo, regalo, nota)
  values (p_emp, it.id, it.nombre, p_pts, 'entregado', now(), p_emp, public.tienda_costo(it.id), p_regalo, coalesce(p_nota, ''))
  returning id into cid;
  if p_descontar and p_pts > 0 then insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, -p_pts, 'canje', cid); end if;
  if it.dish_id is not null then
    nota := case when p_regalo then 'Premio gratis (nivel ' || coalesce(public.mis_mejora('gratis'), 4) || ') de '
                 when p_nota = 'Premio sorpresa' then 'Premio sorpresa de ' when p_nota = 'Vale de refresco' then 'Vale de refresco de '
                 else 'Premio de misiones de ' end || coalesce(quien, '');
    oid := public.pos_open(p_emp, p_pin, null, left('Premio: ' || coalesce(quien, ''), 40));
    perform public.pos_add(p_emp, p_pin, oid, jsonb_build_array(jsonb_build_object('dish_id', it.dish_id, 'variant', it.variant, 'qty', 1, 'notes', nota)));
    -- Ref 0, pero con lo que vale en la carta (list_price) para el cierre
    update public.pos_items set list_price = coalesce(list_price, unit_price), unit_price = 0, promo = 'Premio de misiones' where order_id = oid;
    perform public.pos_send(p_emp, p_pin, oid);
    update public.pos_orders set status = 'cobrada', premio = true, closed_by = p_emp, closed_at = now(), session_id = sess, rate = public.pos_rate()
    where id = oid;
    update public.tienda_canjes set order_id = oid where id = cid;
  end if;
  insert into public.pos_log (employee_id, action, order_id, detail)
  values (p_emp, 'canje_entregado', oid, jsonb_build_object('canje', cid, 'premio', it.nombre, 'puntos', p_pts, 'regalo', p_regalo, 'nota', coalesce(p_nota, '')));
  return jsonb_build_object('id', cid, 'nombre', it.nombre, 'order_id', oid, 'item_id', it.id, 'dish_id', it.dish_id);
end $$;

-- Premio sorpresa: uno al azar de los que hay hoy en la máquina (también la premium o la ventana extra aunque no tenga el
-- nivel), sin pasar los topes del día, de la semana y del mes
create or replace function public.tienda_sorpresa(p_emp bigint, p_pin text, p_pts int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare f date := public.mis_hoy(); lim jsonb; est jsonb; it record;
begin
  perform pg_advisory_xact_lock(hashtext('tienda'), 0);
  lim := public.tienda_limites(p_emp, f); est := public.mis_estrellas(p_emp, f);
  if (lim ->> 'canjes_hoy')::int >= (lim ->> 'canjes_dia')::int then raise exception 'Por hoy ya no hay más comida: vuelve mañana'; end if;
  select t.* into it from public.tienda_items t
  where t.id in (select v.item_id from public.tienda_vitrina(f) v union select public.tienda_vitrina_extra(f))
    and coalesce(public.tienda_bloqueo(t.id, f, lim, est), 'nivel') = 'nivel'
  order by random() limit 1;
  if it.id is null then raise exception 'Ahora la máquina no tiene premios para sorprenderte: prueba otro día'; end if;
  return public.tienda_entregar(p_emp, p_pin, it.id, p_pts, false, 'Premio sorpresa', false);
end $$;

create or replace function public.mis_estado(p_emp bigint, p_pin text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare f date := public.mis_hoy(); aj jsonb := public.mis_ajustes(); juega boolean; est jsonb; lim jsonb; niv int; cupon boolean; lg jsonb;
  dr jsonb; tq jsonb; res jsonb;
begin
  perform public.pos_auth(p_emp, p_pin);
  juega := public.mis_juega(p_emp);
  if not juega or not coalesce((aj ->> 'activo')::boolean, true) then
    return jsonb_build_object('juega', false, 'activo', coalesce((aj ->> 'activo')::boolean, true));
  end if;
  -- Sin esperar candados: si otra llamada ya está revisando a esta maid (otra tablet, o entradas repetidas con la red lenta),
  -- esta se salta la revisión y la hace la próxima (30 s). Antes hacían fila y la base las cortaba a los 8 s (sábado 5/12).
  perform set_config('ichiraku.mis_sin_espera', '1', true);
  -- Cada misión se mide una sola vez en esta llamada (ver mis_medir_seguro); se apaga al final
  perform set_config('ichiraku.mis_cache', '1', true); perform set_config('ichiraku.mis_medidas', '', true);
  perform set_config('ichiraku.mis_memo', '', true);   -- lo que no cambia en la llamada se calcula una vez (mis_memo)
  perform set_config('ichiraku.mis_aj', '', true); perform set_config('ichiraku.com_reg', '', true);   -- (mis_ajustes y com_reglas)
  -- Cada paso por su cuenta: si uno falla (una misión mal configurada, por ejemplo), la tablet igual muestra lo demás
  -- su misión del día y la de la semana (Parte 8; si mis_revisar se salta por el candado, igual las tiene)
  -- (13/12: con la base lenta, estas revisiones pasaban de 8 s y la tablet se quedaba sin panel. Ahora, si la llamada ya va
  -- lenta, las que son para adelantar se saltan, y si la base corta por tiempo en una, se sigue con el resto: la próxima
  -- vuelta las hace)
  begin perform public.mis_asignar_persona(p_emp, f); exception when query_canceled then null; when others then null; end;
  begin perform public.mis_semana_asignar(p_emp, f); exception when query_canceled then null; when others then null; end;
  if clock_timestamp() - statement_timestamp() < interval '3 seconds' then
    begin perform public.mis_pendientes_revisar(p_emp); exception when query_canceled then null; when others then null; end;   -- lo que el cierre no alcanzó
  end if;
  if clock_timestamp() - statement_timestamp() < interval '3 seconds' then
    begin perform public.drp_pendientes_revisar(p_emp); exception when query_canceled then null; when others then null; end;   -- botín que un cobro lento dejó pendiente
  end if;
  begin perform public.com_resolver_duelos(f - 1); exception when query_canceled then null; when others then null; end;   -- duelos de días anteriores
  if clock_timestamp() - statement_timestamp() < interval '4 seconds' then
    begin perform public.mis_revisar(p_emp, f, false); exception when query_canceled then null; when others then null; end;
  end if;
  if clock_timestamp() - statement_timestamp() < interval '4 seconds' then
    begin perform public.mis_top_revisar(f); exception when query_canceled then null; when others then null; end;
  end if;
  if clock_timestamp() - statement_timestamp() < interval '4 seconds' then
    begin perform public.mis_estrellas_guardar(array[p_emp]); exception when query_canceled then null; when others then null; end;   -- el nivel que se le muestra queda (P6)
  end if;
  -- Sus logros (logros.sql): se miden como mucho cada 2 minutos y van los nuevos que su tablet todavía no anunció. Si
  -- logros.sql no está instalado o algo falla, la tablet sigue igual, sin la sección
  if clock_timestamp() - statement_timestamp() < interval '5 seconds' then
    begin lg := public.log_tablet(p_emp); exception when query_canceled then lg := null; when others then lg := null; end;
  end if;
  -- Los drops (drops.sql): las cartas nuevas que su tablet todavía no anunció y los legendarios de hoy. Si drops.sql no
  -- está instalado o algo falla, la tablet sigue igual
  begin dr := public.drp_tablet(p_emp); exception when others then dr := null; end;
  -- Los cambios de ingredientes (trueques.sql, Edgar 21/12): las propuestas de hoy que le llegaron (el aviso de Mi perfil). Es
  -- una cuenta chica por índice. Sin trueques.sql (o si algo falla) no va y la tablet sigue sin el botón «Cambiar»
  begin tq := public.drp_trueques_aviso(p_emp); exception when others then tq := null; end;
  est := public.mis_estrellas(p_emp, f); niv := coalesce((est ->> 'nivel')::int, 0);
  -- Los días que lleva trabajados y los que piden los regalos de los niveles altos (el carnet le avisa cuántos faltan; E3)
  est := est || jsonb_build_object('dias', public.mis_dias_trabajados(p_emp, f), 'dias_mejoras', public.mis_mejoras_dias());
  lim := public.tienda_limites(p_emp, f);
  cupon := not coalesce((lim ->> 'regalo')::boolean, false) and exists (select 1 from public.com_activas(p_emp, f) x where x.efecto = 'cupon');
  res := jsonb_build_object(
    'juega', true, 'activo', true, 'fecha', f, 'tipo_dia', public.mis_tipo_dia(f),
    'nombre', (select name from public.employees where id = p_emp),
    'saludo_hoy', exists (select 1 from public.mis_saludos where employee_id = p_emp and fecha = f),
    -- Sus misiones (la del día, o la que cambió, y las de los pergaminos) con su avance y lo que les suman los comodines
    'misiones', coalesce((select jsonb_agg(jsonb_build_object('nivel', d.nivel, 'slot', d.slot, 'origen', d.origen, 'texto', d.texto, 'puntos', d.puntos,
                  'sorpresa', coalesce((d.params ->> 'sorpresa')::boolean, false), 'tipo', d.tipo,
                  'actual', (m ->> 'actual')::numeric, 'meta', (m ->> 'meta')::numeric, 'al_cierre', public.mis_tipo_cierre(d.tipo),
                  'equipo', d.tipo like 'equipo_%', 'extra', d.slot = 0, 'hecha', l.id is not null, 'comodin', coalesce(l.extra, 0),
                  'efecto', case when l.id is null then public.com_efecto(p_emp, f, d.nivel) end)
                  order by d.slot = 0, d.slot)
                from public.com_misiones(p_emp, f) d
                left join public.mis_logros l on l.employee_id = p_emp and l.fecha = f and l.nivel = d.slot
                cross join lateral (select public.mis_medir_seguro(p_emp, f, d.tipo, d.params) m) z), '[]'::jsonb),
    -- su misión de la semana (Parte 8)
    'semana', public.mis_semana_estado(p_emp, f),
    'grupo', public.mis_grupo(p_emp),
    'nuevos', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'nivel', coalesce(p.nivel, l.nivel), 'slot', l.nivel, 'texto', l.texto,
                  'puntos', l.puntos, 'comodin', l.extra, 'origen', p.origen) order by l.at)
                from public.mis_logros l
                left join public.mis_personal p on p.employee_id = l.employee_id and p.fecha = l.fecha and p.slot = l.nivel and l.nivel >= 10
                where l.employee_id = p_emp and not l.visto), '[]'::jsonb),
    'puntos', public.mis_saldo(p_emp),
    -- La máquina de esta semana: precio en tokens (carta ÷ $0,25; con el Cupón, 30 % menos), ventana (y la extra de nivel 2),
    -- unidades que quedan, por qué no se puede pedir y en qué nivel se abre
    'tienda', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'nombre', t.nombre, 'puntos', public.tienda_puntos(t.id),
                  'precio', case when cupon then greatest(1, round(public.tienda_puntos(t.id) * 0.7))::int else public.tienda_puntos(t.id) end,
                  'dish_id', t.dish_id, 'ventana', t.ventana, 'extra', v.extra, 'quedan', public.tienda_quedan(t.id, f),
                  'bloqueo', public.tienda_bloqueo(t.id, f, lim, est),
                  'abre', case when t.ventana = 'premium' then public.mis_mejora('premium') when v.extra then public.mis_mejora('ventana') end)
                order by case t.ventana when 'fija' then 0 when 'rota' then 1 else 2 end, v.extra, t.orden, t.nombre)
                from public.tienda_hoy(f) v
                join public.tienda_items t on t.id = v.item_id), '[]'::jsonb),
    'cupon', cupon,
    'regalo', coalesce((lim ->> 'regalo')::boolean, false),
    'canjes_hoy', (lim ->> 'canjes_hoy')::int, 'canjes_dia', (lim ->> 'canjes_dia')::int,
    'premium_nivel', coalesce((aj ->> 'premium_nivel')::int, 2),
    'mejoras', coalesce(aj -> 'mejoras', '{}'::jsonb) || jsonb_build_object('premium', public.mis_mejora('premium')),
    'estrellas', est,
    'comodines', public.com_estado(p_emp, f, niv),
    'canjes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'nombre', c.nombre, 'puntos', c.puntos, 'estado', c.estado, 'at', c.at,
                  'regalo', c.regalo, 'nota', c.nota) order by c.at desc)
                from (select * from public.tienda_canjes where employee_id = p_emp order by at desc limit 10) c), '[]'::jsonb),
    'ranking', public.mis_ranking(f, p_emp),
    'premios_top', coalesce(aj -> 'premios_top', '[20, 6, 3]'::jsonb),
    'top_regla', public.mis_top_regla(f),
    'top_premio', (select jsonb_build_object('id', t.id, 'mes', t.mes, 'puesto', t.puesto, 'puntos', t.puntos, 'datos', t.datos)
                   from public.mis_top_premios t where t.employee_id = p_emp and not t.visto order by t.mes desc limit 1),
    'campeona', (select jsonb_build_object('mes', t.mes, 'nombre', t.nombre) from public.mis_top_premios t
                 where t.mes = (date_trunc('month', f) - interval '1 month')::date and t.puesto = 1 order by t.nombre limit 1),
    'juegos', jsonb_build_object('activo', coalesce((aj ->> 'juegos')::boolean, true)),
    -- Comandas propias abiertas: con «sin_mesas», los juegos, la mochila y el libro esperan a que las termine
    'mesas_abiertas', public.mis_mesas_abiertas(p_emp), 'sin_mesas', public.mis_sin_mesas(),
    'logros', lg,
    'drops', dr,
    'trueques', tq);
  perform set_config('ichiraku.mis_cache', '', true); perform set_config('ichiraku.mis_medidas', '', true);
  perform set_config('ichiraku.mis_memo', '', true);
  perform set_config('ichiraku.mis_aj', '', true); perform set_config('ichiraku.com_reg', '', true);
  return res;
end $$;

-- La tablet avisa que ya mostró la bienvenida de hoy y las celebraciones
create or replace function public.mis_marcar(p_emp bigint, p_pin text, p_saludo boolean default false, p_logros bigint[] default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.pos_auth(p_emp, p_pin);
  if coalesce(p_saludo, false) then
    insert into public.mis_saludos (employee_id, fecha) values (p_emp, public.mis_hoy()) on conflict do nothing;
  end if;
  if p_logros is not null then
    update public.mis_logros set visto = true where employee_id = p_emp and id = any (p_logros);
  end if;
end $$;

-- ---------------------------------------------------------------- Tienda de premios
-- Compra directa (pedido de Edgar, 24/11): si le alcanzan los puntos, el premio sale a cocina en Ref 0 como un pedido
-- para llevar marcado como premio (se imprime su comanda y descuenta el inventario) y queda en el cierre de esta caja.
create or replace function public.tienda_canjear(p_emp bigint, p_pin text, p_item bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare it record; f date := public.mis_hoy(); lim jsonb; est jsonb; pts int; regalo boolean; bloqueo text; cup bigint; r jsonb; n_abre int;
begin
  perform public.pos_auth(p_emp, p_pin);
  if not public.mis_juega(p_emp) then raise exception 'La tienda es para las meseras y cajeras'; end if;
  select * into it from public.tienda_items where id = p_item and activo;
  if it.id is null then raise exception 'Ese premio ya no está en la tienda'; end if;
  if not exists (select 1 from public.tienda_hoy(f) v where v.item_id = it.id) then
    raise exception 'Ese premio no está hoy en la máquina: mañana salen otros'; end if;
  -- Primero el de sus puntos (la tienda y los comodines los gastan de a uno), después uno para todas: las unidades de la
  -- semana y el tope del mes son de todas
  perform pg_advisory_xact_lock(hashtext('puntos'), p_emp::int);
  perform pg_advisory_xact_lock(hashtext('tienda'), 0);
  est := public.mis_estrellas(p_emp, f);
  lim := public.tienda_limites(p_emp, f);
  pts := public.tienda_puntos(it.id); regalo := coalesce((lim ->> 'regalo')::boolean, false);
  bloqueo := public.tienda_bloqueo(it.id, f, lim, est);
  n_abre := case when it.ventana = 'premium' then public.mis_mejora('premium') else public.mis_mejora('ventana') end;
  if bloqueo = 'recarga' then raise exception 'La máquina se está recargando: vuelve el día 1'; end if;
  if bloqueo = 'hoy' then raise exception 'Por hoy ya no hay más comida: vuelve mañana'; end if;
  if bloqueo = 'nivel' then raise exception 'Este premio se abre con el nivel % (% de experiencia)', n_abre, (est -> 'niveles') ->> (n_abre - 1); end if;
  -- Cupón de Shibu (comodín): el próximo premio cuesta 30 % menos
  if not regalo then
    select x.id into cup from public.com_activas(p_emp, f) x where x.efecto = 'cupon' order by x.id limit 1;
    if cup is not null then pts := greatest(1, round(pts * 0.7))::int; end if;
  end if;
  if not regalo and public.mis_saldo(p_emp) < pts then
    raise exception 'Te faltan % tokens para %', pts - public.mis_saldo(p_emp), it.nombre;
  end if;
  if regalo then pts := 0; end if;
  r := public.tienda_entregar(p_emp, p_pin, it.id, pts, regalo, case when cup is not null then 'Con cupón' else '' end, true);
  if cup is not null then
    update public.com_compras set usado = true, usado_at = now(), datos = datos || jsonb_build_object('canje', r -> 'id') where id = cup;
  end if;
  return jsonb_build_object('id', r -> 'id', 'nombre', it.nombre, 'order_id', r -> 'order_id', 'puntos', public.mis_saldo(p_emp), 'regalo', regalo,
                            'pagado', pts, 'cupon', cup is not null);
end $$;
-- Antes la cajera aprobaba cada premio; ya no hace falta (la compra es directa)
drop function if exists public.tienda_pendientes(bigint, text);
drop function if exists public.tienda_resolver(bigint, text, bigint, boolean, text);

-- ---------------------------------------------------------------- Comprar un comodín (desde la máquina de la tablet)
-- p_datos: {"para": id} para el Regalo y el Duelo, {"insignia": "estrella" | "ramen" | "taiyaki"}, {"nivel": 1-3} para la
-- Ficha de cambio. Si algo falla, no se cobra nada (todo va en una sola operación).
create or replace function public.com_comprar(p_emp bigint, p_pin text, p_comodin int, p_datos jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare f date := public.mis_hoy(); k record; est jsonb; niv int; b text; cid bigint; v_desde date := f; v_hasta date := f;
  v_usado boolean := false; dat jsonb := '{}'::jsonb; otra bigint; quien text; msg text; mis jsonb; ent jsonb; dow int := extract(isodow from f)::int;
  v_datos jsonb := coalesce(p_datos, '{}'::jsonb); nv int; v_fuera boolean := false; v_espera boolean := false; v_hoy text;
begin
  perform public.pos_auth(p_emp, p_pin);
  if not public.mis_juega(p_emp) then raise exception 'Los potenciadores son para las meseras y cajeras'; end if;
  select * into k from public.com_catalogo where id = p_comodin;
  if k.id is null then raise exception 'Ese potenciador no está en la máquina'; end if;
  perform pg_advisory_xact_lock(hashtext('puntos'), p_emp::int);   -- sus puntos se gastan de a uno (tienda y comodines)
  perform pg_advisory_xact_lock(hashtext('comodines'), p_emp::int);
  if k.efecto = 'bandera' then perform pg_advisory_xact_lock(hashtext('comodines'), 0); end if;
  est := public.mis_estrellas(p_emp, f); niv := coalesce((est ->> 'nivel')::int, 0);
  b := public.com_bloqueo(p_emp, f, k.id, niv);
  if b = 'no' then raise exception 'Ese potenciador no está en la máquina'; end if;
  if b = 'sorteo' then raise exception 'Ese potenciador no te salió hoy en la máquina'; end if;
  if b = 'comprado' then
    raise exception '%', case when public.com_mochila(p_emp) is null then 'Ya la compraste hoy: mañana salen otras'
                              else 'Ya la compraste: con «Cambiar» salen otras' end; end if;
  if b = 'nivel' then raise exception 'Este potenciador se abre con el nivel % (% de experiencia)', k.nivel, (est -> 'niveles') ->> (k.nivel - 1); end if;
  if b = 'receta' then
    nv := coalesce(public.com_falta(p_emp, k.id), 1);
    raise exception 'Este potenciador todavía no está desbloqueado: se desbloquea cocinando % del libro',
      case when nv = 1 then '1 receta nueva' else nv || ' recetas nuevas' end; end if;
  if b = 'dia' then raise exception 'Por hoy ya no hay más potenciadores: vuelve mañana'; end if;
  if b = 'activo' then
    if exists (select 1 from public.com_compras c where c.employee_id = p_emp and c.comodin_id = k.id and c.fuera and not c.usado and public.com_se_usa(c.efecto)) then
      raise exception 'Ya lo tienes en tu mochila: úsalo primero'; end if;
    raise exception 'Ya tienes este potenciador activo'; end if;
  if b = 'mochila' then raise exception 'Tu mochila está llena: vende, cocina o usa algo para hacerle lugar'; end if;
  if b = 'activos' then
    if public.com_movible(k.efecto) and public.com_mochila(p_emp) is not null then
      raise exception 'Tu mochila y tus espacios de potenciador están llenos: haz lugar para comprarlo'; end if;
    raise exception 'Tus espacios de potenciador están llenos (tienes %): saca un potenciador para hacerle lugar', public.com_espacios_de(p_emp); end if;
  if b = 'tarde' then raise exception 'El Control de consola se compra hasta las %: vuelve mañana',
    (public.com_duelo_hasta() + 11) % 12 + 1 || case when public.com_duelo_hasta() between 12 and 23 then ' p. m.' else ' a. m.' end; end if;
  if b = 'bandera' then raise exception 'Hoy ya hay Foto de equipo: otra compañera la compró'; end if;
  if b = 'meta' then raise exception 'El local ya pasó la meta de hoy por 10 %%: la Foto de equipo vuelve mañana'; end if;
  if b = 'insignias' then raise exception 'Ya tienes las 3 insignias'; end if;
  if b = 'sin_misiones' then raise exception 'No te quedan misiones por cambiar hoy'; end if;
  if public.mis_saldo(p_emp) < k.puntos then raise exception 'Te faltan % tokens para %', k.puntos - public.mis_saldo(p_emp), k.nombre; end if;
  -- (Edgar, 14/12) los de un solo uso esperan en la mochila: lo que piden se elige al tocar «Usar» (com_usar)
  v_espera := public.com_se_usa(k.efecto) and public.com_con_mochila();
  -- Lo que hay que elegir antes de comprar
  if v_espera then null;
  elsif k.efecto in ('regalo', 'duelo') then
    otra := case when coalesce(v_datos ->> 'para', '') ~ '^\d{1,15}$' then (v_datos ->> 'para')::bigint end;
    if otra is null or otra = p_emp or not public.mis_juega(otra) then raise exception 'Elige a una compañera'; end if;
    -- Al Control de consola solo se reta a quien anota pedidos (no a una cajera que solo cobra; auditoría 25/11, s5)
    if k.efecto = 'duelo' and public.mis_grupo(otra) <> 'meseras' then raise exception 'Elige a una compañera que anote pedidos: las cajeras no entran en el reto'; end if;
    dat := jsonb_build_object(case when k.efecto = 'regalo' then 'para' else 'rival' end, otra);
  elsif k.efecto = 'insignia' then
    if coalesce(v_datos ->> 'insignia', '') not in ('estrella', 'ramen', 'taiyaki') then raise exception 'Elige tu insignia: estrella, ramen o taiyaki'; end if;
    if exists (select 1 from public.com_compras c where c.employee_id = p_emp and c.efecto = 'insignia' and c.datos ->> 'insignia' = v_datos ->> 'insignia') then
      raise exception 'Ya tienes esa insignia'; end if;
    dat := jsonb_build_object('insignia', v_datos ->> 'insignia');
  elsif k.efecto = 'cambio' then
    nv := case when coalesce(v_datos ->> 'nivel', '') ~ '^[1-3]$' then (v_datos ->> 'nivel')::int end;
    if nv is null or not exists (select 1 from public.com_misiones(p_emp, f) d where d.slot = nv) then raise exception 'Elige la misión que quieres cambiar'; end if;
    if exists (select 1 from public.mis_logros l where l.employee_id = p_emp and l.fecha = f and l.nivel = nv) then raise exception 'Esa misión ya la cumpliste'; end if;
    dat := jsonb_build_object('nivel', nv);
  end if;
  -- Cuándo vale. Sin fecha límite (Parte 3, Edgar 12/12): lo del bolso y lo que espera a usarse no vence (com_no_vence); el
  -- Abanico duplica cada sábado y domingo mientras esté en el bolso. La Foto de equipo y el Control de consola siguen siendo
  -- de ese día, la Agenda y la Carta del menú de mañana, y la Batería cubre su semana.
  if v_espera then v_hasta := public.com_sin_fin(); v_fuera := true;   -- (en la mochila hasta que la use: com_usar pone sus días)
  elsif public.com_no_vence(k.efecto) then v_hasta := public.com_sin_fin();
  elsif k.efecto in ('doble_media', 'mapa') then v_desde := f + 1; v_hasta := f + 1;
  elsif k.efecto = 'reloj' then v_desde := f - 1; v_hasta := f + 6;
  elsif k.efecto in ('regalo', 'premio_sorpresa', 'insignia', 'cambio') then v_usado := true;
  end if;
  -- Adónde va (Edgar, 16/12: «si no hay espacio en el lugar de los potenciadores, pasa al inventario»; «el arreglo debe ser
  -- para cualquier otro item también»): lo que ocupa un espacio de potenciador se pone solo en uno libre y vale ya, aunque tenga
  -- mesas abiertas; con los espacios llenos espera en la mochila (com_bloqueo ya revisó que haya lugar) y se pone a mano. La
  -- Foto de equipo y el Control de consola valen el día que se ponen: también esperan en la mochila, sin vencer, si hoy no se
  -- pueden poner (com_hoy_no). Antes (13/12) caía primero en la mochila. Sin drops (sin mochila), se pone como antes.
  if public.com_ocupa(k.efecto) then
    if k.efecto in ('bandera', 'duelo') then v_hoy := public.com_hoy_no(k.efecto, f); end if;
    if v_hoy is not null or public.com_ocupados(p_emp, f) >= public.com_espacios_de(p_emp) then
      v_fuera := true;
      if k.efecto in ('bandera', 'duelo') then v_hasta := public.com_sin_fin(); end if;
    end if;
  end if;
  insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta, usado, usado_at, datos, fuera)
  values (p_emp, k.id, k.efecto, k.puntos, v_desde, v_hasta, v_usado, case when v_usado then now() end, dat, v_fuera) returning id into cid;
  if k.puntos > 0 then insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, -k.puntos, 'comodin_compra', cid); end if;
  quien := coalesce(public.pos_emp_name(p_emp), 'Una compañera');
  -- Lo que pasa al comprarlo (lo que espera en la mochila, al usarlo)
  if v_espera then
    msg := 'Quedó en tu mochila: tócalo y dale a «Usar» cuando quieras';
  elsif v_fuera and k.efecto = 'bandera' then
    msg := case v_hoy when 'meta' then 'Hoy el local ya pasó la meta por 10 %: tu Foto de equipo quedó en tu mochila para ponerla otro día'
                      when 'bandera' then 'Hoy ya hay Foto de equipo: la tuya quedó en tu mochila para ponerla otro día'
                      else 'Quedó en tu mochila: el día que la pongas en su espacio de potenciador, si el local pasa la meta por 10 %, todas ganan +1' end;
  elsif v_fuera and k.efecto = 'duelo' then
    msg := case when v_hoy = 'tarde' then 'Hoy ya pasó la hora del reto: quedó en tu mochila. El reto con ' || coalesce(public.pos_emp_name(otra), 'tu compañera')
                                          || ' empieza el día que lo pongas en su espacio de potenciador'
                else 'Quedó en tu mochila: el reto con ' || coalesce(public.pos_emp_name(otra), 'tu compañera') || ' empieza cuando lo pongas en su espacio de potenciador' end;
  elsif k.efecto = 'regalo' then
    insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (otra, 3, 'regalo', cid);
    insert into public.com_avisos (employee_id, icono, texto) values (otra, '🎁', quien || ' te regaló 3 tokens');
    msg := 'Le regalaste 3 tokens a ' || coalesce(public.pos_emp_name(otra), 'tu compañera');
  elsif k.efecto = 'duelo' then
    insert into public.com_avisos (employee_id, icono, texto) values (otra, '🎮', quien || ' te retó con el Control de consola: ¡desde ahora, que gane la que más venda!');
    msg := 'Reto con ' || coalesce(public.pos_emp_name(otra), 'tu compañera') || ': si desde ahora vendes más que ella, ganas 4 tokens';
  elsif k.efecto = 'cambio' then
    mis := public.com_poner_mision(p_emp, f, nv, nv, 'cambio', cid, true);
    if mis is null then raise exception 'No hay otra misión de ese nivel para hoy'; end if;
    update public.com_compras set datos = datos || jsonb_build_object('mision', mis) where id = cid;
    msg := 'Tu nueva misión: ' || (mis ->> 'texto');
  elsif k.efecto = 'premio_sorpresa' then
    ent := public.tienda_sorpresa(p_emp, p_pin, k.puntos);
    update public.com_compras set datos = datos || jsonb_build_object('canje', ent -> 'id', 'premio', ent ->> 'nombre') where id = cid;
    msg := '¡Te salió ' || (ent ->> 'nombre') || '! Va a cocina';
  elsif k.efecto = 'insignia' then
    msg := 'Tu insignia ya brilla en tu carnet';
  elsif k.efecto in ('extra_facil', 'extra_dificil', 'sorpresa') then
    perform public.com_asignar(p_emp, f);
    msg := 'Ya tienes tu misión extra de hoy';
  elsif k.efecto in ('doble_media', 'mapa') then
    msg := 'Vale para mañana';
  elsif k.efecto = 'x2_finde' then
    msg := 'No vence: duplica tus misiones cada sábado y domingo mientras ocupe su espacio de potenciador';
  elsif k.efecto = 'bandera' then
    msg := 'Si hoy el local pasa la meta por 10 %, todas ganan +1';
  elsif v_hasta = public.com_sin_fin() then
    msg := case when public.com_ocupa(k.efecto) then 'No vence: funciona mientras ocupe su espacio de potenciador' else 'No vence: se queda hasta que lo uses' end;
  else
    msg := case when v_hasta > f then 'Vale hasta el ' || to_char(v_hasta, 'DD/MM') else 'Vale hoy' end;
  end if;
  -- (en la mochila no hace efecto: la misión extra de la Libreta, por ejemplo, llega cuando se pone en su espacio)
  if v_fuera and not v_espera and k.efecto not in ('bandera', 'duelo') then
    msg := 'Tus espacios de potenciador están llenos: quedó en tu mochila. Ponlo en su espacio cuando hagas lugar';
  end if;
  return jsonb_build_object('id', cid, 'comodin', k.id, 'nombre', k.nombre, 'icono', k.icono, 'mensaje', msg,
                            'puntos', public.mis_saldo(p_emp), 'premio', ent, 'mision', mis, 'guardado', v_fuera);
end $$;

-- La Carta del menú: el día que vale, la maid elige su misión del día entre 3 de la misma dificultad (antes de la Parte 8, la
-- media) o se queda con la suya (p_catalogo null)
create or replace function public.com_elegir_mapa(p_emp bigint, p_pin text, p_compra bigint, p_catalogo bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c record; f date := public.mis_hoy(); mis jsonb; sl int;
begin
  perform public.pos_auth(p_emp, p_pin);
  select * into c from public.com_compras where id = p_compra and employee_id = p_emp and efecto = 'mapa' for update;
  if c.id is null or c.usado or c.fuera or f not between c.desde and c.hasta then raise exception 'Ese mapa ya no vale'; end if;
  if p_catalogo is not null then
    sl := public.mis_diaria_slot(p_emp, f);
    if exists (select 1 from public.mis_logros l where l.employee_id = p_emp and l.fecha = f and l.nivel = sl) then raise exception 'Ya cumpliste tu misión del día'; end if;
    if not exists (select 1 from (select x.id from public.com_candidatas(p_emp, f, sl, 'mapa-' || c.id::text) x limit 3) o where o.id = p_catalogo) then
      raise exception 'Esa misión no está en tu carta'; end if;
    mis := public.com_poner_mision(p_emp, f, sl, sl, 'mapa', c.id, true, p_catalogo);
  end if;
  update public.com_compras set usado = true, usado_at = now(), datos = datos || jsonb_build_object('mision', mis) where id = c.id;
  return coalesce(mis, '{}'::jsonb);
end $$;

-- «Usar» (Edgar, 14/12): lo que espera en la mochila hace lo que antes hacía al comprarlo. El Cupcake regala, la Cápsula da su
-- premio, el Pin da la insignia y la Comandera cambia la misión (se gastan ahí mismo); la Campana, el Omamori, el Espejito y la
-- Tarjeta de sellos quedan activos hasta hacer efecto; la Agenda y la Carta del menú valen mañana (Edgar eligió «al día
-- siguiente»); la Galleta da su misión hoy y la Batería cuida la racha desde ayer hasta 6 días después. Uno igual a la vez:
-- el que ya está activo hace efecto primero (las Baterías se suman: cada una cuida un día).
create or replace function public.com_usar(p_emp bigint, p_pin text, p_compra bigint, p_datos jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare f date := public.mis_hoy(); c public.com_compras; k public.com_catalogo; v_datos jsonb := coalesce(p_datos, '{}'::jsonb);
  otra bigint; nv int; mis jsonb; ent jsonb; msg text; quien text; dat jsonb := '{}'::jsonb;
  v_desde date := f; v_hasta date := f; v_usado boolean := false;
begin
  perform public.pos_auth(p_emp, p_pin);
  if not public.mis_juega(p_emp) then raise exception 'Los potenciadores son para las meseras y cajeras'; end if;
  perform pg_advisory_xact_lock(hashtext('puntos'), p_emp::int);
  perform pg_advisory_xact_lock(hashtext('comodines'), p_emp::int);
  select * into c from public.com_compras where id = p_compra and employee_id = p_emp for update;
  if c.id is null or c.usado or c.hasta < f then raise exception 'Ese potenciador ya no está en tu mochila'; end if;
  if not public.com_se_usa(c.efecto) then raise exception 'Ese potenciador se pone en su espacio de potenciador'; end if;
  if not c.fuera then raise exception 'Ese potenciador ya está activo'; end if;
  select * into k from public.com_catalogo where id = c.comodin_id;
  -- Lo que se elige al usarlo
  if c.efecto = 'regalo' then
    otra := case when coalesce(v_datos ->> 'para', '') ~ '^\d{1,15}$' then (v_datos ->> 'para')::bigint end;
    if otra is null or otra = p_emp or not public.mis_juega(otra) then raise exception 'Elige a una compañera'; end if;
    dat := jsonb_build_object('para', otra);
  elsif c.efecto = 'insignia' then
    if coalesce(v_datos ->> 'insignia', '') not in ('estrella', 'ramen', 'taiyaki') then raise exception 'Elige tu insignia: estrella, ramen o taiyaki'; end if;
    if exists (select 1 from public.com_compras x where x.employee_id = p_emp and x.efecto = 'insignia' and x.datos ->> 'insignia' = v_datos ->> 'insignia') then
      raise exception 'Ya tienes esa insignia'; end if;
    dat := jsonb_build_object('insignia', v_datos ->> 'insignia');
  elsif c.efecto = 'cambio' then
    nv := case when coalesce(v_datos ->> 'nivel', '') ~ '^[1-3]$' then (v_datos ->> 'nivel')::int end;
    if nv is null or not exists (select 1 from public.com_misiones(p_emp, f) d where d.slot = nv) then raise exception 'Elige la misión que quieres cambiar'; end if;
    if exists (select 1 from public.mis_logros l where l.employee_id = p_emp and l.fecha = f and l.nivel = nv) then raise exception 'Esa misión ya la cumpliste'; end if;
    dat := jsonb_build_object('nivel', nv);
  end if;
  -- Cuándo vale
  if public.com_no_vence(c.efecto) then v_hasta := public.com_sin_fin();
  elsif c.efecto in ('doble_media', 'mapa') then v_desde := f + 1; v_hasta := f + 1;
  elsif c.efecto = 'reloj' then v_desde := f - 1; v_hasta := f + 6;
  elsif c.efecto in ('regalo', 'premio_sorpresa', 'insignia', 'cambio') then v_usado := true;
  end if;
  if not v_usado and c.efecto <> 'reloj' and exists (select 1 from public.com_compras x where x.employee_id = p_emp and x.comodin_id = c.comodin_id
       and x.id <> c.id and not x.usado and not x.fuera and x.desde <= v_hasta and x.hasta >= v_desde) then
    raise exception 'Ya tienes uno igual activo: usa este cuando ese haga efecto'; end if;
  update public.com_compras set fuera = false, desde = v_desde, hasta = v_hasta, usado = v_usado, usado_at = case when v_usado then now() end,
    datos = datos || dat || jsonb_build_object('usado_desde', 'mochila')
  where id = c.id;
  quien := coalesce(public.pos_emp_name(p_emp), 'Una compañera');
  if c.efecto = 'regalo' then
    insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (otra, 3, 'regalo', c.id);
    insert into public.com_avisos (employee_id, icono, texto) values (otra, '🎁', quien || ' te regaló 3 tokens');
    msg := 'Le regalaste 3 tokens a ' || coalesce(public.pos_emp_name(otra), 'tu compañera');
  elsif c.efecto = 'cambio' then
    mis := public.com_poner_mision(p_emp, f, nv, nv, 'cambio', c.id, true);
    if mis is null then raise exception 'No hay otra misión de ese nivel para hoy'; end if;
    update public.com_compras set datos = datos || jsonb_build_object('mision', mis) where id = c.id;
    msg := 'Tu nueva misión: ' || (mis ->> 'texto');
  elsif c.efecto = 'premio_sorpresa' then
    ent := public.tienda_sorpresa(p_emp, p_pin, c.puntos);
    update public.com_compras set datos = datos || jsonb_build_object('canje', ent -> 'id', 'premio', ent ->> 'nombre') where id = c.id;
    msg := '¡Te salió ' || (ent ->> 'nombre') || '! Va a cocina';
  elsif c.efecto = 'insignia' then
    msg := 'Tu insignia ya brilla en tu carnet';
  elsif c.efecto = 'sorpresa' then
    perform public.com_asignar(p_emp, f);
    msg := 'Ya tienes tu misión extra de hoy';
  elsif c.efecto in ('doble_media', 'mapa') then
    msg := 'Activo: vale para mañana';
  elsif c.efecto = 'reloj' then
    msg := 'Activo: cuida tu racha hasta el ' || to_char(v_hasta, 'DD/MM');
  else
    msg := 'Activo: ' || case c.efecto when 'x3_proxima' then 'triplica tu próxima misión' when 'ficha_dorada' then 'cuida tu próxima jugada'
                                       when 'carta' then 'en tu próxima mano de blackjack' when 'cupon' then 'en tu próximo premio de comida'
                                       else 'ya hace efecto' end;
  end if;
  return jsonb_build_object('id', c.id, 'comodin', k.id, 'nombre', k.nombre, 'icono', k.icono, 'mensaje', msg, 'gastado', v_usado,
                            'puntos', public.mis_saldo(p_emp), 'premio', ent, 'mision', mis);
end $$;

-- La tablet ya mostró estos avisos
create or replace function public.com_visto(p_emp bigint, p_pin text, p_ids bigint[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.pos_auth(p_emp, p_pin);
  update public.com_avisos set visto = true where employee_id = p_emp and id = any (coalesce(p_ids, '{}'));
end $$;

-- ---------------------------------------------------------------- Juegos (el resultado lo decide la base, nunca la tablet)
-- Una sola moneda (Edgar, 3/12 y 6/12): cada jugada cuesta 1 punto del saldo de la máquina y el premio vuelve ahí.
-- Ya no hay tope de lo que se gana en el día, ni fichas (jgo_tope y jgo_gastar_ficha eran de entonces).
drop function if exists public.jgo_tope(bigint);
drop function if exists public.jgo_gastar_ficha(bigint, text);
-- Omamori de la suerte (comodín ficha_dorada): se gasta en la próxima jugada; si perdió, le devuelve el punto
create or replace function public.jgo_dorada(p_emp bigint, p_perdio boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare cid bigint;
begin
  select x.id into cid from public.com_activas(p_emp, public.mis_hoy()) x where x.efecto = 'ficha_dorada' order by x.id limit 1;
  if cid is null then return false; end if;
  update public.com_compras set usado = true, usado_at = now(), datos = datos || jsonb_build_object('perdio', p_perdio) where id = cid and not usado;
  if not found then return false; end if;   -- otra jugada la gastó al mismo tiempo
  if p_perdio then insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, 1, 'omamori', cid); end if;
  return p_perdio;
end $$;
-- Cobra la jugada: 1 punto. Frena si los juegos están apagados o si no le alcanzan los puntos. Devuelve los puntos que le
-- quedan (la tablet los muestra mientras gira; el premio se ve al terminar).
create or replace function public.jgo_cobrar(p_emp bigint, p_juego text) returns int
language plpgsql security definer set search_path = public as $$
declare aj jsonb := public.mis_ajustes();
begin
  if not public.mis_juega(p_emp) then raise exception 'Los juegos son para las meseras y cajeras'; end if;
  if not coalesce((aj ->> 'juegos')::boolean, true) then raise exception 'Los juegos están apagados por hoy'; end if;
  -- (con mesas propias abiertas también se juega: Edgar 13/12)
  perform pg_advisory_xact_lock(hashtext('juegos'), p_emp::int);   -- dos jugadas a la vez no gastan el mismo punto
  if public.mis_saldo(p_emp) < 1 then raise exception 'No tienes tokens para jugar: cada jugada cuesta 1 token y las misiones te dan más'; end if;
  insert into public.mis_puntos (employee_id, delta, motivo) values (p_emp, -1, 'jugada:' || p_juego);
  return public.mis_saldo(p_emp);
end $$;

-- Anota el premio (vuelve al saldo de la máquina) y lo devuelve
create or replace function public.jgo_pagar(p_emp bigint, p_juego text, p_premio int, p_partida bigint) returns int
language plpgsql security definer set search_path = public as $$
declare gana int := greatest(coalesce(p_premio, 0), 0);
begin
  if gana > 0 then insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, gana, 'juego:' || p_juego, p_partida); end if;
  update public.jgo_partidas set premio = gana where id = p_partida;
  return gana;
end $$;

-- Lo que la tablet muestra arriba: sus puntos, y cuántas jugadas lleva (con eso sabe si una jugada sin respuesta llegó)
create or replace function public.jgo_contadores(p_emp bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('puntos', public.mis_saldo(p_emp), 'jugadas', (select count(*) from public.jgo_partidas where employee_id = p_emp))
$$;

-- Las fichas que quedaban se cambian por puntos, 1 por 1 (una sola vez: después de esto ninguna tiene fichas)
with q as (select employee_id, sum(delta)::int n from public.mis_fichas group by employee_id having sum(delta) > 0),
     p as (insert into public.mis_puntos (employee_id, delta, motivo) select employee_id, n, 'fichas_a_puntos' from q returning employee_id, delta)
insert into public.mis_fichas (employee_id, delta, motivo) select employee_id, -delta, 'fichas_a_puntos' from p;

create or replace function public.jgo_estado(p_emp bigint, p_pin text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public.pos_auth(p_emp, p_pin);
  return public.jgo_contadores(p_emp) || jsonb_build_object('activo', public.mis_juega(p_emp) and coalesce((public.mis_ajustes() ->> 'juegos')::boolean, true),
                                                            'casillas', to_jsonb(public.jgo_casillas(p_emp)));
end $$;

-- Tragamonedas: 3 iguales = 3 puntos, 2 iguales = 1 punto
create or replace function public.jgo_tragamonedas(p_emp bigint, p_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare simb text[] := array['shibu', 'ramen', 'sushi', 'taiyaki', 'dango', 'estrella']; r text[]; premio int; pid bigint; gana int; msg text; dorada boolean;
        quedan int;
begin
  perform public.pos_auth(p_emp, p_pin);
  quedan := public.jgo_cobrar(p_emp, 'tragamonedas');
  r := array[simb[1 + floor(random() * 6)::int], simb[1 + floor(random() * 6)::int], simb[1 + floor(random() * 6)::int]];
  premio := case when r[1] = r[2] and r[2] = r[3] then 3 when r[1] = r[2] or r[2] = r[3] or r[1] = r[3] then 1 else 0 end;
  insert into public.jgo_partidas (employee_id, juego, resultado) values (p_emp, 'tragamonedas', jsonb_build_object('carretes', to_jsonb(r))) returning id into pid;
  gana := public.jgo_pagar(p_emp, 'tragamonedas', premio, pid);
  msg := case when gana = 0 then 'Sin premio esta vez'
              else case when gana = 3 and r[1] = 'shibu' then '¡Tres Shibu!' when gana = 3 then '¡Tres iguales!' else '¡Dos iguales!' end
                   || ' +' || gana || ' token' || case when gana > 1 then 's' else '' end end;
  dorada := public.jgo_dorada(p_emp, premio = 0);
  if dorada then msg := msg || ' · El Omamori de la suerte te devolvió el token'; end if;
  -- puntos_jugando: lo que le quedó al pagar la jugada (la tablet lo muestra mientras giran los carretes)
  return jsonb_build_object('carretes', to_jsonb(r), 'premio', gana, 'mensaje', msg, 'dorada', dorada, 'puntos_jugando', quedan)
         || public.jgo_contadores(p_emp);
end $$;

-- Ruleta (pedido de Edgar, 24/11): una rueda de premios de 15 casillas. 12 tienen la cara de Shibu (sin premio) y 3
-- pagan x1, x2 y x3 (1, 2 o 3 puntos): se gana 3 de cada 15 veces, el 20 %. Cada casilla sale con la misma probabilidad,
-- así la rueda que se ve dice la verdad. La tablet la dibuja con esta misma lista (jgo_estado la manda).
create or replace function public.jgo_ruleta_casillas() returns int[] language sql immutable set search_path = public as $$
  select array[3, 0, 0, 0, 0, 1, 0, 0, 0, 0, 2, 0, 0, 0, 0] $$;
-- Con el Trébol de cuatro hojas (comodín), la rueda de ese día tiene la mitad de caras de Shibu: gana 1 de cada 3 veces
create or replace function public.jgo_casillas(p_emp bigint) returns int[]
language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from public.com_activas(p_emp, public.mis_hoy()) x where x.efecto = 'trebol')
              then array[3, 0, 0, 1, 0, 0, 2, 0, 0] else public.jgo_ruleta_casillas() end $$;
drop function if exists public.jgo_ruleta(bigint, text, text);   -- la de casino (con apuesta) que hubo en la prueba
create or replace function public.jgo_ruleta(p_emp bigint, p_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c int[] := public.jgo_casillas(p_emp); k int; premio int; pid bigint; gana int; msg text; dorada boolean; quedan int;
begin
  perform public.pos_auth(p_emp, p_pin);
  quedan := public.jgo_cobrar(p_emp, 'ruleta');
  k := floor(random() * array_length(c, 1))::int;   -- la casilla (0 = la de arriba), todas con la misma probabilidad
  premio := c[k + 1];
  insert into public.jgo_partidas (employee_id, juego, resultado) values (p_emp, 'ruleta', jsonb_build_object('casilla', k, 'mult', premio))
  returning id into pid;
  gana := public.jgo_pagar(p_emp, 'ruleta', premio, pid);
  msg := case when gana = 0 then 'Salió Shibu: sin premio esta vez'
              else '¡x' || premio || '! +' || gana || ' token' || case when gana > 1 then 's' else '' end end;
  dorada := public.jgo_dorada(p_emp, premio = 0);
  if dorada then msg := msg || ' · El Omamori de la suerte te devolvió el token'; end if;
  return jsonb_build_object('casilla', k, 'mult', premio, 'premio', gana, 'mensaje', msg, 'dorada', dorada,
                            'casillas', to_jsonb(c), 'puntos_jugando', quedan) || public.jgo_contadores(p_emp);
end $$;

-- Blackjack: el crupier se planta en 17. Ganar = 1 punto, blackjack = 2, empate = devuelve el punto de la jugada.
create or replace function public.jgo_bj_total(p_cartas jsonb) returns int language plpgsql immutable set search_path = public as $$
declare t int := 0; ases int := 0; c text; r text;
begin
  for c in select jsonb_array_elements_text(coalesce(p_cartas, '[]'::jsonb)) loop
    r := regexp_replace(c, '[^0-9AJQK]', '', 'g');
    if r = 'A' then t := t + 11; ases := ases + 1; elsif r in ('J', 'Q', 'K') then t := t + 10; else t := t + coalesce(nullif(r, '')::int, 0); end if;
  end loop;
  while t > 21 and ases > 0 loop t := t - 10; ases := ases - 1; end loop;
  return t;
end $$;

create or replace function public.jgo_bj_vista(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare p record; j jsonb; c jsonb; fin boolean; espia boolean;
begin
  select * into p from public.jgo_partidas where id = p_id;
  j := p.resultado -> 'jugador'; c := p.resultado -> 'crupier'; fin := p.estado = 'terminada';
  espia := coalesce((p.resultado ->> 'espia')::boolean, false);   -- Espejito de bolsillo: ve la carta tapada del crupier
  return jsonb_build_object('id', p.id, 'jugador', j, 'total', public.jgo_bj_total(j),
      'crupier', case when fin or espia then c else jsonb_build_array(c -> 0, null) end, 'espia', espia,
      'dorada', coalesce((p.resultado ->> 'dorada')::boolean, false),
      'estado', coalesce(p.resultado ->> 'final', 'jugando'), 'premio', p.premio)
    || case when fin then jsonb_build_object('total_crupier', public.jgo_bj_total(c)) else '{}'::jsonb end
    -- con la ficha negra (Parte 4): qué mano es de las 3
    || case when p.resultado ? 'ficha' then jsonb_build_object('ficha', jsonb_build_object('carta', (p.resultado ->> 'ficha')::bigint,
              'mano', coalesce((p.resultado ->> 'mano')::int, 1), 'de', 3)) else '{}'::jsonb end;
end $$;

-- Termina la mano: juega el crupier (si hace falta), decide y paga
create or replace function public.jgo_bj_terminar(p_id bigint, p_final text default null) returns void
language plpgsql security definer set search_path = public as $$
declare p record; j jsonb; c jsonb; mazo jsonb; tj int; tc int; fin text := p_final; premio int := 0; dorada boolean; ficha boolean; pago int;
begin
  select * into p from public.jgo_partidas where id = p_id for update;
  ficha := p.resultado ? 'ficha';   -- mano gratis de la ficha negra (Parte 4): ganar +2, blackjack +3 (encuesta del 13/12)
  j := p.resultado -> 'jugador'; c := p.resultado -> 'crupier'; mazo := p.mazo; tj := public.jgo_bj_total(j);
  if fin is null then
    if tj > 21 then fin := 'perdio';
    else
      while public.jgo_bj_total(c) < 17 loop c := c || jsonb_build_array(mazo -> 0); mazo := mazo - 0; end loop;
      tc := public.jgo_bj_total(c);
      fin := case when tc > 21 or tj > tc then 'gano' when tj = tc then 'empate' else 'perdio' end;
    end if;
  end if;
  premio := case fin when 'blackjack' then case when ficha then 3 else 2 end when 'gano' then case when ficha then 2 else 1 end else 0 end;
  -- el Omamori devuelve el punto si perdió (con ficha no se pagó nada: no se gasta)
  dorada := case when ficha then false else public.jgo_dorada(p.employee_id, fin = 'perdio') end;
  update public.jgo_partidas set estado = 'terminada', mazo = null,
    resultado = p.resultado || jsonb_build_object('jugador', j, 'crupier', c, 'final', fin, 'dorada', dorada) where id = p_id;
  if fin = 'empate' and not ficha then insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p.employee_id, 1, 'empate', p_id); end if;
  if ficha then
    if premio > 0 then insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p.employee_id, premio, 'ficha:blackjack', p_id); end if;
    pago := premio;
    update public.jgo_partidas set premio = pago where id = p_id;
  else
    perform public.jgo_pagar(p.employee_id, 'blackjack', premio, p_id);
  end if;
end $$;

create or replace function public.jgo_bj_mensaje(p_estado text, p_premio int) returns text language sql immutable set search_path = public as $$
  select case p_estado when 'blackjack' then '¡Blackjack! +' || p_premio || ' token' || case when p_premio = 1 then '' else 's' end
                       when 'gano' then '¡Le ganaste al crupier! +' || p_premio || ' token' || case when p_premio = 1 then '' else 's' end
                       when 'empate' then 'Empate: vuelve tu token' when 'perdio' then 'Ganó la casa: sin premio esta vez'
                       else '¿Pides otra carta o te plantas?' end
$$;

-- Lo que dice la mano (Parte 4): con ficha, el empate no devuelve nada porque la mano era gratis
create or replace function public.jgo_bj_texto(v jsonb) returns text language sql immutable set search_path = public as $$
  select case when v ? 'ficha' and v ->> 'estado' = 'empate' then 'Empate: esta mano no da premio'
              else public.jgo_bj_mensaje(v ->> 'estado', (v ->> 'premio')::int) end
         || case when coalesce((v ->> 'dorada')::boolean, false) then ' · El Omamori de la suerte te devolvió el token' else '' end $$;
revoke execute on function public.jgo_bj_texto(jsonb) from anon, public, authenticated;   -- (solo la usan las de adentro)

create or replace function public.jgo_bj_empezar(p_emp bigint, p_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare mazo jsonb; j jsonb; c jsonb; pid bigint; v jsonb; carta bigint; quedan int;
begin
  perform public.pos_auth(p_emp, p_pin);
  perform pg_advisory_xact_lock(hashtext('juegos'), p_emp::int);   -- dos toques a la vez no reparten dos manos
  if exists (select 1 from public.jgo_partidas where employee_id = p_emp and juego = 'blackjack' and estado = 'jugando') then
    select id into pid from public.jgo_partidas where employee_id = p_emp and juego = 'blackjack' and estado = 'jugando' order by id desc limit 1;
    v := public.jgo_bj_vista(pid);
    return v || jsonb_build_object('mensaje', 'Termina esta mano primero', 'puntos_jugando', public.mis_saldo(p_emp)) || public.jgo_contadores(p_emp);
  end if;
  quedan := public.jgo_cobrar(p_emp, 'blackjack');
  select jsonb_agg(r.v || s.p order by random()) into mazo
  from unnest(array['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']) as r(v) cross join unnest(array['♠', '♥', '♦', '♣']) as s(p);
  j := jsonb_build_array(mazo -> 0, mazo -> 2); c := jsonb_build_array(mazo -> 1, mazo -> 3);
  mazo := mazo - 0 - 0 - 0 - 0;
  insert into public.jgo_partidas (employee_id, juego, estado, resultado, mazo)
  values (p_emp, 'blackjack', 'jugando', jsonb_build_object('jugador', j, 'crupier', c), mazo) returning id into pid;
  if public.jgo_bj_total(j) = 21 then
    perform public.jgo_bj_terminar(pid, case when public.jgo_bj_total(c) = 21 then 'empate' else 'blackjack' end);
  else
    -- Espejito de bolsillo (carta): en esta mano ve la carta tapada del crupier
    select x.id into carta from public.com_activas(p_emp, public.mis_hoy()) x where x.efecto = 'carta' order by x.id limit 1;
    if carta is not null then
      update public.com_compras set usado = true, usado_at = now(), datos = datos || jsonb_build_object('partida', pid) where id = carta;
      update public.jgo_partidas set resultado = resultado || '{"espia": true}'::jsonb where id = pid;
    end if;
  end if;
  v := public.jgo_bj_vista(pid);
  return v || jsonb_build_object('mensaje', public.jgo_bj_texto(v), 'puntos_jugando', quedan) || public.jgo_contadores(p_emp);
end $$;

-- p_cartas: cuántas cartas ve la tablet en la mano de la maid. Si no coincide con la mano de verdad (un «Pedir» llegó pero
-- su respuesta se perdió y lo volvió a tocar), no se juega otra vez: vuelve la mano como está para que la tablet la ponga
-- al día (auditoría 25/11, s8). Sin p_cartas (las tablets de antes) se juega como siempre.
drop function if exists public.jgo_bj_accion(bigint, text, bigint, text);
create or replace function public.jgo_bj_accion(p_emp bigint, p_pin text, p_id bigint, p_accion text, p_cartas int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p record; j jsonb; v jsonb; antes int;
begin
  perform public.pos_auth(p_emp, p_pin);
  perform pg_advisory_xact_lock(hashtext('juegos'), p_emp::int);   -- el mismo de las otras jugadas: una a la vez por persona
  antes := public.mis_saldo(p_emp);   -- «Pedir» y «Plantarse» no cobran: lo que tenía antes de que la mano pague
  select * into p from public.jgo_partidas where id = p_id and employee_id = p_emp and juego = 'blackjack' for update;
  if p.id is null then raise exception 'Mano no encontrada'; end if;
  if p.estado = 'jugando' and p_cartas is not null and p_cartas <> jsonb_array_length(p.resultado -> 'jugador') then
    null;   -- la tablet no tenía la mano al día: se le devuelve como está
  elsif p.estado = 'jugando' then
    if p_accion = 'pedir' then
      j := (p.resultado -> 'jugador') || jsonb_build_array(p.mazo -> 0);
      update public.jgo_partidas set resultado = jsonb_set(resultado, '{jugador}', j), mazo = mazo - 0 where id = p.id;
      if public.jgo_bj_total(j) >= 21 then perform public.jgo_bj_terminar(p.id); end if;
    elsif p_accion = 'plantarse' then
      perform public.jgo_bj_terminar(p.id);
    else
      raise exception 'Acción no válida';
    end if;
  end if;
  v := public.jgo_bj_vista(p.id);
  return v || jsonb_build_object('mensaje', public.jgo_bj_texto(v), 'puntos_jugando', antes) || public.jgo_contadores(p_emp);
end $$;

-- ---------------------------------------------------------------- Gestión
create or replace function public.gestion_misiones() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare f date := public.mis_hoy(); m0 date := date_trunc('month', public.mis_hoy())::date;
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  return jsonb_build_object(
    'ajustes', public.mis_ajustes(), 'tipo_dia', public.mis_tipo_dia(f),
    'hoy', coalesce((select jsonb_agg(jsonb_build_object('employee_id', p.employee_id, 'nombre', public.pos_emp_name(p.employee_id),
                      'nivel', p.nivel, 'texto', p.texto, 'puntos', p.puntos, 'origen', p.origen) order by p.nivel, p.employee_id)
                    from public.mis_personal p where p.fecha = f and p.slot between 1 and 3), '[]'::jsonb),
    'catalogo', coalesce((select jsonb_agg(to_jsonb(k) || jsonb_build_object('medible', public.mis_tipo_medible(k.tipo)) order by k.numero nulls last, k.id)
                          from public.mis_catalogo k), '[]'::jsonb),
    'personas', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'nombre', e.name, 'puntos', public.mis_saldo(e.id), 'fichas', public.mis_fichas_saldo(e.id),
                            'misiones_mes', (select count(*) from public.mis_logros l where l.employee_id = e.id and l.fecha >= m0),
                            'puntos_mes', (select coalesce(sum(p.delta), 0) from public.mis_puntos p where p.employee_id = e.id and p.delta > 0 and p.at >= public.mis_turno_ini(m0)),
                            'estrellas', public.mis_estrellas(e.id, f))
                          order by e.name) from public.employees e where public.mis_juega(e.id)), '[]'::jsonb),
    'canjes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'quien', e.name, 'nombre', c.nombre, 'puntos', c.puntos, 'estado', c.estado, 'at', c.at) order by c.at desc)
                        from (select * from public.tienda_canjes order by at desc limit 50) c join public.employees e on e.id = c.employee_id), '[]'::jsonb),
    'tienda', coalesce((select jsonb_agg(to_jsonb(t) || jsonb_build_object('puntos_carta', public.tienda_puntos(t.id), 'costo', public.tienda_costo(t.id),
                          'en_maquina', exists (select 1 from public.tienda_vitrina(f) v where v.item_id = t.id), 'quedan', public.tienda_quedan(t.id, f))
                        order by t.orden, t.puntos) from public.tienda_items t), '[]'::jsonb),
    'gasto_mes', public.tienda_gasto_mes(f),
    'comodines', coalesce((select jsonb_agg(to_jsonb(k) order by k.nivel nulls last, k.orden) from public.com_catalogo k), '[]'::jsonb),
    'com_compras', coalesce((select jsonb_agg(jsonb_build_object('quien', e.name, 'nombre', k.nombre, 'puntos', c.puntos, 'at', c.at) order by c.at desc)
                  from (select * from public.com_compras order by at desc limit 50) c join public.employees e on e.id = c.employee_id
                  join public.com_catalogo k on k.id = c.comodin_id), '[]'::jsonb));
end $$;

create or replace function public.gestion_mision_guardar(p_id bigint, p_activa boolean, p_texto text default null, p_nivel int default null,
  p_dias text default null, p_params jsonb default null) returns void
language plpgsql security definer set search_path = public as $$
declare k record;
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  select * into k from public.mis_catalogo where id = p_id;
  if k.id is null then raise exception 'Misión no encontrada'; end if;
  if coalesce(p_activa, false) and not public.mis_tipo_medible(k.tipo) then raise exception 'Esa misión todavía no se puede medir sola'; end if;
  -- Cada dato con el tipo con que lo lee mis_medir: números (las horas, minutos y conteos, enteros), sí o no, textos y la
  -- lista de platos. Un dato mal escrito dejaría a esa misión sin poder medirse (tercer revisor, 25/11).
  if (p_params is not null and case when jsonb_typeof(p_params) = 'object' then exists (select 1 from jsonb_each(p_params) x
       where case
         when x.key in ('n', 'monto', 'dias', 'pct', 'min', 'platos') then jsonb_typeof(x.value) <> 'number'
         when x.key in ('nivel', 'minimo', 'desde', 'hasta', 'minutos', 'visitas', 'estrellas') then
           case when jsonb_typeof(x.value) <> 'number' then true
                else (x.value #>> '{}')::numeric <> trunc((x.value #>> '{}')::numeric) or abs((x.value #>> '{}')::numeric) > 100000 end
         when x.key in ('semana', 'grande', 'extras', 'promo', 'sorpresa', 'cliente') then jsonb_typeof(x.value) <> 'boolean'
         when x.key in ('cat', 'con', 'kind') then jsonb_typeof(x.value) <> 'string'
         when x.key = 'nombres' then jsonb_typeof(x.value) <> 'array'
         else false end) else true end) then
    raise exception 'Revisa los datos de la misión: los números van como números (horas, minutos y conteos sin decimales), los sí o no como true o false y «nombres» como una lista'; end if;
  update public.mis_catalogo set activa = coalesce(p_activa, activa), texto = coalesce(nullif(trim(p_texto), ''), texto),
    nivel = coalesce(p_nivel, nivel), dias = coalesce(p_dias, dias), params = coalesce(p_params, params), updated_at = now() where id = p_id;
end $$;

-- Un premio de la máquina. Los de la carta cuestan su precio ÷ $0,25 (tienda_puntos); p_puntos vale para los demás.
-- ventana: 'fija', 'rota' (cambia cada lunes; p_por_semana unidades por semana) o 'premium' (cada 2 semanas, nivel 2)
drop function if exists public.gestion_tienda_guardar(bigint, text, integer, bigint, text, boolean);
create or replace function public.gestion_tienda_guardar(p_id bigint, p_nombre text, p_puntos int, p_dish bigint default null,
  p_variant text default '', p_activo boolean default true, p_ventana text default 'fija', p_por_semana int default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare nid bigint;
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  if coalesce(trim(p_nombre), '') = '' or coalesce(p_puntos, 0) < 1 or p_puntos > 1000 then raise exception 'Escribe el premio y sus tokens (1 a 1000)'; end if;
  if coalesce(p_ventana, 'fija') not in ('fija', 'rota', 'premium') then raise exception 'La ventana es fija, rota o premium'; end if;
  if p_por_semana is not null and p_por_semana not between 1 and 50 then raise exception 'Las unidades por semana van de 1 a 50'; end if;
  if p_id is null then
    insert into public.tienda_items (nombre, puntos, dish_id, variant, activo, ventana, por_semana)
    values (trim(p_nombre), p_puntos, p_dish, coalesce(p_variant, ''), coalesce(p_activo, true), coalesce(p_ventana, 'fija'), p_por_semana)
    returning id into nid;
  else
    update public.tienda_items set nombre = trim(p_nombre), puntos = p_puntos, dish_id = p_dish, variant = coalesce(p_variant, ''), activo = coalesce(p_activo, true),
      ventana = coalesce(p_ventana, 'fija'), por_semana = p_por_semana
    where id = p_id returning id into nid;
  end if;
  return nid;
end $$;

create or replace function public.gestion_misiones_ajustes(p_ajustes jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  v := public.mis_ajustes() || (coalesce(p_ajustes, '{}'::jsonb) - array(select k from jsonb_object_keys(coalesce(p_ajustes, '{}'::jsonb)) k
                                                                          where k not in ('activo', 'juegos', 'tope_juegos', 'plato_semana', 'tope_mes_usd',
                                                                                          'canjes_dia', 'grande_puntos', 'grandes_semana', 'rota_ventanas',
                                                                                          'rota_por_semana', 'premium_nivel', 'comodines', 'mejoras',
                                                                                          'sin_mesas', 'tienda_por_dia', 'punto_usd')));
  -- (drops, 9/12) «sin_mesas»: juegos, mochila y libro solo sin comandas propias abiertas; «tienda_por_dia»: premios por día
  if coalesce(jsonb_typeof(v -> 'sin_mesas'), 'boolean') <> 'boolean' then
    raise exception 'Revisa los ajustes: «sin_mesas» va como sí o no (true o false)'; end if;
  if coalesce(v ->> 'tienda_por_dia', '3') !~ '^\d{1,2}$' then
    raise exception 'Revisa los ajustes: «tienda_por_dia» va como un número de 0 a 99 (0 = todos los de la semana)'; end if;
  if coalesce(jsonb_typeof(v -> 'activo'), 'boolean') <> 'boolean' or coalesce(jsonb_typeof(v -> 'juegos'), 'boolean') <> 'boolean' then
    raise exception 'Revisa los ajustes: «activo» y «juegos» van como sí o no (true o false)'; end if;
  if coalesce(jsonb_typeof(v -> 'plato_semana'), 'string') not in ('string', 'null') then
    raise exception 'El plato de la semana va con su nombre, entre comillas'; end if;
  if (v ->> 'tope_juegos')::int not between 0 and 10 then raise exception 'El tope de los juegos va de 0 a 10 tokens'; end if;
  if jsonb_typeof(v -> 'punto_usd') <> 'number' or (v ->> 'punto_usd')::numeric not between 0.05 and 5 then
    raise exception 'Revisa los ajustes: «punto_usd» (lo que vale 1 token en dólares de carta) va de 0,05 a 5'; end if;
  if coalesce((v ->> 'tope_mes_usd')::numeric, 0) not between 0 and 1000 then raise exception 'El tope del mes va de $0 (sin tope) a $1000'; end if;
  if (v ->> 'canjes_dia')::int not between 1 and 10 then raise exception 'Los premios por día van de 1 a 10'; end if;
  if (v ->> 'grande_puntos')::int not between 1 and 1000 or (v ->> 'grandes_semana')::int not between 0 and 7 then
    raise exception 'Revisa el premio grande: de 1 a 1000 tokens y de 0 a 7 por semana'; end if;
  if (v ->> 'rota_ventanas')::int not between 0 and 8 or (v ->> 'rota_por_semana')::int not between 1 and 50 then
    raise exception 'Revisa las ventanas que rotan: de 0 a 8, con 1 a 50 unidades por semana'; end if;
  if (v ->> 'premium_nivel')::int not between 0 and 5 then raise exception 'El nivel de la ventana premium va de 0 a 5'; end if;
  if jsonb_typeof(v -> 'comodines') <> 'object' or coalesce((v #>> '{comodines,activos}')::int, 0) not between 1 and 5
     or coalesce((v #>> '{comodines,semana}')::int, 0) not between 1 and 14 or coalesce((v #>> '{comodines,vitrina}')::int, 3) not between 0 and 30 then
    raise exception 'Revisa los comodines: de 1 a 5 activos, de 1 a 14 por semana y de 0 a 30 en la vitrina (0 = todos)'; end if;
  if v #> '{comodines,duelo_hasta}' is not null
     and (jsonb_typeof(v #> '{comodines,duelo_hasta}') <> 'number' or (v #>> '{comodines,duelo_hasta}') !~ '^\d{1,2}$' or (v #>> '{comodines,duelo_hasta}')::int > 24) then
    raise exception 'Revisa los comodines: la hora límite del Control de consola va de 0 a 24 (sin decimales)'; end if;
  if (case when jsonb_typeof(v -> 'mejoras') = 'object' then exists (select 1 from jsonb_each(v -> 'mejoras') m
       where case jsonb_typeof(m.value) when 'null' then false when 'number' then (m.value #>> '{}')::numeric not in (0, 1, 2, 3, 4, 5) else true end)
     else true end) then
    raise exception 'Revisa los niveles de las mejoras: cada una va del nivel 0 al 5 (o apagada)'; end if;
  if (coalesce(jsonb_typeof(v #> '{comodines,suman}'), 'boolean') <> 'boolean'
     or case coalesce(jsonb_typeof(v #> '{comodines,uno_semana}'), 'array') when 'array' then
          exists (select 1 from jsonb_array_elements(coalesce(v #> '{comodines,uno_semana}', '[]'::jsonb)) u where jsonb_typeof(u) <> 'number')
        else true end) then
    raise exception 'Revisa los comodines: «uno por semana» es una lista de números y «se suman» es sí o no'; end if;
  insert into public.pos_kv (key, value) values ('misiones', v) on conflict (key) do update set value = excluded.value, updated_at = now();
  return v;
end $$;

-- ---------------------------------------------------------------- Mis ventas (Mi perfil, pedido de Edgar del 24/11)
-- Lo que la maid vendió hoy, en la semana (desde el lunes) y en el mes; sus últimos 14 días; sus comandas de los
-- últimos 7 días con lo que llevaba cada una, y sus platos más vendidos del mes. Cuenta igual que las misiones.
create or replace function public.mis_ventas(p_emp bigint, p_pin text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  f date := public.mis_hoy();
  lunes date := f - (extract(isodow from f)::int - 1);
  mes0 date := date_trunc('month', f)::date;
  r jsonb;
begin
  perform public.pos_auth(p_emp, p_pin);
  with it as (select * from public.mis_items_rango(p_emp, least(f - 13, mes0), f)),
  com as (select order_id, min(fecha) fecha, sum(monto) monto, coalesce(sum(qty) filter (where not es_extra), 0) platos,
                 max(cerrada) cerrada, min(mesa) mesa, min(numero) numero, min(kind) kind
          from it group by order_id),
  dia as (select fecha, sum(monto) monto, count(*) n from com group by fecha)
  select jsonb_build_object(
    'fecha', f, 'lunes', lunes, 'mes', mes0,
    'hoy', (select jsonb_build_object('monto', coalesce(sum(monto), 0), 'comandas', count(*), 'platos', coalesce(sum(platos), 0)) from com where fecha = f),
    'semana', (select jsonb_build_object('monto', coalesce(sum(monto), 0), 'comandas', count(*)) from com where fecha >= lunes),
    -- La semana pasada hasta el mismo día (para comparar parejo)
    'semana_pasada', (select jsonb_build_object('monto', coalesce(sum(monto), 0), 'comandas', count(*)) from com where fecha between lunes - 7 and f - 7),
    'mes_total', (select jsonb_build_object('monto', coalesce(sum(monto), 0), 'comandas', count(*), 'platos', coalesce(sum(platos), 0),
                                            'dias', count(distinct fecha)) from com where fecha >= mes0),
    'dias', (select jsonb_agg(jsonb_build_object('fecha', g::date, 'monto', coalesce(dia.monto, 0), 'comandas', coalesce(dia.n, 0)) order by g)
             from generate_series(f - 13, f, interval '1 day') g left join dia on dia.fecha = g::date),
    'mejor_dia', (select jsonb_build_object('fecha', fecha, 'monto', monto) from dia where fecha >= mes0 order by monto desc, fecha desc limit 1),
    'platos_top', coalesce((select jsonb_agg(jsonb_build_object('nombre', nombre, 'qty', q, 'monto', m) order by q desc, m desc, nombre)
                            from (select nombre, sum(qty) q, sum(monto) m from it where fecha >= mes0 and not es_extra
                                  group by nombre order by sum(qty) desc, sum(monto) desc, nombre limit 5) p), '[]'::jsonb),
    -- Cada cuenta del historial dice lo que pagó el cliente (con servicio y delivery; Edgar, 6/12). Si de esa cuenta solo
    -- son suyos los productos de tienda que anotó (la cuenta es de otra persona), va lo de esos productos.
    'comandas', coalesce((select jsonb_agg(jsonb_build_object('id', c.order_id, 'fecha', c.fecha, 'cerrada', c.cerrada, 'mesa', c.mesa,
                            'numero', c.numero, 'kind', c.kind, 'monto', c.monto, 'platos', c.platos,
                            'pagado', (select case when o.opened_by = p_emp then t.total else c.monto end
                                       from public.pos_orders o cross join lateral public.pos_totals(o.id) t where o.id = c.order_id),
                            'detalle', (select string_agg(case when z.q = 1 then z.nombre else trim_scale(z.q)::text || '× ' || z.nombre end, ' · '
                                                          order by z.q desc, z.nombre)
                                        from (select i.nombre || case when i.variant <> '' then ' ' || i.variant else '' end nombre, sum(i.qty) q
                                              from it i where i.order_id = c.order_id group by 1) z)) order by c.cerrada desc)
                          from (select * from com where fecha >= f - 6 order by cerrada desc limit 40) c), '[]'::jsonb)
  ) into r;
  return r;
end $$;

-- El sorteo de cartas de antes (sin el nivel): com_bloqueo y com_estado ya llaman al de ahora (auditoría 30/11, E11)
drop function if exists public.com_sorteo(bigint, date);

-- ---------------------------------------------------------------- Permisos: las funciones internas no se llaman desde afuera
revoke execute on function public.mis_ajustes(), public.mis_juega(bigint), public.mis_saldo(bigint), public.mis_fichas_saldo(bigint),
  public.jgo_ganado_hoy(bigint), public.mis_items(bigint, date), public.mis_items_rango(bigint, date, date), public.mis_items_rango_todos(date, date, bigint), public.mis_comandas(bigint, date), public.mis_venta_dia(bigint, date),
  public.mis_trabajo(bigint, date), public.mis_medir(bigint, date, text, jsonb), public.mis_medir_seguro(bigint, date, text, jsonb), public.mis_revisar(bigint, date, boolean),
  public.mis_asignar_persona(bigint, date), public.mis_libro_paginas(bigint, boolean), public.mis_libro_ok(bigint, text, jsonb),
  public.mis_diaria_slot(bigint, date), public.mis_semana_valor(bigint, date, date, text), public.mis_semana_trabajo(bigint, date),
  public.mis_semana_asignar(bigint, date), public.mis_semana_revisar(bigint, date), public.mis_semana_estado(bigint, date),
  public.mis_semana_activa(),
  public.mis_tras_cobro(), public.mis_tras_cierre(), public.jgo_cobrar(bigint, text), public.jgo_pagar(bigint, text, int, bigint),
  public.jgo_contadores(bigint), public.jgo_bj_vista(bigint), public.jgo_bj_terminar(bigint, text), public.jgo_ruleta_casillas(),
  public.mis_grupo(bigint), public.mis_azar(date, bigint), public.mis_hay_promo(date), public.mis_ranking(date, bigint),
  public.mis_ranking_filas(date), public.mis_top_revisar(date), public.mis_top_regla(date), public.mis_top_filas(date),
  public.opinion_atendieron(bigint), public.mis_estrellas_todas(date), public.mis_experiencia_todas(date), public.mis_estrellas(bigint, date),
  public.mis_nivel_de(int), public.mis_estrellas_guardar(bigint[]), public.mis_estrellas_tras_opinion(),
  public.mis_cierre_final(date, timestamptz), public.mis_dia_cerrado(date), public.mis_top_ventas_dado(date, bigint),
  public.tienda_precio_carta(bigint, text), public.tienda_puntos(bigint), public.tienda_costo(bigint), public.tienda_lunes(date),
  public.tienda_quincena(date), public.tienda_vitrina(date), public.tienda_quedan(bigint, date), public.tienda_gasto_mes(date),
  public.tienda_limites(bigint, date), public.tienda_bloqueo(bigint, date, jsonb, jsonb),
  public.mis_mejora(text), public.mis_nivel(bigint, date), public.com_listo(text), public.com_de_botin(text), public.com_instantaneo(text), public.com_reglas(), public.com_sorteo(bigint, date, int),
  public.mis_candado(text, bigint), public.mis_pendientes_revisar(bigint),
  public.com_activas(bigint, date), public.com_ocupados(bigint, date), public.com_copiable(text), public.com_efectivas(bigint, date),
  public.com_misiones(bigint, date), public.com_candidatas(bigint, date, int, text),
  public.com_poner_mision(bigint, date, int, int, text, bigint, boolean, bigint), public.com_asignar(bigint, date),
  public.com_efecto(bigint, date, int, boolean), public.com_premiar(bigint, date, int, int, bigint), public.com_hora_feliz(bigint, date),
  public.com_bandera(bigint, date), public.com_resolver_duelos(date), public.com_vuelta_ini(bigint, date), public.com_hoy_no(text, date), public.com_bloqueo(bigint, date, int, int), public.com_estado(bigint, date, int),
  public.tienda_vitrina_extra(date), public.tienda_entregar(bigint, text, bigint, int, boolean, text, boolean), public.tienda_sorpresa(bigint, text, int),
  public.jgo_casillas(bigint), public.jgo_dorada(bigint, boolean),
  public.mis_tipo_opinion(text), public.mis_cobradas(bigint, date), public.tienda_rota_orden(date), public.com_duelo_hasta(),
  public.mis_params_dia(jsonb, date), public.mis_texto_dia(text, jsonb, date),
  public.mis_dias_trabajados(bigint, date), public.mis_mejoras_dias(), public.mis_mejora_ok(bigint, date, text, int),
  public.mis_ranking_logros(bigint), public.mis_memo(text), public.mis_memo_poner(text, jsonb),
  public.mis_mesas_abiertas(bigint), public.mis_sin_mesas(), public.com_ocupa(text), public.com_sin_fin(), public.com_no_vence(text), public.com_movible(text), public.com_espacios(int), public.com_espacios_de(bigint),
  public.tienda_hoy(date), public.com_desbloqueo_activo(), public.com_libre(bigint, int), public.com_fila_desbloqueo(bigint),
  public.com_falta(bigint, int), public.com_proximos(bigint), public.com_desbloquear(bigint, text, boolean), public.com_mochila(bigint),
  public.com_se_usa(text), public.com_con_mochila(), public.com_elige(text), public.com_gastar_mision(bigint, date, int)
  from anon, public, authenticated;

-- Las tablas de Shibu solo se tocan por las funciones (RLS sin políticas y sin permisos directos, como las de la caja)
do $$
declare t text;
begin
  foreach t in array array['mis_catalogo', 'mis_dia', 'mis_logros', 'mis_saludos', 'mis_puntos', 'mis_fichas', 'tienda_items', 'tienda_canjes',
                           'jgo_partidas', 'com_catalogo', 'com_compras', 'mis_personal', 'com_avisos', 'mis_top_premios', 'mis_pendientes',
                           'mis_estrellas_max', 'mis_cierres', 'mis_ampliaciones', 'com_desbloqueos', 'mis_semana'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- Las de la tablet y Gestión: solo con sesión (adentro verifican el PIN o el permiso de Gestión)
do $$
declare f text;
begin
  foreach f in array array['mis_estado(bigint, text)', 'mis_marcar(bigint, text, boolean, bigint[])', 'tienda_canjear(bigint, text, bigint)',
                           'com_comprar(bigint, text, integer, jsonb)', 'com_elegir_mapa(bigint, text, bigint, bigint)', 'com_visto(bigint, text, bigint[])',
                           'com_usar(bigint, text, bigint, jsonb)',
                           'mis_top_visto(bigint, text, bigint)', 'mis_ventas(bigint, text)',
                           'jgo_estado(bigint, text)',
                           'jgo_tragamonedas(bigint, text)', 'jgo_ruleta(bigint, text)', 'jgo_bj_empezar(bigint, text)',
                           'jgo_bj_accion(bigint, text, bigint, text, integer)', 'gestion_misiones()', 'gestion_mision_guardar(bigint, boolean, text, integer, text, jsonb)',
                           'gestion_tienda_guardar(bigint, text, integer, bigint, text, boolean, text, integer)', 'gestion_misiones_ajustes(jsonb)'] loop
    execute format('revoke execute on function public.%s from anon, public', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;

-- ---------------------------------------------------------------- Las 100 misiones de la lista (todas apagadas hasta que Edgar las apruebe)
insert into public.mis_catalogo (numero, texto, nivel, dias, tipo, params) values
  (1, 'Cierra 2 comandas de $30 o más', 1, 'todos', 'comandas', '{"n": 2, "monto": 30}'),
  (2, 'Cierra 3 comandas de $30 o más', 2, 'todos', 'comandas', '{"n": 3, "monto": 30}'),
  (3, 'Cierra 5 comandas de $30 o más', 3, 'fuertes', 'comandas', '{"n": 5, "monto": 30}'),
  (4, 'Cierra 1 comanda de $50 o más', 2, 'todos', 'comandas', '{"n": 1, "monto": 50}'),
  (5, 'Cierra 2 comandas de $50 o más', 3, 'todos', 'comandas', '{"n": 2, "monto": 50}'),
  (6, 'Cierra 3 comandas de $50 o más', 3, 'fuertes', 'comandas', '{"n": 3, "monto": 50}'),
  (7, 'Cierra 1 comanda de $100 o más', 3, 'todos', 'comandas', '{"n": 1, "monto": 100}'),
  (8, 'Atiende 10 comandas en el turno', 1, 'normales', 'atendidas', '{"n": 10}'),
  (9, 'Atiende 15 comandas en el turno', 2, 'todos', 'atendidas', '{"n": 15}'),
  (10, 'Atiende 22 comandas en el turno', 3, 'fuertes', 'atendidas', '{"n": 22}'),
  (11, 'Vende $120 en el turno', 1, 'flojos', 'ventas', '{"monto": 120}'),
  (12, 'Vende $160 en el turno', 1, 'normales', 'ventas', '{"monto": 160}'),
  (13, 'Vende $250 en el turno', 2, 'todos', 'ventas', '{"monto": 250}'),
  (14, 'Vende $400 en el turno', 3, 'todos', 'ventas', '{"monto": 400}'),
  (15, 'Vende $600 en el turno', 3, 'fuertes', 'ventas', '{"monto": 600}'),
  (16, 'Tu primera comanda del día llega a $25', 1, 'todos', 'primera', '{"monto": 25}'),
  (17, 'Cierra una comanda de $40 o más antes de las 3 p. m.', 2, 'todos', 'comandas', '{"n": 1, "monto": 40, "hasta": 15}'),
  (18, 'Cierra 2 comandas de $30 o más después de las 8 p. m.', 2, 'todos', 'comandas', '{"n": 2, "monto": 30, "desde": 20}'),
  (19, 'Vende más que tu promedio de la semana pasada', 2, 'todos', 'vs_semana', '{}'),
  (20, 'Comanda promedio de $18 o más (mínimo 8 comandas)', 2, 'todos', 'promedio', '{"monto": 18, "minimo": 8}'),
  (21, 'Comanda promedio de $25 o más (mínimo 8 comandas)', 3, 'todos', 'promedio', '{"monto": 25, "minimo": 8}'),
  (22, 'Ninguna comanda tuya por debajo de $8 (mínimo 8 comandas)', 2, 'flojos', 'sin_bajas', '{"monto": 8, "minimo": 8}'),
  (23, 'Cierra una comanda con 8 platos o más', 2, 'todos', 'platos_comanda', '{"n": 1, "platos": 8}'),
  (24, 'Cierra 3 comandas con 5 platos o más', 2, 'normales', 'platos_comanda', '{"n": 3, "platos": 5}'),
  (25, 'Sé quien más vende del día', 3, 'todos', 'top_ventas', '{}'),
  (26, 'Vende 3 postres', 1, 'todos', 'unidades', '{"n": 3, "cat": "Postres"}'),
  (27, 'Vende 5 postres', 2, 'todos', 'unidades', '{"n": 5, "cat": "Postres"}'),
  (28, 'Vende 8 postres', 3, 'todos', 'unidades', '{"n": 8, "cat": "Postres"}'),
  (29, 'Vende 2 postres en una misma comanda', 1, 'todos', 'comandas_con', '{"n": 1, "con": "2postres"}'),
  (30, 'Vende postre en 4 comandas distintas', 2, 'todos', 'comandas_con', '{"n": 4, "con": "postre"}'),
  (31, 'Vende 12 bebidas', 1, 'normales', 'unidades', '{"n": 12, "cat": "Bebidas"}'),
  (32, 'Vende 18 bebidas', 2, 'todos', 'unidades', '{"n": 18, "cat": "Bebidas"}'),
  (33, 'Vende 25 bebidas', 3, 'fuertes', 'unidades', '{"n": 25, "cat": "Bebidas"}'),
  (34, 'En 5 comandas, vende bebida junto al ramen', 2, 'todos', 'comandas_con', '{"n": 5, "con": "bebida_ramen"}'),
  (35, 'Vende 2 especiales', 1, 'todos', 'unidades', '{"n": 2, "cat": "Especiales"}'),
  (36, 'Vende 4 especiales', 2, 'todos', 'unidades', '{"n": 4, "cat": "Especiales"}'),
  (37, 'Vende 6 especiales', 3, 'fuertes', 'unidades', '{"n": 6, "cat": "Especiales"}'),
  (38, 'Vende 2 sushis', 1, 'todos', 'unidades', '{"n": 2, "cat": "Sushi"}'),
  (39, 'Vende 4 sushis', 2, 'todos', 'unidades', '{"n": 4, "cat": "Sushi"}'),
  (40, 'Vende 6 entradas', 1, 'normales', 'unidades', '{"n": 6, "cat": "Entradas"}'),
  (41, 'Vende 10 entradas', 2, 'todos', 'unidades', '{"n": 10, "cat": "Entradas"}'),
  (42, 'Vende 15 entradas', 3, 'fuertes', 'unidades', '{"n": 15, "cat": "Entradas"}'),
  (43, 'Una comanda completa: entrada, ramen, bebida y postre', 2, 'todos', 'comandas_con', '{"n": 1, "con": "completa"}'),
  (44, '3 comandas completas en el día', 3, 'todos', 'comandas_con', '{"n": 3, "con": "completa"}'),
  (45, 'Postre en la mitad de tus comandas (mínimo 6)', 3, 'flojos', 'pendiente', '{}'),
  (46, 'Vende 3 ramen grandes', 1, 'todos', 'unidades', '{"n": 3, "cat": "Ramen", "grande": true}'),
  (47, 'Vende 8 ramen grandes', 2, 'todos', 'unidades', '{"n": 8, "cat": "Ramen", "grande": true}'),
  (48, 'Vende 15 ramen grandes', 3, 'fuertes', 'unidades', '{"n": 15, "cat": "Ramen", "grande": true}'),
  (49, 'Vende 5 extras en los platos', 1, 'todos', 'unidades', '{"n": 5, "extras": true}'),
  (50, 'Vende 10 extras', 2, 'todos', 'unidades', '{"n": 10, "extras": true}'),
  (51, 'Vende 18 extras', 3, 'fuertes', 'unidades', '{"n": 18, "extras": true}'),
  (52, 'Vende 3 del plato de la semana', 1, 'todos', 'unidades', '{"n": 3, "semana": true}'),
  (53, 'Vende 6 del plato de la semana', 2, 'todos', 'unidades', '{"n": 6, "semana": true}'),
  (54, 'Vende 4 platos de la promo del día', 1, 'flojos', 'unidades', '{"n": 4, "promo": true}'),
  (55, 'Vende 8 platos de la promo del día', 2, 'flojos', 'unidades', '{"n": 8, "promo": true}'),
  (56, 'Vende uno de cada sección: entrada, ramen, sushi, especial, postre y bebida', 3, 'todos', 'secciones', '{"n": 6}'),
  (57, 'Vende 3 especiales distintos', 2, 'todos', 'distintos', '{"n": 3, "cat": "Especiales"}'),
  (58, 'Vende 2 artículos de la tienda del menú', 2, 'todos', 'unidades', '{"n": 2, "cat": "Tienda"}'),
  (59, 'Vende 5 platos estrella', 2, 'todos', 'unidades', '{"n": 5, "nombres": ["Dorayaki", "Taiyaki", "Dangos", "Gyozas", "Pollo Saiyan", "Tonkotsu", "Té Verde"]}'),
  (60, 'Vende 10 platos estrella', 3, 'todos', 'unidades', '{"n": 10, "nombres": ["Dorayaki", "Taiyaki", "Dangos", "Gyozas", "Pollo Saiyan", "Tonkotsu", "Té Verde"]}'),
  (61, 'Registra los datos de 3 clientes nuevos', 1, 'todos', 'clientes_nuevos', '{"n": 3}'),
  (62, 'Registra 6 clientes nuevos', 2, 'todos', 'clientes_nuevos', '{"n": 6}'),
  (63, 'Atiende a 2 clientes que vuelven', 1, 'todos', 'pendiente', '{}'),
  (64, 'Atiende a 5 clientes que vuelven', 2, 'todos', 'pendiente', '{}'),
  (65, 'Atiende a un cliente que viene por 5.ª vez o más', 2, 'todos', 'pendiente', '{}'),
  (66, 'Entrega 3 sellos de la tarjeta de puntos', 1, 'todos', 'sellos', '{"n": 3}'),
  (67, 'Entrega 6 sellos', 2, 'todos', 'sellos', '{"n": 6}'),
  (68, 'Atiende un canje de premio de la tarjeta', 1, 'todos', 'pendiente', '{}'),
  (69, 'Consigue 1 opinión de 5 estrellas', 1, 'todos', 'pendiente', '{}'),
  (70, 'Consigue 3 opiniones de 5 estrellas', 2, 'todos', 'pendiente', '{}'),
  (71, 'Consigue 5 opiniones de 5 estrellas', 3, 'todos', 'pendiente', '{}'),
  (72, 'Que un cliente te nombre en su opinión', 3, 'todos', 'pendiente', '{}'),
  (73, 'Ninguna opinión de 3 estrellas o menos en tus mesas (mínimo 2)', 2, 'todos', 'pendiente', '{}'),
  (74, 'Atiende a un cliente en su cumpleaños', 2, 'todos', 'pendiente', '{}'),
  (75, 'Atiende 3 pedidos para llevar', 1, 'todos', 'para_llevar', '{"n": 3}'),
  (76, 'En 5 mesas, manda la comanda a cocina antes de 5 minutos', 2, 'todos', 'rapidas', '{"n": 5, "minutos": 5}'),
  (77, 'En 10 mesas, manda la comanda antes de 5 minutos', 3, 'fuertes', 'rapidas', '{"n": 10, "minutos": 5}'),
  (78, 'Ninguna mesa tuya pasa 10 minutos sin atender', 2, 'todos', 'pendiente', '{}'),
  (79, 'Ninguna anulación de platos en tu turno', 1, 'todos', 'sin_anulaciones', '{}'),
  (80, 'Ninguna anulación por error al anotar', 2, 'todos', 'pendiente', '{}'),
  (81, 'Todas tus mesas cobradas antes del cierre de caja', 1, 'todos', 'pendiente', '{}'),
  (82, 'Manda la primera comanda del local en el día', 1, 'todos', 'pendiente', '{}'),
  (83, 'Mesa express: de abrir a cobrar en menos de 30 minutos, 3 veces', 2, 'normales', 'express', '{"n": 3, "minutos": 30}'),
  (84, 'Atiende 3 mesas a la vez sin que ninguna espere más de 10 minutos', 3, 'fuertes', 'pendiente', '{}'),
  (85, 'Entrega 10 platos listos en menos de 2 minutos', 2, 'todos', 'pendiente', '{}'),
  (86, 'Equipo: el local llega a la meta del día', 2, 'todos', 'equipo_meta', '{"pct": 100}'),
  (87, 'Equipo: el local pasa la meta del día por 20 %', 3, 'todos', 'equipo_meta', '{"pct": 120}'),
  (88, 'Equipo: entre todas venden 15 postres', 1, 'todos', 'equipo_unidades', '{"n": 15, "cat": "Postres"}'),
  (89, 'Equipo: entre todas venden 30 postres', 3, 'fuertes', 'equipo_unidades', '{"n": 30, "cat": "Postres"}'),
  (90, 'Equipo: ninguna mesa pasa 10 minutos sin atender en todo el día', 2, 'todos', 'pendiente', '{}'),
  (91, 'Racha: 3 días seguidos cumpliendo la misión fácil', 2, 'todos', 'pendiente', '{}'),
  (92, 'Racha: 5 días seguidos con al menos una misión', 3, 'todos', 'pendiente', '{}'),
  (93, 'Racha: una semana sin anulaciones por error', 3, 'todos', 'pendiente', '{}'),
  (94, 'Vende más que ayer', 1, 'todos', 'vs_ayer', '{}'),
  (95, 'Atiende 3 mesas fuera de tu área', 1, 'fuertes', 'pendiente', '{}'),
  (96, 'Cobra 20 comandas sin anular ningún cobro', 1, 'todos', 'pendiente', '{}'),
  (97, 'Cierre de caja con diferencia menor a Ref 1', 2, 'todos', 'pendiente', '{}'),
  (98, 'Registra los datos de 5 clientes al cobrar', 1, 'todos', 'clientes_nuevos', '{"n": 5}'),
  (99, 'Despacha 5 pedidos de delivery propio', 2, 'todos', 'delivery', '{"n": 5}'),
  (100, 'Cierra la caja sin pedidos abiertos y con todos los para llevar entregados', 1, 'todos', 'pendiente', '{}')
on conflict (numero) do nothing;

-- Misiones de caja que dependen de la cajera (auditoría 25/11, e3: tenían 13 y 6 no se podían cumplir): las cuentas que
-- cobra, los datos del cliente al cobrar y los pedidos para llevar. Nacen apagadas como las demás; misiones-elegidas.sql
-- las prende en una base nueva y en producción las prende supabase/datos-misiones-cajeras.sql (una sola vez). Los números
-- 102 a 107 quedan para las que propuso el documento del 24/11 (rev 821) y el dueño todavía no decidió.
insert into public.mis_catalogo (numero, texto, nivel, dias, tipo, params, para) values
  (108, 'Cobra 12 cuentas en el turno', 1, 'todos', 'cobradas', '{"n": 12}', 'cajeras'),
  (109, 'Cobra 4 pedidos para llevar', 1, 'todos', 'cobradas', '{"n": 4, "kind": "llevar"}', 'cajeras'),
  (110, 'Cobra 20 cuentas en el turno', 2, 'todos', 'cobradas', '{"n": 20}', 'cajeras'),
  (111, 'Anota los datos del cliente en 15 cuentas que cobres', 2, 'todos', 'cobradas', '{"n": 15, "cliente": true}', 'cajeras'),
  (112, 'Cobra 30 cuentas en el turno', 3, 'fuertes', 'cobradas', '{"n": 30}', 'cajeras'),
  (113, 'Datos del cliente en 9 de cada 10 cuentas que cobres (mínimo 15)', 3, 'todos', 'cobradas_datos', '{"pct": 90, "minimo": 15}', 'cajeras')
on conflict (numero) do nothing;
-- Juntar permisos para las promos por WhatsApp antes de mandarlas (Edgar, 9/12: el 15 % de los clientes lo había dado):
-- todos los días es la misión fácil de las cajeras (la «frecuencia» 100 la pone primera en su sorteo), 3 permisos nuevos.
-- Nace prendida (Edgar la aprobó); si después se apaga desde Gestión, volver a aplicar este archivo no la prende.
insert into public.mis_catalogo (numero, texto, nivel, dias, tipo, params, activa, para) values
  (115, 'Consigue que 3 clientes acepten las promos por WhatsApp', 1, 'todos', 'permisos_wa', '{"n": 3, "frecuencia": 100}', true, 'cajeras')
on conflict (numero) do nothing;

-- Premios de la máquina para empezar (doc «Economía de puntos y estrellas», 25/11): 2 fijas, 7 que rotan cada lunes
-- (5 unidades por semana) y 2 premium. Los puntos de aquí son de referencia: los de la carta cuestan su precio ÷ $0,25.
insert into public.tienda_items (nombre, puntos, dish_id, variant, orden, ventana, por_semana)
select x.nombre, x.puntos, d.id, x.variant, x.orden, x.ventana, x.por_semana
from (values ('Refresco', 5, 'Refresco', 'Lata', 1, 'fija', null::int), ('Taiyaki', 5, 'Taiyaki', '', 2, 'fija', null),
             ('Té Verde', 3, 'Té Verde', '', 3, 'rota', 5), ('Jugo Sakura', 4, 'Jugo Sakura', '', 4, 'rota', 5),
             ('Limonada rosa', 4, 'Limonada rosa', '', 5, 'rota', 5), ('Dorayaki', 6, 'Dorayaki', '', 6, 'rota', 5),
             ('Bubble Tea', 8, 'Bubble Tea', '', 7, 'rota', 5), ('Gyozas', 10, 'Gyozas', '', 8, 'rota', 5),
             ('Dangos', 10, 'Dangos', '', 9, 'rota', 5),
             ('Milk Tea', 10, 'Milk Tea', '', 10, 'premium', null), ('Amaterasu', 20, 'Amaterasu', 'Peq', 11, 'premium', null))
     x(nombre, puntos, plato, variant, orden, ventana, por_semana)
join public.dishes d on d.name = x.plato
where not exists (select 1 from public.tienda_items) and not exists (select 1 from public.pos_kv where key = 'tienda_sembrada')
on conflict (nombre) do nothing;
insert into public.pos_kv (key, value) values ('tienda_sembrada', jsonb_build_object('fecha', current_date)) on conflict (key) do nothing;
