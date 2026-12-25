// Los dados: sus formas (el de 4 caras, el cubo, el diamante de 8 caras y el de 20), lo que lleva cada cara y el tiro.
// Qué caras tiene cada dado lo dicen las reglas (reglas.js); aquí solo se les da forma y se dibujan.
//
// El resultado NO lo decide la animación. Llega decidido de antemano (en el juego real, por el servidor)
// y el tiro se calcula "hacia atrás": se parte de cómo debe quedar el dado y se arma un recorrido
// (vuelo, dos rebotes y unas vueltas rodando) que termina exactamente ahí.
import * as T from '../lib/three.ichiraku.min.js';
import { DADOS, PALOS, HABILIDADES_DE_CARA, HUECO, esNumero } from './reglas.js';
import { pintarIcono, ICONOS } from './iconos.js';

const ARRIBA = new T.Vector3(0, 1, 0);
const suma = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const resta = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const por = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const punto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unidad = a => por(a, 1 / Math.hypot(...a));

function geometria(pos, nor, uv, idx) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  if (idx) g.setIndex(idx);
  return g;
}
// La rayita debajo del 6 y del 9, para no confundirlos cuando el dado queda de lado.
function numero(g, texto, x, y, alto) {
  g.font = `900 ${alto}px Poppins, "Arial Black", sans-serif`;
  const m = g.measureText(texto), sube = texto === '6' || texto === '9' ? alto * 0.07 : 0;
  const base = y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2 - sube;
  g.fillText(texto, x, base);
  if (sube) g.fillRect(x - m.width * 0.42, base + alto * 0.1, m.width * 0.84, alto * 0.1);
}
// Un hueco: una cara vacía, con un recuadro de rayitas y un «+» suave. Ahí va la habilidad que se compre en la tienda.
function hueco(g, x, y, alto, tinta) {
  const m = alto * 0.42;
  g.save();
  g.strokeStyle = tinta; g.fillStyle = tinta; g.globalAlpha = 0.34; g.lineWidth = alto * 0.07; g.lineCap = 'round';
  g.setLineDash([alto * 0.13, alto * 0.13]);
  g.strokeRect(x - m, y - m, m * 2, m * 2);
  g.setLineDash([]);
  g.fillRect(x - alto * 0.15, y - alto * 0.03, alto * 0.3, alto * 0.06); g.fillRect(x - alto * 0.03, y - alto * 0.15, alto * 0.06, alto * 0.3);
  g.restore();
}
// Lo que lleva una cara: un número, un símbolo (calavera, estrella, trébol, escudo, espejo, rayo…), un «?», un hueco o nada.
function marca(g, cara, x, y, alto, tinta) {
  g.fillStyle = tinta;
  if (cara === HUECO) hueco(g, x, y, alto, tinta);
  else if (typeof cara === 'number' || cara === '?' || esNumero(cara)) numero(g, String(cara), x, y, alto);
  else if (cara !== 'nada' && !ICONOS[cara]) numero(g, String(cara), x, y, alto * 0.66);      // una marca escrita, como «×2»
  else if (cara === 'nada') { g.globalAlpha = 0.3; g.beginPath(); g.arc(x, y, alto * 0.1, 0, 7); g.fill(); g.globalAlpha = 1; }
  else pintarIcono(g, cara, x, y, alto * 0.94);
}

