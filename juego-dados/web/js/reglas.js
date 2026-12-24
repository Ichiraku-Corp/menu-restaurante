// Las reglas del juego, sin dibujos: qué caras tiene cada dado, cuánto vale un tiro, la partida de 10 rondas y la tienda.
// Es lo que usaría el servidor del local para decidir y contar cada tiro; en esta prueba lo usa el servidor de mentira.
//
//  LA PARTIDA SON 10 RONDAS (idea de Edgar, 24/12/2026): «es mejor empezar desde 0 con dados normales, con espacios para
//  agregar en esos huecos donde actualmente están las habilidades, los poderes, en una tienda cada ronda de 3 de vida.
//  Hazlo así para 10 rondas, en donde escala la dificultad».
//     · Se empieza desde cero: la baraja de 12 dados solo con sus cartas. Donde antes iban las caras de habilidad ahora
//       hay HUECOS (caras vacías que no valen nada).
//     · Cada ronda es un duelo corto contra la rival, a 3 de vida. En cada ronda la rival es más difícil.
//     · Al ganar una ronda se cobran monedas y se pasa por la TIENDA: caras de habilidad para llenar los huecos, dados
//       especiales, duplicadores y otras mejoras. Lo comprado se queda para el resto de la partida.
//     · Si se pierde una ronda, se acaba la partida. Ganar las 10 es ganar la partida.
//
//  LOS DADOS SON CARTAS DE PÓKER (idea de Edgar, 23/12/2026). La baraja son 12 dados de 6 caras, 3 de cada palo: entre
//  todos tienen las 52 cartas (A, 2 al 10, J, Q y K de picas, corazones, diamantes y tréboles) y 20 huecos.
//     · Los números valen lo que marcan; J, Q y K valen 10; la A vale 11.
//     · Cada dado es de un solo palo («un dado por palo», el mazo B que eligió Edgar) y lleva 4 o 5 cartas.
//     · En las caras que sobran (1 o 2 por dado) hay un hueco: en la tienda se le pone una habilidad (escudo, trébol,
//       estrella, calavera o comodín).
//
//  0. Los dados de la mano ya muestran lo que valen (sale al azar cuando llegan a la mano) y se lanzan con ese resultado.
//     Si no te gustan: GIRAR los lanza otra vez en la mano (2 giros por ronda) y DESCARTAR los saca y trae otros del
//     saco (2 descartes por ronda). Al empezar cada turno, todo lo usado y lo descartado vuelve al saco.
//  1. El choque («Choque a la vez»): los dos eligen a escondidas de 1 a 3 dados de su mano y los lanzan al mismo tiempo.
//  2. LA CINTA: cada choque se juega por un premio que está a la vista, y se ven los dos que vienen. Quien gana el choque
//     se lo lleva: «golpe» (quita 1 de vida), «golpe doble» (quita 2) o «ladrón» (quita 1 y roba un dado de la otra mano).
//     Si empatan, el premio pasa de largo. Los dados buenos son el dinero: cada uno decide en qué premio los gasta.
//  3. Primero las sumas: lo que valen tus dados + la jugada y, si salió estrella, todo ×2.
//     Las jugadas, con hasta 3 dados: par +2, color (3 del mismo palo) +6, escalera (3 seguidos) +8, trío +10 y
//     escalera de color +20. Para las jugadas cuenta la carta, no lo que vale: una J y una Q no son par.
//  4. Luego el golpe: quien saca menos pierde la vida que diga el premio, y 1 más si quien gana tiene una calavera a la
//     vista. Un escudo guardado para el golpe entero.
//  5. Después de cada choque cada uno roba 2 dados (la mano no pasa de 5): la ronda solo termina cuando alguien se
//     queda sin vida.
//  Cada rival tiene una habilidad. La de Imo: en cada choque, un dado de tu mano queda marcado y vale 1 menos.

