-- Arreglos de Shibu de la auditoría del 25/11 (aprobados por Edgar). Cada sección reproduce lo que encontró la auditoría
-- (auditoria/shibu/economia1.sql y economia2.sql, seguridad/r7) y comprueba el arreglo:
--   s1 descuentos y cortesías · s2 Top maid con el mes completo · s5 Control de consola · s7 Hora feliz y Foto de equipo ·
--   s8 blackjack con un «Pedir» repetido · s9 nombres de las cartas · i17 opiniones en pausa · e3 misiones de caja ·
--   e5 la vitrina prefiere los premios baratos por punto.
-- Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
-- Estas pruebas son del candado por nivel de estrellas (el de antes): sin drops. El desbloqueo de objetos cocinando recetas
-- (Edgar, 9/12) se prueba en 99-drops.sql
insert into public.pos_kv (key, value) values ('drops', '{"activo": false}'::jsonb)
on conflict (key) do update set value = public.pos_kv.value || '{"activo": false}'::jsonb;
select setseed(0.25);
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values
  ('Mei Arreglo', 'Maid', false, extensions.crypt('9101', extensions.gen_salt('bf'))),
  ('Nami Arreglo', 'Maid', false, extensions.crypt('9102', extensions.gen_salt('bf'))),
  ('Luz Arreglo', 'Cajera', true, extensions.crypt('9103', extensions.gen_salt('bf'))),
  ('Sol Arreglo', 'Maid', false, extensions.crypt('9104', extensions.gen_salt('bf')));
select (select id from public.employees where name = 'Mei Arreglo') mei, (select id from public.employees where name = 'Nami Arreglo') nami,
       (select id from public.employees where name = 'Luz Arreglo') luz, (select id from public.employees where name = 'Sol Arreglo') sol,
       public.mis_hoy() hoy \gset
-- Solo juegan las de esta prueba (el Top maid, «quién vendió más» y las compañeras no dependen de las otras pruebas)
update public.employees set juega_misiones = false where id not in (:mei, :nami, :luz, :sol);
insert into public.pos_sessions (opened_by) select :luz where not exists (select 1 from public.pos_sessions where status = 'abierta');
insert into public.mis_puntos (employee_id, delta, motivo) select e, 100, 'prueba' from unnest(array[:mei, :nami, :luz, :sol]::bigint[]) e;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_
insert into public.pos_kv (key, value) values ('misiones', '{}'::jsonb) on conflict (key) do nothing;
-- Las cartas sin sorteo ni topes (las reglas se prueban en 99-comodines.sql); la hora límite del reto, abierta (se prueba en 3)
update public.pos_kv set value = value || '{"comodines": {"vitrina": 0, "activos": 10, "semana": 20, "suman": true, "uno_semana": [], "duelo_hasta": 24}}'::jsonb
where key = 'misiones';
create function pg_temp.a_las(p_dia date, p_hora numeric) returns timestamptz language sql immutable as $$
  select (p_dia + make_interval(secs => p_hora * 3600)) at time zone 'America/Caracas' $$;
-- Un pedido cobrado: cada plato al precio que se diga, anotado por p_emp (cobra p_cobra; sale a cocina 22 min antes de cobrar)
create function pg_temp.pedido(p_emp bigint, p_cuando timestamptz, p_platos text[], p_precio numeric, p_desc numeric default 0,
  p_cobra bigint default null, p_kind text default 'mesa', p_cliente bigint default null) returns bigint
language plpgsql as $$
declare oid bigint; d text;
begin
  insert into public.pos_orders (kind, label, status, opened_by, opened_at, closed_by, closed_at, discount, customer_id)
  values (p_kind, 'Prueba', 'cobrada', p_emp, p_cuando - interval '25 minutes', coalesce(p_cobra, p_emp), p_cuando, p_desc, p_cliente) returning id into oid;
  foreach d in array p_platos loop
    insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status, created_by, created_at, sent_at)
    select oid, x.id, x.name, 1, p_precio, 'enviado', p_emp, p_cuando - interval '24 minutes', p_cuando - interval '22 minutes'
    from public.dishes x where x.name = d;
  end loop;
  return oid;
end $$;

