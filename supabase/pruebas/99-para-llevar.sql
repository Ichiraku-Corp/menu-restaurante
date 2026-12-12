-- La comanda de cocina de para llevar y delivery termina con «PARA LLEVAR» en grande (Edgar, 9/12: así la cocina ve de un
-- vistazo qué se empaca); la de una mesa no. Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
select (select id from public.employees where name = 'Mesera Prueba') mesera, (select id from public.dishes where name = 'Teuchi') teuchi,
       (select id from public.pos_tables order by id limit 1) mesa \gset
update public.pos_orders set status = 'anulada' where status = 'abierta' and table_id = :mesa;
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);

-- 1) Para llevar: la comanda de cocina termina con «PARA LLEVAR» (y la copia de la caja no lo lleva)
select public.pos_open(:mesera, '2222', null, 'Llevar prueba') as o1 \gset
select public.pos_add(:mesera, '2222', :o1, jsonb_build_array(jsonb_build_object('dish_id', :teuchi, 'variant', 'Gr', 'qty', 1)));
select public.pos_send(:mesera, '2222', :o1);
reset role;
select body as c1 from public.pos_print_jobs where printer = 'cocina' order by id desc limit 1 \gset
select body as k1 from public.pos_print_jobs where printer = 'caja' order by id desc limit 1 \gset
select prueba.ok(:'c1' like E'^Para llevar: Llevar prueba\n%' and :'c1' like E'%\n=\n~^PARA LLEVAR', 'para llevar: la comanda de cocina termina con PARA LLEVAR en grande');
select prueba.ok(:'k1' not like '%PARA LLEVAR%', 'la copia de la caja no lo lleva (solo la cocina)');

-- 2) Lo que se agrega después también
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_add(:mesera, '2222', :o1, jsonb_build_array(jsonb_build_object('dish_id', :teuchi, 'variant', 'Peq', 'qty', 1)));
select public.pos_send(:mesera, '2222', :o1);
reset role;
select body as c2 from public.pos_print_jobs where printer = 'cocina' order by id desc limit 1 \gset
select prueba.ok(:'c2' like '%AGREGADO%' and :'c2' like E'%\n~^PARA LLEVAR', 'la comanda de «+ AGREGADO» de un para llevar también termina con PARA LLEVAR');

-- 3) Delivery (Yummy) también; la mesa no
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open_delivery(:mesera, '2222', 'Cliente Yummy', '', '', 0, 'yummy') as o2 \gset
select public.pos_add(:mesera, '2222', :o2, jsonb_build_array(jsonb_build_object('dish_id', :teuchi, 'variant', 'Gr', 'qty', 1)));
select public.pos_send(:mesera, '2222', :o2);
reset role;
select body as c3 from public.pos_print_jobs where printer = 'cocina' order by id desc limit 1 \gset
select prueba.ok(:'c3' ~ '^\^Yummy [0-9]+\n' and :'c3' like E'%\n~^PARA LLEVAR', 'delivery (Yummy, numerado desde el 12/12): también termina con PARA LLEVAR');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', :mesa, '') as o3 \gset
select public.pos_add(:mesera, '2222', :o3, jsonb_build_array(jsonb_build_object('dish_id', :teuchi, 'variant', 'Gr', 'qty', 1)));
select public.pos_send(:mesera, '2222', :o3);
reset role;
select body as c4 from public.pos_print_jobs where printer = 'cocina' order by id desc limit 1 \gset
select prueba.ok(:'c4' not like '%PARA LLEVAR%' and :'c4' like E'%\n=', 'la comanda de una mesa no cambia');
rollback;
