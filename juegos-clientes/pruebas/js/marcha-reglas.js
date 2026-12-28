// «¡Marcha!»: las reglas, sin pantalla (las usa el juego y también el laboratorio).
//  · Un turno dura 75 segundos. Van llegando pedidos (hasta 3 colgados a la vez) y cada uno espera un rato: su paciencia.
//  · Un pedido se arma tocando sus ingredientes EN ORDEN. Si toco uno que no es, el cliente pierde paciencia y se corta la racha.
//  · Cada pedido servido deja propina: 2, +1 si salió rápido (le quedaba más de la mitad de la paciencia), +1 con 3 seguidos y +2 con 6 seguidos.
//  · Si a un pedido se le acaba la paciencia, se pierde y se corta la racha.
//  · Con el paso del turno los pedidos llegan más seguido y esperan menos. Si dejo la barra vacía, el siguiente llega enseguida.
export const MARCHA = {
  dura: 75,
  platos: {
    tonkotsu: { nombre: 'Tonkotsu', plato: 'plato-ramen-tonkotsu', lleva: ['caldo', 'fideos', 'chashu', 'huevo-marinado'] },
    miso: { nombre: 'Ramen miso', plato: 'plato-ramen-miso', lleva: ['caldo', 'fideos', 'maiz', 'cebollin'] },
    shoyu: { nombre: 'Shoyu', plato: 'plato-ramen-shoyu', lleva: ['caldo', 'fideos', 'nori', 'naruto'] },
    gyozas: { nombre: 'Gyozas', plato: 'plato-gyozas', lleva: ['masa-gyoza', 'cerdo', 'cebollin'] },
  },
  bandeja: ['caldo', 'fideos', 'chashu', 'huevo-marinado', 'maiz', 'cebollin', 'nori', 'naruto', 'masa-gyoza', 'cerdo'],
  nombres: { caldo: 'Caldo', fideos: 'Fideos', chashu: 'Chashu', 'huevo-marinado': 'Huevo', maiz: 'Maíz', cebollin: 'Cebollín', nori: 'Nori', naruto: 'Naruto', 'masa-gyoza': 'Masa', cerdo: 'Cerdo' },
  colgados: 3,
  primero: 0.8,              // segundos hasta el primer pedido
  llega: [5, 2.6],           // cada cuántos segundos llega un pedido: al empezar el turno y al terminarlo
  vacio: 0.6,                // si no queda ninguno colgado, el siguiente llega en este tiempo (quien va rápido atiende a más gente)
  paciencia: [18, 10],       // cuántos segundos espera un pedido: al empezar el turno y al terminarlo
  propina: { base: 2, rapido: 1, racha: [[6, 2], [3, 1]] },
  rapido: 0.5,               // «rápido» = le quedaba más de esta parte de la paciencia
  fallo: 0.14,               // un toque equivocado le quita esta parte de la paciencia
  notas: [[100, '¡Turno de leyenda!'], [50, 'Buen turno'], [0, 'Turno difícil']],
};
const entre = ([a, b], f) => a + (b - a) * f;

export function nuevoTurno(rnd = Math.random) {
  return { t: 0, pedidos: [], activo: null, sig: MARCHA.primero, n: 0, propinas: 0, racha: 0, mejorRacha: 0, hechos: 0, perdidos: 0, fallos: 0, fin: false, rnd };
}
const masUrgente = st => (st.pedidos.length ? st.pedidos.reduce((a, b) => (b.queda < a.queda ? b : a)).id : null);
function quitar(st, p) {
  st.pedidos.splice(st.pedidos.indexOf(p), 1);
  if (st.activo === p.id) st.activo = masUrgente(st);
}
// Pasa el tiempo: devuelve lo que ocurrió → [{ tipo: 'llega' | 'perdido' | 'fin', pedido }]
export function avanzar(st, dt) {
  const pasa = [];
  if (st.fin) return pasa;
  st.t += dt;
  const f = Math.min(1, st.t / MARCHA.dura);
  for (const p of st.pedidos) p.queda -= dt;
  for (const p of st.pedidos.filter(p => p.queda <= 0)) { quitar(st, p); st.perdidos++; st.racha = 0; pasa.push({ tipo: 'perdido', pedido: p }); }
  if (st.t >= MARCHA.dura) { st.fin = true; pasa.push({ tipo: 'fin' }); return pasa; }
  st.sig -= dt;
  if (st.sig <= 0 && st.pedidos.length < MARCHA.colgados) {
    const ids = Object.keys(MARCHA.platos), ganchos = [0, 1, 2].filter(g => !st.pedidos.some(p => p.gancho === g));
    const paciencia = entre(MARCHA.paciencia, f);
    const p = { id: ++st.n, plato: ids[Math.floor(st.rnd() * ids.length)], paso: 0, paciencia, queda: paciencia, gancho: ganchos[0], mesa: 1 + Math.floor(st.rnd() * 9) };
    st.pedidos.push(p);
    if (st.activo === null) st.activo = p.id;
    st.sig = entre(MARCHA.llega, f);
    pasa.push({ tipo: 'llega', pedido: p });
  }
  return pasa;
}
// Elegir a mano qué pedido se arma
export function elegir(st, id) { if (st.pedidos.some(p => p.id === id)) st.activo = id; return st.activo; }
// El ingrediente que le toca ahora al pedido que se está armando (o null)
export function queSigue(st) { const p = st.pedidos.find(p => p.id === st.activo); return p ? MARCHA.platos[p.plato].lleva[p.paso] : null; }
// Tocar un ingrediente → { tipo: 'nada' | 'fallo' | 'bien' | 'hecho', pedido, propina, rapido }
export function tocar(st, ing) {
  const p = st.pedidos.find(p => p.id === st.activo);
  if (!p || st.fin) return { tipo: 'nada' };
  const lleva = MARCHA.platos[p.plato].lleva;
  if (lleva[p.paso] !== ing) { st.fallos++; st.racha = 0; p.queda -= MARCHA.fallo * p.paciencia; return { tipo: 'fallo', pedido: p }; }
  p.paso++;
  if (p.paso < lleva.length) return { tipo: 'bien', pedido: p };
  const rapido = p.queda > p.paciencia * MARCHA.rapido;
  quitar(st, p); st.hechos++; st.racha++; st.mejorRacha = Math.max(st.mejorRacha, st.racha);
  if (!st.pedidos.length) st.sig = Math.min(st.sig, MARCHA.vacio);      // barra vacía: el siguiente pedido llega enseguida
  const propina = MARCHA.propina.base + (rapido ? MARCHA.propina.rapido : 0) + (MARCHA.propina.racha.find(([n]) => st.racha >= n) || [0, 0])[1];
  st.propinas += propina;
  return { tipo: 'hecho', pedido: p, propina, rapido };
}
export const notaDe = propinas => MARCHA.notas.find(([n]) => propinas >= n)[1];
