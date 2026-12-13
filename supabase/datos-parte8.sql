-- ============================================================================
-- Parte 8 del plan (Edgar aprobó la propuesta el 13/12), para producción. Corre UNA SOLA VEZ (queda la marca «parte8» en
-- pos_kv). Con los datos de 28 días (101 días de mesera), las misiones se cumplían poco (entre semana: fácil 29 %, media
-- 14 %, difícil 10 %): suben las que salían casi siempre y bajan las que no salieron nunca.
--   · Suben: #46 «Vende 1 ramen grande» (82 %) pide 2 (y la #47, la regular, 3); #43 «1 comanda completa» (88 %) pide 2.
--   · Bajan (0 %): #17 antes de las 3 p. m. pide $30 (no $40); #2 pide 3 comandas de $30 (y la #1, la fácil, 2); #3 pide 4
--     el fin de semana (entre semana sigue 2 o 3); #7 pide $50 (no $60); #28 pide 6 postres (no 8); #33 pide 24 bebidas (no
--     30); #60 pide 11 platos estrella (10 o 6 entre semana); #76 pide 10 mesas rápidas (no 16) y #77, 14 (no 18); #53
--     (2 del plato de la semana, 0 de 10) pasa a difícil.
--   · El nivel ahora es de experiencia: si los ajustes de producción tenían niveles de estrellas guardados
--     («estrellas_niveles»), se quitan (valen los de misiones.sql: 25, 150, 450, 1000 y 2000 de experiencia).
--   · La misión de la semana empieza el lunes que viene (o hoy, si hoy es lunes): «semanal_desde» en los ajustes. Si se
--     publicara un domingo, no se da la de esa semana con lo que ya pasó.
-- (La misión extra, la #114 «Cocina 1 receta», pasa a ser una fácil más y entra la #116 «Vende 3 platos de tu libro»: eso
-- lo hace drops.sql.)
-- Cada misión cambia solo si todavía tiene la meta de antes (si alguien ya la cambió, se respeta). Las misiones de un día
-- que ya salieron no cambian: vale desde la próxima vez que se elijan.
-- ============================================================================
do $$
declare cambiadas int; dificil int; niveles boolean; desde date;
begin
  if exists (select 1 from public.pos_kv where key = 'parte8') then
    raise notice 'Ya estaba aplicado (parte8): no se cambió nada';
    return;
  end if;
  update public.mis_catalogo k set texto = x.texto, params = x.nuevo::jsonb, updated_at = now()
  from (values
    (46, 'Vende 2 ramen grandes', '{"n": 2, "cat": "Ramen", "grande": true}', '{"n": 1, "cat": "Ramen", "grande": true}'),
    (47, 'Vende 3 ramen grandes', '{"n": 3, "cat": "Ramen", "grande": true}', '{"n": 2, "cat": "Ramen", "grande": true}'),
    (43, '2 comandas completas en el día: entrada, ramen, bebida y postre', '{"n": 2, "con": "completa"}', '{"n": 1, "con": "completa"}'),
    (17, 'Cierra una comanda de $30 o más antes de las 3 p. m.', '{"n": 1, "hasta": 15, "monto": 30}', '{"n": 1, "hasta": 15, "monto": 40}'),
    (1, 'Cierra 2 comandas de $30 o más', '{"n": 2, "monto": 30}', '{"n": 3, "monto": 30}'),
    (2, 'Cierra 3 comandas de $30 o más', '{"n": 3, "monto": 30}', '{"n": 4, "monto": 30}'),
    (3, 'Cierra 4 comandas de $30 o más', '{"n": 4, "monto": 30, "n_dia": {"1": 3, "2": 2, "3": 2, "4": 3, "5": 3}}',
        '{"n": 5, "monto": 30, "n_dia": {"1": 3, "2": 2, "3": 2, "4": 3, "5": 3}}'),
    (7, 'Cierra 1 comanda de $50 o más', '{"n": 1, "monto": 50}', '{"n": 1, "monto": 60}'),
    (28, 'Vende 6 postres', '{"n": 6, "cat": "Postres"}', '{"n": 8, "cat": "Postres"}'),
    (33, 'Vende 24 bebidas', '{"n": 24, "cat": "Bebidas"}', '{"n": 30, "cat": "Bebidas"}'),
    (60, 'Vende 11 platos estrella',
        '{"n": 11, "nombres": ["Dorayaki", "Taiyaki", "Dangos", "Gyozas", "Pollo Saiyan", "Tonkotsu", "Té Verde"], "n_dia": {"1": 10, "2": 6, "3": 6, "4": 10, "5": 10}}',
        '{"n": 14, "nombres": ["Dorayaki", "Taiyaki", "Dangos", "Gyozas", "Pollo Saiyan", "Tonkotsu", "Té Verde"], "n_dia": {"1": 12, "2": 7, "3": 7, "4": 12, "5": 12}}'),
    (76, 'En 10 mesas, manda la comanda a cocina antes de 5 minutos', '{"n": 10, "minutos": 5}', '{"n": 16, "minutos": 5}'),
    (77, 'En 14 mesas, manda la comanda antes de 5 minutos', '{"n": 14, "minutos": 5}', '{"n": 18, "minutos": 5}')
  ) x(numero, texto, nuevo, viejo)
  where k.numero = x.numero and k.params = x.viejo::jsonb;
  get diagnostics cambiadas = row_count;
  update public.mis_catalogo set nivel = 3, updated_at = now() where numero = 53 and nivel = 2;
  get diagnostics dificil = row_count;
  select value ? 'estrellas_niveles' into niveles from public.pos_kv where key = 'misiones';
  update public.pos_kv set value = value - 'estrellas_niveles', updated_at = now() where key = 'misiones' and value ? 'estrellas_niveles';
  desde := public.tienda_lunes(public.mis_hoy());
  if desde < public.mis_hoy() then desde := desde + 7; end if;
  update public.pos_kv set value = value || jsonb_build_object('semanal_desde', desde), updated_at = now() where key = 'misiones';
  if not found then insert into public.pos_kv (key, value) values ('misiones', jsonb_build_object('semanal_desde', desde)); end if;
  insert into public.pos_kv (key, value) values ('parte8', jsonb_build_object('fecha', '2026-12-13', 'cambiadas', cambiadas, 'difícil_53', dificil = 1,
                                                                                'niveles_quitados', coalesce(niveles, false), 'semanal_desde', desde));
  raise notice 'Listo: % misiones con meta nueva; la #53 %; niveles guardados %; la misión de la semana empieza el %', cambiadas,
    case when dificil = 1 then 'pasó a difícil' else 'ya no era regular' end, case when coalesce(niveles, false) then 'quitados' else 'no había' end,
    to_char(desde, 'DD/MM/YYYY');
end $$;
-- Para revisar:
-- select numero, nivel, dias, texto, params, activa, extra from public.mis_catalogo where numero in (1, 2, 3, 7, 17, 28, 33, 43, 46, 47, 53, 60, 76, 77, 114, 116) order by numero;