// ---------------------------------------------------------------- cubo con los bordes "limados"
// caras: lo que lleva cada cara, en este orden: arriba, abajo, frente, atrás, derecha, izquierda.
const CARAS_CUBO = [[[0, 1, 0], [0, 0, -1]], [[0, -1, 0], [0, 0, 1]], [[0, 0, 1], [0, 1, 0]], [[0, 0, -1], [0, 1, 0]], [[1, 0, 0], [0, 1, 0]], [[-1, 0, 0], [0, 1, 0]]];
let formaCubo = null;                                    // todos los cubos comparten la misma forma; solo cambia el dibujo
// icono: la marca del dado (su símbolo, pequeño), en la esquina de cada cara que lleva un número.
// palo: en un dado de la baraja, su palo: cada carta lleva su número o su letra con el palo en la esquina, y las caras de
// habilidad (escudo, trébol, estrella, calavera, comodín), su símbolo grande con su propio color.
function cubo(id, caras, icono = null, palo = null) {
  const lado = 0.22;
  const resultados = CARAS_CUBO.map(([n, u], i) => ({ v: caras[i], n, u }));
  if (!formaCubo) formaCubo = armarCubo(lado, resultados);
  return {
    id, resultados, apoyos: formaCubo.apoyos, geometria: formaCubo.geometria,
    giro: Math.PI / 2, avance: lado, pasos: largo => (largo > 0.95 ? 3 : 2), radio: 0.16,
    pintar(cuerpo, tinta) {
      const C = 128, c = document.createElement('canvas'); c.width = C * 4; c.height = C * 2;
      const g = c.getContext('2d');
      g.fillStyle = cuerpo; g.fillRect(0, 0, c.width, c.height);
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      resultados.forEach((r, i) => {
        const x = (i % 4) * C + C / 2, y = Math.floor(i / 4) * C + C / 2;
        // una carta (o un dado con marca): el número, un poco más pequeño y corrido, deja sitio al palo (o a la marca) en la esquina
        const conEsquina = (texto, marcaDeEsquina, color) => {
          g.fillStyle = color;
          if (String(texto).length > 1) { numero(g, String(texto), x - C * 0.08, y + C * 0.12, C * 0.5); pintarIcono(g, marcaDeEsquina, x + C * 0.29, y - C * 0.29, C * 0.3); }
          else { numero(g, String(texto), x - C * 0.07, y + C * 0.07, C * 0.64); pintarIcono(g, marcaDeEsquina, x + C * 0.25, y - C * 0.25, C * 0.36); }
        };
        if (r.v === HUECO) hueco(g, x, y, C * 0.74, tinta);                                                // un hueco, para la tienda
        else if (palo && esNumero(r.v)) conEsquina(r.v, PALOS[palo].icono, tinta);                         // una carta: su número o su letra, y su palo
        else if (palo && HABILIDADES_DE_CARA[r.v]) marca(g, r.v, x, y, C * 0.74, HABILIDADES_DE_CARA[r.v].tinta);      // una cara de habilidad, con su color
        else if (icono && typeof r.v === 'number') conEsquina(r.v, icono, tinta);
        else marca(g, r.v, x, y, C * (typeof r.v === 'number' && r.v > 9 ? 0.6 : 0.74), tinta);
      });
      return c;
    },
  };
}
function armarCubo(lado, resultados) {
  const bisel = 0.13, h = lado / 2, s = h - lado * bisel;
  const casilla = i => { const c = i % 4, f = Math.floor(i / 4), m = 0.012; return [c / 4 + m, (c + 1) / 4 - m, 1 - (f + 1) / 2 + m, 1 - f / 2 - m]; };
  const pos = [], nor = [], uv = [], idx = [], apoyos = [];
  const P = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  const V = (p, n, t) => { pos.push(...p); nor.push(...n); uv.push(...t); return pos.length / 3 - 1; };
  const tri = (i, j, k, fuera) => { if (punto(cruz(resta(P(j), P(i)), resta(P(k), P(i))), fuera) < 0) idx.push(i, k, j); else idx.push(i, j, k); };
  const [cu0, cu1, cv0, cv1] = casilla(6), liso = [(cu0 + cu1) / 2, (cv0 + cv1) / 2];
  resultados.forEach((c, i) => {                       // las 6 caras con su número
    const r = cruz(c.u, c.n), centro = por(c.n, h), [u0, u1, v0, v1] = casilla(i);
    const esq = [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]]
      .map(([x, y, tu, tv]) => { const p = suma(centro, suma(por(r, x * s), por(c.u, y * s))); apoyos.push(...p); return V(p, c.n, [tu, tv]); });
    tri(esq[0], esq[1], esq[2], c.n); tri(esq[0], esq[2], esq[3], c.n);
  });
  for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) {       // los 12 bordes
    const A = resultados[i].n, B = resultados[j].n;
    if (punto(A, B) !== 0) continue;
    const e = cruz(A, B), ca = suma(por(A, h), por(B, s)), cb = suma(por(B, h), por(A, s)), fuera = suma(A, B);
    const a1 = V(resta(ca, por(e, s)), A, liso), a2 = V(suma(ca, por(e, s)), A, liso);
    const b2 = V(suma(cb, por(e, s)), B, liso), b1 = V(resta(cb, por(e, s)), B, liso);
    tri(a1, a2, b2, fuera); tri(a1, b2, b1, fuera);
  }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {   // las 8 esquinas
    tri(V([sx * h, sy * s, sz * s], [sx, 0, 0], liso), V([sx * s, sy * h, sz * s], [0, sy, 0], liso), V([sx * s, sy * s, sz * h], [0, 0, sz], liso), [sx, sy, sz]);
  }
  return { apoyos: new Float32Array(apoyos), geometria: geometria(pos, nor, uv, idx) };
}

