// Servidor de mentira, solo para esta prueba.
// En el juego real este paso lo hace el servidor del local: decide lo que muestra cada dado cuando llega a la mano
// (o cuando se gira), lo que pone la rival en la mesa y los dados que suelta, lo guarda, y al lanzar hace la cuenta; el
// teléfono solo lo enseña y lo anima. Así nadie puede hacer trampa.
import { DADOS, TIENDA, aRelanzar, cuentaDeJugada, ofertasDeTienda, seOfrece } from './reglas.js';
import { NIVELES, tableroDe, objetosDeNivel, respuestaDe } from './rival.js';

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

// Lo que muestra cada dado al llegar a la mano o al girarlo. tipos: por ejemplo ['picas1', 'corazones2', 'espejo'].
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

// LA RIVAL JUEGA PRIMERO: los objetos que trae en esta ronda y los dados que pone en la mesa (su «tablero»).
// «forzar» solo existe para las capturas y las pruebas: { objetos: […], objetivo: [mín, máx] }.
export function mesaDeLaRival(ronda, forzar = {}) {
  const nivel = { ...NIVELES[ronda - 1], ...(forzar.objetivo ? { objetivo: forzar.objetivo, combos: Math.min(NIVELES[ronda - 1].combos, forzar.objetivo[1] < 60 ? 0 : 9) } : {}) };
  const objetos = forzar.objetos || objetosDeNivel(nivel, entre0y1);
  return { objetos, tablero: tableroDe(nivel, entre0y1, objetos) };
}
// La rival responde a una jugada: los dados que suelta.
export const respuesta = (ronda, cuantos) => respuestaDe(NIVELES[ronda - 1], entre0y1, cuantos);

// MI JUGADA: los dados salen con lo que ya mostraban en la mano. dados: [{ tipo, cara, menos }], en el orden en que se
// eligieron («menos» es lo que le quita la habilidad de la rival). «con»: { objetos, copia, primera } (ver
// cuentaDeJugada en reglas.js). Devuelve:
//   primeras   lo que mostraban al salir de la mano
//   relanzados qué dados se lanzan otra vez por el trébol (los flojos)
//   finales    la cara de cada dado al final
//   cuenta     lo que vale cada dado, la suma, el combo, por cuánto se multiplica, el total y los efectos
export function lanzar(dados, con = {}, forzar = null) {
  const primeras = dados.map(d => d.cara), relanzados = aRelanzar(primeras, (con.objetos || []).includes('pan')), finales = [...primeras];
  relanzados.forEach((i, k) => { finales[i] = forzar && vale(dados[i].tipo, forzar[k]) ? forzar[k] : caraDe(dados[i].tipo); });
  return { primeras, relanzados, finales, cuenta: cuentaDeJugada(dados.map((d, i) => ({ tipo: d.tipo, cara: finales[i], menos: d.menos || 0 })), con) };
}
