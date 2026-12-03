"""Arma aplicar.sql y ensayo.sql de los arreglos de la auditoría del 3/12 (rama claude/arreglos-3dic) desde cambios.sql.

Base: producción después de esta noche (claude/ventas-mesa, e72343b). No lleva el bloque general de permisos de pos.sql:
re-correrlo volvería a dar a las tablets funciones internas que pos.sql cierra más abajo. En su lugar, los permisos de las
dos firmas nuevas que estaban en ese bloque: pos_cash_out (con p_adelanto_de) y pos_sync_day (con p_inventario).
"""
import sys

V = sys.argv[1]
t = open(f"{V}/cambios.sql", encoding="utf-8").read()
ini = t.index("-- ---------------------------------------------------------------- Permisos de las funciones\ndo $$")
fin = t.index("end $$;", ini) + len("end $$;")
bloque = t[ini:fin]
assert "foreach f in array array[" in bloque and "pos_cash_out(bigint, text, text, numeric, text, text, bigint)" in bloque
t = t[:ini] + ("-- Permisos solo de las firmas nuevas (el bloque general de pos.sql no se re-corre)\n"
               "revoke execute on function public.pos_cash_out(bigint, text, text, numeric, text, text, bigint) from anon, public;\n"
               "grant execute on function public.pos_cash_out(bigint, text, text, numeric, text, text, bigint) to authenticated;\n"
               "revoke execute on function public.pos_sync_day(date, boolean) from anon, public;") + t[fin:]
assert t.count("do $$") == 3, t.count("do $$")   # la migración D6, el nivel guardado (P6) y las tablas de Shibu sin permisos
for f in ("pos_pay_core(", "pos_cash_close(", "pos_cash_out(", "pos_offline_pay(", "mis_tras_cierre(", "mis_cierre_final(", "perf_month(",
          "pos_mark(", "pos_dia_turno_rehacer(", "mis_estrellas_guardar("):
    assert f"create or replace function public.{f}" in t, f

cabeza = ("-- Arreglos de la auditoría de lógica del 3/12 (D1–D11, P1–P9 y el cierre con conteo obligatorio). Rama claude/arreglos-3dic\n"
          "-- sobre claude/ventas-mesa (e72343b, publicada la noche del 3/12). Con la caja cerrada. Solo las sentencias que cambiaron.\n")
open(f"{V}/aplicar.sql", "w", encoding="utf-8").write(cabeza + "begin;\nset local lock_timeout = '5s';\n\n" + t + "\ncommit;\n")

revision = r"""
-- Revisión dentro del ensayo: al final lanza un error a propósito para que nada quede guardado
do $v$
declare r jsonb;
begin
  r := jsonb_build_object(
    'salida_adelanto_auth', has_function_privilege('authenticated', 'public.pos_cash_out(bigint, text, text, numeric, text, text, bigint)', 'execute'),
    'salida_adelanto_anon', has_function_privilege('anon', 'public.pos_cash_out(bigint, text, text, numeric, text, text, bigint)', 'execute'),
    'salida_vieja', (select count(*) from pg_proc where oid = to_regprocedure('public.pos_cash_out(bigint, text, text, numeric, text, text)')),
    'sync_day_cerrada', not (has_function_privilege('anon', 'public.pos_sync_day(date, boolean)', 'execute')
                             or has_function_privilege('authenticated', 'public.pos_sync_day(date, boolean)', 'execute')),
    'internas_cerradas', not (has_function_privilege('authenticated', 'public.pos_emp_name(bigint)', 'execute')
                              or has_function_privilege('authenticated', 'public.pos_bill_text(bigint, text)', 'execute')
                              or has_function_privilege('authenticated', 'public.pos_pay_core(bigint, bigint, jsonb, text, boolean, timestamptz, boolean, jsonb)', 'execute')
                              or has_function_privilege('authenticated', 'public.mis_cierre_final(date, timestamptz)', 'execute')
                              or has_function_privilege('authenticated', 'public.att_estado(bigint)', 'execute')),
    'tablas_nuevas', (select jsonb_object_agg(relname, relrowsecurity) from pg_class where relnamespace = 'public'::regnamespace and relname in ('mis_cierres', 'mis_estrellas_max')),
    'niveles_guardados', (select count(*) from public.mis_estrellas_max),
    'disparador_estrellas', (select count(*) from pg_trigger where tgname = 'mis_estrellas_tras_opinion'),
    'migracion_d6', (select value from public.pos_kv where key = 'ventas_dia_turno'),
    'dia_turno', jsonb_build_object('mis_hoy', public.mis_hoy(), 'att_today', public.att_today(), 'pos', public.pos_dia_turno(now())),
    'conteo_obligatorio', (select prosrc like '%Para cerrar falta contar%' from pg_proc where oid = 'public.pos_cash_close(bigint, text, jsonb, text)'::regprocedure));
  raise exception 'ENSAYO_OK %', r;
end $v$;
"""
open(f"{V}/ensayo.sql", "w", encoding="utf-8").write(cabeza + "begin;\nset local lock_timeout = '5s';\n\n" + t + "\n" + revision)
print("ok", len(t))
