-- Parte 5 del plan (Edgar, 13/12): «Cambiar» la máquina, sin límite, 5 tokens cada vez.
--   c1 sin cambios cada maid ve su máquina del día (Edgar, 14/12: distinta para cada una): la de su semilla, con su id y la
--      vuelta 0 (ingredientes, packs y potenciadores); sin maid, la de la fecha (la fórmula de antes)
--   c2 cambiar cuesta 5 tokens, queda anotada la vuelta y la maid ve otra máquina (la semilla lleva su id y la vuelta); las demás
--      siguen con la suya
--   c3 lo nuevo se compra aparte: lo de la vuelta anterior queda comprado y lo de la vuelta nueva se compra una vez
--   c4 los potenciadores de su máquina: compra los nuevos; los de la máquina del día que ya no le salen, no
--   c5 al día siguiente cada una vuelve a su máquina del día (vuelta 0)
--   c6 las reglas: PIN, sin tokens, con una mesa propia abierta, con los drops apagados, sin límite; el precio de los ajustes
--   c7 Gestión cuenta lo gastado en cambios; permisos
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
select setseed(0.45);
insert into public.staff (email, role) values ('tablet@prueba.test', 'sala'), ('dueno@prueba.test', 'dueño') on conflict do nothing;
update public.pos_orders set status = 'anulada' where status = 'abierta';
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Mei Cambio', 'Maid', false, extensions.crypt('9501', extensions.gen_salt('bf'))),
  ('Nami Cambio', 'Maid', false, extensions.crypt('9502', extensions.gen_salt('bf'))),
  ('Luz Cambio', 'Maid', false, extensions.crypt('9503', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Mei Cambio') mei, (select id from public.employees where name = 'Nami Cambio') nami,
       (select id from public.employees where name = 'Luz Cambio') luz, public.mis_hoy() hoy \gset
insert into public.pos_kv (key, value) values ('drops', '{"mochila": {"base": 200}}'::jsonb)
on conflict (key) do update set value = '{"mochila": {"base": 200}}'::jsonb;
insert into public.mis_puntos (employee_id, delta, motivo) select e, 500, 'prueba' from unnest(array[:mei, :nami]::bigint[]) e;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_

-- La máquina de antes de la Parte 5, escrita como era, y la misma con una semilla cualquiera (para comparar)
create function pg_temp.vitrina_antes(p_fecha date) returns text language sql stable as $$
  select string_agg(fila || slot || '=' || ref || '@' || precio, ' ' order by fila, slot) from (
    (select 'ingredientes'::text as fila, 1 as slot, i.id as ref, i.precio from public.drp_items i
     where i.tipo = 'ingrediente' and i.activo and i.rareza = 'comun' order by md5(p_fecha::text || ':ing1:' || i.id) limit 1)
    union all
    (select 'ingredientes'::text, 2, i.id, i.precio from public.drp_items i
     where i.tipo = 'ingrediente' and i.activo and i.rareza = 'poco' order by md5(p_fecha::text || ':ing2:' || i.id) limit 1)
    union all
    (select 'ingredientes'::text, 3, i.id, i.precio from public.drp_items i
     where i.tipo = 'ingrediente' and i.activo and i.rareza = case when public.mis_azar(p_fecha, 3003) < 20 then 'leg' else 'raro' end
     order by md5(p_fecha::text || ':ing3:' || i.id) limit 1)
    union all
    select 'packs'::text, (row_number() over (order by z.o))::int, z.id, z.precio from (
      select i.id, i.precio, md5(p_fecha::text || ':pack:' || i.id) as o from public.drp_items i
      where i.tipo = 'pack' and i.activo order by 3 limit greatest(coalesce((public.drp_ajustes() ->> 'tienda_por_fila')::int, 3), 0)) z) x $$;
create function pg_temp.vitrina_s(p_s text) returns text language sql stable as $$
  select string_agg(fila || slot || '=' || ref || '@' || precio, ' ' order by fila, slot) from (
    (select 'ingredientes'::text as fila, 1 as slot, i.id as ref, i.precio from public.drp_items i
     where i.tipo = 'ingrediente' and i.activo and i.rareza = 'comun' order by md5(p_s || ':ing1:' || i.id) limit 1)
    union all
    (select 'ingredientes'::text, 2, i.id, i.precio from public.drp_items i
     where i.tipo = 'ingrediente' and i.activo and i.rareza = 'poco' order by md5(p_s || ':ing2:' || i.id) limit 1)
    union all
    (select 'ingredientes'::text, 3, i.id, i.precio from public.drp_items i
     where i.tipo = 'ingrediente' and i.activo
       and i.rareza = case when (('x' || substr(md5(p_s || '#3003'), 1, 7))::bit(28)::int % 100) < 20 then 'leg' else 'raro' end
     order by md5(p_s || ':ing3:' || i.id) limit 1)
    union all
    select 'packs'::text, (row_number() over (order by z.o))::int, z.id, z.precio from (
      select i.id, i.precio, md5(p_s || ':pack:' || i.id) as o from public.drp_items i
      where i.tipo = 'pack' and i.activo order by 3 limit greatest(coalesce((public.drp_ajustes() ->> 'tienda_por_fila')::int, 3), 0)) z) x $$;
create function pg_temp.vitrina(p_fecha date, p_emp bigint) returns text language sql stable as $$
  select string_agg(fila || slot || '=' || ref || '@' || precio, ' ' order by fila, slot) from public.drp_vitrina(p_fecha, p_emp) $$;
-- El sorteo de potenciadores de antes (com_sorteo hasta la Parte 4), con la semilla que se le dé
-- (Parte 9: el de botín sale por rareza: 5 % legendario, 20 % raro y si no común o poco común, el común el doble de seguido)
create function pg_temp.sorteo_s(p_s text) returns int[] language sql stable as $$
  with t as (select case when ('x' || substr(md5(p_s || '#botin'), 1, 7))::bit(28)::int % 100 < 5 then 'leg'
                         when ('x' || substr(md5(p_s || '#botin'), 1, 7))::bit(28)::int % 100 < 25 then 'raro' else 'comun' end as tier),
       k as (select k.id, k.nivel, k.rareza, public.com_de_botin(k.efecto) as botin, md5(p_s || ':objeto:' || k.id::text) o
             from public.com_catalogo k where k.nivel is not null and public.com_listo(k.efecto)),
       n as (select greatest(coalesce((public.com_reglas() ->> 'vitrina')::int, 3), 0) as v)
  select coalesce(array_agg(x.id order by x.p, x.o), '{}') from (
    (select k.id, k.o, 0 as p from k, t where k.botin and case when t.tier = 'comun' then k.rareza in ('comun', 'poco') else k.rareza = t.tier end
     order by -ln((('x' || substr(k.o, 1, 7))::bit(28)::int + 1)::numeric / 268435457) / case k.rareza when 'comun' then 2 else 1 end, k.o
     limit least((select v from n), 1))
    union all
    (select k.id, k.o, 1 as p from k where k.nivel = 0 and not k.botin order by k.o limit greatest((select v from n) - 2, 0))
    union all
    (select k.id, k.o, 2 as p from k where k.nivel >= 1 and not k.botin order by k.o limit case when (select v from n) >= 2 then 1 else 0 end)) x $$;
-- Su máquina en drp_estado, como la ve la tablet
create function pg_temp.estado_vitrina(p_e jsonb) returns text language sql immutable as $$
  select string_agg(f.key || (o ->> 'slot') || '=' || (o ->> 'ref') || '@' || (o ->> 'precio'), ' ' order by f.key, (o ->> 'slot')::int)
  from jsonb_each(p_e -> 'expendedora') f, jsonb_array_elements(f.value) o $$;

-- ---------------------------------------------------------------- c1 Sin cambios, la máquina de siempre
select prueba.ok((select bool_and(pg_temp.vitrina(:'hoy'::date + d, null) = pg_temp.vitrina_antes(:'hoy'::date + d)
                                  and pg_temp.vitrina(:'hoy'::date + d, :mei) = pg_temp.vitrina_s((:'hoy'::date + d)::text || ':m' || :mei || ':0')
                                  and pg_temp.vitrina(:'hoy'::date + d, :nami) = pg_temp.vitrina_s((:'hoy'::date + d)::text || ':m' || :nami || ':0')
                                  and (select string_agg(fila || slot || '=' || ref || '@' || precio, ' ' order by fila, slot)
                                       from public.drp_vitrina(:'hoy'::date + d)) = pg_temp.vitrina_antes(:'hoy'::date + d))
                  from generate_series(-10, 79) d)
  and (select count(*) from generate_series(-10, 79) d where pg_temp.vitrina(:'hoy'::date + d, :mei) <> pg_temp.vitrina(:'hoy'::date + d, :nami)) >= 80
  and (select count(*) from generate_series(-10, 79) d where
         (select rareza from public.drp_items where id = (select ref from public.drp_vitrina(:'hoy'::date + d, :mei) where fila = 'ingredientes' and slot = 3)) = 'leg')
      between 5 and 40,
  'c1: sin cambios, cada maid ve sus ingredientes y packs del día (de su semilla; 90 días, con y sin legendario), distintos a los de las demás; sin maid, los de la fecha como antes');
select prueba.ok((select bool_and(public.com_sorteo(:mei, :'hoy'::date + d, 0) = pg_temp.sorteo_s((:'hoy'::date + d)::text || ':m' || :mei || ':0')
                                  and public.com_sorteo(:nami, :'hoy'::date + d, 3) = pg_temp.sorteo_s((:'hoy'::date + d)::text || ':m' || :nami || ':0')
                                  and public.com_sorteo(null, :'hoy'::date + d, 0) = pg_temp.sorteo_s((:'hoy'::date + d)::text))
                  from generate_series(-10, 79) d)
  and (select count(*) from generate_series(-10, 79) d where public.com_sorteo(:mei, :'hoy'::date + d, 0) <> public.com_sorteo(:nami, :'hoy'::date + d, 0)) >= 60,
  'c1: y los 3 potenciadores del día también salen de su semilla: distintos para cada una');
select prueba.ok(public.drp_cambio_n(:mei, :'hoy') = 0 and public.drp_semilla(:mei, :'hoy') = :'hoy'::date::text || ':m' || :mei || ':0'
  and public.drp_semilla(null, :'hoy') = :'hoy'::date::text and public.drp_precio_cambio() = 5
  and (select (e -> 'cambio' ->> 'precio')::int = 5 and (e -> 'cambio' ->> 'vuelta')::int = 0 and pg_temp.estado_vitrina(e) = pg_temp.vitrina(:'hoy', :mei)
       from (select public.drp_estado(:mei, '9501') e) z),
  'c1: la tablet recibe lo que cuesta cambiar (5), que todavía no la cambió y su máquina');

-- ---------------------------------------------------------------- c2 Cambiar
select public.mis_saldo(:mei) as s0, pg_temp.vitrina(:'hoy', :mei) as v0, public.com_sorteo(:mei, :'hoy', 0) as p0 \gset
select public.drp_cambiar_maquina(:mei, '9501') as r1 \gset
select prueba.ok((:'r1'::jsonb ->> 'vuelta')::int = 1 and (:'r1'::jsonb ->> 'pagado')::int = 5 and (:'r1'::jsonb ->> 'puntos')::int = :s0 - 5
  and public.mis_saldo(:mei) = :s0 - 5
  and (select count(*) = 1 and bool_and(vuelta = 1 and puntos = 5 and fecha = :'hoy') from public.drp_cambios where employee_id = :mei)
  and (select count(*) = 1 from public.mis_puntos p join public.drp_cambios c on c.id = p.ref_id
       where p.employee_id = :mei and p.motivo = 'drop_cambio' and p.delta = -5),
  'c2: cambiar la máquina cuesta 5 tokens y queda anotada la vuelta 1');
select prueba.ok(public.drp_semilla(:mei, :'hoy') = :'hoy'::date::text || ':m' || :mei || ':1'
  and pg_temp.vitrina(:'hoy', :mei) = pg_temp.vitrina_s(:'hoy'::date::text || ':m' || :mei || ':1')
  and public.com_sorteo(:mei, :'hoy', 0) = pg_temp.sorteo_s(:'hoy'::date::text || ':m' || :mei || ':1')
  and pg_temp.estado_vitrina(public.drp_estado(:mei, '9501')) = pg_temp.vitrina(:'hoy', :mei)
  and (public.drp_estado(:mei, '9501') -> 'cambio' ->> 'vuelta')::int = 1,
  'c2: su máquina sale de la semilla con su id y la vuelta (ingredientes, packs y potenciadores), y es la que ve la tablet');
select prueba.ok(pg_temp.vitrina(:'hoy', :nami) = pg_temp.vitrina_s(:'hoy'::date::text || ':m' || :nami || ':0') and pg_temp.vitrina(:'hoy', null) = pg_temp.vitrina_antes(:'hoy')
  and public.com_sorteo(:nami, :'hoy', 0) = pg_temp.sorteo_s(:'hoy'::date::text || ':m' || :nami || ':0')
  and pg_temp.estado_vitrina(public.drp_estado(:nami, '9502')) = pg_temp.vitrina(:'hoy', :nami),
  'c2: las demás siguen con su máquina del día');
-- Cambia de verdad: en 4 vueltas salen al menos 3 máquinas distintas (y otros potenciadores)
select public.drp_cambiar_maquina(:mei, '9501') \g /dev/null
select pg_temp.vitrina(:'hoy', :mei) as v2, public.com_sorteo(:mei, :'hoy', 0) as p2 \gset
select public.drp_cambiar_maquina(:mei, '9501') \g /dev/null
select pg_temp.vitrina(:'hoy', :mei) as v3, public.com_sorteo(:mei, :'hoy', 0) as p3 \gset
select prueba.ok((select count(distinct v) >= 3 from unnest(array[:'v0', pg_temp.vitrina_s(:'hoy'::date::text || ':m' || :mei || ':1'), :'v2', :'v3']) v)
  and (select count(distinct p) >= 2 from unnest(array[:'p0', pg_temp.sorteo_s(:'hoy'::date::text || ':m' || :mei || ':1')::text, :'p2', :'p3']) p)
  and public.mis_saldo(:mei) = :s0 - 15 and public.drp_cambio_n(:mei, :'hoy') = 3,
  'c2: cada vuelta trae otra máquina; 3 cambios, 15 tokens');

-- ---------------------------------------------------------------- c3 Lo nuevo se compra aparte
select (select ref from public.drp_vitrina(:'hoy', :nami) where fila = 'ingredientes' and slot = 1) as n0ref,
       (select precio from public.drp_vitrina(:'hoy', :nami) where fila = 'ingredientes' and slot = 1) as n0pre,
       public.mis_saldo(:nami) as ns0 \gset
select public.drp_comprar(:nami, '9502', 'ingredientes', 1) \g /dev/null
select prueba.falla(format('select public.drp_comprar(%s, %L, %L, 1)', :nami, '9502', 'ingredientes'), 'Ya la compraste hoy', 'c3: en la misma vuelta, la misma oferta no se compra dos veces');
select public.drp_cambiar_maquina(:nami, '9502') \g /dev/null
select (select ref from public.drp_vitrina(:'hoy', :nami) where fila = 'ingredientes' and slot = 1) as n1ref,
       (select precio from public.drp_vitrina(:'hoy', :nami) where fila = 'ingredientes' and slot = 1) as n1pre \gset
select prueba.ok((select not (o ->> 'comprado')::boolean and o ->> 'ref' = :'n1ref'
                  from jsonb_array_elements(public.drp_estado(:nami, '9502') -> 'expendedora' -> 'ingredientes') o where (o ->> 'slot')::int = 1),
  'c3: después de cambiar, la oferta nueva del mismo lugar se puede comprar');
select public.drp_comprar(:nami, '9502', 'ingredientes', 1) as nc1 \gset
select prueba.ok((:'nc1'::jsonb -> 'carta' ->> 'item') = :'n1ref'
  and public.mis_saldo(:nami) = :ns0 - :n0pre - 5 - :n1pre
  and (select array_agg(ref || ':' || cambio order by cambio) from public.drp_compras where employee_id = :nami and fecha = :'hoy' and fila = 'ingredientes' and slot = 1)
      = array[:'n0ref' || ':0', :'n1ref' || ':1']
  and (select (o ->> 'comprado')::boolean from jsonb_array_elements(public.drp_estado(:nami, '9502') -> 'expendedora' -> 'ingredientes') o where (o ->> 'slot')::int = 1),
  'c3: la compra queda anotada con su vuelta (la de antes sigue comprada en la vuelta 0) y se cobra su precio');
select prueba.falla(format('select public.drp_comprar(%s, %L, %L, 1)', :nami, '9502', 'ingredientes'), 'Ya la compraste hoy', 'c3: y en la vuelta nueva también es una vez');
-- Un pack de la vuelta nueva también
select (select ref from public.drp_vitrina(:'hoy', :nami) where fila = 'packs' and slot = 2) as npk \gset
select prueba.ok((public.drp_comprar(:nami, '9502', 'packs', 2) -> 'carta' ->> 'item') = :'npk', 'c3: los packs de su máquina nueva se compran igual');

-- ---------------------------------------------------------------- c4 Los potenciadores de su máquina
-- Cambia hasta que salga uno nuevo que se compra sin elegir nada y uno del día que ya no le sale (casi siempre a la primera)
create function pg_temp.cambiar_hasta(p_emp bigint, p_pin text, p_s0 int[]) returns int language plpgsql as $$
declare i int := 0; s int[];
begin
  loop
    s := public.com_sorteo(p_emp, public.mis_hoy(), 0);
    exit when i >= 12 or (exists (select 1 from unnest(s) x join public.com_catalogo k on k.id = x
                                  where k.nivel = 0 and not public.com_de_botin(k.efecto) and not (x = any (p_s0))
                                    and k.efecto not in ('regalo', 'duelo', 'insignia', 'cambio', 'bandera'))
                          and exists (select 1 from unnest(p_s0) y where not (y = any (s))));
    perform public.drp_cambiar_maquina(p_emp, p_pin); i := i + 1;
  end loop;
  return i;
end $$;
select public.com_sorteo(:luz, :'hoy', 0) as l0 \gset
insert into public.mis_puntos (employee_id, delta, motivo) values (:luz, 300, 'prueba');
select pg_temp.cambiar_hasta(:luz, '9503', :'l0') as vueltas_luz \gset
select (select x from unnest(public.com_sorteo(:luz, :'hoy', 0)) x join public.com_catalogo k on k.id = x
        where k.nivel = 0 and not public.com_de_botin(k.efecto) and not (x = any (:'l0'::int[]))
          and k.efecto not in ('regalo', 'duelo', 'insignia', 'cambio', 'bandera') limit 1) as nuevo,
       (select y from unnest(:'l0'::int[]) y where not (y = any (public.com_sorteo(:luz, :'hoy', 0))) limit 1) as viejo \gset
select prueba.ok(:vueltas_luz between 1 and 12 and :'nuevo' <> '' and :'viejo' <> ''
  and (select bool_and(public.com_bloqueo(:luz, :'hoy', x, 0) is distinct from 'sorteo') from unnest(public.com_sorteo(:luz, :'hoy', 0)) x)
  and (select bool_and(public.com_bloqueo(:luz, :'hoy', y, 0) = 'sorteo') from unnest(:'l0'::int[]) y where not (y = any (public.com_sorteo(:luz, :'hoy', 0)))),
  'c4: los potenciadores de su máquina nueva se pueden comprar; los del día que ya no le salen quedan fuera («sorteo»)');
select prueba.ok((public.com_comprar(:luz, '9503', :nuevo) ->> 'id') is not null or exists (select 1 from public.com_compras where employee_id = :luz and comodin_id = :nuevo),
  'c4: compra uno de los nuevos');
select prueba.falla(format('select public.com_comprar(%s, %L, %s)', :luz, '9503', :viejo), 'Ese potenciador no te salió hoy', 'c4: el de la máquina del día que ya no le sale no se compra');
select prueba.ok(public.com_sorteo(:nami, :'hoy', 0) = pg_temp.sorteo_s(:'hoy'::date::text || ':m' || :nami || ':1')
  and public.com_sorteo(:mei, :'hoy', 0) = pg_temp.sorteo_s(:'hoy'::date::text || ':m' || :mei || ':3'),
  'c4: cada una con la suya');

-- ---------------------------------------------------------------- c5 Al día siguiente
select prueba.ok(public.drp_cambio_n(:mei, :'hoy'::date + 1) = 0
  and pg_temp.vitrina(:'hoy'::date + 1, :mei) = pg_temp.vitrina_s((:'hoy'::date + 1)::text || ':m' || :mei || ':0')
  and pg_temp.vitrina(:'hoy'::date + 1, :luz) = pg_temp.vitrina_s((:'hoy'::date + 1)::text || ':m' || :luz || ':0')
  and public.com_sorteo(:mei, :'hoy'::date + 1, 0) = pg_temp.sorteo_s((:'hoy'::date + 1)::text || ':m' || :mei || ':0')
  and public.com_sorteo(:luz, :'hoy'::date + 1, 0) = pg_temp.sorteo_s((:'hoy'::date + 1)::text || ':m' || :luz || ':0'),
  'c5: al empezar el día siguiente cada una vuelve a su máquina del día (vuelta 0)');

-- ---------------------------------------------------------------- c6 Las reglas
set role authenticated;
select prueba.falla(format('select public.drp_cambiar_maquina(%s, %L)', :mei, '0000'), 'PIN', 'c6: con un PIN equivocado no se cambia');
reset role;
create temp table luz_antes as select public.drp_cambio_n(:luz, :'hoy') as n, public.mis_saldo(:luz) as s;
update public.mis_puntos set delta = delta - public.mis_saldo(:luz) + 3 where id = (select max(id) from public.mis_puntos where employee_id = :luz and motivo = 'prueba');
set role authenticated;
select prueba.falla(format('select public.drp_cambiar_maquina(%s, %L)', :luz, '9503'), 'Te faltan 2 tokens para cambiar la máquina', 'c6: sin los 5 tokens no se cambia (y dice cuántos faltan)');
reset role;
select prueba.ok(public.drp_cambio_n(:luz, :'hoy') = (select n from luz_antes) and public.mis_saldo(:luz) = 3,
  'c6: y no se cobra ni se anota nada');
-- con una mesa propia abierta también se cambia (Edgar, 13/12); este es el 1.º de los 6 cambios de «sin límite», abajo
insert into public.pos_orders (kind, label, status, opened_by) values ('mesa', 'Cambio abierta', 'abierta', :mei) returning id as oab \gset
select public.mis_saldo(:mei) as s6 \gset
set role authenticated;
select public.drp_cambiar_maquina(:mei, '9501') ->> 'vuelta' as v_mesa \gset
reset role;
select prueba.ok(:v_mesa = 4, 'c6: con una mesa propia abierta también se cambia la máquina');
update public.pos_orders set status = 'anulada' where id = :oab;
update public.pos_kv set value = value || '{"activo": false}'::jsonb where key = 'drops';
set role authenticated;
select prueba.falla(format('select public.drp_cambiar_maquina(%s, %L)', :mei, '9501'), 'apagados', 'c6: con los drops apagados no se cambia');
reset role;
update public.pos_kv set value = value - 'activo' where key = 'drops';
-- Sin límite: 6 cambios más (el de la mesa abierta y 5), siempre 5 tokens
select public.drp_cambiar_maquina(:mei, '9501') from generate_series(1, 5) \g /dev/null
select prueba.ok(public.drp_cambio_n(:mei, :'hoy') = 9 and public.mis_saldo(:mei) = :s6 - 30
  and (select count(*) = 9 and sum(puntos) = 45 from public.drp_cambios where employee_id = :mei and fecha = :'hoy'),
  'c6: no tiene límite por día: 9 cambios, 45 tokens');
-- El precio sale de los ajustes de los drops («cambio»; 5 si no es un número de 1 a 500)
update public.pos_kv set value = value || '{"cambio": 7}'::jsonb where key = 'drops';
select public.mis_saldo(:mei) as s7 \gset
select public.drp_cambiar_maquina(:mei, '9501') as r7 \gset
select prueba.ok(public.drp_precio_cambio() = 7 and (public.drp_estado(:mei, '9501') -> 'cambio' ->> 'precio')::int = 7
  and (:'r7'::jsonb ->> 'pagado')::int = 7 and public.mis_saldo(:mei) = :s7 - 7,
  'c6: el precio sale de los ajustes («cambio»)');
update public.pos_kv set value = value || '{"cambio": "abc"}'::jsonb where key = 'drops';
select prueba.ok(public.drp_precio_cambio() = 5, 'c6: con un precio que no es número, 5');
update public.pos_kv set value = value || '{"cambio": 0}'::jsonb where key = 'drops';
select prueba.ok(public.drp_precio_cambio() = 5, 'c6: gratis no: con 0, 5');
update public.pos_kv set value = value - 'cambio' where key = 'drops';

-- ---------------------------------------------------------------- c7 Gestión y permisos
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false) \gset x_
select public.gestion_drops() as gd \gset
select prueba.ok((select (m ->> 'cambios')::int = 10 and (m ->> 'gastado')::int = 45 + 7
                  from jsonb_array_elements(:'gd'::jsonb -> 'maids') m where (m ->> 'id')::bigint = :mei)
  and (select (m ->> 'cambios')::int = 1 and (m ->> 'gastado')::int = :n0pre + 5 + :n1pre
             + (select puntos from public.drp_compras where employee_id = :nami and fila = 'packs')
       from jsonb_array_elements(:'gd'::jsonb -> 'maids') m where (m ->> 'id')::bigint = :nami),
  'c7: Gestión suma lo gastado en cambios a lo gastado en la máquina y dice cuántas veces la cambió cada una');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
select prueba.ok(not has_function_privilege('anon', 'public.drp_cambiar_maquina(bigint,text)', 'execute')
  and has_function_privilege('authenticated', 'public.drp_cambiar_maquina(bigint,text)', 'execute')
  and not has_function_privilege('authenticated', 'public.drp_semilla(bigint,date)', 'execute')
  and not has_function_privilege('authenticated', 'public.drp_cambio_n(bigint,date)', 'execute')
  and not has_function_privilege('authenticated', 'public.drp_precio_cambio()', 'execute')
  and not has_function_privilege('authenticated', 'public.drp_vitrina(date,bigint)', 'execute')
  and not has_function_privilege('anon', 'public.drp_vitrina(date)', 'execute')
  and not has_table_privilege('authenticated', 'public.drp_cambios', 'select')
  and not has_table_privilege('anon', 'public.drp_cambios', 'insert'),
  'c7: las tablets cambian la máquina con su PIN; la semilla, las vueltas y la tabla de cambios no se tocan desde afuera');

rollback;
\echo TODAS LAS PRUEBAS DE CAMBIAR LA MÁQUINA PASARON
