-- Los Tops de ventas en un solo recorrido (colapso del 16/12): pos_ranking cuenta a todas con mis_items_rango_todos y
-- mis_items_rango es esa misma lista filtrada por persona. Tienen que dar exactamente lo mismo que la regla de antes (una
-- vuelta por persona): se arma un día con todos los casos de la regla y se compara contra una copia de las funciones de
-- antes. Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;

insert into public.employees (name, job_title) values
  ('Rin Rango', 'Maid · Rin'), ('Sora Rango', 'Maid · Sora'), ('Kai Rango', 'Maid · Kai'), ('Lia Rango', 'Maid · Lia'), ('Ex Rango', 'Maid · Ex');
select (select id from public.employees where name = 'Rin Rango') rin, (select id from public.employees where name = 'Sora Rango') sora,
       (select id from public.employees where name = 'Kai Rango') kai, (select id from public.employees where name = 'Lia Rango') lia,
       (select id from public.employees where name = 'Ex Rango') ex, public.mis_hoy() hoy,
       (select id from public.pos_tables order by area, number limit 1) mesa1 \gset
insert into public.categories (name) select 'Tienda' where not exists (select 1 from public.categories where name = 'Tienda');
insert into public.dishes (name, price, category_id) values ('Llavero Rango', 4, (select id from public.categories where name = 'Tienda' order by id limit 1));

-- Horas fijas en Venezuela (la prueba no depende de la hora a la que corre)
create function pg_temp.a_las(p_dia date, p_hora int, p_min int default 0) returns timestamptz language sql immutable as $$
  select (p_dia + make_time(p_hora, p_min, 0)) at time zone 'America/Caracas' $$;
-- Un pedido de p_emp con sus platos (Ref 5 cada uno, o el precio del plato si es de la Tienda)
create function pg_temp.pedido(p_emp bigint, p_cuando timestamptz, p_platos text[], p_kind text default 'mesa', p_mesa bigint default null,
                               p_estado text default 'cobrada', p_canal text default null, p_desc numeric default 0) returns bigint
language plpgsql as $$
declare oid bigint; d text;
begin
  insert into public.pos_orders (kind, table_id, label, status, opened_by, opened_at, closed_by, closed_at, discount)
  values (p_kind, p_mesa, 'Cliente Rango', p_estado, p_emp, p_cuando - interval '25 minutes', p_emp,
          case when p_estado = 'cobrada' then p_cuando end, p_desc) returning id into oid;
  if p_canal is not null then update public.pos_orders set channel = p_canal where id = oid; end if;
  foreach d in array p_platos loop
    insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status, created_by, created_at, sent_at)
    select oid, x.id, x.name, 1, case when x.name = 'Llavero Rango' then 4 else 5 end, 'enviado', p_emp,
           p_cuando - interval '24 minutes', p_cuando - interval '22 minutes'
    from public.dishes x where x.name = d;
  end loop;
  return oid;
end $$;
-- Un plato que otra persona anota en un pedido ajeno
create function pg_temp.anotar(p_order bigint, p_emp bigint, p_plato text, p_precio numeric default 5, p_estado text default 'enviado')
returns void language sql as $$
  insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status, created_by, created_at, sent_at)
  select p_order, x.id, x.name, 1, p_precio, p_estado, p_emp, now(), now() from public.dishes x where x.name = p_plato $$;

