-- La portada de idol (Edgar, 21/12: eligió la «A · Portada de idol»; carnet.sql): qué abre cada nivel (y lo que se abrió
-- antes), los precios de los ajustes, comprar con tokens (cobra una vez aunque se toque dos veces, y no sin saldo), que
-- gastar no cambia el Top maid ni la experiencia, las temporadas (Navidad), la corona solo para la Top maid del mes, los
-- corazones (1 al día por perfil) y los regalos (2 tokens, 3 al día; no se venden ni dan tokens), los datos que muestra, que
-- lo que ya habían elegido sigue valiendo, el PIN y los permisos. Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
-- Maids, una cajera y alguien de cocina, solo para esta prueba (nombres inventados)
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash, rol_juego) values
  ('Mei Portada', 'Maid', false, extensions.crypt('7301', extensions.gen_salt('bf')), 'maid'),
  ('Nami Portada', 'Maid', false, extensions.crypt('7302', extensions.gen_salt('bf')), 'maid'),
  ('Sol Portada', 'Caja', true, extensions.crypt('7303', extensions.gen_salt('bf')), 'caja'),
  ('Kai Portada', 'Cocina', false, extensions.crypt('7304', extensions.gen_salt('bf')), 'ninguno'),
  ('Rin Portada', 'Maid', false, extensions.crypt('7305', extensions.gen_salt('bf')), 'maid'),
  ('Zoe Portada', 'Maid', false, extensions.crypt('7306', extensions.gen_salt('bf')), 'maid'),
  ('Luz Portada', 'Maid', false, extensions.crypt('7307', extensions.gen_salt('bf')), 'maid');
select (select id from public.employees where name = 'Mei Portada') mei, (select id from public.employees where name = 'Nami Portada') nami,
       (select id from public.employees where name = 'Sol Portada') sol, (select id from public.employees where name = 'Kai Portada') kai,
       (select id from public.employees where name = 'Rin Portada') rin, (select id from public.employees where name = 'Zoe Portada') zoe,
       (select id from public.employees where name = 'Luz Portada') luz, public.mis_hoy() hoy,
       (select id from public.pos_tables where area = 'Tokio' order by number limit 1) tokio1,
       (select id from public.dishes where name = 'Tonkotsu') tonkotsu \gset
-- Sus niveles (el más alto que alcanzó: nadie baja). Mei 0, Luz 1, Rin 2, Zoe 3, Sol 4 y Nami 5.
insert into public.mis_estrellas_max (employee_id, nivel) values (:luz, 1), (:rin, 2), (:zoe, 3), (:sol, 4), (:nami, 5)
  on conflict (employee_id) do update set nivel = excluded.nivel;
-- Sus tokens: Rin los ganó con una misión de este mes (cuentan para el Top maid); las demás, a mano
insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos) values (:rin, :'hoy'::date, 1, 'Misión de prueba', 20);
insert into public.mis_puntos (employee_id, delta, motivo) values (:rin, 20, 'mision'), (:mei, 4, 'prueba'), (:nami, 40, 'prueba'), (:luz, 5, 'prueba');
-- Logros ganados (para la vitrina): Rin tiene 2
insert into public.log_ganados (employee_id, logro_id, puntos, cobrado_at)
select :rin, c.id, 0, now() from public.log_catalogo c where not c.pausa order by c.id limit 2;
select (select min(logro_id) from public.log_ganados where employee_id = :rin) lg1, (select max(logro_id) from public.log_ganados where employee_id = :rin) lg2,
       (select min(c.id) from public.log_catalogo c where not exists (select 1 from public.log_ganados g where g.employee_id = :rin and g.logro_id = c.id)) lg_otro \gset
-- Una comanda cobrada a mano (para los datos)
create or replace function prueba.po_comanda(p_emp bigint, p_at timestamptz, p_platos jsonb, p_mesa bigint) returns bigint
language plpgsql as $$
declare oid bigint; x jsonb;
begin
  insert into public.pos_orders (kind, table_id, status, opened_by, opened_at, closed_by, closed_at)
  values ('mesa', p_mesa, 'cobrada', p_emp, p_at - interval '30 minutes', p_emp, p_at) returning id into oid;
  for x in select * from jsonb_array_elements(p_platos) loop
    insert into public.pos_items (order_id, dish_id, name, variant, qty, unit_price, status, created_by, created_at, sent_at)
    select oid, d.id, d.name, '', coalesce((x ->> 'q')::numeric, 1), 10, 'enviado', p_emp, p_at - interval '20 minutes', p_at - interval '20 minutes'
    from public.dishes d where d.name = x ->> 'd';
  end loop;
  return oid;
