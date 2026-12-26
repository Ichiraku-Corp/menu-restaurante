-- Cambios de ingredientes entre maids (Edgar, 21/12; trueques.sql): 1 por 1, de la misma rareza, una con brillo por el mismo
-- brillo o por una normal (Edgar, 26/12: «También por normal»; neón por dorado no), las dos
-- con su PIN, hasta 3 cambios hechos por día cada una (el aceptado cuenta para las dos) y hasta 3 propuestas esperando. La
-- carta ofrecida queda reservada (no se vende, no se cocina, no se usa ni se ofrece otra vez) hasta que se acepta, se rechaza,
-- se cancela o vence al terminar el día. Solo ingredientes. Gestión ve la lista. (Dos tablets aceptando a la vez:
-- concurrencia-trueques.sh.) Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
grant usage on schema prueba to anon, authenticated;
grant execute on all functions in schema prueba to anon, authenticated;
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala'), ('dueno@prueba.test', 'dueño') on conflict do nothing;
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Mei Trueque', 'Maid', false, extensions.crypt('8401', extensions.gen_salt('bf'))),
  ('Nami Trueque', 'Maid', false, extensions.crypt('8402', extensions.gen_salt('bf'))),
  ('Luz Trueque', 'Maid', false, extensions.crypt('8403', extensions.gen_salt('bf'))),
  ('Sol Trueque', 'Maid', false, extensions.crypt('8404', extensions.gen_salt('bf'))),
  ('Rin Trueque', 'Maid', false, extensions.crypt('8406', extensions.gen_salt('bf'))),
  ('Zoe Trueque', 'Maid', false, extensions.crypt('8407', extensions.gen_salt('bf'))),
  ('Kai Trueque', 'Cocinero', false, extensions.crypt('8405', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Mei Trueque') mei, (select id from public.employees where name = 'Nami Trueque') nami,
       (select id from public.employees where name = 'Luz Trueque') luz, (select id from public.employees where name = 'Sol Trueque') sol,
       (select id from public.employees where name = 'Rin Trueque') rin, (select id from public.employees where name = 'Zoe Trueque') zoe,
       (select id from public.employees where name = 'Kai Trueque') kai, public.mis_hoy() hoy \gset
-- Drops prendidos, la mochila con lugar de sobra (sus espacios se prueban en 8) y la cocina que nunca se quema
insert into public.pos_kv (key, value) values ('drops', '{"mochila": {"base": 200}, "cocina": {"exito": 100, "piso": 0, "repetida": 0}}')
on conflict (key) do update set value = '{"mochila": {"base": 200}, "cocina": {"exito": 100, "piso": 0, "repetida": 0}}';
delete from public.pos_kv where key = 'trueques';
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
create function pg_temp.carta(p_emp bigint, p_item text, p_acabado text default '') returns bigint language sql as $$
  select (public.drp_dar(p_emp, p_item, p_acabado, 'prueba', null) ->> 'id')::bigint $$;
create function pg_temp.estado(p_carta bigint) returns text language sql as $$ select estado from public.drp_cartas where id = p_carta $$;
create function pg_temp.trueque(p_id bigint) returns text language sql as $$ select estado from public.drp_trueques where id = p_id $$;
-- Cuántas cartas sin brillo de un ingrediente tiene en la mochila
create function pg_temp.tiene(p_emp bigint, p_item text) returns int language sql as $$
  select count(*)::int from public.drp_cartas where employee_id = p_emp and item_id = p_item and acabado = '' and estado = 'mochila' $$;

-- ---------------------------------------------------------------- 1) El camino feliz
select pg_temp.carta(:mei, 'nori') m1, pg_temp.carta(:nami, 'fideos') n1, pg_temp.carta(:nami, 'fideos') n2, pg_temp.carta(:nami, 'caldo') n3,
       pg_temp.carta(:nami, 'fideos', 'neon') n4 \gset
set role authenticated;
select public.drp_trueque_opciones(:mei, '8401', :m1) op \gset
reset role;
select prueba.ok((select jsonb_agg(c ->> 'nombre' order by c ->> 'nombre') from jsonb_array_elements(:'op'::jsonb -> 'companeras') c
                  where (c ->> 'id')::bigint in (:mei, :nami, :luz, :kai)) = '["Luz", "Nami"]'::jsonb
  and (select c -> 'ingredientes' from jsonb_array_elements(:'op'::jsonb -> 'companeras') c where (c ->> 'id')::bigint = :nami)
      = jsonb_build_array(public.drp_trueque_cosa('fideos', '') || '{"n": 2}'::jsonb, public.drp_trueque_cosa('fideos', 'neon') || '{"n": 1}'::jsonb)
  and (select c -> 'ingredientes' from jsonb_array_elements(:'op'::jsonb -> 'companeras') c where (c ->> 'id')::bigint = :luz) = '[]'::jsonb
  and :'op'::jsonb -> 'carta' ->> 'rareza' = 'comun' and (:'op'::jsonb ->> 'hoy')::int = 0 and (:'op'::jsonb ->> 'por_dia')::int = 3,
  '1: para elegir salen las compañeras que juegan (sin ella ni el cocinero) y, de Nami, sus Fideos comunes: los 2 normales y el neón aparte (por una normal también se pide una con brillo), no el Caldo');
set role authenticated;
select public.drp_trueque_proponer(:mei, '8401', :m1, :nami, 'fideos') p1 \gset
reset role;
select (:'p1'::jsonb ->> 'id')::bigint t1 \gset
select prueba.ok(pg_temp.estado(:m1) = 'reservada' and pg_temp.trueque(:t1) = 'pendiente' and public.drp_pilas(:mei) = 1
  and not exists (select 1 from jsonb_array_elements(public.drp_mochila(:mei)) c where (c ->> 'id')::bigint = :m1)
  and :'p1'::jsonb -> 'de' ->> 'nombre' = 'Mei' and :'p1'::jsonb -> 'para' ->> 'nombre' = 'Nami' and :'p1'::jsonb -> 'da' ->> 'nombre' = 'Nori'
  and :'p1'::jsonb -> 'pide' ->> 'nombre' = 'Fideos' and (:'p1'::jsonb ->> 'esperando')::int = 1,
  '1: Mei propone su Nori por los Fideos de Nami: su carta queda reservada (sigue ocupando su espacio, pero sale de la lista de la mochila)');
select public.mis_estado(:nami, '8402') -> 'trueques' av \gset
select prueba.ok(:'av'::jsonb -> 'activo' = 'true' and jsonb_array_length(:'av'::jsonb -> 'llegan') = 1
  and :'av'::jsonb -> 'llegan' -> 0 ->> 'de' = 'Mei' and :'av'::jsonb -> 'llegan' -> 0 ->> 'da' = 'Nori' and :'av'::jsonb -> 'llegan' -> 0 ->> 'pide' = 'Fideos'
  and (public.mis_estado(:luz, '8403') -> 'trueques' -> 'llegan') = '[]'::jsonb,
  '1: el aviso de Mi perfil (mis_estado): a Nami le llega «Mei te propone su Nori por tus Fideos»; a Luz, nada');
set role authenticated;
select public.drp_trueques(:nami, '8402') tn \gset
select public.drp_trueques(:mei, '8401') tm \gset
reset role;
select prueba.ok((:'tn'::jsonb -> 'llegan' -> 0 ->> 'tiene')::int = 2 and (:'tn'::jsonb -> 'llegan' -> 0 ->> 'hoy_de')::int = 0
  and jsonb_array_length(:'tm'::jsonb -> 'mias') = 1 and (:'tm'::jsonb -> 'mias' -> 0 -> 'da' ->> 'carta')::bigint = :m1
  and :'tm'::jsonb -> 'mias' -> 0 -> 'da' ->> 'item' = 'nori',
  '1: en la mochila, Nami ve la propuesta (tiene 2 Fideos) y Mei la suya esperando, con su carta reservada');
set role authenticated;
select public.drp_trueque_aceptar(:nami, '8402', :t1) a1 \gset
reset role;
select prueba.ok(pg_temp.trueque(:t1) = 'aceptado' and pg_temp.estado(:m1) = 'trocada' and pg_temp.estado(:n1) = 'trocada' and pg_temp.estado(:n2) = 'mochila'
  and pg_temp.tiene(:nami, 'nori') = 1 and pg_temp.tiene(:nami, 'fideos') = 1 and pg_temp.tiene(:mei, 'fideos') = 1 and pg_temp.tiene(:mei, 'nori') = 0
  and (select bool_and(origen = 'trueque' and not visto and avisado and (datos ->> 'trueque')::bigint = :t1) from public.drp_cartas
       where id in (select nueva_de from public.drp_trueques where id = :t1 union all select nueva_para from public.drp_trueques where id = :t1))
  and (select carta_para = :n1 and dia = :'hoy' and cerrado_at is not null from public.drp_trueques where id = :t1)
  and :'a1'::jsonb -> 'recibes' ->> 'item' = 'nori' and (:'a1'::jsonb ->> 'hoy')::int = 1
  and public.drp_trueques_hechos(:mei, :'hoy') = 1 and public.drp_trueques_hechos(:nami, :'hoy') = 1,
  '1: Nami acepta con su PIN: se cambian las dos cartas (la suya más vieja), a cada una le llega la otra como nueva y cuenta 1 cambio para las dos');
select prueba.ok(not exists (select 1 from jsonb_array_elements(public.drp_tablet(:nami) -> 'nuevos') x where x ->> 'item' = 'nori')
  and (public.drp_tablet(:nami) ->> 'sin_ver')::int >= 1,
  '1: lo que llega por un cambio sale como nuevo en la mochila, sin el aviso de 3 segundos del botín');
set role authenticated;
select prueba.falla(format('select public.drp_trueque_aceptar(%s, %L, %s)', :nami, '8402', :t1), 'ya se hizo', '1: aceptar dos veces no cambia dos veces');
select prueba.falla(format('select public.drp_trueque_cancelar(%s, %L, %s)', :mei, '8401', :t1), 'ya se hizo', '1: un cambio hecho ya no se cancela');
reset role;

-- ---------------------------------------------------------------- 2) Lo que no se puede proponer
select pg_temp.carta(:mei, 'caldo') m2, pg_temp.carta(:mei, 'arroz', 'neon') m3, pg_temp.carta(:mei, 'pack-tokio') mpk,
       pg_temp.carta(:mei, 'receta-onigiri') mrc, pg_temp.carta(:mei, 'ficha-roja') mfi, pg_temp.carta(:mei, 'plato-onigiri') mpl,
       pg_temp.carta(:mei, 'cebollin') m4, pg_temp.carta(:nami, 'huevo') n5, pg_temp.carta(:nami, 'huevo', 'dorado') n6 \gset