-- Hoy:
-- · Rin abre una mesa (Teuchi + Té Verde = 10). Sora anota ahí un Taiyaki (5: cuenta para Rin, la mesa es suya) y un
--   Llavero de la Tienda (4: cuenta para Sora, que lo anotó). Rin anota un plato anulado y un premio de Ref 0 (no cuentan).
select pg_temp.pedido(:rin, pg_temp.a_las(:'hoy', 13), array['Teuchi', 'Té Verde'], 'mesa', :mesa1) as o1 \gset
select pg_temp.anotar(:o1, :sora, 'Taiyaki');
select pg_temp.anotar(:o1, :sora, 'Llavero Rango', 4);
select pg_temp.anotar(:o1, :rin, 'Teuchi', 5, 'anulado');
select pg_temp.anotar(:o1, :rin, 'Dorayaki', 0);
-- · Kai: 3 Dorayaki (15) con Ref 3 de descuento (cada uno cuenta 4) y una cortesía (el descuento cubre todo: no cuenta)
select pg_temp.pedido(:kai, pg_temp.a_las(:'hoy', 15), array['Dorayaki', 'Dorayaki', 'Dorayaki'], 'llevar', null, 'cobrada', null, 3);
select pg_temp.pedido(:kai, pg_temp.a_las(:'hoy', 16), array['Teuchi'], 'llevar', null, 'cobrada', null, 10);
-- · Kai cobra a las 00:20 de mañana (es del turno de hoy) y Rin cobró a las 05:50 de hoy (es del turno de ayer)
select pg_temp.pedido(:kai, pg_temp.a_las(:'hoy'::date + 1, 0, 20), array['Teuchi']);
select pg_temp.pedido(:rin, pg_temp.a_las(:'hoy', 5, 50), array['Té Verde']);
-- · No cuentan: Yummy, lo pagado «a cuenta» (consumo del personal) y un pedido abierto
select pg_temp.pedido(:rin, pg_temp.a_las(:'hoy', 17), array['Teuchi'], 'delivery', null, 'cobrada', 'yummy');
select pg_temp.pedido(:sora, pg_temp.a_las(:'hoy', 18), array['Teuchi']) as o_cuenta \gset
insert into public.pos_payments (order_id, method, currency, amount, amount_ref, tab_employee_id) values (:o_cuenta, 'cuenta', 'REF', 5, 5, :sora);
select pg_temp.pedido(:rin, pg_temp.a_las(:'hoy', 19), array['Teuchi'], 'mesa', null, 'abierta');
-- · Lia vende un Llavero suelto (4): empata con Sora en ventas y platos (va primero la de menor id: Sora)
select pg_temp.pedido(:lia, pg_temp.a_las(:'hoy', 20), array['Llavero Rango']);
-- · Ex vendió hoy pero ya no trabaja: está en sus ventas, no en los Tops
select pg_temp.pedido(:ex, pg_temp.a_las(:'hoy', 12), array['Teuchi', 'Teuchi']);
update public.employees set active = false where id = :ex;
-- Ayer y hace 20 días
select pg_temp.pedido(:sora, pg_temp.a_las(:'hoy'::date - 1, 14), array['Teuchi', 'Taiyaki']);
select pg_temp.pedido(:rin, pg_temp.a_las(:'hoy'::date - 20, 12), array['Teuchi', 'Teuchi', 'Teuchi']);

-- Las funciones de antes, copiadas tal cual (una vuelta por persona)
create function pg_temp.viejo_items(p_emp bigint, p_desde date, p_hasta date)
returns table (order_id bigint, qty numeric, monto numeric, dish_id bigint, nombre text, variant text, promo text,
               es_extra boolean, cat text, kind text, abierta timestamptz, cerrada timestamptz, enviada timestamptz,
               fecha date, mesa text, numero int)
