-- ============================================================================
-- Inventario, parte 2 (Ichiraku): compras con la foto de la factura, proveedores con RIF y lo que cada proveedor
-- llama a cada insumo.
--  · Edgar (2/12 y 6/12): en Gestión › Inventario › «Nueva compra» se sube la foto de la factura. La IA (función «factura»)
--    lee proveedor, fecha, productos, cantidades y precios, y deja la compra en borrador con cada línea emparejada con un
--    insumo. Edgar revisa y confirma: sube el stock, se actualiza el precio y la factura queda guardada con su foto.
--  · Si un precio sube (o baja) más del % de Ajustes (5 %), pide aprobarlo y dice qué platos pierden margen (propose_price y
--    decide_price de gestion.sql: el mismo camino que los precios que llegan de otro lado).
--  · Facturas en bolívares: pasan a Ref con la tasa del dólar BCV (la impresa en la factura o la de ese día, pos_rates.usd);
--    las de $ o € van 1 a 1. El costo de cada insumo lleva el IVA (el local no lo recupera). El IGTF va al gasto, no al costo.
--  · Las compras salen solo en el Excel del contador (gestion_contador): Ganancia sigue restando el costo por receta, así no
--    se cuenta dos veces. El IGTF sí es un gasto del local: queda en Gastos (variable) y cuenta en Ganancia.
--  · Cada línea confirmada enseña el nombre: la próxima factura del mismo proveedor ya sale emparejada (inv_alias).
-- Se ejecuta después de gestion.sql, pos.sql y facturas.sql. Se puede volver a ejecutar.
-- ============================================================================