end $$;
-- Ejecuta un SQL que debe fallar (con cualquier aviso)
create or replace function prueba.po_falla(q text, msg text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then raise notice 'ok: % (%)', msg, sqlerrm; return; end;
  raise exception 'FALLÓ: % (debía dar error y no lo dio)', msg;
end $$;
create or replace function prueba.po_pieza(p jsonb, p_tipo text, p_clave text) returns jsonb language sql as $$
  select x from jsonb_array_elements(p -> 'catalogo') x where x ->> 'tipo' = p_tipo and x ->> 'clave' = p_clave $$;

set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null

-- ---------------------------------------------------------------- 1) Lo que abre cada nivel
-- Desde el primer día (Mei, sin nivel): color, frase, estado del día, plato favorito, cumpleaños, 3 fondos y sus 3 datos
select public.pos_carnet_guardar(:mei, '7301', format('{"color": "celeste", "frase": "¡Hoy vengo con todo!", "estado": "energia", "plato": %s,
  "cumple": {"dia": 3, "mes": 6}, "fondo": "rayas", "datos": ["racha", "dias", "favorito"]}', :tonkotsu)::jsonb) as m1 \gset
select prueba.ok(:'m1'::jsonb ->> 'fondo' = 'rayas' and :'m1'::jsonb ->> 'estado' = 'energia' and :'m1'::jsonb -> 'datos' = '["racha", "dias", "favorito"]'::jsonb
                 and :'m1'::jsonb ->> 'frase' = '¡Hoy vengo con todo!' and :'m1'::jsonb ->> 'plato' = 'Tonkotsu',
  'desde el primer día: color, frase, estado del día, plato favorito, cumpleaños, un fondo básico y sus 3 datos');
select prueba.ok(public.pos_carnet_guardar(:mei, '7301', '{"fondo": "puntos"}') ->> 'fondo' = 'puntos'
                 and public.pos_carnet_guardar(:mei, '7301', '{"fondo": "cuadros"}') ->> 'fondo' = 'cuadros', 'los 3 fondos básicos son gratis');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :mei, '7301', '{"avatar": "ramen"}'), 'Se abre en el nivel 1 (Debut)',
  'el avatar, desde el nivel 1');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :mei, '7301', '{"marco": "noche"}'), 'Se abre en el nivel 1', 'el marco azul noche, nivel 1');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :mei, '7301', '{"fondo": "estrellas"}'), 'Se abre en el nivel 3 (Estrella)',
  'estrellas, sakura y olas, en el nivel 3');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :mei, '7301', format('{"vitrina": ["log_%s"]}', :lg1)), 'Se abre en el nivel 2',
  'la vitrina, desde el nivel 2');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :mei, '7301', '{"datos": ["mesas", "estrellas", "dias", "racha"]}'), 'hasta 3 datos',
  'los datos son 3');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :mei, '7301', '{"datos": ["mesas", "mesas"]}'), 'ya está elegido', 'sin repetir datos');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :mei, '7301', '{"datos": ["sueldo"]}'), 'Ese dato no existe', 'solo los datos de la lista');
select prueba.ok(public.pos_carnet_guardar(:mei, '7301', '{"datos": []}') -> 'datos' = '[]'::jsonb
                 and public.pos_portada(:luz, '7307', :mei) -> 'portada' -> 'datos_val' = '{}'::jsonb
                 and public.pos_carnet_guardar(:mei, '7301', '{"datos": ["racha", "dias", "favorito"]}') -> 'datos' = '["racha", "dias", "favorito"]'::jsonb,
  'puede no mostrar ningún dato (y volver a elegirlos)');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :mei, '7301', '{"estado": "furiosa"}'), 'Ese estado no existe', 'solo los 8 estados');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :mei, '7301', '{"estado": "cumple"}'), 'Ese estado no existe',
  '«De cumple» no se elige: sale solo en su cumpleaños');
-- Nivel 1 (Luz): avatar y marco azul noche
select prueba.ok(public.pos_carnet_guardar(:luz, '7307', '{"avatar": "onigiri", "marco": "noche"}') @> '{"avatar": "onigiri", "marco": "noche"}',
  'nivel 1: avatar y marco azul noche');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :luz, '7307', '{"marco": "plata"}'), 'Se abre en el nivel 2 (Idol del local)', 'plata, nivel 2');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :luz, '7307', '{"tema": "miso"}'), 'Se abre en el nivel 2', 'los colores, nivel 2');
-- Nivel 2 (Rin): colores, vitrina de logros y marco de plata
select public.pos_carnet_guardar(:rin, '7305', format('{"tema": "celeste", "marco": "plata", "vitrina": ["log_%s", "log_%s"]}', :lg1, :lg2)::jsonb) as r1 \gset
select prueba.ok(:'r1'::jsonb ->> 'marco' = 'plata' and :'r1'::jsonb -> 'vitrina' = format('["log_%s", "log_%s"]', :lg1, :lg2)::jsonb,
  'nivel 2: colores, marco de plata y la vitrina con sus logros ganados');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :rin, '7305', format('{"vitrina": ["log_%s"]}', :lg_otro)), 'no es tuya todavía',
  'en la vitrina, solo logros que ganó');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :rin, '7305', '{"fondo": "sakura"}'), 'Se abre en el nivel 3 (Estrella)', 'sakura, nivel 3');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :rin, '7305', '{"efecto": "contorno"}'), 'Se abre en el nivel 3', 'el contorno del nombre, nivel 3');