export const VIDA = 3;          // con cuánta vida empieza cada jugador CADA RONDA (el jugador puede comprar más corazones)
export const RONDAS = 10;       // cuántas rondas tiene una partida
export const MANO = 5;          // cuántos dados caben en la mano
export const MAX_TIRO = 3;      // cuántos dados se pueden lanzar en un choque
export const GIROS = 2;         // cuántas veces por ronda se pueden GIRAR dados: se lanzan otra vez en la mano (1 por uso, sean 1 o 5 dados)
export const DESCARTES = 2;     // cuántas veces por ronda se pueden DESCARTAR dados: salen de la mano y llegan otros del saco (1 por uso)
export const ROBA = 2;          // cuántos dados llegan a la mano después de cada choque

// La cinta de premios. «peso»: cada cuánto sale (de cada 9 premios: 3 golpes, 4 golpes dobles y 2 ladrones); «golpe»:
// cuánta vida quita ganar ese choque; «roba»: además, quien gana le roba un dado de la mano al otro.
// En la pantalla cada premio se dibuja con los corazones que quita («−1 ♥», «−2 ♥») y, si roba, con el antifaz del ladrón.
export const VE_CINTA = 3;      // cuántos premios se ven: el de este choque y los dos que vienen
export const PREMIOS = {
  golpe: { nombre: 'Golpe', corto: 'quien gana quita 1 de vida', breve: 'Quien gana quita 1', peso: 3, golpe: 1 },
  doble: { nombre: 'Golpe doble', corto: 'quien gana quita 2 de vida', breve: 'Quien gana quita 2', peso: 4, golpe: 2 },
  ladron: { nombre: 'Ladrón', corto: 'quien gana quita 1 de vida y roba un dado', breve: 'Quita 1 y roba un dado', peso: 2, golpe: 1, roba: true, icono: 'ladron' },
};

