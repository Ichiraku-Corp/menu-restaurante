-- ============================================================================
-- Misiones recalibradas con los datos reales (auditoría del 30/11, E2; Edgar aprobó la tabla y los 8 ajustes el 1/12),
-- para producción. Corre UNA SOLA VEZ (queda la marca «aud_misiones_e2» en pos_kv).
-- Con las jornadas de mesera del 14 al 30/11, 20 misiones no se cumplieron nunca y otras salían solas. Meta: la fácil se
-- cumple ~60 % de los días, la media ~35 % y la difícil ~20 %. Cada misión cambia solo si todavía tiene la meta de antes
-- (si alguien ya la cambió desde Gestión, se respeta).
--   · Metas nuevas: #7, #11, #20, #21, #29, #37, #41, #42, #43 (ya no sale forzada el 40 % de los días), #45, #46, #47,
--     #52, #53, #59, #60, #63, #64, #76, #77 y #89.
--   · Apagadas: #15 (con $400 sería igual a la #14), #40 y #44 (ni con la meta más baja llegaban), #48 (el máximo real
--     fue 5 ramen grandes) y las de la promo del día #54 y #55 (se vuelven a prender cuando haya promo de martes y miércoles).
-- Las misiones de un día que ya salieron no cambian; vale desde la próxima vez que se elijan.
-- ============================================================================
do $$
declare cambiadas int;
begin
  if exists (select 1 from public.pos_kv where key = 'aud_misiones_e2') then
    raise notice 'Ya estaba aplicado (aud_misiones_e2): no se cambió nada';
    return;
  end if;
  update public.mis_catalogo k set texto = x.texto, params = x.nuevo::jsonb, updated_at = now()
  from (values
    (7, 'Cierra 1 comanda de $60 o más', '{"n": 1, "monto": 60}', '{"n": 1, "monto": 100}'),
    (11, 'Vende $130 en el turno', '{"monto": 130}', '{"monto": 120}'),
    (20, 'Comanda promedio de $18 o más (mínimo 8 comandas)', '{"monto": 18, "minimo": 8}', '{"monto": 20, "minimo": 8}'),
    (21, 'Comanda promedio de $20 o más (mínimo 8 comandas)', '{"monto": 20, "minimo": 8}', '{"monto": 25, "minimo": 8}'),
    (29, 'Vende 2 postres en una misma comanda', '{"n": 1, "con": "postres", "min": 2}', '{"n": 1, "con": "postres", "min": 4}'),
    (37, 'Vende 5 especiales', '{"n": 5, "cat": "Especiales"}', '{"n": 6, "cat": "Especiales"}'),
    (41, 'Vende 2 Gyozas', '{"n": 2, "nombres": ["Gyozas"]}', '{"n": 10, "nombres": ["Gyozas"]}'),
    (42, 'Vende 10 entradas', '{"n": 10, "cat": "Entradas"}', '{"n": 15, "cat": "Entradas"}'),
    (43, '1 comanda completa en el día: entrada, ramen, bebida y postre', '{"n": 1, "con": "completa"}', '{"n": 5, "con": "completa", "frecuencia": 40}'),
    (45, 'Postre en el 30 % de tus comandas (mínimo 6)', '{"con": "postre", "pct": 30, "minimo": 6}', '{"con": "postre", "pct": 50, "minimo": 6}'),
    (46, 'Vende 1 ramen grande', '{"n": 1, "cat": "Ramen", "grande": true}', '{"n": 4, "cat": "Ramen", "grande": true}'),
    (47, 'Vende 2 ramen grandes', '{"n": 2, "cat": "Ramen", "grande": true}', '{"n": 8, "cat": "Ramen", "grande": true}'),
    (52, 'Vende 1 del plato de la semana', '{"n": 1, "semana": true}', '{"n": 3, "semana": true}'),
    (53, 'Vende 2 del plato de la semana', '{"n": 2, "semana": true}', '{"n": 6, "semana": true}'),
    (59, 'Vende 9 platos estrella', '{"n": 9, "nombres": ["Dorayaki", "Taiyaki", "Dangos", "Gyozas", "Pollo Saiyan", "Tonkotsu", "Té Verde"]}', '{"n": 5, "nombres": ["Dorayaki", "Taiyaki", "Dangos", "Gyozas", "Pollo Saiyan", "Tonkotsu", "Té Verde"]}'),
    (60, 'Vende 14 platos estrella', '{"n": 14, "nombres": ["Dorayaki", "Taiyaki", "Dangos", "Gyozas", "Pollo Saiyan", "Tonkotsu", "Té Verde"]}', '{"n": 10, "nombres": ["Dorayaki", "Taiyaki", "Dangos", "Gyozas", "Pollo Saiyan", "Tonkotsu", "Té Verde"]}'),
    (63, 'Atiende a 1 cliente que vuelve', '{"n": 1}', '{"n": 2}'),
    (64, 'Atiende a 2 clientes que vuelven', '{"n": 2}', '{"n": 5}'),
    (76, 'En 16 mesas, manda la comanda a cocina antes de 5 minutos', '{"n": 16, "minutos": 5}', '{"n": 10, "minutos": 5}'),
    (77, 'En 18 mesas, manda la comanda antes de 5 minutos', '{"n": 18, "minutos": 5}', '{"n": 15, "minutos": 5}'),
    (89, 'Equipo: entre todas venden 18 postres', '{"n": 18, "cat": "Postres"}', '{"n": 30, "cat": "Postres"}')
  ) x(numero, texto, nuevo, viejo)
  where k.numero = x.numero and k.params = x.viejo::jsonb;
  get diagnostics cambiadas = row_count;
  update public.mis_catalogo set activa = false, updated_at = now() where numero in (15, 40, 44, 48, 54, 55) and activa;
  insert into public.pos_kv (key, value) values ('aud_misiones_e2', jsonb_build_object('fecha', '2026-12-01', 'cambiadas', cambiadas));
  raise notice 'Listo: % misiones con meta nueva; #15, #40, #44, #48, #54 y #55 apagadas', cambiadas;
end $$;
-- Para revisar:
-- select numero, nivel, dias, texto, params, activa from public.mis_catalogo where numero in (7, 11, 15, 20, 21, 29, 37, 40, 41, 42, 43, 44, 45, 46, 47, 48, 52, 53, 54, 55, 59, 60, 63, 64, 76, 77, 89) order by numero;
