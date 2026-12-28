// Guion para mirar.js: saca las capturas que se le enseñan a Edgar (el menú y dos momentos de cada prueba).
//   ESCALA=2 node juegos-clientes/herramientas/mirar.js <carpeta> juegos-clientes/herramientas/capturas-entrega.js 844 390 2
const RECETAS_MARCHA = { tonkotsu: ['caldo', 'fideos', 'chashu', 'huevo-marinado'], miso: ['caldo', 'fideos', 'maiz', 'cebollin'], shoyu: ['caldo', 'fideos', 'nori', 'naruto'], gyozas: ['masa-gyoza', 'cerdo', 'cebollin'] };

module.exports = async (page, foto) => {
  const ojo = f => page.evaluate(f), pausa = ms => page.waitForTimeout(ms);
  const entrar = async (id, opcion = 'jugar') => { await page.click(`[data-juego="${id}"]`); await page.waitForSelector('.cartel'); await pausa(300); if (id === 'pica') await foto('01-explicacion'); await page.click(`.cartel [data-valor="${opcion}"]`); };
  const salir = async () => { await page.click('#bSalir'); await page.click('#bSalir'); await pausa(250); };
  await pausa(700);
  await foto('00-menu');

  // 1 · ¿Pica o no pica?: Imo ofrece (segunda gyoza) y el momento en que se quema con una que picaba
  await entrar('pica');
  let quemada = false, ofrece = false;
  for (let v = 0; v < 4000 && !(quemada && ofrece); v++) {
    const e = await ojo(() => { const s = window.__pica.st; return { fase: s.fase, i: s.i, pica: s.plato[s.i], dice: s.d && s.d.dice }; });
    if (e.fase === 'fin') break;
    if (e.fase === 'elige') {
      if (!ofrece && e.i >= 1 && !e.dice) { await pausa(300); await foto('10-pica-ofrece'); ofrece = true; }
      await page.click(e.pica ? '#picaPasar' : '#picaComer');
      if (e.pica && !quemada && ofrece) { await pausa(380); await foto('11-pica-se-quema'); quemada = true; }
    }
    await pausa(60);
  }
  await salir();

  // 2 · El tazón perfecto: una carta por decidir con el tazón a medias, y una receta lograda
  await entrar('tazon');
  let medias = false, receta = false;
  for (let v = 0; v < 6000 && !(medias && receta); v++) {
    const e = await ojo(() => { const s = window.__tazon.st; return { fase: s.fase, tomadas: s.tomadas.length, sirve: !!document.querySelector('.rec.toca'), vale: +(document.querySelector('.carta.llega .vale') || {}).textContent || 0, hecha: !!document.querySelector('.rec.hecha') }; });
    if (e.fase === 'fin') break;
    if (e.hecha && !receta && medias) { await pausa(350); await foto('21-tazon-receta'); receta = true; }
    if (e.fase === 'elige') {
      if (!medias && e.tomadas >= 2 && e.sirve) { await pausa(400); await foto('20-tazon-decide'); medias = true; }
      await page.click(e.sirve || e.vale >= 6 ? '#tazonTomar' : '#tazonPasar');
    } else if (e.fase === 'resultado') await page.click('#tazonSigue');
    await pausa(70);
  }
  await salir();

  // 3 · ¡Marcha!: tres pedidos colgados y uno a medio armar
  await entrar('marcha');
  await page.waitForFunction(() => window.__marcha && window.__marcha.st.pedidos.length === 3, null, { timeout: 60000 });
  for (let k = 0; k < 2; k++) {
    const sigue = await ojo(() => { const s = window.__marcha.st, p = s.pedidos.find(p => p.id === s.activo); return p ? [p.plato, p.paso] : null; });
    if (sigue) await page.dispatchEvent(`[data-ing="${RECETAS_MARCHA[sigue[0]][sigue[1]]}"]`, 'pointerdown');
    await pausa(160);
  }
  await pausa(450);
  await foto('30-marcha');
  await salir();

  // 4 · Palillos (de dos): la ronda de «solo la dorada» con la dorada en el plato, y una trampa de wasabi
  await entrar('palillos', 'dos');
  let dorada = false, wasabi = false;
  for (let v = 0; v < 20000 && !(dorada && wasabi); v++) {
    const e = await ojo(() => { const s = window.__palillos.st; return { fase: s.fase, regla: s.regla }; });
    if (e.fase === 'fin') { await page.click('.cartel [data-valor="otra"]'); await pausa(300); continue; }
    if (!dorada && e.fase === 'ya' && e.regla === 'dorada') { await pausa(240); await foto('40-palillos-dorada'); dorada = true; }
    if (!wasabi && e.fase === 'trampa' && e.regla === 'wasabi') { await pausa(240); await foto('41-palillos-trampa'); wasabi = true; }
    await pausa(30);
  }
  await salir();

  // 5 · La mesa 7: memorizar cinco platos y el cambio de sitio
  await entrar('mesa7');
  let mira = false, cambia = false;
  for (let v = 0; v < 20000 && !(mira && cambia); v++) {
    const e = await ojo(() => { const s = window.__mesa7.st; return { fase: s.fase, ronda: s.ronda, puestos: s.puestos.map(p => ({ k: p.k, plato: p.plato, servido: p.servido })) }; });
    if (e.fase === 'fin') break;
    if (!mira && e.fase === 'mira' && e.ronda === 3) { await pausa(350); await foto('50-mesa7-memoriza'); mira = true; }
    if (!cambia && e.fase === 'cambia' && e.ronda >= 3) { await pausa(420); await foto('51-mesa7-cambian'); cambia = true; }
    if (e.fase === 'sirve') { const falta = e.puestos.find(p => !p.servido); await page.click(`[data-plato="${falta.plato}"]`); await page.click(`[data-puesto="${falta.k}"]`); }
    await pausa(50);
  }
  await salir();
};
