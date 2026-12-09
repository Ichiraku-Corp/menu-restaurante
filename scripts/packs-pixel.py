#!/usr/bin/env python3
# Los 6 packs de los drops en pixel art, de 60 × 80 (Edgar, 9/12: «hazlos un poco más grandes para que tengas espacio para
# ilustrar, ten de referencia a Balatro» y «el nombre es lo que se dice dentro del paquete»): sobre con bordes dentados,
# la ilustración de cada uno y la placa con «<NOMBRE> PACK».
#   TOKIO PACK: letreros de neón de comida, de noche, con las tres maids (de la imagen «Neutral2-1» de Edgar)
#   DESSERT PACK: un parfait con fresas, crema y barquillo (solo trae ingredientes de postres y bebidas)
#   EDO PACK: un cuarto con paredes de bambú, tatami y nigiris en la mesa
#   CHEF PACK: Shibu de frente con sus lentes (assets/shibu/serio-01-cara-de-nada.webp)
#   SPECIAL PACK: el espacio de noche, un camino arcoíris y una estrella
#   IDOL PACK: la corona en una tarima, con los focos apuntándole
# Sale en assets/drops/pack-<id>.png (en la tablet se agranda ×1,5 sin suavizar).
# Uso: python3 scripts/packs-pixel.py [carpeta para la vista previa]
import math, os, random, sys
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pixel import Lienzo, M, TINTA, hx, mezcla  # noqa: E402

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
W, H = 60, 80
VX0, VY0, VX1, VY1 = 3, 7, 56, 57          # la ventana de la ilustración (54 × 51)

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
def sobre(ilustracion, nombre, c_borde, c_borde2, c_placa, c_placa2, c_texto, c_pack):
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for y in range(3, H - 3):
        for x in range(1, W - 1):
            im.putpixel((x, y), c_borde + (255,))
    # bordes dentados arriba y abajo, con rayas
    for x in range(1, W - 1):
        diente = 0 if x % 4 < 2 else 1
        for y in range(diente, 7):
            im.putpixel((x, y), (c_borde2 if x % 2 else c_borde) + (255,))
        for y in range(H - 7, H - diente):
            im.putpixel((x, y), (c_borde2 if x % 2 else c_borde) + (255,))
    # la ilustración
    vent = Image.new("RGBA", (VX1 - VX0 + 1, VY1 - VY0 + 1), (0, 0, 0, 0))
    ilustracion(vent)
    im.alpha_composite(vent, (VX0, VY0))
    for x in range(VX0 - 1, VX1 + 2):
        im.putpixel((x, VY0 - 1), TINTA + (255,)); im.putpixel((x, VY1 + 1), TINTA + (255,))
    for y in range(VY0 - 1, VY1 + 2):
        im.putpixel((VX0 - 1, y), TINTA + (255,)); im.putpixel((VX1 + 1, y), TINTA + (255,))
    # la placa con el nombre y «PACK»
    py0, py1 = VY1 + 2, H - 8
    for y in range(py0, py1 + 1):
        for x in range(2, W - 2):
            im.putpixel((x, y), (c_placa if y < py0 + (py1 - py0) * 0.55 else c_placa2) + (255,))
    texto(im, (W - ancho(nombre, F57)) // 2, py0 + 2, nombre, F57, c_texto)
    texto(im, (W - ancho("PACK", F35)) // 2, py0 + 11, "PACK", F35, c_pack)
    # brillo del plástico (una franja en diagonal)
    for y in range(3, H - 3):
        for x in range(1, W - 1):
            u = x + y * 0.42
            if 12 <= u <= 14.5 or 17 <= u <= 17.9:
                mezclar(im, x, y, (255, 255, 255), 0.33)
    # contorno de afuera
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
def il_special(v):
    w, h = v.size
    degradado(v, (0, 0, w - 1, h - 1), [hx("#0B0A24"), hx("#1A1250"), hx("#2E1A6E"), hx("#4A2490")])
    rnd = random.Random(7)
    for _ in range(46):
        x, y = rnd.randrange(w), rnd.randrange(h)
        v.putpixel((x, y), ((255, 255, 255) if rnd.random() < .6 else hx("#FFE08A")) + (255,))
    for (x, y) in ((6, 5), (44, 9), (49, 30), (8, 27)):
        destello(v, x, y)
    colores = [hx(c) for c in ("#FF4D6D", "#FF9A3C", "#FFD23A", "#4FD16A", "#3FA6EC", "#8E5CF0")]
    for y in range(h):
        t = y / (h - 1)
        cx = 38 - 30 * t ** 1.4 + 5 * math.sin(t * 5.5)
        anc = 2.2 + 26 * t ** 1.6
        for x in range(w):
            u = (x + .5 - (cx - anc / 2)) / anc
            if 0 <= u < 1 and y > 14:
                c = colores[min(5, int(u * 6))]
                if (y + int(t * 8)) % 6 == 0:
                    c = mezcla(c, (255, 255, 255), .45)
                v.putpixel((x, y), c + (255,))
            elif y > 14 and (-0.06 <= u < 0 or 1 <= u < 1.06):
                v.putpixel((x, y), (255, 255, 255, 255))
    L = Lienzo(30, 30)
    P = []
    for k in range(10):
        a = -math.pi / 2 + k * math.pi / 5
        r = 13.5 if k % 2 == 0 else 5.8
        P.append((15 + r * math.cos(a), 15.6 + r * math.sin(a)))
    L.poli(P, M("#C98400", "#F2B705", "#FFD84D", "#FFF0A0", brillo="#FFFFFF"), centro=(15, 15.6), radios=(11, 11))
    L.mapa(["jj", "j."], 10, 10, {"j": "#FFFFFF"})
    pegar(v, L, 13, 0)
    destello(v, 41, 3, grande=True)


# ------------------------------------------------------------------ IDOL PACK: la corona en la tarima con los focos
def il_idol(v):
    w, h = v.size
    degradado(v, (0, 0, w - 1, h - 1), [hx("#1A0B33"), hx("#2C1150"), hx("#3E1866"), hx("#2A0F48")])
    for x in range(w):
        for y in range(h - 12):
            if x < 7 - 2 * math.sin(y / 6) or x > w - 8 + 2 * math.sin(y / 6):
                c = hx("#8E1A3A") if (x // 2) % 2 else hx("#B0284E")
                v.putpixel((x, y), c + (255,))
    for x in range(w):
        for y in range(4):
            v.putpixel((x, y), (hx("#B0284E") if (x // 3) % 2 else hx("#8E1A3A")) + (255,))
        if x % 6 < 3:
            v.putpixel((x, 4), hx("#8E1A3A") + (255,))
    for (fx, fy) in ((3, 4), (w - 4, 4)):
        for y in range(5, h - 12):
            for x in range(w):
                tx = fx + (27 - fx) * (y - fy) / (36 - fy)
                if abs(x + .5 - tx) <= 1 + (y - fy) * 0.32:
                    mezclar(v, x, y, hx("#FFF3C4"), 0.22)
        L = Lienzo(7, 6)
        L.rect(1, 1, 5, 4, M("#2A2A33", "#3A3D4A", "#5A5E70", "#8A8EA0"))
        pegar(v, L, fx - 3, fy - 2)
        v.putpixel((fx, fy + 3), hx("#FFF3C4") + (255,))
    for y in range(h - 12, h):
        for x in range(w):
            c = hx("#8E5A2E") if (y - (h - 12)) % 4 else hx("#6A3E1E")
            if y == h - 12:
                c = hx("#C9894E")
            v.putpixel((x, y), c + (255,))
    for x in range(2, w, 5):
        v.putpixel((x, h - 9), hx("#FFE08A") + (255,)); v.putpixel((x + 1, h - 9), hx("#FFF6D0") + (255,))
    for y in range(h - 14, h - 9):
        for x in range(14, 41):
            if ((x - 27.5) / 13.5) ** 2 + ((y - (h - 11.5)) / 2.5) ** 2 <= 1:
                mezclar(v, x, y, hx("#FFF3C4"), 0.45)
    L = Lienzo(30, 24)
    ORO = M("#8A5A00", "#C98A00", "#F2B705", "#FFD84D", brillo="#FFF6C2", modo="cilv")
    L.poli([(2, 9), (8, 15), (15, 3), (22, 15), (28, 9), (25.5, 20), (4.5, 20)], ORO, centro=(15, 12), radios=(13, 9))
    L.rect(4, 19, 26, 22, M("#8A5A00", "#C98A00", "#F2B705", "#FFD84D", modo="cilh"))
    for (cx, cy, c) in ((15, 13, "r"), (9, 16, "s"), (21, 16, "s")):
        gema = {"r": M("#8E1A2A", "#C42A3E", "#EE4A5E", "#FF9AA6", brillo="#FFFFFF"), "s": M("#123E78", "#1E5CA8", "#3FA6EC", "#9EDCF8", brillo="#FFFFFF")}[c]
        L.elipse(cx, cy, 2, 2, gema)
    for (cx, cy) in ((2, 9), (15, 3), (28, 9)):
        L.elipse(cx, cy, 1.7, 1.7, M("#C98A00", "#F2B705", "#FFF0A0", "#FFFFFF"))
    pegar(v, L, 12, h - 35)
    for (x, y) in ((12, 15), (42, 12), (27, 9), (9, 30), (45, 28)):
        destello(v, x, y, grande=(x == 27))


# ------------------------------------------------------------------ EDO PACK: un cuarto con paredes de bambú
def il_edo(v):
    w, h = v.size
    for y in range(h):
        for x in range(w):
            v.putpixel((x, y), hx("#163A22") + (255,))
    rnd = random.Random(3)
    x = -1
    while x < w:
        anc = rnd.choice((5, 5, 6))
        nodo0 = rnd.randrange(0, 9)
        tonos = [hx(c) for c in ("#2E6E34", "#3F8A40", "#5AA84E", "#8CCB6A", "#C2E89A")]
        for xx in range(x, x + anc):
            if not 0 <= xx < w:
                continue
            u = (xx - x) / (anc - 1)
            k = 3 if u < 0.25 else (4 if u < 0.4 else (2 if u < 0.75 else 1))
            for y in range(0, 36):
                c = tonos[k]
                if (y - nodo0) % 10 == 0:
                    c = tonos[0]
                elif (y - nodo0) % 10 == 1:
                    c = tonos[4] if u < 0.6 else tonos[3]
                v.putpixel((xx, y), c + (255,))
        x += anc + 1
    for x in range(w):   # el zócalo de madera
        for y in range(34, 37):
            v.putpixel((x, y), (hx("#6A3E1E") if y == 36 else hx("#8E5A2E")) + (255,))
    for y in range(37, h):   # el tatami
        for x in range(w):
            c = hx("#D6CF8E") if (x + (y % 2)) % 3 else hx("#C2BA78")
            if y in (37, 38) or x in (0, 26, 27, 53):
                c = hx("#2E5A3A")
            v.putpixel((x, y), c + (255,))
    # el farol de papel
    L = Lienzo(12, 16)
    L.rect(4, 0, 7, 1, M("#2A2A33", "#3A3D4A", "#5A5E70", "#8A8EA0"))
    L.elipse(6, 8, 5.4, 6.4, M("#A8202E", "#D2343E", "#F25A5A", "#FFB0A0", brillo="#FFF0D0"))
    L.rect(3, 14, 8, 15, M("#2A2A33", "#3A3D4A", "#5A5E70", "#8A8EA0"))
    L.mapa(["wwwww", ".....", "wwwww"], 4, 6, {"w": "#FFE0C8"})
    pegar(v, L, 2, 2)
    # la mesa baja con la tabla de nigiris
    L = Lienzo(40, 18)
    MAD = M("#4A2A12", "#6A3E1E", "#8E5A2E", "#B07A46", modo="plano")
    L.rect(4, 9, 7, 16, MAD); L.rect(32, 9, 35, 16, MAD)
    L.elipse(20, 8.5, 19, 4, M("#5A3418", "#7A4A24", "#A06A38", "#C99158", modo="cilh"))
    L.rect(9, 2, 31, 7, M("#9C6A34", "#C48E4E", "#E2B070", "#F4D09A", modo="plano"))
    for nx in (11, 21):
        L.elipse(nx + 4, 5.2, 4.2, 2.2, M("#C9C9D6", "#E6E9F0", "#F8F9FC", "#FFFFFF"))
        L.elipse(nx + 4, 3.8, 4.4, 1.9, M("#D8582A", "#F2783A", "#FF9A5A", "#FFC49A", brillo="#FFE6D6"))
        L.mapa(["w.w.w"], nx + 2, 3, {"w": "#FFD8C0"})
    pegar(v, L, 7, 27)


# ------------------------------------------------------------------ DESSERT PACK: un parfait con fresas
def il_dessert(v):
    w, h = v.size
    degradado(v, (0, 0, w - 1, h - 1), [hx("#FFD6E8"), hx("#FFC2DD"), hx("#FBAED0")])
    for y in range(2, h, 7):
        for x in range((y // 7) % 2 * 4 + 2, w, 8):
            for (dx, dy) in ((0, 0), (1, 0), (0, 1), (1, 1)):
                if 0 <= x + dx < w and 0 <= y + dy < h:
                    v.putpixel((x + dx, y + dy), hx("#FFEAF3") + (255,))
    L = Lienzo(36, 50)
    VID = M("#8FB8D6", "#B8D6EA", "#DCEEF8", "#F4FBFF", modo="cilv")
    L.rect(14, 44, 21, 46, VID); L.rect(9, 46, 26, 48, VID, r=1)
    L.rect(16, 38, 19, 44, VID)
    L.poli([(6, 14), (29, 14), (27, 33), (22, 38), (13, 38), (8, 33)], VID)
    capas = [(15, 20, M("#C2386A", "#E05A8A", "#F58AAE", "#FFC2D6", modo="liso")),
             (20, 25, M("#D8C8A8", "#EFE2C6", "#FFF6E6", "#FFFFFF", modo="liso")),
             (25, 30, M("#5A2A6E", "#7A3E8E", "#9A5AAE", "#C08ED0", modo="liso")),
             (30, 36, M("#D8A040", "#EFBE5A", "#FFD67A", "#FFEAA8", modo="liso"))]
    for (y0, y1, mat) in capas:
        pts = [(x, y) for y in range(y0, y1) for x in range(36) if L.op[y][x] == 3]
        L.pix(pts, mat, borde=False)
    L.mapa(["w", "w", "w", "w", "w", "w", "w", "w", "w", "w"], 9, 16, {"w": "#FFFFFF"})
    CREMA = M("#C9C2D6", "#E6E2EE", "#FAF8FC", "#FFFFFF")
    for (cx, cy, r) in ((17.5, 12, 9.5), (13, 9, 5), (22, 9, 5), (17.5, 5.5, 5)):
        L.elipse(cx, cy, r, r * 0.7, CREMA)
    L.poli([(26, 1), (29, 0), (21, 13), (19, 12)], M("#8E5A1E", "#B87A30", "#DDA050", "#F2C47A", modo="cilv"))
    L.elipse(11, 6, 3.6, 3.2, M("#8E1A2A", "#C42A3E", "#EE4A5E", "#FF9AA6", brillo="#FFFFFF"))
    L.mapa(["g.g", ".g."], 10, 2, {"g": "#2A7E48"})
    L.elipse(19, 2.6, 2.6, 2.4, M("#8E1A2A", "#C42A3E", "#EE4A5E", "#FF9AA6", brillo="#FFFFFF"))
    L.linea([(19, 0), (21, -2)], M("#2A5A2A", "#3A7A3A", "#4A9A4A", "#6ABA6A"), g=1, borde=False)
    pegar(v, L, 9, 1)
    rnd = random.Random(5)
    for _ in range(9):
        x, y = rnd.randrange(w), rnd.randrange(h)
        if x < 12 or x > 44:
            for (dx, dy, c) in ((0, 0, "#F48FB8"), (1, 0, "#F9B6D6"), (0, 1, "#F9B6D6")):
                if 0 <= x + dx < w and 0 <= y + dy < h:
                    v.putpixel((x + dx, y + dy), hx(c) + (255,))
    for (x, y) in ((7, 8), (47, 14), (45, 40)):
        destello(v, x, y)


# ------------------------------------------------------------------ CHEF PACK: Shibu de frente con sus lentes
def il_chef(v):
    w, h = v.size
    for y in range(h):
        for x in range(w):
            c = hx("#FFF4E0") if (x % 9 and y % 9) else hx("#E8D2B0")
            v.putpixel((x, y), c + (255,))
    degradado(v, (0, 34, w - 1, h - 1), [hx("#F7B26A"), hx("#F28C3A"), hx("#E06A28")])
    src = Image.open(os.path.join(RAIZ, "assets", "shibu", "serio-01-cara-de-nada.webp")).convert("RGBA").crop((0, 0, 274, 272))
    ancho = 50; alto = round(ancho * src.height / src.width)
    a = src.resize((ancho * 4, alto * 4), Image.LANCZOS).resize((ancho, alto), Image.BOX)
    alfa = a.split()[3].point(lambda q: 255 if q > 150 else 0)
    rgb = a.convert("RGB").quantize(colors=20, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    shibu = Image.new("RGBA", (ancho, alto), (0, 0, 0, 0)); shibu.paste(rgb, mask=alfa)
    x0, y0 = (w - ancho) // 2, h - alto + 1
    base = shibu.copy()
    for y in range(alto):        # su contorno
        for x in range(ancho):
            if base.getpixel((x, y))[3]:
                continue
            for vx, vy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                xx, yy = x + vx, y + vy
                if 0 <= xx < ancho and 0 <= yy < alto and base.getpixel((xx, yy))[3]:
                    shibu.putpixel((x, y), TINTA + (255,)); break
    v.alpha_composite(shibu, (x0, y0))
    for (x, y) in ((5, 5), (48, 8)):
        destello(v, x, y)


# ------------------------------------------------------------------ TOKIO PACK: letreros de neón de noche y las tres maids
PIEL = M("#D9907E", "#F2B8A4", "#FFDCCB", "#FFEDE2")
BLANCO_T = M("#9AA6C2", "#C8D0E2", "#EEF2F8", "#FFFFFF")
VESTIDO = M("#1E2A5E", "#2C3A7A", "#3E4E96", "#5A6CB4", modo="cilv")
CORBATA = M("#9C1E36", "#C42A46", "#E8465A", "#FF8A96", modo="liso")


def _maid(pelo, ojos, extra):
    L = Lienzo(22, 31)
    if extra == "largo":
        L.poli([(2, 9), (6, 8), (6, 30), (1, 30)], pelo, modo="cilv")
        L.poli([(20, 9), (16, 8), (16, 30), (21, 30)], pelo, modo="cilv")
    L.elipse(11, 10.6, 9.2, 8.6, pelo)
    if extra == "mono":
        L.elipse(11, 2.6, 5.4, 3, pelo)
    L.poli([(3, 31), (19, 31), (17.5, 22.5), (4.5, 22.5)], VESTIDO)
    L.rect(9, 18, 13, 22, PIEL, modo="liso")
    L.poli([(5, 22), (11, 24.5), (8, 26.5)], BLANCO_T, modo="plano")
    L.poli([(17, 22), (11, 24.5), (14, 26.5)], BLANCO_T, modo="plano")
    L.poli([(10, 24), (12, 24), (13, 28.5), (11, 30.5), (9, 28.5)], CORBATA)
    L.elipse(11, 12.8, 6.4, 6.6, PIEL)
    if extra == "bob":   # el flequillo le tapa un ojo
        L.poli([(3.5, 6.5), (18.5, 6.5), (18.5, 10), (16.5, 11), (15, 9.5), (13, 10.5), (12, 9.5), (11, 17.5), (8.5, 19.5), (4.5, 18.5), (3.5, 12)], pelo)
    else:
        L.poli([(3.5, 6), (18.5, 6), (18.5, 10.5), (16.6, 11.6), (15, 9.6), (13.4, 11.4), (11.2, 9.4), (9, 11.4), (7.4, 9.6), (5.6, 11.4), (3.5, 10.5)], pelo)
    if extra in ("largo", "mono"):
        L.poli([(3, 9), (5.5, 9), (5, 19), (3, 20)], pelo, modo="cilv")
        L.poli([(19, 9), (16.5, 9), (17, 19), (19, 20)], pelo, modo="cilv")
    L.rect(5, 5, 17, 6, BLANCO_T, modo="plano")
    L.mapa([".w..w..w..w..", "wwwwwwwwwwwww"], 5, 3, {"w": (255, 255, 255)}, contorno=True)
    L.mapa(["ccccccccccccc"], 5, 6, {"c": hx("#C8D0E2")}, contorno=True)
    pal = {"k": TINTA, "E": hx("#1E3F8A"), "e": hx("#3A7BD5"), "w": (255, 255, 255), "V": hx("#5A2EA0"), "v": hx("#9A6AE0"),
           "b": hx("#F49AA8"), "m": hx("#B83A4E"), "S": hx("#E8A090")}
    if ojos == "feliz":
        L.mapa(["k....k", ".k..k.", "k....k"], 8, 13, pal)
    elif ojos == "azul":
        L.mapa(["kkk...kkk", "Ewe...Ewe", "eeE...eeE", ".e.....e."], 6, 12, pal)
        L.mapa(["k.k", ".k."], 10, 17, pal)
    elif ojos == "morado":
        L.mapa(["kkk", "Vwv", "vvV", ".v."], 13, 12, pal)
        L.mapa(["mm"], 11, 17, pal)
    L.mapa(["bb.......bb"], 5, 16, pal)
    return L


def il_tokio(v):
    w, h = v.size
    degradado(v, (0, 0, w - 1, h - 1), [hx("#08081E"), hx("#140F38"), hx("#24154E"), hx("#301A5C")])
    rnd = random.Random(11)
    for _ in range(14):
        v.putpixel((rnd.randrange(w), rnd.randrange(14)), (255, 255, 255, 255))
    # los edificios con ventanas encendidas
    for (x0, x1, y0, c) in ((0, 15, 1, "#151034"), (16, 31, 9, "#1C1442"), (32, 44, 0, "#151034"), (45, 53, 6, "#1C1442")):
        for y in range(y0, h):
            for x in range(x0, x1 + 1):
                if 0 <= x < w:
                    v.putpixel((x, y), hx(c) + (255,))
        for y in range(y0 + 2, h, 4):
            for x in range(x0 + 2, x1, 3):
                if rnd.random() < .35:
                    v.putpixel((x, y), hx(rnd.choice(("#FFD27A", "#FF9AC8", "#9EE6FF"))) + (255,))
    def letrero(x0, y0, filas, color):
        tubo = {(x0 + i, y0 + j) for j, f in enumerate(filas) for i, ch in enumerate(f) if ch == "#"}
        xs = [p[0] for p in tubo]; ys = [p[1] for p in tubo]
        for y in range(min(ys) - 2, max(ys) + 3):
            for x in range(min(xs) - 2, max(xs) + 3):
                if 0 <= x < w and 0 <= y < h:
                    borde = y in (min(ys) - 2, max(ys) + 2) or x in (min(xs) - 2, max(xs) + 2)
                    v.putpixel((x, y), (hx("#3A2E6E") if borde else hx("#0E0A24")) + (255,))
        for (x, y) in tubo:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                if (x + dx, y + dy) not in tubo:
                    mezclar(v, x + dx, y + dy, color, 0.3)
        for (x, y) in tubo:
            if 0 <= x < w and 0 <= y < h:
                v.putpixel((x, y), mezcla(color, (255, 255, 255), 0.22) + (255,))
    letrero(3, 2, ["..#...#...#..", ".#...#...#...", "..#...#...#..", ".............", "#############", "#...........#", ".#.........#.", "..#########.."], hx("#FF4FA3"))
    letrero(40, 2, ["......#", ".....#.", "#######", "#.....#", ".#...#.", ".#.#.#.", ".#####."], hx("#FFE14D"))
    letrero(22, 3, ["....#....", "...#.#...", "..#...#..", ".#.....#.", "#.#####.#", "#########"], hx("#4FE3FF"))
    letrero(44, 13, ["...#.....", ".#####..#", "#.....###", ".#####..#", "...#....."], hx("#6BFF8A"))
    # las tres maids (de la imagen «Neutral2-1» de Edgar): la de pelo rosado con su bubble tea, la de pelo blanco que
    # se tapa un ojo y adelante la rubia de mechas naranjas
    rosa = M("#C24A84", "#E07AA8", "#F7A8C8", "#FFD6E6")
    blanco = M("#9AA2BE", "#C6CCDE", "#E8ECF6", "#FFFFFF")
    rubio = M("#D2741E", "#F2A62E", "#FFD84D", "#FFF0A0")
    A = _maid(rosa, "feliz", "largo")
    A.linea([(16.5, 18.5), (12, 16.6)], M("#C2386A", "#E05A8A", "#F25C8A", "#FF9AC0", modo="liso"), g=1.2)
    A.poli([(13, 20), (20, 20), (19, 29), (14, 29)], M("#C24A84", "#E89AC0", "#F9C6DC", "#FFE6F0", modo="cilv"))
    A.rect(13, 19, 20, 20, BLANCO_T, modo="plano")
    A.mapa(["d.d.", ".d.d", "d.d."], 15, 25, {"d": hx("#3A2240")})
    A.elipse(13, 24, 2, 2.2, BLANCO_T)
    pegar(v, A, -2, 21)
    C = _maid(blanco, "morado", "bob")
    pegar(v, C, 34, 22)
    B = _maid(rubio, "azul", "mono")
    B.mapa(["oo............oo", "oo............oo", "o..............o"], 3, 17, {"o": hx("#F07A2E")})
    pegar(v, B, 16, 19)
    for (x, y) in ((15, 1), (30, 5)):
        destello(v, x, y)


PACKS = {
    "tokio": (il_tokio, "TOKIO", hx("#1B2D6B"), hx("#2E3F8E"), hx("#EA5BA6"), hx("#C83C88"), (255, 255, 255), hx("#4FE3FF")),
    "edo": (il_edo, "EDO", hx("#2E8A4E"), hx("#47B05F"), hx("#2E8A4E"), hx("#1E6A3A"), (255, 255, 255), hx("#FFD84D")),
    "dessert": (il_dessert, "DESSERT", hx("#E05A8A"), hx("#F58AAE"), hx("#EA5BA6"), hx("#C83C88"), (255, 255, 255), hx("#FFF0A0")),
    "chef": (il_chef, "CHEF", hx("#C42A36"), hx("#E8464E"), hx("#FFFFFF"), hx("#E6E2EE"), hx("#E8464E"), hx("#E8464E")),
    "special": (il_special, "SPECIAL", hx("#2E1A6E"), hx("#4A2490"), hx("#6A34C4"), hx("#4A2490"), (255, 255, 255), hx("#FFD84D")),
    "idol": (il_idol, "IDOL", hx("#5A1E8A"), hx("#7A34B0"), hx("#F2B705"), hx("#C98A00"), (255, 255, 255), (255, 255, 255)),
}


def main():
    dest = os.path.join(RAIZ, "assets", "drops")
    hechos = {}
    for k, (fn, nombre, *col) in PACKS.items():
        hechos[k] = sobre(fn, nombre, *col)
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