-- Nivel 3 (Zoe): fondos con dibujo, marco de oro y nombre con contorno
select prueba.ok(public.pos_carnet_guardar(:zoe, '7306', '{"fondo": "sakura", "marco": "oro", "efecto": "contorno"}') @> '{"fondo": "sakura", "marco": "oro", "efecto": "contorno"}',
  'nivel 3: sakura, marco de oro y el nombre con contorno');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :zoe, '7306', '{"efecto": "arcoiris"}'), 'Se abre en el nivel 4 (Superestrella)', 'arcoíris, nivel 4');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :zoe, '7306', '{"marco": "arcoiris"}'), 'Se abre en el nivel 4', 'el marco arcoíris, nivel 4');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :zoe, '7306', '{"celebracion": "sakura"}'), 'Se abre en el nivel 4', 'la celebración, nivel 4');
-- Nivel 5 (Nami): todo lo de nivel
select prueba.ok(public.pos_carnet_guardar(:nami, '7302', '{"marco": "dorado", "efecto": "dorado", "dorado": true, "celebracion": "fuegos", "avatar": "taiyaki"}')
                 @> '{"marco": "dorado", "efecto": "dorado", "dorado": true}', 'nivel 5: marco dorado que brilla, nombre dorado y lo dorado');
-- Lo que dice «Personalizar» de cada pieza
select public.pos_carnet(:rin, '7305') as rc \gset
select prueba.ok(prueba.po_pieza(:'rc', 'fondo', 'puntos') ->> 'falta' is null and prueba.po_pieza(:'rc', 'fondo', 'puntos') ->> 'como' = 'gratis'
                 and prueba.po_pieza(:'rc', 'fondo', 'sakura') ->> 'falta' = 'Se abre en el nivel 3 (Estrella)'
                 and prueba.po_pieza(:'rc', 'marco', 'plata') ->> 'falta' is null and (prueba.po_pieza(:'rc', 'marco', 'oro') ->> 'nivel')::int = 3
                 and prueba.po_pieza(:'rc', 'fondo', 'tokio') @> '{"como": "tokens", "precio": 6, "comprada": false}'
                 and prueba.po_pieza(:'rc', 'fondo', 'tokio') ->> 'falta' like 'Todavía no la tienes%'
                 and prueba.po_pieza(:'rc', 'accesorio', 'lazo') @> '{"precio": 3}' and prueba.po_pieza(:'rc', 'accesorio', 'gorro_chef') @> '{"precio": 5}'
                 and prueba.po_pieza(:'rc', 'mascota', 'zorro') @> '{"precio": 15}' and prueba.po_pieza(:'rc', 'sticker', 'ramen') is null
                 and (:'rc'::jsonb ->> 'saldo')::int = 20 and jsonb_array_length(:'rc'::jsonb -> 'logros') = 2,
  '«Personalizar»: cada pieza con cómo se consigue, lo que le falta y su precio (fondos 6, accesorios 3 a 5, mascotas 15), sus tokens y sus logros');

-- ---------------------------------------------------------------- 2) Precios de los ajustes
reset role;
insert into public.pos_kv (key, value) values ('carnet', '{"precios": {"fondo:tokio": 8}}') on conflict (key) do update set value = excluded.value;
set role authenticated;
select public.pos_carnet(:rin, '7305') as rc2 \gset
select prueba.ok(prueba.po_pieza(:'rc2', 'fondo', 'tokio') @> '{"precio": 8}' and prueba.po_pieza(:'rc2', 'accesorio', 'lazo') @> '{"precio": 3}'
                 and prueba.po_pieza(:'rc2', 'fondo', 'neon') @> '{"precio": 6}',
  'el precio sale de los ajustes (pos_kv carnet → precios) y cambiar uno no borra los demás');
select prueba.falla(format('select public.pos_portada_comprar(%s, %L, %L, 6)', :rin, '7305', 'fondo:tokio'), 'El precio cambió: ahora cuesta 8',
  'si el precio cambió desde la confirmación, no compra');

-- ---------------------------------------------------------------- 3) Comprar con tokens
-- (antes de gastar: su Top maid, su experiencia y sus ventas)
reset role;
select (select x from jsonb_array_elements(public.mis_ranking(:'hoy'::date, :rin)) x where (x ->> 'id')::bigint = :rin) as top0,
       public.mis_estrellas(:rin, :'hoy'::date) as est0 \gset
set role authenticated;
select public.mis_ventas(:rin, '7305') as ven0 \gset
select public.pos_portada_comprar(:rin, '7305', 'fondo:tokio', 8) as k1 \gset
select public.pos_portada_comprar(:rin, '7305', 'fondo:tokio', 8) as k2 \gset
select prueba.ok(not (:'k1'::jsonb ->> 'ya')::boolean and (:'k1'::jsonb ->> 'precio')::int = 8 and (:'k1'::jsonb ->> 'saldo')::int = 12
                 and :'k1'::jsonb -> 'carnet' ->> 'fondo' = 'tokio',
  'compra la Noche de Tokio por 8 tokens: le quedan 12 y se la pone');
