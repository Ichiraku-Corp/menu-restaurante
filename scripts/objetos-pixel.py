#!/usr/bin/env python3
# Dibuja en pixel art (32 × 32) los 84 objetos de la expendedora Shibu Mart (los 9 de botín del 10/12 y las tandas A, B y C
# de la Parte 9 incluidos), para mostrarlos con un dibujo en vez de
# su emoji. El mismo estilo de los ingredientes de los drops (scripts/drops-pixel.py): figuras con color y sombra, la
# luz arriba a la izquierda, el contorno Azul Noche que pone el motor y uno o dos píxeles blancos de brillo, con los
# colores de la marca (azul noche, rosado, celeste, dorado, naranja, crema y blanco). La diadema (1) es una tiara fina
# y la corona (27) es la de un rey, para que no se confundan; la taza (2) lleva la cara de Shibu.
# Sale en assets/objetos/obj-<id>.png (el id de com_catalogo), con el fondo transparente.
# Uso: python3 scripts/objetos-pixel.py [carpeta para la vista previa]
# Con la carpeta deja también ahí objetos.png: los 59 agrandados ×5, en 7 columnas, con «id · nombre» debajo; y con una
# lista de ids después de la carpeta (36,37…), solo esos en la hoja.
import math, os, sys
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pixel import Lienzo, M, TINTA  # noqa: E402

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
FUENTE = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"

# ------------------------------------------------------------------ materiales
ORO = M("#A86A00", "#DB9A00", "#FFC928", "#FFE98A", brillo="#FFFBE0")
ROSA = M("#A8306E", "#D04C93", "#EA5BA6", "#F7A0CB", brillo="#FFE3F1")
ROSA_C = M("#C24F8C", "#E67AB4", "#F7A8CF", "#FFD3E8", brillo="#FFFFFF")
CELESTE = M("#1A6FA8", "#2490CC", "#2FB2E8", "#8ED6F7", brillo="#FFFFFF")
NARANJA = M("#A8500E", "#D86E1E", "#F38C32", "#FFB870", brillo="#FFE6C8")
BLANCO = M("#AEB9CF", "#D3DAE8", "#EEF2F8", "#FFFFFF")
CREMA = M("#C9B89E", "#E6DAC6", "#F6EFE4", "#FFFDF8")
PLATA = M("#7A86A2", "#A6B1C9", "#D3DAE8", "#F4F7FB", brillo="#FFFFFF")
NOCHE = M("#13204F", "#1B2D6B", "#2A438F", "#4561B5")
VERDE = M("#1D6E3A", "#2E9A4E", "#4CC062", "#9BE07F", brillo="#E0FFD0")
ROJO = M("#8E1A3A", "#C42A50", "#E8466E", "#FF8AA6", brillo="#FFE0EA")
IMO = M("#A87A00", "#D9A000", "#F5BE14", "#FFE27A", brillo="#FFF8D8")
DANGO_V = M("#4E8A1E", "#6EAE2A", "#94CC44", "#C2E67A", brillo="#F0FFD8")
LAQUE = M("#6E1426", "#9A1E36", "#C42A50", "#E8466E")
MADERA = M("#7A4A20", "#A0682E", "#C98E4E", "#E8B878")
PERLA = M("#B8A6C6", "#DCD0E6", "#F6F0FA", "#FFFFFF", brillo="#FFFFFF")
CAFE = M("#5A3418", "#7A4A24", "#A06A38", "#C99158")
TE_VERDE = M("#4E8A1E", "#6EAE2A", "#94CC44", "#C2E67A")
FUEGO = M("#C2401A", "#E8601E", "#FF8C2A", "#FFC24A")
FUEGO_C = M("#F08A1E", "#FFB02E", "#FFD84D", "#FFF3A8")
GALLETA = M("#C4862C", "#E8AA48", "#F8D076", "#FFEDB4", brillo="#FFFBEA")
PLIEGUE = M("#A8661A", "#C07A22", "#D08E32", "#E0A444", modo="plano")
ORO_PLANO = M("#C98A00", "#F0B21C", "#FFD23A", "#FFEC8A", modo="plano")
CIELO = M("#6CBCE8", "#94D2F4", "#BDE6FA", "#DDF3FD")
ESPEJO = M("#4FA6D8", "#86CCF0", "#BDE6FA", "#E8F7FE", brillo="#FFFFFF")
LINEA = M("#A8B6D2", "#B4C0D8", "#C4CEE0", "#D2DAE8")

PAL = {"k": "#1B2D6B", "w": "#FFFFFF", "l": "#A8B6D2", "L": "#C9D1E2", "y": "#FFC928", "Y": "#FFE98A", "o": "#DB9A00",
       "p": "#EA5BA6", "P": "#F7A0CB", "q": "#FFD3E8", "s": "#2FB2E8", "S": "#8ED6F7", "n": "#F38C32", "r": "#E8466E"}

# la carita de Shibu (colores de PAL_SHIBU en scripts/packs-pixel.py), estampada en la taza
PAL_CARA = {"k": "#1B2D6B", "o": "#F2AE6A", "O": "#D98A48", "p": "#F4B4B4", "W": "#FFFFFF", "w": "#EDE6DE",
            "K": "#16181F", "r": "#E8607A", "g": "#5A6278"}
CARA_SHIBU = [          # con sus lentes oscuros puestos
    ".k.........k.",
    "kok.......kok",
    "koOk.....kOok",
    "kopokkkkkopok",
    "k" + "o" * 11 + "k",
    "kKKKKoKoKKKKk",
    "kKgKKKKKKgKKk",
    "koKKKoooKKKok",
    "kWWWWWKWWWWWk",
    ".kWWWkrkWWWk.",
    "..kkWWWWWkk..",
    "....kkkkk....",
]


# ------------------------------------------------------------------ ayudas
def puntos(fn):
    return [(x, y) for y in range(32) for x in range(32) if fn(x + .5, y + .5)]


def elip(cx, cy, rx, ry):
    return lambda px, py: ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 <= 1


def hueco(L, fn):
    for (x, y) in puntos(fn):
        L.op[y][x] = -1


def union(*figuras):
    """Los píxeles de varias figuras juntas, para pintarlas como una sola pieza (sin raya entre ellas)."""
    T = Lienzo(32, 32)
    s = set()
    for f in figuras:
        s |= set(T.ops[f(T)]["pts"])
    return sorted(s)


def estrella(cx, cy, R, r=None, rot=-90):
    r = R * 0.47 if r is None else r
    return [(cx + (R if k % 2 == 0 else r) * math.cos(math.radians(rot + 36 * k)),
             cy + (R if k % 2 == 0 else r) * math.sin(math.radians(rot + 36 * k))) for k in range(10)]


def corazon(cx, cy, w, ang=0):
    """Un corazón de ancho w con la punta hacia abajo (girado «ang» grados)."""
    P = []
    for k in range(48):
        t = 2 * math.pi * k / 48
        P.append((16 * math.sin(t) ** 3, -(13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))))
    xs = [p[0] for p in P]; ys = [p[1] for p in P]
    s = w / (max(xs) - min(xs)); my = (max(ys) + min(ys)) / 2
    a = math.radians(ang); ca, sa = math.cos(a), math.sin(a)
    return [(cx + (x * ca - (y - my) * sa) * s, cy + (x * sa + (y - my) * ca) * s) for (x, y) in P]


def trebol(L, cx, cy, rho, rr, th=17, rot=45):
    """Trébol de cuatro hojas. Cada hoja es un corazón: dos círculos (a ± th grados del centro, a rho de distancia) y la
    punta en el centro, con su vena clara; las hojas quedan separadas para que se vea la forma."""
    for k in range(4):
        a = rot + 90 * k
        c1 = (cx + rho * math.cos(math.radians(a - th)), cy + rho * math.sin(math.radians(a - th)))
        c2 = (cx + rho * math.cos(math.radians(a + th)), cy + rho * math.sin(math.radians(a + th)))
        ux, uy = math.cos(math.radians(a)), math.sin(math.radians(a))
        px, py = -uy * rr * 0.9, ux * rr * 0.9
        L.pix(union(lambda T: T.elipse(c1[0], c1[1], rr, rr, VERDE), lambda T: T.elipse(c2[0], c2[1], rr, rr, VERDE),
                    lambda T: T.poli([(cx + ux * .3, cy + uy * .3), (c1[0] - px, c1[1] - py), (c2[0] + px, c2[1] + py)],
                                     VERDE)),
              VERDE, centro=(cx - 2, cy - 2), radios=(rho + rr + 3, rho + rr + 3))
        L.linea([(cx + ux * 1.5, cy + uy * 1.5), (cx + ux * (rho - .5), cy + uy * (rho - .5))], VERDE, g=1, modo="liso",
                sesgo=1, borde=False)


def vapor(L, xs, y0, n=5):
    for i, x in enumerate(xs):
        a, b = ("l.", ".l") if i % 2 == 0 else (".l", "l.")
        L.mapa([a if j % 2 == 0 else b for j in range(n)], x, y0 + (i % 2), PAL)


def lapiz(L, E, T, g=3.6):
    """Un lápiz de la goma (E) a la punta (T): goma rosada, casquillo, cuerpo dorado, madera y mina."""
    dx, dy = T[0] - E[0], T[1] - E[1]
    n = math.hypot(dx, dy); ux, uy = dx / n, dy / n; px, py = -uy, ux
    P = lambda t: (E[0] + ux * t, E[1] + uy * t)  # noqa: E731
    L.linea([P(1.2), P(3.4)], ROSA, g=g, modo="plano")
    L.linea([P(3.4), P(5.0)], PLATA, g=g, modo="plano")
    L.linea([P(5.0), P(n - 6.2)], ORO, g=g, modo="plano")
    b, h = P(n - 6.4), g / 2
    L.poli([(b[0] + px * h, b[1] + py * h), T, (b[0] - px * h, b[1] - py * h)], CREMA, modo="plano")
    c, h2 = P(n - 2.4), h * 2.4 / 6.4
    L.poli([(c[0] + px * h2, c[1] + py * h2), T, (c[0] - px * h2, c[1] - py * h2)], NOCHE, modo="liso")


# ------------------------------------------------------------------ 1-6: los que suben los puntos de las misiones
def diadema(L):
    # tiara fina: el aro de atrás (delgado), el aro de adelante en arco, perlas en las puntas del aro, dos argollas con
    # gemas a los lados y el corazón rosado del medio con su perla arriba; dos destellos
    atras = [(16 + 12.4 * math.cos(math.radians(a)), 15.6 + 5.2 * math.sin(math.radians(a))) for a in range(188, 353, 6)]
    L.linea(atras, ORO, g=1.4, modo="liso", sesgo=-1)
    arco = [(16 + 13.4 * math.cos(math.radians(a)), 12 + 11.5 * math.sin(math.radians(a))) for a in range(162, 17, -4)]
    L.linea(arco, ORO, g=2.4, modo="plano")
    for s in (-1, 1):
        L.elipse(16 + s * 11.6, 15.4, 1.4, 1.4, PERLA)
        x = 16 + s * 7.6
        L.elipse(x, 17.6, 2.8, 2.8, ORO)
        L.elipse(x, 17.6, 1.5, 1.5, ROSA)
        L.elipse(x, 13.6, 1.3, 1.3, PERLA)
    L.poli([(14.6, 11), (16, 6.6), (17.4, 11)], ORO, modo="plano")
    L.elipse(16, 5.8, 1.7, 1.7, PERLA)
    L.poli(corazon(16, 15.6, 11.6), ORO, centro=(14, 13), radios=(7, 7))
    L.poli(corazon(16, 15.4, 6.6), ROSA, centro=(15, 14), radios=(4, 4))
    L.mapa(["w"], 14, 13, PAL)
    L.mapa([".y.", "ywy", ".y."], 2, 6, PAL)
    L.mapa([".y.", "ywy", ".y."], 26, 5, PAL)


