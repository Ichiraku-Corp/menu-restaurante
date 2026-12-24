// Repasa las reglas del juego (web/js/reglas.js y los niveles de web/js/rival.js) con otra calculadora escrita aparte:
//   · la baraja: que los 12 dados (3 de cada palo) tengan las 52 cartas, cada una en un solo dado, y 20 HUECOS (1 o 2 por
//     dado); y que, llenos, esos huecos lleven 4 caras de cada habilidad (escudo, trébol, estrella, calavera y comodín);
//   · TODAS las combinaciones posibles de 1, 2 y 3 cartas de la baraja (con y sin estrella, calavera y escudo): la suma
//     (J, Q y K valen 10; la A, 11), la jugada (par, color, escalera, trío o escalera de color) y el total;
//   · los dados sin palo (los especiales): suman y hacen par, trío y escalera, pero nunca color;
//   · el comodín, el espejo, el rayo, el trébol, el hueco (no vale nada) y la marca «−1» de la rival;
//   · el golpe (lo que diga el premio de la cinta: 1, o 2 con el golpe doble; y 1 más con calavera) y la cinta de premios;
//   · LA PARTIDA DE 10 RONDAS: con qué se empieza, lo que se cobra al ganar una ronda, la tienda (precios, lo que hace
//     cada compra, hasta dónde se puede subir cada cosa y qué se ofrece) y lo que trae la rival en cada nivel;
//   · y dice cada cuánto sale cada jugada al lanzar 3 dados de la baraja al azar (vacía, como se empieza, y llena).
// uso: node comprobar-reglas.mjs
import { contar, cartas, valores, paloDe, aRelanzar, masAlto, poderes, golpe, emblema, esNumero, valorDe, sitios, DADOS, BARAJA, PALOS, LETRAS, HABILIDADES_DE_CARA, JUGADAS, PREMIOS, VE_CINTA, SACO_BASE, DADOS_CON_PODER, GIROS, DESCARTES, VIDA, MANO, MAX_TIRO, ROBA, RAYO, COMODIN_SOLO, SE_RELANZA, HUECO, RONDAS, barajaCon, esFloja, TIENDA, comprar, puedeComprar, seOfrece, objetivos, ofertasDeTienda, nuevaCorrida, premioDeRonda, MIN_SACO, MAX_VIDA, MAX_CAMBIOS, MAX_ESCUDOS, EN_TIENDA, OTRAS_OFERTAS } from '../web/js/reglas.js';
import { premio, ofertas } from '../web/js/servidor-de-prueba.js';
import { NIVELES, sacoDeNivel } from '../web/js/rival.js';

