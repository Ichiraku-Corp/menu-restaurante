#!/usr/bin/env python3
"""Dibuja el fondo de la mesa de prueba (degradado azul noche, resplandor amarillo y puntitos de la marca)
como una sola imagen, para que Godot lo pinte de una pasada. En la versión web el mismo fondo se hace con CSS.
Uso: python3 hacer-fondo.py <salida.webp>"""
import sys
import numpy as np
from PIL import Image

W, H = 2170, 1000                                   # 1 % del alto = 10 px
y = np.linspace(0, 1, H)[:, None, None]
x = np.linspace(0, 1, W)[None, :, None]
def col(h): return np.array([int(h[i:i+2], 16) for i in (1, 3, 5)], dtype=np.float32)[None, None, :]
arriba, medio, abajo = col('#24388a'), col('#1B2D6B'), col('#101b47')
t1 = np.clip(y / 0.55, 0, 1); t2 = np.clip((y - 0.55) / 0.45, 0, 1)
img = np.where(y < 0.55, arriba * (1 - t1) + medio * t1, medio * (1 - t2) + abajo * t2) * np.ones((1, W, 1), dtype=np.float32)
# puntitos blancos cada 4,6 % del alto
paso = 46
yy, xx = np.mgrid[0:H, 0:W]
d = np.hypot((xx % paso) - paso / 2, (yy % paso) - paso / 2)
img += (np.clip(2.2 - d, 0, 1) * 0.08)[:, :, None] * (255 - img)
# resplandor amarillo detrás de la rival: elipse de 44 % x 62 % centrada en (50 %, 28 %)
r = np.hypot((x - 0.5) * (W / H) / (0.44 * (W / H) / 1.0), (y - 0.28) / 0.62)
r = np.hypot((xx / W - 0.5) / 0.44 * (W / H) / (16 / 9), (yy / H - 0.28) / 0.62)
a = (np.clip(1 - r / 0.7, 0, 1) * 0.36)[:, :, None]
img = img * (1 - a) + col('#F5BE14') * a
Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(sys.argv[1], 'WEBP', quality=86, method=6)
print(sys.argv[1], (W, H))
