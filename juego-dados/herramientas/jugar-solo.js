// Un robot juega partidas enteras de «Choque a la vez» con la cinta de premios y los dados de póker, tocando dados y botones
// al azar, y revisa cada jugada con su propia calculadora:
//   · antes de la partida: que se ofrezcan 5 dados especiales distintos, que no se puedan elegir más de 3 ni jugar con menos,
//     y que el saco quede con los 9 dados de la baraja y justo los 3 elegidos;
//   · la baraja: que cada dado de cartas saque una carta que tiene, con el palo que le toca;
//   · la cinta: que el premio del choque sea el primero que se veía, que al terminar el choque los otros dos bajen un puesto y
//     entre uno nuevo, y que el premio se juegue aunque haya empate (pasa de largo);
//   · la rival: que empiece con su escudo y sus descartes, que solo descarte dados flojos (2 o más) y que le salgan caras que
//     esos dados tienen; y que de sus dados empujados se vea el tipo correcto;
//   · que la rival lance justo los dados que empujó ANTES de que yo eligiera, con lo que ya mostraban (no cambia de idea);
//   · que cada dado se lance con lo mismo que mostraba en la mano y caiga en eso; que al choque vayan de 1 a 3 dados;
//   · que descartar gaste 1 descarte (y no haya más de 4), cambie solo los dados elegidos y deje la marca en su sitio;
//   · que la marca «−1» de la rival reste 1 justo a ese dado; que el trébol relance justo los dados con 4 o menos;
//   · que la suma, la jugada (par, color, escalera, trío o escalera de color) y la estrella den el total correcto; que un
//     rey valga 13 con su palo y que el comodín copie mi dado más alto, con su número y su palo (solo, vale 13);
//   · los dados especiales: que el espejo valga lo mismo que el dado más alto del rival y el rayo 20; y que, si gana quien los
//     lanzó, el fuego queme el escudo (y el golpe pegue), el dulce cure 1 y el ladrón se lleve un dado de la otra mano;
//   · que el golpe sea el del premio (1, o 2 con el golpe doble) más 1 con calavera; que el escudo lo pare; y que con el
//     premio ladrón quien gana robe un dado (uno solo, aunque además lleve el dado ladrón);
//   · que después de cada choque cada uno robe 2 dados (sin pasar de 5 en la mano), que no se pierda ni aparezca ningún dado
//     cuando el saco se vacía y vuelven los usados, y que la partida solo termine cuando alguien se queda sin vida.
// uso: node jugar-solo.js <url de la versión web> [partidas=5] [pausa=0]
//      Añade ?vel=4 a la dirección para ir más rápido. «pausa» son los milisegundos que el robot «piensa» antes de cada
//      jugada: con ?vel=1 y pausa=3000 la partida dura más o menos lo que le duraría a una persona.
const { chromium } = require('playwright');

// --- la calculadora del robot: las mismas reglas, escritas aparte, para compararlas con lo que dice el juego ---
// La baraja, escrita aparte carta por carta: qué lleva cada dado (número y palo: p picas, c corazones, d diamantes, t tréboles).
// Hay dos repartos para probar; el robot le pregunta al juego cuál está puesto y usa su propia copia de ese.
const BARAJAS = {
  A: {                                            // palos mezclados: cada dado trae cartas de los cuatro palos
    impar1: '1p 3c 5d 7t 9p 11c', impar2: '1c 3d 5t 7p 9c 11d', impar3: '1d 3t 5p 7c 9d 11t', impar4: '1t 3p 5c 7d 9t 11p',
    par1: '2p 4c 6d 8t 10p 12c', par2: '2c 4d 6t 8p 10c 12d', par3: '2d 4t 6p 8c 10d 12t', par4: '2t 4p 6c 8d 10t 12p',
  },
  B: {                                            // un dado por palo: dos dados de cada palo, impares y pares
    picasImpar: '1p 3p 5p 7p 9p 11p', picasPar: '2p 4p 6p 8p 10p 12p', corazonesImpar: '1c 3c 5c 7c 9c 11c', corazonesPar: '2c 4c 6c 8c 10c 12c',
    diamantesImpar: '1d 3d 5d 7d 9d 11d', diamantesPar: '2d 4d 6d 8d 10d 12d', trebolesImpar: '1t 3t 5t 7t 9t 11t', trebolesPar: '2t 4t 6t 8t 10t 12t',
  },
};
const PALO = { p: 'picas', c: 'corazones', d: 'diamantes', t: 'treboles' }, REYES = { reyPicas: 'picas', reyCorazones: 'corazones', reyDiamantes: 'diamantes', reyTreboles: 'treboles' }, REY = 13;
const pares = [2, 4, 6, 8, 10, 12];
const CARAS = { calavera: [2, 4, 6, 'calavera'], moneda: ['estrella', 'nada'], trebol: [6, 8, 10, 12, 'trebol'], escudo: ['escudo', 'nada'],
  espejo: ['espejo'], ladron: pares, dulce: pares, fuego: pares, critico: [...pares, 'rayo'], picante: [6, 8, 10, 12], doble: [4, 8, 12, 16],
  reyes: [...Object.keys(REYES), 'comodin'] };
