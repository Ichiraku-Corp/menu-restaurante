#!/usr/bin/env python3
# Los platos del Libro de recetas en pixel art, de 48 × 48 (Edgar, 9/12: «los platos del juego son de comida japonesa…
# lo del juego serían un pixel art de las gyozas»): comida japonesa, no un calco de los platos del local. Mismo motor y
# misma luz que los ingredientes (scripts/pixel.py). Sale en assets/drops/plato-<id>.png y plato-<id>-dorado.png (el plato
# hecho con un ingrediente dorado).
# Uso: python3 scripts/platos-pixel.py [carpeta para la vista previa]
import math, os, sys
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pixel import Lienzo, M, hx  # noqa: E402

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
N = 48

PORCELANA = M("#9AA6C2", "#C8D0E2", "#EEF2F8", "#FFFFFF", brillo="#FFFFFF")
LACA = M("#4A0E14", "#7A1A22", "#A82A30", "#D2504A", brillo="#FF9A8A")
CALDO_SOYA = M("#6A3412", "#8E4A1C", "#B4692E", "#D89048", modo="liso")
FIDEO = M("#C9962E", "#E8BE50", "#FFE08A", "#FFF3C4", modo="liso")
CHASHU = M("#7A3A22", "#A45A3A", "#C98060", "#EBB090")
CLARA = M("#C9C9D6", "#E6E9F0", "#F8F9FC", "#FFFFFF")
YEMA = M("#C2600E", "#E8841E", "#FFA83A", "#FFD27A", brillo="#FFF0C0")
NORI = M("#0E1E16", "#1A3226", "#284A38", "#3A6450", modo="plano")
VERDE = M("#2E6A2A", "#4A9A3A", "#78C25A", "#B8E68A", modo="liso")
PALILLO = M("#6A3A1A", "#9A5A2E", "#C48650", "#E8B482", modo="cilh")
VIDRIO = M("#7FA8C8", "#B4D2E8", "#DCEEF8", "#F6FCFF", modo="cilv")
MATCHA = M("#3E6A1E", "#5A8E2A", "#7CB43C", "#A8D66A", modo="cilv")
LECHE = M("#C9C2D6", "#E6E2EE", "#FAF8FC", "#FFFFFF", modo="cilv")
HIELO = M("#9ACBE8", "#C4E4F6", "#E6F6FD", "#FFFFFF")
PITILLO = M("#1E6A3A", "#2E8E50", "#4AB46A", "#7ED898", modo="cilh")
MASA = M("#8E4A12", "#B86A22", "#DA9040", "#F2B864", brillo="#FFE0A0")
SALSA = M("#3A1A0E", "#5A2A16", "#7A3E20", "#9A5A32", modo="liso")
PAL = {"w": "#FFFFFF", "m": "#FFF4D6", "v": "#4AB43A", "V": "#2E7A2A", "k": "#5A2A16", "b": "#F2C8A8", "B": "#D89A78", "p": "#FF8AB4",
       "s": "#FFFFFF", "n": "#E8466A", "y": "#FFE08A"}