-- ---------------------------------------------------------------- s1) Descuentos y cortesías (auditoría R1)
-- Las misiones de hoy de las meseras: vender Ref 35, una comanda de Ref 35 y 3 ramen (la extra no la cumple nadie)
delete from public.mis_dia where fecha = :'hoy';
insert into public.mis_dia (fecha, grupo, nivel, texto, tipo, params, puntos) values
  (:'hoy', 'meseras', 1, 'Vende $35 en el turno', 'ventas', '{"monto": 35}', 1),
  (:'hoy', 'meseras', 2, 'Cierra 1 comanda de $35 o más', 'comandas', '{"n": 1, "monto": 35}', 2),
  (:'hoy', 'meseras', 3, 'Vende 3 ramen', 'unidades', '{"n": 3, "cat": "Ramen"}', 3),
  (:'hoy', 'meseras', 0, 'Vende 5 Taiyakis', 'unidades', '{"n": 5, "nombres": ["Taiyaki"]}', 1);
-- Una cortesía: 3 ramen y una bebida de Ref 70 con el 100 % de descuento (queda en Ref 0)
select pg_temp.pedido(:mei, pg_temp.a_las(:'hoy', 12), array['Hokage', 'Hokage', 'Hokage'], 20, 70) as cortesia \gset
insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status, created_by, created_at, sent_at)
select :cortesia, id, name, 1, 10, 'enviado', :mei, pg_temp.a_las(:'hoy', 11.6), pg_temp.a_las(:'hoy', 11.63) from public.dishes where name = 'Té Verde';
select public.mis_revisar(:mei, :'hoy');
select prueba.ok(not exists (select 1 from public.mis_logros where employee_id = :mei and fecha = :'hoy')
  and public.mis_venta_dia(:mei, :'hoy') = 0 and not exists (select 1 from public.mis_items(:mei, :'hoy'))
  and (select coalesce(sum(delta), 0) from public.mis_puntos where employee_id = :mei and motivo = 'mision') = 0,
  's1: una cortesía (Ref 70 con el 100 % de descuento) no cuenta para las misiones: ni venta, ni comanda, ni sus 3 ramen');
-- Un pedido de Ref 40 (un ramen de 30 y una bebida de 10) con Ref 10 de descuento: cuenta lo cobrado, Ref 30
select pg_temp.pedido(:mei, pg_temp.a_las(:'hoy', 13), array['Hokage'], 30, 10) as parcial \gset
insert into public.pos_items (order_id, dish_id, name, qty, unit_price, status, created_by, created_at, sent_at)
select :parcial, id, name, 1, 10, 'enviado', :mei, pg_temp.a_las(:'hoy', 12.6), pg_temp.a_las(:'hoy', 12.63) from public.dishes where name = 'Té Verde';
select public.mis_revisar(:mei, :'hoy');
select prueba.ok(public.mis_venta_dia(:mei, :'hoy') = 30
  and (select array_agg(monto order by monto) from public.mis_items(:mei, :'hoy')) = array[7.50, 22.50]::numeric[]
  and (select monto from public.mis_comandas(:mei, :'hoy')) = 30
  and not exists (select 1 from public.mis_logros where employee_id = :mei and fecha = :'hoy'),
  's1: con descuento parcial, el descuento se reparte entre los platos (22,50 + 7,50 = Ref 30): no llega a Ref 35');
set role authenticated;
select public.mis_ventas(:mei, '9101') -> 'hoy' as mv \gset
reset role;
select prueba.ok((:'mv'::jsonb ->> 'monto')::numeric = 30 and (:'mv'::jsonb ->> 'comandas')::int = 1,
  's1: «Mis ventas» cuenta igual: hoy Ref 30 en 1 comanda (la cortesía no sale)');

-- ---------------------------------------------------------------- s2) Top maid con el mes contado completo (auditoría R3)
select (date_trunc('month', :'hoy'::date) - interval '1 month')::date as pm, (date_trunc('month', :'hoy'::date) - interval '1 day')::date as ult,
       date_trunc('month', :'hoy'::date)::date as d1 \gset
delete from public.pos_kv where key = 'top_maid';
delete from public.mis_top_premios;
delete from public.mis_pendientes;
-- El mes pasado: Nami lleva 10 puntos de misiones y Mei 9; el último día, Mei tiene una misión «al cierre» (Sé quien más
-- vende del día, 3 puntos) y vendió más que nadie
insert into public.mis_logros (employee_id, fecha, nivel, texto, puntos) values
  (:nami, :'pm', 1, 'x', 4), (:nami, :'pm'::date + 1, 2, 'x', 3), (:nami, :'pm'::date + 2, 3, 'x', 3),
  (:mei, :'pm', 1, 'x', 3), (:mei, :'pm'::date + 1, 2, 'x', 3), (:mei, :'pm'::date + 2, 3, 'x', 3);
