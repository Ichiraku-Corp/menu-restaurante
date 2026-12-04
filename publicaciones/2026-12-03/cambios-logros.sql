-- ===== misiones.sql: 4 sentencia(s)
-- Cuántos logros ganó cada una (Edgar, 3/12: el total junto a cada nombre del Top maid). Los logros son de logros.sql, que
-- se instala después: mientras su tabla no exista, null (la tablet no muestra el total)
create or replace function public.mis_ranking_logros(p_emp bigint) returns int
language plpgsql stable security definer set search_path = public as $$
begin
  return (select count(*)::int from public.log_ganados g where g.employee_id = p_emp);
exception when undefined_table then return null;
end $$;

-- Para la tablet: «yo» marca a quien pregunta
create or replace function public.mis_ranking(p_fecha date, p_emp bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('puesto', r.puesto, 'nombre', r.nombre, 'puntos', r.puntos, 'yo', r.employee_id = p_emp,
                                               'estrellas', coalesce(s.total, 0), 'logros', public.mis_ranking_logros(r.employee_id),
                                               'corona', public.mis_mejora_ok(r.employee_id, p_fecha, 'corona',
                                                 greatest(public.mis_nivel_de(s.maximo),
                                                          coalesce((select g.nivel from public.mis_estrellas_max g where g.employee_id = r.employee_id), 0))),
                                               'insignias', coalesce((select jsonb_agg(distinct c.datos ->> 'insignia') from public.com_compras c
                                                                      where c.employee_id = r.employee_id and c.efecto = 'insignia'), '[]'::jsonb))
                            order by r.puesto, r.nombre), '[]'::jsonb)
  from public.mis_ranking_filas(p_fecha) r left join public.mis_estrellas_todas(p_fecha) s on s.employee_id = r.employee_id
$$;

create or replace function public.mis_estado(p_emp bigint, p_pin text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare f date := public.mis_hoy(); aj jsonb := public.mis_ajustes(); juega boolean; est jsonb; lim jsonb; niv int; extra_id bigint; cupon boolean; lg jsonb;
begin
  perform public.pos_auth(p_emp, p_pin);
  juega := public.mis_juega(p_emp);
  if not juega or not coalesce((aj ->> 'activo')::boolean, true) then
    return jsonb_build_object('juega', false, 'activo', coalesce((aj ->> 'activo')::boolean, true));
  end if;
  -- Cada paso por su cuenta: si uno falla (una misión mal configurada, por ejemplo), la tablet igual muestra lo demás
  begin perform public.mis_asignar(f); exception when others then null; end;
  begin perform public.mis_pendientes_revisar(p_emp); exception when others then null; end;   -- lo que el cierre no alcanzó
  begin perform public.com_resolver_duelos(f - 1); exception when others then null; end;   -- duelos de días anteriores
  begin perform public.mis_revisar(p_emp, f, false); exception when others then null; end;
  begin perform public.mis_top_revisar(f); exception when others then null; end;
  begin perform public.mis_estrellas_guardar(array[p_emp]); exception when others then null; end;   -- el nivel que se le muestra queda (P6)
  -- Sus logros (logros.sql): se miden como mucho cada 2 minutos y van los nuevos que su tablet todavía no anunció. Si
  -- logros.sql no está instalado o algo falla, la tablet sigue igual, sin la sección
  begin lg := public.log_tablet(p_emp); exception when others then lg := null; end;
  est := public.mis_estrellas(p_emp, f); niv := coalesce((est ->> 'nivel')::int, 0);
  -- Los días que lleva trabajados y los que piden los regalos de los niveles altos (el carnet le avisa cuántos faltan; E3)
  est := est || jsonb_build_object('dias', public.mis_dias_trabajados(p_emp, f), 'dias_mejoras', public.mis_mejoras_dias());
  lim := public.tienda_limites(p_emp, f);
  extra_id := case when public.mis_mejora('ventana') is not null then public.tienda_vitrina_extra(f) end;
  cupon := not coalesce((lim ->> 'regalo')::boolean, false) and exists (select 1 from public.com_activas(p_emp, f) x where x.efecto = 'cupon');
  return jsonb_build_object(
    'juega', true, 'activo', true, 'fecha', f, 'tipo_dia', public.mis_tipo_dia(f),
    'nombre', (select name from public.employees where id = p_emp),
    'saludo_hoy', exists (select 1 from public.mis_saludos where employee_id = p_emp and fecha = f),
    -- Sus misiones (las del grupo, la que cambió y las de los pergaminos) con su avance y lo que les suman los comodines
    'misiones', coalesce((select jsonb_agg(jsonb_build_object('nivel', d.nivel, 'slot', d.slot, 'origen', d.origen, 'texto', d.texto, 'puntos', d.puntos,
                  'sorpresa', coalesce((d.params ->> 'sorpresa')::boolean, false), 'tipo', d.tipo,
                  'actual', (m ->> 'actual')::numeric, 'meta', (m ->> 'meta')::numeric, 'al_cierre', public.mis_tipo_cierre(d.tipo),
                  'equipo', d.tipo like 'equipo_%', 'extra', d.slot = 0, 'hecha', l.id is not null, 'comodin', coalesce(l.extra, 0),
                  'efecto', case when l.id is null then public.com_efecto(p_emp, f, d.nivel) end)
                  order by d.slot = 0, d.slot)
                from public.com_misiones(p_emp, f) d
                left join public.mis_logros l on l.employee_id = p_emp and l.fecha = f and l.nivel = d.slot
                cross join lateral (select public.mis_medir_seguro(p_emp, f, d.tipo, d.params) m) z), '[]'::jsonb),
    'grupo', public.mis_grupo(p_emp),
    'nuevos', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'nivel', coalesce(p.nivel, l.nivel), 'slot', l.nivel, 'texto', l.texto,
                  'puntos', l.puntos, 'comodin', l.extra, 'origen', p.origen) order by l.at)
                from public.mis_logros l
                left join public.mis_personal p on p.employee_id = l.employee_id and p.fecha = l.fecha and p.slot = l.nivel and l.nivel >= 10
                where l.employee_id = p_emp and not l.visto), '[]'::jsonb),
    'puntos', public.mis_saldo(p_emp), 'fichas', public.mis_fichas_saldo(p_emp),
    -- La máquina de esta semana: precio en puntos (carta × 2; con el Cupón, 30 % menos), ventana (y la extra de nivel 2),
    -- unidades que quedan, por qué no se puede pedir y en qué nivel se abre
    'tienda', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'nombre', t.nombre, 'puntos', public.tienda_puntos(t.id),
                  'precio', case when cupon then greatest(1, round(public.tienda_puntos(t.id) * 0.7))::int else public.tienda_puntos(t.id) end,
                  'dish_id', t.dish_id, 'ventana', t.ventana, 'extra', v.extra, 'quedan', public.tienda_quedan(t.id, f),
                  'bloqueo', public.tienda_bloqueo(t.id, f, lim, est),
                  'abre', case when t.ventana = 'premium' then public.mis_mejora('premium') when v.extra then public.mis_mejora('ventana') end)
                order by case t.ventana when 'fija' then 0 when 'rota' then 1 else 2 end, v.extra, t.orden, t.nombre)
                from (select x.item_id, false as extra from public.tienda_vitrina(f) x
                      union all select extra_id, true where extra_id is not null) v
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
    'premios_top', coalesce(aj -> 'premios_top', '[10, 6, 3]'::jsonb),
    'top_premio', (select jsonb_build_object('id', t.id, 'mes', t.mes, 'puesto', t.puesto, 'puntos', t.puntos)
                   from public.mis_top_premios t where t.employee_id = p_emp and not t.visto order by t.mes desc limit 1),
    'campeona', (select jsonb_build_object('mes', t.mes, 'nombre', t.nombre) from public.mis_top_premios t
                 where t.mes = (date_trunc('month', f) - interval '1 month')::date and t.puesto = 1 order by t.nombre limit 1),
    'juegos', jsonb_build_object('activo', coalesce((aj ->> 'juegos')::boolean, true), 'tope_dia', public.jgo_tope(p_emp),
                                 'ganado_hoy', public.jgo_ganado_hoy(p_emp)),
    'logros', lg);
end $$;

-- ---------------------------------------------------------------- Permisos: las funciones internas no se llaman desde afuera
revoke execute on function public.mis_ajustes(), public.mis_juega(bigint), public.mis_saldo(bigint), public.mis_fichas_saldo(bigint),
  public.jgo_ganado_hoy(bigint), public.mis_items(bigint, date), public.mis_items_rango(bigint, date, date), public.mis_comandas(bigint, date), public.mis_venta_dia(bigint, date),
  public.mis_trabajo(bigint, date), public.mis_medir(bigint, date, text, jsonb), public.mis_medir_seguro(bigint, date, text, jsonb), public.mis_asignar(date), public.mis_revisar(bigint, date, boolean),
  public.mis_tras_cobro(), public.mis_tras_cierre(), public.jgo_gastar_ficha(bigint, text), public.jgo_pagar(bigint, text, int, bigint),
  public.jgo_contadores(bigint), public.jgo_bj_vista(bigint), public.jgo_bj_terminar(bigint, text), public.jgo_ruleta_casillas(),
  public.mis_grupo(bigint), public.mis_azar(date, bigint), public.mis_hay_promo(date), public.mis_ranking(date, bigint),
  public.mis_ranking_filas(date), public.mis_top_revisar(date),
  public.opinion_atendieron(bigint), public.mis_estrellas_todas(date), public.mis_estrellas(bigint, date),
  public.mis_nivel_de(int), public.mis_estrellas_guardar(bigint[]), public.mis_estrellas_tras_opinion(),
  public.mis_cierre_final(date, timestamptz), public.mis_dia_cerrado(date), public.mis_top_ventas_dado(date, bigint),
  public.tienda_precio_carta(bigint, text), public.tienda_puntos(bigint), public.tienda_costo(bigint), public.tienda_lunes(date),
  public.tienda_quincena(date), public.tienda_vitrina(date), public.tienda_quedan(bigint, date), public.tienda_gasto_mes(date),
  public.tienda_limites(bigint, date), public.tienda_bloqueo(bigint, date, jsonb, jsonb),
  public.mis_mejora(text), public.mis_nivel(bigint, date), public.com_listo(text), public.com_instantaneo(text), public.com_reglas(), public.com_sorteo(bigint, date, int),
  public.mis_candado(text, bigint), public.mis_pendientes_revisar(bigint),
  public.com_activas(bigint, date), public.com_ocupados(bigint, date), public.com_misiones(bigint, date), public.com_candidatas(bigint, date, int, text),
  public.com_poner_mision(bigint, date, int, int, text, bigint, boolean, bigint), public.com_asignar(bigint, date),
  public.com_efecto(bigint, date, int, boolean), public.com_premiar(bigint, date, int, int, bigint), public.com_hora_feliz(bigint, date),
  public.com_bandera(bigint, date), public.com_resolver_duelos(date), public.com_bloqueo(bigint, date, int, int), public.com_estado(bigint, date, int),
  public.tienda_vitrina_extra(date), public.tienda_entregar(bigint, text, bigint, int, boolean, text, boolean), public.tienda_sorpresa(bigint, text, int),
  public.jgo_tope(bigint), public.jgo_casillas(bigint), public.jgo_dorada(bigint, boolean),
  public.mis_tipo_opinion(text), public.mis_cobradas(bigint, date), public.tienda_rota_orden(date), public.com_duelo_hasta(),
  public.mis_params_dia(jsonb, date), public.mis_texto_dia(text, jsonb, date),
  public.mis_dias_trabajados(bigint, date), public.mis_mejoras_dias(), public.mis_mejora_ok(bigint, date, text, int),
  public.mis_ranking_logros(bigint)
  from anon, public, authenticated;

