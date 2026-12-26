// Las reglas del juego, sin dibujos: qué caras tiene cada dado, cuánto vale una jugada, el cuadro de la rival, la
// partida de 9 rondas, el premio de los tres, la tienda, los objetos y las fichas. Es lo que usaría el servidor del
// local para decidir y contar cada tiro; en esta prueba lo usa el servidor de mentira.
//
//  EL DUELO (ideas de Edgar, 26/12/2026): «Empezamos con una mano de dados… con un total de 5 jugadas y 3 descartes.
//  Mantendremos el concepto de la cinta, pero esta nueva cinta ahora se verá como un cuadro de dados, con un total de 5
//  espacios, en donde a ella le pueden caer o no… Una vez superemos la jugada de estos dados, la diferencia se resta de
//  los puntos de Imo, hasta vencerla. Con las 5 manos o menos. La idea es que, bien planificado, en un inicio se pueda
//  ganar con una sola mano o 2. Tenemos pocos dados desde el principio: unos 20 dados d6 al empezar, unos 7 en mano».
//     · La rival tiene VIDA. Para ganar la ronda hay que dejarla en cero con 5 JUGADAS (o menos).
//     · EL CUADRO: cinco casillas, una por jugada, que se ven enteras desde el principio (para planear). En cada
//       casilla le pueden caer hasta 2 dados (a una jefa, hasta 4), o ninguno:
//         un dado normal   la DEFIENDE: lo que suman sus números (un par vale doble, como los míos) es su defensa
//         un escudo        ese turno RESISTE: solo le llega la mitad del daño
//         un dado dorado   me da ORO si le hago daño en ese turno
//         un dado negativo altera mi mano al empezar ese turno (un escudo en mi mano lo para)
//     · MI JUGADA: lanzo de 1 a 5 dados de mi mano de 7. Lo que vale es mi FUERZA. El DAÑO es mi fuerza menos su
//       defensa de esa casilla; eso se le resta a su vida.
//     · MI SACO: 20 dados de 6 caras (5 de cada palo). Lo que lanzo y lo que descarto NO vuelve al saco hasta la
//       ronda siguiente: tengo pocos dados, y gastarlos bien es parte de la estrategia. Con «Descartar» (3 por ronda)
//       saco de mi mano los dados que no me sirven y llegan otros del saco.
//     · Si se me acaban las jugadas (o los dados) y a la rival le queda vida, se acaba la partida.
//
//  LA PARTIDA SON 9 RONDAS. «Cada vez que se le vence, sigue la siguiente ronda, con mejores dados». «Cada 3 partidas,
//  un boss que lanza el doble de dados y que se resiste más a ser derrotado»: las rondas 3, 6 y 9 son contra LA JEFA
//  (hasta 4 dados por casilla y mucha más vida); la ronda que sigue a cada jefa es un poco más suave.
//
//  ENTRE RONDA Y RONDA: «Por cada jugada que sobra, uno de oro». «Antes de entrar en una nueva ronda se nos permite
//  mejorar un dado con una habilidad, o nuevos ítems para el inventario gratis… Las 3 elecciones de bono te quitan x
//  cantidad de dados al hacerte elegir: el ángel, el diablo y tío Johnny». Después viene LA TIENDA.
//     · EL PREMIO DE LOS TRES: el ángel pide 1 dado y mejora uno de los míos; el tío Johnny pide 2 y hace un trato
//       (fichas, oro o un dado especial); el diablo pide 3 y da un objeto. También se puede pasar sin perder nada.
//     · LA TIENDA: objetos, fichas, dados y caras de habilidad, con su precio; se puede cambiar lo que ofrece y vender.
//
//  LA CUENTA: una jugada vale lo que suman sus dados, y su COMBO multiplica los dados que lo forman (cuenta el combo que
//  más suma): dos iguales valen ×2; tres o más iguales, ×3; una escalera (3 o más seguidos) o un color (3 o más del
//  mismo palo), ×2; una escalera de color, ×3. Si salió estrella, todo ×2.
//
//  LOS DADOS SUBEN DE NIVEL (Edgar, 24/12/2026): dos dados normales del mismo tamaño de mi mano se COMBINAN en uno del
//  tamaño siguiente (6 → 8 → 20 caras), para toda la partida. El de 20 es el de póker: trae J, Q, K y A.
//
//  LAS FICHAS (Edgar: «ítems en mano como fichas de póker de distintos colores que hacen efectos en partida»): se
//  guardan hasta 3 y cada una se gasta al usarla. LOS DADOS ESPECIALES («dados dorados, neón y electro o dulces que
//  alteren las jugadas») van al saco con los demás.
//
//  0. Los dados de la mano ya muestran lo que valen (sale al azar cuando llegan a la mano) y se lanzan con ese resultado.
//  1. LOS PODERES de mis dados actúan sobre LA CASILLA DE ESTA JUGADA, antes del golpe:
//       estrella   la jugada vale el doble                      comodín   copia mi dado más alto de la jugada
//       trébol     relanza mis dados flojos (1 y 2)             escudo    lanzado, rompe su escudo; en mi mano, para un dado negativo
//       calavera   rompe el dado más alto de la casilla (o su escudo)
//       espejo     vale lo que el dado más alto de su cuadro    ladrón    roba el dado más bajo de la casilla
//       dorado     +1 de oro al lanzarlo                        neón      vale para cualquier color
//       electro    el rayo vale 20       dulce   +1 descarte    picante   nunca menos de 3       doble   números dobles

export const RONDAS = 9;        // cuántas rondas tiene una partida
export const JEFA_CADA = 3;     // cada 3 rondas, la jefa («cada 3 partidas, un boss»)
export const esJefa = ronda => ronda % JEFA_CADA === 0;
export const TURNOS = 5;        // cuántas JUGADAS tiene el jugador en cada ronda para dejar sin vida a la rival
export const CASILLAS = 5;      // las casillas del cuadro de la rival: una por jugada
export const POR_CASILLA = 2;   // cuántos dados le caben en una casilla («con hasta 2 dados cada una»); a la jefa, el doble
export const MANO = 7;          // cuántos dados caben en la mano («unos 7 en mano para comenzar»)
export const MAX_TIRO = 5;      // cuántos dados se pueden lanzar en una jugada
export const DESCARTES = 3;     // cuántas veces por ronda se pueden DESCARTAR dados: salen de la mano y llegan otros del saco (1 por uso)
export const COMBINA = 1;       // cuántas veces se puede COMBINAR en cada jugada (dos dados iguales de tamaño → uno del tamaño siguiente)
export const POR_PALO = 5;      // con cuántos dados de cada palo se empieza: 20 en total («unos 20 dados d6 al empezar»)
export const MIN_SACO = 12;     // el saco nunca baja de 12 dados (ni dándoselos a los tres, ni con la tijera, ni combinando)
export const MAX_OBJETOS = 5;   // cuántos objetos caben
export const MAX_FICHAS = 3;    // cuántas fichas caben
export const REVIVE = 0.3;      // con su «Segunda oportunidad», la jefa revive con el 30 % de su vida
export const BRUTAL = 0.5;      // un GOLPE BRUTAL: de un solo golpe, la mitad de toda su vida (o más)

// Los palos. Van en cuatro colores, para distinguirlos de un vistazo: tres dados con la tinta del mismo color son
// «color». «icono»: su símbolo (en iconos.js).
export const PALOS = {
  picas: { nombre: 'picas', icono: 'pica', tinta: '#1B2D6B' },
  corazones: { nombre: 'corazones', icono: 'corazon', tinta: '#D0307E' },
  diamantes: { nombre: 'diamantes', icono: 'diamante', tinta: '#1E8AD0' },
  treboles: { nombre: 'tréboles', icono: 'trebolPalo', tinta: '#1E9450' },
};
// El dado neón no tiene palo propio: para el «color» cuenta como del palo que más convenga.
export const NEON = 'neon';
export const PALO_NEON = { nombre: 'neón', icono: 'neon', tinta: '#0FA89A' };
export const infoDePalo = palo => PALOS[palo] || (palo === NEON ? PALO_NEON : null);
// Las letras del dado de 20 y lo que valen en la suma. El rayo del dado electro vale 20; un comodín solo, 10.
export const LETRAS = { A: 11, J: 10, Q: 10, K: 10 };
export const RAYO = 20, COMODIN_SOLO = 10;
// Una cara que cuenta en la suma: un número o una letra.
export const esNumero = cara => typeof cara === 'number' || LETRAS[cara] !== undefined;
// Lo que vale una cara en la suma (null si es un símbolo). El rayo vale 20.
export const valorDe = cara => (typeof cara === 'number' ? cara : LETRAS[cara] !== undefined ? LETRAS[cara] : cara === 'rayo' ? RAYO : null);
// El sitio de una carta en la fila de la escalera: 1 al 10, J 11, Q 12, K 13, y la A vale de 1 (A-2-3) o de 14 (Q-K-A).
// Los números más altos de los dados especiales (12, 16, el rayo) no hacen escalera.
export const sitios = rango => (rango === 'A' ? [1, 14] : rango === 'J' ? [11] : rango === 'Q' ? [12] : rango === 'K' ? [13] : typeof rango === 'number' && rango >= 1 && rango <= 10 ? [rango] : []);

