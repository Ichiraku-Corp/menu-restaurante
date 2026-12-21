-- ============================================================================
-- Drops de las mesas · Fase 1 (aprobada por el dueño en la app el 9/12/2026; diseño en el documento «Sistema de drops de
-- las mesas — Fase 1»). Cada comanda cobrada suelta cartas en la mochila de la maid que abrió la mesa: ingredientes de la
-- lista de su zona (Tokio, Feria o Edo), páginas del libro de recetas y packs. Con las cartas se cocinan platos de comida
-- japonesa (los del libro, no un calco de los del menú del local), se venden por puntos (tope semanal) y se abren packs. Va después de misiones.sql (usa mis_*, com_*, tienda_*).
-- Nunca frena un cobro, una opinión ni una misión: todo lo de drops que falle se ignora.
-- ============================================================================

-- ---------------------------------------------------------------- Ajustes (pos_kv 'drops'; Gestión › Misiones)
-- botin (Edgar, 10/12): cada punto de botín de la comanda vale «por_punto» % de chance (la mesa empieza en 0) y la chance
-- llega hasta «tope» (más de 100 %: botín seguro y lo que sobra es la chance de un 2.º). «tope_tiradas_dia»: mesas con botín
-- por día de cada maid. dist: de cada botín, qué es (suma 1): común 64,5 %, poco común 22 %, pack 5 %, página 7 %, raro 1 %
-- y legendario 0,5 % (1 de cada 200 botines). Parte 10 (Edgar, 14/12): la página pasó de 1,5 % a 7 % y sale de los comunes
-- (antes 70 %). Edgar, 15/12 (encuestas por WhatsApp): la página sube a 20 % y entran los tokens directos, 10 % (de 1 a 5
-- tokens al azar, «tokens_botin»), los dos sacados del común (64,5 → 41,5 %). Características de cada ingrediente que cae: 1 de cada «neon», «dorado» y «especial». Valores en tercios de
-- punto (común = 1 punto cada 3). «factor_plato»: el plato cocinado vale esas veces lo que valen sus ingredientes al venderlos
-- (Parte 10: 2). «venta_packs»: los packs que no se venden a la mitad de lo que cuestan, sino por lo que traen (Parte 10: Chef 7,
-- Special 7 e Idol 10 tokens, así abrirlos vale más que venderlos cerrados). (base, tope_suerte, minimo, cada, max_monto,
-- dias_cinco y cofre_pack eran del sistema de antes: ya no se usan.)
create or replace function public.drp_ajustes() returns jsonb
language sql stable security definer set search_path = public as $$
  select '{"activo": true, "base": 0.20, "tope_suerte": 0.40, "tope_tiradas_dia": 30, "minimo": 8, "cada": 20, "max_monto": 4,
           "dist": {"comun": 0.415, "poco": 0.22, "pack": 0.05, "pagina": 0.20, "tokens": 0.10, "raro": 0.01, "leg": 0.005},
           "tokens_botin": {"min": 1, "max": 5},
           "neon": 50, "dorado": 100, "especial": 200, "tope_semana": 0, "factor_plato": 2,
           "venta_packs": {"pack-chef": 7, "pack-special": 7, "pack-idol": 10},
           "pack_mesa": {"zona": 90, "chef": 6, "brillante": 3, "legendario": 1}, "cofre_pack": 20,
           "tienda_por_fila": 3, "dias_cinco": 2,
           "mochila": {"base": 10, "por_nivel": 2, "mejora": 4, "precios": [15, 30, 50]},
           "cocina": {"quema": 60, "mejora": 10, "suerte": 10, "piso": 10, "precios": [25, 50, 75], "cada_dias": 3},
           "botin": {"por_punto": 1, "tope": 200},
           "cuantos": {"1": 70, "2": 19, "3": 10, "5": 1},
           "fichas": {"chance": 15}, "pack_potenciador": 10,
           "barra": {"activa": true, "efecto": true, "sin_efecto": []}}'::jsonb
         || coalesce((select value from public.pos_kv where key = 'drops'), '{}'::jsonb)
$$;

-- ---------------------------------------------------------------- Catálogo
-- tipo: ingrediente (cae en las mesas), receta (página del libro), plato (lo que se cocina), pack (se abre), ficha (la ficha de
-- póker que abre un juego gratis: Parte 4)
create table if not exists public.drp_items (
  id        text primary key,
  tipo      text not null check (tipo in ('ingrediente', 'receta', 'plato', 'pack', 'ficha')),
  nombre    text not null,
  rareza    text not null default 'comun' check (rareza in ('comun', 'poco', 'raro', 'leg')),
  zona      text check (zona in ('tokio', 'feria', 'edo')),
  tercios   int not null default 0 check (tercios >= 0),   -- lo que vale en la tienda, en tercios de punto
  precio    int check (precio is null or precio between 1 and 1000),   -- lo que cuesta en la expendedora (packs e ingredientes)
  base      text,                                          -- raro o legendario: el ingrediente normal al que reemplaza
  receta    text,                                          -- receta o plato: de qué receta es
  icono     text not null default '',
  insumos   text not null default '',                      -- de qué insumos reales sale (lo ve la maid en la carta)
  orden     int not null default 0,
  activo    boolean not null default true);
alter table public.drp_items enable row level security;

-- Recetas del juego: platos de comida japonesa con los ingredientes del juego (Edgar, 9/12: «no son un calco de los
-- mismos platos de acá»; los platos del local solo están en la expendedora)
create table if not exists public.drp_recetas (
  id           text primary key,
  nombre       text not null,
  dish_id      bigint references public.dishes(id) on delete set null,
  ingredientes jsonb not null,                             -- [{"item": "fideos", "n": 1}, …]
  orden        int not null default 0,
  activa       boolean not null default true);
alter table public.drp_recetas enable row level security;

-- Las cartas de cada maid. Una fila por carta (la tablet las agrupa). estado: mochila, vendida, usada (se cocinó o se
-- abrió el pack), anulada (la comanda que la dio se anuló).
create table if not exists public.drp_cartas (
  id          bigserial primary key,
  employee_id bigint not null references public.employees(id) on delete cascade,
  item_id     text not null references public.drp_items(id),
  acabado     text not null default '' check (acabado in ('', 'neon', 'dorado', 'especial')),
  tercios     int not null default 0,                      -- lo que vale al venderla (el plato guarda el suyo)
  origen      text not null check (origen in ('mesa', 'cinco', 'cofre', 'pack', 'tienda', 'cocina', 'especial', 'prueba', 'ficha')),
  order_id    bigint references public.pos_orders(id) on delete set null,
  tirada_id   bigint,
  estado      text not null default 'mochila' check (estado in ('mochila', 'vendida', 'usada', 'anulada', 'perdida', 'quemada')),
  visto       boolean not null default false,
  datos       jsonb not null default '{}'::jsonb,
  at          timestamptz not null default now(),
  usado_at    timestamptz);
create index if not exists drp_cartas_emp on public.drp_cartas (employee_id, estado);
create index if not exists drp_cartas_orden on public.drp_cartas (order_id) where order_id is not null;
alter table public.drp_cartas enable row level security;

-- Las páginas del libro de cada maid
create table if not exists public.drp_libro (
  employee_id bigint not null references public.employees(id) on delete cascade,
  receta_id   text not null references public.drp_recetas(id),
  at          timestamptz not null default now(),
  primary key (employee_id, receta_id));
alter table public.drp_libro enable row level security;

-- Cada vez que se tira: de qué comanda, cuántas tiradas, con qué suerte y qué salió (para revisar y para no repetir)
create table if not exists public.drp_tiradas (
  id          bigserial primary key,
  employee_id bigint not null references public.employees(id) on delete cascade,
  order_id    bigint references public.pos_orders(id) on delete set null,
  logro_id    bigint,
  fecha       date not null,
  motivo      text not null check (motivo in ('mesa', 'cinco', 'cofre', 'prueba')),
  zona        text,
  n           int not null,
  suerte      numeric not null,
  resultado   jsonb not null default '[]'::jsonb,
  at          timestamptz not null default now());
create unique index if not exists drp_tiradas_una on public.drp_tiradas (order_id, motivo) where order_id is not null;
-- Botín por mesa (Edgar, 10/12): los puntos y la chance con que se tiró; avisado = la tablet ya dijo «sin botín»
alter table public.drp_tiradas add column if not exists puntos numeric;
alter table public.drp_tiradas add column if not exists chance numeric;
alter table public.drp_tiradas add column if not exists avisado boolean not null default true;
create index if not exists drp_tiradas_sin_avisar on public.drp_tiradas (employee_id) where not avisado;
-- Los puntos de botín de un plato se pueden fijar a mano (Gestión); sin fijar, salen del precio
alter table public.dishes add column if not exists botin smallint;
alter table public.dishes drop constraint if exists dishes_botin_check;
alter table public.dishes add constraint dishes_botin_check check (botin is null or botin between 0 and 20);
create unique index if not exists drp_tiradas_cofre on public.drp_tiradas (logro_id) where logro_id is not null;
create index if not exists drp_tiradas_emp on public.drp_tiradas (employee_id, fecha);
alter table public.drp_tiradas enable row level security;

-- Ventas a la expendedora (para el tope semanal; los puntos van a mis_puntos)
create table if not exists public.drp_ventas (
  id          bigserial primary key,
  employee_id bigint not null references public.employees(id) on delete cascade,
  carta_id    bigint not null references public.drp_cartas(id) on delete cascade,
  tercios     int not null,
  puntos      int not null,
  semana      date not null,
  at          timestamptz not null default now());
create index if not exists drp_ventas_emp on public.drp_ventas (employee_id, semana);
alter table public.drp_ventas enable row level security;

-- Compras de la expendedora del día (cada oferta, una vez por maid y por día; con «Cambiar», una vez por vuelta de la máquina)
create table if not exists public.drp_compras (
  id          bigserial primary key,
  employee_id bigint not null references public.employees(id) on delete cascade,
  fecha       date not null,
  fila        text not null check (fila in ('comida', 'objetos', 'ingredientes', 'packs')),
  slot        int not null check (slot between 1 and 9),
  ref         text not null,
  puntos      int not null default 0,
  at          timestamptz not null default now(),
  cambio      int not null default 0 check (cambio >= 0),   -- la vuelta de la máquina en que la compró (0 = la del día; Parte 5)
  constraint drp_compras_vuelta_key unique (employee_id, fecha, fila, slot, cambio));
alter table public.drp_compras enable row level security;
-- (Parte 5) Las bases de antes: la columna de la vuelta y la unicidad por vuelta, en vez de una compra por casilla y por día
alter table public.drp_compras add column if not exists cambio int not null default 0 check (cambio >= 0);
alter table public.drp_compras drop constraint if exists drp_compras_employee_id_fecha_fila_slot_key;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.drp_compras'::regclass and conname = 'drp_compras_vuelta_key') then
    alter table public.drp_compras add constraint drp_compras_vuelta_key unique (employee_id, fecha, fila, slot, cambio);
  end if;
end $$;

-- «Cambiar» la máquina (Parte 5; Edgar, 13/12: sin límite, 5 tokens cada vez): una fila por vuelta. La maid que cambió ve
-- otros potenciadores, ingredientes y packs hasta que empieza el día siguiente; las demás siguen con la máquina del día.
create table if not exists public.drp_cambios (
  id          bigserial primary key,
  employee_id bigint not null references public.employees(id) on delete cascade,
  fecha       date not null,
  vuelta      int not null check (vuelta >= 1),
  puntos      int not null default 0 check (puntos >= 0),
  at          timestamptz not null default now(),
  unique (employee_id, fecha, vuelta));
alter table public.drp_cambios enable row level security;

-- ---------------------------------------------------------------- Lo que hay (se puede volver a correr: actualiza)
insert into public.drp_items (id, tipo, nombre, rareza, zona, tercios, base, icono, insumos, orden) values
  ('fideos', 'ingrediente', 'Fideos', 'comun', 'tokio', 1, null, 'fideos', 'Fideos', 10),
  ('cebollin', 'ingrediente', 'Cebollín', 'comun', 'tokio', 1, null, 'cebollin', 'Cebollín', 11),
  ('huevo', 'ingrediente', 'Huevo', 'comun', 'tokio', 1, null, 'huevo', 'Huevo', 12),
  ('maiz', 'ingrediente', 'Maíz', 'comun', 'tokio', 1, null, 'maiz', 'Maíz en lata', 13),
  ('tocineta', 'ingrediente', 'Tocineta', 'comun', 'tokio', 1, null, 'cerdo', 'Tocineta', 14),
  ('caldo', 'ingrediente', 'Caldo', 'poco', 'tokio', 3, null, 'caldo', 'Caldo', 15),
  ('cerdo', 'ingrediente', 'Cerdo', 'poco', 'tokio', 3, null, 'cerdo', 'Lomo de cerdo, panceta', 16),
  ('naruto', 'ingrediente', 'Naruto', 'poco', 'tokio', 3, null, 'naruto', 'Naruto maki', 17),
  ('caldo-12h', 'ingrediente', 'Caldo de 12 horas', 'raro', 'tokio', 15, 'caldo', 'caldo', 'Versión premium del caldo', 18),
  ('chashu', 'ingrediente', 'Chashu flameado', 'raro', 'tokio', 15, 'cerdo', 'cerdo', 'Versión premium del cerdo', 19),
  ('huevo-marinado', 'ingrediente', 'Huevo marinado perfecto', 'raro', 'tokio', 15, 'huevo', 'huevo', 'Versión premium del huevo', 20),
  ('caldo-eterno', 'ingrediente', 'Caldo eterno', 'leg', 'tokio', 45, 'caldo', 'caldo', 'Versión premium del caldo', 21),
  ('fideos-mano', 'ingrediente', 'Fideos hechos a mano', 'leg', 'tokio', 45, 'fideos', 'fideos', 'Versión premium de los fideos', 22),
  ('cerdo-iberico', 'ingrediente', 'Cerdo ibérico', 'leg', 'tokio', 45, 'cerdo', 'cerdo', 'Versión premium del cerdo', 23),
  ('azucar', 'ingrediente', 'Azúcar', 'comun', 'feria', 1, null, 'azucar', 'Azúcar', 30),
  ('fruta', 'ingrediente', 'Fruta', 'comun', 'feria', 1, null, 'fruta', 'Mora, parchita, limón', 31),
  ('leche', 'ingrediente', 'Leche', 'comun', 'feria', 1, null, 'leche', 'Leche en polvo, chantilly', 32),
  ('te', 'ingrediente', 'Té', 'comun', 'feria', 1, null, 'te', 'Té verde', 33),
  ('relleno-dulce', 'ingrediente', 'Relleno dulce', 'poco', 'feria', 3, null, 'relleno', 'Untable', 34),
  ('masa-taiyaki', 'ingrediente', 'Masa de taiyaki', 'poco', 'feria', 3, null, 'taiyaki', 'Taiyaki base', 35),
  ('harina-arroz', 'ingrediente', 'Harina de arroz', 'poco', 'feria', 3, null, 'harina', 'Harina de arroz glutinoso', 36),
  ('matcha', 'ingrediente', 'Matcha ceremonial', 'raro', 'feria', 15, 'te', 'te', 'Versión premium del té', 37),
  ('mora-silvestre', 'ingrediente', 'Mora silvestre', 'raro', 'feria', 15, 'fruta', 'fruta', 'Versión premium de la fruta', 38),
  ('sakura-eterna', 'ingrediente', 'Sakura eterna', 'leg', 'feria', 45, 'fruta', 'fruta', 'Versión premium de la fruta', 39),
  -- Parte 6 (Edgar 13/12): los ingredientes nuevos de los platos del menú, los 5 comunes
  ('cafe', 'ingrediente', 'Café', 'comun', 'feria', 1, null, 'cafe', 'Café', 40),
  ('tapioca', 'ingrediente', 'Tapioca', 'comun', 'feria', 1, null, 'tapioca', 'Perlas de tapioca', 41),
  ('jamaica', 'ingrediente', 'Flor de jamaica', 'comun', 'feria', 1, null, 'jamaica', 'Flor de jamaica', 42),
  ('arroz', 'ingrediente', 'Arroz', 'comun', 'edo', 1, null, 'arroz', 'Arroz de sushi, arroz', 50),
  ('nori', 'ingrediente', 'Nori', 'comun', 'edo', 1, null, 'nori', 'Alga nori, alga para sushi', 51),
  ('salsas', 'ingrediente', 'Salsas', 'comun', 'edo', 1, null, 'salsas', 'Agridulce, mayonesa, siracha, mostaza, chile, aceite de sésamo', 52),
  ('pollo', 'ingrediente', 'Pollo', 'comun', 'edo', 1, null, 'pollo', 'Milanesa de pollo', 53),
  ('verduras', 'ingrediente', 'Verduras', 'comun', 'edo', 1, null, 'verduras', 'Cebolla, pimentón, zanahoria, chop suey, ajo, pepino, aguacate', 54),
  ('queso', 'ingrediente', 'Queso', 'comun', 'edo', 1, null, 'queso', 'Mozzarella, cheddar, queso crema', 55),
  ('empanizado', 'ingrediente', 'Empanizado', 'comun', 'edo', 1, null, 'empanizado', 'Panko, harina de trigo, maicena', 56),
  ('camaron', 'ingrediente', 'Camarón', 'poco', 'edo', 3, null, 'camaron', 'Camarones, langostinos', 57),
  ('masa-gyoza', 'ingrediente', 'Masa de gyoza', 'poco', 'edo', 3, null, 'gyoza', 'Gyozas caseras', 58),
  ('camaron-tempura', 'ingrediente', 'Camarón tempura', 'raro', 'edo', 15, 'camaron', 'camaron', 'Versión premium del camarón', 59),
  ('gyoza-artesanal', 'ingrediente', 'Masa de gyoza artesanal', 'raro', 'edo', 15, 'masa-gyoza', 'gyoza', 'Versión premium de la masa de gyoza', 60),
  ('arroz-koshihikari', 'ingrediente', 'Arroz koshihikari', 'leg', 'edo', 45, 'arroz', 'arroz', 'Versión premium del arroz', 61),
  ('papa', 'ingrediente', 'Papa', 'comun', 'edo', 1, null, 'papa', 'Papa', 62),
  ('platano', 'ingrediente', 'Plátano', 'comun', 'edo', 1, null, 'platano', 'Plátano maduro', 63)
on conflict (id) do update set tipo = excluded.tipo, nombre = excluded.nombre, rareza = excluded.rareza, zona = excluded.zona,
  base = excluded.base, icono = excluded.icono, insumos = excluded.insumos, orden = excluded.orden;   -- (el valor de venta se cambia en Gestión: no se pisa)

-- Ingredientes sueltos en la expendedora: el precio en tokens (se venden a la mitad, hacia arriba: Parte 9, más abajo). Parte 9
-- (Edgar, 13/12): el común cuesta 2 y el poco común 3, para que se vendan en 1 y en 2 (en producción: datos-parte9.sql)
update public.drp_items set precio = case rareza when 'comun' then 2 when 'poco' then 3 when 'raro' then 8 else 25 end
where tipo = 'ingrediente' and precio is null;

-- Los 16 platos del libro (Edgar los aprobó el 9/12): ramen y fideos, arroz y sushi, fritos, y dulces y bebidas. Entre todos
-- usan los 24 ingredientes normales (los premium sirven en lugar de su normal).
insert into public.drp_recetas (id, nombre, dish_id, ingredientes, orden)
select x.id, x.nombre, null, x.ing::jsonb, x.orden from (values
  ('ramen-shoyu', 'Ramen shoyu', '[{"item": "fideos", "n": 1}, {"item": "caldo", "n": 1}, {"item": "cerdo", "n": 1}, {"item": "naruto", "n": 1}, {"item": "cebollin", "n": 1}]', 1),
  ('ramen-miso', 'Ramen de miso', '[{"item": "fideos", "n": 1}, {"item": "caldo", "n": 1}, {"item": "maiz", "n": 1}, {"item": "tocineta", "n": 1}, {"item": "huevo", "n": 1}]', 2),
  ('yakisoba', 'Yakisoba', '[{"item": "fideos", "n": 1}, {"item": "verduras", "n": 1}, {"item": "cerdo", "n": 1}, {"item": "salsas", "n": 1}]', 3),
  ('onigiri', 'Onigiri', '[{"item": "arroz", "n": 1}, {"item": "nori", "n": 1}, {"item": "salsas", "n": 1}]', 4),
  ('maki-roll', 'Maki roll', '[{"item": "arroz", "n": 1}, {"item": "nori", "n": 1}, {"item": "camaron", "n": 1}, {"item": "queso", "n": 1}]', 5),
  ('oyakodon', 'Oyakodon', '[{"item": "arroz", "n": 1}, {"item": "pollo", "n": 1}, {"item": "huevo", "n": 1}, {"item": "cebollin", "n": 1}]', 6),
  ('katsudon', 'Katsudon', '[{"item": "arroz", "n": 1}, {"item": "cerdo", "n": 1}, {"item": "huevo", "n": 1}, {"item": "empanizado", "n": 1}]', 7),
  ('gyozas', 'Gyozas', '[{"item": "masa-gyoza", "n": 1}, {"item": "cerdo", "n": 1}, {"item": "verduras", "n": 1}]', 8),
  ('karaage', 'Karaage', '[{"item": "pollo", "n": 1}, {"item": "empanizado", "n": 1}, {"item": "salsas", "n": 1}]', 9),
  ('ebi-tempura', 'Ebi tempura', '[{"item": "camaron", "n": 1}, {"item": "empanizado", "n": 1}, {"item": "verduras", "n": 1}]', 10),
  ('okonomiyaki', 'Okonomiyaki', '[{"item": "empanizado", "n": 1}, {"item": "verduras", "n": 1}, {"item": "tocineta", "n": 1}, {"item": "huevo", "n": 1}, {"item": "salsas", "n": 1}]', 11),
  ('taiyaki', 'Taiyaki', '[{"item": "masa-taiyaki", "n": 1}, {"item": "relleno-dulce", "n": 1}]', 12),
  ('dango', 'Dango', '[{"item": "harina-arroz", "n": 1}, {"item": "azucar", "n": 1}, {"item": "relleno-dulce", "n": 1}]', 13),
  ('mochi-fresa', 'Mochi de fresa', '[{"item": "harina-arroz", "n": 1}, {"item": "fruta", "n": 1}, {"item": "relleno-dulce", "n": 1}]', 14),
  ('matcha-latte', 'Matcha latte', '[{"item": "te", "n": 1}, {"item": "leche", "n": 1}, {"item": "azucar", "n": 1}]', 15),
  ('purin', 'Purin', '[{"item": "huevo", "n": 1}, {"item": "leche", "n": 1}, {"item": "azucar", "n": 1}]', 16)) x(id, nombre, ing, orden)
on conflict (id) do update set nombre = excluded.nombre, ingredientes = excluded.ingredientes, orden = excluded.orden, activa = true;
-- (Las 4 recetas de antes que eran platos del menú se fueron el 9/12; en la Parte 6 vuelven todos los platos del menú, abajo.)

-- Parte 6 (Edgar 13/12, lista aprobada «Sí, todas así»): los platos del menú en el recetario, cada uno enlazado a su plato de la
-- carta (por nombre y categoría). Las 16 genéricas se quedan; Gyozas, Taiyaki y Dangos, que ya estaban en el libro, pasan a ser
-- las del menú (abajo). Sin el plato en la carta, la receta queda igual, sin enlace; si después el plato cambia de nombre en
-- Gestión, instalar de nuevo no le quita el enlace (y si se borra el plato, la receta queda sin enlace: on delete set null).
insert into public.drp_recetas (id, nombre, dish_id, ingredientes, orden)
select x.id, x.nombre, (select d.id from public.dishes d join public.categories c on c.id = d.category_id
                        where d.name = x.nombre and c.name = x.cat order by d.id limit 1), x.ing::jsonb, x.orden from (values
  ('pollo-saiyan', 'Pollo Saiyan', 'Entradas', '[{"item": "pollo", "n": 1}, {"item": "empanizado", "n": 1}, {"item": "salsas", "n": 1}, {"item": "azucar", "n": 1}]', 20),
  ('pollo-kobayashi', 'Pollo Kobayashi', 'Entradas', '[{"item": "pollo", "n": 1}, {"item": "empanizado", "n": 1}, {"item": "salsas", "n": 1}, {"item": "fruta", "n": 1}]', 21),
  ('pollo-kyojuro', 'Pollo Kyojuro', 'Entradas', '[{"item": "pollo", "n": 1}, {"item": "empanizado", "n": 1}, {"item": "salsas", "n": 2}]', 22),
  ('imo-mochi', 'Imo mochi', 'Entradas', '[{"item": "papa", "n": 1}, {"item": "queso", "n": 1}, {"item": "empanizado", "n": 1}]', 23),
  ('asuka-corn-dog', 'Asuka Corn Dog', 'Entradas', '[{"item": "cerdo", "n": 1}, {"item": "empanizado", "n": 1}, {"item": "papa", "n": 1}]', 24),
  ('amaterasu', 'Amaterasu', 'Especiales', '[{"item": "fideos", "n": 1}, {"item": "pollo", "n": 1}, {"item": "huevo", "n": 1}, {"item": "tocineta", "n": 1}, {"item": "queso", "n": 1}]', 26),
  ('kyubi', 'Kyubi', 'Especiales', '[{"item": "arroz", "n": 1}, {"item": "pollo", "n": 1}, {"item": "masa-gyoza", "n": 1}, {"item": "maiz", "n": 1}, {"item": "cebollin", "n": 1}]', 27),
  ('tteokbokki', 'Tteokbokki', 'Especiales', '[{"item": "harina-arroz", "n": 1}, {"item": "salsas", "n": 1}, {"item": "tocineta", "n": 1}, {"item": "queso", "n": 1}]', 28),
  ('ramen-hokage', 'Hokage', 'Ramen', '[{"item": "fideos", "n": 1}, {"item": "caldo", "n": 1}, {"item": "cerdo", "n": 1}, {"item": "pollo", "n": 1}, {"item": "camaron", "n": 1}, {"item": "naruto", "n": 1}]', 30),
  ('ramen-tonkotsu', 'Tonkotsu', 'Ramen', '[{"item": "fideos", "n": 1}, {"item": "caldo", "n": 1}, {"item": "cerdo", "n": 1}, {"item": "naruto", "n": 1}, {"item": "nori", "n": 1}]', 31),
  ('ramen-kakashi', 'Kakashi', 'Ramen', '[{"item": "fideos", "n": 1}, {"item": "caldo", "n": 1}, {"item": "pollo", "n": 1}, {"item": "huevo", "n": 1}, {"item": "nori", "n": 1}]', 32),
  ('ramen-kisame', 'Kisame', 'Ramen', '[{"item": "fideos", "n": 1}, {"item": "caldo", "n": 1}, {"item": "camaron", "n": 1}, {"item": "empanizado", "n": 1}, {"item": "huevo", "n": 1}]', 33),
  ('ramen-chilly', 'Chilly D Ace', 'Ramen', '[{"item": "fideos", "n": 1}, {"item": "caldo", "n": 1}, {"item": "pollo", "n": 1}, {"item": "verduras", "n": 1}, {"item": "salsas", "n": 1}]', 34),
  ('ramen-teuchi', 'Teuchi', 'Ramen', '[{"item": "fideos", "n": 1}, {"item": "caldo", "n": 1}, {"item": "tocineta", "n": 1}, {"item": "verduras", "n": 1}, {"item": "naruto", "n": 1}]', 35),
  ('ramen-sanji', 'Sanji', 'Ramen', '[{"item": "fideos", "n": 1}, {"item": "caldo", "n": 1}, {"item": "pollo", "n": 1}, {"item": "empanizado", "n": 1}, {"item": "verduras", "n": 1}]', 36),
  ('ramen-luffy', 'Luffy', 'Ramen', '[{"item": "fideos", "n": 1}, {"item": "caldo", "n": 1}, {"item": "cerdo", "n": 1}, {"item": "huevo", "n": 1}, {"item": "maiz", "n": 1}]', 37),
  ('ramen-rengoku', 'Rengoku', 'Ramen', '[{"item": "fideos", "n": 1}, {"item": "caldo", "n": 1}, {"item": "cebollin", "n": 1}, {"item": "pollo", "n": 1}]', 38),
  ('gompachiroll', 'Gompachiroll', 'Sushi', '[{"item": "arroz", "n": 1}, {"item": "nori", "n": 1}, {"item": "verduras", "n": 1}, {"item": "queso", "n": 1}, {"item": "huevo", "n": 1}]', 40),
  ('all-blue-roll', 'All Blue Roll', 'Sushi', '[{"item": "arroz", "n": 1}, {"item": "nori", "n": 1}, {"item": "tocineta", "n": 1}, {"item": "queso", "n": 1}, {"item": "platano", "n": 1}]', 41),
  ('roll-agatsuma', 'Roll Agatsuma', 'Sushi', '[{"item": "arroz", "n": 1}, {"item": "platano", "n": 1}, {"item": "tocineta", "n": 1}, {"item": "queso", "n": 1}, {"item": "empanizado", "n": 1}]', 42),
  ('tokyo-tiramisu', 'Tokyo Tiramisú', 'Postres', '[{"item": "masa-taiyaki", "n": 1}, {"item": "cafe", "n": 1}, {"item": "leche", "n": 1}, {"item": "azucar", "n": 1}]', 44),
  ('fruit-sandu', 'Fruit Sandu', 'Postres', '[{"item": "fruta", "n": 1}, {"item": "leche", "n": 1}, {"item": "azucar", "n": 1}]', 45),
  ('dorayaki', 'Dorayaki', 'Postres', '[{"item": "masa-taiyaki", "n": 1}, {"item": "relleno-dulce", "n": 1}, {"item": "huevo", "n": 1}]', 46),
  ('japan-cake', 'Japan Cake', 'Postres', '[{"item": "masa-taiyaki", "n": 1}, {"item": "azucar", "n": 1}, {"item": "leche", "n": 1}]', 47),
  ('mochi', 'Mochi', 'Postres', '[{"item": "harina-arroz", "n": 1}, {"item": "relleno-dulce", "n": 1}, {"item": "leche", "n": 1}]', 48),
  ('limonada-rosa', 'Limonada rosa', 'Bebidas', '[{"item": "fruta", "n": 2}, {"item": "azucar", "n": 1}]', 50),
  ('jugo-natural', 'Jugo Natural', 'Bebidas', '[{"item": "fruta", "n": 1}, {"item": "azucar", "n": 1}]', 51),
  ('bubble-tea', 'Bubble Tea', 'Bebidas', '[{"item": "te", "n": 1}, {"item": "azucar", "n": 1}, {"item": "tapioca", "n": 1}]', 52),
  ('milk-tea', 'Milk Tea', 'Bebidas', '[{"item": "te", "n": 1}, {"item": "leche", "n": 1}, {"item": "tapioca", "n": 1}, {"item": "azucar", "n": 1}]', 53),
  ('te-verde', 'Té Verde', 'Bebidas', '[{"item": "te", "n": 2}]', 54),
  ('jugo-sakura', 'Jugo Sakura', 'Bebidas', '[{"item": "jamaica", "n": 1}, {"item": "fruta", "n": 1}, {"item": "azucar", "n": 1}]', 55)) x(id, nombre, cat, ing, orden)
on conflict (id) do update set nombre = excluded.nombre, dish_id = coalesce(excluded.dish_id, drp_recetas.dish_id),
  ingredientes = excluded.ingredientes, orden = excluded.orden, activa = true;