-- ===== logros.sql: 28 sentencia(s)
-- ============================================================================
-- Logros de las maids (Edgar, 3/12: «100 logros de las maids», la lista aprobada: 97 activos + 4 en pausa)
-- Cada maid gana logros con lo que ya hace en el local: lo que vende, sus estrellas, sus misiones, el Top maid, la caja,
-- los juegos y la máquina. Cada logro da puntos de la máquina según su rareza (Común 1, Poco común 2, Raro 3, Legendario
-- 5), en el mismo saldo de las misiones (mis_puntos, motivo 'logro'); no cuentan para el Top maid ni para «Mis ventas».
-- Cuentan desde que se instalaron (pos_kv 'logros' → desde, se guarda una sola vez): nada de antes, todas empiezan en cero.
-- Los misteriosos se ven como «???» con su pista hasta ganarlos; ahí se revela el nombre. Los 4 de puntualidad (101 a 104)
-- esperan las marcas de asistencia: quedan en el catálogo, pero no se miden, no se dan y no se muestran.
-- Cuándo se miden: cuando la tablet de la maid pregunta por su estado (mis_estado, cada 30 s), como mucho cada 2 minutos
-- por persona (log_revisar_si_toca). Nunca al cobrar ni al cerrar la caja: lo de ese momento lo recoge la siguiente vuelta.
-- La tablet anuncia cada logro nuevo (solo en la tablet de esa maid) y lo marca visto (log_visto). Todo por funciones con
-- PIN (pos_auth), como el resto de Shibu.
-- ============================================================================

-- ---------------------------------------------------------------- Ajustes y desde cuándo cuentan
-- pos_kv 'logros': {"desde": "<cuándo se instaló>", "activo": true, "revisar_seg": 120}
create or replace function public.log_ajustes() returns jsonb
language sql stable security definer set search_path = public as $$
  select '{"activo": true, "revisar_seg": 120}'::jsonb || coalesce((select value from public.pos_kv where key = 'logros'), '{}'::jsonb) $$;

-- Desde cuándo cuentan (sin fecha guardada, nada cuenta)
create or replace function public.log_desde() returns timestamptz
language sql stable security definer set search_path = public as $$
  select coalesce((public.log_ajustes() ->> 'desde')::timestamptz, 'infinity'::timestamptz) $$;

-- Puntos de la máquina por rareza (Edgar, 3/12)
create or replace function public.log_puntos(p_rareza text) returns int language sql immutable set search_path = public as $$
  select case p_rareza when 'comun' then 1 when 'poco' then 2 when 'raro' then 3 when 'legendario' then 5 end $$;

-- ---------------------------------------------------------------- Tablas
-- El catálogo: la lista de Edgar. Cada logro se mide con un «tipo» y sus «params» (log_medir): para cambiar un número
-- (150 ramen, 15 cierres…) basta cambiar params, sin código nuevo.
create table if not exists public.log_catalogo (
  id          int primary key,                      -- número en la lista de Edgar (1 a 104; el 8, el 9 y el 61 no quedaron)
  nombre      text not null,
  rareza      text not null check (rareza in ('comun', 'poco', 'raro', 'legendario')),
  puntos      int not null check (puntos between 0 and 50),
  condicion   text not null,                       -- lo que hay que hacer (de un misterioso, la tablet lo ve solo al ganarlo)
  pista       text not null default '',            -- lo que ve la maid de un misterioso antes de ganarlo
  misterioso  boolean not null default false,
  para        text not null default 'todas' check (para in ('todas', 'meseras', 'cajeras')),
  pausa       boolean not null default false,      -- en pausa: no se mide, no se da y no se muestra
  tipo        text not null,
  params      jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now());

-- Los que ganó cada una (cada logro una sola vez), con los puntos que dio y si la tablet ya lo anunció
create table if not exists public.log_ganados (
  id          bigserial primary key,
  employee_id bigint not null references public.employees(id) on delete cascade,
  logro_id    int not null references public.log_catalogo(id),
  puntos      int not null,
  at          timestamptz not null default now(),
  visto       boolean not null default false,
  unique (employee_id, logro_id));

create index if not exists log_ganados_nuevos on public.log_ganados (employee_id) where not visto;

-- La última medición de cada una: cuándo (para no medir más de una vez cada 2 minutos) y cuánto lleva de cada logro
-- pendiente ({"3": [57, 150]}: lleva 57 de 150), lo que la tablet muestra en la sección «Logros»
create table if not exists public.log_revision (
  employee_id bigint primary key references public.employees(id) on delete cascade,
  at          timestamptz not null default now(),
  avance      jsonb not null default '{}'::jsonb);

-- Si el local pasó la meta de cada día de turno ya terminado (meta_dia, guardado una vez: es igual para todas)
create table if not exists public.log_dias (
  fecha   date primary key,
  vendido numeric(12,2) not null default 0,
  meta    numeric(12,2),
  paso    boolean not null default false,
  at      timestamptz not null default now());

-- Para medir rápido lo de cada una desde que empezaron los logros
create index if not exists pos_orders_abierto_por on public.pos_orders (opened_by, closed_at) where status = 'cobrada';

create index if not exists jgo_partidas_emp on public.jgo_partidas (employee_id, at);

