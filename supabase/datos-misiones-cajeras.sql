-- ============================================================================
-- Misiones de caja que dependen de la cajera (auditoría del 25/11, e3; aprobado por el dueño)
-- DATOS PARA PRODUCCIÓN (el despliegue no lo corre; 99-arr-shibu.sql lo prueba en una transacción que se deshace): agrega
-- las #108 a #113 al catálogo si no están y las prende para las cajeras UNA SOLA VEZ (queda la marca «misiones_cajeras» en
-- pos_kv): si después Gestión apaga alguna, volver a correrlo no la prende otra vez.
-- Antes hay que aplicar la versión de misiones.sql que mide «cobradas» y «cobradas_datos» (si no, se detiene sin hacer nada).
-- Desde el día siguiente salen en el sorteo de las cajeras (las de hoy ya están elegidas).
-- ============================================================================
do $$
begin
  if exists (select 1 from public.pos_kv where key = 'misiones_cajeras') then
    raise notice 'Las misiones de caja ya estaban (marca «misiones_cajeras»): no se cambió nada';
    return;
  end if;
  if not (public.mis_tipo_medible('cobradas') and public.mis_tipo_medible('cobradas_datos')) then
    raise exception 'Primero aplica misiones.sql: esta base todavía no mide las misiones de caja nuevas';
  end if;
  insert into public.mis_catalogo (numero, texto, nivel, dias, tipo, params, para) values
    (108, 'Cobra 12 cuentas en el turno', 1, 'todos', 'cobradas', '{"n": 12}', 'cajeras'),
    (109, 'Cobra 4 pedidos para llevar', 1, 'todos', 'cobradas', '{"n": 4, "kind": "llevar"}', 'cajeras'),
    (110, 'Cobra 20 cuentas en el turno', 2, 'todos', 'cobradas', '{"n": 20}', 'cajeras'),
    (111, 'Anota los datos del cliente en 15 cuentas que cobres', 2, 'todos', 'cobradas', '{"n": 15, "cliente": true}', 'cajeras'),
    (112, 'Cobra 30 cuentas en el turno', 3, 'fuertes', 'cobradas', '{"n": 30}', 'cajeras'),
    (113, 'Datos del cliente en 9 de cada 10 cuentas que cobres (mínimo 15)', 3, 'todos', 'cobradas_datos', '{"pct": 90, "minimo": 15}', 'cajeras')
  on conflict (numero) do nothing;
  update public.mis_catalogo set activa = true, para = 'cajeras', updated_at = now() where numero between 108 and 113;
  insert into public.pos_kv (key, value) values ('misiones_cajeras', jsonb_build_object('fecha', current_date, 'auditoria', '2026-11-25 e3'));
  raise notice 'Listo: 6 misiones de caja prendidas para las cajeras (#108 a #113)';
end $$;

-- Para revisar después:
-- select numero, texto, nivel, dias, tipo, params, para, activa from public.mis_catalogo where numero between 108 and 113 order by numero;
