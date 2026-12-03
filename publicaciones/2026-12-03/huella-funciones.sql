-- Huella de las funciones públicas: firma, cuerpo (md5), security definer, configuración y quién las puede llamar.
select p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' || ' | ' || md5(p.prosrc) || ' | ' || p.prosecdef
       || ' | ' || coalesce(array_to_string(p.proconfig, ','), '') || ' | anon=' || has_function_privilege('anon', p.oid, 'execute')
       || ' | auth=' || has_function_privilege('authenticated', p.oid, 'execute') || ' | public=' || has_function_privilege('public', p.oid, 'execute')
from pg_proc p where p.pronamespace = 'public'::regnamespace order by 1;