let revisadas = 0, fallos = 0;
const mal = (...que) => { fallos++; if (fallos < 12) console.log(...que); };
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ------------------------------------------------------------------ la baraja, escrita aparte cara por cara
// Cada dado es de un solo palo: sus cartas y, después del «+», sus caras de habilidad.
const BARAJA_APARTE = {
  picas1: 'A 2 5 8 J + escudo', picas2: '3 6 9 Q + trebol estrella', picas3: '4 7 10 K + calavera comodin',
  corazones1: 'A 2 5 8 J + trebol', corazones2: '3 6 9 Q + estrella calavera', corazones3: '4 7 10 K + comodin escudo',
  diamantes1: 'A 2 5 8 J + estrella', diamantes2: '3 6 9 Q + calavera comodin', diamantes3: '4 7 10 K + escudo trebol',
  treboles1: 'A 2 5 8 J + calavera', treboles2: '3 6 9 Q + comodin escudo', treboles3: '4 7 10 K + trebol estrella',
};
const NOMBRES_DE_PALOS = ['picas', 'corazones', 'diamantes', 'treboles'], HABILIDADES = ['escudo', 'trebol', 'estrella', 'calavera', 'comodin'];
const TRECE = ['A', 2, 3, 4, 5, 6, 7, 8, 9, 10, 'J', 'Q', 'K'];                    // las 13 cartas de un palo, en orden
const leer = c => (/^\d+$/.test(c) ? +c : c);
revisadas++;
if (!igual(Object.keys(PALOS), NOMBRES_DE_PALOS)) mal('LOS PALOS NO SON PICAS, CORAZONES, DIAMANTES Y TRÉBOLES', Object.keys(PALOS));
revisadas++;
if (!igual(BARAJA, Object.keys(BARAJA_APARTE)) || !igual(SACO_BASE, BARAJA)) mal('LA BARAJA NO SON LOS 12 DADOS ACORDADOS', BARAJA);
revisadas++;
if (!igual(Object.keys(HABILIDADES_DE_CARA), HABILIDADES)) mal('LAS CARAS DE HABILIDAD NO SON LAS CINCO ACORDADAS', Object.keys(HABILIDADES_DE_CARA));
const vistas = new Set(), cuantas = {}, dadoDe = {};                               // dadoDe['Q de picas'] = en qué dado va
// La baraja se empieza VACÍA: cada dado con sus cartas y sus huecos. LLENA (los 20 huecos con su cara de habilidad) es la
// que se acordó antes de la partida de 10 rondas, y es la que va trayendo la rival nivel a nivel.
const LLENA = Object.fromEntries(barajaCon(20).map(d => [d.base, d.caras]));
for (const [id, texto] of Object.entries(BARAJA_APARTE)) {
  const d = DADOS[id], [suyas, hab] = texto.split(' + ').map(x => x.split(' ').map(leer)), palo = id.replace(/\d/, '');
  revisadas++;
  const llena = LLENA[id];
  if (!d || !d.carta || d.forma !== 'cubo' || d.caras.length !== 6 || llena.length !== 6 || new Set(llena).size !== 6 || d.palo !== palo) { mal('UN DADO DE LA BARAJA NO TIENE 6 CARAS DISTINTAS DE SU PALO', id); continue; }
  revisadas++;
  if (!igual([...llena].map(String).sort(), [...suyas, ...hab].map(String).sort())) mal('UN DADO DE LA BARAJA, LLENO, NO TIENE LAS CARAS ACORDADAS', id, llena);
  revisadas++;                                    // vacío: las mismas cartas en el mismo sitio, y un hueco donde iría cada cara de habilidad
  if (!igual(d.caras, llena.map(c => (HABILIDADES.includes(c) ? HUECO : c))) || d.caras.filter(c => c === HUECO).length !== hab.length) mal('UN DADO DE LA BARAJA NO EMPIEZA CON SUS CARTAS Y SUS HUECOS', id, d.caras);
  for (const c of suyas) {
    revisadas++; vistas.add(c + ' de ' + palo); dadoDe[c + ' de ' + palo] = id;
    if (!d.caras.includes(c) || paloDe(id, c) !== palo) mal('UNA CARTA NO ESTÁ EN SU DADO O LLEVA OTRO PALO', id, c, palo, paloDe(id, c));
  }
  for (const h of hab) { revisadas++; cuantas[h] = (cuantas[h] || 0) + 1; if (paloDe(id, h) !== null) mal('UNA CARA DE HABILIDAD DICE QUE TIENE PALO', id, h); }
  revisadas++;
  if (hab.length < 1 || hab.length > 2) mal('UN DADO DE LA BARAJA NO TIENE 1 O 2 CARAS DE HABILIDAD', id, hab);
}
revisadas++;
const todasLasCaras = BARAJA.reduce((t, id) => t + DADOS[id].caras.length, 0);
if (vistas.size !== 52 || todasLasCaras !== 72) mal(`LA BARAJA NO TIENE 52 CARTAS DISTINTAS EN 72 CARAS: ${vistas.size} cartas en ${todasLasCaras} caras`);
revisadas++;
if (!igual(Object.keys(cuantas).sort(), [...HABILIDADES].sort()) || Object.values(cuantas).some(n => n !== 4)) mal('NO HAY 4 CARAS DE CADA HABILIDAD', cuantas);
// en cada palo, cada habilidad sale una sola vez (repartidas por igual)
for (const palo of NOMBRES_DE_PALOS) {
  const suyas = [1, 2, 3].flatMap(n => LLENA[palo + n].filter(c => HABILIDADES.includes(c)));
  revisadas++;
  if (!igual([...suyas].sort(), [...HABILIDADES].sort())) mal('UN PALO NO TIENE UNA CARA DE CADA HABILIDAD', palo, suyas);
}
// los huecos se llenan por turnos y las cinco habilidades van saliendo parejas: con «n» huecos llenos hay justo n, y
// ninguna habilidad lleva más de 2 de ventaja a otra
revisadas++;
if (BARAJA.reduce((t, id) => t + DADOS[id].caras.filter(c => c === HUECO).length, 0) !== 20) mal('LA BARAJA NO EMPIEZA CON 20 HUECOS');
for (let n = 0; n <= 20; n++) {
  const caras = barajaCon(n).flatMap(d => d.caras), por = HABILIDADES.map(h => caras.filter(c => c === h).length), llenos = por.reduce((a, b) => a + b, 0);
  revisadas++;
  if (llenos !== n || caras.filter(c => c === HUECO).length !== 20 - n || Math.max(...por) - Math.min(...por) > 2) mal('AL LLENAR HUECOS, LA BARAJA NO QUEDA COMO DEBE', n, por);
}
// tres cartas seguidas del mismo palo van en tres dados distintos, para que se pueda armar la escalera de color. De las 12
// escaleras de cada palo se pueden las 11 que van del 2-3-4 al Q-K-A; la A-2-3 no (la A y el 2 comparten dado).
for (const palo of NOMBRES_DE_PALOS) for (let i = 0; i + 2 <= 13; i++) {
  const tres = [TRECE[i % 13], TRECE[(i + 1) % 13], TRECE[(i + 2) % 13]], dados = new Set(tres.map(c => dadoDe[c + ' de ' + palo]));
  revisadas++;
  if ((dados.size === 3) !== (i !== 0)) mal('UNA ESCALERA DE COLOR NO SE PUEDE ARMAR (O LA A-2-3 SÍ)', palo, tres, [...dados]);
}
revisadas++;
if (paloDe('picante', 8) !== null || paloDe('espejo', 'espejo') !== null || paloDe('picas3', 'comodin') !== null || paloDe('picas1', 3) !== 'picas') mal('EL PALO DE UN DADO NO CUADRA');
// lo que vale cada carta y su sitio en la escalera
revisadas++;
if (!igual(LETRAS, { A: 11, J: 10, Q: 10, K: 10 }) || RAYO !== 20 || COMODIN_SOLO !== 10) mal('J, Q Y K NO VALEN 10, LA A NO VALE 11, EL RAYO NO VALE 20 O EL COMODÍN SOLO NO VALE 10');
for (const [cara, debe, es, sitio] of [['A', 11, true, [1, 14]], ['J', 10, true, [11]], ['Q', 10, true, [12]], ['K', 10, true, [13]], [7, 7, true, [7]], [10, 10, true, [10]], [12, 12, true, []], [16, 16, true, []], ['rayo', 20, false, []], ['comodin', null, false, []], ['escudo', null, false, []]]) {
  revisadas++;
  if (valorDe(cara) !== debe || esNumero(cara) !== es || !igual(sitios(cara), sitio)) mal('LO QUE VALE UNA CARA NO CUADRA', cara, valorDe(cara), esNumero(cara), sitios(cara));
}