def taza(L):
    vapor(L, (9, 13, 17), 1, n=4)
    L.linea([(21, 14.5), (25.6, 14.5), (27.6, 17), (27.6, 21), (25.6, 23.6), (21, 23.6)], BLANCO, g=2.8)
    L.rect(4, 9, 22, 29, BLANCO, r=3, modo="cilv")
    L.elipse(13.5, 9.5, 9, 2.6, BLANCO, modo="liso", sesgo=1)
    L.elipse(13.5, 9.8, 7.3, 1.6, CAFE, modo="liso")
    L.mapa(CARA_SHIBU, 7, 15, PAL_CARA)
    L.mapa(["w", "w"], 6, 18, PAL)


def campana(L):
    L.mapa(["o..", ".o.", "...", "oo."], 9, 3, PAL)
    L.mapa(["..o", ".o.", "...", ".oo"], 20, 3, PAL)
    L.rect(2, 24, 29, 29, NOCHE, r=2, modo="plano")
    L.pix(puntos(lambda px, py: ((px - 16) / 11.5) ** 2 + ((py - 23.5) / 12.6) ** 2 <= 1 and py < 23), PLATA,
          centro=(16, 23.5), radios=(11.5, 12.6))
    L.rect(3, 21, 28, 23, PLATA, r=1, modo="cilh")
    L.rect(15, 8, 16, 11, PLATA, modo="cilv")
    L.elipse(15.9, 7.6, 2.8, 1.8, PLATA)
    L.mapa(["w.", "w.", ".w"], 9, 14, PAL)


def delantal(L):
    # el delantal de maid colgado (Edgar, 9/12: el de antes parecía un vestido): la tira del cuello, el peto, la cintura
    # rosada con las dos tiras que cuelgan a los lados (lo que lo hace delantal), la falda con el volante rosado y la estrella
    L.linea([(12, 6), (13, 2.5), (19, 2.5), (20, 6)], ROSA, g=1.2, modo="liso")
    L.poli([(10, 5), (22, 5), (21, 14), (11, 14)], BLANCO, modo="plano")
    L.poli([(9, 15), (23, 15), (27, 27), (5, 27)], BLANCO, modo="plano")
    for k in range(8):
        L.elipse(5.6 + k * 3.0, 27.6, 1.8, 1.6, ROSA_C, modo="plano")
    L.linea([(7, 15.5), (3, 16.5), (2, 22)], ROSA, g=1.3, modo="liso")
    L.linea([(25, 15.5), (29, 16.5), (30, 22)], ROSA, g=1.3, modo="liso")
    L.rect(7, 13, 25, 16, ROSA, r=1, modo="cilh")
    L.poli(estrella(16, 21.5, 5.4), ORO_PLANO)
    L.mapa(["w", "w"], 11, 6, PAL)
    L.mapa(["..w", ".w.", "..."], 15, 18, PAL)


def abanico(L):
    cx, cy, R, r0 = 16, 23.5, 15.2, 6.4
    a0, a1, n = 196, 344, 10

    def ang(px, py):
        return math.degrees(math.atan2(py - cy, px - cx)) % 360
    L.pix(puntos(lambda px, py: math.hypot(px - cx, py - cy) <= r0 + .6 and a0 - 4 <= ang(px, py) <= a1 + 4),
          MADERA, modo="liso")
    for k in range(n):
        b0, b1 = a0 + (a1 - a0) * k / n, a0 + (a1 - a0) * (k + 1) / n
        L.pix(puntos(lambda px, py, b0=b0, b1=b1: r0 <= math.hypot(px - cx, py - cy) <= R and b0 <= ang(px, py) < b1),
              ROSA if k % 2 else ROSA_C, modo="liso", borde=False)
    L.pix(puntos(lambda px, py: R - 1.1 <= math.hypot(px - cx, py - cy) <= R and a0 <= ang(px, py) <= a1),
          ROSA, modo="liso", sesgo=-1, borde=False)
    for k in range(0, n + 1, 2):
        a = math.radians(a0 + (a1 - a0) * k / n)
        L.linea([(cx + 1.5 * math.cos(a), cy + 1.5 * math.sin(a)), (cx + r0 * math.cos(a), cy + r0 * math.sin(a))],
                MADERA, g=1, modo="liso", sesgo=-1, borde=False)
    for a in (222, 270, 318):
        x, y = cx + 10.6 * math.cos(math.radians(a)), cy + 10.6 * math.sin(math.radians(a))
        L.mapa([".w.", "wyw", ".w."], int(x) - 1, int(y) - 1, PAL)
    L.elipse(cx, cy, 1.7, 1.7, ORO)


def coletero(L):
    # el coletero fruncido (doce bollitos alrededor del hueco) y un lazo rosado arriba
    cx, cy = 16, 19
    for k in range(12):
        a = 2 * math.pi * k / 12 + math.pi * 0.25
        L.elipse(cx + 8.8 * math.cos(a), cy + 7.6 * math.sin(a), 4.4, 4.0, ROSA_C if k % 2 == 0 else ROSA,
                 centro=(cx, cy), radios=(13, 12))
    hueco(L, elip(cx, cy, 4.0, 3.0))
    for s in (-1, 1):
        L.pix(union(lambda T: T.poli([(16, 8.4), (16 + s * 6.6, 3.6), (16 + s * 6.6, 12.4)], ROSA),
                    lambda T: T.elipse(16 + s * 7, 8, 2.4, 4.2, ROSA)), ROSA, centro=(16 + s * 6, 7), radios=(6, 5))
    L.elipse(16, 8.2, 2.1, 2.4, ROSA)
    L.mapa(["w"], 8, 5, PAL); L.mapa(["w"], 21, 5, PAL)
    L.mapa(["ww", "w."], 6, 15, PAL)


# ------------------------------------------------------------------ 7-12: misiones de más y cambios
def libreta(L):
    L.rect(3, 5, 21, 29, BLANCO, r=1, modo="plano")
    L.rect(3, 5, 21, 8, ROSA, modo="plano")
    for y in (12, 15, 18, 21, 24):
        L.rect(6, y, 18, y, LINEA, borde=False, modo="liso")
    for x in (5, 8, 11, 14, 17):
        L.rect(x, 2, x + 1, 6, PLATA, modo="cilv")
    lapiz(L, (28.6, 6.4), (17.4, 28.6))


def cuaderno(L):
    L.rect(7, 4, 27, 29, BLANCO, r=2, modo="plano")
    L.rect(4, 3, 25, 27, CELESTE, r=2, modo="plano")
    L.rect(4, 3, 7, 27, CELESTE, r=1, modo="plano", sesgo=-0.3)
    L.mapa(["l", "."] * 10 + ["l"], 26, 6, PAL)
    L.poli([(16, 6.6), (19.2, 10.6), (20.2, 9.2), (22.4, 13.6), (22.2, 18.4), (19.6, 22), (16, 23), (12.4, 22),
            (9.8, 18.4), (9.8, 13.8), (12, 10.2), (13, 12.6)], FUEGO, modo="liso")
    L.poli([(16, 12.6), (18.8, 16.2), (19, 19.2), (16, 21.6), (13, 19.2), (13.4, 16.2)], FUEGO_C, modo="liso",
           borde=False)
    L.mapa(["w", "w"], 6, 6, PAL)


def agenda(L):
    L.poli([(18, 25), (21, 25), (21, 30.4), (19.5, 28.8), (18, 30.4)], CELESTE, modo="plano")
    L.rect(7, 3, 27, 27, BLANCO, r=2, modo="plano")
    L.rect(4, 2, 25, 26, NARANJA, r=2, modo="plano")
    L.rect(8, 7, 21, 20, BLANCO, r=1, modo="plano")
    L.rect(8, 7, 21, 10, ROSA, modo="plano")
    L.mapa(["k......k", "k......k"], 10, 6, PAL)
    for j, y in enumerate((12, 15, 18)):
        for i, x in enumerate((10, 13, 16, 19)):
            L.mapa(["pp", "pp"] if (i, j) == (1, 1) else ["LL", "LL"], x, y, PAL)
    L.elipse(23, 22.5, 5.2, 5.2, ROSA)
    L.mapa(["..ww..", "..ww..", "wwwwww", "wwwwww", "..ww..", "..ww.."], 20, 20, PAL)


def galleta(L):
    # la galleta de la fortuna de frente (Edgar, 9/12: la de antes parecía un croissant): la media luna dorada doblada, con
    # el hueco del doblez abajo y su borde de adentro más oscuro, el pliegue de arriba y el papelito con letras rojas
    domo = lambda px, py: ((px - 16) / 14.2) ** 2 + ((py - 17.5) / 12) ** 2 <= 1 and py <= 25.4
    hueco_ = lambda px, py: ((px - 16) / 5.2) ** 2 + ((py - 26.6) / 7.2) ** 2 <= 1
    L.pix(sorted(set(puntos(lambda px, py: domo(px, py) and not hueco_(px, py)))), GALLETA, centro=(11, 10), radios=(18, 14))
    L.pix(sorted(set(puntos(lambda px, py: domo(px, py) and not hueco_(px, py)
                            and ((px - 16) / 6.6) ** 2 + ((py - 26.6) / 8.6) ** 2 <= 1))), PLIEGUE, borde=False)
    L.linea([(16, 6.4), (15.6, 11), (16, 16.4)], PLIEGUE, g=1, modo="liso", borde=False)
    L.poli([(18.6, 20.4), (21, 19.6), (30.6, 24.6), (28.6, 28.2)], BLANCO, modo="plano")
    L.mapa(["..r.r.", "r.r..."], 22, 22, PAL)
    L.mapa(["r", "."], 27, 25, PAL)
    L.mapa(["ww.", "w.."], 6, 11, PAL)


def comandera(L):
    P = [(6.5, 2), (25.5, 2), (25.5, 27)]
    x = 25.5
    for _ in range(6):
        P += [(x - 1.58, 29.6), (x - 3.17, 27)]
        x -= 3.17
    L.poli(P, BLANCO, modo="plano")
    L.rect(10, 5, 21, 6, ROSA, borde=False, modo="liso")
    for y in (10, 13, 16):
        L.rect(9, y, 16, y, LINEA, borde=False, modo="liso")
        L.rect(20, y, 22, y, LINEA, borde=False, modo="liso")
    L.mapa(["l.l.l.l.l.l.l"], 9, 19, PAL)
    L.rect(9, 22, 13, 23, NOCHE, borde=False, modo="liso")
    L.rect(18, 22, 22, 23, ROSA, borde=False, modo="liso")


def carta(L):
    L.rect(4, 4, 27, 30, MADERA, r=2, modo="plano")
    L.rect(7, 8, 24, 27, BLANCO, modo="plano")
    L.rect(11, 4, 20, 8, PLATA, r=1, modo="cilh")
    L.elipse(15.5, 3.6, 3, 2.2, PLATA)
    hueco(L, elip(15.5, 3.6, 1.3, 0.9))
    for (y, c) in ((12, ROSA), (17, ORO), (22, CELESTE)):
        L.elipse(10.5, y + .5, 1.9, 1.9, c)
        L.rect(14, y, 21, y + 1, LINEA, borde=False, modo="liso")


