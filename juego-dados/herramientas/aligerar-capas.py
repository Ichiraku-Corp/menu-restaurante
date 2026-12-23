#!/usr/bin/env python3
# Aligera las capas del maniquí (PNG transparentes de colores planos) pasándolas a una paleta de 128 colores.
# Es opcional: se usa después de herramientas/hacer-plantillas.js para que pesen unas cuatro veces menos.
# uso: python3 aligerar-capas.py <archivo o carpeta> [más…]      (necesita Pillow)
import sys, os, glob
from PIL import Image

def aligerar(ruta):
    antes = os.path.getsize(ruta)
    img = Image.open(ruta)
    if img.mode == 'P':
        return 0
    img.convert('RGBA').quantize(colors=128, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(ruta, optimize=True)
    return antes - os.path.getsize(ruta)

ahorro = 0
for donde in sys.argv[1:]:
    for ruta in (sorted(glob.glob(os.path.join(donde, '*.png'))) if os.path.isdir(donde) else [donde]):
        ahorro += aligerar(ruta)
print(f'ahorrado: {ahorro // 1024} KB')
