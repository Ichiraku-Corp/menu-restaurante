// Servidor de mentira, solo para esta prueba.
// En el juego real este paso lo hace el servidor del local: decide lo que muestra cada dado cuando llega a la mano
// (o cuando se lanza otra vez), el cuadro de la rival, lo que ofrecen los tres y la tienda, lo guarda, y al lanzar
// hace la cuenta; el teléfono solo lo enseña y lo anima. Así nadie puede hacer trampa.
import { DADOS, TIENDA, FICHAS, HABILIDADES_DE_CARA, OBJETOS, DADOS_CON_PODER, aRelanzar, cuentaDeJugada, asaltar, romper, ofertasDeTienda, ofertasDePremio, seOfrece, negativoEnMano } from './reglas.js';
import { cuadroDe, cuadroEscrito } from './rival.js';

// LA SEMILLA DE LA RONDA. Todo lo que se sortea dentro de una ronda (cómo queda barajado el saco, lo que muestra cada
// dado, el cuadro de la rival…) sale de un número que se guarda con la partida: si se cierra el juego y se pulsa
// «Continuar», la ronda vuelve a ser la misma, con la misma suerte (no sirve salir y entrar para que toque otra cosa).
// Sin semilla (entre ronda y ronda: el premio y la tienda), se sortea de verdad.
let semilla = null;
const deVerdad = () => { const b = new Uint32Array(1); crypto.getRandomValues(b); return b[0]; };
// Un número entero de 32 bits: de la semilla, si la hay (cada vez da el siguiente de su serie), o sorteado de verdad.
function crudo() {
  if (semilla === null) return deVerdad();
  semilla = (semilla + 0x6D2B79F5) >>> 0;
  let t = semilla;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (t ^ (t >>> 14)) >>> 0;
}
export const sembrar = n => { semilla = n === null || n === undefined ? null : n >>> 0; };
export const nuevaSemilla = () => deVerdad();
// Un número entero al azar entre 0 y n − 1, sin favorecer a ninguno.
function azar(n) {
  const tope = Math.floor(0x100000000 / n) * n;
  let x;
  do x = crudo(); while (x >= tope);
  return x % n;
}
// Un número al azar entre 0 y 1 (sin llegar a 1), para las reglas que lo piden así.
const entre0y1 = () => crudo() / 0x100000000;
const caraDe = tipo => { const c = DADOS[tipo].caras; return c[azar(c.length)]; };
const vale = (tipo, cara) => cara !== undefined && cara !== null && DADOS[tipo].caras.includes(cara);

// Lo que muestra cada dado al llegar a la mano o al lanzarlo otra vez. tipos: por ejemplo ['yo3', 'yo7', 'yo12'].
// «forzar» solo existe para sacar capturas de una jugada concreta.
export function sortear(tipos, forzar) {
  return tipos.map((t, i) => (forzar && vale(t, forzar[i]) ? forzar[i] : caraDe(t)));
}

// Baraja una lista (el saco, al empezar la ronda y cada vez que vuelven a él los dados usados).
export function mezclar(lista) {
  for (let i = lista.length - 1; i > 0; i--) { const j = azar(i + 1); [lista[i], lista[j]] = [lista[j], lista[i]]; }
  return lista;
}

// EL CUADRO DE LA RIVAL en una ronda: su vida y lo que le cae en cada casilla. «con»: { extintor } (mi objeto le deja
// vacía la primera casilla). «forzar» solo existe para las capturas y las pruebas: { texto: un cuadro escrito a mano
// (ver cuadroEscrito en rival.js), vida }.
export function cuadroDeLaRival(ronda, con = {}, forzar = null) {
  if (forzar && forzar.texto !== undefined && forzar.texto !== null) { const q = cuadroEscrito(ronda, forzar.texto, forzar.vida || null); if (con.extintor) q.casillas[0].dados = []; return q; }
  const q = cuadroDe(ronda, entre0y1, con);
  if (forzar && forzar.vida) q.vida = q.vidaMax = forzar.vida;
  return q;
}

// Un dado negativo cae sobre mi mano: lo que pasa (ver negativoEnMano en reglas.js). mano: [{ tipo, cara, candado }].
export const golpeNegativo = (mano, cara) => negativoEnMano(mano, cara, entre0y1);