# ------------------------------------------------------------------ 13-15: protecciones
def bateria(L):
    L.rect(12, 2, 19, 5, NOCHE, r=1, modo="plano")
    L.rect(7, 4, 24, 30, CELESTE, r=3, modo="cilv")
    L.rect(10, 7, 21, 27, BLANCO, r=1, modo="plano")
    for k, y in enumerate((23, 19, 15, 11)):
        L.rect(11, y, 20, y + 2, VERDE if k < 3 else LINEA, modo="plano", borde=False)
    L.poli([(16.6, 6.4), (21.2, 6.4), (17.4, 13.4), (21.4, 13.4), (11.8, 27.8), (14.4, 17.6), (10, 17.6)], ORO,
           modo="plano", sesgo=0.15)
    L.mapa(["w", "w"], 8, 7, PAL)


def paraguas(L):
    cx, cy, rx, ry = 16, 16.5, 14.2, 13
    lados = [-1, -0.81, -0.31, 0.31, 0.81, 1]
    bordes = [cx + rx * s for s in lados]

    def dentro(px, py):
        if ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 > 1 or py > cy:
            return False
        for k in range(5):
            x0, x1 = bordes[k], bordes[k + 1]
            if x0 <= px < x1:
                t = (px - x0) / (x1 - x0)
                return py <= cy - 2.4 * math.sin(math.pi * t) * min(1, (x1 - x0) / 7)
        return True
    pts = puntos(dentro)
    for k in range(5):
        def en_panel(x, y, k=k):
            ny = (y + .5 - cy) / ry
            nx = (x + .5 - cx) / (rx * math.sqrt(max(1e-6, 1 - ny * ny)))
            return lados[k] <= nx < lados[k + 1] or (k == 4 and nx >= 1) or (k == 0 and nx < -1)
        L.pix([p for p in pts if en_panel(*p)], ROSA if k % 2 == 0 else BLANCO, centro=(cx, cy), radios=(rx, ry))
    L.elipse(16, 3.4, 1.4, 1.4, ORO)
    L.rect(15, 16, 16, 27, PLATA, modo="cilv")
    L.linea([(15.5, 26), (15.5, 27.6), (14, 29.4), (11.8, 29), (11.2, 27.4)], ROSA, g=2.2, modo="liso")
    L.mapa(["w.", "w."], 8, 8, PAL)


def segunda(L):
    # medalla dorada con dos flechas blancas que dan la vuelta (otra oportunidad)
    L.elipse(16, 16, 14, 14, ORO)
    L.elipse(16, 16, 11.4, 11.4, CELESTE)
    for a0, a1 in ((198, 318), (18, 138)):
        arco = [(16 + 6.8 * math.cos(math.radians(a)), 16 + 6.8 * math.sin(math.radians(a))) for a in range(a0, a1 + 1, 5)]
        e = math.radians(a1)
        ex, ey = 16 + 6.8 * math.cos(e), 16 + 6.8 * math.sin(e)
        tx, ty = -math.sin(e), math.cos(e)
        nx, ny = math.cos(e), math.sin(e)
        cabeza = [(ex + tx * 4.6, ey + ty * 4.6), (ex + nx * 4.2 - tx * 0.2, ey + ny * 4.2 - ty * 0.2),
                  (ex - nx * 4.2 - tx * 0.2, ey - ny * 4.2 - ty * 0.2)]
        L.pix(union(lambda T: T.linea(arco, BLANCO, g=2.6), lambda T: T.poli(cabeza, BLANCO)), BLANCO,
              modo="liso", sesgo=1)
    L.mapa(["ww", "w."], 6, 8, PAL)


# ------------------------------------------------------------------ 16-20: juegos
def monedero(L):
    # monedero rosado de boquilla dorada (con sus dos bolitas) y las fichas doradas
    L.elipse(13.5, 19.6, 11.5, 9.4, ROSA)
    L.mapa(["P...P...P", "...P...P.", ".P...P...", "....P...P"], 7, 15, PAL)
    arco = [(13.5 + 10.6 * math.cos(math.radians(a)), 19.6 + 8.6 * math.sin(math.radians(a))) for a in range(192, 349, 6)]
    L.linea(arco, ORO, g=2.2, modo="plano")
    L.elipse(12, 9.6, 1.9, 1.9, ORO)
    L.elipse(15, 9.6, 1.9, 1.9, ORO)
    L.elipse(26.8, 18.2, 3.6, 3.6, ORO)
    L.elipse(26.8, 18.2, 1.9, 1.9, ORO, modo="liso", sesgo=0.6)
    L.elipse(23.4, 24.6, 5.6, 5.6, ORO)
    L.elipse(23.4, 24.6, 3.6, 3.6, ORO, modo="liso", sesgo=0.6)
    L.mapa(["..o..", "ooooo", ".ooo.", ".o.o."], 21, 22, PAL)
    L.mapa(["w.", "w."], 5, 17, PAL)


def funda(L):
    # una etiqueta con su cordón rosado y el trébol de cuatro hojas
    L.poli([(6, 7.5), (10.5, 3), (21.5, 3), (26, 7.5), (26, 29), (6, 29)], CREMA, modo="plano")
    hueco(L, elip(16, 6.2, 1.5, 1.3))
    L.linea([(15, 5.4), (12.6, 2.2), (9.6, 1.2), (7, 2.4)], ROSA, g=1.2, modo="liso")
    L.linea([(16.5, 19), (18, 24.5), (21, 27.6)], VERDE, g=1.6, modo="liso", sesgo=-1)
    trebol(L, 16, 17.4, 6.4, 2.5)


def pase(L):
    # boleto de arcade inclinado: muescas a los lados, la línea perforada y la estrella dorada
    ang = math.radians(-18)
    ca, sa = math.cos(ang), math.sin(ang)
    cx, cy, a, b = 16, 16, 12.6, 7

    def uv(px, py):
        dx, dy = px - cx, py - cy
        return dx * ca + dy * sa, -dx * sa + dy * ca

    def dentro(px, py):
        u, v = uv(px, py)
        return abs(u) <= a and abs(v) <= b and (abs(u) - a) ** 2 + v ** 2 > 2.7 ** 2

    def xy(u, v):
        return cx + u * ca - v * sa, cy + u * sa + v * ca
    pts = puntos(dentro)
    L.pix(pts, ROJO, modo="plano")
    perf = [(x, y) for (x, y) in pts if abs(uv(x + .5, y + .5)[0] - (a - 7.4)) < 0.55 and (x + y) % 2 == 0]
    L.pix(perf, CREMA, modo="liso", borde=False)
    sx, sy = xy(-3, 0)
    L.poli(estrella(sx, sy, 5.6, rot=-90 - 18), ORO, centro=(sx - 1, sy - 1), radios=(5, 5))
    L.mapa(["w"], int(sx) - 1, int(sy) - 2, PAL)


def omamori(L):
    L.linea([(13.8, 6.4), (12.8, 3.2), (14.6, 1.4), (17.4, 1.4), (19.2, 3.2), (18.2, 6.4)], ORO, g=1.4, modo="liso")
    L.poli([(7, 10), (10.5, 6.5), (21.5, 6.5), (25, 10), (25, 29), (7, 29)], ROJO, modo="plano")
    marco = [(x, y) for (x, y) in puntos(lambda px, py: 9 < px < 23 and 11 < py < 27)
             if x in (9, 22) or y in (11, 26)]
    L.pix(marco, ORO, modo="liso", borde=False)
    L.mapa(["..w.w..", ".wwwww.", "wwwywww", ".wwwww.", "..w.w.."], 13, 15, PAL)
    L.elipse(13, 7, 2, 1.5, ORO)
    L.elipse(19, 7, 2, 1.5, ORO)
    L.elipse(16, 7.4, 1.6, 1.6, ORO)
    L.mapa(["w", "w"], 9, 11, PAL)


def espejo(L):
    L.elipse(16, 24, 11.6, 6, ROSA)
    L.rect(13, 15, 18, 18, ORO, r=1, modo="cilv")
    L.elipse(16, 10.6, 11.6, 9.4, ROSA)
    L.elipse(16, 10.6, 9, 7, ESPEJO)
    L.mapa(["...w", "..w.", ".w..", "w..."], 10, 6, PAL)
    L.mapa(["..w", ".w.", "w.."], 12, 10, PAL)
    L.mapa([".p.p.", "ppppp", ".ppp.", "..p.."], 14, 22, {"p": "#FFC928"})


# ------------------------------------------------------------------ 21-23: equipo
def foto(L):
    L.rect(4, 3, 27, 29, BLANCO, r=1, modo="plano")
    L.rect(6, 5, 25, 21, CIELO, modo="cilh")
    L.rect(6, 19, 25, 21, ROSA_C, borde=False, modo="liso")
    gente = {"s": "#FFE0C8", "K": "#1B2D6B", "w": "#FFFFFF"}
    for (x0, y0, pelo, ropa) in ((7, 11, "#3E3050", "#EA5BA6"), (13, 9, "#F38C32", "#FFC928"),
                                  (19, 11, "#6A3E1E", "#2FB2E8")):
        L.mapa([".www.", "hhhhh", "hKsKh", ".sss."] + ["ccccc"] * 7, x0, y0, {**gente, "h": pelo, "c": ropa})
    L.mapa(["l.l..l.l.l"], 8, 24, PAL)
    L.mapa([".p.p.", "ppppp", ".ppp.", "..p.."], 20, 23, PAL)


def cupcake(L):
    L.poli([(7.5, 19), (24.5, 19), (22, 29.5), (10, 29.5)], CELESTE, modo="plano")
    L.mapa(["S...S...S...S", ".S...S...S...", "..S...S...S..", "...S...S...S.", "....S...S...S"], 9, 21, PAL)
    L.elipse(16, 18.4, 10.4, 3.8, ROSA)
    L.elipse(16, 14.6, 8.4, 3.6, ROSA)
    L.elipse(16, 11, 5.8, 3.2, ROSA)
    L.poli(corazon(16, 5.6, 8), ROJO)
    L.mapa(["y.....s.", "...w....", ".s....y.", "......."], 10, 12, PAL)
    L.mapa(["w", "w"], 13, 4, PAL)


def control(L):
    cuerpo = union(lambda T: T.rect(3, 9, 28, 20, CELESTE, r=5),
                   lambda T: T.elipse(8.4, 21, 5.4, 7, CELESTE),
                   lambda T: T.elipse(23.6, 21, 5.4, 7, CELESTE))
    L.pix(cuerpo, CELESTE, centro=(15, 14), radios=(16, 12))
    L.pix(union(lambda T: T.rect(6, 13, 12, 15, NOCHE), lambda T: T.rect(8, 11, 10, 17, NOCHE)), NOCHE, modo="plano")
    for (x, y, c) in ((22.5, 11.6, ROSA), (25.4, 14.4, ORO), (22.5, 17.2, BLANCO), (19.6, 14.4, NARANJA)):
        L.elipse(x, y, 1.8, 1.8, c)
    L.rect(14, 11, 15, 11, NOCHE, borde=False, modo="liso")
    L.rect(17, 11, 18, 11, NOCHE, borde=False, modo="liso")
    L.mapa(["ww", "w."], 5, 11, PAL)


# ------------------------------------------------------------------ 24-26: la máquina
def sellos(L):
    i = L.rect(2, 6, 29, 26, CREMA, r=2, modo="plano")
    L.pix([(x, y) for (x, y) in L.ops[i]["pts"] if y <= 10], ROSA, modo="plano")
    L.mapa(["w.w.w"], 4, 8, PAL)
    for j, y in enumerate((15.5, 21.5)):
        for k, x in enumerate((6.5, 12.5, 18.5, 24.5)):
            if j == 1 and k >= 2:
                L.mapa([".lll.", "l...l", "l...l", "l...l", ".lll."], int(x) - 2, int(y) - 2, PAL)
            else:
                L.elipse(x, y, 2.6, 2.6, ROSA)
                L.mapa(["w.w", "www", ".w."], int(x) - 1, int(y) - 1, PAL)


