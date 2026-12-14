-- Conteo guiado (Inventario parte 2, hito B; Edgar, 14/12): en la tablet de caja se cuenta uno por uno por zona, por lugar y
-- por nombre: paquetes cerrados más lo abierto, «No hay» (0) o «No lo encuentro». Cada anotación se guarda al momento en el
-- conteo abierto de la zona; el stock cambia solo al guardar. A ciegas: la ronda no trae lo que dice el sistema.
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
-- (sin conteos abiertos de antes)
update public.inv_conteos set estado = 'descartado' where estado = 'abierto';
insert into public.ingredients (name, buy_unit, buy_qty, buy_price, zone) values
  ('Aceite Conteo Prueba', 'ml', 400, 4, 'cocina'), ('Queso Conteo Prueba', 'kg', 1, 8, 'cocina'),
  ('Alga Conteo Prueba', 'kg', 1, 10, 'cocina'), ('Vaso Conteo Prueba', 'unidad', 50, 5, 'afuera');
insert into public.ingredients (name, buy_unit, buy_qty, is_prep, zone) values ('Caldo Conteo Prueba', 'l', 1, true, 'cocina');
select (select id from public.ingredients where name = 'Aceite Conteo Prueba') ace, (select id from public.ingredients where name = 'Queso Conteo Prueba') que,
       (select id from public.ingredients where name = 'Alga Conteo Prueba') alg, (select id from public.ingredients where name = 'Vaso Conteo Prueba') vas,
       (select id from public.ingredients where name = 'Caldo Conteo Prueba') cal,
       (select id from public.employees where name = 'Cajera Prueba') caja, (select id from public.employees where name = 'Mesera Prueba') mesera \gset
-- El queso ya se llevaba: el sistema dice 3 kg
update public.ingredients set stock_qty = 3, inv_active = true where id = :que;

set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null

-- ---------------------------------------------------------------- 1) Empezar
select public.pos_conteo_inicio(:mesera, '2222') as ini \gset
select public.pos_conteo_abrir(:mesera, '2222', 'cocina') as a1 \gset
select public.pos_conteo_abrir(:caja, '1111', 'cocina') as a2 \gset
reset role;
select (:'a1'::jsonb ->> 'id')::bigint as c1 \gset
select prueba.ok(jsonb_array_length(:'ini'::jsonb -> 'zonas') = 2 and :'ini'::jsonb -> 'zonas' -> 0 ->> 'zona' = 'cocina'
                 and :'ini'::jsonb -> 'zonas' -> 1 ->> 'zona' = 'afuera'
                 and (:'ini'::jsonb -> 'zonas' -> 0 ->> 'total')::int = (select count(*) from public.ingredients where zone = 'cocina' and not is_prep)
                 and (:'ini'::jsonb -> 'zonas' -> 0 ->> 'activos')::int = (select count(*) from public.ingredients where zone = 'cocina' and not is_prep and inv_active)
                 and :'ini'::jsonb -> 'zonas' -> 0 -> 'abierto' = 'null'::jsonb and jsonb_typeof(:'ini'::jsonb -> 'ventas_hoy') = 'boolean',
  'inicio: las dos zonas con sus insumos (sin las preparaciones), cuántos ya se llevan y sin conteo abierto');
select prueba.ok((:'a2'::jsonb ->> 'id')::bigint = :c1 and (select count(*) from public.inv_conteos where estado = 'abierto' and zona = 'cocina') = 1
                 and exists (select 1 from public.pos_log where action = 'conteo_empezado' and (detail ->> 'conteo')::bigint = :c1),
  'un solo conteo abierto por zona: otra persona (u otra tablet) que entra sigue el mismo');
select prueba.ok((select bool_and(x ? 'paquete' and x ? 'unidad' and not (x ? 'stock') and not (x ? 'stock_qty'))
                  from jsonb_array_elements(:'a1'::jsonb -> 'items') x)
                 and exists (select 1 from jsonb_array_elements(:'a1'::jsonb -> 'items') x where (x ->> 'id')::bigint = :ace and (x ->> 'paquete')::numeric = 400 and x ->> 'unidad' = 'ml')
                 and not exists (select 1 from jsonb_array_elements(:'a1'::jsonb -> 'items') x where (x ->> 'id')::bigint in (:vas, :cal)),
  'la ronda trae paquete y unidad pero no lo que dice el sistema (a ciegas), y deja fuera las preparaciones y lo de afuera');

-- ---------------------------------------------------------------- 2) Anotar
set role authenticated;
select public.pos_conteo_anotar(:mesera, '2222', :c1, :ace, 'contado', 2, 150, 'nevera') as n1 \gset
select public.pos_conteo_anotar(:mesera, '2222', :c1, :que, 'contado', 1, 0.2) as n2 \gset
select public.pos_conteo_anotar(:mesera, '2222', :c1, :alg, 'no_encontrado', null, null, 'despensa') as n3 \gset
select prueba.falla(format('select public.pos_conteo_anotar(%s, %L, %s, %s, %L, 1.5, 0)', :mesera, '2222', :c1, :ace, 'contado'), 'van enteros',
  'los paquetes cerrados van enteros');
