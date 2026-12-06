-- Inventario parte 2 (Edgar, 2/12 y 6/12): compras con la foto de la factura. La IA deja la compra en borrador; Edgar revisa y
-- confirma: sube el stock, cambia el precio (más de 5 % pide aprobación y dice qué platos pierden margen) y la factura queda en el
-- Excel del contador, no en Ganancia. Bs → Ref con el dólar BCV; IVA al costo; IGTF al gasto. Todo se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
insert into public.staff (email, role) values ('dueno@prueba.test', 'dueño'), ('tablet@prueba.test', 'sala'), ('puente@prueba.test', 'impresora')
  on conflict do nothing;
select public.pos_dia_turno(now()) hoy, (now() at time zone 'America/Caracas')::date hoyc \gset
-- Dos insumos, una preparación con uno de ellos y dos platos (uno lo lleva directo y otro dentro de la preparación)
insert into public.ingredients (name, buy_unit, buy_qty, buy_price) values ('Wakame Prueba', 'kg', 1, 10), ('Envase Prueba', 'unidad', 50, 15);
select (select id from public.ingredients where name = 'Wakame Prueba') wak, (select id from public.ingredients where name = 'Envase Prueba') env \gset
insert into public.ingredients (name, buy_unit, buy_qty, is_prep) values ('Salsa Base Prueba', 'l', 1, true);
select id as salsa from public.ingredients where name = 'Salsa Base Prueba' \gset
insert into public.prep_items (prep_id, ingredient_id, qty, unit) values (:salsa, :wak, 200, 'g');
insert into public.categories (name) values ('Categoría Prueba Inv') returning id as cat \gset
insert into public.dishes (category_id, name, price) values (:cat, 'Ramen Prueba Inv', 11.60) returning id as ramen \gset
insert into public.dishes (category_id, name, price, variants) values (:cat, 'Gyoza Prueba Inv', 5.80, '[{"label": "Peq", "price": 5.80}, {"label": "Gr", "price": 9.28}]')
  returning id as gyoza \gset
insert into public.recipe_items (dish_id, variant, ingredient_id, qty, unit) values (:ramen, '', :wak, 50, 'g'), (:ramen, '', :env, 1, 'unidad'),
  (:gyoza, 'Gr', :salsa, 100, 'ml');
-- Tasas: ayer y hoy (dólar 380 y 390 Bs; euro 400 y 410)
insert into public.pos_rates (rate_date, eur, usd, source) values (:'hoyc'::date - 1, 400, 380, 'bcv'), (:'hoyc', 410, 390, 'bcv')
  on conflict (rate_date) do update set eur = excluded.eur, usd = excluded.usd, source = excluded.source;

-- 1) Utilidades
select prueba.ok(public.inv_rif('j-12.345.678-9') = 'J123456789' and public.inv_rif('abc') = '' and public.inv_rif(null) = '',
  'el RIF se guarda sin guiones ni puntos, y uno que no es RIF queda vacío');
select prueba.ok(public.inv_norm('  ENVASE Bambú, PAQ x50 ') = 'envase bambu paq x50', 'los nombres se comparan sin mayúsculas, acentos ni signos');
select prueba.ok(public.inv_tasa_usd(:'hoyc'::date - 1) = 380 and public.inv_tasa_usd(:'hoyc') = 390 and public.inv_tasa_usd(:'hoyc'::date + 3) = 390,
  'la tasa del dólar de una fecha es la última publicada hasta ese día');
select prueba.ok(public.inv_sugerir(null, 'WAKAME PRUEBA DESHIDRATADO') ->> 'ingredient_id' = :'wak' and public.inv_sugerir(null, 'WAKAME PRUEBA') ->> 'por' = 'nombre'
             and public.inv_sugerir(null, 'Salsa Base Prueba') = '{}'::jsonb and public.inv_sugerir(null, 'algo que no existe') = '{}'::jsonb,
  'sin nada aprendido, una línea se empareja con el insumo cuyo nombre aparece completo (nunca con una preparación)');