-- ---------------------------------------------------------------- La lista aprobada (Edgar, 3/12)
-- Al volver a aplicar este archivo, cada logro queda como en esta lista (es la que vale). Los puntos van con la rareza.
insert into public.log_catalogo (id, nombre, rareza, puntos, condicion, pista, misterioso, para, pausa, tipo, params) values
  (1, 'Primer bocado', 'comun', 1, 'Una comanda que abriste queda cobrada.', '', false, 'todas', false, 'comandas', '{"n": 1}'),
  (2, 'Vende tu primer Hokage', 'comun', 1, 'Vende 1 Hokage.', '', false, 'todas', false, 'unidades', '{"n": 1, "nombres": ["Hokage"]}'),
  (3, '¡Itadakimasu!', 'comun', 1, 'Vende 150 ramen.', '', false, 'todas', false, 'unidades', '{"n": 150, "cat": "Ramen"}'),
  (4, '¡Kanpai!', 'comun', 1, 'Vende 150 bebidas.', '', false, 'todas', false, 'unidades', '{"n": 150, "cat": "Bebidas"}'),
  (5, 'Dulce comienzo', 'comun', 1, 'Vende 40 postres.', 'Lo dulce también suma.', true, 'todas', false, 'unidades', '{"n": 40, "cat": "Postres"}'),
  (6, 'Toque especial', 'comun', 1, 'Vende 25 especiales.', 'Lo especial, muchas veces.', true, 'todas', false, 'unidades', '{"n": 25, "cat": "Especiales"}'),
  (7, 'Rollito a rollito', 'comun', 1, 'Vende 15 sushis.', 'Poco a poco, roll a roll.', true, 'todas', false, 'unidades', '{"n": 15, "cat": "Sushi"}'),
  (10, 'Mesa de dulces', 'comun', 1, 'Vende 3 de cada postre: Dangos, Fruit Sandu, Dorayaki, Taiyaki y Japan Cake.', 'Varios de cada dulce.', true, 'todas', false, 'cada', '{"n": 3, "nombres": ["Dangos", "Fruit Sandu", "Dorayaki", "Taiyaki", "Japan Cake"]}'),
  (11, 'Barra completa', 'comun', 1, 'Vende 5 de cada bebida de la carta.', 'Toda la barra, varias veces.', true, 'todas', false, 'cada', '{"n": 5, "cats": ["Bebidas"]}'),
  (12, 'Trío especial', 'comun', 1, 'Vende 3 de cada especial: Amaterasu, Kyubi y Tteokbokki.', 'Cada especial, tres veces.', true, 'todas', false, 'cada', '{"n": 3, "nombres": ["Amaterasu", "Kyubi", "Tteokbokki"]}'),
  (13, 'Para picar', 'comun', 1, 'Vende 2 de cada entrada: Pollo Saiyan, Pollo Kobayashi, Pollo Kyojuro, Gyozas, Imo mochi y Asuka Corn Dog.', 'Todo lo que va antes del ramen.', true, 'todas', false, 'cada', '{"n": 2, "nombres": ["Pollo Saiyan", "Pollo Kobayashi", "Pollo Kyojuro", "Gyozas", "Imo mochi", "Asuka Corn Dog"]}'),
  (14, 'Ruta del picante', 'comun', 1, 'Vende 3 de cada picante: Pollo Kyojuro, Kakashi, Chilly D Ace y Tteokbokki.', '¡Karai! Lo que pica, varias veces.', true, 'todas', false, 'cada', '{"n": 3, "nombres": ["Pollo Kyojuro", "Kakashi", "Chilly D Ace", "Tteokbokki"]}'),
  (15, 'Ramen de Navidad', 'comun', 1, 'Vende 30 ramen entre el 24 y el 31 de diciembre.', 'Tazones calentitos en fiestas.', true, 'todas', false, 'unidades_fechas', '{"n": 30, "cat": "Ramen", "mes": 12, "dia_desde": 24, "dia_hasta": 31}'),
  (16, 'Cinco estrellas', 'comun', 1, 'Gana 5 estrellas.', '', false, 'todas', false, 'estrellas', '{"n": 5}'),
  (17, 'Okaerinasai', 'comun', 1, 'Un cliente vuelve contigo por primera vez.', 'Alguien regresa a tu mesa.', true, 'todas', false, 'vuelven', '{"n": 1}'),
  (18, 'Quince sellos', 'comun', 1, 'Entrega 15 sellos de la tarjeta de puntos (compras de Ref 20 o más).', '', false, 'todas', false, 'sellos', '{"n": 15}'),
  (19, 'Mucho gusto', 'comun', 1, 'Registra 50 clientes nuevos en comandas que abriste o cobraste.', 'Hajimemashite, muchas veces.', true, 'todas', false, 'clientes_nuevos', '{"n": 50}'),
  (20, 'Cuentas claras', 'comun', 1, '3 comandas tuyas se cobran con la cuenta dividida por persona.', 'Cada quien paga lo suyo.', true, 'todas', false, 'divididas', '{"n": 3}'),
  (21, 'Mano amiga', 'comun', 1, 'Anota platos en 10 mesas de compañeras.', '', false, 'meseras', false, 'mesas_companeras', '{"n": 10}'),
  (22, 'Recorrido completo', 'comun', 1, 'Atiende las 13 mesas de Tokio y Edo, cada una al menos una vez.', 'Dos zonas, todas sus mesas.', true, 'meseras', false, 'mesas_zonas', '{"areas": ["Tokio", "Edo"]}'),
  (23, 'Meta cumplida', 'comun', 1, 'El local pasa la meta del día en 10 turnos que trabajaste.', 'Cuando gana el equipo, ganas tú.', true, 'todas', false, 'meta_turnos', '{"n": 10}'),
  (24, 'Recluta de Shibu', 'comun', 1, 'Cumple 8 misiones.', '', false, 'todas', false, 'misiones', '{"n": 8}'),
  (25, 'Sin miedo', 'comun', 1, 'Cumple 2 misiones difíciles.', '', false, 'todas', false, 'misiones', '{"n": 2, "nivel": 3}'),
  (26, 'Diez fichas', 'comun', 1, 'Juega 10 partidas.', '', false, 'todas', false, 'partidas', '{"n": 10}'),
  (27, 'Tres antojos', 'comun', 1, 'Canjea 3 premios en la máquina.', '', false, 'todas', false, 'canjes', '{"n": 3}'),
  (28, 'Tres comodines', 'comun', 1, 'Compra 3 comodines.', 'La máquina guarda más que comida.', true, 'todas', false, 'comodines', '{"n": 3}'),
  (29, 'Diez cierres', 'comun', 1, 'Cierra 10 cajas.', '', false, 'cajeras', false, 'cierres', '{"n": 10}'),
  (30, 'Ramen viajero', 'comun', 1, 'Cobra 20 pedidos de delivery (propio o Yummy).', 'Ramen que sale de viaje.', true, 'cajeras', false, 'delivery', '{"n": 20}'),
  (31, 'Fábrica de ramen', 'poco', 2, 'Vende 400 ramen.', '', false, 'todas', false, 'unidades', '{"n": 400, "cat": "Ramen"}'),
  (32, 'Hokage LOVER', 'poco', 2, 'Vende 15 Hokage.', '', false, 'todas', false, 'unidades', '{"n": 15, "nombres": ["Hokage"]}'),
  (33, '¡Más de 9.000!', 'raro', 3, 'Vende más de $9.000 en total.', 'Tu nivel de ventas es de más de...', true, 'todas', false, 'ventas', '{"monto": 9000, "mas_de": true}'),
  (34, 'Que nadie tenga sed', 'poco', 2, 'Vende 500 bebidas.', 'Vasos y más vasos.', true, 'todas', false, 'unidades', '{"n": 500, "cat": "Bebidas"}'),
  (35, 'Dulce tentación', 'poco', 2, 'Vende 120 postres.', 'Muchos, muchos antojos dulces.', true, 'todas', false, 'unidades', '{"n": 120, "cat": "Postres"}'),
  (36, 'Los nueve tazones', 'poco', 2, 'Vende 5 de cada ramen de la carta.', 'Cada ramen, varias veces.', true, 'todas', false, 'cada', '{"n": 5, "cats": ["Ramen"]}'),
  (37, 'Carta completa', 'poco', 2, 'Vende 3 de cada plato de las 6 secciones de la carta (hoy son 34).', '', false, 'todas', false, 'cada', '{"n": 3, "cats": ["Entradas", "Ramen", "Sushi", "Especiales", "Postres", "Bebidas"]}'),
  (38, 'Ronda de ramen', 'poco', 2, 'Una comanda tuya con 5 ramen o más.', 'Una mesa con mucha, mucha hambre.', true, 'todas', false, 'comanda_unidades', '{"n": 5, "cat": "Ramen"}'),
  (39, 'Recuerdo de Ichiraku', 'poco', 2, 'Vende una Camisa, Pulsera o Llavero de la Tienda.', 'Algo de Ichiraku para llevar a casa.', true, 'todas', false, 'unidades', '{"n": 1, "nombres": ["Camisa", "Pulsera", "Llavero"]}'),
  (40, 'Pilar de la llama', 'comun', 1, 'Una comanda tuya con Rengoku y Pollo Kyojuro.', 'Dos platos, un mismo héroe.', true, 'todas', false, 'comanda_platos', '{"nombres": ["Rengoku", "Pollo Kyojuro"]}'),
  (41, 'Equipo 7', 'poco', 2, 'Vende Hokage, Kakashi y Jugo Sakura en un mismo turno.', 'El sensei, Sakura y el futuro Hokage, el mismo día.', true, 'todas', false, 'turno_platos', '{"nombres": ["Hokage", "Kakashi", "Jugo Sakura"]}'),
  (42, 'Nueve colas', 'poco', 2, 'Vende Kyubi en 9 turnos distintos.', 'Una cola por turno, hasta juntarlas todas.', true, 'todas', false, 'dias_con', '{"n": 9, "nombres": ["Kyubi"]}'),
  (43, 'Brillo propio', 'poco', 2, 'Gana 20 estrellas.', '', false, 'todas', false, 'estrellas', '{"n": 20}'),
  (44, 'Semana estelar', 'poco', 2, 'Gana estrellas en 3 turnos distintos de una misma semana (lunes a domingo).', 'Brilla varios días de la misma semana.', true, 'todas', false, 'estrellas_dias_semana', '{"n": 3}'),
  (45, 'Clientela fiel', 'poco', 2, '4 clientes distintos vuelven contigo.', '', false, 'todas', false, 'vuelven', '{"n": 4}'),
  (46, 'Mes sin nubes', 'poco', 2, 'Un mes con 8 opiniones o más en tus pedidos y ninguna de 1 o 2 estrellas.', 'Un mes entero de cielo despejado.', true, 'todas', false, 'opiniones_mes', '{"n": 8, "mala": 2}'),
  (47, 'Lluvia de sellos', 'poco', 2, 'Entrega 60 sellos de la tarjeta de puntos.', 'Tarjetas cada vez más llenas.', true, 'todas', false, 'sellos', '{"n": 60}'),
  (48, 'Equipo dango', 'poco', 2, 'Anota platos en 25 mesas de compañeras.', 'Como los dangos: juntas saben mejor.', true, 'meseras', false, 'mesas_companeras', '{"n": 25}'),
  (49, 'Tres zonas', 'poco', 2, 'Atiende mesas en Feria, Tokio y Edo en un mismo turno, 5 veces.', 'Un paseo por todo el local, varias veces.', true, 'meseras', false, 'zonas_turno', '{"n": 5, "areas": ["Feria", "Tokio", "Edo"]}'),
  (50, 'Aprendiz de Shibu', 'poco', 2, 'Cumple 25 misiones.', '', false, 'todas', false, 'misiones', '{"n": 25}'),
  (51, 'Mes activo', 'poco', 2, 'Cumple al menos una misión en 12 turnos de un mismo mes.', 'Shibu te ve muy seguido este mes.', true, 'todas', false, 'misiones_mes', '{"n": 12}'),
  (52, 'En el podio', 'poco', 2, 'Termina un mes entre las 3 primeras del Top maid.', '', false, 'meseras', false, 'top', '{"puesto": 3}'),
  (53, 'Duelo ganado', 'poco', 2, 'Gana un duelo del Control de consola.', 'Reta a una compañera... y gana.', true, 'todas', false, 'duelo', '{"n": 1}'),
  (54, 'Regalo de amiga', 'poco', 2, 'Regala un Cupcake para una amiga a una compañera.', 'Algo dulce para alguien del equipo.', true, 'todas', false, 'regalo', '{"n": 1}'),
  (55, 'Giro dorado', 'poco', 2, 'Saca la casilla x3 en la ruleta.', 'La ruleta tiene una casilla muy generosa.', true, 'todas', false, 'ruleta', '{"mult": 3}'),
  (56, 'Blackjack natural', 'poco', 2, 'Haz 21 con tus 2 primeras cartas.', 'Las dos primeras cartas lo dicen todo.', true, 'todas', false, 'bj_natural', '{"n": 1}'),
  (57, 'Racha de cartas', 'poco', 2, 'Gana 3 manos de blackjack seguidas.', 'La suerte se sienta contigo un rato.', true, 'todas', false, 'bj_racha', '{"n": 3}'),
  (58, 'Maestra del arcade', 'poco', 2, 'Gana al menos una vez en tragamonedas, ruleta y blackjack.', 'Tres juegos, tres victorias.', true, 'todas', false, 'arcade', '{}'),
  (59, 'Antojo divino', 'poco', 2, 'Canjea el Amaterasu en la máquina.', 'El premio más caro de la máquina.', true, 'todas', false, 'canje_plato', '{"nombres": ["Amaterasu"]}'),
  (60, 'Cinco antojos', 'poco', 2, 'Canjea 5 premios distintos en la máquina.', 'Prueba un poco de todo en la máquina.', true, 'todas', false, 'canjes_distintos', '{"n": 5}'),
  (62, 'Fin de semana cuadrado', 'poco', 2, 'Cierres de sábado y domingo del mismo fin de semana, los dos con diferencia menor a Ref 1 en el conteo a ciegas.', 'Los días más locos, la caja más tranquila.', true, 'cajeras', false, 'finde_cuadrado', '{"dif": 1}'),
  (63, 'Llaves de la caja', 'poco', 2, 'Cierra 25 cajas.', 'La caja ya te reconoce.', true, 'cajeras', false, 'cierres', '{"n": 25}'),
  (64, 'Ruta Ichiraku', 'poco', 2, 'Cobra 50 pedidos de delivery.', 'Muchos ramen de viaje.', true, 'cajeras', false, 'delivery', '{"n": 50}'),
  (65, 'Como en casa', 'poco', 2, 'Trabaja 30 turnos.', 'Ya te sabes el camino de memoria.', true, 'todas', false, 'turnos', '{"n": 30}'),
  (66, 'Mil tazones', 'raro', 3, 'Vende 1.000 ramen.', '', false, 'todas', false, 'unidades', '{"n": 1000, "cat": "Ramen"}'),
  (67, 'Noche de ramen', 'raro', 3, 'Vende 30 ramen en un mismo turno.', '', false, 'todas', false, 'turno_unidades', '{"n": 30, "cat": "Ramen"}'),
  (68, 'Tazón gigante', 'raro', 3, 'Vende 80 ramen grandes.', 'Los grandes pesan más... en el marcador.', true, 'todas', false, 'unidades', '{"n": 80, "cat": "Ramen", "grande": true}'),
  (69, 'Especialista', 'raro', 3, 'Vende 200 especiales.', 'Amaterasu, Kyubi y compañía, muchas veces.', true, 'todas', false, 'unidades', '{"n": 200, "cat": "Especiales"}'),
  (70, 'Maestra del roll', 'raro', 3, 'Vende 100 sushis.', 'Rolls y más rolls.', true, 'todas', false, 'unidades', '{"n": 100, "cat": "Sushi"}'),
  (71, 'Pastelería Ichiraku', 'raro', 3, 'Vende 300 postres.', 'Ya pareces la pastelera de la casa.', true, 'todas', false, 'unidades', '{"n": 300, "cat": "Postres"}'),
  (72, 'Un mar de bebidas', 'raro', 3, 'Vende 1.500 bebidas.', 'Vasos, vasos y más vasos.', true, 'todas', false, 'unidades', '{"n": 1500, "cat": "Bebidas"}'),
  (73, 'Mesa banquete', 'raro', 3, 'Una comanda tuya con entrada, ramen, sushi, especial, postre y bebida.', 'Una sola mesa que lo prueba todo.', true, 'todas', false, 'comanda_secciones', '{"cats": ["Entradas", "Ramen", "Sushi", "Especiales", "Postres", "Bebidas"]}'),
  (74, 'Doble Hokage', 'raro', 3, 'Una comanda tuya con 2 Hokage o más.', 'Dos líderes en la misma mesa.', true, 'todas', false, 'comanda_unidades', '{"n": 2, "nombres": ["Hokage"]}'),
  (75, 'Sombrero de paja', 'raro', 3, 'Una comanda tuya con Luffy, Sanji y Chilly D Ace.', 'Media tripulación en una sola mesa.', true, 'todas', false, 'comanda_platos', '{"nombres": ["Luffy", "Sanji", "Chilly D Ace"]}'),
  (76, 'Maratón de ramen', 'raro', 3, 'Vende los 9 ramen en un mismo turno.', 'Todos los tazones en un solo día.', true, 'todas', false, 'turno_todos', '{"cat": "Ramen"}'),
  (77, 'Cielo estrellado', 'raro', 3, 'Gana 50 estrellas.', '', false, 'todas', false, 'estrellas', '{"n": 50}'),
  (78, 'Semana brillante', 'raro', 3, 'Gana 8 estrellas en una misma semana (lunes a domingo).', 'Una semana llena de estrellas.', true, 'todas', false, 'estrellas_semana', '{"n": 8}'),
  (79, 'Cliente número diez', 'raro', 3, 'Abre la comanda de un cliente registrado en su 10.ª visita a Ichiraku.', 'Una visita muy redonda.', true, 'todas', false, 'visita', '{"n": 10}'),
  (80, 'Diez días de oro', 'raro', 3, 'El local pasa la meta 10 días seguidos y trabajaste al menos 6 de ellos.', 'Días seguidos en que todo sale bien.', true, 'todas', false, 'meta_seguidos', '{"n": 10, "trabajo": 6}'),
  (81, 'Día perfecto', 'raro', 3, 'Cumple las 3 misiones del día: fácil, media y difícil.', '', false, 'todas', false, 'dia_perfecto', '{"n": 1}'),
  (82, 'Mano derecha de Shibu', 'raro', 3, 'Cumple 60 misiones.', 'Shibu ya casi te respeta. Casi.', true, 'todas', false, 'misiones', '{"n": 60}'),
  (83, 'Racha de diez', 'raro', 3, '10 turnos seguidos con al menos una misión cumplida.', 'Shibu no te ve fallar.', true, 'todas', false, 'racha_misiones', '{"n": 10}'),
  (84, 'Remontada', 'raro', 3, 'Termina un mes en el podio del Top maid después de quedar fuera el mes anterior.', 'De afuera del podio... para adentro.', true, 'meseras', false, 'remontada', '{"n": 1}'),
  (85, 'Tres iguales', 'raro', 3, 'Saca 3 símbolos iguales en la tragamonedas.', 'Cuando la tragamonedas se alinea.', true, 'todas', false, 'tres_iguales', '{"n": 1}'),
  (86, 'Caja zen', 'raro', 3, '5 cierres seguidos con diferencia menor a Ref 1 en el conteo a ciegas.', '', false, 'cajeras', false, 'cierres_seguidos', '{"n": 5, "dif": 1}'),
  (87, 'Quince al céntimo', 'raro', 3, '15 cierres con diferencia menor a Ref 0,10 en el conteo a ciegas.', 'Exacta, una y otra vez.', true, 'cajeras', false, 'cierres_dif', '{"n": 15, "dif": 0.1}'),
  (88, 'Veterana de caja', 'raro', 3, 'Cierra 60 cajas.', 'Muchos, muchos cierres.', true, 'cajeras', false, 'cierres', '{"n": 60}'),
  (89, 'Cien despachos', 'raro', 3, 'Cobra 100 pedidos de delivery.', 'Ichiraku llega lejos.', true, 'cajeras', false, 'delivery', '{"n": 100}'),
  (90, 'Toda una sempai', 'raro', 3, 'Trabaja 100 turnos.', 'Ya las nuevas te piden consejos.', true, 'todas', false, 'turnos', '{"n": 100}'),
  (91, 'Sé la Top maid del mes', 'legendario', 5, 'Termina un mes en el puesto 1 del Top maid (con empate, lo ganan las dos).', '', false, 'meseras', false, 'top', '{"puesto": 1}'),
  (92, 'Heredera de Teuchi', 'legendario', 5, 'Vende 3.000 ramen.', '', false, 'todas', false, 'unidades', '{"n": 3000, "cat": "Ramen"}'),
  (93, 'Voluntad de fuego', 'legendario', 5, 'Vende 100 Hokage.', 'El sombrero de Hokage, una y otra vez.', true, 'todas', false, 'unidades', '{"n": 100, "nombres": ["Hokage"]}'),
  (94, 'Maestra de la carta', 'legendario', 5, 'Vende 40 de cada plato de las 6 secciones de la carta.', 'Cada plato de la carta, muchas veces.', true, 'todas', false, 'cada', '{"n": 40, "cats": ["Entradas", "Ramen", "Sushi", "Especiales", "Postres", "Bebidas"]}'),
  (95, 'Constelación Ichiraku', 'legendario', 5, 'Gana 120 estrellas.', '', false, 'todas', false, 'estrellas', '{"n": 120}'),
  (96, 'Imán de clientes', 'legendario', 5, '30 clientes distintos vuelven contigo.', 'Medio Ichiraku vuelve por ti.', true, 'todas', false, 'vuelven', '{"n": 30}'),
  (97, 'Alma del equipo', 'legendario', 5, 'Anota platos en 120 mesas de compañeras.', 'Siempre estás cuando el equipo te necesita.', true, 'meseras', false, 'mesas_companeras', '{"n": 120}'),
  (98, 'Shibu se rinde', 'legendario', 5, 'Cumple 200 misiones.', '', false, 'todas', false, 'misiones', '{"n": 200}'),
  (99, 'Mes de caja perfecta', 'legendario', 5, 'Un mes con 15 cierres o más, todos con diferencia menor a Ref 1 en el conteo a ciegas.', '', false, 'cajeras', false, 'mes_caja', '{"n": 15, "dif": 1}'),
  (100, 'Sala de trofeos', 'legendario', 5, 'Gana 60 logros.', 'Tu vitrina ya no cabe en la tablet.', true, 'todas', false, 'logros', '{"n": 60}'),
  (101, 'A tiempo', 'comun', 1, 'Llega a tiempo en 15 turnos.', '', false, 'todas', true, 'asistencia', '{"n": 15, "que": "a_tiempo"}'),
  (102, 'Recarga completa', 'comun', 1, 'Marca la salida y el regreso de tu descanso en 15 turnos.', 'Hasta las heroínas recargan energía.', true, 'todas', true, 'asistencia', '{"n": 15, "que": "descanso"}'),
  (103, 'Tren bala', 'poco', 2, '40 turnos seguidos sin llegar tarde.', '', false, 'todas', true, 'asistencia', '{"n": 40, "que": "racha_puntual"}'),
  (104, 'Trimestre puntual', 'raro', 3, '3 meses seguidos sin llegar tarde ni faltar (mínimo 18 turnos cada mes).', '', false, 'todas', true, 'asistencia', '{"meses": 3, "minimo": 18, "que": "trimestre"}')

