#!/usr/bin/env python3
# Parte 6 (Edgar 13/12, lista aprobada: «Sí, todas así»): los platos del menú de Ichiraku en pixel art de 48 × 48, con el mismo
# motor, la misma luz y los mismos materiales que los platos del libro (scripts/platos-pixel.py). Solo la comida: nada de
# personajes. Sale en assets/drops/plato-<id>.png y plato-<id>-dorado.png.
# Uso: python3 scripts/platos-menu-pixel.py [hoja.png para la vista previa]
import importlib.util, math, os, sys
from PIL import Image

SCR = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.join(SCR, "..")
sys.path.insert(0, SCR)
from pixel import Lienzo, M  # noqa: E402


def _cargar(nombre, archivo):
    spec = importlib.util.spec_from_file_location(nombre, os.path.join(SCR, archivo))
    m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
    return m


PP = _cargar("pp", "platos-pixel.py")
DP = _cargar("dp", "drops-pixel.py")
N = 48
PORCELANA, LACA, FIDEO, CHASHU, CLARA, YEMA, NORI = PP.PORCELANA, PP.LACA, PP.FIDEO, PP.CHASHU, PP.CLARA, PP.YEMA, PP.NORI
PALILLO, VIDRIO, HIELO, PITILLO, INDIGO, MADERA, ARROZ = PP.PALILLO, PP.VIDRIO, PP.HIELO, PP.PITILLO, PP.INDIGO, PP.MADERA, PP.ARROZ
POLLO_FRITO, COL, ZANAHORIA, GYOZA, DORADO_FRITO, CAMARON = PP.POLLO_FRITO, PP.COL, PP.ZANAHORIA, PP.GYOZA, PP.DORADO_FRITO, PP.CAMARON
LIMON, MOCHI, FRESA, ANKO, TOCINO, MAIZ, MASA = PP.LIMON, PP.MOCHI, PP.FRESA, PP.ANKO, PP.TOCINO, PP.MAIZ, PP.MASA
PAL = dict(PP.PAL)

# Caldos y tazones nuevos
C_SOYA = PP.CALDO_SOYA
C_TONKOTSU = M("#C8B49A", "#E2D2BC", "#F4EADC", "#FFFAF0", modo="liso")
C_MISO = M("#A8641E", "#CC8A34", "#E8AE58", "#F6CE86", modo="liso")
C_PICANTE = M("#8E1A0E", "#B8301A", "#DE5230", "#F48A5A", modo="liso")
C_CLARO = M("#B8821E", "#D8A23A", "#F0C460", "#FFE29A", modo="liso")
C_MAR = M("#B8662E", "#D8864A", "#F0A86A", "#FFCC98", modo="liso")
KURO = M("#16141C", "#24222E", "#363446", "#4E4C62", brillo="#8A88A0")
TEAL = M("#0E4A5A", "#16687A", "#24889A", "#48AABA", brillo="#A0E0EA")
NARANJA = M("#A8400E", "#D2601E", "#F28A3A", "#FFB878", brillo="#FFE0C0")
POLLO = M("#B8865A", "#D6A676", "#ECC69A", "#FAE2C4")
TEMPURA = M("#A8661A", "#D28E2E", "#F2B850", "#FFDA8A", brillo="#FFF0C8")


def mp(L, filas, x, y, pal):
    L.mapa(filas, int(round(x)), int(round(y)), pal)


# ------------------------------------------------------------------ el tazón de ramen y lo que va encima
def vapor(L, xs=(14, 21, 28)):
    for i, x in enumerate(xs):
        mp(L, [".w", "w.", ".w", "w.", ".w", "w."] if i % 2 else ["w.", ".w", "w.", ".w", "w.", ".w"], x, 1 + (i % 2), PAL)