// ------------------------------------------------------------------ las jugadas, con otra calculadora
const BONO = { 'Escalera de color': 20, 'Trío': 10, 'Escalera': 8, 'Color': 6, 'Par': 2, 'Nada': 0 };
revisadas++;
if (!igual(JUGADAS.map(j => [j.nombre, j.bono]), Object.entries(BONO).filter(([n]) => n !== 'Nada'))) mal('LAS JUGADAS NO VALEN LO ACORDADO', JUGADAS.map(j => [j.nombre, j.bono]));
// Lo que vale una carta en la suma, y los puestos que puede ocupar en una escalera (la A, el primero o el último).
const VALE = c => (c === 'A' ? 11 : c === 'J' || c === 'Q' || c === 'K' ? 10 : c);
const PUESTOS = c => (c === 'A' ? [1, 14] : c === 'J' ? [11] : c === 'Q' ? [12] : c === 'K' ? [13] : c >= 1 && c <= 10 ? [c] : []);
function aparte(cs) {                             // cs: cada carta es [carta, palo o null]. La escalera y el color piden justo 3
  const tres = cs.length === 3, distintas = new Set(cs.map(c => c[0])).size;
  let escalera = false;
  if (tres) for (const a of PUESTOS(cs[0][0])) for (const b of PUESTOS(cs[1][0])) for (const c of PUESTOS(cs[2][0])) if (Math.max(a, b, c) - Math.min(a, b, c) === 2 && new Set([a, b, c]).size === 3) escalera = true;
  const color = tres && cs.every(c => c[1] && c[1] === cs[0][1]);
  if (escalera && color) return 'Escalera de color';
  if (tres && distintas === 1) return 'Trío';
  if (escalera) return 'Escalera';
  if (color) return 'Color';
  return distintas < cs.length ? 'Par' : 'Nada';
}
function revisar(cs, extra = []) {
  const nombre = aparte(cs), suma = cs.reduce((t, c) => t + VALE(c[0]), 0), doble = extra.includes('estrella');
  const c = contar([...cs.map(x => VALE(x[0])), ...extra], [...cs.map(x => x[1]), ...extra.map(() => null)], [...cs.map(x => x[0]), ...extra.map(() => null)]);
  revisadas++;
  if (c.suma !== suma || c.bono !== BONO[nombre] || (c.jugada ? c.jugada.nombre : 'Nada') !== nombre || c.total !== (suma + BONO[nombre]) * (doble ? 2 : 1)
    || c.calavera !== extra.includes('calavera') || c.escudos !== extra.filter(x => x === 'escudo').length) mal('NO CUADRA', cs, extra, c);
  return nombre;
}
// todas las combinaciones de 1, 2 y 3 cartas de la baraja (se pueden repetir: un comodín copia otra carta)
const MAZO = [];
for (const palo of NOMBRES_DE_PALOS) for (const c of TRECE) MAZO.push([c, palo]);
const EXTRAS = [[], ['estrella'], ['calavera', 'nada'], ['estrella', 'escudo', 'trebol']];
for (const a of MAZO) {
  for (const extra of EXTRAS) revisar([a], extra);
  for (const b of MAZO) {
    for (const extra of EXTRAS) revisar([a, b], extra);
    for (const c of MAZO) { revisar([a, b, c]); revisar([a, b, c], ['estrella']); }
  }
}
// los dados sin palo (los especiales, el espejo, el rayo): suman y hacen par, trío y escalera, pero nunca color
for (let a = 0; a <= 20; a++) for (let b = 0; b <= 20; b++) {
  revisar([[a, null], [b, null]]);
  for (let c = 0; c <= 20; c++) { revisar([[a, null], [b, null], [c, null]]); revisar([[a, 'picas'], [b, 'picas'], [c, null]]); revisar([[a, 'corazones'], [b, null], [c, 'corazones']], ['estrella']); }
}
// los números de los especiales mezclados con las cartas: un 10 de un especial es igual que un 10 de la baraja, no que una K
for (const a of MAZO) for (let b = 2; b <= 20; b += 2) { revisar([a, [b, null]]); for (const c of MAZO) revisar([a, [b, null], c]); }
// con 4 o 5 dados (no pasa en un choque, que es de 3 dados como mucho): no hay escalera ni color; par o trío si se repiten
for (const [ns, debe] of [[[5, 5, 5, 5], 'Trío'], [[2, 3, 4, 5], null], [[2, 2, 9, 9, 4], 'Par'], [[7, 7, 7, 2, 3], 'Trío']]) {
  const c = contar(ns, ns.map(() => 'picas')); revisadas++;
  if ((c.jugada ? c.jugada.nombre : null) !== debe) mal('CON MÁS DE 3 DADOS LA JUGADA NO CUADRA', ns, c.jugada);
}

