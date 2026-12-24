// Repasa las reglas del juego (web/js/reglas.js y los niveles de web/js/rival.js) con otra calculadora escrita aparte:
//   · la baraja: que los 12 dados (3 de cada palo) tengan las 52 cartas, cada una en un solo dado, y 20 HUECOS (1 o 2 por
//     dado); y que, llenos, esos huecos lleven 4 caras de cada habilidad (escudo, trébol, estrella, calavera y comodín);
//   · LOS COMBOS con hasta 5 dados: todas las combinaciones de 1, 2 y 3 cartas de la baraja y muchas manos de 4 y 5 al
//     azar: la suma (J, Q y K valen 10; la A, 11), el mejor combo (par, doble par, color, escalera, trío, full, escalera
//     de color o póker; lo que suman las escaleras y los colores de 4 y de 5) y el total;
//   · el comodín, el espejo, el rayo, el trébol, el hueco (no vale nada) y la marca «−1» de la rival;
//   · MI JUGADA con cualquier juego de objetos: el rey, el sol, la luna, el pan, el Calculabot (×3 al primer dado), el
//     Par y el Trío (multiplican esos combos), el Despertador (×2 en la primera jugada) y el Trébol de packs (monedas);
//   · LA MESA DE LA RIVAL: lo que suma, lo que le hacen la calavera, el ladrón, el fuego y la Señorita mochi, y lo que
//     cambian su Pase de arcade, su Omamori y su Paraguas;
//   · LA PARTIDA DE 10 RONDAS: con qué se empieza, lo que se cobra al ganar una ronda, la tienda (precios, lo que hace
//     cada compra, hasta dónde se puede subir cada cosa, qué se ofrece y la venta de objetos) y lo que pone la rival en
//     cada nivel (entre 80 y 120 en la ronda 1), sus objetos y los dados que suelta;
//   · y dice cada cuánto sale cada combo al lanzar 5 dados de la baraja al azar.
// uso: node comprobar-reglas.mjs
import { contar, cartas, jugada, paloDe, aRelanzar, masAlto, poderes, esNumero, valorDe, sitios, DADOS, BARAJA, PALOS, LETRAS, HABILIDADES_DE_CARA, JUGADAS, DE_MAS, SACO_BASE, DADOS_CON_PODER, GIROS, DESCARTES, TURNOS, MANO, MAX_MANO, MAX_TIRO, RESPUESTA, RAYO, COMODIN_SOLO, SE_RELANZA, HUECO, RONDAS,
  REY, ASTRO, PAN, CALCULABOT, GALLETAS, PROPINA, DESCUENTO, SEGUNDA, MAX_OBJETOS, OBJETOS, OBJETOS_RIVAL, barajaCon, esFloja, cuentaDeJugada, dadoDeMesa, cuentaDeGrupo, totalDeTablero, masAltoDeTablero, proteger, romper, robar, quemar, atacar, cambiar, sePuedeCambiar, soltarEnMesa,
  TIENDA, comprar, vender, puedeComprar, precioDe, ventaDe, seOfrece, objetivos, ofertasDeTienda, nuevaCorrida, premioDeRonda, jugadasDe, MIN_SACO, MAX_CAMBIOS, EN_TIENDA, OTRAS_OFERTAS } from '../web/js/reglas.js';
import { NIVELES, MAX_GRUPOS, sacoDeNivel, tableroDe, objetosDeNivel, respuestaDe } from '../web/js/rival.js';
import { COMBOS, CRECE, MIS_OBJETOS, PRECIOS, valeAparte, mejorAparte, jugadaAparte, totalDeMesaAparte } from './calculadora-aparte.mjs';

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

