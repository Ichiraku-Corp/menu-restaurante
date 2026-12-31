-- Cámaras: Nex mira por las cámaras del local.
--  · El grabador (NVR) está en la red del local. Nadie desde internet llega a él: solo la laptop de caja
--    (el puente), con un usuario de solo lectura del grabador cuya clave vive en config.json de la laptop.
--  · Nex (o el dueño desde Gestión) pide una foto: cam_pedir_foto. El puente la ve en cam_pendientes,
--    la toma, la sube al bucket privado «camaras» y avisa con cam_foto_lista. Nex la mira y anota lo que vio.
--  · Una cámara puede revisarse sola cada cierto tiempo (revisar_cada_min), solo con la caja abierta: el puente toma la
--    foto y Nex la mira.
--  · Las fotos se borran solas a los 7 días (las que tienen una alerta, a los 30).
--  · Todo queda quieto hasta que se carguen las cámaras en Gestión › Ajustes › Cámaras.

create table if not exists public.cam_camaras (
  id bigint generated always as identity primary key,
  nombre text not null check (length(trim(nombre)) between 2 and 40),
  area text not null default 'otra' check (area in ('cocina', 'caja', 'salon', 'despensa', 'otra')),
  canal int not null unique check (canal between 1 and 64),
  activa boolean not null default true,
  solo_dueno boolean not null default true,  -- falso: el personal también puede pedirle a Nex que mire por ella
  que_mirar text not null default '' check (length(que_mirar) <= 300),
  revisar_cada_min int check (revisar_cada_min is null or revisar_cada_min between 15 and 1440),
  creada_at timestamptz not null default now()
);
create table if not exists public.cam_fotos (
  id bigint generated always as identity primary key,
  camara_id bigint not null references public.cam_camaras(id) on delete cascade,
  motivo text not null default 'nex' check (motivo in ('nex', 'prueba', 'revision')),
  detalle text not null default 'normal' check (detalle in ('normal', 'alto')),
  pedida_por text not null default '',
  pedida_at timestamptz not null default now(),
  lista_at timestamptz,
  path text,
  bytes int,
  error text,
  borrada_at timestamptz
);
create index if not exists cam_fotos_pendientes on public.cam_fotos (pedida_at) where lista_at is null and error is null;
create index if not exists cam_fotos_camara on public.cam_fotos (camara_id, pedida_at desc);
create table if not exists public.cam_observaciones (
  id bigint generated always as identity primary key,
  camara_id bigint references public.cam_camaras(id) on delete cascade,
  foto_id bigint references public.cam_fotos(id) on delete set null,
  at timestamptz not null default now(),
  pregunta text not null default '',
  resumen text not null,
  alerta boolean not null default false,
  por text not null default ''
);
create index if not exists cam_obs_camara on public.cam_observaciones (camara_id, at desc);
create index if not exists cam_obs_foto on public.cam_observaciones (foto_id);
-- Lo que Nex contó en la foto (31/12): en el salón {"personas", "mesas_ocupadas", "clientes_esperando"} y en la cocina
-- {"platos_en_pase", "personas_trabajando"}. Lo que la foto no mostraba claro queda null: Nex no adivina. Sin números, null.
alter table public.cam_observaciones add column if not exists numeros jsonb;
create index if not exists cam_obs_numeros on public.cam_observaciones (at) where numeros is not null;
alter table public.cam_camaras enable row level security;
alter table public.cam_fotos enable row level security;
alter table public.cam_observaciones enable row level security;
revoke all on public.cam_camaras, public.cam_fotos, public.cam_observaciones from anon, authenticated;

-- Bucket privado: el puente sube y borra lo suyo; el dueño ve; nadie más.
insert into storage.buckets (id, name, public) values ('camaras', 'camaras', false) on conflict (id) do nothing;
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'storage' and table_name = 'buckets' and column_name = 'file_size_limit') then
    execute $q$update storage.buckets set file_size_limit = 5242880, allowed_mime_types = array['image/jpeg'] where id = 'camaras'$q$;
  end if;
