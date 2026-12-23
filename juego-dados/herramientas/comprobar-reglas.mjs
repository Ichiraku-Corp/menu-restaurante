// Repasa TODAS las combinaciones posibles de 0 a 5 dados normales (con y sin estrella) y compara la cuenta del juego
// (web/js/reglas.js) con otra calculadora escrita aparte. Revisa también el trébol, la marca «−1» de la rival y el golpe
// (1, más 1 con calavera, más 1 si se gana por 5 o más), y dice cada cuánto sale cada jugada con 3 dados, que es lo
// más que se lanza en un choque.
// uso: node comprobar-reglas.mjs
import { contar, aRelanzar, valores, golpe, JUGADAS, DESCARTES, MAX_TIRO, ROBA, GOLPE_FUERTE } from '../web/js/reglas.js';

function aparte(nums) {                         // la jugada, mirando los números ordenados
  const o = [...nums].sort((a, b) => a - b), grupos = [];
  for (let i = 0; i < o.length;) { let j = i; while (j < o.length && o[j] === o[i]) j++; grupos.push(j - i); i = j; }
  grupos.sort((a, b) => b - a);
  const forma = grupos.join('');
  if (forma === '5') return ['Repóker', 7];
  if (forma.startsWith('4')) return ['Póker', 6];
  if (forma === '32') return ['Full', 5];
  if (o.length >= 3 && grupos[0] === 1 && o[o.length - 1] - o[0] === o.length - 1) return ['Escalera', o.length - 1];      // 3 o más, todos seguidos
  if (forma.startsWith('3')) return ['Trío', 3];
  if (forma.startsWith('22')) return ['Doble par', 2];
  if (forma.startsWith('2')) return ['Par', 1];
  return ['Nada', 0];
}
let revisadas = 0, fallos = 0;
const cada = {};
for (let n = 0; n <= 5; n++) {
  const total = 6 ** n;
  for (let k = 0; k < total; k++) {
    const nums = []; for (let i = 0, r = k; i < n; i++, r = Math.floor(r / 6)) nums.push(1 + (r % 6));
    const [nombre, bono] = aparte(nums), suma = nums.reduce((a, b) => a + b, 0);
    for (const extra of [[], ['estrella'], ['calavera', 'nada'], ['estrella', 'escudo', 'trebol']]) {
      const c = contar([...nums, ...extra]), doble = extra.includes('estrella');
      const bien = c.suma === suma && c.bono === bono && (c.jugada ? c.jugada.nombre : 'Nada') === nombre && c.total === (suma + bono) * (doble ? 2 : 1)
        && c.calavera === extra.includes('calavera') && c.escudos === extra.filter(x => x === 'escudo').length;
      revisadas++;
      if (!bien) { fallos++; if (fallos < 6) console.log('NO CUADRA', nums, extra, c); }
    }
    if (n === MAX_TIRO) cada[nombre] = (cada[nombre] || 0) + 1;
  }
}
// el trébol: solo relanza los dados con 1 o 2, y solo si hay trébol
const casos = [[[1, 2, 3, 'trebol'], [0, 1]], [[1, 2, 3], []], [['trebol', 'nada', 'calavera', 2], [3]], [['trebol'], []], [[2, 2, 'trebol', 'trebol', 6], [0, 1]]];
for (const [caras, debe] of casos) { revisadas++; if (JSON.stringify(aRelanzar(caras)) !== JSON.stringify(debe)) { fallos++; console.log('TRÉBOL NO CUADRA', caras, aRelanzar(caras)); } }
// la marca «−1» de la rival: resta 1 solo a los números marcados, nunca baja de 0 y no toca los símbolos
const marcas = [[[5, 5, 'estrella'], [0, 1, 0], [5, 4, 'estrella'], 18], [[1, 6], [1, 0], [0, 6], 6], [['calavera', 3], [1, 0], ['calavera', 3], 3], [[6, 5, 4, 3, 2], [1, 0, 0, 0, 0], [5, 5, 4, 3, 2], 20], [[4, 4], [], [4, 4], 9]];
for (const [caras, menos, debe, total] of marcas) {
  const v = valores(caras, menos); revisadas++;
  if (JSON.stringify(v) !== JSON.stringify(debe) || contar(v).total !== total) { fallos++; console.log('LA MARCA NO CUADRA', caras, menos, v, contar(v).total); }
}
if (DESCARTES !== 4) { fallos++; console.log('LOS DESCARTES POR PARTIDA NO SON 4'); }
// el golpe: 1 de vida, 1 más con calavera y 1 más si se gana por 5 o más
for (const [calavera, dif, debe] of [[false, 1, 1], [false, 4, 1], [false, 5, 2], [false, 12, 2], [true, 1, 2], [true, 4, 2], [true, 5, 3], [true, 30, 3]]) {
  revisadas++;
  if (golpe({ calavera }, dif) !== debe) { fallos++; console.log('EL GOLPE NO CUADRA', calavera, dif, golpe({ calavera }, dif)); }
}
if (MAX_TIRO !== 3 || ROBA !== 2 || GOLPE_FUERTE !== 5) { fallos++; console.log('NO SON LAS REGLAS DE «CHOQUE A LA VEZ»: 3 dados por choque, robar 2 y golpe fuerte por 5'); }
console.log(`Cuentas revisadas: ${revisadas} · no cuadran: ${fallos}`);
console.log(`Con ${MAX_TIRO} dados normales lanzados al azar, de cada 100 tiros sale:`);
for (const nombre of [...JUGADAS.filter(j => j.dados <= MAX_TIRO).map(j => j.nombre), 'Nada']) console.log(`  ${nombre.padEnd(10)} ${(100 * (cada[nombre] || 0) / 6 ** MAX_TIRO).toFixed(1).padStart(5)}`);
process.exit(fallos ? 1 : 0);