-- ---------------------------------------------------------------- Proveedores: RIF
-- Se guarda sin guiones ni espacios (J123456789); Gestión lo muestra como J-12345678-9.
alter table public.suppliers add column if not exists rif text not null default '';
create or replace function public.inv_rif(p text) returns text
language sql immutable set search_path = public as $$
  select case when x ~ '^[VEJPG][0-9]{6,10}$' then x else '' end
  from (select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g')) x) s
$$;
create unique index if not exists suppliers_rif_uni on public.suppliers (rif) where rif <> '';

-- Texto para comparar nombres: minúsculas, sin acentos ni signos, espacios simples
create or replace function public.inv_norm(p text) returns text
language sql immutable set search_path = public as $$
  select trim(regexp_replace(translate(lower(coalesce(p, '')), 'áéíóúüñàèìòùâêîôû', 'aeiouunaeiouaeiou'), '[^a-z0-9]+', ' ', 'g'))
$$;

-- Tasa del dólar BCV (Bs por 1 $) de esa fecha: la última publicada hasta ese día, de los 10 días antes
create or replace function public.inv_tasa_usd(p_fecha date) returns numeric
language sql stable security definer set search_path = public as $$
  select r.usd from public.pos_rates r
  where r.usd is not null and r.rate_date <= coalesce(p_fecha, (now() at time zone 'America/Caracas')::date)
    and r.rate_date > coalesce(p_fecha, (now() at time zone 'America/Caracas')::date) - 10
  order by r.rate_date desc limit 1
$$;

-- ---------------------------------------------------------------- Tablas
-- Lo que cada proveedor llama a cada insumo. factor: cuántas unidades de compra del insumo (su buy_unit) trae cada unidad de
-- la factura (p. ej. «ENVASE BAMBU PAQ X 50» → 50 unidades; «HARINA 2,5 KG» → 2,5 kg). supplier_id null: sin proveedor.
create table if not exists public.inv_alias (
  id            bigint generated always as identity primary key,
  supplier_id   bigint references public.suppliers(id) on delete cascade,
  clave         text not null check (clave <> ''),
  texto         text not null default '',
  ingredient_id bigint not null references public.ingredients(id) on delete cascade,
  factor        numeric(12,4) not null check (factor > 0 and factor < 1e6),
  unidad        text not null default '',
  veces         int not null default 1,
  usado_at      timestamptz not null default now()
);
create unique index if not exists inv_alias_uni on public.inv_alias (coalesce(supplier_id, 0), clave);

create table if not exists public.inv_compras (
  id             bigint generated always as identity primary key,
  estado         text not null default 'borrador' check (estado in ('borrador', 'confirmada', 'anulada')),
  supplier_id    bigint references public.suppliers(id) on delete set null,
  proveedor      text not null default '',          -- como viene en la factura
  rif            text not null default '',
  numero         text not null default '',          -- nº de la factura
  fecha          date,
  moneda         text not null default 'Bs' check (moneda in ('Bs', 'USD', 'EUR')),
  tasa           numeric(14,4) check (tasa is null or (tasa > 0 and tasa < 1e9)),   -- Bs por 1 $ (solo facturas en Bs)
  tasa_fuente    text not null default '' check (tasa_fuente in ('', 'factura', 'bcv', 'manual')),
  subtotal       numeric(14,2),                     -- lo impreso en la factura, para comparar con la suma de las líneas
  descuento      numeric(14,2) not null default 0 check (descuento >= 0),
  iva            numeric(14,2),
  igtf           numeric(14,2) not null default 0 check (igtf >= 0),
  total          numeric(14,2),
  total_ref      numeric(12,2),                     -- lo que costó en Ref, con IVA y sin IGTF (al confirmar)
  igtf_ref       numeric(12,2) not null default 0,
  foto           text unique,                       -- en el bucket «facturas» (AAAA-MM/32 hex.jpg)
  leida          jsonb not null default '{}'::jsonb, -- lo que leyó la IA, tal cual
  notas          text not null default '',
  expense_id     bigint references public.expenses(id) on delete set null,   -- el IGTF, como gasto
  creada_por     text not null default '',
  created_at     timestamptz not null default now(),
  confirmada_at  timestamptz,
  confirmada_por text not null default '',
  anulada_at     timestamptz,
  anulada_por    text not null default ''
);
create index if not exists inv_compras_fecha_idx on public.inv_compras (fecha desc, id desc);
-- La misma factura del mismo proveedor no se carga dos veces
create unique index if not exists inv_compras_factura_uni on public.inv_compras (supplier_id, lower(numero))
  where estado = 'confirmada' and numero <> '' and supplier_id is not null;

create table if not exists public.inv_compra_lineas (
  id              bigint generated always as identity primary key,
  compra_id       bigint not null references public.inv_compras(id) on delete cascade,
  pos             int not null default 0,
  texto           text not null default '',          -- como viene en la factura
  cantidad        numeric(12,3) not null check (cantidad > 0 and cantidad < 1e7),
  unidad          text not null default '',          -- unidad de la factura (CAJA, KG, UND…)
  precio          numeric(14,4) check (precio is null or (precio >= 0 and precio < 1e12)),   -- sin IVA, moneda de la factura
  iva_pct         numeric(5,2) not null default 0 check (iva_pct in (0, 8, 16)),
  total           numeric(14,2) not null check (total >= 0 and total < 1e12),            -- sin IVA, moneda de la factura
  ingredient_id   bigint references public.ingredients(id) on delete set null,
  factor          numeric(12,4) check (factor is null or (factor > 0 and factor < 1e6)),
  omitir          boolean not null default false,    -- no es inventario (flete, servicio…): cuenta en el total, no en el stock
  sugerido        jsonb not null default '{}'::jsonb, -- {"por": "alias" | "ia" | "nombre", "revisar": true…}
  -- al confirmar
  qty_stock       numeric(12,3),
  costo_ref       numeric(12,2),
  cambio_pct      numeric(8,2),
  price_update_id bigint references public.price_updates(id) on delete set null,
  movement_id     bigint references public.inventory_movements(id) on delete set null
);
create index if not exists inv_compra_lineas_compra_idx on public.inv_compra_lineas (compra_id, pos);

alter table public.inv_alias         enable row level security;
alter table public.inv_compras       enable row level security;
alter table public.inv_compra_lineas enable row level security;
do $$
declare t text;
begin
  foreach t in array array['inv_alias', 'inv_compras', 'inv_compra_lineas'] loop
    execute format('drop policy if exists "manage %1$s" on public.%1$I', t);
    execute format('create policy "manage %1$s" on public.%1$I for all to authenticated
                    using (public.can_manage()) with check (public.can_manage())', t);
  end loop;
end $$;
revoke all on public.inv_alias, public.inv_compras, public.inv_compra_lineas from anon;
-- TRUNCATE no respeta las políticas de fila (como en pos.sql): nadie desde la app lo necesita
revoke truncate, references, trigger on public.inv_alias, public.inv_compras, public.inv_compra_lineas from anon, authenticated;

-- ---------------------------------------------------------------- Emparejar una línea con un insumo
-- 1) lo que ese proveedor llamó así antes (alias), 2) lo que otro proveedor llamó así, 3) un insumo cuyo nombre aparece
-- completo en el texto (el más largo). Nunca una preparación.
create or replace function public.inv_sugerir(p_supplier bigint, p_texto text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare k text := public.inv_norm(p_texto); a record; i record;
begin
  if k = '' then return '{}'::jsonb; end if;
  select al.ingredient_id, al.factor, al.supplier_id is not distinct from p_supplier as mismo into a
  from public.inv_alias al join public.ingredients g on g.id = al.ingredient_id and not g.is_prep
  where al.clave = k
  order by (al.supplier_id is not distinct from p_supplier) desc, al.veces desc, al.usado_at desc limit 1;
  if found then
    return jsonb_build_object('ingredient_id', a.ingredient_id, 'factor', a.factor, 'por', case when a.mismo then 'alias' else 'alias_otro' end);
  end if;
  select g.id into i from public.ingredients g
  where not g.is_prep and public.inv_norm(g.name) <> ''
    and (' ' || k || ' ') like ('% ' || public.inv_norm(g.name) || ' %')
  order by length(public.inv_norm(g.name)) desc, g.id limit 1;
  if found then return jsonb_build_object('ingredient_id', i.id, 'por', 'nombre'); end if;
  return '{}'::jsonb;
end $$;

-- Factor por defecto cuando nadie lo sabe: 1 si la unidad de la factura es la misma del insumo; si es otra de la misma familia
-- (g ↔ kg, ml ↔ l), la conversión. Si no se sabe, 1 y la línea queda para revisar.
create or replace function public.inv_factor_unidad(p_unidad text, p_buy_unit text) returns numeric
language sql immutable set search_path = public as $$
  select case
    when u in ('kg', 'kgs', 'kilo', 'kilos', 'k') then case p_buy_unit when 'kg' then 1 when 'g' then 1000 end
    when u in ('g', 'gr', 'grs', 'gramo', 'gramos') then case p_buy_unit when 'kg' then 0.001 when 'g' then 1 end
    when u in ('l', 'lt', 'lts', 'litro', 'litros') then case p_buy_unit when 'l' then 1 when 'ml' then 1000 end
    when u in ('ml', 'mililitro', 'mililitros', 'cc') then case p_buy_unit when 'l' then 0.001 when 'ml' then 1 end
    when u in ('und', 'unid', 'unidad', 'unidades', 'u', 'un', 'pza', 'pzas', 'pieza', 'piezas') then case p_buy_unit when 'unidad' then 1 end
  end
  from (select public.inv_norm(p_unidad) u) s
$$;

-- ---------------------------------------------------------------- La IA dejó una compra en borrador
-- La llama la función «factura» (llave de servicio) con lo que leyó de la foto, o Gestión con p_leida = {} para cargar una
-- compra a mano. p_leida: {"proveedor", "rif", "numero", "fecha", "moneda", "tasa", "subtotal", "descuento", "iva", "igtf",
-- "total", "lineas": [{"texto", "cantidad", "unidad", "precio", "iva_pct", "total", "insumo_id", "factor"}]}.
-- Lo que no se entiende se deja en blanco para que Edgar lo complete; nada se mueve hasta confirmar.
create or replace function public.inv_compra_leida(p_foto text, p_leida jsonb, p_por text default '') returns bigint
language plpgsql security definer set search_path = public as $$
declare
  j jsonb := case when jsonb_typeof(p_leida) = 'object' then p_leida else '{}'::jsonb end;
  hoy date := (now() at time zone 'America/Caracas')::date;
  cid bigint; prev public.inv_compras; sup bigint; v_rif text; f date; mon text; v_tasa numeric; tf text := '';
  l jsonb; n int := 0; tx text; cant numeric; pre numeric; tot numeric; iva numeric; ing bigint; fac numeric; s jsonb; por text;
  g public.ingredients; rev boolean;
begin
  if not (coalesce(auth.jwt() ->> 'role', '') = 'service_role' or public.can_manage()) then raise exception 'Sin permiso'; end if;
  if p_foto is not null and not public.pos_factura_ok(p_foto) then raise exception 'La foto de la factura no es válida'; end if;
  if p_foto is not null then
    select * into prev from public.inv_compras where foto = p_foto for update;
    if prev.id is not null and prev.estado <> 'borrador' then
      raise exception 'Esa foto ya es de la compra #% (%)', prev.id, prev.estado;
    end if;
  end if;

  v_rif := public.inv_rif(j ->> 'rif');
  if v_rif <> '' then select id into sup from public.suppliers s where s.rif = v_rif; end if;
  if sup is null and coalesce(trim(j ->> 'proveedor'), '') <> '' then
    select id into sup from public.suppliers where public.inv_norm(name) = public.inv_norm(j ->> 'proveedor') order by id limit 1;
  end if;
  f := case when (j ->> 'fecha') ~ '^\d{4}-\d{2}-\d{2}$' then (j ->> 'fecha')::date end;
  if f is not null and (f > hoy + 2 or f < hoy - 400) then f := null; end if;
  mon := case
    when upper(coalesce(j ->> 'moneda', '')) in ('USD', '$', 'US$', 'DOLAR', 'DOLARES', 'DÓLARES') then 'USD'
    when upper(coalesce(j ->> 'moneda', '')) in ('EUR', '€', 'EURO', 'EUROS') then 'EUR' else 'Bs' end;
  if mon = 'Bs' then
    v_tasa := case when jsonb_typeof(j -> 'tasa') = 'number' and (j ->> 'tasa')::numeric > 0 and (j ->> 'tasa')::numeric < 1e9
                   then round((j ->> 'tasa')::numeric, 4) end;
    if v_tasa is not null then tf := 'factura';
    else v_tasa := public.inv_tasa_usd(coalesce(f, hoy)); if v_tasa is not null then tf := 'bcv'; end if; end if;
  end if;

  if prev.id is not null then
    cid := prev.id;
    delete from public.inv_compra_lineas where compra_id = cid;
    update public.inv_compras set supplier_id = sup, proveedor = left(coalesce(trim(j ->> 'proveedor'), ''), 120), rif = v_rif,
      numero = left(coalesce(trim(j ->> 'numero'), ''), 40), fecha = f, moneda = mon, tasa = v_tasa, tasa_fuente = tf,
      leida = j, creada_por = left(coalesce(nullif(p_por, ''), auth.jwt() ->> 'email', ''), 120) where id = cid;
  else
    insert into public.inv_compras (supplier_id, proveedor, rif, numero, fecha, moneda, tasa, tasa_fuente, foto, leida, creada_por)
    values (sup, left(coalesce(trim(j ->> 'proveedor'), ''), 120), v_rif, left(coalesce(trim(j ->> 'numero'), ''), 40), f, mon, v_tasa, tf,
            p_foto, j, left(coalesce(nullif(p_por, ''), auth.jwt() ->> 'email', ''), 120))
    returning id into cid;
  end if;
  update public.inv_compras set
    subtotal  = case when jsonb_typeof(j -> 'subtotal') = 'number' and (j ->> 'subtotal')::numeric between 0 and 1e11 then round((j ->> 'subtotal')::numeric, 2) end,
    descuento = case when jsonb_typeof(j -> 'descuento') = 'number' and (j ->> 'descuento')::numeric between 0 and 1e11 then round((j ->> 'descuento')::numeric, 2) else 0 end,
    iva       = case when jsonb_typeof(j -> 'iva') = 'number' and (j ->> 'iva')::numeric between 0 and 1e11 then round((j ->> 'iva')::numeric, 2) end,
    igtf      = case when jsonb_typeof(j -> 'igtf') = 'number' and (j ->> 'igtf')::numeric between 0 and 1e11 then round((j ->> 'igtf')::numeric, 2) else 0 end,
    total     = case when jsonb_typeof(j -> 'total') = 'number' and (j ->> 'total')::numeric between 0 and 1e11 then round((j ->> 'total')::numeric, 2) end
  where id = cid;

  for l in select x from jsonb_array_elements(case when jsonb_typeof(j -> 'lineas') = 'array' then j -> 'lineas' else '[]'::jsonb end) x limit 80 loop
    if jsonb_typeof(l) <> 'object' then continue; end if;
    tx := left(coalesce(trim(l ->> 'texto'), ''), 200);
    cant := case when jsonb_typeof(l -> 'cantidad') = 'number' then (l ->> 'cantidad')::numeric end;
    pre  := case when jsonb_typeof(l -> 'precio') = 'number' and (l ->> 'precio')::numeric between 0 and 1e11 then (l ->> 'precio')::numeric end;
    tot  := case when jsonb_typeof(l -> 'total') = 'number' and (l ->> 'total')::numeric between 0 and 1e11 then (l ->> 'total')::numeric end;
    if cant is null or cant <= 0 or cant >= 1e7 then continue; end if;
    tot := round(coalesce(tot, cant * pre, 0), 2);
    iva := case when jsonb_typeof(l -> 'iva_pct') = 'number' then (l ->> 'iva_pct')::numeric end;
    iva := case when iva is null or iva < 4 then 0 when iva < 12 then 8 else 16 end;
    -- El insumo: primero lo que ya se aprendió de este proveedor; si no, lo que dijo la IA; si no, por el nombre
    s := public.inv_sugerir(sup, tx);
    ing := null; fac := null; por := null; rev := false;
    if s ->> 'por' = 'alias' then
      ing := (s ->> 'ingredient_id')::bigint; fac := (s ->> 'factor')::numeric; por := 'alias';
    else
      if jsonb_typeof(l -> 'insumo_id') = 'number' then
        select * into g from public.ingredients where id = (l ->> 'insumo_id')::bigint and not is_prep;
        if g.id is not null then ing := g.id; por := 'ia';
          fac := case when jsonb_typeof(l -> 'factor') = 'number' and (l ->> 'factor')::numeric > 0 and (l ->> 'factor')::numeric < 1e6
                      then (l ->> 'factor')::numeric end;
        end if;
      end if;
      if ing is null and s ? 'ingredient_id' then ing := (s ->> 'ingredient_id')::bigint; por := s ->> 'por'; end if;
      if fac is null and ing is not null and s ->> 'por' = 'alias_otro' and (s ->> 'ingredient_id')::bigint = ing then fac := (s ->> 'factor')::numeric; end if;
      if fac is null and ing is not null then
        fac := public.inv_factor_unidad(l ->> 'unidad', (select buy_unit from public.ingredients where id = ing));
        if fac is null then fac := 1; rev := true; end if;
      end if;
    end if;
    n := n + 1;
    insert into public.inv_compra_lineas (compra_id, pos, texto, cantidad, unidad, precio, iva_pct, total, ingredient_id, factor, sugerido)
    values (cid, n, tx, round(cant, 3), left(coalesce(trim(l ->> 'unidad'), ''), 20), round(pre, 4), iva, tot, ing, round(fac, 4),
            jsonb_strip_nulls(jsonb_build_object('por', por, 'revisar', case when rev or ing is null then true end,
                                                 'ia', case when jsonb_typeof(l -> 'insumo_id') = 'number' then l -> 'insumo_id' end)));
  end loop;
  return cid;
end $$;

-- ---------------------------------------------------------------- Ver una compra (Gestión)
create or replace function public.inv_compra_ver(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c public.inv_compras; r jsonb;
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  select * into c from public.inv_compras where id = p_id;
  if c.id is null then raise exception 'Esa compra no existe'; end if;
  select to_jsonb(c) - 'leida' || jsonb_build_object(
    'proveedor_ficha', (select jsonb_build_object('id', s.id, 'nombre', s.name, 'rif', s.rif) from public.suppliers s where s.id = c.supplier_id),
    'tasa_bcv', public.inv_tasa_usd(coalesce(c.fecha, (now() at time zone 'America/Caracas')::date)),
    'dudas', c.leida -> 'dudas',
    'lineas', coalesce((select jsonb_agg(to_jsonb(l) || jsonb_build_object('insumo', case when g.id is not null then jsonb_build_object(
        'id', g.id, 'nombre', g.name, 'unidad', g.buy_unit, 'paquete', g.buy_qty, 'precio', g.buy_price,
        'costo_unidad', case when g.buy_qty > 0 then round(g.buy_price / g.buy_qty, 4) end, 'stock', g.stock_qty) end)
      order by l.pos, l.id)
      from public.inv_compra_lineas l left join public.ingredients g on g.id = l.ingredient_id where l.compra_id = c.id), '[]'::jsonb))
  into r;
  return r;
end $$;

-- ---------------------------------------------------------------- Qué platos pierden margen con un precio nuevo
-- Ensayo: pone el precio nuevo, mira el costo de cada plato que lo lleva (también dentro de una preparación) y lo deshace.
create or replace function public.inv_platos_precio(p_ing bigint, p_buy_price numeric) returns jsonb
language plpgsql security definer set search_path = public as $$
declare antes jsonb; res jsonb := '[]'::jsonb; ivaf numeric;
begin
  select 1 + coalesce(iva_pct, 16) / 100 into ivaf from public.gestion_settings where id = 1;
  ivaf := coalesce(ivaf, 1.16);
  with recursive usa(ing) as (
    select p_ing
    union
    select pi.prep_id from public.prep_items pi join usa on pi.ingredient_id = usa.ing
  )
  select coalesce(jsonb_agg(jsonb_build_object('dish_id', x.dish_id, 'variant', x.variant, 'precio', x.precio, 'antes', x.antes)), '[]'::jsonb) into antes
  from (select distinct on (r.dish_id, r.variant) r.dish_id, r.variant,
          coalesce((select (e ->> 'price')::numeric from jsonb_array_elements(case when jsonb_typeof(d.variants) = 'array' then d.variants else '[]'::jsonb end) e
                    where e ->> 'label' = r.variant and jsonb_typeof(e -> 'price') = 'number' limit 1), d.price) precio,
          public.kpi_costo_unidad(r.dish_id, r.variant) antes
        from public.recipe_items r join public.dishes d on d.id = r.dish_id
        where r.ingredient_id in (select ing from usa)) x;
  if jsonb_array_length(antes) = 0 then return res; end if;
  begin
    perform set_config('app.price_source', 'ensayo', true);
    update public.ingredients set buy_price = p_buy_price where id = p_ing;
    select coalesce(jsonb_agg(x order by (x ->> 'margen_antes')::numeric - (x ->> 'margen_despues')::numeric desc nulls last, x ->> 'plato'), '[]'::jsonb) into res
    from (select jsonb_build_object('dish_id', t.dish_id, 'plato', d.name, 'tamano', t.variant, 'precio', t.precio,
                   'costo_antes', round(t.antes, 2), 'costo_despues', round(c.despues, 2),
                   'margen_antes', case when t.precio > 0 then round((t.precio / ivaf - t.antes) / (t.precio / ivaf) * 100, 1) end,
                   'margen_despues', case when t.precio > 0 then round((t.precio / ivaf - c.despues) / (t.precio / ivaf) * 100, 1) end) x
          from jsonb_to_recordset(antes) t(dish_id bigint, variant text, precio numeric, antes numeric) join public.dishes d on d.id = t.dish_id
          cross join lateral (select public.kpi_costo_unidad(t.dish_id, t.variant) despues) c
          where t.antes is not null and c.despues is not null and round(c.despues, 2) <> round(t.antes, 2)) q;
    raise exception 'inv_ensayo';
  exception when raise_exception then
    if sqlerrm <> 'inv_ensayo' then raise; end if;
  end;
  return res;
end $$;

-- ---------------------------------------------------------------- Confirmar una compra
-- p_datos: lo que Edgar revisó en Gestión (si es null, lo guardado): {"supplier_id" | "proveedor" + "rif", "numero", "fecha",
-- "moneda", "tasa", "tasa_fuente", "descuento", "igtf", "subtotal", "iva", "total", "notas", "lineas": [{"texto", "cantidad",
-- "unidad", "precio", "iva_pct", "total", "ingredient_id", "factor", "omitir", "aprobar"}]}.
-- p_probar = true: no guarda nada; devuelve lo que pasaría (costos, precios nuevos, qué precios piden aprobación y qué platos
-- pierden margen, y los avisos). p_probar = false: guarda y aplica. «aprobar» en una línea aprueba de una vez su precio nuevo
-- aunque pase del % de Ajustes.
create or replace function public.inv_compra_confirmar(p_id bigint, p_datos jsonb default null, p_probar boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c public.inv_compras; d jsonb; hoy date := (now() at time zone 'America/Caracas')::date;
  sup bigint; sup_nombre text; v_rif text; nuevo_sup boolean := false; num text; f date; mon text; v_tasa numeric; tf text;
  desc_ numeric; v_igtf numeric; div numeric; s_imp numeric; i_imp numeric; t_imp numeric; lim numeric; quien text := coalesce(auth.jwt() ->> 'email', '');
  l jsonb; ls jsonb := '[]'::jsonb; avisos jsonb := '[]'::jsonb; out_l jsonb := '[]'::jsonb;
  subt numeric := 0; iva_t numeric := 0; tot_ref numeric := 0; n int := 0; dup record;
  g public.ingredients; cant numeric; tot numeric; ivp numeric; fac numeric; base numeric; cref numeric; qs numeric;
  cu_old numeric; cu_new numeric; pkg numeric; chg numeric; pide boolean; platos jsonb; omit boolean; aprobar boolean;
  r jsonb; m jsonb; pu bigint; lid bigint; exp_id bigint; aplicados int := 0; pendientes int := 0; aprobados int := 0;
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  select * into c from public.inv_compras where id = p_id for update;
  if c.id is null then raise exception 'Esa compra no existe'; end if;
  if c.estado <> 'borrador' then raise exception 'Esa compra ya está %', c.estado; end if;
  d := case when jsonb_typeof(p_datos) = 'object' then p_datos else '{}'::jsonb end;

  -- Proveedor
  sup := case when jsonb_typeof(d -> 'supplier_id') = 'number' then (d ->> 'supplier_id')::bigint
              when d ? 'supplier_id' then null else c.supplier_id end;
  v_rif := public.inv_rif(coalesce(d ->> 'rif', c.rif));
  sup_nombre := left(trim(coalesce(d ->> 'proveedor', c.proveedor)), 120);
  if sup is not null then
    select name into sup_nombre from public.suppliers where id = sup;
    if not found then raise exception 'Ese proveedor no existe'; end if;
  else
    -- (un select sin filas deja en null lo que recibe: por eso primero el id y después el nombre)
    if v_rif <> '' then select s.id into sup from public.suppliers s where s.rif = v_rif; end if;
    if sup is not null then select name into sup_nombre from public.suppliers where id = sup; end if;
    if sup is null and sup_nombre <> '' then
      select id into sup from public.suppliers where public.inv_norm(name) = public.inv_norm(sup_nombre) order by id limit 1;
    end if;
    if sup is null then
      if coalesce(sup_nombre, '') = '' then raise exception 'Falta el proveedor'; end if;
      nuevo_sup := true;
    end if;
  end if;

  num := left(trim(coalesce(d ->> 'numero', c.numero)), 40);
  f := case when (d ->> 'fecha') ~ '^\d{4}-\d{2}-\d{2}$' then (d ->> 'fecha')::date when d ? 'fecha' then null else c.fecha end;
  if f is null then raise exception 'Falta la fecha de la factura'; end if;
  if f > hoy + 2 or f < hoy - 400 then raise exception 'La fecha % no parece de esta factura', to_char(f, 'DD/MM/YYYY'); end if;
  mon := coalesce(d ->> 'moneda', c.moneda);
  if mon not in ('Bs', 'USD', 'EUR') then raise exception 'Moneda no válida: %', mon; end if;
  if mon = 'Bs' then
    v_tasa := case when jsonb_typeof(d -> 'tasa') = 'number' then (d ->> 'tasa')::numeric when d ? 'tasa' then null else c.tasa end;
    tf := coalesce(nullif(d ->> 'tasa_fuente', ''), nullif(c.tasa_fuente, ''), 'manual');
    if v_tasa is null then v_tasa := public.inv_tasa_usd(f); tf := 'bcv'; end if;
    if v_tasa is null or v_tasa <= 0 or v_tasa >= 1e9 then raise exception 'Falta la tasa del dólar BCV de la factura'; end if;
    v_tasa := round(v_tasa, 4);
    if tf not in ('factura', 'bcv', 'manual') then tf := 'manual'; end if;
    div := v_tasa;
  else
    v_tasa := null; tf := ''; div := 1;
  end if;
  desc_ := round(coalesce(case when jsonb_typeof(d -> 'descuento') = 'number' then (d ->> 'descuento')::numeric end, c.descuento, 0), 2);
  v_igtf := round(coalesce(case when jsonb_typeof(d -> 'igtf') = 'number' then (d ->> 'igtf')::numeric end, c.igtf, 0), 2);
  if desc_ < 0 or v_igtf < 0 or desc_ >= 1e11 or v_igtf >= 1e11 then raise exception 'Descuento o IGTF no válidos'; end if;
  -- Lo impreso en la factura (para avisar si algo no cuadra)
  s_imp := case when jsonb_typeof(d -> 'subtotal') = 'number' then round((d ->> 'subtotal')::numeric, 2) when d ? 'subtotal' then null else c.subtotal end;
  i_imp := case when jsonb_typeof(d -> 'iva') = 'number' then round((d ->> 'iva')::numeric, 2) when d ? 'iva' then null else c.iva end;
  t_imp := case when jsonb_typeof(d -> 'total') = 'number' then round((d ->> 'total')::numeric, 2) when d ? 'total' then null else c.total end;
  select coalesce(auto_apply_pct, 5) into lim from public.gestion_settings where id = 1;
  lim := coalesce(lim, 5);

  -- Líneas: las de p_datos o las guardadas
  if jsonb_typeof(d -> 'lineas') = 'array' then ls := d -> 'lineas';
  else
    select coalesce(jsonb_agg(jsonb_build_object('texto', texto, 'cantidad', cantidad, 'unidad', unidad, 'precio', precio, 'iva_pct', iva_pct,
             'total', total, 'ingredient_id', ingredient_id, 'factor', factor, 'omitir', omitir) order by pos, id), '[]'::jsonb)
      into ls from public.inv_compra_lineas where compra_id = c.id;
  end if;
  if jsonb_array_length(ls) = 0 then raise exception 'La compra no tiene líneas'; end if;
  if jsonb_array_length(ls) > 80 then raise exception 'Demasiadas líneas (máximo 80)'; end if;
  for l in select x from jsonb_array_elements(ls) x loop
    tot := case when jsonb_typeof(l -> 'total') = 'number' then (l ->> 'total')::numeric end;
    if tot is null or tot < 0 or tot >= 1e11 then raise exception 'Falta el total de la línea «%»', coalesce(l ->> 'texto', ''); end if;
    subt := subt + round(tot, 2);
  end loop;
  if desc_ > subt then raise exception 'El descuento es mayor que la suma de las líneas'; end if;

  -- Si se va a aplicar: primero la cabecera y el proveedor
  if not p_probar then
    if nuevo_sup then
      insert into public.suppliers (name, rif) values (sup_nombre, v_rif) returning id into sup;
    elsif v_rif <> '' then
      update public.suppliers s set rif = v_rif where s.id = sup and s.rif = ''
        and not exists (select 1 from public.suppliers s2 where s2.rif = v_rif);
    end if;
  end if;
  if sup is not null and num <> '' then
    select id, fecha into dup from public.inv_compras
    where supplier_id = sup and lower(numero) = lower(num) and estado = 'confirmada' and id <> c.id limit 1;
    if found then raise exception 'La factura % de % ya se cargó (compra #% del %)', num, sup_nombre, dup.id, to_char(dup.fecha, 'DD/MM'); end if;
  end if;
  if not p_probar then delete from public.inv_compra_lineas where compra_id = c.id; end if;

  for l in select x from jsonb_array_elements(ls) x loop
    n := n + 1;
    cant := case when jsonb_typeof(l -> 'cantidad') = 'number' then (l ->> 'cantidad')::numeric end;
    tot := round((l ->> 'total')::numeric, 2);
    ivp := case when jsonb_typeof(l -> 'iva_pct') = 'number' then (l ->> 'iva_pct')::numeric else 0 end;
    if ivp not in (0, 8, 16) then raise exception 'El IVA de la línea «%» debe ser 0, 8 o 16 %%', coalesce(l ->> 'texto', ''); end if;
    if cant is null or cant <= 0 or cant >= 1e7 then raise exception 'La cantidad de la línea «%» no es válida', coalesce(l ->> 'texto', ''); end if;
    omit := coalesce((l ->> 'omitir')::boolean, false);
    aprobar := coalesce((l ->> 'aprobar')::boolean, false);
    -- Lo que costó de verdad: su parte del descuento, más su IVA, en Ref
    base := tot - case when subt > 0 then desc_ * tot / subt else 0 end;
    iva_t := iva_t + base * ivp / 100;
    cref := round((base * (1 + ivp / 100)) / div, 2);
    tot_ref := tot_ref + cref;
    g := null; fac := null; qs := null; cu_old := null; cu_new := null; pkg := null; chg := null; pide := false; platos := null;
    if not omit then
      select * into g from public.ingredients where id = case when jsonb_typeof(l -> 'ingredient_id') = 'number' then (l ->> 'ingredient_id')::bigint end;
      if g.id is null then raise exception 'La línea «%» no tiene insumo: elige uno o márcala «no es inventario»', coalesce(l ->> 'texto', ''); end if;
      if g.is_prep then raise exception '«%» es una preparación: no se compra', g.name; end if;
      fac := case when jsonb_typeof(l -> 'factor') = 'number' then (l ->> 'factor')::numeric end;
      if fac is null or fac <= 0 or fac >= 1e6 then raise exception 'Falta cuántos % trae cada unidad de «%»', g.buy_unit, coalesce(l ->> 'texto', ''); end if;
      qs := round(cant * fac, 3);
      if qs <= 0 then raise exception 'La cantidad de «%» queda en 0', coalesce(l ->> 'texto', ''); end if;
      cu_old := case when g.buy_price > 0 and g.buy_qty > 0 then g.buy_price / g.buy_qty end;
      cu_new := cref / qs;
      pkg := round(cu_new * g.buy_qty, 2);
      if pkg <= 0 and cref > 0 then
        avisos := avisos || jsonb_build_array(format('«%s»: el precio por %s %s queda en 0,00; revisa el paquete en Insumos', g.name, trim_scale(g.buy_qty), g.buy_unit));
      end if;
      chg := case when cu_old > 0 then round((cu_new - cu_old) / cu_old * 100, 2) end;
      pide := chg is not null and abs(chg) > lim and pkg > 0;
      if pide and p_probar then platos := public.inv_platos_precio(g.id, pkg); end if;
    end if;

    if not p_probar then
      pu := null; m := null;
      if not omit then
        if pkg > 0 then
          r := public.propose_price(g.id::text, pkg, g.buy_qty, g.buy_unit, sup::text, 'factura',
                                    format('Compra #%s · %s · %s', c.id, sup_nombre, coalesce(l ->> 'texto', '')));
          pu := (r ->> 'id')::bigint;
          if r ->> 'status' = 'pending' and aprobar then
            perform public.decide_price(pu, true); aprobados := aprobados + 1;
          elsif r ->> 'status' = 'pending' then pendientes := pendientes + 1;
          else aplicados := aplicados + 1; end if;
        end if;
        m := public.inv_move(g.id::text, 'compra', qs, g.buy_unit,
                             left(format('Compra · %s%s', sup_nombre, case when num <> '' then ' · factura ' || num else '' end), 200), null, 'compra:' || c.id);
        update public.inventory_movements set cost = cref where id = (m ->> 'id')::bigint;
        -- Aprende cómo llama este proveedor a este insumo
        if public.inv_norm(l ->> 'texto') <> '' then
          insert into public.inv_alias (supplier_id, clave, texto, ingredient_id, factor, unidad)
          values (sup, public.inv_norm(l ->> 'texto'), left(coalesce(l ->> 'texto', ''), 200), g.id, round(fac, 4), left(coalesce(l ->> 'unidad', ''), 20))
          on conflict (coalesce(supplier_id, 0), clave) do update
            set ingredient_id = excluded.ingredient_id, factor = excluded.factor, unidad = excluded.unidad, texto = excluded.texto,
                veces = inv_alias.veces + 1, usado_at = now();
        end if;
      end if;
      insert into public.inv_compra_lineas (compra_id, pos, texto, cantidad, unidad, precio, iva_pct, total, ingredient_id, factor, omitir,
                                            qty_stock, costo_ref, cambio_pct, price_update_id, movement_id)
      values (c.id, n, left(coalesce(l ->> 'texto', ''), 200), round(cant, 3), left(coalesce(l ->> 'unidad', ''), 20),
              case when jsonb_typeof(l -> 'precio') = 'number' then round((l ->> 'precio')::numeric, 4) end, ivp, tot,
              g.id, round(fac, 4), omit, qs, cref, chg, pu, (m ->> 'id')::bigint);
    end if;

    out_l := out_l || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'n', n, 'texto', l ->> 'texto', 'omitir', omit, 'ingredient_id', g.id, 'insumo', g.name, 'unidad', g.buy_unit,
      'qty_stock', qs, 'costo_ref', cref, 'paquete', g.buy_qty, 'precio_antes', g.buy_price, 'precio_nuevo', pkg,
      'cambio_pct', chg, 'pide_aprobacion', pide, 'platos', platos,
      'stock_despues', case when g.id is not null then g.stock_qty + qs end)));
  end loop;

  -- Avisos: lo que no cuadra con lo impreso en la factura
  if s_imp is not null and abs(subt - s_imp) > greatest(0.01 * s_imp, 1) then
    avisos := avisos || jsonb_build_array(format('La suma de las líneas (%s) no coincide con el subtotal de la factura (%s)', public.pos_money(subt), public.pos_money(s_imp)));
  end if;
  if i_imp is not null and abs(round(iva_t, 2) - i_imp) > greatest(0.01 * i_imp, 1) then
    avisos := avisos || jsonb_build_array(format('El IVA calculado (%s) no coincide con el de la factura (%s)', public.pos_money(round(iva_t, 2)), public.pos_money(i_imp)));
  end if;
  if t_imp is not null and abs(round(subt - desc_ + iva_t + v_igtf, 2) - t_imp) > greatest(0.01 * t_imp, 1) then
    avisos := avisos || jsonb_build_array(format('El total calculado (%s) no coincide con el de la factura (%s)', public.pos_money(round(subt - desc_ + iva_t + v_igtf, 2)), public.pos_money(t_imp)));
  end if;
  if mon = 'Bs' and tf <> 'factura' and public.inv_tasa_usd(f) is not null and abs(v_tasa - public.inv_tasa_usd(f)) > public.inv_tasa_usd(f) * 0.05 then
    avisos := avisos || jsonb_build_array(format('La tasa %s se aleja más de 5 %% de la del BCV de ese día (%s)', trim_scale(v_tasa), trim_scale(public.inv_tasa_usd(f))));
  end if;

  if p_probar then
    return jsonb_build_object('probar', true, 'id', c.id, 'proveedor', sup_nombre, 'supplier_id', sup, 'proveedor_nuevo', nuevo_sup,
      'numero', num, 'fecha', f, 'moneda', mon, 'tasa', v_tasa, 'tasa_fuente', tf, 'subtotal', round(subt, 2), 'descuento', desc_,
      'iva', round(iva_t, 2), 'igtf', v_igtf, 'total', round(subt - desc_ + iva_t + v_igtf, 2), 'total_ref', round(tot_ref, 2),
      'igtf_ref', round(v_igtf / div, 2), 'limite_pct', lim, 'lineas', out_l, 'avisos', avisos);
  end if;

  -- El IGTF es un gasto del local (cuenta en Ganancia); la compra no (ya va en el costo por receta)
  if v_igtf > 0 then
    insert into public.expenses (concept, amount, kind, expense_date, notes)
    values (left(format('IGTF · compra a %s%s', sup_nombre, case when num <> '' then ' · factura ' || num else '' end), 200),
            round(v_igtf / div, 2), 'variable', f, 'Compra #' || c.id)
    returning id into exp_id;
  end if;
  if c.foto is not null then
    insert into public.pos_facturas (kind, path, detail)
    values ('compra', c.foto, jsonb_build_object('compra_id', c.id, 'proveedor', sup_nombre, 'numero', num, 'total_ref', round(tot_ref, 2)))
    on conflict (path) do nothing;
  end if;
  update public.inv_compras set estado = 'confirmada', supplier_id = sup, proveedor = sup_nombre, rif = v_rif, numero = num,
    fecha = f, moneda = mon, tasa = v_tasa, tasa_fuente = tf, descuento = desc_, igtf = v_igtf, subtotal = s_imp, iva = i_imp, total = t_imp,
    total_ref = round(tot_ref, 2), igtf_ref = round(v_igtf / div, 2), expense_id = exp_id,
    notas = left(coalesce(d ->> 'notas', notas), 500), confirmada_at = now(), confirmada_por = quien
  where id = c.id;
  return jsonb_build_object('id', c.id, 'estado', 'confirmada', 'supplier_id', sup, 'proveedor_nuevo', nuevo_sup,
    'total_ref', round(tot_ref, 2), 'igtf_ref', round(v_igtf / div, 2), 'lineas', n,
    'precios', jsonb_build_object('aplicados', aplicados, 'pendientes', pendientes, 'aprobados', aprobados), 'avisos', avisos);
