// Las reglas del juego, sin dibujos: qué caras tiene cada dado, cuánto vale una jugada, lo que juega la rival, la
// partida de 10 rondas, la tienda y los objetos. Es lo que usaría el servidor del local para decidir y contar cada tiro;
// en esta prueba lo usa el servidor de mentira.
//
//  EL RETO (idea de Edgar, 24/12/2026): «vamos a cambiar las reglas del juego. elimina la cinta. y en su lugar, ahora
//  Imo inicialmente juega una cantidad de dados normales y de combo que da un aproximado entre 80 y 120 pts en la
//  primera ronda. ¿Cuál es el truco? Pues, nosotros deberemos con 5 jugadas de dados igualar y superar esa puntuación
//  de dados. Ajustaremos la lógica de los poderes a esto». Y después: «podemos jugar manos de hasta 5 dados, pero cada
//  jugada, Imo suelta un dado extra».
//     · Al empezar la ronda, la rival JUEGA PRIMERO: pone sobre la mesa varios grupos de 3 dados (algunos arman un
//       combo). Lo que suman es su puntuación: entre 80 y 120 en la primera ronda, y más en cada ronda.
//     · El jugador tiene 5 JUGADAS para igualar o superar esa puntuación. En cada jugada lanza de 1 a 5 dados de su
//       mano de 5, y lo que suman se añade a su total. Después de cada jugada la mano se vuelve a llenar.
//     · Si con una jugada iguala o supera a la rival, gana la ronda en el acto (y cobra más monedas cuantas más
//       jugadas le sobren). Si no, LA RIVAL RESPONDE: suelta un dado más y su puntuación sube. Si al jugador se le
//       acaban las jugadas sin alcanzarla, se acaba la partida.
//
//  LOS OBJETOS (Edgar, 24/12/2026): «los items de la tienda, que irán justo donde iba la antigua cinta, nos dan mejoras…
//  usando los mismos items pixel de la tienda, pero con efectos diferentes… Calculabot multiplica en 3 el primer dado
//  lanzado. Dado de la suerte: ganas 1$ por cada dado de trébol jugado. Señorita mochi: elige un dado de tu mano y 2
//  dados jugados de Imo: intercambien; se activa una vez por ronda… [Imo] tiene mejores dados y sus propios items
//  aleatorios, para resistir y atacar nuestras jugadas». Son los dibujos en pixel de la tienda del local
//  (assets/objetos/obj-N.png), con su mismo nombre y un efecto nuevo para este juego. Se compran en la tienda, caben 5
//  y se ven sobre el botón de lanzar. La rival trae los suyos, al azar, a partir de la ronda 3.
//
//  LA PARTIDA SON 10 RONDAS (Edgar, 24/12/2026): se empieza desde cero, con la baraja de 12 dados solo con sus cartas;
//  donde antes iban las caras de habilidad hay HUECOS (caras vacías que no valen nada). Al ganar una ronda se cobran
//  monedas y se pasa por la TIENDA: caras de habilidad para los huecos, dados especiales, objetos y otras mejoras.
//
//  LOS DADOS SON CARTAS DE PÓKER (Edgar, 23/12/2026). La baraja son 12 dados de 6 caras, 3 de cada palo: entre todos
//  tienen las 52 cartas (A, 2 al 10, J, Q y K de picas, corazones, diamantes y tréboles) y 20 huecos.
//     · Los números valen lo que marcan; J, Q y K valen 10; la A vale 11.
//     · Los COMBOS, con hasta 5 dados (cuenta el mejor): par, doble par, color (3 del mismo palo), escalera (3
//       seguidos), trío, full, escalera de color y póker. Para los combos cuenta la carta, no lo que vale: una J y
//       una Q no son par. Una escalera o un color de 4 o de 5 dados valen más.
//
//  0. Los dados de la mano ya muestran lo que valen (sale al azar cuando llegan a la mano) y se lanzan con ese resultado.
//     Si no te gustan: GIRAR los lanza otra vez en la mano (2 giros por ronda) y DESCARTAR los saca y trae otros del
//     saco (2 descartes por ronda). Al empezar cada jugada, todo lo usado y lo descartado vuelve al saco.
//  1. Una jugada suma lo que valen sus dados + el combo y, si salió estrella, todo ×2.
//  2. LOS PODERES, en el reto:
//       estrella   la suma de la jugada vale el doble           comodín   copia mi dado más alto de la jugada
//       trébol     relanza mis dados flojos de la jugada        escudo    frena a la rival: no responde a esta jugada
//       calavera   rompe el dado más alto de la rival: su puntuación baja
//       espejo     vale lo que el dado más alto de la rival     ladrón    roba su dado más bajo: se le resta y se me suma
//       fuego      quema su mejor combo (pierde esos puntos)    dulce     me devuelve un giro
//       crítico    el rayo vale 20       picante   nunca menos de 6       doble   números dobles

export const RONDAS = 10;       // cuántas rondas tiene una partida
export const TURNOS = 5;        // cuántas JUGADAS tiene el jugador en cada ronda para igualar o superar a la rival
export const MANO = 5;          // cuántos dados caben en la mano al empezar la partida
export const MAX_MANO = 6;      // lo más que se puede agrandar la mano en la tienda
export const MAX_TIRO = 5;      // cuántos dados se pueden lanzar en una jugada («manos de hasta 5 dados»)
export const GIROS = 2;         // cuántas veces por ronda se pueden GIRAR dados: se lanzan otra vez en la mano (1 por uso, sean 1 o 5 dados)
export const DESCARTES = 2;     // cuántas veces por ronda se pueden DESCARTAR dados: salen de la mano y llegan otros del saco (1 por uso)
export const RESPUESTA = 1;     // cuántos dados suelta la rival después de cada jugada que no la alcanza («cada jugada, Imo suelta un dado extra»)

