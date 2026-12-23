// Mesa de dados 3D · prueba jugable de «Choque a la vez» con LA CINTA de premios y LOS DADOS DE PÓKER.
// La baraja son 12 dados, 3 de cada palo: entre todos tienen las 52 cartas (A, 2 al 10, J, Q y K) y 20 caras de habilidad
// (escudo, trébol, estrella, calavera y comodín). J, Q y K valen 10; la A vale 11. Se suma lo que valen los dados y las
// jugadas dan puntos extra: par +2, color +6, escalera +8, trío +10 y escalera de color +20.
// Antes de la partida eliges 3 dados especiales entre 5 que se te ofrecen: van a tu saco con los 12 de la baraja.
// Cada jugador empieza con 5 de vida y una mano de 5 dados; el resto espera en su saco.
// Los dados de la mano YA muestran lo que valen (sale al azar cuando llegan) y se lanzan con ese mismo resultado.
// Si no te gustan: «Girar» los lanza otra vez en tu mano y «Descartar» los saca y trae otros del saco (2 usos de cada uno).
// Cada choque:
//   0. Vuelven al saco los dados usados y los descartados, y llegan 2 dados a cada mano.
//      La cinta: el choque se juega por un premio que está a la vista (golpe, golpe doble o ladrón), y se ven los dos que vienen.
//   1. La rival elige primero, a escondidas: empuja sus dados tapados y ya no los cambia. Se ve cuántos son y CUÁLES son
//      (por su color y su marca), pero no lo que marcan.
//   2. Tú eliges de 1 a 3 dados de tu mano.
//   3. Los dos lanzan a la vez. Primero las sumas: lo que valen los dados + la jugada y, con estrella, ×2.
//   4. Luego el golpe: quien saca menos pierde la vida que diga el premio (1, o 2 con el golpe doble), y 1 más si quien gana
//      tiene una calavera. Un escudo guardado para el golpe entero. Con el premio ladrón, quien gana roba además un dado.
// Habilidad de Imo (Lag): en cada choque, un dado de tu mano queda marcado con «−1» y vale 1 menos si lo lanzas.
// Imo, en esta prueba «más difícil»: empieza con un escudo, también gira sus dados (2 veces) y mira la cinta para decidir.
// Dados especiales: el espejo copia lo más alto del rival; el rayo del crítico vale 20; y, si ganas el choque con ellos
// en la mesa, el fuego quema el escudo del rival, el dulce te cura 1 y el ladrón le roba un dado de la mano (lo lanzas una vez).
//
// POCO TEXTO (Edgar, 23/12/2026): «el juego debe entenderse por sí solo… todo debe ser más visual que texto». En la pantalla
// de juego no hay párrafos: lo que pasa lo cuentan los dados (se suman, se voltean, vuelan). Solo quedan nombres cortos.
import { puedeDibujar3D } from './compat.js';
import { crearPantalla } from './pantalla.js';
import { crearEscena, MESA, CALIDADES } from './escena.js';
import { TIPOS, texturaDado, texturaTapa, planearTiro, caraArriba, orientacionFinal, apoyo } from './dados.js';
import { IMO, crearRival } from './rival.js';
import { ASPECTOS, ORDEN_ASPECTOS } from './aspectos.js';
import { DADOS, JUGADAS, HABILIDADES, HABILIDADES_DE_CARA, PREMIOS, PALOS, VE_CINTA, SACO_BASE, DADOS_CON_PODER, OFRECE, ELIGE, VIDA, MANO, MAX_TIRO, GIROS, DESCARTES, ROBA, RAYO, COMODIN_SOLO, SE_RELANZA, esNumero, valorDe, sitios, contar, cartas, paloDe, aRelanzar, decir, emblema, golpe as cuantoGolpea } from './reglas.js';
import { svgIcono } from './iconos.js';
import { sortear, chocar, elegir as alAzar, mezclar, premio as premioAlAzar, ofrecer } from './servidor-de-prueba.js';
import { MANIQUI } from './maniqui.js';

const $ = id => document.getElementById(id);
// ?vel=4 hace que todo vaya 4 veces más rápido. Solo lo usan las pruebas automáticas, para jugar muchas partidas.
const VEL = Math.max(0.25, +new URLSearchParams(location.search).get('vel') || 1);
const espera = ms => new Promise(r => setTimeout(r, ms / VEL));
const dura = ms => ms / VEL;
const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;      // quien pide menos movimiento no ve temblores ni destellos
const lista = a => (a.length > 1 ? a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1] : String(a.length ? a[0] : 'nada'));
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const barajar = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const marcaHtml = cara => (esNumero(cara) ? String(cara) : cara === 'nada' ? '–' : svgIcono(cara));
// Mi saco: los 12 dados de la baraja (SACO_BASE) y los 3 dados especiales que elijo antes de la partida.
// En la primera partida mis 3 elegidos salen en la primera mano, para verlos enseguida.