update public.drp_recetas r set dish_id = z.dish
from (select x.id, (select d.id from public.dishes d join public.categories c on c.id = d.category_id
                    where d.name = x.plato and c.name = x.cat order by d.id limit 1) as dish
      from (values ('gyozas', 'Gyozas', 'Entradas'), ('taiyaki', 'Taiyaki', 'Postres'), ('dango', 'Dangos', 'Postres')) x(id, plato, cat)) z
where r.id = z.id and z.dish is not null and r.dish_id is distinct from z.dish;

-- Cada receta tiene su página (para el libro) y su plato (lo que se cocina). Página repetida: se vende; vale más la receta
-- que lleva más ingredientes (2 o 3: 1 punto; 4: 2 puntos; 5: 3 puntos).
insert into public.drp_items (id, tipo, nombre, rareza, tercios, receta, icono, orden)
select 'receta-' || r.id, 'receta', 'Receta: ' || r.nombre, 'poco',
       case when jsonb_array_length(r.ingredientes) >= 5 then 9 when jsonb_array_length(r.ingredientes) = 4 then 6 else 3 end, r.id, 'pagina', 100 + r.orden
from public.drp_recetas r where r.activa
on conflict (id) do update set nombre = excluded.nombre, tercios = excluded.tercios, receta = excluded.receta, orden = excluded.orden;
insert into public.drp_items (id, tipo, nombre, rareza, receta, icono, orden)
select 'plato-' || r.id, 'plato', r.nombre, 'comun', r.id, 'plato', 200 + r.orden from public.drp_recetas r where r.activa
on conflict (id) do update set nombre = excluded.nombre, receta = excluded.receta, orden = excluded.orden;

insert into public.drp_items (id, tipo, nombre, rareza, zona, precio, icono, orden) values
  ('pack-tokio', 'pack', 'Tokio pack', 'poco', 'tokio', 15, 'pack-tokio', 300),     -- desde 15 tokens (Parte 3, Edgar 12/12)
  ('pack-dessert', 'pack', 'Dessert pack', 'poco', 'feria', 15, 'pack-dessert', 301),
  ('pack-edo', 'pack', 'Edo pack', 'poco', 'edo', 15, 'pack-edo', 302),
  ('pack-chef', 'pack', 'Chef pack', 'poco', null, 20, 'pack-chef', 303),
  ('pack-special', 'pack', 'Special pack', 'raro', null, 25, 'pack-special', 304),
  ('pack-idol', 'pack', 'Idol pack', 'leg', null, 30, 'pack-idol', 305)
on conflict (id) do update set nombre = excluded.nombre, rareza = excluded.rareza, zona = excluded.zona,
  icono = excluded.icono, orden = excluded.orden;   -- (el precio se cambia en Gestión: no se pisa)

-- Nombres nuevos (Edgar, 9/12): el Pack Feria es el Dessert pack (solo postres y bebidas), el Brillante el Special pack,
-- el Legendario el Idol pack y el Langostino el Camarón tempura. Si ya había cartas o premios de la máquina con el
-- nombre viejo, pasan al nuevo (con su precio) y el viejo se borra.
do $$
declare x record;
begin
  for x in select * from (values ('pack-feria', 'pack-dessert'), ('pack-brillante', 'pack-special'), ('pack-legendario', 'pack-idol'),
                                 ('langostino', 'camaron-tempura')) v(viejo, nuevo) loop
    if exists (select 1 from public.drp_items where id = x.viejo) then
      update public.drp_items n set precio = v.precio from public.drp_items v where n.id = x.nuevo and v.id = x.viejo and v.precio is not null;
      update public.drp_cartas set item_id = x.nuevo where item_id = x.viejo;
      update public.drp_compras set ref = x.nuevo where ref = x.viejo;
      delete from public.drp_items where id = x.viejo;
    end if;
  end loop;
end $$;

-- La receta que la maid marcó en su libro (para el Olfato de chef)
alter table public.drp_libro add column if not exists marcada boolean not null default false;
-- Parte 7 (Edgar, 13/12): el nivel de cada receta del libro, del 1 (al pegar la página) al 5. Sube 1 cada vez que el plato
-- sale bien o con una página repetida. Suma 1 % a la chance de que salga (drp_quema) y, si la receta es de un plato de la
-- carta, +10 % de los puntos de botín de ese plato en las mesas de la maid (drp_botin).
alter table public.drp_libro add column if not exists nivel smallint not null default 1;
alter table public.drp_libro drop constraint if exists drp_libro_nivel_check;
alter table public.drp_libro add constraint drp_libro_nivel_check check (nivel between 1 and 5);
-- (los platos que ya le salieron bien antes de la Parte 7 cuentan: 1 nivel por cada uno)
update public.drp_libro l set nivel = least(5, 1 + z.n)
from (select c.employee_id, substr(c.item_id, 7) as receta, count(*)::int as n from public.drp_cartas c
      where c.origen = 'cocina' and c.estado <> 'quemada' and c.item_id like 'plato-%' group by 1, 2) z
where z.employee_id = l.employee_id and z.receta = l.receta_id and l.nivel < least(5, 1 + z.n);

-- ---------------------------------------------------------------- Ayudas
-- La comanda como la cuenta «Mis ventas»: monto con el descuento, sin Yummy, sin cuentas de empleado, sin cortesías ni
-- premios de la tienda. null = no cuenta.
create or replace function public.drp_monto_orden(p_order bigint) returns numeric
language sql stable security definer set search_path = public as $$
  select case when o.status <> 'cobrada' or coalesce(o.premio, false) or coalesce(o.channel, 'propio') = 'yummy'
                   or o.sin_juego   -- la pasó alguien de Caja (Edgar, 12/12): cuenta en ventas, sin botín
                   or exists (select 1 from public.pos_payments p where p.order_id = o.id and p.method in ('cuenta', 'yummy'))
                   or s.sub <= 0 or coalesce(o.discount, 0) >= s.sub then null
              else s.sub - least(coalesce(o.discount, 0), s.sub) end
  from public.pos_orders o
  cross join lateral (select coalesce(sum(i.qty * i.unit_price), 0) sub from public.pos_items i
                      where i.order_id = o.id and i.status <> 'anulado' and i.unit_price > 0) s
  where o.id = p_order $$;

-- Comanda completa: en mesa, con entrada, ramen, bebida y postre
create or replace function public.drp_completa(p_order bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select o.kind = 'mesa' and count(distinct c.name) filter (where c.name in ('Entradas', 'Ramen', 'Bebidas', 'Postres')) = 4
                   from public.pos_orders o join public.pos_items i on i.order_id = o.id and i.status <> 'anulado' and i.unit_price > 0
                   left join public.dishes d on d.id = i.dish_id left join public.categories c on c.id = d.category_id
                   where o.id = p_order group by o.kind), false) $$;

-- La zona de la comanda (Edgar, 9/12): las mesas de Edo sueltan lo de Edo; las de Tokio y Feria, para llevar y delivery
-- comparten la misma lista («tokio»: ramen, postres y bebidas)
create or replace function public.drp_zona_orden(p_order bigint) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select 'edo' from public.pos_orders o join public.pos_tables t on t.id = o.table_id
                   where o.id = p_order and lower(t.area) = 'edo'), 'tokio') $$;

-- Lo que hace el bolso ese día (objetos de la expendedora activos): suerte, bolsillo extra, olfato, trébol
create or replace function public.drp_bolso(p_emp bigint, p_fecha date) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'suerte', coalesce(sum(case when efecto = 'drp_suerte' then 0.10 else 0 end), 0),
    'bolsillo', bool_or(efecto = 'drp_bolsillo'),
    'olfato', bool_or(efecto = 'drp_olfato'),
    'trebol', bool_or(efecto = 'drp_trebol'))
  from public.com_efectivas(p_emp, p_fecha) $$;

-- (La probabilidad por tirada con la suerte del bolso era del sistema de antes: con el botín por mesa ya no se usa.)
drop function if exists public.drp_prob(numeric);

-- ---------------------------------------------------------------- Sorteos
-- Un ingrediente de esa zona y rareza (con el Olfato, los de la receta marcada pesan 1,3)
-- De qué familias de ingredientes sale cada zona (Edgar, 9/12): «tokio» (las mesas de Tokio y de Feria, para llevar y
-- delivery) = ramen + postres y bebidas; «feria» (el Dessert pack) = solo postres y bebidas; «edo» = Edo; «todas» = todo
create or replace function public.drp_zonas(p_zona text) returns text[] language sql immutable set search_path = public as $$
  select case p_zona when 'tokio' then array['tokio', 'feria'] when 'feria' then array['feria'] when 'edo' then array['edo']
                     else array['tokio', 'feria', 'edo'] end $$;

create or replace function public.drp_ingrediente(p_emp bigint, p_zona text, p_rareza text, p_olfato boolean) returns text
language sql volatile security definer set search_path = public as $$
  select i.id from public.drp_items i
  where i.tipo = 'ingrediente' and i.activo and i.zona = any (public.drp_zonas(p_zona)) and i.rareza = p_rareza
  order by -ln(greatest(random(), 1e-12)) / case when p_olfato and exists (
             select 1 from public.drp_libro l join public.drp_recetas r on r.id = l.receta_id
             where l.employee_id = p_emp and l.marcada
               and exists (select 1 from jsonb_array_elements(r.ingredientes) x where x ->> 'item' in (i.id, i.base))) then 1.3 else 1 end
  limit 1 $$;

-- La característica de un ingrediente que cae: especial (1/200), dorado (1/100), neón (1/50) o ninguna
create or replace function public.drp_acabado() returns text
language plpgsql volatile security definer set search_path = public as $$
declare a jsonb := public.drp_ajustes(); r double precision := random();
  e numeric := 1.0 / (a ->> 'especial')::numeric; d numeric := 1.0 / (a ->> 'dorado')::numeric; n numeric := 1.0 / (a ->> 'neon')::numeric;
begin
  if r < e then return 'especial'; elsif r < e + d then return 'dorado'; elsif r < e + d + n then return 'neon'; end if;
  return '';
end $$;

-- Una página: una receta que la maid todavía no tiene en el libro (ni en la mochila); si ya las tiene todas, cualquiera.
-- Parte 7 (Edgar, 13/12): si ya tiene páginas en el libro, 1 de cada 4 («repetida» de drp_cocina_aj) es repetida, de una
-- receta suya que no llega a nivel 5 (contando las repetidas que ya esperan en su mochila): sirve para subirle el nivel.
create or replace function public.drp_pagina(p_emp bigint) returns text
language plpgsql volatile security definer set search_path = public as $$
declare rid text;
begin
  if random() * 100 < greatest(least(coalesce((public.drp_cocina_aj() ->> 'repetida')::numeric, 25), 100), 0) then
    select l.receta_id into rid from public.drp_libro l join public.drp_recetas r on r.id = l.receta_id and r.activa
    where l.employee_id = p_emp
      and l.nivel + (select count(*) from public.drp_cartas c where c.employee_id = p_emp and c.estado = 'mochila' and c.item_id = 'receta-' || l.receta_id) < 5
    order by random() limit 1;
  end if;
  if rid is null then
    select r.id into rid from public.drp_recetas r where r.activa
      and not exists (select 1 from public.drp_libro l where l.employee_id = p_emp and l.receta_id = r.id)
      and not exists (select 1 from public.drp_cartas c where c.employee_id = p_emp and c.estado = 'mochila' and c.item_id = 'receta-' || r.id)
    order by random() limit 1;
  end if;
  if rid is null then select r.id into rid from public.drp_recetas r where r.activa order by random() limit 1; end if;
  return 'receta-' || rid;
end $$;

-- Qué pack cae: el de su zona casi siempre; a veces Chef, Brillante o Legendario
create or replace function public.drp_pack(p_zona text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare m jsonb := public.drp_ajustes() -> 'pack_mesa'; t numeric; r numeric;
begin
  t := coalesce((m ->> 'zona')::numeric, 90) + coalesce((m ->> 'chef')::numeric, 6) + coalesce((m ->> 'brillante')::numeric, 3) + coalesce((m ->> 'legendario')::numeric, 1);
  r := random() * t;
  if r < coalesce((m ->> 'zona')::numeric, 90) then return 'pack-' || coalesce(p_zona, 'tokio'); end if;
  r := r - coalesce((m ->> 'zona')::numeric, 90);
  if r < coalesce((m ->> 'chef')::numeric, 6) then return 'pack-chef'; end if;
  r := r - coalesce((m ->> 'chef')::numeric, 6);
  if r < coalesce((m ->> 'brillante')::numeric, 3) then return 'pack-special'; end if;
  return 'pack-idol';
end $$;

-- Una carta nueva en la mochila (devuelve lo que la tablet muestra)
-- ---------------------------------------------------------------- La mochila tiene espacios (Edgar, 9/12)
-- Empieza con 10; +2 en cada nivel de estrellas y +4 por cada «Mochila más grande» de la expendedora (hasta 3). Las cartas
-- iguales van juntas en un espacio (mismo objeto, acabado, valor y rareza). Si una mesa suelta algo que no cabe, se pierde.
-- Parte 9, tanda C: +5 por cada Bolso de otra dimensión puesto en un espacio de potenciador («dimension» en los ajustes)
create or replace function public.drp_dimension() returns int
language sql stable security definer set search_path = public as $$
  select greatest(coalesce((public.drp_ajustes() -> 'mochila' ->> 'dimension')::int, 5), 0) $$;
create or replace function public.drp_espacios(p_emp bigint, p_nivel int) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((a -> 'mochila' ->> 'base')::int, 10)
       + coalesce((a -> 'mochila' ->> 'por_nivel')::int, 2) * greatest(coalesce(p_nivel, 0), 0)
       + coalesce((a -> 'mochila' ->> 'mejora')::int, 4)
         * least((select count(*)::int from public.mis_ampliaciones m where m.employee_id = p_emp and m.tipo = 'mochila'),
                 jsonb_array_length(coalesce(a -> 'mochila' -> 'precios', '[15, 30, 50]'::jsonb)))
       + public.drp_dimension() * (select count(*)::int from public.com_activas(p_emp, public.mis_hoy()) x where x.efecto = 'bt_bolso_dim')
  from (select public.drp_ajustes() as a) z $$;
-- Los espacios que usa: cada pila de cartas iguales y cada potenciador guardado (Edgar, 13/12: lo comprado cae en la mochila;
-- los potenciadores iguales van juntos, como las cartas). La carta reservada para un cambio (trueques.sql, 21/12) sigue ocupando
-- su espacio: si la compañera no acepta, vuelve a él
create or replace function public.drp_pilas(p_emp bigint) returns int
language sql stable security definer set search_path = public as $$
  select (select count(distinct (c.item_id, c.acabado, c.tercios, coalesce(c.datos ->> 'rareza', '')))::int
          from public.drp_cartas c where c.employee_id = p_emp and c.estado in ('mochila', 'reservada'))
       + (select count(distinct x.comodin_id)::int from public.com_compras x
          where x.employee_id = p_emp and not x.usado and x.hasta >= public.mis_hoy()
            -- (Edgar, 14/12) también los de un solo uso: esperan a «Usar» y, activos, hasta que hacen efecto; (16/12) y la Foto de
            -- equipo y el Control de consola guardados
            and ((x.fuera and public.com_ocupa(x.efecto)) or public.com_se_usa(x.efecto))) $$;
-- ¿Cabe una carta más? Sí, si ya tiene una igual (va a esa pila; también la reservada para un cambio) o si le queda un espacio libre
create or replace function public.drp_cabe(p_emp bigint, p_item text, p_acabado text, p_tercios int, p_rareza text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.drp_cartas c where c.employee_id = p_emp and c.estado in ('mochila', 'reservada') and c.item_id = p_item
                   and c.acabado = coalesce(p_acabado, '') and c.tercios = coalesce(p_tercios, 0)
                   and coalesce(c.datos ->> 'rareza', '') = coalesce(p_rareza, ''))
      or public.drp_pilas(p_emp) < public.drp_espacios(p_emp, public.mis_nivel(p_emp, public.mis_hoy())) $$;
-- Después de algo que hizo la maid (abrir un pack, cocinar, activar): si ahora usa más espacios de los que tiene (y más que
-- antes), no se hace y se le pide que haga espacio
create or replace function public.drp_revisar_espacio(p_emp bigint, p_antes int, p_msg text) returns void
language plpgsql stable security definer set search_path = public as $$
declare ahora int := public.drp_pilas(p_emp); cap int := public.drp_espacios(p_emp, public.mis_nivel(p_emp, public.mis_hoy()));
begin
  if ahora > cap and ahora > coalesce(p_antes, 0) then
    raise exception '%', coalesce(p_msg, 'Tu mochila está llena: vende, cocina o abre un pack para hacer espacio');
  end if;
end $$;
-- ---------------------------------------------------------------- Se quema al cocinar (Edgar, 9/12; Parte 7, 13/12)
-- La chance de que salga («exito») empieza en 25 % y suma 1 % por nivel del plato («por_nivel»; del 1 al 5), 5 % por nivel
-- de estrellas de la maid («estrella»; del 0 al 5), 10 por cada nivel de la «Sartén de chef» («mejora»; la mejora de cocina
-- de la expendedora: 3 niveles, de 25, 50 y 75 tokens; Edgar 10/12: la mitad) y 10 por el Gato de la suerte y 10 por el
-- Olfato de chef si están puestos («suerte»; Parte 9, tanda C: también el Gato negro michelin). Lo que se quema es el resto,
-- nunca menos de 10 % («piso»). Si se quema, se
-- gastan las cartas y no sale nada (sí cuenta para «Cocina 1 receta»). La Sartén sale en la fila E un día de cada 3
-- («cada_dias»), el mismo para todas, y ese día se puede subir un nivel. «repetida»: el % de las páginas que caen repetidas
-- (drp_pagina).
create or replace function public.drp_cocina_aj() returns jsonb
language sql stable security definer set search_path = public as $$
  select '{"exito": 25, "por_nivel": 1, "estrella": 5, "mejora": 10, "suerte": 10, "piso": 10, "precios": [25, 50, 75], "cada_dias": 3,
           "repetida": 25}'::jsonb
         || coalesce(public.drp_ajustes() -> 'cocina', '{}'::jsonb) $$;
-- ¿Sale hoy la Sartén? Uno al azar de cada «cada_dias» días seguidos (contados desde el 1/1/2024), igual para todas
create or replace function public.drp_cocina_sale(p_fecha date) returns boolean
language sql stable security definer set search_path = public as $$
  select n <= 1 or (p_fecha - date '2024-01-01') % n = public.mis_azar(date '2024-01-01' + ((p_fecha - date '2024-01-01') / n) * n, 9001) % n
  from (select greatest(coalesce((public.drp_cocina_aj() ->> 'cada_dias')::int, 3), 1) as n) z $$;
-- El nivel de su Sartén (0 a 3)
create or replace function public.drp_cocina_nivel(p_emp bigint) returns int
language sql stable security definer set search_path = public as $$
  select least((select count(*)::int from public.mis_ampliaciones m where m.employee_id = p_emp and m.tipo = 'cocina'),
               jsonb_array_length(coalesce(public.drp_cocina_aj() -> 'precios', '[25, 50, 75]'::jsonb))) $$;
-- La probabilidad de quemarse (en %) con un plato de nivel p_nivel, y lo que la baja: «plato» es el nivel del plato,
-- «estrellas» el de la maid y «nivel» el de su Sartén (0 a 3)
drop function if exists public.drp_quema(bigint, date);
create or replace function public.drp_quema(p_emp bigint, p_fecha date, p_nivel int default 1) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('quema', greatest(least(z.piso, 100 - z.exito),
                                              100 - z.exito - z.pn * z.plato - z.est * z.estrellas - z.mej * z.niv - z.sue * (z.gatos + z.olfatos + z.negros)),
                            'exito', z.exito, 'piso', least(z.piso, 100 - z.exito), 'por_nivel', z.pn, 'plato', z.plato,
                            'estrella', z.est, 'estrellas', z.estrellas, 'mejora', z.mej, 'suerte', z.sue, 'nivel', z.niv,
                            'gato', z.gatos > 0, 'olfato', z.olfatos > 0, 'negro', z.negros > 0)
  from (select greatest(least(coalesce((a ->> 'exito')::int, 25), 100), 0) as exito, greatest(coalesce((a ->> 'piso')::int, 10), 0) as piso,
               greatest(coalesce((a ->> 'por_nivel')::int, 1), 0) as pn, greatest(coalesce((a ->> 'estrella')::int, 5), 0) as est,
               greatest(coalesce((a ->> 'mejora')::int, 10), 0) as mej, greatest(coalesce((a ->> 'suerte')::int, 10), 0) as sue,
               greatest(least(coalesce(p_nivel, 1), 5), 1) as plato, greatest(coalesce(public.mis_nivel(p_emp, p_fecha), 0), 0) as estrellas,
               public.drp_cocina_nivel(p_emp) as niv,
               (select count(*)::int from public.com_efectivas(p_emp, p_fecha) c where c.efecto = 'drp_suerte') as gatos,
               (select count(*)::int from public.com_efectivas(p_emp, p_fecha) c where c.efecto = 'drp_olfato') as olfatos,
               (select count(*)::int from public.com_efectivas(p_emp, p_fecha) c where c.efecto = 'bt_gato_negro') as negros
        from (select public.drp_cocina_aj() as a) y) z $$;
-- ¿Ya subió su Sartén hoy? Antes, un nivel por día que sale; desde el 16/12 (Edgar: «sin límite, de ningún tipo de
-- compra») el día que sale sube los niveles que quiera (hasta el máximo): siempre «no». Queda para quien la llama.
create or replace function public.drp_cocina_hoy(p_emp bigint, p_fecha date) returns boolean
language sql stable security definer set search_path = public as $$
  select false $$;

-- Lo que cuesta la próxima ampliación (null si ya está al máximo): la «Mochila más grande» (15, 30 y 50 tokens), los
-- espacios del bolso (20 y 40) y la «Sartén de chef» (25, 50 y 75). Edgar (9/12) las quiso caras, metas de largo plazo;
-- el 10/12, con los tokens, a la mitad de esos precios
create or replace function public.drp_precio_ampliar(p_emp bigint, p_tipo text) returns int
language sql stable security definer set search_path = public as $$
  select case when p_tipo = 'bolso' and public.com_espacios_de(p_emp) >= greatest(coalesce((public.com_reglas() ->> 'activos_max')::int, 3), 1) then null
              else (lista ->> n)::int end
  from (select case when p_tipo = 'mochila' then coalesce(public.drp_ajustes() -> 'mochila' -> 'precios', '[15, 30, 50]'::jsonb)
                    when p_tipo = 'cocina' then coalesce(public.drp_cocina_aj() -> 'precios', '[25, 50, 75]'::jsonb)
                    else coalesce(public.com_reglas() -> 'bolso_precios', '[20, 40]'::jsonb) end as lista,
               (select count(*)::int from public.mis_ampliaciones m where m.employee_id = p_emp and m.tipo = p_tipo) as n) z $$;

