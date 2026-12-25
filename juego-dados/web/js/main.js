// Mesa de dados 3D · prueba jugable: UNA PARTIDA DE 10 RONDAS de «El reto», con tienda entre ronda y ronda.
// (Ideas de Edgar, 24/12/2026: «Imo inicialmente juega una cantidad de dados normales y de combo… nosotros deberemos con 5
// jugadas de dados igualar y superar esa puntuación»; «noté que Imo tenía varias combinaciones de dados en la mesa. Quiero
// que ahora se me permita seleccionar a cuál de todas atacaré… y si aún es más fuerte que la siguiente, también la
// destruye y hace combo, y me permite lanzar un dado más»; «los dados pueden subirse de nivel desde la mano,
// combinándose»; «introduce al juego los dados negativos»; «la mano del jugador ahora es de hasta 8 dados».)
//   · Se empieza con 12 dados de 4 caras (3 de cada palo). COMBINANDO dos del mismo tamaño en la mano sale uno más
//     grande, para toda la partida: 4 → 6 → 8 → 20 caras (el de 20 es el de póker: trae J, Q, K y A).
//   · En cada ronda LA RIVAL JUEGA PRIMERO: pone sus combinaciones en la mesa (rival.js), cada una con lo que vale.
//   · Yo tengo 5 JUGADAS de hasta 5 dados de mi mano de 8. Cada jugada ataca UNA combinación, la que yo elija: si mi
//     jugada vale igual o más, la rompo; lo que sobra sigue con la de al lado (COMBO) y salen dados de regalo.
//   · Después de cada jugada la rival refuerza una combinación o lanza un DADO NEGATIVO (un escudo en mi mano lo para).
//   · Si rompo todas, gano la ronda: cobro monedas y se abre la TIENDA (reglas.js). Si se me acaban las jugadas, se
//     acaba la partida.
// Una jugada, por dentro:
//   0. Vuelven al saco los dados usados y los descartados, y la mano se llena. Caen los dados negativos que esperaban.
//   1. Elijo mis dados (el orden importa: el primero es «el primer dado lanzado») y la combinación que ataco. Antes
//      puedo «Girar» (se lanzan otra vez en mi mano), «Descartar» (salen y llegan otros del saco), «Combinar» (dos
//      dados iguales de tamaño se funden en uno más grande) o usar un objeto que se toca (la Señorita mochi).
//   2. Lanzo: los dados caen con lo que ya mostraban. Se suman, dado por dado: esa es mi fuerza; el combo multiplica sus dados.
//   3. Mis poderes actúan sobre la combinación que ataco (la calavera rompe su dado más alto, el ladrón le roba, el
//      fuego quema su combo) y después va el golpe. Si la rompe y sobra, sigue con la de al lado: combo y dados de regalo.
//   4. Si no le queda ninguna, gané la ronda. Si no, la rival juega: refuerza o lanza un dado negativo.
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
import { DADOS, JUGADAS, HABILIDADES, HABILIDADES_DE_CARA, PALOS, TALLAS, OBJETOS, OBJETOS_RIVAL, MAX_OBJETOS, RONDAS, TURNOS, MANO, MAX_TIRO, GIROS, DESCARTES, COMBINA, RAYO, TIENDA, OTRAS_OFERTAS, RESPUESTA, CALCULABOT,
  esNumero, valorDe, sitios, paloDe, aRelanzar, decir, definir, caraAlta, habilidadesDe, libresDe, nuevaCorrida, comprar, puedeComprar, precioDe, ventaDe, vender, objetivos, premioDeRonda, jugadasDe,
  cuentaDeJugada, cuentaDeGrupo, valeGrupo, gruposEnPie, masAltoDeGrupo, asaltar, reforzar, ponerGrupo, cambiar, sePuedeCambiar, seCombinan, combinar } from './reglas.js';
