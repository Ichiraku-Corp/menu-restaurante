// Saca una imagen de cada lámina (cada «.pantalla» del archivo de láminas), a doble tamaño.
//   node sacar-laminas.js <ruta completa del archivo .html> <carpeta de salida>
const { chromium } = require('playwright');
(async () => {
  const [archivo, salida] = process.argv.slice(2);
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 2 })).newPage();
  const fallos = [];
  p.on('requestfailed', r => fallos.push(r.url()));
  await p.goto('file://' + archivo);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(700);
  const rotas = await p.evaluate(() => [...document.images].filter(i => !i.naturalWidth).map(i => i.src));
  for (const id of await p.evaluate(() => [...document.querySelectorAll('.pantalla')].map(e => e.id))) {
    await p.locator('#' + id).screenshot({ path: `${salida}/${id}.png` });
    console.log(id);
  }
  console.log('imágenes rotas:', rotas.length, rotas.slice(0, 5), 'pedidos fallidos:', fallos.length, fallos.slice(0, 3));
  await b.close();
})();
