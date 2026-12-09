#!/usr/bin/env python3
# Dibuja los 6 packs de los drops en pixel art (Edgar, 9/12): cada uno es una cuadrícula de 30 × 40 píxeles con su sobre
# (bordes dentados arriba y abajo, brillo y contorno Azul Noche), el fondo de su zona, su emblema y la banda «PACK».
# Sale en assets/drops/pack-<id>.png (tamaño real: en la tablet se agranda sin suavizar, con image-rendering: pixelated).
# Uso: python3 scripts/packs-pixel.py [carpeta para una vista previa ×8]
# (para cambiar un dibujo: edita su emblema de 16 × 16 abajo; cada letra es un color de PAL)
import os, sys
from PIL import Image

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
W, H = 30, 40
TINTA = (27, 45, 107)          # Azul Noche #1B2D6B

# Colores de los emblemas (letra → color); «.» deja ver el fondo
PAL = {
    "k": TINTA, "w": (255, 255, 255), "c": (250, 246, 240), "p": (234, 91, 166), "P": (247, 161, 196),
    "o": (243, 140, 50), "O": (196, 98, 28), "y": (255, 201, 40), "Y": (201, 150, 16), "g": (120, 200, 110),
    "G": (46, 125, 71), "b": (47, 178, 232), "B": (31, 111, 184), "r": (224, 58, 58), "R": (160, 32, 40),
    "v": (123, 63, 208), "V": (74, 31, 140), "n": (150, 98, 48), "N": (100, 62, 28), "s": (255, 138, 101),
    "S": (232, 96, 70), "l": (221, 227, 238), "m": (60, 60, 70), "e": (255, 236, 160),
}

# Emblemas de 16 × 16 (Tokio: ramen; Feria: dangos; Edo: nigiri; Chef: libro de recetas; Brillante: destello; Legendario: corona)
EMBLEMAS = {
    "tokio": [
        "....l...l...l...",
        "...l...l...l....",
        "....l...l...l...",
        "...l...l...l....",
        "...........nn...",
        ".........nn.nn..",
        ".......nn.nn....",
        ".kkkkkkkkkkkkkk.",
        "kPPcPcccyycccccck"[:16],
        "kPwPcccyeeyccccck"[:16],
        "kPPccccyyycccnnk",
        "kooooooooooooook",
        ".koopooopooopok.",
        "..koooooooooOk..",
        "...kkkkkkkkkkk..",
        ".....kkkkkk.....",
    ],
    "feria": [
        "............kn..",
        "...........kn...",
        ".........kkkk...",
        "........kPPPPk..",
        ".......kPwPPPPk.",
        ".......kPPPPPPk.",
        "....kkkkPPPPPk..",
        "...kwwwwkkkkk...",
        "..kwlwwwwk......",
        "..kwwwwwwk......",
        ".kkkkwwwk.......",
        "kgggkkkk........",
        "kgwgggk.........",
        "kgggggk.........",
        ".kkgkk..........",
        "knk.............",
    ],
    "edo": [
        "................",
        "................",
        "....kkkkkkkk....",
        "..kksssssssskk..",
        ".ksswSssswSsssk.",
        ".kSsswSssswSssk.",
        "kssSssswSsssSssk",
        "kkkkkkGGGkkkkkkk",
        "kwwwwwkGkwwwwwwk",
        "kwlwwwkGkwwwlwwk",
        "kwwwwwkGkwwwwwwk",
        ".kwwlwkGkwlwwwk.",
        "..kkkkkkkkkkkk..",
        "................",
        "................",
        "................",
    ],
    "chef": [
        "................",
        "....kkk..kkk....",
        "...kwwwkkwwwk...",
        "..kwwwwwwwwwwk..",
        ".kwwwwwwwwwwwwk.",
        ".kwwlwwwwwwlwwk.",
        ".kwwwwwwwwwwwwk.",
        "..kwwwwwwwwwwk..",
        "...kwwlwwlwwk...",
        "...kwwlwwlwwk...",
        "...kwwlwwlwwk...",
        "...kkkkkkkkkk...",
        "...kbbbbbbbbk...",
        "...kkkkkkkkkk...",
        "................",
        "................",
    ],
    "brillante": [
        ".......k........",
        "......kyk.......",
        "......kyk....w..",
        ".....kywyk......",
        ".....kywyk......",
        "....kyywyyk.....",
        "kkkkyywwwyykkkk.",
        "kyyyywwwwwyyyyk.",
        "kkkkyywwwyykkkk.",
        "....kyywyyk.....",
        ".w...kywyk......",
        ".....kywyk...w..",
        "......kyk.......",
        "......kyk.......",
        ".......k........",
        "................",
    ],
    "legendario": [
        "................",
        "................",
        ".k.....k.....k..",
        "kyk...kyk...kyk.",
        "kyyk.kyyyk.kyyk.",
        "kyyykyyryyykyyyk"[:16],
        "kyyyyyyyyyyyyyk.",
        "kyyyyyyyyyyyyyk.",
        "kYbYYYrYYYgYYYk.",
        "kyyyyyyyyyyyyyk.",
        "kYYYYYYYYYYYYYk.",
        ".kkkkkkkkkkkkk..",
        "................",
        "................",
        "................",
        "................",
    ],
}

# Letras de 3 × 5 para «PACK»
LETRAS = {"P": ["xx.", "x.x", "xx.", "x..", "x.."], "A": [".x.", "x.x", "xxx", "x.x", "x.x"],
          "C": [".xx", "x..", "x..", "x..", ".xx"], "K": ["x.x", "x.x", "xx.", "x.x", "x.x"]}

def mezcla(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))