delete from public.mis_dia where fecha = :'ult';
insert into public.mis_dia (fecha, grupo, nivel, texto, tipo, params, puntos)
values (:'ult', 'meseras', 3, 'Sé quien más vende del día', 'top_ventas', '{}', 3);
select pg_temp.pedido(:mei, pg_temp.a_las(:'ult', 20), array['Hokage', 'Hokage'], 25);
-- Son las 12:30 a. m. del día 1 y la caja del último día sigue abierta: la primera tablet pregunta por su estado
update public.pos_sessions set opened_at = pg_temp.a_las(:'ult', 11.5) where status = 'abierta';
select public.mis_top_revisar(:'d1');
select prueba.ok(not exists (select 1 from public.mis_top_premios) and not exists (select 1 from public.pos_kv where key = 'top_maid'),
  's2: con la caja del último día del mes todavía abierta, el premio del Top maid espera (antes se repartía ya)');
-- Se cierra la caja, pero el cierre no alcanzó a revisar a Mei ni a Nami (quedan pendientes, como cuando pasa su tope de tiempo)
set local session_replication_role = replica;
update public.pos_sessions set status = 'cerrada', closed_by = :luz, closed_at = pg_temp.a_las(:'d1', 0.5) where status = 'abierta';
set local session_replication_role = origin;
insert into public.mis_pendientes (employee_id, fecha) values (:mei, :'ult'), (:nami, :'ult');
select public.mis_top_revisar(:'d1');
select prueba.ok((select string_agg(nombre || ':' || puesto || ':' || puntos, ',' order by puesto) from public.mis_top_premios where mes = :'pm') = 'Mei:1:20,Nami:2:6'
  and exists (select 1 from public.mis_logros where employee_id = :mei and fecha = :'ult' and nivel = 3)
  and not exists (select 1 from public.mis_pendientes where fecha = :'ult')
  and (select (value ->> 'mes')::date from public.pos_kv where key = 'top_maid') = :'pm',
  's2: con la caja cerrada, primero revisa las misiones pendientes del último día (Mei pasa a 12) y después reparte: Mei +20 (Edgar, 14/12), Nami +6');
insert into public.pos_sessions (opened_by) values (:luz);   -- la caja de hoy, para lo que sigue

-- ---------------------------------------------------------------- s5) Control de consola (auditoría R2)
delete from public.mis_dia where fecha = :'hoy';
set role authenticated;
select public.mis_estado(:mei, '9101') as e5 \gset
reset role;
select prueba.ok((select (c ->> 'anota')::boolean = false from jsonb_array_elements(:'e5'::jsonb -> 'comodines' -> 'companeras') c where (c ->> 'id')::bigint = :luz)
  and (select (c ->> 'anota')::boolean from jsonb_array_elements(:'e5'::jsonb -> 'comodines' -> 'companeras') c where (c ->> 'id')::bigint = :nami),
  's5: la tablet sabe quién anota pedidos (Nami sí; Luz, la cajera, no)');
select prueba.falla(format('select public.com_comprar(%s, %L, 23, %L)', :mei, '9101', jsonb_build_object('para', :luz)),
  'que anote pedidos', 's5: no se reta a una cajera que solo cobra (antes se ganaba siempre: ella no vende)');
-- Mei vendió Ref 100 en la mañana; compra el reto contra Nami a la 1 p. m.; después Mei vende Ref 10 y Nami Ref 30
select pg_temp.pedido(:mei, pg_temp.a_las(:'hoy', 12), array['Hokage', 'Hokage', 'Hokage', 'Hokage'], 25);
select pg_temp.pedido(:nami, pg_temp.a_las(:'hoy', 12), array['Hokage'], 10);
set role authenticated;
select public.com_comprar(:mei, '9101', 23, jsonb_build_object('para', :nami)) as d1r \gset
reset role;
update public.com_compras set at = pg_temp.a_las(:'hoy', 13) where id = (:'d1r'::jsonb ->> 'id')::bigint;
select pg_temp.pedido(:mei, pg_temp.a_las(:'hoy', 15), array['Hokage'], 10);
select pg_temp.pedido(:nami, pg_temp.a_las(:'hoy', 16), array['Hokage', 'Hokage', 'Hokage'], 10);
select public.mis_saldo(:mei) as sd0 \gset
select public.com_resolver_duelos(:'hoy');
select prueba.ok((select datos ->> 'resultado' = 'perdio' and (datos ->> 'ventas')::numeric = 10 and (datos ->> 'ventas_rival')::numeric = 30
                  from public.com_compras where id = (:'d1r'::jsonb ->> 'id')::bigint)
  and public.mis_saldo(:mei) = :sd0
  and exists (select 1 from public.com_avisos where employee_id = :mei and texto = 'El reto contra Nami fue para ella esta vez'),
  's5: el reto cuenta solo lo vendido después de comprarlo (Mei 10 contra Nami 30): la venta de la mañana no lo gana');