// un azar que se puede repetir
let semilla = 12345;
const azar = () => { semilla |= 0; semilla = semilla + 0x6D2B79F5 | 0; let t = Math.imul(semilla ^ semilla >>> 15, 1 | semilla); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const alAzar = lista => lista[Math.floor(azar() * lista.length)];

// ------------------------------------------------------------------ los combos, con otra calculadora
// (La calculadora aparte está en calculadora-aparte.mjs: la usan también los robots que juegan partidas.)
revisadas++;
if (!igual(JUGADAS.map(j => [j.id, j.bono]), Object.entries(COMBOS)) || DE_MAS !== CRECE || MAX_TIRO !== 5) mal('LOS COMBOS NO SON LOS ACORDADOS (O NO SE LANZAN HASTA 5 DADOS)', JUGADAS.map(j => [j.id, j.bono]), DE_MAS, MAX_TIRO);
function revisar(cs, extra = [], por = null) {
  revisadas++;
  const valen = [...cs.map(x => valeAparte(x[0])), ...extra], palos = cs.map(x => x[1]), rangos = [...cs.map(x => x[0]), ...extra.map(() => null)];
  const r = contar(valen, palos, rangos, por), m = mejorAparte(cs, por || {}), suma = cs.reduce((s, x) => s + valeAparte(x[0]), 0), doble = extra.includes('estrella');
  const debe = { suma, id: m ? m[0] : null, bono: m ? m[1] : 0, total: (suma + (m ? m[1] : 0)) * (doble ? 2 : 1), calaveras: extra.filter(x => x === 'calavera').length, escudos: extra.filter(x => x === 'escudo').length };
  const sale = { suma: r.suma, id: r.jugada ? r.jugada.id : null, bono: r.bono, total: r.total, calaveras: r.calaveras, escudos: r.escudos };
  if (!igual(debe, sale)) mal('UNA CUENTA NO CUADRA', JSON.stringify(cs), extra, por, 'debe', debe, 'sale', sale);
  // los dados que dice que arman el combo, de verdad lo arman
  if (r.jugada) { revisadas++; const g = r.jugada.cuales.map(i => cs[i]), otra = mejorAparte(g, por || {}); if (!otra || otra[0] !== r.jugada.id || otra[1] !== r.bono) mal('LOS DADOS DEL COMBO NO LO ARMAN', JSON.stringify(cs), r.jugada); }
}
const MAZO = NOMBRES_DE_PALOS.flatMap(p => TRECE.map(c => [c, p]));       // las 52 cartas
// todas las combinaciones de 1, 2 y 3 cartas de la baraja (se pueden repetir: un comodín copia otra carta)
for (const a of MAZO) { revisar([a]); for (const b of MAZO) { revisar([a, b]); for (const c of MAZO) revisar([a, b, c]); } }
// con estrella, calavera y escudo al lado
for (const a of MAZO) for (const b of MAZO) for (const extra of [['estrella'], ['calavera'], ['escudo'], ['estrella', 'calavera', 'calavera'], ['trebol', 'hueco']]) revisar([a, b], extra);
// manos de 4 y de 5 cartas, al azar (y con cartas repetidas, que es lo que arma el póker)
for (let i = 0; i < 150000; i++) { const n = 4 + (i & 1), mano = Array.from({ length: n }, () => alAzar(MAZO)); revisar(mano); }
// manos apretadas (pocas cartas distintas y pocos palos): ahí salen los combos grandes
for (let i = 0; i < 150000; i++) {
  const base = Math.floor(azar() * 9), palos = azar() < 0.5 ? NOMBRES_DE_PALOS.slice(0, 2) : NOMBRES_DE_PALOS, n = 3 + Math.floor(azar() * 3);
  revisar(Array.from({ length: n }, () => [TRECE[(base + Math.floor(azar() * 5)) % 13], alAzar(palos)]), azar() < 0.2 ? ['estrella'] : []);
}
// con los objetos que multiplican combos: el Par (par y doble par ×3), el Trío (trío, full y póker ×3) y el Pase de la rival (todos ×2)
for (const por of [{ par: 3, doblePar: 3 }, { trio: 3, full: 3, poker: 3 }, { par: 3, doblePar: 3, trio: 3, full: 3, poker: 3 }, { todas: 2 }]) {
  for (let i = 0; i < 40000; i++) { const base = Math.floor(azar() * 9); revisar(Array.from({ length: 2 + Math.floor(azar() * 4) }, () => [TRECE[(base + Math.floor(azar() * 4)) % 13], alAzar(NOMBRES_DE_PALOS)]), [], por); }
}
// casos de libro
for (const [cs, id, bono] of [
  [[[7, 'picas'], [7, 'corazones']], 'par', 4], [[[7, 'picas'], [7, 'corazones'], ['Q', 'diamantes'], ['Q', 'treboles']], 'doblePar', 10], [[[9, 'picas'], [9, 'corazones'], [9, 'diamantes']], 'trio', 14],
  [[['K', 'picas'], ['K', 'corazones'], ['K', 'diamantes'], [4, 'picas'], [4, 'treboles']], 'full', 24], [[[9, 'picas'], [9, 'corazones'], [9, 'diamantes'], [9, 'treboles']], 'poker', 36],
  [[[4, 'picas'], [5, 'corazones'], [6, 'diamantes']], 'escalera', 10], [[[4, 'picas'], [5, 'corazones'], [6, 'diamantes'], [7, 'picas']], 'escalera', 16], [[['A', 'picas'], [2, 'corazones'], [3, 'diamantes'], [4, 'picas'], [5, 'treboles']], 'escalera', 22],
  [[[10, 'picas'], ['J', 'corazones'], ['Q', 'diamantes'], ['K', 'picas'], ['A', 'treboles']], 'escalera', 22], [[['K', 'picas'], ['A', 'corazones'], [2, 'diamantes']], null, 0], [[['J', 'picas'], ['Q', 'corazones']], null, 0],
  [[[2, 'corazones'], [9, 'corazones'], ['K', 'corazones']], 'color', 8], [[[2, 'corazones'], [9, 'corazones'], ['K', 'corazones'], [5, 'corazones']], 'color', 14], [[['J', 'picas'], ['Q', 'picas'], ['K', 'picas']], 'escaleraColor', 26],
  [[['J', 'picas'], ['Q', 'picas'], ['K', 'picas'], ['A', 'picas']], 'escaleraColor', 32], [[[7, 'picas'], [7, 'corazones'], [8, 'picas'], [9, 'diamantes']], 'escalera', 10], [[[7, 'picas'], [7, 'corazones'], [7, 'diamantes'], [8, 'picas'], [9, 'diamantes']], 'trio', 14],
]) { revisadas++; const m = mejorAparte(cs), j = jugada(cs.map(([rango, palo]) => ({ rango, palo }))); if (!igual(m, id ? [id, bono] : null) || (j ? j.id : null) !== id || (j ? j.bono : 0) !== bono) mal('UN COMBO DE LIBRO NO CUADRA', JSON.stringify(cs), id, bono, m, j); }
// los dados sin palo (los especiales, el espejo, el rayo): suman y hacen par, trío y escalera, pero nunca color
for (const lista of [[6, 6], [6, 6, 6], [4, 6, 8], [6, 7, 8], [12, 12], [20, 20], [16], [2, 3, 4, 5, 6], [12, 16, 20]]) revisar(lista.map(n => [n, null]));

// ------------------------------------------------------------------ lo que vale cada dado lanzado
// [tipos, caras, la marca «−1», lo que copia el espejo] → [valores, palos, cartas]
for (const [tipos, caras, menos, copia, debe] of [
  [['picas1', 'corazones3'], ['A', 'K'], [], 0, [[11, 10], ['picas', 'corazones'], ['A', 'K']]],
  [['picas1', 'corazones3'], ['A', 'K'], [1, 0], 0, [[10, 10], ['picas', 'corazones'], ['A', 'K']]],                 // la marca de la rival quita 1, pero la A sigue siendo una A
  [['picas1'], [2], [3], 0, [[0], ['picas'], [2]]],                                                                   // nunca menos de 0
  [['critico'], ['rayo'], [], 0, [[20], [null], [20]]],
  [['espejo', 'picas2'], ['espejo', 'Q'], [], 12, [[12, 10], [null, 'picas'], [12, 'Q']]],                           // el espejo vale lo que copia y no tiene palo
  [['espejo'], ['espejo'], [], 0, [['nada'], [null], [null]]],                                                      // sin nada que copiar, no vale nada
  [['picas3', 'corazones1', 'diamantes2'], ['comodin', 'A', 9], [], 0, [[11, 11, 9], ['corazones', 'corazones', 'diamantes'], ['A', 'A', 9]]],      // el comodín copia mi dado más alto: su valor, su carta y su palo
  [['picas3', 'corazones3', 'diamantes1'], ['comodin', 'K', 'J'], [], 0, [[10, 10, 10], ['corazones', 'corazones', 'diamantes'], ['K', 'K', 'J']]],  // si dos valen lo mismo, la carta más alta
  [['picas3'], ['comodin'], [], 0, [[10], [null], [10]]],                                                           // solo, vale 10
  [['picas1', 'picas2'], ['hueco', 'estrella'], [], 0, [['hueco', 'estrella'], [null, null], [null, null]]],        // un hueco no vale nada
  [['picante', 'doble', 'ladron'], [8, 16, 12], [], 0, [[8, 16, 12], [null, null, null], [8, 16, 12]]],
]) {
  revisadas++;
  const r = cartas(tipos, caras, menos, copia);
  if (!igual([r.valores, r.palos, r.rangos], debe)) mal('LO QUE VALE UN DADO NO CUADRA', tipos, caras, menos, copia, [r.valores, r.palos, r.rangos], debe);
}
// el trébol: solo relanza los dados flojos (los huecos y los que valen 4 o menos), y solo si hay trébol. Con el Dado de pan, los huecos no
for (const [caras, pan, debe] of [[[2, 5, 'trebol'], false, [0]], [[2, 5], false, []], [['A', 4, 'hueco', 'trebol'], false, [1, 2]], [['A', 4, 'hueco', 'trebol'], true, [1]], [['estrella', 'trebol', 'nada'], false, []], [[4, 3, 2, 'trebol', 'K'], false, [0, 1, 2]]]) {
  revisadas++;
  if (!igual(aRelanzar(caras, pan), debe) || SE_RELANZA !== 4) mal('EL TRÉBOL NO RELANZA LO QUE DEBE', caras, pan, aRelanzar(caras, pan), debe);
}
revisadas++;
if (!esFloja(HUECO) || esFloja(HUECO, true) || !esFloja(4) || esFloja(5) || esFloja('A') || esFloja('estrella')) mal('LO QUE ES UN DADO FLOJO NO CUADRA');
revisadas++;
if (masAlto(['A', 3, 'estrella']) !== 11 || masAlto(['rayo', 12]) !== 20 || masAlto(['comodin']) !== 10 || masAlto(['hueco']) !== 0) mal('LO MÁS ALTO DE UNOS DADOS NO CUADRA');
// las caras de los siete dados especiales
const ESPECIALES = { espejo: ['espejo'], ladron: [2, 4, 6, 8, 10, 12], dulce: [2, 4, 6, 8, 10, 12], fuego: [2, 4, 6, 8, 10, 12], critico: [2, 4, 6, 8, 10, 12, 'rayo'], picante: [6, 8, 10, 12], doble: [4, 8, 12, 16] };
revisadas++;
if (!igual([...DADOS_CON_PODER].sort(), Object.keys(ESPECIALES).sort())) mal('LOS DADOS ESPECIALES NO SON LOS SIETE ACORDADOS', DADOS_CON_PODER);
for (const [id, caras] of Object.entries(ESPECIALES)) { revisadas++; if (!igual([...new Set(DADOS[id].caras)].map(String).sort(), caras.map(String).sort())) mal('UN DADO ESPECIAL NO TIENE SUS CARAS', id, DADOS[id].caras); }
revisadas++;
if (!igual(poderes(['ladron', 'picas1', 'fuego', 'ladron', 'dulce']), ['ladron', 'fuego', 'dulce']) || poderes(['picante', 'doble', 'critico', 'espejo']).length) mal('LOS PODERES DE LOS DADOS NO CUADRAN');

// ------------------------------------------------------------------ mi jugada, con mis objetos
revisadas++;
if (!igual(Object.fromEntries(Object.entries(OBJETOS).map(([id, o]) => [id, o.precio])), MIS_OBJETOS) || MAX_OBJETOS !== 5 || REY !== 15 || ASTRO !== 3 || PAN !== 6 || CALCULABOT !== 3 || GALLETAS !== 15 || PROPINA !== 2 || DESCUENTO !== 1) mal('LOS OBJETOS O SUS NÚMEROS NO SON LOS ACORDADOS', OBJETOS);
revisadas++;
if (!igual(Object.keys(OBJETOS_RIVAL), ['mando', 'control', 'pase', 'omamori', 'paraguas', 'segunda']) || SEGUNDA !== 3 || RESPUESTA !== 1) mal('LOS OBJETOS DE LA RIVAL NO SON LOS ACORDADOS', Object.keys(OBJETOS_RIVAL));
// todos los dibujos son distintos y están en la carpeta
{
  const { existsSync } = await import('node:fs');
  const dibujos = [...Object.values(OBJETOS), ...Object.values(OBJETOS_RIVAL)].map(o => o.n);
  revisadas++;
  if (new Set(dibujos).size !== dibujos.length || dibujos.some(n => !existsSync(new URL(`../web/arte/objetos/obj-${n}.png`, import.meta.url)))) mal('FALTA EL DIBUJO DE ALGÚN OBJETO (O DOS OBJETOS USAN EL MISMO)', dibujos);
}
// Una jugada al azar con un juego de objetos al azar, contada aparte (calculadora-aparte.mjs).
const QUE_CAMBIAN = ['calculabot', 'trebol', 'despertador', 'rey', 'sol', 'luna', 'pan', 'par', 'trio'];
const TODOS_LOS_DADOS = [...BARAJA.map(id => ({ tipo: id, caras: barajaCon(20).find(d => d.base === id).caras.concat([HUECO]) })), ...Object.keys(ESPECIALES).filter(id => id !== 'espejo').map(id => ({ tipo: id, caras: DADOS[id].caras }))];
const paloDeTipo = tipo => (NOMBRES_DE_PALOS.find(p => tipo.startsWith(p)) || null);
for (let i = 0; i < 120000; i++) {
  const n = 1 + Math.floor(azar() * 5), dados = Array.from({ length: n }, () => { const d = alAzar(TODOS_LOS_DADOS); return { tipo: d.tipo, cara: alAzar(d.caras), menos: azar() < 0.12 ? 1 : 0 }; });
  const objetos = QUE_CAMBIAN.filter(() => azar() < 0.3), primera = azar() < 0.4;
  revisadas++;
  const r = cuentaDeJugada(dados, { objetos, primera }), debe = jugadaAparte(dados.map(x => ({ ...x, palo: paloDeTipo(x.tipo) })), objetos, primera);
  const sale = { valores: r.valores, suma: r.suma, id: r.jugada ? r.jugada.id : null, bono: r.bono, veces: r.veces, total: r.total, triple: r.triple, monedas: r.monedas, calaveras: r.calaveras, escudos: r.escudos };
  if (!igual(debe, sale)) mal('UNA JUGADA CON OBJETOS NO CUADRA', JSON.stringify(dados), objetos, primera, 'debe', JSON.stringify(debe), 'sale', JSON.stringify(sale));
}
// el espejo copia lo más alto de la mesa de la rival, y el Calculabot lo triplica si va primero
revisadas++;
{ const r = cuentaDeJugada([{ tipo: 'espejo', cara: 'espejo' }, { tipo: 'picas1', cara: 5 }], { objetos: ['calculabot'], copia: 12 }); if (!igual(r.valores, [36, 5]) || r.total !== 41) mal('EL ESPEJO CON EL CALCULABOT NO CUADRA', r.valores, r.total); }

// ------------------------------------------------------------------ la mesa de la rival
const d = (base, cara) => dadoDeMesa(base, DADOS[base].caras, cara);
const mesa = () => ({ grupos: [
  { dados: [d('picas1', 'A'), d('corazones1', 'A'), d('diamantes3', 4)], quemado: false },           // par de ases: 11 + 11 + 4 + 4 = 30
  { dados: [d('picas3', 4), d('corazones1', 5), d('diamantes2', 6)], quemado: false },               // escalera: 15 + 10 = 25
  { dados: [d('treboles3', 'K'), d('treboles2', 9), d('picas1', 2)], quemado: false },               // nada: 21
] });
{
  let t = mesa();
  revisadas++;
  if (!igual(t.grupos.map(g => cuentaDeGrupo(g, t).total), [30, 25, 21]) || totalDeTablero(t) !== 76 || masAltoDeTablero(t) !== 11) mal('LA MESA DE LA RIVAL NO SUMA LO QUE DEBE', t.grupos.map(g => cuentaDeGrupo(g, t).total));
  // con su Pase de arcade, sus combos valen el doble: 34 + 35 + 21
  revisadas++; t.pase = true;
  if (totalDeTablero(t) !== 90) mal('EL PASE DE ARCADE NO DOBLA SUS COMBOS', totalDeTablero(t));
  // la calavera rompe su dado más alto (el primer as): el par se deshace → 15 + 25 + 21 = 61
  t = mesa(); revisadas++;
  let r = romper(t);
  if (!igual(r, { grupo: 0, dado: 0, vale: 11, baja: 15 }) || totalDeTablero(t) !== 61) mal('LA CALAVERA NO ROMPE SU DADO MÁS ALTO', r, totalDeTablero(t));
  // el ladrón se lleva su dado más bajo (el 2): 76 − 2
  t = mesa(); revisadas++; r = robar(t);
  if (!igual(r, { grupo: 2, dado: 2, vale: 2, baja: 2 }) || totalDeTablero(t) !== 74) mal('EL LADRÓN NO ROBA SU DADO MÁS BAJO', r, totalDeTablero(t));
  // el fuego quema su mejor combo (la escalera, +10); otra vez, el siguiente (el par, +4); y después ya no hay qué quemar
  t = mesa(); revisadas++;
  const q1 = quemar(t), q2 = quemar(t), q3 = quemar(t);
  if (!igual(q1, { grupo: 1, baja: 10 }) || !igual(q2, { grupo: 0, baja: 4 }) || q3 !== null || totalDeTablero(t) !== 62) mal('EL FUEGO NO QUEMA SU MEJOR COMBO', q1, q2, q3, totalDeTablero(t));
  // su Omamori cuida su dado más alto: la calavera rompe el siguiente (el otro as)
  t = mesa(); revisadas++; const cuida = proteger(t); r = romper(t);
  if (!igual(cuida, { grupo: 0, dado: 0 }) || !igual(r, { grupo: 0, dado: 1, vale: 11, baja: 15 }) || sePuedeCambiar(t, [0, 0]) || !sePuedeCambiar(t, [0, 2])) mal('EL OMAMORI NO CUIDA SU DADO MÁS ALTO', cuida, r);
  // su Paraguas para el primer ataque (y solo el primero), sea cual sea
  for (const ataque of [romper, robar, quemar]) {
    t = mesa(); t.paraguas = true; revisadas++;
    const a = ataque(t), b = ataque(t);
    if (!igual(a, { parado: true }) || totalDeTablero(t) === 76 || !b || b.parado || t.paraguas) mal('EL PARAGUAS NO PARA SOLO EL PRIMER ATAQUE', ataque.name, a, b);
  }
  // mi jugada entera contra su mesa: dos calaveras, el ladrón y el fuego, en ese orden; el dulce devuelve un giro y el escudo la frena
  t = mesa(); revisadas++;
  const cuenta = cuentaDeJugada([{ tipo: 'picas3', cara: 'calavera' }, { tipo: 'corazones2', cara: 'calavera' }, { tipo: 'ladron', cara: 6 }, { tipo: 'fuego', cara: 8 }, { tipo: 'dulce', cara: 2 }], {}), at = atacar(t, cuenta);
  if (!igual(at.pasos.map(x => x.que), ['calavera', 'calavera', 'ladron', 'fuego']) || at.robado !== 2 || at.giros !== 1 || at.frena || totalDeTablero(t) !== 76 - 15 - 11 - 2 - 10) mal('MIS PODERES NO LE HACEN A SU MESA LO QUE DEBEN', at, totalDeTablero(t));
  revisadas++;
  if (!atacar(mesa(), cuentaDeJugada([{ tipo: 'picas1', cara: 'escudo' }], {})).frena) mal('EL ESCUDO NO FRENA A LA RIVAL');
  // la Señorita mochi: mi dado (un hueco) por su as y su K: mi hueco ocupa el sitio del as y la K sale → 4 + 11 + (25) + (9 + 2)
  t = mesa(); revisadas++;
  r = cambiar(t, { base: 'picas2', caras: DADOS.picas2.caras, cara: HUECO }, [[0, 0], [2, 0]]);
  if (!r || !igual(r.llegan.map(x => x.cara), ['A', 'K']) || totalDeTablero(t) !== 15 + 25 + 11 || r.baja !== 76 - 51 || !t.grupos[0].dados[0].mio || sePuedeCambiar(t, [0, 0]) || sePuedeCambiar(t, [2, 0])) mal('LA SEÑORITA MOCHI NO CAMBIA LO QUE DEBE', r, totalDeTablero(t));
  revisadas++;
  if (cambiar(mesa(), { base: 'picas2', caras: DADOS.picas2.caras, cara: 3 }, [[0, 0], [0, 0]]) !== null || cambiar(mesa(), { base: 'picas2', caras: DADOS.picas2.caras, cara: 3 }, [[0, 0]]) !== null) mal('LA SEÑORITA MOCHI DEJA CAMBIAR SIN DOS DADOS DISTINTOS');
  t = mesa(); t.paraguas = true; revisadas++;
  if (!igual(cambiar(t, { base: 'picas2', caras: DADOS.picas2.caras, cara: 3 }, [[0, 0], [2, 0]]), { parado: true }) || totalDeTablero(t) !== 76) mal('EL PARAGUAS NO PARA A LA SEÑORITA MOCHI');
  // la rival suelta dados: cada uno, en su propio grupo, y su total sube lo que valen
  t = mesa(); revisadas++;
  if (soltarEnMesa(t, [d('picas1', 8), d('picante', 12)]) !== 96 || t.grupos.length !== 5 || !t.grupos[4].extra) mal('LOS DADOS QUE SUELTA LA RIVAL NO SUMAN LO QUE DEBEN', totalDeTablero(t));
}
// mesas al azar: el total siempre es la suma de sus grupos contados aparte, antes y después de cada ataque
for (let i = 0; i < 4000; i++) {
  const nivel = alAzar(NIVELES), objetos = objetosDeNivel(nivel, azar), t = tableroDe(nivel, azar, objetos);
  const aparteTotal = () => totalDeMesaAparte(t);
  for (let paso = 0; paso < 6; paso++) {
    revisadas++;
    if (totalDeTablero(t) !== aparteTotal()) { mal('EL TOTAL DE UNA MESA AL AZAR NO CUADRA', totalDeTablero(t), aparteTotal(), JSON.stringify(t).slice(0, 300)); break; }
    const antes = totalDeTablero(t), r = alAzar([romper, robar, quemar])(t);
    revisadas++;
    if (r && !r.parado && antes - totalDeTablero(t) !== r.baja) mal('LO QUE BAJA UNA MESA NO CUADRA', r, antes, totalDeTablero(t));
    if (r && r.dado !== undefined && t.grupos[r.grupo].dados[r.dado].protegido) mal('UN ATAQUE TOCÓ UN DADO PROTEGIDO', r);
  }
}

// ------------------------------------------------------------------ la partida de 10 rondas: lo que se lleva, la tienda y los niveles
revisadas++;
if (!igual(Object.fromEntries(Object.entries(TIENDA).map(([id, a]) => [id, a.precio])), PRECIOS)) mal('LOS PRECIOS DE LA TIENDA NO SON LOS ACORDADOS', Object.fromEntries(Object.entries(TIENDA).map(([id, a]) => [id, a.precio])));
// se empieza desde cero: ronda 1, sin monedas, los 12 dados con sus 20 huecos, 5 jugadas, 2 giros, 2 descartes, mano de 5 y sin objetos
revisadas++;
{
  const c = nuevaCorrida();
  if (RONDAS !== 10 || TURNOS !== 5 || MANO !== 5 || MAX_MANO !== 6 || GIROS !== 2 || DESCARTES !== 2 || c.ronda !== 1 || c.monedas !== 0 || c.giros !== 2 || c.descartes !== 2 || c.turnos !== 5 || c.mano !== 5 || c.objetos.length || jugadasDe(c) !== 5
    || !igual(c.dados.map(x => x.base), BARAJA) || c.dados.some(x => !igual(x.caras, DADOS[x.base].caras)) || c.dados.reduce((s, x) => s + x.caras.filter(y => y === HUECO).length, 0) !== 20) mal('LA PARTIDA NO EMPIEZA COMO SE ACORDÓ', c);
}
// al ganar una ronda: 4 monedas y 1 más por cada jugada que sobre; con la Jarra de propinas, 2 más
revisadas++;
if (premioDeRonda(0) !== 4 || premioDeRonda(3) !== 7 || premioDeRonda(2, { objetos: ['jarra'] }) !== 8 || premioDeRonda(-1) !== 4) mal('LO QUE SE COBRA AL GANAR UNA RONDA NO CUADRA');
// cada compra cobra su precio y hace justo lo suyo; sin monedas no se compra
for (const id of Object.keys(TIENDA)) {
  const a = TIENDA[id], c = nuevaCorrida(), o = objetivos(c, id), k = o ? o[0] : null;
  revisadas++;
  if (puedeComprar(c, id) || comprar(c, id, k)) mal('SE PUDO COMPRAR SIN MONEDAS', id);
  c.monedas = PRECIOS[id] + 2;
  const antes = JSON.parse(JSON.stringify(c));
  revisadas++;
  if (!comprar(c, id, k) || c.monedas !== 2) { mal('UNA COMPRA NO COBRA SU PRECIO', id, c.monedas); continue; }
  const dadoAntes = k === null ? null : antes.dados.find(x => x.k === k), dadoAhora = k === null ? null : c.dados.find(x => x.k === k);
  let bien;
  if (a.clase === 'cara') bien = dadoAhora.caras.filter(x => x === a.cara).length === 1 && dadoAhora.caras.filter(x => x === HUECO).length === dadoAntes.caras.filter(x => x === HUECO).length - 1 && c.dados.length === 12;
  else if (a.clase === 'dado') bien = c.dados.length === 13 && c.dados[12].base === a.dado && igual(c.dados[12].caras, DADOS[a.dado].caras) && c.dados[12].k === antes.n && c.n === antes.n + 1;
  else if (a.clase === 'duplicador') bien = c.dados.length === 13 && c.dados[12].base === dadoAntes.base && igual(c.dados[12].caras, dadoAntes.caras) && c.dados[12].k !== k;
  else if (a.clase === 'tijera') bien = c.dados.length === 11 && !dadoAhora;
  else if (a.clase === 'objeto') bien = igual(c.objetos, [a.objeto]) && c.dados.length === 12;
  else bien = id === 'giro' ? c.giros === 3 : id === 'descarte' ? c.descartes === 3 : id === 'mano' ? c.mano === 6 : false;
  revisadas++;
  if (!bien) mal('UNA COMPRA NO HACE LO SUYO', id, c);
}
// los topes: no se baja de 8 dados con la tijera, ni se pasa de 4 giros, 4 descartes, mano de 6 o 5 objetos; un objeto no se compra dos veces
{
  const c = nuevaCorrida(); c.monedas = 999;
  while (comprar(c, 'tijera', c.dados[0].k));
  while (comprar(c, 'giro')); while (comprar(c, 'descarte')); while (comprar(c, 'mano'));
  revisadas++;
  if (c.dados.length !== MIN_SACO || MIN_SACO !== 8 || c.giros !== MAX_CAMBIOS || c.descartes !== MAX_CAMBIOS || MAX_CAMBIOS !== 4 || c.mano !== MAX_MANO || seOfrece(c, 'tijera') || seOfrece(c, 'giro') || seOfrece(c, 'mano')) mal('LOS TOPES DE LA TIENDA NO CUADRAN', c.dados.length, c.giros, c.descartes, c.mano);
  const ids = Object.keys(OBJETOS);
  for (const o of ids.slice(0, 5)) comprar(c, 'objeto-' + o);
  revisadas++;
  if (c.objetos.length !== 5 || comprar(c, 'objeto-' + ids[5]) || comprar(c, 'objeto-' + ids[0]) || ids.some(o => seOfrece(c, 'objeto-' + o))) mal('SE PUEDEN LLEVAR MÁS DE 5 OBJETOS (O DOS IGUALES)', c.objetos);
  // vender un objeto devuelve la mitad (hacia abajo) y deja su sitio libre
  const antes = c.monedas, vendido = c.objetos[0];
  revisadas++;
  if (!vender(c, vendido) || c.monedas !== antes + Math.floor(MIS_OBJETOS[vendido] / 2) || c.objetos.length !== 4 || vender(c, vendido) || ventaDe('calculabot') !== 4 || ventaDe('pan') !== 1 || !seOfrece(c, 'objeto-' + ids[5])) mal('LA VENTA DE UN OBJETO NO CUADRA', c.monedas, antes);
  // con el Reloj de arena, una jugada más; con la Membresía, todo cuesta 1 menos (nunca menos de 1)
  const m = nuevaCorrida(); m.monedas = 999; comprar(m, 'objeto-reloj'); comprar(m, 'objeto-membresia');
  revisadas++;
  if (jugadasDe(m) !== 6 || precioDe(m, 'cara-estrella') !== 2 || precioDe(m, 'cara-trebol') !== 1 || precioDe(m, 'tijera') !== 1 || precioDe(m, 'objeto-calculabot') !== 7 || precioDe(nuevaCorrida(), 'objeto-membresia') !== 4) mal('EL RELOJ DE ARENA O LA MEMBRESÍA NO CUADRAN');
  const antesDe = m.monedas; comprar(m, 'objeto-calculabot');
  revisadas++;
  if (antesDe - m.monedas !== 7) mal('LA MEMBRESÍA NO REBAJA LO QUE SE COBRA', antesDe - m.monedas);
}
// las ofertas: 4 artículos distintos que sirvan de algo; si queda un hueco, la primera es una cara; si cabe un objeto, la
// segunda es un objeto. Con partidas en cualquier estado (se compra al azar entre tienda y tienda)
revisadas++;
if (EN_TIENDA !== 4 || OTRAS_OFERTAS !== 1) mal('LA TIENDA NO ENSEÑA 4 OFERTAS (O CAMBIARLAS NO CUESTA 1)');
for (let i = 0; i < 3000; i++) {
  const c = nuevaCorrida(); c.monedas = Math.floor(azar() * 60);
  for (let v = 0; v < 8; v++) {
    const o = ofertasDeTienda(c, azar), hayHueco = c.dados.some(x => x.caras.includes(HUECO)), cabeObjeto = c.objetos.length < MAX_OBJETOS;
    revisadas++;
    if (o.length !== EN_TIENDA || new Set(o).size !== o.length || o.some(id => !seOfrece(c, id)) || (hayHueco && TIENDA[o[0]].clase !== 'cara') || (cabeObjeto && TIENDA[o[hayHueco ? 1 : 0]].clase !== 'objeto')) { mal('LAS OFERTAS DE LA TIENDA NO CUADRAN', o, c.objetos); break; }
    for (const id of o) if (azar() < 0.6 && puedeComprar(c, id)) { const ob = objetivos(c, id); comprar(c, id, ob ? alAzar(ob) : null); }
    if (azar() < 0.15 && c.objetos.length) vender(c, alAzar(c.objetos));
    c.monedas += 4 + Math.floor(azar() * 4);
  }
}
// los niveles de la rival: 10. En la ronda 1 pone entre 80 y 120; cada ronda pone más, suelta mejores dados y trae más objetos
revisadas++;
if (NIVELES.length !== RONDAS || !igual(NIVELES[0].objetivo, [80, 120]) || NIVELES[0].sueltaHasta !== 6 || NIVELES[1].sueltaHasta !== 8 || NIVELES.slice(2).some(n => n.sueltaHasta) || NIVELES[0].fijos.length || NIVELES[0].alAzar || NIVELES[1].fijos.length || NIVELES[1].alAzar) mal('EL PRIMER NIVEL NO ES EL ACORDADO (ENTRE 80 Y 120 PUNTOS, SIN OBJETOS)', NIVELES[0]);
NIVELES.forEach((n, i) => {
  const antes = NIVELES[i - 1];
  revisadas++;
  if (antes && (n.objetivo[0] <= antes.objetivo[0] || n.objetivo[1] <= antes.objetivo[1] || n.suelta < antes.suelta || n.llenos < antes.llenos || n.fijos.length + n.alAzar < antes.fijos.length + antes.alAzar || n.especiales.length < antes.especiales.length)) mal('UN NIVEL NO ES MÁS DIFÍCIL QUE EL ANTERIOR', i + 1, n);
  revisadas++;
  if (i >= 2 && !n.fijos.includes('mando')) mal('DESDE LA RONDA 3 LA RIVAL NO TRAE SU MANDO', i + 1);
  for (let k = 0; k < 300; k++) {
    const objetos = objetosDeNivel(n, azar), sinPase = objetos.filter(o => o !== 'pase'), t = tableroDe(n, azar, sinPase), total = totalDeTablero(t);
    revisadas++;
    if (objetos.length !== n.fijos.length + n.alAzar || new Set(objetos).size !== objetos.length || objetos.some(o => !OBJETOS_RIVAL[o]) || n.fijos.some(o => !objetos.includes(o))) mal('LOS OBJETOS DE LA RIVAL EN UN NIVEL NO CUADRAN', i + 1, objetos);
    revisadas++;
    if (total < n.objetivo[0] || total > n.objetivo[1]) mal('LO QUE PONE LA RIVAL SE SALE DE SU OBJETIVO', i + 1, total, n.objetivo);
    revisadas++;
    if (t.grupos.length > MAX_GRUPOS || t.grupos.some(g => g.dados.length !== 3 || g.dados.some(x => x.cara === HUECO || x.cara === 'escudo' || x.cara === 'calavera' || x.cara === 'trebol' || (typeof x.vale !== 'number' && x.cara !== 'estrella')))) mal('LA RIVAL PUSO EN LA MESA UN DADO QUE NO VALE', i + 1, JSON.stringify(t.grupos).slice(0, 200));
    revisadas++;
    if (t.grupos.filter(g => cuentaDeGrupo(g, t).bono > 0).length < n.combos) mal('LA RIVAL PUSO MENOS COMBOS DE LOS QUE PIDE SU NIVEL', i + 1);
    revisadas++;
    if (!!t.paraguas !== objetos.includes('paraguas') || !!t.segunda !== objetos.includes('segunda') || t.grupos.flatMap(g => g.dados).filter(x => x.protegido).length !== (objetos.includes('omamori') ? 1 : 0)) mal('LOS OBJETOS DE LA RIVAL NO ESTÁN EN SU MESA', i + 1, objetos);
    const suelta = respuestaDe(n, azar, 2);
    revisadas++;
    if (suelta.length !== 2 || suelta.some(x => typeof x.vale !== 'number' || x.vale < n.suelta || x.vale > (n.sueltaHasta || 99) || x.fuera)) mal('LA RIVAL SOLTÓ UN DADO QUE NO DEBE', i + 1, suelta);
  }
  revisadas++;
  if (sacoDeNivel(i + 1).length !== 12 + n.especiales.length) mal('EL SACO DE LA RIVAL NO CUADRA', i + 1);
});

// ------------------------------------------------------------------ cada cuánto sale cada cosa
console.log(`Baraja de ${BARAJA.length} dados. Cuentas revisadas: ${revisadas} · no cuadran: ${fallos}`);
{
  const cada = {}, tiros = 200000; let conHueco = 0, suma = 0;
  for (let i = 0; i < tiros; i++) {
    const quedan = [...BARAJA], mano = Array.from({ length: MAX_TIRO }, () => quedan.splice(Math.floor(azar() * quedan.length), 1)[0]).map(tipo => ({ tipo, cara: alAzar(DADOS[tipo].caras) }));
    const r = cuentaDeJugada(mano, {});
    cada[r.jugada ? r.jugada.nombre : 'Nada'] = (cada[r.jugada ? r.jugada.nombre : 'Nada'] || 0) + 1; suma += r.total;
    if (mano.some(x => x.cara === HUECO)) conHueco++;
  }
  console.log(`Con ${MAX_TIRO} dados de la baraja del principio lanzados al azar (${tiros} tiros), de cada 100 tiros sale:`);
  for (const nombre of [...JUGADAS.map(j => j.nombre), 'Nada']) console.log(`  ${nombre.padEnd(18)} ${(100 * (cada[nombre] || 0) / tiros).toFixed(2).padStart(6)}`);
  console.log(`  (en ${(100 * conHueco / tiros).toFixed(0)} de cada 100 tiros sale algún hueco; una jugada suma ${(suma / tiros).toFixed(1)} de media)`);
}
process.exit(fallos ? 1 : 0);
