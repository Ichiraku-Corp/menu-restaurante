// Un robot juega PARTIDAS ENTERAS de «El reto» (10 rondas, con tienda) tocando dados y botones, y revisa cada cosa con
// su propia calculadora (calculadora-aparte.mjs, escrita aparte de las reglas del juego):
//   · el menú: que se abra la portada, que «Jugar» empiece desde cero, y que al salir al menú desde la pausa aparezca
//     «Continuar» y siga en la misma ronda, con las mismas monedas, los mismos dados y los mismos objetos;
//   · al empezar cada ronda: que mis dados sean los de la partida, que mis jugadas, giros y descartes sean los que
//     tocan, que la rival haya puesto las combinaciones de su nivel y que traiga sus objetos;
//   · la mesa de la rival: que el número de cada combinación sea lo que vale, que haya un dado dibujado por cada dado
//     suyo y que cada uno muestre arriba la cara que le tocó; que su plan (reforzar o dado negativo) se vea;
//   · COMBINAR: que dos dados del mismo tamaño den uno del tamaño siguiente, del palo del primero, con las caras de
//     habilidad de los dos, mostrando su número más alto; que quede en la partida y que solo se pueda una vez por jugada;
//   · en cada jugada: que cada dado se lance con lo que mostraba y caiga en eso; que el trébol relance solo los flojos;
//     que la suma, el combo, la estrella y cada objeto den la fuerza correcta (y que el botón la anuncie antes); que
//     mis poderes le hagan a la combinación que ataco lo que deben (y sus escudos, su Paraguas y su Omamori, lo suyo);
//     que el golpe la rompa justo cuando mi fuerza iguala o supera lo que vale; que lo que sobra siga con la de al
//     lado, y que con cada combo salgan los dados de regalo que tocan y se cuenten bien;
//   · lo que juega la rival después: que refuerce la combinación marcada (1 dado, 2 con su Control) o lance sus dados
//     negativos, salvo que mi escudo o mi Extintor la frenen o que yo haya roto la que iba a reforzar; y que con su
//     Segunda oportunidad ponga otra combinación cuando le rompo la última;
//   · LOS DADOS NEGATIVOS: que un escudo de mi mano los pare (y se gaste), y si no, que resten, pongan el candado, bajen
//     mi dado más alto o saquen un dado, como dice cada uno; que un dado con candado no se pueda lanzar;
//   · GIRAR, DESCARTAR y la SEÑORITA MOCHI: que gasten lo que deben, cambien solo lo elegido y el saco no pierda dados;
//   · al ganar una ronda: que se cobren 4 monedas y 1 más por cada jugada que sobró (y 2 con la Jarra), y la tienda;
//   · LA TIENDA: que las ofertas sirvan de algo, que cada compra cobre su precio (con la Membresía, 1 menos) y haga
//     justo lo suyo, que vender un objeto devuelva la mitad y que cambiar las ofertas cueste 1 moneda;
//   · al perder: «Perdiste · Ronda N de 10»; al ganar la décima: «¡Ganaste!»;
//   · EL SONIDO: que la música arranque con el primer toque y qué efectos se pidieron.
// uso: node jugar-solo.mjs <url de la versión web> [partidas=3] [pausa=0] [listo=0.8]
//      Añade ?vel=6 a la dirección para ir más rápido. «listo» es la parte de las veces (de 0 a 1) que el robot lanza
//      su mejor jugada en vez de tocar al azar; con 1 juega «con cabeza»: combina cuando puede, gira y descarta solo sus
//      dados flojos y compra con sentido (sirve para comparar lo que mide el laboratorio con el juego de verdad).
//      Con ?ronda=7&monedas=12&compras=… empieza ahí (sin pasar por la portada).
import { createRequire } from 'node:module';
import { PRECIOS, MIS_OBJETOS, RANURAS, CARAS_DE, LADOS, HABILIDADES_APARTE, PALOS_APARTE as PALOS, esCarta, valeAparte, jugadaAparte, grupoAparte, enSuMesaAparte, asaltoAparte, regaloAparte, fusionAparte, altaAparte, bajaAparte, negativoMal } from './calculadora-aparte.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const [url, nPartidas = '3', pausa = '0', listo = '0.8'] = process.argv.slice(2);
if (!url) { console.log('uso: node jugar-solo.mjs <url> [partidas] [pausa] [listo]'); process.exit(2); }
const consulta = new URL(url).searchParams, VEL = +consulta.get('vel') || 1, DIRECTO = ['jugar', 'ronda', 'tienda', 'mano', 'dados', 'caras', 'compras', 'imo', 'pone', 'plan', 'neg', 'lag', 'limpio', 're', 'giro', 'llegan', 'monedas', 'oferta'].some(k => consulta.has(k));
// --- lo que el robot sabe del juego, escrito aparte ---
const RONDAS = 10, TURNOS = 5, MAX_TIRO = 5, MANO = 8, EN_TIENDA = 4, MAX_OBJETOS = 5, MIN_SACO = 5;
const GRUPOS = [4, 4, 5, 5, 5, 6, 6, 6, 7, 7];      // cuántas combinaciones pone la rival en cada ronda
const ESPECIALES = { espejo: ['espejo'], ladron: [1, 2, 3, 4, 5, 6], dulce: [1, 2, 3, 4, 5, 6], fuego: [1, 2, 3, 4, 5, 6], critico: [1, 2, 3, 4, 5, 6, 'rayo'], picante: [3, 4, 5, 6], doble: [2, 4, 6, 8] };
const DE_LA_RIVAL = ['mando', 'control', 'pase', 'omamori', 'paraguas', 'segunda'];
const CABEZA = +listo >= 1;      // «listo» = 1: el robot juega con cabeza, como el del laboratorio
const paloDe = base => PALOS.find(p => base.startsWith(p)) || null;
const ladosDe = base => (paloDe(base) ? +base.slice(paloDe(base).length) : 0);      // 4, 6, 8 o 20 (0 si es un dado especial)
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ordenadas = l => [...l].map(String).sort();
const sinReloj = c => { const { inicio, ...lleva } = c; return lleva; };      // lo que se lleva de una ronda a otra, sin la hora a la que empezó
const alAzar = l => l[Math.floor(Math.random() * l.length)];
const floja = (c, pan) => esCarta(c) && valeAparte(c) <= 2 && !(pan && c === 1);
const habsDe = caras => caras.filter(c => HABILIDADES_APARTE.includes(c));
const libresDe = d => (ladosDe(d.base) ? RANURAS[ladosDe(d.base)] - habsDe(d.caras).length : 0);
const ponerAparte = (caras, h) => { const b = bajaAparte(caras), n = [...caras]; if (b !== null) n[n.indexOf(b)] = h; return n; };
// La mesa de la rival, contada aparte: lo que vale cada dado, su carta y su palo, por lo que muestra (ver enSuMesaAparte).
const dadoDeMesa = d => ({ ...enSuMesaAparte(d.cara, paloDe(d.base)), fuera: !!d.fuera, protegido: !!d.protegido, mio: !!d.mio });
const mesaDe = m => ({ grupos: m.grupos.map(g => ({ rota: g.rota, quemado: g.quemado, dados: g.dados.map(dadoDeMesa) })), pase: m.pase, paraguas: m.paraguas, segunda: m.segunda });
const masAlto = (t, g) => Math.max(0, ...t.grupos[g].dados.filter(d => !d.fuera && typeof d.vale === 'number').map(d => d.vale));
const enPie = t => t.grupos.map((g, i) => (g.rota ? -1 : i)).filter(i => i >= 0);
const poderesDe = bases => [...new Set(bases.filter(b => ['ladron', 'fuego', 'dulce'].includes(b)))];

