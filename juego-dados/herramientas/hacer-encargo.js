// Pasa la hoja de encargo de los jefes (guia-personaje/encargo-jefes.html) a PDF, y saca una vista de cada página en PNG.
// uso: node hacer-encargo.js [carpeta de salida de las vistas]
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
(async () => {
  const dir = path.resolve(__dirname, '../guia-personaje'), vistas = process.argv[2], raiz = path.resolve(__dirname, '../..');
  // un servidor de un momento, solo en esta máquina, para que la página pueda leer sus imágenes (el arte original está en assets/)
  const servidor = http.createServer((req, res) => {
    const archivo = path.join(raiz, decodeURIComponent(req.url.split('?')[0]));
    if (!archivo.startsWith(raiz) || !fs.existsSync(archivo) || fs.statSync(archivo).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(archivo)] || 'application/octet-stream' }); fs.createReadStream(archivo).pipe(res);
  });
  await new Promise(listo => servidor.listen(0, '127.0.0.1', listo));
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 2 })).newPage();
  await page.goto(`http://127.0.0.1:${servidor.address().port}/juego-dados/guia-personaje/encargo-jefes.html`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  const rotas = await page.evaluate(() => [...document.images].filter(i => !i.complete || !i.naturalWidth).map(i => i.getAttribute('src')));
  if (rotas.length) console.log('IMÁGENES QUE NO CARGAN:', rotas);
  // las imágenes, a la medida en que se imprimen (3 veces su tamaño en pantalla): así el PDF pesa poco y se puede enviar
  await page.evaluate(async () => {
    for (const img of document.images) {
      const ancho = Math.min(img.naturalWidth, Math.round(img.getBoundingClientRect().width * 3)), alto = Math.round(ancho * img.naturalHeight / img.naturalWidth);
      const c = document.createElement('canvas'); c.width = ancho; c.height = alto;
      const g = c.getContext('2d'), fondo = getComputedStyle(img.parentElement).backgroundColor;
      g.fillStyle = fondo && fondo !== 'rgba(0, 0, 0, 0)' ? fondo : '#ffffff'; g.fillRect(0, 0, ancho, alto);      // los dibujos transparentes, sobre el color de su tarjeta
      g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, ancho, alto);
      img.src = c.toDataURL('image/jpeg', 0.84); await img.decode();
    }
  });
  // ninguna página debe desbordarse
  const desborda = await page.evaluate(() => [...document.querySelectorAll('.pagina')].map((p, i) => ({ pagina: i + 1, contenido: Math.max(...[...p.children].filter(c => !c.classList.contains('pie')).map(c => c.getBoundingClientRect().bottom - p.getBoundingClientRect().top)), tope: p.querySelector('.pie').getBoundingClientRect().top - p.getBoundingClientRect().top })));
  for (const d of desborda) console.log(`página ${d.pagina}: el contenido llega a ${Math.round(d.contenido)} px de ${Math.round(d.tope)} px${d.contenido > d.tope ? '  ← SE DESBORDA' : ''}`);
  await page.pdf({ path: path.join(dir, 'encargo-jefes.pdf'), format: 'A4', printBackground: true, preferCSSPageSize: true });
  if (vistas) { const ps = await page.$$('.pagina'); for (let i = 0; i < ps.length; i++) await ps[i].screenshot({ path: path.join(vistas, `encargo-${i + 1}.png`) }); }
  await browser.close(); servidor.close();
  console.log('listo:', path.join(dir, 'encargo-jefes.pdf'));
})();
