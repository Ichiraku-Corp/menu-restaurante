// Servidor de mentira, solo para esta prueba.
// En el juego real este paso lo hace el servidor del local: el teléfono le dice qué dados lanza,
// el servidor decide qué sale, lo guarda y hace la cuenta; el teléfono solo lo anima. Así nadie puede hacer trampa.
import { DADOS, aRelanzar, contar } from './reglas.js';

// Un número entero al azar entre 0 y n − 1, sin favorecer a ninguno.
function azar(n) {
  const b = new Uint32Array(1), tope = Math.floor(0x100000000 / n) * n;
  do crypto.getRandomValues(b); while (b[0] >= tope);
  return b[0] % n;
}
const caraDe = tipo => { const c = DADOS[tipo].caras; return c[azar(c.length)]; };
const vale = (tipo, cara) => cara !== undefined && cara !== null && DADOS[tipo].caras.includes(cara);

// tipos: por ejemplo ['d6', 'd6', 'moneda']. Devuelve:
//   primeras   lo que salió en cada dado, en el mismo orden
//   relanzados qué dados se lanzan otra vez por el trébol (los que sacaron 1 o 2)
//   finales    cómo queda cada dado al final
//   cuenta     la suma, la jugada, si vale doble, el total y los efectos
// «forzar» solo existe para sacar capturas de una jugada concreta: { primeras: [...], segundas: [...] }.
export function tirar(tipos, forzar) {
  const primeras = tipos.map((t, i) => (forzar && vale(t, forzar.primeras && forzar.primeras[i]) ? forzar.primeras[i] : caraDe(t)));
  const relanzados = aRelanzar(primeras), finales = [...primeras];
  relanzados.forEach((i, k) => { finales[i] = forzar && vale(tipos[i], forzar.segundas && forzar.segundas[k]) ? forzar.segundas[k] : caraDe(tipos[i]); });
  return { primeras, relanzados, finales, cuenta: contar(finales) };
}