end $$;

-- ---------------------------------------------------------------- Descartar un borrador / anular una compra
create or replace function public.inv_compra_descartar(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  delete from public.inv_compras where id = p_id and estado = 'borrador';
  if not found then raise exception 'Solo se descarta una compra en borrador'; end if;
end $$;

-- Anular una compra confirmada: el stock vuelve atrás (ajuste) y se borra su IGTF de Gastos. Los precios quedan: si alguno quedó
-- mal, se corrige en Insumos (el historial guarda el anterior).
create or replace function public.inv_compra_anular(p_id bigint, p_motivo text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.inv_compras; l record; n int := 0;
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  select * into c from public.inv_compras where id = p_id for update;
  if c.id is null or c.estado <> 'confirmada' then raise exception 'Solo se anula una compra confirmada'; end if;
  if trim(coalesce(p_motivo, '')) = '' then raise exception 'Escribe por qué se anula'; end if;
  for l in select cl.*, g.buy_unit from public.inv_compra_lineas cl join public.ingredients g on g.id = cl.ingredient_id
           where cl.compra_id = c.id and not cl.omitir and cl.qty_stock > 0 loop
    perform public.inv_move(l.ingredient_id::text, 'ajuste', -l.qty_stock, l.buy_unit, left('Compra #' || c.id || ' anulada: ' || trim(p_motivo), 200), null, 'compra-anulada:' || c.id);
    n := n + 1;
  end loop;
  if c.expense_id is not null then delete from public.expenses where id = c.expense_id; end if;
  update public.inv_compras set estado = 'anulada', anulada_at = now(), anulada_por = coalesce(auth.jwt() ->> 'email', ''), expense_id = null,
    notas = left(trim(both ' ·' from notas || ' · Anulada: ' || trim(p_motivo)), 500)
  where id = c.id;
  return jsonb_build_object('id', c.id, 'estado', 'anulada', 'lineas', n);
end $$;

-- ---------------------------------------------------------------- Lista de compras (Gestión)
create or replace function public.gestion_compras(p_dias int default 90) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'estado', c.estado, 'proveedor', coalesce(s.name, c.proveedor),
            'supplier_id', c.supplier_id, 'numero', c.numero, 'fecha', c.fecha, 'moneda', c.moneda, 'total', c.total, 'total_ref', c.total_ref,
            'igtf_ref', c.igtf_ref, 'foto', c.foto, 'lineas', (select count(*) from public.inv_compra_lineas l where l.compra_id = c.id),
            'creada', c.created_at, 'confirmada_at', c.confirmada_at) order by coalesce(c.fecha, c.created_at::date) desc, c.id desc), '[]'::jsonb)
          from public.inv_compras c left join public.suppliers s on s.id = c.supplier_id
          where c.created_at > now() - make_interval(days => greatest(1, least(coalesce(p_dias, 90), 800)))
             or c.estado = 'borrador');
