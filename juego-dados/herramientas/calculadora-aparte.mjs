// LA CALCULADORA APARTE: las cuentas del juego escritas otra vez, de la manera lenta y segura, sin usar nada de
// web/js/reglas.js. La usan el repaso de las reglas (comprobar-reglas.mjs) y el robot que juega partidas enteras
// (jugar-solo.mjs) para comprobar que el juego cuenta lo que se acordó.

// Lo acordado: lo que suma cada combo con hasta 5 dados (cuenta solo el mejor), y lo que suma de más cada dado que
// alarga una escalera, un color o una escalera de color.
export const COMBOS = { poker: 36, escaleraColor: 26, full: 24, trio: 14, escalera: 10, doblePar: 10, color: 8, par: 4 }, CRECE = 6;
// Los objetos del jugador y lo que cuestan; y los precios de toda la tienda.
export const MIS_OBJETOS = { calculabot: 8, trebol: 5, mochi: 6, despertador: 6, rey: 4, sol: 4, luna: 4, pan: 3, par: 3, trio: 3, reloj: 5, extintor: 3, galletas: 3, jarra: 4, membresia: 4 };
export const PRECIOS = {
  'cara-escudo': 2, 'cara-trebol': 1, 'cara-estrella': 3, 'cara-calavera': 2, 'cara-comodin': 2,
  'dado-picante': 3, 'dado-doble': 3, 'dado-espejo': 3, 'dado-critico': 3, 'dado-ladron': 3, 'dado-dulce': 4, 'dado-fuego': 3,
  duplicador: 2, tijera: 1, giro: 3, descarte: 3, mano: 6,
  ...Object.fromEntries(Object.entries(MIS_OBJETOS).map(([id, p]) => ['objeto-' + id, p])),
};
export const esCarta = c => typeof c === 'number' || ['A', 'J', 'Q', 'K'].includes(c);
// Lo que vale una carta en la suma, y los puestos que puede ocupar en una escalera (la A, el primero o el último).
export const valeAparte = c => (typeof c === 'number' ? c : c === 'A' ? 11 : 10);
export const puestos = c => (c === 'A' ? [1, 14] : c === 'J' ? [11] : c === 'Q' ? [12] : c === 'K' ? [13] : typeof c === 'number' && c >= 1 && c <= 10 ? [c] : []);
// ¿Unas cartas, todas, son seguidas? (probando la A en sus dos puestos)
export function seguidas(cs) {
  const prueba = (i, usados) => {
    if (i === cs.length) { const o = [...usados].sort((a, b) => a - b); return o.every((x, k) => k === 0 || x === o[k - 1] + 1); }
    return puestos(cs[i][0]).some(p => !usados.includes(p) && prueba(i + 1, [...usados, p]));
  };
  return prueba(0, []);
}
// El mejor combo de unas cartas, mirando TODOS sus subgrupos. cs: cada carta es [carta, palo o null].
// «por»: por cuánto se multiplica cada combo. Devuelve [id, bono] o null.
export function mejorAparte(cs, por = {}) {
  let mejor = null;
  const apunta = (id, bono) => { const b = bono * (por[id] || por.todas || 1), orden = Object.keys(COMBOS); if (!mejor || b > mejor[1] || (b === mejor[1] && orden.indexOf(id) < orden.indexOf(mejor[0]))) mejor = [id, b]; };
  for (let m = 1; m < (1 << cs.length); m++) {
    const g = cs.filter((_, i) => m & (1 << i)), n = g.length, cartas = g.map(x => x[0]), iguales = cartas.every(c => c === cartas[0]);
    const unPalo = g.every(x => x[1] && x[1] === g[0][1]), enFila = n >= 3 && seguidas(g);
    if (iguales && n === 2) apunta('par', COMBOS.par);
    if (iguales && n === 3) apunta('trio', COMBOS.trio);
    if (iguales && n === 4) apunta('poker', COMBOS.poker);
    if (n >= 3 && unPalo) apunta('color', COMBOS.color + CRECE * (n - 3));
    if (enFila) apunta('escalera', COMBOS.escalera + CRECE * (n - 3));
    if (enFila && unPalo) apunta('escaleraColor', COMBOS.escaleraColor + CRECE * (n - 3));
    if (n === 4 || n === 5) {                       // dos grupos de cartas iguales, de cartas distintas: 2 + 2 (doble par) o 3 + 2 (full)
      const veces = {}; for (const c of cartas) veces[c] = (veces[c] || 0) + 1;
      const v = Object.values(veces).sort((a, b) => b - a);
      if (n === 4 && v.length === 2 && v[0] === 2) apunta('doblePar', COMBOS.doblePar);
      if (n === 5 && v.length === 2 && v[0] === 3) apunta('full', COMBOS.full);
    }
  }
  return mejor;
}
// MI JUGADA, contada paso a paso, como se le explicaría a alguien. dados: [{ palo: el palo de su dado (o null), cara,
// menos }], en el orden en que se eligieron. «copia»: lo que vale el dado más alto de la rival (para el espejo).
const ROJOS = ['corazones', 'diamantes'], NEGROS = ['picas', 'treboles'];
export function jugadaAparte(dados, objetos, primera, copia = 0) {
  const tiene = Object.fromEntries(objetos.map(o => [o, true]));
  // 1. lo que vale cada dado
  const v = dados.map(d => {
    if (esCarta(d.cara)) {
      const palo = d.palo || null;
      let n = Math.max(0, valeAparte(d.cara) - (d.menos || 0));
      if (tiene.rey && ['J', 'Q', 'K'].includes(d.cara)) n += 5;
      if (tiene.sol && ROJOS.includes(palo)) n += 3;
      if (tiene.luna && NEGROS.includes(palo)) n += 3;
      return { n, carta: d.cara, palo };
    }
    if (d.cara === 'rayo') return { n: 20, carta: 20, palo: null };
    if (d.cara === 'espejo') return copia > 0 ? { n: copia, carta: copia, palo: null } : { n: null, carta: null, palo: null, cara: 'nada' };
    if (d.cara === 'hueco' && tiene.pan) return { n: 6, carta: null, palo: null };
    return { n: null, carta: null, palo: null, cara: d.cara };
  });
  // 2. el comodín copia el dado más alto (si empatan, la carta más alta)
  const pesa = x => x.n * 100 + Math.max(0, ...puestos(x.carta));
  const alto = v.filter(x => x.n !== null).sort((a, b) => pesa(b) - pesa(a))[0];
  for (const x of v) if (x.cara === 'comodin') { if (alto) { x.n = alto.n; x.carta = alto.carta; x.palo = alto.palo; } else { x.n = 10; x.carta = 10; x.palo = null; } }
  // 3. el Calculabot triplica el primer dado que vale algo
  const primero = v.findIndex(x => x.n !== null);
  if (tiene.calculabot && primero >= 0) v[primero].n *= 3;
  // 4. la suma y el mejor combo (con el Par y el Trío, esos combos valen ×3)
  const suma = v.reduce((s, x) => s + (x.n || 0), 0), por = { ...(tiene.par ? { par: 3, doblePar: 3 } : {}), ...(tiene.trio ? { trio: 3, full: 3, poker: 3 } : {}) };
  const m = mejorAparte(v.filter(x => x.n !== null && x.carta !== null).map(x => [x.carta, x.palo]), por), bono = m ? m[1] : 0;
  // 5. lo que multiplica todo: la estrella y, en la primera jugada de la ronda, el Despertador
  const veces = (dados.some(d => d.cara === 'estrella') ? 2 : 1) * (tiene.despertador && primera ? 2 : 1);
  return { valores: v.map(x => (x.n === null ? x.cara : x.n)), suma, id: m ? m[0] : null, bono, veces, total: (suma + bono) * veces, triple: tiene.calculabot ? primero : -1,
    monedas: tiene.trebol ? v.filter(x => x.palo === 'treboles').length : 0, calaveras: dados.filter(d => d.cara === 'calavera').length, escudos: dados.filter(d => d.cara === 'escudo').length };
}
// LA MESA DE LA RIVAL: lo que suma un grupo (sus dados que siguen en la mesa + su combo, si no se lo quemaron, y ×2 si
// tiene una estrella) y lo que suma toda. Con su Pase de arcade, sus combos valen el doble.
// Cada dado: { cara, vale, palo, rango, fuera }.
export function grupoAparte(g, pase = false) {
  const en = g.dados.filter(x => !x.fuera), numeros = en.filter(x => typeof x.vale === 'number');
  const m = g.quemado ? null : mejorAparte(numeros.filter(x => x.rango !== null && x.rango !== undefined).map(x => [x.rango, x.palo || null]), pase ? { todas: 2 } : {});
  return { bono: m ? m[1] : 0, id: m ? m[0] : null, total: (numeros.reduce((n, x) => n + x.vale, 0) + (m ? m[1] : 0)) * (en.some(x => x.cara === 'estrella') ? 2 : 1), doble: en.some(x => x.cara === 'estrella') };
}
export const totalDeMesaAparte = t => t.grupos.reduce((s, g) => s + grupoAparte(g, !!t.pase).total, 0);
// Mis ataques, en orden: cada calavera rompe su dado más alto (que no esté protegido; si empatan, el primero); el
// ladrón se lleva el más bajo; el fuego quema su mejor combo. Su paraguas para el primero. Cambia la mesa «t» (hay que
// pasarle una copia) y devuelve lo que robó el ladrón y los ataques que hubo: [{ que, parado }].
export function atacarAparte(t, calaveras, poderes) {
  const enPie = () => t.grupos.flatMap(g => g.dados).filter(x => !x.fuera && typeof x.vale === 'number' && !x.protegido);
  const parar = () => { if (!t.paraguas) return false; t.paraguas = false; return true; };
  const hechos = []; let robado = 0;
  const quitar = (que, mejor) => {
    const x = enPie().reduce((m, y) => (m === null || mejor(y.vale, m.vale) ? y : m), null);
    if (!x) return;
    if (parar()) { hechos.push({ que, parado: true }); return; }
    x.fuera = true; hechos.push({ que, parado: false });
    if (que === 'ladron') robado += x.vale;
  };
  for (let i = 0; i < calaveras; i++) quitar('calavera', (a, b) => a > b);
  if (poderes.includes('ladron')) quitar('ladron', (a, b) => a < b);
  if (poderes.includes('fuego')) {
    let mejor = null, cuanto = 0;
    for (const g of t.grupos) { const c = grupoAparte(g, !!t.pase), v = c.bono * (c.doble ? 2 : 1); if (v > cuanto) { cuanto = v; mejor = g; } }
    if (mejor) { if (parar()) hechos.push({ que: 'fuego', parado: true }); else { mejor.quemado = true; hechos.push({ que: 'fuego', parado: false }); } }
  }
  return { robado, hechos };
}