// Cada dado: sus caras (un número, una letra o el nombre de un símbolo), la cara que enseña en la hoja de reglas y sus
// colores. En los cubos, el orden de las caras es: arriba, abajo, frente, atrás, derecha, izquierda.
// Los dados normales son de color crema (los de la rival, amarillo claro) con la tinta de su palo; los especiales
// tienen cada uno su color.
const CREMA = '#FAF6F0', DE_RIVAL = '#FFE28A';
export const DADOS = {
  // --- los dados especiales: los ocho dados con poder (se compran en la tienda; no se combinan) ---
  // «icono»: su marca, en la esquina de cada cara con número. «poder»: además de sumar su número, hace algo al lanzarlo.
  // «corto»: su texto para la hoja de reglas. «breve»: lo mismo en cuatro o cinco palabras, para la pantalla de juego
  // (Edgar pidió poco texto: el juego se entiende viendo lo que hacen los dados).
  dorado: {
    nombre: 'Dado dorado', forma: 'cubo', caras: [1, 6, 2, 5, 3, 4], muestra: 6, icono: 'moneda', poder: 'dorado',
    color: { cuerpo: '#FFC928', tinta: '#6E4300' }, breve: '+1 de oro al lanzarlo', corto: 'Cada vez que lo lanzas ganas 1 de oro.',
  },
  neon: {
    nombre: 'Dado neón', forma: 'cubo', caras: [1, 6, 2, 5, 3, 4], muestra: 6, icono: 'neon', neon: true,
    color: { cuerpo: '#1B0F45', tinta: '#3DFFD2' }, breve: 'Vale para cualquier color', corto: 'Para el color, cuenta como del palo que más te convenga.',
  },
  // Un dado de 20 caras: tres veces cada número del 1 al 6 y dos rayos (1 de cada 10 tiros). El rayo vale 20.
  electro: {
    nombre: 'Dado electro', forma: 'd20', caras: [1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 'rayo', 'rayo'], muestra: 'rayo',
    color: { cuerpo: '#2FB2E8', tinta: '#0E1A4A' }, breve: `El rayo vale ${RAYO}`, corto: `20 caras. Casi siempre saca del 1 al 6; el rayo vale ${RAYO}.`,
  },
  dulce: {
    nombre: 'Dado dulce', forma: 'cubo', caras: [1, 6, 2, 5, 3, 4], muestra: 4, icono: 'dulce', poder: 'dulce',
    color: { cuerpo: '#F7A8C8', tinta: '#8E2C5C' }, breve: 'Te da 1 descarte', corto: 'Al lanzarlo ganas 1 descarte.',
  },
  espejo: {
    nombre: 'Dado espejo', forma: 'cubo', caras: ['espejo', 'espejo', 'espejo', 'espejo', 'espejo', 'espejo'], muestra: 'espejo',
    color: { cuerpo: '#E3ECF7', tinta: '#2A7FB8' }, breve: 'Copia el mejor dado del cuadro', corto: 'Vale lo que el dado más alto que le quede a la rival en su cuadro.',
  },
  ladron: {
    nombre: 'Dado ladrón', forma: 'cubo', caras: [1, 6, 2, 5, 3, 4], muestra: 5, icono: 'ladron', poder: 'ladron',
    color: { cuerpo: '#23242E', tinta: '#FFC928' }, breve: 'Roba el dado más bajo de la casilla', corto: 'Roba el dado más bajo de la casilla: se le resta a ella y se te suma a ti.',
  },
  picante: {
    nombre: 'Dado picante', forma: 'cubo', caras: [3, 6, 4, 5, 4, 5], muestra: 6, icono: 'picante',
    color: { cuerpo: '#8E1B2E', tinta: '#FFE9D6' }, breve: 'Nunca menos de 3', corto: 'Nunca saca menos de 3.',
  },
  // Un dado de 4 caras que se lee en la punta de arriba; sus números ya vienen dobles.
  doble: {
    nombre: 'Dado doble', forma: 'd4', caras: [2, 4, 6, 8], muestra: 8,
    color: { cuerpo: '#F38C32', tinta: '#18244f' }, emblema: '×2', breve: 'Números dobles', corto: '4 caras con números dobles: 2, 4, 6 y 8.',
  },
  // --- los dados que solo lleva la rival en su cuadro ---
  // EL ESCUDO: en la jugada de esa casilla solo le llega la mitad del daño.
  escudoRival: {
    nombre: 'Escudo', forma: 'cubo', caras: ['escudo', 'escudo', 'escudo', 'escudo', 'escudo', 'escudo'], muestra: 'escudo',
    color: { cuerpo: '#2FB2E8', tinta: '#ffffff' }, colorRival: { cuerpo: '#2FB2E8', tinta: '#ffffff' }, breve: 'Solo le llega la mitad del daño',
  },
  // EL DADO DORADO de su cuadro: si le hago daño en esa jugada, gano el oro que muestra.
  oroRival: {
    nombre: 'Dado dorado', forma: 'cubo', caras: [1, 3, 2, 2, 1, 3], muestra: 3, icono: 'moneda',
    color: { cuerpo: '#FFC928', tinta: '#6E4300' }, colorRival: { cuerpo: '#FFC928', tinta: '#6E4300' }, breve: 'Te da oro si le haces daño',
  },
  // EL DADO NEGATIVO: al empezar la jugada de esa casilla salta sobre mi mano y hace lo que muestra: el candado
  // bloquea un dado; la flecha baja mi dado más alto a su número más bajo; la equis saca un dado de mi mano.
  negativo: {
    nombre: 'Dado negativo', forma: 'cubo', caras: ['candado', 'bajar', 'fuera', 'candado', 'bajar', 'fuera'], muestra: 'candado',
    color: { cuerpo: '#2A1038', tinta: '#FF7AC0' }, colorRival: { cuerpo: '#2A1038', tinta: '#FF7AC0' }, breve: 'Altera tu mano',
  },
};
// --- LOS DADOS NORMALES: cuatro tamaños («talla»), cada uno en los cuatro palos ---
//     de 4:  1, 2, 3 y 4 (solo los lleva la rival)   de 6:  del 1 al 6
//     de 8:  del 1 al 8                               de 20: 2 al 10, J, Q, K, A y, otra vez, 8, 9, 10, J, Q, K y A
// «ranuras»: cuántas de sus caras se pueden cambiar por una cara de habilidad (siempre las de número más bajo).
// «precio»: lo que cuesta uno en la tienda (el de 4 y el de 20 no se venden: al de 20 se llega combinando).
export const TALLAS = [
  { lados: 4, forma: 'd4', caras: [1, 2, 3, 4], ranuras: 1, precio: 1 },
  { lados: 6, forma: 'cubo', caras: [1, 6, 2, 5, 3, 4], ranuras: 2, precio: 2 },
  { lados: 8, forma: 'diamante', caras: [1, 2, 3, 4, 5, 6, 7, 8], ranuras: 4, precio: 4 },
  { lados: 20, forma: 'd20', caras: [2, 3, 4, 5, 6, 7, 8, 9, 10, 'J', 'Q', 'K', 'A', 8, 9, 10, 'J', 'Q', 'K', 'A'], ranuras: 8, precio: 8 },
];
export const TALLA_INICIAL = 1;      // se empieza con dados de 6 caras
// Las caras de habilidad: reemplazan el número más bajo de un dado normal (las da el ángel o se compran en la tienda).
// «corto»: lo que hace, en una frase (sale un momento al tocar el dado). «breve»: lo mismo en tres o cuatro palabras.
export const HABILIDADES_DE_CARA = {
  escudo: { nombre: 'Escudo', corto: 'Lanzado, rompe el escudo de la rival. En tu mano, para un dado negativo.', breve: 'Rompe su escudo o para un dado negativo', tinta: '#1E8AD0' },
  trebol: { nombre: 'Trébol', corto: 'Tus dados flojos (1 y 2) se lanzan otra vez.', breve: 'Relanza tus dados flojos', tinta: '#1E9450' },
  estrella: { nombre: 'Estrella', corto: 'Tu jugada vale el doble.', breve: 'Tu jugada ×2', tinta: '#E07A12' },
  calavera: { nombre: 'Calavera', corto: 'Rompe el dado más alto de la casilla (o su escudo).', breve: 'Rompe el mejor dado de la casilla', tinta: '#4B2A86' },
  comodin: { nombre: 'Comodín', corto: 'Copia tu dado más alto.', breve: 'Copia tu mejor dado', tinta: '#EA5BA6' },
};
export const NORMALES = [];          // los nombres de todos los dados normales: picas4, picas6, picas8, picas20, corazones4…
Object.entries(PALOS).forEach(([palo, p]) => {
  TALLAS.forEach((t, talla) => {
    const id = palo + t.lados;
    DADOS[id] = {
      nombre: `Dado de ${t.lados}`, forma: t.forma, caras: [...t.caras], palo, carta: true, talla, lados: t.lados, muestra: t.caras.reduce((m, c) => (valorDe(c) >= valorDe(m) ? c : m)), emblema: p.icono,
      color: { cuerpo: CREMA, tinta: p.tinta }, colorRival: { cuerpo: DE_RIVAL, tinta: p.tinta }, ranuras: t.ranuras,
      corto: t.lados === 20 ? '2 al 10, J, Q, K y A.' : `Del 1 al ${t.lados}.`,
    };
    NORMALES.push(id);
  });
});
// La baraja con la que se empieza: 20 dados de 6 caras, 5 de cada palo.
export const BARAJA = Object.keys(PALOS).flatMap(palo => Array(POR_PALO).fill(palo + TALLAS[TALLA_INICIAL].lados));
// Un dado con caras propias (los del jugador cambian en la tienda; los de la rival, con la ronda): se apunta con un
// nombre nuevo y hereda todo lo demás de su dado de origen («base»).
export function definir(id, base, caras) {
  const origen = DADOS[base];
  DADOS[id] = { ...origen, caras: [...caras], base: origen.base || base };
  return id;
}
// El palo de un dado ya lanzado: el de su dado, si salió un número o una letra (las caras de habilidad y los demás
// especiales no tienen palo). El dado neón vale para cualquier palo.
export const paloDe = (tipo, cara) => { const d = DADOS[tipo]; return d && esNumero(cara) ? (d.palo || (d.neon ? NEON : null)) : null; };
// La cara más alta de un dado (la que enseña al subir de nivel) y la más baja (a la que lo baja el dado negativo).
const pesoDeCara = c => valorDe(c) * 100 + Math.max(0, ...sitios(c));
export const caraAlta = caras => caras.filter(esNumero).reduce((m, c) => (m === null || pesoDeCara(c) > pesoDeCara(m) ? c : m), null);
export const caraBaja = caras => caras.filter(esNumero).reduce((m, c) => (m === null || pesoDeCara(c) < pesoDeCara(m) ? c : m), null);
// Las caras de habilidad que lleva un dado y cuántas más le caben.
export const habilidadesDe = caras => caras.filter(c => HABILIDADES_DE_CARA[c]);
export const libresDe = dado => Math.max(0, (DADOS[dado.base].ranuras || 0) - habilidadesDe(dado.caras).length);
// Poner una cara de habilidad: reemplaza el número más bajo que le quede al dado (si hay dos iguales, el primero).
export function ponerCara(caras, habilidad) {
  const baja = caraBaja(caras), nuevas = [...caras];
  if (baja !== null) nuevas[nuevas.indexOf(baja)] = habilidad;
  return nuevas;
}
export const DADOS_CON_PODER = ['dorado', 'neon', 'electro', 'dulce', 'espejo', 'ladron', 'picante', 'doble'];      // los 8 dados especiales

