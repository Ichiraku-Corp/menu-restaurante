-- Parte 1 del plan (Edgar, 12/12): un día de mucha venta (unos $4000) y una 2.ª PC de caja.
-- 1) pos_state arma cada cuenta abierta en una sola pasada: la etiqueta, el nombre de quien la abrió, el total, lo pagado y
--    los platos salen igual que con pos_order_label, pos_emp_name y pos_totals (mesa, para llevar, delivery y Yummy).
-- 2) «Caja 2» cobra en la misma caja abierta: lo que cobra no avisa como «cobro fuera de caja», y el resumen dice en qué
--    cajas se cobró (con dos, el cierre pide contar las dos gavetas juntas).
-- 3) Dentro de mis_estado los ajustes, las reglas de los comodines y el sorteo de la vitrina se calculan una vez por llamada;
--    afuera, y en la llamada siguiente, se ve lo de ahora.
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Prueba Fuerte', 'Maid nivel 1 · Lunita', false, extensions.crypt('6161', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Cajera Prueba') caja, (select id from public.employees where name = 'Mesera Prueba') mesera,
       (select id from public.employees where name = 'Prueba Fuerte') maid,
       (select id from public.dishes where jsonb_array_length(coalesce(variants, '[]'::jsonb)) = 0 and available order by id limit 1) plato,
       (select id from public.dishes where jsonb_array_length(coalesce(variants, '[]'::jsonb)) = 0 and available order by id limit 1 offset 1) plato2,
       (select t.id from public.pos_tables t where t.active
          and not exists (select 1 from public.pos_orders o where o.table_id = t.id and o.status = 'abierta') order by t.position limit 1) mesa,
       not exists (select 1 from public.pos_sessions where status = 'abierta') hay_que_abrir \gset

-- ---------------------------------------------------------------- 1) Las cuentas abiertas en el estado
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \g /dev/null
\if :hay_que_abrir
select public.pos_cash_open(:caja, '1111', 0, 0) \g /dev/null
\endif
-- Una de cada clase: mesa (la abre una maid con su nombre en el cargo), para llevar con y sin nombre, delivery propio y Yummy
select public.pos_open(:maid, '6161', :mesa, '') as o_mesa \gset
select public.pos_open(:mesera, '2222', null, 'Fuerte llevar') as o_llevar \gset
select public.pos_open(:mesera, '2222', null, '') as o_llevar2 \gset
select public.pos_open_delivery(:mesera, '2222', 'Fuerte Delivery', '04140000001', 'Calle 1', 3, 'propio') as o_deli \gset
select public.pos_open_delivery(:maid, '6161', 'Fuerte Yummy', '', '', 0, 'yummy') as o_yummy \gset
select public.pos_add(:mesera, '2222', x, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 3), jsonb_build_object('dish_id', :plato2, 'qty', 1)))
  from unnest(array[:o_mesa, :o_llevar, :o_deli, :o_yummy]::bigint[]) x \g /dev/null
select public.pos_send(:mesera, '2222', x) from unnest(array[:o_mesa, :o_deli]::bigint[]) x \g /dev/null
reset role;
select (select id from public.pos_items where order_id = :o_mesa and dish_id = :plato order by id limit 1) it_plato,
       (select id from public.pos_items where order_id = :o_mesa and dish_id = :plato2 order by id limit 1) it_extra,
       (select id from public.pos_items where order_id = :o_deli and dish_id = :plato2 order by id limit 1) it_anula \gset