language sql stable security definer set search_path = public as $$
  select i.order_id, i.qty, case when dc.disc > 0 then round(i.qty * i.unit_price * (1 - dc.disc / dc.sub), 2) else i.qty * i.unit_price end,
         i.dish_id, coalesce(d.name, i.name), coalesce(i.variant, ''), coalesce(i.promo, ''),
         coalesce(c.es_extra, false) or i.extra_de is not null, coalesce(c.name, ''), o.kind, o.opened_at, o.closed_at, i.sent_at,
         public.pos_dia_turno(o.closed_at),
         case when o.kind = 'delivery' then 'Delivery' when o.kind = 'llevar' then 'Para llevar'
              when t.id is not null then t.area || ' ' || t.number else 'Mesa' end,
         o.day_number
  from public.pos_orders o
  join public.pos_items i on i.order_id = o.id
  -- El descuento del pedido (como en pos_totals: nunca más que el subtotal) y el subtotal, solo si hay descuento
  cross join lateral (select case when o.discount > 0 then least(o.discount, s.sub) else 0 end as disc, s.sub
                      from (select case when o.discount > 0
                                        then (select coalesce(sum(x.qty * x.unit_price), 0) from public.pos_items x where x.order_id = o.id and x.status <> 'anulado')
                                        else 1 end as sub) s) dc
  left join public.pos_tables t on t.id = o.table_id
  left join public.dishes d on d.id = i.dish_id
  left join public.categories c on c.id = d.category_id
  where o.status = 'cobrada'
    and o.closed_at >= public.mis_turno_ini(p_desde) and o.closed_at < public.mis_turno_ini(p_hasta + 1)
    and (case when c.name = 'Tienda' then i.created_by else o.opened_by end) = p_emp and i.status <> 'anulado' and i.unit_price > 0
    and coalesce(o.channel, 'propio') <> 'yummy'
    and not exists (select 1 from public.pos_payments p where p.order_id = o.id and p.method in ('cuenta', 'yummy'))
    and dc.sub > dc.disc   -- cortesía: el descuento cubre todo el pedido
$$;

create function pg_temp.viejo_ranking(p_from date, p_to date) returns jsonb
language plpgsql stable as $$
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', public.pos_emp_name(x.id), 'sales', x.sales, 'items', x.items, 'orders', x.orders)
                          order by x.sales desc, x.items desc), '[]'::jsonb)
          from (select e.id, round(sum(m.monto), 2) sales, sum(m.qty) items, count(distinct m.order_id) orders
                from public.employees e cross join lateral pg_temp.viejo_items(e.id, p_from, p_to) m
                where e.active
                group by e.id) x);
end $$;
-- El mismo ranking, ordenado también por id (para comparar sin depender de cómo la de antes ordenaba los empates)
create function pg_temp.ordenado(r jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(v order by (v ->> 'sales')::numeric desc, (v ->> 'items')::numeric desc, (v ->> 'id')::bigint), '[]'::jsonb)
  from jsonb_array_elements(r) v $$;
create temp table rangos as
  select * from (values (:'hoy'::date, :'hoy'::date), (:'hoy'::date - 1, :'hoy'::date - 1), (:'hoy'::date - 1, :'hoy'::date),
                        (:'hoy'::date - 6, :'hoy'::date), (:'hoy'::date - 30, :'hoy'::date), (:'hoy'::date - 20, :'hoy'::date - 20),
                        (date_trunc('week', :'hoy'::date)::date, :'hoy'::date), (date_trunc('month', :'hoy'::date)::date, :'hoy'::date)) r(a, b);

-- 1) Por persona: las mismas filas que antes (todas las personas de la base, en cada rango)
select prueba.ok((select count(*) from rangos r cross join public.employees e
                  where (select coalesce(array_agg(x::text order by x::text), '{}') from public.mis_items_rango(e.id, r.a, r.b) x)
                        is distinct from
                        (select coalesce(array_agg(x::text order by x::text), '{}') from pg_temp.viejo_items(e.id, r.a, r.b) x)) = 0
                 and (select count(*) from rangos r cross join public.employees e cross join lateral public.mis_items_rango(e.id, r.a, r.b) x) >= 20,
  'mis_items_rango da las mismas filas que la regla de antes para cada persona y cada rango (con más de 20 filas comparadas)');
-- 2) Los Tops: el mismo ranking que antes en cada rango
select prueba.ok((select count(*) from rangos r
                  where pg_temp.ordenado(public.pos_ranking(r.a, r.b)) is distinct from pg_temp.ordenado(pg_temp.viejo_ranking(r.a, r.b))) = 0,
  'pos_ranking da lo mismo que el ranking de antes en cada rango (día, ayer, semana, mes, 30 días)');