set role authenticated;
select prueba.falla(format('select public.drp_trueque_proponer(%s, %L, %s, %s, %L)', :mei, '8401', :m2, :nami, 'fideos'), 'misma rareza: tu Caldo es poco común',
  '2: un poco común no se cambia por un común');
select prueba.falla(format('select public.drp_trueque_proponer(%s, %L, %s, %s, %L)', :mei, '8401', :m3, :nami, 'huevo'), 'Nami ya no tiene Huevo neón',
  '2: sin decir el brillo se pide el mismo, como las tablets de antes (Nami tiene Huevo, pero normal y dorado)');
select prueba.falla(format('select public.drp_trueque_proponer(%s, %L, %s, %s, %L, %L)', :mei, '8401', :m3, :nami, 'huevo', 'dorado'),
  'mismo brillo o por una normal', '2: un neón no se cambia por un dorado (Edgar, 26/12)');
select prueba.falla(format('select public.drp_trueque_proponer(%s, %L, %s, %s, %L, %L)', :mei, '8401', :m3, :nami, 'huevo', 'oro'),
  'Elige uno de los ingredientes de Nami', '2: ni con un brillo que no existe');
select public.drp_trueque_opciones(:mei, '8401', :m3) op2 \gset
reset role;
select (select c -> 'ingredientes' from jsonb_array_elements(:'op2'::jsonb -> 'companeras') c where (c ->> 'id')::bigint = :nami) ing2 \gset
select prueba.ok((select bool_and(public.drp_trueque_brillo_ok('neon', x ->> 'acabado')) from jsonb_array_elements(:'ing2'::jsonb) x)
  and :'ing2'::jsonb @> jsonb_build_array(public.drp_trueque_cosa('fideos', 'neon') || '{"n": 1}'::jsonb, public.drp_trueque_cosa('huevo', '') || '{"n": 1}'::jsonb)
  and not (:'ing2'::jsonb @> '[{"item": "huevo", "acabado": "dorado"}]'::jsonb),
  '2: para su Arroz neón, de Nami salen su Fideos neón y su Huevo normal, pero no el Huevo dorado');