end $$;
drop policy if exists "camaras puente sube" on storage.objects;
create policy "camaras puente sube" on storage.objects for insert to authenticated
  with check (bucket_id = 'camaras' and coalesce(public.staff_role(), '') = 'impresora');
drop policy if exists "camaras ver" on storage.objects;
create policy "camaras ver" on storage.objects for select to authenticated
  using (bucket_id = 'camaras' and (coalesce(public.staff_role(), '') = 'impresora' or public.can_manage()));
drop policy if exists "camaras puente borra" on storage.objects;
create policy "camaras puente borra" on storage.objects for delete to authenticated
  using (bucket_id = 'camaras' and coalesce(public.staff_role(), '') = 'impresora');

-- Pedir una foto (Nex con la service_role, o el dueño desde Gestión). Si hay una de hace menos de 15 s, sirve esa.
create or replace function public.cam_pedir_foto(p_camara bigint, p_motivo text default 'nex', p_detalle text default 'normal', p_por text default '')
returns bigint language plpgsql security definer set search_path = public as $$
declare c record; fid bigint; det text := case when p_detalle = 'alto' then 'alto' else 'normal' end;
begin
  if not (coalesce(auth.jwt() ->> 'role', '') = 'service_role' or public.can_manage()) then raise exception 'Sin permiso'; end if;
  select * into c from public.cam_camaras where id = p_camara;
  if c.id is null or not c.activa then raise exception 'Esa cámara no existe o está apagada'; end if;
  select id into fid from public.cam_fotos
   where camara_id = c.id and error is null and borrada_at is null and (detalle = det or detalle = 'alto')
     and ((lista_at > now() - interval '15 seconds' and path is not null) or (lista_at is null and pedida_at > now() - interval '30 seconds'))
   order by id desc limit 1;
  if fid is not null then return fid; end if;
  if (select count(*) from public.cam_fotos where pedida_at > now() - interval '1 hour' and motivo <> 'revision') >= 60 then
    raise exception 'Ya se pidieron 60 fotos en la última hora: espera un poco';
  end if;
  insert into public.cam_fotos (camara_id, motivo, detalle, pedida_por)
  values (c.id, case when p_motivo in ('nex', 'prueba', 'revision') then p_motivo else 'nex' end, det, left(coalesce(p_por, ''), 60))
  returning id into fid;
  return fid;
end $$;

-- El puente: qué fotos tomar ahora. Anota que el puente está vivo (y cómo tiene configurado el grabador),
-- vence lo que nadie tomó en 2 minutos y agrega las revisiones automáticas que tocan.
create or replace function public.cam_pendientes(p_estado jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c record; r jsonb;
begin
  if coalesce(public.staff_role(), '') <> 'impresora' then raise exception 'Sin permiso'; end if;
  if p_estado is not null and jsonb_typeof(p_estado) = 'object' then
    insert into public.pos_kv (key, value, updated_at) values ('camaras_estado', (p_estado - 'clave' - 'password') || jsonb_build_object('at', now()), now())
    on conflict (key) do update set value = excluded.value, updated_at = now();
  end if;
  update public.cam_fotos set error = 'El puente no la tomó a tiempo', lista_at = now()
   where lista_at is null and error is null and pedida_at < now() - interval '2 minutes';
  -- La revisión automática solo con la caja abierta (31/12): con el local cerrado no hay nada que contar y cada
  -- revisión le cuesta a Nex
  if exists (select 1 from public.pos_sessions where status = 'abierta') then
    for c in select * from public.cam_camaras where activa and revisar_cada_min is not null loop
      if not exists (select 1 from public.cam_fotos f where f.camara_id = c.id and f.motivo = 'revision'
                      and f.pedida_at > now() - make_interval(mins => c.revisar_cada_min)) then
        insert into public.cam_fotos (camara_id, motivo, pedida_por) values (c.id, 'revision', 'automática');
      end if;
    end loop;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'canal', k.canal, 'detalle', f.detalle, 'camara', k.nombre, 'motivo', f.motivo) order by f.id), '[]'::jsonb) into r
    from (select * from public.cam_fotos where lista_at is null and error is null order by id limit 8) f
    join public.cam_camaras k on k.id = f.camara_id;
  return r;
