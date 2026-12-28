// LA CALCULADORA APARTE: las cuentas del juego escritas otra vez, de la manera lenta y segura, sin usar nada de
// web/js/reglas.js. La usan el repaso de las reglas (comprobar-reglas.mjs) y el robot que juega partidas enteras
// (jugar-solo.mjs) para comprobar que el juego cuenta lo que se acordó.

// Lo acordado. TODOS LOS DADOS SON DE 20 CARAS (Edgar, 28/12/2026). Un dado normal trae las 13 cartas de su palo (2 al
// 10, J, Q, K y A) y 7 caras vacías, que no valen nada. Una habilidad ocupa 3 caras vacías: en un dado caben 2.
export const CARTAS_APARTE = [2, 3, 4, 5, 6, 7, 8, 9, 10, 'J', 'Q', 'K', 'A'];
export const VACIA = 'vacio', VACIAS = 7, POR_HABILIDAD_APARTE = 3;
const veces = (n, x) => Array(n).fill(x);
// Las caras de cada dado: el normal (y los especiales que son como él: dorado, neón, dulce, ladrón y doble), el electro
// (3 de sus caras vacías son rayos), el espejo (las 20 son espejos) y el picante (sin caras vacías: repite del 8 a la A).
export const CARAS_DE = {
  normal: [...CARTAS_APARTE, ...veces(VACIAS, VACIA)],
  electro: [...CARTAS_APARTE, ...veces(3, 'rayo'), ...veces(VACIAS - 3, VACIA)],
  espejo: veces(20, 'espejo'),
  picante: [...CARTAS_APARTE, 8, 9, 10, 'J', 'Q', 'K', 'A'],
};
export const carasDeDado = base => CARAS_DE[base] || CARAS_DE.normal;
export const PRECIO_DE_DADO = 3;
export const PALOS_APARTE = ['picas', 'corazones', 'diamantes', 'treboles'], HABILIDADES_APARTE = ['escudo', 'trebol', 'estrella', 'calavera', 'comodin'];
// La partida: 9 rondas (la jefa, cada 3), 5 jugadas, 5 casillas, mano de 7, 3 vueltas por ronda (se pueden comprar
// hasta 5), 20 dados de 20 caras (5 por palo), y el saco nunca baja de 12.
export const PARTIDA_APARTE = { rondas: 9, jefaCada: 3, jugadas: 5, casillas: 5, mano: 7, tiro: 5, vueltas: 3, maxVueltas: 5, porPalo: 5, minSaco: 12, objetos: 5, fichas: 3, porCasilla: 2 };
// LOS COMBOS: por cuánto multiplica cada uno los dados que lo forman (cuenta solo uno: el que más suma). El full es un
// trío (×3) y un par (×2). El orden es del mejor al más sencillo: con el mismo resultado, gana el que va antes.
export const COMBOS = { escaleraColor: 3, poker: 3, full: 3, trio: 3, escalera: 2, color: 2, doblePar: 2, par: 2 };
// Los objetos del jugador y lo que cuestan; las fichas; los dados especiales; y los precios de toda la tienda.
export const MIS_OBJETOS = {
  par: 3, trio: 3, familia: 4, numero3: 3, sol: 4, luna: 4, calculabot: 8, despertador: 6, galletas: 3, numero2: 5, guantelete: 5, trebol: 5, jarra: 4, gallina: 4, membresia: 4,
  extintor: 3, guantes: 3, reloj: 4, ensayo: 3, bolso: 5, mochi: 4, libro: 5, pan: 3, rey: 4,
};
export const MIS_FICHAS = { roja: 3, azul: 1, verde: 2, negra: 2, dorada: 3, rosa: 2 };
export const ESPECIALES = { dorado: 3, neon: 3, electro: 3, dulce: 3, espejo: 4, ladron: 3, picante: 4, doble: 4 };
export const PRECIOS = {
  'cara-escudo': 1, 'cara-trebol': 1, 'cara-calavera': 1, 'cara-comodin': 2, 'cara-estrella': 3, tijera: 1, vuelta: 3,
  ...Object.fromEntries(PALOS_APARTE.map(p => [`normal-${p}20`, PRECIO_DE_DADO])),
  ...Object.fromEntries(PALOS_APARTE.map(p => ['tinte-' + p, 1])),
  ...Object.fromEntries(Object.entries(ESPECIALES).map(([id, p]) => ['dado-' + id, p])),
  ...Object.fromEntries(Object.entries(MIS_FICHAS).map(([id, p]) => ['ficha-' + id, p])),
  ...Object.fromEntries(Object.entries(MIS_OBJETOS).map(([id, p]) => ['objeto-' + id, p])),
};
// Los números de los objetos: el Tarro de galletas, lo que suman el sol y la luna, lo que vale una cara vacía con el
// Dado de pan, lo que valen J, Q y K con el rey, por cuánto multiplica el Guantelete y lo que da la Gallina dorada.
export const GALLETAS_APARTE = 25, ASTRO_APARTE = 2, PAN_APARTE = 5, REY_APARTE = 15, GUANTELETE_APARTE = 1.5, GALLINA_APARTE = { cada: 5, tope: 3 };
// El oro por ganar una ronda (el doble si era la jefa) y por cada jugada que sobra; y lo que cobra cada uno de los tres.
export const ORO_APARTE = { ronda: 4, jefa: 8, jugada: 1, jarra: 2 }, PIDEN = { angel: 1, johnny: 2, diablo: 3 };
// Lo que dan los tres en oro: el trato de Johnny con dos fichas trae 2 de oro; por cada ficha que no me quepa, 2 más;
// el ángel, si a ninguno de mis dados le cabe otra habilidad, da 3; y el diablo, si ya no me caben objetos, da 6.
export const TRATO_APARTE = { oro: 2, porFicha: 2, angel: 3, diablo: 6 };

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
// El mejor combo de unas cartas, mirando TODOS sus subgrupos. cs: cada carta es [carta, palo ('neon' = vale para
// cualquier palo) o null, lo que vale].
// «por»: lo que cambian los objetos: { par: 3 } = los pares multiplican ×3 (también en el doble par y en el full);
// { trio: 4 } = los tríos y los pókers multiplican ×4 (también el trío del full); { color: 3 }, { escalera: 3 } y
// { escaleraColor: 4 }, esos combos; { todas: 2 } = lo que suma el combo, doble.
// Devuelve { id, bono: lo que suma el combo } o null.
export function mejorAparte(cs, por = {}) {
  const orden = Object.keys(COMBOS), dePar = por.par || COMBOS.par, deTrio = por.trio || COMBOS.trio;
  let mejor = null;
  const apunta = (id, bono) => { const b = bono * (por.todas || 1); if (!mejor || b > mejor.bono || (b === mejor.bono && orden.indexOf(id) < orden.indexOf(mejor.id))) mejor = { id, bono: b }; };
  for (let m = 1; m < (1 << cs.length); m++) {
    const g = cs.filter((_, i) => m & (1 << i)), n = g.length, cartas = g.map(x => x[0]), suma = g.reduce((s, x) => s + x[2], 0);
    if (n < 2) continue;
    const palos = [...new Set(g.map(x => x[1]).filter(p => p !== 'neon'))];      // los palos de los dados que tienen uno fijo
    const iguales = cartas.every(c => c === cartas[0]), unPalo = g.every(x => x[1]) && palos.length <= 1, enFila = n >= 3 && seguidas(g);
    if (iguales && n === 2) apunta('par', suma * (dePar - 1));
    if (iguales && n === 3) apunta('trio', suma * (deTrio - 1));
    if (iguales && n >= 4) apunta('poker', suma * (deTrio - 1));
    if (n >= 3 && unPalo) apunta('color', suma * ((por.color || COMBOS.color) - 1));
    if (enFila) apunta('escalera', suma * ((por.escalera || COMBOS.escalera) - 1));
    if (enFila && unPalo) apunta('escaleraColor', suma * ((por.escaleraColor || COMBOS.escaleraColor) - 1));
    if (n === 4 || n === 5) {                       // dos grupos de cartas iguales, de cartas distintas: 2 + 2 (doble par) o 3 + 2 (full)
      const cuantas = {}; for (const c of cartas) cuantas[c] = (cuantas[c] || 0) + 1;
      const v = Object.values(cuantas).sort((a, b) => b - a);
      if (n === 4 && v.length === 2 && v[0] === 2) apunta('doblePar', suma * (dePar - 1));
      if (n === 5 && v.length === 2 && v[0] === 3) apunta('full', g.reduce((s, x) => s + x[2] * ((cuantas[x[0]] === 3 ? deTrio : dePar) - 1), 0));
    }
  }
  return mejor;
}
// MI JUGADA, contada paso a paso, como se le explicaría a alguien. dados: [{ palo: el palo de su dado ('neon' si es el
// dado neón, null si no tiene), cara, poder: 'dorado', 'ladron', 'dulce' o nada, doble: si es el dado doble }], en el
// orden en que se eligieron.
// «o»: { objetos, primera: si es mi primera jugada de la ronda, copia: lo que vale el dado más alto que le queda a la
// rival en su cuadro (para el espejo), roja: gasté una ficha roja para esta jugada }.
const ROJOS = ['corazones', 'diamantes'], NEGROS = ['picas', 'treboles'];
export function jugadaAparte(dados, o = {}) {
  const lista = o.objetos || [], tiene = Object.fromEntries(lista.map(x => [x, true])), copia = o.copia || 0;
  // 1. lo que vale cada dado: una carta, lo suyo (más lo que le suman el rey, el sol y la luna; en el dado doble, todo
  //    eso por 2); una cara vacía, nada (con el Dado de pan, 5, pero no es ninguna carta); el rayo, 20; el espejo, lo que copia
  const v = dados.map(d => {
    if (esCarta(d.cara)) {
      const palo = d.palo || null;
      let n = valeAparte(d.cara);
      if (tiene.rey && ['J', 'Q', 'K'].includes(d.cara)) n += REY_APARTE - 10;
      if (tiene.sol && ROJOS.includes(palo)) n += ASTRO_APARTE;
      if (tiene.luna && NEGROS.includes(palo)) n += ASTRO_APARTE;
      if (d.doble) n *= 2;
      return { n, carta: d.cara, palo };
    }
    if (d.cara === VACIA) return tiene.pan ? { n: PAN_APARTE, carta: null, palo: null } : { n: null, carta: null, palo: null, cara: VACIA };
    if (d.cara === 'rayo') return { n: 20, carta: 20, palo: null };
    if (d.cara === 'espejo') return copia > 0 ? { n: copia, carta: copia, palo: null } : { n: null, carta: null, palo: null, cara: 'nada' };
    return { n: null, carta: null, palo: null, cara: d.cara };
  });
  // 2. el comodín copia el dado más alto (si empatan, la carta más alta)
  const pesa = x => x.n * 100 + Math.max(0, ...puestos(x.carta));
  const alto = v.filter(x => x.n !== null).sort((a, b) => pesa(b) - pesa(a))[0];
  for (const x of v) if (x.cara === 'comodin') { if (alto) { x.n = alto.n; x.carta = alto.carta; x.palo = alto.palo; } else { x.n = 10; x.carta = 10; x.palo = null; } }
  // 3. el Calculabot triplica el primer dado que vale algo
  const primero = v.findIndex(x => x.n !== null);
  if (tiene.calculabot && primero >= 0) v[primero].n *= 3;
  // 4. la suma y el mejor combo (con el Par, los pares ×3; con el Trío, los tríos y los pókers ×4; con la Familia, los
  //    colores ×3; con el Número 3, las escaleras ×3; con cualquiera de esos dos, la escalera de color ×4)
  const suma = v.reduce((s, x) => s + (x.n || 0), 0);
  const por = { ...(tiene.par ? { par: 3 } : {}), ...(tiene.trio ? { trio: 4 } : {}), ...(tiene.familia ? { color: 3 } : {}), ...(tiene.numero3 ? { escalera: 3 } : {}), ...(tiene.familia || tiene.numero3 ? { escaleraColor: 4 } : {}) };
  const m = mejorAparte(v.filter(x => x.n !== null && x.carta !== null).map(x => [x.carta, x.palo, x.n]), por), bono = m ? m.bono : 0;
  // 5. lo que multiplica todo: la estrella, el Despertador (en la primera jugada de la ronda), el Número 2 (1 o 2 dados),
  //    el Guantelete (si es mi único objeto) y la ficha roja. Al final se suman las galletas (en la primera jugada).
  let por2 = 1;
  if (dados.some(d => d.cara === 'estrella')) por2 *= 2;
  if (tiene.despertador && o.primera) por2 *= 2;
  if (tiene.numero2 && dados.length <= 2) por2 *= 2;
  if (tiene.guantelete && lista.length === 1) por2 *= GUANTELETE_APARTE;
  if (o.roja) por2 *= 2;
  const galletas = tiene.galletas && o.primera ? GALLETAS_APARTE : 0;
  return { valores: v.map(x => (x.n === null ? x.cara : x.n)), suma, id: m ? m.id : null, bono, veces: por2, galletas, total: Math.ceil((suma + bono) * por2) + galletas, triple: tiene.calculabot ? primero : -1,
    // el oro de mis dados: 1 por cada dado dorado y, con el Dado de la suerte, 1 por cada dado de tréboles que salió con carta
    monedas: dados.filter(d => d.poder === 'dorado').length + (tiene.trebol ? v.filter(x => x.palo === 'treboles').length : 0),
    calaveras: dados.filter(d => d.cara === 'calavera').length, escudos: dados.filter(d => d.cara === 'escudo').length, ladron: dados.some(d => d.poder === 'ladron'), dulce: dados.some(d => d.poder === 'dulce') };
}
// EL TRÉBOL: con un trébol entre los dados lanzados, las caras vacías se lanzan otra vez (una sola vez). Devuelve cuáles.
export const trebolAparte = caras => (caras.includes('trebol') ? caras.map((c, i) => (c === VACIA ? i : -1)).filter(i => i >= 0) : []);
// UNA CASILLA DE SU CUADRO: su defensa es lo que suman sus dados normales que siguen ahí, más su combo (con su Pase de
// arcade, el combo vale el doble). Cada dado: { clase: 'normal' | 'escudo' | 'dorado' | 'negativo', cara, vale, palo, rango, fuera }.
export function casillaAparte(dados, pase = false) {
  const en = dados.filter(x => !x.fuera), numeros = en.filter(x => x.clase === 'normal' && typeof x.vale === 'number');
  const m = mejorAparte(numeros.filter(x => x.rango !== null && x.rango !== undefined).map(x => [x.rango, x.palo || null, x.vale]), pase ? { todas: 2 } : {});
  return { defensa: numeros.reduce((n, x) => n + x.vale, 0) + (m ? m.bono : 0), id: m ? m.id : null, escudos: en.filter(x => x.clase === 'escudo').length, oro: en.filter(x => x.clase === 'dorado').reduce((n, x) => n + x.cara, 0), negativos: en.filter(x => x.clase === 'negativo').map(x => x.cara) };
}
// MI GOLPE, entero: mis poderes sobre la casilla, el choque y el daño a su vida.
//   q        su cuadro (se cambia: hay que pasarle una copia): { casillas: [{ dados }], vida, vidaMax, pase, segunda }
//   i        la casilla de esta jugada (si no existe —una jugada de más—, no hay defensa)
//   cuenta   mi jugada ya contada (jugadaAparte)
//   objetos  los que llevo (con los Guantes mágicos su escudo no me quita daño)
// Devuelve { hechos: [{ que, clase }], fuerza, defensa, pasa, escudo, dano, oro, vida, vencida, revive }.
export function golpeAparte(q, i, cuenta, objetos = []) {
  const dados = q.casillas[i] ? q.casillas[i].dados : [], hechos = [];
  let fuerza = cuenta.total;
  const numeros = () => dados.filter(x => !x.fuera && x.clase === 'normal' && typeof x.vale === 'number');
  const unEscudo = () => dados.find(x => !x.fuera && x.clase === 'escudo');
  // cada calavera rompe su dado de número más alto (el primero, si hay varios iguales); si no le quedan números, un escudo
  for (let n = 0; n < cuenta.calaveras; n++) {
    const ns = numeros(), x = ns.length ? ns.reduce((m, y) => (y.vale > m.vale ? y : m)) : unEscudo();
    if (x) { x.fuera = true; hechos.push({ que: 'calavera', clase: x.clase }); }
  }
  // el ladrón se lleva su dado de número más bajo: lo que valía se me suma
  if (cuenta.ladron) { const ns = numeros(); if (ns.length) { const x = ns.reduce((m, y) => (y.vale < m.vale ? y : m)); x.fuera = true; fuerza += x.vale; hechos.push({ que: 'ladron', clase: 'normal' }); } }
  // cada escudo mío rompe un escudo suyo
  for (let n = 0; n < cuenta.escudos; n++) { const x = unEscudo(); if (x) { x.fuera = true; hechos.push({ que: 'escudo', clase: 'escudo' }); } }
  const c = casillaAparte(dados, !!q.pase), pasa = Math.max(0, fuerza - c.defensa), escudo = c.escudos > 0 && !objetos.includes('guantes');
  const dano = escudo ? Math.ceil(pasa / 2) : pasa, oro = dano > 0 ? c.oro : 0;
  q.vida = Math.max(0, q.vida - dano);
  let revive = 0;
  if (q.vida === 0 && q.segunda) { q.segunda = false; revive = Math.ceil(q.vidaMax * 0.3); q.vida = revive; }
  return { hechos, fuerza, defensa: c.defensa, pasa, escudo, dano, oro, vida: q.vida, vencida: q.vida === 0, revive };
}
// EL ORO AL GANAR UNA RONDA: 4 (8 si era la jefa), 1 por cada jugada que sobró, 2 con la Jarra de propinas y, con la
// Gallina dorada, 1 por cada 5 de oro que tenía guardados (hasta 3).
export function premioAparte(sobran, ronda, objetos = [], monedas = 0) {
  return (ronda % PARTIDA_APARTE.jefaCada === 0 ? ORO_APARTE.jefa : ORO_APARTE.ronda) + ORO_APARTE.jugada * Math.max(0, sobran) + (objetos.includes('jarra') ? ORO_APARTE.jarra : 0)
    + (objetos.includes('gallina') ? Math.min(GALLINA_APARTE.tope, Math.floor(monedas / GALLINA_APARTE.cada)) : 0);
}
// Cuántas jugadas, vueltas y dados en la mano da cada ronda (con el Reloj de arena, Ensayo y error y el Bolso).
// «compradas»: las vueltas de más que se compraron en la tienda.
export const jugadasAparte = objetos => PARTIDA_APARTE.jugadas + (objetos.includes('reloj') ? 1 : 0);
export const vueltasAparte = (objetos, compradas = 0) => PARTIDA_APARTE.vueltas + compradas + (objetos.includes('ensayo') ? 1 : 0);
export const manoAparte = objetos => PARTIDA_APARTE.mano + (objetos.includes('bolso') ? 1 : 0);
// LAS HABILIDADES DE UN DADO: cuántas más le caben (una por cada 3 caras vacías que le queden), cómo queda al ponerle
// una (ocupa sus 3 primeras caras vacías) y cuáles lleva (una por cada 3 caras iguales).
export const libresAparte = caras => Math.floor(caras.filter(c => c === VACIA).length / POR_HABILIDAD_APARTE);
export function ponerAparte(caras, habilidad) {
  const nuevas = [...caras];
  let puestas = 0;
  for (let i = 0; i < nuevas.length && puestas < POR_HABILIDAD_APARTE; i++) if (nuevas[i] === VACIA) { nuevas[i] = habilidad; puestas++; }
  return nuevas;
}
export const habilidadesAparte = caras => HABILIDADES_APARTE.flatMap(h => veces(Math.ceil(caras.filter(c => c === h).length / POR_HABILIDAD_APARTE), h));
// La cara más alta de un dado (la que enseñan la ficha rosa y la Señorita mochi: la A; en el dado electro, el rayo, que
// vale 20; ninguna si el dado no tiene caras con número, como el espejo) y su carta más baja.
const valeLaCara = c => (esCarta(c) ? valeAparte(c) : c === 'rayo' ? 20 : null), pesoDeCara = c => valeLaCara(c) * 100 + Math.max(0, ...puestos(c));
export const altaAparte = caras => { const n = caras.filter(c => valeLaCara(c) !== null); return n.length ? n.reduce((m, c) => (pesoDeCara(c) > pesoDeCara(m) ? c : m)) : null; };
export const bajaAparte = caras => { const n = caras.filter(esCarta); return n.length ? n.reduce((m, c) => (pesoDeCara(c) < pesoDeCara(m) ? c : m)) : null; };
// UN DADO NEGATIVO cae sobre mi mano: ¿lo que pasó («res») es lo que debía? mano: [{ cara, caras, candado } o null].
// (El candado nunca cierra mi último dado libre, y la equis nunca se lleva mi último dado.)
// Devuelve '' si está bien, o qué está mal.
export function negativoMal(mano, cara, res) {
  const escudo = mano.findIndex(d => d && d.cara === 'escudo'), en = mano.map((d, i) => (d ? i : -1)).filter(i => i >= 0);
  if (escudo >= 0) return res.escudo === escudo ? '' : 'había un escudo en la mano y no lo paró el primero';
  if (res.escudo !== undefined) return 'lo paró un escudo que no hay';
  if (cara === 'candado') { const libres = en.filter(i => !mano[i].candado); return libres.length > 1 ? (res.que === 'candado' && libres.includes(res.dado) ? '' : 'el candado no cayó en un dado libre de mi mano') : (res.nada ? '' : 'el candado cerró mi último dado libre'); }
  if (cara === 'fuera') return en.length > 1 ? (res.que === 'fuera' && en.includes(res.dado) ? '' : 'la equis no sacó un dado de mi mano') : (res.nada ? '' : 'la equis se llevó mi último dado');
  if (cara === 'bajar') {
    const puede = en.filter(i => esCarta(mano[i].cara) && bajaAparte(mano[i].caras) !== null && valeAparte(bajaAparte(mano[i].caras)) < valeAparte(mano[i].cara));
    if (!puede.length) return res.nada ? '' : 'no había a quién bajar y pasó algo';
    const alto = Math.max(...puede.map(i => valeAparte(mano[i].cara))), primero = puede.find(i => valeAparte(mano[i].cara) === alto);
    return res.que === 'bajar' && res.dado === primero && res.cara === bajaAparte(mano[primero].caras) ? '' : 'la flecha no bajó mi dado más alto a su carta más baja';
  }
  return 'el dado negativo mostraba algo que no existe';
}
