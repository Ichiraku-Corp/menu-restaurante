-- Caras del personal (2/12): Nex reconoce en la tablet de cocina quién le habla y, cuando se instale, la cámara de la
-- caja confirma quién pone el PIN. Solo personal que firmó la hoja «Permiso de reconocimiento facial» (aprobada por
-- Edgar el 2/12). La hoja tiene dos casillas, Nex y caja, por eso hay dos fechas de permiso.
--  · La tablet saca en el navegador los rasgos de la cara (un vector de números, no la foto) y la base los compara.
--    Los rasgos guardados nunca salen de la base: ninguna función los devuelve.
--  · Los rasgos se borran solos el día que la persona sale (desactivada o con fecha de salida pasada) o retira los dos
--    permisos. El registro de reconocimientos (sin caras) se borra a los 30 días.
--  · Clientes: nunca. Nada aquí guarda ni compara caras de clientes.

alter table public.employees add column if not exists cara_permiso_nex date;   -- firmó el permiso para Nex (cocina)
alter table public.employees add column if not exists cara_permiso_caja date;  -- firmó el permiso para la cámara de la caja

create table if not exists public.emp_caras (
  id bigint generated always as identity primary key,
  employee_id bigint not null references public.employees(id) on delete cascade,
  modelo text not null check (modelo ~ '^[a-z0-9-]{2,40}$'),
  rasgos real[] not null check (array_ndims(rasgos) = 1 and array_length(rasgos, 1) between 64 and 1024),
  creada_at timestamptz not null default now()
);
create index if not exists emp_caras_emp on public.emp_caras (employee_id);

-- Cada reconocimiento (sin la cara): quién y cuándo, y qué tan parecido. Sirve para afinar el umbral.
create table if not exists public.cara_registro (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  lugar text not null check (lugar in ('nex', 'caja')),
  resultado text not null check (resultado in ('ok', 'dudoso', 'nadie')),
  employee_id bigint references public.employees(id) on delete set null,
  distancia real,
  segunda real
);
create index if not exists cara_registro_at on public.cara_registro (at);

-- Códigos para registrar la cara en la tablet de cocina: se guarda solo su huella (sha256 con sal), nunca el código.
create table if not exists public.cara_codigos (
  id bigint generated always as identity primary key,
  employee_id bigint not null references public.employees(id) on delete cascade,
  sal text not null,
  codigo_hash text not null,
  creado_at timestamptz not null default now(),
  vence_at timestamptz not null,
  usado_at timestamptz,
  fallos int not null default 0
);

alter table public.emp_caras enable row level security;
alter table public.cara_registro enable row level security;
alter table public.cara_codigos enable row level security;
revoke all on public.emp_caras, public.cara_registro, public.cara_codigos from anon, authenticated;

-- Umbral: distancia máxima entre dos caras de la misma persona (modelo de 128 números: lo usual es 0,6; aquí más
-- estricto). Margen: si la segunda persona más parecida está casi igual de cerca, no se adivina («dudoso»).
-- Se pueden cambiar con pos_kv 'cara_ajustes', por ejemplo {"umbral": 0.45}.
create or replace function public.cara_ajustes() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('umbral', 0.5, 'margen', 0.06) || coalesce((select value from public.pos_kv where key = 'cara_ajustes'), '{}'::jsonb)
$$;

-- Quién puede ser reconocido en un lugar: activa, sin salida pasada y con el permiso de ese lugar firmado.
create or replace function public.cara_habilitada(e public.employees, p_lugar text) returns boolean
language sql stable set search_path = public as $$
  select coalesce(e.active, false) and (e.end_date is null or e.end_date >= (now() at time zone 'America/Caracas')::date)
     and case p_lugar when 'nex' then e.cara_permiso_nex is not null when 'caja' then e.cara_permiso_caja is not null else false end
$$;

create or replace function public.cara_distancia(a real[], b real[]) returns double precision
language sql immutable strict set search_path = public as $$
  select case when array_length(a, 1) = array_length(b, 1) then sqrt(sum(power(x - y, 2))) end from unnest(a, b) t(x, y)
$$;

create or replace function public.cara_vector_ok(v real[]) returns boolean
language sql immutable set search_path = public as $$
  select v is not null and array_ndims(v) = 1 and coalesce(array_length(v, 1), 0) between 64 and 1024
     and not exists (select 1 from unnest(v) x where x is null or x = 'NaN'::real or abs(x) > 100)
$$;

