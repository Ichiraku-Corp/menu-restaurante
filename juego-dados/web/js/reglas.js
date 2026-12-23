// Las reglas del juego, sin dibujos: qué caras tiene cada dado y cuánto vale un tiro.
// Es lo que usaría el servidor del local para decidir y contar cada tiro; en esta prueba lo usa el servidor de mentira.
//
//  LOS DADOS SON CARTAS (idea de Edgar, 23/12/2026). Cada cara de un dado de la baraja es una carta: lleva un número y un
//  palo. Entre los 9 dados de un saco normal está la baraja de póker entera: 52 cartas y 2 comodines, 54 caras.
//     · cuatro dados con las cartas impares (1, 3, 5, 7, 9 y 11) y cuatro con las pares (2, 4, 6, 8, 10 y 12);
//       cada carta está en un solo dado. Hay dos repartos para probar: «A», cada dado mezcla los cuatro palos;
//       «B», un dado por palo (ver REPARTO, más abajo);
//     · el dado de los reyes: los cuatro 13 (uno de cada palo) y dos comodines.
//  Además, el jugador elige 3 dados especiales entre 5 que se le ofrecen (los de símbolo y los de poder): 12 dados en total.
//
//  0. Los dados de la mano ya muestran lo que valen (sale al azar cuando llegan a la mano) y se lanzan con ese resultado.
//     Si no te gustan, los descartas: se lanzan otra vez en la mano. Hay 4 descartes por partida.
//  1. El choque («Choque a la vez»): los dos eligen a escondidas de 1 a 3 dados de su mano y los lanzan al mismo tiempo.
//  2. LA CINTA: cada choque se juega por un premio que está a la vista, y se ven los dos que vienen. Quien gana el choque
//     se lo lleva: «golpe» (quita 1 de vida), «golpe doble» (quita 2) o «ladrón» (quita 1 y roba un dado de la otra mano).
//     Si empatan, el premio pasa de largo. Los dados buenos son el dinero: cada uno decide en qué premio los gasta.
//  3. Primero las sumas («se suma como hoy»): los números de tus dados + la jugada y, si salió estrella, todo ×2.
//     Las jugadas, con hasta 3 dados: par +2, color (3 del mismo palo) +6, escalera (3 seguidos) +8, trío +10 y
//     escalera de color +20.
//  4. Luego el golpe: quien saca menos pierde la vida que diga el premio, y 1 más si quien gana tiene una calavera a la
//     vista. Un escudo guardado para el golpe entero.
//  5. Después de cada choque cada uno roba 2 dados (la mano no pasa de 5). Cuando el saco se vacía, vuelven a él los
//     dados usados: la partida solo termina cuando alguien se queda sin vida.
//  Cada rival tiene una habilidad. La de Imo: en cada choque, un dado de tu mano queda marcado y vale 1 menos.

import { BARAJA_DE_ESTA_PAGINA } from './baraja.js';

export const VIDA = 5;          // con cuánta vida empieza cada jugador
export const MANO = 5;          // cuántos dados caben en la mano
export const MAX_TIRO = 3;      // cuántos dados se pueden lanzar en un choque
export const DESCARTES = 4;     // cuántas veces por partida se pueden volver a lanzar dados de la mano (1 por uso, sean 1 o 5 dados)
export const ROBA = 2;          // cuántos dados llegan a la mano después de cada choque

// La cinta de premios. «peso»: cada cuánto sale (de cada 9 premios: 3 golpes, 4 golpes dobles y 2 ladrones); «golpe»:
// cuánta vida quita ganar ese choque; «roba»: además, quien gana le roba un dado de la mano al otro.
// «marca»: lo que se dibuja en su ficha (un texto corto) cuando no tiene un símbolo propio.
export const VE_CINTA = 3;      // cuántos premios se ven: el de este choque y los dos que vienen
export const PREMIOS = {
  golpe: { nombre: 'Golpe', corto: 'quien gana quita 1 de vida', peso: 3, golpe: 1, marca: '×1' },
  doble: { nombre: 'Golpe doble', corto: 'quien gana quita 2 de vida', peso: 4, golpe: 2, marca: '×2' },
  ladron: { nombre: 'Ladrón', corto: 'quien gana quita 1 de vida y roba un dado', peso: 2, golpe: 1, roba: true, icono: 'ladron' },
};

