// Las reglas del juego, sin dibujos: qué caras tiene cada dado y cuánto vale un tiro.
// Es lo que usaría el servidor del local para decidir y contar cada tiro; en esta prueba lo usa el servidor de mentira.
//
//  0. Los dados de la mano ya muestran lo que valen (sale al azar cuando llegan a la mano) y se lanzan con ese resultado.
//     Si no te gustan, los descartas: se lanzan otra vez en la mano. Hay 4 descartes por partida.
//  1. El choque («Choque a la vez»): los dos eligen a escondidas de 1 a 3 dados de su mano y los lanzan al mismo tiempo.
//  2. Primero las sumas: los números de tus dados + la jugada (par +1, trío +3) y, si salió estrella, todo ×2.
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
    corto: 'Suma el número que muestra.',
    ayuda: 'Dado normal: suma el número que muestra, del 1 al 6.',
  },
  // «Un d3 con 1 de cada 4 de caer en calavera»: un diamante de 8 caras con 1, 2, 3 y calavera, dos veces cada una.
  calavera: {
    nombre: 'Dado calavera', forma: 'diamante', caras: [1, 'calavera', 3, 2, 2, 3, 'calavera', 1], muestra: 'calavera',
    color: { cuerpo: '#2b1d4e', tinta: '#FAF6F0' }, corto: 'Sale 1, 2, 3 o calavera: si ganas, tu golpe quita 1 más.',
    ayuda: 'Dado calavera: le sale 1, 2, 3… o calavera (1 de cada 4 veces). Si ganas el choque con una calavera en la mesa, tu golpe quita 1 de vida más.',
  },
  moneda: {
    nombre: 'Dado moneda', forma: 'cubo', caras: ['estrella', 'nada', 'estrella', 'nada', 'estrella', 'nada'], muestra: 'estrella',
    color: { cuerpo: '#F38C32', tinta: '#FFF6D6' }, corto: 'La mitad de las veces sale estrella: tu suma vale el doble.',
    ayuda: 'Dado moneda: la mitad de las veces le sale estrella. Con estrella, la suma de tus otros dados vale el doble.',
  },
  trebol: {
    nombre: 'Dado verde', forma: 'cubo', caras: ['trebol', 'trebol', 3, 6, 4, 5], muestra: 'trebol',
    color: { cuerpo: '#2FA866', tinta: '#F4FFF0' }, corto: 'Sale 3, 4, 5, 6 o trébol: tus 1 y 2 se lanzan otra vez.',
    ayuda: 'Dado verde: le sale 3, 4, 5, 6 o trébol. Si lo lanzas con trébol, tus dados con 1 o 2 se lanzan otra vez.',
  },
  escudo: {
    nombre: 'Dado escudo', forma: 'cubo', caras: ['escudo', 'nada', 'escudo', 'nada', 'escudo', 'nada'], muestra: 'escudo',
    color: { cuerpo: '#2FB2E8', tinta: '#ffffff' }, corto: 'La mitad de las veces sale escudo: te salva de un golpe.',
    ayuda: 'Dado escudo: la mitad de las veces le sale escudo. El escudo te salva del próximo golpe.',
  },
  // --- Los dados con poder del plan, adaptados al choque a la vez (23/12/2026) ---
  // «icono»: su marca, en la esquina de cada cara con número. «poder»: además de sumar su número, hace algo si ganas
  // el choque con él en la mesa. «corto»: su texto para la hoja de reglas.
  // Se probaron antes en el laboratorio: con el poder en una cara aparte (sin número) el saco empeoraba.
  espejo: {
    nombre: 'Dado espejo', forma: 'cubo', caras: ['espejo', 'espejo', 'espejo', 'espejo', 'espejo', 'espejo'], muestra: 'espejo',
    color: { cuerpo: '#E3ECF7', tinta: '#2A7FB8' }, corto: 'Vale lo que el dado más alto que lanzó tu rival.',
    ayuda: 'Dado espejo: vale lo mismo que el dado más alto que lanzó tu rival en ese choque. Si se ve confiada, copiará un dado alto.',
  },
  ladron: {
    nombre: 'Dado ladrón', forma: 'cubo', caras: [1, 6, 2, 5, 3, 4], muestra: 5, icono: 'ladron', poder: 'ladron',
    color: { cuerpo: '#23242E', tinta: '#FFC928' }, corto: 'Si ganas con él, le robas un dado de la mano.',
    ayuda: 'Dado ladrón: suma su número. Si ganas el choque con él en la mesa, le robas a tu rival un dado de su mano: lo lanzas tú una vez.',
  },
  dulce: {
    nombre: 'Dado dulce', forma: 'cubo', caras: [1, 6, 2, 5, 3, 4], muestra: 4, icono: 'dulce', poder: 'dulce',
    color: { cuerpo: '#F7A8C8', tinta: '#8E2C5C' }, corto: 'Si ganas con él, recuperas 1 de vida.',
    ayuda: 'Dado dulce: suma su número. Si ganas el choque con él en la mesa, recuperas 1 de vida.',
  },
  fuego: {
    nombre: 'Dado fuego', forma: 'cubo', caras: [1, 6, 2, 5, 3, 4], muestra: 6, icono: 'fuego', poder: 'fuego',
    color: { cuerpo: '#E5392B', tinta: '#FFE082' }, corto: 'Si ganas con él, quemas el escudo de tu rival.',
    ayuda: 'Dado fuego: suma su número. Si ganas el choque con él en la mesa, quemas el escudo de tu rival: el golpe pega igual.',
  },
  // Un dado de 20 caras: tres veces cada número del 1 al 6 y dos rayos (1 de cada 10 tiros). El rayo vale 10.
  critico: {
    nombre: 'Dado crítico', forma: 'd20', caras: [1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6, 'rayo', 'rayo'], muestra: 'rayo',
    color: { cuerpo: '#EA5BA6', tinta: '#ffffff' }, corto: '20 caras. Casi siempre saca del 1 al 6; el rayo vale 10.',
    ayuda: 'Dado crítico: un dado de 20 caras. Casi siempre saca del 1 al 6; 1 de cada 10 veces saca el rayo, que vale 10.',
  },
  picante: {
    nombre: 'Dado picante', forma: 'cubo', caras: [3, 6, 4, 5, 4, 5], muestra: 3, icono: 'picante',
    color: { cuerpo: '#8E1B2E', tinta: '#FFE9D6' }, corto: 'Nunca saca menos de 3.',
    ayuda: 'Dado picante: nunca saca menos de 3. Sus caras son 3, 4, 4, 5, 5 y 6.',
  },
  // Un dado de 4 caras que se lee en la punta de arriba; sus números ya vienen dobles.
  doble: {
    nombre: 'Dado doble', forma: 'd4', caras: [2, 4, 6, 8], muestra: 8,
    color: { cuerpo: '#FFC928', tinta: '#18244f' }, corto: '4 caras con números dobles: 2, 4, 6 y 8.',
    ayuda: 'Dado doble: un dado de 4 caras con los números ya dobles: 2, 4, 6 y 8.',
  },
  // Los otros dados de la tienda (por ahora no están en los sacos de prueba).
  d4: { nombre: 'Dado de 4', forma: 'd4', caras: hasta(4), muestra: 4, ayuda: 'Dado de 4 caras: suma del 1 al 4.' },
  d8: { nombre: 'Dado de 8', forma: 'd8', caras: hasta(8), muestra: 8, ayuda: 'Dado de 8 caras: suma del 1 al 8.' },
  d20: { nombre: 'Dado de 20', forma: 'd20', caras: hasta(20), muestra: 20, ayuda: 'Dado de 20 caras: suma del 1 al 20.' },
};