// ---------------------------------------------------------------- dados de caras triangulares (4, 8 y 20)
// Cada cara ocupa una casilla de la hoja de números; la esquina 0 de la cara es la parte de arriba del número.
const ESQUINAS = [[0.5, 0.92], [0.06, 0.16], [0.94, 0.16]], CENTRO = [0.5, 0.413];

// puntas: en el dado de 4, lo que vale cada punta (si no se dice: 1, 2, 3 y 4).
// palo: en un dado normal, su palo: cada cara lleva, pequeño, el símbolo de su palo (en el de 4, en el centro; en los
// demás, sobre el número), y las caras de habilidad van con su propio color.
function triangular({ id, vertices, caras, valores, cols, filas, giro, avance, pasos, radio, altoNumero, enEsquinas, puntas, palo = null }) {
  const enPunta = k => (puntas ? puntas[k] : k + 1);
  const pos = [], nor = [], uv = [], lista = [];
  caras.forEach((indices, i) => {
    let [a, b, c] = indices.map(k => vertices[k]), ids = [...indices];
    const centro = por(suma(suma(a, b), c), 1 / 3);
    if (punto(cruz(resta(b, a), resta(c, a)), centro) < 0) { [b, c] = [c, b]; ids = [ids[0], ids[2], ids[1]]; }   // siempre mirando hacia afuera
    const n = unidad(cruz(resta(b, a), resta(c, a))), col = i % cols, fil = Math.floor(i / cols);
    [a, b, c].forEach((p, j) => { pos.push(...p); nor.push(...n); uv.push((col + ESQUINAS[j][0]) / cols, 1 - (fil + 1 - ESQUINAS[j][1]) / filas); });
    lista.push({ n, u: unidad(resta(a, centro)), ids });
  });
  // Qué queda "arriba" con cada resultado: una cara (8 y 20) o una punta (el de 4 se lee en la punta).
  const resultados = enEsquinas
    ? vertices.map((p, k) => ({ v: enPunta(k), n: unidad(p), u: unidad(vertices[(k + 1) % vertices.length]) }))
    : lista.map((c, i) => ({ v: valores[i], n: c.n, u: c.u }));
  return {
    id, resultados, apoyos: new Float32Array(vertices.flat()), geometria: geometria(pos, nor, uv), giro, avance, pasos: () => pasos, radio,
    pintar(cuerpo, tinta) {
      const C = 128, c = document.createElement('canvas'); c.width = C * cols; c.height = C * filas;
      const g = c.getContext('2d');
      g.fillStyle = cuerpo; g.fillRect(0, 0, c.width, c.height);
      g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
      lista.forEach((cara, i) => {
        const x0 = (i % cols) * C, y0 = Math.floor(i / cols) * C, px = ([x, y]) => [x0 + x * C, y0 + (1 - y) * C];
        const [cx, cy] = px(CENTRO);
        g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = C * 0.05;            // un filo claro: se leen mejor las aristas
        g.beginPath(); ESQUINAS.forEach((e, j) => { const [x, y] = px(e); const q = [cx + (x - cx) * 0.9, cy + (y - cy) * 0.9]; j ? g.lineTo(...q) : g.moveTo(...q); }); g.closePath(); g.stroke();
        g.fillStyle = tinta;
        const propia = v => (palo && HABILIDADES_DE_CARA[v] ? HABILIDADES_DE_CARA[v].tinta : tinta);      // una cara de habilidad lleva su color
        if (enEsquinas) {                                                          // dado de 4: el número de cada punta, mirando hacia ella
          ESQUINAS.forEach((e, j) => {
            const [x, y] = px(e), dx = x - cx, dy = y - cy, v = enPunta(cara.ids[j]);
            g.save(); g.translate(cx + dx * 0.5, cy + dy * 0.5); g.rotate(Math.atan2(dx, -dy));
            g.fillStyle = propia(v);
            if (ICONOS[v]) pintarIcono(g, v, 0, 0, C * altoNumero * 1.05);
            else { const texto = String(v); numero(g, texto, 0, 0, C * altoNumero * (texto.length > 1 ? 0.78 : 1)); }
            g.restore();
          });
          if (palo) { g.fillStyle = tinta; g.globalAlpha = 0.85; pintarIcono(g, PALOS[palo].icono, cx, cy, C * 0.17); g.globalAlpha = 1; }
        } else {
          const v = valores[i], largo = String(v).length;
          marca(g, v, cx, cy, C * (esNumero(v) && largo > 1 ? altoNumero * 0.86 : altoNumero), propia(v));
          if (palo && esNumero(v)) { const [x, y] = px([0.5, 0.76]); g.fillStyle = tinta; g.globalAlpha = 0.85; pintarIcono(g, PALOS[palo].icono, x, y, C * 0.15); g.globalAlpha = 1; }
        }
      });
      return c;
    },
  };
}