import { svgIcono } from './iconos.js';
import { sortear, lanzar as lanzarEnServidor, elegir as alAzar, mezclar, mesaDeLaRival, planDeLaRival, refuerzo as refuerzoDeLaRival, dadosNegativos, segundaDeLaRival, golpeNegativo, ofertas as ofertasDelServidor } from './servidor-de-prueba.js';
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
  //   ?mano=picas4,espejo,#6  el orden de mi saco en la primera ronda (los 8 primeros son mi mano); «#6» = mi dado número 6
  //   ?dados=picas6,picas20,… los dados con los que empiezo, en lugar de los 12 de 4 caras
  //   ?caras=4.k.2.c.e        lo que muestra mi primera mano (un número; a, j, q, k = esas cartas; c = calavera,
  //                           e = estrella, t = trébol, s = escudo, w = comodín, n = nada, m = espejo, r = rayo)
  //   ?re=6.6                 lo que sale al relanzar por el trébol en mi primera jugada
  //   ?giro=6.k               lo que sale la primera vez que giro dados; ?llegan=5.a  lo que muestran los dados que llegan en mi primer descarte
  //   ?lag=2                  qué sitio de mi mano marca Imo en la primera jugada (de 0 a 7)
  //   ?imo=mando,control      los objetos que trae Imo en la primera ronda («?imo=» = ninguno); ?pone=40-45  entre cuánto y cuánto suman sus combinaciones
  //   ?plan=negativo,refuerzo lo que juega Imo después de mi primera jugada, de la segunda…; ?neg=c.b.f.3  lo que muestran sus dados
  //                           negativos (c = candado, b = flecha, f = equis, un número = lo que resta)
  //   ?ronda=5                la ronda (y el nivel de Imo) en que empieza la partida; ?monedas=12  con cuántas monedas
  //   ?compras=cara-escudo:0,dado-picante,normal-picas6,objeto-calculabot   lo que ya traigo comprado (artículo y, tras «:», a qué dado mío se le aplica)
  //   ?tienda=1               abre la tienda nada más empezar; ?oferta=cara-estrella,objeto-mochi,…  lo que ofrece la primera tienda
  const consulta = new URLSearchParams(location.search);
  // Si la dirección pide algo de esto (o «?jugar=1»), se entra directo a jugar, sin pasar por la portada: lo usan las pruebas.
  const DIRECTO = ['jugar', 'ronda', 'tienda', 'mano', 'dados', 'caras', 'compras', 'imo', 'pone', 'plan', 'neg', 'lag', 'pose', 'plantilla', 'limpio', 're', 'giro', 'llegan', 'monedas', 'oferta'].some(k => consulta.has(k));
  $('juego').classList.toggle('limpio', consulta.has('limpio'));
  const LETRA = { c: 'calavera', e: 'estrella', t: 'trebol', s: 'escudo', n: 'nada', m: 'espejo', r: 'rayo', w: 'comodin', a: 'A', j: 'J', q: 'Q', k: 'K' };
  const leer = s => (s || '').split('.').filter(Boolean).map(p => LETRA[p] || +p);
  const guion = {
    caras: leer(consulta.get('caras')), re: leer(consulta.get('re')), giro: leer(consulta.get('giro')), llegan: leer(consulta.get('llegan')), lag: consulta.get('lag'),
    imo: consulta.has('imo') ? consulta.get('imo').split(',').filter(o => OBJETOS_RIVAL[o]) : null,
    pone: consulta.has('pone') ? consulta.get('pone').split('-').map(Number).filter(n => n > 0) : null,
    plan: (consulta.get('plan') || '').split(',').filter(p => p === 'refuerzo' || p === 'negativo'),
    neg: (consulta.get('neg') || '').split('.').filter(Boolean).map(x => ({ c: 'candado', b: 'bajar', f: 'fuera' }[x] || '−' + x)), usado: {},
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
    if (b && !b.disabled && !b.matches('.carta, .dadito, #lanzar, #girar, #descartar, #combinar, #jugar, #continuar, #otrasOfertas, #otraHoja, #cerrarReglas, #seguir')) son('toque');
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
  for (const [id, icono] of [['girar', 'giro'], ['descartar', 'cambio'], ['combinar', 'subir']]) $(id).firstElementChild.insertAdjacentHTML('afterbegin', svgIcono(icono));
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
  const sello = (marca, fondo = '#FAF6F0', tinta = '#18244f') => `<span class="ficha" style="background:${fondo};color:${tinta}">${marca}</span>`;
  const fila = (marca, texto, extra = '', clase = '') => `<li class="dado${clase ? ' ' + clase : ''}">${marca}<span>${texto}</span>${extra ? `<em>${extra}</em>` : ''}</li>`;
  const EJEMPLO = {
    par: [[3, 'picas'], [3, 'corazones']], doblePar: [[2, 'picas'], [2, 'corazones'], [4, 'diamantes'], [4, 'treboles']], color: [[1, 'corazones'], [3, 'corazones'], [4, 'corazones']],
    escalera: [[2, 'picas'], [3, 'corazones'], [4, 'diamantes']], trio: [[4, 'picas'], [4, 'corazones'], [4, 'diamantes']], full: [[6, 'picas'], [6, 'corazones'], [6, 'diamantes'], [2, 'picas'], [2, 'treboles']],
    escaleraColor: [[5, 'picas'], [6, 'picas'], [7, 'picas']], poker: [[3, 'picas'], [3, 'corazones'], [3, 'diamantes'], [3, 'treboles']],
  };
  const NEGRO = ['#2A1038', '#FF7AC0'];        // los colores del dado negativo
  const precio = n => `${svgIcono('moneda')}${n}`;
  $('listaPartida').innerHTML = fila(sello(RONDAS), `${RONDAS} rondas, cada vez más difíciles`) + fila(sello(svgIcono('moneda'), '#FFC928'), 'Al ganar: monedas y tienda');
  $('listaReto').innerHTML = fila(sello('1.º', '#F5BE14'), `${IMO.nombre} pone sus combinaciones`) + fila(sello(svgIcono('jugada'), '#fff', '#EA5BA6'), `${TURNOS} jugadas de hasta ${MAX_TIRO} dados`)
    + fila(sello(svgIcono('mira'), '#EA5BA6', '#fff'), 'Elige a cuál atacas: con igual o más, la rompes') + fila(sello('×2', '#FFC928'), '<b>Combo.</b> Lo que sobra sigue con la de al lado, y salen dados de regalo')
    + fila(sello('+', '#F5BE14'), `Después, ${IMO.nombre} refuerza la marcada…`) + fila(sello('−', ...NEGRO), '…o lanza un dado negativo');
  $('listaValores').innerHTML = `<li class="valen"><span><b>De 4:</b> 1–4</span><span><b>De 6:</b> 1–6</span><span><b>De 8:</b> 1–8</span></li>`
    + `<li class="valen"><span><b>De 20:</b> ${naipe(2)}–${naipe(10)}</span><span>${naipe('J')}${naipe('Q')}${naipe('K')} <b>= 10</b></span><span>${naipe('A')} <b>= 11</b></span></li>`
    + fila(sello(svgIcono('subir'), '#FFC928'), '<b>Combinar.</b> 2 del mismo tamaño → 1 más grande, para siempre');
  $('listaJugadas').innerHTML = [...JUGADAS].reverse().map(j => `<li class="jugada"><span class="ejemplo">${EJEMPLO[j.id].map(([c, palo]) => naipe(c, palo)).join('')}</span><b>${j.nombre}</b><em>${j.id === 'full' ? '×3 y ×2' : '×' + j.por}</em></li>`).join('');
  $('listaCambios').innerHTML = fila(sello(svgIcono('giro')), '<b>Girar.</b> Lanza otra vez', '×' + GIROS) + fila(sello(svgIcono('cambio')), '<b>Descartar.</b> Trae otros dados', '×' + DESCARTES)
    + fila(sello(svgIcono('saco')), `Cada jugada tu mano se llena: ${MANO} dados`);
  // La segunda página: lo que se vende en la tienda, con su precio. La tercera: mis objetos. La cuarta: la rival (sus
  // objetos, sus dados negativos y lo que pasa en su mesa).
  const marcaDeArticulo = id => {
    const a = TIENDA[id], d = a.clase === 'dado' ? DADOS[a.dado] : null;
    return a.clase === 'objeto' ? `<span class="ficha pixel">${pix(OBJETOS[a.objeto])}</span>` : a.clase === 'normal' ? sello(`${DADOS[a.dado].lados}${svgIcono(PALOS[a.palo].icono, 'icono palito')}`, '#FAF6F0', PALOS[a.palo].tinta)
      : d ? sello(marcaHtml(d.icono || d.muestra), d.color.cuerpo, d.color.tinta) : sello(svgIcono(a.icono), '#FAF6F0', a.tinta || '#18244f');
  };
  const nombreDeArticulo = id => (TIENDA[id].clase === 'dado' ? nombreCorto(DADOS[TIENDA[id].dado]) : TIENDA[id].nombre);
  const breveDeArticulo = id => (TIENDA[id].clase === 'objeto' ? breveDe(OBJETOS[TIENDA[id].objeto]) : TIENDA[id].breve.replace(/la rival/g, IMO.nombre));
  const enLista = id => fila(marcaDeArticulo(id), `<b>${nombreDeArticulo(id)}.</b> ${breveDeArticulo(id)}`, precio(TIENDA[id].precio));
  $('tiendaCaras').innerHTML = Object.keys(TIENDA).filter(id => TIENDA[id].clase === 'cara').map(enLista).join('') + fila(sello('1', '#FAF6F0', '#8a93b8'), 'Reemplaza el número más bajo del dado');
  $('tiendaDados').innerHTML = Object.keys(TIENDA).filter(id => (TIENDA[id].clase === 'normal' && TIENDA[id].palo === 'picas') || TIENDA[id].clase === 'dado').map(enLista).join('');
  $('tiendaMejoras').innerHTML = Object.keys(TIENDA).filter(id => ['tijera', 'mejora'].includes(TIENDA[id].clase)).map(enLista).join('');
  const filaObjeto = (o, extra = '') => `<li class="dado de-objeto">${pix(o)}<span><b>${o.nombre}.</b> ${breveDe(o)}</span>${extra ? `<em>${extra}</em>` : ''}</li>`;
  const todos = Object.values(OBJETOS), tercio = Math.ceil(todos.length / 3);
  ['objetosA', 'objetosB', 'objetosC'].forEach((id, k) => { $(id).innerHTML = todos.slice(k * tercio, (k + 1) * tercio).map(o => filaObjeto(o, precio(o.precio))).join(''); });
  $('objetosRival').innerHTML = Object.values(OBJETOS_RIVAL).map(o => filaObjeto(o)).join('');
  $('listaNegativos').innerHTML = fila(sello('−N', ...NEGRO), 'Le resta puntos a tu siguiente jugada') + fila(sello(svgIcono('candado'), ...NEGRO), 'Un dado tuyo no se puede lanzar')
    + fila(sello(svgIcono('bajar'), ...NEGRO), 'Tu dado más alto baja a su número más bajo') + fila(sello(svgIcono('fuera'), ...NEGRO), 'Un dado tuyo vuelve al saco')
    + fila(sello(svgIcono('escudo'), '#FAF6F0', '#1E8AD0'), '<b>Un escudo en tu mano lo para</b> (y se gasta)');
  $('tituloRival').textContent = IMO.nombre;
  $('listaImo').innerHTML = fila(sello(svgIcono('estrella'), '#FAF6F0', '#F38C32'), 'Una estrella dobla su combinación') + fila(sello(svgIcono('escudo'), '#FAF6F0', '#1E8AD0'), 'Un escudo suyo para tu primer poder contra esa combinación')
    + fila(sello(svgIcono('mira'), '#EA5BA6', '#fff'), 'Si rompes la que tiene marcada, se queda sin jugar') + fila(sello(svgIcono('escudo'), '#1E8AD0', '#fff'), 'Si lanzas un escudo, tampoco juega')
    + fila(sello(svgIcono('subir'), '#FFC928'), 'Cada ronda: más combinaciones y dados más grandes');
  // --- el menú de pausa: sonido, pantalla completa, reglas y salir. Al pie quedan los botones de la prueba técnica
  //     (calidad, rival de medidas y aspecto de la mesa), pequeños, para que no estorben ---
  $('pausa').innerHTML = svgIcono('pausa');
  $('pausa').addEventListener('click', () => { pintarAjustes(); $('menuPausa').hidden = false; son('abrir'); });
  $('seguir').addEventListener('click', () => { $('menuPausa').hidden = true; son('cerrar'); });
  $('salir').addEventListener('click', () => { $('menuPausa').hidden = true; salirAlMenu(); });
  // La hoja de reglas tiene cuatro páginas: cómo se juega, lo que vende la tienda, mis objetos y la rival (sus objetos y sus dados negativos).
  const HOJAS = ['reglas1', 'reglas2', 'reglas3', 'reglas4'], SIGUE = ['La tienda ›', 'Tus objetos ›', `${IMO.nombre} ›`, '‹ Cómo se juega'];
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
  const PARTIDA = 'dados-partida', RECORD = 'dados-record-reto2';      // el récord es de estas reglas: el de las reglas anteriores (otra clave) ya no cuenta
  // Una partida guardada solo sirve si está entera y es de esta versión del juego.
  function partidaGuardada() {
    const g = guardado.leer(PARTIDA), c = g && g.corrida;
    const bien = g && g.v === 4 && c && c.ronda >= 1 && c.ronda <= RONDAS && Array.isArray(c.dados) && c.dados.length >= 1 && Array.isArray(c.objetos) && c.objetos.every(o => OBJETOS[o]) && c.mano === MANO
      && c.dados.every(d => d && DADOS[d.base] && Array.isArray(d.caras) && d.caras.length === DADOS[d.base].caras.length) && ['ronda', 'tienda'].includes(g.donde);
    return bien ? g : null;
  }
  $('cerrarReglas').addEventListener('click', () => { $('reglas').hidden = true; son('cerrar'); });

  // --- cosas de la pantalla que siguen a un punto de la mesa ---
  // La línea de juego: mis dados caen a la izquierda del centro; los dados de regalo de un combo (y los dados negativos
  // de la rival), a la derecha; y MI FUERZA (lo que vale mi jugada), en medio. Detrás quedan las combinaciones de la
  // rival. En pantallas menos anchas los dados se juntan un poco para que quepan 5 por lado.
  const FILA = -0.42;
  const PRIMERO = 0.32, paso = () => Math.max(0.224, Math.min(0.235, (mundo.mitadVisible(0.22, FILA) - 0.13 - PRIMERO) / 4));
  // A qué tamaño quedan mis dados lanzados: los de 6, 8 y 20 caras, un poco más pequeños que en su medida natural, para
  // que no tapen las combinaciones de la rival (que en las rondas altas ocupan dos filas, la de delante muy cerca).
  const EN_LINEA = { d4: 1, cubo: 0.82, diamante: 0.78, d20: 0.74 }, enLinea = d => EN_LINEA[d.regla.forma] || 0.82;
  const ANCLA = { x: 0, y: 0.02, z: FILA };    // mi fuerza: en medio de la línea de juego
  const marcas = { totalYo: null, detalleYo: ANCLA, restaYo: null, choque: null, dedoMano: null };
  const etiquetas = [];                        // lo que vale cada dado lanzado, las fichas de los dados de mi mano y el número de cada combinación de la rival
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
  // st: cómo va la ronda. «jugadas»: las que me quedan (de «tope»); «hechas»: las que ya hice; «objetivo»: la
  // combinación de la rival que elegí atacar (−1: ninguna); «resta»: lo que un dado negativo le quita a mi próxima
  // jugada; «combinadas»: las veces que combiné en esta jugada; «usados»: mis objetos de una vez por ronda que ya gasté.
  const st = { fase: 'espera', turno: 0, partidas: 0, jugadas: 0, tope: 0, hechas: 0, objetivo: -1, resta: 0, combinadas: 0, usados: {}, sigue: false };
  const J = { yo: null };
  // La mesa de la rival: su tablero (el de las reglas: «t»), sus objetos, sus dados dibujados, el sitio de cada
  // combinación en la fila («grupos»), el tamaño de sus dados, las caras de su dado negativo en esta ronda y los
  // dados negativos que ya lanzó y esperan a mi próxima mano.
  const M = { t: null, objetos: [], vistos: 0, gastados: {}, dados: [], placas: [], grupos: [], e: 0.6, negativo: [], esperan: [] };
  const sel = new Set();                       // los dados de mi mano que elegí, en el orden en que los toqué
  const selRival = new Set();                  // los dos dados de la rival que elegí para la Señorita mochi
  const historia = [];                         // todo lo que pasó en la ronda (lo revisan las pruebas automáticas)
  let enMesa = [], creados = [], conGuia = true, resolverAccion = null, tAyuda = 0;
  const enMano = () => J.yo.mano.filter(Boolean);
  const tengo = id => corrida.objetos.includes(id);
  const guiando = () => conGuia && corrida.ronda === 1 && st.hechas < 2;      // la guía, solo en las dos primeras jugadas de la primera partida
  const accion = () => new Promise(r => { resolverAccion = r; });       // espera a que toque un botón
  const responder = que => { if (resolverAccion) { const r = resolverAccion; resolverAccion = null; r(que); } };
  // Lo que se dice de un dado de mi mano al tocarlo: casi nada. Un número se explica solo; de una cara de habilidad o de
  // un dado especial, cuatro o cinco palabras (Edgar pidió poco texto).
  const conNombre = s => s.replace(/la rival/g, IMO.nombre);
  const textoDe = d => conNombre(d.candado ? 'Con candado: no se puede lanzar en esta jugada' : HABILIDADES_DE_CARA[d.cara] ? `${HABILIDADES_DE_CARA[d.cara].nombre}: ${HABILIDADES_DE_CARA[d.cara].corto.toLowerCase()}`
    : d.regla.carta ? '' : d.regla.breve ? `${nombreCorto(d.regla)}: ${d.regla.breve.toLowerCase()}` : '');
  // Lo que las reglas necesitan saber de mi jugada: mis objetos, lo que copiaría un espejo (el dado más alto de la
  // combinación que ataco), si es la primera de la ronda y lo que me resta el dado negativo.
  const contexto = (objetivo = st.objetivo) => ({ objetos: corrida.objetos, copia: M.t && objetivo >= 0 ? masAltoDeGrupo(M.t, objetivo) : 0, primera: st.hechas === 0, resta: st.resta });
  const datosDe = grupo => grupo.map(d => ({ tipo: d.tipo, cara: d.cara, menos: d.menos || 0 }));
  // Dónde descansa cada dado de mi mano. Hasta 5 dados van a su medida; con más (la mano es de 8, y de 9 con los dados
  // que trae la Señorita mochi) se juntan y se encogen para caber en la misma bandeja.
  const ANCHO_MANO = 1.3;
  const formaMano = n => ({ paso: n <= 1 ? 0 : Math.min(MESA.pasoMano, ANCHO_MANO / (n - 1)), e: n <= MESA.mano ? 1 : [0.88, 0.78, 0.68, 0.62][Math.min(3, n - MESA.mano - 1)] });
  const hueco = i => { const n = J.yo ? J.yo.mano.length : MANO, f = formaMano(n); return { x: (i - (n - 1) / 2) * f.paso, z: MESA.filaMano, e: f.e }; };

  // --- lo que se ve: mis jugadas, mi saco, giros, descartes, combinaciones, monedas, los objetos, los botones y las flechas de la guía ---
  function pintarEstado() {
    const el = $('misJugadas'), antes = [...el.children].filter(c => !c.classList.contains('gastada')).length;
    el.innerHTML = Array.from({ length: st.tope }, (_, i) => `<i${i < st.jugadas ? '' : ' class="gastada"'}>${svgIcono('jugada')}</i>`).join('');
    if (antes > st.jugadas && el.children[st.jugadas] && st.hechas > 0) el.children[st.jugadas].classList.add('rompe');      // la jugada que se acaba de gastar
    el.setAttribute('aria-label', `Te quedan ${plural(st.jugadas, 'jugada', 'jugadas')}`);
    pintarSaco();
    $('misDescartes').textContent = J.yo.descartes; $('misGiros').textContent = J.yo.giros; $('misCombina').textContent = Math.max(0, COMBINA - st.combinadas);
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
  // Un dado que no vuelve a mi saco (uno prestado de la rival, uno que se fundió con otro): se encoge y desaparece.
  function esfumar(d, retraso = 0) { const p = d.malla.position; mover(d.malla, { x: p.x, y: p.y + 0.12, z: p.z }, 0.3, 0.01, () => { d.malla.visible = false; }, retraso); }

  // MIS OBJETOS van sobre el botón de lanzar; los de la rival, junto a su nombre, y a su lado LO QUE VA A JUGAR después
  // de mi jugada (un dado con «+»: refuerza la combinación marcada; un dado oscuro con «−»: lanza un dado negativo).
  // Cada objeto es su dibujo en pixel: se toca para saber lo que hace (y la Señorita mochi, para usarla).
  function pintarObjetos() {
    $('misObjetos').innerHTML = corrida.objetos.map(id => {
      const o = OBJETOS[id], clases = ['objeto', o.activo && !st.usados[id] && st.fase === 'elige' ? 'listo' : '', st.usados[id] ? 'gastado' : '', id === 'mochi' && st.fase === 'mochi' ? 'usando' : ''].filter(Boolean).join(' ');
      return `<button class="${clases}" type="button" data-id="${id}" aria-label="${o.nombre}: ${breveDe(o)}">${pix(o)}</button>`;
    }).join('');
    $('misObjetos').hidden = !corrida.objetos.length;
    const plan = M.t && M.t.plan && ['elige', 'mochi', 'gira', 'descarta', 'lanzando', 'cuenta'].includes(st.fase) ? M.t.plan : null;
    $('susObjetos').innerHTML = M.objetos.slice(0, M.vistos).map(id => { const o = OBJETOS_RIVAL[id]; return `<button class="objeto${M.gastados[id] ? ' gastado' : ''}" type="button" data-id="${id}" aria-label="${o.nombre}: ${breveDe(o)}">${pix(o)}</button>`; }).join('')
      + (plan ? `<button class="plan ${plan.que}" type="button" data-plan="${plan.que}" aria-label="${textoDelPlan(plan)}">${svgIcono('jugada')}<b>${plan.que === 'refuerzo' ? '+' : '−'}</b></button>` : '');
    $('susObjetos').hidden = !M.vistos && !plan;
  }
  const textoDelPlan = plan => (plan.que === 'refuerzo' ? `Después de tu jugada, ${IMO.nombre} refuerza la combinación marcada con «+»` : `Después de tu jugada, ${IMO.nombre} lanza un dado negativo. Un escudo en tu mano lo para`);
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
    const p = e.target.closest('.plan');
    if (p && M.t && M.t.plan) { ayuda(textoDelPlan(M.t.plan)); return; }
    const b = e.target.closest('.objeto');
    if (b) { const o = OBJETOS_RIVAL[b.dataset.id]; ayuda(`${o.nombre}: ${breveDe(o)}`); }
  });

  function senalar(donde) {                    // las flechas de la guía: a mi mano, a una combinación de la rival o al botón de lanzar
    $('dedo').hidden = !(donde === 'boton' && guiando());
    const d = donde === 'mano' && guiando() ? enMano()[0] : null, g = donde === 'rival' && guiando() ? gruposEnPie(M.t)[0] : undefined;
    $('dedoMano').hidden = !d && g === undefined;
    if (d) { marcas.dedoMano = { x: hueco(d.ranura).x, y: 0.42, z: MESA.filaMano }; colocar(); }
    else if (g !== undefined) { const s = M.grupos[g]; marcas.dedoMano = { x: s.x + s.w / 2, y: 0.3, z: s.z }; colocar(); }
  }
  // Lo que haría mi jugada de ahora contra la combinación elegida, sin lanzar nada: lo que vale y cuáles combinaciones
  // caen SEGURO (con lo que sobra, sin contar los dados de regalo). «quiza»: la siguiente, a la que le caerán además
  // los dados de regalo del combo. «duda»: un trébol va a relanzar dados, así que la cuenta puede cambiar.
  function prever() {
    const g = [...sel];
    if (st.fase !== 'elige' || !M.t || !g.length || g.length > MAX_TIRO || g.some(d => d.candado)) return null;
    const cuenta = cuentaDeJugada(datosDe(g), contexto()), duda = aRelanzar(g.map(d => d.cara), tengo('pan')).length > 0;
    if (st.objetivo < 0) return { cuenta, caen: [], quiza: -1, duda };
    const res = asaltar(structuredClone(M.t), st.objetivo, cuenta, null), ultimo = res.golpes[res.golpes.length - 1];
    return { cuenta, caen: res.rotas, quiza: res.rotas.length >= 2 && ultimo && !ultimo.rompe ? ultimo.grupo : -1, duda };
  }
  function pintarBoton() {
    const n = sel.size, eligiendo = st.fase === 'elige', g = [...sel], candado = g.some(d => d.candado);
    let texto = '¡Dados al aire!', activo = false, bajo = '';
    if (st.fase === 'mochi') { activo = sel.size === 1 && selRival.size === 2; texto = activo ? 'Cambiar' : `1 tuyo y 2 de ${IMO.nombre}`; }
    else if (eligiendo) {
      activo = n > 0 && n <= MAX_TIRO && !candado && st.objetivo >= 0;
      texto = !n ? 'Elige tus dados' : n > MAX_TIRO ? `Lanza hasta ${MAX_TIRO}` : candado ? 'Ese dado tiene candado' : st.objetivo < 0 ? '¿A cuál atacas?' : `Lanzar ${plural(n, 'dado', 'dados')}`;
    }
    const p = eligiendo && n > 0 && n <= MAX_TIRO && !candado ? prever() : null;
    if (p) {
      // debajo, la jugada que arman los dados elegidos y su fuerza: así se ve al tocar si hay par, trío o escalera.
      // Lo que relance un trébol todavía no se sabe: se avisa con «?»
      const c = p.cuenta, por = c.jugada ? Math.max(...Object.values(c.jugada.veces)) : 0;
      bajo = `${c.jugada ? `${c.jugada.nombre} ×${por} · ` : ''}fuerza ${c.total}${p.duda ? '?' : ''}`;
    }
    else if (st.fase === 'gira') texto = 'Girando…';
    else if (st.fase === 'descarta') texto = 'Descartando…';
    else if (st.fase === 'combina') texto = 'Combinando…';
    else if (st.fase === 'roba') texto = 'Llegan dados…';
    else if (st.fase === 'imo') texto = `Juega ${IMO.nombre}…`;
    else if (st.fase === 'fin') texto = st.sigue ? '¡Ronda ganada!' : 'Fin de la partida';
    $('lanzar').textContent = texto; $('lanzar').disabled = !activo;
    if (bajo) { const s = document.createElement('small'); s.textContent = bajo; $('lanzar').append(s); }
    // los tres cambios: girar (se lanzan otra vez en la mano), descartar (salen y llegan otros del saco) y combinar
    // (dos dados normales del mismo tamaño se funden en uno más grande, para siempre)
    const gira = eligiendo && n > 0 && J.yo.giros > 0, cambia = eligiendo && n > 0 && J.yo.descartes > 0 && J.yo.saco.length > 0, funde = eligiendo && sePuedenFundir();
    $('girar').disabled = !gira; $('girar').classList.toggle('listo', gira);
    $('descartar').disabled = !cambia; $('descartar').classList.toggle('listo', cambia);
    $('combinar').disabled = !funde; $('combinar').classList.toggle('listo', funde);
    pintarGrupos(p);
  }
  // ¿Se pueden combinar los dos dados elegidos? (dos dados normales míos, del mismo tamaño, y me queda una combinación en esta jugada)
  const deCorrida = d => (d && d.k !== undefined ? corrida.dados.find(x => x.k === d.k) : null);
  function sePuedenFundir() {
    const g = [...sel];
    return g.length === 2 && st.combinadas < COMBINA && seCombinan(deCorrida(g[0]), deCorrida(g[1]));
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
  const puntoFuerza = () => mundo.aPantalla(ANCLA.x, ANCLA.y, ANCLA.z);
  const sobreMisDados = () => {
    const x = enMesa.length ? enMesa.reduce((s, d) => s + d.sitio.x, 0) / enMesa.length : -0.7;
    return mundo.aPantalla(x, 0.36, FILA);
  };
  const sobreLaRival = () => mundo.aPantalla(0, 0.3, -0.76);
  function nuevo(clase, html, p) {
    const el = document.createElement('div');
    el.className = clase; el.innerHTML = html; el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
    $('ui').appendChild(el);
    return el;
  }
  // Un letrerito que vuela de un punto a otro: el «+5» de un dado hacia mi fuerza, el «−1» de Imo hacia un dado…
  function volar(html, clase, desde, hasta, ms = 380) {
    const el = nuevo('vuela ' + clase, html, desde), dx = hasta.x - desde.x, dy = hasta.y - desde.y;
    el.animate([{ transform: 'translate(-50%, -50%) scale(.5)', opacity: 0 }, { transform: 'translate(-50%, -50%) scale(1.2)', opacity: 1, offset: 0.3 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.75)`, opacity: 0.85 }], { duration: dura(ms), easing: 'cubic-bezier(.5, 0, .3, 1)' }).onfinish = () => el.remove();
  }
  // Un letrero grande que estalla sobre los dados: «TRÍO ×3», «×2», «COMBO», el dibujo de un objeto que actúa…
  function cartelon(html, clase, ms = 1150, donde = null) {
    const el = nuevo('cartelon ' + clase, html, donde || sobreMisDados());
    el.animate([{ transform: 'translate(-50%, -50%) scale(.2) rotate(-8deg)', opacity: 0 }, { transform: 'translate(-50%, -50%) scale(1.3) rotate(3deg)', opacity: 1, offset: 0.22 },
      { transform: 'translate(-50%, -50%) scale(1) rotate(-2deg)', opacity: 1, offset: 0.4 }, { transform: 'translate(-50%, -50%) scale(1) rotate(-2deg)', opacity: 1, offset: 0.8 },
      { transform: 'translate(-50%, -110%) scale(.9) rotate(-2deg)', opacity: 0 }], { duration: dura(ms), easing: 'ease-out' }).onfinish = () => el.remove();
  }
  // Rayos que estallan detrás de algo (la fuerza que se duplica, una combinación que se rompe).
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
  // MI FUERZA: lo que vale mi jugada, en medio de la línea de juego. Sube con cada dado que suma, y baja con cada
  // combinación que rompe (lo que queda es lo que sobra para la de al lado). Cada vez que cambia, da un golpe.
  function ponerFuerza(n, golpe = 1.25) {
    const el = $('totalYo'), recien = el.hidden, k = 1 + Math.min(0.12, n / 1500);
    marcas.totalYo = ANCLA;
    el.textContent = n; el.hidden = false; el.style.setProperty('--k', k);
    colocar();
    if (!calma) el.animate([{ transform: `translate(-50%, -50%) scale(${recien ? 0.3 : k * golpe})` }, { transform: `translate(-50%, -50%) scale(${k})` }], { duration: dura(recien ? 300 : 280), easing: 'cubic-bezier(.3, 1.7, .5, 1)' });
  }
  const fuerzaVista = () => ($('totalYo').hidden ? null : +$('totalYo').textContent);
  function quitarFuerza() { $('totalYo').hidden = true; $('totalYo').classList.remove('doble', 'sobra'); marcas.totalYo = null; pintarDetalle(''); }
  function contarHasta(de, a, ms) {            // el número corre de «de» a «a»
    const el = $('totalYo'), t0 = performance.now(), v = vez;
    return new Promise(fin => {
      (function paso() {
        if (v !== vez) return;
        const s = Math.min(1, (performance.now() - t0) * VEL / ms);
        el.textContent = Math.round(de + (a - de) * s);
        if (s < 1) requestAnimationFrame(paso); else { ponerFuerza(a, 1.2); fin(); }
      })();
    });
  }
  // Debajo de mi fuerza, la cuenta de la jugada en pequeño: «14 +16 ×2» (suma, combo y multiplicadores).
  function pintarDetalle(formula) { $('detalleYo').innerHTML = formula ? `<span class="chip">${formula}</span>` : ''; }
  // Lo que un dado negativo le quita a mi próxima jugada: una ficha morada junto a donde irá mi fuerza.
  function pintarResta() {
    const el = $('restaYo'), ver = st.resta > 0 && !!J.yo && st.fase !== 'fin';
    el.hidden = !ver; marcas.restaYo = ver ? { x: ANCLA.x + 0.26, y: ANCLA.y, z: ANCLA.z } : null;
    if (ver) { el.textContent = '−' + st.resta; colocar(); }
  }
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
    d.etiqueta = { el, p: { x: d.malla.position.x, y: d.malla.position.y + (d.def.radio * 0.8 + 0.03) * d.e, z: d.malla.position.z } };
    etiquetas.push(d.etiqueta); colocar();
  }
  // LA FICHA de un dado de mi mano, encima de él: lo que muestra (con el color y el símbolo de su palo) y lo que le
  // pasa: «−1» = la habilidad de la rival lo marcó; «×3» = es el que triplica el Calculabot; un candado = no se puede
  // lanzar en esta jugada; amarilla = me lo traje de la mesa de la rival con la Señorita mochi.
  function ficha(d) {
    if (d.ranura < 0) return;
    if (!d.ficha) { const el = document.createElement('div'); $('ui').appendChild(el); d.ficha = { el, p: { x: 0, y: 0, z: 0 } }; etiquetas.push(d.ficha); }
    const h = hueco(d.ranura), palo = paloDe(d.tipo, d.cara), hab = HABILIDADES_DE_CARA[d.cara];
    d.ficha.el.className = 'valor de-mano' + (d.candado ? ' con-candado' : '') + (d.prestado ? ' prestado' : '') + (d.elegido ? ' elegida' : '');
    d.ficha.el.style.color = palo ? PALOS[palo].tinta : hab ? hab.tinta : '';
    d.ficha.el.innerHTML = `${marcaHtml(d.cara)}${palo ? svgIcono(PALOS[palo].icono) : ''}${d.menos ? '<i class="lag">−1</i>' : ''}${d.triple ? `<i class="x3">×${CALCULABOT}</i>` : ''}${d.candado ? `<i class="cerrado">${svgIcono('candado')}</i>` : ''}`;
    d.ficha.p = { x: h.x, y: (d.y0 + d.def.radio * 0.92 + (d.elegido ? 0.085 : 0)) * h.e + 0.045, z: h.z };
  }
  function sinFicha(d) { if (d.ficha) { quitarEtiqueta(d.ficha); d.ficha = null; } d.triple = false; }
  function pintarFichas() { for (const d of enMano()) ficha(d); colocar(); }
  // Se recoge mi jugada: cada dado vuelve volando a mi saco (los prestados, que eran de la rival, desaparecen).
  function limpiarMesa() {
    let van = 0;
    for (const d of enMesa) {
      quitarEtiqueta(d.etiqueta); d.etiqueta = null;
      if (d.prestado) esfumar(d, van++ * 45); else { if (!J.yo.usados.includes(d) && !J.yo.saco.includes(d)) J.yo.usados.push(d); irAlSaco(d, van++ * 45); }
    }
    enMesa = [];
    $('choque').hidden = true; marcas.choque = null;
    quitarFuerza();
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
    mover(d.malla, { x: h.x, y, z: h.z }, tarda + 0.1, h.e, () => { if (J.yo && J.yo.mano[d.ranura] === d) { ficha(d); colocar(); } }, 0, 0.26);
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
    nuevos.forEach(([d, i], k) => { d.cara = caras[k]; d.menos = 0; d.candado = false; posar(d); alHueco(d, i, 0.3 + k * 0.05); });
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
      ficha(d);
    });
    colocar();
  }
  // El dado que triplica el Calculabot lleva su «×3»: es el primero que elegí que vale algo.
  function marcarTriple() {
    const antes = enMano().find(d => d.triple);
    let ahora = null;
    if (tengo('calculabot') && st.fase === 'elige' && sel.size && sel.size <= MAX_TIRO) { const g = [...sel], c = cuentaDeJugada(datosDe(g), contexto()); if (c.triple >= 0) ahora = g[c.triple]; }
    if (antes === ahora) return;
    if (antes) { antes.triple = false; ficha(antes); }
    if (ahora) { ahora.triple = true; ficha(ahora); }
  }
  function pintarSeleccion() {
    J.yo.mano.forEach((d, i) => {
      const si = !!d && sel.has(d);
      mundo.marcarRanura(i, si);
      if (!d || d.elegido === si) return;
      d.elegido = si;
      const h = hueco(i);
      mover(d.malla, { x: h.x, y: (d.y0 + (si ? 0.075 : 0)) * h.e, z: h.z }, 0.14, h.e * (si ? 1.12 : 1));
      ficha(d);
    });
    marcarTriple(); colocar();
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
    senalar(!sel.size ? 'mano' : st.objetivo < 0 ? 'rival' : 'boton');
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
  // ELEGIR A CUÁL ATACO: la combinación de la rival contra la que va mi jugada (Edgar: «se me permite seleccionar a cuál
  // de todas atacaré, y sí, es solo una»). Queda elegida hasta que la rompa o elija otra.
  function apuntar(g, callado = false) {
    if (!M.t || !M.t.grupos[g] || M.t.grupos[g].rota) return false;
    st.objetivo = g;
    if (!callado) son('elegir');
    actualizarPlacas(); pintarBoton(); marcarTriple();
    if (st.fase === 'elige') senalar(!sel.size ? 'mano' : 'boton');
    return true;
  }
  // Tocar un dado de la rival: elige su combinación para atacarla (y dice qué arma) o, con la Señorita mochi, elige ese dado.
  function tocarRival(x) {
    const grupo = M.t.grupos[x.g], c = cuentaDeGrupo(grupo, M.t);
    if (st.fase === 'mochi') {
      if (!sePuedeCambiar(M.t, [x.g, x.k])) { ayuda(x.d.protegido ? 'Su Omamori cuida ese dado' : 'Ese dado no se puede cambiar'); son('soltar'); return; }
      if (selRival.has(x)) selRival.delete(x); else { if (selRival.size >= 2) selRival.delete([...selRival][0]); selRival.add(x); }
      son(selRival.has(x) ? 'elegir' : 'soltar'); pintarElegidosRival(); pintarBoton();
      return;
    }
    apuntar(x.g);
    const cuales = c.jugada ? c.jugada.cuales.map(i => grupo.dados[i]) : [];      // saltan los dados de su combo
    for (const y of M.dados) if (y.g === x.g && !y.ido && cuales.includes(y.d)) latirDado(y, 1.25, 260);
    const escudo = grupo.dados.some(d => !d.fuera && d.cara === 'escudo');
    ayuda(`${c.jugada ? `${c.jugada.nombre} · ` : ''}vale ${c.total}${c.doble ? ' (estrella: ×2)' : ''}${escudo ? ' · su escudo para tu primer poder' : ''}${x.d.protegido ? ' · dado protegido' : ''}`);
  }
  // Tocar la mesa: un dado de mi mano, para elegirlo; una combinación de la rival, para atacarla.
  $('juego').addEventListener('pointerdown', e => {
    if (!J.yo || e.target.closest('button, .fin, .portada')) return;
    const p = pantalla.aLocal(e.clientX, e.clientY);
    let mio = null, min = pantalla.est.h * 0.075;
    for (const d of enMano()) {
      const h = hueco(d.ranura), s = mundo.aPantalla(h.x, d.y0 * h.e, h.z), dist = Math.hypot(s.x - p.x, (s.y - p.y) * 0.7);      // el dedo acierta también un poco por encima y por debajo del dado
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
    if (suyo) { tocarRival(suyo); return; }
    // tocar el número de una combinación (o su placa) también la elige
    if (st.fase !== 'elige') return;
    for (const i of gruposEnPie(M.t)) {
      const s = M.grupos[i], a = mundo.aPantalla(s.x0, 0.02, s.z), b = mundo.aPantalla(s.x0 + s.ancho, 0.02, s.z);
      if (p.x >= a.x - 4 && p.x <= b.x + 4 && Math.abs(p.y - a.y) < pantalla.est.h * 0.055) { const x = M.dados.find(y => y.g === i && !y.ido); if (x) tocarRival(x); else apuntar(i); return; }
    }
  });
  $('lanzar').addEventListener('click', () => {
    if (st.fase === 'mochi') { if (sel.size === 1 && selRival.size === 2) responder('mochi'); }
    else if (st.fase === 'elige' && sel.size && sel.size <= MAX_TIRO && st.objetivo >= 0 && ![...sel].some(d => d.candado)) responder('lanzar');
  });
  $('girar').addEventListener('click', () => { if (st.fase === 'elige' && sel.size && J.yo.giros > 0) responder('girar'); });
  $('descartar').addEventListener('click', () => { if (st.fase === 'elige' && sel.size && J.yo.descartes > 0 && J.yo.saco.length) responder('descartar'); });
  $('combinar').addEventListener('click', () => { if (st.fase === 'elige' && sePuedenFundir()) responder('combinar'); });

  // --- la habilidad de la rival (su Mando): en cada jugada marca un dado de mi mano, que vale 1 menos si lo lanzo ---
  function marcarDado() {
    for (const d of enMano()) if (d.menos) { d.menos = 0; ficha(d); }
    if (!habilidad) return;
    const mano = enMano(), numeros = mano.filter(d => esNumero(d.cara)), entre = numeros.length ? numeros : mano;
    if (!entre.length) return;
    const fijado = guion.lag !== null && st.partidas === 1 && unaVez('lag') ? J.yo.mano[+guion.lag] : null;
    const d = fijado || entre[alAzar(entre.length)];                 // ← lo elige el servidor
    d.menos = 1; ficha(d); colocar(); son('lag'); actua('mando', true);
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
    for (const d of grupo) { const h = hueco(d.ranura); sinFicha(d); mover(d.malla, { x: h.x, y: (d.y0 + 0.3) * h.e, z: h.z + 0.17 }, 0.2); }
    await espera(230);
    const ahora = performance.now();
    await Promise.all(grupo.map((d, i) => {
      const h = hueco(d.ranura), p = d.malla.position;
      d.cara = caras[i]; posar(d);
      return tirar(d, { desde: { x: p.x, z: p.z }, hasta: { x: h.x, z: h.z }, alto0: 0.3, arco: 0.06, cuando: ahora + i * 60 / VEL, e: h.e, giroInicial: d.malla.quaternion.clone() });
    }));
    for (const d of grupo) { const h = hueco(d.ranura); d.malla.quaternion.copy(d.q); d.malla.position.set(h.x, d.y0 * h.e, h.z); ficha(d); }      // queda derecho en su hueco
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
      sinFicha(d); d.menos = 0; d.candado = false; d.elegido = false; d.ranura = -1;
      if (d.prestado) esfumar(d, i * 50);                             // un dado de la rival no entra en mi saco
      else { J.yo.usados.push(d); irAlSaco(d, i * 50); }              // los míos se van volando al saco
    });
    await espera(460 + grupo.length * 50);
    const nuevos = llegar(unaVez('llegan') && st.partidas === 1 ? guion.llegan : null, grupo.length);
    historia.push({ turno: st.turno, que: 'descarta', ids: grupo.map(d => d.id), llegan: nuevos.map(d => d.id), caras: nuevos.map(d => d.cara), quedan: J.yo.descartes });
    pintarEstado();
    await espera(480 + nuevos.length * 50);                            // hasta que el último dado llega a su sitio
    pintarFichas();                                                    // (por si algún dado todavía no tenía su ficha)
    st.fase = fase; pintarSeleccion(); pintarBoton(); pintarObjetos(); senalar('mano');
  }
  // --- COMBINAR (Edgar: «los dados pueden subirse de nivel desde la mano, combinándose… se quedan así para siempre»):
  //     los dos dados elegidos, normales y del mismo tamaño, se funden en uno del tamaño siguiente (4 → 6 → 8 → 20). El
  //     nuevo queda en el sitio del primero, mostrando su número más alto; el otro sitio se queda vacío hasta la próxima
  //     jugada. Una vez por jugada ---
  async function combinarDados() {
    const [a, b] = [...sel], fase = st.fase, da = deCorrida(a), db = deCorrida(b);
    if (!sePuedenFundir()) return;
    const antes = { tipos: [a.tipo, b.tipo], bases: [da.base, db.base], caras: [a.cara, b.cara], ids: [a.id, b.id] };
    const dado = combinar(corrida, da.k, db.k);                        // ← lo resuelve el servidor: queda así para toda la partida
    st.combinadas++; st.fase = 'combina'; sel.clear(); pintarBoton(); pintarEstado(); pintarObjetos(); senalar(null); ayuda('');
    const ranura = a.ranura, h = hueco(ranura), centro = { x: h.x, y: 0.34, z: h.z - 0.02 };
    for (const d of [a, b]) {
      J.yo.mano[d.ranura] = null; mundo.marcarRanura(d.ranura, false); sinFicha(d); d.menos = 0; d.candado = false; d.elegido = false; d.ranura = -1;
      J.yo.todos.splice(J.yo.todos.indexOf(d), 1);
      mover(d.malla, centro, 0.3, h.e * 0.9, () => { d.malla.visible = false; }, 0, 0.12);
    }
    son('vuela');
    await espera(330);
    // el dado nuevo aparece donde se fundieron, mostrando su cara más alta
    const x = crearDado('yo', fabricar('yo', 'yo' + dado.k, dado.base, dado.caras));
    x.k = dado.k; creados.push(x); J.yo.todos.push(x);
    x.cara = caraAlta(dado.caras); posar(x);
    J.yo.mano[ranura] = x; x.ranura = ranura; x.elegido = false; x.e = h.e;
    x.malla.quaternion.copy(x.q); x.malla.position.set(centro.x, centro.y, centro.z); x.malla.scale.setScalar(0.05); x.malla.visible = true;
    mover(x.malla, { x: h.x, y: x.y0 * h.e, z: h.z }, 0.34, h.e, null, 0, 0.1);
    const p = mundo.aPantalla(h.x, 0.3, h.z);
    cartelon(`${svgIcono('subir')} <b>${DADOS[dado.base].lados}</b>`, 'oro chico', 1000, p); rayos(p, 'oro', 700); son('premioGrande');
    historia.push({ turno: st.turno, que: 'combina', ...antes, nuevo: { id: x.id, base: dado.base, caras: [...dado.caras], cara: x.cara }, dados: corrida.dados.length });
    guardarPartida('ronda');                                           // el dado nuevo ya es de la partida
    await espera(520);
    ficha(x); colocar(); pintarEstado();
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
    const mio = [...sel][0], suyos = [...selRival], antes = gruposEnPie(M.t).map(i => valeGrupo(M.t, i));
    const res = cambiar(M.t, { base: DADOS[mio.tipo].base || mio.tipo, caras: [...DADOS[mio.tipo].caras], cara: mio.cara }, suyos.map(x => [x.g, x.k]));      // ← lo resuelve el servidor
    sel.clear(); selRival.clear(); pintarSeleccion(); pintarElegidosRival();
    if (!res) { st.fase = 'elige'; ayuda('Ese cambio dejaría vacía una combinación'); pintarBoton(); pintarObjetos(); return; }
    st.usados.mochi = true; st.fase = 'gira'; ayuda(''); pintarBoton(); pintarObjetos(); actua('mochi');
    historia.push({ turno: st.turno, que: 'mochi', mio: { id: mio.id, tipo: mio.tipo, cara: mio.cara }, suyos: suyos.map(x => ({ g: x.g, k: x.k, cara: x.d.cara, vale: x.d.vale })), parado: !!res.parado, antes, despues: gruposEnPie(M.t).map(i => valeGrupo(M.t, i)) });
    cartelon(pix(OBJETOS.mochi, 'pix grande'), 'crema', 1000, mundo.aPantalla(0, 0.5, FILA)); son('robar');
    await espera(520);
    if (res.parado) { await paraguas(); st.fase = 'elige'; pintarBoton(); pintarObjetos(); senalar('mano'); return; }
    // mi dado cruza la mesa hasta el sitio del primero de los suyos
    const [a] = suyos, ranura = mio.ranura;
    J.yo.mano[ranura] = null; mundo.marcarRanura(ranura, false); sinFicha(mio); mio.menos = 0; mio.candado = false; mio.elegido = false; mio.ranura = -1;
    mio.d = M.t.grupos[a.g].dados[a.k]; mio.g = a.g; mio.k = a.k; mio.sitio = a.sitio; mio.e = M.e; mio.enSuMesa = true;
    M.dados.push(mio);
    mover(mio.malla, { x: a.sitio.x, y: mio.y0 * M.e, z: a.sitio.z }, 0.45, M.e, null, 0, 0.3);
    // y los dos suyos vienen a mi mano: uno al hueco que dejó mi dado y otro a un hueco nuevo
    for (const x of suyos) { x.ido = true; M.dados.splice(M.dados.indexOf(x), 1); x.elegido = false; if (x.amuleto) { quitarEtiqueta(x.amuleto); x.amuleto = null; } }
    const vacios = () => J.yo.mano.map((d, i) => (d ? -1 : i)).filter(i => i >= 0);
    if (vacios().length < 2) ajustarMano(J.yo.mano.length + 2 - vacios().length);
    const libres = vacios();
    suyos.forEach((x, n) => {
      const i = libres[n], h = hueco(i);
      x.lado = 'yo'; x.prestado = true; x.menos = 0; x.candado = false; x.ranura = i; x.e = h.e; J.yo.mano[i] = x;
      x.q = x.malla.quaternion.clone(); x.y0 = apoyo(x.def, x.q);       // llega tal como estaba en su mesa, con la misma cara arriba
      mover(x.malla, { x: h.x, y: x.y0 * h.e, z: h.z }, 0.5, h.e, null, n * 90, 0.34);
      son('llega', { en: (0.5 + n * 0.09) / VEL, junto: true });
    });
    reacciona('robada', 2400);
    await espera(640);
    for (const i of new Set(suyos.map(x => x.g))) colocarGrupo(i);
    pintarFichas(); actualizarPlacas(); pintarGrupos();
    st.fase = 'elige'; pintarBoton(); pintarObjetos(); senalar('mano');
  }
  // Espera a que yo pulse «Lanzar». Si giro, descarto, combino o uso la Señorita mochi, la mesa cambia y sigo decidiendo.
  async function decidir() {
    for (;;) {
      const que = await accion();
      if (que === 'girar') await girar(); else if (que === 'descartar') await descartar(); else if (que === 'combinar') await combinarDados(); else if (que === 'mochi') await usarMochi(); else return que;
    }
  }

  // ================================================================ la mesa de la rival
  // Sus combinaciones van en su lado de la mesa, en fila (o en dos filas, si son muchas): cada una lleva delante, a su
  // izquierda, lo que vale, y después sus dados, sobre una placa (dorada si arma un combo, rosa si es la que ataco).
  // El orden de la fila es el orden del combo: de izquierda a derecha, y de la última se pasa a la primera.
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
  // Dónde va cada combinación: un sitio para su número y uno por cada dado. Si después le llegan más dados (un
  // refuerzo), los suyos se aprietan en el mismo ancho. Si trae su segunda oportunidad, se le guarda sitio a una más.
  const LADO = 0.25, SEPARA = 0.11;            // lo que ocupa un dado a su tamaño natural y el espacio entre dos combinaciones
  function trazarMesa() {
    const tam = M.t.grupos.map(g => g.dados.length), suma = l => l.reduce((a, b) => a + b, 0);
    if (M.t.segunda) tam.push(4);
    const anchos = tam.map(n => (n + 1) * LADO + SEPARA), ancho = 2 * (mundo.mitadVisible(0.05, -0.8) - 0.14), todo = suma(anchos);
    let filas, e;
    if (ancho / todo >= 0.55 || tam.length < 2) { e = Math.min(0.74, ancho / todo); filas = [[0, tam.length]]; }
    else {                                                            // dos filas: se reparten para que midan parecido
      let a = 1, mejor = Infinity;
      for (let k = 1; k < tam.length; k++) { const m = Math.max(suma(anchos.slice(0, k)), suma(anchos.slice(k))); if (m < mejor) { mejor = m; a = k; } }
      e = Math.min(0.64, ancho / mejor); filas = [[0, a], [a, tam.length]];
    }
    const z0 = filas.length === 1 ? -0.79 : -0.86, dz = 0.2 * e + 0.03;      // en dos filas van más juntas y más al fondo: la de delante no llega a mi línea de juego
    M.e = e; M.grupos = [];
    filas.forEach(([de, a], fila) => {
      const z = z0 + fila * dz;
      let x = -suma(anchos.slice(de, a)) * e / 2;
      for (let i = de; i < a; i++) {
        // x0: donde empieza (ahí va su número) · x: donde empiezan sus dados · w: el ancho de sus dados · ancho: todo
        M.grupos[i] = { x0: x + SEPARA * e / 2, x: x + (SEPARA / 2 + LADO) * e, w: tam[i] * LADO * e, ancho: (tam[i] + 1) * LADO * e, z, fila, visto: false, etiqueta: null };
        x += anchos[i] * e;
      }
    });
  }
  // El sitio del dado número «k» (de «n») de una combinación.
  function sitioDe(i, k, n) { const s = M.grupos[i], sep = Math.min(LADO * M.e, s.w / Math.max(1, n)); return { x: s.x + (k + 0.5) * sep, z: s.z }; }
  // Los dados dibujados de una combinación que siguen en la mesa, en su orden.
  const dibujosDe = i => M.dados.filter(x => x.g === i && !x.ido).sort((a, b) => a.k - b.k);
  // Cada dado de una combinación, a su sitio (cuando uno se va o llega otro, los demás se corren). «quietos»: los que
  // todavía no han caído: solo se les apunta su sitio.
  function colocarGrupo(i, quietos = []) {
    const dados = dibujosDe(i);
    dados.forEach((x, k) => {
      x.sitio = sitioDe(i, k, dados.length);
      if (!quietos.includes(x)) mover(x.malla, { x: x.sitio.x, y: x.y0 * M.e, z: x.sitio.z }, 0.25, M.e);
      if (x.amuleto) x.amuleto.p = { x: x.sitio.x, y: (x.def.radio + 0.05) * M.e + 0.02, z: x.sitio.z };
    });
    ponerPlaca(i); colocar();
  }
  // La placa de una combinación: rosa si es la que ataco, dorada si arma un combo, casi invisible si no, y oscura si el
  // fuego la quemó.
  function ponerPlaca(i) {
    const s = M.grupos[i], g = M.t.grupos[i];
    if (!s || !g) return;
    let m = M.placas[i];
    if (g.rota) { quitarPlaca(i); return; }
    if (!m) {
      m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.renderOrder = 1;
      mundo.escena.add(m); M.placas[i] = m;
    }
    m.position.set(s.x + s.w / 2, 0.003, s.z + 0.012 * M.e); m.scale.set(s.w + 0.05 * M.e, LADO * 1.3 * M.e, 1);
    const combo = cuentaDeGrupo(g, M.t).bono > 0, mia = i === st.objetivo && ['elige', 'lanzando', 'cuenta'].includes(st.fase);
    m.material.color.set(mia ? '#EA5BA6' : g.quemado ? '#3b0f0f' : combo ? '#FFC928' : '#2FB2E8'); m.material.opacity = mia ? 0.9 : g.quemado ? 0.75 : combo ? 0.62 : 0.3;
  }
  function quitarPlaca(i) { const m = M.placas[i]; if (m) { mundo.escena.remove(m); m.geometry.dispose(); m.material.dispose(); M.placas[i] = null; } }
  function actualizarPlacas() { for (let i = 0; i < M.grupos.length; i++) ponerPlaca(i); }
  const puntoDeGrupo = i => { const s = M.grupos[i] || { x: 0, w: 0, z: -0.79 }; return mundo.aPantalla(s.x + s.w / 2, 0.22 * M.e + 0.06, s.z); };
  const puntoDeNumero = i => { const s = M.grupos[i]; return mundo.aPantalla(s.x0 + LADO * M.e / 2, 0.02, s.z); };
  const dibujoDe = (g, k) => M.dados.find(x => x.g === g && x.k === k && !x.ido);
  // EL NÚMERO de cada combinación (lo que vale), delante de ella. La que ataco lleva la mira; la que la rival va a
  // reforzar, un «+»; y con mis dados elegidos se ve qué va a pasar: en verde las que caen seguro (con su orden), y
  // con «?» la siguiente, a la que le caerán además los dados de regalo.
  // Mientras se anima un golpe no se toca: ahí cada número lo mueve la animación.
  function ponerNumero(i, texto, clases = '') {
    const s = M.grupos[i];
    if (!s) return null;
    if (!s.etiqueta) { const el = document.createElement('div'); $('ui').appendChild(el); s.etiqueta = { el, p: { x: s.x0 + LADO * M.e / 2, y: 0.02 + 0.2 * M.e, z: s.z } }; etiquetas.push(s.etiqueta); }      // arriba, a la altura de sus dados: así no se cruza con lo que valen mis dados lanzados
    s.etiqueta.el.className = 'valor de-grupo' + (clases ? ' ' + clases : ''); s.etiqueta.el.innerHTML = texto;
    return s.etiqueta.el;
  }
  function quitarNumero(i) { const s = M.grupos[i]; if (s && s.etiqueta) { quitarEtiqueta(s.etiqueta); s.etiqueta = null; } }
  function pintarGrupos(p = null) {
    if (!M.t || M.animando) return;
    const plan = M.t.plan, caen = p ? p.caen : [], quiza = p ? p.quiza : -1, eligiendo = st.fase === 'elige';
    M.t.grupos.forEach((g, i) => {
      const s = M.grupos[i];
      if (!s) return;
      if (g.rota || !s.visto) { quitarNumero(i); return; }
      const orden = caen.indexOf(i), marcada = !!plan && plan.que === 'refuerzo' && plan.grupo === i, mia = i === st.objetivo && eligiendo;
      ponerNumero(i, `${mia ? svgIcono('mira') : ''}<b>${valeGrupo(M.t, i)}</b>${orden > 0 ? `<i class="orden">${orden + 1}</i>` : i === quiza ? '<i class="orden">?</i>' : ''}${marcada ? '<i class="mas">+</i>' : ''}`,
        [mia ? 'objetivo' : '', orden >= 0 ? 'cae' : '', i === quiza ? 'quiza' : '', marcada ? 'marcada' : ''].filter(Boolean).join(' '));
    });
    colocar();
  }
  // El paraguas de la rival para un poder mío: se abre sobre su mesa, y queda gastado.
  async function paraguas() {
    M.gastados.paraguas = true; pintarObjetos(); actua('paraguas', true);
    cartelon(pix(OBJETOS_RIVAL.paraguas, 'pix grande'), 'imo', 1100, sobreLaRival()); son('bloqueo');
    rayos(sobreLaRival(), 'celeste', 700); reacciona('bloquea', 2200);
    await espera(820);
  }
  // Un escudo de una combinación de la rival para un poder mío: salta, lo para y se gasta.
  async function escudoSuyo(grupo, k) {
    const x = dibujoDe(grupo, k), p = x ? puntoDado(x) : puntoDeGrupo(grupo);
    if (x) latirDado(x, 1.7, 420, 0.16);
    cartelon(svgIcono('escudo'), 'celeste', 1000, p); rayos(p, 'celeste', 700); son('escudo'); son('bloqueo', { en: 0.1 }); reacciona('bloquea', 2200);
    await espera(520);
    if (x) sacarDeMesa(x, 'rompe');
    await espera(300);
    colocarGrupo(grupo);
  }
  // LA RIVAL JUEGA PRIMERO: pone sus combinaciones en la mesa, una tras otra; cada una enseña lo que vale.
  async function juegaLaRival() {
    const t = M.t, ahora = performance.now();
    reacciona('tira', 1500); son('lanzar');
    await Promise.all(t.grupos.map((g, i) => {
      const dados = g.dados.map((d, k) => { const x = dadoDeRival(d, i, k); x.sitio = sitioDe(i, k, g.dados.length); return x; });
      return Promise.all(dados.map((x, k) => tirar(x, { desde: { x: x.sitio.x * 0.3, z: MESA.borde + 0.04 }, hasta: x.sitio, alto0: 0.22, arco: 0.12, cuando: ahora + (i * 240 + k * 55) / VEL, e: M.e, e0: M.e * 0.5, lejos: true }))).then(() => {
        const c = cuentaDeGrupo(g, t);
        M.grupos[i].visto = true;
        ponerPlaca(i); ponerNumero(i, `<b>${c.total}</b>`, 'nuevo'); colocar(); son('cuenta', { n: i });
        if (c.jugada) { cartelon(c.jugada.nombre, 'imo chico', 950, puntoDeGrupo(i)); son('jugada', { nivel: 1, junto: true }); }
        for (const x of dados) if (x.d.cara === 'estrella' || x.d.cara === 'escudo') latirDado(x, 1.5, 420, 0.1);
      });
    }));
    // su Omamori cuida su dado más alto: lleva su amuleto encima
    for (const x of M.dados) if (x.d.protegido) { actua('omamori', true); const el = nuevo('amuleto', pix(OBJETOS_RIVAL.omamori), puntoDado(x)); x.amuleto = { el, p: { x: x.sitio.x, y: (x.def.radio + 0.05) * M.e + 0.02, z: x.sitio.z } }; etiquetas.push(x.amuleto); colocar(); son('escudo'); }
    await espera(350);
  }
  // Una combinación nueva en su sitio de la fila (su segunda oportunidad).
  async function ponerOtraCombinacion(i) {
    const g = M.t.grupos[i], ahora = performance.now();
    if (!M.grupos[i]) { const u = M.grupos[M.grupos.length - 1]; M.grupos[i] = { ...u, etiqueta: null, visto: false }; }       // (no debería pasar: su sitio se guarda al trazar la mesa)
    M.grupos[i].w = Math.max(M.grupos[i].w, 1e-6);
    son('lanzar');
    const dados = g.dados.map((d, k) => { const x = dadoDeRival(d, i, k); x.sitio = sitioDe(i, k, g.dados.length); return x; });
    await Promise.all(dados.map((x, k) => tirar(x, { desde: { x: x.sitio.x * 0.3, z: MESA.borde + 0.04 }, hasta: x.sitio, alto0: 0.22, arco: 0.12, cuando: ahora + k * 60 / VEL, e: M.e, e0: M.e * 0.5, lejos: true })));
    M.grupos[i].visto = true;
    ponerPlaca(i); ponerNumero(i, `<b>${valeGrupo(M.t, i)}</b>`, 'nuevo'); colocar(); son('cuenta', { n: 2 });
  }
  // LA RIVAL REFUERZA: sus dados nuevos caen en la combinación que tenía marcada; cada uno le suma lo que vale, y su
  // número sube (si con el dado nuevo arma un combo mejor, sube más).
  async function refuerzaLaRival(dados, grupo) {
    const r = reforzar(M.t, grupo, dados);                             // ← el servidor
    if (!r) return null;
    const g = M.t.grupos[grupo], ahora = performance.now(), antes = g.dados.length - dados.length;
    son('lanzar');
    const nuevos = dados.map((_, i) => dadoDeRival(g.dados[antes + i], grupo, antes + i));
    colocarGrupo(grupo, nuevos);                                       // los que ya estaban se aprietan para hacerle sitio
    await Promise.all(nuevos.map((x, i) => tirar(x, { desde: { x: x.sitio.x * 0.3, z: MESA.borde + 0.04 }, hasta: x.sitio, alto0: 0.26, arco: 0.2, cuando: ahora + i * 90 / VEL, e: M.e, e0: M.e * 0.5, lejos: true })));
    let corre = r.antes;
    for (const x of nuevos) {
      latirDado(x, 1.6, 320, 0.12);
      volar('+' + x.d.vale, 'suma', puntoDado(x), puntoDeNumero(grupo), 320);
      await espera(260);
      corre += x.d.vale; const el = ponerNumero(grupo, `<b>${corre}</b>`, 'marcada sube'); if (el && !calma) el.animate([{ transform: 'translate(-50%, -50%) scale(1.5)' }, { transform: 'translate(-50%, -50%) scale(1)' }], { duration: dura(260) });
      son('cuenta', { n: 2 });
      await espera(170);
    }
    if (corre !== r.despues) {                                         // con el dado nuevo cambió su combo
      const c = cuentaDeGrupo(g, M.t);
      await espera(200);
      if (c.jugada) { cartelon(c.jugada.nombre, 'imo chico', 950, puntoDeGrupo(grupo)); son('jugada', { nivel: 1, junto: true }); }
      const el = ponerNumero(grupo, `<b>${r.despues}</b>`, 'marcada sube'); if (el && !calma) el.animate([{ transform: 'translate(-50%, -50%) scale(1.6)' }, { transform: 'translate(-50%, -50%) scale(1)' }], { duration: dura(300) });
    }
    ponerPlaca(grupo);
    await espera(380);
    return { grupo, antes: r.antes, despues: r.despues, dados: dados.map(d => ({ base: d.base, cara: d.cara, vale: d.vale })) };
  }
  // LA RIVAL LANZA DADOS NEGATIVOS: caen de mi lado de la mesa, a la vista, y ahí esperan a mi próxima mano.
  async function lanzaNegativos(caras) {
    const tipo = fabricar('rival', 'negativo' + corrida.ronda, 'negativo', M.negativo), ahora = performance.now(), separa = paso();
    son('lanzar');
    const dados = caras.map((cara, i) => {
      const x = crearDado('rival', tipo);
      creados.push(x); x.cara = cara; posar(x); x.sitio = { x: PRIMERO + (M.esperan.length + i) * separa, z: FILA + (Math.random() - 0.5) * 0.04 };
      return x;
    });
    await Promise.all(dados.map((x, i) => tirar(x, { desde: { x: 0.12 + i * 0.08, z: MESA.borde + 0.06 }, hasta: x.sitio, alto0: 0.3, arco: 0.26, cuando: ahora + i * 90 / VEL, e: enLinea(x), e0: 0.5, lejos: true })));
    for (const x of dados) latirDado(x, 1.35, 320, 0.08);
    M.esperan.push(...dados);
    velo('morado', 420); son('menos');
    await espera(520);
  }
  // LOS DADOS NEGATIVOS CAEN SOBRE MI MANO NUEVA, uno por uno: si tengo un escudo en la mano, salta, lo para y se
  // gasta (vuelve al saco); si no, el dado hace lo que muestra.
  async function caenNegativos() {
    for (const x of M.esperan.splice(0)) {
      const mano = J.yo.mano.map(d => (d ? { tipo: d.tipo, cara: d.cara, candado: !!d.candado } : null));
      const res = golpeNegativo(mano, x.cara);                          // ← lo resuelve el servidor
      historia.push({ turno: st.turno, que: 'negativo', cara: x.cara, mano: mano.map(d => (d ? d.cara : null)), tipos: mano.map(d => (d ? d.tipo : null)), candados: mano.map(d => !!(d && d.candado)), res: { ...res } });
      const p = x.malla.position, seVa = () => mover(x.malla, { x: p.x, y: p.y + 0.14, z: p.z }, 0.26, 0.01, () => { x.malla.visible = false; });
      latirDado(x, 1.45, 380, 0.14); son('lag');
      await espera(420);
      if (res.escudo !== undefined) {                                  // mi escudo salta hasta el dado negativo y lo para
        const d = J.yo.mano[res.escudo], donde = puntoDado(x);
        J.yo.mano[d.ranura] = null; mundo.marcarRanura(d.ranura, false); sinFicha(d); d.ranura = -1; d.elegido = false; d.menos = 0; d.candado = false;
        mover(d.malla, { x: x.sitio.x - 0.16, y: d.y0 + 0.12, z: x.sitio.z + 0.06 }, 0.3, 1, null, 0, 0.24);
        await espera(330);
        cartelon(svgIcono('escudo'), 'celeste grande', 1000, donde); rayos(donde, 'celeste', 700); son('escudo'); son('bloqueo', { en: 0.1 }); temblar(0.8);
        seVa(); if (d.prestado) esfumar(d, 260); else { J.yo.usados.push(d); irAlSaco(d, 260); } reacciona('frenada', 2000);      // gastado: vuelve a mi saco (si era de la rival, desaparece)
        await espera(760);
      } else if (res.que === 'resta') {                                // «−N»: mi próxima jugada vale menos
        volar('−' + res.n, 'rosa grande', puntoDado(x), puntoFuerza(), 480);
        await espera(440);
        st.resta += res.n; pintarResta(); son('menos'); seVa();
        await espera(360);
      } else if (res.nada) { seVa(); await espera(260); }
      else {
        const d = J.yo.mano[res.dado], h = hueco(d.ranura);
        volar(svgIcono(x.cara), 'morado grande', puntoDado(x), mundo.aPantalla(h.x, 0.2, h.z), 480);
        await espera(440);
        if (res.que === 'candado') { d.candado = true; ficha(d); latirDado(d, 0.82, 300); son('encaja'); }       // el candado: ese dado no se lanza en esta jugada
        else if (res.que === 'bajar') {                                 // la flecha: mi dado más alto se voltea a su número más bajo
          sinFicha(d); son('menos');
          mover(d.malla, { x: h.x, y: (d.y0 + 0.3) * h.e, z: h.z + 0.17 }, 0.2);
          await espera(220);
          d.cara = res.cara; posar(d);
          const q = d.malla.position;
          await tirar(d, { desde: { x: q.x, z: q.z }, hasta: { x: h.x, z: h.z }, alto0: 0.3, arco: 0.06, e: h.e, giroInicial: d.malla.quaternion.clone() });
          d.malla.quaternion.copy(d.q); d.malla.position.set(h.x, d.y0 * h.e, h.z); ficha(d);
        } else {                                                        // la equis: ese dado vuelve al saco
          J.yo.mano[d.ranura] = null; mundo.marcarRanura(d.ranura, false); sinFicha(d); d.ranura = -1; d.elegido = false; d.menos = 0; d.candado = false;
          if (d.prestado) esfumar(d); else { J.yo.usados.push(d); irAlSaco(d); } son('descartar');
        }
        seVa(); colocar();
        await espera(460);
      }
      pintarEstado();
    }
  }
  // Un dado de la rival sale de su mesa: roto (tiembla y se deshace) o robado por el ladrón (viene a mi fuerza).
  function sacarDeMesa(x, como, retraso = 0) {
    x.ido = true;
    if (x.amuleto) { quitarEtiqueta(x.amuleto); x.amuleto = null; }
    const p = x.malla.position;
    if (como === 'roba') mover(x.malla, { x: ANCLA.x, y: 0.12, z: ANCLA.z }, 0.5, M.e * 0.4, () => { x.malla.visible = false; }, retraso, 0.32);
    else {
      mover(x.malla, { x: p.x, y: p.y + 0.05, z: p.z }, 0.12, M.e * 1.5, null, retraso);
      luego(() => mover(x.malla, { x: p.x, y: 0.01, z: p.z }, 0.22, 0.01, () => { x.malla.visible = false; }), dura(150 + retraso));
    }
  }
  // Una combinación se rompe: sus dados estallan uno tras otro, y su placa y su número desaparecen.
  function romperGrupo(i) {
    const p = puntoDeGrupo(i), s = M.grupos[i];
    dibujosDe(i).forEach((x, n) => sacarDeMesa(x, 'rompe', n * 45));
    quitarPlaca(i);
    if (s && s.etiqueta) { const t = s.etiqueta; s.etiqueta = null; t.el.classList.add('rota'); luego(() => quitarEtiqueta(t), dura(420)); }
    rayos(p, 'rosa', 800); temblar(1.1); son('golpe', { fuerza: 1 }); son('calavera', { en: 0.05 });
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
      J.yo.mano[d.ranura] = null; mundo.marcarRanura(d.ranura, false); sinFicha(d);
      d.ranura = -1; d.elegido = false; d.malla.visible = true;
      d.sitio = { x: -(PRIMERO + (n - 1 - i) * separa), z: FILA + (Math.random() - 0.5) * 0.04 };
      enMesa.push(d);
      return tirar(d, { desde: { x: p.x, z: p.z }, hasta: d.sitio, alto0: Math.max(0, p.y - d.y0), arco: 0.3, cuando: ahora + i * 70 / VEL, e: enLinea(d), e0, giroInicial: d.malla.quaternion.clone() });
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
      return tirar(d, { desde: { x: p.x, z: p.z }, hasta: d.sitio, alto0: 0.3, arco: 0.08, cuando: ahora + i * 60 / VEL, e: enLinea(d), giroInicial: d.malla.quaternion.clone() });
    }));
    for (const [d] of pares) { d.cayo = caraArriba(d.def, d.malla.quaternion); etiquetar(d, d.cara, 'suerte'); }
    colocar();
  }
  // LOS DADOS DE REGALO de un combo: salen de mi saco, caen a la derecha de mi fuerza y se suman a lo que sobra.
  // «r»: lo que resolvió el servidor ({ dados, tiro, cuenta }). Devuelve mi fuerza después de sumarlos.
  let deRegalo = [];
  async function lanzarRegalo(r, base, objetivo) {
    const dados = r.dados, ahora = performance.now(), separa = paso(), boca = saco3D();
    volar(`+${dados.length} ${svgIcono('jugada')}`, 'suma grande', puntoFuerza(), centroDe('sacoYo'), 440); son('premio');
    for (const d of deRegalo) { quitarEtiqueta(d.etiqueta); d.etiqueta = null; if (!dados.includes(d)) irAlSaco(d); }       // los del regalo anterior se recogen
    await espera(420);
    latir('sacoYo'); son('lanzar');
    deRegalo = [...dados];
    await Promise.all(dados.map((d, i) => {
      const enLaMesa = enMesa.includes(d) && d.malla.visible, p = d.malla.position;
      quitarEtiqueta(d.etiqueta); d.etiqueta = null;
      d.cara = r.tiro.primeras[i]; d.menos = 0; d.candado = false; posar(d); d.ranura = -1; d.elegido = false;
      d.sitio = { x: PRIMERO + i * separa, z: FILA + (Math.random() - 0.5) * 0.04 };
      if (!enLaMesa) { d.malla.visible = true; d.malla.quaternion.copy(d.q); d.malla.position.set(boca.x, boca.y, boca.z); d.malla.scale.setScalar(EN_SACO); }
      if (!enMesa.includes(d)) enMesa.push(d);
      return tirar(d, { desde: { x: enLaMesa ? p.x : boca.x, z: enLaMesa ? p.z : boca.z }, hasta: d.sitio, alto0: 0.12, arco: 0.36, cuando: ahora + i * 80 / VEL, e: enLinea(d), e0: enLaMesa ? d.malla.scale.x : EN_SACO });
    }));
    for (const d of dados) { d.cayo = caraArriba(d.def, d.malla.quaternion); etiquetar(d); }
    colocar();
    if (r.tiro.relanzados.length) {
      for (const d of dados) if (d.cara === 'trebol') latirDado(d, 1.5, 460, 0.12);
      cartelon(svgIcono('trebol'), 'verde', 1000, mundo.aPantalla(0.8, 0.36, FILA)); son('trebol');
      await espera(700);
      await relanzar(r.tiro.relanzados.map(i => [dados[i], r.tiro.finales[i]]));
    }
    dados.forEach((d, i) => { d.vale = r.cuenta.valores[i]; d.rango = r.cuenta.rangos[i]; d.palo = r.cuenta.palos[i]; });
    r.cayo = dados.map(d => d.cayo);
    return sumar(dados, r.cuenta, base, objetivo);
  }
  // LA CUENTA, dado por dado: cada uno salta y manda lo que vale a mi fuerza, que crece. Después el combo (sus dados se
  // multiplican), la estrella y los objetos, cada uno con su movimiento. Sin frases: lo cuentan los dados.
  // «base»: la fuerza que ya había (lo que sobró del golpe anterior, si son dados de regalo). Devuelve la fuerza nueva.
  async function sumar(grupo, c, base, objetivo) {
    const fuerza = puntoFuerza(), palito = d => (d.palo ? `<span style="color:${PALOS[d.palo].tinta}">${svgIcono(PALOS[d.palo].icono)}</span>` : '');
    const donde = grupo.length ? mundo.aPantalla(grupo.reduce((s, d) => s + d.sitio.x, 0) / grupo.length, 0.36, FILA) : sobreMisDados();      // sobre los dados que se están contando
    let corre = base, cuantos = 0;
    const sube = (n, golpe) => { corre += n; ponerFuerza(corre, golpe); };
    $('totalYo').classList.remove('sobra');
    if (fuerzaVista() === null) ponerFuerza(base);
    await espera(180);
    // mis objetos que cambian lo que vale un dado (el rey, el sol, la luna y el pan): dan un salto, y el dado enseña lo que vale ahora
    const tocan = { rey: d => ['J', 'Q', 'K'].includes(d.rango), sol: d => d.palo === 'corazones' || d.palo === 'diamantes', luna: d => d.palo === 'picas' || d.palo === 'treboles', pan: d => d.rango === 1 };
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
    const orden = [...grupo].sort((a, b) => Math.abs(b.sitio.x) - Math.abs(a.sitio.x));      // de afuera hacia el centro, hacia mi fuerza
    for (const d of orden) {
      if (d.cara === 'espejo') {                                      // el espejo copia el dado más alto de la combinación que ataco: el número cruza la mesa hasta él
        const origen = dibujosDe(objetivo).filter(x => !x.d.fuera && typeof x.d.vale === 'number').sort((a, b) => b.d.vale - a.d.vale)[0];
        latirDado(d, 1.4, 460, 0.1); son('espejo');
        if (typeof d.vale === 'number' && origen) {
          latirDado(origen, 1.4, 360);
          volar(`${svgIcono('espejo')} ${d.vale}`, 'plata', puntoDado(origen), puntoDado(d), 460);
          await espera(400);
          etiquetar(d, d.vale, 'espejo');
          await espera(330);
        } else { etiquetar(d, typeof d.vale === 'number' ? d.vale : 'nada', 'espejo'); await espera(380); }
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
        cartelon(`${svgIcono('rayo')} <b>+${RAYO}</b>`, 'oro grande', 1250, donde); velo('amarillo', 420); temblar(1.5); rayos(puntoDado(d), 'oro', 800);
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
      // el dado salta hacia mi fuerza y le manda lo que vale
      mover(d.malla, { x: d.sitio.x * 0.94, y: d.malla.position.y + 0.07, z: d.sitio.z }, 0.13, 1.28);
      luego(() => mover(d.malla, { x: d.sitio.x, y: d.y0, z: d.sitio.z }, 0.14, 1), dura(140));
      volar('+' + d.vale, 'suma', puntoDado(d), fuerza, 300);
      await espera(210);
      sube(d.vale); son('cuenta', { n: cuantos++ });
      await espera(120);
    }
    let parte = c.suma, formula = (base ? `${base} +` : '') + c.suma;
    if (c.jugada) {                                                   // el combo: sus dados saltan y se multiplican
      await espera(260);
      const por = Math.max(...Object.values(c.jugada.veces));
      for (const i of c.jugada.cuales) { const d = grupo[i]; latirDado(d, 1.42, 420, 0.1); etiquetar(d, d.vale * c.jugada.veces[i], 'combo'); }
      const mio = ['par', 'doblePar', 'full'].includes(c.jugada.id) ? 'par' : null, otro = ['trio', 'full', 'poker'].includes(c.jugada.id) ? 'trio' : null;
      for (const id of [mio, otro]) if (id && tengo(id)) actua(id);   // mi objeto «Par» o «Trío» lo hizo valer más
      cartelon(`${c.jugada.nombre} <b>×${por}</b>`, 'oro', 1150, donde); son('jugada', { nivel: JUGADAS.length - JUGADAS.findIndex(j => j.id === c.jugada.id) });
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
      cartelon(html, 'oro grande', 1300, donde); son('estrella');
      await espera(300);
      const el = $('totalYo'), k = +el.style.getPropertyValue('--k') || 1, de = corre;
      el.classList.add('doble');
      rayos(fuerza, 'oro', 900); temblar(1.2);
      if (!calma) el.animate([{ transform: `translate(-50%, -50%) scale(${k})` }, { transform: `translate(-50%, -50%) scale(${k * 2.1})`, offset: 0.3 }, { transform: `translate(-50%, -50%) scale(${k * 1.9})`, offset: 0.7 }, { transform: `translate(-50%, -50%) scale(${k})` }], { duration: dura(850), easing: 'ease-out' });
      corre += parte; parte *= 2;
      await contarHasta(de, corre, 480);
      formula += ' ×2'; pintarDetalle(formula);
      await espera(480);
      el.classList.remove('doble');
    }
    if (c.galletas) {                                                 // el Tarro de galletas: unos puntos de más en mi primera jugada
      await espera(200);
      actua('galletas'); volar(`+${c.galletas}`, 'suma', centroDeObjeto('galletas'), fuerza, 520);
      await espera(480);
      sube(c.galletas, 1.4); son('cuenta', { n: 3 }); formula += ` +${c.galletas}`;
    }
    if (c.resta) {                                                    // lo que me quita el dado negativo de la rival
      await espera(220);
      const r = $('restaYo').getBoundingClientRect();
      volar(`−${c.resta}`, 'rosa grande', $('restaYo').hidden ? fuerza : pantalla.aLocal(r.left + r.width / 2, r.top + r.height / 2), fuerza, 420);
      st.resta = 0; pintarResta();
      await espera(380);
      corre -= c.resta; ponerFuerza(corre, 0.75); son('menos'); velo('morado', 380); formula += ` −${c.resta}`;
      await espera(300);
    }
    if (formula !== String(c.suma)) pintarDetalle(formula);
    return corre;
  }
  // MIS PODERES sobre la combinación que ataco, uno tras otro, antes del golpe: la calavera rompe su dado más alto, el
  // ladrón se trae el más bajo (y lo que valía se me suma), el fuego quema su combo. Un escudo suyo (o su paraguas)
  // para el primero. «g»: el golpe (con «poderes»); «dados»: los míos que los traen. Devuelve mi fuerza después.
  async function poderes(g, dados, fuerza) {
    const calaveras = dados.filter(d => d.cara === 'calavera'), de = que => dados.find(d => d.regla.poder === que), i = g.grupo;
    let n = 0, hubo = false, vale = +(M.grupos[i].etiqueta ? M.grupos[i].etiqueta.el.textContent : 0) || 0;
    for (const x of g.poderes.pasos) {
      const mio = x.que === 'calavera' ? calaveras[n++] : de(x.que), icono = x.que, origen = mio ? puntoDado(mio) : sobreMisDados(), p = puntoDeGrupo(i);
      await espera(260);
      if (mio) latirDado(mio, 1.5, 460, 0.12);
      if (x.parado) {
        volar(svgIcono(icono), 'grande', origen, p, 460);
        await espera(420);
        if (x.paraguas) await paraguas(); else await escudoSuyo(i, x.escudo);
        continue;
      }
      hubo = true;
      if (x.que === 'fuego') {
        volar(svgIcono('fuego'), 'rojo grande', origen, p, 480); son('fuego');
        await espera(450);
        cartelon(`${svgIcono('fuego')} <b>−${x.baja}</b>`, 'fuego', 1100, p); rayos(p, 'rojo', 800); temblar(1.1);
        for (const y of dibujosDe(i)) latirDado(y, 0.8, 320);
      } else {
        const suyo = dibujoDe(i, x.dado), q = suyo ? puntoDado(suyo) : p;
        volar(svgIcono(icono), x.que === 'calavera' ? 'morado grande' : 'grande', origen, q, 480); son(x.que === 'calavera' ? 'calavera' : 'robar');
        await espera(450);
        if (x.que === 'calavera') { velo('morado'); temblar(0.9); son('golpe', { fuerza: 1 }); cartelon(`${svgIcono('calavera')} <b>−${x.baja}</b>`, 'morado', 1050, q); if (suyo) sacarDeMesa(suyo, 'rompe'); }
        else {                                                        // el ladrón: su dado viene a mi fuerza, y lo que valía se me suma
          cartelon(`${svgIcono('ladron')} <b>+${x.vale}</b>`, 'noche', 1050, q);
          if (suyo) sacarDeMesa(suyo, 'roba');
          await espera(430);
          fuerza += x.vale; ponerFuerza(fuerza, 1.4); son('cuenta', { n: 4 });
        }
      }
      vale -= x.baja; ponerNumero(i, `${svgIcono('mira')}<b>${vale}</b>`, 'objetivo baja');
      await espera(280);
      colocarGrupo(i);
    }
    if (hubo) reacciona('robada', 2200);
    return fuerza;
  }
  // EL GOLPE: mi fuerza vuela hasta la combinación. Si iguala o supera lo que vale, la rompe y queda lo que sobra; si
  // no alcanza, la combinación aguanta y mi fuerza se pierde. «n»: cuántas rompí ya en esta jugada (con la segunda
  // empieza el combo); «regalo»: cuántos dados de regalo salen después.
  async function golpe(g, n, regalo) {
    const p = puntoDeGrupo(g.grupo);
    ponerNumero(g.grupo, `${svgIcono('mira')}<b>${g.vale}</b>`, 'objetivo');
    if (fuerzaVista() !== g.fuerza) ponerFuerza(g.fuerza);            // (no debería pasar: lo comprueban las pruebas)
    await espera(260);
    volar(String(g.fuerza), 'fuerza', puntoFuerza(), puntoDeNumero(g.grupo), 440); son('vuela');
    await espera(420);
    if (g.rompe) {
      romperGrupo(g.grupo);
      if (n) { cartelon(`¡Combo! <b>×${n + 1}</b>`, 'rosa grande', 1250, p); velo('amarillo', 380); son('jugada', { nivel: Math.min(8, 3 + n) }); reacciona('combo', 2000); }
      else { cartelon(`<b>${g.fuerza}</b> ≥ ${g.vale}`, 'rosa', 950, p); reacciona('buena', 1900); }
      $('totalYo').classList.add('sobra');
      await contarHasta(g.fuerza, g.sobra, 380);
      pintarDetalle(g.sobra ? 'sobra' : '');
      await espera(regalo ? 420 : 300);
    } else {                                                          // no alcanza: aguanta, y lo que llevaba se pierde
      for (const y of dibujosDe(g.grupo)) latirDado(y, 0.86, 300);
      const el = ponerNumero(g.grupo, `<b>${g.vale}</b>`, 'aguanta');
      if (el && !calma) el.animate([{ transform: 'translate(-50%, -50%) scale(1.7)' }, { transform: 'translate(-50%, -50%) scale(1)' }], { duration: dura(360), easing: 'cubic-bezier(.3, 1.7, .5, 1)' });
      cartelon(`${g.fuerza} &lt; <b>${g.vale}</b>`, 'noche', 1000, p); son('bloqueo'); temblar(0.6);
      if (n === 0) reacciona('floja', 2000);
      const el2 = $('totalYo');
      if (!calma) el2.animate([{ opacity: 1 }, { opacity: 0.25 }], { duration: dura(420), fill: 'forwards' });
      await espera(520);
      el2.getAnimations().forEach(a => a.cancel());
      ponerFuerza(0, 0.6); pintarDetalle('');
      await espera(240);
    }
  }

  // --- una jugada: elijo mis dados y a cuál ataco, lanzo, se cuenta, golpeo (con su cadena de combos) y la rival juega ---
  const GUIA = 'Rompe mis combinaciones. Elige tus dados y a cuál atacas.';        // la guía de la primera jugada: una sola frase corta; lo demás lo enseñan las flechas
  async function turno() {
    st.turno++; st.combinadas = 0;
    $('ronda').textContent = `Ronda ${corrida.ronda}/${RONDAS}`;
    // 0. los dados negativos que la rival lanzó después de mi jugada anterior caen ahora sobre mi mano nueva
    if (M.esperan.length) { st.fase = 'imo'; pintarBoton(); pintarObjetos(); await caenNegativos(); }
    pintarEstado();
    marcarDado();
    // lo que la rival va a jugar después de esta jugada (se ve desde ahora): reforzar una combinación o lanzar un dado negativo
    const forzado = st.partidas === 1 && guion.plan.length ? guion.plan.shift() : null;
    M.t.plan = planDeLaRival(corrida.ronda, M.t, forzado);            // ← lo decide el servidor
    const enPie = gruposEnPie(M.t);
    if (st.objetivo >= 0 && M.t.grupos[st.objetivo].rota) st.objetivo = -1;
    if (enPie.length === 1) st.objetivo = enPie[0];                    // si queda una sola, es esa
    // 1. elijo de 1 a 5 dados y la combinación que ataco (antes puedo girar, descartar, combinar o usar la Señorita mochi)
    st.fase = 'elige'; sel.clear(); selRival.clear(); pintarSeleccion(); pintarFichas(); pintarBoton(); pintarObjetos(); actualizarPlacas(); senalar('mano');
    if (M.t.plan && M.t.plan.que === 'negativo') { son('lag', { en: 0.2 }); const b = $('susObjetos').querySelector('.plan'); if (b) b.classList.add('late'); }
    if (guiando() && st.hechas === 0) reacciona('reto', 0, GUIA);
    await decidir();
    senalar(null);
    const mios = [...sel], objetivo = st.objetivo, con = contexto(objetivo), plan = M.t.plan;      // en el orden en que los elegí: el primero es «el primer dado lanzado»
    sel.clear(); st.fase = 'lanzando'; st.jugadas--; pintarBoton(); pintarObjetos(); pintarEstado(); son('corazon', { en: 0.1 });      // una jugada menos
    if (guiando()) rival.callar();
    M.animando = true;
    ponerNumero(objetivo, `${svgIcono('mira')}<b>${valeGrupo(M.t, objetivo)}</b>`, 'objetivo');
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
    const antes = M.t.grupos.map((g, i) => valeGrupo(M.t, i));
    // 3. EL ASALTO entero lo resuelve el servidor: mis poderes, el golpe y, si hay combo, los dados de regalo que
    //    salen de mi saco (lo que muestra cada uno lo decide él). Aquí se anima golpe por golpe.
    const reserva = mios.filter(d => !d.prestado);                     // si no queda ningún dado en el saco, se relanza uno de los que ya están en la mesa
    const res = asaltar(M.t, objetivo, c, (k, j, copia) => {
      const dados = [], yo = J.yo;
      for (let q = 0; q < k; q++) {
        // si se acabó el saco, vuelven a él los dados ya usados (menos los de este mismo tiro: un dado no sale dos veces a la vez)
        if (!yo.saco.length && yo.usados.some(d => !dados.includes(d))) { yo.saco = mezclar(yo.usados.filter(d => !dados.includes(d))); yo.usados = yo.usados.filter(d => dados.includes(d)); }      // ← lo baraja el servidor
        const d = yo.saco.shift() || reserva.shift();
        if (!d) break;
        dados.push(d); if (!yo.usados.includes(d)) yo.usados.push(d);
      }
      if (!dados.length) return null;
      const caras = sortear(dados.map(d => d.tipo), null);             // ← el servidor decide lo que muestra cada dado de regalo
      const tiro = lanzarEnServidor(dados.map((d, i) => ({ tipo: d.tipo, cara: caras[i], menos: 0 })), { objetos: corrida.objetos, copia, regalo: true });
      return { cuenta: tiro.cuenta, tiro, dados, contra: j };
    });
    let fuerza = await sumar(mios, c, 0, objetivo);
    if (st.resta) { st.resta = 0; pintarResta(); }                    // la resta de un dado negativo es para esta jugada: si la jugada no valía nada, se pierde igual
    for (const [n, g] of res.golpes.entries()) {
      let dados = mios;
      if (g.regalo) { dados = g.regalo.dados; ponerNumero(g.grupo, `${svgIcono('mira')}<b>${antes[g.grupo]}</b>`, 'objetivo'); fuerza = await lanzarRegalo(g.regalo, fuerza, g.grupo); }
      if (g.poderes && g.poderes.pasos.length) fuerza = await poderes(g, dados, fuerza);
      const sigue = res.golpes[n + 1];
      await golpe(g, n, sigue && sigue.regalo ? sigue.regalo.dados.length : 0);
      fuerza = g.rompe ? g.sobra : 0;
    }
    deRegalo = [];
    // lo que me devuelven mis dados: el dulce, un giro; el Dado de la suerte, una moneda por cada dado de tréboles
    if (res.giros) {
      const d = enMesa.find(x => x.regla.poder === 'dulce');
      await espera(240);
      if (d && d.malla.visible) { latirDado(d, 1.5, 460, 0.12); volar(svgIcono('giro'), 'rosa grande', puntoDado(d), centroDe('girar'), 560); }
      await espera(500);
      J.yo.giros += res.giros; pintarEstado(); son('cura'); latir('girar');
      await espera(240);
    }
    if (res.monedas) {
      await espera(220);
      actua('trebol');
      for (const d of enMesa) if (d.palo === 'treboles' && d.malla.visible) { latirDado(d, 1.3, 300, 0.08); volar(`${svgIcono('moneda')}`, 'suma', puntoDado(d), centroDe('monedasYo'), 520); }
      await espera(480);
      corrida.monedas += res.monedas; pintarEstado(); latir('monedasYo'); son('moneda');
      await espera(220);
    }
    M.animando = false; st.hechas++;
    for (const d of enMano()) if (d.candado) { d.candado = false; ficha(d); }      // el candado dura una jugada: ya se abrió
    const reg = {
      turno: st.turno, que: 'jugada', ids: mios.map(d => d.id), tipos: mios.map(d => d.tipo), prestados: mios.map(d => !!d.prestado), menos: mios.map(d => d.menos || 0),
      primeras: t.primeras, relanzados: t.relanzados, finales: t.finales, cayo, igual, con: { objetos: [...con.objetos], copia: con.copia, primera: con.primera, resta: con.resta }, objetivo, antes, cuenta: c,
      golpes: res.golpes.map(g => ({ grupo: g.grupo, vale: g.vale, fuerza: g.fuerza, rompe: g.rompe, sobra: g.sobra, poderes: g.poderes ? g.poderes.pasos : null,
        regalo: g.regalo ? { tipos: g.regalo.dados.map(d => d.tipo), ids: g.regalo.dados.map(d => d.id), primeras: g.regalo.tiro.primeras, relanzados: g.regalo.tiro.relanzados, finales: g.regalo.tiro.finales, cayo: g.regalo.cayo || [], cuenta: g.regalo.cuenta } : null })),
      rotas: res.rotas, combos: res.combos, giros: res.giros, monedas: res.monedas, frena: res.frena, limpia: res.limpia, plan: plan ? { ...plan } : null, suya: null, segunda: null, gano: false,
    };
    await espera(300);
    // 4. ¿le rompí la última? Si traía su segunda oportunidad, pone otra combinación; si no, gané la ronda
    if (res.limpia && res.segunda) {
      M.gastados.segunda = true; pintarObjetos(); actua('segunda', true);
      cartelon(pix(OBJETOS_RIVAL.segunda, 'pix grande'), 'imo grande', 1300, sobreLaRival()); son('premioGrande'); reacciona('segunda', 2400);
      await espera(900);
      const nueva = ponerGrupo(M.t, segundaDeLaRival(corrida.ronda));  // ← el servidor
      await ponerOtraCombinacion(nueva);
      reg.segunda = { grupo: nueva, vale: valeGrupo(M.t, nueva), dados: M.t.grupos[nueva].dados.map(d => ({ base: d.base, cara: d.cara, vale: d.vale })) };
    } else if (res.limpia) { reg.gano = true; reg.despues = M.t.grupos.map((g, i) => valeGrupo(M.t, i)); historia.push(reg); return fin(true); }
    reg.despues = M.t.grupos.map((g, i) => valeGrupo(M.t, i));
    if (st.jugadas <= 0) { historia.push(reg); return fin(false); }
    // 5. LA RIVAL JUEGA: refuerza la combinación que tenía marcada (si sigue en pie) o lanza un dado negativo, salvo
    //    que mi escudo o mi extintor la frenen
    st.fase = 'imo'; pintarBoton(); actualizarPlacas(); pintarGrupos();
    const cuantos = RESPUESTA * (M.objetos.includes('control') ? 2 : 1);
    if (res.frena) {
      const escudos = enMesa.filter(d => d.cara === 'escudo' && d.malla.visible);
      for (const d of escudos) { latirDado(d, 1.45, 420, 0.1); volar(svgIcono('escudo'), 'celeste grande', puntoDado(d), sobreLaRival(), 520); }
      await espera(480);
      cartelon(svgIcono('escudo'), 'celeste grande', 1100, sobreLaRival()); rayos(sobreLaRival(), 'celeste', 700); son('escudo'); son('bloqueo', { en: 0.1 }); reacciona('frenada', 2200);
      reg.suya = { que: 'frenada' };
      await espera(760);
    } else if (plan && plan.que === 'refuerzo' && M.t.grupos[plan.grupo].rota) {
      reg.suya = { que: 'tarde' };                                     // rompí la que iba a reforzar: se queda sin jugar
      reacciona('tarde', 1800);
      await espera(520);
    } else if (tengo('extintor') && !st.usados.extintor) {
      st.usados.extintor = true; reg.suya = { que: 'apagado' }; pintarObjetos(); actua('extintor');
      volar(pix(OBJETOS.extintor, 'pix'), 'grande', centroDeObjeto('extintor'), sobreLaRival(), 520);
      await espera(480);
      cartelon(pix(OBJETOS.extintor, 'pix grande'), 'celeste', 1100, sobreLaRival()); rayos(sobreLaRival(), 'celeste', 700); son('bloqueo'); reacciona('frenada', 2200);
      await espera(760);
    } else if (plan && plan.que === 'refuerzo') {
      if (cuantos > RESPUESTA) actua('control', true);
      reacciona('responde', 1700);
      reg.suya = { que: 'refuerzo', ...(await refuerzaLaRival(refuerzoDeLaRival(corrida.ronda, cuantos), plan.grupo)) };      // ← los dados los decide el servidor
    } else if (plan) {
      if (cuantos > RESPUESTA) actua('control', true);
      const caras = dadosNegativos(corrida.ronda, cuantos, st.partidas === 1 && guion.neg.length ? guion.neg.splice(0, cuantos) : null);      // ← lo que muestran lo decide el servidor
      reacciona('negativo', 1900);
      reg.suya = { que: 'negativo', caras };
      await lanzaNegativos(caras);
    }
    M.t.plan = null; pintarObjetos(); pintarGrupos();
    historia.push(reg);
    if (gruposEnPie(M.t).length === 1 && st.jugadas > 0) reacciona('cerca', 2000);
    // 6. se recoge mi jugada y la mano se vuelve a llenar: lo usado y lo descartado vuelve al saco
    limpiarMesa(); st.fase = 'roba'; pintarBoton();
    await espera(520);
    rellenarSaco(); ajustarMano(Math.max(corrida.mano, enMano().length)); const llegan = llegar(); pintarEstado();
    await espera(460 + llegan.length * 50);
    turno();
  }

  // La ronda termina cuando rompo la última combinación (gano) o cuando se me acaban las jugadas (pierdo). Si la gano,
  // cobro y paso por la tienda; si era la última, gané la partida. Si la pierdo, se acaba la partida.
  function fin(gano) {
    st.sigue = gano && corrida.ronda < RONDAS;                         // gané la ronda y quedan más: la partida sigue
    st.fase = 'fin'; M.animando = false; M.t.plan = null; pintarBoton(); pintarObjetos(); pintarGrupos(); pintarResta(); senalar(null);
    for (const d of enMano()) if (d.menos) { d.menos = 0; ficha(d); }
    const quedan = gruposEnPie(M.t).length;
    st.resultado = { ronda: corrida.ronda, gano, jugadas: st.hechas, sobran: st.jugadas, premio: 0, quedan };
    if (gano) { cartel('¡Mesa limpia!', 'gano'); son('gana'); rayos(puntoFuerza(), 'oro', 900); reacciona(corrida.ronda === RONDAS ? 'pierde_todo' : 'pierde', 2800); }
    else { cartel(`Gana ${IMO.nombre}`, 'pierdo'); son('pierde'); velo('rosa'); temblar(1.4); reacciona('gana', 2800); }
    if (st.sigue) return ganarRonda();
    const seg = segundos(), duro = seg >= 60 ? `${Math.floor(seg / 60)} min ${seg % 60} s` : `${seg} s`;
    st.duro = seg;
    guardado.poner(PARTIDA, null);                                      // la partida terminó: ya no hay nada que continuar
    // el récord: la ronda más lejana a la que se llegó; y si se ganó la partida entera, el menor tiempo
    const previo = guardado.leer(RECORD), mejor = !previo || (gano ? !previo.gano || seg < previo.seg : !previo.gano && corrida.ronda > previo.ronda);
    if (mejor) guardado.poner(RECORD, { ronda: corrida.ronda, gano, seg });
    $('finTitulo').textContent = gano ? '¡Ganaste!' : 'Perdiste';
    $('finTexto').textContent = `${gano ? `${RONDAS} de ${RONDAS}` : `Ronda ${corrida.ronda} de ${RONDAS} · ${plural(quedan, 'combinación', 'combinaciones')} en pie`} · ${duro}`;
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
  // mis dados: de cada uno, su palo, su tamaño, sus caras de habilidad y cuántas más le caben. Un artículo que pide un
  // dado (una cara de habilidad, la tijera) se toca primero y después se toca el dado.
  let enTienda = null;                         // lo que se ofrece ahora, el artículo elegido y cómo se sale
  const cartaDeTienda = (id, i) => {
    const a = TIENDA[id], d = a.clase === 'dado' ? DADOS[a.dado] : null, elegida = enTienda.elegido === i, cuesta = precioDe(corrida, id);
    return `<button class="carta${a.clase === 'objeto' ? ' de-objeto' : ''}" type="button" data-i="${i}" data-id="${id}" aria-pressed="${elegida}"${puedeComprar(corrida, id) ? '' : ' disabled'}>${marcaDeArticulo(id)}<b>${nombreDeArticulo(id)}</b>`
      + `${d ? `<span class="caras" style="background:${d.color.cuerpo};color:${d.color.tinta}">${carasDe(d)}</span>` : ''}<span>${breveDeArticulo(id)}</span><em class="precio${cuesta < a.precio ? ' rebajado' : ''}">${precio(cuesta)}</em></button>`;
  };
  // Un dado mío en la tienda: su palo y su tamaño (o la marca de un dado especial), sus caras de habilidad y, en un
  // recuadro de rayitas, cuántas más le caben.
  const dadito = (d, valido) => {
    const def = DADOS[d.base], c = def.color || { cuerpo: '#ffffff', tinta: '#18244f' }, libres = libresDe(d);
    const cabeza = def.carta ? `<b>${svgIcono(PALOS[def.palo].icono)}</b><b class="lados">${def.lados}</b>` : `<b>${marcaHtml(def.icono || def.muestra)}</b>`;
    return `<button class="dadito${valido ? ' valido' : ''}" type="button" data-k="${d.k}" style="background:${c.cuerpo};color:${c.tinta}" aria-label="${def.nombre}${def.palo ? ' de ' + PALOS[def.palo].nombre : ''}"${valido ? '' : ' tabindex="-1"'}>${cabeza}`
      + `${habilidadesDe(d.caras).map(x => `<i class="hab" style="color:${HABILIDADES_DE_CARA[x].tinta}">${svgIcono(x)}</i>`).join('')}${libres ? `<i class="hueco">${libres}</i>` : ''}</button>`;
  };
  function pintarTienda(nuevo = null) {
    const t = enTienda, id = t.elegido === null ? null : t.ofertas[t.elegido], validos = id ? objetivos(corrida, id) : [];
    $('tiendaMonedas').textContent = corrida.monedas;
    $('tiendaTengo').innerHTML = `<span>${svgIcono('jugada')}${jugadasDe(corrida)}</span><span>${svgIcono('giro')}${corrida.giros}</span><span>${svgIcono('cambio')}${corrida.descartes}</span><span>${svgIcono('saco')}${corrida.dados.length}</span>`;
    $('ofertas').innerHTML = t.ofertas.map((x, i) => (x ? cartaDeTienda(x, i) : '<span class="carta vendida" aria-hidden="true"></span>')).join('');
    // mis objetos: 5 sitios. Al tocar uno se ve lo que hace y aparece el botón para venderlo
    const mios = corrida.objetos.map(o => `<button class="objeto${t.vende === o ? ' elegido' : ''}" type="button" data-id="${o}" aria-pressed="${t.vende === o}" aria-label="${OBJETOS[o].nombre}">${pix(OBJETOS[o])}</button>`).join('');
    const vende = t.vende ? `<span class="nota-objeto"><b>${OBJETOS[t.vende].nombre}.</b> ${breveDe(OBJETOS[t.vende])}</span><button class="vender" id="vender" type="button">Vender ${precio('+' + ventaDe(t.vende))}</button>` : '';
    $('tiendaObjetos').innerHTML = `<span class="sitios">${mios}${'<i class="objeto vacio"></i>'.repeat(Math.max(0, MAX_OBJETOS - corrida.objetos.length))}</span>${vende}`;
    // los dados normales van por palo (de cada palo, del más grande al más pequeño); los especiales, en una fila debajo
    const mio = d => dadito(d, validos.includes(d.k)), normales = corrida.dados.filter(d => DADOS[d.base].carta), sumados = corrida.dados.filter(d => !DADOS[d.base].carta);
    const grupos = Object.keys(PALOS).map(palo => normales.filter(d => DADOS[d.base].palo === palo).sort((a, b) => DADOS[b.base].talla - DADOS[a.base].talla)).filter(g => g.length);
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
    guardado.poner(PARTIDA, { v: 4, donde, corrida: lleva, seg: segundos(), ofertas: donde === 'tienda' && enTienda ? enTienda.ofertas : null });
  }
  function nuevaPartida(g = null) {
    corrida = nuevaCorrida();
    if (g) { Object.assign(corrida, g.corrida); corrida.inicio = performance.now() - (g.seg || 0) * 1000; return; }
    if (st.partidas === 0 && DIRECTO) {
      corrida.ronda = Math.max(1, Math.min(RONDAS, +consulta.get('ronda') || 1));
      // ?dados=picas6,picas6,corazones20…  cambia los dados con los que se empieza (solo para capturas y pruebas)
      const pedidos = pedido('dados');
      if (pedidos.length) { corrida.dados = pedidos.map((base, k) => ({ k, base, caras: [...DADOS[base].caras] })); corrida.n = pedidos.length; }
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
    for (let i = 0; i < M.placas.length; i++) quitarPlaca(i);
    creados = []; M.placas = []; M.dados = []; M.grupos = []; M.esperan = []; M.animando = false; enMesa = []; deRegalo = []; sel.clear(); selRival.clear();
    for (const t of [...etiquetas]) quitarEtiqueta(t);
    for (let i = 0; i < MESA.maxMano; i++) mundo.marcarRanura(i, false);
    for (const id of ['totalYo', 'restaYo', 'choque']) { $(id).hidden = true; $(id).classList.remove('doble', 'sobra'); marcas[id] = null; }
    pintarDetalle('');
    for (const el of [...$('ui').querySelectorAll('.vuela, .cartelon, .rayos, .velo, .valor:not(#restaYo), .amuleto')]) el.remove();
    for (const id of ['dedo', 'dedoMano', 'ayudaDado']) $(id).hidden = true;
  }
  // Empieza una ronda: mis dados son los de la partida (con lo comprado y lo combinado); la rival trae sus objetos y juega primero.
  async function nuevaRonda() {
    quitarTodo();
    const primera = st.partidas === 0, ronda = corrida.ronda;
    Object.assign(st, { fase: 'imo', turno: 0, hechas: 0, objetivo: -1, resta: 0, combinadas: 0, usados: {}, sigue: false, resultado: null });
    st.tope = st.jugadas = jugadasDe(corrida);
    // mis dados: cada uno con sus propias caras. Con ?mano=… (por el nombre de su dado de origen) se fija el orden
    const mios = corrida.dados.map(d => ({ tipo: fabricar('yo', 'yo' + d.k, d.base, d.caras), k: d.k }));
    const enOrden = pedidos => {                                        // «picas4» = un dado de ese tipo; «#6» = mi dado número 6
      const quedan = barajar([...mios]), delante = [];
      for (const b of pedidos) { const k = quedan.findIndex(x => (b[0] === '#' ? x.k === +b.slice(1) : DADOS[x.tipo].base === b)); if (k >= 0) delante.push(quedan.splice(k, 1)[0]); }
      return [...delante, ...quedan];
    };
    const todos = enOrden(primera ? (consulta.get('mano') || '').split(',').filter(Boolean) : []).map(x => { const d = crearDado('yo', x.tipo); d.k = x.k; creados.push(d); return d; });
    J.yo = { saco: [...todos], usados: [], mano: Array(corrida.mano).fill(null), todos, giros: corrida.giros, descartes: corrida.descartes };
    const f = formaMano(corrida.mano); mundo.ponerMano(corrida.mano, f.paso, f.e);
    // la rival de esta ronda: los objetos que trae y las combinaciones que pone en la mesa (lo decide el servidor)
    const mesa = mesaDeLaRival(ronda, primera ? { objetos: guion.imo || undefined, total: guion.pone && guion.pone.length === 2 ? guion.pone : undefined } : {});      // ← el servidor
    Object.assign(M, { t: mesa.tablero, objetos: mesa.objetos, negativo: mesa.negativo, gastados: {}, vistos: 0, esperan: [], animando: false });
    habilidad = M.objetos.includes('mando') ? lagDef : null;
    trazarMesa();
    guardarPartida('ronda');                                           // si se cierra el juego, «Continuar» vuelve al principio de esta ronda
    st.partidas++; historia.length = 0;
    $('decidido').textContent = 'Lo que muestra tu mano ya está decidido'; $('decidido').classList.remove('ok');
    $('suNivel').textContent = `Nivel ${ronda}`; $('ronda').textContent = `Ronda ${ronda}/${RONDAS}`;
    latir('ronda'); son('ronda');
    pintarEstado(); pintarObjetos(); pintarBoton(); pintarResta();
    // la rival saluda (o avisa de que subió de nivel), enseña sus objetos y juega primero
    rival.reposo(); reacciona(ronda === 1 ? 'inicio' : 'ronda', 2200);
    await espera(950);
    for (const id of M.objetos) { M.vistos++; pintarObjetos(); actua(id, true); son('destapa'); await espera(300); }
    await juegaLaRival();
    if (!(guiando() && conGuia)) reacciona('reto', 2600);
    // llega mi primera mano
    const llegan = llegar(primera ? guion.caras : null);
    pintarEstado();
    await espera(650 + llegan.length * 50);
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

  // Para las pruebas automáticas: tocar un dado de mi mano o una combinación de la rival, y mirar cómo va la partida.
  window.__juego = {
    st, J, M, sel, selRival, mundo, rival, historia,
    tocar: i => alternar(J.yo.mano[i]),
    apuntar: g => apuntar(g),
    tocarRival: (g, k) => { const x = dibujoDe(g, k); if (x) tocarRival(x); return !!x; },
    mano: () => J.yo.mano.map(d => (d ? d.tipo : null)),
    caras: () => J.yo.mano.map(d => (d ? d.cara : null)),
    ids: () => J.yo.mano.map(d => (d ? d.id : null)),
    llaves: () => J.yo.mano.map(d => (d && d.k !== undefined ? d.k : null)),
    prestados: () => J.yo.mano.map(d => !!(d && d.prestado)),
    candados: () => J.yo.mano.map(d => !!(d && d.candado)),
    fichas: () => J.yo.mano.map(d => (d && d.ficha ? d.ficha.el.textContent : null)),
    marcado: () => J.yo.mano.findIndex(d => d && d.menos),
    saco: () => ({ dentro: J.yo.saco.length, usados: J.yo.usados.length, todos: J.yo.todos.length }),
    // mi fuerza (lo que se ve en la mesa) y lo que me resta el dado negativo
    fuerza: () => ({ vista: fuerzaVista(), resta: st.resta, restaVista: $('restaYo').hidden ? 0 : +$('restaYo').textContent.replace('−', '') }),
    // lo que haría mi jugada de ahora: su fuerza y las combinaciones que caen seguro
    prever: () => { const p = prever(); return p ? { total: p.cuenta.total, jugada: p.cuenta.jugada ? p.cuenta.jugada.id : null, caen: [...p.caen], quiza: p.quiza, duda: p.duda } : null; },
    sePuedenFundir: () => sePuedenFundir(),
    // la mesa de la rival: sus combinaciones (lo que dicen las reglas y el número que se ve), su plan, sus objetos y cuántos dados suyos hay dibujados
    mesa: () => (M.t ? {
      grupos: M.t.grupos.map((g, i) => ({ rota: !!g.rota, quemado: !!g.quemado, total: valeGrupo(M.t, i), bono: g.rota ? 0 : cuentaDeGrupo(g, M.t).bono,
        visto: M.grupos[i] && M.grupos[i].etiqueta ? +(M.grupos[i].etiqueta.el.querySelector('b') || {}).textContent : null, dibujados: dibujosDe(i).length,
        dados: g.dados.map(d => ({ base: d.base, cara: d.cara, vale: d.vale, rango: d.rango, palo: d.palo, fuera: !!d.fuera, protegido: !!d.protegido, mio: !!d.mio, refuerzo: !!d.refuerzo })) })),
      plan: M.t.plan ? { ...M.t.plan } : null, objetivo: st.objetivo, objetos: [...M.objetos], gastados: { ...M.gastados }, paraguas: !!M.t.paraguas, segunda: !!M.t.segunda, pase: !!M.t.pase,
      dibujados: M.dados.filter(x => !x.ido && x.malla.visible).length, filas: new Set(M.grupos.map(s => s.z)).size, tamano: M.e, esperan: M.esperan.map(x => x.cara), negativo: [...M.negativo],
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