def gacha(L):
    # cápsula inclinada: arriba rosada transparente con el premio (una estrella) adentro, abajo blanca, y el borde
    # donde cierran las dos mitades; un destello afuera
    cx, cy, R = 16, 16.6, 12.4
    a = math.radians(-24)
    ca, sa = math.cos(a), math.sin(a)

    def v(px, py):
        return -(px - cx) * sa + (py - cy) * ca
    bola = puntos(elip(cx, cy, R, R))
    L.pix([p for p in bola if v(p[0] + .5, p[1] + .5) < 0], ROSA_C, centro=(cx, cy), radios=(R, R))
    L.poli(estrella(13.8, 11.4, 4.4, rot=-90 - 24), ORO, modo="liso", sesgo=1, borde=False)
    L.pix([p for p in bola if v(p[0] + .5, p[1] + .5) >= 0], BLANCO, centro=(cx, cy), radios=(R, R))
    L.pix(puntos(lambda px, py: abs(v(px, py)) <= 1.2 and math.hypot(px - cx, py - cy) <= R + 0.8), ROSA,
          modo="liso")
    L.mapa(["..ww", ".w..", "w...", "w..."], 6, 8, PAL)
    L.mapa([".y.", "ywy", ".y."], 26, 2, PAL)


def te(L):
    vapor(L, (10, 14, 18), 1, n=4)
    i = L.poli([(6.5, 9.5), (24.5, 9.5), (23.5, 27), (21.5, 29.4), (9.5, 29.4), (7.5, 27)], CREMA, modo="cilv")
    taza = L.ops[i]["pts"]
    L.pix([(x, y) for (x, y) in taza if 17 <= y <= 21], CELESTE, modo="cilv", centro=(15.5, 19), radios=(9, 9))
    L.mapa(["w...w...w...w...", ".w.w.w.w.w.w.w.w"], 8, 18, PAL)
    L.elipse(15.5, 9.6, 9, 2.6, CREMA, modo="liso", sesgo=1)
    L.elipse(15.5, 9.9, 7.4, 1.7, TE_VERDE, modo="liso")
    L.mapa(["w", "w", "w"], 9, 12, PAL)


# ------------------------------------------------------------------ 27-30: lucirse
def corona(L):
    L.elipse(16, 15, 10, 8, ROJO)
    L.poli([(4.5, 22), (3.2, 9.6), (10, 15.4), (16, 6.2), (22, 15.4), (28.8, 9.6), (27.5, 22)], ORO,
           centro=(13, 11), radios=(15, 12))
    L.rect(4, 20, 27, 27, ORO, r=1, modo="cilh")
    L.elipse(16, 23.5, 2.6, 2.4, ROSA)
    L.elipse(9.4, 23.5, 1.9, 1.9, CELESTE)
    L.elipse(22.6, 23.5, 1.9, 1.9, CELESTE)
    for (x, y) in ((3.4, 8.2), (16, 4.6), (28.6, 8.2)):
        L.elipse(x, y, 2.1, 2.1, ORO)
    L.mapa(["w", "w"], 6, 12, PAL)


def marco(L):
    L.elipse(16, 3.4, 4, 2.6, ORO)
    L.rect(3, 4, 28, 28, ORO, r=1, modo="plano")
    L.rect(8, 9, 23, 23, CIELO, modo="plano")
    L.pix([(x, y) for (x, y) in puntos(elip(15.5, 23.5, 6, 4.6)) if y <= 23], ROSA_C)
    L.elipse(15.5, 15, 3.3, 3.3, ROSA_C)
    for (x, y) in ((4, 5), (27, 5), (4, 27), (27, 27)):
        L.elipse(x + .5, y + .5, 2.4, 2.4, ORO)
    L.mapa(["w", "w"], 5, 9, PAL)


def nombre(L):
    # gafete con la franja rosada, el nombre escrito a mano, una estrellita y el imperdible arriba
    i = L.rect(3, 9, 28, 27, BLANCO, r=3, modo="plano")
    L.pix([(x, y) for (x, y) in L.ops[i]["pts"] if y <= 14], ROSA, modo="plano")
    L.mapa(["w.ww.w.ww"], 13, 11, PAL)
    L.mapa([
        ".k.......k........",
        "k.k..kk..k.kk..k..",
        "k.k.k..k.kk..k.k.k",
        "k..k...k.k...k..k.",
    ], 7, 18, PAL)
    L.linea([(6.4, 9), (15.6, 9)], PLATA, g=1.4, modo="liso", sesgo=1)
    L.elipse(5.8, 9.3, 1.7, 1.7, PLATA)
    L.rect(15, 7, 18, 10, PLATA, r=1, modo="cilh")
    L.mapa(["..y..", ".yYy.", "yyyyy", ".y.y."], 22, 21, PAL)


def pin_honor(L):
    L.poli([(10, 1.5), (22, 1.5), (22, 12.5), (16, 9.8), (10, 12.5)], ROSA, modo="plano")
    L.rect(14, 2, 17, 10, CELESTE, borde=False, modo="liso")
    L.poli(estrella(16, 20.2, 10.4), ORO, centro=(15, 19), radios=(10, 10))
    L.poli(estrella(16, 20.6, 6), ROSA, centro=(15, 19), radios=(7, 7))
    L.mapa(["w", "w"], 13, 18, PAL)


# ------------------------------------------------------------------ 31-35: suerte y extras
def reloj(L):
    L.elipse_r(7.6, 7, 4.4, 3.2, -42, ORO)
    L.elipse_r(25.4, 7, 4.4, 3.2, 42, ORO)
    L.rect(16, 3, 17, 6, PLATA, modo="cilv")
    L.linea([(10, 25.5), (7.5, 29.4)], NOCHE, g=2.2, modo="liso", sesgo=1)
    L.linea([(23, 25.5), (25.5, 29.4)], NOCHE, g=2.2, modo="liso", sesgo=1)
    L.elipse(16.5, 17.5, 11.6, 11.6, ROSA)
    L.elipse(16.5, 17.5, 8.6, 8.6, BLANCO)
    L.mapa(["k", "k", "k", "k", "k", "k", "k"], 16, 11, PAL)
    L.mapa(["kkkk"], 17, 17, PAL)
    L.mapa(["l"], 16, 9, PAL); L.mapa(["l"], 24, 17, PAL); L.mapa(["l"], 16, 25, PAL); L.mapa(["l"], 8, 17, PAL)
    L.mapa(["p"], 16, 17, PAL)
    L.mapa(["ww", "w."], 7, 11, PAL)


def maneki(L):
    L.poli([(4.6, 8), (6.2, 1.4), (11.6, 4.6)], BLANCO, modo="plano")
    L.poli([(17.4, 4.6), (22.8, 1.4), (24.4, 8)], BLANCO, modo="plano")
    L.elipse(14.5, 23, 9.6, 7.4, BLANCO)
    L.linea([(20.5, 20), (25.4, 11)], BLANCO, g=4.6)
    L.elipse(25.8, 9.6, 3.4, 3.6, BLANCO)
    i = L.elipse(14.5, 11.5, 10, 8.2, BLANCO)
    cabeza = set(L.ops[i]["pts"])
    L.pix([p for p in puntos(elip(9, 6.4, 3.6, 2.8)) if p in cabeza], NARANJA, borde=False, modo="liso")
    L.linea([(6.4, 18.4), (14.5, 20.6), (22.6, 18.4)], ROJO, g=2.4, modo="liso")
    L.elipse(14.5, 21.6, 2, 2, ORO)
    L.elipse(9.6, 25.4, 3.2, 3.8, ORO)
    L.elipse(11.6, 22.8, 2.4, 2, BLANCO)
    L.mapa([".k.", "k.k"], 10, 10, PAL)
    L.mapa([".k.", "k.k"], 16, 10, PAL)
    L.mapa(["p.......p"], 10, 13, PAL)
    L.mapa(["..p..", "k.k.k", ".k.k."], 12, 12, PAL)
    L.mapa(["p", "p"], 7, 4, PAL); L.mapa(["p", "p"], 21, 4, PAL)
    L.mapa(["pp", "pp"], 25, 9, PAL)
    L.mapa(["o", "o", "o"], 9, 24, PAL)


def bolsillo(L):
    # un bolsito celeste con cierre (y su jalador dorado) y un «+» dorado grande al frente
    L.rect(3, 9, 28, 27, CELESTE, r=6)
    L.mapa(["kLkLkLkLkLkLkLkLkLkL"], 6, 11, PAL)
    L.rect(24, 11, 27, 17, ORO, r=1, modo="plano")
    hueco(L, lambda px, py: 25 < px < 26.8 and 13 < py < 15)
    L.pix(union(lambda T: T.rect(10, 17, 21, 20, ORO, r=1), lambda T: T.rect(14, 13, 17, 24, ORO, r=1)), ORO,
          modo="plano")
    L.mapa(["w", "w"], 15, 14, PAL)
    L.mapa(["ww", "w."], 6, 14, PAL)


def olfato(L):
    # el gorro de chef y dos hilos de aroma (rosado y naranja) que suben enroscados
    L.rect(4, 19, 19, 27, BLANCO, r=1, modo="cilv")
    L.elipse(7, 14, 4.8, 4.6, BLANCO)
    L.elipse(16, 14, 4.8, 4.6, BLANCO)
    L.elipse(11.5, 10, 6.2, 5.8, BLANCO)
    L.rect(4, 19, 19, 20, ROSA, modo="cilh")
    L.mapa(["l...l...l", "l...l...l", "l...l...l", "l...l...l", "l...l...l"], 7, 22, PAL)
    L.mapa([".pp..", "p..p.", "p.pp.", ".p...", "..p..", "...p.", "...p.", "..p..", ".p...", ".p...", "..p..",
            "...p.", "...p.", "..p.."], 21, 6, PAL)
    L.mapa([".nn..", "n..n.", "n.nn.", ".n...", "..n..", "...n.", "...n.", "..n..", ".n...", ".n...", "..n..",
            "...n."], 26, 11, PAL)
    L.mapa(["w.", "w."], 6, 11, PAL)


def trebol_packs(L):
    # un sobre de cartas rosado, sellado con bordes dentados, con un trébol grande al frente
    P = [(6, 4)]
    for x in range(6, 27):
        P.append((x + 0.5, 2.2 if x % 2 == 0 else 3.6))
    P += [(26, 4), (26, 28)]
    for x in range(26, 5, -1):
        P.append((x - 0.5, 29.8 if x % 2 == 0 else 28.4))
    P += [(6, 28)]
    i = L.poli(P, ROSA, modo="cilv")
    L.pix([(x, y) for (x, y) in L.ops[i]["pts"] if y <= 5 or y >= 27], ROSA, modo="cilv", sesgo=-0.25)
    L.mapa(["q.q.q.q.q.q.q.q.q.q"], 7, 6, PAL)
    L.linea([(16.5, 17), (18, 21.5), (20.5, 24)], VERDE, g=1.6, modo="liso", sesgo=-1)
    trebol(L, 16, 15.4, 5.2, 2.1, th=16)
    L.mapa(["w", "w", ".", "w"], 8, 9, PAL)


# ------------------------------------------------------------------ 36-44: los de botín por mesa (Edgar, 10/12)
def bola(L, x, y, r, mat):
    L.elipse(x, y, r, r, mat)
    L.mapa(["w"], int(x - r * .45), int(y - r * .45), PAL)