-- 3) Y los casos de la regla salen como deben (hoy)
select public.pos_ranking(:'hoy', :'hoy') as top_hoy \gset
create function pg_temp.fila(r jsonb, p_id bigint) returns jsonb language sql immutable as $$
  select v from jsonb_array_elements(r) v where (v ->> 'id')::bigint = p_id $$;
select prueba.ok(pg_temp.fila(:'top_hoy', :rin) @> '{"sales": 15, "items": 3, "orders": 1}'::jsonb,
  'Rin: su mesa entera (Teuchi, Té Verde y el Taiyaki que anotó Sora) = Ref 15, sin el anulado, el premio, Yummy, lo abierto ni lo de las 05:50');
select prueba.ok(pg_temp.fila(:'top_hoy', :sora) @> '{"sales": 4, "items": 1, "orders": 1}'::jsonb,
  'Sora: solo el Llavero de la Tienda que anotó en la mesa de Rin (lo pagado a cuenta no cuenta)');
select prueba.ok(pg_temp.fila(:'top_hoy', :kai) @> '{"sales": 17, "items": 4, "orders": 2}'::jsonb,
  'Kai: 3 Dorayaki con el descuento repartido (12) + lo cobrado a las 00:20 de mañana (5), sin la cortesía');
select prueba.ok(pg_temp.fila(:'top_hoy', :ex) is null and exists (select 1 from public.mis_items_rango(:ex, :'hoy', :'hoy')),
  'quien ya no trabaja no sale en los Tops, pero sus ventas siguen en mis_items_rango');
select prueba.ok((select min(n) filter (where (v ->> 'id')::bigint = :sora) < min(n) filter (where (v ->> 'id')::bigint = :lia)
                  from jsonb_array_elements(:'top_hoy'::jsonb) with ordinality t(v, n)),
  'con ventas y platos iguales (Sora y Lia, Ref 4 y 1 plato) va primero la de menor id, siempre igual');
select prueba.ok(pg_temp.fila(public.pos_ranking(:'hoy'::date - 1, :'hoy'::date - 1), :rin) @> '{"sales": 5, "items": 1}'::jsonb,
  'lo que Rin cobró a las 05:50 cuenta en el turno de ayer');
-- 4) La lista de todas: cada plato con la persona a la que cuenta (el Llavero para Sora, el Taiyaki para Rin)
select prueba.ok((select emp from public.mis_items_rango_todos(:'hoy', :'hoy') where order_id = :o1 and nombre = 'Llavero Rango') = :sora
                 and (select emp from public.mis_items_rango_todos(:'hoy', :'hoy') where order_id = :o1 and nombre = 'Taiyaki') = :rin,
  'mis_items_rango_todos dice a quién cuenta cada plato: la Tienda a quien la anota, lo demás a quien abrió la mesa');
-- 5) Con persona (p_emp) da lo mismo que la lista de todas filtrada por esa persona, en cada rango
select prueba.ok((select count(*) from rangos r cross join public.employees e
                  where (select coalesce(array_agg(x::text order by x::text), '{}') from public.mis_items_rango_todos(r.a, r.b, e.id) x)
                        is distinct from
                        (select coalesce(array_agg(x::text order by x::text), '{}') from public.mis_items_rango_todos(r.a, r.b) x where x.emp = e.id)) = 0
                 and not exists (select 1 from public.mis_items_rango(null, :'hoy', :'hoy')),
  'mis_items_rango_todos con p_emp = la de todas filtrada por persona; mis_items_rango sin persona no da nada (como antes)');
-- 6) Es interna: la tablet no la puede llamar
select prueba.ok(not has_function_privilege('authenticated', 'public.mis_items_rango_todos(date, date, bigint)', 'execute')
                 and not has_function_privilege('anon', 'public.mis_items_rango_todos(date, date, bigint)', 'execute'),
  'mis_items_rango_todos no se puede llamar desde afuera (anon ni authenticated)');

rollback;
