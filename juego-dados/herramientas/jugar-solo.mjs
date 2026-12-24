// Un robot juega PARTIDAS ENTERAS de «El reto» (10 rondas, con tienda) tocando dados y botones, y revisa cada cosa con
// su propia calculadora (calculadora-aparte.mjs, escrita aparte de las reglas del juego):
//   · el menú: que se abra la portada, que «Jugar» empiece desde cero, y que al salir al menú desde la pausa aparezca
//     «Continuar» y siga en la misma ronda, con las mismas monedas, los mismos dados y los mismos objetos;
//   · al empezar cada ronda: que mis dados sean los de la partida, que mis jugadas, giros y descartes sean los que
//     tocan, que la rival haya puesto solo dados que valen (entre 80 y 120 puntos en la ronda 1) y que traiga sus objetos;
//   · los dados de la rival: que haya uno dibujado por cada dado suyo y que cada uno muestre arriba la cara que le tocó;
//   · en cada jugada: que cada dado se lance con lo que mostraba y caiga en eso; que el trébol relance solo los flojos;
//     que la suma, el combo, la estrella y cada objeto (Calculabot, rey, sol, luna, pan, Par, Trío, Despertador, Trébol
//     de packs) den el total correcto; que la calavera, el ladrón y el fuego le hagan a su mesa lo que deben (y su
//     Paraguas y su Omamori, lo suyo); que la ronda se gane justo cuando mi total alcanza al suyo;
//   · la respuesta de la rival: que suelte 1 dado (2 con su Control) después de cada jugada que no la alcanza, salvo que
//     mi escudo o mi Extintor la frenen; y que con su Segunda oportunidad suelte 3 la primera vez que la alcanzo;
//   · GIRAR, DESCARTAR y la SEÑORITA MOCHI: que gasten lo que deben, cambien solo lo elegido y el saco no pierda dados;
//   · los dos totales de la pantalla: que digan siempre lo mismo que las cuentas;
//   · al ganar una ronda: que se cobren 4 monedas y 1 más por cada jugada que sobró (y 2 con la Jarra), y la tienda;
//   · LA TIENDA: que las ofertas sirvan de algo, que cada compra cobre su precio (con la Membresía, 1 menos) y haga
//     justo lo suyo, que vender un objeto devuelva la mitad y que cambiar las ofertas cueste 1 moneda;
//   · al perder: «Perdiste · Ronda N de 10»; al ganar la décima: «¡Ganaste!»;
//   · EL SONIDO: que la música arranque con el primer toque y qué efectos se pidieron.
// uso: node jugar-solo.mjs <url de la versión web> [partidas=3] [pausa=0] [listo=0.8]
//      Añade ?vel=6 a la dirección para ir más rápido. «listo» es la parte de las veces (de 0 a 1) que el robot lanza
//      su mejor jugada en vez de tocar al azar; con 1 juega «con cabeza»: además gira y descarta solo sus dados flojos,
//      como el jugador del laboratorio (sirve para comparar lo que mide el laboratorio con el juego de verdad).
//      Con ?ronda=7&monedas=12&compras=… empieza ahí (sin pasar por la portada).
import { createRequire } from 'node:module';
import { PRECIOS, MIS_OBJETOS, esCarta, valeAparte, jugadaAparte, totalDeMesaAparte, atacarAparte } from './calculadora-aparte.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const [url, nPartidas = '3', pausa = '0', listo = '0.8'] = process.argv.slice(2);
if (!url) { console.log('uso: node jugar-solo.mjs <url> [partidas] [pausa] [listo]'); process.exit(2); }
const consulta = new URL(url).searchParams, VEL = +consulta.get('vel') || 1, DIRECTO = ['jugar', 'ronda', 'compras', 'monedas', 'imo', 'pone', 'mano', 'caras'].some(k => consulta.has(k));
// --- lo que el robot sabe del juego, escrito aparte ---
const PALOS = ['picas', 'corazones', 'diamantes', 'treboles'], RONDAS = 10, TURNOS = 5, MAX_TIRO = 5, GALLETAS = 15, SEGUNDA = 3, EN_TIENDA = 4, MAX_OBJETOS = 5;
const CARTAS = { 1: ['A', 2, 'J', 5, 8, 'hueco'], 2: ['Q', 3, 9, 6, 'hueco', 'hueco'], 3: ['K', 4, 10, 7, 'hueco', 'hueco'] };      // las caras de cada dado de la baraja, en orden
const HABILIDADES = ['escudo', 'trebol', 'estrella', 'calavera', 'comodin'], pares = [2, 4, 6, 8, 10, 12];
const ESPECIALES = { espejo: ['espejo'], ladron: pares, dulce: pares, fuego: pares, critico: [...pares, 'rayo'], picante: [6, 8, 10, 12], doble: [4, 8, 12, 16] };
const DE_LA_RIVAL = ['mando', 'control', 'pase', 'omamori', 'paraguas', 'segunda'];
const CABEZA = +listo >= 1;      // «listo» = 1: el robot juega con cabeza (gira y descarta sus dados flojos y lanza siempre su mejor jugada), como el del laboratorio
const paloDe = base => PALOS.find(p => base.startsWith(p)) || null;
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sinReloj = c => { const { inicio, ...lleva } = c; return lleva; };      // lo que se lleva de una ronda a otra, sin la hora a la que empezó
const alAzar = l => l[Math.floor(Math.random() * l.length)];
const floja = (c, pan) => (c === 'hueco' ? !pan : esCarta(c) && valeAparte(c) <= 4);
// Un dado de la mesa de la rival, contado aparte: lo que vale, su carta y su palo (el comodín copia el más alto de su grupo).
function grupoDe(g) {
  const dados = g.dados.map(d => ({ ...d, vale: esCarta(d.cara) ? valeAparte(d.cara) : d.cara === 'rayo' ? 20 : null, rango: esCarta(d.cara) ? d.cara : d.cara === 'rayo' ? 20 : null, palo: esCarta(d.cara) ? paloDe(d.base) : null }));
  // un comodín suyo copió su dado más alto al caer en la mesa y se queda con eso aunque después ese dado se vaya (lo que copió lo dice el juego; al empezar la ronda se comprueba)
  for (let i = 0; i < dados.length; i++) if (dados[i].cara === 'comodin') { dados[i].vale = g.dados[i].vale; dados[i].rango = g.dados[i].rango; dados[i].palo = g.dados[i].palo; }
  return { ...g, dados };
}
const mesaDe = m => ({ grupos: m.grupos.map(grupoDe), pase: m.pase, paraguas: m.paraguas, segunda: m.segunda });

