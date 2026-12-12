-- Rol fijo en el juego (Edgar, 12/12): una sola vez al publicar la Parte 2, cada persona queda con el rol que el sistema ya le
-- daba por su cargo (Maid, Caja o Sin misiones), así nada cambia hasta que se edite en Gestión › Equipo. No toca a quien ya
-- tiene rol. Se puede volver a correr.
update public.employees e set rol_juego = case
    when coalesce(e.juega_misiones, coalesce(e.job_title, '') ~* '^\s*(maid|meser|cajer)')
      then case when coalesce(e.job_title, '') ~* '^\s*caj' then 'caja' else 'maid' end
    else 'ninguno' end
where e.rol_juego is null;
