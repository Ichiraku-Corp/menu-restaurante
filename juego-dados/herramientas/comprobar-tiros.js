// Comprueba miles de tiros: cada uno debe terminar mostrando arriba el número decidido,
// apoyado en la mesa (ni hundido ni flotando) y en el sitio pedido.
// uso: node comprobar-tiros.js <url de la versión web> [cuántos=3000]
const { chromium } = require('playwright');
(async () => {
  const [url, cuantos = '3000'] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 844, height: 390 } })).newPage();
  await page.goto(url);
  await page.waitForFunction(() => window.__juego);
  const r = await page.evaluate(async n => {
    const d = await import('./js/dados.js'), T = await import('./lib/three.ichiraku.min.js');
    d.geometriaDado(d.D6);
    const pos = new T.Vector3(), q = new T.Quaternion();
    let malos = 0, hundidos = 0, lejos = 0, minY = 9, pasos = 0;
    const porValor = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      const valor = 1 + (i % 6), mio = i % 2 === 0;
      const desde = mio ? { x: 0.8 + Math.random() * 0.3, z: 0.44 + Math.random() * 0.1 } : { x: -0.75 - Math.random() * 0.3, z: -1.02 };
      const hasta = { x: -0.6 + Math.random() * 1.2, z: (mio ? -0.21 : -0.58) + (Math.random() - 0.5) * 0.09 };
      const plan = d.planearTiro(d.D6, { desde, hasta, valor, alto0: 0.3 });
      for (let t = 0; t <= plan.dur; t += 1 / 60) { plan.estado(t, pos, q); pasos++; if (pos.y < 0.109) hundidos++; if (pos.y < minY) minY = pos.y; }
      plan.estado(plan.dur, pos, q);
      if (d.caraArriba(d.D6, q) !== valor) malos++; else porValor[valor]++;
      if (Math.hypot(pos.x - hasta.x, pos.z - hasta.z) > 0.002 || Math.abs(pos.y - 0.11) > 0.002) lejos++;
    }
    return { tiros: n, cayeron_en_lo_decidido: n - malos, fallos: malos, fuera_de_sitio: lejos, cuadros_revisados: pasos, cuadros_hundido_en_la_mesa: hundidos, altura_minima_del_centro: +minY.toFixed(4), por_valor: porValor.slice(1) };
  }, +cuantos);
  console.log(JSON.stringify(r));
  await browser.close();
  process.exit(r.fallos || r.fuera_de_sitio || r.cuadros_hundido_en_la_mesa ? 1 : 0);
})();