// La marca por la que se reconoce un dado: su símbolo (o un texto corto). Los normales, su palo.
export const emblema = id => { const d = DADOS[id]; return d.emblema || d.icono || (typeof d.muestra === 'string' ? d.muestra : null); };

// Cómo se dice cada cara en un texto.
export const NOMBRES = { calavera: 'calavera', estrella: 'estrella', trebol: 'trébol', escudo: 'escudo', nada: 'nada', espejo: 'espejo', rayo: 'rayo', comodin: 'comodín', candado: 'candado', bajar: 'flecha', fuera: 'equis' };
export const decir = cara => (esNumero(cara) ? String(cara) : NOMBRES[cara] || String(cara));

// LOS COMBOS que se pueden armar con los dados de una jugada, del mejor al más sencillo. Un combo MULTIPLICA los dados
// que lo forman («por»); los demás dados de la jugada suman lo suyo. En una jugada cuenta solo un combo: el que más suma.
//   par            2 iguales: esos dos valen ×2                 doble par     2 pares: los cuatro valen ×2
//   trío           3 iguales: valen ×3                          póker         4 o más iguales: valen ×3
//   full           un trío (×3) y un par (×2)                   escalera      3 o más seguidos: valen ×2
//   color          3 o más del mismo palo: valen ×2             escalera de color   3 o más seguidos del mismo palo: ×3
// Para «iguales» y «seguidos» cuenta la carta, no lo que vale: J, Q y K valen 10 pero no son iguales entre sí.
export const JUGADAS = [
  { id: 'escaleraColor', nombre: 'Escalera de color', por: 3, como: '3 o más seguidos del mismo palo' },
  { id: 'poker', nombre: 'Póker', por: 3, como: '4 o más iguales' },
  { id: 'full', nombre: 'Full', por: 3, como: 'un trío y un par' },
  { id: 'trio', nombre: 'Trío', por: 3, como: '3 iguales' },
  { id: 'escalera', nombre: 'Escalera', por: 2, como: '3 o más seguidos' },
  { id: 'color', nombre: 'Color', por: 2, como: '3 o más del mismo palo' },
  { id: 'doblePar', nombre: 'Doble par', por: 2, como: '2 pares' },
  { id: 'par', nombre: 'Par', por: 2, como: '2 iguales' },
];
const JUGADA = Object.fromEntries(JUGADAS.map((j, n) => [j.id, { ...j, n }]));

// La racha de cartas seguidas (3 o más, una por sitio) que más suma entre unas cartas. La A puede ir antes del 2 o
// después de la K; de dos cartas iguales entra la que más vale. Devuelve las cartas que la forman, o null.
function racha(cs) {
  const en = new Map();                          // sitio de la fila → la carta que lo ocupa
  for (const x of cs) for (const s of sitios(x.rango)) if (!en.has(s) || x.vale > en.get(s).vale) en.set(s, x);
  let mejor = null, cuanto = -1;
  for (const s of en.keys()) {
    if (en.has(s - 1)) continue;                 // una racha se cuenta desde su primera carta
    const fila = [];
    for (let k = s; en.has(k) && !fila.includes(en.get(k)); k++) fila.push(en.get(k));
    const suma = fila.reduce((t, x) => t + x.vale, 0);
    if (fila.length >= 3 && suma > cuanto) { mejor = fila; cuanto = suma; }
  }
  return mejor;
}
// El mejor combo que hay en unas cartas (o null si no hay ninguno). Cada carta es { rango: su carta (un número o una
// letra), palo: su palo, NEON o null, vale: lo que vale en la suma }; las que no valen un número no cuentan.
// «por»: lo que cambian los objetos: { par: 3 } hace que el par (y el doble par, y el par del full) multiplique ×3;
// { trio: 4 }, que el trío, el póker y el trío del full multipliquen ×4; { escalera: 3 }, { color: 3 } y
// { escaleraColor: 4 }, lo mismo con esos combos; { todas: 2 } dobla lo que suma cualquier combo (el Pase de arcade
// de la jefa).
// Devuelve { id, nombre, bono: lo que suma el combo, cuales: los índices de los dados que lo forman, veces: por cuánto
// se multiplica cada uno de ellos (índice → ×) }.
export function jugada(lista, por = null) {
  const c = lista.map((x, i) => ({ rango: x.rango, palo: x.palo || null, vale: x.vale, i })).filter(x => typeof x.vale === 'number' && x.rango !== null && x.rango !== undefined);
  const de = id => (por && por[id]) || JUGADA[id].por, suma = ds => ds.reduce((t, x) => t + x.vale, 0), hay = [];
  const apunta = (id, partes) => {
    let bono = 0; const veces = {}, cuales = [];
    for (const [ds, m] of partes) for (const x of ds) { bono += x.vale * (m - 1); veces[x.i] = m; cuales.push(x.i); }
    hay.push({ id, nombre: JUGADA[id].nombre, bono: bono * ((por && por.todas) || 1), cuales, veces });
  };
  // los iguales: de cada carta repetida, sus dados de más a menos valor
  const iguales = new Map();
  for (const x of c) { if (!iguales.has(x.rango)) iguales.set(x.rango, []); iguales.get(x.rango).push(x); }
  const filas = [...iguales.values()].map(g => g.sort((a, b) => b.vale - a.vale));
  const losMejores = n => filas.filter(g => g.length >= n).map(g => g.slice(0, n)).sort((a, b) => suma(b) - suma(a));
  const pares = losMejores(2), trios = losMejores(3), cuatros = filas.filter(g => g.length >= 4).sort((a, b) => suma(b) - suma(a));
  if (cuatros.length) apunta('poker', [[cuatros[0], de('trio')]]);
  if (trios.length) {
    apunta('trio', [[trios[0], de('trio')]]);
    let m = null;                                // el full: el trío y el par (de otra carta) que más suman juntos
    for (const t of trios) for (const p of pares) {
      if (p[0].rango === t[0].rango) continue;
      const b = suma(t) * (de('trio') - 1) + suma(p) * (de('par') - 1);
      if (!m || b > m.b) m = { b, t, p };
    }
    if (m) apunta('full', [[m.t, de('trio')], [m.p, de('par')]]);
  }
  if (pares.length >= 2) apunta('doblePar', [[[...pares[0], ...pares[1]], de('par')]]);
  if (pares.length) apunta('par', [[pares[0], de('par')]]);
  // el color: todos los dados del palo que más suma (los dados neón entran en cualquier palo); la escalera: la racha
  // que más suma (y lo mismo dentro de un palo)
  const porPalo = new Map(), neones = c.filter(x => x.palo === NEON);
  for (const x of c) if (x.palo && x.palo !== NEON) { if (!porPalo.has(x.palo)) porPalo.set(x.palo, []); porPalo.get(x.palo).push(x); }
  if (neones.length) { if (!porPalo.size) porPalo.set(NEON, []); for (const g of porPalo.values()) g.push(...neones); }
  let color = null, deColor = null;
  for (const g of porPalo.values()) {
    if (g.length < 3) continue;
    if (!color || suma(g) > suma(color)) color = g;
    const r = racha(g);
    if (r && (!deColor || suma(r) > suma(deColor))) deColor = r;
  }
  if (color) apunta('color', [[color, de('color')]]);
  const seguidos = racha(c);
  if (seguidos) apunta('escalera', [[seguidos, de('escalera')]]);
  if (deColor) apunta('escaleraColor', [[deColor, de('escaleraColor')]]);
  // el que más suma; si dos suman lo mismo, el mejor de la lista
  return hay.reduce((m, j) => (m === null || j.bono > m.bono || (j.bono === m.bono && JUGADA[j.id].n < JUGADA[m.id].n) ? j : m), null);
}

