// EL LABORATORIO DEL DUELO: juega solo miles de partidas con las reglas de verdad (web/js/reglas.js y rival.js), sin
// pantalla, para afinar los números: la vida de la rival en cada ronda, su cuadro, los precios y lo que vale cada objeto.
// No es el juego: es una calculadora que prueba «jugadores» con distintas maneras de jugar y de comprar.
//
//   node herramientas/laboratorio-del-duelo.mjs [modo] [clave=valor…]
//     partidas (por defecto)   varias maneras de jugar: cuántas partidas ganan y hasta qué ronda llegan
//     rondas                   ronda por ronda: cuántas veces se gana, con cuántas jugadas y cuánta vida le sobra
//     primera                  la primera ronda: con cuántas jugadas se gana (la idea de Edgar: con 1 o 2, bien planeado)
//     objetos                  lo que aporta cada objeto: partidas ganadas con él desde el principio
//     dados                    lo que aporta cada dado especial y cada habilidad: partidas ganadas con 4 desde el principio
//     calibrar                 busca la vida de cada ronda para que el jugador que piensa la gane tantas veces como se pide
//   claves: n=300 (partidas por prueba) · semilla=7 · vida=1.1 (multiplica la vida de todos los niveles, para probar)
//           vidas=100,140,…  (prueba otras vidas sin tocar rival.js) · objetivo=99,96,…  (para «calibrar», en %)
//           desde=9 (para «calibrar»: solo busca la vida de esa ronda en adelante; las anteriores se quedan como están)
import * as R from '../web/js/reglas.js';
import { NIVELES, cuadroDe } from '../web/js/rival.js';

const args = Object.fromEntries(process.argv.slice(2).filter(a => a.includes('=')).map(a => a.split('=')));
const MODO = process.argv.slice(2).find(a => !a.includes('=')) || 'partidas';
const N = +args.n || 300, K_VIDA = +args.vida || 1;
if (args.vidas) args.vidas.split(',').forEach((v, i) => { if (NIVELES[i] && +v) NIVELES[i].vida = +v; });

