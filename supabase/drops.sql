-- ============================================================================
-- Drops de las mesas · Fase 1 (aprobada por el dueño en la app el 9/12/2026; diseño en el documento «Sistema de drops de
-- las mesas — Fase 1»). Cada comanda cobrada suelta cartas en la mochila de la maid que abrió la mesa: ingredientes de la
-- lista de su zona (Tokio, Feria o Edo), páginas del libro de recetas y packs. Con las cartas se cocinan platos de comida
-- japonesa (los del libro, no un calco de los del menú del local), se venden por puntos (tope semanal) y se abren packs. Va después de misiones.sql (usa mis_*, com_*, tienda_*).
-- Nunca frena un cobro, una opinión ni una misión: todo lo de drops que falle se ignora.
-- ============================================================================

-- ---------------------------------------------------------------- Ajustes (pos_kv 'drops'; Gestión › Misiones)
-- base: probabilidad de que una tirada suelte algo. dist: de lo que cae, qué es (suma 1): común 14 %, poco común 4,4 %,
-- pack 1 %, página 0,3 %, raro 0,2 % (1 en 500) y legendario 0,1 % (1 en 1.000) de las tiradas. Características de cada
-- ingrediente que cae: 1 de cada «neon», «dorado» y «especial». Valores en tercios de punto (común = 1 punto cada 3).
create or replace function public.drp_ajustes() returns jsonb
language sql stable security definer set search_path = public as $$
  select '{"activo": true, "base": 0.20, "tope_suerte": 0.40, "tope_tiradas_dia": 30, "minimo": 8, "cada": 20, "max_monto": 4,
           "dist": {"comun": 0.70, "poco": 0.22, "pack": 0.05, "pagina": 0.015, "raro": 0.01, "leg": 0.005},
           "neon": 50, "dorado": 100, "especial": 200, "tope_semana": 15, "factor_plato": 1.5,
           "pack_mesa": {"zona": 90, "chef": 6, "brillante": 3, "legendario": 1}, "cofre_pack": 20,
           "tienda_por_fila": 3, "dias_cinco": 2,
           "mochila": {"base": 10, "por_nivel": 2, "mejora": 4, "precios": [30, 60, 100]},
           "cocina": {"quema": 60, "mejora": 10, "suerte": 10, "piso": 10, "precios": [50, 100, 150], "cada_dias": 3}}'::jsonb
         || coalesce((select value from public.pos_kv where key = 'drops'), '{}'::jsonb)
$$;