const PALO_DE = {};                               // PALO_DE[dado][número] = su palo
let BASE = [];                                    // los 9 dados de la baraja que está puesta
function ponerBaraja(reparto) {
  const CARTAS = BARAJAS[reparto];
  if (!CARTAS) throw new Error(`el juego dice que el reparto es «${reparto}» y el robot no lo conoce`);
  for (const [dado, texto] of Object.entries(CARTAS)) {
    PALO_DE[dado] = {}; CARAS[dado] = [];
    for (const carta of texto.split(' ')) { const n = parseInt(carta, 10); CARAS[dado].push(n); PALO_DE[dado][n] = PALO[carta.slice(-1)]; }
  }
  BASE = [...Object.keys(CARTAS), 'reyes'];
}
for (const CARTAS of Object.values(BARAJAS)) {   // cada baraja del robot está completa: las 48 cartas del 1 al 12, cada una en un solo dado (los reyes y los comodines van en su dado)
  const todas = Object.values(CARTAS).join(' ').split(' ');
  if (todas.length !== 48 || new Set(todas).size !== 48) throw new Error('una baraja del robot no tiene 48 cartas distintas');
}
const MAX_TIRO = 3, ROBA = 2, RAYO = 20, SE_RELANZA = 4, PODER = { ladron: 'ladron', dulce: 'dulce', fuego: 'fuego' };
const PREMIOS = { golpe: 1, doble: 2, ladron: 1 }, VE_CINTA = 3;                    // cuánta vida quita ganar cada premio
const CON_PODER = ['calavera', 'moneda', 'trebol', 'escudo', 'espejo', 'ladron', 'dulce', 'fuego', 'critico', 'picante', 'doble'];
const IMO = { escudos: 1, descartes: 2, dados: 16 };                                // con lo que empieza la rival en esta prueba
const JUGADAS = { 'Escalera de color': 20, 'Trío': 10, 'Escalera': 8, 'Color': 6, 'Par': 2 };
const flojo = c => c === 'nada' || (typeof c === 'number' && c <= SE_RELANZA);
// El número más alto que se ve en unos dados lanzados (lo que copia un espejo): el rayo 20, un rey 13 y, si solo hay comodines, 13.
function masAlto(caras) {
  const ns = caras.map(c => (c === 'rayo' ? RAYO : REYES[c] ? REY : c)).filter(c => typeof c === 'number');
  return ns.length ? Math.max(...ns) : caras.includes('comodin') ? REY : 0;
}
// Lo que vale y de qué palo es cada dado lanzado. menos: lo que resta la marca «−1»; copia: lo que copian los espejos.
function valer(tipos, caras, menos, copia) {
  const vale = caras.map((c, i) => (typeof c === 'number' ? Math.max(0, c - menos[i]) : REYES[c] ? REY : c === 'rayo' ? RAYO : c === 'espejo' ? (copia > 0 ? copia : 'nada') : c));
  const palo = caras.map((c, i) => (typeof c === 'number' ? (PALO_DE[tipos[i]] ? PALO_DE[tipos[i]][c] : null) : REYES[c] || null));
  let alto = -1;                                  // el comodín copia mi dado más alto (el primero, si hay dos iguales), con su palo; solo, vale 13
  vale.forEach((v, i) => { if (typeof v === 'number' && (alto < 0 || v > vale[alto])) alto = i; });
  const v0 = alto >= 0 ? vale[alto] : REY, p0 = alto >= 0 ? palo[alto] : null;
  caras.forEach((c, i) => { if (c === 'comodin') { vale[i] = v0; palo[i] = p0; } });
  return { vale, palo };
}
function calcular(vale, palo) {
  const cartas = vale.map((n, i) => ({ n, p: palo[i] })).filter(x => typeof x.n === 'number');
  const nums = cartas.map(x => x.n).sort((a, b) => a - b), suma = nums.reduce((a, b) => a + b, 0);
  const veces = {}; for (const n of nums) veces[n] = (veces[n] || 0) + 1;
  const g = Object.values(veces).sort((a, b) => b - a), tres = cartas.length === 3;
  const seguidos = tres && nums[1] === nums[0] + 1 && nums[2] === nums[1] + 1, color = tres && !!cartas[0].p && cartas.every(x => x.p === cartas[0].p);
  const nombre = seguidos && color ? 'Escalera de color' : g[0] === 3 ? 'Trío' : seguidos ? 'Escalera' : color ? 'Color' : g[0] === 2 ? 'Par' : '', bono = nombre ? JUGADAS[nombre] : 0;
  return { total: (suma + bono) * (vale.includes('estrella') ? 2 : 1), bono, nombre, calavera: vale.includes('calavera'), escudos: vale.filter(c => c === 'escudo').length };
}