const fallos = [], cuenta = { partidas: 0, rondas: 0, jugadas: 0, tiendas: 0, compras: 0, ventas: 0, giros: 0, descartes: 0, mochis: 0, ganadas: 0, ataques: 0, respuestas: 0, frenadas: 0, segundas: 0 }, llegadas = [];
let donde = '';
const mal = (que, ...datos) => { fallos.push(`${donde} · ${que}`); if (fallos.length <= 25) console.log('  ✗', donde, '·', que, ...datos.map(x => (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 420))); };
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
  const dado = d => (d ? { id: d.id, tipo: d.tipo, cara: d.cara, menos: d.menos || 0, prestado: !!d.prestado, ...j.dado(d.tipo) } : null);
  return {
    fase: j.st.fase, turno: j.st.turno, jugadas: j.st.jugadas, tope: j.st.tope, hechas: j.st.hechas, usados: { ...j.st.usados }, total: j.total(),
    mano: yo ? yo.mano.map(dado) : [], saco: yo ? j.saco() : null, giros: yo ? yo.giros : 0, descartes: yo ? yo.descartes : 0, marcados: yo ? yo.mano.filter(d => d && d.menos).length : 0,
    mesa: j.mesa(), corrida: j.corrida(), enTienda: j.enTienda(), enPortada: j.enPortada(), fin: !$('fin').hidden, finTitulo: $('finTitulo').textContent, finTexto: $('finTexto').textContent,
    nHistoria: j.historia.length, tienda: j.tienda(), boton: $('lanzar').textContent, activo: !$('lanzar').disabled, pips: [...$('misJugadas').children].filter(c => !c.classList.contains('gastada')).length,
    monedasVistas: +$('misMonedas').textContent, misObjetos: [...$('misObjetos').children].map(b => b.dataset.id), susObjetos: [...$('susObjetos').children].map(b => b.dataset.id),
    cartas: [...document.querySelectorAll('#ofertas .carta')].map(c => ({ id: c.dataset.id || null, apagada: !!c.disabled })),
  };
});
const ultima = que => page.evaluate(q => { const h = window.__juego.historia.filter(x => x.que === q); return h.length ? JSON.parse(JSON.stringify(h[h.length - 1])) : null; }, que);
async function hasta(cond, que, ms = 90000) {
  try { await page.waitForFunction(cond, null, { timeout: ms, polling: 50 }); return true; } catch (e) { mal('SE QUEDÓ ESPERANDO: ' + que); return false; }
}
const quieto = () => hasta(() => { const j = window.__juego; return j.st.fase === 'elige' || j.enTienda() || !document.getElementById('fin').hidden; }, 'a que me toque, se abra la tienda o termine la partida');

