#!/usr/bin/env python3
# El Libro de recetas en pixel art (Edgar, 9/12: «el libro no parece un libro»): un recetario abierto con tapa de cuero,
# esquinas doradas, costura, el grosor de las hojas a los lados y abajo, las páginas que se curvan hacia el lomo y la cinta
# para marcar. Es el fondo del libro en la tablet; el texto y los dibujos van encima (ver drops.css, .db-abierto).
# Sale en assets/drops/libro.png (190 × 120) y assets/drops/libro-hoja.png (una sola hoja, para el teléfono).
# Uso: python3 scripts/libro-pixel.py [carpeta para la vista previa]
import math, os, sys
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pixel import TINTA, hx, mezcla  # noqa: E402

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
W, H = 190, 120
BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]
CUERO = [hx(c) for c in ("#3E140E", "#5A1E16", "#7A2E22", "#94402E", "#B05A40")]
ORO = [hx(c) for c in ("#6A4A00", "#C98A00", "#F2B705", "#FFD84D", "#FFF0A0")]
PAPEL = [hx(c) for c in ("#B89A6A", "#CDB386", "#E2CDA2", "#F2E4C4", "#FFF6E2", "#FFFBF0")]
CANTO = [hx(c) for c in ("#BFA67A", "#E4D2AA", "#F6EAD0")]
CINTA = [hx(c) for c in ("#7A1238", "#B42456", "#E04A7A", "#FF86AA")]
LOMO = 95                                  # el centro del libro (el lomo)


def trama(t, x, y):
    """Escalón con trama: True si este píxel pasa al tono siguiente."""
    return t * 16 > BAYER[y % 4][x % 4] + .5


def hojas(im, x0, x1, y0, y1, lado):
    """Una página abierta: se hunde y oscurece hacia el lomo, y lleva su marco fino."""
    for x in range(x0, x1 + 1):
        d = (x - x0) / (x1 - x0) if lado == "izq" else (x1 - x) / (x1 - x0)   # 0 afuera, 1 en el lomo
        hund = 3 * max(0, (d - .72) / .28) ** 2
        top, bot = y0 + round(hund), y1 + round(hund)
        for y in range(top, bot + 1):
            if d > .86:
                t = (d - .86) / .14
                c = PAPEL[2] if trama(t, x, y) else PAPEL[3]
                if d > .95:
                    c = PAPEL[1] if trama((d - .95) / .05, x, y) else PAPEL[2]
            elif d < .05:
                c = PAPEL[3] if trama(1 - d / .05, x, y) else PAPEL[4]
            else:
                c = PAPEL[4]
                if (y - top) < 3 and d < .6:
                    c = PAPEL[5] if trama(1 - (y - top) / 3, x, y) else PAPEL[4]
            im.putpixel((x, y), c + (255,))
        # el canto de las hojas de abajo (el grosor del libro)
        for k in range(1, 5):
            y = bot + k
            im.putpixel((x, y), (CANTO[k % 2 + 1] if k < 4 else CANTO[0]) + (255,))
        # el marco fino de la página
    return


