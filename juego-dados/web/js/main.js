// Mesa de dados 3D · prueba jugable: UNA PARTIDA DE 10 RONDAS de «El reto», con tienda entre ronda y ronda.
// (Ideas de Edgar, 24/12/2026: «elimina la cinta… ahora Imo inicialmente juega una cantidad de dados normales y de combo
// que da entre 80 y 120 pts en la primera ronda… nosotros deberemos con 5 jugadas de dados igualar y superar esa
// puntuación»; «podemos jugar manos de hasta 5 dados, pero cada jugada, Imo suelta un dado extra»; «los items de la
// tienda, que irán justo donde iba la antigua cinta, nos dan mejoras… usando los mismos items pixel de la tienda».)
//   · Se empieza desde cero: la baraja de 12 dados (3 de cada palo, con las 52 cartas) solo con sus cartas y 20 HUECOS.
//   · En cada ronda LA RIVAL JUEGA PRIMERO: pone sus dados en la mesa (rival.js) y lo que suman es la puntuación a batir.
//   · Yo tengo 5 JUGADAS de hasta 5 dados. Si con una igualo o supero su total, gano la ronda; si no, ella suelta un
//     dado más. Si se me acaban las jugadas, se acaba la partida.
//   · Al ganar una ronda se cobran monedas y se abre la TIENDA: caras de habilidad para los huecos, dados especiales,
//     OBJETOS (los dibujos en pixel de la tienda del local, con un efecto nuevo) y otras mejoras (reglas.js).
// Una jugada, por dentro:
//   0. Vuelven al saco los dados usados y los descartados, y la mano se llena.
//   1. Elijo mis dados (el orden importa: el primero es «el primer dado lanzado»). Antes puedo «Girar» (se lanzan otra
//      vez en mi mano) o «Descartar» (salen y llegan otros del saco), o usar un objeto que se toca (la Señorita mochi).
//   2. Lanzo: los dados caen con lo que ya mostraban. Se suman, dado por dado, a mi total; después el combo y los ×2.
//   3. Mis poderes actúan sobre la mesa de la rival (la calavera rompe su dado más alto, el ladrón le roba, el fuego
//      quema su combo…) y su total baja.
//   4. Si mi total ya iguala o supera el suyo, gané la ronda. Si no, ella responde: suelta un dado más.
// Los dados de la mano YA muestran lo que valen (sale al azar cuando llegan) y se lanzan con ese mismo resultado.
//
// POCO TEXTO (Edgar, 23/12/2026): «el juego debe entenderse por sí solo… todo debe ser más visual que texto». En la pantalla
// de juego no hay párrafos: lo que pasa lo cuentan los dados (se suman, se voltean, vuelan). Solo quedan nombres cortos.
import { puedeDibujar3D } from './compat.js';
import { crearPantalla } from './pantalla.js';
import { crearEscena, MESA, CALIDADES } from './escena.js';
import { TIPOS, formar, texturaDado, planearTiro, caraArriba, orientacionFinal, apoyo } from './dados.js';
import { IMO, crearRival } from './rival.js';
import { ASPECTOS, ORDEN_ASPECTOS } from './aspectos.js';
import { DADOS, JUGADAS, HABILIDADES, HABILIDADES_DE_CARA, PALOS, OBJETOS, OBJETOS_RIVAL, MAX_OBJETOS, RONDAS, TURNOS, MANO, MAX_TIRO, GIROS, DESCARTES, RAYO, HUECO, TIENDA, OTRAS_OFERTAS, RESPUESTA, SEGUNDA, GALLETAS, CALCULABOT,
  esNumero, valorDe, sitios, aRelanzar, decir, definir, nuevaCorrida, comprar, puedeComprar, precioDe, ventaDe, vender, objetivos, premioDeRonda, jugadasDe, cuentaDeJugada, cuentaDeGrupo, totalDeTablero, masAltoDeTablero, atacar, cambiar, sePuedeCambiar, soltarEnMesa } from './reglas.js';
import { svgIcono } from './iconos.js';
import { sortear, lanzar as lanzarEnServidor, elegir as alAzar, mezclar, mesaDeLaRival, respuesta as respuestaDeLaRival, ofertas as ofertasDelServidor } from './servidor-de-prueba.js';
import { MANIQUI } from './maniqui.js';
import { crearSonido } from './sonido.js';

const $ = id => document.getElementById(id);
// ?vel=4 hace que todo vaya 4 veces más rápido. Solo lo usan las pruebas automáticas, para jugar muchas partidas.
const VEL = Math.max(0.25, +new URLSearchParams(location.search).get('vel') || 1);
// «vez» cambia cuando se abandona una partida (salir al menú): lo que estaba esperando para seguir ya no sigue.
let vez = 0;
const espera = ms => { const v = vez; return new Promise(r => setTimeout(() => { if (v === vez) r(); }, ms / VEL)); };
// lo mismo para lo que se deja programado «para dentro de un rato» dentro de una partida
const luego = (f, ms) => { const v = vez; return setTimeout(() => { if (v === vez) f(); }, ms); };
const dura = ms => ms / VEL;
const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;      // quien pide menos movimiento no ve temblores ni destellos
const lista = a => (a.length > 1 ? a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1] : String(a.length ? a[0] : 'nada'));
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const barajar = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const marcaHtml = cara => (esNumero(cara) ? String(cara) : cara === 'nada' ? '–' : svgIcono(cara));
// Mi saco: al empezar, los 12 dados de la baraja con sus huecos. Lo demás se compra en la tienda, entre ronda y ronda.