end $$;

-- El puente avisa que la foto está (o por qué no se pudo).
create or replace function public.cam_foto_lista(p_id bigint, p_path text, p_bytes int default null, p_error text default '')
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(public.staff_role(), '') <> 'impresora' then raise exception 'Sin permiso'; end if;
  if coalesce(p_error, '') <> '' then
    update public.cam_fotos set error = left(p_error, 200), lista_at = now() where id = p_id and lista_at is null;
    return;
  end if;
  if coalesce(p_path, '') !~ ('^[0-9]{4}-[0-9]{2}/' || p_id || '-[0-9a-f]{8,32}\.jpg$') then raise exception 'Ruta de foto no válida'; end if;
  update public.cam_fotos set path = p_path, bytes = p_bytes, lista_at = now() where id = p_id and lista_at is null;
  if not found then raise exception 'Esa foto ya no está pendiente'; end if;
end $$;

-- Limpieza: qué fotos ya se pueden borrar (7 días; 30 si Nex vio algo para alertar) y anotarlas como borradas.
create or replace function public.cam_viejas()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'path', x.path)), '[]'::jsonb) from (
    select f.id, f.path from public.cam_fotos f
     where f.path is not null and f.borrada_at is null and f.pedida_at < now() - interval '7 days'
       and coalesce(public.staff_role(), '') = 'impresora'
       and not exists (select 1 from public.cam_observaciones o where o.foto_id = f.id and o.alerta and f.pedida_at > now() - interval '30 days')
     order by f.id limit 100) x
$$;
create or replace function public.cam_borradas(p_ids bigint[])
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if coalesce(public.staff_role(), '') <> 'impresora' then raise exception 'Sin permiso'; end if;
  update public.cam_fotos set borrada_at = now(), path = null where id = any (p_ids) and borrada_at is null;
  get diagnostics n = row_count;
  return n;
end $$;

-- Nex anota lo que vio (con la service_role) y, en el salón y la cocina, lo que contó (p_numeros, 31/12: solo esos cinco números,
-- enteros de 0 a 999; cualquier otro valor queda null). Sin p_numeros, como antes.
drop function if exists public.cam_anotar(bigint, text, text, boolean, text);
create or replace function public.cam_anotar(p_foto bigint, p_pregunta text, p_resumen text, p_alerta boolean default false, p_por text default '',
                                             p_numeros jsonb default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare oid bigint; nums jsonb;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then raise exception 'Sin permiso'; end if;
  if jsonb_typeof(p_numeros) = 'object' then
    select nullif(coalesce(jsonb_object_agg(k, case when jsonb_typeof(p_numeros -> k) <> 'number' then null
                                                    when (p_numeros ->> k)::numeric between 0 and 999 and (p_numeros ->> k)::numeric % 1 = 0
                                                      then to_jsonb((p_numeros ->> k)::numeric::int) end), '{}'::jsonb), '{}'::jsonb)
      into nums
      from unnest(array['personas', 'mesas_ocupadas', 'clientes_esperando', 'platos_en_pase', 'personas_trabajando']) k
     where p_numeros ? k;
  end if;
  insert into public.cam_observaciones (camara_id, foto_id, pregunta, resumen, alerta, por, numeros)
  values ((select camara_id from public.cam_fotos where id = p_foto), p_foto, left(coalesce(p_pregunta, ''), 300), left(coalesce(p_resumen, ''), 2000),
          coalesce(p_alerta, false), left(coalesce(p_por, ''), 60), nums)
  returning id into oid;
  return oid;
end $$;

-- Gestión › Ajustes › Cámaras: las cámaras, su última foto, lo último que vio Nex y si el puente ya ve el grabador.
create or replace function public.gestion_camaras()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  return jsonb_build_object(
    'camaras', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nombre', c.nombre, 'area', c.area, 'canal', c.canal, 'activa', c.activa,
                  'solo_dueno', c.solo_dueno, 'que_mirar', c.que_mirar, 'revisar_cada_min', c.revisar_cada_min,
                  'ultima', (select jsonb_build_object('id', f.id, 'path', f.path, 'lista_at', f.lista_at, 'error', f.error)
                               from public.cam_fotos f where f.camara_id = c.id and (f.path is not null or f.error is not null)
                              order by f.id desc limit 1)) order by c.canal), '[]'::jsonb) from public.cam_camaras c),
    'estado', (select value from public.pos_kv where key = 'camaras_estado'),
    'observaciones', (select coalesce(jsonb_agg(x order by x.at desc), '[]'::jsonb) from (
                        select o.at, o.resumen, o.alerta, o.pregunta, c.nombre camara from public.cam_observaciones o
                          left join public.cam_camaras c on c.id = o.camara_id order by o.at desc limit 20) x),
    'fotos_hoy', (select count(*) from public.cam_fotos where pedida_at > date_trunc('day', now() at time zone 'America/Caracas') at time zone 'America/Caracas'));