create or replace function public.drp_dar(p_emp bigint, p_item text, p_acabado text, p_origen text, p_order bigint, p_datos jsonb default '{}'::jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare it public.drp_items; cid bigint; t int; perdida boolean := false;
begin
  select * into it from public.drp_items where id = p_item;
  if it.id is null then return null; end if;
  t := coalesce(it.tercios, 0);   -- (Parte 9: los packs también se venden)
  -- lo que sueltan las mesas, las 5 estrellas y los cofres se pierde si no cabe (lo demás lo revisa quien lo da)
  if p_origen in ('mesa', 'cinco', 'cofre') then
    perdida := not public.drp_cabe(p_emp, it.id, coalesce(p_acabado, ''), t, coalesce(p_datos ->> 'rareza', ''));
  end if;
  insert into public.drp_cartas (employee_id, item_id, acabado, tercios, origen, order_id, datos, estado)
  values (p_emp, it.id, coalesce(p_acabado, ''), t, p_origen, p_order, coalesce(p_datos, '{}'::jsonb), case when perdida then 'perdida' else 'mochila' end)
  returning id into cid;
  return jsonb_build_object('id', cid, 'item', it.id, 'tipo', it.tipo, 'nombre', it.nombre, 'rareza', it.rareza, 'zona', it.zona,
                            'acabado', coalesce(p_acabado, ''), 'icono', it.icono, 'perdida', perdida);
end $$;

-- Tokens directos del botín (Edgar, 15/12): de «min» a «max» al azar (tokens_botin), directo al saldo: mis_puntos «drp_tokens»
-- con la comanda, para descontarlos si se anula (drp_tras_anular). No es una carta: la fila de drp_cartas queda «usada» (no
-- ocupa la mochila ni cuenta como carta) y sirve para el aviso de la tablet y las cuentas de Gestión.
create or replace function public.drp_dar_tokens(p_emp bigint, p_origen text, p_order bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare a jsonb := public.drp_ajustes() -> 'tokens_botin'; lo int; hi int; n int; cid bigint;
begin
  lo := greatest(coalesce((a ->> 'min')::int, 1), 1); hi := greatest(coalesce((a ->> 'max')::int, 5), lo);
  n := lo + floor(random() * (hi - lo + 1))::int;
  insert into public.drp_cartas (employee_id, item_id, acabado, tercios, origen, order_id, datos, estado, usado_at)
  values (p_emp, 'tokens', '', 0, p_origen, p_order, jsonb_build_object('tokens', n), 'usada', now())
  returning id into cid;
  insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, n, 'drp_tokens', p_order);
  return jsonb_build_object('id', cid, 'item', 'tokens', 'tipo', 'tokens', 'nombre', 'Tokens', 'rareza', 'poco', 'zona', null,
                            'acabado', '', 'icono', 'token', 'perdida', false, 'tokens', n);
end $$;

-- Secreto 77 (Edgar, 15/12, encuesta por WhatsApp «secreto77»: «Sí, así»): al enviar a cocina, si la cuenta de la mesa queda
-- justo en $77,00 (el total que paga el cliente, con el servicio), la dueña de la mesa gana 1 ficha de póker al azar (roja,
-- negra o amarilla). Una vez por mesa y sin pistas en pantalla: el aviso de la tablet («SECRETO 77») sale solo cuando pasa.
-- Como el botín, no cuentan Yummy, los premios de la tienda ni las mesas que pasó la caja, ni quien no juega. La llama
-- pos_send_core con el pedido bloqueado, así que dos envíos a la vez no dan dos fichas.
create or replace function public.drp_secreto77(p_order bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare o public.pos_orders; tot numeric;
begin
  if not coalesce((public.drp_ajustes() ->> 'activo')::boolean, false) then return null; end if;
  select * into o from public.pos_orders where id = p_order;
  if o.id is null or o.opened_by is null or o.status is distinct from 'abierta' then return null; end if;
  if coalesce(o.channel, 'propio') = 'yummy' or coalesce(o.premio, false) or coalesce(o.sin_juego, false) then return null; end if;
  if not public.mis_juega(o.opened_by) then return null; end if;
  select t.total into tot from public.pos_totals(p_order) t;
  if tot is distinct from 77.00 then return null; end if;
  if exists (select 1 from public.drp_cartas c where c.order_id = p_order and c.datos ->> 'secreto' = '77') then return null; end if;
  return public.drp_dar(o.opened_by, (array['ficha-roja', 'ficha-negra', 'ficha-amarilla'])[1 + floor(random() * 3)::int], '', 'especial',
                        p_order, jsonb_build_object('secreto', '77'));
end $$;

-- Las tiradas: n veces, con probabilidad p de que suelte algo. Devuelve las cartas que salieron.
-- p_opc: {"seguro": true} cada tirada suelta algo; {"poco": true} además, un poco común asegurado (cofre difícil)
create or replace function public.drp_tirar(p_emp bigint, p_zona text, p_n int, p_prob numeric, p_origen text, p_order bigint,
                                            p_fecha date, p_opc jsonb default '{}'::jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare a jsonb := public.drp_ajustes(); d jsonb := a -> 'dist'; b jsonb := public.drp_bolso(p_emp, p_fecha);
  sale jsonb := '[]'::jsonb; c jsonb; r numeric; k text; it text; i int; ac text; pk numeric; t numeric;
  zona text := coalesce(p_zona, 'tokio'); tk numeric := coalesce((d ->> 'tokens')::numeric, 0);
begin
  pk := (d ->> 'pack')::numeric * case when coalesce((b ->> 'trebol')::boolean, false) then 20.0 / 15.0 else 1 end;
  t := (d ->> 'comun')::numeric + (d ->> 'poco')::numeric + pk + (d ->> 'pagina')::numeric + tk + (d ->> 'raro')::numeric + (d ->> 'leg')::numeric;
  for i in 1 .. greatest(coalesce(p_n, 0), 0) loop
    if not coalesce((p_opc ->> 'seguro')::boolean, false) and random() >= p_prob then continue; end if;
    r := random() * t;
    if r < (d ->> 'leg')::numeric then k := 'leg';
    elsif r < (d ->> 'leg')::numeric + (d ->> 'raro')::numeric then k := 'raro';
    elsif r < (d ->> 'leg')::numeric + (d ->> 'raro')::numeric + (d ->> 'pagina')::numeric then k := 'pagina';
    elsif r < (d ->> 'leg')::numeric + (d ->> 'raro')::numeric + (d ->> 'pagina')::numeric + tk then k := 'tokens';
    elsif r < (d ->> 'leg')::numeric + (d ->> 'raro')::numeric + (d ->> 'pagina')::numeric + tk + pk then k := 'pack';
    elsif r < (d ->> 'leg')::numeric + (d ->> 'raro')::numeric + (d ->> 'pagina')::numeric + tk + pk + (d ->> 'poco')::numeric then k := 'poco';
    else k := 'comun'; end if;
    if k = 'pagina' then c := public.drp_dar(p_emp, public.drp_pagina(p_emp), '', p_origen, p_order);
    elsif k = 'tokens' then c := public.drp_dar_tokens(p_emp, p_origen, p_order);
    elsif k = 'pack' then c := public.drp_dar(p_emp, public.drp_pack(zona), '', p_origen, p_order);
    else
      it := public.drp_ingrediente(p_emp, zona, k, coalesce((b ->> 'olfato')::boolean, false));
      if it is null then it := public.drp_ingrediente(p_emp, zona, 'comun', false); end if;
      ac := public.drp_acabado();
      c := public.drp_dar(p_emp, it, ac, p_origen, p_order);
    end if;
    if c is not null then sale := sale || jsonb_build_array(c); end if;
    -- Bolsillo extra: 15 % de un común más con cada drop
    if coalesce((b ->> 'bolsillo')::boolean, false) and random() < 0.15 then
      c := public.drp_dar(p_emp, public.drp_ingrediente(p_emp, zona, 'comun', false), public.drp_acabado(), p_origen, p_order, '{"bolsillo": true}');
      if c is not null then sale := sale || jsonb_build_array(c); end if;
    end if;
  end loop;
  if coalesce((p_opc ->> 'poco')::boolean, false) then
    c := public.drp_dar(p_emp, public.drp_ingrediente(p_emp, zona, 'poco', false), public.drp_acabado(), p_origen, p_order);
    if c is not null then sale := sale || jsonb_build_array(c); end if;
  end if;
  return sale;
end $$;

-- ---------------------------------------------------------------- Botín por mesa (Edgar, 10/12)
-- Cada plato suma puntos de botín según lo que se cobró: menos de $5, 1; de $5 a $9, 2; de $10 a $15, 3; de $16 para arriba,
-- 5. Los empaques («Para llevar») no suman. Gestión puede fijar los puntos de un plato (dishes.botin).
create or replace function public.drp_puntos_item(p_precio numeric, p_fijo smallint, p_empaque boolean) returns int
language sql immutable set search_path = public as $$
  select case when coalesce(p_empaque, false) then 0 when p_fijo is not null then p_fijo::int
              when coalesce(p_precio, 0) <= 0 then 0 when p_precio < 5 then 1 when p_precio < 10 then 2 when p_precio < 16 then 3 else 5 end $$;

-- La cuenta de botín de una comanda: los puntos de cada plato y lo que suman los objetos de botín del bolso de quien abrió la
-- mesa. La mesa empieza en 0 %; cada punto vale 1 % («por_punto»). Más de 100 %: botín seguro y lo que sobra es la chance de
-- un segundo (tope 200 %). p_hora: cuándo se cobra (para la Linterna de la tarde, El sol y La luna); sin cobrar, ahora. El
-- mismo objeto dos veces en el bolso suma dos veces (como los demás comodines, si «suman» está encendido).
-- Parte 9, tanda A (Edgar, 13/12): «+N» suma N puntos de botín, «+N %» suma N puntos de porcentaje y «×» multiplica la chance
-- de toda la mesa. Los de póker miran las unidades de cada plato que da puntos (el mismo plato, de cualquier tamaño) y se
-- suman entre sí: una mesa con full house también cumple Par y Trío. Número 2 y 3 van por el número de la mesa (para llevar
-- y delivery no tienen). El Despertador vale para la primera mesa del día que se le cobra a quien la abrió. El rey de los
-- juegos pide 2 Hokage (Edgar: con 3 no pasaba nunca).
-- Parte 9, tanda B (Edgar, 13/12): Ensayo y error (+1 por cada mesa suya de hoy), Señorita mochi (su bono), Dado de pan
-- (+1 a 6 %), Jarra de propinas (−10 %), Gallina dorada y Guantelete de maid (×1,5; el guantelete, si es el único puesto)
-- y Dado d20 (1 = sin botín, 2 a 19 = ×0,2 a ×1,9, 20 = seguro). Los dados se tiran al cobrar y llegan en p_tiros
-- ({"pan": 4, "d20": [17]}); sin cobrar, la lista solo dice que se tiran. La chance nunca baja de 0.
-- Parte 9, tanda C (Edgar, 13/12): cuentan también los que copian los espejos (com_efectivas) y el Gato negro michelin resta
-- 10 % como la Jarra. La Señorita mochi y el Guantelete miran los puestos de verdad.
drop function if exists public.drp_botin(bigint, bigint, date, timestamptz);
create or replace function public.drp_botin(p_order bigint, p_emp bigint, p_fecha date, p_hora timestamptz default null,
                                            p_tiros jsonb default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a jsonb := public.drp_ajustes() -> 'botin'; suman boolean := coalesce((public.com_reglas() ->> 'suman')::boolean, true);
  cnt jsonb; r record; pts numeric := 0; pct numeric := 0; mazo numeric := 0; u numeric; linea numeric; calc boolean := false; pn numeric;
  det jsonb := '[]'::jsonb; ext jsonb := '[]'::jsonb; usados text[] := '{}'; cats text[]; bento boolean := false;
  x numeric; tope numeric; chance numeric;
  n_miso int; n_dango int; n_imo int; n_hokage int; n_calc int; n_mazo int; n_bento int; n_linterna int; n_cliente int; n_gato int;
  n_par int; n_trio int; n_doble int; n_full int; n_cuatro int; n_familia int; n_hielera int; n_valramero int; n_rey int;
  n_num2 int; n_num3 int; n_sol int; n_luna int; n_lentes int; n_desp int;
  cuenta jsonb := '{}'::jsonb; clave text; unidades numeric := 0; u_beb numeric := 0; u_ram numeric := 0; u_hok numeric := 0;
  maxi numeric := 0; pares int := 0; distintos int := 0; hay_full boolean := false; mesa_n int; hora time; v numeric;
  mult numeric := 1; seguro boolean := false;
  n_ensayo int; n_mochi int; n_jarra int; n_gallina int; n_guante int; n_pan int; n_d20 int; n_guantes int; n_negro int;
  bono int := 0; otros int; k_ens int; d20s int[]; m20 numeric := 1;
begin
  x := coalesce((a ->> 'por_punto')::numeric, 1); tope := coalesce((a ->> 'tope')::numeric, 200);
  pn := greatest(coalesce((a ->> 'nivel')::numeric, 10), 0);   -- % de los puntos del plato por cada nivel de su receta (Parte 7)
  select coalesce(jsonb_object_agg(z.efecto, case when suman then z.n else 1 end), '{}'::jsonb) into cnt
  from (select c.efecto, count(*)::int n from public.com_efectivas(p_emp, p_fecha) c group by c.efecto) z;
  n_miso := coalesce((cnt ->> 'bt_miso')::int, 0); n_dango := coalesce((cnt ->> 'bt_dango')::int, 0);
  n_imo := coalesce((cnt ->> 'bt_imo')::int, 0); n_hokage := coalesce((cnt ->> 'bt_hokage')::int, 0);
  n_calc := coalesce((cnt ->> 'bt_calc')::int, 0); n_mazo := coalesce((cnt ->> 'bt_mazo')::int, 0);
  n_bento := coalesce((cnt ->> 'bt_bento')::int, 0); n_linterna := coalesce((cnt ->> 'bt_linterna')::int, 0);
  n_cliente := coalesce((cnt ->> 'bt_cliente')::int, 0); n_gato := coalesce((cnt ->> 'drp_suerte')::int, 0);
  n_par := coalesce((cnt ->> 'bt_par')::int, 0); n_trio := coalesce((cnt ->> 'bt_trio')::int, 0);
  n_doble := coalesce((cnt ->> 'bt_doble_par')::int, 0); n_full := coalesce((cnt ->> 'bt_full')::int, 0);
  n_cuatro := coalesce((cnt ->> 'bt_cuatro')::int, 0); n_familia := coalesce((cnt ->> 'bt_familia')::int, 0);
  n_hielera := coalesce((cnt ->> 'bt_hielera')::int, 0); n_valramero := coalesce((cnt ->> 'bt_valramero')::int, 0);
  n_rey := coalesce((cnt ->> 'bt_rey')::int, 0); n_num2 := coalesce((cnt ->> 'bt_num2')::int, 0); n_num3 := coalesce((cnt ->> 'bt_num3')::int, 0);
  n_sol := coalesce((cnt ->> 'bt_sol')::int, 0); n_luna := coalesce((cnt ->> 'bt_luna')::int, 0);
  n_lentes := coalesce((cnt ->> 'bt_lentes')::int, 0); n_desp := coalesce((cnt ->> 'bt_despertador')::int, 0);
  n_ensayo := coalesce((cnt ->> 'bt_ensayo')::int, 0); n_mochi := coalesce((cnt ->> 'bt_mochi')::int, 0);
  n_jarra := coalesce((cnt ->> 'bt_jarra')::int, 0); n_gallina := coalesce((cnt ->> 'bt_gallina')::int, 0);
  n_guante := coalesce((cnt ->> 'bt_guantelete')::int, 0); n_pan := coalesce((cnt ->> 'bt_dado_pan')::int, 0);
  n_d20 := coalesce((cnt ->> 'bt_d20')::int, 0); n_guantes := coalesce((cnt ->> 'bt_guantes')::int, 0);
  n_negro := coalesce((cnt ->> 'bt_gato_negro')::int, 0);
  for r in select i.id, i.dish_id, i.qty, i.unit_price, coalesce(d.name, i.name, '') as nombre, lower(coalesce(c.name, '')) as cat, d.botin,
                  lower(coalesce(c.name, '')) = 'para llevar' as empaque,
                  (select max(l.nivel) from public.drp_libro l join public.drp_recetas rc on rc.id = l.receta_id and rc.activa
                   where l.employee_id = p_emp and rc.dish_id = i.dish_id) as nivel
           from public.pos_items i left join public.dishes d on d.id = i.dish_id left join public.categories c on c.id = d.category_id
           where i.order_id = p_order and i.status <> 'anulado' and i.unit_price > 0 order by i.id loop
    u := public.drp_puntos_item(r.unit_price, r.botin, r.empaque);
    if u = 0 then continue; end if;
    -- (tanda A) las unidades de cada plato, de bebidas, de ramen y de Hokage, y el total de la mesa
    clave := coalesce(r.dish_id::text, 'n:' || lower(r.nombre));
    cuenta := jsonb_set(cuenta, array[clave], to_jsonb(coalesce((cuenta ->> clave)::numeric, 0) + r.qty));
    unidades := unidades + r.qty;
    if r.cat = 'bebidas' then u_beb := u_beb + r.qty; end if;
    if r.cat = 'ramen' then u_ram := u_ram + r.qty; end if;
    if lower(r.nombre) like 'hokage%' then u_hok := u_hok + r.qty; end if;
    -- Parte 7 (Edgar, 13/12): la receta de ese plato en el libro de quien abrió la mesa suma +10 % de sus puntos por cada
    -- nivel, desde el 1 (un plato de 3 puntos: 3,3 en nivel 1 y 4,5 en nivel 5)
    if coalesce(r.nivel, 0) > 0 then u := u + round(u * pn * r.nivel / 100.0, 2); end if;
    -- lo que suma cada unidad: Cinta de Miso (ramen), Moño de Dango (bebidas y postres), Mando de Imo (entradas, sushi y
    -- especiales) y el Sello Hokage (+5 cada Hokage)
    if n_miso > 0 and r.cat = 'ramen' then u := u + n_miso; usados := array_append(usados, 'bt_miso'); end if;
    if n_dango > 0 and r.cat in ('bebidas', 'postres') then u := u + n_dango; usados := array_append(usados, 'bt_dango'); end if;
    if n_imo > 0 and r.cat in ('entradas', 'sushi', 'especiales') then u := u + n_imo; usados := array_append(usados, 'bt_imo'); end if;
    if n_hokage > 0 and lower(r.nombre) like 'hokage%' then u := u + 5 * n_hokage; usados := array_append(usados, 'bt_hokage'); end if;
    linea := u * r.qty;
    -- Calculabot: el primer plato que se comandó (que da puntos) vale el doble (una unidad)
    if n_calc > 0 and not calc then linea := linea + u * n_calc; calc := true; usados := array_append(usados, 'bt_calc'); end if;
    -- Mazo de dangos: cada Dango suma +5 %
    if n_mazo > 0 and lower(r.nombre) like 'dango%' then mazo := mazo + 5 * n_mazo * r.qty; usados := array_append(usados, 'bt_mazo'); end if;
    pts := pts + linea;
    det := det || jsonb_build_array(jsonb_build_object('nombre', r.nombre, 'n', trim_scale(r.qty), 'puntos', trim_scale(linea))
                                    || case when coalesce(r.nivel, 0) > 0 then jsonb_build_object('nivel', r.nivel) else '{}'::jsonb end);
  end loop;
  -- Bento completo: entrada, ramen, bebida y postre en la misma comanda → los puntos valen ×1,5
  if n_bento > 0 then
    select array_agg(distinct lower(c.name)) into cats from public.pos_items i join public.dishes d on d.id = i.dish_id
    join public.categories c on c.id = d.category_id where i.order_id = p_order and i.status <> 'anulado' and i.unit_price > 0;
    if coalesce(cats @> array['entradas', 'ramen', 'bebidas', 'postres'], false) then
      pts := round(pts * (1 + 0.5 * n_bento)); bento := true; usados := array_append(usados, 'bt_bento'); end if;
  end if;
  if mazo > 0 then pct := pct + mazo; ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_mazo', 'pct', trim_scale(mazo))); end if;
  -- Linterna de la tarde: las mesas que se cobran de 3 a 6 p. m. (hora de Venezuela)
  if n_linterna > 0 and extract(hour from coalesce(p_hora, now()) at time zone 'America/Caracas')::int between 15 and 17 then
    pct := pct + 5 * n_linterna; usados := array_append(usados, 'bt_linterna');
    ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_linterna', 'pct', 5 * n_linterna)); end if;
  -- Tarjeta de cliente: la comanda tiene un cliente con WhatsApp y permiso para escribirle
  if n_cliente > 0 and exists (select 1 from public.pos_orders o join public.customers k on k.id = o.customer_id
                               where o.id = p_order and coalesce(k.phone, '') <> '' and k.marketing_consent) then
    pct := pct + 5 * n_cliente; usados := array_append(usados, 'bt_cliente');
    ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_cliente', 'pct', 5 * n_cliente)); end if;
  -- Gato de la suerte: +7 % a cada mesa
  if n_gato > 0 then
    pct := pct + 7 * n_gato; usados := array_append(usados, 'drp_suerte');
    ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'drp_suerte', 'pct', 7 * n_gato)); end if;
  -- ---------------------------------------------------------------- Parte 9, tanda A
  if n_par + n_trio + n_doble + n_full + n_cuatro + n_familia > 0 then
    select coalesce(max(e.val::numeric), 0), count(*) filter (where e.val::numeric >= 2), count(*) into maxi, pares, distintos
    from jsonb_each_text(cuenta) e(clv, val);
    hay_full := exists (select 1 from jsonb_each_text(cuenta) e1(c1, v1), jsonb_each_text(cuenta) e2(c2, v2)
                        where e1.c1 <> e2.c2 and e1.v1::numeric >= 3 and e2.v2::numeric >= 2);
  end if;
  -- «+N %»: Par, Trío, Cuatro de un tipo, Doble par, Hielera, Lord valramero, Número 2 y Número 3
  if n_par > 0 and maxi >= 2 then v := 2 * n_par; pct := pct + v; usados := array_append(usados, 'bt_par');
    ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_par', 'pct', v)); end if;
  if n_trio > 0 and maxi >= 3 then v := 3 * n_trio; pct := pct + v; usados := array_append(usados, 'bt_trio');
    ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_trio', 'pct', v)); end if;
  if n_cuatro > 0 and maxi >= 4 then v := 10 * n_cuatro; pct := pct + v; usados := array_append(usados, 'bt_cuatro');
    ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_cuatro', 'pct', v)); end if;
  if n_doble > 0 and pares >= 2 then v := 8 * n_doble; pct := pct + v; usados := array_append(usados, 'bt_doble_par');
    ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_doble_par', 'pct', v)); end if;
  if n_hielera > 0 and u_beb >= 4 then v := 6 * n_hielera; pct := pct + v; usados := array_append(usados, 'bt_hielera');
    ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_hielera', 'pct', v)); end if;
  if n_valramero > 0 and u_ram >= 3 then v := 10 * n_valramero; pct := pct + v; usados := array_append(usados, 'bt_valramero');
    ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_valramero', 'pct', v)); end if;
  if n_num2 + n_num3 > 0 then
    select t.number into mesa_n from public.pos_orders o join public.pos_tables t on t.id = o.table_id where o.id = p_order and o.kind = 'mesa';
  end if;
  if n_num2 > 0 and mesa_n % 2 = 0 and unidades > 0 then v := round(n_num2 * unidades, 2); pct := pct + v; usados := array_append(usados, 'bt_num2');
    ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_num2', 'pct', trim_scale(v))); end if;
  if n_num3 > 0 and mesa_n % 2 = 1 and unidades > 0 then v := round(n_num3 * unidades, 2); pct := pct + v; usados := array_append(usados, 'bt_num3');
    ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_num3', 'pct', trim_scale(v))); end if;
  -- «+N» (puntos): Full house, El sol, La luna, Lentes 3D y Despertador
  hora := (coalesce(p_hora, now()) at time zone 'America/Caracas')::time;
  if n_full > 0 and hay_full then v := 12 * n_full; pts := pts + v; usados := array_append(usados, 'bt_full');
    ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_full', 'puntos', v)); end if;
  if n_sol > 0 and hora >= time '11:30' and hora < time '17:00' then v := 9 * n_sol; pts := pts + v; usados := array_append(usados, 'bt_sol');
    ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_sol', 'puntos', v)); end if;
  if n_luna > 0 and hora >= time '17:00' and hora < time '22:30' then v := 10 * n_luna; pts := pts + v; usados := array_append(usados, 'bt_luna');
    ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_luna', 'puntos', v)); end if;
  if n_lentes > 0 and extract(isodow from p_fecha) = 1 then v := 15 * n_lentes; pts := pts + v; usados := array_append(usados, 'bt_lentes');
    ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_lentes', 'puntos', v)); end if;
  if n_desp > 0 and not exists (
       select 1 from public.pos_orders o where o.opened_by = p_emp and o.id <> p_order and o.kind = 'mesa' and o.status = 'cobrada'
         and public.pos_dia_turno(o.closed_at) = p_fecha
         and o.closed_at < coalesce((select o2.closed_at from public.pos_orders o2 where o2.id = p_order and o2.status = 'cobrada'), now())) then
    v := 20 * n_desp; pts := pts + v; usados := array_append(usados, 'bt_despertador');
    ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_despertador', 'puntos', v)); end if;
  -- «×»: Familia; y El rey de los juegos, botín seguro
  if n_familia > 0 and distintos >= 5 then mult := mult * (1 + 0.25 * n_familia); usados := array_append(usados, 'bt_familia');
    ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_familia', 'mult', trim_scale(1 + 0.25 * n_familia))); end if;
  if n_rey > 0 and u_hok >= 2 then seguro := true; usados := array_append(usados, 'bt_rey');
    ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_rey', 'seguro', true)); end if;
  -- ---------------------------------------------------------------- Parte 9, tanda B
  -- Ensayo y error: +1 por cada mesa suya cobrada hoy antes que esta (las mismas que mira el Despertador)
  if n_ensayo > 0 then
    select count(*)::int into k_ens from public.pos_orders o where o.opened_by = p_emp and o.id <> p_order and o.kind = 'mesa' and o.status = 'cobrada'
      and public.pos_dia_turno(o.closed_at) = p_fecha
      and o.closed_at < coalesce((select o2.closed_at from public.pos_orders o2 where o2.id = p_order and o2.status = 'cobrada'), now());
    if k_ens > 0 then v := k_ens * n_ensayo; pts := pts + v; usados := array_append(usados, 'bt_ensayo');
      ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_ensayo', 'puntos', v)); end if;
  end if;
  -- Señorita mochi: el bono que juntó (+1 por cada mesa sin botín; vuelve a 0 cuando sale)
  if n_mochi > 0 then
    select case when suman then coalesce(sum(coalesce((c.datos ->> 'bono')::int, 0)), 0) else coalesce(max(coalesce((c.datos ->> 'bono')::int, 0)), 0) end
      into bono from public.com_activas(p_emp, p_fecha) c where c.efecto = 'bt_mochi';
    if bono > 0 then pts := pts + bono; usados := array_append(usados, 'bt_mochi');
      ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_mochi', 'puntos', bono)); end if;
  end if;
  -- Dado de pan: +1 a 6 % (uno por dado), tirado al cobrar
  if n_pan > 0 then
    if p_tiros ? 'pan' then v := (p_tiros ->> 'pan')::numeric; pct := pct + v; usados := array_append(usados, 'bt_dado_pan');
      ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_dado_pan', 'pct', v));
    else ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_dado_pan', 'texto', '+' || n_pan || ' a ' || 6 * n_pan || ' %')); end if;
  end if;
  -- Jarra de propinas: −10 % por jarra
  if n_jarra > 0 then v := 10 * n_jarra; pct := pct - v; usados := array_append(usados, 'bt_jarra');
    ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_jarra', 'pct', -v, 'texto', '−' || v || ' %')); end if;
  -- Gato negro michelin (tanda C): −10 % por gato
  if n_negro > 0 then v := 10 * n_negro; pct := pct - v; usados := array_append(usados, 'bt_gato_negro');
    ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_gato_negro', 'pct', -v, 'texto', '−' || v || ' %')); end if;
  -- Gallina dorada: ×1,5
  if n_gallina > 0 then mult := mult * (1 + 0.5 * n_gallina); usados := array_append(usados, 'bt_gallina');
    ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_gallina', 'mult', trim_scale(1 + 0.5 * n_gallina))); end if;
  -- Guantelete de maid: ×1,5 si no tiene puesto ningún otro potenciador
  if n_guante > 0 then
    select count(*)::int into otros from public.com_activas(p_emp, p_fecha) c where public.com_ocupa(c.efecto) and c.efecto <> 'bt_guantelete';
    if otros = 0 then mult := mult * (1 + 0.5 * n_guante); usados := array_append(usados, 'bt_guantelete');
      ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_guantelete', 'mult', trim_scale(1 + 0.5 * n_guante))); end if;
  end if;
  -- Guantes mágicos: si sale botín, 5 % (por guante) de 1 ítem más; lo tira drp_mesa_cobrada
  if n_guantes > 0 then
    ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_guantes', 'texto', (5 * n_guantes) || ' % de 1 ítem más')); end if;
  chance := greatest(least(round((pts * x + pct) * mult, 1), tope), 0);
  if seguro then chance := greatest(chance, least(100, tope)); end if;
  -- Dado d20 (tanda B): 1 = sin botín (aunque fuera seguro), 2 a 19 = ×0,2 a ×1,9, 20 = botín seguro
  if n_d20 > 0 then
    if p_tiros ? 'd20' then
      d20s := array(select z::int from jsonb_array_elements_text(p_tiros -> 'd20') z);
      if 1 = any (d20s) then chance := 0;
      elsif 20 = any (d20s) then chance := greatest(chance, least(100, tope));
      else select coalesce(exp(sum(ln(z / 10.0))), 1) into m20 from unnest(d20s) z; chance := least(round(chance * m20, 1), tope); end if;
      usados := array_append(usados, 'bt_d20');
      ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_d20', 'd20', to_jsonb(d20s), 'texto',
               'd20: ' || array_to_string(d20s, ' y ') || case when 1 = any (d20s) then ' · sin botín' when 20 = any (d20s) then ' · botín seguro'
                                                     else ' · ×' || replace(trim_scale(round(m20, 2))::text, '.', ',') end));
    else ext := ext || jsonb_build_array(jsonb_build_object('efecto', 'bt_d20', 'texto', 'Se tira al cobrar')); end if;
  end if;
  return jsonb_build_object('puntos', trim_scale(pts), 'extra', trim_scale(pct), 'chance', trim_scale(chance), 'detalle', det,
    'bento', bento, 'extras', (select coalesce(jsonb_agg(e || jsonb_build_object('nombre', k.nombre)), '[]'::jsonb)
                               from jsonb_array_elements(ext) e join public.com_catalogo k on k.efecto = e ->> 'efecto'),
    'objetos', coalesce((select jsonb_agg(k.nombre order by k.orden) from public.com_catalogo k where k.efecto = any (usados)), '[]'::jsonb));
end $$;

-- Cuántos ítems trae el botín de una mesa cuando cae (Parte 3, Edgar 12/12): 1 (70 %), 2 (19 %), 3 (10 %) o 5 (1 %).
-- Se cambia en pos_kv 'drops' → cuantos: {"<cuántos>": <peso>}.
create or replace function public.drp_cuantos() returns int
language plpgsql volatile security definer set search_path = public as $$
declare d jsonb := public.drp_ajustes() -> 'cuantos'; t numeric := 0; r numeric; x record;
begin
  if jsonb_typeof(d) <> 'object' then return 1; end if;
  select coalesce(sum(greatest(v::numeric, 0)), 0) into t from jsonb_each_text(d) e(k, v) where k ~ '^[1-9]$' and v ~ '^[0-9]+(\.[0-9]+)?$';
  if t <= 0 then return 1; end if;
  r := random() * t;
  for x in select k::int as n, greatest(v::numeric, 0) as w from jsonb_each_text(d) e(k, v)
           where k ~ '^[1-9]$' and v ~ '^[0-9]+(\.[0-9]+)?$' order by k::int loop
    if r < x.w then return x.n; end if;
    r := r - x.w;
  end loop;
  return 1;
end $$;

-- Una comanda cobrada: una tirada con la chance de su botín (y otra con lo que pase de 100 %). Si cae, trae 1, 2, 3 o 5
-- ítems (drp_cuantos). Es de quien abrió la mesa (la regla de «Mis ventas»); sin Yummy, cuentas de empleado ni cortesías.
-- Tope de mesas con botín por día. Una sola vez por comanda.
create or replace function public.drp_mesa_cobrada(p_order bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare a jsonb := public.drp_ajustes(); o public.pos_orders; f date; hechas int; z text; b jsonb; ch numeric; n int;
  cartas jsonb; mas jsonb; tid bigint; k int; tiro numeric; sale_ficha boolean; ficha jsonb;
  act record; tiros jsonb := '{}'::jsonb; cayo boolean := false; premios jsonb := '{}'::jsonb;
begin
  if not coalesce((a ->> 'activo')::boolean, false) then return null; end if;
  select * into o from public.pos_orders where id = p_order;
  if o.id is null or o.status <> 'cobrada' or o.opened_by is null or not public.mis_juega(o.opened_by) then return null; end if;
  if exists (select 1 from public.drp_tiradas where order_id = p_order and motivo = 'mesa') then return null; end if;
  if public.drp_monto_orden(p_order) is null then return null; end if;
  f := public.pos_dia_turno(o.closed_at);
  select count(*) into hechas from public.drp_tiradas t where t.employee_id = o.opened_by and t.fecha = f and t.motivo = 'mesa';
  if hechas >= (a ->> 'tope_tiradas_dia')::int then return null; end if;
  -- Parte 9, tanda B: cada dado puesto tira el suyo (Dado de pan 1 a 6, Dado d20 1 a 20) y la cuenta del botín los usa
  -- (tanda C: los dados y los guantes que copia un espejo también tiran; los contadores son solo los puestos de verdad)
  select coalesce(sum(1 + floor(random() * 6)) filter (where c.efecto = 'bt_dado_pan'), 0)::int as pan,
         coalesce(array_agg(1 + floor(random() * 20)::int) filter (where c.efecto = 'bt_d20'), '{}'::int[]) as d20,
         (count(*) filter (where c.efecto = 'bt_guantes'))::int as guantes,
         (select count(*) from public.com_activas(o.opened_by, f) x
          where x.efecto in ('bt_reloj', 'bt_tarjeta', 'bt_tarjeta_oro', 'bt_galletas', 'bt_neko', 'bt_jarra', 'bt_mochi', 'bt_gallina'))::int as contadores
    into act from public.com_efectivas(o.opened_by, f) c;
  if act.pan > 0 then tiros := tiros || jsonb_build_object('pan', act.pan); end if;
  if cardinality(act.d20) > 0 then tiros := tiros || jsonb_build_object('d20', to_jsonb(act.d20)); end if;
  b := public.drp_botin(p_order, o.opened_by, f, o.closed_at, tiros);
  ch := coalesce((b ->> 'chance')::numeric, 0);
  -- Ficha de póker (Parte 4, Edgar 12/12): una tirada aparte en cada mesa cobrada, de color al azar, aunque no tenga botín
  sale_ficha := random() * 100 < coalesce((a -> 'fichas' ->> 'chance')::numeric, 15);
  -- (con contadores puestos, la mesa cuenta aunque no tenga chance de botín)
  if ch <= 0 and not sale_ficha and act.contadores = 0 then return null; end if;
  z := public.drp_zona_orden(p_order);
  cartas := '[]'::jsonb; n := 0;
  foreach tiro in array case when ch <= 0 then array[]::numeric[] when ch > 100 then array[100, ch - 100] else array[ch] end loop
    mas := public.drp_tirar(o.opened_by, z, 1, least(tiro, 100) / 100.0, 'mesa', p_order, f);
    n := n + 1;
    if jsonb_array_length(mas) > 0 then
      cayo := true;
      k := public.drp_cuantos();   -- cayó: trae 1, 2, 3 o 5
      if k > 1 then mas := mas || public.drp_tirar(o.opened_by, z, k - 1, 1, 'mesa', p_order, f, '{"seguro": true}'::jsonb); n := n + k - 1; end if;
      -- Guantes mágicos (tanda B): 5 % por cada uno de 1 ítem más
      if act.guantes > 0 and random() < 0.05 * act.guantes then
        mas := mas || public.drp_tirar(o.opened_by, z, 1, 1, 'mesa', p_order, f, '{"seguro": true, "guantes": true}'::jsonb); n := n + 1; end if;
    end if;
    cartas := cartas || mas;
  end loop;
  if sale_ficha then
    ficha := public.drp_dar(o.opened_by, (array['ficha-roja', 'ficha-negra', 'ficha-amarilla'])[1 + floor(random() * 3)::int], '', 'mesa', p_order);
    if ficha is not null then cartas := cartas || jsonb_build_array(ficha); end if;
  end if;
  -- Tanda B: los contadores avanzan con cada mesa (con o sin botín); lo que dan va con esta mesa (si se anula, se saca)
  if act.contadores > 0 then
    premios := public.drp_contadores(o.opened_by, p_order, f, z, cayo);
    cartas := cartas || coalesce(premios -> 'cartas', '[]'::jsonb);
    premios := premios - 'cartas';
  end if;
  insert into public.drp_tiradas (employee_id, order_id, fecha, motivo, zona, n, suerte, resultado, puntos, chance, avisado, datos)
  values (o.opened_by, p_order, f, 'mesa', z, n, 1, cartas, (b ->> 'puntos')::numeric, ch, jsonb_array_length(cartas) > 0,
          jsonb_strip_nulls(jsonb_build_object('tiros', nullif(tiros, '{}'::jsonb), 'premios', nullif(premios, '{}'::jsonb), 'cayo', cayo)))
  returning id into tid;
  update public.drp_cartas set tirada_id = tid where order_id = p_order and origen = 'mesa' and tirada_id is null;
  return jsonb_build_object('tirada', tid, 'puntos', b -> 'puntos', 'chance', ch, 'zona', z, 'cartas', cartas, 'objetos', b -> 'objetos', 'ficha', ficha,
                            'tiros', tiros, 'premios', premios);
end $$;

-- Parte 9, tanda B: los contadores de una mesa cobrada (de los potenciadores puestos). p_cayo: si la mesa soltó botín (la
-- Señorita mochi vuelve a 0 y la Gallina dorada puede romperse, 1 de cada 5 veces). Lo que dan va con la mesa (origen
-- 'mesa'): si la comanda se anula, drp_tras_anular lo saca y descuenta los tokens. Las tarjetas se gastan al cambiarse.
create or replace function public.drp_contadores(p_emp bigint, p_order bigint, p_fecha date, p_zona text, p_cayo boolean) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare c record; d jsonb; cuenta int; meta int; gasta boolean; t int; k int; it text; r numeric; car jsonb;
  cartas jsonb := '[]'::jsonb; tokens int := 0; hechos jsonb := '[]'::jsonb; postres int; refrescos int; monto numeric;
begin
  select coalesce(round(sum(i.qty) filter (where lower(coalesce(cg.name, '')) = 'postres')), 0)::int,
         coalesce(round(sum(i.qty) filter (where lower(coalesce(dd.name, i.name, '')) like 'refresco%')), 0)::int
    into postres, refrescos
  from public.pos_items i left join public.dishes dd on dd.id = i.dish_id left join public.categories cg on cg.id = dd.category_id
  where i.order_id = p_order and i.status <> 'anulado' and i.unit_price > 0;
  monto := coalesce(public.drp_monto_orden(p_order), 0);
  for c in select x.id, x.efecto, x.datos from public.com_compras x
           where x.employee_id = p_emp and not x.usado and p_fecha between x.desde and x.hasta and not x.fuera
             and x.efecto in ('bt_reloj', 'bt_tarjeta', 'bt_tarjeta_oro', 'bt_galletas', 'bt_neko', 'bt_jarra', 'bt_mochi', 'bt_gallina')
           order by x.id for update loop
    d := coalesce(c.datos, '{}'::jsonb); meta := public.com_meta(c.efecto); cuenta := coalesce((d ->> 'cuenta')::int, 0); gasta := false;
    if c.efecto = 'bt_reloj' then
      -- Reloj de arena: cada 30 mesas, 1 pack al azar, y vuelve a empezar
      cuenta := cuenta + 1;
      if cuenta >= meta then
        select i.id into it from public.drp_items i where i.tipo = 'pack' and i.activo order by random() limit 1;
        car := public.drp_dar(p_emp, it, '', 'mesa', p_order, jsonb_build_object('potenciador', c.id, 'por', c.efecto));
        if car is not null then cartas := cartas || jsonb_build_array(car || jsonb_build_object('por', 'Reloj de arena')); end if;
        cuenta := 0;
      end if;
    elsif c.efecto in ('bt_tarjeta', 'bt_tarjeta_oro') then
      -- Tarjetas de puntos: la regular, a las 3 mesas, 1 ingrediente común; la dorada, a las 5 mesas de $20 o más, 1 al azar
      if c.efecto = 'bt_tarjeta' or monto >= 20 then cuenta := cuenta + 1; end if;
      if cuenta >= meta then
        if c.efecto = 'bt_tarjeta' then it := public.drp_ingrediente(p_emp, p_zona, 'comun', false);
        else
          r := random() * 0.935;   -- como el botín, sin packs ni páginas: común 70, poco común 22, raro 1, legendario 0,5
          it := public.drp_ingrediente(p_emp, p_zona, case when r < 0.005 then 'leg' when r < 0.015 then 'raro' when r < 0.235 then 'poco' else 'comun' end, false);
          if it is null then it := public.drp_ingrediente(p_emp, p_zona, 'comun', false); end if;
        end if;
        car := public.drp_dar(p_emp, it, public.drp_acabado(), 'mesa', p_order, jsonb_build_object('potenciador', c.id, 'por', c.efecto));
        if car is not null then
          cartas := cartas || jsonb_build_array(car || jsonb_build_object('por', case when c.efecto = 'bt_tarjeta' then 'Tarjeta de puntos regular' else 'Tarjeta de puntos dorada' end));
        end if;
        gasta := true;
        hechos := hechos || jsonb_build_array(jsonb_build_object('efecto', c.efecto, 'gastada', c.id));
      end if;
    elsif c.efecto = 'bt_galletas' then
      -- Tarro de galletas: +1 token cada 10 postres
      cuenta := cuenta + postres; t := cuenta / meta; cuenta := cuenta % meta;
      if t > 0 then
        insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, t, 'com_galletas', p_order);
        tokens := tokens + t; hechos := hechos || jsonb_build_array(jsonb_build_object('efecto', c.efecto, 'tokens', t));
      end if;
    elsif c.efecto = 'bt_neko' then
      -- Neko cola: cada 15 refrescos, 1 vale de refresco
      cuenta := cuenta + refrescos; t := cuenta / meta; cuenta := cuenta % meta;
      for k in 1 .. t loop
        car := public.drp_dar(p_emp, 'vale-refresco', '', 'mesa', p_order, jsonb_build_object('potenciador', c.id, 'por', c.efecto));
        if car is not null then cartas := cartas || jsonb_build_array(car || jsonb_build_object('por', 'Neko cola')); end if;
      end loop;
    elsif c.efecto = 'bt_jarra' then
      -- Jarra de propinas: +1 token cada 5 mesas
      cuenta := cuenta + 1;
      if cuenta >= meta then
        insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, 1, 'com_jarra', p_order);
        tokens := tokens + 1; cuenta := 0; hechos := hechos || jsonb_build_array(jsonb_build_object('efecto', c.efecto, 'tokens', 1));
      end if;
    elsif c.efecto = 'bt_mochi' then
      d := d || jsonb_build_object('bono', case when p_cayo then 0 else coalesce((d ->> 'bono')::int, 0) + 1 end);
    elsif c.efecto = 'bt_gallina' then
      if p_cayo and random() < 0.2 then
        gasta := true; hechos := hechos || jsonb_build_array(jsonb_build_object('efecto', c.efecto, 'rota', c.id)); end if;
    end if;
    if meta is not null then d := d || jsonb_build_object('cuenta', cuenta); end if;
    update public.com_compras x set datos = d, usado = x.usado or gasta, usado_at = case when gasta then now() else x.usado_at end where x.id = c.id;
  end loop;
  return jsonb_build_object('cartas', cartas, 'tokens', tokens, 'hechos', hechos);
