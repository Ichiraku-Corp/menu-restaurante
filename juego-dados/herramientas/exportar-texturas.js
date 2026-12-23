// Guarda como PNG las texturas que la versión web dibuja al vuelo (números de los dados y tapete),
// para que la versión de Godot use exactamente las mismas.
// uso: node exportar-texturas.js <url de la versión web> <carpeta de salida>
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [url, dir] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 844, height: 390 } })).newPage();
  await page.goto(url);
  await page.waitForFunction(() => window.__juego);
  const datos = await page.evaluate(async () => {
    const d = await import('./js/dados.js'), e = await import('./js/escena.js');
    return {
      'dado-blanco.png': d.texturaDado(d.TIPOS.d6, '#ffffff', '#1B2D6B').image.toDataURL('image/png'),
      'dado-imo.png': d.texturaDado(d.TIPOS.d6, '#F5BE14', '#1B2D6B').image.toDataURL('image/png'),
      'tapete.png': e.texturaTapete('Imo').image.toDataURL('image/png'),
    };
  });
  for (const [nombre, url64] of Object.entries(datos)) { fs.writeFileSync(`${dir}/${nombre}`, Buffer.from(url64.split(',')[1], 'base64')); console.log('guardado', nombre); }
  await browser.close();
})();
