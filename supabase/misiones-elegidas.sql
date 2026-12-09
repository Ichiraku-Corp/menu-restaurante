-- ============================================================================
-- Misiones elegidas por Edgar (documento «100 misiones de Shibu», 24/11/2026)
-- Prende las que aprobó, con sus cambios («Tu versión», nivel y días), dice para quién es cada una (meseras, cajeras o
-- todas), deja la de la tienda como la extra de todos los días, suma la #101 que pidió (equipo +50 %) y elige el plato
-- de la semana (Tonkotsu). Las rechazadas y las pendientes quedan apagadas.
-- Corre una sola vez (queda la marca «misiones_elegidas» en pos_kv): si después se cambia algo desde Gestión, volver a
-- aplicar los archivos no lo deshace.
-- Esperan a una versión siguiente (aprobadas, pero todavía apagadas):
--   #70 y #71 (opiniones de 5 estrellas): Edgar las quiere en una sección de misiones SEMANALES con metas acumulables.
--   #80 (ninguna anulación por error al anotar): falta que al anular se diga si fue un error al anotar.
-- Auditoría del 25/11 (aprobada por el dueño): las #108 a #113 de caja (e3) prendidas para las cajeras; en una base que ya
-- tenía la selección las prende supabase/datos-misiones-cajeras.sql. Las de opiniones (#69, #72 y #73) quedan prendidas
-- pero en pausa (misiones.sql → mis_tipo_opinion): no salen ni dan puntos hasta que exista una confirmación del dueño.
-- 30/11 (Edgar): la #61 pide 10 clientes nuevos de martes a viernes y 20 el sábado, el domingo y el lunes; las #62, #111 y
-- #113 (pocos registros o datos del cliente, que ya son obligatorios al cobrar) quedan apagadas. En producción lo hace
-- supabase/datos-misiones-registros.sql (una sola vez).
-- 1/12 (Edgar, auditoría E2): metas recalibradas con los datos reales del 14 al 30/11 (fácil ~60 %, media ~35 %, difícil
-- ~20 %); la #43 ya no sale forzada; apagadas la #15, #40, #44, #48, #54 y #55. En producción lo hace
-- supabase/datos-aud-misiones.sql (una sola vez).
-- 1/12 (Edgar, auditoría del 30/11; en producción lo hace supabase/datos-aud-juegos.sql, una sola vez):
--   · la #61 es solo de las meseras (cada cliente nuevo cuenta para quien abrió la mesa; la caja sigue con la #98).
--   · las de cobrar de la cajera piden 25 (#108), 35 (#110) y 45 cuentas (#112); la #99 (delivery propio) queda apagada.
--   · la #86 pide pasar la meta del día por 10 %.
-- ============================================================================
do $$
begin
  if exists (select 1 from public.pos_kv where key = 'misiones_elegidas') then return; end if;

  -- 1) Lo que Edgar cambió (texto, nivel, días o meta) y las que ahora se pueden medir
  update public.mis_catalogo k set texto = x.texto, nivel = x.nivel, dias = x.dias, tipo = x.tipo, params = x.params::jsonb, updated_at = now()
  from (values
    (1,  'Cierra 3 comandas de $30 o más', 1, 'todos', 'comandas', '{"n": 3, "monto": 30}'),
    (2,  'Cierra 4 comandas de $30 o más', 2, 'todos', 'comandas', '{"n": 4, "monto": 30}'),
    (3,  'Cierra 5 comandas de $30 o más', 3, 'todos', 'comandas', '{"n": 5, "monto": 30}'),
    (5,  'Cierra 3 comandas de $50 o más', 3, 'todos', 'comandas', '{"n": 3, "monto": 50}'),
    (7, 'Cierra 1 comanda de $60 o más', 3, 'todos', 'comandas', '{"n": 1, "monto": 60}'),
    (11, 'Vende $130 en el turno', 1, 'flojos', 'ventas', '{"monto": 130}'),
    (20, 'Comanda promedio de $18 o más (mínimo 8 comandas)', 2, 'todos', 'promedio', '{"monto": 18, "minimo": 8}'),
    (21, 'Comanda promedio de $20 o más (mínimo 8 comandas)', 3, 'todos', 'promedio', '{"monto": 20, "minimo": 8}'),
    (23, 'Cierra una comanda con 8 platos o más', 1, 'todos', 'platos_comanda', '{"n": 1, "platos": 8}'),
    (24, 'Cierra 3 comandas con 5 platos o más', 1, 'normales', 'platos_comanda', '{"n": 3, "platos": 5}'),
    (29, 'Vende 2 postres en una misma comanda', 1, 'todos', 'comandas_con', '{"n": 1, "con": "postres", "min": 2}'),
    (33, 'Vende 30 bebidas', 3, 'fuertes', 'unidades', '{"n": 30, "cat": "Bebidas"}'),
    (34, 'En 5 comandas, vende bebida junto al ramen', 1, 'todos', 'comandas_con', '{"n": 5, "con": "bebida_ramen"}'),
    (37, 'Vende 5 especiales', 3, 'fuertes', 'unidades', '{"n": 5, "cat": "Especiales"}'),
    (40, 'Vende 6 Gyozas', 1, 'normales', 'unidades', '{"n": 6, "nombres": ["Gyozas"]}'),
    (41, 'Vende 2 Gyozas', 2, 'todos', 'unidades', '{"n": 2, "nombres": ["Gyozas"]}'),
    (42, 'Vende 10 entradas', 3, 'fuertes', 'unidades', '{"n": 10, "cat": "Entradas"}'),
    (43, '1 comanda completa en el día: entrada, ramen, bebida y postre', 2, 'todos', 'comandas_con', '{"n": 1, "con": "completa"}'),
    (44, '10 comandas completas en el día', 3, 'todos', 'comandas_con', '{"n": 10, "con": "completa"}'),
    (45, 'Postre en el 30 % de tus comandas (mínimo 6)', 3, 'flojos', 'proporcion', '{"con": "postre", "pct": 30, "minimo": 6}'),
    (46, 'Vende 1 ramen grande', 1, 'todos', 'unidades', '{"n": 1, "cat": "Ramen", "grande": true}'),
    (47, 'Vende 2 ramen grandes', 2, 'todos', 'unidades', '{"n": 2, "cat": "Ramen", "grande": true}'),
    (52, 'Vende 1 del plato de la semana', 1, 'todos', 'unidades', '{"n": 1, "semana": true}'),
    (53, 'Vende 2 del plato de la semana', 2, 'todos', 'unidades', '{"n": 2, "semana": true}'),
    (58, 'Vende 3 artículos de la tienda del menú', 1, 'todos', 'unidades', '{"n": 3, "cat": "Tienda"}'),
    (59, 'Vende 9 platos estrella', 2, 'todos', 'unidades', '{"n": 9, "nombres": ["Dorayaki", "Taiyaki", "Dangos", "Gyozas", "Pollo Saiyan", "Tonkotsu", "Té Verde"]}'),
    (60, 'Vende 14 platos estrella', 3, 'todos', 'unidades', '{"n": 14, "nombres": ["Dorayaki", "Taiyaki", "Dangos", "Gyozas", "Pollo Saiyan", "Tonkotsu", "Té Verde"]}'),
    (61, 'Registra los datos de 10 clientes nuevos', 1, 'todos', 'clientes_nuevos', '{"n": 10, "n_dia": {"1": 20, "6": 20, "7": 20}}'),
    (62, 'Registra 7 clientes nuevos', 2, 'todos', 'clientes_nuevos', '{"n": 7}'),
    (63, 'Atiende a 1 cliente que vuelve', 1, 'todos', 'vuelven', '{"n": 1}'),
    (64, 'Atiende a 2 clientes que vuelven', 2, 'todos', 'vuelven', '{"n": 2}'),
    (65, 'Atiende a un cliente que viene por 5.ª vez o más', 2, 'todos', 'vuelven', '{"n": 1, "visitas": 5}'),
    (69, 'Consigue 1 opinión de 5 estrellas', 1, 'todos', 'opiniones', '{"n": 1, "estrellas": 5}'),
    (72, 'Que un cliente te nombre en su opinión', 3, 'todos', 'nombrada', '{"n": 1}'),
    (73, 'Ninguna opinión de 3 estrellas o menos en tus mesas (mínimo 2)', 2, 'todos', 'sin_quejas', '{"minimo": 2}'),
    (76, 'En 16 mesas, manda la comanda a cocina antes de 5 minutos', 2, 'todos', 'rapidas', '{"n": 16, "minutos": 5}'),
    (77, 'En 18 mesas, manda la comanda antes de 5 minutos', 3, 'fuertes', 'rapidas', '{"n": 18, "minutos": 5}'),
    (83, 'Mesa express: de abrir a cobrar en menos de 30 minutos, 3 veces', 1, 'normales', 'express', '{"n": 3, "minutos": 30}'),
    (86, 'Equipo: el local pasa la meta del día por 10 %', 1, 'todos', 'equipo_meta', '{"pct": 110}'),
    (87, 'Equipo: el local pasa la meta del día por 20 %', 2, 'todos', 'equipo_meta', '{"pct": 120}'),
    (89, 'Equipo: entre todas venden 18 postres', 3, 'fuertes', 'equipo_unidades', '{"n": 18, "cat": "Postres"}'),
    (91, 'Racha: 3 días seguidos cumpliendo la misión fácil', 2, 'todos', 'racha', '{"dias": 3, "nivel": 1}'),
    (92, 'Racha: 5 días seguidos con al menos una misión', 3, 'todos', 'racha', '{"dias": 5}'),
    (94, 'Vende más que ayer', 3, 'todos', 'vs_ayer', '{}'),
    (97, 'Cierre de caja con diferencia menor a Ref 1', 2, 'todos', 'cierre_cuadrado', '{"monto": 1}'),
    -- las de cobrar de la cajera salían solas con 12, 20 y 30 cuentas (cobra de 17 a 51 por día; auditoría 30/11, E9)
    (108, 'Cobra 25 cuentas en el turno', 1, 'todos', 'cobradas', '{"n": 25}'),
    (110, 'Cobra 35 cuentas en el turno', 2, 'todos', 'cobradas', '{"n": 35}'),
    (112, 'Cobra 45 cuentas en el turno', 3, 'fuertes', 'cobradas', '{"n": 45}')
  ) x(numero, texto, nivel, dias, tipo, params)
  where k.numero = x.numero;

  -- 2) La que Edgar pidió agregar
  insert into public.mis_catalogo (numero, texto, nivel, dias, tipo, params)
  values (101, 'Equipo: el local pasa la meta del día por 50 %', 3, 'todos', 'equipo_meta', '{"pct": 150}')
  on conflict (numero) do nothing;

  -- 3) Para quién es: las de caja (cobrar, delivery, para llevar, cierre) para las cajeras; las de equipo, rachas, la #62 y
  --    la extra de la tienda para todas; las demás (lo que cada una anota, y la #61 de clientes nuevos) para las meseras
  update public.mis_catalogo set para = case
      when numero in (75, 96, 97, 98, 99, 100, 108, 109, 110, 111, 112, 113, 115) then 'cajeras'
      when numero in (58, 62, 86, 87, 88, 89, 90, 91, 92, 93, 101) then 'todas'
      else 'meseras' end
  where numero is not null;

  -- 4) La extra de todos los días: «Cocina 1 receta» (la #114, de drops.sql; Edgar 9/12). Antes era vender artículos de
  --    la tienda del menú (la #58), que se cumplió 2 veces en 14 días: queda apagada
  update public.mis_catalogo set extra = (numero = 114) where numero is not null;

  -- 5) Prendidas: las aprobadas (menos las que esperan: #70, #71 y #80), si ya se pueden medir
  update public.mis_catalogo set activa = (numero in (
      1, 2, 3, 5, 7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25,
      26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 41, 42, 43, 45,
      46, 47, 52, 53, 56, 59, 60, 114,
      61, 63, 64, 65, 69, 72, 73, 75,
      76, 77, 83,
      86, 87, 88, 89, 91, 92, 94, 101,
      97, 98,
      108, 109, 110, 112, 115) and public.mis_tipo_medible(tipo)), updated_at = now()
  where numero is not null;

  -- 6) El plato de la semana (para las #52 y #53)
  insert into public.pos_kv (key, value) values ('misiones', '{"plato_semana": "Tonkotsu"}')
  on conflict (key) do update set value = coalesce(public.pos_kv.value, '{}'::jsonb) || '{"plato_semana": "Tonkotsu"}', updated_at = now();

  insert into public.pos_kv (key, value) values ('misiones_elegidas', jsonb_build_object('fecha', '2026-11-24', 'documento', '100 misiones de Shibu'));
end $$;
