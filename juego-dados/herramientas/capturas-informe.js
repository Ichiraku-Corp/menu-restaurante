// Saca las capturas para Edgar de «Choque a la vez» con la cinta de premios: elegir 3 dados, la cinta y su aviso, los dados
// de Imo que se reconocen tapados, el golpe doble, el premio ladrón, el descarte de Imo, las tres mesas, la guía del primer
// minuto, cada efecto de los dados, descartar, la marca «−1» de Imo, la hoja de reglas, los siete dados con poder,
// el final de la partida, la mesa de prueba, una pantalla menos ancha y el teléfono en vertical.
// uso: node capturas-informe.js <url base de la versión web> <carpeta de salida> [escenas separadas por coma]      (salen en PNG)
//      escenas: poker, cambios, nuevo, mesas, guia, doble, calavera, descarte, trebol, escudo, poder, fin, prueba
// OJO: solo los grupos «poker» y «cambios» están hechos con el juego de hoy (la baraja de 12 dados, girar y descartar).
// Los demás grupos son de antes de la baraja: piden el «dado normal» (d6), que ya no va en ningún saco, usan botones y
// letreros que cambiaron, y sus números son los de antes. Hay que rehacerlos cuando se renueven las capturas del informe.
// Las escenas de siempre se sacan sin la pantalla de elegir dados, con premios normales y sin el escudo de Imo
// (cada escena puede pedir otra cosa: lo que ella diga va primero y manda).
const { chromium } = require('playwright');
(async () => {
  const [base, dir, cuales = ''] = process.argv.slice(2);
  const quiero = nombre => !cuales || cuales.split(',').includes(nombre);
  // el saco sencillo (sin los dados con poder), para las escenas que enseñan las reglas de siempre
  const SENCILLO = 'mano=d6,d6,d6,calavera,moneda,trebol,escudo,d6,d6,calavera,d6,escudo';
  // lo que llevan las escenas de siempre: mis 3 dados ya elegidos, la cinta con golpes normales y una Imo sin escudo de entrada
  const DE_SIEMPRE = 'dados=espejo,ladron,dulce&cinta=golpe,golpe,golpe,golpe,golpe,golpe&escudos=0-0', sinElegir = true;
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const abrir = async (consulta, hash, vp = { width: 844, height: 390 }, tactil = false) => {
    const page = await (await browser.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: tactil, isMobile: tactil })).newPage();
    page.on('pageerror', e => console.log('ERROR en la página:', e.message));
    await page.goto(`${base}?calidad=0&${consulta}${sinElegir && !/(^|&)elegir=1/.test(consulta) ? '&' + DE_SIEMPRE : ''}#${hash}`);
    await page.waitForFunction(() => window.__juego && (window.__juego.st.fase === 'elige' || window.__juego.eligiendo()), null, { timeout: 60000 });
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

  // P. los dados de póker: elegir 3 especiales, la mano de cartas, el botón que dice la jugada, la escalera de color,
  //    el comodín, las dos páginas de la hoja de reglas, una pantalla menos ancha y el teléfono en vertical
  const nueva = async (consulta, vp = { width: 844, height: 390 }, tactil = false) => {
    const page = await (await browser.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: tactil, isMobile: tactil })).newPage();
    page.on('pageerror', e => console.log('ERROR en la página:', e.message));
    await page.goto(`${base}?calidad=0&${consulta}#arcade`);
    await page.waitForFunction(() => window.__juego && (window.__juego.st.fase === 'elige' || window.__juego.eligiendo()), null, { timeout: 60000 });
    await page.waitForTimeout(1300);
    return page;
  };
  if (quiero('poker')) {
    // mi mano: J♠, Q♠, K♠, A♥ (con la marca «−1») y un comodín. Imo empuja tres dados: uno de corazones (9♥), su picante (8) y uno de tréboles (K♣): suma 27
    const mesa = 'limpio=1&dados=espejo,ladron,dulce&mano=picas1,picas2,picas3,corazones1,diamantes2,treboles1,treboles2,espejo,ladron,dulce&caras=j.q.k.a.w-9.8.k&rival=corazones2,picante,treboles3,diamantes1,doble,picas1,picas2&imo=3&lag=3&cinta=doble,ladron,golpe&escudos=0-0';
    let page = await nueva('limpio=1&oferta=critico,picante,doble,espejo,ladron');
    await page.click('.carta[data-id="doble"]'); await page.click('.carta[data-id="espejo"]'); await page.waitForTimeout(300);
    await foto(page, 'poker-elegir');                                     // se ofrecen 5 de los 7 dados especiales: dos marcados, falta uno
    await page.close();
    page = await nueva(mesa); await page.close();                         // (calienta las texturas)
    page = await nueva(mesa);
    await page.waitForTimeout(3200); await foto(page, 'poker-mano');      // la mano de cartas, la cinta y los tres dados que empujó Imo: de corazones, picante y de tréboles
    await tocar(page, 0, 1, 2); await foto(page, 'poker-escalera-elegida');  // J♠, Q♠ y K♠: el botón dice «Escalera de color +20 · suman 50»
    await tocar(page, 0, 1, 4); await foto(page, 'poker-par-elegido');    // K♠ y comodín: «Par +2 · suman 22»
    await page.click('#como'); await page.waitForTimeout(500); await foto(page, 'poker-reglas-1');
    await page.click('#otraHoja'); await page.waitForTimeout(400); await foto(page, 'poker-reglas-2');
    await page.close();
    page = await nueva(`${mesa}&vel=0.45`);                               // (despacio, para atrapar cada letrero)
    await tocar(page, 0, 1, 2); await page.click('#lanzar');
    await page.waitForSelector('.vuela.suma', { timeout: 60000 }); await page.waitForTimeout(500);
    await foto(page, 'poker-suma');                                       // cada dado salta y manda lo que vale al total
    await page.waitForSelector('.cartelon.oro', { timeout: 60000 }); await page.waitForTimeout(700);
    await foto(page, 'poker-escalera-color');                             // J, Q y K de picas: escalera de color, +20. 50 contra 27
    await cartel(page); await page.waitForTimeout(1500);
    await foto(page, 'poker-gano');                                       // gano el golpe doble
    await page.close();
    page = await nueva(`${mesa}&vel=0.45`);
    await tocar(page, 2, 4); await page.click('#lanzar');
    await page.waitForSelector('.valor.comodin', { timeout: 60000 }); await page.waitForTimeout(250);
    await foto(page, 'poker-comodin');                                    // el comodín copia mi dado más alto: la K de picas
    await page.close();
    page = await nueva(mesa, { width: 667, height: 375 });
    await page.waitForTimeout(3200); await tocar(page, 0, 1, 2); await foto(page, 'poker-estrecha');
    await page.close();
    page = await nueva(mesa, { width: 390, height: 760 }, true);
    await page.waitForTimeout(3200); await tocar(page, 0, 1, 2); await foto(page, 'poker-vertical');
    await page.close();
  }

  // C. los dos cambios: girar (los dados elegidos se lanzan otra vez en la mano) y descartar (salen hacia el saco y
  //    llegan otros). Mi mano: 2♠, 2♥, 3♠, el espejo y 4♦.
  if (quiero('cambios')) {
    const mesa = 'limpio=1&dados=espejo,ladron,dulce&mano=picas1,corazones1,picas2,espejo,diamantes3,treboles3,treboles2,ladron,dulce,corazones2&caras=2.2.3.m.4&giro=j.a&llegan=k.q&imo=2&lag=4&cinta=golpe,doble,ladron&escudos=0-0';
    let page = await nueva(mesa); await page.close();
    page = await nueva(`${mesa}&vel=0.25`);                               // (muy despacio, para atrapar los dados en el aire)
    await page.waitForTimeout(6200); await tocar(page, 0, 1);
    await foto(page, 'cambios-elegidos');                                 // con dados elegidos se encienden «Descartar» y «Girar»
    await page.click('#girar'); await page.waitForTimeout(1500);
    await foto(page, 'cambios-girando');                                  // los dos dados se voltean en el aire
    await fase(page, 'elige'); await page.waitForTimeout(500);
    await foto(page, 'cambios-girado');                                   // ahora muestran J♠ y A♥; queda 1 giro
    await tocar(page, 2, 4);
    await page.click('#descartar');
    await foto(page, 'cambios-descartando');                              // el 3♠ y el 4♦ vuelan al saco
    await fase(page, 'elige'); await page.waitForTimeout(700);
    await foto(page, 'cambios-descartado');                               // llegaron del saco la K♣ y la Q♣; queda 1 descarte
    await page.close();
  }

  // 0. lo nuevo: elegir 3 dados, la cinta con su aviso, los dados de Imo que se reconocen tapados, el golpe doble, el premio
  //    ladrón, el descarte de Imo y cómo queda en una pantalla menos ancha
  if (quiero('nuevo')) {
    let page = await abrir('limpio=1&elegir=1&oferta=fuego,doble,espejo,ladron,dulce', 'arcade');
    await page.click('.carta[data-id="fuego"]'); await page.click('.carta[data-id="espejo"]'); await page.waitForTimeout(300);
    await foto(page, 'elegir');                                           // la pantalla de elegir: dos marcados, falta uno
    await page.close();
    const mesa = 'limpio=1&mano=d6,ladron,d6,escudo,dulce,d6,d6&caras=6.5.2.s.3-6.4.2.c.2&rival=d6,picante,doble,calavera,espejo,d6,moneda&imo=3&lag=2';      // Imo lanza 6, 4 y 2: suma 12
    page = await abrir(`${mesa}&vel=0.35&cinta=doble,ladron,golpe`, 'arcade');
    await page.close();                                                   // (calienta las texturas: la siguiente captura sale a la primera)
    page = await (await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 })).newPage();
    await page.goto(`${base}?calidad=0&${mesa}&vel=0.3&cinta=doble,ladron,golpe&${DE_SIEMPRE}#arcade`);
    await page.waitForSelector('.anuncio', { timeout: 60000 }); await page.waitForTimeout(1500);
    await foto(page, 'cinta-aviso');                                      // el premio del choque aparece grande y vuela a la cinta
    await page.close();
    page = await abrir(`${mesa}&cinta=doble,ladron,golpe`, 'arcade');
    await page.waitForTimeout(1500); await foto(page, 'cinta-elige');     // la cinta sobre el botón y los tres dados que empujó Imo: normal, picante y doble
    await page.close();
    page = await abrir(`${mesa}&vel=0.45&cinta=doble,ladron,golpe`, 'arcade');      // (más despacio, para atrapar el letrero)
    await tocar(page, 0, 1); await page.click('#lanzar');
    await page.waitForSelector('.cartelon.rosa', { timeout: 60000 }); await page.waitForTimeout(300);
    await foto(page, 'golpe-doble');                                      // Imo gana el golpe doble 12 a 11: quita 2
    await page.close();
    page = await abrir(`${mesa}&vel=0.6&cinta=ladron,doble,golpe`, 'arcade');
    await tocar(page, 0, 1, 4); await page.click('#lanzar');
    await page.waitForSelector('.cartelon.noche', { timeout: 60000 }); await page.waitForTimeout(1700);
    await foto(page, 'premio-ladron');                                    // gano el premio ladrón con 14 contra 12: un dado de Imo cruza a mi mano
    await page.close();
    page = await (await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 })).newPage();
    await page.goto(`${base}?calidad=0&limpio=1&vel=0.4&dados=espejo,ladron,dulce&cinta=golpe,doble,ladron&rival=d6,d6,moneda,escudo,d6,picante,doble&caras=6.5.3.4.2-1.2.n.s.5#arcade`);
    await page.waitForFunction(() => window.__juego && window.__juego.historia.some(x => x.que === 'descarta' && x.lado === 'rival'), null, { timeout: 60000, polling: 50 }); await page.waitForTimeout(450);
    await foto(page, 'descarta-imo');                                     // Imo descarta sus tres dados flojos (y empieza con su escudo)
    await page.close();
    page = await abrir(`${mesa}&cinta=doble,ladron,golpe`, 'arcade', { width: 667, height: 375 });
    await page.waitForTimeout(1500); await foto(page, 'cinta-estrecha');  // en una pantalla menos ancha la cinta se queda en las fichas
    await page.close();
  }

  // 1. las tres mesas, con un choque ya jugado y sin los datos de la prueba
  if (quiero('mesas')) for (const [a, caras] of [['ramen', '5.5.2.c.e-2.3.4.c.s'], ['cafe', '4.6.2.c.n-3.3.4.c.s'], ['arcade', '6.6.2.c.e-5.1.4.c.s']]) {
    const page = await abrir(`limpio=1&vel=0.6&${SENCILLO}&caras=${caras}&lag=2&imo=2`, a);
    await primerChoque(page, [0, 1, 4], 2400);
    await foto(page, `aspecto-${a}`);
    await page.close();
  }
  // 2. la guía del primer minuto en la mesa de Imo: ella ya empujó 2 dados tapados; yo elijo; lanzamos a la vez; golpe fuerte
  if (quiero('guia')) {
    const page = await abrir(`limpio=1&vel=0.5&${SENCILLO}&caras=5.5.2.c.e-2.3.4.c.s&lag=2&imo=2&cinta=doble,golpe,ladron`, 'arcade');
    await foto(page, 'guia-1');                                           // Imo explica, sus 2 dados están empujados y la flecha señala mis dados
    await tocar(page, 0, 1, 4); await foto(page, 'guia-2');               // dados elegidos: la flecha señala «Lanzar» y se enciende «Descartar»
    await page.click('#lanzar'); await page.waitForTimeout(1250);
    await foto(page, 'choque-vuelo');                                     // los dados de los dos, en el aire a la vez
    await total(page, 22); await page.waitForTimeout(1500);
    await foto(page, 'guia-3');                                           // las dos sumas: 10 +1 del par, por 2 de la estrella, contra 5
    await page.waitForSelector('.cartelon.rosa', { timeout: 60000 }); await page.waitForTimeout(250);
    await foto(page, 'golpe-doble-gano');                                 // gané el golpe doble: quita 2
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