end $$;

-- El botín nunca frena un cobro (13/12): si la base corta por tiempo mientras se tira (o el cobro ya viene lento), la mesa queda
-- pendiente y la tira el panel de quien la abrió (mis_estado → drp_pendientes_revisar). drp_mesa_cobrada no tira dos veces.
create table if not exists public.drp_mesas_pendientes (
  order_id bigint primary key references public.pos_orders(id) on delete cascade,
  at       timestamptz not null default now()
);
alter table public.drp_mesas_pendientes enable row level security;
create or replace function public.drp_tras_cobro() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if clock_timestamp() - statement_timestamp() > interval '4 seconds' then
    insert into public.drp_mesas_pendientes (order_id) values (new.id) on conflict do nothing;
    return null;
  end if;
  begin perform public.drp_mesa_cobrada(new.id);
  exception when query_canceled then insert into public.drp_mesas_pendientes (order_id) values (new.id) on conflict do nothing;
            when others then raise warning 'drops: %', sqlerrm;
  end;
  return null;
end $$;
-- Tira el botín de las mesas que quedaron pendientes (las que abrió p_emp; null: todas), de a pocas
create or replace function public.drp_pendientes_revisar(p_emp bigint default null) returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select x.order_id from public.drp_mesas_pendientes x join public.pos_orders o on o.id = x.order_id
           where p_emp is null or o.opened_by = p_emp order by x.at limit 5 for update of x skip locked loop
    begin perform public.drp_mesa_cobrada(r.order_id); exception when others then raise warning 'drops pendiente: %', sqlerrm; end;
    delete from public.drp_mesas_pendientes where order_id = r.order_id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.drp_pendientes_revisar(bigint) from anon, public, authenticated;
drop trigger if exists drp_tras_cobro on public.pos_orders;
create trigger drp_tras_cobro after update of status on public.pos_orders
  for each row when (new.status = 'cobrada' and old.status is distinct from 'cobrada') execute function public.drp_tras_cobro();

-- Solo la mesa da botín (Edgar, 10/12): las 5 estrellas y los cofres de las misiones ya no tiran
drop trigger if exists drp_tras_opinion on public.opiniones;
drop trigger if exists drp_tras_logro on public.mis_logros;
drop function if exists public.drp_tras_opinion();
drop function if exists public.drp_tras_logro();

-- Si una comanda cobrada se anula: sus cartas salen de la mochila; las que ya se vendieron descuentan esos puntos. (21/12) La
-- reservada para un cambio también se anula: el cambio ya no se puede hacer y trueques.sql lo cancela
create or replace function public.drp_tras_anular() returns trigger
language plpgsql security definer set search_path = public as $$
declare v record;
begin
  begin
    update public.drp_cartas set estado = 'anulada', usado_at = now() where order_id = new.id and estado in ('mochila', 'reservada') and origen in ('mesa', 'cinco');
    for v in select x.employee_id, sum(x.puntos)::int pts from public.drp_ventas x join public.drp_cartas c on c.id = x.carta_id
             where c.order_id = new.id and c.origen in ('mesa', 'cinco') and c.estado = 'vendida' group by x.employee_id loop
      if v.pts > 0 then
        insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (v.employee_id, -v.pts, 'drop_anulado', new.id);
      end if;
    end loop;
    update public.drp_cartas set estado = 'anulada' where order_id = new.id and estado = 'vendida' and origen in ('mesa', 'cinco');
    -- (Parte 9, tanda B) los tokens que dio la mesa se descuentan una sola vez, aunque se anule dos veces
    insert into public.mis_puntos (employee_id, delta, motivo, ref_id)
    select m.employee_id, -sum(m.delta)::int, 'com_anulado', new.id from public.mis_puntos m
    where m.ref_id = new.id and m.motivo in ('com_galletas', 'com_jarra', 'drp_tokens', 'com_anulado') group by m.employee_id having sum(m.delta) > 0;
    -- (15/12) los tokens directos del botín: su fila queda anulada (los tokens se descontaron arriba)
    update public.drp_cartas set estado = 'anulada' where order_id = new.id and item_id = 'tokens' and estado = 'usada' and origen in ('mesa', 'cinco');
  exception when others then raise warning 'drops: %', sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists drp_tras_anular on public.pos_orders;
create trigger drp_tras_anular after update of status on public.pos_orders
  for each row when (old.status = 'cobrada' and new.status is distinct from 'cobrada') execute function public.drp_tras_anular();

-- ============================================================================ La tablet y la expendedora
-- Todo con el PIN de la maid (pos_auth). La mochila, el libro, los packs, la máquina y los juegos se usan también con
-- comandas propias abiertas (Edgar 13/12); lo único que espera a que las termine es poner o sacar los potenciadores de sus
-- espacios (mis_sin_mesas, drp_libre). El aviso del drop sale igual durante el servicio (mis_estado → drp_tablet).

-- avisado: la tablet ya mostró el aviso de 3 segundos; visto: la maid ya la vio en la mochila
alter table public.drp_cartas add column if not exists avisado boolean not null default false;
-- Si la mochila está llena, lo que suelta una mesa se pierde (Edgar, 9/12): la carta queda «perdida» y el aviso lo dice.
-- Un plato que se quemó al cocinar queda «quemada» (no está en la mochila ni vale nada; ver drp_cocinar).
-- Cambios entre maids (trueques.sql, Edgar 21/12): el ingrediente que una ofrece queda «reservada» mientras la compañera no
-- responde (sigue ocupando su espacio, pero no se vende, no se cocina ni se usa) y, hecho el cambio, «trocada».
alter table public.drp_cartas drop constraint if exists drp_cartas_estado_check;
alter table public.drp_cartas add constraint drp_cartas_estado_check
  check (estado in ('mochila', 'vendida', 'usada', 'anulada', 'perdida', 'quemada', 'reservada', 'trocada'));
create index if not exists drp_cartas_at on public.drp_cartas (at);

-- Las 4 cosas nuevas del bolso, en la fila de objetos de la expendedora (documento aprobado): 3 días cada una
-- (Parte 3, Edgar 13/12: lo del bolso ya no vence, así que cuestan «precio × 7 ÷ días», como una semana de antes)
insert into public.com_catalogo (id, nombre, texto, icono, efecto, nivel, puntos, dias, orden) values
  (32, 'Gato de la suerte', 'Cada mesa tuya suma +7 % de botín, y al cocinar se te quema 10 % menos', '🐈', 'drp_suerte', 0, 16, 3, 81),
  (33, 'Bolsillo extra', 'Cada botín trae 15 % de chance de un ingrediente común más', '👝', 'drp_bolsillo', 0, 12, 3, 82),
  (34, 'Olfato de chef', 'Salen más seguido los ingredientes de la receta que marques en tu libro (no en los packs), y al cocinar se te quema 10 % menos', '👃', 'drp_olfato', 1, 14, 3, 83),
  (35, 'Trébol de packs', 'Packs: 1 de cada 15 botines en vez de 1 de cada 20', '🃏', 'drp_trebol', 1, 19, 3, 84),
  -- Botín por mesa (Edgar, 10/12): se combinan con lo que se vende; se tienen desde el inicio (nivel 0)
  (36, 'Mazo de dangos', 'Cada Dango que pida tu mesa suma +5 % de botín', '🍡', 'bt_mazo', 0, 12, 3, 91),
  (37, 'Calculabot', 'El primer plato que comandas en cada mesa da el doble de puntos de botín', '🤖', 'bt_calc', 0, 14, 3, 92),
  (38, 'Cinta de Miso', 'Cada ramen de tu mesa da +1 punto de botín', '🎗️', 'bt_miso', 0, 14, 3, 93),
  (39, 'Moño de Dango', 'Cada bebida o postre de tu mesa da +1 punto de botín', '🎀', 'bt_dango', 0, 12, 3, 94),
  (40, 'Mando de Imo', 'Cada entrada, sushi o especial de tu mesa da +1 punto de botín', '🎮', 'bt_imo', 0, 14, 3, 95),
  (41, 'Sello Hokage', 'Cada Hokage de tu mesa da +5 puntos de botín más', '🔖', 'bt_hokage', 0, 19, 3, 96),
  (42, 'Bento completo', 'Si tu mesa pide entrada, ramen, bebida y postre, sus puntos de botín valen ×1,5', '🍱', 'bt_bento', 0, 16, 3, 97),
  (43, 'Linterna de la tarde', 'Tus mesas que se cobran de 3 a 6 p. m. suman +5 % de botín', '🏮', 'bt_linterna', 0, 9, 3, 98),
  (44, 'Tarjeta de cliente', 'Si tu mesa tiene cliente con WhatsApp y permiso para escribirle, suma +5 % de botín', '💳', 'bt_cliente', 0, 9, 3, 99)
on conflict (id) do update set nombre = excluded.nombre, texto = excluded.texto, icono = excluded.icono, efecto = excluded.efecto,
  nivel = excluded.nivel, puntos = excluded.puntos, dias = excluded.dias, orden = excluded.orden, updated_at = now();

-- Parte 9, tanda A (Edgar aprobó el 13/12): 15 potenciadores de botín por la mesa. Los precios salen de cuánto suman en las
-- mesas reales (821 mesas de 4 semanas); la rareza dice cuánto salen en la expendedora; también pueden salir en los packs.
-- Desde el inicio (nivel 0), como los demás de botín; no vencen.
insert into public.com_catalogo (id, nombre, texto, icono, efecto, nivel, puntos, dias, orden, rareza, en_packs) values
  (45, 'Par', 'Si tu mesa tiene 2 o más del mismo producto, suma +2 % de botín', '♥️', 'bt_par', 0, 7, 3, 101, 'comun', true),
  (46, 'Trío', 'Si tu mesa tiene 3 o más del mismo producto, suma +3 % de botín', '♦️', 'bt_trio', 0, 6, 3, 102, 'comun', true),
  (47, 'Doble par', 'Si tu mesa tiene 2 pares de productos distintos, suma +8 % de botín', '🎴', 'bt_doble_par', 0, 8, 3, 103, 'poco', true),
  (48, 'Full house', 'Si tu mesa tiene 3 de un producto y 2 de otro, suma +12 puntos de botín', '🃏', 'bt_full', 0, 7, 3, 104, 'comun', true),
  (49, 'Cuatro de un tipo', 'Si tu mesa tiene 4 o más del mismo producto, suma +10 % de botín', '⭐', 'bt_cuatro', 0, 6, 3, 105, 'comun', true),
  (50, 'Familia', 'Si tu mesa tiene 5 productos distintos o más, su chance de botín vale ×1,25', '🍽️', 'bt_familia', 0, 8, 3, 106, 'poco', true),
  (51, 'Hielera', 'Si tu mesa pide 4 bebidas o más, suma +6 % de botín', '🧊', 'bt_hielera', 0, 6, 3, 107, 'comun', true),
  (52, 'Lord valramero', 'Si tu mesa pide 3 ramen o más, suma +10 % de botín', '🍜', 'bt_valramero', 0, 7, 3, 108, 'comun', true),
  (53, 'El rey de los juegos', 'Si tu mesa pide 2 Hokage o más, el botín es seguro (100 %)', '🎲', 'bt_rey', 0, 12, 3, 109, 'leg', true),
  (54, 'Número 2', 'En las mesas pares, cada producto suma +1 % de botín', '2️⃣', 'bt_num2', 0, 9, 3, 110, 'poco', true),
  (55, 'Número 3', 'En las mesas impares, cada producto suma +1 % de botín', '3️⃣', 'bt_num3', 0, 10, 3, 111, 'poco', true),
  (56, 'El sol', 'Tus mesas que se cobran de 11:30 a. m. a 5 p. m. suman +9 puntos de botín', '☀️', 'bt_sol', 0, 15, 3, 112, 'raro', true),
  (57, 'La luna', 'Tus mesas que se cobran de 5 p. m. a 10:30 p. m. suman +10 puntos de botín', '🌙', 'bt_luna', 0, 15, 3, 113, 'raro', true),
  (58, 'Lentes 3D', 'Los lunes, cada mesa tuya suma +15 puntos de botín', '🕶️', 'bt_lentes', 0, 10, 3, 114, 'poco', true),
  (59, 'Despertador', 'Tu primera mesa del día suma +20 puntos de botín', '⏰', 'bt_despertador', 0, 10, 3, 115, 'poco', true)
on conflict (id) do update set nombre = excluded.nombre, texto = excluded.texto, icono = excluded.icono, efecto = excluded.efecto,
  nivel = excluded.nivel, puntos = excluded.puntos, dias = excluded.dias, orden = excluded.orden, rareza = excluded.rareza,
  en_packs = excluded.en_packs, updated_at = now();

-- Parte 9, tanda B (Edgar aprobó el 13/12): 14 potenciadores de contadores y azar. Los precios salen de cuánto rinden en las
-- mesas reales (825 mesas de 4 semanas); se consiguen como los de la tanda A (expendedora por rareza y packs). Los
-- contadores van en com_compras.datos («cuenta»; la Señorita mochi, «bono») y solo avanzan con el potenciador puesto.
insert into public.com_catalogo (id, nombre, texto, icono, efecto, nivel, puntos, dias, orden, rareza, en_packs) values
  (60, 'Reloj de arena', 'Cada 30 mesas tuyas te da 1 pack al azar y vuelve a empezar', '⏳', 'bt_reloj', 0, 32, 3, 116, 'leg', true),
  (61, 'Tarjeta de puntos regular', 'A las 3 mesas tuyas se cambia por 1 ingrediente común al azar', '🎫', 'bt_tarjeta', 0, 1, 3, 117, 'comun', true),
  (62, 'Tarjeta de puntos dorada', 'A las 5 mesas tuyas de $20 o más se cambia por 1 ingrediente al azar', '🎟️', 'bt_tarjeta_oro', 0, 2, 3, 118, 'poco', true),
  (63, 'Ensayo y error', 'Cada mesa tuya de hoy suma +1 de botín a las siguientes', '⚗️', 'bt_ensayo', 0, 17, 3, 119, 'raro', true),
  (64, 'Señorita mochi', 'Cada mesa tuya sin botín le suma +1 de botín; cuando sale botín, vuelve a 0', '🍡', 'bt_mochi', 0, 16, 3, 120, 'raro', true),
  (65, 'Tarro de galletas', '+1 token por cada 10 postres que vendas', '🍪', 'bt_galletas', 0, 8, 3, 121, 'comun', true),
  (66, 'Neko cola', 'Por cada 15 refrescos que vendas, 1 vale por un refresco gratis', '🥤', 'bt_neko', 0, 14, 3, 122, 'raro', true),
  (67, 'Jarra de propinas', '−10 % de botín en tus mesas y +1 token cada 5 mesas tuyas', '🫙', 'bt_jarra', 0, 10, 3, 123, 'poco', true),
  (68, 'Gallina dorada', '×1,5 la chance de botín; cada vez que te da botín, 1 de cada 5 veces se rompe', '🐔', 'bt_gallina', 0, 4, 3, 124, 'poco', true),
  (69, 'Guantelete de maid', '×1,5 la chance de botín si es el único potenciador puesto', '🧤', 'bt_guantelete', 0, 12, 3, 125, 'poco', true),
  (70, 'Dado de pan', 'Al cobrar una mesa, +1 a 6 % de botín; al cocinar, +1 a 6 % de que salga bien', '🍞', 'bt_dado_pan', 0, 12, 3, 126, 'poco', true),
  (71, 'Dado d20', 'Cada mesa tira un d20: 1 sin botín, 2 a 9 ×0,2 a ×0,9, 10 igual, 11 a 19 ×1,1 a ×1,9 y 20 botín seguro', '🎲', 'bt_d20', 0, 15, 3, 127, 'raro', true),
  (72, 'Guantes mágicos', 'Cuando tu mesa suelta botín, 5 % de chance de 1 ítem más', '✨', 'bt_guantes', 0, 6, 3, 128, 'comun', true),
  (73, 'Membresía', '«Cambiar» la expendedora gratis 1 vez al día', '💳', 'bt_membresia', 0, 15, 3, 129, 'raro', true)
on conflict (id) do update set nombre = excluded.nombre, texto = excluded.texto, icono = excluded.icono, efecto = excluded.efecto,
  nivel = excluded.nivel, puntos = excluded.puntos, dias = excluded.dias, orden = excluded.orden, rareza = excluded.rareza,
  en_packs = excluded.en_packs, updated_at = now();
-- Parte 9, tanda C (Edgar aprobó el 13/12): 11 potenciadores de cocina, espejos y objetos que se usan. Se consiguen como
-- los de las tandas A y B (expendedora por rareza y packs). Los usos del Extintor y de la Máquina van en com_compras.datos
-- («usos»); el Gato negro michelin guarda hasta cuándo no se saca («fijo_hasta»).
insert into public.com_catalogo (id, nombre, texto, icono, efecto, nivel, puntos, dias, orden, rareza, en_packs) values
  (74, 'Maid Gourmet', 'Si se te quema un plato: 25 % de salvar 2 de sus ingredientes', '👩‍🍳', 'bt_gourmet', 0, 6, 3, 130, 'poco', true),
  (75, 'Manopla rápida', 'Si se te quema un plato: 25 % de salvar 1 de sus ingredientes', '🧤', 'bt_manopla', 0, 3, 3, 131, 'comun', true),
  (76, 'Manopla ultra rápida', 'Si se te quema un plato: 35 % de salvar 1 de sus ingredientes', '⚡', 'bt_manopla_ultra', 0, 4, 3, 132, 'poco', true),
  (77, 'Extintor', 'Si se te quema un plato, salvas todos sus ingredientes. 2 usos', '🧯', 'bt_extintor', 0, 4, 3, 133, 'comun', true),
  (78, 'Gato negro michelin', '+10 % de que la receta salga bien y −10 % de botín. Una vez puesto, no se saca en 3 días', '🐈‍⬛', 'bt_gato_negro', 0, 8, 3, 134, 'raro', true),
  (79, 'Bolso de otra dimensión', '+5 espacios en la mochila. Si lo sacas y no caben, se pierden las cartas que sobran', '👜', 'bt_bolso_dim', 0, 10, 3, 135, 'poco', true),
  (80, 'Espejo de mano', 'Hace lo mismo que el potenciador de su derecha', '🪞', 'bt_espejo_der', 0, 18, 3, 136, 'raro', true),
  (81, 'Espejo holográfico', 'Hace lo mismo que el potenciador de su izquierda', '🔮', 'bt_espejo_izq', 0, 18, 3, 137, 'raro', true),
  (82, 'Máquina de jugo', 'Cambia 1 ingrediente por un líquido al azar de la misma rareza. 5 usos', '🧃', 'bt_jugo', 0, 6, 3, 138, 'poco', true),
  (83, 'Libro de magia', 'Puesto: eliges un ingrediente y cara o sello. Si aciertas, se vuelve neón, dorado o especial; si fallas, se pierde', '📖', 'bt_libro_magia', 0, 30, 3, 139, 'leg', true),
  (84, 'Moneda antimateria', 'Eliges un ingrediente de tu mochila y cara o sello. Si aciertas, se duplica; si fallas, se pierde', '🪙', 'bt_moneda', 0, 12, 3, 140, 'raro', true)
on conflict (id) do update set nombre = excluded.nombre, texto = excluded.texto, icono = excluded.icono, efecto = excluded.efecto,
  nivel = excluded.nivel, puntos = excluded.puntos, dias = excluded.dias, orden = excluded.orden, rareza = excluded.rareza,
  en_packs = excluded.en_packs, updated_at = now();
-- (Las cartas que dan los objetos, la Máquina de jugo y la Moneda antimateria, son de origen «objeto»: ver drp_cartas_origen_check
-- más abajo, con las fichas)
-- El Gato negro michelin: al ponerlo en un espacio (comprado, de un pack o movido) queda fijo ese día y los 2 siguientes
create or replace function public.com_fijar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.efecto = 'bt_gato_negro' and not new.fuera and not new.usado then
    if tg_op = 'INSERT' then
      new.datos := coalesce(new.datos, '{}'::jsonb) || jsonb_build_object('fijo_hasta', public.mis_hoy() + 2);
    elsif old.fuera then
      new.datos := coalesce(new.datos, '{}'::jsonb) || jsonb_build_object('fijo_hasta', public.mis_hoy() + 2);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists com_fijar on public.com_compras;
create trigger com_fijar before insert or update of fuera on public.com_compras for each row execute function public.com_fijar();
-- ¿Se puede sacar? (si no, el error dice desde cuándo)
create or replace function public.drp_fijo(p_c public.com_compras) returns void
language plpgsql stable security definer set search_path = public as $$
declare h date := (p_c.datos ->> 'fijo_hasta')::date;
begin
  if p_c.efecto = 'bt_gato_negro' and not p_c.fuera and h >= public.mis_hoy() then
    raise exception 'El Gato negro michelin no se puede sacar hasta el %', to_char(h + 1, 'DD/MM'); end if;
end $$;
-- Si la mochila queda con menos espacios de los que usa (se sacó o se vendió el Bolso de otra dimensión puesto), se pierden
-- las pilas de cartas que entraron último hasta que quepa todo
create or replace function public.drp_recortar(p_emp bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare sobra int; g record; n int := 0; cartas jsonb := '[]'::jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('mochila'), p_emp::int);
  sobra := public.drp_pilas(p_emp) - public.drp_espacios(p_emp, public.mis_nivel(p_emp, public.mis_hoy()));
  if sobra <= 0 then return null; end if;
  for g in select array_agg(c.id) as ids, min(c.item_id) as item, min(c.acabado) as acabado, min(i.nombre) as nombre, count(*)::int as k
           from public.drp_cartas c join public.drp_items i on i.id = c.item_id
           where c.employee_id = p_emp and c.estado = 'mochila'
           group by c.item_id, c.acabado, c.tercios, coalesce(c.datos ->> 'rareza', '')
           order by max(c.at) desc, max(c.id) desc limit sobra loop
    update public.drp_cartas set estado = 'perdida', usado_at = now(), visto = true, avisado = true,
      datos = datos || '{"sin_lugar": true}'::jsonb where id = any (g.ids);
    n := n + g.k;
    cartas := cartas || jsonb_build_array(jsonb_build_object('item', g.item, 'nombre', g.nombre, 'acabado', g.acabado, 'n', g.k));
  end loop;
  return jsonb_build_object('n', n, 'cartas', cartas);
end $$;
-- Cuántas cartas perdería si saca (p_sacar) o vende ese Bolso de otra dimensión puesto: sus espacios menos y, si lo saca, uno
-- más usado en la mochila (salvo que ya tenga uno igual guardado)
create or replace function public.drp_pierde(p_emp bigint, p_compra bigint, p_sacar boolean) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(z.k), 0)::int from (
    select count(*) as k from public.drp_cartas c where c.employee_id = p_emp and c.estado = 'mochila'
    group by c.item_id, c.acabado, c.tercios, coalesce(c.datos ->> 'rareza', '')
    order by max(c.at) desc, max(c.id) desc
    limit greatest(public.drp_pilas(p_emp)
                   + case when p_sacar and not exists (select 1 from public.com_compras x join public.com_compras y on y.id = p_compra
                                                       where x.employee_id = p_emp and x.comodin_id = y.comodin_id and x.fuera and not x.usado
                                                         and x.hasta >= public.mis_hoy()) then 1 else 0 end
                   - (public.drp_espacios(p_emp, public.mis_nivel(p_emp, public.mis_hoy())) - public.drp_dimension()), 0)) z $$;
