// EL LABORATORIO DEL RETO: robots que juegan miles de partidas con las reglas de verdad (web/js/reglas.js y los niveles
// de web/js/rival.js), sin dibujar nada, para afinar los números: cuánto pone la rival en cada ronda, cuánto cuesta
// cada cosa y qué tan difícil queda la partida.
//
// El reto: al empezar la ronda la rival pone en la mesa sus dados (su «tablero»); el jugador tiene unas jugadas, de
// hasta 5 dados, para igualar o superar esa puntuación. Después de cada jugada que no la alcanza, la rival suelta un
// dado más. Si la alcanza, cobra y pasa por la tienda; si no, se acaba la partida.
//
// uso: node laboratorio-del-reto.mjs <modo> [clave=valor …]
//   corrida     partidas enteras de 10 rondas: cuántas se ganan, hasta dónde se llega y cuántas jugadas sobran.
//   puntos      cuántos puntos hace el jugador en cada ronda si juega todas sus jugadas (sin rival), con cada manera de
//               comprar. Sirve para decidir cuánto debe poner la rival en cada nivel.
//   tableros    lo que pone la rival en cada nivel (sus dados, sus combos y lo que suma su dado extra).
//   articulos   cuánto ayuda cada cosa de la tienda (puntos de más por ronda, y rondas ganadas) en un nivel: nivel=5
//   combos      cada cuánto sale cada combo en una jugada de 5 dados (con la baraja del principio).
//   claves: partidas=400 · jugador=cabeza|automatico · politica=<parte del nombre> · semilla=1 · escala=1.1 (sube lo
//           que pone la rival en las rondas 2 a 10) · extra=2 (cuántos dados suelta por jugada)
import { MAX_TIRO, RONDAS, TIENDA, OBJETOS, GALLETAS, SEGUNDA, RESPUESTA, HUECO, OTRAS_OFERTAS, MIN_SACO, JUGADAS, aRelanzar, cartas, esFloja, esNumero, valorDe, poderes, nuevaCorrida, comprar, puedeComprar, precioDe,
  objetivos, ofertasDeTienda, premioDeRonda, jugadasDe, cuentaDeJugada, totalDeTablero, masAltoDeTablero, cuentaDeGrupo, atacar, cambiar, sePuedeCambiar, soltarEnMesa } from '../web/js/reglas.js';
import { NIVELES, tableroDe, objetosDeNivel, respuestaDe } from '../web/js/rival.js';