-- En cocina: el plato y su extra salen listos (el extra cuelga del plato)
update public.pos_items set extra_de = :it_plato where id = :it_extra;
update public.pos_items set ready_at = now() where id in (:it_plato, :it_extra);
set role authenticated;
select public.pos_void(:caja, '1111', :it_anula, 'prueba dia fuerte') \g /dev/null
select public.pos_discount(:caja, '1111', :o_mesa, 1, 'prueba dia fuerte') \g /dev/null
select public.pos_pay(:caja, '1111', :o_mesa, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', 2, 'device', 'Caja')), 'REF', true) \g /dev/null
select public.pos_state() -> 'orders' as ords \gset
reset role;
select prueba.ok((select count(*) from jsonb_array_elements(:'ords'::jsonb) x
                  where (x ->> 'id')::bigint in (:o_mesa, :o_llevar, :o_llevar2, :o_deli, :o_yummy)) = 5,
  'las cinco cuentas de prueba salen en el estado');
select prueba.ok(not exists (
  select 1 from jsonb_array_elements(:'ords'::jsonb) x cross join lateral public.pos_totals((x ->> 'id')::bigint) t
  where x ->> 'label' is distinct from public.pos_order_label((x ->> 'id')::bigint)
     or x ->> 'opened_by' is distinct from public.pos_emp_name((x ->> 'opened_by_id')::bigint)
     or (x ->> 'total')::numeric is distinct from t.total
     or (x ->> 'paid')::numeric is distinct from t.paid
     or (x ->> 'pending')::int is distinct from (select count(*)::int from public.pos_items i where i.order_id = (x ->> 'id')::bigint and i.status = 'pendiente')
     or (x ->> 'items')::int is distinct from (select count(*)::int from public.pos_items i where i.order_id = (x ->> 'id')::bigint and i.status <> 'anulado')
     or (x ->> 'ready')::int is distinct from (select count(*)::int from public.pos_items i where i.order_id = (x ->> 'id')::bigint and i.status = 'enviado'
                                                and i.ready_at is not null and i.served_at is null and i.extra_de is null)
     or (x ->> 'ready_x')::int is distinct from (select count(*)::int from public.pos_items i where i.order_id = (x ->> 'id')::bigint and i.status = 'enviado'
                                                  and i.ready_at is not null and i.served_at is null and i.extra_de is not null)),
  'cada cuenta abierta sale con la misma etiqueta, nombre, total, lo pagado y platos que dan las funciones de siempre');
-- Y la prueba sí pasó por cada caso
select prueba.ok((select x ->> 'opened_by' = 'Lunita' and (x ->> 'paid')::numeric = 2 and (x ->> 'ready')::int = 1 and (x ->> 'ready_x')::int = 1
                    and (x ->> 'total')::numeric = (select total from public.pos_totals(:o_mesa))
                  from jsonb_array_elements(:'ords'::jsonb) x where (x ->> 'id')::bigint = :o_mesa)
  and (select x ->> 'label' = 'Para llevar: Fuerte llevar' and (x ->> 'pending')::int = 2 from jsonb_array_elements(:'ords'::jsonb) x where (x ->> 'id')::bigint = :o_llevar)
  and (select x ->> 'label' = 'Para llevar' and (x ->> 'items')::int = 0 from jsonb_array_elements(:'ords'::jsonb) x where (x ->> 'id')::bigint = :o_llevar2)
  and (select x ->> 'label' = 'Delivery: Fuerte Delivery' and (x ->> 'items')::int = 1 from jsonb_array_elements(:'ords'::jsonb) x where (x ->> 'id')::bigint = :o_deli)
  and (select x ->> 'label' like 'Yummy%' from jsonb_array_elements(:'ords'::jsonb) x where (x ->> 'id')::bigint = :o_yummy)
  and (select total > 3 from public.pos_totals(:o_deli)) and (select discount = 1 from public.pos_totals(:o_mesa)),
  'la mesa con descuento, abono y platos listos, los para llevar, el delivery con un plato anulado y Yummy salen como se espera');

-- ---------------------------------------------------------------- 2) La segunda PC de caja
set role authenticated;
select public.pos_device_hello('fuertecaja2pc0001', 'prueba', 'Caja 2') as dn2, public.pos_device_hello('fuertetabletaf001', 'prueba', 'Tablet Feria') as dnf,
       public.pos_device_hello('fuertecajapc00001', 'prueba', 'Caja') as dn1 \gset
select public.pos_open(:mesera, '2222', null, 'Fuerte caja 2') as p1 \gset
select public.pos_open(:mesera, '2222', null, 'Fuerte feria') as p2 \gset
select public.pos_open(:mesera, '2222', null, 'Fuerte caja 1') as p3 \gset
select public.pos_add(:mesera, '2222', x, jsonb_build_array(jsonb_build_object('dish_id', :plato, 'qty', 1))), public.pos_send(:mesera, '2222', x)
  from unnest(array[:p1, :p2, :p3]::bigint[]) x \g /dev/null
