// LA CALCULADORA APARTE: las cuentas del juego escritas otra vez, de la manera lenta y segura, sin usar nada de
// web/js/reglas.js. La usan el repaso de las reglas (comprobar-reglas.mjs) y el robot que juega partidas enteras
// (jugar-solo.mjs) para comprobar que el juego cuenta lo que se acordó.

// Lo acordado. LOS DADOS NORMALES: de 4 caras (1 al 4), de 6 (1 al 6), de 8 (1 al 8) y de 20 (2 al 10, J, Q, K y A, y
// otra vez 8, 9, 10, J, Q, K y A). Cuántas caras de habilidad le caben a cada uno y lo que cuesta en la tienda.
export const LADOS = [4, 6, 8, 20];
export const CARAS_DE = {
  4: [1, 2, 3, 4], 6: [1, 2, 3, 4, 5, 6], 8: [1, 2, 3, 4, 5, 6, 7, 8],
  20: [2, 3, 4, 5, 6, 7, 8, 8, 9, 9, 10, 10, 'J', 'J', 'Q', 'Q', 'K', 'K', 'A', 'A'],
};
export const RANURAS = { 4: 1, 6: 2, 8: 4, 20: 8 }, PRECIO_DE_DADO = { 4: 1, 6: 2, 8: 4 };
export const PALOS_APARTE = ['picas', 'corazones', 'diamantes', 'treboles'], HABILIDADES_APARTE = ['escudo', 'trebol', 'estrella', 'calavera', 'comodin'];
// LOS COMBOS: por cuánto multiplica cada uno los dados que lo forman (cuenta solo uno: el que más suma). El full es un
// trío (×3) y un par (×2). El orden es del mejor al más sencillo: con el mismo resultado, gana el que va antes.
export const COMBOS = { escaleraColor: 3, poker: 3, full: 3, trio: 3, escalera: 2, color: 2, doblePar: 2, par: 2 };
// Los objetos del jugador y lo que cuestan; y los precios de toda la tienda.
export const MIS_OBJETOS = { calculabot: 8, trebol: 5, mochi: 6, despertador: 6, rey: 4, sol: 4, luna: 4, pan: 3, par: 3, trio: 4, reloj: 5, extintor: 3, galletas: 3, jarra: 4, membresia: 4 };
export const PRECIOS = {
  'cara-escudo': 2, 'cara-trebol': 1, 'cara-estrella': 3, 'cara-calavera': 2, 'cara-comodin': 2,
  'dado-picante': 3, 'dado-doble': 3, 'dado-espejo': 4, 'dado-critico': 3, 'dado-ladron': 3, 'dado-dulce': 4, 'dado-fuego': 3,
  tijera: 1, giro: 3, descarte: 3,
  ...Object.fromEntries(PALOS_APARTE.flatMap(p => [4, 6, 8].map(n => [`normal-${p}${n}`, PRECIO_DE_DADO[n]]))),
  ...Object.fromEntries(Object.entries(MIS_OBJETOS).map(([id, p]) => ['objeto-' + id, p])),
};
// Los números de los objetos: el Tarro de galletas, lo que suman el sol y la luna, lo que vale un 1 con el Dado de pan.
export const GALLETAS_APARTE = 10, ASTRO_APARTE = 1, PAN_APARTE = 4, REY_APARTE = 15;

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
// El mejor combo de unas cartas, mirando TODOS sus subgrupos. cs: cada carta es [carta, palo o null, lo que vale].
// «por»: lo que cambian los objetos: { par: 3 } = los pares multiplican ×3 (también en el doble par y en el full);
// { trio: 4 } = los tríos y los pókers multiplican ×4 (también el trío del full); { todas: 2 } = lo que suma el combo, doble.
// Devuelve { id, bono: lo que suma el combo } o null.
export function mejorAparte(cs, por = {}) {
  const orden = Object.keys(COMBOS), dePar = por.par || COMBOS.par, deTrio = por.trio || COMBOS.trio;
  let mejor = null;
  const apunta = (id, bono) => { const b = bono * (por.todas || 1); if (!mejor || b > mejor.bono || (b === mejor.bono && orden.indexOf(id) < orden.indexOf(mejor.id))) mejor = { id, bono: b }; };
  for (let m = 1; m < (1 << cs.length); m++) {
    const g = cs.filter((_, i) => m & (1 << i)), n = g.length, cartas = g.map(x => x[0]), suma = g.reduce((s, x) => s + x[2], 0);
    if (n < 2) continue;
    const iguales = cartas.every(c => c === cartas[0]), unPalo = g.every(x => x[1] && x[1] === g[0][1]), enFila = n >= 3 && seguidas(g);
    if (iguales && n === 2) apunta('par', suma * (dePar - 1));
    if (iguales && n === 3) apunta('trio', suma * (deTrio - 1));
    if (iguales && n >= 4) apunta('poker', suma * (deTrio - 1));
    if (n >= 3 && unPalo) apunta('color', suma * (COMBOS.color - 1));
    if (enFila) apunta('escalera', suma * (COMBOS.escalera - 1));
    if (enFila && unPalo) apunta('escaleraColor', suma * (COMBOS.escaleraColor - 1));
    if (n === 4 || n === 5) {                       // dos grupos de cartas iguales, de cartas distintas: 2 + 2 (doble par) o 3 + 2 (full)
      const veces = {}; for (const c of cartas) veces[c] = (veces[c] || 0) + 1;
      const v = Object.values(veces).sort((a, b) => b - a);
      if (n === 4 && v.length === 2 && v[0] === 2) apunta('doblePar', suma * (dePar - 1));
      if (n === 5 && v.length === 2 && v[0] === 3) apunta('full', g.reduce((s, x) => s + x[2] * ((veces[x[0]] === 3 ? deTrio : dePar) - 1), 0));
    }
  }
  return mejor;
}
// MI JUGADA, contada paso a paso, como se le explicaría a alguien. dados: [{ palo: el palo de su dado (o null), cara,
// menos }], en el orden en que se eligieron. «o»: { objetos, primera: si es mi primera jugada de la ronda, copia: lo
// que vale el dado más alto de la combinación que ataco (para el espejo), resta: lo que me quita un dado negativo,
// regalo: son dados de regalo de un combo }.
const ROJOS = ['corazones', 'diamantes'], NEGROS = ['picas', 'treboles'];
export function jugadaAparte(dados, o = {}) {
  const tiene = Object.fromEntries((o.objetos || []).map(x => [x, true])), principal = !o.regalo, copia = o.copia || 0;
  // 1. lo que vale cada dado
  const v = dados.map(d => {
    if (esCarta(d.cara)) {
      const palo = d.palo || null;
      let n = Math.max(0, valeAparte(d.cara) - (d.menos || 0));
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
  // 3. el Calculabot triplica el primer dado que vale algo (no en los dados de regalo)
  const primero = v.findIndex(x => x.n !== null);
  if (tiene.calculabot && principal && primero >= 0) v[primero].n *= 3;
  // 4. la suma y el mejor combo (con el Par, los pares multiplican ×3; con el Trío, los tríos y los pókers, ×4)
  const suma = v.reduce((s, x) => s + (x.n || 0), 0), por = { ...(tiene.par ? { par: 3 } : {}), ...(tiene.trio ? { trio: 4 } : {}) };
  const m = mejorAparte(v.filter(x => x.n !== null && x.carta !== null).map(x => [x.carta, x.palo, x.n]), por), bono = m ? m.bono : 0;
  // 5. lo que multiplica todo (la estrella y, en la primera jugada de la ronda, el Despertador), las galletas y la resta
  const veces = (dados.some(d => d.cara === 'estrella') ? 2 : 1) * (tiene.despertador && o.primera && principal ? 2 : 1);
  const galletas = tiene.galletas && o.primera && principal ? GALLETAS_APARTE : 0, bruto = (suma + bono) * veces + galletas, resta = principal ? Math.min(bruto, Math.max(0, o.resta || 0)) : 0;
  return { valores: v.map(x => (x.n === null ? x.cara : x.n)), suma, id: m ? m.id : null, bono, veces, galletas, resta, total: bruto - resta, triple: tiene.calculabot && principal ? primero : -1,
    monedas: tiene.trebol ? v.filter(x => x.palo === 'treboles').length : 0, calaveras: dados.filter(d => d.cara === 'calavera').length, escudos: dados.filter(d => d.cara === 'escudo').length };
}
// UN DADO SUELTO EN SU MESA (uno suyo, o uno mío que le dejó la Señorita mochi) cuenta con lo que muestra: un número o
// una letra, lo suyo, con el palo de su dado; el rayo, 20; un comodín va solo, así que vale 10 (como un 10 sin palo); la
// estrella dobla la combinación y el escudo para mi primer poder; el trébol, la calavera y el espejo no valen nada.
export function enSuMesaAparte(cara, palo) {
  const n = esCarta(cara) ? valeAparte(cara) : cara === 'rayo' ? 20 : cara === 'comodin' ? 10 : null;
  return { cara, vale: n, rango: esCarta(cara) ? cara : n, palo: esCarta(cara) ? palo : null };
}
// LA MESA DE LA RIVAL: lo que vale una combinación (sus dados que siguen en la mesa + su combo, si no se lo quemaron, y
// ×2 si tiene una estrella). Con su Pase de arcade, sus combos valen el doble. Cada dado: { cara, vale, palo, rango, fuera }.
export function grupoAparte(g, pase = false) {
  if (g.rota) return { bono: 0, id: null, total: 0, doble: false };
  const en = g.dados.filter(x => !x.fuera), numeros = en.filter(x => typeof x.vale === 'number');
  const m = g.quemado ? null : mejorAparte(numeros.filter(x => x.rango !== null && x.rango !== undefined).map(x => [x.rango, x.palo || null, x.vale]), pase ? { todas: 2 } : {});
  return { bono: m ? m.bono : 0, id: m ? m.id : null, total: (numeros.reduce((n, x) => n + x.vale, 0) + (m ? m.bono : 0)) * (en.some(x => x.cara === 'estrella') ? 2 : 1), doble: en.some(x => x.cara === 'estrella') };
}
// La de al lado: la siguiente combinación en pie hacia la derecha (después de la última va la primera). −1 si no queda otra.
export function alLado(t, i) {
  for (let k = 1; k < t.grupos.length; k++) { const j = (i + k) % t.grupos.length; if (!t.grupos[j].rota) return j; }
  return -1;
}
// MI ASALTO, entero: mis poderes sobre la combinación que ataco, el golpe y, mientras rompa y sobre, la de al lado.
//   t          su mesa (se cambia: hay que pasarle una copia)
//   objetivo   la combinación que elegí
//   cuenta     mi jugada ya contada: { total, calaveras, poderes: ['ladron', 'fuego'…], escudos }
//   regalos    las cuentas de los dados de regalo que salieron, en orden (cada una como «cuenta»): con la segunda
//              combinación rota sale 1 dado; con la tercera, 2… (hasta 5). Si falta alguna, se sigue sin ella.
//              También puede ser una función (n, j, t) que da la cuenta del regalo número n, que va contra la
//              combinación j, mirando cómo está la mesa en ese momento (para el espejo).
// Devuelve { golpes: [{ grupo, vale, fuerza, rompe, sobra, hechos: [{ que, parado }] }], rotas, frena, limpia, segunda, usados: cuántos regalos se gastaron }.
export function asaltoAparte(t, objetivo, cuenta, regalos = []) {
  const pase = !!t.pase, golpes = [], rotas = [];
  let i = objetivo, c = cuenta, fuerza = 0, frena = false, usados = 0;
  const enPie = g => g.dados.filter(x => !x.fuera && typeof x.vale === 'number' && !x.protegido);
  const parar = g => {                              // un escudo de esa combinación (se gasta) o, si no, su paraguas
    const e = g.dados.find(x => !x.fuera && x.cara === 'escudo');
    if (e) { e.fuera = true; return true; }
    if (t.paraguas) { t.paraguas = false; return true; }
    return false;
  };
  while (i >= 0 && !t.grupos[i].rota) {
    const g = t.grupos[i], hechos = [];
    if (c) {
      const quitar = (que, mejor) => {
        const x = enPie(g).reduce((m, y) => (m === null || mejor(y.vale, m.vale) ? y : m), null);
        if (!x) return;
        if (parar(g)) { hechos.push({ que, parado: true }); return; }
        x.fuera = true; hechos.push({ que, parado: false });
        if (que === 'ladron') fuerza += x.vale;
      };
      for (let n = 0; n < c.calaveras; n++) quitar('calavera', (a, b) => a > b);
      if (c.poderes.includes('ladron')) quitar('ladron', (a, b) => a < b);
      if (c.poderes.includes('fuego') && grupoAparte(g, pase).bono > 0) { if (parar(g)) hechos.push({ que: 'fuego', parado: true }); else { g.quemado = true; hechos.push({ que: 'fuego', parado: false }); } }
      fuerza += c.total; frena = frena || c.escudos > 0;
    }
    const vale = grupoAparte(g, pase).total, rompe = fuerza >= vale;
    golpes.push({ grupo: i, vale, fuerza, rompe, sobra: rompe ? fuerza - vale : 0, hechos });
    if (!rompe) break;
    g.rota = true; rotas.push(i); fuerza -= vale;
    const j = alLado(t, i), dados = rotas.length >= 2 ? Math.min(5, rotas.length - 1) : 0;
    c = null;
    if (j >= 0 && dados > 0) { const r = typeof regalos === 'function' ? regalos(usados, j, t) : regalos[usados]; if (r) { c = r; usados++; } }
    i = j;
  }
  const limpia = t.grupos.every(g => g.rota), segunda = limpia && !!t.segunda;
  if (segunda) t.segunda = false;
  return { golpes, rotas, frena, limpia, segunda, usados };
}
// Cuántos dados de regalo salen cuando ya van «rotas» combinaciones rotas en la misma jugada.
export const regaloAparte = rotas => (rotas >= 2 ? Math.min(5, rotas - 1) : 0);
// LO QUE SALE DE COMBINAR dos dados normales del mismo tamaño: uno del tamaño siguiente, del palo del primero, con las
// caras de habilidad de los dos en lugar de sus números más bajos. a, b: { lados, palo, caras }. Devuelve { lados, palo, caras } o null.
export function fusionAparte(a, b) {
  const i = LADOS.indexOf(a.lados);
  if (i < 0 || i === LADOS.length - 1 || a.lados !== b.lados) return null;
  const lados = LADOS[i + 1], caras = [...CARAS_DE[lados]], habs = [...a.caras, ...b.caras].filter(c => HABILIDADES_APARTE.includes(c));
  const peso = c => valeAparte(c) * 100 + Math.max(0, ...puestos(c));
  for (const h of habs) { const numeros = caras.filter(esCarta); if (!numeros.length) break; const baja = numeros.reduce((m, c) => (peso(c) < peso(m) ? c : m)); caras[caras.indexOf(baja)] = h; }
  return { lados, palo: a.palo, caras };
}
// La cara más alta y la más baja (con número) de un dado.
export const altaAparte = caras => { const n = caras.filter(esCarta), peso = c => valeAparte(c) * 100 + Math.max(0, ...puestos(c)); return n.length ? n.reduce((m, c) => (peso(c) > peso(m) ? c : m)) : null; };
export const bajaAparte = caras => { const n = caras.filter(esCarta), peso = c => valeAparte(c) * 100 + Math.max(0, ...puestos(c)); return n.length ? n.reduce((m, c) => (peso(c) < peso(m) ? c : m)) : null; };
// UN DADO NEGATIVO cae sobre mi mano: ¿lo que pasó («res») es lo que debía? mano: [{ cara, caras, candado } o null].
// Devuelve '' si está bien, o qué está mal.
export function negativoMal(mano, cara, res) {
  const escudo = mano.findIndex(d => d && d.cara === 'escudo'), en = mano.map((d, i) => (d ? i : -1)).filter(i => i >= 0);
  if (escudo >= 0) return res.escudo === escudo ? '' : 'había un escudo en la mano y no lo paró el primero';
  if (res.escudo !== undefined) return 'lo paró un escudo que no hay';
  if (typeof cara === 'string' && cara[0] === '−') return res.que === 'resta' && res.n === +cara.slice(1) ? '' : 'no restó lo que mostraba';
  if (cara === 'candado') { const libres = en.filter(i => !mano[i].candado); return libres.length ? (res.que === 'candado' && libres.includes(res.dado) ? '' : 'el candado no cayó en un dado libre de mi mano') : (res.nada ? '' : 'no había a quién y pasó algo'); }
  if (cara === 'fuera') return en.length ? (res.que === 'fuera' && en.includes(res.dado) ? '' : 'la equis no sacó un dado de mi mano') : (res.nada ? '' : 'no había a quién y pasó algo');
  if (cara === 'bajar') {
    const puede = en.filter(i => esCarta(mano[i].cara) && bajaAparte(mano[i].caras) !== null && valeAparte(bajaAparte(mano[i].caras)) < valeAparte(mano[i].cara));
    if (!puede.length) return res.nada ? '' : 'no había a quién bajar y pasó algo';
    const alto = Math.max(...puede.map(i => valeAparte(mano[i].cara))), primero = puede.find(i => valeAparte(mano[i].cara) === alto);
    return res.que === 'bajar' && res.dado === primero && res.cara === bajaAparte(mano[primero].caras) ? '' : 'la flecha no bajó mi dado más alto a su número más bajo';
  }
  return 'el dado negativo mostraba algo que no existe';
}
