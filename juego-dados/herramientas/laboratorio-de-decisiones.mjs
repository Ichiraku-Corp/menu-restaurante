// Laboratorio de decisiones: ¿cuánto pesa decidir bien en el «Choque a la vez», y qué idea nueva lo haría pesar más?
// Edgar (23/12/2026): «necesitamos hacerlos sentir que perdieron porque no jugaron bien sus opciones, y no porque el
// juego sea aburrido o tenga un solo camino».
//
// Aquí juegan robots, sin dibujar nada, con las reglas de web/js/reglas.js y con ideas nuevas encendidas una por una:
//   · «de siempre»  juega cada choque igual: sus dos mejores dados y un tercero solo si de verdad suma.
//   · «con hábito»  lo mismo, más una costumbre sencilla para la idea nueva (por ejemplo: ir con todo al plato grande).
//   · «el que piensa» antes de cada choque imagina muchas partidas posibles con cada jugada y elige la que más gana.
//                   No ve nada oculto: se imagina los dados de la rival, su ánimo y lo que saldrá del saco.
//
// La suerte va aparte de las decisiones: cada dado tiene su destino (qué cara mostrará cada vez que llegue a la mano y en
// qué orden sale del saco) y la rival tiene el mismo ánimo en cada choque. Así se puede repetir UNA MISMA partida con
// otro jugador y ver si la derrota era de la suerte o de las decisiones.
//
// DESDE LOS DADOS DE PÓKER (23/12/2026) todo va en la escala de las cartas: la baraja son 12 dados, 3 de cada palo, con
// las 52 cartas (J, Q y K valen 10; la A, 11) y 20 caras de habilidad; los especiales valen el doble que antes y las
// jugadas son par, escalera, trío, color y escalera de color. Hay 2 giros (lanzar otra vez dados en la mano) y 2
// descartes (cambiarlos por otros del saco) por partida, y el saco se llena al empezar cada turno.
// Los números que se midieron antes (los de la página de propuestas) son de los dados viejos, del 1 al 6.
//
// uso: node laboratorio-de-decisiones.mjs [ideas separadas por coma=juego] [partidas=300] [mundos imaginados=14] [choques hacia adelante=3] [saco=elige]
import { DADOS, BARAJA, DADOS_CON_PODER, RAYO, COMODIN_SOLO, GIROS, DESCARTES, VIDA, RONDAS, HUECO, TIENDA, OTRAS_OFERTAS, esNumero, valorDe, esFloja, contar, cartas, masAlto, poderes,
  definir, nuevaCorrida, comprar, puedeComprar, objetivos, huecosDe, ofertasDeTienda, premioDeRonda, aprecio, loQueVale, penaDeTerceros } from '../web/js/reglas.js';
import { IMO, NIVELES, sacoDeNivel, juegaDeNivel } from '../web/js/rival.js';

const MANO = 5, MAX = 3, ROBA = 2;
const num = esNumero;                                 // una cara que suma: un número o una letra de la baraja
const vd = c => (esNumero(c) ? valorDe(c) : 0);       // lo que vale esa cara
const f = x => { x ^= x >>> 16; x = Math.imul(x, 0x7FEB352D); x ^= x >>> 15; x = Math.imul(x, 0x846CA68B); x ^= x >>> 16; return x; };
const mezcla = (a, b, c, d) => (f(f(f(f(a | 0) + b | 0) + c | 0) + d | 0) >>> 0) / 4294967296;      // un número al azar fijo para cada (semilla, quién, cuándo, qué)
const mejor = (lista, valor) => { let m = lista[0], mv = -Infinity; for (const x of lista) { const v = valor(x); if (v > mv) { mv = v; m = x; } } return m; };
function grupos(mano, max) {                       // todos los grupos de 1 a «max» dados de una mano
  const todos = [], n = mano.length;
  for (let m = 1; m < (1 << n); m++) { const g = []; for (let i = 0; i < n; i++) if (m & (1 << i)) g.push(mano[i]); if (g.length <= max) todos.push(g); }
  return todos;
}

const PODER = DADOS_CON_PODER;      // los siete dados especiales: antes de cada partida se ofrecen 5 y se eligen 3
const con = (...mas) => [...BARAJA, ...mas];
const SACOS = {
  base: [...BARAJA],                                  // lo que lleva siempre el jugador: los 12 dados de la baraja; a esto se suman los 3 especiales que elige
  imo: con('picante', 'doble', 'espejo', 'critico', 'ladron', 'fuego', 'dulce'),      // la baraja (hoy, con sus huecos vacíos) y los 7 especiales
  // otros sacos para Imo, para afinar la dificultad: su baraja y más o menos dados especiales
  imoSola: con(),
  imo2: con('picante', 'doble'),
  imo3: con('picante', 'doble', 'espejo'),
  imo4: con('picante', 'doble', 'espejo', 'critico'),
  imo5: con('picante', 'doble', 'espejo', 'critico', 'ladron'),
  imo6: con('picante', 'doble', 'espejo', 'critico', 'ladron', 'fuego'),
  imo7: con('picante', 'doble', 'espejo', 'critico', 'ladron', 'fuego', 'dulce'),
  sencillo: con('picante', 'doble', 'dulce'),         // un saco de jugador con tres especiales sencillos
};

