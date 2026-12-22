// Los dados: su forma, sus números y el tiro.
//
// El resultado NO lo decide la animación. Llega decidido de antemano (en el juego real, por el servidor)
// y el tiro se calcula "hacia atrás": se parte de cómo debe quedar el dado y se arma un recorrido
// (vuelo, dos rebotes y unas vueltas rodando) que termina exactamente ahí.
import * as T from '../lib/three.ichiraku.min.js';

const ARRIBA = new T.Vector3(0, 1, 0);

// Dado de 6 caras. n = hacia dónde mira la cara; u = hacia dónde apunta la parte de arriba del número.
export const D6 = {
  lado: 0.22,
  caras: [
    { v: 1, n: [0, 1, 0], u: [0, 0, -1] },
    { v: 6, n: [0, -1, 0], u: [0, 0, 1] },
    { v: 2, n: [0, 0, 1], u: [0, 1, 0] },
    { v: 5, n: [0, 0, -1], u: [0, 1, 0] },
    { v: 3, n: [1, 0, 0], u: [0, 1, 0] },
    { v: 4, n: [-1, 0, 0], u: [0, 1, 0] },
  ],
};

const suma = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const resta = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const por = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const punto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// La hoja de números tiene 4 columnas y 2 filas: una casilla por cara y una más con el color del cuerpo.
function casilla(i) {
  const c = i % 4, f = Math.floor(i / 4), m = 0.012;
  return [c / 4 + m, (c + 1) / 4 - m, 1 - (f + 1) / 2 + m, 1 - f / 2 - m];
}

// Cubo con los bordes y las esquinas "limados" para que parezca un dado de verdad.
export function geometriaDado(def, bisel = 0.13) {
  const a = def.lado, h = a / 2, s = h - a * bisel;
  const pos = [], nor = [], uv = [], idx = [];
  const P = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  const V = (p, n, t) => { pos.push(...p); nor.push(...n); uv.push(...t); return pos.length / 3 - 1; };
  const tri = (i, j, k, fuera) => {
    const n = cruz(resta(P(j), P(i)), resta(P(k), P(i)));
    if (punto(n, fuera) < 0) idx.push(i, k, j); else idx.push(i, j, k);
  };
  const [cu0, cu1, cv0, cv1] = casilla(6), liso = [(cu0 + cu1) / 2, (cv0 + cv1) / 2];
  const apoyos = [];

  def.caras.forEach((c, i) => {                       // las 6 caras con su número
    const r = cruz(c.u, c.n), centro = por(c.n, h), [u0, u1, v0, v1] = casilla(i);
    const esq = [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]]
      .map(([x, y, tu, tv]) => { const p = suma(centro, suma(por(r, x * s), por(c.u, y * s))); apoyos.push(p); return V(p, c.n, [tu, tv]); });
    tri(esq[0], esq[1], esq[2], c.n); tri(esq[0], esq[2], esq[3], c.n);
  });
  for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) {       // los 12 bordes
    const A = def.caras[i].n, B = def.caras[j].n;
    if (punto(A, B) !== 0) continue;
    const e = cruz(A, B), ca = suma(por(A, h), por(B, s)), cb = suma(por(B, h), por(A, s)), fuera = suma(A, B);
    const a1 = V(resta(ca, por(e, s)), A, liso), a2 = V(suma(ca, por(e, s)), A, liso);
    const b2 = V(suma(cb, por(e, s)), B, liso), b1 = V(resta(cb, por(e, s)), B, liso);
    tri(a1, a2, b2, fuera); tri(a1, b2, b1, fuera);
  }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {   // las 8 esquinas
    const i = V([sx * h, sy * s, sz * s], [sx, 0, 0], liso);
    const j = V([sx * s, sy * h, sz * s], [0, sy, 0], liso);
    const k = V([sx * s, sy * s, sz * h], [0, 0, sz], liso);
    tri(i, j, k, [sx, sy, sz]);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  def.apoyos = new Float32Array(apoyos.flat());        // puntos con los que el dado puede tocar la mesa
  return g;
}