const fallos = [], cuenta = { partidas: 0, rondas: 0, jugadas: 0, tiendas: 0, compras: 0, ventas: 0, giros: 0, descartes: 0, mochis: 0, fusiones: 0, ganadas: 0, poderes: 0, parados: 0, rotas: 0, combos: 0, regalos: 0, fallidas: 0, refuerzos: 0, negativos: 0, escudos: 0, frenadas: 0, tardes: 0, segundas: 0, candados: 0 }, llegadas = [];
let donde = '';
const mal = (que, ...datos) => { fallos.push(`${donde} · ${que}`); if (fallos.length <= 25) console.log('  ✗', donde, '·', que, ...datos.map(x => (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 460))); };
const debe = (si, que, ...datos) => { if (!si) mal(que, ...datos); return si; };

const nav = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await nav.newPage({ viewport: { width: 844, height: 390 } });
const errores = [];
page.on('console', m => { if (m.type() === 'error') errores.push(m.text()); });
page.on('pageerror', e => errores.push('PÁGINA: ' + e.message));
const duerme = ms => page.waitForTimeout(ms / VEL + (+pausa));
// Todo lo que el robot mira de la pantalla y de la partida, de una vez.
const est = () => page.evaluate(() => {
  const j = window.__juego, $ = id => document.getElementById(id), yo = j.J.yo;
  const dado = d => (d ? { id: d.id, k: d.k === undefined ? null : d.k, tipo: d.tipo, cara: d.cara, menos: d.menos || 0, candado: !!d.candado, prestado: !!d.prestado, ficha: d.ficha ? d.ficha.el.textContent : null, ...j.dado(d.tipo) } : null);
  return {
    fase: j.st.fase, turno: j.st.turno, jugadas: j.st.jugadas, tope: j.st.tope, hechas: j.st.hechas, usados: { ...j.st.usados }, objetivo: j.st.objetivo, combinadas: j.st.combinadas, fuerza: j.fuerza(),
    mano: yo ? yo.mano.map(dado) : [], saco: yo ? j.saco() : null, giros: yo ? yo.giros : 0, descartes: yo ? yo.descartes : 0, marcados: yo ? yo.mano.filter(d => d && d.menos).length : 0,
    mesa: j.mesa(), corrida: j.corrida(), enTienda: j.enTienda(), enPortada: j.enPortada(), fin: !$('fin').hidden, finTitulo: $('finTitulo').textContent, finTexto: $('finTexto').textContent,
    nHistoria: j.historia.length, tienda: j.tienda(), boton: $('lanzar').textContent, activo: !$('lanzar').disabled, pips: [...$('misJugadas').children].filter(c => !c.classList.contains('gastada')).length,
    monedasVistas: +$('misMonedas').textContent, misObjetos: [...$('misObjetos').children].map(b => b.dataset.id), susObjetos: [...$('susObjetos').querySelectorAll('.objeto')].map(b => b.dataset.id),
    planVisto: ($('susObjetos').querySelector('.plan') || { dataset: {} }).dataset.plan || null, marcadas: document.querySelectorAll('.valor.de-grupo.marcada').length, combina: !$('combinar').disabled, quedanCombinar: +$('misCombina').textContent,
    cartas: [...document.querySelectorAll('#ofertas .carta')].map(c => ({ id: c.dataset.id || null, apagada: !!c.disabled })),
  };
});
// Lo último que pasó de una clase, con el dado de origen de cada uno de los que se lanzaron.
const ultima = que => page.evaluate(q => {
  const j = window.__juego, h = j.historia.filter(x => x.que === q);
  if (!h.length) return null;
  const r = JSON.parse(JSON.stringify(h[h.length - 1])), dado = t => j.dado(t);
  if (r.tipos && q === 'jugada') r.dados = r.tipos.map(dado);
  for (const g of r.golpes || []) if (g.regalo) g.regalo.dados = g.regalo.tipos.map(dado);
  return r;
}, que);
const negativosDe = turno => page.evaluate(t => { const j = window.__juego; return JSON.parse(JSON.stringify(j.historia.filter(x => x.que === 'negativo' && x.turno === t))).map(r => ({ ...r, caras: r.tipos.map(x => (x ? j.dado(x).caras : null)) })); }, turno);
async function hasta(cond, que, arg = null, ms = 120000) {
  try { await page.waitForFunction(cond, arg, { timeout: ms, polling: 50 }); return true; }
  catch (e) {
    // se quedó colgado: se apunta cómo estaba todo, para poder repetirlo
    const foto = await page.evaluate(() => { const j = window.__juego, y = j.J.yo; return { fase: j.st.fase, turno: j.st.turno, jugadas: j.st.jugadas, objetivo: j.st.objetivo, usados: j.st.usados, mano: y.mano.map(d => d && `${j.dado(d.tipo).base}:${d.cara}${d.prestado ? '(prestado)' : ''}`), saco: j.saco(), mesa: j.mesa().grupos.map(g => (g.rota ? 'rota' : g.dados.map(d => (d.fuera ? '·' : d.cara)).join(','))), objetos: j.mesa().objetos, mios: j.corrida().objetos, historia: j.historia.slice(-3) }; }).catch(x => String(x));
    mal('SE QUEDÓ ESPERANDO: ' + que, foto); console.log(JSON.stringify(foto));
    return false;
  }
}
const quieto = () => hasta(() => { const j = window.__juego; return j.st.fase === 'elige' || j.enTienda() || !document.getElementById('fin').hidden; }, 'a que me toque, se abra la tienda o termine la partida');