-- Retar a quien ya se fue: Sol vendió en la mañana y no trabajó después del reto → se devuelven los puntos
select pg_temp.pedido(:sol, pg_temp.a_las(:'hoy', 12), array['Hokage'], 10);
set role authenticated;
select public.com_comprar(:mei, '9101', 23, jsonb_build_object('para', :sol)) as d2r \gset
reset role;
update public.com_compras set at = pg_temp.a_las(:'hoy', 13) where id = (:'d2r'::jsonb ->> 'id')::bigint;
select public.mis_saldo(:mei) as sd1 \gset
select public.com_resolver_duelos(:'hoy');
select prueba.ok((select datos ->> 'resultado' = 'no_trabajo' from public.com_compras where id = (:'d2r'::jsonb ->> 'id')::bigint)
  and public.mis_saldo(:mei) = :sd1 + 2
  and exists (select 1 from public.com_avisos where employee_id = :mei and icono = '🎮' and texto like 'Sol no trabajó después de tu reto%'),
  's5: si la retada no trabajó después del reto, no cuenta y le devuelven los 2 puntos');
-- La hora límite: con «duelo_hasta» en 0 ya es tarde a cualquier hora
update public.pos_kv set value = jsonb_set(value, '{comodines,duelo_hasta}', '0') where key = 'misiones';
select prueba.ok(public.com_bloqueo(:mei, :'hoy', 23, 0) = 'tarde' and public.com_bloqueo(:mei, :'hoy'::date + 1, 23, 0) is null
  and (select r ->> 'duelo_hasta' from public.com_reglas() r) = '0',
  's5: pasada su hora límite, el Control de consola no se vende hoy (la tablet lo ve con su porqué y la hora)');
select prueba.falla(format('select public.com_comprar(%s, %L, 23, %L)', :mei, '9101', jsonb_build_object('para', :nami)),
  'se compra hasta las 12 a. m.', 's5: comprarlo tarde da el porqué y la hora límite');
update public.pos_kv set value = value #- '{comodines,duelo_hasta}' where key = 'misiones';
select prueba.ok(public.com_duelo_hasta() = 18 and (public.com_reglas() ->> 'duelo_hasta')::int = 18,
  's5: sin ajuste, la hora límite es a las 6 p. m.');
update public.pos_kv set value = jsonb_set(value, '{comodines,duelo_hasta}', '"tarde"') where key = 'misiones';
select prueba.ok(public.com_duelo_hasta() = 18, 's5: una hora mal escrita en los ajustes no rompe la máquina (queda la de siempre)');
update public.pos_kv set value = jsonb_set(value, '{comodines,duelo_hasta}', '24') where key = 'misiones';
select set_config('request.jwt.claims', '{"role":"authenticated","email":"dueno@prueba.test","aal":"aal2"}', false) \gset x_
select prueba.falla($q$select public.gestion_misiones_ajustes('{"comodines": {"activos": 2, "semana": 3, "vitrina": 3, "duelo_hasta": 30}}')$q$,
  'hora límite del Control de consola', 's5: en Gestión la hora límite del reto va de 0 a 24');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false) \gset x_

-- ---------------------------------------------------------------- s7) Hora feliz y Foto de equipo (auditoría R5)
-- Sol compra el reloj a las 3:30 p. m.: la comanda de las 3:10 ya pasó; las de las 3:50 y las 4:20 sí cuentan
set role authenticated;
select public.com_comprar(:sol, '9104', 31) as hf \gset
reset role;
update public.com_compras set at = pg_temp.a_las(:'hoy', 15.5) where id = (:'hf'::jsonb ->> 'id')::bigint;
select pg_temp.pedido(:sol, pg_temp.a_las(:'hoy', 15 + 10 / 60.0), array['Hokage'], 30);
select pg_temp.pedido(:sol, pg_temp.a_las(:'hoy', 15 + 50 / 60.0), array['Hokage'], 30);
select pg_temp.pedido(:sol, pg_temp.a_las(:'hoy', 16 + 20 / 60.0), array['Hokage'], 30);
select public.mis_revisar(:sol, :'hoy');
select prueba.ok((select coalesce(sum(delta), 0) from public.mis_puntos where employee_id = :sol and motivo = 'hora_feliz:' || :'hoy') = 2,
  's7: la Hora feliz cuenta solo las comandas cerradas después de comprar el reloj (2, no la de las 3:10)');

