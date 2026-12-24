// Un robot juega PARTIDAS ENTERAS (de 10 rondas, con tienda) tocando dados y botones, y revisa cada cosa con su propia
// calculadora, escrita aparte de las reglas del juego:
//   · el menú: que se abra la portada, que «Jugar» empiece desde cero, y que al salir al menú desde la pausa aparezca
//     «Continuar» y siga en la misma ronda, con las mismas monedas y los mismos dados;
//   · al empezar cada ronda: que mis dados sean los de la partida (la baraja de 12 con sus 20 huecos, más lo comprado);
//     que mi vida, mis giros, mis descartes y mi escudo sean los que tocan; y que la rival traiga lo de su nivel (cuántos
//     huecos llenos, qué dados especiales, cuántos escudos y giros, y si usa su «−1»);
//   · la baraja: que cada dado saque una cara que tiene (sus cartas, sus caras de habilidad o un hueco), con su palo;
//   · la cinta: que el premio del choque sea el primero que se veía, que al terminar el choque los otros dos bajen un puesto
//     y entre uno nuevo, y que el premio se juegue aunque haya empate (pasa de largo);
//   · que la rival lance justo los dados que empujó ANTES de que yo eligiera, con lo que ya mostraban; que solo gire dados
//     flojos (2 o más) y que le salgan caras que esos dados tienen;
//   · que cada dado se lance con lo mismo que mostraba en la mano y caiga en eso; que al choque vayan de 1 a 3 dados;
//   · GIRAR y DESCARTAR: que gasten 1 (y no haya más de los que tocan en la ronda), que cambien solo los dados elegidos y
//     que el saco no pierda ni gane dados;
//   · que la marca «−1» reste 1 justo a ese dado; que el trébol relance los huecos y las cartas de 4 o menos;
//   · que la suma, la jugada y la estrella den el total correcto (J, Q y K valen 10; la A, 11; un hueco no vale nada), y
//     que el comodín, el espejo, el rayo, el fuego, el dulce y el ladrón hagan lo suyo;
//   · que el golpe sea el del premio más 1 con calavera, que el escudo lo pare, y que la ronda termine solo cuando
//     alguien se queda sin vida;
//   · al ganar una ronda: que se cobren 4 monedas y 1 más por corazón, y que se abra la tienda;
//   · LA TIENDA: que las ofertas sean artículos que sirven de algo (y la primera, una cara si queda un hueco), que solo
//     se pueda comprar lo que alcanza, que cada compra cobre su precio y haga justo lo suyo (la cara entra en el primer
//     hueco del dado tocado, el dado nuevo llega con sus caras, el duplicador copia, la tijera quita…), y que cambiar
//     las ofertas cueste 1 moneda;
//   · al perder una ronda: que se acabe la partida («Perdiste · Ronda N de 10»); al ganar la décima: «¡Ganaste!»;
//   · EL SONIDO: que la música arranque con el primer toque y que cada cosa que pasó haya pedido su efecto.
// uso: node jugar-solo.js <url de la versión web> [partidas=3] [pausa=0] [listo=0.7]
//      Añade ?vel=4 a la dirección para ir más rápido. «pausa» son los milisegundos que el robot «piensa» antes de cada
//      jugada. «listo» es la parte de las veces (de 0 a 1) que lanza su mejor jugada en vez de tocar al azar.
//      Con ?ronda=7&monedas=12&compras=… en la dirección empieza ahí (sin pasar por la portada).
const { chromium } = require('playwright');

// --- lo que el robot sabe del juego, escrito aparte ---
const PALOS = ['picas', 'corazones', 'diamantes', 'treboles'];
const CARTAS = { 1: ['A', 2, 'J', 5, 8, 'hueco'], 2: ['Q', 3, 9, 6, 'hueco', 'hueco'], 3: ['K', 4, 10, 7, 'hueco', 'hueco'] };      // las caras de cada dado de la baraja, en orden
const BASE = PALOS.flatMap(p => [1, 2, 3].map(n => p + n));
const HABILIDADES = ['escudo', 'trebol', 'estrella', 'calavera', 'comodin'];
const pares = [2, 4, 6, 8, 10, 12];
const ESPECIALES = { espejo: ['espejo'], ladron: pares, dulce: pares, fuego: pares, critico: [...pares, 'rayo'], picante: [6, 8, 10, 12], doble: [4, 8, 12, 16] };
const VIDA = 3, RONDAS = 10, MAX_TIRO = 3, ROBA = 2, RAYO = 20, COMODIN_SOLO = 10, SE_RELANZA = 4, GIROS = 2, DESCARTES = 2, PODER = { ladron: 'ladron', dulce: 'dulce', fuego: 'fuego' };
const PREMIOS = { golpe: 1, doble: 2, ladron: 1 }, VE_CINTA = 3;
const JUGADAS = { 'Escalera de color': 20, 'Trío': 10, 'Escalera': 8, 'Color': 6, 'Par': 2 };
// La rival en cada ronda: huecos llenos, dados especiales, escudos, giros y si marca un dado con «−1».
const NIVELES = [[0, [], 0, 0, false], [1, [], 0, 0, false], [2, [], 0, 0, true], [3, [], 0, 0, true], [4, ['picante'], 0, 1, true], [6, ['picante'], 0, 1, true],
  [7, ['picante', 'doble'], 0, 1, true], [8, ['picante', 'doble'], 0, 2, true], [10, ['picante', 'doble', 'critico'], 1, 2, true], [12, ['picante', 'doble', 'critico', 'espejo'], 1, 2, true]]
  .map(([llenos, especiales, escudos, giros, lag]) => ({ llenos, especiales, escudos, giros, lag }));
// La tienda: lo que cuesta cada cosa y hasta dónde se puede subir.
const PRECIOS = { 'cara-escudo': 3, 'cara-trebol': 1, 'cara-estrella': 3, 'cara-calavera': 2, 'cara-comodin': 3, 'dado-picante': 4, 'dado-doble': 4, 'dado-espejo': 3, 'dado-critico': 3, 'dado-ladron': 4, 'dado-dulce': 4, 'dado-fuego': 3,
  duplicador: 3, tijera: 1, giro: 3, descarte: 3, corazon: 9, escudo: 5 };
const EN_TIENDA = 4, OTRAS_OFERTAS = 1, MIN_SACO = 8, MAX_VIDA = 5, MAX_CAMBIOS = 4, MAX_ESCUDOS = 1, POR_RONDA = 4, POR_CORAZON = 1;
const nuevaPartida = () => ({ ronda: 1, monedas: 0, dados: BASE.map((base, k) => ({ k, base, caras: [...CARTAS[base.slice(-1)]] })), n: 12, giros: GIROS, descartes: DESCARTES, vida: VIDA, escudo: 0 });
const huecos = d => d.caras.filter(c => c === 'hueco').length;
const sirve = (m, id) => (id.startsWith('cara-') ? m.dados.some(d => huecos(d) > 0) : id === 'tijera' ? m.dados.length > MIN_SACO : id === 'giro' ? m.giros < MAX_CAMBIOS : id === 'descarte' ? m.descartes < MAX_CAMBIOS
  : id === 'corazon' ? m.vida < MAX_VIDA : id === 'escudo' ? m.escudo < MAX_ESCUDOS : true);
