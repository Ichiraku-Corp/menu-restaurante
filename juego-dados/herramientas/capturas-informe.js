// Saca las capturas para Edgar: las tres mesas, la guía del primer minuto, cada efecto de los dados,
// sacar del saco (los dados con «?»), la hoja de reglas, la mesa de prueba y el teléfono en vertical.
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
  for (const [a, tiro] of [['ramen', '5.5.e-2.3'], ['cafe', '4.6.n-3.3'], ['arcade', '6.6.e-5.1']]) {
    const page = await abrir(`limpio=1&tiro=${tiro}`, a);
    await primerChoque(page, [0, 1, 4]);
    await foto(page, `aspecto-${a}`);
    await page.close();
  }
  // 2. la guía del primer minuto y, de paso, la calavera y los dos «sacar del saco», en la barra de ramen
  {
    const page = await abrir('limpio=1&tiro=5.5.e-2.3&remate=c&ia=saca', 'ramen');
    await foto(page, 'guia-1');                                           // Imo explica y la flecha señala mis dados
    await tocar(page, 0, 1, 4); await foto(page, 'guia-2');               // dados elegidos, la flecha señala «Lanzar»
    await page.click('#lanzar'); await total(page, 22); await page.waitForTimeout(350);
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
  // 3. el trébol (relanza los 1 y 2) y el escudo que se gana
  {
    const page = await abrir('limpio=1&mano=d6,d6,trebol,escudo,d6,d6,d6,moneda,calavera,d6,d6,escudo&tiro=1.2.t.s-4.4&re=6.6', 'ramen');
    await tocar(page, 0, 1, 2, 3); await page.click('#lanzar');
    await page.waitForFunction(() => /trébol/.test(document.getElementById('ayudaDado').textContent), null, { timeout: 30000 }); await page.waitForTimeout(820);
    await foto(page, 'efecto-trebol');
    await fase(page, 'siguiente'); await page.waitForTimeout(500);
    await foto(page, 'efecto-trebol-fin');
    await page.close();
  }
  // 4. el escudo para un golpe
  {
    const page = await abrir('limpio=1&mano=d6,escudo,d6,d6,d6,d6,calavera,moneda,trebol,d6,d6,escudo&tiro=1.s-4.4', 'ramen');
    await primerChoque(page, [0, 1]);
    await foto(page, 'efecto-escudo');
    await page.click('#como'); await page.waitForTimeout(500);
    await foto(page, 'reglas');
    await page.close();
  }
  // 5. la mesa de prueba (con los datos de la prueba a la vista) y el teléfono en vertical
  {
    const page = await abrir('tiro=5.2-4.1', 'prueba');
    await primerChoque(page, [0, 1]);
    await foto(page, 'prueba-web');
    await page.close();
    const v = await abrir('limpio=1', 'ramen', { width: 390, height: 760 }, true);
    await v.waitForTimeout(2600);
    await foto(v, 'vertical');
    await v.close();
  }
  await browser.close();
  console.log('capturas listas en', dir);
})();