-- ---------------------------------------------------------------- Catálogo
-- tipo: ingrediente (cae en las mesas), receta (página del libro), plato (lo que se cocina), pack (se abre)
create table if not exists public.drp_items (
  id        text primary key,
  tipo      text not null check (tipo in ('ingrediente', 'receta', 'plato', 'pack')),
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
  origen      text not null check (origen in ('mesa', 'cinco', 'cofre', 'pack', 'tienda', 'cocina', 'especial', 'prueba')),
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

-- Compras de la expendedora del día (cada oferta, una vez por maid y por día)
create table if not exists public.drp_compras (
  id          bigserial primary key,
  employee_id bigint not null references public.employees(id) on delete cascade,
  fecha       date not null,
  fila        text not null check (fila in ('comida', 'objetos', 'ingredientes', 'packs')),
  slot        int not null check (slot between 1 and 9),
  ref         text not null,
  puntos      int not null default 0,
  at          timestamptz not null default now(),
  unique (employee_id, fecha, fila, slot));
alter table public.drp_compras enable row level security;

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
  ('fruta', 'ingrediente', 'Fruta', 'comun', 'feria', 1, null, 'fruta', 'Mora, parchita, limón, flor de jamaica, plátano', 31),
  ('leche', 'ingrediente', 'Leche', 'comun', 'feria', 1, null, 'leche', 'Leche en polvo, chantilly', 32),
  ('te', 'ingrediente', 'Té', 'comun', 'feria', 1, null, 'te', 'Té verde', 33),
  ('relleno-dulce', 'ingrediente', 'Relleno dulce', 'poco', 'feria', 3, null, 'relleno', 'Untable', 34),
  ('masa-taiyaki', 'ingrediente', 'Masa de taiyaki', 'poco', 'feria', 3, null, 'taiyaki', 'Taiyaki base', 35),
  ('harina-arroz', 'ingrediente', 'Harina de arroz', 'poco', 'feria', 3, null, 'harina', 'Harina de arroz glutinoso', 36),
  ('matcha', 'ingrediente', 'Matcha ceremonial', 'raro', 'feria', 15, 'te', 'te', 'Versión premium del té', 37),
  ('mora-silvestre', 'ingrediente', 'Mora silvestre', 'raro', 'feria', 15, 'fruta', 'fruta', 'Versión premium de la fruta', 38),
  ('sakura-eterna', 'ingrediente', 'Sakura eterna', 'leg', 'feria', 45, 'fruta', 'fruta', 'Versión premium de la fruta', 39),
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
  ('arroz-koshihikari', 'ingrediente', 'Arroz koshihikari', 'leg', 'edo', 45, 'arroz', 'arroz', 'Versión premium del arroz', 61)
on conflict (id) do update set tipo = excluded.tipo, nombre = excluded.nombre, rareza = excluded.rareza, zona = excluded.zona,
  base = excluded.base, icono = excluded.icono, insumos = excluded.insumos, orden = excluded.orden;   -- (el valor de venta se cambia en Gestión: no se pisa)

-- Ingredientes sueltos en la expendedora: el precio en puntos (un poco más de lo que se paga al venderlos)
update public.drp_items set precio = case rareza when 'comun' then 1 when 'poco' then 2 when 'raro' then 8 else 25 end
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
on conflict (id) do update set nombre = excluded.nombre, dish_id = null, ingredientes = excluded.ingredientes, orden = excluded.orden, activa = true;
-- Las 4 recetas de antes que eran platos del menú (Té Verde, Jugo Natural, Luffy y Amaterasu) se van: si alguien ya las tenía
-- en el libro o en la mochila, quedan apagadas en vez de borrarse
update public.drp_recetas set activa = false where id in ('te-verde', 'jugo-natural', 'luffy', 'amaterasu');
delete from public.drp_items i where i.receta in ('te-verde', 'jugo-natural', 'luffy', 'amaterasu')
  and not exists (select 1 from public.drp_cartas c where c.item_id = i.id);
delete from public.drp_recetas r where r.id in ('te-verde', 'jugo-natural', 'luffy', 'amaterasu')
  and not exists (select 1 from public.drp_libro l where l.receta_id = r.id)
  and not exists (select 1 from public.drp_items i where i.receta = r.id);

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
  ('pack-tokio', 'pack', 'Tokio pack', 'poco', 'tokio', 7, 'pack-tokio', 300),
  ('pack-dessert', 'pack', 'Dessert pack', 'poco', 'feria', 7, 'pack-dessert', 301),
  ('pack-edo', 'pack', 'Edo pack', 'poco', 'edo', 7, 'pack-edo', 302),
  ('pack-chef', 'pack', 'Chef pack', 'poco', null, 9, 'pack-chef', 303),
  ('pack-special', 'pack', 'Special pack', 'raro', null, 12, 'pack-special', 304),
  ('pack-idol', 'pack', 'Idol pack', 'leg', null, 15, 'pack-idol', 305)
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

-- ---------------------------------------------------------------- Ayudas
-- La comanda como la cuenta «Mis ventas»: monto con el descuento, sin Yummy, sin cuentas de empleado, sin cortesías ni
-- premios de la tienda. null = no cuenta.
create or replace function public.drp_monto_orden(p_order bigint) returns numeric
language sql stable security definer set search_path = public as $$
  select case when o.status <> 'cobrada' or coalesce(o.premio, false) or coalesce(o.channel, 'propio') = 'yummy'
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
  from public.com_activas(p_emp, p_fecha) $$;

-- Probabilidad de que una tirada suelte algo, con la suerte (nunca más que el tope)
create or replace function public.drp_prob(p_suerte numeric) returns numeric
language sql stable security definer set search_path = public as $$
  select least((public.drp_ajustes() ->> 'base')::numeric * greatest(p_suerte, 0), (public.drp_ajustes() ->> 'tope_suerte')::numeric) $$;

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

-- Una página: una receta que la maid todavía no tiene en el libro (ni en la mochila); si ya las tiene todas, cualquiera
create or replace function public.drp_pagina(p_emp bigint) returns text
language sql volatile security definer set search_path = public as $$
  select 'receta-' || coalesce(
    (select r.id from public.drp_recetas r where r.activa
       and not exists (select 1 from public.drp_libro l where l.employee_id = p_emp and l.receta_id = r.id)
       and not exists (select 1 from public.drp_cartas c where c.employee_id = p_emp and c.estado = 'mochila' and c.item_id = 'receta-' || r.id)
     order by random() limit 1),
    (select r.id from public.drp_recetas r where r.activa order by random() limit 1)) $$;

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
create or replace function public.drp_espacios(p_emp bigint, p_nivel int) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((a -> 'mochila' ->> 'base')::int, 10)
       + coalesce((a -> 'mochila' ->> 'por_nivel')::int, 2) * greatest(coalesce(p_nivel, 0), 0)
       + coalesce((a -> 'mochila' ->> 'mejora')::int, 4)
         * least((select count(*)::int from public.mis_ampliaciones m where m.employee_id = p_emp and m.tipo = 'mochila'),
                 jsonb_array_length(coalesce(a -> 'mochila' -> 'precios', '[30, 60, 100]'::jsonb)))
  from (select public.drp_ajustes() as a) z $$;
create or replace function public.drp_pilas(p_emp bigint) returns int
language sql stable security definer set search_path = public as $$
  select count(distinct (c.item_id, c.acabado, c.tercios, coalesce(c.datos ->> 'rareza', '')))::int
  from public.drp_cartas c where c.employee_id = p_emp and c.estado = 'mochila' $$;
-- ¿Cabe una carta más? Sí, si ya tiene una igual (va a esa pila) o si le queda un espacio libre
create or replace function public.drp_cabe(p_emp bigint, p_item text, p_acabado text, p_tercios int, p_rareza text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.drp_cartas c where c.employee_id = p_emp and c.estado = 'mochila' and c.item_id = p_item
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
-- ---------------------------------------------------------------- Se quema al cocinar (Edgar, 9/12)
-- Cocinar tiene 60 % de quemarse («quema»). Baja 10 por cada nivel de la «Sartén de chef» («mejora»; la mejora de cocina de
-- la expendedora: 3 niveles, de 50, 100 y 150 puntos) y 10 por el Gato de la suerte y 10 por el Olfato de chef si están en
-- el bolso («suerte»). Nunca baja de 10 % («piso»). Las estrellas no cuentan. Si se quema, se gastan las cartas y no sale
-- nada (sí cuenta para «Cocina 1 receta»). La Sartén sale en la fila E un día de cada 3 («cada_dias»), el mismo para todas,
-- y ese día se puede subir un nivel.
create or replace function public.drp_cocina_aj() returns jsonb
language sql stable security definer set search_path = public as $$
  select '{"quema": 60, "mejora": 10, "suerte": 10, "piso": 10, "precios": [50, 100, 150], "cada_dias": 3}'::jsonb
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
               jsonb_array_length(coalesce(public.drp_cocina_aj() -> 'precios', '[50, 100, 150]'::jsonb))) $$;
-- La probabilidad de quemarse (en %) y lo que la baja
create or replace function public.drp_quema(p_emp bigint, p_fecha date) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('quema', greatest(least(z.piso, z.base), z.base - z.mej * z.niv - z.sue * (z.gatos + z.olfatos)),
                            'base', z.base, 'piso', least(z.piso, z.base), 'mejora', z.mej, 'suerte', z.sue, 'nivel', z.niv,
                            'gato', z.gatos > 0, 'olfato', z.olfatos > 0)
  from (select greatest(least(coalesce((a ->> 'quema')::int, 60), 100), 0) as base, greatest(coalesce((a ->> 'piso')::int, 10), 0) as piso,
               greatest(coalesce((a ->> 'mejora')::int, 10), 0) as mej, greatest(coalesce((a ->> 'suerte')::int, 10), 0) as sue,
               public.drp_cocina_nivel(p_emp) as niv,
               (select count(*)::int from public.com_activas(p_emp, p_fecha) c where c.efecto = 'drp_suerte') as gatos,
               (select count(*)::int from public.com_activas(p_emp, p_fecha) c where c.efecto = 'drp_olfato') as olfatos
        from (select public.drp_cocina_aj() as a) y) z $$;
-- ¿Ya subió su Sartén hoy? (un nivel por día que sale)
create or replace function public.drp_cocina_hoy(p_emp bigint, p_fecha date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.mis_ampliaciones m where m.employee_id = p_emp and m.tipo = 'cocina' and public.pos_dia_turno(m.at) = p_fecha) $$;

-- Lo que cuesta la próxima ampliación (null si ya está al máximo): la «Mochila más grande» (30, 60 y 100 puntos), los
-- espacios del bolso (35 y 75) y la «Sartén de chef» (50, 100 y 150). Edgar (9/12) las quiso caras: el triple de la
-- primera propuesta, metas de largo plazo
create or replace function public.drp_precio_ampliar(p_emp bigint, p_tipo text) returns int
language sql stable security definer set search_path = public as $$
  select case when p_tipo = 'bolso' and public.com_espacios_de(p_emp) >= greatest(coalesce((public.com_reglas() ->> 'activos_max')::int, 3), 1) then null
              else (lista ->> n)::int end
  from (select case when p_tipo = 'mochila' then coalesce(public.drp_ajustes() -> 'mochila' -> 'precios', '[30, 60, 100]'::jsonb)
                    when p_tipo = 'cocina' then coalesce(public.drp_cocina_aj() -> 'precios', '[50, 100, 150]'::jsonb)
                    else coalesce(public.com_reglas() -> 'bolso_precios', '[35, 75]'::jsonb) end as lista,
               (select count(*)::int from public.mis_ampliaciones m where m.employee_id = p_emp and m.tipo = p_tipo) as n) z $$;

create or replace function public.drp_dar(p_emp bigint, p_item text, p_acabado text, p_origen text, p_order bigint, p_datos jsonb default '{}'::jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare it public.drp_items; cid bigint; t int; perdida boolean := false;
begin
  select * into it from public.drp_items where id = p_item;
  if it.id is null then return null; end if;
  t := case when it.tipo = 'pack' then 0 else it.tercios end;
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

-- Las tiradas: n veces, con probabilidad p de que suelte algo. Devuelve las cartas que salieron.
-- p_opc: {"seguro": true} cada tirada suelta algo; {"poco": true} además, un poco común asegurado (cofre difícil)
create or replace function public.drp_tirar(p_emp bigint, p_zona text, p_n int, p_prob numeric, p_origen text, p_order bigint,
                                            p_fecha date, p_opc jsonb default '{}'::jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare a jsonb := public.drp_ajustes(); d jsonb := a -> 'dist'; b jsonb := public.drp_bolso(p_emp, p_fecha);
  sale jsonb := '[]'::jsonb; c jsonb; r numeric; k text; it text; i int; ac text; pk numeric; t numeric;
  zona text := coalesce(p_zona, 'tokio');
begin
  pk := (d ->> 'pack')::numeric * case when coalesce((b ->> 'trebol')::boolean, false) then 20.0 / 15.0 else 1 end;
  t := (d ->> 'comun')::numeric + (d ->> 'poco')::numeric + pk + (d ->> 'pagina')::numeric + (d ->> 'raro')::numeric + (d ->> 'leg')::numeric;
  for i in 1 .. greatest(coalesce(p_n, 0), 0) loop
    if not coalesce((p_opc ->> 'seguro')::boolean, false) and random() >= p_prob then continue; end if;
    r := random() * t;
    if r < (d ->> 'leg')::numeric then k := 'leg';
    elsif r < (d ->> 'leg')::numeric + (d ->> 'raro')::numeric then k := 'raro';
    elsif r < (d ->> 'leg')::numeric + (d ->> 'raro')::numeric + (d ->> 'pagina')::numeric then k := 'pagina';
    elsif r < (d ->> 'leg')::numeric + (d ->> 'raro')::numeric + (d ->> 'pagina')::numeric + pk then k := 'pack';
    elsif r < (d ->> 'leg')::numeric + (d ->> 'raro')::numeric + (d ->> 'pagina')::numeric + pk + (d ->> 'poco')::numeric then k := 'poco';
    else k := 'comun'; end if;
    if k = 'pagina' then c := public.drp_dar(p_emp, public.drp_pagina(p_emp), '', p_origen, p_order);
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

-- ---------------------------------------------------------------- Cuándo se tira
-- Una comanda cobrada: 1 tirada + 1 por cada Ref 20 por encima de Ref 8 (hasta 4) + 1 si es completa. Es de quien abrió
-- la mesa (la regla de «Mis ventas»). Tope de tiradas por día. Se guarda una sola vez por comanda.
create or replace function public.drp_mesa_cobrada(p_order bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare a jsonb := public.drp_ajustes(); o public.pos_orders; f date; monto numeric; n int; hechas int; s numeric; z text;
  cartas jsonb; tid bigint;
begin
  if not coalesce((a ->> 'activo')::boolean, false) then return null; end if;
  select * into o from public.pos_orders where id = p_order;
  if o.id is null or o.status <> 'cobrada' or o.opened_by is null or not public.mis_juega(o.opened_by) then return null; end if;
  if exists (select 1 from public.drp_tiradas where order_id = p_order and motivo = 'mesa') then return null; end if;
  monto := public.drp_monto_orden(p_order);
  if monto is null or monto < (a ->> 'minimo')::numeric then return null; end if;
  f := public.pos_dia_turno(o.closed_at);
  n := least((a ->> 'max_monto')::int, 1 + floor((monto - (a ->> 'minimo')::numeric) / (a ->> 'cada')::numeric)::int)
       + case when public.drp_completa(p_order) then 1 else 0 end;
  select coalesce(sum(t.n), 0) into hechas from public.drp_tiradas t where t.employee_id = o.opened_by and t.fecha = f and t.motivo in ('mesa', 'cinco');
  n := least(n, (a ->> 'tope_tiradas_dia')::int - hechas);
  if n <= 0 then return null; end if;
  s := 1 + coalesce((public.drp_bolso(o.opened_by, f) ->> 'suerte')::numeric, 0);   -- la suerte solo la da el bolso (la misión no, Edgar 9/12)
  z := public.drp_zona_orden(p_order);
  cartas := public.drp_tirar(o.opened_by, z, n, public.drp_prob(s), 'mesa', p_order, f);
  insert into public.drp_tiradas (employee_id, order_id, fecha, motivo, zona, n, suerte, resultado)
  values (o.opened_by, p_order, f, 'mesa', z, n, s, cartas) returning id into tid;
  update public.drp_cartas set tirada_id = tid where order_id = p_order and origen = 'mesa' and tirada_id is null;
  return jsonb_build_object('tirada', tid, 'n', n, 'suerte', s, 'zona', z, 'cartas', cartas);
end $$;

create or replace function public.drp_tras_cobro() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin perform public.drp_mesa_cobrada(new.id); exception when others then raise warning 'drops: %', sqlerrm; end;
  return null;
end $$;
drop trigger if exists drp_tras_cobro on public.pos_orders;
create trigger drp_tras_cobro after update of status on public.pos_orders
  for each row when (new.status = 'cobrada' and old.status is distinct from 'cobrada') execute function public.drp_tras_cobro();

-- 5 estrellas del cliente en el QR del recibo: 1 tirada más para quien abrió la mesa (si la mesa se cobró hace poco)
create or replace function public.drp_tras_opinion() returns trigger
language plpgsql security definer set search_path = public as $$
declare a jsonb := public.drp_ajustes(); o public.pos_orders; f date; hechas int; s numeric; z text; cartas jsonb; tid bigint;
begin
  begin
    if not coalesce((a ->> 'activo')::boolean, false) then return null; end if;
    select * into o from public.pos_orders where id = new.order_id;
    if o.id is null or o.status <> 'cobrada' or o.opened_by is null or not public.mis_juega(o.opened_by)
       or o.closed_at < now() - make_interval(days => (a ->> 'dias_cinco')::int)
       or public.drp_monto_orden(o.id) is null
       or exists (select 1 from public.drp_tiradas where order_id = o.id and motivo = 'cinco') then return null; end if;
    f := public.pos_dia_turno(o.closed_at);
    select coalesce(sum(t.n), 0) into hechas from public.drp_tiradas t where t.employee_id = o.opened_by and t.fecha = f and t.motivo in ('mesa', 'cinco');
    if hechas >= (a ->> 'tope_tiradas_dia')::int then return null; end if;
    s := 1 + coalesce((public.drp_bolso(o.opened_by, public.mis_hoy()) ->> 'suerte')::numeric, 0);
    z := coalesce((select t.zona from public.drp_tiradas t where t.order_id = o.id and t.motivo = 'mesa'), public.drp_zona_orden(o.id));
    cartas := public.drp_tirar(o.opened_by, z, 1, public.drp_prob(s), 'cinco', o.id, f);
    insert into public.drp_tiradas (employee_id, order_id, fecha, motivo, zona, n, suerte, resultado)
    values (o.opened_by, o.id, f, 'cinco', z, 1, s, cartas) returning id into tid;
    update public.drp_cartas set tirada_id = tid where order_id = o.id and origen = 'cinco' and tirada_id is null;
  exception when others then raise warning 'drops: %', sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists drp_tras_opinion on public.opiniones;
create trigger drp_tras_opinion after update of rating on public.opiniones
  for each row when (new.rating = 5 and old.rating is distinct from 5) execute function public.drp_tras_opinion();

-- Cofre por misión cumplida (documento aprobado; Edgar 9/12: la misión no da suerte): fácil 2 tiradas; media 3 tiradas;
-- difícil 4 tiradas, una con un poco común asegurado; 1 de cada 20 cofres trae además un pack. Las tiradas usan la suerte del bolso.
-- Las cartas salen de la zona que la maid más atendió ese día (si no atendió mesas, una al azar).
create or replace function public.drp_tras_logro() returns trigger
language plpgsql security definer set search_path = public as $$
declare a jsonb := public.drp_ajustes(); z text; n int; s numeric; dificil boolean; media boolean; cartas jsonb; extra jsonb; tid bigint;
begin
  begin
    if not coalesce((a ->> 'activo')::boolean, false) or not public.mis_juega(new.employee_id) then return null; end if;
    if exists (select 1 from public.drp_tiradas where logro_id = new.id) then return null; end if;
    dificil := new.nivel in (3, 13); media := new.nivel in (2, 12, 14, 15);
    n := case when dificil or media then 3 else 2 end;   -- la difícil: 3 tiradas + la del poco común asegurado
    s := 1 + coalesce((public.drp_bolso(new.employee_id, new.fecha) ->> 'suerte')::numeric, 0);
    select t.zona into z from public.drp_tiradas t
    where t.employee_id = new.employee_id and t.fecha = new.fecha and t.motivo = 'mesa' and t.zona is not null
    group by t.zona order by count(*) desc, t.zona limit 1;
    z := coalesce(z, (array['tokio', 'edo'])[1 + floor(random() * 2)::int]);
    cartas := public.drp_tirar(new.employee_id, z, n, public.drp_prob(s), 'cofre', null, new.fecha, jsonb_build_object('poco', dificil));
    if random() < 1.0 / greatest((a ->> 'cofre_pack')::numeric, 1) then
      extra := public.drp_dar(new.employee_id, 'pack-' || z, '', 'cofre', null);
      if extra is not null then cartas := cartas || jsonb_build_array(extra); end if;
    end if;
    insert into public.drp_tiradas (employee_id, logro_id, fecha, motivo, zona, n, suerte, resultado)
    values (new.employee_id, new.id, new.fecha, 'cofre', z, n + case when dificil then 1 else 0 end, s, cartas) returning id into tid;
    update public.drp_cartas set tirada_id = tid
    where employee_id = new.employee_id and origen = 'cofre' and tirada_id is null and at > now() - interval '1 minute';
  exception when others then raise warning 'drops: %', sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists drp_tras_logro on public.mis_logros;
create trigger drp_tras_logro after insert on public.mis_logros for each row execute function public.drp_tras_logro();

-- Si una comanda cobrada se anula: sus cartas salen de la mochila; las que ya se vendieron descuentan esos puntos
create or replace function public.drp_tras_anular() returns trigger
language plpgsql security definer set search_path = public as $$
declare v record;
begin
  begin
    update public.drp_cartas set estado = 'anulada', usado_at = now() where order_id = new.id and estado = 'mochila' and origen in ('mesa', 'cinco');
    for v in select x.employee_id, sum(x.puntos)::int pts from public.drp_ventas x join public.drp_cartas c on c.id = x.carta_id
             where c.order_id = new.id and c.origen in ('mesa', 'cinco') and c.estado = 'vendida' group by x.employee_id loop
      if v.pts > 0 then
        insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (v.employee_id, -v.pts, 'drop_anulado', new.id);
      end if;
    end loop;
    update public.drp_cartas set estado = 'anulada' where order_id = new.id and estado = 'vendida' and origen in ('mesa', 'cinco');
  exception when others then raise warning 'drops: %', sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists drp_tras_anular on public.pos_orders;
create trigger drp_tras_anular after update of status on public.pos_orders
  for each row when (old.status = 'cobrada' and new.status is distinct from 'cobrada') execute function public.drp_tras_anular();

-- ============================================================================ La tablet y la expendedora
-- Todo con el PIN de la maid (pos_auth). La mochila, el libro, los packs y el bolso se usan solo sin comandas propias
-- abiertas (mis_sin_mesas); el aviso del drop sale igual durante el servicio (mis_estado → drp_tablet).

-- avisado: la tablet ya mostró el aviso de 3 segundos; visto: la maid ya la vio en la mochila
alter table public.drp_cartas add column if not exists avisado boolean not null default false;
-- Si la mochila está llena, lo que suelta una mesa se pierde (Edgar, 9/12): la carta queda «perdida» y el aviso lo dice.
-- Un plato que se quemó al cocinar queda «quemada» (no está en la mochila ni vale nada; ver drp_cocinar).
alter table public.drp_cartas drop constraint if exists drp_cartas_estado_check;
alter table public.drp_cartas add constraint drp_cartas_estado_check check (estado in ('mochila', 'vendida', 'usada', 'anulada', 'perdida', 'quemada'));
create index if not exists drp_cartas_at on public.drp_cartas (at);

-- Las 4 cosas nuevas del bolso, en la fila de objetos de la expendedora (documento aprobado): 3 días cada una
insert into public.com_catalogo (id, nombre, texto, icono, efecto, nivel, puntos, dias, orden) values
  (32, 'Gato de la suerte', 'Suerte +10 %: tus mesas, cofres y 5 estrellas sueltan algo 22 de cada 100 veces en vez de 20, y al cocinar se te quema 10 % menos', '🐈', 'drp_suerte', 0, 7, 3, 81),
  (33, 'Bolsillo extra', 'En cada drop, 15 % de sacar un ingrediente común más', '👝', 'drp_bolsillo', 0, 5, 3, 82),
  (34, 'Olfato de chef', 'Salen más seguido los ingredientes de la receta que marques en tu libro (no en los packs), y al cocinar se te quema 10 % menos', '👃', 'drp_olfato', 1, 6, 3, 83),
  (35, 'Trébol de packs', 'Packs: 1 de cada 15 drops en vez de 1 de cada 20', '🃏', 'drp_trebol', 1, 8, 3, 84)
on conflict (id) do update set nombre = excluded.nombre, texto = excluded.texto, icono = excluded.icono, efecto = excluded.efecto,
  nivel = excluded.nivel, puntos = excluded.puntos, dias = excluded.dias, orden = excluded.orden, updated_at = now();

-- La misión extra de todos los días pasa a ser «Cocina 1 receta» (1 punto, fuera del servicio). La de antes, «Vende 3
-- artículos de la tienda del menú» (#58), se cumplió 2 veces en 14 días: queda apagada. Vale desde el día siguiente.
insert into public.mis_catalogo (numero, texto, nivel, dias, tipo, params, activa, para, extra) values
  (114, 'Cocina 1 receta', 1, 'todos', 'drp_cocina', '{"n": 1}', true, 'todas', true)
on conflict (numero) do update set texto = excluded.texto, nivel = excluded.nivel, dias = excluded.dias, tipo = excluded.tipo,
  params = excluded.params, activa = excluded.activa, para = excluded.para, extra = excluded.extra, updated_at = now();
update public.mis_catalogo set extra = false, activa = false, updated_at = now() where numero = 58 and (extra or activa);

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

-- Lo que vale un plato en puntos: 1,5 veces sus ingredientes (en tercios), redondeado hacia arriba; con un dorado, el triple
create or replace function public.drp_valor_plato(p_tercios int, p_dorado boolean) returns int
language sql stable security definer set search_path = public as $$
  select (ceil((public.drp_ajustes() ->> 'factor_plato')::numeric * greatest(coalesce(p_tercios, 0), 0) / 3.0)
          * case when coalesce(p_dorado, false) then 3 else 1 end)::int $$;

-- Lo que vendió esta semana (lunes a domingo), en tercios de punto
create or replace function public.drp_semana(p_emp bigint, p_fecha date) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(v.tercios), 0)::int from public.drp_ventas v
  where v.employee_id = p_emp and v.semana = public.tienda_lunes(p_fecha) $$;

-- Sin comandas propias abiertas (si la regla está prendida); si no, el aviso de la tablet
create or replace function public.drp_libre(p_emp bigint) returns void
language plpgsql stable security definer set search_path = public as $$
declare n int;
begin
  if not public.mis_sin_mesas() then return; end if;
  n := public.mis_mesas_abiertas(p_emp);
  if n > 0 then
    raise exception 'Termina tus mesas y vuelve: te % % abierta%', case when n = 1 then 'queda' else 'quedan' end, n, case when n = 1 then '' else 's' end;
  end if;
end $$;

-- Puede usar la mochila ahora: juega, los drops están prendidos y no tiene mesas propias abiertas
create or replace function public.drp_puede(p_emp bigint) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.mis_juega(p_emp) then raise exception 'La mochila es para las meseras y cajeras'; end if;
  if not coalesce((public.drp_ajustes() ->> 'activo')::boolean, false) then raise exception 'Los drops están apagados por ahora'; end if;
  perform public.drp_libre(p_emp);
end $$;

-- Las cartas de la mochila, como las muestra la tablet (los packs primero; después páginas, platos e ingredientes)
create or replace function public.drp_mochila(p_emp bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'item', c.item_id, 'tipo', i.tipo, 'nombre', i.nombre,
           'rareza', coalesce(c.datos ->> 'rareza', i.rareza), 'zona', i.zona, 'acabado', c.acabado, 'icono', i.icono,
           'tercios', c.tercios, 'receta', i.receta, 'base', i.base, 'origen', c.origen, 'visto', c.visto, 'at', c.at,
           'en_libro', case when i.tipo = 'receta' then exists (select 1 from public.drp_libro l where l.employee_id = p_emp and l.receta_id = i.receta) end)
         order by case i.tipo when 'pack' then 0 when 'receta' then 1 when 'plato' then 2 else 3 end,
                  public.drp_rango(coalesce(c.datos ->> 'rareza', i.rareza)) desc, i.orden, c.acabado desc, c.id), '[]'::jsonb)
  from public.drp_cartas c join public.drp_items i on i.id = c.item_id
  where c.employee_id = p_emp and c.estado = 'mochila' $$;

-- La expendedora del día: 3 ingredientes (un común, un poco común y un raro, o 1 de cada 5 días un legendario) y 3 de los
-- 6 packs. Iguales para todas; cambian al empezar el día de turno. (La comida es tienda_hoy y los objetos, com_sorteo.)
create or replace function public.drp_vitrina(p_fecha date)
returns table (fila text, slot int, ref text, precio int)
language sql stable security definer set search_path = public as $$
  (select 'ingredientes'::text, 1, i.id, i.precio from public.drp_items i
   where i.tipo = 'ingrediente' and i.activo and i.rareza = 'comun' order by md5(p_fecha::text || ':ing1:' || i.id) limit 1)
  union all
  (select 'ingredientes'::text, 2, i.id, i.precio from public.drp_items i
   where i.tipo = 'ingrediente' and i.activo and i.rareza = 'poco' order by md5(p_fecha::text || ':ing2:' || i.id) limit 1)
  union all
  (select 'ingredientes'::text, 3, i.id, i.precio from public.drp_items i
   where i.tipo = 'ingrediente' and i.activo and i.rareza = case when public.mis_azar(p_fecha, 3003) < 20 then 'leg' else 'raro' end
   order by md5(p_fecha::text || ':ing3:' || i.id) limit 1)
  union all
  select 'packs'::text, (row_number() over (order by z.o))::int, z.id, z.precio from (
    select i.id, i.precio, md5(p_fecha::text || ':pack:' || i.id) as o from public.drp_items i
    where i.tipo = 'pack' and i.activo order by 3 limit greatest(coalesce((public.drp_ajustes() ->> 'tienda_por_fila')::int, 3), 0)) z
$$;

-- ---------------------------------------------------------------- Lo que va en mis_estado (sin PIN: ya lo pidió mis_estado)
create or replace function public.drp_tablet(p_emp bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'activo', coalesce((public.drp_ajustes() ->> 'activo')::boolean, false),
    -- lo que soltaron sus mesas, sus 5 estrellas y sus cofres y que su tablet todavía no anunció (el aviso de 3 segundos)
    'nuevos', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'item', c.item_id, 'tipo', i.tipo, 'nombre', i.nombre, 'rareza', i.rareza,
                  'zona', i.zona, 'acabado', c.acabado, 'icono', i.icono, 'origen', c.origen, 'order_id', c.order_id, 'perdida', c.estado = 'perdida',
                  'mesa', (select t.area || ' ' || t.number from public.pos_orders o join public.pos_tables t on t.id = o.table_id where o.id = c.order_id))
                  order by c.id)
                from (select x.* from public.drp_cartas x
                      where x.employee_id = p_emp and not x.avisado and x.origen in ('mesa', 'cinco', 'cofre') and x.estado <> 'anulada'
                        and x.at > now() - interval '1 day' order by x.id limit 20) c
                join public.drp_items i on i.id = c.item_id), '[]'::jsonb),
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
declare f date := public.mis_hoy(); a jsonb := public.drp_ajustes(); niv int; ya int; total int; tope int; b jsonb;
begin
  perform public.pos_auth(p_emp, p_pin);
  if not public.mis_juega(p_emp) then return jsonb_build_object('juega', false); end if;
  niv := public.mis_nivel(p_emp, f);
  ya := public.drp_semana(p_emp, f);
  tope := (a ->> 'tope_semana')::int * 3;
  select coalesce(sum(v.tercios), 0)::int into total from public.drp_ventas v where v.employee_id = p_emp;
  b := public.drp_bolso(p_emp, f);
  return jsonb_build_object(
    'juega', true, 'activo', coalesce((a ->> 'activo')::boolean, false), 'fecha', f,
    'mesas_abiertas', public.mis_mesas_abiertas(p_emp), 'sin_mesas', public.mis_sin_mesas(),
    'puntos', public.mis_saldo(p_emp),
    -- venta de la semana en tercios: con el tope (15 puntos = 45 tercios) la semana se cierra hasta el lunes
    'semana', jsonb_build_object('tercios', ya, 'tope', tope, 'cerrada', ya >= tope, 'abre', public.tienda_lunes(f) + 7),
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
                 'max_mejoras', jsonb_array_length(coalesce(a -> 'mochila' -> 'precios', '[30, 60, 100]'::jsonb)),
                 'precio', public.drp_precio_ampliar(p_emp, 'mochila')),
    -- Se quema al cocinar (Edgar, 9/12): la probabilidad de hoy, lo que la baja y la «Sartén de chef» (sale 1 de cada 3 días)
    'cocina', public.drp_quema(p_emp, f) || jsonb_build_object(
                 'max', jsonb_array_length(coalesce(public.drp_cocina_aj() -> 'precios', '[50, 100, 150]'::jsonb)),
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
                              'texto', k.texto, 'efecto', c.efecto, 'desde', c.desde, 'hasta', c.hasta, 'empieza', c.desde > f,
                              'dias', c.hasta - greatest(c.desde, f) + 1, 'fuera', c.fuera, 'movible', public.com_movible(c.efecto))
                            order by c.fuera, c.desde, c.hasta, c.id)
                          from public.com_compras c join public.com_catalogo k on k.id = c.comodin_id
                          where c.employee_id = p_emp and not c.usado and c.hasta >= f and public.com_ocupa(c.efecto)), '[]'::jsonb)),
    'expendedora', coalesce((select jsonb_object_agg(q.fila, q.ofertas) from (
                    select v.fila, jsonb_agg(jsonb_build_object('slot', v.slot, 'ref', v.ref, 'precio', v.precio, 'nombre', i.nombre, 'tipo', i.tipo,
                             'rareza', i.rareza, 'zona', i.zona, 'icono', i.icono, 'tercios', i.tercios,
                             'comprado', exists (select 1 from public.drp_compras x where x.employee_id = p_emp and x.fecha = f and x.fila = v.fila and x.slot = v.slot))
                           order by v.slot) as ofertas
                    from public.drp_vitrina(f) v join public.drp_items i on i.id = v.ref group by v.fila) q), '{}'::jsonb),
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
  if it.tipo = 'pack' then raise exception 'Los packs no se venden: ábrelo y vende sus cartas'; end if;
  if it.tipo = 'receta' and not exists (select 1 from public.drp_libro where employee_id = p_emp and receta_id = it.receta) then
    raise exception 'Primero pega esta página en tu libro: se venden solo las repetidas'; end if;
  if c.tercios <= 0 then raise exception 'Esta carta no se vende'; end if;
  tope := (a ->> 'tope_semana')::int * 3;
  ya := public.drp_semana(p_emp, f);
  if ya >= tope then raise exception 'Ya vendiste tus % puntos de esta semana: vuelve el lunes', a ->> 'tope_semana'; end if;
  select coalesce(sum(v.tercios), 0)::int into antes from public.drp_ventas v where v.employee_id = p_emp;
  pts := ((antes + c.tercios) / 3) - (antes / 3);
  update public.drp_cartas set estado = 'vendida', usado_at = now(), visto = true, avisado = true where id = c.id;
  insert into public.drp_ventas (employee_id, carta_id, tercios, puntos, semana) values (p_emp, c.id, c.tercios, pts, public.tienda_lunes(f));
  if pts > 0 then insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, pts, 'drop_venta', c.id); end if;
  return jsonb_build_object('carta', c.id, 'nombre', it.nombre, 'tercios', c.tercios, 'ganados', pts, 'puntos', public.mis_saldo(p_emp),
                            'guardado', (antes + c.tercios) % 3, 'semana', ya + c.tercios, 'tope', tope, 'cerrada', ya + c.tercios >= tope);
