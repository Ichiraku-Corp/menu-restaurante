// Servidor de mentira, solo para esta prueba.
// En el juego real este paso lo hace el servidor del local: decide lo que muestra cada dado cuando llega a la mano
// (o cuando se gira), lo que pone la rival en la mesa y lo que juega después de cada jugada, lo guarda, y al lanzar
// hace la cuenta; el teléfono solo lo enseña y lo anima. Así nadie puede hacer trampa.
import { DADOS, TIENDA, aRelanzar, cuentaDeJugada, ofertasDeTienda, seOfrece, negativoEnMano } from './reglas.js';
import { NIVELES, tableroDe, objetosDeNivel, planDe, refuerzoDe, tirarNegativo, negativoDe, otroGrupo } from './rival.js';

// Un número entero al azar entre 0 y n − 1, sin favorecer a ninguno.
function azar(n) {
  const b = new Uint32Array(1), tope = Math.floor(0x100000000 / n) * n;
  do crypto.getRandomValues(b); while (b[0] >= tope);
  return b[0] % n;
}
// Un número al azar entre 0 y 1 (sin llegar a 1), para las reglas que lo piden así.
const entre0y1 = () => { const b = new Uint32Array(1); crypto.getRandomValues(b); return b[0] / 0x100000000; };
const caraDe = tipo => { const c = DADOS[tipo].caras; return c[azar(c.length)]; };
const vale = (tipo, cara) => cara !== undefined && cara !== null && DADOS[tipo].caras.includes(cara);

// Lo que muestra cada dado al llegar a la mano o al girarlo. tipos: por ejemplo ['yo3', 'yo7', 'yo12'].
// «forzar» solo existe para sacar capturas de una jugada concreta.
export function sortear(tipos, forzar) {
  return tipos.map((t, i) => (forzar && vale(t, forzar[i]) ? forzar[i] : caraDe(t)));
}

// Un índice al azar entre 0 y n − 1 (para la habilidad de la rival, que marca un dado de la mano).
export const elegir = n => azar(n);

// Las ofertas de la tienda, entre ronda y ronda: las sortea el servidor. «forzar» solo existe para sacar capturas.
export function ofertas(corrida, forzar) {
  const pedidas = (forzar || []).filter(id => TIENDA[id] && seOfrece(corrida, id));
  return pedidas.length ? pedidas : ofertasDeTienda(corrida, entre0y1);
}

// Baraja una lista (el saco, cada vez que vuelven a él los dados usados y los descartados).
export function mezclar(lista) {
  for (let i = lista.length - 1; i > 0; i--) { const j = azar(i + 1); [lista[i], lista[j]] = [lista[j], lista[i]]; }
  return lista;
}

// LA RIVAL JUEGA PRIMERO: los objetos que trae en esta ronda y las combinaciones que pone en la mesa (su «tablero»).
// «forzar» solo existe para las capturas y las pruebas: { objetos: […], total: [mín, máx] }.
export function mesaDeLaRival(ronda, forzar = {}) {
  const base = NIVELES[ronda - 1], nivel = forzar.total ? { ...base, total: forzar.total, vale: [Math.min(base.vale[0], Math.floor(forzar.total[0] / base.grupos)), Math.max(base.vale[1], Math.ceil(forzar.total[1] / base.grupos))] } : base;
  const objetos = forzar.objetos || objetosDeNivel(nivel, entre0y1);
  return { objetos, tablero: tableroDe(nivel, entre0y1, objetos), negativo: negativoDe(nivel) };
}
// Lo que la rival va a jugar después de mi jugada (se ve antes): reforzar una combinación o lanzar un dado negativo.
// «forzar»: 'refuerzo' o 'negativo' (para las capturas).
export function planDeLaRival(ronda, tablero, forzar = null) {
  const nivel = NIVELES[ronda - 1];
  return planDe(forzar === 'negativo' ? { ...nivel, negativo: 10 } : forzar === 'refuerzo' ? { ...nivel, negativo: 0 } : nivel, tablero, entre0y1);
}
// Los dados con los que refuerza · lo que muestra cada dado negativo que lanza · su segunda oportunidad (otra combinación).
export const refuerzo = (ronda, cuantos) => refuerzoDe(NIVELES[ronda - 1], entre0y1, cuantos);
export const dadosNegativos = (ronda, cuantos, forzar = null) => Array.from({ length: cuantos }, (_, i) => (forzar && negativoDe(NIVELES[ronda - 1]).includes(forzar[i]) ? forzar[i] : tirarNegativo(NIVELES[ronda - 1], entre0y1)));
export const segundaDeLaRival = ronda => otroGrupo(NIVELES[ronda - 1], entre0y1);
// Un dado negativo cae sobre mi mano: lo que pasa (ver negativoEnMano en reglas.js). mano: [{ tipo, cara, candado }].
export const golpeNegativo = (mano, cara) => negativoEnMano(mano, cara, entre0y1);

// MI JUGADA (o unos dados de regalo): los dados salen con lo que ya mostraban. dados: [{ tipo, cara, menos }], en el
// orden en que se eligieron («menos» es lo que le quita la habilidad de la rival). «con»: { objetos, copia, primera,
// resta, regalo } (ver cuentaDeJugada en reglas.js). Devuelve:
//   primeras   lo que mostraban al salir de la mano (o del saco)
//   relanzados qué dados se lanzan otra vez por el trébol (los flojos)
//   finales    la cara de cada dado al final
//   cuenta     lo que vale cada dado, la suma, el combo, por cuánto se multiplica, el total y los efectos
export function lanzar(dados, con = {}, forzar = null) {
  const primeras = dados.map(d => d.cara), relanzados = aRelanzar(primeras, (con.objetos || []).includes('pan')), finales = [...primeras];
  relanzados.forEach((i, k) => { finales[i] = forzar && vale(dados[i].tipo, forzar[k]) ? forzar[k] : caraDe(dados[i].tipo); });
  return { primeras, relanzados, finales, cuenta: cuentaDeJugada(dados.map((d, i) => ({ tipo: d.tipo, cara: finales[i], menos: d.menos || 0 })), con) };
}