set role authenticated;
select public.drp_trueque_proponer(:mei, '8401', :m3, :nami, 'huevo', '') p3 \gset
reset role;
select prueba.ok(:'p3'::jsonb -> 'da' ->> 'acabado' = 'neon' and :'p3'::jsonb -> 'pide' ->> 'acabado' = '' and :'p3'::jsonb -> 'pide' ->> 'nombre' = 'Huevo'
  and pg_temp.estado(:m3) = 'reservada' and (select acabado_para from public.drp_trueques where id = (:'p3'::jsonb ->> 'id')::bigint) = '',
  '2: pero sí por uno normal: su Arroz neón por el Huevo de Nami (Edgar, 26/12: «También por normal»)');
select public.drp_trueques_aviso(:nami) -> 'llegan' -> 0 av3 \gset
select prueba.ok(:'av3'::jsonb ->> 'da' = 'Arroz neón' and :'av3'::jsonb ->> 'pide' = 'Huevo' and :'av3'::jsonb ->> 'acabado_para' = '',
  '2: el aviso de Nami dice «Arroz neón» por «Huevo» (lo que pide va con su propio brillo)');
set role authenticated;
select public.drp_trueque_cancelar(:mei, '8401', (:'p3'::jsonb ->> 'id')::bigint) is not null as x3 \gset
reset role;
delete from public.drp_cartas where id = :n6;   -- (el Huevo dorado era solo para esta parte)
set role authenticated;
select prueba.falla(format('select public.drp_trueque_proponer(%s, %L, %s, %s, %L)', :mei, '8401', :m4, :nami, 'maiz'), 'Nami ya no tiene Maíz',
  '2: no se pide lo que la compañera no tiene');
select prueba.falla(format('select public.drp_trueque_proponer(%s, %L, %s, %s, %L)', :mei, '8401', :m4, :nami, 'cebollin'), 'distinto al tuyo',
  '2: ni el mismo ingrediente');
select prueba.falla(format('select public.drp_trueque_proponer(%s, %L, %s, %s, %L)', :mei, '8401', mx, :nami, 'huevo'), 'Solo se cambian ingredientes',
  '2: ni un pack, una página, una ficha o un plato (' || mx || ')')
from unnest(array[:mpk, :mrc, :mfi, :mpl]::bigint[]) mx;
select prueba.falla(format('select public.drp_trueque_proponer(%s, %L, %s, %s, %L)', :mei, '8401', :m4, :nami, 'pack-tokio'), 'Elige uno de los ingredientes de Nami',
  '2: ni se pide algo que no es un ingrediente');
select prueba.falla(format('select public.drp_trueque_proponer(%s, %L, %s, %s, %L)', :mei, '8401', :m4, :kai, 'huevo'), 'compañera que juegue',
  '2: solo con compañeras que juegan (el cocinero no)');
select prueba.falla(format('select public.drp_trueque_proponer(%s, %L, %s, %s, %L)', :mei, '8401', :m4, :mei, 'huevo'), 'compañera que juegue',
  '2: ni con ella misma');
select prueba.falla(format('select public.drp_trueque_proponer(%s, %L, %s, %s, %L)', :mei, '8401', :n5, :nami, 'fideos'), 'ya no está en tu mochila',
  '2: ni se ofrece la carta de otra');
