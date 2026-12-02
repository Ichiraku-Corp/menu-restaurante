-- ============================================================================
-- Economía de los juegos (auditoría del 30/11, decisiones de Edgar del 1/12), para producción. Corre UNA SOLA VEZ (queda
-- la marca «aud_juegos» en pos_kv): si después se cambia algo desde Gestión, volver a correrlo no lo deshace.
--   · E11: los niveles de estrellas, a las 3, 8, 15, 30 y 50 (solo si los ajustes de producción los tenían guardados; si
--     no, ya valen los de misiones.sql).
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
  insert into public.pos_kv (key, value) values ('aud_juegos', jsonb_build_object('fecha', '2026-12-01'));
  raise notice 'Listo: economía de los juegos (auditoría del 30/11) aplicada';
end $$;
-- Para revisar:
-- select value -> 'estrellas_niveles' from public.pos_kv where key = 'misiones';
-- select numero, texto, nivel, params, para, activa from public.mis_catalogo where numero in (61, 86, 98, 99, 108, 110, 112) order by numero;
