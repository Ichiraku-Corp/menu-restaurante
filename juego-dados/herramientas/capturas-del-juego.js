// Saca las capturas del juego («El duelo», con dados de 20 caras) para enseñarlas: la portada, las reglas y la
// colección; la primera ronda paso a paso (mi mano con caras vacías, «Dar la vuelta», los dados elegidos con lo que
// anuncia el botón, el choque, el golpe); el resumen, el premio de los tres con su pago, la tienda y la ronda 2; una
// ronda con escudo, dado dorado y dados negativos (con fichas, objetos, habilidades y dados especiales); la jefa (su
// entrada, su cuadro y la pausa) y la jefa final; la última jugada y los tres finales (le quedó vida, sin dados y
// «¡Ganaste!»). Usa las direcciones «?…» que solo existen para esto (ver main.js).
// uso: node capturas-del-juego.js <url de la versión web> <carpeta> [todo|fijas|ronda|especial|jefa|finales|estrecha] [escala=2]
const { chromium } = require('playwright');
const fs = require('fs');
const [url, carpeta = 'capturas', cual = 'todo', escala = '2'] = process.argv.slice(2);
if (!url) { console.log('uso: node capturas-del-juego.js <url> <carpeta> [qué] [escala]'); process.exit(2); }
const quiere = x => cual === 'todo' || cual.split(',').includes(x);
fs.mkdirSync(carpeta, { recursive: true });

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errores = [];
  const abrir = async (consulta, ancho = 844, alto = 390) => {
    const c = await b.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: +escala }), p = await c.newPage();
    p.on('pageerror', e => errores.push('ERROR ' + e.message)); p.on('console', m => { if (m.type() === 'error') errores.push('consola: ' + m.text()); });
    await p.goto(url + (consulta ? '?' + consulta : ''), { waitUntil: 'load' });
    await p.waitForFunction(() => window.__juego && window.__listo, null, { timeout: 90000 });
    return p;
  };
  // la foto se saca justo después de que la mesa 3D se haya dibujado (si no, con el navegador ocupado puede salir en blanco)
  const foto = async (p, nombre, ms = 0) => { if (ms) await p.waitForTimeout(ms); await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); await p.screenshot({ path: `${carpeta}/${nombre}.png` }); console.log('  ' + nombre); };
  const fase = (p, f, ms = 240000) => p.waitForFunction(x => window.__juego.st.fase === x, f, { timeout: ms });
  const visible = (p, id, ms = 240000) => p.waitForFunction(x => { const el = document.getElementById(x); return el && !el.hidden; }, id, { timeout: ms });
  const elegir = async (p, cuales) => { for (const i of cuales) await p.evaluate(k => window.__juego.tocar(k), i); await p.waitForTimeout(300); };
  // los sitios de mi mano que muestran una carta (o lo que sea menos una cara vacía)
  const conCarta = async (p, n = 5, menos = ['vacio']) => (await p.evaluate(() => window.__juego.caras())).map((c, i) => (c !== null && !menos.includes(c) ? i : -1)).filter(i => i >= 0).slice(0, n);
  // una tira de fotos mientras pasa algo: «n» fotos, una cada «cada» ms
  const tira = async (p, nombre, n, cada) => { for (let i = 1; i <= n; i++) await foto(p, `${nombre}-${i}`, cada); };
  const paso = async (nombre, f) => { if (!quiere(nombre)) return; console.log(nombre); try { await f(); } catch (e) { errores.push(`«${nombre}» se paró: ${e.message.split('\n')[0]}`); } };

  // --- las pantallas fijas: la portada, las cuatro hojas de reglas y la colección ---
  await paso('fijas', async () => {
    const p = await abrir('');
    await p.waitForFunction(() => window.__juego.enPortada());
    await foto(p, '01-portada', 2500);
    await p.click('#comoInicio'); await foto(p, '02-reglas-1', 500);
    for (const n of [2, 3, 4]) { await p.click('#otraHoja'); await foto(p, '02-reglas-' + n, 500); }
    await p.click('#cerrarReglas');
    await p.click('#verColeccion'); await foto(p, '03-coleccion', 500);
    const logro = await p.$('#colLogros .insignia'); if (logro) { await logro.click(); await foto(p, '03-coleccion-logro', 250); }
    await p.context().close();
  });

  // --- la primera ronda, de un golpe: mi mano llega con dos caras vacías, les doy la vuelta (sale la K que faltaba) y
  //     lanzo una escalera de color; y lo que viene entre ronda y ronda: el resumen, el premio (con el ángel), la tienda ---
  const RONDA1 = 'vel=1&mano=picas20,picas20,picas20,picas20,corazones20,diamantes20,treboles20&caras=10.j.q.v.9.v.4&giro=k.9&cuadro=3,2/4//2/o2&monedas=9&oferta=objeto-calculabot,ficha-roja,dado-neon,cara-estrella&trato=angel:cara-estrella,johnny:fichas-roja-verde,diablo:objeto-par';
  await paso('ronda', async () => {
    const p = await abrir(RONDA1);
    await fase(p, 'elige'); await foto(p, '04-ronda1-mano', 900);
    await p.click('#vuelta'); await foto(p, '04-ronda1-vacias-elegidas', 350);      // sin elegir nada, el botón elige las caras vacías
    await p.click('#vuelta'); await tira(p, '04-ronda1-vuelta', 3, 330);            // otro toque: se dan la vuelta
    await fase(p, 'elige'); await foto(p, '04-ronda1-tras-la-vuelta', 500);
    await elegir(p, [0, 1, 2, 3, 4]); await foto(p, '05-ronda1-elegidos', 300);
    await p.click('#lanzar');
    await tira(p, '06-ronda1-golpe', 9, 520);
    await visible(p, 'resumen'); await foto(p, '07-resumen', 1500);
    await p.click('#resSeguir');
    await visible(p, 'premio'); await foto(p, '08-premio', 700);
    await p.click('#tratos button[data-quien="angel"]'); await foto(p, '09-premio-pago', 400);
    await (await p.$$('#pagoDados .dadito'))[0].click();
    const brillan = await p.$$('#pagoDados .dadito.valido:not(.marcado)'); await brillan[Math.min(1, brillan.length - 1)].click();
    await foto(p, '09-premio-pago-listo', 400);
    await p.click('#pagoDar');
    await visible(p, 'tienda'); await foto(p, '10-tienda', 700);
    await p.click('#mostrador .tabla[data-i="0"]'); await foto(p, '10-tienda-objeto', 350);
    await p.click('#comprar'); await foto(p, '10-tienda-comprado', 500);
    const dado = await p.$('#mostrador .tabla[data-id^="dado-"]'); if (dado) { await dado.click(); await foto(p, '10-tienda-dado', 350); }
    const cara = await p.$('#mostrador .tabla[data-id^="cara-"]'); if (cara) { await cara.click(); await foto(p, '10-tienda-habilidad', 350); }
    await p.click('#sigRonda');
    await p.waitForFunction(() => window.__juego.st.fase === 'elige' && window.__juego.corrida().ronda === 2, null, { timeout: 240000 });
    await foto(p, '11-ronda2', 700);
    await p.context().close();
  });

  // --- una ronda con de todo: su escudo, su dado dorado y sus dados negativos; mis fichas, mis objetos, mis
  //     habilidades y mis dados especiales ---
  const SACO = 'picas20,picas20,picas20,picas20,corazones20,corazones20,corazones20,corazones20,diamantes20,diamantes20,diamantes20,treboles20,treboles20,treboles20,neon,ladron,dorado,electro,doble,picante';
  await paso('especial', async () => {
    const p = await abrir(`ronda=5&vel=1&vida=300&cuadro=6,4/s,5/o2,3/nc,6/nf&dados=${SACO}&compras=objeto-calculabot,objeto-mochi,objeto-jarra,ficha-negra,ficha-rosa,ficha-azul,cara-calavera:0,cara-escudo:4,cara-trebol:8&mano=%230,%234,picas20,corazones20,diamantes20,ladron,doble&caras=c.s.8.v.k.5.9`);
    await fase(p, 'elige'); await foto(p, '12-especial-mano', 900);
    // jugada 1: la ficha negra rompe su dado más alto; la Señorita mochi pone mi dado vacío en su cara más alta; después, la calavera y cuatro dados
    await p.evaluate(() => window.__juego.usarFicha(0)); await foto(p, '13-ficha-negra', 900);
    await fase(p, 'elige'); await p.waitForTimeout(300);
    await elegir(p, [3]); await foto(p, '13-mochi-elegido', 300);
    await p.evaluate(() => window.__juego.usarMochi()); await tira(p, '13-mochi', 2, 420);
    await fase(p, 'elige'); await p.waitForTimeout(300);
    await elegir(p, [6, 0, 2, 3, 4]); await foto(p, '14-jugada1-elegidos', 300);
    await p.click('#lanzar'); await tira(p, '14-jugada1-golpe', 7, 600);
    // jugada 2: contra su escudo (solo llega la mitad), con el ladrón; antes, la ficha azul (una vuelta más) y doy la vuelta
    await fase(p, 'elige'); await foto(p, '15-escudo-mano', 700);
    await p.evaluate(() => { const j = window.__juego, i = j.corrida().fichas.indexOf('azul'); if (i >= 0) j.usarFicha(i); }); await foto(p, '15-ficha-azul', 700);
    await fase(p, 'elige'); await p.waitForTimeout(300);
    await elegir(p, await conCarta(p, 3, ['vacio', 'escudo'])); await foto(p, '15-escudo-elegidos', 300);
    await p.click('#lanzar'); await tira(p, '15-escudo-golpe', 7, 600);
    // jugada 3: su dado dorado
    await fase(p, 'elige'); await p.waitForTimeout(400);
    await elegir(p, await conCarta(p, 3, ['vacio', 'escudo'])); await foto(p, '17-dorado-elegidos', 300);
    await p.click('#lanzar'); await tira(p, '17-dorado-golpe', 6, 600);
    // al bajar la casilla 4 salta su dado negativo (el candado): mi escudo lo para si lo tengo en la mano
    await p.waitForFunction(() => window.__juego.st.fase === 'imo' && window.__juego.st.hechas === 3, null, { timeout: 240000 }).catch(() => {});
    await tira(p, '18-negativo', 6, 450);
    await fase(p, 'elige'); await foto(p, '19-despues-del-negativo', 600);
    await p.context().close();
  });

  // --- la jefa: su entrada, su cuadro (el doble de dados) y la pausa; y la jefa final ---
  await paso('jefa', async () => {
    let p = await abrir('ronda=3&vel=1');
    await p.waitForFunction(() => !document.getElementById('entrada').hidden, null, { timeout: 90000 });
    await foto(p, '20-jefa-entrada', 250);
    await fase(p, 'elige'); await foto(p, '21-jefa', 700);
    await p.click('#pausa'); await foto(p, '22-pausa', 500);
    await p.context().close();
    p = await abrir(`ronda=9&vel=2&dados=${SACO}&compras=objeto-calculabot,objeto-trio,objeto-reloj,ficha-roja,ficha-dorada,ficha-rosa,cara-estrella:0,cara-comodin:0,cara-calavera:5`);
    await fase(p, 'elige'); await foto(p, '23-jefa-final', 700);
    await p.context().close();
  });

  // --- la última jugada y los tres finales: le quedó vida, me quedé sin dados y gané la partida ---
  await paso('finales', async () => {
    const hastaElFin = async (p, cuantos = 5, alLlegar = null) => {
      for (let n = 0; n < 9; n++) {
        await p.waitForFunction(() => window.__juego.st.fase === 'elige' || window.__juego.st.fase === 'fin', null, { timeout: 240000 });
        if (await p.evaluate(() => window.__juego.st.fase) === 'fin') break;
        if (alLlegar) await alLlegar();
        const cuales = await p.evaluate(n => window.__juego.mano().map((t, i) => (t ? i : -1)).filter(i => i >= 0).slice(0, n), cuantos);
        await elegir(p, cuales); await p.click('#lanzar'); await p.waitForTimeout(400);
      }
      await visible(p, 'fin');
    };
    let p = await abrir('vel=5&vida=900&cuadro=K,K/K,K/s,K/K,K/K,K');
    // de 2 en 2 dados: se acaban las jugadas antes que los dados. Al llegar a la última, se nota.
    await hastaElFin(p, 2, async () => { if (await p.evaluate(() => window.__juego.ultima().es)) await foto(p, '24-ultima-jugada', 1300); });
    await foto(p, '24-final-le-quedo-vida', 900);
    await p.context().close();
    p = await abrir('vel=5&vida=900&cuadro=K,K/K,K/K,K/K,K/K,K&dados=picas20,picas20,picas20,corazones20,corazones20,corazones20,diamantes20,diamantes20,diamantes20,treboles20,treboles20,treboles20');
    await hastaElFin(p); await foto(p, '25-final-sin-dados', 900);
    await p.context().close();
    p = await abrir('ronda=9&vel=3&vida=20&cuadro=////&mano=picas20,corazones20,diamantes20,picas20,treboles20&caras=6.6.6.5.5');
    await fase(p, 'elige'); await elegir(p, [0, 1, 2, 3, 4]); await p.click('#lanzar'); await p.waitForTimeout(400);
    await hastaElFin(p); await foto(p, '26-final-ganaste', 900);      // (la jefa final revive una vez: hace falta otra jugada)
    await p.context().close();
  });

  // --- en una pantalla más estrecha (667 × 375): la portada, la mesa, el premio y la tienda ---
  await paso('estrecha', async () => {
    let p = await abrir('', 667, 375);
    await p.waitForFunction(() => window.__juego.enPortada());
    await foto(p, '30-estrecha-portada', 2500);
    await p.context().close();
    p = await abrir(RONDA1.replace('vel=1', 'vel=3'), 667, 375);
    await fase(p, 'elige'); await foto(p, '31-estrecha-mano', 700);
    await p.click('#vuelta'); await p.waitForTimeout(250); await p.click('#vuelta'); await p.waitForTimeout(300);
    await fase(p, 'elige'); await p.waitForTimeout(300);
    await elegir(p, [0, 1, 2, 3, 4]); await foto(p, '31-estrecha-elegidos', 300);
    await p.click('#lanzar');
    await visible(p, 'resumen'); await foto(p, '32-estrecha-resumen', 800);
    await p.click('#resSeguir');
    await visible(p, 'premio'); await foto(p, '33-estrecha-premio', 600);
    await p.click('#tratos button[data-quien="johnny"]'); await foto(p, '33-estrecha-pago', 400);
    for (let n = 0; n < 2; n++) await p.click('#pagoDados .dadito:not(.marcado)');      // (la pantalla se vuelve a pintar con cada toque)
    await p.click('#pagoDar');
    await visible(p, 'tienda'); await foto(p, '34-estrecha-tienda', 600);
    await p.click('#sigRonda');
    await p.waitForFunction(() => window.__juego.st.fase === 'elige' && window.__juego.corrida().ronda === 2, null, { timeout: 240000 });
    await foto(p, '35-estrecha-ronda2', 600);
    await p.context().close();
    p = await abrir('ronda=6&vel=3&compras=objeto-calculabot,objeto-par,objeto-trio,objeto-reloj,objeto-bolso,ficha-roja,ficha-dorada,ficha-rosa', 667, 375);
    await fase(p, 'elige'); await foto(p, '36-estrecha-jefa-con-todo', 700);
    await p.context().close();
  });

  for (const e of [...new Set(errores)]) console.log(e);
  await b.close();
  process.exit(errores.length ? 1 : 0);
})();
