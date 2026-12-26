// Un robot juega PARTIDAS ENTERAS de «El duelo» (9 rondas, con premio y tienda) tocando dados y botones, y revisa cada
// cosa con su propia calculadora (calculadora-aparte.mjs, escrita aparte de las reglas del juego):
//   · al empezar cada ronda: que mis dados sean los de la partida, que mis jugadas, mis descartes y mi mano sean los que
//     tocan, que el cuadro de la rival tenga 5 casillas con lo que le cabe, que cada etiqueta diga su defensa y que cada
//     dado suyo muestre arriba la cara que le tocó;
//   · en cada jugada: que baje la casilla que toca; que cada dado se lance con lo que mostraba y caiga en eso; que la
//     suma, el combo, lo que multiplica y cada objeto den la fuerza correcta (y que el botón y la barra de vida lo
//     anuncien antes); que mis poderes le hagan a la casilla lo que deben; que el daño sea mi fuerza menos su defensa (la
//     mitad con su escudo); que la vida que se ve sea la de las reglas; y que el oro y los descartes cuadren;
//   · MI SACO: que lo lanzado y lo descartado no vuelva en la misma ronda, y que no se pierda ni aparezca ningún dado;
//   · LOS DADOS NEGATIVOS: que un escudo de mi mano los pare (y se gaste), y si no, que pongan el candado, bajen mi dado
//     más alto o saquen un dado, como dice cada uno; que un dado con candado no se pueda lanzar;
//   · DESCARTAR, COMBINAR, las FICHAS y la SEÑORITA MOCHI: que gasten lo que deben y hagan justo lo suyo;
//   · al ganar una ronda: el resumen y que se cobre lo acordado (4 de oro, 8 con la jefa, 1 por cada jugada que sobró…);
//   · EL PREMIO DE LOS TRES: que cada uno pida sus dados y dé lo que ofrecía, y que el saco no baje de 12;
//   · LA TIENDA: que cada compra cobre su precio (con la Membresía, 1 menos) y haga justo lo suyo, que vender devuelva lo
//     acordado y que cambiar las ofertas cueste 1 de oro;
//   · GUARDAR Y CONTINUAR: a veces cierra el juego y vuelve a entrar con «Continuar»: tiene que volver al mismo sitio (la
//     ronda, el premio o la tienda), con lo mismo que llevaba, las mismas ofertas y la misma ronda (el mismo cuadro y la
//     misma mano: salir y entrar no cambia la suerte);
//   · al perder: que diga por qué (le quedó vida, o me quedé sin dados); al ganar la novena: «¡Ganaste!»;
//   · LOS LOGROS, el récord, y EL SONIDO: qué efectos se pidieron y que la música se tense con la rival casi vencida.
// uso: node jugar-solo.mjs <url de la versión web> [partidas=3] [listo=0.85] [cuidado=0.7] [recargas=0.12]
//      Añade ?vel=6 a la dirección para ir más rápido. «listo»: la parte de las veces (de 0 a 1) que el robot lanza su
//      mejor jugada en vez de tocar al azar. «cuidado»: la parte de las partidas en las que cuida sus dados (así llega
//      lejos; en las demás prueba de todo, y suele quedarse sin dados). «recargas»: la parte de las veces que cierra el
//      juego y continúa. Con ?ronda=7&monedas=12&compras=… la primera partida empieza ahí. Con PARAR=1 se detiene en
//      el primer fallo.
import { createRequire } from 'node:module';
import { PRECIOS, MIS_OBJETOS, RANURAS, LADOS, HABILIDADES_APARTE, PARTIDA_APARTE as P, PIDEN, TRATO_APARTE, esCarta, valeAparte, jugadaAparte, casillaAparte, golpeAparte, premioAparte, jugadasAparte, descartesAparte, manoAparte, fusionAparte, altaAparte, bajaAparte, negativoMal } from './calculadora-aparte.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const [url, nPartidas = '3', listo = '0.85', cuidado = '0.7', recargas = '0.12'] = process.argv.slice(2);
if (!url) { console.log('uso: node jugar-solo.mjs <url> [partidas] [listo] [cuidado] [recargas]'); process.exit(2); }
const LISTO = +listo, CUIDADO = +cuidado, RECARGAS = +recargas, PARAR = !!process.env.PARAR, CURIOSO = process.env.CURIOSO ? 1 : 0.6;
// La dirección de la portada (sin las cosas de prueba de la dirección): por ahí se vuelve a entrar para «Continuar».
const PORTADA = (() => { const u = new URL(url); for (const k of [...u.searchParams.keys()]) if (!['vel', 'calidad'].includes(k)) u.searchParams.delete(k); return u.toString(); })();
const azar = n => Math.floor(Math.random() * n), uno = a => a[azar(a.length)], suerte = p => Math.random() < p;
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// --- lo que el robot sabe de un dado por su nombre, sin preguntar a las reglas ---
const esNormal = base => /^(picas|corazones|diamantes|treboles)\d+$/.test(base), ladosDe = base => +base.replace(/\D/g, ''), paloDeBase = base => base.replace(/\d/g, '');
const paloAparte = base => (base === 'neon' ? 'neon' : esNormal(base) ? paloDeBase(base) : null), poderAparte = base => (['dorado', 'ladron', 'dulce'].includes(base) ? base : null);
const dadoAparte = d => ({ clase: d.clase, cara: d.cara, fuera: !!d.fuera, ...(d.clase === 'normal' ? { vale: valeAparte(d.cara), rango: d.cara, palo: paloDeBase(d.base) } : { vale: null, rango: null, palo: null }) });
const cuadroAparte = q => ({ casillas: q.casillas.map(c => ({ dados: c.dados.map(dadoAparte) })), vida: q.vida, vidaMax: q.vidaMax, pase: q.pase, segunda: q.segunda });
const habilidades = caras => caras.filter(x => HABILIDADES_APARTE.includes(x)).length;