end $$;

create or replace function public.gestion_camara_guardar(p_id bigint, p_nombre text, p_area text, p_canal int, p_activa boolean,
  p_solo_dueno boolean, p_que_mirar text, p_revisar_cada_min int)
returns bigint language plpgsql security definer set search_path = public as $$
declare cid bigint;
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  if length(trim(coalesce(p_nombre, ''))) < 2 then raise exception 'Escribe el nombre de la cámara'; end if;
  if p_canal is null or p_canal not between 1 and 64 then raise exception 'El canal va del 1 al 64 (el número de la cámara en el grabador)'; end if;
  if p_revisar_cada_min is not null and p_revisar_cada_min not between 15 and 1440 then raise exception 'La revisión automática va de 15 minutos a 24 horas'; end if;
  if exists (select 1 from public.cam_camaras where canal = p_canal and id is distinct from p_id) then raise exception 'Ya hay una cámara en el canal %', p_canal; end if;
  if p_id is null then
    insert into public.cam_camaras (nombre, area, canal, activa, solo_dueno, que_mirar, revisar_cada_min)
    values (trim(p_nombre), case when p_area in ('cocina', 'caja', 'salon', 'despensa') then p_area else 'otra' end, p_canal, coalesce(p_activa, true),
            coalesce(p_solo_dueno, true), left(trim(coalesce(p_que_mirar, '')), 300), p_revisar_cada_min)
    returning id into cid;
  else
    update public.cam_camaras set nombre = trim(p_nombre), area = case when p_area in ('cocina', 'caja', 'salon', 'despensa') then p_area else 'otra' end,
      canal = p_canal, activa = coalesce(p_activa, true), solo_dueno = coalesce(p_solo_dueno, true), que_mirar = left(trim(coalesce(p_que_mirar, '')), 300),
      revisar_cada_min = p_revisar_cada_min
    where id = p_id returning id into cid;
    if cid is null then raise exception 'Cámara no encontrada'; end if;
  end if;
  return cid;
end $$;