// Dibuja los números del dado. cuerpo = color del dado, tinta = color del número.
export function texturaDado(def, cuerpo, tinta) {
  const C = 128, c = document.createElement('canvas');
  c.width = C * 4; c.height = C * 2;
  const g = c.getContext('2d');
  g.fillStyle = cuerpo; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = tinta; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.font = `900 ${C * 0.74}px Poppins, "Arial Black", sans-serif`;
  def.caras.forEach((cara, i) => {
    const x = (i % 4) * C + C / 2, y = Math.floor(i / 4) * C + C / 2;
    const m = g.measureText(String(cara.v));
    const base = y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2 - (cara.v === 6 ? C * 0.05 : 0);
    g.fillText(String(cara.v), x, base);
    if (cara.v === 6) g.fillRect(x - C * 0.2, base + C * 0.07, C * 0.4, C * 0.075);   // la rayita del 6, para no confundirlo con un 9
  });
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// Cómo debe quedar el dado para mostrar "valor" arriba, con el número derecho para quien juega.
export function orientacionFinal(def, valor, desvio = 0) {
  const c = def.caras.find(x => x.v === valor);
  const qA = new T.Quaternion().setFromUnitVectors(new T.Vector3(...c.n), ARRIBA);
  const u = new T.Vector3(...c.u).applyQuaternion(qA);
  const giro = Math.PI + desvio - Math.atan2(u.x, u.z);     // la parte de arriba del número apunta lejos del jugador
  return new T.Quaternion().setFromAxisAngle(ARRIBA, giro).multiply(qA);
}

// Altura del centro del dado cuando su punto más bajo toca la mesa.
function apoyo(def, q) {
  const p = def.apoyos, ax = 2 * (q.x * q.y + q.w * q.z), ay = 1 - 2 * (q.x * q.x + q.z * q.z), az = 2 * (q.y * q.z - q.w * q.x);
  let min = Infinity;
  for (let i = 0; i < p.length; i += 3) { const y = ax * p[i] + ay * p[i + 1] + az * p[i + 2]; if (y < min) min = y; }
  return -min;
}

const CUARTO = Math.PI / 2;

// Arma el recorrido de un dado desde "desde" hasta "hasta" para que termine mostrando "valor".
// azar() devuelve un número entre 0 y 1: solo cambia el estilo del tiro, nunca el resultado.
export function planearTiro(def, { desde, hasta, valor, azar = Math.random, alto0 = 0.28, arco = 0.12 }) {
  const a = def.lado;
  const Qf = orientacionFinal(def, valor, (azar() - 0.5) * 0.7);
  const dir = new T.Vector3(hasta.x - desde.x, 0, hasta.z - desde.z);
  const L = dir.length(); dir.normalize();
  const ejeRodar = new T.Vector3().crossVectors(ARRIBA, dir).normalize();
  const N = L > 0.95 ? 3 : 2;                                  // cuartos de vuelta rodando sobre la mesa
  const dq = [0.11, 0.15, 0.22].slice(3 - N), kq = [0.25, 0.45, 0.62].slice(3 - N);
  const tA = 0.36, tB = 0.24, tC = 0.14, tg = tA + tB + tC;     // vuelo, rebote y rebotito
  const Laire = Math.max(0.05, L - N * a), dA = Laire * 0.58, dB = Laire * 0.28, dC = Laire * 0.14;
  const wA = 19, wB = 16, wC = 13;                             // qué tan rápido gira en el aire
  const hB = 0.13 + azar() * 0.05, hC = 0.04;
  const giroAire = (azar() < 0.5 ? -1 : 1) * (1.2 + azar()) * Math.PI;
  const eje2 = dir.clone().applyAxisAngle(ARRIBA, (azar() - 0.5) * 0.9);
  const finRodar = tg + dq.reduce((x, y) => x + y, 0), dur = finRodar + 0.3;
  const q1 = new T.Quaternion(), q2 = new T.Quaternion();
  const golpes = [tA, tA + tB, tg];
  let acum = tg; for (const d of dq) { acum += d; golpes.push(acum); }

  function estado(t, pos, quat) {
    let dist, alto = 0, rodar, volteo = 0;
    if (t < tg) {
      if (t < tA) { const s = Math.max(0, t) / tA; dist = dA * s; alto = alto0 * (1 - s * s) + 4 * arco * s * (1 - s); rodar = N * CUARTO + wC * tC + wB * tB + wA * (tA - t); }
      else if (t < tA + tB) { const s = (t - tA) / tB; dist = dA + dB * s; alto = 4 * hB * s * (1 - s); rodar = N * CUARTO + wC * tC + wB * (tA + tB - t); }
      else { const s = (t - tA - tB) / tC; dist = dA + dB + dC * s; alto = 4 * hC * s * (1 - s); rodar = N * CUARTO + wC * (tg - t); }
      volteo = giroAire * Math.pow((tg - Math.max(0, t)) / tg, 1.5);
    } else if (t < finRodar) {
      let k = 0, t0 = tg;
      while (k < N - 1 && t >= t0 + dq[k]) { t0 += dq[k]; k++; }
      const s = (t - t0) / dq[k], alfa = (s + kq[k] * Math.sin(2 * Math.PI * s) / (2 * Math.PI)) * CUARTO;
      rodar = (N - k) * CUARTO - alfa;
      dist = Laire + k * a + (a / 2) * (1 - Math.cos(alfa) + Math.sin(alfa));     // rueda sobre su borde, sin patinar
    } else {
      const x = Math.min(t, dur) - finRodar;                                      // el temblorcito final
      rodar = -0.06 * Math.sin(2 * Math.PI * x / 0.17) * Math.exp(-x / 0.07);
      dist = L;
    }
    quat.copy(q1.setFromAxisAngle(ejeRodar, -rodar));
    if (volteo) quat.multiply(q2.setFromAxisAngle(eje2, -volteo));
    quat.multiply(Qf);
    pos.set(desde.x + dir.x * dist, alto + apoyo(def, quat), desde.z + dir.z * dist);
  }
  return { dur, golpes, estado };
}

// Qué número quedó arriba (sirve para comprobar que el tiro terminó donde se decidió).
export function caraArriba(def, quat) {
  let mejor = null, max = -2;
  const v = new T.Vector3();
  for (const c of def.caras) { const y = v.set(...c.n).applyQuaternion(quat).y; if (y > max) { max = y; mejor = c.v; } }
  return mejor;
}