on conflict (id) do update set nombre = excluded.nombre, rareza = excluded.rareza, puntos = excluded.puntos, condicion = excluded.condicion,
  pista = excluded.pista, misterioso = excluded.misterioso, para = excluded.para, pausa = excluded.pausa, tipo = excluded.tipo,
  params = excluded.params, updated_at = now()
  where (log_catalogo.nombre, log_catalogo.rareza, log_catalogo.puntos, log_catalogo.condicion, log_catalogo.pista, log_catalogo.misterioso,
         log_catalogo.para, log_catalogo.pausa, log_catalogo.tipo, log_catalogo.params)
        is distinct from (excluded.nombre, excluded.rareza, excluded.puntos, excluded.condicion, excluded.pista, excluded.misterioso,
                          excluded.para, excluded.pausa, excluded.tipo, excluded.params);

-- Desde cuándo cuentan: el momento en que se instalaron, guardado una sola vez (al volver a aplicar este archivo no cambia)
insert into public.pos_kv (key, value) values ('logros', jsonb_build_object('desde', now()))
on conflict (key) do update set value = jsonb_build_object('desde', now()) || coalesce(public.pos_kv.value, '{}'::jsonb), updated_at = now()
  where public.pos_kv.value is null or not (public.pos_kv.value ? 'desde');

-- ---------------------------------------------------------------- Ayudantes
-- Los logros que le faltan a una persona: los que no están en pausa, los de su grupo (meseras o cajeras) y los que no ganó
create or replace function public.log_pendientes(p_emp bigint) returns setof public.log_catalogo
language sql stable security definer set search_path = public as $$
  select c.* from public.log_catalogo c
  where not c.pausa and (c.para = 'todas' or c.para = public.mis_grupo(p_emp))
    and not exists (select 1 from public.log_ganados g where g.employee_id = p_emp and g.logro_id = c.id) $$;