-- Borra los rasgos de quien ya no puede ser reconocida en ningún lugar, y el registro de más de 30 días.
create or replace function public.cara_limpiar() returns void
language sql security definer set search_path = public as $$
  delete from public.emp_caras c using public.employees e
   where e.id = c.employee_id and not (public.cara_habilitada(e, 'nex') or public.cara_habilitada(e, 'caja'));
  delete from public.cara_registro where at < now() - interval '30 days';
  delete from public.cara_codigos where creado_at < now() - interval '1 day';
$$;

-- Al desactivar a alguien, ponerle salida o quitarle los dos permisos, su cara se borra en el acto.
create or replace function public.cara_tras_cambio_emp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not (public.cara_habilitada(new, 'nex') or public.cara_habilitada(new, 'caja')) then
    delete from public.emp_caras where employee_id = new.id;
  end if;
  return null;
end $$;
drop trigger if exists cara_tras_cambio_emp on public.employees;
create trigger cara_tras_cambio_emp after update of active, end_date, cara_permiso_nex, cara_permiso_caja on public.employees
  for each row execute function public.cara_tras_cambio_emp();

-- Gestión: quién firmó cada parte del permiso y si su cara está registrada (nunca los rasgos).
create or replace function public.gestion_caras() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  perform public.cara_limpiar();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'nombre', e.name, 'activo', e.active,
            'permiso_nex', e.cara_permiso_nex, 'permiso_caja', e.cara_permiso_caja,
            'muestras', (select count(*) from public.emp_caras c where c.employee_id = e.id),
            'registrada_at', (select max(c.creada_at) from public.emp_caras c where c.employee_id = e.id),
            'ultimo_reconocimiento', (select max(r.at) from public.cara_registro r where r.employee_id = e.id and r.resultado = 'ok'))
            order by e.name), '[]'::jsonb)
          from public.employees e
          where e.active or e.cara_permiso_nex is not null or e.cara_permiso_caja is not null);
end $$;

-- El dueño anota la fecha en que la persona firmó cada parte del permiso (vacío = no firmó o lo retiró).
create or replace function public.gestion_cara_permiso(p_emp bigint, p_nex date, p_caja date) returns void
language plpgsql security definer set search_path = public as $$
declare hoy date := (now() at time zone 'America/Caracas')::date;
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  if p_nex > hoy or p_caja > hoy then raise exception 'La fecha del permiso no puede ser futura'; end if;
  update public.employees set cara_permiso_nex = p_nex, cara_permiso_caja = p_caja where id = p_emp;
  if not found then raise exception 'Persona no encontrada'; end if;
end $$;