# Cada pack: su fondo (función x, y → color), el color del borde dentado y el de la banda
def fondo_tokio(x, y):
    base = (27, 45, 107)
    if y in (6, 7): return (234, 91, 166)
    if y in (35,): return (234, 91, 166)
    return (42, 63, 134) if x % 5 == 2 else base
def fondo_feria(x, y):
    base = (247, 182, 214)
    if (x % 6 == 2 and y % 6 == 2): return (255, 255, 255)
    if (x % 6 == 5 and y % 6 == 5): return (255, 201, 40)
    return base
def fondo_edo(x, y):
    base = (62, 155, 94)
    if y % 6 == 0 and (x + y // 6) % 4 in (0, 1): return (120, 200, 140)
    if y in (6, 7): return (224, 58, 58)
    return base
def fondo_chef(x, y):
    base = (250, 240, 220)
    if x % 6 == 0 or y % 6 == 0: return (214, 222, 238)
    return base
ARCOIRIS = [(255, 77, 109), (255, 160, 64), (255, 214, 64), (92, 210, 110), (47, 178, 232), (140, 90, 230)]
def fondo_brillante(x, y):
    return ARCOIRIS[((x + y) // 3) % 6]
def fondo_legendario(x, y):
    base = mezcla((90, 43, 168), (46, 16, 98), y / H)
    if (x * 7 + y * 13) % 37 == 0: return (255, 201, 40)
    if (x * 11 + y * 5) % 53 == 0: return (255, 236, 160)
    return base

PACKS = {
    "tokio": (fondo_tokio, (247, 161, 196), (255, 255, 255)),
    "feria": (fondo_feria, (255, 214, 64), (255, 255, 255)),
    "edo": (fondo_edo, (190, 236, 200), (255, 255, 255)),
    "chef": (fondo_chef, (47, 178, 232), (255, 255, 255)),
    "brillante": (fondo_brillante, (255, 255, 255), (255, 255, 255)),
    "legendario": (fondo_legendario, (255, 201, 40), (255, 236, 160)),
}

def dibuja(cual):
    fondo, crimp, banda = PACKS[cual]
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    px = img.load()
    crimp_osc = mezcla(crimp, TINTA, 0.35)
    for y in range(H):
        for x in range(W):
            if y in (0, H - 1):                       # el borde dentado
                if x % 2 == 0: px[x, y] = TINTA + (255,)
                continue
            if y in (1, 2, H - 3, H - 2):             # la parte sellada, con sus rayitas
                c = crimp if x % 2 else crimp_osc
                if x in (0, W - 1): c = TINTA
                px[x, y] = c + (255,)
                continue
            if y in (3, H - 4) or x in (0, W - 1):    # contorno
                px[x, y] = TINTA + (255,)
                continue
            px[x, y] = fondo(x, y) + (255,)
    # el brillo del sobre: una franja clara a la izquierda (larga) y otra corta al lado
    for y in list(range(5, 22)) + list(range(25, H - 5)):
        for x, hasta in ((2, H), (3, 12)):
            if y < hasta:
                r, g, b, a = px[x, y]
                px[x, y] = mezcla((r, g, b), (255, 255, 255), 0.5) + (255,)
    # el emblema, al centro (filas 8 a 23), como un sticker: con un filete blanco alrededor (estilo de la marca)
    e = EMBLEMAS[cual]
    assert len(e) == 16 and all(len(f) >= 16 for f in e), cual
    # (el filete va alrededor de lo que no es blanco: el vapor y los destellos sueltos quedan sin borde)
    lleno = {(7 + i, 8 + j) for j, fila in enumerate(e) for i, ch in enumerate(fila[:16]) if ch in PAL and ch not in "wl"}
    for (x, y) in {(x + dx, y + dy) for (x, y) in lleno for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))} - lleno:
        if 1 <= x < W - 1 and 4 <= y < 25: px[x, y] = (255, 255, 255, 255)
    for j, fila in enumerate(e):
        for i, ch in enumerate(fila[:16]):
            if ch != "." and ch in PAL:
                px[7 + i, 8 + j] = PAL[ch] + (255,)
    # la banda «PACK» (filas 26 a 32, columnas 6 a 23), con las esquinas redondeadas
    for y in range(25, 34):
        for x in range(5, 25):
            if (x in (5, 24)) and (y in (25, 33)): continue
            borde = y in (25, 33) or x in (5, 24)
            px[x, y] = (TINTA if borde else banda) + (255,)
    ancho = 4 * 3 + 3
    x0 = 5 + (20 - ancho) // 2
    for k, letra in enumerate("PACK"):
        for j, fila in enumerate(LETRAS[letra]):
            for i, ch in enumerate(fila):
                if ch == "x": px[x0 + k * 4 + i, 27 + j] = TINTA + (255,)
    return img

def main():
    out = os.path.join(RAIZ, "assets", "drops")
    os.makedirs(out, exist_ok=True)
    vista = sys.argv[1] if len(sys.argv) > 1 else None
    hoja = Image.new("RGBA", ((W * 8 + 16) * 6, H * 8 + 16), (250, 246, 240, 255)) if vista else None
    for n, cual in enumerate(PACKS):
        img = dibuja(cual)
        img.save(os.path.join(out, "pack-" + cual + ".png"), optimize=True)
        if hoja: hoja.paste(img.resize((W * 8, H * 8), Image.NEAREST), (8 + n * (W * 8 + 16), 8))
    if hoja:
        os.makedirs(vista, exist_ok=True)
        hoja.save(os.path.join(vista, "packs-pixel.png"))
    print("listo:", ", ".join("pack-" + c + ".png" for c in PACKS))

if __name__ == "__main__":
    main()
