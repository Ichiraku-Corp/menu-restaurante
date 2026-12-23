// Repasa las reglas del juego (web/js/reglas.js) con otra calculadora escrita aparte:
//   · la baraja: que los 9 dados de la baraja tengan las 52 cartas (cada una en un solo dado) y 2 comodines;
//   · TODAS las combinaciones posibles de 1, 2 y 3 cartas de la baraja (con y sin estrella, calavera y escudo): la suma, la
//     jugada (par, color, escalera, trío o escalera de color) y el total;
//   · los dados sin palo (los especiales): suman y hacen par, trío y escalera, pero nunca color;
//   · los reyes, el comodín, el espejo, el rayo, el trébol y la marca «−1» de la rival;
//   · el golpe (lo que diga el premio de la cinta: 1, o 2 con el golpe doble; y 1 más con calavera), la cinta de premios y
//     el saco con 3 dados especiales elegidos;
//   · y dice cada cuánto sale cada jugada al lanzar 3 dados de cartas al azar.
// uso: node comprobar-reglas.mjs
import { contar, cartas, valores, paloDe, aRelanzar, masAlto, poderes, golpe, emblema, DADOS, BARAJA, REPARTO, PALOS, REYES, REY, JUGADAS, PREMIOS, VE_CINTA, SACO_BASE, DADOS_CON_PODER, OFRECE, ELIGE, DESCARTES, MAX_TIRO, ROBA, RAYO, SE_RELANZA } from '../web/js/reglas.js';
import { premio, ofrecer } from '../web/js/servidor-de-prueba.js';

let revisadas = 0, fallos = 0;
const mal = (...que) => { fallos++; if (fallos < 12) console.log(...que); };
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ------------------------------------------------------------------ la baraja, escrita aparte carta por carta
// (número y palo: p picas, c corazones, d diamantes, t tréboles)
// Hay dos repartos para probar: «A», palos mezclados; «B», un dado por palo. Se revisa el que esté puesto (BARAJA=B para el B).
const BARAJAS_APARTE = {
  A: {
    impar1: '1p 3c 5d 7t 9p 11c', impar2: '1c 3d 5t 7p 9c 11d', impar3: '1d 3t 5p 7c 9d 11t', impar4: '1t 3p 5c 7d 9t 11p',
    par1: '2p 4c 6d 8t 10p 12c', par2: '2c 4d 6t 8p 10c 12d', par3: '2d 4t 6p 8c 10d 12t', par4: '2t 4p 6c 8d 10t 12p',
  },
  B: {
    picasImpar: '1p 3p 5p 7p 9p 11p', picasPar: '2p 4p 6p 8p 10p 12p', corazonesImpar: '1c 3c 5c 7c 9c 11c', corazonesPar: '2c 4c 6c 8c 10c 12c',
    diamantesImpar: '1d 3d 5d 7d 9d 11d', diamantesPar: '2d 4d 6d 8d 10d 12d', trebolesImpar: '1t 3t 5t 7t 9t 11t', trebolesPar: '2t 4t 6t 8t 10t 12t',
  },
};
const BARAJA_APARTE = BARAJAS_APARTE[REPARTO];
const LETRA = { p: 'picas', c: 'corazones', d: 'diamantes', t: 'treboles' }, NOMBRES_DE_PALOS = Object.values(LETRA);
revisadas++;
if (!igual(Object.keys(PALOS), NOMBRES_DE_PALOS)) mal('LOS PALOS NO SON PICAS, CORAZONES, DIAMANTES Y TRÉBOLES', Object.keys(PALOS));
revisadas++;
if (!igual(BARAJA, [...Object.keys(BARAJA_APARTE), 'reyes']) || !igual(SACO_BASE, BARAJA)) mal('LA BARAJA NO SON LOS 9 DADOS ACORDADOS', BARAJA);
const vistas = new Set();
for (const [id, texto] of Object.entries(BARAJA_APARTE)) {
  const d = DADOS[id], debe = texto.split(' ').map(c => [parseInt(c, 10), LETRA[c.slice(-1)]]);
  revisadas++;
  if (!d || !d.carta || d.forma !== 'cubo' || d.caras.length !== 6 || new Set(d.caras).size !== 6) { mal('UN DADO DE CARTAS NO TIENE 6 NÚMEROS DISTINTOS', id); continue; }
  for (const [n, palo] of debe) {
    revisadas++; vistas.add(n + palo);
    if (!d.caras.includes(n) || paloDe(id, n) !== palo) mal('UNA CARTA NO ESTÁ EN SU DADO O LLEVA OTRO PALO', id, n, palo, paloDe(id, n));
  }
  revisadas++;                                    // en el cubo, las caras opuestas (arriba-abajo, frente-atrás, derecha-izquierda) suman lo mismo
  const sumas = [0, 2, 4].map(i => d.caras[i] + d.caras[i + 1]);
  if (new Set(sumas).size !== 1) mal('LAS CARAS OPUESTAS DE UN DADO DE CARTAS NO SUMAN LO MISMO', id, d.caras);
}
revisadas++;
if (!igual(DADOS.reyes.caras, [...Object.keys(REYES), 'comodin', 'comodin']) || REY !== 13 || !igual(Object.values(REYES), NOMBRES_DE_PALOS)) mal('EL DADO DE REYES NO TIENE LOS CUATRO REYES Y DOS COMODINES', DADOS.reyes.caras);
for (const [rey, palo] of Object.entries(REYES)) { vistas.add(REY + palo); revisadas++; if (paloDe('reyes', rey) !== palo) mal('UN REY NO LLEVA SU PALO', rey); }
revisadas++;
const todasLasCaras = BARAJA.reduce((t, id) => t + DADOS[id].caras.length, 0);
if (vistas.size !== 52 || todasLasCaras !== 54) mal(`LA BARAJA NO TIENE 52 CARTAS DISTINTAS Y 2 COMODINES: ${vistas.size} cartas en ${todasLasCaras} caras`);
revisadas++;
if (paloDe('picante', 8) !== null || paloDe('espejo', 'espejo') !== null || paloDe('reyes', 'comodin') !== null || paloDe(BARAJA[0], 2) !== null) mal('UN DADO SIN PALO DICE QUE TIENE PALO');