-- «Usar» (Edgar, 13/12) la Máquina de jugo, el Libro de magia o la Moneda antimateria sobre un ingrediente de la mochila.
-- Máquina de jugo (puesta o guardada): el ingrediente pasa a ser otro líquido al azar de su misma rareza, con el mismo acabado
-- (Leche, Té, Café y Salsas, comunes; Caldo, poco común; Caldo de 12 horas y Matcha, raros; Caldo eterno); 5 usos y se gasta.
-- Libro de magia (solo puesto, sin límite): un ingrediente sin acabado y cara o sello; si acierta, se vuelve neón, dorado o
-- especial (4, 2 y 1 de cada 7, como caen en las mesas); si no, se pierde. Moneda antimateria (puesta o guardada, sin
-- límite): cualquier ingrediente y cara o sello; si acierta, se duplica (en la misma pila); si no, se pierde. Si la carta
-- va a quedar en una pila nueva, hace falta un espacio libre antes de tirar.
create or replace function public.drp_usar_objeto(p_emp bigint, p_pin text, p_compra bigint, p_carta bigint, p_lado text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare f date := public.mis_hoy(); o public.com_compras; k public.com_catalogo; c public.drp_cartas; it public.drp_items; rz text;
  sale text; gano boolean; nuevo text; ac text; r numeric; usos int; nueva jsonb; sola boolean;
begin
  perform public.pos_auth(p_emp, p_pin);
  perform public.drp_puede(p_emp);
  perform pg_advisory_xact_lock(hashtext('comodines'), p_emp::int);
  perform pg_advisory_xact_lock(hashtext('mochila'), p_emp::int);
  select * into o from public.com_compras where id = p_compra and employee_id = p_emp for update;
  if o.id is null or o.usado or o.hasta < f then raise exception 'Ese potenciador ya no está'; end if;
  if o.efecto not in ('bt_jugo', 'bt_libro_magia', 'bt_moneda') then raise exception 'Ese potenciador no se usa así'; end if;
  select * into k from public.com_catalogo where id = o.comodin_id;
  if o.efecto = 'bt_libro_magia' and o.fuera then raise exception 'Pon el Libro de magia en un espacio de potenciador para usarlo'; end if;
  select * into c from public.drp_cartas where id = p_carta and employee_id = p_emp for update;
  if c.id is null or c.estado <> 'mochila' then raise exception 'Esa carta ya no está en tu mochila'; end if;
  select * into it from public.drp_items where id = c.item_id;
  if it.tipo <> 'ingrediente' then raise exception 'Elige un ingrediente'; end if;
  if o.efecto = 'bt_libro_magia' and c.acabado <> '' then raise exception 'Elige un ingrediente sin neón, dorado ni especial'; end if;
  if o.efecto <> 'bt_jugo' and coalesce(p_lado, '') not in ('cara', 'sello') then raise exception 'Elige cara o sello'; end if;
  rz := coalesce(c.datos ->> 'rareza', it.rareza);
  sola := not exists (select 1 from public.drp_cartas x where x.employee_id = p_emp and x.estado = 'mochila' and x.id <> c.id
                        and x.item_id = c.item_id and x.acabado = c.acabado and x.tercios = c.tercios
                        and coalesce(x.datos ->> 'rareza', '') = coalesce(c.datos ->> 'rareza', ''));
  if o.efecto <> 'bt_moneda' and not sola and public.drp_pilas(p_emp) >= public.drp_espacios(p_emp, public.mis_nivel(p_emp, f)) then
    raise exception 'Tu mochila está llena: haz lugar para usar %', k.nombre; end if;
  if o.efecto = 'bt_jugo' then
    select i.id into nuevo from public.drp_items i
    where i.tipo = 'ingrediente' and i.activo and i.rareza = rz and i.id <> c.item_id
      and i.id in ('leche', 'te', 'cafe', 'salsas', 'caldo', 'caldo-12h', 'matcha', 'caldo-eterno')
    order by random() limit 1;
    if nuevo is null then raise exception 'No hay otro líquido de esa rareza: elige otro ingrediente'; end if;
    update public.drp_cartas set estado = 'usada', usado_at = now(), visto = true, avisado = true,
      datos = datos || jsonb_build_object('jugo', o.id) where id = c.id;
    nueva := public.drp_dar(p_emp, nuevo, c.acabado, 'objeto', null, jsonb_build_object('de', c.id, 'jugo', o.id));
    update public.drp_cartas set visto = true, avisado = true where id = (nueva ->> 'id')::bigint;
    usos := coalesce((o.datos ->> 'usos')::int, 0) + 1;
    update public.com_compras set datos = coalesce(datos, '{}'::jsonb) || jsonb_build_object('usos', usos), usado = usos >= 5,
      usado_at = case when usos >= 5 then now() else usado_at end where id = o.id;
    gano := true;
  else
    sale := case when random() < 0.5 then 'cara' else 'sello' end;
    gano := sale = p_lado;
    if not gano then
      update public.drp_cartas set estado = 'perdida', usado_at = now(), visto = true, avisado = true,
        datos = datos || jsonb_build_object(case when o.efecto = 'bt_moneda' then 'moneda' else 'magia' end, o.id) where id = c.id;
    elsif o.efecto = 'bt_libro_magia' then
      r := random() * 7;
      ac := case when r < 4 then 'neon' when r < 6 then 'dorado' else 'especial' end;
      update public.drp_cartas set acabado = ac, visto = true, avisado = true, datos = datos || jsonb_build_object('magia', o.id) where id = c.id;
      nueva := jsonb_build_object('id', c.id, 'item', c.item_id, 'tipo', it.tipo, 'nombre', it.nombre, 'rareza', rz, 'zona', it.zona,
                                  'acabado', ac, 'icono', it.icono, 'perdida', false);
    else
      nueva := public.drp_dar(p_emp, c.item_id, c.acabado, 'objeto', null,
                              case when c.datos ? 'rareza' then jsonb_build_object('rareza', c.datos ->> 'rareza') else '{}'::jsonb end
                              || jsonb_build_object('de', c.id, 'moneda', o.id));
      update public.drp_cartas set visto = true, avisado = true where id = (nueva ->> 'id')::bigint;
    end if;
  end if;
  return jsonb_build_object('objeto', jsonb_build_object('id', o.id, 'comodin', o.comodin_id, 'efecto', o.efecto, 'nombre', k.nombre,
                                                         'usos', usos, 'max', case when o.efecto = 'bt_jugo' then 5 end, 'gastado', coalesce(usos >= 5, false)),
    'antes', jsonb_build_object('id', c.id, 'item', c.item_id, 'tipo', it.tipo, 'nombre', it.nombre, 'rareza', rz, 'zona', it.zona,
                                'acabado', c.acabado, 'icono', it.icono),
    'lado', p_lado, 'salio', sale, 'gano', gano, 'carta', nueva);
end $$;

-- A cuánto llega el contador de cada uno (null: no tiene)
create or replace function public.com_meta(p_efecto text) returns int language sql immutable set search_path = public as $$
  select case p_efecto when 'bt_reloj' then 30 when 'bt_tarjeta' then 3 when 'bt_tarjeta_oro' then 5 when 'bt_galletas' then 10
                       when 'bt_neko' then 15 when 'bt_jarra' then 5 end $$;
-- Los dados que se tiraron al cobrar (Dado de pan y Dado d20) y lo que dieron los contadores, en cada tirada de mesa
alter table public.drp_tiradas add column if not exists datos jsonb not null default '{}'::jsonb;

-- La misión extra de todos los días pasó a ser «Cocina 1 receta» (1 punto, fuera del servicio). La de antes, «Vende 3
-- artículos de la tienda del menú» (#58), se cumplió 2 veces en 14 días: queda apagada.
-- Parte 8 (Edgar, 13/12): ya no hay extra. «Cocina 1 receta» es una misión fácil más, que solo sale a quien tiene páginas
-- en el libro, y se suma «Vende 3 platos de tu libro» (regular, para quien tiene 3 páginas de platos de la carta).
insert into public.mis_catalogo (numero, texto, nivel, dias, tipo, params, activa, para, extra) values
  (114, 'Cocina 1 receta', 1, 'todos', 'drp_cocina', '{"n": 1}', true, 'todas', false)
on conflict (numero) do update set texto = excluded.texto, nivel = excluded.nivel, dias = excluded.dias, tipo = excluded.tipo,
  params = excluded.params, activa = excluded.activa, para = excluded.para, extra = excluded.extra, updated_at = now();
update public.mis_catalogo set extra = false, activa = false, updated_at = now() where numero = 58 and (extra or activa);
-- (nace prendida; si después se apaga desde Gestión, volver a aplicar este archivo no la prende)
insert into public.mis_catalogo (numero, texto, nivel, dias, tipo, params, activa, para, extra) values
  (116, 'Vende 3 platos de tu libro', 2, 'todos', 'drp_platos', '{"n": 3, "paginas": 3}', true, 'meseras', false)
on conflict (numero) do nothing;

-- Los premios en ítems de las misiones (Parte 8, Edgar 13/12). Van a la mochila como «cofre de misión» (si no cabe, se
-- pierde, como el botín) y solo con los drops prendidos (si no, la misión da solo sus tokens).
-- La misión del día: fácil, 1 ingrediente común; regular, 1 poco común (de cualquier zona); difícil, 1 ficha de póker.
create or replace function public.drp_premio_mision(p_emp bigint, p_nivel int, p_logro bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare it text;
begin
  if not coalesce((public.drp_ajustes() ->> 'activo')::boolean, false) or coalesce(p_nivel, 0) not between 1 and 3 then return null; end if;
  if p_nivel = 3 then it := (array['ficha-roja', 'ficha-negra', 'ficha-amarilla'])[1 + floor(random() * 3)::int];
  else
    it := public.drp_ingrediente(p_emp, 'todas', case when p_nivel = 2 then 'poco' else 'comun' end, false);
    if it is null then it := public.drp_ingrediente(p_emp, 'todas', 'comun', false); end if;
  end if;
  return public.drp_dar(p_emp, it, case when p_nivel = 3 then '' else public.drp_acabado() end, 'cofre', null,
                        jsonb_build_object('logro', p_logro, 'mision', 'dia'));
end $$;
-- La misión de la semana: 1 Chef pack y 1 ficha de póker (los 10 tokens los da mis_semana_revisar)
create or replace function public.drp_premio_semana(p_emp bigint, p_logro bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare dat jsonb := jsonb_build_object('logro', p_logro, 'mision', 'semana');
begin
  if not coalesce((public.drp_ajustes() ->> 'activo')::boolean, false) then return '[]'::jsonb; end if;
  return jsonb_build_array(public.drp_dar(p_emp, 'pack-chef', '', 'cofre', null, dat),
                           public.drp_dar(p_emp, (array['ficha-roja', 'ficha-negra', 'ficha-amarilla'])[1 + floor(random() * 3)::int], '', 'cofre', null, dat));
end $$;

-- ---------------------------------------------------------------- Ayudas de la tablet
create or replace function public.drp_rango(p_rareza text) returns int language sql immutable set search_path = public as $$
  select case p_rareza when 'poco' then 1 when 'raro' then 2 when 'leg' then 3 else 0 end $$;

-- «De cualquier zona» (Chef, Special e Idol pack): de todos los ingredientes juntos
create or replace function public.drp_zona_azar() returns text language sql volatile set search_path = public as $$
  select 'todas'::text $$;

-- La rareza de un ingrediente de los packs de cualquier zona, con las proporciones de los drops (sin packs ni páginas)
create or replace function public.drp_rareza_azar() returns text
language plpgsql volatile security definer set search_path = public as $$
declare d jsonb := public.drp_ajustes() -> 'dist'; c numeric := (d ->> 'comun')::numeric; p numeric := (d ->> 'poco')::numeric;
  r numeric := (d ->> 'raro')::numeric; l numeric := (d ->> 'leg')::numeric; x numeric;
begin
  x := random() * (c + p + r + l);
  if x < l then return 'leg'; elsif x < l + r then return 'raro'; elsif x < l + r + p then return 'poco'; end if;
  return 'comun';
end $$;

-- Lo que vale un plato en puntos: «factor_plato» veces lo que valen sus ingredientes al venderlos (Parte 10, Edgar 14/12: 2
-- veces; antes 1,5 veces unos valores «de cocina» que daban menos que venderlos sueltos), redondeado hacia arriba; con un
-- dorado, el triple. Lo que vale cada ingrediente al cocinarlo, en tercios: lo mismo que al venderlo (hoy común 3, poco común
-- 6, raro 12 y legendario 39: 1, 2, 4 y 13 tokens), y si cambia su venta en Gestión, cambia también aquí.
create or replace function public.drp_tercios_cocina(p_rareza text) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select max(i.tercios) from public.drp_items i where i.tipo = 'ingrediente' and i.activo and i.rareza = p_rareza), 0) $$;

create or replace function public.drp_valor_plato(p_tercios int, p_dorado boolean) returns int
language sql stable security definer set search_path = public as $$
  select (ceil((public.drp_ajustes() ->> 'factor_plato')::numeric * greatest(coalesce(p_tercios, 0), 0) / 3.0)
          * case when coalesce(p_dorado, false) then 3 else 1 end)::int $$;

-- Lo que vendió esta semana (lunes a domingo), en tercios de punto
create or replace function public.drp_semana(p_emp bigint, p_fecha date) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(v.tercios), 0)::int from public.drp_ventas v
  where v.employee_id = p_emp and v.semana = public.tienda_lunes(p_fecha) $$;

-- Para poner o sacar un potenciador de su espacio: sin comandas propias abiertas (si la regla está prendida). Con una mesa
-- abierta lo puesto se queda como está (Edgar 13/12), así no se cambia justo antes de cobrarla
create or replace function public.drp_libre(p_emp bigint) returns void
language plpgsql stable security definer set search_path = public as $$
declare n int;
begin
  if not public.mis_sin_mesas() then return; end if;
  n := public.mis_mesas_abiertas(p_emp);
  if n > 0 then
    raise exception 'Con mesas abiertas no se cambian los potenciadores puestos: te % % abierta%', case when n = 1 then 'queda' else 'quedan' end, n,
      case when n = 1 then '' else 's' end;
  end if;
end $$;

-- Puede usar la mochila ahora: juega y los drops están prendidos (con mesas propias abiertas también, Edgar 13/12)
create or replace function public.drp_puede(p_emp bigint) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.mis_juega(p_emp) then raise exception 'La mochila es para las meseras y cajeras'; end if;
  if not coalesce((public.drp_ajustes() ->> 'activo')::boolean, false) then raise exception 'Los drops están apagados por ahora'; end if;
end $$;

-- Las cartas de la mochila, como las muestra la tablet (los packs primero; después páginas, platos e ingredientes)
create or replace function public.drp_mochila(p_emp bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'item', c.item_id, 'tipo', i.tipo, 'nombre', i.nombre,
           'rareza', coalesce(c.datos ->> 'rareza', i.rareza), 'zona', i.zona, 'acabado', c.acabado, 'icono', i.icono,
           'tercios', c.tercios, 'receta', i.receta, 'base', i.base, 'origen', c.origen, 'visto', c.visto, 'at', c.at,
           'en_libro', case when i.tipo = 'receta' then exists (select 1 from public.drp_libro l where l.employee_id = p_emp and l.receta_id = i.receta) end,
           'nivel', case when i.tipo = 'receta' then (select l.nivel from public.drp_libro l where l.employee_id = p_emp and l.receta_id = i.receta) end)
         -- (la ficha negra que ya empezó: cuántas de sus 3 manos lleva; Parte 4)
         || case when c.item_id = 'ficha-negra' then jsonb_build_object('manos', (select count(*) from public.jgo_partidas p
              where p.employee_id = p_emp and p.juego = 'blackjack' and p.resultado ->> 'ficha' = c.id::text)) else '{}'::jsonb end
         order by case i.tipo when 'pack' then 0 when 'receta' then 1 when 'plato' then 2 else 3 end,
                  public.drp_rango(coalesce(c.datos ->> 'rareza', i.rareza)) desc, i.orden, c.acabado desc, c.id), '[]'::jsonb)
  from public.drp_cartas c join public.drp_items i on i.id = c.item_id
  where c.employee_id = p_emp and c.estado = 'mochila' $$;

-- «Cambiar» (Parte 5): cuántas veces cambió hoy la máquina la maid (0 = nunca: ve su máquina del día), lo que cuesta cada
-- vez («cambio» en los ajustes de los drops; 5 tokens) y la semilla de los sorteos de su máquina
create or replace function public.drp_cambio_n(p_emp bigint, p_fecha date) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select max(c.vuelta) from public.drp_cambios c where c.employee_id = p_emp and c.fecha = p_fecha), 0) $$;
create or replace function public.drp_precio_cambio() returns int
language sql stable security definer set search_path = public as $$
  select case when x ~ '^\d{1,3}$' and x::int between 1 and 500 then x::int else 5 end
  from (select coalesce(public.drp_ajustes() ->> 'cambio', '') as x) z $$;
-- Edgar, 14/12 (encuesta por WhatsApp): la máquina, distinta para cada maid. La semilla lleva siempre su id y la vuelta
-- (vuelta 0 = la de su día; «Cambiar» le saca la siguiente). Sin maid (p_emp nulo), la del día por la fecha, como antes.
create or replace function public.drp_semilla(p_emp bigint, p_fecha date) returns text
language sql stable security definer set search_path = public as $$
  select case when p_emp is null then p_fecha::text else p_fecha::text || ':m' || p_emp::text || ':' || public.drp_cambio_n(p_emp, p_fecha)::text end $$;

-- La expendedora del día: 3 ingredientes (un común, un poco común y un raro, o 1 de cada 5 días un legendario) y 3 de los
-- 6 packs. Distinta para cada maid (Edgar, 14/12; antes, la misma para todas): la semilla lleva su id y la vuelta de
-- «Cambiar» (Parte 5); cambia al empezar el día de turno. (La comida es tienda_hoy y los potenciadores, com_sorteo.)
-- Sin maid, la semilla es la fecha y sale la de antes (la chance del legendario es mis_azar(fecha, 3003) escrita con la semilla).
create or replace function public.drp_vitrina(p_fecha date, p_emp bigint)
returns table (fila text, slot int, ref text, precio int)
language sql stable security definer set search_path = public as $$
  with s as (select public.drp_semilla(p_emp, p_fecha) as t)
  (select 'ingredientes'::text, 1, i.id, i.precio from public.drp_items i, s
   where i.tipo = 'ingrediente' and i.activo and i.rareza = 'comun' order by md5(s.t || ':ing1:' || i.id) limit 1)
  union all
  (select 'ingredientes'::text, 2, i.id, i.precio from public.drp_items i, s
   where i.tipo = 'ingrediente' and i.activo and i.rareza = 'poco' order by md5(s.t || ':ing2:' || i.id) limit 1)
  union all
  (select 'ingredientes'::text, 3, i.id, i.precio from public.drp_items i, s
   where i.tipo = 'ingrediente' and i.activo
     and i.rareza = case when (('x' || substr(md5(s.t || '#3003'), 1, 7))::bit(28)::int % 100) < 20 then 'leg' else 'raro' end
   order by md5(s.t || ':ing3:' || i.id) limit 1)
  union all
  select 'packs'::text, (row_number() over (order by z.o))::int, z.id, z.precio from (
    select i.id, i.precio, md5(s.t || ':pack:' || i.id) as o from public.drp_items i, s
    where i.tipo = 'pack' and i.activo order by 3 limit greatest(coalesce((public.drp_ajustes() ->> 'tienda_por_fila')::int, 3), 0)) z
$$;
-- La del día sin maid (por la fecha)
create or replace function public.drp_vitrina(p_fecha date)
returns table (fila text, slot int, ref text, precio int)
language sql stable security definer set search_path = public as $$
  select * from public.drp_vitrina(p_fecha, null::bigint) $$;

-- ---------------------------------------------------------------- Lo que va en mis_estado (sin PIN: ya lo pidió mis_estado)
create or replace function public.drp_tablet(p_emp bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'activo', coalesce((public.drp_ajustes() ->> 'activo')::boolean, false),
    -- el botín de sus mesas que su tablet todavía no anunció (el aviso de 3 segundos), con la chance que tenía la mesa
    'nuevos', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'item', c.item_id, 'tipo', i.tipo, 'nombre', i.nombre, 'rareza', i.rareza,
                  'zona', i.zona, 'acabado', c.acabado, 'icono', i.icono, 'origen', c.origen, 'order_id', c.order_id, 'perdida', c.estado = 'perdida',
                  'mesa', (select t.area || ' ' || t.number from public.pos_orders o join public.pos_tables t on t.id = o.table_id where o.id = c.order_id),
                  'chance', (select t.chance from public.drp_tiradas t where t.id = c.tirada_id),
                  'tokens', (c.datos ->> 'tokens')::int,
                  -- (15/12) la ficha del Secreto 77: el aviso dice «SECRETO 77»
                  'secreto', c.datos ->> 'secreto',
                  -- (Parte 9, tanda B) el potenciador que la dio: Reloj de arena, tarjetas, Neko cola
                  'por', (select k.nombre from public.com_catalogo k where k.efecto = c.datos ->> 'por' limit 1))
                  order by c.id)
                from (select x.* from public.drp_cartas x
                      where x.employee_id = p_emp and not x.avisado and x.estado <> 'anulada'
                        and (x.origen in ('mesa', 'cinco', 'cofre') or (x.origen = 'especial' and x.datos ? 'secreto'))
                        and x.at > now() - interval '1 day' order by x.id limit 20) c
                join public.drp_items i on i.id = c.item_id), '[]'::jsonb),
    -- las mesas cobradas que no soltaron nada y que su tablet todavía no anunció («sin botín esta vez»)
    'sin_botin', coalesce((select jsonb_agg(jsonb_build_object('tirada', x.id, 'order_id', x.order_id, 'chance', x.chance, 'puntos', x.puntos,
                  'mesa', (select t.area || ' ' || t.number from public.pos_orders o join public.pos_tables t on t.id = o.table_id where o.id = x.order_id))
                  order by x.id)
                from (select y.* from public.drp_tiradas y where y.employee_id = p_emp and not y.avisado and y.motivo = 'mesa'
                        and y.at > now() - interval '1 day' order by y.id limit 10) x), '[]'::jsonb),
    'mochila', (select count(*) from public.drp_cartas x where x.employee_id = p_emp and x.estado = 'mochila'),
    'sin_ver', (select count(*) from public.drp_cartas x where x.employee_id = p_emp and x.estado = 'mochila' and not x.visto),
    -- los legendarios de hoy de todo el equipo (el anuncio en «Hoy»)
    'legendarios', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'quien', public.pos_emp_name(c.employee_id), 'nombre', i.nombre,
                  'acabado', c.acabado, 'at', c.at) order by c.at)
                from public.drp_cartas c join public.drp_items i on i.id = c.item_id
                where c.at >= public.mis_turno_ini(public.mis_hoy()) and i.rareza = 'leg' and i.tipo = 'ingrediente'
                  and c.origen in ('mesa', 'cinco', 'cofre', 'pack') and c.estado not in ('anulada', 'perdida')), '[]'::jsonb))
$$;

-- ---------------------------------------------------------------- Funciones de la tablet
-- Todo lo de la mochila, el libro, el bolso y las filas nuevas de la expendedora
create or replace function public.drp_estado(p_emp bigint, p_pin text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare f date := public.mis_hoy(); a jsonb := public.drp_ajustes(); niv int; ya int; total int; tope int; b jsonb; vuelta int; co jsonb;
begin
  perform public.pos_auth(p_emp, p_pin);
  if not public.mis_juega(p_emp) then return jsonb_build_object('juega', false); end if;
  niv := public.mis_nivel(p_emp, f);
  co := public.drp_quema(p_emp, f, 1);
  vuelta := public.drp_cambio_n(p_emp, f);
  ya := public.drp_semana(p_emp, f);
  tope := (a ->> 'tope_semana')::int * 3;
  select coalesce(sum(v.tercios), 0)::int into total from public.drp_ventas v where v.employee_id = p_emp;
  b := public.drp_bolso(p_emp, f);
  return jsonb_build_object(
    'juega', true, 'activo', coalesce((a ->> 'activo')::boolean, false), 'fecha', f,
    'mesas_abiertas', public.mis_mesas_abiertas(p_emp), 'sin_mesas', public.mis_sin_mesas(),
    'puntos', public.mis_saldo(p_emp),
    -- venta de la semana en tercios: con tope, la semana se cierra hasta el lunes (Parte 9, Edgar 13/12: sin tope = 0)
    'semana', jsonb_build_object('tercios', ya, 'tope', tope, 'cerrada', tope > 0 and ya >= tope, 'abre', public.tienda_lunes(f) + 7),
    'guardado', total % 3,   -- tercios que ya juntó para el próximo punto
    'ajustes', jsonb_build_object('base', a -> 'base', 'tope_suerte', a -> 'tope_suerte', 'dist', a -> 'dist', 'neon', a -> 'neon',
                 'dorado', a -> 'dorado', 'especial', a -> 'especial', 'factor_plato', a -> 'factor_plato', 'tope_semana', a -> 'tope_semana',
                 'minimo', a -> 'minimo', 'cada', a -> 'cada', 'max_monto', a -> 'max_monto'),
    'suerte', 1 + coalesce((b ->> 'suerte')::numeric, 0), 'efectos', b,
    'cartas', public.drp_mochila(p_emp),
    'mochila', jsonb_build_object('espacios', public.drp_espacios(p_emp, niv), 'usados', public.drp_pilas(p_emp), 'nivel', niv,
                 'base', coalesce((a -> 'mochila' ->> 'base')::int, 10), 'por_nivel', coalesce((a -> 'mochila' ->> 'por_nivel')::int, 2),
                 'mejora', coalesce((a -> 'mochila' ->> 'mejora')::int, 4),
                 'mejoras', (select count(*) from public.mis_ampliaciones m where m.employee_id = p_emp and m.tipo = 'mochila'),
                 'max_mejoras', jsonb_array_length(coalesce(a -> 'mochila' -> 'precios', '[15, 30, 50]'::jsonb)),
                 'precio', public.drp_precio_ampliar(p_emp, 'mochila')),
    -- Se quema al cocinar (Edgar, 9/12): la probabilidad de hoy con un plato de nivel 1, lo que la baja y la «Sartén de chef»
    -- (sale 1 de cada 3 días); la de cada receta, con su nivel, va en «recetas»
    'cocina', co || jsonb_build_object(
                 'max', jsonb_array_length(coalesce(public.drp_cocina_aj() -> 'precios', '[25, 50, 75]'::jsonb)),
                 'precio', public.drp_precio_ampliar(p_emp, 'cocina'), 'sale', public.drp_cocina_sale(f), 'hoy', public.drp_cocina_hoy(p_emp, f),
                 'cada_dias', greatest(coalesce((public.drp_cocina_aj() ->> 'cada_dias')::int, 3), 1)),
    -- Los objetos de la máquina que desbloqueó cocinando recetas nuevas, y lo que desbloquea la próxima
    'objetos', jsonb_build_object('activo', public.com_desbloqueo_activo(),
                 'libres', (select count(*) from public.com_catalogo k where k.nivel is not null and public.com_listo(k.efecto) and public.com_libre(p_emp, k.id)),
                 'total', (select count(*) from public.com_catalogo k where k.nivel is not null and public.com_listo(k.efecto)),
                 'proximos', public.com_proximos(p_emp)),
    'recetas', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'nombre', r.nombre, 'dish_id', r.dish_id,
                  'ingredientes', (select jsonb_agg(jsonb_build_object('item', i.id, 'n', (e.x ->> 'n')::int, 'nombre', i.nombre, 'icono', i.icono,
                                                      'zona', i.zona, 'rareza', i.rareza, 'insumos', i.insumos) order by e.o)
                                   from jsonb_array_elements(r.ingredientes) with ordinality e(x, o) join public.drp_items i on i.id = e.x ->> 'item'),
                  'tiene', l.receta_id is not null, 'marcada', coalesce(l.marcada, false),
                  -- Parte 7: su nivel (null si no la tiene) y lo que se quema con ese nivel
                  'nivel', l.nivel, 'quema', greatest((co ->> 'piso')::int, (co ->> 'quema')::int - (coalesce(l.nivel, 1) - 1) * (co ->> 'por_nivel')::int),
                  -- (Parte 10: lo que valen sus ingredientes al venderlos, sin pedir la tabla de nuevo por cada uno)
                  'valor', public.drp_valor_plato((select sum((e ->> 'n')::int * i.tercios)::int from jsonb_array_elements(r.ingredientes) e
                                                   join public.drp_items i on i.id = e ->> 'item'), false),
                  'cocinadas', (select count(*) from public.drp_cartas x where x.employee_id = p_emp and x.item_id = 'plato-' || r.id and x.origen = 'cocina' and x.estado <> 'quemada'),
                  'quemadas', (select count(*) from public.drp_cartas x where x.employee_id = p_emp and x.item_id = 'plato-' || r.id and x.origen = 'cocina' and x.estado = 'quemada'))
                  order by r.orden)
                from public.drp_recetas r left join public.drp_libro l on l.employee_id = p_emp and l.receta_id = r.id
                where r.activa), '[]'::jsonb),
    'bolso', jsonb_build_object('espacios', public.com_espacios_de(p_emp), 'ocupados', public.com_ocupados(p_emp, f),
                'max', greatest(coalesce((public.com_reglas() ->> 'activos_max')::int, 3), 1), 'precio', public.drp_precio_ampliar(p_emp, 'bolso'),
                'objetos', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'comodin', c.comodin_id, 'nombre', k.nombre, 'icono', k.icono,
                              'texto', k.texto, 'efecto', c.efecto, 'rareza', k.rareza, 'de_pack', c.datos ? 'pack',
                              'venta', ceil(k.puntos / 2.0)::int,
                              'cuenta', case when public.com_meta(c.efecto) is not null then coalesce((c.datos ->> 'cuenta')::int, 0) end,
                              'meta', public.com_meta(c.efecto),
                              'bono', case when c.efecto = 'bt_mochi' then coalesce((c.datos ->> 'bono')::int, 0)
                                           when c.efecto = 'bt_ensayo' then (select count(*)::int from public.pos_orders o where o.opened_by = p_emp
                                             and o.kind = 'mesa' and o.status = 'cobrada' and public.pos_dia_turno(o.closed_at) = f) end,
                              'desde', c.desde, 'hasta', c.hasta, 'empieza', c.desde > f,
                              'dias', c.hasta - greatest(c.desde, f) + 1, 'sin_fin', c.hasta >= public.com_sin_fin(), 'fuera', c.fuera,
                              -- (Edgar, 16/12) la Foto de equipo y el Control de consola guardados se ponen (puestos, ya no se sacan) y
                              -- valen el día que se ponen; el Control dice a quién reta
                              'movible', public.com_movible(c.efecto) or c.fuera, 'un_dia', c.efecto in ('bandera', 'duelo'),
                              'con', case when c.efecto = 'duelo' then public.pos_emp_name((c.datos ->> 'rival')::bigint) end,
                              -- (Parte 9, tanda C) los usos del Extintor y de la Máquina de jugo, hasta cuándo no se saca el Gato negro,
                              -- qué copia cada espejo, cuántas cartas se pierden si se saca o se vende el Bolso puesto y cuáles se usan
                              'usos', case when c.efecto in ('bt_extintor', 'bt_jugo') then coalesce((c.datos ->> 'usos')::int, 0) end,
                              'usos_max', case c.efecto when 'bt_extintor' then 2 when 'bt_jugo' then 5 end,
                              'fijo_hasta', case when c.efecto = 'bt_gato_negro' and not c.fuera and (c.datos ->> 'fijo_hasta')::date >= f then (c.datos ->> 'fijo_hasta')::date end,
                              'copia', case when c.efecto in ('bt_espejo_der', 'bt_espejo_izq') and not c.fuera then
                                         (select jsonb_build_object('comodin', e.comodin_id, 'nombre', kk.nombre) from public.com_efectivas(p_emp, f) e
                                          join public.com_catalogo kk on kk.id = e.comodin_id where e.id = c.id and e.copia is not null) end,
                              'pierde', case when c.efecto = 'bt_bolso_dim' and not c.fuera then
                                          jsonb_build_object('sacar', public.drp_pierde(p_emp, c.id, true), 'vender', public.drp_pierde(p_emp, c.id, false)) end,
                              'usable', c.efecto in ('bt_jugo', 'bt_libro_magia', 'bt_moneda'))
                            order by c.fuera, c.desde, c.hasta, c.id)
                          from public.com_compras c join public.com_catalogo k on k.id = c.comodin_id
                          where c.employee_id = p_emp and not c.usado and c.hasta >= f and public.com_ocupa(c.efecto)), '[]'::jsonb)),
    'expendedora', coalesce((select jsonb_object_agg(q.fila, q.ofertas) from (
                    select v.fila, jsonb_agg(jsonb_build_object('slot', v.slot, 'ref', v.ref, 'precio', v.precio, 'nombre', i.nombre, 'tipo', i.tipo,
                             'rareza', i.rareza, 'zona', i.zona, 'icono', i.icono, 'tercios', i.tercios,
                             'comprado', exists (select 1 from public.drp_compras x where x.employee_id = p_emp and x.fecha = f and x.fila = v.fila
                                                   and x.slot = v.slot and x.cambio = vuelta))
                           order by v.slot) as ofertas
                    from public.drp_vitrina(f, p_emp) v join public.drp_items i on i.id = v.ref group by v.fila) q), '{}'::jsonb),
    -- «Cambiar» la máquina (Parte 5): lo que cuesta y cuántas veces la cambió hoy
    'cambio', jsonb_build_object('precio', public.drp_precio_cambio(), 'vuelta', vuelta, 'gratis', public.drp_cambio_gratis(p_emp, f)),
    'libro', jsonb_build_object('paginas', (select count(*) from public.drp_libro l join public.drp_recetas r on r.id = l.receta_id and r.activa where l.employee_id = p_emp),
                                'total', (select count(*) from public.drp_recetas r where r.activa)));
end $$;

-- La tablet ya mostró estas cartas: en el aviso del drop (p_aviso) o en la mochila
create or replace function public.drp_visto(p_emp bigint, p_pin text, p_ids bigint[], p_aviso boolean default false) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.pos_auth(p_emp, p_pin);
  if coalesce(p_aviso, false) then
    update public.drp_cartas set avisado = true where employee_id = p_emp and id = any (coalesce(p_ids, '{}'::bigint[])) and not avisado;
  else
    update public.drp_cartas set visto = true, avisado = true where employee_id = p_emp and id = any (coalesce(p_ids, '{}'::bigint[])) and not visto;
  end if;
end $$;