// --- al empezar una ronda ---
function revisarRonda(s) {
  const c = s.corrida, tiene = o => c.objetos.includes(o), forzada = cuenta.rondas === 0 && (consulta.has('imo') || consulta.has('pone'));
  debe(s.jugadas === TURNOS + (tiene('reloj') ? 1 : 0) && s.tope === s.jugadas && s.pips === s.jugadas, 'no empiezo la ronda con mis jugadas', s.jugadas, s.tope, s.pips);
  debe(s.giros === c.giros && s.descartes === c.descartes && s.combinadas === 0 && s.quedanCombinar === 1, 'no empiezo la ronda con mis giros, mis descartes y mi combinación', s.giros, s.descartes, s.combinadas);
  debe(s.fuerza.vista === null && s.fuerza.resta === 0, 'la ronda no empieza sin fuerza en la mesa y sin resta', s.fuerza);
  debe(s.saco.todos === c.dados.length && s.mano.filter(Boolean).length === Math.min(MANO, c.dados.length) && c.mano === MANO, 'mi mano o mi saco no son los de la partida', s.saco, s.mano.filter(Boolean).length);
  debe(igual(s.misObjetos, c.objetos) && igual(s.susObjetos, s.mesa.objetos), 'los objetos que se ven no son los que hay', s.misObjetos, s.susObjetos, s.mesa.objetos);
  const m = s.mesa, caras = m.grupos.flatMap(g => g.dados.map(d => d.cara));
  debe(m.grupos.every(g => !g.rota && g.dados.filter(d => esCarta(d.cara) || d.cara === 'rayo').length >= 3 && g.dados.length <= 7) && caras.every(x => esCarta(x) || ['rayo', 'estrella', 'escudo'].includes(x)), 'la rival puso en la mesa algo que no es una combinación de dados que valen', caras);
  debe(m.objetos.every(o => DE_LA_RIVAL.includes(o)) && new Set(m.objetos).size === m.objetos.length, 'los objetos de la rival no son de los suyos', m.objetos);
  if (!forzada) {
    debe(m.grupos.length === GRUPOS[c.ronda - 1], 'la rival no puso las combinaciones de su nivel', c.ronda, m.grupos.length);
    debe(c.ronda >= 3 ? m.objetos.includes('mando') : m.objetos.length === 0, 'la rival no trae los objetos de su nivel', c.ronda, m.objetos);
  }
  debe(m.grupos.flatMap(g => g.dados).filter(d => d.protegido).length === (m.objetos.includes('omamori') ? 1 : 0) && m.paraguas === m.objetos.includes('paraguas') && m.segunda === m.objetos.includes('segunda') && m.pase === m.objetos.includes('pase'), 'los objetos de la rival no están puestos en su mesa', m.objetos);
  debe(m.negativo.length === 6 && m.esperan.length === 0, 'su dado negativo no tiene 6 caras (o ya hay alguno esperando)', m.negativo, m.esperan);
}
// --- cada vez que me toca ---
function revisarMesa(s, cuando) {
  const c = s.corrida, m = s.mesa, t = mesaDe(m);
  m.grupos.forEach((g, i) => {
    const vale = grupoAparte(t.grupos[i], t.pase).total;
    if (g.rota) { debe(g.total === 0 && g.visto === null && g.dibujados === 0, `${cuando}: una combinación rota sigue en la mesa`, i, g.total, g.visto, g.dibujados); return; }
    debe(g.total === vale && g.visto === vale, `${cuando}: el número de una combinación no es lo que vale`, i, g.dados.map(d => (d.fuera ? '·' : d.cara)), 'vale', vale, 'dice', g.total, 'se ve', g.visto);
    debe(g.dibujados === g.dados.filter(d => !d.fuera).length, `${cuando}: no hay un dado dibujado por cada dado de la combinación`, i, g.dibujados, g.dados.filter(d => !d.fuera).length);
  });
  debe(m.malCaidos === 0, `${cuando}: un dado de la rival no muestra arriba la cara que le tocó`, m.malCaidos);
  for (const d of s.mano.filter(Boolean)) debe(d.caras.includes(d.cara) && d.ficha !== null, `${cuando}: un dado de mi mano muestra una cara que no tiene (o no lleva su ficha)`, d);
  const mios = s.mano.filter(d => d && !d.prestado).length, dados = m.grupos.flatMap(g => g.dados).filter(d => d.mio).length;
  debe(s.saco.dentro + s.saco.usados + mios + dados === c.dados.length && s.saco.todos === c.dados.length, `${cuando}: en el saco, la mano y la mesa no están todos mis dados`, s.saco, mios, dados, c.dados.length);
  // la marca «−1»: un solo dado al empezar la jugada (si después ese dado se descarta, se combina o se cambia, la marca se va con él)
  debe(m.objetos.includes('mando') ? (cuando === 'al tocarme' ? s.marcados === 1 || !s.mano.some(Boolean) : s.marcados <= 1) : s.marcados === 0, `${cuando}: la marca «−1» no está en un solo dado (o está sin el Mando)`, s.marcados);
  debe(s.pips === s.jugadas && s.monedasVistas === c.monedas, `${cuando}: mis jugadas o mis monedas no se ven bien`, s.pips, s.jugadas, s.monedasVistas, c.monedas);
  debe(s.fuerza.resta === s.fuerza.restaVista, `${cuando}: lo que me resta el dado negativo no se ve bien`, s.fuerza);
  // el plan de la rival: se ve junto a sus objetos y, si es reforzar, en la combinación marcada (que sigue en pie)
  const p = m.plan;
  if (debe(!!p && (p.que === 'negativo' || p.que === 'refuerzo'), `${cuando}: la rival no tiene plan`, p)) {
    debe(s.planVisto === p.que && s.marcadas === (p.que === 'refuerzo' ? 1 : 0), `${cuando}: el plan de la rival no se ve como es`, p, s.planVisto, s.marcadas);
    if (p.que === 'refuerzo') debe(m.grupos[p.grupo] && !m.grupos[p.grupo].rota, `${cuando}: va a reforzar una combinación que no está en pie`, p);
  }
  const quedan = enPie(t);
  debe(s.objetivo < 0 || quedan.includes(s.objetivo), `${cuando}: la combinación elegida ya no está en pie`, s.objetivo);
  if (cuando === 'al tocarme' && quedan.length === 1) debe(s.objetivo === quedan[0], 'queda una sola combinación y no quedó elegida', s.objetivo, quedan);
}
const tocar = i => page.evaluate(k => window.__juego.tocar(k), i);