// Las habilidades de las rivales.
export const HABILIDADES = {
  lag: {
    nombre: 'Lag', marca: '−1', corto: '−1 a un dado tuyo', breve: 'Un dado tuyo vale 1 menos',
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
  // --- los dados especiales: los siete dados con poder ---
  // «icono»: su marca, en la esquina de cada cara con número. «poder»: además de sumar su número, hace algo si ganas
  // el choque con él en la mesa. «corto»: su texto para la hoja de reglas. «breve»: lo mismo en cuatro o cinco palabras,
  // para la pantalla de juego (Edgar pidió poco texto: el juego se entiende viendo lo que hacen los dados).
  espejo: {
    nombre: 'Dado espejo', forma: 'cubo', caras: ['espejo', 'espejo', 'espejo', 'espejo', 'espejo', 'espejo'], muestra: 'espejo',
    color: { cuerpo: '#E3ECF7', tinta: '#2A7FB8' }, breve: 'Copia lo más alto del rival', corto: 'Vale lo que el dado más alto que lanzó tu rival.',
    ayuda: 'Dado espejo: vale lo mismo que el dado más alto que lanzó tu rival en ese choque (copia su número, no su palo). Si se ve confiada, copiará un dado alto.',
  },
  ladron: {
    nombre: 'Dado ladrón', forma: 'cubo', caras: [2, 12, 4, 10, 6, 8], muestra: 10, icono: 'ladron', poder: 'ladron',
    color: { cuerpo: '#23242E', tinta: '#FFC928' }, breve: 'Si ganas, robas un dado', corto: 'Si ganas con él, le robas un dado de la mano.',
    ayuda: 'Dado ladrón: suma su número (2, 4, 6, 8, 10 o 12). Si ganas el choque con él en la mesa, le robas a tu rival un dado de su mano: lo lanzas tú una vez.',
  },
  dulce: {
    nombre: 'Dado dulce', forma: 'cubo', caras: [2, 12, 4, 10, 6, 8], muestra: 8, icono: 'dulce', poder: 'dulce',
    color: { cuerpo: '#F7A8C8', tinta: '#8E2C5C' }, breve: 'Si ganas, +1 de vida', corto: 'Si ganas con él, recuperas 1 de vida.',
    ayuda: 'Dado dulce: suma su número (2, 4, 6, 8, 10 o 12). Si ganas el choque con él en la mesa, recuperas 1 de vida.',
  },
  fuego: {
    nombre: 'Dado fuego', forma: 'cubo', caras: [2, 12, 4, 10, 6, 8], muestra: 12, icono: 'fuego', poder: 'fuego',
    color: { cuerpo: '#E5392B', tinta: '#FFE082' }, breve: 'Si ganas, quemas su escudo', corto: 'Si ganas con él, quemas el escudo de tu rival.',
    ayuda: 'Dado fuego: suma su número (2, 4, 6, 8, 10 o 12). Si ganas el choque con él en la mesa, quemas el escudo de tu rival: el golpe pega igual.',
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
  escudo: { nombre: 'Escudo', corto: 'Te salva del próximo golpe.', breve: 'Para un golpe', tinta: '#1E8AD0' },
  trebol: { nombre: 'Trébol', corto: 'Tus dados flojos (huecos y 4 o menos) se lanzan otra vez.', breve: 'Relanza tus dados flojos', tinta: '#1E9450' },
  estrella: { nombre: 'Estrella', corto: 'Tu suma vale el doble.', breve: 'Tu suma ×2', tinta: '#E07A12' },
  calavera: { nombre: 'Calavera', corto: 'Si ganas, tu golpe quita 1 más.', breve: 'Tu golpe quita 1 más', tinta: '#4B2A86' },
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

// Las jugadas que se pueden armar con hasta 3 dados, de la mejor a la más sencilla, y lo que suma cada una.
export const JUGADAS = [
  { id: 'escaleraColor', nombre: 'Escalera de color', bono: 20, como: '3 seguidos del mismo palo', dados: 3 },
  { id: 'trio', nombre: 'Trío', bono: 10, como: '3 iguales', dados: 3 },
  { id: 'escalera', nombre: 'Escalera', bono: 8, como: '3 seguidos', dados: 3 },
  { id: 'color', nombre: 'Color', bono: 6, como: '3 del mismo palo', dados: 3 },
  { id: 'par', nombre: 'Par', bono: 2, como: '2 iguales', dados: 2 },
];

// La mejor jugada que hay en unas cartas (o null si no hay ninguna). Cada carta es { rango: su carta (un número o una
// letra), palo: su palo o null }; también vale una lista de números sueltos (sin palo). Para las jugadas cuenta la carta,
// no lo que vale: J, Q y K valen 10 pero no son iguales entre sí. La escalera y el color piden justo 3 dados con valor.
export function jugada(lista) {
  const c = lista.map(x => (typeof x === 'object' && x !== null ? x : { rango: x, palo: null }));
  const veces = new Map();
  for (const x of c) if (x.rango !== null && x.rango !== undefined) veces.set(x.rango, (veces.get(x.rango) || 0) + 1);
  const iguales = Math.max(0, ...veces.values()), tres = c.length === 3;
  // seguidos: hay una manera de sentar las tres cartas en sitios vecinos (la A puede ir antes del 2 o después de la K)
  let seguidos = false;
  if (tres) for (const a of sitios(c[0].rango)) for (const b of sitios(c[1].rango)) for (const d of sitios(c[2].rango)) { const o = [a, b, d].sort((x, y) => x - y); if (o[1] === o[0] + 1 && o[2] === o[1] + 1) seguidos = true; }
  const mismoPalo = tres && !!c[0].palo && c.every(x => x.palo === c[0].palo);
  const id = seguidos && mismoPalo ? 'escaleraColor' : iguales >= 3 ? 'trio' : seguidos ? 'escalera' : mismoPalo ? 'color' : iguales === 2 ? 'par' : null;
  return id ? JUGADAS.find(j => j.id === id) : null;
}

// Un dado flojo: muestra un hueco (o nada), o vale 4 o menos. Son los que relanza el trébol y los que la rival gira.
export const SE_RELANZA = 4;
export const esFloja = cara => cara === HUECO || cara === 'nada' || (esNumero(cara) && valorDe(cara) <= SE_RELANZA);
// Con un trébol a la vista se lanzan otra vez (una sola vez) los dados flojos. Devuelve cuáles.
export function aRelanzar(caras) {
  if (!caras.includes('trebol')) return [];
  return caras.map((c, i) => (c !== 'nada' && esFloja(c) ? i : -1)).filter(i => i >= 0);
}

// Lo más alto que valen unos dados ya lanzados (el rayo cuenta 20; un comodín solo, 10): es lo que copian los espejos del rival.
export function masAlto(caras) {
  const n = caras.map(valorDe).filter(v => v !== null);
  return n.length ? Math.max(...n) : caras.includes('comodin') ? COMODIN_SOLO : 0;
}
// Los poderes de los dados que se lanzaron (los que actúan si su dueño gana el choque): fuego, dulce, ladrón.
export const poderes = tipos => [...new Set(tipos.map(t => DADOS[t] && DADOS[t].poder).filter(Boolean))];

// Lo que vale, de qué palo es y qué carta es («rango») cada dado lanzado:
//   · un número o una letra de la baraja vale lo suyo (J, Q y K, 10; la A, 11), menos lo que le quite la habilidad de la
//     rival (nunca menos de 0); sigue siendo la misma carta para las jugadas, y lleva el palo de su dado;
//   · el rayo vale 20; el espejo, lo que copia («copia»: lo más alto que lanzó el rival; si no hay, no vale nada) y no
//     tiene palo;
//   · el comodín copia mi dado más alto de ese choque (si dos valen lo mismo, la carta más alta: K, Q, J, 10), con su
//     valor, su carta y su palo; si va solo, vale 10.
export function cartas(tipos, caras, menos = [], copia = 0) {
  const v = [], p = [], r = [];
  caras.forEach((c, i) => {
    if (esNumero(c)) { v.push(Math.max(0, valorDe(c) - (menos[i] || 0))); r.push(c); p.push(paloDe(tipos[i], c)); }
    else if (c === 'rayo') { v.push(RAYO); r.push(RAYO); p.push(null); }
    else if (c === 'espejo') { v.push(copia > 0 ? copia : 'nada'); r.push(copia > 0 ? copia : null); p.push(null); }
    else { v.push(c); r.push(null); p.push(null); }
  });
  let alto = -1;
  const pesa = i => v[i] * 100 + Math.max(0, ...sitios(r[i]));       // primero lo que vale; después, la carta más alta
  v.forEach((x, i) => { if (typeof x === 'number' && (alto < 0 || pesa(i) > pesa(alto))) alto = i; });
  caras.forEach((c, i) => { if (c === 'comodin') { v[i] = alto >= 0 ? v[alto] : COMODIN_SOLO; r[i] = alto >= 0 ? r[alto] : COMODIN_SOLO; p[i] = alto >= 0 ? p[alto] : null; } });
  return { valores: v, palos: p, rangos: r };
}
// Lo mismo, solo los valores (sin palos ni cartas).
export const valores = (caras, menos = [], copia = 0) => cartas([], caras, menos, copia).valores;

// La cuenta de un tiro ya terminado: primero las sumas. «palos» y «rangos»: el palo y la carta de cada dado (para las
// jugadas); sin «rangos», cada número es su propia carta.
export function contar(valen, palos = [], rangos = null) {
  const con = valen.map((n, i) => ({ n, palo: palos[i] || null, rango: rangos ? rangos[i] : n })).filter(x => typeof x.n === 'number');
  const suma = con.reduce((s, x) => s + x.n, 0), j = jugada(con), bono = j ? j.bono : 0, doble = valen.includes('estrella');
  return {
    suma, jugada: j, bono, doble, total: (suma + bono) * (doble ? 2 : 1),
    calavera: valen.includes('calavera'),                       // si gana, su golpe quita 1 más
    escudos: valen.filter(c => c === 'escudo').length,          // escudos que se guarda
  };
}

// --- el sentido común de los robots (la rival del juego y los jugadores del laboratorio) ---
// Cuánto se «aprecia» lanzar un grupo de dados: lo que suman (con su jugada y su estrella) y, además, lo que valen sus
// caras de habilidad en ese momento:
//   · el trébol relanzará los dados flojos del grupo: se cuenta que cada uno sacará un 5;
//   · un escudo vale 6 si no se tiene ninguno guardado, y 1 si ya hay;
//   · una calavera vale 5 si el grupo va fuerte (aprecia «gana» o más), y 1 si no.
// «copia»: lo que se supone que copiará un espejo. «conEscudo»: si ya tiene un escudo guardado.
export function aprecio(tipos, caras, menos = [], copia = 8, { conEscudo = false, gana = 14 } = {}) {
  const k = cartas(tipos, caras, menos, copia), c = contar(k.valores, k.palos, k.rangos);
  let v = c.total;
  if (caras.includes('trebol')) for (const x of caras) if (x !== 'nada' && esFloja(x)) v += (5 - (valorDe(x) || 0)) * (c.doble ? 2 : 1);
  const escudos = caras.filter(x => x === 'escudo').length;
  if (escudos) v += (conEscudo ? 1 : 6) + (escudos - 1);
  if (caras.includes('calavera')) v += v >= gana ? 5 : 1;
  return v;
}
// Lo que vale por sí sola una cara, para decidir qué dado guardar y cuál soltar.
export const loQueVale = (cara, conEscudo = false) => (esNumero(cara) ? valorDe(cara) : cara === 'rayo' ? RAYO : cara === 'comodin' ? COMODIN_SOLO : cara === 'espejo' ? 8
  : cara === 'estrella' ? 6 : cara === 'escudo' ? (conEscudo ? 1 : 6) : cara === 'calavera' ? 2 : cara === 'trebol' ? 1 : 0);
// Lo que «cuesta» lanzar un grupo, además de gastarlo: los dos mejores dados van siempre; de ahí en adelante, cada dado
// bueno (vale 5 o más) cuesta «tercero» puntos, porque los buenos se guardan para otro premio; y cada dado que no vale
// nada (un hueco, un trébol suelto…) da un pelín a favor, porque lanzarlo hace sitio en la mano.
export function penaDeTerceros(caras, tercero, conEscudo = false) {
  const v = caras.map(c => loQueVale(c, conEscudo)).sort((a, b) => b - a);
  let pena = 0;
  v.forEach((x, i) => { if (i >= 2 && x >= 5) pena += tercero; if (x < 1) pena -= 0.3; });
  return pena;
}

// El golpe de quien gana un choque: la vida que diga el premio de la cinta (1, o 2 con el golpe doble) y 1 más con una calavera a la vista.
export const golpe = (cuentaDelGanador, premio) => PREMIOS[premio].golpe + (cuentaDelGanador.calavera ? 1 : 0);

// ================================================================ la partida de 10 rondas y la tienda
// Lo que el jugador lleva de una ronda a otra («corrida»): sus dados (cada uno con sus caras), sus monedas y sus mejoras.
// Al ganar una ronda cobra monedas y pasa por la tienda; si pierde una ronda, se acaba la partida.
export const MONEDAS = { porRonda: 4, porCorazon: 1 };       // al ganar una ronda: 4 monedas y 1 más por cada corazón que le quede
export const premioDeRonda = vida => MONEDAS.porRonda + MONEDAS.porCorazon * Math.max(0, vida);
export const MIN_SACO = 8;        // con la tijera no se puede bajar de 8 dados
export const MAX_VIDA = 5;        // lo más que se puede subir la vida comprando corazones
export const MAX_CAMBIOS = 4;     // lo más que se pueden subir los giros o los descartes por ronda
export const MAX_ESCUDOS = 1;     // cuántos escudos de entrada se pueden llevar a la próxima ronda
export const EN_TIENDA = 4;       // cuántas ofertas enseña la tienda
export const OTRAS_OFERTAS = 1;   // lo que cuesta cambiar las ofertas

export function nuevaCorrida() {
  let n = 0;
  return { ronda: 1, monedas: 0, dados: BARAJA.map(base => ({ k: n++, base, caras: [...DADOS[base].caras] })), n, giros: GIROS, descartes: DESCARTES, vida: VIDA, escudo: 0 };
}

// Lo que se vende. «clase»: qué es. «pide»: si hay que elegir un dado propio al comprarlo ('hueco': uno con un hueco
// libre; 'dado': cualquiera). «peso»: cada cuánto sale entre las ofertas. «tope»: cuándo deja de ofrecerse.
export const TIENDA = {};
// Caras de habilidad: llenan un hueco de un dado de la baraja.
for (const [cara, precio, peso] of [['escudo', 3, 3], ['trebol', 1, 2], ['estrella', 3, 3], ['calavera', 2, 2], ['comodin', 3, 3]]) {
  const h = HABILIDADES_DE_CARA[cara];
  TIENDA['cara-' + cara] = { clase: 'cara', cara, precio, peso, pide: 'hueco', nombre: h.nombre, breve: h.breve, icono: cara, tinta: h.tinta };
}
// Dados especiales: van al saco.
for (const [dado, precio] of [['picante', 4], ['doble', 4], ['espejo', 3], ['critico', 3], ['ladron', 4], ['dulce', 4], ['fuego', 3]]) {
  TIENDA['dado-' + dado] = { clase: 'dado', dado, precio, peso: 1, nombre: DADOS[dado].nombre.replace('Dado ', ''), breve: DADOS[dado].breve };
}
Object.assign(TIENDA, {
  duplicador: { clase: 'duplicador', precio: 3, peso: 2, pide: 'dado', nombre: 'Duplicador', breve: 'Copia un dado tuyo', icono: 'duplicador' },
  tijera: { clase: 'tijera', precio: 1, peso: 1.5, pide: 'dado', nombre: 'Tijera', breve: 'Saca un dado del saco', icono: 'tijera', tope: c => c.dados.length <= MIN_SACO },
  giro: { clase: 'mejora', precio: 3, peso: 1.5, nombre: '+1 giro', breve: 'En cada ronda', icono: 'giro', tope: c => c.giros >= MAX_CAMBIOS },
  descarte: { clase: 'mejora', precio: 3, peso: 1.5, nombre: '+1 descarte', breve: 'En cada ronda', icono: 'cambio', tope: c => c.descartes >= MAX_CAMBIOS },
  corazon: { clase: 'mejora', precio: 9, peso: 1.5, nombre: '+1 corazón', breve: 'En cada ronda', icono: 'corazon', tope: c => c.vida >= MAX_VIDA },
  escudo: { clase: 'mejora', precio: 5, peso: 2, nombre: 'Escudo', breve: 'Para la próxima ronda', icono: 'escudo', tope: c => c.escudo >= MAX_ESCUDOS },
});
export const huecosDe = dado => dado.caras.filter(c => c === HUECO).length;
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
export const puedeComprar = (c, id) => seOfrece(c, id) && c.monedas >= TIENDA[id].precio;
// Comprar: cobra y aplica el artículo. «k»: el dado elegido, si el artículo lo pide. Devuelve si se pudo.
export function comprar(c, id, k = null) {
  const a = TIENDA[id];
  if (!a || !puedeComprar(c, id)) return false;
  const o = objetivos(c, id), d = o ? c.dados.find(x => x.k === k) : null;
  if (o && (!d || !o.includes(k))) return false;
  if (a.clase === 'cara') d.caras[d.caras.indexOf(HUECO)] = a.cara;
  else if (a.clase === 'dado') c.dados.push({ k: c.n++, base: a.dado, caras: [...DADOS[a.dado].caras] });
  else if (a.clase === 'duplicador') c.dados.push({ k: c.n++, base: d.base, caras: [...d.caras] });
  else if (a.clase === 'tijera') c.dados.splice(c.dados.indexOf(d), 1);
  else if (id === 'giro') c.giros++;
  else if (id === 'descarte') c.descartes++;
  else if (id === 'corazon') c.vida++;
  else if (id === 'escudo') c.escudo++;
  c.monedas -= a.precio;
  return true;
}

// Las ofertas de la tienda: EN_TIENDA artículos distintos, sorteados según su peso entre los que todavía sirven de algo.
// Si queda algún hueco libre, la primera oferta es siempre una cara de habilidad. «azar()» da un número entre 0 y 1: en
// el juego real lo sortea el servidor del local.
export function ofertasDeTienda(c, azar) {
  const posibles = Object.keys(TIENDA).filter(id => seOfrece(c, id)), elegidas = [];
  const sortear = lista => { let x = azar() * lista.reduce((t, id) => t + TIENDA[id].peso, 0); for (const id of lista) if ((x -= TIENDA[id].peso) < 0) return id; return lista[lista.length - 1]; };
  const caras = posibles.filter(id => TIENDA[id].clase === 'cara');
  if (caras.length) elegidas.push(sortear(caras));
  while (elegidas.length < EN_TIENDA) {
    const quedan = posibles.filter(id => !elegidas.includes(id));
    if (!quedan.length) break;
    elegidas.push(sortear(quedan));
  }
  return elegidas;
}