// Las habilidades de las rivales.
export const HABILIDADES = {
  lag: {
    nombre: 'Lag', corto: '−1 a un dado tuyo',
    texto: 'Lag: en cada choque, un dado de tu mano queda marcado con «−1» y vale 1 menos si lo lanzas en ese choque.',
    regla: 'Lag: en cada choque marca un dado tuyo con «−1»: vale 1 menos si lo lanzas.',      // para la hoja de reglas, más corto
  },
};

// Los palos de la baraja. Van en cuatro colores, para distinguirlos de un vistazo: tres dados con la tinta del mismo
// color son «color». «icono»: su símbolo (en iconos.js).
export const PALOS = {
  picas: { nombre: 'picas', icono: 'pica', tinta: '#1B2D6B' },
  corazones: { nombre: 'corazones', icono: 'corazon', tinta: '#D0307E' },
  diamantes: { nombre: 'diamantes', icono: 'diamante', tinta: '#1E8AD0' },
  treboles: { nombre: 'tréboles', icono: 'trebolPalo', tinta: '#1E9450' },
};
// Los cuatro reyes van en un dado aparte: cada cara-rey vale 13 y lleva su palo. El rayo del dado crítico vale 20.
export const REY = 13, RAYO = 20;
export const REYES = { reyPicas: 'picas', reyCorazones: 'corazones', reyDiamantes: 'diamantes', reyTreboles: 'treboles' };

