-- Cuenta repetida (Edgar, 22/12): antes de cobrar, la caja pregunta si es otra cuenta cuando hace poco se cobró una con los mismos
-- platos; si igual se cobra, avisa al correo de alertas. Solo desde Ref 10 con 2 platos distintos o más, o desde Ref 20.
\set ON_ERROR_STOP 1
\set QUIET 1
update public.gestion_settings set alert_emails = 'alertas@prueba.test';
select (select id from public.employees where name = 'Cajera Prueba') caja, (select id from public.employees where name = 'Mesera Prueba') mesera,
       (select id from public.dishes where name = 'Gyozas' limit 1) p1, (select price from public.dishes where name = 'Gyozas' limit 1) pr1,
       (select id from public.dishes where name = 'Imo mochi' limit 1) p2, (select price from public.dishes where name = 'Imo mochi' limit 1) pr2,
       not exists (select 1 from public.pos_sessions where status = 'abierta') hay_que_abrir \gset
select prueba.ok(:pr1 > 0 and :pr2 > 0 and 3 * :pr1 + 3 * :pr2 >= 10 and :pr1 < 10, 'platos de prueba: dos sin tamaños, el primero de menos de Ref 10');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
\if :hay_que_abrir
select public.pos_cash_open(:caja, '1111', 0, 0);
\endif
-- A: dos platos distintos, se cobra (no hay otra igual: no avisa)
select public.pos_open(:mesera, '2222', null, 'Repetida A') as a \gset
select public.pos_add(:mesera, '2222', :a, jsonb_build_array(jsonb_build_object('dish_id', :p1, 'qty', 2), jsonb_build_object('dish_id', :p2, 'qty', 3)));
select public.pos_add(:mesera, '2222', :a, jsonb_build_array(jsonb_build_object('dish_id', :p1, 'qty', 1)));
select public.pos_send(:mesera, '2222', :a);
select public.pos_cuenta_parecida(:caja, '1111', :a) is null as nada_a \gset
reset role;
select total as ta from public.pos_totals(:a) \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_pay(:caja, '1111', :a, format('[{"method":"efectivo_usd","amount":%s,"device":"Caja"}]', :ta)::jsonb);
-- B: los mismos platos y cantidades en otra cuenta (en un solo renglón por plato, como el 21/12)
select public.pos_open(:mesera, '2222', null, 'Repetida B') as b \gset
select public.pos_add(:mesera, '2222', :b, jsonb_build_array(jsonb_build_object('dish_id', :p1, 'qty', 3), jsonb_build_object('dish_id', :p2, 'qty', 3)));
select public.pos_send(:mesera, '2222', :b);
select public.pos_cuenta_parecida(:caja, '1111', :b) as par \gset
reset role;
select prueba.ok(:'nada_a'::boolean, 'la primera cuenta no se parece a ninguna');
select prueba.ok((:'par'::jsonb ->> 'id')::bigint = :a and (:'par'::jsonb ->> 'minutos')::int = 0 and (:'par'::jsonb ->> 'label') <> ''
                 and (:'par'::jsonb ->> 'total')::numeric = :ta and (:'par'::jsonb ->> 'cobro') <> '',
  'antes de cobrar una cuenta igual a otra recién cobrada, la caja la encuentra (cuál, hace cuánto, el total y quién la cobró)');
select prueba.ok(not exists (select 1 from public.pos_reports where data ->> 'clave' = 'repetida-' || :a), 'cobrar la primera no avisa');
select total as tb from public.pos_totals(:b) \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_pay(:caja, '1111', :b, format('[{"method":"efectivo_usd","amount":%s,"device":"Caja"}]', :tb)::jsonb);
reset role;
select prueba.ok(exists (select 1 from public.pos_reports where data ->> 'clave' = 'repetida-' || :b and recipients = 'alertas@prueba.test'
                         and data ->> 'titulo' = 'Se cobró una cuenta igual a otra de hace 0 min'
                         and data -> 'lineas' ->> 1 like 'Igual a ' || public.pos_order_label(:a) || ' · Ref %'),
  'si igual se cobra, avisa al correo de alertas con las dos cuentas');
