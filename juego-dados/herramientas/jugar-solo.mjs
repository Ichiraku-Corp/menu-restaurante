// Un robot juega PARTIDAS ENTERAS de «El duelo» (9 rondas, con premio y tienda) tocando dados y botones, y revisa cada
// cosa con su propia calculadora (calculadora-aparte.mjs, escrita aparte de las reglas del juego):
//   · al empezar cada ronda: que mis dados sean los de la partida, que mis jugadas, mis vueltas y mi mano sean las que
//     tocan, que el cuadro de la rival tenga 5 casillas con lo que le cabe, que cada etiqueta diga su defensa y que cada
//     dado suyo muestre arriba la cara que le tocó;
//   · en cada jugada: que baje la casilla que toca; que cada dado se lance con lo que mostraba y caiga en eso; que la
//     suma, el combo, lo que multiplica y cada objeto den la fuerza correcta (y que el botón y la barra de vida lo
//     anuncien antes); que mis poderes le hagan a la casilla lo que deben; que el daño sea mi fuerza menos su defensa (la
//     mitad con su escudo); que la vida que se ve sea la de las reglas; y que el oro y las vueltas cuadren;
//   · MI SACO: que lo lanzado no vuelva en la misma ronda, y que no se pierda ni aparezca ningún dado;
//   · DAR LA VUELTA: que gaste 1 vuelta, que solo cambien los dados elegidos (y a una cara que sí tengan), que el botón
//     elija solo las caras vacías cuando no hay nada elegido, y que sin vueltas no se pueda;
//   · LOS DADOS NEGATIVOS: que un escudo de mi mano los pare (y se gaste), y si no, que pongan el candado, bajen mi dado
//     más alto o saquen un dado, como dice cada uno; que un dado con candado no se pueda lanzar;
//   · las FICHAS y la SEÑORITA MOCHI: que gasten lo que deben y hagan justo lo suyo (la rosa y la mochi: un dado muestra
//     su cara más alta);
//   · LA ÚLTIMA JUGADA: que se note (y la música apriete) solo cuando me queda una jugada y a la rival le queda vida;
//   · al ganar una ronda: el resumen y que se cobre lo acordado (4 de oro, 8 con la jefa, 1 por cada jugada que sobró…);
//   · EL PREMIO DE LOS TRES: que cada uno pida sus dados y dé lo que ofrecía, y que el saco no baje de 12;
//   · LA TIENDA: que cada compra cobre su precio (con la Membresía, 1 menos) y haga justo lo suyo (una habilidad ocupa 3
//     caras vacías del dado), que vender devuelva lo acordado y que cambiar las ofertas cueste 1 de oro;
//   · GUARDAR Y CONTINUAR: a veces cierra el juego y vuelve a entrar con «Continuar»: tiene que volver al mismo sitio (la
//     ronda, el premio o la tienda), con lo mismo que llevaba, las mismas ofertas y la misma ronda (el mismo cuadro y la
//     misma mano: salir y entrar no cambia la suerte);
//   · al perder: que diga por qué (le quedó vida, o me quedé sin dados); al ganar la novena: «¡Ganaste!»;
//   · LOS LOGROS, el récord, y EL SONIDO: qué efectos se pidieron y que la música se tense cuando toca.
// uso: node jugar-solo.mjs <url de la versión web> [partidas=3] [listo=0.85] [cuidado=0.7] [recargas=0.12]
//      Añade ?vel=6 a la dirección para ir más rápido. «listo»: la parte de las veces (de 0 a 1) que el robot lanza su
//      mejor jugada en vez de tocar al azar. «cuidado»: la parte de las partidas en las que cuida sus dados (así llega
//      lejos; en las demás prueba de todo, y suele quedarse sin dados). «recargas»: la parte de las veces que cierra el
//      juego y continúa. Con ?ronda=7&monedas=12&compras=… la primera partida empieza ahí. Con PARAR=1 se detiene en
//      el primer fallo.
import { createRequire } from 'node:module';
import { PRECIOS, MIS_OBJETOS, PARTIDA_APARTE as P, PIDEN, TRATO_APARTE, VACIA, esCarta, valeAparte, jugadaAparte, casillaAparte, golpeAparte, premioAparte, jugadasAparte, vueltasAparte, manoAparte, trebolAparte, ponerAparte, libresAparte, habilidadesAparte, altaAparte, negativoMal } from './calculadora-aparte.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const [url, nPartidas = '3', listo = '0.85', cuidado = '0.7', recargas = '0.12'] = process.argv.slice(2);
if (!url) { console.log('uso: node jugar-solo.mjs <url> [partidas] [listo] [cuidado] [recargas]'); process.exit(2); }
const LISTO = +listo, CUIDADO = +cuidado, RECARGAS = +recargas, PARAR = !!process.env.PARAR, CURIOSO = process.env.CURIOSO ? 1 : 0.6;
// La dirección de la portada (sin las cosas de prueba de la dirección): por ahí se vuelve a entrar para «Continuar».
const PORTADA = (() => { const u = new URL(url); for (const k of [...u.searchParams.keys()]) if (!['vel', 'calidad'].includes(k)) u.searchParams.delete(k); return u.toString(); })();
const azar = n => Math.floor(Math.random() * n), uno = a => a[azar(a.length)], suerte = p => Math.random() < p;
// Las vueltas de más que llevo compradas en esta partida (las que ya traía la dirección en la primera, y las que compre).
let vueltasCompradas = (new URL(url).searchParams.get('compras') || '').split(',').filter(x => x === 'vuelta').length;
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// --- lo que el robot sabe de un dado por su nombre, sin preguntar a las reglas ---
const esNormal = base => /^(picas|corazones|diamantes|treboles)20$/.test(base), paloDeBase = base => base.replace(/\d/g, '');
const paloAparte = base => (base === 'neon' ? 'neon' : esNormal(base) ? paloDeBase(base) : null), poderAparte = base => (['dorado', 'ladron', 'dulce'].includes(base) ? base : null);
const dadoAparte = d => ({ clase: d.clase, cara: d.cara, fuera: !!d.fuera, ...(d.clase === 'normal' ? { vale: valeAparte(d.cara), rango: d.cara, palo: paloDeBase(d.base) } : { vale: null, rango: null, palo: null }) });
const cuadroAparte = q => ({ casillas: q.casillas.map(c => ({ dados: c.dados.map(dadoAparte) })), vida: q.vida, vidaMax: q.vidaMax, pase: q.pase, segunda: q.segunda });
const habilidades = caras => habilidadesAparte(caras).length;

const cuenta = { partidas: 0, rondas: 0, ganadas: 0, jugadas: 0, vueltas: 0, atajos: 0, volteados: 0, fichas: {}, mochis: 0, negativos: 0, escudosMios: 0, poderes: 0, brutales: 0, revividas: 0, sinDano: 0, treboles: 0, premios: {}, compras: 0, ventas: 0, cambios: 0, finales: {}, previstas: 0, recargas: {}, tensas: 0, ultimas: 0, masLejos: 0 };
const fallos = [], avisos = [], sonidos = {};
let todosLosEfectos = [];
const falla = (que, ...datos) => { fallos.push(que); console.log('✗', que, ...datos.map(d => (typeof d === 'string' ? d : JSON.stringify(d)))); if (PARAR) throw new Error('parado'); };
const mira = (bien, que, ...datos) => { if (!bien) falla(que, ...datos); return bien; };

