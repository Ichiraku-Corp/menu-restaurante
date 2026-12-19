-- Comanda de cocina (Edgar, 17/12): por categoría (Entradas, Ramen, Especiales, Sushi, Bebidas). Desde el 19/12 (Edgar, en el
-- evento: «haz que todas las comandas muestren todo») la de cocina lleva todo, igual que la copia de caja, y sale siempre.
\set ON_ERROR_STOP 1
\set QUIET 1
select (select id from public.employees where name = 'Mesera Prueba') mesera, (select id from public.employees where name = 'Cajera Prueba') caja,
       (select id from public.pos_tables where active order by id offset 5 limit 1) mesa \gset
insert into public.categories (name, position, comanda_pos) values ('Entradas co', 61, 1) returning id as c_ent \gset
insert into public.categories (name, position, comanda_pos) values ('Ramen co', 62, 2) returning id as c_ram \gset
insert into public.categories (name, position, comanda_pos) values ('Sushi co', 63, 4) returning id as c_sus \gset
insert into public.categories (name, position, comanda_pos) values ('Especiales co', 64, 3) returning id as c_esp \gset
insert into public.categories (name, position, comanda_pos, no_kitchen) values ('Postres co', 65, 6, true) returning id as c_pos \gset
insert into public.categories (name, position, comanda_pos) values ('Bebidas co', 66, 5) returning id as c_beb \gset
insert into public.categories (name, position, es_extra) values ('Extras co', 67, true) returning id as c_ext \gset
insert into public.categories (name, position) values ('Otros co', 60) returning id as c_otr \gset
insert into public.dishes (category_id, name, price) values (:c_ent, 'Gyozas co', 5) returning id as gyo \gset
insert into public.dishes (category_id, name, price) values (:c_ram, 'Ramen co', 10) returning id as ram \gset
insert into public.dishes (category_id, name, price) values (:c_sus, 'Sushi co', 8) returning id as sus \gset
insert into public.dishes (category_id, name, price) values (:c_esp, 'Especial co', 12) returning id as esp \gset
insert into public.dishes (category_id, name, price) values (:c_pos, 'Mochi co', 4) returning id as moc \gset
insert into public.dishes (category_id, name, price) values (:c_beb, 'Milk Tea co', 4) returning id as mil \gset
insert into public.dishes (category_id, name, price, no_kitchen) values (:c_beb, 'Agua co', 1, true) returning id as agu \gset
insert into public.dishes (category_id, name, price) values (:c_ext, 'Extra huevo co', 1) returning id as hue \gset
insert into public.dishes (category_id, name, price) values (:c_otr, 'Otro co', 3) returning id as otr \gset