// --- al empezar una ronda ---
function revisarRonda(s) {
  const c = s.corrida, tiene = o => c.objetos.includes(o), forzada = cuenta.rondas === 0 && (consulta.has('imo') || consulta.has('pone'));
  debe(s.jugadas === TURNOS + (tiene('reloj') ? 1 : 0) && s.tope === s.jugadas && s.pips === s.jugadas, 'no empiezo la ronda con mis jugadas', s.jugadas, s.tope, s.pips);
  debe(s.giros === c.giros && s.descartes === c.descartes, 'no empiezo la ronda con mis giros y mis descartes', s.giros, s.descartes);
  debe(s.total.yo === (tiene('galletas') ? GALLETAS : 0), 'mi total no empieza en 0 (o en 15 con las galletas)', s.total);
  debe(s.saco.todos === c.dados.length && s.mano.filter(Boolean).length === Math.min(c.mano, c.dados.length), 'mi mano o mi saco no son los de la partida', s.saco, s.mano.length);
  debe(igual(s.misObjetos, c.objetos) && igual(s.susObjetos, s.mesa.objetos), 'los objetos que se ven no son los que hay', s.misObjetos, s.susObjetos, s.mesa.objetos);
  const m = s.mesa, caras = m.grupos.flatMap(g => g.dados.map(d => d.cara));
  debe(m.grupos.every(g => g.dados.length === 3 && !g.extra) && caras.every(x => esCarta(x) || ['rayo', 'estrella', 'comodin'].includes(x)), 'la rival puso en la mesa algo que no es un grupo de 3 dados que valen', caras);
  debe(m.objetos.every(o => DE_LA_RIVAL.includes(o)) && new Set(m.objetos).size === m.objetos.length, 'los objetos de la rival no son de los suyos', m.objetos);
  for (const g of m.grupos) for (const x of g.dados) if (x.cara === 'comodin') { const otros = g.dados.filter(y => esCarta(y.cara) || y.cara === 'rayo').map(y => (y.cara === 'rayo' ? 20 : valeAparte(y.cara))); debe(x.vale === (otros.length ? Math.max(...otros) : 10), 'un comodín de la rival no copió su dado más alto', g.dados); }
  if (!forzada) {
    debe(c.ronda >= 3 ? m.objetos.includes('mando') : m.objetos.length === 0, 'la rival no trae los objetos de su nivel', c.ronda, m.objetos);
    if (c.ronda === 1) debe(s.total.rival >= 80 && s.total.rival <= 120, 'en la ronda 1 la rival no puso entre 80 y 120 puntos', s.total.rival);
  }
  debe(m.grupos.flatMap(g => g.dados).filter(d => d.protegido).length === (m.objetos.includes('omamori') ? 1 : 0) && m.paraguas === m.objetos.includes('paraguas') && m.segunda === m.objetos.includes('segunda') && m.pase === m.objetos.includes('pase'), 'los objetos de la rival no están puestos en su mesa', m.objetos);
}
// --- cada vez que me toca ---
function revisarMesa(s, cuando) {
  const c = s.corrida, m = s.mesa, enPie = m.grupos.flatMap(g => g.dados).filter(d => !d.fuera).length;
  debe(s.total.visto.yo === s.total.yo && s.total.visto.rival === s.total.rival, `${cuando}: los totales de la pantalla no son los de la cuenta`, s.total);
  debe(s.total.rival === totalDeMesaAparte(mesaDe(m)), `${cuando}: el total de la rival no es lo que suman sus dados`, s.total.rival, totalDeMesaAparte(mesaDe(m)));
  debe(m.dibujados === enPie, `${cuando}: no hay un dado dibujado por cada dado de la rival`, m.dibujados, enPie);
  debe(m.malCaidos === 0, `${cuando}: un dado de la rival no muestra arriba la cara que le tocó`, m.malCaidos);
  for (const d of s.mano.filter(Boolean)) debe(d.caras.includes(d.cara), `${cuando}: un dado de mi mano muestra una cara que no tiene`, d);
  const mios = s.mano.filter(d => d && !d.prestado).length, dados = m.grupos.flatMap(g => g.dados).filter(d => d.mio).length;
  debe(s.saco.dentro + s.saco.usados + mios + dados === c.dados.length, `${cuando}: en el saco, la mano y la mesa no están todos mis dados`, s.saco, mios, dados, c.dados.length);
  // la marca «−1»: un solo dado al empezar la jugada (si después ese dado se descarta o se cambia, la marca se va con él)
  debe(m.objetos.includes('mando') ? (cuando === 'al tocarme' ? s.marcados === 1 : s.marcados <= 1) : s.marcados === 0, `${cuando}: la marca «−1» no está en un solo dado (o está sin el Mando)`, s.marcados);
  debe(s.pips === s.jugadas && s.monedasVistas === c.monedas, `${cuando}: mis jugadas o mis monedas no se ven bien`, s.pips, s.jugadas, s.monedasVistas, c.monedas);
}
const tocar = i => page.evaluate(k => window.__juego.tocar(k), i);