// ------------------------------------------------------------------ las jugadas, con otra calculadora
const BONO = { 'Escalera de color': 20, 'Trío': 10, 'Escalera': 8, 'Color': 6, 'Par': 2, 'Nada': 0 };
revisadas++;
if (!igual(JUGADAS.map(j => [j.nombre, j.bono]), Object.entries(BONO).filter(([n]) => n !== 'Nada'))) mal('LAS JUGADAS NO VALEN LO ACORDADO', JUGADAS.map(j => [j.nombre, j.bono]));
function aparte(cs) {                             // cs: cada carta es [número, palo o null]. La escalera y el color piden justo 3
  const ns = cs.map(c => c[0]).sort((a, b) => a - b), distintos = new Set(ns).size, tres = cs.length === 3;
  const escalera = tres && distintos === 3 && ns[2] - ns[0] === 2, color = tres && cs.every(c => c[1] && c[1] === cs[0][1]);
  if (escalera && color) return 'Escalera de color';
  if (tres && distintos === 1) return 'Trío';
  if (escalera) return 'Escalera';
  if (color) return 'Color';
  return distintos < cs.length ? 'Par' : 'Nada';
}
function revisar(cs, extra = []) {
  const nombre = aparte(cs), suma = cs.reduce((t, c) => t + c[0], 0), doble = extra.includes('estrella');
  const c = contar([...cs.map(x => x[0]), ...extra], [...cs.map(x => x[1]), ...extra.map(() => null)]);
  revisadas++;
  if (c.suma !== suma || c.bono !== BONO[nombre] || (c.jugada ? c.jugada.nombre : 'Nada') !== nombre || c.total !== (suma + BONO[nombre]) * (doble ? 2 : 1)
    || c.calavera !== extra.includes('calavera') || c.escudos !== extra.filter(x => x === 'escudo').length) mal('NO CUADRA', cs, extra, c);
  return nombre;
}
// todas las combinaciones de 1, 2 y 3 cartas de la baraja (se pueden repetir: un comodín copia otra carta)
const MAZO = [];
for (const palo of NOMBRES_DE_PALOS) for (let n = 1; n <= 13; n++) MAZO.push([n, palo]);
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
// con 4 o 5 números (no pasa en un choque, que es de 3 dados como mucho): no hay escalera ni color; par o trío si se repiten
for (const [ns, debe] of [[[5, 5, 5, 5], 'Trío'], [[1, 2, 3, 4], null], [[2, 2, 9, 9, 4], 'Par'], [[7, 7, 7, 1, 2], 'Trío']]) {
  const c = contar(ns, ns.map(() => 'picas')); revisadas++;
  if ((c.jugada ? c.jugada.nombre : null) !== debe) mal('CON MÁS DE 3 DADOS LA JUGADA NO CUADRA', ns, c.jugada);
}

