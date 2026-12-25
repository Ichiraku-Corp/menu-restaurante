// Las reglas del juego, sin dibujos: qué caras tiene cada dado, cuánto vale una jugada, lo que juega la rival, la
// partida de 10 rondas, la tienda y los objetos. Es lo que usaría el servidor del local para decidir y contar cada tiro;
// en esta prueba lo usa el servidor de mentira.
//
//  EL RETO (ideas de Edgar, 24/12/2026): «elimina la cinta. y en su lugar, ahora Imo inicialmente juega una cantidad de
//  dados normales y de combo… nosotros deberemos con 5 jugadas de dados igualar y superar esa puntuación». «Podemos
//  jugar manos de hasta 5 dados, pero cada jugada, Imo suelta un dado extra». Después: «noté que Imo tenía varias
//  combinaciones de dados en la mesa. Quiero que ahora se me permita seleccionar a cuál de todas atacaré, y sí, es solo
//  una. Y si aún es más fuerte que la siguiente, también la destruye y hace combo, y me permite lanzar un dado más. Si
//  también la destruye, 2 dados más, y si también se destruye esa, 3 dados más y así».
//     · Al empezar la ronda, la rival JUEGA PRIMERO: pone en la mesa varias COMBINACIONES, en fila. Cada una vale lo
//       que suman sus dados con su combo, y ese número va encima de ella.
//     · El jugador tiene 5 JUGADAS para ROMPERLAS TODAS. En cada jugada lanza de 1 a 5 dados de su mano contra UNA
//       combinación, la que él elija. Lo que vale su jugada es su FUERZA: si iguala o supera lo que vale esa
//       combinación, la rompe. Si no alcanza, no pasa nada: la jugada se gasta.
//     · EL COMBO: lo que sobra (la fuerza menos lo que valía) sigue con LA DE AL LADO, la siguiente hacia la derecha
//       (después de la última va la primera). Si también la rompe, es un combo y recibe DADOS DE REGALO: sale 1 dado de
//       su saco, se lanza en el acto y se suma a lo que sobra para atacar a la siguiente; si esa también cae, salen 2
//       dados; después 3… (hasta 5). Lo que sobre al final se pierde.
//     · Si rompe la última combinación, gana la ronda en el acto (y cobra más monedas cuantas más jugadas le sobren).
//       Si se le acaban las jugadas y queda alguna en pie, se acaba la partida.
//
//  LOS DADOS SUBEN DE NIVEL (Edgar, 24/12/2026): «los dados pueden subirse de nivel desde la mano, combinándose. Desde
//  dados de 4 caras hasta el de 20 caras. Se combinan desde la mano, pero se quedan así para siempre. Si un dado d6 se
//  combina con otro d6, el resultado da un d8; 2 d8 dan un d20… Un d6 siempre normalmente tiene del 1 al 6, un d8 tiene
//  del 1 al 8, así que para llegar a usar jugadas altas de póker deben de ser d20. J, K, Q y A salen solo en dados D20.
//  La mano del jugador ahora es de hasta 8 dados».
//     · Se empieza con 12 dados de 4 caras (del 1 al 4), 3 de cada palo. La mano es de 8 dados; se lanzan hasta 5.
//     · COMBINAR: dos dados del mismo tamaño de mi mano se funden en uno del tamaño siguiente (4 → 6 → 8 → 20), para
//       toda la partida. El dado nuevo llega mostrando su número más alto y lleva el palo del primero que elegí. Sus
//       caras de habilidad pasan al dado nuevo. Se puede combinar una vez en cada jugada.
//     · El de 6 trae del 1 al 6; el de 8, del 1 al 8; el de 20 es el de póker: del 2 al 10, J, Q, K y A (las altas,
//       dos veces). J, Q y K valen 10; la A vale 11.
//
//  LA CUENTA: una jugada vale lo que suman sus dados, y su COMBO multiplica los dados que lo forman (cuenta el combo que
//  más suma): dos iguales valen ×2; tres o más iguales, ×3; una escalera (3 o más seguidos) o un color (3 o más del
//  mismo palo), ×2; una escalera de color, ×3. Así un combo vale más cuanto más altos son sus dados, y subir un dado
//  de nivel hace más fuerte la jugada. Si salió estrella, todo ×2.
//
//  LOS DADOS NEGATIVOS (Edgar, 24/12/2026): «introduce al juego los dados negativos. Ahora, Imo no siempre juega para
//  reforzar, también juega cosas para alterar tu mano, o restarle puntos a tu siguiente jugada. Acá le daremos utilidad
//  a los dados de escudo: si se tienen en la mano, reaccionan a estos dados negativos y cancelan su efecto. Ella también
//  puede tenerlos en sus jugadas».
//     · Después de cada jugada mía, la rival JUEGA: o REFUERZA (suelta un dado más sobre la combinación que tenía
//       marcada; si ya no está, no refuerza) o lanza un DADO NEGATIVO. Lo que va a hacer se ve antes de que yo juegue.
//     · El dado negativo cae sobre mi mano siguiente y hace lo que muestre: «−N» le resta puntos a mi siguiente
//       jugada; el candado bloquea un dado (no se puede lanzar en esa jugada); la flecha baja mi dado más alto a su
//       número más bajo; la equis saca un dado de mi mano (vuelve al saco).
//     · EL ESCUDO: si lo lanzo en mi jugada, la rival no juega después de esa jugada. Si lo tengo en la mano cuando
//       llega un dado negativo, salta, lo para y se gasta (vuelve al saco). Un escudo en una combinación de la rival
//       para el primer poder que yo use contra ella (calavera, ladrón o fuego), y también se gasta.
//
//  LOS OBJETOS (Edgar, 24/12/2026): son los dibujos en pixel de la tienda del local (assets/objetos/obj-N.png), con su
//  mismo nombre y un efecto nuevo para este juego. Se compran en la tienda, caben 5 y se ven sobre el botón de lanzar.
//  La rival trae los suyos, al azar, a partir de la ronda 3.
//
//  LA PARTIDA SON 10 RONDAS. Al ganar una ronda se cobran monedas y se pasa por la TIENDA: más dados, caras de
//  habilidad (reemplazan el número más bajo de un dado), dados especiales, objetos y otras mejoras.
//
//  0. Los dados de la mano ya muestran lo que valen (sale al azar cuando llegan a la mano) y se lanzan con ese resultado.
//     Si no te gustan: GIRAR los lanza otra vez en la mano (2 giros por ronda) y DESCARTAR los saca y trae otros del
//     saco (2 descartes por ronda). Al empezar cada jugada, todo lo usado y lo descartado vuelve al saco.
//  1. LOS PODERES. Los que van contra la rival actúan sobre LA COMBINACIÓN QUE ATACO, antes del golpe:
//       estrella   la jugada vale el doble                      comodín   copia mi dado más alto de la jugada
//       trébol     relanza mis dados flojos (1 y 2)             escudo    frena a la rival / para un dado negativo
//       calavera   rompe el dado más alto de la combinación que ataco: vale menos
//       espejo     vale lo que su dado más alto                 ladrón    roba su dado más bajo: se le resta y se me suma
//       fuego      quema su combo (pierde esos puntos)          dulce     me devuelve un giro
//       crítico    el rayo vale 20       picante   nunca menos de 3       doble   números dobles

