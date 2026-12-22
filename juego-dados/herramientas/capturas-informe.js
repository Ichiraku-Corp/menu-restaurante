// Saca las capturas del informe para Edgar: los tres aspectos, la guía del primer minuto y el modo vertical.
// uso: node capturas-informe.js <url base de la versión web> <carpeta de salida>
const { chromium } = require('playwright');
(async () => {
  const [base, dir] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const abrir = async (consulta, hash, vp = { width: 844, height: 390 }, tactil = false) => {
    const page = await (await browser.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: tactil, isMobile: tactil })).newPage();
    await page.goto(`${base}?calidad=0&${consulta}#${hash}`);
    await page.waitForFunction(() => window.__listo, null, { timeout: 60000 });
    await page.waitForTimeout(1300);
    return page;
  };
  const fase = (page, f) => page.waitForFunction(f => window.__juego.st.fase === f, f, { timeout: 40000 });
  // 1. los tres aspectos, con un choque ya jugado y sin los datos de la prueba
  for (const [a, tiro] of [['ramen', '64-35'], ['cafe', '53-62'], ['arcade', '46-51']]) {
    const page = await abrir(`limpio=1&tiro=${tiro}`, a);
    await page.click('#lanzar'); await fase(page, 'siguiente'); await page.waitForTimeout(500);
    await page.screenshot({ path: `${dir}/aspecto-${a}.png` });
    await page.close();
  }
  // 2. la guía del primer minuto, en la barra de ramen
  {
    const page = await abrir('limpio=1&tiro=64-23', 'ramen');
    await page.screenshot({ path: `${dir}/guia-1.png` });
    await page.click('#lanzar'); await page.waitForTimeout(1750);
    await page.screenshot({ path: `${dir}/guia-2.png` });
    await page.waitForTimeout(3250);
    await page.screenshot({ path: `${dir}/guia-3.png` });
    await fase(page, 'siguiente'); await page.waitForTimeout(450);
    await page.screenshot({ path: `${dir}/guia-4.png` });
    await page.close();
  }
  // 3. la mesa de prueba (la que se comparó con Godot) y el teléfono en vertical
  {
    const page = await abrir('tiro=52-41', 'prueba');
    await page.click('#lanzar'); await fase(page, 'siguiente'); await page.waitForTimeout(500);
    await page.screenshot({ path: `${dir}/prueba-web.png` });
    await page.close();
    const v = await abrir('limpio=1&tiro=52-41', 'ramen', { width: 390, height: 760 }, true);
    await v.waitForTimeout(2600);
    await v.screenshot({ path: `${dir}/vertical.png` });
    await v.close();
  }
  await browser.close();
})();