// Cómo se dice cada cara en un texto.
export const NOMBRES = { calavera: 'calavera', estrella: 'estrella', trebol: 'trébol', escudo: 'escudo', nada: 'nada', espejo: 'espejo', rayo: 'rayo' };
export const decir = cara => (typeof cara === 'number' ? String(cara) : NOMBRES[cara] || String(cara));

// Las jugadas de póker que se pueden armar con dados, de la más difícil a la más fácil, y lo que suma cada una.
// «dados» dice cuántos dados hacen falta: con 3 dados por choque solo salen el par y el trío (las demás quedan por si
// un día se lanzan más dados; Edgar pidió que NO haya escalera de 3).
export const JUGADAS = [
  { id: 'repoker', nombre: 'Repóker', bono: 7, como: '5 iguales', dados: 5 },
  { id: 'poker', nombre: 'Póker', bono: 6, como: '4 iguales', dados: 4 },
  { id: 'full', nombre: 'Full', bono: 5, como: 'un trío y un par', dados: 5 },
  { id: 'escalera', nombre: 'Escalera', bono: 4, como: '5 seguidos', dados: 5 },
  { id: 'trio', nombre: 'Trío', bono: 3, como: '3 iguales', dados: 3 },
  { id: 'doblepar', nombre: 'Doble par', bono: 2, como: '2 pares', dados: 4 },
  { id: 'par', nombre: 'Par', bono: 1, como: '2 iguales', dados: 2 },
];