select prueba.ok((select status from public.pos_orders where id = :b) = 'cobrada', 'el aviso no frena el cobro');
-- C: un plato de más → ya no es igual
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_open(:mesera, '2222', null, 'Repetida C') as c \gset
select public.pos_add(:mesera, '2222', :c, jsonb_build_array(jsonb_build_object('dish_id', :p1, 'qty', 3), jsonb_build_object('dish_id', :p2, 'qty', 4)));
select public.pos_send(:mesera, '2222', :c);
select public.pos_cuenta_parecida(:caja, '1111', :c) is null as nada_c \gset
-- D: igual a B más un plato anulado → cuenta como igual (los anulados no cuentan)
select public.pos_open(:mesera, '2222', null, 'Repetida D') as d \gset
select public.pos_add(:mesera, '2222', :d, jsonb_build_array(jsonb_build_object('dish_id', :p1, 'qty', 3), jsonb_build_object('dish_id', :p2, 'qty', 3)));
select public.pos_send(:mesera, '2222', :d);
select public.pos_add(:mesera, '2222', :d, jsonb_build_array(jsonb_build_object('dish_id', :p1, 'qty', 1)));
select public.pos_send(:mesera, '2222', :d);
reset role;
select max(id) as dx from public.pos_items where order_id = :d \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_void(:mesera, '2222', :dx, 'Prueba: se pidió de más');
select public.pos_cuenta_parecida(:caja, '1111', :d) ->> 'id' as par_d \gset
-- E y F: un solo plato barato (2 Gyozas) se repite seguido entre clientes distintos → no pregunta
select public.pos_open(:mesera, '2222', null, 'Repetida E') as e \gset
select public.pos_add(:mesera, '2222', :e, jsonb_build_array(jsonb_build_object('dish_id', :p1, 'qty', 1)));
select public.pos_send(:mesera, '2222', :e);
reset role;
select total as te from public.pos_totals(:e) \gset
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_pay(:caja, '1111', :e, format('[{"method":"efectivo_usd","amount":%s,"device":"Caja"}]', :te)::jsonb);
select public.pos_open(:mesera, '2222', null, 'Repetida F') as f \gset
select public.pos_add(:mesera, '2222', :f, jsonb_build_array(jsonb_build_object('dish_id', :p1, 'qty', 1)));
select public.pos_send(:mesera, '2222', :f);
select public.pos_cuenta_parecida(:caja, '1111', :f) is null as nada_f \gset
-- Solo la caja: la mesera no puede
select prueba.falla(format('select public.pos_cuenta_parecida(%s, %L, %s)', :mesera, '2222', :d), 'permiso para cobrar', 'solo quien cobra puede usar la búsqueda');
reset role;
select prueba.ok(:'nada_c'::boolean, 'con un plato de más ya no es igual');
select prueba.ok(:par_d::bigint = :b, 'los platos anulados no cuentan: igual a la última cuenta cobrada con lo mismo');
select prueba.ok(:'nada_f'::boolean, 'una cuenta de un solo plato barato no pregunta (se repite seguido entre clientes distintos)');
-- Pasados 45 minutos ya no se compara
update public.pos_orders set closed_at = now() - interval '46 minutes' where id in (:a, :b);
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_cuenta_parecida(:caja, '1111', :d) is null as nada_viejo \gset
reset role;
select prueba.ok(:'nada_viejo'::boolean, 'una cuenta cobrada hace más de 45 minutos no cuenta');
select prueba.ok(not has_function_privilege('anon', 'public.pos_cuenta_parecida(bigint,text,bigint)', 'execute')
                 and not has_function_privilege('authenticated', 'public.pos_cuenta_igual(bigint,timestamptz)', 'execute')
                 and not has_function_privilege('authenticated', 'public.pos_firma_cuenta(bigint)', 'execute')
                 and not has_function_privilege('authenticated', 'public.alerta_repetida()', 'execute'),
  'nadie de afuera puede usar las funciones internas de la cuenta repetida');
-- Se cierran las cuentas de prueba que quedaron abiertas
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
select public.pos_cancel(:caja, '1111', x, 'Prueba: cuenta repetida') from unnest(array[:c, :d, :f]::bigint[]) x;
reset role;
update public.gestion_settings set alert_emails = '';
select set_config('request.jwt.claims', '', false);
\echo 'TODAS LAS PRUEBAS DE CUENTA REPETIDA PASARON'