def main():
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # la tapa de cuero (se ve alrededor de las hojas)
    for y in range(3, 115):
        for x in range(1, W - 1):
            esquina = (x < 3 or x > W - 4) and (y < 5 or y > 112)
            if esquina:
                continue
            t = (x + y * .6) / (W + 70)
            c = CUERO[2]
            if y > 108 or x > W - 6:
                c = CUERO[1]
            if y < 6 or x < 4:
                c = CUERO[3]
            if (x * 13 + y * 7) % 23 == 0:
                c = CUERO[1] if c != CUERO[1] else CUERO[0]
            im.putpixel((x, y), c + (255,))
    # costura alrededor de la tapa
    for x in range(5, W - 5):
        if x % 4 < 2:
            im.putpixel((x, 4), CUERO[4] + (255,)); im.putpixel((x, 112), mezcla(CUERO[4], CUERO[2], .4) + (255,))
    for y in range(6, 111):
        if y % 4 < 2:
            im.putpixel((2, y), CUERO[4] + (255,)); im.putpixel((W - 3, y), mezcla(CUERO[4], CUERO[2], .4) + (255,))
    # el grosor de las hojas a los lados (cantos verticales)
    for (xa, xb) in ((5, 8), (W - 9, W - 6)):
        for x in range(xa, xb + 1):
            for y in range(8, 110):
                k = (x - xa) if xa < LOMO else (xb - x)
                im.putpixel((x, y), (CANTO[(k + 1) % 2 + 1] if k < 3 else CANTO[0]) + (255,))
    # las dos páginas
    hojas(im, 9, LOMO - 2, 6, 103, "izq")
    hojas(im, LOMO + 2, W - 10, 6, 103, "der")
    # el lomo: el pliegue entre las páginas
    for y in range(8, 112):
        for (x, c) in ((LOMO - 1, PAPEL[0]), (LOMO, hx("#6A4A2A")), (LOMO + 1, PAPEL[0])):
            if im.getpixel((x, y))[3] or y < 110:
                im.putpixel((x, y), c + (255,))
    # el marco fino de cada página, con sus esquinitas
    for (x0, x1) in ((13, LOMO - 9), (LOMO + 9, W - 14)):
        for x in range(x0, x1 + 1):
            for y in (10, 99):
                im.putpixel((x, y), hx("#E2C99A") + (255,))
        for y in range(10, 100):
            for x in (x0, x1):
                im.putpixel((x, y), hx("#E2C99A") + (255,))
        for (cx, cy, sx, sy) in ((x0, 10, 1, 1), (x1, 10, -1, 1), (x0, 99, 1, -1), (x1, 99, -1, -1)):
            for (dx, dy) in ((1, 1), (2, 2), (2, 1), (1, 2)):
                im.putpixel((cx + sx * dx, cy + sy * dy), hx("#D2B27A") + (255,))
    # las esquinas doradas de la tapa
    for (cx, cy, sx, sy) in ((1, 3, 1, 1), (W - 2, 3, -1, 1), (1, 114, 1, -1), (W - 2, 114, -1, -1)):
        for i in range(9):
            for j in range(9 - i):
                x, y = cx + sx * i, cy + sy * j
                c = ORO[2]
                if i + j >= 7:
                    c = ORO[1]
                elif i + j <= 2:
                    c = ORO[3]
                if (i, j) == (1, 1):
                    c = ORO[4]
                im.putpixel((x, y), c + (255,))
        im.putpixel((cx + sx * 2, cy + sy * 2), ORO[0] + (255,))
    # la cinta para marcar, que cuelga del lomo
    for y in range(100, H - 1):
        for x in range(LOMO + 6, LOMO + 11):
            u = x - (LOMO + 6)
            if y >= H - 4 and ((u == 2 and y >= H - 3) or (u in (1, 3) and y >= H - 2)):
                continue
            c = CINTA[2] if u in (1, 2) else (CINTA[3] if u == 0 else CINTA[1])
            if y < 104:
                c = CINTA[1]
            im.putpixel((x, y), c + (255,))
    # contorno Azul Noche alrededor de todo
    base = im.copy()
    for y in range(H):
        for x in range(W):
            if base.getpixel((x, y))[3]:
                continue
            for vx, vy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                xx, yy = x + vx, y + vy
                if 0 <= xx < W and 0 <= yy < H and base.getpixel((xx, yy))[3]:
                    im.putpixel((x, y), TINTA + (255,)); break
    dest = os.path.join(RAIZ, "assets", "drops")
    im.save(os.path.join(dest, "libro.png"), optimize=True)
    # una sola hoja (para el teléfono): la página derecha con su canto
    hoja = im.crop((LOMO - 1, 0, W, H))
    hoja.save(os.path.join(dest, "libro-hoja.png"), optimize=True)
    if len(sys.argv) > 1:
        os.makedirs(sys.argv[1], exist_ok=True)
        b = Image.new("RGBA", im.size, (250, 246, 240, 255)); b.alpha_composite(im)
        b.convert("RGB").resize((W * 5, H * 5), Image.NEAREST).save(os.path.join(sys.argv[1], "libro.png"))
    print("libro", im.size)


if __name__ == "__main__":
    main()
