-- Misiones de entre semana (Edgar, 9/12): el SQL de datos para producción baja la #3, la #60 y la #108 de lunes a viernes
-- (el fin de semana quedan igual), deja la #101 en «meta por 25 %» y la #8 en 8 comandas, apaga la #22 y corre una sola
-- vez. Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;

-- 0) Como están en producción hoy
update public.mis_catalogo set texto = 'Cierra 5 comandas de $30 o más', params = '{"n": 5, "monto": 30}' where numero = 3;
update public.mis_catalogo set texto = 'Atiende 10 comandas en el turno', params = '{"n": 10}' where numero = 8;
update public.mis_catalogo set activa = true where numero = 22;
update public.mis_catalogo set texto = 'Vende 14 platos estrella',
  params = '{"n": 14, "nombres": ["Dorayaki", "Taiyaki", "Dangos", "Gyozas", "Pollo Saiyan", "Tonkotsu", "Té Verde"]}' where numero = 60;
update public.mis_catalogo set texto = 'Equipo: el local pasa la meta del día por 50 %', params = '{"pct": 150}' where numero = 101;
update public.mis_catalogo set texto = 'Cobra 25 cuentas en el turno', params = '{"n": 25}' where numero = 108;
delete from public.pos_kv where key = 'misiones_semana';
\ir ../datos-misiones-semana.sql

-- 1) La cantidad de cada día (lunes 7/12 → domingo 13/12)
select prueba.ok((select string_agg(k.numero || ' ' || to_char(d, 'Dy') || ':' || (public.mis_params_dia(k.params, d::date) ->> 'n'), ' ' order by k.numero, d)
                    from public.mis_catalogo k, generate_series(date '2026-12-07', date '2026-12-13', interval '1 day') d where k.numero in (3, 60, 108))
                 = '3 Mon:3 3 Tue:2 3 Wed:2 3 Thu:3 3 Fri:3 3 Sat:5 3 Sun:5 '
                || '60 Mon:12 60 Tue:7 60 Wed:7 60 Thu:12 60 Fri:12 60 Sat:14 60 Sun:14 '
                || '108 Mon:15 108 Tue:15 108 Wed:15 108 Thu:15 108 Fri:15 108 Sat:25 108 Sun:25',
  'la #3, la #60 y la #108 piden menos de lunes a viernes y lo mismo de siempre el fin de semana');

-- 2) El texto del día lleva esa cantidad
select prueba.ok(public.mis_texto_dia(k3.texto, k3.params, '2026-12-08') = 'Cierra 2 comandas de $30 o más'
             and public.mis_texto_dia(k3.texto, k3.params, '2026-12-12') = 'Cierra 5 comandas de $30 o más'
             and public.mis_texto_dia(k60.texto, k60.params, '2026-12-09') = 'Vende 7 platos estrella'
             and public.mis_texto_dia(k60.texto, k60.params, '2026-12-10') = 'Vende 12 platos estrella'
             and public.mis_texto_dia(k108.texto, k108.params, '2026-12-07') = 'Cobra 15 cuentas en el turno'
             and public.mis_texto_dia(k108.texto, k108.params, '2026-12-13') = 'Cobra 25 cuentas en el turno',
  'el texto dice la cantidad del día: «Cierra 2 comandas…» el martes y «…5…» el sábado')
from public.mis_catalogo k3, public.mis_catalogo k60, public.mis_catalogo k108 where k3.numero = 3 and k60.numero = 60 and k108.numero = 108;

-- 3) La #8, la #101 y la #22
select prueba.ok((select params = '{"n": 8}'::jsonb and texto = 'Atiende 8 comandas en el turno' from public.mis_catalogo where numero = 8)
             and (select params = '{"pct": 125}'::jsonb and texto = 'Equipo: el local pasa la meta del día por 25 %' from public.mis_catalogo where numero = 101)
             and not (select activa from public.mis_catalogo where numero = 22),
  'la #8 pide 8 comandas, la #101 la meta por 25 % y la #22 queda apagada');

-- 4) La misión del día sale con la cantidad de ese día: si a la mesera le toca la #3 (difícil), el martes 15/12 pide 2 y el
--    sábado 19/12 pide 5 (y eso es lo que se mide). (Para la prueba solo queda prendida la #3: le toca esa.)
insert into public.employees (name, job_title, pos_can_charge, pos_pin_hash) values ('Mei Semana', 'Maid', false, extensions.crypt('8701', extensions.gen_salt('bf')));
select id as mesera from public.employees where name = 'Mei Semana' \gset
update public.mis_catalogo set activa = (numero = 3);
delete from public.mis_dia where fecha in ('2026-12-15', '2026-12-19');
select public.mis_asignar_persona(:mesera, '2026-12-15'), public.mis_asignar_persona(:mesera, '2026-12-19');
select prueba.ok((select string_agg(fecha || ': ' || texto || ' (' || (params ->> 'n') || ') ' || puntos, ' | ' order by fecha)
                    from public.mis_personal where employee_id = :mesera and fecha in ('2026-12-15', '2026-12-19'))
                 = '2026-12-15: Cierra 2 comandas de $30 o más (2) 5 | 2026-12-19: Cierra 5 comandas de $30 o más (5) 5',
  'la difícil del martes pide 2 comandas de $30 y la del sábado 5 (5 tokens: Parte 8)');
select prueba.ok(not (params ? 'n_dia'), 'la misión del día no lleva la tabla de días') from public.mis_personal where employee_id = :mesera and fecha = '2026-12-15';

-- 5) Una sola vez: si después se cambia desde la base, volver a correrlo no lo pisa
update public.mis_catalogo set params = '{"n": 9}', texto = 'Atiende 9 comandas en el turno' where numero = 8;
update public.mis_catalogo set activa = true where numero = 22;
\ir ../datos-misiones-semana.sql
select prueba.ok((select params = '{"n": 9}'::jsonb from public.mis_catalogo where numero = 8) and (select activa from public.mis_catalogo where numero = 22),
  'corre una sola vez: volver a correrlo no cambia nada');

-- 6) Si una ya no tenía la meta de antes, no se toca (las demás sí)
delete from public.pos_kv where key = 'misiones_semana';
update public.mis_catalogo set params = '{"n": 6, "monto": 30}' where numero = 3;
update public.mis_catalogo set params = '{"n": 10}', texto = 'Atiende 10 comandas en el turno' where numero = 8;
\ir ../datos-misiones-semana.sql
select prueba.ok((select params = '{"n": 6, "monto": 30}'::jsonb from public.mis_catalogo where numero = 3)
             and (select params = '{"n": 8}'::jsonb from public.mis_catalogo where numero = 8),
  'una misión que alguien ya cambió se respeta; las que tenían la meta de antes cambian');

rollback;
\echo 'TODAS LAS PRUEBAS DE LAS MISIONES DE ENTRE SEMANA PASARON'
