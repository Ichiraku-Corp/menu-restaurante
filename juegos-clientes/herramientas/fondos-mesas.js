// Saca el fondo limpio de cada mesa (barra de ramen, café dulce y sala de juegos): la escena y la mesa, sin rival,
// sin dados y sin letreros. Sirve de fondo para dibujar cómo se verían otros juegos.
//   node fondos-mesas.js <url del juego> <carpeta de salida>
const { chromium } = require('playwright');
(async () => {
  const [url, salida] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const mesa of ['ramen', 'cafe', 'arcade']) {
    const p = await (await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 })).newPage();
    const errores = [];
    p.on('pageerror', e => errores.push(String(e)));
    await p.goto(url + '?calidad=0#' + mesa);
    await p.waitForFunction(() => window.__juego);
    await p.waitForTimeout(2500);
    await p.addStyleTag({ content: '#inicio, #ui, #capaRival, #capaRivalEncima, #entrada { display: none !important; }' });
    await p.waitForTimeout(600);
    await p.screenshot({ path: `${salida}/fondo-${mesa}.png` });
    console.log(mesa, errores.length ? errores : 'ok');
    await p.close();
  }
  await b.close();
})();
