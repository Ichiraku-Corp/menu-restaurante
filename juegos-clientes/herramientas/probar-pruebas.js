// ROBOT DE LA SALA DE PRUEBAS: abre la página en un navegador sin ventana y juega las cinco pruebas tocando los botones
// de verdad, bien y mal, para ver que ninguna se rompa, que lleguen a su final y que las cuentas cuadren.
//   1) servir la carpeta:  node juego-dados/herramientas/servidor.js juegos-clientes/pruebas 8084
//   2) el robot:           node juegos-clientes/herramientas/probar-pruebas.js [ancho] [alto] [carpeta para capturas]
// Con alto > ancho hace de teléfono en vertical (la sala se dibuja girada). PUERTO=8084 y VEL=3 se pueden cambiar.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');

const [ancho = '844', alto = '390', carpeta = ''] = process.argv.slice(2);
const PUERTO = process.env.PUERTO || 8084, VEL = +process.env.VEL || 3, vertical = +alto > +ancho;
const fallos = [], notas = [];
const exige = (ok, texto) => { if (!ok) fallos.push(texto); return ok; };
const RECETAS_MARCHA = { tonkotsu: ['caldo', 'fideos', 'chashu', 'huevo-marinado'], miso: ['caldo', 'fideos', 'maiz', 'cebollin'], shoyu: ['caldo', 'fideos', 'nori', 'naruto'], gyozas: ['masa-gyoza', 'cerdo', 'cebollin'] };