// --- los dados negativos que cayeron sobre mi mano al empezar esta jugada ---
async function revisarNegativos(s, esperados) {
  const regs = await negativosDe(s.turno);
  debe(igual(regs.map(r => r.cara), esperados), 'no cayeron sobre mi mano los dados negativos que lanzó la rival', esperados, regs.map(r => r.cara));
  let resta = 0;
  for (const r of regs) {
    cuenta.negativos++;
    const mano = r.mano.map((cara, i) => (cara === null ? null : { cara, caras: r.caras[i], candado: r.candados[i] })), m = negativoMal(mano, r.cara, r.res);
    debe(m === '', 'un dado negativo no hizo lo que debía: ' + m, r.mano, r.cara, r.res);
    if (r.res.escudo !== undefined) cuenta.escudos++;
    if (r.res.que === 'resta') resta += r.res.n;
    if (r.res.que === 'candado') cuenta.candados++;
  }
  debe(s.fuerza.resta === resta && s.mesa.esperan.length === 0, 'la resta de los dados negativos no quedó apuntada (o alguno sigue esperando)', s.fuerza, resta, s.mesa.esperan);
  const ultimo = {};                                 // lo último que le pasó a cada sitio de mi mano
  for (const r of regs) { const i = r.res.escudo !== undefined ? r.res.escudo : r.res.dado; if (i !== undefined) ultimo[i] = r.res; }
  for (const [i, res] of Object.entries(ultimo)) {
    const d = s.mano[i];
    if (res.escudo !== undefined || res.que === 'fuera') debe(d === null, 'un dado que debía salir de mi mano (el escudo gastado o el que sacó la equis) sigue en ella', i, d);
    else if (res.que === 'bajar') debe(d && d.cara === res.cara, 'la flecha no dejó mi dado en su número más bajo', i, d, res);
    else if (res.que === 'candado') debe(d && d.candado, 'el candado no quedó puesto', i, d);
  }
}
// --- COMBINAR dos dados de mi mano ---
async function combinarDados(s) {
  const mano = s.mano.map((d, i) => ({ ...d, i })).filter(d => d.id && !d.prestado && ladosDe(d.base) && ladosDe(d.base) < 20), porTalla = {};
  for (const d of mano) (porTalla[ladosDe(d.base)] = porTalla[ladosDe(d.base)] || []).push(d);
  const pares = Object.values(porTalla).filter(l => l.length >= 2);
  if (!pares.length || s.combinadas >= 1) return s;
  const grupo = alAzar(pares).sort((a, b) => (esCarta(a.cara) ? valeAparte(a.cara) : 9) - (esCarta(b.cara) ? valeAparte(b.cara) : 9)), [a, b] = CABEZA ? grupo : [...grupo].sort(() => Math.random() - 0.5);
  await tocar(a.i); await tocar(b.i);
  const listo = await est();
  if (!debe(listo.combina, 'con dos dados del mismo tamaño elegidos no deja combinar', a.base, b.base)) { await tocar(a.i); await tocar(b.i); return listo; }
  await page.click('#combinar');
  await hasta(() => window.__juego.st.fase === 'elige', 'a que termine de combinar');
  await duerme(120);
  const d = await est(), reg = await ultima('combina'), f = fusionAparte({ lados: ladosDe(a.base), palo: paloDe(a.base), caras: a.caras }, { lados: ladosDe(b.base), palo: paloDe(b.base), caras: b.caras });
  cuenta.fusiones++;
  const nuevo = d.mano[a.i], enPartida = nuevo && d.corrida.dados.find(x => x.k === nuevo.k);
  debe(f && nuevo && nuevo.base === f.palo + f.lados && igual(ordenadas(nuevo.caras), ordenadas(f.caras)) && nuevo.cara === altaAparte(f.caras) && d.mano[b.i] === null, 'combinar no dio el dado que debía (en el sitio del primero, mostrando su número más alto)', a.base, b.base, nuevo, f);
  debe(enPartida && igual(enPartida.caras, nuevo.caras) && d.corrida.dados.length === s.corrida.dados.length - 1 && !d.corrida.dados.some(x => x.k === a.k || x.k === b.k) && d.saco.todos === d.corrida.dados.length, 'el dado combinado no quedó en la partida (o siguen los dos de antes)', d.corrida.dados.length);
  debe(d.combinadas === s.combinadas + 1 && d.quedanCombinar === 0 && reg && reg.nuevo.base === nuevo.base, 'combinar no gastó la combinación de esta jugada', d.combinadas, d.quedanCombinar);
  debe(igual(d.mano.map((x, i) => (i === a.i || i === b.i ? 0 : x && x.id)), s.mano.map((x, i) => (i === a.i || i === b.i ? 0 : x && x.id))), 'al combinar cambió otro dado de mi mano');
  const g = await page.evaluate(() => { const x = window.__juego.guardado(); return x ? x.corrida.dados.length : null; });
  debe(g === d.corrida.dados.length, 'el dado combinado no quedó guardado en la partida', g);
  // con la combinación gastada, otros dos dados iguales ya no se pueden combinar en esta jugada
  const otros = Object.values(porTalla).map(l => l.filter(x => x !== a && x !== b)).find(l => l.length >= 2);
  if (otros) { await tocar(otros[0].i); await tocar(otros[1].i); debe(!(await est()).combina, 'se puede combinar dos veces en la misma jugada'); await tocar(otros[0].i); await tocar(otros[1].i); }
  revisarMesa(d, 'tras combinar');
  return d;
}
// --- la Señorita mochi ---
async function usarMochi(s) {
  const t = mesaDe(s.mesa), suyos = s.mesa.grupos.flatMap((g, i) => (g.rota ? [] : g.dados.map((d, k) => ({ g: i, k, ...dadoDeMesa(d) })))).filter(d => !d.fuera && !d.protegido && !d.mio && (!CABEZA || typeof d.vale === 'number')).sort((a, b) => (b.vale || 0) - (a.vale || 0));
  if (suyos.length < 2) return s;
  const mano = s.mano.map((d, i) => ({ ...d, i })).filter(d => d.id), mio = [...mano].sort((a, b) => (esCarta(a.cara) ? valeAparte(a.cara) : 0) - (esCarta(b.cara) ? valeAparte(b.cara) : 0))[0];
  const elegidos = CABEZA || Math.random() < 0.6 ? suyos.slice(0, 2) : [alAzar(suyos), null];
  if (!elegidos[1]) elegidos[1] = alAzar(suyos.filter(x => x !== elegidos[0]));
  const [a, b] = elegidos, vacia = a.g !== b.g && t.grupos[b.g].dados.filter(d => !d.fuera).length < 2;      // el cambio dejaría vacía la combinación del segundo: no se puede
  await page.click('#misObjetos [data-id="mochi"]');
  debe((await est()).fase === 'mochi', 'la Señorita mochi no se puso en marcha');
  await tocar(mio.i);
  for (const x of elegidos) await page.evaluate(([g, k]) => window.__juego.tocarRival(g, k), [x.g, x.k]);
  const listo = await est();
  if (!debe(listo.boton.startsWith('Cambiar') && listo.activo, 'con 1 dado mío y 2 suyos elegidos no se puede cambiar', listo.boton)) return listo;
  await page.click('#lanzar');
  await hasta(() => window.__juego.st.fase === 'elige', 'a que termine el cambio de la Señorita mochi');
  await duerme(200);
  const d = await est();
  if (vacia) { debe(!d.usados.mochi && igual(d.mano.map(x => x && x.id), s.mano.map(x => x && x.id)), 'la Señorita mochi dejó vacía una combinación', a, b); return d; }
  const reg = await ultima('mochi');
  cuenta.mochis++;
  debe(d.usados.mochi && reg && reg.mio.id === mio.id, 'la Señorita mochi no quedó gastada (o no apuntó el cambio)', reg);
  if (reg && reg.parado) {
    debe(s.mesa.paraguas && !d.mesa.paraguas && d.mesa.gastados.paraguas && igual(d.mesa.grupos.map(g => g.total), s.mesa.grupos.map(g => g.total)) && igual(d.mano.map(x => x && x.id), s.mano.map(x => x && x.id)), 'el paraguas no paró a la Señorita mochi como debe');
  } else if (reg) {
    const enA = d.mesa.grupos[a.g].dados[a.k], enB = d.mesa.grupos[b.g].dados[b.k], prestados = d.mano.filter(x => x && x.prestado);
    debe(enA.mio && enA.cara === mio.cara && enB.fuera, 'mi dado no ocupó el sitio del suyo (o el segundo no salió de su mesa)', enA, enB);
    debe(prestados.length === s.mano.filter(x => x && x.prestado).length + 2 && igual(ordenadas(prestados.slice(-2).map(x => x.cara)), ordenadas([a.cara, b.cara])) && d.mano.filter(Boolean).length === mano.length + 1, 'sus dos dados no llegaron a mi mano con lo que mostraban', prestados.map(x => x.cara), [a.cara, b.cara]);
  }
  revisarMesa(d, 'tras la Señorita mochi');
  return d;
}
// --- girar o descartar unos dados ---
async function cambiarDados(s, que, cuales = null) {
  const mano = s.mano.map((d, i) => ({ ...d, i })).filter(d => d.id), flojos = mano.filter(d => floja(d.cara, s.corrida.objetos.includes('pan')));
  const elegidos = cuales || (flojos.length && Math.random() < 0.8 ? flojos : mano.filter(() => Math.random() < 0.4)).slice(0, 1 + Math.floor(Math.random() * 5));
  if (!elegidos.length) return s;
  for (const d of elegidos) await tocar(d.i);
  await page.click(que === 'girar' ? '#girar' : '#descartar');
  await hasta(() => window.__juego.st.fase === 'elige', `a que termine de ${que}`);
  await duerme(120);
  const d = await est(), ids = elegidos.map(x => x.id);
  if (que === 'girar') {
    cuenta.giros++;
    debe(d.giros === s.giros - 1, 'girar no gastó 1 giro', s.giros, d.giros);
    debe(d.mano.every((x, i) => (x ? x.id : null) === (s.mano[i] ? s.mano[i].id : null)) && d.mano.every((x, i) => !x || ids.includes(x.id) || x.cara === s.mano[i].cara), 'al girar cambió un dado que no se eligió (o cambió la mano)', s.mano.map(x => x && x.cara), d.mano.map(x => x && x.cara));
  } else {
    cuenta.descartes++;
    const llegan = Math.min(elegidos.length, s.saco.dentro);
    debe(d.descartes === s.descartes - 1, 'descartar no gastó 1 descarte', s.descartes, d.descartes);
    debe(!d.mano.some(x => x && ids.includes(x.id)) && d.mano.filter(Boolean).length === mano.length - elegidos.length + llegan, 'al descartar no salieron los dados elegidos (o no llegaron otros tantos)', mano.length, elegidos.length, llegan, d.mano.filter(Boolean).length);
  }
  revisarMesa(d, `tras ${que}`);
  return d;
}
// La mejor jugada con esta mano, según el robot: qué dados (hasta 5, sin candado) y contra cuál combinación.
function mejorJugada(s) {
  const objetos = s.corrida.objetos, primera = s.hechas === 0, t0 = mesaDe(s.mesa), mano = s.mano.map((d, i) => ({ ...d, i })).filter(d => d.id && !d.candado), quedan = enPie(t0);
  const valor = d => (esCarta(d.cara) ? valeAparte(d.cara) : -1);
  let mejor = null;
  for (let m = 1; m < (1 << mano.length); m++) {
    const g = mano.filter((_, i) => m & (1 << i)).sort((a, b) => valor(b) - valor(a));
    if (g.length > MAX_TIRO) continue;
    for (const objetivo of quedan) {
      const t = JSON.parse(JSON.stringify(t0)), c = jugadaAparte(g.map(d => ({ palo: paloDe(d.base), cara: d.cara, menos: d.menos })), { objetos, primera, copia: masAlto(t, objetivo), resta: s.fuerza.resta });
      const r = asaltoAparte(t, objetivo, { total: c.total, calaveras: c.calaveras, poderes: poderesDe(g.map(d => d.base)), escudos: c.escudos }, []);
      const nota = r.rotas.length * 1000 + r.rotas.reduce((x, i) => x + grupoAparte(t0.grupos[i], t0.pase).total, 0) - g.reduce((x, d) => x + Math.max(0, valor(d)), 0) * 0.4 + (r.rotas.length ? 0 : c.total * 0.01);
      if (!mejor || nota > mejor.nota) mejor = { nota, dados: g, objetivo, rotas: r.rotas.length };
    }
  }
  return mejor;
}
// --- una jugada: elegir, lanzar y revisar todo lo que pasó ---
let negativosPendientes = [];
async function jugada() {
  let s = await est();
  if (s.hechas === 0 && s.turno === 1) { revisarRonda(s); cuenta.rondas++; negativosPendientes = []; }
  await revisarNegativos(s, negativosPendientes); negativosPendientes = [];
  revisarMesa(s, 'al tocarme');
  const tiene = o => s.corrida.objetos.includes(o);
  if (tiene('mochi') && !s.usados.mochi && (CABEZA || Math.random() < 0.7)) s = await usarMochi(s);
  // un dado con candado no se puede lanzar: el botón lo dice
  const cerrado = s.mano.findIndex(d => d && d.candado);
  if (cerrado >= 0 && Math.random() < 0.6) {
    await tocar(cerrado); const quedan = enPie(mesaDe(s.mesa)); await page.evaluate(g => window.__juego.apuntar(g), quedan[0]);
    const b = await est();
    debe(!b.activo && b.boton.includes('candado'), 'se puede lanzar un dado con candado', b.boton);
    await tocar(cerrado);
  }
  if (CABEZA ? s.corrida.dados.length > MANO : Math.random() < 0.55) s = await combinarDados(s);
  if (CABEZA) {
    // con cabeza: si su mejor jugada no rompe nada, gira (o descarta) los dados flojos que no entran en ella
    for (let i = 0; i < 4; i++) {
      const m = mejorJugada(s), fuera = s.mano.map((d, k) => ({ ...d, i: k })).filter(d => d.id && !m.dados.some(x => x.i === d.i) && esCarta(d.cara) && valeAparte(d.cara) <= (ladosDe(d.base) || 6) / 2);
      if (m.rotas || !fuera.length) break;
      if (s.giros > 0) s = await cambiarDados(s, 'girar', fuera);
      else if (s.descartes > 0 && s.saco.dentro > 0) s = await cambiarDados(s, 'descartar', fuera);
      else break;
    }
  } else for (let i = 0; i < 2; i++) {
    if (s.giros > 0 && Math.random() < 0.3) s = await cambiarDados(s, 'girar');
    if (s.descartes > 0 && s.saco.dentro > 0 && Math.random() < 0.25) s = await cambiarDados(s, 'descartar');
  }
  // qué dados lanzo, en qué orden y contra cuál: casi siempre mi mejor jugada; a veces, al azar
  const objetos = s.corrida.objetos, primera = s.hechas === 0, mesa = mesaDe(s.mesa), libres = s.mano.map((d, i) => ({ ...d, i })).filter(d => d.id && !d.candado);
  if (!libres.length) { mal('no tengo ningún dado que se pueda lanzar'); return false; }
  let elegidos, objetivo;
  if (Math.random() < +listo) { const m = mejorJugada(s); elegidos = m.dados; objetivo = m.objetivo; }
  else { elegidos = [...libres].sort(() => Math.random() - 0.5).slice(0, 1 + Math.floor(Math.random() * Math.min(MAX_TIRO, libres.length))); objetivo = alAzar(enPie(mesa)); }
  const paraContar = (g, caras) => g.map((d, i) => ({ palo: paloDe(d.base), cara: caras ? caras[i] : d.cara, menos: d.menos }));
  for (const d of elegidos) await tocar(d.i);
  const sinObjetivo = await est();
  if (sinObjetivo.objetivo < 0) debe(!sinObjetivo.activo && sinObjetivo.boton.includes('¿A cuál atacas?'), 'sin elegir combinación el botón deja lanzar', sinObjetivo.boton);
  await page.evaluate(g => window.__juego.apuntar(g), objetivo);
  const antes = await est(), previsto = await page.evaluate(() => window.__juego.prever());
  debe(antes.activo && antes.boton.startsWith(`Lanzar ${elegidos.length} dado`) && antes.objetivo === objetivo, 'con mis dados y mi combinación elegidos el botón no deja lanzar', antes.boton, antes.objetivo);
  const copia = masAlto(mesa, objetivo), esperado = jugadaAparte(paraContar(elegidos), { objetos, primera, copia, resta: s.fuerza.resta }), relanza = elegidos.some(d => d.cara === 'trebol') ? elegidos.map((d, i) => (floja(d.cara, tiene('pan')) ? i : -1)).filter(i => i >= 0) : [];
  {                                                                   // lo que el juego anuncia antes de lanzar: la fuerza y las combinaciones que caen seguro
    const t = JSON.parse(JSON.stringify(mesa)), r = asaltoAparte(t, objetivo, { total: esperado.total, calaveras: esperado.calaveras, poderes: poderesDe(elegidos.map(d => d.base)), escudos: esperado.escudos }, []), ultimo = r.golpes[r.golpes.length - 1];
    debe(previsto && previsto.total === esperado.total && igual(previsto.caen, r.rotas) && previsto.quiza === (r.rotas.length >= 2 && ultimo && !ultimo.rompe ? ultimo.grupo : -1) && previsto.duda === relanza.length > 0, 'lo que el juego prevé antes de lanzar no cuadra', previsto, esperado.total, r.rotas);
    if (!relanza.length) debe(antes.boton.includes(`fuerza ${esperado.total}`), 'el botón no anuncia la fuerza de mis dados', antes.boton, esperado.total);
  }
  await page.click('#lanzar');
  if (!await hasta(n => window.__juego.historia.filter(x => x.que === 'jugada').length > n || !document.getElementById('fin').hidden, 'a que se cuente mi jugada', await page.evaluate(() => window.__juego.historia.filter(x => x.que === 'jugada').length) - 0).then(async ok => ok && quieto())) return false;
  await duerme(150);
  const reg = await ultima('jugada'), d = await est();
  cuenta.jugadas++;
  if (!debe(reg && igual(reg.ids, elegidos.map(x => x.id)) && reg.objetivo === objetivo, 'no se lanzaron los dados que elegí, en el orden en que los elegí, contra la combinación que elegí', reg && reg.ids, elegidos.map(x => x.id), reg && reg.objetivo, objetivo)) return false;
  // lo que cayó
  debe(igual(reg.primeras, elegidos.map(x => x.cara)) && igual(reg.relanzados, relanza), 'los dados no salieron con lo que mostraban (o el trébol relanzó lo que no debía)', reg.primeras, reg.relanzados, relanza);
  debe(reg.finales.every((c, i) => (relanza.includes(i) ? elegidos[i].caras.includes(c) : c === elegidos[i].cara)) && reg.igual && igual(reg.cayo, reg.finales), 'un dado no cayó en lo que estaba decidido', reg.finales, reg.cayo);
  // la cuenta de mi jugada, con la calculadora aparte
  const comparar = (c, r, que, datos) => {
    const sale = { valores: r.valores, suma: r.suma, id: r.jugada ? r.jugada.id : null, bono: r.bono, veces: r.veces, galletas: r.galletas, resta: r.resta, total: r.total, triple: r.triple, monedas: r.monedas, calaveras: r.calaveras, escudos: r.escudos };
    return debe(igual(c, sale), que, datos, objetos, 'debe', c, 'sale', sale);
  };
  const c = jugadaAparte(paraContar(elegidos, reg.finales), { objetos, primera, copia, resta: s.fuerza.resta });
  comparar(c, reg.cuenta, 'la cuenta de mi jugada no cuadra', elegidos.map((x, i) => `${x.base}:${reg.finales[i]}${x.menos ? '−1' : ''}`));
  // EL ASALTO: mis poderes, el golpe, la de al lado y los dados de regalo, paso a paso
  // (de regalo pueden salir todos mis dados que no están ni en mi mano ni en su mesa: los del saco, los ya usados y, si hace falta, los de esta jugada)
  const vistos = reg.golpes.filter(g => g.regalo).map(g => g.regalo), disponibles = antes.corrida.dados.length - antes.mesa.grupos.flatMap(g => g.dados).filter(x => x.mio).length - (antes.mano.filter(x => x && !x.prestado).length - elegidos.filter(x => !x.prestado).length);
  let girosDeMas = poderesDe(elegidos.map(x => x.base)).includes('dulce') ? 1 : 0, monedasDeMas = c.monedas, frenaRegalo = false;
  const esp = asaltoAparte(mesa, objetivo, { total: c.total, calaveras: c.calaveras, poderes: poderesDe(elegidos.map(x => x.base)), escudos: c.escudos }, (n, j, t) => {
    const r = vistos[n];
    if (!r) return null;
    cuenta.regalos++;
    const toca = regaloAparte(n + 2), bases = r.dados.map(x => x.base), cambia = r.primeras.includes('trebol') ? r.primeras.map((x, i) => (floja(x, tiene('pan')) ? i : -1)).filter(i => i >= 0) : [];
    debe(r.dados.length === Math.min(toca, disponibles) && new Set(r.ids).size === r.ids.length, 'no salieron los dados de regalo que tocaban (o salió dos veces el mismo dado)', n, toca, disponibles, r.ids);
    debe(r.primeras.every((x, i) => r.dados[i].caras.includes(x)) && igual(r.relanzados, cambia) && r.finales.every((x, i) => (cambia.includes(i) ? r.dados[i].caras.includes(x) : x === r.primeras[i])) && igual(r.cayo, r.finales), 'un dado de regalo no cayó en lo que estaba decidido', r.primeras, r.finales, r.cayo);
    const cr = jugadaAparte(r.dados.map((x, i) => ({ palo: paloDe(x.base), cara: r.finales[i], menos: 0 })), { objetos, regalo: true, copia: masAlto(t, j) });
    comparar(cr, r.cuenta, 'la cuenta de unos dados de regalo no cuadra', r.dados.map((x, i) => `${x.base}:${r.finales[i]}`));
    if (bases.includes('dulce')) girosDeMas++;
    monedasDeMas += cr.monedas; frenaRegalo = frenaRegalo || cr.escudos > 0;
    return { total: cr.total, calaveras: cr.calaveras, poderes: poderesDe(bases), escudos: cr.escudos };
  });
  const salen = reg.golpes.map(g => ({ grupo: g.grupo, vale: g.vale, fuerza: g.fuerza, rompe: g.rompe, sobra: g.sobra, hechos: (g.poderes || []).map(x => ({ que: x.que, parado: !!x.parado })) }));
  debe(igual(salen, esp.golpes) && igual(reg.rotas, esp.rotas) && vistos.length === esp.usados, 'mi asalto no cuadra (los poderes, el golpe, lo que sobra o la de al lado)', s.mesa.grupos.map((g, i) => `${i}:${g.rota ? 'rota' : g.total}`), objetivo, c.total, 'debe', esp.golpes, 'sale', salen);
  debe(reg.combos === Math.max(0, esp.rotas.length - 1) && reg.giros === girosDeMas && reg.monedas === monedasDeMas && reg.frena === (esp.frena || frenaRegalo) && reg.limpia === esp.limpia, 'los combos, los giros, las monedas o el freno de mi jugada no cuadran', reg.combos, reg.giros, girosDeMas, reg.monedas, monedasDeMas, reg.frena);
  cuenta.rotas += esp.rotas.length; cuenta.combos += Math.max(0, esp.rotas.length - 1); if (!esp.rotas.length) cuenta.fallidas++;
  for (const g of esp.golpes) { cuenta.poderes += g.hechos.length; cuenta.parados += g.hechos.filter(x => x.parado).length; }
  // su segunda oportunidad: le rompí la última y pone otra
  let gano = esp.limpia && !esp.segunda;
  if (esp.segunda) {
    cuenta.segundas++;
    if (debe(reg.segunda && reg.segunda.grupo === mesa.grupos.length && reg.segunda.dados.length >= 3, 'con su segunda oportunidad no puso otra combinación', reg.segunda)) mesa.grupos.push({ rota: false, quemado: false, dados: reg.segunda.dados.map(dadoDeMesa) });
  } else debe(!reg.segunda, 'puso la combinación de su segunda oportunidad sin que le tocara', reg.segunda);
  debe(reg.gano === gano, 'la ronda no se ganó (o se ganó) cuando debía', esp.rotas, reg.gano);
  // lo que juega la rival después de mi jugada
  const quedan = s.jugadas - 1, plan = s.mesa.plan, n = s.mesa.objetos.includes('control') ? 2 : 1, suya = reg.suya;
  if (!gano && quedan > 0) {
    if (esp.frena || frenaRegalo) { cuenta.frenadas++; debe(suya && suya.que === 'frenada', 'mi escudo no frenó a la rival', suya); }
    else if (plan.que === 'refuerzo' && mesa.grupos[plan.grupo].rota) { cuenta.tardes++; debe(suya && suya.que === 'tarde', 'reforzó (o jugó otra cosa) después de que le rompí la combinación marcada', suya); }
    else if (tiene('extintor') && !s.usados.extintor) { cuenta.frenadas++; debe(suya && suya.que === 'apagado' && d.usados.extintor, 'mi extintor no apagó su primera jugada', suya); }
    else if (plan.que === 'refuerzo') {
      cuenta.refuerzos++;
      if (debe(suya && suya.que === 'refuerzo' && suya.grupo === plan.grupo && suya.dados.length === n && suya.dados.every(x => typeof x.vale === 'number' && x.vale > 0), `la rival no reforzó la combinación marcada con ${n} dado(s)`, suya)) {
        const antesVale = grupoAparte(mesa.grupos[plan.grupo], mesa.pase).total;
        for (const x of suya.dados) mesa.grupos[plan.grupo].dados.push(dadoDeMesa(x));
        debe(suya.antes === antesVale && suya.despues === grupoAparte(mesa.grupos[plan.grupo], mesa.pase).total, 'el refuerzo no le sumó a su combinación lo que debía', suya, antesVale);
      }
    } else {
      if (debe(suya && suya.que === 'negativo' && suya.caras.length === n && suya.caras.every(x => s.mesa.negativo.includes(x)), `la rival no lanzó ${n} dado(s) negativo(s) de los suyos`, suya, s.mesa.negativo)) negativosPendientes = suya.caras;
    }
  } else debe(!suya, 'la rival jugó cuando la ronda ya había terminado', suya);
  // cómo quedó su mesa
  debe(igual(d.mesa.grupos.map(g => [g.rota, g.quemado, g.dados.map(x => x.fuera)]), mesa.grupos.map(g => [!!g.rota, !!g.quemado, g.dados.map(x => !!x.fuera)])) && d.mesa.paraguas === !!mesa.paraguas && d.mesa.segunda === !!mesa.segunda, 'su mesa no quedó como debía después de mi jugada', d.mesa.grupos.map(g => [g.rota, g.dados.map(x => x.fuera)]), mesa.grupos.map(g => [!!g.rota, g.dados.map(x => !!x.fuera)]));
  debe(d.mesa.grupos.every((g, i) => g.total === grupoAparte(mesa.grupos[i], mesa.pase).total), 'lo que valen sus combinaciones después de mi jugada no cuadra', d.mesa.grupos.map(g => g.total), mesa.grupos.map(g => grupoAparte(g, mesa.pase).total));
  // cómo quedó lo mío
  const cobra = gano && s.corrida.ronda < RONDAS ? 4 + quedan + (tiene('jarra') ? 2 : 0) : 0;
  debe(d.corrida.monedas === s.corrida.monedas + monedasDeMas + cobra, 'mis monedas no son las que tocan después de la jugada', s.corrida.monedas, monedasDeMas, cobra, d.corrida.monedas);
  if (gano) {
    cuenta.ganadas++;
    if (s.corrida.ronda < RONDAS) debe(d.enTienda && d.corrida.ronda === s.corrida.ronda + 1, 'gané la ronda y no se abrió la tienda de la ronda siguiente', d.enTienda, d.corrida.ronda);
    else debe(d.fin && d.finTitulo === '¡Ganaste!', 'gané la última ronda y no salió «¡Ganaste!»', d.finTitulo);
  } else if (quedan === 0) debe(d.fin && d.finTitulo === 'Perdiste' && d.finTexto.includes(`Ronda ${s.corrida.ronda} de ${RONDAS}`), 'me quedé sin jugadas y no salió «Perdiste»', d.finTitulo, d.finTexto);
  else {
    debe(d.fase === 'elige' && d.jugadas === quedan && d.giros === s.giros + girosDeMas && d.combinadas === 0 && d.quedanCombinar === 1, 'después de mi jugada no me toca otra vez con una jugada menos (y con mi combinación de vuelta)', d.fase, d.jugadas, quedan, d.giros, d.combinadas);
    // mi mano se volvió a llenar (menos lo que se llevaron los dados negativos: un escudo gastado o un dado que sacó la equis)
    // (los sitios son 8, o más si me quedé con más dados; llegan los que quepan de los míos que no están ni en mi mano ni en su mesa)
    const seFueron = (await negativosDe(d.turno)).filter(r => r.res.escudo !== undefined || r.res.que === 'fuera').length;
    const quedaron = antes.mano.filter(Boolean).length - elegidos.length, mios = antes.mano.filter(x => x && !x.prestado).length - elegidos.filter(x => !x.prestado).length;
    const enSuMesa = d.mesa.grupos.flatMap(g => g.dados).filter(x => x.mio).length, llegan = Math.min(Math.max(MANO, quedaron) - quedaron, d.corrida.dados.length - enSuMesa - mios), tengo = d.mano.filter(Boolean).length;
    debe(tengo === quedaron + llegan - seFueron, 'mi mano no se volvió a llenar como debía', tengo, quedaron, llegan, seFueron);
    debe(!d.mano.some(x => x && x.candado) || negativosPendientes.includes('candado'), 'quedó un candado puesto de la jugada anterior');
  }
  return true;
}
// --- la tienda ---
async function tienda() {
  let s = await est();
  cuenta.tiendas++;
  const precio = (c, id) => Math.max(1, PRECIOS[id] - (c.objetos.includes('membresia') && id !== 'objeto-membresia' ? 1 : 0));
  const sirve = (c, id) => (id.startsWith('cara-') ? c.dados.some(x => libresDe(x) > 0) : id === 'tijera' ? c.dados.length > MIN_SACO : id === 'giro' ? c.giros < 4 : id === 'descarte' ? c.descartes < 4
    : id.startsWith('objeto-') ? !c.objetos.includes(id.slice(7)) && c.objetos.length < MAX_OBJETOS && (id !== 'objeto-rey' || c.dados.some(x => ladosDe(x.base) === 20)) : true);
  const revisarOfertas = (t, c, cuando) => {
    const o = t.ofertas.filter(Boolean), cabeObjeto = Object.keys(MIS_OBJETOS).some(x => sirve(c, 'objeto-' + x)), cabeCara = c.dados.some(x => libresDe(x) > 0);
    debe(t.ofertas.length === EN_TIENDA && new Set(o).size === o.length && o.every(id => PRECIOS[id] !== undefined && sirve(c, id)), `${cuando}: las ofertas no son 4 artículos distintos de la tienda que sirvan`, t.ofertas);
    if (o.length === EN_TIENDA && !(consulta.has('oferta') && cuenta.tiendas === 1 && cuando === 'al abrir')) debe(o[0].startsWith('normal-') && (!cabeObjeto || o[1].startsWith('objeto-')) && (!cabeCara || o[cabeObjeto ? 2 : 1].startsWith('cara-')), `${cuando}: las primeras ofertas no son un dado, un objeto y una cara`, o);
  };
  revisarOfertas(s.tienda, s.corrida, 'al abrir');
  // con cabeza compra con sentido: primero los objetos y las estrellas; después dados, si le quedan pocos
  const aprecio = (c, id) => (id.startsWith('objeto-') ? 60 : id === 'cara-estrella' ? 40 : id === 'cara-comodin' ? 25 : id.startsWith('normal-') ? (c.dados.length < 11 ? 35 : 5) : id === 'giro' || id === 'descarte' ? 20 : id.startsWith('cara-') ? 12 : id === 'tijera' ? 0 : 10);
  for (let paso = 0; paso < 8; paso++) {
    const c = s.corrida, ofertas = s.tienda.ofertas.map((id, i) => ({ id, i })).filter(x => x.id);
    for (const x of ofertas) debe(s.cartas[x.i].apagada === !(sirve(c, x.id) && c.monedas >= precio(c, x.id)), 'una oferta está apagada (o encendida) cuando no debe', x.id, c.monedas, precio(c, x.id));
    const puedo = ofertas.filter(x => sirve(c, x.id) && c.monedas >= precio(c, x.id)), azar = Math.random();
    if (!CABEZA && azar < 0.12 && c.objetos.length) {                  // vender un objeto: devuelve la mitad
      const o = alAzar(c.objetos);
      await page.click(`#tiendaObjetos [data-id="${o}"]`); await page.click('#vender'); await duerme(80);
      const d = await est(); cuenta.ventas++;
      debe(d.corrida.monedas === c.monedas + Math.floor(MIS_OBJETOS[o] / 2) && !d.corrida.objetos.includes(o) && d.corrida.objetos.length === c.objetos.length - 1, 'vender un objeto no devolvió la mitad (o no lo quitó)', o, c.monedas, d.corrida.monedas);
      s = d; continue;
    }
    if (!CABEZA && azar < 0.3 && c.monedas >= 1) {                     // cambiar las ofertas: cuesta 1
      await page.click('#otrasOfertas'); await duerme(80);
      const d = await est();
      debe(d.corrida.monedas === c.monedas - 1, 'cambiar las ofertas no costó 1 moneda', c.monedas, d.corrida.monedas);
      revisarOfertas(d.tienda, d.corrida, 'al cambiar las ofertas');
      s = d; continue;
    }
    const buenas = CABEZA ? puedo.filter(x => aprecio(c, x.id) > 0).sort((a, b) => aprecio(c, b.id) / precio(c, b.id) - aprecio(c, a.id) / precio(c, a.id)) : puedo;
    if (!buenas.length || (!CABEZA && azar > 0.9)) break;
    const x = CABEZA ? buenas[0] : alAzar(buenas), id = x.id, m = JSON.parse(JSON.stringify(c)), cuesta = precio(c, id);
    const pide = id.startsWith('cara-') ? m.dados.filter(y => libresDe(y) > 0) : id === 'tijera' ? m.dados : null;
    const k = pide ? (CABEZA && id.startsWith('cara-') ? [...pide].sort((a, b) => ladosDe(a.base) - ladosDe(b.base))[0] : CABEZA ? [...pide].sort((a, b) => ladosDe(a.base) - ladosDe(b.base))[0] : alAzar(pide)).k : null, dado = m.dados.find(y => y.k === k);
    // lo que debe hacer la compra, según el robot
    if (id.startsWith('cara-')) dado.caras = ponerAparte(dado.caras, id.slice(5));
    else if (id.startsWith('normal-')) m.dados.push({ k: m.n++, base: id.slice(7), caras: 'normal' });
    else if (id.startsWith('dado-')) m.dados.push({ k: m.n++, base: id.slice(5), caras: null });
    else if (id === 'tijera') m.dados.splice(m.dados.indexOf(dado), 1);
    else if (id.startsWith('objeto-')) m.objetos.push(id.slice(7));
    else m[{ giro: 'giros', descarte: 'descartes' }[id]]++;
    m.monedas -= cuesta;
    await page.click(`#ofertas .carta[data-i="${x.i}"]`);
    if (pide) await page.click(`#misDados .dadito[data-k="${k}"]`);
    await duerme(80);
    const d = await est(); cuenta.compras++;
    for (const y of d.corrida.dados) {
      const z = m.dados.find(w => w.k === y.k);
      if (z && z.caras === null) { debe(igual(ordenadas(new Set(y.caras)), ordenadas(ESPECIALES[y.base])), 'un dado especial comprado no trae sus caras', y); z.caras = y.caras; }
      if (z && z.caras === 'normal') { debe(igual(ordenadas(y.caras), ordenadas(CARAS_DE[ladosDe(y.base)])), 'un dado normal comprado no trae sus caras', y); z.caras = y.caras; }
    }
    debe(igual(sinReloj(d.corrida), sinReloj(m)), 'una compra no hizo lo suyo (o no cobró su precio)', id, k, 'debe', m, 'sale', d.corrida);
    debe(d.tienda.ofertas[x.i] === null, 'lo comprado sigue en oferta', id);
    s = d;
  }
  const antes = s.corrida;
  await page.click('#sigRonda');
  await quieto(); await duerme(150);
  const d = await est();
  debe(igual({ ...sinReloj(d.corrida), monedas: 0 }, { ...sinReloj(antes), monedas: 0 }) && d.corrida.monedas >= antes.monedas, 'al salir de la tienda cambió lo que llevo', antes, d.corrida);
}

