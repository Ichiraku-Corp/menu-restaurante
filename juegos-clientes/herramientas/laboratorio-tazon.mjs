// Laboratorio de «El tazón perfecto»: juega miles de clientes con distintas maneras de decidir, sin pantalla.
// Los ingredientes pasan de uno en uno. Sirve para ver que haya una decisión de verdad: que no gane siempre la misma manera fácil.
//   node juegos-clientes/herramientas/laboratorio-tazon.mjs 20000          (con las reglas del juego)
//   node juegos-clientes/herramientas/laboratorio-tazon.mjs 20000 todas    (prueba varios premios por receta)
import { TAZON, RECETAS, nuevoCliente, puntosDe, mejorTazon, recetasAhora, valorDe, queToca, estrellasDe } from '../pruebas/js/tazon-reglas.js';

const N = +process.argv[2] || 20000;
function semilla(s) { return () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
let REGLA = TAZON;

// Una partida con un cliente: «decide» dice si se toma cada carta (cuando hay que elegir)
function servir(cliente, decide, rnd) {
  const tomadas = [], pasadas = [];
  cliente.cartas.forEach((carta, i) => {
    const quedan = cliente.cartas.length - i, toca = queToca(tomadas, quedan);
    const toma = toca === 'entra' ? true : toca === 'llena' ? false : decide({ carta, tomadas, pasadas, quedan, libres: TAZON.caben - tomadas.length, antojo: cliente.antojo, n: i }, rnd);
    (toma ? tomadas : pasadas).push(carta);
  });
  return tomadas;
}
// ¿Esta carta sirve para una receta que todavía se puede hacer? Devuelve cuántos ingredientes de esa receta ya tengo (o -1)
function ayudaReceta(e) {
  let mejor = -1;
  for (const r of recetasAhora(e.tomadas, e.pasadas, e.libres)) if (!r.muerta && r.faltan.includes(e.carta)) mejor = Math.max(mejor, r.tengo);
  return mejor;
}
const MANERAS = {
  'al azar': (e, rnd) => rnd() < e.libres / e.quedan,
  'los 5 primeros': () => true,
  'solo el antojo (toma lo que vale 3 o más)': e => valorDe(e.carta, e.antojo, REGLA) >= 3,
  'solo la receta (toma todo lo que sirva a una receta viva)': e => ayudaReceta(e) >= 0,
  'receta con cabeza (sigue la que lleva más adelantada)': e => {
    const vivas = recetasAhora(e.tomadas, e.pasadas, e.libres).filter(r => !r.muerta), tope = Math.max(0, ...vivas.map(r => r.tengo));
    return vivas.some(r => r.faltan.includes(e.carta) && r.tengo >= tope - (e.n < 3 ? 1 : 0));
  },
  'las dos cosas (receta adelantada, o antojo doble si cabe)': e => {
    const vivas = recetasAhora(e.tomadas, e.pasadas, e.libres).filter(r => !r.muerta), tope = Math.max(0, ...vivas.map(r => r.tengo));
    if (vivas.some(r => r.faltan.includes(e.carta) && r.tengo >= tope - (e.n < 3 ? 1 : 0))) return true;
    // algo muy bueno para el antojo, si todavía me queda sitio para terminar la receta que sigo
    const faltaMin = Math.min(5, ...vivas.filter(r => r.tengo === tope && tope > 0).map(r => r.faltan.length));
    return valorDe(e.carta, e.antojo, REGLA) >= 2 * REGLA.vale.antojo && e.libres - 1 >= (tope >= 2 ? faltaMin : 0);
  },
  'antojo primero (lo que vale doble siempre; receta si cabe)': e => {
    if (valorDe(e.carta, e.antojo, REGLA) >= 2 * REGLA.vale.antojo) return true;
    const vivas = recetasAhora(e.tomadas, e.pasadas, e.libres).filter(r => !r.muerta), tope = Math.max(0, ...vivas.map(r => r.tengo));
    return vivas.some(r => r.faltan.includes(e.carta) && r.tengo >= tope - (e.n < 3 ? 1 : 0));
  },
};

const variantes = process.argv[3] === 'todas' ? [[3, 1.5], [3, 2], [4, 2], [5, 2], [6, 2]].map(([antojo, receta]) => ({ ...TAZON, vale: { antojo, otro: 1 }, receta })) : [TAZON];
for (const regla of variantes) {
  REGLA = regla;
  const tot = Object.fromEntries(Object.keys(MANERAS).map(k => [k, { pct: 0, estrellas: [0, 0, 0, 0], receta: 0, puntos: 0, partida: [0, 0, 0] }]));
  let sumaMejor = 0, dos = 0;
  for (const [k, f] of Object.entries(MANERAS)) {
    const rnd = semilla(20261228), rnd2 = semilla(77);
    let estrellasPartida = 0;
    for (let i = 0; i < N; i++) {
      const c = nuevoCliente(rnd), mejor = mejorTazon(c.cartas, c.antojo, regla), p = puntosDe(servir(c, f, rnd2), c.antojo, regla);
      if (k === 'al azar') { sumaMejor += mejor.total; if (Object.values(RECETAS).filter(r => r.lleva.every(x => c.cartas.includes(x))).length > 1) dos++; }
      const e = estrellasDe(p.total, mejor.total, regla);
      tot[k].pct += p.total / mejor.total; tot[k].estrellas[e]++; tot[k].puntos += p.total; if (p.receta) tot[k].receta++;
      estrellasPartida += e;
      if (i % TAZON.clientes === TAZON.clientes - 1) { tot[k].partida[estrellasPartida >= 12 ? 0 : estrellasPartida >= 9 ? 1 : 2]++; estrellasPartida = 0; }
    }
  }
  const pc = (x, de = N) => (100 * x / de).toFixed(0).padStart(3) + ' %';
  console.log(`\n=== Antojo vale ${regla.vale.antojo}, lo demás ${regla.vale.otro}, la receta multiplica por ${regla.receta} · ${N} clientes ===`);
  console.log(`El mejor tazón posible vale en promedio ${(sumaMejor / N).toFixed(1)} · llegan dos recetas a la vez: ${pc(dos)}`);
  for (const [k, t] of Object.entries(tot)) console.log(`  ${k.padEnd(58)} ${(t.puntos / N).toFixed(1).padStart(5)} pts · ${pc(t.pct)} del mejor · logra receta ${pc(t.receta)} · estrellas 3/2/1: ${pc(t.estrellas[3])} ${pc(t.estrellas[2])} ${pc(t.estrellas[1])} · partidas de 12+/9+/menos: ${pc(t.partida[0], N / 5)} ${pc(t.partida[1], N / 5)} ${pc(t.partida[2], N / 5)}`);
}