select prueba.falla(format('select public.drp_trueque_opciones(%s, %L, %s)', :mei, '8401', :mpk), 'Solo se cambian ingredientes',
  '2: un pack no tiene «Cambiar»');
select prueba.falla(format('select public.drp_trueque_opciones(%s, %L, %s)', :kai, '8405', :m4), 'para las meseras y cajeras',
  '2: quien no juega no cambia');
reset role;
select prueba.ok(pg_temp.estado(:m2) = 'mochila' and pg_temp.estado(:m4) = 'mochila' and not exists (select 1 from public.drp_trueques where de = :mei and estado = 'pendiente'),
  '2: lo que no se pudo proponer no dejó nada reservado');

-- ---------------------------------------------------------------- 3) Con el PIN de cada una
set role authenticated;
select prueba.falla(format('select public.drp_trueque_proponer(%s, %L, %s, %s, %L)', :mei, '0000', :m4, :nami, 'huevo'), 'PIN', '3: sin su PIN no se propone');
select public.drp_trueque_proponer(:mei, '8401', :m4, :nami, 'huevo') ->> 'id' t2 \gset
select prueba.falla(format('select public.drp_trueque_aceptar(%s, %L, %s)', :nami, '8401', :t2), 'PIN', '3: con el PIN de Mei no se acepta por Nami');
select prueba.falla(format('select public.drp_trueque_aceptar(%s, %L, %s)', :mei, '8401', :t2), 'no es para ti', '3: Mei no acepta su propia propuesta');
select prueba.falla(format('select public.drp_trueque_aceptar(%s, %L, %s)', :luz, '8403', :t2), 'no es para ti', '3: ni otra compañera');
select prueba.falla(format('select public.drp_trueque_rechazar(%s, %L, %s)', :nami, '0000', :t2), 'PIN', '3: rechazar también pide su PIN');
select prueba.falla(format('select public.drp_trueque_rechazar(%s, %L, %s)', :mei, '8401', :t2), 'no es tuyo', '3: la que propone no rechaza (cancela)');
select prueba.falla(format('select public.drp_trueque_cancelar(%s, %L, %s)', :nami, '8402', :t2), 'no es tuyo', '3: la compañera no cancela (rechaza)');
select prueba.falla(format('select public.drp_trueques(%s, %L)', :nami, '0000'), 'PIN', '3: ni se mira sin PIN');
reset role;

-- ---------------------------------------------------------------- 4) La carta reservada no se usa
update public.drp_cartas set estado = 'usada' where id = :m3;   -- (sin su Arroz neón: la cocina sola lo usaría en lugar de la Leche)
insert into public.drp_libro (employee_id, receta_id) values (:mei, 'matcha-latte') on conflict do nothing;
select pg_temp.carta(:mei, 'te') m5, pg_temp.carta(:mei, 'leche') m6, pg_temp.carta(:mei, 'azucar') m7, pg_temp.carta(:mei, 'azucar', 'especial') m8,
       pg_temp.carta(:luz, 'fruta') l1, pg_temp.carta(:luz, 'maiz', 'especial') l2 \gset
insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta, fuera) values (:mei, 84, 'bt_moneda', 0, :'hoy', public.com_sin_fin(), true)
returning id moneda \gset
set role authenticated;
select public.drp_trueque_proponer(:mei, '8401', :m6, :luz, 'fruta') ->> 'id' t3 \gset
select public.drp_trueque_proponer(:mei, '8401', :m8, :luz, 'maiz') ->> 'id' t4 \gset
select prueba.falla(format('select public.drp_vender(%s, %L, %s)', :mei, '8401', :m6), 'ya no está en tu mochila', '4: la reservada no se vende');
select prueba.falla(format('select public.drp_cocinar(%s, %L, %L, %L)', :mei, '8401', 'matcha-latte', array[:m5, :m6, :m7]::text), 'ya no está en tu mochila',
  '4: ni se elige para cocinar');
select prueba.falla(format('select public.drp_cocinar(%s, %L, %L)', :mei, '8401', 'matcha-latte'), 'Te faltan ingredientes: Leche',
  '4: ni la toma la cocina sola (le falta Leche)');
select prueba.falla(format('select public.drp_activar(%s, %L, %s)', :mei, '8401', :m8), 'ya no está en tu mochila', '4: el especial reservado no se activa');
select prueba.falla(format('select public.drp_usar_objeto(%s, %L, %s, %s, %L)', :mei, '8401', :moneda, :m6, 'cara'), 'ya no está en tu mochila',
  '4: ni se le usa un potenciador (la Moneda antimateria)');
select prueba.falla(format('select public.drp_trueque_proponer(%s, %L, %s, %s, %L)', :mei, '8401', :m6, :luz, 'maiz'), 'ya no está en tu mochila',
  '4: ni se ofrece otra vez');
select prueba.falla(format('select public.drp_trueque_opciones(%s, %L, %s)', :mei, '8401', :m6), 'ya no está en tu mochila', '4: ni tiene «Cambiar»');
reset role;
select prueba.ok(pg_temp.estado(:m6) = 'reservada' and pg_temp.estado(:m8) = 'reservada' and pg_temp.estado(:m5) = 'mochila',
  '4: siguen reservadas (y lo demás de su mochila, como estaba)');

