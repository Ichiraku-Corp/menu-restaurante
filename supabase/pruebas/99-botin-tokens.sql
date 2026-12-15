-- El botín con tokens directos y la página al 20 % (Edgar, 15/12, encuestas por WhatsApp «rate-recetas» y «rate-tokens»):
--   a  lo que sale de cada botín: común 41,5 %, poco común 22 %, página 20 %, tokens 10 %, pack 5 %, raro 1 % y legendario
--      0,5 % (suman 1); los tokens, de 1 a 5 al azar; la lista del botín de la mesa los muestra con su parte
--   b  con todo el botín en tokens: la mesa cobrada da de 1 a 5 tokens directo al saldo (mis_puntos «drp_tokens», con la
--      comanda); su fila queda «usada» (no ocupa la mochila) y el aviso de la tablet dice cuántos tokens
--   c  si la comanda cobrada se anula, los tokens se descuentan una sola vez (aunque se cobre y se anule otra vez) y la fila
--      queda anulada
--   d  no son cartas: no cuentan para «Cien drops» ni en las cartas de Gestión, que los muestra aparte
--   e  Gestión guarda «tokens» en lo que sale; si no suma 100 % o es negativo, no se guarda
--   f  con unos ajustes guardados de antes (sin «tokens»), no salen tokens
-- Todo en una transacción que se deshace al final (y las secuencias quedan como estaban).
\set ON_ERROR_STOP 1
\set QUIET 1
grant usage on schema prueba to anon, authenticated;
grant execute on all functions in schema prueba to anon, authenticated;
create temp table sec_antes as select format('%I.%I', schemaname, sequencename) as s, last_value, start_value
  from pg_sequences where schemaname not in ('pg_catalog', 'information_schema');
begin;
select setseed(0.15);
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala'), ('dueno@prueba.test', 'dueño') on conflict do nothing;
update public.pos_orders set status = 'anulada' where status = 'abierta';
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Mei TK', 'Maid', false, extensions.crypt('9801', extensions.gen_salt('bf'))),
  ('Nami TK', 'Maid', false, extensions.crypt('9802', extensions.gen_salt('bf'))),
  ('Caja TK', 'Caja', true, extensions.crypt('9803', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Mei TK') mei, (select id from public.employees where name = 'Nami TK') nami,
       (select id from public.employees where name = 'Caja TK') caja \gset
insert into public.pos_sessions (opened_by) select :caja where not exists (select 1 from public.pos_sessions where status = 'abierta');
insert into public.pos_kv (key, value) values ('misiones', '{}'::jsonb) on conflict (key) do nothing;
delete from public.pos_kv where key = 'drops';
-- Un pedido de una maid en una mesa: un plato del menú a Ref p_precio
create function pg_temp.pedido(p_emp bigint, p_num int, p_precio numeric) returns bigint
language plpgsql as $$
declare oid bigint; mesa bigint;
begin
  select t.id into mesa from public.pos_tables t where t.area = 'Tokio' and t.number = p_num;
  insert into public.pos_orders (kind, label, status, opened_by, table_id) values ('mesa', 'Prueba tokens', 'abierta', p_emp, mesa) returning id into oid;
  insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status, created_by)
  select oid, d.id, d.name, 1, p_precio, 'enviado', p_emp from public.dishes d join public.categories c on c.id = d.category_id
  where c.name = 'Ramen' order by d.id limit 1;
  return oid;
end $$;
create function pg_temp.cobrar(p_order bigint) returns void language sql as $$
  update public.pos_orders set status = 'cobrada', closed_by = opened_by, closed_at = now() where id = p_order $$;
create function pg_temp.tokens(p_order bigint) returns int language sql as $$
  select coalesce(sum(delta), 0)::int from public.mis_puntos where ref_id = p_order and motivo in ('drp_tokens', 'com_anulado') $$;

-- a) Lo que sale de cada botín
select prueba.ok(public.drp_ajustes() -> 'dist' = '{"comun": 0.415, "poco": 0.22, "pack": 0.05, "pagina": 0.20, "tokens": 0.10, "raro": 0.01, "leg": 0.005}'::jsonb
  and (select sum(value::numeric) from jsonb_each_text(public.drp_ajustes() -> 'dist')) = 1
  and public.drp_ajustes() -> 'tokens_botin' = '{"min": 1, "max": 5}'::jsonb,
  'a: de cada botín, común 41,5 %, poco común 22 %, página 20 %, tokens 10 %, pack 5 %, raro 1 % y legendario 0,5 % (suman 1); tokens de 1 a 5');