-- ---------------------------------------------------------------- s8) Blackjack: un «Pedir» repetido tras perder la respuesta (R6)
set role authenticated;
select public.jgo_bj_empezar(:mei, '9101') as bj \gset
reset role;
select (:'bj'::jsonb ->> 'id')::bigint as bjid \gset
update public.jgo_partidas set estado = 'jugando', resultado = '{"jugador": ["2♠", "3♥"], "crupier": ["9♣", "7♦"]}',
  mazo = '["4♦", "5♣", "6♠", "2♥", "10♠", "10♥"]' where id = :bjid;
set role authenticated;
select public.jgo_bj_accion(:mei, '9101', :bjid, 'pedir', 2) as m1 \gset
select public.jgo_bj_accion(:mei, '9101', :bjid, 'pedir', 2) as m2 \gset
reset role;
select prueba.ok(:'m1'::jsonb -> 'jugador' = '["2♠", "3♥", "4♦"]'::jsonb and :'m2'::jsonb -> 'jugador' = '["2♠", "3♥", "4♦"]'::jsonb
  and :'m2'::jsonb ->> 'estado' = 'jugando' and (select jsonb_array_length(mazo) from public.jgo_partidas where id = :bjid) = 5,
  's8: si la tablet vuelve a pedir con la mano vieja (2 cartas), la base no reparte otra: le devuelve la mano como está (3 cartas)');
set role authenticated;
select public.jgo_bj_accion(:mei, '9101', :bjid, 'plantarse', 2) as m3 \gset
select public.jgo_bj_accion(:mei, '9101', :bjid, 'pedir', 3) as m4 \gset
select public.jgo_bj_accion(:mei, '9101', :bjid, 'pedir') as m5 \gset
reset role;
select prueba.ok(:'m3'::jsonb ->> 'estado' = 'jugando' and jsonb_array_length(:'m3'::jsonb -> 'jugador') = 3
  and :'m4'::jsonb -> 'jugador' = '["2♠", "3♥", "4♦", "5♣"]'::jsonb
  and jsonb_array_length(:'m5'::jsonb -> 'jugador') = 5 and (:'m5'::jsonb ->> 'total')::int = 20,
  's8: plantarse con la mano vieja tampoco cuenta; con la mano al día sí reparte, y las tablets de antes (sin contar) siguen igual');

-- ---------------------------------------------------------------- s9) Los nombres aprobados de las cartas
-- Una base con el catálogo viejo: al volver a aplicar misiones.sql toma el nombre, el texto y el ícono aprobados, y no
-- toca lo que cambia Gestión (nivel, puntos y días)
update public.com_catalogo set nombre = 'Carta bajo la manga', texto = 'Texto viejo', icono = '🃏', nivel = 3, puntos = 9, dias = 4 where id = 20;
update public.com_catalogo set nombre = 'Bandera del equipo', icono = '🚩' where id = 21;
set local client_min_messages = warning;   -- (sin los avisos de «ya existe» de volver a aplicar el archivo)
\ir ../misiones.sql
set local client_min_messages = notice;
select prueba.ok((select nombre = 'Espejito de bolsillo' and icono = '🪞' and texto = 'En tu próxima mano de blackjack ves la carta tapada del crupier'
                         and nivel = 3 and puntos = 9 and dias = 4 from public.com_catalogo where id = 20)
  and (select nombre = 'Foto de equipo' and icono = '📸' from public.com_catalogo where id = 21),
  's9: al volver a aplicar misiones.sql, las cartas toman su nombre, texto e ícono aprobados (nivel, puntos y días quedan como los puso Gestión)');
-- El Omamori de la suerte (la ficha dorada) dice su nombre al devolver el punto (una sola moneda, 6/12)
set role authenticated;
select public.com_comprar(:nami, '9102', 19);
select public.jgo_bj_empezar(:nami, '9102') as bj2 \gset
reset role;
select (:'bj2'::jsonb ->> 'id')::bigint as bj2id \gset
update public.jgo_partidas set estado = 'jugando', resultado = '{"jugador": ["10♠", "6♥"], "crupier": ["10♣", "8♦"]}', mazo = '["5♠"]' where id = :bj2id;
update public.com_compras set usado = false where employee_id = :nami and efecto = 'ficha_dorada';   -- (por si el reparto ya la gastó)
set role authenticated;
select public.jgo_bj_accion(:nami, '9102', :bj2id, 'plantarse', 2) as m6 \gset
reset role;
select prueba.ok(:'m6'::jsonb ->> 'estado' = 'perdio' and :'m6'::jsonb ->> 'mensaje' like '%El Omamori de la suerte te devolvió el token%',
  's9: al perder, el aviso dice «El Omamori de la suerte te devolvió el token» (no «la ficha dorada»)');