def mazo_dangos(L):
    # un ramito de dos brochetas de dango (rosado, blanco y verde) que se abren arriba, atadas abajo con una cinta dorada
    L.linea([(15, 31), (8.6, 3)], MADERA, g=1.6, modo="liso", sesgo=1)
    L.linea([(17, 31), (23.4, 3)], MADERA, g=1.6, modo="liso", sesgo=1)
    for k, m in enumerate((ROSA_C, CREMA, DANGO_V)):
        bola(L, 9.4 + 1.25 * k, 6.4 + 5.4 * k, 3.5, m)
        bola(L, 22.6 - 1.25 * k, 6.4 + 5.4 * k, 3.5, m)
    L.rect(12, 24, 20, 26, ORO, r=1, modo="cilh")
    L.mapa(["y...y", ".y.y."], 14, 27, PAL)


def calculabot(L):
    # un robot calculadora: la pantalla de la cara dice «x2» y la antena con su bolita dorada
    L.linea([(16, 2.6), (16, 6)], PLATA, g=1.4, modo="liso")
    L.elipse(16, 2.6, 2, 2, ORO)
    L.rect(5, 6, 27, 20, PLATA, r=3)
    L.rect(8, 9, 24, 17, NOCHE, r=1, modo="plano")
    L.mapa(["s.s..sss", ".s.....s", "s.s..sss", ".....s..", ".....sss"], 11, 10, PAL)
    L.elipse(3.4, 13, 1.8, 2.6, CELESTE); L.elipse(28.6, 13, 1.8, 2.6, CELESTE)
    L.rect(8, 21, 24, 29, CELESTE, r=2)
    L.mapa(["w.w.w.p", ".......", "w.w.w.p", ".......", "w.w.w.y"], 11, 22, PAL)
    L.mapa(["ww", "w."], 7, 8, PAL)


def cinta_miso(L):
    # el lazo de Miso: una cinta naranja que hace un aro arriba y cruza las puntas abajo
    L.linea([(22.5, 29), (12, 9)], NARANJA, g=4.4, modo="cilv")
    L.elipse(16, 8.6, 6.4, 6.6, NARANJA)
    hueco(L, elip(16, 9.2, 2.8, 3.4))
    L.linea([(9.5, 29), (19.6, 10.4)], NARANJA, g=4.4, modo="cilv")
    L.mapa(["Y", "Y"], 12, 5, {"Y": "#FFE6C8"})


def mono_dango(L):
    # el moño de Dango: rosado, con sus dos lazos, el nudo y las dos puntas
    L.poli([(16, 13), (3, 5), (2, 21)], ROSA)
    L.poli([(16, 13), (29, 5), (30, 21)], ROSA)
    hueco(L, elip(8, 13, 2.2, 3.4)); hueco(L, elip(24, 13, 2.2, 3.4))
    L.poli([(14, 15), (8, 29), (12, 28), (16, 17)], ROSA_C)
    L.poli([(18, 15), (24, 29), (20, 28), (16, 17)], ROSA_C)
    L.elipse(16, 13.5, 3.4, 3.8, ROSA_C)
    L.mapa(["w", "w"], 5, 9, PAL); L.mapa(["w"], 15, 11, PAL)


def mando_imo(L):
    # el mando de Imo: amarillo y plano, con su cruz, dos botones y una estrellita
    L.rect(2, 10, 29, 23, IMO, r=4)
    L.pix(union(lambda T: T.rect(5, 15, 11, 17, NOCHE), lambda T: T.rect(7, 13, 9, 19, NOCHE)), NOCHE, modo="plano")
    L.elipse(21, 18, 2.2, 2.2, ROSA); L.elipse(25.6, 14.6, 2.2, 2.2, CELESTE)
    L.rect(13, 14, 15, 14, NOCHE, borde=False, modo="liso"); L.rect(17, 14, 19, 14, NOCHE, borde=False, modo="liso")
    L.mapa(["..k..", ".kkk.", "kkkkk", ".k.k."], 14, 18, PAL)
    L.mapa(["ww", "w."], 4, 12, PAL)


def sello_hokage(L):
    # un sello de madera (hanko) y lo que estampa: un círculo rojo con un tazón de ramen blanco
    L.elipse(21.5, 22.5, 8.6, 8.6, ROJO, modo="plano")
    L.mapa(["wwwwwww", "wwwwwww", ".wwwww.", "..www..", ".wwwww."], 18, 21, PAL)
    L.mapa(["w.w.w"], 19, 18, PAL); L.mapa([".w.w."], 19, 17, PAL)
    L.rect(4, 2, 11, 12, MADERA, r=3, modo="cilv")
    L.rect(3, 12, 12, 17, LAQUE, r=1, modo="cilv")
    L.mapa(["w", "w"], 6, 4, PAL)


def bento(L):
    # la caja de bento laqueada con sus 4 cosas: entrada (croqueta), ramen, bebida y postre (dango)
    L.rect(2, 4, 29, 28, LAQUE, r=3, modo="plano")
    L.rect(5, 7, 14, 15, CREMA, modo="plano"); L.rect(17, 7, 26, 15, CREMA, modo="plano")
    L.rect(5, 18, 14, 25, CREMA, modo="plano"); L.rect(17, 18, 26, 25, CREMA, modo="plano")
    L.elipse(8, 11, 2.6, 2.2, GALLETA); L.elipse(11.6, 12, 2.4, 2, GALLETA)
    L.mapa(["yy.yy.", ".yy.yy", "yy.yy.", ".yy.yy"], 18, 9, PAL)
    L.mapa(["n.n."], 20, 13, PAL)
    L.rect(7, 19, 12, 24, CELESTE, r=1, modo="plano"); L.mapa(["SSSS"], 8, 20, PAL)
    bola(L, 19.6, 21.6, 2.2, ROSA_C); bola(L, 23.4, 21.6, 2.2, DANGO_V)
    L.mapa(["ww", "w."], 4, 6, PAL)


def linterna(L):
    # un farolito de papel rojo (chōchin) que da luz de tarde, colgado de su cordón
    L.linea([(16, 0.6), (16, 4)], NOCHE, g=1, modo="liso", borde=False)
    L.rect(11, 4, 21, 6, NOCHE, r=1, modo="plano")
    L.elipse(16, 16, 11, 10.4, ROJO)
    for y in (10, 13, 16, 19, 22):
        L.mapa(["r" * (int(2 * (11 * (1 - ((y + .5 - 16) / 10.4) ** 2) ** .5)) - 2)], 16 - int(11 * (1 - ((y + .5 - 16) / 10.4) ** 2) ** .5) + 1, y,
               {"r": "#A8253F"})
    L.elipse(16, 16, 4.2, 5, FUEGO_C, modo="plano")
    L.rect(11, 26, 21, 28, NOCHE, r=1, modo="plano")
    L.linea([(16, 28.6), (16, 31)], ORO, g=1, modo="liso", borde=False)
    L.mapa(["w", "w"], 9, 12, PAL)


def tarjeta_cliente(L):
    # la tarjeta de cliente: rosada, con su chip dorado, una persona y un globito de chat con corazón
    L.rect(1, 7, 30, 26, ROSA_C, r=3, modo="plano")
    L.rect(1, 10, 30, 12, ROSA, modo="plano")
    L.rect(4, 15, 9, 20, ORO, r=1, modo="plano")
    L.mapa(["k.k", "...", "k.k"], 5, 16, PAL)
    L.elipse(15, 17, 2.2, 2.2, NOCHE, modo="plano")
    L.pix([q for q in puntos(elip(15, 23.4, 3.8, 3)) if q[1] <= 22], NOCHE, modo="plano")
    L.rect(20, 14, 28, 20, BLANCO, r=2, modo="plano")
    L.poli([(21, 19.6), (21, 23), (24, 19.6)], BLANCO, modo="plano")
    L.mapa(["p.p", "ppp", ".p."], 23, 15, PAL)
    L.mapa(["www"], 4, 8, PAL)


# ------------------------------------------------------------------ 45-59: Parte 9, tanda A (botín por la mesa)
def naipe(L, cx, cy, ang, simbolo, w=12, h=17, ox=0, oy=0):
    """Una carta blanca girada «ang» grados con su figura: «c» corazón, «d» rombo, «e» estrella. La figura va al centro,
    o corrida (ox, oy) hacia el lado que queda a la vista cuando las cartas se tapan en abanico."""
    a = math.radians(ang); ca, sa = math.cos(a), math.sin(a)
    esq = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    L.poli([(cx + x * ca - y * sa, cy + x * sa + y * ca) for (x, y) in esq], BLANCO, modo="plano")
    cx, cy = cx + ox * ca - oy * sa, cy + ox * sa + oy * ca
    if simbolo == "c":
        L.poli(corazon(cx, cy, w * 0.55, ang), ROSA, modo="plano")
    elif simbolo == "d":
        r = w * 0.32
        L.poli([(cx + x * ca - y * sa, cy + x * sa + y * ca) for (x, y) in ((0, -r * 1.35), (r, 0), (0, r * 1.35), (-r, 0))],
               CELESTE, modo="plano")
    else:
        L.poli([(cx + x * ca - y * sa, cy + x * sa + y * ca) for (x, y) in
                [(px - cx, py - cy) for (px, py) in estrella(cx, cy, w * 0.36)]], ORO, modo="plano")


def par(L):
    # dos cartas iguales (corazón)
    naipe(L, 11.5, 17, -12, "c"); naipe(L, 20.5, 16, 10, "c")
    L.mapa(["w", "w"], 7, 10, PAL)


def trio(L):
    # tres cartas iguales (rombo celeste), en abanico
    naipe(L, 9, 18.5, -18, "d", 11, 16); naipe(L, 23, 18.5, 18, "d", 11, 16); naipe(L, 16, 15.5, 0, "d", 11, 16)
    L.mapa(["w", "w"], 12, 9, PAL)


def doble_par(L):
    # dos pares: arriba dos cartas de corazón y abajo dos de rombo
    naipe(L, 7.6, 9.6, -8, "c", 10, 14); naipe(L, 13.4, 10.4, 6, "c", 10, 14)
    naipe(L, 18.6, 21.6, -6, "d", 10, 14); naipe(L, 24.4, 22.4, 8, "d", 10, 14)


def full_house(L):
    # full house: una mano de 5 cartas, 3 iguales (rombo celeste) y 2 iguales (corazón), en abanico
    for (x, y, a, sim) in ((5.6, 19.8, -26, "d"), (10.6, 16.6, -13, "d"), (16, 15.4, 0, "d"), (21.4, 16.6, 13, "c"),
                           (26.4, 19.8, 26, "c")):
        naipe(L, x, y, a, sim, 9, 14, -1.6, -1.6)


def cuatro_tipo(L):
    # cuatro cartas iguales (estrella dorada), en abanico
    for (x, y, a) in ((6.4, 19.5, -24), (12.2, 16.4, -8), (19.8, 16.4, 8), (25.6, 19.5, 24)):
        naipe(L, x, y, a, "e", 10, 15, -1.4, -1.4)


def familia(L):
    # una mesa redonda con 5 platos distintos alrededor (ramen, bebida, dango, té y sushi) y un corazón al centro
    L.elipse(16, 16.6, 14.8, 14, MADERA)
    L.elipse(16, 16.2, 12.4, 11.6, GALLETA, modo="plano")
    for k, mat in enumerate((ROJO, CELESTE, ROSA_C, VERDE, NARANJA)):
        a = math.radians(-90 + 72 * k)
        x, y = 16 + 7.6 * math.cos(a), 16.2 + 7.2 * math.sin(a)
        L.elipse(x, y, 3.4, 3.2, BLANCO, modo="plano")
        L.elipse(x, y, 2.2, 2.0, mat)
    L.poli(corazon(16, 16.6, 4.6), ROSA, modo="plano")
    L.mapa(["ww", "w."], 6, 8, PAL)


