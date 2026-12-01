-- Misiones recalibradas (auditoría del 30/11, E2): el SQL de datos deja las metas nuevas sobre el catálogo como está hoy en
-- producción, respeta una meta que el dueño ya cambió a mano, apaga las 6 que no se podían cumplir y corre una sola vez.
-- La instalación nueva (misiones-elegidas.sql) ya trae lo mismo. Todo en una transacción que se deshace al final.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
-- Lo que trae una instalación nueva: las mismas metas que deja el SQL de datos
create temp table e2_canon as select numero, texto, params, activa from public.mis_catalogo where numero in (7, 11, 15, 20, 21, 29, 37, 40, 41, 42, 43, 44, 45, 46, 47, 48, 52, 53, 54, 55, 59, 60, 63, 64, 76, 77, 89);
-- Como está hoy en producción
update public.mis_catalogo k set texto = x.texto, params = x.params::jsonb from (values
  (7, 'Cierra 1 comanda de $100 o más', '{"n": 1, "monto": 100}'),
  (11, 'Vende $120 en el turno', '{"monto": 120}'),
  (20, 'Comanda promedio de $20 o más (mínimo 8 comandas)', '{"monto": 20, "minimo": 8}'),
  (21, 'Comanda promedio de $25 o más (mínimo 8 comandas)', '{"monto": 25, "minimo": 8}'),
  (29, 'Vende 4 postres en una misma comanda', '{"n": 1, "con": "postres", "min": 4}'),
  (37, 'Vende 6 especiales', '{"n": 6, "cat": "Especiales"}'),
  (41, 'Vende 10 Gyozas', '{"n": 10, "nombres": ["Gyozas"]}'),
  (42, 'Vende 15 entradas', '{"n": 15, "cat": "Entradas"}'),
  (43, '5 comandas completas en el día: entrada, ramen, bebida y postre', '{"n": 5, "con": "completa", "frecuencia": 40}'),
  (45, 'Postre en la mitad de tus comandas (mínimo 6)', '{"con": "postre", "pct": 50, "minimo": 6}'),
  (46, 'Vende 4 ramen grandes', '{"n": 4, "cat": "Ramen", "grande": true}'),
  (47, 'Vende 8 ramen grandes', '{"n": 8, "cat": "Ramen", "grande": true}'),
  (52, 'Vende 3 del plato de la semana', '{"n": 3, "semana": true}'),
  (53, 'Vende 6 del plato de la semana', '{"n": 6, "semana": true}'),
  (59, 'Vende 5 platos estrella', '{"n": 5, "nombres": ["Dorayaki", "Taiyaki", "Dangos", "Gyozas", "Pollo Saiyan", "Tonkotsu", "Té Verde"]}'),
  (60, 'Vende 10 platos estrella', '{"n": 10, "nombres": ["Dorayaki", "Taiyaki", "Dangos", "Gyozas", "Pollo Saiyan", "Tonkotsu", "Té Verde"]}'),
  (63, 'Atiende a 2 clientes que vuelven', '{"n": 2}'),
  (64, 'Atiende a 5 clientes que vuelven', '{"n": 5}'),
  (76, 'En 10 mesas, manda la comanda a cocina antes de 5 minutos', '{"n": 10, "minutos": 5}'),
  (77, 'En 15 mesas, manda la comanda antes de 5 minutos', '{"n": 15, "minutos": 5}'),
  (89, 'Equipo: entre todas venden 30 postres', '{"n": 30, "cat": "Postres"}')
) x(numero, texto, params) where k.numero = x.numero;
update public.mis_catalogo set activa = true where numero in (15, 40, 44, 48, 54, 55);
-- El dueño ya cambió a mano la #7 desde Gestión: no se toca
update public.mis_catalogo set params = '{"n": 1, "monto": 70}', texto = 'Cierra 1 comanda de $70 o más' where numero = 7;
delete from public.pos_kv where key = 'aud_misiones_e2';
\ir ../datos-aud-misiones.sql
select prueba.ok((select count(*) from public.mis_catalogo k join e2_canon c using (numero)
                  where k.numero <> 7 and k.numero not in (15, 40, 44, 48, 54, 55) and (k.texto, k.params) is distinct from (c.texto, c.params)) = 0,
  'las 20 misiones que tenían la meta de antes quedan igual que en una instalación nueva');
select prueba.ok((select params ->> 'monto' = '70' and texto = 'Cierra 1 comanda de $70 o más' from public.mis_catalogo where numero = 7)
             and (select (value ->> 'cambiadas')::int = 20 from public.pos_kv where key = 'aud_misiones_e2'),
  'la #7, que el dueño ya había cambiado a mano, se respeta (cambiaron 20)');
select prueba.ok((select count(*) from public.mis_catalogo where numero in (15, 40, 44, 48, 54, 55) and activa) = 0,
  'la #15, #40, #44, #48, #54 y #55 quedan apagadas');
select prueba.ok((select not params ? 'frecuencia' and params ->> 'n' = '1' from public.mis_catalogo where numero = 43),
  'la #43 pide 1 comanda completa y ya no sale forzada el 40 % de los días');
select prueba.ok((select string_agg(public.mis_texto_dia(texto, params, '2026-12-05'), ' / ' order by numero) from public.mis_catalogo where numero in (63, 64))
                 = 'Atiende a 1 cliente que vuelve / Atiende a 2 clientes que vuelven',
  'en cada familia la fácil pide menos que la media (clientes que vuelven: 1 y 2)');
-- Segunda vez: no cambia nada
update public.mis_catalogo set params = '{"n": 5}' where numero = 64;
\ir ../datos-aud-misiones.sql
select prueba.ok((select params ->> 'n' = '5' from public.mis_catalogo where numero = 64), 'corre una sola vez: la segunda no cambia nada');
rollback;
-- Ninguna misión prendida queda repetida (mismo texto, tipo y meta) en la instalación nueva
select prueba.ok(not exists (select 1 from public.mis_catalogo where activa group by texto having count(*) > 1),
  'no hay dos misiones prendidas con el mismo texto');
\echo 'TODAS LAS PRUEBAS DE LAS MISIONES RECALIBRADAS PASARON'
