// Abre la sala de pruebas en un navegador sin ventana, hace lo que diga un guion corto y guarda capturas.
//   node juegos-clientes/herramientas/mirar.js <carpeta de salida> <guion.js> [ancho] [alto] [vel]      (ESCALA=2 saca las capturas al doble, para enseñarlas)
// El guion es un archivo que exporta una función async (page, foto) => { … }; foto('nombre') guarda una captura.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');

(async () => {
  const [salida, guion, ancho = '844', alto = '390', vel = '1'] = process.argv.slice(2);
  fs.mkdirSync(salida, { recursive: true });
  const navegador = await chromium.launch();
  const contexto = await navegador.newContext({ viewport: { width: +ancho, height: +alto }, deviceScaleFactor: +process.env.ESCALA || 1, hasTouch: +alto > +ancho, isMobile: +alto > +ancho });
  const page = await contexto.newPage();
  const fallos = [];
  page.on('pageerror', e => fallos.push('ERROR ' + e.message));
  page.on('console', m => { if (m.type() === 'error') fallos.push('consola: ' + m.text()); });
  page.on('requestfailed', r => fallos.push('no cargó: ' + r.url()));
  page.on('response', r => { if (r.status() >= 400) fallos.push(r.status() + ' ' + r.url()); });
  await page.goto(`http://localhost:${process.env.PUERTO || 8084}/index.html?vel=${vel}`);
  await page.waitForFunction(() => window.__sala);
  const foto = async nombre => { await page.screenshot({ path: path.join(salida, nombre + '.png') }); };
  try { await require(path.resolve(guion))(page, foto); } catch (e) { fallos.push('GUION: ' + e.message); await foto('fallo').catch(() => {}); }
  console.log(fallos.length ? fallos.join('\n') : 'sin fallos');
  await navegador.close();
})();
