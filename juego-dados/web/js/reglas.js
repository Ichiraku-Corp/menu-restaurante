// Las reglas del juego, sin dibujos: qué caras tiene cada dado y cuánto vale un tiro.
// Es lo que usaría el servidor del local para decidir y contar cada tiro; en esta prueba lo usa el servidor de mentira.
//
//  0. Los dados de la mano ya muestran lo que valen (sale al azar cuando llegan a la mano) y se lanzan con ese resultado.
//     Si no te gustan, los descartas: se lanzan otra vez en la mano. Hay 4 descartes por partida.
//  1. El choque («Choque a la vez»): los dos eligen a escondidas de 1 a 3 dados de su mano y los lanzan al mismo tiempo.
//  2. Primero las sumas: los números de tus dados + la jugada (par +1, escalera +2, trío +3) y, si salió estrella, todo ×2.
//  3. Luego el golpe: quien saca menos baja 1 de vida. Quita 1 más si quien gana tiene una calavera a la vista, y 1 más
//     si gana por 5 o más («golpe fuerte»). Un escudo guardado para el golpe entero.
//  4. Después de cada choque cada uno roba 2 dados (la mano no pasa de 5). Cuando el saco se vacía, vuelven a él los
//     dados usados: la partida solo termina cuando alguien se queda sin vida.
//  Cada rival tiene una habilidad. La de Imo: en cada choque, un dado de tu mano queda marcado y vale 1 menos.

export const VIDA = 5;          // con cuánta vida empieza cada jugador
export const MANO = 5;          // cuántos dados caben en la mano
export const MAX_TIRO = 3;      // cuántos dados se pueden lanzar en un choque
export const DESCARTES = 4;     // cuántas veces por partida se pueden volver a lanzar dados de la mano (1 por uso, sean 1 o 5 dados)
export const ROBA = 2;          // cuántos dados llegan a la mano después de cada choque
export const GOLPE_FUERTE = 5;  // ganar por esta diferencia o más quita 1 de vida más

// Las habilidades de las rivales.
export const HABILIDADES = {
  lag: {
    nombre: 'Lag', corto: '−1 a un dado tuyo',
    texto: 'Lag: en cada choque, un dado de tu mano queda marcado con «−1» y vale 1 menos si lo lanzas en ese choque.',
    regla: 'Lag: en cada choque marca un dado tuyo con «−1»: vale 1 menos si lo lanzas.',      // para la hoja de reglas, más corto
  },
};

// Cada dado: sus caras (un número o el nombre de un símbolo), la cara que enseña en la hoja de reglas
// y sus colores (los dados normales usan los colores de la mesa).
// En los cubos, el orden de las caras es: arriba, abajo, frente, atrás, derecha, izquierda.
const hasta = n => Array.from({ length: n }, (_, i) => i + 1);
export const DADOS = {
  d6: {
    nombre: 'Dado normal', forma: 'cubo', caras: [1, 6, 2, 5, 3, 4], muestra: 6,
    ayuda: 'Dado normal: suma el número que muestra, del 1 al 6.',
  },
  // «Un d3 con 1 de cada 4 de caer en calavera»: un diamante de 8 caras con 1, 2, 3 y calavera, dos veces cada una.
  calavera: {
    nombre: 'Dado calavera', forma: 'diamante', caras: [1, 'calavera', 3, 2, 2, 3, 'calavera', 1], muestra: 'calavera',
    color: { cuerpo: '#2b1d4e', tinta: '#FAF6F0' },
    ayuda: 'Dado calavera: le sale 1, 2, 3… o calavera (1 de cada 4 veces). Si ganas el choque con una calavera en la mesa, tu golpe quita 1 de vida más.',
  },
  moneda: {
    nombre: 'Dado moneda', forma: 'cubo', caras: ['estrella', 'nada', 'estrella', 'nada', 'estrella', 'nada'], muestra: 'estrella',
    color: { cuerpo: '#F38C32', tinta: '#FFF6D6' },
    ayuda: 'Dado moneda: la mitad de las veces le sale estrella. Con estrella, la suma de tus otros dados vale el doble.',
  },
  trebol: {
    nombre: 'Dado verde', forma: 'cubo', caras: ['trebol', 'trebol', 3, 6, 4, 5], muestra: 'trebol',
    color: { cuerpo: '#2FA866', tinta: '#F4FFF0' },
    ayuda: 'Dado verde: le sale 3, 4, 5, 6 o trébol. Si lo lanzas con trébol, tus dados con 1 o 2 se lanzan otra vez.',
  },
  escudo: {
    nombre: 'Dado escudo', forma: 'cubo', caras: ['escudo', 'nada', 'escudo', 'nada', 'escudo', 'nada'], muestra: 'escudo',
    color: { cuerpo: '#2FB2E8', tinta: '#ffffff' },
    ayuda: 'Dado escudo: la mitad de las veces le sale escudo. El escudo te salva del próximo golpe.',
  },
  // Los otros dados de la tienda (por ahora no están en los sacos de prueba).
  d4: { nombre: 'Dado de 4', forma: 'd4', caras: hasta(4), muestra: 4, ayuda: 'Dado de 4 caras: suma del 1 al 4.' },
  d8: { nombre: 'Dado de 8', forma: 'd8', caras: hasta(8), muestra: 8, ayuda: 'Dado de 8 caras: suma del 1 al 8.' },
  d20: { nombre: 'Dado de 20', forma: 'd20', caras: hasta(20), muestra: 20, ayuda: 'Dado de 20 caras: suma del 1 al 20.' },
};