const pide = id => (id.startsWith('cara-') ? 'hueco' : id === 'duplicador' || id === 'tijera' ? 'dado' : null);
function aplicar(m, id, k) {                      // lo que debe hacer una compra, según el robot
  const d = m.dados.find(x => x.k === k);
  if (id.startsWith('cara-')) d.caras[d.caras.indexOf('hueco')] = id.slice(5);
  else if (id.startsWith('dado-')) m.dados.push({ k: m.n++, base: id.slice(5), caras: null });      // sus caras las trae el dado: se comprueban aparte
  else if (id === 'duplicador') m.dados.push({ k: m.n++, base: d.base, caras: d.caras ? [...d.caras] : null });
  else if (id === 'tijera') m.dados.splice(m.dados.indexOf(d), 1);
  else if (id === 'giro') m.giros++; else if (id === 'descarte') m.descartes++; else if (id === 'corazon') m.vida++; else if (id === 'escudo') m.escudo++;
  m.monedas -= PRECIOS[id];
}
const LETRAS = { A: 11, J: 10, Q: 10, K: 10 };
const esCarta = c => typeof c === 'number' || c in LETRAS;
const valeCarta = c => (typeof c === 'number' ? c : LETRAS[c]);
const sitios = r => (r === 'A' ? [1, 14] : r === 'J' ? [11] : r === 'Q' ? [12] : r === 'K' ? [13] : typeof r === 'number' && r >= 1 && r <= 10 ? [r] : []);
const flojo = c => c === 'nada' || c === 'hueco' || (esCarta(c) && valeCarta(c) <= SE_RELANZA);
const mismasCaras = (a, b) => JSON.stringify([...a].map(String).sort()) === JSON.stringify([...b].map(String).sort());
function masAlto(caras) {                         // lo que copia un espejo: lo más alto que se ve en los dados del otro
  const ns = caras.map(c => (c === 'rayo' ? RAYO : esCarta(c) ? valeCarta(c) : null)).filter(c => c !== null);
  return ns.length ? Math.max(...ns) : caras.includes('comodin') ? COMODIN_SOLO : 0;
}
function valer(palos, caras, menos, copia) {      // lo que vale, de qué palo es y qué carta es cada dado lanzado
  const vale = [], palo = [], rango = [];
  caras.forEach((c, i) => {
    if (esCarta(c)) { vale.push(Math.max(0, valeCarta(c) - menos[i])); rango.push(c); palo.push(palos[i] || null); }
    else if (c === 'rayo') { vale.push(RAYO); rango.push(RAYO); palo.push(null); }
    else if (c === 'espejo') { vale.push(copia > 0 ? copia : 'nada'); rango.push(copia > 0 ? copia : null); palo.push(null); }
    else { vale.push(c); rango.push(null); palo.push(null); }
  });
  const pesa = i => vale[i] * 100 + Math.max(0, ...sitios(rango[i]));
  let alto = -1;
  vale.forEach((v, i) => { if (typeof v === 'number' && (alto < 0 || pesa(i) > pesa(alto))) alto = i; });
  const copiado = alto >= 0 ? [vale[alto], rango[alto], palo[alto]] : [COMODIN_SOLO, COMODIN_SOLO, null];
  caras.forEach((c, i) => { if (c === 'comodin') [vale[i], rango[i], palo[i]] = copiado; });
  return { vale, palo, rango };
}
function calcular(vale, palo, rango) {
  const cartas = vale.map((n, i) => ({ n, p: palo[i], r: rango[i] })).filter(x => typeof x.n === 'number');
  const suma = cartas.reduce((a, x) => a + x.n, 0), tres = cartas.length === 3;
  const veces = new Map(); for (const x of cartas) veces.set(x.r, (veces.get(x.r) || 0) + 1);
  const iguales = Math.max(0, ...veces.values());
  let seguidos = false;
  if (tres) for (const a of sitios(cartas[0].r)) for (const b of sitios(cartas[1].r)) for (const c of sitios(cartas[2].r)) { const o = [a, b, c].sort((x, y) => x - y); if (o[1] === o[0] + 1 && o[2] === o[1] + 1) seguidos = true; }
  const color = tres && !!cartas[0].p && cartas.every(x => x.p === cartas[0].p);
  const nombre = seguidos && color ? 'Escalera de color' : iguales >= 3 ? 'Trío' : seguidos ? 'Escalera' : color ? 'Color' : iguales === 2 ? 'Par' : '', bono = nombre ? JUGADAS[nombre] : 0;
  return { total: (suma + bono) * (vale.includes('estrella') ? 2 : 1), bono, nombre, calavera: vale.includes('calavera'), escudos: vale.filter(c => c === 'escudo').length };
}

