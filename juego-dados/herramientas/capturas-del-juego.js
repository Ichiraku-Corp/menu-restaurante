// Saca las capturas del juego («El reto») para enseñarlas: la portada, una ronda paso a paso (la rival pone sus
// combinaciones, mi mano, a cuál ataco, la cuenta, el golpe, el combo con su dado de regalo y lo que ella juega después),
// combinar dos dados, sus dados negativos (y mi escudo), los objetos, los poderes, la Señorita mochi, la ronda ganada,
// la tienda, las reglas y los finales. Usa las direcciones «?…» que solo existen para esto (ver main.js).
// uso: node capturas-del-juego.js <url de la versión web> <carpeta> [todo|portada|ronda|combinar|negativos|objetos|ataques|mochi|tienda|finales|reglas|estrecha]
const { chromium } = require('playwright');
const fs = require('fs');
const [url, carpeta = 'capturas', cual = 'todo'] = process.argv.slice(2);
if (!url) { console.log('uso: node capturas-del-juego.js <url> <carpeta> [qué]'); process.exit(2); }
const quiere = x => cual === 'todo' || cual.split(',').includes(x);
fs.mkdirSync(carpeta, { recursive: true });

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
  const fase = (p, f, ms = 300000) => p.waitForFunction(x => window.__juego.st.fase === x, f, { timeout: ms });
  const elegir = async (p, cuales) => { for (const i of cuales) await p.evaluate(k => window.__juego.tocar(k), i); await p.waitForTimeout(350); };
  const apuntar = async (p, g) => { await p.evaluate(k => window.__juego.apuntar(k), g); await p.waitForTimeout(350); };
  // la combinación de la rival que vale más (o menos) de las que siguen en pie
  const grupo = (p, cual = 'menor') => p.evaluate(c => { const g = window.__juego.mesa().grupos.map((x, i) => ({ i, total: x.total, rota: x.rota })).filter(x => !x.rota).sort((a, z) => a.total - z.total); return (c === 'mayor' ? g[g.length - 1] : g[0]).i; }, cual);
  // una tira de fotos mientras pasa algo: cada «cada» ms, «n» fotos
  const tira = async (p, nombre, n, cada) => { for (let i = 0; i < n; i++) { await p.waitForTimeout(cada); await foto(p, `${nombre}-${String(i).padStart(2, '0')}`); } };
  // la foto de un momento: cuando aparece el letrero grande de esa clase (el combo, la calavera, el ladrón, el fuego, el escudo…)
  // (esas páginas se abren a cámara lenta, «vel=0.35», para que el letrero siga en pantalla cuando sale la foto)
  const LENTA = '&vel=0.35';
  const alSalir = async (p, clase, nombre, ms = 1300) => { try { await p.waitForSelector('.cartelon.' + clase, { timeout: 60000 }); await p.waitForTimeout(ms); await foto(p, nombre); } catch (e) { console.log('  (no salió el letrero «' + clase + '» para ' + nombre + ')'); } };
  // mis 12 dados del principio: los 8 primeros de «mano» son mi primera mano («#k» = mi dado número k)
  const MIS_8 = 'mano=%230,%231,%232,%233,%234,%236,%237,%239';        // picas, picas, picas, corazones, corazones, diamantes, diamantes, tréboles

  if (quiere('portada')) {
    const p = await abrir('');
    await p.waitForTimeout(2600); await foto(p, 'portada');
    await p.context().close();
  }
  if (quiere('ronda')) {
    // la primera ronda: la rival pone sus combinaciones; elijo 5 dados (un full) y a cuál ataco; el golpe la rompe, sobra
    // fuerza para la de al lado (combo) y sale un dado de regalo; después ella refuerza la que tenía marcada
    const p = await abrir(`jugar=1&${MIS_8}&caras=4.4.4.3.3.2.1.1&plan=refuerzo,refuerzo` + LENTA);
    await p.waitForSelector('.cartelon.imo', { timeout: 90000 }).catch(() => {}); await p.waitForTimeout(700); await foto(p, 'ronda1-imo');
    await fase(p, 'elige'); await p.waitForTimeout(1200); await foto(p, 'ronda1-mano');
    await elegir(p, [0, 1, 2, 3, 4]); await foto(p, 'ronda1-elegidos');
    // se ataca la combinación que va justo después de la que Imo tiene marcada: así la marcada es la última de la cadena y, si sigue en pie, se ve cómo la refuerza
    const objetivo = await p.evaluate(() => { const m = window.__juego.mesa(), n = m.grupos.length, de = m.plan && m.plan.que === 'refuerzo' ? m.plan.grupo : 0; for (let k = 1; k <= n; k++) if (!m.grupos[(de + k) % n].rota) return (de + k) % n; return de; });
    await apuntar(p, objetivo); await p.waitForTimeout(500); await foto(p, 'ronda1-apunta');
    await p.click('#lanzar'); await alSalir(p, 'oro', 'ronda1-combo');
    await alSalir(p, 'rosa', 'ronda1-golpe', 900);
    await tira(p, 'ronda1-sigue', 20, 1500);
    await fase(p, 'elige'); await p.waitForTimeout(900); await foto(p, 'ronda1-otra-jugada');
    await p.context().close();
  }
  if (quiere('combinar')) {
    // dos dados de 4 caras que muestran 1 se combinan en uno de 6 caras (que aparece mostrando su 6)
    const p = await abrir(`jugar=1&${MIS_8}&caras=1.1.4.3.3.2.4.2` + LENTA);
    await fase(p, 'elige'); await p.waitForTimeout(900);
    await elegir(p, [0, 1]); await p.waitForTimeout(300); await foto(p, 'combinar-elegidos');
    await p.click('#combinar'); await tira(p, 'combinar', 5, 700);
    await fase(p, 'elige'); await p.waitForTimeout(900); await foto(p, 'combinar-despues');
    await p.context().close();
  }
  if (quiere('negativos')) {
    // después de mi jugada la rival lanza dos dados negativos (con su Control son dos): un candado, que para mi escudo, y un «−3»
    const DADOS8 = 'dados=picas8,picas8,corazones8,corazones8,diamantes8,diamantes8,treboles8,treboles8,picas6,corazones6,diamantes6,treboles6';
    let p = await abrir(`ronda=6&imo=mando,control&plan=negativo,refuerzo&neg=c.3&compras=cara-escudo:0&${DADOS8}&mano=%230,%231,%232,%233,%234,%235,%236,%237&caras=s.8.7.6.5.4.3.2&lag=7` + LENTA);
    await fase(p, 'elige'); await p.waitForTimeout(900); await foto(p, 'negativos-plan');
    await elegir(p, [6, 7]); await apuntar(p, await grupo(p, 'menor')); await p.click('#lanzar');
    await p.waitForFunction(() => window.__juego.mesa().esperan.length > 0, null, { timeout: 120000 }); await tira(p, 'negativos-lanza', 4, 900);
    await p.waitForFunction(() => window.__juego.historia.some(x => x.que === 'negativo'), null, { timeout: 120000 }); await tira(p, 'negativos-escudo', 8, 800);
    await fase(p, 'elige'); await p.waitForTimeout(900); await foto(p, 'negativos-despues');
    await p.context().close();
    // el candado (ese dado no se puede lanzar), la flecha (mi dado más alto baja a su 1) y la equis (un dado vuelve al saco)
    p = await abrir(`ronda=6&imo=mando,control&plan=negativo,negativo,refuerzo&neg=c.b.f.4&${DADOS8}&mano=%230,%231,%232,%233,%234,%235,%236,%237&caras=8.8.7.6.5.4.3.2&lag=6` + LENTA);
    await fase(p, 'elige'); await p.waitForTimeout(600);
    await elegir(p, [6, 7]); await apuntar(p, await grupo(p, 'menor')); await p.click('#lanzar');
    await p.waitForFunction(() => window.__juego.historia.some(x => x.que === 'negativo'), null, { timeout: 120000 }); await tira(p, 'negativos-candado', 8, 800);
    await fase(p, 'elige'); await p.waitForTimeout(900); await foto(p, 'negativos-candado-puesto');
    const libres = await p.evaluate(() => window.__juego.candados().map((c, i) => (c ? -1 : i)).filter(i => i >= 0 && window.__juego.caras()[i] !== null));
    await elegir(p, libres.slice(-1)); await apuntar(p, await grupo(p, 'menor')); await p.click('#lanzar');
    await p.waitForFunction(() => window.__juego.historia.filter(x => x.que === 'negativo').length >= 1 && window.__juego.st.turno >= 3, null, { timeout: 150000 }).catch(() => {}); await tira(p, 'negativos-equis', 8, 800);
    await fase(p, 'elige'); await p.waitForTimeout(900); await foto(p, 'negativos-resta');
    await p.context().close();
  }
  if (quiere('objetos')) {
    // una ronda avanzada: mis objetos sobre el botón (Calculabot, rey, sol, Dado de la suerte y mochi) y los de la rival junto a su nombre
    const p = await abrir('ronda=7&monedas=6&compras=objeto-calculabot,objeto-rey,objeto-sol,objeto-trebol,objeto-mochi&dados=picas20,corazones20,diamantes20,treboles20,picas8,corazones8,diamantes8,treboles8,picas6,corazones6,diamantes6,treboles6&mano=%230,%231,%232,%233,%234,%235,%236,%237&caras=k.k.q.a.8.7.6.5&imo=mando,pase,omamori&lag=6' + LENTA);
    await fase(p, 'elige'); await p.waitForTimeout(900); await foto(p, 'objetos-mano');
    await p.click('#misObjetos [data-id="rey"]'); await p.waitForTimeout(400); await foto(p, 'objetos-tocado');
    await elegir(p, [0, 1, 2, 3, 4]); await apuntar(p, await grupo(p, 'mayor')); await foto(p, 'objetos-elegidos');
    await p.click('#lanzar'); await tira(p, 'objetos-cuenta', 10, 1400);
    // (con estos objetos la jugada a veces rompe todas las combinaciones y gana la ronda: entonces no hay otro turno, sino la tienda)
    await p.waitForFunction(() => window.__juego.st.fase === 'elige' || window.__juego.enTienda(), null, { timeout: 300000 }); await p.waitForTimeout(700); await foto(p, 'objetos-despues');
    await p.context().close();
  }
  if (quiere('ataques')) {
    // la calavera rompe su dado más alto, el ladrón le roba el más bajo y el fuego quema su combo; el escudo la frena después
    const p = await abrir('ronda=5&compras=cara-calavera:0,cara-escudo:1,dado-ladron,dado-fuego&dados=picas8,picas8,corazones8,corazones8,diamantes8,diamantes8,treboles8,treboles8,picas6,corazones6,diamantes6,treboles6&mano=%230,ladron,fuego,%231,%232,%233,%234,%235&caras=c.5.6.s.8.7.3.2&imo=mando&lag=7' + LENTA);
    await fase(p, 'elige'); await p.waitForTimeout(700);
    const conCombo = await p.evaluate(() => { const g = window.__juego.mesa().grupos.map((x, i) => ({ i, total: x.total, bono: x.bono, rota: x.rota })).filter(x => !x.rota).sort((a, z) => z.bono - a.bono || z.total - a.total); return g[0].i; });
    await elegir(p, [0, 1, 2, 3, 4]); await apuntar(p, conCombo); await foto(p, 'ataques-elegidos');
    await p.click('#lanzar');
    // (cada letrero se espera por su cuenta: si un poder no llega a salir, por ejemplo el fuego cuando ya no queda combo que quemar, los demás no se pierden)
    let turno = Promise.resolve();
    await Promise.all([['morado', 'ataques-calavera'], ['noche', 'ataques-ladron'], ['fuego', 'ataques-fuego'], ['celeste', 'ataques-escudo']].map(async ([clase, nombre]) => {
      try { await p.waitForSelector('.cartelon.' + clase, { timeout: 45000 }); await p.waitForTimeout(1000); await (turno = turno.then(() => foto(p, nombre))); } catch (e) { console.log('  (no salió el letrero «' + clase + '» para ' + nombre + ')'); }
    }));
    await fase(p, 'elige'); await p.waitForTimeout(700); await foto(p, 'ataques-despues');
    await p.context().close();
  }
  if (quiere('mochi')) {
    const p = await abrir(`ronda=4&compras=objeto-mochi,objeto-galletas&${MIS_8}&caras=1.4.4.3.3.2.4.2&imo=mando&lag=2`);
    await fase(p, 'elige'); await p.waitForTimeout(800); await foto(p, 'mochi-antes');
    await p.click('#misObjetos [data-id="mochi"]'); await p.evaluate(() => window.__juego.tocar(0));
    const mejores = await p.evaluate(() => window.__juego.mesa().grupos.flatMap((g, i) => (g.rota ? [] : g.dados.map((d, k) => ({ g: i, k, vale: d.vale, no: d.fuera || d.protegido })))).filter(d => typeof d.vale === 'number' && !d.no).sort((a, b) => b.vale - a.vale).slice(0, 2));
    for (const x of mejores) await p.evaluate(([g, k]) => window.__juego.tocarRival(g, k), [x.g, x.k]);
    await p.waitForTimeout(500); await foto(p, 'mochi-eligiendo');
    await p.click('#lanzar'); await tira(p, 'mochi', 5, 500);
    await fase(p, 'elige'); await p.waitForTimeout(600); await foto(p, 'mochi-despues');
    await p.context().close();
  }
  if (quiere('tienda')) {
    // gano la ronda 1 (la rival pone poco) y se abre la tienda
    let p = await abrir(`jugar=1&pone=24-30&${MIS_8}&caras=4.4.4.3.3.2.1.1`);
    for (let i = 0; i < 5; i++) {
      await p.waitForFunction(() => window.__juego.st.fase === 'elige' || window.__juego.st.fase === 'fin' || window.__juego.enTienda(), null, { timeout: 90000 });
      if (await p.evaluate(() => window.__juego.st.fase !== 'elige')) break;
      await p.waitForTimeout(400);
      const mano = await p.evaluate(() => window.__juego.caras().map((c, k) => ({ c, k })).filter(x => typeof x.c === 'number').sort((a, z) => z.c - a.c).slice(0, 5).map(x => x.k));
      await elegir(p, mano); await apuntar(p, await grupo(p, 'menor')); await p.click('#lanzar');
      await p.waitForFunction(() => window.__juego.st.fase !== 'elige', null, { timeout: 30000 });
    }
    await fase(p, 'fin'); await tira(p, 'ronda-ganada', 4, 500);
    await p.waitForFunction(() => window.__juego.enTienda(), null, { timeout: 30000 }); await p.waitForTimeout(700); await foto(p, 'tienda-primera');
    await p.context().close();
    // una tienda avanzada: con objetos (uno elegido para vender), una cara elegida y sus dados marcados
    p = await abrir('tienda=1&ronda=6&monedas=13&compras=objeto-calculabot,objeto-sol,objeto-jarra,normal-picas6,normal-corazones8,cara-estrella:0,cara-escudo:12,cara-comodin:13,dado-doble,dado-picante&oferta=normal-diamantes8,objeto-mochi,cara-calavera,dado-ladron');
    await p.waitForTimeout(900); await foto(p, 'tienda-avanzada');
    await p.click('#tiendaObjetos [data-id="calculabot"]'); await p.waitForTimeout(350); await foto(p, 'tienda-vender');
    await p.click('#ofertas .carta[data-i="2"]'); await p.waitForTimeout(350); await foto(p, 'tienda-elige-dado');
    await p.context().close();
  }
  if (quiere('finales')) {
    // perder: jugadas flojas (un dado cada vez) contra la rival de la ronda 3
    let p = await abrir(`ronda=3&${MIS_8}&caras=1.1.2.2.1.1.2.2&imo=mando&plan=refuerzo,refuerzo,refuerzo,refuerzo,refuerzo`);
    for (let i = 0; i < 7; i++) {
      await p.waitForFunction(() => window.__juego.st.fase === 'elige' || !document.getElementById('fin').hidden, null, { timeout: 90000 });
      if (await p.evaluate(() => !document.getElementById('fin').hidden)) break;
      await p.waitForTimeout(300);
      const k = await p.evaluate(() => { const j = window.__juego, c = j.candados(); return j.caras().findIndex((x, i) => x !== null && !c[i]); });
      await elegir(p, [k]); await apuntar(p, await grupo(p, 'mayor')); await p.click('#lanzar');
      await p.waitForFunction(() => window.__juego.st.fase !== 'elige', null, { timeout: 30000 });
    }
    await p.waitForFunction(() => !document.getElementById('fin').hidden, null, { timeout: 90000 }); await p.waitForTimeout(700); await foto(p, 'perdiste');
    await p.context().close();
    // ganar la partida: la última ronda, con la rival poniendo poco
    p = await abrir('ronda=10&pone=60-70&imo=&dados=picas20,corazones20,diamantes20,treboles20,picas20,corazones20,diamantes20,treboles20,picas8,corazones8,diamantes8,treboles8&compras=objeto-calculabot,objeto-despertador,cara-estrella:8&mano=%230,%231,%232,%233,%238,%234,%235,%236&caras=a.a.k.k.e.q.j.10');
    for (let i = 0; i < 6; i++) {
      await p.waitForFunction(() => window.__juego.st.fase === 'elige' || !document.getElementById('fin').hidden, null, { timeout: 90000 });
      if (await p.evaluate(() => !document.getElementById('fin').hidden)) break;
      await p.waitForTimeout(300);
      const mano = await p.evaluate(() => { const j = window.__juego, c = j.candados(), v = x => (typeof x === 'number' ? x : x === 'A' ? 11 : ['J', 'Q', 'K'].includes(x) ? 10 : x === 'estrella' ? 99 : -1); return j.caras().map((x, k) => ({ x, k })).filter(d => d.x !== null && !c[d.k] && v(d.x) > 0).sort((a, z) => v(z.x) - v(a.x)).slice(0, 5).map(d => d.k); });
      await elegir(p, mano); await apuntar(p, await grupo(p, 'menor')); await p.click('#lanzar');
      await p.waitForFunction(() => window.__juego.st.fase !== 'elige', null, { timeout: 30000 });
    }
    await p.waitForFunction(() => !document.getElementById('fin').hidden, null, { timeout: 90000 }); await p.waitForTimeout(800); await foto(p, 'ganaste');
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
    await p.click('#otraHoja'); await p.waitForTimeout(400); await foto(p, 'reglas-4');
    await p.context().close();
  }
  if (quiere('estrecha')) {
    let p = await abrir('', 667, 375);
    await p.waitForTimeout(3000); await foto(p, 'estrecha-portada');
    await p.context().close();
    const MUCHO = 'dados=picas20,corazones20,diamantes20,treboles20,picas8,corazones8,diamantes8,treboles8,picas6,corazones6,diamantes6,treboles6';
    p = await abrir(`ronda=9&monedas=5&compras=objeto-calculabot,objeto-rey,objeto-sol,objeto-despertador,objeto-mochi,cara-estrella:0,dado-doble&${MUCHO}&imo=mando,control,pase,segunda`, 667, 375);
    await fase(p, 'elige'); await p.waitForTimeout(900); await foto(p, 'estrecha-juego');
    const mano = await p.evaluate(() => window.__juego.caras().map((c, k) => ({ c, k })).filter(x => x.c !== null).slice(0, 5).map(x => x.k));
    await elegir(p, mano); await apuntar(p, await grupo(p, 'menor')); await foto(p, 'estrecha-apunta');
    await p.context().close();
    p = await abrir(`tienda=1&ronda=9&monedas=13&compras=objeto-calculabot,objeto-sol,objeto-jarra,objeto-rey,cara-estrella:0,cara-escudo:3,cara-comodin:6,dado-doble,dado-picante,dado-ladron,normal-picas8,normal-corazones8&${MUCHO}`, 667, 375);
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
