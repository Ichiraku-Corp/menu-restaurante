"""Arma un parche de base con solo las sentencias que cambiaron entre dos versiones de los archivos SQL.

Uso: python3 -I armar-parche.py <carpeta supabase vieja> <carpeta supabase nueva> <salida.sql> archivo1.sql archivo2.sql ...
Separa cada archivo en sentencias (respetando $$…$$, comillas y comentarios) y copia, en el orden del archivo nuevo, las
sentencias que no están igual en el viejo. Los archivos se recorren en el orden dado (el de instalación).
"""
import re
import sys


def sentencias(texto):
    out, i, n, ini = [], 0, len(texto), 0
    while i < n:
        c = texto[i]
        if texto.startswith("--", i):
            j = texto.find("\n", i)
            i = n if j < 0 else j + 1
            continue
        if texto.startswith("/*", i):
            j = texto.find("*/", i + 2)
            i = n if j < 0 else j + 2
            continue
        if c == "'":
            i += 1
            while i < n:
                if texto[i] == "'" and texto.startswith("''", i):
                    i += 2
                    continue
                if texto[i] == "'":
                    i += 1
                    break
                i += 1
            continue
        if c == '"':
            j = texto.find('"', i + 1)
            i = n if j < 0 else j + 1
            continue
        if c == "$":
            m = re.match(r"\$[A-Za-z_]*\$", texto[i:])
            if m:
                tag = m.group(0)
                j = texto.find(tag, i + len(tag))
                i = n if j < 0 else j + len(tag)
                continue
        if c == ";":
            s = texto[ini:i + 1]
            if re.sub(r"(--[^\n]*\n|\s)+", "", s).strip(";"):
                out.append(s.strip())
            ini = i + 1
        i += 1
    resto = texto[ini:].strip()
    if re.sub(r"(--[^\n]*\n|\s)+", "", resto):
        out.append(resto)
    return out


def sin_comentarios(s):
    # Para comparar: sin las líneas de comentario de arriba (un comentario nuevo no hace falta aplicarlo)
    lineas = s.split("\n")
    while lineas and lineas[0].lstrip().startswith("--"):
        lineas.pop(0)
    return "\n".join(lineas).strip()


vieja, nueva, salida = sys.argv[1], sys.argv[2], sys.argv[3]
partes, cuenta = [], {}
for f in sys.argv[4:]:
    viejas = {sin_comentarios(s) for s in sentencias(open(f"{vieja}/{f}", encoding="utf-8").read())}
    nuevas = [s for s in sentencias(open(f"{nueva}/{f}", encoding="utf-8").read()) if sin_comentarios(s) not in viejas]
    cuenta[f] = len(nuevas)
    if nuevas:
        partes.append(f"-- ===== {f}: {len(nuevas)} sentencia(s)\n" + "\n\n".join(nuevas))
open(salida, "w", encoding="utf-8").write("\n\n".join(partes) + "\n")
print(cuenta)
