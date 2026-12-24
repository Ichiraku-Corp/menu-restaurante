#!/usr/bin/env python3
# Prepara para el juego los dibujos de una rival entregados en el LIENZO DE PANTALLA COMPLETA (1920 × 1080 px, borde de
# la mesa en y = 623; ver guia-personaje/). Cada dibujo se recorta a lo que de verdad ocupa (lo que queda muy por debajo
# del borde de la mesa no se ve nunca: lo tapa la mesa) y se guarda en WebP, para que pese y tarde poco en el teléfono.
# Escribe además web/js/arte-<nombre>.js con el sitio de cada recorte dentro del lienzo: el juego lo lee de ahí.
#
# uso: python3 herramientas/preparar-arte.py <carpeta con lo entregado> <nombre>     (necesita Pillow)
#   p. ej.  python3 herramientas/preparar-arte.py ~/entrega-imo imo
# Espera archivos <nombre>-<cara>.png y, en las posturas que tocan la mesa, <nombre>-<cara>-detras.png y -encima.png.
# Una animada (<nombre>-espera.webp) se recorta igual, cuadro por cuadro, y se deja a 12 cuadros por segundo.
import sys, os, json
from PIL import Image

ANCHO, ALTO, MESA = 1920, 1080, 623
CORTE = MESA + 117           # por debajo de aquí la mesa lo tapa siempre (queda margen para cuando salta o se ladea)
MARGEN = 6

def caja_de(alfa, detras):
    c = alfa.point(lambda v: 255 if v > 8 else 0).getbbox()
    if not c:
        return None
    x0, y0, x1, y1 = c
    if detras:
        y1 = min(y1, CORTE)
    return (max(0, x0 - MARGEN), max(0, y0 - MARGEN), min(ANCHO, x1 + MARGEN), min(ALTO if not detras else CORTE, y1 + MARGEN))

def main():
    origen, nombre = sys.argv[1], sys.argv[2]
    aqui = os.path.dirname(os.path.abspath(__file__))
    destino = os.path.join(aqui, '..', 'web', 'arte', nombre)
    os.makedirs(destino, exist_ok=True)
    tabla, total = {}, 0
    for archivo in sorted(os.listdir(origen)):
        base, ext = os.path.splitext(archivo)
        if not base.startswith(nombre + '-') or ext.lower() not in ('.png', '.webp'):
            continue
        clave = base[len(nombre) + 1:]                      # «base», «lanzando-detras», «espera»…
        capa = 'encima' if clave.endswith('-encima') else 'detras'
        cara = clave[:-7] if clave.endswith(('-detras', '-encima')) else clave
        im = Image.open(os.path.join(origen, archivo))
        if im.size != (ANCHO, ALTO):
            print(f'  ¡ojo! {archivo} mide {im.size[0]}×{im.size[1]} y no {ANCHO}×{ALTO}: se salta'); continue
        cuadros = getattr(im, 'n_frames', 1)
        salida = os.path.join(destino, f'{clave}.webp')
        if cuadros > 1:
            # la caja es la unión de lo que ocupa en todos los cuadros
            union, tiempos, lista = None, [], []
            for i in range(cuadros):
                im.seek(i); c = im.convert('RGBA'); lista.append(c); tiempos.append(im.info.get('duration', 42))
                b = caja_de(c.getchannel('A'), capa == 'detras')
                if b: union = b if not union else (min(union[0], b[0]), min(union[1], b[1]), max(union[2], b[2]), max(union[3], b[3]))
            caja = union
            # A 24 cuadros por segundo pesa el doble y el teléfono trabaja el doble: se deja en 12 (uno de cada dos),
            # que es como se anima el anime. Cada cuadro que queda dura lo suyo más lo del que se quita.
            paso = 2 if sum(tiempos) / cuadros < 60 else 1
            recortes = [lista[i].crop(caja) for i in range(0, cuadros, paso)]
            tiempos = [sum(tiempos[i:i + paso]) for i in range(0, cuadros, paso)]
            cuadros = len(recortes)
            recortes[0].save(salida, save_all=True, append_images=recortes[1:], duration=tiempos, loop=0, quality=66, alpha_quality=60, method=6)
        else:
            c = im.convert('RGBA')
            caja = caja_de(c.getchannel('A'), capa == 'detras')
            if not caja:
                print(f'  {archivo}: vacío, se salta'); continue
            c.crop(caja).save(salida, quality=90, method=6, alpha_quality=100)
        peso = os.path.getsize(salida); total += peso
        e = tabla.setdefault(cara, {})
        dato = [caja[0], caja[1], caja[2] - caja[0], caja[3] - caja[1]]
        if capa == 'encima':
            e['encima'] = f'arte/{nombre}/{clave}.webp'; e['cajaEncima'] = dato
        else:
            e['src'] = f'arte/{nombre}/{clave}.webp'; e['caja'] = dato
            if cuadros > 1: e['cuadros'] = cuadros; e['dura'] = round(sum(tiempos) / 1000, 2)
        print(f'  {archivo}: {cuadros} cuadro(s) · caja {dato} · {peso // 1024} KB')
    lineas = [f'// Los dibujos de {nombre.capitalize()} para la mesa, recortados del lienzo de pantalla completa (1920 × 1080 px, mesa en y = 623).',
              '// Este archivo lo escribe herramientas/preparar-arte.py: no se edita a mano.',
              '// «caja» es dónde va cada recorte dentro del lienzo: [x, y, ancho, alto]. «encima» es la capa que va por delante de la mesa.',
              f'export const ARTE_{nombre.upper()} = {{']
    for cara, e in tabla.items():
        lineas.append(f"  {json.dumps(cara) if '-' in cara else cara}: {json.dumps(e, ensure_ascii=False)},")
    lineas.append('};')
    with open(os.path.join(aqui, '..', 'web', 'js', f'arte-{nombre}.js'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(lineas) + '\n')
    print(f'listo: {len(tabla)} caras · {total // 1024} KB en total → web/arte/{nombre}/ y web/js/arte-{nombre}.js')

main()