select (public.pos_order(:p1) -> 'totals' ->> 'total')::numeric as tp \gset
select public.pos_pay(:caja, '1111', :p1, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :tp, 'device', 'Caja 2', 'device_id', 'fuertecaja2pc0001'))) \g /dev/null
-- Una tablet de sala que escribe «Caja 2» como nombre: vale el nombre de su registro
select public.pos_pay(:caja, '1111', :p2, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :tp, 'device', 'Caja 2', 'device_id', 'fuertetabletaf001'))) \g /dev/null
select public.pos_pay(:caja, '1111', :p3, jsonb_build_array(jsonb_build_object('method', 'efectivo_usd', 'amount', :tp, 'device', 'Caja', 'device_id', 'fuertecajapc00001'))) \g /dev/null
select public.pos_state() -> 'alerts' as al, public.pos_cash_summary() as sm \gset
reset role;
select prueba.ok(:'dn2' = 'Caja 2' and (select alert_seen and device = 'Caja 2' from public.pos_payments where order_id = :p1)
                 and not exists (select 1 from jsonb_array_elements(:'al'::jsonb) a where (a ->> 'order_id')::bigint = :p1),
  'lo que cobra la segunda PC de caja («Caja 2») no avisa como cobro fuera de caja');
select prueba.ok((select not alert_seen and device = 'Tablet Feria' from public.pos_payments where order_id = :p2)
                 and exists (select 1 from jsonb_array_elements(:'al'::jsonb) a where (a ->> 'order_id')::bigint = :p2),
  'una tablet de sala que escribe «Caja 2» como nombre sí avisa: vale el nombre de su registro');
select prueba.ok((:'sm'::jsonb -> 'cajas') @> '["Caja", "Caja 2"]'::jsonb and not ((:'sm'::jsonb -> 'cajas') @> '["Tablet Feria"]'::jsonb),
  'el resumen de la caja dice que se cobró en Caja y en Caja 2 (para contar las dos gavetas juntas)');
select (select id from public.pos_sessions where status = 'abierta') as sess \gset
select public.pos_session_report(:sess) -> 'off_caja' as off \gset
select prueba.ok(not exists (select 1 from jsonb_array_elements(:'off'::jsonb) x where x ->> 'device' in ('Caja', 'Caja 2'))
                 and exists (select 1 from jsonb_array_elements(:'off'::jsonb) x where x ->> 'device' = 'Tablet Feria'),
  'en el correo del cierre lo cobrado en Caja y en Caja 2 no sale como cobrado fuera de caja; lo de la tablet sí');
select prueba.ok(public.pos_es_caja('Caja') and public.pos_es_caja(' caja ') and public.pos_es_caja('Caja 2') and public.pos_es_caja('CAJA 3')
                 and public.pos_es_caja('Caja 1') and not public.pos_es_caja('Caja 10') and not public.pos_es_caja('Caja2')
                 and not public.pos_es_caja('Tablet Caja') and not public.pos_es_caja('Cajas') and not public.pos_es_caja('')
                 and not public.pos_es_caja(null),
  'es de caja «Caja» y de «Caja 1» a «Caja 9» (con mayúsculas o sin ellas), y nada más');
select prueba.ok(not has_function_privilege('authenticated', 'public.pos_es_caja(text)', 'execute')
                 and not has_function_privilege('anon', 'public.pos_es_caja(text)', 'execute'),
  'pos_es_caja no se llama desde las tablets ni desde afuera');

-- ---------------------------------------------------------------- 3) Ajustes, reglas y sorteo: una vez por llamada
-- La máquina de toda la semana, como en 99-shibu-memo.sql
insert into public.pos_kv (key, value) values ('misiones', '{"tienda_por_dia": 0}'::jsonb)
on conflict (key) do update set value = public.pos_kv.value || '{"tienda_por_dia": 0}'::jsonb;
select public.mis_hoy() hoy, public.com_sorteo(:maid, public.mis_hoy(), 1)::text as sor0 \gset
update public.pos_kv set value = value || '{"punto_usd": 0.5}' where key = 'misiones';
select prueba.ok((public.mis_ajustes() ->> 'punto_usd')::numeric = 0.5, 'afuera de mis_estado los ajustes se leen cada vez');
-- Dentro de una llamada (ichiraku.mis_cache = '1') se leen una vez
select set_config('ichiraku.mis_cache', '1', true), set_config('ichiraku.mis_memo', '', true),
       set_config('ichiraku.mis_aj', '', true), set_config('ichiraku.com_reg', '', true) \g /dev/null