const args = Object.fromEntries(process.argv.slice(3).map(a => a.split('=')).map(([k, v]) => [k, v === undefined ? true : v]));
const modo = process.argv[2] || 'corrida', N = +args.partidas || 400, ESCALA = +args.escala || 1;
// un azar que se puede repetir (mismo número de semilla, mismas partidas)
function azarDe(semilla) { let a = semilla >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const mezclar = (l, r) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
const media = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const pct = (a, p) => { const o = [...a].sort((x, y) => x - y); return o.length ? o[Math.min(o.length - 1, Math.floor(p * o.length))] : 0; };
const nivelDe = n => { const x = NIVELES[n - 1]; return n > 1 && ESCALA !== 1 ? { ...x, objetivo: x.objetivo.map(v => Math.round(v * ESCALA)) } : x; };

// ---------------------------------------------------------------- una ronda del jugador
// Los grupos que puede lanzar: toda la mano (hasta 5 dados) o la mano menos uno o dos dados.
function grupos(mano) {
  const g = [], n = mano.length;
  for (let m = 1; m < (1 << n); m++) {
    const x = mano.filter((_, i) => m & (1 << i));
    if (x.length <= MAX_TIRO && x.length >= Math.min(MAX_TIRO, n) - 2) g.push(x);
  }
  return g;
}
// En qué orden se lanzan: el dado que más vale, primero (es el que triplica el Calculabot).
function enOrden(g, con) {
  const k = cartas(g.map(x => x.d.base), g.map(x => x.cara), g.map(x => x.menos), con.copia || 0, Object.fromEntries((con.objetos || []).map(o => [o, true])));
  return g.map((x, i) => [x, typeof k.valores[i] === 'number' ? k.valores[i] : -1]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
}
const dadosDe = g => g.map(x => ({ tipo: x.d.base, cara: x.cara, menos: x.menos }));
// Lo que vale lanzar un grupo, para quien juega con cabeza: lo que suma y, además, lo que hacen sus poderes.
function valorar(g, mano, t, e, con, suyos) {
  const c = cuentaDeJugada(dadosDe(g), con), caras = g.map(x => x.cara);
  let v = c.total + c.monedas * 1.5;
  if (caras.includes('trebol')) for (const x of caras) if (x !== 'nada' && esFloja(x, con.objetos.includes('pan'))) v += (6 - (valorDe(x) || 0)) * c.veces;      // lo que saldrá al relanzar, más o menos
  if (c.calaveras) v += c.calaveras * masAltoDeTablero(t) * 0.9;
  if (c.poderes.includes('ladron')) v += 7;
  if (c.poderes.includes('fuego')) v += Math.max(0, ...t.grupos.map(x => { const cg = cuentaDeGrupo(x, t); return cg.bono * (cg.doble ? 2 : 1); }));
  if (c.poderes.includes('dulce')) v += 2;
  if (c.escudos && e.turnos > 1) v += 7.5 * (suyos.control ? 2 : 1);        // la rival no responde
  // guardar una estrella para una mano mejor: vale la pena si lo que suma ahora el resto es poco y quedan jugadas
  const guardadas = mano.filter(x => x.cara === 'estrella' && !g.includes(x)).length;
  if (guardadas && e.turnos > 1) v += 22;
  return v - 0.01 * g.length;
}
// Una ronda entera. c: lo que lleva el jugador. n: la ronda (el nivel de la rival), o 0: sin rival, solo cuenta puntos.
function ronda(c, n, r, o = {}) {
  const nivel = n ? nivelDe(n) : null, traen = nivel ? objetosDeNivel(nivel, r) : [], suyos = Object.fromEntries(traen.map(x => [x, true]));
  const t = nivel ? tableroDe(nivel, r, traen) : { grupos: [] }, objetivo0 = totalDeTablero(t), mios = Object.fromEntries(c.objetos.map(x => [x, true]));
  let saco = mezclar(c.dados.map(d => ({ d })), r), mano = [], usados = [];
  const cara = d => d.caras[Math.floor(r() * d.caras.length)];
  const llenar = () => { saco = mezclar([...saco, ...usados.filter(x => !x.prestado)], r); usados = []; while (mano.length < c.mano && saco.length) { const x = saco.shift(); x.cara = cara(x.d); x.menos = 0; mano.push(x); } };
  const e = { total: mios.galletas ? GALLETAS : 0, turnos: jugadasDe(c), giros: c.giros, descartes: c.descartes, jugadas: 0, monedas: 0, mochi: !!mios.mochi, extintor: !!mios.extintor, baja: 0, sube: 0 };
  const cabeza = o.jugador !== 'automatico', porJugada = +args.extra || RESPUESTA;
  let gano = false;
  llenar();
  while (e.turnos > 0 && !gano) {
    for (const x of mano) x.menos = 0;
    if (suyos.mando) { const nu = mano.filter(x => esNumero(x.cara)), entre = nu.length ? nu : mano; if (entre.length) entre[Math.floor(r() * entre.length)].menos = 1; }
    const con = { objetos: c.objetos, copia: masAltoDeTablero(t), primera: e.jugadas === 0 };
    if (cabeza) {
      // la Señorita mochi, una vez por ronda: da su peor dado y se lleva los dos mejores de la rival que pueda
      if (e.mochi && nivel) {
        const suyosEnPie = t.grupos.flatMap((g, i) => g.dados.map((d, k) => ({ d, c: [i, k] }))).filter(x => typeof x.d.vale === 'number' && sePuedeCambiar(t, x.c)).sort((a, b) => b.d.vale - a.d.vale);
        const peor = [...mano].sort((a, b) => (valorDe(a.cara) || 0) - (valorDe(b.cara) || 0))[0];
        if (suyosEnPie.length >= 2 && peor) {
          const res = cambiar(t, { base: peor.d.base, caras: peor.d.caras, cara: peor.cara }, [suyosEnPie[0].c, suyosEnPie[1].c]);
          e.mochi = false;
          if (res && !res.parado) { mano.splice(mano.indexOf(peor), 1); usados.push(peor); for (const d of res.llegan) mano.push({ d: { base: d.base, caras: d.caras }, cara: d.cara, menos: 0, prestado: true }); e.baja += res.baja; }
        }
      }
      // gira o descarta sus dados flojos: con dos o más, o con uno si le sobran cambios para las jugadas que quedan
      for (let i = 0; i < 6; i++) {
        const flojos = mano.filter(x => esFloja(x.cara, !!mios.pan)), minimo = e.giros + e.descartes >= e.turnos ? 1 : 2;
        if (flojos.length >= minimo && e.giros > 0) { e.giros--; for (const x of flojos) x.cara = cara(x.d); }
        else if (flojos.length >= minimo && e.descartes > 0 && saco.length) { e.descartes--; const k = Math.min(flojos.length, saco.length); for (const x of flojos.slice(0, k)) { mano.splice(mano.indexOf(x), 1); usados.push(x); } for (let q = 0; q < k && saco.length; q++) { const x = saco.shift(); x.cara = cara(x.d); x.menos = 0; mano.push(x); } }
        else break;
      }
    }
    const g = cabeza ? grupos(mano).map(x => enOrden(x, con)).map(x => [x, valorar(x, mano, t, e, con, suyos)]).sort((a, b) => b[1] - a[1])[0][0] : mano.slice(0, MAX_TIRO);
    // el trébol relanza los dados flojos; después, la cuenta
    const tirados = dadosDe(g);
    for (const i of aRelanzar(tirados.map(d => d.cara), !!mios.pan)) tirados[i].cara = cara(g[i].d);
    const cu = cuentaDeJugada(tirados, con), at = atacar(t, cu);
    e.total += cu.total + at.robado; e.jugadas++; e.turnos--; e.giros += at.giros; e.monedas += cu.monedas;
    e.baja += at.pasos.reduce((s, x) => s + (x.baja || 0), 0);
    for (const x of g) { mano.splice(mano.indexOf(x), 1); usados.push(x); }
    if (!nivel) { llenar(); continue; }
    if (e.total >= totalDeTablero(t) && t.segunda) { t.segunda = false; e.sube += -totalDeTablero(t) + soltarEnMesa(t, respuestaDe(nivel, r, SEGUNDA)); }      // su segunda oportunidad
    if (e.total >= totalDeTablero(t)) { gano = true; break; }
    if (e.turnos > 0 && !at.frena) {                                    // la rival responde: suelta un dado más (o dos)
      if (e.extintor) e.extintor = false;
      else e.sube += -totalDeTablero(t) + soltarEnMesa(t, respuestaDe(nivel, r, porJugada * (suyos.control ? 2 : 1)));
    }
    llenar();
  }
  return { gano: !nivel || gano, total: e.total, objetivo: totalDeTablero(t), objetivo0, sobran: e.turnos, jugadas: e.jugadas, monedas: e.monedas, baja: e.baja, sube: e.sube };
}

// ---------------------------------------------------------------- las maneras de comprar
const mediaDe = d => media(d.caras.map(x => valorDe(x) || 0));
// Cuánto aprecia cada cosa quien compra con sentido (más alto, antes la compra). Los objetos que dan monedas valen
// más al principio; el pan, mientras queden huecos.
const APRECIO = {
  'objeto-calculabot': 100, 'objeto-despertador': 60, 'objeto-mochi': 60, 'objeto-sol': 42, 'objeto-luna': 42, 'objeto-rey': 38, 'objeto-reloj': 30, 'objeto-galletas': 22, 'objeto-extintor': 15,
  'objeto-par': 20, 'objeto-trio': 2, 'objeto-pan': 30, 'objeto-jarra': 30, 'objeto-membresia': 28, 'objeto-trebol': 34,
  'cara-estrella': 30, 'cara-comodin': 16, 'cara-calavera': 12, 'cara-escudo': 10, 'cara-trebol': 5,
  'dado-dulce': 40, 'dado-doble': 22, 'dado-picante': 22, 'dado-ladron': 20, 'dado-espejo': 18, 'dado-critico': 16, 'dado-fuego': 16,
  duplicador: 10, tijera: 4, giro: 22, descarte: 22, mano: 40,
};
const ORDEN = {
  'no compra nada': null,
  'compra con sentido': APRECIO,
  'con sentido, sin objetos': Object.fromEntries(Object.entries(APRECIO).filter(([id]) => !id.startsWith('objeto-'))),
  'solo objetos': Object.fromEntries(Object.entries(APRECIO).filter(([id]) => id.startsWith('objeto-'))),
  'solo caras y dados': Object.fromEntries(Object.entries(APRECIO).filter(([id]) => id.startsWith('cara-') || id.startsWith('dado-'))),
};
// Sobre qué dado propio se usa un artículo que lo pide: la cara, en uno de los dados de cartas más altas; el duplicador
// copia el mejor dado y la tijera quita el peor.
function elDado(c, id, r) {
  const o = objetivos(c, id);
  if (!o) return null;
  const mios = c.dados.filter(d => o.includes(d.k)).sort((a, b) => mediaDe(b) - mediaDe(a));
  return (id === 'tijera' ? mios[mios.length - 1] : id === 'duplicador' ? mios[0] : mios[Math.floor(r() * Math.min(3, mios.length))]).k;
}
function irDeCompras(c, politica, r) {
  const aprecio = ORDEN[politica];
  if (politica !== 'compra al azar' && !aprecio) return;
  let cambios = 0;
  for (let vuelta = 0; vuelta < 4; vuelta++) {
    const o = ofertasDeTienda(c, r);
    if (politica === 'compra al azar') {
      for (const id of mezclar([...o], r)) if (puedeComprar(c, id) && r() < 0.8 && (id !== 'tijera' || c.dados.length > MIN_SACO + 1)) comprar(c, id, elDado(c, id, r));
    } else {
      const tarde = c.ronda >= 8, vale = id => (aprecio[id] || 0) * (tarde && ['objeto-jarra', 'objeto-membresia', 'objeto-trebol'].includes(id) ? 0.2 : 1) * (id === 'objeto-pan' && c.dados.filter(d => d.caras.includes(HUECO)).length < 6 ? 0.3 : 1);
      for (const id of [...o].sort((a, b) => vale(b) / precioDe(c, b) - vale(a) / precioDe(c, a))) {
        if (!aprecio[id] || !puedeComprar(c, id)) continue;
        if (id === 'tijera' && !(c.dados.length > 9 && c.dados.some(d => mediaDe(d) < 4.5))) continue;
        comprar(c, id, elDado(c, id, r));
      }
    }
    if (c.monedas >= OTRAS_OFERTAS + 3 && cambios < 2) { c.monedas -= OTRAS_OFERTAS; cambios++; } else return;
  }
}
const POLITICAS = ['no compra nada', 'compra al azar', ...Object.keys(ORDEN).slice(1)].filter(p => !args.politica || p.includes(args.politica));
const JUGADORES = (args.jugador ? [args.jugador] : ['automatico', 'cabeza']);

// ---------------------------------------------------------------- los modos
if (modo === 'tableros') {
  console.log(`LO QUE PONE LA RIVAL · ${N} tableros por nivel`);
  NIVELES.forEach((_, i) => {
    const n = nivelDe(i + 1), r = azarDe(100 + i), ts = Array.from({ length: N }, () => { const o = objetosDeNivel(n, r); return tableroDe(n, r, o); }), tot = ts.map(totalDeTablero);
    const fuera = tot.filter(x => x < n.objetivo[0] || x > n.objetivo[1]).length, combos = media(ts.map(t => t.grupos.filter(g => cuentaDeGrupo(g, t).bono > 0).length));
    const extra = media(Array.from({ length: N }, () => respuestaDe(n, r)[0].vale));
    console.log(`  ronda ${String(i + 1).padStart(2)} · objetivo ${n.objetivo.join('–').padEnd(8)} · pone ${media(tot).toFixed(0).padStart(3)} (de ${pct(tot, 0.1)} a ${pct(tot, 0.9)}) con ${media(ts.map(t => t.grupos.length)).toFixed(1)} grupos y ${combos.toFixed(1)} combos · su dado más alto ${media(ts.map(masAltoDeTablero)).toFixed(1)} · su dado extra ${extra.toFixed(1)} · fuera del objetivo: ${fuera} · objetos: ${n.fijos.join(', ') || '–'}${n.alAzar ? ` + ${n.alAzar} al azar` : ''}`);
  });
} else if (modo === 'combos') {
  console.log(`CADA CUÁNTO SALE CADA COMBO · ${N * 20} jugadas de 5 dados con la baraja del principio`);
  for (const jugador of JUGADORES) {
    const veces = {}, r = azarDe(7), c = nuevaCorrida(); let total = 0, puntos = 0;
    for (let p = 0; p < N * 4; p++) {
      // una ronda sin rival, apuntando qué combo sale en cada jugada
      let saco = mezclar(c.dados.map(d => ({ d })), r), mano = [], usados = [], giros = c.giros, descartes = c.descartes;
      const cara = d => d.caras[Math.floor(r() * d.caras.length)];
      for (let j = 0; j < 5; j++) {
        saco = mezclar([...saco, ...usados], r); usados = [];
        while (mano.length < c.mano) { const x = saco.shift(); x.cara = cara(x.d); x.menos = 0; mano.push(x); }
        if (jugador === 'cabeza') for (let i = 0; i < 4; i++) { const fl = mano.filter(x => esFloja(x.cara)); if (fl.length >= 2 && giros > 0) { giros--; for (const x of fl) x.cara = cara(x.d); } else break; }
        const cu = cuentaDeJugada(dadosDe(mano), { objetos: [] });
        veces[cu.jugada ? cu.jugada.id : 'nada'] = (veces[cu.jugada ? cu.jugada.id : 'nada'] || 0) + 1; total++; puntos += cu.total;
        usados.push(...mano); mano = [];
      }
    }
    console.log(`  ${jugador.padEnd(11)} ${['nada', ...JUGADAS.map(j => j.id).reverse()].map(id => `${id} ${(100 * (veces[id] || 0) / total).toFixed(1)} %`).join(' · ')} · una jugada suma ${(puntos / total).toFixed(1)}`);
  }
} else if (modo === 'puntos') {
  console.log(`LOS PUNTOS DEL JUGADOR EN CADA RONDA · ${N} partidas por fila · juega todas sus jugadas, sin rival (pasa siempre de ronda)`);
  console.log('Cada casilla: lo que suma de media en esa ronda (entre paréntesis, lo que suma 1 de cada 5 veces o menos · 4 de cada 5 veces o menos)');
  for (const jugador of JUGADORES) {
    console.log(`\n${jugador === 'cabeza' ? 'CON CABEZA (elige y ordena sus dados, gira y descarta los flojos)' : 'EN AUTOMÁTICO (lanza toda su mano, sin girar ni descartar)'}`);
    for (const politica of POLITICAS) {
      const porRonda = Array.from({ length: RONDAS }, () => []);
      for (let p = 0; p < N; p++) {
        const r = azarDe((+args.semilla || 1) * 7919 + p), c = nuevaCorrida();
        for (let ro = 1; ro <= RONDAS; ro++) {
          const x = ronda(c, 0, r, { jugador }); porRonda[ro - 1].push(x.total);
          c.monedas += premioDeRonda(+args.sobran || 1, c) + x.monedas; c.ronda++;
          irDeCompras(c, politica, r);
        }
      }
      console.log(`  ${politica.padEnd(26)} ${porRonda.map(a => `${media(a).toFixed(0).padStart(3)} (${pct(a, 0.2)}·${pct(a, 0.8)})`).join('  ')}`);
    }
  }
} else if (modo === 'articulos') {
  const n = +args.nivel || 5;
  console.log(`LO QUE AYUDA CADA COSA DE LA TIENDA · ${N} rondas por fila · con cabeza, con la baraja del principio y contra la rival de la ronda ${n}`);
  const base = () => { const c = nuevaCorrida(); c.monedas = 999; return c; };
  const medir = arma => { const tot = [], gana = []; for (let p = 0; p < N; p++) { const c = base(); arma(c, azarDe(31 * p + 5)); const x = ronda(c, n, azarDe(31 * p + 6), { jugador: 'cabeza' }); const y = ronda(c, 0, azarDe(31 * p + 7), { jugador: 'cabeza' }); tot.push(y.total); gana.push(x.gano ? 1 : 0); } return [media(tot), 100 * media(gana)]; };
  const [b, g] = medir(() => {});
  console.log(`  ${'nada (la baraja con sus huecos)'.padEnd(34)} ${b.toFixed(1).padStart(6)} puntos · gana ${g.toFixed(0)} de cada 100 rondas`);
  for (const id of Object.keys(TIENDA)) {
    const [v, w] = medir((c, r) => comprar(c, id, elDado(c, id, r)));
    const [v4, w4] = TIENDA[id].clase === 'objeto' ? [v, w] : medir((c, r) => { for (let i = 0; i < 4; i++) comprar(c, id, elDado(c, id, r)); });
    console.log(`  ${id.padEnd(34)} ${((v - b >= 0 ? '+' : '') + (v - b).toFixed(1)).padStart(6)} puntos (gana ${w.toFixed(0).padStart(3)})${TIENDA[id].clase === 'objeto' ? '' : ` · cuatro veces: ${(v4 - b >= 0 ? '+' : '') + (v4 - b).toFixed(1)} (gana ${w4.toFixed(0)})`} · cuesta ${TIENDA[id].precio}`);
  }
} else {
  console.log(`LA PARTIDA DE 10 RONDAS · ${N} partidas por fila · margen de error: ±${Math.round(100 / Math.sqrt(N))} puntos${ESCALA !== 1 ? ` · lo que pone la rival, ×${ESCALA}` : ''}`);
  console.log('Cada fila: de cada 100 partidas, cuántas GANAN las 10 rondas · hasta qué ronda llegan · de cada 100 que juegan cada ronda, cuántas la ganan · jugadas que sobran al ganar · monedas que junta');
  for (const jugador of JUGADORES) {
    console.log(`\n${jugador === 'cabeza' ? 'CON CABEZA' : 'EN AUTOMÁTICO'}`);
    for (const politica of POLITICAS) {
      let ganadas = 0; const llega = [], juegan = Array(RONDAS).fill(0), ganan = Array(RONDAS).fill(0), sobran = [], monedas = [], objetos = [];
      for (let p = 0; p < N; p++) {
        const r = azarDe((+args.semilla || 1) * 104729 + p), c = nuevaCorrida();
        let ro = 1, junta = 0;
        for (; ro <= RONDAS; ro++) {
          const x = ronda(c, ro, r, { jugador });
          juegan[ro - 1]++;
          if (!x.gano) break;
          ganan[ro - 1]++; sobran.push(x.sobran);
          const cobra = premioDeRonda(x.sobran, c) + x.monedas; c.monedas += cobra; junta += cobra; c.ronda++;
          if (ro < RONDAS) irDeCompras(c, politica, r);
        }
        if (ro > RONDAS) ganadas++;
        llega.push(Math.min(ro, RONDAS)); monedas.push(junta / Math.max(1, Math.min(ro, RONDAS) - 1)); objetos.push(c.objetos.length);
      }
      console.log(`  ${politica.padEnd(26)} gana ${String(Math.round(100 * ganadas / N)).padStart(3)} · llega a la ronda ${media(llega).toFixed(1).padStart(4)} · gana cada ronda: ${juegan.map((j, i) => (j ? String(Math.round(100 * ganan[i] / j)).padStart(3) : '  –')).join(' ')} · sobran ${media(sobran).toFixed(1)} · ${media(monedas).toFixed(1)} monedas por ronda · ${media(objetos).toFixed(1)} objetos`);
    }
  }
}
