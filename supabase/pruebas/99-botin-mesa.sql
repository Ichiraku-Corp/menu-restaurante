-- La barra de botín de la comanda (Edgar, 14/12 por WhatsApp; eligió la «A · Barra»): drp_botin_mesa, lo que la tablet pide
-- al abrir una comanda y después de cada «Enviar a cocina» para animar lo que sumó.
--   b  la chance, los puntos de cada plato y lo que suma cada potenciador son los mismos del botín al cobrar (drp_botin)
--   e  cada potenciador que suma trae su id del catálogo (para su dibujo)
--   p  los potenciadores de botín puestos de quien abrió la mesa, en el orden de sus espacios; el espejo, con su dibujo y lo
--      que copia; lo que no es de botín no sale; si la pide otra maid, igual salen los de la dueña
--   n  Yummy y los premios no cuentan; con los drops apagados, solo «activo»; sin el PIN no se pide; nadie de afuera la llama
--   g  desde Gestión: la barra se apaga, el efecto se apaga para todas o solo en algunas tablets (por su código); lo que no
--      es válido no se guarda; Gestión ve las tablets que entraron
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
grant usage on schema prueba to anon, authenticated;
grant execute on all functions in schema prueba to anon, authenticated;
-- (las secuencias no vuelven atrás con el rollback: se guardan aquí y se dejan como estaban, para que las pruebas que
--  siguen den con los mismos números de siempre; el sorteo de la tienda, por ejemplo, sale del número de cada maid)
create temp table sec_antes as select format('%I.%I', schemaname, sequencename) as s, last_value, start_value
  from pg_sequences where schemaname not in ('pg_catalog', 'information_schema');
begin;
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
update public.pos_orders set status = 'anulada' where status = 'abierta';
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Mei BM', 'Maid', false, extensions.crypt('9701', extensions.gen_salt('bf'))),
  ('Nami BM', 'Maid', false, extensions.crypt('9702', extensions.gen_salt('bf'))),
  ('Luz BM', 'Caja', true, extensions.crypt('9703', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Mei BM') mei, (select id from public.employees where name = 'Nami BM') nami,
       (select id from public.employees where name = 'Luz BM') luz, public.mis_hoy() hoy \gset
insert into public.pos_sessions (opened_by) select :luz where not exists (select 1 from public.pos_sessions where status = 'abierta');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
insert into public.pos_kv (key, value) values ('drops', '{"activo": true, "botin": {"por_punto": 1, "tope": 200}, "mochila": {"base": 200}, "fichas": {"chance": 0}}'::jsonb)
on conflict (key) do update set value = '{"activo": true, "botin": {"por_punto": 1, "tope": 200}, "mochila": {"base": 200}, "fichas": {"chance": 0}}'::jsonb;
insert into public.pos_kv (key, value) values ('misiones', '{}'::jsonb) on conflict (key) do nothing;
update public.pos_kv set value = value || '{"comodines": {"suman": true}}'::jsonb where key = 'misiones';
-- Los platos de la prueba: ramen (Ref 12, 3 puntos) y té (Ref 3, 1 punto)
insert into public.dishes (category_id, name, price) values
  ((select id from public.categories where name = 'Ramen'), 'Ramen BM', 12), ((select id from public.categories where name = 'Bebidas'), 'Té BM', 3);
create function pg_temp.mesa(p_emp bigint, p_platos text[], p_channel text default 'propio') returns bigint language plpgsql as $$
declare o bigint; n text;
begin
  insert into public.pos_orders (kind, opened_by, status, channel) values ('mesa', p_emp, 'abierta', p_channel) returning id into o;
  foreach n in array p_platos loop
    insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status, created_by)
    select o, d.id, d.name, 1, d.price, 'enviado', p_emp from public.dishes d where d.name = n;
  end loop;
  return o;
end $$;
-- Lo que tiene puesto: cada efecto en un espacio, en ese orden (sin comprarlo)
create function pg_temp.pone(p_emp bigint, p_efectos text[]) returns void language sql as $$
  delete from public.com_compras where employee_id = p_emp;
  insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta)
  select p_emp, k.id, k.efecto, 0, public.mis_hoy() - 1, public.com_sin_fin()
  from unnest(p_efectos) with ordinality e(ef, n) join public.com_catalogo k on k.efecto = e.ef order by e.n $$;