-- ---------------------------------------------------------------- 5) Rechazar, cancelar y vencer devuelven la carta
set role authenticated;
select public.drp_trueque_rechazar(:luz, '8403', :t3) ->> 'estado' r3 \gset
select prueba.falla(format('select public.drp_trueque_aceptar(%s, %L, %s)', :luz, '8403', :t3), 'Ya rechazaste', '5: lo rechazado ya no se acepta');
select public.drp_trueque_cancelar(:mei, '8401', :t4) ->> 'estado' r4 \gset
select prueba.falla(format('select public.drp_trueque_aceptar(%s, %L, %s)', :luz, '8403', :t4), 'Mei canceló ese cambio', '5: lo cancelado tampoco');
reset role;
select prueba.ok(:'r3' = 'rechazado' and :'r4' = 'cancelado' and pg_temp.estado(:m6) = 'mochila' and pg_temp.estado(:m8) = 'mochila'
  and pg_temp.trueque(:t3) = 'rechazado' and pg_temp.trueque(:t4) = 'cancelado' and pg_temp.tiene(:luz, 'fruta') = 1,
  '5: Luz rechaza uno y Mei cancela el otro: las dos cartas vuelven a la mochila de Mei y a Luz no le falta nada');
set role authenticated;
select (public.drp_cocinar(:mei, '8401', 'matcha-latte') -> 'plato' ->> 'item') = 'plato-matcha-latte' cocino \gset
select public.drp_trueque_proponer(:mei, '8401', :m8, :luz, 'maiz') ->> 'id' t5 \gset
reset role;
select prueba.ok(:'cocino' and pg_temp.estado(:m6) = 'usada', '5: la Leche que volvió se cocina');
-- La propuesta de ayer vence al empezar el día (6 a. m.): no se acepta y la carta vuelve
update public.drp_trueques set fecha = :'hoy'::date - 1 where id = :t5;
set role authenticated;
select prueba.falla(format('select public.drp_trueque_aceptar(%s, %L, %s)', :luz, '8403', :t5), 'venció', '5: la propuesta de ayer ya no se acepta');
select public.drp_trueques(:mei, '8401') tm5 \gset
reset role;
select prueba.ok(pg_temp.trueque(:t5) = 'vencido' and pg_temp.estado(:m8) = 'mochila'
  and not exists (select 1 from jsonb_array_elements(:'tm5'::jsonb -> 'mias') x where (x ->> 'id')::bigint = :t5)
  and (select x ->> 'estado' from jsonb_array_elements(:'tm5'::jsonb -> 'cerrados') x where (x ->> 'id')::bigint = :t5) = 'vencido',
  '5: al mirar sus cambios, la de ayer vence: el especial vuelve a la mochila y sale como «vencido» en lo de hoy');
select public.drp_trueque_proponer(:mei, '8401', :m8, :luz, 'maiz') ->> 'id' t6 \gset
update public.drp_trueques set fecha = :'hoy'::date - 1 where id = :t6;
select prueba.ok(jsonb_array_length(public.drp_trueques_aviso(:luz) -> 'llegan') = 0 and pg_temp.trueque(:t6) = 'vencido' and pg_temp.estado(:m8) = 'mochila',
  '5: también vence con el aviso de Mi perfil (mis_estado), sin que nadie la mire');
-- La comanda que dio la carta se anula: la carta reservada se anula y el cambio se cancela solo
insert into public.pos_orders (kind, label, status, opened_by, closed_by, closed_at) values ('llevar', 'Prueba trueque', 'cobrada', :mei, :mei, now())
returning id o1 \gset
select (public.drp_dar(:mei, 'empanizado', '', 'mesa', :o1) ->> 'id')::bigint m9 \gset
set role authenticated;
select public.drp_trueque_proponer(:mei, '8401', :m9, :luz, 'fruta') ->> 'id' t7 \gset
reset role;
update public.pos_orders set status = 'anulada' where id = :o1;
set role authenticated;
select prueba.falla(format('select public.drp_trueque_aceptar(%s, %L, %s)', :luz, '8403', :t7), 'La carta de Mei ya no está', '5: si se anula la comanda, el cambio ya no se hace');
reset role;
select public.drp_trueques_vencer() \gset x_
select prueba.ok(pg_temp.estado(:m9) = 'anulada' and pg_temp.trueque(:t7) = 'cancelado' and (select motivo from public.drp_trueques where id = :t7) = 'sin_carta'
  and pg_temp.tiene(:luz, 'fruta') = 1,
  '5: la carta reservada se anula con su comanda y el cambio queda cancelado («sin_carta»)');

-- ---------------------------------------------------------------- 6) Hasta 3 propuestas esperando
select pg_temp.carta(:sol, 'fideos') s1, pg_temp.carta(:sol, 'huevo') s2, pg_temp.carta(:sol, 'maiz') s3, pg_temp.carta(:sol, 'cebollin') s4,
       pg_temp.carta(:luz, 'leche') l4 \gset
set role authenticated;
select count(public.drp_trueque_proponer(:sol, '8404', s, :luz, 'leche')) from unnest(array[:s1, :s2, :s3]::bigint[]) s \gset x_
select prueba.falla(format('select public.drp_trueque_proponer(%s, %L, %s, %s, %L)', :sol, '8404', :s4, :luz, 'leche'), 'Ya tienes 3 propuestas esperando',
  '6: la cuarta propuesta esperando no sale');