// Cada dado: sus caras (un número o el nombre de un símbolo), la cara que enseña en la hoja de reglas
// y sus colores. En los cubos, el orden de las caras es: arriba, abajo, frente, atrás, derecha, izquierda.
// Los dados de la baraja son de color crema (los de la rival, amarillo claro) y cada carta va con la tinta de su palo;
// los especiales tienen cada uno su color. Los números de los especiales valen el doble que antes, para ir a la par de las cartas.
const hasta = n => Array.from({ length: n }, (_, i) => i + 1);
const CREMA = '#FAF6F0', DE_RIVAL = '#FFE28A';
export const DADOS = {
  // --- los dados especiales de símbolo ---
  // «Con 1 de cada 4 de caer en calavera»: un diamante de 8 caras con 2, 4, 6 y calavera, dos veces cada una.
  calavera: {
    nombre: 'Dado calavera', forma: 'diamante', caras: [2, 'calavera', 6, 4, 4, 6, 'calavera', 2], muestra: 'calavera',
    color: { cuerpo: '#2b1d4e', tinta: '#FAF6F0' }, corto: 'Sale 2, 4, 6 o calavera: si ganas, tu golpe quita 1 más.',
    ayuda: 'Dado calavera: le sale 2, 4, 6… o calavera (1 de cada 4 veces). Si ganas el choque con una calavera en la mesa, tu golpe quita 1 de vida más.',
  },
  moneda: {
    nombre: 'Dado moneda', forma: 'cubo', caras: ['estrella', 'nada', 'estrella', 'nada', 'estrella', 'nada'], muestra: 'estrella',
    color: { cuerpo: '#F38C32', tinta: '#FFF6D6' }, corto: 'La mitad de las veces sale estrella: tu suma vale el doble.',
    ayuda: 'Dado moneda: la mitad de las veces le sale estrella. Con estrella, la suma de tus otros dados vale el doble.',
  },
  trebol: {
    nombre: 'Dado verde', forma: 'cubo', caras: ['trebol', 'trebol', 6, 12, 8, 10], muestra: 'trebol',
    color: { cuerpo: '#2FA866', tinta: '#F4FFF0' }, corto: 'Sale 6, 8, 10, 12 o trébol: tus dados con 4 o menos se lanzan otra vez.',
    ayuda: 'Dado verde: le sale 6, 8, 10, 12 o trébol. Si lo lanzas con trébol, tus dados con 4 o menos se lanzan otra vez.',
  },
  escudo: {
    nombre: 'Dado escudo', forma: 'cubo', caras: ['escudo', 'nada', 'escudo', 'nada', 'escudo', 'nada'], muestra: 'escudo',
    color: { cuerpo: '#2FB2E8', tinta: '#ffffff' }, corto: 'La mitad de las veces sale escudo: te salva de un golpe.',
    ayuda: 'Dado escudo: la mitad de las veces le sale escudo. El escudo te salva del próximo golpe.',
  },
  // --- los dados especiales con poder ---
  // «icono»: su marca, en la esquina de cada cara con número. «poder»: además de sumar su número, hace algo si ganas
  // el choque con él en la mesa. «corto»: su texto para la hoja de reglas.
  espejo: {
    nombre: 'Dado espejo', forma: 'cubo', caras: ['espejo', 'espejo', 'espejo', 'espejo', 'espejo', 'espejo'], muestra: 'espejo',
    color: { cuerpo: '#E3ECF7', tinta: '#2A7FB8' }, corto: 'Vale lo que el dado más alto que lanzó tu rival.',
    ayuda: 'Dado espejo: vale lo mismo que el dado más alto que lanzó tu rival en ese choque (copia su número, no su palo). Si se ve confiada, copiará un dado alto.',
  },
  ladron: {
    nombre: 'Dado ladrón', forma: 'cubo', caras: [2, 12, 4, 10, 6, 8], muestra: 10, icono: 'ladron', poder: 'ladron',
    color: { cuerpo: '#23242E', tinta: '#FFC928' }, corto: 'Si ganas con él, le robas un dado de la mano.',
    ayuda: 'Dado ladrón: suma su número (2, 4, 6, 8, 10 o 12). Si ganas el choque con él en la mesa, le robas a tu rival un dado de su mano: lo lanzas tú una vez.',
  },
  dulce: {
    nombre: 'Dado dulce', forma: 'cubo', caras: [2, 12, 4, 10, 6, 8], muestra: 8, icono: 'dulce', poder: 'dulce',
    color: { cuerpo: '#F7A8C8', tinta: '#8E2C5C' }, corto: 'Si ganas con él, recuperas 1 de vida.',
    ayuda: 'Dado dulce: suma su número (2, 4, 6, 8, 10 o 12). Si ganas el choque con él en la mesa, recuperas 1 de vida.',
  },
  fuego: {
    nombre: 'Dado fuego', forma: 'cubo', caras: [2, 12, 4, 10, 6, 8], muestra: 12, icono: 'fuego', poder: 'fuego',
    color: { cuerpo: '#E5392B', tinta: '#FFE082' }, corto: 'Si ganas con él, quemas el escudo de tu rival.',
    ayuda: 'Dado fuego: suma su número (2, 4, 6, 8, 10 o 12). Si ganas el choque con él en la mesa, quemas el escudo de tu rival: el golpe pega igual.',
  },
  // Un dado de 20 caras: tres veces cada número par del 2 al 12 y dos rayos (1 de cada 10 tiros). El rayo vale 20.
  critico: {
    nombre: 'Dado crítico', forma: 'd20', caras: [2, 4, 6, 8, 10, 12, 2, 4, 6, 8, 10, 12, 2, 4, 6, 8, 10, 12, 'rayo', 'rayo'], muestra: 'rayo',
    color: { cuerpo: '#EA5BA6', tinta: '#ffffff' }, corto: `20 caras. Casi siempre saca del 2 al 12; el rayo vale ${RAYO}.`,
    ayuda: `Dado crítico: un dado de 20 caras. Casi siempre saca un número par del 2 al 12; 1 de cada 10 veces saca el rayo, que vale ${RAYO}.`,
  },
  picante: {
    nombre: 'Dado picante', forma: 'cubo', caras: [6, 12, 8, 10, 8, 10], muestra: 6, icono: 'picante',
    color: { cuerpo: '#8E1B2E', tinta: '#FFE9D6' }, corto: 'Nunca saca menos de 6.',
    ayuda: 'Dado picante: nunca saca menos de 6. Sus caras son 6, 8, 8, 10, 10 y 12.',
  },
  // Un dado de 4 caras que se lee en la punta de arriba; sus números ya vienen dobles.
  doble: {
    nombre: 'Dado doble', forma: 'd4', caras: [4, 8, 12, 16], muestra: 16,
    color: { cuerpo: '#FFC928', tinta: '#18244f' }, emblema: '×2', corto: '4 caras con números dobles: 4, 8, 12 y 16.',
    ayuda: 'Dado doble: un dado de 4 caras con los números ya dobles: 4, 8, 12 y 16.',
  },
  // Otros dados (hoy no están en ningún saco): el dado normal de antes de la baraja y los de la tienda.
  d6: { nombre: 'Dado normal', forma: 'cubo', caras: [1, 6, 2, 5, 3, 4], muestra: 6, corto: 'Suma el número que muestra.', ayuda: 'Dado normal: suma el número que muestra, del 1 al 6.' },
  d4: { nombre: 'Dado de 4', forma: 'd4', caras: hasta(4), muestra: 4, ayuda: 'Dado de 4 caras: suma del 1 al 4.' },
  d8: { nombre: 'Dado de 8', forma: 'd8', caras: hasta(8), muestra: 8, ayuda: 'Dado de 8 caras: suma del 1 al 8.' },
  d20: { nombre: 'Dado de 20', forma: 'd20', caras: hasta(20), muestra: 20, ayuda: 'Dado de 20 caras: suma del 1 al 20.' },
};
// --- la baraja: ocho dados de cartas (cuatro con las impares y cuatro con las pares) y el dado de los reyes ---
// Hay DOS REPARTOS para probar cuál es más divertido (Edgar, 23/12/2026):
//   «A» palos mezclados: cada dado trae cartas de los cuatro palos. El color sale seguido y descartar sirve para buscarlo.
//   «B» un dado por palo: dos dados de picas (impares y pares), dos de corazones… El color solo sale con el dado de reyes.
// En los dos, cada carta está en un solo dado y en un dado no se repite ningún número: el palo de un dado ya lanzado se
// sabe por su tipo y su número («palos»: el palo de cada cara, en el mismo orden que «caras»).
// En los cubos, las caras opuestas suman 12 (impares) y 14 (pares).
// El reparto se elige al cargar: manda lo que diga la dirección (?baraja=b, en la computadora); si no, la variable
// BARAJA=B (en las herramientas sin pantalla); y si no, lo que traiga esta página en js/baraja.js.
const enLaDireccion = globalThis.location && globalThis.location.search ? new URLSearchParams(globalThis.location.search).get('baraja') : null;
const pedida = String(enLaDireccion || (globalThis.process && globalThis.process.env && globalThis.process.env.BARAJA) || BARAJA_DE_ESTA_PAGINA).toUpperCase();
export const REPARTO = pedida === 'B' ? 'B' : 'A';
export const REPARTOS = { A: 'palos mezclados', B: 'un dado por palo' };
const ORDEN_PALOS = Object.keys(PALOS);
export const BARAJA = [];
const MITADES = [['impar', [1, 11, 3, 9, 5, 7], 'impares, del 1 al 11'], ['par', [2, 12, 4, 10, 6, 8], 'pares, del 2 al 12']];
if (REPARTO === 'A') {
  for (const [mitad, caras, cuales] of MITADES) {
    for (let k = 0; k < 4; k++) {
      const id = mitad + (k + 1);
      DADOS[id] = {
        nombre: `Dado de cartas ${mitad === 'impar' ? 'impares' : 'pares'}`, forma: 'cubo', caras, palos: caras.map(n => ORDEN_PALOS[(Math.floor((n - 1) / 2) + k) % 4]),
        muestra: caras[1], carta: true, mitad, emblema: 'naipe',
        color: { cuerpo: CREMA, tinta: '#18244f' }, colorRival: { cuerpo: DE_RIVAL, tinta: '#18244f' },
        corto: `Cartas ${cuales}, de los cuatro palos.`,
        ayuda: `Dado de cartas: cada cara es una carta. Tres dados del mismo palo son color.`,
      };
      BARAJA.push(id);
    }
  }
} else {
  for (const [palo, p] of Object.entries(PALOS)) {
    for (const [mitad, caras, cuales] of MITADES) {
      const id = palo + (mitad === 'impar' ? 'Impar' : 'Par');
      DADOS[id] = {
        nombre: `Dado de ${p.nombre}`, forma: 'cubo', caras, palos: caras.map(() => palo),
        muestra: caras[1], carta: true, mitad, palo, emblema: p.icono,
        color: { cuerpo: CREMA, tinta: p.tinta }, colorRival: { cuerpo: DE_RIVAL, tinta: p.tinta },
        corto: `Cartas de ${p.nombre}: las ${cuales}.`,
        ayuda: `Dado de ${p.nombre}: sus cartas ${cuales}. Tres dados del mismo palo son color.`,
      };
      BARAJA.push(id);
    }
  }
}
DADOS.reyes = {
  nombre: 'Dado de reyes', forma: 'cubo', caras: ['reyPicas', 'reyCorazones', 'reyDiamantes', 'reyTreboles', 'comodin', 'comodin'], muestra: 'reyCorazones', carta: true, emblema: 'corona',
  color: { cuerpo: CREMA, tinta: '#18244f' }, colorRival: { cuerpo: DE_RIVAL, tinta: '#18244f' },
  corto: `Los cuatro reyes (valen ${REY}) y dos comodines.`,
  ayuda: `Dado de reyes: 4 reyes (valen ${REY}) y 2 comodines, que copian tu dado más alto.`,
};
BARAJA.push('reyes');
// El palo de un dado ya lanzado: el de esa carta (los especiales no tienen palo).
export const paloDe = (tipo, cara) => {
  if (REYES[cara]) return REYES[cara];
  const d = DADOS[tipo];
  return d && d.palos && typeof cara === 'number' ? d.palos[d.caras.indexOf(cara)] || null : null;
};