// ------------------------------------------------------------------ lo que vale cada dado lanzado
// [tipos, caras, la marca «−1», lo que copia el espejo] → [valores, palos, cartas, total, jugada]
const P = 'picas', C = 'corazones', D = 'diamantes';
const CASOS = [
  // las figuras valen 10 y la A vale 11; para las jugadas cuenta la carta, no lo que vale
  [['picas1', 'picas2', 'picas3'], ['J', 'Q', 'K'], [], 0, [10, 10, 10], [P, P, P], ['J', 'Q', 'K'], 50, 'Escalera de color'],
  [['picas1', 'corazones1'], ['J', 'J'], [], 0, [10, 10], [P, C], ['J', 'J'], 22, 'Par'],
  [['picas1', 'corazones2'], ['J', 'Q'], [], 0, [10, 10], [P, C], ['J', 'Q'], 20, null],
  [['picas2', 'picas3', 'corazones1'], ['Q', 'K', 'A'], [], 0, [10, 10, 11], [P, P, C], ['Q', 'K', 'A'], 39, 'Escalera'],
  [['picas1', 'corazones1', 'diamantes2'], ['A', 2, 3], [], 0, [11, 2, 3], [P, C, D], ['A', 2, 3], 24, 'Escalera'],      // la A, antes del 2…
  [['picas3', 'corazones1', 'diamantes1'], ['K', 'A', 2], [], 0, [10, 11, 2], [P, C, D], ['K', 'A', 2], 23, null],        // …o después de la K, no en medio
  [['picas1', 'picas2', 'picas3'], ['A', 3, 4], [], 0, [11, 3, 4], [P, P, P], ['A', 3, 4], 24, 'Color'],
  [['picas3', 'corazones3', 'diamantes3'], [7, 7, 7], [], 0, [7, 7, 7], [P, C, D], [7, 7, 7], 31, 'Trío'],
  // la marca «−1» baja lo que vale el dado, no cambia la carta ni el palo, y nunca baja de 0
  [['picas1', 'picas2', 'picas3'], ['J', 'Q', 'K'], [1, 0, 0], 0, [9, 10, 10], [P, P, P], ['J', 'Q', 'K'], 49, 'Escalera de color'],
  [['picas1', 'picas2', 'picas3'], [2, 3, 4], [0, 0, 1], 0, [2, 3, 3], [P, P, P], [2, 3, 4], 28, 'Escalera de color'],
  [['picas1', 'corazones1'], [8, 8], [0, 1], 0, [8, 7], [P, C], [8, 8], 17, 'Par'],
  [['picas1'], [2], [5], 0, [0], [P], [2], 0, null],
  // el comodín copia mi dado más alto (si dos valen lo mismo, la carta más alta), con lo que vale, su carta y su palo; solo, vale 10
  [['picas1', 'corazones2', 'diamantes2'], ['A', 3, 'comodin'], [], 0, [11, 3, 11], [P, C, P], ['A', 3, 'A'], 27, 'Par'],
  [['picas3', 'corazones3', 'diamantes2'], ['K', 10, 'comodin'], [], 0, [10, 10, 10], [P, C, P], ['K', 10, 'K'], 32, 'Par'],
  [['corazones3', 'picas3', 'diamantes2'], [10, 'K', 'comodin'], [], 0, [10, 10, 10], [C, P, P], [10, 'K', 'K'], 32, 'Par'],
  [['picas1', 'picas2', 'diamantes2'], [2, 3, 'comodin'], [], 0, [2, 3, 3], [P, P, P], [2, 3, 3], 14, 'Color'],
  [['picas1', 'corazones1', 'diamantes2'], [8, 8, 'comodin'], [], 0, [8, 8, 8], [P, C, P], [8, 8, 8], 34, 'Trío'],
  [['picas1', 'picas3'], ['A', 'comodin'], [1, 0], 0, [10, 10], [P, P], ['A', 'A'], 22, 'Par'],                           // copia lo que vale el dado, ya con la marca
  [['picas3'], ['comodin'], [], 0, [10], [null], [10], 10, null],
  [['picas3', 'corazones3'], ['comodin', 'comodin'], [], 0, [10, 10], [null, null], [10, 10], 22, 'Par'],
  [['picas3', 'picas2'], ['comodin', 'estrella'], [], 0, [10, 'estrella'], [null, null], [10, null], 20, null],
  [['picante', 'picas3'], [12, 'comodin'], [], 0, [12, 12], [null, null], [12, 12], 26, 'Par'],                           // un especial no tiene palo
  [['critico', 'picas3'], ['rayo', 'comodin'], [], 0, [20, 20], [null, null], [20, 20], 42, 'Par'],
  [['espejo', 'picas3'], ['espejo', 'comodin'], [], 7, [7, 7], [null, null], [7, 7], 16, 'Par'],
  [['espejo', 'picas3'], ['espejo', 'comodin'], [], 0, ['nada', 10], [null, null], [null, 10], 10, null],
  // el espejo vale lo que copia (nada si el rival no lanzó nada que valga): copia el número, no la carta ni el palo
  [['espejo', 'diamantes2'], ['espejo', 6], [], 6, [6, 6], [null, D], [6, 6], 14, 'Par'],
  [['espejo', 'picas1'], ['espejo', 'A'], [], 11, [11, 11], [null, P], [11, 'A'], 22, null],
  [['espejo', 'picas3'], ['espejo', 'K'], [], 10, [10, 10], [null, P], [10, 'K'], 20, null],
  [['espejo', 'picas3'], ['espejo', 10], [], 10, [10, 10], [null, P], [10, 10], 22, 'Par'],
  [['espejo', 'espejo'], ['espejo', 'espejo'], [], 0, ['nada', 'nada'], [null, null], [null, null], 0, null],
  [['espejo', 'critico'], ['espejo', 'rayo'], [1, 1], 4, [4, 20], [null, null], [4, 20], 24, null],
  // los especiales: sus números se mezclan con las cartas (un 10 es un 10, no una K; un 12 no es una Q)
  [['critico', 'ladron', 'dulce'], ['rayo', 10, 10], [0, 1, 0], 0, [20, 9, 10], [null, null, null], [20, 10, 10], 41, 'Par'],
  [['picas1', 'picante', 'ladron'], [8, 8, 8], [], 0, [8, 8, 8], [P, null, null], [8, 8, 8], 34, 'Trío'],
  [['picante', 'picas3', 'ladron'], [6, 7, 8], [], 0, [6, 7, 8], [null, P, null], [6, 7, 8], 29, 'Escalera'],
  [['picas2', 'picante', 'corazones1'], [9, 10, 'J'], [], 0, [9, 10, 10], [P, null, C], [9, 10, 'J'], 37, 'Escalera'],
  [['picas1', 'ladron', 'picas3'], ['J', 12, 'K'], [], 0, [10, 12, 10], [P, null, P], ['J', 12, 'K'], 32, null],
  [['picas3', 'picante'], [10, 10], [], 0, [10, 10], [P, null], [10, 10], 22, 'Par'],
  [['picas3', 'picante'], ['K', 10], [], 0, [10, 10], [P, null], ['K', 10], 20, null],
  [['doble', 'doble', 'picas3'], [16, 16, 'calavera'], [], 0, [16, 16, 'calavera'], [null, null, null], [16, 16, null], 34, 'Par'],
  [['picante', 'ladron', 'fuego'], [8, 10, 12], [], 0, [8, 10, 12], [null, null, null], [8, 10, 12], 30, null],
  // un hueco no vale nada (ni suma, ni hace jugada, ni tiene palo)
  [['picas1', 'picas2'], ['hueco', 9], [], 0, ['hueco', 9], [null, P], [null, 9], 9, null],
  [['picas1', 'picas2', 'picas3'], ['hueco', 'hueco', 'hueco'], [], 0, ['hueco', 'hueco', 'hueco'], [null, null, null], [null, null, null], 0, null],
  [['picas2', 'corazones2', 'diamantes1'], [9, 9, 'hueco'], [], 0, [9, 9, 'hueco'], [P, C, null], [9, 9, null], 20, 'Par'],
  [['picas3', 'picas1'], ['comodin', 'hueco'], [], 0, [10, 'hueco'], [null, null], [10, null], 10, null],
  // las caras de habilidad no suman
  [['picas1', 'picas2', 'picas3'], ['escudo', 'estrella', 'calavera'], [], 0, ['escudo', 'estrella', 'calavera'], [null, null, null], [null, null, null], 0, null],
  [['picas1', 'picas2'], ['A', 'estrella'], [], 0, [11, 'estrella'], [P, null], ['A', null], 22, null],
  [['espejo', 'picas2', 'corazones1'], ['espejo', 'estrella', 5], [], 5, [5, 'estrella', 5], [null, null, C], [5, null, 5], 24, 'Par'],
];
for (const [tipos, caras, menos, copia, valen, palos, rangos, total, jugada] of CASOS) {
  const k = cartas(tipos, caras, menos, copia), c = contar(k.valores, k.palos, k.rangos); revisadas++;
  if (!igual(k.valores, valen) || !igual(k.palos, palos) || !igual(k.rangos, rangos) || c.total !== total || (c.jugada ? c.jugada.nombre : null) !== jugada) mal('LO QUE VALE UN TIRO NO CUADRA', tipos, caras, menos, copia, k, c.total, c.jugada && c.jugada.nombre);
  revisadas++;
  if (!igual(valores(caras, menos, copia), valen)) mal('LOS VALORES SIN PALO NO CUADRAN', caras, valores(caras, menos, copia));
}
// el trébol: solo relanza los dados que valen 4 o menos, y solo si hay trébol (la A vale 11: no se relanza)
revisadas++;
if (SE_RELANZA !== 4) mal('EL TRÉBOL NO RELANZA LOS DADOS CON 4 O MENOS');
for (const [caras, debe] of [[[2, 4, 5, 'trebol'], [0, 1]], [[2, 3, 4], []], [['trebol', 'nada', 'calavera', 2], [3]], [['trebol'], []], [[4, 3, 'trebol', 'trebol', 6], [0, 1]], [['A', 'trebol', 3], [2]], [['trebol', 'K', 'comodin', 5], []]]) {
  revisadas++; if (!igual(aRelanzar(caras), debe)) mal('EL TRÉBOL NO CUADRA', caras, aRelanzar(caras));
}
// con la baraja de huecos, el trébol relanza también los huecos (son «flojos», como las cartas de 4 o menos)
for (const [caras, debe] of [[['hueco', 'trebol', 9], [0]], [['hueco', 'hueco', 'trebol'], [0, 1]], [['hueco', 2, 9], []], [['trebol', 'hueco', 4], [1, 2]]]) {
  revisadas++; if (!igual(aRelanzar(caras), debe)) mal('EL TRÉBOL CON HUECOS NO CUADRA', caras, aRelanzar(caras));
}
for (const [cara, debe] of [['hueco', true], ['nada', true], [2, true], [4, true], [5, false], ['A', false], ['K', false], ['estrella', false], ['escudo', false], ['rayo', false]]) {
  revisadas++; if (esFloja(cara) !== debe) mal('UNA CARA ES FLOJA (O NO) Y NO DEBÍA', cara);
}
revisadas++;
if (GIROS !== 2 || DESCARTES !== 2) mal('NO SE EMPIEZA CON 2 GIROS Y 2 DESCARTES POR RONDA');
// lo que copia un espejo: lo más alto que vale un dado del rival (el rayo 20, la A 11, las figuras 10; un comodín solo, 10)
for (const [caras, debe] of [[[2, 'rayo', 'nada'], 20], [['espejo', 'nada', 'calavera'], 0], [[3, 8, 5], 8], [[], 0], [['K', 9], 10], [['A', 'K'], 11], [['comodin'], 10], [['comodin', 5], 5], [['comodin', 'estrella'], 10]]) {
  revisadas++; if (masAlto(caras) !== debe) mal('EL MÁS ALTO NO CUADRA', caras, masAlto(caras));
}
for (const [tipos, debe] of [[[BARAJA[0], 'fuego', 'fuego', 'ladron', 'espejo'], ['fuego', 'ladron']], [['dulce'], ['dulce']], [[BARAJA[5], 'critico', 'doble', 'picante', 'espejo', BARAJA[11]], []]]) {
  revisadas++; if (!igual(poderes(tipos), debe)) mal('LOS PODERES NO CUADRAN', tipos, poderes(tipos));
}
// las caras de los siete dados especiales (y de los cuatro dados de símbolo de antes, que ya no van en ningún saco)
const pares = [2, 4, 6, 8, 10, 12];
const debenTener = { espejo: ['espejo'], ladron: pares, dulce: pares, fuego: pares, picante: [6, 8, 10, 12], doble: [4, 8, 12, 16], critico: [...pares, 'rayo'] };
const deAntes = { calavera: [2, 4, 6, 'calavera'], moneda: ['estrella', 'nada'], trebol: [6, 8, 10, 12, 'trebol'], escudo: ['escudo', 'nada'] };
const orden = l => [...l].sort((a, b) => String(a).localeCompare(String(b)));
for (const [id, debe] of Object.entries({ ...debenTener, ...deAntes })) {
  revisadas++;
  if (!igual(orden(new Set(DADOS[id].caras)), orden(debe)) || DADOS[id].palo || DADOS[id].carta) mal('LAS CARAS DE UN DADO ESPECIAL NO CUADRAN', id, DADOS[id].caras);
}
if (DADOS.critico.caras.filter(c => c === 'rayo').length !== 2 || DADOS.critico.caras.length !== 20) mal('EL DADO CRÍTICO NO ES DE 20 CARAS CON 2 RAYOS');