end $$;

-- ---------------------------------------------------------------- Para la IA: los insumos y lo que ya se aprendió
create or replace function public.inv_catalogo_ia() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not (coalesce(auth.jwt() ->> 'role', '') = 'service_role' or public.can_manage()) then raise exception 'Sin permiso'; end if;
  return jsonb_build_object(
    'insumos', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nombre', name, 'unidad', buy_unit, 'paquete', buy_qty) order by name), '[]'::jsonb)
                from public.ingredients where not is_prep),
    'alias', (select coalesce(jsonb_agg(jsonb_build_object('proveedor', coalesce(s.name, ''), 'rif', coalesce(s.rif, ''), 'texto', a.texto,
                'insumo_id', a.ingredient_id, 'factor', a.factor, 'unidad', a.unidad)), '[]'::jsonb)
              from (select * from public.inv_alias order by veces desc, usado_at desc limit 400) a left join public.suppliers s on s.id = a.supplier_id));
end $$;

-- Las de cálculo y las internas solo las usan las de arriba (que corren como dueño de la base): nadie más las llama
revoke execute on function public.inv_sugerir(bigint, text), public.inv_platos_precio(bigint, numeric), public.inv_tasa_usd(date),
  public.inv_rif(text), public.inv_norm(text), public.inv_factor_unidad(text, text) from anon, public, authenticated;