const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 });
const erroresDePagina = [];
p.on('pageerror', e => erroresDePagina.push('error en la página: ' + e.message + ' · ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
p.on('console', m => { if (m.type() === 'error') avisos.push('consola: ' + m.text()); });
await p.goto(url, { waitUntil: 'load' });

const J = (f, x) => p.evaluate(f, x);
// Dónde está el juego ahora: en una pantalla (resumen, premio, tienda, fin, portada) o esperando a que elija.
const donde = () => J(() => { const j = window.__juego, v = id => !document.getElementById(id).hidden; return !j ? 'cargando' : v('fin') ? 'fin' : v('tienda') ? 'tienda' : v('premio') ? 'premio' : v('resumen') ? 'resumen' : j.enPortada() ? 'portada' : j.st.fase === 'elige' ? 'elige' : 'corre'; });
async function hasta(lugares, ms = 150000) {
  const t0 = Date.now();
  for (;;) {
    if (erroresDePagina.length) { const e = erroresDePagina.splice(0); for (const x of e) falla(x); }
    const d = await donde();
    if (lugares.includes(d)) return d;
    if (Date.now() - t0 > ms) {
      const estado = await J(() => { const j = window.__juego; return j ? { fase: j.st.fase, turno: j.st.turno, hechas: j.st.hechas, jugadas: j.st.jugadas, saco: j.J.yo ? j.saco() : null, vistas: j.M.q ? j.vistas() : null, velocidad: j.velocidad() } : null; }).catch(() => null);
      fallos.push('parado'); console.log('✗', `el juego se quedó parado esperando ${lugares.join(' o ')} (estaba en «${d}»)`, JSON.stringify(estado));
      throw new Error('parado');
    }
    await p.waitForTimeout(60);
  }
}
// Todo lo que el robot mira de una vez.
const estado = () => J(() => {
  const j = window.__juego, c = j.corrida(), st = j.st, boton = document.getElementById('vuelta');
  return {
    st: { fase: st.fase, turno: st.turno, jugadas: st.jugadas, tope: st.tope, hechas: st.hechas, roja: st.roja, usados: { ...st.usados } },
    mano: j.mano(), caras: j.caras(), llaves: j.llaves(), candados: j.candados(), saco: j.saco(), cuadro: j.cuadro(), vistas: j.vistas(), c,
    tipos: Object.fromEntries(j.mano().filter(Boolean).map(t => [t, j.dado(t)])), historia: j.historia.length,
    tension: j.sonido.estado().tension, ultima: j.ultima(), logros: j.coleccion.datos().logros,
    elegidos: j.J.yo.mano.map((d, k) => (d && j.sel.has(d) ? k : -1)).filter(k => k >= 0),
    boton: { apagado: boton.disabled, pide: boton.classList.contains('pide'), listo: boton.classList.contains('listo'), numero: document.getElementById('misVueltas').textContent },
  };
});
const tocar = k => J(x => window.__juego.tocar(x), k);
const soltarTodo = () => J(() => { const j = window.__juego; for (let k = 0; k < j.J.yo.mano.length; k++) if (j.J.yo.mano[k] && j.sel.has(j.J.yo.mano[k])) j.tocar(k); });
const logros = () => J(() => window.__juego.coleccion.datos().logros);
// Los efectos de sonido pedidos hasta ahora en esta página (se suman antes de cerrarla).
async function apuntaSonidos() {
  const s = await J(() => (window.__juego ? { cuenta: window.__juego.sonido.cuenta(), todos: window.__juego.sonido.efectos() } : null)).catch(() => null);
  if (!s) return;
  todosLosEfectos = s.todos;
  for (const [k, n] of Object.entries(s.cuenta)) sonidos[k] = (sonidos[k] || 0) + n;
}

// --- GUARDAR Y CONTINUAR: cierro el juego (cargo la portada) y sigo con «Continuar». Tiene que volver al mismo sitio,
//     con lo mismo; y si era el principio de una ronda, a la misma ronda: el mismo cuadro y la misma mano ---
const foto = () => J(() => {
  const j = window.__juego;
  return { g: j.guardado(), c: j.corrida(), t: j.tienda(), pr: j.premio(),
    cuadro: j.M.q ? j.cuadro().casillas.map(c => c.dados.map(d => d.base + ':' + d.cara)) : null, vida: j.M.q ? j.M.q.vida : null,
    mano: j.J.yo ? j.llaves().map((k, i) => (k === null ? null : k + ':' + j.caras()[i])) : null };
});
const loQueLleva = c => { const { inicio, ...r } = c; return r; };
async function recargar(lugar) {
  const antes = await foto();
  if (!mira(!!antes.g && antes.g.donde === (lugar === 'elige' ? 'ronda' : lugar), 'la partida no estaba guardada donde toca', lugar, antes.g && antes.g.donde)) return;
  mira(igual(loQueLleva(antes.g.corrida), loQueLleva(antes.c)), 'lo guardado no es lo que llevo', lugar, antes.g.corrida, antes.c);
  await apuntaSonidos();
  await p.goto(PORTADA, { waitUntil: 'load' });
  await hasta(['portada']);
  const boton = await p.$eval('#continuar', x => ({ oculto: x.hidden, texto: x.textContent }));
  if (!mira(!boton.oculto && boton.texto.includes(`Ronda ${antes.g.corrida.ronda} de`), 'la portada no ofrece continuar la partida guardada', boton, antes.g.corrida.ronda)) return;
  await p.click('#continuar');
  const d = await hasta(['elige', 'premio', 'tienda']);
  const ahora = await foto();
  mira(d === lugar, 'al continuar no volvió al mismo sitio', lugar, d);
  mira(igual(loQueLleva(ahora.c), loQueLleva(antes.c)), 'al continuar no volvió con lo mismo que llevaba', lugar, antes.c, ahora.c);
  if (lugar === 'tienda') mira(igual(ahora.t.ofertas, antes.t.ofertas), 'al continuar, la tienda ofrece otras cosas', antes.t.ofertas, ahora.t.ofertas);
  if (lugar === 'premio') mira(igual(ahora.pr.ofertas, antes.pr.ofertas), 'al continuar, los tres ofrecen otras cosas', antes.pr.ofertas, ahora.pr.ofertas);
  if (lugar === 'elige') mira(igual(ahora.cuadro, antes.cuadro) && igual(ahora.mano, antes.mano) && ahora.vida === antes.vida, 'al continuar, la ronda no es la misma (otro cuadro u otra mano)', { cuadro: [antes.cuadro, ahora.cuadro], mano: [antes.mano, ahora.mano] });
  cuenta.recargas[lugar] = (cuenta.recargas[lugar] || 0) + 1;
}

// --- la jugada que elige el robot: todas las maneras de lanzar de 1 a 5 dados, contadas con la calculadora aparte ---
function subconjuntos(lista, max) {
  const res = [], sigue = (desde, llevo) => { if (llevo.length) res.push([...llevo]); if (llevo.length === max) return; for (let i = desde; i < lista.length; i++) { llevo.push(lista[i]); sigue(i + 1, llevo); llevo.pop(); } };
  sigue(0, []);
  return res;
}
const deMano = (e, i) => { const t = e.mano[i], d = e.tipos[t]; return { palo: paloAparte(d.base), cara: e.caras[i], poder: poderAparte(d.base), doble: d.base === 'doble', base: d.base, caras: d.caras }; };
const copiaDe = e => { const altos = e.cuadro.casillas.flatMap((c, j) => (j < e.cuadro.ahora ? [] : c.dados.filter(d => !d.fuera && d.clase === 'normal').map(d => valeAparte(d.cara)))); return altos.length ? Math.max(...altos) : 0; };
const contexto = e => ({ objetos: e.c.objetos, copia: copiaDe(e), primera: e.st.hechas === 0, roja: e.st.roja });
function probar(e, sitios) {
  const k = jugadaAparte(sitios.map(i => deMano(e, i)), contexto(e)), g = golpeAparte(cuadroAparte(e.cuadro), e.cuadro.ahora, k, e.c.objetos);
  return { sitios, k, g };
}
// Lo que vale a ojo un dado de mi mano (para ordenar): su carta, el rayo, o nada.
const valeEnMano = cara => (esCarta(cara) ? valeAparte(cara) : cara === 'rayo' ? 20 : 0);
// «conCuidado»: entre dos jugadas parecidas, la que gasta menos dados (lo lanzado no vuelve hasta la otra ronda); y
// contra un escudo (solo llega la mitad), si le quedan más jugadas, guarda sus dados: lanza uno solo, el más flojo.
// Las caras vacías no entran (no valen nada), salvo con el Dado de pan.
function mejorJugada(e, conCuidado) {
  const libres = e.mano.map((t, i) => (t && !e.candados[i] ? i : -1)).filter(i => i >= 0), pan = e.c.objetos.includes('pan');
  const sirven = libres.filter(i => pan || e.caras[i] !== VACIA), entre = sirven.length ? sirven : libres.slice(0, 1);
  let m = null;
  for (const s of subconjuntos(entre, P.tiro)) {
    // con el Calculabot el primer dado vale el triple: va delante el que más vale
    const orden = e.c.objetos.includes('calculabot') ? [...s].sort((a, b2) => valeEnMano(e.caras[b2]) - valeEnMano(e.caras[a])) : s;
    const x = probar(e, orden);
    const v = Math.min(x.g.dano, e.cuadro.vida) + x.g.oro * 0.5 - s.length * (conCuidado ? 0.5 : 0.001);
    if (!m || v > m.v) m = { ...x, v };
  }
  if (conCuidado && m.g.escudo && !m.g.vencida && e.st.jugadas > 1) {
    const vacias = libres.filter(i => e.caras[i] === VACIA), flojo = vacias.length ? vacias.slice(0, P.tiro) : [[...libres].sort((a, b2) => valeEnMano(e.caras[a]) - valeEnMano(e.caras[b2]))[0]];
    m = probar(e, flojo);
  }
  return m;
}
// La tensión que toca: 2 en mi última jugada (si a la rival le queda vida), 1 con la rival casi vencida, 0 si no.
const tensionDe = e => (e.cuadro.vida > 0 && e.st.jugadas === 1 ? 2 : e.cuadro.vida > 0 && e.cuadro.vida <= e.cuadro.vidaMax * 0.3 ? 1 : 0);
function miraLaUltima(e, cuando) {
  const es = e.cuadro.vida > 0 && e.st.jugadas === 1;
  mira(e.ultima.es === es && e.ultima.clase === es, 'la última jugada no se nota cuando toca (o se nota cuando no)', cuando, e.ultima, { jugadas: e.st.jugadas, vida: e.cuadro.vida });
  mira(e.tension === tensionDe(e), 'la música no está como toca (aprieta en mi última jugada; un poco, con la rival casi vencida)', cuando, { tension: e.tension, toca: tensionDe(e), jugadas: e.st.jugadas, vida: e.cuadro.vida, de: e.cuadro.vidaMax });
}
// El botón de dar la vuelta: apagado sin vueltas; late («pide») si no hay nada elegido y en mi mano hay caras vacías.
function miraElBoton(e, cuando) {
  const vacias = e.caras.filter(c => c === VACIA).length, elegidos = e.elegidos.length;
  mira(e.boton.numero === String(e.saco.vueltas), 'el botón de dar la vuelta no dice las vueltas que me quedan', cuando, e.boton, e.saco);
  mira(e.boton.apagado === !(e.saco.vueltas > 0 && (elegidos > 0 || vacias > 0)), 'el botón de dar la vuelta está encendido (o apagado) cuando no toca', cuando, e.boton, { vueltas: e.saco.vueltas, elegidos, vacias });
  mira(e.boton.pide === (e.saco.vueltas > 0 && !elegidos && vacias > 0) && e.boton.listo === (e.saco.vueltas > 0 && elegidos > 0), 'el botón de dar la vuelta no avisa como toca', cuando, e.boton, { vueltas: e.saco.vueltas, elegidos, vacias });
}

// --- DAR LA VUELTA: elijo unos dados (o dejo que el botón elija las caras vacías) y les doy la vuelta ---
async function darLaVuelta(e, conCuidado) {
  const libres = e.mano.map((t, k) => (t ? k : -1)).filter(k => k >= 0), vacias = libres.filter(k => e.caras[k] === VACIA);
  // casi siempre, las caras vacías; a veces (sin cuidado), unos dados cualesquiera
  const lasVacias = vacias.length > 0 && suerte(conCuidado ? 0.95 : 0.7);
  const cuales = lasVacias ? vacias : [...libres].sort(() => Math.random() - 0.5).slice(0, 1 + azar(Math.min(4, libres.length))).sort((x, y) => x - y);      // (en el orden de la mano, como lo apunta el juego)
  const atajo = lasVacias && suerte(0.5);
  await soltarTodo();
  if (atajo) {
    // sin nada elegido, el primer toque del botón elige todas las caras vacías
    await p.click('#vuelta');
    const elegidos = (await estado()).elegidos;
    mira(igual(elegidos, vacias), 'el botón de dar la vuelta no eligió justo las caras vacías', elegidos, vacias);
    cuenta.atajos++;
  } else for (const k of cuales) await tocar(k);
  const antes = await estado();
  miraElBoton(antes, 'con dados elegidos');
  await p.click('#vuelta');
  await p.waitForTimeout(250); await hasta(['elige']);
  const d = await estado(), h = (await J(n => window.__juego.historia.slice(n), antes.historia)).find(x => x.que === 'vuelta');
  cuenta.vueltas++; cuenta.volteados += cuales.length;
  mira(d.saco.vueltas === antes.saco.vueltas - 1, 'dar la vuelta no gastó justo 1 vuelta', antes.saco, d.saco);
  mira(igual(d.mano, antes.mano) && igual(d.llaves, antes.llaves) && d.saco.dentro === antes.saco.dentro && d.saco.usados === antes.saco.usados && d.saco.mano === antes.saco.mano, 'dar la vuelta movió dados (solo cambia lo que muestran)', antes.mano, d.mano, antes.saco, d.saco);
  mira(d.caras.every((c, k) => (cuales.includes(k) ? d.tipos[d.mano[k]].caras.includes(c) : c === antes.caras[k])), 'dar la vuelta cambió un dado que no era (o le puso una cara que no tiene)', antes.caras, d.caras, cuales);
  mira(!!h && igual(h.antes, cuales.map(k => antes.caras[k])) && igual(h.despues, cuales.map(k => d.caras[k])) && h.quedan === d.saco.vueltas, 'la vuelta no quedó apuntada como fue', h, cuales);
  mira(d.st.jugadas === antes.st.jugadas && d.c.monedas === antes.c.monedas && d.elegidos.length === 0, 'dar la vuelta gastó una jugada, oro, o dejó dados elegidos', antes.st, d.st);
  return d;
}

// --- una jugada entera: quizá un cambio antes (dar la vuelta, una ficha, la Señorita mochi), elegir, lanzar y revisar ---
async function jugada(conCuidado) {
  let e = await estado();
  const i = e.cuadro.ahora, enCasilla = i < P.casillas ? e.cuadro.casillas[i] : null;
  // lo que se ve al empezar la jugada: la defensa de la casilla en su pastilla, sus dados en la línea de juego, las
  // etiquetas de las casillas que quedan, la vida, la música y, si es mi última jugada, que se note
  const esperada = enCasilla ? casillaAparte(enCasilla.dados.map(dadoAparte), e.cuadro.pase) : { defensa: 0, escudos: 0, oro: 0 };
  mira(e.vistas.defensa === esperada.defensa, 'la pastilla de su defensa no dice lo que vale la casilla', { ve: e.vistas.defensa, es: esperada.defensa, casilla: i });
  mira(e.vistas.vida === e.cuadro.vida && e.vistas.vidaReal === e.cuadro.vida, 'la vida que se ve no es la de las reglas', e.vistas, e.cuadro.vida);
  mira(e.cuadro.malCaidos === 0, 'hay dados de la rival que no muestran arriba su cara', e.cuadro.malCaidos);
  mira(e.saco.mano + e.saco.dentro + e.saco.usados === e.saco.todos, 'la cuenta de mis dados no cuadra (mano + saco + usados)', e.saco);
  e.cuadro.casillas.forEach((c, j) => {
    const a = casillaAparte(c.dados.map(dadoAparte), e.cuadro.pase), enPie = c.dados.filter(d => !d.fuera).length;
    if (j >= i) mira(c.visto === String(j + 1) + (a.defensa ? a.defensa : '') + (a.escudos ? '½' : '') + (a.oro ? a.oro : '') && c.defensa === a.defensa, 'la etiqueta de una casilla no dice lo que vale', j + 1, c.visto, a);
    mira(j < i ? c.dibujados === 0 : j === i ? e.cuadro.enLinea.length === enPie : c.dibujados === enPie, 'los dados dibujados de una casilla no son los que le quedan', j + 1, { dibujados: c.dibujados, enLinea: e.cuadro.enLinea.length, enPie, ahora: i });
  });
  miraLaUltima(e, 'al empezar la jugada');
  if (e.tension === 1) cuenta.tensas++;
  if (e.ultima.es) cuenta.ultimas++;
  if (!e.mano.some(Boolean)) {                         // sin dados: solo queda la ficha verde
    const f = e.c.fichas.indexOf('verde');
    if (!mira(f >= 0, 'me dejó elegir sin dados y sin ficha verde', e.saco)) throw new Error('parado');
    await J(k => window.__juego.usarFicha(k), f); cuenta.fichas.verde = (cuenta.fichas.verde || 0) + 1;
    await p.waitForTimeout(200); await hasta(['elige']);
    e = await estado();
    mira(e.mano.some(Boolean), 'la ficha verde no trajo dados a mi mano', e.saco);
  }
  miraElBoton(e, 'al empezar la jugada');
  // 1. a veces, un cambio antes de lanzar
  for (let vez = 0; vez < 4; vez++) {
    const libres = e.mano.map((t, k) => (t ? k : -1)).filter(k => k >= 0), vacias = libres.filter(k => e.caras[k] === VACIA);
    // los dados a los que les sirve mostrar su cara más alta (la ficha rosa y la Señorita mochi)
    const suben = libres.filter(k => { const alta = altaAparte(e.tipos[e.mano[k]].caras); return alta !== null && e.caras[k] !== alta; });
    // por curiosidad: con un trébol y caras vacías en la mano, las guarda para lanzarlas con él (el trébol las relanza)
    const paraElTrebol = vacias.length > 0 && libres.some(k => e.caras[k] === 'trebol' && !e.candados[k]) && suerte(CURIOSO);
    // dar la vuelta: con caras vacías en la mano, casi siempre (así el robot juega como una persona que entendió el juego)
    if (!paraElTrebol && e.saco.vueltas > 0 && suerte(vacias.length ? (conCuidado ? 0.85 : 0.55) : 0.12)) { e = await darLaVuelta(e, conCuidado); continue; }
    // una ficha
    if (e.c.fichas.length && suerte(0.55)) {
      const f = azar(e.c.fichas.length), cual = e.c.fichas[f];
      let elegido = -1;
      if (cual === 'rosa') {
        // hay que elegir UN dado al que le sirva: con ninguno, con dos o con uno que ya muestra su cara más alta, no deja
        await soltarTodo();
        const mal = suerte(0.3) || !suben.length;
        if (mal) { const otros = libres.filter(k => !suben.includes(k)); for (const k of suerte(0.5) && otros.length ? otros.slice(0, 1) : libres.slice(0, 2 * azar(2))) await tocar(k); }
        else { elegido = uno(suben); await tocar(elegido); }
      }
      const antes = await estado(), pudo = await J(k => window.__juego.usarFicha(k), f);
      if (pudo) {
        await p.waitForTimeout(250); await hasta(['elige']);
        e = await estado(); cuenta.fichas[cual] = (cuenta.fichas[cual] || 0) + 1;
        mira(e.c.fichas.length === antes.c.fichas.length - 1, 'la ficha no se gastó', cual);
        if (cual === 'azul') mira(e.saco.vueltas === antes.saco.vueltas + 1, 'la ficha azul no dio una vuelta', antes.saco, e.saco);
        if (cual === 'dorada') { mira(e.st.jugadas === antes.st.jugadas + 1 && e.st.tope === antes.st.tope + 1, 'la ficha dorada no dio una jugada', antes.st, e.st); miraLaUltima(e, 'después de la ficha dorada'); }
        if (cual === 'roja') mira(e.st.roja === true, 'la ficha roja no quedó puesta para esta jugada');
        if (cual === 'verde') mira(e.saco.usados === 0 && e.saco.todos === antes.saco.todos && e.saco.mano + e.saco.dentro === e.saco.todos, 'la ficha verde no devolvió los dados usados al saco', antes.saco, e.saco);
        if (cual === 'negra') {
          const qa = cuadroAparte(antes.cuadro), dados = qa.casillas[i] ? qa.casillas[i].dados : [], ns = dados.filter(x => !x.fuera && x.clase === 'normal'), roto = ns.length ? ns.reduce((m, y) => (y.vale > m.vale ? y : m)) : dados.find(x => !x.fuera && x.clase === 'escudo');
          if (roto) roto.fuera = true;
          const queda = casillaAparte(dados, antes.cuadro.pase), ahora = e.cuadro.casillas[i] ? casillaAparte(e.cuadro.casillas[i].dados.map(dadoAparte), e.cuadro.pase) : queda;
          mira(ahora.defensa === queda.defensa && ahora.escudos === queda.escudos && e.vistas.defensa === queda.defensa, 'la ficha negra no rompió su dado más alto (o su escudo)', { queda, ahora, ve: e.vistas.defensa });
        }
        if (cual === 'rosa') {
          mira(elegido >= 0, 'la ficha rosa se dejó usar sin un solo dado elegido al que le sirva', antes.elegidos, antes.caras);
          if (elegido >= 0) mira(e.caras.every((c, k) => (k === elegido ? c === altaAparte(antes.tipos[antes.mano[k]].caras) : c === antes.caras[k])) && igual(e.mano, antes.mano) && e.saco.dentro === antes.saco.dentro, 'la ficha rosa no dejó el dado elegido en su cara más alta (o cambió algo más)', antes.caras, e.caras, elegido);
        }
        if (cual !== 'azul') mira(e.saco.vueltas === antes.saco.vueltas, 'una ficha cambió mis vueltas sin deber', cual);
        if (cual !== 'dorada') mira(e.st.jugadas === antes.st.jugadas, 'una ficha cambió mis jugadas sin deber', cual);
      } else {
        // no se pudo: tiene que ser por lo que dicen las reglas de cada ficha
        const debia = cual === 'roja' ? !e.st.roja : cual === 'verde' ? e.saco.usados > 0 : cual === 'negra' ? (enCasilla ? enCasilla.dados : []).some(d => !d.fuera && (d.clase === 'normal' || d.clase === 'escudo')) : cual === 'rosa' ? elegido >= 0 : true;
        mira(!debia, 'no dejó usar una ficha que sí se podía usar', cual, e.saco, e.st);
        await soltarTodo();
        e = await estado();
      }
      continue;
    }
    // la Señorita mochi (una vez por ronda): un dado de mi mano muestra su cara más alta
    if (e.c.objetos.includes('mochi') && !e.st.usados.mochi && suben.length && suerte(0.5)) {
      await soltarTodo();
      // con ninguno o con dos dados elegidos, no deja
      if (suerte(0.3)) { for (const k of libres.slice(0, 2 * azar(2))) await tocar(k); mira(!(await J(() => window.__juego.usarMochi())), 'dejó usar la Señorita mochi sin un solo dado elegido'); await soltarTodo(); }
      const elegido = uno(suben), antes = await estado();
      await tocar(elegido);
      mira(await J(() => window.__juego.usarMochi()), 'no dejó usar la Señorita mochi con un dado elegido al que le sirve', antes.caras, elegido);
      await p.waitForTimeout(250); await hasta(['elige']);
      e = await estado(); cuenta.mochis++;
      mira(e.st.usados.mochi === true && e.caras.every((c, k) => (k === elegido ? c === altaAparte(antes.tipos[antes.mano[k]].caras) : c === antes.caras[k])) && igual(e.mano, antes.mano) && e.saco.dentro === antes.saco.dentro && e.saco.vueltas === antes.saco.vueltas,
        'la Señorita mochi no dejó el dado elegido en su cara más alta (o cambió algo más)', antes.caras, e.caras, elegido);
      const otro = libres.find(k => k !== elegido && suben.includes(k));
      if (otro !== undefined) { await tocar(otro); mira(!(await J(() => window.__juego.usarMochi())), 'dejó usar la Señorita mochi dos veces en la misma ronda'); await soltarTodo(); }
      continue;
    }
    break;
  }
  // sin vueltas, el botón de dar la vuelta no hace nada
  if (e.saco.vueltas === 0 && suerte(0.4)) {
    const k = e.mano.findIndex(Boolean);
    await tocar(k);
    mira(await J(() => document.getElementById('vuelta').disabled) && !(await J(() => window.__juego.darLaVuelta())), 'dejó dar la vuelta sin vueltas');
    await soltarTodo();
  }
  e = await estado();
  // 2. elijo: mi mejor jugada (o una cualquiera, para probar de todo)
  const libres = e.mano.map((t, k) => (t && !e.candados[k] ? k : -1)).filter(k => k >= 0);
  if (!mira(libres.length > 0, 'no me queda ningún dado que pueda lanzar', e.mano, e.candados)) throw new Error('parado');
  await soltarTodo();
  let m = suerte(LISTO) ? mejorJugada(e, conCuidado) : probar(e, [...libres].sort(() => Math.random() - 0.5).slice(0, 1 + azar(Math.min(conCuidado ? 3 : P.tiro, libres.length))));
  // por curiosidad: si tengo un trébol en la mano, lo lanzo con hasta dos de mis caras vacías y con las mejores cartas
  // de mi jugada que todavía quepan (lo que relanza el trébol no se puede saber antes)
  const trebol = libres.find(k => e.caras[k] === 'trebol');
  if (trebol !== undefined && suerte(CURIOSO)) {
    const conEl = libres.filter(k => e.caras[k] === VACIA).slice(0, 2), resto = m.sitios.filter(k => k !== trebol && !conEl.includes(k));
    m = probar(e, [trebol, ...conEl, ...resto].slice(0, P.tiro));
  }
  // un dado con candado no se puede lanzar; y más de 5 dados, tampoco
  const cerrado = e.candados.findIndex(Boolean);
  if (cerrado >= 0 && suerte(0.5)) { await tocar(cerrado); mira(await J(() => document.getElementById('lanzar').disabled), 'dejó lanzar un dado con candado'); await tocar(cerrado); }
  if (libres.length > P.tiro && suerte(0.15)) { for (const k of libres.slice(0, P.tiro + 1)) await tocar(k); mira(await J(() => document.getElementById('lanzar').disabled), 'dejó lanzar más de 5 dados'); await soltarTodo(); }
  for (const k of m.sitios) await tocar(k);
  // lo que anuncia el juego antes de lanzar: la fuerza y el daño (si un trébol va a relanzar, todavía no se sabe)
  const visto = await J(() => ({ prever: window.__juego.prever(), vida: document.getElementById('vidaNumero').textContent, boton: document.getElementById('lanzar').textContent }));
  const dudoso = trebolAparte(m.sitios.map(k => e.caras[k])).length > 0;
  if (mira(!!visto.prever, 'el juego no anuncia la jugada elegida', m.sitios)) {
    mira(visto.prever.duda === dudoso, 'el juego no avisa (o avisa de más) de que un trébol va a relanzar caras vacías', visto.prever, m.sitios.map(k => e.caras[k]));
    if (!visto.prever.duda) {
      cuenta.previstas++;
      mira(visto.prever.total === m.k.total && visto.prever.jugada === m.k.id && visto.prever.dano === m.g.dano && visto.prever.vencida === m.g.vencida, 'lo que anuncia el juego antes de lanzar no es lo que cuenta la calculadora', visto.prever, { total: m.k.total, jugada: m.k.id, dano: m.g.dano });
      mira(visto.boton.includes('fuerza ' + m.k.total), 'el botón no dice la fuerza de la jugada', visto.boton, m.k.total);
      const quita = Math.min(e.cuadro.vida, m.g.dano);
      mira(quita ? visto.vida.replace(/\s/g, '') === `${e.cuadro.vida}−${quita}` : visto.vida.trim() === String(e.cuadro.vida), 'la barra de vida no anuncia el daño de la jugada', visto.vida, quita);
    }
  }
  const antes = await estado();
  await p.click('#lanzar');
  await p.waitForTimeout(300);
  if (suerte(0.3)) await p.mouse.click(420, 60);       // a veces toca la mesa para apurar la animación
  const sigue = await hasta(['elige', 'resumen', 'fin']);
  // 3. reviso lo que pasó
  const h = await J(n => window.__juego.historia.slice(n), antes.historia), jug = h.find(x => x.que === 'jugada');
  if (!mira(!!jug, 'la jugada no quedó apuntada', h.map(x => x.que))) return sigue;
  cuenta.jugadas++;
  const dados = m.sitios.map(k => deMano(antes, k));
  mira(jug.casilla === i, 'la jugada no fue contra la casilla que tocaba', jug.casilla, i);
  mira(igual(jug.primeras, dados.map(d => d.cara)) && jug.igual === true, 'los dados no se lanzaron con lo que mostraban (o no cayeron en eso)', jug.primeras, dados.map(d => d.cara), jug.cayo);
  // el trébol relanza las caras vacías, y nada más
  const otraVez = trebolAparte(jug.primeras);
  if (otraVez.length) cuenta.treboles++;
  mira(igual(jug.relanzados, otraVez) && jug.finales.every((c, k) => (otraVez.includes(k) ? dados[k].caras.includes(c) : c === jug.primeras[k])), 'el trébol no relanzó justo las caras vacías', jug.primeras, jug.relanzados, jug.finales);
  // la cuenta, con las caras finales
  const k = jugadaAparte(dados.map((d, n) => ({ ...d, cara: jug.finales[n] })), contexto(antes)), c = jug.cuenta;
  mira(c.total === k.total && c.suma === k.suma && c.bono === k.bono && (c.jugada ? c.jugada.id : null) === k.id && c.veces === k.veces && c.galletas === k.galletas && c.monedas === k.monedas && igual(c.valores, k.valores),
    'la jugada no cuenta lo que dice la calculadora', dados.map((d, n) => d.base + ':' + jug.finales[n]), antes.c.objetos, { juego: [c.total, c.suma, c.bono, c.jugada && c.jugada.id, c.veces], aparte: [k.total, k.suma, k.bono, k.id, k.veces] });
  // el golpe: mis poderes, el choque y el daño
  const qa = cuadroAparte(antes.cuadro), g = golpeAparte(qa, i, k, antes.c.objetos), r = jug.res;
  mira(r.fuerza === g.fuerza && r.defensa === g.defensa && r.pasa === g.pasa && r.escudo === g.escudo && r.dano === g.dano && r.oro === g.oro && r.vida === g.vida && r.vencida === g.vencida && r.revive === g.revive && igual(r.poderes.map(x => [x.que, x.clase]), g.hechos.map(x => [x.que, x.clase])),
    'el golpe no da lo que dice la calculadora', { juego: [r.fuerza, r.defensa, r.pasa, r.escudo, r.dano, r.oro, r.vida, r.revive], aparte: [g.fuerza, g.defensa, g.pasa, g.escudo, g.dano, g.oro, g.vida, g.revive] });
  mira(jug.vistas.vida === r.vida, 'la vida que quedó a la vista no es la que queda', jug.vistas, r.vida);
  mira(jug.vistas.fuerza === r.dano, 'el número del choque no terminó en el daño', jug.vistas, r.dano);
  mira(r.monedas === k.monedas + g.oro && jug.monedas === antes.c.monedas + r.monedas, 'el oro de la jugada no cuadra', { antes: antes.c.monedas, despues: jug.monedas, deMisDados: k.monedas, deSuDorado: g.oro });
  mira(r.brutal === (g.dano > 0 && g.dano >= antes.cuadro.vidaMax * 0.5), 'el golpe brutal no es cuando quita media vida de una vez', r.dano, antes.cuadro.vidaMax, r.brutal);
  if (r.poderes.length) cuenta.poderes++;
  if (r.brutal) cuenta.brutales++;
  if (r.revive) cuenta.revividas++;
  if (!r.dano) cuenta.sinDano++;
  // los logros de la jugada
  const tengo = await logros();
  if (k.total >= 100) mira(tengo.includes('cien'), 'no dio el logro de la jugada de 100');
  if (r.brutal) mira(tengo.includes('brutal'), 'no dio el logro del golpe brutal');
  if (k.id === 'escaleraColor') mira(tengo.includes('color'), 'no dio el logro de la escalera de color');
  if (k.id === 'poker') mira(tengo.includes('poker'), 'no dio el logro del póker');
  // lo que pasó después: llegan dados a mi mano, baja la casilla siguiente y saltan sus dados negativos
  if (sigue === 'elige') {
    const e2 = await estado(), h2 = await J(n => window.__juego.historia.slice(n), antes.historia);
    for (const x of h2.filter(y => y.que === 'negativo')) {
      cuenta.negativos++; if (x.res.escudo !== undefined) cuenta.escudosMios++;
      const mano = x.mano.map((cara, n) => (cara === null ? null : { cara, candado: x.candados[n], caras: (antes.tipos[x.tipos[n]] || e2.tipos[x.tipos[n]] || {}).caras || [] }));
      if (mano.every(d => !d || d.caras.length)) { const queja = negativoMal(mano, x.cara, x.res); mira(!queja, 'un dado negativo no hizo lo acordado: ' + queja, x.cara, x.mano, x.res); }
    }
    mira(e2.st.hechas === antes.st.hechas + 1 && e2.st.jugadas === antes.st.jugadas - 1, 'no se gastó justo una jugada', antes.st, e2.st);
    mira(e2.saco.vueltas === antes.saco.vueltas + (k.dulce ? 1 : 0), 'las vueltas no cuadran después de la jugada (el dado dulce da 1)', antes.saco, e2.saco, k.dulce);
    mira(e2.saco.todos === antes.saco.todos && e2.saco.mano + e2.saco.dentro + e2.saco.usados === e2.saco.todos, 'se perdió o apareció un dado', antes.saco, e2.saco);
    // lo lanzado no vuelve al saco: lo que falta en mi mano llega del saco, y nada más
    const negsFuera = h2.filter(y => y.que === 'negativo' && !y.res.nada && (y.res.que === 'fuera' || y.res.escudo !== undefined)).length;
    const faltaban = manoAparte(antes.c.objetos) - (antes.saco.mano - m.sitios.length), llegan = Math.min(faltaban, antes.saco.dentro);
    mira(e2.saco.dentro === antes.saco.dentro - llegan && e2.saco.usados === antes.saco.usados + m.sitios.length + negsFuera, 'mi saco no quedó como debía (lo lanzado no vuelve hasta la otra ronda)', antes.saco, e2.saco, { lanzados: m.sitios.length, llegan, negsFuera });
    mira(e2.candados.filter(Boolean).length <= h2.filter(y => y.que === 'negativo' && y.res.que === 'candado' && !y.res.nada).length, 'hay candados que no son de esta jugada (duran una sola)', e2.candados, h2.filter(y => y.que === 'negativo').map(y => y.res));
  }
  return sigue;
}

// --- el resumen de la ronda ganada: lo que se cobra ---
async function resumen() {
  const e = await J(() => ({ c: window.__juego.corrida(), st: { jugadas: window.__juego.st.jugadas, hechas: window.__juego.st.hechas }, suma: document.querySelector('#resCobro .suma').textContent.trim(), titulo: document.getElementById('resTitulo').textContent, sub: document.getElementById('resSub').textContent, logros: window.__juego.coleccion.datos().logros, tension: window.__juego.sonido.estado().tension, ultima: window.__juego.ultima() }));
  const esperado = premioAparte(e.st.jugadas, e.c.ronda, e.c.objetos, e.c.monedas), jefa = e.c.ronda % P.jefaCada === 0;
  mira(e.suma === '+' + esperado, 'el resumen no anuncia el oro acordado', e.suma, esperado);
  mira(e.titulo === (jefa ? '¡Jefa vencida!' : `¡Ronda ${e.c.ronda} ganada!`) && e.sub.startsWith(`Con ${e.st.hechas} jugada`), 'el resumen no dice la ronda ganada ni con cuántas jugadas', e.titulo, e.sub, e.st);
  mira(e.logros.includes('primera') && (!jefa || e.logros.includes('jefa')) && (e.st.hechas !== 1 || e.logros.includes('unaMano')), 'faltan logros al ganar la ronda', e.logros, e.st, e.c.ronda);
  mira(e.tension === 0 && !e.ultima.clase, 'la música o la última jugada siguen tensas con la ronda ya ganada', e.tension, e.ultima);
  await p.click('#resSeguir');
  await hasta(['premio']);
  const c = await J(() => window.__juego.corrida());
  mira(c.monedas === e.c.monedas + esperado && c.ronda === e.c.ronda + 1, 'al ganar la ronda no se cobró lo acordado', { antes: e.c.monedas, despues: c.monedas, esperado, sobran: e.st.jugadas, ronda: e.c.ronda, objetos: e.c.objetos });
  cuenta.ganadas++; cuenta.masLejos = Math.max(cuenta.masLejos, e.c.ronda);
}
// El logro del dado cargado: con 2 habilidades en un mismo dado.
async function miraElCargado(c, cuando) { if (c.dados.some(d => habilidades(d.caras) >= 2)) mira((await logros()).includes('cargado'), 'no dio el logro del dado cargado (2 habilidades en un dado)', cuando); }
// --- el premio de los tres: a veces paso; si no, elijo a uno que pueda pagar, le doy sus dados y miro lo que da ---
async function premio(conCuidado) {
  if (suerte(RECARGAS)) await recargar('premio');
  const e = await J(() => ({ c: window.__juego.corrida(), o: window.__juego.premio(), g: window.__juego.guardado() }));
  mira(!!e.g && e.g.donde === 'premio' && igual(e.g.premios, e.o.ofertas), 'el premio no quedó guardado', e.g && e.g.donde);
  for (const q of ['angel', 'johnny', 'diablo']) mira(await p.$eval(`#tratos button[data-quien="${q}"]`, x => !x.disabled) === (e.c.dados.length - PIDEN[q] >= P.minSaco), 'un premio se ofrece (o no) cuando no toca', q, e.c.dados.length);
  const piden = await p.$$eval('#tratos .trato', els => Object.fromEntries(els.map(el => [el.querySelector('button[data-quien]').dataset.quien, el.querySelector('.pide').textContent])));
  for (const q of ['angel', 'johnny', 'diablo']) mira(String(piden[q]).includes(`Te pide ${PIDEN[q]} dado`), 'un trato no pide los dados acordados', q, piden[q]);
  // lo que ofrece cada uno tiene que ser lo acordado: el ángel, una habilidad (u oro, si a ningún dado mío le cabe otra);
  // Johnny, un trato; el diablo, un objeto que no tengo (u oro, si ya no me caben)
  const o = e.o.ofertas, conSitio = e.c.dados.some(d => libresAparte(d.caras) > 0), cabenObjetos = e.c.objetos.length < P.objetos;
  mira((conSitio ? o.angel.que === 'cara' : o.angel.que === 'oro' && o.angel.oro === TRATO_APARTE.angel) && ['fichas', 'dado'].includes(o.johnny.que) && (o.johnny.que !== 'fichas' || o.johnny.oro === TRATO_APARTE.oro)
    && (cabenObjetos ? o.diablo.que === 'objeto' && o.diablo.objeto in MIS_OBJETOS && !e.c.objetos.includes(o.diablo.objeto) : o.diablo.que === 'oro' && o.diablo.oro === TRATO_APARTE.diablo), 'los tres ofrecen algo que no es lo acordado', o, { conSitio, cabenObjetos });
  const pueden = ['angel', 'johnny', 'diablo'].filter(q => e.c.dados.length - PIDEN[q] >= (conCuidado ? 17 : P.minSaco));
  if (!pueden.length || suerte(conCuidado ? 0.1 : 0.25)) { await p.click('#premioPaso'); await hasta(['tienda']); cuenta.premios.paso = (cuenta.premios.paso || 0) + 1; const c = await J(() => window.__juego.corrida()); mira(igual(c.dados, e.c.dados) && c.monedas === e.c.monedas && igual(c.fichas, e.c.fichas) && igual(c.objetos, e.c.objetos), 'pasar del premio cambió algo'); return; }
  const quien = uno(pueden), of = o[quien], pide = PIDEN[quien];
  await p.click(`#tratos button[data-quien="${quien}"]`);
  // doy mis dados más sencillos: los normales sin habilidades primero
  const peso = d => (esNormal(d.base) ? 0 : 30) + habilidades(d.caras) * 10, pago = [...e.c.dados].sort((a, c) => peso(a) - peso(c)).slice(0, pide).map(d => d.k);
  mira(await p.$eval('#pagoDar', x => x.disabled), 'dejó aceptar el premio sin dar los dados');
  for (const k of pago) await p.click(`#pagoDados .dadito[data-k="${k}"]`);
  let mejora = null;
  if (quien === 'angel' && of.que === 'cara') {
    // los dados que brillan: justo aquellos a los que les cabe otra habilidad (sin contar los que doy)
    const brillan = await p.$$eval('#pagoDados .dadito.valido:not(.marcado)', els => els.map(el => +el.dataset.k));
    const sirven = e.c.dados.filter(d => !pago.includes(d.k) && libresAparte(d.caras) > 0);
    mira(igual([...brillan].sort((a, c) => a - c), sirven.map(d => d.k).sort((a, c) => a - c)), 'el ángel no deja mejorar justo los dados a los que les cabe otra habilidad', of, brillan, sirven.map(d => d.k));
    if (!mira(brillan.length > 0, 'el ángel ofrece una habilidad que no le cabe a ningún dado', of)) { await p.click('#pagoVolver'); await p.click('#premioPaso'); await hasta(['tienda']); return; }
    const elegido = uno(brillan);
    mejora = e.c.dados.find(d => d.k === elegido);
    mira(await p.$eval('#pagoDar', x => x.disabled), 'dejó aceptar al ángel sin elegir el dado que mejora');
    await p.click(`#pagoDados .dadito[data-k="${mejora.k}"]`);
  }
  await p.click('#pagoDar');
  await hasta(['tienda']);
  const c = await J(() => window.__juego.corrida());
  cuenta.premios[quien] = (cuenta.premios[quien] || 0) + 1;
  const fichasQueDa = of.que === 'fichas' ? of.fichas : of.que === 'dado' && of.ficha ? [of.ficha] : [], caben = Math.max(0, P.fichas - e.c.fichas.length), oro = (of.oro || 0) + Math.max(0, fichasQueDa.length - caben) * TRATO_APARTE.porFicha;
  mira(c.dados.length === e.c.dados.length - pide + (of.que === 'dado' ? 1 : 0) && !c.dados.some(d => pago.includes(d.k)) && c.dados.length >= P.minSaco, 'el premio no cobró los dados acordados', quien, e.c.dados.length, c.dados.length);
  mira(c.monedas === e.c.monedas + oro && igual(c.fichas, [...e.c.fichas, ...fichasQueDa.slice(0, caben)]), 'el premio no dio el oro o las fichas acordadas', quien, of, { oro: [e.c.monedas, c.monedas], fichas: [e.c.fichas, c.fichas] });
  mira(of.que === 'objeto' ? c.objetos.length === e.c.objetos.length + 1 && c.objetos.includes(of.objeto) : igual(c.objetos, e.c.objetos), 'el premio no dejó mis objetos como debía', of, c.objetos);
  if (of.que === 'dado') mira(c.dados[c.dados.length - 1].base === of.dado, 'no llegó el dado del trato', of, c.dados[c.dados.length - 1]);
  if (mejora) {
    const d = c.dados.find(x => x.k === mejora.k);
    mira(igual(d.caras, ponerAparte(mejora.caras, of.cara)) && d.base === mejora.base, 'el ángel no puso la habilidad en 3 caras vacías del dado', mejora, d);
  }
  // los demás dados, intactos
  mira(c.dados.filter(d => !mejora || d.k !== mejora.k).every(d => { const era = e.c.dados.find(x => x.k === d.k); return !era || igual(era, d); }), 'el premio cambió dados que no eran');
  await miraElCargado(c, 'en el premio');
}
// --- la tienda: compro algo de lo que alcance, a veces vendo o cambio las ofertas, y sigo ---
async function tienda(conCuidado) {
  if (suerte(RECARGAS)) await recargar('tienda');
  for (let vez = 0; vez < 7; vez++) {
    const e = await J(() => ({ c: window.__juego.corrida(), t: window.__juego.tienda(), g: window.__juego.guardado(), oro: document.getElementById('tiendaMonedas').textContent }));
    const en = e.t.ofertas.map((id, i) => ({ id, i })).filter(x => x.id), precio = id => Math.max(1, PRECIOS[id] - (e.c.objetos.includes('membresia') && id !== 'objeto-membresia' ? 1 : 0));
    mira(e.t.ofertas.length === 7 && new Set(en.map(x => x.id)).size === en.length && en.every(x => x.id in PRECIOS), 'la tienda ofrece algo raro', e.t.ofertas);
    mira(!!e.g && e.g.donde === 'tienda' && igual(e.g.ofertas, e.t.ofertas) && igual(loQueLleva(e.g.corrida), loQueLleva(e.c)), 'la tienda no quedó guardada como está', e.g && e.g.donde);
    mira(+e.oro === e.c.monedas, 'la tienda no enseña mi oro', e.oro, e.c.monedas);
    // el precio de cada tablilla es el acordado
    const precios = await p.$$eval('#mostrador .tabla[data-i]', els => els.map(el => [el.dataset.id, parseInt(el.querySelector('.precio').textContent.replace(/\D/g, ''), 10)]));
    mira(precios.every(([id, n]) => n === precio(id)), 'una tablilla no enseña su precio', precios.filter(([id, n]) => n !== precio(id)));
    let alcanza = en.filter(x => precio(x.id) <= e.c.monedas);
    if (conCuidado) {                                  // cuida sus dados: no los corta, y si le faltan compra dados antes que nada
      alcanza = alcanza.filter(x => x.id !== 'tijera');
      const dados = alcanza.filter(x => x.id.startsWith('normal-') || x.id.startsWith('dado-'));
      if (e.c.dados.length < 19 && dados.length) alcanza = dados;
    }
    if (alcanza.length && suerte(0.85)) {
      const x = uno(alcanza), cuesta = precio(x.id), tipo = x.id.split('-')[0], cosa = x.id.slice(x.id.indexOf('-') + 1);
      await p.click(`#mostrador .tabla[data-i="${x.i}"]`);
      const validos = await p.$$eval('#misDados .dadito.valido', els => els.map(el => +el.dataset.k));
      // una habilidad se puede poner justo en los dados a los que les cabe otra; un tinte, en los normales de otro palo
      if (tipo === 'cara') mira(igual([...validos].sort((a, c) => a - c), e.c.dados.filter(d => libresAparte(d.caras) > 0).map(d => d.k).sort((a, c) => a - c)), 'una habilidad no se puede poner justo en los dados a los que les cabe', x.id, validos);
      if (tipo === 'tinte') mira(igual([...validos].sort((a, c) => a - c), e.c.dados.filter(d => esNormal(d.base) && paloDeBase(d.base) !== cosa).map(d => d.k).sort((a, c) => a - c)), 'un tinte no se puede usar justo en los dados normales de otro palo', x.id, validos);
      let k = null;
      if (validos.length) { k = uno(validos); await p.click(`#misDados .dadito[data-k="${k}"]`); }
      else if (await p.$('#comprar:not([disabled])')) await p.click('#comprar');
      else { await p.click(`#mostrador .tabla[data-i="${x.i}"]`); continue; }      // (ya no se puede: p. ej. no caben más objetos)
      const c = await J(() => window.__juego.corrida()), era = k !== null ? e.c.dados.find(d => d.k === k) : null, d = k !== null ? c.dados.find(y => y.k === k) : null;
      cuenta.compras++;
      mira(c.monedas === e.c.monedas - cuesta, 'la compra no cobró su precio', x.id, { antes: e.c.monedas, despues: c.monedas, cuesta });
      const efecto = tipo === 'objeto' ? c.objetos.length === e.c.objetos.length + 1 && c.objetos.includes(cosa) && c.objetos.length <= P.objetos
        : tipo === 'ficha' ? c.fichas.length === e.c.fichas.length + 1 && c.fichas[c.fichas.length - 1] === cosa && c.fichas.length <= P.fichas
          : tipo === 'dado' || tipo === 'normal' ? c.dados.length === e.c.dados.length + 1 && c.dados[c.dados.length - 1].base === cosa && c.dados[c.dados.length - 1].caras.length === 20
            : tipo === 'cara' ? !!d && igual(d.caras, ponerAparte(era.caras, cosa)) && d.base === era.base
              : x.id === 'tijera' ? c.dados.length === e.c.dados.length - 1 && !d && c.dados.length >= P.minSaco
                : tipo === 'tinte' ? !!d && d.base === cosa + 20 && igual(d.caras, era.caras)
                  : x.id === 'vuelta' ? c.vueltas === e.c.vueltas + 1 && c.vueltas <= P.maxVueltas : false;
      mira(efecto, 'la compra no hizo lo suyo', x.id, k);
      if (x.id === 'vuelta') vueltasCompradas++;
      mira((await J(() => window.__juego.tienda().ofertas))[x.i] === null, 'lo comprado sigue colgado en el mostrador', x.id);
      await miraElCargado(c, 'en la tienda');
      continue;
    }
    if (e.c.objetos.length && suerte(conCuidado ? 0.04 : 0.12)) {
      const o = uno(e.c.objetos);
      await p.click(`#tiendaObjetos .sitio[data-objeto="${o}"]`); await p.click('#vender');
      const c = await J(() => window.__juego.corrida()); cuenta.ventas++;
      mira(c.monedas === e.c.monedas + Math.floor(MIS_OBJETOS[o] / 2) && !c.objetos.includes(o), 'vender un objeto no devolvió la mitad', o, e.c.monedas, c.monedas);
      continue;
    }
    if (e.c.fichas.length && suerte(0.08)) {
      await p.click('#tiendaFichas .sitio[data-ficha="0"]'); await p.click('#vender');
      const c = await J(() => window.__juego.corrida()); cuenta.ventas++;
      mira(c.monedas === e.c.monedas + 1 && c.fichas.length === e.c.fichas.length - 1, 'vender una ficha no dio 1 de oro', e.c.fichas, c.fichas);
      continue;
    }
    if (e.c.monedas >= 1 && suerte(0.2)) {
      await p.click('#otrasOfertas');
      const c = await J(() => window.__juego.corrida()); cuenta.cambios++;
      mira(c.monedas === e.c.monedas - 1, 'cambiar las ofertas no costó 1 de oro', e.c.monedas, c.monedas);
      continue;
    }
    if (e.c.monedas < 1) mira(await p.$eval('#otrasOfertas', x => x.disabled), 'deja cambiar las ofertas sin oro');
    break;
  }
  await p.click('#sigRonda');
}
// --- al empezar una ronda: que todo sea lo que toca ---
async function empiezaRonda() {
  const e = await estado(), jefa = e.c.ronda % P.jefaCada === 0, g = await J(() => window.__juego.guardado());
  cuenta.rondas++;
  mira(e.st.tope === jugadasAparte(e.c.objetos) && e.st.jugadas === e.st.tope && e.st.hechas === 0, 'las jugadas de la ronda no son las que tocan', e.st, e.c.objetos);
  mira(e.saco.vueltas === vueltasAparte(e.c.objetos, vueltasCompradas) && e.c.vueltas === P.vueltas + vueltasCompradas && e.c.vueltas <= P.maxVueltas, 'las vueltas de la ronda no son las que tocan (3, más las compradas, más 1 con Ensayo y error)', e.saco, e.c.vueltas, { compradas: vueltasCompradas }, e.c.objetos);
  mira(e.saco.todos === e.c.dados.length && e.saco.usados === 0 && e.saco.mano === Math.min(manoAparte(e.c.objetos), e.c.dados.length) && e.saco.dentro === e.saco.todos - e.saco.mano, 'mi saco no empieza con todos mis dados', e.saco, e.c.dados.length);
  mira(e.cuadro.casillas.length === P.casillas && e.cuadro.casillas.every(c => c.dados.length <= P.porCasilla * (jefa ? 2 : 1)) && e.cuadro.jefa === jefa && e.cuadro.vida === e.cuadro.vidaMax, 'el cuadro de la rival no es como toca', e.c.ronda, e.cuadro.casillas.map(c => c.dados.length));
  mira(!e.cuadro.casillas[0].dados.some(d => d.clase === 'negativo'), 'un dado negativo en la primera casilla', e.cuadro.casillas[0].dados);
  mira(e.cuadro.casillas.every(c => c.dados.every(d => d.clase !== 'normal' || (esNormal(d.base) && esCarta(d.cara)))), 'un dado normal de la rival no es de 20 caras o no muestra una carta', e.cuadro.casillas.map(c => c.dados.map(d => d.base + ':' + d.cara)));
  if (e.c.objetos.includes('extintor')) mira(e.cuadro.casillas[0].dados.length === 0, 'el Extintor no dejó vacía la primera casilla');
  // mis dados en la mano son dados de mi partida, con sus 20 caras, y muestran una de ellas
  const llaves = new Set(e.llaves.filter(k => k !== null));
  mira(llaves.size === e.saco.mano && e.mano.every((t, i) => !t || (e.c.dados.some(d => d.k === e.llaves[i] && d.base === e.tipos[t].base && igual(d.caras, e.tipos[t].caras)) && e.tipos[t].caras.length === 20 && e.tipos[t].caras.includes(e.caras[i]))), 'un dado de mi mano no es de mi partida (o muestra una cara que no tiene)', e.mano, e.llaves);
  mira(e.c.fichas.length <= P.fichas && e.c.objetos.length <= P.objetos && e.c.dados.length >= P.minSaco, 'llevo más de lo que cabe (o menos dados de los que debe quedar)', e.c.fichas, e.c.objetos, e.c.dados.length);
  mira(e.c.dados.every(d => habilidades(d.caras) <= 2 && d.caras.length === 20), 'un dado mío lleva más de 2 habilidades (o no tiene 20 caras)', e.c.dados.filter(d => habilidades(d.caras) > 2));
  mira(!!g && g.v === 6 && g.donde === 'ronda' && g.corrida.ronda === e.c.ronda, 'la ronda no quedó guardada para continuar', g && [g.v, g.donde, g.corrida.ronda]);
  mira(e.tension === 0 && !e.ultima.es && !e.ultima.clase, 'la ronda empieza con la música tensa (o como si fuera la última jugada)', e.tension, e.ultima);
}

// ================================================================ las partidas
try {
  for (let n = 0; n < +nPartidas; n++) {
    let d = await hasta(['portada', 'elige', 'premio', 'tienda']);
    if (d === 'portada') { await p.click('#jugar'); d = await hasta(['elige', 'premio', 'tienda']); }
    if (n > 0) vueltasCompradas = 0;                  // partida nueva: sin nada comprado
    cuenta.partidas++;
    const conCuidado = suerte(CUIDADO);
    let ronda = 0;
    for (;;) {
      d = await hasta(['elige', 'resumen', 'premio', 'tienda', 'fin']);
      if (d === 'elige') {
        const r = await J(() => window.__juego.corrida().ronda);
        if (r !== ronda && (await J(() => window.__juego.st.hechas)) === 0) {
          ronda = r; await empiezaRonda();
          if (suerte(RECARGAS)) { await recargar('elige'); await empiezaRonda(); cuenta.rondas--; }
        }
        await jugada(conCuidado);
      } else if (d === 'resumen') await resumen();
      else if (d === 'premio') await premio(conCuidado);
      else if (d === 'tienda') await tienda(conCuidado);
      else {
        const f = await J(() => ({ titulo: document.getElementById('finTitulo').textContent, texto: document.getElementById('finTexto').textContent, consejo: document.getElementById('finConsejo').hidden ? '' : document.getElementById('finConsejo').textContent, r: window.__juego.st.resultado, c: window.__juego.corrida(), saco: window.__juego.saco(), guardado: window.__juego.guardado(), record: window.__juego.record(), logros: window.__juego.coleccion.datos().logros, tension: window.__juego.sonido.estado().tension, ultima: window.__juego.ultima() }));
        const gano = f.r.gano && f.c.ronda === P.rondas, como = gano ? 'ganó' : f.r.motivo === 'dados' ? 'sin dados' : 'le quedó vida';
        cuenta.finales[como] = (cuenta.finales[como] || 0) + 1;
        mira(f.titulo === (gano ? '¡Ganaste!' : 'Fin de la partida'), 'el final no dice lo que pasó', f.titulo, f.r);
        if (!gano) {
          mira(f.texto.includes('Ronda ' + f.c.ronda) && (f.r.motivo === 'dados' ? f.texto.includes('sin dados') && f.saco.mano === 0 && f.saco.dentro === 0 : f.texto.includes(String(f.r.vida)) && f.r.vida > 0), 'el final no explica bien por qué se perdió', f.texto, f.r, f.saco);
          mira(f.consejo.startsWith('Consejo: '), 'al perder no da un consejo', f.consejo);
          // si me sobraron vueltas (y no fue por quedarme sin dados), el consejo lo dice
          if (f.r.motivo !== 'dados') mira(f.consejo.includes('sobraron vueltas') === (f.saco.vueltas > 0), 'el consejo de las vueltas que sobraron no sale cuando toca', f.consejo, f.saco);
        } else { mira(f.logros.includes('campeon'), 'no dio el logro de ganar la partida'); cuenta.masLejos = P.rondas; }
        mira(f.guardado === null, 'quedó una partida guardada después de terminar');
        mira(!!f.record && (f.record.gano || f.record.ronda >= f.c.ronda), 'el récord no recuerda hasta dónde se llegó', f.record, f.c.ronda);
        mira(f.tension === 0 && !f.ultima.clase, 'la música (o la última jugada) sigue tensa en el final', f.tension, f.ultima);
        console.log(`  partida ${n + 1}${conCuidado ? ' (con cuidado)' : ''}: ${gano ? 'GANÓ las 9 rondas' : `perdió en la ronda ${f.c.ronda} (${f.r.motivo === 'dados' ? 'sin dados' : `le quedaron ${f.r.vida} de vida`})`} · ${f.c.objetos.length} objetos · ${f.c.dados.length} dados · ${f.c.monedas} de oro`);
        if (n + 1 < +nPartidas) await p.click('#otraVez');
        break;
      }
    }
  }
} catch (e) { if (e.message !== 'parado') { fallos.push('roto'); console.log('✗ el robot se rompió: ' + e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); } }
for (const x of erroresDePagina.splice(0)) { fallos.push(x); console.log('✗', x); }

await apuntaSonidos();
await b.close();
const nunca = todosLosEfectos.filter(x => !sonidos[x]);
console.log(`\n${cuenta.partidas} partidas · ${cuenta.rondas} rondas (${cuenta.ganadas} ganadas; la más lejana, la ${cuenta.masLejos}) · ${cuenta.jugadas} jugadas (${cuenta.previstas} anunciadas antes de lanzar) · ${cuenta.poderes} con algún poder · ${cuenta.brutales} golpes brutales · ${cuenta.sinDano} sin daño · ${cuenta.revividas} segundas oportunidades · ${cuenta.treboles} con trébol que relanza`);
console.log(`${cuenta.vueltas} vueltas (${cuenta.volteados} dados volteados; ${cuenta.atajos} veces eligió el botón las caras vacías) · fichas ${JSON.stringify(cuenta.fichas)} · ${cuenta.mochis} mochi · ${cuenta.negativos} dados negativos (${cuenta.escudosMios} parados con mi escudo) · ${cuenta.ultimas} últimas jugadas · ${cuenta.tensas} jugadas con la rival casi vencida`);
console.log(`premios ${JSON.stringify(cuenta.premios)} · ${cuenta.compras} compras · ${cuenta.ventas} ventas · ${cuenta.cambios} cambios de ofertas · salir y continuar ${JSON.stringify(cuenta.recargas)} · finales ${JSON.stringify(cuenta.finales)}`);
console.log(`efectos de sonido pedidos: ${Object.keys(sonidos).length} distintos de ${todosLosEfectos.length} (${Object.values(sonidos).reduce((s, x) => s + x, 0)} veces)${nunca.length ? ' · sin pedir: ' + nunca.join(', ') : ''}`);
for (const a of [...new Set(avisos)].slice(0, 10)) console.log('aviso:', a);
console.log(fallos.length ? `\n✗ ${fallos.length} fallos` : '\n✓ sin fallos');
process.exit(fallos.length ? 1 : 0);
