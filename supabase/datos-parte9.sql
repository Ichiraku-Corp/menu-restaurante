-- Parte 9 · precios de venta (Edgar, 13/12): una sola vez en producción. En la expendedora el ingrediente común pasa a costar
-- 2 tokens y el poco común 3 («la que vale 1 vale 2, y la que vale 2 vale 3»); todo se vende a la mitad de lo que cuesta,
-- redondeado hacia arriba (común 1, poco común 2, raro 4, legendario 13; los packs 8, 8, 8, 10, 13 y 15); las fichas de
-- póker, a 1 token; y las cartas que ya están en las mochilas toman el valor nuevo. (Lo mismo hace drops.sql al instalarse.)
update public.drp_items set precio = 2 where tipo = 'ingrediente' and rareza = 'comun' and precio = 1;
update public.drp_items set precio = 3 where tipo = 'ingrediente' and rareza = 'poco' and precio = 2;
update public.drp_items set tercios = 3 * ceil(precio / 2.0)::int
where tipo in ('ingrediente', 'pack') and precio is not null and tercios is distinct from 3 * ceil(precio / 2.0)::int;
update public.drp_items set tercios = 3 where tipo = 'ficha' and tercios is distinct from 3;
update public.drp_cartas c set tercios = i.tercios from public.drp_items i
where i.id = c.item_id and c.estado = 'mochila' and i.tipo in ('ingrediente', 'pack', 'ficha') and c.tercios is distinct from i.tercios;
