# Motor de pixel art de los drops (Edgar, 9/12: «el doble de esfuerzo en los detalles»). Cada dibujo se arma con figuras
# (elipses, polígonos, rectángulos, trazos) de un material; el motor las sombrea con una luz de arriba a la izquierda
# (4 o 5 tonos por material, con brillo), dibuja la raya entre una pieza y la que está detrás, y al final el contorno
# Azul Noche alrededor de todo. Lo usa scripts/drops-pixel.py.
import math

TINTA = (27, 45, 107)          # Azul Noche #1B2D6B
TINTA_LUZ = (62, 82, 156)      # el contorno del lado de la luz, un poco más claro
_L = (-0.5, -0.62, 0.6)
_n = math.sqrt(sum(v * v for v in _L))
LUZ = tuple(v / _n for v in _L)


def hx(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def mezcla(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


class M:
    """Un material: rampa de colores de oscuro a claro, cómo se sombrea y su brillo."""
    def __init__(self, *rampa, modo="esfera", brillo=None, linea=None):
        self.rampa = [hx(x) for x in rampa]
        self.modo = modo
        self.brillo = hx(brillo) if brillo else None
        self.linea = hx(linea) if linea else mezcla(self.rampa[0], TINTA, 0.45)


class Lienzo:
    def __init__(self, w=32, h=32):
        self.w, self.h = w, h
        self.op = [[-1] * w for _ in range(h)]
        self.ops = []
        self.extra = {}          # (x, y) → (color, con_contorno)

    # ---------------------------------------------------------------- figuras
    def _pinta(self, pts, mat, kw, geo=None):
        i = len(self.ops)
        d = {"mat": mat, "modo": kw.get("modo", mat.modo), "borde": kw.get("borde", True), "geo": geo,
             "centro": kw.get("centro"), "radios": kw.get("radios"), "sesgo": kw.get("sesgo", 0.0), "pts": []}
        self.ops.append(d)
        for (x, y) in pts:
            if 0 <= x < self.w and 0 <= y < self.h:
                self.op[y][x] = i
                d["pts"].append((x, y))
        return i

    def elipse(self, cx, cy, rx, ry, mat, **kw):
        pts = [(x, y) for y in range(self.h) for x in range(self.w)
               if ((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 <= 1.0]
        kw.setdefault("centro", (cx, cy)); kw.setdefault("radios", (rx, ry))
        return self._pinta(pts, mat, kw)

    def elipse_r(self, cx, cy, rx, ry, ang, mat, **kw):
        """Elipse girada «ang» grados (para lo que va en diagonal)."""
        a = math.radians(ang); ca, sa = math.cos(a), math.sin(a)
        pts = []
        for y in range(self.h):
            for x in range(self.w):
                dx, dy = x + .5 - cx, y + .5 - cy
                u, v = dx * ca + dy * sa, -dx * sa + dy * ca
                if (u / rx) ** 2 + (v / ry) ** 2 <= 1.0:
                    pts.append((x, y))
        r = (rx + ry) / 2
        kw.setdefault("centro", (cx, cy)); kw.setdefault("radios", (r, r))
        return self._pinta(pts, mat, kw)

    def poli(self, P, mat, **kw):
        def dentro(px, py):
            c = False
            for k in range(len(P)):
                (x1, y1), (x2, y2) = P[k], P[(k + 1) % len(P)]
                if (y1 > py) != (y2 > py) and px < (x2 - x1) * (py - y1) / (y2 - y1) + x1:
                    c = not c
            return c
        pts = [(x, y) for y in range(self.h) for x in range(self.w) if dentro(x + .5, y + .5)]
        return self._pinta(pts, mat, kw)

    def rect(self, x0, y0, x1, y1, mat, r=0, **kw):
        pts = []
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                if r:
                    dx = max(x0 + r - x, 0, x - (x1 - r)); dy = max(y0 + r - y, 0, y - (y1 - r))
                    if dx * dx + dy * dy > r * r + 0.5:
                        continue
                pts.append((x, y))
        return self._pinta(pts, mat, kw)

    def linea(self, P, mat, g=1.0, **kw):
        pts = set()
        for k in range(len(P) - 1):
            (x1, y1), (x2, y2) = P[k], P[k + 1]
            L2 = (x2 - x1) ** 2 + (y2 - y1) ** 2 or 1e-9
            for y in range(self.h):
                for x in range(self.w):
                    px, py = x + .5, y + .5
                    t = max(0, min(1, ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / L2))
                    if math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1))) <= g / 2:
                        pts.add((x, y))
        return self._pinta(sorted(pts), mat, kw)

    def pix(self, pts, mat, **kw):
        return self._pinta(pts, mat, kw)

    def mapa(self, filas, x0, y0, pal, contorno=False):
        """Detalles a mano: cada letra es un color de pal; «.» no toca nada."""
        for j, f in enumerate(filas):
            for i, ch in enumerate(f):
                if ch != "." and 0 <= x0 + i < self.w and 0 <= y0 + j < self.h:
                    col = pal[ch]
                    self.extra[(x0 + i, y0 + j)] = (hx(col) if isinstance(col, str) else col, contorno)

    # ---------------------------------------------------------------- sombreado
    def _tono(self, d, x, y, cajas):
        mat, modo = d["mat"], d["modo"]
        n = len(mat.rampa)
        if modo == "liso":
            return mat.rampa[min(n - 1, max(0, n - 2 + round(d["sesgo"])))]
        if modo == "plano":
            i = self.op[y][x]
            fuera = lambda xx, yy: not (0 <= xx < self.w and 0 <= yy < self.h) or self.op[yy][xx] != i
            I = 0.58 + d["sesgo"]
            if fuera(x - 1, y) or fuera(x, y - 1):
                I += 0.3
            if fuera(x + 1, y) or fuera(x, y + 1):
                I -= 0.42
            elif fuera(x + 2, y) or fuera(x, y + 2):
                I -= 0.16
        else:
            if d["centro"] is not None:
                cx, cy = d["centro"]; rx, ry = d["radios"]
            else:
                x0, y0, x1, y1 = cajas
                cx, cy = (x0 + x1 + 1) / 2, (y0 + y1 + 1) / 2
                rx, ry = max((x1 - x0 + 1) / 2, 1), max((y1 - y0 + 1) / 2, 1)
            nx = (x + .5 - cx) / rx if modo in ("esfera", "cilv", "hueco") else 0.0
            ny = (y + .5 - cy) / ry if modo in ("esfera", "cilh", "hueco") else 0.0
            r2 = nx * nx + ny * ny
            if r2 > 1:
                nx, ny, r2 = nx / math.sqrt(r2), ny / math.sqrt(r2), 1.0
            nz = math.sqrt(max(0.0, 1 - r2))
            I = nx * LUZ[0] + ny * LUZ[1] + nz * LUZ[2] + d["sesgo"]
            if modo == "hueco":   # un hueco: la luz entra por el otro lado
                I = 0.62 - (nx * LUZ[0] + ny * LUZ[1]) * 0.9 + d["sesgo"]
        if mat.brillo is not None and I > 0.97:
            return mat.brillo
        cortes = {3: (0.25, 0.7), 4: (0.12, 0.45, 0.78), 5: (0.0, 0.3, 0.58, 0.84)}.get(n, tuple((k + 1) / n for k in range(n - 1)))
        k = sum(1 for c in cortes if I >= c)
        return mat.rampa[k]

    def pintar(self):
        """Devuelve (colores, tipo): colores[y][x] = (r, g, b) o None; tipo = relleno, linea, contorno, extra."""
        cajas = []
        for d in self.ops:
            if d["pts"]:
                xs = [p[0] for p in d["pts"]]; ys = [p[1] for p in d["pts"]]
                cajas.append((min(xs), min(ys), max(xs), max(ys)))
            else:
                cajas.append((0, 0, 0, 0))
        col = [[None] * self.w for _ in range(self.h)]
        tipo = [[""] * self.w for _ in range(self.h)]
        for y in range(self.h):
            for x in range(self.w):
                i = self.op[y][x]
                if i < 0:
                    continue
                d = self.ops[i]
                col[y][x] = self._tono(d, x, y, cajas[i]); tipo[y][x] = "relleno"
                if d["borde"]:
                    for vx, vy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        xx, yy = x + vx, y + vy
                        if 0 <= xx < self.w and 0 <= yy < self.h:
                            j = self.op[yy][xx]
                            if 0 <= j < i and self.ops[j]["borde"]:
                                col[y][x] = d["mat"].linea; tipo[y][x] = "linea"
                                break
        sin = set()
        for (x, y), (c, con) in self.extra.items():
            col[y][x] = c; tipo[y][x] = "extra"
            if not con and self.op[y][x] < 0:
                sin.add((x, y))
        # el contorno de afuera
        out = [fila[:] for fila in col]
        for y in range(self.h):
            for x in range(self.w):
                if col[y][x] is not None:
                    continue
                for vx, vy in ((1, 0), (0, 1), (-1, 0), (0, -1)):
                    xx, yy = x + vx, y + vy
                    if 0 <= xx < self.w and 0 <= yy < self.h and col[yy][xx] is not None and (xx, yy) not in sin:
                        out[y][x] = TINTA_LUZ if (vx, vy) in ((1, 0), (0, 1)) else TINTA
                        tipo[y][x] = "contorno"
                        if (vx, vy) in ((-1, 0), (0, -1)):
                            break
        return out, tipo


# ---------------------------------------------------------------- dibujo a mano con letras
class Capa:
    """Un lienzo de letras (una letra = un color de una paleta) para dibujar a mano píxel por píxel:
    figuras que rellenan con una letra, sellos (mapas), rayas, sombras y el contorno."""
    def __init__(s, w, h):
        s.w, s.h = w, h
        s.g = [['.'] * w for _ in range(h)]
    def get(s, x, y):
        return s.g[y][x] if 0 <= x < s.w and 0 <= y < s.h else '.'
    def put(s, x, y, c):
        if 0 <= x < s.w and 0 <= y < s.h:
            s.g[y][x] = c
    def elipse(s, cx, cy, rx, ry, c, solo=None, y0=-99, y1=99):
        for y in range(s.h):
            for x in range(s.w):
                if y0 <= y <= y1 and ((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 <= 1:
                    if solo is None or s.g[y][x] in solo:
                        s.g[y][x] = c
    def poli(s, P, c, solo=None):
        n = len(P)
        for y in range(s.h):
            for x in range(s.w):
                px, py = x + .5, y + .5
                d = False
                for i in range(n):
                    (ax, ay), (bx, by) = P[i], P[(i + 1) % n]
                    if (ay > py) != (by > py) and px < ax + (py - ay) * (bx - ax) / (by - ay):
                        d = not d
                if d and (solo is None or s.g[y][x] in solo):
                    s.g[y][x] = c
    def rect(s, x0, y0, x1, y1, c, solo=None):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                if 0 <= x < s.w and 0 <= y < s.h and (solo is None or s.g[y][x] in solo):
                    s.g[y][x] = c
    def mapa(s, filas, x0, y0):
        for j, f in enumerate(filas):
            for i, c in enumerate(f):
                if c not in '. ':
                    s.put(x0 + i, y0 + j, c)
    def cambia(s, de, a, caja=None):
        x0, y0, x1, y1 = caja or (0, 0, s.w - 1, s.h - 1)
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                if s.get(x, y) in de:
                    s.g[y][x] = a
    def raya(s, de, vecinos, a, dirs=((0, 1), (0, -1), (1, 0), (-1, 0))):
        """Los píxeles de «de» que tocan un píxel de «vecinos» pasan a «a» (rayas interiores)."""
        q = []
        for y in range(s.h):
            for x in range(s.w):
                if s.g[y][x] in de and any(s.get(x + dx, y + dy) in vecinos for dx, dy in dirs):
                    q.append((x, y))
        for x, y in q:
            s.g[y][x] = a
    def trazo(s, a, b, c, solo=None):
        """Una raya de un píxel de a hasta b (sin saltos)."""
        (x0, y0), (x1, y1) = a, b
        n = int(max(abs(x1 - x0), abs(y1 - y0)) * 2) + 1
        for i in range(n + 1):
            t = i / n
            x, y = int(x0 + (x1 - x0) * t), int(y0 + (y1 - y0) * t)
            if solo is None or s.get(x, y) in solo:
                s.put(x, y, c)
    def contorno(s, c='k'):
        q = []
        for y in range(s.h):
            for x in range(s.w):
                if s.g[y][x] == '.' and any(s.get(x + dx, y + dy) not in '.' + c for dx, dy in ((0, 1), (0, -1), (1, 0), (-1, 0))):
                    q.append((x, y))
        for x, y in q:
            s.g[y][x] = c
    def sobre(s, otra, x0, y0):
        for y in range(otra.h):
            for x in range(otra.w):
                if otra.g[y][x] != '.':
                    s.put(x0 + x, y0 + y, otra.g[y][x])
    def img(s, pal):
        from PIL import Image
        im = Image.new('RGBA', (s.w, s.h), (0, 0, 0, 0))
        for y in range(s.h):
            for x in range(s.w):
                c = s.g[y][x]
                if c != '.':
                    im.putpixel((x, y), pal[c] + (255,))
        return im
    def texto(s):
        return '\n'.join(''.join(f) for f in s.g)
