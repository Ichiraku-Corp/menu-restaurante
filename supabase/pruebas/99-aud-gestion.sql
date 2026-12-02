-- Auditoría del 30/11 · Gestión (G1–G15): la quincena por los días trabajados, fecha de salida, sueldos y gastos fijos
-- con fecha «desde», lo que no alcanza a descontarse, cuentas del personal (un solo lugar, anular), servicio y bonos,
-- ganancia, Excel del contador y borrado de platos y empleados. Cada bloque repite el caso de la auditoría con nombres
-- inventados y se deshace al terminar.
\set ON_ERROR_STOP 1
\set QUIET 1
insert into public.staff (email, role) values ('dueno@prueba.test', 'dueño') on conflict do nothing;
select (now() at time zone 'America/Caracas')::date as hoy \gset
-- Quincena de hoy y mes anterior (ya terminado)
select date_trunc('month', :'hoy'::date)::date + case when extract(day from :'hoy'::date) >= 16 then 15 else 0 end as qhoy,
       (date_trunc('month', :'hoy'::date) - interval '1 month')::date as mes_ant, date_trunc('month', :'hoy'::date)::date as mes_hoy \gset

-- ================================================================ G10: no se elimina a quien tiene cuenta, marcas o liquidaciones
begin;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
insert into public.employees (name, job_title) values ('Kai', 'Mesonero') returning id as kai \gset
insert into public.employees (name, job_title) values ('Zoe', 'Mesonera') returning id as zoe \gset
insert into public.employees (name, job_title) values ('Rin', 'Cocinero') returning id as rin \gset
select public.svc_tab_move(:kai, 'consumo', 30, 'Debe') \g /dev/null
insert into public.attendance_events (employee_id, event_time, kind, source) values (:zoe, now() - interval '3 days', 'in', 'prueba');
select prueba.falla(format('delete from public.employees where id = %s', :kai), 'No se puede eliminar', 'G10: no se elimina a una mesonera que se fue debiendo Ref 30 (antes se borraba la deuda)');
select prueba.ok(public.pos_tab_balance(:kai) = 30, 'y su deuda sigue ahí');
select prueba.falla(format('delete from public.employees where id = %s', :zoe), 'marcas de asistencia', 'ni a quien tiene marcas de asistencia');
delete from public.employees where id = :rin;
select prueba.ok(not exists (select 1 from public.employees where id = :rin), 'una ficha sin historial (creada por error) sí se elimina');
rollback;

-- ================================================================ G15: no se elimina un plato con receta o ventas
begin;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', true) \g /dev/null
select min(id) as cat from public.categories \gset
insert into public.dishes (category_id, name, price) values (:cat, 'Ramen Mei', 10) returning id as ramen \gset
insert into public.dishes (category_id, name, price) values (:cat, 'Té Mei', 3) returning id as te \gset
insert into public.dishes (category_id, name, price) values (:cat, 'Prueba Mei', 3) returning id as nada \gset
insert into public.ingredients (name, buy_unit, buy_qty, buy_price) values ('Fideos Mei', 'kg', 1, 4) returning id as fid \gset
insert into public.recipe_items (dish_id, variant, ingredient_id, qty, unit) values (:ramen, '', :fid, 120, 'g');
insert into public.daily_sales (sale_date, total) values ('2025-02-02', 30) on conflict (sale_date) do nothing;
insert into public.sales_items (sale_date, dish_id, dish_name, qty, amount) values ('2025-02-02', :te, 'Té Mei', 10, 30);
select prueba.falla(format('delete from public.dishes where id = %s', :ramen), 'Agotado', 'G15: un plato con receta no se elimina: se ofrece «Agotado» (antes se borraba la receta)');
select prueba.ok((select count(*) from public.recipe_items where dish_id = :ramen) = 1, 'y su receta sigue');
select prueba.falla(format('delete from public.dishes where id = %s', :te), 'ventas', 'ni uno con ventas (sus meses pasados perderían el costo)');
select prueba.falla(format('delete from public.categories where id = %s', :cat), 'Agotado', 'ni borrando su categoría');
delete from public.dishes where id = :nada;
select prueba.ok(not exists (select 1 from public.dishes where id = :nada), 'un plato sin receta ni ventas sí se elimina');
rollback;

\echo 'TODAS LAS PRUEBAS DE LA AUDITORÍA DE GESTIÓN PASARON'