// Un dado flojo: muestra un 1 o un 2. Son los que relanza el trébol.
// «pan»: con el objeto «Dado de pan» los 1 valen más, así que ya no son flojos.
export const SE_RELANZA = 2;
export const esFloja = (cara, pan = false) => esNumero(cara) && valorDe(cara) <= SE_RELANZA && !(pan && cara === 1);
// Con un trébol a la vista se lanzan otra vez (una sola vez) los dados flojos. Devuelve cuáles.
export function aRelanzar(caras, pan = false) {
  if (!caras.includes('trebol')) return [];
  return caras.map((c, i) => (esFloja(c, pan) ? i : -1)).filter(i => i >= 0);
}
// Los poderes de los dados que se lanzaron en una jugada: ladrón, dulce y dorado.
export const poderes = tipos => [...new Set(tipos.map(t => DADOS[t] && DADOS[t].poder).filter(Boolean))];

// Lo que vale, de qué palo es y qué carta es («rango») cada dado lanzado:
//   · un número o una letra vale lo suyo (J, Q y K, 10; la A, 11) y lleva el palo de su dado;
//   · el rayo vale 20; el espejo, lo que copia («copia»: el dado más alto que le queda a la rival en su cuadro; si no
//     hay, no vale nada) y no tiene palo;
//   · el comodín copia mi dado más alto de esa jugada (si dos valen lo mismo, la carta más alta), con su valor, su
//     carta y su palo; si va solo, vale 10.
// «con»: los objetos del jugador que cambian lo que vale un dado ({ rey, sol, luna, pan }, ver OBJETOS). «mas» dice
// cuánto le sumaron a cada dado (para enseñarlo).
export const ROJOS = ['corazones', 'diamantes'], NEGROS = ['picas', 'treboles'];
export const REY = 15, ASTRO = 2, PAN = 5, CALCULABOT = 3;
export function cartas(tipos, caras, copia = 0, con = null) {
  const v = [], p = [], r = [], mas = [];
  const suma = (rango, palo) => (!con ? 0 : (con.rey && (rango === 'J' || rango === 'Q' || rango === 'K') ? REY - 10 : 0) + (con.pan && rango === 1 ? PAN - 1 : 0) + (con.sol && ROJOS.includes(palo) ? ASTRO : 0) + (con.luna && NEGROS.includes(palo) ? ASTRO : 0));
  caras.forEach((c, i) => {
    if (esNumero(c)) { const palo = paloDe(tipos[i], c), e = suma(c, palo); v.push(valorDe(c) + e); r.push(c); p.push(palo); mas.push(e); }
    else if (c === 'rayo') { v.push(RAYO); r.push(RAYO); p.push(null); mas.push(0); }
    else if (c === 'espejo') { v.push(copia > 0 ? copia : 'nada'); r.push(copia > 0 ? copia : null); p.push(null); mas.push(0); }
    else { v.push(c); r.push(null); p.push(null); mas.push(0); }
  });
  let alto = -1;
  const pesa = i => v[i] * 100 + Math.max(0, ...sitios(r[i]));       // primero lo que vale; después, la carta más alta
  v.forEach((x, i) => { if (typeof x === 'number' && (alto < 0 || pesa(i) > pesa(alto))) alto = i; });
  caras.forEach((c, i) => { if (c === 'comodin') { v[i] = alto >= 0 ? v[alto] : COMODIN_SOLO; r[i] = alto >= 0 ? r[alto] : COMODIN_SOLO; p[i] = alto >= 0 ? p[alto] : null; mas[i] = alto >= 0 ? mas[alto] : 0; } });
  return { valores: v, palos: p, rangos: r, mas };
}

// La cuenta de unos dados ya lanzados. «palos» y «rangos»: el palo y la carta de cada dado (para los combos); sin
// «rangos», cada número es su propia carta. «por»: lo que cambian los objetos en los combos (ver «jugada»).
export function contar(valen, palos = [], rangos = null, por = null) {
  const suma = valen.reduce((s, n) => s + (typeof n === 'number' ? n : 0), 0), doble = valen.includes('estrella');
  const j = jugada(valen.map((n, i) => ({ vale: n, palo: palos[i] || null, rango: rangos ? rangos[i] : typeof n === 'number' ? n : null })), por);
  const bono = j ? j.bono : 0;
  return {
    suma, jugada: j, bono, doble, total: (suma + bono) * (doble ? 2 : 1),
    calaveras: valen.filter(c => c === 'calavera').length,      // cada calavera rompe el dado más alto de la casilla
    escudos: valen.filter(c => c === 'escudo').length,          // cada escudo lanzado rompe un escudo de la casilla
  };
}

// ================================================================ los objetos
// Son los dibujos en pixel de la tienda del local (assets/objetos/obj-N.png → web/arte/objetos/), con su mismo nombre
// y un efecto propio de este juego (Edgar, 24 y 26/12/2026: «actualiza los ítems para que haya diferentes maneras de
// ganar el juego… ítems de utilidad, con estrategias diferentes»). «n»: qué dibujo es. «breve»: lo que hace, en pocas
// palabras. «camino»: a qué manera de ganar ayuda (para ordenarlos en la hoja de reglas). «activo»: no actúa solo: se
// toca para usarlo. Caben MAX_OBJETOS.
export const GALLETAS = 15, PROPINA = 2, DESCUENTO = 1, GUANTELETE = 1.5, GALLINA = { cada: 5, tope: 3 };
export const OBJETOS = {
  // --- iguales: pares, tríos y pókers ---
  par: { n: 45, nombre: 'Par', breve: 'Tus pares valen ×3, no ×2', precio: 3, camino: 'iguales' },
  trio: { n: 46, nombre: 'Trío', breve: 'Tus tríos y pókers valen ×4, no ×3', precio: 4, camino: 'iguales' },
  // --- color y escalera ---
  familia: { n: 50, nombre: 'Familia', breve: 'Tus colores valen ×3, no ×2', precio: 4, camino: 'color' },
  numero3: { n: 55, nombre: 'Número 3', breve: 'Tus escaleras valen ×3, no ×2', precio: 4, camino: 'color' },
  sol: { n: 56, nombre: 'El sol', breve: `Corazones y diamantes valen +${ASTRO}`, precio: 4, camino: 'color' },
  luna: { n: 57, nombre: 'La luna', breve: `Picas y tréboles valen +${ASTRO}`, precio: 4, camino: 'color' },
  // --- un solo golpe ---
  calculabot: { n: 37, nombre: 'Calculabot', breve: `Tu primer dado vale ×${CALCULABOT}`, precio: 8, camino: 'golpe' },
  despertador: { n: 59, nombre: 'Despertador', breve: 'Tu primera jugada de la ronda vale ×2', precio: 6, camino: 'golpe' },
  galletas: { n: 65, nombre: 'Tarro de galletas', breve: `Tu primera jugada de la ronda vale ${GALLETAS} más`, precio: 3, camino: 'golpe' },
  numero2: { n: 54, nombre: 'Número 2', breve: 'Las jugadas de 1 o 2 dados valen ×2', precio: 5, camino: 'golpe' },
  guantelete: { n: 69, nombre: 'Guantelete de maid', breve: `Si es tu único objeto, tus jugadas valen ×${String(GUANTELETE).replace('.', ',')}`, precio: 5, camino: 'golpe' },
  // --- oro ---
  trebol: { n: 71, nombre: 'Dado de la suerte', breve: '+1 de oro por cada dado de tréboles que lances', precio: 5, camino: 'oro' },      // Edgar eligió este dibujo (el «Dado d20» de la tienda del local)
  jarra: { n: 67, nombre: 'Jarra de propinas', breve: `+${PROPINA} de oro al ganar la ronda`, precio: 4, camino: 'oro' },
  gallina: { n: 68, nombre: 'Gallina dorada', breve: `Al ganar la ronda, +1 de oro por cada ${GALLINA.cada} que guardes (hasta ${GALLINA.tope})`, precio: 4, camino: 'oro' },
  membresia: { n: 73, nombre: 'Membresía', breve: `Todo en la tienda cuesta ${DESCUENTO} menos`, precio: 4, camino: 'oro' },
  // --- contra su cuadro ---
  extintor: { n: 77, nombre: 'Extintor', breve: 'La primera casilla de la rival queda vacía', precio: 3, camino: 'cuadro' },
  guantes: { n: 72, nombre: 'Guantes mágicos', breve: 'El escudo de la rival no te quita daño', precio: 3, camino: 'cuadro' },
  // --- utilidad: más jugadas, más descartes, más mano ---
  reloj: { n: 60, nombre: 'Reloj de arena', breve: '+1 jugada en cada ronda', precio: 5, camino: 'util' },
  ensayo: { n: 63, nombre: 'Ensayo y error', breve: '+1 descarte en cada ronda', precio: 3, camino: 'util' },
  bolso: { n: 79, nombre: 'Bolso de otra dimensión', breve: '+1 dado en tu mano', precio: 5, camino: 'util' },
  mochi: { n: 64, nombre: 'Señorita mochi', breve: 'Una vez por ronda: lanza otra vez los dados que elijas de tu mano', precio: 4, camino: 'util', activo: true },
  libro: { n: 83, nombre: 'Libro de magia', breve: 'Al empezar cada ronda, una ficha al azar', precio: 5, camino: 'util' },
  pan: { n: 70, nombre: 'Dado de pan', breve: `Tus 1 valen ${PAN}`, precio: 3, camino: 'util' },
  rey: { n: 53, nombre: 'El rey de los juegos', breve: `J, Q y K valen ${REY}`, precio: 4, camino: 'util' },
};
// Los de la jefa («se resiste más a ser derrotado»). Se ven junto a su nombre.
export const OBJETOS_RIVAL = {
  pase: { n: 18, nombre: 'Pase de arcade', breve: 'Sus combos valen el doble' },
  segunda: { n: 15, nombre: 'Segunda oportunidad', breve: `Cuando se queda sin vida, revive con el ${Math.round(REVIVE * 100)} %` },
};
// Lo que cambian los objetos del jugador en los combos.
function porDe(tiene) {
  const por = {};
  if (tiene.par) por.par = 3;
  if (tiene.trio) por.trio = 4;
  if (tiene.familia) por.color = 3;
  if (tiene.numero3) por.escalera = 3;
  if (tiene.familia || tiene.numero3) por.escaleraColor = 4;
  return Object.keys(por).length ? por : null;
}
const tengo = objetos => Object.fromEntries((objetos || []).map(o => [o, true]));