// Las habilidades de las rivales. La de Imo es el Lag: lo trae su objeto «Mando de Imo» (ver OBJETOS_RIVAL).
export const HABILIDADES = {
  lag: {
    nombre: 'Lag', marca: '−1', corto: '−1 a un dado tuyo', breve: 'Un dado tuyo vale 1 menos',
    texto: 'Lag: en cada jugada, un dado de tu mano queda marcado con «−1» y vale 1 menos si lo lanzas en esa jugada.',
    regla: 'Lag: en cada jugada marca un dado tuyo con «−1»: vale 1 menos si lo lanzas.',      // para la hoja de reglas, más corto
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
// Las letras de la baraja y lo que valen en la suma. El rayo del dado crítico vale 20; un comodín solo, 10.
export const LETRAS = { A: 11, J: 10, Q: 10, K: 10 };
export const RAYO = 20, COMODIN_SOLO = 10;
// Una cara que cuenta en la suma: un número o una letra de la baraja.
export const esNumero = cara => typeof cara === 'number' || LETRAS[cara] !== undefined;
// Lo que vale una cara en la suma (null si es un símbolo). El rayo vale 20.
export const valorDe = cara => (typeof cara === 'number' ? cara : LETRAS[cara] !== undefined ? LETRAS[cara] : cara === 'rayo' ? RAYO : null);
// El sitio de una carta en la fila de la escalera: 2 al 10, J 11, Q 12, K 13, y la A vale de 1 (A-2-3) o de 14 (Q-K-A).
// Un número suelto de un dado especial ocupa su sitio si va del 1 al 10; los demás (12, 16, el rayo) no hacen escalera.
export const sitios = rango => (rango === 'A' ? [1, 14] : rango === 'J' ? [11] : rango === 'Q' ? [12] : rango === 'K' ? [13] : typeof rango === 'number' && rango >= 1 && rango <= 10 ? [rango] : []);

// Cada dado: sus caras (un número, una letra de la baraja o el nombre de un símbolo), la cara que enseña en la hoja de
// reglas y sus colores. En los cubos, el orden de las caras es: arriba, abajo, frente, atrás, derecha, izquierda.
// Los dados de la baraja son de color crema (los de la rival, amarillo claro) con la tinta de su palo; los especiales
// tienen cada uno su color y sus números van del 2 al 16, a la par de las cartas.
const hasta = n => Array.from({ length: n }, (_, i) => i + 1);
const CREMA = '#FAF6F0', DE_RIVAL = '#FFE28A';
export const DADOS = {
  // --- los dados de símbolo de antes de la baraja (hoy no están en ningún saco: sus caras van en los dados de la baraja) ---
  // «Con 1 de cada 4 de caer en calavera»: un diamante de 8 caras con 2, 4, 6 y calavera, dos veces cada una.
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
    color: { cuerpo: '#2FA866', tinta: '#F4FFF0' }, corto: 'Sale 6, 8, 10, 12 o trébol: tus dados con 4 o menos se lanzan otra vez.',
    ayuda: 'Dado verde: le sale 6, 8, 10, 12 o trébol. Si lo lanzas con trébol, tus dados con 4 o menos se lanzan otra vez.',
  },
  escudo: {
    nombre: 'Dado escudo', forma: 'cubo', caras: ['escudo', 'nada', 'escudo', 'nada', 'escudo', 'nada'], muestra: 'escudo',
    color: { cuerpo: '#2FB2E8', tinta: '#ffffff' }, corto: 'La mitad de las veces sale escudo.',
    ayuda: 'Dado escudo: la mitad de las veces le sale escudo.',
  },
  // --- los dados especiales: los siete dados con poder ---
  // «icono»: su marca, en la esquina de cada cara con número. «poder»: además de sumar su número, hace algo si ganas
  // el choque con él en la mesa. «corto»: su texto para la hoja de reglas. «breve»: lo mismo en cuatro o cinco palabras,
  // para la pantalla de juego (Edgar pidió poco texto: el juego se entiende viendo lo que hacen los dados).
  espejo: {
    nombre: 'Dado espejo', forma: 'cubo', caras: ['espejo', 'espejo', 'espejo', 'espejo', 'espejo', 'espejo'], muestra: 'espejo',
    color: { cuerpo: '#E3ECF7', tinta: '#2A7FB8' }, breve: 'Copia lo más alto de la rival', corto: 'Vale lo que el dado más alto que jugó la rival.',
    ayuda: 'Dado espejo: vale lo mismo que el dado más alto que la rival tiene en la mesa (copia su número, no su palo).',
  },
  ladron: {
    nombre: 'Dado ladrón', forma: 'cubo', caras: [2, 12, 4, 10, 6, 8], muestra: 10, icono: 'ladron', poder: 'ladron',
    color: { cuerpo: '#23242E', tinta: '#FFC928' }, breve: 'Roba su dado más bajo', corto: 'Roba el dado más bajo de la rival: se le resta a ella y se te suma a ti.',
    ayuda: 'Dado ladrón: suma su número (2, 4, 6, 8, 10 o 12) y roba el dado más bajo que la rival tiene en la mesa: lo que valía se le resta a ella y se te suma a ti.',
  },
  dulce: {
    nombre: 'Dado dulce', forma: 'cubo', caras: [2, 12, 4, 10, 6, 8], muestra: 8, icono: 'dulce', poder: 'dulce',
    color: { cuerpo: '#F7A8C8', tinta: '#8E2C5C' }, breve: 'Te devuelve 1 giro', corto: 'Al lanzarlo recuperas 1 giro.',
    ayuda: 'Dado dulce: suma su número (2, 4, 6, 8, 10 o 12) y te devuelve 1 giro.',
  },
  fuego: {
    nombre: 'Dado fuego', forma: 'cubo', caras: [2, 12, 4, 10, 6, 8], muestra: 12, icono: 'fuego', poder: 'fuego',
    color: { cuerpo: '#E5392B', tinta: '#FFE082' }, breve: 'Quema su mejor combo', corto: 'Quema el combo más alto de la rival: pierde esos puntos.',
    ayuda: 'Dado fuego: suma su número (2, 4, 6, 8, 10 o 12) y quema el combo más alto que la rival tiene en la mesa: pierde los puntos de ese combo.',
  },
  // Un dado de 20 caras: tres veces cada número par del 2 al 12 y dos rayos (1 de cada 10 tiros). El rayo vale 20.
  critico: {
    nombre: 'Dado crítico', forma: 'd20', caras: [2, 4, 6, 8, 10, 12, 2, 4, 6, 8, 10, 12, 2, 4, 6, 8, 10, 12, 'rayo', 'rayo'], muestra: 'rayo',
    color: { cuerpo: '#EA5BA6', tinta: '#ffffff' }, breve: 'El rayo vale 20', corto: `20 caras. Casi siempre saca del 2 al 12; el rayo vale ${RAYO}.`,
    ayuda: `Dado crítico: un dado de 20 caras. Casi siempre saca un número par del 2 al 12; 1 de cada 10 veces saca el rayo, que vale ${RAYO}.`,
  },
  picante: {
    nombre: 'Dado picante', forma: 'cubo', caras: [6, 12, 8, 10, 8, 10], muestra: 6, icono: 'picante',
    color: { cuerpo: '#8E1B2E', tinta: '#FFE9D6' }, breve: 'Nunca menos de 6', corto: 'Nunca saca menos de 6.',
    ayuda: 'Dado picante: nunca saca menos de 6. Sus caras son 6, 8, 8, 10, 10 y 12.',
  },
  // Un dado de 4 caras que se lee en la punta de arriba; sus números ya vienen dobles.
  doble: {
    nombre: 'Dado doble', forma: 'd4', caras: [4, 8, 12, 16], muestra: 16,
    color: { cuerpo: '#FFC928', tinta: '#18244f' }, emblema: '×2', breve: 'Números dobles', corto: '4 caras con números dobles: 4, 8, 12 y 16.',
    ayuda: 'Dado doble: un dado de 4 caras con los números ya dobles: 4, 8, 12 y 16.',
  },
  // Otros dados (hoy no están en ningún saco): el dado normal de antes de la baraja y los de la tienda.
  d6: { nombre: 'Dado normal', forma: 'cubo', caras: [1, 6, 2, 5, 3, 4], muestra: 6, corto: 'Suma el número que muestra.', ayuda: 'Dado normal: suma el número que muestra, del 1 al 6.' },
  d4: { nombre: 'Dado de 4', forma: 'd4', caras: hasta(4), muestra: 4, ayuda: 'Dado de 4 caras: suma del 1 al 4.' },
  d8: { nombre: 'Dado de 8', forma: 'd8', caras: hasta(8), muestra: 8, ayuda: 'Dado de 8 caras: suma del 1 al 8.' },
  d20: { nombre: 'Dado de 20', forma: 'd20', caras: hasta(20), muestra: 20, ayuda: 'Dado de 20 caras: suma del 1 al 20.' },
};
// --- la baraja: 12 dados, 3 de cada palo («un dado por palo»: el mazo B que eligió Edgar) ---
// Las 13 cartas de un palo van en sus tres dados saltando de tres en tres, para que tres cartas seguidas del mismo palo
// queden en tres dados distintos y se pueda armar la escalera de color (todas, del 2-3-4 al Q-K-A; la única que no se
// puede es la A-2-3, porque la A y el 2 comparten dado):
//     dado 1:  2, 5, 8, J y A   + 1 hueco
//     dado 2:  3, 6, 9 y Q      + 2 huecos
//     dado 3:  4, 7, 10 y K     + 2 huecos
// Sobran 5 caras por palo, 20 en la baraja: son los HUECOS. Un hueco no vale nada; en la tienda se le pone una cara de
// habilidad. La rival trae más huecos llenos en cada ronda: a cada hueco le toca una habilidad fija («llenas»), una de
// cada una en cada palo; de un palo al siguiente se corren un sitio, para que cada habilidad pase por los tres dados.
// «corto»: lo que hace, en una frase (sale un momento al tocar el dado). «breve»: lo mismo en tres o cuatro palabras.
export const HUECO = 'hueco';
export const HABILIDADES_DE_CARA = {
  escudo: { nombre: 'Escudo', corto: 'Frena a la rival: no suelta su dado en esta jugada.', breve: 'Frena el dado de la rival', tinta: '#1E8AD0' },
  trebol: { nombre: 'Trébol', corto: 'Tus dados flojos (huecos y 4 o menos) se lanzan otra vez.', breve: 'Relanza tus dados flojos', tinta: '#1E9450' },
  estrella: { nombre: 'Estrella', corto: 'Tu suma vale el doble.', breve: 'Tu suma ×2', tinta: '#E07A12' },
  calavera: { nombre: 'Calavera', corto: 'Rompe el dado más alto de la rival.', breve: 'Rompe su mejor dado', tinta: '#4B2A86' },
  comodin: { nombre: 'Comodín', corto: 'Copia tu dado más alto.', breve: 'Copia tu mejor dado', tinta: '#EA5BA6' },
};
const CARAS_DE_HABILIDAD = Object.keys(HABILIDADES_DE_CARA);
export const BARAJA = [];
Object.entries(PALOS).forEach(([palo, p], k) => {
  const h = i => CARAS_DE_HABILIDAD[(k + i) % CARAS_DE_HABILIDAD.length];
  // en el cubo: arriba, abajo, frente, atrás, derecha, izquierda
  const tres = [['A', 2, 'J', 5, 8, HUECO], ['Q', 3, 9, 6, HUECO, HUECO], ['K', 4, 10, 7, HUECO, HUECO]];
  const llenas = [[h(0)], [h(1), h(2)], [h(3), h(4)]];
  tres.forEach((caras, n) => {
    const id = palo + (n + 1);
    DADOS[id] = {
      nombre: `Dado de ${p.nombre}`, forma: 'cubo', caras, palo, carta: true, muestra: caras[0], emblema: p.icono,
      color: { cuerpo: CREMA, tinta: p.tinta }, colorRival: { cuerpo: DE_RIVAL, tinta: p.tinta },
      ranuras: n ? [4, 5] : [5],               // en qué caras tiene sus huecos
      llenas: llenas[n],                       // la habilidad que le toca a cada hueco cuando la baraja viene llena (la de la rival)
      corto: `${caras.filter(esNumero).join(', ')} de ${p.nombre}.`,
    };
    BARAJA.push(id);
  });
});
// Un dado con caras propias (los del jugador cambian en la tienda; los de la rival, con la ronda): se apunta con un
// nombre nuevo y hereda todo lo demás de su dado de origen («base»).
export function definir(id, base, caras) {
  const origen = DADOS[base];
  DADOS[id] = { ...origen, caras: [...caras], base: origen.base || base };
  return id;
}
// La baraja con sus primeros «llenos» huecos (de 0 a 20) ya ocupados por la habilidad que les toca. Se llenan por
// turnos: primero el hueco del dado 1 de cada palo, luego el primero del dado 2… así las cinco habilidades salen parejas.
const ORDEN_DE_HUECOS = [];
for (const [n, r] of [[1, 0], [2, 0], [2, 1], [3, 0], [3, 1]]) for (const palo of Object.keys(PALOS)) ORDEN_DE_HUECOS.push([palo + n, r]);
export function barajaCon(llenos) {
  const caras = Object.fromEntries(BARAJA.map(id => [id, [...DADOS[id].caras]]));
  ORDEN_DE_HUECOS.slice(0, llenos).forEach(([id, r]) => { caras[id][DADOS[id].ranuras[r]] = DADOS[id].llenas[r]; });
  return BARAJA.map(id => ({ base: id, caras: caras[id] }));
}
// El palo de un dado ya lanzado: el de su dado, si salió una carta (las caras de habilidad y los especiales no tienen palo).
export const paloDe = (tipo, cara) => { const d = DADOS[tipo]; return d && d.palo && esNumero(cara) ? d.palo : null; };

// El saco del jugador al empezar la partida: los 12 dados de la baraja, con sus huecos. Lo demás se compra en la tienda.
export const SACO_BASE = [...BARAJA];
export const DADOS_CON_PODER = ['espejo', 'ladron', 'dulce', 'fuego', 'critico', 'picante', 'doble'];      // los 7 dados especiales

// La marca por la que se reconoce un dado aunque esté tapado: su símbolo (o un texto corto). Los de la baraja, su palo.
export const emblema = id => { const d = DADOS[id]; return d.emblema || d.icono || (typeof d.muestra === 'string' ? d.muestra : null); };

// Cómo se dice cada cara en un texto.
export const NOMBRES = { calavera: 'calavera', estrella: 'estrella', trebol: 'trébol', escudo: 'escudo', nada: 'nada', hueco: 'hueco', espejo: 'espejo', rayo: 'rayo', comodin: 'comodín' };
export const decir = cara => (esNumero(cara) ? String(cara) : NOMBRES[cara] || String(cara));

// Las jugadas que se pueden armar con hasta 5 dados, de la mejor a la más sencilla, y lo que suma cada una. En una
// jugada cuenta solo la mejor. La escalera, el color y la escalera de color piden 3 dados o más: cada dado de más que
// entre en ella suma «DE_MAS» (una escalera de 5 vale más que una de 3). «ejemplo»: para la hoja de reglas.
export const DE_MAS = 6;
export const JUGADAS = [
  { id: 'poker', nombre: 'Póker', bono: 36, como: '4 iguales', dados: 4 },
  { id: 'escaleraColor', nombre: 'Escalera de color', bono: 26, como: '3 seguidos del mismo palo', dados: 3, crece: true },
  { id: 'full', nombre: 'Full', bono: 24, como: 'un trío y un par', dados: 5 },
  { id: 'trio', nombre: 'Trío', bono: 14, como: '3 iguales', dados: 3 },
  { id: 'escalera', nombre: 'Escalera', bono: 10, como: '3 seguidos', dados: 3, crece: true },
  { id: 'doblePar', nombre: 'Doble par', bono: 10, como: '2 pares', dados: 4 },
  { id: 'color', nombre: 'Color', bono: 8, como: '3 del mismo palo', dados: 3, crece: true },
  { id: 'par', nombre: 'Par', bono: 4, como: '2 iguales', dados: 2 },
];
const JUGADA = Object.fromEntries(JUGADAS.map(j => [j.id, j]));

// La racha más larga de cartas seguidas entre unas cartas (cada una, con su índice en la jugada). La A puede ir antes
// del 2 o después de la K. Devuelve los índices de los dados que la forman (uno por carta de la racha).
function racha(cs) {
  const en = new Map();                          // sitio de la fila → el índice del dado que lo ocupa
  for (const x of cs) for (const s of sitios(x.rango)) if (!en.has(s)) en.set(s, x.i);
  let mejor = [];
  for (const s of en.keys()) {
    if (en.has(s - 1)) continue;                 // una racha se cuenta desde su primera carta
    const fila = [], usados = new Set();
    for (let k = s; en.has(k) && !usados.has(en.get(k)); k++) { fila.push(en.get(k)); usados.add(en.get(k)); }
    if (fila.length > mejor.length) mejor = fila;
  }
  return mejor;
}
// La mejor jugada que hay en unas cartas (o null si no hay ninguna). Cada carta es { rango: su carta (un número o una
// letra), palo: su palo o null }; también vale una lista de números sueltos (sin palo). Para las jugadas cuenta la carta,
// no lo que vale: J, Q y K valen 10 pero no son iguales entre sí. «por»: por cuánto se multiplica el bono de cada jugada
// (lo cambian los objetos: { par: 3 } triplica el par); se elige la que más suma ya multiplicada.
// Devuelve { id, nombre, bono, cuales: los índices de los dados que la forman }.
export function jugada(lista, por = null) {
  const c = lista.map((x, i) => ({ ...(typeof x === 'object' && x !== null ? x : { rango: x, palo: null }), i })).filter(x => x.rango !== null && x.rango !== undefined);
  const grupos = new Map();
  for (const x of c) grupos.set(x.rango, [...(grupos.get(x.rango) || []), x.i]);
  const iguales = [...grupos.values()].sort((a, b) => b.length - a.length), m1 = iguales[0] ? iguales[0].length : 0, m2 = iguales[1] ? iguales[1].length : 0;
  const seguidos = racha(c);
  const porPalo = new Map();
  for (const x of c) if (x.palo) porPalo.set(x.palo, [...(porPalo.get(x.palo) || []), x]);
  let delPalo = [], seguidosDelPalo = [];
  for (const cs of porPalo.values()) {
    if (cs.length > delPalo.length) delPalo = cs.map(x => x.i);
    const r = racha(cs);
    if (r.length > seguidosDelPalo.length) seguidosDelPalo = r;
  }
  const hay = [];
  const apunta = (id, cuales, deMas = 0) => { const j = JUGADA[id]; hay.push({ id, nombre: j.nombre, bono: (j.bono + deMas * DE_MAS) * ((por && (por[id] || por.todas)) || 1), cuales }); };
  if (m1 >= 4) apunta('poker', iguales[0]);
  if (seguidosDelPalo.length >= 3) apunta('escaleraColor', seguidosDelPalo, seguidosDelPalo.length - 3);
  if (m1 >= 3 && m2 >= 2) apunta('full', [...iguales[0].slice(0, 3), ...iguales[1].slice(0, 2)]);
  if (m1 >= 3) apunta('trio', iguales[0].slice(0, 3));
  if (seguidos.length >= 3) apunta('escalera', seguidos, seguidos.length - 3);
  if (m1 >= 2 && m2 >= 2) apunta('doblePar', [...iguales[0].slice(0, 2), ...iguales[1].slice(0, 2)]);
  if (delPalo.length >= 3) apunta('color', delPalo, delPalo.length - 3);
  if (m1 >= 2) apunta('par', iguales[0].slice(0, 2));
  return hay.reduce((m, j) => (m === null || j.bono > m.bono ? j : m), null);      // con el mismo bono, la que va antes en la lista (la mejor)
}

// Un dado flojo: muestra un hueco (o nada), o vale 4 o menos. Son los que relanza el trébol.
// «pan»: con el objeto «Dado de pan» los huecos valen, así que ya no son flojos.
export const SE_RELANZA = 4;
export const esFloja = (cara, pan = false) => (cara === HUECO ? !pan : cara === 'nada' || (esNumero(cara) && valorDe(cara) <= SE_RELANZA));
// Con un trébol a la vista se lanzan otra vez (una sola vez) los dados flojos. Devuelve cuáles.
export function aRelanzar(caras, pan = false) {
  if (!caras.includes('trebol')) return [];
  return caras.map((c, i) => (c !== 'nada' && esFloja(c, pan) ? i : -1)).filter(i => i >= 0);
}

// Lo más alto que valen unos dados ya lanzados (el rayo cuenta 20; un comodín solo, 10): es lo que copian los espejos del rival.
export function masAlto(caras) {
  const n = caras.map(valorDe).filter(v => v !== null);
  return n.length ? Math.max(...n) : caras.includes('comodin') ? COMODIN_SOLO : 0;
}
// Los poderes de los dados que se lanzaron en una jugada (actúan después de sumar): ladrón, fuego y dulce.
export const poderes = tipos => [...new Set(tipos.map(t => DADOS[t] && DADOS[t].poder).filter(Boolean))];

// Lo que vale, de qué palo es y qué carta es («rango») cada dado lanzado:
//   · un número o una letra de la baraja vale lo suyo (J, Q y K, 10; la A, 11), menos lo que le quite la habilidad de la
//     rival (nunca menos de 0); sigue siendo la misma carta para las jugadas, y lleva el palo de su dado;
//   · el rayo vale 20; el espejo, lo que copia («copia»: lo más alto que la rival tiene en la mesa; si no hay, no vale
//     nada) y no tiene palo;
//   · el comodín copia mi dado más alto de esa jugada (si dos valen lo mismo, la carta más alta: K, Q, J, 10), con su
//     valor, su carta y su palo; si va solo, vale 10.
// «con»: los objetos del jugador que cambian lo que vale un dado ({ rey, sol, luna, pan }, ver OBJETOS). «mas» dice
// cuánto le sumaron a cada dado (para enseñarlo).
export const ROJOS = ['corazones', 'diamantes'], NEGROS = ['picas', 'treboles'];
export const REY = 15, ASTRO = 3, PAN = 6, CALCULABOT = 3;
export function cartas(tipos, caras, menos = [], copia = 0, con = null) {
  const v = [], p = [], r = [], mas = [];
  const suma = (rango, palo) => (!con ? 0 : (con.rey && (rango === 'J' || rango === 'Q' || rango === 'K') ? REY - 10 : 0) + (con.sol && ROJOS.includes(palo) ? ASTRO : 0) + (con.luna && NEGROS.includes(palo) ? ASTRO : 0));
  caras.forEach((c, i) => {
    if (esNumero(c)) { const palo = paloDe(tipos[i], c), e = suma(c, palo); v.push(Math.max(0, valorDe(c) - (menos[i] || 0)) + e); r.push(c); p.push(palo); mas.push(e); }
    else if (c === 'rayo') { v.push(RAYO); r.push(RAYO); p.push(null); mas.push(0); }
    else if (c === 'espejo') { v.push(copia > 0 ? copia : 'nada'); r.push(copia > 0 ? copia : null); p.push(null); mas.push(0); }
    else if (c === HUECO && con && con.pan) { v.push(PAN); r.push(null); p.push(null); mas.push(PAN); }      // el Dado de pan: un hueco vale, pero no es ninguna carta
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

// La cuenta de unos dados ya lanzados: primero las sumas. «palos» y «rangos»: el palo y la carta de cada dado (para las
// jugadas); sin «rangos», cada número es su propia carta. «por»: por cuánto se multiplica el bono de cada jugada.
export function contar(valen, palos = [], rangos = null, por = null) {
  const con = valen.map((n, i) => ({ n, i, palo: palos[i] || null, rango: rangos ? rangos[i] : n })).filter(x => typeof x.n === 'number');
  const suma = con.reduce((s, x) => s + x.n, 0), j = jugada(con, por), doble = valen.includes('estrella');
  if (j) j.cuales = j.cuales.map(k => con[k].i);       // los índices, entre todos los dados (no solo entre los que valen)
  const bono = j ? j.bono : 0;
  return {
    suma, jugada: j, bono, doble, total: (suma + bono) * (doble ? 2 : 1),
    calaveras: valen.filter(c => c === 'calavera').length,      // cada calavera rompe el dado más alto de la rival
    escudos: valen.filter(c => c === 'escudo').length,          // con un escudo, la rival no responde a esta jugada
  };
}

// ================================================================ los objetos
// Son los dibujos en pixel de la tienda del local (assets/objetos/obj-N.png → web/arte/objetos/), con su mismo nombre
// y un efecto nuevo para este juego (Edgar, 24/12/2026). «n»: qué dibujo es. «breve»: lo que hace, en pocas palabras.
// Los del jugador se compran en la tienda («precio») y caben MAX_OBJETOS. «activo»: no actúa solo: se toca para usarlo.
export const MAX_OBJETOS = 5;
export const GALLETAS = 15, PROPINA = 2, DESCUENTO = 1;
export const OBJETOS = {
  calculabot: { n: 37, nombre: 'Calculabot', breve: `Tu primer dado vale ×${CALCULABOT}`, precio: 8 },
  trebol: { n: 71, nombre: 'Dado d20', breve: '+1 moneda por cada dado de tréboles que lances', precio: 5 },      // el «dado de la suerte» de Edgar: él eligió este dibujo (encuesta 13)
  mochi: { n: 64, nombre: 'Señorita mochi', breve: 'Una vez por ronda: cambia 1 dado tuyo por 2 de la rival', precio: 6, activo: true },
  despertador: { n: 59, nombre: 'Despertador', breve: 'Tu primera jugada de la ronda vale ×2', precio: 6 },
  rey: { n: 53, nombre: 'El rey de los juegos', breve: `J, Q y K valen ${REY}`, precio: 4 },
  sol: { n: 56, nombre: 'El sol', breve: `Corazones y diamantes valen +${ASTRO}`, precio: 4 },
  luna: { n: 57, nombre: 'La luna', breve: `Picas y tréboles valen +${ASTRO}`, precio: 4 },
  pan: { n: 70, nombre: 'Dado de pan', breve: `Tus huecos valen ${PAN}`, precio: 3 },
  par: { n: 45, nombre: 'Par', breve: 'Par y doble par valen ×3', precio: 3 },
  trio: { n: 46, nombre: 'Trío', breve: 'Trío, full y póker valen ×3', precio: 3 },
  reloj: { n: 60, nombre: 'Reloj de arena', breve: '+1 jugada en cada ronda', precio: 5 },
  extintor: { n: 77, nombre: 'Extintor', breve: 'Apaga el primer dado que suelta la rival', precio: 3 },
  galletas: { n: 65, nombre: 'Tarro de galletas', breve: `Empiezas cada ronda con ${GALLETAS} puntos`, precio: 3 },
  jarra: { n: 67, nombre: 'Jarra de propinas', breve: `+${PROPINA} monedas al ganar la ronda`, precio: 4 },
  membresia: { n: 73, nombre: 'Membresía', breve: `Todo en la tienda cuesta ${DESCUENTO} menos`, precio: 4 },
};
// Los de la rival («para resistir y atacar nuestras jugadas»). Desde la ronda que diga su nivel trae siempre el suyo
// («fijos», en rival.js) y, además, algunos de estos al azar. Se ven junto a su nombre.
export const SEGUNDA = 3;        // cuántos dados suelta de golpe con «Segunda oportunidad»
export const OBJETOS_RIVAL = {
  mando: { n: 40, nombre: 'Mando de Imo', breve: 'Lag: un dado tuyo vale 1 menos en cada jugada' },
  control: { n: 23, nombre: 'Control de consola', breve: 'Suelta 2 dados en cada jugada, no 1' },
  pase: { n: 18, nombre: 'Pase de arcade', breve: 'Sus combos valen el doble' },
  omamori: { n: 19, nombre: 'Omamori de la suerte', breve: 'Su dado más alto no se puede romper, robar ni cambiar' },
  paraguas: { n: 14, nombre: 'Paraguas', breve: 'Para tu primer ataque de la ronda' },
  segunda: { n: 15, nombre: 'Segunda oportunidad', breve: `La primera vez que la alcanzas, suelta ${SEGUNDA} dados de golpe` },
};
// Por cuánto multiplican los objetos del jugador el bono de cada jugada.
const porDe = tiene => ((tiene.par || tiene.trio) ? { ...(tiene.par ? { par: 3, doblePar: 3 } : {}), ...(tiene.trio ? { trio: 3, full: 3, poker: 3 } : {}) } : null);
const tengo = objetos => Object.fromEntries((objetos || []).map(o => [o, true]));

// MI JUGADA, entera: lo que vale cada dado, la suma, el combo, por cuánto se multiplica y lo que hace además.
//   dados   [{ tipo, cara, menos }] en el orden en que los elegí (el primero es «el primer dado lanzado»)
//   con     { objetos: los que llevo, copia: lo más alto de la rival en la mesa (para mis espejos), primera: si es mi
//             primera jugada de la ronda }
// Devuelve lo de «cartas» y lo de «contar» y, además: «triple» (qué dado triplicó el Calculabot, o −1), «veces» (por
// cuánto se multiplica todo: la estrella ×2 y el Despertador ×2), «total», «monedas» (las del Dado d20) y
// «poderes» (los de los dados especiales lanzados: ladrón, fuego y dulce).
export function cuentaDeJugada(dados, con = {}) {
  const tiene = tengo(con.objetos), tipos = dados.map(d => d.tipo);
  const c = cartas(tipos, dados.map(d => d.cara), dados.map(d => d.menos || 0), con.copia || 0, tiene);
  let triple = -1;
  if (tiene.calculabot) { triple = c.valores.findIndex(x => typeof x === 'number'); if (triple >= 0) c.valores[triple] *= CALCULABOT; }
  const k = contar(c.valores, c.palos, c.rangos, porDe(tiene));
  const veces = (k.doble ? 2 : 1) * (tiene.despertador && con.primera ? 2 : 1);
  return { ...c, ...k, triple, veces, total: (k.suma + k.bono) * veces, monedas: tiene.trebol ? c.palos.filter(x => x === 'treboles').length : 0, poderes: poderes(tipos) };
}

// ================================================================ lo que juega la rival: su «tablero»
// Al empezar la ronda la rival pone en la mesa varios grupos de 3 dados; lo que suman es la puntuación que hay que
// igualar o superar. Después de cada jugada del jugador que no la alcanza, suelta un dado más (un grupo de 1 dado, «extra»).
// Un tablero es { grupos: [{ dados: [dado…], quemado, extra }], pase, paraguas, segunda }:
//   dado      { base, caras, cara, vale, palo, rango, fuera, protegido }: «vale», «palo» y «rango» salen de «cartas»;
//             «fuera»: ya no cuenta (una calavera lo rompió, un ladrón lo robó o se lo llevó la Señorita mochi);
//             «protegido»: su Omamori lo cuida (no se puede romper, robar ni cambiar)
//   quemado   el grupo perdió su combo (el fuego)
//   pase      sus combos valen el doble (su objeto «Pase de arcade»)
//   paraguas  le queda el paraguas: el próximo ataque no le hace nada
//   segunda   le queda la segunda oportunidad: la primera vez que la alcancen, suelta 3 dados de golpe
// Cada grupo se cuenta como una jugada: la suma de sus dados + su combo y, si tiene una estrella, todo ×2. Si un grupo
// pierde un dado, su combo se vuelve a mirar con los que quedan (un par sin uno de sus dos dados ya no es par).
export function dadoDeMesa(base, caras, cara) {
  const c = cartas([base], [cara]);
  return { base, caras, cara, vale: c.valores[0], palo: c.palos[0], rango: c.rangos[0], fuera: false };
}
export function cuentaDeGrupo(g, t = null) {
  const en = g.dados.filter(d => !d.fuera), c = contar(en.map(d => d.vale), en.map(d => d.palo), en.map(d => d.rango), t && t.pase ? { todas: 2 } : null);
  const bono = g.quemado ? 0 : c.bono;
  return { suma: c.suma, jugada: g.quemado ? null : c.jugada, bono, doble: c.doble, total: (c.suma + bono) * (c.doble ? 2 : 1) };
}
export const totalDeTablero = t => t.grupos.reduce((s, g) => s + cuentaDeGrupo(g, t).total, 0);
// Sus dados que siguen en la mesa y valen algo, cada uno con su grupo («i») y su sitio en él («k»).
const enPie = t => t.grupos.flatMap((g, i) => g.dados.map((d, k) => ({ d, i, k })).filter(x => !x.d.fuera && typeof x.d.vale === 'number'));
// El dado más alto que la rival tiene en la mesa (lo que copia un espejo); 0 si no le queda ninguno.
export const masAltoDeTablero = t => enPie(t).reduce((m, x) => Math.max(m, x.d.vale), 0);
// El Omamori: cuida su dado más alto (si hay varios iguales, el primero). Se pone al empezar la ronda.
export function proteger(t) {
  const x = enPie(t).reduce((m, y) => (m === null || y.d.vale > m.d.vale ? y : m), null);
  if (x) x.d.protegido = true;
  return x ? { grupo: x.i, dado: x.k } : null;
}
// LOS ATAQUES del jugador. Todos devuelven null si no hay a quién; { parado: true } si su Paraguas lo paró (y lo gasta).
//   romper (la calavera)   rompe su dado más alto que no esté protegido (si hay varios iguales, el primero)
//   robar (el ladrón)      se lleva su dado más bajo que valga algo y no esté protegido: lo que valía («vale») se le suma al jugador
//   quemar (el fuego)      quema su combo más alto (cuenta doble si ese grupo tiene estrella)
// Devuelven qué dado o qué grupo fue y cuánto bajó su total («baja»).
const parar = t => { if (!t.paraguas) return false; t.paraguas = false; return true; };
function quitar(t, mejor) {
  const antes = totalDeTablero(t), x = enPie(t).filter(y => !y.d.protegido).reduce((m, y) => (m === null || mejor(y.d.vale, m.d.vale) ? y : m), null);
  if (!x) return null;
  if (parar(t)) return { parado: true };
  x.d.fuera = true;
  return { grupo: x.i, dado: x.k, vale: x.d.vale, baja: antes - totalDeTablero(t) };
}
export const romper = t => quitar(t, (a, b) => a > b);
export const robar = t => quitar(t, (a, b) => a < b);
export function quemar(t) {
  const antes = totalDeTablero(t);
  let mejor = -1, cuanto = 0;
  t.grupos.forEach((g, i) => { const c = cuentaDeGrupo(g, t), v = c.bono * (c.doble ? 2 : 1); if (v > cuanto) { cuanto = v; mejor = i; } });
  if (mejor < 0) return null;
  if (parar(t)) return { parado: true };
  t.grupos[mejor].quemado = true;
  return { grupo: mejor, baja: antes - totalDeTablero(t) };
}
// Lo que mi jugada le hace a su tablero, en orden: cada calavera rompe su dado más alto; el ladrón roba el más bajo (lo
// que valía se me suma); el fuego quema su mejor combo. Devuelve los pasos (para animarlos), lo que me llevo
// («robado»), los giros que me devuelve el dulce y si mi escudo la frena (no responde a esta jugada).
export function atacar(t, cuenta) {
  const pasos = [];
  for (let i = 0; i < cuenta.calaveras; i++) { const r = romper(t); if (r) pasos.push({ que: 'calavera', ...r }); }
  if (cuenta.poderes.includes('ladron')) { const r = robar(t); if (r) pasos.push({ que: 'ladron', ...r }); }
  if (cuenta.poderes.includes('fuego')) { const r = quemar(t); if (r) pasos.push({ que: 'fuego', ...r }); }
  return { pasos, robado: pasos.reduce((n, x) => n + (x.que === 'ladron' && !x.parado ? x.vale : 0), 0), giros: cuenta.poderes.includes('dulce') ? 1 : 0, frena: cuenta.escudos > 0 };
}
// LA SEÑORITA MOCHI: un dado de mi mano por dos dados suyos de la mesa. «mio»: { base, caras, cara }; «cuales»: sus dos
// dados, cada uno [grupo, sitio]. Mi dado ocupa el sitio del primero (y cuenta para ella con lo que muestra); el segundo
// sale de su mesa. Devuelve null si no se puede (no son dos dados suyos en pie y sin proteger), { parado: true } si
// su Paraguas lo paró, o { llegan: sus dos dados (para mi mano), baja: cuánto bajó su total }.
export const sePuedeCambiar = (t, [g, k]) => { const d = t.grupos[g] && t.grupos[g].dados[k]; return !!d && !d.fuera && !d.protegido && !d.mio; };
export function cambiar(t, mio, cuales) {
  if (cuales.length !== 2 || String(cuales[0]) === String(cuales[1]) || !cuales.every(c => sePuedeCambiar(t, c))) return null;
  if (parar(t)) return { parado: true };
  const antes = totalDeTablero(t), [[g1, k1], [g2, k2]] = cuales, suyos = [t.grupos[g1].dados[k1], t.grupos[g2].dados[k2]];
  t.grupos[g1].dados[k1] = { ...dadoDeMesa(mio.base, mio.caras, mio.cara), mio: true };
  suyos[1].fuera = true;
  return { llegan: suyos.map(d => ({ base: d.base, caras: d.caras, cara: d.cara })), baja: antes - totalDeTablero(t) };
}
// La rival responde: suelta dados nuevos, cada uno en su propio grupo. «dados»: ya hechos con «dadoDeMesa».
export function soltarEnMesa(t, dados) {
  for (const d of dados) t.grupos.push({ dados: [d], quemado: false, extra: true });
  return totalDeTablero(t);
}

// ================================================================ la partida de 10 rondas y la tienda
// Lo que el jugador lleva de una ronda a otra («corrida»): sus dados (cada uno con sus caras), sus monedas, sus objetos
// y sus mejoras. Al ganar una ronda cobra monedas y pasa por la tienda; si no alcanza a la rival, se acaba la partida.
export const MONEDAS = { porRonda: 4, porJugada: 1 };        // al ganar una ronda: 4 monedas y 1 más por cada jugada que le sobre
export const premioDeRonda = (sobran, c = null) => MONEDAS.porRonda + MONEDAS.porJugada * Math.max(0, sobran) + (c && c.objetos.includes('jarra') ? PROPINA : 0);
export const MIN_SACO = 8;        // con la tijera no se puede bajar de 8 dados
export const MAX_CAMBIOS = 4;     // lo más que se pueden subir los giros o los descartes por ronda
export const EN_TIENDA = 4;       // cuántas ofertas enseña la tienda
export const OTRAS_OFERTAS = 1;   // lo que cuesta cambiar las ofertas

export function nuevaCorrida() {
  let n = 0;
  return { ronda: 1, monedas: 0, dados: BARAJA.map(base => ({ k: n++, base, caras: [...DADOS[base].caras] })), n, giros: GIROS, descartes: DESCARTES, turnos: TURNOS, mano: MANO, objetos: [] };
}
// Cuántas jugadas tiene en cada ronda (con el Reloj de arena, una más).
export const jugadasDe = c => c.turnos + (c.objetos.includes('reloj') ? 1 : 0);

// Lo que se vende. «clase»: qué es. «pide»: si hay que elegir un dado propio al comprarlo ('hueco': uno con un hueco
// libre; 'dado': cualquiera). «peso»: cada cuánto sale entre las ofertas. «tope»: cuándo deja de ofrecerse.
export const TIENDA = {};
// Caras de habilidad: llenan un hueco de un dado de la baraja.
for (const [cara, precio, peso] of [['escudo', 2, 2], ['trebol', 1, 2], ['estrella', 3, 3], ['calavera', 2, 2], ['comodin', 2, 3]]) {
  const h = HABILIDADES_DE_CARA[cara];
  TIENDA['cara-' + cara] = { clase: 'cara', cara, precio, peso, pide: 'hueco', nombre: h.nombre, breve: h.breve, icono: cara, tinta: h.tinta };
}
// Dados especiales: van al saco.
for (const [dado, precio] of [['picante', 3], ['doble', 3], ['espejo', 3], ['critico', 3], ['ladron', 3], ['dulce', 4], ['fuego', 3]]) {
  TIENDA['dado-' + dado] = { clase: 'dado', dado, precio, peso: 1, nombre: DADOS[dado].nombre.replace('Dado ', ''), breve: DADOS[dado].breve };
}
Object.assign(TIENDA, {
  duplicador: { clase: 'duplicador', precio: 2, peso: 2, pide: 'dado', nombre: 'Duplicador', breve: 'Copia un dado tuyo', icono: 'duplicador' },
  tijera: { clase: 'tijera', precio: 1, peso: 1.5, pide: 'dado', nombre: 'Tijera', breve: 'Saca un dado del saco', icono: 'tijera', tope: c => c.dados.length <= MIN_SACO },
  giro: { clase: 'mejora', precio: 3, peso: 1.5, nombre: '+1 giro', breve: 'En cada ronda', icono: 'giro', tope: c => c.giros >= MAX_CAMBIOS },
  descarte: { clase: 'mejora', precio: 3, peso: 1.5, nombre: '+1 descarte', breve: 'En cada ronda', icono: 'cambio', tope: c => c.descartes >= MAX_CAMBIOS },
  mano: { clase: 'mejora', precio: 6, peso: 1, nombre: 'Mano de 6', breve: 'Un dado más en tu mano', icono: 'mano', tope: c => c.mano >= MAX_MANO },
});
// Los objetos: cada uno se ofrece mientras no se tenga y quede sitio para él.
for (const [id, o] of Object.entries(OBJETOS)) {
  TIENDA['objeto-' + id] = { clase: 'objeto', objeto: id, precio: o.precio, peso: 1, nombre: o.nombre, breve: o.breve, tope: c => c.objetos.includes(id) || c.objetos.length >= MAX_OBJETOS };
}
export const huecosDe = dado => dado.caras.filter(c => c === HUECO).length;
// Lo que cuesta un artículo ahora (con la Membresía, 1 menos; nunca menos de 1) y lo que dan por vender un objeto.
export const precioDe = (c, id) => Math.max(1, TIENDA[id].precio - (c.objetos.includes('membresia') && id !== 'objeto-membresia' ? DESCUENTO : 0));
export const ventaDe = objeto => Math.floor(OBJETOS[objeto].precio / 2);
// Los dados propios sobre los que se puede usar un artículo (sus «k»); null si el artículo no pide elegir un dado.
export function objetivos(c, id) {
  const a = TIENDA[id];
  if (!a.pide) return null;
  return c.dados.filter(d => (a.pide === 'hueco' ? huecosDe(d) > 0 : true)).map(d => d.k);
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
  if (a.clase === 'cara') d.caras[d.caras.indexOf(HUECO)] = a.cara;
  else if (a.clase === 'dado') c.dados.push({ k: c.n++, base: a.dado, caras: [...DADOS[a.dado].caras] });
  else if (a.clase === 'duplicador') c.dados.push({ k: c.n++, base: d.base, caras: [...d.caras] });
  else if (a.clase === 'tijera') c.dados.splice(c.dados.indexOf(d), 1);
  else if (a.clase === 'objeto') c.objetos.push(a.objeto);
  else if (id === 'giro') c.giros++;
  else if (id === 'descarte') c.descartes++;
  else if (id === 'mano') c.mano++;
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
// Si queda algún hueco libre, la primera oferta es siempre una cara de habilidad; y si cabe algún objeto, la segunda es
// siempre un objeto. «azar()» da un número entre 0 y 1: en el juego real lo sortea el servidor del local.
export function ofertasDeTienda(c, azar) {
  const posibles = Object.keys(TIENDA).filter(id => seOfrece(c, id)), elegidas = [];
  const sortear = lista => { let x = azar() * lista.reduce((t, id) => t + TIENDA[id].peso, 0); for (const id of lista) if ((x -= TIENDA[id].peso) < 0) return id; return lista[lista.length - 1]; };
  for (const clase of ['cara', 'objeto']) { const de = posibles.filter(id => TIENDA[id].clase === clase); if (de.length) elegidas.push(sortear(de)); }
  while (elegidas.length < EN_TIENDA) {
    const quedan = posibles.filter(id => !elegidas.includes(id));
    if (!quedan.length) break;
    elegidas.push(sortear(quedan));
  }
  return elegidas;
}
