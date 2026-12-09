-- Sabores agotados (Edgar, 9/12): la caja marca de un plato con opciones (Milk Tea, Bubble Tea, Jugo Natural…) cuáles no
-- hay; «NINGUNO» deja el plato entero agotado. Nadie puede pedir un sabor que no hay: ni la tablet (pos_add) ni la carta o
-- el WhatsApp (wa_check_items). Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
select (select id from public.employees where name = 'Mesera Prueba') mesera, (select id from public.dishes where name = 'Milk Tea') milk,
       (select id from public.dishes where name = 'Teuchi') teuchi \gset
update public.dishes set available = true, options_out = '{}' where id = :milk;
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);

-- 1) Marcar Fresa y Taro (lo que el plato no tiene no cuenta; quedan en el orden del plato)
select public.pos_set_options_out(:mesera, '2222', :milk, array['Taro', 'Fresa', 'Uva']) as r1 \gset
reset role;
select prueba.ok((:'r1'::jsonb ->> 'available')::boolean and :'r1'::jsonb -> 'options_out' = '["Fresa", "Taro"]'::jsonb
  and (select available and options_out = array['Fresa', 'Taro'] from public.dishes where id = :milk),
  'la caja marca Fresa y Taro: el plato sigue disponible sin esos dos (Uva no es de Milk Tea y no cuenta)');
select prueba.ok(exists (select 1 from public.pos_log where action = 'sabores' and (detail ->> 'plato')::bigint = :milk and detail -> 'sin' = '["Fresa", "Taro"]'::jsonb),
  'queda anotado quién lo marcó');

-- 2) En la tablet no entra un Milk Tea de Fresa; uno de Mora sí
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', null, 'Sabores prueba') as o1 \gset
select prueba.falla(format('select public.pos_add(%s, %L, %s, %L)', :mesera, '2222', :o1, jsonb_build_array(jsonb_build_object('dish_id', :milk, 'option', 'Fresa', 'qty', 1))),
  'fresa de milk tea está agotado', 'la tablet no puede anotar un Milk Tea de Fresa');
select public.pos_add(:mesera, '2222', :o1, jsonb_build_array(jsonb_build_object('dish_id', :milk, 'option', 'Mora', 'qty', 1))) as n1 \gset
reset role;
select prueba.ok(:n1 = 1, 'un Milk Tea de Mora sí entra');

-- 3) La carta y el WhatsApp tampoco
select prueba.falla(format('select public.wa_check_items(%L)', jsonb_build_array(jsonb_build_object('dish_id', :milk, 'option', 'Taro', 'qty', 1))),
  'taro de milk tea está agotado', 'un pedido de la carta con Milk Tea de Taro no pasa');
select prueba.ok(jsonb_array_length(public.wa_check_items(jsonb_build_array(jsonb_build_object('dish_id', :milk, 'option', 'Matcha', 'qty', 1)))) = 1,
  'con Matcha sí pasa');

-- 4) NINGUNO: todos los sabores → el plato entero agotado; y vuelve marcando de nuevo
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_set_options_out(:mesera, '2222', :milk, (select options from public.dishes where id = :milk)) as r2 \gset
select prueba.falla(format('select public.pos_add(%s, %L, %s, %L)', :mesera, '2222', :o1, jsonb_build_array(jsonb_build_object('dish_id', :milk, 'option', 'Mora', 'qty', 1))),
  'milk tea está agotado', 'con NINGUNO no entra ningún Milk Tea');
select public.pos_set_options_out(:mesera, '2222', :milk, array['Nutella']) as r3 \gset
select prueba.falla(format('select public.pos_set_options_out(%s, %L, %s, %L)', :mesera, '2222', :teuchi, '{Gr}'), 'no tiene sabores', 'un plato sin sabores no tiene esta pantalla');
reset role;
select prueba.ok(not (:'r2'::jsonb ->> 'available')::boolean and :'r2'::jsonb -> 'options_out' = '[]'::jsonb
  and exists (select 1 from public.pos_log where action = 'agotado' and (detail ->> 'plato')::bigint = :milk),
  'NINGUNO: Milk Tea queda agotado entero (como al agotarlo con un toque)');
select prueba.ok((:'r3'::jsonb ->> 'available')::boolean and (select available and options_out = array['Nutella'] from public.dishes where id = :milk),
  'al marcar que solo falta Nutella, Milk Tea vuelve con los demás sabores');
select prueba.ok(not has_function_privilege('anon', 'public.pos_set_options_out(bigint, text, bigint, text[])', 'execute'),
  'desde afuera (sin sesión) no se puede llamar');
rollback;
