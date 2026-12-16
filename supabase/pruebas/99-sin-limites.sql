-- Edgar, 16/12: «sin límite, de ningún tipo de compra. podemos marcarlo como 10 diario, pero sin decirlo en ningún momento»
--   l1 potenciadores: ya no hay 3 por semana ni «uno por semana» (el Regalo y el Control de consola)
--   l2 lo que compró queda «Comprado» en la vuelta de su máquina; con «Cambiar», si le vuelve a salir, lo compra otra vez
--   l3 el tope escondido: 10 potenciadores por día (lo que le dieron packs, el Top maid y las fichas no cuenta); el que se
--      pasa dice «vuelve mañana», sin el número; lo de ayer no cuenta
--   l4 la Sartén de chef: el día que sale sube varios niveles seguidos (antes, uno por día)
--   l5 la comida: 10 premios al día escondidos, sin tope del mes ni unidades por semana (lo demás, en 99-economia.sql)
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
select setseed(0.16);
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala') on conflict do nothing;
update public.pos_orders set status = 'anulada' where status = 'abierta';
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Sol Libre', 'Maid', false, extensions.crypt('9611', extensions.gen_salt('bf'))),
  ('Rin Libre', 'Maid', false, extensions.crypt('9612', extensions.gen_salt('bf'))),
  ('Ada Libre', 'Maid', false, extensions.crypt('9613', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Sol Libre') sol, (select id from public.employees where name = 'Rin Libre') rin,
       (select id from public.employees where name = 'Ada Libre') ada, public.mis_hoy() hoy \gset
insert into public.pos_kv (key, value) values ('drops', '{"mochila": {"base": 200}}'::jsonb)
on conflict (key) do update set value = '{"mochila": {"base": 200}}'::jsonb;
-- Sin el candado de las recetas (se prueba en 99-drops.sql): lo que sale en la máquina se puede comprar
insert into public.pos_kv (key, value) values ('misiones', '{"comodines": {"desbloqueo": false}}'::jsonb)
on conflict (key) do update set value = public.pos_kv.value || '{"comodines": {"desbloqueo": false}}'::jsonb;
insert into public.mis_puntos (employee_id, delta, motivo) select e, 500, 'prueba' from unnest(array[:sol, :rin, :ada]::bigint[]) e;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_

-- Una compra de la máquina (o un regalo, con «datos»), ya usada para que no ocupe lugar, a la hora que se le diga
create function pg_temp.compra(p_emp bigint, p_com int, p_at timestamptz, p_datos jsonb default '{}'::jsonb) returns void language sql as $$
  insert into public.com_compras (employee_id, comodin_id, efecto, puntos, desde, hasta, usado, datos, at)
  select p_emp, k.id, k.efecto, 1, public.mis_hoy(), public.mis_hoy(), true, p_datos, p_at from public.com_catalogo k where k.id = p_com $$;
-- Objetos del catálogo que no están en una máquina (para llenar compras sin tocar lo que se prueba)
create function pg_temp.otros(p_maq int[], p_n int, p_desde int default 0) returns setof int language sql stable as $$
  select k.id from public.com_catalogo k where k.nivel is not null and not (k.id = any (p_maq)) order by k.id offset p_desde limit p_n $$;
-- «Cambiar» la máquina de una maid hasta que le vuelva a salir un objeto (como mucho 300 vueltas): la vuelta, o null
create function pg_temp.vuelta_con(p_emp bigint, p_obj int) returns int language plpgsql as $$
declare n int := 0;
begin
  loop
    n := n + 1;
    insert into public.drp_cambios (employee_id, fecha, vuelta, puntos, at) values (p_emp, public.mis_hoy(), n, 0, now() - interval '1 minute');
    exit when p_obj = any (public.com_sorteo(p_emp, public.mis_hoy(), 0)) or n >= 300;
  end loop;
  return case when p_obj = any (public.com_sorteo(p_emp, public.mis_hoy(), 0)) then n end;
end $$;

-- ---------------------------------------------------------------- l1 Sin 3 por semana ni «uno por semana»
select public.com_sorteo(:sol, :'hoy', 0) maq \gset
select prueba.ok((public.com_reglas() ->> 'dia')::int = 10, 'l1: el tope escondido de cada día es 10 («dia» en las reglas de la base)');
select pg_temp.compra(:sol, x, now() - interval '3 minutes') from pg_temp.otros(:'maq'::int[], 3) x;
select prueba.ok((select count(*) from unnest(:'maq'::int[]) x where public.com_bloqueo(:sol, :'hoy', x, 5) in ('semana', 'uno_semana', 'dia')) = 0
  and (select count(*) from unnest(:'maq'::int[]) x where public.com_bloqueo(:sol, :'hoy', x, 5) is null) >= 1,
  'l1: con 3 compras hoy, lo de su máquina se sigue comprando (antes: «Ya compraste 3 potenciadores esta semana»)');
-- El Regalo (22) y el Control de consola (23) eran uno por semana: con la máquina mostrando todo, se piden aunque ya los compró
update public.pos_kv set value = value || '{"comodines": {"desbloqueo": false, "vitrina": 0}}'::jsonb where key = 'misiones';
select pg_temp.compra(:ada, 22, now() - interval '3 minutes'), pg_temp.compra(:ada, 23, now() - interval '3 minutes');
select prueba.ok(coalesce(public.com_bloqueo(:ada, :'hoy', 22, 5), 'libre') <> 'uno_semana' and coalesce(public.com_bloqueo(:ada, :'hoy', 23, 5), 'libre') <> 'uno_semana',
  'l1: el Regalo y el Control de consola ya no son «uno por semana»');
update public.pos_kv set value = value || '{"comodines": {"desbloqueo": false}}'::jsonb where key = 'misiones';
delete from public.com_compras where employee_id = :ada;

-- ---------------------------------------------------------------- l2 «Comprado» en su vuelta; con «Cambiar», otra vez
select coalesce((select x from unnest(:'maq'::int[]) x join public.com_catalogo k on k.id = x
                 where public.com_bloqueo(:sol, :'hoy', x, 5) is null and k.efecto <> 'bandera' order by x limit 1), 0) obj \gset
select prueba.ok(:obj > 0, 'l2: en su máquina hay un objeto que puede comprar (' || :obj || ')');
select prueba.ok(public.com_vuelta_ini(:sol, :'hoy') = '-infinity', 'l2: sin «Cambiar», su vuelta es la del día entero');
select pg_temp.compra(:sol, :obj, now() - interval '2 minutes');
select prueba.ok(public.com_bloqueo(:sol, :'hoy', :obj, 5) = 'comprado', 'l2: lo que compró en esta vuelta de su máquina queda «Comprado»');
set role authenticated;
select prueba.falla(format('select public.com_comprar(%s, %L, %s)', :sol, '9611', :obj), 'Ya la compraste: con «Cambiar» salen otras',
  'l2: si lo pide otra vez, la base le dice que con «Cambiar» salen otras');
reset role;
select coalesce(pg_temp.vuelta_con(:sol, :obj), 0) vuelta \gset
select prueba.ok(:vuelta > 0 and public.com_vuelta_ini(:sol, :'hoy') = now() - interval '1 minute' and public.com_bloqueo(:sol, :'hoy', :obj, 5) is null,
  'l2: después de «Cambiar» (vuelta ' || :vuelta || ') le vuelve a salir y lo compra otra vez');
select prueba.ok(public.com_vuelta_ini(:rin, :'hoy') = '-infinity', 'l2: la vuelta es de cada maid: a las demás no les cambia');

-- ---------------------------------------------------------------- l3 El tope escondido: 10 por día
select public.com_sorteo(:rin, :'hoy', 0) maq_r \gset
select coalesce((select x from unnest(:'maq_r'::int[]) x join public.com_catalogo k on k.id = x where k.nivel = 0 order by x limit 1), 0) base_r \gset
select pg_temp.compra(:rin, x, now() - interval '3 minutes') from pg_temp.otros(:'maq_r'::int[], 9) x;
select pg_temp.compra(:rin, x, now() - interval '3 minutes', d)
from pg_temp.otros(:'maq_r'::int[], 3, 20) with ordinality o(x, n)
join (values (1, '{"pack": 1}'::jsonb), (2, '{"top_maid": 1}'::jsonb), (3, '{"ficha": true}'::jsonb)) v(n, d) using (n);
select prueba.ok(:base_r > 0 and coalesce(public.com_bloqueo(:rin, :'hoy', :base_r, 0), 'libre') <> 'dia',
  'l3: con 9 compras de hoy (y 3 regalos de packs, Top maid y fichas, que no cuentan) todavía compra');
select pg_temp.compra(:rin, x, now() - interval '3 minutes') from pg_temp.otros(:'maq_r'::int[], 1, 9) x;
select prueba.ok(public.com_bloqueo(:rin, :'hoy', :base_r, 0) = 'dia', 'l3: con 10 compras de hoy llega al tope escondido («dia»)');
set role authenticated;
select prueba.falla(format('select public.com_comprar(%s, %L, %s)', :rin, '9612', :base_r), 'Por hoy ya no hay más potenciadores: vuelve mañana',
  'l3: si pide otro, la base dice «Por hoy ya no hay más potenciadores: vuelve mañana», sin el número');
reset role;
select prueba.ok(not exists (select 1 from public.com_compras where employee_id = :rin and comodin_id = :base_r)
  and public.mis_saldo(:rin) = 500, 'l3: y no se compra ni se cobra');
update public.com_compras set at = at - interval '1 day' where id = (select max(id) from public.com_compras where employee_id = :rin and datos = '{}'::jsonb);
select prueba.ok(coalesce(public.com_bloqueo(:rin, :'hoy', :base_r, 0), 'libre') <> 'dia', 'l3: lo de ayer no cuenta: con 9 de hoy vuelve a comprar');

-- ---------------------------------------------------------------- l4 La Sartén de chef: varios niveles el mismo día
update public.pos_kv set value = value || '{"cocina": {"cada_dias": 1}}'::jsonb where key = 'drops';
select prueba.ok(public.drp_cocina_sale(:'hoy'), 'l4: hoy sale la Sartén de chef (cada día, para la prueba)');
set role authenticated;
select public.drp_ampliar(:ada, '9613', 'cocina') s1 \gset
select public.drp_ampliar(:ada, '9613', 'cocina') s2 \gset
reset role;
select prueba.ok((:'s1'::jsonb ->> 'pagado')::int = 25 and (:'s2'::jsonb ->> 'pagado')::int = 50 and public.drp_cocina_nivel(:ada) = 2
  and not public.drp_cocina_hoy(:ada, :'hoy') and public.mis_saldo(:ada) = 500 - 75,
  'l4: el mismo día sube dos niveles seguidos (25 y 50 tokens), sin «Hoy ya subiste tu Sartén»');

-- ---------------------------------------------------------------- l5 La comida
select prueba.ok((public.mis_ajustes() ->> 'canjes_dia')::int = 10 and coalesce((public.mis_ajustes() ->> 'tope_mes_usd')::numeric, 0) = 0
  and (public.tienda_limites(:sol, :'hoy') ->> 'tope_mes') is null and (public.tienda_limites(:sol, :'hoy') ->> 'canjes_dia')::int = 10,
  'l5: la comida tiene el tope escondido de 10 al día y ningún tope del mes');
select prueba.ok(coalesce((select bool_and(public.tienda_quedan(t.id, :'hoy') is null) from public.tienda_items t where t.ventana = 'rota'), true),
  'l5: las que rotan ya no cuentan unidades por semana');

rollback;
\echo TODAS LAS PRUEBAS DE COMPRAR SIN LÍMITES PASARON