// La mejor jugada que hay en una lista de números (o null si no hay ninguna).
export function jugada(numeros) {
  const veces = new Map();
  for (const n of numeros) veces.set(n, (veces.get(n) || 0) + 1);
  const grupos = [...veces.values()].sort((a, b) => b - a), distintos = [...veces.keys()].sort((a, b) => a - b);
  const seguidos = numeros.length >= 5 && distintos.length === numeros.length && distintos[distintos.length - 1] - distintos[0] === numeros.length - 1;
  const id = grupos[0] >= 5 ? 'repoker' : grupos[0] === 4 ? 'poker' : grupos[0] === 3 && grupos[1] >= 2 ? 'full' : seguidos ? 'escalera'
    : grupos[0] === 3 ? 'trio' : grupos[0] === 2 && grupos[1] === 2 ? 'doblepar' : grupos[0] === 2 ? 'par' : null;
  return id ? JUGADAS.find(j => j.id === id) : null;
}

// Con un trébol a la vista se lanzan otra vez (una sola vez) los dados que sacaron 1 o 2. Devuelve cuáles.
export function aRelanzar(caras) {
  if (!caras.includes('trebol')) return [];
  return caras.map((c, i) => (c === 1 || c === 2 ? i : -1)).filter(i => i >= 0);
}

// El rayo del dado crítico vale 10.
export const RAYO = 10;
// El número más alto que muestran unos dados ya lanzados (el rayo cuenta como 10): es lo que copian los espejos del rival.
export const masAlto = caras => Math.max(0, ...caras.map(c => (c === 'rayo' ? RAYO : c)).filter(c => typeof c === 'number'));
// Los poderes de los dados que se lanzaron (los que actúan si su dueño gana el choque): fuego, dulce, ladrón.
export const poderes = tipos => [...new Set(tipos.map(t => DADOS[t] && DADOS[t].poder).filter(Boolean))];

// Lo que vale cada dado al contar: su número, menos lo que le quite la habilidad de la rival (nunca menos de 0).
// El rayo vale 10 y el espejo, lo que copia («copia»: el número más alto del rival; si no hay, no vale nada).
export const valores = (caras, menos = [], copia = 0) => caras.map((c, i) => (
  typeof c === 'number' ? Math.max(0, c - (menos[i] || 0)) : c === 'rayo' ? RAYO : c === 'espejo' ? (copia > 0 ? copia : 'nada') : c));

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