end $$;

-- Activar una carta: una página pasa al libro; un especial se vuelve una copia de un legendario al azar
create or replace function public.drp_activar(p_emp bigint, p_pin text, p_carta bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.drp_cartas; it public.drp_items; leg text; nueva jsonb; antes int;
begin
  perform public.pos_auth(p_emp, p_pin);
  perform public.drp_puede(p_emp);
  perform pg_advisory_xact_lock(hashtext('mochila'), p_emp::int);
  antes := public.drp_pilas(p_emp);
  select * into c from public.drp_cartas where id = p_carta and employee_id = p_emp for update;
  if c.id is null or c.estado <> 'mochila' then raise exception 'Esa carta ya no está en tu mochila'; end if;
  select * into it from public.drp_items where id = c.item_id;
  if it.tipo = 'receta' then
    if exists (select 1 from public.drp_libro where employee_id = p_emp and receta_id = it.receta) then
      raise exception 'Esa receta ya está en tu libro: esta página repetida se vende'; end if;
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
create or replace function public.drp_cocinar(p_emp bigint, p_pin text, p_receta text, p_cartas bigint[] default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare f date := public.mis_hoy(); r public.drp_recetas; falta jsonb; usar bigint[] := '{}'; x record; k text; need int; slots int;
  tot int; dorado boolean; rz text; pts int; plato jsonb; primera boolean; neon_n int; msg text; antes int;
  q jsonb; quemado boolean; nuevos jsonb := '[]'::jsonb; rec jsonb;
begin
  perform public.pos_auth(p_emp, p_pin);
  perform public.drp_puede(p_emp);
  antes := public.drp_pilas(p_emp);
  select * into r from public.drp_recetas where id = p_receta and activa;
  if r.id is null then raise exception 'Esa receta no existe'; end if;
  if not exists (select 1 from public.drp_libro where employee_id = p_emp and receta_id = r.id) then
    raise exception 'Esa receta todavía no está en tu libro'; end if;
  perform pg_advisory_xact_lock(hashtext('mochila'), p_emp::int);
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
  select coalesce(sum(c.tercios), 0)::int, coalesce(bool_or(c.acabado = 'dorado'), false),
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
  q := public.drp_quema(p_emp, f);
  quemado := random() * 100 < (q ->> 'quema')::numeric;
  if quemado then
    update public.drp_cartas set estado = 'quemada', tercios = 0, acabado = '', usado_at = now(),
                                 datos = datos || jsonb_build_object('quema', (q ->> 'quema')::int)
    where id = (plato ->> 'id')::bigint;
    update public.drp_cartas set datos = datos || '{"quemada": true}'::jsonb where id = any (usar);
  elsif primera then
    nuevos := public.com_desbloquear(p_emp, r.id);
    -- al completar el libro (todas las recetas le salieron bien alguna vez), lo que falte se desbloquea
    if (select count(distinct pc.item_id) from public.drp_cartas pc join public.drp_recetas rc on 'plato-' || rc.id = pc.item_id and rc.activa
        where pc.employee_id = p_emp and pc.origen = 'cocina' and pc.estado <> 'quemada') >= (select count(*) from public.drp_recetas rc where rc.activa) then
      nuevos := nuevos || public.com_desbloquear(p_emp, r.id, true);
    end if;
  end if;
  -- La misión extra «Cocina 1 receta» se revisa ahora (si algo falla, la da la revisión siguiente); un plato quemado también cuenta
  begin perform public.mis_revisar(p_emp, f, false); exception when others then null; end;
  if quemado then
    return jsonb_build_object('quemado', true, 'quema', (q ->> 'quema')::int, 'receta', rec, 'usadas', to_jsonb(usar), 'puntos', public.mis_saldo(p_emp));
  end if;
  return jsonb_build_object('plato', plato || jsonb_build_object('rareza', rz, 'tercios', pts * 3), 'vale', pts, 'primera', primera,
    'receta', rec, 'usadas', to_jsonb(usar), 'puntos', public.mis_saldo(p_emp), 'quema', (q ->> 'quema')::int, 'desbloqueados', nuevos);
end $$;

-- Abrir un pack: sus cartas pasan a la mochila y se dan vuelta una por una, la más rara al final
create or replace function public.drp_abrir(p_emp bigint, p_pin text, p_carta bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.drp_cartas; it public.drp_items; sale jsonb := '[]'::jsonb; i int; r numeric; k text; brilla int; dat jsonb; antes int;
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
  return jsonb_build_object('pack', it.id, 'nombre', it.nombre, 'cartas', sale);
end $$;

-- Comprar en las filas nuevas de la expendedora: ingredientes y packs (la comida es tienda_canjear y los objetos, com_comprar)
create or replace function public.drp_comprar(p_emp bigint, p_pin text, p_fila text, p_slot int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare f date := public.mis_hoy(); v record; it public.drp_items; c jsonb; cid bigint;
begin
  perform public.pos_auth(p_emp, p_pin);
  perform public.drp_puede(p_emp);
  if coalesce(p_fila, '') not in ('ingredientes', 'packs') then raise exception 'Esa fila se compra con su botón de siempre'; end if;
  select * into v from public.drp_vitrina(f) x where x.fila = p_fila and x.slot = p_slot;
  if v.ref is null then raise exception 'Esa oferta ya no está: la máquina cambió'; end if;
  select * into it from public.drp_items where id = v.ref;
  perform pg_advisory_xact_lock(hashtext('puntos'), p_emp::int);
  if exists (select 1 from public.drp_compras where employee_id = p_emp and fecha = f and fila = p_fila and slot = p_slot) then
    raise exception 'Ya la compraste hoy: mañana salen otras'; end if;
  if public.mis_saldo(p_emp) < v.precio then raise exception 'Te faltan % puntos para %', v.precio - public.mis_saldo(p_emp), it.nombre; end if;
  if not public.drp_cabe(p_emp, it.id, '', case when it.tipo = 'pack' then 0 else it.tercios end, '') then
    raise exception 'Tu mochila está llena: vende, cocina o abre un pack para hacer espacio'; end if;
  insert into public.drp_compras (employee_id, fecha, fila, slot, ref, puntos) values (p_emp, f, p_fila, p_slot, v.ref, v.precio) returning id into cid;
  insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, -v.precio, 'drop_compra', cid);
  c := public.drp_dar(p_emp, v.ref, '', 'tienda', null, jsonb_build_object('compra', cid));
  update public.drp_cartas set visto = true, avisado = true where id = (c ->> 'id')::bigint;
  return jsonb_build_object('carta', c, 'puntos', public.mis_saldo(p_emp));
end $$;

-- Ampliar para siempre en la expendedora (Edgar, 9/12): la «Mochila más grande» (+4 espacios, hasta 3 veces), un espacio
-- más en el bolso (empieza con 1, hasta 3) o un nivel de la «Sartén de chef» (−10 % de quemar, hasta 3; solo el día que
-- sale en la máquina, 1 de cada 3, y un nivel por día). Cada vez cuesta más.
create or replace function public.drp_ampliar(p_emp bigint, p_pin text, p_tipo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare precio int; aid bigint; f date := public.mis_hoy();
begin
  perform public.pos_auth(p_emp, p_pin);
  if not public.mis_juega(p_emp) then raise exception 'La expendedora es para las meseras y cajeras'; end if;
  perform public.drp_libre(p_emp);
  if coalesce(p_tipo, '') not in ('mochila', 'bolso', 'cocina') then raise exception 'Eso no se amplía'; end if;
  perform pg_advisory_xact_lock(hashtext('puntos'), p_emp::int);
  precio := public.drp_precio_ampliar(p_emp, p_tipo);
  if precio is null then
    raise exception '%', case p_tipo when 'mochila' then 'Tu mochila ya está al máximo' when 'cocina' then 'Tu Sartén de chef ya está al máximo'
                             else 'Tu bolso ya tiene todos sus espacios' end; end if;
  if p_tipo = 'cocina' then
    if not public.drp_cocina_sale(f) then
      raise exception 'La Sartén de chef no está hoy en la máquina: sale 1 de cada % días', greatest(coalesce((public.drp_cocina_aj() ->> 'cada_dias')::int, 3), 1); end if;
    if public.drp_cocina_hoy(p_emp, f) then raise exception 'Hoy ya subiste tu Sartén de chef: el próximo nivel, la próxima vez que salga'; end if;
  end if;
  if public.mis_saldo(p_emp) < precio then raise exception 'Te faltan % puntos', precio - public.mis_saldo(p_emp); end if;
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

-- Sacar un objeto del bolso o volver a ponerlo (fuera del servicio). Afuera no hace efecto, pero sigue contando sus días.
create or replace function public.drp_bolso_mover(p_emp bigint, p_pin text, p_compra bigint, p_dentro boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare f date := public.mis_hoy(); c public.com_compras; niv int;
begin
  perform public.pos_auth(p_emp, p_pin);
  if not public.mis_juega(p_emp) then raise exception 'El bolso es para las meseras y cajeras'; end if;
  perform public.drp_libre(p_emp);
  perform pg_advisory_xact_lock(hashtext('comodines'), p_emp::int);
  select * into c from public.com_compras where id = p_compra and employee_id = p_emp for update;
  if c.id is null or c.usado or c.hasta < f then raise exception 'Ese objeto ya se acabó'; end if;
  if not public.com_movible(c.efecto) then raise exception 'Ese objeto no se saca del bolso'; end if;
  niv := public.mis_nivel(p_emp, f);
  if coalesce(p_dentro, true) and c.fuera then
    if public.com_ocupados(p_emp, f) >= public.com_espacios_de(p_emp) then raise exception 'Tu bolso está lleno: saca otro objeto primero'; end if;
    update public.com_compras set fuera = false where id = c.id;
  elsif not coalesce(p_dentro, true) and not c.fuera then
    update public.com_compras set fuera = true where id = c.id;
  end if;
  return jsonb_build_object('id', c.id, 'fuera', not coalesce(p_dentro, true), 'ocupados', public.com_ocupados(p_emp, f), 'espacios', public.com_espacios_de(p_emp));
end $$;

-- La lista de una mesa (al tocar «Drops» en la mesa): su zona, las tiradas que lleva, la suerte y lo que puede soltar.
-- Sin comanda: la lista de una zona. Las de Tokio y Feria, para llevar y delivery comparten la lista «tokio».
create or replace function public.drp_lista(p_emp bigint, p_pin text, p_order bigint default null, p_zona text default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare a jsonb := public.drp_ajustes(); d jsonb := a -> 'dist'; o public.pos_orders; z text := p_zona; f date := public.mis_hoy();
  monto numeric; n int; completa boolean; quien bigint := p_emp; s numeric; p numeric; b jsonb; pk numeric; t numeric;
begin
  perform public.pos_auth(p_emp, p_pin);
  if p_order is not null then
    select * into o from public.pos_orders where id = p_order;
    if o.id is null then raise exception 'Esa comanda no existe'; end if;
    z := public.drp_zona_orden(o.id);
    quien := coalesce(o.opened_by, p_emp);
    -- lo que lleva hasta ahora, con el descuento (como se cuenta al cobrar)
    select greatest(coalesce(sum(i.qty * i.unit_price), 0) - coalesce(o.discount, 0), 0) into monto
    from public.pos_items i where i.order_id = o.id and i.status <> 'anulado' and i.unit_price > 0;
    completa := public.drp_completa(o.id);
    n := case when monto < (a ->> 'minimo')::numeric then 0
              else least((a ->> 'max_monto')::int, 1 + floor((monto - (a ->> 'minimo')::numeric) / (a ->> 'cada')::numeric)::int)
                   + case when completa then 1 else 0 end end;
  end if;
  b := public.drp_bolso(quien, f);
  s := 1 + coalesce((b ->> 'suerte')::numeric, 0);
  p := public.drp_prob(s);
  pk := (d ->> 'pack')::numeric * case when coalesce((b ->> 'trebol')::boolean, false) then 20.0 / 15.0 else 1 end;
  t := (d ->> 'comun')::numeric + (d ->> 'poco')::numeric + pk + (d ->> 'pagina')::numeric + (d ->> 'raro')::numeric + (d ->> 'leg')::numeric;
  return jsonb_build_object('zona', z, 'monto', monto, 'tiradas', n, 'completa', completa, 'suerte', s, 'prob', p,
    'minimo', a -> 'minimo', 'cada', a -> 'cada', 'max_monto', a -> 'max_monto', 'activo', coalesce((a ->> 'activo')::boolean, false),
    -- por tirada: lo que sale de cada clase (cada ingrediente de su clase sale por igual)
    'por_tirada', jsonb_build_object('comun', round(p * (d ->> 'comun')::numeric / t, 5), 'poco', round(p * (d ->> 'poco')::numeric / t, 5),
                   'pack', round(p * pk / t, 5), 'pagina', round(p * (d ->> 'pagina')::numeric / t, 5),
                   'raro', round(p * (d ->> 'raro')::numeric / t, 5), 'leg', round(p * (d ->> 'leg')::numeric / t, 5)),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'nombre', i.nombre, 'rareza', i.rareza, 'icono', i.icono, 'zona', i.zona)
                        order by i.zona, public.drp_rango(i.rareza), i.orden)
                      from public.drp_items i where i.tipo = 'ingrediente' and i.activo and (z is null or i.zona = any (public.drp_zonas(z)))), '[]'::jsonb),
    'zonas', to_jsonb(case when z is null then array['tokio', 'feria', 'edo'] else public.drp_zonas(z) end));
end $$;

-- ============================================================================ Gestión › Misiones › Drops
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
         'tiradas', (select coalesce(sum(t.n), 0) from public.drp_tiradas t where t.employee_id = e.id and t.fecha >= d0),
         'drops', (select count(*) from public.drp_cartas c where c.employee_id = e.id and c.origen in ('mesa', 'cinco', 'cofre') and c.at >= t0),
         'raros', (select count(*) from public.drp_cartas c join public.drp_items i on i.id = c.item_id
                   where c.employee_id = e.id and c.at >= t0 and i.rareza = 'raro' and i.tipo = 'ingrediente'),
         'legendarios', (select count(*) from public.drp_cartas c join public.drp_items i on i.id = c.item_id
                         where c.employee_id = e.id and c.at >= t0 and i.rareza = 'leg' and i.tipo = 'ingrediente'),
         'packs', (select count(*) from public.drp_cartas c join public.drp_items i on i.id = c.item_id
                   where c.employee_id = e.id and c.at >= t0 and i.tipo = 'pack'),
         'cocinadas', (select count(*) from public.drp_cartas c where c.employee_id = e.id and c.origen = 'cocina' and c.estado <> 'quemada' and c.at >= t0),
         'quemadas', (select count(*) from public.drp_cartas c where c.employee_id = e.id and c.origen = 'cocina' and c.estado = 'quemada' and c.at >= t0),
         'vendido', (select coalesce(sum(v.puntos), 0) from public.drp_ventas v where v.employee_id = e.id and v.at >= t0),
         'gastado', (select coalesce(sum(x.puntos), 0) from public.drp_compras x where x.employee_id = e.id and x.fecha >= d0),
         'semana', public.drp_semana(e.id, f),
         'mochila', (select count(*) from public.drp_cartas c where c.employee_id = e.id and c.estado = 'mochila'),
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
create or replace function public.drp_precios() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'vende', coalesce((select jsonb_object_agg(x.rareza, x.t) from (select rareza, max(tercios) t from public.drp_items where tipo = 'ingrediente' group by rareza) x), '{}'::jsonb),
    'cuesta', coalesce((select jsonb_object_agg(x.rareza, x.p) from (select rareza, max(precio) p from public.drp_items where tipo = 'ingrediente' group by rareza) x), '{}'::jsonb),
    'packs', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre, 'precio', precio) order by orden) from public.drp_items where tipo = 'pack'), '[]'::jsonb))
