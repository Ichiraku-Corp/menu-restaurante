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


PLATOS = {"ramen-shoyu": ramen_shoyu, "matcha-latte": matcha_latte, "okonomiyaki": okonomiyaki}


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
    if len(sys.argv) > 1:
        os.makedirs(sys.argv[1], exist_ok=True)
        E = 8
        hoja = Image.new("RGB", (len(hechos) * (N * E + 16) + 16, N * E + 32), (250, 246, 240))
        for i, im in enumerate(hechos):
            g = im.resize((N * E, N * E), Image.NEAREST)
            hoja.paste(g, (16 + i * (N * E + 16), 16), g)
        hoja.save(os.path.join(sys.argv[1], "platos.png"))
    print(len(hechos), "platos")


if __name__ == "__main__":
    main()
