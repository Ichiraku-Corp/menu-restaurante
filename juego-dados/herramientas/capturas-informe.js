// Saca las capturas para Edgar de «Choque a la vez»: las tres mesas, la guía del primer minuto (Imo empuja sus dados tapados,
// yo elijo y lanzamos a la vez), el golpe fuerte, cada efecto de los dados, descartar, la marca «−1» de Imo, la hoja de reglas,
// los siete dados con poder (el espejo que copia, el rayo, el robo del ladrón, la cura del dulce y el escudo quemado),
// el final de la partida, la mesa de prueba y el teléfono en vertical.
// uso: node capturas-informe.js <url base de la versión web> <carpeta de salida> [escenas separadas por coma]      (salen en PNG)
//      escenas: mesas, guia, doble, calavera, descarte, trebol, escudo, poder, fin, prueba
const { chromium } = require('playwright');
(async () => {
  const [base, dir, cuales = ''] = process.argv.slice(2);
  const quiero = nombre => !cuales || cuales.split(',').includes(nombre);
  // el saco sencillo (sin los dados con poder), para las escenas que enseñan las reglas de siempre
  const SENCILLO = 'mano=d6,d6,d6,calavera,moneda,trebol,escudo,d6,d6,calavera,d6,escudo';
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const abrir = async (consulta, hash, vp = { width: 844, height: 390 }, tactil = false) => {
    const page = await (await browser.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: tactil, isMobile: tactil })).newPage();
    page.on('pageerror', e => console.log('ERROR en la página:', e.message));
    await page.goto(`${base}?calidad=0&${consulta}#${hash}`);
    await page.waitForFunction(() => window.__juego && window.__juego.st.fase === 'elige', null, { timeout: 60000 });
    await page.waitForTimeout(1300);
    return page;
  };
  const fase = (page, f) => page.waitForFunction(f => f.split('|').includes(window.__juego.st.fase), f, { timeout: 60000 });
  const tocar = async (page, ...cuales) => { await page.evaluate(is => is.forEach(i => window.__juego.tocar(i)), cuales); await page.waitForTimeout(350); };
  const foto = (page, nombre) => page.screenshot({ path: `${dir}/${nombre}.png` });
  const total = (page, n) => page.waitForFunction(n => document.getElementById('totalYo').textContent === n && !document.getElementById('totalYo').hidden, String(n), { timeout: 60000 });
  const cartel = page => page.waitForFunction(() => !document.getElementById('choque').hidden, null, { timeout: 60000 });
  // juega el primer choque con esos dados y espera a que se vea quién ganó (y el golpe)
  const primerChoque = async (page, cuales, espera = 1500) => { await tocar(page, ...cuales); await page.click('#lanzar'); await cartel(page); await page.waitForTimeout(espera); };

  // 1. las tres mesas, con un choque ya jugado y sin los datos de la prueba
  if (quiero('mesas')) for (const [a, caras] of [['ramen', '5.5.2.c.e-2.3.4.c.s'], ['cafe', '4.6.2.c.n-3.3.4.c.s'], ['arcade', '6.6.2.c.e-5.1.4.c.s']]) {
    const page = await abrir(`limpio=1&vel=0.6&${SENCILLO}&caras=${caras}&lag=2&imo=2`, a);
    await primerChoque(page, [0, 1, 4], 2400);
    await foto(page, `aspecto-${a}`);
    await page.close();
  }
  // 2. la guía del primer minuto en la mesa de Imo: ella ya empujó 2 dados tapados; yo elijo; lanzamos a la vez; golpe fuerte
  if (quiero('guia')) {
    const page = await abrir(`limpio=1&vel=0.5&${SENCILLO}&caras=5.5.2.c.e-2.3.4.c.s&lag=2&imo=2`, 'arcade');
    await foto(page, 'guia-1');                                           // Imo explica, sus 2 dados están empujados y la flecha señala mis dados
    await tocar(page, 0, 1, 4); await foto(page, 'guia-2');               // dados elegidos: la flecha señala «Lanzar» y se enciende «Descartar»
    await page.click('#lanzar'); await page.waitForTimeout(1250);
    await foto(page, 'choque-vuelo');                                     // los dados de los dos, en el aire a la vez
    await total(page, 22); await page.waitForTimeout(1500);
    await foto(page, 'guia-3');                                           // las dos sumas: 10 +1 del par, por 2 de la estrella, contra 5
    await page.waitForSelector('.cartelon.rosa', { timeout: 60000 }); await page.waitForTimeout(250);
    await foto(page, 'golpe-fuerte');                                     // gané por 5 o más: el golpe quita 1 más
    await page.waitForFunction(() => window.__juego.st.fase === 'elige' && window.__juego.st.turno === 2, null, { timeout: 60000 }); await page.waitForTimeout(1600);
    await foto(page, 'guia-4');                                           // segundo choque: llegaron 2 dados y ella ya empujó los suyos
    await page.close();
  }
  // 2b. la estrella en su mejor momento: el total estalla al doble (a cámara lenta, para atrapar el instante)
  if (quiero('doble')) {
    const page = await abrir(`limpio=1&vel=0.3&${SENCILLO}&caras=5.5.2.c.e-2.3.4.c.s&lag=2&imo=2`, 'arcade');
    await tocar(page, 0, 1, 4); await page.click('#lanzar');
    await page.waitForFunction(() => document.getElementById('totalYo').classList.contains('doble'), null, { timeout: 90000 }); await page.waitForTimeout(1100);
    await foto(page, 'efecto-doble');
    await page.close();
  }
  // 2c. la calavera: el golpe quita 1 más
  if (quiero('calavera')) {
    const page = await abrir(`limpio=1&vel=0.5&${SENCILLO}&caras=5.5.2.c.e-2.3.4.c.s&lag=2&imo=2`, 'arcade');
    await tocar(page, 0, 1, 3); await page.click('#lanzar');
    await page.waitForSelector('.cartelon.morado', { timeout: 60000 }); await page.waitForTimeout(300);
    await foto(page, 'efecto-calavera');
    await page.close();
  }
  // 3. descartar (los dados elegidos se lanzan otra vez en la mano) y la marca «−1» de Imo
  if (quiero('descarte')) {
    const page = await abrir(`limpio=1&${SENCILLO}&caras=1.3.2.c.e-2.3.4.c.s&descarte=6.6&lag=1&imo=2`, 'arcade');
    await tocar(page, 0, 2); await foto(page, 'descarte-1');              // elijo los dos dados bajos: «Descartar» se enciende
    await page.click('#descartar'); await fase(page, 'elige'); await page.waitForTimeout(600);
    await foto(page, 'descarte-2');                                       // salieron dos seises y queda 1 descarte menos
    await tocar(page, 0, 1, 2); await page.click('#lanzar');
    await page.waitForSelector('.valor.menos', { timeout: 30000 }); await page.waitForTimeout(260);
    await foto(page, 'efecto-lag');                                       // el dado marcado pierde 1 delante de todos
    await page.close();
  }
  // 4. el trébol: relanza los 1 y 2
  if (quiero('trebol')) {
    const page = await abrir('limpio=1&vel=0.6&mano=d6,d6,trebol,escudo,d6,d6,d6,moneda,calavera,d6,d6,escudo&caras=1.2.t.s.4-4.4.6.c.s&re=6.6&lag=4&imo=2', 'arcade');
    await tocar(page, 0, 1, 2); await page.click('#lanzar');
    await page.waitForFunction(() => /Trébol/.test(document.getElementById('ayudaDado').textContent), null, { timeout: 30000 }); await page.waitForTimeout(650);
    await foto(page, 'efecto-trebol');
    await cartel(page); await page.waitForTimeout(1500);
    await foto(page, 'efecto-trebol-fin');
    await page.close();
  }
  // 5. el escudo para un golpe fuerte, y la hoja de reglas
  if (quiero('escudo')) {
    const page = await abrir('limpio=1&vel=0.6&mano=d6,escudo,d6,d6,d6,d6,calavera,moneda,trebol,d6,d6,escudo&caras=1.s.3.4.5-4.4.6.c.s&lag=2&imo=2', 'arcade');
    await primerChoque(page, [0, 1], 2600);
    await foto(page, 'efecto-escudo');
    await page.click('#como'); await page.waitForTimeout(500);
    await foto(page, 'reglas');
    await page.close();
  }
  // 5a. los dados con poder, cada uno con su efecto (a media velocidad, para atrapar el instante)
  if (quiero('poder')) {
    const escena = async (nombre, consulta, cuales, letrero, espera = 600, despues = null) => {
      const page = await abrir(`limpio=1&vel=0.5&imo=2&lag=4&${consulta}`, 'arcade');
      if (nombre === 'poder-mano') { await foto(page, nombre); await page.close(); return; }
      await tocar(page, ...cuales); await page.click('#lanzar');
      await page.waitForSelector(letrero, { timeout: 60000 }); await page.waitForTimeout(espera);
      await foto(page, nombre);
      if (despues) { await page.waitForTimeout(despues); await foto(page, nombre + '-2'); }
      await page.close();
    };
    await escena('poder-mano', 'caras=4.m.5.3.6-5.6.4.c.m', []);                                           // la primera mano: normal, espejo, ladrón, normal y dulce
    await escena('poder-espejo', 'mano=espejo,d6,d6,d6,d6,d6&caras=m.6.2.3.1-5.6.4.c.m', [0, 1], '.cartelon.plata', 260);       // mi espejo copia su 6 y hace par con el mío
    await escena('poder-rayo', 'mano=critico,d6,d6,d6,d6,d6&caras=r.5.2.3.1-2.3.4.c.m', [0, 1], '.cartelon.grande', 320);       // el rayo: +10
    await escena('poder-ladron', 'mano=ladron,d6,d6,d6,d6,d6&caras=6.6.2.3.1-1.2.4.c.m', [0, 1], '.cartelon.noche', 380, 2400); // gano con el ladrón: su dado vuela a mi mano
    await escena('poder-dulce', 'mano=dulce,d6,d6,d6,d6,d6&caras=6.6.2.3.1-1.2.4.c.m&vida=3-5', [0, 1], '.cartelon.dulce', 380);   // gano con el dulce: recupero 1 de vida
    await escena('poder-fuego', 'mano=fuego,d6,d6,d6,d6,d6&caras=6.6.2.3.1-1.2.4.c.m&escudos=0-1', [0, 1], '.cartelon.fuego', 300); // gano con el fuego: su escudo se quema
  }
  // 5b. el final: una partida entera a velocidad normal, «pensando» 2,5 s y lanzando los dos dados más altos,
  //     para que el cartel diga lo que de verdad dura una partida
  if (quiero('fin')) {
    const page = await abrir('limpio=1', 'arcade');
    for (;;) {
      await fase(page, 'elige|fin');
      if (await page.evaluate(() => window.__juego.st.fase === 'fin')) break;
      await page.waitForTimeout(2500);
      const mejores = await page.evaluate(() => window.__juego.caras().map((c, i) => [typeof c === 'number' ? c : c === null ? -1 : 0, i]).filter(x => x[0] >= 0).sort((a, b) => b[0] - a[0]).slice(0, 2).map(x => x[1]));
      await tocar(page, ...mejores); await page.click('#lanzar');
      await fase(page, 'choque|fin');
    }
    await page.waitForFunction(() => !document.getElementById('fin').hidden, null, { timeout: 20000 }); await page.waitForTimeout(600);
    await foto(page, 'fin');
    await page.close();
  }
  // 6. la mesa de prueba (con los datos de la prueba a la vista) y el teléfono en vertical
  if (quiero('prueba')) {
    const page = await abrir(`vel=0.6&${SENCILLO}&caras=5.2.3.c.e-4.1.4.c.s&lag=2&imo=2`, 'prueba');
    await primerChoque(page, [0, 1], 2400);
    await foto(page, 'prueba-web');
    await page.close();
    const v = await abrir('limpio=1', 'arcade', { width: 390, height: 760 }, true);
    await v.waitForTimeout(2600);
    await foto(v, 'vertical');
    await v.close();
  }
  await browser.close();
  console.log('capturas listas en', dir);
})();