// El saco del jugador: los 9 dados de la baraja y, antes de cada partida, 3 dados especiales elegidos entre 5 que se le ofrecen.
export const SACO_BASE = [...BARAJA];
export const DADOS_CON_PODER = ['calavera', 'moneda', 'trebol', 'escudo', 'espejo', 'ladron', 'dulce', 'fuego', 'critico', 'picante', 'doble'];      // los 11 especiales: 4 de símbolo y 7 de poder
export const OFRECE = 5, ELIGE = 3;

// La marca por la que se reconoce un dado aunque esté tapado: su símbolo (o un texto corto).
export const emblema = id => { const d = DADOS[id]; return d.emblema || d.icono || (typeof d.muestra === 'string' ? d.muestra : null); };

// Cómo se dice cada cara en un texto.
export const NOMBRES = { calavera: 'calavera', estrella: 'estrella', trebol: 'trébol', escudo: 'escudo', nada: 'nada', espejo: 'espejo', rayo: 'rayo', comodin: 'comodín',
  reyPicas: 'rey de picas', reyCorazones: 'rey de corazones', reyDiamantes: 'rey de diamantes', reyTreboles: 'rey de tréboles' };
export const decir = cara => (typeof cara === 'number' ? String(cara) : NOMBRES[cara] || String(cara));