select prueba.ok(public.inv_factor_unidad('KG', 'kg') = 1 and public.inv_factor_unidad('gr', 'kg') = 0.001 and public.inv_factor_unidad('LTS', 'ml') = 1000
             and public.inv_factor_unidad('UND', 'unidad') = 1 and public.inv_factor_unidad('CAJA', 'unidad') is null,
  'el factor por defecto convierte las unidades conocidas y deja en blanco las que no sabe (CAJA)');

-- 2) Permisos: ni la tablet ni nadie de afuera
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
select prueba.falla($q$select public.inv_compra_leida(null, '{}')$q$, 'Sin permiso', 'la tablet no puede crear compras');
select prueba.falla($q$select public.gestion_compras(30)$q$, 'Sin permiso', 'la tablet no ve las compras');
select prueba.falla($q$select public.inv_catalogo_ia()$q$, 'Sin permiso', 'la tablet no ve el catálogo para la IA');
reset role;
select prueba.ok(not has_function_privilege('anon', 'public.inv_compra_confirmar(bigint, jsonb, boolean)', 'execute')
             and not has_function_privilege('anon', 'public.inv_compra_leida(text, jsonb, text)', 'execute')
             and not has_function_privilege('authenticated', 'public.inv_platos_precio(bigint, numeric)', 'execute')
             and not has_function_privilege('authenticated', 'public.inv_sugerir(bigint, text)', 'execute'),
  'las funciones de compras no se pueden llamar desde afuera, y las internas tampoco desde la sesión');

-- 3) La IA deja una factura en Bs en borrador (la función «factura» llama con la llave de servicio)
set role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', false) \g /dev/null
select public.inv_compra_leida('2026-12/0123456789abcdef0123456789abcdef.jpg', jsonb_build_object(
  'proveedor', 'Distribuidora Prueba, C.A.', 'rif', 'J-12345678-9', 'numero', '000123', 'fecha', (:'hoyc'::date - 1)::text, 'moneda', 'Bs',
  'subtotal', 9880, 'iva', 1520, 'total', 11400,
  'lineas', jsonb_build_array(
    jsonb_build_object('texto', 'WAKAME SECO 1KG', 'cantidad', 2, 'unidad', 'KG', 'precio', 1900, 'iva_pct', 16, 'total', 3800, 'insumo_id', :wak),
    jsonb_build_object('texto', 'ENVASE BAMBU PAQ X 50', 'cantidad', 1, 'unidad', 'PAQ', 'precio', 5700, 'iva_pct', 16, 'total', 5700, 'insumo_id', :env, 'factor', 50),
    jsonb_build_object('texto', 'FLETE', 'cantidad', 1, 'unidad', '', 'precio', 380, 'iva_pct', 0, 'total', 380),
    jsonb_build_object('texto', 'línea rota', 'cantidad', 0, 'total', 5),
    '"no es un objeto"'::jsonb)), 'dueno@prueba.test') as c1 \gset
reset role;
select prueba.ok((select estado = 'borrador' and supplier_id is null and rif = 'J123456789' and tasa = 380 and tasa_fuente = 'bcv' and moneda = 'Bs'
                         and fecha = :'hoyc'::date - 1 and subtotal = 9880 and total = 11400 from public.inv_compras where id = :c1),
  'la compra queda en borrador, con el RIF limpio y la tasa del dólar BCV de la fecha de la factura (no traía tasa impresa)');
select prueba.ok((select count(*) from public.inv_compra_lineas where compra_id = :c1) = 3
             and (select ingredient_id = :wak and factor = 1 and sugerido ->> 'por' = 'ia' from public.inv_compra_lineas where compra_id = :c1 and pos = 1)
             and (select ingredient_id = :env and factor = 50 from public.inv_compra_lineas where compra_id = :c1 and pos = 2)
             and (select ingredient_id is null and (sugerido ->> 'revisar')::boolean from public.inv_compra_lineas where compra_id = :c1 and pos = 3),
  'las líneas buenas quedan con su insumo y su factor (KG → 1 por kg); la que no se sabe queda para revisar; las rotas no entran');