// ------------------------------------------------------------------ el golpe, la cinta y el saco
// el golpe: la vida que diga el premio de la cinta (1, o 2 con el golpe doble) y 1 más con calavera
for (const [calavera, cual, debe] of [[false, 'golpe', 1], [true, 'golpe', 2], [false, 'doble', 2], [true, 'doble', 3], [false, 'ladron', 1], [true, 'ladron', 2]]) {
  revisadas++;
  if (golpe({ calavera }, cual) !== debe) mal('EL GOLPE NO CUADRA', calavera, cual, golpe({ calavera }, cual));
}
// la cinta: tres premios a la vista; golpe, golpe doble y ladrón, que salen 3, 4 y 2 de cada 9 veces; solo el ladrón roba
revisadas++;
if (VE_CINTA !== 3 || !igual(Object.entries(PREMIOS).map(([id, p]) => [id, p.peso, p.golpe, !!p.roba]), [['golpe', 3, 1, false], ['doble', 4, 2, false], ['ladron', 2, 1, true]])) mal('LA CINTA NO TIENE LOS PREMIOS ACORDADOS', PREMIOS);
{                                               // el servidor de prueba los reparte según su peso (90.000 premios: cada uno a menos de 1 punto de lo que le toca)
  const veces = { golpe: 0, doble: 0, ladron: 0 }, N = 90000;
  for (let i = 0; i < N; i++) veces[premio()]++;
  for (const [id, p] of Object.entries(PREMIOS)) { revisadas++; if (Math.abs(100 * veces[id] / N - 100 * p.peso / 9) > 1) mal('EL PREMIO NO SALE CADA CUANTO DEBE', id, veces[id]); }
  revisadas++; if (premio('ladron') !== 'ladron' || !(premio('nada-de-esto') in PREMIOS)) mal('NO SE PUEDE FIJAR UN PREMIO PARA LAS CAPTURAS');
}
// el saco con el que se empieza: los 12 dados de la baraja (los 7 especiales se compran en la tienda)
revisadas++;
if (SACO_BASE.length !== 12 || DADOS_CON_PODER.length !== 7 || SACO_BASE.some(t => !DADOS[t] || DADOS_CON_PODER.includes(t)) || !igual(orden(DADOS_CON_PODER), orden(Object.keys(debenTener)))) mal('EL SACO NO SON LOS 12 DADOS DE LA BARAJA, O LOS ESPECIALES NO SON LOS 7');
// la marca por la que se reconoce cada dado tapado: cada especial la suya; los 12 de la baraja, la de su palo (cuatro marcas, tres dados cada una)
revisadas++;
const marcas = new Set(DADOS_CON_PODER.map(emblema)), deCartas = BARAJA.map(emblema);
if (marcas.size !== 7 || marcas.has(null) || marcas.has(undefined) || new Set(deCartas).size !== 4 || deCartas.some(m => !m || marcas.has(m)) || BARAJA.some(id => emblema(id) !== PALOS[DADOS[id].palo].icono)) mal('LAS MARCAS DE LOS DADOS TAPADOS NO CUADRAN');
if (MAX_TIRO !== 3 || ROBA !== 2 || VIDA !== 3 || MANO !== 5 || RONDAS !== 10) mal('NO SON LAS REGLAS DE LA PARTIDA: 10 rondas a 3 de vida, mano de 5, 3 dados por choque y robar 2');