-- La diferencia del conteo a ciegas de un cierre, en Ref: el primer conteo del efectivo ($ y Bs, el que se guarda antes de
-- ver lo esperado) contra lo esperado en ese momento, los Bs a la tasa de ese día. Null si no hubo conteo a ciegas o si
-- quedó sin contar algo que tenía dinero esperado (así un cierre sin contar no gana)
create or replace function public.log_dif_ciega(p_conteo jsonb, p_esperado jsonb, p_tasa numeric) returns numeric
language sql immutable set search_path = public as $$
  select case
    when jsonb_typeof(p_conteo) is distinct from 'object' then null
    when exists (select 1 from unnest(array['efectivo_usd', 'efectivo_bs']) k
                 where jsonb_typeof(p_conteo -> k) is distinct from 'number'
                   and abs(coalesce(case when jsonb_typeof(p_esperado -> k) = 'number' then (p_esperado ->> k)::numeric end, 0)) >= 0.01) then null
    else abs(coalesce(case when jsonb_typeof(p_conteo -> 'efectivo_usd') = 'number' then (p_conteo ->> 'efectivo_usd')::numeric end, 0)
             - coalesce(case when jsonb_typeof(p_esperado -> 'efectivo_usd') = 'number' then (p_esperado ->> 'efectivo_usd')::numeric end, 0))
       + (select case when b < 0.005 then 0 else b / nullif(p_tasa, 0) end
          from (select abs(coalesce(case when jsonb_typeof(p_conteo -> 'efectivo_bs') = 'number' then (p_conteo ->> 'efectivo_bs')::numeric end, 0)
                           - coalesce(case when jsonb_typeof(p_esperado -> 'efectivo_bs') = 'number' then (p_esperado ->> 'efectivo_bs')::numeric end, 0)) as b) z)
  end $$;

-- ¿Ya lo cumplió? [lleva, pide]; con «mas_de», hay que pasar el número (¡Más de 9.000!)
create or replace function public.log_cumple(p_params jsonb, p_par jsonb) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(jsonb_typeof(p_par -> 0) = 'number' and jsonb_typeof(p_par -> 1) = 'number' and (p_par ->> 1)::numeric > 0
     and case when coalesce((p_params ->> 'mas_de')::boolean, false) then (p_par ->> 0)::numeric > (p_par ->> 1)::numeric
              else (p_par ->> 0)::numeric >= (p_par ->> 1)::numeric end, false) $$;

-- Los días de turno que trabajó desde p_desde: anotó algo que se cobró o cobró una cuenta (un premio de la máquina no
-- cuenta), como mis_dias_trabajados
create or replace function public.log_trabajo(p_emp bigint, p_desde timestamptz) returns table (dia date)
language sql stable security definer set search_path = public as $$
  select public.pos_dia_turno(o.closed_at) from public.pos_items i join public.pos_orders o on o.id = i.order_id
  where i.created_by = p_emp and i.created_at >= p_desde - interval '1 day' and i.status <> 'anulado' and i.unit_price > 0
    and o.status = 'cobrada' and not coalesce(o.premio, false) and o.closed_at >= p_desde
  union
  select public.pos_dia_turno(o.closed_at) from public.pos_orders o
  where o.closed_by = p_emp and o.status = 'cobrada' and not coalesce(o.premio, false) and o.closed_at >= p_desde $$;

-- El primer día de turno entero desde que empezaron los logros (los de la meta del local se cuentan por días enteros)
create or replace function public.log_dia_inicio() returns date
language sql stable security definer set search_path = public as $$
  select case when public.mis_turno_ini(public.pos_dia_turno(d)) >= d then public.pos_dia_turno(d) else public.pos_dia_turno(d) + 1 end
  from (select public.log_desde() d) z where z.d < 'infinity'::timestamptz $$;

-- Guarda si el local pasó la meta en los días que ya terminaron (10 por vuelta como mucho; el de hoy se mira en vivo)
create or replace function public.log_dias_llenar() returns void
language plpgsql security definer set search_path = public as $$
declare d date; m jsonb; ini date := public.log_dia_inicio(); n int := 0;
begin
  if ini is null then return; end if;
  for d in select g::date from generate_series(ini::timestamp, (public.mis_hoy() - 1)::timestamp, interval '1 day') g
           where not exists (select 1 from public.log_dias x where x.fecha = g::date) order by 1 loop
    exit when n >= 10;
    m := public.meta_dia(d);
    insert into public.log_dias (fecha, vendido, meta, paso)
    values (d, coalesce((m ->> 'vendido')::numeric, 0), (m ->> 'meta')::numeric,
            (m ->> 'meta') is not null and coalesce((m ->> 'vendido')::numeric, 0) >= (m ->> 'meta')::numeric)
    on conflict (fecha) do nothing;
    n := n + 1;
  end loop;
end $$;