def hielera(L):
    # una hielera celeste con dos botellas asomando y un copo de hielo al frente
    L.rect(9, 3, 12, 11, VERDE, r=1, modo="cilv"); L.rect(9, 2, 12, 3, ORO, modo="plano")
    L.rect(18, 5, 21, 11, NARANJA, r=1, modo="cilv"); L.rect(18, 4, 21, 5, ROJO, modo="plano")
    L.rect(2, 10, 29, 14, BLANCO, r=1, modo="plano")
    L.rect(3, 14, 28, 28, CELESTE, r=2)
    L.rect(12, 12, 19, 13, NOCHE, modo="plano")
    L.mapa(["w.w.w", ".www.", "wwwww", ".www.", "w.w.w"], 13, 18, PAL)
    L.mapa(["ww", "w."], 5, 16, PAL)


def valramero(L):
    # Lord valramero: un bowl de ramen con corona
    L.poli([(10, 10.6), (9, 3.6), (13, 7), (16, 2.6), (19, 7), (23, 3.6), (22, 10.6)], ORO, centro=(15, 6), radios=(9, 7))
    L.rect(10, 9, 22, 12, ORO, modo="cilh")
    L.elipse(16, 10.6, 1.4, 1.2, ROSA)
    L.pix([q for q in puntos(elip(16, 18, 13.6, 11)) if q[1] >= 18], ROJO)
    L.elipse(16, 18, 13.6, 3.2, CREMA, modo="plano")
    L.mapa(["l.l.l.l.l.l.l.l.l"], 8, 18, PAL)
    L.elipse(21, 17.6, 2.6, 1.8, BLANCO, modo="plano"); L.elipse(21, 17.6, 1.2, 1, NARANJA, modo="plano")
    L.rect(12, 28, 20, 30, LAQUE, modo="plano")
    L.mapa(["w", "w"], 5, 21, PAL)


def rey_juegos(L):
    # El rey de los juegos: un dado con 3 puntos (3 Hokage) y una corona encima
    L.poli([(6, 15), (11, 11), (27, 11), (22, 15)], PLATA, modo="plano")
    L.poli([(22, 15), (27, 11), (27, 26), (22, 30)], BLANCO, modo="plano")
    L.rect(6, 15, 22, 30, BLANCO, r=1, modo="plano")
    for (x, y) in ((9, 18), (13, 22), (17, 26)):
        L.rect(x, y, x + 2, y + 2, NOCHE, modo="plano")
    L.poli([(9, 11.6), (8, 3.6), (12.6, 7.6), (16.6, 1.6), (20.6, 7.6), (25, 3.6), (24, 11.6)], ORO, centro=(16, 6), radios=(10, 7))
    L.elipse(16.6, 9.4, 1.6, 1.4, ROSA)
    L.mapa(["w"], 10, 6, PAL)


def _numero(L, mat, digito):
    L.elipse(16, 16, 14.2, 14.2, mat)
    L.elipse(16, 16, 11, 11, mat, modo="plano")
    filas = {"2": [".wwww.", "ww..ww", "....ww", "...ww.", "..ww..", ".ww...", "ww....", "wwwwww"],
             "3": ["wwwww.", "....ww", "....ww", ".wwww.", "....ww", "....ww", "ww..ww", ".wwww."]}[digito]
    L.mapa([f.replace("w", "W") for f in filas], 13, 12, {"W": "#FFFFFF"})
    L.mapa(["ww", "w."], 7, 7, PAL)


def numero2(L):
    _numero(L, CELESTE, "2")


def numero3(L):
    _numero(L, ROSA, "3")


def sol(L):
    # el sol del mediodía: rayos dorados alrededor
    for k in range(8):
        a = math.radians(22.5 + 45 * k)
        L.poli([(16 + 9.6 * math.cos(a - .32), 16 + 9.6 * math.sin(a - .32)), (16 + 15.2 * math.cos(a), 16 + 15.2 * math.sin(a)),
                (16 + 9.6 * math.cos(a + .32), 16 + 9.6 * math.sin(a + .32))], FUEGO_C, modo="plano")
    L.elipse(16, 16, 9.4, 9.4, ORO)
    L.mapa(["k...k", ".....", "k...k", ".kkk."], 14, 14, PAL)
    L.mapa(["p", ".", "."], 12, 18, PAL); L.mapa(["p"], 21, 18, PAL)
    L.mapa(["ww", "w."], 11, 10, PAL)


def luna(L):
    # la luna de la noche: una media luna con una estrellita
    L.elipse(14, 17, 12.4, 12.4, PERLA)
    hueco(L, elip(21.4, 12.4, 10.2, 10.2))
    L.poli(estrella(25.4, 23.4, 4.4), ORO, modo="plano")
    L.mapa(["l", ".", "l"], 6, 18, PAL)
    L.mapa(["w", "w"], 4, 14, PAL)


def lentes3d(L):
    # lentes 3D: marco blanco con un vidrio rojo y otro celeste
    L.linea([(3, 13), (0.8, 9)], BLANCO, g=1.6, modo="liso"); L.linea([(29, 13), (31.2, 9)], BLANCO, g=1.6, modo="liso")
    L.rect(1, 11, 30, 23, BLANCO, r=2, modo="plano")
    L.rect(3, 13, 14, 21, ROJO, r=1, modo="plano")
    L.rect(18, 13, 29, 21, CELESTE, r=1, modo="plano")
    hueco(L, lambda px, py: 14 < px < 18 and py > 19.5)
    L.mapa(["ww", "w."], 4, 14, PAL); L.mapa(["ww", "w."], 19, 14, PAL)


def despertador(L):
    # el despertador de la primera mesa: celeste, sonando (campanas doradas y rayitas)
    L.elipse_r(9, 7.4, 4.2, 3, -40, ORO); L.elipse_r(23, 7.4, 4.2, 3, 40, ORO)
    L.rect(15, 4, 17, 7, PLATA, modo="cilv")
    L.linea([(10.6, 26), (8.4, 29.6)], NOCHE, g=2.2, modo="liso", sesgo=1)
    L.linea([(21.4, 26), (23.6, 29.6)], NOCHE, g=2.2, modo="liso", sesgo=1)
    L.elipse(16, 18, 10.6, 10.6, CELESTE)
    L.elipse(16, 18, 7.6, 7.6, BLANCO)
    L.mapa(["k", "k", "k", "k", "k"], 16, 13, PAL)
    L.mapa(["k", ".k", "..k"], 13, 18, PAL)
    L.mapa(["p"], 16, 18, PAL)
    L.mapa(["y.", ".y", "y."], 1, 15, PAL); L.mapa([".y", "y.", ".y"], 29, 15, PAL)
    L.mapa(["ww", "w."], 10, 13, PAL)


# ------------------------------------------------------------------ Parte 9, tanda B (contadores y azar)
def reloj_arena(L):
    # reloj de arena: tapas de madera, vidrio celeste claro y arena dorada que cae
    L.rect(5, 2, 27, 5, MADERA, r=1)
    L.rect(5, 27, 27, 30, MADERA, r=1)
    L.poli([(8, 5.4), (24, 5.4), (17.2, 16), (14.8, 16)], CIELO, modo="plano")
    L.poli([(14.8, 16), (17.2, 16), (24, 26.6), (8, 26.6)], CIELO, modo="plano")
    L.poli([(11.4, 9.6), (20.6, 9.6), (16.8, 15), (15.2, 15)], GALLETA, modo="plano", borde=False)
    L.poli([(9.6, 26.6), (22.4, 26.6), (16, 19.4)], GALLETA, modo="plano", borde=False)
    L.mapa(["o", "o", "o", "."], 16, 16, PAL)
    L.linea([(6.6, 5.4), (6.6, 26.6)], MADERA, g=1.6, modo="liso")
    L.linea([(25.4, 5.4), (25.4, 26.6)], MADERA, g=1.6, modo="liso")
    L.mapa(["w", "w"], 10, 7, PAL)


def _tarjeta(L, mat, banda):
    L.rect(2, 7, 29, 25, mat, r=2)
    L.rect(4, 9, 27, 12, banda, r=1, modo="plano")
    L.mapa(["ww", "w."], 4, 14, PAL)


def tarjeta_regular(L):
    # tarjeta de puntos: 3 sellos (2 puestos y 1 por poner)
    _tarjeta(L, BLANCO, CELESTE)
    L.elipse(9, 18.6, 3.2, 3.2, ROSA)
    L.elipse(16, 18.6, 3.2, 3.2, ROSA)
    L.elipse(23, 18.6, 3.2, 3.2, LINEA, modo="plano")
    L.elipse(23, 18.6, 2, 2, BLANCO, modo="plano", borde=False)


def tarjeta_dorada(L):
    # tarjeta de puntos dorada: 5 sellos (3 puestos y 2 por poner)
    _tarjeta(L, ORO, BLANCO)
    for k, x in enumerate((6, 11, 16, 21, 26)):
        L.elipse(x, 19, 2.2, 2.2, ROSA if k < 3 else BLANCO, modo="plano")


def ensayo(L):
    # ensayo y error: un matraz de laboratorio con líquido rosado y burbujas
    L.rect(12, 1, 20, 4, MADERA, r=1)
    L.poli([(13, 4), (19, 4), (19, 11), (27.4, 27.6), (4.6, 27.6), (13, 11)], CIELO, modo="plano")
    L.poli([(9.4, 18.6), (22.6, 18.6), (27.4, 27.6), (4.6, 27.6)], ROSA, modo="plano", borde=False)
    L.elipse(12, 23, 1.6, 1.6, ROSA_C, modo="plano", borde=False)
    L.elipse(19.4, 21.4, 1.2, 1.2, ROSA_C, modo="plano", borde=False)
    L.mapa(["w"], 15, 15, PAL); L.mapa(["w"], 17, 12, PAL)
    L.mapa(["y.y", ".y.", "y.y"], 25, 4, PAL)
    L.mapa(["w", "w"], 14, 6, PAL)


def mochi(L):
    # señorita mochi: un mochi blanco con cachetes rosados y un lazo rosado
    L.elipse(16, 20, 13, 9.6, PERLA)
    L.poli([(16, 10.6), (8.6, 6), (9.6, 13.6)], ROSA, modo="plano")
    L.poli([(16, 10.6), (23.4, 6), (22.4, 13.6)], ROSA, modo="plano")
    L.elipse(16, 10.6, 2, 2, ROSA_C, modo="plano")
    L.mapa(["k.....k"], 13 - 1, 19, PAL)
    L.mapa([".k.k."], 14, 21, PAL)
    L.mapa(["pp.......pp"], 10, 21, PAL)
    L.mapa(["ww", "w."], 7, 15, PAL)


def tarro_galletas(L):
    # tarro de galletas: vidrio, tapa rosada y galletas con chispas
    L.rect(13, 2, 19, 5, ROSA, r=1)
    L.rect(6, 4, 26, 9, ROSA, r=2)
    L.rect(5, 9, 27, 30, CIELO, r=4, modo="plano")
    for (x, y, rx) in ((11, 24.6, 4.4), (20.6, 25, 4.6), (15.6, 18.4, 4.2)):
        L.elipse(x, y, rx, rx * .86, GALLETA)
    L.mapa(["k.k", "...", ".k."], 10, 23, {"k": "#7A4A24"})
    L.mapa(["k..", "..k"], 19, 24, {"k": "#7A4A24"})
    L.mapa([".k", "k."], 15, 17, {"k": "#7A4A24"})
    L.mapa(["w", "w", "w"], 8, 12, PAL)