// Diamante de 8 caras. valores: lo que lleva cada cara, en el orden en que se arman aquí abajo
// (la cara 0 y la 7, la 1 y la 6, la 2 y la 5, y la 3 y la 4 quedan una frente a la otra).
function diamante(id, a, valores, palo = null) {
  const r = a / Math.SQRT2;
  const vertices = [[r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r], [0, 0, -r]], caras = [];
  for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) caras.push([sy > 0 ? 2 : 3, sx > 0 ? 0 : 1, sz > 0 ? 4 : 5]);   // la punta de arriba o de abajo va primero: hacia ahí mira el número
  return triangular({ id, vertices, caras, valores, cols: 4, filas: 2, giro: 1.231, avance: a / Math.sqrt(3), pasos: 3, radio: 0.68 * a, altoNumero: 0.4, palo });
}

// lleva: lo que lleva cada una de las 20 caras (si no se dice, del 1 al 20, con las caras opuestas sumando 21).
function dadoDe20(id = 'd20', lleva = null, palo = null) {
  const t = (1 + Math.sqrt(5)) / 2, k = 0.165 / 2;
  const vertices = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(p => por(p, k));
  const ind = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
  const caras = []; for (let i = 0; i < ind.length; i += 3) caras.push([ind[i], ind[i + 1], ind[i + 2]]);
  const centro = c => por(suma(suma(vertices[c[0]], vertices[c[1]]), vertices[c[2]]), 1 / 3);
  const valores = new Array(20).fill(0);                                           // las caras opuestas suman 21
  let v = 1;
  caras.forEach((c, i) => {
    if (valores[i]) return;
    const o = caras.findIndex(d => punto(unidad(centro(d)), unidad(centro(c))) < -0.99);
    valores[i] = v; valores[o] = 21 - v; v++;
  });
  if (lleva) valores.forEach((x, i) => { valores[i] = lleva[x - 1]; });          // con caras propias (el dado crítico): la cara que llevaría el 1 lleva lo primero de la lista, y así
  return triangular({ id, vertices, caras, valores, cols: 5, filas: 4, giro: 0.7297, avance: 0.165 / Math.sqrt(3), pasos: 5, radio: 0.16, altoNumero: 0.36, palo });
}

function dadoDe4(id = 'd4', puntas = null, palo = null) {
  const a = 0.25, k = a / (2 * Math.SQRT2);
  const vertices = [[1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1]].map(p => por(p, k));
  const caras = [0, 1, 2, 3].map(i => [0, 1, 2, 3].filter(j => j !== i));          // cada cara es la de enfrente de una punta
  return triangular({ id, vertices, caras, cols: 2, filas: 2, giro: 1.9106, avance: a / Math.sqrt(3), pasos: 2, radio: 0.14, altoNumero: 0.27, enEsquinas: true, puntas, palo });
}

