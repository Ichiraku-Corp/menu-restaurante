#!/usr/bin/env python3
# Dibuja en pixel art las 3 fichas de póker de la Parte 4 (Edgar, 12/12): roja (ruleta), negra (blackjack) y amarilla
# (tragaperras), 32 × 32, con el mismo motor que los ingredientes (scripts/pixel.py): la ficha con sus marcas blancas en el
# borde, el centro un poco más claro y el dibujo de su juego. Sale en assets/drops/ficha-<color>.png.
# Uso: python3 scripts/fichas-pixel.py [carpeta para la hoja de vista previa]
import math, os, sys
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pixel import Lienzo, M  # noqa: E402

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")

FICHAS = {
    "roja": (M("#7E1616", "#B82424", "#E04242", "#FF7A6E", brillo="#FFE2DC"), M("#9E2020", "#D03434", "#F05A50", "#FF9A8E", modo="plano")),
    "negra": (M("#0E1220", "#1E2436", "#343E58", "#5C6A8A", brillo="#C8D2EA"), M("#191F30", "#2A3248", "#424E6C", "#6A7898", modo="plano")),
    "amarilla": (M("#9E6200", "#D99600", "#FFC928", "#FFE689", brillo="#FFF8D8"), M("#C98400", "#EFAE10", "#FFD23A", "#FFE989", modo="plano")),
}
MARCA = M("#C9D1E2", "#E3E8F2", "#F4F6FB", "#FFFFFF", modo="plano")

# El dibujo del centro de cada una (cada letra un color; «.» no toca nada)
DIBUJO = {
    # la ruleta: una rueda con sus rayos
    "roja": (["..www..", ".w.w.w.", "w..w..w", "wwwwwww", "w..w..w", ".w.w.w.", "..www.."], {"w": "#FFFFFF"}),
    # el blackjack: una pica
    "negra": (["...w...", "..www..", ".wwwww.", "wwwwwww", "wwwwwww", ".ww.ww.", "...w...", "..www.."], {"w": "#FFFFFF"}),
    # la tragaperras: un 7
    "amarilla": (["rrrrrr", "rrrrrr", "....rr", "...rr.", "..rr..", "..rr..", "..rr.."], {"r": "#C0262E"}),
}


def ficha(L, color):
    cuerpo, centro = FICHAS[color]
    L.elipse(16, 16, 13.6, 13.6, cuerpo)
    # 8 marcas blancas en el borde, como las de una ficha de casino
    for k in range(8):
        a = math.radians(k * 45 + 22.5)
        ca, sa = math.cos(a), math.sin(a)
        px, py = -sa, ca
        r0, r1, w = 9.6, 13.4, 1.7
        P = [(16 + ca * r0 + px * w, 16 + sa * r0 + py * w), (16 + ca * r1 + px * w, 16 + sa * r1 + py * w),
             (16 + ca * r1 - px * w, 16 + sa * r1 - py * w), (16 + ca * r0 - px * w, 16 + sa * r0 - py * w)]
        L.poli(P, MARCA, borde=False)
    # el centro, un poco más claro y con su raya
    L.elipse(16, 16, 8.4, 8.4, centro)
    filas, pal = DIBUJO[color]
    L.mapa(filas, 16 - len(filas[0]) // 2, 16 - len(filas) // 2, pal)


def imagen(color):
    L = Lienzo(32, 32)
    ficha(L, color)
    col, _tipo = L.pintar()
    im = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    for y in range(32):
        for x in range(32):
            if col[y][x] is not None:
                im.putpixel((x, y), col[y][x] + (255,))
    return im


def main():
    dest = os.path.join(RAIZ, "assets", "drops")
    os.makedirs(dest, exist_ok=True)
    ims = {c: imagen(c) for c in FICHAS}
    for c, im in ims.items():
        im.save(os.path.join(dest, f"ficha-{c}.png"), optimize=True)
    if len(sys.argv) > 1:   # hoja de vista previa: las 3, grandes
        os.makedirs(sys.argv[1], exist_ok=True)
        hoja = Image.new("RGBA", (3 * 32 * 8 + 4 * 24, 32 * 8 + 48), (250, 246, 240, 255))
        for i, (c, im) in enumerate(ims.items()):
            hoja.paste(im.resize((256, 256), Image.NEAREST), (24 + i * (256 + 24), 24), im.resize((256, 256), Image.NEAREST))
        hoja.save(os.path.join(sys.argv[1], "fichas.png"))
    print("listo:", ", ".join(f"ficha-{c}.png" for c in ims))


if __name__ == "__main__":
    main()