// ================================================================ las fichas
// «Ítems en mano como fichas de póker de distintos colores que hacen efectos en partida» (Edgar, 26/12/2026). Se
// guardan hasta MAX_FICHAS, pasan de una ronda a otra y cada una se gasta al usarla, en mi turno, antes de lanzar.
// «marca»: lo que lleva dibujado en el centro (un símbolo o un texto corto).
export const FICHAS = {
  roja: { nombre: 'Ficha roja', color: '#E5392B', tinta: '#ffffff', marca: '×2', breve: 'Tu jugada vale el doble', precio: 3 },
  azul: { nombre: 'Ficha azul', color: '#2FB2E8', tinta: '#0E1A4A', marca: 'cambio', breve: '+1 descarte', precio: 1 },
  verde: { nombre: 'Ficha verde', color: '#2FA866', tinta: '#ffffff', marca: 'saco', breve: 'Tus dados usados vuelven al saco', precio: 2 },
  negra: { nombre: 'Ficha negra', color: '#23242E', tinta: '#FFC928', marca: 'calavera', breve: 'Rompe el dado más alto de la casilla (o su escudo)', precio: 2 },
  dorada: { nombre: 'Ficha dorada', color: '#FFC928', tinta: '#6E4300', marca: '+1', breve: '+1 jugada en esta ronda', precio: 4 },
  rosa: { nombre: 'Ficha rosa', color: '#EA5BA6', tinta: '#ffffff', marca: 'giro', breve: 'Lanza otra vez los dados que elijas de tu mano', precio: 1 },
};
export const VENTA_DE_FICHA = 1;      // lo que dan por vender una ficha

// MI JUGADA, entera: lo que vale cada dado, la suma, el combo, por cuánto se multiplica y lo que hace además.
//   dados   [{ tipo, cara }] en el orden en que los elegí (el primero es «el primer dado lanzado»)
//   con     { objetos: los que llevo, copia: el dado más alto que le queda a la rival en su cuadro (para mis espejos),
//             primera: si es mi primera jugada de la ronda, roja: si gasté una ficha roja para esta jugada }
// Devuelve lo de «cartas» y lo de «contar» y, además: «triple» (qué dado triplicó el Calculabot, o −1), «multiplica»
// (lo que multiplica toda la jugada, en orden: [quién, por cuánto]…), «veces» (todo eso junto), «galletas» (lo que se
// suma al final), «total» (la FUERZA de la jugada), «monedas» (el oro que dan mis dados: los dorados y, con el Dado de
// la suerte, los de tréboles) y «poderes» (los de los dados especiales lanzados: ladrón y dulce).
export function cuentaDeJugada(dados, con = {}) {
  const tiene = tengo(con.objetos), tipos = dados.map(d => d.tipo);
  const c = cartas(tipos, dados.map(d => d.cara), con.copia || 0, tiene);
  let triple = -1;
  if (tiene.calculabot) { triple = c.valores.findIndex(x => typeof x === 'number'); if (triple >= 0) c.valores[triple] *= CALCULABOT; }
  const k = contar(c.valores, c.palos, c.rangos, porDe(tiene)), multiplica = [];
  if (k.doble) multiplica.push(['estrella', 2]);
  if (tiene.despertador && con.primera) multiplica.push(['despertador', 2]);
  if (tiene.numero2 && dados.length <= 2) multiplica.push(['numero2', 2]);
  if (tiene.guantelete && (con.objetos || []).length === 1) multiplica.push(['guantelete', GUANTELETE]);
  if (con.roja) multiplica.push(['roja', 2]);
  const veces = multiplica.reduce((v, [, m]) => v * m, 1), galletas = tiene.galletas && con.primera ? GALLETAS : 0;
  const monedas = tipos.filter(t => DADOS[t] && DADOS[t].poder === 'dorado').length + (tiene.trebol ? c.palos.filter(x => x === 'treboles').length : 0);
  return { ...c, ...k, triple, multiplica, veces, galletas, total: Math.ceil((k.suma + k.bono) * veces) + galletas, monedas, poderes: poderes(tipos) };
}