select prueba.falla(format('select public.pos_conteo_anotar(%s, %L, %s, %s, %L, -1, 0)', :mesera, '2222', :c1, :ace, 'contado'), 'Cantidad no válida',
  'no se anota una cantidad negativa');
select prueba.falla(format('select public.pos_conteo_anotar(%s, %L, %s, %s, %L)', :mesera, '2222', :c1, :ace, 'contado'), 'Escribe cuánto hay',
  '«contado» sin cantidades pide escribir cuánto hay');
select prueba.falla(format('select public.pos_conteo_anotar(%s, %L, %s, %s, %L, 1, 0)', :mesera, '2222', :c1, :vas, 'contado'), 'no es de este conteo',
  'un insumo de afuera no entra en el conteo de cocina');
select prueba.falla(format('select public.pos_conteo_anotar(%s, %L, %s, %s, %L, 1, 0)', :mesera, '2222', :c1, :cal, 'contado'), 'no es de este conteo',
  'una preparación no se cuenta (se lleva en sus ingredientes)');
select prueba.falla(format('select public.pos_conteo_anotar(%s, %L, %s, %s, %L, 1, 0, %L)', :mesera, '2222', :c1, :ace, 'contado', 'techo'), 'Lugar no válido',
  'solo los lugares de la lista');
select prueba.falla(format('select public.pos_conteo_anotar(%s, %L, %s, %s, %L, 1, 0)', :mesera, '2222', :c1, :ace, 'perdido'), 'Estado no válido',
  'solo «contado» o «no_encontrado»');
reset role;
select prueba.ok((:'n1'::jsonb ->> 'total')::numeric = 950 and (:'n2'::jsonb ->> 'total')::numeric = 1.2 and (:'n3'::jsonb ->> 'anotados')::int = 3
                 and (select lugar from public.ingredients where id = :ace) = 'nevera' and (select lugar from public.ingredients where id = :alg) = 'despensa'
                 and (select stock_qty from public.ingredients where id = :ace) = 0 and (select stock_qty from public.ingredients where id = :que) = 3,
  'anotar: 2 paquetes de 400 ml + 150 ml = 950 ml, 1 kg + 0,2 = 1,2 kg; el lugar queda para la próxima ronda y el stock todavía no cambia');
-- Volver atrás y corregir: «No hay» (0) en el aceite
set role authenticated;
select public.pos_conteo_anotar(:mesera, '2222', :c1, :ace, 'contado', 0, 0) \g /dev/null
select public.pos_conteo_abrir(:mesera, '2222', 'cocina') as a3 \gset
reset role;
select prueba.ok((select (x ->> 'total')::numeric = 0 and x ->> 'estado' = 'contado' and (x ->> 'cerrados')::numeric = 0
                  from jsonb_array_elements(:'a3'::jsonb -> 'items') x where (x ->> 'id')::bigint = :ace)
                 and (select x ->> 'estado' from jsonb_array_elements(:'a3'::jsonb -> 'items') x where (x ->> 'id')::bigint = :alg) = 'no_encontrado',
  'se puede volver y corregir; al seguir el conteo (otra tablet o tras recargar) llega lo ya anotado');
select prueba.ok((select min(o) filter (where (x ->> 'id')::bigint = :ace) < min(o) filter (where (x ->> 'id')::bigint = :alg)
                     and min(o) filter (where (x ->> 'id')::bigint = :alg) < min(o) filter (where (x ->> 'id')::bigint = :que)
                  from jsonb_array_elements(:'a3'::jsonb -> 'items') with ordinality t(x, o)),
  'la ronda va por lugar: primero la nevera, después la despensa y al final los que no tienen lugar');

-- ---------------------------------------------------------------- 3) Resumen y guardar
set role authenticated;
select public.pos_conteo_anotar(:mesera, '2222', :c1, :ace, 'contado', 2, 150) \g /dev/null
select public.pos_conteo_resumen(:mesera, '2222', :c1) as r1 \gset
select public.pos_conteo_guardar(:caja, '1111', :c1) as g1 \gset
select prueba.falla(format('select public.pos_conteo_anotar(%s, %L, %s, %s, %L, 1, 0)', :mesera, '2222', :c1, :ace, 'contado'), 'ya se guardó',
  'un conteo guardado ya no se anota');
select prueba.falla(format('select public.pos_conteo_guardar(%s, %L, %s)', :caja, '1111', :c1), 'ya se guardó', 'ni se guarda dos veces');
reset role;
select prueba.ok((:'r1'::jsonb ->> 'contados')::int = 2 and (:'r1'::jsonb ->> 'en_cero')::int = 0
                 and jsonb_array_length(:'r1'::jsonb -> 'no_encontrados') = 1 and :'r1'::jsonb -> 'no_encontrados' -> 0 ->> 'nombre' = 'Alga Conteo Prueba'
                 and (:'r1'::jsonb ->> 'sin_anotar')::jsonb is not null
                 and (:'r1'::jsonb ->> 'total')::int = (:'r1'::jsonb ->> 'contados')::int + 1 + jsonb_array_length(:'r1'::jsonb -> 'sin_anotar')
                 and (:'r1'::jsonb ->> 'primer_conteo')::int = 1,
  'resumen: contados, no encontrados, los que faltan por anotar y cuántos son su primer conteo');