def ramen_shoyu(L):
    # el vapor, el tazón visto desde arriba (para que se vea todo lo de encima) y los palillos apoyados
    for i, x in enumerate((14, 21, 28)):
        L.mapa([".w", "w.", ".w", "w.", ".w", "w."] if i % 2 else ["w.", ".w", "w.", ".w", "w.", ".w"], x, 1 + (i % 2), PAL)
    L.elipse(24, 29, 22.6, 15, LACA)                    # el cuerpo del tazón
    L.rect(16, 42, 32, 45, LACA, r=1)                    # el pie
    L.elipse(24, 24.6, 22.6, 10, PORCELANA)             # el borde de adentro
    L.elipse(24, 25.2, 19.8, 8, CALDO_SOYA)             # el caldo
    ondas = []
    for x in range(8, 27):
        for k in (0, 3):
            y = 26 + k + (1 if (x // 2) % 2 else 0)
            ondas.append((x, y))
    L.pix(ondas, FIDEO, borde=False)
    L.rect(35, 12, 40, 22, NORI)                         # el alga, parada atrás
    L.elipse(30, 21.4, 5.8, 3.2, CHASHU)                # dos tajadas de chashu
    L.mapa(["..bbbbb..", ".bBBBBBb.", "..bbbbb.."], 26, 20, PAL)
    L.elipse(35, 25.8, 5.2, 3, CHASHU)
    L.mapa(["..bbbb..", ".bBBBBb.", "..bbbb.."], 31, 25, PAL)
    L.elipse(14.6, 21.4, 4.4, 2.9, CLARA)               # medio huevo
    L.elipse(14.6, 21.6, 2.3, 1.7, YEMA)
    L.elipse(22, 20.2, 3.2, 2, CLARA)                   # el naruto
    L.mapa(["nn.", "n.n", ".nn"], 21, 19, PAL)
    L.mapa(["v.v", ".v.", "v.v"], 18, 26, PAL)          # cebollín
    L.mapa(["V.v", ".v."], 27, 29, PAL)
    L.linea([(29, 30), (46, 9)], PALILLO, g=1.4)         # los palillos apoyados
    L.linea([(32, 31), (47, 12)], PALILLO, g=1.4)


def matcha_latte(L):
    L.rect(13, 8, 34, 45, VIDRIO, r=2)                  # el vaso
    L.rect(15, 26, 32, 43, LECHE)                       # la leche abajo
    L.rect(15, 13, 32, 26, MATCHA)                      # el matcha arriba
    L.mapa(["v.v.v.v.v.v.v.v.v", ".v.v.v.v.v.v.v.v."], 15, 25, {"v": "#7CB43C"})
    for (x, y) in ((17, 15), (25, 18), (20, 29)):       # hielos
        L.rect(x, y, x + 5, y + 4, HIELO, r=1)
    L.linea([(27, 1), (24, 30)], PITILLO, g=2)           # el pitillo
    L.elipse(23.5, 8.6, 10.6, 2, M("#7FA8C8", "#B4D2E8", "#DCEEF8", "#F6FCFF"))
    L.mapa(["w", "w", "w", "w", "w", "w", "w", "w"], 15, 12, PAL)


def okonomiyaki(L):
    L.elipse(24, 32, 22, 11, PORCELANA)                # el plato
    L.elipse(24, 28, 17, 8.6, MASA)                    # la torta
    L.rect(8, 28, 40, 31, MASA)
    L.elipse(24, 31.4, 16.6, 5, M("#6A3410", "#8E4A1C", "#A85E26", "#C47A3A", modo="liso"))
    L.elipse(24, 27.4, 16, 7.4, SALSA)                 # la salsa encima
    mayo = []
    for x in range(10, 39):
        for (y0, s) in ((22, 1), (26, -1), (30, 1)):
            y = y0 + round(2 * math.sin((x + s * 3) / 2.4))
            if L.op[y][x] >= 0:
                mayo.append((x, y))
    L.pix(mayo, M("#E8E2D6", "#F6F2EA", "#FFFFFF", "#FFFFFF", modo="plano"), borde=False)
    L.mapa(["v...v.....v", "..v....v...", "v.....v..v."], 13, 24, PAL)
    L.mapa(["p..p", ".pp.", "p..."], 26, 22, PAL)    # virutas de bonito


MISO = M("#A8641E", "#CC8A34", "#E8AE58", "#F6CE86", modo="liso")
MAIZ = M("#C98A00", "#F2B705", "#FFD84D", "#FFF0A0")
TOCINO = M("#8E2A2A", "#C24A3E", "#E8806A", "#FFC0A8", modo="plano")
INDIGO = M("#16205A", "#24307A", "#3A4AA0", "#5A6CC8", brillo="#9AAAF0")
MADERA = M("#6A3A16", "#94582A", "#BE8048", "#DCA870", modo="plano")
ARROZ = M("#B8BCC8", "#DCE0EA", "#F4F6FA", "#FFFFFF")
POLLO_FRITO = M("#7A3A0E", "#A85A1A", "#D2862E", "#F2B45A", brillo="#FFE0A0")
HUEVO_COC = M("#C98A1A", "#E8B030", "#FFD45A", "#FFF0A8", modo="liso")
COL = M("#4A8A2A", "#6AAE3A", "#98D060", "#C8EC98", modo="liso")
ZANAHORIA = M("#B8480E", "#E06A1E", "#FF9040", "#FFC080", modo="liso")
FIDEO_FRITO = M("#8A4A16", "#B06A2A", "#D49048", "#F0B870", modo="liso")
GYOZA = M("#B89A6A", "#E2CCA0", "#F6E8C8", "#FFF8E8")
DORADO_FRITO = M("#8E4A12", "#C47024", "#E89A3C", "#FFC870")
CAMARON = M("#B8280E", "#E8481E", "#FF7A4A", "#FFB088", modo="liso")
LIMON = M("#A89A00", "#D8C810", "#F4E84A", "#FFF8A0")
MOCHI = M("#C9C2D6", "#E6E2EE", "#FAF8FC", "#FFFFFF")
FRESA = M("#8E1A2A", "#C42A3E", "#EE4A5E", "#FF9AA6", brillo="#FFFFFF")
ANKO = M("#2E0E10", "#4A1A1C", "#6A2A2A", "#8A4040", modo="liso")
DANGO_R = M("#C24A84", "#E87AA8", "#FFAACB", "#FFD6E6")
DANGO_V = M("#3E7A2E", "#5EA244", "#86C866", "#B6E496")
PURIN = M("#C98A1A", "#E8B040", "#FFD670", "#FFF0B0", modo="cilv")
CARAMELO = M("#4A1E06", "#7A3410", "#A8521E", "#C8763A", modo="liso")
TAIYAKI = M("#8E4A12", "#B8702A", "#DE9A48", "#F6C67A", brillo="#FFE8B0")
QUESO_C = M("#D8D0B8", "#EEE8D6", "#FAF6EA", "#FFFFFF", modo="liso")


def tazon(L, borde, caldo):
    """Un tazón visto desde arriba: el cuerpo, el pie, el borde de adentro y el caldo."""
    L.elipse(24, 29, 22.6, 15, borde)
    L.rect(16, 42, 32, 45, borde, r=1)
    L.elipse(24, 24.6, 22.6, 10, PORCELANA)
    L.elipse(24, 25.2, 19.8, 8, caldo)


def vapor(L, xs=(14, 21, 28), y=1):
    for i, x in enumerate(xs):
        L.mapa([".w", "w.", ".w", "w.", ".w", "w."] if i % 2 else ["w.", ".w", "w.", ".w", "w.", ".w"], x, y + (i % 2), PAL)


def ramen_miso(L):
    vapor(L)
    tazon(L, INDIGO, MISO)
    L.mapa(["w...w...w...w...w", "..w...w...w...w.."], 8, 36, PAL)     # el dibujo del tazón
    ondas = [(x, 27 + k + (1 if (x // 2) % 2 else 0)) for x in range(9, 25) for k in (0, 3)]
    L.pix(ondas, FIDEO, borde=False)
    L.elipse(31, 21, 6, 3.2, MAIZ)                      # el montoncito de maíz
    L.mapa(["y.y.y.y", ".y.y.y.", "y.y.y.y"], 27, 19, PAL)
    L.rect(32, 24, 41, 27, TOCINO)                      # tocineta
    L.rect(34, 27, 42, 29, TOCINO)
    L.elipse(15, 21.4, 4.4, 2.9, CLARA)                 # medio huevo
    L.elipse(15, 21.6, 2.3, 1.7, YEMA)
    L.mapa(["v.v", ".v.", "v.v"], 21, 22, PAL)


def yakisoba(L):
    L.elipse(24, 31, 22.6, 12, PORCELANA)              # el plato
    pts = []
    for y in range(17, 39):
        for x in range(5, 44):
            if ((x - 24) / 18.6) ** 2 + ((y - 28) / 9.6) ** 2 <= 1:
                pts.append((x, y))
    L.pix(pts, FIDEO_FRITO, centro=(24, 28), radios=(18.6, 9.6))
    hebras = [(x, y) for (x, y) in pts if (x * 2 + (y // 2) * 3) % 7 == 0]
    L.pix(hebras, M("#5A2E0E", "#7A4216", "#9A5A22", "#B87A3A", modo="liso"), borde=False)
    for (x, y, w_, h_) in ((12, 22, 5, 2), (28, 20, 4, 2), (31, 30, 5, 2)):
        L.rect(x, y, x + w_, y + h_, COL)                # repollo
    for (x, y) in ((19, 27), (34, 25), (14, 30)):
        L.rect(x, y, x + 3, y + 1, ZANAHORIA)            # zanahoria
    L.elipse(24, 24, 3, 1.8, TOCINO)
    L.elipse(18, 33, 2.6, 1.6, TOCINO)
    L.mapa(["p.p", ".p."], 33, 33, {"p": "#E8466A"})     # jengibre rojo
    L.mapa(["v...v..v", "..v...v."], 14, 18, PAL)        # alga en polvo


def onigiri(L):
    L.elipse(24, 38, 21, 7, M("#3E7A2E", "#5EA244", "#86C866", "#B6E496", modo="liso"))   # la hoja de bambú
    for (cx, cy, s_) in ((16, 27, 1.0), (32, 25, 1.08)):
        P = [(cx, cy - 13 * s_), (cx + 11 * s_, cy + 7 * s_), (cx - 11 * s_, cy + 7 * s_)]
        L.poli(P, ARROZ, centro=(cx, cy - 1), radios=(10, 10))
        L.rect(round(cx - 5 * s_), round(cy + 2 * s_), round(cx + 5 * s_), round(cy + 9 * s_), NORI)
        granos = [(x, y) for y in range(round(cy - 11 * s_), round(cy + 2)) for x in range(round(cx - 9 * s_), round(cx + 9 * s_))
                  if (x * 5 + y * 3) % 11 == 0 and L.op[y][x] >= 0]
        L.pix(granos, M("#C8CCD8", "#C8CCD8", "#C8CCD8", "#C8CCD8", modo="plano"), borde=False)
    L.elipse(32, 22, 2.6, 2, M("#C8482E", "#F2784A", "#FF9A6A", "#FFC0A0"))   # el relleno de salmón que se asoma


def maki_roll(L):
    L.rect(2, 26, 45, 38, MADERA, r=2)                   # la tabla
    L.rect(6, 38, 10, 41, MADERA); L.rect(37, 38, 41, 41, MADERA)
    for k, cx in enumerate((8.5, 17, 25.5, 34, 42.5)):
        cy = 25 - (1 if k % 2 else 0)
        L.elipse(cx, cy, 4.6, 4.2, NORI)
        L.elipse(cx, cy - .2, 3.4, 3.1, ARROZ)
        L.elipse(cx, cy - .2, 1.5, 1.4, CAMARON)
        L.mapa(["q"], int(cx), int(cy) - 1, {"q": "#FFF6E0"})
    L.rect(12, 33, 20, 36, M("#3E7A2E", "#5EA244", "#86C866", "#B6E496", modo="liso"))   # wasabi y jengibre
    L.elipse(30, 34, 4, 2, M("#C86A7A", "#E894A0", "#FFB8C4", "#FFDCE2", modo="liso"))


def donburi(L, encima):
    L.elipse(24, 30, 20, 14, LACA)                       # el tazón hondo
    L.rect(16, 42, 32, 45, LACA, r=1)
    L.elipse(24, 22, 20, 8.6, PORCELANA)
    L.elipse(24, 21.8, 18.2, 7.4, ARROZ)
    encima(L)


def oyakodon(L):
    def encima(L):
        L.elipse(24, 21.6, 15.6, 6, HUEVO_COC)
        for (x, y) in ((14, 20), (22, 18), (30, 22), (18, 24), (33, 18), (26, 24)):
            L.elipse(x, y, 2.6, 1.7, M("#A8642E", "#C8884A", "#E8AE70", "#F8D0A0"))
        L.mapa(["w.w...w", ".w...w."], 15, 16, {"w": "#FFFFFF"})
        L.mapa(["v.v...v.v", ".v..v...v"], 16, 21, PAL)
    donburi(L, encima)


def katsudon(L):
    def encima(L):
        L.elipse(24, 21.6, 16, 6.2, HUEVO_COC)
        for k, x in enumerate((13, 19, 25, 31)):
            L.rect(x, 15 + (k % 2), x + 5, 24 + (k % 2), DORADO_FRITO, r=1)
            L.mapa([".o.o", "o.o.", ".o.o"], x + 1, 17 + (k % 2), {"o": "#FFC870"})
        L.mapa(["v.v.v", ".v.v."], 35, 18, PAL)
    donburi(L, encima)


def gyozas(L):
    L.elipse(24, 31, 22.6, 11, PORCELANA)
    L.elipse(38, 15, 7, 4, PORCELANA)                     # el platito de salsa
    L.elipse(38, 15, 5.2, 2.6, SALSA)
    for (cx, cy) in ((12, 31), (22, 27), (32, 31)):
        P = [(cx + 8 * math.cos(t), cy + 3 - 8 * math.sin(t)) for t in [math.pi * i / 12 for i in range(13)]]
        L.poli(P, GYOZA, centro=(cx - 2, cy - 2), radios=(8, 8))   # la media luna
        L.rect(cx - 7, cy + 1, cx + 7, cy + 3, DORADO_FRITO)        # la base dorada a la plancha
        pliegues = [(round(cx + 6.6 * math.cos(t)), round(cy + 2.4 - 6.6 * math.sin(t))) for t in (.55, .95, 1.35, 1.75, 2.15, 2.55)]
        L.pix(pliegues, M("#A88A5A", "#A88A5A", "#C8A878", "#C8A878", modo="plano"), borde=False)


def karaage(L):
    L.elipse(24, 32, 22.6, 11, PORCELANA)
    L.elipse(13, 28, 9, 5, COL)                           # la lechuga
    for (cx, cy, r) in ((22, 24, 5.6), (31, 27, 5.4), (18, 31, 5.2), (27, 33, 5), (35, 21, 4.6)):
        L.elipse(cx, cy, r, r * .82, POLLO_FRITO)
        L.mapa(["o.o", ".o."], int(cx) - 1, int(cy) - 1, {"o": "#FFD890"})
    L.poli([(38, 30), (45, 27), (44, 33)], LIMON)       # el limón


def ebi_tempura(L):
    L.elipse(24, 32, 22.6, 11, PORCELANA)
    L.elipse(11, 30, 6, 3.4, M("#C9C9D6", "#E6E9F0", "#F8F9FC", "#FFFFFF"))   # rábano rallado
    for k, (x0, y0) in enumerate(((10, 24), (16, 30))):
        L.linea([(x0, y0), (x0 + 22, y0 - 10)], DORADO_FRITO, g=4.6)
        L.poli([(x0 + 22, y0 - 12), (x0 + 28, y0 - 15), (x0 + 26, y0 - 8)], CAMARON)   # la cola roja
        L.mapa([".o..o..o", "o..o..o."], x0 + 3, y0 - 4 + k, {"o": "#FFD890"})


def taiyaki(L):
    L.elipse(24, 36, 21, 7, PORCELANA)
    P = [(5, 24), (10, 16), (20, 13), (30, 15), (36, 20), (44, 14), (44, 33), (36, 28), (30, 33), (20, 35), (10, 32)]
    L.poli(P, TAIYAKI, centro=(22, 22), radios=(18, 11))
    L.elipse(11, 21, 1.4, 1.4, M("#3A1A0E", "#3A1A0E", "#5A2A16", "#7A3A20"))   # el ojo
    escamas = [(x, y) for y in range(17, 31) for x in range(16, 34) if (x + (y // 3) * 2) % 5 == 0 and y % 3 == 0]
    L.pix(escamas, M("#8E4A12", "#8E4A12", "#A85E22", "#A85E22", modo="plano"), borde=False)
    L.elipse(41, 24, 2.6, 5, ANKO)                         # el relleno que se asoma en la mordida


def dango(L):
    for k, (x0, y0) in enumerate(((10, 44), (20, 46))):
        L.linea([(x0, y0), (x0 + 22, y0 - 38)], M("#B8945A", "#D8B47A", "#ECD09A", "#F8E8C0", modo="cilh"), g=1.4)
        for j, mat in enumerate((DANGO_V, MOCHI, DANGO_R)):
            t = .28 + j * .22
            L.elipse(x0 + 22 * t, y0 - 38 * t, 5.6, 5.4, mat)


def mochi_fresa(L):
    L.elipse(24, 38, 20, 6, M("#3E7A2E", "#5EA244", "#86C866", "#B6E496", modo="liso"))
    L.elipse(15, 28, 10, 9, MOCHI)                        # el mochi entero
    L.elipse(15, 26, 3, 3, M("#E8C0D0", "#F2D4E0", "#FAE8F0", "#FFFFFF"))
    L.elipse(33, 27, 10, 9, MOCHI)                        # el mochi cortado: anko y la fresa adentro
    L.elipse(33, 27, 7.6, 7, ANKO)
    L.elipse(33, 26, 5, 5.4, FRESA)
    L.mapa(["y.y", ".y.", "y.y"], 32, 25, {"y": "#FFE6A0"})
    L.mapa(["g.g.g", ".ggg."], 31, 19, {"g": "#2A7E48"})


def purin(L):
    L.elipse(24, 38, 21, 7, PORCELANA)
    L.poli([(13, 36), (35, 36), (32, 16), (16, 16)], PURIN, centro=(24, 26), radios=(11, 10))
    L.elipse(24, 16.4, 8.4, 2.6, CARAMELO)
    L.mapa(["c...c..c", "c...c..c", "....c...", "........"], 17, 18, {"c": "#7A3410"})   # el caramelo que chorrea
    L.elipse(24, 12.4, 5, 3, M("#C9C2D6", "#E6E2EE", "#FAF8FC", "#FFFFFF"))   # la crema
    L.elipse(24, 8.6, 2.4, 2.2, FRESA)                     # la cereza
    L.linea([(25, 7), (28, 3)], M("#2A5A2A", "#3A7A3A", "#4A9A4A", "#6ABA6A"), g=1, borde=False)


# El plato que se quemó al cocinar (Edgar, 9/12): en su plato, unos trozos de carbón con brasas y el humo que sube
CARBON = M("#0B0908", "#1A1411", "#2C221C", "#463830", brillo="#6A5A50")
def quemado(L):
    # tres hilos de humo gris que suben ondulando (más claros arriba)
    for i, x in enumerate((14, 22, 30)):
        L.mapa([".hh", "hh.", "hH.", ".Hh", ".hh", "hh.", "Hh.", ".hH", ".HH"] if i % 2 else
               ["hh.", ".hh", ".Hh", "hH.", "hh.", ".hh", ".hH", "Hh.", "HH."], x, 1 + (i % 2) * 2, {"h": "#9C98A4", "H": "#C8C5CE"})
    L.elipse(24, 32, 22.6, 11, PORCELANA)
    for (cx, cy, r) in ((17, 30, 6.6), (28, 32, 7), (22, 24, 6), (32, 25, 5)):
        L.elipse(cx, cy, r, r * .8, CARBON)
    L.mapa(["o......r", "..r.....", "......o.", "...o....", ".o....r."], 15, 24, {"o": "#FF8A1E", "r": "#E8461E"})
    L.mapa(["o...", "..r.", "...o"], 26, 30, {"o": "#FF8A1E", "r": "#E8461E"})


PLATOS = {"ramen-shoyu": ramen_shoyu, "ramen-miso": ramen_miso, "yakisoba": yakisoba,
          "onigiri": onigiri, "maki-roll": maki_roll, "oyakodon": oyakodon, "katsudon": katsudon,
          "gyozas": gyozas, "karaage": karaage, "ebi-tempura": ebi_tempura, "okonomiyaki": okonomiyaki,
          "taiyaki": taiyaki, "dango": dango, "mochi-fresa": mochi_fresa, "matcha-latte": matcha_latte, "purin": purin}



def main():
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import importlib.util
    spec = importlib.util.spec_from_file_location("dp", os.path.join(os.path.dirname(os.path.abspath(__file__)), "drops-pixel.py"))
    dp = importlib.util.module_from_spec(spec); spec.loader.exec_module(dp)
    dest = os.path.join(RAIZ, "assets", "drops")
    hechos = []
    for k, fn in PLATOS.items():
        L = Lienzo(N, N); fn(L)
        col, tipo = L.pintar()
        im = Image.new("RGBA", (N, N), (0, 0, 0, 0))
        for y in range(N):
            for x in range(N):
                if col[y][x] is not None:
                    im.putpixel((x, y), col[y][x] + (255,))
        im.save(os.path.join(dest, f"plato-{k}.png"), optimize=True)
        dp.dorado(im, tipo).save(os.path.join(dest, f"plato-{k}-dorado.png"), optimize=True)
        hechos.append(im)
    # el plato quemado (sin versión dorada)
    L = Lienzo(N, N); quemado(L)
    col, _ = L.pintar()
    im = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    for y in range(N):
        for x in range(N):
            if col[y][x] is not None:
                im.putpixel((x, y), col[y][x] + (255,))
    im.save(os.path.join(dest, "plato-quemado.png"), optimize=True)
    hechos.append(im)
    if len(sys.argv) > 1:
        os.makedirs(sys.argv[1], exist_ok=True)
        E, C = 5, 4
        filas = (len(hechos) + C - 1) // C
        hoja = Image.new("RGB", (C * (N * E + 16) + 16, filas * (N * E + 16) + 16), (250, 246, 240))
        for i, im in enumerate(hechos):
            g = im.resize((N * E, N * E), Image.NEAREST)
            hoja.paste(g, (16 + (i % C) * (N * E + 16), 16 + (i // C) * (N * E + 16)), g)
        hoja.save(os.path.join(sys.argv[1], "platos.png"))
    print(len(hechos), "platos")


if __name__ == "__main__":
    main()
