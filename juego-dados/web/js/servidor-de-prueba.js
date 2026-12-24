// Servidor de mentira, solo para esta prueba.
// En el juego real este paso lo hace el servidor del local: decide lo que muestra cada dado cuando llega a la mano
// (o cuando se gira), lo guarda, y al lanzar hace la cuenta; el teléfono solo lo enseña y lo anima.
// Así nadie puede hacer trampa.
import { DADOS, PREMIOS, TIENDA, aRelanzar, contar, cartas, masAlto, poderes, ofertasDeTienda, seOfrece } from './reglas.js';

// Un número entero al azar entre 0 y n − 1, sin favorecer a ninguno.
function azar(n) {
  const b = new Uint32Array(1), tope = Math.floor(0x100000000 / n) * n;
  do crypto.getRandomValues(b); while (b[0] >= tope);
  return b[0] % n;
}
const caraDe = tipo => { const c = DADOS[tipo].caras; return c[azar(c.length)]; };
const vale = (tipo, cara) => cara !== undefined && cara !== null && DADOS[tipo].caras.includes(cara);

// Lo que muestra cada dado al llegar a la mano o al girarlo. tipos: por ejemplo ['picas1', 'corazones2', 'espejo'].
// «forzar» solo existe para sacar capturas de una jugada concreta.
export function sortear(tipos, forzar) {
  return tipos.map((t, i) => (forzar && vale(t, forzar[i]) ? forzar[i] : caraDe(t)));
}

// Un índice al azar entre 0 y n − 1 (para la habilidad de la rival, que marca un dado de la mano).
export const elegir = n => azar(n);

// El premio que entra en la cinta: sale al azar según el peso de cada uno. «forzar» solo existe para sacar capturas.
export function premio(forzar) {
  if (forzar && PREMIOS[forzar]) return forzar;
  let k = azar(Object.values(PREMIOS).reduce((t, p) => t + p.peso, 0));
  for (const [id, p] of Object.entries(PREMIOS)) { if (k < p.peso) return id; k -= p.peso; }
  return 'golpe';
}

// Las ofertas de la tienda, entre ronda y ronda: las sortea el servidor. «forzar» solo existe para sacar capturas.
export function ofertas(corrida, forzar) {
  const pedidas = (forzar || []).filter(id => TIENDA[id] && seOfrece(corrida, id));
  return pedidas.length ? pedidas : ofertasDeTienda(corrida, () => azar(1e6) / 1e6);
}

// Baraja una lista (el saco, cada vez que vuelven a él los dados usados y los descartados).
export function mezclar(lista) {
  for (let i = lista.length - 1; i > 0; i--) { const j = azar(i + 1); [lista[i], lista[j]] = [lista[j], lista[i]]; }
  return lista;
}

// Lanzar: los dados salen con lo que ya mostraban en la mano. dados: [{ tipo, cara, menos }], donde «menos» es lo que
// le quita la habilidad de la rival. Devuelve:
//   primeras   lo que mostraban al salir de la mano
//   relanzados qué dados se lanzan otra vez por el trébol (los que valían 4 o menos)
//   finales    la cara de cada dado al final
//   valores    lo que vale cada dado al contar (J, Q y K, 10; la A, 11; menos lo que le quita la rival; el comodín, lo que copia)
//   palos      el palo de cada dado (para el color)
//   rangos     qué carta es cada dado (para el par, el trío y la escalera: una J y una Q valen 10 pero no son iguales)
//   cuenta     la suma, la jugada, si vale doble, el total y los efectos
export function lanzar(dados, forzar) {
  const primeras = dados.map(d => d.cara), relanzados = aRelanzar(primeras), finales = [...primeras];
  relanzados.forEach((i, k) => { finales[i] = forzar && vale(dados[i].tipo, forzar[k]) ? forzar[k] : caraDe(dados[i].tipo); });
  const c = cartas(dados.map(d => d.tipo), finales, dados.map(d => d.menos || 0));
  return { primeras, relanzados, finales, valores: c.valores, palos: c.palos, rangos: c.rangos, cuenta: contar(c.valores, c.palos, c.rangos) };
}

// El choque entero: los dos lanzan a la vez. lados = { yo: [{ tipo, cara, menos }], rival: [...] }.
// Hace falta resolver los dos lados juntos porque el espejo de uno copia el dado más alto del otro.
// Para cada lado devuelve lo mismo que «lanzar» y, además:
//   copia     lo más alto que lanzó el otro (lo que valen sus espejos)
//   poderes   los poderes de sus dados (fuego, dulce, ladrón), que actúan si gana el choque
export function chocar(lados, forzar = {}) {
  const r = {};
  for (const lado of Object.keys(lados)) {
    const dados = lados[lado], primeras = dados.map(d => d.cara), relanzados = aRelanzar(primeras), finales = [...primeras], f = forzar[lado];
    relanzados.forEach((i, k) => { finales[i] = f && vale(dados[i].tipo, f[k]) ? f[k] : caraDe(dados[i].tipo); });
    r[lado] = { primeras, relanzados, finales };
  }
  for (const [lado, otro] of [['yo', 'rival'], ['rival', 'yo']]) {
    const x = r[lado], dados = lados[lado];
    x.copia = masAlto(r[otro].finales);
    const c = cartas(dados.map(d => d.tipo), x.finales, dados.map(d => d.menos || 0), x.copia);
    x.valores = c.valores; x.palos = c.palos; x.rangos = c.rangos;
    x.cuenta = contar(x.valores, x.palos, x.rangos);
    x.poderes = poderes(dados.map(d => d.tipo));
  }
  return r;
}