export const RONDAS = 10;       // cuántas rondas tiene una partida
export const TURNOS = 5;        // cuántas JUGADAS tiene el jugador en cada ronda para romper todas las combinaciones de la rival
export const MANO = 8;          // cuántos dados caben en la mano («la mano del jugador ahora es de hasta 8 dados»)
export const MAX_TIRO = 5;      // cuántos dados se pueden lanzar en una jugada («manos de hasta 5 dados»)
export const GIROS = 2;         // cuántas veces por ronda se pueden GIRAR dados: se lanzan otra vez en la mano (1 por uso, sean 1 o 5 dados)
export const DESCARTES = 2;     // cuántas veces por ronda se pueden DESCARTAR dados: salen de la mano y llegan otros del saco (1 por uso)
export const COMBINA = 1;       // cuántas veces se puede COMBINAR en cada jugada (dos dados iguales de tamaño → uno del tamaño siguiente)
export const RESPUESTA = 1;     // cuántos dados juega la rival después de cada jugada («cada jugada, Imo suelta un dado extra»)
export const MAX_REGALO = 5;    // lo más que se lanza de regalo de una vez en un combo (1 dado, después 2, 3… «y así», hasta una jugada entera)

// Las habilidades de las rivales. La de Imo es el Lag: lo trae su objeto «Mando de Imo» (ver OBJETOS_RIVAL).
export const HABILIDADES = {
  lag: {
    nombre: 'Lag', marca: '−1', corto: '−1 a un dado tuyo', breve: 'Un dado tuyo vale 1 menos',
    texto: 'Lag: en cada jugada, un dado de tu mano queda marcado con «−1» y vale 1 menos si lo lanzas en esa jugada.',
    regla: 'Lag: en cada jugada marca un dado tuyo con «−1»: vale 1 menos si lo lanzas.',      // para la hoja de reglas, más corto
  },
};