reset role;
select (select id from public.drp_trueques where de = :sol and carta_de = :s1) ts1, (select id from public.drp_trueques where de = :sol and carta_de = :s2) ts2 \gset
set role authenticated;
select public.drp_trueque_cancelar(:sol, '8404', :ts1) \gset x_
select public.drp_trueque_proponer(:sol, '8404', :s4, :luz, 'leche') ->> 'id' t8 \gset
reset role;
select prueba.ok(public.drp_trueques_esperando(:sol) = 3 and pg_temp.estado(:s1) = 'mochila' and pg_temp.estado(:s4) = 'reservada',
  '6: cancelando una, se puede proponer otra (siguen 3 esperando)');
-- Las dos piden la misma y única Leche de Luz: aceptada una, la otra ya no se puede
select pg_temp.carta(:mei, 'azucar') m14 \gset
set role authenticated;
select public.drp_trueque_proponer(:mei, '8401', :m14, :luz, 'leche') ->> 'id' t9 \gset
select public.drp_trueque_aceptar(:luz, '8403', :ts2) \gset x_
select prueba.falla(format('select public.drp_trueque_aceptar(%s, %L, %s)', :luz, '8403', :t9), 'Ya no tienes Leche para este cambio',
  '6: Mei y Sol le piden la misma Leche (la única): Luz acepta la de Sol y la de Mei ya no se puede');
select public.drp_trueque_rechazar(:luz, '8403', :t9) \gset x_
reset role;
select string_agg(id::text, ',') quedan from public.drp_trueques where de = :sol and estado = 'pendiente' \gset
set role authenticated;
select count(public.drp_trueque_rechazar(:luz, '8403', x)) from unnest(string_to_array(:'quedan', ',')::bigint[]) x \gset x_
reset role;
select prueba.ok(pg_temp.estado(:m14) = 'mochila' and public.drp_trueques_esperando(:sol) = 0 and pg_temp.tiene(:sol, 'leche') = 1,
  '6: rechazadas las que quedaban, todo vuelve a su lugar');

-- ---------------------------------------------------------------- 7) Hasta 3 cambios por día cada una (cuenta para las dos)
-- Mei y Nami ya hicieron 1 (prueba 1); hacen otro, Luz le propone uno a Nami y Mei uno a Sol (esperando), y Mei y Nami hacen el tercero
select pg_temp.carta(:mei, 'maiz') m10, pg_temp.carta(:nami, 'cebollin') n6, pg_temp.carta(:mei, 'fruta') m11, pg_temp.carta(:nami, 'te') n7,
       pg_temp.carta(:luz, 'te') l5, pg_temp.carta(:nami, 'azucar') n8, pg_temp.carta(:mei, 'leche') m12, pg_temp.carta(:sol, 'papa') s5,
       pg_temp.carta(:luz, 'platano') l6, pg_temp.carta(:mei, 'queso') m15 \gset
set role authenticated;
select public.drp_trueque_aceptar(:nami, '8402', (public.drp_trueque_proponer(:mei, '8401', :m10, :nami, 'cebollin') ->> 'id')::bigint) \gset x_
select public.drp_trueque_proponer(:luz, '8403', :l5, :nami, 'azucar') ->> 'id' t10 \gset
select public.drp_trueque_proponer(:mei, '8401', :m12, :sol, 'papa') ->> 'id' t11 \gset
select public.drp_trueque_aceptar(:nami, '8402', (public.drp_trueque_proponer(:mei, '8401', :m11, :nami, 'te') ->> 'id')::bigint) \gset x_
select prueba.falla(format('select public.drp_trueque_aceptar(%s, %L, %s)', :nami, '8402', :t10), 'Ya hiciste tus 3 cambios de hoy',
  '7: Nami ya hizo 3: no acepta el de Luz (el tope de la que acepta)');
select prueba.falla(format('select public.drp_trueque_aceptar(%s, %L, %s)', :sol, '8404', :t11), 'Mei ya hizo sus 3 cambios de hoy',
  '7: Mei ya hizo 3: Sol no puede aceptar el suyo (el tope de la que propuso)');
select prueba.falla(format('select public.drp_trueque_proponer(%s, %L, %s, %s, %L)', :mei, '8401', :m15, :luz, 'platano'), 'Ya hiciste tus 3 cambios de hoy',
  '7: ni Mei propone otro hoy');
select prueba.falla(format('select public.drp_trueque_proponer(%s, %L, %s, %s, %L)', :luz, '8403', :l6, :mei, 'te'), 'Mei ya hizo sus 3 cambios de hoy',
  '7: ni se le propone a ella');
select public.drp_trueque_opciones(:luz, '8403', :l6) op7 \gset
reset role;
select prueba.ok(public.drp_trueques_hechos(:mei, :'hoy') = 3 and public.drp_trueques_hechos(:nami, :'hoy') = 3 and public.drp_trueques_hechos(:luz, :'hoy') = 1
  and public.drp_trueques_hechos(:sol, :'hoy') = 1
  and (select (c ->> 'hoy')::int from jsonb_array_elements(:'op7'::jsonb -> 'companeras') c where (c ->> 'id')::bigint = :mei) = 3
  and pg_temp.trueque(:t10) = 'pendiente' and pg_temp.trueque(:t11) = 'pendiente',
  '7: Mei y Nami llevan 3 (cuentan los que propusieron y los que aceptaron), Luz y Sol 1; al elegir se ve quién ya hizo sus 3');