-- ---------------------------------------------------------------- i17) Las misiones de opiniones, en pausa (seguridad r7)
-- Ayer Mei tenía la misión de una opinión de 5 estrellas y la de que la nombren; escaneó el QR de su propio recibo y se calificó
-- (El día 1 del mes, «ayer» es el último día del mes de s2, que le dejó a Mei la misión «al cierre» cumplida: se borra para
-- que esta prueba no dependa de la fecha; el 01/01 el CI falló por eso)
delete from public.mis_dia where fecha = :'hoy'::date - 1;
delete from public.mis_logros where employee_id = :mei and fecha = :'hoy'::date - 1;
insert into public.mis_dia (fecha, grupo, nivel, catalogo_id, texto, tipo, params, puntos) values
  (:'hoy'::date - 1, 'meseras', 1, (select id from public.mis_catalogo where numero = 69), 'Consigue 1 opinión de 5 estrellas', 'opiniones', '{"n": 1, "estrellas": 5}', 1),
  (:'hoy'::date - 1, 'meseras', 3, (select id from public.mis_catalogo where numero = 72), 'Que un cliente te nombre en su opinión', 'nombrada', '{"n": 1}', 3),
  (:'hoy'::date - 1, 'meseras', 2, null, 'Vende 1 ramen', 'unidades', '{"n": 1, "cat": "Ramen"}', 2);
select pg_temp.pedido(:mei, pg_temp.a_las(:'hoy'::date - 1, 20), array['Hokage'], 25) as op1 \gset
insert into public.opiniones (order_id, token, rating, comment, answered_at) values (:op1, 'tok-arr-shibu-1', 5, 'Mei nos atendió increíble', pg_temp.a_las(:'hoy'::date - 1, 20.5));
select prueba.ok((public.mis_medir(:mei, :'hoy'::date - 1, 'opiniones', '{"n": 1, "estrellas": 5}') ->> 'actual')::int = 1,
  'i17: (la opinión que se puso ella misma está: antes le cumplía las misiones)');
select public.mis_revisar(:mei, :'hoy'::date - 1, true);
select prueba.ok((select array_agg(nivel order by nivel) from public.mis_logros where employee_id = :mei and fecha = :'hoy'::date - 1) = '{2}'
  and (select array_agg(slot order by slot) from public.com_misiones(:mei, :'hoy'::date - 1)) = '{2}',
  'i17: las misiones de opiniones ya sorteadas no salen en su lista ni dan puntos; la de ramen sí se cumple');
-- Un día en que la única fácil prendida es la de opiniones: el sorteo no la elige, ni las cartas la ofrecen
create temp table activas_antes as select id, activa from public.mis_catalogo;
update public.mis_catalogo set activa = (numero = 69) where nivel = 1 and not extra;
select public.mis_asignar_persona(:mei, '2031-05-06');
select prueba.ok(not exists (select 1 from public.mis_personal where employee_id = :mei and fecha = '2031-05-06' and (slot = 1 or public.mis_tipo_opinion(tipo)))
  and not exists (select 1 from public.com_candidatas(:mei, '2031-05-06', 1, 'prueba') x where public.mis_tipo_opinion(x.tipo))
  and not exists (select 1 from public.com_candidatas(:mei, '2031-05-06', 0, 'prueba') x where x.tipo in ('opiniones', 'nombrada', 'sin_quejas')),
  'i17: las de opiniones (y la de «ninguna opinión de 3 o menos») no salen en el sorteo del día ni con las cartas');
update public.mis_catalogo k set activa = a.activa from activas_antes a where a.id = k.id;

-- ---------------------------------------------------------------- e3) Misiones de caja que dependen de la cajera
select prueba.ok((select count(*) = 6 and bool_and(para = 'cajeras' and public.mis_tipo_medible(tipo))
                    and array_agg(numero order by numero) filter (where activa) = '{108,109,110,112}'
                    and array_agg(distinct nivel order by nivel) filter (where activa) = '{1,2,3}'
                  from public.mis_catalogo where numero between 108 and 113),
  'e3: las 6 misiones de caja son para las cajeras y se pueden medir; prendidas, las 4 que siguen (el 30/11 Edgar apagó la #111 y la #113), con los 3 niveles');