// Un azar que se puede repetir (la misma semilla da las mismas partidas).
function semilla(s) { let a = s >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
let azar = semilla(+args.semilla || 7);
const entero = n => Math.min(n - 1, Math.floor(azar() * n));
const baraja = a => { for (let i = a.length - 1; i > 0; i--) { const j = entero(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Cada dado del jugador con sus propias caras: se apunta en las reglas con un nombre propio.
let serie = 0;
const tipoDe = d => { const id = 'L' + (serie++ % 4000); R.definir(id, d.base, d.caras); return id; };
const caraAlAzar = tipo => { const c = R.DADOS[tipo].caras; return c[entero(c.length)]; };
const vacia = x => x.cara === R.VACIO;

// ---------------------------------------------------------------- cómo juega una ronda
// Todas las jugadas posibles con unos dados (de 1 a 5), con lo que valen.
function subconjuntos(lista, max) {
  const res = [];
  const sigue = (desde, llevo) => { if (llevo.length) res.push([...llevo]); if (llevo.length === max) return; for (let i = desde; i < lista.length; i++) { llevo.push(lista[i]); sigue(i + 1, llevo); llevo.pop(); } };
  sigue(0, []);
  return res;
}
// El mejor orden para lanzar unos dados (con el Calculabot, el primero vale el triple: va el más alto).
const enOrden = (dados, c) => (c.objetos.includes('calculabot') ? [...dados].sort((a, b) => (R.valorDe(b.cara) || 0) - (R.valorDe(a.cara) || 0)) : dados);

// Una ronda entera. «como»: la manera de jugar. Devuelve { gano, jugadas: las que usó, sobran, vida: la que le quedó
// a la rival, oro: el que ganó jugando, mejor: su jugada más fuerte, giros: las vueltas que dio, sinDados }.
function jugarRonda(c, ronda, como) {
  const q = cuadroDe(ronda, azar, { extintor: c.objetos.includes('extintor') });
  q.vida = q.vidaMax = Math.round(q.vida * K_VIDA);
  const todos = c.dados.map(d => ({ d, tipo: tipoDe(d), cara: null, candado: false }));
  let saco = baraja([...todos]), usados = [], mano = [], jugadas = R.jugadasDe(c), vueltas = R.vueltasDe(c), oro = 0, mejor = 0, mochi = c.objetos.includes('mochi'), tipico = 0, giros = 0;
  const tope = R.manoDe(c), fichas = c.fichas, pan = c.objetos.includes('pan'), fuerzas = [];
  if (c.objetos.includes('libro') && fichas.length < R.MAX_FICHAS) fichas.push(Object.keys(R.FICHAS)[entero(6)]);
  const llenar = () => { while (mano.length < tope && saco.length) { const x = saco.shift(); x.cara = caraAlAzar(x.tipo); x.candado = false; mano.push(x); } };
  const gastar = f => { const i = fichas.indexOf(f); if (i < 0) return false; fichas.splice(i, 1); return true; };
  const con = (t, roja = false) => ({ objetos: c.objetos, copia: R.masAltoDeCuadro(q, t), primera: t === 0, roja });
  const cuenta = (dados, t, roja) => R.cuentaDeJugada(enOrden(dados, c).map(x => ({ tipo: x.tipo, cara: x.cara })), con(t, roja));
  // la mejor jugada de la mano contra la casilla t: la que más daño hace (y, si empatan, la que gasta menos dados).
  // Las caras vacías no entran (no valen nada), salvo con el Dado de pan.
  const mejorJugada = (t, roja = false) => {
    const libres = mano.filter(x => !x.candado), sirven = libres.filter(x => pan || !vacia(x));
    let m = null;
    for (const s of subconjuntos(sirven.length ? sirven : libres.slice(0, 1), R.MAX_TIRO)) {
      const k = cuenta(s, t, roja), p = R.prever(q, t, k, { objetos: c.objetos }), v = Math.min(p.dano, q.vida) * 1000 + p.monedas * 4 - s.length;
      if (!m || v > m.v) m = { s, k, p, v };
    }
    return m;
  };
  // la ficha rosa y la Señorita mochi: el dado de mi mano que más mejora mi jugada si muestra su cara más alta
  const conLaAlta = t => {
    let res = null;
    for (const x of mano) {
      const alta = R.caraAlta(R.DADOS[x.tipo].caras);
      if (x.candado || alta === null || x.cara === alta) continue;
      const antes = x.cara; x.cara = alta;
      const m = mejorJugada(t); x.cara = antes;
      if (!res || m.v > res.m.v) res = { x, alta, m };
    }
    return res;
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
      if (!saco.length && usados.length >= 5 && fichas.includes('verde')) { gastar('verde'); saco = baraja(usados); usados = []; llenar(); }
    }
    if (!mano.length) { if (como.fichas && usados.length && gastar('verde')) { saco = baraja(usados); usados = []; llenar(); } else return { gano: false, jugadas: t, sobran: 0, vida: q.vida, oro, mejor, giros, fuerzas, sinDados: true }; }
    const quedan = jugadas - t;                       // jugadas que me quedan, contando esta
    let m = mejorJugada(t);
    // DAR LA VUELTA: los dados elegidos se lanzan otra vez en la mano.
    //   'vacias'   solo las caras vacías, y solo si hay dos o más
    //   'piensa'   las caras vacías; y si la jugada no lleva el paso que hace falta, también las cartas que no entran en ella
    if (como.vuelta) {
      for (let v = 0; v < 2 && m.p.dano < q.vida; v++) {
        if (vueltas === 0 && como.fichas && gastar('azul')) vueltas++;
        if (vueltas === 0) break;
        const fuera = mano.filter(x => !m.s.includes(x) && !x.candado && !(como.guardaEscudo && x.cara === 'escudo'));
        const paso = q.vida / Math.min(quedan, como.prisa || quedan), floja = m.p.dano < paso * (como.exige || 1) && !(m.p.escudo && quedan > 1);
        // (las caras vacías se voltean siempre, aunque con el Dado de pan entren en la jugada)
        let van = mano.filter(x => vacia(x) && !x.candado);
        if (como.vuelta === 'piensa' && floja) van = [...van, ...fuera.filter(x => R.esNumero(x.cara) || x.cara === 'trebol' || x.cara === 'escudo')];
        // una vuelta para un solo dado, solo si sobran vueltas
        if (!van.length || (van.length < 2 && (como.vuelta !== 'piensa' || vueltas < quedan))) break;
        vueltas--; giros++;
        for (const x of van) x.cara = caraAlAzar(x.tipo);
        m = mejorJugada(t);
      }
    }
    // la Señorita mochi o una ficha rosa: un dado de mi mano muestra su cara más alta
    if ((mochi || (como.fichas && fichas.includes('rosa'))) && m.p.dano < q.vida) {
      const r = conLaAlta(t);
      if (r) {
        const gana = Math.min(r.m.p.dano, q.vida) - Math.min(m.p.dano, q.vida), remata = r.m.p.dano >= q.vida;
        if (mochi && (remata || gana >= 8 || (quedan <= 2 && gana > 0))) { mochi = false; r.x.cara = r.alta; m = mejorJugada(t); }
        else if (como.fichas && fichas.includes('rosa') && (remata || gana >= 18 || (quedan <= 1 && gana > 0))) { gastar('rosa'); r.x.cara = r.alta; m = mejorJugada(t); }
      }
    }
    if (como.fichas) {
      // la negra: contra un escudo o contra un dado alto
      if ((m.p.escudo || R.defensaDe(q, t) >= 14) && fichas.includes('negra')) { gastar('negra'); R.romper(q, t); m = mejorJugada(t); }
      // la roja: para rematar o en una jugada buena sin escudo
      if (fichas.includes('roja') && !m.p.escudo) { const r = mejorJugada(t, true); if (r.p.dano >= q.vida || r.p.dano >= q.vida * 0.45 || quedan <= 2) { gastar('roja'); m = r; m.roja = true; } }
    }
    // la ficha dorada (una jugada más): se guarda para cuando hace falta, en mi última jugada, si no alcanza para rematar
    if (como.fichas && quedan === 1 && m.p.dano < q.vida && gastar('dorada')) jugadas++;
    // las cartas que me quedan para las jugadas que faltan (las del saco, a ojo: 13 de cada 20 caras son cartas)
    const cartasQueQuedan = mano.filter(x => !vacia(x)).length + saco.length * 0.65, vacias = mano.filter(x => vacia(x) && !x.candado && !m.s.includes(x));
    // quemar la casilla: contra un escudo (o una defensa que se come casi todo), si quedan jugadas y las cartas no
    // sobran, lanzo mis caras vacías (o, si no tengo, solo mi peor dado)
    if (como.planea && quedan > 1 && m.p.dano < q.vida && (m.p.escudo || m.p.dano < m.k.total * 0.45) && cartasQueQuedan < 5 * quedan) {
      const libres = mano.filter(x => !x.candado).sort((a, b) => (R.valorDe(a.cara) || 0) - (R.valorDe(b.cara) || 0));
      const van = vacias.length ? vacias.slice(0, R.MAX_TIRO) : [libres.find(x => !m.s.includes(x)) || libres[0]];
      const k = cuenta(van, t, false);
      m = { s: van, k, p: R.prever(q, t, k, { objetos: c.objetos }) };
    } else if (como.planea && vacias.length && m.s.length < R.MAX_TIRO && !pan) {
      // limpiar la mano: si en la jugada va un trébol (relanza las caras vacías) o ya no me quedan vueltas y en el saco
      // quedan dados, lanzo también mis caras vacías: no valen nada, pero dejan su sitio a dados nuevos
      const trebol = m.s.some(x => x.cara === 'trebol');
      if (trebol || (vueltas === 0 && saco.length >= vacias.length)) m.s = [...m.s, ...vacias.slice(0, R.MAX_TIRO - m.s.length)];
    }
    // lanzo: el trébol relanza mis caras vacías
    const orden = enOrden(m.s, c), otraVez = R.aRelanzar(orden.map(x => x.cara));
    for (const i of otraVez) orden[i].cara = caraAlAzar(orden[i].tipo);
    const k = R.cuentaDeJugada(orden.map(x => ({ tipo: x.tipo, cara: x.cara })), con(t, !!m.roja)), res = R.asaltar(q, t, k, { objetos: c.objetos });
    for (const x of m.s) { mano.splice(mano.indexOf(x), 1); usados.push(x); }
    for (const x of mano) x.candado = false;
    oro += res.monedas; vueltas += res.vueltas; mejor = Math.max(mejor, k.total); tipico = Math.max(tipico, res.dano); fuerzas.push(k.total);
    if (res.vencida) return { gano: true, jugadas: t + 1, sobran: jugadas - t - 1, vida: 0, oro, mejor, giros, fuerzas, brutal: res.brutal };
    llenar();
  }
  return { gano: false, jugadas: t, sobran: 0, vida: q.vida, oro, mejor, giros, fuerzas };
}

// ---------------------------------------------------------------- cómo elige su premio y cómo compra
// Cuántos dados tiene de cada palo.
const porPalo = c => { const n = {}; for (const d of c.dados) { const p = R.DADOS[d.base].palo; if (p) n[p] = (n[p] || 0) + 1; } return n; };
// Los dados que da a los tres: primero los normales sin habilidades del palo del que tiene menos; los especiales, al final.
function paraDar(c, n) {
  const palos = porPalo(c), peso = d => (R.DADOS[d.base].carta ? palos[R.DADOS[d.base].palo] : 99) + R.habilidadesDe(d.caras).length * 30;
  return [...c.dados].sort((a, b) => peso(a) - peso(b)).slice(0, n).map(d => d.k);
}
// El dado al que le pone una habilidad: uno del palo del que más tiene, y de esos el que menos habilidades lleve.
function paraMejorar(c, sirven) {
  const palos = porPalo(c), peso = d => (R.DADOS[d.base].carta ? -palos[R.DADOS[d.base].palo] : -3) + R.habilidadesDe(d.caras).length * 10;
  return sirven.map(k => c.dados.find(d => d.k === k)).sort((a, b) => peso(a) - peso(b))[0];
}
function elegirPremio(c, como) {
  const o = R.ofertasDePremio(c, azar);
  const dar = quien => {
    const pago = paraDar(c, R.PERSONAJES[quien].pide), sirven = quien === 'angel' ? R.mejorables(c, o.angel, pago) : null;
    return R.aceptarPremio(c, quien, o[quien], pago, sirven && sirven.length ? paraMejorar(c, sirven).k : null);
  };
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
  'objeto-calculabot': 10, 'objeto-despertador': 8, 'objeto-reloj': 9, 'objeto-trio': 6, 'objeto-par': 7, 'objeto-familia': 8, 'objeto-numero3': 5, 'objeto-sol': 6, 'objeto-luna': 6, 'objeto-galletas': 5,
  'objeto-ensayo': 7, 'objeto-bolso': 7, 'objeto-mochi': 6, 'objeto-guantes': 5, 'objeto-extintor': 4, 'objeto-jarra': 5, 'objeto-gallina': 4, 'objeto-membresia': 4, 'objeto-trebol': 4, 'objeto-libro': 5, 'objeto-pan': 4, 'objeto-rey': 4,
  'cara-estrella': 8, 'cara-comodin': 6, 'cara-calavera': 4, 'cara-trebol': 3, 'cara-escudo': 2, 'dado-picante': 6, 'dado-doble': 5, 'dado-electro': 4, 'dado-espejo': 5, 'dado-ladron': 4, 'dado-dorado': 3, 'dado-neon': 3, 'dado-dulce': 3,
  'ficha-roja': 5, 'ficha-dorada': 5, 'ficha-negra': 3, 'ficha-verde': 3, 'ficha-azul': 2, 'ficha-rosa': 3, vuelta: 6,
};
function comprarEnTienda(c, como) {
  if (como.compra === 'nada') return;
  for (let vez = 0; vez < 3; vez++) {
    const ofertas = R.ofertasDeTienda(c, azar).filter(Boolean);
    const gusto = id => (como.gusto && como.gusto[id] !== undefined ? como.gusto[id] : GUSTO[id]) || (id.startsWith('normal-') && c.dados.length < (como.reponeHasta || 0) ? 5.5 : 0);
    const lista = como.compra === 'azar' ? baraja([...ofertas]) : ofertas.filter(id => gusto(id) && (!como.solo || como.solo(id))).sort((a, b) => gusto(b) - gusto(a));
    for (const id of lista) {
      if (!R.puedeComprar(c, id)) continue;
      if (id.startsWith('objeto-') && como.sinObjetos) continue;
      const o = R.objetivos(c, id);
      let k = null;
      if (o) k = id === 'tijera' ? paraDar(c, 1)[0] : id.startsWith('cara-') ? paraMejorar(c, o).k : o[entero(o.length)];      // a qué dado: la tijera, al que daría; una habilidad, al que conviene; lo demás, a uno cualquiera
      if (o && !o.includes(k)) continue;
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
    rondas.push({ ...res, dados: c.dados.length, objetos: c.objetos.length, oroAntes: c.monedas, habilidades: c.dados.reduce((n, d) => n + R.habilidadesDe(d.caras).length, 0) });
    c.monedas += res.oro;
    if (!res.gano) return { gano: false, ronda: r, rondas, c };
    c.monedas += R.premioDeRonda(res.sobran, c, r).total;
    if (r < R.RONDAS) { c.ronda = r + 1; elegirPremio(c, como); comprarEnTienda(c, como); }
  }
  return { gano: true, ronda: R.RONDAS, rondas, c };
}

// Las maneras de jugar.
// «vuelta»: cómo da la vuelta a sus dados ('piensa', 'vacias' o nada). «prisa»: en cuántas jugadas quiere ganar la
// ronda (cada jugada que sobra es oro): da la vuelta hasta llevar ese paso. «planea»: quema las casillas con escudo y
// limpia su mano de caras vacías. «sacoMinimo»: no da dados a los tres si se queda con menos. «reponeHasta»: compra
// dados normales si tiene menos.
const PENSANDO = { vuelta: 'piensa', planea: true, fichas: true, premio: 'mejor', compra: 'pensando', sacoMinimo: 16, reponeHasta: 18, prisa: 2 };
const CASUAL = { vuelta: null, planea: false, fichas: false, premio: 'azar', compra: 'azar' };
const JUGADORES = {
  'piensa: da la vuelta, planea y compra': PENSANDO,
  'piensa, pero solo da la vuelta a las caras vacías': { ...PENSANDO, vuelta: 'vacias' },
  'piensa, pero nunca da la vuelta': { ...PENSANDO, vuelta: null },
  'piensa, siempre con el diablo': { ...PENSANDO, premio: 'diablo' },
  'piensa, siempre con el ángel': { ...PENSANDO, premio: 'angel' },
  'piensa, siempre con Johnny': { ...PENSANDO, premio: 'johnny' },
  'piensa, pasa de los tres': { ...PENSANDO, premio: 'paso' },
  'piensa, sin objetos': { ...PENSANDO, sinObjetos: true, premio: 'angel' },
  'compra al azar, juega bien': { ...PENSANDO, compra: 'azar', premio: 'azar' },
  'no compra nada ni elige premio': { ...PENSANDO, compra: 'nada', premio: 'paso' },
  'casual: su mejor jugada, sin dar la vuelta ni planear': CASUAL,
  'casual que da la vuelta a las caras vacías': { ...CASUAL, vuelta: 'vacias', fichas: true },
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
  console.log('\nronda  vida  juegan  ganan  jugadas  le queda  mejor jugada  una jugada  vueltas  dados  habilidades  objetos  oro al llegar  sin dados');
  for (let i = 0; i < R.RONDAS; i++) {
    const j = res.filter(x => x.rondas.length > i).map(x => x.rondas[i]), g = j.filter(x => x.gano), p = j.filter(x => !x.gano);
    console.log(`${String(i + 1).padStart(4)}  ${String(Math.round(NIVELES[i].vida * K_VIDA)).padStart(5)}  ${String(j.length).padStart(6)}  ${pct(g.length, j.length).padStart(5)}  ${media(g.map(x => x.jugadas)).toFixed(1).padStart(7)}  ${media(p.map(x => x.vida)).toFixed(0).padStart(8)}  ${media(j.map(x => x.mejor)).toFixed(0).padStart(12)}  ${media(j.flatMap(x => x.fuerzas)).toFixed(0).padStart(10)}  ${media(j.map(x => x.giros)).toFixed(1).padStart(7)}  ${media(j.map(x => x.dados)).toFixed(1).padStart(5)}  ${media(j.map(x => x.habilidades)).toFixed(1).padStart(11)}  ${media(j.map(x => x.objetos)).toFixed(1).padStart(7)}  ${media(j.map(x => x.oroAntes)).toFixed(1).padStart(13)}  ${pct(p.filter(x => x.sinDados).length, j.length).padStart(9)}`);
  }
} else if (MODO === 'primera') {
  for (const [nombre, como] of [['piensa', PENSANDO], ['casual', CASUAL], ['casual que da la vuelta', JUGADORES['casual que da la vuelta a las caras vacías']]]) {
    azar = semilla(+args.semilla || 7);
    const cuenta = {}, fuerzas = []; let brutales = 0;
    for (let i = 0; i < N * 4; i++) { const c = R.nuevaCorrida(), r = jugarRonda(c, 1, como); const k = r.gano ? r.jugadas : 'pierde'; cuenta[k] = (cuenta[k] || 0) + 1; if (r.brutal) brutales++; fuerzas.push(...r.fuerzas); }
    fuerzas.sort((a, b) => a - b);
    console.log(`${nombre.padEnd(24)} gana con: ${Object.entries(cuenta).map(([k, v]) => `${k} → ${pct(v, N * 4)}`).join(' · ')} · una jugada vale ${media(fuerzas).toFixed(0)} (la mitad, entre ${fuerzas[Math.floor(fuerzas.length / 4)]} y ${fuerzas[Math.floor(fuerzas.length * 3 / 4)]}; la mejor, ${fuerzas[fuerzas.length - 1]}) · golpes brutales ${pct(brutales, N * 4)}`);
  }
} else if (MODO === 'objetos') {
  console.log(`Lo que aporta cada objeto si se tiene desde el principio (el jugador piensa, pero no compra objetos) · ${N} partidas\n`);
  const base = { ...PENSANDO, sinObjetos: true, premio: 'angel' };
  azar = semilla(7); probar('sin objetos', base);
  for (const o of Object.keys(R.OBJETOS)) { azar = semilla(7); probar(`${R.OBJETOS[o].nombre} (${R.OBJETOS[o].precio})`, base, c => { c.objetos.push(o); }); }
} else if (MODO === 'dados') {
  console.log(`Lo que aportan 4 dados especiales iguales, o una habilidad en 4 dados, desde el principio (el jugador piensa, pero no compra nada) · ${N} partidas\n`);
  const base = { ...PENSANDO, compra: 'nada', premio: 'paso' };
  azar = semilla(7); probar('nada', base);
  for (const d of R.DADOS_CON_PODER) { azar = semilla(7); probar(`4 × ${R.DADOS[d].nombre} (${R.TIENDA['dado-' + d].precio} cada uno)`, base, c => { for (let i = 0; i < 4; i++) R.sumarDado(c, d); }); }
  azar = semilla(7); probar('4 dados normales más', base, c => { for (const p of Object.keys(R.PALOS)) R.sumarDado(c, p + 20); });
  for (const h of Object.keys(R.HABILIDADES_DE_CARA)) { azar = semilla(7); probar(`${R.HABILIDADES_DE_CARA[h].nombre} en 4 dados (${R.TIENDA['cara-' + h].precio} cada una)`, base, c => { for (let i = 0; i < 4; i++) c.dados[i * 5].caras = R.ponerCara(c.dados[i * 5].caras, h); }); }
  for (const f of Object.keys(R.FICHAS)) { azar = semilla(7); probar(`3 × ${R.FICHAS[f].nombre} (${R.FICHAS[f].precio} cada una)`, base, c => { c.fichas.push(f, f, f); }); }
  azar = semilla(7); probar('+1 vuelta en cada ronda', base, c => { c.vueltas++; });
  azar = semilla(7); probar('+2 vueltas en cada ronda', base, c => { c.vueltas += 2; });
  azar = semilla(7); probar('sin 4 dados (16 en el saco)', base, c => { c.dados = c.dados.filter((d, i) => i % 5 !== 4); });
} else if (MODO === 'calibrar') {
  // Busca, ronda por ronda, la vida con la que el jugador que piensa gana esa ronda tantas veces como se quiere
  // (entre los que llegan a ella). objetivo=99,97,88,…  (en %). Las partidas que llegan a cada ronda se guardan, y
  // para probar una vida solo se juega esa ronda.
  const objetivo = (args.objetivo || '99,95,82,93,86,72,88,80,58').split(',').map(Number), como = PENSANDO, desde = +args.desde || 1;
  console.log(`Vida de cada ronda para que el jugador que piensa la gane ${objetivo.join(', ')} % de las veces · ${N} partidas\n`);
  let vivos = Array.from({ length: N }, () => R.nuevaCorrida());
  for (let r = 1; r <= R.RONDAS && vivos.length; r++) {
    for (const c of vivos) c.ronda = r;
    const jugar = (vida, copia) => { NIVELES[r - 1].vida = vida; azar = semilla((+args.semilla || 7) + r * 101); return vivos.map(c => { const x = copia ? structuredClone(c) : c; return { c: x, res: jugarRonda(x, r, como) }; }); };
    let bajo = 10, alto = 6000;
    if (r < desde) bajo = NIVELES[r - 1].vida;      // (las rondas anteriores a «desde» se quedan con la vida que ya tienen)
    else for (let i = 0; i < 13; i++) { const medio = Math.round((bajo + alto) / 2), m = jugar(medio, true); if (m.filter(x => x.res.gano).length / vivos.length * 100 >= objetivo[r - 1]) bajo = medio; else alto = medio; }
    const m = jugar(bajo, false), ganan = m.filter(x => x.res.gano);
    console.log(`ronda ${r}: vida ${String(bajo).padStart(4)} · llegan ${String(vivos.length).padStart(4)} · ganan ${pct(ganan.length, vivos.length).padStart(5)} · con ${media(ganan.map(x => x.res.jugadas)).toFixed(1)} jugadas · una jugada ${media(m.flatMap(x => x.res.fuerzas)).toFixed(0).padStart(3)} · la mejor ${media(m.map(x => x.res.mejor)).toFixed(0).padStart(3)} · dados ${media(m.map(x => x.c.dados.length)).toFixed(1)} · objetos ${media(m.map(x => x.c.objetos.length)).toFixed(1)} · sin dados ${pct(m.filter(x => x.res.sinDados).length, vivos.length)}`);
    vivos = ganan.map(({ c, res }) => { c.monedas += res.oro + R.premioDeRonda(res.sobran, c, r).total; if (r < R.RONDAS) { c.ronda = r + 1; elegirPremio(c, como); comprarEnTienda(c, como); } return c; });
  }
  console.log('\nvidas:', NIVELES.map(n => n.vida).join(', '), '· ganan la partida', pct(vivos.length, N));
} else console.log('modo desconocido:', MODO);