// ------------------------------------------------------------------ lo que vale cada dado lanzado
// [tipos, caras, la marca «−1», lo que copia el espejo] → [valores, palos, total, jugada]
const P = 'picas', C = 'corazones', D = 'diamantes', T = 'treboles';
const CASOS = [
  // las cartas llevan el palo de su cara; la marca «−1» cambia el número, no el palo, y nunca baja de 0
  [['impar1', 'par1', 'impar4'], [1, 2, 3], [], 0, [1, 2, 3], [P, P, P], 26, 'Escalera de color'],
  [['impar1', 'par1', 'impar4'], [1, 2, 3], [1, 0, 0], 0, [0, 2, 3], [P, P, P], 11, 'Color'],
  [['impar1', 'par1', 'impar4'], [1, 2, 3], [0, 0, 1], 0, [1, 2, 2], [P, P, P], 11, 'Color'],
  [['impar1', 'impar2'], [9, 9], [], 0, [9, 9], [P, C], 20, 'Par'],
  [['impar1', 'impar2'], [9, 9], [0, 1], 0, [9, 8], [P, C], 17, null],
  [['par1', 'impar2', 'par3'], [4, 5, 6], [], 0, [4, 5, 6], [C, T, P], 23, 'Escalera'],
  [['par1', 'impar2', 'par3'], [4, 5, 6], [0, 1, 0], 0, [4, 4, 6], [C, T, P], 16, 'Par'],
  [['impar1', 'impar2', 'impar3'], [7, 7, 7], [], 0, [7, 7, 7], [T, P, C], 31, 'Trío'],
  [['impar1', 'par2', 'par4'], [9, 8, 4], [], 0, [9, 8, 4], [P, P, P], 27, 'Color'],
  // los reyes valen 13 con su palo
  [['impar1', 'par1', 'reyes'], [11, 12, 'reyCorazones'], [], 0, [11, 12, 13], [C, C, C], 56, 'Escalera de color'],
  [['impar2', 'par1', 'reyes'], [11, 12, 'reyCorazones'], [], 0, [11, 12, 13], [D, C, C], 44, 'Escalera'],
  [['reyes'], ['reyTreboles'], [1], 0, [13], [T], 13, null],
  // el comodín copia mi dado más alto, con su número y su palo; solo, vale 13 y no tiene palo
  [['reyes'], ['comodin'], [], 0, [13], [null], 13, null],
  [['impar1', 'reyes'], [9, 'comodin'], [], 0, [9, 9], [P, P], 20, 'Par'],
  [['impar1', 'par1', 'reyes'], [9, 10, 'comodin'], [], 0, [9, 10, 10], [P, P, P], 35, 'Color'],
  [['impar1', 'impar2', 'reyes'], [9, 9, 'comodin'], [], 0, [9, 9, 9], [P, C, P], 37, 'Trío'],
  [['impar1', 'reyes'], [9, 'comodin'], [1, 0], 0, [8, 8], [P, P], 18, 'Par'],                // copia lo que vale el dado, ya con la marca
  [['picante', 'reyes'], [12, 'comodin'], [], 0, [12, 12], [null, null], 26, 'Par'],          // un especial no tiene palo
  [['critico', 'reyes'], ['rayo', 'comodin'], [], 0, [20, 20], [null, null], 42, 'Par'],
  [['espejo', 'reyes'], ['espejo', 'comodin'], [], 7, [7, 7], [null, null], 16, 'Par'],
  [['espejo', 'reyes'], ['espejo', 'comodin'], [], 0, ['nada', 13], [null, null], 13, null],
  [['reyes', 'reyes'], ['comodin', 'comodin'], [], 0, [13, 13], [null, null], 28, 'Par'],     // dos comodines solos (uno robado): 13 cada uno
  [['reyes', 'moneda'], ['comodin', 'estrella'], [], 0, [13, 'estrella'], [null, null], 26, null],
  // el espejo vale lo que copia (nada si el rival no lanzó números) y no tiene palo; el rayo vale 20
  [['espejo', 'par1'], ['espejo', 6], [], 6, [6, 6], [null, D], 14, 'Par'],
  [['espejo', 'espejo'], ['espejo', 'espejo'], [], 0, ['nada', 'nada'], [null, null], 0, null],
  [['espejo', 'critico'], ['espejo', 'rayo'], [1, 1], 4, [4, 20], [null, null], 24, null],
  [['critico', 'ladron', 'dulce'], ['rayo', 10, 10], [0, 1, 0], 0, [20, 9, 10], [null, null, null], 39, null],
  [['espejo', 'moneda', 'impar1'], ['espejo', 'estrella', 3], [], 5, [5, 'estrella', 3], [null, null, C], 16, null],
  [['doble', 'doble', 'calavera'], [16, 16, 'calavera'], [], 0, [16, 16, 'calavera'], [null, null, null], 34, 'Par'],
  [['picante', 'ladron', 'fuego'], [8, 10, 12], [], 0, [8, 10, 12], [null, null, null], 30, null],
  [['picante', 'par1', 'ladron'], [6, 8, 10], [0, 1, 0], 0, [6, 7, 10], [null, T, null], 23, null],
  [['picante', 'impar1', 'ladron'], [6, 7, 8], [], 0, [6, 7, 8], [null, T, null], 29, 'Escalera'],   // una escalera con especiales: cuenta (el color, no)
];
// Los casos están escritos con los dados del reparto A. En otro reparto, cada dado de cartas se cambia por el dado que
// lleve esa misma carta (el palo que debe salir es el mismo: el de la carta).
const INICIAL = { picas: 'p', corazones: 'c', diamantes: 'd', treboles: 't' };
const dadoCon = (n, palo) => Object.keys(BARAJA_APARTE).find(id => BARAJA_APARTE[id].split(' ').includes(n + INICIAL[palo]));
for (const [tiposA, caras, menos, copia, valen, palos, total, jugada] of CASOS) {
  const tipos = tiposA.map((t, i) => (BARAJAS_APARTE.A[t] && typeof caras[i] === 'number' ? dadoCon(caras[i], LETRA[BARAJAS_APARTE.A[t].split(' ').find(c => parseInt(c, 10) === caras[i]).slice(-1)]) : t));
  const k = cartas(tipos, caras, menos, copia), c = contar(k.valores, k.palos); revisadas++;
  if (!igual(k.valores, valen) || !igual(k.palos, palos) || c.total !== total || (c.jugada ? c.jugada.nombre : null) !== jugada) mal('LO QUE VALE UN TIRO NO CUADRA', tipos, caras, menos, copia, k, c.total, c.jugada && c.jugada.nombre);
  revisadas++;
  if (!igual(valores(caras, menos, copia), valen)) mal('LOS VALORES SIN PALO NO CUADRAN', caras, valores(caras, menos, copia));
}
// el trébol: solo relanza los dados con 4 o menos, y solo si hay trébol
revisadas++;
if (SE_RELANZA !== 4) mal('EL TRÉBOL NO RELANZA LOS DADOS CON 4 O MENOS');
for (const [caras, debe] of [[[1, 4, 5, 'trebol'], [0, 1]], [[1, 2, 3], []], [['trebol', 'nada', 'calavera', 2], [3]], [['trebol'], []], [[4, 3, 'trebol', 'trebol', 6], [0, 1]], [['trebol', 'reyPicas', 'comodin', 5], []]]) {
  revisadas++; if (!igual(aRelanzar(caras), debe)) mal('EL TRÉBOL NO CUADRA', caras, aRelanzar(caras));
}
if (DESCARTES !== 4) mal('LOS DESCARTES POR PARTIDA NO SON 4');
// lo que copia un espejo: el número más alto del rival (el rayo 20, un rey 13; un comodín solo, 13)
for (const [caras, debe] of [[[2, 'rayo', 'nada'], 20], [['espejo', 'nada', 'calavera'], 0], [[3, 8, 5], 8], [[], 0], [['reyDiamantes', 12], 13], [['comodin'], 13], [['comodin', 5], 5], [['comodin', 'estrella'], 13]]) {
  revisadas++; if (masAlto(caras) !== debe) mal('EL MÁS ALTO NO CUADRA', caras, masAlto(caras));
}
for (const [tipos, debe] of [[[BARAJA[0], 'fuego', 'fuego', 'ladron', 'espejo'], ['fuego', 'ladron']], [['dulce'], ['dulce']], [[BARAJA[5], 'critico', 'doble', 'picante', 'espejo', 'reyes'], []]]) {
  revisadas++; if (!igual(poderes(tipos), debe)) mal('LOS PODERES NO CUADRAN', tipos, poderes(tipos));
}
// las caras de los once dados especiales (sus números valen el doble que antes de la baraja)
const pares = [2, 4, 6, 8, 10, 12];
const debenTener = { calavera: [2, 4, 6, 'calavera'], moneda: ['estrella', 'nada'], trebol: [6, 8, 10, 12, 'trebol'], escudo: ['escudo', 'nada'],
  espejo: ['espejo'], ladron: pares, dulce: pares, fuego: pares, picante: [6, 8, 10, 12], doble: [4, 8, 12, 16], critico: [...pares, 'rayo'] };
