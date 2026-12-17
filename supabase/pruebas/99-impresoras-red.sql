-- Impresoras por la red dichas desde la base (17/12): la laptop (cuenta impresora) lee qué impresora usar por su IP y cuenta
-- dónde responde una; las tablets y la carta pública no pueden.
\set ON_ERROR_STOP 1
\set QUIET 1
delete from public.pos_kv where key in ('impresoras_red', 'impresoras_sondeo');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select prueba.ok(public.pos_bridge_printers() = '{}'::jsonb, 'sin nada dicho, la laptop usa las impresoras de config.json');
reset role;
insert into public.pos_kv (key, value) values ('impresoras_red', '{"cocina": {"ip": "192.168.1.15", "port": 9100}, "buscar": ["192.168.1.15"]}');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
select prueba.ok(public.pos_bridge_printers() -> 'cocina' ->> 'ip' = '192.168.1.15', 'la laptop lee la dirección de la impresora de cocina');
select prueba.ok(public.pos_bridge_printers('{"probadas": 1, "responden": ["192.168.1.15"]}') ? 'buscar', 'al contar lo que encontró, recibe igual lo que debe usar');
reset role;
select prueba.ok((select value -> 'responden' ->> 0 from public.pos_kv where key = 'impresoras_sondeo') = '192.168.1.15', 'lo que encontró queda guardado');
select prueba.ok((select (value ->> 'recibido')::timestamptz > now() - interval '1 minute' from public.pos_kv where key = 'impresoras_sondeo'), 'con la hora en que llegó');
set role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","email":"puente@prueba.test"}', false);
do $$ begin
  perform public.pos_bridge_printers('[1, 2]');
  raise exception 'debía fallar';
exception when others then
  if sqlerrm <> 'Informe de impresoras no válido' then raise; end if;
end $$;
select prueba.ok(true, 'un informe que no es un objeto se rechaza');
select set_config('request.jwt.claims', '{"role":"authenticated","email":"tablet@prueba.test"}', false);
do $$ begin
  perform public.pos_bridge_printers();
  raise exception 'debía fallar';
exception when others then
  if sqlerrm <> 'Sin permiso' then raise; end if;
end $$;
select prueba.ok(true, 'una tablet de sala no puede leerla');
reset role;
select set_config('request.jwt.claims', '', false);
select prueba.ok(not has_function_privilege('anon', 'public.pos_bridge_printers(jsonb)', 'execute'), 'la carta pública no puede llamarla');
delete from public.pos_kv where key in ('impresoras_red', 'impresoras_sondeo');
\echo 'TODAS LAS PRUEBAS DE IMPRESORAS POR LA RED PASARON'