(async () => {
  const [url, partidas = '3', pausa = '0', listo = '0.7'] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const page = await (await browser.newContext({ viewport: { width: 844, height: 390 } })).newPage();
  const fallos = [];
  const falla = (que, dato) => { fallos.push(que); console.log('FALLO:', que, dato === undefined ? '' : JSON.stringify(dato).slice(0, 900)); };
  page.on('pageerror', e => falla('error en la página: ' + e.message));
  await page.goto(url);
  await page.waitForFunction(() => window.__juego && (window.__juego.enPortada() || window.__juego.st.fase === 'elige'), null, { timeout: 90000 });

  const J = f => page.evaluate(f);
  const resumen = { partidas: 0, rondas: 0, rondasGanadas: 0, hastaLaRonda: [], choques: 0, empates: 0, giros: 0, dadosGirados: 0, descartes: 0, dadosDescartados: 0, girosRival: 0, conMenos1: 0, relanzados: 0, bloqueos: 0,
    premios: { golpe: 0, doble: 0, ladron: 0 }, golpes: { 1: 0, 2: 0, 3: 0 }, jugadas: {}, dadosPorChoque: { yo: 0, rival: 0 }, robosPorPremio: 0, huecosLanzados: 0,
    espejos: 0, rayos: 0, comodines: 0, figuras: 0, ases: 0, habilidades: { escudo: 0, trebol: 0, estrella: 0, calavera: 0, comodin: 0 }, quemados: 0, curas: 0, robos: { yo: 0, rival: 0 },
    tiendas: 0, compras: {}, cambiosDeOfertas: 0, monedasGanadas: 0, monedasGastadas: 0, salidasAlMenu: 0, continuadas: 0, duraciones: [], choquesPorRonda: [], gano: 0, perdi: 0 };

  // ---------------------------------------------------------------- la partida, según el robot
  let m = nuevaPartida();                         // lo que el robot cree que llevo: ronda, monedas, dados y mejoras
  let directo = !(await J(() => window.__juego.enPortada()));
  // Si la dirección pide empezar en otra ronda, se parte de lo que diga el juego. (El escudo comprado para esa ronda ya
  // está puesto cuando el robot llega a mirar: se lo apunta de lo que ve en la mesa.)
  if (directo) { m = await J(() => window.__juego.corrida()); m.escudo = await J(() => window.__juego.J.yo.escudos); }
  // Compara lo que lleva el juego con lo que cree el robot. Las caras de un dado especial recién comprado las pone el juego: se revisan.
  async function cuadraLaPartida(donde) {
    const c = await J(() => window.__juego.corrida());
    for (const clave of ['ronda', 'monedas', 'giros', 'descartes', 'vida', 'escudo']) if (c[clave] !== m[clave]) falla(`${donde}: «${clave}» no cuadra: el juego dice ${c[clave]} y el robot ${m[clave]}`);
    if (c.dados.length !== m.dados.length) { falla(`${donde}: llevo ${c.dados.length} dados y el robot cuenta ${m.dados.length}`); return c; }
    c.dados.forEach((d, i) => {
      const mio = m.dados[i];
      if (d.k !== mio.k || d.base !== mio.base) { falla(`${donde}: el dado ${i} no es el que debía`, { juego: d, robot: mio }); return; }
      if (!mio.caras) {                           // un dado especial: sus caras deben ser las de ese dado
        if (!ESPECIALES[d.base] || !mismasCaras(new Set(d.caras), ESPECIALES[d.base])) falla(`${donde}: el dado «${d.base}» no trae sus caras`, d);
        mio.caras = [...d.caras];
      } else if (JSON.stringify(d.caras) !== JSON.stringify(mio.caras)) falla(`${donde}: las caras del dado ${d.base} (${d.k}) no cuadran`, { juego: d.caras, robot: mio.caras });
    });
    return c;
  }

  // ---------------------------------------------------------------- el menú: portada, pausa, salir y continuar
  async function porElMenu() {
    const p = await J(() => ({ jugar: document.getElementById('jugar').textContent, continuar: !document.getElementById('continuar').hidden, sonido: window.__juego.sonido.estado() }));
    if (p.jugar !== 'Jugar' || p.continuar) falla('la portada de una partida nueva debía ofrecer solo «Jugar»', p);
    if (p.sonido.sonando) falla('la música sonaba antes del primer toque');
    await page.click('#jugar');
    await page.waitForFunction(() => window.__juego.st.fase === 'elige' && window.__juego.st.turno === 1, null, { timeout: 60000 });
    const s = await J(() => window.__juego.sonido.estado());
    if (!s.despierto || !s.musica || !s.efectos) falla('al tocar «Jugar» el sonido debía quedar encendido', s);
    if (!s.sonando) console.log('(aviso: en este navegador de prueba la música no llegó a sonar)', JSON.stringify(s));
  }
  // Desde la pausa se sale al menú; ahí debe estar «Continuar» con la partida tal como iba; al continuar, sigue en su ronda.
  async function salirYContinuar() {
    await page.click('#pausa');
    await page.waitForFunction(() => !document.getElementById('menuPausa').hidden);
    await page.click('#salir');
    await page.waitForFunction(() => window.__juego.enPortada(), null, { timeout: 20000 });
    resumen.salidasAlMenu++;
    const p = await J(() => ({ jugar: document.getElementById('jugar').textContent, continuar: document.getElementById('continuar').textContent, oculto: document.getElementById('continuar').hidden, guardado: window.__juego.guardado() }));
    if (p.oculto || !p.continuar.includes(`Ronda ${m.ronda} de ${RONDAS}`) || p.jugar !== 'Partida nueva') falla('al salir al menú debía ofrecer «Continuar» en mi ronda y «Partida nueva»', p);
    if (!p.guardado || p.guardado.donde !== 'ronda' || p.guardado.corrida.ronda !== m.ronda || p.guardado.corrida.monedas !== m.monedas || p.guardado.corrida.dados.length !== m.dados.length || p.guardado.corrida.escudo !== m.escudo) falla('la partida guardada no es la que iba', p.guardado);
    await page.click('#continuar');
    await page.waitForFunction(() => window.__juego.st.fase === 'elige' && window.__juego.st.turno === 1, null, { timeout: 60000 });
    resumen.continuadas++;
  }

  // ---------------------------------------------------------------- una ronda
  const estado = () => page.evaluate(() => {
    const j = window.__juego, s = j.st;
    return { fase: s.fase, turno: s.turno, historia: JSON.parse(JSON.stringify(j.historia)), mano: j.mano(), caras: j.caras(), ids: j.ids(), marcado: j.marcado(),
      descartes: j.J.yo.descartes, giros: j.J.yo.giros, secreto: j.secretoRival(), loQueVeo: j.manoRival(), elegidosRival: [...s.elegidosRival],
      saco: { yo: j.J.yo.saco.length, rival: j.J.rival.saco.length }, usados: j.usados(), vida: { yo: j.J.yo.vida, rival: j.J.rival.vida }, escudos: { yo: j.J.yo.escudos, rival: j.J.rival.escudos },
      total: { yo: j.J.yo.todos.length, rival: j.J.rival.todos.length },
      enManos: Object.fromEntries(['yo', 'rival'].map(lado => [lado, [...j.J.yo.mano, ...j.J.rival.mano].filter(d => d && (d.dueno || d.lado) === lado).length])),
      prestados: j.prestados(), idsRivalALaVista: j.J.rival.mano.filter(d => d && !d.oculto).map(d => d.id),
      cinta: j.cinta(), empujados: j.empujados(), girosRival: j.J.rival.giros,
      // de qué está hecho cada dado de esta ronda (los míos y los de la rival): de qué dado viene y sus caras
      dados: Object.fromEntries([...j.J.yo.todos, ...j.J.rival.todos].map(d => [d.tipo, j.dado(d.tipo)])),
      misTipos: j.J.yo.todos.map(d => d.tipo), susTipos: j.J.rival.todos.map(d => d.tipo),
      sacoALaVista: { yo: +document.getElementById('miSaco').textContent, rival: +document.getElementById('suSaco').textContent },
      letrero: document.getElementById('ronda').textContent, nivel: document.getElementById('suNivel').textContent, lagALaVista: !document.getElementById('suHabilidad').hidden,
      corazones: { yo: document.getElementById('vidaYo').children.length, rival: document.getElementById('vidaRival').children.length },
      duro: s.duro, fin: document.getElementById('finTitulo').textContent + ' · ' + document.getElementById('finTexto').textContent };
  });
  const firmaDe = e => [e.fase, e.turno, e.historia.length].join('|');
  const cuantos = a => a.filter(Boolean).length;
  let firma = '', vistos = 0, antes = null, giroRival = null, cintaEsperada = null, CARAS = {}, PALO_DE = {}, BASE_DE = {}, nivel = NIVELES[0];
  let vida, tope, escudos, girosRival, giros, descartes, miEscudo = 0;
  let vistas = new Map(), tipoDe = new Map(), marcas = {}, empujados = {}, pendiente = null, turnoConCambio = 0, fuera = { turno: 0, ids: [], yo: 0, rival: 0 }, estuvoEnMiMano = new Set();

  // Al empezar una ronda: se apunta con qué empieza cada uno y se revisa que sea lo que toca.
  async function empiezaLaRonda(e) {
    nivel = NIVELES[m.ronda - 1];
    miEscudo = m.escudo; m.escudo = 0;           // el escudo comprado para esta ronda se pone al empezarla, y ya no queda apuntado
    vida = { yo: m.vida, rival: VIDA }; tope = { ...vida }; escudos = { yo: miEscudo, rival: nivel.escudos }; girosRival = nivel.giros; giros = m.giros; descartes = m.descartes;
    vistas = new Map(); tipoDe = new Map(); marcas = {}; empujados = {}; pendiente = null; turnoConCambio = 0; fuera = { turno: 0, ids: [], yo: 0, rival: 0 }; estuvoEnMiMano = new Set(); vistos = 0; giroRival = null; cintaEsperada = null;
    CARAS = {}; PALO_DE = {}; BASE_DE = {};
    for (const [tipo, d] of Object.entries(e.dados)) { CARAS[tipo] = d.caras; BASE_DE[tipo] = d.base; PALO_DE[tipo] = PALOS.find(p => d.base.startsWith(p)) || null; }
    const c = await cuadraLaPartida(`al empezar la ronda ${m.ronda}`);
    // mis dados de la ronda son los de la partida, uno por uno
    const mios = e.misTipos.map(t => JSON.stringify([e.dados[t].base, e.dados[t].caras])).sort(), deben = m.dados.map(d => JSON.stringify([d.base, d.caras])).sort();
    if (JSON.stringify(mios) !== JSON.stringify(deben)) falla('mis dados de la ronda no son los de la partida', { ronda: m.ronda, hay: mios.length, deben: deben.length });
    if (e.vida.yo !== m.vida || e.corazones.yo !== m.vida) falla(`debía empezar la ronda con ${m.vida} de vida`, { vida: e.vida, corazones: e.corazones });
    if (e.vida.rival !== VIDA || e.corazones.rival !== VIDA) falla(`la rival debía empezar con ${VIDA} de vida`, e.vida);
    if (e.escudos.yo !== miEscudo || e.escudos.rival !== nivel.escudos) falla('los escudos del principio de la ronda no cuadran', { juego: e.escudos, mio: miEscudo, suyo: nivel.escudos });
    if (c.escudo !== 0) falla('el escudo comprado para esta ronda seguía apuntado después de usarlo');
    if (e.giros !== m.giros || e.descartes !== m.descartes) falla('mis giros o mis descartes del principio de la ronda no cuadran', { giros: e.giros, descartes: e.descartes });
    if (e.letrero !== `Ronda ${m.ronda}/${RONDAS}` || e.nivel !== `Nivel ${m.ronda}`) falla('el letrero de la ronda o el nivel de la rival no cuadran', { letrero: e.letrero, nivel: e.nivel, ronda: m.ronda });
    if (e.lagALaVista !== nivel.lag) falla(`el letrero de su «−1» debía estar ${nivel.lag ? 'a la vista' : 'escondido'}`);
    // la rival: la baraja con los huecos que su nivel trae llenos, y sus dados especiales
    const suyos = e.susTipos.map(t => e.dados[t]), deBaraja = suyos.filter(d => BASE.includes(d.base)), especiales = suyos.filter(d => !BASE.includes(d.base)).map(d => d.base).sort();
    if (deBaraja.length !== 12 || new Set(deBaraja.map(d => d.base)).size !== 12) falla('la rival no trae los 12 dados de la baraja', deBaraja.map(d => d.base));
    let llenos = 0;
    for (const d of deBaraja) d.caras.forEach((cara, i) => {
      const debe = CARTAS[d.base.slice(-1)][i];
      if (debe !== 'hueco') { if (cara !== debe) falla('una carta de la baraja de la rival cambió', d); }
      else if (cara !== 'hueco') { llenos++; if (!HABILIDADES.includes(cara)) falla('un hueco de la rival tiene algo que no es una cara de habilidad', d); }
    });
    if (llenos !== nivel.llenos) falla(`la rival debía traer ${nivel.llenos} huecos llenos y trae ${llenos}`);
    if (JSON.stringify(especiales) !== JSON.stringify([...nivel.especiales].sort())) falla('los dados especiales de la rival no son los de su nivel', { trae: especiales, deben: nivel.especiales });
    for (const d of suyos) if (ESPECIALES[d.base] && !mismasCaras(new Set(d.caras), ESPECIALES[d.base])) falla(`el dado «${d.base}» de la rival no trae sus caras`, d);
    resumen.rondas++;
  }

  function mirar(e) {                            // al empezar a elegir: apunta lo que hay y revisa que todo esté en su sitio
    e.ids.forEach((id, i) => { if (id !== null) { vistas.set(id, e.caras[i]); tipoDe.set(id, e.mano[i]); } });
    e.secreto.forEach(d => { if (d) { vistas.set(d.id, d.cara); tipoDe.set(d.id, d.tipo); } });
    e.ids.forEach((id, i) => { if (id !== null && !CARAS[e.mano[i]].includes(e.caras[i])) falla(`en mi mano, un ${BASE_DE[e.mano[i]]} muestra una cara que no tiene`, { cara: e.caras[i], caras: CARAS[e.mano[i]] }); });
    e.ids.forEach(id => { if (id !== null) estuvoEnMiMano.add(id); });
    const meRobo = e.prestados.filter(p => p.dueno === 'yo' && p.loTiene === 'rival').map(p => p.id);
    if (e.idsRivalALaVista.some(id => !estuvoEnMiMano.has(id))) falla('en la mano de la rival se ve un dado que debía ir tapado', { aLaVista: e.idsRivalALaVista });
    if (meRobo.some(id => !e.idsRivalALaVista.includes(id))) falla('va tapado un dado que la rival me robó', { aLaVista: e.idsRivalALaVista, meRobo });
    for (const [lado, mano] of [['yo', cuantos(e.mano)], ['rival', cuantos(e.secreto)]]) {
      if (mano > 5 || mano < 1) falla(`la mano de «${lado}» tiene ${mano} dados`);
      if (e.enManos[lado] + e.saco[lado] + e.usados[lado] !== e.total[lado]) falla(`a «${lado}» le faltan o le sobran dados: ${e.enManos[lado]} en las manos + ${e.saco[lado]} en el saco + ${e.usados[lado]} usados, de ${e.total[lado]}`);
    }
    const ahora = fuera.turno === e.turno ? fuera : { yo: 0, rival: 0 };
    if (e.usados.yo !== ahora.yo || e.usados.rival !== ahora.rival) falla('quedaban dados usados fuera del saco', { usados: e.usados, descartadosEnEsteTurno: ahora });
    for (const lado of ['yo', 'rival']) if (e.sacoALaVista[lado] !== e.saco[lado] + e.usados[lado]) falla(`el letrero del saco de «${lado}» no dice los dados que hay`, { seVe: e.sacoALaVista[lado], saco: e.saco[lado], usados: e.usados[lado] });
    if (e.total.yo !== m.dados.length || e.total.rival !== 12 + nivel.especiales.length) falla('alguien tiene más o menos dados de los que le tocan', e.total);
    if (e.cinta.length !== VE_CINTA || e.cinta.some(p => !(p in PREMIOS))) falla('la cinta no tiene tres premios conocidos', e.cinta);
    if (cintaEsperada && JSON.stringify(cintaEsperada) !== JSON.stringify(e.cinta)) falla('la cinta cambió sin que hubiera un choque', { esperada: cintaEsperada, hay: e.cinta });
    cintaEsperada = e.cinta;
    if (giroRival) {
      giroRival.ids.forEach((id, k) => {
        const d = e.secreto.find(x => x && x.id === id);
        if (!d) falla('la rival giró un dado que ya no está en su mano', giroRival);
        else { if (d.cara !== giroRival.despues[k]) falla('tras girar, un dado de la rival no muestra lo que debe', { id, muestra: d.cara, debe: giroRival.despues[k] }); if (!CARAS[d.tipo].includes(d.cara)) falla(`al girar, un ${BASE_DE[d.tipo]} de la rival sacó una cara que no tiene`, d); }
      });
      giroRival = null;
    }
    if (e.girosRival !== girosRival) falla(`los giros de la rival no cuadran: el juego dice ${e.girosRival} y el robot ${girosRival}`);
    const suyos = e.secreto.filter(Boolean).map(d => d.id);
    if (!e.elegidosRival.length || e.elegidosRival.length > MAX_TIRO || e.elegidosRival.some(id => !suyos.includes(id))) falla('la rival eligió una cantidad rara de dados o dados que no tiene', e.elegidosRival);
    if (empujados[e.turno] && JSON.stringify(empujados[e.turno]) !== JSON.stringify(e.elegidosRival)) falla('la rival cambió sus dados elegidos en el mismo choque', e.elegidosRival);
    empujados[e.turno] = e.elegidosRival;
    const tiposEmpujados = e.elegidosRival.map(id => e.secreto.find(d => d && d.id === id).tipo).sort();
    if (JSON.stringify([...e.empujados].sort()) !== JSON.stringify(tiposEmpujados)) falla('lo que se ve de los dados empujados no son sus tipos', { seVe: e.empujados, son: tiposEmpujados });
    // la marca «−1»: solo si su nivel la usa; se pone al empezar el choque, en una carta si hay alguna, y no cambia de dado en ese choque
    if (!nivel.lag) { if (e.marcado >= 0) falla('la rival marcó un dado con «−1» en una ronda en la que todavía no usa su habilidad'); }
    else if (e.marcado >= 0) {
      const id = e.ids[e.marcado];
      if (marcas[e.turno] !== undefined && marcas[e.turno] !== id) falla('la marca «−1» cambió de dado en el mismo choque');
      if (marcas[e.turno] === undefined && turnoConCambio !== e.turno && e.caras.some(esCarta) && !esCarta(e.caras[e.marcado])) falla('la marca «−1» cayó en un dado sin carta habiendo dados con carta', e.caras);
      marcas[e.turno] = id;
    } else if (marcas[e.turno] === undefined) falla('en este choque no se marcó ningún dado');
    else if (e.ids.includes(marcas[e.turno])) falla('la marca «−1» se borró de un dado que sigue en mi mano');
  }

  function revisarLado(x, lado) {
    const t = x[lado], marcadoId = marcas[x.turno] === undefined ? null : marcas[x.turno];
    if (t.tipos.length < 1 || t.tipos.length > MAX_TIRO) falla(`«${lado}» lanzó ${t.tipos.length} dados`, t.tipos);
    const mano = lado === 'yo' ? antes.ids : antes.secreto.map(d => d && d.id);
    t.tipos.forEach((tipo, i) => {
      if (!CARAS[tipo].includes(t.primeras[i]) || !CARAS[tipo].includes(t.finales[i])) falla(`un ${BASE_DE[tipo]} sacó una cara que no tiene`, { primeras: t.primeras, finales: t.finales, caras: CARAS[tipo] });
      if (t.cayo[i] !== t.finales[i]) falla('un dado no cayó en lo decidido', { cayo: t.cayo, finales: t.finales });
      if (!mano.includes(t.ids[i])) falla(`«${lado}» lanzó un dado que no estaba en su mano`, t.ids);
      if (tipoDe.get(t.ids[i]) !== tipo) falla('un dado cambió de tipo', t.tipos);
      if (vistas.get(t.ids[i]) !== t.primeras[i]) falla(`un dado se lanzó con ${t.primeras[i]} pero en la mano mostraba ${vistas.get(t.ids[i])}`);
      const debeMenos = lado === 'yo' && t.ids[i] === marcadoId ? 1 : 0;
      if (t.menos[i] !== debeMenos) falla(`la marca «−1» no cuadra: el juego dice ${t.menos[i]} y el robot ${debeMenos}`);
      if (debeMenos && esCarta(t.finales[i])) resumen.conMenos1++;
    });
    if (new Set(t.ids).size !== t.ids.length) falla('lanzó el mismo dado dos veces', t.ids);
    const copia = masAlto(x[lado === 'yo' ? 'rival' : 'yo'].finales);
    if (t.copia !== copia) falla(`el espejo debía copiar ${copia} y el juego dice ${t.copia}`);
    const { vale: valen, palo: palos, rango: rangos } = valer(t.tipos.map(tp => PALO_DE[tp]), t.finales, t.menos, copia);
    if (JSON.stringify(valen) !== JSON.stringify(t.valores)) falla('lo que vale cada dado no cuadra', { juego: t.valores, robot: valen, caras: t.finales });
    if (JSON.stringify(palos) !== JSON.stringify(t.palos)) falla('el palo de cada dado no cuadra', { juego: t.palos, robot: palos, caras: t.finales });
    if (JSON.stringify(rangos) !== JSON.stringify(t.rangos)) falla('la carta de cada dado no cuadra', { juego: t.rangos, robot: rangos, caras: t.finales });
    resumen.espejos += t.finales.filter(c => c === 'espejo').length; resumen.rayos += t.finales.filter(c => c === 'rayo').length; resumen.huecosLanzados += t.finales.filter(c => c === 'hueco').length;
    resumen.comodines += t.finales.filter(c => c === 'comodin').length; resumen.figuras += t.finales.filter(c => 'JQK'.includes(c) && String(c).length === 1).length; resumen.ases += t.finales.filter(c => c === 'A').length;
    for (const c of t.finales) if (c in resumen.habilidades) resumen.habilidades[c]++;
    const deben2 = [...new Set(t.tipos.map(tp => PODER[BASE_DE[tp]]).filter(Boolean))];
    if (JSON.stringify([...t.poderes].sort()) !== JSON.stringify(deben2.sort())) falla('los poderes de los dados lanzados no cuadran', { juego: t.poderes, robot: deben2 });
    // el trébol relanza los dados flojos: los huecos y las cartas de 4 o menos
    const deben = t.primeras.includes('trebol') ? t.primeras.map((c, i) => (c === 'hueco' || (esCarta(c) && valeCarta(c) <= SE_RELANZA) ? i : -1)).filter(i => i >= 0) : [];
    if (JSON.stringify(deben) !== JSON.stringify(t.relanzados)) falla('el trébol no relanzó los dados correctos', { primeras: t.primeras, relanzados: t.relanzados });
    t.primeras.forEach((c, i) => { if (!deben.includes(i) && c !== t.finales[i]) falla('cambió un dado que no debía relanzarse', { primeras: t.primeras, finales: t.finales }); });
    const c = calcular(valen, palos, rangos);
    if (c.total !== t.cuenta.total) falla(`el total no cuadra: el juego dice ${t.cuenta.total} y el robot ${c.total}`, t.finales);
    if ((t.cuenta.jugada ? t.cuenta.jugada.nombre : '') !== c.nombre) falla(`la jugada no cuadra: el juego dice «${t.cuenta.jugada && t.cuenta.jugada.nombre}» y el robot «${c.nombre}»`, t.finales);
    resumen.relanzados += t.relanzados.length; resumen.dadosPorChoque[lado] += t.tipos.length;
    if (c.bono) resumen.jugadas[c.nombre] = (resumen.jugadas[c.nombre] || 0) + 1;
    return c;
  }
  function revisar(x) {
    if (x.que === 'gira' && x.lado === 'rival') {
      girosRival--; resumen.girosRival++;
      if (girosRival < 0) falla('la rival giró más veces de las que tiene');
      if (x.quedan !== girosRival) falla(`los giros de la rival no cuadran: el juego dice ${x.quedan} y el robot ${girosRival}`);
      if (x.ids.length < 2 || x.antes.some(c => !flojo(c))) falla('la rival giró menos de 2 dados o dados que no eran flojos', x.antes);
      if (giroRival) falla('la rival giró dos veces en el mismo choque');
      giroRival = x;
      return;
    }
    if (x.que === 'gira') {
      giros--; resumen.giros++; resumen.dadosGirados += x.ids.length; turnoConCambio = x.turno;
      if (giros < 0) falla(`hubo más giros de los ${m.giros} de la ronda`);
      if (x.quedan !== giros) falla(`los giros no cuadran: el juego dice ${x.quedan} y el robot ${giros}`);
      if (!x.ids.length || x.ids.length > 5) falla('giró una cantidad rara de dados', x.ids);
      x.ids.forEach((id, i) => {
        if (!antes.ids.includes(id)) falla('giró un dado que no estaba en mi mano');
        if (vistas.get(id) !== x.antes[i]) falla('el giro no partió de lo que mostraba el dado');
        if (!CARAS[tipoDe.get(id)].includes(x.despues[i])) falla(`al girar, un ${BASE_DE[tipoDe.get(id)]} sacó una cara que no tiene`, x.despues);
      });
      pendiente = x;
      return;
    }
    if (x.que === 'descarta') {
      descartes--; resumen.descartes++; resumen.dadosDescartados += x.ids.length; turnoConCambio = x.turno;
      if (descartes < 0) falla(`hubo más descartes de los ${m.descartes} de la ronda`);
      if (x.quedan !== descartes) falla(`los descartes no cuadran: el juego dice ${x.quedan} y el robot ${descartes}`);
      if (!x.ids.length || x.ids.length > 5) falla('descartó una cantidad rara de dados', x.ids);
      if (x.ids.some(id => !antes.ids.includes(id))) falla('descartó un dado que no estaba en mi mano');
      const debenLlegar = Math.min(x.ids.length, antes.saco.yo);
      if (x.llegan.length !== debenLlegar || x.caras.length !== debenLlegar) falla(`al descartar ${x.ids.length} dados debían llegar ${debenLlegar}`, x.llegan);
      if (x.llegan.some(id => x.ids.includes(id) || antes.ids.includes(id))) falla('al descartar llegó un dado que ya estaba en mi mano o que acababa de salir');
      if (new Set(x.llegan).size !== x.llegan.length) falla('al descartar llegó el mismo dado dos veces');
      if (fuera.turno !== x.turno) fuera = { turno: x.turno, ids: [], yo: 0, rival: 0 };
      if (x.llegan.some(id => fuera.ids.includes(id))) falla('volvió a la mano un dado descartado en este mismo turno');
      fuera.ids.push(...x.ids);
      for (const id of x.ids) fuera[antes.prestados.some(d => d.id === id && d.dueno === 'rival') ? 'rival' : 'yo']++;
      pendiente = x;
      return;
    }
    if (x.que !== 'choque') { falla('pasó algo que el robot no conoce', x.que); return; }
    resumen.choques++;
    if (JSON.stringify([...x.rival.ids].sort()) !== JSON.stringify([...(empujados[x.turno] || [])].sort())) falla('la rival no lanzó los dados que había empujado', { lanzo: x.rival.ids, empujo: empujados[x.turno] });
    const cY = revisarLado(x, 'yo'), cR = revisarLado(x, 'rival');
    escudos.yo += cY.escudos; escudos.rival += cR.escudos;
    const debeGanar = cY.total > cR.total ? 'yo' : cR.total > cY.total ? 'rival' : null;
    if (x.gana !== debeGanar) falla('ganó quien no debía', { gana: x.gana, yo: cY.total, rival: cR.total });
    if (x.premio !== antes.cinta[0] || JSON.stringify(x.cinta) !== JSON.stringify(antes.cinta)) falla('el premio del choque no es el que se veía en la cinta', { premio: x.premio, cinta: x.cinta, seVeia: antes.cinta });
    resumen.premios[x.premio]++;
    let robado = null;
    if (!debeGanar) { resumen.empates++; if (x.golpe || x.bloqueado || x.quemado || x.cura || x.robado) falla('hubo golpe, premio o poderes en un empate'); }
    else {
      const pierde = debeGanar === 'yo' ? 'rival' : 'yo', golpe = PREMIOS[x.premio] + ((debeGanar === 'yo' ? cY : cR).calavera ? 1 : 0);
      const pod = x[debeGanar].poderes;
      if (x.golpe !== golpe) falla(`el golpe debía ser de ${golpe}`, x.golpe);
      const quema = escudos[pierde] > 0 && pod.includes('fuego');
      if (x.quemado !== quema) falla(`el fuego ${quema ? 'debía quemar el escudo' : 'no debía quemar nada'}`);
      if (quema) { escudos[pierde]--; resumen.quemados++; }
      if (escudos[pierde] > 0 && !quema) { escudos[pierde]--; resumen.bloqueos++; if (!x.bloqueado) falla('el escudo no paró el golpe'); }
      else { vida[pierde] = Math.max(0, vida[pierde] - golpe); resumen.golpes[golpe]++; if (x.bloqueado) falla('paró un golpe sin tener escudo (o con el escudo quemado)'); }
      // si la ronda sigue: el dulce cura 1 (sin pasar de la vida con la que empezó la ronda) y el ladrón se lleva un dado de la otra mano
      const cura = vida[pierde] > 0 && pod.includes('dulce') && vida[debeGanar] < tope[debeGanar];
      if (!!x.cura !== cura) falla(`el dulce ${cura ? 'debía curar 1' : 'no debía curar'}`);
      if (cura) { vida[debeGanar]++; resumen.curas++; }
      const manoQuePierde = (pierde === 'yo' ? antes.ids : antes.secreto.map(d => d && d.id)).filter(id => id !== null && id !== undefined && !x[pierde].ids.includes(id));
      const roba = vida[pierde] > 0 && (pod.includes('ladron') || x.premio === 'ladron') && manoQuePierde.length > 0;
      if (!!x.robado !== roba) falla(`el ladrón ${roba ? 'debía robar un dado' : 'no debía robar'}`);
      if (roba && x.robado) {
        if (x.robado.por !== (pod.includes('ladron') ? 'dado' : 'premio')) falla('no cuadra si robó por el dado o por el premio');
        if (x.robado.por === 'premio') resumen.robosPorPremio++;
        if (!manoQuePierde.includes(x.robado.id) || x.robado.de !== pierde) falla('el ladrón se llevó un dado que no estaba en la otra mano');
        if (vistas.get(x.robado.id) !== x.robado.cara) falla('el dado robado cambió de cara al cambiar de mano');
        robado = { gana: debeGanar, pierde }; resumen.robos[debeGanar]++;
      }
    }
    if (x.vida.yo !== vida.yo || x.vida.rival !== vida.rival) falla('la vida no cuadra', { juego: x.vida, robot: vida });
    if (x.escudos.yo !== escudos.yo || x.escudos.rival !== escudos.rival) falla('los escudos no cuadran', { juego: x.escudos, robot: escudos });
    if (vida.yo > 0 && vida.rival > 0) {
      for (const [lado, mano] of [['yo', cuantos(antes.mano)], ['rival', cuantos(antes.secreto)]]) {
        const trasElChoque = mano - x[lado].tipos.length + (robado ? (robado.gana === lado ? 1 : -1) : 0);
        const debe = Math.min(ROBA, 5 - trasElChoque);
        if (!x.roban || x.roban[lado] !== debe) falla(`«${lado}» debía robar ${debe} dados`, { roban: x.roban, mano, lanzo: x[lado].tipos.length });
      }
      const d = x.cintaDespues || [];
      if (d.length !== VE_CINTA || d[0] !== x.cinta[1] || d[1] !== x.cinta[2] || !(d[2] in PREMIOS)) falla('la cinta no avanzó bien', { antes: x.cinta, despues: d });
      cintaEsperada = d;
    } else if (x.roban || x.cintaDespues) falla('se robaron dados o avanzó la cinta con la ronda terminada');
  }

  // ---------------------------------------------------------------- la tienda
  const tiendaAhora = () => page.evaluate(() => {
    const j = window.__juego, t = j.tienda();
    return { ofertas: t.ofertas, compras: t.compras, cambios: t.cambios, monedas: +document.getElementById('tiendaMonedas').textContent, boton: document.getElementById('sigRonda').textContent,
      cartas: [...document.querySelectorAll('#ofertas .carta[data-i]')].map(c => ({ i: +c.dataset.i, id: c.dataset.id, apagada: c.disabled })),
      daditos: [...document.querySelectorAll('#misDados .dadito')].map(d => +d.dataset.k), cambiar: !document.getElementById('otrasOfertas').disabled };
  });
  function revisarOfertas(t, donde) {
    const hay = t.ofertas.filter(Boolean);
    if (t.ofertas.length > EN_TIENDA || new Set(hay).size !== hay.length || hay.some(id => !(id in PRECIOS))) falla(`${donde}: las ofertas no son artículos distintos de la tienda`, t.ofertas);
    for (const id of hay) if (!sirve(m, id)) falla(`${donde}: se ofrece «${id}», que ya no me sirve de nada`, t.ofertas);
    if (t.monedas !== m.monedas) falla(`${donde}: la tienda dice que tengo ${t.monedas} monedas y el robot cuenta ${m.monedas}`);
    for (const c of t.cartas) { const debe = !(sirve(m, c.id) && m.monedas >= PRECIOS[c.id]); if (c.apagada !== debe) falla(`${donde}: «${c.id}» debía estar ${debe ? 'apagada' : 'encendida'} con ${m.monedas} monedas`); }
    if (JSON.stringify([...t.daditos].sort((a, b) => a - b)) !== JSON.stringify(m.dados.map(d => d.k).sort((a, b) => a - b))) falla(`${donde}: los dados que enseña la tienda no son los míos`, t.daditos);
    if (t.cambiar !== m.monedas >= OTRAS_OFERTAS) falla(`${donde}: el botón de cambiar las ofertas debía estar ${m.monedas >= OTRAS_OFERTAS ? 'encendido' : 'apagado'}`);
    if (t.boton !== `Ronda ${m.ronda} ›`) falla(`${donde}: el botón de seguir no dice la ronda que viene`, t.boton);
  }
  async function enLaTienda() {
    resumen.tiendas++;
    let t = await tiendaAhora();
    revisarOfertas(t, 'al abrir la tienda');
    if (t.ofertas.length !== EN_TIENDA) falla(`la tienda debía abrir con ${EN_TIENDA} ofertas`, t.ofertas);
    if (m.dados.some(d => huecos(d) > 0) && !(t.ofertas[0] || '').startsWith('cara-')) falla('quedando huecos, la primera oferta debía ser una cara de habilidad', t.ofertas);
    for (let paso = 0; paso < 8; paso++) {
      const pueden = t.cartas.filter(c => !c.apagada);
      const r = Math.random();
      if (r < 0.14 && m.monedas >= OTRAS_OFERTAS) {      // cambia las ofertas: cuesta 1 moneda y salen otras cuatro
        await page.click('#otrasOfertas'); m.monedas -= OTRAS_OFERTAS; resumen.cambiosDeOfertas++; resumen.monedasGastadas += OTRAS_OFERTAS;
        t = await tiendaAhora(); revisarOfertas(t, 'tras cambiar las ofertas');
        if (t.ofertas.filter(Boolean).length !== Math.min(EN_TIENDA, Object.keys(PRECIOS).filter(id => sirve(m, id)).length)) falla('tras cambiar, no salieron cuatro ofertas nuevas', t.ofertas);
        continue;
      }
      if (!pueden.length || r > 0.9) break;
      const c = pueden[Math.floor(Math.random() * pueden.length)], que = pide(c.id);
      let k = null;
      if (que) {
        const validos = m.dados.filter(d => (que === 'hueco' ? huecos(d) > 0 : true)).map(d => d.k), malos = m.dados.map(d => d.k).filter(x => !validos.includes(x));
        await page.click(`#ofertas .carta[data-i="${c.i}"]`);
        if (malos.length && Math.random() < 0.5) {       // tocar un dado que no sirve no compra nada
          await page.click(`#misDados .dadito[data-k="${malos[Math.floor(Math.random() * malos.length)]}"]`, { force: true });
          const sigue = await tiendaAhora();
          if (sigue.monedas !== m.monedas || sigue.ofertas[c.i] !== c.id) falla(`«${c.id}» se compró sobre un dado que no servía`);
        }
        k = validos[Math.floor(Math.random() * validos.length)];
        await page.click(`#misDados .dadito[data-k="${k}"]`);
      } else await page.click(`#ofertas .carta[data-i="${c.i}"]`);
      aplicar(m, c.id, k); resumen.compras[c.id] = (resumen.compras[c.id] || 0) + 1; resumen.monedasGastadas += PRECIOS[c.id];
      await cuadraLaPartida(`tras comprar «${c.id}»`);
      t = await tiendaAhora();
      if (t.ofertas[c.i] !== null) falla(`«${c.id}» seguía en oferta después de comprarlo`, t.ofertas);
      revisarOfertas(t, `tras comprar «${c.id}»`);
    }
    await page.click('#sigRonda');
  }

  // ---------------------------------------------------------------- a jugar
  if (!directo) await porElMenu();
  const mejorGrupo = e => {                       // lo que lanzaría alguien con cabeza: el grupo de 1 a 3 dados que más suma
    const is = e.mano.map((t, i) => (t ? i : -1)).filter(i => i >= 0), grupos = [];
    for (let a = 0; a < is.length; a++) { grupos.push([is[a]]); for (let b = a + 1; b < is.length; b++) { grupos.push([is[a], is[b]]); for (let c = b + 1; c < is.length; c++) grupos.push([is[a], is[b], is[c]]); } }
    const vale = g => { const v = valer(g.map(i => PALO_DE[e.mano[i]]), g.map(i => e.caras[i]), g.map(i => (i === e.marcado ? 1 : 0)), 8); return calcular(v.vale, v.palo, v.rango).total + g.filter(i => e.caras[i] === 'escudo').length * 4 + g.length * 0.1; };
    return grupos.sort((x, y) => vale(y) - vale(x))[0];
  };
  let rondaEmpezada = '', salio = false;
  while (resumen.partidas < +partidas) {
    await page.waitForFunction(prev => {
      const j = window.__juego, s = j.st;
      return ['elige', 'fin'].includes(s.fase) && [s.fase, s.turno, j.historia.length].join('|') !== prev;
    }, firma, { timeout: 180000 });
    let e = await estado();
    firma = firmaDe(e);
    if (e.fase === 'elige' && e.turno === 1 && !e.historia.some(x => x.que === 'choque') && rondaEmpezada !== `${resumen.partidas}-${m.ronda}`) {
      rondaEmpezada = `${resumen.partidas}-${m.ronda}`;
      await empiezaLaRonda(e);
      // una vez por sesión: salir al menú desde la pausa y continuar (la ronda vuelve a empezar, con todo igual)
      if (!directo && !salio && m.ronda >= 2) { salio = true; m.escudo = miEscudo; await salirYContinuar(); e = await estado(); firma = firmaDe(e); await empiezaLaRonda(e); resumen.rondas--; }
    }
    for (; vistos < e.historia.length; vistos++) revisar(e.historia[vistos]);
    if (e.descartes !== descartes) falla(`el contador de descartes no cuadra: el juego dice ${e.descartes} y el robot ${descartes}`);
    if (e.giros !== giros) falla(`el contador de giros no cuadra: el juego dice ${e.giros} y el robot ${giros}`);
    if (pendiente && e.fase === 'elige') {
      if (pendiente.que === 'gira') {
        if (JSON.stringify(e.ids) !== JSON.stringify(antes.ids)) falla('al girar cambió algún dado de sitio o de mano', { antes: antes.ids, ahora: e.ids });
        e.ids.forEach((id, i) => {
          if (id === null) return;
          const k = pendiente.ids.indexOf(id), debe = k >= 0 ? pendiente.despues[k] : vistas.get(id);
          if (e.caras[i] !== debe) falla('tras girar, un dado no muestra lo que debe', { id, muestra: e.caras[i], debe });
        });
      } else {
        if (pendiente.ids.some(id => e.ids.includes(id))) falla('sigue en mi mano un dado descartado', { descartados: pendiente.ids, mano: e.ids });
        pendiente.llegan.forEach((id, k) => {
          const i = e.ids.indexOf(id);
          if (i < 0) { falla('no está en mi mano un dado que llegó al descartar', { id, mano: e.ids }); return; }
          if (e.caras[i] !== pendiente.caras[k]) falla('un dado que llegó al descartar no muestra lo que dijo el servidor', { id, muestra: e.caras[i], debe: pendiente.caras[k] });
        });
        e.ids.forEach((id, i) => { if (id !== null && !pendiente.llegan.includes(id) && e.caras[i] !== vistas.get(id)) falla('al descartar cambió un dado que se quedaba', { id, muestra: e.caras[i], debe: vistas.get(id) }); });
        if (cuantos(e.ids) !== cuantos(antes.ids) - pendiente.ids.length + pendiente.llegan.length) falla('tras descartar, la mano no tiene los dados que debe', { antes: antes.ids, ahora: e.ids });
      }
      pendiente = null;
    }
    if (e.fase === 'elige') {
      mirar(e);
      antes = e;
      if (+pausa) await page.waitForTimeout(+pausa);
      const llenas = e.mano.map((t, i) => (t ? i : -1)).filter(i => i >= 0);
      const tocar = is => page.evaluate(x => x.forEach(i => window.__juego.tocar(i)), is);
      const soltar = () => page.evaluate(() => { const j = window.__juego; [...j.sel].forEach(d => j.tocar(d.ranura)); });
      // a veces gira o descarta: elige de 1 a 5 dados (los flojos, si juega con cabeza) y pulsa el botón; después sigue decidiendo
      const conCabeza = Math.random() < +listo, flojos = llenas.filter(i => flojo(e.caras[i]));
      const r = Math.random(), quiere = conCabeza ? (flojos.length >= 2 && e.giros > 0 ? 'girar' : flojos.length >= 2 && e.descartes > 0 && e.saco.yo > 0 ? 'descartar' : '') : r < 0.28 ? 'girar' : r < 0.52 ? 'descartar' : '';
      if (quiere || !e.giros || !e.descartes) {
        const cuales = conCabeza && flojos.length ? flojos : [...llenas].sort(() => Math.random() - 0.5).slice(0, 1 + Math.floor(Math.random() * llenas.length));
        await tocar(cuales);
        const b = await page.evaluate(() => ({ girar: !document.getElementById('girar').disabled, descartar: !document.getElementById('descartar').disabled, lanzar: !document.getElementById('lanzar').disabled }));
        if (b.girar !== e.giros > 0) falla(`el botón «Girar» debía estar ${e.giros > 0 ? 'activo' : 'apagado'}`);
        if (b.descartar !== (e.descartes > 0 && e.saco.yo > 0)) falla(`el botón «Descartar» debía estar ${e.descartes > 0 && e.saco.yo > 0 ? 'activo' : 'apagado'}`);
        if (b.lanzar !== cuales.length <= MAX_TIRO) falla(`con ${cuales.length} dados elegidos, «Lanzar» debía estar ${cuales.length <= MAX_TIRO ? 'activo' : 'apagado'}`);
        if (quiere && b[quiere]) { await page.click('#' + quiere); continue; }
        await soltar();
      }
      const n = Math.min(llenas.length, 1 + Math.floor(Math.random() * MAX_TIRO));
      await tocar(conCabeza ? mejorGrupo(e) : [...llenas].sort(() => Math.random() - 0.5).slice(0, n));
      await page.click('#lanzar');
    } else {
      // la ronda terminó: alguien se quedó sin vida
      if (vida.yo > 0 && vida.rival > 0) falla('la ronda terminó sin que nadie se quedara sin vida', e.vida);
      if (vida.yo <= 0 && vida.rival <= 0) falla('los dos se quedaron sin vida a la vez');
      if (e.vida.yo !== vida.yo || e.vida.rival !== vida.rival) falla('la vida final de la ronda no cuadra', { juego: e.vida, robot: vida });
      resumen.choquesPorRonda.push(e.turno);
      const gane = vida.yo > vida.rival;
      if (gane && m.ronda < RONDAS) {             // gané la ronda: cobro y paso por la tienda
        resumen.rondasGanadas++;
        const premio = POR_RONDA + POR_CORAZON * vida.yo;
        m.monedas += premio; m.ronda++; resumen.monedasGanadas += premio;
        await page.waitForFunction(() => window.__juego.enTienda(), null, { timeout: 30000 });
        await cuadraLaPartida('al abrir la tienda');
        await enLaTienda();
        firma = '';
        await page.waitForFunction(() => window.__juego.st.fase === 'elige' && window.__juego.st.turno === 1 && window.__juego.historia.every(x => x.que !== 'choque'), null, { timeout: 60000 });
        continue;
      }
      await page.waitForFunction(() => !document.getElementById('fin').hidden, null, { timeout: 30000 });
      const f = await estado();
      const debe = gane ? `¡Ganaste! · ${RONDAS} de ${RONDAS}` : `Perdiste · Ronda ${m.ronda} de ${RONDAS}`;
      if (!f.fin.startsWith(debe)) falla(`el cartel final debía decir «${debe}»`, f.fin);
      if (await J(() => !!window.__juego.guardado())) falla('quedó una partida guardada después de terminarla');
      const record = await J(() => window.__juego.record());
      if (!record || (!gane && !record.gano && record.ronda < m.ronda)) falla('el récord no apuntó hasta dónde llegué', record);
      if (gane) resumen.rondasGanadas++;
      resumen[gane ? 'gano' : 'perdi']++; resumen.duraciones.push(f.duro); resumen.hastaLaRonda.push(gane ? RONDAS + 1 : m.ronda);
      resumen.partidas++;
      console.log(`partida ${resumen.partidas}: ${f.fin}`);
      if (resumen.partidas >= +partidas) break;
      m = nuevaPartida(); directo = false;
      await page.click('#otraVez');
      firma = '';
      await page.waitForFunction(() => window.__juego.st.fase === 'elige' && window.__juego.st.turno === 1 && window.__juego.corrida().ronda === 1 && window.__juego.historia.every(x => x.que !== 'choque'), null, { timeout: 60000 });
    }
  }
  // ---------------------------------------------------------------- el sonido: lo que pidió el juego
  const son = await J(() => ({ estado: window.__juego.sonido.estado(), cuenta: window.__juego.sonido.cuenta(), todos: window.__juego.sonido.efectos() }));
  const debenSonar = ['elegir', 'llega', 'lanzar', 'dado', 'cuenta', 'golpe', 'corazon', 'habla', 'ronda', 'empuja', 'vuela', 'cinta'];
  if (resumen.tiendas) debenSonar.push('rondaGanada', 'moneda', 'abrir', 'toque');
  if (resumen.perdi) debenSonar.push('perder', 'pierde');
  if (resumen.gano) debenSonar.push('victoria');
  if (Object.keys(resumen.jugadas).length) debenSonar.push('jugada');
  if (resumen.bloqueos) debenSonar.push('bloqueo');
  if (resumen.giros || resumen.girosRival) debenSonar.push('girar');
  if (resumen.descartes) debenSonar.push('descartar');
  for (const n of debenSonar) if (!son.cuenta[n]) falla(`pasó algo que debía sonar («${n}») y el juego no pidió ese efecto`);
  if (!son.estado.despierto) falla('el sonido no llegó a despertar', son.estado);
  const media = a => (a.length ? (a.reduce((s, x) => s + x, 0) / a.length).toFixed(1) : '–');
  console.log(JSON.stringify({ ...resumen, mediaChoquesPorRonda: media(resumen.choquesPorRonda), mediaSegundos: media(resumen.duraciones),
    dadosPorChoque: { yo: +(resumen.dadosPorChoque.yo / Math.max(1, resumen.choques)).toFixed(2), rival: +(resumen.dadosPorChoque.rival / Math.max(1, resumen.choques)).toFixed(2) } }));
  console.log('sonido:', JSON.stringify(son.estado), '· efectos pedidos:', JSON.stringify(son.cuenta));
  console.log('efectos que no hicieron falta en esta prueba:', son.todos.filter(n => !son.cuenta[n]).join(', ') || 'ninguno');
  console.log(fallos.length ? `FALLOS: ${fallos.length}` : `Sin fallos en ${resumen.partidas} partidas, ${resumen.rondas} rondas, ${resumen.choques} choques y ${resumen.tiendas} tiendas.`);
  await browser.close();
  process.exit(fallos.length ? 1 : 0);
})();