revoke execute on function public.inv_compra_leida(text, jsonb, text), public.inv_compra_ver(bigint),
  public.inv_compra_confirmar(bigint, jsonb, boolean), public.inv_compra_descartar(bigint), public.inv_compra_anular(bigint, text),
  public.gestion_compras(integer), public.inv_catalogo_ia() from anon, public;
grant execute on function public.inv_compra_leida(text, jsonb, text), public.inv_compra_ver(bigint),
  public.inv_compra_confirmar(bigint, jsonb, boolean), public.inv_compra_descartar(bigint), public.inv_compra_anular(bigint, text),
  public.gestion_compras(integer), public.inv_catalogo_ia() to authenticated, service_role;

-- ============================================================================
-- Conteo guiado (Inventario parte 2, hito B). Edgar, 14/12: la hoja del conteo del 7/12 quedó en blanco; en la tablet de
-- caja, «Conteo de inventario» lleva uno por uno por los insumos de una zona (Cocina o Afuera), en el orden de su lugar
-- (nevera, congelador, despensa, barra, otro) y después por nombre. Por cada uno se anotan los paquetes cerrados y lo
-- abierto o suelto (en la unidad de compra); «No hay» es 0 y «No lo encuentro» lo deja como estaba.
--  · Cada anotación se guarda al momento en el conteo abierto de esa zona (uno por zona): si los interrumpen, otra tablet o
--    la misma después de recargar sigue donde quedó.
--  · A ciegas: mientras se cuenta, la tablet no recibe lo que dice el sistema. Las diferencias salen en el resumen.
--  · El stock cambia solo al «Guardar conteo»: un movimiento «conteo» por insumo contado (inv_move), como el de siempre.
--  · Lo vendido en el día se descuenta al cierre (inv_sales_consumption): contar con la caja abierta y ventas hechas lo
--    descontaría dos veces, por eso la tablet avisa (ventas_hoy) y recomienda contar antes de abrir o después del cierre.
-- ============================================================================
alter table public.ingredients add column if not exists lugar text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'ingredients_lugar_check') then
    alter table public.ingredients add constraint ingredients_lugar_check
      check (lugar is null or lugar in ('nevera', 'congelador', 'despensa', 'barra', 'otro'));
  end if;