// ================================================================ el cuadro de la rival
// Un cuadro es { casillas: [{ dados: [dado…] }], vida, vidaMax, jefa, pase, segunda }:
//   dado      { clase, base, caras, cara, vale, palo, rango, fuera }
//             clase 'normal'    un dado con número: defiende («vale», «palo» y «rango» salen de «cartas»)
//                   'escudo'    en la jugada de esa casilla solo le llega la mitad del daño
//                   'dorado'    si le hago daño en esa jugada, gano el oro que muestra («cara»)
//                   'negativo'  al empezar esa jugada cae sobre mi mano y hace lo que muestra («cara»)
//             «fuera»: ya no cuenta (una calavera lo rompió, un ladrón lo robó, mi escudo lo rompió o ya saltó a mi mano)
//   vida      la que le queda · vidaMax: con la que empezó la ronda
//   jefa      es una ronda de jefa
//   pase      sus combos valen el doble (su objeto «Pase de arcade»)
//   segunda   le queda la segunda oportunidad: cuando se quede sin vida, revive con una parte
// La casilla «i» es la de mi jugada número i + 1. Las jugadas de más (el Reloj de arena, la ficha dorada) van contra
// una casilla que no existe: ahí no hay defensa.
export function dadoDeCuadro(clase, base, caras, cara) {
  if (clase === 'normal') { const c = cartas([base], [cara]); return { clase, base, caras, cara, vale: c.valores[0], palo: c.palos[0], rango: c.rangos[0], fuera: false }; }
  return { clase, base, caras, cara, vale: null, palo: null, rango: null, fuera: false };
}
const enPieDe = (q, i) => (q.casillas[i] ? q.casillas[i].dados.filter(d => !d.fuera) : []);
const numerosDe = (q, i) => enPieDe(q, i).filter(d => d.clase === 'normal' && typeof d.vale === 'number');
// La cuenta de una casilla: lo que suman sus dados normales y su combo (como una jugada mía). «cuales» y «veces» del
// combo van por el sitio de cada dado en la casilla.
export function cuentaDeCasilla(q, i) {
  const todos = q.casillas[i] ? q.casillas[i].dados : [], en = numerosDe(q, i);
  const c = contar(en.map(d => d.vale), en.map(d => d.palo), en.map(d => d.rango), q.pase ? { todas: 2 } : null);
  const sitio = k => todos.indexOf(en[k]);
  const j = c.jugada ? { ...c.jugada, cuales: c.jugada.cuales.map(sitio), veces: Object.fromEntries(Object.entries(c.jugada.veces).map(([k, m]) => [sitio(+k), m])) } : null;
  return { suma: c.suma, jugada: j, bono: c.bono, total: c.suma + c.bono };
}
// La DEFENSA de una casilla (0 si está vacía o no existe), sus escudos en pie, el oro de sus dados dorados y sus dados negativos.
export const defensaDe = (q, i) => cuentaDeCasilla(q, i).total;
export const escudosDe = (q, i) => enPieDe(q, i).filter(d => d.clase === 'escudo').length;
export const oroDe = (q, i) => enPieDe(q, i).filter(d => d.clase === 'dorado').reduce((s, d) => s + d.cara, 0);
export const negativosDe = (q, i) => enPieDe(q, i).filter(d => d.clase === 'negativo');
// El dado más alto que le queda en el cuadro, desde la casilla «desde» (lo que copia un espejo); 0 si no queda ninguno.
export const masAltoDeCuadro = (q, desde = 0) => q.casillas.reduce((m, c, i) => (i < desde ? m : Math.max(m, ...numerosDe(q, i).map(d => d.vale))), 0);
// MIS PODERES contra la casilla «i». Todos devuelven null si no hay a quién.
//   romper (la calavera y la ficha negra)   rompe su dado de número más alto (si hay varios iguales, el primero); si
//                                            no le quedan números, rompe un escudo
//   robar (el ladrón)                       se lleva su dado de número más bajo: lo que valía («vale») se me suma
//   romperEscudo (mi escudo, lanzado)       rompe un escudo
// Devuelven qué dado fue («dado»: su sitio en la casilla), de qué clase y cuánto bajó la defensa («baja»).
function quitar(q, i, elegir) {
  const c = q.casillas[i];
  if (!c) return null;
  const antes = defensaDe(q, i), k = elegir(c.dados);
  if (k < 0) return null;
  const d = c.dados[k];
  d.fuera = true;
  return { casilla: i, dado: k, clase: d.clase, vale: d.clase === 'normal' ? d.vale : 0, baja: antes - defensaDe(q, i) };
}
const elMas = (dados, mejor) => dados.reduce((m, d, k) => (d.fuera || d.clase !== 'normal' || typeof d.vale !== 'number' || (m >= 0 && !mejor(d.vale, dados[m].vale)) ? m : k), -1);
const unEscudo = dados => dados.findIndex(d => !d.fuera && d.clase === 'escudo');
export const romper = (q, i) => quitar(q, i, dados => { const k = elMas(dados, (a, b) => a > b); return k >= 0 ? k : unEscudo(dados); });
export const robar = (q, i) => quitar(q, i, dados => elMas(dados, (a, b) => a < b));
export const romperEscudo = (q, i) => quitar(q, i, unEscudo);
// Lo que los poderes de una jugada le hacen a la casilla «i», en orden: cada calavera rompe su dado más alto (o un
// escudo); el ladrón roba el más bajo (lo que valía se me suma); cada escudo mío rompe un escudo suyo. Devuelve los
// pasos (para animarlos), lo que me llevo («robado») y los descartes que me da el dulce.
export function atacar(q, i, cuenta) {
  const pasos = [];
  for (let n = 0; n < cuenta.calaveras; n++) { const r = romper(q, i); if (r) pasos.push({ que: 'calavera', ...r }); }
  if (cuenta.poderes.includes('ladron')) { const r = robar(q, i); if (r) pasos.push({ que: 'ladron', ...r }); }
  for (let n = 0; n < cuenta.escudos; n++) { const r = romperEscudo(q, i); if (r) pasos.push({ que: 'escudo', ...r }); }
  return { pasos, robado: pasos.reduce((n, x) => n + (x.que === 'ladron' ? x.vale : 0), 0), descartes: cuenta.poderes.includes('dulce') ? 1 : 0 };
}
// EL GOLPE: mi fuerza contra la casilla «i». Lo que PASA es mi fuerza menos su defensa (nunca menos de 0); si le queda
// un escudo en esa casilla (y no llevo los Guantes mágicos), solo le llega la mitad (hacia arriba). Eso es el DAÑO: se
// le resta a su vida. Si le hice daño, cobro el oro de sus dados dorados. Si se queda sin vida y le quedaba su segunda
// oportunidad, revive con una parte. «falta»: lo que me faltó para pasar su defensa (0 si la pasé).
export function golpear(q, i, fuerza, con = {}) {
  const defensa = defensaDe(q, i), pasa = Math.max(0, fuerza - defensa), escudo = escudosDe(q, i) > 0 && !(con.objetos || []).includes('guantes');
  const dano = escudo ? Math.ceil(pasa / 2) : pasa, antes = q.vida, oro = dano > 0 ? oroDe(q, i) : 0;
  q.vida = Math.max(0, antes - dano);
  let revive = 0;
  if (q.vida === 0 && q.segunda) { q.segunda = false; revive = Math.ceil(q.vidaMax * REVIVE); q.vida = revive; }
  return { casilla: i, fuerza, defensa, pasa, escudo, dano, oro, antes, vida: q.vida, vencida: q.vida === 0, revive, brutal: dano > 0 && dano >= q.vidaMax * BRUTAL, falta: Math.max(0, defensa - fuerza), sobra: Math.max(0, dano - antes) };
}
// MI JUGADA CONTRA SU CASILLA, entera: mis poderes y el golpe. «cuenta»: mi jugada ya contada (cuentaDeJugada).
// Devuelve lo de «golpear» y, además: «poderes» (los pasos de «atacar»), «robado», «descartes» y «monedas» (todo el
// oro de la jugada: el de mis dados y el de sus dados dorados).
export function asaltar(q, i, cuenta, con = {}) {
  const p = atacar(q, i, cuenta), g = golpear(q, i, cuenta.total + p.robado, con);
  return { ...g, poderes: p.pasos, robado: p.robado, descartes: p.descartes, monedas: cuenta.monedas + g.oro };
}
// Una copia del cuadro, para probar una jugada sin tocarlo · lo que haría mi jugada contra la casilla «i» (para
// enseñarlo antes de lanzar).
export const copiaDeCuadro = q => ({ ...q, casillas: q.casillas.map(c => ({ dados: c.dados.map(d => ({ ...d })) })) });
export const prever = (q, i, cuenta, con = {}) => asaltar(copiaDeCuadro(q), i, cuenta, con);

// ================================================================ los dados negativos de la rival
// Lo que puede mostrar un dado negativo.
export const NEGATIVOS = ['candado', 'bajar', 'fuera'];
// EL DADO NEGATIVO CAE SOBRE MI MANO. «mano»: [{ tipo, cara, candado }] (null = sitio vacío); «cara»: lo que muestra
// el dado negativo; «azar()»: un número entre 0 y 1 (lo sortea el servidor). Devuelve lo que pasa:
//   { escudo: i }                 el escudo del sitio i lo para (y se gasta: sale de mi mano)
//   { que: 'candado', dado: i }   el dado del sitio i no se puede lanzar en esta jugada
//   { que: 'bajar', dado: i, cara }   mi dado más alto queda mostrando «cara», su número más bajo
//   { que: 'fuera', dado: i }     el dado del sitio i sale de mi mano
//   { que, nada: true }           no había a quién
export function negativoEnMano(mano, cara, azar) {
  const escudo = mano.findIndex(d => d && d.cara === 'escudo');
  if (escudo >= 0) return { escudo };
  const en = mano.map((d, i) => (d ? i : -1)).filter(i => i >= 0), alAzar = lista => lista[Math.min(lista.length - 1, Math.floor(azar() * lista.length))];
  // (nunca me deja sin poder jugar: el candado no cierra mi último dado libre, y la equis no se lleva mi último dado)
  if (cara === 'candado') { const libres = en.filter(i => !mano[i].candado); return libres.length > 1 ? { que: 'candado', dado: alAzar(libres) } : { que: cara, nada: true }; }
  if (cara === 'fuera') return en.length > 1 ? { que: 'fuera', dado: alAzar(en) } : { que: cara, nada: true };
  if (cara === 'bajar') {
    let alto = -1;                                 // mi dado más alto que todavía se pueda bajar (si dos valen lo mismo, el primero)
    for (const i of en) {
      const d = mano[i], baja = caraBaja(DADOS[d.tipo].caras);
      if (!esNumero(d.cara) || baja === null || valorDe(baja) >= valorDe(d.cara)) continue;
      if (alto < 0 || valorDe(d.cara) > valorDe(mano[alto].cara)) alto = i;
    }
    return alto >= 0 ? { que: 'bajar', dado: alto, cara: caraBaja(DADOS[mano[alto].tipo].caras) } : { que: cara, nada: true };
  }
  return { que: cara, nada: true };
}

// ================================================================ la partida de 9 rondas
// Lo que el jugador lleva de una ronda a otra («corrida»): sus dados (cada uno con sus caras), su oro, sus objetos y
// sus fichas. Al ganar una ronda cobra oro, elige su premio y pasa por la tienda; si no vence a la rival, se acaba.
export const MONEDAS = { porRonda: 4, porJefa: 8, porJugada: 1 };        // al ganar una ronda: 4 de oro (8 si era la jefa) y 1 más por cada jugada que sobre
export const MAX_DESCARTES = 5;   // lo más que se pueden subir los descartes por ronda con la mejora de la tienda
export const OTRAS_OFERTAS = 1;   // lo que cuesta cambiar las ofertas de la tienda

