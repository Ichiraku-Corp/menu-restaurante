-- ============================================================================
-- Misión de registrar clientes nuevos (Edgar, 30/11/2026), para producción. Corre UNA SOLA VEZ (queda la marca
-- «misiones_registros» en pos_kv): si después se cambia algo desde Gestión, volver a correrlo no lo deshace.
--   · #61 (fácil, para todas): 10 clientes nuevos de martes a viernes y 20 el sábado, el domingo y el lunes
--     (misiones.sql → mis_params_dia). Con los datos de la semana del 24/11, 10 lo logró la mitad de las veces y 20 los
--     fines de semana, las dos cajeras y una mesera.
--   · Apagadas: #62 (7 clientes nuevos, media) y las de caja #111 (datos del cliente en 15 cuentas) y #113 (en 9 de
--     cada 10): con los datos del cliente obligatorios al cobrar salían casi solas.
--   · La #98 (5 clientes al cobrar, fácil, cajeras) sigue igual: Edgar la dejó.
-- Las misiones de un día que ya salieron no cambian; vale desde la próxima vez que se elijan.
-- ============================================================================
do $$
begin
  if exists (select 1 from public.pos_kv where key = 'misiones_registros') then
    raise notice 'Ya estaba aplicado (misiones_registros): no se cambió nada';
    return;
  end if;
  update public.mis_catalogo set texto = 'Registra los datos de 10 clientes nuevos',
    params = '{"n": 10, "n_dia": {"1": 20, "6": 20, "7": 20}}'::jsonb, updated_at = now()
  where numero = 61;
  update public.mis_catalogo set activa = false, updated_at = now() where numero in (62, 111, 113);
  insert into public.pos_kv (key, value) values ('misiones_registros', jsonb_build_object('fecha', '2026-11-30'));
  raise notice 'Listo: #61 con 10 o 20 según el día; #62, #111 y #113 apagadas';
end $$;
-- Para revisar:
-- select numero, texto, nivel, params, para, activa from public.mis_catalogo where numero in (61, 62, 98, 111, 113) order by numero;