select prueba.ok(jsonb_array_length(:'r1'::jsonb -> 'diferencias') = 1 and :'r1'::jsonb -> 'diferencias' -> 0 ->> 'nombre' = 'Queso Conteo Prueba'
                 and (:'r1'::jsonb -> 'diferencias' -> 0 ->> 'sistema')::numeric = 3 and (:'r1'::jsonb -> 'diferencias' -> 0 ->> 'contado')::numeric = 1.2
                 and (:'r1'::jsonb -> 'diferencias' -> 0 ->> 'valor')::numeric = 14.40,
  'diferencias grandes solo de lo que ya se llevaba: el queso, sistema 3 kg y contado 1,2 kg (Ref 14,40); el aceite es su primer conteo');
select prueba.ok((select stock_qty from public.ingredients where id = :ace) = 950 and (select inv_active from public.ingredients where id = :ace)
                 and (select stock_qty from public.ingredients where id = :que) = 1.2
                 and (select stock_qty from public.ingredients where id = :alg) = 0 and not (select inv_active from public.ingredients where id = :alg)
                 and (select count(*) from public.inventory_movements where source = 'conteo:' || :c1 and kind = 'conteo') = 2
                 and (select employee_id from public.inventory_movements where source = 'conteo:' || :c1 and ingredient_id = :que) = :caja
                 and (:'g1'::jsonb ->> 'guardados')::int = 2 and (select estado from public.inv_conteos where id = :c1) = 'guardado'
                 and exists (select 1 from public.pos_log where action = 'conteo' and (detail ->> 'conteo')::bigint = :c1 and (detail ->> 'insumos')::int = 2),
  'guardar: el stock pasa a ser lo contado (movimiento «conteo» por insumo, de quien guarda); lo no encontrado queda como estaba');

-- ---------------------------------------------------------------- 4) Otro conteo, descartar y permisos
set role authenticated;
select public.pos_conteo_abrir(:mesera, '2222', 'cocina') as a4 \gset
reset role;
select (:'a4'::jsonb ->> 'id')::bigint as c2 \gset
set role authenticated;
select public.pos_conteo_anotar(:mesera, '2222', :c2, :ace, 'contado', 5, 0) \g /dev/null
select public.pos_conteo_descartar(:mesera, '2222', :c2) \g /dev/null
select prueba.falla(format('select public.pos_conteo_guardar(%s, %L, %s)', :caja, '1111', :c2), 'ya se descartó', 'un conteo descartado no se guarda');
select prueba.falla(format('select public.pos_conteo_abrir(%s, %L, %L)', :mesera, '2222', 'bodega'), 'Zona no válida', 'solo Cocina o Afuera');
select public.pos_conteo_abrir(:mesera, '2222', 'cocina') as a5 \gset
select prueba.falla(format('select public.pos_conteo_guardar(%s, %L, %s)', :caja, '1111', (:'a5'::jsonb ->> 'id')::bigint), 'ningún insumo',
  'no se guarda un conteo vacío');
reset role;
select prueba.ok(:c2 <> :c1 and (select stock_qty from public.ingredients where id = :ace) = 950
                 and (select estado from public.inv_conteos where id = :c2) = 'descartado' and (:'a5'::jsonb ->> 'id')::bigint not in (:c1, :c2)
                 and (select x ->> 'estado' from jsonb_array_elements(:'a5'::jsonb -> 'items') x where (x ->> 'id')::bigint = :ace) is null,
  'después de guardar o descartar se empieza uno nuevo, vacío; descartar no toca el stock');
-- La tablet sin permiso de dispositivo, ni nadie de afuera
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"nadie@prueba.test"}', false) \g /dev/null
select prueba.falla(format('select public.pos_conteo_inicio(%s, %L)', :mesera, '2222'), 'no está autorizado', 'un equipo que no es tablet no cuenta');
select prueba.falla(format('insert into public.inv_conteos (zona) values (%L)', 'cocina'), 'permission denied', 'ni escribe en las tablas del conteo');
reset role;
set role anon;
select prueba.falla(format('select public.pos_conteo_abrir(%s, %L, %L)', :mesera, '2222', 'cocina'), 'permission denied', 'ni alguien sin cuenta');
select prueba.falla('select count(*) from public.inv_conteo_lineas', 'permission denied', 'ni lee lo anotado');
set role authenticated;
select prueba.falla('select public.inv_conteo_resumen(1)', 'permission denied', 'las internas no se llaman desde la app');
reset role;
rollback;
\echo TODAS LAS PRUEBAS DEL CONTEO GUIADO PASARON
