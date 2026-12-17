-- Comanda de cocina (Edgar, 17/12 por WhatsApp): «siempre lo comandado va en este orden: entrada, luego ramen, luego
-- especiales, luego sushi, luego bebidas»; y no salen en la comanda de cocina las bebidas que se entregan desde afuera
-- (agua, jugo Sakura, té verde, limonada rosa y, dijo después, el refresco) ni los postres. La copia de caja sigue con todo.
-- Se corre una vez en producción, después de pos.sql. Qué pasa por cocina se puede cambiar después en Gestión › Estaciones
-- («No pasa por cocina»).
update public.categories c set comanda_pos = v.pos
  from (values ('Entradas', 1), ('Ramen', 2), ('Especiales', 3), ('Sushi', 4), ('Bebidas', 5), ('Postres', 6)) v(name, pos)
  where c.name = v.name;
update public.categories set no_kitchen = true, station_id = null where name = 'Postres';
update public.dishes d set no_kitchen = true, station_id = null
  from public.categories c
  where c.id = d.category_id and c.name = 'Bebidas' and d.name in ('Agua', 'Jugo Sakura', 'Té Verde', 'Limonada rosa', 'Refresco');