// Cómo se dice cada cara en un texto.
export const NOMBRES = { calavera: 'calavera', estrella: 'estrella', trebol: 'trébol', escudo: 'escudo', nada: 'nada' };
export const decir = cara => (typeof cara === 'number' ? String(cara) : NOMBRES[cara] || String(cara));

// Las jugadas de póker que se pueden armar con dados, y lo que suma cada una. «dados» dice cuántos dados hacen falta:
// con 3 dados por choque solo salen el par, la escalera y el trío (las demás quedan por si un día se lanzan más).
export const JUGADAS = [
  { id: 'repoker', nombre: 'Repóker', bono: 7, como: '5 iguales', dados: 5 },
  { id: 'poker', nombre: 'Póker', bono: 6, como: '4 iguales', dados: 4 },
  { id: 'full', nombre: 'Full', bono: 5, como: 'un trío y un par', dados: 5 },
  { id: 'trio', nombre: 'Trío', bono: 3, como: '3 iguales', dados: 3 },
  { id: 'escalera', nombre: 'Escalera', bono: 2, como: '3 seguidos', dados: 3 },
  { id: 'doblepar', nombre: 'Doble par', bono: 2, como: '2 pares', dados: 4 },
  { id: 'par', nombre: 'Par', bono: 1, como: '2 iguales', dados: 2 },
];

// La mejor jugada que hay en una lista de números (o null si no hay ninguna).
// La escalera: 3 o más números, todos seguidos; suma 1 menos que los dados que la forman (3 dados: +2).
export function jugada(numeros) {
  const veces = new Map();
  for (const n of numeros) veces.set(n, (veces.get(n) || 0) + 1);
  const grupos = [...veces.values()].sort((a, b) => b - a), distintos = [...veces.keys()].sort((a, b) => a - b);
  const seguidos = numeros.length >= 3 && distintos.length === numeros.length && distintos[distintos.length - 1] - distintos[0] === numeros.length - 1;
  const id = grupos[0] >= 5 ? 'repoker' : grupos[0] === 4 ? 'poker' : grupos[0] === 3 && grupos[1] >= 2 ? 'full' : seguidos ? 'escalera'
    : grupos[0] === 3 ? 'trio' : grupos[0] === 2 && grupos[1] === 2 ? 'doblepar' : grupos[0] === 2 ? 'par' : null;
  if (!id) return null;
  const j = JUGADAS.find(x => x.id === id);
  return id === 'escalera' ? { ...j, bono: numeros.length - 1, como: `${numeros.length} seguidos` } : j;
}

// Con un trébol a la vista se lanzan otra vez (una sola vez) los dados que sacaron 1 o 2. Devuelve cuáles.
export function aRelanzar(caras) {
  if (!caras.includes('trebol')) return [];
  return caras.map((c, i) => (c === 1 || c === 2 ? i : -1)).filter(i => i >= 0);
}

// Lo que vale cada dado al contar: su cara, menos lo que le quite la habilidad de la rival (nunca menos de 0).
export const valores = (caras, menos = []) => caras.map((c, i) => (typeof c === 'number' ? Math.max(0, c - (menos[i] || 0)) : c));

// La cuenta de un tiro ya terminado: primero las sumas.
export function contar(caras) {
  const numeros = caras.filter(c => typeof c === 'number');
  const suma = numeros.reduce((s, n) => s + n, 0), j = jugada(numeros), bono = j ? j.bono : 0, doble = caras.includes('estrella');
  return {
    suma, jugada: j, bono, doble, total: (suma + bono) * (doble ? 2 : 1),
    calavera: caras.includes('calavera'),                       // si gana, su golpe quita 1 más
    escudos: caras.filter(c => c === 'escudo').length,          // escudos que se guarda
  };
}

// El golpe de quien gana un choque: 1 de vida, 1 más con una calavera a la vista y 1 más si ganó por GOLPE_FUERTE o más.
export const golpe = (cuentaDelGanador, diferencia) => 1 + (cuentaDelGanador.calavera ? 1 : 0) + (diferencia >= GOLPE_FUERTE ? 1 : 0);
