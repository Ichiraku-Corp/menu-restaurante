#!/usr/bin/env python3
# Dibuja en pixel art (32 × 32) las dos mejoras de la expendedora (Edgar, 9/12): la «Mochila más grande» (+4 espacios en
# la mochila) y el «Espacio del bolso» (+1 espacio para objetos). El mismo estilo de los ingredientes: color con sombra y
# contorno azul noche. Salen en assets/drops/mejora-mochila.png y mejora-bolso.png.
# Uso: python3 scripts/mejoras-pixel.py [carpeta para la vista previa]
import os, sys
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pixel import Lienzo, M  # noqa: E402

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")

ROSA = M("#A8306E", "#D04C93", "#EA6FAE", "#F7A8CF", brillo="#FFE3F1")
ROSA_T = M("#8E2A60", "#B83A7E", "#D9579B", "#EF7DB6", modo="plano")
NOCHE = M("#13204F", "#1B2D6B", "#2A438F", "#4561B5", modo="cilv")
NOCHE_P = M("#13204F", "#1B2D6B", "#2A438F", "#4561B5", modo="plano")
SACO = M("#B8946A", "#D6B88E", "#EEDBB8", "#FBF0DA", brillo="#FFFFFF")
SACO_T = M("#A8845A", "#C9A878", "#E2C99E", "#F2E2C4", modo="plano")
PAL = {"y": "#FFC928", "Y": "#FFE989", "o": "#D99600", "w": "#FFFFFF", "p": "#EA5BA6", "P": "#F9B6D6", "k": "#1B2D6B"}


def mochila(L):
    # las correas de atrás, el asa, el cuerpo, la tapa, el bolsillo de adelante y la hebilla con la estrella
    L.rect(3, 11, 5, 27, NOCHE, r=1)
    L.rect(26, 11, 28, 27, NOCHE, r=1)
    L.linea([(12, 8), (12, 4), (14, 2), (17, 2), (19, 4), (19, 8)], NOCHE_P, g=1.6)
    L.rect(5, 7, 26, 30, ROSA, r=6)
    L.rect(6, 7, 25, 15, ROSA_T, r=5)
    L.rect(9, 18, 22, 28, ROSA_T, r=3)
    L.rect(10, 19, 21, 20, M("#D9579B", "#EF7DB6", "#F9B6D6", "#FDE3F0", modo="plano"), borde=False)
    L.rect(14, 13, 17, 19, NOCHE_P, r=1)
    L.mapa(["..y..", ".yYy.", "yyYyy", ".yoy.", ".y.y."], 13, 14, PAL)
    L.mapa(["w.", "ww", "w."], 8, 9, PAL)


def bolso(L):
    # la boca fruncida, el cuello atado con la cinta rosada (y su lazo), el saco y la estrella del frente
    L.poli([(8, 4), (24, 4), (21, 10), (11, 10)], SACO_T)
    L.elipse(16, 21, 11, 9.5, SACO)
    L.poli([(11, 9), (21, 9), (24, 14), (8, 14)], SACO)
    L.rect(10, 10, 22, 12, ROSA_T, r=1)
    L.mapa(["pp...pp", "pPp.pPp", ".ppppp.", "..ppp..", ".pp.pp.", "pp...pp"], 18, 9, PAL)
    L.mapa(["...y...", "..yYy..", "yyyYyyy", ".yyYyy.", "..yoy..", ".yy.yy.", "yy...yy"], 13, 18, PAL)
    L.mapa(["k.k.k.k"], 12, 6, PAL)
    L.mapa(["w", "ww", "w"], 9, 16, PAL)


DIBUJOS = {"mochila": mochila, "bolso": bolso}


def imagen(nombre):
    L = Lienzo(32, 32)
    DIBUJOS[nombre](L)
    col, _ = L.pintar()
    im = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    for y in range(32):
        for x in range(32):
            if col[y][x] is not None:
                im.putpixel((x, y), col[y][x] + (255,))
    return im


def main():
    dest = os.path.join(RAIZ, "assets", "drops")
    os.makedirs(dest, exist_ok=True)
    ims = {n: imagen(n) for n in DIBUJOS}
    for n, im in ims.items():
        im.save(os.path.join(dest, f"mejora-{n}.png"), optimize=True)
    if len(sys.argv) > 1:
        os.makedirs(sys.argv[1], exist_ok=True)
        E = 10
        hoja = Image.new("RGB", (len(ims) * (32 * E + 20) + 20, 32 * E + 40), (250, 246, 240))
        for i, im in enumerate(ims.values()):
            g = im.resize((32 * E, 32 * E), Image.NEAREST)
            hoja.paste(g, (20 + i * (32 * E + 20), 20), g)
        hoja.save(os.path.join(sys.argv[1], "mejoras.png"))


if __name__ == "__main__":
    main()
