#!/usr/bin/env python3
# Dibuja en pixel art los ingredientes de los drops (32 × 32), sus versiones neón, dorada y especial, y la página de receta
# (Edgar, 9/12: «un estilo de pixel art con el doble de esfuerzo en los detalles» y «la versión neón, dorada y especial de
# cada ingrediente al lado»). Sale en assets/drops/ing-<id>.png (+ -neon, -dorado, -especial).
# Uso: python3 scripts/drops-pixel.py [carpeta para la hoja de vista previa]
import colorsys, math, os, sys
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pixel import Lienzo, M, TINTA, hx, mezcla  # noqa: E402

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")

# ------------------------------------------------------------------ materiales
CASCARA = M("#C4A27A", "#E3CCAA", "#F6E9D4", "#FFF8EC", brillo="#FFFFFF")
BLANCO = M("#AEB9CF", "#D3DAE8", "#EEF2F8", "#FFFFFF")
AMARILLO = M("#C98400", "#EFAE10", "#FFD23A", "#FFE989", brillo="#FFF8D8")
SURCO = M("#9E6200", "#BF7C00", "#D99600", "#E8AE20")
VERDE = M("#1D5E36", "#2E8A4E", "#47B05F", "#86D477")
VERDE_C = M("#3E8A45", "#62B05A", "#92D27A", "#C2EBA0")
CAFE = M("#5A3418", "#7A4A24", "#A06A38", "#C99158")
METAL = M("#174E86", "#2272B8", "#38A0E0", "#8ED6F7", brillo="#FFFFFF", modo="cilv")
CALDO = M("#B97A1C", "#DDA040", "#F2C566", "#FFE3A0", modo="liso")
QUESO = M("#C98A00", "#E9AC12", "#FFCB3A", "#FFE27A", modo="plano")
QUESO_TAPA = M("#D99B10", "#F2BD2C", "#FFDA60", "#FFEFA6", modo="plano")
QUESO_LADO = M("#A86C00", "#C98400", "#E19C10", "#F0B42A", modo="plano")
HUECO = M("#8E5A00", "#B07400", "#CC8E08", "#E6A922", modo="hueco")
CARTON = M("#9FAAC2", "#C9D1E2", "#EDF1F8", "#FFFFFF", modo="plano")
CARTON_L = M("#8A95AE", "#A9B3C8", "#C2CADA", "#D6DCE8", modo="plano")
ETIQUETA = M("#1F6FB8", "#2A8AD6", "#3FA6EC", "#7CC8F5", modo="plano")
SACO = M("#B8946A", "#D6B88E", "#EEDBB8", "#FBF0DA", modo="esfera")
CUERDA = M("#7A4A24", "#9C6434", "#BF8550", "#DBA672", modo="liso")
ROSA = M("#B83A7E", "#D9579B", "#EF7DB6", "#F9B6D6", modo="liso")

PAL = {   # colores para los detalles a mano
    "k": "#1B2D6B", "K": "#2A2A33", "w": "#FFFFFF", "W": "#EEF2F8", "p": "#F48FB8", "P": "#C9507F", "y": "#FFD23A",
    "Y": "#FFE989", "o": "#F2A02E", "O": "#D9731C", "r": "#E03A3A", "g": "#47B05F", "G": "#86D477", "s": "#3FA6EC",
    "l": "#A8B6D2", "L": "#E8D7B5", "n": "#C9D1E2", "N": "#8A95AE", "j": "#FFFFFF", "J": "#FFE066", "e": "#E6A922",
    "b": "#7A4A24", "u": "#BF7C00",
}


def huevo(L):
    pts = []
    for y in range(32):
        for x in range(32):
            dy = y + .5 - 17.5
            a = 9.6 if dy > -2 else 9.6 - 0.24 * (-2 - dy)
            if ((x + .5 - 16) / a) ** 2 + (dy / 12.6) ** 2 <= 1:
                pts.append((x, y))
    L.pix(pts, CASCARA, centro=(16, 17.5), radios=(9.6, 12.6))
    L.mapa(["..w", ".ww", "ww.", "w.."], 9, 8, PAL)