// --- la Señorita mochi ---
async function usarMochi(s) {
  const suyos = s.mesa.grupos.flatMap((g, i) => g.dados.map((d, k) => ({ g: i, k, ...d }))).filter(d => !d.fuera && !d.protegido && !d.mio && typeof d.vale === 'number').sort((a, b) => b.vale - a.vale);
  if (suyos.length < 2) return s;
  const mano = s.mano.map((d, i) => ({ ...d, i })).filter(d => d.id), mio = [...mano].sort((a, b) => (esCarta(a.cara) ? valeAparte(a.cara) : 0) - (esCarta(b.cara) ? valeAparte(b.cara) : 0))[0], elegidos = CABEZA || Math.random() < 0.6 ? suyos.slice(0, 2) : [alAzar(suyos), null];
  if (!elegidos[1]) elegidos[1] = alAzar(suyos.filter(x => x !== elegidos[0]));
  await page.click('#misObjetos [data-id="mochi"]');
  debe((await est()).fase === 'mochi', 'la Señorita mochi no se puso en marcha');
  await tocar(mio.i);
  for (const x of elegidos) await page.evaluate(([g, k]) => window.__juego.tocarRival(g, k), [x.g, x.k]);
  const listo = await est();
  if (!debe(listo.boton.startsWith('Cambiar') && listo.activo, 'con 1 dado mío y 2 suyos elegidos no se puede cambiar', listo.boton)) return listo;
  await page.click('#lanzar');
  await hasta(() => window.__juego.st.fase === 'elige', 'a que termine el cambio de la Señorita mochi');
  await duerme(200);
  const d = await est(), reg = await ultima('mochi');
  cuenta.mochis++;
  debe(d.usados.mochi && reg && reg.mio.id === mio.id, 'la Señorita mochi no quedó gastada (o no apuntó el cambio)', reg);
  if (reg && reg.parado) {
    debe(s.mesa.paraguas && !d.mesa.paraguas && d.mesa.gastados.paraguas && d.total.rival === s.total.rival && igual(d.mano.map(x => x && x.id), s.mano.map(x => x && x.id)), 'el paraguas no paró a la Señorita mochi como debe', d.total, s.total);
  } else if (reg) {
    const [a, b] = elegidos, enA = d.mesa.grupos[a.g].dados[a.k], enB = d.mesa.grupos[b.g].dados[b.k], prestados = d.mano.filter(x => x && x.prestado);
    debe(enA.mio && enA.cara === mio.cara && enB.fuera, 'mi dado no ocupó el sitio del suyo (o el segundo no salió de su mesa)', enA, enB);
    debe(prestados.length === s.mano.filter(x => x && x.prestado).length + 2 && igual(prestados.slice(-2).map(x => x.cara).sort(), [a.cara, b.cara].sort()) && d.mano.filter(Boolean).length === mano.length + 1, 'sus dos dados no llegaron a mi mano con lo que mostraban', prestados.map(x => x.cara), [a.cara, b.cara]);
  }
  revisarMesa(d, 'tras la Señorita mochi');
  return d;
}
// --- girar o descartar unos dados ---
async function cambiarDados(s, que, todosLosFlojos = false) {
  const mano = s.mano.map((d, i) => ({ ...d, i })).filter(d => d.id), flojos = mano.filter(d => floja(d.cara, s.corrida.objetos.includes('pan')));
  const elegidos = todosLosFlojos ? flojos : (flojos.length && Math.random() < 0.8 ? flojos : mano.filter(() => Math.random() < 0.4)).slice(0, 1 + Math.floor(Math.random() * 5));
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
// --- una jugada: elegir, lanzar y revisar todo lo que pasó ---
async function jugada() {
  let s = await est();
  if (s.hechas === 0 && s.turno === 1) { revisarRonda(s); cuenta.rondas++; }
  revisarMesa(s, 'al tocarme');
  const tiene = o => s.corrida.objetos.includes(o);
  if (tiene('mochi') && !s.usados.mochi && (CABEZA || Math.random() < 0.7)) s = await usarMochi(s);
  if (CABEZA) {
    // con cabeza (como el jugador «con cabeza» del laboratorio): gira o descarta sus dados flojos si tiene dos o más, o uno si le sobran cambios
    for (let i = 0; i < 6; i++) {
      const flojos = s.mano.filter(d => d && floja(d.cara, tiene('pan'))).length, minimo = s.giros + s.descartes >= s.jugadas ? 1 : 2;
      if (flojos >= minimo && s.giros > 0) s = await cambiarDados(s, 'girar', true);
      else if (flojos >= minimo && s.descartes > 0 && s.saco.dentro > 0) s = await cambiarDados(s, 'descartar', true);
      else break;
    }
  } else for (let i = 0; i < 2; i++) {
    if (s.giros > 0 && Math.random() < 0.3) s = await cambiarDados(s, 'girar');
    if (s.descartes > 0 && s.saco.dentro > 0 && Math.random() < 0.25) s = await cambiarDados(s, 'descartar');
  }
  // qué dados lanzo y en qué orden: casi siempre mi mejor jugada (el dado que más vale, primero); a veces, al azar
  const objetos = s.corrida.objetos, primera = s.hechas === 0, mesa = mesaDe(s.mesa), copia = Math.max(0, ...mesa.grupos.flatMap(g => g.dados).filter(d => !d.fuera && d.vale !== null).map(d => d.vale));
  const mano = s.mano.map((d, i) => ({ ...d, i })).filter(d => d.id), paraContar = g => g.map(d => ({ palo: paloDe(d.base), cara: d.cara, menos: d.menos }));
  let elegidos;
  if (Math.random() < +listo) {
    const valor = d => { const v = jugadaAparte(paraContar([d]), objetos.filter(o => o !== 'calculabot'), false, copia).valores[0]; return typeof v === 'number' ? v : -1; };
    let mejor = -1;
    for (let m = 1; m < (1 << mano.length); m++) {
      const g = mano.filter((_, i) => m & (1 << i)).sort((a, b) => valor(b) - valor(a));
      if (g.length > MAX_TIRO) continue;
      const t = jugadaAparte(paraContar(g), objetos, primera, copia).total + g.length * 0.01 + g.filter(d => ['calavera', 'escudo'].includes(d.cara) || ['ladron', 'fuego'].includes(d.base)).length * 6;
      if (t > mejor) { mejor = t; elegidos = g; }
    }
  } else elegidos = [...mano].sort(() => Math.random() - 0.5).slice(0, 1 + Math.floor(Math.random() * Math.min(MAX_TIRO, mano.length)));
  for (const d of elegidos) await tocar(d.i);
  const antes = await est();
  debe(antes.activo && antes.boton.startsWith(`Lanzar ${elegidos.length} dado`), 'con mis dados elegidos el botón no deja lanzar', antes.boton);
  const esperado = jugadaAparte(paraContar(elegidos), objetos, primera, copia), relanza = elegidos.some(d => d.cara === 'trebol') ? elegidos.map((d, i) => (floja(d.cara, tiene('pan')) ? i : -1)).filter(i => i >= 0) : [];
  if (!relanza.length) debe(antes.boton.includes(`suman ${esperado.total}`), 'el botón no anuncia lo que suman mis dados', antes.boton, esperado.total);
  await page.click('#lanzar');
  if (!await hasta(n => window.__juego.historia.filter(x => x.que === 'jugada').length > n || !document.getElementById('fin').hidden, 'a que se cuente mi jugada', 90000).then(async ok => ok && quieto())) return false;
  await duerme(150);
  const reg = await ultima('jugada'), d = await est();
  cuenta.jugadas++;
  if (!debe(reg && igual(reg.ids, elegidos.map(x => x.id)), 'no se lanzaron los dados que elegí, en el orden en que los elegí', reg && reg.ids, elegidos.map(x => x.id))) return false;
  // lo que cayó
  debe(igual(reg.primeras, elegidos.map(x => x.cara)) && igual(reg.relanzados, relanza), 'los dados no salieron con lo que mostraban (o el trébol relanzó lo que no debía)', reg.primeras, reg.relanzados, relanza);
  debe(reg.finales.every((c, i) => (relanza.includes(i) ? elegidos[i].caras.includes(c) : c === elegidos[i].cara)) && reg.igual && igual(reg.cayo, reg.finales), 'un dado no cayó en lo que estaba decidido', reg.finales, reg.cayo);
  // la cuenta de mi jugada, con la calculadora aparte
  const c = jugadaAparte(elegidos.map((x, i) => ({ palo: paloDe(x.base), cara: reg.finales[i], menos: x.menos })), objetos, primera, copia), r = reg.cuenta;
  const sale = { valores: r.valores, suma: r.suma, id: r.jugada ? r.jugada.id : null, bono: r.bono, veces: r.veces, total: r.total, triple: r.triple, monedas: r.monedas, calaveras: r.calaveras, escudos: r.escudos };
  debe(igual(c, sale), 'la cuenta de mi jugada no cuadra', elegidos.map((x, i) => `${x.base}:${reg.finales[i]}${x.menos ? '−1' : ''}`), objetos, 'debe', c, 'sale', sale);
  debe(reg.visto === s.total.yo + c.total && reg.antes.yo === s.total.yo, 'mi total en la pantalla no subió lo que valió la jugada', reg.visto, s.total.yo, c.total);
  // mis poderes sobre su mesa
  const poderes = [...new Set(elegidos.map(x => x.base).filter(b => ['ladron', 'fuego', 'dulce'].includes(b)))], at = atacarAparte(mesa, c.calaveras, poderes);
  debe(igual(reg.pasos.map(x => ({ que: x.que, parado: !!x.parado })), at.hechos) && reg.robado === at.robado && reg.giros === (poderes.includes('dulce') ? 1 : 0), 'mis poderes no le hicieron a su mesa lo que debían', reg.pasos, at);
  cuenta.ataques += at.hechos.length;
  let mio = s.total.yo + c.total + at.robado, suyo = totalDeMesaAparte(mesa);
  const suelta = l => l.reduce((n, x) => n + x.vale, 0), bien = l => l.every(x => typeof x.vale === 'number' && x.vale > 0);
  if (mesa.segunda && mio >= suyo) { cuenta.segundas++; if (debe(reg.segunda && reg.segunda.length === SEGUNDA && bien(reg.segunda), 'con su segunda oportunidad no soltó 3 dados', reg.segunda)) suyo += suelta(reg.segunda); }
  else debe(!reg.segunda, 'soltó los dados de su segunda oportunidad sin que le tocara', reg.segunda);
  const gano = mio >= suyo, quedan = s.jugadas - 1;
  debe(reg.gano === gano, 'la ronda no se ganó (o se ganó) cuando debía', mio, suyo, reg.gano);
  if (!gano && quedan > 0) {
    if (c.escudos > 0) { cuenta.frenadas++; debe(reg.frena && !reg.respuesta && !reg.apagado, 'mi escudo no frenó a la rival', reg.respuesta); }
    else if (tiene('extintor') && !s.usados.extintor) { cuenta.frenadas++; debe(reg.apagado && !reg.respuesta && d.usados.extintor, 'mi extintor no apagó su primer dado', reg.respuesta); }
    else { cuenta.respuestas++; const n = s.mesa.objetos.includes('control') ? 2 : 1; if (debe(reg.respuesta && reg.respuesta.length === n && bien(reg.respuesta), `la rival no soltó ${n} dado(s) después de mi jugada`, reg.respuesta)) suyo += suelta(reg.respuesta); }
  } else debe(!reg.respuesta && !reg.apagado, 'la rival respondió cuando la ronda ya había terminado', reg.respuesta);
  debe(igual(reg.total, { yo: mio, rival: suyo }) && d.total.yo === mio && d.total.rival === suyo, 'los totales después de mi jugada no cuadran', reg.total, { yo: mio, rival: suyo }, d.total);
  // cómo quedó todo
  const cobra = gano && s.corrida.ronda < RONDAS ? 4 + quedan + (tiene('jarra') ? 2 : 0) : 0;
  debe(d.corrida.monedas === s.corrida.monedas + c.monedas + cobra, 'mis monedas no son las que tocan después de la jugada', s.corrida.monedas, c.monedas, cobra, d.corrida.monedas);
  if (gano) {
    cuenta.ganadas++;
    if (s.corrida.ronda < RONDAS) debe(d.enTienda && d.corrida.ronda === s.corrida.ronda + 1, 'gané la ronda y no se abrió la tienda de la ronda siguiente', d.enTienda, d.corrida.ronda);
    else debe(d.fin && d.finTitulo === '¡Ganaste!', 'gané la última ronda y no salió «¡Ganaste!»', d.finTitulo);
  } else if (quedan === 0) debe(d.fin && d.finTitulo === 'Perdiste' && d.finTexto.includes(`Ronda ${s.corrida.ronda} de ${RONDAS}`), 'me quedé sin jugadas y no salió «Perdiste»', d.finTitulo, d.finTexto);
  else {
    debe(d.fase === 'elige' && d.jugadas === quedan && d.giros === s.giros + (poderes.includes('dulce') ? 1 : 0), 'después de mi jugada no me toca otra vez con una jugada menos', d.fase, d.jugadas, quedan);
    debe(d.mano.filter(Boolean).length === Math.min(Math.max(s.corrida.mano, mano.length - elegidos.length), mano.length - elegidos.length + d.saco.dentro + d.mano.filter(x => x && !x.prestado).length - mano.filter(x => !x.prestado && !elegidos.includes(x)).length), 'mi mano no se volvió a llenar', d.mano.filter(Boolean).length);
  }
  return true;
}
// --- la tienda ---
const huecos = x => x.caras.filter(c => c === 'hueco').length;
async function tienda() {
  let s = await est();
  cuenta.tiendas++;
  const precio = (c, id) => Math.max(1, PRECIOS[id] - (c.objetos.includes('membresia') && id !== 'objeto-membresia' ? 1 : 0));
  const revisarOfertas = (t, c, cuando) => {
    const o = t.ofertas.filter(Boolean), hayHueco = c.dados.some(x => huecos(x) > 0);
    debe(t.ofertas.length === EN_TIENDA && new Set(o).size === o.length && o.every(id => PRECIOS[id] !== undefined), `${cuando}: las ofertas no son 4 artículos distintos de la tienda`, t.ofertas);
    if (o.length === EN_TIENDA) debe((!hayHueco || o[0].startsWith('cara-')) && (c.objetos.length >= MAX_OBJETOS || o[hayHueco ? 1 : 0].startsWith('objeto-')), `${cuando}: la primera oferta no es una cara (o la segunda no es un objeto)`, o);
  };
  revisarOfertas(s.tienda, s.corrida, 'al abrir');
  for (let paso = 0; paso < 7; paso++) {
    const c = s.corrida, ofertas = s.tienda.ofertas.map((id, i) => ({ id, i })).filter(x => x.id);
    const sirve = id => (id.startsWith('cara-') ? c.dados.some(x => huecos(x) > 0) : id === 'tijera' ? c.dados.length > 8 : id === 'giro' ? c.giros < 4 : id === 'descarte' ? c.descartes < 4 : id === 'mano' ? c.mano < 6 : id.startsWith('objeto-') ? !c.objetos.includes(id.slice(7)) && c.objetos.length < MAX_OBJETOS : true);
    for (const x of ofertas) debe(s.cartas[x.i].apagada === !(sirve(x.id) && c.monedas >= precio(c, x.id)), 'una oferta está apagada (o encendida) cuando no debe', x.id, c.monedas, precio(c, x.id));
    const puedo = ofertas.filter(x => sirve(x.id) && c.monedas >= precio(c, x.id)), azar = Math.random();
    if (azar < 0.12 && c.objetos.length) {                             // vender un objeto: devuelve la mitad
      const o = alAzar(c.objetos);
      await page.click(`#tiendaObjetos [data-id="${o}"]`); await page.click('#vender'); await duerme(80);
      const d = await est(); cuenta.ventas++;
      debe(d.corrida.monedas === c.monedas + Math.floor(MIS_OBJETOS[o] / 2) && !d.corrida.objetos.includes(o) && d.corrida.objetos.length === c.objetos.length - 1, 'vender un objeto no devolvió la mitad (o no lo quitó)', o, c.monedas, d.corrida.monedas);
      s = d; continue;
    }
    if (azar < 0.3 && c.monedas >= 1) {                                // cambiar las ofertas: cuesta 1
      await page.click('#otrasOfertas'); await duerme(80);
      const d = await est();
      debe(d.corrida.monedas === c.monedas - 1, 'cambiar las ofertas no costó 1 moneda', c.monedas, d.corrida.monedas);
      revisarOfertas(d.tienda, d.corrida, 'al cambiar las ofertas');
      s = d; continue;
    }
    if (!puedo.length || azar > 0.9) break;
    const x = alAzar(puedo), id = x.id, m = JSON.parse(JSON.stringify(c)), cuesta = precio(c, id);
    const pide = id.startsWith('cara-') ? m.dados.filter(y => huecos(y) > 0) : id === 'duplicador' || id === 'tijera' ? m.dados : null, k = pide ? alAzar(pide).k : null, dado = m.dados.find(y => y.k === k);
    // lo que debe hacer la compra, según el robot
    if (id.startsWith('cara-')) dado.caras[dado.caras.indexOf('hueco')] = id.slice(5);
    else if (id.startsWith('dado-')) m.dados.push({ k: m.n++, base: id.slice(5), caras: null });
    else if (id === 'duplicador') m.dados.push({ k: m.n++, base: dado.base, caras: [...dado.caras] });
    else if (id === 'tijera') m.dados.splice(m.dados.indexOf(dado), 1);
    else if (id.startsWith('objeto-')) m.objetos.push(id.slice(7));
    else m[{ giro: 'giros', descarte: 'descartes', mano: 'mano' }[id]]++;
    m.monedas -= cuesta;
    await page.click(`#ofertas .carta[data-i="${x.i}"]`);
    if (pide) await page.click(`#misDados .dadito[data-k="${k}"]`);
    await duerme(80);
    const d = await est(); cuenta.compras++;
    for (const y of d.corrida.dados) { const z = m.dados.find(w => w.k === y.k); if (z && z.caras === null) { debe(igual([...new Set(y.caras)].map(String).sort(), ESPECIALES[y.base].map(String).sort()), 'un dado comprado no trae sus caras', y); z.caras = y.caras; } }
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
      cuenta.rondas--;                                                // esa ronda se vuelve a empezar
      continue;
    }
    if (!await jugada()) break;
  }
  if (p < +nPartidas) { const s = await est(); if (s.fin) { await page.click('#otraVez'); await quieto(); } else break; }
}
const sonido = await page.evaluate(() => { const s = window.__juego.sonido; return { pedidos: s.cuenta(), todos: s.efectos(), estado: s.estado() }; });
const sinPedir = sonido.todos.filter(e => !sonido.pedidos[e]);
console.log(`\nEl robot jugó ${cuenta.partidas} partidas: ${cuenta.rondas} rondas (${cuenta.ganadas} ganadas), ${cuenta.jugadas} jugadas, ${cuenta.respuestas} respuestas de la rival, ${cuenta.frenadas} frenadas, ${cuenta.segundas} segundas oportunidades, ${cuenta.ataques} ataques míos,`);
console.log(`  ${cuenta.giros} giros, ${cuenta.descartes} descartes, ${cuenta.mochis} cambios de la Señorita mochi, ${cuenta.tiendas} tiendas, ${cuenta.compras} compras y ${cuenta.ventas} ventas.`);
console.log(`  Cómo terminaron: ${llegadas.join(' · ') || '(sin terminar)'}`);
console.log(`  Sonido: ${Object.keys(sonido.pedidos).length} de ${sonido.todos.length} efectos pedidos${sinPedir.length ? ` (sin pedir: ${sinPedir.join(', ')})` : ''} · estado: ${JSON.stringify(sonido.estado)}`);
console.log(`  Errores de la página: ${errores.length}${errores.length ? '\n    ' + errores.slice(0, 6).join('\n    ') : ''}`);
console.log(fallos.length ? `  FALLOS: ${fallos.length}` : '  Sin fallos.');
await nav.close();
process.exit(fallos.length || errores.length ? 1 : 0);