create or replace function public.gestion_camara_borrar(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  delete from public.cam_camaras where id = p_id;
end $$;

-- Lo que ven las cámaras, en números (31/12; Gestión › Ajustes › Cámaras y la herramienta indicadores_camaras de Nex). Por cámara del
-- salón y de la cocina, y por hora del día: mesas ocupadas, clientes y clientes esperando mesa, platos esperando en el pase; el
-- momento más lleno, y las veces que la cámara vio más mesas ocupadas que mesas con la cuenta abierta en la caja en ese momento.
--  · El salón de una cámara es el de las mesas de la caja (Tokio, Edo…) que nombra la cámara o, si no, su «qué mirar».
--    Sin salón, la cámara cuenta las mesas pero no se compara con la caja.
--  · Mesas con cuenta en ese momento: los pedidos de mesa de ese salón abiertos antes de la foto y no cerrados (ni cobrados ni
--    anulados) todavía. Un pedido que se cambió de mesa cuenta en la mesa donde quedó.
--  · Días del turno, como la caja (lo de antes de las 6 a. m. es del día anterior). Sin fechas: los últimos 7 días con hoy.
--    Hasta 92 días de una vez.
-- Solo el dueño con los dos pasos, o Nex (service_role).
create or replace function public.cam_indicadores(p_desde date default null, p_hasta date default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  hoy date := public.pos_dia_turno(now());
  d1 date := least(coalesce(p_hasta, hoy), hoy);
  d0 date := least(coalesce(p_desde, d1 - 6), hoy);
  t0 timestamptz; t1 timestamptz; r jsonb;
begin
  if not public.can_manage_or_service() then raise exception 'Sin permiso'; end if;
  if d0 > d1 then select d1, d0 into d0, d1; end if;
  d0 := greatest(d0, d1 - 91);
  t0 := public.pos_turno_desde(d0); t1 := public.pos_turno_desde(d1 + 1);
  with cam as (
    select c.id, c.nombre, c.area, c.activa, c.revisar_cada_min,
           case when c.area = 'salon' then (
             select a.area from (select distinct area from public.pos_tables where active) a, (values (0, c.nombre), (1, c.que_mirar)) v(k, txt)
              where regexp_replace(public.pos_fold(a.area), '[^a-z0-9]+', '', 'g') <> ''
                and ' ' || regexp_replace(public.pos_fold(v.txt), '[^a-z0-9]+', ' ', 'g') || ' '
                    like '% ' || trim(regexp_replace(public.pos_fold(a.area), '[^a-z0-9]+', ' ', 'g')) || ' %'
              order by v.k, length(a.area) desc limit 1) end salon
      from public.cam_camaras c where c.area in ('salon', 'cocina')
  ), x as (
    select o.id, o.camara_id, cam.salon, coalesce(f.lista_at, o.at) t, left(o.resumen, 240) resumen,
           case when f.borrada_at is null then f.path end foto,
           (o.numeros ->> 'personas')::int personas, (o.numeros ->> 'mesas_ocupadas')::int mesas, (o.numeros ->> 'clientes_esperando')::int esperando,
           (o.numeros ->> 'platos_en_pase')::int platos, (o.numeros ->> 'personas_trabajando')::int trabajando
      from public.cam_observaciones o join cam on cam.id = o.camara_id left join public.cam_fotos f on f.id = o.foto_id
     where o.numeros is not null and o.at >= t0 and coalesce(f.lista_at, o.at) >= t0 and coalesce(f.lista_at, o.at) < t1
  ), ev as (
    -- Las cuentas de mesa de cada salón: +1 al abrirse y −1 al cerrarse (cobrada o anulada)
    select tt.area salon, p.opened_at t, 1 d from public.pos_orders p join public.pos_tables tt on tt.id = p.table_id
     where p.opened_at < t1 and (p.closed_at is null or p.closed_at >= t0)
    union all
    select tt.area, p.closed_at, -1 from public.pos_orders p join public.pos_tables tt on tt.id = p.table_id
     where p.opened_at < t1 and p.closed_at >= t0
  ), cc as (
    -- Cuántas estaban abiertas en el momento de cada foto (la que se cierra justo a esa hora ya no cuenta; la que se abre, sí)
    select w.id, w.abiertas from (
      select s.id, sum(s.d) over (partition by s.salon order by s.t, s.k rows unbounded preceding) abiertas
        from (select ev.salon, ev.t, ev.d, case when ev.d < 0 then 0 else 1 end k, null::bigint id from ev
              union all
              select x.salon, x.t, 0, 2, x.id from x where x.salon is not null and x.mesas is not null) s) w
     where w.id is not null
  ), y as (
    select x.*, x.t at time zone 'America/Caracas' tl, cc.abiertas con_cuenta from x left join cc on cc.id = x.id
  )
  select jsonb_build_object(
    'hoy', hoy, 'desde', d0, 'hasta', d1, 'dias', d1 - d0 + 1, 'lecturas', (select count(*) from y),
    'camaras', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'nombre', c.nombre, 'area', c.area, 'salon', c.salon, 'revisar_cada_min', c.revisar_cada_min,
        'mesas_total', case when c.salon is not null then (select count(*) from public.pos_tables t where t.area = c.salon and t.active) end,
        'lecturas', (select count(*) from y where y.camara_id = c.id),
        'veces_sin_cuenta', case when c.salon is not null then (select count(*) from y where y.camara_id = c.id and y.mesas > y.con_cuenta) end,
        'horas', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('hora', g.h, 'lecturas', g.n,
                      'mesas_ocupadas', g.mesas, 'mesas_ocupadas_max', g.mesas_max, 'personas', g.personas, 'personas_max', g.personas_max,
                      'clientes_esperando', g.esperando, 'clientes_esperando_max', g.esperando_max, 'mesas_con_cuenta', g.con_cuenta,
                      'veces_sin_cuenta', g.sin_cuenta, 'platos_en_pase', g.platos, 'platos_en_pase_max', g.platos_max,
                      'personas_trabajando', g.trabajando)) order by (g.h + 18) % 24), '[]'::jsonb)
                    from (select extract(hour from y.tl)::int h, count(*) n,
                                 round(avg(y.mesas), 1) mesas, max(y.mesas) mesas_max, round(avg(y.personas), 1) personas, max(y.personas) personas_max,
                                 round(avg(y.esperando), 1) esperando, max(y.esperando) esperando_max, round(avg(y.con_cuenta), 1) con_cuenta,
                                 case when c.salon is not null then count(*) filter (where y.mesas > y.con_cuenta) end sin_cuenta,
                                 round(avg(y.platos), 1) platos, max(y.platos) platos_max, round(avg(y.trabajando), 1) trabajando
                            from y where y.camara_id = c.id group by 1) g),
        -- El momento más lleno (la primera vez que llegó a lo máximo): más mesas ocupadas en el salón, más platos en el pase
        'mas_lleno', (select jsonb_strip_nulls(jsonb_build_object('at', y.t, 'dia', public.pos_dia_turno(y.t), 'hora', to_char(y.tl, 'HH24:MI'),
                         'mesas_ocupadas', y.mesas, 'personas', y.personas, 'clientes_esperando', y.esperando, 'platos_en_pase', y.platos))
                        from y where y.camara_id = c.id and coalesce(y.mesas, y.platos) is not null
                       order by coalesce(y.mesas, y.platos) desc, y.personas desc nulls last, y.t limit 1),
        'mas_esperando', (select jsonb_build_object('at', y.t, 'dia', public.pos_dia_turno(y.t), 'hora', to_char(y.tl, 'HH24:MI'), 'clientes_esperando', y.esperando)
                            from y where y.camara_id = c.id and y.esperando > 0 order by y.esperando desc, y.t limit 1)
      ) order by c.area desc, c.nombre) from cam c where c.activa or exists (select 1 from y where y.camara_id = c.id)), '[]'::jsonb),
    'sin_cuenta', coalesce((select jsonb_agg(jsonb_build_object('at', z.t, 'dia', public.pos_dia_turno(z.t), 'hora', to_char(z.tl, 'HH24:MI'),
                      'camara', z.nombre, 'salon', z.salon, 'mesas_ocupadas', z.mesas, 'mesas_con_cuenta', z.con_cuenta, 'diferencia', z.mesas - z.con_cuenta,
                      'resumen', z.resumen, 'foto', z.foto) order by z.t desc)
                    from (select y.*, cam.nombre from y join cam on cam.id = y.camara_id where y.mesas > y.con_cuenta order by y.t desc limit 30) z), '[]'::jsonb),
    'sin_cuenta_total', (select count(*) from y where y.mesas > y.con_cuenta)
  ) into r;
  return r;
end $$;

do $$
declare f text;
begin
  foreach f in array array['cam_pedir_foto(bigint, text, text, text)', 'cam_pendientes(jsonb)', 'cam_foto_lista(bigint, text, integer, text)', 'cam_viejas()',
                           'cam_borradas(bigint[])', 'cam_anotar(bigint, text, text, boolean, text, jsonb)', 'gestion_camaras()',
                           'gestion_camara_guardar(bigint, text, text, integer, boolean, boolean, text, integer)', 'gestion_camara_borrar(bigint)',
                           'cam_indicadores(date, date)'] loop
    execute format('revoke execute on function public.%s from anon, public', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