$$;

-- Guardar los precios: {"vende": {"comun": 1, ...} (tercios), "cuesta": {"comun": 1, ...} (puntos), "packs": [{"id": "pack-tokio", "precio": 7}, ...]}.
-- Solo cambia lo que viene; todo junto o nada.
create or replace function public.gestion_drops_precios(p_precios jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r text; v jsonb; x jsonb; n numeric;
  nom jsonb := '{"comun": "común", "poco": "poco común", "raro": "raro", "leg": "legendario"}';
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  if jsonb_typeof(coalesce(p_precios, '{}'::jsonb)) <> 'object' then raise exception 'Revisa los precios'; end if;
  foreach r in array array['comun', 'poco', 'raro', 'leg'] loop
    v := p_precios -> 'vende' -> r;
    if v is not null then
      n := case when jsonb_typeof(v) = 'number' then (v #>> '{}')::numeric end;
      if n is null or n <> trunc(n) or n < 0 or n > 300 then
        raise exception 'Revisa lo que vale al venderlo (%): de 0 a 100 puntos, en tercios', nom ->> r; end if;
      update public.drp_items set tercios = n::int where tipo = 'ingrediente' and rareza = r;
    end if;
    v := p_precios -> 'cuesta' -> r;
    if v is not null then
      n := case when jsonb_typeof(v) = 'number' then (v #>> '{}')::numeric end;
      if n is null or n <> trunc(n) or n < 1 or n > 1000 then
        raise exception 'Revisa lo que cuesta en la expendedora (%): un número entero de 1 a 1000 puntos', nom ->> r; end if;
      update public.drp_items set precio = n::int where tipo = 'ingrediente' and rareza = r;
    end if;
  end loop;
  for x in select * from jsonb_array_elements(case when jsonb_typeof(p_precios -> 'packs') = 'array' then p_precios -> 'packs' else '[]'::jsonb end) loop
    n := case when jsonb_typeof(x -> 'precio') = 'number' then (x ->> 'precio')::numeric end;
    if n is null or n <> trunc(n) or n < 1 or n > 1000 then raise exception 'Revisa el precio de los packs: un número entero de 1 a 1000 puntos'; end if;
    if not exists (select 1 from public.drp_items where id = x ->> 'id' and tipo = 'pack') then raise exception 'Ese pack no existe'; end if;
    update public.drp_items set precio = n::int where id = x ->> 'id' and tipo = 'pack';
  end loop;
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
                                 ('dias_cinco', 0, 30)) q(k, lo, hi) loop
    if jsonb_typeof(v -> x.k) <> 'number' or (v ->> x.k)::numeric < x.lo or (v ->> x.k)::numeric > x.hi then
      raise exception 'Revisa los ajustes: «%» va como un número de % a %', x.k, x.lo, x.hi; end if;
  end loop;
  if jsonb_typeof(v -> 'dist') <> 'object' or (select count(*) from jsonb_each(v -> 'dist') e
                                               where e.key in ('comun', 'poco', 'pack', 'pagina', 'raro', 'leg') and jsonb_typeof(e.value) = 'number'
                                                 and (e.value #>> '{}')::numeric >= 0) <> 6 then
    raise exception 'Revisa los ajustes: «dist» lleva comun, poco, pack, pagina, raro y leg, cada uno un número'; end if;
  select sum((v -> 'dist' ->> k)::numeric) into suma from unnest(array['comun', 'poco', 'pack', 'pagina', 'raro', 'leg']) k;
  if abs(suma - 1) > 0.001 then raise exception 'Revisa los ajustes: lo de «dist» tiene que sumar 1 (ahora suma %)', round(suma, 4); end if;
  if jsonb_typeof(v -> 'pack_mesa') <> 'object' or (select count(*) from jsonb_each(v -> 'pack_mesa') e
                                                    where e.key in ('zona', 'chef', 'brillante', 'legendario') and jsonb_typeof(e.value) = 'number'
                                                      and (e.value #>> '{}')::numeric >= 0) <> 4
     or (select sum((e.value #>> '{}')::numeric) from jsonb_each(v -> 'pack_mesa') e) <= 0 then
    raise exception 'Revisa los ajustes: «pack_mesa» lleva zona, chef, brillante y legendario, cada uno un número'; end if;
  v := v - array(select k from jsonb_object_keys(v) k where not (base ? k));
  insert into public.pos_kv (key, value) values ('drops', v)
  on conflict (key) do update set value = excluded.value, updated_at = now();
  return public.drp_ajustes();
end $$;

-- ---------------------------------------------------------------- Permisos
-- Las internas no se llaman desde afuera; las de la tablet y Gestión, solo con sesión (adentro verifican el PIN o Gestión)
revoke execute on function public.drp_ajustes(), public.drp_monto_orden(bigint), public.drp_completa(bigint), public.drp_zona_orden(bigint),
  public.drp_bolso(bigint, date), public.drp_prob(numeric),
  public.drp_ingrediente(bigint, text, text, boolean), public.drp_acabado(), public.drp_pagina(bigint), public.drp_pack(text),
  public.drp_dar(bigint, text, text, text, bigint, jsonb), public.drp_tirar(bigint, text, int, numeric, text, bigint, date, jsonb),
  public.drp_mesa_cobrada(bigint), public.drp_tras_cobro(), public.drp_tras_opinion(), public.drp_tras_logro(), public.drp_tras_anular(),
  public.drp_rango(text), public.drp_zonas(text), public.drp_zona_azar(), public.drp_rareza_azar(), public.drp_valor_plato(int, boolean), public.drp_semana(bigint, date),
  public.drp_libre(bigint), public.drp_puede(bigint), public.drp_mochila(bigint), public.drp_vitrina(date), public.drp_tablet(bigint),
  public.drp_precios(), public.drp_espacios(bigint, int), public.drp_pilas(bigint), public.drp_cabe(bigint, text, text, int, text),
  public.drp_revisar_espacio(bigint, int, text), public.drp_precio_ampliar(bigint, text),
  public.drp_cocina_aj(), public.drp_cocina_sale(date), public.drp_cocina_nivel(bigint), public.drp_quema(bigint, date), public.drp_cocina_hoy(bigint, date)
  from anon, public, authenticated;
do $$
declare t text;
begin
  foreach t in array array['drp_items', 'drp_recetas', 'drp_cartas', 'drp_libro', 'drp_tiradas', 'drp_ventas', 'drp_compras'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
do $$
declare f text;
begin
  foreach f in array array['drp_estado(bigint, text)', 'drp_visto(bigint, text, bigint[], boolean)', 'drp_vender(bigint, text, bigint)',
                           'drp_activar(bigint, text, bigint)', 'drp_cocinar(bigint, text, text, bigint[])', 'drp_abrir(bigint, text, bigint)',
                           'drp_comprar(bigint, text, text, integer)', 'drp_marcar(bigint, text, text)', 'drp_bolso_mover(bigint, text, bigint, boolean)',
                           'drp_lista(bigint, text, bigint, text)', 'drp_ampliar(bigint, text, text)', 'gestion_drops(date)', 'gestion_drops_ajustes(jsonb)',
                           'gestion_drops_precios(jsonb)'] loop
    execute format('revoke execute on function public.%s from anon, public', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
