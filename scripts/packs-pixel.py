#!/usr/bin/env python3
# Los 6 packs de los drops en pixel art, de 60 × 80 (Edgar, 9/12: «hazlos un poco más grandes para que tengas espacio para
# ilustrar, ten de referencia a Balatro»). Sobre con bordes dentados y la ilustración ocupando todo el frente; el nombre
# va metido en el dibujo de cada uno, en un lugar distinto («el nombre de los packs viene integrado en el diseño de cada
# paquete, no en un mismo lugar»):
#   TOKIO PACK: una calle de Tokio de noche, solo letreros de neón de comida; el nombre es el letrero grande de arriba
#   EDO PACK: salón de casa japonesa con paredes de bambú; «EDO» escrito en el pergamino y «PACK» en su sello rojo
#   DESSERT PACK: un parfait con fresas; «DESSERT» en la cinta de regalo y «PACK» en la etiqueta que cuelga
#   CHEF PACK: solo la cabeza de Shibu con sus lentes; «CHEF» gigante detrás de sus orejas y «PACK» en la cinta de llamas
#   SPECIAL PACK: el espacio, el camino arcoíris y la estrella; «SPECIAL» en arco dorado sobre la estrella
#   IDOL PACK: la corona en la tarima con los focos; «IDOL PACK» en bombillos en el frente de la tarima
# Sale en assets/drops/pack-<id>.png (en la tablet se agranda ×1,5 sin suavizar).
# Uso: python3 scripts/packs-pixel.py [carpeta para la vista previa]
import math, os, random, sys
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pixel import Capa, Lienzo, M, TINTA, hx, mezcla  # noqa: E402

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
W, H = 60, 80
VX0, VY0, VX1, VY1 = 3, 7, 56, 72          # la ilustración ocupa todo el sobre (54 × 66); el nombre va adentro