// MI JUGADA: los dados salen con lo que ya mostraban. dados: [{ tipo, cara }], en el orden en que se eligieron.
// «con»: { objetos, copia, primera, roja } (ver cuentaDeJugada en reglas.js). Devuelve:
//   primeras   lo que mostraban al salir de la mano
//   relanzados qué dados se lanzan otra vez por el trébol (los flojos)
//   finales    la cara de cada dado al final
//   cuenta     lo que vale cada dado, la suma, el combo, por cuánto se multiplica, la fuerza y los efectos
export function lanzar(dados, con = {}, forzar = null) {
  const primeras = dados.map(d => d.cara), relanzados = aRelanzar(primeras, (con.objetos || []).includes('pan')), finales = [...primeras];
  relanzados.forEach((i, k) => { finales[i] = forzar && vale(dados[i].tipo, forzar[k]) ? forzar[k] : caraDe(dados[i].tipo); });
  return { primeras, relanzados, finales, cuenta: cuentaDeJugada(dados.map((d, i) => ({ tipo: d.tipo, cara: finales[i] })), con) };
}
// EL GOLPE: mi jugada ya contada contra la casilla de esta jugada (mis poderes, el choque y el daño a su vida).
export const golpe = (cuadro, casilla, cuenta, con = {}) => asaltar(cuadro, casilla, cuenta, con);
// La ficha negra: rompe el dado más alto de la casilla (o su escudo).
export const fichaNegra = (cuadro, casilla) => romper(cuadro, casilla);

// EL PREMIO DE LOS TRES, antes de cada ronda: lo que ofrecen el ángel, el tío Johnny y el diablo. «forzar» solo existe
// para las capturas: 'angel:cara-estrella,johnny:fichas-roja-verde,diablo:objeto-calculabot' (o 'angel:nivel',
// 'johnny:dado-neon-roja', 'diablo:dado-picas20').
export function premios(corrida, forzar = null) {
  const o = ofertasDePremio(corrida, entre0y1);
  for (const parte of (forzar || '').split(',').filter(Boolean)) {
    const [quien, que] = parte.split(':'), [tipo, a, b] = (que || '').split('-');
    if (quien === 'angel' && tipo === 'cara' && HABILIDADES_DE_CARA[a]) o.angel = { que: 'cara', cara: a };
    else if (quien === 'angel' && tipo === 'nivel') o.angel = { que: 'nivel' };
    else if (quien === 'johnny' && tipo === 'fichas' && FICHAS[a] && FICHAS[b]) o.johnny = { que: 'fichas', fichas: [a, b], oro: o.johnny.oro || 2 };
    else if (quien === 'johnny' && tipo === 'dado' && DADOS_CON_PODER.includes(a) && FICHAS[b]) o.johnny = { que: 'dado', dado: a, ficha: b };
    else if (quien === 'diablo' && tipo === 'objeto' && OBJETOS[a] && !corrida.objetos.includes(a)) o.diablo = { que: 'objeto', objeto: a };
    else if (quien === 'diablo' && tipo === 'dado' && DADOS[a]) o.diablo = { que: 'dado', dado: a };
  }
  return o;
}
// Una ficha al azar (la del Libro de magia, al empezar cada ronda).
export const fichaAlAzar = () => { const f = Object.keys(FICHAS); return f[azar(f.length)]; };

// Las ofertas de la tienda, entre ronda y ronda: las sortea el servidor, una por cada hueco del mostrador (null si no
// queda nada que ofrecer ahí). «forzar» solo existe para sacar capturas: los artículos pedidos van primero, cada uno
// en un hueco de su sección.
export function ofertas(corrida, forzar) {
  const lista = ofertasDeTienda(corrida, entre0y1), pedidas = (forzar || []).filter(id => TIENDA[id] && seOfrece(corrida, id)), puestos = new Set();
  for (const id of pedidas) {
    if (lista.includes(id)) { puestos.add(lista.indexOf(id)); continue; }
    let i = 0, sitio = -1;
    for (const [seccion, cuantos] of [['objeto', 2], ['ficha', 2], ['dado', 3]]) { for (let k = 0; k < cuantos; k++, i++) if (sitio < 0 && TIENDA[id].seccion === seccion && !puestos.has(i)) sitio = i; }
    if (sitio >= 0) { lista[sitio] = id; puestos.add(sitio); }
  }
  return lista;
}