-- Mei: el Espejo de mano (copia al de su derecha: la Cinta de Miso), la Cinta de Miso, el Par, la Gallina dorada y una de
-- misiones (no es de botín)
select pg_temp.pone(:mei, array['bt_espejo_der', 'bt_miso', 'bt_par', 'bt_gallina', 'mas1_mision']);
select pg_temp.mesa(:mei, array['Ramen BM', 'Ramen BM', 'Té BM']) o1 \gset

-- ---------------------------------------------------------------- b) Lo mismo que el botín al cobrar
select public.drp_botin_mesa(:mei, '9701', :o1) as bm \gset
select public.drp_botin(:o1, :mei, :'hoy') as bt \gset
select prueba.ok((:'bm'::jsonb ->> 'activo')::boolean and :'bm'::jsonb -> 'chance' = :'bt'::jsonb -> 'chance'
                 and :'bm'::jsonb -> 'puntos' = :'bt'::jsonb -> 'puntos' and :'bm'::jsonb -> 'extra' = :'bt'::jsonb -> 'extra'
                 and :'bm'::jsonb -> 'detalle' = :'bt'::jsonb -> 'detalle' and (:'bm'::jsonb ->> 'por_punto')::numeric = 1
                 and (:'bm'::jsonb ->> 'tope')::numeric = 200 and not (:'bm'::jsonb ->> 'no_cuenta')::boolean,
  'b: la chance, los puntos, el extra y los platos son los del botín al cobrar: ' || (:'bm'::jsonb ->> 'chance'));
-- 2 ramen de 3 puntos + 1 de la Cinta y 1 del espejo cada uno (10) y el té (1) = 11; +2 % del Par; ×1,5 de la Gallina = 19,5 %
select prueba.ok((:'bm'::jsonb ->> 'chance')::numeric = 19.5 and (:'bm'::jsonb ->> 'puntos')::numeric = 11
                 and (select string_agg((d ->> 'nombre') || ':' || (d ->> 'puntos'), ',') from jsonb_array_elements(:'bm'::jsonb -> 'detalle') d)
                     = 'Ramen BM:5,Ramen BM:5,Té BM:1',
  'b: 2 ramen con la Cinta y el espejo (5 + 5), el té (1), +2 % del Par y ×1,5 de la Gallina = 19,5 %');

-- ---------------------------------------------------------------- e) Lo que suma cada potenciador, con su dibujo
select prueba.ok((select bool_and((e ->> 'id')::int = (select k.id from public.com_catalogo k where k.efecto = e ->> 'efecto'))
                  from jsonb_array_elements(:'bm'::jsonb -> 'extras') e)
                 and (select string_agg(e ->> 'efecto', ',') from jsonb_array_elements(:'bm'::jsonb -> 'extras') e) = 'bt_par,bt_gallina',
  'e: el Par (+2 %) y la Gallina (×1,5) traen su id del catálogo: ' || (:'bm'::jsonb ->> 'extras'));

-- ---------------------------------------------------------------- p) Los potenciadores puestos de la dueña de la mesa
select prueba.ok((select string_agg((p ->> 'id') || ':' || (p ->> 'efecto') || ':' || (p ->> 'espejo'), ',') from jsonb_array_elements(:'bm'::jsonb -> 'puestos') p)
                 = (select string_agg(k.id || ':' || x.ef || ':' || x.esp, ',' order by x.n)
                    from (values (1, 'bt_espejo_der', 'bt_miso', true), (2, 'bt_miso', 'bt_miso', false), (3, 'bt_par', 'bt_par', false),
                                 (4, 'bt_gallina', 'bt_gallina', false)) x(n, cat, ef, esp)
                    join public.com_catalogo k on k.efecto = x.cat),
  'p: los puestos en el orden de sus espacios; el espejo con su dibujo hace lo de la Cinta; la de misiones no sale: ' || (:'bm'::jsonb ->> 'puestos'));
select prueba.ok(public.drp_botin_mesa(:nami, '9702', :o1) -> 'puestos' = :'bm'::jsonb -> 'puestos'
                 and public.drp_botin_mesa(:nami, '9702', :o1) -> 'chance' = :'bm'::jsonb -> 'chance',
  'p: si la pide otra maid (una que ayuda en la mesa), salen los potenciadores y la chance de la dueña');

-- ---------------------------------------------------------------- g) La barra y el efecto, desde Gestión
select prueba.ok((:'bm'::jsonb ->> 'barra')::boolean and (:'bm'::jsonb ->> 'efecto')::boolean,
  'g: de fábrica, la barra y el efecto al enviar están prendidos');