-- ---------------------------------------------------------------- Medir
-- Cuánto lleva de cada logro que le falta: {"<id>": [lleva, pide], …}. Todo desde que empezaron los logros (log_desde), con
-- consultas por grupo de logros (las ventas, los clientes, las estrellas, las misiones, el Top maid, la caja, los juegos, la
-- máquina y los turnos): cada grupo se mide solo si le falta alguno de ese grupo, y si un grupo falla, los demás siguen
-- (queda «_falla_<grupo>» con el error). Lo que vendió es lo de las mesas que abrió (mis_items_rango, la regla de las
-- misiones y de «Mis ventas»); un logro «en una comanda», «en un mismo turno» o «en una semana» lleva su mejor marca.
create or replace function public.log_medir(p_emp bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_desde timestamptz := public.log_desde(); v_d0 date; v_dini date; v_hoy date := public.mis_hoy(); v_res jsonb := '{}'::jsonb; v_parte jsonb; v_tipos text[];
begin
  if v_desde > now() then return v_res; end if;
  v_d0 := public.pos_dia_turno(v_desde); v_dini := public.log_dia_inicio();
  select array_agg(distinct p.tipo) into v_tipos from public.log_pendientes(p_emp) p;
  if v_tipos is null then return v_res; end if;

  -- 1) Ventas: unidades, de cada plato, en una comanda, en un mismo turno, entre fechas y el total vendido
  if v_tipos && array['comandas', 'unidades', 'ventas', 'cada', 'comanda_unidades', 'comanda_platos', 'comanda_secciones',
                    'turno_unidades', 'turno_platos', 'turno_todos', 'dias_con', 'unidades_fechas'] then
    begin
      with v as materialized (
             select i.order_id, i.qty, i.monto, i.nombre, i.cat, i.fecha, coalesce(i.variant, '') ilike 'gr%' as gr
             from public.mis_items_rango(p_emp, v_d0, v_hoy) i where i.cerrada >= v_desde),
           c as materialized (
             select p.id, p.tipo, p.params, coalesce((p.params ->> 'n')::numeric, 1) as n, p.params ->> 'cat' as cat,
                    coalesce((p.params ->> 'grande')::boolean, false) as grande,
                    array(select jsonb_array_elements_text(coalesce(p.params -> 'nombres', '[]'::jsonb))) as nombres,
                    array(select jsonb_array_elements_text(coalesce(p.params -> 'cats', '[]'::jsonb))) as cats
             from public.log_pendientes(p_emp) p),
           -- lo vendido por plato, y por plato y día de turno (se cuentan una vez y cada logro lee de aquí)
           vp as materialized (select v.cat, v.nombre, v.gr, sum(v.qty) as q from v group by 1, 2, 3),
           vd as materialized (select v.fecha, v.cat, v.nombre, v.gr, sum(v.qty) as q from v group by 1, 2, 3, 4),
           -- la carta de hoy (los platos disponibles), para «de cada plato de la carta»
           carta as (select k.name as cat, d.name as nombre from public.dishes d join public.categories k on k.id = d.category_id
                     where d.available and not coalesce(k.es_extra, false))
      -- (un plato cuenta para un logro por su sección «cat», por su nombre «nombres», como en la carta, y si es grande «grande»)
      select coalesce(jsonb_object_agg(z.id, z.par), '{}'::jsonb) into v_parte from (
        select c.id, jsonb_build_array((select count(distinct v.order_id) from v), c.n) as par from c where c.tipo = 'comandas'
        union all
        select c.id, jsonb_build_array((select coalesce(sum(vp.q), 0) from vp where (c.cat is null or vp.cat = c.cat)
               and (cardinality(c.nombres) = 0 or vp.nombre = any (c.nombres)) and (not c.grande or vp.gr)), c.n)
        from c where c.tipo = 'unidades'
        union all
        select c.id, jsonb_build_array((select coalesce(round(sum(v.monto), 2), 0) from v), coalesce((c.params ->> 'monto')::numeric, 0))
        from c where c.tipo = 'ventas'
        union all
        -- de cada plato de la lista (o de la carta de hoy en esas secciones): cuántos platos ya llegaron a n
        select c.id, jsonb_build_array(count(*) filter (where s.q >= c.n), count(*))
        from c cross join lateral (
          select y.nombre, coalesce((select sum(vp.q) from vp where vp.nombre = y.nombre), 0) as q
          from (select unnest(c.nombres) as nombre union select carta.nombre from carta where carta.cat = any (c.cats)) y) s
        where c.tipo = 'cada' group by c.id, c.n
        union all
        -- en una sola comanda (la mejor)
        select c.id, jsonb_build_array(coalesce((select max(t.q) from (select sum(v.qty) as q from v where (c.cat is null or v.cat = c.cat)
               and (cardinality(c.nombres) = 0 or v.nombre = any (c.nombres)) and (not c.grande or v.gr) group by v.order_id) t), 0), c.n)
        from c where c.tipo = 'comanda_unidades'
        union all
        select c.id, jsonb_build_array(coalesce((select max(t.k) from (select count(distinct v.nombre) as k from v
               where v.nombre = any (c.nombres) group by v.order_id) t), 0), cardinality(c.nombres))
        from c where c.tipo = 'comanda_platos'
        union all
        select c.id, jsonb_build_array(coalesce((select max(t.k) from (select count(distinct v.cat) as k from v
               where v.cat = any (c.cats) group by v.order_id) t), 0), cardinality(c.cats))
        from c where c.tipo = 'comanda_secciones'
        union all
        -- en un mismo turno (el mejor)
        select c.id, jsonb_build_array(coalesce((select max(t.q) from (select sum(vd.q) as q from vd where (c.cat is null or vd.cat = c.cat)
               and (cardinality(c.nombres) = 0 or vd.nombre = any (c.nombres)) and (not c.grande or vd.gr) group by vd.fecha) t), 0), c.n)
        from c where c.tipo = 'turno_unidades'
        union all
        select c.id, jsonb_build_array(coalesce((select max(t.k) from (select count(distinct vd.nombre) as k from vd
               where vd.nombre = any (c.nombres) group by vd.fecha) t), 0), cardinality(c.nombres))
        from c where c.tipo = 'turno_platos'
        union all
        -- todos los platos de la carta de esa sección en un mismo turno
        select c.id, jsonb_build_array(coalesce((select max(t.k) from (select count(distinct vd.nombre) as k from vd
               where vd.cat = c.cat and vd.nombre in (select carta.nombre from carta where carta.cat = c.cat) group by vd.fecha) t), 0),
               (select count(*) from carta where carta.cat = c.cat))
        from c where c.tipo = 'turno_todos'
        union all
        select c.id, jsonb_build_array((select count(distinct vd.fecha) from vd where (c.cat is null or vd.cat = c.cat)
               and (cardinality(c.nombres) = 0 or vd.nombre = any (c.nombres)) and (not c.grande or vd.gr)), c.n)
        from c where c.tipo = 'dias_con'
        union all
        -- entre dos fechas del año (las del mismo año juntas)
        select c.id, jsonb_build_array(coalesce((select max(t.q) from (select sum(vd.q) as q from vd
               where (c.cat is null or vd.cat = c.cat) and (cardinality(c.nombres) = 0 or vd.nombre = any (c.nombres)) and (not c.grande or vd.gr)
                 and extract(month from vd.fecha) = (c.params ->> 'mes')::int
                 and extract(day from vd.fecha) between (c.params ->> 'dia_desde')::int and (c.params ->> 'dia_hasta')::int
               group by extract(year from vd.fecha)) t), 0), c.n)
        from c where c.tipo = 'unidades_fechas') z;
      v_res := v_res || v_parte;
    exception when others then v_res := v_res || jsonb_build_object('_falla_ventas', sqlerrm);
    end;
  end if;

  -- 2) Clientes y mesas: los que vuelven con ella, la visita número 10, los clientes nuevos, los sellos, las cuentas
  --    divididas, las mesas de compañeras y las zonas del local
  if v_tipos && array['vuelven', 'visita', 'clientes_nuevos', 'sellos', 'divididas', 'mesas_companeras', 'mesas_zonas', 'zonas_turno'] then
    begin
      with c as materialized (
             select p.id, p.tipo, p.params, coalesce((p.params ->> 'n')::numeric, 1) as n,
                    array(select jsonb_array_elements_text(coalesce(p.params -> 'areas', '[]'::jsonb))) as areas
             from public.log_pendientes(p_emp) p),
           -- las cuentas que ella abrió (toda la mesa es de quien la abrió) y se cobraron
           mias as materialized (
             select o.id, o.customer_id, o.table_id, o.split, public.pos_dia_turno(o.closed_at) as dia
             from public.pos_orders o
             where o.opened_by = p_emp and o.status = 'cobrada' and not coalesce(o.premio, false) and o.closed_at >= v_desde)
      select coalesce(jsonb_object_agg(z.id, z.par), '{}'::jsonb) into v_parte from (
        -- un cliente que ella atendió vuelve otro día y lo atiende ella
        select c.id, jsonb_build_array((select count(distinct t.customer_id) from (select m.customer_id, m.dia,
               min(m.dia) over (partition by m.customer_id) as primero from mias m where m.customer_id is not null) t where t.dia > t.primero), c.n) as par
        from c where c.tipo = 'vuelven'
        union all
        -- abrió la comanda de un cliente en su visita número n a Ichiraku (sus días con una cuenta cobrada, con toda su historia)
        select c.id, jsonb_build_array((select count(*) from (
                 select k.customer_id, k.dia, dense_rank() over (partition by k.customer_id order by k.dia) as num
                 from (select distinct o.customer_id, public.pos_dia_turno(o.closed_at) as dia from public.pos_orders o
                       where o.status = 'cobrada' and o.customer_id in (select m.customer_id from mias m where m.customer_id is not null)) k) n
               join (select distinct m.customer_id, m.dia from mias m where m.customer_id is not null) m on m.customer_id = n.customer_id and m.dia = n.dia
               where n.num = c.n), 1)
        from c where c.tipo = 'visita'
        union all
        -- clientes registrados desde el inicio, en una cuenta de ese mismo día que ella abrió o cobró
        select c.id, jsonb_build_array((select count(distinct k.id) from public.customers k join public.pos_orders o on o.customer_id = k.id
               where k.created_at >= v_desde and o.status = 'cobrada' and (o.opened_by = p_emp or o.closed_by = p_emp)
                 and public.pos_dia_turno(o.closed_at) = public.pos_dia_turno(k.created_at)), c.n)
        from c where c.tipo = 'clientes_nuevos'
        union all
        -- sellos de la tarjeta de puntos en cuentas que ella abrió o cobró
        select c.id, jsonb_build_array((select count(*) from public.pos_orders o where o.sello and o.status = 'cobrada' and o.closed_at >= v_desde
               and (o.opened_by = p_emp or o.closed_by = p_emp)), c.n)
        from c where c.tipo = 'sellos'
        union all
        select c.id, jsonb_build_array((select count(*) from mias m where coalesce((m.split ->> 'n')::int, 0) >= 2), c.n)
        from c where c.tipo = 'divididas'
        union all
        -- mesas que abrió otra en las que ella anotó platos
        select c.id, jsonb_build_array((select count(distinct o.id) from public.pos_items i join public.pos_orders o on o.id = i.order_id
               where i.created_by = p_emp and i.created_at >= v_desde and i.status <> 'anulado' and i.unit_price > 0
                 and o.status = 'cobrada' and o.kind = 'mesa' and o.opened_by <> p_emp and o.closed_at >= v_desde), c.n)
        from c where c.tipo = 'mesas_companeras'
        union all
        select c.id, jsonb_build_array((select count(distinct t.id) from mias m join public.pos_tables t on t.id = m.table_id
               where t.active and t.area = any (c.areas)),
               (select count(*) from public.pos_tables t where t.active and t.area = any (c.areas)))
        from c where c.tipo = 'mesas_zonas'
        union all
        select c.id, jsonb_build_array((select count(*) from (select m.dia from mias m join public.pos_tables t on t.id = m.table_id
               where t.area = any (c.areas) group by m.dia having count(distinct t.area) = cardinality(c.areas)) d), c.n)
        from c where c.tipo = 'zonas_turno') z;
      v_res := v_res || v_parte;
    exception when others then v_res := v_res || jsonb_build_object('_falla_clientes', sqlerrm);
    end;
  end if;

  -- 3) Estrellas (las de los clientes, como en su carnet: +1 por opinión de 4 o 5 en una mesa que atendió, hasta 2 por día)
  --    y opiniones del mes en las mesas que abrió
  if v_tipos && array['estrellas', 'estrellas_semana', 'estrellas_dias_semana', 'opiniones_mes'] then
    begin
      with c as materialized (select p.id, p.tipo, p.params, coalesce((p.params ->> 'n')::numeric, 1) as n from public.log_pendientes(p_emp) p),
           ops as materialized (
             select o.order_id, o.rating, coalesce(o.answered_at, o.updated_at, o.created_at) as at from public.opiniones o
             where o.rating is not null and o.order_id in (select i.order_id from public.pos_items i
               where i.created_by = p_emp and i.created_at >= v_desde - interval '1 day' and i.status <> 'anulado')),
           f as (select ops.order_id, ops.at, case when ops.rating >= 4 then 1 when ops.rating <= 2 then -1 else 0 end as d
                 from ops where p_emp = any (public.opinion_atendieron(ops.order_id))),
           t as (select f.at, case when f.d > 0 and row_number() over (partition by (f.at at time zone 'America/Caracas')::date, f.d > 0
                                                                       order by f.at, f.order_id) > 2 then 0 else f.d end as d from f),
           g as materialized (select public.pos_dia_turno(t.at) as dia from t where t.d > 0 and t.at >= v_desde),
           om as (select (date_trunc('month', o.answered_at at time zone 'America/Caracas'))::date as mes, o.rating
                  from public.opiniones o join public.pos_orders po on po.id = o.order_id
                  where po.opened_by = p_emp and o.rating is not null and o.created_at >= v_desde - interval '1 day' and o.answered_at >= v_desde)
      select coalesce(jsonb_object_agg(z.id, z.par), '{}'::jsonb) into v_parte from (
        select c.id, jsonb_build_array((select count(*) from g), c.n) as par from c where c.tipo = 'estrellas'
        union all
        select c.id, jsonb_build_array(coalesce((select max(w.k) from (select count(*) as k from g group by date_trunc('week', g.dia::timestamp)) w), 0), c.n)
        from c where c.tipo = 'estrellas_semana'
        union all
        select c.id, jsonb_build_array(coalesce((select max(w.k) from (select count(distinct g.dia) as k from g group by date_trunc('week', g.dia::timestamp)) w), 0), c.n)
        from c where c.tipo = 'estrellas_dias_semana'
        union all
        -- meses ya terminados con n opiniones o más en sus mesas y ninguna de «mala» estrellas o menos
        select c.id, jsonb_build_array((select count(*) from (select om.mes, count(*) as k, count(*) filter (where om.rating <= coalesce((c.params ->> 'mala')::int, 2)) as malas
               from om group by om.mes) m
               where m.mes < date_trunc('month', now() at time zone 'America/Caracas')::date and m.k >= c.n and m.malas = 0), 1)
        from c where c.tipo = 'opiniones_mes') z;
      v_res := v_res || v_parte;
    exception when others then v_res := v_res || jsonb_build_object('_falla_estrellas', sqlerrm);
    end;
  end if;

  -- 4) Misiones cumplidas (mis_logros: las del día, la extra y las de las cartas; las difíciles son las de nivel 3)
  if v_tipos && array['misiones', 'dia_perfecto', 'misiones_mes', 'racha_misiones'] then
    begin
      with c as materialized (select p.id, p.tipo, p.params, coalesce((p.params ->> 'n')::numeric, 1) as n from public.log_pendientes(p_emp) p),
           l as materialized (
             select l.fecha, l.nivel as slot, coalesce(p.nivel, case when l.nivel between 1 and 3 then l.nivel end) as nivel
             from public.mis_logros l
             left join public.mis_personal p on p.employee_id = l.employee_id and p.fecha = l.fecha and p.slot = l.nivel and l.nivel >= 10
             where l.employee_id = p_emp and l.at >= v_desde)
      select coalesce(jsonb_object_agg(z.id, z.par), '{}'::jsonb) into v_parte from (
        select c.id, jsonb_build_array((select count(*) from l where not c.params ? 'nivel' or l.nivel = (c.params ->> 'nivel')::int), c.n) as par
        from c where c.tipo = 'misiones'
        union all
        -- días con las 3 del día cumplidas (fácil, media y difícil)
        select c.id, jsonb_build_array((select count(*) from (select l.fecha from l where l.slot between 1 and 3 group by l.fecha
               having count(distinct l.slot) = 3) d), c.n)
        from c where c.tipo = 'dia_perfecto'
        union all
        select c.id, jsonb_build_array(coalesce((select max(m.k) from (select count(distinct l.fecha) as k from l
               group by date_trunc('month', l.fecha::timestamp)) m), 0), c.n)
        from c where c.tipo = 'misiones_mes'
        union all
        -- turnos seguidos (los que trabajó; sus días libres no cortan) con al menos una misión cumplida: la racha más larga
        select c.id, jsonb_build_array(coalesce((select max(t.k) from (select count(*) as k from (
                 select s.con, sum(case when s.con then 0 else 1 end) over (order by s.dia) as grupo
                 from (select w.dia, exists (select 1 from l where l.fecha = w.dia) as con
                       from (select lt.dia from public.log_trabajo(p_emp, v_desde) lt union select l.fecha from l) w) s) q
               where q.con group by q.grupo) t), 0), c.n)
        from c where c.tipo = 'racha_misiones') z;
      v_res := v_res || v_parte;
    exception when others then v_res := v_res || jsonb_build_object('_falla_misiones', sqlerrm);
    end;
  end if;

  -- 5) Top maid: el podio de cada mes queda en mis_top_premios cuando se reparte (al empezar el mes siguiente)
  if v_tipos && array['top', 'remontada'] then
    begin
      with c as materialized (select p.id, p.tipo, p.params from public.log_pendientes(p_emp) p)
      select coalesce(jsonb_object_agg(z.id, z.par), '{}'::jsonb) into v_parte from (
        select c.id, jsonb_build_array((select count(*) from public.mis_top_premios t where t.employee_id = p_emp and t.at >= v_desde
               and t.puesto <= coalesce((c.params ->> 'puesto')::int, 3)), 1) as par
        from c where c.tipo = 'top'
        union all
        -- en el podio un mes en que el anterior hubo podio, ella sumó puntos de misiones y no quedó entre las 3
        select c.id, jsonb_build_array((select count(*) from public.mis_top_premios t where t.employee_id = p_emp and t.at >= v_desde and t.puesto <= 3
               and exists (select 1 from public.mis_top_premios a where a.mes = (t.mes - interval '1 month')::date)
               and not exists (select 1 from public.mis_top_premios a where a.mes = (t.mes - interval '1 month')::date and a.employee_id = p_emp and a.puesto <= 3)
               and exists (select 1 from public.mis_logros l where l.employee_id = p_emp and l.nivel <= 3 and l.puntos > 0
                           and l.fecha >= (t.mes - interval '1 month')::date and l.fecha < t.mes)), 1)
        from c where c.tipo = 'remontada') z;
      v_res := v_res || v_parte;
    exception when others then v_res := v_res || jsonb_build_object('_falla_top', sqlerrm);
    end;
  end if;

  -- 6) Caja: los cierres que hizo, su conteo a ciegas y los delivery que cobró
  if v_tipos && array['cierres', 'cierres_dif', 'cierres_seguidos', 'finde_cuadrado', 'mes_caja', 'delivery'] then
    begin
      with c as materialized (select p.id, p.tipo, p.params, coalesce((p.params ->> 'n')::numeric, 1) as n,
                                     coalesce((p.params ->> 'dif')::numeric, 1) as dif from public.log_pendientes(p_emp) p),
           s as materialized (
             select s.id, s.closed_at, public.pos_dia_turno(s.opened_at) as dia,
                    public.log_dif_ciega(s.blind_count, s.blind_expected,
                      (select rt.eur from public.pos_rates rt where rt.rate_date <= (s.closed_at at time zone 'America/Caracas')::date
                       order by rt.rate_date desc limit 1)) as dif
             from public.pos_sessions s where s.closed_by = p_emp and s.status = 'cerrada' and s.closed_at >= v_desde)
      select coalesce(jsonb_object_agg(z.id, z.par), '{}'::jsonb) into v_parte from (
        select c.id, jsonb_build_array((select count(*) from s), c.n) as par from c where c.tipo = 'cierres'
        union all
        select c.id, jsonb_build_array((select count(*) from s where s.dif < c.dif), c.n) from c where c.tipo = 'cierres_dif'
        union all
        -- cierres seguidos (los suyos, en orden) con diferencia menor: la racha más larga
        select c.id, jsonb_build_array(coalesce((select max(t.k) from (select count(*) as k from (
                 select coalesce(s.dif < c.dif, false) as ok, sum(case when s.dif < c.dif then 0 else 1 end) over (order by s.closed_at, s.id) as grupo from s) q
               where q.ok group by q.grupo) t), 0), c.n)
        from c where c.tipo = 'cierres_seguidos'
        union all
        -- un sábado y el domingo siguiente (días de turno) con cierres suyos, todos con diferencia menor
        select c.id, jsonb_build_array((select count(*) from (select s.dia, bool_and(coalesce(s.dif < c.dif, false)) as ok from s group by s.dia) d
               where d.ok and extract(isodow from d.dia) = 6
                 and exists (select 1 from s s2 where s2.dia = d.dia + 1)
                 and not exists (select 1 from s s2 where s2.dia = d.dia + 1 and not coalesce(s2.dif < c.dif, false))), 1)
        from c where c.tipo = 'finde_cuadrado'
        union all
        -- un mes ya terminado con n cierres o más, todos con diferencia menor
        select c.id, jsonb_build_array((select count(*) from (select date_trunc('month', s.dia::timestamp)::date as mes, count(*) as k,
               bool_and(coalesce(s.dif < c.dif, false)) as ok from s group by 1) m
               where m.k >= c.n and m.ok and (m.mes + interval '1 month')::date <= v_hoy), 1)
        from c where c.tipo = 'mes_caja'
        union all
        select c.id, jsonb_build_array((select count(*) from public.pos_orders o where o.closed_by = p_emp and o.status = 'cobrada' and o.kind = 'delivery'
               and not coalesce(o.premio, false) and o.closed_at >= v_desde), c.n)
        from c where c.tipo = 'delivery') z;
      v_res := v_res || v_parte;
    exception when others then v_res := v_res || jsonb_build_object('_falla_caja', sqlerrm);
    end;
  end if;

  -- 7) Juegos: partidas, la casilla x3, el blackjack natural, las manos ganadas seguidas y ganar en los tres
  if v_tipos && array['partidas', 'ruleta', 'bj_natural', 'bj_racha', 'arcade', 'tres_iguales'] then
    begin
      with c as materialized (select p.id, p.tipo, p.params, coalesce((p.params ->> 'n')::numeric, 1) as n from public.log_pendientes(p_emp) p),
           j as materialized (
             select p.id, p.juego, p.resultado, p.estado, p.at,
                    coalesce(case p.juego
                      when 'tragamonedas' then (p.resultado -> 'carretes' ->> 0) = (p.resultado -> 'carretes' ->> 1)
                                            or (p.resultado -> 'carretes' ->> 1) = (p.resultado -> 'carretes' ->> 2)
                                            or (p.resultado -> 'carretes' ->> 0) = (p.resultado -> 'carretes' ->> 2)
                      when 'ruleta' then coalesce((p.resultado ->> 'mult')::int, 0) > 0
                      else p.estado = 'terminada' and p.resultado ->> 'final' in ('gano', 'blackjack') end, false) as gano
             from public.jgo_partidas p where p.employee_id = p_emp and p.at >= v_desde)
      select coalesce(jsonb_object_agg(z.id, z.par), '{}'::jsonb) into v_parte from (
        select c.id, jsonb_build_array((select count(*) from j), c.n) as par from c where c.tipo = 'partidas'
        union all
        select c.id, jsonb_build_array((select count(*) from j where j.juego = 'ruleta'
               and coalesce((j.resultado ->> 'mult')::int, 0) >= coalesce((c.params ->> 'mult')::int, 3)), 1)
        from c where c.tipo = 'ruleta'
        union all
        -- 21 con las 2 primeras cartas
        select c.id, jsonb_build_array((select count(*) from j where j.juego = 'blackjack' and jsonb_typeof(j.resultado -> 'jugador') = 'array'
               and jsonb_array_length(j.resultado -> 'jugador') >= 2
               and public.jgo_bj_total(jsonb_build_array(j.resultado -> 'jugador' -> 0, j.resultado -> 'jugador' -> 1)) = 21), c.n)
        from c where c.tipo = 'bj_natural'
        union all
        -- manos de blackjack ganadas seguidas (un empate o una perdida cortan): la racha más larga
        select c.id, jsonb_build_array(coalesce((select max(t.k) from (select count(*) as k from (
                 select j.gano, sum(case when j.gano then 0 else 1 end) over (order by j.at, j.id) as grupo
                 from j where j.juego = 'blackjack' and j.estado = 'terminada') q
               where q.gano group by q.grupo) t), 0), c.n)
        from c where c.tipo = 'bj_racha'
        union all
        select c.id, jsonb_build_array((select count(distinct j.juego) from j where j.gano), 3) from c where c.tipo = 'arcade'
        union all
        select c.id, jsonb_build_array((select count(*) from j where j.juego = 'tragamonedas'
               and (j.resultado -> 'carretes' ->> 0) = (j.resultado -> 'carretes' ->> 1) and (j.resultado -> 'carretes' ->> 1) = (j.resultado -> 'carretes' ->> 2)), c.n)
        from c where c.tipo = 'tres_iguales') z;
      v_res := v_res || v_parte;
    exception when others then v_res := v_res || jsonb_build_object('_falla_juegos', sqlerrm);
    end;
  end if;

  -- 8) La máquina: premios canjeados (los que no se rechazaron) y cartas compradas, regaladas o ganadas
  if v_tipos && array['canjes', 'canje_plato', 'canjes_distintos', 'comodines', 'regalo', 'duelo'] then
    begin
      with c as materialized (
             select p.id, p.tipo, p.params, coalesce((p.params ->> 'n')::numeric, 1) as n,
                    array(select jsonb_array_elements_text(coalesce(p.params -> 'nombres', '[]'::jsonb))) as nombres
             from public.log_pendientes(p_emp) p),
           k as materialized (
             select t.id, t.item_id, t.nombre, coalesce(d.name, t.nombre) as plato from public.tienda_canjes t
             left join public.tienda_items ti on ti.id = t.item_id left join public.dishes d on d.id = ti.dish_id
             where t.employee_id = p_emp and t.estado <> 'rechazado' and t.at >= v_desde),
           cm as materialized (select cx.efecto, cx.datos, cx.at, cx.usado_at from public.com_compras cx
                               where cx.employee_id = p_emp and (cx.at >= v_desde or cx.usado_at >= v_desde))
      select coalesce(jsonb_object_agg(z.id, z.par), '{}'::jsonb) into v_parte from (
        select c.id, jsonb_build_array((select count(*) from k), c.n) as par from c where c.tipo = 'canjes'
        union all
        select c.id, jsonb_build_array((select count(*) from k where k.plato = any (c.nombres) or k.nombre = any (c.nombres)), c.n)
        from c where c.tipo = 'canje_plato'
        union all
        select c.id, jsonb_build_array((select count(distinct coalesce(k.item_id::text, k.nombre)) from k), c.n) from c where c.tipo = 'canjes_distintos'
        union all
        select c.id, jsonb_build_array((select count(*) from cm where cm.at >= v_desde), c.n) from c where c.tipo = 'comodines'
        union all
        select c.id, jsonb_build_array((select count(*) from cm where cm.efecto = 'regalo' and cm.at >= v_desde), c.n) from c where c.tipo = 'regalo'
        union all
        select c.id, jsonb_build_array((select count(*) from cm where cm.efecto = 'duelo' and cm.datos ->> 'resultado' = 'gano' and cm.usado_at >= v_desde), c.n)
        from c where c.tipo = 'duelo') z;
      v_res := v_res || v_parte;
    exception when others then v_res := v_res || jsonb_build_object('_falla_maquina', sqlerrm);
    end;
  end if;

  -- 9) Turnos trabajados y la meta del local (los días ya terminados están en log_dias; el de hoy se mira en vivo)
  if v_tipos && array['turnos', 'meta_turnos', 'meta_seguidos'] then
    begin
      with c as materialized (select p.id, p.tipo, p.params, coalesce((p.params ->> 'n')::numeric, 1) as n from public.log_pendientes(p_emp) p),
           w as materialized (select lt.dia from public.log_trabajo(p_emp, v_desde) lt),
           mh as (select public.meta_dia(v_hoy) as m),
           dd as materialized (
             select ld.fecha, ld.vendido, ld.paso from public.log_dias ld where ld.fecha >= v_dini and ld.fecha < v_hoy
             union all
             select v_hoy, coalesce((mh.m ->> 'vendido')::numeric, 0),
                    (mh.m ->> 'meta') is not null and coalesce((mh.m ->> 'vendido')::numeric, 0) >= (mh.m ->> 'meta')::numeric
             from mh where v_hoy >= v_dini),
           -- los días (en que se vendió) que el local pasó la meta, en tramos de días seguidos
           pp as materialized (
             select q.fecha, q.trabajo, q.isla, row_number() over (partition by q.isla order by q.fecha) as k
             from (select dd.fecha, dd.paso, w.dia is not null as trabajo, sum(case when dd.paso then 0 else 1 end) over (order by dd.fecha) as isla
                   from dd left join w on w.dia = dd.fecha where dd.vendido > 0) q
             where q.paso)
      select coalesce(jsonb_object_agg(z.id, z.par), '{}'::jsonb) into v_parte from (
        select c.id, jsonb_build_array((select count(*) from w), c.n) as par from c where c.tipo = 'turnos'
        union all
        select c.id, jsonb_build_array((select count(*) from dd join w on w.dia = dd.fecha where dd.paso), c.n) from c where c.tipo = 'meta_turnos'
        union all
        -- n días seguidos pasando la meta, con al menos «trabajo» de ellos trabajados por ella
        select c.id, jsonb_build_array((select count(*) from pp a
               where (select count(*) from pp b where b.isla = a.isla and b.k between a.k and a.k + c.n - 1) = c.n
                 and (select count(*) from pp b where b.isla = a.isla and b.k between a.k and a.k + c.n - 1 and b.trabajo)
                     >= coalesce((c.params ->> 'trabajo')::int, 0)), 1)
        from c where c.tipo = 'meta_seguidos') z;
      v_res := v_res || v_parte;
    exception when others then v_res := v_res || jsonb_build_object('_falla_turnos', sqlerrm);
    end;
  end if;
  return v_res;