insert into public.customers (name, phone) values ('Cliente Arreglo', '04140009101') returning id as cli \gset
-- Luz cobra hoy: 3 cuentas buenas (una para llevar, una con los datos del cliente), un premio de la máquina, una cortesía,
-- un Yummy y un consumo del personal (estas 4 no cuentan)
select pg_temp.pedido(:mei, pg_temp.a_las(:'hoy', 17), array['Hokage'], 12, 0, :luz) as c1 \gset
select pg_temp.pedido(:mei, pg_temp.a_las(:'hoy', 17.2), array['Hokage'], 12, 0, :luz, 'llevar') as c2 \gset
select pg_temp.pedido(:nami, pg_temp.a_las(:'hoy', 17.4), array['Hokage'], 12, 0, :luz, 'mesa', :cli) as c3 \gset
select pg_temp.pedido(:mei, pg_temp.a_las(:'hoy', 17.6), array['Hokage'], 12, 0, :luz) as c4 \gset
update public.pos_orders set premio = true where id = :c4;
select pg_temp.pedido(:mei, pg_temp.a_las(:'hoy', 17.7), array['Hokage'], 12, 12, :luz) as c5 \gset
select pg_temp.pedido(:mei, pg_temp.a_las(:'hoy', 17.8), array['Hokage'], 12, 0, :luz) as c6 \gset
update public.pos_orders set channel = 'yummy' where id = :c6;
select pg_temp.pedido(:mei, pg_temp.a_las(:'hoy', 17.9), array['Hokage'], 12, 0, :luz) as c7 \gset
insert into public.pos_payments (order_id, method, currency, amount, amount_ref) values (:c7, 'cuenta', 'REF', 12, 12);
select prueba.ok((public.mis_medir(:luz, :'hoy', 'cobradas', '{"n": 12}') ->> 'actual')::int = 3
  and (public.mis_medir(:luz, :'hoy', 'cobradas', '{"n": 4, "kind": "llevar"}') ->> 'actual')::int = 1
  and (public.mis_medir(:luz, :'hoy', 'cobradas', '{"n": 15, "cliente": true}') ->> 'actual')::int = 1
  and not exists (select 1 from public.mis_cobradas(:nami, :'hoy') where order_id = :c3),
  'e3: cuentan las cuentas que ella cobró (sin premios, cortesías, Yummy ni consumo del personal; no las que solo anotó), las para llevar y las que llevan datos del cliente');
select prueba.ok((public.mis_medir(:luz, :'hoy', 'cobradas_datos', '{"pct": 90, "minimo": 3}') ->> 'actual')::int = 0
  and public.mis_tipo_cierre('cobradas_datos') and not public.mis_tipo_cierre('cobradas'),
  'e3: «datos del cliente en 9 de cada 10» se mide al cerrar la caja (1 de 3 no llega)');
update public.pos_orders set customer_id = :cli where id in (:c1, :c2);
select prueba.ok((public.mis_medir(:luz, :'hoy', 'cobradas_datos', '{"pct": 90, "minimo": 3}') ->> 'actual')::int = 1
  and (public.mis_medir(:luz, :'hoy', 'cobradas_datos', '{"pct": 90, "minimo": 4}') ->> 'actual')::int = 0,
  'e3: con los datos en las 3 cuentas se cumple; pide un mínimo de cuentas');
-- La cajera las cumple como las demás: sus puntos
delete from public.mis_dia where fecha = :'hoy' and grupo = 'cajeras';
insert into public.mis_dia (fecha, grupo, nivel, texto, tipo, params, puntos) values
  (:'hoy', 'cajeras', 1, 'Cobra 3 cuentas en el turno', 'cobradas', '{"n": 3}', 1),
  (:'hoy', 'cajeras', 3, 'Datos del cliente en 9 de cada 10 cuentas que cobres (mínimo 3)', 'cobradas_datos', '{"pct": 90, "minimo": 3}', 3);
select public.mis_revisar(:luz, :'hoy', false);
select prueba.ok((select array_agg(nivel order by nivel) from public.mis_logros where employee_id = :luz and fecha = :'hoy') = '{1}',
  'e3: durante el día la cajera cumple «cobra 3 cuentas»; la de los datos espera al cierre');
select public.mis_revisar(:luz, :'hoy', true);
select prueba.ok((select array_agg(nivel order by nivel) from public.mis_logros where employee_id = :luz and fecha = :'hoy') = '{1,3}',
  'e3: al cerrar la caja se cumple la de los datos del cliente');
-- El SQL de datos para producción: las prende una sola vez (si Gestión apaga una después, no la vuelve a prender)
update public.mis_catalogo set activa = false where numero between 108 and 113;
delete from public.pos_kv where key = 'misiones_cajeras';
\ir ../datos-misiones-cajeras.sql
update public.mis_catalogo set activa = false where numero = 110;
\ir ../datos-misiones-cajeras.sql
select prueba.ok((select array_agg(numero order by numero) from public.mis_catalogo where numero between 108 and 113 and activa) = '{108,109,111,112,113}'
  and exists (select 1 from public.pos_kv where key = 'misiones_cajeras'),
  'e3: supabase/datos-misiones-cajeras.sql las prende para producción una sola vez');