// Una forma por cada dado de las reglas, más el cubo con «?» que tapa los dados que la rival sacó de su saco.
const FORMAS = {
  cubo: (id, caras, d) => cubo(id, caras, d.icono, d.palo),
  diamante: (id, caras, d) => diamante(id, 0.235, caras, d.palo),
  d4: (id, caras, d) => dadoDe4(id, id === 'd4' ? null : caras, d.palo),
  d8: id => diamante(id, 0.25, [1, 4, 6, 7, 2, 3, 5, 8]),        // las caras opuestas suman 9
  d20: (id, caras, d) => dadoDe20(id, id === 'd20' ? null : caras, d.palo),
};
export const TIPOS = { misterio: cubo('misterio', ['?', '?', '?', '?', '?', '?']) };
for (const [id, d] of Object.entries(DADOS)) TIPOS[id] = FORMAS[d.forma](id, d.caras, d);
// Da forma a un dado que se definió después (los del jugador cambian en la tienda; los de la rival, con la ronda).
export function formar(id) { const d = DADOS[id]; return (TIPOS[id] = FORMAS[d.forma](id, d.caras, d)); }

// Dibuja las caras de un dado. cuerpo = color del dado, tinta = color de los números y símbolos.
export function texturaDado(def, cuerpo, tinta) {
  const t = new T.CanvasTexture(def.pintar(cuerpo, tinta));
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// La tapa de un dado que la rival empujó: un cubo del color de ese dado, con «?» arriba (no se sabe lo que marca) y la
// marca del dado, grande, en las caras de los lados (la que mira al jugador). Así se ve CUÁL dado es, pero no lo que marca.
export function texturaTapa(cuerpo, tinta, emblema = null) {
  const lado = emblema || '?';
  const t = new T.CanvasTexture(cubo('misterio', ['?', '?', lado, lado, lado, lado]).pintar(cuerpo, tinta));
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// Cómo debe quedar el dado para mostrar "valor" arriba, con el número derecho para quien juega.
// Si varias caras llevan lo mismo (las tres estrellas de la moneda), azar() elige cuál de ellas queda arriba.
export function orientacionFinal(def, valor, desvio = 0, azar = null) {
  const iguales = def.resultados.filter(x => x.v === valor);
  const c = iguales[azar ? Math.min(iguales.length - 1, Math.floor(azar() * iguales.length)) : 0];
  const qA = new T.Quaternion().setFromUnitVectors(new T.Vector3(...c.n), ARRIBA);
  const u = new T.Vector3(...c.u).applyQuaternion(qA);
  const giro = Math.PI + desvio - Math.atan2(u.x, u.z);     // la parte de arriba del número apunta lejos del jugador
  return new T.Quaternion().setFromAxisAngle(ARRIBA, giro).multiply(qA);
}

// Altura del centro del dado cuando su punto más bajo toca la mesa.
export function apoyo(def, q) {
  const p = def.apoyos, ax = 2 * (q.x * q.y + q.w * q.z), ay = 1 - 2 * (q.x * q.x + q.z * q.z), az = 2 * (q.y * q.z - q.w * q.x);
  let min = Infinity;
  for (let i = 0; i < p.length; i += 3) { const y = ax * p[i] + ay * p[i + 1] + az * p[i + 2]; if (y < min) min = y; }
  return -min;
}

// Arma el recorrido de un dado desde "desde" hasta "hasta" para que termine mostrando "valor".
// azar() devuelve un número entre 0 y 1: solo cambia el estilo del tiro, nunca el resultado.
// Si se pasa giroInicial (cómo está el dado en la mano), el tiro arranca desde esa postura sin saltos.
export function planearTiro(def, { desde, hasta, valor, azar = Math.random, alto0 = 0.28, arco = 0.12, giroInicial = null }) {
  const Qf = orientacionFinal(def, valor, (azar() - 0.5) * 0.7, azar);
  const dir = new T.Vector3(hasta.x - desde.x, 0, hasta.z - desde.z);
  const L = dir.length(); dir.normalize();
  const ejeRodar = new T.Vector3().crossVectors(ARRIBA, dir).normalize();
  const N = def.pasos(L), giro = def.giro;                      // vueltas cortas rodando sobre la mesa
  const paso = Math.min(def.avance, 0.62 * L / N), medio = giro / 2;
  const suelo = 0.36 + 0.03 * N, base = suelo * 0.4 / (Math.pow(1.4, N) - 1);
  const dq = Array.from({ length: N }, (_, k) => base * Math.pow(1.4, k));
  const kq = Array.from({ length: N }, (_, k) => 0.25 + (N > 1 ? 0.37 * k / (N - 1) : 0.37));
  const tA = 0.36, tB = 0.24, tC = 0.14, tg = tA + tB + tC;     // vuelo, rebote y rebotito
  const Laire = L - N * paso, dA = Laire * 0.58, dB = Laire * 0.28, dC = Laire * 0.14;
  const wA = 19, wB = 16, wC = 13;                             // qué tan rápido gira en el aire
  const hB = 0.13 + azar() * 0.05, hC = 0.04;
  const giroAire = (azar() < 0.5 ? -1 : 1) * (1.2 + azar()) * Math.PI;
  const eje2 = dir.clone().applyAxisAngle(ARRIBA, (azar() - 0.5) * 0.9);
  const finRodar = tg + dq.reduce((x, y) => x + y, 0), dur = finRodar + 0.3;
  const q1 = new T.Quaternion(), q2 = new T.Quaternion();
  const mezcla = 0.16;

  function estado(t, pos, quat) {
    let dist, alto = 0, rodar, volteo = 0;
    if (t < tg) {
      if (t < tA) { const s = Math.max(0, t) / tA; dist = dA * s; alto = alto0 * (1 - s * s) + 4 * arco * s * (1 - s); rodar = N * giro + wC * tC + wB * tB + wA * (tA - t); }
      else if (t < tA + tB) { const s = (t - tA) / tB; dist = dA + dB * s; alto = 4 * hB * s * (1 - s); rodar = N * giro + wC * tC + wB * (tA + tB - t); }
      else { const s = (t - tA - tB) / tC; dist = dA + dB + dC * s; alto = 4 * hC * s * (1 - s); rodar = N * giro + wC * (tg - t); }
      volteo = giroAire * Math.pow((tg - Math.max(0, t)) / tg, 1.5);
    } else if (t < finRodar) {
      let k = 0, t0 = tg;
      while (k < N - 1 && t >= t0 + dq[k]) { t0 += dq[k]; k++; }
      const s = (t - t0) / dq[k], alfa = (s + kq[k] * Math.sin(2 * Math.PI * s) / (2 * Math.PI)) * giro;
      rodar = (N - k) * giro - alfa;
      dist = Laire + (k + (Math.sin(alfa - medio) + Math.sin(medio)) / (2 * Math.sin(medio))) * paso;   // rueda sobre su borde
    } else {
      const x = Math.min(t, dur) - finRodar;                                      // el temblorcito final
      rodar = -0.06 * Math.sin(2 * Math.PI * x / 0.17) * Math.exp(-x / 0.07);
      dist = L;
    }
    quat.copy(q1.setFromAxisAngle(ejeRodar, -rodar));
    if (volteo) quat.multiply(q2.setFromAxisAngle(eje2, -volteo));
    quat.multiply(Qf);
    if (giroInicial && t < mezcla) {                                              // sale de la mano sin saltos: gira poco a poco desde su postura
      const s = Math.max(0, t) / mezcla, suave = s * s * (3 - 2 * s);
      quat.copy(q2.copy(giroInicial).slerp(quat, suave));
      alto = alto0 + (alto - alto0) * suave;
    }
    // la altura siempre se mide desde el punto más bajo del dado: así nunca se hunde en la mesa
    pos.set(desde.x + dir.x * dist, alto + apoyo(def, quat), desde.z + dir.z * dist);
  }
  // Cuándo pega el dado en la mesa (para el sonido): los tres botes del vuelo y cada vuelta que rueda, cada vez más flojo.
  const golpes = [{ t: tA, f: 1 }, { t: tA + tB, f: 0.62 }, { t: tg, f: 0.42 }];
  let acum = tg;
  for (let k = 0; k < N; k++) { acum += dq[k]; golpes.push({ t: acum, f: Math.max(0.16, 0.34 - 0.05 * k) }); }
  return { dur, estado, golpes };
}

// Qué quedó arriba, número o símbolo (sirve para comprobar que el tiro terminó donde se decidió).
export function caraArriba(def, quat) {
  let mejor = null, max = -2;
  const v = new T.Vector3();
  for (const c of def.resultados) { const y = v.set(...c.n).applyQuaternion(quat).y; if (y > max) { max = y; mejor = c.v; } }
  return mejor;
}
