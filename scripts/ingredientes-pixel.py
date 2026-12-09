#!/usr/bin/env python3
# Dibuja los ingredientes de los drops (y la página de receta) en pixel art, en el mismo estilo de los packs (Edgar, 9/12:
# «los ingredientes no se ven claramente»). Cada uno es un dibujo de 16 × 16 con su propio contorno Azul Noche (se agrega
# solo alrededor de la figura) y sale en assets/drops/ing-<id>.png (18 × 18; en la tablet se agranda sin suavizar).
# Uso: python3 scripts/ingredientes-pixel.py [carpeta para la hoja de vista previa]
# Para cambiar un dibujo: edita sus filas abajo (cada letra es un color de PAL; «.» es vacío). Las filas pueden ser más
# cortas que 16 (se completan con vacío a la derecha). Un dibujo puede tener capas: (x, y, filas), la de después encima.
import math, os, sys
from PIL import Image, ImageDraw, ImageFont

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
N = 16
TINTA = (27, 45, 107)          # Azul Noche #1B2D6B

PAL = {
    "k": TINTA, "w": (255, 255, 255), "c": (255, 246, 230), "C": (228, 214, 190),
    "y": (255, 201, 40), "Y": (255, 232, 140), "u": (214, 156, 0),
    "o": (243, 140, 50), "O": (200, 96, 26), "r": (224, 58, 58), "R": (160, 34, 40),
    "p": (234, 91, 166), "P": (247, 161, 196), "q": (253, 218, 230),
    "m": (240, 138, 138), "M": (196, 86, 86),
    "b": (122, 70, 40), "B": (178, 108, 58), "t": (230, 178, 84), "T": (247, 226, 178),
    "g": (46, 158, 91), "G": (142, 208, 129), "h": (24, 70, 46), "H": (52, 112, 76),
    "s": (47, 178, 232), "S": (168, 221, 245), "z": (31, 111, 184),
    "v": (122, 63, 192), "V": (186, 150, 236), "d": (70, 32, 84), "D": (112, 58, 130),
    "n": (150, 160, 180), "N": (214, 219, 230),
    "e": (240, 176, 0), "E": (255, 228, 140),
    "f": (250, 96, 40), "F": (255, 206, 60),
    # sin contorno (vapor, raíces, brillos)
    "l": (168, 182, 210), "L": (226, 208, 176), "j": (255, 255, 255), "J": (255, 214, 64), "i": (196, 160, 240),
}
SIN_CONTORNO = set("lLjJik")


def capa(filas, x=0, y=0):
    return (x, y, filas)


# ------------------------------------------------------------------ dibujos hechos con cuentas (espirales, flores, bayas)
def vacio():
    return [["."] * N for _ in range(N)]


def espiral(cx, cy, r_max, vueltas, letra_linea, letra_fondo, letra_borde, borde_dentado=False):
    g = vacio()
    for y in range(N):
        for x in range(N):
            d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
            if d <= r_max:
                g[y][x] = letra_fondo
                if d > r_max - 1.1:
                    g[y][x] = letra_borde
    # la espiral: r = a·θ, de adentro hacia afuera
    a = (r_max - 1.6) / (vueltas * 2 * math.pi)
    t = 0.0
    while t < vueltas * 2 * math.pi:
        r = a * t
        x, y = cx + r * math.cos(t), cy + r * math.sin(t)
        xi, yi = int(math.floor(x)), int(math.floor(y))
        if 0 <= xi < N and 0 <= yi < N and g[yi][xi] != ".":
            g[yi][xi] = letra_linea
        t += 0.02
    if borde_dentado:   # bordes ondulados (naruto): muescas en el borde
        for k in range(16):
            ang = k * 2 * math.pi / 16
            x, y = cx + (r_max - 0.3) * math.cos(ang), cy + (r_max - 0.3) * math.sin(ang)
            xi, yi = int(math.floor(x)), int(math.floor(y))
            if k % 2 == 0 and 0 <= xi < N and 0 <= yi < N:
                g[yi][xi] = "."
    return ["".join(f) for f in g]