select prueba.ok((select stock_qty from public.ingredients where id = :wak) = 0 and not exists (select 1 from public.inventory_movements where ingredient_id in (:wak, :env)),
  'el borrador no mueve el stock');

-- 4) Edgar revisa (Gestión): la vista previa no guarda nada
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false) \g /dev/null
select prueba.falla(format('select public.inv_compra_confirmar(%s, null, true)', :c1), 'no tiene insumo', 'una línea sin insumo no deja confirmar (o se marca «no es inventario»)');
select jsonb_build_object('lineas', jsonb_build_array(
  jsonb_build_object('texto', 'WAKAME SECO 1KG', 'cantidad', 2, 'unidad', 'KG', 'precio', 1900, 'iva_pct', 16, 'total', 3800, 'ingredient_id', :wak, 'factor', 1, 'aprobar', true),
  jsonb_build_object('texto', 'ENVASE BAMBU PAQ X 50', 'cantidad', 1, 'unidad', 'PAQ', 'precio', 5700, 'iva_pct', 16, 'total', 5700, 'ingredient_id', :env, 'factor', 50),
  jsonb_build_object('texto', 'FLETE', 'cantidad', 1, 'precio', 380, 'iva_pct', 0, 'total', 380, 'omitir', true))) as datos1 \gset
select public.inv_compra_confirmar(:c1, :'datos1'::jsonb, true) as prev \gset
select prueba.ok((:'prev'::jsonb ->> 'total_ref')::numeric = 30.00 and (:'prev'::jsonb ->> 'tasa')::numeric = 380 and (:'prev'::jsonb ->> 'proveedor_nuevo')::boolean
             and :'prev'::jsonb ->> 'proveedor' = 'Distribuidora Prueba, C.A.'
             and (:'prev'::jsonb ->> 'iva')::numeric = 1520 and (:'prev'::jsonb ->> 'total')::numeric = 11400 and jsonb_array_length(:'prev'::jsonb -> 'avisos') = 0,
  'la vista previa: Bs 11.400 a 380 = Ref 30,00 con IVA (11,60 + 17,40 + 1,00 del flete), proveedor nuevo y sin avisos (cuadra con lo impreso)');
select prueba.ok((select (l ->> 'costo_ref')::numeric = 11.60 and (l ->> 'qty_stock')::numeric = 2 and (l ->> 'precio_nuevo')::numeric = 5.80
                         and (l ->> 'cambio_pct')::numeric = -42 and (l ->> 'pide_aprobacion')::boolean
                  from jsonb_array_elements(:'prev'::jsonb -> 'lineas') l where l ->> 'texto' = 'WAKAME SECO 1KG')
             and (select (l ->> 'costo_ref')::numeric = 17.40 and (l ->> 'qty_stock')::numeric = 50 and (l ->> 'precio_nuevo')::numeric = 17.40
                         and (l ->> 'cambio_pct')::numeric = 16 and (l ->> 'pide_aprobacion')::boolean
                  from jsonb_array_elements(:'prev'::jsonb -> 'lineas') l where l ->> 'texto' = 'ENVASE BAMBU PAQ X 50'),
  'cada línea: el costo con IVA en Ref, lo que sube el stock, el precio nuevo del paquete y el cambio (−42 % y +16 %: piden aprobación)');