def neko_cola(L):
    # neko cola: una lata rosada con orejas de gato y carita
    L.poli([(9, 8), (10.6, 1.6), (15, 6.4)], ROSA, modo="plano")
    L.poli([(17, 6.4), (21.4, 1.6), (23, 8)], ROSA, modo="plano")
    L.rect(8, 6, 24, 30, ROSA, r=2, modo="cilv")
    L.rect(8, 6, 24, 8, PLATA, modo="plano")
    L.rect(8, 14, 24, 22, BLANCO, modo="plano")
    L.mapa(["k...k", ".....", "..k..", ".k.k."], 14, 16, PAL)
    L.mapa(["l", ".", "l"], 10, 17, PAL); L.mapa(["l", ".", "l"], 22, 17, PAL)
    L.mapa(["w", "w", "w"], 10, 9, PAL)


def jarra_propinas(L):
    # jarra de propinas: vidrio con tokens dorados y un corazón
    L.rect(5, 5, 27, 9, PLATA, r=1)
    L.rect(6, 8, 26, 30, CIELO, r=3, modo="plano")
    L.elipse(11, 26.6, 4, 2.4, ORO); L.elipse(19.6, 26.4, 4.4, 2.6, ORO); L.elipse(15, 23.2, 4, 2.4, ORO)
    L.poli(corazon(16, 15, 8), ROSA, modo="plano")
    L.elipse(24.6, 2.6, 2.6, 2, ORO)
    L.mapa(["w", "w", "w"], 8, 11, PAL)


def gallina(L):
    # gallina dorada: de perfil, con cresta roja y patas naranjas
    L.linea([(13, 25), (11.6, 30)], NARANJA, g=1.6, modo="liso"); L.linea([(19, 25), (20.4, 30)], NARANJA, g=1.6, modo="liso")
    L.poli([(3, 12.6), (8.6, 9), (10.6, 19)], ORO)
    L.elipse(15, 19, 10.4, 8, ORO)
    L.elipse(23, 11, 4.8, 4.8, ORO)
    L.pix(union(lambda T: T.elipse(20.6, 6.6, 1.8, 1.8, ROJO), lambda T: T.elipse(23.2, 5.4, 2, 2, ROJO),
                lambda T: T.elipse(25.8, 6.8, 1.8, 1.8, ROJO)), ROJO, modo="plano")
    L.poli([(27.4, 10.4), (31, 12), (27.4, 13.6)], NARANJA, modo="plano")
    L.elipse(26.6, 15.4, 1.2, 1.8, ROJO, modo="plano")
    L.elipse_r(14, 19.4, 5.8, 3.4, -12, ORO_PLANO)
    L.mapa(["k"], 24, 10, PAL)
    L.mapa(["ww", "w."], 9, 13, PAL)


def guantelete(L):
    # guantelete de maid: guante de armadura plateado con puño de encaje y lazo rosado
    L.elipse_r(8.4, 14.6, 2.8, 4.6, -24, PLATA)
    L.rect(9, 3, 24, 21, PLATA, r=3)
    L.mapa(["l", "l", "l", "l", "l", "l", "l"], 13, 4, PAL); L.mapa(["l", "l", "l", "l", "l", "l", "l"], 16, 4, PAL)
    L.mapa(["l", "l", "l", "l", "l", "l", "l"], 20, 4, PAL)
    L.rect(7, 20, 26, 27, PLATA, r=1, modo="cilv")
    for x in (8, 12, 16, 20, 24):
        L.elipse(x + .5, 28.4, 2.4, 2.2, BLANCO, modo="plano")
    L.poli([(16, 23.6), (11.6, 21.4), (11.6, 25.8)], ROSA, modo="plano"); L.poli([(16, 23.6), (20.4, 21.4), (20.4, 25.8)], ROSA, modo="plano")
    L.elipse(16, 23.6, 1.4, 1.4, ROSA_C, modo="plano")
    L.mapa(["ww", "w."], 11, 5, PAL)


def dado_pan(L):
    # dado de pan: un cubo de pan de molde con 5 chispas de chocolate
    L.poli([(6, 15), (11, 11), (27, 11), (22, 15)], MADERA, modo="plano")
    L.poli([(22, 15), (27, 11), (27, 26), (22, 30)], CAFE, modo="plano")
    L.rect(6, 15, 22, 30, GALLETA, r=1, modo="plano")
    for (x, y) in ((8, 17), (18, 17), (13, 21), (8, 26), (18, 26)):
        L.rect(x, y, x + 2, y + 2, CAFE, modo="plano", borde=False)
    L.mapa(["w"], 13, 12, PAL)


def dado_d20(L):
    # dado d20: un icosaedro celeste con el 20
    L.poli([(16, 1.4), (28.6, 8.6), (28.6, 23.4), (16, 30.6), (3.4, 23.4), (3.4, 8.6)], CELESTE, modo="plano")
    L.poli([(16, 7.4), (25.6, 23.2), (6.4, 23.2)], CIELO, modo="plano")
    L.mapa(["kk.kkk", "..kk.k", ".k.k.k", "k..k.k", "kkkkkk"], 13, 15, PAL)
    L.mapa(["w"], 16, 4, PAL); L.mapa(["w", "w"], 5, 11, PAL)


def guantes_magicos(L):
    # guantes mágicos: un guante blanco de mago con brillos dorados
    L.elipse_r(7.4, 18.4, 2.6, 4.8, -30, BLANCO)
    for (x0, y0) in ((9, 5), (13, 3), (17, 4), (21, 6)):
        L.rect(x0, y0, x0 + 2, 14, BLANCO, r=1)
    L.rect(9, 12, 23, 25, BLANCO, r=3)
    L.rect(8, 24, 24, 30, CELESTE, r=1, modo="cilv")
    L.mapa(["l", "l", "l", "l", "l"], 13, 16, PAL); L.mapa(["l", "l", "l", "l", "l"], 16, 16, PAL); L.mapa(["l", "l", "l", "l", "l"], 19, 16, PAL)
    L.poli(estrella(27, 6, 3.6), ORO, modo="plano")
    L.poli(estrella(4.4, 5.4, 2.6), ORO, modo="plano")
    L.poli(estrella(27.6, 20, 2.4), ORO, modo="plano")


def vale_refresco(L):
    # el vale de la Neko cola: un boleto crema con una lata rosada y una estrella dorada
    L.rect(1, 8, 30, 24, CREMA, r=2)
    hueco(L, elip(1, 16, 2.4, 2.4)); hueco(L, elip(30.5, 16, 2.4, 2.4))
    L.mapa(["l", ".", "l", ".", "l", ".", "l", ".", "l", ".", "l", ".", "l"], 20, 10, PAL)
    L.rect(7, 10, 15, 22, ROSA, r=1, modo="cilv")
    L.rect(7, 10, 15, 11, PLATA, modo="plano")
    L.rect(7, 14, 15, 18, BLANCO, modo="plano")
    L.mapa(["k.k", "...", ".k."], 10, 15, PAL)
    L.poli(estrella(25.4, 16, 3.6), ORO, modo="plano")
    L.mapa(["ww", "w."], 3, 10, PAL)


def membresia(L):
    # membresía: una tarjeta azul noche con estrella dorada (VIP)
    L.rect(2, 7, 29, 25, NOCHE, r=2)
    L.poli(estrella(9.4, 16, 5), ORO, modo="plano")
    L.rect(17, 12, 26, 14, ORO, modo="plano")
    L.rect(17, 17, 24, 18, PLATA, modo="plano")
    L.rect(17, 21, 21, 22, PLATA, modo="plano")
    L.mapa(["SS", "S."], 4, 9, PAL)


# ------------------------------------------------------------------ 74-84: Parte 9, tanda C (cocina, mochila y los que se usan)
GATO_N = M("#0B1230", "#141E45", "#20305E", "#33497F", brillo="#6E86C0")
HOLO = M("#7A86C8", "#B4A6E6", "#F7B6DA", "#BDF0F7", brillo="#FFFFFF")
JUGO = M("#B8500E", "#E06E1E", "#F38C32", "#FFC070", brillo="#FFE6C8")


def maid_gourmet(L):
    # maid gourmet: un gorro de chef con el moño rosado de las maids y una estrella dorada
    for (cx, cy, r) in ((10, 11, 6), (16, 8.4, 7), (22, 11, 6)):
        L.elipse(cx, cy, r, r, BLANCO)
    L.rect(7, 13, 25, 24, BLANCO, r=1, modo="cilv")
    L.rect(7, 22, 25, 27, CREMA, r=1, modo="cilv")
    L.poli([(16, 24.5), (10.4, 21.4), (10.4, 27.6)], ROSA, modo="plano")
    L.poli([(16, 24.5), (21.6, 21.4), (21.6, 27.6)], ROSA, modo="plano")
    L.elipse(16, 24.5, 1.6, 1.6, ROSA_C, modo="plano")
    L.poli(estrella(26.6, 4.8, 3.6), ORO, modo="plano")
    L.mapa(["ww", "w."], 12, 6, PAL)


def _manopla(L, mat, puno):
    # una manopla de cocina: alta y acolchada, con el pulgar a un lado y el puño de tela
    L.elipse_r(10.4, 16.6, 2.6, 5, -32, mat)
    L.rect(12, 3, 24, 24, mat, r=5)
    for y in (9, 14, 19):
        L.rect(14, y, 22, y, LINEA, modo="plano", borde=False)
    L.rect(11, 23, 25, 30, puno, r=1, modo="cilv")
    L.rect(11, 26, 25, 26, LINEA, modo="plano", borde=False)


def manopla_rapida(L):
    # manopla rápida: una manopla rosada con rayas de velocidad
    _manopla(L, ROSA, CREMA)
    for (y, x0) in ((7, 1), (12, 3), (17, 1)):
        L.rect(x0, y, x0 + 4, y + 1, CELESTE, modo="plano", borde=False)
    L.mapa(["ww", "w."], 14, 5, PAL)


def manopla_ultra(L):
    # manopla ultra rápida: la manopla dorada con un rayo celeste grande
    _manopla(L, ORO, NOCHE)
    L.poli([(21, 2), (13, 15), (17.4, 15), (14, 25), (24, 11), (19.4, 11), (23.6, 2)], CELESTE, modo="plano")
    for (y, x0) in ((7, 1), (12, 3), (17, 1)):
        L.rect(x0, y, x0 + 4, y + 1, CELESTE, modo="plano", borde=False)


def extintor(L):
    # extintor: el cilindro rojo, la válvula plateada, la manguera y la etiqueta blanca
    L.rect(10, 9, 21, 30, ROJO, r=3, modo="cilv")
    L.rect(12, 5, 19, 10, PLATA, r=1, modo="cilv")
    L.rect(13, 2, 24, 4, NOCHE, r=1, modo="plano")
    L.linea([(19, 7), (25, 9), (27, 15), (26, 22)], NOCHE, g=1.6, modo="plano")
    L.rect(11, 15, 20, 22, BLANCO, modo="plano")
    L.poli([(15.5, 16.4), (13.4, 20.6), (17.6, 20.6)], ROJO, modo="plano")
    L.mapa(["w", "w", "w"], 12, 11, PAL)