-- La tablet ya dijo «sin botín» de esas mesas
create or replace function public.drp_botin_visto(p_emp bigint, p_pin text, p_tiradas bigint[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.pos_auth(p_emp, p_pin);
  update public.drp_tiradas set avisado = true where employee_id = p_emp and id = any (coalesce(p_tiradas, '{}'::bigint[])) and not avisado;
end $$;

-- Vender una carta a la expendedora: el valor en tercios va juntándose y cada 3 tercios es 1 punto. Tope por semana: la
-- venta que pasa el tope se hace igual y cierra la semana hasta el lunes. Los packs se abren; una página se vende solo
-- si ya está en el libro (repetida).
create or replace function public.drp_vender(p_emp bigint, p_pin text, p_carta bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare f date := public.mis_hoy(); a jsonb := public.drp_ajustes(); c public.drp_cartas; it public.drp_items; tope int; ya int; antes int; pts int;
begin
  perform public.pos_auth(p_emp, p_pin);
  perform public.drp_puede(p_emp);
  perform pg_advisory_xact_lock(hashtext('puntos'), p_emp::int);   -- sus puntos se mueven de a uno (tienda, comodines, drops)
  select * into c from public.drp_cartas where id = p_carta and employee_id = p_emp for update;
  if c.id is null or c.estado <> 'mochila' then raise exception 'Esa carta ya no está en tu mochila'; end if;
  select * into it from public.drp_items where id = c.item_id;
  -- (Parte 9: los packs y las fichas se venden; la ficha negra que ya empezó, no)
  if it.id = 'ficha-negra' and exists (select 1 from public.jgo_partidas p where p.employee_id = p_emp and p.juego = 'blackjack'
                                       and p.resultado ->> 'ficha' = c.id::text) then
    raise exception 'Esta ficha ya empezó: juega las manos que le quedan'; end if;
  if it.tipo = 'receta' and not exists (select 1 from public.drp_libro where employee_id = p_emp and receta_id = it.receta) then
    raise exception 'Primero pega esta página en tu libro: se venden solo las repetidas'; end if;
  if c.tercios <= 0 then raise exception 'Esta carta no se vende'; end if;
  tope := coalesce((a ->> 'tope_semana')::int, 0) * 3;
  ya := public.drp_semana(p_emp, f);
  if tope > 0 and ya >= tope then raise exception 'Ya vendiste tus % tokens de esta semana: vuelve el lunes', a ->> 'tope_semana'; end if;
  select coalesce(sum(v.tercios), 0)::int into antes from public.drp_ventas v where v.employee_id = p_emp;
  pts := ((antes + c.tercios) / 3) - (antes / 3);
  update public.drp_cartas set estado = 'vendida', usado_at = now(), visto = true, avisado = true where id = c.id;
  insert into public.drp_ventas (employee_id, carta_id, tercios, puntos, semana) values (p_emp, c.id, c.tercios, pts, public.tienda_lunes(f));
  if pts > 0 then insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, pts, 'drop_venta', c.id); end if;
  return jsonb_build_object('carta', c.id, 'nombre', it.nombre, 'tercios', c.tercios, 'ganados', pts, 'puntos', public.mis_saldo(p_emp),
                            'guardado', (antes + c.tercios) % 3, 'semana', ya + c.tercios, 'tope', tope, 'cerrada', tope > 0 and ya + c.tercios >= tope);
end $$;

-- Parte 9, tanda B: canjear el vale de la Neko cola: un refresco de lata sale a cocina como premio (Ref 0, en el cierre),
-- igual que la comida de la expendedora; hace falta la caja abierta.
create or replace function public.drp_canjear(p_emp bigint, p_pin text, p_carta bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.drp_cartas; it public.drp_items; ti bigint; r jsonb;
begin
  perform public.pos_auth(p_emp, p_pin);
  perform public.drp_puede(p_emp);
  perform pg_advisory_xact_lock(hashtext('mochila'), p_emp::int);
  select * into c from public.drp_cartas where id = p_carta and employee_id = p_emp for update;
  if c.id is null or c.estado <> 'mochila' then raise exception 'Esa carta ya no está en tu mochila'; end if;
  select * into it from public.drp_items where id = c.item_id;
  if it.tipo <> 'vale' then raise exception 'Esa carta no se canjea'; end if;
  select t.id into ti from public.tienda_items t where t.dish_id is not null and lower(t.nombre) = 'refresco' order by t.activo desc, t.id limit 1;
  if ti is null then raise exception 'No encuentro el refresco en la tienda: avísale a la caja'; end if;
  r := public.tienda_entregar(p_emp, p_pin, ti, 0, false, 'Vale de refresco', false);
  update public.drp_cartas set estado = 'usada', usado_at = now(), visto = true, avisado = true,
    datos = datos || jsonb_build_object('canje', r -> 'id', 'order_id', r -> 'order_id') where id = c.id;
  return jsonb_build_object('carta', c.id, 'nombre', it.nombre, 'premio', r ->> 'nombre', 'order_id', r -> 'order_id');
end $$;

-- Activar una carta: una página pasa al libro (si ya está, le sube 1 nivel a su receta); un especial se vuelve una copia de
-- un legendario al azar
create or replace function public.drp_activar(p_emp bigint, p_pin text, p_carta bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.drp_cartas; it public.drp_items; leg text; nueva jsonb; antes int; nv int;
begin
  perform public.pos_auth(p_emp, p_pin);
  perform public.drp_puede(p_emp);
  perform pg_advisory_xact_lock(hashtext('mochila'), p_emp::int);
  antes := public.drp_pilas(p_emp);
  select * into c from public.drp_cartas where id = p_carta and employee_id = p_emp for update;
  if c.id is null or c.estado <> 'mochila' then raise exception 'Esa carta ya no está en tu mochila'; end if;
  select * into it from public.drp_items where id = c.item_id;
  if it.tipo = 'receta' then
    -- una página repetida sube 1 nivel su receta (Parte 7, Edgar 13/12); en nivel 5 ya no sube: se vende
    select nivel into nv from public.drp_libro where employee_id = p_emp and receta_id = it.receta for update;
    if nv is not null then
      if nv >= 5 then raise exception 'Esa receta ya está en nivel 5: esta página repetida se vende'; end if;
      update public.drp_libro set nivel = nivel + 1 where employee_id = p_emp and receta_id = it.receta returning nivel into nv;
      update public.drp_cartas set estado = 'usada', usado_at = now(), visto = true, avisado = true, datos = datos || '{"subio": true}'::jsonb
      where id = c.id;
      return jsonb_build_object('subio', true, 'nivel', nv,
        'receta', (select jsonb_build_object('id', r.id, 'nombre', r.nombre, 'dish_id', r.dish_id) from public.drp_recetas r where r.id = it.receta));
    end if;
    insert into public.drp_libro (employee_id, receta_id) values (p_emp, it.receta);
    update public.drp_cartas set estado = 'usada', usado_at = now(), visto = true, avisado = true where id = c.id;
    return jsonb_build_object('libro', it.receta,
      'receta', (select jsonb_build_object('id', r.id, 'nombre', r.nombre, 'dish_id', r.dish_id, 'ingredientes', r.ingredientes)
                 from public.drp_recetas r where r.id = it.receta),
      'paginas', (select count(*) from public.drp_libro l join public.drp_recetas r on r.id = l.receta_id and r.activa where l.employee_id = p_emp),
      'total', (select count(*) from public.drp_recetas r where r.activa));
  elsif it.tipo = 'ingrediente' and c.acabado = 'especial' then
    select i.id into leg from public.drp_items i where i.tipo = 'ingrediente' and i.activo and i.rareza = 'leg' order by random() limit 1;
    if leg is null then raise exception 'No hay legendarios en la lista'; end if;
    update public.drp_cartas set estado = 'usada', usado_at = now(), visto = true, avisado = true where id = c.id;
    nueva := public.drp_dar(p_emp, leg, '', 'especial', null, jsonb_build_object('de', c.id, 'de_item', c.item_id));
    update public.drp_cartas set visto = true, avisado = true where id = (nueva ->> 'id')::bigint;
    perform public.drp_revisar_espacio(p_emp, antes, 'Tu mochila está llena: haz espacio para la carta nueva y vuelve a activarlo');
    return jsonb_build_object('carta', nueva);
  end if;
  raise exception 'Esta carta no se activa: se vende o se usa para cocinar';
end $$;

-- Cocinar una receta del libro. p_cartas: las cartas que eligió (cada una sirve si es su ingrediente, su versión premium o
-- un neón); sin elegir, se usan las más sencillas y el neón al final. El plato vale 1,5 veces sus cartas (el neón vale lo
-- suyo), el triple si lleva un dorado, y sale con el marco de su carta más rara.
-- Se puede quemar (Edgar, 9/12; drp_quema): se gastan las cartas y no sale nada (el plato queda «quemada», sin valor), pero
-- cuenta para «Cocina 1 receta». El espacio para el plato se revisa antes de saber si se quema. Una receta nueva que sale
-- bien desbloquea objetos de la máquina (com_desbloquear; al completar el libro, todos los que falten).
-- Parte 9, tanda C (Edgar, 13/12): si se quema, lo que salva ingredientes del plato quemado. Primero el Extintor (el puesto
-- más viejo con usos): salva todos y gasta 1 de sus 2 usos. Si no hay, cada Maid Gourmet (25 %: 2), Manopla rápida (25 %: 1)
-- y Manopla ultra rápida (35 %: 1) tira su suerte, también los que copia un espejo. Se salvan cartas al azar, nunca más de las
-- que llevaba el plato, y vuelven a la mochila (ocupan lo mismo que antes de cocinar).
create or replace function public.drp_rescate(p_emp bigint, p_fecha date, p_usar bigint[]) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare e public.com_compras; usos int; n int := 0; x record; quienes jsonb := '[]'::jsonb; ids bigint[];
begin
  select * into e from public.com_compras c where c.employee_id = p_emp and c.efecto = 'bt_extintor' and not c.usado and not c.fuera
    and p_fecha between c.desde and c.hasta order by c.id limit 1 for update;
  if e.id is not null then
    usos := coalesce((e.datos ->> 'usos')::int, 0) + 1;
    update public.com_compras set datos = coalesce(datos, '{}'::jsonb) || jsonb_build_object('usos', usos), usado = usos >= 2,
      usado_at = case when usos >= 2 then now() else usado_at end where id = e.id;
    n := cardinality(p_usar);
    quienes := jsonb_build_array(jsonb_build_object('efecto', 'bt_extintor', 'nombre', (select k.nombre from public.com_catalogo k where k.id = e.comodin_id),
                                                    'n', n, 'usos', usos, 'max', 2, 'gastado', usos >= 2));
  else
    for x in select c.efecto, c.copia, k.nombre from public.com_efectivas(p_emp, p_fecha) c join public.com_catalogo k on k.id = c.comodin_id
             where c.efecto in ('bt_gourmet', 'bt_manopla', 'bt_manopla_ultra') order by c.id loop
      if random() < (case x.efecto when 'bt_manopla_ultra' then 0.35 else 0.25 end) then
        n := n + case x.efecto when 'bt_gourmet' then 2 else 1 end;
        quienes := quienes || jsonb_build_array(jsonb_build_object('efecto', x.efecto, 'nombre', x.nombre, 'espejo', x.copia is not null,
                                                                   'n', case x.efecto when 'bt_gourmet' then 2 else 1 end));
      end if;
    end loop;
    n := least(n, cardinality(p_usar));
  end if;
  if n <= 0 then return null; end if;
  ids := array(select u from unnest(p_usar) u order by random() limit n);
  update public.drp_cartas set estado = 'mochila', usado_at = null, datos = (datos - 'plato' - 'quemada') || '{"salvada": true}'::jsonb
  where id = any (ids) and employee_id = p_emp;
  return jsonb_build_object('n', n, 'quienes', quienes,
    'cartas', (select jsonb_agg(jsonb_build_object('id', c.id, 'item', c.item_id, 'tipo', i.tipo, 'nombre', i.nombre, 'icono', i.icono,
                                                  'acabado', c.acabado, 'rareza', coalesce(c.datos ->> 'rareza', i.rareza), 'zona', i.zona) order by c.id)
               from public.drp_cartas c join public.drp_items i on i.id = c.item_id where c.id = any (ids)));
end $$;

create or replace function public.drp_cocinar(p_emp bigint, p_pin text, p_receta text, p_cartas bigint[] default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare f date := public.mis_hoy(); r public.drp_recetas; falta jsonb; usar bigint[] := '{}'; x record; k text; need int; slots int;
  tot int; dorado boolean; rz text; pts int; plato jsonb; primera boolean; neon_n int; msg text; antes int;
  q jsonb; quemado boolean; nuevos jsonb := '[]'::jsonb; rec jsonb; nv int; nv2 int; dpan int; salvo jsonb;
begin
  perform public.pos_auth(p_emp, p_pin);
  perform public.drp_puede(p_emp);
  antes := public.drp_pilas(p_emp);
  select * into r from public.drp_recetas where id = p_receta and activa;
  if r.id is null then raise exception 'Esa receta no existe'; end if;
  if not exists (select 1 from public.drp_libro where employee_id = p_emp and receta_id = r.id) then
    raise exception 'Esa receta todavía no está en tu libro'; end if;
  perform pg_advisory_xact_lock(hashtext('mochila'), p_emp::int);
  select nivel into nv from public.drp_libro where employee_id = p_emp and receta_id = r.id;
  -- lo que pide: {"fideos": 1, "caldo": 1, …}
  select jsonb_object_agg(e ->> 'item', (e ->> 'n')::int), sum((e ->> 'n')::int)::int into falta, slots from jsonb_array_elements(r.ingredientes) e;
  if p_cartas is not null and cardinality(p_cartas) > 0 then
    if cardinality(p_cartas) <> slots or (select count(distinct u) from unnest(p_cartas) u) <> slots then
      raise exception 'Elige % cartas para esta receta', slots; end if;
    for x in select c.id, c.acabado, coalesce(i.base, i.id) as ing from public.drp_cartas c join public.drp_items i on i.id = c.item_id
             where c.id = any (p_cartas) and c.employee_id = p_emp and c.estado = 'mochila' and i.tipo = 'ingrediente'
             order by (c.acabado = 'neon'), c.id for update of c loop
      if x.acabado <> 'neon' and coalesce((falta ->> x.ing)::int, 0) > 0 then
        falta := jsonb_set(falta, array[x.ing], to_jsonb((falta ->> x.ing)::int - 1));
      elsif x.acabado = 'neon' then
        select e.key into k from jsonb_each_text(falta) e where e.value::int > 0 order by e.key limit 1;
        if k is null then raise exception 'Sobran cartas para esta receta'; end if;
        falta := jsonb_set(falta, array[k], to_jsonb((falta ->> k)::int - 1));
      else
        raise exception 'Una de las cartas no sirve para esta receta';
      end if;
      usar := usar || x.id;
    end loop;
    if cardinality(usar) <> slots then raise exception 'Una de las cartas ya no está en tu mochila'; end if;
  else
    -- sin elegir: las normales primero, después las premium y las doradas; los especiales no (se activan) y el neón al final
    for k, need in select e.key, e.value::int from jsonb_each_text(falta) e loop
      for x in select c.id from public.drp_cartas c join public.drp_items i on i.id = c.item_id
               where c.employee_id = p_emp and c.estado = 'mochila' and i.tipo = 'ingrediente' and coalesce(i.base, i.id) = k
                 and c.acabado in ('', 'dorado') and not (c.id = any (usar))
               order by c.acabado = 'dorado', public.drp_rango(i.rareza), c.id limit need for update of c loop
        usar := usar || x.id;
        falta := jsonb_set(falta, array[k], to_jsonb((falta ->> k)::int - 1));
      end loop;
    end loop;
    select coalesce(sum(e.value::int), 0)::int into neon_n from jsonb_each_text(falta) e;
    if neon_n > 0 then
      msg := (select string_agg(i.nombre || case when e.value::int > 1 then ' ×' || e.value else '' end, ', ' order by i.orden)
              from jsonb_each_text(falta) e join public.drp_items i on i.id = e.key where e.value::int > 0);
      for x in select c.id from public.drp_cartas c join public.drp_items i on i.id = c.item_id
               where c.employee_id = p_emp and c.estado = 'mochila' and i.tipo = 'ingrediente' and c.acabado = 'neon' and not (c.id = any (usar))
               order by public.drp_rango(i.rareza), c.id limit neon_n for update of c loop
        usar := usar || x.id;
      end loop;
      if cardinality(usar) < slots then raise exception 'Te faltan ingredientes: %', msg; end if;
    end if;
  end if;
  select coalesce(sum(public.drp_tercios_cocina(coalesce(c.datos ->> 'rareza', i.rareza))), 0)::int, coalesce(bool_or(c.acabado = 'dorado'), false),
         (array_agg(coalesce(c.datos ->> 'rareza', i.rareza) order by public.drp_rango(coalesce(c.datos ->> 'rareza', i.rareza)) desc))[1]
    into tot, dorado, rz
  from public.drp_cartas c join public.drp_items i on i.id = c.item_id where c.id = any (usar);
  pts := public.drp_valor_plato(tot, dorado);
  -- «primera»: la primera vez que esta receta le sale bien (las quemadas no cuentan)
  primera := not exists (select 1 from public.drp_cartas y where y.employee_id = p_emp and y.item_id = 'plato-' || r.id and y.origen = 'cocina'
                           and y.estado <> 'quemada');
  update public.drp_cartas set estado = 'usada', usado_at = now(), visto = true, avisado = true where id = any (usar);
  plato := public.drp_dar(p_emp, 'plato-' || r.id, case when dorado then 'dorado' else '' end, 'cocina', null,
                          jsonb_build_object('rareza', rz, 'receta', r.id, 'cartas', to_jsonb(usar)));
  update public.drp_cartas set tercios = pts * 3, visto = true, avisado = true where id = (plato ->> 'id')::bigint;
  update public.drp_cartas set datos = datos || jsonb_build_object('plato', (plato ->> 'id')::bigint) where id = any (usar);
  perform public.drp_revisar_espacio(p_emp, antes, 'Tu mochila está llena: haz espacio para el plato (vende una carta) y vuelve a cocinar');
  rec := jsonb_build_object('id', r.id, 'nombre', r.nombre, 'dish_id', r.dish_id,
           'ingredientes', (select jsonb_agg(jsonb_build_object('item', i.id, 'nombre', i.nombre, 'n', (e ->> 'n')::int, 'insumos', i.insumos)
                                             order by i.orden)
                            from jsonb_array_elements(r.ingredientes) e join public.drp_items i on i.id = e ->> 'item'));
  -- ¿Se quemó?
  q := public.drp_quema(p_emp, f, nv);
  -- Dado de pan (Parte 9, tanda B): +1 a 6 % de que salga bien, por dado puesto, sin bajar del piso
  select coalesce(sum(1 + floor(random() * 6)), 0)::int into dpan from public.com_efectivas(p_emp, f) c where c.efecto = 'bt_dado_pan';
  if dpan > 0 then
    q := q || jsonb_build_object('quema', greatest((q ->> 'quema')::int - dpan, (q ->> 'piso')::int), 'dado_pan', dpan); end if;
  quemado := random() * 100 < (q ->> 'quema')::numeric;
  if quemado then
    update public.drp_cartas set estado = 'quemada', tercios = 0, acabado = '', usado_at = now(),
                                 datos = datos || jsonb_build_object('quema', (q ->> 'quema')::int)
    where id = (plato ->> 'id')::bigint;
    update public.drp_cartas set datos = datos || '{"quemada": true}'::jsonb where id = any (usar);
    -- Parte 9, tanda C: el Extintor, la Maid Gourmet y las manoplas salvan ingredientes (vuelven a la mochila)
    salvo := public.drp_rescate(p_emp, f, usar);
  elsif primera then
    nuevos := public.com_desbloquear(p_emp, r.id);
    -- al completar el libro (todas las recetas le salieron bien alguna vez), lo que falte se desbloquea
    if (select count(distinct pc.item_id) from public.drp_cartas pc join public.drp_recetas rc on 'plato-' || rc.id = pc.item_id and rc.activa
        where pc.employee_id = p_emp and pc.origen = 'cocina' and pc.estado <> 'quemada') >= (select count(*) from public.drp_recetas rc where rc.activa) then
      nuevos := nuevos || public.com_desbloquear(p_emp, r.id, true);
    end if;
  end if;
  -- Parte 7 (Edgar, 13/12): cada plato que sale bien sube 1 nivel su receta, hasta el 5
  if not quemado then
    update public.drp_libro set nivel = least(nivel + 1, 5) where employee_id = p_emp and receta_id = r.id returning nivel into nv2;
  end if;
  -- La misión extra «Cocina 1 receta» se revisa ahora (si algo falla, la da la revisión siguiente); un plato quemado también cuenta
  begin perform public.mis_revisar(p_emp, f, false); exception when others then null; end;
  if quemado then
    return jsonb_build_object('quemado', true, 'quema', (q ->> 'quema')::int, 'dado_pan', (q ->> 'dado_pan')::int, 'receta', rec, 'usadas', to_jsonb(usar), 'puntos', public.mis_saldo(p_emp),
                              'nivel', nv, 'salvo', salvo);
  end if;
  return jsonb_build_object('plato', plato || jsonb_build_object('rareza', rz, 'tercios', pts * 3), 'vale', pts, 'primera', primera,
    'receta', rec, 'usadas', to_jsonb(usar), 'puntos', public.mis_saldo(p_emp), 'quema', (q ->> 'quema')::int, 'dado_pan', (q ->> 'dado_pan')::int,
    'desbloqueados', nuevos,
    'nivel', coalesce(nv2, nv), 'nivel_antes', nv, 'subio', coalesce(nv2, nv) > nv);
end $$;

-- Abrir un pack: sus cartas pasan a la mochila y se dan vuelta una por una, la más rara al final
-- El potenciador que trae un pack (Parte 9, Edgar 13/12: 1 de cada 10 packs, «pack_potenciador» en los ajustes). Sale de
-- los que van en packs, por rareza, como en la expendedora: común o poco común 75 % (el común, el doble de seguido), raro
-- 20 % y legendario 5 %. Va a la mochila (Edgar, 13/12, como lo comprado): la maid lo pone cuando quiera (sin mesas
-- abiertas). Si la mochila está llena, se pone en un espacio de potenciador libre (aunque tenga mesas abiertas); si tampoco
-- hay, queda en la mochila igual (usa un espacio de más). No cuesta tokens ni cuenta como compra.
create or replace function public.drp_pack_potenciador(p_emp bigint, p_pack bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin return public.drp_potenciador_azar(p_emp, jsonb_build_object('pack', p_pack)); end $$;
-- (14/12) el sorteo del potenciador, para el pack y para el premio del Top maid: p_datos dice de dónde salió
create or replace function public.drp_potenciador_azar(p_emp bigint, p_datos jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare z numeric := random() * 100; t text; k public.com_catalogo; cid bigint; v_fuera boolean;
begin
  t := case when z < 5 then 'leg' when z < 25 then 'raro' else 'comun' end;
  select * into k from public.com_catalogo c where c.en_packs and c.nivel is not null and public.com_listo(c.efecto)
    and case when t = 'comun' then c.rareza in ('comun', 'poco') else c.rareza = t end
  order by -ln(greatest(random(), 1e-9)) / case c.rareza when 'comun' then 2 else 1 end limit 1;
  if k.id is null then
    select * into k from public.com_catalogo c where c.en_packs and c.nivel is not null and public.com_listo(c.efecto) and c.rareza in ('comun', 'poco')
    order by -ln(greatest(random(), 1e-9)) / case c.rareza when 'comun' then 2 else 1 end limit 1;
  end if;
  if k.id is null then return null; end if;
  -- (Edgar, 16/12) como lo comprado: en un espacio de potenciador libre si lo hay (vale ya); si no, en la mochila (aunque esté
  -- llena). Uno que no ocupa espacio (de un solo uso) espera en la mochila a que lo usen.
  v_fuera := not public.com_ocupa(k.efecto) or public.com_ocupados(p_emp, public.mis_hoy()) >= public.com_espacios_de(p_emp);
  insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta, fuera, datos)
  values (p_emp, k.id, k.efecto, 0, public.mis_hoy(), public.com_sin_fin(), v_fuera, coalesce(p_datos, '{}'::jsonb)) returning id into cid;
  return jsonb_build_object('id', cid, 'comodin', k.id, 'nombre', k.nombre, 'texto', k.texto, 'icono', k.icono, 'rareza', k.rareza, 'fuera', v_fuera);
end $$;

create or replace function public.drp_abrir(p_emp bigint, p_pin text, p_carta bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.drp_cartas; it public.drp_items; sale jsonb := '[]'::jsonb; i int; r numeric; k text; brilla int; dat jsonb; antes int; pot jsonb;
begin
  perform public.pos_auth(p_emp, p_pin);
  perform public.drp_puede(p_emp);
  perform pg_advisory_xact_lock(hashtext('mochila'), p_emp::int);
  antes := public.drp_pilas(p_emp);
  select * into c from public.drp_cartas where id = p_carta and employee_id = p_emp for update;
  if c.id is null or c.estado <> 'mochila' then raise exception 'Ese pack ya no está en tu mochila'; end if;
  select * into it from public.drp_items where id = c.item_id;
  if it.tipo <> 'pack' then raise exception 'Esa carta no es un pack'; end if;
  update public.drp_cartas set estado = 'usada', usado_at = now(), visto = true, avisado = true where id = c.id;
  dat := jsonb_build_object('pack', c.id);
  if it.zona is not null then
    -- Tokio, Dessert o Edo pack: 3 comunes, 1 poco común y 1 sorpresa (poco común 85 %, rara 12 %, legendaria 3 %), de su
    -- zona (el Tokio pack: ramen, postres y bebidas; el Dessert pack: solo postres y bebidas)
    for i in 1 .. 5 loop
      r := random();
      k := case when i <= 3 then 'comun' when i = 4 then 'poco' when r < 0.85 then 'poco' when r < 0.97 then 'raro' else 'leg' end;
      sale := sale || jsonb_build_array(public.drp_dar(p_emp, public.drp_ingrediente(p_emp, it.zona, k, false), public.drp_acabado(), 'pack', null, dat));
    end loop;
  elsif it.id = 'pack-chef' then
    -- 1 página que no tiene y 4 ingredientes de cualquier zona
    sale := sale || jsonb_build_array(public.drp_dar(p_emp, public.drp_pagina(p_emp), '', 'pack', null, dat));
    for i in 1 .. 4 loop
      sale := sale || jsonb_build_array(public.drp_dar(p_emp, public.drp_ingrediente(p_emp, public.drp_zona_azar(), public.drp_rareza_azar(), false),
                                                       public.drp_acabado(), 'pack', null, dat));
    end loop;
  elsif it.id = 'pack-special' then
    -- 5 de cualquier zona; una trae neón (70 %), dorado (25 %) o especial (5 %)
    brilla := 1 + floor(random() * 5)::int;
    for i in 1 .. 5 loop
      r := random();
      sale := sale || jsonb_build_array(public.drp_dar(p_emp, public.drp_ingrediente(p_emp, public.drp_zona_azar(), public.drp_rareza_azar(), false),
                 case when i = brilla then case when r < 0.70 then 'neon' when r < 0.95 then 'dorado' else 'especial' end else public.drp_acabado() end,
                 'pack', null, dat));
    end loop;
  elsif it.id = 'pack-idol' then
    -- 2 poco comunes y 1 raro asegurado, que 1 de cada 4 veces es legendario
    for i in 1 .. 3 loop
      k := case when i < 3 then 'poco' when random() < 0.25 then 'leg' else 'raro' end;
      sale := sale || jsonb_build_array(public.drp_dar(p_emp, public.drp_ingrediente(p_emp, public.drp_zona_azar(), k, false), public.drp_acabado(), 'pack', null, dat));
    end loop;
  else
    raise exception 'Ese pack no se puede abrir';
  end if;
  update public.drp_cartas set avisado = true where employee_id = p_emp and estado = 'mochila' and origen = 'pack' and (datos ->> 'pack')::bigint = c.id;
  perform public.drp_revisar_espacio(p_emp, antes, 'No te caben las cartas del pack: haz espacio en tu mochila y vuelve a abrirlo');
  select coalesce(jsonb_agg(e order by public.drp_rango(e ->> 'rareza')
                                     + case when e ->> 'tipo' = 'receta' then 0.6 when coalesce(e ->> 'acabado', '') <> '' then 0.5 else 0 end,
                                   (e ->> 'id')::bigint), '[]'::jsonb)
    into sale from jsonb_array_elements(sale) e where jsonb_typeof(e) = 'object';
  if random() * 100 < coalesce((public.drp_ajustes() ->> 'pack_potenciador')::numeric, 10) then pot := public.drp_pack_potenciador(p_emp, c.id); end if;
  return jsonb_build_object('pack', it.id, 'nombre', it.nombre, 'cartas', sale)
         || case when pot is not null then jsonb_build_object('potenciador', pot) else '{}'::jsonb end;
end $$;

-- Comprar en las filas nuevas de la expendedora: ingredientes y packs (la comida es tienda_canjear y los objetos, com_comprar)
create or replace function public.drp_comprar(p_emp bigint, p_pin text, p_fila text, p_slot int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare f date := public.mis_hoy(); v record; it public.drp_items; c jsonb; cid bigint; vuelta int;
begin
  perform public.pos_auth(p_emp, p_pin);
  perform public.drp_puede(p_emp);
  if coalesce(p_fila, '') not in ('ingredientes', 'packs') then raise exception 'Esa fila se compra con su botón de siempre'; end if;
  perform pg_advisory_xact_lock(hashtext('puntos'), p_emp::int);   -- (antes de leer la máquina: «Cambiar» toma el mismo)
  vuelta := public.drp_cambio_n(p_emp, f);
  select * into v from public.drp_vitrina(f, p_emp) x where x.fila = p_fila and x.slot = p_slot;
  if v.ref is null then raise exception 'Esa oferta ya no está: la máquina cambió'; end if;
  select * into it from public.drp_items where id = v.ref;
  if exists (select 1 from public.drp_compras where employee_id = p_emp and fecha = f and fila = p_fila and slot = p_slot and cambio = vuelta) then
    raise exception 'Ya la compraste hoy: mañana salen otras'; end if;
  if public.mis_saldo(p_emp) < v.precio then raise exception 'Te faltan % tokens para %', v.precio - public.mis_saldo(p_emp), it.nombre; end if;
  if not public.drp_cabe(p_emp, it.id, '', case when it.tipo = 'pack' then 0 else it.tercios end, '') then
    raise exception 'Tu mochila está llena: vende, cocina o abre un pack para hacer espacio'; end if;
  insert into public.drp_compras (employee_id, fecha, fila, slot, ref, puntos, cambio) values (p_emp, f, p_fila, p_slot, v.ref, v.precio, vuelta) returning id into cid;
  insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, -v.precio, 'drop_compra', cid);
  c := public.drp_dar(p_emp, v.ref, '', 'tienda', null, jsonb_build_object('compra', cid));
  update public.drp_cartas set visto = true, avisado = true where id = (c ->> 'id')::bigint;
  return jsonb_build_object('carta', c, 'puntos', public.mis_saldo(p_emp));
end $$;

-- «Cambiar» la máquina (Parte 5; Edgar, 13/12: sin límite, 5 tokens cada vez): otros potenciadores, ingredientes y packs
-- de hoy, solo para ella, hasta que empieza el día siguiente. La comida y las mejoras no cambian. Lo de la vuelta anterior
-- que ya compró queda comprado; lo nuevo se compra aparte.
-- Parte 9, tanda B: con la Membresía puesta, la primera vuelta del día es gratis (una por Membresía)
create or replace function public.drp_cambio_gratis(p_emp bigint, p_fecha date) returns boolean
language sql stable security definer set search_path = public as $$
  select (select count(*) from public.com_activas(p_emp, p_fecha) c where c.efecto = 'bt_membresia')
       > (select count(*) from public.drp_cambios x where x.employee_id = p_emp and x.fecha = p_fecha and x.puntos = 0) $$;

create or replace function public.drp_cambiar_maquina(p_emp bigint, p_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare f date := public.mis_hoy(); precio int := public.drp_precio_cambio(); n int; cid bigint;
begin
  perform public.pos_auth(p_emp, p_pin);
  perform public.drp_puede(p_emp);
  perform pg_advisory_xact_lock(hashtext('puntos'), p_emp::int);
  if public.drp_cambio_gratis(p_emp, f) then precio := 0; end if;
  if public.mis_saldo(p_emp) < precio then
    raise exception 'Te faltan % tokens para cambiar la máquina', precio - public.mis_saldo(p_emp); end if;
  n := public.drp_cambio_n(p_emp, f) + 1;
  insert into public.drp_cambios (employee_id, fecha, vuelta, puntos) values (p_emp, f, n, precio) returning id into cid;
  if precio > 0 then insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, -precio, 'drop_cambio', cid); end if;
  return jsonb_build_object('vuelta', n, 'pagado', precio, 'puntos', public.mis_saldo(p_emp), 'precio', public.drp_precio_cambio(),
                            'gratis', public.drp_cambio_gratis(p_emp, f));
end $$;

-- Ampliar para siempre en la expendedora (Edgar, 9/12): la «Mochila más grande» (+4 espacios, hasta 3 veces), un espacio
-- más en el bolso (empieza con 1, hasta 3) o un nivel de la «Sartén de chef» (−10 % de quemar, hasta 3; solo el día que
-- sale en la máquina, 1 de cada 3; desde el 16/12, sin el tope de un nivel por día). Cada vez cuesta más.
create or replace function public.drp_ampliar(p_emp bigint, p_pin text, p_tipo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare precio int; aid bigint; f date := public.mis_hoy();
begin
  perform public.pos_auth(p_emp, p_pin);
  if not public.mis_juega(p_emp) then raise exception 'La expendedora es para las meseras y cajeras'; end if;
  if coalesce(p_tipo, '') not in ('mochila', 'bolso', 'cocina') then raise exception 'Eso no se amplía'; end if;
  perform pg_advisory_xact_lock(hashtext('puntos'), p_emp::int);
  precio := public.drp_precio_ampliar(p_emp, p_tipo);
  if precio is null then
    raise exception '%', case p_tipo when 'mochila' then 'Tu mochila ya está al máximo' when 'cocina' then 'Tu Sartén de chef ya está al máximo'
                             else 'Ya tienes todos los espacios de potenciador' end; end if;
  if p_tipo = 'cocina' then
    if not public.drp_cocina_sale(f) then
      raise exception 'La Sartén de chef no está hoy en la máquina: sale 1 de cada % días', greatest(coalesce((public.drp_cocina_aj() ->> 'cada_dias')::int, 3), 1); end if;
    if public.drp_cocina_hoy(p_emp, f) then raise exception 'Hoy ya subiste tu Sartén de chef: el próximo nivel, la próxima vez que salga'; end if;
  end if;
  if public.mis_saldo(p_emp) < precio then raise exception 'Te faltan % tokens', precio - public.mis_saldo(p_emp); end if;
  insert into public.mis_ampliaciones (employee_id, tipo, puntos) values (p_emp, p_tipo, precio) returning id into aid;
  insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, -precio, 'ampliacion', aid);
  return jsonb_build_object('tipo', p_tipo, 'pagado', precio, 'puntos', public.mis_saldo(p_emp), 'precio', public.drp_precio_ampliar(p_emp, p_tipo),
    'espacios', case when p_tipo = 'mochila' then public.drp_espacios(p_emp, public.mis_nivel(p_emp, public.mis_hoy())) else public.com_espacios_de(p_emp) end,
    'nivel', case when p_tipo = 'cocina' then public.drp_cocina_nivel(p_emp) end,
    'quema', case when p_tipo = 'cocina' then (public.drp_quema(p_emp, f) ->> 'quema')::int end);
end $$;

-- Marcar la receta del libro que el Olfato de chef favorece (una a la vez; null = ninguna)
create or replace function public.drp_marcar(p_emp bigint, p_pin text, p_receta text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.pos_auth(p_emp, p_pin);
  perform public.drp_puede(p_emp);
  if p_receta is not null and not exists (select 1 from public.drp_libro where employee_id = p_emp and receta_id = p_receta) then
    raise exception 'Esa receta no está en tu libro'; end if;
  update public.drp_libro set marcada = coalesce(receta_id = p_receta, false) where employee_id = p_emp and marcada is distinct from coalesce(receta_id = p_receta, false);
  return jsonb_build_object('marcada', p_receta);
end $$;

-- Sacar un potenciador de su espacio (va a la mochila) o volver a ponerlo (sin mesas propias abiertas: Edgar 13/12). Guardado
-- no hace efecto, pero sigue contando sus días.
-- Parte 9, tanda C: el Gato negro michelin no se saca hasta que pasan sus 3 días puesto («fijo_hasta», el último). El Bolso de
-- otra dimensión se saca aunque la mochila esté llena: lo que no quepa se pierde (drp_recortar).
create or replace function public.drp_bolso_mover(p_emp bigint, p_pin text, p_compra bigint, p_dentro boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare f date := public.mis_hoy(); c public.com_compras; niv int; perdidas jsonb; msg text; rival bigint;
begin
  perform public.pos_auth(p_emp, p_pin);
  if not public.mis_juega(p_emp) then raise exception 'Los espacios de potenciador son para las meseras y cajeras'; end if;
  perform public.drp_libre(p_emp);
  perform pg_advisory_xact_lock(hashtext('comodines'), p_emp::int);
  select * into c from public.com_compras where id = p_compra and employee_id = p_emp for update;
  if c.id is null or c.usado or c.hasta < f then raise exception 'Ese potenciador ya se acabó'; end if;
  -- (Edgar, 16/12) la Foto de equipo y el Control de consola guardados en la mochila se ponen; puestos, ya no se sacan
  if not public.com_movible(c.efecto) and not (coalesce(p_dentro, true) and c.fuera and c.efecto in ('bandera', 'duelo')) then
    raise exception 'Ese potenciador no se saca de su espacio'; end if;
  niv := public.mis_nivel(p_emp, f);
  if coalesce(p_dentro, true) and c.fuera then
    if public.com_ocupados(p_emp, f) >= public.com_espacios_de(p_emp) then raise exception 'Tus espacios de potenciador están llenos: saca otro potenciador primero'; end if;
    if c.efecto = 'bandera' then
      -- vale el día que se pone, con las reglas de cuando se compra para hoy (com_hoy_no): una por día y no si el local ya pasó la meta
      perform pg_advisory_xact_lock(hashtext('comodines'), 0);
      if public.com_hoy_no(c.efecto, f) = 'bandera' then raise exception 'Hoy ya hay Foto de equipo: otra compañera la puso. Ponla otro día'; end if;
      if public.com_hoy_no(c.efecto, f) = 'meta' then raise exception 'El local ya pasó la meta de hoy por 10 %%: ponla otro día'; end if;
      update public.com_compras set fuera = false, desde = f, hasta = f where id = c.id;
      msg := 'Foto de equipo puesta: si hoy el local pasa la meta por 10 %, todas ganan +1';
    elsif c.efecto = 'duelo' then
      -- el reto empieza al ponerlo (hasta la hora límite del Control de consola) y la retada se entera en ese momento
      if public.com_hoy_no(c.efecto, f) = 'tarde' then
        raise exception 'El Control de consola se pone hasta las %: ponlo mañana',
          (public.com_duelo_hasta() + 11) % 12 + 1 || case when public.com_duelo_hasta() between 12 and 23 then ' p. m.' else ' a. m.' end; end if;
      rival := (c.datos ->> 'rival')::bigint;
      update public.com_compras set fuera = false, desde = f, hasta = f, datos = datos || jsonb_build_object('inicio', now()) where id = c.id;
      if rival is not null then
        insert into public.com_avisos (employee_id, icono, texto)
        values (rival, '🎮', coalesce(public.pos_emp_name(p_emp), 'Una compañera') || ' te retó con el Control de consola: ¡desde ahora, que gane la que más venda!');
      end if;
      msg := 'Reto con ' || coalesce(public.pos_emp_name(rival), 'tu compañera') || ': si desde ahora vendes más que ella, ganas 4 tokens';
    else
      update public.com_compras set fuera = false where id = c.id;
    end if;
  elsif not coalesce(p_dentro, true) and not c.fuera then
    perform public.drp_fijo(c);
    -- (en la mochila ocupa un espacio, salvo que ya tenga uno igual guardado: Edgar, 13/12)
    if c.efecto <> 'bt_bolso_dim' and public.com_mochila(p_emp) = 'llena' and not exists (select 1 from public.com_compras x where x.employee_id = p_emp
         and x.comodin_id = c.comodin_id and x.fuera and not x.usado and x.hasta >= f and x.id <> c.id) then
      raise exception 'Tu mochila está llena: haz lugar para guardar el potenciador'; end if;
    update public.com_compras set fuera = true where id = c.id;
    if c.efecto = 'bt_bolso_dim' then perdidas := public.drp_recortar(p_emp); end if;
  end if;
  return jsonb_build_object('id', c.id, 'fuera', not coalesce(p_dentro, true), 'ocupados', public.com_ocupados(p_emp, f), 'espacios', public.com_espacios_de(p_emp),
                            'perdidas', perdidas, 'mensaje', msg);
end $$;

-- Vender un potenciador de los espacios (Parte 9, Edgar 13/12): vale la mitad de lo que cuesta en la tienda, redondeado hacia
-- arriba (aunque haya salido gratis en un pack). Uno puesto, con mesas propias abiertas, no se vende (cambiaría el botín de
-- esas mesas, como sacarlo de su espacio); uno guardado, sí.
create or replace function public.drp_vender_objeto(p_emp bigint, p_pin text, p_compra bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare f date := public.mis_hoy(); c public.com_compras; k public.com_catalogo; pts int; perdidas jsonb;
begin
  perform public.pos_auth(p_emp, p_pin);
  if not public.mis_juega(p_emp) then raise exception 'Los espacios de potenciador son para las meseras y cajeras'; end if;
  perform pg_advisory_xact_lock(hashtext('comodines'), p_emp::int);
  perform pg_advisory_xact_lock(hashtext('puntos'), p_emp::int);   -- sus puntos se mueven de a uno (tienda, comodines, drops)
  select * into c from public.com_compras where id = p_compra and employee_id = p_emp for update;
  if c.id is null or c.usado or c.hasta < f or not public.com_ocupa(c.efecto) then raise exception 'Ese potenciador ya no está en tus espacios'; end if;
  -- (Edgar, 16/12) guardados en la mochila, la Foto de equipo y el Control de consola también se venden
  if not public.com_movible(c.efecto) and not c.fuera then raise exception 'Ese potenciador no se vende'; end if;
  if not c.fuera then perform public.drp_libre(p_emp); perform public.drp_fijo(c); end if;
  select * into k from public.com_catalogo where id = c.comodin_id;
  pts := ceil(coalesce(k.puntos, 0) / 2.0)::int;
  if pts <= 0 then raise exception 'Ese potenciador no se vende'; end if;
  update public.com_compras set usado = true, datos = coalesce(datos, '{}'::jsonb) || jsonb_build_object('vendido', now(), 'venta', pts) where id = c.id;
  insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, pts, 'com_venta', c.id);
  if c.efecto = 'bt_bolso_dim' and not c.fuera then perdidas := public.drp_recortar(p_emp); end if;
  return jsonb_build_object('compra', c.id, 'nombre', k.nombre, 'ganados', pts, 'puntos', public.mis_saldo(p_emp),
                            'ocupados', public.com_ocupados(p_emp, f), 'espacios', public.com_espacios_de(p_emp), 'perdidas', perdidas);
end $$;

-- La lista de una mesa (al tocar «Botín» en la mesa): sus puntos de botín plato por plato, lo que suman los objetos del bolso
-- de quien abrió la mesa, la chance de botín al cobrar y lo que puede salir. Si ya se cobró, también lo que salió. Sin
-- comanda: la lista de una zona. Las de Tokio y Feria, para llevar y delivery comparten la lista «tokio».
create or replace function public.drp_lista(p_emp bigint, p_pin text, p_order bigint default null, p_zona text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare a jsonb := public.drp_ajustes(); d jsonb := a -> 'dist'; o public.pos_orders; z text := p_zona; f date := public.mis_hoy();
  quien bigint := p_emp; b jsonb; bt jsonb; pk numeric; t numeric; hecha public.drp_tiradas;
  m jsonb := a -> 'pack_mesa'; mt numeric; packs jsonb := '[]'::jsonb; zp text;
begin
  perform public.pos_auth(p_emp, p_pin);
  if p_order is not null then
    select * into o from public.pos_orders where id = p_order;
    if o.id is null then raise exception 'Esa comanda no existe'; end if;
    z := public.drp_zona_orden(o.id);
    quien := coalesce(o.opened_by, p_emp);
    bt := public.drp_botin(o.id, quien, f);
    select * into hecha from public.drp_tiradas x where x.order_id = o.id and x.motivo = 'mesa';
  end if;
  b := public.drp_bolso(quien, f);
  pk := (d ->> 'pack')::numeric * case when coalesce((b ->> 'trebol')::boolean, false) then 20.0 / 15.0 else 1 end;
  t := (d ->> 'comun')::numeric + (d ->> 'poco')::numeric + pk + (d ->> 'pagina')::numeric + coalesce((d ->> 'tokens')::numeric, 0)
       + (d ->> 'raro')::numeric + (d ->> 'leg')::numeric;
  -- Qué pack es cuando sale un pack (como drp_pack): el de la zona de la mesa casi siempre; a veces Chef, Special o Idol.
  -- Sin mesa, los de las dos zonas (las de Tokio, Feria, para llevar y delivery sueltan el Tokio pack; las de Edo, el Edo pack)
  mt := nullif(coalesce((m ->> 'zona')::numeric, 90) + coalesce((m ->> 'chef')::numeric, 6) + coalesce((m ->> 'brillante')::numeric, 3)
               + coalesce((m ->> 'legendario')::numeric, 1), 0);
  foreach zp in array case when z is null then array['tokio', 'edo'] else array[z] end loop
    packs := packs || jsonb_build_array(jsonb_build_object('id', 'pack-' || zp, 'parte', coalesce((m ->> 'zona')::numeric, 90) / mt));
  end loop;
  packs := packs || jsonb_build_array(jsonb_build_object('id', 'pack-chef', 'parte', coalesce((m ->> 'chef')::numeric, 6) / mt),
                                      jsonb_build_object('id', 'pack-special', 'parte', coalesce((m ->> 'brillante')::numeric, 3) / mt),
                                      jsonb_build_object('id', 'pack-idol', 'parte', coalesce((m ->> 'legendario')::numeric, 1) / mt));
  return jsonb_build_object('zona', z, 'activo', coalesce((a ->> 'activo')::boolean, false),
    'puntos', bt -> 'puntos', 'extra', bt -> 'extra', 'chance', bt -> 'chance', 'detalle', bt -> 'detalle', 'objetos', bt -> 'objetos',
    'extras', bt -> 'extras', 'bento', bt -> 'bento',
    'por_punto', coalesce((a -> 'botin' ->> 'por_punto')::numeric, 1), 'tope', coalesce((a -> 'botin' ->> 'tope')::numeric, 200),
    -- Yummy, los premios de la tienda y las mesas que pasó la caja no dan botín (las cuentas de empleado y las cortesías se
    -- saben al cobrar)
    'no_cuenta', o.id is not null and (coalesce(o.channel, 'propio') = 'yummy' or coalesce(o.premio, false) or o.sin_juego),
    'pasada_caja', o.id is not null and o.sin_juego,
    'hecha', case when hecha.id is null then null
                  else jsonb_build_object('chance', hecha.chance, 'puntos', hecha.puntos, 'cartas', jsonb_array_length(hecha.resultado)) end,
    -- de cada botín, lo que sale de cada clase (cada ingrediente de su clase sale por igual)
    'por_botin', jsonb_build_object('comun', round((d ->> 'comun')::numeric / t, 5), 'poco', round((d ->> 'poco')::numeric / t, 5),
                   'pack', round(pk / t, 5), 'pagina', round((d ->> 'pagina')::numeric / t, 5),
                   'tokens', round(coalesce((d ->> 'tokens')::numeric, 0) / t, 5),
                   'raro', round((d ->> 'raro')::numeric / t, 5), 'leg', round((d ->> 'leg')::numeric / t, 5)),
    'tokens_botin', a -> 'tokens_botin',
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'nombre', i.nombre, 'rareza', i.rareza, 'icono', i.icono, 'zona', i.zona)
                                        order by i.zona, i.nombre)
                      from public.drp_items i where i.tipo = 'ingrediente' and i.activo and (z is null or i.zona = any (public.drp_zonas(z)))), '[]'::jsonb),
    'zonas', to_jsonb(case when z is null then array['tokio', 'feria', 'edo'] else public.drp_zonas(z) end),
    -- Todo lo demás que puede salir, con su dibujo en la tablet (Edgar, 14/12: «que se vea siempre todo lo que puede salir»):
    -- cada pack con lo que sale de cada botín, y las fichas de póker, que tienen su propia tirada en cada mesa cobrada (con o
    -- sin botín; de un color al azar)
    'packs', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'nombre', i.nombre, 'de_botin', round(pk / t * (p.v ->> 'parte')::numeric, 6))
                                        order by p.n)
                       from jsonb_array_elements(packs) with ordinality p(v, n) join public.drp_items i on i.id = p.v ->> 'id'
                       where (p.v ->> 'parte')::numeric > 0), '[]'::jsonb),
    'fichas', jsonb_build_object('chance', round(coalesce((a -> 'fichas' ->> 'chance')::numeric, 15) / 100, 4),
                'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'nombre', i.nombre) order by i.orden)
                                   from public.drp_items i where i.tipo = 'ficha' and i.activo), '[]'::jsonb)));