const orden = l => [...l].sort((a, b) => String(a).localeCompare(String(b)));
for (const [id, debe] of Object.entries(debenTener)) {
  revisadas++;
  if (!igual(orden(new Set(DADOS[id].caras)), orden(debe)) || DADOS[id].palos || DADOS[id].carta) mal('LAS CARAS DE UN DADO ESPECIAL NO CUADRAN', id, DADOS[id].caras);
}
if (RAYO !== 20 || DADOS.critico.caras.filter(c => c === 'rayo').length !== 2 || DADOS.critico.caras.length !== 20) mal('EL DADO CRÍTICO NO ES DE 20 CARAS CON 2 RAYOS QUE VALEN 20');
if (DADOS.calavera.caras.filter(c => c === 'calavera').length * 4 !== DADOS.calavera.caras.length) mal('LA CALAVERA NO SALE 1 DE CADA 4 VECES');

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
// el saco: los 9 dados de la baraja y 3 especiales elegidos entre 5 distintos de los 11
revisadas++;
if (SACO_BASE.length !== 9 || DADOS_CON_PODER.length !== 11 || OFRECE !== 5 || ELIGE !== 3 || SACO_BASE.some(t => !DADOS[t] || DADOS_CON_PODER.includes(t)) || !igual(orden(DADOS_CON_PODER), orden(Object.keys(debenTener)))) mal('EL SACO NO ES DE 9 DADOS DE LA BARAJA Y 3 ELEGIDOS ENTRE 5 DE LOS 11 ESPECIALES');
for (let i = 0; i < 2000; i++) { const o = ofrecer(); revisadas++; if (o.length !== 5 || new Set(o).size !== 5 || o.some(t => !DADOS_CON_PODER.includes(t))) { mal('LA OFERTA NO SON 5 DADOS ESPECIALES DISTINTOS', o); break; } }
// la marca por la que se reconoce cada dado tapado: cada especial la suya y el de reyes la suya; los 8 de cartas llevan
// todos la misma (un naipe) en el reparto A, y la de su palo (cuatro marcas, dos dados cada una) en el B
revisadas++;
const marcas = new Set(DADOS_CON_PODER.map(emblema)), deCartas = BARAJA.slice(0, 8).map(emblema);
if (marcas.size !== 11 || marcas.has(null) || marcas.has(undefined) || new Set(deCartas).size !== (REPARTO === 'A' ? 1 : 4) || deCartas.some(m => !m || marcas.has(m) || m === emblema('reyes')) || marcas.has(emblema('reyes')) || !emblema('reyes')) mal('LAS MARCAS DE LOS DADOS TAPADOS NO CUADRAN');
if (MAX_TIRO !== 3 || ROBA !== 2) mal('NO SON LAS REGLAS DE «CHOQUE A LA VEZ»: 3 dados por choque y robar 2');