reset role;
select prueba.ok((:'k2'::jsonb ->> 'ya')::boolean and (:'k2'::jsonb ->> 'saldo')::int = 12 and public.mis_saldo(:rin) = 12
                 and (select count(*) from public.carnet_compras where employee_id = :rin) = 1
                 and (select count(*) from public.mis_puntos where employee_id = :rin and motivo = 'perfil_compra') = 1,
  'con dos toques seguidos cobra una sola vez (la segunda dice que ya la tiene)');
set role authenticated;
-- Gastar no cambia el Top maid, la experiencia ni «Mis ventas»
select public.mis_ventas(:rin, '7305') as ven1 \gset
reset role;
select (select x from jsonb_array_elements(public.mis_ranking(:'hoy'::date, :rin)) x where (x ->> 'id')::bigint = :rin) as top1,
       public.mis_estrellas(:rin, :'hoy'::date) as est1 \gset
set role authenticated;
select prueba.ok(:'top0'::jsonb is not null and :'top1'::jsonb ->> 'tokens' = :'top0'::jsonb ->> 'tokens' and :'top1'::jsonb ->> 'puntaje' = :'top0'::jsonb ->> 'puntaje'
                 and :'top1'::jsonb ->> 'puesto' = :'top0'::jsonb ->> 'puesto' and :'top1'::jsonb ->> 'puntos' = :'top0'::jsonb ->> 'puntos',
  'gastar tokens no cambia su Top maid (cuenta los tokens ganados; el ranking trae su id para abrir su portada)');
select prueba.ok(:'est1'::jsonb ->> 'xp' = :'est0'::jsonb ->> 'xp' and :'est1'::jsonb ->> 'nivel' = :'est0'::jsonb ->> 'nivel'
                 and :'ven1'::jsonb -> 'mes_total' = :'ven0'::jsonb -> 'mes_total', 'ni su experiencia ni «Mis ventas»');
-- Sin saldo no compra
select prueba.falla(format('select public.pos_portada_comprar(%s, %L, %L, 15)', :zoe, '7306', 'mascota:gato'), 'Te faltan 15 tokens para Gato',
  'sin tokens no compra');
reset role;
select prueba.ok(not exists (select 1 from public.carnet_compras where employee_id = :zoe) and public.mis_saldo(:zoe) = 0, 'y no queda nada a medias');
set role authenticated;
select prueba.falla(format('select public.pos_portada_comprar(%s, %L, %L)', :rin, '7305', 'fondo:sakura'), 'no se compra', 'lo de nivel no se compra');
select prueba.falla(format('select public.pos_portada_comprar(%s, %L, %L)', :rin, '7305', 'accesorio:corona'), 'no se compra', 'la corona no se compra');
select prueba.falla(format('select public.pos_portada_comprar(%s, %L, %L)', :rin, '7305', 'mascota:dragon'), 'no se compra', 'ni lo que no existe');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :rin, '7305', '{"accesorio": "lazo"}'), 'Todavía no la tienes',
  'lo de tokens no se pone sin comprarlo');
-- La mascota: Nami compra el panda (15) y se lo pone; después cambia de fondo y vuelve al que compró
select public.pos_portada_comprar(:nami, '7302', 'mascota:panda', 15) as k3 \gset
select prueba.ok((:'k3'::jsonb ->> 'saldo')::int = 25 and :'k3'::jsonb -> 'carnet' ->> 'mascota' = 'panda', 'la mascota: 15 tokens y la acompaña');
select prueba.ok(public.pos_carnet_guardar(:rin, '7305', '{"fondo": "puntos"}') ->> 'fondo' = 'puntos'
                 and public.pos_carnet_guardar(:rin, '7305', '{"fondo": "tokio"}') ->> 'fondo' = 'tokio', 'lo comprado queda: puede cambiarlo y volver a ponérselo');

-- ---------------------------------------------------------------- 4) Temporadas (Navidad, del 15/12 al 6/1)
reset role;
select prueba.ok(exists (select 1 from public.carnet_temporadas(date '2026-12-15') where clave = 'navidad')
                 and exists (select 1 from public.carnet_temporadas(date '2026-12-31') where clave = 'navidad' and hasta = date '2027-01-06')
                 and exists (select 1 from public.carnet_temporadas(date '2027-01-06') where clave = 'navidad' and hasta = date '2027-01-06')
                 and not exists (select 1 from public.carnet_temporadas(date '2026-12-14'))
                 and not exists (select 1 from public.carnet_temporadas(date '2027-01-07')),
  'Navidad va del 15 de diciembre al 6 de enero (cruza el año nuevo)');
-- Para no depender del día en que corre la prueba: Navidad, de ayer a mañana
update public.pos_kv set value = value || jsonb_build_object('temporadas', jsonb_build_object('navidad',
  jsonb_build_object('desde', to_char(:'hoy'::date - 1, 'MM-DD'), 'hasta', to_char(:'hoy'::date + 1, 'MM-DD')))) where key = 'carnet';
