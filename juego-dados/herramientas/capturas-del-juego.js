// Saca las capturas del juego («El reto») para enseñarlas: la portada, una ronda paso a paso (la rival juega primero, mi
// mano, la cuenta, su respuesta), los objetos, los ataques, la Señorita mochi, la ronda ganada, la tienda, las reglas y
// los finales. Usa las direcciones «?…» que solo existen para esto (ver main.js).
// uso: node capturas-del-juego.js <url de la versión web> <carpeta> [todo|portada|ronda|objetos|ataques|mochi|tienda|finales|reglas|estrecha]
const { chromium } = require('playwright');
const [url, carpeta = 'capturas', cual = 'todo'] = process.argv.slice(2);
if (!url) { console.log('uso: node capturas-del-juego.js <url> <carpeta> [qué]'); process.exit(2); }
const quiere = x => cual === 'todo' || cual.split(',').includes(x);

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errores = [];
  const abrir = async (consulta, ancho = 844, alto = 390) => {
    const c = await b.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: 2 }), p = await c.newPage();
    p.on('pageerror', e => errores.push(e.message)); p.on('console', m => { if (m.type() === 'error') errores.push(m.text()); });
    await p.goto(url + (consulta ? '?' + consulta : ''));
    await p.waitForFunction(() => window.__juego && window.__listo, null, { timeout: 60000 });
    return p;
  };
  // la foto se saca justo después de que la mesa 3D se haya dibujado (si no, con el navegador ocupado puede salir en blanco)
  const foto = async (p, nombre) => { await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); await p.screenshot({ path: `${carpeta}/${nombre}.png` }); console.log('  ' + nombre); };
  const fase = (p, f, ms = 60000) => p.waitForFunction(x => window.__juego.st.fase === x, f, { timeout: ms });
  const elegir = async (p, cuales) => { for (const i of cuales) await p.evaluate(k => window.__juego.tocar(k), i); await p.waitForTimeout(350); };
  // una tira de fotos mientras pasa algo: cada «cada» ms, «n» fotos
  const tira = async (p, nombre, n, cada) => { for (let i = 0; i < n; i++) { await p.waitForTimeout(cada); await foto(p, `${nombre}-${String(i).padStart(2, '0')}`); } };
  // la foto de un momento: cuando aparece el letrero grande de esa clase (el combo, la calavera, el ladrón, el fuego, el escudo…)
  // (esas páginas se abren a cámara lenta, «vel=0.35», para que el letrero siga en pantalla cuando sale la foto)
  const LENTA = '&vel=0.35';
  const alSalir = async (p, clase, nombre, ms = 1400) => { await p.waitForSelector('.cartelon.' + clase, { timeout: 90000 }); await p.waitForTimeout(ms); await foto(p, nombre); };

  if (quiere('portada')) {
    const p = await abrir('');
    await p.waitForTimeout(2600); await foto(p, 'portada');
    await p.context().close();
  }
  if (quiere('ronda')) {
    // la primera ronda: la rival pone sus dados, mi mano, mi jugada (con un par) y su respuesta
    const p = await abrir('jugar=1&mano=picas1,corazones1,diamantes3,treboles2,picas2&caras=a.a.k.9.6' + LENTA);
    await p.waitForSelector('.cartelon.imo', { timeout: 90000 }).catch(() => {}); await p.waitForTimeout(700); await foto(p, 'ronda1-imo');
    await fase(p, 'elige'); await p.waitForTimeout(900); await foto(p, 'ronda1-mano');
    await elegir(p, [0, 1, 2, 3, 4]); await foto(p, 'ronda1-elegidos');
    await p.click('#lanzar'); await alSalir(p, 'oro', 'ronda1-combo');
    await p.waitForFunction(() => window.__juego.st.fase === 'imo' && window.__juego.rival.viendo() === 'lanza', null, { timeout: 90000 }); await p.waitForTimeout(900); await foto(p, 'ronda1-responde');
    await p.waitForSelector('.valor.de-rival', { timeout: 90000 }); await p.waitForTimeout(500); await foto(p, 'ronda1-su-dado');
    await fase(p, 'elige'); await p.waitForTimeout(800); await foto(p, 'ronda1-otra-jugada');
    await p.context().close();
  }
  if (quiere('objetos')) {
    // una ronda avanzada: mis objetos sobre el botón (Calculabot, rey, sol, Trébol de packs y mochi) y los de la rival en su placa
    const p = await abrir('ronda=7&monedas=6&compras=objeto-calculabot,objeto-rey,objeto-sol,objeto-trebol,objeto-mochi,dado-doble&mano=picas1,corazones3,diamantes1,doble,treboles2&caras=a.k.j.16.q&imo=mando,pase,omamori&lag=3' + LENTA);
    await fase(p, 'elige'); await p.waitForTimeout(900); await foto(p, 'objetos-mano');
    await elegir(p, [0, 1, 2, 4, 3]); await foto(p, 'objetos-elegidos');
    await p.click('#lanzar'); await p.waitForSelector('.valor.triple', { timeout: 90000 }); await p.waitForTimeout(700); await foto(p, 'objetos-triple');
    await alSalir(p, 'oro', 'objetos-combo');
    await fase(p, 'elige'); await p.waitForTimeout(700); await foto(p, 'objetos-despues');
    await p.click('#misObjetos [data-id="rey"]'); await p.waitForTimeout(400); await foto(p, 'objetos-tocado');
    await p.context().close();
  }
  if (quiere('ataques')) {
    // la calavera rompe su dado más alto, el ladrón le roba el más bajo y el fuego quema su mejor combo
    const p = await abrir('ronda=5&compras=cara-calavera:0,cara-escudo:3,dado-ladron,dado-fuego&mano=picas1,ladron,fuego,corazones1,diamantes2&caras=c.10.12.s.q&imo=mando&lag=4' + LENTA);
    await fase(p, 'elige'); await p.waitForTimeout(700);
    await elegir(p, [0, 1, 2, 3, 4]); await foto(p, 'ataques-elegidos');
    await p.click('#lanzar');
    for (const [clase, nombre] of [['morado', 'ataques-calavera'], ['noche', 'ataques-ladron'], ['fuego', 'ataques-fuego'], ['celeste', 'ataques-escudo']]) await alSalir(p, clase, nombre);
    await fase(p, 'elige'); await p.waitForTimeout(700); await foto(p, 'ataques-despues');
    await p.context().close();
  }
  if (quiere('mochi')) {
    const p = await abrir('ronda=4&compras=objeto-mochi,objeto-galletas&mano=picas2,corazones1,diamantes3,treboles2,picas1&caras=h.a.k.9.j&imo=mando&lag=2');
    await fase(p, 'elige'); await p.waitForTimeout(800); await foto(p, 'mochi-antes');
    await p.click('#misObjetos [data-id="mochi"]'); await p.evaluate(() => window.__juego.tocar(0));
    const mejores = await p.evaluate(() => window.__juego.mesa().grupos.flatMap((g, i) => g.dados.map((d, k) => ({ g: i, k, vale: d.vale }))).filter(d => typeof d.vale === 'number').sort((a, b) => b.vale - a.vale).slice(0, 2));
    for (const x of mejores) await p.evaluate(([g, k]) => window.__juego.tocarRival(g, k), [x.g, x.k]);
    await p.waitForTimeout(500); await foto(p, 'mochi-eligiendo');
    await p.click('#lanzar'); await tira(p, 'mochi', 5, 500);
    await fase(p, 'elige'); await p.waitForTimeout(600); await foto(p, 'mochi-despues');
    await p.context().close();
  }
  if (quiere('tienda')) {
    // gano la ronda 1 con una jugada (la rival pone poco) y se abre la tienda
    let p = await abrir('jugar=1&pone=24-30&mano=picas1,corazones1,diamantes3,treboles2,picas2&caras=a.a.k.9.6');
    await fase(p, 'elige'); await p.waitForTimeout(500); await elegir(p, [0, 1, 2, 3, 4]); await p.click('#lanzar');
    await fase(p, 'fin'); await tira(p, 'ronda-ganada', 4, 500);
    await p.waitForFunction(() => window.__juego.enTienda(), null, { timeout: 30000 }); await p.waitForTimeout(700); await foto(p, 'tienda-primera');
    await p.context().close();
    // una tienda avanzada: con objetos (uno elegido para vender), una cara elegida y sus dados marcados
    p = await abrir('tienda=1&ronda=6&monedas=13&compras=objeto-calculabot,objeto-sol,objeto-jarra,cara-estrella:0,cara-escudo:3,cara-comodin:6,dado-doble,dado-picante&oferta=cara-calavera,objeto-mochi,dado-ladron,mano');
    await p.waitForTimeout(900); await foto(p, 'tienda-avanzada');
    await p.click('#tiendaObjetos [data-id="calculabot"]'); await p.waitForTimeout(350); await foto(p, 'tienda-vender');
    await p.click('#ofertas .carta[data-i="0"]'); await p.waitForTimeout(350); await foto(p, 'tienda-elige-dado');
    await p.context().close();
  }
  if (quiere('finales')) {
    // perder: una jugada floja contra una rival fuerte, con una sola jugada (se fuerza gastando las otras)
    let p = await abrir('ronda=3&mano=picas1,corazones1,diamantes3,treboles2,picas2&caras=2.2.4.3.3&imo=mando');
    for (let i = 0; i < 6; i++) {
      await p.waitForFunction(() => window.__juego.st.fase === 'elige' || !document.getElementById('fin').hidden, null, { timeout: 60000 });
      if (await p.evaluate(() => !document.getElementById('fin').hidden)) break;
      await p.waitForTimeout(300); await p.evaluate(() => window.__juego.tocar(window.__juego.caras().findIndex(c => c !== null))); await p.waitForTimeout(200); await p.click('#lanzar');
    }
    await p.waitForFunction(() => !document.getElementById('fin').hidden, null, { timeout: 60000 }); await p.waitForTimeout(700); await foto(p, 'perdiste');
    await p.context().close();
    // ganar la partida: la última ronda, con la rival poniendo poco
    p = await abrir('ronda=10&pone=30-40&imo=&compras=objeto-calculabot,cara-estrella:0&mano=picas1,corazones1,diamantes3,treboles2,picas2&caras=e.a.k.9.6');
    await fase(p, 'elige'); await p.waitForTimeout(400); await elegir(p, [1, 2, 3, 4, 0]); await p.click('#lanzar');
    await p.waitForFunction(() => !document.getElementById('fin').hidden, null, { timeout: 60000 }); await p.waitForTimeout(800); await foto(p, 'ganaste');
    await p.context().close();
    // la pausa
    p = await abrir('jugar=1');
    await fase(p, 'elige'); await p.click('#pausa'); await p.waitForTimeout(500); await foto(p, 'pausa');
    await p.context().close();
  }
  if (quiere('reglas')) {
    const p = await abrir('');
    await p.waitForTimeout(1500); await p.click('#comoInicio'); await p.waitForTimeout(500); await foto(p, 'reglas-1');
    await p.click('#otraHoja'); await p.waitForTimeout(400); await foto(p, 'reglas-2');
    await p.click('#otraHoja'); await p.waitForTimeout(400); await foto(p, 'reglas-3');
    await p.context().close();
  }
  if (quiere('estrecha')) {
    let p = await abrir('', 667, 375);
    await p.waitForTimeout(3000); await foto(p, 'estrecha-portada');
    await p.context().close();
    p = await abrir('ronda=9&monedas=5&compras=objeto-calculabot,objeto-rey,objeto-sol,objeto-despertador,objeto-mochi,cara-estrella:0,dado-doble,mano&imo=mando,control,pase,segunda', 667, 375);
    await fase(p, 'elige'); await p.waitForTimeout(900); await foto(p, 'estrecha-juego');
    await p.context().close();
    p = await abrir('tienda=1&ronda=9&monedas=13&compras=objeto-calculabot,objeto-sol,objeto-jarra,objeto-rey,cara-estrella:0,cara-escudo:3,cara-comodin:6,dado-doble,dado-picante,dado-ladron,duplicador:0,duplicador:1,duplicador:2', 667, 375);
    await p.waitForTimeout(900); await foto(p, 'estrecha-tienda');
    await p.click('#tiendaObjetos [data-id="calculabot"]'); await p.waitForTimeout(350); await foto(p, 'estrecha-tienda-vender');
    await p.context().close();
    p = await abrir('', 390, 844);          // el teléfono de pie: el juego se dibuja de lado
    await p.waitForTimeout(3000); await foto(p, 'vertical-portada');
    await p.context().close();
  }
  console.log(errores.length ? `ERRORES DE LA PÁGINA: ${errores.length}\n  ${errores.slice(0, 5).join('\n  ')}` : 'sin errores de la página');
  await b.close();
})();
