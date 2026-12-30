-- Tablet de barra (Edgar, 29/12): la barra hace los postres y sirve las bebidas de afuera (agua, jugo Sakura, té verde,
-- limonada rosa y refresco); la cocina hace Bubble Tea, Milk Tea y Jugo Natural. Los postres pasan a la estación
-- de la barra sin dejar de ser «No pasa por cocina»: salen para preparar solo en la pantalla de esa estación, no en
-- la comanda impresa de cocina ni en la vista «Cocina» (las bebidas de afuera ya están en esa estación por su categoría). Las tres
-- bebidas de la cocina van a la estación principal (Ramen), para que no salgan en la tablet de barra.
-- Para no confundir las pantallas (Edgar, 29/12), la estación «Bebidas y postres» se llama «Barra»; la vista de toda la
-- cocina se llama «Cocina» (comandas.js).
-- Se corre una vez en producción, después de pos.sql.
update public.kitchen_stations set name = 'Barra' where name = 'Bebidas y postres';
update public.categories set station_id = (select id from public.kitchen_stations where name = 'Barra')
  where name = 'Postres' and no_kitchen;
update public.dishes d set station_id = (select id from public.kitchen_stations where name = 'Ramen')
  from public.categories c
  where c.id = d.category_id and c.name = 'Bebidas' and d.name in ('Bubble Tea', 'Milk Tea', 'Jugo Natural') and not d.no_kitchen;
