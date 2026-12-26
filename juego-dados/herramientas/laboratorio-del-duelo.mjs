// EL LABORATORIO DEL DUELO: juega solo miles de partidas con las reglas de verdad (web/js/reglas.js y rival.js), sin
// pantalla, para afinar los números: la vida de la rival en cada ronda, su cuadro, los precios y lo que vale cada objeto.
// No es el juego: es una calculadora que prueba «jugadores» con distintas maneras de jugar y de comprar.
//
//   node herramientas/laboratorio-del-duelo.mjs [modo] [clave=valor…]
//     partidas (por defecto)   varias maneras de jugar: cuántas partidas ganan y hasta qué ronda llegan
//     rondas                   ronda por ronda: cuántas veces se gana, con cuántas jugadas y cuánta vida le sobra
//     primera                  la primera ronda: con cuántas jugadas se gana (la idea de Edgar: con 1 o 2, bien planeado)
//     objetos                  lo que aporta cada objeto: partidas ganadas con él desde el principio
//   claves: n=300 (partidas por prueba) · semilla=7 · vida=1.1 (multiplica la vida de todos los niveles, para probar)
import * as R from '../web/js/reglas.js';
import { NIVELES, cuadroDe } from '../web/js/rival.js';

const args = Object.fromEntries(process.argv.slice(2).filter(a => a.includes('=')).map(a => a.split('=')));
const MODO = process.argv.slice(2).find(a => !a.includes('=')) || 'partidas';
const N = +args.n || 300, K_VIDA = +args.vida || 1;
if (args.vidas) args.vidas.split(',').forEach((v, i) => { if (NIVELES[i] && +v) NIVELES[i].vida = +v; });      // vidas=60,90,…  prueba otras vidas sin tocar rival.js