// Los palos. Van en cuatro colores, para distinguirlos de un vistazo: tres dados con la tinta del mismo color son
// «color». «icono»: su símbolo (en iconos.js).
export const PALOS = {
  picas: { nombre: 'picas', icono: 'pica', tinta: '#1B2D6B' },
  corazones: { nombre: 'corazones', icono: 'corazon', tinta: '#D0307E' },
  diamantes: { nombre: 'diamantes', icono: 'diamante', tinta: '#1E8AD0' },
  treboles: { nombre: 'tréboles', icono: 'trebolPalo', tinta: '#1E9450' },
};
// Las letras del dado de 20 y lo que valen en la suma. El rayo del dado crítico vale 20; un comodín solo, 10.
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
const hasta = n => Array.from({ length: n }, (_, i) => i + 1);
const CREMA = '#FAF6F0', DE_RIVAL = '#FFE28A';
export const DADOS = {
  // --- los dados de símbolo de las primeras pruebas (hoy no están en ningún saco) ---
  calavera: {
    nombre: 'Dado calavera', forma: 'diamante', caras: [2, 'calavera', 6, 4, 4, 6, 'calavera', 2], muestra: 'calavera',
    color: { cuerpo: '#2b1d4e', tinta: '#FAF6F0' }, corto: 'Sale 2, 4, 6 o calavera.',
    ayuda: 'Dado calavera: le sale 2, 4, 6… o calavera (1 de cada 4 veces).',
  },
  moneda: {
    nombre: 'Dado moneda', forma: 'cubo', caras: ['estrella', 'nada', 'estrella', 'nada', 'estrella', 'nada'], muestra: 'estrella',
    color: { cuerpo: '#F38C32', tinta: '#FFF6D6' }, corto: 'La mitad de las veces sale estrella: tu suma vale el doble.',
    ayuda: 'Dado moneda: la mitad de las veces le sale estrella. Con estrella, la suma de tus otros dados vale el doble.',
  },
  trebol: {
    nombre: 'Dado verde', forma: 'cubo', caras: ['trebol', 'trebol', 6, 12, 8, 10], muestra: 'trebol',
    color: { cuerpo: '#2FA866', tinta: '#F4FFF0' }, corto: 'Sale 6, 8, 10, 12 o trébol: tus dados flojos se lanzan otra vez.',
    ayuda: 'Dado verde: le sale 6, 8, 10, 12 o trébol. Si lo lanzas con trébol, tus dados flojos se lanzan otra vez.',
  },
  escudo: {
    nombre: 'Dado escudo', forma: 'cubo', caras: ['escudo', 'nada', 'escudo', 'nada', 'escudo', 'nada'], muestra: 'escudo',
    color: { cuerpo: '#2FB2E8', tinta: '#ffffff' }, corto: 'La mitad de las veces sale escudo.',
    ayuda: 'Dado escudo: la mitad de las veces le sale escudo.',
  },
  // --- los dados especiales: los siete dados con poder (se compran en la tienda; no se combinan) ---
  // «icono»: su marca, en la esquina de cada cara con número. «poder»: además de sumar su número, hace algo al lanzarlo.
  // «corto»: su texto para la hoja de reglas. «breve»: lo mismo en cuatro o cinco palabras, para la pantalla de juego
  // (Edgar pidió poco texto: el juego se entiende viendo lo que hacen los dados). Sus números van del 1 al 8, a la par
  // de los dados de 6 y de 8 caras.
  espejo: {
    nombre: 'Dado espejo', forma: 'cubo', caras: ['espejo', 'espejo', 'espejo', 'espejo', 'espejo', 'espejo'], muestra: 'espejo',
    color: { cuerpo: '#E3ECF7', tinta: '#2A7FB8' }, breve: 'Copia el mejor dado que atacas', corto: 'Vale lo que el dado más alto de la combinación que atacas.',
    ayuda: 'Dado espejo: vale lo mismo que el dado más alto de la combinación que atacas (copia su número, no su palo).',
  },
  ladron: {
    nombre: 'Dado ladrón', forma: 'cubo', caras: [1, 6, 2, 5, 3, 4], muestra: 5, icono: 'ladron', poder: 'ladron',
    color: { cuerpo: '#23242E', tinta: '#FFC928' }, breve: 'Roba el dado más bajo que atacas', corto: 'Roba el dado más bajo de la combinación que atacas: se le resta a ella y se te suma a ti.',
    ayuda: 'Dado ladrón: suma su número (del 1 al 6) y roba el dado más bajo de la combinación que atacas: lo que valía se le resta a ella y se te suma a ti.',
  },
  dulce: {
    nombre: 'Dado dulce', forma: 'cubo', caras: [1, 6, 2, 5, 3, 4], muestra: 4, icono: 'dulce', poder: 'dulce',
    color: { cuerpo: '#F7A8C8', tinta: '#8E2C5C' }, breve: 'Te devuelve 1 giro', corto: 'Al lanzarlo recuperas 1 giro.',
    ayuda: 'Dado dulce: suma su número (del 1 al 6) y te devuelve 1 giro.',
  },
  fuego: {
    nombre: 'Dado fuego', forma: 'cubo', caras: [1, 6, 2, 5, 3, 4], muestra: 6, icono: 'fuego', poder: 'fuego',
    color: { cuerpo: '#E5392B', tinta: '#FFE082' }, breve: 'Quema el combo que atacas', corto: 'Quema el combo de la combinación que atacas: pierde esos puntos.',
    ayuda: 'Dado fuego: suma su número (del 1 al 6) y quema el combo de la combinación que atacas: pierde los puntos de ese combo.',
  },
  // Un dado de 20 caras: tres veces cada número del 1 al 6 y dos rayos (1 de cada 10 tiros). El rayo vale 20.
  critico: {
    nombre: 'Dado crítico', forma: 'd20', caras: [1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 'rayo', 'rayo'], muestra: 'rayo',
    color: { cuerpo: '#EA5BA6', tinta: '#ffffff' }, breve: 'El rayo vale 20', corto: `20 caras. Casi siempre saca del 1 al 6; el rayo vale ${RAYO}.`,
    ayuda: `Dado crítico: un dado de 20 caras. Casi siempre saca un número del 1 al 6; 1 de cada 10 veces saca el rayo, que vale ${RAYO}.`,
  },
  picante: {
    nombre: 'Dado picante', forma: 'cubo', caras: [3, 6, 4, 5, 4, 5], muestra: 6, icono: 'picante',
    color: { cuerpo: '#8E1B2E', tinta: '#FFE9D6' }, breve: 'Nunca menos de 3', corto: 'Nunca saca menos de 3.',
    ayuda: 'Dado picante: nunca saca menos de 3. Sus caras son 3, 4, 4, 5, 5 y 6.',
  },
  // Un dado de 4 caras que se lee en la punta de arriba; sus números ya vienen dobles.
  doble: {
    nombre: 'Dado doble', forma: 'd4', caras: [2, 4, 6, 8], muestra: 8,
    color: { cuerpo: '#FFC928', tinta: '#18244f' }, emblema: '×2', breve: 'Números dobles', corto: '4 caras con números dobles: 2, 4, 6 y 8.',
    ayuda: 'Dado doble: un dado de 4 caras con los números ya dobles: 2, 4, 6 y 8.',
  },
  // EL DADO NEGATIVO de la rival: cae sobre mi mano y hace lo que muestre. «−N» le resta N a mi siguiente jugada; el
  // candado bloquea un dado; la flecha baja mi dado más alto a su número más bajo; la equis saca un dado de mi mano.
  // (Cuánto resta cambia con la ronda: ver «negativoDe» más abajo.)
  negativo: {
    nombre: 'Dado negativo', forma: 'cubo', caras: ['−2', '−3', '−4', 'candado', 'bajar', 'fuera'], muestra: 'candado',
    color: { cuerpo: '#2A1038', tinta: '#FF7AC0' }, colorRival: { cuerpo: '#2A1038', tinta: '#FF7AC0' }, breve: 'Te resta puntos o altera tu mano',
    corto: 'Lo lanza la rival: te resta puntos o altera tu mano.',
  },
  // Otros dados de las primeras pruebas (hoy no están en ningún saco).
  d6: { nombre: 'Dado normal', forma: 'cubo', caras: [1, 6, 2, 5, 3, 4], muestra: 6, corto: 'Suma el número que muestra.', ayuda: 'Dado normal: suma el número que muestra, del 1 al 6.' },
  d4: { nombre: 'Dado de 4', forma: 'd4', caras: hasta(4), muestra: 4, ayuda: 'Dado de 4 caras: suma del 1 al 4.' },
  d8: { nombre: 'Dado de 8', forma: 'd8', caras: hasta(8), muestra: 8, ayuda: 'Dado de 8 caras: suma del 1 al 8.' },
  d20: { nombre: 'Dado de 20', forma: 'd20', caras: hasta(20), muestra: 20, ayuda: 'Dado de 20 caras: suma del 1 al 20.' },
};
// --- LOS DADOS NORMALES: cuatro tamaños («talla»), cada uno en los cuatro palos ---
//     de 4:  1, 2, 3 y 4                      de 6:  del 1 al 6
//     de 8:  del 1 al 8                       de 20: 2 al 10, J, Q, K, A y, otra vez, 8, 9, 10, J, Q, K y A
// «ranuras»: cuántas de sus caras se pueden cambiar por una cara de habilidad (siempre las de número más bajo).
// «precio»: lo que cuesta uno en la tienda (el de 20 no se vende: se llega a él combinando).
export const TALLAS = [
  { lados: 4, forma: 'd4', caras: [1, 2, 3, 4], ranuras: 1, precio: 1 },
  { lados: 6, forma: 'cubo', caras: [1, 6, 2, 5, 3, 4], ranuras: 2, precio: 2 },
  { lados: 8, forma: 'diamante', caras: [1, 2, 3, 4, 5, 6, 7, 8], ranuras: 4, precio: 4 },
  { lados: 20, forma: 'd20', caras: [2, 3, 4, 5, 6, 7, 8, 9, 10, 'J', 'Q', 'K', 'A', 8, 9, 10, 'J', 'Q', 'K', 'A'], ranuras: 8, precio: 8 },
];
// Las caras de habilidad: reemplazan el número más bajo de un dado normal (se compran en la tienda).
// «corto»: lo que hace, en una frase (sale un momento al tocar el dado). «breve»: lo mismo en tres o cuatro palabras.
export const HUECO = 'hueco';        // (de las versiones anteriores: una cara vacía. Hoy ningún dado la trae)
export const HABILIDADES_DE_CARA = {
  escudo: { nombre: 'Escudo', corto: 'Lanzado, frena a la rival. En tu mano, para un dado negativo.', breve: 'Frena a la rival o para un dado negativo', tinta: '#1E8AD0' },
  trebol: { nombre: 'Trébol', corto: 'Tus dados flojos (1 y 2) se lanzan otra vez.', breve: 'Relanza tus dados flojos', tinta: '#1E9450' },
  estrella: { nombre: 'Estrella', corto: 'Tu jugada vale el doble.', breve: 'Tu jugada ×2', tinta: '#E07A12' },
  calavera: { nombre: 'Calavera', corto: 'Rompe el dado más alto de la combinación que atacas.', breve: 'Rompe el mejor dado que atacas', tinta: '#4B2A86' },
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
// La baraja con la que se empieza: 12 dados de 4 caras, 3 de cada palo.
export const BARAJA = Object.keys(PALOS).flatMap(palo => [palo + 4, palo + 4, palo + 4]);
// Un dado con caras propias (los del jugador cambian en la tienda; los de la rival, con la ronda): se apunta con un
// nombre nuevo y hereda todo lo demás de su dado de origen («base»).
export function definir(id, base, caras) {
  const origen = DADOS[base];
  DADOS[id] = { ...origen, caras: [...caras], base: origen.base || base };
  return id;
}
// El palo de un dado ya lanzado: el de su dado, si salió un número o una letra (las caras de habilidad y los especiales no tienen palo).
export const paloDe = (tipo, cara) => { const d = DADOS[tipo]; return d && d.palo && esNumero(cara) ? d.palo : null; };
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

// El saco del jugador al empezar la partida. Lo demás se compra en la tienda o se consigue combinando.
export const SACO_BASE = [...BARAJA];
export const DADOS_CON_PODER = ['espejo', 'ladron', 'dulce', 'fuego', 'critico', 'picante', 'doble'];      // los 7 dados especiales

// La marca por la que se reconoce un dado: su símbolo (o un texto corto). Los normales, su palo.
export const emblema = id => { const d = DADOS[id]; return d.emblema || d.icono || (typeof d.muestra === 'string' ? d.muestra : null); };

// Cómo se dice cada cara en un texto.
export const NOMBRES = { calavera: 'calavera', estrella: 'estrella', trebol: 'trébol', escudo: 'escudo', nada: 'nada', hueco: 'hueco', espejo: 'espejo', rayo: 'rayo', comodin: 'comodín', candado: 'candado', bajar: 'flecha', fuera: 'equis' };
export const decir = cara => (esNumero(cara) ? String(cara) : NOMBRES[cara] || String(cara));

// LOS COMBOS que se pueden armar con los dados de una jugada, del mejor al más sencillo. Un combo MULTIPLICA los dados
// que lo forman («por»); los demás dados de la jugada suman lo suyo. En una jugada cuenta solo un combo: el que más suma.
//   par            2 iguales: esos dos valen ×2                 doble par     2 pares: los cuatro valen ×2
//   trío           3 iguales: valen ×3                          póker         4 o más iguales: valen ×3
//   full           un trío (×3) y un par (×2)                   escalera      3 o más seguidos: valen ×2
//   color          3 o más del mismo palo: valen ×2             escalera de color   3 o más seguidos del mismo palo: ×3
// Para «iguales» y «seguidos» cuenta la carta, no lo que vale: J, Q y K valen 10 pero no son iguales entre sí.
// «ejemplo»: para la hoja de reglas.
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
// letra), palo: su palo o null, vale: lo que vale en la suma }; las que no valen un número no cuentan.
// «por»: lo que cambian los objetos: { par: 3 } hace que el par (y el doble par, y el par del full) multiplique ×3;
// { trio: 4 }, que el trío, el póker y el trío del full multipliquen ×4; { todas: 2 } dobla lo que suma cualquier combo
// (el Pase de arcade de la rival).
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
  // el color: todos los dados del palo que más suma; la escalera: la racha que más suma (y lo mismo dentro de un palo)
  const porPalo = new Map();
  for (const x of c) if (x.palo) { if (!porPalo.has(x.palo)) porPalo.set(x.palo, []); porPalo.get(x.palo).push(x); }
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

// Un dado flojo: muestra un 1 o un 2 (o nada). Son los que relanza el trébol.
// «pan»: con el objeto «Dado de pan» los 1 valen 4, así que ya no son flojos.
export const SE_RELANZA = 2;
export const esFloja = (cara, pan = false) => cara === 'nada' || cara === HUECO || (esNumero(cara) && valorDe(cara) <= SE_RELANZA && !(pan && cara === 1));
// Con un trébol a la vista se lanzan otra vez (una sola vez) los dados flojos. Devuelve cuáles.
export function aRelanzar(caras, pan = false) {
  if (!caras.includes('trebol')) return [];
  return caras.map((c, i) => (c !== 'nada' && esFloja(c, pan) ? i : -1)).filter(i => i >= 0);
}

// Lo más alto que valen unos dados ya lanzados (el rayo cuenta 20; un comodín solo, 10).
export function masAlto(caras) {
  const n = caras.map(valorDe).filter(v => v !== null);
  return n.length ? Math.max(...n) : caras.includes('comodin') ? COMODIN_SOLO : 0;
}
// Los poderes de los dados que se lanzaron en una jugada (actúan antes del golpe): ladrón, fuego y dulce.
export const poderes = tipos => [...new Set(tipos.map(t => DADOS[t] && DADOS[t].poder).filter(Boolean))];

// Lo que vale, de qué palo es y qué carta es («rango») cada dado lanzado:
//   · un número o una letra vale lo suyo (J, Q y K, 10; la A, 11), menos lo que le quite la habilidad de la rival
//     (nunca menos de 0); sigue siendo la misma carta para los combos, y lleva el palo de su dado;
//   · el rayo vale 20; el espejo, lo que copia («copia»: el dado más alto de la combinación que ataco; si no hay, no
//     vale nada) y no tiene palo;
//   · el comodín copia mi dado más alto de esa jugada (si dos valen lo mismo, la carta más alta), con su valor, su
//     carta y su palo; si va solo, vale 10.
// «con»: los objetos del jugador que cambian lo que vale un dado ({ rey, sol, luna, pan }, ver OBJETOS). «mas» dice
// cuánto le sumaron a cada dado (para enseñarlo).
export const ROJOS = ['corazones', 'diamantes'], NEGROS = ['picas', 'treboles'];
export const REY = 15, ASTRO = 1, PAN = 4, CALCULABOT = 3;
export function cartas(tipos, caras, menos = [], copia = 0, con = null) {
  const v = [], p = [], r = [], mas = [];
  const suma = (rango, palo) => (!con ? 0 : (con.rey && (rango === 'J' || rango === 'Q' || rango === 'K') ? REY - 10 : 0) + (con.pan && rango === 1 ? PAN - 1 : 0) + (con.sol && ROJOS.includes(palo) ? ASTRO : 0) + (con.luna && NEGROS.includes(palo) ? ASTRO : 0));
  caras.forEach((c, i) => {
    if (esNumero(c)) { const palo = paloDe(tipos[i], c), e = suma(c, palo); v.push(Math.max(0, valorDe(c) - (menos[i] || 0)) + e); r.push(c); p.push(palo); mas.push(e); }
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
// Lo mismo, solo los valores (sin palos ni cartas).
export const valores = (caras, menos = [], copia = 0) => cartas([], caras, menos, copia).valores;

// La cuenta de unos dados ya lanzados. «palos» y «rangos»: el palo y la carta de cada dado (para los combos); sin
// «rangos», cada número es su propia carta. «por»: lo que cambian los objetos en los combos (ver «jugada»).
export function contar(valen, palos = [], rangos = null, por = null) {
  const suma = valen.reduce((s, n) => s + (typeof n === 'number' ? n : 0), 0), doble = valen.includes('estrella');
  const j = jugada(valen.map((n, i) => ({ vale: n, palo: palos[i] || null, rango: rangos ? rangos[i] : typeof n === 'number' ? n : null })), por);
  const bono = j ? j.bono : 0;
  return {
    suma, jugada: j, bono, doble, total: (suma + bono) * (doble ? 2 : 1),
    calaveras: valen.filter(c => c === 'calavera').length,      // cada calavera rompe el dado más alto de la combinación que ataco
    escudos: valen.filter(c => c === 'escudo').length,          // con un escudo lanzado, la rival no juega después de esta jugada
  };
}

// ================================================================ los objetos
// Son los dibujos en pixel de la tienda del local (assets/objetos/obj-N.png → web/arte/objetos/), con su mismo nombre
// y un efecto nuevo para este juego (Edgar, 24/12/2026). «n»: qué dibujo es. «breve»: lo que hace, en pocas palabras.
// Los del jugador se compran en la tienda («precio») y caben MAX_OBJETOS. «activo»: no actúa solo: se toca para usarlo.
export const MAX_OBJETOS = 5;
export const GALLETAS = 10, PROPINA = 2, DESCUENTO = 1;
export const OBJETOS = {
  calculabot: { n: 37, nombre: 'Calculabot', breve: `Tu primer dado vale ×${CALCULABOT}`, precio: 8 },
  trebol: { n: 71, nombre: 'Dado de la suerte', breve: '+1 moneda por cada dado de tréboles que lances', precio: 5 },      // Edgar eligió este dibujo (el «Dado d20» de la tienda del local)
  mochi: { n: 64, nombre: 'Señorita mochi', breve: 'Una vez por ronda: cambia 1 dado tuyo por 2 de la rival', precio: 6, activo: true },
  despertador: { n: 59, nombre: 'Despertador', breve: 'Tu primera jugada de la ronda vale ×2', precio: 6 },
  rey: { n: 53, nombre: 'El rey de los juegos', breve: `J, Q y K valen ${REY}`, precio: 4 },
  sol: { n: 56, nombre: 'El sol', breve: `Corazones y diamantes valen +${ASTRO}`, precio: 4 },
  luna: { n: 57, nombre: 'La luna', breve: `Picas y tréboles valen +${ASTRO}`, precio: 4 },
  pan: { n: 70, nombre: 'Dado de pan', breve: `Tus 1 valen ${PAN}`, precio: 3 },
  par: { n: 45, nombre: 'Par', breve: 'Tus pares valen ×3, no ×2', precio: 3 },
  trio: { n: 46, nombre: 'Trío', breve: 'Tus tríos y pókers valen ×4, no ×3', precio: 4 },
  reloj: { n: 60, nombre: 'Reloj de arena', breve: '+1 jugada en cada ronda', precio: 5 },
  extintor: { n: 77, nombre: 'Extintor', breve: 'Apaga la primera jugada de la rival en cada ronda', precio: 3 },
  galletas: { n: 65, nombre: 'Tarro de galletas', breve: `Tu primera jugada de la ronda vale ${GALLETAS} más`, precio: 3 },
  jarra: { n: 67, nombre: 'Jarra de propinas', breve: `+${PROPINA} monedas al ganar la ronda`, precio: 4 },
  membresia: { n: 73, nombre: 'Membresía', breve: `Todo en la tienda cuesta ${DESCUENTO} menos`, precio: 4 },
};
// Los de la rival («para resistir y atacar nuestras jugadas»). Desde la ronda que diga su nivel trae siempre el suyo
// («fijos», en rival.js) y, además, algunos de estos al azar. Se ven junto a su nombre.
export const OBJETOS_RIVAL = {
  mando: { n: 40, nombre: 'Mando de Imo', breve: 'Lag: un dado tuyo vale 1 menos en cada jugada' },
  control: { n: 23, nombre: 'Control de consola', breve: 'Juega 2 dados cada vez, no 1' },
  pase: { n: 18, nombre: 'Pase de arcade', breve: 'Sus combos valen el doble' },
  omamori: { n: 19, nombre: 'Omamori de la suerte', breve: 'Su dado más alto no se puede romper, robar ni cambiar' },
  paraguas: { n: 14, nombre: 'Paraguas', breve: 'Para tu primer poder de la ronda contra sus dados' },
  segunda: { n: 15, nombre: 'Segunda oportunidad', breve: 'Cuando le rompes la última combinación, pone otra' },
};
// Lo que cambian los objetos del jugador en los combos.
const porDe = tiene => ((tiene.par || tiene.trio) ? { ...(tiene.par ? { par: 3 } : {}), ...(tiene.trio ? { trio: 4 } : {}) } : null);
const tengo = objetos => Object.fromEntries((objetos || []).map(o => [o, true]));

// MI JUGADA, entera: lo que vale cada dado, la suma, el combo, por cuánto se multiplica y lo que hace además.
//   dados   [{ tipo, cara, menos }] en el orden en que los elegí (el primero es «el primer dado lanzado»)
//   con     { objetos: los que llevo, copia: el dado más alto de la combinación que ataco (para mis espejos), primera:
//             si es mi primera jugada de la ronda, resta: lo que me quita el dado negativo de la rival, regalo: son
//             dados de regalo de un combo (no cuentan el Calculabot, el Despertador, las galletas ni la resta) }
// Devuelve lo de «cartas» y lo de «contar» y, además: «triple» (qué dado triplicó el Calculabot, o −1), «veces» (por
// cuánto se multiplica todo: la estrella ×2 y el Despertador ×2), «galletas» y «resta» (lo que se suma y se quita al
// final), «total» (la fuerza de la jugada, nunca menos de 0), «monedas» (las del Dado de la suerte) y «poderes» (los de
// los dados especiales lanzados: ladrón, fuego y dulce).
export function cuentaDeJugada(dados, con = {}) {
  const tiene = tengo(con.objetos), tipos = dados.map(d => d.tipo), principal = !con.regalo;
  const c = cartas(tipos, dados.map(d => d.cara), dados.map(d => d.menos || 0), con.copia || 0, tiene);
  let triple = -1;
  if (tiene.calculabot && principal) { triple = c.valores.findIndex(x => typeof x === 'number'); if (triple >= 0) c.valores[triple] *= CALCULABOT; }
  const k = contar(c.valores, c.palos, c.rangos, porDe(tiene));
  const veces = (k.doble ? 2 : 1) * (tiene.despertador && con.primera && principal ? 2 : 1);
  const galletas = tiene.galletas && con.primera && principal ? GALLETAS : 0, bruto = (k.suma + k.bono) * veces + galletas, resta = principal ? Math.min(bruto, Math.max(0, con.resta || 0)) : 0;
  return { ...c, ...k, triple, veces, galletas, resta, total: bruto - resta, monedas: tiene.trebol ? c.palos.filter(x => x === 'treboles').length : 0, poderes: poderes(tipos) };
}

// ================================================================ lo que juega la rival: su «tablero»
// Al empezar la ronda la rival pone en la mesa varias COMBINACIONES, en fila: grupos de dados. Cada una se cuenta como
// una jugada: lo que suman sus dados + su combo y, si tiene una estrella, todo ×2. Ese número va encima de ella.
// Un tablero es { grupos: [{ dados: [dado…], quemado, rota }], plan, pase, paraguas, segunda }:
//   dado      { base, caras, cara, vale, palo, rango, fuera, protegido, refuerzo, mio }: «vale», «palo» y «rango» salen
//             de «cartas»; «fuera»: ya no cuenta (una calavera lo rompió, un ladrón lo robó, se lo llevó la Señorita
//             mochi o era un escudo que ya se gastó); «protegido»: su Omamori lo cuida (no se puede romper, robar ni
//             cambiar); «refuerzo»: llegó después, a reforzar; «mio»: era mío (lo dejó ahí la Señorita mochi)
//   quemado   la combinación perdió su combo (el fuego)
//   rota      la rompí: ya no está en la mesa (su sitio en la fila se queda vacío)
//   plan      lo que la rival va a hacer después de mi jugada: { que: 'refuerzo', grupo } o { que: 'negativo' }
//   pase      sus combos valen el doble (su objeto «Pase de arcade»)
//   paraguas  le queda el paraguas: mi próximo poder contra sus dados no le hace nada
//   segunda   le queda la segunda oportunidad: cuando le rompa la última combinación, pone otra
// Si una combinación pierde un dado, su combo se vuelve a mirar con los que quedan.
export function dadoDeMesa(base, caras, cara) {
  const c = cartas([base], [cara]);
  return { base, caras, cara, vale: c.valores[0], palo: c.palos[0], rango: c.rangos[0], fuera: false };
}
export function cuentaDeGrupo(g, t = null) {
  const en = g.dados.filter(d => !d.fuera), c = contar(en.map(d => d.vale), en.map(d => d.palo), en.map(d => d.rango), t && t.pase ? { todas: 2 } : null);
  const bono = g.quemado ? 0 : c.bono, j = g.quemado || !c.jugada ? null : { ...c.jugada, cuales: c.jugada.cuales.map(i => g.dados.indexOf(en[i])) };
  return { suma: c.suma, jugada: j, bono, doble: c.doble, total: (c.suma + bono) * (c.doble ? 2 : 1) };
}
// Lo que vale una combinación (0 si ya está rota) y las que siguen en pie (sus sitios en la fila).
export const valeGrupo = (t, i) => (t.grupos[i] && !t.grupos[i].rota ? cuentaDeGrupo(t.grupos[i], t).total : 0);
export const gruposEnPie = t => t.grupos.map((g, i) => (g.rota ? -1 : i)).filter(i => i >= 0);
export const totalDeTablero = t => gruposEnPie(t).reduce((s, i) => s + valeGrupo(t, i), 0);
// LA DE AL LADO: la siguiente combinación en pie hacia la derecha (después de la última va la primera). −1 si no queda otra.
export function siguienteDe(t, i) {
  const n = t.grupos.length;
  for (let k = 1; k < n; k++) { const j = (i + k) % n; if (!t.grupos[j].rota) return j; }
  return -1;
}
// Los dados de una combinación que siguen en la mesa y valen algo, cada uno con su grupo («i») y su sitio en él («k»).
const enPieDe = (t, i) => (t.grupos[i] && !t.grupos[i].rota ? t.grupos[i].dados.map((d, k) => ({ d, i, k })).filter(x => !x.d.fuera && typeof x.d.vale === 'number') : []);
const enPie = t => t.grupos.flatMap((g, i) => enPieDe(t, i));
// El dado más alto de una combinación (lo que copia un espejo) y el más alto de toda su mesa; 0 si no queda ninguno.
export const masAltoDeGrupo = (t, i) => enPieDe(t, i).reduce((m, x) => Math.max(m, x.d.vale), 0);
export const masAltoDeTablero = t => enPie(t).reduce((m, x) => Math.max(m, x.d.vale), 0);
// El Omamori: cuida su dado más alto (si hay varios iguales, el primero). Se pone al empezar la ronda.
export function proteger(t) {
  const x = enPie(t).reduce((m, y) => (m === null || y.d.vale > m.d.vale ? y : m), null);
  if (x) x.d.protegido = true;
  return x ? { grupo: x.i, dado: x.k } : null;
}
// MIS PODERES contra la combinación «i», la que ataco. Todos devuelven null si no hay a quién; { parado: true } si
// algo lo paró: un escudo de esa combinación («escudo»: su sitio; se gasta) o, si no, su Paraguas (se gasta).
//   romper (la calavera)   rompe su dado más alto que no esté protegido (si hay varios iguales, el primero)
//   robar (el ladrón)      se lleva su dado más bajo que valga algo y no esté protegido: lo que valía («vale») se me suma
//   quemar (el fuego)      quema su combo
// Devuelven qué dado o qué combinación fue y cuánto bajó lo que vale («baja»).
function parar(t, i) {
  const k = t.grupos[i].dados.findIndex(d => !d.fuera && d.cara === 'escudo');
  if (k >= 0) { t.grupos[i].dados[k].fuera = true; return { parado: true, grupo: i, escudo: k }; }
  if (t.paraguas) { t.paraguas = false; return { parado: true, grupo: i, paraguas: true }; }
  return null;
}
function quitar(t, i, mejor) {
  const antes = valeGrupo(t, i), x = enPieDe(t, i).filter(y => !y.d.protegido).reduce((m, y) => (m === null || mejor(y.d.vale, m.d.vale) ? y : m), null);
  if (!x) return null;
  const p = parar(t, i);
  if (p) return p;
  x.d.fuera = true;
  return { grupo: i, dado: x.k, vale: x.d.vale, baja: antes - valeGrupo(t, i) };
}
export const romper = (t, i) => quitar(t, i, (a, b) => a > b);
export const robar = (t, i) => quitar(t, i, (a, b) => a < b);
export function quemar(t, i) {
  const g = t.grupos[i];
  if (!g || g.rota || !(cuentaDeGrupo(g, t).bono > 0)) return null;
  const antes = valeGrupo(t, i), p = parar(t, i);
  if (p) return p;
  g.quemado = true;
  return { grupo: i, baja: antes - valeGrupo(t, i) };
}
// Lo que los poderes de una jugada le hacen a la combinación «i», en orden: cada calavera rompe su dado más alto; el
// ladrón roba el más bajo (lo que valía se me suma); el fuego quema su combo. Devuelve los pasos (para animarlos), lo
// que me llevo («robado»), los giros que me devuelve el dulce y si mi escudo frena a la rival.
export function atacar(t, cuenta, i) {
  const pasos = [];
  for (let n = 0; n < cuenta.calaveras; n++) { const r = romper(t, i); if (r) pasos.push({ que: 'calavera', ...r }); }
  if (cuenta.poderes.includes('ladron')) { const r = robar(t, i); if (r) pasos.push({ que: 'ladron', ...r }); }
  if (cuenta.poderes.includes('fuego')) { const r = quemar(t, i); if (r) pasos.push({ que: 'fuego', ...r }); }
  return { pasos, robado: pasos.reduce((n, x) => n + (x.que === 'ladron' && !x.parado ? x.vale : 0), 0), giros: cuenta.poderes.includes('dulce') ? 1 : 0, frena: cuenta.escudos > 0 };
}
// EL GOLPE: mi fuerza contra la combinación «i». Si iguala o supera lo que vale, la rompe y sobra la diferencia; si
// no alcanza, no pasa nada.
export function golpear(t, i, fuerza) {
  const g = t.grupos[i];
  if (!g || g.rota) return null;
  const vale = valeGrupo(t, i);
  if (fuerza < vale) return { grupo: i, vale, fuerza, rompe: false, sobra: 0 };
  g.rota = true;
  return { grupo: i, vale, fuerza, rompe: true, sobra: fuerza - vale };
}
// Cuántos dados de regalo salen cuando ya rompí «rotas» combinaciones en la misma jugada: con la segunda, 1; con la
// tercera, 2… hasta MAX_REGALO.
export const regaloDe = rotas => (rotas >= 2 ? Math.min(MAX_REGALO, rotas - 1) : 0);
// MI JUGADA CONTRA SU MESA, entera: ataco la combinación «objetivo» con mi jugada ya contada («cuenta», de
// cuentaDeJugada) y, mientras rompa y sobre, sigo con la de al lado.
//   deRegalo(k, j, copia)   la pide cada vez que un combo da dados de regalo: lanza k dados de mi saco contra la
//                           combinación j y devuelve su cuenta (cuentaDeJugada con «regalo») o null si no quedan dados.
//                           En el juego la contesta el servidor. Sin ella, la cadena sigue solo con lo que sobra
//                           (así se calcula lo que es seguro que cae antes de lanzar).
// Devuelve:
//   golpes   uno por cada combinación atacada, en orden: { grupo, regalo: lo que devolvió deRegalo (o null), poderes:
//            lo que le hicieron mis poderes (atacar), fuerza, vale, rompe, sobra }
//   rotas    las que rompí, en orden · combos: cuántas de más de una (rotas − 1)
//   giros, monedas, frena   lo que juntaron la jugada y sus dados de regalo
//   limpia   no le queda ninguna en pie · segunda: se gastó su segunda oportunidad (quien llame pone la combinación nueva)
export function asaltar(t, objetivo, cuenta, deRegalo = null) {
  const golpes = [], rotas = [];
  let i = objetivo, regalo = null, c = cuenta, fuerza = 0, giros = 0, monedas = 0, frena = false;
  while (i >= 0 && t.grupos[i] && !t.grupos[i].rota) {
    let p = null;
    if (c) { p = atacar(t, c, i); fuerza += c.total + p.robado; giros += p.giros; monedas += c.monedas; frena = frena || p.frena; }
    const g = golpear(t, i, fuerza);
    golpes.push({ ...g, regalo, poderes: p });
    if (!g.rompe) { fuerza = 0; break; }
    rotas.push(i); fuerza = g.sobra;
    const j = siguienteDe(t, i), k = regaloDe(rotas.length);
    regalo = null; c = null;
    if (j >= 0 && k > 0 && deRegalo) { regalo = deRegalo(k, j, masAltoDeGrupo(t, j)); c = regalo ? regalo.cuenta : null; }
    i = j;
  }
  const limpia = !gruposEnPie(t).length, segunda = limpia && !!t.segunda;
  if (segunda) t.segunda = false;
  return { golpes, rotas, combos: Math.max(0, rotas.length - 1), sobra: fuerza, giros, monedas, frena, limpia, segunda };
}
// LA RIVAL REFUERZA: sus dados nuevos caen en la combinación que tenía marcada, si sigue en pie. «dados»: ya hechos con
// «dadoDeMesa». Devuelve { grupo, antes, despues } o null si esa combinación ya no está.
export function reforzar(t, grupo, dados) {
  const g = t.grupos[grupo];
  if (!g || g.rota || !dados.length) return null;
  const antes = valeGrupo(t, grupo);
  for (const d of dados) g.dados.push({ ...d, refuerzo: true });
  return { grupo, antes, despues: valeGrupo(t, grupo) };
}
// Una combinación nueva al final de la fila (su segunda oportunidad). Devuelve su sitio.
export function ponerGrupo(t, dados) { t.grupos.push({ dados, quemado: false, rota: false }); return t.grupos.length - 1; }
// LA SEÑORITA MOCHI: un dado de mi mano por dos dados suyos de la mesa. «mio»: { base, caras, cara }; «cuales»: sus dos
// dados, cada uno [grupo, sitio]. Mi dado ocupa el sitio del primero (y cuenta para ella con lo que muestra: un comodín
// va solo, así que le vale 10; una estrella le dobla la combinación y un escudo se la cuida); el segundo
// sale de su mesa. Devuelve null si no se puede (no son dos dados suyos en pie y sin proteger, o el segundo dejaría
// vacía su combinación), { parado: true } si su Paraguas lo paró, o { llegan: sus dos dados (para mi mano), baja:
// cuánto bajó lo que vale su mesa }.
export const sePuedeCambiar = (t, [g, k]) => { const d = t.grupos[g] && !t.grupos[g].rota && t.grupos[g].dados[k]; return !!d && !d.fuera && !d.protegido && !d.mio; };
export function cambiar(t, mio, cuales) {
  if (cuales.length !== 2 || String(cuales[0]) === String(cuales[1]) || !cuales.every(c => sePuedeCambiar(t, c))) return null;
  const [[g1, k1], [g2, k2]] = cuales;
  if (g1 !== g2 && t.grupos[g2].dados.filter(d => !d.fuera).length < 2) return null;      // no se puede dejar vacía una combinación
  if (t.paraguas) { t.paraguas = false; return { parado: true, paraguas: true }; }
  const antes = totalDeTablero(t), suyos = [t.grupos[g1].dados[k1], t.grupos[g2].dados[k2]];
  t.grupos[g1].dados[k1] = { ...dadoDeMesa(mio.base, mio.caras, mio.cara), mio: true };
  suyos[1].fuera = true;
  return { llegan: suyos.map(d => ({ base: d.base, caras: d.caras, cara: d.cara })), baja: antes - totalDeTablero(t) };
}

// ================================================================ los dados negativos de la rival
// Lo que puede mostrar un dado negativo: «−N» (resta) o uno de los tres que alteran mi mano.
export const NEGATIVOS = ['candado', 'bajar', 'fuera'];
export const caraDeResta = n => '−' + n, restaDe = cara => (typeof cara === 'string' && cara[0] === '−' ? +cara.slice(1) : 0);
// EL DADO NEGATIVO CAE SOBRE MI MANO. «mano»: [{ tipo, cara, candado }] (null = sitio vacío); «cara»: lo que muestra
// el dado negativo; «azar()»: un número entre 0 y 1 (lo sortea el servidor). Devuelve lo que pasa:
//   { escudo: i }                 el escudo del sitio i lo para (y se gasta: vuelve al saco)
//   { que: 'resta', n }           mi siguiente jugada vale n menos
//   { que: 'candado', dado: i }   el dado del sitio i no se puede lanzar en la siguiente jugada
//   { que: 'bajar', dado: i, cara }   mi dado más alto queda mostrando «cara», su número más bajo
//   { que: 'fuera', dado: i }     el dado del sitio i vuelve al saco
//   { que, nada: true }           no había a quién
export function negativoEnMano(mano, cara, azar) {
  const escudo = mano.findIndex(d => d && d.cara === 'escudo');
  if (escudo >= 0) return { escudo };
  const n = restaDe(cara), en = mano.map((d, i) => (d ? i : -1)).filter(i => i >= 0), alAzar = lista => lista[Math.min(lista.length - 1, Math.floor(azar() * lista.length))];
  if (n) return { que: 'resta', n };
  if (cara === 'candado') { const libres = en.filter(i => !mano[i].candado); return libres.length ? { que: 'candado', dado: alAzar(libres) } : { que: cara, nada: true }; }
  if (cara === 'fuera') return en.length ? { que: 'fuera', dado: alAzar(en) } : { que: cara, nada: true };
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

// ================================================================ la partida de 10 rondas y la tienda
// Lo que el jugador lleva de una ronda a otra («corrida»): sus dados (cada uno con sus caras), sus monedas, sus objetos
// y sus mejoras. Al ganar una ronda cobra monedas y pasa por la tienda; si no rompe todas, se acaba la partida.
export const MONEDAS = { porRonda: 4, porJugada: 1 };        // al ganar una ronda: 4 monedas y 1 más por cada jugada que le sobre
export const premioDeRonda = (sobran, c = null) => MONEDAS.porRonda + MONEDAS.porJugada * Math.max(0, sobran) + (c && c.objetos.includes('jarra') ? PROPINA : 0);
export const MIN_SACO = 5;        // con la tijera no se puede bajar de 5 dados
export const MAX_CAMBIOS = 4;     // lo más que se pueden subir los giros o los descartes por ronda
export const EN_TIENDA = 4;       // cuántas ofertas enseña la tienda
export const OTRAS_OFERTAS = 1;   // lo que cuesta cambiar las ofertas

export function nuevaCorrida() {
  let n = 0;
  return { ronda: 1, monedas: 0, dados: BARAJA.map(base => ({ k: n++, base, caras: [...DADOS[base].caras] })), n, giros: GIROS, descartes: DESCARTES, turnos: TURNOS, mano: MANO, objetos: [] };
}
// Cuántas jugadas tiene en cada ronda (con el Reloj de arena, una más).
export const jugadasDe = c => c.turnos + (c.objetos.includes('reloj') ? 1 : 0);

// COMBINAR: dos dados normales del mismo tamaño se funden en uno del tamaño siguiente, para toda la partida.
// El dado nuevo lleva el palo del primero y las caras de habilidad de los dos (reemplazan sus números más bajos).
export const tallaDe = dado => { const d = DADOS[dado.base]; return d && d.carta ? d.talla : -1; };
export const seCombinan = (a, b) => !!a && !!b && a !== b && tallaDe(a) >= 0 && tallaDe(a) === tallaDe(b) && tallaDe(a) < TALLAS.length - 1;
// Lo que saldría de combinar dos dados: { base, caras } (sin tocar nada), o null si no se pueden combinar.
export function fusionDe(a, b) {
  if (!seCombinan(a, b)) return null;
  const base = DADOS[a.base].palo + TALLAS[tallaDe(a) + 1].lados;
  return { base, caras: [...habilidadesDe(a.caras), ...habilidadesDe(b.caras)].reduce((caras, h) => ponerCara(caras, h), [...DADOS[base].caras]) };
}
// Combina en la corrida los dados «ka» y «kb» (sus «k»). El nuevo ocupa el sitio del primero. Devuelve el dado nuevo, o null.
export function combinar(c, ka, kb) {
  const a = c.dados.find(d => d.k === ka), b = c.dados.find(d => d.k === kb), f = fusionDe(a, b);
  if (!f) return null;
  const nuevo = { k: c.n++, ...f };
  c.dados.splice(c.dados.indexOf(a), 1, nuevo); c.dados.splice(c.dados.indexOf(b), 1);
  return nuevo;
}

// Lo que se vende. «clase»: qué es. «pide»: si hay que elegir un dado propio al comprarlo ('ranura': uno normal al que
// le quepa otra cara de habilidad; 'dado': cualquiera). «peso»: cada cuánto sale entre las ofertas. «tope»: cuándo deja
// de ofrecerse.
export const TIENDA = {};
// Caras de habilidad: reemplazan el número más bajo de un dado normal.
for (const [cara, precio, peso] of [['escudo', 2, 2.5], ['trebol', 1, 2], ['estrella', 3, 3], ['calavera', 2, 2], ['comodin', 2, 3]]) {
  const h = HABILIDADES_DE_CARA[cara];
  TIENDA['cara-' + cara] = { clase: 'cara', cara, precio, peso, pide: 'ranura', nombre: h.nombre, breve: h.breve, icono: cara, tinta: h.tinta };
}
// Dados normales: van al saco (para tener más dados o para combinarlos). El de 20 no se vende.
TALLAS.slice(0, 3).forEach((t, talla) => {
  for (const palo of Object.keys(PALOS)) TIENDA['normal-' + palo + t.lados] = { clase: 'normal', dado: palo + t.lados, precio: t.precio, peso: [0.9, 0.6, 0.3][talla], nombre: `Dado de ${t.lados}`, breve: `Del 1 al ${t.lados}`, palo };
});
// Dados especiales: van al saco.
for (const [dado, precio] of [['picante', 3], ['doble', 3], ['espejo', 4], ['critico', 3], ['ladron', 3], ['dulce', 4], ['fuego', 3]]) {
  TIENDA['dado-' + dado] = { clase: 'dado', dado, precio, peso: 0.8, nombre: DADOS[dado].nombre.replace('Dado ', ''), breve: DADOS[dado].breve };
}
Object.assign(TIENDA, {
  tijera: { clase: 'tijera', precio: 1, peso: 1, pide: 'dado', nombre: 'Tijera', breve: 'Saca un dado del saco', icono: 'tijera', tope: c => c.dados.length <= MIN_SACO },
  giro: { clase: 'mejora', precio: 3, peso: 1.5, nombre: '+1 giro', breve: 'En cada ronda', icono: 'giro', tope: c => c.giros >= MAX_CAMBIOS },
  descarte: { clase: 'mejora', precio: 3, peso: 1.5, nombre: '+1 descarte', breve: 'En cada ronda', icono: 'cambio', tope: c => c.descartes >= MAX_CAMBIOS },
});
// Los objetos: cada uno se ofrece mientras no se tenga y quede sitio para él. «El rey de los juegos» solo sirve con un
// dado de 20 (es el único que trae J, Q y K): no se ofrece antes.
for (const [id, o] of Object.entries(OBJETOS)) {
  TIENDA['objeto-' + id] = { clase: 'objeto', objeto: id, precio: o.precio, peso: 1, nombre: o.nombre, breve: o.breve, tope: c => c.objetos.includes(id) || c.objetos.length >= MAX_OBJETOS || (id === 'rey' && !c.dados.some(d => DADOS[d.base].lados === 20)) };
}
// Lo que cuesta un artículo ahora (con la Membresía, 1 menos; nunca menos de 1) y lo que dan por vender un objeto.
export const precioDe = (c, id) => Math.max(1, TIENDA[id].precio - (c.objetos.includes('membresia') && id !== 'objeto-membresia' ? DESCUENTO : 0));
export const ventaDe = objeto => Math.floor(OBJETOS[objeto].precio / 2);
// Los dados propios sobre los que se puede usar un artículo (sus «k»); null si el artículo no pide elegir un dado.
export function objetivos(c, id) {
  const a = TIENDA[id];
  if (!a.pide) return null;
  return c.dados.filter(d => (a.pide === 'ranura' ? libresDe(d) > 0 : true)).map(d => d.k);
}
// ¿Se puede ofrecer? (queda algo que hacer con él) · ¿Se puede comprar ahora? (además, alcanzan las monedas)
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
  else if (a.clase === 'dado' || a.clase === 'normal') c.dados.push({ k: c.n++, base: a.dado, caras: [...DADOS[a.dado].caras] });
  else if (a.clase === 'tijera') c.dados.splice(c.dados.indexOf(d), 1);
  else if (a.clase === 'objeto') c.objetos.push(a.objeto);
  else if (id === 'giro') c.giros++;
  else if (id === 'descarte') c.descartes++;
  c.monedas -= cuesta;
  return true;
}
// Vender un objeto: deja su sitio libre y devuelve la mitad de lo que costó.
export function vender(c, objeto) {
  const i = c.objetos.indexOf(objeto);
  if (i < 0) return false;
  c.objetos.splice(i, 1); c.monedas += ventaDe(objeto);
  return true;
}

// Las ofertas de la tienda: EN_TIENDA artículos distintos, sorteados según su peso entre los que todavía sirven de algo.
// La primera oferta es siempre un dado normal (para tener más dados o para combinar); si cabe algún objeto, la segunda
// es siempre un objeto; y si a algún dado le cabe una cara de habilidad, la tercera es una cara. «azar()» da un número
// entre 0 y 1: en el juego real lo sortea el servidor del local.
export function ofertasDeTienda(c, azar) {
  const posibles = Object.keys(TIENDA).filter(id => seOfrece(c, id)), elegidas = [];
  const sortear = lista => { let x = azar() * lista.reduce((t, id) => t + TIENDA[id].peso, 0); for (const id of lista) if ((x -= TIENDA[id].peso) < 0) return id; return lista[lista.length - 1]; };
  for (const clase of ['normal', 'objeto', 'cara']) { const de = posibles.filter(id => TIENDA[id].clase === clase); if (de.length) elegidas.push(sortear(de)); }
  while (elegidas.length < EN_TIENDA) {
    const quedan = posibles.filter(id => !elegidas.includes(id));
    if (!quedan.length) break;
    elegidas.push(sortear(quedan));
  }
  return elegidas;
}
