-- Los Tops de ventas (día, semana y mes en la tablet, el líder del cierre y el resumen semanal) muestran solo al personal
-- activo: quien ya no trabaja en el local no sale aunque haya vendido en el mes (pedido del dueño, 28/11).
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
-- «hoy» es el día de turno, como los Tops (de madrugada, el de ayer: auditoría A6)
select public.pos_dia_turno(now()) as hoy \gset
insert into public.employees (name, job_title) values ('Baja Prueba', 'Maid') returning id as baja \gset
-- La mesa es de quien la abre (3/12): toda la mesa cuenta para ella
insert into public.pos_orders (label, status, closed_at, opened_by) values ('Top activos', 'cobrada', now(), :baja) returning id as o \gset
insert into public.pos_items (order_id, name, qty, unit_price, status, created_by) values (:o, 'Plato del Top', 1, 999, 'enviado', :baja);
select prueba.ok(exists (select 1 from jsonb_array_elements(public.pos_ranking(:'hoy', :'hoy')) r where (r ->> 'id')::bigint = :baja)
                 and (public.pos_ranking(:'hoy', :'hoy') -> 0 ->> 'id')::bigint = :baja,
  'mientras está activa, sale en el Top de ventas (aquí, primera del día)');
update public.employees set active = false where id = :baja;
select prueba.ok(not exists (select 1 from jsonb_array_elements(public.pos_ranking(:'hoy', :'hoy')) r where (r ->> 'id')::bigint = :baja)
                 and not exists (select 1 from jsonb_array_elements(public.pos_ranking(date_trunc('month', :'hoy'::date)::date, :'hoy')) r
                                 where (r ->> 'id')::bigint = :baja),
  'al quedar inactiva ya no sale en el Top del día ni en el del mes');
rollback;