// ------------------------------------------------------------------ la partida de 10 rondas: lo que se lleva, la tienda y los niveles
// Los precios, escritos aparte.
const PRECIOS = { 'cara-escudo': 3, 'cara-trebol': 1, 'cara-estrella': 3, 'cara-calavera': 2, 'cara-comodin': 3, 'dado-picante': 4, 'dado-doble': 4, 'dado-espejo': 3, 'dado-critico': 3, 'dado-ladron': 4, 'dado-dulce': 4, 'dado-fuego': 3,
  duplicador: 3, tijera: 1, giro: 3, descarte: 3, corazon: 9, escudo: 5 };
revisadas++;
if (!igual(orden(Object.keys(TIENDA)), orden(Object.keys(PRECIOS))) || Object.keys(PRECIOS).some(id => TIENDA[id].precio !== PRECIOS[id])) mal('LOS PRECIOS DE LA TIENDA NO SON LOS ACORDADOS', Object.fromEntries(Object.entries(TIENDA).map(([id, a]) => [id, a.precio])));
revisadas++;
if (MIN_SACO !== 8 || MAX_VIDA !== 5 || MAX_CAMBIOS !== 4 || MAX_ESCUDOS !== 1 || EN_TIENDA !== 4 || OTRAS_OFERTAS !== 1) mal('LOS TOPES DE LA TIENDA NO SON LOS ACORDADOS');
// se empieza desde cero: ronda 1, sin monedas, los 12 dados con sus 20 huecos, 2 giros, 2 descartes, 3 de vida y sin escudo
const huecosDe = c => c.dados.reduce((t, d) => t + d.caras.filter(x => x === HUECO).length, 0);
{
  const c = nuevaCorrida(); revisadas++;
  if (c.ronda !== 1 || c.monedas !== 0 || c.dados.length !== 12 || huecosDe(c) !== 20 || c.giros !== 2 || c.descartes !== 2 || c.vida !== 3 || c.escudo !== 0 || !igual(c.dados.map(d => d.base), BARAJA) || new Set(c.dados.map(d => d.k)).size !== 12) mal('LA PARTIDA NO EMPIEZA DESDE CERO', c);
  c.dados[0].caras[5] = 'x'; revisadas++;
  if (DADOS[BARAJA[0]].caras[5] !== HUECO || nuevaCorrida().dados[0].caras[5] !== HUECO) mal('CAMBIAR UN DADO DE UNA PARTIDA CAMBIA LA BARAJA DE TODAS');
}
// al ganar una ronda: 4 monedas y 1 más por cada corazón que quede
for (const [vida, debe] of [[1, 5], [2, 6], [3, 7], [5, 9], [0, 4]]) { revisadas++; if (premioDeRonda(vida) !== debe) mal('LO QUE SE COBRA AL GANAR UNA RONDA NO CUADRA', vida, premioDeRonda(vida)); }
// cada compra cobra su precio y hace justo lo suyo; sin monedas no se compra
for (const id of Object.keys(PRECIOS)) {
  const c = nuevaCorrida(), pide = TIENDA[id].pide || null, k = pide ? 4 : null, antes = JSON.parse(JSON.stringify(c));
  c.monedas = PRECIOS[id] - 1; revisadas++;
  if (puedeComprar(c, id) || comprar(c, id, k) || c.monedas !== PRECIOS[id] - 1 || !igual(c.dados, antes.dados)) mal('SE PUDO COMPRAR SIN MONEDAS', id);
  c.monedas = PRECIOS[id] + 2; revisadas++;
  if (!puedeComprar(c, id) || !comprar(c, id, k) || c.monedas !== 2) { mal('NO SE PUDO COMPRAR CON MONEDAS, O NO COBRÓ SU PRECIO', id, c.monedas); continue; }
  const d4 = c.dados.find(d => d.k === 4), nuevo = c.dados[c.dados.length - 1];
  revisadas++;
  if (id.startsWith('cara-')) { if (!igual(d4.caras, antes.dados[4].caras.map((x, i) => (i === antes.dados[4].caras.indexOf(HUECO) ? id.slice(5) : x))) || huecosDe(c) !== 19 || c.dados.length !== 12) mal('LA CARA NO ENTRÓ EN EL PRIMER HUECO DEL DADO', id, d4.caras); }
  else if (id.startsWith('dado-')) { if (c.dados.length !== 13 || nuevo.base !== id.slice(5) || nuevo.k !== 12 || !igual(nuevo.caras, DADOS[id.slice(5)].caras)) mal('EL DADO COMPRADO NO LLEGÓ AL SACO', id, nuevo); }
  else if (id === 'duplicador') { if (c.dados.length !== 13 || nuevo.base !== d4.base || !igual(nuevo.caras, d4.caras) || nuevo.k !== 12 || nuevo.caras === d4.caras) mal('EL DUPLICADOR NO COPIÓ EL DADO', nuevo); }
  else if (id === 'tijera') { if (c.dados.length !== 11 || d4) mal('LA TIJERA NO QUITÓ EL DADO'); }
  else if ([c.giros, c.descartes, c.vida, c.escudo].join() !== [2 + (id === 'giro'), 2 + (id === 'descarte'), 3 + (id === 'corazon'), +(id === 'escudo')].join() || c.dados.length !== 12) mal('LA MEJORA NO SUBIÓ LO SUYO', id, c);
  if (pide) { const otra = nuevaCorrida(); otra.monedas = 99; revisadas++; if (comprar(otra, id, null) || comprar(otra, id, 777) || otra.monedas !== 99) mal('SE PUDO COMPRAR SIN ELEGIR UN DADO PROPIO', id); }
}
{                                               // una cara no entra en un dado sin huecos; el duplicador copia también lo comprado
  const c = nuevaCorrida(); c.monedas = 99; revisadas++;
  if (!comprar(c, 'cara-escudo', 0) || comprar(c, 'cara-estrella', 0) || !igual(objetivos(c, 'cara-estrella'), c.dados.filter(d => d.caras.includes(HUECO)).map(d => d.k)) || objetivos(c, 'cara-estrella').includes(0)) mal('UNA CARA ENTRÓ EN UN DADO SIN HUECOS');
  revisadas++;
  if (!comprar(c, 'duplicador', 0) || !igual(c.dados[12].caras, c.dados[0].caras) || !c.dados[12].caras.includes('escudo')) mal('EL DUPLICADOR NO COPIÓ LA CARA COMPRADA');
  revisadas++;
  if (objetivos(c, 'giro') !== null || !igual(objetivos(c, 'tijera'), c.dados.map(d => d.k))) mal('LOS DADOS QUE SE PUEDEN ELEGIR NO CUADRAN');
}
{                                               // los topes: 4 giros, 4 descartes, 5 de vida, 1 escudo de entrada y nunca menos de 8 dados
  const c = nuevaCorrida(); c.monedas = 999;
  for (const [id, veces, campo, tope] of [['giro', 2, 'giros', 4], ['descarte', 2, 'descartes', 4], ['corazon', 2, 'vida', 5], ['escudo', 1, 'escudo', 1]]) {
    for (let i = 0; i < veces; i++) { revisadas++; if (!seOfrece(c, id) || !comprar(c, id)) mal('NO DEJÓ SUBIR HASTA EL TOPE', id, c[campo]); }
    revisadas++; if (c[campo] !== tope || seOfrece(c, id) || puedeComprar(c, id) || comprar(c, id) || c[campo] !== tope) mal('SE PUDO PASAR DEL TOPE', id, c[campo]);
  }
  for (let i = 0; i < 4; i++) { revisadas++; if (!comprar(c, 'tijera', c.dados[0].k)) mal('LA TIJERA NO DEJÓ BAJAR HASTA 8 DADOS', c.dados.length); }
  revisadas++; if (c.dados.length !== 8 || seOfrece(c, 'tijera') || comprar(c, 'tijera', c.dados[0].k) || c.dados.length !== 8) mal('LA TIJERA DEJÓ EL SACO CON MENOS DE 8 DADOS', c.dados.length);
}
// las ofertas: 4 artículos distintos que sirvan de algo; si queda un hueco, la primera es una cara. Con partidas en
// cualquier estado (se compra al azar entre tienda y tienda)
{
  const veces = {}; let N = 0;
  for (let p = 0; p < 400; p++) {
    const c = nuevaCorrida(); c.monedas = 9999;
    for (let t = 0; t < 12; t++) {
      const o = ofertasDeTienda(c, Math.random), posibles = Object.keys(TIENDA).filter(id => seOfrece(c, id));
      revisadas++; N++;
      if (o.length !== Math.min(EN_TIENDA, posibles.length) || new Set(o).size !== o.length || o.some(id => !seOfrece(c, id)) || (huecosDe(c) > 0 && TIENDA[o[0]].clase !== 'cara')) { mal('LAS OFERTAS DE LA TIENDA NO CUADRAN', o, huecosDe(c)); break; }
      for (const id of o) veces[id] = (veces[id] || 0) + 1;
      for (const id of o) if (Math.random() < 0.6) { const ob = objetivos(c, id); comprar(c, id, ob ? ob[Math.floor(Math.random() * ob.length)] : null); }
    }
  }
  revisadas++;
  if (Object.keys(PRECIOS).some(id => !veces[id])) mal('HAY ARTÍCULOS QUE LA TIENDA NO OFRECE NUNCA', Object.keys(PRECIOS).filter(id => !veces[id]));
  const o = ofertas(nuevaCorrida(), ['cara-estrella', 'duplicador', 'no-existe', 'corazon']); revisadas++;
  if (!igual(o.slice(0, 2), ['cara-estrella', 'duplicador']) || o.includes('no-existe')) mal('NO SE PUEDEN FIJAR LAS OFERTAS PARA LAS CAPTURAS', o);
}
// los niveles de la rival: 10, cada vez con más huecos llenos, más dados especiales y menos descuidos
revisadas++;
const LLENOS = [0, 1, 2, 3, 4, 6, 7, 8, 10, 12], ESPECIALES = [0, 0, 0, 0, 1, 1, 2, 2, 3, 4];
if (NIVELES.length !== RONDAS || !igual(NIVELES.map(n => n.llenos), LLENOS) || !igual(NIVELES.map(n => n.especiales.length), ESPECIALES)) mal('LOS NIVELES DE LA RIVAL NO SON LOS ACORDADOS', NIVELES.map(n => [n.llenos, n.especiales.length]));
NIVELES.forEach((n, i) => {
  const saco = sacoDeNivel(i + 1), deBaraja = saco.filter(d => BARAJA.includes(d.base)), llenos = deBaraja.flatMap(d => d.caras).filter(c => HABILIDADES.includes(c)).length, sig = NIVELES[i + 1];
  revisadas++;
  if (deBaraja.length !== 12 || llenos !== n.llenos || saco.length !== 12 + n.especiales.length || n.especiales.some(e => !DADOS_CON_PODER.includes(e)) || !igual(saco.slice(12).map(d => d.base), n.especiales) || saco.some(d => d.caras.length !== DADOS[d.base].caras.length)) mal('EL SACO DE UN NIVEL NO CUADRA', i + 1, saco.length, llenos);
  revisadas++;
  if (!(n.azar > 0 && n.azar <= 0.5) || n.escudos < 0 || n.escudos > 1 || n.giros < 0 || n.giros > 2 || (i === 0 && (n.lag || n.escudos || n.giros || n.llenos))) mal('UN NIVEL TIENE NÚMEROS RAROS', i + 1, n);
  revisadas++;
  if (sig && (sig.llenos < n.llenos || sig.especiales.length < n.especiales.length || sig.escudos < n.escudos || sig.giros < n.giros || sig.azar > n.azar || (n.lag && !sig.lag))) mal('LA DIFICULTAD BAJA DE UN NIVEL AL SIGUIENTE', i + 1);
});