select prueba.ok((select bool_or(p ->> 'plato' = 'Ramen Prueba Inv' and (p ->> 'costo_antes')::numeric = 0.80 and (p ->> 'costo_despues')::numeric = 0.59)
                         and bool_or(p ->> 'plato' = 'Gyoza Prueba Inv' and p ->> 'tamano' = 'Gr' and (p ->> 'costo_antes')::numeric = 0.20 and (p ->> 'costo_despues')::numeric = 0.12)
                  from jsonb_array_elements(:'prev'::jsonb -> 'lineas') l, jsonb_array_elements(l -> 'platos') p where l ->> 'texto' = 'WAKAME SECO 1KG')
             and (select bool_and((p ->> 'margen_despues')::numeric < (p ->> 'margen_antes')::numeric) and count(*) = 1
                  from jsonb_array_elements(:'prev'::jsonb -> 'lineas') l, jsonb_array_elements(l -> 'platos') p where l ->> 'texto' = 'ENVASE BAMBU PAQ X 50'),
  'dice qué platos cambian de costo, también los que lo llevan dentro de una preparación; con el envase más caro el ramen pierde margen');
select prueba.ok((select buy_price from public.ingredients where id = :wak) = 10 and (select buy_price from public.ingredients where id = :env) = 15
             and (select buy_price from public.ingredients where id = :salsa) = 2.00
             and not exists (select 1 from public.price_updates where ingredient_id in (:wak, :env)) and not exists (select 1 from public.price_history where ingredient_id in (:wak, :env))
             and not exists (select 1 from public.inv_alias) and not exists (select 1 from public.suppliers where rif = 'J123456789')
             and (select estado from public.inv_compras where id = :c1) = 'borrador' and (select count(*) from public.inv_compra_lineas where compra_id = :c1) = 3,
  'la vista previa no cambió nada: ni precios (tampoco el de la preparación), ni historial, ni proveedores, ni lo aprendido, ni la compra');

-- 5) Confirmar: aprueba el wakame de una vez; el envase queda pendiente en Insumos
reset role;
select public.kpi_calc(:'hoyc'::date - 1, :'hoyc'::date - 1) as kpi0 \gset
set role authenticated;
select public.inv_compra_confirmar(:c1, :'datos1'::jsonb, false) as conf \gset
reset role;
select prueba.ok((:'conf'::jsonb ->> 'estado') = 'confirmada' and (:'conf'::jsonb -> 'precios' ->> 'aprobados')::int = 1 and (:'conf'::jsonb -> 'precios' ->> 'pendientes')::int = 1
             and (:'conf'::jsonb -> 'precios' ->> 'aplicados')::int = 0 and (:'conf'::jsonb ->> 'total_ref')::numeric = 30.00,
  'confirmada: un precio aprobado con la compra y otro pendiente');
select prueba.ok((select buy_price from public.ingredients where id = :wak) = 5.80 and (select buy_price from public.ingredients where id = :env) = 15
             and (select status from public.price_updates where ingredient_id = :env) = 'pending' and (select source from public.price_updates where ingredient_id = :wak) = 'factura'
             and (select buy_price from public.ingredients where id = :salsa) = 1.16,
  'el wakame queda a 5,80 por kg (y la preparación se recalcula); el envase espera aprobación en Insumos con su precio de 17,40');
select prueba.ok((select stock_qty from public.ingredients where id = :wak) = 2 and (select stock_qty from public.ingredients where id = :env) = 50
             and (select inv_active from public.ingredients where id = :env)
             and (select cost from public.inventory_movements where ingredient_id = :wak and kind = 'compra' and source = 'compra:' || :c1) = 11.60
             and (select cost from public.inventory_movements where ingredient_id = :env and kind = 'compra' and source = 'compra:' || :c1) = 17.40,
  'sube el stock (2 kg y 50 envases) y cada movimiento guarda lo que costó de verdad');
select prueba.ok((select s.rif = 'J123456789' and s.name = 'Distribuidora Prueba, C.A.' from public.inv_compras c join public.suppliers s on s.id = c.supplier_id where c.id = :c1)
             and (select count(*) from public.inv_alias a join public.inv_compras c on c.supplier_id = a.supplier_id where c.id = :c1) = 2
             and (select factor from public.inv_alias where clave = 'envase bambu paq x 50') = 50,
  'crea el proveedor con su RIF y aprende cómo llama a cada insumo (el flete no)');