def flor():
    g = vacio()
    cx, cy = 8.0, 8.2
    for k in range(5):
        ang = -math.pi / 2 + k * 2 * math.pi / 5
        px, py = cx + 3.9 * math.cos(ang), cy + 3.9 * math.sin(ang)
        for y in range(N):
            for x in range(N):
                if math.hypot(x + 0.5 - px, y + 0.5 - py) <= 3.15:
                    g[y][x] = "P"
        # la muesca de la punta de cada pétalo
        tx, ty = cx + 6.9 * math.cos(ang), cy + 6.9 * math.sin(ang)
        g[int(ty)][int(tx)] = "."
        # la vena del pétalo, del centro hacia afuera
        for s in (2.4, 3.4):
            vx, vy = cx + s * math.cos(ang), cy + s * math.sin(ang)
            g[int(vy)][int(vx)] = "p"
    for y in range(N):
        for x in range(N):
            d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
            if d <= 1.9:
                g[y][x] = "y"
            if d <= 0.9:
                g[y][x] = "e"
    return ["".join(f) for f in g]


def huevo_partido():
    g = vacio()
    cx, cy = 8.0, 8.4
    for y in range(N):
        for x in range(N):
            dy = y + 0.5 - cy
            a = 5.4 if dy > -1 else 5.4 - 0.22 * (-1 - dy)   # más angosto arriba
            if ((x + 0.5 - cx) / a) ** 2 + (dy / 7.1) ** 2 <= 1:
                g[y][x] = "c"
    for y in range(N):
        for x in range(N):
            if g[y][x] == "c" and any(not (0 <= x + vx < N and 0 <= y + vy < N) or g[y + vy][x + vx] == "."
                                      for vx, vy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                g[y][x] = "B"
    for y in range(N):
        for x in range(N):
            d = math.hypot(x + 0.5 - 8.0, y + 0.5 - 9.4)
            if d <= 3.3:
                g[y][x] = "O"
            if d <= 2.5:
                g[y][x] = "o"
            if d <= 1.4:
                g[y][x] = "y"
    g[8][6] = "Y"; g[3][6] = "w"; g[4][5] = "w"
    return ["".join(f) for f in g]


def bayas(centros, r=3.1):
    g = vacio()
    for (cx, cy) in centros:
        antes = [fila[:] for fila in g]
        for y in range(N):
            for x in range(N):
                d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
                if d <= r and d > r - 1.0 and antes[y][x] not in ".k":
                    g[y][x] = "k"   # se monta sobre otra baya: la raya que las separa
                    continue
                if d <= r:
                    # drupas: puntos claros y oscuros alternados
                    g[y][x] = "D" if (x + y) % 2 == 0 else "d"
                    if d <= r and (x + 0.5 - cx) < -0.6 and (y + 0.5 - cy) < -0.6 and (x + y) % 2 == 0:
                        g[y][x] = "V"
    return ["".join(f) for f in g]


# ------------------------------------------------------------------ los dibujos
DIBUJOS = {
    # ---------------- Tokio
    "fideos": [capa([
        "................",
        "..BBBBBBBBBBBBBB",
        "..bbbbbbbbbbbbbb",
        "................",
        "BBBBBBBBBBBBBB..",
        "bbbbbbbbbbbbbb..",
        "...Yy..Yy..Yy...",
        "...Yy..Yy..Yy...",
        "....Yy..Yy..Yy..",
        "....Yy..Yy..Yy..",
        "...Yy..Yy..Yy...",
        "...Yy..Yy..Yy...",
        "....Yy..Yy..Yy..",
        "....Yy..Yy......",
        "...Yy...........",
        "................",
    ])],
    "cebollin": [capa([
        "..g....g........",
        "..gG..Gg........",
        "...gGGg.........",
        "...gGGg.........",
        "...gGGg.........",
        "...gGGg.........",
        "...GGGG.........",
        "...GwwG.........",
        "...wwwC.....GGG.",
        "...wwwC....GgggG",
        "...wwwC....Gg.gG",
        "...wwwC....Gg.gG",
        "...CwwC....GgggG",
        "....wC......GGG.",
        "...L.L.L........",
        "..L..L..L.......",
    ])],
    "huevo": [capa([
        "................",
        "......cccc......",
        ".....cwwccc.....",
        "....cwwccccc....",
        "....cwcccccC....",
        "...cwccccccCc...",
        "...cccccccccC...",
        "..cccccccccccC..",
        "..ccccccccccCC..",
        "..ccccccccccCC..",
        "..cccccccccCCC..",
        "...cccccccCCC...",
        "...CccccCCCCC...",
        "....CCCCCCCC....",
        "......CCCC......",
        "................",
    ])],
    "maiz": [capa([
        "......yyy.......",
        ".....yYyYy......",
        ".....yuyuy......",
        ".....yYyYy......",
        ".....yuyuy......",
        ".....yYyYy......",
        "...g.yuyuy.g....",
        "...gGyYyYyGg....",
        "..gGgyuyuygGg...",
        "..gGgyYyYygGg...",
        ".gGg.gyuyg.gGg..",
        ".gG..ggyggg.Gg..",
        ".g...gGggGg..g..",
        ".....gGgGgG.....",
        "......gGgG......",
        ".......bb.......",
    ])],
    "tocineta": [capa([
        "................",
        "................",
        "MM......MM......",
        "qqMM..MMqqMM..MM",
        "MMqqMMqqMMqqMMqq",
        "RRMMqqMMRRMMqqMM",
        "..RRMMRR..RRMMRR",
        "....RR......RR..",
        "................",
        "MM......MM......",
        "qqMM..MMqqMM..MM",
        "MMqqMMqqMMqqMMqq",
        "RRMMqqMMRRMMqqMM",
        "..RRMMRR..RRMMRR",
        "....RR......RR..",
        "................",
    ])],
    "caldo": [capa([
        "................",
        "...l...l...l....",
        "....l...l...l...",
        "...l...l...l....",
        "....l...l...l...",
        "................",
        "..SSSSSSSSSSSS..",
        "..StTtTtTtTtTS..",
        "zzSSSSSSSSSSSSzz",
        "z.sSsssssssssz.z",
        "..sSsssssssssz..",
        "..sSsssssssssz..",
        "..sSsssssssssz..",
        "..sssssssssssz..",
        "...zzzzzzzzzz...",
        "................",
    ])],
    "cerdo": [capa([
        "................",
        ".ww.............",
        "wwww............",
        "wwwwwMMM........",
        ".wwMmmmmMM......",
        "...MmqqmmmMM....",
        "...mqqmmmmmmM...",
        "...mqmmmmmmmmM..",
        "...mmmmmmmmmmM..",
        "....mmmmmmmmmM..",
        ".....mmmmmmmMM..",
        "......MmmmmMMww.",
        ".......MMMMMwwww",
        "............wwww",
        ".............ww.",
        "................",
    ])],
    "naruto": [capa(espiral(8, 8, 7.2, 2.2, "p", "w", "w", borde_dentado=True))],
    "caldo-12h": [capa([
        "................",
        "...l...l...l....",
        "....l...l...l...",
        "...l...l...l....",
        "................",
        "..TTTTTTTTTTTT..",
        "..TBbBbBbBbBbT..",
        "ttTTTTTTTTTTTTtt",
        "t.tTtttttttttb.t",
        "..tTtttttttttb..",
        "..tTtttttttttb..",
        "..tTtttttttttb..",
        "..ttttttttttbb..",
        "...bbbbbbbbbb...",
        "................",
        "................",
    ]), capa([
        "..kkk..",
        ".kwwwk.",
        "kwwkwwk",
        "kwwkwwk",
        "kwwkkwk",
        ".kwwwk.",
        "..kkk..",
    ], 9, 9)],
    "chashu": [capa(espiral(8, 9.6, 6.4, 1.8, "q", "m", "b")), capa([
        ".......F........",
        "......FfF.......",
        ".....FffF.F.....",
        "....FfrfFFfF....",
    ], 0, 0)],
    "huevo-marinado": [capa(huevo_partido())],
    "caldo-eterno": [capa([
        "J...........J...",
        "...i..i..i......",
        "..i..i..i.......",
        "...i..i..i...j..",
        ".j..............",
        "..EEEEEEEEEEEE..",
        "..EvVvVvVvVvVE..",
        ".eEEEEEEEEEEEEe.",
        ".eeeeeeVVeeeeee.",
        "..eeeeVjVveeee..",
        "..eeeVVVVvveee..",
        "...eeevvvvdee...",
        "....eeevvdeee...",
        "......eede......",
        ".....eEEEee.....",
        "................",
    ])],
    "fideos-mano": [capa([
        "J.............j.",
        "....EeEeEeEe....",
        "....EeEeEeEe....",
        "....EeEeEeEe....",
        "....EeEeEeEe..J.",
        "...EeEeEeEeEe...",
        "..rrRrrrrrrRrr..",
        ".rrprrRrrRrrprr.",
        "..rrRrrrrrrRrr..",
        "...EeEeEeEeEe...",
        "...EeEeEeEeEe...",
        "..EeEeEeEeEeEe..",
        "..EeEeEeEeEeEe..",
        ".EeEeEeEeEeEeEe.",
        ".EeEeEeEeEeEeEe.",
        "................",
    ])],
    "cerdo-iberico": [capa([
        "............bb..",
        "...........bbbb.",
        "...........bbb..",
        "..........tBb...",
        ".........tBB....",
        "........tBBB....",
        ".......tBBBB....",
        "......tBBBBB....",
        ".....tBBBBBB....",
        "....tBBBBBBB....",
        "...RRRBBBBBB....",
        "..RrqRRBBBBB....",
        "..RrrrqRBBB.....",
        "..RqrrrRBB......",
        "...RRRRRB.......",
        "................",
    ]), capa(["J"], 1, 4), capa(["j"], 14, 9), capa(["J"], 3, 1)],
    # ---------------- Feria
    "azucar": [capa([
        "................",
        "....wwwwwww.....",
        "....wjwwwwN.....",
        "....wwwwwwN.....",
        "....wwwjwwN.....",
        "....wwwwwwN.....",
        "....wwwwwwN.....",
        "....NNNNNNN.....",
        "................",
        "wwwwwww.wwwwwww.",
        "wjwwwwN.wwwwjwN.",
        "wwwwwwN.wwwwwwN.",
        "wwwjwwN.wjwwwwN.",
        "wwwwwwN.wwwwwwN.",
        "wwwwwwN.wwwwwwN.",
        "NNNNNNN.NNNNNNN.",
    ])],
    "fruta": [capa([
        "................",
        "......gg........",
        ".....gGGg.......",
        "......gGg.......",
        "...yyyyy........",
        "..yYYyyyyy......",
        ".yYyyyyyyyy.....",
        "yyyyyyyyyyyu....",
        "yyyyyyyyyyuu....",
        ".yyyyyyyyuu.....",
        "..uyyyyuuu......",
        "...uuuuu........",
    ]), capa(bayas([(11.6, 11.6)], 3.6))],
    "leche": [capa([
        "................",
        ".......NN.......",
        "......wwwN......",
        ".....wwwwwN.....",
        "....wwwwwwwN....",
        "....NNNNNNNN....",
        "....wwwwwwwN....",
        "....wssssssN....",
        "....wssjsssN....",
        "....wssjjssN....",
        "....wsjjjjsN....",
        "....wsjjjjsN....",
        "....wssjjssN....",
        "....wssssssN....",
        "....wwwwwwwN....",
        "....NNNNNNNN....",
    ])],
    "te": [capa([
        "................",
        "..........ggg...",
        "........ggGGGg..",
        ".......gGGGGGg..",
        "......gGGhGGg...",
        ".....gGGhGGg....",
        ".....gGhGGg.....",
        "....gGhGGg......",
        "....ghGGg.......",
        "....hgg.........",
        "...h....ggg.....",
        "...h...gGGGg....",
        "..h...gGhGGg....",
        "..h..gGhGgg.....",
        ".h...ghgg.......",
        ".h...hh.........",
    ])],
    "relleno-dulce": [capa([
        "................",
        "....pppppppp....",
        "...pPPPPPPPPp...",
        "...pppppppppp...",
        "....NNNNNNNN....",
        "...SbbbbbbbbS...",
        "...SbBbbbbbbS...",
        "...SbBwwwwbbS...",
        "...SbBwpPwbbS...",
        "...SbBwppwbbS...",
        "...SbBwwwwbbS...",
        "...SbbbbbbbbS...",
        "...SbbbbbbbbS...",
        "....SSSSSSSS....",
        "................",
        "................",
    ])],
    "masa-taiyaki": [capa([
        "................",
        "................",
        "................",
        "....tttttt......",
        "..ttTTTTTTtt...t",
        ".tTTkTTTTTTTt.tt",
        "tTTTTTBTBTBTTttt",
        "tTTTTBTBTBTBTttt",
        "tTTTTTBTBTBTTttt",
        ".tTTTTTTTTTTt.tt",
        "..ttTTTTTTtt...t",
        "....tttttt......",
        "................",
        "................",
        "................",
        "................",
    ], 0, 1)],
    "harina-arroz": [capa([
        "................",
        "......B..B......",
        ".......BB.......",
        "......cccc......",
        ".....ccccccC....",
        "....cccccccCC...",
        "...ccckckckcC...",
        "...cccckkkccC...",
        "...ccckkkkkcC...",
        "...cccckkkccC...",
        "...ccckckckcC...",
        "...cccccccccC...",
        "...CcccccccCC...",
        "....CCCCCCCC....",
        "................",
        "................",
    ])],
    "matcha": [capa([
        "................",
        "............TT..",
        "...........TT...",
        "..........TTt...",
        ".........tTTt...",
        "..GGGGGGGTtTtt..",
        ".GgGGgGGGgGtt...",
        "bbbbbbbbbbbbb...",
        ".bBbbbbbbbbbb...",
        ".bBbbbbbbbbbb...",
        "..bBbbbbbbbb....",
        "...bbbbbbbb.....",
        ".....bbbb.......",
        "................",
        "................",
        "................",
    ], 1, 1)],
    "mora-silvestre": [capa([
        ".....gg.........",
        "...ggGGg..gg....",
        "..gGGhGGggGGg...",
        "...ggGGGgGhGg...",
        ".....ggggggg....",
    ], 1, 0), capa(bayas([(5.2, 9.0), (10.8, 9.0), (8.0, 12.6)], 3.1))],
    "sakura-eterna": [capa(flor()), capa(["J"], 0, 0), capa(["j"], 15, 2), capa(["j"], 1, 13), capa(["J"], 14, 14)],
    # ---------------- Edo
    "arroz": [capa([
        "................",
        "................",
        "................",
        "....wwwwwwww....",
        "..wwwwNwwwwwww..",
        ".wwNwwwwwNwwwww.",
        ".wwwwwNwwwwwNww.",
        "sSSSSSSSSSSSSSSs",
        "sSsssssssssssssz",
        ".sssjssjssjsssz.",
        "..ssssssssssssz.",
        "...sssssssssz...",
        "....zzzzzzzz....",
        "......zzzz......",
        "................",
        "................",
    ])],
    "nori": [capa([
        "................",
        "..hhhhhhhhhGG...",
        "..hHhhHhhhhgGG..",
        "..hhhHhhhhhggGG.",
        "..hHhhhhHhhhggg.",
        "..hhhhHhhhhHhhh.",
        "..hhHhhhhhhhhhh.",
        "..hhhhhHhhHhhhh.",
        "..hHhhhhhhhhhhh.",
        "..hhhHhhhHhhhhh.",
        "..hhhhhhhhhhHhh.",
        "..hHhhHhhhhhhhh.",
        "..hhhhhhhHhhhhh.",
        "..hhhhhhhhhhhhh.",
        "................",
        "................",
    ])],
    "salsas": [capa([
        "................",
        ".....g..........",
        "....ggg......r..",
        "....ggg.....rrr.",
        "....rrr.....rrr.",
        "...rrrrr...yyyyy",
        "...rRrrr...yYyyy",
        "...rRwwr...yYyyy",
        "...rRwwr...yYkyy",
        "...rRrrr...yYyyy",
        "...rRrrr...yYyyy",
        "...rrrrr...yyyyy",
        "...RRRRR...uuuuu",
        "................",
        "................",
        "................",
    ], 0, 1)],
    "pollo": [capa([
        "................",
        "....tttt........",
        "...tTTtttt......",
        "..tTTtttttt.....",
        "..tTttttttttt...",
        "..ttttttttttBt..",
        "...ttttttttBBt..",
        "....tttttttBB...",
        ".....tttttBB....",
        "......BBBBww....",
        "..........wwww..",
        "...........wwww.",
        "...........www..",
        "................",
        "................",
        "................",
    ], 0, 1)],
    "verduras": [capa([
        "..........g.g...",
        "...........gg.g.",
        "..........gGgg..",
        ".........ooog...",
        "........oOoo....",
        ".......oOoo.....",
        "......oOoo......",
        ".....oOoo.......",
        "....oOoo........",
        "...oOoo.........",
        "..oOoo..........",
        "..ooo...........",
        "..o.............",
    ]), capa([
        "...h...",
        "..ghg..",
        ".gGggg.",
        "gGgggGg",
        "gGggggg",
        "gGgggGg",
        ".gggGg.",
        "..ggg..",
    ], 8, 8)],
    "queso": [capa([
        "................",
        "................",
        "..........yyy...",
        "........yyYYy...",
        "......yyYYYYy...",
        "....yyYYYYYYy...",
        "..yyYYYYYYYYy...",
        "yyyyyyyyyyyyy...",
        "yyuyyyyyyuyyy...",
        "yuuuyyyyuuuyy...",
        "yyuyyyyyyuyyy...",
        "yyyyyuyyyyyyy...",
        "yyyyuuuyyyyyy...",
        "uuuuuuuuuuuuu...",
        "................",
        "................",
    ], 1, 0)],
    "empanizado": [capa([
        "................",
        "..........t.....",
        "....T.........u.",
        "......tutTt.....",
        "....tTtutTtTu...",
        "...tTutTtuTtTt..",
        "..tTtuTtTtuTtTt.",
        "CccccccccccccccC",
        ".CccccccccccccC.",
        "..CccccccccccC..",
        "...CCCCCCCCCC...",
        "....CCCCCCCC....",
        "................",
        "................",
        "................",
        "................",
    ], 0, 2)],
    "camaron": [capa([
        "................",
        "......ooooo.....",
        "....ooqoqoOo....",
        "...oqoqoqoOOk...",
        "..oqoqoOOO.kO...",
        "..oqoOO......O..",
        ".ooqO........O..",
        ".oqoO...........",
        ".oqoO...........",
        ".ooqoO..........",
        "..oqoOO.........",
        "..rooqoO........",
        "..rr..oqo.......",
        ".rRr...oo.......",
        ".rr.............",
        "................",
    ], 1, 0)],
    "masa-gyoza": [capa([
        "................",
        "................",
        "................",
        "................",
        "......c.c.c.....",
        ".....cCcCcCc....",
        "....cccCcCccc...",
        "...cccccccccCc..",
        "..ccccccccccccC.",
        "..cccccccccccCC.",
        "..ccccccccccCCC.",
        "...CCCCCCCCCCC..",
        "................",
    ])],
    "langostino": [capa([
        "r..............r",
        ".r............r.",
        "..r..........r..",
        "...r..rrrr..r...",
        "....rrrRRrrr....",
        "...rRkrrrrkRr...",
        "...rrrrrrrrrr...",
        "..rR.rrrrrr.Rr..",
        ".rR..rRrrRr..Rr.",
        ".R...rrrrrr...R.",
        ".....rRrrRr.....",
        ".....rrrrrr.....",
        "......rRRr......",
        "......rrrr......",
        ".....rr..rr.....",
        "....rr....rr....",
    ])],
    "gyoza-artesanal": [capa([
        "...T.T.T....",
        "..TtTtTtT...",
        ".TTTTTTTTt..",
        "TTTTTTTTTTt.",
        "TTTTTTTTTTt.",
        "BBBBBBBBBBB.",
        ".bbbbbbbbb..",
    ], 0, 3), capa([
        "....k.k.k....",
        "...kTkTkTk...",
        "..kTtTtTtTk..",
        ".kTTTTTTTTtk.",
        "kTTTTTTTTTTtk",
        "kTTTTTTTTTTtk",
        "kBBBBBBBBBBBk",
        ".kbbbbbbbbbk.",
        "..kkkkkkkkk..",
    ], 3, 7), capa(["J"], 14, 2), capa(["j"], 12, 0)],
    "arroz-koshihikari": [capa([
        "..........EeE...",
        ".........EeE.e..",
        "........EeE.Ee..",
        "......Ee.eEeE...",
        ".....EeE.gEe....",
        "....Ee..gEe.....",
        "...EeE.gEe......",
        "......g.........",
        ".....g..........",
        "....g...........",
        "...g............",
        "..g.............",
    ], 1, 1), capa(["J"], 1, 1), capa(["j"], 14, 9), capa(["J"], 10, 13)],
    # ---------------- la página de receta
    "pagina": [capa([
        "................",
        "...rr...........",
        "...rrccccccC....",
        "...rrcccccccC...",
        "...rrccccccCCC..",
        "...rrnnnnnnccc..",
        "...rrccccccccc..",
        "...rrnnnnnnncc..",
        "...rcccccccccc..",
        "...cnnnnnnnccc..",
        "...cccccccppcc..",
        "...cnnnnnppppc..",
        "...ccccccpppcc..",
        "...cccccccpccc..",
        "...cccccccccccc.",
        "....CCCCCCCCCC..",
    ])],
}

ZONA = {
    "fideos": "tokio", "cebollin": "tokio", "huevo": "tokio", "maiz": "tokio", "tocineta": "tokio", "caldo": "tokio",
    "cerdo": "tokio", "naruto": "tokio", "caldo-12h": "tokio", "chashu": "tokio", "huevo-marinado": "tokio",
    "caldo-eterno": "tokio", "fideos-mano": "tokio", "cerdo-iberico": "tokio",
    "azucar": "feria", "fruta": "feria", "leche": "feria", "te": "feria", "relleno-dulce": "feria", "masa-taiyaki": "feria",
    "harina-arroz": "feria", "matcha": "feria", "mora-silvestre": "feria", "sakura-eterna": "feria",
    "arroz": "edo", "nori": "edo", "salsas": "edo", "pollo": "edo", "verduras": "edo", "queso": "edo", "empanizado": "edo",
    "camaron": "edo", "masa-gyoza": "edo", "langostino": "edo", "gyoza-artesanal": "edo", "arroz-koshihikari": "edo",
    "pagina": "receta",
}
FONDO = {"tokio": (226, 232, 250), "feria": (253, 230, 241), "edo": (227, 244, 230), "receta": (255, 251, 239)}


def componer(nombre):
    g = vacio()
    for (dx, dy, filas) in DIBUJOS[nombre]:
        for y, fila in enumerate(filas):
            if len(fila) > N:
                raise SystemExit(f"{nombre}: la fila {y} tiene {len(fila)} letras (máximo {N})")
            for x, ch in enumerate(fila):
                if ch == ".":
                    continue
                if ch not in PAL:
                    raise SystemExit(f"{nombre}: la letra «{ch}» (fila {y}) no está en PAL")
                if 0 <= dy + y < N and 0 <= dx + x < N:
                    g[dy + y][dx + x] = ch
    return g


def contorno(g):
    # lienzo de 18 × 18 con el dibujo en (1, 1); el contorno va en los vacíos que tocan (arriba, abajo, a los lados) la figura
    M = N + 2
    c = [["."] * M for _ in range(M)]
    for y in range(N):
        for x in range(N):
            c[y + 1][x + 1] = g[y][x]
    out = [fila[:] for fila in c]
    for y in range(M):
        for x in range(M):
            if c[y][x] != ".":
                continue
            for (vx, vy) in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                xx, yy = x + vx, y + vy
                if 0 <= xx < M and 0 <= yy < M and c[yy][xx] not in "." and c[yy][xx] not in SIN_CONTORNO:
                    out[y][x] = "k"
                    break
    return out


def imagen(nombre):
    c = contorno(componer(nombre))
    im = Image.new("RGBA", (N + 2, N + 2), (0, 0, 0, 0))
    for y, fila in enumerate(c):
        for x, ch in enumerate(fila):
            if ch != ".":
                im.putpixel((x, y), PAL[ch] + (255,))
    return im


def main():
    dest = os.path.join(RAIZ, "assets", "drops")
    os.makedirs(dest, exist_ok=True)
    ims = {}
    for nombre in DIBUJOS:
        ims[nombre] = imagen(nombre)
        ims[nombre].save(os.path.join(dest, f"ing-{nombre}.png"), optimize=True)
    if len(sys.argv) > 1:
        # hoja de vista previa: cada dibujo ×6 sobre el fondo de su zona, con su nombre
        os.makedirs(sys.argv[1], exist_ok=True)
        E, CW, CH, COLS = 6, 150, 160, 8
        filas = (len(ims) + COLS - 1) // COLS
        hoja = Image.new("RGB", (COLS * CW, filas * CH), (250, 246, 240))
        d = ImageDraw.Draw(hoja)
        try:
            fuente = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 14)
        except OSError:
            fuente = ImageFont.load_default()
        for i, (nombre, im) in enumerate(ims.items()):
            x0, y0 = (i % COLS) * CW, (i // COLS) * CH
            d.rounded_rectangle((x0 + 6, y0 + 6, x0 + CW - 6, y0 + CW - 18), 10, fill=FONDO[ZONA[nombre]], outline=TINTA, width=2)
            g = im.resize(((N + 2) * E, (N + 2) * E), Image.NEAREST)
            hoja.paste(g, (x0 + (CW - g.width) // 2, y0 + 10), g)
            d.text((x0 + CW // 2, y0 + CH - 14), nombre, fill=TINTA, font=fuente, anchor="mm")
        hoja.save(os.path.join(sys.argv[1], "ingredientes-pixel.png"))
    print(f"{len(ims)} dibujos en {dest}")


if __name__ == "__main__":
    main()