end $$;

create table if not exists public.inv_conteos (
  id           bigint generated always as identity primary key,
  zona         text not null check (zona in ('cocina', 'afuera')),
  estado       text not null default 'abierto' check (estado in ('abierto', 'guardado', 'descartado')),
  empezado_por bigint references public.employees(id) on delete set null,
  empezado_at  timestamptz not null default now(),
  cerrado_por  bigint references public.employees(id) on delete set null,
  cerrado_at   timestamptz,
  resumen      jsonb
);
create unique index if not exists inv_conteos_abierto on public.inv_conteos (zona) where estado = 'abierto';
create table if not exists public.inv_conteo_lineas (
  conteo_id     bigint not null references public.inv_conteos(id) on delete cascade,
  ingredient_id bigint not null references public.ingredients(id) on delete cascade,
  estado        text not null check (estado in ('contado', 'no_encontrado')),
  cerrados      numeric(12,3) check (cerrados >= 0),
  suelto        numeric(12,3) check (suelto >= 0),
  total         numeric(12,3) check (total >= 0),          -- en la unidad de compra del insumo
  employee_id   bigint references public.employees(id) on delete set null,
  at            timestamptz not null default now(),
  primary key (conteo_id, ingredient_id)
);
alter table public.inv_conteos enable row level security;
alter table public.inv_conteo_lineas enable row level security;
do $$
declare t text;
begin
  foreach t in array array['inv_conteos', 'inv_conteo_lineas'] loop
    execute format('drop policy if exists "manage %1$s" on public.%1$I', t);
    execute format('create policy "manage %1$s" on public.%1$I for select to authenticated using (public.can_manage())', t);
  end loop;