select prueba.ok((select total_ref = 30.00 and igtf_ref = 0 and expense_id is null and confirmada_por = 'dueno@prueba.test' from public.inv_compras where id = :c1)
             and exists (select 1 from public.pos_facturas where path = '2026-12/0123456789abcdef0123456789abcdef.jpg' and kind = 'compra' and (detail ->> 'compra_id')::bigint = :c1),
  'la compra guarda su total en Ref, quién la confirmó, y su foto queda en las facturas de Gestión');
select public.kpi_calc(:'hoyc'::date - 1, :'hoyc'::date - 1) as kpi1 \gset
set role authenticated;
select public.gestion_contador(:'hoyc'::date - 1) as cont \gset
reset role;
select prueba.ok(jsonb_array_length(jsonb_path_query_array(:'kpi0'::jsonb, '$.**.gastos')) > 0
             and jsonb_path_query_array(:'kpi1'::jsonb, '$.**.gastos') = jsonb_path_query_array(:'kpi0'::jsonb, '$.**.gastos'),
  'la compra no cambia los gastos de Ganancia (ya resta el costo por receta)');
select prueba.ok(exists (select 1 from jsonb_array_elements(:'cont'::jsonb -> 'gastos') g where g ->> 'tipo' = 'Compra con factura' and g ->> 'clase' = 'compra'
                   and (g ->> 'monto')::numeric = 30.00 and (g ->> 'factura')::boolean and g ->> 'concepto' = 'Compra a Distribuidora Prueba, C.A. · factura 000123'),
  'en el Excel del contador sale como «Compra con factura», en Ref con IVA y con su foto');

-- 6) La segunda factura del mismo proveedor: ya sabe qué es cada cosa, aunque la IA se equivoque
set role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', false) \g /dev/null
select public.inv_compra_leida('2026-12/0123456789abcdef0123456789abcde2.jpg', jsonb_build_object(
  'proveedor', 'DISTRIBUIDORA PRUEBA', 'rif', 'J123456789', 'numero', '000123', 'fecha', :'hoyc'::text, 'moneda', 'USD', 'igtf', 0.17,
  'lineas', jsonb_build_array(jsonb_build_object('texto', 'Wakame seco 1kg', 'cantidad', 1, 'unidad', 'KG', 'precio', 5.6, 'iva_pct', 0, 'total', 5.6, 'insumo_id', :env, 'factor', 9)))) as c2 \gset
reset role;
select prueba.ok((select c.supplier_id = (select supplier_id from public.inv_compras where id = :c1) and c.tasa is null and c.moneda = 'USD' from public.inv_compras c where c.id = :c2)
             and (select ingredient_id = :wak and factor = 1 and sugerido ->> 'por' = 'alias' from public.inv_compra_lineas where compra_id = :c2),
  'la reconoce por el RIF y empareja la línea con lo aprendido (wakame, 1 por kg) aunque la IA dijera otra cosa');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false) \g /dev/null
select prueba.falla(format('select public.inv_compra_confirmar(%s, null, true)', :c2), 'ya se cargó', 'la misma factura del mismo proveedor no se carga dos veces');
select public.inv_compra_confirmar(:c2, '{"numero": "000124"}', false) as conf2 \gset
reset role;
select prueba.ok((select buy_price from public.ingredients where id = :wak) = 5.60 and (:'conf2'::jsonb -> 'precios' ->> 'aplicados')::int = 1
             and (select stock_qty from public.ingredients where id = :wak) = 3,
  'en $ va 1 a 1: el wakame baja a 5,60 (menos de 5 %: se aplica solo) y el stock llega a 3 kg');
select prueba.ok((select e.amount = 0.17 and e.kind = 'variable' and e.expense_date = :'hoyc'::date and e.concept = 'IGTF · compra a Distribuidora Prueba, C.A. · factura 000124'
                  from public.inv_compras c join public.expenses e on e.id = c.expense_id where c.id = :c2)
             and (select igtf_ref from public.inv_compras where id = :c2) = 0.17,
  'el IGTF queda como gasto variable del día de la factura (ese sí cuenta en Ganancia)');

