// LA CALCULADORA APARTE: las cuentas del juego escritas otra vez, de la manera lenta y segura, sin usar nada de
// web/js/reglas.js. La usan el repaso de las reglas (comprobar-reglas.mjs) y el robot que juega partidas enteras
// (jugar-solo.mjs) para comprobar que el juego cuenta lo que se acordó.

// Lo acordado. LOS DADOS NORMALES: de 4 caras (1 al 4; solo los lleva la rival), de 6 (1 al 6), de 8 (1 al 8) y de 20
// (2 al 10, J, Q, K y A, y otra vez 8, 9, 10, J, Q, K y A). Cuántas caras de habilidad le caben a cada uno y lo que
// cuesta en la tienda (se venden el de 6 y el de 8).
export const LADOS = [4, 6, 8, 20];
export const CARAS_DE = {
  4: [1, 2, 3, 4], 6: [1, 2, 3, 4, 5, 6], 8: [1, 2, 3, 4, 5, 6, 7, 8],
  20: [2, 3, 4, 5, 6, 7, 8, 8, 9, 9, 10, 10, 'J', 'J', 'Q', 'Q', 'K', 'K', 'A', 'A'],
};
export const RANURAS = { 4: 1, 6: 2, 8: 4, 20: 8 }, PRECIO_DE_DADO = { 6: 2, 8: 4 };
export const PALOS_APARTE = ['picas', 'corazones', 'diamantes', 'treboles'], HABILIDADES_APARTE = ['escudo', 'trebol', 'estrella', 'calavera', 'comodin'];
// La partida: 9 rondas (la jefa, cada 3), 5 jugadas, 5 casillas, mano de 7, 3 descartes, 20 dados de 6 caras (5 por
// palo), y el saco nunca baja de 12.
export const PARTIDA_APARTE = { rondas: 9, jefaCada: 3, jugadas: 5, casillas: 5, mano: 7, tiro: 5, descartes: 3, porPalo: 5, minSaco: 12, objetos: 5, fichas: 3, porCasilla: 2 };
// LOS COMBOS: por cuánto multiplica cada uno los dados que lo forman (cuenta solo uno: el que más suma). El full es un
// trío (×3) y un par (×2). El orden es del mejor al más sencillo: con el mismo resultado, gana el que va antes.
export const COMBOS = { escaleraColor: 3, poker: 3, full: 3, trio: 3, escalera: 2, color: 2, doblePar: 2, par: 2 };
// Los objetos del jugador y lo que cuestan; las fichas; los dados especiales; y los precios de toda la tienda.
export const MIS_OBJETOS = {
  par: 3, trio: 4, familia: 4, numero3: 4, sol: 4, luna: 4, calculabot: 8, despertador: 6, galletas: 3, numero2: 5, guantelete: 5, trebol: 5, jarra: 4, gallina: 4, membresia: 4,
  extintor: 3, guantes: 3, reloj: 5, ensayo: 3, bolso: 5, mochi: 4, libro: 5, pan: 3, rey: 4,
};
export const MIS_FICHAS = { roja: 3, azul: 1, verde: 2, negra: 2, dorada: 4, rosa: 1 };
export const ESPECIALES = { dorado: 3, neon: 3, electro: 3, dulce: 3, espejo: 4, ladron: 3, picante: 3, doble: 3 };
export const PRECIOS = {
  'cara-escudo': 1, 'cara-trebol': 1, 'cara-calavera': 2, 'cara-comodin': 2, 'cara-estrella': 3, tijera: 1, descarte: 3,
  ...Object.fromEntries(PALOS_APARTE.flatMap(p => [6, 8].map(n => [`normal-${p}${n}`, PRECIO_DE_DADO[n]]))),
  ...Object.fromEntries(PALOS_APARTE.map(p => ['tinte-' + p, 1])),
  ...Object.fromEntries(Object.entries(ESPECIALES).map(([id, p]) => ['dado-' + id, p])),
  ...Object.fromEntries(Object.entries(MIS_FICHAS).map(([id, p]) => ['ficha-' + id, p])),
  ...Object.fromEntries(Object.entries(MIS_OBJETOS).map(([id, p]) => ['objeto-' + id, p])),
};
// Los números de los objetos: el Tarro de galletas, lo que suman el sol y la luna, lo que vale un 1 con el Dado de pan,
// lo que valen J, Q y K con el rey, por cuánto multiplica el Guantelete y lo que da la Gallina dorada.
export const GALLETAS_APARTE = 15, ASTRO_APARTE = 2, PAN_APARTE = 5, REY_APARTE = 15, GUANTELETE_APARTE = 1.5, GALLINA_APARTE = { cada: 5, tope: 3 };
// El oro por ganar una ronda (el doble si era la jefa) y por cada jugada que sobra; y lo que cobra cada uno de los tres.
export const ORO_APARTE = { ronda: 4, jefa: 8, jugada: 1, jarra: 2 }, PIDEN = { angel: 1, johnny: 2, diablo: 3 };
// Lo que dan los tres en oro: el trato de Johnny con dos fichas trae 2 de oro; por cada ficha que no me quepa, 2 más; y
// el ángel, si ya no le queda nada que mejorar en mis dados, da 3.
export const TRATO_APARTE = { oro: 2, porFicha: 2, angel: 3 };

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
      const veces = {}; for (const c of cartas) veces[c] = (veces[c] || 0) + 1;
      const v = Object.values(veces).sort((a, b) => b - a);
      if (n === 4 && v.length === 2 && v[0] === 2) apunta('doblePar', suma * (dePar - 1));
      if (n === 5 && v.length === 2 && v[0] === 3) apunta('full', g.reduce((s, x) => s + x[2] * ((veces[x[0]] === 3 ? deTrio : dePar) - 1), 0));
    }
  }
  return mejor;
}
// MI JUGADA, contada paso a paso, como se le explicaría a alguien. dados: [{ palo: el palo de su dado ('neon' si es el
// dado neón, null si no tiene), cara, poder: 'dorado', 'ladron', 'dulce' o nada }], en el orden en que se eligieron.
// «o»: { objetos, primera: si es mi primera jugada de la ronda, copia: lo que vale el dado más alto que le queda a la
// rival en su cuadro (para el espejo), roja: gasté una ficha roja para esta jugada }.
const ROJOS = ['corazones', 'diamantes'], NEGROS = ['picas', 'treboles'];
export function jugadaAparte(dados, o = {}) {
  const lista = o.objetos || [], tiene = Object.fromEntries(lista.map(x => [x, true])), copia = o.copia || 0;
  // 1. lo que vale cada dado
  const v = dados.map(d => {
    if (esCarta(d.cara)) {
      const palo = d.palo || null;
      let n = valeAparte(d.cara);
      if (tiene.rey && ['J', 'Q', 'K'].includes(d.cara)) n += REY_APARTE - 10;
      if (tiene.pan && d.cara === 1) n += PAN_APARTE - 1;
      if (tiene.sol && ROJOS.includes(palo)) n += ASTRO_APARTE;
      if (tiene.luna && NEGROS.includes(palo)) n += ASTRO_APARTE;
      return { n, carta: d.cara, palo };
    }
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
  let veces = 1;
  if (dados.some(d => d.cara === 'estrella')) veces *= 2;
  if (tiene.despertador && o.primera) veces *= 2;
  if (tiene.numero2 && dados.length <= 2) veces *= 2;
  if (tiene.guantelete && lista.length === 1) veces *= GUANTELETE_APARTE;
  if (o.roja) veces *= 2;
  const galletas = tiene.galletas && o.primera ? GALLETAS_APARTE : 0;
  return { valores: v.map(x => (x.n === null ? x.cara : x.n)), suma, id: m ? m.id : null, bono, veces, galletas, total: Math.ceil((suma + bono) * veces) + galletas, triple: tiene.calculabot ? primero : -1,
    // el oro de mis dados: 1 por cada dado dorado y, con el Dado de la suerte, 1 por cada dado de tréboles que salió con número
    monedas: dados.filter(d => d.poder === 'dorado').length + (tiene.trebol ? v.filter(x => x.palo === 'treboles').length : 0),
    calaveras: dados.filter(d => d.cara === 'calavera').length, escudos: dados.filter(d => d.cara === 'escudo').length, ladron: dados.some(d => d.poder === 'ladron'), dulce: dados.some(d => d.poder === 'dulce') };
}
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
// Cuántas jugadas, descartes y dados en la mano da cada ronda (con el Reloj de arena, Ensayo y error y el Bolso).
export const jugadasAparte = objetos => PARTIDA_APARTE.jugadas + (objetos.includes('reloj') ? 1 : 0);
export const descartesAparte = (objetos, comprados = 0) => PARTIDA_APARTE.descartes + comprados + (objetos.includes('ensayo') ? 1 : 0);
export const manoAparte = objetos => PARTIDA_APARTE.mano + (objetos.includes('bolso') ? 1 : 0);
// LO QUE SALE DE COMBINAR dos dados normales del mismo tamaño: uno del tamaño siguiente, del palo del primero, con las
// caras de habilidad de los dos en lugar de sus números más bajos. a, b: { lados, palo, caras }. Devuelve { lados, palo, caras } o null.
export function fusionAparte(a, b) {
  const i = LADOS.indexOf(a.lados);
  if (i < 0 || i === LADOS.length - 1 || a.lados !== b.lados) return null;
  const lados = LADOS[i + 1], caras = [...CARAS_DE[lados]], habs = [...a.caras, ...b.caras].filter(c => HABILIDADES_APARTE.includes(c)).slice(0, RANURAS[lados]);
  const peso = c => valeAparte(c) * 100 + Math.max(0, ...puestos(c));
  for (const h of habs) { const numeros = caras.filter(esCarta); if (!numeros.length) break; const baja = numeros.reduce((m, c) => (peso(c) < peso(m) ? c : m)); caras[caras.indexOf(baja)] = h; }
  return { lados, palo: a.palo, caras };
}
// La cara más alta y la más baja (con número) de un dado.
export const altaAparte = caras => { const n = caras.filter(esCarta), peso = c => valeAparte(c) * 100 + Math.max(0, ...puestos(c)); return n.length ? n.reduce((m, c) => (peso(c) > peso(m) ? c : m)) : null; };
export const bajaAparte = caras => { const n = caras.filter(esCarta), peso = c => valeAparte(c) * 100 + Math.max(0, ...puestos(c)); return n.length ? n.reduce((m, c) => (peso(c) < peso(m) ? c : m)) : null; };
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
    return res.que === 'bajar' && res.dado === primero && res.cara === bajaAparte(mano[primero].caras) ? '' : 'la flecha no bajó mi dado más alto a su número más bajo';
  }
  return 'el dado negativo mostraba algo que no existe';
}