set role authenticated;
select public.pos_carnet_guardar(:rin, '7305', '{"accesorio": "gorro_navidad", "fondo": "navidad"}') as t1 \gset
select prueba.ok(:'t1'::jsonb ->> 'accesorio' = 'gorro_navidad' and :'t1'::jsonb ->> 'fondo' = 'navidad'
                 and prueba.po_pieza(public.pos_carnet(:rin, '7305'), 'accesorio', 'gorro_navidad') @> '{"temporada": true}',
  'en Navidad, el gorro navideño y el fondo de Navidad son gratis (el nombre de la temporada sigue siendo Navidad)');
-- Termina la temporada: lo elegido queda guardado, pero ya no sale y no se puede volver a poner
reset role;
update public.pos_kv set value = value || jsonb_build_object('temporadas', jsonb_build_object('navidad',
  jsonb_build_object('desde', to_char(:'hoy'::date + 10, 'MM-DD'), 'hasta', to_char(:'hoy'::date + 20, 'MM-DD')))) where key = 'carnet';
set role authenticated;
select public.pos_carnets(:mei, '7301') as eqt \gset
select prueba.ok(exists (select 1 from jsonb_array_elements(:'eqt'::jsonb -> 'todas') x where (x ->> 'id')::bigint = :rin and x ->> 'accesorio' is null and x ->> 'fondo' is null)
                 and public.pos_carnet(:rin, '7305') -> 'carnet' ->> 'accesorio_elegido' = 'gorro_navidad',
  'fuera de su temporada no sale (y queda elegido para el año que viene)');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :rin, '7305', '{"accesorio": "gorro_navidad"}'), 'Solo en Navidad',
  'fuera de temporada no se pone');
-- Una temporada nueva desde los ajustes, con una pieza de tokens gratis esos días
reset role;
update public.pos_kv set value = value || jsonb_build_object('temporadas', (value -> 'temporadas') || jsonb_build_object('aniversario',
  jsonb_build_object('nombre', 'Aniversario', 'desde', to_char(:'hoy'::date, 'MM-DD'), 'hasta', to_char(:'hoy'::date, 'MM-DD'), 'piezas', '["accesorio:flor"]'::jsonb))) where key = 'carnet';
set role authenticated;
select prueba.ok(public.pos_carnet_guardar(:mei, '7301', '{"accesorio": "flor"}') ->> 'accesorio' = 'flor'
                 and exists (select 1 from jsonb_array_elements(public.pos_carnet(:mei, '7301') -> 'temporadas') t where t ->> 'nombre' = 'Aniversario'),
  'una temporada nueva (las fechas y lo que regala están en los ajustes): la flor es gratis ese día');
select prueba.ok(public.pos_carnet_guardar(:rin, '7305', '{"fondo": "tokio", "accesorio": null}') @> '{"fondo": "tokio", "accesorio": null}'
                 and public.pos_carnet(:rin, '7305') -> 'carnet' ->> 'accesorio' is null, 'quitar un accesorio');

-- ---------------------------------------------------------------- 5) La corona: solo la Top maid del mes
reset role;
insert into public.mis_top_premios (mes, employee_id, puesto, puntos, nombre) values
  ((date_trunc('month', :'hoy'::date) - interval '1 month')::date, :nami, 1, 20, 'Nami Portada'),
  ((date_trunc('month', :'hoy'::date) - interval '1 month')::date, :rin, 2, 6, 'Rin Portada'),
  ((date_trunc('month', :'hoy'::date) - interval '2 months')::date, :zoe, 1, 20, 'Zoe Portada');
set role authenticated;
select prueba.ok(public.pos_carnet_guardar(:nami, '7302', '{"accesorio": "corona"}') ->> 'accesorio' = 'corona'
                 and (public.pos_carnet(:nami, '7302') ->> 'campeona')::boolean, 'la 1.ª del Top maid del mes pasado se pone la corona');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :rin, '7305', '{"accesorio": "corona"}'), 'solo de la Top maid', 'la 2.ª no');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :zoe, '7306', '{"accesorio": "corona"}'), 'solo de la Top maid', 'ni la de hace dos meses');
-- Al pasar el mes, deja de salir
reset role;
update public.mis_top_premios set mes = (mes - interval '1 month')::date where employee_id = :nami;
set role authenticated;
select public.pos_carnets(:mei, '7301') as eqc \gset
select prueba.ok(exists (select 1 from jsonb_array_elements(:'eqc'::jsonb -> 'todas') x where (x ->> 'id')::bigint = :nami and x ->> 'accesorio' is null and x ->> 'mascota' = 'panda'),
  'cuando ya no es la Top maid del mes, la corona deja de salir');
reset role;
update public.mis_top_premios set mes = (mes + interval '1 month')::date where employee_id = :nami;
set role authenticated;

-- ---------------------------------------------------------------- 6) Visitas: corazones (1 al día por perfil)
select public.pos_portada_corazon(:mei, '7301', :nami) as h1 \gset
select prueba.ok((:'h1'::jsonb ->> 'corazones')::int = 1, 'Mei le deja un corazón a Nami');
select prueba.falla(format('select public.pos_portada_corazon(%s, %L, %s)', :mei, '7301', :nami), 'Hoy ya le diste tu corazón', 'uno al día por perfil');
select prueba.ok((public.pos_portada_corazon(:mei, '7301', :rin) ->> 'corazones')::int = 1 and (public.pos_portada_corazon(:rin, '7305', :nami) ->> 'corazones')::int = 2,
  'a otro perfil sí, y otra compañera también');