end $$;

-- Mide a una persona y le da los logros que ya cumplió (cada uno una sola vez): sus puntos van a la máquina (mis_puntos,
-- motivo 'logro', ref_id = el logro ganado). Al final, «Sala de trofeos» con los que ya tiene. Guarda lo que lleva de cada
-- uno (log_revision) para la sección «Logros». Devuelve cuántos ganó, o -1 si otra tablet la estaba midiendo.
create or replace function public.log_revisar(p_emp bigint) returns int
language plpgsql security definer set search_path = public as $$
declare m jsonb; c record; gid bigint; nuevos int := 0; total int;
begin
  if not public.mis_juega(p_emp) or not coalesce((public.log_ajustes() ->> 'activo')::boolean, true) or public.log_desde() > now() then return 0; end if;
  if not pg_try_advisory_xact_lock(hashtext('log_revisar'), p_emp::int) then return -1; end if;
  begin perform public.log_dias_llenar(); exception when others then null; end;
  m := public.log_medir(p_emp);
  for c in select p.* from public.log_pendientes(p_emp) p order by p.tipo = 'logros', p.id loop
    if c.tipo = 'logros' then
      select count(*) into total from public.log_ganados where employee_id = p_emp;
      m := m || jsonb_build_object(c.id::text, jsonb_build_array(total, coalesce((c.params ->> 'n')::int, 1)));
    end if;
    if public.log_cumple(c.params, m -> c.id::text) then
      gid := null;
      insert into public.log_ganados (employee_id, logro_id, puntos) values (p_emp, c.id, c.puntos)
      on conflict (employee_id, logro_id) do nothing returning id into gid;
      if gid is not null then
        if c.puntos > 0 then insert into public.mis_puntos (employee_id, delta, motivo, ref_id) values (p_emp, c.puntos, 'logro', gid); end if;
        nuevos := nuevos + 1;
      end if;
    end if;
  end loop;
  insert into public.log_revision (employee_id, at, avance) values (p_emp, now(), m)
  on conflict (employee_id) do update set at = excluded.at, avance = excluded.avance;
  return nuevos;