export function nuevaCorrida() {
  let n = 0;
  return { ronda: 1, monedas: 0, dados: BARAJA.map(base => ({ k: n++, base, caras: [...DADOS[base].caras] })), n, descartes: DESCARTES, turnos: TURNOS, mano: MANO, objetos: [], fichas: [] };
}
// Cuántas jugadas, cuántos descartes y cuántos dados en la mano tiene en cada ronda (con sus objetos).
export const jugadasDe = c => c.turnos + (c.objetos.includes('reloj') ? 1 : 0);
export const descartesDe = c => c.descartes + (c.objetos.includes('ensayo') ? 1 : 0);
export const manoDe = c => c.mano + (c.objetos.includes('bolso') ? 1 : 0);
// El oro que cobra al ganar la ronda: { base, jugadas, jarra, gallina, total }. «sobran»: las jugadas que le quedaron.
export function premioDeRonda(sobran, c, ronda = c.ronda) {
  const base = esJefa(ronda) ? MONEDAS.porJefa : MONEDAS.porRonda, jugadas = MONEDAS.porJugada * Math.max(0, sobran);
  const jarra = c.objetos.includes('jarra') ? PROPINA : 0, gallina = c.objetos.includes('gallina') ? Math.min(GALLINA.tope, Math.floor(c.monedas / GALLINA.cada)) : 0;
  return { base, jugadas, jarra, gallina, total: base + jugadas + jarra + gallina };
}

// COMBINAR: dos dados normales del mismo tamaño se funden en uno del tamaño siguiente, para toda la partida.
// El dado nuevo lleva el palo del primero y las caras de habilidad de los dos (reemplazan sus números más bajos).
export const tallaDe = dado => { const d = DADOS[dado.base]; return d && d.carta ? d.talla : -1; };
export const seCombinan = (a, b) => !!a && !!b && a !== b && tallaDe(a) >= 0 && tallaDe(a) === tallaDe(b) && tallaDe(a) < TALLAS.length - 1;
// Lo que saldría de combinar dos dados: { base, caras } (sin tocar nada), o null si no se pueden combinar.
export function fusionDe(a, b) {
  if (!seCombinan(a, b)) return null;
  const base = DADOS[a.base].palo + TALLAS[tallaDe(a) + 1].lados;
  return { base, caras: [...habilidadesDe(a.caras), ...habilidadesDe(b.caras)].slice(0, TALLAS[tallaDe(a) + 1].ranuras).reduce((caras, h) => ponerCara(caras, h), [...DADOS[base].caras]) };
}
// Combina en la corrida los dados «ka» y «kb» (sus «k»). El nuevo ocupa el sitio del primero. Devuelve el dado nuevo,
// o null (si no se pueden combinar o el saco se quedaría con menos de MIN_SACO dados).
export function combinar(c, ka, kb) {
  const a = c.dados.find(d => d.k === ka), b = c.dados.find(d => d.k === kb), f = fusionDe(a, b);
  if (!f || c.dados.length <= MIN_SACO) return null;
  const nuevo = { k: c.n++, ...f };
  c.dados.splice(c.dados.indexOf(a), 1, nuevo); c.dados.splice(c.dados.indexOf(b), 1);
  return nuevo;
}
// Subir de nivel un dado normal (el regalo del ángel): pasa al tamaño siguiente con su palo y sus caras de habilidad.
export const subeDeNivel = dado => tallaDe(dado) >= 0 && tallaDe(dado) < TALLAS.length - 1;
export function subirNivel(c, k) {
  const d = c.dados.find(x => x.k === k);
  if (!d || !subeDeNivel(d)) return false;
  const base = DADOS[d.base].palo + TALLAS[tallaDe(d) + 1].lados, habs = habilidadesDe(d.caras);
  d.base = base; d.caras = habs.reduce((caras, h) => ponerCara(caras, h), [...DADOS[base].caras]);
  return true;
}
// Un dado nuevo al saco (comprado o regalado). Devuelve el dado.
export function sumarDado(c, base) { const d = { k: c.n++, base, caras: [...DADOS[base].caras] }; c.dados.push(d); return d; }

// ================================================================ el premio de los tres
// Antes de cada ronda (menos la primera), el ángel, el tío Johnny y el diablo ofrecen algo gratis… a cambio de dados
// de mi saco, que elijo yo y que no vuelven («las 3 elecciones de bono te quitan x cantidad de dados al hacerte
// elegir»). Se ve lo que da cada uno antes de elegir, y se puede pasar sin perder nada.
//   el ángel       pide 1 dado · mejora uno de mis dados: le pone una cara de habilidad o lo sube de nivel
//   el tío Johnny  pide 2 dados · un trato: dos fichas y oro, o un dado especial y una ficha
//   el diablo      pide 3 dados · un objeto (si ya no me caben, un dado de 20 caras)
export const PERSONAJES = {
  angel: { nombre: 'Ángel', pide: 1, lema: 'Poco y seguro' },
  johnny: { nombre: 'Tío Johnny', pide: 2, lema: 'Un trato es un trato' },
  diablo: { nombre: 'Diablo', pide: 3, lema: 'Mucho… por mucho' },
};
export const TRATO = { oro: 2, porFicha: 2 };      // el oro del trato de Johnny, y lo que da por cada ficha que no me quepa
// ¿Le puedo pagar? (después de darle sus dados me tienen que quedar MIN_SACO)
export const puedePagar = (c, quien) => c.dados.length - PERSONAJES[quien].pide >= MIN_SACO;
const sorteo = (lista, azar, peso = () => 1) => { let x = azar() * lista.reduce((t, id) => t + peso(id), 0); for (const id of lista) if ((x -= peso(id)) < 0) return id; return lista[lista.length - 1]; };
// Lo que ofrece cada uno (lo sortea el servidor: «azar()» da un número entre 0 y 1):
//   angel   { que: 'cara', cara } · { que: 'nivel' } · { que: 'oro', oro } (si ya no le queda nada que mejorar)
//   johnny  { que: 'fichas', fichas: [a, b], oro } · { que: 'dado', dado, ficha }
//   diablo  { que: 'objeto', objeto } · { que: 'dado', dado } (un dado de 20 caras)
export function ofertasDePremio(c, azar) {
  const conRanura = c.dados.some(d => libresDe(d) > 0), conNivel = c.dados.some(subeDeNivel), fichas = Object.keys(FICHAS);
  const angel = conNivel && (!conRanura || azar() < 0.35) ? { que: 'nivel' } : conRanura ? { que: 'cara', cara: sorteo(Object.keys(HABILIDADES_DE_CARA), azar) } : { que: 'oro', oro: 3 };
  const johnny = azar() < 0.5 ? { que: 'fichas', fichas: [sorteo(fichas, azar), sorteo(fichas, azar)], oro: TRATO.oro } : { que: 'dado', dado: sorteo(DADOS_CON_PODER, azar), ficha: sorteo(fichas, azar) };
  const libres = Object.keys(OBJETOS).filter(o => !c.objetos.includes(o) && seOfrece(c, 'objeto-' + o));
  const diablo = c.objetos.length < MAX_OBJETOS && libres.length ? { que: 'objeto', objeto: sorteo(libres, azar) } : { que: 'dado', dado: sorteo(Object.keys(PALOS), azar) + 20 };
  return { angel, johnny, diablo };
}
// Los dados de mi saco a los que el ángel les puede dar su regalo (sus «k»), sin contar los que le doy.
export function mejorables(c, oferta, pago = []) {
  const quedan = c.dados.filter(d => !pago.includes(d.k));
  return oferta.que === 'cara' ? quedan.filter(d => libresDe(d) > 0).map(d => d.k) : oferta.que === 'nivel' ? quedan.filter(subeDeNivel).map(d => d.k) : null;
}
// ACEPTAR: le doy los dados «pago» (sus «k», tantos como pide) y recibo lo suyo. «k»: el dado que mejora el ángel.
// Devuelve null si no se puede, o lo que pasó: { quien, oferta, pago, dado: el dado mejorado o nuevo (su «k»),
// fichas: las que entraron, oro: el que cobré (con lo de las fichas que no cupieron) }.
export function aceptarPremio(c, quien, oferta, pago, k = null) {
  const p = PERSONAJES[quien];
  if (!p || !oferta || !puedePagar(c, quien) || pago.length !== p.pide || new Set(pago).size !== pago.length || !pago.every(x => c.dados.some(d => d.k === x))) return null;
  const sirven = quien === 'angel' ? mejorables(c, oferta, pago) : null;
  if (sirven && !sirven.includes(k)) return null;
  c.dados = c.dados.filter(d => !pago.includes(d.k));
  const res = { quien, oferta, pago: [...pago], dado: null, fichas: [], oro: 0 };
  const darFicha = f => { if (c.fichas.length < MAX_FICHAS) { c.fichas.push(f); res.fichas.push(f); } else res.oro += TRATO.porFicha; };
  if (oferta.que === 'cara') { const d = c.dados.find(x => x.k === k); d.caras = ponerCara(d.caras, oferta.cara); res.dado = k; }
  else if (oferta.que === 'nivel') { subirNivel(c, k); res.dado = k; }
  else if (oferta.que === 'oro') res.oro += oferta.oro;
  else if (oferta.que === 'fichas') { oferta.fichas.forEach(darFicha); res.oro += oferta.oro; }
  else if (oferta.que === 'dado') { res.dado = sumarDado(c, oferta.dado).k; if (oferta.ficha) darFicha(oferta.ficha); }
  else if (oferta.que === 'objeto') c.objetos.push(oferta.objeto);
  c.monedas += res.oro;
  return res;
}

