-- ============================================================================
-- Economía de los juegos (auditoría del 30/11, decisiones de Edgar del 1/12), para producción. Corre UNA SOLA VEZ (queda
-- la marca «aud_juegos» en pos_kv): si después se cambia algo desde Gestión, volver a correrlo no lo deshace.
--   · E11: los niveles de estrellas, a las 3, 8, 15, 30 y 50 (solo si los ajustes de producción los tenían guardados; si
--     no, ya valen los de misiones.sql).
--   · E4: la #61 (registrar clientes nuevos) pasa a ser solo de las meseras; las cantidades del 30/11 se quedan (10 de
--     martes a viernes y 20 el sábado, el domingo y el lunes). Cada cliente nuevo cuenta para quien abrió la mesa
--     (misiones.sql → mis_medir); la caja sigue con la #98.
--   · E9: las misiones de cobrar de la cajera piden 25 (#108), 35 (#110) y 45 cuentas (#112); la #99 (5 delivery propio)
--     queda apagada.
--   · E13: la #86 pide pasar la meta del día por 10 %.
-- Las misiones de un día que ya salieron no cambian; vale desde la próxima vez que se elijan. No toca premios del Top
-- maid ya repartidos.
-- ============================================================================
do $$
begin
  if exists (select 1 from public.pos_kv where key = 'aud_juegos') then
    raise notice 'Ya estaba aplicado (aud_juegos): no se cambió nada';
    return;
  end if;
  -- E11
  update public.pos_kv set value = value || '{"estrellas_niveles": [3, 8, 15, 30, 50]}'::jsonb, updated_at = now()
  where key = 'misiones' and value ? 'estrellas_niveles';
  -- E4
  update public.mis_catalogo set para = 'meseras', updated_at = now() where numero = 61;
  -- E9
  update public.mis_catalogo k set texto = x.texto, params = x.params::jsonb, updated_at = now()
  from (values (108, 'Cobra 25 cuentas en el turno', '{"n": 25}'), (110, 'Cobra 35 cuentas en el turno', '{"n": 35}'),
               (112, 'Cobra 45 cuentas en el turno', '{"n": 45}')) x(numero, texto, params)
  where k.numero = x.numero;
  update public.mis_catalogo set activa = false, updated_at = now() where numero = 99;
  -- E13
  update public.mis_catalogo set texto = 'Equipo: el local pasa la meta del día por 10 %', params = '{"pct": 110}'::jsonb, updated_at = now()
  where numero = 86;
  insert into public.pos_kv (key, value) values ('aud_juegos', jsonb_build_object('fecha', '2026-12-01'));
  raise notice 'Listo: economía de los juegos (auditoría del 30/11) aplicada';
end $$;
-- Para revisar:
-- select value -> 'estrellas_niveles' from public.pos_kv where key = 'misiones';
-- select numero, texto, nivel, params, para, activa from public.mis_catalogo where numero in (61, 86, 98, 99, 108, 110, 112) order by numero;