end $$;

-- Lo mismo, pero como mucho una vez cada «revisar_seg» segundos por persona (2 minutos): la tablet pregunta cada 30 s
create or replace function public.log_revisar_si_toca(p_emp bigint) returns int
language plpgsql security definer set search_path = public as $$
declare seg int := coalesce(case when (public.log_ajustes() ->> 'revisar_seg') ~ '^\d{1,6}$' then (public.log_ajustes() ->> 'revisar_seg')::int end, 120);
begin
  if exists (select 1 from public.log_revision r where r.employee_id = p_emp and r.at > now() - make_interval(secs => seg)) then return 0; end if;
  return public.log_revisar(p_emp);
end $$;

-- ---------------------------------------------------------------- Para la tablet
-- Lo que va en mis_estado (cada 30 s): cuántos ganó de cuántos (los de su grupo, sin los de pausa) y los nuevos que la
-- tablet todavía no anunció. Null si los logros están apagados o no juega (la tablet no muestra la sección).
create or replace function public.log_tablet(p_emp bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g text;
begin
  if not coalesce((public.log_ajustes() ->> 'activo')::boolean, true) or public.log_desde() = 'infinity'::timestamptz or not public.mis_juega(p_emp) then
    return null;
  end if;
  begin perform public.log_revisar_si_toca(p_emp); exception when others then null; end;
  g := public.mis_grupo(p_emp);
  return (select jsonb_build_object('ganados', count(x.gid), 'total', count(*), 'puntos', coalesce(sum(x.gpts), 0), 'ultimo', max(x.gat),
            'nuevos', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'n', n.logro_id, 'nombre', n.nombre, 'rareza', n.rareza, 'puntos', n.puntos))
                                from (select gg.id, gg.logro_id, cc.nombre, cc.rareza, gg.puntos from public.log_ganados gg join public.log_catalogo cc on cc.id = gg.logro_id
                                      where gg.employee_id = p_emp and not gg.visto order by gg.at, gg.id limit 20) n), '[]'::jsonb))
          from (select c.id, gg.id as gid, gg.at as gat, gg.puntos as gpts from public.log_catalogo c
                left join public.log_ganados gg on gg.logro_id = c.id and gg.employee_id = p_emp
                where (not c.pausa and (c.para = 'todas' or c.para = g)) or gg.id is not null) x);
end $$;

-- La sección «Logros» de Mi perfil: todos los suyos (los de su grupo, sin los de pausa, y los que ya ganó). Los ganados con
-- su fecha; los que se ven, con lo que piden y cuánto lleva (si se cuenta); de un misterioso sin ganar va solo su pista:
-- ni el nombre ni lo que pide salen de la base.
create or replace function public.log_lista(p_emp bigint, p_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g text; av jsonb;
  mejor text[] := array['comanda_unidades', 'comanda_platos', 'comanda_secciones', 'turno_unidades', 'turno_platos', 'turno_todos', 'unidades_fechas',
                        'estrellas_semana', 'estrellas_dias_semana', 'misiones_mes', 'racha_misiones', 'cierres_seguidos', 'bj_racha'];
begin
  perform public.pos_auth(p_emp, p_pin);
  if not public.mis_juega(p_emp) then raise exception 'Los logros son para las meseras y cajeras'; end if;
  begin perform public.log_revisar_si_toca(p_emp); exception when others then null; end;
  g := public.mis_grupo(p_emp);
  select r.avance into av from public.log_revision r where r.employee_id = p_emp;
  av := coalesce(av, '{}'::jsonb);
  return (select jsonb_build_object('ganados', count(x.gid), 'total', count(*), 'puntos', coalesce(sum(x.gpts), 0), 'grupo', g,
            'lista', coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
              'n', x.id, 'rareza', x.rareza, 'puntos', x.puntos, 'misterioso', x.misterioso, 'ganado', x.gid is not null, 'at', x.gat,
              'nombre', case when x.gid is not null or not x.misterioso then x.nombre end,
              'texto', case when x.gid is not null or not x.misterioso then x.condicion end,
              'pista', case when x.gid is null and x.misterioso and x.pista <> '' then x.pista end,
              'actual', case when x.ve then (av -> x.id::text ->> 0)::numeric end,
              'meta', case when x.ve then (av -> x.id::text ->> 1)::numeric end,
              'mejor', case when x.ve and x.tipo = any (mejor) then true end)) order by x.id), '[]'::jsonb))
          from (select c.*, gg.id as gid, gg.at as gat, gg.puntos as gpts,
                       gg.id is null and not c.misterioso and jsonb_typeof(av -> c.id::text -> 1) = 'number' and (av -> c.id::text ->> 1)::numeric > 1 as ve
                from public.log_catalogo c left join public.log_ganados gg on gg.logro_id = c.id and gg.employee_id = p_emp
                where (not c.pausa and (c.para = 'todas' or c.para = g)) or gg.id is not null) x);
end $$;

-- La tablet ya anunció estos logros
create or replace function public.log_visto(p_emp bigint, p_pin text, p_ids bigint[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.pos_auth(p_emp, p_pin);
  update public.log_ganados set visto = true where employee_id = p_emp and id = any (coalesce(p_ids, '{}'::bigint[])) and not visto;
end $$;

-- ---------------------------------------------------------------- Permisos
revoke execute on function public.log_ajustes(), public.log_desde(), public.log_puntos(text), public.log_pendientes(bigint),
  public.log_dif_ciega(jsonb, jsonb, numeric), public.log_cumple(jsonb, jsonb),
  public.log_trabajo(bigint, timestamptz), public.log_dia_inicio(), public.log_dias_llenar(), public.log_medir(bigint),
  public.log_revisar(bigint), public.log_revisar_si_toca(bigint), public.log_tablet(bigint)
  from anon, public, authenticated;

do $$
declare t text;
begin
  foreach t in array array['log_catalogo', 'log_ganados', 'log_revision', 'log_dias'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

revoke execute on function public.log_lista(bigint, text), public.log_visto(bigint, text, bigint[]) from anon, public;

grant execute on function public.log_lista(bigint, text), public.log_visto(bigint, text, bigint[]) to authenticated, service_role;
