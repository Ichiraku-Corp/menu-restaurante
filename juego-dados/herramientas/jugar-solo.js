// Un robot juega partidas enteras tocando dados y botones al azar, y revisa cada jugada con su propia calculadora:
// que cada dado caiga en lo decidido, que el trébol relance justo los dados con 1 o 2, que la suma, la jugada de póker
// y la estrella den el total correcto, que el golpe sea de 1 (o 2 con calavera), que el escudo lo pare,
// que cada dado se use una sola vez y que sacar del saco rellene la mano sin atacar.
// uso: node jugar-solo.js <url de la versión web> [partidas=5] [muchos]     (añade ?vel=4 a la dirección para ir más rápido;
//      con «muchos» el robot lanza manos grandes, para que salgan doble par, full, escalera…)
const { chromium } = require('playwright');

// --- la calculadora del robot: las mismas reglas, escritas aparte, para compararlas con lo que dice el juego ---
const CARAS = { d6: [1, 2, 3, 4, 5, 6], calavera: [1, 2, 3, 'calavera'], moneda: ['estrella', 'nada'], trebol: [3, 4, 5, 6, 'trebol'], escudo: ['escudo', 'nada'] };
function calcular(caras) {
  const nums = caras.filter(c => typeof c === 'number').sort((a, b) => a - b), suma = nums.reduce((a, b) => a + b, 0);
  const veces = {}; for (const n of nums) veces[n] = (veces[n] || 0) + 1;
  const g = Object.values(veces).sort((a, b) => b - a);
  let bono = 0;
  if (g[0] === 5) bono = 7; else if (g[0] === 4) bono = 6; else if (g[0] === 3 && g[1] === 2) bono = 5;
  else if (nums.length === 5 && g[0] === 1 && nums[4] - nums[0] === 4) bono = 4;
  else if (g[0] === 3) bono = 3; else if (g[0] === 2 && g[1] === 2) bono = 2; else if (g[0] === 2) bono = 1;
  return { total: (suma + bono) * (caras.includes('estrella') ? 2 : 1), bono, calavera: caras.includes('calavera'), escudos: caras.filter(c => c === 'escudo').length };
}

