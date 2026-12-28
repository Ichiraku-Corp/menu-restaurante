// Laboratorio de «¿Pica o no pica?»: robots sin pantalla que juegan miles de partidas con las reglas de verdad
// (pruebas/js/pica-reglas.js), cada uno con una manera de jugar. Sirve para ver si LEER A IMO gana a ADIVINAR.
//   node laboratorio-pica.mjs [partidas = 20000]
import { PICA, etapasDe, nuevoPlato, loQueDice, segundaMirada, resolver, resultado } from '../pruebas/js/pica-reglas.js';

const N = +process.argv[2] || 20000;
// un azar con semilla, para que las cifras se repitan
let s = 20261228;
const rnd = () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// Lo que cree un jugador que hace cuentas: la probabilidad de que esta gyoza pique, sabiendo cuántas quedan, lo que
// dijo Imo y (si las mira) su cara y su frase.
function creePica(nivel, quedanPican, quedan, d, mira) {
  let pica = quedanPican / quedan, no = 1 - pica;           // lo que se sabe solo por la cuenta
  if (pica === 0 || pica === 1) return pica;
  for (const [esPica, peso] of [[true, pica], [false, no]]) {
    // si pica y dice «pica», dice la verdad; si pica y dice «no pica», miente (y al revés)
    const miente = d.dice !== esPica;
    let p = peso * (miente ? nivel.miente : 1 - nivel.miente);
    const cara = d.repetida ? PICA.segura : nivel.cara;
    if (mira.cara) p *= d.picara ? cara[miente ? 0 : 1] : 1 - cara[miente ? 0 : 1];
    if (mira.frase) p *= d.jura ? nivel.frase[miente ? 0 : 1] : 1 - nivel.frase[miente ? 0 : 1];
    if (esPica) pica = p; else no = p;
  }
  return pica / (pica + no);
}

// Las maneras de jugar: reciben lo que se ve y devuelven 'comer', 'pasar' o 'segura' (preguntar «¿Segura?»)
const MANERAS = {
  'al azar': () => (rnd() < 0.5 ? 'comer' : 'pasar'),
  'se las come todas': () => 'comer',
  'se las pasa todas': () => 'pasar',
  'le cree siempre': v => (v.d.dice ? 'pasar' : 'comer'),
  'nunca le cree': v => (v.d.dice ? 'comer' : 'pasar'),
  'le cree, pero lleva la cuenta': v => (v.quedanPican === 0 ? 'comer' : v.quedanPican === v.quedan ? 'pasar' : v.d.dice ? 'pasar' : 'comer'),
  'mira la cara (ojos cerrados = miente)': v => { const cree = v.d.picara ? !v.d.dice : v.d.dice; return v.quedanPican === 0 ? 'comer' : v.quedanPican === v.quedan ? 'pasar' : cree ? 'pasar' : 'comer'; },
  'mira la cara y la frase, y lleva la cuenta': v => decide(creePica(v.nivel, v.quedanPican, v.quedan, v.d, { cara: true, frase: true })),
  'lo mismo, y pregunta «¿Segura?» cuando duda': v => {
    const p = creePica(v.nivel, v.quedanPican, v.quedan, v.d, { cara: true, frase: true });
    if (v.puedePreguntar && p > 0.25 && p < 0.75) return 'segura';
    return decide(p);
  },
};
// con una probabilidad «p» de que pique: comer vale (1−p)·1 − p·2 y pasar vale p·2 − (1−p)·2 (lo que gana Imo, lo pierdo yo)
const V = PICA.puntos;
function decide(p) { return (1 - p) * V.comerBuena - p * V.fallar >= p * V.pasarPicante - (1 - p) * V.fallar ? 'comer' : 'pasar'; }

function partida(manera, dificultad) {
  const etapas = etapasDe(dificultad);
  let yo = 0, imo = 0, aciertos = 0, decisiones = 0;
  for (let n = 0; n < PICA.platos; n++) {
    const nivel = etapas[n], plato = nuevoPlato(rnd);
    let puedePreguntar = true;
    for (let i = 0; i < plato.length; i++) {
      const quedan = plato.length - i, quedanPican = plato.slice(i).filter(Boolean).length;
      let d = loQueDice(plato[i], nivel, rnd);
      let accion = manera({ nivel, quedan, quedanPican, d, puedePreguntar });
      if (accion === 'segura') { puedePreguntar = false; d = segundaMirada(d, rnd); accion = manera({ nivel, quedan, quedanPican, d, puedePreguntar }); if (accion === 'segura') accion = decide(0.5); }
      const r = resolver(plato[i], accion);
      yo += r.yo; imo += r.imo;
      decisiones++; if (r.acierto) aciertos++;
    }
  }
  return { fin: resultado(yo, imo), yo, imo, aciertos, decisiones };
}

console.log(`«¿Pica o no pica?» · ${N} partidas por manera de jugar y por dificultad\n`);
for (let dificultad = 1; dificultad <= PICA.dificultades; dificultad++) {
  console.log(`— dificultad ${dificultad} —`);
  console.log('manera de jugar'.padEnd(48) + 'gana   empata  pierde   acierta   puntos (yo · Imo)');
  for (const [nombre, manera] of Object.entries(MANERAS)) {
    const c = { gana: 0, empate: 0, pierde: 0 }; let yo = 0, imo = 0, ac = 0, de = 0;
    for (let k = 0; k < N; k++) { const r = partida(manera, dificultad); c[r.fin]++; yo += r.yo; imo += r.imo; ac += r.aciertos; de += r.decisiones; }
    const pc = x => (Math.round(100 * x / N) + ' %').padStart(5);
    console.log(nombre.padEnd(48) + `${pc(c.gana)}  ${pc(c.empate)}   ${pc(c.pierde)}    ${(Math.round(100 * ac / de) + ' %').padStart(5)}     ${(yo / N).toFixed(1).padStart(4)} · ${(imo / N).toFixed(1)}`);
  }
  console.log('');
}
