// Saca las capturas del juego completo para la página de resumen: la portada, la partida con la Imo nueva (sus posturas
// en cada momento), la tienda, la pausa, los finales y las reglas. Deja PNG en la carpeta que se le diga.
// uso: node capturas-del-juego.js <url de la versión web> <carpeta de salida> [qué: todo | portada | juego | tienda | finales | reglas | estrecha]
const { chromium } = require('playwright');
(async () => {
  const [url, salida, que = 'todo'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const quiere = x => que === 'todo' || que === x;
  const abrir = async (consulta, w = 844, h = 390) => {
    const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 })).newPage();
    p.on('pageerror', e => console.log('ERROR', e.message));
    await p.goto(`${url}?calidad=0${consulta ? '&' + consulta : ''}`);
    await p.waitForFunction(() => window.__juego && (window.__juego.enPortada() || window.__juego.st.fase === 'elige' || window.__juego.enTienda()), null, { timeout: 90000 });
    return p;
  };
  const foto = (p, nombre) => p.screenshot({ path: `${salida}/${nombre}.png` }).then(() => console.log(nombre));
  const elegir = (p, is) => p.evaluate(x => x.forEach(i => window.__juego.tocar(i)), is);
  const fase = (p, f, ms = 60000) => p.waitForFunction(x => window.__juego.st.fase === x, f, { timeout: ms });
  const rafaga = async (p, nombre, veces, cada) => { for (let i = 0; i < veces; i++) { await foto(p, `${nombre}-${String(i).padStart(2, '0')}`); await p.waitForTimeout(cada); } };

  if (quiere('portada')) {
    const p = await abrir('');
    await p.waitForTimeout(3200); await foto(p, 'portada');
    await p.click('#jugar'); await fase(p, 'elige'); await p.waitForTimeout(2600); await foto(p, 'primera-ronda');
    await p.click('#pausa'); await p.waitForTimeout(500); await foto(p, 'pausa');
    await p.click('#salir'); await p.waitForTimeout(2600); await foto(p, 'portada-continuar');
    await p.context().close();
  }
  if (quiere('juego')) {
    // una ronda avanzada: caras compradas y dados especiales en la mano; la escalera de color de picas
    let p = await abrir('ronda=6&monedas=5&compras=cara-estrella:0,cara-escudo:3,cara-comodin:6,dado-doble,dado-picante&mano=picas3,picas2,picas1,doble,picante&caras=k.q.j.16.12-9.8.7.h.h&imo=3&cinta=doble,golpe,ladron&lag=4');
    await p.waitForTimeout(4200); await foto(p, 'ronda6-mano');
    await elegir(p, [0, 1, 2]); await p.waitForTimeout(500); await foto(p, 'ronda6-elegidos');
    await p.click('#lanzar'); await p.waitForTimeout(250);
    await rafaga(p, 'ronda6-tiro', 16, 260);
    await p.context().close();
    // Imo gana un choque: celebra
    p = await abrir('ronda=4&caras=h.2.3.h.h-k.k.q.q.j&imo=3&cinta=golpe,doble,ladron');
    await p.waitForTimeout(2600); await elegir(p, [1, 2]); await p.click('#lanzar'); await p.waitForTimeout(3000);
    await rafaga(p, 'imo-gana', 10, 300);
    await p.context().close();
  }
  if (quiere('tienda')) {
    let p = await abrir('ronda=2&vida=3-1&caras=k.k.k.q.q-h.h.h.2.3&imo=1&cinta=golpe,golpe,golpe&oferta=cara-estrella,dado-critico,duplicador,corazon');
    await p.waitForTimeout(2200); await elegir(p, [0, 1, 2]); await p.click('#lanzar');
    await fase(p, 'fin'); await p.waitForTimeout(700); await rafaga(p, 'ronda-ganada', 5, 280);
    await p.waitForFunction(() => window.__juego.enTienda(), null, { timeout: 30000 }); await p.waitForTimeout(700); await foto(p, 'tienda-primera');
    await p.click('#ofertas .carta[data-i="0"]'); await p.waitForTimeout(450); await foto(p, 'tienda-elige-dado');
    await p.click('.dadito[data-k="4"]'); await p.waitForTimeout(500); await foto(p, 'tienda-cara-puesta');
    await p.context().close();
    p = await abrir('tienda=1&ronda=6&monedas=12&compras=cara-escudo:0,cara-estrella:4,cara-calavera:7,cara-comodin:2,dado-doble,dado-picante,duplicador:13&oferta=cara-estrella,dado-critico,duplicador,corazon');
    await p.waitForTimeout(700); await foto(p, 'tienda-avanzada');
    await p.context().close();
  }
  if (quiere('finales')) {
    let p = await abrir('ronda=3&vida=1-3&caras=h.h.h.2.3-k.k.q.q.j&imo=3&cinta=golpe,golpe,golpe');
    await p.waitForTimeout(2200); await elegir(p, [3, 4]); await p.click('#lanzar');
    await p.waitForFunction(() => !document.getElementById('fin').hidden, null, { timeout: 60000 }); await p.waitForTimeout(800); await foto(p, 'perdiste');
    await p.context().close();
    p = await abrir('ronda=10&vida=3-1&escudos=0-0&caras=k.k.k.q.q-h.h.h.2.3&imo=1&cinta=golpe,golpe,golpe&compras=cara-estrella:0,dado-doble,corazon');
    await p.waitForTimeout(2200); await elegir(p, [0, 1, 2]); await p.click('#lanzar');
    await p.waitForFunction(() => !document.getElementById('fin').hidden, null, { timeout: 60000 }); await p.waitForTimeout(800); await foto(p, 'ganaste');
    await p.context().close();
  }
  if (quiere('reglas')) {
    const p = await abrir('');
    await p.waitForTimeout(1500); await p.click('#comoInicio'); await p.waitForTimeout(500); await foto(p, 'reglas-1');
    await p.click('#otraHoja'); await p.waitForTimeout(400); await foto(p, 'reglas-2');
    await p.context().close();
  }
  if (quiere('estrecha')) {
    let p = await abrir('', 667, 375);
    await p.waitForTimeout(3200); await foto(p, 'estrecha-portada');
    await p.context().close();
    p = await abrir('ronda=6&monedas=5&compras=cara-estrella:0,cara-escudo:3,cara-comodin:6,dado-doble,dado-picante&mano=picas3,picas2,picas1,doble,picante&caras=k.q.j.16.12-9.8.7.h.h&imo=3&cinta=doble,golpe,ladron&lag=4', 667, 375);
    await p.waitForTimeout(4200); await foto(p, 'estrecha-juego');
    await p.context().close();
    p = await abrir('', 390, 844);          // el teléfono de pie: el juego se dibuja de lado
    await p.waitForTimeout(3600); await foto(p, 'vertical-portada');
    await p.context().close();
  }
  await b.close();
})();