(async () => {
  const [url, partidas = '5', estilo = 'pocos'] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 844, height: 390 } })).newPage();
  const fallos = [];
  const falla = (que, dato) => { fallos.push(que); console.log('FALLO:', que, dato === undefined ? '' : JSON.stringify(dato)); };
  page.on('pageerror', e => falla('error en la página: ' + e.message));
  await page.goto(url);
  await page.waitForFunction(() => window.__juego && window.__juego.st.fase === 'elige', null, { timeout: 60000 });

  const estado = () => page.evaluate(() => {
    const j = window.__juego, s = j.st;
    return { fase: s.fase, modo: s.modo, turno: s.turno, historia: JSON.parse(JSON.stringify(j.historia)), mano: j.mano(), manoRival: j.manoRival(),
      saco: { yo: j.J.yo.saco.length, rival: j.J.rival.saco.length }, vida: { yo: j.J.yo.vida, rival: j.J.rival.vida }, escudos: { yo: j.J.yo.escudos, rival: j.J.rival.escudos },
      puedeSacar: !document.getElementById('sacar').hidden, fin: document.getElementById('finTitulo').textContent + ' · ' + document.getElementById('finTexto').textContent };
  });
  const firmaDe = e => [e.fase, e.modo, e.turno, e.historia.length].join('|');
  const cuantos = a => a.filter(Boolean).length;

  let jugadas = 0, firma = '', vistos = 0;
  let vida = { yo: 5, rival: 5 }, escudos = { yo: 0, rival: 0 }, usados = new Set(), antes = null;
  const resumen = { choques: 0, empates: 0, saques: { yo: 0, rival: 0 }, pases: 0, relanzados: 0, extras: 0, bloqueos: 0, golpesDe2: 0, jugadas: {}, porVida: 0, porDados: 0, turnos: [], gano: 0, perdi: 0, empate: 0 };

  function revisarLado(x, lado) {
    const t = x[lado];
    if (t.tipos.length > 5) falla('lanzó más de 5 dados', t.tipos);
    t.tipos.forEach((tipo, i) => {
      if (!CARAS[tipo].includes(t.primeras[i]) || !CARAS[tipo].includes(t.finales[i])) falla(`un ${tipo} sacó una cara que no tiene`, t);
      if (t.cayo[i] !== t.finales[i]) falla('un dado no cayó en lo decidido', t);
      if (usados.has(t.ids[i])) falla('un dado se usó dos veces', t); usados.add(t.ids[i]);
    });
    const deben = t.primeras.includes('trebol') ? t.primeras.map((c, i) => (c === 1 || c === 2 ? i : -1)).filter(i => i >= 0) : [];
    if (JSON.stringify(deben) !== JSON.stringify(t.relanzados)) falla('el trébol no relanzó los dados correctos', t);
    t.primeras.forEach((c, i) => { if (!deben.includes(i) && c !== t.finales[i]) falla('cambió un dado que no debía relanzarse', t); });
    const c = calcular(t.finales);
    if (c.total !== t.cuenta.total) falla(`el total no cuadra: el juego dice ${t.cuenta.total} y el robot ${c.total}`, t);
    resumen.relanzados += t.relanzados.length;
    if (c.bono) { const n = t.cuenta.jugada.nombre; resumen.jugadas[n] = (resumen.jugadas[n] || 0) + 1; }
    return c;
  }
  function revisar(x, e) {
    if (x.que === 'saca') {
      const mano = x.lado === 'yo' ? antes.mano : antes.manoRival, debe = Math.min(5 - cuantos(mano), antes.saco[x.lado]);
      if (x.cuantos !== debe || debe < 1) falla('sacó del saco una cantidad rara', { x, debe });
      resumen.saques[x.lado]++;
      return;
    }
    if (x.que === 'pasa') { resumen.pases++; return; }
    resumen.choques++;
    const cY = revisarLado(x, 'yo'), cR = revisarLado(x, 'rival');
    escudos.yo += cY.escudos; escudos.rival += cR.escudos;
    const debeGanar = cY.total > cR.total ? 'yo' : cR.total > cY.total ? 'rival' : null;
    if (x.gana !== debeGanar) falla('ganó quien no debía', x);
    if (!debeGanar) { resumen.empates++; if (x.extra) falla('hubo dado extra en un empate', x); }
    else {
      const pierde = debeGanar === 'yo' ? 'rival' : 'yo', ataca = x.atacaYo ? 'yo' : 'rival';
      let golpe = (debeGanar === 'yo' ? cY : cR).calavera ? 2 : 1;
      if (x.extra) {
        resumen.extras++;
        if (debeGanar !== ataca || x.extra.lado !== ataca) falla('lanzó dado extra quien no atacaba o no ganó', x);
        if (!['calavera', 'escudo'].includes(x.extra.tipo)) falla('el dado extra no era calavera ni escudo', x);
        if (x.extra.cayo !== x.extra.cara || !CARAS[x.extra.tipo].includes(x.extra.cara)) falla('el dado extra no cayó en lo decidido', x);
        if (usados.has(x.extra.id)) falla('el dado extra ya se había usado', x); usados.add(x.extra.id);
        if (x.extra.cara === 'calavera') golpe = 2;
        if (x.extra.cara === 'escudo') escudos[ataca]++;
      }
      if (x.golpe !== golpe) falla(`el golpe debía ser de ${golpe}`, x);
      if (golpe === 2) resumen.golpesDe2++;
      if (escudos[pierde] > 0) { escudos[pierde]--; resumen.bloqueos++; if (!x.bloqueado) falla('el escudo no paró el golpe', x); }
      else { vida[pierde] = Math.max(0, vida[pierde] - golpe); if (x.bloqueado) falla('paró un golpe sin tener escudo', x); }
    }
    if (x.vida.yo !== vida.yo || x.vida.rival !== vida.rival) falla('la vida no cuadra', { juego: x.vida, robot: vida });
    if (x.escudos.yo !== escudos.yo || x.escudos.rival !== escudos.rival) falla('los escudos no cuadran', { juego: x.escudos, robot: escudos });
  }

  while (jugadas < +partidas) {
    await page.waitForFunction(prev => {
      const j = window.__juego, s = j.st;
      return ['elige', 'remate', 'siguiente', 'fin'].includes(s.fase) && [s.fase, s.modo, s.turno, j.historia.length].join('|') !== prev;
    }, firma, { timeout: 120000 });
    const e = await estado();
    firma = firmaDe(e);
    for (; vistos < e.historia.length; vistos++) revisar(e.historia[vistos], e);
    if (cuantos(e.mano) > 5 || cuantos(e.manoRival) > 5) falla('una mano con más de 5 dados', e);
    antes = e;
    const llenas = e.mano.map((t, i) => (t ? i : -1)).filter(i => i >= 0);
    if (e.fase === 'elige') {
      if (e.modo === 'ataque' && e.puedeSacar && (!llenas.length || Math.random() < (estilo === 'muchos' ? 0.12 : 0.25))) await page.click('#sacar');
      else {
        if (!llenas.length) { falla('me pide elegir dados sin tener ninguno', e); break; }
        const n = 1 + Math.floor(Math.random() * (estilo === 'muchos' ? 1 : Math.random()) * llenas.length);      // pocos dados casi siempre, o manos grandes con «muchos»
        const elegidas = llenas.sort(() => Math.random() - 0.5).slice(0, n);
        await page.evaluate(is => is.forEach(i => window.__juego.tocar(i)), elegidas);
        await page.click('#lanzar');
      }
    } else if (e.fase === 'remate') {
      if (e.modo !== 'ataque') falla('me ofreció el dado extra sin ser yo quien atacaba', e);
      const sirven = llenas.filter(i => e.mano[i] === 'calavera' || e.mano[i] === 'escudo');
      if (!sirven.length) falla('me ofreció el dado extra sin tener calavera ni escudo', e);
      if (sirven.length && Math.random() < 0.7) { await page.evaluate(i => window.__juego.tocar(i), sirven[0]); await page.click('#lanzar'); }
      else await page.click('#guardar');
    } else if (e.fase === 'siguiente') await page.click('#lanzar');
    else {
      await page.waitForFunction(() => !document.getElementById('fin').hidden, null, { timeout: 20000 });
      const f = await estado(), sinDados = !cuantos(f.mano) && !cuantos(f.manoRival) && !f.saco.yo && !f.saco.rival;
      if (f.vida.yo !== vida.yo || f.vida.rival !== vida.rival) falla('la vida final no cuadra', { juego: f.vida, robot: vida });
      if (vida.yo > 0 && vida.rival > 0 && !sinDados) falla('la partida terminó sin motivo', f);
      const debe = vida.yo > vida.rival ? '¡Ganaste!' : vida.rival > vida.yo ? 'Perdiste' : 'Empate';
      if (!f.fin.startsWith(debe)) falla(`el cartel final debía decir «${debe}»`, f.fin);
      resumen[vida.yo > vida.rival ? 'gano' : vida.rival > vida.yo ? 'perdi' : 'empate']++;
      resumen[vida.yo > 0 && vida.rival > 0 ? 'porDados' : 'porVida']++; resumen.turnos.push(f.turno);
      console.log(`Partida ${jugadas + 1}: ${f.fin}  (turnos: ${f.turno}, vida ${vida.yo} a ${vida.rival})`);
      jugadas++; vida = { yo: 5, rival: 5 }; escudos = { yo: 0, rival: 0 }; usados = new Set(); vistos = 0;
      if (jugadas < +partidas) await page.click('#otraVez');
    }
  }
  console.log(JSON.stringify({ partidas: jugadas, fallos: fallos.length, ...resumen }));
  await browser.close();
  process.exit(fallos.length ? 1 : 0);
})();