-- ---------------------------------------------------------------- e5) La vitrina prefiere lo que le cuesta poco al local por punto
-- 9 premios que rotan, de Ref 0,01 a 0,30 de insumos por punto (el costo de prueba se fija aquí). Desde el 1/12 entran al
-- sorteo las 7 más baratas (con los 7 premios que rotan, todos; auditoría 30/11, E14); antes, las 5 más baratas.
update public.tienda_items set activo = false where ventana = 'rota';
insert into public.tienda_items (nombre, puntos, ventana, por_semana) values
  ('Rota e5 A', 10, 'rota', 5), ('Rota e5 B', 10, 'rota', 5), ('Rota e5 C', 10, 'rota', 5), ('Rota e5 D', 10, 'rota', 5),
  ('Rota e5 E', 10, 'rota', 5), ('Rota e5 F', 10, 'rota', 5), ('Rota e5 G', 10, 'rota', 5), ('Rota e5 H caro', 10, 'rota', 5),
  ('Rota e5 I caro', 10, 'rota', 5);
create or replace function public.tienda_costo(p_item bigint) returns numeric language sql stable set search_path = public as $$
  select case t.nombre when 'Rota e5 A' then 0.10 when 'Rota e5 B' then 0.30 when 'Rota e5 C' then 0.50 when 'Rota e5 D' then 0.70
                       when 'Rota e5 E' then 0.90 when 'Rota e5 F' then 1.10 when 'Rota e5 G' then 1.30
                       when 'Rota e5 H caro' then 2.00 when 'Rota e5 I caro' then 3.00 else 1 end
  from public.tienda_items t where t.id = p_item $$;
with sem as (
  select w, array_agg(t.nombre order by t.nombre) filter (where v.ventana = 'rota') as rota,
         (select t2.nombre from public.tienda_items t2 where t2.id = public.tienda_vitrina_extra('2027-01-04'::date + 7 * w)) as extra
  from generate_series(0, 51) w cross join lateral public.tienda_vitrina('2027-01-04'::date + 7 * w) v join public.tienda_items t on t.id = v.item_id
  group by w)
select bool_and(cardinality(rota) = 3 and not (extra = any (rota))) as tres,
       bool_and(not exists (select 1 from unnest(rota || extra) x where x like '%caro')) as baratas,
       count(distinct rota) as variadas,
       (select count(distinct x) from sem s2, unnest(s2.rota) x) as salen
from sem \gset
select prueba.ok(:'tres'::boolean and :'baratas'::boolean and :variadas >= 5 and :salen = 7,
  'e5/E14: en 52 semanas las 3 que rotan (y la ventana extra) salen siempre de las 7 más baratas por punto, salen las 7 y siguen cambiando (' || :variadas || ' combinaciones)');

-- ---------------------------------------------------------------- s7) La Foto de equipo no se vende con la meta ya alcanzada
-- (desde el 1/12 la Foto pide pasar la meta por 10 %: auditoría 30/11, E13, en 99-aud-juegos.sql)
create or replace function public.meta_dia(p_dia date default null) returns jsonb language sql stable as $$ select '{"meta": 300, "vendido": 500}'::jsonb $$;
select prueba.ok(public.com_bloqueo(:nami, :'hoy', 21, 0) = 'meta', 's7: con la meta de hoy ya alcanzada, la Foto de equipo sale bloqueada');
select prueba.falla(format('select public.com_comprar(%s, %L, 21)', :nami, '9102'), 'ya pasó la meta de hoy por 10 %',
  's7: con la meta de hoy ya alcanzada, la Foto de equipo no se vende (antes daba +1 a todas por nada)');
create or replace function public.meta_dia(p_dia date default null) returns jsonb language sql stable as $$ select '{"meta": 300, "vendido": 100}'::jsonb $$;
set role authenticated;
select public.com_comprar(:nami, '9102', 21) as fo \gset
reset role;
create or replace function public.meta_dia(p_dia date default null) returns jsonb language sql stable as $$ select '{"meta": 300, "vendido": 340}'::jsonb $$;
select public.mis_revisar(:mei, :'hoy');
select prueba.ok(exists (select 1 from public.com_avisos where employee_id = :mei and icono = '📸'
                         and texto = '¡El local pasó la meta por 10 %! La Foto de equipo de Nami te dio +1 token'),
  's7/s9: antes de la meta sí se vende, y al llegar el aviso dice «la Foto de equipo de Nami» (no «la bandera»)');
rollback;
\echo 'TODAS LAS PRUEBAS DE LOS ARREGLOS DE SHIBU PASARON'
