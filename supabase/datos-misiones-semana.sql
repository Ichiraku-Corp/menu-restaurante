-- ============================================================================
-- Misiones de entre semana más alcanzables (Edgar aprobó los 6 cambios el 9/12), para producción. Corre UNA SOLA VEZ
-- (queda la marca «misiones_semana» en pos_kv). Con los datos del 24/11 al 8/12 (24 días de mesera de lunes a viernes),
-- entre semana se cumplía la fácil el 42 % de los días, la media el 25 % y la difícil el 14 % (la meta de la auditoría
-- del 1/12: más o menos 60, 35 y 20 %).
--   · #22 «Ninguna comanda tuya por debajo de $8» (media, martes y miércoles): apagada. Se cumplió 0 de 11 veces; salía
--     todos los martes y una comanda chica (un refresco solo) la tumbaba aunque la maid lo hiciera bien.
--   · #3 «Cierra 5 comandas de $30 o más» (difícil): martes y miércoles 2, lunes, jueves y viernes 3; el fin de semana, 5.
--   · #60 «Vende 14 platos estrella» (difícil): martes y miércoles 7, lunes, jueves y viernes 12; el fin de semana, 14.
--   · #101 «Equipo: el local pasa la meta del día por 50 %» (difícil): por 25 %, todos los días (la meta ya es el promedio
--     de ese mismo día de la semana; con 150 % salió 1 de 15 días).
--   · #108 «Cobra 25 cuentas» (fácil, cajeras): 15 de lunes a viernes; el fin de semana, 25.
--   · #8 «Atiende 10 comandas» (fácil, lunes, jueves y viernes): 8.
-- La cantidad de cada día va en params.n_dia (misiones.sql → mis_params_dia; el texto del día la toma solo, como la #61).
-- Cada misión cambia solo si todavía tiene la meta de antes (si alguien ya la cambió, se respeta). Las misiones de un día
-- que ya salieron no cambian: vale desde la próxima vez que se elijan.
-- ============================================================================
do $$
declare cambiadas int; apagada int;
begin
  if exists (select 1 from public.pos_kv where key = 'misiones_semana') then
    raise notice 'Ya estaba aplicado (misiones_semana): no se cambió nada';
    return;
  end if;
  update public.mis_catalogo k set texto = x.texto, params = x.nuevo::jsonb, updated_at = now()
  from (values
    (3, 'Cierra 5 comandas de $30 o más', '{"n": 5, "monto": 30, "n_dia": {"1": 3, "2": 2, "3": 2, "4": 3, "5": 3}}', '{"n": 5, "monto": 30}'),
    (8, 'Atiende 8 comandas en el turno', '{"n": 8}', '{"n": 10}'),
    (60, 'Vende 14 platos estrella',
     '{"n": 14, "nombres": ["Dorayaki", "Taiyaki", "Dangos", "Gyozas", "Pollo Saiyan", "Tonkotsu", "Té Verde"], "n_dia": {"1": 12, "2": 7, "3": 7, "4": 12, "5": 12}}',
     '{"n": 14, "nombres": ["Dorayaki", "Taiyaki", "Dangos", "Gyozas", "Pollo Saiyan", "Tonkotsu", "Té Verde"]}'),
    (101, 'Equipo: el local pasa la meta del día por 25 %', '{"pct": 125}', '{"pct": 150}'),
    (108, 'Cobra 25 cuentas en el turno', '{"n": 25, "n_dia": {"1": 15, "2": 15, "3": 15, "4": 15, "5": 15}}', '{"n": 25}')
  ) x(numero, texto, nuevo, viejo)
  where k.numero = x.numero and k.params = x.viejo::jsonb;
  get diagnostics cambiadas = row_count;
  update public.mis_catalogo set activa = false, updated_at = now() where numero = 22 and activa;
  get diagnostics apagada = row_count;
  insert into public.pos_kv (key, value) values ('misiones_semana', jsonb_build_object('fecha', '2026-12-09', 'cambiadas', cambiadas, 'apagada_22', apagada = 1));
  raise notice 'Listo: % misiones con meta nueva; la #22 %', cambiadas, case when apagada = 1 then 'quedó apagada' else 'ya estaba apagada' end;
end $$;
-- Para revisar:
-- select numero, nivel, dias, texto, params, activa from public.mis_catalogo where numero in (3, 8, 22, 60, 101, 108) order by numero;