(async () => {
  const [url, partidas = '5', pausa = '0'] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 844, height: 390 } })).newPage();
  const fallos = [];
  const falla = (que, dato) => { fallos.push(que); console.log('FALLO:', que, dato === undefined ? '' : JSON.stringify(dato)); };
  page.on('pageerror', e => falla('error en la página: ' + e.message));
  await page.goto(url);
  await page.waitForFunction(() => window.__juego && (window.__juego.st.fase === 'elige' || window.__juego.eligiendo()), null, { timeout: 60000 });
  const reparto = await page.evaluate(() => window.__juego.reparto);
  ponerBaraja(reparto);
  console.log(`baraja ${reparto}`);
  // La pantalla de elegir dados: se ofrecen 5 dados especiales distintos; el robot comprueba los botones y elige 3 al azar.
  let elegidos = null;
  async function elegirDados() {
    if (!await page.evaluate(() => window.__juego.eligiendo())) { elegidos = await page.evaluate(() => window.__juego.elegidos()); return; }      // con ?dados=… no hay pantalla
    const oferta = await page.evaluate(() => window.__juego.oferta());
    if (oferta.length !== 5 || new Set(oferta).size !== 5 || oferta.some(t => !CON_PODER.includes(t))) falla('la oferta de dados no son 5 dados especiales distintos', oferta);
    const botonListo = () => page.evaluate(() => !document.getElementById('jugar').disabled);
    const orden = [...oferta].sort(() => Math.random() - 0.5);
    if (await botonListo()) falla('se podía jugar sin elegir ningún dado');
    await page.click(`.carta[data-id="${orden[0]}"]`); await page.click(`.carta[data-id="${orden[1]}"]`);
    if (await botonListo()) falla('se podía jugar con solo 2 dados elegidos');
    await page.click(`.carta[data-id="${orden[2]}"]`);
    if (!await botonListo()) falla('con 3 dados elegidos no se podía jugar');
    await page.click(`.carta[data-id="${orden[3]}"]`);                // un cuarto no entra
    const marcadas = await page.evaluate(() => [...document.querySelectorAll('.carta[aria-pressed="true"]')].map(c => c.dataset.id));
    if (marcadas.length !== 3 || marcadas.includes(orden[3])) falla('se pudo marcar un cuarto dado', marcadas);
    if (Math.random() < 0.5) {                                        // a veces cambia de idea: suelta uno y toma otro
      await page.click(`.carta[data-id="${orden[2]}"]`);
      if (await botonListo()) falla('tras soltar un dado se podía jugar con 2');
      await page.click(`.carta[data-id="${orden[4]}"]`); orden[2] = orden[4];
    }
    elegidos = orden.slice(0, 3);
    await page.click('#jugar');
    await page.waitForFunction(() => window.__juego.st.fase === 'elige' && window.__juego.st.turno === 1, null, { timeout: 60000 });
    resumen.elecciones.push(elegidos.join('+'));
  }

  const estado = () => page.evaluate(() => {
    const j = window.__juego, s = j.st;
    return { fase: s.fase, turno: s.turno, historia: JSON.parse(JSON.stringify(j.historia)), mano: j.mano(), caras: j.caras(), ids: j.ids(), marcado: j.marcado(),
      descartes: j.J.yo.descartes, secreto: j.secretoRival(), loQueVeo: j.manoRival(), elegidosRival: [...s.elegidosRival],
      puedeDescartar: !document.getElementById('descartar').disabled, puedeLanzar: !document.getElementById('lanzar').disabled,
      saco: { yo: j.J.yo.saco.length, rival: j.J.rival.saco.length }, usados: j.usados(), vida: { yo: j.J.yo.vida, rival: j.J.rival.vida }, escudos: { yo: j.J.yo.escudos, rival: j.J.rival.escudos },
      // cuántos dados tiene cada dueño en total, y dónde están (un dado robado sigue siendo de su dueño)
      total: { yo: j.J.yo.todos.length, rival: j.J.rival.todos.length },
      enManos: Object.fromEntries(['yo', 'rival'].map(lado => [lado, [...j.J.yo.mano, ...j.J.rival.mano].filter(d => d && (d.dueno || d.lado) === lado).length])),
      prestados: j.prestados(), idsRivalALaVista: j.J.rival.mano.filter(d => d && !d.oculto).map(d => d.id),
      cinta: j.cinta(), empujados: j.empujados(), misDados: j.J.yo.todos.map(d => d.tipo), descartesRival: j.J.rival.descartes, elegidos: j.elegidos(),
      duro: s.duro, fin: document.getElementById('finTitulo').textContent + ' · ' + document.getElementById('finTexto').textContent };
  });
  const firmaDe = e => [e.fase, e.turno, e.historia.length].join('|');
  const cuantos = a => a.filter(Boolean).length;

  let jugadas = 0, firma = '', vistos = 0;
  let vida = { yo: 5, rival: 5 }, escudos = { yo: 0, rival: IMO.escudos }, antes = null, descartesRival = IMO.descartes, descarteRival = null, cintaEsperada = null;
  // lo que el robot recuerda: qué mostraba cada dado en la mano, de qué tipo es, cuál lleva la marca «−1», qué empujó la rival y cuántos descartes quedan
  let vistas = new Map(), tipoDe = new Map(), marcas = {}, empujados = {}, descartes = 4, pendiente = null, choqueConDescarte = 0, estuvoEnMiMano = new Set();
  const resumen = { choques: 0, empates: 0, descartes: 0, dadosDescartados: 0, descartesRival: 0, conMenos1: 0, relanzados: 0, bloqueos: 0, premios: { golpe: 0, doble: 0, ladron: 0 }, golpes: { 1: 0, 2: 0, 3: 0 }, jugadas: {}, dadosPorChoque: { yo: 0, rival: 0 },
    robosPorPremio: 0, elecciones: [],
    espejos: 0, rayos: 0, comodines: 0, reyes: 0, quemados: 0, curas: 0, robos: { yo: 0, rival: 0 },
    vueltasDelSaco: 0, duraciones: [], choquesPorPartida: [], gano: 0, perdi: 0 };

  function mirar(e) {                            // al empezar a elegir: apunta lo que hay y revisa que todo esté en su sitio
    e.ids.forEach((id, i) => { if (id !== null) { vistas.set(id, e.caras[i]); tipoDe.set(id, e.mano[i]); } });
    e.secreto.forEach(d => { if (d) { vistas.set(d.id, d.cara); tipoDe.set(d.id, d.tipo); } });
    // De la mano de la rival solo se ven los dados que ya pasaron por mi mano (yo ya sé cuáles son): los que me robó y los
    // suyos que yo le había robado y ella recuperó. Los demás van tapados.
    e.ids.forEach(id => { if (id !== null) estuvoEnMiMano.add(id); });
    const meRobo = e.prestados.filter(p => p.dueno === 'yo' && p.loTiene === 'rival').map(p => p.id);
    if (e.idsRivalALaVista.some(id => !estuvoEnMiMano.has(id))) falla('en la mano de la rival se ve un dado que debía ir tapado', { aLaVista: e.idsRivalALaVista });
    if (meRobo.some(id => !e.idsRivalALaVista.includes(id))) falla('va tapado un dado que la rival me robó', { aLaVista: e.idsRivalALaVista, meRobo });
    for (const [lado, mano] of [['yo', cuantos(e.mano)], ['rival', cuantos(e.secreto)]]) {
      if (mano > 5 || mano < 1) falla(`la mano de «${lado}» tiene ${mano} dados`, e);
      if (e.enManos[lado] + e.saco[lado] + e.usados[lado] !== e.total[lado]) falla(`a «${lado}» le faltan o le sobran dados: ${e.enManos[lado]} en las manos + ${e.saco[lado]} en el saco + ${e.usados[lado]} usados, de ${e.total[lado]}`, e);
    }
    if (e.turno === 1) {                         // al empezar la partida: mi saco son los 9 de la baraja y mis 3 elegidos; la rival, con su escudo y sus descartes
      const debe = [...BASE, ...(elegidos || [])].sort().join(','), hay = [...e.misDados].sort().join(',');
      if (elegidos && debe !== hay) falla('mi saco no son los 9 dados de la baraja y mis 3 elegidos', { debe, hay });
      if (JSON.stringify([...e.elegidos].sort()) !== JSON.stringify([...(elegidos || [])].sort())) falla('el juego apuntó otros dados elegidos', { juego: e.elegidos, robot: elegidos });
      if (e.total.rival !== IMO.dados) falla(`la rival debía tener ${IMO.dados} dados`, e.total);
    }
    // la cinta: tres premios a la vista; el primero es el de este choque, y es la misma que quedó al terminar el choque anterior
    if (e.cinta.length !== VE_CINTA || e.cinta.some(p => !(p in PREMIOS))) falla('la cinta no tiene tres premios conocidos', e.cinta);
    if (cintaEsperada && JSON.stringify(cintaEsperada) !== JSON.stringify(e.cinta)) falla('la cinta cambió sin que hubiera un choque', { esperada: cintaEsperada, hay: e.cinta });
    cintaEsperada = e.cinta;
    // el descarte de la rival, si lo hubo al empezar este choque: sus dados muestran ahora lo que dijo el servidor, y son caras que esos dados tienen
    if (descarteRival) {
      descarteRival.ids.forEach((id, k) => {
        const d = e.secreto.find(x => x && x.id === id);
        if (!d) falla('la rival descartó un dado que ya no está en su mano', descarteRival);
        else { if (d.cara !== descarteRival.despues[k]) falla('tras descartar, un dado de la rival no muestra lo que debe', { id, muestra: d.cara, debe: descarteRival.despues[k] }); if (!CARAS[d.tipo].includes(d.cara)) falla(`al descartar, un ${d.tipo} de la rival sacó una cara que no tiene`, d); }
      });
      descarteRival = null;
    }
    if (e.descartesRival !== descartesRival) falla(`los descartes de la rival no cuadran: el juego dice ${e.descartesRival} y el robot ${descartesRival}`);
    // la rival ya eligió: de 1 a 3 dados de su mano, y los deja empujados
    const suyos = e.secreto.filter(Boolean).map(d => d.id);
    if (!e.elegidosRival.length || e.elegidosRival.length > MAX_TIRO || e.elegidosRival.some(id => !suyos.includes(id))) falla('la rival eligió una cantidad rara de dados o dados que no tiene', e);
    if (empujados[e.turno] && JSON.stringify(empujados[e.turno]) !== JSON.stringify(e.elegidosRival)) falla('la rival cambió sus dados elegidos en el mismo choque', e);
    empujados[e.turno] = e.elegidosRival;
    // de los dados que empujó se ve cuáles son (su tipo), no lo que marcan
    const tiposEmpujados = e.elegidosRival.map(id => e.secreto.find(d => d && d.id === id).tipo).sort();
    if (JSON.stringify([...e.empujados].sort()) !== JSON.stringify(tiposEmpujados)) falla('lo que se ve de los dados empujados no son sus tipos', { seVe: e.empujados, son: tiposEmpujados });
    // la marca «−1» se pone al empezar el choque y no cambia de dado en todo ese choque
    if (e.marcado >= 0) {
      const id = e.ids[e.marcado];
      if (marcas[e.turno] !== undefined && marcas[e.turno] !== id) falla('la marca «−1» cambió de dado en el mismo choque', e);
      marcas[e.turno] = id;
    }
    if (choqueConDescarte !== e.turno) {
      const numeros = e.caras.filter(c => typeof c === 'number').length;
      if (e.marcado >= 0 && numeros && typeof e.caras[e.marcado] !== 'number') falla('la marca «−1» cayó en un dado sin número habiendo dados con número', e);
      if (e.marcado < 0) falla('en este choque no se marcó ningún dado', e);
    }
  }

  function revisarLado(x, lado) {
    const t = x[lado], marcadoId = marcas[x.turno] === undefined ? null : marcas[x.turno];
    if (t.tipos.length < 1 || t.tipos.length > MAX_TIRO) falla(`«${lado}» lanzó ${t.tipos.length} dados`, t.tipos);
    const mano = lado === 'yo' ? antes.ids : antes.secreto.map(d => d && d.id);
    t.tipos.forEach((tipo, i) => {
      if (!CARAS[tipo].includes(t.primeras[i]) || !CARAS[tipo].includes(t.finales[i])) falla(`un ${tipo} sacó una cara que no tiene`, t);
      if (t.cayo[i] !== t.finales[i]) falla('un dado no cayó en lo decidido', t);
      if (!mano.includes(t.ids[i])) falla(`«${lado}» lanzó un dado que no estaba en su mano`, t);
      if (tipoDe.get(t.ids[i]) !== tipo) falla('un dado cambió de tipo', t);
      if (vistas.get(t.ids[i]) !== t.primeras[i]) falla(`un dado se lanzó con ${t.primeras[i]} pero en la mano mostraba ${vistas.get(t.ids[i])}`, t);
      const debeMenos = lado === 'yo' && t.ids[i] === marcadoId ? 1 : 0;        // la marca «−1»: solo en mis dados, y solo en el marcado
      if (t.menos[i] !== debeMenos) falla(`la marca «−1» no cuadra: el juego dice ${t.menos[i]} y el robot ${debeMenos}`, t);
      if (debeMenos && typeof t.finales[i] === 'number') resumen.conMenos1++;
    });
    if (new Set(t.ids).size !== t.ids.length) falla('lanzó el mismo dado dos veces', t);
    // el espejo vale lo mismo que el dado más alto del otro (si no lanzó números, nada); el rayo vale 20 y un rey 13; la marca
    // solo resta a los números; el comodín copia mi dado más alto, con su palo
    const copia = masAlto(x[lado === 'yo' ? 'rival' : 'yo'].finales);
    if (t.copia !== copia) falla(`el espejo debía copiar ${copia} y el juego dice ${t.copia}`, t);
    const { vale: valen, palo: palos } = valer(t.tipos, t.finales, t.menos, copia);
    if (JSON.stringify(valen) !== JSON.stringify(t.valores)) falla('lo que vale cada dado no cuadra', { juego: t.valores, robot: valen });
    if (JSON.stringify(palos) !== JSON.stringify(t.palos)) falla('el palo de cada dado no cuadra', { juego: t.palos, robot: palos, tipos: t.tipos, caras: t.finales });
    resumen.espejos += t.finales.filter(c => c === 'espejo').length; resumen.rayos += t.finales.filter(c => c === 'rayo').length;
    resumen.comodines += t.finales.filter(c => c === 'comodin').length; resumen.reyes += t.finales.filter(c => REYES[c]).length;
    const deben2 = [...new Set(t.tipos.map(tp => PODER[tp]).filter(Boolean))];
    if (JSON.stringify([...t.poderes].sort()) !== JSON.stringify(deben2.sort())) falla('los poderes de los dados lanzados no cuadran', { juego: t.poderes, robot: deben2 });
    const deben = t.primeras.includes('trebol') ? t.primeras.map((c, i) => (typeof c === 'number' && c <= SE_RELANZA ? i : -1)).filter(i => i >= 0) : [];
    if (JSON.stringify(deben) !== JSON.stringify(t.relanzados)) falla('el trébol no relanzó los dados correctos', t);
    t.primeras.forEach((c, i) => { if (!deben.includes(i) && c !== t.finales[i]) falla('cambió un dado que no debía relanzarse', t); });
    const c = calcular(valen, palos);
    if (c.total !== t.cuenta.total) falla(`el total no cuadra: el juego dice ${t.cuenta.total} y el robot ${c.total}`, t);
    if ((t.cuenta.jugada ? t.cuenta.jugada.nombre : '') !== c.nombre) falla(`la jugada no cuadra: el juego dice «${t.cuenta.jugada && t.cuenta.jugada.nombre}» y el robot «${c.nombre}»`, t);
    resumen.relanzados += t.relanzados.length; resumen.dadosPorChoque[lado] += t.tipos.length;
    if (c.bono) resumen.jugadas[c.nombre] = (resumen.jugadas[c.nombre] || 0) + 1;
    return c;
  }
  function revisar(x) {
    if (x.que === 'descarta' && x.lado === 'rival') {      // la rival: solo dados flojos, 2 o más, y sin pasarse de sus descartes
      descartesRival--; resumen.descartesRival++;
      if (descartesRival < 0) falla('la rival descartó más veces de las que tiene', x);
      if (x.quedan !== descartesRival) falla(`los descartes de la rival no cuadran: el juego dice ${x.quedan} y el robot ${descartesRival}`, x);
      if (x.ids.length < 2 || x.antes.some(c => !flojo(c))) falla('la rival descartó menos de 2 dados o dados que no eran flojos', x);
      if (descarteRival) falla('la rival descartó dos veces en el mismo choque', x);
      descarteRival = x;                         // al mirar su mano se comprueba que muestra lo que dijo el servidor
      return;
    }
    if (x.que === 'descarta') {
      descartes--; resumen.descartes++; resumen.dadosDescartados += x.ids.length; choqueConDescarte = x.turno;
      if (x.lado !== 'yo') falla('descartó quien no debía', x);
      if (descartes < 0) falla('hubo más de 4 descartes en la partida', x);
      if (x.quedan !== descartes) falla(`los descartes no cuadran: el juego dice ${x.quedan} y el robot ${descartes}`, x);
      if (!x.ids.length || x.ids.length > 5) falla('descartó una cantidad rara de dados', x);
      x.ids.forEach((id, i) => {
        if (!antes.ids.includes(id)) falla('descartó un dado que no estaba en mi mano', x);
        if (vistas.get(id) !== x.antes[i]) falla('el descarte no partió de lo que mostraba el dado', x);
        if (!CARAS[tipoDe.get(id)].includes(x.despues[i])) falla(`al descartar, un ${tipoDe.get(id)} sacó una cara que no tiene`, x);
      });
      pendiente = x;                             // al volver a mirar la mano se comprueba que solo cambiaron esos dados
      return;
    }
    if (x.que !== 'choque') { falla('pasó algo que el robot no conoce', x); return; }
    resumen.choques++;
    // la rival lanza justo lo que había empujado antes de que yo eligiera
    if (JSON.stringify([...x.rival.ids].sort()) !== JSON.stringify([...(empujados[x.turno] || [])].sort())) falla('la rival no lanzó los dados que había empujado', { lanzo: x.rival.ids, empujo: empujados[x.turno] });
    const cY = revisarLado(x, 'yo'), cR = revisarLado(x, 'rival');
    escudos.yo += cY.escudos; escudos.rival += cR.escudos;
    const debeGanar = cY.total > cR.total ? 'yo' : cR.total > cY.total ? 'rival' : null;
    if (x.gana !== debeGanar) falla('ganó quien no debía', x);
    // el premio de este choque es el primero que se veía en la cinta
    if (x.premio !== antes.cinta[0] || JSON.stringify(x.cinta) !== JSON.stringify(antes.cinta)) falla('el premio del choque no es el que se veía en la cinta', { premio: x.premio, cinta: x.cinta, seVeia: antes.cinta });
    resumen.premios[x.premio]++;
    let robado = null;                           // el dado que cambió de mano en este choque, si lo hubo
    if (!debeGanar) { resumen.empates++; if (x.golpe || x.bloqueado || x.quemado || x.cura || x.robado) falla('hubo golpe, premio o poderes en un empate', x); }
    else {
      const pierde = debeGanar === 'yo' ? 'rival' : 'yo', golpe = PREMIOS[x.premio] + ((debeGanar === 'yo' ? cY : cR).calavera ? 1 : 0);
      const pod = x[debeGanar].poderes;
      if (x.golpe !== golpe) falla(`el golpe debía ser de ${golpe}`, x);
      // el fuego quema el escudo y el golpe pega igual; sin fuego, el escudo lo para entero
      const quema = escudos[pierde] > 0 && pod.includes('fuego');
      if (x.quemado !== quema) falla(`el fuego ${quema ? 'debía quemar el escudo' : 'no debía quemar nada'}`, x);
      if (quema) { escudos[pierde]--; resumen.quemados++; }
      if (escudos[pierde] > 0 && !quema) { escudos[pierde]--; resumen.bloqueos++; if (!x.bloqueado) falla('el escudo no paró el golpe', x); }
      else { vida[pierde] = Math.max(0, vida[pierde] - golpe); resumen.golpes[golpe]++; if (x.bloqueado) falla('paró un golpe sin tener escudo (o con el escudo quemado)', x); }
      // si la partida sigue: el dulce cura 1 (sin pasar de 5) y el ladrón se lleva un dado de la otra mano
      const cura = vida[pierde] > 0 && pod.includes('dulce') && vida[debeGanar] < 5;
      if (!!x.cura !== cura) falla(`el dulce ${cura ? 'debía curar 1' : 'no debía curar'}`, x);
      if (cura) { vida[debeGanar]++; resumen.curas++; }
      const manoQuePierde = (pierde === 'yo' ? antes.ids : antes.secreto.map(d => d && d.id)).filter(id => id !== null && id !== undefined && !x[pierde].ids.includes(id));
      const roba = vida[pierde] > 0 && (pod.includes('ladron') || x.premio === 'ladron') && manoQuePierde.length > 0;
      if (!!x.robado !== roba) falla(`el ladrón ${roba ? 'debía robar un dado' : 'no debía robar'}`, x);
      if (roba && x.robado) {
        if (x.robado.por !== (pod.includes('ladron') ? 'dado' : 'premio')) falla('no cuadra si robó por el dado o por el premio', x);
        if (x.robado.por === 'premio') resumen.robosPorPremio++;
        if (!manoQuePierde.includes(x.robado.id) || x.robado.de !== pierde) falla('el ladrón se llevó un dado que no estaba en la otra mano', x);
        if (vistas.get(x.robado.id) !== x.robado.cara) falla('el dado robado cambió de cara al cambiar de mano', x);
        robado = { gana: debeGanar, pierde }; resumen.robos[debeGanar]++;
      }
    }
    if (x.vida.yo !== vida.yo || x.vida.rival !== vida.rival) falla('la vida no cuadra', { juego: x.vida, robot: vida });
    if (x.escudos.yo !== escudos.yo || x.escudos.rival !== escudos.rival) falla('los escudos no cuadran', { juego: x.escudos, robot: escudos });
    // después del choque cada uno roba 2 dados, sin pasar de 5 en la mano (salvo que la partida haya terminado)
    if (vida.yo > 0 && vida.rival > 0) {
      for (const [lado, mano, saco] of [['yo', cuantos(antes.mano), antes.saco.yo], ['rival', cuantos(antes.secreto), antes.saco.rival]]) {
        const trasElChoque = mano - x[lado].tipos.length + (robado ? (robado.gana === lado ? 1 : -1) : 0);       // el dado robado cambia de mano antes de robar del saco
        const debe = Math.min(ROBA, 5 - trasElChoque);
        if (!x.roban || x.roban[lado] !== debe) falla(`«${lado}» debía robar ${debe} dados`, { roban: x.roban, mano, lanzo: x[lado].tipos.length });
        if (debe > saco) resumen.vueltasDelSaco++;
      }
      // la cinta avanza: los otros dos premios bajan un puesto y entra uno nuevo
      const d = x.cintaDespues || [];
      if (d.length !== VE_CINTA || d[0] !== x.cinta[1] || d[1] !== x.cinta[2] || !(d[2] in PREMIOS)) falla('la cinta no avanzó bien', { antes: x.cinta, despues: d });
      cintaEsperada = d;
    } else if (x.roban || x.cintaDespues) falla('se robaron dados o avanzó la cinta con la partida terminada', x);
  }

  await elegirDados();
  while (jugadas < +partidas) {
    await page.waitForFunction(prev => {
      const j = window.__juego, s = j.st;
      return ['elige', 'fin'].includes(s.fase) && [s.fase, s.turno, j.historia.length].join('|') !== prev;
    }, firma, { timeout: 120000 });
    const e = await estado();
    firma = firmaDe(e);
    for (; vistos < e.historia.length; vistos++) revisar(e.historia[vistos]);
    if (e.descartes !== descartes) falla(`el contador de descartes no cuadra: el juego dice ${e.descartes} y el robot ${descartes}`);
    if (pendiente) {                             // tras un descarte: cambian solo los dados descartados, y a lo que dijo el servidor
      e.ids.forEach((id, i) => {
        if (id === null) return;
        const k = pendiente.ids.indexOf(id), debe = k >= 0 ? pendiente.despues[k] : vistas.get(id);
        if (e.caras[i] !== debe) falla('tras descartar, un dado no muestra lo que debe', { id, muestra: e.caras[i], debe });
      });
      pendiente = null;
    }
    if (e.fase === 'elige') {
      mirar(e);
      antes = e;
      if (+pausa) await page.waitForTimeout(+pausa);
      const llenas = e.mano.map((t, i) => (t ? i : -1)).filter(i => i >= 0);
      const tocar = is => page.evaluate(x => x.forEach(i => window.__juego.tocar(i)), is);
      const soltar = () => page.evaluate(() => { const j = window.__juego; [...j.sel].forEach(d => j.tocar(d.ranura)); });
      // a veces descarta: elige de 1 a 5 dados y pulsa «Descartar» (después sigue decidiendo con la mano nueva)
      const quiere = Math.random() < 0.3;
      if (quiere || !e.descartes) {
        const cuales = [...llenas].sort(() => Math.random() - 0.5).slice(0, 1 + Math.floor(Math.random() * llenas.length));
        await tocar(cuales);
        const b = await page.evaluate(() => ({ descartar: !document.getElementById('descartar').disabled, lanzar: !document.getElementById('lanzar').disabled }));
        if (b.descartar !== e.descartes > 0) falla(`el botón «Descartar» debía estar ${e.descartes > 0 ? 'activo' : 'apagado'}`, e);
        if (b.lanzar !== cuales.length <= MAX_TIRO) falla(`con ${cuales.length} dados elegidos, «Lanzar» debía estar ${cuales.length <= MAX_TIRO ? 'activo' : 'apagado'}`, e);
        if (b.descartar && quiere) { await page.click('#descartar'); continue; }
        await soltar();
      }
      const n = Math.min(llenas.length, 1 + Math.floor(Math.random() * MAX_TIRO));
      await tocar([...llenas].sort(() => Math.random() - 0.5).slice(0, n));
      await page.click('#lanzar');
    } else {
      await page.waitForFunction(() => !document.getElementById('fin').hidden, null, { timeout: 20000 });
      const f = await estado();
      if (f.vida.yo !== vida.yo || f.vida.rival !== vida.rival) falla('la vida final no cuadra', { juego: f.vida, robot: vida });
      if (vida.yo > 0 && vida.rival > 0) falla('la partida terminó sin que nadie se quedara sin vida', f);
      if (vida.yo <= 0 && vida.rival <= 0) falla('los dos se quedaron sin vida a la vez', f);
      const debe = vida.yo > vida.rival ? '¡Ganaste!' : 'Perdiste';
      if (!f.fin.startsWith(debe)) falla(`el cartel final debía decir «${debe}»`, f.fin);
      resumen[vida.yo > vida.rival ? 'gano' : 'perdi']++; resumen.duraciones.push(f.duro); resumen.choquesPorPartida.push(f.turno);
      jugadas++;
      console.log(`partida ${jugadas}: ${f.fin}`);
      if (jugadas >= +partidas) break;
      vida = { yo: 5, rival: 5 }; escudos = { yo: 0, rival: IMO.escudos }; vistas = new Map(); tipoDe = new Map(); marcas = {}; empujados = {}; descartes = 4; pendiente = null; choqueConDescarte = 0; vistos = 0; estuvoEnMiMano = new Set();
      descartesRival = IMO.descartes; descarteRival = null; cintaEsperada = null;
      await page.click('#otraVez');
      firma = '';
      await page.waitForFunction(() => window.__juego.eligiendo() || (window.__juego.st.fase === 'elige' && window.__juego.st.turno === 1), null, { timeout: 60000 });
      await elegirDados();
      await page.waitForFunction(() => window.__juego.st.fase === 'elige' && window.__juego.st.turno === 1 && window.__juego.historia.every(x => x.que === 'descarta'), null, { timeout: 60000 });
    }
  }
  const media = a => (a.length ? (a.reduce((s, x) => s + x, 0) / a.length).toFixed(1) : '–');
  console.log(JSON.stringify({ ...resumen, mediaChoques: media(resumen.choquesPorPartida), mediaSegundos: media(resumen.duraciones),
    dadosPorChoque: { yo: +(resumen.dadosPorChoque.yo / Math.max(1, resumen.choques)).toFixed(2), rival: +(resumen.dadosPorChoque.rival / Math.max(1, resumen.choques)).toFixed(2) } }));
  console.log(fallos.length ? `FALLOS: ${fallos.length}` : `Sin fallos en ${jugadas} partidas y ${resumen.choques} choques.`);
  await browser.close();
  process.exit(fallos.length ? 1 : 0);
})();