end $$;
revoke all on public.inv_conteos, public.inv_conteo_lineas from anon;
revoke insert, update, delete, truncate, references, trigger on public.inv_conteos, public.inv_conteo_lineas from authenticated;

-- El orden de la ronda: por lugar y, dentro de cada uno, por nombre (sin lugar, al final)
create or replace function public.inv_lugar_orden(p text) returns int
language sql immutable set search_path = public as $$
  select case p when 'nevera' then 1 when 'congelador' then 2 when 'despensa' then 3 when 'barra' then 4 when 'otro' then 5 else 6 end $$;

-- ¿Se vendió algo con la caja abierta de ahora? (si se cuenta así, lo vendido se descuenta otra vez al cierre)
create or replace function public.inv_conteo_ventas_hoy() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.pos_sessions s join public.pos_orders o on o.opened_at >= s.opened_at and o.status <> 'anulada'
                 where s.status = 'abierta') $$;

-- Lo que la tablet necesita para la ronda: los insumos de la zona con lo ya anotado (sin el stock del sistema: a ciegas)
create or replace function public.inv_conteo_items(p_conteo bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'nombre', i.name, 'paquete', i.buy_qty, 'unidad', i.buy_unit, 'lugar', i.lugar,
           'estado', l.estado, 'cerrados', l.cerrados, 'suelto', l.suelto, 'total', l.total)
         order by public.inv_lugar_orden(i.lugar), lower(i.name), i.id), '[]'::jsonb)
  from public.inv_conteos c join public.ingredients i on i.zone = c.zona and not i.is_prep
  left join public.inv_conteo_lineas l on l.conteo_id = c.id and l.ingredient_id = i.id
  where c.id = p_conteo $$;

-- El resumen de un conteo: contados, en 0, no encontrados, sin anotar y las diferencias grandes con el sistema (solo de
-- los insumos que ya se llevaban: los demás son su primer conteo). Grande: al menos 10 % y Ref 1 de diferencia.
create or replace function public.inv_conteo_resumen(p_conteo bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  with c as (select * from public.inv_conteos where id = p_conteo),
  it as (select i.*, l.estado, l.total from c join public.ingredients i on i.zone = c.zona and not i.is_prep
         left join public.inv_conteo_lineas l on l.conteo_id = c.id and l.ingredient_id = i.id),
  dif as (select it.id, it.name, it.buy_unit, it.stock_qty as sistema, it.total as contado, it.total - it.stock_qty as d,
                 round(abs(it.total - it.stock_qty) * it.buy_price / nullif(it.buy_qty, 0), 2) as valor
          from it where it.estado = 'contado' and it.inv_active)
  select jsonb_build_object('id', c.id, 'zona', c.zona, 'estado', c.estado,
    'total', (select count(*) from it),
    'contados', (select count(*) from it where estado = 'contado'),
    'en_cero', (select count(*) from it where estado = 'contado' and total = 0),
    'no_encontrados', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nombre', name, 'lugar', lugar)
                         order by public.inv_lugar_orden(lugar), lower(name)), '[]'::jsonb) from it where estado = 'no_encontrado'),
    'sin_anotar', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nombre', name, 'lugar', lugar)
                     order by public.inv_lugar_orden(lugar), lower(name)), '[]'::jsonb) from it where estado is null),
    'primer_conteo', (select count(*) from it where estado = 'contado' and not inv_active),
    'diferencias', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nombre', name, 'unidad', buy_unit, 'sistema', sistema,
                       'contado', contado, 'diferencia', d, 'valor', valor) order by valor desc, lower(name)), '[]'::jsonb)
                    from (select * from dif where abs(d) >= 0.1 * greatest(abs(sistema), abs(contado)) and coalesce(valor, 0) >= 1
                          order by valor desc limit 12) z),
    'minutos', greatest(0, round(extract(epoch from (coalesce(c.cerrado_at, now()) - c.empezado_at)) / 60)::int),
    'empezado_at', c.empezado_at, 'por', coalesce(public.pos_emp_name(c.empezado_por), ''))
  from c $$;