const cuenta = { partidas: 0, rondas: 0, ganadas: 0, jugadas: 0, descartes: 0, combinados: 0, fichas: {}, mochis: 0, negativos: 0, escudosMios: 0, poderes: 0, brutales: 0, revividas: 0, sinDano: 0, premios: {}, compras: 0, ventas: 0, cambios: 0, finales: {}, previstas: 0, recargas: {}, tensas: 0, masLejos: 0 };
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
  const j = window.__juego, c = j.corrida(), st = j.st;
  return {
    st: { fase: st.fase, turno: st.turno, jugadas: st.jugadas, tope: st.tope, hechas: st.hechas, roja: st.roja, combinadas: st.combinadas, usados: { ...st.usados } },
    mano: j.mano(), caras: j.caras(), llaves: j.llaves(), candados: j.candados(), saco: j.saco(), cuadro: j.cuadro(), vistas: j.vistas(), c,
    tipos: Object.fromEntries(j.mano().filter(Boolean).map(t => [t, j.dado(t)])), historia: j.historia.length,
    tension: j.sonido.estado().tension, logros: j.coleccion.datos().logros,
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
const deMano = (e, i) => { const t = e.mano[i], d = e.tipos[t]; return { palo: paloAparte(d.base), cara: e.caras[i], poder: poderAparte(d.base), base: d.base, caras: d.caras }; };
const copiaDe = e => { const altos = e.cuadro.casillas.flatMap((c, j) => (j < e.cuadro.ahora ? [] : c.dados.filter(d => !d.fuera && d.clase === 'normal').map(d => valeAparte(d.cara)))); return altos.length ? Math.max(...altos) : 0; };
const contexto = e => ({ objetos: e.c.objetos, copia: copiaDe(e), primera: e.st.hechas === 0, roja: e.st.roja });
function probar(e, sitios) {
  const k = jugadaAparte(sitios.map(i => deMano(e, i)), contexto(e)), g = golpeAparte(cuadroAparte(e.cuadro), e.cuadro.ahora, k, e.c.objetos);
  return { sitios, k, g };
}
// «conCuidado»: reparte sus dados entre las jugadas que le quedan (lo lanzado no vuelve hasta la otra ronda), salvo
// para rematar; y entre dos jugadas parecidas, la que gasta menos dados.
function mejorJugada(e, conCuidado) {
  const libres = e.mano.map((t, i) => (t && !e.candados[i] ? i : -1)).filter(i => i >= 0);
  const mios = e.saco.mano + e.saco.dentro, tope = conCuidado ? Math.max(1, Math.min(P.tiro, Math.ceil(mios / Math.max(1, e.st.jugadas)))) : P.tiro;
  let m = null;
  for (const s of subconjuntos(libres, P.tiro)) {
    // con el Calculabot el primer dado vale el triple: va delante el que más vale
    const orden = e.c.objetos.includes('calculabot') ? [...s].sort((a, b2) => (esCarta(e.caras[b2]) ? valeAparte(e.caras[b2]) : 0) - (esCarta(e.caras[a]) ? valeAparte(e.caras[a]) : 0)) : s;
    const x = probar(e, orden);
    if (conCuidado && s.length > tope && !x.g.vencida && m) continue;
    const v = Math.min(x.g.dano, e.cuadro.vida) + x.g.oro * 0.5 - s.length * (conCuidado ? 5 : 0.001) - (conCuidado && s.length > tope && !x.g.vencida ? 1000 : 0);
    if (!m || v > m.v) m = { ...x, v };
  }
  return m;
}

// --- una jugada entera: quizá un cambio antes (descartar, combinar, una ficha, la Señorita mochi), elegir, lanzar y revisar ---
async function jugada(conCuidado) {
  let e = await estado();
  const i = e.cuadro.ahora, enCasilla = i < P.casillas ? e.cuadro.casillas[i] : null;
  // lo que se ve al empezar la jugada: la defensa de la casilla en su pastilla, sus dados en la línea de juego, las
  // etiquetas de las casillas que quedan, la vida, y la música (tensa cuando a la rival le queda el 30 % o menos)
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
  const tensa = e.cuadro.vida > 0 && e.cuadro.vida <= e.cuadro.vidaMax * 0.3 ? 1 : 0;
  mira(e.tension === tensa, 'la música no está como toca (tensa solo con la rival casi vencida)', { tension: e.tension, vida: e.cuadro.vida, de: e.cuadro.vidaMax });
  if (tensa) cuenta.tensas++;
  if (!e.mano.some(Boolean)) {                         // sin dados: solo queda la ficha verde
    const f = e.c.fichas.indexOf('verde');
    if (!mira(f >= 0, 'me dejó elegir sin dados y sin ficha verde', e.saco)) throw new Error('parado');
    await J(k => window.__juego.usarFicha(k), f); cuenta.fichas.verde = (cuenta.fichas.verde || 0) + 1;
    await p.waitForTimeout(200); await hasta(['elige']);
    e = await estado();
    mira(e.mano.some(Boolean), 'la ficha verde no trajo dados a mi mano', e.saco);
  }
  // 1. a veces, un cambio antes de lanzar
  for (let vuelta = 0; vuelta < 3; vuelta++) {
    const libres = e.mano.map((t, k) => (t ? k : -1)).filter(k => k >= 0), mios = e.saco.mano + e.saco.dentro;
    // una ficha
    if (e.c.fichas.length && suerte(0.45)) {
      const f = azar(e.c.fichas.length), cual = e.c.fichas[f];
      if (cual === 'rosa') { for (const k of libres.slice(0, 1 + azar(3))) await tocar(k); }
      const antes = e, pudo = await J(k => window.__juego.usarFicha(k), f);
      if (pudo) {
        await p.waitForTimeout(250); await hasta(['elige']);
        e = await estado(); cuenta.fichas[cual] = (cuenta.fichas[cual] || 0) + 1;
        mira(e.c.fichas.length === antes.c.fichas.length - 1, 'la ficha no se gastó', cual);
        if (cual === 'azul') mira(e.saco.descartes === antes.saco.descartes + 1, 'la ficha azul no dio un descarte', antes.saco, e.saco);
        if (cual === 'dorada') mira(e.st.jugadas === antes.st.jugadas + 1 && e.st.tope === antes.st.tope + 1, 'la ficha dorada no dio una jugada', antes.st, e.st);
        if (cual === 'roja') mira(e.st.roja === true, 'la ficha roja no quedó puesta para esta jugada');
        if (cual === 'verde') mira(e.saco.usados === 0 && e.saco.todos === antes.saco.todos && e.saco.mano + e.saco.dentro === e.saco.todos, 'la ficha verde no devolvió los dados usados al saco', antes.saco, e.saco);
        if (cual === 'negra') {
          const qa = cuadroAparte(antes.cuadro), dados = qa.casillas[i] ? qa.casillas[i].dados : [], ns = dados.filter(x => !x.fuera && x.clase === 'normal'), roto = ns.length ? ns.reduce((m, y) => (y.vale > m.vale ? y : m)) : dados.find(x => !x.fuera && x.clase === 'escudo');
          if (roto) roto.fuera = true;
          const queda = casillaAparte(dados, antes.cuadro.pase), ahora = e.cuadro.casillas[i] ? casillaAparte(e.cuadro.casillas[i].dados.map(dadoAparte), e.cuadro.pase) : queda;
          mira(ahora.defensa === queda.defensa && ahora.escudos === queda.escudos && e.vistas.defensa === queda.defensa, 'la ficha negra no rompió su dado más alto (o su escudo)', { queda, ahora, ve: e.vistas.defensa });
        }
        if (cual === 'rosa') mira(igual(e.mano, antes.mano) && e.saco.dentro === antes.saco.dentro, 'la ficha rosa cambió algo más que las caras', antes.mano, e.mano);
        if (cual !== 'azul') mira(e.saco.descartes === antes.saco.descartes, 'una ficha cambió mis descartes sin deber', cual);
        if (cual !== 'dorada') mira(e.st.jugadas === antes.st.jugadas, 'una ficha cambió mis jugadas sin deber', cual);
      } else {
        // no se pudo: tiene que ser por lo que dicen las reglas de cada ficha
        const debia = cual === 'roja' ? !e.st.roja : cual === 'verde' ? e.saco.usados > 0 : cual === 'negra' ? (enCasilla ? enCasilla.dados : []).some(d => !d.fuera && (d.clase === 'normal' || d.clase === 'escudo')) : true;
        mira(!debia, 'no dejó usar una ficha que sí se podía usar', cual, e.saco, e.st);
        await soltarTodo();
      }
      continue;
    }
    // la Señorita mochi (una vez por ronda): lanza otra vez los dados elegidos
    if (e.c.objetos.includes('mochi') && !e.st.usados.mochi && suerte(0.4)) {
      const antes = e;
      for (const k of libres.slice(0, 1 + azar(3))) await tocar(k);
      mira(await J(() => window.__juego.usarMochi()), 'no dejó usar la Señorita mochi con dados elegidos');
      await p.waitForTimeout(250); await hasta(['elige']);
      e = await estado(); cuenta.mochis++;
      mira(e.st.usados.mochi === true && igual(e.mano, antes.mano) && e.saco.dentro === antes.saco.dentro, 'la Señorita mochi cambió algo más que las caras', antes.mano, e.mano);
      for (const k of libres.slice(0, 1)) await tocar(k);
      mira(!(await J(() => window.__juego.usarMochi())), 'dejó usar la Señorita mochi dos veces en la misma ronda');
      await soltarTodo();
      continue;
    }
    // combinar dos dados normales del mismo tamaño (con cuidado: solo si me sobran dados)
    if (suerte(0.35) && e.st.combinadas === 0 && e.c.dados.length > (conCuidado ? 17 : P.minSaco)) {
      const pares = [];
      for (const a of libres) for (const c of libres) if (a < c) { const da = e.tipos[e.mano[a]], dc = e.tipos[e.mano[c]]; if (esNormal(da.base) && esNormal(dc.base) && ladosDe(da.base) === ladosDe(dc.base) && ladosDe(da.base) < 20) pares.push([a, c]); }
      if (pares.length) {
        const [a, c] = uno(pares), antes = e, da = e.tipos[e.mano[a]], dc = e.tipos[e.mano[c]];
        await tocar(a); await tocar(c);
        mira(await J(() => window.__juego.sePuedenFundir()), 'no dejó combinar dos dados del mismo tamaño', da.base, dc.base);
        await p.click('#combinar');
        await p.waitForTimeout(250); await hasta(['elige']);
        e = await estado(); cuenta.combinados++;
        const esperado = fusionAparte({ lados: ladosDe(da.base), palo: paloDeBase(da.base), caras: da.caras }, { lados: ladosDe(dc.base), palo: paloDeBase(dc.base), caras: dc.caras }), nuevo = e.mano[a] ? e.tipos[e.mano[a]] : null;
        mira(!!nuevo && nuevo.base === esperado.palo + esperado.lados && igual(nuevo.caras.map(String).sort(), esperado.caras.map(String).sort()), 'combinar no dio el dado acordado', nuevo, esperado);
        mira(e.caras[a] === altaAparte(esperado.caras) && e.mano[c] === null, 'el dado combinado no llegó mostrando su cara más alta (o no dejó libre el otro sitio)', e.caras[a], altaAparte(esperado.caras));
        mira(e.c.dados.length === antes.c.dados.length - 1 && e.saco.todos === antes.saco.todos - 1 && e.st.combinadas === 1, 'combinar no dejó un dado menos en la partida', antes.c.dados.length, e.c.dados.length);
        // una sola combinación por jugada
        const otros = e.mano.map((t, k) => (t ? k : -1)).filter(k => k >= 0), otra = otros.flatMap(x => otros.filter(y => y > x && esNormal(e.tipos[e.mano[x]].base) && e.tipos[e.mano[x]].base.replace(/\D/g, '') === e.tipos[e.mano[y]].base.replace(/\D/g, '') && esNormal(e.tipos[e.mano[y]].base) && ladosDe(e.tipos[e.mano[x]].base) < 20).map(y => [x, y]))[0];
        if (otra) { await tocar(otra[0]); await tocar(otra[1]); mira(!(await J(() => window.__juego.sePuedenFundir())), 'dejó combinar dos veces en la misma jugada'); await soltarTodo(); }
        continue;
      }
    }
    // descartar los dados más flojos (con cuidado: solo si después me quedan dados para todas mis jugadas)
    if (e.saco.descartes > 0 && e.saco.dentro > 0 && suerte(0.4)) {
      const flojos = libres.filter(k => esCarta(e.caras[k]) && valeAparte(e.caras[k]) <= 3).slice(0, 1 + azar(3));
      if (flojos.length && (!conCuidado || mios - flojos.length >= e.st.jugadas * 3)) {
        const antes = e;
        for (const k of flojos) await tocar(k);
        await p.click('#descartar');
        await p.waitForTimeout(250); await hasta(['elige']);
        e = await estado(); cuenta.descartes++;
        const llegan = Math.min(flojos.length, antes.saco.dentro);
        mira(e.saco.descartes === antes.saco.descartes - 1 && e.saco.dentro === antes.saco.dentro - llegan && e.saco.usados === antes.saco.usados + flojos.length && e.saco.mano === antes.saco.mano - flojos.length + llegan,
          'descartar no hizo lo acordado (lo descartado no vuelve; llegan otros tantos del saco)', antes.saco, e.saco, flojos.length);
        mira(antes.mano.every((t, k) => flojos.includes(k) || t === null || e.mano[k] === t), 'descartar movió dados que no eran', antes.mano, e.mano);
        continue;
      }
    }
    break;
  }
  // sin descartes, el botón de descartar no hace nada
  if (e.saco.descartes === 0 && e.saco.dentro > 0 && suerte(0.3)) {
    const k = e.mano.findIndex(Boolean);
    await tocar(k);
    mira(await J(() => document.getElementById('descartar').disabled), 'dejó descartar sin descartes');
    await soltarTodo();
  }
  // 2. elijo: mi mejor jugada (o una cualquiera, para probar de todo)
  const libres = e.mano.map((t, k) => (t && !e.candados[k] ? k : -1)).filter(k => k >= 0);
  if (!mira(libres.length > 0, 'no me queda ningún dado que pueda lanzar', e.mano, e.candados)) throw new Error('parado');
  await soltarTodo();
  let m = suerte(LISTO) ? mejorJugada(e, conCuidado) : probar(e, [...libres].sort(() => Math.random() - 0.5).slice(0, 1 + azar(Math.min(conCuidado ? 3 : P.tiro, libres.length))));
  // por curiosidad: si tengo un trébol en la mano y cabe, lo lanzo también (lo que relanza no se puede saber antes)
  const trebol = libres.find(k => e.caras[k] === 'trebol' && !m.sitios.includes(k));
  if (trebol !== undefined && m.sitios.length < P.tiro && suerte(CURIOSO)) m = probar(e, [...m.sitios, trebol]);
  // un dado con candado no se puede lanzar; y más de 5 dados, tampoco
  const cerrado = e.candados.findIndex(Boolean);
  if (cerrado >= 0 && suerte(0.5)) { await tocar(cerrado); mira(await J(() => document.getElementById('lanzar').disabled), 'dejó lanzar un dado con candado'); await tocar(cerrado); }
  if (libres.length > P.tiro && suerte(0.15)) { for (const k of libres.slice(0, P.tiro + 1)) await tocar(k); mira(await J(() => document.getElementById('lanzar').disabled), 'dejó lanzar más de 5 dados'); await soltarTodo(); }
  for (const k of m.sitios) await tocar(k);
  // lo que anuncia el juego antes de lanzar: la fuerza y el daño (si un trébol va a relanzar, todavía no se sabe)
  const visto = await J(() => ({ prever: window.__juego.prever(), vida: document.getElementById('vidaNumero').textContent, boton: document.getElementById('lanzar').textContent }));
  if (mira(!!visto.prever, 'el juego no anuncia la jugada elegida', m.sitios) && !visto.prever.duda) {
    cuenta.previstas++;
    mira(visto.prever.total === m.k.total && visto.prever.jugada === m.k.id && visto.prever.dano === m.g.dano && visto.prever.vencida === m.g.vencida, 'lo que anuncia el juego antes de lanzar no es lo que cuenta la calculadora', visto.prever, { total: m.k.total, jugada: m.k.id, dano: m.g.dano });
    mira(visto.boton.includes('fuerza ' + m.k.total), 'el botón no dice la fuerza de la jugada', visto.boton, m.k.total);
    const quita = Math.min(e.cuadro.vida, m.g.dano);
    mira(quita ? visto.vida.replace(/\s/g, '') === `${e.cuadro.vida}−${quita}` : visto.vida.trim() === String(e.cuadro.vida), 'la barra de vida no anuncia el daño de la jugada', visto.vida, quita);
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
  // el trébol solo relanza los flojos (1 y 2; con el Dado de pan, el 1 ya no es flojo)
  const hayTrebol = jug.primeras.includes('trebol'), pan = antes.c.objetos.includes('pan');
  const flojos = hayTrebol ? jug.primeras.map((c, k) => (esCarta(c) && valeAparte(c) <= 2 && !(pan && c === 1) ? k : -1)).filter(k => k >= 0) : [];
  mira(igual(jug.relanzados, flojos) && jug.finales.every((c, k) => (flojos.includes(k) ? dados[k].caras.includes(c) : c === jug.primeras[k])), 'el trébol no relanzó justo los dados flojos', jug.primeras, jug.relanzados, jug.finales);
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
    mira(e2.saco.descartes === antes.saco.descartes + (k.dulce ? 1 : 0), 'los descartes no cuadran después de la jugada', antes.saco, e2.saco, k.dulce);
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
  const e = await J(() => ({ c: window.__juego.corrida(), st: { jugadas: window.__juego.st.jugadas, hechas: window.__juego.st.hechas }, suma: document.querySelector('#resCobro .suma').textContent.trim(), titulo: document.getElementById('resTitulo').textContent, sub: document.getElementById('resSub').textContent, logros: window.__juego.coleccion.datos().logros }));
  const esperado = premioAparte(e.st.jugadas, e.c.ronda, e.c.objetos, e.c.monedas), jefa = e.c.ronda % P.jefaCada === 0;
  mira(e.suma === '+' + esperado, 'el resumen no anuncia el oro acordado', e.suma, esperado);
  mira(e.titulo === (jefa ? '¡Jefa vencida!' : `¡Ronda ${e.c.ronda} ganada!`) && e.sub.startsWith(`Con ${e.st.hechas} jugada`), 'el resumen no dice la ronda ganada ni con cuántas jugadas', e.titulo, e.sub, e.st);
  mira(e.logros.includes('primera') && (!jefa || e.logros.includes('jefa')) && (e.st.hechas !== 1 || e.logros.includes('unaMano')), 'faltan logros al ganar la ronda', e.logros, e.st, e.c.ronda);
  await p.click('#resSeguir');
  await hasta(['premio']);
  const c = await J(() => window.__juego.corrida());
  mira(c.monedas === e.c.monedas + esperado && c.ronda === e.c.ronda + 1, 'al ganar la ronda no se cobró lo acordado', { antes: e.c.monedas, despues: c.monedas, esperado, sobran: e.st.jugadas, ronda: e.c.ronda, objetos: e.c.objetos });
  cuenta.ganadas++; cuenta.masLejos = Math.max(cuenta.masLejos, e.c.ronda);
}
// --- el premio de los tres: a veces paso; si no, elijo a uno que pueda pagar, le doy sus dados y miro lo que da ---
async function premio(conCuidado) {
  if (suerte(RECARGAS)) await recargar('premio');
  const e = await J(() => ({ c: window.__juego.corrida(), o: window.__juego.premio(), g: window.__juego.guardado() }));
  mira(!!e.g && e.g.donde === 'premio' && igual(e.g.premios, e.o.ofertas), 'el premio no quedó guardado', e.g && e.g.donde);
  for (const q of ['angel', 'johnny', 'diablo']) mira(await p.$eval(`#tratos button[data-quien="${q}"]`, x => !x.disabled) === (e.c.dados.length - PIDEN[q] >= P.minSaco), 'un premio se ofrece (o no) cuando no toca', q, e.c.dados.length);
  const piden = await p.$$eval('#tratos .trato', els => Object.fromEntries(els.map(el => [el.querySelector('button[data-quien]').dataset.quien, el.querySelector('.pide').textContent])));
  for (const q of ['angel', 'johnny', 'diablo']) mira(String(piden[q]).includes(`Te pide ${PIDEN[q]} dado`), 'un trato no pide los dados acordados', q, piden[q]);
  // lo que ofrece cada uno tiene que ser algo que exista y que sirva
  const o = e.o.ofertas;
  mira(['cara', 'nivel', 'oro'].includes(o.angel.que) && ['fichas', 'dado'].includes(o.johnny.que) && ['objeto', 'dado'].includes(o.diablo.que) && (o.diablo.que !== 'objeto' || (o.diablo.objeto in MIS_OBJETOS && !e.c.objetos.includes(o.diablo.objeto) && e.c.objetos.length < P.objetos))
    && (o.johnny.que !== 'fichas' || o.johnny.oro === TRATO_APARTE.oro) && (o.angel.que !== 'oro' || o.angel.oro === TRATO_APARTE.angel), 'los tres ofrecen algo raro', o);
  const pueden = ['angel', 'johnny', 'diablo'].filter(q => e.c.dados.length - PIDEN[q] >= (conCuidado ? 17 : P.minSaco));
  if (!pueden.length || suerte(conCuidado ? 0.1 : 0.25)) { await p.click('#premioPaso'); await hasta(['tienda']); cuenta.premios.paso = (cuenta.premios.paso || 0) + 1; const c = await J(() => window.__juego.corrida()); mira(igual(c.dados, e.c.dados) && c.monedas === e.c.monedas && igual(c.fichas, e.c.fichas) && igual(c.objetos, e.c.objetos), 'pasar del premio cambió algo'); return; }
  const quien = uno(pueden), of = o[quien], pide = PIDEN[quien];
  await p.click(`#tratos button[data-quien="${quien}"]`);
  // doy mis dados más sencillos: los normales de 6 sin caras de habilidad primero
  const peso = d => (esNormal(d.base) ? ladosDe(d.base) : 30) + habilidades(d.caras) * 10, pago = [...e.c.dados].sort((a, c) => peso(a) - peso(c)).slice(0, pide).map(d => d.k);
  mira(await p.$eval('#pagoDar', x => x.disabled), 'dejó aceptar el premio sin dar los dados');
  for (const k of pago) await p.click(`#pagoDados .dadito[data-k="${k}"]`);
  let mejora = null;
  if (quien === 'angel' && of.que !== 'oro') {
    // los dados que brillan (a los que les cabe la mejora): entre los normales, justo los que dice la calculadora
    const brillan = await p.$$eval('#pagoDados .dadito.valido:not(.marcado)', els => els.map(el => +el.dataset.k));
    const normales = e.c.dados.filter(d => !pago.includes(d.k) && esNormal(d.base)), sirven = normales.filter(d => (of.que === 'cara' ? habilidades(d.caras) < RANURAS[ladosDe(d.base)] : ladosDe(d.base) < 20));
    mira(igual(normales.filter(d => brillan.includes(d.k)).map(d => d.k).sort(), sirven.map(d => d.k).sort()), 'el ángel no deja mejorar justo los dados a los que les cabe', of, brillan, sirven.map(d => d.k));
    if (!mira(brillan.length > 0, 'el ángel ofrece una mejora que no le cabe a ningún dado', of)) { await p.click('#pagoVolver'); await p.click('#premioPaso'); await hasta(['tienda']); return; }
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
    if (of.que === 'cara') { const y = [...mejora.caras]; y[y.indexOf(bajaAparte(mejora.caras))] = of.cara; mira(igual(d.caras, y) && d.base === mejora.base, 'el ángel no puso la cara en el número más bajo del dado', mejora, d); }
    else mira(ladosDe(d.base) === LADOS[LADOS.indexOf(ladosDe(mejora.base)) + 1] && paloDeBase(d.base) === paloDeBase(mejora.base) && habilidades(d.caras) === habilidades(mejora.caras), 'el ángel no subió el dado de nivel', mejora, d);
  }
  // los demás dados, intactos
  mira(c.dados.filter(d => !mejora || d.k !== mejora.k).every(d => { const era = e.c.dados.find(x => x.k === d.k); return !era || igual(era, d); }), 'el premio cambió dados que no eran');
}
// --- la tienda: compro algo de lo que alcance, a veces vendo o cambio las ofertas, y sigo ---
async function tienda(conCuidado) {
  if (suerte(RECARGAS)) await recargar('tienda');
  for (let vuelta = 0; vuelta < 7; vuelta++) {
    const e = await J(() => ({ c: window.__juego.corrida(), t: window.__juego.tienda(), g: window.__juego.guardado(), oro: document.getElementById('tiendaMonedas').textContent }));
    const en = e.t.ofertas.map((id, i) => ({ id, i })).filter(x => x.id), precio = id => Math.max(1, PRECIOS[id] - (e.c.objetos.includes('membresia') && id !== 'objeto-membresia' ? 1 : 0));
    mira(e.t.ofertas.length === 7 && new Set(en.map(x => x.id)).size === en.length && en.every(x => x.id in PRECIOS), 'la tienda ofrece algo raro', e.t.ofertas);
    mira(!!e.g && e.g.donde === 'tienda' && igual(e.g.ofertas, e.t.ofertas) && igual(loQueLleva(e.g.corrida), loQueLleva(e.c)), 'la tienda no quedó guardada como está', e.g && e.g.donde);
    mira(+e.oro === e.c.monedas, 'la tienda no enseña mi oro', e.oro, e.c.monedas);
    // el precio de cada tablilla es el acordado
    const precios = await p.$$eval('#mostrador .tabla[data-i]', els => els.map(el => [el.dataset.id, parseInt(el.querySelector('.precio').textContent.replace(/\D/g, ''), 10)]));
    mira(precios.every(([id, n]) => n === precio(id)), 'una tablilla no enseña su precio', precios.filter(([id, n]) => n !== precio(id)));
    let alcanza = en.filter(x => precio(x.id) <= e.c.monedas);
    if (conCuidado) {                                  // cuida sus dados: no los corta, y si le faltan compra dados normales antes que nada
      alcanza = alcanza.filter(x => x.id !== 'tijera');
      const dados = alcanza.filter(x => x.id.startsWith('normal-') || x.id.startsWith('dado-'));
      if (e.c.dados.length < 19 && dados.length) alcanza = dados;
    }
    if (alcanza.length && suerte(0.85)) {
      const x = uno(alcanza), cuesta = precio(x.id);
      await p.click(`#mostrador .tabla[data-i="${x.i}"]`);
      const validos = await p.$$eval('#misDados .dadito.valido', els => els.map(el => +el.dataset.k));
      let k = null;
      if (validos.length) { k = uno(validos); await p.click(`#misDados .dadito[data-k="${k}"]`); }
      else if (await p.$('#comprar:not([disabled])')) await p.click('#comprar');
      else { await p.click(`#mostrador .tabla[data-i="${x.i}"]`); continue; }      // (ya no se puede: p. ej. no caben más objetos)
      const c = await J(() => window.__juego.corrida()), era = k !== null ? e.c.dados.find(d => d.k === k) : null, d = k !== null ? c.dados.find(y => y.k === k) : null, tipo = x.id.split('-')[0], cosa = x.id.slice(x.id.indexOf('-') + 1);
      cuenta.compras++;
      mira(c.monedas === e.c.monedas - cuesta, 'la compra no cobró su precio', x.id, { antes: e.c.monedas, despues: c.monedas, cuesta });
      const efecto = tipo === 'objeto' ? c.objetos.length === e.c.objetos.length + 1 && c.objetos.includes(cosa) && c.objetos.length <= P.objetos
        : tipo === 'ficha' ? c.fichas.length === e.c.fichas.length + 1 && c.fichas[c.fichas.length - 1] === cosa && c.fichas.length <= P.fichas
          : tipo === 'dado' || tipo === 'normal' ? c.dados.length === e.c.dados.length + 1 && c.dados[c.dados.length - 1].base === cosa
            : tipo === 'cara' ? !!d && igual(d.caras, (y => { const z = [...y]; z[z.indexOf(bajaAparte(y))] = cosa; return z; })(era.caras))
              : x.id === 'tijera' ? c.dados.length === e.c.dados.length - 1 && !d && c.dados.length >= P.minSaco
                : tipo === 'tinte' ? !!d && d.base === cosa + ladosDe(era.base) && igual(d.caras, era.caras)
                  : x.id === 'descarte' ? c.descartes === e.c.descartes + 1 : false;
      mira(efecto, 'la compra no hizo lo suyo', x.id, k);
      mira((await J(() => window.__juego.tienda().ofertas))[x.i] === null, 'lo comprado sigue colgado en el mostrador', x.id);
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
  mira(e.saco.descartes === descartesAparte(e.c.objetos, e.c.descartes - P.descartes), 'los descartes de la ronda no son los que tocan', e.saco, e.c.descartes, e.c.objetos);
  mira(e.saco.todos === e.c.dados.length && e.saco.usados === 0 && e.saco.mano === Math.min(manoAparte(e.c.objetos), e.c.dados.length) && e.saco.dentro === e.saco.todos - e.saco.mano, 'mi saco no empieza con todos mis dados', e.saco, e.c.dados.length);
  mira(e.cuadro.casillas.length === P.casillas && e.cuadro.casillas.every(c => c.dados.length <= P.porCasilla * (jefa ? 2 : 1)) && e.cuadro.jefa === jefa && e.cuadro.vida === e.cuadro.vidaMax, 'el cuadro de la rival no es como toca', e.c.ronda, e.cuadro.casillas.map(c => c.dados.length));
  mira(!e.cuadro.casillas[0].dados.some(d => d.clase === 'negativo'), 'un dado negativo en la primera casilla', e.cuadro.casillas[0].dados);
  if (e.c.objetos.includes('extintor')) mira(e.cuadro.casillas[0].dados.length === 0, 'el Extintor no dejó vacía la primera casilla');
  // mis dados en la mano son dados de mi partida, con sus caras, y muestran una de ellas
  const llaves = new Set(e.llaves.filter(k => k !== null));
  mira(llaves.size === e.saco.mano && e.mano.every((t, i) => !t || (e.c.dados.some(d => d.k === e.llaves[i] && d.base === e.tipos[t].base && igual(d.caras, e.tipos[t].caras)) && e.tipos[t].caras.includes(e.caras[i]))), 'un dado de mi mano no es de mi partida (o muestra una cara que no tiene)', e.mano, e.llaves);
  mira(e.c.fichas.length <= P.fichas && e.c.objetos.length <= P.objetos && e.c.dados.length >= P.minSaco, 'llevo más de lo que cabe (o menos dados de los que debe quedar)', e.c.fichas, e.c.objetos, e.c.dados.length);
  mira(!!g && g.v === 5 && g.donde === 'ronda' && g.corrida.ronda === e.c.ronda, 'la ronda no quedó guardada para continuar', g && [g.v, g.donde, g.corrida.ronda]);
  mira(e.tension === 0, 'la música empieza tensa');
}

// ================================================================ las partidas
try {
  for (let n = 0; n < +nPartidas; n++) {
    let d = await hasta(['portada', 'elige', 'premio', 'tienda']);
    if (d === 'portada') { await p.click('#jugar'); d = await hasta(['elige', 'premio', 'tienda']); }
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
        const f = await J(() => ({ titulo: document.getElementById('finTitulo').textContent, texto: document.getElementById('finTexto').textContent, consejo: document.getElementById('finConsejo').hidden ? '' : document.getElementById('finConsejo').textContent, r: window.__juego.st.resultado, c: window.__juego.corrida(), saco: window.__juego.saco(), guardado: window.__juego.guardado(), record: window.__juego.record(), logros: window.__juego.coleccion.datos().logros, tension: window.__juego.sonido.estado().tension }));
        const gano = f.r.gano && f.c.ronda === P.rondas, como = gano ? 'ganó' : f.r.motivo === 'dados' ? 'sin dados' : 'le quedó vida';
        cuenta.finales[como] = (cuenta.finales[como] || 0) + 1;
        mira(f.titulo === (gano ? '¡Ganaste!' : 'Fin de la partida'), 'el final no dice lo que pasó', f.titulo, f.r);
        if (!gano) {
          mira(f.texto.includes('Ronda ' + f.c.ronda) && (f.r.motivo === 'dados' ? f.texto.includes('sin dados') && f.saco.mano === 0 && f.saco.dentro === 0 : f.texto.includes(String(f.r.vida)) && f.r.vida > 0), 'el final no explica bien por qué se perdió', f.texto, f.r, f.saco);
          mira(f.consejo.startsWith('Consejo: '), 'al perder no da un consejo', f.consejo);
        } else { mira(f.logros.includes('campeon'), 'no dio el logro de ganar la partida'); cuenta.masLejos = P.rondas; }
        mira(f.guardado === null, 'quedó una partida guardada después de terminar');
        mira(!!f.record && (f.record.gano || f.record.ronda >= f.c.ronda), 'el récord no recuerda hasta dónde se llegó', f.record, f.c.ronda);
        mira(f.tension === 0, 'la música sigue tensa en el final');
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
console.log(`\n${cuenta.partidas} partidas · ${cuenta.rondas} rondas (${cuenta.ganadas} ganadas; la más lejana, la ${cuenta.masLejos}) · ${cuenta.jugadas} jugadas (${cuenta.previstas} anunciadas antes de lanzar) · ${cuenta.poderes} con algún poder · ${cuenta.brutales} golpes brutales · ${cuenta.sinDano} sin daño · ${cuenta.revividas} segundas oportunidades · ${cuenta.tensas} jugadas con la música tensa`);
console.log(`${cuenta.descartes} descartes · ${cuenta.combinados} dados combinados · fichas ${JSON.stringify(cuenta.fichas)} · ${cuenta.mochis} mochi · ${cuenta.negativos} dados negativos (${cuenta.escudosMios} parados con mi escudo)`);
console.log(`premios ${JSON.stringify(cuenta.premios)} · ${cuenta.compras} compras · ${cuenta.ventas} ventas · ${cuenta.cambios} cambios de ofertas · salir y continuar ${JSON.stringify(cuenta.recargas)} · finales ${JSON.stringify(cuenta.finales)}`);
console.log(`efectos de sonido pedidos: ${Object.keys(sonidos).length} distintos de ${todosLosEfectos.length} (${Object.values(sonidos).reduce((s, x) => s + x, 0)} veces)${nunca.length ? ' · sin pedir: ' + nunca.join(', ') : ''}`);
for (const a of [...new Set(avisos)].slice(0, 10)) console.log('aviso:', a);
console.log(fallos.length ? `\n✗ ${fallos.length} fallos` : '\n✓ sin fallos');
process.exit(fallos.length ? 1 : 0);