-- Mañana se puede otra vez: los cambios de ayer no cuentan
update public.drp_trueques set dia = :'hoy'::date - 1 where estado = 'aceptado' and (de = :mei or para = :mei);
select prueba.ok(public.drp_trueques_hechos(:mei, :'hoy') = 0, '7: el tope es de cada día de turno');
set role authenticated;
select public.drp_trueque_cancelar(:luz, '8403', :t10) \gset x_
select public.drp_trueque_cancelar(:mei, '8401', :t11) \gset x_
reset role;

-- ---------------------------------------------------------------- 8) Con la mochila llena
-- Rin: 4 espacios usados de 4 (2 Fideos en una pila, Maíz, Té y Leche); Zoe: 3 de 4 (Nori, Salsas y Pollo)
update public.pos_kv set value = value || '{"mochila": {"base": 4}}' where key = 'drops';
select pg_temp.carta(:rin, 'fideos') r1, pg_temp.carta(:rin, 'fideos') r2, pg_temp.carta(:rin, 'maiz') r3, pg_temp.carta(:rin, 'te') r4, pg_temp.carta(:rin, 'leche') r5,
       pg_temp.carta(:zoe, 'nori') z1, pg_temp.carta(:zoe, 'salsas') z2, pg_temp.carta(:zoe, 'pollo') z3 \gset
select prueba.ok(public.drp_pilas(:rin) = 4 and public.drp_espacios(:rin, public.mis_nivel(:rin, :'hoy')) = 4 and public.drp_pilas(:zoe) = 3,
  '8: preparación: Rin con la mochila llena (4 de 4) y Zoe con 1 espacio libre');
set role authenticated;
select public.drp_trueque_proponer(:zoe, '8407', :z1, :rin, 'fideos') ->> 'id' t12 \gset
select prueba.falla(format('select public.drp_trueque_aceptar(%s, %L, %s)', :rin, '8406', :t12), 'Tu mochila está llena: haz espacio para Nori',
  '8: a Rin le quedaría un Fideos y el Nori necesita un espacio más: no se hace y le dice que haga espacio');
reset role;
select prueba.ok(pg_temp.trueque(:t12) = 'pendiente' and pg_temp.estado(:z1) = 'reservada' and pg_temp.estado(:r1) = 'mochila' and public.drp_pilas(:rin) = 4
  and public.drp_pilas(:zoe) = 3,
  '8: la propuesta sigue esperando y nada se movió');
set role authenticated;
select public.drp_vender(:rin, '8406', :r5) \gset x_
select public.drp_trueque_aceptar(:rin, '8406', :t12) \gset x_
reset role;
select prueba.ok(pg_temp.trueque(:t12) = 'aceptado' and public.drp_pilas(:rin) = 4 and pg_temp.tiene(:rin, 'nori') = 1 and pg_temp.tiene(:rin, 'fideos') = 1
  and pg_temp.tiene(:zoe, 'fideos') = 1 and public.drp_pilas(:zoe) = 3,
  '8: vendió su Leche y ahora sí: Rin queda en 4 de 4 y Zoe en 3');
-- Zoe se llena con 2 Cebollín (una pila) y ofrece uno: le queda el otro en la pila y no tiene lugar para el Té que pide
select pg_temp.carta(:zoe, 'cebollin') z4, pg_temp.carta(:zoe, 'cebollin') z5 \gset
set role authenticated;
select public.drp_trueque_proponer(:zoe, '8407', :z4, :rin, 'te') ->> 'id' t13 \gset
select prueba.falla(format('select public.drp_trueque_aceptar(%s, %L, %s)', :rin, '8406', :t13), 'Zoe no tiene espacio en su mochila para Té',
  '8: si la que propuso no tiene lugar para lo que recibe, tampoco se hace (y lo dice)');
reset role;
-- El último de cada pila con las dos llenas: el espacio que se va lo ocupa el que llega
update public.drp_cartas set estado = 'usada' where id = :z5;
select prueba.ok(public.drp_pilas(:rin) = 4 and public.drp_pilas(:zoe) = 4, '8: preparación: las dos llenas, cada una con la última carta de su pila');
set role authenticated;
select public.drp_trueque_aceptar(:rin, '8406', :t13) \gset x_
reset role;
select prueba.ok(pg_temp.trueque(:t13) = 'aceptado' and public.drp_pilas(:rin) = 4 and public.drp_pilas(:zoe) = 4 and pg_temp.tiene(:zoe, 'te') = 1
  and pg_temp.tiene(:rin, 'cebollin') = 1,
  '8: con las dos llenas, cambiar la última de una pila por la última de otra sí cabe');
update public.pos_kv set value = value || '{"mochila": {"base": 200}}' where key = 'drops';

-- ---------------------------------------------------------------- 9) Lo que llega por un cambio no cuenta como botín
select pg_temp.carta(:mei, 'chashu') m13, pg_temp.carta(:sol, 'matcha') s6 \gset
set role authenticated;
select public.drp_trueque_aceptar(:sol, '8404', (public.drp_trueque_proponer(:mei, '8401', :m13, :sol, 'matcha') ->> 'id')::bigint) \gset x_
reset role;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false) \gset x_
select public.gestion_drops(:'hoy') gd \gset
select prueba.ok((select (m ->> 'raros')::int from jsonb_array_elements(:'gd'::jsonb -> 'maids') m where (m ->> 'id')::bigint = :sol) = 1
  and (select (m ->> 'raros')::int from jsonb_array_elements(:'gd'::jsonb -> 'maids') m where (m ->> 'id')::bigint = :mei) = 1
  and public.log_medir(:sol) -> '108' = '[1, 1]'::jsonb and public.log_medir(:mei) -> '108' = '[1, 1]'::jsonb,
  '9: Mei y Sol cambian sus raros: en Gestión y en el logro «Primer raro» cuenta el que sacó cada una, no el que le llegó');