-- Al abrir «Conteo de inventario»: las dos zonas, cuántos insumos tienen, cuántos ya se llevan, el último conteo guardado
-- y el que está abierto (si hay)
create or replace function public.pos_conteo_inicio(p_emp bigint, p_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.pos_auth(p_emp, p_pin);
  return jsonb_build_object('ventas_hoy', public.inv_conteo_ventas_hoy(),
    'zonas', (select jsonb_agg(jsonb_build_object('zona', z.zona,
        'total', (select count(*) from public.ingredients i where i.zone = z.zona and not i.is_prep),
        'activos', (select count(*) from public.ingredients i where i.zone = z.zona and not i.is_prep and i.inv_active),
        'ultimo', (select max(m.created_at) from public.inventory_movements m join public.ingredients i on i.id = m.ingredient_id
                   where m.kind = 'conteo' and i.zone = z.zona),
        'abierto', (select jsonb_build_object('id', c.id, 'empezado_at', c.empezado_at, 'por', coalesce(public.pos_emp_name(c.empezado_por), ''),
                       'anotados', (select count(*) from public.inv_conteo_lineas l where l.conteo_id = c.id))
                    from public.inv_conteos c where c.zona = z.zona and c.estado = 'abierto')) order by z.o)
      from (values ('cocina', 1), ('afuera', 2)) z(zona, o)));
end $$;

-- Empezar (o seguir) el conteo de una zona: devuelve su id y la ronda
create or replace function public.pos_conteo_abrir(p_emp bigint, p_pin text, p_zona text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cid bigint;
begin
  perform public.pos_auth(p_emp, p_pin);
  if p_zona is null or p_zona not in ('cocina', 'afuera') then raise exception 'Zona no válida: elige Cocina o Afuera'; end if;
  perform pg_advisory_xact_lock(hashtext('inv_conteo'), hashtext(p_zona));
  select id into cid from public.inv_conteos where zona = p_zona and estado = 'abierto';
  if cid is null then
    insert into public.inv_conteos (zona, empezado_por) values (p_zona, p_emp) returning id into cid;
    insert into public.pos_log (employee_id, action, detail) values (p_emp, 'conteo_empezado', jsonb_build_object('conteo', cid, 'zona', p_zona));
  end if;
  return jsonb_build_object('id', cid, 'zona', p_zona, 'ventas_hoy', public.inv_conteo_ventas_hoy(), 'items', public.inv_conteo_items(cid));
end $$;

-- Anotar un insumo: p_estado «contado» (paquetes cerrados y lo suelto; «No hay» manda 0 y 0) o «no_encontrado». p_lugar
-- (opcional) le cambia el lugar al insumo para la próxima ronda. Devuelve el total y cuántos van.
create or replace function public.pos_conteo_anotar(p_emp bigint, p_pin text, p_conteo bigint, p_ing bigint, p_estado text,
  p_cerrados numeric default null, p_suelto numeric default null, p_lugar text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.inv_conteos; i public.ingredients; tot numeric;
begin
  perform public.pos_auth(p_emp, p_pin);
  select * into c from public.inv_conteos where id = p_conteo for update;
  if c.id is null then raise exception 'Ese conteo no existe'; end if;
  if c.estado <> 'abierto' then raise exception 'Ese conteo ya se %: empieza uno nuevo', case c.estado when 'guardado' then 'guardó' else 'descartó' end; end if;
  select * into i from public.ingredients where id = p_ing;
  if i.id is null or i.is_prep or i.zone <> c.zona then raise exception 'Ese insumo no es de este conteo'; end if;
  if p_lugar is not null and p_lugar <> '' then
    if p_lugar not in ('nevera', 'congelador', 'despensa', 'barra', 'otro') then raise exception 'Lugar no válido: %', p_lugar; end if;
    update public.ingredients set lugar = p_lugar where id = i.id and lugar is distinct from p_lugar;
  end if;
  if p_estado = 'no_encontrado' then
    insert into public.inv_conteo_lineas (conteo_id, ingredient_id, estado, employee_id)
    values (c.id, i.id, 'no_encontrado', p_emp)
    on conflict (conteo_id, ingredient_id) do update set estado = 'no_encontrado', cerrados = null, suelto = null, total = null,
      employee_id = excluded.employee_id, at = now();
  elsif p_estado = 'contado' then
    if p_cerrados is null and p_suelto is null then raise exception 'Escribe cuánto hay (o toca «No hay»)'; end if;
    if coalesce(p_cerrados, 0) < 0 or coalesce(p_suelto, 0) < 0 or not public.pos_num_ok(coalesce(p_cerrados, 0), 100000)
       or not public.pos_num_ok(coalesce(p_suelto, 0), 1e7) then raise exception 'Cantidad no válida'; end if;
    if p_cerrados is not null and p_cerrados <> trunc(p_cerrados) then raise exception 'Los paquetes cerrados van enteros (lo abierto va en «Abierto o suelto»)'; end if;
    tot := round(coalesce(p_cerrados, 0) * i.buy_qty + coalesce(p_suelto, 0), 3);
    if not public.pos_num_ok(tot, 1e7) then raise exception 'Cantidad no válida'; end if;
    insert into public.inv_conteo_lineas (conteo_id, ingredient_id, estado, cerrados, suelto, total, employee_id)
    values (c.id, i.id, 'contado', p_cerrados, p_suelto, tot, p_emp)
    on conflict (conteo_id, ingredient_id) do update set estado = 'contado', cerrados = excluded.cerrados, suelto = excluded.suelto,
      total = excluded.total, employee_id = excluded.employee_id, at = now();
  else
    raise exception 'Estado no válido: %', p_estado;
  end if;
  return jsonb_build_object('id', i.id, 'estado', p_estado, 'total', tot, 'unidad', i.buy_unit,
    'anotados', (select count(*) from public.inv_conteo_lineas where conteo_id = c.id));
end $$;

create or replace function public.pos_conteo_resumen(p_emp bigint, p_pin text, p_conteo bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.pos_auth(p_emp, p_pin);
  if not exists (select 1 from public.inv_conteos where id = p_conteo) then raise exception 'Ese conteo no existe'; end if;
  return public.inv_conteo_resumen(p_conteo);
end $$;

-- Guardar: el stock de cada insumo contado pasa a ser lo contado (movimiento «conteo», el mismo de siempre). Los «no lo
-- encuentro» y los que no se anotaron quedan como estaban.
create or replace function public.pos_conteo_guardar(p_emp bigint, p_pin text, p_conteo bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.inv_conteos; l record; n int := 0; res jsonb;
begin
  perform public.pos_auth(p_emp, p_pin);
  select * into c from public.inv_conteos where id = p_conteo for update;
  if c.id is null then raise exception 'Ese conteo no existe'; end if;
  if c.estado <> 'abierto' then raise exception 'Ese conteo ya se %', case c.estado when 'guardado' then 'guardó' else 'descartó' end; end if;
  if not exists (select 1 from public.inv_conteo_lineas where conteo_id = c.id and estado = 'contado') then
    raise exception 'Todavía no contaste ningún insumo';
  end if;
  res := public.inv_conteo_resumen(c.id);   -- antes de mover el stock: las diferencias son contra lo que había
  for l in select cl.ingredient_id, cl.total from public.inv_conteo_lineas cl join public.ingredients i on i.id = cl.ingredient_id
           where cl.conteo_id = c.id and cl.estado = 'contado' and not i.is_prep order by cl.ingredient_id loop
    perform public.inv_move(l.ingredient_id::text, 'conteo', l.total, null, 'Conteo guiado (' || c.zona || ')', p_emp, 'conteo:' || c.id);
    n := n + 1;
  end loop;
  update public.inv_conteos set estado = 'guardado', cerrado_por = p_emp, cerrado_at = now(),
    resumen = res || jsonb_build_object('guardados', n) where id = c.id;
  insert into public.pos_log (employee_id, action, detail)
  values (p_emp, 'conteo', jsonb_build_object('conteo', c.id, 'zona', c.zona, 'insumos', n,
          'no_encontrados', jsonb_array_length(res -> 'no_encontrados'), 'sin_anotar', jsonb_array_length(res -> 'sin_anotar')));
  return res || jsonb_build_object('guardados', n, 'estado', 'guardado');
end $$;

-- Descartar el conteo abierto (no toca el stock): para empezar de cero
create or replace function public.pos_conteo_descartar(p_emp bigint, p_pin text, p_conteo bigint) returns void
language plpgsql security definer set search_path = public as $$
declare c public.inv_conteos;
begin
  perform public.pos_auth(p_emp, p_pin);
  select * into c from public.inv_conteos where id = p_conteo for update;
  if c.id is null or c.estado <> 'abierto' then raise exception 'Ese conteo ya no está abierto'; end if;
  update public.inv_conteos set estado = 'descartado', cerrado_por = p_emp, cerrado_at = now() where id = c.id;
  insert into public.pos_log (employee_id, action, detail)
  values (p_emp, 'conteo_descartado', jsonb_build_object('conteo', c.id, 'zona', c.zona,
          'anotados', (select count(*) from public.inv_conteo_lineas where conteo_id = c.id)));
end $$;

revoke execute on function public.inv_lugar_orden(text), public.inv_conteo_ventas_hoy(), public.inv_conteo_items(bigint),
  public.inv_conteo_resumen(bigint) from anon, public, authenticated;
revoke execute on function public.pos_conteo_inicio(bigint, text), public.pos_conteo_abrir(bigint, text, text),
  public.pos_conteo_anotar(bigint, text, bigint, bigint, text, numeric, numeric, text), public.pos_conteo_resumen(bigint, text, bigint),
  public.pos_conteo_guardar(bigint, text, bigint), public.pos_conteo_descartar(bigint, text, bigint) from anon, public;
grant execute on function public.pos_conteo_inicio(bigint, text), public.pos_conteo_abrir(bigint, text, text),
  public.pos_conteo_anotar(bigint, text, bigint, bigint, text, numeric, numeric, text), public.pos_conteo_resumen(bigint, text, bigint),
  public.pos_conteo_guardar(bigint, text, bigint), public.pos_conteo_descartar(bigint, text, bigint) to authenticated;
