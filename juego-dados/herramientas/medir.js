// Mide una página de juego en Chromium sin GPU (SwiftShader): bytes transferidos, tiempo hasta "listo" y cuadros por segundo.
// uso: node medir.js <url> <etiqueta> [cpu=1] [ancho=844] [alto=390] [captura.png]
const { chromium } = require('playwright');
(async () => {
  const [url, tag, cpu = '1', w = '844', h = '390', shot] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
  const ctx = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  let bytes = 0, reqs = 0; const porArchivo = {};
  const urls = {};
  cdp.on('Network.requestWillBeSent', e => { urls[e.requestId] = e.request.url; });
  cdp.on('Network.loadingFinished', e => { bytes += e.encodedDataLength; reqs++; const n = (urls[e.requestId] || '').split('/').pop().split('?')[0] || '(pagina)'; porArchivo[n] = (porArchivo[n] || 0) + e.encodedDataLength; });
  if (+cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: +cpu });
  const errores = [];
  page.on('pageerror', e => errores.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errores.push('console: ' + m.text().slice(0, 200)); });
  const t0 = Date.now();
  await page.goto(url, { waitUntil: 'commit' });
  let listo = null;
  try { await page.waitForFunction(() => window.__listo, null, { timeout: 180000, polling: 50 }); listo = await page.evaluate(() => window.__listo); } catch (e) { errores.push('no llegó a listo: ' + e.message.slice(0, 120)); }
  const pared = Date.now() - t0;
  // cuadros por segundo durante 4 s
  const fps = await page.evaluate(() => new Promise(r => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t < 4000) requestAnimationFrame(f); else r(n / ((performance.now() - t) / 1000)); }; requestAnimationFrame(f); }));
  let mem = null; try { const m = await cdp.send('Memory.getAllTimeSamplingProfile').catch(() => null); const hp = await page.evaluate(() => performance.memory ? performance.memory.usedJSHeapSize : null); mem = hp; } catch (e) {}
  if (shot) await page.screenshot({ path: shot });
  const top = Object.entries(porArchivo).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k}=${(v / 1e6).toFixed(2)}MB`).join(' ');
  console.log(JSON.stringify({ tag, cpu: +cpu, listo_ms: listo && Math.round(listo), pared_ms: pared, transferido_MB: +(bytes / 1e6).toFixed(2), pedidos: reqs, fps_swiftshader: +fps.toFixed(1), heapJS_MB: mem && +(mem / 1e6).toFixed(1), top, errores: errores.slice(0, 5) }));
  await browser.close();
})();