select pg_temp.carta(:luz, 'mora-silvestre') l7, (select id from public.drp_cartas where employee_id = :sol and item_id = 'chashu' and estado = 'mochila') s7 \gset
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
set role authenticated;
select public.drp_trueque_aceptar(:luz, '8403', (public.drp_trueque_proponer(:sol, '8404', :s7, :luz, 'mora-silvestre') ->> 'id')::bigint) \gset x_
reset role;
select prueba.ok(public.log_medir(:luz) -> '108' = '[1, 1]'::jsonb, '9: (Luz sacó su Mora silvestre: le cuenta esa)');
delete from public.drp_cartas where employee_id = :luz and item_id = 'mora-silvestre' and origen = 'prueba';
select prueba.ok(public.log_medir(:luz) -> '108' = '[0, 1]'::jsonb, '9: el Chashu que le llegó por el cambio no le cuenta para «Primer raro»');

-- ---------------------------------------------------------------- 10) Gestión: la lista, solo para ver
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false) \gset x_
select public.gestion_trueques(:'hoy'::date - 1) g \gset
select prueba.ok(jsonb_array_length(:'g'::jsonb -> 'lista') = (select count(*) from public.drp_trueques where fecha >= :'hoy'::date - 1)
  and (select x ->> 'estado' from jsonb_array_elements(:'g'::jsonb -> 'lista') x where (x ->> 'id')::bigint = :t1) = 'aceptado'
  and (select x -> 'de' ->> 'nombre' || '>' || (x -> 'para' ->> 'nombre') || ':' || (x -> 'da' ->> 'nombre') || '/' || (x -> 'pide' ->> 'nombre')
       from jsonb_array_elements(:'g'::jsonb -> 'lista') x where (x ->> 'id')::bigint = :t1) = 'Mei>Nami:Nori/Fideos'
  and (select array_agg(distinct x ->> 'estado' order by x ->> 'estado') from jsonb_array_elements(:'g'::jsonb -> 'lista') x)
      = array['aceptado', 'cancelado', 'pendiente', 'rechazado', 'vencido']
  and (:'g'::jsonb -> 'lista' -> 0 ->> 'at') >= (:'g'::jsonb -> 'lista' -> -1 ->> 'at')
  and (:'g'::jsonb -> 'reglas' ->> 'por_dia')::int = 3,
  '10: Gestión ve cada cambio: cuándo, quién con quién, qué por qué y cómo quedó (hecho, rechazado, cancelado, vencido o esperando)');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
select prueba.falla('select public.gestion_trueques()', 'Sin permiso', '10: la tablet no ve la lista de Gestión');

-- ---------------------------------------------------------------- 11) Apagado y permisos
insert into public.pos_kv (key, value) values ('trueques', '{"activo": false}') on conflict (key) do update set value = excluded.value;
set role authenticated;
select prueba.falla(format('select public.drp_trueque_proponer(%s, %L, %s, %s, %L)', :luz, '8403', :l6, :nami, 'huevo'), 'apagados',
  '11: con los cambios apagados no se propone');
reset role;
select prueba.ok(public.drp_trueques_aviso(:nami) = '{"activo": false}'::jsonb, '11: y la tablet no muestra «Cambiar»');
delete from public.pos_kv where key = 'trueques';
select prueba.ok(has_function_privilege('authenticated', 'public.drp_trueque_proponer(bigint, text, bigint, bigint, text, text)', 'execute')
  and not has_function_privilege('authenticated', 'public.drp_trueque_brillo_ok(text, text)', 'execute')
  and to_regprocedure('public.drp_trueque_proponer(bigint, text, bigint, bigint, text)') is null
  and has_function_privilege('authenticated', 'public.drp_trueque_aceptar(bigint, text, bigint)', 'execute')
  and has_function_privilege('authenticated', 'public.drp_trueques(bigint, text)', 'execute')
  and has_function_privilege('authenticated', 'public.gestion_trueques(date)', 'execute')
  and not has_function_privilege('anon', 'public.drp_trueque_aceptar(bigint, text, bigint)', 'execute')
  and not has_function_privilege('anon', 'public.drp_trueques(bigint, text)', 'execute')
  and not has_function_privilege('authenticated', 'public.drp_trueques_vencer()', 'execute')
  and not has_function_privilege('authenticated', 'public.drp_trueques_aviso(bigint)', 'execute')
  and not has_function_privilege('authenticated', 'public.drp_trueque_cerrar(bigint, bigint, text)', 'execute')
  and not has_table_privilege('authenticated', 'public.drp_trueques', 'select')
  and not has_table_privilege('anon', 'public.drp_trueques', 'select')
  and (select relrowsecurity from pg_class where oid = 'public.drp_trueques'::regclass),
  'permisos: la tablet solo llama a las funciones con PIN; la tabla no se lee directo y nadie de afuera mueve cartas');
rollback;
\echo 'TODAS LAS PRUEBAS DE CAMBIOS DE INGREDIENTES PASARON'
