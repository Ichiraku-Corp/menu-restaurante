"""Arma aplicar.sql y ensayo.sql del cambio «toda la mesa para quien la abrió» (3/12) desde cambios.sql.

No lleva el bloque general de permisos de pos.sql: re-correrlo solo volvería a dar a las tablets funciones internas que
pos.sql cierra más abajo (pos_emp_name, pos_bill_text…). En su lugar, los permisos de la función nueva.
"""
import sys

V = sys.argv[1]
t = open(f"{V}/cambios.sql", encoding="utf-8").read()
ini = t.index("-- ---------------------------------------------------------------- Permisos de las funciones\ndo $$")
fin = t.index("end $$;", ini) + len("end $$;")
bloque = t[ini:fin]
assert "foreach f in array array[" in bloque and "pos_pasar_mesa(bigint, text, bigint, bigint)" in bloque
t = t[:ini] + ("-- Permisos solo de la función nueva (el bloque general de pos.sql no se re-corre)\n"
               "revoke execute on function public.pos_pasar_mesa(bigint, text, bigint, bigint) from anon, public;\n"
               "grant execute on function public.pos_pasar_mesa(bigint, text, bigint, bigint) to authenticated;") + t[fin:]
for f in ("perf_month(", "pos_ranking(", "pos_order(", "pos_pasar_mesa(", "mis_items_rango(", "mis_medir("):
    assert f"create or replace function public.{f}" in t, f

cabeza = ("-- Toda la mesa cuenta para quien la abrió + «Pasar a otra mesera» (Edgar, 3/12). Rama claude/ventas-mesa sobre 4ae09a0.\n"
          "-- Con la caja cerrada. Solo lo que cambió: perf_month, pos_ranking, pos_order, pos_pasar_mesa (nueva), mis_items_rango y\n"
          "-- mis_medir.\n")
open(f"{V}/aplicar.sql", "w", encoding="utf-8").write(cabeza + "begin;\nset local lock_timeout = '5s';\n\n" + t + "\ncommit;\n")

revision = r"""
-- Revisión dentro del ensayo: al final lanza un error a propósito para que nada quede guardado
do $v$
declare r jsonb;
begin
  r := jsonb_build_object(
    'pasar_mesa', (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'pos_pasar_mesa'),
    'pasar_auth', has_function_privilege('authenticated', 'public.pos_pasar_mesa(bigint, text, bigint, bigint)', 'execute'),
    'pasar_anon', has_function_privilege('anon', 'public.pos_pasar_mesa(bigint, text, bigint, bigint)', 'execute'),
    'internas_cerradas', not (has_function_privilege('authenticated', 'public.pos_emp_name(bigint)', 'execute')
                              or has_function_privilege('authenticated', 'public.pos_bill_text(bigint, text)', 'execute')
                              or has_function_privilege('authenticated', 'public.mis_items_rango(bigint, date, date)', 'execute')),
    'regla_misiones', (select prosrc like '%o.opened_by = p_emp%' from pg_proc where oid = 'public.mis_items_rango(bigint, date, date)'::regprocedure),
    'regla_tops', (select prosrc like '%group by o.opened_by%' from pg_proc where oid = 'public.pos_ranking(date, date)'::regprocedure),
    'pedido_trae_dueña', (select prosrc like '%opened_by_id%' from pg_proc where oid = 'public.pos_order(bigint)'::regprocedure),
    'mesas_22_11', (select jsonb_object_agg(split_part(e.name, ' ', 1), x.monto) from (
                      select e2.id, (select coalesce(sum(m.monto), 0) from public.mis_items_rango(e2.id, date '2026-11-22', date '2026-11-22') m) monto
                      from public.employees e2 where e2.active and e2.pos_pin_hash is not null) x join public.employees e on e.id = x.id where x.monto > 0));
  raise exception 'ENSAYO_OK %', r;
end $v$;
"""
open(f"{V}/ensayo.sql", "w", encoding="utf-8").write(cabeza + "begin;\nset local lock_timeout = '5s';\n\n" + t + "\n" + revision)
print("ok", len(t))