F57 = {
    "A": [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
    "C": [".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."],
    "D": ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
    "E": ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
    "F": ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
    "H": ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
    "I": ["###", ".#.", ".#.", ".#.", ".#.", ".#.", "###"],
    "K": ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
    "L": ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
    "O": [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
    "P": ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
    "R": ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
    "S": [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
    "T": ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
}
F35 = {"P": ["##.", "#.#", "##.", "#..", "#.."], "A": [".#.", "#.#", "###", "#.#", "#.#"],
       "C": [".##", "#..", "#..", "#..", ".##"], "K": ["#.#", "#.#", "##.", "#.#", "#.#"]}


def ancho(palabra, f):
    return sum(len(f[c][0]) for c in palabra) + len(palabra) - 1


def texto(im, x, y, palabra, f, color, borde=TINTA):
    pts = set()
    for c in palabra:
        g = f[c]
        for j, fila in enumerate(g):
            for i, ch in enumerate(fila):
                if ch == "#":
                    pts.add((x + i, y + j))
        x += len(g[0]) + 1
    if borde:
        for (px, py) in pts:
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1, 2):
                    q = (px + dx, py + dy)
                    if q not in pts and 0 <= q[0] < im.width and 0 <= q[1] < im.height:
                        im.putpixel(q, borde + (255,))
    for (px, py) in pts:
        im.putpixel((px, py), color + (255,))


BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]


def degradado(im, caja, colores, vertical=True):
    """Degradado en escalones con trama (como el pixel art de verdad): colores de arriba a abajo."""
    x0, y0, x1, y1 = caja
    n = len(colores) - 1
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            t = ((y - y0) / max(1, y1 - y0)) if vertical else ((x - x0) / max(1, x1 - x0))
            p = t * n
            k = min(n - 1, int(p)); f = p - k
            c = colores[k + 1] if f * 16 > BAYER[y % 4][x % 4] + 0.5 else colores[k]
            im.putpixel((x, y), c + (255,))


def pegar(im, L, x0, y0):
    col, _ = L.pintar()
    for y in range(L.h):
        for x in range(L.w):
            if col[y][x] is not None and 0 <= x0 + x < im.width and 0 <= y0 + y < im.height:
                im.putpixel((x0 + x, y0 + y), col[y][x] + (255,))


def mezclar(im, x, y, c, t):
    if 0 <= x < im.width and 0 <= y < im.height:
        r, g, b, a = im.getpixel((x, y))
        if a:
            im.putpixel((x, y), mezcla((r, g, b), c, t) + (255,))


def destello(im, x, y, c=(255, 255, 255), c2=(255, 230, 140), grande=False):
    pts = [(0, 0, c), (1, 0, c2), (-1, 0, c2), (0, 1, c2), (0, -1, c2)]
    if grande:
        pts += [(2, 0, c2), (-2, 0, c2), (0, 2, c2), (0, -2, c2)]
    for (dx, dy, col) in pts:
        if 0 <= x + dx < im.width and 0 <= y + dy < im.height:
            im.putpixel((x + dx, y + dy), col + (255,))


# ------------------------------------------------------------------ el sobre
def sobre(ilustracion, c_borde, c_borde2):
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for y in range(3, H - 3):
        for x in range(1, W - 1):
            im.putpixel((x, y), c_borde + (255,))
    for x in range(1, W - 1):   # bordes dentados arriba y abajo, con rayas
        diente = 0 if x % 4 < 2 else 1
        for y in range(diente, 7):
            im.putpixel((x, y), (c_borde2 if x % 2 else c_borde) + (255,))
        for y in range(H - 7, H - diente):
            im.putpixel((x, y), (c_borde2 if x % 2 else c_borde) + (255,))
    vent = Image.new("RGBA", (VX1 - VX0 + 1, VY1 - VY0 + 1), (0, 0, 0, 0))
    ilustracion(vent)
    im.alpha_composite(vent, (VX0, VY0))
    for x in range(VX0 - 1, VX1 + 2):
        im.putpixel((x, VY0 - 1), TINTA + (255,)); im.putpixel((x, VY1 + 1), TINTA + (255,))
    for y in range(VY0 - 1, VY1 + 2):
        im.putpixel((VX0 - 1, y), TINTA + (255,)); im.putpixel((VX1 + 1, y), TINTA + (255,))
    for y in range(3, H - 3):   # brillo del plástico (una franja en diagonal)
        for x in range(1, W - 1):
            u = x + y * 0.42
            if 12 <= u <= 14.5 or 17 <= u <= 17.9:
                dentro = VX0 <= x <= VX1 and VY0 <= y <= VY1
                mezclar(im, x, y, (255, 255, 255), 0.1 if dentro else 0.3)
    base = im.copy()
    for y in range(H):
        for x in range(W):
            if base.getpixel((x, y))[3]:
                continue
            for vx, vy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                xx, yy = x + vx, y + vy
                if 0 <= xx < W and 0 <= yy < H and base.getpixel((xx, yy))[3]:
                    im.putpixel((x, y), TINTA + (255,)); break
    return im


# ------------------------------------------------------------------ SPECIAL PACK: espacio, camino arcoíris y estrella
# «SPECIAL» va en letras de oro haciendo un arco sobre la estrella, y «PACK» debajo del arco.
def letras_arco(v, palabra, x, y0, curva, color, sombra, luz):
    """Letras 5 × 7 en arco (las de los extremos más abajo), con sombra corrida y contorno."""
    letras, sombras = {}, set()
    total = ancho(palabra, F57)
    centro = x + total / 2
    for c in palabra:
        g = F57[c]
        cx = x + len(g[0]) / 2
        dy = round(curva * ((cx - centro) / (total / 2)) ** 2)
        for j, fila in enumerate(g):
            for i, ch in enumerate(fila):
                if ch == "#":
                    letras[(x + i, y0 + dy + j)] = luz if j == 0 else color
                    sombras.add((x + i + 1, y0 + dy + j + 1))
        x += len(g[0]) + 1
    todo = set(letras) | sombras
    for (px, py) in todo:
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            q = (px + dx, py + dy)
            if q not in todo and 0 <= q[0] < v.width and 0 <= q[1] < v.height:
                v.putpixel(q, TINTA + (255,))
    for q in sombras - set(letras):
        if 0 <= q[0] < v.width and 0 <= q[1] < v.height:
            v.putpixel(q, sombra + (255,))
    for q, c in letras.items():
        if 0 <= q[0] < v.width and 0 <= q[1] < v.height:
            v.putpixel(q, c + (255,))


def il_special(v):
    w, h = v.size
    degradado(v, (0, 0, w - 1, h - 1), [hx("#0B0A24"), hx("#1A1250"), hx("#2E1A6E"), hx("#4A2490")])
    rnd = random.Random(7)
    for _ in range(54):
        x, y = rnd.randrange(w), rnd.randrange(h)
        v.putpixel((x, y), ((255, 255, 255) if rnd.random() < .6 else hx("#FFE08A")) + (255,))
    for (x, y) in ((4, 20), (49, 22), (46, 46), (6, 44)):
        destello(v, x, y)
    # el camino arcoíris que sale del fondo y llega adelante
    colores = [hx(c) for c in ("#FF4D6D", "#FF9A3C", "#FFD23A", "#4FD16A", "#3FA6EC", "#8E5CF0")]
    for y in range(30, h):
        t = (y - 30) / (h - 31)
        cx = 41 - 20 * t ** 1.2 + 3 * math.sin(t * 4.4)
        anc = 3 + 36 * t ** 1.5
        for x in range(w):
            u = (x + .5 - (cx - anc / 2)) / anc
            if 0 <= u < 1:
                c = colores[min(5, int(u * 6))]
                if (y + int(t * 9)) % 6 == 0:
                    c = mezcla(c, (255, 255, 255), .45)
                v.putpixel((x, y), c + (255,))
            elif -0.05 <= u < 0 or 1 <= u < 1.05:
                v.putpixel((x, y), (255, 255, 255, 255))
    # la estrella
    L = Lienzo(32, 32)
    P = []
    for k in range(10):
        a = -math.pi / 2 + k * math.pi / 5
        r = 14.6 if k % 2 == 0 else 6.2
        P.append((16 + r * math.cos(a), 16.8 + r * math.sin(a)))
    L.poli(P, M("#C98400", "#F2B705", "#FFD84D", "#FFF0A0", brillo="#FFFFFF"), centro=(16, 16.8), radios=(12, 12))
    L.mapa(["jj", "j."], 11, 11, {"j": "#FFFFFF"})
    pegar(v, L, 11, 18)
    # el nombre en arco
    letras_arco(v, "SPECIAL", 7, 2, 4, hx("#FFD84D"), hx("#B87A00"), hx("#FFF4B0"))
    texto(v, 20, 12, "PACK", F35, (255, 255, 255))
    destello(v, 50, 4, grande=True); destello(v, 3, 6)


# ------------------------------------------------------------------ IDOL PACK: la corona en la tarima con los focos
# El nombre va adelante, en el frente de la tarima, con letras de bombillos como una marquesina.
def il_idol(v):
    w, h = v.size
    degradado(v, (0, 0, w - 1, h - 1), [hx("#1A0B33"), hx("#2C1150"), hx("#3E1866"), hx("#2A0F48")])
    for x in range(w):   # el telón a los lados y la cenefa de arriba
        for y in range(52):
            if x < 7 - 2 * math.sin(y / 6) or x > w - 8 + 2 * math.sin(y / 6):
                c = hx("#8E1A3A") if (x // 2) % 2 else hx("#B0284E")
                v.putpixel((x, y), c + (255,))
    for x in range(w):
        for y in range(5):
            v.putpixel((x, y), (hx("#B0284E") if (x // 3) % 2 else hx("#8E1A3A")) + (255,))
        if x % 6 < 3:
            v.putpixel((x, 5), hx("#8E1A3A") + (255,))
        v.putpixel((x, 1), hx("#FFC94D") + (255,)) if x % 2 == 0 else None
    # los focos apuntando a la corona
    for (fx, fy) in ((3, 6), (w - 4, 6)):
        for y in range(7, 50):
            for x in range(w):
                tx = fx + (27 - fx) * (y - fy) / (38 - fy)
                if abs(x + .5 - tx) <= 1 + (y - fy) * 0.3:
                    mezclar(v, x, y, hx("#FFF3C4"), 0.2)
        L = Lienzo(7, 6)
        L.rect(1, 1, 5, 4, M("#2A2A33", "#3A3D4A", "#5A5E70", "#8A8EA0"))
        pegar(v, L, fx - 3, fy - 2)
        v.putpixel((fx, fy + 3), hx("#FFF3C4") + (255,))
    # el piso de la tarima
    for y in range(42, 53):
        for x in range(w):
            c = hx("#8E5A2E") if (y - 42) % 3 else hx("#6A3E1E")
            if y == 42:
                c = hx("#C9894E")
            v.putpixel((x, y), c + (255,))
    for y in range(39, 45):
        for x in range(12, 43):
            if ((x - 27.5) / 15) ** 2 + ((y - 42) / 3) ** 2 <= 1:
                mezclar(v, x, y, hx("#FFF3C4"), 0.45)
    # la corona
    L = Lienzo(30, 24)
    ORO = M("#8A5A00", "#C98A00", "#F2B705", "#FFD84D", brillo="#FFF6C2", modo="cilv")
    L.poli([(2, 9), (8, 15), (15, 3), (22, 15), (28, 9), (25.5, 20), (4.5, 20)], ORO, centro=(15, 12), radios=(13, 9))
    L.rect(4, 19, 26, 22, M("#8A5A00", "#C98A00", "#F2B705", "#FFD84D", modo="cilh"))
    for (cx, cy, c) in ((15, 13, "r"), (9, 16, "s"), (21, 16, "s")):
        gema = {"r": M("#8E1A2A", "#C42A3E", "#EE4A5E", "#FF9AA6", brillo="#FFFFFF"), "s": M("#123E78", "#1E5CA8", "#3FA6EC", "#9EDCF8", brillo="#FFFFFF")}[c]
        L.elipse(cx, cy, 2, 2, gema)
    for (cx, cy) in ((2, 9), (15, 3), (28, 9)):
        L.elipse(cx, cy, 1.7, 1.7, M("#C98A00", "#F2B705", "#FFF0A0", "#FFFFFF"))
    pegar(v, L, 12, 19)
    for (x, y) in ((13, 14), (42, 12), (27, 10), (10, 30), (45, 28)):
        destello(v, x, y, grande=(x == 27))
    # el frente de la tarima con la marquesina de bombillos
    for y in range(53, h):
        for x in range(w):
            v.putpixel((x, y), (hx("#4A0C22") if y > 54 else (hx("#C9A04E") if y == 53 else hx("#7A1A3A"))) + (255,))
    pts = []
    x = 4
    for c in "IDOL PACK":
        if c == " ":
            x += 3
            continue
        for j, fila in enumerate(F57[c]):
            for i, ch in enumerate(fila):
                if ch == "#":
                    pts.append((x + i, 57 + j))
        x += len(F57[c][0]) + 1
    for (px, py) in pts:
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            mezclar(v, px + dx, py + dy, hx("#FFC94D"), .3)
    for k, (px, py) in enumerate(pts):
        v.putpixel((px, py), (hx("#FFF8D0") if (px + py) % 2 else hx("#FFC94D")) + (255,))
    for x in range(1, w, 3):
        v.putpixel((x, 54), hx("#FFF3A0") + (255,))


# ------------------------------------------------------------------ EDO PACK: salón de casa japonesa con paredes de bambú
# El nombre va escrito en el pergamino colgado del tokonoma: «EDO» en tinta, de arriba abajo, y «PACK» en el sello rojo.
def _rect(v, x0, y0, x1, y1, c):
    for y in range(max(0, y0), min(v.height, y1 + 1)):
        for x in range(max(0, x0), min(v.width, x1 + 1)):
            v.putpixel((x, y), c + (255,))


def il_edo(v):
    w, h = v.size
    # el techo de tablas y la viga
    _rect(v, 0, 0, w - 1, 3, hx("#3A2212"))
    for x in range(0, w, 7):
        _rect(v, x, 0, x, 3, hx("#2A180C"))
    _rect(v, 0, 4, w - 1, 6, hx("#7A4A24"))
    _rect(v, 0, 4, w - 1, 4, hx("#9A6436"))
    _rect(v, 0, 6, w - 1, 6, hx("#4A2C16"))
    # la pared de bambú (cañas verticales con nudos)
    tonos = [hx(c) for c in ("#2E5E2E", "#3F7E3C", "#5A9E4A", "#86C266", "#BCE294")]
    rnd = random.Random(3)
    x = 18
    while x < w:
        anc = rnd.choice((4, 4, 5))
        nodo0 = rnd.randrange(0, 8)
        for xx in range(x, min(w, x + anc)):
            u = (xx - x) / (anc - 1)
            k = 3 if u < 0.3 else (4 if u < 0.45 else (2 if u < 0.8 else 1))
            for y in range(7, 52):
                c = tonos[k]
                if (y - nodo0) % 9 == 0:
                    c = tonos[0]
                elif (y - nodo0) % 9 == 1:
                    c = tonos[min(4, k + 1)]
                v.putpixel((xx, y), c + (255,))
        if x + anc < w:
            _rect(v, x + anc, 7, x + anc, 51, hx("#1E3A1E"))
        x += anc + 1
    for y in range(7, 10):   # la sombra de la viga sobre la pared
        for x in range(18, w):
            mezclar(v, x, y, hx("#10200E"), .45 - (y - 7) * .13)
    # la ventana redonda con el papel shoji iluminado y la sombra de una rama de ciruelo
    cx, cy, r = 35.5, 22.5, 11.5
    for y in range(7, 40):
        for x in range(20, 52):
            d = math.hypot(x + .5 - cx, y + .5 - cy)
            if d <= r:
                c = hx("#FFF0CC") if d < r * .55 else (hx("#F8E4B4") if d < r * .85 else hx("#EED29A"))
                if (x - 24) % 4 == 0 or (y - 11) % 4 == 0:
                    c = hx("#9A6A3A")
                v.putpixel((x, y), c + (255,))
            elif d <= r + 1.6:
                v.putpixel((x, y), (hx("#5A3418") if d <= r + .8 else hx("#3A2212")) + (255,))
    for (x, y) in ((27, 16), (28, 16), (29, 17), (30, 17), (31, 18), (32, 18), (33, 19), (31, 15), (30, 14), (34, 20),
                   (35, 20), (36, 21), (37, 22), (29, 13), (35, 19), (36, 18), (37, 18)):
        if v.getpixel((x, y))[:3] != hx("#9A6A3A"):
            v.putpixel((x, y), hx("#B08A5A") + (255,))
    for (x, y) in ((30, 13), (36, 17), (38, 22), (32, 17)):
        v.putpixel((x, y), hx("#E8708A") + (255,))
    # el tokonoma (el rincón de honor): pared de barro, piso alzado y pilar de madera
    for y in range(7, 52):
        for x in range(0, 17):
            c = hx("#D8C79C") if (x * 7 + y * 3) % 11 else hx("#CDBB8E")
            v.putpixel((x, y), c + (255,))
    for y in range(7, 11):
        for x in range(0, 17):
            mezclar(v, x, y, hx("#3A2A14"), .5 - (y - 7) * .12)
    _rect(v, 0, 52, 17, 53, hx("#5A3418")); _rect(v, 0, 52, 17, 52, hx("#8E5A2E"))
    _rect(v, 17, 4, 19, 53, hx("#9A6436")); _rect(v, 17, 4, 17, 53, hx("#C08A52")); _rect(v, 19, 4, 19, 53, hx("#6A4020"))
    for y in range(8, 52, 7):
        v.putpixel((18, y), hx("#7A4A24") + (255,))
    # el pergamino colgado con el nombre: «EDO» en tinta y el sello rojo con «PA / CK»
    _rect(v, 8, 7, 9, 8, hx("#3A2212"))
    _rect(v, 2, 9, 15, 9, hx("#3A2212"))
    _rect(v, 3, 10, 14, 50, hx("#3E4A6E"))
    _rect(v, 4, 11, 13, 49, hx("#F4ECD8"))
    _rect(v, 4, 11, 13, 11, hx("#D9CDB0"))
    _rect(v, 2, 51, 15, 51, hx("#3A2212"))
    v.putpixel((1, 51), hx("#C9A04E") + (255,)); v.putpixel((16, 51), hx("#C9A04E") + (255,))
    texto(v, 6, 12, "E", F57, hx("#1A1A22"), borde=None)
    texto(v, 6, 20, "D", F57, hx("#1A1A22"), borde=None)
    texto(v, 6, 28, "O", F57, hx("#1A1A22"), borde=None)
    _rect(v, 4, 36, 13, 48, hx("#C8302E"))
    _rect(v, 4, 36, 13, 36, hx("#E0483E"))
    texto(v, 5, 37, "PA", F35, hx("#FFE6D0"), borde=None)
    texto(v, 5, 43, "CK", F35, hx("#FFE6D0"), borde=None)
    # el piso de tatami en perspectiva
    for y in range(54, h):
        for x in range(w):
            c = hx("#CDC283") if (x + y) % 3 else hx("#BDB274")
            v.putpixel((x, y), c + (255,))
    _rect(v, 20, 52, w - 1, 52, hx("#5A3418")); _rect(v, 0, 53, w - 1, 53, hx("#3A2212"))
    for y in (54, 60):
        _rect(v, 0, y, w - 1, y, hx("#2E4A34"))
    for x0 in (-14, 4, 22, 40, 58):
        for y in range(54, h):
            x = round(27 + (x0 - 27) * (1 + (y - 54) * .05))
            if 0 <= x < w:
                v.putpixel((x, y), hx("#2E4A34") + (255,))
    # el farol de papel (andon) a la derecha, encendido
    for y in range(28, 60):
        for x in range(34, 54):
            d = math.hypot(x - 46.5, y - 42)
            if d < 11:
                mezclar(v, x, y, hx("#FFE6A0"), .3 * (1 - d / 11))
    L = Lienzo(11, 21)
    MAD = M("#2A160A", "#4A2A12", "#6A3E1E", "#8E5A2E", modo="plano")
    L.rect(1, 2, 9, 15, M("#F2C86E", "#FFE09A", "#FFF0C8", "#FFFBEA", modo="esfera"))
    L.rect(0, 0, 10, 1, MAD); L.rect(0, 16, 10, 16, MAD)
    L.rect(0, 0, 0, 20, MAD); L.rect(10, 0, 10, 20, MAD)
    L.rect(1, 8, 9, 8, MAD)
    pegar(v, L, 41, 33)
    # la mesa baja con la tabla de nigiris y el té
    L = Lienzo(36, 14)
    PATA = M("#1E0E08", "#2E160C", "#3E2012", "#5A3018", modo="plano")
    L.rect(4, 6, 6, 12, PATA); L.rect(29, 6, 31, 12, PATA)
    L.elipse(18, 6, 17.4, 3.6, M("#2A120A", "#4A1E10", "#6E2E18", "#9A4A2A", modo="cilh"))
    L.rect(4, 1, 22, 5, M("#9C6A34", "#C48E4E", "#E2B070", "#F4D09A", modo="plano"))
    for nx in (5, 13):
        L.elipse(nx + 4, 4, 3.8, 1.9, M("#C9C9D6", "#E6E9F0", "#F8F9FC", "#FFFFFF"))
        L.elipse(nx + 4, 2.6, 4, 1.7, M("#D8582A", "#F2783A", "#FF9A5A", "#FFC49A", brillo="#FFE6D6"))
        L.mapa(["w.w.w"], nx + 2, 2, {"w": "#FFD8C0"})
    L.rect(26, 0, 30, 5, M("#3E5A3A", "#5A7E52", "#7EA470", "#A8C896", modo="cilv"))
    L.rect(27, 0, 29, 0, M("#C9E0A8", "#C9E0A8", "#C9E0A8", "#C9E0A8", modo="plano"))
    pegar(v, L, 6, 51)
    # los cojines (zabuton) adelante
    L = Lienzo(18, 6)
    L.poli([(2, 0), (16, 0), (18, 5.9), (0, 5.9)], M("#5A1E3A", "#7E2A50", "#A23A68", "#C25A86", modo="cilh"))
    pegar(v, L, 1, 61); pegar(v, L, 35, 61)


# ------------------------------------------------------------------ DESSERT PACK: un parfait con fresas
# El nombre va en una cinta de regalo cruzada sobre la copa («DESSERT») y en la etiqueta que cuelga de ella («PACK»).
def il_dessert(v):
    w, h = v.size
    degradado(v, (0, 0, w - 1, h - 1), [hx("#FFE0EE"), hx("#FFC8E0"), hx("#FBAED0")])
    for y in range(2, h, 7):
        for x in range((y // 7) % 2 * 4 + 2, w, 8):
            for (dx, dy) in ((0, 0), (1, 0), (0, 1), (1, 1)):
                if 0 <= x + dx < w and 0 <= y + dy < h:
                    v.putpixel((x + dx, y + dy), hx("#FFF0F6") + (255,))
    L = Lienzo(40, 62)
    VID = M("#8FB8D6", "#B8D6EA", "#DCEEF8", "#F4FBFF", modo="cilv")
    L.rect(15, 56, 24, 58, VID); L.rect(9, 58, 30, 61, VID, r=1)
    L.rect(17, 47, 22, 56, VID)
    L.poli([(4, 17), (35, 17), (32.6, 40), (26, 47), (14, 47), (7.4, 40)], VID)
    capas = [(18, 24, M("#C2386A", "#E05A8A", "#F58AAE", "#FFC2D6", modo="liso")),
             (24, 30, M("#D8C8A8", "#EFE2C6", "#FFF6E6", "#FFFFFF", modo="liso")),
             (30, 37, M("#5A2A6E", "#7A3E8E", "#9A5AAE", "#C08ED0", modo="liso")),
             (37, 46, M("#D8A040", "#EFBE5A", "#FFD67A", "#FFEAA8", modo="liso"))]
    for (y0, y1, mat) in capas:
        pts = [(x, y) for y in range(y0, y1) for x in range(40) if L.op[y][x] == 3]
        L.pix(pts, mat, borde=False)
    L.mapa(["w"] * 14, 7, 19, {"w": "#FFFFFF"})
    CREMA = M("#C9C2D6", "#E6E2EE", "#FAF8FC", "#FFFFFF")
    for (cx, cy, r) in ((19.5, 14.6, 11.6), (13.6, 10.6, 6.2), (25.4, 10.6, 6.2), (19.5, 6.4, 6)):
        L.elipse(cx, cy, r, r * 0.7, CREMA)
    L.poli([(29, 1), (32.6, 0), (24, 15), (21.6, 14)], M("#8E5A1E", "#B87A30", "#DDA050", "#F2C47A", modo="cilv"))
    FRESA = M("#8E1A2A", "#C42A3E", "#EE4A5E", "#FF9AA6", brillo="#FFFFFF")
    L.elipse(11.6, 7, 4.4, 3.8, FRESA)
    L.mapa(["g.g.g", ".ggg."], 9, 2, {"g": "#2A7E48"})
    L.mapa(["y...y", "..y..", "y...y"], 10, 6, {"y": "#FFE6A0"})
    L.elipse(21, 3, 3, 2.8, FRESA)
    L.linea([(21, 0), (23.4, -2.4)], M("#2A5A2A", "#3A7A3A", "#4A9A4A", "#6ABA6A"), g=1, borde=False)
    pegar(v, L, 7, 1)
    # la cinta de regalo cruzada con «DESSERT»
    for (x0, x1, sx) in ((0, 7, 1), (46, 53, -1)):   # las puntas dobladas, detrás
        for y in range(33, 45):
            for x in range(x0, x1 + 1):
                corte = abs(y - 41) <= (x - x0 if sx > 0 else x1 - x) * .6 and y >= 41 - 0
                if not corte:
                    v.putpixel((x, y), hx("#9A2048") + (255,))
    for y in range(30, 42):
        for x in range(3, 51):
            c = hx("#E0456E")
            if y == 31:
                c = hx("#FF7A9A")
            elif y == 40:
                c = hx("#B02A54")
            v.putpixel((x, y), c + (255,))
    base = v.copy()
    for y in range(28, 47):   # el contorno de la cinta
        for x in range(w):
            pal = base.getpixel((x, y))[:3]
            if pal in (hx("#E0456E"), hx("#FF7A9A"), hx("#B02A54"), hx("#9A2048")):
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                xx, yy = x + dx, y + dy
                if 0 <= xx < w and 0 <= yy < h and base.getpixel((xx, yy))[:3] in (hx("#E0456E"), hx("#FF7A9A"), hx("#B02A54"), hx("#9A2048")):
                    v.putpixel((x, y), TINTA + (255,)); break
    texto(v, 7, 32, "DESSERT", F57, hx("#FFF6FA"), borde=None)
    # la etiqueta que cuelga con «PACK»
    v.putpixel((26, 42), TINTA + (255,)); v.putpixel((27, 43), TINTA + (255,))
    for y in range(44, 53):
        for x in range(17, 38):
            esquina = (x in (17, 37)) and (y in (44, 52))
            if esquina:
                continue
            borde = x in (17, 37) or y in (44, 52)
            v.putpixel((x, y), (TINTA if borde else (hx("#FFF6E6") if y < 50 else hx("#F4E2D0"))) + (255,))
    v.putpixel((19, 46), hx("#F58AAE") + (255,))
    texto(v, 21, 46, "PACK", F35, hx("#D2386A"), borde=None)
    for (x, y) in ((4, 8), (48, 14), (47, 54), (6, 56)):
        destello(v, x, y)


# ------------------------------------------------------------------ CHEF PACK: solo la cabeza de Shibu, con sus lentes
# (Edgar, 9/12: «el de el chef es solo la cabeza»). «CHEF» en letras gigantes detrás de sus orejas y «PACK» en una cinta
# roja con llamas, como su pañuelo.
PAL_SHIBU = {k: hx(v) for k, v in {
    'k': '#1B2D6B',
    'o': '#F2AE6A', 'O': '#D98A48', 'D': '#B86A34', 'q': '#FFD09A',
    'W': '#FFFFFF', 'w': '#EDE6DE', 'v': '#D2C8C0', 'p': '#F4B4B4',
    'K': '#16181F', 'g': '#3E4456', 'i': '#FFFFFF', 'b': '#6A3E1E', 'B': '#94603A', 'r': '#B03A4A', 'R': '#6E1E2A',
}.items()}

def cabeza_shibu():
    c = Capa(46, 44)
    # orejas
    c.poli([(3.6, 19), (8.4, 1.4), (19, 11)], 'o')
    c.poli([(42.4, 19), (37.6, 1.4), (27, 11)], 'o')
    c.poli([(7, 15.6), (9.2, 5.6), (15.6, 11.6)], 'w')
    c.poli([(39, 15.6), (36.8, 5.6), (30.4, 11.6)], 'w')
    c.poli([(8.4, 13.4), (9.6, 7.8), (13.4, 11.4)], 'p')
    c.poli([(37.6, 13.4), (36.4, 7.8), (32.6, 11.4)], 'p')
    # la cabeza
    c.elipse(23, 23.6, 18.6, 15.4, 'o')
    # el mechón de arriba
    c.poli([(18, 10.6), (20.4, 6.2), (22, 9.4), (23.6, 5.4), (25.2, 9.4), (27.4, 6.4), (28.6, 10.6)], 'o')
    # cachetes y hocico blancos, con pelusa a los lados
    c.elipse(23, 32.6, 17.6, 9.6, 'W', solo='o')
    c.poli([(4.6, 28), (1.4, 33.4), (5.6, 33), (3.4, 37.6), (8.6, 36.6), (8, 40.6), (13, 39), (16, 42.6), (23, 41.4),
            (30, 42.6), (33, 39), (38, 40.6), (37.4, 36.6), (42.6, 37.6), (40.4, 33), (44.6, 33.4), (41.4, 28)], 'W')
    c.elipse(23, 31.4, 7.4, 5, 'W')
    # sombras del pelo naranja (abajo y a la derecha) y luz arriba a la izquierda
    for y in range(44):
        for x in range(46):
            if c.get(x, y) == 'o':
                u = (x - 23) / 18.6; t = (y - 23.6) / 15.4
                if u * .5 + t * .7 > .52:
                    c.put(x, y, 'O')
                elif u * -.6 + t * -.7 > .72 or (u * -.6 + t * -.7 > .6 and (x + y) % 2):
                    c.put(x, y, 'q')
            elif c.get(x, y) == 'W':
                if y >= 38 or (x >= 36 and y >= 33):
                    c.put(x, y, 'w')
    # cejas (dos manchitas claras)
    c.elipse(16, 13.6, 1.9, 1.3, 'w'); c.elipse(30, 13.6, 1.9, 1.3, 'w')
    # los lentes oscuros con la correa
    c.rect(2, 19, 44, 20, 'b'); c.rect(2, 19, 44, 19, 'B')
    c.poli([(7, 17), (21, 17), (21, 22), (19.6, 24.4), (9, 24.4), (7.4, 22.6)], 'K')
    c.poli([(25, 17), (39, 17), (38.6, 22.6), (37, 24.4), (26.4, 24.4), (25, 22)], 'K')
    c.rect(20, 17, 26, 18, 'K')
    for (x0, y0) in ((9, 18), (27, 18)):
        c.trazo((x0, y0 + 3), (x0 + 3, y0), 'i', solo='K')
        c.trazo((x0 + 2, y0 + 4), (x0 + 6, y0), 'g', solo='K')
    # nariz, boca
    c.mapa([".KKKKK.",
            "KgKKKKK",
            ".KKKKK.",
            "..KKK.."], 20, 27)
    c.mapa(["...K...",
            "..KrK..",
            ".K.R.K."], 20, 31)
    c.contorno('k')
    return c


def letras_grandes(v, x, y, palabra, color, sombra, borde=TINTA):
    """Letras de la fuente 5 × 7 al doble de tamaño, con su volumen (sombra corrida) y el contorno."""
    pts = set()
    for c in palabra:
        for j, fila in enumerate(F57[c]):
            for i, ch in enumerate(fila):
                if ch == "#":
                    for dx in (0, 1):
                        for dy in (0, 1):
                            pts.add((x + 2 * i + dx, y + 2 * j + dy))
        x += 2 * len(F57[c][0]) + 2
    vol = {(px + 1, py + 1) for (px, py) in pts} | {(px + 1, py + 2) for (px, py) in pts}
    for (px, py) in pts | vol:
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            q = (px + dx, py + dy)
            if q not in pts and q not in vol and 0 <= q[0] < v.width and 0 <= q[1] < v.height:
                v.putpixel(q, borde + (255,))
    for (px, py) in vol - pts:
        if 0 <= px < v.width and 0 <= py < v.height:
            v.putpixel((px, py), sombra + (255,))
    for (px, py) in pts:
        if 0 <= px < v.width and 0 <= py < v.height:
            v.putpixel((px, py), color + (255,))


def il_chef(v):
    w, h = v.size
    degradado(v, (0, 0, w - 1, h - 1), [hx("#FFD36A"), hx("#FFB443"), hx("#F58A32"), hx("#E8602A")])
    for y in range(h):   # rayos de sol desde la cabeza
        for x in range(w):
            a = math.atan2(y - 36, x - 27)
            if int((a + math.pi) / (math.pi / 9)) % 2 == 0:
                mezclar(v, x, y, (255, 246, 214), .16)
    # las llamas detrás, a los lados
    for (cx, sentido) in ((5, 1), (48, -1)):
        for k, (dx, alto, c) in enumerate(((-4, 16, "#E8402A"), (0, 22, "#FF7A2E"), (4, 14, "#FFB443"), (1, 12, "#FFE08A"))):
            for y in range(h - alto - 8, h - 8):
                t = (y - (h - alto - 8)) / alto
                media = 1 + 4.6 * t ** .8
                xc = cx + sentido * dx * .6 + math.sin(t * 5 + k) * 1.2
                for x in range(int(xc - media), int(xc + media) + 1):
                    if 0 <= x < w:
                        v.putpixel((x, y), hx(c) + (255,))
    letras_grandes(v, 5, 1, "CHEF", hx("#FFF6E0"), hx("#B8283A"))
    # la cabeza de Shibu
    v.alpha_composite(cabeza_shibu().img(PAL_SHIBU), (4, 13))
    # la cinta roja con llamas y «PACK»
    for y in range(57, h):
        for x in range(w):
            v.putpixel((x, y), (hx("#C42A36") if y > 57 else TINTA) + (255,))
    for x in range(w):
        alto = 2 + (1 if x % 6 in (1, 2) else 0) + (1 if x % 6 == 2 else 0)
        for y in range(h - alto, h):
            v.putpixel((x, y), (hx("#FFC96A") if y > h - alto else hx("#FF8A3E")) + (255,))
    texto(v, 16, 58, "PACK", F57, hx("#FFF6E0"), borde=None)
    for (x, y) in ((4, 20), (49, 24), (50, 9)):
        destello(v, x, y)


# ------------------------------------------------------------------ TOKIO PACK: solo letreros de neón de comida, de noche
# (Edgar, 9/12: «que solo sean los letreros neón y ya, no con maids»). Una calle de Tokio de noche: el letrero grande
# «TOKIO PACK» cruzado arriba y los de comida colgados de los edificios (ramen, bubble tea, onigiri, pescado, dango y
# farolito), con su reflejo en el piso mojado.
SIMBOLOS = {
    "ramen": ["#..#..#....",
              ".#..#..#...",
              "#..#..#..##",
              "........##.",
              "###########",
              "#.##.##.#.#",
              ".#.......#.",
              "..#######.."],
    "boba": ["....#..",
             "...#...",
             "#######",
             "#.....#",
             ".#...#.",
             ".#.#.#.",
             ".##.##.",
             "..###.."],
    "onigiri": ["....#....",
                "...#.#...",
                "..#...#..",
                ".#.....#.",
                "#.#####.#",
                "#.#####.#",
                "#########"],
    "pez": ["...#......",
            ".#####..#.",
            "#.#...###.",
            "#.....###.",
            ".#####..#.",
            "...#......"],
    "dango": ["......#",
              ".##.##.",
              "#..#..#",
              ".##.##.",
              "#......"],
    "farol": [".###.",
              "#####",
              "#...#",
              "#####",
              "#...#",
              "#####",
              ".###."],
}


def tubo(v, x0, y0, filas, color, halo=True):
    """Un dibujo hecho de tubo de neón: núcleo casi blanco, el tubo del color y el halo alrededor."""
    t = {(x0 + i, y0 + j) for j, f in enumerate(filas) for i, ch in enumerate(f) if ch == "#"}
    if halo:
        for (x, y) in t:
            for dx in (-2, -1, 0, 1, 2):
                for dy in (-2, -1, 0, 1, 2):
                    d = abs(dx) + abs(dy)
                    if 0 < d <= 2 and (x + dx, y + dy) not in t:
                        mezclar(v, x + dx, y + dy, color, .2 if d == 1 else .07)
    for (x, y) in t:
        if 0 <= x < v.width and 0 <= y < v.height:
            v.putpixel((x, y), mezcla(color, (255, 255, 255), .3) + (255,))
    return t


def caja_letrero(v, x0, y0, x1, y1, marco="#3A2E6E"):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            if 0 <= x < v.width and 0 <= y < v.height:
                borde = x in (x0, x1) or y in (y0, y1)
                v.putpixel((x, y), (hx(marco) if borde else hx("#0D0A22")) + (255,))


def il_tokio(v):
    w, h = v.size
    degradado(v, (0, 0, w - 1, h - 1), [hx("#06061A"), hx("#0E0C2E"), hx("#1C1244"), hx("#2C1858")])
    rnd = random.Random(11)
    for _ in range(12):
        v.putpixel((rnd.randrange(14, 40), rnd.randrange(18, 30)), hx("#C8C8F0") + (255,))
    # los edificios a los lados de la calle, con ventanas, y la calle que se va al fondo
    for x in range(w):
        for y in range(h):
            borde_i = 17 - (y - 18) * .22 if y >= 18 else 17
            borde_d = 36 + (y - 18) * .22 if y >= 18 else 36
            if x <= borde_i or x >= borde_d:
                c = hx("#141032") if x <= borde_i else hx("#18123A")
                if (x % 5 == 2) and (y % 6 in (2, 3)) and rnd.random() < .5:
                    c = hx(rnd.choice(("#3A2E6E", "#5A3A8A", "#FFD27A", "#2E3E7A")))
                v.putpixel((x, y), c + (255,))
    for y in range(34, 47):   # edificios del fondo, más chicos
        for x in range(18, 36):
            if y >= 38 - (3 if 22 <= x <= 26 else 0) - (5 if 29 <= x <= 33 else 0):
                c = hx("#120E2C")
                if x % 3 == 0 and y % 3 == 1 and rnd.random() < .45:
                    c = hx(rnd.choice(("#FFD27A", "#FF9AC8", "#9EE6FF")))
                v.putpixel((x, y), c + (255,))
    # el piso mojado de la calle
    for y in range(47, h):
        for x in range(w):
            v.putpixel((x, y), (hx("#0E0B24") if (x + y) % 2 else hx("#120E2E")) + (255,))
    for x in range(w):
        v.putpixel((x, 47), hx("#2A2050") + (255,))
    # el letrero grande con el nombre, cruzado arriba de la calle
    caja_letrero(v, 1, 1, 52, 16, marco="#5A4AA0")
    caja_letrero(v, 2, 2, 51, 15, marco="#241C4E")
    for (x, y) in ((2, 2), (51, 2), (2, 15), (51, 15)):
        v.putpixel((x, y), hx("#9A8AE0") + (255,))
    x = 4
    for c in "TOKIO":
        tubo(v, x, 3, F57[c], hx("#FF4FA3"))
        x += len(F57[c][0]) + 2
    x = 36
    for c in "PACK":
        tubo(v, x, 9, F35[c], hx("#4FE3FF"))
        x += 4
    # los letreros de comida, colgados de los edificios
    for (x0, y0, x1, y1, sim, col, sx, sy) in (
            (1, 19, 15, 31, "ramen", "#FF4FA3", 3, 21),
            (39, 19, 51, 32, "boba", "#FFE14D", 42, 21),
            (2, 34, 14, 43, "onigiri", "#4FE3FF", 4, 35),
            (40, 35, 52, 43, "pez", "#6BFF8A", 41, 36),
            (20, 25, 28, 31, "dango", "#FF9AC8", 21, 26),
            (29, 22, 35, 32, "farol", "#FF9A3C", 30, 24)):
        caja_letrero(v, x0, y0, x1, y1)
        tubo(v, sx, sy, SIMBOLOS[sim], hx(col))
        cxr = (x0 + x1) / 2   # el reflejo en el piso mojado: rayitas verticales que se cortan y se apagan
        for x in range(x0 + 2, x1 - 1, 2):
            for y in range(49 + (x % 3), h, 1):
                if (y + x // 2) % 4 != 3:
                    mezclar(v, x + (1 if (y // 4) % 2 and abs(x - cxr) < 3 else 0), y, hx(col), max(0, .38 - (y - 49) * .025))
    for (x0, y0, x1) in ((8, 17, 8), (45, 17, 45), (24, 17, 24), (32, 17, 32)):
        for y in range(y0, y0 + 2):
            v.putpixel((x0, y), hx("#4A3A7A") + (255,))
    v.putpixel((24, 24), hx("#4A3A7A") + (255,)); v.putpixel((32, 21), hx("#4A3A7A") + (255,))


PACKS = {
    "tokio": (il_tokio, hx("#1B2D6B"), hx("#2E3F8E")),
    "edo": (il_edo, hx("#2E8A4E"), hx("#47B05F")),
    "dessert": (il_dessert, hx("#E05A8A"), hx("#F58AAE")),
    "chef": (il_chef, hx("#C42A36"), hx("#E8464E")),
    "special": (il_special, hx("#2E1A6E"), hx("#4A2490")),
    "idol": (il_idol, hx("#5A1E8A"), hx("#7A34B0")),
}


def main():
    dest = os.path.join(RAIZ, "assets", "drops")
    hechos = {}
    for k, (fn, *col) in PACKS.items():
        hechos[k] = sobre(fn, *col)
        hechos[k].save(os.path.join(dest, f"pack-{k}.png"), optimize=True)
    if len(sys.argv) > 1:
        os.makedirs(sys.argv[1], exist_ok=True)
        E = 6
        hoja = Image.new("RGB", (len(hechos) * (W * E + 20) + 20, H * E + 40), (250, 246, 240))
        for i, im in enumerate(hechos.values()):
            g = im.resize((W * E, H * E), Image.NEAREST)
            hoja.paste(g, (20 + i * (W * E + 20), 20), g)
        hoja.save(os.path.join(sys.argv[1], "packs.png"))
    print(len(hechos), "packs")


if __name__ == "__main__":
    main()
