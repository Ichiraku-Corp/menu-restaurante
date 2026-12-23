// Mide una de las dos versiones de la prueba en Chromium sin tarjeta gráfica (SwiftShader).
// Da: megas descargados, tiempo hasta que la mesa está lista, cuadros por segundo y trabajo del procesador por cuadro.
// uso: node medir.js <web|godot> <url> [cpu=1] [escala=1] [ancho=844] [alto=390]
// "cpu" simula un procesador N veces más lento. Los cuadros por segundo aquí NO son los de un teléfono
// (no hay tarjeta gráfica): sirven solo para comparar una versión con la otra.
const { chromium } = require('playwright');
(async () => {
  const [tipo, url, cpu = '1', dsf = '1', w = '844', h = '390'] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dsf });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable'); await cdp.send('Performance.enable');
  let bytes = 0, pedidos = 0;
  cdp.on('Network.loadingFinished', e => { bytes += e.encodedDataLength; pedidos++; });
  if (+cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: +cpu });
  const err = [];
  page.on('pageerror', e => err.push(e.message.slice(0, 120)));
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__listo, null, { timeout: 240000, polling: 30 }).catch(() => err.push('no llegó a estar lista'));
  const listo = await page.evaluate(() => Math.round(window.__listo || 0));
  await page.waitForTimeout(1500);
  const metricas = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  const tramo = async ms => {
    const a = await metricas();
    const cuadros = await page.evaluate(ms => new Promise(r => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t < ms) requestAnimationFrame(f); else r({ n, ms: performance.now() - t }); }; requestAnimationFrame(f); }), ms);
    const b = await metricas();
    return { cps: +(cuadros.n * 1000 / cuadros.ms).toFixed(1), cpu_ms_por_cuadro: +(((b.TaskDuration - a.TaskDuration) * 1000) / cuadros.n).toFixed(2), cpu_ocupada: Math.round(100 * (b.TaskDuration - a.TaskDuration) / (cuadros.ms / 1000)) + '%' };
  };
  const quieto = await tramo(3000);
  const u = +h / 100;
  if (tipo === 'web') { await page.evaluate(() => { window.__juego.tocar(0); window.__juego.tocar(1); window.__juego.tocar(2); }); await page.click('#lanzar'); }
  else await page.mouse.click(+w - 23 * u, +h - 10.6 * u);
  const jugando = await tramo(4500);
  const heap = await cdp.send('Runtime.getHeapUsage').catch(() => ({}));
  console.log(JSON.stringify({ tipo, cpu: +cpu, escala: +dsf, listo_ms: listo, descarga_MB: +(bytes / 1e6).toFixed(2), pedidos, quieto, jugando,
    memoria_MB: heap.usedSize ? +(((heap.usedSize || 0) + (heap.backingStorageSize || 0)) / 1e6).toFixed(0) : null, err }));
  await browser.close();
})();