// ------------------------------------------------------------------ la mesa
const caraDe = (e, d) => { const cs = DADOS[d.t].caras; return cs[Math.floor(mezcla(e.s, d.id, d.k++, 1) * cs.length)]; };
const ordenar = (dados, s, ciclo) => dados.map(d => [mezcla(s, d.id, ciclo, 2), d]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
// Al empezar cada turno, todo lo usado y lo descartado vuelve al saco, que se baraja otra vez.
function rellenar(e, p) { if (p.usados.length) { p.ciclo++; p.saco = ordenar([...p.saco, ...p.usados], e.s, p.ciclo); p.usados = []; } }
function robar(e, p, n) {
  for (let k = 0; k < n && p.mano.length < MANO && p.saco.length; k++) { const d = p.saco.pop(); d.c = caraDe(e, d); d.m = 0; p.mano.push(d); }
}
const platoEn = (e, i) => { const menu = e.o.platos; let x = mezcla(e.s, i, 0, 3) * menu.total; for (const [id, peso] of menu.lista) if ((x -= peso) < 0) return id; return menu.lista[0][0]; };
// Los 5 dados con poder que se ofrecen en una partida (salen de la suerte de esa partida).
const oferta = semilla => PODER.map(t => [mezcla(semilla, 0, PODER.indexOf(t), 31), t]).sort((a, b) => a[0] - b[0]).slice(0, 5).map(x => x[1]);
function nueva(semilla, o) {
  const e = { s: semilla | 0, o, n: 0, fin: null, platos: [], nPlato: 0, J: [] };
  let id = 0;
  const mio = typeof o.sacoYo === 'function' ? [...SACOS.base, ...o.sacoYo(oferta(semilla), semilla)] : o.sacoYo;
  for (const [q, saco] of [mio, o.sacoImo].entries()) {
    const dados = saco.map(t => ({ id: id++, t, k: 0, c: null, m: 0, de: q }));
    const vida = q === 1 ? (o.vidaImo || VIDA) : (o.vida || VIDA);
    e.J.push({ vida, tope: vida, mano: [], saco: ordenar(dados, e.s, 0), usados: [], ciclo: 0, giros: q === 0 ? (o.giros ?? GIROS) : (o.imoGira || 0), desc: q === 0 ? (o.descartes ?? DESCARTES) : 0, esc: q === 1 ? (o.escudoImo || 0) : (o.escudoYo || 0), olla: null });
  }
  for (const p of e.J) robar(e, p, MANO);
  if (o.platos) while (e.platos.length < 3) e.platos.push(platoEn(e, e.nPlato++));
  return e;
}
const cd = d => ({ id: d.id, t: d.t, k: d.k, c: d.c, m: d.m, de: d.de });
const clonar = e => ({ s: e.s, o: e.o, n: e.n, fin: e.fin, platos: e.platos.slice(), nPlato: e.nPlato,
  J: e.J.map(p => ({ vida: p.vida, tope: p.tope, mano: p.mano.map(cd), saco: p.saco.map(cd), usados: p.usados.map(cd), ciclo: p.ciclo, giros: p.giros, desc: p.desc, esc: p.esc, olla: p.olla ? { d: cd(p.olla.d), mas: p.olla.mas } : null })) });

// La cuenta de unos dados (con sus palos). «k»: lo que devuelve cartas() de reglas.js; «mas»: un número suelto más (la olla).
function cuentaDe(k, o, mas = null) {
  const c = mas === null ? contar(k.valores, k.palos, k.rangos) : contar([...k.valores, mas], [...k.palos, null], [...k.rangos, mas]);
  if (o.bonos && c.jugada && o.bonos[c.jugada.id] !== undefined) c.total = (c.suma + o.bonos[c.jugada.id]) * (c.doble ? 2 : 1);
  return c;
}
const lasCartas = (ds, copia, caras = null) => cartas(ds.map(d => d.t), caras || ds.map(d => d.c), ds.map(d => d.m), copia);
// Lo que cada uno calcula a ojo antes de lanzar: el espejo copiará «copia».
const sumaDe = (g, copia, o, mas = null) => cuentaDe(lasCartas(g, copia), o, mas).total;
const A_OJO = 8;                                      // lo que se supone que copiará un espejo
// Lo que aprecia un grupo quien lo lanza (la suma y lo que valen sus caras de habilidad: ver «aprecio» en reglas.js),
// y lo que le cuesta gastar dados buenos de más.
const aprecia = (g, o, conEscudo) => (o.bonos ? sumaDe(g, A_OJO, o) : aprecio(g.map(d => d.t), g.map(d => d.c), g.map(d => d.m), A_OJO, { conEscudo }));
const pena = (g, tercero, conEscudo) => penaDeTerceros(g.map(d => d.c), tercero, conEscudo);
const valeDe = c => (num(c) ? valorDe(c) : c === 'rayo' ? RAYO : c === 'comodin' ? COMODIN_SOLO : null);      // lo que suma una cara (null: un símbolo)
const valorOlla = p => (p.olla && num(p.olla.d.c) ? vd(p.olla.d.c) + p.olla.mas : 0);
function aLaOlla(e, q, d) { const p = e.J[q]; p.mano = p.mano.filter(x => x !== d); d.m = 0; p.olla = { d, mas: 0 }; }
// Cuánto le importa un plato a un jugador (para la rival y para la costumbre sencilla): 1 es un choque normal.
const importa = (e, id, q) => (id === 'fuerte' ? 2 : id === 'dulce' ? (e.J[q].vida < VIDA ? 1.6 : 1) : id === 'escudo' ? (e.J[q].esc ? 1.2 : 1.6) : id === 'robo' ? 1.4 : 1);

// «Lag»: en cada choque, un dado con número de mi mano queda marcado y vale 1 menos.
function marcar(e) {
  const mano = e.J[0].mano; for (const d of mano) d.m = 0;
  if (!e.o.lag) return;
  const ns = mano.filter(d => num(d.c)), entre = ns.length ? ns : mano;
  if (entre.length) entre[Math.floor(mezcla(e.s, e.n, 1, 6) * entre.length)].m = 1;
}
// Girar y descartar, igual para todos los jugadores de este laboratorio: con dos o más dados flojos en la mano (los que
// valen 4 o menos), se giran (se lanzan otra vez en la mano); si después siguen siendo dos o más, se descartan (salen de
// la mano y llegan otros del saco; los descartados no vuelven hasta el próximo turno).
const flojo = d => esFloja(d.c);
function girar(e, q = 0) {
  const p = e.J[q], flojos = p.mano.filter(flojo), min = e.o.giraCon || 2;
  if (p.giros > 0 && flojos.length >= min) { for (const d of flojos) d.c = caraDe(e, d); p.giros--; }
}
function descartar(e, q = 0) {
  const p = e.J[q], flojos = p.mano.filter(flojo), min = e.o.descartaCon || 2;
  if (p.desc > 0 && flojos.length >= min && p.saco.length >= flojos.length) {
    p.mano = p.mano.filter(d => !flojos.includes(d));
    for (const d of flojos) { d.m = 0; e.J[d.de].usados.push(d); }
    robar(e, p, flojos.length); p.desc--;
  }
}

// El choque: cada lado lanza sus dados (y lo que sirve de su olla). Devuelve quién ganó.
function resolver(e, sel) {
  const o = e.o, J = e.J; e.n++;
  const dados = [0, 1].map(q => { const ds = sel[q].dados.slice(); if (sel[q].sirve && J[q].olla) { const x = J[q].olla; x.d.m = -x.mas; ds.push(x.d); J[q].olla = null; } return ds; });
  const caras = dados.map(ds => { let c = ds.map(d => d.c); if (c.includes('trebol')) c = c.map((x, i) => (x !== 'nada' && esFloja(x) ? (ds[i].c = caraDe(e, ds[i])) : x)); return c; });
  const cuenta = [0, 1].map(q => cuentaDe(lasCartas(dados[q], masAlto(caras[1 - q]), caras[q]), o));
  for (const q of [0, 1]) { J[q].mano = J[q].mano.filter(d => !dados[q].includes(d)); for (const d of dados[q]) { d.m = 0; J[d.de].usados.push(d); } J[q].esc += cuenta[q].escudos; }
  const plato = o.platos ? e.platos[0] : null;
  let gana = -1, cuanto = 0;
  if (cuenta[0].total !== cuenta[1].total) {
    gana = cuenta[0].total > cuenta[1].total ? 0 : 1;
    const G = J[gana], P = J[1 - gana], dif = Math.abs(cuenta[0].total - cuenta[1].total), pod = poderes(dados[gana].map(d => d.t));
    cuanto = (plato === 'fuerte' ? 2 : 1) + (cuenta[gana].calavera ? 1 : 0) + (o.margen && dif >= o.margen ? 1 : 0);
    let entra = true;
    if (P.esc > 0) { P.esc--; entra = pod.includes('fuego'); }
    if (entra) { P.vida -= cuanto; if (P.olla && o.olla && o.olla.vuelca) { P.olla.d.m = 0; J[P.olla.d.de].usados.push(P.olla.d); P.olla = null; } } else cuanto = 0;
    if (P.vida > 0) {
      if ((pod.includes('dulce') || plato === 'dulce') && G.vida < G.tope) G.vida++;
      if ((pod.includes('ladron') || plato === 'robo') && P.mano.length && G.mano.length < MANO) { const d = P.mano.splice(Math.floor(mezcla(e.s, e.n, 4, 5) * P.mano.length), 1)[0]; d.m = 0; G.mano.push(d); }
      if (plato === 'escudo') G.esc++;
    }
  }
  if (o.platos) { e.platos.shift(); e.platos.push(platoEn(e, e.nPlato++)); }
  if (o.olla) for (const p of J) if (p.olla) p.olla.mas = Math.min(o.olla.tope, p.olla.mas + o.olla.sube);
  for (const p of J) { rellenar(e, p); robar(e, p, ROBA); }
  if (J[0].vida <= 0 || J[1].vida <= 0) e.fin = J[0].vida > 0 ? 0 : 1; else if (e.n >= 40) e.fin = J[0].vida >= J[1].vida ? 0 : 1;
  return { gana, cuanto, dif: cuenta[0].total - cuenta[1].total, carasSuyas: caras[1], tiposSuyos: dados[1].map(d => d.t), jugadas: cuenta.map(c => (c.jugada ? c.jugada.id : null)), totales: cuenta.map(c => c.total) };
}

// ------------------------------------------------------------------ la rival (Imo, como elige en el juego: web/js/rival.js)
// Con «imoMira» también mira la cinta: va con todo al plato que le importa y guarda cuando el que viene es mejor.
function imoElige(e, intento = 0) {
  const o = e.o, p = e.J[1], R = i => mezcla(e.s, e.n, 100 + i + 20 * intento, 7);
  let cocina = null, mano = p.mano;
  if (o.olla && !p.olla && mano.length >= 4 && R(5) < o.olla.imo) { const ns = mano.filter(d => num(d.c) && vd(d.c) <= 8).sort((a, b) => vd(a.c) - vd(b.c)); if (ns.length) { cocina = ns[0]; mano = mano.filter(d => d !== cocina); } }
  if (!mano.length) return { cocina, dados: [], sirve: false };
  const conEsc = p.esc > 0, suma = g => aprecia(g, o, conEsc), vale = d => loQueVale(d.c, conEsc);
  const todos = grupos(mano, MAX);
  // «imoLista»: la Imo difícil del juego, que nunca juega sin pensar: sus números son los de IMO.juega (web/js/rival.js)
  const J3 = o.juega || IMO.juega;
  let pTodo = 0.2, pSuelta = 0.16, pAzar = 0.14, tercero = 9;
  if (o.imoLista) ({ todo: pTodo, suelta: pSuelta, azar: pAzar, tercero } = J3.normal);
  if (o.platos && o.imoMira) {
    const hoy = importa(e, e.platos[0], 1), luego = importa(e, e.platos[1], 1);
    if (hoy >= 1.5) { if (o.imoLista) ({ todo: pTodo, suelta: pSuelta, azar: pAzar, tercero } = J3.grande); else { pTodo = 0.45; pSuelta = 0.04; pAzar = 0.08; tercero = 4; } }
    else if (luego >= 1.5) { if (o.imoLista) ({ todo: pTodo, suelta: pSuelta, azar: pAzar, tercero } = J3.guarda); else { pTodo = 0.08; pSuelta = 0.3; } }
  }
  if (o.tercero !== undefined) tercero = o.tercero;
  const x = R(0); let dados, todo = false;
  if (x < pTodo) { const n = Math.min(MAX, mano.length); dados = mejor(todos.filter(g => g.length === n), suma); todo = true; }
  else if (x < pTodo + pSuelta) { const esc = mano.find(d => d.c === 'escudo'); dados = [esc && R(1) < 0.5 ? esc : [...mano].sort((a, b) => vale(a) - vale(b))[0]]; }
  else if (x < pTodo + pSuelta + pAzar) { const n = 1 + Math.floor(R(2) * Math.min(2, mano.length)); dados = [...mano].sort((a, b) => mezcla(e.s, e.n, a.id, 8 + intento) - mezcla(e.s, e.n, b.id, 8 + intento)).slice(0, n); }
  else dados = mejor(todos, g => suma(g) - (g.length < 2 && mano.length >= 2 ? 99 : pena(g, tercero, conEsc)));
  return { cocina, dados, sirve: !!(p.olla && !cocina && (todo || p.vida <= 2 || valorOlla(p) >= 14)) };
}
// Su cara al elegir es una pista: confiada si lo que empujó suma mucho para esa cantidad de dados, preocupada si suma poco
// (los números están en IMO.pista, en web/js/rival.js); 1 de cada 5 veces finge.
let PISTA = NIVELES[NIVELES.length - 1].pista;        // los de cada nivel van en «o.pista»; se pueden probar otros con confia=10.20.33 duda=3.12.23
const deVerdad = (t, n, P = PISTA) => { const k = Math.max(0, Math.min(MAX, n) - 1); return t >= P.confia[k] ? 1 : t <= P.duda[k] ? -1 : 0; };
function pistaDe(e, si) { const de = deVerdad(sumaDe(si.dados, A_OJO, e.o, si.sirve ? valorOlla(e.J[1]) : null), si.dados.length, e.o.pista || PISTA); return de && mezcla(e.s, e.n, 2, 6) >= (e.o.sincera ?? IMO.sincera) ? -de : de; }
const creible = (pista, t, n, sincera = IMO.sincera, P = PISTA) => { const de = deVerdad(t, n, P); return de === 0 ? (pista === 0 ? 1 : 0.03) : pista === de ? sincera : pista === -de ? 1 - sincera : 0.03; };

// ------------------------------------------------------------------ los jugadores
// El de siempre: sus dos mejores dados y un tercero solo si de verdad suma; sabe para qué sirve cada símbolo.
// «habito»: una costumbre sencilla para la idea nueva. «fijo»: lanza siempre esa cantidad de dados (una receta fija).
function atento(e, info, { habito = false, fijo = 0 } = {}) {
  const o = e.o, yo = e.J[0], rival = e.J[1];
  let cocina = null, mano = yo.mano, tercero = 9;
  if (habito && o.olla && !yo.olla && mano.length >= 4) { const ns = mano.filter(d => num(d.c) && vd(d.c) - d.m <= 6).sort((a, b) => vd(a.c) - vd(b.c)); if (ns.length) { cocina = ns[0]; mano = mano.filter(d => d !== cocina); } }
  if (habito && o.platos && importa(e, e.platos[0], 0) >= 1.5) tercero = 3;
  let g0 = null, v0 = -1e9;
  const conEsc = yo.esc > 0;
  for (const g of grupos(mano, MAX)) {
    const t = aprecia(g, o, conEsc), gano = t >= 14;
    let v = t - (fijo ? (g.length === Math.min(fijo, mano.length) ? 0 : 999) : g.length < 2 && mano.length >= 2 ? 99 : pena(g, tercero, conEsc));
    for (const d of g) {
      if (DADOS[d.t].poder === 'fuego' && gano && rival.esc) v += 7;
      if (DADOS[d.t].poder === 'dulce' && gano && yo.vida < yo.tope) v += 5;
      if (DADOS[d.t].poder === 'ladron' && gano) v += 4;
    }
    if (v > v0) { v0 = v; g0 = g; }
  }
  return { cocina, dados: g0 || [], sirve: !!(habito && yo.olla && !cocina && (yo.vida <= 2 || valorOlla(yo) >= 14)) };
}
const deSiempre = (e, info) => atento(e, info), conHabito = (e, info) => atento(e, info, { habito: true });
// «Tres consejos» que una persona puede seguir mirando la mesa (salen de ver jugar al que piensa):
//   1. Si la rival empuja 1 solo dado, gánale con lo justo: tus dados más flojos que lleguen a 16.
//   2. Si viene fuerte (3 dados sin cara de preocupada, o 2 con cara confiada) y no le ganas con tus tres mejores, no gastes:
//      suelta un escudo si lo tienes, o tu peor dado.
//   3. Si no, tus dos mejores; y el tercero cuando el plato es grande o cuando ella empujó 2 o 3.
const CONSEJOS = { justo: 16, justoGrande: 20, noLlego: 24, noLlegoConfiada: 30 };      // los números de los tres consejos, en la escala de las cartas
function consejos(e, info) {
  const o = e.o, yo = e.J[0], mano = yo.mano, todos = grupos(mano, MAX), grande = o.platos ? importa(e, e.platos[0], 0) >= 1.5 : false;
  const T = o.consejos || CONSEJOS;
  const precio = d => { const v = valeDe(d.c); return v !== null ? v : d.c === 'estrella' ? 10 : d.c === 'espejo' ? A_OJO : d.c === 'escudo' ? (yo.esc ? 0 : 6) : d.c === 'calavera' ? 2 : 0; }, gasto = g => g.reduce((t, d) => t + precio(d), 0);
  const conEsc = yo.esc > 0, suma = g => aprecia(g, o, conEsc), tres = mejor(todos.filter(g => g.length === Math.min(MAX, mano.length)), suma);
  if (info.n === 1 && info.pista <= 0) { const justos = todos.filter(g => suma(g) >= (grande ? T.justoGrande : T.justo)); if (justos.length) return { cocina: null, dados: mejor(justos, g => -gasto(g) - 0.2 * g.length), sirve: false }; }
  const fuerte = (info.n === 3 && info.pista >= 0) || (info.n === 2 && info.pista > 0);
  if (fuerte && suma(tres) < (info.pista > 0 ? T.noLlegoConfiada : T.noLlego)) {
    const esc = mano.find(d => d.c === 'escudo');
    return { cocina: null, dados: [esc && !yo.esc ? esc : [...mano].sort((a, b) => precio(a) - precio(b))[0]], sirve: false };
  }
  if (fuerte || grande || info.n >= 2) return { cocina: null, dados: mejor(todos, g => suma(g) - (g.length < 2 && mano.length >= 2 ? 99 : pena(g, grande || fuerte ? 1 : 5, conEsc))), sirve: false };
  return atento(e, info);
}

// Las jugadas que el que piensa compara: cada grupo de 1 a 3 dados (y, con la olla, qué cocinar y si servir).
function movimientos(e) {
  const yo = e.J[0], movs = [], cocinas = [null];
  if (e.o.olla && !yo.olla && yo.mano.length >= 2) { const ns = yo.mano.filter(d => num(d.c)).sort((a, b) => vd(a.c) - vd(b.c)); if (ns.length) { cocinas.push(ns[0]); if (ns.length > 1) cocinas.push(ns[ns.length - 1]); } }
  for (const cocina of cocinas) {
    const mano = cocina ? yo.mano.filter(d => d !== cocina) : yo.mano;
    for (const g of grupos(mano, MAX)) { const ids = g.map(d => d.id); movs.push({ cocina: cocina ? cocina.id : null, ids, sirve: false }); if (yo.olla && !cocina) movs.push({ cocina: null, ids, sirve: true }); }
  }
  return movs;
}
const alMundo = (c, m, q) => { const mano = c.J[q].mano; return { cocina: m.cocina === null ? null : mano.find(d => d.id === m.cocina), dados: m.ids.map(id => mano.find(d => d.id === id)), sirve: m.sirve }; };

// Un mundo posible, visto desde mi lado: lo que no veo (su mano, su ánimo, el orden de los sacos y lo que saldrá) se imagina.
// Sí sé: mi mano, cuántos dados empujó, la cara que puso, los platos a la vista, las ollas y los dados ya usados.
// Con «tipos» veo además qué dados empujó (no lo que marcan); con «abierta» veo su mano entera.
function imaginar(e, info, s2) {
  const c = clonar(e), o = c.o, yo = c.J[0], ella = c.J[1]; c.s = s2;
  yo.saco = ordenar(yo.saco, s2, 90);
  let dados = null;
  if (!o.abierta) {
    const fijos = o.tipos ? ella.mano.filter(d => info.ids.includes(d.id)) : [], otros = ella.mano.filter(d => !fijos.includes(d));
    const pozo = ordenar([...otros, ...ella.saco], s2, 91);
    ella.mano = [...fijos, ...pozo.splice(pozo.length - otros.length, otros.length)]; ella.saco = pozo;
    for (const d of ella.mano) d.c = caraDe(c, d);
    // si podía girar, no se quedó con dos dados flojos: los volvió a lanzar (una vez)
    if (info.podia) { const flojos = ella.mano.filter(flojo); if (flojos.length >= 2) for (const d of flojos) d.c = caraDe(c, d); }
    if (o.tipos) dados = fijos;
  }
  for (let i = 1; i <= 10 && !dados; i++) { const s = imoElige(c, i); if (!s.cocina && s.dados.length === info.n && s.sirve === info.sirve) dados = s.dados; }
  if (!dados) { const gs = grupos(ella.mano, MAX).filter(g => g.length === info.n); dados = gs.length ? mejor(gs, g => sumaDe(g, A_OJO, o)) : ella.mano.slice(0, info.n); }
  return { e: c, sel: { cocina: null, ids: dados.map(d => d.id), sirve: info.sirve && !!ella.olla }, peso: creible(info.pista, sumaDe(dados, A_OJO, o, info.sirve ? valorOlla(ella) : null), dados.length, o.sincera ?? IMO.sincera, o.pista || PISTA) };
}
function valorar(c) {
  if (c.fin !== null) return c.fin === 0 ? 1 : 0;
  const a = c.J[0], b = c.J[1];
  return Math.max(0.03, Math.min(0.97, 0.5 + 0.55 / VIDA * (a.vida - b.vida) + 0.05 * (Math.min(2, a.esc) - Math.min(2, b.esc)) + 0.006 * (valorOlla(a) - valorOlla(b))));
}
// Un choque entero: la rival elige y empuja primero; después elige el jugador; lanzan a la vez.
function choque(e, yo) {
  marcar(e);
  const antesImo = e.J[1].giros;
  if (antesImo > 0) girar(e, 1);                                        // en los niveles difíciles la rival también gira sus dados (se ve cuando lo hace)
  const si = imoElige(e);
  if (si.cocina) aLaOlla(e, 1, si.cocina);
  const info = { n: si.dados.length, sirve: si.sirve, pista: pistaDe(e, si), ids: si.dados.map(d => d.id), descarto: e.J[1].giros < antesImo, podia: antesImo > 0, cree: sumaDe(si.dados, A_OJO, e.o) }, plato = e.platos[0];
  girar(e); descartar(e);
  const antes = e.J[0].mano.map(d => ({ t: d.t, c: d.c, m: d.m })), sy = yo(e, info);
  if (sy.cocina) aLaOlla(e, 0, sy.cocina);
  return { sy, info, plato, antes, r: resolver(e, [sy, si]) };
}
const pensador = (mundos, adelante) => (e, info) => {
  const movs = movimientos(e), v = new Float64Array(movs.length);
  for (let k = 0; k < mundos; k++) {
    const w = imaginar(e, info, f(f(e.s + 77 | 0) + e.n * 1000 + k | 0));
    for (let i = 0; i < movs.length; i++) {
      const c = clonar(w.e), mio = alMundo(c, movs[i], 0), suyo = alMundo(c, w.sel, 1);
      if (mio.cocina) aLaOlla(c, 0, mio.cocina);
      resolver(c, [mio, suyo]);
      for (let h = 0; h < adelante && c.fin === null; h++) choque(c, conHabito);
      v[i] += w.peso * valorar(c);
    }
  }
  let m = 0; for (let i = 1; i < movs.length; i++) if (v[i] > v[m]) m = i;
  return alMundo(e, movs[m], 0);
};

// ------------------------------------------------------------------ las partidas y la cuenta
const mismo = (a, b) => a.cocina === b.cocina && a.sirve === b.sirve && a.dados.length === b.dados.length && a.dados.every(d => b.dados.includes(d));
function jugar(semilla, o, yo, comparar) {
  const e = nueva(semilla, o), s = { tiros: [0, 0, 0, 0, 0], igual: 0, cocina: 0, sirve: 0, quita: [0, 0, 0, 0, 0], tabla: {}, perdidos: 0, evitables: 0, jugadas: [{}, {}], total: [0, 0], cree: [] };
  while (e.fin === null) {
    const x = choque(e, (e2, info) => { const mio = yo(e2, info); if (comparar && mismo(mio, comparar(e2, info))) s.igual++; return mio; });
    s.tiros[x.sy.dados.length]++; if (x.sy.cocina) s.cocina++; if (x.sy.sirve) s.sirve++; if (x.r.gana >= 0) s.quita[Math.min(4, x.r.cuanto)]++;
    // ¿Tenía en la mano con qué no perder este choque? (mirando después lo que lanzó la rival)
    if (x.r.gana === 1) { s.perdidos++; if (grupos(x.antes, MAX).some(g => { const mias = g.map(d => d.c); return cuentaDe(lasCartas(g, masAlto(x.r.carasSuyas)), o).total >= cuentaDe(cartas(x.r.tiposSuyos, x.r.carasSuyas, [], masAlto(mias)), o).total; })) s.evitables++; }
    s.cree.push([x.info.n, x.info.cree]);
    for (const q of [0, 1]) { if (x.r.jugadas[q]) s.jugadas[q][x.r.jugadas[q]] = (s.jugadas[q][x.r.jugadas[q]] || 0) + 1; s.total[q] += x.r.totales[q]; }
    const k = `${x.info.n}${'-=+'[x.info.pista + 1]}${o.platos ? ' ' + x.plato : ''}`, t = s.tabla[k] || (s.tabla[k] = { n: 0, tiros: [0, 0, 0, 0, 0], gana: 0, pierde: 0, vida: 0 });
    t.n++; t.tiros[x.sy.dados.length]++; if (x.r.gana === 0) t.gana++; if (x.r.gana === 1) { t.pierde++; t.vida += x.r.cuanto; }
  }
  return { gano: e.fin === 0, choques: e.n, vida: e.J[0].vida, ...s };
}

const BASE = { sacoImo: SACOS.imo, lag: true, margen: 10 };      // «margen»: el golpe fuerte de antes de la cinta (ganar por 10 o más quitaba 1 más)
const menu = lista => ({ lista, total: lista.reduce((t, x) => t + x[1], 0) });
const IDEAS = {
  hoy: { nombre: 'Las reglas de hoy', ...BASE },
  margen7: { nombre: 'Hoy, con el golpe fuerte al ganar por 14 o más', ...BASE, margen: 14 },
  sinFuerte: { nombre: 'Hoy, sin golpe fuerte', ...BASE, margen: 0 },
  jugadas: { nombre: 'Jugadas que pesan el doble', ...BASE, bonos: { par: 4, escalera: 10, trio: 12, color: 16, escaleraColor: 30 } },
  tipos: { nombre: 'Se ve qué dados empuja la rival (no lo que marcan)', ...BASE, tipos: true },
  abierta: { nombre: 'Mesa abierta: se ve la mano de la rival', ...BASE, abierta: true },
  golpes: { nombre: 'La cinta, solo golpes: cada choque vale 1 o 2 golpes y se ven los dos que vienen', ...BASE, margen: 0, platos: menu([['normal', 5], ['fuerte', 3]]), imoMira: true },
  cinta: { nombre: 'La cinta con premios: golpe doble, vida, escudo o robar un dado; se ven los dos que vienen', ...BASE, margen: 0, platos: menu([['normal', 4], ['fuerte', 2.5], ['dulce', 1.5], ['escudo', 1.5], ['robo', 1]]), imoMira: true },
  cintaA: { nombre: 'La cinta: normal 4, golpe doble 3, robar 1,5, vida 1', ...BASE, margen: 0, platos: menu([['normal', 4], ['fuerte', 3], ['robo', 1.5], ['dulce', 1]]), imoMira: true },
  cintaB: { nombre: 'La cinta: normal 3, golpe doble 4, robar 1,5, vida 1', ...BASE, margen: 0, platos: menu([['normal', 3], ['fuerte', 4], ['robo', 1.5], ['dulce', 1]]), imoMira: true },
  cintaC: { nombre: 'La cinta: normal 3, golpe doble 4, robar 2', ...BASE, margen: 0, platos: menu([['normal', 3], ['fuerte', 4], ['robo', 2]]), imoMira: true },
  cintaFinal: { nombre: 'LA CINTA que se propone: normal 3, golpe doble 4, robar un dado 2; se ven los dos que vienen', ...BASE, margen: 0, platos: menu([['normal', 3], ['fuerte', 4], ['robo', 2]]), imoMira: true },
  cintaFinalTipos: { nombre: 'La cinta que se propone + se ve qué dados empuja la rival', ...BASE, margen: 0, tipos: true, platos: menu([['normal', 3], ['fuerte', 4], ['robo', 2]]), imoMira: true },
  cintaLista: { nombre: 'La cinta que se propone, contra una Imo que nunca juega sin pensar', ...BASE, margen: 0, platos: menu([['normal', 3], ['fuerte', 4], ['robo', 2]]), imoMira: true, imoLista: true },
  cintaFuerte: { nombre: 'La cinta que se propone, contra una Imo con mejor saco', ...BASE, sacoImo: SACOS.imo7, margen: 0, platos: menu([['normal', 3], ['fuerte', 4], ['robo', 2]]), imoMira: true },
  cintaListaFuerte: { nombre: 'La cinta que se propone, contra una Imo que nunca juega sin pensar y con mejor saco', ...BASE, sacoImo: SACOS.imo7, margen: 0, platos: menu([['normal', 3], ['fuerte', 4], ['robo', 2]]), imoMira: true, imoLista: true },
  juego: { nombre: 'LO QUE HAY EN EL JUEGO: dados de póker, la cinta, se ve qué dados empuja Imo, y una Imo difícil (no juega sin pensar, su saco, sus giros y su escudo de entrada)', ...BASE, sacoImo: SACOS.imo, margen: 0, tipos: true, platos: menu([['normal', 3], ['fuerte', 4], ['robo', 2]]), imoMira: true, imoLista: true, imoGira: 2, escudoImo: 1 },
  cintaTonta: { nombre: 'La cinta con premios, contra una rival que no mira la cinta', ...BASE, margen: 0, platos: menu([['normal', 4], ['fuerte', 2.5], ['dulce', 1.5], ['escudo', 1.5], ['robo', 1]]) },
  olla: { nombre: 'La olla: un dado apartado sube 4 por choque; si te golpean, se vuelca', ...BASE, olla: { sube: 4, tope: 12, vuelca: true, imo: 0.4 } },
  ollaSegura: { nombre: 'La olla que no se vuelca', ...BASE, olla: { sube: 4, tope: 12, vuelca: false, imo: 0.4 } },
  cintaTipos: { nombre: 'La cinta con premios + se ve qué dados empuja la rival', ...BASE, margen: 0, tipos: true, platos: menu([['normal', 4], ['fuerte', 2.5], ['dulce', 1.5], ['escudo', 1.5], ['robo', 1]]), imoMira: true },
};

// Cómo elige sus 3 dados especiales entre los 5 que le ofrecen: al azar, o los que más ayudan según una lista de preferencia.
const ELEGIR = {
  azar: (cinco, semilla) => cinco.map((t, i) => [mezcla(semilla, 1, i, 37), t]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(x => x[1]),
  orden: lista => cinco => lista.filter(t => cinco.includes(t)).slice(0, 3),
};
const SACO_DE = nombre => (nombre === 'elige' ? ELEGIR.azar : nombre.startsWith('elige:') ? ELEGIR.orden(nombre.slice(6).split('+')) : nombre.includes('+') ? [...SACOS.base, ...nombre.split('+').slice(1)] : SACOS[nombre]);
const args = process.argv.slice(2), extra = Object.fromEntries(args.filter(a => a.includes('=')).map(a => { const [k, v] = a.split('='); return [k, v === 'si' ? true : v === 'no' ? false : isNaN(+v) || k === 'confia' || k === 'duda' ? v : +v]; }));
const tres = v => String(v).split('.').map(Number);
if (extra.confia || extra.duda) PISTA = { confia: extra.confia ? tres(extra.confia) : PISTA.confia, duda: extra.duda ? tres(extra.duda) : PISTA.duda };
if (typeof extra.sacoImo === 'string') extra.sacoImo = extra.sacoImo.includes('+') ? con(...extra.sacoImo.split('+').filter(t => DADOS[t])) : SACOS[extra.sacoImo];
const [cuales = 'juego', nPartidas = '300', mundos = '14', adelante = '3', saco = 'elige'] = args.filter(a => !a.includes('=') && a !== 'tabla' && a !== 'corto' && a !== 'jugadas');
const n = +nPartidas, listo = pensador(+mundos, +adelante), de100 = (a, b) => (b ? Math.round(100 * a / b) : 0);

// ------------------------------------------------------------------ LA PARTIDA DE 10 RONDAS, con tienda entre ronda y ronda
// uso: node laboratorio-de-decisiones.mjs corrida [partidas=500] [mundos=14] [adelante=3] [corto]
//      Cada ronda es un duelo a 3 de vida contra la rival de ese nivel (web/js/rival.js). Al ganar se cobran monedas y
//      se compra en la tienda con una costumbre fija («política»). Perder una ronda acaba la partida.
const RONDA = { lag: true, margen: 0, tipos: true, platos: menu([['normal', 3], ['fuerte', 4], ['robo', 2]]), imoMira: true, imoLista: true };
const azarDe = (semilla, a, b) => { let i = 0; return () => mezcla(semilla, a, b * 64 + i++, 41); };
// A qué dado se le aplica un artículo que pide elegir uno: la cara, al dado con más huecos; el duplicador, al mejor dado
// especial que tenga (o al dado de la baraja con menos huecos); la tijera, al dado de la baraja con más huecos.
const MEJORES = ['picante', 'doble', 'critico', 'ladron', 'dulce', 'fuego', 'espejo'];
function elegirDado(c, id) {
  const a = TIENDA[id], k = objetivos(c, id), suyos = c.dados.filter(d => k.includes(d.k));
  if (a.clase === 'cara') return mejor(suyos, d => huecosDe(d)).k;
  if (a.clase === 'duplicador') return mejor(suyos, d => (MEJORES.includes(d.base) ? 20 - MEJORES.indexOf(d.base) : -huecosDe(d))).k;
  return mejor(suyos, d => (MEJORES.includes(d.base) ? -9 : huecosDe(d))).k;
}
// Una política de tienda: compra lo primero de su lista que esté en oferta y le alcance; si no hay nada de su lista y le
// sobran monedas, paga por ver otras ofertas (hasta 2 veces).
const porOrden = orden => (c, semilla) => {
  let intento = 0, ofertas = ofertasDeTienda(c, azarDe(semilla, c.ronda, 0));
  for (let v = 0; v < 14; v++) {
    const id = orden.find(x => ofertas.includes(x) && puedeComprar(c, x));
    if (id) { comprar(c, id, TIENDA[id].pide ? elegirDado(c, id) : null); ofertas = ofertas.filter(x => x !== id); continue; }
    if (c.monedas >= OTRAS_OFERTAS + 4 && intento < 2) { c.monedas -= OTRAS_OFERTAS; ofertas = ofertasDeTienda(c, azarDe(semilla, c.ronda, ++intento)); continue; }
    break;
  }
};
const TODO = Object.keys(TIENDA);
const POLITICAS = {
  'no compra nada': () => {},
  'compra al azar': (c, semilla) => { const r = azarDe(semilla, c.ronda, 7); let ofertas = ofertasDeTienda(c, azarDe(semilla, c.ronda, 0)); for (let v = 0; v < 8; v++) { const si = ofertas.filter(x => puedeComprar(c, x)); if (!si.length) break; const id = si[Math.floor(r() * si.length)]; comprar(c, id, TIENDA[id].pide ? elegirDado(c, id) : null); ofertas = ofertas.filter(x => x !== id); } },
  'primero dados especiales': porOrden(['dado-picante', 'dado-doble', 'duplicador', 'dado-critico', 'cara-estrella', 'cara-comodin', 'cara-escudo', 'dado-ladron', 'dado-dulce', 'cara-calavera', 'giro', 'descarte', 'corazon', 'cara-trebol', 'dado-fuego', 'dado-espejo', 'escudo']),
  'primero caras de habilidad': porOrden(['cara-estrella', 'cara-comodin', 'cara-escudo', 'cara-calavera', 'cara-trebol', 'dado-picante', 'dado-doble', 'duplicador', 'giro', 'descarte', 'corazon', 'dado-critico', 'dado-ladron', 'dado-dulce', 'escudo']),
  'primero aguantar (corazones y escudos)': porOrden(['corazon', 'escudo', 'cara-escudo', 'dado-dulce', 'cara-estrella', 'cara-comodin', 'dado-picante', 'dado-doble', 'giro', 'descarte', 'cara-calavera', 'duplicador']),
  'solo estrellas y comodines': porOrden(['cara-estrella', 'cara-comodin', 'duplicador', 'giro', 'descarte']),
  'adelgazar el saco (tijera) y dados': porOrden(['tijera', 'dado-picante', 'dado-doble', 'duplicador', 'cara-estrella', 'cara-comodin', 'cara-escudo', 'dado-critico', 'giro', 'descarte']),
};
function correr(semilla, jugador, tienda, o = {}) {
  const c = nuevaCorrida(), choques = [];
  for (; c.ronda <= RONDAS; c.ronda++) {
    const nivel = NIVELES[c.ronda - 1];
    const mios = c.dados.map(d => definir('yo' + d.k, d.base, d.caras)), suyos = sacoDeNivel(c.ronda).map((d, i) => definir('su' + i, d.base, d.caras));
    const r = jugar(f(Math.imul(semilla, 7919) + c.ronda * 104729 | 0), { ...RONDA, ...o, sacoYo: mios, sacoImo: suyos, vida: c.vida, giros: c.giros, descartes: c.descartes, escudoYo: c.escudo, escudoImo: nivel.escudos, imoGira: nivel.giros, lag: nivel.lag, juega: juegaDeNivel(c.ronda), pista: nivel.pista }, jugador);
    c.escudo = 0; choques.push(r.choques);
    if (!r.gano) return { gano: false, llego: c.ronda, choques, c };
    c.monedas += premioDeRonda(r.vida);
    if (c.ronda < RONDAS) tienda(c, semilla);
  }
  return { gano: true, llego: RONDAS + 1, choques, c };
}
// uso: node laboratorio-de-decisiones.mjs articulos [partidas=1500] nivel=5
//      Cuánto ayuda cada artículo de la tienda: de cada 100 rondas contra la rival de ese nivel, cuántas gana el jugador
//      (en automático) con la baraja pelada y con cada compra. Sirve para ponerles precio.
if (cuales === 'articulos') {
  const nivel = extra.nivel || 5, N = NIVELES[nivel - 1], jugador = extra.consejos ? consejos : conHabito;
  const unaRonda = (compras, semilla) => {
    const c = nuevaCorrida(); c.monedas = 999;
    for (const id of compras) comprar(c, id, TIENDA[id].pide ? elegirDado(c, id) : null);
    const mios = c.dados.map(d => definir('yo' + d.k, d.base, d.caras)), suyos = sacoDeNivel(nivel).map((d, i) => definir('su' + i, d.base, d.caras));
    return jugar(semilla, { ...RONDA, sacoYo: mios, sacoImo: suyos, vida: c.vida, giros: c.giros, descartes: c.descartes, escudoYo: c.escudo, escudoImo: N.escudos, imoGira: N.giros, lag: N.lag, juega: juegaDeNivel(nivel), pista: N.pista }, jugador).gano;
  };
  const gana = compras => { let g = 0; for (let s2 = 1; s2 <= n; s2++) g += unaRonda(compras, f(s2 * 31 + 7)); return de100(g, n); };
  const veces = (id, k) => Array(k).fill(id), base = gana([]);
  console.log(`Contra la rival de la ronda ${nivel} (${n} rondas por fila, ±${Math.round(100 * Math.sqrt(0.24 / n) * 2)}): con la baraja pelada gana ${base} de cada 100.`);
  const filas = [...Object.keys(TIENDA).map(id => [TIENDA[id].nombre + (TIENDA[id].clase === 'cara' ? ' (cara)' : TIENDA[id].clase === 'dado' ? ' (dado)' : ''), [id]]),
    ['4 caras de escudo', veces('cara-escudo', 4)], ['4 estrellas', veces('cara-estrella', 4)], ['4 comodines', veces('cara-comodin', 4)], ['4 calaveras', veces('cara-calavera', 4)], ['4 tréboles', veces('cara-trebol', 4)],
    ['los 20 huecos llenos (4 de cada una)', ['escudo', 'trebol', 'estrella', 'calavera', 'comodin'].flatMap(x => veces('cara-' + x, 4))],
    ['picante + doble', ['dado-picante', 'dado-doble']], ['picante + doble + crítico', ['dado-picante', 'dado-doble', 'dado-critico']], ['picante y duplicarlo 2 veces', ['dado-picante', 'duplicador', 'duplicador']],
    ['4 tijeras', veces('tijera', 4)], ['picante + doble + 4 tijeras', ['dado-picante', 'dado-doble', ...veces('tijera', 4)]], ['2 corazones', veces('corazon', 2)], ['2 giros y 2 descartes', ['giro', 'giro', 'descarte', 'descarte']]];
  for (const [nombre, compras] of filas) { const g = gana(compras), precio = compras.reduce((t, id) => t + TIENDA[id].precio, 0); console.log(`  ${nombre.padEnd(40)} gana ${String(g).padStart(3)} (${g - base >= 0 ? '+' : ''}${g - base}) · cuesta ${String(precio).padStart(2)} · ${((g - base) / precio).toFixed(1)} puntos por moneda`); }
  process.exit(0);
}
// uso: node laboratorio-de-decisiones.mjs pista [rondas=800]
//      Lo que Imo cree que suman los dados que empuja, en cada nivel: sirve para poner cuándo se ve confiada o preocupada
//      (más o menos 1 de cada 4 veces cada cara).
if (cuales === 'pista') {
  for (let nivel = 1; nivel <= RONDAS; nivel++) {
    const N = NIVELES[nivel - 1], todo = [];
    for (let s2 = 1; s2 <= n; s2++) {
      const c = nuevaCorrida(), mios = c.dados.map(d => definir('yo' + d.k, d.base, d.caras)), suyos = sacoDeNivel(nivel).map((d, i) => definir('su' + i, d.base, d.caras));
      todo.push(...jugar(f(s2 * 17 + nivel), { ...RONDA, sacoYo: mios, sacoImo: suyos, escudoImo: N.escudos, imoGira: N.giros, lag: N.lag, juega: juegaDeNivel(nivel), pista: N.pista }, conHabito).cree);
    }
    const pct = (l, q) => { const o = [...l].sort((x, y) => x - y); return o.length ? o[Math.min(o.length - 1, Math.floor(q * o.length))] : '–'; };
    console.log(`nivel ${String(nivel).padStart(2)} · ` + [1, 2, 3].map(k => { const l = todo.filter(x => x[0] === k).map(x => x[1]); return `${k} dado(s) (${String(de100(l.length, todo.length)).padStart(2)} de cada 100): 25% ${String(pct(l, 0.25)).padStart(2)} · 75% ${String(pct(l, 0.75)).padStart(2)}`; }).join('   '));
  }
  process.exit(0);
}
if (cuales === 'corrida') {
  const corto = process.argv.includes('corto'), JUGADORES = [['en automático', conHabito], ['con consejos', consejos], ...(corto ? [] : [['pensando cada choque', listo]])];
  console.log(`LA PARTIDA DE ${RONDAS} RONDAS · ${n} partidas por fila · margen de error: ±${Math.round(100 * Math.sqrt(0.21 / n) * 2)} puntos`);
  console.log('Cada fila: de cada 100 partidas, cuántas GANAN las 10 rondas · hasta qué ronda llegan de media · de cada 100, cuántas siguen vivas al empezar cada ronda (2 a 10)');
  const fila = (nombre, jugador, tienda, o) => {
    const R = []; for (let s2 = 1; s2 <= n; s2++) R.push(correr(s2, jugador, tienda, o));
    const vivas = Array.from({ length: RONDAS - 1 }, (_, i) => de100(R.filter(x => x.llego > i + 1).length, n));
    const ch = R.flatMap(x => x.choques), dura = (ch.reduce((a, b2) => a + b2, 0) / Math.max(1, ch.length)).toFixed(1);
    const total = (R.reduce((t, x) => t + x.choques.reduce((a, b2) => a + b2, 0), 0) / n).toFixed(0);
    // de las que empiezan cada ronda (1 a 10), cuántas de cada 100 la ganan
    const pasa = Array.from({ length: RONDAS }, (_, i) => de100(R.filter(x => x.llego > i + 1).length, R.filter(x => x.llego > i).length));
    console.log(`  ${nombre.padEnd(40)} gana ${String(de100(R.filter(x => x.gano).length, n)).padStart(3)} · llega a la ronda ${(R.reduce((t, x) => t + Math.min(RONDAS, x.llego), 0) / n).toFixed(1).padStart(4)} · vivas: ${vivas.map(v => String(v).padStart(3)).join(' ')} · gana cada ronda: ${pasa.map(v => String(v).padStart(3)).join(' ')} · ${dura} choques por ronda, ${total} por partida`);
    return R;
  };
  const cuales2 = extra.politica ? Object.keys(POLITICAS).filter(k => k.includes(extra.politica)) : Object.keys(POLITICAS);
  for (const [nombre, jugador] of JUGADORES) { console.log(`\n${nombre.toUpperCase()}`); for (const pol of cuales2) fila(pol, jugador, POLITICAS[pol], {}); }
  // con qué acaba una partida ganada: lo que suele llevar quien compra «primero dados especiales»
  if (process.argv.includes('tabla')) {
    const R = []; for (let s2 = 1; s2 <= n; s2++) R.push(correr(s2, consejos, POLITICAS['primero dados especiales'], {}));
    const fin = R.filter(x => x.llego >= 6), med = k => (fin.reduce((t, x) => t + k(x.c), 0) / Math.max(1, fin.length)).toFixed(1);
    console.log(`\nQuien llega al menos a la ronda 6 (con consejos, primero dados): ${med(c => c.dados.length)} dados · ${med(c => 20 - c.dados.filter(d => DADOS[d.base].carta).reduce((t, d) => t + huecosDe(d), 0))} huecos llenos · ${med(c => c.dados.filter(d => !DADOS[d.base].carta).length)} especiales · ${med(c => c.giros)} giros · ${med(c => c.vida)} de vida · le sobran ${med(c => c.monedas)} monedas`);
  }
  process.exit(0);
}
console.log(`${n} partidas por idea contra Imo, con el saco «${saco}». El que piensa imagina ${mundos} mundos por jugada y ${adelante} choques hacia adelante. Margen de error: ±${Math.round(100 * Math.sqrt(0.21 / n) * 2)} puntos.\n`);
for (const id of cuales.split(',')) {
  const o = { ...IDEAS[id], sacoYo: SACO_DE(saco), ...extra }, t0 = Date.now(), corto = process.argv.includes('corto');
  if (!IDEAS[id]) { console.log(`No conozco la idea «${id}». Las que hay: ${Object.keys(IDEAS).join(', ')}`); continue; }
  const hayHabito = !!(o.platos || o.olla);
  const A = [], H = [], P = [], C = [], T = { dos: 0, tres: 0 };
  for (let s = 1; s <= n; s++) {
    A.push(jugar(s, o, deSiempre)); H.push(hayHabito ? jugar(s, o, conHabito) : A[A.length - 1]); C.push(jugar(s, o, consejos)); P.push(corto ? C[C.length - 1] : jugar(s, o, listo, conHabito));
    T.dos += jugar(s, o, (e, info) => atento(e, info, { fijo: 2 })).gano; T.tres += jugar(s, o, (e, info) => atento(e, info, { fijo: 3 })).gano;
  }
  const gana = X => X.filter(x => x.gano).length, media = (X, k) => (X.reduce((t, x) => t + k(x), 0) / X.length).toFixed(1);
  const perdidas = H.map((x, i) => i).filter(i => !H[i].gano), ganadas = H.map((x, i) => i).filter(i => H[i].gano);
  const culpa = perdidas.filter(i => P[i].gano).length, alReves = ganadas.filter(i => !P[i].gano).length;
  const tiros = P.reduce((t, x) => t.map((v, i) => v + x.tiros[i]), [0, 0, 0, 0, 0]), nTiros = tiros.reduce((a, b) => a + b, 0), igual = P.reduce((t, x) => t + x.igual, 0);
  const quita = H.reduce((t, x) => t.map((v, i) => v + x.quita[i]), [0, 0, 0, 0, 0]), nQuita = quita.reduce((a, b) => a + b, 0);
  const nCh = X => X.reduce((t, x) => t + x.choques, 0), jug = (X, q) => { const t = {}; for (const x of X) for (const [k, v] of Object.entries(x.jugadas[q])) t[k] = (t[k] || 0) + v; return Object.entries(t).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${de100(v, nCh(X))}`).join(' · ') || 'ninguna'; };
  const medio = (X, q) => (X.reduce((t, x) => t + x.total[q], 0) / nCh(X)).toFixed(1);
  if (process.argv.includes('jugadas')) console.log(`  [${id}] jugadas de cada 100 choques · yo en automático: ${jug(A, 0)} (suma media ${medio(A, 0)}) · Imo: ${jug(A, 1)} (suma media ${medio(A, 1)})`);
  if (process.argv.includes('jugadas')) {
    const todo = A.flatMap(x => x.cree), pct = (l, q) => { const o = [...l].sort((a, b) => a - b); return o[Math.min(o.length - 1, Math.floor(q * o.length))]; };
    for (const k of [0, 1, 2, 3]) { const l = todo.filter(x => !k || x[0] === k).map(x => x[1]); if (l.length) console.log(`  lo que Imo cree que suma al empujar ${k || 'cualquier cantidad de'} dado(s) (${de100(l.length, todo.length)} de cada 100 choques): 10% ${pct(l, 0.1)} · 20% ${pct(l, 0.2)} · 30% ${pct(l, 0.3)} · mitad ${pct(l, 0.5)} · 70% ${pct(l, 0.7)} · 80% ${pct(l, 0.8)} · 90% ${pct(l, 0.9)}`); }
  }
  if (corto) { console.log(`${(id + ' ' + Object.entries(extra).map(([k, v]) => k + '=' + (Array.isArray(v) ? v.length + ' dados' : v)).join(' ')).padEnd(70)} en automático ${String(de100(gana(A), n)).padStart(3)} · con consejos ${String(de100(gana(C), n)).padStart(3)} · dura ${media(A, x => x.choques)} / ${media(C, x => x.choques)} choques`); continue; }
  console.log(`== ${id} · ${o.nombre} ==`);
  console.log(`  recetas fijas: lanzar siempre 2 dados gana ${de100(T.dos, n)} de cada 100 · lanzar siempre 3 gana ${de100(T.tres, n)}`);
  console.log(`  jugando como siempre (dos mejores y un tercero si suma): gana ${de100(gana(A), n)} · dura ${media(A, x => x.choques)} choques`);
  if (hayHabito) console.log(`  con una costumbre sencilla para lo nuevo: gana ${de100(gana(H), n)} · dura ${media(H, x => x.choques)} choques`);
  console.log(`  siguiendo tres consejos que se ven en la mesa: gana ${de100(gana(C), n)} · dura ${media(C, x => x.choques)} choques · lanza 1 dado ${de100(C.reduce((t, x) => t + x.tiros[1], 0), C.reduce((t, x) => t + x.choques, 0))} de cada 100 choques, 3 dados ${de100(C.reduce((t, x) => t + x.tiros[3], 0), C.reduce((t, x) => t + x.choques, 0))}`);
  console.log(`  pensando cada choque: gana ${de100(gana(P), n)} · dura ${media(P, x => x.choques)} choques   ← lo que premia decidir: +${de100(gana(P), n) - Math.max(de100(gana(H), n), de100(gana(A), n))}`);
  console.log(`  LA CULPA: de ${perdidas.length} partidas que perdió el de la costumbre, el que piensa habría ganado ${culpa} con la misma suerte (${de100(culpa, perdidas.length)} de cada 100). Al revés: perdió ${alReves} de las ${ganadas.length} que el otro ganó (${de100(alReves, ganadas.length)} de cada 100).`);
  console.log(`  cómo juega el que piensa: lanza 1 dado ${de100(tiros[1], nTiros)} de cada 100 choques · 2 dados ${de100(tiros[2], nTiros)} · 3 dados ${de100(tiros[3], nTiros)} · hace lo mismo que la costumbre en ${de100(igual, nTiros)} de cada 100`);
  if (o.olla) console.log(`  la olla: el que piensa cocina ${media(P, x => x.cocina)} veces por partida y sirve ${media(P, x => x.sirve)}; el de la costumbre, ${media(H, x => x.cocina)} y ${media(H, x => x.sirve)}`);
  console.log(`  choques perdidos que se podían ganar o empatar con lo que había en la mano: ${de100(A.reduce((t, x) => t + x.evitables, 0), A.reduce((t, x) => t + x.perdidos, 0))} de cada 100 (jugando como siempre) · ${de100(P.reduce((t, x) => t + x.evitables, 0), P.reduce((t, x) => t + x.perdidos, 0))} (el que piensa)`);
  console.log(`  los golpes (jugador de la costumbre): quitan 0 por un escudo ${de100(quita[0], nQuita)} de cada 100 · 1 de vida ${de100(quita[1], nQuita)} · 2 ${de100(quita[2], nQuita)} · 3 o más ${de100(quita[3] + quita[4], nQuita)}`);
  if (process.argv.includes('tabla')) for (const [nombre, X] of [['el que piensa', P], ['el de la costumbre', H]]) {
    const tabla = {}; for (const x of X) for (const [k, t] of Object.entries(x.tabla)) { const T2 = tabla[k] || (tabla[k] = { n: 0, tiros: [0, 0, 0, 0, 0], gana: 0, pierde: 0, vida: 0 }); T2.n += t.n; T2.gana += t.gana; T2.pierde += t.pierde; T2.vida += t.vida; t.tiros.forEach((v, i) => { T2.tiros[i] += v; }); }
    console.log(`  ${nombre}, según lo que ve (cuántos dados empuja Imo y su cara: - preocupada, = normal, + confiada):`);
    for (const k of Object.keys(tabla).sort()) { const t = tabla[k]; console.log(`    ${k.padEnd(10)} ${String(t.n).padStart(5)} choques · lanza 1: ${String(de100(t.tiros[1], t.n)).padStart(3)} · 2: ${String(de100(t.tiros[2], t.n)).padStart(3)} · 3: ${String(de100(t.tiros[3], t.n)).padStart(3)} · gana el choque ${String(de100(t.gana, t.n)).padStart(3)} · lo pierde ${String(de100(t.pierde, t.n)).padStart(3)} (y le quitan ${(t.vida / Math.max(1, t.pierde)).toFixed(2)})`); }
  }
  console.log(`  (${((Date.now() - t0) / 1000).toFixed(0)} s)\n`);
}