end $$;

-- La barra de botín de la comanda (Edgar, 14/12 por WhatsApp: «efectos de sumatoria estilo Balatro al enviar a cocina»; eligió
-- la «A · Barra»). Lo justo para dibujarla y animar lo que suma cada envío, más liviano que drp_lista: la chance al cobrar
-- con lo que ya se envió, los puntos de cada plato (en el orden en que se anotaron), lo que suma cada potenciador (con su id
-- del catálogo, para su dibujo) y los potenciadores de botín que tiene puestos quien abrió la mesa, en el orden de sus
-- espacios (un espejo sale con su propio dibujo y hace lo del que copia). Con los drops apagados, solo «activo».
-- La barra se apaga en Gestión › Drops (pos_kv 'drops' → barra.activa) y el efecto al enviar también, para todas (barra.efecto)
-- o solo en algunas tablets (barra.sin_efecto: sus códigos de equipo; p_dev es el de la tablet que pregunta).
drop function if exists public.drp_botin_mesa(bigint, text, bigint);   -- (la primera, sin la tablet)
create or replace function public.drp_botin_mesa(p_emp bigint, p_pin text, p_order bigint, p_dev text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare a jsonb := public.drp_ajustes(); o public.pos_orders; f date := public.mis_hoy(); quien bigint; bt jsonb;
  ba jsonb := coalesce(a -> 'barra', '{}'::jsonb);
begin
  perform public.pos_auth(p_emp, p_pin);
  select * into o from public.pos_orders where id = p_order;
  if o.id is null then raise exception 'Esa comanda no existe'; end if;
  if not coalesce((a ->> 'activo')::boolean, false) then return jsonb_build_object('activo', false, 'order', o.id); end if;
  if not coalesce((ba ->> 'activa')::boolean, true) then return jsonb_build_object('activo', true, 'barra', false, 'order', o.id); end if;
  quien := coalesce(o.opened_by, p_emp);
  bt := public.drp_botin(o.id, quien, f);
  return jsonb_build_object('activo', true, 'barra', true, 'order', o.id,
    'efecto', coalesce((ba ->> 'efecto')::boolean, true) and not coalesce((ba -> 'sin_efecto') ? coalesce(p_dev, ''), false),
    'chance', bt -> 'chance', 'puntos', bt -> 'puntos', 'extra', bt -> 'extra', 'detalle', bt -> 'detalle', 'bento', bt -> 'bento',
    'por_punto', coalesce((a -> 'botin' ->> 'por_punto')::numeric, 1), 'tope', coalesce((a -> 'botin' ->> 'tope')::numeric, 200),
    'extras', (select coalesce(jsonb_agg(x.e || jsonb_build_object('id', k.id) order by x.n), '[]'::jsonb)
               from jsonb_array_elements(bt -> 'extras') with ordinality x(e, n) left join public.com_catalogo k on k.efecto = x.e ->> 'efecto'),
    -- Yummy, los premios de la tienda y las mesas que pasó la caja no dan botín
    'no_cuenta', coalesce(o.channel, 'propio') = 'yummy' or coalesce(o.premio, false) or coalesce(o.sin_juego, false),
    'puestos', coalesce((select jsonb_agg(jsonb_build_object('id', cc.comodin_id, 'efecto', ef.efecto, 'nombre', k.nombre, 'espejo', ef.copia is not null)
                                          order by cc.desde, cc.hasta, cc.id)
                         from public.com_efectivas(quien, f) ef join public.com_compras cc on cc.id = ef.id
                         left join public.com_catalogo k on k.id = cc.comodin_id
                         where ef.efecto = any (array['drp_suerte', 'bt_mazo', 'bt_calc', 'bt_miso', 'bt_dango', 'bt_imo', 'bt_hokage', 'bt_bento',
                                                      'bt_linterna', 'bt_cliente', 'bt_par', 'bt_trio', 'bt_doble_par', 'bt_full', 'bt_cuatro',
                                                      'bt_familia', 'bt_hielera', 'bt_valramero', 'bt_rey', 'bt_num2', 'bt_num3', 'bt_sol', 'bt_luna',
                                                      'bt_lentes', 'bt_despertador', 'bt_ensayo', 'bt_mochi', 'bt_jarra', 'bt_gallina', 'bt_guantelete',
                                                      'bt_dado_pan', 'bt_d20', 'bt_guantes', 'bt_gato_negro'])), '[]'::jsonb));
end $$;

-- ============================================================================ Gestión › Misiones › Drops
-- Las tablets y equipos que entraron en los últimos 45 días (para apagar el efecto de la barra en alguna: 15/12)
create or replace function public.gestion_drops_equipos() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'nombre', d.name, 'visto', d.last_seen) order by lower(d.name), d.last_seen desc)
                   from public.pos_devices d where d.last_seen > now() - interval '45 days'), '[]'::jsonb);
end $$;
-- El resumen por maid desde un día (por omisión, el lunes de esta semana) y los últimos drops que vale la pena mirar
create or replace function public.gestion_drops(p_desde date default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare f date := public.mis_hoy(); d0 date := coalesce(p_desde, public.tienda_lunes(public.mis_hoy())); t0 timestamptz;
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  t0 := public.mis_turno_ini(d0);
  return jsonb_build_object(
    'ajustes', public.drp_ajustes(), 'precios', public.drp_precios(), 'desde', d0, 'hoy', f,
    'recetas', (select count(*) from public.drp_recetas),
    'maids', coalesce((select jsonb_agg(z.j order by z.j ->> 'nombre') from (
       select jsonb_build_object('id', e.id, 'nombre', public.pos_emp_name(e.id),
         'tiradas', (select count(*) from public.drp_tiradas t where t.employee_id = e.id and t.fecha >= d0 and t.motivo = 'mesa'),
         'con_botin', (select count(*) from public.drp_tiradas t where t.employee_id = e.id and t.fecha >= d0 and t.motivo = 'mesa'
                         and jsonb_array_length(t.resultado) > 0),
         'drops', (select count(*) from public.drp_cartas c where c.employee_id = e.id and c.origen in ('mesa', 'cinco', 'cofre') and c.item_id <> 'tokens' and c.at >= t0),
         -- (15/12) los tokens directos del botín, aparte de las cartas
         'tokens_botin', (select coalesce(sum((c.datos ->> 'tokens')::int), 0) from public.drp_cartas c
                          where c.employee_id = e.id and c.item_id = 'tokens' and c.estado <> 'anulada' and c.at >= t0),
         -- (21/12: lo que llegó por un cambio con una compañera no cuenta: ya lo contó la que lo sacó)
         'raros', (select count(*) from public.drp_cartas c join public.drp_items i on i.id = c.item_id
                   where c.employee_id = e.id and c.at >= t0 and i.rareza = 'raro' and i.tipo = 'ingrediente' and c.origen <> 'trueque'),
         'legendarios', (select count(*) from public.drp_cartas c join public.drp_items i on i.id = c.item_id
                         where c.employee_id = e.id and c.at >= t0 and i.rareza = 'leg' and i.tipo = 'ingrediente' and c.origen <> 'trueque'),
         'packs', (select count(*) from public.drp_cartas c join public.drp_items i on i.id = c.item_id
                   where c.employee_id = e.id and c.at >= t0 and i.tipo = 'pack'),
         'cocinadas', (select count(*) from public.drp_cartas c where c.employee_id = e.id and c.origen = 'cocina' and c.estado <> 'quemada' and c.at >= t0),
         'quemadas', (select count(*) from public.drp_cartas c where c.employee_id = e.id and c.origen = 'cocina' and c.estado = 'quemada' and c.at >= t0),
         'vendido', (select coalesce(sum(v.puntos), 0) from public.drp_ventas v where v.employee_id = e.id and v.at >= t0),
         'gastado', (select coalesce(sum(x.puntos), 0) from public.drp_compras x where x.employee_id = e.id and x.fecha >= d0)
                    + (select coalesce(sum(x.puntos), 0) from public.drp_cambios x where x.employee_id = e.id and x.fecha >= d0),
         'cambios', (select count(*) from public.drp_cambios x where x.employee_id = e.id and x.fecha >= d0),
         'semana', public.drp_semana(e.id, f),
         'mochila', (select count(*) from public.drp_cartas c where c.employee_id = e.id and c.estado in ('mochila', 'reservada')),
         'libro', (select count(*) from public.drp_libro l join public.drp_recetas r on r.id = l.receta_id and r.activa where l.employee_id = e.id)) as j
       from public.employees e where public.mis_juega(e.id)) z), '[]'::jsonb),
    -- raros, legendarios, packs y páginas de los últimos días (con la mesa que los dio)
    'ultimos', coalesce((select jsonb_agg(jsonb_build_object('quien', public.pos_emp_name(c.employee_id), 'nombre', i.nombre, 'rareza', i.rareza,
                  'tipo', i.tipo, 'acabado', c.acabado, 'origen', c.origen, 'order_id', c.order_id, 'estado', c.estado, 'at', c.at) order by c.at desc)
                from (select x.* from public.drp_cartas x join public.drp_items y on y.id = x.item_id
                      where x.at >= t0 and x.origen in ('mesa', 'cinco', 'cofre')
                        and (y.rareza in ('raro', 'leg') or y.tipo in ('pack', 'receta') or x.acabado <> '')
                      order by x.at desc limit 40) c
                join public.drp_items i on i.id = c.item_id), '[]'::jsonb));
end $$;

-- Los precios: los ingredientes valen lo mismo dentro de su rareza (al venderlos, en tercios de punto, y en la expendedora, en
-- puntos); cada pack tiene el suyo
-- Lo que vale al venderse un pack, en tercios: la mitad de lo que cuesta, hacia arriba; los de «venta_packs» (Parte 10, Edgar
-- 14/12: Chef, Special e Idol), lo que traen, aunque cambie su precio
create or replace function public.drp_tercios_venta(p_id text, p_precio int) returns int
language sql stable security definer set search_path = public as $$
  select 3 * coalesce(case when (public.drp_ajustes() -> 'venta_packs' ->> p_id) ~ '^\d{1,3}$'
                           then (public.drp_ajustes() -> 'venta_packs' ->> p_id)::int end,
                      ceil(greatest(coalesce(p_precio, 0), 0) / 2.0)::int) $$;

create or replace function public.drp_precios() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'vende', coalesce((select jsonb_object_agg(x.rareza, x.t) from (select rareza, max(tercios) t from public.drp_items where tipo = 'ingrediente' group by rareza) x), '{}'::jsonb),
    'cuesta', coalesce((select jsonb_object_agg(x.rareza, x.p) from (select rareza, max(precio) p from public.drp_items where tipo = 'ingrediente' group by rareza) x), '{}'::jsonb),
    -- (Parte 10) cada pack con lo que vale al venderlo y si esa venta es fija (no sale de su precio)
    'packs', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre, 'precio', precio, 'vende', tercios / 3,
                                                           'fija', public.drp_ajustes() -> 'venta_packs' ? id) order by orden)
                       from public.drp_items where tipo = 'pack'), '[]'::jsonb))
$$;