async function arrancar() {
  const pantalla = crearPantalla($('juego'));
  if (!puedeDibujar3D()) { $('sin3d').hidden = false; return; }
  await Promise.race([document.fonts.load('900 80px Poppins'), espera(1500)]).catch(() => {});

  // Solo para sacar capturas de una jugada concreta (en el juego normal no se usa nada de esto):
  //   ?limpio=1               esconde los datos de la prueba
  //   ?mano=picas1,espejo,…   el orden de mi saco en la primera ronda (los 5 primeros son mi mano)
  //   ?caras=5.k.2.c.e        lo que muestra mi primera mano (un número; a, j, q, k = esas cartas; c = calavera,
  //                           e = estrella, t = trébol, s = escudo, w = comodín, h = hueco, n = nada, m = espejo, r = rayo)
  //   ?re=6.6                 lo que sale al relanzar por el trébol en mi primera jugada
  //   ?giro=6.k               lo que sale la primera vez que giro dados; ?llegan=5.a  lo que muestran los dados que llegan en mi primer descarte
  //   ?lag=2                  qué hueco de mi mano marca Imo en la primera jugada (de 0 a 4)
  //   ?imo=mando,control      los objetos que trae Imo en la primera ronda («?imo=» = ninguno); ?pone=40-45  entre cuánto y cuánto suma lo que pone
  //   ?ronda=5                la ronda (y el nivel de Imo) en que empieza la partida; ?monedas=12  con cuántas monedas
  //   ?compras=cara-escudo:0,dado-picante,objeto-calculabot   lo que ya traigo comprado (artículo y, tras «:», a qué dado mío se le aplica)
  //   ?tienda=1               abre la tienda nada más empezar; ?oferta=cara-estrella,objeto-mochi,…  lo que ofrece la primera tienda
  const consulta = new URLSearchParams(location.search);
  // Si la dirección pide algo de esto (o «?jugar=1»), se entra directo a jugar, sin pasar por la portada: lo usan las pruebas.
  const DIRECTO = ['jugar', 'ronda', 'tienda', 'mano', 'caras', 'compras', 'imo', 'pone', 'lag', 'pose', 'plantilla', 'limpio', 're', 'giro', 'llegan', 'monedas', 'oferta'].some(k => consulta.has(k));
  $('juego').classList.toggle('limpio', consulta.has('limpio'));
  const LETRA = { c: 'calavera', e: 'estrella', t: 'trebol', s: 'escudo', n: 'nada', h: HUECO, m: 'espejo', r: 'rayo', w: 'comodin', a: 'A', j: 'J', q: 'Q', k: 'K' };
  const leer = s => (s || '').split('.').filter(Boolean).map(p => LETRA[p] || +p);
  const guion = {
    caras: leer(consulta.get('caras')), re: leer(consulta.get('re')), giro: leer(consulta.get('giro')), llegan: leer(consulta.get('llegan')), lag: consulta.get('lag'),
    imo: consulta.has('imo') ? consulta.get('imo').split(',').filter(o => OBJETOS_RIVAL[o]) : null,
    pone: consulta.has('pone') ? consulta.get('pone').split('-').map(Number).filter(n => n > 0) : null, usado: {},
  };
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
    return { animada: p, quieta: p };
  };
  let pose = conLineas ? 'reposo' : consulta.get('pose') || (almohadilla.startsWith('maniqui-') ? almohadilla.slice(8) : '');
  if (!MANIQUI[pose]) pose = '';
  if (pose) IMO.arte = arteManiqui(pose, conLineas);
  const mundo = crearEscena($('lienzo'), $('fondo'), { nombreRival: IMO.nombre });
  const T = mundo.T;
  const rival = crearRival(IMO, { capa: $('capaRival'), img: $('rivalImg'), globo: $('globo'), emote: $('emote'), gota: $('gota'), capaEncima: $('capaRivalEncima'), imgEncima: $('rivalEncimaImg') });

  // --- el sonido: la música de fondo y un efecto para cada cosa que pasa (sonido.js). Despierta con el primer toque ---
  const sonido = crearSonido();
  const son = (nombre, o) => sonido.tocar(nombre, o);
  for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) document.addEventListener(ev, () => sonido.despertar(), { capture: true, passive: true });
  // todos los botones suenan al tocarlos; los que tienen su propio sonido (lanzar, comprar, elegir…) lo ponen ellos
  $('juego').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b && !b.disabled && !b.matches('.carta, .dadito, #lanzar, #girar, #descartar, #jugar, #continuar, #otrasOfertas, #otraHoja, #cerrarReglas, #seguir')) son('toque');
  }, true);
  // Lo que dice la rival suena: unos pitidos cortos, tantos como palabras. (Es su «voz».)
  const reacciona = (momento, ms, fraseFija) => {
    const frase = rival.reaccion(momento, ms, fraseFija);
    son('habla', { n: String(frase || '').split(/\s+/).length, en: 0.05 });
    return frase;
  };

  // --- los dados: un material por dado y por dueño, hecho cuando hace falta (los dados cambian con la tienda y con la ronda) ---
  const materiales = { yo: {}, rival: {} };
  function pintarMaterial(lado, id) {
    const a = ASPECTOS[ORDEN_ASPECTOS[iAspecto]], m = materiales[lado][id];
    const color = (lado === 'rival' && DADOS[id].colorRival) || DADOS[id].color || (lado === 'yo' ? a.dado : a.dadoRival);     // las cartas y los especiales tienen su propio color
    if (m.map) m.map.dispose();
    m.map = texturaDado(TIPOS[id], color.cuerpo, color.tinta); m.needsUpdate = true;
  }
  function materialDe(lado, id) {
    if (!materiales[lado][id]) { materiales[lado][id] = new T.MeshStandardMaterial({ roughness: 0.36, metalness: 0 }); pintarMaterial(lado, id); }
    return materiales[lado][id];
  }
  // Un dado con sus propias caras: se apunta en las reglas, se le da forma y, si ya estaba dibujado, se vuelve a pintar.
  function fabricar(lado, id, base, caras) {
    definir(id, base, caras); formar(id);
    if (materiales[lado][id]) pintarMaterial(lado, id);
    return id;
  }
  let serie = 0;
  function crearDado(lado, tipo) {
    const malla = new T.Mesh(TIPOS[tipo].geometria, materialDe(lado, tipo));
    malla.castShadow = true; malla.visible = false; mundo.escena.add(malla);
    return posar({ id: ++serie, lado, tipo, def: TIPOS[tipo], regla: DADOS[tipo], malla, ranura: -1, cara: DADOS[tipo].muestra, menos: 0, e: 1 });
  }
  // Cómo descansa un dado en la mano: con la cara que le tocó hacia arriba.
  function posar(d) { d.q = orientacionFinal(d.def, d.cara); d.y0 = apoyo(d.def, d.q); return d; }

  // --- el aspecto de la mesa: cada rival trae la suya; para probar se cambia con el botón o con #ramen, #cafe, #arcade o #prueba ---
  const pedidoPorDireccion = ORDEN_ASPECTOS.indexOf(location.hash.slice(1));
  let iAspecto = pedidoPorDireccion >= 0 ? pedidoPorDireccion : Math.max(0, ORDEN_ASPECTOS.indexOf(IMO.mesa));
  function ponerAspecto() {
    const a = ASPECTOS[ORDEN_ASPECTOS[iAspecto]];
    mundo.ponerAspecto(a);
    for (const lado in materiales) for (const id in materiales[lado]) pintarMaterial(lado, id);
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

  // --- letreros fijos: los símbolos de los botones y la hoja de «Reglas» ---
  $('sacoYo').insertAdjacentHTML('afterbegin', svgIcono('saco'));
  for (const [id, icono] of [['girar', 'giro'], ['descartar', 'cambio']]) $(id).firstElementChild.insertAdjacentHTML('afterbegin', svgIcono(icono));
  for (const id of ['misMonedas', 'tiendaMonedas']) $(id).insertAdjacentHTML('beforebegin', svgIcono('moneda'));
  $('otrasOfertas').innerHTML = `${svgIcono('giro')}<span>${svgIcono('moneda')}${OTRAS_OFERTAS}</span>`;
  const lagDef = HABILIDADES[IMO.habilidad] || null;
  let habilidad = null;                        // la habilidad de la rival en esta ronda (la trae su objeto «Mando de Imo»)
  // Un objeto se dibuja con su dibujo en pixel (el mismo de la tienda del local). Lo que hace, con el nombre de la rival.
  const pix = (o, clase = 'pix') => `<img class="${clase}" src="arte/objetos/obj-${o.n}.png" alt="" draggable="false">`;
  const breveDe = o => o.breve.replace(/la rival/g, IMO.nombre);
  // Un dado especial en una tarjeta: su nombre sin «Dado», y sus caras en fila.
  const nombreCorto = d => { const n = d.nombre.replace('Dado ', ''); return n[0].toUpperCase() + n.slice(1); };
  const carasDe = d => [...new Set(d.caras)].sort((a, b) => (typeof a === 'number' ? a : 99) - (typeof b === 'number' ? b : 99)).map(x => `<i>${marcaHtml(x)}</i>`).join('');
  // La hoja de reglas casi no tiene frases: cada regla es un dibujo (la carta, el símbolo, el objeto) y tres o cuatro palabras.
  const naipe = (carta, palo) => `<i class="naipe"${palo ? ` style="color:${PALOS[palo].tinta}"` : ''}>${carta}${palo ? svgIcono(PALOS[palo].icono) : ''}</i>`;
  const ficha = (marca, fondo = '#FAF6F0', tinta = '#18244f') => `<span class="ficha" style="background:${fondo};color:${tinta}">${marca}</span>`;
  const fila = (marca, texto, extra = '', clase = '') => `<li class="dado${clase ? ' ' + clase : ''}">${marca}<span>${texto}</span>${extra ? `<em>${extra}</em>` : ''}</li>`;
  const EJEMPLO = {
    par: [[7, 'picas'], [7, 'corazones']], doblePar: [[7, 'picas'], [7, 'corazones'], ['Q', 'diamantes'], ['Q', 'treboles']], color: [[2, 'corazones'], [9, 'corazones'], ['K', 'corazones']],
    escalera: [[4, 'picas'], [5, 'corazones'], [6, 'diamantes']], trio: [[9, 'picas'], [9, 'corazones'], [9, 'diamantes']], full: [['K', 'picas'], ['K', 'corazones'], ['K', 'diamantes'], [4, 'picas'], [4, 'treboles']],
    escaleraColor: [['J', 'picas'], ['Q', 'picas'], ['K', 'picas']], poker: [[9, 'picas'], [9, 'corazones'], [9, 'diamantes'], [9, 'treboles']],
  };
  const precio = n => `${svgIcono('moneda')}${n}`;
  $('listaPartida').innerHTML = fila(ficha(RONDAS), `${RONDAS} rondas, cada vez más difíciles`) + fila(ficha(svgIcono('moneda'), '#FFC928'), 'Al ganar: monedas y tienda');
  $('listaReto').innerHTML = fila(ficha('1.º', '#F5BE14'), `${IMO.nombre} juega primero`) + fila(ficha(svgIcono('jugada'), '#fff', '#EA5BA6'), `${TURNOS} jugadas de hasta ${MAX_TIRO} dados`)
    + fila(ficha('≥'), 'Iguala o supera su total') + fila(ficha('+1', '#F5BE14'), `Si no, ${IMO.nombre} suelta un dado`);
  $('listaValores').innerHTML = `<li class="valen"><span>${naipe(2)}–${naipe(10)} <b>= su número</b></span><span>${naipe('J')}${naipe('Q')}${naipe('K')} <b>= 10</b></span><span>${naipe('A')} <b>= 11</b></span></li>`
    + fila(ficha(svgIcono('hueco'), '#FAF6F0', '#8a93b8'), '<b>Hueco.</b> Se llena en la tienda');
  $('listaJugadas').innerHTML = [...JUGADAS].reverse().map(j => `<li class="jugada"><span class="ejemplo">${EJEMPLO[j.id].map(([c, palo]) => naipe(c, palo)).join('')}</span><b>${j.nombre}</b><em>+${j.bono}</em></li>`).join('');
  $('listaCambios').innerHTML = fila(ficha(svgIcono('giro')), '<b>Girar.</b> Lanza otra vez', '×' + GIROS) + fila(ficha(svgIcono('cambio')), '<b>Descartar.</b> Trae otros dados', '×' + DESCARTES)
    + fila(ficha(svgIcono('saco')), 'Cada jugada se llena tu mano');
  // La segunda página: lo que se vende en la tienda, con su precio. La tercera: los objetos (los míos y los de la rival).
  const marcaDeArticulo = id => {
    const a = TIENDA[id], d = a.clase === 'dado' ? DADOS[a.dado] : null;
    return a.clase === 'objeto' ? `<span class="ficha pixel">${pix(OBJETOS[a.objeto])}</span>` : d ? ficha(marcaHtml(d.icono || d.muestra), d.color.cuerpo, d.color.tinta) : ficha(svgIcono(a.icono), '#FAF6F0', a.tinta || '#18244f');
  };
  const nombreDeArticulo = id => (TIENDA[id].clase === 'dado' ? nombreCorto(DADOS[TIENDA[id].dado]) : TIENDA[id].nombre);
  const breveDeArticulo = id => (TIENDA[id].clase === 'objeto' ? breveDe(OBJETOS[TIENDA[id].objeto]) : TIENDA[id].breve.replace(/la rival/g, IMO.nombre));
  for (const [lista, clases] of [['tiendaCaras', ['cara']], ['tiendaDados', ['dado']], ['tiendaMejoras', ['duplicador', 'tijera', 'mejora']]]) {
    $(lista).innerHTML = Object.keys(TIENDA).filter(id => clases.includes(TIENDA[id].clase)).map(id => fila(marcaDeArticulo(id), `<b>${nombreDeArticulo(id)}.</b> ${breveDeArticulo(id)}`, precio(TIENDA[id].precio))).join('');
  }
  const filaObjeto = (o, extra = '') => `<li class="dado de-objeto">${pix(o)}<span><b>${o.nombre}.</b> ${breveDe(o)}</span>${extra ? `<em>${extra}</em>` : ''}</li>`;
  const todos = Object.values(OBJETOS), mitad = Math.ceil(todos.length / 2);
  $('objetosA').innerHTML = todos.slice(0, mitad).map(o => filaObjeto(o, precio(o.precio))).join('');
  $('objetosB').innerHTML = todos.slice(mitad).map(o => filaObjeto(o, precio(o.precio))).join('');
  $('objetosRival').innerHTML = Object.values(OBJETOS_RIVAL).map(o => filaObjeto(o)).join('');
  // --- el menú de pausa: sonido, pantalla completa, reglas y salir. Al pie quedan los botones de la prueba técnica
  //     (calidad, rival de medidas y aspecto de la mesa), pequeños, para que no estorben ---
  $('pausa').innerHTML = svgIcono('pausa');
  $('pausa').addEventListener('click', () => { pintarAjustes(); $('menuPausa').hidden = false; son('abrir'); });
  $('seguir').addEventListener('click', () => { $('menuPausa').hidden = true; son('cerrar'); });
  $('salir').addEventListener('click', () => { $('menuPausa').hidden = true; salirAlMenu(); });
  // La hoja de reglas tiene tres páginas: cómo se juega, lo que vende la tienda y los objetos.
  const HOJAS = ['reglas1', 'reglas2', 'reglas3'], SIGUE = ['La tienda ›', 'Objetos ›', '‹ Cómo se juega'];
  let hoja = 0;
  const hojaDeReglas = n => { hoja = n; HOJAS.forEach((id, i) => { $(id).hidden = i !== n; }); $('otraHoja').textContent = SIGUE[n]; };
  for (const id of ['como', 'comoInicio', 'reglasPausa']) $(id).addEventListener('click', () => { hojaDeReglas(0); $('reglas').hidden = false; son('abrir'); });
  $('otraHoja').addEventListener('click', () => { hojaDeReglas((hoja + 1) % HOJAS.length); son('hoja'); });

  // --- música, sonidos y pantalla completa: los mismos tres botones redondos en la portada y en la pausa ---
  const puedeCompleta = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  const enCompleta = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  for (const c of document.querySelectorAll('[data-ajustes]')) {
    c.innerHTML = [['musica', 'musica', 'Música'], ['efectos', 'sonido', 'Sonidos'], ['completa', 'completa', 'Pantalla completa']]
      .map(([que, icono, nombre]) => `<button class="interruptor" type="button" data-que="${que}" aria-label="${nombre}" title="${nombre}">${svgIcono(icono)}</button>`).join('');
  }
  function pintarAjustes() {
    for (const b of document.querySelectorAll('.interruptor')) b.setAttribute('aria-pressed', String(b.dataset.que === 'musica' ? sonido.conMusica() : b.dataset.que === 'efectos' ? sonido.conEfectos() : enCompleta()));
  }
  let tAviso = 0;
  function avisar(texto, ms = 5200) {
    const el = $('aviso');
    clearTimeout(tAviso); el.textContent = texto; el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    tAviso = setTimeout(() => { el.hidden = true; }, ms);
  }
  // Pantalla completa: en Android y en computadora la página ocupa toda la pantalla (y en Android, además, se pone en
  // horizontal). Un iPhone no deja hacerlo a una página: ahí se consigue guardando el juego en la pantalla de inicio.
  async function pantallaCompleta() {
    const raiz = document.documentElement;
    try {
      if (enCompleta()) { await (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
      if (!puedeCompleta()) throw new Error('sin pantalla completa');
      await (raiz.requestFullscreen ? raiz.requestFullscreen({ navigationUI: 'hide' }) : raiz.webkitRequestFullscreen());
      if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
    } catch (e) {
      avisar(/iPhone|iPad|iPod/.test(navigator.userAgent) ? 'En iPhone: toca Compartir y «Añadir a pantalla de inicio». Desde ahí se abre a pantalla completa.' : 'Aquí no se puede poner a pantalla completa. Abre el juego en el navegador del teléfono.');
    }
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('.interruptor');
    if (!b) return;
    if (b.dataset.que === 'musica') sonido.ponerMusica(!sonido.conMusica());
    else if (b.dataset.que === 'efectos') sonido.ponerEfectos(!sonido.conEfectos());
    else pantallaCompleta();
    pintarAjustes();
  });
  for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => pintarAjustes());
  pintarAjustes();

  // --- lo que se guarda en el teléfono: la partida a medias (para «Continuar») y el récord. Si el teléfono no deja
  //     guardar (hay navegadores que no), el juego sigue igual: solo que no recuerda ---
  const guardado = {
    leer(clave) { try { return JSON.parse(localStorage.getItem(clave) || 'null'); } catch (e) { return null; } },
    poner(clave, v) { try { if (v === null) localStorage.removeItem(clave); else localStorage.setItem(clave, JSON.stringify(v)); } catch (e) {} },
  };
  const PARTIDA = 'dados-partida', RECORD = 'dados-record';
  // Una partida guardada solo sirve si está entera y es de esta versión del juego.
  function partidaGuardada() {
    const g = guardado.leer(PARTIDA), c = g && g.corrida;
    const bien = g && g.v === 3 && c && c.ronda >= 1 && c.ronda <= RONDAS && Array.isArray(c.dados) && c.dados.length >= 1 && Array.isArray(c.objetos) && c.objetos.every(o => OBJETOS[o]) && c.mano >= MANO
      && c.dados.every(d => d && DADOS[d.base] && Array.isArray(d.caras) && d.caras.length === DADOS[d.base].caras.length) && ['ronda', 'tienda'].includes(g.donde);
    return bien ? g : null;
  }
  $('cerrarReglas').addEventListener('click', () => { $('reglas').hidden = true; son('cerrar'); });

  // --- cosas de la pantalla que siguen a un punto de la mesa ---
  // La línea de juego: mis dados caen a la izquierda del centro y el dado que suelta la rival, a la derecha; los dos
  // totales, en medio. Va un poco más cerca de mí que el centro del tapete: detrás quedan los dados que puso la rival.
  // En pantallas menos anchas los dados se juntan un poco para que quepan 5 por lado.
  const FILA = -0.44;
  const PRIMERO = 0.45, paso = () => Math.max(0.224, Math.min(0.235, (mundo.mitadVisible(0.22, FILA) - 0.13 - PRIMERO) / 4));
  const ANCLA = { yo: { x: -0.17, y: 0.02, z: -0.56 }, rival: { x: 0.17, y: 0.02, z: -0.56 } };      // los dos totales: en medio, entre los dados de la rival y mi mano
  const marcas = { totalYo: null, totalRival: null, detalleYo: ANCLA.yo, choque: null, dedoMano: null };
  const etiquetas = [];                        // lo que vale cada dado lanzado y las pegatinas de los dados de mi mano («−1», «×3»…)
  function colocar() {
    const e = pantalla.est;
    mundo.ajustar(e.w, e.h);
    rival.colocar(mundo.aPantalla(0, 0.035, MESA.borde).y, e.h, Math.tan(19 * Math.PI / 180) / Math.tan(mundo.camara.fov * Math.PI / 360));
    const poner = (el, p) => { const s = mundo.aPantalla(p.x, p.y, p.z); el.style.left = s.x + 'px'; el.style.top = s.y + 'px'; };
    for (const [id, p] of Object.entries(marcas)) if (p) poner($(id), p);
    for (const t of etiquetas) poner(t.el, t.p);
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
  // Lanza un dado por el aire hasta «hasta», para que caiga mostrando su cara (que ya está decidida).
  // «e»: su tamaño al caer; «e0»: al salir; «cuando»: en qué momento sale; «lejos»: suena más flojo (los de la rival).
  function tirar(d, { desde, hasta, alto0 = 0.28, arco = 0.12, cuando = performance.now(), e = 1, e0 = e, lejos = false, giroInicial = null }) {
    soltar(d.malla);
    for (let k = tiros.length - 1; k >= 0; k--) if (tiros[k].malla === d.malla) tiros.splice(k, 1);
    const plan = planearTiro(d.def, { desde, hasta, valor: d.cara, alto0, arco, giroInicial });
    d.e = e;
    return new Promise(fin => tiros.push({ malla: d.malla, plan, t0: cuando, e0, e1: e, fin, lejos }));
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
      o.malla.scale.setScalar(o.e0 + (o.e1 - o.e0) * Math.min(1, t / 0.14));
      o.plan.estado(Math.min(t, o.plan.dur), o.malla.position, o.malla.quaternion);
      if (o.e1 !== 1) o.malla.position.y *= o.e1;                    // un dado pequeño: todo su vuelo va a su medida
      for (o.g = o.g || 0; o.g < o.plan.golpes.length && t >= o.plan.golpes[o.g].t; o.g++) son('dado', { fuerza: o.plan.golpes[o.g].f * (o.lejos ? 0.5 : 1), junto: true });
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
  // st: cómo va la ronda. «total»: mis puntos; «jugadas»: las que me quedan (de «tope»); «hechas»: las que ya hice;
  // «usados»: mis objetos de una vez por ronda que ya gasté. J.yo: mi saco, mi mano, mis giros y mis descartes.
  const st = { fase: 'espera', turno: 0, partidas: 0, total: 0, jugadas: 0, tope: 0, hechas: 0, usados: {}, sigue: false };
  const J = { yo: null };
  // La mesa de la rival: su tablero (el de las reglas: «t»), sus objetos, sus dados dibujados, el sitio de cada grupo,
  // los sitios libres para los dados que suelte y el tamaño de sus dados.
  const M = { t: null, objetos: [], vistos: 0, gastados: {}, dados: [], placas: [], sitios: [], libres: [], e: 0.6, visto: 0 };
  const sel = new Set();                       // los dados de mi mano que elegí, en el orden en que los toqué
  const selRival = new Set();                  // los dos dados de la rival que elegí para la Señorita mochi
  const historia = [];                         // todo lo que pasó en la ronda (lo revisan las pruebas automáticas)
  let enMesa = [], creados = [], conGuia = true, resolverAccion = null, tAyuda = 0;
  const enMano = () => J.yo.mano.filter(Boolean);
  const tengo = id => corrida.objetos.includes(id);
  const guiando = () => conGuia && corrida.ronda === 1 && st.hechas < 2;      // la guía, solo en las dos primeras jugadas de la primera partida
  const accion = () => new Promise(r => { resolverAccion = r; });       // espera a que toque un botón
  const responder = que => { if (resolverAccion) { const r = resolverAccion; resolverAccion = null; r(que); } };
  // Lo que se dice de un dado de mi mano al tocarlo: casi nada. Una carta se explica sola; de una cara de habilidad o de
  // un dado especial, cuatro o cinco palabras (Edgar pidió poco texto).
  const conNombre = s => s.replace(/la rival/g, IMO.nombre);
  const textoDe = d => conNombre(d.cara === HUECO ? (tengo('pan') ? 'Hueco: con tu Dado de pan vale 6' : 'Hueco: se llena en la tienda') : HABILIDADES_DE_CARA[d.cara] ? `${HABILIDADES_DE_CARA[d.cara].nombre}: ${HABILIDADES_DE_CARA[d.cara].corto.toLowerCase()}` : d.regla.breve ? `${nombreCorto(d.regla)}: ${d.regla.breve.toLowerCase()}` : '');
  // Lo que las reglas necesitan saber de mi jugada: mis objetos, lo que copiaría un espejo y si es la primera de la ronda.
  const contexto = () => ({ objetos: corrida.objetos, copia: M.t ? masAltoDeTablero(M.t) : 0, primera: st.hechas === 0 });
  const datosDe = grupo => grupo.map(d => ({ tipo: d.tipo, cara: d.cara, menos: d.menos || 0 }));
  // Dónde descansa cada dado de mi mano. Con 5 dados van a su medida; con 6 o 7 (la mano agrandada en la tienda, o los
  // dados que trae la Señorita mochi) se aprietan y se encogen para caber en la misma bandeja.
  const TRAMO = MESA.pasoMano * (MANO - 1);
  const formaMano = n => ({ paso: n <= MANO ? MESA.pasoMano : TRAMO / (n - 1), e: n <= MANO ? 1 : n === MANO + 1 ? 0.88 : 0.78 });
  const hueco = i => { const n = J.yo ? J.yo.mano.length : MANO, f = formaMano(n); return { x: (i - (n - 1) / 2) * f.paso, z: MESA.filaMano, e: f.e }; };

  // --- lo que se ve: mis jugadas, mi saco, giros, descartes, monedas, los objetos, los botones y las flechas de la guía ---
  function pintarEstado() {
    const el = $('misJugadas'), antes = [...el.children].filter(c => !c.classList.contains('gastada')).length;
    el.innerHTML = Array.from({ length: st.tope }, (_, i) => `<i${i < st.jugadas ? '' : ' class="gastada"'}>${svgIcono('jugada')}</i>`).join('');
    if (antes > st.jugadas && el.children[st.jugadas] && st.hechas > 0) el.children[st.jugadas].classList.add('rompe');      // la jugada que se acaba de gastar
    el.setAttribute('aria-label', `Te quedan ${plural(st.jugadas, 'jugada', 'jugadas')}`);
    pintarSaco();
    $('misDescartes').textContent = J.yo.descartes; $('misGiros').textContent = J.yo.giros;
    $('misMonedas').textContent = corrida.monedas;
  }
  // El saco: lo que se ve es cuántos dados hay dentro, contando los usados y los descartados (ya volvieron a él, aunque no
  // se puedan robar hasta la próxima jugada). Cuando entra o sale un dado, el número late.
  function pintarSaco() {
    const n = String(J.yo.saco.length + J.yo.usados.length);
    if ($('miSaco').textContent !== n) { $('miSaco').textContent = n; if (st.turno > 0) latir('sacoYo'); }
  }
  // Dónde está mi saco: detrás de su letrero. Los dados vuelan hasta ahí al volver y salen de ahí al llegar a la mano.
  function saco3D() {
    const r = $('sacoYo').getBoundingClientRect(), c = pantalla.aLocal(r.left + r.width / 2, r.top + r.height / 2);
    return mundo.alFondoDe(c.x, c.y, 0, 0.1, MESA.filaMano);
  }
  const EN_SACO = 0.22;                        // lo pequeño que se ve un dado al entrar en el saco
  function irAlSaco(d, retraso = 0) { mover(d.malla, saco3D(), 0.4, EN_SACO, () => { d.malla.visible = false; pintarSaco(); }, retraso, 0.3); }
  // Un dado prestado (de la rival) no vuelve a mi saco: se encoge y desaparece.
  function esfumar(d, retraso = 0) { const p = d.malla.position; mover(d.malla, { x: p.x, y: p.y + 0.12, z: p.z }, 0.3, 0.01, () => { d.malla.visible = false; }, retraso); }

  // MIS OBJETOS van sobre el botón de lanzar (donde antes iba la cinta); los de la rival, junto a su nombre. Cada uno es
  // su dibujo en pixel: se toca para saber lo que hace (y la Señorita mochi, para usarla).
  function pintarObjetos() {
    $('misObjetos').innerHTML = corrida.objetos.map(id => {
      const o = OBJETOS[id], clases = ['objeto', o.activo && !st.usados[id] && st.fase === 'elige' ? 'listo' : '', st.usados[id] ? 'gastado' : '', id === 'mochi' && st.fase === 'mochi' ? 'usando' : ''].filter(Boolean).join(' ');
      return `<button class="${clases}" type="button" data-id="${id}" aria-label="${o.nombre}: ${breveDe(o)}">${pix(o)}</button>`;
    }).join('');
    $('misObjetos').hidden = !corrida.objetos.length;
    $('susObjetos').innerHTML = M.objetos.slice(0, M.vistos).map(id => { const o = OBJETOS_RIVAL[id]; return `<button class="objeto${M.gastados[id] ? ' gastado' : ''}" type="button" data-id="${id}" aria-label="${o.nombre}: ${breveDe(o)}">${pix(o)}</button>`; }).join('');
    $('susObjetos').hidden = !M.vistos;
  }
  const botonDe = (id, suyo = false) => $(suyo ? 'susObjetos' : 'misObjetos').querySelector(`[data-id="${id}"]`);
  const centroDe = id => { const r = $(id).getBoundingClientRect(); return pantalla.aLocal(r.left + r.width / 2, r.top + r.height / 2); };
  const centroDeObjeto = (id, suyo = false) => { const b = botonDe(id, suyo); if (!b) return centroDe(suyo ? 'placaRival' : 'lanzar'); const r = b.getBoundingClientRect(); return pantalla.aLocal(r.left + r.width / 2, r.top + r.height / 2); };
  // Un objeto que actúa: su dibujo da un salto.
  function actua(id, suyo = false) { const b = botonDe(id, suyo); if (b) { b.classList.remove('late'); void b.offsetWidth; b.classList.add('late'); } }
  $('misObjetos').addEventListener('click', e => {
    const b = e.target.closest('.objeto');
    if (!b || !J.yo) return;
    const id = b.dataset.id, o = OBJETOS[id];
    if (id === 'mochi' && !st.usados.mochi && (st.fase === 'elige' || st.fase === 'mochi')) { modoMochi(st.fase !== 'mochi'); return; }
    ayuda(`${o.nombre}: ${breveDe(o)}`);
  });
  $('susObjetos').addEventListener('click', e => {
    const b = e.target.closest('.objeto');
    if (b) { const o = OBJETOS_RIVAL[b.dataset.id]; ayuda(`${o.nombre}: ${breveDe(o)}`); }
  });

  function senalar(donde) {                    // las flechas de la guía: a mi mano o al botón de lanzar
    $('dedo').hidden = !(donde === 'boton' && guiando());
    const d = donde === 'mano' && guiando() ? enMano()[0] : null;
    $('dedoMano').hidden = !d;
    if (d) { marcas.dedoMano = { x: hueco(d.ranura).x, y: 0.36, z: MESA.filaMano }; colocar(); }
  }
  function pintarBoton() {
    const n = sel.size, eligiendo = st.fase === 'elige';
    let texto = '¡Dados al aire!', activo = false, bajo = '';
    if (st.fase === 'mochi') { activo = sel.size === 1 && selRival.size === 2; texto = activo ? 'Cambiar' : `1 tuyo y 2 de ${IMO.nombre}`; }
    else if (eligiendo) { activo = n > 0 && n <= MAX_TIRO; texto = !n ? 'Elige tus dados' : n > MAX_TIRO ? `Lanza hasta ${MAX_TIRO}` : `Lanzar ${plural(n, 'dado', 'dados')}`; }
    if (eligiendo && activo) {
      // debajo, lo que suman los dados elegidos y la jugada que arman: así se ve al tocar si hay color, escalera o par.
      // Lo que relance un trébol todavía no se sabe: se avisa con «?»
      const g = [...sel], c = cuentaDeJugada(datosDe(g), contexto());
      bajo = `${c.jugada ? `${c.jugada.nombre} +${c.bono} · ` : ''}suman ${c.total}${aRelanzar(g.map(d => d.cara), tengo('pan')).length ? '?' : ''}`;
    }
    else if (st.fase === 'gira') texto = 'Girando…';
    else if (st.fase === 'descarta') texto = 'Descartando…';
    else if (st.fase === 'roba') texto = 'Llegan dados…';
    else if (st.fase === 'imo') texto = `Juega ${IMO.nombre}…`;
    else if (st.fase === 'fin') texto = st.sigue ? '¡Ronda ganada!' : 'Fin de la partida';
    $('lanzar').textContent = texto; $('lanzar').disabled = !activo;
    if (bajo) { const s = document.createElement('small'); s.textContent = bajo; $('lanzar').append(s); }
    // los dos cambios: girar (se lanzan otra vez en la mano) y descartar (salen y llegan otros del saco)
    const gira = eligiendo && n > 0 && J.yo.giros > 0, cambia = eligiendo && n > 0 && J.yo.descartes > 0 && J.yo.saco.length > 0;
    $('girar').disabled = !gira; $('girar').classList.toggle('listo', gira);
    $('descartar').disabled = !cambia; $('descartar').classList.toggle('listo', cambia);
  }
  function ayuda(texto) {                      // la nota de la izquierda: una línea corta con lo que hace un dado, una cara o un objeto
    const el = $('ayudaDado');
    clearTimeout(tAyuda);
    if (!texto) { el.hidden = true; return; }
    el.textContent = texto; el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    tAyuda = setTimeout(() => { el.hidden = true; }, 3600);
  }

  // --- efectos: cada cosa que pasa se nota con su propio movimiento y su propio color ---
  const puntoDado = d => mundo.aPantalla(d.malla.position.x, d.malla.position.y + d.def.radio * 0.5 * d.e, d.malla.position.z);
  const puntoTotal = lado => mundo.aPantalla(ANCLA[lado].x, ANCLA[lado].y, ANCLA[lado].z);
  const sobreMisDados = () => {
    const x = enMesa.length ? enMesa.reduce((s, d) => s + d.sitio.x, 0) / enMesa.length : ANCLA.yo.x;
    return mundo.aPantalla(x, 0.36, FILA);
  };
  const sobreLaRival = () => mundo.aPantalla(0, 0.3, -0.76);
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
  // Un letrero grande que estalla sobre los dados: «PAR +4», «×2», el dibujo de un objeto que actúa…
  function cartelon(html, clase, ms = 1150, donde = null) {
    const el = nuevo('cartelon ' + clase, html, donde || sobreMisDados());
    el.animate([{ transform: 'translate(-50%, -50%) scale(.2) rotate(-8deg)', opacity: 0 }, { transform: 'translate(-50%, -50%) scale(1.3) rotate(3deg)', opacity: 1, offset: 0.22 },
      { transform: 'translate(-50%, -50%) scale(1) rotate(-2deg)', opacity: 1, offset: 0.4 }, { transform: 'translate(-50%, -50%) scale(1) rotate(-2deg)', opacity: 1, offset: 0.8 },
      { transform: 'translate(-50%, -110%) scale(.9) rotate(-2deg)', opacity: 0 }], { duration: dura(ms), easing: 'ease-out' }).onfinish = () => el.remove();
  }
  // Rayos que estallan detrás de algo (el total que se duplica, un dado que se triplica).
  function rayos(p, clase, ms = 800) {
    if (calma) return;
    const el = nuevo('rayos ' + clase, '', p);
    el.animate([{ transform: 'translate(-50%, -50%) scale(.2) rotate(0deg)', opacity: 0 }, { opacity: 1, offset: 0.25 },
      { transform: 'translate(-50%, -50%) scale(1) rotate(50deg)', opacity: 0 }], { duration: dura(ms), easing: 'ease-out' }).onfinish = () => el.remove();
  }
  // Un velo de color que pasa por toda la pantalla (morado para la calavera, rosa cuando se pierde).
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
  // Un dado que late: crece y vuelve a su tamaño («d.e»). Con «salto», además da un brinco.
  function latirDado(d, k = 1.3, ms = 300, salto = 0) {
    const p = d.malla.position, y = p.y, e = d.e;
    mover(d.malla, { x: p.x, y: y + salto * e, z: p.z }, ms / 2000, e * k);
    luego(() => mover(d.malla, { x: p.x, y, z: p.z }, ms / 2000, e), dura(ms / 2));
  }
  // Los dos totales de la ronda, en medio de la mesa: el mío (blanco) y el de la rival (amarillo). Cada vez que uno
  // cambia, da un golpe; el mío se pone dorado cuando ya alcanza al suyo.
  function ponerTotal(lado, n, golpe = 1.25) {
    const id = lado === 'yo' ? 'totalYo' : 'totalRival', el = $(id), recien = el.hidden, k = 1 + Math.min(0.12, n / 1500);
    marcas[id] = ANCLA[lado];
    el.textContent = n; el.hidden = false; el.style.setProperty('--k', k);
    if (lado === 'rival') M.visto = n;
    $('totalYo').classList.toggle('alcanza', !!M.t && !$('totalRival').hidden && +$('totalYo').textContent >= +$('totalRival').textContent && st.hechas + st.total > 0);
    colocar();
    if (!calma) el.animate([{ transform: `translate(-50%, -50%) scale(${recien ? 0.3 : k * golpe})` }, { transform: `translate(-50%, -50%) scale(${k})` }], { duration: dura(recien ? 300 : 280), easing: 'cubic-bezier(.3, 1.7, .5, 1)' });
  }
  function contarHasta(lado, de, a, ms) {      // el número corre de «de» a «a»
    const el = $(lado === 'yo' ? 'totalYo' : 'totalRival'), t0 = performance.now(), v = vez;
    return new Promise(fin => {
      (function paso() {
        if (v !== vez) return;
        const s = Math.min(1, (performance.now() - t0) * VEL / ms);
        el.textContent = Math.round(de + (a - de) * s);
        if (s < 1) requestAnimationFrame(paso); else { ponerTotal(lado, a, 1.2); fin(); }
      })();
    });
  }
  // El total de la rival cambia (le rompieron un dado, soltó otro…): el número corre hasta el nuevo.
  async function totalRivalA(a, ms = 420) {
    const de = M.visto;
    if (de === a) return;
    await contarHasta('rival', de, a, ms);
  }
  // Debajo de mi total, la cuenta de la jugada en pequeño: «34 +10 ×2» (suma, combo y multiplicadores).
  function pintarDetalle(formula) { $('detalleYo').innerHTML = formula ? `<span class="chip">${formula}</span>` : ''; }
  function cartel(texto, clase) {
    marcas.choque = { x: 0, y: 0.66, z: FILA };
    const el = $('choque');
    el.textContent = texto; el.className = 'choque ' + (clase || ''); el.hidden = false;
    void el.offsetWidth; el.classList.add('entra'); colocar();
  }
  const latir = id => { const el = $(id); el.classList.remove('late'); void el.offsetWidth; el.classList.add('late'); };
  function quitarEtiqueta(t) { if (!t) return; t.el.remove(); const i = etiquetas.indexOf(t); if (i >= 0) etiquetas.splice(i, 1); }
  function etiquetar(d, valor = d.cara, clase = '') {       // lo que vale, encima del dado lanzado
    quitarEtiqueta(d.etiqueta);
    const el = document.createElement('div');
    el.className = 'valor' + (d.lado === 'rival' ? ' de-rival' : '') + (clase ? ' ' + clase : ''); el.innerHTML = marcaHtml(esNumero(valor) ? valorDe(valor) : valor);      // lo que vale: una K enseña su 10 y una A su 11
    $('ui').appendChild(el);
    d.etiqueta = { el, p: { x: d.malla.position.x, y: d.malla.position.y + (d.def.radio + 0.04) * d.e, z: d.malla.position.z } };
    etiquetas.push(d.etiqueta); colocar();
  }
  // Una pegatina sobre un dado de mi mano: «−1» = la habilidad de la rival lo marcó; «×3» = es el que triplica el
  // Calculabot; «de Imo» = me lo traje de su mesa con la Señorita mochi.
  const PEGATINA = { lag: ['lag', '−1', -0.055], triple: ['triple', `×${CALCULABOT}`, 0.055], prestado: ['robado', `de ${IMO.nombre}`, 0] };
  function insignia(d, que) {
    const h = hueco(d.ranura), [clase, texto, dx] = PEGATINA[que], el = document.createElement('div');
    el.className = 'valor ' + clase; el.textContent = texto;
    $('ui').appendChild(el);
    // van pegadas a la cara de delante del dado: así no tapan los totales
    const t = { el, p: { x: h.x + dx * h.e, y: 0.085 * h.e, z: h.z + 0.11 * h.e } };
    etiquetas.push(t); colocar();
    return t;
  }
  // Las pegatinas de un dado de mi mano, otra vez en su sitio (cuando la mano cambia de forma).
  function repegar(d) {
    for (const que of ['marca', 'prestamo', 'x3']) { quitarEtiqueta(d[que]); d[que] = null; }
    if (d.menos) d.marca = insignia(d, 'lag');
    if (d.prestado) d.prestamo = insignia(d, 'prestado');
  }
  function despegar(d) { for (const que of ['marca', 'prestamo', 'x3']) { quitarEtiqueta(d[que]); d[que] = null; } }
  // Se recoge mi jugada: cada dado vuelve volando a mi saco (los prestados, que eran de la rival, desaparecen).
  function limpiarMesa() {
    let van = 0;
    for (const d of enMesa) {
      quitarEtiqueta(d.etiqueta); d.etiqueta = null;
      if (d.prestado) esfumar(d, van++ * 45); else { J.yo.usados.push(d); irAlSaco(d, van++ * 45); }
    }
    enMesa = [];
    $('choque').hidden = true; marcas.choque = null;
    pintarDetalle('');
  }

  // --- mi mano: cada dado ya muestra lo que vale ---
  function alHueco(d, i, tarda) {
    const h = hueco(i), y = d.y0 * h.e;
    J.yo.mano[i] = d; d.ranura = i; d.elegido = false; d.e = h.e;
    soltar(d.malla);
    for (let k = tiros.length - 1; k >= 0; k--) if (tiros[k].malla === d.malla) tiros.splice(k, 1);      // por si todavía se estaba recogiendo de la mesa
    d.malla.quaternion.copy(d.q);
    const de = saco3D();                                              // sale de mi saco
    d.malla.visible = true; d.malla.scale.setScalar(EN_SACO); d.malla.position.set(de.x, de.y, de.z);
    mover(d.malla, { x: h.x, y, z: h.z }, tarda + 0.1, h.e, null, 0, 0.26);
    son('llega', { en: (tarda + 0.1) / VEL, junto: true });
  }
  // Llegan dados a la mano (hasta «cuantos», y los que queden en el saco): el servidor decide qué muestra cada uno.
  // Devuelve los dados que llegaron.
  function llegar(forzar, cuantos = Infinity) {
    const j = J.yo, nuevos = [];
    for (let i = 0; i < j.mano.length && nuevos.length < cuantos && j.saco.length; i++) {
      if (j.mano[i]) continue;
      nuevos.push([j.saco.shift(), i]);
    }
    const caras = sortear(nuevos.map(([d]) => d.tipo), forzar);          // ← el servidor decide lo que muestra cada dado
    nuevos.forEach(([d, i], k) => { d.cara = caras[k]; d.menos = 0; posar(d); alHueco(d, i, 0.3 + k * 0.06); });
    return nuevos.map(([d]) => d);
  }
  // Al empezar cada jugada, todo lo usado y lo descartado vuelve al saco, barajado («cada inicio de turno te llena tu bolsa de dados»).
  function rellenarSaco() { const j = J.yo; if (j.usados.length) { j.saco = mezclar([...j.saco, ...j.usados]); j.usados = []; } }      // ← lo baraja el servidor
  // La mano cambia de tamaño (llegan dos dados de la rival, o ya se fueron): los dados se juntan a la izquierda y cada
  // uno va a su nuevo sitio.
  function ajustarMano(n) {
    const j = J.yo, dados = j.mano.filter(Boolean);
    n = Math.max(n, dados.length);
    if (n === j.mano.length) return;
    for (let i = 0; i < j.mano.length; i++) mundo.marcarRanura(i, false);
    j.mano = Array.from({ length: n }, (_, i) => dados[i] || null);
    const f = formaMano(n);
    mundo.ponerMano(n, f.paso, f.e);
    j.mano.forEach((d, i) => {
      if (!d) return;
      d.ranura = i; d.elegido = false; d.e = f.e;
      const h = hueco(i);
      mover(d.malla, { x: h.x, y: d.y0 * h.e, z: h.z }, 0.25, h.e);
      repegar(d);
    });
  }
  // El dado que triplica el Calculabot lleva su «×3»: es el primero que elegí que vale algo.
  function marcarTriple() {
    for (const d of enMano()) if (d.x3) { quitarEtiqueta(d.x3); d.x3 = null; }
    if (!tengo('calculabot') || st.fase !== 'elige' || !sel.size || sel.size > MAX_TIRO) return;
    const g = [...sel], c = cuentaDeJugada(datosDe(g), contexto());
    if (c.triple >= 0) g[c.triple].x3 = insignia(g[c.triple], 'triple');
  }
  function pintarSeleccion() {
    J.yo.mano.forEach((d, i) => {
      const si = !!d && sel.has(d);
      mundo.marcarRanura(i, si);
      if (!d || d.elegido === si) return;
      d.elegido = si;
      const h = hueco(i);
      mover(d.malla, { x: h.x, y: (d.y0 + (si ? 0.075 : 0)) * h.e, z: h.z }, 0.14, h.e * (si ? 1.12 : 1));
    });
    marcarTriple();
  }
  function alternar(d) {
    if (!d) return;
    if (st.fase === 'mochi') {                                         // para la Señorita mochi se elige un solo dado mío
      const era = sel.has(d);
      sel.clear(); if (!era) sel.add(d);
      son(era ? 'soltar' : 'elegir'); pintarSeleccion(); pintarBoton();
      return;
    }
    if (st.fase !== 'elige') return;
    if (sel.has(d)) sel.delete(d); else sel.add(d);
    son(sel.has(d) ? 'elegir' : 'soltar');
    ayuda(sel.has(d) ? textoDe(d) : '');       // se pueden elegir todos para girar o descartar, pero se lanzan 5 como mucho (lo dice el botón)
    pintarSeleccion(); pintarBoton();
    senalar(sel.size ? 'boton' : 'mano');
  }
  // Un dado de la rival, elegido (o no) para la Señorita mochi: se levanta un poco.
  function pintarElegidosRival() {
    for (const x of M.dados) {
      const si = selRival.has(x);
      if (!!x.elegido === si || x.ido) continue;
      x.elegido = si;
      mover(x.malla, { x: x.sitio.x, y: (x.y0 + (si ? 0.09 : 0)) * M.e, z: x.sitio.z }, 0.14, M.e * (si ? 1.3 : 1));
    }
  }
  // Tocar un dado de la rival: para saber qué es (y si su grupo arma un combo) o, con la Señorita mochi, para elegirlo.
  function tocarRival(x) {
    const grupo = M.t.grupos[x.g], c = cuentaDeGrupo(grupo, M.t);
    if (st.fase === 'mochi') {
      if (!sePuedeCambiar(M.t, [x.g, x.k])) { ayuda(x.d.protegido ? 'Su Omamori cuida ese dado' : 'Ese dado no se puede cambiar'); son('soltar'); return; }
      if (selRival.has(x)) selRival.delete(x); else { if (selRival.size >= 2) selRival.delete([...selRival][0]); selRival.add(x); }
      son(selRival.has(x) ? 'elegir' : 'soltar'); pintarElegidosRival(); pintarBoton();
      return;
    }
    const enPie = grupo.dados.filter(d => !d.fuera), cuales = c.jugada ? c.jugada.cuales.map(i => enPie[i]) : [x.d];      // saltan los dados de su combo (o solo ese dado)
    for (const y of M.dados) if (y.g === x.g && !y.ido && cuales.includes(y.d)) latirDado(y, 1.25, 260);
    ayuda(`${c.jugada ? `${c.jugada.nombre} +${c.bono} · ` : ''}${typeof x.d.vale === 'number' ? `vale ${x.d.vale}` : decir(x.d.cara)}${x.d.protegido ? ' · protegido' : ''}`);
  }
  // Tocar la mesa: un dado de mi mano, para elegirlo; uno de la rival, para saber qué es.
  $('juego').addEventListener('pointerdown', e => {
    if (!J.yo || e.target.closest('button, .fin, .portada')) return;
    const p = pantalla.aLocal(e.clientX, e.clientY);
    let mio = null, min = pantalla.est.h * 0.09;
    for (const d of enMano()) {
      const h = hueco(d.ranura), s = mundo.aPantalla(h.x, d.y0 * h.e, h.z), dist = Math.hypot(s.x - p.x, s.y - p.y);
      if (dist < min) { min = dist; mio = d; }
    }
    if (mio) { if (st.fase === 'elige' || st.fase === 'mochi') alternar(mio); else ayuda(textoDe(mio)); return; }
    if (!M.t || !['elige', 'mochi'].includes(st.fase)) return;
    let suyo = null; min = pantalla.est.h * 0.06;
    for (const x of M.dados) {
      if (x.ido || !x.malla.visible) continue;
      const m = x.malla.position, s = mundo.aPantalla(x.sitio.x, m.y, x.sitio.z), dist = Math.hypot(s.x - p.x, s.y - p.y);
      if (dist < min) { min = dist; suyo = x; }
    }
    if (suyo) tocarRival(suyo);
  });
  $('lanzar').addEventListener('click', () => {
    if (st.fase === 'mochi') { if (sel.size === 1 && selRival.size === 2) responder('mochi'); }
    else if (st.fase === 'elige' && sel.size && sel.size <= MAX_TIRO) responder('lanzar');
  });
  $('girar').addEventListener('click', () => { if (st.fase === 'elige' && sel.size && J.yo.giros > 0) responder('girar'); });
  $('descartar').addEventListener('click', () => { if (st.fase === 'elige' && sel.size && J.yo.descartes > 0 && J.yo.saco.length) responder('descartar'); });

  // --- la habilidad de la rival (su Mando): en cada jugada marca un dado de mi mano, que vale 1 menos si lo lanzo ---
  function marcarDado() {
    for (const d of enMano()) if (d.menos) { d.menos = 0; quitarEtiqueta(d.marca); d.marca = null; }
    if (!habilidad) return;
    const mano = enMano(), numeros = mano.filter(d => esNumero(d.cara)), entre = numeros.length ? numeros : mano;
    if (!entre.length) return;
    const fijado = guion.lag !== null && st.partidas === 1 && unaVez('lag') ? J.yo.mano[+guion.lag] : null;
    const d = fijado || entre[alAzar(entre.length)];                 // ← lo elige el servidor
    d.menos = 1; d.marca = insignia(d, 'lag'); son('lag'); actua('mando', true);
    if (!calma) volar('−1', 'rosa', centroDeObjeto('mando', true), mundo.aPantalla(hueco(d.ranura).x, 0.3, MESA.filaMano), 520);
  }

  // --- girar: los dados elegidos se lanzan otra vez en la mano: se voltean y cambia lo que muestran. Gasta 1 giro, sean 1 o 5 dados ---
  async function girar() {
    const grupo = [...sel].sort((a, b) => a.ranura - b.ranura), fase = st.fase, antes = grupo.map(d => d.cara);
    if (!grupo.length || J.yo.giros < 1) return;
    J.yo.giros--; st.fase = 'gira'; sel.clear(); pintarSeleccion(); pintarBoton(); pintarEstado(); pintarObjetos(); senalar(null); ayuda('');
    const caras = sortear(grupo.map(d => d.tipo), unaVez('giro') && st.partidas === 1 ? guion.giro : null);     // ← el servidor decide
    historia.push({ turno: st.turno, que: 'gira', ids: grupo.map(d => d.id), antes, despues: caras, quedan: J.yo.giros });
    latir('placaYo'); son('girar');
    for (const d of grupo) { const h = hueco(d.ranura); mover(d.malla, { x: h.x, y: (d.y0 + 0.3) * h.e, z: h.z + 0.17 }, 0.2); }
    await espera(230);
    const ahora = performance.now();
    await Promise.all(grupo.map((d, i) => {
      const h = hueco(d.ranura), p = d.malla.position;
      d.cara = caras[i]; posar(d);
      return tirar(d, { desde: { x: p.x, z: p.z }, hasta: { x: h.x, z: h.z }, alto0: 0.3, arco: 0.06, cuando: ahora + i * 60 / VEL, e: h.e, giroInicial: d.malla.quaternion.clone() });
    }));
    for (const d of grupo) { const h = hueco(d.ranura); d.malla.quaternion.copy(d.q); d.malla.position.set(h.x, d.y0 * h.e, h.z); }      // queda derecho en su hueco
    st.fase = fase; pintarSeleccion(); pintarBoton(); pintarObjetos(); senalar('mano');
  }
  // --- descartar: los dados elegidos salen de la mano hacia el saco (vuelven a él al empezar la próxima jugada) y llegan
  //     otros tantos del saco. Gasta 1 descarte, sean 1 o 5 dados. Si el dado marcado por la rival se va, la marca se va con él ---
  async function descartar() {
    const grupo = [...sel].sort((a, b) => a.ranura - b.ranura), fase = st.fase;
    if (!grupo.length || J.yo.descartes < 1 || !J.yo.saco.length) return;
    J.yo.descartes--; st.fase = 'descarta'; sel.clear(); pintarSeleccion(); pintarBoton(); pintarEstado(); pintarObjetos(); senalar(null); ayuda('');
    latir('placaYo'); son('descartar');
    grupo.forEach((d, i) => {
      J.yo.mano[d.ranura] = null; mundo.marcarRanura(d.ranura, false);
      despegar(d); d.menos = 0; d.elegido = false; d.ranura = -1;
      if (d.prestado) esfumar(d, i * 50);                             // un dado de la rival no entra en mi saco
      else { J.yo.usados.push(d); irAlSaco(d, i * 50); }              // los míos se van volando al saco
    });
    await espera(460 + grupo.length * 50);
    const nuevos = llegar(unaVez('llegan') && st.partidas === 1 ? guion.llegan : null, grupo.length);
    historia.push({ turno: st.turno, que: 'descarta', ids: grupo.map(d => d.id), llegan: nuevos.map(d => d.id), caras: nuevos.map(d => d.cara), quedan: J.yo.descartes });
    pintarEstado();
    await espera(520);
    st.fase = fase; pintarSeleccion(); pintarBoton(); pintarObjetos(); senalar('mano');
  }

  // --- LA SEÑORITA MOCHI (una vez por ronda): un dado de mi mano por dos dados de la mesa de la rival ---
  // Se toca su dibujo, se elige un dado mío y dos de ella, y se pulsa «Cambiar». Mi dado ocupa el sitio del primero de
  // los suyos (y cuenta para ella con lo que muestre); los dos suyos vienen a mi mano, a la vista, para lanzarlos una vez.
  function modoMochi(si) {
    sel.clear(); selRival.clear();
    st.fase = si ? 'mochi' : 'elige';
    son(si ? 'elegir' : 'soltar');
    ayuda(si ? `Elige 1 dado tuyo y 2 de ${IMO.nombre}` : '');
    pintarSeleccion(); pintarElegidosRival(); pintarBoton(); pintarObjetos(); senalar(null);
  }
  async function usarMochi() {
    const mio = [...sel][0], suyos = [...selRival], antes = totalDeTablero(M.t);
    const res = cambiar(M.t, { base: DADOS[mio.tipo].base || mio.tipo, caras: [...DADOS[mio.tipo].caras], cara: mio.cara }, suyos.map(x => [x.g, x.k]));      // ← lo resuelve el servidor
    sel.clear(); selRival.clear(); pintarSeleccion(); pintarElegidosRival();
    if (!res) { st.fase = 'elige'; pintarBoton(); pintarObjetos(); return; }
    st.usados.mochi = true; st.fase = 'gira'; ayuda(''); pintarBoton(); pintarObjetos(); actua('mochi');
    historia.push({ turno: st.turno, que: 'mochi', mio: { id: mio.id, tipo: mio.tipo, cara: mio.cara }, suyos: suyos.map(x => ({ g: x.g, k: x.k, cara: x.d.cara, vale: x.d.vale })), parado: !!res.parado, antes, despues: totalDeTablero(M.t) });
    cartelon(pix(OBJETOS.mochi, 'pix grande'), 'crema', 1000, mundo.aPantalla(0, 0.5, FILA)); son('robar');
    await espera(520);
    if (res.parado) { await paraguas(); st.fase = 'elige'; pintarBoton(); pintarObjetos(); senalar('mano'); return; }
    // mi dado cruza la mesa hasta el sitio del primero de los suyos
    const [a, b] = suyos, ranura = mio.ranura, sitio = a.sitio;
    J.yo.mano[ranura] = null; mundo.marcarRanura(ranura, false); despegar(mio); mio.menos = 0; mio.elegido = false; mio.ranura = -1;
    mio.d = M.t.grupos[a.g].dados[a.k]; mio.g = a.g; mio.k = a.k; mio.sitio = sitio; mio.e = M.e; mio.enSuMesa = true;
    M.dados.push(mio);
    mover(mio.malla, { x: sitio.x, y: mio.y0 * M.e, z: sitio.z }, 0.45, M.e, null, 0, 0.3);
    // y los dos suyos vienen a mi mano: uno al hueco que dejó mi dado y otro a un hueco nuevo
    for (const x of suyos) { x.ido = true; M.dados.splice(M.dados.indexOf(x), 1); x.elegido = false; }
    ajustarMano(J.yo.mano.length + 1);
    const libres = J.yo.mano.map((d, i) => (d ? -1 : i)).filter(i => i >= 0);
    suyos.forEach((x, n) => {
      const i = libres[n], h = hueco(i);
      x.lado = 'yo'; x.prestado = true; x.menos = 0; x.ranura = i; x.e = h.e; J.yo.mano[i] = x;
      x.q = x.malla.quaternion.clone(); x.y0 = apoyo(x.def, x.q);       // llega tal como estaba en su mesa, con la misma cara arriba
      mover(x.malla, { x: h.x, y: x.y0 * h.e, z: h.z }, 0.5, h.e, null, n * 90, 0.34);
      son('llega', { en: (0.5 + n * 0.09) / VEL, junto: true });
    });
    reacciona('robada', 2400);
    await espera(640);
    for (const x of suyos) x.prestamo = insignia(x, 'prestado');
    actualizarPlacas(); await totalRivalA(totalDeTablero(M.t));
    st.fase = 'elige'; pintarBoton(); pintarObjetos(); senalar('mano');
  }
  // Espera a que yo pulse «Lanzar». Si giro, descarto o uso la Señorita mochi, la mesa cambia y sigo decidiendo.
  async function decidir() {
    for (;;) {
      const que = await accion();
      if (que === 'girar') await girar(); else if (que === 'descartar') await descartar(); else if (que === 'mochi') await usarMochi(); else return que;
    }
  }

  // ================================================================ la mesa de la rival
  // Sus dados van en su lado de la mesa, pequeños, en una fila (o en dos, si son muchos): primero sus grupos de 3, cada
  // uno sobre su placa (dorada si arma un combo), y al final los dados sueltos que va soltando después de cada jugada.
  const tiposRival = new Map();
  function tipoDeRival(base, caras) {
    const clave = base + '|' + caras.join(',');
    if (!tiposRival.has(clave)) tiposRival.set(clave, fabricar('rival', 'su' + tiposRival.size, base, caras));
    return tiposRival.get(clave);
  }
  // El dibujo de un dado de su tablero. «d» es el dado de las reglas (M.t.grupos[g].dados[k]).
  function dadoDeRival(d, g, k) {
    const x = crearDado('rival', tipoDeRival(d.base, d.caras));
    x.cara = d.cara; posar(x); x.d = d; x.g = g; x.k = k; x.e = M.e;
    M.dados.push(x); creados.push(x);
    return x;
  }
  // Dónde va cada grupo y dónde irán los dados que suelte («reserva»: cuántos caben como mucho en esta ronda).
  const LADO = 0.25, SEPARA = 0.1;             // lo que ocupa un dado a su tamaño natural y el espacio entre dos grupos
  const PARA_TOTALES = 0.84;                   // con dos filas, la de delante deja un hueco en medio: ahí van los dos totales
  function trazarMesa(grupos, reserva) {
    const ancho = 2 * (mundo.mitadVisible(0.05, -0.8) - 0.16), deGrupo = 3 * LADO + SEPARA, enUna = grupos * deGrupo + reserva * LADO;
    let filas, e;
    if (ancho / enUna >= 0.55) { e = Math.min(0.72, ancho / enUna); filas = [[0, grupos, reserva, 0]]; }
    else {                                                            // dos filas: se reparten para que midan parecido
      let a = Math.ceil(grupos / 2), mejor = Infinity;
      for (let k = 1; k <= grupos; k++) { const m = Math.max(k * deGrupo, (grupos - k) * deGrupo + reserva * LADO + PARA_TOTALES / 0.55); if (m < mejor) { mejor = m; a = k; } }
      e = Math.min(0.6, ancho / (a * deGrupo), (ancho - PARA_TOTALES) / Math.max(1, (grupos - a) * deGrupo + reserva * LADO));
      filas = [[0, a, 0, 0], [a, grupos, reserva, PARA_TOTALES]];
    }
    const z0 = filas.length === 1 ? -0.79 : -0.835, dz = 0.22 * e + 0.03;
    M.e = e; M.sitios = []; M.libres = [];
    filas.forEach(([de, a, extras, hueco], fila) => {
      const z = z0 + fila * dz, piezas = [...Array.from({ length: a - de }, (_, i) => ({ g: de + i, w: deGrupo })), ...Array.from({ length: extras }, () => ({ w: LADO }))];
      const total = piezas.reduce((n, p) => n + p.w, 0);
      let x = -(total * e + hueco) / 2, corre = 0, salto = !hueco;
      for (const p of piezas) {
        if (!salto && corre + p.w / 2 > total / 2) { x += hueco; salto = true; }      // de aquí en adelante, al otro lado de los totales
        if (p.g !== undefined) M.sitios[p.g] = [0, 1, 2].map(k => ({ x: x + (SEPARA / 2 + LADO * (k + 0.5)) * e, z }));
        else M.libres.push({ x: x + LADO * 0.5 * e, z });
        x += p.w * e; corre += p.w;
      }
    });
  }
  // La placa de un grupo: dorada si arma un combo, casi invisible si no, y oscura si el fuego lo quemó.
  function ponerPlaca(i) {
    const s = M.sitios[i], g = M.t.grupos[i];
    if (!s || !g) return;
    let m = M.placas[i];
    if (!m) {
      m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.renderOrder = 1; m.position.set(s[1].x, 0.003, s[1].z); m.scale.set((3 * LADO + 0.03) * M.e, LADO * 1.12 * M.e, 1);
      mundo.escena.add(m); M.placas[i] = m;
    }
    const combo = cuentaDeGrupo(g, M.t).bono > 0;
    m.material.color.set(g.quemado ? '#3b0f0f' : combo ? '#FFC928' : '#ffffff'); m.material.opacity = g.quemado ? 0.7 : combo ? 0.6 : 0.13;
  }
  function actualizarPlacas() { for (let i = 0; i < M.sitios.length; i++) ponerPlaca(i); }
  const puntoDeGrupo = i => { const s = M.sitios[i] ? M.sitios[i][1] : { x: 0, z: -0.79 }; return mundo.aPantalla(s.x, 0.22 * M.e + 0.1, s.z); };
  const dibujoDe = (g, k) => M.dados.find(x => x.g === g && x.k === k && !x.ido);
  // El paraguas de la rival para un ataque: se abre sobre su mesa, y queda gastado.
  async function paraguas() {
    M.gastados.paraguas = true; pintarObjetos(); actua('paraguas', true);
    cartelon(pix(OBJETOS_RIVAL.paraguas, 'pix grande'), 'imo', 1100, sobreLaRival()); son('bloqueo');
    rayos(sobreLaRival(), 'celeste', 700); reacciona('bloquea', 2200);
    await espera(820);
  }
  // LA RIVAL JUEGA PRIMERO: pone sus grupos en la mesa, uno tras otro, y su total sube con cada uno.
  async function juegaLaRival() {
    const t = M.t, ahora = performance.now();
    let corre = 0;
    reacciona('tira', 1500); son('lanzar');
    ponerTotal('rival', 0);
    await Promise.all(t.grupos.map((g, i) => {
      const dados = g.dados.map((d, k) => { const x = dadoDeRival(d, i, k); x.sitio = M.sitios[i][k]; return x; });
      return Promise.all(dados.map((x, k) => tirar(x, { desde: { x: x.sitio.x * 0.3, z: MESA.borde + 0.04 }, hasta: x.sitio, alto0: 0.22, arco: 0.12, cuando: ahora + (i * 240 + k * 55) / VEL, e: M.e, e0: M.e * 0.5, lejos: true }))).then(() => {
        const c = cuentaDeGrupo(g, t);
        ponerPlaca(i);
        corre += c.total; ponerTotal('rival', corre, 1.2); son('cuenta', { n: i });
        if (c.jugada) { cartelon(`${c.jugada.nombre} <b>+${c.bono}</b>`, 'imo chico', 950, puntoDeGrupo(i)); son('jugada', { nivel: 1, junto: true }); }
        if (c.doble) for (const x of dados) if (x.d.cara === 'estrella') latirDado(x, 1.5, 420, 0.1);
      });
    }));
    if (corre !== totalDeTablero(t)) ponerTotal('rival', totalDeTablero(t));
    // su Omamori cuida su dado más alto: lleva su amuleto encima
    for (const x of M.dados) if (x.d.protegido) { actua('omamori', true); const el = nuevo('amuleto', pix(OBJETOS_RIVAL.omamori), puntoDado(x)); x.amuleto = { el, p: { x: x.sitio.x, y: (x.def.radio + 0.05) * M.e + 0.02, z: x.sitio.z } }; etiquetas.push(x.amuleto); colocar(); son('escudo'); }
    await espera(350);
  }
  // LA RIVAL RESPONDE a una jugada que no la alcanzó: suelta «cuantos» dados. Caen a la vista, a la derecha de los
  // totales; cada uno manda lo que vale a su total y después se va a su sitio en su fila.
  async function respondeLaRival(cuantos) {
    const dados = respuestaDeLaRival(corrida.ronda, cuantos);          // ← los decide el servidor
    const antes = totalDeTablero(M.t), g0 = M.t.grupos.length, ahora = performance.now(), separa = paso();
    soltarEnMesa(M.t, dados);
    son('lanzar');
    const suyos = dados.map((d, i) => { const x = dadoDeRival(d, g0 + i, 0); x.sitio = { x: PRIMERO + i * separa, z: FILA + (Math.random() - 0.5) * 0.04 }; return x; });
    await Promise.all(suyos.map((x, i) => tirar(x, { desde: { x: 0.12 + i * 0.08, z: MESA.borde + 0.06 }, hasta: x.sitio, alto0: 0.3, arco: 0.26, cuando: ahora + i * 90 / VEL, e: 1, e0: 0.5, lejos: true })));
    let corre = antes;
    for (const x of suyos) {
      etiquetar(x, x.d.vale); latirDado(x, 1.25, 260, 0.06);
      volar('+' + x.d.vale, 'suma', puntoDado(x), puntoTotal('rival'), 320);
      await espera(250);
      corre += x.d.vale; ponerTotal('rival', corre, 1.35); son('cuenta', { n: 2 });
      await espera(170);
    }
    await espera(420);
    suyos.forEach((x, i) => {                                         // cada dado, a su sitio en la fila de la rival
      quitarEtiqueta(x.etiqueta); x.etiqueta = null;
      const s = M.libres.shift() || { x: (M.sitios.length ? M.sitios[M.sitios.length - 1][2].x : 0) + LADO * M.e * (1 + i), z: -0.79 };
      x.sitio = s; x.e = M.e;
      mover(x.malla, { x: s.x, y: x.y0 * M.e, z: s.z }, 0.4, M.e, null, i * 60, 0.22);
      son('empuja', { en: i * 0.06 / VEL, junto: true });
    });
    if (corre !== totalDeTablero(M.t)) ponerTotal('rival', totalDeTablero(M.t));
    await espera(430 + suyos.length * 60);
    return dados.map(d => ({ base: d.base, cara: d.cara, vale: d.vale }));
  }
  // Un dado de la rival sale de su mesa: roto por una calavera (tiembla y se deshace) o robado por el ladrón (viene a mi total).
  function sacarDeMesa(x, como) {
    x.ido = true;
    if (x.amuleto) { quitarEtiqueta(x.amuleto); x.amuleto = null; }
    const p = x.malla.position;
    if (como === 'roba') mover(x.malla, { x: ANCLA.yo.x, y: 0.12, z: ANCLA.yo.z }, 0.5, M.e * 0.4, () => { x.malla.visible = false; }, 0, 0.32);
    else {
      mover(x.malla, { x: p.x, y: p.y + 0.05, z: p.z }, 0.12, M.e * 1.5);
      luego(() => mover(x.malla, { x: p.x, y: 0.01, z: p.z }, 0.22, 0.01, () => { x.malla.visible = false; }), dura(150));
    }
  }

  // ================================================================ mi jugada
  // --- lanzar: los dados salen de la mano con lo que ya mostraban; aquí solo se anima ---
  function lanzarDados(grupo) {
    const n = grupo.length, ahora = performance.now(), separa = paso();
    son('lanzar');
    // en la mesa quedan en el mismo orden que tenían en la mano: el de más a la izquierda de mi mano cae más a la izquierda
    const orden = [...grupo].sort((a, b) => a.ranura - b.ranura);
    return Promise.all(orden.map((d, i) => {
      const p = d.malla.position, e0 = d.malla.scale.x;
      J.yo.mano[d.ranura] = null; mundo.marcarRanura(d.ranura, false); despegar(d);
      d.ranura = -1; d.elegido = false; d.malla.visible = true;
      d.sitio = { x: -(PRIMERO + (n - 1 - i) * separa), z: FILA + (Math.random() - 0.5) * 0.04 };
      enMesa.push(d);
      return tirar(d, { desde: { x: p.x, z: p.z }, hasta: d.sitio, alto0: Math.max(0, p.y - d.y0), arco: 0.3, cuando: ahora + i * 70 / VEL, e: 1, e0, giroInicial: d.malla.quaternion.clone() });
    })).then(() => { for (const d of grupo) { d.cayo = caraArriba(d.def, d.malla.quaternion); etiquetar(d); } colocar(); });
  }
  // El trébol: los dados flojos se levantan, vuelven hacia mí y se lanzan otra vez al mismo sitio.
  async function relanzar(pares) {
    for (const [d] of pares) {
      quitarEtiqueta(d.etiqueta); d.etiqueta = null;
      mover(d.malla, { x: d.sitio.x, y: d.malla.position.y + 0.3, z: d.sitio.z + 0.2 }, 0.26);
    }
    await espera(300);
    const ahora = performance.now();
    await Promise.all(pares.map(([d, cara], i) => {
      d.cara = cara; posar(d);
      const p = d.malla.position;
      return tirar(d, { desde: { x: p.x, z: p.z }, hasta: d.sitio, alto0: 0.3, arco: 0.08, cuando: ahora + i * 60 / VEL, giroInicial: d.malla.quaternion.clone() });
    }));
    for (const [d] of pares) { d.cayo = caraArriba(d.def, d.malla.quaternion); etiquetar(d, d.cara, 'suerte'); }
    colocar();
  }
  // LA SUMA, dado por dado: cada uno salta y manda lo que vale a mi total, que crece. Después, el combo, la estrella y
  // los objetos que multiplican, cada uno con su movimiento. Sin frases: lo cuentan los dados.
  async function sumar(grupo, t, con) {
    const c = t.cuenta, total = puntoTotal('yo'), palito = d => (d.palo ? `<span style="color:${PALOS[d.palo].tinta}">${svgIcono(PALOS[d.palo].icono)}</span>` : '');
    let corre = st.total, cuantos = 0;
    const sube = (n, golpe) => { corre += n; ponerTotal('yo', corre, golpe); };
    await espera(180);
    // mis objetos que cambian lo que vale un dado (el rey, el sol, la luna y el pan): dan un salto, y el dado enseña lo que vale ahora
    const tocan = { rey: d => ['J', 'Q', 'K'].includes(d.rango), sol: d => d.palo === 'corazones' || d.palo === 'diamantes', luna: d => d.palo === 'picas' || d.palo === 'treboles', pan: d => d.cara === HUECO };
    const suben = Object.keys(tocan).filter(id => tengo(id) && grupo.some((d, i) => c.mas[i] > 0 && tocan[id](d)));
    if (suben.length) {
      for (const id of suben) actua(id);
      son('premio');
      grupo.forEach((d, i) => { if (c.mas[i] > 0) { etiquetar(d, i === c.triple ? d.vale / CALCULABOT : d.vale, 'mas'); latirDado(d, 1.2, 260); } });
      await espera(520);
    }
    // el Calculabot: mi primer dado vale el triple
    if (c.triple >= 0) {
      const d = grupo[c.triple];
      actua('calculabot'); son('comodin');
      volar(`×${CALCULABOT}`, 'celeste grande', centroDeObjeto('calculabot'), puntoDado(d), 460);
      await espera(430);
      latirDado(d, 1.6, 460, 0.14); etiquetar(d, d.vale, 'triple'); rayos(puntoDado(d), 'celeste', 600); son('estrella');
      await espera(420);
    }
    const orden = [...grupo].sort((a, b) => Math.abs(b.sitio.x) - Math.abs(a.sitio.x));      // de afuera hacia el centro, hacia el total
    for (const d of orden) {
      if (d.cara === 'espejo') {                                      // el espejo copia el dado más alto de la rival: el número cruza la mesa hasta él
        const origen = M.dados.filter(x => !x.ido && !x.d.fuera && typeof x.d.vale === 'number').sort((a, b) => b.d.vale - a.d.vale)[0];
        latirDado(d, 1.4, 460, 0.1); son('espejo');
        if (con.copia > 0 && origen) {
          latirDado(origen, 1.4, 360);
          volar(`${svgIcono('espejo')} ${con.copia}`, 'plata', puntoDado(origen), puntoDado(d), 460);
          await espera(400);
          etiquetar(d, d.vale, 'espejo');
          await espera(330);
        } else { etiquetar(d, 'nada', 'espejo'); await espera(380); }
      }
      if (d.cara === 'comodin') {                                     // el comodín copia mi dado más alto: la carta vuela de ese dado a él
        const alto = x => x.vale * 100 + Math.max(0, ...sitios(x.rango));
        const origen = grupo.filter(x => x !== d && x.cara !== 'comodin' && typeof x.vale === 'number').sort((a, b) => alto(b) - alto(a))[0];
        latirDado(d, 1.4, 460, 0.1); son('comodin');
        if (origen) { latirDado(origen, 1.25, 360); volar(`${decir(d.rango)}${palito(d)}`, 'rosa', puntoDado(origen), puntoDado(d), 460); await espera(400); }
        etiquetar(d, d.vale, 'comodin');
        await espera(330);
      }
      if (d.cara === 'rayo') {                                        // el rayo del dado crítico: vale 20, y se nota
        latirDado(d, 1.7, 560, 0.2); son('rayo');
        cartelon(`${svgIcono('rayo')} <b>+${RAYO}</b>`, 'oro grande', 1250); velo('amarillo', 420); temblar(1.5); rayos(puntoDado(d), 'oro', 800);
        etiquetar(d, d.vale, 'suerte');
        await espera(520);
      }
      if (typeof d.vale !== 'number') { latirDado(d, 1.16, 220); await espera(110); continue; }
      if (d.menos && esNumero(d.cara)) {                              // la marca de la rival: el dado pierde 1 delante de todos
        etiquetar(d, d.vale, 'menos'); latirDado(d, 0.82, 260); son('menos');
        const menos = nuevo('vuela rosa', '−1', puntoDado(d));
        menos.animate([{ transform: 'translate(-50%, -190%) scale(1.7)', opacity: 0 }, { transform: 'translate(-50%, -70%) scale(1.1)', opacity: 1, offset: 0.45 }, { transform: 'translate(-50%, -50%) scale(.6)', opacity: 0 }], { duration: dura(520) }).onfinish = () => menos.remove();
        await espera(420);
      }
      // el dado salta hacia el total y le manda lo que vale
      mover(d.malla, { x: d.sitio.x * 0.94, y: d.malla.position.y + 0.07, z: d.sitio.z }, 0.13, 1.28);
      luego(() => mover(d.malla, { x: d.sitio.x, y: d.y0, z: d.sitio.z }, 0.14, 1), dura(140));
      volar('+' + d.vale, 'suma', puntoDado(d), total, 300);
      await espera(210);
      sube(d.vale); son('cuenta', { n: cuantos++ });
      await espera(120);
    }
    let parte = c.suma, formula = String(c.suma);
    if (c.jugada) {                                                   // el combo: saltan los dados que lo arman
      await espera(260);
      for (const i of c.jugada.cuales) latirDado(grupo[i], 1.42, 420, 0.1);
      const mio = c.jugada.id === 'par' || c.jugada.id === 'doblePar' ? 'par' : ['trio', 'full', 'poker'].includes(c.jugada.id) ? 'trio' : null;
      if (mio && tengo(mio)) actua(mio);                              // mi objeto «Par» o «Trío» lo hizo valer más
      cartelon(`${c.jugada.nombre} <b>+${c.bono}</b>`, 'oro'); son('jugada', { nivel: [...JUGADAS].sort((a, b) => a.bono - b.bono).findIndex(j => j.id === c.jugada.id) + 1 });
      await espera(330);
      sube(c.bono, 1.5); parte += c.bono; formula += ` +${c.bono}`; pintarDetalle(formula);
      await espera(520);
    }
    // lo que multiplica toda la jugada: la estrella y el Despertador (en la primera jugada de la ronda)
    const veces = [];
    if (c.doble) veces.push(['estrella', `${svgIcono('estrella')} <b>×2</b>`]);
    if (c.veces / (c.doble ? 2 : 1) >= 2) veces.push(['despertador', `${pix(OBJETOS.despertador, 'pix')} <b>×2</b>`]);
    for (const [que, html] of veces) {
      await espera(220);
      if (que === 'estrella') { for (const d of grupo) if (d.cara === 'estrella') latirDado(d, 1.6, 520, 0.18); } else actua('despertador');
      cartelon(html, 'oro grande', 1300); son('estrella');
      await espera(300);
      const el = $('totalYo'), k = +el.style.getPropertyValue('--k') || 1, de = corre;
      el.classList.add('doble');
      rayos(total, 'oro', 900); temblar(1.2);
      if (!calma) el.animate([{ transform: `translate(-50%, -50%) scale(${k})` }, { transform: `translate(-50%, -50%) scale(${k * 2.1})`, offset: 0.3 }, { transform: `translate(-50%, -50%) scale(${k * 1.9})`, offset: 0.7 }, { transform: `translate(-50%, -50%) scale(${k})` }], { duration: dura(850), easing: 'ease-out' });
      corre += parte; parte *= 2;
      await contarHasta('yo', de, corre, 480);
      formula += ' ×2'; pintarDetalle(formula);
      await espera(480);
      el.classList.remove('doble');
    }
    if (formula !== String(c.suma)) pintarDetalle(formula);
    st.total += c.total;
    if (corre !== st.total) ponerTotal('yo', st.total);               // (no debería pasar: lo comprueban las pruebas)
    return corre;
  }
  // MIS PODERES sobre la mesa de la rival, uno tras otro: la calavera rompe su dado más alto, el ladrón se trae el más
  // bajo (y lo que valía se me suma), el fuego quema su mejor combo. Si trae paraguas, para el primero.
  async function ataques(grupo, c, at) {
    const calaveras = grupo.filter(d => d.cara === 'calavera'), de = que => grupo.find(d => d.regla.poder === que);
    let n = 0, hubo = false, suyo = M.visto;                          // su total baja paso a paso, con lo que le quita cada ataque
    for (const x of at.pasos) {
      const mio = x.que === 'calavera' ? calaveras[n++] : de(x.que), icono = x.que;
      await espera(260);
      if (mio) latirDado(mio, 1.5, 460, 0.12);
      if (x.parado) { volar(svgIcono(icono), 'grande', mio ? puntoDado(mio) : sobreMisDados(), sobreLaRival(), 460); await espera(420); await paraguas(); continue; }
      hubo = true;
      if (x.que === 'fuego') {
        const p = puntoDeGrupo(x.grupo);
        volar(svgIcono('fuego'), 'rojo grande', mio ? puntoDado(mio) : sobreMisDados(), p, 480); son('fuego');
        await espera(450);
        cartelon(`${svgIcono('fuego')} <b>−${x.baja}</b>`, 'fuego', 1100, p); rayos(p, 'rojo', 800); temblar(1.1);
        for (const y of M.dados) if (y.g === x.grupo && !y.ido) latirDado(y, 0.8, 320);
        ponerPlaca(x.grupo);
      } else {
        const suyo = dibujoDe(x.grupo, x.dado), p = suyo ? puntoDado(suyo) : sobreLaRival();
        volar(svgIcono(icono), x.que === 'calavera' ? 'morado grande' : 'grande', mio ? puntoDado(mio) : sobreMisDados(), p, 480); son(x.que === 'calavera' ? 'calavera' : 'robar');
        await espera(450);
        if (x.que === 'calavera') { velo('morado'); temblar(0.9); son('golpe', { fuerza: 1 }); cartelon(`${svgIcono('calavera')} <b>−${x.baja}</b>`, 'morado', 1050, p); if (suyo) sacarDeMesa(suyo, 'rompe'); }
        else {                                                        // el ladrón: su dado viene a mi total, y lo que valía se me suma
          cartelon(`${svgIcono('ladron')} <b>+${x.vale}</b>`, 'noche', 1050, p);
          if (suyo) sacarDeMesa(suyo, 'roba');
          await espera(430);
          st.total += x.vale; ponerTotal('yo', st.total, 1.4); son('cuenta', { n: 4 });
        }
        ponerPlaca(x.grupo);
      }
      suyo -= x.baja; await totalRivalA(suyo);
      await espera(260);
    }
    if (M.t && M.visto !== totalDeTablero(M.t)) await totalRivalA(totalDeTablero(M.t));
    if (hubo) reacciona('robada', 2400);
    if (at.giros) {                                                   // el dulce me devuelve un giro
      const d = de('dulce');
      await espera(260);
      if (d) { latirDado(d, 1.5, 460, 0.12); volar(svgIcono('giro'), 'rosa grande', puntoDado(d), centroDe('girar'), 560); }
      await espera(500);
      J.yo.giros += at.giros; pintarEstado(); son('cura'); latir('girar');
      await espera(240);
    }
    if (c.monedas) {                                                  // el Dado d20 (el «dado de la suerte»): una moneda por cada dado de tréboles que lancé
      await espera(220);
      actua('trebol');
      for (const d of grupo) if (d.palo === 'treboles') { latirDado(d, 1.3, 300, 0.08); volar(`${svgIcono('moneda')}`, 'suma', puntoDado(d), centroDe('monedasYo'), 520); }
      await espera(480);
      corrida.monedas += c.monedas; pintarEstado(); latir('monedasYo'); son('moneda');
      await espera(220);
    }
  }

  // --- una jugada: elijo, lanzo, se cuenta, mis poderes actúan y, si no la alcancé, la rival responde ---
  const GUIA = 'Supera mi total. Toca tus dados y lanza.';        // la guía de la primera jugada: una sola frase corta; lo demás lo enseñan las flechas
  async function turno() {
    st.turno++;
    pintarEstado();
    $('ronda').textContent = `Ronda ${corrida.ronda}/${RONDAS}`;
    marcarDado();
    // 1. elijo de 1 a 5 dados (antes puedo girar, descartar o usar la Señorita mochi)
    st.fase = 'elige'; sel.clear(); selRival.clear(); pintarSeleccion(); pintarBoton(); pintarObjetos(); senalar('mano');
    if (guiando() && st.hechas === 0) reacciona('reto', 0, GUIA);
    await decidir();
    senalar(null);
    const mios = [...sel], con = contexto();                         // en el orden en que los elegí: el primero es «el primer dado lanzado»
    sel.clear(); st.fase = 'lanzando'; st.jugadas--; marcarTriple(); pintarBoton(); pintarObjetos(); pintarEstado(); son('corazon', { en: 0.1 });      // una jugada menos
    if (guiando()) rival.callar();
    // 2. lanzo: el servidor resuelve la jugada entera (lo que relanza el trébol y la cuenta); aquí solo se anima
    const t = lanzarEnServidor(datosDe(mios), con, st.partidas === 1 && unaVez('re') ? guion.re : null);      // ← la cuenta la hace el servidor
    const c = t.cuenta, SIGNO = { picas: '♠', corazones: '♥', diamantes: '♦', treboles: '♣' }, carta = (x, i) => decir(x) + (c.palos[i] && esNumero(x) ? SIGNO[c.palos[i]] : '');
    $('decidido').textContent = `Lanzas: ${lista(t.primeras.map(carta))}`; $('decidido').classList.remove('ok');
    await lanzarDados(mios);
    if (t.relanzados.length) {
      for (const d of mios) if (d.cara === 'trebol') latirDado(d, 1.5, 460, 0.12);
      cartelon(svgIcono('trebol'), 'verde'); son('trebol');
      await espera(750);
      await relanzar(t.relanzados.map(i => [mios[i], t.finales[i]]));
    }
    mios.forEach((d, i) => { d.vale = c.valores[i]; d.rango = c.rangos[i]; d.palo = c.palos[i]; });
    const cayo = mios.map(d => d.cayo), igual = mios.every((d, i) => d.cayo === t.finales[i]);
    $('decidido').textContent = `Lanzaste: ${lista(t.finales.map(carta))} · ${igual ? 'cayó igual ✓' : 'no coincidió ✗'}`; $('decidido').classList.toggle('ok', igual);
    st.fase = 'cuenta';
    const antes = { yo: st.total, rival: totalDeTablero(M.t) };
    const visto = await sumar(mios, t, con);
    st.hechas++;
    // 3. mis poderes actúan sobre su mesa (lo resuelve el servidor)
    const at = atacar(M.t, c);                                        // ← el servidor
    const reg = {
      turno: st.turno, que: 'jugada', ids: mios.map(d => d.id), tipos: mios.map(d => d.tipo), prestados: mios.map(d => !!d.prestado), menos: mios.map(d => d.menos || 0),
      primeras: t.primeras, relanzados: t.relanzados, finales: t.finales, cayo, igual, con: { objetos: [...con.objetos], copia: con.copia, primera: con.primera },
      cuenta: c, visto, antes, pasos: at.pasos, robado: at.robado, giros: at.giros, frena: at.frena, respuesta: null, apagado: false, segunda: null, gano: false,
    };
    if (at.pasos.length || at.giros || c.monedas) await ataques(mios, c, at);
    else if (c.total >= 45) reacciona('buena', 2200); else if (c.total <= 16) reacciona('floja', 2200);
    await espera(380);
    // 4. ¿ya la alcancé? Si trae su segunda oportunidad, la primera vez suelta 3 dados de golpe
    if (st.total >= totalDeTablero(M.t) && M.t.segunda) {
      M.t.segunda = false; M.gastados.segunda = true; pintarObjetos(); actua('segunda', true);
      cartelon(`${pix(OBJETOS_RIVAL.segunda, 'pix')} <b>+${SEGUNDA}</b>`, 'imo grande', 1300, sobreLaRival()); son('premioGrande'); reacciona('segunda', 2400);
      await espera(900);
      st.fase = 'imo'; pintarBoton();
      reg.segunda = await respondeLaRival(SEGUNDA);
    }
    reg.total = { yo: st.total, rival: totalDeTablero(M.t) };
    if (st.total >= reg.total.rival) { reg.gano = true; historia.push(reg); return fin(true); }
    if (st.jugadas <= 0) { historia.push(reg); return fin(false); }
    // 5. no la alcancé: la rival responde (suelta un dado más), salvo que mi escudo o mi extintor la frenen
    st.fase = 'imo'; pintarBoton();
    if (at.frena) {
      const escudos = mios.filter(d => d.cara === 'escudo');
      for (const d of escudos) { latirDado(d, 1.45, 420, 0.1); volar(svgIcono('escudo'), 'celeste grande', puntoDado(d), sobreLaRival(), 520); }
      await espera(480);
      cartelon(svgIcono('escudo'), 'celeste grande', 1100, sobreLaRival()); rayos(sobreLaRival(), 'celeste', 700); son('escudo'); son('bloqueo', { en: 0.1 }); reacciona('frenada', 2200);
      await espera(760);
    } else if (tengo('extintor') && !st.usados.extintor) {
      st.usados.extintor = true; reg.apagado = true; pintarObjetos(); actua('extintor');
      volar(pix(OBJETOS.extintor, 'pix'), 'grande', centroDeObjeto('extintor'), sobreLaRival(), 520);
      await espera(480);
      cartelon(pix(OBJETOS.extintor, 'pix grande'), 'celeste', 1100, sobreLaRival()); rayos(sobreLaRival(), 'celeste', 700); son('bloqueo'); reacciona('frenada', 2200);
      await espera(760);
    } else {
      const cuantos = RESPUESTA * (M.objetos.includes('control') ? 2 : 1);
      if (cuantos > RESPUESTA) actua('control', true);
      reacciona('responde', 1700);
      reg.respuesta = await respondeLaRival(cuantos);
    }
    reg.total = { yo: st.total, rival: totalDeTablero(M.t) };
    historia.push(reg);
    if (st.total >= reg.total.rival * 0.85 && st.jugadas > 0 && !reg.respuesta) reacciona('cerca', 2200);
    // 6. se recoge mi jugada y la mano se vuelve a llenar: lo usado y lo descartado vuelve al saco
    limpiarMesa(); st.fase = 'roba'; pintarBoton();
    await espera(520);
    rellenarSaco(); ajustarMano(Math.max(corrida.mano, enMano().length)); llegar(); pintarEstado();
    await espera(460);
    turno();
  }

  // La ronda termina cuando alcanzo a la rival (gano) o cuando se me acaban las jugadas (pierdo). Si la gano, cobro y
  // paso por la tienda; si era la última, gané la partida. Si la pierdo, se acaba la partida.
  function fin(gano) {
    st.sigue = gano && corrida.ronda < RONDAS;                         // gané la ronda y quedan más: la partida sigue
    st.fase = 'fin'; pintarBoton(); pintarObjetos(); senalar(null);
    for (const d of enMano()) if (d.menos) { d.menos = 0; quitarEtiqueta(d.marca); d.marca = null; }
    st.resultado = { ronda: corrida.ronda, gano, jugadas: st.hechas, sobran: st.jugadas, premio: 0, total: { yo: st.total, rival: totalDeTablero(M.t) } };
    if (gano) { cartel('¡La superaste!', 'gano'); son('gana'); rayos(puntoTotal('yo'), 'oro', 900); reacciona(corrida.ronda === RONDAS ? 'pierde_todo' : 'pierde', 2800); }
    else { cartel(`Gana ${IMO.nombre}`, 'pierdo'); son('pierde'); velo('rosa'); temblar(1.4); reacciona('gana', 2800); }
    if (st.sigue) return ganarRonda();
    const seg = segundos(), duro = seg >= 60 ? `${Math.floor(seg / 60)} min ${seg % 60} s` : `${seg} s`;
    st.duro = seg;
    guardado.poner(PARTIDA, null);                                      // la partida terminó: ya no hay nada que continuar
    // el récord: la ronda más lejana a la que se llegó; y si se ganó la partida entera, el menor tiempo
    const previo = guardado.leer(RECORD), mejor = !previo || (gano ? !previo.gano || seg < previo.seg : !previo.gano && corrida.ronda > previo.ronda);
    if (mejor) guardado.poner(RECORD, { ronda: corrida.ronda, gano, seg });
    $('finTitulo').textContent = gano ? '¡Ganaste!' : 'Perdiste';
    $('finTexto').textContent = `${gano ? `${RONDAS} de ${RONDAS}` : `Ronda ${corrida.ronda} de ${RONDAS} · ${st.total} de ${totalDeTablero(M.t)}`} · ${duro}`;
    $('finRecord').hidden = !(mejor && (gano || corrida.ronda > 1)); $('finRecord').innerHTML = `${svgIcono('trofeo')}¡Nuevo récord!`;
    son(gano ? 'victoria' : 'perder', { en: 0.45 });
    luego(() => { $('fin').hidden = false; }, 1100);
  }
  // Gané la ronda: las monedas vuelan a mi placa (4, y 1 más por cada jugada que me sobró; con la Jarra de propinas,
  // 2 más), y se abre la tienda.
  async function ganarRonda() {
    const premio = premioDeRonda(st.jugadas, corrida);
    st.resultado.premio = premio;
    son('rondaGanada', { en: 0.35 });
    await espera(900);
    // cada jugada que sobró se vuelve una moneda
    for (const el of [...$('misJugadas').children].filter(x => !x.classList.contains('gastada'))) { const r = el.getBoundingClientRect(); volar(svgIcono('moneda'), 'suma', pantalla.aLocal(r.left + r.width / 2, r.top + r.height / 2), centroDe('monedasYo'), 520); }
    if (tengo('jarra')) { actua('jarra'); volar(svgIcono('moneda'), 'suma', centroDeObjeto('jarra'), centroDe('monedasYo'), 620); }
    volar(`${svgIcono('moneda')} +${premio}`, 'suma grande', mundo.aPantalla(0, 0.5, FILA), centroDe('monedasYo'), 700); son('vuela');
    await espera(640);
    corrida.monedas += premio; pintarEstado(); latir('monedasYo'); son('moneda');
    await espera(700);
    corrida.ronda++;
    await tienda();
    nuevaRonda();
  }

  // ================================================================ la tienda, entre ronda y ronda
  // Arriba, las ofertas (las sortea el servidor). En medio, mis objetos (se pueden vender: devuelven la mitad). Abajo,
  // mis dados, cada uno con sus caras: los huecos se ven vacíos. Un artículo que pide un dado (una cara para un hueco,
  // el duplicador, la tijera) se toca primero y después se toca el dado.
  let enTienda = null;                         // lo que se ofrece ahora, el artículo elegido y cómo se sale
  const DE_INICIO = nuevaCorrida().n;          // los dados con los que se empieza (los que se compran después llevan un número mayor)
  const cartaDeTienda = (id, i) => {
    const a = TIENDA[id], d = a.clase === 'dado' ? DADOS[a.dado] : null, elegida = enTienda.elegido === i, cuesta = precioDe(corrida, id);
    return `<button class="carta${a.clase === 'objeto' ? ' de-objeto' : ''}" type="button" data-i="${i}" data-id="${id}" aria-pressed="${elegida}"${puedeComprar(corrida, id) ? '' : ' disabled'}>${marcaDeArticulo(id)}<b>${nombreDeArticulo(id)}</b>`
      + `${d ? `<span class="caras" style="background:${d.color.cuerpo};color:${d.color.tinta}">${carasDe(d)}</span>` : ''}<span>${breveDeArticulo(id)}</span><em class="precio${cuesta < a.precio ? ' rebajado' : ''}">${precio(cuesta)}</em></button>`;
  };
  const dadito = (d, valido) => {
    const def = DADOS[d.base], c = def.color || { cuerpo: '#ffffff', tinta: '#18244f' };
    const caras = def.carta ? d.caras : [...new Set(d.caras)].sort((a, b) => (typeof a === 'number' ? a : 99) - (typeof b === 'number' ? b : 99));
    const cara = x => (x === HUECO ? '<i class="hueco"></i>' : `<i${HABILIDADES_DE_CARA[x] ? ` class="hab" style="color:${HABILIDADES_DE_CARA[x].tinta}"` : ''}>${marcaHtml(x)}</i>`);
    return `<button class="dadito${valido ? ' valido' : ''}" type="button" data-k="${d.k}" style="background:${c.cuerpo};color:${c.tinta}"${valido ? '' : ' tabindex="-1"'}><b>${def.palo ? svgIcono(PALOS[def.palo].icono) : marcaHtml(def.icono || def.muestra)}</b>${caras.map(cara).join('')}</button>`;
  };
  function pintarTienda(nuevo = null) {
    const t = enTienda, id = t.elegido === null ? null : t.ofertas[t.elegido], validos = id ? objetivos(corrida, id) : [];
    $('tiendaMonedas').textContent = corrida.monedas;
    $('tiendaTengo').innerHTML = `<span>${svgIcono('jugada')}${jugadasDe(corrida)}</span><span>${svgIcono('giro')}${corrida.giros}</span><span>${svgIcono('cambio')}${corrida.descartes}</span><span>${svgIcono('mano')}${corrida.mano}</span>`;
    $('ofertas').innerHTML = t.ofertas.map((x, i) => (x ? cartaDeTienda(x, i) : '<span class="carta vendida" aria-hidden="true"></span>')).join('');
    // mis objetos: 5 sitios. Al tocar uno se ve lo que hace y aparece el botón para venderlo
    const mios = corrida.objetos.map(o => `<button class="objeto${t.vende === o ? ' elegido' : ''}" type="button" data-id="${o}" aria-pressed="${t.vende === o}" aria-label="${OBJETOS[o].nombre}">${pix(OBJETOS[o])}</button>`).join('');
    const vende = t.vende ? `<span class="nota-objeto"><b>${OBJETOS[t.vende].nombre}.</b> ${breveDe(OBJETOS[t.vende])}</span><button class="vender" id="vender" type="button">Vender ${precio('+' + ventaDe(t.vende))}</button>` : '';
    $('tiendaObjetos').innerHTML = `<span class="sitios">${mios}${'<i class="objeto vacio"></i>'.repeat(Math.max(0, MAX_OBJETOS - corrida.objetos.length))}</span>${vende}`;
    // los 12 dados con los que se empieza van por palo, en columnas; los que se suman después (especiales y copias), en una fila debajo
    const mio = d => dadito(d, validos.includes(d.k)), deInicio = corrida.dados.filter(d => d.k < DE_INICIO), sumados = corrida.dados.filter(d => d.k >= DE_INICIO);
    const grupos = Object.keys(PALOS).map(palo => deInicio.filter(d => DADOS[d.base].palo === palo)).filter(g => g.length);
    $('misDados').innerHTML = `<div class="palos">${grupos.map(g => `<div class="grupo">${g.map(mio).join('')}</div>`).join('')}</div>${sumados.length ? `<div class="sumados">${sumados.map(mio).join('')}</div>` : ''}`;
    $('misDados').classList.toggle('eligiendo', !!id);
    if (nuevo !== null) { const el = $('misDados').querySelector(`[data-k="${nuevo}"]`); if (el) el.classList.add('nuevo'); }
    $('otrasOfertas').disabled = corrida.monedas < OTRAS_OFERTAS;
    $('sigRonda').textContent = `Ronda ${corrida.ronda} ›`;
  }
  // «guardadas»: las ofertas con las que se quedó una partida guardada en la tienda (al continuar no se sortean otras gratis).
  function tienda(guardadas = null) {
    const pedidas = unaVez('oferta') && consulta.has('oferta') ? consulta.get('oferta').split(',') : null;
    enTienda = { ofertas: guardadas ? guardadas.map(x => (TIENDA[x] ? x : null)) : ofertasDelServidor(corrida, pedidas), elegido: null, vende: null, compras: [], ventas: [], cambios: 0, salir: null };      // ← las ofertas las sortea el servidor
    pintarTienda(); $('tienda').hidden = false; son('abrir');
    guardarPartida('tienda');
    return new Promise(r => { enTienda.salir = r; });
  }
  function comprarEnTienda(i, k) {
    const id = enTienda.ofertas[i], antes = corrida.n;
    if (!id || !comprar(corrida, id, k)) return false;
    enTienda.ofertas[i] = null; enTienda.elegido = null; enTienda.vende = null; enTienda.compras.push({ id, k });
    pintarTienda(TIENDA[id].clase === 'cara' ? k : corrida.n > antes ? corrida.n - 1 : null);
    latir('tiendaTiene'); son(TIENDA[id].clase === 'cara' ? 'encaja' : TIENDA[id].clase === 'tijera' ? 'tijera' : TIENDA[id].clase === 'objeto' ? 'premio' : 'comprar');
    if (TIENDA[id].clase === 'objeto') { const el = $('tiendaObjetos').querySelector(`[data-id="${TIENDA[id].objeto}"]`); if (el) el.classList.add('nuevo'); }
    guardarPartida('tienda');
    return true;
  }
  function venderEnTienda(objeto) {
    if (!enTienda || !vender(corrida, objeto)) return false;
    enTienda.vende = null; enTienda.ventas.push(objeto);
    pintarTienda(); latir('tiendaTiene'); son('moneda'); guardarPartida('tienda');
    return true;
  }
  $('ofertas').addEventListener('click', e => {
    const c = e.target.closest('.carta[data-i]');
    if (!c || !enTienda) return;
    const i = +c.dataset.i, id = enTienda.ofertas[i];
    if (!id || !puedeComprar(corrida, id)) return;
    if (TIENDA[id].pide) { enTienda.elegido = enTienda.elegido === i ? null : i; enTienda.vende = null; son(enTienda.elegido === null ? 'soltar' : 'elegir'); pintarTienda(); }      // falta tocar el dado
    else comprarEnTienda(i, null);
  });
  $('misDados').addEventListener('click', e => {
    const b = e.target.closest('.dadito');
    if (b && enTienda && enTienda.elegido !== null) comprarEnTienda(enTienda.elegido, +b.dataset.k);
  });
  $('tiendaObjetos').addEventListener('click', e => {
    if (!enTienda) return;
    if (e.target.closest('#vender')) { venderEnTienda(enTienda.vende); return; }
    const b = e.target.closest('.objeto[data-id]');
    if (!b) return;
    enTienda.vende = enTienda.vende === b.dataset.id ? null : b.dataset.id; enTienda.elegido = null;
    son(enTienda.vende ? 'elegir' : 'soltar'); pintarTienda();
  });
  $('otrasOfertas').addEventListener('click', () => {
    if (!enTienda || corrida.monedas < OTRAS_OFERTAS) return;
    corrida.monedas -= OTRAS_OFERTAS; enTienda.cambios++; enTienda.elegido = null; enTienda.vende = null;
    enTienda.ofertas = ofertasDelServidor(corrida);                    // ← otras ofertas, también del servidor
    pintarTienda(); son('barajar'); guardarPartida('tienda');
  });
  $('sigRonda').addEventListener('click', () => {
    if (!enTienda) return;
    $('tienda').hidden = true;
    const salir = enTienda.salir; enTienda = null; salir();
  });

  // ================================================================ la partida: 10 rondas
  let corrida = nuevaCorrida();
  // Empieza una partida desde cero. (La primera vez se pueden pedir cosas por la dirección, para pruebas y capturas.)
  // «g»: una partida guardada, para continuarla donde quedó (su ronda, sus monedas, sus dados y lo comprado).
  const segundos = () => Math.round((performance.now() - corrida.inicio) / 1000);
  function guardarPartida(donde) {
    const { inicio, ...lleva } = corrida;
    guardado.poner(PARTIDA, { v: 3, donde, corrida: lleva, seg: segundos(), ofertas: donde === 'tienda' && enTienda ? enTienda.ofertas : null });
  }
  function nuevaPartida(g = null) {
    corrida = nuevaCorrida();
    if (g) { Object.assign(corrida, g.corrida); corrida.inicio = performance.now() - (g.seg || 0) * 1000; return; }
    if (st.partidas === 0 && DIRECTO) {
      corrida.ronda = Math.max(1, Math.min(RONDAS, +consulta.get('ronda') || 1));
      corrida.monedas = 9999;
      for (const c of (consulta.get('compras') || '').split(',').filter(Boolean)) { const [id, k] = c.split(':'); if (TIENDA[id]) comprar(corrida, id, k === undefined ? null : +k); }
      corrida.monedas = Math.max(0, +consulta.get('monedas') || 0);
    }
    corrida.inicio = performance.now();
  }
  // Deja la mesa sin dados y sin letreros (entre ronda y ronda, o al salir al menú).
  function quitarTodo() {
    tiros.length = 0; movs.length = 0;
    for (const d of creados) mundo.escena.remove(d.malla);
    for (const m of M.placas) if (m) { mundo.escena.remove(m); m.geometry.dispose(); m.material.dispose(); }
    creados = []; M.placas = []; M.dados = []; M.sitios = []; M.libres = []; enMesa = []; sel.clear(); selRival.clear();
    for (const t of [...etiquetas]) quitarEtiqueta(t);
    for (let i = 0; i < MESA.maxMano; i++) mundo.marcarRanura(i, false);
    for (const id of ['totalYo', 'totalRival', 'choque']) { $(id).hidden = true; $(id).classList.remove('doble', 'alcanza'); marcas[id] = null; }
    pintarDetalle('');
    for (const el of [...$('ui').querySelectorAll('.vuela, .cartelon, .rayos, .velo, .valor, .amuleto')]) el.remove();
    for (const id of ['dedo', 'dedoMano', 'ayudaDado']) $(id).hidden = true;
  }
  // Empieza una ronda: mis dados son los de la partida (con lo comprado); la rival trae sus objetos y juega primero.
  async function nuevaRonda() {
    quitarTodo();
    const primera = st.partidas === 0, ronda = corrida.ronda;
    Object.assign(st, { fase: 'imo', turno: 0, total: 0, hechas: 0, usados: {}, sigue: false, resultado: null });
    st.tope = st.jugadas = jugadasDe(corrida);
    // mis dados: cada uno con sus propias caras. Con ?mano=… (por el nombre de su dado de origen) se fija el orden
    const tipos = corrida.dados.map(d => fabricar('yo', 'yo' + d.k, d.base, d.caras));
    const enOrden = pedidos => {
      const quedan = barajar([...tipos]), delante = [];
      for (const b of pedidos) { const k = quedan.findIndex(t => DADOS[t].base === b); if (k >= 0) delante.push(quedan.splice(k, 1)[0]); }
      return [...delante, ...quedan];
    };
    const todos = enOrden(primera ? pedido('mano') : []).map(t => { const d = crearDado('yo', t); creados.push(d); return d; });
    J.yo = { saco: [...todos], usados: [], mano: Array(corrida.mano).fill(null), todos, giros: corrida.giros, descartes: corrida.descartes };
    const f = formaMano(corrida.mano); mundo.ponerMano(corrida.mano, f.paso, f.e);
    // la rival de esta ronda: los objetos que trae y lo que pone en la mesa (lo decide el servidor)
    const mesa = mesaDeLaRival(ronda, primera ? { objetos: guion.imo || undefined, objetivo: guion.pone && guion.pone.length === 2 ? guion.pone : undefined } : {});      // ← el servidor
    Object.assign(M, { t: mesa.tablero, objetos: mesa.objetos, gastados: {}, visto: 0, vistos: 0 });
    habilidad = M.objetos.includes('mando') ? lagDef : null;
    trazarMesa(M.t.grupos.length, (st.tope - 1) * RESPUESTA * (M.objetos.includes('control') ? 2 : 1) + (M.t.segunda ? SEGUNDA : 0));
    guardarPartida('ronda');                                           // si se cierra el juego, «Continuar» vuelve al principio de esta ronda
    st.partidas++; historia.length = 0;
    $('decidido').textContent = 'Lo que muestra tu mano ya está decidido'; $('decidido').classList.remove('ok');
    $('suNivel').textContent = `Nivel ${ronda}`; $('ronda').textContent = `Ronda ${ronda}/${RONDAS}`;
    latir('ronda'); son('ronda');
    pintarEstado(); pintarObjetos(); pintarBoton();
    // la rival saluda (o avisa de que subió de nivel), enseña sus objetos y juega primero
    rival.reposo(); reacciona(ronda === 1 ? 'inicio' : 'ronda', 2200);
    await espera(950);
    for (const id of M.objetos) { M.vistos++; pintarObjetos(); actua(id, true); son('destapa'); await espera(300); }
    await juegaLaRival();
    if (!(guiando() && conGuia)) reacciona('reto', 2600);
    // mi total empieza en 0 (con el Tarro de galletas, con unos puntos de ventaja) y llega mi primera mano
    ponerTotal('yo', 0);
    if (tengo('galletas')) {
      actua('galletas'); volar(`+${GALLETAS}`, 'suma', centroDeObjeto('galletas'), puntoTotal('yo'), 520);
      await espera(480);
      st.total = GALLETAS; ponerTotal('yo', st.total, 1.4); son('cuenta', { n: 3 });
    }
    llegar(primera ? guion.caras : null);
    pintarEstado();
    await espera(650);
    turno();
  }
  $('otraVez').addEventListener('click', () => { $('fin').hidden = true; conGuia = false; vez++; nuevaPartida(); nuevaRonda(); });
  $('alMenu').addEventListener('click', salirAlMenu);

  // ================================================================ la portada (el menú de inicio)
  // Detrás se ven la mesa vacía y la rival, que espera. «Jugar» empieza una partida desde cero; si hay una a medias
  // guardada en el teléfono, «Continuar» la sigue desde el principio de su ronda (o desde la tienda).
  function pintarPortada() {
    const g = partidaGuardada(), r = guardado.leer(RECORD);
    // con una partida a medias, lo primero es «Continuar»; «Partida nueva» queda debajo, en pequeño
    $('continuar').hidden = !g; if (g) $('continuar').innerHTML = `Continuar<small>Ronda ${g.corrida.ronda} de ${RONDAS}</small>`;
    $('jugar').textContent = g ? 'Partida nueva' : 'Jugar'; $('jugar').classList.toggle('claro', !!g);
    const hay = !!r && (r.gano || r.ronda > 1);
    $('record').hidden = !hay; if (hay) $('record').innerHTML = `${svgIcono('trofeo')}${r.gano ? `Récord: ¡${RONDAS} de ${RONDAS}!` : `Récord: ronda ${r.ronda}`}`;
  }
  function abrirPortada() {
    pintarPortada(); pintarAjustes();
    st.fase = 'menu'; $('juego').classList.add('en-menu'); $('inicio').hidden = false;
    rival.reposo(); reacciona('menu', 0);
  }
  function empezar(g = null) {
    sonido.despertar(); son('empezar');
    $('inicio').hidden = true; $('juego').classList.remove('en-menu'); rival.callar();
    if (st.partidas > 0) conGuia = false;                             // las flechas de la guía, solo la primera vez
    vez++;
    nuevaPartida(g);
    if (g && g.donde === 'tienda') tienda(g.ofertas).then(nuevaRonda); else nuevaRonda();
  }
  $('jugar').addEventListener('click', () => empezar());
  $('continuar').addEventListener('click', () => empezar(partidaGuardada()));
  // Salir al menú: lo que estaba a medias en la partida ya no sigue (la partida guardada se queda para «Continuar»).
  function salirAlMenu() {
    vez++;
    for (const id of ['tienda', 'fin', 'reglas', 'menuPausa']) $(id).hidden = true;
    resolverAccion = null; enTienda = null;
    quitarTodo();
    J.yo = null; M.t = null; M.objetos = []; M.vistos = 0;
    abrirPortada();
  }

  // Para las pruebas automáticas: tocar un dado de mi mano o uno de la rival, y mirar cómo va la partida.
  window.__juego = {
    st, J, M, sel, selRival, mundo, rival, historia,
    tocar: i => alternar(J.yo.mano[i]),
    tocarRival: (g, k) => { const x = dibujoDe(g, k); if (x) tocarRival(x); return !!x; },
    mano: () => J.yo.mano.map(d => (d ? d.tipo : null)),
    caras: () => J.yo.mano.map(d => (d ? d.cara : null)),
    ids: () => J.yo.mano.map(d => (d ? d.id : null)),
    prestados: () => J.yo.mano.map(d => !!(d && d.prestado)),
    marcado: () => J.yo.mano.findIndex(d => d && d.menos),
    saco: () => ({ dentro: J.yo.saco.length, usados: J.yo.usados.length, todos: J.yo.todos.length }),
    // los dos totales: lo que dicen las reglas y lo que se ve en la pantalla
    total: () => ({ yo: st.total, rival: M.t ? totalDeTablero(M.t) : 0, visto: { yo: $('totalYo').hidden ? null : +$('totalYo').textContent, rival: $('totalRival').hidden ? null : +$('totalRival').textContent } }),
    // la mesa de la rival: sus grupos, sus objetos y cuántos dados suyos hay dibujados
    mesa: () => (M.t ? {
      grupos: M.t.grupos.map(g => ({ extra: !!g.extra, quemado: !!g.quemado, total: cuentaDeGrupo(g, M.t).total, bono: cuentaDeGrupo(g, M.t).bono, dados: g.dados.map(d => ({ base: d.base, cara: d.cara, vale: d.vale, rango: d.rango, palo: d.palo, fuera: !!d.fuera, protegido: !!d.protegido, mio: !!d.mio })) })),
      objetos: [...M.objetos], gastados: { ...M.gastados }, paraguas: !!M.t.paraguas, segunda: !!M.t.segunda, pase: !!M.t.pase,
      dibujados: M.dados.filter(x => !x.ido && x.malla.visible).length, filas: new Set(M.sitios.map(s => s[0].z)).size, tamano: M.e,
      // cuántos de sus dados dibujados no muestran arriba la cara que les tocó (debe ser 0)
      malCaidos: M.dados.filter(x => !x.ido && caraArriba(x.def, x.malla.quaternion) !== x.d.cara).length,
    } : null),
    // la partida de 10 rondas y la tienda: lo que llevo, las caras de cada dado y lo que se ofrece
    corrida: () => JSON.parse(JSON.stringify(corrida)),
    dado: tipo => ({ base: DADOS[tipo].base || tipo, caras: [...DADOS[tipo].caras] }),
    enTienda: () => !$('tienda').hidden,
    enPortada: () => !$('inicio').hidden,
    sonido, guardado: () => partidaGuardada(), record: () => guardado.leer(RECORD), vez: () => vez,
    tienda: () => (enTienda ? { ofertas: [...enTienda.ofertas], elegido: enTienda.elegido, vende: enTienda.vende, compras: [...enTienda.compras], ventas: [...enTienda.ventas], cambios: enTienda.cambios } : null),
  };

  await rival.listo;
  requestAnimationFrame(cuadro);
  if (DIRECTO) {
    nuevaPartida();
    if (consulta.has('tienda')) await tienda();                        // (para capturas) la tienda, nada más empezar
    nuevaRonda();
  } else abrirPortada();
}

arrancar();
