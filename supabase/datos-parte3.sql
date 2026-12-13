-- Parte 3 del plan (Edgar, 12/12): datos que se cambian una sola vez al publicar. Se puede volver a correr.
-- Packs desde 15 tokens: los de zona a 15 y cada pack mejor sube de 5 en 5 (antes 7 · 7 · 7 · 9 · 12 · 15)
update public.drp_items set precio = case id when 'pack-tokio' then 15 when 'pack-dessert' then 15 when 'pack-edo' then 15
                                             when 'pack-chef' then 20 when 'pack-special' then 25 when 'pack-idol' then 30 end
where tipo = 'pack' and id in ('pack-tokio', 'pack-dessert', 'pack-edo', 'pack-chef', 'pack-special', 'pack-idol');
-- Sin fecha límite: lo que hoy está en el bolso o espera a usarse (sin usar y todavía vigente) ya no vence
update public.com_compras c set hasta = public.com_sin_fin()
where not c.usado and c.hasta >= public.mis_hoy() and c.hasta < public.com_sin_fin() and public.com_no_vence(c.efecto);
-- Precios de lo que ya no vence (Edgar, 13/12: «Precio × 7 ÷ días»): lo que duraba 3 días cuesta como una semana de antes. La
-- Taza de Shibu (antes «solo hoy») queda a 21 y el Abanico (antes un solo fin de semana) a 16. La Diadema sigue en 20 y lo de
-- un solo uso no cambia. (Del 32 al 44, drops.sql ya los deja así; aquí van todos para que el script se baste solo.)
update public.com_catalogo k set puntos = v.puntos, updated_at = now()
from (values (2, 'x2_hoy', 21), (4, 'x2_dificil', 11), (5, 'x2_finde', 16), (6, 'mas1_mision', 14), (7, 'extra_facil', 5),
             (8, 'extra_dificil', 16), (17, 'trebol', 16), (31, 'hora_feliz', 12), (32, 'drp_suerte', 16), (33, 'drp_bolsillo', 12),
             (34, 'drp_olfato', 14), (35, 'drp_trebol', 19), (36, 'bt_mazo', 12), (37, 'bt_calc', 14), (38, 'bt_miso', 14),
             (39, 'bt_dango', 12), (40, 'bt_imo', 14), (41, 'bt_hokage', 19), (42, 'bt_bento', 16), (43, 'bt_linterna', 9),
             (44, 'bt_cliente', 9)) v(id, efecto, puntos)
where k.id = v.id and k.efecto = v.efecto and k.puntos is distinct from v.puntos;
-- Los objetos de botín que vencieron antes de tiempo (Edgar, 13/12: «Devolverles los objetos sin vencer»): por un error duraban
-- solo el día de la compra en vez de 3. Vuelven sin fecha límite; si el bolso de esa maid ya está lleno, quedan afuera (ella
-- elige cuál poner) y un aviso en su tablet le cuenta.
do $$
declare c record;
begin
  for c in select x.id, x.employee_id, k.nombre from public.com_compras x join public.com_catalogo k on k.id = x.comodin_id
           where x.efecto like 'bt\_%' and not x.usado and x.hasta = x.desde and x.hasta < public.mis_hoy()
           order by x.id loop
    update public.com_compras set hasta = public.com_sin_fin(),
      fuera = public.com_ocupados(c.employee_id, public.mis_hoy()) >= public.com_espacios_de(c.employee_id)
    where id = c.id;
    insert into public.com_avisos (employee_id, icono, texto)
    values (c.employee_id, '🎁', 'Te devolvimos tu ' || c.nombre || ': por un error duró menos de lo que decía. Ahora no vence.');
  end loop;
end $$;