-- Guardar los precios: {"cuesta": {"comun": 1, ...} (tokens), "packs": [{"id": "pack-tokio", "precio": 7}, ...]}. Solo cambia lo
-- que viene; todo junto o nada. Parte 9 (Edgar, 13/12): lo que vale al venderla es la mitad, redondeada hacia arriba, y las
-- cartas que ya están en las mochilas toman el valor nuevo («vende» ya no se escribe: si llega, no se usa).
create or replace function public.gestion_drops_precios(p_precios jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r text; v jsonb; x jsonb; n numeric;
  nom jsonb := '{"comun": "común", "poco": "poco común", "raro": "raro", "leg": "legendario"}';
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  if jsonb_typeof(coalesce(p_precios, '{}'::jsonb)) <> 'object' then raise exception 'Revisa los precios'; end if;
  foreach r in array array['comun', 'poco', 'raro', 'leg'] loop
    v := p_precios -> 'cuesta' -> r;
    if v is not null then
      n := case when jsonb_typeof(v) = 'number' then (v #>> '{}')::numeric end;
      if n is null or n <> trunc(n) or n < 1 or n > 1000 then
        raise exception 'Revisa lo que cuesta en la expendedora (%): un número entero de 1 a 1000 tokens', nom ->> r; end if;
      update public.drp_items set precio = n::int, tercios = 3 * ceil(n / 2.0)::int where tipo = 'ingrediente' and rareza = r;
    end if;
  end loop;
  for x in select * from jsonb_array_elements(case when jsonb_typeof(p_precios -> 'packs') = 'array' then p_precios -> 'packs' else '[]'::jsonb end) loop
    n := case when jsonb_typeof(x -> 'precio') = 'number' then (x ->> 'precio')::numeric end;
    if n is null or n <> trunc(n) or n < 1 or n > 1000 then raise exception 'Revisa el precio de los packs: un número entero de 1 a 1000 tokens'; end if;
    if not exists (select 1 from public.drp_items where id = x ->> 'id' and tipo = 'pack') then raise exception 'Ese pack no existe'; end if;
    update public.drp_items set precio = n::int, tercios = public.drp_tercios_venta(id, n::int) where id = x ->> 'id' and tipo = 'pack';
  end loop;
  update public.drp_cartas c set tercios = i.tercios from public.drp_items i
  where i.id = c.item_id and c.estado = 'mochila' and i.tipo in ('ingrediente', 'pack') and c.tercios is distinct from i.tercios;
  return public.drp_precios();
end $$;

-- Guardar los ajustes (solo las claves que existen, con sus límites). La «dist» tiene que sumar 1.
create or replace function public.gestion_drops_ajustes(p_ajustes jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v jsonb; base jsonb := public.drp_ajustes(); x record; suma numeric;
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  v := base || (coalesce(p_ajustes, '{}'::jsonb) - array(select k from jsonb_object_keys(coalesce(p_ajustes, '{}'::jsonb)) k where not (base ? k)));
  if jsonb_typeof(v -> 'activo') <> 'boolean' then raise exception 'Revisa los ajustes: «activo» va como sí o no (true o false)'; end if;
  -- números con sus límites
  for x in select * from (values ('base', 0, 1), ('tope_suerte', 0, 1), ('tope_tiradas_dia', 0, 200), ('minimo', 0, 1000), ('cada', 1, 1000),
                                 ('max_monto', 0, 20), ('neon', 1, 100000), ('dorado', 1, 100000), ('especial', 1, 100000),
                                 ('tope_semana', 0, 1000), ('factor_plato', 1, 5), ('cofre_pack', 1, 1000), ('tienda_por_fila', 0, 6),
                                 ('dias_cinco', 0, 30), ('pack_potenciador', 0, 100)) q(k, lo, hi) loop
    if jsonb_typeof(v -> x.k) <> 'number' or (v ->> x.k)::numeric < x.lo or (v ->> x.k)::numeric > x.hi then
      raise exception 'Revisa los ajustes: «%» va como un número de % a %', x.k, x.lo, x.hi; end if;
  end loop;
  -- el botín por mesa: lo que no viene queda como estaba
  if jsonb_typeof(p_ajustes -> 'botin') = 'object' then
    v := jsonb_set(v, '{botin}', coalesce(base -> 'botin', '{}'::jsonb) || (p_ajustes -> 'botin')); end if;
  if coalesce(jsonb_typeof(v -> 'botin' -> 'por_punto'), '') <> 'number' or coalesce(jsonb_typeof(v -> 'botin' -> 'tope'), '') <> 'number'
     or (v -> 'botin' ->> 'por_punto')::numeric not between 0.1 and 10 or (v -> 'botin' ->> 'tope')::numeric not between 100 and 300 then
    raise exception 'Revisa los ajustes: «botin» lleva por_punto (de 0,1 a 10 %%) y tope (de 100 a 300 %%)'; end if;
  if jsonb_typeof(v -> 'dist') <> 'object' or (select count(*) from jsonb_each(v -> 'dist') e
                                               where e.key in ('comun', 'poco', 'pack', 'pagina', 'raro', 'leg') and jsonb_typeof(e.value) = 'number'
                                                 and (e.value #>> '{}')::numeric >= 0) <> 6
     or (v -> 'dist' ? 'tokens' and (jsonb_typeof(v -> 'dist' -> 'tokens') <> 'number' or (v -> 'dist' ->> 'tokens')::numeric < 0)) then
    raise exception 'Revisa los ajustes: «dist» lleva comun, poco, pack, pagina, raro y leg (y tokens), cada uno un número'; end if;
  select sum(coalesce((v -> 'dist' ->> k)::numeric, 0)) into suma from unnest(array['comun', 'poco', 'pack', 'pagina', 'tokens', 'raro', 'leg']) k;
  if abs(suma - 1) > 0.001 then raise exception 'Revisa los ajustes: lo de «dist» tiene que sumar 1 (ahora suma %)', round(suma, 4); end if;
  if jsonb_typeof(v -> 'pack_mesa') <> 'object' or (select count(*) from jsonb_each(v -> 'pack_mesa') e
                                                    where e.key in ('zona', 'chef', 'brillante', 'legendario') and jsonb_typeof(e.value) = 'number'
                                                      and (e.value #>> '{}')::numeric >= 0) <> 4
     or (select sum((e.value #>> '{}')::numeric) from jsonb_each(v -> 'pack_mesa') e) <= 0 then
    raise exception 'Revisa los ajustes: «pack_mesa» lleva zona, chef, brillante y legendario, cada uno un número'; end if;
  -- las fichas de póker (Parte 4): lo que no viene queda como estaba
  if jsonb_typeof(p_ajustes -> 'fichas') = 'object' then
    v := jsonb_set(v, '{fichas}', coalesce(base -> 'fichas', '{}'::jsonb) || (p_ajustes -> 'fichas')); end if;
  if coalesce(jsonb_typeof(v -> 'fichas' -> 'chance'), '') <> 'number' or (v -> 'fichas' ->> 'chance')::numeric not between 0 and 100 then
    raise exception 'Revisa los ajustes: «fichas» lleva chance (de 0 a 100 %%)'; end if;
  -- la barra de botín de la comanda (15/12): prendida, con efecto y las tablets sin efecto (por su id); lo que no viene queda
  if jsonb_typeof(p_ajustes -> 'barra') = 'object' then
    v := jsonb_set(v, '{barra}', coalesce(base -> 'barra', '{}'::jsonb) || (p_ajustes -> 'barra')); end if;
  if coalesce(jsonb_typeof(v -> 'barra' -> 'activa'), '') <> 'boolean' or coalesce(jsonb_typeof(v -> 'barra' -> 'efecto'), '') <> 'boolean'
     or coalesce(jsonb_typeof(v -> 'barra' -> 'sin_efecto'), '') <> 'array' or jsonb_array_length(v -> 'barra' -> 'sin_efecto') > 60
     or exists (select 1 from jsonb_array_elements(v -> 'barra' -> 'sin_efecto') e where jsonb_typeof(e) <> 'string' or (e #>> '{}') !~ '^[a-z0-9]{8,40}$') then
    raise exception 'Revisa los ajustes: «barra» lleva activa y efecto (sí o no) y sin_efecto (las tablets, por su código)'; end if;
  v := jsonb_set(v, '{barra}', jsonb_build_object('activa', v -> 'barra' -> 'activa', 'efecto', v -> 'barra' -> 'efecto', 'sin_efecto', v -> 'barra' -> 'sin_efecto'));
  v := v - array(select k from jsonb_object_keys(v) k where not (base ? k));
  insert into public.pos_kv (key, value) values ('drops', v)
  on conflict (key) do update set value = excluded.value, updated_at = now();
  return public.drp_ajustes();
end $$;

-- ============================================================================ Fichas de póker (Parte 4, Edgar 12–13/12)
-- Tres fichas que caen en las mesas: roja (ruleta), negra (blackjack) y amarilla (tragaperras). Cada mesa cobrada tiene una
-- tirada aparte de 15 % («fichas.chance» en los ajustes), de color al azar, aunque la mesa no suelte botín (drp_mesa_cobrada).
-- La ficha va a la mochila (si no cabe, se pierde, como el botín) y se usa sin mesas propias abiertas: abre su juego gratis.
-- Los juegos ya no se pagan con tokens: la sección «Jugar» salió de Mi perfil y se juega solo con fichas.
-- Premios (encuesta del 13/12): la negra da 3 manos (ganar +2 tokens, blackjack +3, empate o perder 0); la amarilla, una
-- tirada con la tabla «más tokens»; la roja, una tirada en una rueda de 12 casillas con 5 de Shibu (nada).
alter table public.drp_items drop constraint if exists drp_items_tipo_check;
alter table public.drp_items add constraint drp_items_tipo_check check (tipo in ('ingrediente', 'receta', 'plato', 'pack', 'ficha', 'vale', 'tokens'));
-- (Parte 9, tanda C: «objeto», las cartas que dan la Máquina de jugo y la Moneda antimateria; 14/12: «premio», el pack del
-- Top maid del mes, que entra aunque la mochila esté llena; 21/12: «trueque», la carta que llega por un cambio con una compañera)
alter table public.drp_cartas drop constraint if exists drp_cartas_origen_check;
alter table public.drp_cartas add constraint drp_cartas_origen_check
  check (origen in ('mesa', 'cinco', 'cofre', 'pack', 'tienda', 'cocina', 'especial', 'prueba', 'ficha', 'objeto', 'premio', 'trueque'));
insert into public.drp_items (id, tipo, nombre, rareza, tercios, icono, orden) values
  ('ficha-roja', 'ficha', 'Ficha roja', 'poco', 3, 'ficha-roja', 410),
  ('ficha-negra', 'ficha', 'Ficha negra', 'poco', 3, 'ficha-negra', 411),
  ('ficha-amarilla', 'ficha', 'Ficha amarilla', 'poco', 3, 'ficha-amarilla', 412)
on conflict (id) do update set tipo = excluded.tipo, nombre = excluded.nombre, rareza = excluded.rareza, tercios = excluded.tercios,
  icono = excluded.icono, orden = excluded.orden, activo = true;

-- Parte 9, tanda B: el vale de la Neko cola. Va en la mochila, no se vende (0 tercios) y se canjea por un refresco de lata
-- que sale a cocina como premio (drp_canjear, con la caja abierta).
insert into public.drp_items (id, tipo, nombre, rareza, tercios, icono, orden) values
  ('vale-refresco', 'vale', 'Vale de refresco', 'poco', 0, 'vale-refresco', 420)
on conflict (id) do update set tipo = excluded.tipo, nombre = excluded.nombre, rareza = excluded.rareza, tercios = excluded.tercios,
  icono = excluded.icono, orden = excluded.orden, activo = true;

-- Tokens directos del botín (Edgar, 15/12): el ítem de la fila que deja drp_dar_tokens (no es carta: no se vende ni ocupa lugar)
insert into public.drp_items (id, tipo, nombre, rareza, tercios, icono, orden) values
  ('tokens', 'tokens', 'Tokens', 'poco', 0, 'token', 430)
on conflict (id) do update set tipo = excluded.tipo, nombre = excluded.nombre, rareza = excluded.rareza, tercios = excluded.tercios,
  icono = excluded.icono, orden = excluded.orden, activo = true;

-- Parte 9 (Edgar, 13/12): todo se vende a la mitad de lo que cuesta en la tienda, redondeado hacia arriba (los ingredientes
-- por su rareza y cada pack por su precio); las fichas de póker, a 1 token (arriba); las páginas repetidas y los platos
-- valen lo de siempre. Las cartas que ya están en las mochilas toman el valor nuevo. (Gestión cambia el precio y la venta
-- sale sola: gestion_drops_precios.)
-- Parte 10 (Edgar, 14/12): los packs Chef, Special e Idol se venden por lo que traen (7, 7 y 10 tokens: «venta_packs»).
update public.drp_items set tercios = 3 * ceil(precio / 2.0)::int
where tipo = 'ingrediente' and precio is not null and tercios is distinct from 3 * ceil(precio / 2.0)::int;
update public.drp_items set tercios = public.drp_tercios_venta(id, precio)
where tipo = 'pack' and precio is not null and tercios is distinct from public.drp_tercios_venta(id, precio);
update public.drp_cartas c set tercios = i.tercios from public.drp_items i
where i.id = c.item_id and c.estado = 'mochila' and i.tipo in ('ingrediente', 'pack', 'ficha') and c.tercios is distinct from i.tercios;

-- Las reglas de una jugada (las mismas de cuando se pagaba con tokens): para meseras y cajeras, con los juegos encendidos y
-- sin mesas propias abiertas. Una jugada a la vez por persona.
create or replace function public.jgo_ficha_reglas(p_emp bigint) returns void
language plpgsql security definer set search_path = public as $$
declare aj jsonb := public.mis_ajustes();
begin
  if not public.mis_juega(p_emp) then raise exception 'Los juegos son para las meseras y cajeras'; end if;
  if not coalesce((aj ->> 'juegos')::boolean, true) then raise exception 'Los juegos están apagados por hoy'; end if;
  perform pg_advisory_xact_lock(hashtext('juegos'), p_emp::int);
end $$;

-- Usar una ficha: sale de la mochila. p_espacio: lo que puede dar cartas pide antes un espacio libre en la mochila (si no
-- hay, la ficha no se usa y se avisa antes de tirar, para que el premio no se pierda).
create or replace function public.jgo_ficha_usar(p_emp bigint, p_carta bigint, p_item text, p_espacio boolean) returns void
language plpgsql security definer set search_path = public as $$
declare c public.drp_cartas;
begin
  perform public.jgo_ficha_reglas(p_emp);
  select * into c from public.drp_cartas where id = p_carta and employee_id = p_emp for update;
  if c.id is null or c.item_id <> p_item then raise exception 'Esa ficha no está en tu mochila'; end if;
  if c.estado <> 'mochila' then raise exception 'Esa ficha ya se usó'; end if;
  update public.drp_cartas set estado = 'usada', usado_at = now(), visto = true where id = c.id;
  if p_espacio and public.drp_pilas(p_emp) >= public.drp_espacios(p_emp, public.mis_nivel(p_emp, public.mis_hoy())) then
    raise exception 'Tu mochila está llena: haz un espacio para lo que te dé la ficha (vende, cocina o abre un pack)';
  end if;
end $$;

-- Un ingrediente de una zona al azar. p_rareza null = rareza al azar: 70 % común, 20 % poco común, 9 % raro y 1 % legendario
create or replace function public.jgo_ficha_ingrediente(p_emp bigint, p_rareza text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare r numeric; k text := p_rareza; it text; z text := (array['tokio', 'feria', 'edo'])[1 + floor(random() * 3)::int];
begin
  if k is null then
    r := random() * 100;
    k := case when r < 1 then 'leg' when r < 10 then 'raro' when r < 30 then 'poco' else 'comun' end;
  end if;
  it := public.drp_ingrediente(p_emp, z, k, false);
  if it is null then it := public.drp_ingrediente(p_emp, z, 'comun', false); end if;
  return it;
end $$;

-- El premio de una ficha. p_premio: tok1, tok2, tok3, tok5 (tokens), comun1 y comun2 (1 o 2 del mismo ingrediente común),
-- raro (un ingrediente raro), ingrediente (rareza al azar), receta (una página), pack (Tokio pack), potenciador (un objeto del
-- Shibu Mart para el bolso, de los que ella podría comprar; si el bolso está lleno queda afuera) o shibu (nada). Devuelve lo
-- que la tablet muestra: {"tipo": "tokens", "n"}, {"tipo": "cartas", "cartas"}, {"tipo": "objeto", "objeto"} o {"tipo": "nada"}.
create or replace function public.jgo_ficha_premio(p_emp bigint, p_juego text, p_premio text, p_partida bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare n int; i int; it text; cartas jsonb := '[]'::jsonb; k public.com_catalogo; f date := public.mis_hoy(); cid bigint; fuera boolean;
  dat jsonb := jsonb_build_object('partida', p_partida, 'juego', p_juego);
begin
  if p_premio in ('tok1', 'tok2', 'tok3', 'tok5') then
    n := substr(p_premio, 4)::int;
    insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, n, 'ficha:' || p_juego, p_partida);
    update public.jgo_partidas set premio = n where id = p_partida;
    return jsonb_build_object('tipo', 'tokens', 'n', n);
  elsif p_premio in ('comun1', 'comun2', 'raro', 'ingrediente') then
    it := public.jgo_ficha_ingrediente(p_emp, case p_premio when 'raro' then 'raro' when 'ingrediente' then null else 'comun' end);
    for i in 1 .. case when p_premio = 'comun2' then 2 else 1 end loop
      cartas := cartas || jsonb_build_array(public.drp_dar(p_emp, it, '', 'ficha', null, dat));
    end loop;
    return jsonb_build_object('tipo', 'cartas', 'cartas', cartas);
  elsif p_premio = 'receta' then
    return jsonb_build_object('tipo', 'cartas', 'cartas', jsonb_build_array(public.drp_dar(p_emp, public.drp_pagina(p_emp), '', 'ficha', null, dat)));
  elsif p_premio = 'pack' then
    return jsonb_build_object('tipo', 'cartas', 'cartas', jsonb_build_array(public.drp_dar(p_emp, 'pack-tokio', '', 'ficha', null, dat)));
  elsif p_premio = 'potenciador' then
    select x.* into k from public.com_catalogo x
    where public.com_movible(x.efecto) and x.nivel is not null and x.nivel <= public.mis_nivel(p_emp, f)
      and (not public.com_desbloqueo_activo() or public.com_libre(p_emp, x.id))
    order by random() limit 1;
    if k.id is null then return public.jgo_ficha_premio(p_emp, p_juego, 'tok3', p_partida); end if;   -- (ninguno a su alcance: 3 tokens)
    fuera := public.com_ocupados(p_emp, f) >= public.com_espacios_de(p_emp);
    insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta, usado, datos, fuera)
    values (p_emp, k.id, k.efecto, 0, f, public.com_sin_fin(), false, dat || '{"ficha": true}'::jsonb, fuera) returning id into cid;
    return jsonb_build_object('tipo', 'objeto', 'objeto', jsonb_build_object('id', cid, 'comodin', k.id, 'nombre', k.nombre, 'icono', k.icono,
                              'texto', k.texto, 'efecto', k.efecto, 'fuera', fuera));
  end if;
  return jsonb_build_object('tipo', 'nada');
end $$;

-- Lo que dice el resultado, en palabras
create or replace function public.jgo_ficha_texto(p jsonb) returns text language sql stable set search_path = public as $$
  select case p ->> 'tipo'
    when 'tokens' then '¡+' || (p ->> 'n') || ' token' || case when (p ->> 'n')::int = 1 then '' else 's' end || '!'
    when 'cartas' then '¡' || case when jsonb_array_length(p -> 'cartas') > 1 then jsonb_array_length(p -> 'cartas') || ' × ' else '' end
                       || coalesce(p -> 'cartas' -> 0 ->> 'nombre', 'Una carta') || ' para tu mochila!'
    when 'objeto' then '¡' || coalesce(p -> 'objeto' ->> 'nombre', 'Un potenciador') || ' para tu espacio de potenciador!'
                       || case when coalesce((p -> 'objeto' ->> 'fuera')::boolean, false)
                               then ' Tus espacios de potenciador están llenos: quedó guardado hasta que le hagas lugar.' else '' end
    else 'Salió Shibu: sin premio esta vez' end $$;

-- La tragaperras con la ficha amarilla (r de 0 a 100): «más tokens». Siempre da algo.
create or replace function public.jgo_ficha_trag_premio(r numeric) returns text language sql immutable set search_path = public as $$
  select case when r < 40 then 'comun1' when r < 60 then 'comun2' when r < 75 then 'tok1' when r < 85 then 'tok2'
              when r < 90 then 'tok3' when r < 95 then 'raro' when r < 99 then 'potenciador' else 'pack' end $$;
-- Dónde paran los carretes: lo valioso son tres estrellas (los únicos tres iguales); los tokens, dos monedas, y los
-- ingredientes, dos ramen, con otro símbolo al lado (a veces la cara de Shibu, que nunca es el premio)
create or replace function public.jgo_ficha_carretes(p_premio text) returns jsonb
language plpgsql volatile set search_path = public as $$
declare s text; otro text := (array['shibu', 'sushi', 'taiyaki', 'dango'])[1 + floor(random() * 4)::int]; k int := floor(random() * 3)::int;
  r text[];
begin
  if p_premio in ('raro', 'potenciador', 'pack') then return '["estrella", "estrella", "estrella"]'::jsonb; end if;
  s := case when p_premio like 'tok%' then 'moneda' else 'ramen' end;
  r := array[s, s, s]; r[k + 1] := otro;
  return to_jsonb(r);
end $$;

create or replace function public.jgo_ficha_tragamonedas(p_emp bigint, p_pin text, p_carta bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t text; car jsonb; pid bigint; pr jsonb;
begin
  perform public.pos_auth(p_emp, p_pin);
  perform public.jgo_ficha_usar(p_emp, p_carta, 'ficha-amarilla', true);
  t := public.jgo_ficha_trag_premio((random() * 100)::numeric);
  car := public.jgo_ficha_carretes(t);
  insert into public.jgo_partidas (employee_id, juego, apuesta, resultado)
  values (p_emp, 'tragamonedas', 'ficha', jsonb_build_object('ficha', p_carta, 'carretes', car, 'premio', t)) returning id into pid;
  pr := public.jgo_ficha_premio(p_emp, 'tragamonedas', t, pid);
  update public.jgo_partidas set resultado = resultado || jsonb_build_object('dio', pr) where id = pid;
  return jsonb_build_object('ficha', p_carta, 'carretes', car, 'premio', pr, 'mensaje', public.jgo_ficha_texto(pr)) || public.jgo_contadores(p_emp);
end $$;

-- La rueda de la ficha roja: 12 casillas, todas con la misma probabilidad (la tablet dibuja esta misma lista)
create or replace function public.jgo_ficha_casillas() returns jsonb language sql immutable set search_path = public as $$
  select '["shibu", "ingrediente", "tok1", "shibu", "receta", "tok2", "shibu", "ingrediente", "potenciador", "shibu", "tok5", "shibu"]'::jsonb $$;

create or replace function public.jgo_ficha_ruleta(p_emp bigint, p_pin text, p_carta bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c jsonb := public.jgo_ficha_casillas(); k int; t text; pid bigint; pr jsonb;
begin
  perform public.pos_auth(p_emp, p_pin);
  perform public.jgo_ficha_usar(p_emp, p_carta, 'ficha-roja', true);
  k := floor(random() * jsonb_array_length(c))::int;   -- la casilla (0 = la de arriba)
  t := c ->> k;
  -- «mult» como en la ruleta de antes (los logros de la ruleta lo miran): los tokens, lo que dan; un ingrediente, una receta o
  -- un potenciador, 1; Shibu, 0
  insert into public.jgo_partidas (employee_id, juego, apuesta, resultado)
  values (p_emp, 'ruleta', 'ficha', jsonb_build_object('ficha', p_carta, 'casilla', k, 'premio', t,
          'mult', case when t like 'tok%' then substr(t, 4)::int when t = 'shibu' then 0 else 1 end)) returning id into pid;
  pr := public.jgo_ficha_premio(p_emp, 'ruleta', t, pid);
  update public.jgo_partidas set resultado = resultado || jsonb_build_object('dio', pr) where id = pid;
  return jsonb_build_object('ficha', p_carta, 'casilla', k, 'casillas', c, 'premio', pr, 'mensaje', public.jgo_ficha_texto(pr)) || public.jgo_contadores(p_emp);
end $$;

-- Blackjack con la ficha negra: 3 manos gratis. La primera usa la ficha; la 2.ª y la 3.ª se reparten con la misma ficha cuando
-- terminó la anterior (las juega jgo_bj_accion, como cualquier mano; jgo_bj_terminar paga 2 y 3).
create or replace function public.jgo_ficha_bj(p_emp bigint, p_pin text, p_carta bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare manos int; mazo jsonb; j jsonb; c jsonb; pid bigint; v jsonb; carta bigint; fc public.drp_cartas;
begin
  perform public.pos_auth(p_emp, p_pin);
  perform public.jgo_ficha_reglas(p_emp);
  select id into pid from public.jgo_partidas where employee_id = p_emp and juego = 'blackjack' and estado = 'jugando' order by id desc limit 1;
  if pid is not null then
    v := public.jgo_bj_vista(pid);
    return v || jsonb_build_object('mensaje', 'Termina esta mano primero') || public.jgo_contadores(p_emp);
  end if;
  select count(*) into manos from public.jgo_partidas where employee_id = p_emp and juego = 'blackjack' and resultado ->> 'ficha' = p_carta::text;
  -- La ficha negra se queda en la mochila hasta que se reparte su 3.ª mano: si la maid sale a atender, vuelve y sigue donde
  -- iba (drp_mochila dice cuántas manos lleva)
  select * into fc from public.drp_cartas where id = p_carta and employee_id = p_emp for update;
  if fc.id is null or fc.item_id <> 'ficha-negra' then raise exception 'Esa ficha no está en tu mochila'; end if;
  if manos >= 3 then raise exception 'Ya jugaste las 3 manos de esta ficha'; end if;
  if fc.estado <> 'mochila' then raise exception 'Esa ficha ya se usó'; end if;
  update public.drp_cartas set visto = true, estado = case when manos >= 2 then 'usada' else estado end,
    usado_at = case when manos >= 2 then now() else usado_at end
  where id = fc.id;
  select jsonb_agg(r.v || s.p order by random()) into mazo
  from unnest(array['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']) as r(v) cross join unnest(array['♠', '♥', '♦', '♣']) as s(p);
  j := jsonb_build_array(mazo -> 0, mazo -> 2); c := jsonb_build_array(mazo -> 1, mazo -> 3);
  mazo := mazo - 0 - 0 - 0 - 0;
  insert into public.jgo_partidas (employee_id, juego, apuesta, estado, resultado, mazo)
  values (p_emp, 'blackjack', 'ficha', 'jugando', jsonb_build_object('jugador', j, 'crupier', c, 'ficha', p_carta, 'mano', manos + 1), mazo)
  returning id into pid;
  if public.jgo_bj_total(j) = 21 then
    perform public.jgo_bj_terminar(pid, case when public.jgo_bj_total(c) = 21 then 'empate' else 'blackjack' end);
  else
    -- Espejito de bolsillo (carta): como en cualquier mano, ve la carta tapada del crupier
    select x.id into carta from public.com_activas(p_emp, public.mis_hoy()) x where x.efecto = 'carta' order by x.id limit 1;
    if carta is not null then
      update public.com_compras set usado = true, usado_at = now(), datos = datos || jsonb_build_object('partida', pid) where id = carta;
      update public.jgo_partidas set resultado = resultado || '{"espia": true}'::jsonb where id = pid;
    end if;
  end if;
  v := public.jgo_bj_vista(pid);
  return v || jsonb_build_object('mensaje', public.jgo_bj_texto(v)) || public.jgo_contadores(p_emp);
end $$;

-- ---------------------------------------------------------------- Permisos
-- Las internas no se llaman desde afuera; las de la tablet y Gestión, solo con sesión (adentro verifican el PIN o Gestión)
-- ---------------------------------------------------------------- El premio del Top maid del mes (Edgar, 14/12)
-- «Quedar en top maid del mes da 20 tokens + 1 item aleatorio + 1 pack aleatorio» (los 20 tokens los da mis_top_revisar). Por
-- rareza, como en los packs: el potenciador sale de los que van en packs (común o poco común 75 %, raro 20 %, legendario 5 %) y
-- el pack es Tokio, Edo, Dessert o Chef 75 % (uno de los 4), Special 20 % e Idol 5 %. Los dos van a su mochila y nunca se pierden:
-- el potenciador, si la mochila está llena, en un espacio de potenciador libre (o en la mochila igual); el pack entra aunque no
-- quepa. No cuestan tokens ni cuentan como compra. Solo con los drops prendidos (si no, la 1.ª se lleva sus tokens).
create or replace function public.drp_pack_azar() returns text
language plpgsql volatile security definer set search_path = public as $$
declare z numeric := random() * 100; r text; p text;
begin
  r := case when z < 5 then 'leg' when z < 25 then 'raro' else 'poco' end;
  select i.id into p from public.drp_items i where i.tipo = 'pack' and i.activo and i.rareza = r order by random() limit 1;
  if p is null then select i.id into p from public.drp_items i where i.tipo = 'pack' and i.activo order by random() limit 1; end if;
  return p;
end $$;
create or replace function public.drp_premio_top(p_emp bigint, p_top bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare dat jsonb := jsonb_build_object('top_maid', p_top); pot jsonb; pk text; car jsonb;
begin
  if not coalesce((public.drp_ajustes() ->> 'activo')::boolean, false) then return null; end if;
  pot := public.drp_potenciador_azar(p_emp, dat);
  pk := public.drp_pack_azar();
  if pk is not null then car := public.drp_dar(p_emp, pk, '', 'premio', null, dat); end if;
  return jsonb_strip_nulls(jsonb_build_object('potenciador', pot, 'pack', car));
end $$;

revoke execute on function public.drp_ajustes(), public.drp_monto_orden(bigint), public.drp_completa(bigint), public.drp_zona_orden(bigint),
  public.drp_bolso(bigint, date), public.drp_potenciador_azar(bigint, jsonb), public.drp_pack_azar(), public.drp_premio_top(bigint, bigint),
  public.drp_ingrediente(bigint, text, text, boolean), public.drp_acabado(), public.drp_pagina(bigint), public.drp_pack(text),
  public.drp_dar(bigint, text, text, text, bigint, jsonb), public.drp_dar_tokens(bigint, text, bigint), public.drp_secreto77(bigint),
  public.drp_tirar(bigint, text, int, numeric, text, bigint, date, jsonb),
  public.drp_mesa_cobrada(bigint), public.drp_cuantos(), public.drp_tras_cobro(), public.drp_tras_anular(),
  public.drp_puntos_item(numeric, smallint, boolean), public.drp_botin(bigint, bigint, date, timestamptz, jsonb),
  public.drp_contadores(bigint, bigint, date, text, boolean), public.drp_cambio_gratis(bigint, date), public.com_meta(text),
  public.drp_rango(text), public.drp_zonas(text), public.drp_zona_azar(), public.drp_rareza_azar(), public.drp_valor_plato(int, boolean), public.drp_tercios_cocina(text), public.drp_tercios_venta(text, int), public.drp_semana(bigint, date),
  public.drp_libre(bigint), public.drp_puede(bigint), public.drp_mochila(bigint), public.drp_vitrina(date), public.drp_vitrina(date, bigint),
  public.drp_cambio_n(bigint, date), public.drp_precio_cambio(), public.drp_semilla(bigint, date), public.drp_tablet(bigint),
  public.drp_precios(), public.drp_espacios(bigint, int), public.drp_pilas(bigint), public.drp_cabe(bigint, text, text, int, text),
  public.drp_revisar_espacio(bigint, int, text), public.drp_precio_ampliar(bigint, text),
  public.drp_cocina_aj(), public.drp_cocina_sale(date), public.drp_cocina_nivel(bigint), public.drp_quema(bigint, date, int), public.drp_cocina_hoy(bigint, date),
  public.jgo_ficha_reglas(bigint), public.jgo_ficha_usar(bigint, bigint, text, boolean), public.jgo_ficha_ingrediente(bigint, text),
  public.jgo_ficha_premio(bigint, text, text, bigint), public.jgo_ficha_texto(jsonb), public.jgo_ficha_trag_premio(numeric),
  public.jgo_ficha_carretes(text), public.jgo_ficha_casillas(),
  public.drp_premio_mision(bigint, int, bigint), public.drp_premio_semana(bigint, bigint), public.drp_pack_potenciador(bigint, bigint),
  public.drp_dimension(), public.drp_rescate(bigint, date, bigint[]), public.com_fijar(), public.drp_fijo(public.com_compras),
  public.drp_recortar(bigint), public.drp_pierde(bigint, bigint, boolean)
  from anon, public, authenticated;
do $$
declare t text;
begin
  foreach t in array array['drp_items', 'drp_recetas', 'drp_cartas', 'drp_libro', 'drp_tiradas', 'drp_ventas', 'drp_compras', 'drp_cambios', 'drp_mesas_pendientes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
do $$
declare f text;
begin
  foreach f in array array['drp_estado(bigint, text)', 'drp_visto(bigint, text, bigint[], boolean)', 'drp_vender(bigint, text, bigint)',
                           'drp_activar(bigint, text, bigint)', 'drp_cocinar(bigint, text, text, bigint[])', 'drp_abrir(bigint, text, bigint)',
                           'drp_comprar(bigint, text, text, integer)', 'drp_cambiar_maquina(bigint, text)', 'drp_marcar(bigint, text, text)', 'drp_bolso_mover(bigint, text, bigint, boolean)',
                           'drp_vender_objeto(bigint, text, bigint)', 'drp_canjear(bigint, text, bigint)',
                           'drp_usar_objeto(bigint, text, bigint, bigint, text)',
                           'drp_lista(bigint, text, bigint, text)', 'drp_botin_mesa(bigint, text, bigint, text)', 'gestion_drops_equipos()', 'drp_botin_visto(bigint, text, bigint[])', 'drp_ampliar(bigint, text, text)', 'gestion_drops(date)', 'gestion_drops_ajustes(jsonb)',
                           'gestion_drops_precios(jsonb)', 'jgo_ficha_tragamonedas(bigint, text, bigint)', 'jgo_ficha_ruleta(bigint, text, bigint)',
                           'jgo_ficha_bj(bigint, text, bigint)'] loop
    execute format('revoke execute on function public.%s from anon, public', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
