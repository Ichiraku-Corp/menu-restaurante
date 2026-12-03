-- Huella del esquema public (para comparar una base parchada con una instalada de cero): columnas, RLS, disparadores,
-- políticas, permisos de tablas e índices
select 'col|' || table_name || '|' || column_name || '|' || data_type || '|' || coalesce(column_default, '') || '|' || is_nullable
from information_schema.columns where table_schema = 'public' order by table_name, column_name;
select 'rls|' || relname || '|' || relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname;
select 'trg|' || c.relname || '|' || t.tgname || '|' || pg_get_triggerdef(t.oid) from pg_trigger t join pg_class c on c.oid = t.tgrelid
where c.relnamespace = 'public'::regnamespace and not t.tgisinternal order by c.relname, t.tgname;
select 'pol|' || tablename || '|' || policyname || '|' || cmd || '|' || roles::text || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '')
from pg_policies where schemaname = 'public' order by tablename, policyname;
select 'prv|' || table_name || '|' || grantee || '|' || privilege_type from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated') order by table_name, grantee, privilege_type;
select 'idx|' || indexname || '|' || indexdef from pg_indexes where schemaname = 'public' order by indexname;
