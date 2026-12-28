// Laboratorio de «¡Marcha!»: juega miles de turnos con manos más lentas o más rápidas, sin pantalla.
// Sirve para ver cuánta propina saca cada tipo de jugador y poner bien las notas del final.
//   node juegos-clientes/herramientas/laboratorio-marcha.mjs 2000
import { MARCHA, nuevoTurno, avanzar, tocar, queSigue, notaDe } from '../pruebas/js/marcha-reglas.js';

const N = +process.argv[2] || 2000;
function semilla(s) { return () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Un jugador: tarda «toque» segundos por ingrediente, «mira» segundos al empezar cada pedido y se equivoca «error» de las veces
const JUGADORES = {
  'toca al azar, rápido': { toque: 0.3, mira: 0, error: 0.9 },
  'primera vez (lento, se equivoca)': { toque: 1.15, mira: 0.9, error: 0.1 },
  'normal': { toque: 0.75, mira: 0.5, error: 0.05 },
  'ya le agarró el ritmo': { toque: 0.5, mira: 0.3, error: 0.03 },
  'experto': { toque: 0.33, mira: 0.15, error: 0.01 },
  'máquina (0,2 s y sin fallar)': { toque: 0.2, mira: 0, error: 0 },
};
const DT = 0.05;
for (const [nombre, j] of Object.entries(JUGADORES)) {
  const rnd = semilla(20261228), suma = { propinas: 0, hechos: 0, perdidos: 0, fallos: 0, racha: 0, llegan: 0 }, notas = {};
  const todas = [];
  for (let i = 0; i < N; i++) {
    const st = nuevoTurno(rnd);
    let espera = 0, pedidoVisto = null;
    while (!st.fin) {
      avanzar(st, DT);
      if (st.activo === null) continue;
      if (st.activo !== pedidoVisto) { pedidoVisto = st.activo; espera = j.mira + j.toque; }
      espera -= DT;
      if (espera > 0) continue;
      const bien = queSigue(st), ing = rnd() < j.error ? MARCHA.bandeja[Math.floor(rnd() * MARCHA.bandeja.length)] : bien;
      tocar(st, ing);
      espera = j.toque;
    }
    suma.propinas += st.propinas; suma.hechos += st.hechos; suma.perdidos += st.perdidos; suma.fallos += st.fallos; suma.racha += st.mejorRacha; suma.llegan += st.n;
    notas[notaDe(st.propinas)] = (notas[notaDe(st.propinas)] || 0) + 1; todas.push(st.propinas);
  }
  todas.sort((a, b) => a - b);
  const m = k => (suma[k] / N).toFixed(1);
  console.log(`${nombre.padEnd(34)} propinas ${m('propinas').padStart(5)} (de ${todas[Math.floor(N * 0.1)]} a ${todas[Math.floor(N * 0.9)]}) · servidos ${m('hechos').padStart(4)} de ${m('llegan')} · perdidos ${m('perdidos').padStart(4)} · mejor racha ${m('racha').padStart(4)} · ` +
    MARCHA.notas.map(([, t]) => `${t}: ${(100 * (notas[t] || 0) / N).toFixed(0)} %`).join(' · '));
}