-- Registrar la cara: de 3 a 8 muestras tomadas seguidas. Reemplaza las anteriores. Revisa que las muestras sean de una
-- misma cara y que esa cara no esté ya registrada a nombre de otra persona. (Interna: la llaman el dueño desde Gestión
-- o la tablet de cocina con el código que dio el dueño.)
create or replace function public.cara_guardar_muestras(p_emp bigint, p_modelo text, p_muestras jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare e public.employees; aj jsonb := public.cara_ajustes(); m jsonb; v real[]; largo int; n int := 0; peor double precision; otra record;
begin
  select * into e from public.employees where id = p_emp;
  if e.id is null then raise exception 'Persona no encontrada'; end if;
  if not (public.cara_habilitada(e, 'nex') or public.cara_habilitada(e, 'caja')) then
    raise exception 'Primero anota la fecha del permiso firmado (y la persona tiene que estar activa)';
  end if;
  if coalesce(p_modelo, '') !~ '^[a-z0-9-]{2,40}$' then raise exception 'Modelo no válido'; end if;
  if jsonb_typeof(p_muestras) is distinct from 'array' or jsonb_array_length(p_muestras) not between 3 and 8 then
    raise exception 'Hacen falta de 3 a 8 muestras de la cara';
  end if;
  delete from public.emp_caras where employee_id = e.id;
  for m in select value from jsonb_array_elements(p_muestras) loop
    if jsonb_typeof(m) <> 'array' or exists (select 1 from jsonb_array_elements(m) x where jsonb_typeof(x) <> 'number') then
      raise exception 'Muestra no válida';
    end if;
    v := (select array_agg((x #>> '{}')::real order by o) from jsonb_array_elements(m) with ordinality t(x, o));
    if not public.cara_vector_ok(v) then raise exception 'Muestra no válida'; end if;
    if largo is not null and array_length(v, 1) <> largo then raise exception 'Las muestras no tienen el mismo largo'; end if;
    largo := array_length(v, 1);
    insert into public.emp_caras (employee_id, modelo, rasgos) values (e.id, p_modelo, v);
    n := n + 1;
  end loop;
  select max(public.cara_distancia(a.rasgos, b.rasgos)) into peor
    from public.emp_caras a join public.emp_caras b on b.employee_id = a.employee_id and a.id < b.id
   where a.employee_id = e.id;
  if peor > (aj ->> 'umbral')::float8 then
    raise exception 'Las muestras no parecen de la misma cara: repite el registro con buena luz y mirando de frente';
  end if;
  select o.employee_id, min(public.cara_distancia(c.rasgos, o.rasgos)) d into otra
    from public.emp_caras c join public.emp_caras o on o.employee_id <> c.employee_id and o.modelo = c.modelo
   where c.employee_id = e.id group by o.employee_id order by 2 limit 1;
  if otra.d is not null and otra.d < (aj ->> 'umbral')::float8 then
    raise exception 'Esa cara se parece demasiado a la de %, que ya está registrada: revisa que sea la persona correcta',
      (select split_part(name, ' ', 1) from public.employees where id = otra.employee_id);
  end if;
  return n;
end $$;

create or replace function public.gestion_cara_guardar(p_emp bigint, p_modelo text, p_muestras jsonb) returns int
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  return public.cara_guardar_muestras(p_emp, p_modelo, p_muestras);
end $$;

-- Registro en la tablet de cocina (Edgar, 2/12): así la cara se toma con la misma cámara y la misma luz donde Nex la va a
-- reconocer. El dueño lo autoriza en Gestión con un código de 6 números que dura 10 minutos y sirve una sola vez (tabla
-- cara_codigos, arriba). Un código nuevo vence el anterior; 5 códigos equivocados vencen el vigente.
create or replace function public.cara_codigo_hash(p_codigo text, p_sal text) returns text
language sql immutable set search_path = public as $$
  select encode(sha256(convert_to(p_sal || ':' || p_codigo, 'UTF8')), 'hex')
$$;

create or replace function public.gestion_cara_codigo(p_emp bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e public.employees; c text; s text := replace(gen_random_uuid()::text, '-', ''); vence timestamptz := now() + interval '10 minutes';
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  select * into e from public.employees where id = p_emp;
  if e.id is null then raise exception 'Persona no encontrada'; end if;
  if not (public.cara_habilitada(e, 'nex') or public.cara_habilitada(e, 'caja')) then
    raise exception 'Primero anota la fecha del permiso firmado (y la persona tiene que estar activa)';
  end if;
  c := lpad((('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint % 1000000)::text, 6, '0');
  update public.cara_codigos set vence_at = least(vence_at, now()) where usado_at is null and vence_at > now();
  insert into public.cara_codigos (employee_id, sal, codigo_hash, vence_at) values (e.id, s, public.cara_codigo_hash(c, s), vence);
  return jsonb_build_object('codigo', c, 'vence_at', vence, 'nombre', split_part(e.name, ' ', 1));
end $$;

-- El código vigente que coincide, o nada. Si no coincide, suma un fallo a los vigentes. (Interna; no lanza error para
-- que el fallo quede guardado.)
create or replace function public.cara_codigo_valido(p_codigo text) returns public.cara_codigos
language plpgsql security definer set search_path = public as $$
declare k public.cara_codigos;
begin
  if coalesce(p_codigo, '') ~ '^[0-9]{6}$' then
    select * into k from public.cara_codigos
     where usado_at is null and vence_at > now() and fallos < 5 and codigo_hash = public.cara_codigo_hash(p_codigo, sal)
     order by id desc limit 1;
  end if;
  if k.id is null then
    update public.cara_codigos set fallos = fallos + 1 where usado_at is null and vence_at > now();
  end if;
  return k;
end $$;

-- Tablet de cocina: ¿de quién es este código? (para decir «Hola, Mei: mira a la cámara»)
create or replace function public.cara_codigo_ver(p_codigo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k public.cara_codigos;
begin
  if coalesce(public.staff_role(), '') not in ('cocina', 'dueño', 'admin') then raise exception 'Sin permiso'; end if;
  k := public.cara_codigo_valido(p_codigo);
  if k.id is null then return jsonb_build_object('error', 'Código equivocado o vencido: pide uno nuevo en Gestión'); end if;
  return jsonb_build_object('employee_id', k.employee_id, 'vence_at', k.vence_at,
    'nombre', (select split_part(name, ' ', 1) from public.employees where id = k.employee_id));
end $$;

-- Tablet de cocina: guarda las muestras con el código y lo gasta.
create or replace function public.cara_codigo_guardar(p_codigo text, p_modelo text, p_muestras jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k public.cara_codigos; n int;
begin
  if coalesce(public.staff_role(), '') not in ('cocina', 'dueño', 'admin') then raise exception 'Sin permiso'; end if;
  k := public.cara_codigo_valido(p_codigo);
  if k.id is null then return jsonb_build_object('error', 'Código equivocado o vencido: pide uno nuevo en Gestión'); end if;
  n := public.cara_guardar_muestras(k.employee_id, p_modelo, p_muestras);
  update public.cara_codigos set usado_at = now() where id = k.id;
  return jsonb_build_object('muestras', n, 'nombre', (select split_part(name, ' ', 1) from public.employees where id = k.employee_id));
end $$;

create or replace function public.gestion_cara_borrar(p_emp bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_manage() then raise exception 'Sin permiso'; end if;
  delete from public.emp_caras where employee_id = p_emp;
end $$;

-- ¿De quién es esta cara? Lo pregunta la tablet de cocina (Nex) o, más adelante, la caja. Solo compara con quien firmó
-- el permiso de ese lugar. Devuelve la persona solo si está claro; si dos se parecen casi igual, «dudoso» (que toque su
-- nombre); si nadie se parece, «nadie».
create or replace function public.cara_quien_es(p_lugar text, p_modelo text, p_rasgos real[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare aj jsonb := public.cara_ajustes(); rol text := coalesce(public.staff_role(), ''); r record; res text;
begin
  if p_lugar = 'nex' then
    if rol not in ('cocina', 'dueño', 'admin') then raise exception 'Sin permiso'; end if;
  elsif p_lugar = 'caja' then
    if rol not in ('sala', 'cajero', 'impresora', 'dueño', 'admin') then raise exception 'Sin permiso'; end if;
  else
    raise exception 'Lugar no válido';
  end if;
  if (select count(*) from public.cara_registro where at > now() - interval '1 minute') >= 60 then
    raise exception 'Demasiados intentos seguidos: espera un minuto';
  end if;
  if coalesce(p_modelo, '') !~ '^[a-z0-9-]{2,40}$' or not public.cara_vector_ok(p_rasgos) then raise exception 'Cara no válida'; end if;
  perform public.cara_limpiar();
  select max(x.employee_id) filter (where x.n = 1) emp, max(x.d) filter (where x.n = 1) d1, max(x.d) filter (where x.n = 2) d2 into r
    from (select c.employee_id, min(public.cara_distancia(c.rasgos, p_rasgos)) d,
                 row_number() over (order by min(public.cara_distancia(c.rasgos, p_rasgos))) n
            from public.emp_caras c join public.employees e on e.id = c.employee_id
           where c.modelo = p_modelo and array_length(c.rasgos, 1) = array_length(p_rasgos, 1) and public.cara_habilitada(e, p_lugar)
           group by c.employee_id) x
   where x.n <= 2;
  res := case when r.d1 is null or r.d1 > (aj ->> 'umbral')::float8 then 'nadie'
              when r.d2 is not null and r.d2 - r.d1 < (aj ->> 'margen')::float8 then 'dudoso'
              else 'ok' end;
  insert into public.cara_registro (lugar, resultado, employee_id, distancia, segunda)
  values (p_lugar, res, case when res = 'ok' then r.emp end, r.d1, r.d2);
  if res <> 'ok' then return jsonb_build_object('resultado', res); end if;
  return jsonb_build_object('resultado', 'ok', 'employee_id', r.emp, 'distancia', round(r.d1::numeric, 3),
    'nombre', (select split_part(name, ' ', 1) from public.employees where id = r.emp));
end $$;

do $$
declare f text;
begin
  foreach f in array array['cara_ajustes()', 'cara_habilitada(public.employees, text)', 'cara_distancia(real[], real[])',
                           'cara_vector_ok(real[])', 'cara_limpiar()', 'cara_tras_cambio_emp()', 'cara_guardar_muestras(bigint, text, jsonb)',
                           'cara_codigo_hash(text, text)', 'cara_codigo_valido(text)'] loop
    execute format('revoke execute on function public.%s from anon, public, authenticated', f);
  end loop;
  foreach f in array array['gestion_caras()', 'gestion_cara_permiso(bigint, date, date)', 'gestion_cara_guardar(bigint, text, jsonb)',
                           'gestion_cara_borrar(bigint)', 'cara_quien_es(text, text, real[])', 'gestion_cara_codigo(bigint)',
                           'cara_codigo_ver(text)', 'cara_codigo_guardar(text, text, jsonb)'] loop
    execute format('revoke execute on function public.%s from anon, public', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
