#!/usr/bin/env python3
# El icono del juego (para guardarlo en la pantalla de inicio): la cara de Imo, de su dibujo original, sobre el sol de su
# sala de juegos. uso: python3 herramientas/hacer-icono.py <imo-feliz.png entregado, de 1920 × 1080> web
from PIL import Image, ImageDraw, ImageFilter
arte, salida = sys.argv[1], sys.argv[2]
N = 1024
im = Image.new('RGBA', (N, N), (27, 45, 107, 255))
d = ImageDraw.Draw(im)
# fondo: azul noche con un degradado suave
for y in range(N):
    k = y / N
    d.line([(0, y), (N, y)], fill=(int(16 + 14 * k), int(22 + 24 * k), int(64 + 46 * k), 255))
# el sol: un círculo que va del oro al rosa, con las rayas de la sala de juegos
sol = Image.new('RGBA', (N, N), (0, 0, 0, 0))
ds = ImageDraw.Draw(sol)
cx, cy, r = N // 2, int(N * 0.56), int(N * 0.40)
for y in range(cy - r, cy + r):
    k = (y - (cy - r)) / (2 * r)
    c = (int(255 + (234 - 255) * k), int(201 + (91 - 201) * k), int(40 + (166 - 40) * k), 255)
    ancho = int((r * r - (y - cy) ** 2) ** 0.5)
    ds.line([(cx - ancho, y), (cx + ancho, y)], fill=c)
for i, y in enumerate(range(cy + int(r * 0.12), cy + r, int(r * 0.17))):
    ds.rectangle([cx - r, y, cx + r, y + 8 + i * 5], fill=(0, 0, 0, 0))
im.alpha_composite(sol)
# la cara de Imo (su dibujo original), grande y centrada, cortada abajo por el borde
cara = Image.open(arte).convert('RGBA').crop((790, 0, 1230, 440))
cara = cara.resize((int(N * 0.86), int(N * 0.86)), Image.LANCZOS)
sombra = Image.new('RGBA', cara.size, (10, 14, 46, 0)); sombra.putalpha(cara.getchannel('A').point(lambda v: int(v * 0.45)))
im.alpha_composite(sombra.filter(ImageFilter.GaussianBlur(14)), (int(N * 0.07) + 10, int(N * 0.16) + 18))
im.alpha_composite(cara, (int(N * 0.07), int(N * 0.16)))
for tam in (512, 192, 180):
    im.convert('RGB').resize((tam, tam), Image.LANCZOS).save(f'{salida}/icono-{tam}.png', optimize=True)
