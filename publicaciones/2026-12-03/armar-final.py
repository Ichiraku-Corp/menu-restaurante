"""Publicación de la noche del 3/12 con los logros: une ventas-mesa + arreglos-3dic (aplicar-todo.sql) y los logros
(claude/logros: logros.sql nuevo y 4 sentencias de misiones.sql) en una sola transacción. ensayo-final.sql hace lo mismo y
termina con ENSAYO_OK y las revisiones de las tres partes (nada queda guardado)."""
import re, sys
S = sys.argv[1]; P = f"{S}/publicacion-3dic"
def cuerpo(t):
    ini = t.index("set local lock_timeout = '5s';\n") + len("set local lock_timeout = '5s';\n")
    return t[ini:t.rindex("\ncommit;")].strip() + "\n"
base = cuerpo(open(f"{P}/aplicar-todo.sql", encoding="utf-8").read())
logros = open(f"{P}/logros/cambios.sql", encoding="utf-8").read().strip() + "\n"
assert "grant execute on function public.log_lista" in logros and "foreach f in array" not in logros
cab = ("-- Publicación de la noche del 3/12 (aprobada por Edgar): ventas por mesa + «Pasar», los arreglos de la auditoría del 3/12\n"
       "-- y los logros de las maids (claude/logros @ 735cbfa). Una sola transacción, con la caja cerrada.\n")
pre = "begin;\nset local lock_timeout = '5s';\n\n" + base + "\n-- ======== 3) Logros de las maids\n" + logros
open(f"{P}/aplicar-final.sql", "w", encoding="utf-8").write(cab + pre + "\ncommit;\n")
ens = open(f"{P}/ensayo-todo.sql", encoding="utf-8").read()
m = re.search(r"r := jsonb_build_object\((.*?)\);\n  raise exception 'ENSAYO_OK %', r;", ens, re.S)
checks = m.group(1).strip() + """,
    'logros_catalogo', (select jsonb_build_object('activos', count(*) filter (where not pausa), 'pausa', count(*) filter (where pausa),
                          'pts', sum(puntos) filter (where not pausa)) from public.log_catalogo),
    'logros_desde', (select value ->> 'desde' from public.pos_kv where key = 'logros'),
    'logros_rpc', jsonb_build_object('lista_auth', has_function_privilege('authenticated', 'public.log_lista(bigint, text)', 'execute'),
                                     'lista_anon', has_function_privilege('anon', 'public.log_lista(bigint, text)', 'execute'),
                                     'medir_auth', has_function_privilege('authenticated', 'public.log_medir(bigint)', 'execute'),
                                     'ranking_logros_auth', has_function_privilege('authenticated', 'public.mis_ranking_logros(bigint)', 'execute')),
    'logros_tablas_rls', (select jsonb_object_agg(relname, relrowsecurity) from pg_class where relnamespace = 'public'::regnamespace and relname like 'log\\_%' and relkind = 'r'),
    'logros_estado', (select prosrc like '%log_tablet%' from pg_proc where oid = 'public.mis_estado(bigint, text)'::regprocedure)"""
rev = ("\n-- Revisión dentro del ensayo: al final lanza un error a propósito para que nada quede guardado\ndo $v$\ndeclare r jsonb;\nbegin\n"
       "  r := jsonb_build_object(\n    " + checks + ");\n  raise exception 'ENSAYO_OK %', r;\nend $v$;\n")
open(f"{P}/ensayo-final.sql", "w", encoding="utf-8").write(cab + pre + rev)
print("ok", len(pre))