// Un azar que se puede repetir (la misma semilla da las mismas partidas).
function semilla(s) { let a = s >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
let azar = semilla(+args.semilla || 7);
const entero = n => Math.min(n - 1, Math.floor(azar() * n));
const baraja = a => { for (let i = a.length - 1; i > 0; i--) { const j = entero(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Cada dado del jugador con sus propias caras: se apunta en las reglas con un nombre propio.
let serie = 0;
const tipoDe = d => { const id = 'L' + (serie++ % 4000); R.definir(id, d.base, d.caras); return id; };
const caraAlAzar = tipo => { const c = R.DADOS[tipo].caras; return c[entero(c.length)]; };

// ---------------------------------------------------------------- cómo juega una ronda
// Todas las jugadas posibles con los dados de la mano (de 1 a 5 dados), con lo que valen.
function subconjuntos(lista, max) {
  const res = [];
  const sigue = (desde, llevo) => { if (llevo.length) res.push([...llevo]); if (llevo.length === max) return; for (let i = desde; i < lista.length; i++) { llevo.push(lista[i]); sigue(i + 1, llevo); llevo.pop(); } };
  sigue(0, []);
  return res;
}
// El mejor orden para lanzar unos dados (con el Calculabot, el primero vale el triple: va el más alto).
const enOrden = (dados, c) => (c.objetos.includes('calculabot') ? [...dados].sort((a, b) => (R.valorDe(b.cara) || 0) - (R.valorDe(a.cara) || 0)) : dados);

// Una ronda entera. «como»: la manera de jugar. Devuelve { gano, jugadas: las que usó, sobran, vida: la que le quedó
// a la rival, oro: el que ganó jugando, mejor: su jugada más fuerte, sinDados }.
function jugarRonda(c, ronda, como) {
  const q = cuadroDe(ronda, azar, { extintor: c.objetos.includes('extintor') });
  q.vida = q.vidaMax = Math.round(q.vida * K_VIDA);
  const todos = c.dados.map(d => ({ d, tipo: tipoDe(d), cara: null, candado: false }));
  let saco = baraja([...todos]), usados = [], mano = [], jugadas = R.jugadasDe(c), descartes = R.descartesDe(c), oro = 0, mejor = 0, mochi = c.objetos.includes('mochi'), tipico = 0;
  const tope = R.manoDe(c), fichas = c.fichas;
  if (c.objetos.includes('libro') && fichas.length < R.MAX_FICHAS) fichas.push(Object.keys(R.FICHAS)[entero(6)]);
  const llenar = () => { while (mano.length < tope && saco.length) { const x = saco.shift(); x.cara = caraAlAzar(x.tipo); x.candado = false; mano.push(x); } };
  const gastar = f => { const i = fichas.indexOf(f); if (i < 0) return false; fichas.splice(i, 1); return true; };
  const con = (t, roja = false) => ({ objetos: c.objetos, copia: R.masAltoDeCuadro(q, t), primera: t === 0, roja });
  const cuenta = (dados, t, roja) => R.cuentaDeJugada(enOrden(dados, c).map(x => ({ tipo: x.tipo, cara: x.cara })), con(t, roja));
  // la mejor jugada de la mano contra la casilla t: la que más daño hace (y, si empatan, la que gasta menos dados)
  const mejorJugada = (t, roja = false) => {
    let m = null;
    for (const s of subconjuntos(mano.filter(x => !x.candado), R.MAX_TIRO)) {
      const k = cuenta(s, t, roja), p = R.prever(q, t, k, { objetos: c.objetos }), v = Math.min(p.dano, q.vida) * 1000 + p.monedas * 4 - s.length;
      if (!m || v > m.v) m = { s, k, p, v };
    }
    return m;
  };
  llenar();
  let t = 0;
  for (; t < jugadas; t++) {
    // los dados negativos de la casilla caen sobre mi mano
    for (const neg of R.negativosDe(q, t)) {
      neg.fuera = true;
      const r = R.negativoEnMano(mano.map(x => ({ tipo: x.tipo, cara: x.cara, candado: x.candado })), neg.cara, azar);
      if (r.escudo !== undefined) usados.push(...mano.splice(r.escudo, 1));
      else if (r.que === 'candado' && !r.nada) mano[r.dado].candado = true;
      else if (r.que === 'bajar' && !r.nada) mano[r.dado].cara = r.cara;
      else if (r.que === 'fuera' && !r.nada) usados.push(...mano.splice(r.dado, 1));
    }
    if (como.fichas) {
      if (gastar('dorada')) jugadas++;
      if (!saco.length && usados.length >= 5 && fichas.includes('verde')) { gastar('verde'); saco = baraja(usados); usados = []; llenar(); }
    }
    if (!mano.length) { if (como.fichas && usados.length && gastar('verde')) { saco = baraja(usados); usados = []; llenar(); } else return { gano: false, jugadas: t, sobran: 0, vida: q.vida, oro, mejor, sinDados: true }; }
    // combinar: dos dados normales del mismo tamaño de la mano (los que muestran menos) → uno más grande, que llega mostrando su cara más alta
    if (como.combina && c.dados.length > (como.combinaHasta || R.MIN_SACO)) {
      const pares = [];
      for (let i = 0; i < mano.length; i++) for (let j = i + 1; j < mano.length; j++) if (R.seCombinan(mano[i].d, mano[j].d)) pares.push([mano[i], mano[j]]);
      pares.sort((a, b) => (R.valorDe(a[0].cara) || 0) + (R.valorDe(a[1].cara) || 0) - (R.valorDe(b[0].cara) || 0) - (R.valorDe(b[1].cara) || 0));
      if (pares.length) {
        const [a, b] = pares[0], nuevo = R.combinar(c, a.d.k, b.d.k);
        if (nuevo) { const x = { d: nuevo, tipo: tipoDe(nuevo), cara: R.caraAlta(nuevo.caras), candado: false }; mano.splice(mano.indexOf(a), 1, x); mano.splice(mano.indexOf(b), 1); todos.push(x); }
      }
    }
    const quedan = jugadas - t;                       // jugadas que me quedan, contando esta
    let m = mejorJugada(t);
    // descartar: si esta jugada no lleva el paso que hace falta, cambio los dados que no entran en ella… pero solo los
    // que me sobran: cada dado descartado es un dado menos para las jugadas que todavía necesito
    if (como.descarta) {
      for (let v = 0; v < 3 && descartes > 0 && saco.length && m.p.dano < q.vida; v++) {
        const paso = q.vida / Math.min(quedan, como.prisa || quedan), fuera = mano.filter(x => !m.s.includes(x) && !x.candado && !(como.guardaEscudo && x.cara === 'escudo'));
        const floja = m.p.dano < paso * (como.exige || 1) && !(m.p.escudo && quedan > 1);
        if (!floja) break;
        tipico = Math.max(tipico, m.p.dano, 1);
        const faltan = Math.min(quedan - 1, Math.ceil((q.vida - m.p.dano) / tipico)), sobran = como.cuenta ? mano.length + saco.length - m.s.length - 4 * faltan : 5;
        // se van los que no entran en la jugada; si la jugada es de un solo dado bajo, se va casi toda la mano
        const van = (m.k.jugada || m.s.length >= 4 ? fuera : mano.filter(x => !x.candado && (R.valorDe(x.cara) || 9) <= 3)).sort((a, b) => (R.valorDe(a.cara) || 9) - (R.valorDe(b.cara) || 9)).slice(0, Math.min(5, sobran));
        if (!van.length) break;
        descartes--;
        for (const x of van) { mano.splice(mano.indexOf(x), 1); usados.push(x); }
        llenar();
        m = mejorJugada(t);
      }
    }
    // la Señorita mochi o una ficha rosa: lanzar otra vez los dados que no entran en mi jugada
    if ((mochi || (como.fichas && fichas.includes('rosa'))) && m.p.dano < q.vida) {
      const otros = mano.filter(x => !m.s.includes(x) && !x.candado && x.cara !== 'escudo');
      if (otros.length >= 2) { if (mochi) mochi = false; else gastar('rosa'); for (const x of otros) x.cara = caraAlAzar(x.tipo); m = mejorJugada(t); }
    }
    if (como.fichas) {
      if (descartes === 0 && m.p.dano < q.vida / quedan && gastar('azul')) descartes++;
      // la negra: contra un escudo o contra un dado alto
      if ((m.p.escudo || R.defensaDe(q, t) >= 8) && fichas.includes('negra')) { gastar('negra'); R.romper(q, t); m = mejorJugada(t); }
      // la roja: para rematar o en una jugada buena sin escudo
      if (fichas.includes('roja') && !m.p.escudo) { const r = mejorJugada(t, true); if (r.p.dano >= q.vida || r.p.dano >= q.vida * 0.45 || quedan <= 2) { gastar('roja'); m = r; m.roja = true; } }
    }
    // quemar la casilla: contra un escudo (o una defensa que se come casi todo), si quedan jugadas y los dados no sobran, lanzo solo mi peor dado
    const dadosQueQuedan = mano.length + saco.length;
    if (como.planea && quedan > 1 && m.p.dano < q.vida && (m.p.escudo || m.p.dano < m.k.total * 0.45) && dadosQueQuedan < 5 * quedan) {
      const libres = mano.filter(x => !x.candado).sort((a, b) => (R.valorDe(a.cara) || 0) - (R.valorDe(b.cara) || 0));
      // el peor dado que no rompa mi mejor jugada de después: uno suelto que no esté en ella, si lo hay
      const peor = libres.find(x => !m.s.includes(x)) || libres[0];
      const k = cuenta([peor], t, false);
      m = { s: [peor], k, p: R.prever(q, t, k, { objetos: c.objetos }) };
    }
    // lanzo: el trébol relanza mis dados flojos
    const orden = enOrden(m.s, c), flojos = R.aRelanzar(orden.map(x => x.cara), c.objetos.includes('pan'));
    for (const i of flojos) orden[i].cara = caraAlAzar(orden[i].tipo);
    const k = R.cuentaDeJugada(orden.map(x => ({ tipo: x.tipo, cara: x.cara })), con(t, !!m.roja)), res = R.asaltar(q, t, k, { objetos: c.objetos });
    for (const x of m.s) { mano.splice(mano.indexOf(x), 1); usados.push(x); }
    for (const x of mano) x.candado = false;
    oro += res.monedas; descartes += res.descartes; mejor = Math.max(mejor, k.total); tipico = Math.max(tipico, res.dano);
    if (res.vencida) return { gano: true, jugadas: t + 1, sobran: jugadas - t - 1, vida: 0, oro, mejor, brutal: res.brutal };
    llenar();
  }
  return { gano: false, jugadas: t, sobran: 0, vida: q.vida, oro, mejor };
}

// ---------------------------------------------------------------- cómo elige su premio y cómo compra
// Los dados que da a los tres: primero los de 6 caras sin habilidades, después los demás normales más pequeños.
const paraDar = (c, n) => [...c.dados].sort((a, b) => (R.tallaDe(a) < 0 ? 9 : R.tallaDe(a)) + R.habilidadesDe(a.caras).length * 3 - (R.tallaDe(b) < 0 ? 9 : R.tallaDe(b)) - R.habilidadesDe(b.caras).length * 3).slice(0, n).map(d => d.k);
// El dado que mejora: el más grande al que le quepa (así la cara sale más veces en dados que valen la pena… y en pocos lados sale más seguido).
function elegirPremio(c, como) {
  const o = R.ofertasDePremio(c, azar);
  const dar = quien => R.aceptarPremio(c, quien, o[quien], paraDar(c, R.PERSONAJES[quien].pide), quien === 'angel' ? (R.mejorables(c, o.angel, paraDar(c, 1)) || [null])[0] : null);
  const holgura = c.dados.length - (como.sacoMinimo || 13);
  if (como.premio === 'paso') return null;
  if (como.premio === 'azar') { const q = ['angel', 'johnny', 'diablo', null][entero(4)]; return q && R.puedePagar(c, q) ? dar(q) : null; }
  if (como.premio === 'angel') return holgura >= 1 ? dar('angel') : null;
  if (como.premio === 'johnny') return holgura >= 2 ? dar('johnny') : null;
  if (como.premio === 'diablo') return holgura >= 3 ? dar('diablo') : holgura >= 1 ? dar('angel') : null;
  // «mejor»: el diablo mientras quepan objetos y sobren dados; si no, el ángel; si no, Johnny
  if (o.diablo.que === 'objeto' && holgura >= 3) return dar('diablo');
  if (holgura >= 1 && o.angel.que !== 'oro') return dar('angel');
  if (holgura >= 2) return dar('johnny');
  return null;
}
// Lo que vale cada cosa para el que compra pensando (cuanto más alto, antes lo compra).
const GUSTO = {
  'objeto-calculabot': 10, 'objeto-despertador': 8, 'objeto-reloj': 9, 'objeto-trio': 7, 'objeto-par': 7, 'objeto-familia': 6, 'objeto-numero3': 5, 'objeto-sol': 6, 'objeto-luna': 6, 'objeto-galletas': 5,
  'objeto-ensayo': 6, 'objeto-bolso': 7, 'objeto-mochi': 5, 'objeto-guantes': 5, 'objeto-extintor': 4, 'objeto-jarra': 5, 'objeto-gallina': 4, 'objeto-membresia': 4, 'objeto-trebol': 4, 'objeto-libro': 5, 'objeto-pan': 4, 'objeto-rey': 3,
  'cara-estrella': 8, 'cara-comodin': 6, 'cara-calavera': 4, 'cara-trebol': 3, 'cara-escudo': 2, 'dado-picante': 5, 'dado-doble': 5, 'dado-electro': 4, 'dado-espejo': 4, 'dado-ladron': 4, 'dado-dorado': 3, 'dado-neon': 3, 'dado-dulce': 3,
  'ficha-roja': 5, 'ficha-dorada': 5, 'ficha-negra': 3, 'ficha-verde': 3, 'ficha-azul': 2, 'ficha-rosa': 2, descarte: 5,
};
function comprarEnTienda(c, como) {
  if (como.compra === 'nada') return;
  for (let vuelta = 0; vuelta < 3; vuelta++) {
    const ofertas = R.ofertasDeTienda(c, azar).filter(Boolean);
    const gusto = id => GUSTO[id] || (id.startsWith('normal-') && c.dados.length < (como.reponeHasta || 0) ? (id.endsWith('8') ? 6.5 : 5.5) : 0);
    const lista = como.compra === 'azar' ? baraja([...ofertas]) : ofertas.filter(id => gusto(id) && (!como.solo || como.solo(id))).sort((a, b) => gusto(b) - gusto(a));
    for (const id of lista) {
      if (!R.puedeComprar(c, id)) continue;
      if (id.startsWith('objeto-') && como.sinObjetos) continue;
      const o = R.objetivos(c, id);
      let k = null;
      if (o) {                                       // a qué dado: el más grande (una cara de habilidad), el más pequeño (la tijera)
        const dados = o.map(x => c.dados.find(d => d.k === x)).sort((a, b) => R.tallaDe(b) - R.tallaDe(a) || R.habilidadesDe(a.caras).length - R.habilidadesDe(b.caras).length);
        k = (id === 'tijera' ? dados[dados.length - 1] : dados[0]).k;
      }
      R.comprar(c, id, k);
    }
    if (como.compra !== 'pensando' || c.monedas < 4 + R.OTRAS_OFERTAS) break;
    c.monedas -= R.OTRAS_OFERTAS;                    // le sobra oro: cambia las ofertas y mira otra vez
  }
}

// ---------------------------------------------------------------- una partida entera
function partida(como, preparar = null, hasta = R.RONDAS) {
  const c = R.nuevaCorrida(), rondas = [];
  if (preparar) preparar(c);
  for (let r = 1; r <= hasta; r++) {
    c.ronda = r;
    const res = jugarRonda(c, r, como);
    rondas.push({ ...res, dados: c.dados.length, objetos: c.objetos.length, oroAntes: c.monedas });
    c.monedas += res.oro;
    if (!res.gano) return { gano: false, ronda: r, rondas, c };
    c.monedas += R.premioDeRonda(res.sobran, c, r).total;
    if (r < R.RONDAS) { c.ronda = r + 1; elegirPremio(c, como); comprarEnTienda(c, como); }
  }
  return { gano: true, ronda: R.RONDAS, rondas, c };
}

// Las maneras de jugar.
// «prisa»: en cuántas jugadas quiere ganar la ronda (cada jugada que sobra es oro): descarta hasta llevar ese paso.
// «cuenta»: cuenta sus dados antes de descartar. «sacoMinimo»: no da dados a los tres si se queda con menos.
// «combinaHasta»: combina mientras tenga más dados que esos. «reponeHasta»: compra dados normales si tiene menos.
const PENSANDO = { descarta: true, planea: true, cuenta: true, fichas: true, combina: true, combinaHasta: 16, premio: 'mejor', compra: 'pensando', sacoMinimo: 16, reponeHasta: 18, prisa: 2 };
const JUGADORES = {
  'piensa: descarta, planea, compra y combina': PENSANDO,
  'piensa, sin combinar dados': { ...PENSANDO, combina: false },
  'piensa, siempre con el diablo': { ...PENSANDO, premio: 'diablo' },
  'piensa, siempre con el ángel': { ...PENSANDO, premio: 'angel' },
  'piensa, siempre con Johnny': { ...PENSANDO, premio: 'johnny' },
  'piensa, pasa de los tres': { ...PENSANDO, premio: 'paso' },
  'piensa, sin objetos': { ...PENSANDO, sinObjetos: true, premio: 'angel' },
  'compra al azar, juega bien': { ...PENSANDO, compra: 'azar', premio: 'azar' },
  'no compra nada ni elige premio': { ...PENSANDO, compra: 'nada', premio: 'paso', combina: false },
  'casual: su mejor jugada, sin descartar ni planear': { descarta: false, planea: false, fichas: false, combina: false, premio: 'azar', compra: 'azar' },
  'casual que descarta': { descarta: true, planea: false, fichas: true, combina: false, premio: 'azar', compra: 'azar' },
};
const pct = (a, b) => (b ? Math.round(100 * a / b) : 0) + ' %';
const media = a => (a.length ? (a.reduce((s, x) => s + x, 0) / a.length) : 0);

function probar(nombre, como, preparar = null, n = N) {
  const res = Array.from({ length: n }, () => partida(como, preparar));
  const gana = res.filter(x => x.gano).length, llega = media(res.map(x => x.ronda));
  const porRonda = Array.from({ length: R.RONDAS }, (_, i) => { const j = res.filter(x => x.rondas.length > i); return j.length ? Math.round(100 * j.filter(x => x.rondas[i].gano).length / j.length) : null; });
  console.log(`${nombre.padEnd(52)} gana ${pct(gana, n).padStart(5)} · llega a la ${llega.toFixed(1)} · por ronda: ${porRonda.map(x => (x === null ? ' — ' : String(x).padStart(3))).join(' ')}`);
  return res;
}

if (MODO === 'partidas') {
  console.log(`Partidas de ${R.RONDAS} rondas · ${N} por jugador · vida ×${K_VIDA}\n`);
  for (const [nombre, como] of Object.entries(JUGADORES)) { azar = semilla(+args.semilla || 7); probar(nombre, como); }
} else if (MODO === 'rondas') {
  azar = semilla(+args.semilla || 7);
  const res = probar('piensa', PENSANDO);
  console.log('\nronda  vida  juegan  ganan  jugadas  le queda  mejor jugada  dados  objetos  oro al llegar  sin dados');
  for (let i = 0; i < R.RONDAS; i++) {
    const j = res.filter(x => x.rondas.length > i).map(x => x.rondas[i]), g = j.filter(x => x.gano), p = j.filter(x => !x.gano);
    console.log(`${String(i + 1).padStart(4)}  ${String(Math.round(NIVELES[i].vida * K_VIDA)).padStart(5)}  ${String(j.length).padStart(6)}  ${pct(g.length, j.length).padStart(5)}  ${media(g.map(x => x.jugadas)).toFixed(1).padStart(7)}  ${media(p.map(x => x.vida)).toFixed(0).padStart(8)}  ${media(j.map(x => x.mejor)).toFixed(0).padStart(12)}  ${media(j.map(x => x.dados)).toFixed(1).padStart(5)}  ${media(j.map(x => x.objetos)).toFixed(1).padStart(7)}  ${media(j.map(x => x.oroAntes)).toFixed(1).padStart(13)}  ${pct(p.filter(x => x.sinDados).length, j.length).padStart(9)}`);
  }
} else if (MODO === 'primera') {
  for (const [nombre, como] of [['piensa', PENSANDO], ['casual', JUGADORES['casual: su mejor jugada, sin descartar ni planear']], ['casual que descarta', JUGADORES['casual que descarta']]]) {
    azar = semilla(+args.semilla || 7);
    const cuenta = {}; let brutales = 0;
    for (let i = 0; i < N * 4; i++) { const c = R.nuevaCorrida(), r = jugarRonda(c, 1, { ...como, combina: false }); const k = r.gano ? r.jugadas : 'pierde'; cuenta[k] = (cuenta[k] || 0) + 1; if (r.brutal) brutales++; }
    console.log(`${nombre.padEnd(22)} gana con: ${Object.entries(cuenta).map(([k, v]) => `${k} → ${pct(v, N * 4)}`).join(' · ')}`);
  }
} else if (MODO === 'objetos') {
  console.log(`Lo que aporta cada objeto si se tiene desde el principio (el jugador piensa, pero no compra objetos) · ${N} partidas\n`);
  const base = { ...PENSANDO, sinObjetos: true, premio: 'angel' };
  azar = semilla(7); probar('sin objetos', base);
  for (const o of Object.keys(R.OBJETOS)) { azar = semilla(7); probar(`${R.OBJETOS[o].nombre} (${R.OBJETOS[o].precio})`, base, c => { c.objetos.push(o); if (o === 'rey') R.sumarDado(c, 'picas20'); }); }
} else if (MODO === 'calibrar') {
  // Busca, ronda por ronda, la vida con la que el jugador que piensa gana esa ronda tantas veces como se quiere
  // (entre los que llegan a ella). objetivo=99,97,88,…  (en %). Las partidas que llegan a cada ronda se guardan, y
  // para probar una vida solo se juega esa ronda.
  const objetivo = (args.objetivo || '99,97,88,95,90,80,92,85,70').split(',').map(Number), como = PENSANDO;
  console.log(`Vida de cada ronda para que el jugador que piensa la gane ${objetivo.join(', ')} % de las veces · ${N} partidas\n`);
  let vivos = Array.from({ length: N }, () => R.nuevaCorrida());
  for (let r = 1; r <= R.RONDAS && vivos.length; r++) {
    for (const c of vivos) c.ronda = r;
    const jugar = (vida, copia) => { NIVELES[r - 1].vida = vida; azar = semilla((+args.semilla || 7) + r * 101); return vivos.map(c => { const x = copia ? structuredClone(c) : c; return { c: x, res: jugarRonda(x, r, como) }; }); };
    let bajo = 10, alto = 4000;
    for (let i = 0; i < 12; i++) { const medio = Math.round((bajo + alto) / 2), m = jugar(medio, true); if (m.filter(x => x.res.gano).length / vivos.length * 100 >= objetivo[r - 1]) bajo = medio; else alto = medio; }
    const m = jugar(bajo, false), ganan = m.filter(x => x.res.gano);
    console.log(`ronda ${r}: vida ${String(bajo).padStart(4)} · llegan ${String(vivos.length).padStart(4)} · ganan ${pct(ganan.length, vivos.length).padStart(5)} · con ${media(ganan.map(x => x.res.jugadas)).toFixed(1)} jugadas · mejor jugada ${media(m.map(x => x.res.mejor)).toFixed(0).padStart(3)} · dados ${media(m.map(x => x.c.dados.length)).toFixed(1)} · objetos ${media(m.map(x => x.c.objetos.length)).toFixed(1)} · sin dados ${pct(m.filter(x => x.res.sinDados).length, vivos.length)}`);
    vivos = ganan.map(({ c, res }) => { c.monedas += res.oro + R.premioDeRonda(res.sobran, c, r).total; if (r < R.RONDAS) { c.ronda = r + 1; elegirPremio(c, como); comprarEnTienda(c, como); } return c; });
  }
  console.log('\nvidas:', NIVELES.map(n => n.vida).join(', '), '· ganan la partida', pct(vivos.length, N));
} else console.log('modo desconocido:', MODO);