select public.mis_ajustes() ->> 'punto_usd' as aj1, public.com_reglas() ->> 'vitrina' as vit1, public.com_sorteo(:maid, :'hoy'::date, 1)::text as sor1 \gset
update public.pos_kv set value = value || '{"punto_usd": 0.75, "comodines": {"vitrina": 5}}' where key = 'misiones';
select prueba.ok(:'sor1' = :'sor0' and public.mis_ajustes() ->> 'punto_usd' = :'aj1' and public.com_reglas() ->> 'vitrina' = :'vit1'
                 and public.com_sorteo(:maid, :'hoy'::date, 1)::text = :'sor1',
  'dentro de una llamada los ajustes, las reglas de los comodines y el sorteo de la vitrina se calculan una sola vez (y el sorteo es el mismo de siempre)');
select set_config('ichiraku.mis_cache', '', true), set_config('ichiraku.mis_memo', '', true),
       set_config('ichiraku.mis_aj', '', true), set_config('ichiraku.com_reg', '', true) \g /dev/null
select prueba.ok((public.mis_ajustes() ->> 'punto_usd')::numeric = 0.75 and (public.com_reglas() ->> 'vitrina')::int = 5,
  'afuera de la llamada se ve lo de ahora');
-- Dos llamadas a mis_estado: la segunda usa los ajustes cambiados entre las dos
update public.pos_kv set value = (value - 'comodines') || '{"punto_usd": 0.25}' where key = 'misiones';
set role authenticated;
select public.mis_estado(:maid, '6161') as e1 \gset
reset role;
update public.pos_kv set value = value || '{"punto_usd": 0.5}' where key = 'misiones';
set role authenticated;
select public.mis_estado(:maid, '6161') as e2 \gset
reset role;
select coalesce(jsonb_agg(jsonb_build_object('id', v.item_id, 'puntos', public.tienda_puntos(v.item_id)) order by v.item_id), '[]'::jsonb) as solas
from public.tienda_vitrina(:'hoy'::date) v \gset
select prueba.ok((:'e2'::jsonb ->> 'juega')::boolean
                 and (select coalesce(jsonb_agg(jsonb_build_object('id', (x ->> 'id')::bigint, 'puntos', (x ->> 'puntos')::int) order by (x ->> 'id')::bigint), '[]'::jsonb)
                      from jsonb_array_elements(:'e2'::jsonb -> 'tienda') x where not coalesce((x ->> 'extra')::boolean, false)) = :'solas'::jsonb,
  'la llamada siguiente usa los ajustes de ahora: los premios cuestan lo mismo que calculan las funciones solas');
select prueba.ok(not exists (select 1 from jsonb_array_elements(:'e1'::jsonb -> 'tienda') x join public.tienda_items t on t.id = (x ->> 'id')::bigint
                             where t.dish_id is not null)
                 or exists (select 1 from jsonb_array_elements(:'e1'::jsonb -> 'tienda') a join jsonb_array_elements(:'e2'::jsonb -> 'tienda') b
                              on a ->> 'id' = b ->> 'id' join public.tienda_items t on t.id = (a ->> 'id')::bigint
                            where t.dish_id is not null and a ->> 'puntos' <> b ->> 'puntos'),
  'la comida de la máquina cambia de precio entre las dos llamadas (no quedó guardado lo de la primera)');
select prueba.ok(coalesce(current_setting('ichiraku.mis_aj', true), '') = '' and coalesce(current_setting('ichiraku.com_reg', true), '') = ''
                 and coalesce(current_setting('ichiraku.mis_cache', true), '') = '',
  'al terminar mis_estado no quedan guardados los ajustes ni las reglas');

rollback;
\echo TODAS LAS PRUEBAS DEL DÍA DE MUCHA VENTA Y LA SEGUNDA CAJA PASARON