// Las jugadas que se pueden armar con hasta 3 dados, de la mejor a la más sencilla, y lo que suma cada una.
export const JUGADAS = [
  { id: 'escaleraColor', nombre: 'Escalera de color', bono: 20, como: '3 seguidos del mismo palo', dados: 3 },
  { id: 'trio', nombre: 'Trío', bono: 10, como: '3 iguales', dados: 3 },
  { id: 'escalera', nombre: 'Escalera', bono: 8, como: '3 seguidos', dados: 3 },
  { id: 'color', nombre: 'Color', bono: 6, como: '3 del mismo palo', dados: 3 },
  { id: 'par', nombre: 'Par', bono: 2, como: '2 iguales', dados: 2 },
];

// La mejor jugada que hay en unas cartas (o null si no hay ninguna). Cada carta es { n: su número, palo: su palo o null };
// también vale una lista de números sueltos (sin palo). La escalera y el color piden justo 3 dados con número.
export function jugada(lista) {
  const c = lista.map(x => (typeof x === 'number' ? { n: x, palo: null } : x)), ns = c.map(x => x.n).sort((a, b) => a - b);
  const veces = new Map();
  for (const n of ns) veces.set(n, (veces.get(n) || 0) + 1);
  const iguales = Math.max(0, ...veces.values()), tres = c.length === 3;
  const seguidos = tres && ns[1] === ns[0] + 1 && ns[2] === ns[1] + 1, mismoPalo = tres && !!c[0].palo && c.every(x => x.palo === c[0].palo);
  const id = seguidos && mismoPalo ? 'escaleraColor' : iguales >= 3 ? 'trio' : seguidos ? 'escalera' : mismoPalo ? 'color' : iguales === 2 ? 'par' : null;
  return id ? JUGADAS.find(j => j.id === id) : null;
}