select prueba.falla(format('select public.pos_portada_corazon(%s, %L, %s)', :mei, '7301', :mei), 'para tus compañeras', 'a sí misma no');
select prueba.falla(format('select public.pos_portada_corazon(%s, %L, %s)', :mei, '7301', :kai), 'Esa portada no está', 'solo a quien juega');
reset role;
update public.carnet_corazones set dia = dia - 1 where de = :mei and para = :nami;   -- (como si hubiera sido ayer)
set role authenticated;
select prueba.ok((public.pos_portada_corazon(:mei, '7301', :nami) ->> 'corazones')::int = 3, 'al otro día (de turno) le puede dejar otro');

-- ---------------------------------------------------------------- 7) Regalos: 2 tokens, 3 al día por quien regala
select public.pos_portada_regalo(:nami, '7302', :rin, 'estrella') as g1 \gset
select prueba.ok((:'g1'::jsonb ->> 'saldo')::int = 23 and (:'g1'::jsonb ->> 'regalos_hoy')::int = 1 and (:'g1'::jsonb ->> 'tope')::int = 3,
  'un sticker cuesta 2 tokens a quien regala');
select public.pos_portada_regalo(:nami, '7302', :rin, 'ramen') \g /dev/null
select public.pos_portada_regalo(:nami, '7302', :mei, 'onigiri') \g /dev/null
select prueba.falla(format('select public.pos_portada_regalo(%s, %L, %s, %L)', :nami, '7302', :zoe, 'dango'), 'Hoy ya diste 3 regalos', 'hasta 3 regalos al día');
reset role;
select prueba.ok(public.mis_saldo(:nami) = 19 and public.mis_saldo(:rin) = 12 and public.mis_saldo(:mei) = 4
                 and not exists (select 1 from public.mis_puntos where employee_id in (:rin, :mei) and (motivo = 'perfil_regalo' or delta > 0 and motivo like 'perfil%')),
  'quien regala pagó 6 (3 × 2); quien recibe no gana tokens');
set role authenticated;
select public.pos_portada_regalo(:mei, '7301', :rin, 'boba') \g /dev/null
select public.pos_portada_regalo(:mei, '7301', :rin, 'dango') \g /dev/null
select prueba.falla(format('select public.pos_portada_regalo(%s, %L, %s, %L)', :mei, '7301', :rin, 'sakura'), 'Te faltan 2 tokens para regalar', 'sin tokens no regala');
select prueba.falla(format('select public.pos_portada_regalo(%s, %L, %s, %L)', :luz, '7307', :luz, 'sakura'), 'para tus compañeras', 'a sí misma no');
select prueba.falla(format('select public.pos_portada_regalo(%s, %L, %s, %L)', :luz, '7307', :rin, 'diamante'), 'Ese sticker no existe', 'solo los 8 stickers');
reset role;
update public.carnet_regalos set dia = dia - 1 where de = :nami;   -- (como si hubiera sido ayer)
set role authenticated;
select prueba.ok((public.pos_portada_regalo(:nami, '7302', :zoe, 'corazon') ->> 'regalos_hoy')::int = 1, 'al otro día puede regalar otra vez');
-- No se venden ni se cambian: no entran a la mochila ni a la máquina, y venderlos por los drops no se puede
reset role;
select (select max(id) from public.carnet_regalos where para = :rin) as rg \gset
set role authenticated;
select prueba.po_falla(format('select public.drp_vender(%s, %L, %s)', :rin, '7305', :rg), 'un regalo no se vende como carta de la mochila');
select prueba.po_falla(format('select public.drp_vender_objeto(%s, %L, %s)', :rin, '7305', :rg), 'ni como potenciador');
reset role;
select prueba.ok(public.mis_saldo(:rin) = 12 and not exists (select 1 from public.com_compras where employee_id = :rin)
                 and not exists (select 1 from public.drp_cartas where employee_id = :rin),
  'los regalos no dan tokens ni entran a su mochila');
set role authenticated;

-- ---------------------------------------------------------------- 8) La portada de una compañera y la propia
select public.pos_portada(:mei, '7301', :rin) as v1 \gset
select prueba.ok((:'v1'::jsonb ->> 'nivel')::int = 2 and :'v1'::jsonb ->> 'marco' = 'plata' and :'v1'::jsonb ->> 'fondo' = 'tokio'
                 and (:'v1'::jsonb -> 'portada' ->> 'corazones')::int = 1 and jsonb_array_length(:'v1'::jsonb -> 'portada' -> 'regalos') = 4
                 and not exists (select 1 from jsonb_array_elements(:'v1'::jsonb -> 'portada' -> 'regalos') x where x ? 'de')
                 and jsonb_array_length(:'v1'::jsonb -> 'portada' -> 'vitrina') = 2 and :'v1'::jsonb -> 'portada' -> 'vitrina' -> 0 ->> 'nombre' is not null
                 and not (:'v1'::jsonb ? 'puntos') and not (:'v1'::jsonb ? 'saldo') and :'v1'::jsonb -> 'visita' @> '{"precio": 2, "tope": 3, "propia": false}'
                 and (:'v1'::jsonb -> 'visita' ->> 'corazon_hoy')::boolean and (:'v1'::jsonb -> 'visita' ->> 'regalos_hoy')::int = 2,
  'la portada de Rin vista por Mei: su nivel, su marco, su fondo, sus corazones, sus regalos (sin quién los mandó), su vitrina, sin sus tokens, y lo de Mei hoy');