// ------------------------------------------------------------------ cada cuánto sale cada cosa
// Con 3 dados distintos de la baraja lanzados al azar (todas las ternas de los 12 dados y todas sus caras): con la baraja
// vacía, como se empieza (20 huecos), y con la baraja llena (los 20 huecos con su cara de habilidad).
console.log(`Baraja de ${BARAJA.length} dados. Cuentas revisadas: ${revisadas} · no cuadran: ${fallos}`);
for (const [nombreBaraja, carasDe] of [['vacía (20 huecos)', id => DADOS[id].caras], ['llena (20 caras de habilidad)', id => LLENA[id]]]) {
  const cada = {}; let tiros = 0, conHabilidad = 0, conHueco = 0, sumaTotal = 0;
  for (let a = 0; a < 12; a++) for (let b = a + 1; b < 12; b++) for (let c = b + 1; c < 12; c++) {
    const ds = [BARAJA[a], BARAJA[b], BARAJA[c]];
    for (const x of carasDe(ds[0])) for (const y of carasDe(ds[1])) for (const z of carasDe(ds[2])) {
      const k = cartas(ds, [x, y, z]), cu = contar(k.valores, k.palos, k.rangos), nombre = cu.jugada ? cu.jugada.nombre : 'Nada';
      cada[nombre] = (cada[nombre] || 0) + 1; tiros++; sumaTotal += cu.total;
      if ([x, y, z].some(f => HABILIDADES.includes(f))) conHabilidad++;
      if ([x, y, z].includes(HUECO)) conHueco++;
    }
  }
  console.log(`Con ${MAX_TIRO} dados de la baraja ${nombreBaraja} lanzados al azar (${tiros} tiros distintos), de cada 100 tiros sale:`);
  for (const nombre of [...JUGADAS.filter(j => j.dados <= MAX_TIRO).map(j => j.nombre), 'Nada']) console.log(`  ${nombre.padEnd(18)} ${(100 * (cada[nombre] || 0) / tiros).toFixed(2).padStart(6)}`);
  console.log(`  (en ${(100 * conHueco / tiros).toFixed(0)} de cada 100 tiros sale algún hueco y en ${(100 * conHabilidad / tiros).toFixed(0)} alguna cara de habilidad; un tiro suma de media ${(sumaTotal / tiros).toFixed(1)})`);
}
process.exit(fallos ? 1 : 0);