insert into public.pos_devices (id, name) values ('tabletedo01', 'Tablet Edo'), ('tabletferia1', 'Tablet Feria') on conflict (id) do nothing;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false) \gset x_
insert into public.staff (email, role) values ('dueno@prueba.test', 'dueño') on conflict do nothing;
select prueba.ok((select count(*) from jsonb_array_elements(public.gestion_drops_equipos()) e where e ->> 'id' in ('tabletedo01', 'tabletferia1')) = 2,
  'g: Gestión ve las tablets que entraron');
select public.gestion_drops_ajustes('{"barra": {"sin_efecto": ["tabletedo01"]}}'::jsonb) -> 'barra' as gb \gset
select prueba.ok(:'gb'::jsonb = '{"activa": true, "efecto": true, "sin_efecto": ["tabletedo01"]}'::jsonb,
  'g: se apaga el efecto en una tablet y lo demás queda como estaba: ' || :'gb');
select prueba.falla($q$select public.gestion_drops_ajustes('{"barra": {"sin_efecto": ["Tablet Edo"]}}'::jsonb)$q$, 'barra', 'g: las tablets van por su código');
select prueba.falla($q$select public.gestion_drops_ajustes('{"barra": {"efecto": "no"}}'::jsonb)$q$, 'barra', 'g: el efecto va como sí o no');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
select prueba.ok(not (public.drp_botin_mesa(:mei, '9701', :o1, 'tabletedo01') ->> 'efecto')::boolean
                 and (public.drp_botin_mesa(:mei, '9701', :o1, 'tabletferia1') ->> 'efecto')::boolean
                 and (public.drp_botin_mesa(:mei, '9701', :o1) ->> 'efecto')::boolean
                 and (public.drp_botin_mesa(:mei, '9701', :o1, 'tabletedo01') ->> 'barra')::boolean,
  'g: la tablet de Edo ve la barra sin el efecto; las demás, con efecto');
update public.pos_kv set value = jsonb_set(value, '{barra}', '{"activa": true, "efecto": false, "sin_efecto": []}') where key = 'drops';
select prueba.ok(not (public.drp_botin_mesa(:mei, '9701', :o1, 'tabletferia1') ->> 'efecto')::boolean, 'g: sin efecto para todas');
update public.pos_kv set value = jsonb_set(value, '{barra}', '{"activa": false, "efecto": true, "sin_efecto": []}') where key = 'drops';
select prueba.ok(public.drp_botin_mesa(:mei, '9701', :o1) = jsonb_build_object('activo', true, 'barra', false, 'order', :o1),
  'g: con la barra apagada no se manda nada más');
update public.pos_kv set value = value - 'barra' where key = 'drops';
set role authenticated;
select prueba.falla('select public.gestion_drops_equipos()', 'permiso', 'g: la tablet no ve la lista de equipos');
reset role;

-- ---------------------------------------------------------------- n) Lo que no cuenta, apagado y permisos
select pg_temp.mesa(:mei, array['Ramen BM'], 'yummy') o2 \gset
select prueba.ok((public.drp_botin_mesa(:mei, '9701', :o2) ->> 'no_cuenta')::boolean, 'n: una de Yummy no da botín');
select prueba.falla(format('select public.drp_botin_mesa(%s, %L, %s)', :mei, '0000', :o1), 'PIN', 'n: sin el PIN correcto no se pide');
select prueba.falla(format('select public.drp_botin_mesa(%s, %L, %s)', :mei, '9701', -5), 'no existe', 'n: una comanda que no existe');
update public.pos_kv set value = value || '{"activo": false}'::jsonb where key = 'drops';
select prueba.ok(public.drp_botin_mesa(:mei, '9701', :o1) = jsonb_build_object('activo', false, 'order', :o1),
  'n: con los drops apagados solo dice que están apagados');
update public.pos_kv set value = value || '{"activo": true}'::jsonb where key = 'drops';
set role anon;
select prueba.falla(format('select public.drp_botin_mesa(%s, %L, %s)', :mei, '9701', :o1), 'permission denied', 'n: nadie de afuera la llama');
reset role;
set role authenticated;
select prueba.ok((public.drp_botin_mesa(:mei, '9701', :o1) ->> 'activo')::boolean, 'n: la tablet sí (con el PIN)');
reset role;
select set_config('request.jwt.claims', '', false) \gset x_
rollback;
select count(setval(s::regclass, coalesce(last_value, start_value), last_value is not null)) as n from sec_antes \gset sec_
drop table sec_antes;
\echo TODAS LAS PRUEBAS DE LA BARRA DE BOTÍN PASARON
