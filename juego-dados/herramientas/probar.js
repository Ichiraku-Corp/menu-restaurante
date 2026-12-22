// Abre la prueba en Chromium sin GPU, juega un choque y guarda capturas de cada momento.
// uso: node probar.js <url> <carpeta> [ancho=844] [alto=390] [escala=1] [prefijo=web]
const { chromium } = require('playwright');
(async () => {
  const [url, dir, w = '844', h = '390', dsf = '1', pre = 'web', tactil = ''] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dsf, hasTouch: !!tactil, isMobile: !!tactil });
  const page = await ctx.newPage();
  const err = [];
  page.on('pageerror', e => err.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') err.push(m.type() + ': ' + m.text().slice(0, 300)); });
  page.on('requestfailed', r => err.push('fallo: ' + r.url()));
  await page.goto(url);
  await page.waitForFunction(() => window.__listo, null, { timeout: 60000 }).catch(e => err.push('sin __listo'));
  await page.waitForTimeout(700);
  const foto = n => page.screenshot({ path: `${dir}/${pre}-${n}.png` });
  await foto('1-inicio');
  await page.click('#lanzar');
  await page.waitForTimeout(450); await foto('2-vuelo');
  await page.waitForTimeout(450); await foto('3-rodando');
  await page.waitForTimeout(1100); await foto('4-cayo');
  await page.waitForTimeout(1500); await foto('5-imo-tira');
  await page.waitForFunction(() => !document.getElementById('lanzar').disabled, null, { timeout: 30000 }).catch(e => err.push('no terminó el choque'));
  await page.waitForTimeout(300); await foto('6-resultado');
  const info = await page.evaluate(() => ({ cps: window.__cps, decidido: document.getElementById('decidido').textContent, vidas: [document.getElementById('vidaYoNum').textContent, document.getElementById('vidaRivalNum').textContent], fps: document.getElementById('fps').textContent }));
  console.log(JSON.stringify({ info, err: err.slice(0, 8) }, null, 1));
  await browser.close();
})();
