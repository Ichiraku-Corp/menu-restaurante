-- Arreglos de la auditoría del 3/12 (personal, juegos e inventario: docs/auditoria-3-12-personal.md), aprobados por Edgar.
-- Cada sección reproduce un hallazgo (como 98-hallazgos-personal.sql de la rama de la auditoría) y comprueba el arreglo.
-- Cada una va en su propia transacción que se deshace al final.
--   P7 en lo de afuera, un tamaño sin receta no descuenta la receta de otro tamaño
\set ON_ERROR_STOP 1
\set QUIET 1

-- ================================================================ P7: un tamaño sin receta no descuenta nada en lo de afuera
-- La regla del 25/11 (inv_sales_consumption): un tamaño sin receta no descuenta nada. El inventario de afuera, que se
-- descuenta al enviar el pedido, caía en la receta de cualquier otro tamaño: vender 2 Botellas descontaba 2 latas.
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Luz P7', 'Maid nivel 1', false, extensions.crypt('8701', extensions.gen_salt('bf')));
select id as luz from public.employees where name = 'Luz P7' \gset
insert into public.ingredients (name, buy_unit, buy_qty, buy_price, zone, inv_active, stock_qty)
values ('Lata P7', 'unidad', 1, 1, 'afuera', true, 10) returning id as lata \gset
insert into public.ingredients (name, buy_unit, buy_qty, buy_price, zone, inv_active, stock_qty)
values ('Vaso P7', 'unidad', 1, 0.1, 'afuera', true, 10) returning id as vaso \gset
-- Un refresco con tamaños Lata y Botella: solo la Lata tiene receta
insert into public.dishes (category_id, name, price, variants, available)
select min(id), 'Refresco P7', 3, '[{"label":"Lata","price":3},{"label":"Botella","price":5}]', true from public.categories returning id as refr \gset
insert into public.recipe_items (dish_id, variant, ingredient_id, qty, unit) values (:refr, 'Lata', :lata, 1, 'unidad');
-- Un té con tamaños y la receta sin tamaño (vale para todos)
insert into public.dishes (category_id, name, price, variants, available)
select min(id), 'Té P7', 2, '[{"label":"Peq","price":2},{"label":"Gr","price":3}]', true from public.categories returning id as te \gset
insert into public.recipe_items (dish_id, variant, ingredient_id, qty, unit) values (:te, '', :vaso, 1, 'unidad');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', true) \g /dev/null
select public.pos_open(:luz, '8701', null, 'P7') as o1 \gset
select public.pos_add(:luz, '8701', :o1, jsonb_build_array(jsonb_build_object('dish_id', :refr, 'variant', 'Botella', 'qty', 2))) \g /dev/null
select public.pos_send(:luz, '8701', :o1) \g /dev/null
reset role;
select prueba.ok((select stock_qty from public.ingredients where id = :lata) = 10
  and not exists (select 1 from public.inventory_movements where ingredient_id = :lata),
  'P7: vender 2 Botellas (tamaño sin receta) no descuenta latas de la receta de la Lata (antes quedaban 8)');
set role authenticated;
select public.pos_add(:luz, '8701', :o1, jsonb_build_array(jsonb_build_object('dish_id', :refr, 'variant', 'Lata', 'qty', 3),
                                                       jsonb_build_object('dish_id', :te, 'variant', 'Gr', 'qty', 2))) \g /dev/null
select public.pos_send(:luz, '8701', :o1) \g /dev/null
reset role;
select prueba.ok((select stock_qty from public.ingredients where id = :lata) = 7 and (select stock_qty from public.ingredients where id = :vaso) = 8,
  'P7: la Lata sí descuenta su receta (3 latas) y la receta sin tamaño vale para cualquier tamaño (2 vasos)');
rollback;
