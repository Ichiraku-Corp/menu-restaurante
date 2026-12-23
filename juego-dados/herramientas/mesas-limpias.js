// Saca la mesa de cada jefe, limpia (sin rival ni letreros), en el lienzo de pantalla completa (1920 × 1080 px):
// es el fondo sobre el que se dibuja a cada una. Va con el paquete de guia-personaje/.
//   mesa-limpia-miso.jpg    la barra de ramen      mesa-limpia-dango.jpg   el café dulce      mesa-limpia-imo.jpg   la sala de juegos
// uso: node mesas-limpias.js <url de la versión web> <carpeta de salida>
const { chromium } = require('playwright');
const path = require('path');
const MESAS = { miso: 'ramen', dango: 'cafe', imo: 'arcade' };      // cada jefe juega en su mesa (los aspectos de web/js/aspectos.js)
(async () => {
  const [base, dir] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const [jefe, aspecto] of Object.entries(MESAS)) {
    const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })).newPage();
    page.on('pageerror', e => console.log('ERROR en la página:', e.message));
    // una mano de cartas ya repartida y dos dados de la rival empujados, para que se vea el tamaño de los dados
    await page.goto(`${base}?calidad=0&limpio=1&dados=espejo,ladron,dulce&mano=picas1,picas2,picas3,corazones1,diamantes2&caras=j.q.k.a.w&imo=2&lag=3&cinta=golpe,doble,ladron#${aspecto}`);
    await page.waitForFunction(() => window.__juego && window.__juego.st.fase === 'elige', null, { timeout: 60000 });
    await page.waitForTimeout(2600);
    await page.addStyleTag({ content: '#capaRival, #capaRivalEncima, #ui { visibility: hidden !important; }' });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(dir, `mesa-limpia-${jefe}.jpg`), type: 'jpeg', quality: 90 });
    await page.close();
  }
  await browser.close();
  console.log('mesas listas en', dir);
})();