(async () => {
  const navegador = await chromium.launch();
  const contexto = await navegador.newContext({ viewport: { width: +ancho, height: +alto }, deviceScaleFactor: 1, hasTouch: vertical, isMobile: vertical });
  const page = await contexto.newPage();
  page.on('pageerror', e => fallos.push('ERROR en la página: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') fallos.push('consola: ' + m.text()); });
  page.on('requestfailed', r => fallos.push('no cargó: ' + r.url()));
  page.on('response', r => { if (r.status() >= 400) fallos.push(r.status() + ' ' + r.url()); });
  if (carpeta) fs.mkdirSync(carpeta, { recursive: true });
  const foto = async nombre => { if (carpeta) await page.screenshot({ path: path.join(carpeta, nombre + '.png') }); };
  const pausa = ms => page.waitForTimeout(ms);
  const tocar = sel => (vertical ? page.tap(sel) : page.click(sel));
  const abajo = sel => page.dispatchEvent(sel, 'pointerdown');
  const ojo = f => page.evaluate(f);

  await page.goto(`http://localhost:${PUERTO}/index.html?vel=${VEL}`);
  await page.waitForFunction(() => window.__sala);
  await pausa(500);

  // ---------------------------------------------------------------- el menú
  exige((await page.locator('.tarjeta').count()) === 5, 'El menú no tiene 5 tarjetas');
  exige((await ojo(() => document.getElementById('lienzo').dataset.girado)) === (vertical ? '1' : '0'), 'La sala no se giró como tocaba');
  exige(await ojo(() => [...document.images].every(i => i.complete && i.naturalWidth > 0)), 'Hay dibujos del menú sin cargar');
  await foto('00-menu');
  // el sonido se apaga y se prende
  await tocar('#bSonido'); exige(await ojo(() => document.getElementById('bSonido').classList.contains('no')), 'El botón de sonido no apagó');
  await tocar('#bSonido'); exige(await ojo(() => !document.getElementById('bSonido').classList.contains('no')), 'El botón de sonido no volvió a prender');

  async function entrar(id, opcion = 'jugar', sacarFoto = false) {
    await tocar(`[data-juego="${id}"]`);
    await page.waitForSelector('.cartel');
    exige((await page.locator('.cartel .pasos li').count()) === 3, `${id}: la explicación no tiene 3 pasos`);
    exige(await ojo(() => { const c = document.querySelector('.cartel'), b = c.querySelector('.botonera'); return b.scrollWidth <= c.clientWidth && c.scrollHeight <= c.clientHeight + 1; }), `${id}: la explicación no cabe en su cartel`);
    if (sacarFoto) await foto(`${id}-0-explica`);
    await tocar(`.cartel [data-valor="${opcion}"]`);
  }
  async function final(id, nombre) {
    await page.waitForSelector('.cartel.final', { timeout: 30000 });
    await pausa(250);
    exige(await ojo(() => { const c = document.querySelector('.cartel'); return c.scrollHeight <= c.clientHeight + 1 && c.querySelector('.cifras').scrollWidth <= c.clientWidth; }), `${id}: el cartel del final no cabe`);
    if (nombre) await foto(nombre);
    return ojo(() => document.querySelector('.cartel h2').textContent);
  }
  const alMenu = async () => { await tocar('.cartel [data-valor="menu"]'); await pausa(200); exige(await ojo(() => !document.getElementById('capaMenu').hidden && window.__sala.actual() === null), 'No volvió al menú'); };

  // ---------------------------------------------------------------- 1 · ¿Pica o no pica?
  async function pica(manera) {      // 'lee' (mira la cara) | 'come' (se las come todas)
    for (let v = 0; v < 9000; v++) {
      const e = await ojo(() => { const s = window.__pica.st; return { fase: s.fase, dice: s.d && s.d.dice, picara: s.d && s.d.picara, puede: s.puedePreguntar, i: s.i }; });
      if (e.fase === 'fin') break;
      if (e.fase === 'elige') {
        if (manera === 'lee' && e.puede && e.i === 2) { await tocar('#picaSegura'); await pausa(60); continue; }
        const creoQuePica = e.picara ? !e.dice : e.dice;
        await tocar(manera === 'come' || !creoQuePica ? '#picaComer' : '#picaPasar');
      }
      await pausa(50);
    }
    const s = await ojo(() => { const s = window.__pica.st; return { yo: s.yo, imo: s.imo, h: s.historia }; });
    exige(s.h.length === 15, `pica: se jugaron ${s.h.length} gyozas, no 15`);
    exige(s.yo === s.h.reduce((a, x) => a + x.yo, 0) && s.imo === s.h.reduce((a, x) => a + x.imo, 0), 'pica: el marcador no cuadra con lo jugado');
    for (const n of [0, 1, 2]) exige(s.h.filter(x => x.plato === n && x.picaba).length === 2, `pica: el plato ${n + 1} no traía 2 picantes`);
    exige(s.h.every(x => (x.accion === 'comer') === (x.picaba ? x.imo === 2 : x.yo === 1) && (x.accion === 'pasar') === (x.picaba ? x.yo === 2 : x.imo === 2)), 'pica: algún punto se dio mal');
    return s;
  }
  await entrar('pica', 'jugar', true);
  await page.waitForFunction(() => window.__pica && window.__pica.st.fase === 'elige', null, { timeout: 20000 });
  await pausa(250); await foto('pica-1-ofrece');
  let r = await pica('lee'), titulo = await final('pica', 'pica-2-final');
  notas.push(`¿Pica?: leyendo la cara ${r.yo}-${r.imo} → «${titulo}»`);
  exige(titulo === (r.yo > r.imo ? '¡Le ganaste a Imo!' : r.yo < r.imo ? 'Ganó Imo' : 'Empate'), 'pica: el título del final no corresponde');
  // «Otra vez» (ya en nivel 2 si ganó) comiéndoselas todas: tiene que ganar Imo
  await tocar('.cartel [data-valor="otra"]');
  await page.waitForFunction(() => window.__pica.st.historia.length === 0 && window.__pica.st.fase === 'elige', null, { timeout: 20000 });
  r = await pica('come'); titulo = await final('pica');
  notas.push(`¿Pica?: comiéndoselas todas ${r.yo}-${r.imo} → «${titulo}»`);
  exige(r.yo === 9 && r.imo === 12 && titulo === 'Ganó Imo', 'pica: comérselas todas debería dar 9-12 y ganar Imo');
  await alMenu();

  // ---------------------------------------------------------------- 2 · El tazón perfecto
  async function tazonJuego(manera) {      // 'bien' (sigue las recetas vivas y lo que vale 6) | 'pasa' (deja pasar todo lo que puede)
    const vistos = [];
    for (let v = 0; v < 9000; v++) {
      const e = await ojo(() => { const s = window.__tazon.st; return { fase: s.fase, n: s.n, tomadas: s.tomadas.length, pasadas: s.pasadas.length, ultimo: s.ultimo }; });
      if (e.fase === 'fin') break;
      if (e.fase === 'elige') {
        const toma = manera === 'bien' && await ojo(() => !!document.querySelector('.rec.toca') || +document.querySelector('.carta.llega .vale').textContent >= 6);
        await tocar(toma ? '#tazonTomar' : '#tazonPasar');
      } else if (e.fase === 'resultado') {
        exige(e.tomadas === 5 && e.pasadas === 3, `tazón: el cliente ${e.n + 1} terminó con ${e.tomadas} en el tazón y ${e.pasadas} pasados`);
        vistos.push(e.ultimo);
        if (manera === 'bien' && e.n === 0) await foto('tazon-2-resultado');
        await tocar('#tazonSigue');
      }
      await pausa(45);
    }
    const s = await ojo(() => { const s = window.__tazon.st; return { estrellas: s.estrellas, puntos: s.puntos, recetas: s.recetas }; });
    exige(s.estrellas.length === 5 && s.estrellas.every(x => x >= 1 && x <= 3), 'tazón: las estrellas no son 5 notas de 1 a 3');
    exige(s.puntos === vistos.reduce((a, x) => a + x.total, 0), 'tazón: los puntos no cuadran con los tazones');
    exige(vistos.every(x => x.total <= x.mejor && x.estrellas === (x.total >= x.mejor * 0.8 ? 3 : x.total >= x.mejor * 0.5 ? 2 : 1)), 'tazón: alguna nota no corresponde a su tazón');
    return s;
  }
  await entrar('tazon', 'jugar', true);
  await page.waitForFunction(() => window.__tazon && window.__tazon.st.fase === 'elige', null, { timeout: 20000 });
  await pausa(300); await foto('tazon-1-elige');
  r = await tazonJuego('bien'); titulo = await final('tazon', 'tazon-3-final');
  notas.push(`Tazón: siguiendo recetas ${r.estrellas.join('+')} estrellas, ${r.puntos} puntos, ${r.recetas} recetas → «${titulo}»`);
  await tocar('.cartel [data-valor="otra"]');
  await page.waitForFunction(() => window.__tazon.st.estrellas.length === 0 && window.__tazon.st.fase === 'elige', null, { timeout: 20000 });
  r = await tazonJuego('pasa'); titulo = await final('tazon');
  notas.push(`Tazón: dejando pasar todo ${r.estrellas.join('+')} estrellas, ${r.puntos} puntos → «${titulo}»`);
  await alMenu();

  // ---------------------------------------------------------------- 3 · ¡Marcha!
  async function marchaJuego(manera) {      // 'bien' (toca lo que toca, con algún fallo) | 'nada' (no toca nada)
    let n = 0, fotos = 0;
    for (let v = 0; v < 20000; v++) {
      const e = await ojo(() => { const s = window.__marcha.st, p = s.pedidos.find(p => p.id === s.activo); return { fin: s.fin, t: s.t, plato: p && p.plato, paso: p && p.paso, colgados: s.pedidos.length }; });
      if (e.fin) break;
      if (manera === 'bien' && e.plato) {
        const bueno = RECETAS_MARCHA[e.plato][e.paso];
        await abajo(`[data-ing="${++n % 19 === 0 ? (bueno === 'nori' ? 'cerdo' : 'nori') : bueno}"]`);
        if (!fotos && e.t > 6 && e.paso >= 1) { fotos++; await foto('marcha-1-juego'); }
      }
      await pausa(manera === 'bien' ? 150 : 400);
    }
    const s = await ojo(() => { const s = window.__marcha.st; return { propinas: s.propinas, hechos: s.hechos, perdidos: s.perdidos, fallos: s.fallos, llegaron: s.n, t: s.t, racha: s.mejorRacha }; });
    exige(s.t >= 75, 'marcha: el turno acabó antes de tiempo');
    exige(s.propinas >= 2 * s.hechos && s.propinas <= 5 * s.hechos && s.hechos + s.perdidos <= s.llegaron, 'marcha: propinas o pedidos no cuadran');
    return s;
  }
  await entrar('marcha', 'jugar', true);
  await page.waitForFunction(() => window.__marcha);
  r = await marchaJuego('bien'); titulo = await final('marcha', 'marcha-2-final');
  notas.push(`¡Marcha!: tocando bien ${r.propinas} de propina, ${r.hechos} servidos de ${r.llegaron}, ${r.perdidos} se fueron, ${r.fallos} fallos → «${titulo}»`);
  exige(r.hechos >= 12 && r.fallos >= 1, 'marcha: jugando bien deberían salir más de 12 pedidos (y el fallo adrede)');
  await tocar('.cartel [data-valor="otra"]');
  await page.waitForFunction(() => window.__marcha.st.t < 2 && !window.__marcha.st.fin);
  r = await marchaJuego('nada'); titulo = await final('marcha');
  notas.push(`¡Marcha!: sin tocar nada ${r.propinas} de propina, ${r.perdidos} se fueron → «${titulo}»`);
  exige(r.propinas === 0 && r.hechos === 0 && r.perdidos >= 8 && titulo === 'Turno difícil', 'marcha: sin tocar nada debería perderlo todo');
  await alMenu();

  // ---------------------------------------------------------------- 4 · Palillos
  async function palillosJuego(modo, manera) {      // manera: 'bien' | 'quieto' (no toca nunca) | 'ansioso' (toca antes de tiempo)
    let ultima = 0, fotos = 0;
    for (let v = 0; v < 20000; v++) {
      const e = await ojo(() => { const s = window.__palillos.st; return { fase: s.fase, ronda: s.ronda }; });
      if (e.fase === 'fin') break;
      if (manera === 'ansioso' && e.fase === 'espera' && e.ronda !== ultima) { ultima = e.ronda; await abajo('#zonaA'); }
      if (manera === 'bien' && e.fase === 'ya' && e.ronda !== ultima) {
        ultima = e.ronda;
        if (!fotos++) await foto(`palillos-1-${modo}`);
        await abajo(modo === 'dos' && e.ronda % 2 ? '#zonaB' : '#zonaA');
      }
      await pausa(25);
    }
    const s = await ojo(() => { const s = window.__palillos.st; return { a: s.a, b: s.b, h: s.historia }; });
    exige(Math.max(s.a, s.b) === 5 && Math.min(s.a, s.b) < 5, `palillos: terminó ${s.a}-${s.b}`);
    exige(s.a === s.h.filter(x => x.gana === 'a').length && s.b === s.h.filter(x => x.gana === 'b').length, 'palillos: el marcador no cuadra con las rondas');
    return s;
  }
  await entrar('palillos', 'solo', true);
  await page.waitForFunction(() => window.__palillos);
  r = await palillosJuego('solo', 'bien'); titulo = await final('palillos', 'palillos-2-final');
  notas.push(`Palillos solo: tocando al instante ${r.a}-${r.b} → «${titulo}»`);
  exige(r.a === 5 && titulo === '¡Le ganaste a Shibu!', 'palillos: tocando al instante debería ganarle a Shibu');
  await tocar('.cartel [data-valor="otra"]');
  await page.waitForFunction(() => window.__palillos.st.ronda <= 1 && window.__palillos.st.a + window.__palillos.st.b === 0);
  r = await palillosJuego('solo', 'quieto'); titulo = await final('palillos');
  notas.push(`Palillos solo: sin tocar ${r.a}-${r.b} → «${titulo}»`);
  exige(r.b === 5 && titulo === 'Ganó Shibu', 'palillos: sin tocar debería ganar Shibu');
  await tocar('.cartel [data-valor="otra"]');
  await page.waitForFunction(() => window.__palillos.st.a + window.__palillos.st.b === 0);
  r = await palillosJuego('solo', 'ansioso'); titulo = await final('palillos');
  notas.push(`Palillos solo: tocando antes de tiempo ${r.a}-${r.b} → «${titulo}»`);
  exige(r.a === 0 && r.b === 5 && r.h.every(x => x.motivo === 'antes'), 'palillos: adelantarse siempre debería regalar los 5 puntos');
  await alMenu();
  await entrar('palillos', 'dos');
  await page.waitForFunction(() => window.__palillos.st.modo === 'dos');
  r = await palillosJuego('dos', 'bien'); titulo = await final('palillos');
  notas.push(`Palillos de dos: alternando ${r.a}-${r.b} → «${titulo}»`);
  exige(/^¡Gana el lado (azul|rosa)!$/.test(titulo), 'palillos: el título del modo de dos no corresponde');
  await alMenu();

  // ---------------------------------------------------------------- 5 · La mesa 7
  async function mesa7Juego(manera) {      // 'bien' (sabe quién pidió qué; un error adrede) | 'mal' (se equivoca siempre)
    let errores = 0;
    const fotos = new Set();
    for (let v = 0; v < 20000; v++) {
      const e = await ojo(() => { const s = window.__mesa7.st; return { fase: s.fase, ronda: s.ronda, puestos: s.puestos.map(p => ({ k: p.k, plato: p.plato, servido: p.servido })) }; });
      if (e.fase === 'fin') break;
      if (manera === 'bien' && (e.fase === 'mira' || e.fase === 'cambia') && e.ronda === 3 && !fotos.has(e.fase)) { fotos.add(e.fase); await pausa(e.fase === 'cambia' ? 300 / VEL * 3 : 200); await foto(`mesa7-1-${e.fase}`); }
      if (e.fase === 'sirve') {
        const falta = e.puestos.find(p => !p.servido), otro = e.puestos.find(p => !p.servido && p.k !== falta.k);
        await tocar(`[data-plato="${falta.plato}"]`);
        if (otro && (manera === 'mal' || (errores === 0 && e.ronda === 1))) { errores++; await tocar(`[data-puesto="${otro.k}"]`); await pausa(80); if (manera === 'mal') continue; }
        if (manera === 'bien' && e.ronda === 3 && !fotos.has('sirve')) { fotos.add('sirve'); await foto('mesa7-2-sirve'); }
        await tocar(`[data-puesto="${falta.k}"]`);
      }
      await pausa(50);
    }
    return ojo(() => { const s = window.__mesa7.st; return { mesas: s.mesas, aciertos: s.aciertos, fallos: s.fallos, corazones: s.corazones }; });
  }
  await entrar('mesa7', 'jugar', true);
  await page.waitForFunction(() => window.__mesa7);
  r = await mesa7Juego('bien'); titulo = await final('mesa7', 'mesa7-3-final');
  notas.push(`Mesa 7: sabiendo las respuestas ${r.mesas} de 6, ${r.aciertos} platos, ${r.fallos} error, ${r.corazones} corazones → «${titulo}»`);
  exige(r.mesas === 6 && r.aciertos === 27 && r.fallos === 1 && r.corazones === 2 && titulo === '¡Mesa 7 impecable!', 'mesa 7: sirviendo bien debería completar las 6 con un solo error');
  await tocar('.cartel [data-valor="otra"]');
  await page.waitForFunction(() => window.__mesa7.st.mesas === 0 && window.__mesa7.st.fallos === 0);
  r = await mesa7Juego('mal'); titulo = await final('mesa7');
  notas.push(`Mesa 7: equivocándose siempre ${r.mesas} de 6, ${r.fallos} errores, ${r.corazones} corazones → «${titulo}»`);
  exige(r.mesas === 0 && r.fallos === 3 && r.corazones === 0 && titulo === 'Se enredaron los platos', 'mesa 7: tres errores deberían acabar la partida');
  await alMenu();

  // ---------------------------------------------------------------- salir a media partida
  for (const id of ['pica', 'tazon', 'marcha', 'palillos', 'mesa7']) {
    await entrar(id, id === 'palillos' ? 'dos' : 'jugar');
    await pausa(1500);
    await tocar('#bSalir');
    exige(await ojo(() => document.getElementById('bSalir').classList.contains('seguro') && window.__sala.actual() !== null), `${id}: el botón de salir no pidió confirmar`);
    await tocar('#bSalir');
    await pausa(200);
    exige(await ojo(() => !document.getElementById('capaMenu').hidden && window.__sala.actual() === null && !document.getElementById('capaJuego').children.length), `${id}: no salió al menú`);
    const antes = await ojo(() => window.__sala.pedidos.length);
    await pausa(2500);
    exige((await ojo(() => window.__sala.pedidos.length)) === antes, `${id}: siguió sonando después de salir (algo quedó andando)`);
  }
  // «Volver» desde la explicación
  await tocar('[data-juego="tazon"]'); await page.waitForSelector('.cartel'); await tocar('.cartel [data-valor="menu"]'); await pausa(150);
  exige(await ojo(() => !document.getElementById('capaMenu').hidden && window.__sala.actual() === null), '«Volver» no regresó al menú');
  exige((await ojo(() => window.__sala.pedidos.length)) > 100, 'Casi no se pidieron sonidos');

  console.log(notas.join('\n'));
  console.log(fallos.length ? `\nFALLOS (${fallos.length}):\n` + fallos.join('\n') : `\nSin fallos · ${ancho} × ${alto}${vertical ? ' (vertical, girada)' : ''} · velocidad ×${VEL}`);
  await navegador.close();
  process.exit(fallos.length ? 1 : 0);
})().catch(e => { console.error('EL ROBOT SE CAYÓ:', e.message); console.log(notas.join('\n')); console.log(fallos.join('\n')); process.exit(2); });