def maiz(L):
    # hojas de atrás, la mazorca y los granos, y las hojas de adelante
    L.poli([(16, 30), (9, 22), (8, 12), (12, 18), (16, 26)], VERDE, modo="cilv")
    L.poli([(16, 30), (23, 22), (24, 12), (20, 18), (16, 26)], VERDE, modo="cilv")
    L.elipse(16, 13.5, 6.2, 12, AMARILLO, modo="cilv")
    surcos = []
    for y in range(2, 26):
        for x in range(10, 23):
            if L.op[y][x] == 2 and (y % 3 == 0 or (x + (y // 3) % 2) % 3 == 0):
                surcos.append((x, y))
    L.pix(surcos, SURCO, borde=False, modo="cilv", centro=(16, 13.5), radios=(6.2, 12))
    L.poli([(16, 31), (6, 24), (4, 15), (9, 19), (13, 25), (17, 28)], VERDE_C, modo="cilv")
    L.poli([(16, 31), (26, 24), (28, 15), (23, 19), (19, 25), (15, 28)], VERDE_C, modo="cilv")
    L.mapa(["Y", "Y"], 13, 4, PAL)


def caldo(L):
    for i, x in enumerate((10, 15, 20)):
        L.mapa(["l.", ".l", "l.", ".l", "l."] if i % 2 == 0 else [".l", "l.", ".l", "l.", ".l"], x, 2 + (i % 2), PAL)
    L.rect(1, 15, 5, 17, METAL, r=1, modo="cilh")
    L.rect(26, 15, 30, 17, METAL, r=1, modo="cilh")
    L.rect(4, 12, 27, 28, METAL, r=4)
    L.elipse(16, 12.2, 12.2, 3.6, M("#2A86C9", "#5FC0F0", "#9EDCF8", "#D8F2FD", modo="cilh"))
    L.elipse(16, 12.4, 9.6, 2.2, CALDO, borde=True)
    L.mapa(["Y...Y..", "..Y...Y"], 11, 12, PAL)
    L.mapa(["w", "w", "w", "w", "w"], 8, 17, PAL)


def queso(L):
    L.poli([(3, 15), (21, 15), (21, 28), (3, 28)], QUESO)
    L.poli([(21, 15), (29, 9), (29, 22), (21, 28)], QUESO_LADO)
    L.poli([(3, 15), (21, 15), (29, 9), (17, 5)], QUESO_TAPA)
    for (cx, cy, rx, ry) in ((8, 20, 2.6, 2.2), (15.5, 24, 2.2, 1.9), (17, 18.5, 1.6, 1.4), (6.5, 25.5, 1.4, 1.2)):
        L.elipse(cx, cy, rx, ry, HUECO)
    L.elipse(25.5, 17, 1.5, 2.2, HUECO)
    L.elipse(14, 10.5, 2.2, 1.2, HUECO)


def leche(L):
    L.poli([(5, 10), (10, 3), (21, 3), (26, 10)], CARTON)
    L.rect(10, 1, 21, 2, CARTON_L)
    L.poli([(26, 10), (29, 8), (29, 27), (26, 29)], CARTON_L)
    L.rect(5, 10, 26, 29, CARTON)
    L.rect(6, 12, 25, 27, ETIQUETA)
    vaca = [
        "...y..........y...",
        "..kwkk......kkwk..",
        ".kppwk......kwppk.",
        "..kkwwkkkkkkwwkk..",
        "...kwwKKwwwwwwk...",
        "...kwKKKwwwKwwk...",
        "...kwKkKwwKkKwk...",
        "...kwwwwwwwKKwk...",
        "....kwwwwwwwwk....",
        "...kppppppppppk...",
        "..kppPPppppPPppk..",
        "..kpppppppppppk...",
        "...kkppppppppkk...",
        ".....kkkkkkkk.....",
    ]
    L.mapa(vaca, 7, 13, PAL)


def harina(L):
    L.poli([(8, 9), (24, 9), (28, 20), (26, 29), (6, 29), (4, 20)], SACO)
    L.poli([(11, 4), (21, 4), (24, 9), (8, 9)], SACO, centro=(16, 6.5), radios=(8, 4))
    L.rect(10, 8, 22, 9, CUERDA)
    L.mapa(["b....b", ".b..b.", "..bb.."], 13, 1, PAL)
    # el trigo: una espiga con sus granos de a pares, amarilla arriba y naranja abajo (Edgar)
    trigo = [
        ".....Y.....",
        "....YyY....",
        "....yyy....",
        "..Yy.u.yY..",
        ".YyyuuuyyY.",
        "..yy.u.yy..",
        "..yo.u.oy..",
        ".oyouuuoyo.",
        "..oo.u.oo..",
        "..oO.u.Oo..",
        ".OoouuuooO.",
        "..OO.u.OO..",
        ".....u.....",
        ".....u.....",
        ".....u.....",
    ]
    L.mapa(trigo, 11, 12, {**PAL, "u": "#C9731C", "o": "#F7A42E", "O": "#E8781E", "y": "#FFD23A", "Y": "#FFF0A0"})


def cebollin(L):
    L.linea([(6.5, 27.5), (11.5, 21.5)], BLANCO, g=4.6, modo="cilv")
    L.linea([(11.5, 21.5), (17.5, 13.5)], VERDE_C, g=4.2, modo="cilv")
    L.linea([(17.5, 13.5), (21.5, 6), (23.5, 2.5)], VERDE, g=3.4, modo="cilv")
    L.linea([(17.5, 13.5), (24, 10), (28.5, 8.5)], VERDE, g=3.0, modo="cilv")
    L.linea([(15.5, 15.5), (13, 9), (12.5, 4.5)], VERDE, g=2.6, modo="cilv")
    L.mapa(["L.L..", ".L.L.", "L..L.", ".L..L"], 3, 27, {**PAL, "L": "#D9C7A0"})
    L.mapa(["w", ".w", "..w"], 7, 23, PAL)


def naruto(L):
    L.elipse(16, 17.2, 12.6, 11.2, M("#C3CCDD", "#D9E0EC", "#E9EEF6", "#F4F7FB", modo="liso"))
    tapa = L.elipse(16, 15.2, 12.6, 11.2, M("#D6DDEA", "#EEF2F8", "#FFFFFF", "#FFFFFF", modo="esfera"))
    # bordes ondulados: muescas en el borde de arriba
    for k in range(20):
        a = k * 2 * math.pi / 20
        x, y = int(16 + 12.3 * math.cos(a)), int(15.2 + 11.0 * math.sin(a))
        if k % 2 == 0 and 0 <= x < 32 and 0 <= y < 32 and L.op[y][x] == tapa:
            L.op[y][x] = -1
    pts = set()
    t = 0.0
    while t < 2.3 * 2 * math.pi:
        r = 0.95 * t / 1.0
        x, y = 16 + r * math.cos(t) * 0.62, 15.2 + r * math.sin(t) * 0.55
        for (dx, dy) in ((0, 0), (0.5, 0), (0, 0.5)):
            pts.add((int(x + dx), int(y + dy)))
        t += 0.03
    L.pix([p for p in pts if 0 <= p[0] < 32 and 0 <= p[1] < 32 and L.op[p[1]][p[0]] == tapa], ROSA, borde=False)


MADERA = M("#6A3E1E", "#8E5A2E", "#B97E46", "#DDA86C", modo="cilh")
FIDEO = M("#C48A10", "#EDB834", "#FFDD6A", "#FFF2B8", modo="cilv")
CARNE = M("#9E2E3A", "#CC4652", "#EB717C", "#F9A6AE", brillo="#FFE1E4")
CARNE_TOC = M("#7E2228", "#A8363A", "#CC5552", "#E8817A", modo="liso")
GRASA = M("#CDB698", "#E6D2B6", "#FAEBD6", "#FFF8EE", modo="liso")
HUESO = M("#A89C88", "#CFC4B0", "#EFE8DA", "#FFFFFF", modo="esfera")
OLLA_ROJA = M("#6E1A26", "#9C2A38", "#C9404E", "#EE7C86", brillo="#FFFFFF", modo="cilv")
CALDO_OSC = M("#5A2A0C", "#7E4214", "#A35E22", "#C98238", modo="liso")
ORO = M("#7A4E00", "#B98000", "#EBAE00", "#FFD84D", brillo="#FFF6C2", modo="cilv")
ORO_C = M("#B98000", "#EBAE00", "#FFD84D", "#FFEFA0", modo="cilh")
CARA_RELOJ = M("#B9C2D6", "#DDE3EE", "#F5F7FB", "#FFFFFF")
CHASHU_B = M("#4E2410", "#6E3418", "#924A22", "#B86A34", modo="esfera")
FUEGO = M("#C2401A", "#E8601E", "#FF8C2A", "#FFC24A", modo="liso")
FUEGO_C = M("#F08A1E", "#FFB02E", "#FFD84D", "#FFF3A8", modo="liso")
MARINADO = M("#7A3E10", "#A35A1A", "#C97A2E", "#E6A25A", modo="liso")
CLARA = M("#CFC6B6", "#E8E1D4", "#F8F4EC", "#FFFFFF")
YEMA = M("#B84A14", "#E06A1A", "#FF922A", "#FFC25A", brillo="#FFEBC0")
VIOLETA = M("#5A23A0", "#7E45D0", "#A67AF0", "#D4BEFF", modo="liso")
GEMA = M("#3E1680", "#6A34C4", "#9A66EC", "#CDB2FF", brillo="#FFFFFF")
FIDEO_ORO = M("#9E6A00", "#D19A00", "#F7C42A", "#FFE680", modo="cilv")
CINTA = M("#8E1A22", "#C42A36", "#E8464E", "#FF8A8E", modo="plano")
JAMON = M("#5E3010", "#84481C", "#AC662C", "#D08A48", brillo="#F0BE84")
CORTE = M("#6E1420", "#9C2234", "#C23A4C", "#E26A78", modo="liso")
NEGRO = M("#15161E", "#24262F", "#3A3D4A", "#5A5E70", modo="esfera")


def fideos(L):
    L.linea([(2, 8.5), (30.5, 2.5)], MADERA, g=1.8)
    L.linea([(2, 11.5), (30.5, 5.5)], MADERA, g=1.8)
    for k, (x0, y0, y1, fase) in enumerate(((9.5, 10.3, 28, 0.0), (17.5, 8.6, 29, 1.2), (13.5, 9.5, 27, 2.6), (21.5, 7.8, 25.5, 0.6))):
        P = [(x0 + 1.7 * math.sin((y - y0) / 1.55 + fase), y) for y in [y0 + j * 0.25 for j in range(int((y1 - y0) * 4) + 1)]]
        L.linea(P, FIDEO, g=2.2)
    L.mapa(["j", ".", ".", "j"], 9, 14, PAL)
    L.mapa(["j", ".", ".", "j"], 17, 13, PAL)


def tocineta(L):
    for (yc, fase) in ((10.5, 0.0), (21.5, 1.7)):
        bandas = {"a": [], "g": [], "b": [], "s": []}
        for y in range(32):
            for x in range(1, 31):
                c = yc + 2.3 * math.sin(x / 3.6 + fase)
                t = y + .5 - c
                if -4 <= t < -1.5:
                    bandas["a"].append((x, y))
                elif -1.5 <= t < 0.5:
                    bandas["g"].append((x, y))
                elif 0.5 <= t < 3:
                    bandas["b"].append((x, y))
                elif 3 <= t < 4:
                    bandas["s"].append((x, y))
        L.pix(bandas["a"], CARNE_TOC, sesgo=1)
        L.pix(bandas["g"], GRASA, borde=False)
        L.pix(bandas["b"], CARNE_TOC, borde=False)
        L.pix(bandas["s"], CARNE_TOC, borde=False, sesgo=-1)
        for x in range(3, 30, 6):
            c = yc + 2.3 * math.sin(x / 3.6 + fase)
            L.mapa(["j"], x, int(c - 0.5), PAL)


def cerdo(L):
    L.elipse_r(16.5, 16.5, 11.4, 8.6, 45, GRASA, modo="esfera")
    L.elipse_r(17.2, 17.2, 10.4, 7.6, 45, CARNE)
    L.linea([(4.5, 4.5), (8, 8)], HUESO, g=3.0)
    L.linea([(25, 25), (27.5, 27.5)], HUESO, g=3.0)
    for (cx, cy) in ((3.4, 6.1), (6.1, 3.4), (28.6, 25.9), (25.9, 28.6)):
        L.elipse(cx, cy, 2.4, 2.4, HUESO)
    L.mapa(["..qq", ".q..", "q..."], 14, 11, {"q": "#FFD3D8"})
    L.mapa(["q.", ".q"], 20, 18, {"q": "#FFD3D8"})


def caldo_12h(L):
    for i, x in enumerate((9, 14, 19)):
        L.mapa(["l.", ".l", "l.", ".l"] if i % 2 == 0 else [".l", "l.", ".l", "l."], x, 2 + (i % 2), PAL)
    L.rect(1, 14, 5, 16, OLLA_ROJA, r=1, modo="cilh")
    L.rect(24, 14, 28, 16, OLLA_ROJA, r=1, modo="cilh")
    L.rect(4, 11, 25, 27, OLLA_ROJA, r=4)
    L.elipse(14.5, 11.2, 11.6, 3.4, M("#9C2A38", "#C9404E", "#EE7C86", "#FFB6BC", modo="cilh"))
    L.elipse(14.5, 11.4, 9, 2.1, CALDO_OSC)
    L.mapa(["e..e..e"], 9, 11, {"e": "#E0A050"})
    L.elipse(23.5, 23.5, 7.2, 7.2, ORO)
    L.elipse(23.5, 23.5, 5.6, 5.6, CARA_RELOJ, borde=True)
    L.mapa([
        "...k...",
        "...k...",
        "...k...",
        "k..kkk.",
        ".......",
        ".......",
        "...k...",
    ], 20, 20, PAL)
    L.mapa(["k"], 26, 23, PAL)
    L.mapa(["w", "w", "w", "w"], 7, 16, PAL)


def chashu(L):
    L.elipse(16, 20, 12, 10.2, CHASHU_B)
    L.elipse(16.3, 20.3, 9.8, 8.2, CARNE)
    pts = set()
    t = 0.0
    while t < 2.1 * 2 * math.pi:
        r = 0.62 * t
        x, y = 16.3 + r * math.cos(t) * 1.05, 20.3 + r * math.sin(t) * 0.88
        pts.add((int(x), int(y)))
        t += 0.02
    L.pix([p for p in pts if L.op[p[1]][p[0]] == 1], GRASA, borde=False)
    L.poli([(16, 1), (20, 6), (21, 3.5), (23, 9), (21, 11), (11, 11), (9, 8), (11.5, 5), (12.5, 7.5)], FUEGO)
    L.poli([(16, 4.5), (18.5, 8), (19, 6.5), (20, 10.5), (12.5, 10.5), (12.5, 8.5), (14, 9)], FUEGO_C, borde=False)


def huevo_marinado(L):
    pts, dentro = [], []
    for y in range(32):
        for x in range(32):
            dy = y + .5 - 16.5
            a = 9.2 if dy > -2 else 9.2 - 0.25 * (-2 - dy)
            v = ((x + .5 - 16) / a) ** 2 + (dy / 13) ** 2
            if v <= 1:
                pts.append((x, y))
            a2 = a - 1.6
            if a2 > 0 and ((x + .5 - 16) / a2) ** 2 + (dy / 11.4) ** 2 <= 1:
                dentro.append((x, y))
    L.pix(pts, MARINADO, sesgo=0)
    L.pix(dentro, CLARA, centro=(16, 16.5), radios=(7.6, 11.4), borde=False)
    L.elipse(16, 19, 5.4, 5.6, YEMA)
    L.elipse(16.4, 19.4, 2.8, 3, M("#E8761E", "#FF8A22", "#FFA436", "#FFC25A", modo="liso"), borde=False)
    L.mapa(["jj", "j."], 13, 16, PAL)
    L.mapa(["w", "w", "w"], 10, 9, PAL)


def caldo_eterno(L):
    L.mapa(["J...........J", ".............", "..i..i..i..i.", ".i..i..i..i..", "..i..i..i..i.", ".j.........j."], 3, 0, {**PAL, "i": "#C7A6FF"})
    L.rect(11, 26, 20, 28, ORO, r=1)
    L.poli([(2, 12), (30, 12), (27, 20), (21, 25), (11, 25), (5, 20)], ORO)
    L.elipse(16, 11.6, 14, 3.6, ORO_C)
    L.elipse(16, 11.8, 11.6, 2.2, VIOLETA)
    L.mapa(["j...J...j"], 12, 11, PAL)
    L.poli([(16, 14.5), (20, 18.5), (16, 23.5), (12, 18.5)], GEMA)
    L.mapa(["jj", "j."], 14, 16, PAL)


def fideos_mano(L):
    pts = []
    for y in range(2, 30):
        w = 7.5 - 4.2 * math.exp(-((y - 15.5) / 5.5) ** 2)
        for x in range(32):
            if abs(x + .5 - 16) <= w:
                pts.append((x, y))
    L.pix(pts, FIDEO_ORO, centro=(16, 16), radios=(7.5, 14))
    rayas = [(x, y) for (x, y) in pts if x % 2 == 0 and y not in (2, 29)]
    L.pix(rayas, M("#B07800", "#D99E10", "#EFB822", "#FFD650", modo="cilv"), borde=False, centro=(16, 16), radios=(7.5, 14))
    L.rect(10, 13, 21, 17, CINTA)
    L.poli([(16, 15), (6, 9), (5, 19)], CINTA)
    L.poli([(16, 15), (26, 9), (27, 19)], CINTA)
    L.elipse(16, 15, 2.6, 2.6, M("#8E1A22", "#C42A36", "#E8464E", "#FF8A8E"))
    L.poli([(14.5, 17), (11, 26), (13.5, 25), (16, 18)], CINTA)
    L.poli([(17.5, 17), (21, 26), (18.5, 25), (16, 18)], CINTA)
    L.mapa(["J", ".", ".", ".", ".", ".", ".", "j"], 3, 2, PAL)
    L.mapa(["j", ".", ".", ".", ".", ".", "J"], 28, 3, PAL)


def cerdo_iberico(L):
    L.poli([(3, 23), (5, 15), (11, 9.5), (18, 6), (23.5, 3.5), (26.5, 4.5), (25.5, 7.5), (21, 12), (17, 18), (13, 24), (8, 28.5), (4, 28)], JAMON)
    L.elipse(8.6, 23.4, 5.6, 5.2, CORTE)
    L.mapa(["..q..", ".q.q.", "q...."], 6, 21, {"q": "#FFE0E4"})
    L.elipse(8.6, 23.4, 1.6, 1.6, HUESO, borde=False)
    L.poli([(23, 3), (25.5, 0.5), (30, 1.5), (29.5, 5.5), (26.5, 6.5)], NEGRO)
    L.mapa(["J..", ".J.", "..."], 1, 3, PAL)
    L.mapa(["j"], 28, 11, PAL)
    L.mapa(["J"], 20, 25, PAL)

AZ_ARRIBA = M("#D6DCE8", "#E8EDF5", "#F7F9FC", "#FFFFFF", modo="liso")
AZ_IZQ = M("#B8C2D6", "#CDD5E4", "#DCE2EE", "#E8EDF5", modo="liso")
AZ_DER = M("#94A0BA", "#A9B4CA", "#BBC5D8", "#CDD5E4", modo="liso")
LIMON = M("#C99A00", "#EDBE12", "#FFDE3A", "#FFF09A", brillo="#FFFBE0")
MORA = M("#2A0E3A", "#46195C", "#6A2C86", "#9A5AB8", brillo="#E8C8FF")
HOJA = M("#1A5432", "#2A7E48", "#43A85C", "#7FD071")
VENA = M("#14422A", "#1A5432", "#236A3C", "#2A7E48", modo="liso")
VIDRIO = M("#7FA9C9", "#A9CBE2", "#CFE5F3", "#EEF7FC", modo="cilv")
DULCE = M("#5A2E12", "#7A4220", "#9E5C30", "#C27E4A", modo="cilv")
TAPA = M("#A8306A", "#D04A8A", "#EE76AC", "#F9B0D0", modo="cilv")
TAIYAKI = M("#8A4A10", "#B86A1C", "#DC9234", "#F2BC66", brillo="#FFE2A8")
ESCAMA = M("#7A3E0C", "#9C5414", "#B86A1C", "#D08A30", modo="liso")
CHAWAN = M("#1E2A30", "#2E3E46", "#43575F", "#5E747C", brillo="#9AB0B8", modo="cilv")
ESPUMA = M("#4E8A1E", "#6EAE2A", "#94CC44", "#C2E67A", modo="liso")
BAMBU = M("#8E6A2A", "#B88E44", "#D9B466", "#F0D696", modo="cilv")
PETALO = M("#C2507E", "#E07AA2", "#F4A6C2", "#FFD6E6", brillo="#FFFFFF")
TAZON_AZUL = M("#123E78", "#1E5CA8", "#2E80D0", "#74B8EC", brillo="#D6EEFF", modo="cilv")
ARROZ = M("#B9C2D6", "#D9DFEA", "#F2F5FA", "#FFFFFF", modo="esfera")
NORI = M("#0E2A1C", "#173D29", "#21523A", "#2E6A4C", modo="plano")
NORI_REV = M("#2E5A3A", "#3E7450", "#4E8C62", "#68A87A", modo="plano")
BOTELLA_R = M("#8E1A22", "#C42A36", "#E8464E", "#FF8A8E", brillo="#FFE0E0", modo="cilv")
BOTELLA_A = M("#B87800", "#E8A814", "#FFD23A", "#FFEC8A", brillo="#FFFBE0", modo="cilv")
TAPA_V = M("#1A5432", "#2A7E48", "#43A85C", "#7FD071", modo="cilv")
POLLO = M("#7A3E0C", "#B0661A", "#D98E2E", "#F2B85A", brillo="#FFE2A0")
ZANAHORIA = M("#A8400E", "#D85E14", "#F7802A", "#FFAA5E", modo="cilh")
PIMENTON = M("#145A2A", "#1E7A3A", "#2EA050", "#6ED07E", brillo="#D8FFD8")
CERAMICA = M("#B8A88E", "#D6C8AE", "#EEE4D0", "#FFF8EC", modo="cilv")
PANKO = M("#B07A1E", "#D49E36", "#EFC25A", "#FFE08E", modo="liso")
CAMARON = M("#B8401E", "#E0642E", "#F78E52", "#FFC08E", brillo="#FFE6D6")
COLA = M("#A82E14", "#D0461E", "#EE6A36", "#FF9A6A", modo="liso")
MASA = M("#CBBFA6", "#E4DAC6", "#F6F0E4", "#FFFFFF", brillo="#FFFFFF")
TEMPURA = M("#A0661A", "#CC8C2A", "#EBB244", "#FFD77A", brillo="#FFF0C0")
DORADO_B = M("#7A4614", "#A0601E", "#C47E30", "#DDA052", modo="liso")
LACA = M("#120C10", "#22181E", "#3A2A30", "#5A4248", brillo="#B89AA2", modo="cilv")
PAPEL = M("#C9B48E", "#E4D3B2", "#F6EBD6", "#FFF8EA", modo="plano")
LINEA_P = M("#8A95AE", "#9FA9C0", "#B4BDD0", "#C9D1E2", modo="liso")
CINTA_R = M("#8E1A22", "#C42A36", "#E8464E", "#FF8A8E", modo="cilv")


def _cubo(L, cx, cy, s):
    L.poli([(cx - s / 2, cy - s * .27), (cx, cy), (cx, cy + s * .58), (cx - s / 2, cy + s * .31)], AZ_IZQ)
    L.poli([(cx, cy), (cx + s / 2, cy - s * .27), (cx + s / 2, cy + s * .31), (cx, cy + s * .58)], AZ_DER)
    L.poli([(cx, cy - s * .54), (cx + s / 2, cy - s * .27), (cx, cy), (cx - s / 2, cy - s * .27)], AZ_ARRIBA)


def azucar(L):
    _cubo(L, 9.5, 20, 13)
    _cubo(L, 22.5, 20, 13)
    _cubo(L, 16, 10.5, 13)
    L.mapa(["j...", "..j.", "....", ".j.."], 13, 5, PAL)
    L.mapa(["j..", "...", "..j"], 5, 22, {**PAL, "j": "#FFFFFF"})
    L.mapa(["..j", "...", "j.."], 23, 23, PAL)


def fruta(L):
    L.elipse_r(13, 14, 10.4, 7.6, -22, LIMON)
    L.elipse_r(3.6, 18.2, 2.2, 1.6, -22, LIMON, borde=False)
    L.elipse_r(22.6, 10, 2.2, 1.6, -22, LIMON, borde=False)
    L.poli([(17, 5.5), (20, 1.5), (26, 1.5), (23.5, 5), (19, 7)], HOJA)
    L.linea([(18.5, 6), (24, 2.2)], VENA, g=1, borde=False)
    for (cx, cy) in ((21, 18), (24.6, 18.2), (19.4, 21.4), (23, 21.6), (26.4, 21.8), (21.2, 25), (24.8, 25.2), (23, 28)):
        L.elipse(cx, cy, 2.1, 2.1, MORA)
    L.mapa(["j.", "jj"], 9, 9, PAL)


def _hoja(L, x0, y0, x1, y1, ancho, mat=HOJA):
    dx, dy = x1 - x0, y1 - y0
    n = math.hypot(dx, dy); px, py = -dy / n, dx / n
    P = []
    for k in range(13):
        t = k / 12
        w = ancho * math.sin(math.pi * t) ** 0.8
        P.append((x0 + dx * t + px * w, y0 + dy * t + py * w))
    for k in range(12, -1, -1):
        t = k / 12
        w = ancho * math.sin(math.pi * t) ** 0.8
        P.append((x0 + dx * t - px * w, y0 + dy * t - py * w))
    L.poli(P, mat, centro=((x0 + x1) / 2, (y0 + y1) / 2), radios=(n / 2, n / 2))
    L.linea([(x0 + dx * .08, y0 + dy * .08), (x0 + dx * .9, y0 + dy * .9)], VENA, g=1.0, borde=False)


def te(L):
    L.linea([(4, 29), (9, 22), (14, 17)], VENA, g=1.6)
    _hoja(L, 14, 17, 29, 3, 5.6)
    _hoja(L, 11, 20, 3, 6, 4.4)
    _hoja(L, 13, 19, 27, 23, 3.8)


def relleno(L):
    L.rect(6, 9, 25, 29, VIDRIO, r=4)
    L.rect(8, 13, 23, 28, DULCE, r=3, borde=False)
    L.rect(7, 4, 24, 9, TAPA, r=2)
    L.mapa(["w.w.w.w.w"], 10, 6, {"w": "#FFD6E6"})
    L.rect(10, 15, 21, 24, M("#D6DCE8", "#EEF1F6", "#FFFFFF", "#FFFFFF", modo="plano"))
    L.mapa([".pp.pp.", "pPPpppp", "pPpppPp", ".ppppp.", "..ppp..", "...p..."], 12, 17, {**PAL, "p": "#EA5BA6", "P": "#F9B6D6"})
    L.mapa(["w", "w", "w", "w", "w", "w", "w"], 8, 11, PAL)


def taiyaki(L):
    L.poli([(23, 16), (30, 9), (31, 15), (30, 23)], TAIYAKI)
    L.elipse(14, 16, 12, 8.6, TAIYAKI)
    L.poli([(11, 8), (16, 4.5), (19, 8.5)], TAIYAKI)
    L.poli([(12, 24), (16, 27.5), (18, 23.5)], TAIYAKI)
    esc = []
    for y in range(11, 23):
        for x in range(12, 24):
            if L.op[y][x] == 1 and ((y % 3 == 0 and x % 3 == (y // 3) % 3) or (y % 3 == 1 and (x + 1) % 3 == (y // 3) % 3)):
                esc.append((x, y))
    L.pix(esc, ESCAMA, borde=False)
    L.elipse(7, 14, 1.8, 1.8, NEGRO)
    L.mapa(["j"], 6, 13, PAL)
    L.linea([(9.5, 10.5), (9.5, 21)], ESCAMA, g=1, borde=False)
    L.mapa(["..YY", ".Y..", "Y..."], 5, 9, {**PAL, "Y": "#FFE2A8"})


def matcha(L):
    L.poli([(2, 14), (28, 14), (25, 25), (19, 28), (11, 28), (5, 25)], CHAWAN)
    L.mapa(["k.k..k.k..k.k", ".g..g...g..g."], 7, 15, {"k": "#2C8A72", "g": "#5FC2A6"})
    L.elipse(15, 13.6, 13.2, 3.4, ESPUMA)
    L.mapa(["G..G...G..G", ".G...G..G..", "..G..G...G."], 9, 12, {"G": "#D8F2A0"})
    L.linea([(21, 2), (27, 9.5)], BAMBU, g=2.6)
    L.poli([(25, 8), (30, 13), (30, 15.5), (27, 15), (23.5, 11)], BAMBU)
    L.mapa(["b...", ".b.b", "..b."], 26, 11, {"b": "#8E6A2A"})


def mora(L):
    _hoja(L, 15, 9, 4, 3, 3.6)
    _hoja(L, 17, 9, 28, 4, 3.6)
    L.linea([(16, 2), (16, 9)], VENA, g=1.4)
    for (bx, by) in ((9.5, 15.5), (22.5, 15.5), (16, 23)):
        for (dx, dy) in ((-2.2, -2.2), (0, -3), (2.2, -2.2), (-3, 0), (0, 0), (3, 0), (-2.2, 2.2), (0, 3), (2.2, 2.2)):
            L.elipse(bx + dx, by + dy, 1.75, 1.75, MORA)
    L.mapa(["j"], 7, 12, PAL); L.mapa(["j"], 20, 12, PAL); L.mapa(["j"], 13, 20, PAL)


def sakura(L):
    cx, cy = 16, 16.5
    for k in range(5):
        a = -math.pi / 2 + k * 2 * math.pi / 5
        L.elipse_r(cx + 7.4 * math.cos(a), cy + 7.4 * math.sin(a), 7.6, 5.2, math.degrees(a), PETALO,
                   centro=(cx + 7.4 * math.cos(a), cy + 7.4 * math.sin(a)), radios=(6.4, 6.4))
    for k in range(5):
        a = -math.pi / 2 + k * 2 * math.pi / 5
        tx, ty = cx + 14.2 * math.cos(a), cy + 14.2 * math.sin(a)
        for (dx, dy) in ((0, 0), (math.cos(a) * -1, math.sin(a) * -1)):
            x, y = int(tx + dx), int(ty + dy)
            if 0 <= x < 32 and 0 <= y < 32:
                L.op[y][x] = -1
        for t in (3.2, 4.6):
            L.mapa(["v"], int(cx + t * math.cos(a)), int(cy + t * math.sin(a)), {"v": "#D9578E"})
    L.elipse(cx, cy, 2.6, 2.6, M("#C98400", "#EFAE10", "#FFD23A", "#FFE989"))
    L.mapa(["J...........J", ".............", ".............", "............."], 1, 0, PAL)
    L.mapa(["j"], 30, 27, PAL); L.mapa(["J"], 1, 29, PAL)


def arroz(L):
    L.elipse(16, 15.2, 13.2, 7.4, ARROZ)
    gr = []
    for y in range(8, 16):
        for x in range(4, 28):
            if L.op[y][x] == 0 and (x * 7 + y * 13) % 11 == 0:
                gr.append((x, y))
    L.pix(gr, M("#AEB9CF", "#C3CCDD", "#D4DBE7", "#E2E7F0", modo="liso"), borde=False)
    L.poli([(1.5, 15), (30.5, 15), (27, 24), (21, 27.5), (11, 27.5), (5, 24)], TAZON_AZUL)
    L.mapa(["w..w..w..w..w..w..w", ".w..w..w..w..w..w.."], 7, 18, {"w": "#D6EEFF"})
    L.rect(11, 27, 21, 29, TAZON_AZUL, r=1)
    L.mapa(["j.", "jj"], 9, 9, PAL)


def nori(L):
    L.poli([(4, 6), (24, 3), (28, 24), (8, 28)], NORI)
    tex = [(x, y) for y in range(32) for x in range(32) if L.op[y][x] == 0 and (x * 7 + y * 11) % 17 in (0, 5)]
    L.pix(tex, M("#21523A", "#26593F", "#2B6045", "#30674B", modo="liso"), borde=False)
    bri = [(x, y) for y in range(32) for x in range(32) if L.op[y][x] == 0 and (x * 5 + y * 13) % 29 == 0]
    L.pix(bri, M("#3E7A58", "#448260", "#4A8A66", "#52946E", modo="liso"), borde=False)
    L.poli([(20, 3.5), (24, 3), (25.6, 13), (19, 9)], NORI_REV)
    L.mapa(["w", ".", "w"], 8, 9, {"w": "#4E8C62"})


def salsas(L):
    L.rect(4, 11, 13, 29, BOTELLA_R, r=3)
    L.poli([(6, 11), (11, 11), (9.5, 6), (7.5, 6)], TAPA_V)
    L.rect(8, 2, 9, 5, TAPA_V)
    L.rect(5, 17, 12, 23, M("#D6DCE8", "#EEF1F6", "#FFFFFF", "#FFFFFF", modo="plano"))
    L.mapa(["..g..", ".rrr.", "rrrrr", ".rrr."], 6, 18, {**PAL, "g": "#2A7E48"})
    L.rect(17, 9, 27, 29, BOTELLA_A, r=3)
    L.poli([(19, 9), (25, 9), (23.5, 4), (20.5, 4)], BOTELLA_R)
    L.rect(21, 1, 23, 3, BOTELLA_R)
    L.mapa(["w", "w", "w", "w", "w"], 5, 13, PAL); L.mapa(["w", "w", "w", "w", "w", "w"], 18, 11, PAL)


def pollo(L):
    L.linea([(19, 19), (25, 25)], HUESO, g=3.2)
    L.elipse(26.2, 27.8, 2.3, 2.3, HUESO); L.elipse(27.8, 26.2, 2.3, 2.3, HUESO)
    L.elipse_r(13, 13, 11, 8.2, 45, POLLO)
    cr = [(x, y) for y in range(32) for x in range(32) if L.op[y][x] == 3 and (x * 3 + y * 5) % 9 == 0]
    L.pix(cr, M("#E8A23E", "#F2B85A", "#FFD27A", "#FFE6A8", modo="liso"), borde=False)
    L.mapa(["jj", "j."], 8, 7, PAL)


def verduras(L):
    L.linea([(5, 27), (19, 9)], ZANAHORIA, g=5.4, centro=(12, 18), radios=(3, 3))
    L.poli([(3.5, 28.5), (5, 25), (7, 27)], ZANAHORIA)
    L.mapa(["o...", ".o..", "..o."], 9, 17, {"o": "#B84A12"})
    L.mapa(["o..", ".o."], 13, 13, {"o": "#B84A12"})
    _hoja(L, 18, 10, 24, 1, 2.4)
    _hoja(L, 19, 11, 28, 6, 2.2)
    L.elipse(22, 21.5, 7.6, 7, PIMENTON)
    L.elipse(19, 22.5, 4, 6, PIMENTON)
    L.rect(21, 13, 23, 15, VENA)
    L.mapa(["jj.", "j.."], 18, 17, PAL)


def empanizado(L):
    L.elipse(16, 13.5, 12, 6.6, PANKO)
    mig = [(x, y) for y in range(32) for x in range(32) if L.op[y][x] == 0 and (x * 13 + y * 7 + (x * y) % 5) % 9 in (0, 4)]
    L.pix(mig, M("#B07A1E", "#C48A28", "#D49E36", "#E6B452", modo="liso"), borde=False)
    mig2 = [(x, y) for y in range(32) for x in range(32) if L.op[y][x] == 0 and (x * 11 + y * 5 + (x * y) % 3) % 10 in (2, 7)]
    L.pix(mig2, M("#FFE08E", "#FFE8A8", "#FFF0C0", "#FFF8DC", modo="liso"), borde=False)
    L.poli([(2, 15), (30, 15), (26, 25), (20, 28), (12, 28), (6, 25)], CERAMICA)
    L.mapa(["s.s.s.s.s.s.s.s", "..............."], 9, 19, {"s": "#C9A070"})
    L.mapa(["t.", "..", ".t"], 27, 6, {"t": "#EFC25A"})
    L.mapa(["t"], 3, 8, {"t": "#EFC25A"})


def camaron(L):
    pts = []
    for k in range(8):
        a = math.radians(200 - k * 31)
        r = 9.5
        cx, cy = 16 + r * math.cos(a), 15 + r * math.sin(a)
        rad = 4.6 - k * 0.36
        pts.append((cx, cy, rad))
    for (cx, cy, rad) in pts[::-1]:
        L.elipse(cx, cy, rad, rad, CAMARON)
    L.poli([(13, 24), (8, 30), (13, 28), (15, 31), (16.5, 25.5)], COLA)
    L.elipse(5.2, 11.2, 1.3, 1.3, NEGRO)
    L.linea([(4, 9), (2, 2), (8, 0.5)], COLA, g=1, borde=False)
    L.linea([(6, 9), (9, 3), (15, 1.5)], COLA, g=1, borde=False)
    L.mapa(["w", "w"], 9, 8, PAL)


def gyoza(L):
    L.poli([(3, 24), (5, 17), (10, 12), (16, 10.5), (22, 12), (27, 17), (29, 24), (16, 26)], MASA)
    L.mapa(["c...c...c...c", ".c...c...c...c", ".c...c...c...c"], 9, 11, {"c": "#C9BCA2"})
    L.mapa(["j..", "jj.", "..."], 8, 15, PAL)
    L.mapa(["w.", ".w"], 2, 27, {"w": "#F6F0E4"})


def _gyoza_dorada(L, x, y, s=1.0):
    L.poli([(x - 9 * s, y + 5 * s), (x - 7 * s, y - 1 * s), (x - 3 * s, y - 4.5 * s), (x, y - 5.5 * s), (x + 4 * s, y - 4.5 * s),
            (x + 8 * s, y - 1 * s), (x + 10 * s, y + 5 * s)], TEMPURA)
    L.poli([(x - 9 * s, y + 4 * s), (x + 10 * s, y + 4 * s), (x + 8.5 * s, y + 6.5 * s), (x - 7.5 * s, y + 6.5 * s)], DORADO_B)


def gyoza_artesanal(L):
    _gyoza_dorada(L, 12, 13, 1.0)
    _gyoza_dorada(L, 18, 22, 1.05)
    L.mapa(["c..c..c", ".c..c.."], 13, 17, {"c": "#B07A1E"})
    L.mapa(["J", ".", "j"], 28, 3, PAL); L.mapa(["j"], 3, 25, PAL)


def camaron_tempura(L):
    L.poli([(22, 7), (26.5, 1), (30.5, 5), (28.5, 9), (25, 10)], COLA)
    L.mapa([".r.", "r.r"], 26, 2, {"r": "#FFB08A"})
    L.elipse_r(14.5, 17, 13.4, 6.6, -42, TEMPURA)
    cr = [(x, y) for y in range(32) for x in range(32) if L.op[y][x] == 1 and (x * 5 + y * 7) % 6 == 0]
    L.pix(cr, M("#FFE6A0", "#FFEEB8", "#FFF4CC", "#FFFAE6", modo="liso"), borde=False)
    cr2 = [(x, y) for y in range(32) for x in range(32) if L.op[y][x] == 1 and (x * 3 + y * 11) % 8 == 0]
    L.pix(cr2, M("#A0661A", "#B47424", "#C4842E", "#D49438", modo="liso"), borde=False)
    L.mapa(["jj", "j."], 9, 13, PAL)


def koshihikari(L):
    L.elipse(16, 14, 12.8, 8.2, ARROZ)
    gr = [(x, y) for y in range(5, 15) for x in range(3, 29) if L.op[y][x] == 0 and (x * 7 + y * 13) % 9 == 0]
    L.pix(gr, M("#AEB9CF", "#C3CCDD", "#D4DBE7", "#E2E7F0", modo="liso"), borde=False)
    L.mapa(["e.....e", ".......", "...e...", "e......"], 12, 7, {"e": "#F2B705"})
    L.poli([(1.5, 15), (30.5, 15), (27, 24), (21, 27.5), (11, 27.5), (5, 24)], LACA)
    L.rect(1, 14, 30, 15, ORO_C)
    L.mapa(["e...e...e...e...e", ".e.e.e.e.e.e.e.e.", "..e...e...e...e.."], 7, 19, {"e": "#EBAE00"})
    L.rect(11, 27, 21, 29, ORO, r=1)
    L.mapa(["j.", "jj"], 8, 8, PAL)
    L.mapa(["J", ".", ".", "j"], 29, 2, PAL); L.mapa(["J"], 2, 3, PAL)


# ------------------------------------------------------------------ Parte 6 (Edgar 13/12): los 5 ingredientes nuevos de los
# platos del menú. Papa y plátano en Edo; café, tapioca y flor de jamaica en la Feria; los 5 comunes.
PAPA = M("#7A4A1E", "#A87038", "#CC9656", "#E8BE80", brillo="#FFF0D0")
PAPA_B = M("#6A3E18", "#93602E", "#B8824A", "#D6A86C")
PLATANO = M("#A86E0C", "#D89E1C", "#F4C838", "#FFE680", brillo="#FFFBE0")
PUNTA = M("#3A2410", "#5A3A1A", "#7A5228", "#9A6C3A", modo="liso")
GRANO = M("#2E180A", "#4E2C14", "#74441E", "#9C6436", brillo="#E8C8A0")
PERLA = M("#100810", "#26182A", "#44304A", "#6E567A", brillo="#FFFFFF")
TAZON = M("#9AA6C2", "#C8D0E2", "#EEF2F8", "#FFFFFF", brillo="#FFFFFF")
TE_LECHE = M("#9A6A3A", "#BE8A56", "#DCAE7A", "#F2D2A6", modo="liso")
PETALO_JAM = M("#5E0820", "#94123A", "#C8245A", "#EE5E8C", brillo="#FFD0DC")
CENTRO_JAM = M("#3A0410", "#5A0A1C", "#7A1428", "#9A2238", modo="liso")


def papa(L):
    # dos papas: una atrás, más chica y más oscura, y una grande adelante, con sus «ojos»
    L.elipse_r(21.5, 11, 8, 6, 18, PAPA_B)
    L.elipse_r(14, 19, 11.2, 8.4, -14, PAPA)
    L.mapa(["k", ".", ".", "."], 9, 15, {"k": "#6A3E18"})
    L.mapa(["kk"], 17, 22, {"k": "#7A4A1E"})
    L.mapa(["k"], 12, 23, {"k": "#7A4A1E"})
    L.mapa(["k"], 20, 16, {"k": "#7A4A1E"})
    L.mapa(["k"], 24, 9, {"k": "#5A3414"})
    L.mapa(["jj", "j."], 8, 13, {"j": "#FFF0D0"})


def platano(L):
    # el plátano maduro: amarillo con pintas negras, curvo como una sonrisa, con sus puntas oscuras
    cx, cy, R = 16, 3.5, 14.5
    def borde(sig):
        P = []
        for k in range(17):
            t = k / 16
            th = math.radians(162 - 144 * t)
            w = 0.6 + 4.6 * math.sin(math.pi * t) ** 0.7
            x, y = cx + R * math.cos(th), cy + R * math.sin(th)
            P.append((x + sig * w * math.cos(th), y + sig * w * math.sin(th)))
        return P
    L.poli(borde(1) + borde(-1)[::-1], PLATANO, centro=(16, 15), radios=(13, 6))
    L.elipse(2.6, 9.2, 1.7, 1.5, PUNTA)
    L.linea([(28.8, 9.4), (30.2, 7.2)], PUNTA, g=1.6)
    L.mapa(["k...", "....", "..k."], 7, 15, {"k": "#3A2410"})
    L.mapa(["kk"], 14, 19, {"k": "#3A2410"})
    L.mapa(["k", "k"], 21, 16, {"k": "#3A2410"})
    L.mapa(["k"], 25, 13, {"k": "#3A2410"})
    L.mapa(["jjj", "...", "..."], 9, 13, {"j": "#FFF8D0"})


def cafe(L):
    # tres granos de café, cada uno con su raya del medio
    for (cx, cy, ang, rx, ry) in ((11, 12, -28, 7.6, 5.4), (21.5, 13.5, 22, 7.2, 5.2), (15.5, 22.5, -6, 7.8, 5.6)):
        L.elipse_r(cx, cy, rx, ry, ang, GRANO)
    for (cx, cy, ang, rx) in ((11, 12, -28, 7.6), (21.5, 13.5, 22, 7.2), (15.5, 22.5, -6, 7.8)):
        a = math.radians(ang); ca, sa = math.cos(a), math.sin(a)
        pts = []
        for k in range(9):
            u = -rx * 0.75 + rx * 1.5 * k / 8
            v = 0.9 * math.sin(math.pi * k / 8)
            pts.append((cx + u * ca - v * sa, cy + u * sa + v * ca))
        L.linea(pts, M("#1A0C04", "#22100A", "#2A140C", "#341A10", modo="liso"), g=1.0, borde=False)
    L.mapa(["jj"], 7, 9, {"j": "#E8C8A0"})
    L.mapa(["jj"], 19, 10, {"j": "#E8C8A0"})
    L.mapa(["jj"], 11, 19, {"j": "#E8C8A0"})


def tapioca(L):
    # el tazón de perlas de tapioca, negras y brillantes, unas encima de otras
    L.elipse(16, 21, 13.2, 8.4, TAZON)
    L.elipse(16, 17.6, 12.2, 4.6, M("#C8D0E2", "#DCE2EE", "#EEF2F8", "#FFFFFF", modo="plano"), borde=False)
    for (cx, cy) in ((9.5, 17.5), (14, 17), (18.5, 17), (23, 17.6), (11.6, 14.4), (16.2, 13.8), (20.8, 14.4), (13.8, 11.2), (18.4, 11)):
        L.elipse(cx, cy, 2.6, 2.6, PERLA)
    for (x, y) in ((9, 16), (13, 16), (18, 16), (22, 16), (11, 13), (15, 12), (20, 13), (13, 10), (17, 10)):
        L.mapa(["j"], x, y, {"j": "#FFFFFF"})


def jamaica(L):
    # la flor de jamaica: 5 pétalos rojos, el centro oscuro y el estambre largo con la punta amarilla
    for k in range(5):
        a = math.radians(-90 + 72 * k + 12)
        L.elipse_r(15 + 7.4 * math.cos(a), 16 + 7.4 * math.sin(a), 6.6, 5.0, math.degrees(a), PETALO_JAM)
    L.elipse(15, 16, 3.4, 3.4, CENTRO_JAM)
    L.linea([(15.5, 15.5), (21, 10), (25, 6.5)], M("#B8143A", "#D82450", "#F04A70", "#FF8AA6", modo="liso"), g=1.2, borde=False)
    L.mapa([".yy", "yYy", ".y."], 24, 4, {"y": "#FFD23A", "Y": "#FFF2A6"})
    L.mapa(["j.", "jj"], 9, 10, {"j": "#FFD0DC"})


def pagina(L):
    L.poli([(5, 2), (22, 2), (27, 7), (27, 30), (5, 30)], PAPEL)
    L.poli([(22, 2), (27, 7), (22, 7)], M("#B8A27C", "#D6C29C", "#E8D8B8", "#F6EBD6", modo="plano"))
    for y in (11, 14, 17, 20):
        L.rect(9, y, 23 if y != 20 else 17, y, LINEA_P, borde=False)
    L.mapa([".pp.pp.", "pPPpppp", "ppppppp", ".ppppp.", "..ppp..", "...p..."], 17, 22, {"p": "#EA5BA6", "P": "#F9B6D6"})
    L.rect(7, 0, 10, 9, CINTA_R)
    L.poli([(7, 9), (10, 9), (10, 12), (8.5, 10.5), (7, 12)], CINTA_R)


DIBUJOS = {"fideos": fideos, "cebollin": cebollin, "huevo": huevo, "maiz": maiz, "tocineta": tocineta, "caldo": caldo,
           "cerdo": cerdo, "naruto": naruto, "caldo-12h": caldo_12h, "chashu": chashu, "huevo-marinado": huevo_marinado,
           "caldo-eterno": caldo_eterno, "fideos-mano": fideos_mano, "cerdo-iberico": cerdo_iberico,
           "azucar": azucar, "fruta": fruta, "leche": leche, "te": te, "relleno-dulce": relleno, "masa-taiyaki": taiyaki,
           "harina-arroz": harina, "matcha": matcha, "mora-silvestre": mora, "sakura-eterna": sakura,
           "arroz": arroz, "nori": nori, "salsas": salsas, "pollo": pollo, "verduras": verduras, "queso": queso,
           "empanizado": empanizado, "camaron": camaron, "masa-gyoza": gyoza, "camaron-tempura": camaron_tempura,
           "gyoza-artesanal": gyoza_artesanal, "arroz-koshihikari": koshihikari,
           "papa": papa, "platano": platano, "cafe": cafe, "tapioca": tapioca, "jamaica": jamaica, "pagina": pagina}


# ------------------------------------------------------------------ versiones neón, dorada y especial (Edgar, 9/12)
def _lum(c):
    return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]


def dorado(im, tipo):
    out = Image.new("RGBA", im.size, (0, 0, 0, 0))
    rampa = [(110, 70, 0), (160, 106, 0), (214, 152, 0), (247, 194, 30), (255, 224, 112), (255, 246, 200)]
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = im.getpixel((x, y))
            if not a:
                continue
            if tipo[y][x] == "contorno":
                out.putpixel((x, y), (74, 46, 4, 255)); continue
            Y = _lum((r, g, b))
            k = sum(1 for c in (60, 105, 150, 192, 228) if Y >= c)
            if tipo[y][x] == "linea":
                k = max(0, k - 2)
            out.putpixel((x, y), rampa[k] + (255,))
    _destellos(out, [(27, 3), (4, 27)], (255, 252, 230), (255, 214, 64))
    return out


def neon(im, tipo):
    W, H = im.size
    out = Image.new("RGBA", im.size, (0, 0, 0, 0))
    tono = {}
    for y in range(H):
        for x in range(W):
            r, g, b, a = im.getpixel((x, y))
            if a and tipo[y][x] in ("relleno", "extra"):
                h, s_, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
                tono[(x, y)] = (h, s_)
    # el color de cada parte: si la parte es de color, su tono; si es clara (huevo, arroz, papel), celeste neón
    def hue_cerca(x, y):
        for d in range(1, 4):
            for vx in range(-d, d + 1):
                for vy in range(-d, d + 1):
                    if (x + vx, y + vy) in tono:
                        return tono[(x + vx, y + vy)]
        return (0.53, 0.0)
    for y in range(H):
        for x in range(W):
            r, g, b, a = im.getpixel((x, y))
            if not a:
                continue
            t = tipo[y][x]
            if t in ("contorno", "linea"):
                h, s_ = hue_cerca(x, y)
                h2, s2 = (h, 0.85) if s_ > 0.42 else (0.53, 0.72)
                c = colorsys.hsv_to_rgb(h2, s2, 1.0)
                c = tuple(round(v * 255) for v in c)
                if t == "contorno":
                    c = mezcla(c, (255, 255, 255), 0.35)
                out.putpixel((x, y), c + (255,))
            else:
                h, s_, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
                c = colorsys.hsv_to_rgb(h, min(1, s_ * 0.9 + 0.1), 0.12 + 0.16 * v)
                out.putpixel((x, y), tuple(round(q * 255) for q in c) + (255,))
    # brillo alrededor del tubo (afuera del dibujo)
    base = out.copy()
    for y in range(H):
        for x in range(W):
            if base.getpixel((x, y))[3]:
                continue
            for vx, vy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                xx, yy = x + vx, y + vy
                if 0 <= xx < W and 0 <= yy < H and tipo[yy][xx] == "contorno":
                    c = base.getpixel((xx, yy))
                    out.putpixel((x, y), c[:3] + (110,)); break
    return out


def especial(im, tipo):
    W, H = im.size
    out = Image.new("RGBA", im.size, (0, 0, 0, 0))
    for y in range(H):
        for x in range(W):
            r, g, b, a = im.getpixel((x, y))
            if not a:
                continue
            if tipo[y][x] == "contorno":
                out.putpixel((x, y), (40, 22, 90, 255)); continue
            Y = _lum((r, g, b)) / 255
            h = ((x + y) / (W + H) * 1.6) % 1.0
            c = colorsys.hsv_to_rgb(h, 0.62 - 0.25 * Y, 0.42 + 0.58 * Y)
            out.putpixel((x, y), tuple(round(v * 255) for v in c) + (255,))
    _destellos(out, [(26, 2), (3, 26), (28, 22)], (255, 255, 255), (255, 240, 150))
    return out


def _destellos(im, lugares, c1, c2):
    for (x, y) in lugares:
        for (dx, dy, c) in ((0, 0, c1), (1, 0, c2), (-1, 0, c2), (0, 1, c2), (0, -1, c2)):
            xx, yy = x + dx, y + dy
            if 0 <= xx < im.width and 0 <= yy < im.height:
                im.putpixel((xx, yy), c + (255,))


def imagen(nombre):
    L = Lienzo(32, 32)
    DIBUJOS[nombre](L)
    col, tipo = L.pintar()
    im = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    for y in range(32):
        for x in range(32):
            if col[y][x] is not None:
                im.putpixel((x, y), col[y][x] + (255,))
    return im, tipo


ZONA = {
    "fideos": "tokio", "cebollin": "tokio", "huevo": "tokio", "maiz": "tokio", "tocineta": "tokio", "caldo": "tokio",
    "cerdo": "tokio", "naruto": "tokio", "caldo-12h": "tokio", "chashu": "tokio", "huevo-marinado": "tokio",
    "caldo-eterno": "tokio", "fideos-mano": "tokio", "cerdo-iberico": "tokio",
    "azucar": "feria", "fruta": "feria", "leche": "feria", "te": "feria", "relleno-dulce": "feria", "masa-taiyaki": "feria",
    "harina-arroz": "feria", "matcha": "feria", "mora-silvestre": "feria", "sakura-eterna": "feria",
    "arroz": "edo", "nori": "edo", "salsas": "edo", "pollo": "edo", "verduras": "edo", "queso": "edo", "empanizado": "edo",
    "camaron": "edo", "masa-gyoza": "edo", "camaron-tempura": "edo", "gyoza-artesanal": "edo", "arroz-koshihikari": "edo",
    "papa": "edo", "platano": "edo", "cafe": "feria", "tapioca": "feria", "jamaica": "feria",
    "pagina": "receta",
}
FONDO = {"tokio": (226, 232, 250), "feria": (253, 230, 241), "edo": (227, 244, 230), "receta": (255, 251, 239)}


def todas():
    """{nombre: {"normal": im, "neon": im, "dorado": im, "especial": im}}"""
    res = {}
    for n in DIBUJOS:
        im, tipo = imagen(n)
        res[n] = {"normal": im, "neon": neon(im, tipo), "dorado": dorado(im, tipo), "especial": especial(im, tipo)}
    return res


def main():
    dest = os.path.join(RAIZ, "assets", "drops")
    os.makedirs(dest, exist_ok=True)
    res = todas()
    for n, v in res.items():
        v["normal"].save(os.path.join(dest, f"ing-{n}.png"), optimize=True)
        if n != "pagina":
            for k in ("neon", "dorado", "especial"):
                v[k].save(os.path.join(dest, f"ing-{n}-{k}.png"), optimize=True)
    if len(sys.argv) > 1:
        os.makedirs(sys.argv[1], exist_ok=True)
        E, T = 5, 32 * 5 + 16
        lista = [n for n in res if n != "pagina"]
        hoja = Image.new("RGB", (4 * T + 190, len(lista) * (T + 6)), (250, 246, 240))
        d = ImageDraw.Draw(hoja)
        f = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 15)
        fondos = {"neon": (20, 18, 46), "dorado": (255, 244, 214), "especial": (240, 236, 250)}
        for i, n in enumerate(lista):
            y0 = i * (T + 6)
            d.text((8, y0 + T // 2), n, fill=TINTA, font=f, anchor="lm")
            for j, k in enumerate(("normal", "neon", "dorado", "especial")):
                x0 = 190 + j * T
                d.rounded_rectangle((x0 + 3, y0 + 3, x0 + T - 3, y0 + T - 3), 10, fill=FONDO[ZONA[n]] if k == "normal" else fondos[k])
                g = res[n][k].resize((32 * E, 32 * E), Image.NEAREST)
                hoja.paste(g, (x0 + 8, y0 + 8), g)
        hoja.save(os.path.join(sys.argv[1], "variantes.png"))
    print(len(res), "dibujos con sus versiones")


if __name__ == "__main__":
    main()