// ================================================================ la tienda
// Lo que se vende. «clase»: qué es. «pide»: si hay que elegir un dado propio al comprarlo ('ranura': uno normal al que
// le quepa otra cara de habilidad; 'dado': cualquiera; 'tinte': uno normal de otro palo). «peso»: cada cuánto sale
// entre las ofertas. «tope»: cuándo deja de ofrecerse. «seccion»: en qué parte del mostrador va.
export const TIENDA = {};
// Caras de habilidad: reemplazan el número más bajo de un dado normal.
for (const [cara, precio, peso] of [['escudo', 1, 2], ['trebol', 1, 2], ['calavera', 2, 2.5], ['comodin', 2, 3], ['estrella', 3, 3]]) {
  const h = HABILIDADES_DE_CARA[cara];
  TIENDA['cara-' + cara] = { clase: 'cara', seccion: 'dado', cara, precio, peso, pide: 'ranura', nombre: h.nombre, breve: h.breve, icono: cara, tinta: h.tinta };
}
// Dados normales: van al saco (para tener más dados, para combinarlos o para dárselos a los tres). Se venden el de 6 y el de 8.
[1, 2].forEach(talla => {
  const t = TALLAS[talla];
  for (const palo of Object.keys(PALOS)) TIENDA['normal-' + palo + t.lados] = { clase: 'normal', seccion: 'dado', dado: palo + t.lados, precio: t.precio, peso: [0, 0.7, 0.35][talla], nombre: `Dado de ${t.lados}`, breve: `Del 1 al ${t.lados}`, palo };
});
// Dados especiales: van al saco.
for (const [dado, precio] of [['dorado', 3], ['neon', 3], ['electro', 3], ['dulce', 3], ['espejo', 4], ['ladron', 3], ['picante', 3], ['doble', 3]]) {
  TIENDA['dado-' + dado] = { clase: 'dado', seccion: 'dado', dado, precio, peso: 0.9, nombre: DADOS[dado].nombre.replace('Dado ', ''), breve: DADOS[dado].breve };
}
// El tinte: pinta un dado normal de otro palo (para juntar colores).
for (const [palo, p] of Object.entries(PALOS)) {
  TIENDA['tinte-' + palo] = { clase: 'tinte', seccion: 'dado', palo, precio: 1, peso: 0.35, pide: 'tinte', nombre: 'Tinte', breve: `Pinta un dado de ${p.nombre}`, icono: p.icono, tinta: p.tinta };
}
Object.assign(TIENDA, {
  tijera: { clase: 'tijera', seccion: 'dado', precio: 1, peso: 0.8, pide: 'dado', nombre: 'Tijera', breve: 'Saca un dado del saco', icono: 'tijera', tope: c => c.dados.length <= MIN_SACO },
  descarte: { clase: 'mejora', seccion: 'dado', precio: 3, peso: 1, nombre: '+1 descarte', breve: 'En cada ronda', icono: 'cambio', tope: c => c.descartes >= MAX_DESCARTES },
});
// Las fichas: se ofrecen mientras quede sitio para una más.
for (const [id, f] of Object.entries(FICHAS)) {
  TIENDA['ficha-' + id] = { clase: 'ficha', seccion: 'ficha', ficha: id, precio: f.precio, peso: 1, nombre: f.nombre, breve: f.breve, tope: c => c.fichas.length >= MAX_FICHAS };
}
// Los objetos: cada uno se ofrece mientras no se tenga y quede sitio para él. «El rey de los juegos» solo sirve con un
// dado de 20 (es el único que trae J, Q y K): no se ofrece antes.
for (const [id, o] of Object.entries(OBJETOS)) {
  TIENDA['objeto-' + id] = { clase: 'objeto', seccion: 'objeto', objeto: id, precio: o.precio, peso: 1, nombre: o.nombre, breve: o.breve, tope: c => c.objetos.includes(id) || c.objetos.length >= MAX_OBJETOS || (id === 'rey' && !c.dados.some(d => DADOS[d.base].lados === 20)) };
}
// EL MOSTRADOR: lo que enseña la tienda, por secciones: dos objetos, dos fichas y tres dados o mejoras de dados.
export const MOSTRADOR = [['objeto', 2], ['ficha', 2], ['dado', 3]];
export const EN_TIENDA = MOSTRADOR.reduce((n, [, k]) => n + k, 0);
// Lo que cuesta un artículo ahora (con la Membresía, 1 menos; nunca menos de 1) y lo que dan por vender un objeto.
export const precioDe = (c, id) => Math.max(1, TIENDA[id].precio - (c.objetos.includes('membresia') && id !== 'objeto-membresia' ? DESCUENTO : 0));
export const ventaDe = objeto => Math.floor(OBJETOS[objeto].precio / 2);
// Los dados propios sobre los que se puede usar un artículo (sus «k»); null si el artículo no pide elegir un dado.
export function objetivos(c, id) {
  const a = TIENDA[id];
  if (!a.pide) return null;
  return c.dados.filter(d => (a.pide === 'ranura' ? libresDe(d) > 0 : a.pide === 'tinte' ? !!DADOS[d.base].carta && DADOS[d.base].palo !== a.palo : true)).map(d => d.k);
}
// ¿Se puede ofrecer? (queda algo que hacer con él) · ¿Se puede comprar ahora? (además, alcanza el oro)
export function seOfrece(c, id) {
  const a = TIENDA[id], o = objetivos(c, id);
  return !(a.tope && a.tope(c)) && (o === null || o.length > 0);
}
export const puedeComprar = (c, id) => seOfrece(c, id) && c.monedas >= precioDe(c, id);
// Comprar: cobra y aplica el artículo. «k»: el dado elegido, si el artículo lo pide. Devuelve si se pudo.
export function comprar(c, id, k = null) {
  const a = TIENDA[id];
  if (!a || !puedeComprar(c, id)) return false;
  const o = objetivos(c, id), d = o ? c.dados.find(x => x.k === k) : null, cuesta = precioDe(c, id);
  if (o && (!d || !o.includes(k))) return false;
  if (a.clase === 'cara') d.caras = ponerCara(d.caras, a.cara);
  else if (a.clase === 'dado' || a.clase === 'normal') sumarDado(c, a.dado);
  else if (a.clase === 'tijera') c.dados.splice(c.dados.indexOf(d), 1);
  else if (a.clase === 'tinte') d.base = a.palo + DADOS[d.base].lados;
  else if (a.clase === 'objeto') c.objetos.push(a.objeto);
  else if (a.clase === 'ficha') c.fichas.push(a.ficha);
  else if (id === 'descarte') c.descartes++;
  c.monedas -= cuesta;
  return true;
}
// Vender un objeto: deja su sitio libre y devuelve la mitad de lo que costó. Vender una ficha (la del sitio «i»): 1 de oro.
export function vender(c, objeto) {
  const i = c.objetos.indexOf(objeto);
  if (i < 0) return false;
  c.objetos.splice(i, 1); c.monedas += ventaDe(objeto);
  return true;
}
export function venderFicha(c, i) {
  if (!c.fichas[i]) return false;
  c.fichas.splice(i, 1); c.monedas += VENTA_DE_FICHA;
  return true;
}
// Las ofertas de la tienda: una lista con un sitio por cada hueco del mostrador (null si no queda nada que ofrecer
// ahí), sorteadas según su peso entre lo que todavía sirve de algo, sin repetir. Entre los dados siempre hay, si se
// puede, una cara de habilidad. «azar()» da un número entre 0 y 1: en el juego real lo sortea el servidor del local.
export function ofertasDeTienda(c, azar) {
  const elegidas = [];
  for (const [seccion, cuantos] of MOSTRADOR) {
    const posibles = Object.keys(TIENDA).filter(id => TIENDA[id].seccion === seccion && seOfrece(c, id)), mias = [];
    if (seccion === 'dado') { const caras = posibles.filter(id => TIENDA[id].clase === 'cara'); if (caras.length) mias.push(sorteo(caras, azar, id => TIENDA[id].peso)); }
    while (mias.length < cuantos) {
      const quedan = posibles.filter(id => !mias.includes(id));
      if (!quedan.length) break;
      mias.push(sorteo(quedan, azar, id => TIENDA[id].peso));
    }
    while (mias.length < cuantos) mias.push(null);
    elegidas.push(...mias);
  }
  return elegidas;
}
