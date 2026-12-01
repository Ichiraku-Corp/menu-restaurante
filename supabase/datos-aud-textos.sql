-- ============================================================================
-- Textos de la carta corregidos (auditoría del 30/11, D6; Edgar eligió Rengoku en katakana y «Perfecto»), para producción.
-- Corre UNA SOLA VEZ (queda la marca «aud_textos_platos» en pos_kv) y solo cambia un texto si todavía dice lo de antes:
-- si alguien ya lo cambió desde Gestión › Platos, se respeta.
--   · Pollo Saiyan: サイヤ人じん → サイヤ人 (sobraba «じん»)       · Luffy: ルフ → ルフィ
--   · Sanji: さん治 → サンジ                                         · Rengoku: 連合 («alianza») → レンゴク
--     (la letra japonesa de la carta no trae 煉獄)
--   · Kyubi: «gyosas» → «gyozas» (el plato se llama Gyozas)
--   · Taiyaki: «Waffles … Cubierto de chocolate» → «Cubiertos»
--   · Jugo Natural: «Perfecta para un día caluroso.» → «Perfecto …» (jugo es masculino)
-- ============================================================================
do $$
begin
  if exists (select 1 from public.pos_kv where key = 'aud_textos_platos') then
    raise notice 'Ya estaba aplicado (aud_textos_platos): no se cambió nada';
    return;
  end if;
  update public.dishes set subtitle = 'サイヤ人' where name = 'Pollo Saiyan' and subtitle = 'サイヤ人じん';
  update public.dishes set subtitle = 'ルフィ' where name = 'Luffy' and subtitle = 'ルフ';
  update public.dishes set subtitle = 'サンジ' where name = 'Sanji' and subtitle = 'さん治';
  update public.dishes set subtitle = 'レンゴク' where name = 'Rengoku' and subtitle = '連合';
  update public.dishes set description = replace(description, 'gyosas', 'gyozas') where name = 'Kyubi' and description like '%gyosas%';
  update public.dishes set description = replace(description, 'Cubierto de chocolate', 'Cubiertos de chocolate')
  where name = 'Taiyaki' and description like '%Cubierto de chocolate%';
  update public.dishes set description = 'Perfecto para un día caluroso.' where name = 'Jugo Natural' and description = 'Perfecta para un día caluroso.';
  insert into public.pos_kv (key, value) values ('aud_textos_platos', jsonb_build_object('fecha', '2026-12-01'));
  raise notice 'Listo: textos de la carta corregidos';
end $$;
-- Para revisar:
-- select name, subtitle, description from public.dishes where name in ('Pollo Saiyan','Luffy','Sanji','Rengoku','Kyubi','Taiyaki','Jugo Natural');
