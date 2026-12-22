// Ayudas para teléfonos con navegador viejo (por ejemplo iPhone con iOS 15).
// Rectángulo con esquinas redondeadas en los dibujos: los navegadores viejos no lo traen.
const P = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
if (P && !P.roundRect) {
  P.roundRect = function (x, y, w, h, radios) {
    const r = [].concat(radios === undefined ? 0 : radios).map(n => Math.min(Number(n) || 0, w / 2, h / 2));
    const [a, b, c, d] = r.length === 1 ? [r[0], r[0], r[0], r[0]] : r.length === 2 ? [r[0], r[1], r[0], r[1]] : r.length === 3 ? [r[0], r[1], r[2], r[1]] : r;
    this.moveTo(x + a, y);
    this.lineTo(x + w - b, y); this.arcTo(x + w, y, x + w, y + b, b);
    this.lineTo(x + w, y + h - c); this.arcTo(x + w, y + h, x + w - c, y + h, c);
    this.lineTo(x + d, y + h); this.arcTo(x, y + h, x, y + h - d, d);
    this.lineTo(x, y + a); this.arcTo(x, y, x + a, y, a);
    this.closePath();
    return this;
  };
}

// ¿El teléfono puede dibujar la mesa 3D?
export function puedeDibujar3D() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; }
}
