// Saca las capturas para Edgar: las tres mesas, la guía del primer minuto, cada efecto de los dados, descartar,
// la marca «−1» de Imo, sacar del saco (los dados con «?»), la hoja de reglas, la mesa de prueba y el teléfono en vertical.
// uso: node capturas-informe.js <url base de la versión web> <carpeta de salida>      (salen en PNG)
const { chromium } = require('playwright');
(async () => {
  const [base, dir] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const abrir = async (consulta, hash, vp = { width: 844, height: 390 }, tactil = false) => {
    const page = await (await browser.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: tactil, isMobile: tactil })).newPage();
    page.on('pageerror', e => console.log('ERROR en la página:', e.message));
    await page.goto(`${base}?calidad=0&${consulta}#${hash}`);
    await page.waitForFunction(() => window.__juego && window.__juego.st.fase === 'elige', null, { timeout: 60000 });
    await page.waitForTimeout(1300);
    return page;
  };
  const fase = (page, f) => page.waitForFunction(f => f.split('|').includes(window.__juego.st.fase), f, { timeout: 40000 });
  const tocar = async (page, ...cuales) => { await page.evaluate(is => is.forEach(i => window.__juego.tocar(i)), cuales); await page.waitForTimeout(350); };
  const foto = (page, nombre) => page.screenshot({ path: `${dir}/${nombre}.png` });
  const total = (page, n) => page.waitForFunction(n => document.getElementById('totalYo').textContent === n && !document.getElementById('totalYo').hidden, String(n), { timeout: 30000 });
  // juega el primer choque eligiendo esos dados; si ofrecen el dado extra, lo guarda
  const primerChoque = async (page, cuales) => {
    await tocar(page, ...cuales); await page.click('#lanzar');
    await fase(page, 'siguiente|remate');
    if (await page.evaluate(() => window.__juego.st.fase === 'remate')) { await page.waitForTimeout(500); await page.click('#guardar'); await fase(page, 'siguiente'); }
    await page.waitForTimeout(600);
  };

  // 1. las tres mesas, con un choque ya jugado y sin los datos de la prueba
  for (const [a, caras] of [['ramen', '5.5.2.c.e-2.3.4.c.s'], ['cafe', '4.6.2.c.n-3.3.4.c.s'], ['arcade', '6.6.2.c.e-5.1.4.c.s']]) {
    const page = await abrir(`limpio=1&caras=${caras}&lag=2&imo=2`, a);
    await primerChoque(page, [0, 1, 4]);
    await foto(page, `aspecto-${a}`);
    await page.close();
  }
  // 2. la guía del primer minuto en la mesa de Imo y, de paso, la estrella, la calavera y los dos «sacar del saco»
  {
    const page = await abrir('limpio=1&caras=5.5.2.c.e-2.3.4.c.s&lag=2&imo=2&ia=saca', 'arcade');
    await foto(page, 'guia-1');                                           // Imo explica, la flecha señala mis dados y uno lleva su «−1»
    await tocar(page, 0, 1, 4); await foto(page, 'guia-2');               // dados elegidos: la flecha señala «Lanzar» y se enciende «Descartar»
    await page.click('#lanzar');
    await total(page, 22); await page.waitForTimeout(900);
    await foto(page, 'guia-3');                                           // la suma: 10 +1 del par, por 2 de la estrella
    await fase(page, 'remate'); await page.waitForTimeout(700);
    await foto(page, 'guia-4');                                           // gané atacando: puedo lanzar 1 dado más
    await tocar(page, 3); await page.click('#lanzar'); await fase(page, 'siguiente'); await page.waitForTimeout(500);
    await foto(page, 'efecto-calavera');                                  // la calavera: golpe de 2
    await page.click('#lanzar');
    await page.waitForFunction(() => window.__juego.manoRival().includes('?'), null, { timeout: 30000 }); await page.waitForTimeout(700);
    await foto(page, 'saca-imo');                                         // Imo saca del saco: sus dados nuevos son «?»
    await fase(page, 'elige'); await page.waitForTimeout(500);
    await page.click('#sacar'); await page.waitForTimeout(1000);
    await foto(page, 'saca-yo');                                          // saco yo: Imo no ve mis dados nuevos
    await page.close();
  }
  // 2b. la estrella en su mejor momento: el total estalla al doble (a cámara lenta, para atrapar el instante)
  {
    const page = await abrir('limpio=1&vel=0.3&caras=5.5.2.c.e-2.3.4.c.s&lag=2&imo=2', 'arcade');
    await tocar(page, 0, 1, 4); await page.click('#lanzar');
    await page.waitForFunction(() => document.getElementById('totalYo').classList.contains('doble'), null, { timeout: 60000 }); await page.waitForTimeout(1100);
    await foto(page, 'efecto-doble');
    await page.close();
  }
  // 3. descartar (los dados elegidos se lanzan otra vez en la mano) y la marca «−1» de Imo
  {
    const page = await abrir('limpio=1&caras=1.3.2.c.e-2.3.4.c.s&descarte=6.6&lag=1&imo=2', 'arcade');
    await tocar(page, 0, 2); await foto(page, 'descarte-1');              // elijo los dos dados bajos: «Descartar» se enciende
    await page.click('#descartar'); await fase(page, 'elige'); await page.waitForTimeout(600);
    await foto(page, 'descarte-2');                                       // salieron dos seises y queda 1 descarte menos
    await tocar(page, 0, 1, 2); await page.click('#lanzar');
    await page.waitForSelector('.valor.menos', { timeout: 30000 }); await page.waitForTimeout(260);
    await foto(page, 'efecto-lag');                                       // el dado marcado pierde 1 delante de todos
    await page.close();
  }
  // 4. el trébol (relanza los 1 y 2) y el escudo que se gana
  {
    const page = await abrir('limpio=1&mano=d6,d6,trebol,escudo,d6,d6,d6,moneda,calavera,d6,d6,escudo&caras=1.2.t.s.4-4.4.6.c.s&re=6.6&lag=4&imo=2', 'arcade');
    await tocar(page, 0, 1, 2, 3); await page.click('#lanzar');
    await page.waitForFunction(() => /Trébol/.test(document.getElementById('ayudaDado').textContent), null, { timeout: 30000 }); await page.waitForTimeout(820);
    await foto(page, 'efecto-trebol');
    await fase(page, 'siguiente'); await page.waitForTimeout(500);
    await foto(page, 'efecto-trebol-fin');
    await page.close();
  }
  // 5. el escudo para un golpe, y la hoja de reglas
  {
    const page = await abrir('limpio=1&mano=d6,escudo,d6,d6,d6,d6,calavera,moneda,trebol,d6,d6,escudo&caras=1.s.3.4.5-4.4.6.c.s&lag=2&imo=2', 'arcade');
    await primerChoque(page, [0, 1]);
    await foto(page, 'efecto-escudo');
    await page.click('#como'); await page.waitForTimeout(500);
    await foto(page, 'reglas');
    await page.close();
  }
  // 6. la mesa de prueba (con los datos de la prueba a la vista) y el teléfono en vertical
  {
    const page = await abrir('caras=5.2.3.c.e-4.1.4.c.s&lag=2&imo=2', 'prueba');
    await primerChoque(page, [0, 1]);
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