select prueba.ok(:'v1'::jsonb -> 'portada' -> 'datos_val' ? 'mesas' and :'v1'::jsonb -> 'portada' -> 'datos_val' ? 'estrellas'
                 and (:'v1'::jsonb -> 'portada' -> 'datos_val' ->> 'logros')::int = 2, 'sin elegir, muestra sus mesas, sus estrellas y sus logros');
select public.pos_portada(:rin, '7305', :rin) as v2 \gset
select prueba.ok((:'v2'::jsonb -> 'visita' ->> 'propia')::boolean and not exists (select 1 from jsonb_array_elements(:'v2'::jsonb -> 'portada' -> 'regalos') x where not x ? 'de'),
  'en la suya ve quién le mandó cada regalo');
select public.pos_carnets(:rin, '7305') as yo \gset
select prueba.ok((:'yo'::jsonb -> 'yo' -> 'portada' ->> 'corazones')::int = 1 and jsonb_array_length(:'yo'::jsonb -> 'yo' -> 'portada' -> 'regalos') = 4
                 and :'yo'::jsonb -> 'yo' -> 'portada' -> 'regalos' -> 0 ->> 'de' is not null,
  'su propia portada llega con su carnet (pos_carnets): corazones y regalos con quién los mandó');
select prueba.falla(format('select public.pos_portada(%s, %L, %s)', :mei, '7301', :kai), 'Esa portada no está', 'quien no juega no tiene portada');
select prueba.falla(format('select public.pos_portada(%s, %L, %s)', :kai, '7304', :rin), 'quienes juegan', 'y no visita');
-- Los últimos 6 regalos
reset role;
insert into public.carnet_regalos (de, para, sticker, precio, dia) select :luz, :rin, 'sakura', 2, :'hoy'::date - 5 from generate_series(1, 4);
set role authenticated;
select prueba.ok(jsonb_array_length(public.pos_portada(:mei, '7301', :rin) -> 'portada' -> 'regalos') = 6
                 and (public.pos_portada(:mei, '7301', :rin) -> 'portada' ->> 'regalos_total')::int = 8, 'la portada lleva sus últimos 6 regalos');

-- ---------------------------------------------------------------- 9) Sus datos: días en el equipo, racha de misiones, plato que más vende, plato favorito
reset role;
update public.employees set start_date = :'hoy'::date - 9 where id = :luz;
-- Su misión cumplida ayer y anteayer; hace 3 días trabajó sin cumplirla (corta) y hace 5, otra. Hoy trabajó y todavía no.
insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos) values (:luz, :'hoy'::date - 1, 1, 'Misión de prueba', 1),
  (:luz, :'hoy'::date - 2, 2, 'Misión de prueba', 2), (:luz, :'hoy'::date - 5, 1, 'Misión de prueba', 1);
select prueba.po_comanda(:luz, public.mis_turno_ini(:'hoy'::date - 3) + interval '10 hours', '[{"d": "Taiyaki"}]', :tokio1) \g /dev/null
select prueba.po_comanda(:luz, public.mis_turno_ini(:'hoy'::date) + interval '2 hours', '[{"d": "Tonkotsu", "q": 3}, {"d": "Taiyaki"}]', :tokio1) \g /dev/null
set role authenticated;
select public.pos_carnet_guardar(:luz, '7307', '{"datos": ["dias", "racha", "plato"]}') \g /dev/null
select public.pos_portada(:mei, '7301', :luz) -> 'portada' -> 'datos_val' as dv \gset
select prueba.ok(:'dv'::jsonb = '{"dias": 10, "racha": 2, "plato": "Tonkotsu"}'::jsonb,
  'días en el equipo (desde su ingreso), racha de misiones (hoy no corta, un día sin misión sí) y el plato que más vende: ' || :'dv');
select public.pos_portada(:luz, '7307', :mei) -> 'portada' -> 'datos_val' as dm \gset
select prueba.ok(:'dm'::jsonb ->> 'favorito' = 'Tonkotsu' and (:'dm'::jsonb ->> 'racha')::int = 0 and :'dm'::jsonb ? 'dias',
  'y su plato favorito: ' || :'dm');
select prueba.ok(public.pos_portada(:mei, '7301', :mei) ->> 'frase' = '¡Hoy vengo con todo!' and public.pos_portada(:luz, '7307', :mei) ->> 'estado' = 'energia',
  'su frase y su estado del día salen en su portada');

