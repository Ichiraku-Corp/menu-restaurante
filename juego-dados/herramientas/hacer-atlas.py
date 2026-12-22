#!/usr/bin/env python3
"""Convierte el sticker animado de Imo (assets/whatsapp/imo-saludo.webp) en una hoja de cuadros
para el juego 3D: una sola imagen con todos los cuadros en una cuadrícula, más un JSON con los tiempos.
Uso: python3 hacer-atlas.py <entrada.webp> <salida.webp> <salida.json> [escala=1.0] [columnas=8]
"""
import json, struct, sys
from PIL import Image

def duraciones(ruta):
    """Lee la duración (ms) de cada cuadro directamente de los bloques ANMF del WebP."""
    b = open(ruta, "rb").read()
    out, i = [], 12
    while i + 8 <= len(b):
        tag, n = b[i:i+4], struct.unpack("<I", b[i+4:i+8])[0]
        if tag == b"ANMF":
            d = b[i+8+12:i+8+15]
            out.append(d[0] | d[1] << 8 | d[2] << 16)
        i += 8 + n + (n & 1)
    return out

def main():
    ent, sal, meta = sys.argv[1:4]
    escala = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
    cols = int(sys.argv[5]) if len(sys.argv) > 5 else 8
    im = Image.open(ent)
    cuadros = []
    for i in range(im.n_frames):
        im.seek(i)
        cuadros.append(im.convert("RGBA").copy())
    durs = duraciones(ent)
    # caja común: lo que ocupa el personaje en cualquier cuadro
    caja = None
    for c in cuadros:
        bb = c.getchannel("A").getbbox()
        caja = bb if caja is None else (min(caja[0], bb[0]), min(caja[1], bb[1]), max(caja[2], bb[2]), max(caja[3], bb[3]))
    margen = 2
    caja = (max(0, caja[0]-margen), max(0, caja[1]-margen), min(im.width, caja[2]+margen), min(im.height, caja[3]+margen))
    cw, ch = caja[2]-caja[0], caja[3]-caja[1]
    w, h = round(cw*escala), round(ch*escala)
    filas = (len(cuadros) + cols - 1) // cols
    hoja = Image.new("RGBA", (cols*w, filas*h), (0, 0, 0, 0))
    for i, c in enumerate(cuadros):
        r = c.crop(caja)
        if escala != 1.0:
            r = r.resize((w, h), Image.LANCZOS)
        hoja.paste(r, ((i % cols)*w, (i // cols)*h))
    hoja.save(sal, "WEBP", quality=84, method=6, alpha_quality=92)
    json.dump({"columnas": cols, "filas": filas, "cuadros": len(cuadros), "ancho": w, "alto": h,
               "duraciones_ms": durs, "caja_original": caja}, open(meta, "w"), separators=(",", ":"))
    print(sal, hoja.size, "cuadros", len(cuadros), "celda", (w, h), "duraciones", sorted(set(durs)), "total ms", sum(durs))

main()