// Con un trébol a la vista se lanzan otra vez (una sola vez) los dados que sacaron 4 o menos. Devuelve cuáles.
export const SE_RELANZA = 4;
export function aRelanzar(caras) {
  if (!caras.includes('trebol')) return [];
  return caras.map((c, i) => (typeof c === 'number' && c <= SE_RELANZA ? i : -1)).filter(i => i >= 0);
}

// El número más alto que muestran unos dados ya lanzados (el rayo cuenta 20 y un rey 13; un comodín solo, también 13):
// es lo que copian los espejos del rival.
export function masAlto(caras) {
  const n = caras.map(c => (c === 'rayo' ? RAYO : REYES[c] ? REY : c)).filter(c => typeof c === 'number');
  return n.length ? Math.max(...n) : caras.includes('comodin') ? REY : 0;
}
// Los poderes de los dados que se lanzaron (los que actúan si su dueño gana el choque): fuego, dulce, ladrón.
export const poderes = tipos => [...new Set(tipos.map(t => DADOS[t] && DADOS[t].poder).filter(Boolean))];

// Lo que vale y de qué palo es cada dado lanzado:
//   · un número vale eso, menos lo que le quite la habilidad de la rival (nunca menos de 0), y lleva el palo de su carta;
//   · un rey vale 13 y lleva su palo; el rayo vale 20; el espejo, lo que copia («copia»: el número más alto del rival;
//     si no hay, no vale nada) y no tiene palo;
//   · el comodín copia mi dado más alto de ese choque, con su número y su palo; si va solo, vale 13.
export function cartas(tipos, caras, menos = [], copia = 0) {
  const v = caras.map((c, i) => (typeof c === 'number' ? Math.max(0, c - (menos[i] || 0)) : REYES[c] ? REY : c === 'rayo' ? RAYO : c === 'espejo' ? (copia > 0 ? copia : 'nada') : c));
  const p = caras.map((c, i) => paloDe(tipos[i], c));
  let alto = -1;
  v.forEach((x, i) => { if (typeof x === 'number' && (alto < 0 || x > v[alto])) alto = i; });
  caras.forEach((c, i) => { if (c === 'comodin') { v[i] = alto >= 0 ? v[alto] : REY; p[i] = alto >= 0 ? p[alto] : null; } });
  return { valores: v, palos: p };
}
// Lo mismo, solo los valores (sin palos).
export const valores = (caras, menos = [], copia = 0) => cartas([], caras, menos, copia).valores;

// La cuenta de un tiro ya terminado: primero las sumas. «palos»: el palo de cada dado (para el color).
export function contar(caras, palos = []) {
  const con = caras.map((c, i) => ({ n: c, palo: palos[i] || null })).filter(x => typeof x.n === 'number');
  const suma = con.reduce((s, x) => s + x.n, 0), j = jugada(con), bono = j ? j.bono : 0, doble = caras.includes('estrella');
  return {
    suma, jugada: j, bono, doble, total: (suma + bono) * (doble ? 2 : 1),
    calavera: caras.includes('calavera'),                       // si gana, su golpe quita 1 más
    escudos: caras.filter(c => c === 'escudo').length,          // escudos que se guarda
  };
}

// El golpe de quien gana un choque: la vida que diga el premio de la cinta (1, o 2 con el golpe doble) y 1 más con una calavera a la vista.
export const golpe = (cuentaDelGanador, premio) => PREMIOS[premio].golpe + (cuentaDelGanador.calavera ? 1 : 0);