// --- las partidas ---
await page.goto(url);
await page.waitForFunction(() => window.__juego && window.__listo, null, { timeout: 60000 });
let probadoElMenu = DIRECTO;
for (let p = 1; p <= +nPartidas; p++) {
  donde = `partida ${p}`;
  if (p === 1 && !DIRECTO) {
    const s = await est();
    debe(s.enPortada, 'el juego no abrió en la portada');
    await page.click('#jugar');
    debe(await page.evaluate(() => { const e = window.__juego.sonido.estado(); return !!e; }), 'el sonido no responde');
  }
  await quieto();
  cuenta.partidas++;
  for (let seguro = 0; seguro < 400; seguro++) {
    const s = await est();
    donde = `partida ${p}, ronda ${s.corrida.ronda}, jugada ${s.hechas + 1}`;
    if (s.fin) { llegadas.push(`${s.finTitulo} (${s.finTexto})`); debe(s.finTitulo === '¡Ganaste!' ? s.corrida.ronda === RONDAS : s.finTitulo === 'Perdiste', 'la pantalla del final no dice lo que pasó', s.finTitulo); break; }
    if (s.enTienda) { donde = `partida ${p}, tienda antes de la ronda ${s.corrida.ronda}`; await tienda(); continue; }
    // una vez, al empezar una ronda: salir al menú desde la pausa y continuar la partida
    if (!probadoElMenu && s.corrida.ronda >= 2 && s.hechas === 0) {
      probadoElMenu = true;
      await page.click('#pausa'); await page.click('#salir'); await duerme(300);
      const m = await page.evaluate(() => ({ portada: window.__juego.enPortada(), continuar: !document.getElementById('continuar').hidden, texto: document.getElementById('continuar').textContent, guardada: window.__juego.guardado() }));
      debe(m.portada && m.continuar && m.texto.includes(`Ronda ${s.corrida.ronda}`) && m.guardada && igual(sinReloj(m.guardada.corrida), sinReloj(s.corrida)), 'al salir al menú no quedó la partida para continuar', m.texto, m.guardada && m.guardada.corrida, s.corrida);
      await page.click('#continuar'); await quieto(); await duerme(200);
      const d = await est();
      debe(igual(sinReloj(d.corrida), sinReloj(s.corrida)) && d.hechas === 0 && d.fase === 'elige', 'al continuar no se volvió al principio de la misma ronda con lo mismo', d.corrida, s.corrida);
      continue;
    }
    if (!await jugada()) break;
  }
  if (p < +nPartidas) { const s = await est(); if (s.fin) { await page.click('#otraVez'); await quieto(); } else break; }
}
const sonido = await page.evaluate(() => { const s = window.__juego.sonido; return { pedidos: s.cuenta(), todos: s.efectos(), estado: s.estado() }; });
const sinPedir = sonido.todos.filter(e => !sonido.pedidos[e]);
console.log(`\nEl robot jugó ${cuenta.partidas} partidas: ${cuenta.rondas} rondas (${cuenta.ganadas} ganadas), ${cuenta.jugadas} jugadas (${cuenta.fallidas} no rompieron nada), ${cuenta.rotas} combinaciones rotas, ${cuenta.combos} combos con ${cuenta.regalos} tiros de regalo,`);
console.log(`  ${cuenta.poderes} poderes míos (${cuenta.parados} parados), ${cuenta.refuerzos} refuerzos, ${cuenta.negativos} dados negativos (${cuenta.escudos} parados por mi escudo, ${cuenta.candados} candados), ${cuenta.frenadas} frenadas, ${cuenta.tardes} veces rompí la marcada, ${cuenta.segundas} segundas oportunidades,`);
console.log(`  ${cuenta.fusiones} dados combinados, ${cuenta.giros} giros, ${cuenta.descartes} descartes, ${cuenta.mochis} cambios de la Señorita mochi, ${cuenta.tiendas} tiendas, ${cuenta.compras} compras y ${cuenta.ventas} ventas.`);
console.log(`  Cómo terminaron: ${llegadas.join(' · ') || '(sin terminar)'}`);
console.log(`  Sonido: ${Object.keys(sonido.pedidos).length} de ${sonido.todos.length} efectos pedidos${sinPedir.length ? ` (sin pedir: ${sinPedir.join(', ')})` : ''} · estado: ${JSON.stringify(sonido.estado)}`);
console.log(`  Errores de la página: ${errores.length}${errores.length ? '\n    ' + errores.slice(0, 6).join('\n    ') : ''}`);
console.log(fallos.length ? `  FALLOS: ${fallos.length}` : '  Sin fallos.');
await nav.close();
process.exit(fallos.length || errores.length ? 1 : 0);