// ------------------------------------------------------------------ cada cuánto sale cada jugada
// Con 3 dados de cartas distintos lanzados al azar (todas las ternas de los 8 dados de cartas y todas sus caras).
const cada = {}; let tiros = 0;
const ocho = BARAJA.slice(0, 8);
for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) for (let c = b + 1; c < 8; c++) {
  const ds = [ocho[a], ocho[b], ocho[c]];
  for (const x of DADOS[ds[0]].caras) for (const y of DADOS[ds[1]].caras) for (const z of DADOS[ds[2]].caras) {
    const k = cartas(ds, [x, y, z]), j = contar(k.valores, k.palos).jugada, nombre = j ? j.nombre : 'Nada';
    cada[nombre] = (cada[nombre] || 0) + 1; tiros++;
  }
}
console.log(`Baraja ${REPARTO}. Cuentas revisadas: ${revisadas} · no cuadran: ${fallos}`);
console.log(`Con ${MAX_TIRO} dados de cartas lanzados al azar, de cada 100 tiros sale:`);
for (const nombre of [...JUGADAS.filter(j => j.dados <= MAX_TIRO).map(j => j.nombre), 'Nada']) console.log(`  ${nombre.padEnd(18)} ${(100 * (cada[nombre] || 0) / tiros).toFixed(2).padStart(6)}`);
process.exit(fallos ? 1 : 0);