def gato_michelin(L):
    # gato negro michelin: la cabeza de un gato negro con gorro de chef y estrella dorada
    L.poli([(5, 14), (7, 5), (12.6, 11)], GATO_N, modo="plano")
    L.poli([(27, 14), (25, 5), (19.4, 11)], GATO_N, modo="plano")
    L.elipse(16, 20, 11, 9.4, GATO_N)
    L.elipse(11.6, 19, 2.2, 2.4, IMO, modo="plano"); L.elipse(20.4, 19, 2.2, 2.4, IMO, modo="plano")
    L.rect(11, 18, 12, 21, NOCHE, modo="plano", borde=False); L.rect(20, 18, 21, 21, NOCHE, modo="plano", borde=False)
    L.poli([(16, 23.4), (14.6, 22), (17.4, 22)], ROSA, modo="plano")
    for (cx, cy, r) in ((13, 6.4, 3.6), (16, 4.6, 4), (19, 6.4, 3.6)):
        L.elipse(cx, cy, r, r, BLANCO)
    L.rect(11, 7, 21, 11, BLANCO, r=1, modo="cilv")
    L.poli(estrella(26.8, 25.6, 3.8), ORO, modo="plano")


def bolso_dimension(L):
    # bolso de otra dimensión: un bolso con la boca abierta a un remolino de estrellas
    L.linea([(10, 12), (11, 5), (21, 5), (22, 12)], MADERA, g=1.8, modo="plano")
    L.rect(4, 11, 28, 30, MADERA, r=3, modo="cilv")
    L.elipse(16, 13.6, 10.4, 3.6, NOCHE, modo="plano")
    L.elipse(16, 13.6, 6.4, 2.2, ROSA, modo="plano")
    L.elipse(16, 13.6, 3, 1, CELESTE, modo="plano", borde=False)
    L.poli(estrella(8, 23, 2.4), ORO, modo="plano")
    L.rect(14, 20, 18, 24, ORO, r=1, modo="plano")
    L.mapa(["w", ".", ".", "w"], 25, 2, PAL); L.mapa(["w"], 6, 4, PAL)


def _espejo(L, vidrio, mango):
    L.rect(14, 21, 18, 30, mango, r=1, modo="cilv")
    L.elipse(16, 12, 10, 10.4, PLATA)
    L.elipse(16, 12, 7.6, 8, vidrio)
    L.mapa(["ww.", "w..", "w.."], 11, 7, PAL)


def espejo_mano(L):
    # espejo de mano: un espejo rosado con una flecha dorada hacia la derecha
    _espejo(L, ESPEJO, ROSA)
    L.poli([(21, 25), (26, 25), (26, 22.4), (31, 27), (26, 31.6), (26, 29), (21, 29)], ORO, modo="plano")


def espejo_holo(L):
    # espejo holográfico: el vidrio con brillos de colores y una flecha dorada hacia la izquierda
    _espejo(L, HOLO, CELESTE)
    L.poli([(11, 25), (6, 25), (6, 22.4), (1, 27), (6, 31.6), (6, 29), (11, 29)], ORO, modo="plano")
    L.mapa(["S.", ".P"], 18, 14, PAL)


def maquina_jugo(L):
    # máquina de jugo: una licuadora con el vaso lleno de jugo naranja y una gota
    L.rect(9, 24, 23, 30, PLATA, r=2, modo="cilv")
    L.rect(13, 26, 15, 27, NOCHE, modo="plano", borde=False); L.rect(17, 26, 19, 27, ROSA, modo="plano", borde=False)
    L.poli([(9, 6), (23, 6), (21, 24), (11, 24)], CIELO, modo="plano")
    L.poli([(10, 12), (22, 12), (21, 24), (11, 24)], JUGO, modo="plano")
    L.rect(8, 3, 24, 6, NOCHE, r=1, modo="plano")
    L.elipse_r(27, 12, 2.2, 3, 0, JUGO)
    L.mapa(["w", "w", "w"], 11, 7, PAL)


def libro_magia(L):
    # libro de magia: un libro azul noche con media luna y estrellas doradas, las hojas crema y chispas
    L.rect(6, 6, 25, 29, CREMA, r=1, modo="plano")
    L.rect(5, 4, 24, 27, NOCHE, r=2)
    L.rect(5, 4, 8, 27, NOCHE, modo="plano")
    L.elipse(16, 14, 5, 5, ORO, modo="plano")
    L.elipse(18.4, 12.6, 4, 4.2, NOCHE, modo="plano", borde=False)
    L.poli(estrella(19.4, 20.6, 2.6), ORO, modo="plano")
    L.poli(estrella(27.6, 6, 2.8), ORO, modo="plano")
    L.mapa(["S", "", "S"], 28, 15, PAL)


def moneda_antimateria(L):
    # moneda antimateria: una moneda oscura con un anillo que brilla y su órbita
    L.elipse(16, 16, 12.6, 12.6, CELESTE)
    L.elipse(16, 16, 10, 10, GATO_N)
    L.elipse_r(16, 16, 8, 3, 30, ROSA, modo="plano")
    L.elipse_r(16, 16, 6, 1.4, 30, GATO_N, modo="plano", borde=False)
    L.elipse(16, 16, 2.2, 2.2, BLANCO, modo="plano")
    L.mapa(["ww", "w."], 9, 6, PAL)


# ------------------------------------------------------------------ catálogo
OBJETOS = {
    1: ("Diadema dorada", diadema), 2: ("Taza de Shibu", taza), 3: ("Campana de cocina", campana),
    4: ("Delantal estrella", delantal), 5: ("Abanico de fin de semana", abanico), 6: ("Coletero rosa", coletero),
    7: ("Libreta de pedidos", libreta), 8: ("Cuaderno de retos", cuaderno), 9: ("Agenda de mañana", agenda),
    10: ("Galleta de la fortuna", galleta), 11: ("Comandera nueva", comandera), 12: ("Carta del menú", carta),
    13: ("Batería portátil", bateria), 14: ("Paraguas", paraguas), 15: ("Segunda oportunidad", segunda),
    16: ("Monedero de fichas", monedero), 17: ("Funda con trébol", funda), 18: ("Pase de arcade", pase),
    19: ("Omamori de la suerte", omamori), 20: ("Espejito de bolsillo", espejo), 21: ("Foto de equipo", foto),
    22: ("Cupcake para una amiga", cupcake), 23: ("Control de consola", control), 24: ("Tarjeta de sellos", sellos),
    25: ("Cápsula gachapón", gacha), 26: ("Té de la tarde", te), 27: ("Corona en Tops", corona),
    28: ("Marco dorado", marco), 29: ("Ya no eres novata", nombre), 30: ("Pin de honor", pin_honor),
    31: ("Reloj de la hora feliz", reloj), 32: ("Gato de la suerte", maneki), 33: ("Bolsillo extra", bolsillo),
    34: ("Olfato de chef", olfato), 35: ("Trébol de packs", trebol_packs),
    36: ("Mazo de dangos", mazo_dangos), 37: ("Calculabot", calculabot), 38: ("Cinta de Miso", cinta_miso),
    39: ("Moño de Dango", mono_dango), 40: ("Mando de Imo", mando_imo), 41: ("Sello Hokage", sello_hokage),
    42: ("Bento completo", bento), 43: ("Linterna de la tarde", linterna), 44: ("Tarjeta de cliente", tarjeta_cliente),
    45: ("Par", par), 46: ("Trío", trio), 47: ("Doble par", doble_par), 48: ("Full house", full_house),
    49: ("Cuatro de un tipo", cuatro_tipo), 50: ("Familia", familia), 51: ("Hielera", hielera),
    52: ("Lord valramero", valramero), 53: ("El rey de los juegos", rey_juegos), 54: ("Número 2", numero2),
    55: ("Número 3", numero3), 56: ("El sol", sol), 57: ("La luna", luna), 58: ("Lentes 3D", lentes3d),
    59: ("Despertador", despertador),
    60: ("Reloj de arena", reloj_arena), 61: ("Tarjeta de puntos regular", tarjeta_regular),
    62: ("Tarjeta de puntos dorada", tarjeta_dorada), 63: ("Ensayo y error", ensayo), 64: ("Señorita mochi", mochi),
    65: ("Tarro de galletas", tarro_galletas), 66: ("Neko cola", neko_cola), 67: ("Jarra de propinas", jarra_propinas),
    68: ("Gallina dorada", gallina), 69: ("Guantelete de maid", guantelete), 70: ("Dado de pan", dado_pan),
    71: ("Dado d20", dado_d20), 72: ("Guantes mágicos", guantes_magicos), 73: ("Membresía", membresia),
    74: ("Maid Gourmet", maid_gourmet), 75: ("Manopla rápida", manopla_rapida), 76: ("Manopla ultra rápida", manopla_ultra),
    77: ("Extintor", extintor), 78: ("Gato negro michelin", gato_michelin), 79: ("Bolso de otra dimensión", bolso_dimension),
    80: ("Espejo de mano", espejo_mano), 81: ("Espejo holográfico", espejo_holo), 82: ("Máquina de jugo", maquina_jugo),
    83: ("Libro de magia", libro_magia), 84: ("Moneda antimateria", moneda_antimateria),
}


def imagen(i):
    L = Lienzo(32, 32)
    OBJETOS[i][1](L)
    col, _ = L.pintar()
    im = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    for y in range(32):
        for x in range(32):
            if col[y][x] is not None:
                im.putpixel((x, y), col[y][x] + (255,))
    return im


def _lineas(d, texto, f, ancho):
    """Parte «texto» en renglones que quepan en «ancho» píxeles."""
    renglones, actual = [], ""
    for p in texto.split(" "):
        prueba = (actual + " " + p).strip()
        if actual and d.textlength(prueba, font=f) > ancho:
            renglones.append(actual); actual = p
        else:
            actual = prueba
    return renglones + [actual]


def hoja(ims, carpeta):
    E, COLS = 5, 7
    f = ImageFont.truetype(FUENTE, 13)
    CW, TAM = 32 * E + 44, 32 * E
    medir = ImageDraw.Draw(Image.new("RGB", (1, 1)))
    textos = {i: _lineas(medir, f"{i} · {OBJETOS[i][0]}", f, CW - 10) for i in ims}
    alto_txt = max(len(t) for t in textos.values()) * 16
    CH = TAM + 12 + alto_txt + 14
    filas = (len(ims) + COLS - 1) // COLS
    im = Image.new("RGB", (COLS * CW + 16, filas * CH + 16), (250, 246, 240))
    d = ImageDraw.Draw(im)
    for n, (i, ic) in enumerate(ims.items()):
        x0, y0 = 8 + (n % COLS) * CW, 8 + (n // COLS) * CH
        g = ic.resize((TAM, TAM), Image.NEAREST)
        im.paste(g, (x0 + (CW - TAM) // 2, y0 + 6), g)
        for k, t in enumerate(textos[i]):
            d.text((x0 + CW // 2, y0 + TAM + 12 + k * 16), t, fill=TINTA, font=f, anchor="mt")
    im.save(os.path.join(carpeta, "objetos.png"))


def main():
    dest = os.path.join(RAIZ, "assets", "objetos")
    os.makedirs(dest, exist_ok=True)
    ims = {i: imagen(i) for i in OBJETOS}
    for i, im in ims.items():
        im.save(os.path.join(dest, f"obj-{i}.png"), optimize=True)
    # el vale de refresco de la Neko cola (Parte 9, tanda B) va con las cartas de la mochila
    L = Lienzo(32, 32); vale_refresco(L); col, _ = L.pintar()
    vale = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    for y in range(32):
        for x in range(32):
            if col[y][x] is not None:
                vale.putpixel((x, y), col[y][x] + (255,))
    vale.save(os.path.join(RAIZ, "assets", "drops", "vale-refresco.png"), optimize=True)
    if len(sys.argv) > 1:
        os.makedirs(sys.argv[1], exist_ok=True)
        solo = [int(x) for x in sys.argv[2].split(",")] if len(sys.argv) > 2 else None
        hoja({i: im for i, im in ims.items() if not solo or i in solo}, sys.argv[1])
    print(len(ims), "objetos")


if __name__ == "__main__":
    main()