def tazon(L, borde, caldo, fideos=True):
    L.elipse(24, 29, 22.6, 15, borde)                   # el cuerpo del tazón
    L.rect(16, 42, 32, 45, borde, r=1)                   # el pie
    L.elipse(24, 24.6, 22.6, 10, PORCELANA)             # el borde de adentro
    L.elipse(24, 25.2, 19.8, 8, caldo)                  # el caldo
    if fideos:
        ondas = []
        for x in range(8, 24):
            for k in (0, 3):
                y = 27 + k + (1 if (x // 2) % 2 else 0)
                ondas.append((x, y))
        L.pix(ondas, FIDEO, borde=False)


def palillos(L):
    L.linea([(37, 30), (47, 13)], PALILLO, g=1.4)
    L.linea([(40, 31), (47.6, 17)], PALILLO, g=1.4)


def t_chashu(L, x, y):
    L.elipse(x, y, 6.6, 3.7, CHASHU)
    mp(L, ["..bbbbbb..", ".bBBBBBBb.", "..bbbbbb.."], x - 5, y - 1, PAL)


def t_huevo(L, x, y):
    L.elipse(x, y, 5.2, 3.5, CLARA)
    L.elipse(x, y + .2, 2.9, 2.1, YEMA)


def t_naruto(L, x, y):
    L.elipse(x, y, 4.0, 2.7, CLARA)
    mp(L, [".nn.", "n..n", ".nnn"], x - 2, y - 1, PAL)


def t_nori(L, x, y0=11, y1=22):
    L.rect(x, y0, x + 5, y1, NORI)


def t_pollo(L, x, y):
    # tajadas de pollo a la plancha, con las rayas de la parrilla
    for k in range(3):
        L.elipse(x + k * 3.8, y - k * .7, 3.2, 2.7, POLLO)
    mp(L, ["k...k...k", ".k...k...", "..k...k.."], x - 2, y - 2, {"k": "#8E5A32"})


def t_frito(L, x, y):
    L.elipse(x, y, 5.0, 3.8, POLLO_FRITO)
    L.elipse(x + 6.2, y + 1.2, 4.2, 3.3, POLLO_FRITO)
    mp(L, ["y.y", ".y."], x - 1, y - 1, {"y": "#FFE0A0"})


def t_camaron(L, x, y):
    L.elipse_r(x, y, 4.6, 2.2, -20, CAMARON)
    L.elipse(x + 4.4, y - 2, 1.8, 1.6, CAMARON)
    mp(L, ["w.w.w"], x - 3, y, {"w": "#FFD0B8"})


def t_tempura(L, x, y, ang=-35):
    L.elipse_r(x, y, 7.6, 3.0, ang, TEMPURA)
    a = math.radians(ang)
    L.elipse_r(x - 7.8 * math.cos(a), y - 7.8 * math.sin(a), 2.0, 1.6, ang, CAMARON)
    mp(L, ["y.y.", ".y.y"], x - 2, y - 1, {"y": "#FFF0C8"})


def t_maiz(L, x, y):
    L.elipse(x + 3, y, 5.4, 3.2, MAIZ)
    mp(L, ["y.y.y.y", ".y.y.y.", "y.y.y.y"], x, y - 1, {"y": "#FFF0A0"})


def t_cebollin(L, x, y, n=3):
    filas = ["v.v.V", ".V.v.", "v...v", ".v.V."]
    mp(L, filas[:n + 1], x, y, PAL)


def t_verduras(L, x, y):
    # una hoja de bok choy con su tallo blanco y unos bastones de zanahoria
    L.elipse_r(x, y, 4.6, 2.6, -15, COL)
    L.linea([(x - 3.5, y + 1.2), (x + 3, y - .6)], M("#C8D8B0", "#E2ECCC", "#F2F8E6", "#FFFFFF", modo="liso"), g=1.2, borde=False)
    L.linea([(x + 4.5, y + 1.5), (x + 8.5, y - .5)], ZANAHORIA, g=1.6)


def t_tocineta(L, x, y):
    for k in range(2):
        pts = [(x + i, y + k * 3 + (1 if (i // 2) % 2 else 0)) for i in range(10)]
        L.pix(pts, TOCINO)
        L.pix([(px, py + 1) for (px, py) in pts], M("#E8D0C0", "#F4E2D6", "#FFF0E8", "#FFFFFF", modo="plano"), borde=False)


def t_chile(L, puntos):
    mp(L, puntos, 9, 20, {"r": "#E8301E", "o": "#FF6A2E"})


def ramen(L, borde, caldo, tops, sin_palillos=False):
    vapor(L)
    tazon(L, borde, caldo)
    for f, *a in tops:
        f(L, *a)
    if not sin_palillos:
        palillos(L)


def ramen_hokage(L):
    # el grande: cerdo, pollo, camarón y naruto
    ramen(L, LACA, C_SOYA, [(t_nori, 35, 10, 21), (t_chashu, 30, 21.4), (t_chashu, 35, 25.8), (t_pollo, 12, 21.5),
                           (t_camaron, 21, 20), (t_naruto, 23, 26.5), (t_cebollin, 16, 26, 2)])


def ramen_tonkotsu(L):
    ramen(L, KURO, C_TONKOTSU, [(t_nori, 34, 10, 21), (t_chashu, 28, 21.4), (t_chashu, 33, 25.8), (t_naruto, 19, 21),
                               (t_cebollin, 13, 23, 2)])


def ramen_kakashi(L):
    ramen(L, INDIGO, C_CLARO, [(t_nori, 34, 10, 21), (t_pollo, 25, 21.5), (t_huevo, 15, 21.4), (t_huevo, 32, 26)])


def ramen_kisame(L):
    ramen(L, TEAL, C_MAR, [(t_tempura, 29, 20, -30), (t_tempura, 34, 25.5, -18), (t_huevo, 15, 21.4), (t_cebollin, 20, 26, 2)])


def ramen_chilly(L):
    ramen(L, KURO, C_PICANTE, [(t_pollo, 25, 21.5), (t_verduras, 15, 21.4), (t_verduras, 33, 26),
                              (t_chile, ["r....o....r....o", "...r....o....r..", ".o....r....o...."])])


def ramen_teuchi(L):
    ramen(L, LACA, C_MISO, [(t_tocineta, 26, 19), (t_verduras, 14, 21.4), (t_naruto, 33, 26.4), (t_cebollin, 19, 26, 2)])


def ramen_sanji(L):
    ramen(L, NARANJA, C_SOYA, [(t_frito, 24, 21.5), (t_verduras, 14, 21.6), (t_verduras, 34, 26.2), (t_cebollin, 18, 26, 1)])


def ramen_luffy(L):
    ramen(L, LACA, C_MISO, [(t_chashu, 29, 21.4), (t_huevo, 15, 21.4), (t_maiz, 30, 25.4), (t_cebollin, 20, 25, 2)])


def ramen_rengoku(L):
    # el sencillo: pollo y mucho cebollín
    ramen(L, NARANJA, C_CLARO, [(t_pollo, 23, 21.5), (t_cebollin, 11, 20, 3), (t_cebollin, 30, 24, 3), (t_cebollin, 18, 25, 2)])


PLATOS = {"ramen-hokage": ramen_hokage, "ramen-tonkotsu": ramen_tonkotsu, "ramen-kakashi": ramen_kakashi,
          "ramen-kisame": ramen_kisame, "ramen-chilly": ramen_chilly, "ramen-teuchi": ramen_teuchi,
          "ramen-sanji": ramen_sanji, "ramen-luffy": ramen_luffy, "ramen-rengoku": ramen_rengoku}


# ------------------------------------------------------------------ materiales de los demás platos
AGRIDULCE = M("#8E260C", "#BE4218", "#E86A2C", "#FFA060", modo="liso", brillo="#FFD8B0")
PICANTE = M("#6A0A0A", "#9A1A12", "#C83020", "#EE5E3E", modo="liso", brillo="#FFB098")
QUESO_DERRETIDO = M("#C8901A", "#E8B436", "#FFD866", "#FFF0B0", modo="liso")
SALSA_CREMA = M("#C8A660", "#E2C482", "#F4DEA6", "#FFF2D0", modo="liso")
SALSA_ROJA = M("#7A120E", "#A8221A", "#D23E2A", "#F06A4A", modo="liso")
TTEOK = M("#C8C0B0", "#E4DCCC", "#F6F0E4", "#FFFFFF", modo="cilh")
PLATANO_F = M("#B8780E", "#E0A41E", "#F8CA3E", "#FFE688", modo="liso")
CREMA = M("#D6D0C4", "#ECE8E0", "#FAF8F4", "#FFFFFF", modo="liso")
BIZCOCHO = M("#C8A060", "#E4C084", "#F6DCA8", "#FFF0D0", modo="liso")
CACAO = M("#3A1E0E", "#52301A", "#6E4426", "#8E5E3A", modo="liso")
CAFE_L = M("#4A2814", "#6A3E22", "#8E5A34", "#B47E52", modo="liso")
PAN = M("#D8C8A8", "#EEE2C8", "#FAF4E6", "#FFFFFF", modo="liso")
KIWI = M("#3E7A1A", "#5EA22A", "#86C844", "#B8E67A", modo="liso")
MANGO = M("#C86A0E", "#EE8E1E", "#FFB040", "#FFD480", modo="liso")
TORTITA = M("#7A3A10", "#A85A20", "#D08238", "#EEAA5E", brillo="#FFE0B0")
JAPON = M("#D8B470", "#EED092", "#FAE6B8", "#FFF6DC", modo="cilv")
JAPON_TAPA = M("#8E4A12", "#B86A22", "#DC9240", "#F2B864", modo="liso")
MOCHI_R = M("#C85A8E", "#E888B2", "#FFB4D0", "#FFDCEA")
MOCHI_V = M("#4A8A3A", "#6AAE52", "#94D07A", "#C4ECA8")
ROSADA = M("#C83A6E", "#E8608E", "#FF90B2", "#FFC4D6", modo="cilv")
NARANJADA = M("#C8620E", "#EE861E", "#FFAA3E", "#FFD07E", modo="cilv")
TE_AMBAR = M("#8E4A12", "#B46A22", "#D68E3E", "#EEB468", modo="cilv")
TE_LECHE = M("#A47A52", "#C49A72", "#DEBC96", "#F2DABE", modo="cilv")
TE_VERDE = M("#5A7A1E", "#7A9A2E", "#9CBC48", "#C2DC78", modo="liso")
JAMAICA_J = M("#6A0A2A", "#940E3A", "#BE1E52", "#E04A78", modo="cilv")
PERLA = M("#100810", "#26182A", "#44304A", "#6E567A", brillo="#FFFFFF")
TAZA = M("#16687A", "#24889A", "#3AA8BA", "#7ACCD8", modo="cilv", brillo="#D0F4F8")
SALCHICHA = M("#8E2A1A", "#B8442A", "#DC6A46", "#F4966E")
PALITO = M("#B8945A", "#D8B47A", "#ECD09A", "#F8E8C0", modo="cilh")
SESAMO = {"s": "#FFF6E0"}


def plato(L, cy=32, rx=22.6, ry=11):
    L.elipse(24, cy, rx, ry, PORCELANA)


def pollo_pila(L, glaseado=None):
    for (cx, cy, r) in ((17, 29, 6.0), (29, 28, 6.4), (23, 22.5, 5.6), (34, 33, 5.2), (13, 35, 5.0), (24, 34.5, 5.6)):
        L.elipse(cx, cy, r, r * .78, POLLO_FRITO)
        if glaseado:
            L.elipse(cx - 1, cy - 1.3, r * .56, r * .34, glaseado, borde=False)
            mp(L, ["g"], cx + r * .45, cy + r * .2, {"g": glaseado.rampa[2]})
        else:
            mp(L, ["o.o", ".o."], cx - 1, cy - 1, {"o": "#FFD890"})


# ------------------------------------------------------------------ entradas
def pollo_saiyan(L):
    # pollo frito bañado en salsa agridulce, con ajonjolí y cebollín
    plato(L)
    pollo_pila(L, AGRIDULCE)
    mp(L, ["s...s....s", "..s....s...", "s....s...s.", "...s....s.."], 12, 21, SESAMO)
    mp(L, ["v..V....v", "....v.V..."], 15, 30, PAL)


def pollo_kobayashi(L):
    # pollo frito dorado con sus gajos de limón
    plato(L)
    pollo_pila(L)
    for (cx, cy, a) in ((39, 26, -30), (8, 28, 25)):
        L.elipse_r(cx, cy, 4.6, 2.8, a, LIMON)
    mp(L, ["w.w", ".w."], 38, 25, {"w": "#FFFCE0"})
    mp(L, ["w.w", ".w."], 7, 27, {"w": "#FFFCE0"})


def pollo_kyojuro(L):
    # pollo frito con salsa picante y rodajas de ají
    plato(L)
    pollo_pila(L, PICANTE)
    for (x, y) in ((12, 24), (31, 21), (37, 30), (19, 34), (27, 30)):
        mp(L, [".r.", "r.r", ".r."], x, y, {"r": "#FF5A2E"})
    mp(L, ["s....s..s", "...s......"], 15, 26, SESAMO)


def imo_mochi(L):
    # bolitas doradas de papa con queso, una abierta con el queso que se estira
    plato(L)
    for (cx, cy) in ((14, 26), (25, 23), (35, 27), (19, 33.5)):
        L.elipse(cx, cy, 5.6, 5.0, TEMPURA)
        mp(L, ["y.y.", ".y.y"], cx - 2, cy - 2, {"y": "#FFF0C8"})
    L.elipse(32, 34, 5.4, 4.6, TEMPURA)
    L.elipse(32, 34, 3.2, 2.6, QUESO_DERRETIDO)
    L.linea([(28, 33), (24, 36.5), (21, 36)], QUESO_DERRETIDO, g=1.6, borde=False)
    mp(L, ["y", "y"], 33, 32, {"y": "#FFF6D0"})


def asuka_corn_dog(L):
    # el corn dog de papa en su palito, con kétchup y mostaza
    plato(L, cy=36, ry=9)
    L.linea([(9, 44), (17, 34)], PALITO, g=2.2)
    L.elipse_r(27, 23, 15, 6.2, -38, TEMPURA)
    cubos = [(x, y) for y in range(10, 36) for x in range(14, 42) if (x * 7 + y * 5) % 11 == 0]
    L.pix([(x, y) for (x, y) in cubos if L.op[y][x] >= 0], M("#F6CC70", "#FFE09A", "#FFEEC4", "#FFF8E6", modo="plano"), borde=False)
    zig = [(17 + i * 1.9, 30 - i * 1.6 + (1.6 if i % 2 else -0.4)) for i in range(11)]
    L.linea(zig, SALSA_ROJA, g=1.3, borde=False)
    zig2 = [(19 + i * 1.9, 32 - i * 1.6 + (-0.6 if i % 2 else 1.2)) for i in range(10)]
    L.linea(zig2, M("#C89A00", "#E8BE10", "#FFDA3A", "#FFEC8A", modo="liso"), g=1.1, borde=False)


# ------------------------------------------------------------------ especiales
def amaterasu(L):
    # fideos con pollo, huevo y tocineta, con el queso derretido por encima y que chorrea por el borde
    vapor(L, (15, 23, 31))
    tazon(L, KURO, SALSA_CREMA)
    t_pollo(L, 26, 21.5)
    t_huevo(L, 15, 21.4)
    t_tocineta(L, 28, 25)
    L.elipse(19, 26.5, 6.6, 2.6, QUESO_DERRETIDO, borde=False)
    mp(L, ["y.....y......y", "y.....y......y", "......y......."], 9, 32, {"y": "#FFD866"})


def kyubi(L):
    # donburi: arroz con pollo, dos gyozas, maíz y cebollín
    L.elipse(24, 30, 20, 14, INDIGO)
    L.rect(16, 42, 32, 45, INDIGO, r=1)
    L.elipse(24, 22, 20, 8.6, PORCELANA)
    L.elipse(24, 22.6, 17.6, 7.2, ARROZ)
    mp(L, ["q.q.q.q.q.q.q", ".q.q.q.q.q.q."], 12, 25, {"q": "#FFFFFF"})
    for (cx, cy, a) in ((15, 20, -10), (23, 18.5, 8)):
        L.elipse_r(cx, cy, 5.2, 3.2, a, GYOZA)
        mp(L, ["k.k.k"], cx - 2, cy - 2, {"k": "#B89A6A"})
    t_pollo(L, 27, 23.5)
    t_maiz(L, 31, 18.5)
    t_cebollin(L, 12, 24, 2)


def tteokbokki(L):
    # los tteok en salsa roja, con tocineta y queso derretido
    L.elipse(24, 31, 22.6, 12, KURO)                    # la sartén
    L.linea([(44, 25), (47.5, 21)], KURO, g=3)
    L.elipse(24, 29, 19.6, 9.4, SALSA_ROJA)
    for (cx, cy, a) in ((15, 26, 20), (27, 24, -15), (34, 30, 30), (20, 32, -25), (11, 31, 60)):
        L.elipse_r(cx, cy, 5.4, 1.9, a, TTEOK)
    t_tocineta(L, 22, 27)
    L.linea([(14, 24), (19, 29), (26, 27), (31, 33)], QUESO_DERRETIDO, g=1.6, borde=False)
    mp(L, ["s....s....s", "...s....s.."], 13, 22, SESAMO)


# ------------------------------------------------------------------ sushi
def tabla(L):
    L.rect(2, 26, 45, 38, MADERA, r=2)
    L.rect(6, 38, 10, 41, MADERA); L.rect(37, 38, 41, 41, MADERA)


def gompachiroll(L):
    # maki con verduras, queso y huevo
    tabla(L)
    for k, cx in enumerate((8.5, 17, 25.5, 34, 42.5)):
        cy = 25 - (1 if k % 2 else 0)
        L.elipse(cx, cy, 4.6, 4.2, NORI)
        L.elipse(cx, cy - .2, 3.4, 3.1, ARROZ)
        mp(L, ["vy", "qv"], cx - 1, cy - 1, {"v": "#4AB43A", "y": "#FFD45A", "q": "#FFF6D8"})
    L.rect(12, 33, 20, 36, M("#3E7A2E", "#5EA244", "#86C866", "#B6E496", modo="liso"))


def all_blue_roll(L):
    # uramaki: el arroz por fuera, tocineta encima y plátano con queso adentro
    tabla(L)
    for k, cx in enumerate((8.5, 17, 25.5, 34, 42.5)):
        cy = 25 - (1 if k % 2 else 0)
        L.elipse(cx, cy, 4.6, 4.2, ARROZ)
        L.elipse(cx, cy - .2, 2.6, 2.4, NORI)
        mp(L, ["yq", "yy"], cx - 1, cy - 1, {"y": "#F8CA3E", "q": "#FFF6D8"})
        L.rect(int(cx) - 3, int(cy) - 6, int(cx) + 3, int(cy) - 4, TOCINO)
    L.linea([(5, 33), (13, 31), (21, 33), (29, 31), (37, 33), (43, 31)], M("#C86A20", "#E88A30", "#FFAA4A", "#FFCC88", modo="liso"), g=1.2, borde=False)


def roll_agatsuma(L):
    # roll frito en tempura con plátano, tocineta y queso, y la salsa en zigzag
    tabla(L)
    for k, cx in enumerate((8.5, 17, 25.5, 34, 42.5)):
        cy = 25 - (1 if k % 2 else 0)
        L.elipse(cx, cy, 4.6, 4.2, TEMPURA)
        L.elipse(cx, cy - .2, 3.0, 2.8, ARROZ)
        mp(L, ["yp", "qy"], cx - 1, cy - 1, {"y": "#F8CA3E", "p": "#E8806A", "q": "#FFF6D8"})
    zig = [(5 + i * 3.8, 19 if i % 2 else 22) for i in range(11)]
    L.linea(zig, M("#C89A00", "#E8BE10", "#FFDA3A", "#FFEC8A", modo="liso"), g=1.2, borde=False)
    L.rect(14, 33, 22, 36, M("#C8501A", "#E8702E", "#FF9A54", "#FFC08A", modo="liso"))


# ------------------------------------------------------------------ postres
def tokyo_tiramisu(L):
    # en su vaso: bizcocho mojado en café, crema, cacao por encima y un grano de café
    L.elipse(24, 43, 15, 3, PORCELANA)
    L.rect(12, 12, 36, 42, VIDRIO, r=3)
    L.rect(14, 33, 34, 40, CAFE_L)
    L.rect(14, 27, 34, 32, CREMA)
    L.rect(14, 21, 34, 26, BIZCOCHO)
    L.rect(14, 15, 34, 20, CREMA)
    L.elipse(24, 15, 10, 2.2, CACAO)
    L.elipse_r(28, 11, 2.6, 1.8, -20, M("#2E180A", "#4E2C14", "#74441E", "#9C6436"))
    mp(L, ["c.c.c.c.c", ".c.c.c.c."], 15, 16, {"c": "#52301A"})
    L.linea([(36, 4), (31, 14)], M("#9AA6C2", "#C8D0E2", "#EEF2F8", "#FFFFFF", modo="cilh"), g=1.6)


def fruit_sandu(L):
    # el sándwich de frutas cortado: pan blanco, crema, fresas, kiwi y mango
    plato(L, cy=37, ry=8)
    for (x0, ancho) in ((3, 21), (24, 21)):
        L.poli([(x0, 36), (x0 + ancho, 36), (x0 + ancho / 2, 18)], PAN, centro=(x0 + ancho / 2, 30), radios=(11, 9))
        L.poli([(x0 + 2.6, 34.4), (x0 + ancho - 2.6, 34.4), (x0 + ancho / 2, 21.6)], CREMA, borde=False)
        cx = x0 + ancho / 2
        L.elipse(cx, 30.6, 3.0, 2.6, FRESA)
        L.elipse(cx - 5, 32.6, 2.2, 1.8, KIWI)
        L.elipse(cx + 5, 32.6, 2.2, 1.8, MANGO)
        L.elipse(cx, 25.6, 1.7, 1.5, FRESA)
        mp(L, ["y.y"], cx - 1, 30, {"y": "#FFE6A0"})


def dorayaki(L):
    # dos tortitas con anko en el medio: una entera y una cortada
    plato(L, cy=36, ry=9)
    L.elipse(17, 30, 12, 4.2, TORTITA)
    L.elipse(17, 27.4, 12, 1.8, ANKO)
    L.elipse(17, 25, 12, 4.2, TORTITA)
    mp(L, ["w.w.w"], 12, 23, {"w": "#FFE0B0"})
    L.elipse(33, 25, 9, 7.6, TORTITA)
    L.elipse(33, 25, 5.6, 4.6, ANKO)
    mp(L, ["k..", ".k.", "..k"], 32, 24, {"k": "#2E0E10"})


def japan_cake(L):
    # el pastel japonés esponjoso y alto, dorado arriba, con azúcar glas
    plato(L, cy=38, ry=7)
    L.rect(10, 18, 38, 36, JAPON)
    L.elipse(24, 36, 14, 3.2, JAPON)
    L.elipse(24, 18, 14, 4, JAPON_TAPA)
    mp(L, ["w...w....w", "...w...w...", "w.....w...w"], 14, 16, {"w": "#FFFFFF"})
    mp(L, ["s", "s", ".", "s", "s"], 9, 22, {"s": "#FFFFFF"})
    mp(L, ["s", ".", "s", "s"], 39, 23, {"s": "#FFFFFF"})


def mochi(L):
    # tres mochis (rosado, blanco y verde) y uno abierto con el relleno dulce
    plato(L, cy=37, ry=8)
    L.elipse(13, 29, 8, 7.2, MOCHI_R)
    L.elipse(24, 24, 8, 7.2, MOCHI)
    L.elipse(35, 29, 8, 7.2, MOCHI_V)
    L.elipse(24, 34, 7, 5, MOCHI)
    L.elipse(24, 34, 4.4, 3.2, ANKO)
    mp(L, ["w.", ".w"], 10, 26, {"w": "#FFFFFF"})
    mp(L, ["w.", ".w"], 21, 21, {"w": "#FFFFFF"})


# ------------------------------------------------------------------ bebidas
def vaso(L, bebida, x0=13, x1=34, y0=10, y1=44, nivel=16):
    L.rect(x0, y0, x1, y1, VIDRIO, r=2)
    L.rect(x0 + 2, nivel, x1 - 2, y1 - 2, bebida)
    mp(L, ["w"] * 10, x0 + 2, y0 + 3, {"w": "#FFFFFF"})


def hielos(L, lugares):
    for (x, y) in lugares:
        L.rect(x, y, x + 5, y + 4, HIELO, r=1)


def limonada_rosa(L):
    vaso(L, ROSADA)
    hielos(L, ((17, 18), (25, 22), (19, 30)))
    L.elipse(33, 11, 6, 6, LIMON)                         # la rodaja de limón en el borde
    L.elipse(33, 11, 4.2, 4.2, M("#E8D84A", "#F4E87A", "#FFF8B0", "#FFFCE0", modo="liso"), borde=False)
    mp(L, ["k.k", ".k.", "k.k"], 32, 10, {"k": "#D8C810"})
    L.linea([(21, 2), (23, 30)], M("#C83A6E", "#E8608E", "#FFFFFF", "#FFFFFF", modo="cilh"), g=2)


def jugo_natural(L):
    vaso(L, NARANJADA)
    hielos(L, ((17, 19), (26, 26)))
    L.elipse(13, 13, 6, 6, M("#C8620E", "#EE861E", "#FFAA3E", "#FFD07E"))   # la rodaja de naranja
    L.elipse(13, 13, 4.2, 4.2, M("#E89A2E", "#F6B44A", "#FFCC70", "#FFE2A8", modo="liso"), borde=False)
    mp(L, ["k.k", ".k.", "k.k"], 12, 12, {"k": "#E07A10"})
    L.linea([(28, 2), (25, 30)], PITILLO, g=2)


def taza_boba(L, bebida, tapa=True):
    L.poli([(12, 12), (36, 12), (33, 44), (15, 44)], VIDRIO, centro=(24, 28), radios=(12, 16))
    L.poli([(14, 16), (34, 16), (31.6, 42), (16.4, 42)], bebida, borde=False)
    for (cx, cy) in ((19, 39), (23, 40), (27, 39), (30, 37.5), (17, 36), (21, 36.5), (25, 36), (29, 34)):
        L.elipse(cx, cy, 1.9, 1.9, PERLA)
    if tapa:
        L.elipse(24, 12, 12.6, 3, M("#C8D0E2", "#E2E8F2", "#F4F7FB", "#FFFFFF", modo="plano"))
        mp(L, ["p.p.p.p.p.p", ".p.p.p.p.p."], 18, 11, {"p": "#F48FB8"})
    L.linea([(26, 1), (24, 38)], M("#1E5A8A", "#2A7AB8", "#4A9ADA", "#7ABAEE", modo="cilh"), g=3.2)


def bubble_tea(L):
    taza_boba(L, TE_AMBAR)


def milk_tea(L):
    taza_boba(L, TE_LECHE, tapa=False)
    L.elipse(24, 16, 10.4, 2.6, CREMA)                    # la espuma de leche arriba


def te_verde(L):
    # una taza de té verde con su vapor y una hoja de té
    for i, x in enumerate((18, 25, 32)):
        mp(L, [".w", "w.", ".w", "w.", ".w"] if i % 2 else ["w.", ".w", "w.", ".w", "w."], x, 4 + (i % 2), PAL)
    L.elipse(24, 40, 16, 4, PORCELANA)                    # el platito
    L.rect(11, 18, 37, 38, TAZA, r=4)
    L.elipse(24, 18.5, 13, 3.4, PORCELANA)
    L.elipse(24, 19, 11, 2.4, TE_VERDE)
    L.elipse_r(38, 34, 4, 2, -30, M("#1D5E36", "#2E8A4E", "#47B05F", "#86D477"))
    mp(L, ["w", "w", "w", "w", "w"], 14, 23, {"w": "#D0F4F8"})


def jugo_sakura(L):
    # jugo de jamaica con una flor de cerezo
    vaso(L, JAMAICA_J, x0=12, x1=35)
    hielos(L, ((16, 19), (25, 24), (18, 31)))
    for k in range(5):
        a = math.radians(-90 + 72 * k)
        L.elipse(33 + 3.4 * math.cos(a), 10 + 3.4 * math.sin(a), 2.6, 2.6, M("#E888B2", "#FFB4D0", "#FFD6E6", "#FFFFFF"))
    L.elipse(33, 10, 1.4, 1.4, M("#E8A800", "#FFC828", "#FFE066", "#FFF2A6"))
    L.linea([(20, 2), (22, 30)], M("#940E3A", "#BE1E52", "#FFFFFF", "#FFFFFF", modo="cilh"), g=2)


PLATOS.update({"pollo-saiyan": pollo_saiyan, "pollo-kobayashi": pollo_kobayashi, "pollo-kyojuro": pollo_kyojuro,
               "imo-mochi": imo_mochi, "asuka-corn-dog": asuka_corn_dog, "amaterasu": amaterasu, "kyubi": kyubi,
               "tteokbokki": tteokbokki, "gompachiroll": gompachiroll, "all-blue-roll": all_blue_roll,
               "roll-agatsuma": roll_agatsuma, "tokyo-tiramisu": tokyo_tiramisu, "fruit-sandu": fruit_sandu,
               "dorayaki": dorayaki, "japan-cake": japan_cake, "mochi": mochi, "limonada-rosa": limonada_rosa,
               "jugo-natural": jugo_natural, "bubble-tea": bubble_tea, "milk-tea": milk_tea, "te-verde": te_verde,
               "jugo-sakura": jugo_sakura})


def imagen(fn):
    L = Lienzo(N, N); fn(L)
    col, tipo = L.pintar()
    im = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    for y in range(N):
        for x in range(N):
            if col[y][x] is not None:
                im.putpixel((x, y), col[y][x] + (255,))
    return im, tipo


def main():
    out = os.path.join(RAIZ, "assets", "drops"); os.makedirs(out, exist_ok=True)
    hechos = []
    for k, fn in PLATOS.items():
        im, tipo = imagen(fn)
        im.save(os.path.join(out, f"plato-{k}.png"), optimize=True)
        DP.dorado(im, tipo).save(os.path.join(out, f"plato-{k}-dorado.png"), optimize=True)
        hechos.append((k, im))
    if len(sys.argv) > 1:
        from PIL import ImageDraw, ImageFont
        E, C = 5, 5
        f = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 16)
        filas = (len(hechos) + C - 1) // C
        W, H = N * E + 20, N * E + 40
        hoja = Image.new("RGB", (C * W + 20, filas * H + 20), (250, 246, 240))
        d = ImageDraw.Draw(hoja)
        for i, (k, im) in enumerate(hechos):
            x0, y0 = 20 + (i % C) * W, 20 + (i // C) * H
            g = im.resize((N * E, N * E), Image.NEAREST)
            hoja.paste(g, (x0, y0), g)
            d.text((x0 + N * E // 2, y0 + N * E + 10), k, fill=(27, 45, 107), font=f, anchor="mt")
        hoja.save(sys.argv[1])
    print(len(hechos), "platos")


if __name__ == "__main__":
    main()