-- 7) Anular y descartar
set role authenticated;
select prueba.falla(format('select public.inv_compra_anular(%s, %L)', :c2, ''), 'por qué', 'para anular hay que decir por qué');
select prueba.falla(format('select public.inv_compra_descartar(%s)', :c2), 'borrador', 'una compra confirmada no se descarta: se anula');
select public.inv_compra_anular(:c2, 'era de otro local') as anu \gset
reset role;
select prueba.ok((select estado = 'anulada' and expense_id is null and anulada_por = 'dueno@prueba.test' from public.inv_compras where id = :c2)
             and (select stock_qty from public.ingredients where id = :wak) = 2
             and not exists (select 1 from public.expenses where concept like 'IGTF · compra a Distribuidora Prueba%')
             and exists (select 1 from public.inventory_movements where kind = 'ajuste' and source = 'compra-anulada:' || :c2 and delta = -1),
  'anulada: el stock vuelve (3 → 2 kg) con un ajuste y su IGTF sale de Gastos');
set role authenticated;
select public.inv_compra_leida(null, '{}') as c3 \gset
select prueba.ok((select estado = 'borrador' and moneda = 'Bs' and tasa = 390 from public.inv_compras where id = :c3), 'Gestión puede empezar una compra a mano (en Bs, con la tasa del día)');
select public.inv_compra_descartar(:c3) \g /dev/null
select public.gestion_compras(30) as lista \gset
select public.inv_compra_ver(:c1) as ver \gset
reset role;
select prueba.ok(not exists (select 1 from public.inv_compras where id = :c3)
             and (select count(*) from jsonb_array_elements(:'lista'::jsonb) x where (x ->> 'id')::bigint in (:c1, :c2)) = 2
             and (select x ->> 'proveedor' = 'Distribuidora Prueba, C.A.' and (x ->> 'lineas')::int = 3 from jsonb_array_elements(:'lista'::jsonb) x where (x ->> 'id')::bigint = :c1)
             and jsonb_array_length(:'ver'::jsonb -> 'lineas') = 3 and :'ver'::jsonb -> 'proveedor_ficha' ->> 'rif' = 'J123456789'
             and (select l -> 'insumo' ->> 'nombre' = 'Wakame Prueba' from jsonb_array_elements(:'ver'::jsonb -> 'lineas') l where l ->> 'texto' = 'WAKAME SECO 1KG'),
  'el borrador se descarta; la lista y la ficha de la compra traen proveedor, líneas e insumo');

-- 8) Nadie puede volver a leer una foto de una compra ya confirmada; una foto con otra forma no entra
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false) \g /dev/null
select prueba.falla($q$select public.inv_compra_leida('2026-12/0123456789abcdef0123456789abcdef.jpg', '{}')$q$, 'ya es de la compra', 'una foto ya confirmada no se vuelve a leer');
select prueba.falla($q$select public.inv_compra_leida('../otra/cosa.png', '{}')$q$, 'no es válida', 'solo fotos con la ruta que arma Gestión');
reset role;

-- 9) La tasa del dólar la trae la laptop junto con el euro; a mano solo se cambia el euro
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false) \g /dev/null
select public.pos_set_rate(420, 'bcv', null, null, :'hoyc'::date + 1, 400) \g /dev/null
select public.pos_set_rate(420, 'bcv', null, null, :'hoyc'::date + 1) \g /dev/null
select public.pos_set_rate(430, 'bcv', null, null, :'hoyc'::date + 2, 4000) \g /dev/null
reset role;
select prueba.ok((select usd = 400 and eur = 420 from public.pos_rates where rate_date = :'hoyc'::date + 1)
             and (select usd is null from public.pos_rates where rate_date = :'hoyc'::date + 2),
  'la laptop guarda el dólar con el euro; si después no lo trae, queda el que estaba; uno que no tiene sentido junto al euro no entra');
rollback;
\echo TODAS LAS PRUEBAS DE LAS COMPRAS CON FACTURA PASARON