-- 1. Anotado en desorden: bebida, sushi, agua, ramen con su extra, postre, entrada, especial y uno sin lugar en la comanda
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', null, 'Pedido co') as o \gset
select public.pos_add(:mesera, '2222', :o, jsonb_build_array(
  jsonb_build_object('dish_id', :mil, 'qty', 1), jsonb_build_object('dish_id', :sus, 'qty', 1), jsonb_build_object('dish_id', :agu, 'qty', 2),
  jsonb_build_object('dish_id', :ram, 'qty', 1), jsonb_build_object('dish_id', :hue, 'qty', 1, 'extra_de', 3), jsonb_build_object('dish_id', :moc, 'qty', 1),
  jsonb_build_object('dish_id', :otr, 'qty', 1), jsonb_build_object('dish_id', :gyo, 'qty', 1), jsonb_build_object('dish_id', :esp, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :o) \g /dev/null
reset role;
select (select array_agg(id) from public.pos_items where order_id = :o) its \gset
select (select body from public.pos_print_jobs where printer = 'cocina' and items && :'its'::bigint[] order by id desc limit 1) bc,
       (select items from public.pos_print_jobs where printer = 'cocina' and items && :'its'::bigint[] order by id desc limit 1) ic,
       (select body from public.pos_print_jobs where printer = 'caja' and items && :'its'::bigint[] order by id desc limit 1) bj \gset
select prueba.ok(split_part(substr(:'bc', strpos(:'bc', E'=\n') + 2), E'\n=', 1) =
  E'^1 Gyozas co\n^1 Ramen co\n  + Extra huevo co\n^1 Especial co\n^1 Sushi co\n^1 Milk Tea co\n^2 Agua co\n^1 Mochi co\n^1 Otro co',
  'cocina: Entradas, Ramen (con su extra debajo), Especiales, Sushi, Bebidas, postres y después lo que no tiene lugar');
select prueba.ok(cardinality(:'ic'::bigint[]) = 9 and (:'ic'::bigint[] @> array(select id from public.pos_items where order_id = :o and dish_id in (:agu, :moc))),
  'la comanda de cocina lleva todo, también el agua y el postre (Edgar, 19/12)');
select prueba.ok(split_part(substr(:'bj', strpos(:'bj', E'=\n') + 2), E'\n=', 1) =
  E'^1 Gyozas co\n^1 Ramen co\n  + Extra huevo co\n^1 Especial co\n^1 Sushi co\n^1 Milk Tea co\n^2 Agua co\n^1 Mochi co\n^1 Otro co',
  'la copia de caja lleva todo, en el mismo orden (los postres después de las bebidas)');
select prueba.ok(strpos(:'bc', '+ AGREGADO') = 0 and strpos(:'bj', 'agregado') = 0, 'el primer envío no dice «agregado»');

-- 2. Un envío con solo bebidas o postres: a cocina también le sale (Edgar, 19/12: «algunas comandas no se envían»)
select (select count(*) from public.pos_print_jobs where printer = 'cocina') n_cocina \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_add(:mesera, '2222', :o, jsonb_build_array(jsonb_build_object('dish_id', :agu, 'qty', 1), jsonb_build_object('dish_id', :moc, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :o) as enviados \gset
reset role;
select prueba.ok(:enviados = 2 and (select count(*) from public.pos_print_jobs where printer = 'cocina') = :n_cocina + 1
             and (select body from public.pos_print_jobs where printer = 'cocina' order by id desc limit 1) like E'%^+ AGREGADO%Agua co%Mochi co%',
  'solo agua y postre: a cocina también le sale su comanda, como agregado');
select prueba.ok((select body from public.pos_print_jobs where printer = 'caja' order by id desc limit 1) like '%(+ agregado)%Agua co%Mochi co%',
  'la copia de caja sí sale, como agregado');

-- 3. Un agregado con platos de cocina dice «+ AGREGADO»; un extra para un plato que ya salió va con su plato y dice para cuál
select (select id from public.pos_items where order_id = :o and dish_id = :ram) i_ram \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_add(:mesera, '2222', :o, jsonb_build_array(jsonb_build_object('dish_id', :mil, 'qty', 1),
  jsonb_build_object('dish_id', :hue, 'qty', 1, 'extra_de_item', :i_ram), jsonb_build_object('dish_id', :gyo, 'qty', 2))) \g /dev/null
select public.pos_send(:mesera, '2222', :o) \g /dev/null
reset role;
select (select body from public.pos_print_jobs where printer = 'cocina' order by id desc limit 1) bc3 \gset
select prueba.ok(strpos(:'bc3', E'^+ AGREGADO') > 0 and split_part(substr(:'bc3', strpos(:'bc3', E'=\n') + 2), E'\n=', 1) =
  E'^2 Gyozas co\n^1 Extra huevo co\n  >> para 1 Ramen co\n^1 Milk Tea co',
  'agregado: «+ AGREGADO», la entrada primero y el extra suelto en el lugar del ramen');

-- 4. Anular: a cocina le avisa siempre, porque todo le salió (Edgar, 19/12); un ramen con su extra
select (select id from public.pos_items where order_id = :o and dish_id = :agu and status = 'enviado' order by id limit 1) i_agu,
       (select count(*) from public.pos_print_jobs where printer = 'cocina' and body like '^ANULAR%') n_anular \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_void(:mesera, '2222', :i_agu, 'Se equivocó') \g /dev/null
reset role;
select prueba.ok((select count(*) from public.pos_print_jobs where printer = 'cocina' and body like '^ANULAR%') = :n_anular + 1
             and (select body from public.pos_print_jobs where printer = 'cocina' and body like '^ANULAR%' order by id desc limit 1) like '%Agua co%',
  'anular el agua también le avisa a cocina');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_void(:mesera, '2222', :i_ram, 'Se equivocó') \g /dev/null
reset role;
select prueba.ok((select body from public.pos_print_jobs where printer = 'cocina' and body like '^ANULAR%' order by id desc limit 1) like '%Ramen co%+ 1 Extra huevo co%',
  'anular el ramen sí le avisa a cocina, con su extra');

-- 5. Un pedido que primero pidió solo agua: el ramen de después sale como «+ AGREGADO» en las dos comandas
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', null, 'Solo bebe co') as o2 \gset
select public.pos_add(:mesera, '2222', :o2, jsonb_build_array(jsonb_build_object('dish_id', :agu, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :o2) \g /dev/null
select public.pos_add(:mesera, '2222', :o2, jsonb_build_array(jsonb_build_object('dish_id', :ram, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :o2) \g /dev/null
reset role;
select (select body from public.pos_print_jobs where printer = 'cocina' order by id desc limit 1) bc5,
       (select body from public.pos_print_jobs where printer = 'caja' order by id desc limit 1) bj5 \gset
select prueba.ok(strpos(:'bc5', 'Ramen co') > 0 and strpos(:'bc5', '+ AGREGADO') > 0 and strpos(:'bj5', '(+ agregado)') > 0,
  'a cocina ya le había salido el agua: el ramen dice «+ AGREGADO» (y la copia de caja también)');

-- 6. Anular el pedido entero: a cocina si le había salido algo (también si era solo agua y postre)
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', null, 'Agua sola co') as o3 \gset
select public.pos_add(:mesera, '2222', :o3, jsonb_build_array(jsonb_build_object('dish_id', :agu, 'qty', 1), jsonb_build_object('dish_id', :moc, 'qty', 1))) \g /dev/null
select public.pos_send(:mesera, '2222', :o3) \g /dev/null
reset role;
select (select count(*) from public.pos_print_jobs where printer = 'cocina' and body like '^ANULAR PEDIDO%') n_ap \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_cancel(:caja, '1111', :o3, 'Cliente se fue') \g /dev/null
select public.pos_cancel(:caja, '1111', :o2, 'Cliente se fue') \g /dev/null
reset role;
select prueba.ok((select count(*) from public.pos_print_jobs where printer = 'cocina' and body like '^ANULAR PEDIDO%') = :n_ap + 2
             and (select body from public.pos_print_jobs where printer = 'cocina' and body like '^ANULAR PEDIDO%' order by id desc limit 1) like '%Solo bebe co%',
  'anular un pedido le avisa a cocina, también el de solo agua y postre');

-- 7. La laptop pide el orden y qué va a cocina para las comandas sin internet; una tablet no
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
set role authenticated;
select public.pos_bridge_menu() as menu \gset
reset role;
select prueba.ok(:'menu'::jsonb -> (:gyo)::text = '[1, true]'::jsonb and :'menu'::jsonb -> (:mil)::text = '[5, true]'::jsonb
             and :'menu'::jsonb -> (:agu)::text = '[5, true]'::jsonb and :'menu'::jsonb -> (:moc)::text = '[6, true]'::jsonb
             and :'menu'::jsonb -> (:otr)::text = '[1060, true]'::jsonb,
  'la laptop sabe el lugar de cada plato; sin internet también va todo a cocina (Edgar, 19/12)');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select prueba.falla('select public.pos_bridge_menu()', 'Sin permiso', 'una tablet de sala no la puede pedir');
reset role;
select prueba.ok(not has_function_privilege('anon', 'public.pos_bridge_menu()', 'execute')
             and not has_function_privilege('authenticated', 'public.pos_a_cocina(bigint)', 'execute'),
  'sin acceso para el público; pos_a_cocina solo por dentro');
