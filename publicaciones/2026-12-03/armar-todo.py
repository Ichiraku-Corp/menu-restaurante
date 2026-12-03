"""Une los dos parches de la noche del 3/12 en una sola transacción: ventas-mesa (base 4ae09a0) y arreglos-3dic (base
ventas-mesa). aplicar-todo.sql los aplica juntos (o ninguno); ensayo-todo.sql hace lo mismo y al final lanza ENSAYO_OK con
las revisiones de los dos, para que nada quede guardado."""
import re, sys
S = sys.argv[1]
def cuerpo(ruta):
    t = open(ruta, encoding="utf-8").read()
    ini = t.index("set local lock_timeout = '5s';\n") + len("set local lock_timeout = '5s';\n")
    fin = t.rindex("\ncommit;")
    return t[ini:fin].strip() + "\n"
def revision(ruta):
    t = open(ruta, encoding="utf-8").read()
    m = re.search(r"r := jsonb_build_object\((.*?)\);\n  raise exception 'ENSAYO_OK %', r;", t, re.S)
    return m.group(1).strip()
mesa = cuerpo(f"{S}/ventas-mesa/aplicar.sql")
arr = cuerpo(f"{S}/arreglos-3dic-parche/aplicar.sql")
cabeza = ("-- Publicación de la noche del 3/12 (aprobada por Edgar): 1) toda la mesa para quien la abrió + «Pasar» (claude/ventas-mesa) y\n"
          "-- 2) los arreglos de la auditoría de lógica del 3/12 (claude/arreglos-3dic). Una sola transacción, con la caja cerrada.\n")
pre = "begin;\nset local lock_timeout = '5s';\n\n-- ======== 1) Ventas por mesa\n" + mesa + "\n-- ======== 2) Arreglos de la auditoría del 3/12\n" + arr
open(f"{S}/publicacion-3dic/aplicar-todo.sql", "w", encoding="utf-8").write(cabeza + pre + "\ncommit;\n")
rev = ("\n-- Revisión dentro del ensayo: al final lanza un error a propósito para que nada quede guardado\ndo $v$\ndeclare r jsonb;\nbegin\n"
       "  r := jsonb_build_object(\n    " + revision(f"{S}/ventas-mesa/ensayo.sql") + ",\n    " + revision(f"{S}/arreglos-3dic-parche/ensayo.sql") +
       ");\n  raise exception 'ENSAYO_OK %', r;\nend $v$;\n")
open(f"{S}/publicacion-3dic/ensayo-todo.sql", "w", encoding="utf-8").write(cabeza + pre + rev)
print("ok", len(pre))