-- ---------------------------------------------------------------- 10) Lo que ya habían elegido sigue valiendo
reset role;
insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta, usado, datos)
select :sol, c.id, 'insignia', 0, :'hoy'::date, :'hoy'::date, true, '{"insignia": "estrella"}' from public.com_catalogo c where c.efecto = 'insignia' limit 1;
insert into public.carnet (employee_id, color, cumple, frase, plato_id, avatar, tema, fondo, vitrina, celebracion, dorado)
values (:sol, 'noche', date '2000-03-15', 'Cada mesa es una partida nueva.', :tonkotsu, 'gato', 'dango', 'olas', '{pin_estrella}', 'sakura', false);
set role authenticated;
select public.pos_carnets(:sol, '7303') -> 'yo' as so \gset
select prueba.ok(:'so'::jsonb @> '{"color": "noche", "avatar": "gato", "tema": "dango", "fondo": "olas", "vitrina": ["pin_estrella"], "celebracion": "sakura", "frase": "Cada mesa es una partida nueva."}'
                 and :'so'::jsonb ->> 'plato' = 'Tonkotsu' and :'so'::jsonb -> 'datos' = '["mesas", "estrellas", "logros"]'::jsonb and :'so'::jsonb ->> 'marco' is null,
  'lo que eligió antes sale igual (el marco, sin elegir, es el de su nivel)');
select prueba.ok(public.pos_carnet_guardar(:sol, '7303', '{"color": "noche", "avatar": "gato", "tema": "dango", "fondo": "olas", "vitrina": ["pin_estrella"], "celebracion": "sakura"}')
                 @> '{"fondo": "olas", "vitrina": ["pin_estrella"]}', 'y lo puede volver a guardar tal cual');
select prueba.ok(public.pos_portada(:mei, '7301', :sol) -> 'portada' -> 'vitrina' = '[{"k": "pin_estrella", "nombre": "Pin estrella", "rareza": null}]'::jsonb,
  'su pin de honor sale en la vitrina de su portada');

-- ---------------------------------------------------------------- 11) Con el PIN de cada una, y nada por fuera
select prueba.falla(format('select public.pos_portada(%s, %L, %s)', :mei, '0000', :rin), 'PIN', 'ver una portada pide el PIN');
select prueba.falla(format('select public.pos_portada_comprar(%s, %L, %L)', :nami, '0000', 'accesorio:lazo'), 'PIN', 'comprar pide el PIN');
select prueba.falla(format('select public.pos_portada_corazon(%s, %L, %s)', :luz, '0000', :rin), 'PIN', 'el corazón pide el PIN');
select prueba.falla(format('select public.pos_portada_regalo(%s, %L, %s, %L)', :luz, '0000', :rin, 'ramen'), 'PIN', 'el regalo pide el PIN');
select prueba.falla(format('select public.pos_carnet_guardar(%s, %L, %L)', :luz, '0000', '{"estado": "feliz"}'), 'PIN', 'guardar pide el PIN');
reset role;
select prueba.ok(public.mis_saldo(:nami) = 17 and public.mis_saldo(:luz) = 5, 'con el PIN equivocado no se gastó nada');
set role authenticated;
select prueba.falla('select * from public.carnet_compras', 'permission denied', 'las compras no se leen desde la tablet');
select prueba.falla('select * from public.carnet_regalos', 'permission denied', 'ni los regalos');
select prueba.falla('select * from public.carnet_corazones', 'permission denied', 'ni los corazones');
select prueba.falla(format('select public.carnet_portada(%s, true, null)', :rin), 'permission denied', 'ni la portada por fuera');
select prueba.falla(format('select public.carnet_pieza_falta(%s, %L, %L, 5)', :rin, 'fondo', 'tokio'), 'permission denied', 'ni las reglas por fuera');
reset role;
set role anon;
select prueba.falla(format('select public.pos_portada(%s, %L, %s)', :mei, '7301', :rin), 'permission denied', 'nadie de afuera ve una portada');
select prueba.falla(format('select public.pos_portada_regalo(%s, %L, %s, %L)', :mei, '7301', :rin, 'ramen'), 'permission denied', 'ni regala');
reset role;
select prueba.ok((select relrowsecurity from pg_class where oid = 'public.carnet_regalos'::regclass)
                 and (select relrowsecurity from pg_class where oid = 'public.carnet_compras'::regclass)
                 and (select relrowsecurity from pg_class where oid = 'public.carnet_corazones'::regclass)
                 and not exists (select 1 from pg_policies where tablename in ('carnet_compras', 'carnet_regalos', 'carnet_corazones')),
  'las tablas nuevas tienen RLS y ninguna política');
select prueba.ok(exists (select 1 from public.pos_log where employee_id = :rin and action = 'carnet_compra')
                 and exists (select 1 from public.pos_log where employee_id = :nami and action = 'carnet_regalo'), 'compras y regalos quedan en el registro');

select prueba.ok(true, 'PASARON las pruebas de la portada de idol');
rollback;