async function arrancar() {
  const pantalla = crearPantalla($('juego'));
  if (!puedeDibujar3D()) { $('sin3d').hidden = false; return; }
  await Promise.race([document.fonts.load('900 80px Poppins'), espera(1500)]).catch(() => {});

  // Solo para sacar capturas de una jugada concreta (en el juego normal no se usa nada de esto):
  //   ?limpio=1               esconde los datos de la prueba
  //   ?mano=picas1,espejo,…   el orden de mi saco (los 5 primeros son mi mano); ?rival=… el de Imo
  //   ?caras=5.k.2.c.e-2.3.q.c.s   lo que muestran las dos primeras manos: la mía y, tras el guion, la de Imo
  //                           (un número; a, j, q, k = esas cartas; c = calavera, e = estrella, t = trébol, s = escudo,
  //                           w = comodín, n = nada, m = espejo, r = rayo)
  //   ?re=6.6-4               lo que sale al relanzar por el trébol (mis dados y los de Imo)
  //   ?giro=6.k               lo que sale la primera vez que giro dados; ?llegan=5.a  lo que muestran los dados que llegan en mi primer descarte
  //   ?lag=2                  qué hueco de mi mano marca Imo en el primer choque (de 0 a 4)
  //   ?imo=2                  cuántos dados lanza Imo en el primer choque (los primeros de su mano)
  //   ?vida=3-5  ?escudos=0-1 con cuánta vida y cuántos escudos empieza cada uno la primera partida (yo-rival)
  //   ?dados=espejo,ladron,dulce   mis 3 dados con poder, sin pasar por la pantalla de elegir; ?oferta=…  los 5 que se ofrecen
  //   ?cinta=doble,golpe,ladron    los premios de la cinta en la primera partida, en orden
  const consulta = new URLSearchParams(location.search);
  $('juego').classList.toggle('limpio', consulta.has('limpio'));
  const LETRA = { c: 'calavera', e: 'estrella', t: 'trebol', s: 'escudo', n: 'nada', m: 'espejo', r: 'rayo', w: 'comodin', a: 'A', j: 'J', q: 'Q', k: 'K' };
  const leer = s => (s || '').split('.').filter(Boolean).map(p => LETRA[p] || +p);
  const porLado = clave => { const [a, b] = (consulta.get(clave) || '').split('-'); return { yo: leer(a), rival: leer(b) }; };
  const guion = { caras: porLado('caras'), re: porLado('re'), giro: leer(consulta.get('giro')), llegan: leer(consulta.get('llegan')), lag: consulta.get('lag'), imo: +consulta.get('imo') || 0, vida: porLado('vida'), escudos: porLado('escudos'), cinta: (consulta.get('cinta') || '').split(',').filter(x => PREMIOS[x]), nCinta: 0, usado: {} };
  const pedido = clave => (consulta.get(clave) || '').split(',').filter(t => DADOS[t]);
  const unaVez = clave => (guion.usado[clave] ? false : (guion.usado[clave] = true));

  // Para comprobar el lienzo de pantalla completa (ver guia-personaje/): en lugar de Imo se pone un maniquí de medidas.
  //   ?pose=reposo | apoyada | golpea | codos…   el maniquí en esa postura (las de js/maniqui.js), con su capa «encima» de la mesa
  //   ?plantilla=1                               el maniquí en reposo y, sobre la mesa, la cuadrícula de la plantilla
  // En la página publicada no pasan los «?»: ahí se usa #maniqui-apoyada (o cualquier otra postura), #plantilla
  // o el botón de prueba «Rival».
  const arteImo = IMO.arte, almohadilla = location.hash.slice(1), conLineas = consulta.has('plantilla') || almohadilla === 'plantilla';
  const arteManiqui = (cual, lineas) => {
    const p = { src: `arte/maniqui-${cual}-detras.png`, lienzo: true, encima: lineas ? 'arte/plantilla-lineas.png' : MANIQUI[cual].encima ? `arte/maniqui-${cual}-encima.png` : null, cabeza: MANIQUI[cual].etiqueta };
    return { animada: p, quieta: p, ojos: p, gana: p };
  };
  let pose = conLineas ? 'reposo' : consulta.get('pose') || (almohadilla.startsWith('maniqui-') ? almohadilla.slice(8) : '');
  if (!MANIQUI[pose]) pose = '';
  if (pose) IMO.arte = arteManiqui(pose, conLineas);
  const mundo = crearEscena($('lienzo'), $('fondo'), { nombreRival: IMO.nombre });
  const T = mundo.T;
  const rival = crearRival(IMO, { capa: $('capaRival'), img: $('rivalImg'), globo: $('globo'), emote: $('emote'), gota: $('gota'), capaEncima: $('capaRivalEncima'), imgEncima: $('rivalEncimaImg') });

  // --- los dados: un material por tipo y por dueño ---
  const materiales = { yo: {}, rival: {} };
  for (const id in DADOS) for (const lado in materiales) materiales[lado][id] = new T.MeshStandardMaterial({ roughness: 0.36, metalness: 0 });
  const matMisterio = new T.MeshStandardMaterial({ roughness: 0.4, metalness: 0, map: texturaDado(TIPOS.misterio, '#EA5BA6', '#ffffff') });
  // La tapa de un dado que la rival ya empujó: del color de ese dado y con su marca. Se ve cuál es, no lo que marca.
  const tapasDeTipo = {};
  function tapaDe(tipo) {
    if (!tapasDeTipo[tipo]) {
      const color = DADOS[tipo].colorRival || DADOS[tipo].color || ASPECTOS[ORDEN_ASPECTOS[iAspecto]].dadoRival;
      tapasDeTipo[tipo] = new T.MeshStandardMaterial({ roughness: 0.4, metalness: 0, map: texturaTapa(color.cuerpo, color.tinta, emblema(tipo)) });
    }
    return tapasDeTipo[tipo];
  }
  let serie = 0;
  function crearDado(lado, tipo) {
    const malla = new T.Mesh(TIPOS[tipo].geometria, materiales[lado][tipo]);
    malla.castShadow = true; malla.visible = false; mundo.escena.add(malla);
    return posar({ id: ++serie, lado, tipo, def: TIPOS[tipo], regla: DADOS[tipo], malla, ranura: -1, cara: DADOS[tipo].muestra, menos: 0, oculto: false });
  }
  // Cómo descansa un dado en la mano: con la cara que le tocó hacia arriba.
  function posar(d) { d.q = orientacionFinal(d.def, d.cara); d.y0 = apoyo(d.def, d.q); return d; }

  // --- el aspecto de la mesa: cada rival trae la suya; para probar se cambia con el botón o con #ramen, #cafe, #arcade o #prueba ---
  const pedidoPorDireccion = ORDEN_ASPECTOS.indexOf(location.hash.slice(1));
  let iAspecto = pedidoPorDireccion >= 0 ? pedidoPorDireccion : Math.max(0, ORDEN_ASPECTOS.indexOf(IMO.mesa));
  function ponerAspecto() {
    const a = ASPECTOS[ORDEN_ASPECTOS[iAspecto]];
    mundo.ponerAspecto(a);
    for (const [lado, deLaMesa] of [['yo', a.dado], ['rival', a.dadoRival]]) for (const id in DADOS) {
      const m = materiales[lado][id], color = (lado === 'rival' && DADOS[id].colorRival) || DADOS[id].color || deLaMesa;     // las cartas y los especiales tienen su propio color
      if (m.map) m.map.dispose();
      m.map = texturaDado(TIPOS[id], color.cuerpo, color.tinta); m.needsUpdate = true;
    }
    for (const [id, m] of Object.entries(tapasDeTipo)) if (!DADOS[id].color) { m.map.dispose(); m.map = texturaTapa(a.dadoRival.cuerpo, a.dadoRival.tinta, emblema(id)); m.needsUpdate = true; }
    $('aspecto').textContent = `Aspecto: ${a.nombre}`;
    $('juego').dataset.aspecto = ORDEN_ASPECTOS[iAspecto];
  }
  $('aspecto').addEventListener('click', () => { iAspecto = (iAspecto + 1) % ORDEN_ASPECTOS.length; ponerAspecto(); });
  // Botón de prueba «Rival»: cambia a Imo por el maniquí de medidas, postura por postura. Va dibujado en el lienzo de
  // pantalla completa, con sus dos capas (detrás y encima de la mesa).
  const RIVALES = ['', ...Object.keys(MANIQUI)];
  const pintarQuien = () => { const i = RIVALES.indexOf(pose); $('quien').textContent = i > 0 ? `Rival: maniquí ${i}/${RIVALES.length - 1}` : `Rival: ${IMO.nombre}`; };
  $('quien').addEventListener('click', () => {
    pose = RIVALES[(RIVALES.indexOf(pose) + 1) % RIVALES.length]; pintarQuien();
    rival.ponerArte(pose ? arteManiqui(pose) : arteImo).then(colocar);
    if (pose) ayuda(`Maniquí de medidas · ${MANIQUI[pose].titulo}`);
  });
  pintarQuien();

  // --- calidad: empieza alta y baja sola si el teléfono va justo ---
  const pedida = consulta.get('calidad');
  let nivel = 0, automatica = true;
  try { const g = localStorage.getItem('mesa3d-calidad'); if (g !== null) { nivel = +g; automatica = false; } } catch (e) {}
  if (pedida !== null) { nivel = +pedida; automatica = false; }
  nivel = Math.max(0, Math.min(CALIDADES.length - 1, nivel | 0));
  mundo.ponerCalidad(CALIDADES[nivel]);

  // --- letreros fijos: corazones, escudos, los símbolos de los botones y la hoja de «Reglas» ---
  for (const id of ['vidaYo', 'vidaRival']) $(id).innerHTML = svgIcono('corazon').repeat(VIDA);
  for (const id of ['escudoYo', 'escudoRival']) $(id).innerHTML = svgIcono('escudo') + '<span></span>';
  for (const [id, icono] of [['sacoYo', 'saco'], ['sacoRival', 'saco'], ['suGiro', 'giro']]) $(id).insertAdjacentHTML('afterbegin', svgIcono(icono));
  for (const [id, icono] of [['girar', 'giro'], ['descartar', 'cambio']]) $(id).firstElementChild.insertAdjacentHTML('afterbegin', svgIcono(icono));
  const habilidad = HABILIDADES[IMO.habilidad] || null;
  $('suHabilidad').hidden = !habilidad;
  if (habilidad) $('suHabilidad').textContent = `${habilidad.nombre} ${habilidad.marca || ''}`.trim();
  $('suNivel').textContent = IMO.nivel; $('suGiro').hidden = !IMO.giros;
  // Un premio de la cinta se dibuja con los corazones que quita y, si además roba un dado, con el antifaz del ladrón.
  const marcaPremio = id => `${PREMIOS[id].roba ? svgIcono('ladron', 'icono antifaz') : ''}<span class="menos">−</span>${svgIcono('corazon').repeat(PREMIOS[id].golpe)}`;
  const fichaPremio = id => `<span class="premio ${id}">${marcaPremio(id)}</span>`;
  // Un dado especial en una tarjeta: su nombre sin «Dado», y sus caras en fila.
  const nombreCorto = d => { const n = d.nombre.replace('Dado ', ''); return n[0].toUpperCase() + n.slice(1); };
  const carasDe = d => [...new Set(d.caras)].sort((a, b) => (typeof a === 'number' ? a : 99) - (typeof b === 'number' ? b : 99)).map(x => `<i>${marcaHtml(x)}</i>`).join('');
  // La hoja de reglas casi no tiene frases: cada regla es un dibujo (la carta, el símbolo, el premio) y tres o cuatro palabras.
  const naipe = (carta, palo) => `<i class="naipe"${palo ? ` style="color:${PALOS[palo].tinta}"` : ''}>${carta}${palo ? svgIcono(PALOS[palo].icono) : ''}</i>`;
  const ficha = (marca, fondo = '#FAF6F0', tinta = '#18244f') => `<span class="ficha" style="background:${fondo};color:${tinta}">${marca}</span>`;
  const fila = (marca, texto, extra = '', clase = '') => `<li class="dado${clase ? ' ' + clase : ''}">${marca}<span>${texto}</span>${extra ? `<em>${extra}</em>` : ''}</li>`;
  const EJEMPLO = {
    par: [[7, 'picas'], [7, 'corazones']], color: [[2, 'corazones'], [9, 'corazones'], ['K', 'corazones']], escalera: [[4, 'picas'], [5, 'corazones'], [6, 'diamantes']],
    trio: [[9, 'picas'], [9, 'corazones'], [9, 'diamantes']], escaleraColor: [['J', 'picas'], ['Q', 'picas'], ['K', 'picas']],
  };
  $('listaChoque').innerHTML = fila(ficha('?', '#EA5BA6', '#fff'), `${IMO.nombre} elige primero, tapada`) + fila(ficha(MAX_TIRO), `Lanza hasta ${MAX_TIRO} dados`) + fila(ficha('+'), 'Gana la suma más alta')
    + (habilidad ? fila(ficha(habilidad.marca, '#7a2f9e', '#fff'), `<b>${habilidad.nombre}.</b> ${habilidad.breve}`) : '');
  $('listaPremios').innerHTML = Object.entries(PREMIOS).map(([id, pr]) => fila(fichaPremio(id), pr.breve, '', 'con-premio')).join('');
  $('listaValores').innerHTML = `<li class="valen"><span>${naipe(2)}–${naipe(10)} <b>= su número</b></span><span>${naipe('J')}${naipe('Q')}${naipe('K')} <b>= 10</b></span><span>${naipe('A')} <b>= 11</b></span></li>`;
  $('listaJugadas').innerHTML = JUGADAS.filter(j => j.dados <= MAX_TIRO).reverse().map(j => `<li class="jugada"><span class="ejemplo">${EJEMPLO[j.id].map(([c, palo]) => naipe(c, palo)).join('')}</span><b>${j.nombre}</b><em>+${j.bono}</em></li>`).join('');
  $('listaDados').innerHTML = Object.entries(HABILIDADES_DE_CARA).map(([id, h]) => fila(ficha(svgIcono(id), '#FAF6F0', h.tinta), `<b>${h.nombre}.</b> ${h.breve}`)).join('');
  $('listaCambios').innerHTML = fila(ficha(svgIcono('giro')), '<b>Girar.</b> Lanza otra vez', '×' + GIROS) + fila(ficha(svgIcono('cambio')), '<b>Descartar.</b> Trae otros dados', '×' + DESCARTES)
    + fila(ficha(svgIcono('saco')), `Cada turno llegan ${ROBA} dados`);
  $('listaPoder').innerHTML = DADOS_CON_PODER.map(id => {
    const d = DADOS[id], c = d.color;
    return `<li class="poder">${ficha(marcaHtml(d.icono || d.muestra), c.cuerpo, c.tinta)}<b>${nombreCorto(d)}</b><span class="caras" style="background:${c.cuerpo};color:${c.tinta}">${carasDe(d)}</span><span class="hace">${d.breve}</span></li>`;
  }).join('');
  // Los botones de la prueba (calidad, rival y aspecto) van plegados detrás de un botón de tres puntos, para que no estorben.
  $('verPruebas').addEventListener('click', () => $('verPruebas').setAttribute('aria-expanded', String($('pruebas').classList.toggle('abierta'))));
  // La hoja de reglas tiene dos páginas: cómo se juega (con la baraja y las jugadas) y los dados especiales.
  const hojaDeReglas = dos => { $('reglas1').hidden = dos; $('reglas2').hidden = !dos; $('otraHoja').textContent = dos ? '‹ Cómo se juega' : 'Dados especiales ›'; };
  $('como').addEventListener('click', () => { hojaDeReglas(false); $('reglas').hidden = false; });
  $('otraHoja').addEventListener('click', () => hojaDeReglas($('reglas2').hidden));
  $('cerrarReglas').addEventListener('click', () => { $('reglas').hidden = true; });

  // --- cosas de la pantalla que siguen a un punto de la mesa ---
  // La línea del choque: mis dados caen a la izquierda del centro y los de la rival a la derecha; los totales, en medio.
  // En pantallas menos anchas los dados se juntan un poco para que quepan 5 por lado.
  const PRIMERO = 0.45, paso = () => Math.max(0.224, Math.min(0.235, (mundo.mitadVisible(0.22, MESA.fila) - 0.13 - PRIMERO) / 4));
  const ANCLA = { yo: { x: -0.19, y: 0.02, z: MESA.fila }, rival: { x: 0.19, y: 0.02, z: MESA.fila } };
  const marcas = { totalYo: null, totalRival: null, detalleYo: ANCLA.yo, detalleRival: ANCLA.rival, choque: null, dedoMano: null };
  const etiquetas = [];                        // lo que vale cada dado lanzado, el «?» de mis dados ocultos y el «−1» de la rival
  function colocar() {
    const e = pantalla.est;
    mundo.ajustar(e.w, e.h);
    rival.colocar(mundo.aPantalla(0, 0.035, MESA.borde).y, e.h, Math.tan(19 * Math.PI / 180) / Math.tan(mundo.camara.fov * Math.PI / 360));
    const poner = (el, p) => { const s = mundo.aPantalla(p.x, p.y, p.z); el.style.left = s.x + 'px'; el.style.top = s.y + 'px'; };
    for (const [id, p] of Object.entries(marcas)) if (p) poner($(id), p);
    for (const t of etiquetas) poner(t.el, t.p);
    // la cinta, sobre el botón: tan ancha como quepa sin tapar el tercer dado que lance la rival
    const libre = (e.w - mundo.aPantalla(PRIMERO + 2 * paso() + 0.14, 0.02, MESA.fila).x) / (e.h / 100) - 4.5;
    $('cinta').style.setProperty('--ancho', Math.max(15.5, Math.min(40, libre)).toFixed(1)); $('cinta').classList.toggle('corta', libre < 31);
  }
  pantalla.alCambiar(colocar);
  ponerAspecto();
  if (pantalla.est.girado) { $('gira').hidden = false; setTimeout(() => { $('gira').hidden = true; }, 2800); }

  // --- movimiento: tiros (recorrido calculado) y traslados sencillos (entrar a la mano, levantarse al elegir) ---
  const tiros = [], movs = [];
  const soltar = malla => { for (let i = movs.length - 1; i >= 0; i--) if (movs[i].malla === malla) movs.splice(i, 1); };
  // «fin»: lo que se hace al llegar (si antes se suelta el dado para otra cosa, ya no se hace). «retraso»: cuánto espera para
  // salir (ms). «arco»: cuánto se levanta a mitad de camino (para pasar por encima de los otros dados, no a través).
  function mover(malla, a, dur = 0.25, escala = malla.scale.x, fin = null, retraso = 0, arco = 0) {
    soltar(malla);
    movs.push({ malla, de: malla.position.clone(), a: new T.Vector3(a.x, a.y, a.z), e0: malla.scale.x, e1: escala, t0: performance.now() + retraso / VEL, dur: dur * 1000, fin, arco });
  }

  let cuadros = 0, tCuenta = performance.now(), tPrevio = 0, lentos = 0, medidos = 0, tInicio = 0, primero = true;
  function cuadro(ahora) {
    requestAnimationFrame(cuadro);
    for (let i = movs.length - 1; i >= 0; i--) {
      const m = movs[i], s = Math.min(1, Math.max(0, (ahora - m.t0) * VEL / m.dur)), k = 1 - Math.pow(1 - s, 3);
      m.malla.position.lerpVectors(m.de, m.a, k); m.malla.scale.setScalar(m.e0 + (m.e1 - m.e0) * k);
      if (m.arco) m.malla.position.y += m.arco * 4 * k * (1 - k);
      if (s >= 1) { movs.splice(i, 1); if (m.fin) m.fin(); }
    }
    for (let i = tiros.length - 1; i >= 0; i--) {
      const o = tiros[i], t = (ahora - o.t0) * VEL / 1000;
      if (t < 0) continue;
      o.malla.visible = true;
      o.malla.scale.setScalar(o.e0 + (1 - o.e0) * Math.min(1, t / 0.14));
      o.plan.estado(Math.min(t, o.plan.dur), o.malla.position, o.malla.quaternion);
      if (t >= o.plan.dur) { tiros.splice(i, 1); o.fin(); }
    }
    mundo.dibujar();
    if (primero) { primero = false; tInicio = ahora; rival.listo.then(() => { window.__listo = performance.now(); }); }

    cuadros++;
    const dt = ahora - tPrevio; tPrevio = ahora;
    if (automatica && ahora - tInicio > 1200 && dt < 250) {       // ¿va justo? entonces baja un nivel de calidad
      medidos++; if (dt > 24) lentos++;
      if (medidos >= 90) {
        if (lentos > 45 && nivel < CALIDADES.length - 1) { nivel++; mundo.ponerCalidad(CALIDADES[nivel]); }
        medidos = lentos = 0;
      }
    }
    if (ahora - tCuenta >= 500) {
      const cps = Math.round(cuadros * 1000 / (ahora - tCuenta));
      window.__cps = cps;
      $('fps').textContent = `${cps} cuadros/s · ${CALIDADES[nivel].nombre}${automatica ? '' : ' (fijo)'}`;
      cuadros = 0; tCuenta = ahora;
    }
  }
  $('fps').addEventListener('click', () => {
    nivel = (nivel + 1) % CALIDADES.length; automatica = false;
    mundo.ponerCalidad(CALIDADES[nivel]);
    try { localStorage.setItem('mesa3d-calidad', String(nivel)); } catch (e) {}
  });

  // ================================================================ la partida
  const st = { turno: 0, fase: 'espera', partidas: 0, inicio: 0, elegidosRival: [] };
  const J = { yo: null, rival: null };
  const sel = new Set();                       // los dados de mi mano que elegí
  const historia = [];                         // todo lo que pasó en la partida (lo revisan las pruebas automáticas)
  let enMesa = [], conGuia = true, resolverAccion = null, tAyuda = 0;
  const enMano = lado => J[lado].mano.filter(Boolean);
  const guiando = () => conGuia && st.turno <= 4;
  const accion = () => new Promise(r => { resolverAccion = r; });       // espera a que toque un botón
  const responder = que => { if (resolverAccion) { const r = resolverAccion; resolverAccion = null; r(que); } };
  // Lo que se dice de un dado de mi mano al tocarlo: casi nada. Una carta se explica sola; de una cara de habilidad o de
  // un dado especial, cuatro o cinco palabras (Edgar pidió poco texto).
  const textoDe = d => (HABILIDADES_DE_CARA[d.cara] ? `${HABILIDADES_DE_CARA[d.cara].nombre}: ${HABILIDADES_DE_CARA[d.cara].corto.toLowerCase()}` : d.regla.breve ? `${nombreCorto(d.regla)}: ${d.regla.breve.toLowerCase()}` : '');
  // Dónde descansa cada dado de la mano: la mía, grande y cerca; la de la rival, pequeña y frente a ella.
  const hueco = (lado, i) => (lado === 'yo'
    ? { x: (i - (MANO - 1) / 2) * MESA.pasoMano, z: MESA.filaMano, e: 1 }
    : { x: MESA.manoRival.x + (i - (MANO - 1) / 2) * MESA.manoRival.paso, z: MESA.manoRival.z, e: MESA.manoRival.escala });

  // --- lo que se ve: vidas, escudos, saco, giros, descartes, botones y flechas de la guía ---
  function pintarEstado() {
    for (const [lado, v, e] of [['yo', 'vidaYo', 'escudoYo'], ['rival', 'vidaRival', 'escudoRival']]) {
      const j = J[lado];
      [...$(v).children].forEach((c, i) => {
        const perdida = i >= j.vida;
        if (perdida && !c.classList.contains('perdida') && st.turno > 0) { c.classList.remove('rompe', 'cura'); void c.getBoundingClientRect(); c.classList.add('rompe'); }
        if (!perdida && c.classList.contains('perdida') && st.turno > 0) { c.classList.remove('rompe', 'cura'); void c.getBoundingClientRect(); c.classList.add('cura'); }      // el dulce la devolvió
        c.classList.toggle('perdida', perdida);
      });
      $(v).setAttribute('aria-label', `${j.vida} de vida`);
      $(e).hidden = !j.escudos; $(e).lastChild.textContent = j.escudos > 1 ? '×' + j.escudos : '';
    }
    pintarSacos();
    $('misDescartes').textContent = J.yo.descartes; $('misGiros').textContent = J.yo.giros; $('susGiros').textContent = J.rival.giros;
  }
  // El saco: lo que se ve es cuántos dados hay dentro, contando los usados y los descartados (ya volvieron a él, aunque no
  // se puedan robar hasta el próximo turno). Cuando entra o sale un dado, el número late.
  function pintarSacos() {
    for (const [lado, numero, chip] of [['yo', 'miSaco', 'sacoYo'], ['rival', 'suSaco', 'sacoRival']]) {
      const n = String(J[lado].saco.length + J[lado].usados.length);
      if ($(numero).textContent !== n) { $(numero).textContent = n; if (st.turno > 0) latir(chip); }
    }
  }
  // Dónde está el saco de cada jugador: detrás de su letrero. Los dados vuelan hasta ahí al volver y salen de ahí al llegar a la mano.
  function saco3D(lado) {
    const r = $(lado === 'yo' ? 'sacoYo' : 'sacoRival').getBoundingClientRect(), c = pantalla.aLocal(r.left + r.width / 2, r.top + r.height / 2);
    return lado === 'yo' ? mundo.alFondoDe(c.x, c.y, 0, 0.1, MESA.filaMano) : mundo.alFondoDe(c.x, c.y, MESA.manoRival.x, 0.1, MESA.manoRival.z);
  }
  const EN_SACO = 0.22;                        // lo pequeño que se ve un dado al entrar en el saco
  function irAlSaco(d, lado, retraso = 0) {
    mover(d.malla, saco3D(lado), 0.4, EN_SACO * (lado === 'yo' ? 1 : MESA.manoRival.escala), () => { d.malla.visible = false; pintarSacos(); }, retraso, lado === 'yo' ? 0.3 : 0.12);
  }
  function senalar(donde) {                    // las flechas de la guía: a mi mano o al botón de lanzar
    $('dedo').hidden = !(donde === 'boton' && guiando());
    const d = donde === 'mano' && guiando() ? enMano('yo')[0] : null;
    $('dedoMano').hidden = !d;
    if (d) { marcas.dedoMano = { x: hueco('yo', d.ranura).x, y: 0.36, z: MESA.filaMano }; colocar(); }
  }
  function pintarBoton() {
    const n = sel.size, eligiendo = st.fase === 'elige';
    let texto = '¡Dados al aire!', activo = false, bajo = '';
    if (eligiendo) { activo = n > 0 && n <= MAX_TIRO; texto = !n ? 'Elige tus dados' : n > MAX_TIRO ? `Lanza hasta ${MAX_TIRO}` : `Lanzar ${plural(n, 'dado', 'dados')}`; }
    if (eligiendo && activo) {
      // debajo, lo que suman los dados elegidos y la jugada que arman: así se ve al tocar si hay color, escalera o par.
      // Lo que copie un espejo o lo que relance un trébol todavía no se sabe: se avisa con «?»
      const g = [...sel].sort((a, b) => a.ranura - b.ranura), caras = g.map(d => d.cara), k = cartas(g.map(d => d.tipo), caras, g.map(d => d.menos || 0), 0), c = contar(k.valores, k.palos, k.rangos);
      bajo = `${c.jugada ? `${c.jugada.nombre} +${c.bono} · ` : ''}suman ${c.total}${caras.includes('espejo') || aRelanzar(caras).length ? '?' : ''}`;
    }
    else if (st.fase === 'gira') texto = 'Girando…';
    else if (st.fase === 'descarta') texto = 'Descartando…';
    else if (st.fase === 'roba') texto = 'Llegan dados…';
    else if (st.fase === 'fin') texto = 'Fin de la partida';
    $('lanzar').textContent = texto; $('lanzar').disabled = !activo;
    if (bajo) { const s = document.createElement('small'); s.textContent = bajo; $('lanzar').append(s); }
    // los dos cambios: girar (se lanzan otra vez en la mano) y descartar (salen y llegan otros del saco)
    const gira = eligiendo && n > 0 && J.yo.giros > 0, cambia = eligiendo && n > 0 && J.yo.descartes > 0 && J.yo.saco.length > 0;
    $('girar').disabled = !gira; $('girar').classList.toggle('listo', gira);
    $('descartar').disabled = !cambia; $('descartar').classList.toggle('listo', cambia);
  }
  function ayuda(texto) {                      // la nota de la izquierda: una línea corta con lo que hace un dado especial o una cara de habilidad
    const el = $('ayudaDado');
    clearTimeout(tAyuda);
    if (!texto) { el.hidden = true; return; }
    el.textContent = texto; el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    tAyuda = setTimeout(() => { el.hidden = true; }, 3200);
  }

  // --- efectos: cada cosa que pasa se nota con su propio movimiento y su propio color ---
  const puntoDado = d => mundo.aPantalla(d.malla.position.x, d.malla.position.y + d.def.radio * 0.5, d.malla.position.z);
  const puntoTotal = lado => mundo.aPantalla(ANCLA[lado].x, ANCLA[lado].y, ANCLA[lado].z);
  const sobreSusDados = lado => {
    const suyos = enMesa.filter(d => d.lado === lado), x = suyos.length ? suyos.reduce((s, d) => s + d.sitio.x, 0) / suyos.length : ANCLA[lado].x;
    return mundo.aPantalla(x, 0.36, MESA.fila);
  };
  function nuevo(clase, html, p) {
    const el = document.createElement('div');
    el.className = clase; el.innerHTML = html; el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
    $('ui').appendChild(el);
    return el;
  }
  // Un letrerito que vuela de un punto a otro: el «+5» de un dado hacia el total, el «−1» de Imo hacia un dado…
  function volar(html, clase, desde, hasta, ms = 380) {
    const el = nuevo('vuela ' + clase, html, desde), dx = hasta.x - desde.x, dy = hasta.y - desde.y;
    el.animate([{ transform: 'translate(-50%, -50%) scale(.5)', opacity: 0 }, { transform: 'translate(-50%, -50%) scale(1.2)', opacity: 1, offset: 0.3 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.75)`, opacity: 0.85 }], { duration: dura(ms), easing: 'cubic-bezier(.5, 0, .3, 1)' }).onfinish = () => el.remove();
  }
  // Un letrero grande que estalla sobre los dados de un jugador: «PAR +1», «×2», «¡OTRA VEZ!», «GOLPE DE 2».
  function cartelon(lado, html, clase, ms = 1150, donde = null) {
    const el = nuevo('cartelon ' + clase, html, donde || sobreSusDados(lado));
    el.animate([{ transform: 'translate(-50%, -50%) scale(.2) rotate(-8deg)', opacity: 0 }, { transform: 'translate(-50%, -50%) scale(1.3) rotate(3deg)', opacity: 1, offset: 0.22 },
      { transform: 'translate(-50%, -50%) scale(1) rotate(-2deg)', opacity: 1, offset: 0.4 }, { transform: 'translate(-50%, -50%) scale(1) rotate(-2deg)', opacity: 1, offset: 0.8 },
      { transform: 'translate(-50%, -110%) scale(.9) rotate(-2deg)', opacity: 0 }], { duration: dura(ms), easing: 'ease-out' }).onfinish = () => el.remove();
  }
  // Rayos que estallan detrás de algo (el total que se duplica, el escudo que se enciende).
  function rayos(p, clase, ms = 800) {
    if (calma) return;
    const el = nuevo('rayos ' + clase, '', p);
    el.animate([{ transform: 'translate(-50%, -50%) scale(.2) rotate(0deg)', opacity: 0 }, { opacity: 1, offset: 0.25 },
      { transform: 'translate(-50%, -50%) scale(1) rotate(50deg)', opacity: 0 }], { duration: dura(ms), easing: 'ease-out' }).onfinish = () => el.remove();
  }
  // Un velo de color que pasa por toda la pantalla (morado para la calavera, rosa cuando pierdes vida).
  function velo(clase, ms = 520) {
    if (calma) return;
    const el = nuevo('velo ' + clase, '', { x: 0, y: 0 });
    el.animate([{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { duration: dura(ms) }).onfinish = () => el.remove();
  }
  function temblar(fuerza = 1) {
    if (calma) return;
    const k = 5 * fuerza;
    for (const id of ['fondo', 'capaRival', 'lienzo', 'capaRivalEncima', 'ui']) $(id).animate({ translate: ['0 0', `${k}px ${-k * 0.6}px`, `${-k}px ${k * 0.5}px`, `${k * 0.6}px ${-k * 0.3}px`, '0 0'] }, { duration: dura(340) });
  }
  // Un dado que late: crece y vuelve a su tamaño. Con «salto», además da un brinco.
  function latirDado(d, k = 1.3, ms = 300, salto = 0) {
    const p = d.malla.position, y = p.y;
    mover(d.malla, { x: p.x, y: y + salto, z: p.z }, ms / 2000, k);
    setTimeout(() => mover(d.malla, { x: p.x, y, z: p.z }, ms / 2000, 1), dura(ms / 2));
  }
  // El total de cada jugador: mientras más alto, más grande se queda; y cada vez que sube, da un golpe.
  function ponerTotal(lado, n, golpe = 1.25) {
    const id = lado === 'yo' ? 'totalYo' : 'totalRival', el = $(id), recien = el.hidden, k = 1 + Math.min(0.45, n / 55);
    marcas[id] = ANCLA[lado];
    el.textContent = n; el.hidden = false; el.style.setProperty('--k', k);
    colocar();
    if (!calma) el.animate([{ transform: `translate(-50%, -50%) scale(${recien ? 0.3 : k * golpe})` }, { transform: `translate(-50%, -50%) scale(${k})` }], { duration: dura(recien ? 300 : 280), easing: 'cubic-bezier(.3, 1.7, .5, 1)' });
  }
  function contarHasta(lado, de, a, ms) {      // el número corre de «de» a «a»
    const el = $(lado === 'yo' ? 'totalYo' : 'totalRival'), t0 = performance.now();
    return new Promise(fin => {
      (function paso() {
        const s = Math.min(1, (performance.now() - t0) * VEL / ms);
        el.textContent = Math.round(de + (a - de) * s);
        if (s < 1) requestAnimationFrame(paso); else fin();
      })();
    });
  }
  // Debajo de cada total, la cuenta en pequeño: «10 +1 ×2» (suma, jugada y estrella) y la calavera si la hay.
  const cuentaVista = { yo: { formula: '', calavera: false }, rival: { formula: '', calavera: false } };
  function pintarDetalle(lado) {
    const c = cuentaVista[lado];
    $(lado === 'yo' ? 'detalleYo' : 'detalleRival').innerHTML = (c.formula ? `<span class="chip">${c.formula}</span>` : '') + (c.calavera ? `<span class="chip golpe">${svgIcono('calavera')}</span>` : '');
  }
  function cartel(texto, clase) {
    marcas.choque = { x: 0, y: 0.66, z: MESA.fila };
    const el = $('choque');
    el.textContent = texto; el.className = 'choque ' + (clase || ''); el.hidden = false;
    void el.offsetWidth; el.classList.add('entra'); colocar();
  }
  function flotar(texto, donde, chico) {
    const el = document.createElement('div');
    el.className = 'dano ' + donde + (chico ? ' texto' : ''); el.textContent = texto;
    $('ui').appendChild(el); setTimeout(() => el.remove(), 1400);
  }
  const latir = id => { const el = $(id); el.classList.remove('late'); void el.offsetWidth; el.classList.add('late'); };
  function quitarEtiqueta(t) { if (!t) return; t.el.remove(); const i = etiquetas.indexOf(t); if (i >= 0) etiquetas.splice(i, 1); }
  function etiquetar(d, valor = d.cara, clase = '') {       // lo que vale, encima del dado lanzado
    quitarEtiqueta(d.etiqueta);
    const el = document.createElement('div');
    el.className = 'valor' + (d.lado === 'rival' ? ' de-rival' : '') + (clase ? ' ' + clase : ''); el.innerHTML = marcaHtml(esNumero(valor) ? valorDe(valor) : valor);      // lo que vale: una K enseña su 10 y una A su 11
    $('ui').appendChild(el);
    d.etiqueta = { el, p: { x: d.malla.position.x, y: d.malla.position.y + d.def.radio + 0.04, z: d.malla.position.z } };
    etiquetas.push(d.etiqueta);
  }
  function insignia(d, que) {                  // sobre un dado de mi mano: «−1» = la habilidad de la rival lo marcó; «robado» = se lo quité con el ladrón
    const h = hueco('yo', d.ranura), el = document.createElement('div');
    el.className = 'valor ' + (que === 'lag' ? 'lag' : que === 'robado' ? 'robado' : 'secreto'); el.textContent = que === 'lag' ? '−1' : que === 'robado' ? `de ${IMO.nombre}` : '?';
    $('ui').appendChild(el);
    // van pegados a la cara de delante del dado, como una pegatina: así no tapan los totales del choque
    const t = { el, p: { x: h.x + (que === 'lag' ? -0.055 : 0.055), y: 0.085, z: h.z + 0.11 } };
    etiquetas.push(t); colocar();
    return t;
  }
  function limpiarMesa() {
    const van = { yo: 0, rival: 0 };
    for (const d of enMesa) {                                           // cada dado vuelve volando al saco de su dueño (uno robado, al de quien era)
      quitarEtiqueta(d.etiqueta); d.etiqueta = null; d.lado = d.dueno || d.lado; d.dueno = null; J[d.lado].usados.push(d);
      irAlSaco(d, d.lado, van[d.lado]++ * 45);
    }
    enMesa = [];
    for (const id of ['totalYo', 'totalRival', 'choque']) { $(id).hidden = true; $(id).classList.remove('doble'); marcas[id] = null; }
    for (const lado of ['yo', 'rival']) { cuentaVista[lado] = { formula: '', calavera: false }; pintarDetalle(lado); }
  }

  // --- la cinta de premios: el de este choque (abajo, sobre el botón de lanzar) y los dos que vienen (arriba, pequeños) ---
  const centroDe = id => { const r = $(id).getBoundingClientRect(); return pantalla.aLocal(r.left + r.width / 2, r.top + r.height / 2); };
  const sigPremio = () => premioAlAzar(st.partidas === 1 ? guion.cinta[guion.nCinta++] : null);      // ← el premio que entra lo decide el servidor
  function pintarCinta(entra = -1) {
    st.cinta.forEach((id, i) => { const el = $('premio' + i); el.className = `premio ${id}${i === entra ? ' entra' : ''}`; el.innerHTML = marcaPremio(id); });
    $('cinta').classList.remove('vacia');
    $('cinta').setAttribute('aria-label', `La cinta de premios. Este choque: ${PREMIOS[st.cinta[0]].nombre}. Luego: ${PREMIOS[st.cinta[1]].nombre}. Después: ${PREMIOS[st.cinta[2]].nombre}.`);
  }
  // Al empezar el choque, su premio aparece grande en medio de la mesa y vuela a su sitio en la cinta.
  function anunciarPremio() {
    const id = st.cinta[0], desde = mundo.aPantalla(-0.13, 0.62, MESA.fila), hasta = centroDe('premio0'), dx = hasta.x - desde.x, dy = hasta.y - desde.y;      // por encima de los dados que empuja la rival, un poco a la izquierda para no tapar lo que ella dice
    const el = nuevo('anuncio', fichaPremio(id), desde);
    el.animate(calma ? [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }]
      : [{ transform: 'translate(-50%, -50%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%, -50%) scale(1.1)', opacity: 1, offset: 0.13 }, { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.2 },
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.74 }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.28)`, opacity: 0.25 }],
    { duration: dura(1750), easing: 'ease-in-out' }).onfinish = () => { el.remove(); latir('cinta'); };
  }
  // El premio sale de la cinta y cae sobre quien perdió el choque.
  function premioVuela(hasta, ms = 480) { $('cinta').classList.add('vacia'); volar(fichaPremio(st.cinta[0]), 'grande', centroDe('premio0'), hasta, ms); }
  // La cinta avanza: el premio jugado se fue, los otros dos bajan un puesto y entra uno nuevo.
  function avanzarCinta() { st.cinta.shift(); st.cinta.push(sigPremio()); pintarCinta(VE_CINTA - 1); }
  $('cinta').addEventListener('click', () => {
    if (st.cinta.length < VE_CINTA) return;
    const a = PREMIOS[st.cinta[0]];
    ayuda(`${a.nombre}: ${a.corto}`);
  });

  // --- las manos: 5 huecos por jugador. Cada dado ya muestra lo que vale. Los de la rival se ven tapados: un cubo con «?» ---
  const tapas = Array.from({ length: MANO }, () => {
    const m = new T.Mesh(TIPOS.misterio.geometria, matMisterio);
    m.castShadow = true; m.visible = false; m.quaternion.copy(orientacionFinal(TIPOS.misterio, '?')); mundo.escena.add(m);
    return m;
  });
  function tapar(i, si) {
    const m = tapas[i], h = hueco('rival', i), y = apoyo(TIPOS.misterio, m.quaternion) * h.e;
    soltar(m);
    if (!si) { m.visible = false; return; }
    m.material = matMisterio;                                        // un dado recién llegado: todavía no se sabe cuál es
    const de = saco3D('rival');                                       // sale de su saco
    m.visible = true; m.scale.setScalar(EN_SACO * h.e); m.position.set(de.x, de.y, de.z);
    mover(m, { x: h.x, y, z: h.z }, 0.4, h.e, null, 0, 0.1);
  }
  function alHueco(d, i, tarda) {
    const j = J[d.lado], h = hueco(d.lado, i), y = d.y0 * h.e;
    j.mano[i] = d; d.ranura = i; d.elegido = false;
    soltar(d.malla);
    for (let k = tiros.length - 1; k >= 0; k--) if (tiros[k].malla === d.malla) tiros.splice(k, 1);      // por si todavía se estaba recogiendo de la mesa
    d.malla.quaternion.copy(d.q);
    if (d.lado === 'rival') {
      if (d.oculto) { d.malla.visible = false; tapar(i, true); return; }
      d.malla.visible = true; d.malla.scale.setScalar(0.01); d.malla.position.set(h.x, y + 0.3, h.z);      // cae a su hueco
      mover(d.malla, { x: h.x, y, z: h.z }, tarda, h.e);
    } else {
      const de = saco3D('yo');                                        // sale de mi saco
      d.malla.visible = true; d.malla.scale.setScalar(EN_SACO); d.malla.position.set(de.x, de.y, de.z);
      mover(d.malla, { x: h.x, y, z: h.z }, tarda + 0.1, 1, null, 0, 0.26);
      if (d.oculto) d.insignia = insignia(d, 'secreto');
    }
  }
  // Llegan dados a la mano (hasta «cuantos», y los que queden en el saco): el servidor decide qué muestra cada uno.
  // «ocultos»: el otro jugador no los ve. Devuelve los dados que llegaron.
  function llegar(lado, ocultos, forzar, cuantos = MANO) {
    const j = J[lado], nuevos = [];
    for (let i = 0; i < MANO && nuevos.length < cuantos && j.saco.length; i++) {
      if (j.mano[i]) continue;
      nuevos.push([j.saco.shift(), i]);
    }
    const caras = sortear(nuevos.map(([d]) => d.tipo), forzar);          // ← el servidor decide lo que muestra cada dado
    nuevos.forEach(([d, i], k) => { d.cara = caras[k]; d.oculto = ocultos; d.menos = 0; posar(d); alHueco(d, i, 0.3 + k * 0.06); });
    return nuevos.map(([d]) => d);
  }
  // Al empezar cada turno, todo lo usado y lo descartado vuelve al saco, barajado («cada inicio de turno te llena tu bolsa de dados»).
  function rellenarSacos() { for (const j of Object.values(J)) if (j.usados.length) { j.saco = mezclar([...j.saco, ...j.usados]); j.usados = []; } }      // ← lo baraja el servidor
  function pintarSeleccion() {
    for (let i = 0; i < MANO; i++) {
      const d = J.yo.mano[i], si = !!d && sel.has(d);
      mundo.marcarRanura(i, si);
      if (!d || d.elegido === si) continue;
      d.elegido = si;
      const h = hueco('yo', i);
      mover(d.malla, { x: h.x, y: d.y0 + (si ? 0.075 : 0), z: h.z }, 0.14, si ? 1.12 : 1);
    }
  }
  function alternar(d) {
    if (!d || st.fase !== 'elige') return;
    if (sel.has(d)) sel.delete(d); else sel.add(d);
    ayuda(sel.has(d) ? textoDe(d) : '');       // se pueden elegir los 5 para girar o descartar, pero al choque van 3 como mucho (lo dice el botón)
    pintarSeleccion(); pintarBoton();
    senalar(sel.size ? 'boton' : 'mano');
  }
  // Tocar un dado: de mi mano, para elegirlo; de la mano de la rival, para saber qué es.
  $('juego').addEventListener('pointerdown', e => {
    if (e.target.closest('button, .fin')) return;
    const p = pantalla.aLocal(e.clientX, e.clientY);
    const masCerca = (lado, tope) => {
      let mejor = null, min = tope;
      for (const d of enMano(lado)) {
        const h = hueco(lado, d.ranura), m = lado === 'rival' ? (d.oculto ? tapas[d.ranura] : d.malla).position : null;
        const s = m ? mundo.aPantalla(m.x, m.y, m.z) : mundo.aPantalla(h.x, d.y0 * h.e, h.z), dist = Math.hypot(s.x - p.x, s.y - p.y);
        if (dist < min) { min = dist; mejor = d; }
      }
      return mejor;
    };
    const mio = masCerca('yo', pantalla.est.h * 0.09);
    if (mio) { if (st.fase === 'elige') alternar(mio); else ayuda(textoDe(mio)); return; }
    const suyo = masCerca('rival', pantalla.est.h * 0.07);       // de un dado de la rival que ya se sabe cuál es (lo empujó o me lo robó), su nombre
    if (suyo && (!suyo.oculto || (st.elegidosRival.includes(suyo.id) && st.fase === 'elige'))) ayuda(textoDe(suyo) || suyo.regla.nombre);
  });
  $('lanzar').addEventListener('click', () => { if (st.fase === 'elige' && sel.size && sel.size <= MAX_TIRO) responder('lanzar'); });
  $('girar').addEventListener('click', () => { if (st.fase === 'elige' && sel.size && J.yo.giros > 0) responder('girar'); });
  $('descartar').addEventListener('click', () => { if (st.fase === 'elige' && sel.size && J.yo.descartes > 0 && J.yo.saco.length) responder('descartar'); });
  $('suHabilidad').addEventListener('click', () => { if (habilidad) ayuda(`${habilidad.nombre}: ${habilidad.corto}`); });

  // --- la habilidad de la rival: en cada choque marca un dado de mi mano, que vale 1 menos si lo lanzo ---
  function marcarDado() {
    for (const d of [...J.yo.todos, ...J.rival.todos]) if (d.menos) { d.menos = 0; quitarEtiqueta(d.marca); d.marca = null; }
    if (!habilidad) return;
    const mano = enMano('yo'), numeros = mano.filter(d => esNumero(d.cara)), entre = numeros.length ? numeros : mano;
    if (!entre.length) return;
    const fijado = guion.lag !== null && st.partidas === 1 && unaVez('lag') ? J.yo.mano[+guion.lag] : null;
    const d = fijado || entre[alAzar(entre.length)];                 // ← lo elige el servidor
    d.menos = 1; d.marca = insignia(d, 'lag');
    if (!calma) volar('−1', 'rosa', mundo.aPantalla(0, 0.9, MESA.borde), mundo.aPantalla(hueco('yo', d.ranura).x, 0.3, MESA.filaMano), 520);
  }

  // --- girar: los dados elegidos se lanzan otra vez en la mano: se voltean y cambia lo que muestran. Gasta 1 giro, sean 1 o 5 dados ---
  async function girar() {
    const grupo = [...sel].sort((a, b) => a.ranura - b.ranura), fase = st.fase, antes = grupo.map(d => d.cara);
    if (!grupo.length || J.yo.giros < 1) return;
    J.yo.giros--; st.fase = 'gira'; sel.clear(); pintarSeleccion(); pintarBoton(); pintarEstado(); senalar(null); ayuda('');
    const caras = sortear(grupo.map(d => d.tipo), unaVez('giro') && st.partidas === 1 ? guion.giro : null);     // ← el servidor decide
    historia.push({ turno: st.turno, que: 'gira', lado: 'yo', ids: grupo.map(d => d.id), antes, despues: caras, quedan: J.yo.giros });
    latir('placaYo');
    for (const d of grupo) mover(d.malla, { x: hueco('yo', d.ranura).x, y: d.y0 + 0.3, z: MESA.filaMano + 0.17 }, 0.2);
    await espera(230);
    const ahora = performance.now();
    await Promise.all(grupo.map((d, i) => {
      const h = hueco('yo', d.ranura), p = d.malla.position;
      d.cara = caras[i]; posar(d); soltar(d.malla);
      const plan = planearTiro(d.def, { desde: { x: p.x, z: p.z }, hasta: { x: h.x, z: h.z }, valor: d.cara, alto0: 0.3, arco: 0.06, giroInicial: d.malla.quaternion.clone() });
      return new Promise(fin => tiros.push({ malla: d.malla, plan, t0: ahora + i * 60, e0: 1, fin }));
    }));
    for (const d of grupo) { d.malla.quaternion.copy(d.q); d.malla.position.set(hueco('yo', d.ranura).x, d.y0, MESA.filaMano); }      // queda derecho en su hueco
    st.fase = fase; pintarSeleccion(); pintarBoton(); senalar('mano');
  }
  // --- descartar: los dados elegidos salen de la mano hacia el saco (vuelven a él al empezar el próximo turno) y llegan
  //     otros tantos del saco. Gasta 1 descarte, sean 1 o 5 dados. Si el dado marcado por la rival se va, la marca se va con él ---
  async function descartar() {
    const grupo = [...sel].sort((a, b) => a.ranura - b.ranura), fase = st.fase;
    if (!grupo.length || J.yo.descartes < 1 || !J.yo.saco.length) return;
    J.yo.descartes--; st.fase = 'descarta'; sel.clear(); pintarSeleccion(); pintarBoton(); pintarEstado(); senalar(null); ayuda('');
    latir('placaYo');
    grupo.forEach((d, i) => {
      J.yo.mano[d.ranura] = null; mundo.marcarRanura(d.ranura, false);
      quitarEtiqueta(d.insignia); quitarEtiqueta(d.marca); d.insignia = d.marca = null; d.menos = 0; d.elegido = false;
      const dueno = d.dueno || 'yo';                                  // un dado robado vuelve con su dueña
      d.ranura = -1; d.lado = dueno; d.dueno = null; J[dueno].usados.push(d);
      irAlSaco(d, dueno, i * 50);                                     // se van volando al saco
    });
    await espera(460 + grupo.length * 50);
    const nuevos = llegar('yo', false, unaVez('llegan') && st.partidas === 1 ? guion.llegan : null, grupo.length);
    historia.push({ turno: st.turno, que: 'descarta', lado: 'yo', ids: grupo.map(d => d.id), llegan: nuevos.map(d => d.id), caras: nuevos.map(d => d.cara), quedan: J.yo.descartes });
    pintarEstado();
    await espera(520);
    st.fase = fase; pintarSeleccion(); pintarBoton(); senalar('mano');
  }
  // Espera a que yo pulse «Lanzar». Si giro o descarto, la mano cambia y sigo decidiendo.
  async function decidir() {
    for (;;) {
      const que = await accion();
      if (que === 'girar') await girar(); else if (que === 'descartar') await descartar(); else return que;
    }
  }

  // --- lanzar: los dados salen de la mano con lo que ya mostraban; aquí solo se anima ---
  function lanzarDados(lado, grupo) {
    const mios = lado === 'yo', n = grupo.length, ya = enMesa.filter(d => d.lado === lado).length, ahora = performance.now(), separa = paso();
    return Promise.all(grupo.map((d, i) => {
      const h = hueco(lado, d.ranura);
      J[lado].mano[d.ranura] = null;
      soltar(d.malla);
      if (mios) { mundo.marcarRanura(d.ranura, false); quitarEtiqueta(d.insignia); quitarEtiqueta(d.marca); d.insignia = d.marca = null; }
      else if (d.oculto) {                                           // el cubo con «?» se destapa donde lo dejó al empujarlo: aparece el dado de verdad
        const tapa = tapas[d.ranura], e = tapa.scale.x;
        d.malla.position.set(tapa.position.x, d.y0 * e, tapa.position.z); d.malla.scale.setScalar(e); d.malla.quaternion.copy(d.q);
        tapar(d.ranura, false);
      }
      d.oculto = false; d.ranura = -1; d.malla.visible = true;
      // cada dado ocupa el siguiente lugar libre, del centro hacia afuera; el de más a la izquierda de mi mano cae más a la izquierda
      const lugar = ya + (mios ? n - 1 - i : i);
      d.sitio = { x: (mios ? -1 : 1) * (PRIMERO + lugar * separa), z: MESA.fila + (Math.random() - 0.5) * 0.07 };
      const p = d.malla.position, e0 = d.malla.scale.x;
      const plan = planearTiro(d.def, { desde: { x: p.x, z: p.z }, hasta: d.sitio, valor: d.cara, alto0: Math.max(0, p.y - d.y0), arco: mios ? 0.3 : 0.24, giroInicial: d.malla.quaternion.clone() });
      enMesa.push(d);
      return new Promise(fin => tiros.push({ malla: d.malla, plan, t0: ahora + i * 70, e0, fin }));
    })).then(() => { for (const d of grupo) { d.cayo = caraArriba(d.def, d.malla.quaternion); etiquetar(d); } colocar(); });
  }
  // El trébol: los dados que valían 4 o menos se levantan, vuelven hacia su dueño y se lanzan otra vez al mismo sitio.
  async function relanzar(lado, pares) {
    for (const [d] of pares) {
      quitarEtiqueta(d.etiqueta); d.etiqueta = null;
      mover(d.malla, { x: d.sitio.x, y: d.malla.position.y + 0.3, z: d.sitio.z + (lado === 'yo' ? 0.2 : -0.17) }, 0.26);
    }
    await espera(300);
    const ahora = performance.now();
    await Promise.all(pares.map(([d, cara], i) => {
      d.cara = cara; posar(d); soltar(d.malla);
      const p = d.malla.position;
      const plan = planearTiro(d.def, { desde: { x: p.x, z: p.z }, hasta: d.sitio, valor: cara, alto0: 0.3, arco: 0.08, giroInicial: d.malla.quaternion.clone() });
      return new Promise(fin => tiros.push({ malla: d.malla, plan, t0: ahora + i * 60, e0: 1, fin }));
    }));
    for (const [d] of pares) { d.cayo = caraArriba(d.def, d.malla.quaternion); etiquetar(d, d.cara, 'suerte'); }
    colocar();
  }
  // La suma, dado por dado: cada uno salta y manda lo que vale al total, que crece. Después, la jugada, la estrella y los
  // demás efectos, cada uno con su movimiento. Sin frases: lo cuentan los dados.
  async function sumar(lado, grupo, t) {
    const c = t.cuenta, v = cuentaVista[lado], total = puntoTotal(lado);
    const palito = d => (d.palo ? `<span style="color:${PALOS[d.palo].tinta}">${svgIcono(PALOS[d.palo].icono)}</span>` : '');
    let corre = 0;
    ponerTotal(lado, 0);
    await espera(180);
    const orden = [...grupo].sort((a, b) => Math.abs(b.sitio.x) - Math.abs(a.sitio.x));      // de afuera hacia el centro, hacia el total
    for (const d of orden) {
      if (d.cara === 'espejo') {                                      // el espejo copia lo más alto del rival: el número cruza la mesa hasta él
        const origen = enMesa.filter(x => x.lado !== lado && typeof x.vale === 'number').sort((a, b) => b.vale - a.vale)[0];
        latirDado(d, 1.4, 460, 0.1);
        if (t.copia > 0 && origen) {
          latirDado(origen, 1.25, 360);
          volar(`${svgIcono('espejo')} ${t.copia}`, 'plata', puntoDado(origen), puntoDado(d), 460);
          await espera(400);
          etiquetar(d, d.vale, 'espejo');
          await espera(330);
        } else { etiquetar(d, 'nada', 'espejo'); await espera(380); }
      }
      if (d.cara === 'comodin') {                                     // el comodín copia mi dado más alto: la carta vuela de ese dado a él
        const alto = x => x.vale * 100 + Math.max(0, ...sitios(x.rango));
        const origen = grupo.filter(x => x !== d && x.cara !== 'comodin' && typeof x.vale === 'number').sort((a, b) => alto(b) - alto(a))[0];
        latirDado(d, 1.4, 460, 0.1);
        if (origen) { latirDado(origen, 1.25, 360); volar(`${decir(d.rango)}${palito(d)}`, 'rosa', puntoDado(origen), puntoDado(d), 460); await espera(400); }
        etiquetar(d, d.vale, 'comodin');
        await espera(330);
      }
      if (d.cara === 'rayo') {                                        // el rayo del dado crítico: vale 20, y se nota
        latirDado(d, 1.7, 560, 0.2);
        cartelon(lado, `${svgIcono('rayo')} <b>+${RAYO}</b>`, 'oro grande', 1250); velo('amarillo', 420); temblar(1.5); rayos(puntoDado(d), 'oro', 800);
        etiquetar(d, RAYO, 'suerte');
        await espera(520);
      }
      if (typeof d.vale !== 'number') { latirDado(d, 1.16, 220); await espera(110); continue; }
      if (d.menos && esNumero(d.cara) && d.vale !== valorDe(d.cara)) {      // la marca de la rival: el dado pierde 1 delante de todos
        etiquetar(d, d.vale, 'menos'); latirDado(d, 0.82, 260);
        const menos = nuevo('vuela rosa', '−1', puntoDado(d));
        menos.animate([{ transform: 'translate(-50%, -190%) scale(1.7)', opacity: 0 }, { transform: 'translate(-50%, -70%) scale(1.1)', opacity: 1, offset: 0.45 }, { transform: 'translate(-50%, -50%) scale(.6)', opacity: 0 }], { duration: dura(520) }).onfinish = () => menos.remove();
        await espera(420);
      }
      // el dado salta hacia el total y le manda lo que vale
      mover(d.malla, { x: d.sitio.x * 0.94, y: d.malla.position.y + 0.07, z: d.sitio.z }, 0.13, 1.28);
      setTimeout(() => mover(d.malla, { x: d.sitio.x, y: d.y0, z: d.sitio.z }, 0.14, 1), dura(140));
      volar('+' + d.vale, 'suma', puntoDado(d), total, 300);
      await espera(210);
      corre += d.vale; ponerTotal(lado, corre);
      await espera(120);
    }
    if (c.jugada) {
      await espera(260);
      const veces = {}; for (const d of grupo) if (typeof d.vale === 'number' && d.rango !== null && d.rango !== undefined) veces[d.rango] = (veces[d.rango] || 0) + 1;
      const iguales = c.jugada.id === 'par' || c.jugada.id === 'trio';      // en el par y el trío saltan las cartas iguales; en la escalera y el color, todas
      for (const d of grupo) if (typeof d.vale === 'number' && (!iguales || veces[d.rango] > 1)) latirDado(d, 1.42, 420, 0.1);
      cartelon(lado, `${c.jugada.nombre} <b>+${c.bono}</b>`, 'oro');
      await espera(330);
      corre += c.bono; ponerTotal(lado, corre, 1.5);
      v.formula = `${c.suma} +${c.bono}`; pintarDetalle(lado);
      await espera(520);
    }
    if (c.doble) {                                                    // la estrella: el total se dispara al doble
      await espera(220);
      for (const d of grupo) if (d.cara === 'estrella') latirDado(d, 1.6, 520, 0.18);
      cartelon(lado, `${svgIcono('estrella')} <b>×2</b>`, 'oro grande', 1300);
      await espera(300);
      const el = $(lado === 'yo' ? 'totalYo' : 'totalRival'), k = 1 + Math.min(0.45, c.total / 55);
      el.classList.add('doble'); el.style.setProperty('--k', k);
      rayos(total, 'oro', 900); temblar(1.2);
      if (!calma) el.animate([{ transform: `translate(-50%, -50%) scale(${k})` }, { transform: `translate(-50%, -50%) scale(${k * 2.3})`, offset: 0.3 }, { transform: `translate(-50%, -50%) scale(${k * 2.1})`, offset: 0.7 }, { transform: `translate(-50%, -50%) scale(${k})` }], { duration: dura(850), easing: 'ease-out' });
      await contarHasta(lado, corre, c.total, 480);
      corre = c.total;
      v.formula = `${v.formula || c.suma} ×2`; pintarDetalle(lado);
      await espera(520);
    }
    if (c.calavera) {                                                 // la calavera: avisa de que su golpe quita 1 más
      for (const d of grupo) if (d.cara === 'calavera') latirDado(d, 1.5, 460, 0.1);
      cartelon(lado, `${svgIcono('calavera')} <b>+1</b>`, 'morado');
      velo('morado'); temblar(0.8);
      v.calavera = true; pintarDetalle(lado);
      await espera(620);
    }
    if (c.escudos) { await ganarEscudo(lado, c.escudos, grupo.filter(d => d.cara === 'escudo')); }
  }
  // El escudo: sale del dado, vuela hasta la placa de su dueño y se enciende.
  async function ganarEscudo(lado, n, dados = []) {
    const placa = $(lado === 'yo' ? 'placaYo' : 'placaRival').getBoundingClientRect();
    const destino = pantalla.aLocal(placa.left + placa.width * 0.7, placa.top + placa.height / 2);
    for (const d of dados) { latirDado(d, 1.45, 420, 0.1); volar(svgIcono('escudo'), 'celeste grande', puntoDado(d), destino, 520); }
    await espera(dados.length ? 460 : 150);
    J[lado].escudos += n; pintarEstado();
    rayos(destino, 'celeste', 700); latir(lado === 'yo' ? 'placaYo' : 'placaRival');
    await espera(300);
  }
  // Lanza un grupo de dados de un jugador con lo que ya resolvió el servidor («t») y espera a que caigan (y a que el trébol
  // relance). Devuelve todo lo que pasó: lo que mostraban, lo que vale cada uno y dónde cayó. Las sumas van después.
  async function lanzarGrupo(lado, grupo, t) {
    const menos = grupo.map(d => d.menos || 0);
    const SIGNO = { picas: '♠', corazones: '♥', diamantes: '♦', treboles: '♣' }, carta = (c, i) => decir(c) + (paloDe(grupo[i].tipo, c) ? SIGNO[paloDe(grupo[i].tipo, c)] : '');
    if (lado === 'yo') { $('decidido').textContent = `Lanzas: ${lista(t.primeras.map(carta))}`; $('decidido').classList.remove('ok'); }
    await lanzarDados(lado, grupo);
    if (t.relanzados.length) {
      for (const d of grupo) if (d.cara === 'trebol') latirDado(d, 1.5, 460, 0.12);
      cartelon(lado, svgIcono('trebol'), 'verde');
      await espera(750);
      await relanzar(lado, t.relanzados.map(i => [grupo[i], t.finales[i]]));
    }
    grupo.forEach((d, i) => { d.vale = t.valores[i]; d.rango = t.rangos[i]; d.palo = t.palos[i]; });
    const cayo = grupo.map(d => d.cayo), igual = grupo.every((d, i) => d.cayo === t.finales[i]);
    if (lado === 'yo') {
      $('decidido').textContent = `Lanzaste: ${lista(t.finales.map(carta))} · ${igual ? 'cayó igual ✓' : 'no coincidió ✗'}`;
      $('decidido').classList.toggle('ok', igual);
    }
    return { tipos: grupo.map(d => d.tipo), ids: grupo.map(d => d.id), ...t, menos, cayo, igual };
  }
  // El ladrón: un dado de la mano de quien perdió vuela a la mano de quien ganó. Lo lanza una vez y vuelve al saco de su dueño.
  async function robar(gana, pierde, d, ladron) {
    const libre = J[gana].mano.findIndex(x => !x), de = hueco(pierde, d.ranura), a = hueco(gana, libre), dueno = d.dueno || pierde;
    if (ladron) latirDado(ladron, 1.5, 460, 0.12);
    cartelon(gana, svgIcono('ladron'), 'noche', 1150);
    // sale de la mano de quien perdió (si estaba tapado se destapa: ahora los dos saben cuál es)
    J[pierde].mano[d.ranura] = null;
    if (pierde === 'yo') { sel.delete(d); mundo.marcarRanura(d.ranura, false); quitarEtiqueta(d.marca); quitarEtiqueta(d.insignia); d.marca = d.insignia = null; d.menos = 0; }
    else if (d.oculto) { const tapa = tapas[d.ranura].position; d.malla.position.set(tapa.x, d.y0 * de.e, tapa.z); d.malla.scale.setScalar(de.e); d.malla.quaternion.copy(d.q); tapar(d.ranura, false); }
    d.malla.visible = true; d.oculto = false; d.elegido = false; d.lado = gana; d.dueno = dueno === gana ? null : dueno;
    soltar(d.malla);
    mover(d.malla, { x: (de.x + a.x) / 2, y: 0.5, z: (de.z + a.z) / 2 }, 0.3, (de.e + a.e) / 2 * 1.2);      // se levanta y cruza la mesa
    await espera(330);
    J[gana].mano[libre] = d; d.ranura = libre;
    mover(d.malla, { x: a.x, y: d.y0 * a.e, z: a.z }, 0.3, a.e);                                        // cae en la mano de quien lo robó
    await espera(340);
    if (gana === 'yo' && d.dueno) d.insignia = insignia(d, 'robado');                                   // en mi mano lleva la etiqueta de su dueña
    rival.reaccion(gana === 'yo' ? 'robada' : 'roba', 2600);
  }

  // --- el choque: la rival elige primero, a escondidas; después elijo yo; y lanzamos a la vez ---
  // La guía del primer choque es una sola frase corta; lo demás lo enseñan las flechas y los dados.
  const GUIA = { 1: 'Toca tus dados y lanza.' };
  // Lo que elige la rival. Ella sí ve lo que valen sus dados, pero no lo que voy a lanzar yo.
  const cuantoSuma = grupo => { const c = cartas(grupo.map(d => d.tipo), grupo.map(d => d.cara), [], 8); return contar(c.valores, c.palos, c.rangos).total; };      // a ojo: su espejo copiará un 8
  const loQueVale = d => (esNumero(d.cara) ? valorDe(d.cara) : d.cara === 'rayo' ? RAYO : d.cara === 'comodin' ? COMODIN_SOLO : d.cara === 'espejo' ? 8 : d.cara === 'estrella' ? 6 : d.cara === 'escudo' ? 5 : d.cara === 'calavera' ? 2 : d.cara === 'nada' ? 0 : 1);
  function grupos(mano, tope) {                // todos los grupos posibles de 1 a «tope» dados de su mano
    const todos = [];
    for (let m = 1; m < (1 << mano.length); m++) {
      const g = mano.filter((_, i) => m & (1 << i));
      if (g.length <= tope) todos.push(g);
    }
    return todos;
  }
  // Nivel 3: ya no juega sin pensar, y mira la cinta. Con un golpe doble en juego se lanza más («grande»); si el golpe doble
  // es el premio que viene, suelta poco y guarda («guarda»). Los números de cada modo están en rival.js.
  function iaElige(mano) {
    if (guion.imo && st.partidas === 1 && unaVez('imo')) return mano.slice(0, guion.imo);
    const grande = id => PREMIOS[id].golpe >= 2, modo = grande(st.cinta[0]) ? 'grande' : grande(st.cinta[1]) ? 'guarda' : 'normal';
    const e = IMO.juega[modo], r = Math.random(), todos = grupos(mano, MAX_TIRO);
    st.modoRival = modo;
    if (r < e.todo) return todos.filter(g => g.length === Math.min(MAX_TIRO, mano.length)).sort((a, b) => cuantoSuma(b) - cuantoSuma(a))[0];      // va con todo
    if (r < e.todo + e.suelta) return [mano.find(d => d.cara === 'escudo' && Math.random() < 0.5) || [...mano].sort((a, b) => loQueVale(a) - loQueVale(b))[0]];   // suelta poco y guarda lo bueno
    if (r < e.todo + e.suelta + e.azar) return barajar([...mano]).slice(0, 1 + Math.floor(Math.random() * Math.min(2, mano.length)));       // sin pensar
    // lo sensato: sus dos mejores dados, y un tercero solo si de verdad suma
    return todos.map(g => ({ g, v: cuantoSuma(g) - (g.length < 2 && mano.length >= 2 ? 99 : e.tercero * Math.max(0, g.length - 2)) })).sort((a, b) => b.v - a.v)[0].g;
  }
  // La rival también gira sus dados (si su nivel le da giros): con dos o más dados flojos en la mano, los lanza otra vez.
  // Se ve que lo hace y cuántos gira; no lo que le sale.
  const esFlojo = d => d.cara === 'nada' || (esNumero(d.cara) && valorDe(d.cara) <= SE_RELANZA);
  const brincar = (m, alto = 0.14, ms = 380) => { const p = m.position.clone(); mover(m, { x: p.x, y: p.y + alto, z: p.z }, ms / 2000); setTimeout(() => mover(m, p, ms / 2000), dura(ms / 2)); };
  async function giraRival() {
    const j = J.rival, flojos = enMano('rival').filter(esFlojo);
    if (j.giros < 1 || flojos.length < 2) return;
    if (guion.imo && st.partidas === 1 && st.turno === 1) return;      // en las capturas de una jugada concreta (?imo=…) no cambia su mano
    j.giros--;
    const antes = flojos.map(d => d.cara), caras = sortear(flojos.map(d => d.tipo));      // ← el servidor decide lo que sale
    historia.push({ turno: st.turno, que: 'gira', lado: 'rival', ids: flojos.map(d => d.id), antes, despues: caras, quedan: j.giros });
    rival.reaccion('descarta', 2200); latir('placaRival'); pintarEstado();
    cartelon('rival', `↻ <b>${flojos.length}</b>`, 'noche', 1000, mundo.aPantalla(MESA.manoRival.x, 0.42, MESA.manoRival.z));
    for (const d of flojos) brincar(d.oculto ? tapas[d.ranura] : d.malla);
    await espera(480);
    flojos.forEach((d, i) => {
      d.cara = caras[i]; posar(d);
      if (!d.oculto) { const h = hueco('rival', d.ranura); soltar(d.malla); d.malla.quaternion.copy(d.q); d.malla.position.set(h.x, d.y0 * h.e, h.z); }      // un dado mío que me robó: se ve lo que le salió
    });
    await espera(240);
  }
  // La cara que pone al elegir es una pista: confiada si va fuerte para los dados que empujó, preocupada si va floja
  // (los números, en IMO.pista). Casi siempre es verdad; a veces finge.
  function pista(grupo) {
    const t = cuantoSuma(grupo), k = Math.max(0, Math.min(MAX_TIRO, grupo.length) - 1), de = t >= IMO.pista.confia[k] ? 'confia' : t <= IMO.pista.duda[k] ? 'duda' : 'elige';
    if (de === 'elige' || Math.random() < (IMO.sincera ?? 1)) return de;
    return de === 'confia' ? 'duda' : 'confia';
  }
  // Sus dados elegidos avanzan tapados hacia la mesa: se ve cuántos son y cuáles son (su tapa toma el color y la marca del dado),
  // pero no lo que marcan. Salen un momento después del aviso del premio, para que primero se vea qué está en juego.
  const EMPUJE = { z: 0.2, paso: 0.27, escala: 1.6 };
  function empujar(grupo) {
    grupo.forEach((d, k) => {
      // casi todos van tapados (se mueve su cubo con «?»); un dado que me robó va a la vista.
      // Salen de la bandeja y se ponen en fila delante de ella, más grandes: así se ve bien cuáles son
      const m = d.oculto ? tapas[d.ranura] : d.malla, h = hueco('rival', d.ranura), e = h.e * EMPUJE.escala, y = (d.oculto ? apoyo(TIPOS.misterio, m.quaternion) : d.y0) * e;
      setTimeout(() => {
        if (J.rival.mano[d.ranura] !== d) return;
        if (d.oculto) m.material = tapaDe(d.tipo);
        mover(m, { x: MESA.manoRival.x + (k - (grupo.length - 1) / 2) * EMPUJE.paso, y, z: h.z + EMPUJE.z }, 0.32, e);
      }, dura(460 + k * 90));
    });
  }

  async function turno() {
    st.turno++;
    limpiarMesa(); pintarEstado();
    $('ronda').textContent = `Choque ${st.turno}`;
    // 0. el premio de este choque, a la vista de los dos
    const premio = st.cinta[0], P = PREMIOS[premio];
    marcarDado();
    await giraRival();                                                  // la rival puede girar sus dados antes de elegir
    anunciarPremio();
    // 1. la rival elige primero y empuja sus dados tapados; ya no los cambia
    const suyos = iaElige(enMano('rival')).sort((a, b) => a.ranura - b.ranura), cara = pista(suyos), g = guiando() && GUIA[st.turno];
    st.elegidosRival = suyos.map(d => d.id);
    empujar(suyos);
    // su cara es la pista de siempre; si no dice nada con ella, comenta el premio
    const momento = cara === 'elige' && IMO.frases['elige_' + premio] ? 'elige_' + premio : cara;
    setTimeout(() => { if (st.fase === 'elige') rival.reaccion(momento, g ? 0 : 3400, g || ''); }, dura(400));
    // 2. yo elijo de 1 a 3 dados (antes puedo girar o descartar)
    st.fase = 'elige'; sel.clear(); pintarSeleccion(); pintarBoton(); senalar('mano');
    await decidir();
    senalar(null);
    const mios = [...sel].sort((a, b) => a.ranura - b.ranura);
    sel.clear(); st.fase = 'lanzando'; pintarBoton();
    // 3. los dos lanzan a la vez. El servidor resuelve el choque entero (el espejo de uno copia el dado más alto del otro)
    rival.reaccion('tira', 1400);
    const datos = grupo => grupo.map(d => ({ tipo: d.tipo, cara: d.cara, menos: d.menos || 0 }));
    const res = chocar({ yo: datos(mios), rival: datos(suyos) }, st.partidas === 1 && unaVez('re') ? guion.re : {});      // ← la cuenta la hace el servidor
    const [mio, suyo] = await Promise.all([lanzarGrupo('yo', mios, res.yo), lanzarGrupo('rival', suyos, res.rival)]);
    //    primero las sumas, las dos al mismo tiempo
    await Promise.all([sumar('yo', mios, res.yo), sumar('rival', suyos, res.rival)]);

    // 4. el choque: ya están las sumas; ahora, el premio y el golpe
    st.fase = 'choque'; pintarBoton();
    const tY = mio.cuenta.total, tR = suyo.cuenta.total;
    const reg = { turno: st.turno, que: 'choque', yo: mio, rival: suyo, elegidosRival: st.elegidosRival, premio, cinta: [...st.cinta], gana: null, golpe: 0, bloqueado: false, quemado: false, cura: false, robado: null };
    await espera(380);
    if (tY === tR) {                                                    // empate: nadie pierde vida y el premio pasa de largo
      cartel('Empate', 'empate'); rival.reaccion('empate_choque', 3000);
      $('premio0').classList.add('sale');
    } else {
      const ganoYo = tY > tR, gana = ganoYo ? 'yo' : 'rival', pierde = ganoYo ? 'rival' : 'yo';
      const cuanto = cuantoGolpea((ganoYo ? mio : suyo).cuenta, premio);
      cartel(ganoYo ? '¡Ganas!' : `Gana ${IMO.nombre}`, ganoYo ? 'gano' : 'pierdo');
      latirTotal(gana);
      reg.gana = gana; reg.golpe = cuanto;
      const placa = ganoYo ? 'placaRival' : 'placaYo', miPlaca = ganoYo ? 'placaYo' : 'placaRival', pod = (ganoYo ? mio : suyo).poderes, dadosGana = ganoYo ? mios : suyos;
      // el premio sale de la cinta y cae sobre quien perdió; el golpe doble, además, se nota
      await espera(300);
      premioVuela(centroDe(placa));
      if (P.golpe >= 2) { cartelon(gana, `<b>−${P.golpe}</b>`, 'rosa grande', 1100); rayos(puntoTotal(gana), 'rosa', 800); temblar(1.3); }
      await espera(P.golpe >= 2 ? 520 : 400);
      if (J[pierde].escudos > 0 && pod.includes('fuego')) {           // el fuego quema el escudo: el golpe pega igual
        J[pierde].escudos--; reg.quemado = true;
        for (const d of dadosGana) if (d.regla.poder === 'fuego') latirDado(d, 1.5, 460, 0.12);
        cartelon(gana, `${svgIcono('fuego')}${svgIcono('escudo')}`, 'fuego', 1150); rayos(centroDe(placa), 'rojo', 800); temblar(1.1);
        pintarEstado();
        await espera(680);
      }
      if (J[pierde].escudos > 0 && !reg.quemado) {                    // el escudo para el golpe entero
        J[pierde].escudos--; reg.bloqueado = true;
        rayos(centroDe(placa), 'celeste', 800);
        flotar('0', ganoYo ? 'en-rival' : 'en-mi');
      } else {
        J[pierde].vida = Math.max(0, J[pierde].vida - cuanto);
        flotar('−' + cuanto, ganoYo ? 'en-rival' : 'en-mi');
        temblar(cuanto >= 2 ? 2 : 1); if (!ganoYo) velo('rosa');
      }
      latir(placa);
      if (reg.bloqueado) rival.reaccion(ganoYo ? 'escudo' : 'pierde_choque', 3200);
      else if (ganoYo) rival.reaccion(J.rival.vida <= 0 ? 'pierde' : J.rival.vida <= 2 ? 'vida_baja' : 'pierde_choque', 2800);
      else rival.reaccion(J.yo.vida <= 0 ? 'gana' : 'gana_choque', 2800);
      // lo demás que se lleva quien ganó, si la partida sigue: el dulce cura, y el ladrón (el dado o el premio) roba un dado
      if (J[pierde].vida > 0 && pod.includes('dulce') && J[gana].vida < VIDA) {
        await espera(560);
        const d = dadosGana.find(x => x.regla.poder === 'dulce');
        latirDado(d, 1.5, 460, 0.12); cartelon(gana, `${svgIcono('corazon')} <b>+1</b>`, 'dulce', 1150);
        volar(svgIcono('corazon'), 'rosa grande', puntoDado(d), centroDe(miPlaca), 560);
        await espera(520);
        J[gana].vida++; reg.cura = true; pintarEstado(); latir(miPlaca); rayos(centroDe(miPlaca), 'rosa', 700);
      }
      if (J[pierde].vida > 0 && (pod.includes('ladron') || P.roba)) {
        await espera(560);
        const mano = enMano(pierde), elDado = dadosGana.find(x => x.regla.poder === 'ladron') || null;
        if (mano.length) {
          const d = mano[alAzar(mano.length)];                         // ← lo elige el servidor
          reg.robado = { id: d.id, tipo: d.tipo, cara: d.cara, de: pierde, por: elDado ? 'dado' : 'premio' };
          await robar(gana, pierde, d, elDado);
        }
      }
    }
    reg.vida = { yo: J.yo.vida, rival: J.rival.vida }; reg.escudos = { yo: J.yo.escudos, rival: J.rival.escudos };
    pintarEstado();
    await espera(1000);
    if (J.yo.vida <= 0 || J.rival.vida <= 0) { historia.push(reg); return fin(); }

    // 5. se recoge la mesa y la cinta avanza. Empieza otro turno: lo usado y lo descartado vuelve al saco, y cada uno roba 2 dados
    limpiarMesa(); st.fase = 'roba'; pintarBoton();
    avanzarCinta(); reg.cintaDespues = [...st.cinta];
    await espera(520);                                                  // los dados de la mesa vuelan a su saco
    rellenarSacos();
    reg.roban = { yo: llegar('yo', false, null, ROBA).length, rival: llegar('rival', true, null, ROBA).length };
    historia.push(reg); pintarEstado();
    await espera(460);
    turno();
  }
  function latirTotal(lado) {                  // el total que gana el choque da un último golpe
    const el = $(lado === 'yo' ? 'totalYo' : 'totalRival'), k = +el.style.getPropertyValue('--k') || 1;
    if (!calma) el.animate([{ transform: `translate(-50%, -50%) scale(${k})` }, { transform: `translate(-50%, -50%) scale(${k * 1.45})`, offset: 0.35 }, { transform: `translate(-50%, -50%) scale(${k})` }], { duration: dura(520), easing: 'ease-out' });
  }

  function fin() {                             // solo se termina cuando alguien se queda sin vida
    st.fase = 'fin'; pintarBoton(); senalar(null);
    for (const d of [...J.yo.todos, ...J.rival.todos]) if (d.menos) { d.menos = 0; quitarEtiqueta(d.marca); d.marca = null; }
    const gano = J.yo.vida > J.rival.vida, choques = plural(st.turno, 'choque', 'choques');
    const seg = Math.round((performance.now() - st.inicio) / 1000), duro = seg >= 60 ? `${Math.floor(seg / 60)} min ${seg % 60} s` : `${seg} s`;
    st.duro = seg;
    $('finTitulo').textContent = gano ? '¡Ganaste!' : 'Perdiste';
    $('finTexto').textContent = `${choques} · ${duro}`;
    setTimeout(() => { $('fin').hidden = false; }, 900);
  }

  // --- antes de la partida: elegir 3 dados especiales entre los 5 que se ofrecen. Cada tarjeta enseña las caras del dado
  //     y lo que hace, en cuatro o cinco palabras ---
  const cartaDe = id => {
    const d = DADOS[id], c = d.color || { cuerpo: '#ffffff', tinta: '#18244f' };
    return `<button class="carta" type="button" data-id="${id}" aria-pressed="false"><span class="ficha" style="background:${c.cuerpo};color:${c.tinta}">${marcaHtml(d.icono || d.muestra)}</span><b>${nombreCorto(d)}</b><span class="caras" style="background:${c.cuerpo};color:${c.tinta}">${carasDe(d)}</span><span>${d.breve || d.corto}</span></button>`;
  };
  const marcadas = () => [...$('oferta').querySelectorAll('[aria-pressed="true"]')].map(c => c.dataset.id);
  let alElegir = null;
  function pintarEleccion() {
    const n = marcadas().length;
    $('jugar').disabled = n !== ELIGE; $('jugar').textContent = n === ELIGE ? '¡A jugar!' : n ? `Elige ${ELIGE - n} más` : `Elige ${ELIGE}`;
  }
  function elegirDados() {
    const fijados = pedido('dados').filter(t => DADOS_CON_PODER.includes(t));
    if (fijados.length === ELIGE) { st.oferta = fijados; return Promise.resolve(fijados); }      // ?dados=… (pruebas y capturas)
    st.oferta = ofrecer(st.partidas === 0 ? pedido('oferta') : null);     // ← los 5 que se ofrecen los decide el servidor
    $('oferta').innerHTML = st.oferta.map(cartaDe).join('');
    pintarEleccion();
    $('elegir').hidden = false;
    return new Promise(r => { alElegir = r; });
  }
  $('oferta').addEventListener('click', e => {
    const c = e.target.closest('.carta');
    if (!c) return;
    const si = c.getAttribute('aria-pressed') === 'true';
    if (!si && marcadas().length >= ELIGE) return;                     // ya hay 3: para cambiar, primero se suelta uno
    c.setAttribute('aria-pressed', String(!si)); pintarEleccion();
  });
  $('jugar').addEventListener('click', () => {
    const ids = marcadas();
    if (ids.length !== ELIGE || !alElegir) return;
    $('elegir').hidden = true;
    const r = alElegir; alElegir = null; r(ids);
  });

  async function nuevaPartida() {
    for (const lado of ['yo', 'rival']) if (J[lado]) for (const d of J[lado].todos) { soltar(d.malla); mundo.escena.remove(d.malla); }
    for (const t of [...etiquetas]) quitarEtiqueta(t);
    for (let i = 0; i < MANO; i++) { mundo.marcarRanura(i, false); tapar(i, false); }
    const primera = st.partidas === 0;
    st.fase = 'espera'; st.cinta = []; sel.clear(); $('cinta').classList.add('vacia');
    if (J.yo) { limpiarMesa(); pintarBoton(); }                        // se recoge lo que quedó del último choque
    // mi saco: los 12 dados de la baraja y los 3 especiales que elijo ahora. La primera vez, mis 3 elegidos salen en la primera mano
    const elegidos = await elegirDados();
    st.elegidos = elegidos;
    const baraja = barajar([...SACO_BASE]), orden = primera ? [baraja[0], elegidos[0], elegidos[1], baraja[1], elegidos[2], ...baraja.slice(2)] : barajar([...SACO_BASE, ...elegidos]);
    const hacer = (lado, tipos) => {
      const todos = tipos.map(t => crearDado(lado, t)), suya = lado === 'rival';
      return { vida: VIDA, escudos: suya ? IMO.escudos || 0 : 0, giros: suya ? IMO.giros || 0 : GIROS, descartes: suya ? 0 : DESCARTES, saco: [...todos], usados: [], mano: Array(MANO).fill(null), todos };
    };
    const mios = pedido('mano'), suyos = pedido('rival');
    J.yo = hacer('yo', mios.length ? mios : orden);
    J.rival = hacer('rival', suyos.length ? suyos : primera ? [...IMO.saco] : barajar([...IMO.saco]));
    st.partidas++; st.turno = 0; enMesa = []; historia.length = 0;
    limpiarMesa(); $('decidido').textContent = 'Lo que muestra tu mano ya está decidido'; $('decidido').classList.remove('ok');
    // la cinta: tres premios a la vista. En la primera partida, con la guía, salen en orden: golpe, golpe doble y ladrón
    const deGuia = primera && conGuia && !guion.cinta.length ? ['golpe', 'doble', 'ladron'] : null;
    st.cinta = Array.from({ length: VE_CINTA }, (_, i) => (deGuia ? deGuia[i] : sigPremio()));
    pintarCinta();
    // al empezar, los 5 primeros dados de cada saco: los míos a la vista, los de la rival tapados
    llegar('yo', false, primera ? guion.caras.yo : null); llegar('rival', true, primera ? guion.caras.rival : null);
    if (primera) for (const [lado, j] of Object.entries(J)) { if (guion.vida[lado].length) j.vida = Math.max(1, Math.min(VIDA, guion.vida[lado][0])); if (guion.escudos[lado].length) j.escudos = guion.escudos[lado][0]; }
    st.inicio = performance.now();
    turno();
  }
  $('otraVez').addEventListener('click', () => { $('fin').hidden = true; conGuia = false; nuevaPartida(); });

  await rival.listo;
  requestAnimationFrame(cuadro);
  nuevaPartida();

  // Para las pruebas automáticas: tocar un dado de mi mano y mirar cómo va la partida.
  window.__juego = {
    st, J, sel, mundo, rival, historia, tocar: i => alternar(J.yo.mano[i]),
    mano: () => J.yo.mano.map(d => (d ? d.tipo : null)),
    caras: () => J.yo.mano.map(d => (d ? d.cara : null)),
    ids: () => J.yo.mano.map(d => (d ? d.id : null)),
    idsRival: () => J.rival.mano.map(d => (d ? d.id : null)),
    marcado: () => J.yo.mano.findIndex(d => d && d.menos),
    manoRival: () => J.rival.mano.map(d => (d ? (d.oculto ? '?' : d.tipo) : null)),      // lo que ve el jugador: dados tapados, salvo los que la rival le robó
    prestados: () => [...J.yo.todos, ...J.rival.todos].filter(d => d.dueno).map(d => ({ id: d.id, dueno: d.dueno, loTiene: d.lado })),
    // Solo para las pruebas: lo que la rival tiene de verdad. El servidor del local no le mandaría esto al teléfono.
    secretoRival: () => J.rival.mano.map(d => (d ? { id: d.id, tipo: d.tipo, cara: d.cara } : null)),
    usados: () => ({ yo: J.yo.usados.length, rival: J.rival.usados.length }),
    // la cinta, lo que se ve de los dados que la rival empujó (cuáles son) y la pantalla de elegir dados
    cinta: () => [...st.cinta],
    empujados: () => J.rival.mano.filter(d => d && st.elegidosRival.includes(d.id)).map(d => d.tipo),
    oferta: () => [...(st.oferta || [])], elegidos: () => [...(st.elegidos || [])], eligiendo: () => !$('elegir').hidden,
    elegir: ids => { for (const c of $('oferta').querySelectorAll('.carta')) c.setAttribute('aria-pressed', String(ids.includes(c.dataset.id))); pintarEleccion(); $('jugar').click(); },
  };
}

arrancar();