select pg_temp.pedido(:mei, 3, 12) as o0 \gset
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
set role authenticated;
select public.drp_lista(:mei, '9801', :o0) as l \gset
reset role;
select prueba.ok((:'l'::jsonb -> 'por_botin' ->> 'tokens')::numeric = 0.1 and (:'l'::jsonb -> 'por_botin' ->> 'pagina')::numeric = 0.2
  and (:'l'::jsonb -> 'por_botin' ->> 'comun')::numeric = 0.415 and :'l'::jsonb -> 'tokens_botin' = '{"min": 1, "max": 5}'::jsonb,
  'a: la lista del botín de la mesa trae los tokens (10 %, de 1 a 5) y la página (20 %)');
update public.pos_orders set status = 'anulada' where id = :o0;
-- (de 1 a 5, todos: 300 veces, a una maid aparte; lo que dan se mira en la sentencia siguiente)
create temp table tk_salen on commit drop as select (public.drp_dar_tokens(:nami, 'prueba', null) ->> 'tokens')::int n from generate_series(1, 300);
select prueba.ok((select min(n) = 1 and max(n) = 5 and count(distinct n) = 5 from tk_salen)
  and (select count(*) from public.drp_cartas where employee_id = :nami and item_id = 'tokens' and estado = 'usada') = 300
  and (select sum(delta) from public.mis_puntos where employee_id = :nami and motivo = 'drp_tokens')
      = (select sum((datos ->> 'tokens')::int) from public.drp_cartas where employee_id = :nami and item_id = 'tokens'),
  'a: cada vez salen de 1 a 5 tokens (los 5 valores) y van al saldo');

-- b) Todo el botín en tokens: la mesa cobrada los da
insert into public.pos_kv (key, value) values ('drops', '{"botin": {"por_punto": 100, "tope": 100}, "cuantos": {"1": 1}, "fichas": {"chance": 0},
  "dist": {"comun": 0, "poco": 0, "pack": 0, "pagina": 0, "tokens": 1, "raro": 0, "leg": 0}}'::jsonb);
select pg_temp.pedido(:mei, 4, 12) as o1 \gset
select pg_temp.cobrar(:o1);
select (datos ->> 'tokens')::int as n1, id as c1 from public.drp_cartas where order_id = :o1 and item_id = 'tokens' \gset
select prueba.ok(:n1 between 1 and 5
  and (select count(*) from public.drp_cartas where order_id = :o1) = 1
  and (select estado from public.drp_cartas where id = :c1) = 'usada'
  and pg_temp.tokens(:o1) = :n1
  and (select count(*) from public.mis_puntos where ref_id = :o1 and motivo = 'drp_tokens' and employee_id = :mei) = 1
  and (select count(*) from public.drp_cartas where employee_id = :mei and estado = 'mochila') = 0,
  'b: la mesa cobrada da de 1 a 5 tokens directo al saldo, con la comanda; no ocupa la mochila');
select prueba.ok((select x ->> 'tipo' = 'tokens' and (x ->> 'tokens')::int = :n1 and (x ->> 'id')::bigint = :c1
                  from jsonb_array_elements(public.drp_tablet(:mei) -> 'nuevos') x where (x ->> 'id')::bigint = :c1)
  and (select (r ->> 'tipo') = 'tokens' from jsonb_array_elements((select resultado from public.drp_tiradas where order_id = :o1)) r limit 1),
  'b: el aviso de la tablet trae cuántos tokens soltó la mesa');
set role authenticated;
select public.drp_visto(:mei, '9801', array[:c1]::bigint[], true);
reset role;
select prueba.ok(not exists (select 1 from jsonb_array_elements(public.drp_tablet(:mei) -> 'nuevos') x where (x ->> 'id')::bigint = :c1),
  'b: ya avisado, no vuelve a salir');

