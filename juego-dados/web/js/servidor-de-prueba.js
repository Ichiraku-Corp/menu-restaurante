// Servidor de mentira, solo para esta prueba.
// En el juego real este paso lo hace el servidor del local: decide lo que muestra cada dado cuando llega a la mano
// (o cuando se descarta), lo guarda, y al lanzar hace la cuenta; el teléfono solo lo enseña y lo anima.
// Así nadie puede hacer trampa.
import { DADOS, aRelanzar, contar, valores } from './reglas.js';

// Un número entero al azar entre 0 y n − 1, sin favorecer a ninguno.
function azar(n) {
  const b = new Uint32Array(1), tope = Math.floor(0x100000000 / n) * n;
  do crypto.getRandomValues(b); while (b[0] >= tope);
  return b[0] % n;
}
const caraDe = tipo => { const c = DADOS[tipo].caras; return c[azar(c.length)]; };
const vale = (tipo, cara) => cara !== undefined && cara !== null && DADOS[tipo].caras.includes(cara);

// Lo que muestra cada dado al llegar a la mano o al descartarlo. tipos: por ejemplo ['d6', 'd6', 'moneda'].
// «forzar» solo existe para sacar capturas de una jugada concreta.
export function sortear(tipos, forzar) {
  return tipos.map((t, i) => (forzar && vale(t, forzar[i]) ? forzar[i] : caraDe(t)));
}

// Un índice al azar entre 0 y n − 1 (para la habilidad de la rival, que marca un dado de la mano).
export const elegir = n => azar(n);

// Baraja una lista (para devolver al saco los dados usados cuando se vacía).
export function mezclar(lista) {
  for (let i = lista.length - 1; i > 0; i--) { const j = azar(i + 1); [lista[i], lista[j]] = [lista[j], lista[i]]; }
  return lista;
}

// Lanzar: los dados salen con lo que ya mostraban en la mano. dados: [{ tipo, cara, menos }], donde «menos» es lo que
// le quita la habilidad de la rival. Devuelve:
//   primeras   lo que mostraban al salir de la mano
//   relanzados qué dados se lanzan otra vez por el trébol (los que mostraban 1 o 2)
//   finales    la cara de cada dado al final
//   valores    lo que vale cada dado al contar (su cara, menos lo que le quita la rival)
//   cuenta     la suma, la jugada, si vale doble, el total y los efectos
export function lanzar(dados, forzar) {
  const primeras = dados.map(d => d.cara), relanzados = aRelanzar(primeras), finales = [...primeras];
  relanzados.forEach((i, k) => { finales[i] = forzar && vale(dados[i].tipo, forzar[k]) ? forzar[k] : caraDe(dados[i].tipo); });
  const cuentan = valores(finales, dados.map(d => d.menos || 0));
  return { primeras, relanzados, finales, valores: cuentan, cuenta: contar(cuentan) };
}