-- c) Si se anula, se descuentan una sola vez
update public.pos_orders set status = 'anulada' where id = :o1;
select prueba.ok(pg_temp.tokens(:o1) = 0 and (select estado from public.drp_cartas where id = :c1) = 'anulada'
  and (select count(*) from public.mis_puntos where ref_id = :o1 and motivo = 'com_anulado') = 1,
  'c: la comanda anulada descuenta sus tokens y la fila queda anulada');
select pg_temp.cobrar(:o1);
update public.pos_orders set status = 'anulada' where id = :o1;
select prueba.ok(pg_temp.tokens(:o1) = 0 and (select count(*) from public.mis_puntos where ref_id = :o1 and motivo = 'com_anulado') = 1,
  'c: cobrada y anulada otra vez, no se descuentan de nuevo');

-- d) No son cartas
select pg_temp.pedido(:mei, 5, 12) as o2 \gset
select pg_temp.cobrar(:o2);
select prueba.ok((public.log_medir(:mei) -> '109' ->> 0)::int = 0,
  'd: no cuentan para «Cien drops» (cartas del botín)');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false) \gset x_
set role authenticated;
select public.gestion_drops(null) as g \gset
reset role;
select prueba.ok((select (m ->> 'drops')::int = 0 and (m ->> 'tokens_botin')::int = pg_temp.tokens(:o2) and pg_temp.tokens(:o2) between 1 and 5
                  from jsonb_array_elements(:'g'::jsonb -> 'maids') m where (m ->> 'id')::bigint = :mei),
  'd: en Gestión no son cartas del botín; sus tokens van aparte');

-- e) Gestión guarda «tokens» en lo que sale (y tiene que sumar 100 %) (desde los ajustes de siempre)
delete from public.pos_kv where key = 'drops';
set role authenticated;
select public.gestion_drops_ajustes('{"dist": {"comun": 0.415, "poco": 0.22, "pack": 0.05, "pagina": 0.20, "tokens": 0.10, "raro": 0.01, "leg": 0.005}}'::jsonb) as aj \gset
reset role;
select prueba.ok((:'aj'::jsonb -> 'dist' ->> 'tokens')::numeric = 0.1 and (public.drp_ajustes() -> 'dist' ->> 'tokens')::numeric = 0.1,
  'e: Gestión guarda los tokens en lo que sale');
set role authenticated;
select prueba.falla($$select public.gestion_drops_ajustes('{"dist": {"comun": 0.5, "poco": 0.22, "pack": 0.05, "pagina": 0.20, "tokens": 0.10, "raro": 0.01, "leg": 0.005}}'::jsonb)$$,
  'tiene que sumar 1', 'e: si no suma 100 %, no se guarda');
select prueba.falla($$select public.gestion_drops_ajustes('{"dist": {"comun": 0.615, "poco": 0.22, "pack": 0.05, "pagina": 0.20, "tokens": -0.1, "raro": 0.01, "leg": 0.005}}'::jsonb)$$,
  'cada uno un número', 'e: los tokens no pueden ser negativos');
reset role;

-- f) Con ajustes guardados de antes (sin «tokens»), no salen tokens
update public.pos_kv set value = jsonb_set(value, '{dist}', '{"comun": 1, "poco": 0, "pack": 0, "pagina": 0, "raro": 0, "leg": 0}'::jsonb)
  || '{"botin": {"por_punto": 100, "tope": 100}, "cuantos": {"1": 1}, "fichas": {"chance": 0}}'::jsonb where key = 'drops';
select pg_temp.pedido(:mei, 6, 12) as o3 \gset
select pg_temp.cobrar(:o3);
select prueba.ok((select count(*) from public.drp_cartas where order_id = :o3 and item_id = 'tokens') = 0
  and (select count(*) from public.drp_cartas c join public.drp_items i on i.id = c.item_id where c.order_id = :o3 and i.tipo = 'ingrediente') = 1,
  'f: sin «tokens» en los ajustes guardados, sale un ingrediente');

select set_config('request.jwt.claims', '', false) \gset x_
rollback;
select count(setval(s::regclass, coalesce(last_value, start_value), last_value is not null)) as n from sec_antes \gset sec_
drop table sec_antes;
\echo TODAS LAS PRUEBAS DE LOS TOKENS DEL BOTÍN PASARON
