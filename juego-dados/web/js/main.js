// Mesa de dados 3D · prueba jugable: EL DUELO, una partida de 9 rondas contra Imo, con premio y tienda entre ronda y ronda.
// (Ideas de Edgar, 26/12/2026: «Empezamos con una mano de dados… con un total de 5 jugadas… esta nueva cinta ahora se
// verá como un cuadro de dados, con un total de 5 espacios, en donde a ella le pueden caer o no. Una vez superemos la
// jugada de estos dados, la diferencia se resta de los puntos de Imo, hasta vencerla… unos 20 dados al empezar, unos 7
// en mano… Antes de entrar en una nueva ronda se nos permite mejorar un dado con una habilidad, o nuevos ítems para el
// inventario gratis: el ángel, el diablo y tío Johnny… ítems en mano como fichas de póker de distintos colores… cada 3
// partidas, un boss que lanza el doble de dados y que se resiste más a ser derrotado». Y del 28/12/2026: «probemos el
// mismo juego, pero con dados D20. Todas las caras del póker en el dado. Después de la J, Q, K, A serán espacios vacíos
// para meterle las habilidades… Ya no hay descarte de dados, solo dar la vuelta y jugar».)
//   · Imo tiene VIDA y un CUADRO de cinco casillas, una por cada jugada mía, que se ve entero desde el principio: en
//     cada casilla le cayeron dados que la defienden, un escudo, un dado dorado, un dado negativo… o nada.
//   · Yo tengo 5 JUGADAS de hasta 5 dados de mi mano de 7. Cada jugada va contra la casilla que toca: el DAÑO es mi
//     fuerza menos su defensa, y se le resta a su vida.
//   · Mi saco son 20 dados de 20 caras: cada uno trae las 13 cartas de su palo y 7 caras vacías, que no valen nada (ahí
//     van las habilidades). Lo que lanzo no vuelve hasta la ronda siguiente.
//   · Si la dejo sin vida, gano la ronda: cobro oro (más cuantas más jugadas me sobren), elijo mi PREMIO (el ángel, el
//     tío Johnny o el diablo, que piden dados a cambio) y paso por la TIENDA. Si se me acaban las jugadas o los dados,
//     se acaba la partida. Las rondas 3, 6 y 9 son contra la jefa.
// Una jugada, por dentro:
//   0. Los dados de la casilla que toca bajan a la línea de juego (a la derecha) y se ve su defensa. Si traía un dado
//      negativo, salta sobre mi mano (un escudo en mi mano lo para).
//   1. Elijo mis dados (el orden importa: el primero es «el primer dado lanzado»). Antes puedo «Dar la vuelta» (los
//      dados que elija se lanzan otra vez ahí mismo, en mi mano, y cambia lo que muestran) o usar una ficha.
//   2. Lanzo: los dados caen con lo que ya mostraban. Se suman, dado por dado: esa es mi fuerza; el combo multiplica sus dados.
//   3. Mis poderes actúan sobre la casilla (la calavera rompe su dado más alto, el ladrón le roba, mi escudo rompe el
//      suyo) y después va el choque: mi fuerza menos su defensa; con su escudo, la mitad. Eso es el daño.
//   4. Si se queda sin vida, gané la ronda. Si no, mi mano se llena con lo que quede en el saco y sigue la otra casilla.
// Los dados de la mano YA muestran lo que valen (sale al azar cuando llegan) y se lanzan con ese mismo resultado.
//
// POCO TEXTO (Edgar, 23/12/2026): «el juego debe entenderse por sí solo… todo debe ser más visual que texto». En la pantalla
// de juego no hay párrafos: lo que pasa lo cuentan los dados (se suman, se voltean, vuelan). Solo quedan nombres cortos.
import { puedeDibujar3D } from './compat.js';
import { crearPantalla } from './pantalla.js';
import { crearEscena, MESA, CALIDADES } from './escena.js';
import { TIPOS, formar, texturaDado, planearTiro, caraArriba, orientacionFinal, apoyo } from './dados.js';
import { IMO, NIVELES, crearRival, cabenEn } from './rival.js';
import { ASPECTOS, ORDEN_ASPECTOS } from './aspectos.js';
import { DADOS, BARAJA, JUGADAS, HABILIDADES_DE_CARA, PALOS, OBJETOS, OBJETOS_RIVAL, FICHAS, PERSONAJES, TIENDA, MOSTRADOR, MAX_OBJETOS, MAX_FICHAS, RONDAS, TURNOS, CASILLAS, MANO, MAX_TIRO, VUELTAS, MIN_SACO, RAYO, VACIO, HUECOS, POR_HABILIDAD, PRECIO_DE_DADO, NEON, OTRAS_OFERTAS, CALCULABOT,
  MONEDAS, VENTA_DE_FICHA, REVIVE, DADOS_CON_PODER, TRATO,
  esJefa, esNumero, valorDe, sitios, paloDe, infoDePalo, aRelanzar, decir, definir, caraAlta, habilidadesDe, libresDe, nuevaCorrida, comprar, puedeComprar, precioDe, ventaDe, vender, venderFicha, objetivos, premioDeRonda, jugadasDe, vueltasDe, manoDe,
  cuentaDeJugada, cuentaDeCasilla, defensaDe, escudosDe, oroDe, negativosDe, masAltoDeCuadro, prever as preverGolpe, puedePagar, mejorables, aceptarPremio } from './reglas.js';
import { svgIcono, ICONOS } from './iconos.js';
import { sortear, lanzar as lanzarEnServidor, mezclar, cuadroDeLaRival, golpeNegativo, golpe as golpeEnServidor, fichaNegra, premios as premiosDelServidor, fichaAlAzar, ofertas as ofertasDelServidor, sembrar, nuevaSemilla } from './servidor-de-prueba.js';
import { MANIQUI } from './maniqui.js';
import { crearSonido } from './sonido.js';
import { svgFicha, retrato, LOGROS, crearColeccion } from './extras.js';

const $ = id => document.getElementById(id);
// ?vel=4 hace que todo vaya 4 veces más rápido. Solo lo usan las pruebas automáticas, para jugar muchas partidas.
// Además, las animaciones se pueden apurar: tocando la mesa mientras corren (hasta que me vuelve a tocar elegir) o con
// el botón «rápido» del menú, que las deja siempre más ágiles.
const VEL0 = Math.max(0.25, +new URLSearchParams(location.search).get('vel') || 1);
let VEL = VEL0, agil = false, apurado = false;
const ponerVelocidad = () => { VEL = VEL0 * (agil ? 1.6 : 1) * (apurado ? 2.6 : 1); };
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

async function arrancar() {
  const pantalla = crearPantalla($('juego'));
  if (!puedeDibujar3D()) { $('sin3d').hidden = false; return; }
  await Promise.race([document.fonts.load('900 80px Poppins'), espera(1500)]).catch(() => {});

  // Solo para sacar capturas de una jugada concreta (en el juego normal no se usa nada de esto):
  //   ?limpio=1               esconde los datos de la prueba
  //   ?mano=picas20,espejo,#6 el orden de mi saco en la primera ronda (los 7 primeros son mi mano); «#6» = mi dado número 6
  //   ?dados=picas20,doble,…  los dados con los que empiezo, en lugar de los 20 de la baraja
  //   ?caras=4.k.2.c.e.v      lo que muestra mi primera mano (un número; a, j, q, k = esas cartas; v = una cara vacía;
  //                           c = calavera, e = estrella, t = trébol, s = escudo, w = comodín, m = espejo, r = rayo)
  //   ?re=6.6                 lo que sale al relanzar por el trébol en mi primera jugada
  //   ?giro=6.k               lo que sale la primera vez que doy la vuelta a dados de mi mano
  //   ?cuadro=4,2/s/o2//nc,6d el cuadro de Imo en la primera ronda, casilla por casilla (ver cuadroEscrito en rival.js)
  //   ?vida=40                la vida de Imo en la primera ronda
  //   ?ronda=5                la ronda (y el nivel de Imo) en que empieza la partida; ?monedas=12  con cuánto oro
  //   ?compras=cara-escudo:0,dado-picante,objeto-calculabot,ficha-roja   lo que ya traigo comprado (artículo y, tras «:», a qué dado mío se le aplica)
  //   ?premio=1               abre el premio de los tres nada más empezar; ?trato=angel:cara-estrella,diablo:objeto-reloj  lo que ofrecen
  //   ?tienda=1               abre la tienda nada más empezar; ?oferta=cara-estrella,objeto-mochi,…  lo que ofrece la primera tienda
  const consulta = new URLSearchParams(location.search);
  // Si la dirección pide algo de esto (o «?jugar=1»), se entra directo a jugar, sin pasar por la portada: lo usan las pruebas.
  const DIRECTO = ['jugar', 'ronda', 'tienda', 'premio', 'mano', 'dados', 'caras', 'compras', 'cuadro', 'vida', 'pose', 'plantilla', 'limpio', 're', 'giro', 'monedas', 'oferta', 'trato'].some(k => consulta.has(k));
  $('juego').classList.toggle('limpio', consulta.has('limpio'));
  const LETRA = { c: 'calavera', e: 'estrella', t: 'trebol', s: 'escudo', v: VACIO, m: 'espejo', r: 'rayo', w: 'comodin', a: 'A', j: 'J', q: 'Q', k: 'K' };
  const leer = s => (s || '').split('.').filter(Boolean).map(p => LETRA[p] || +p);
  const guion = {
    caras: leer(consulta.get('caras')), re: leer(consulta.get('re')), giro: leer(consulta.get('giro')),
    cuadro: consulta.has('cuadro') ? consulta.get('cuadro') : null, vida: +consulta.get('vida') || 0, usado: {},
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
    if (b && !b.disabled && !b.matches('.tabla, .dadito, .sitio, .una-ficha, .hacer, .trato .boton, #lanzar, #vuelta, #jugar, #continuar, #otrasOfertas, #otraHoja, #cerrarReglas, #seguir, #resSeguir, #pagoDar, #premioPaso, #sigRonda, #verColeccion, #cerrarColeccion')) son('toque');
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
  // Un dado con sus propias caras: se apunta en las reglas y se le da forma. Los dados que son iguales (el mismo dado
  // de origen con las mismas caras) comparten forma y dibujo: al empezar, mis 20 dados son solo 4 dibujos (uno por
  // palo), y cada dado que cambia en la tienda estrena el suyo. Los míos se llaman «yo0», «yo1»…; los de la rival, «su0»…
  const tipos = { yo: new Map(), rival: new Map() };
  let serieDeTipos = 0;
  function tipoDe(lado, base, caras) {
    const clave = base + '|' + caras.join(',');
    if (!tipos[lado].has(clave)) { const id = (lado === 'yo' ? 'yo' : 'su') + serieDeTipos++; definir(id, base, caras); formar(id); tipos[lado].set(clave, id); }
    return tipos[lado].get(clave);
  }
  // Los dibujos de mis dados que ya no hacen falta (los de dados que cambiaron o que ya no tengo) se sueltan al empezar
  // cada ronda, para que no se acumulen en la memoria del teléfono. «usados»: los tipos de los dados de esta ronda.
  function soltarTipos(usados) {
    for (const [clave, id] of [...tipos.yo]) {
      if (usados.has(id)) continue;
      const m = materiales.yo[id];
      if (m) { if (m.map) m.map.dispose(); m.dispose(); delete materiales.yo[id]; }
      delete TIPOS[id]; delete DADOS[id]; tipos.yo.delete(clave);
    }
  }
  let serie = 0;
  function crearDado(lado, tipo) {
    const malla = new T.Mesh(TIPOS[tipo].geometria, materialDe(lado, tipo));
    malla.castShadow = true; malla.visible = false; mundo.escena.add(malla);
    return posar({ id: ++serie, lado, tipo, def: TIPOS[tipo], regla: DADOS[tipo], malla, ranura: -1, cara: DADOS[tipo].muestra, menos: 0, e: 1 });
  }
  // Cómo descansa un dado en la mesa: con la cara que le tocó hacia arriba («q» y, a esa postura, la altura de su
  // centro: «y0»). En mi mano, además, va inclinado hacia mí («qMano», «yMano»): en un dado de 20 caras, las caras de
  // alrededor se ven casi tan bien como la de arriba, y así la que cuenta queda de frente y las demás se apartan.
  const HACIA_MI = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), 33 * Math.PI / 180);
  function posar(d) {
    d.q = orientacionFinal(d.def, d.cara); d.y0 = apoyo(d.def, d.q);
    if (d.lado === 'yo') { d.qMano = HACIA_MI.clone().multiply(d.q); d.yMano = apoyo(d.def, d.qMano); }
    return d;
  }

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
  $('vuelta').firstElementChild.insertAdjacentHTML('afterbegin', svgIcono('giro'));
  for (const id of ['misMonedas', 'tiendaMonedas']) $(id).insertAdjacentHTML('beforebegin', svgIcono('moneda'));
  $('otrasOfertas').innerHTML = `${svgIcono('giro')}<span>${svgIcono('moneda')}${OTRAS_OFERTAS}</span>`;
  // Un objeto se dibuja con su dibujo en pixel (el mismo de la tienda del local). Lo que hace, con el nombre de la rival.
  const pix = (o, clase = 'pix') => `<img class="${clase}" src="arte/objetos/obj-${o.n}.png" alt="" draggable="false">`;
  const conNombre = s => s.replace(/la rival/g, IMO.nombre);
  const breveDe = o => conNombre(o.breve);
  // Un dado especial en una tarjeta: su nombre sin «Dado», y sus caras en fila.
  const nombreCorto = d => { const n = d.nombre.replace('Dado ', ''); return n[0].toUpperCase() + n.slice(1); };
  // (del 2 al 10 se enseña «2–10», para que quepa: lo que importa son las letras, los símbolos y las caras vacías)
  const carasDe = d => { const u = [...new Set(d.caras)], n = u.filter(x => typeof x === 'number'); return `${n.length ? `<i class="tramo">${Math.min(...n)}–${Math.max(...n)}</i>` : ''}${u.filter(x => typeof x !== 'number').map(x => `<i${x === VACIO ? ' class="vacia"' : ''}>${marcaHtml(x)}${x === VACIO ? `<small>×${d.caras.filter(y => y === VACIO).length}</small>` : ''}</i>`).join('')}`; };
  // Una ficha de póker dibujada, y su nombre corto («Ficha roja» → «Roja»).
  const dibujoFicha = id => `<span class="dibujo-ficha">${svgFicha(id)}</span>`;
  const nombreFicha = id => { const n = FICHAS[id].nombre.replace('Ficha ', ''); return n[0].toUpperCase() + n.slice(1); };
  // La hoja de reglas casi no tiene frases: cada regla es un dibujo (la carta, el símbolo, el objeto) y tres o cuatro palabras.
  const naipe = (carta, palo) => `<i class="naipe"${palo ? ` style="color:${PALOS[palo].tinta}"` : ''}>${carta}${palo ? svgIcono(PALOS[palo].icono) : ''}</i>`;
  const sello = (marca, fondo = '#FAF6F0', tinta = '#18244f') => `<span class="ficha" style="background:${fondo};color:${tinta}">${marca}</span>`;
  const fila = (marca, texto, extra = '', clase = '') => `<li class="dado${clase ? ' ' + clase : ''}">${marca}<span>${texto}</span>${extra ? `<em>${extra}</em>` : ''}</li>`;
  const EJEMPLO = {
    par: [['K', 'picas'], ['K', 'corazones']], doblePar: [[2, 'picas'], [2, 'corazones'], [9, 'diamantes'], [9, 'treboles']], color: [[2, 'corazones'], [7, 'corazones'], ['Q', 'corazones']],
    escalera: [[9, 'picas'], [10, 'corazones'], ['J', 'diamantes']], trio: [[7, 'picas'], [7, 'corazones'], [7, 'diamantes']], full: [[6, 'picas'], [6, 'corazones'], [6, 'diamantes'], ['A', 'picas'], ['A', 'treboles']],
    escaleraColor: [['Q', 'picas'], ['K', 'picas'], ['A', 'picas']], poker: [[3, 'picas'], [3, 'corazones'], [3, 'diamantes'], [3, 'treboles']],
  };
  const NEGRO = ['#2A1038', '#FF7AC0'];        // los colores del dado negativo
  const precio = n => `${svgIcono('moneda')}${n}`;
  const marcaDeDado = d => sello(d.emblema && !ICONOS[d.emblema] ? d.emblema : marcaHtml(d.icono || d.muestra), d.color.cuerpo, d.color.tinta);
  $('listaDuelo').innerHTML = fila(sello(svgIcono('corazon'), '#EA5BA6', '#fff'), `${IMO.nombre} tiene <b>vida</b>: déjala en cero`) + fila(sello(svgIcono('jugada'), '#fff', '#EA5BA6'), `<b>${TURNOS} jugadas</b> de hasta ${MAX_TIRO} dados`)
    + fila(sello('−', '#F5BE14'), '<b>Daño</b> = tu fuerza − su defensa') + fila(sello('1·5', '#18244f', '#fff'), 'Cada jugada va contra una casilla de su cuadro, en orden');
  $('listaSaco').innerHTML = fila(sello(svgIcono('saco')), `${BARAJA.length} dados de 20 caras; ${MANO} en tu mano`) + fila(sello(svgIcono('vacio'), '#FAF6F0', '#8a93b8'), `Cada dado: 13 cartas y <b>${HUECOS} caras vacías</b>, que no valen nada`)
    + fila(sello(svgIcono('giro')), '<b>Dar la vuelta.</b> Lanza otra vez, en tu mano, los dados que elijas', '×' + VUELTAS) + fila(sello(svgIcono('fuera'), '#fff', '#b0204a'), 'Lo que lanzas <b>no vuelve</b> hasta la otra ronda');
  $('tituloCuadro').textContent = `El cuadro de ${IMO.nombre}`;
  $('listaCuadro').innerHTML = fila(sello('5', '#FFE28A'), '<b>Dado normal.</b> La defiende') + fila(sello(svgIcono('escudo'), '#2FB2E8', '#fff'), '<b>Escudo.</b> Solo le llega la mitad')
    + fila(sello(svgIcono('moneda'), '#FFC928', '#6E4300'), '<b>Dorado.</b> Te da oro si le haces daño') + fila(sello(svgIcono('candado'), ...NEGRO), '<b>Negativo.</b> Altera tu mano; un escudo tuyo lo para')
    + fila(sello('', '#fff', '#1E9450'), '<b>Vacía.</b> Sin defensa: ¡aprovecha!');
  $('listaPartida').innerHTML = fila(sello(RONDAS), `${RONDAS} rondas; cada 3, <b>la jefa</b>`) + fila(sello(svgIcono('moneda'), '#FFC928'), 'Al ganar: oro, premio y tienda');
  $('listaJugadas').innerHTML = [...JUGADAS].reverse().map(j => `<li class="jugada"><span class="ejemplo">${EJEMPLO[j.id].map(([c, palo]) => naipe(c, palo)).join('')}</span><b>${j.nombre}</b><em>${j.id === 'full' ? '×3 y ×2' : '×' + j.por}</em></li>`).join('');
  // La segunda página: dados, caras y fichas. La tercera: los objetos. La cuarta: el premio de los tres, la jefa y el oro.
  $('listaCaras').innerHTML = Object.entries(HABILIDADES_DE_CARA).map(([cara, h]) => fila(sello(svgIcono(cara), '#FAF6F0', h.tinta), `<b>${h.nombre}.</b> ${conNombre(h.corto)}`, precio(TIENDA['cara-' + cara].precio))).join('')
    + fila(sello(svgIcono('hueco'), '#FAF6F0', '#8a93b8'), `Cada una ocupa ${POR_HABILIDAD} caras vacías; en un dado caben ${Math.floor(HUECOS / POR_HABILIDAD)}`);
  $('listaValores').innerHTML = `<li class="valen"><span>${naipe(2)}–${naipe(10)} <b>su número</b></span><span>${naipe('J')}${naipe('Q')}${naipe('K')} <b>= 10</b></span></li>`
    + `<li class="valen"><span>${naipe('A')} <b>= 11</b></span><span><i class="naipe vacia">${svgIcono('vacio')}</i> <b>vacía = 0</b></span></li>`;
  $('listaEspeciales').innerHTML = DADOS_CON_PODER.map(id => fila(marcaDeDado(DADOS[id]), `<b>${nombreCorto(DADOS[id])}.</b> ${conNombre(DADOS[id].corto)}`, precio(TIENDA['dado-' + id].precio))).join('');
  $('listaFichas').innerHTML = Object.entries(FICHAS).map(([id, f]) => `<li class="dado de-ficha">${dibujoFicha(id)}<span><b>${nombreFicha(id)}.</b> ${conNombre(f.breve)}</span><em>${precio(f.precio)}</em></li>`).join('');
  $('listaMejoras').innerHTML = fila(sello(`20${svgIcono('pica', 'icono palito')}`), '<b>Dado de póker.</b> Uno más para tu saco', precio(PRECIO_DE_DADO))
    + fila(sello(svgIcono('corazon'), '#FAF6F0', PALOS.corazones.tinta), '<b>Tinte.</b> Pinta un dado de otro palo', precio(TIENDA['tinte-picas'].precio))
    + fila(sello(svgIcono('tijera')), '<b>Tijera.</b> Saca un dado del saco', precio(TIENDA.tijera.precio)) + fila(sello(svgIcono('giro')), '<b>+1 vuelta</b> en cada ronda', precio(TIENDA.vuelta.precio));
  const filaObjeto = (o, extra = '') => `<li class="dado de-objeto">${pix(o)}<span><b>${o.nombre}.</b> ${breveDe(o)}</span>${extra ? `<em>${extra}</em>` : ''}</li>`;
  const todos = Object.values(OBJETOS), tercio = Math.ceil(todos.length / 3);
  ['objetosA', 'objetosB', 'objetosC'].forEach((id, k) => { $(id).innerHTML = todos.slice(k * tercio, (k + 1) * tercio).map(o => filaObjeto(o, precio(o.precio))).join(''); });
  const QUE_DA = { angel: 'Pone una habilidad en un dado tuyo', johnny: 'Un trato: fichas y oro, o un dado especial y una ficha', diablo: 'Un objeto' };
  const pintarLosTres = () => {
    $('listaTres').innerHTML = Object.entries(PERSONAJES).map(([q, p]) => `<li class="dado de-tres"><span class="retrato">${retrato(q)}</span><span><b>${p.nombre}.</b> Pide ${plural(p.pide, 'dado', 'dados')}. ${QUE_DA[q]}</span></li>`).join('')
      + fila(sello('›', '#fff'), '<b>Paso.</b> No pierdes nada') + fila(sello(MIN_SACO, '#fff', '#b0204a'), `Tu saco nunca baja de ${MIN_SACO} dados`);
  };
  $('listaJefa').innerHTML = fila(sello('×2', '#EA5BA6', '#fff'), 'Hasta 4 dados en cada casilla') + fila(sello(svgIcono('corazon'), '#EA5BA6', '#fff'), 'Mucha más vida')
    + Object.values(OBJETOS_RIVAL).map(o => filaObjeto(o)).join('') + fila(sello(svgIcono('moneda'), '#FFC928'), `Vencerla da ${MONEDAS.porJefa} de oro`) + fila(sello('…', '#fff'), 'La ronda que sigue es más suave');
  $('listaOro').innerHTML = fila(sello('+' + MONEDAS.porRonda, '#FFC928'), 'Por ganar la ronda') + fila(sello('+1', '#FFC928'), '<b>Por cada jugada que sobra</b>')
    + fila(sello(svgIcono('moneda'), '#FFC928', '#6E4300'), `Los dados dorados de ${IMO.nombre}, si le haces daño`) + fila(sello('½', '#fff'), 'Vender un objeto devuelve la mitad')
    + fila(sello(svgIcono('giro')), 'Cambiar lo que ofrece la tienda', precio(OTRAS_OFERTAS));
  // --- el menú de pausa: sonido, pantalla completa, reglas y salir. Al pie quedan los botones de la prueba técnica
  //     (calidad, rival de medidas y aspecto de la mesa), pequeños, para que no estorben ---
  $('pausa').innerHTML = svgIcono('pausa');
  $('pausa').addEventListener('click', () => { pintarAjustes(); $('menuPausa').hidden = false; son('abrir'); });
  $('seguir').addEventListener('click', () => { $('menuPausa').hidden = true; son('cerrar'); });
  $('salir').addEventListener('click', () => { $('menuPausa').hidden = true; salirAlMenu(); });
  // La hoja de reglas tiene cuatro páginas: cómo se juega; dados, caras y fichas; los objetos; y el premio, la jefa y el oro.
  const HOJAS = ['reglas1', 'reglas2', 'reglas3', 'reglas4'], SIGUE = ['Dados y fichas ›', 'Objetos ›', 'Premio y jefa ›', '‹ Cómo se juega'];
  let hoja = 0;
  const hojaDeReglas = n => { hoja = n; HOJAS.forEach((id, i) => { $(id).hidden = i !== n; }); $('otraHoja').textContent = SIGUE[n]; };
  for (const id of ['como', 'comoInicio', 'reglasPausa']) $(id).addEventListener('click', () => { pintarLosTres(); hojaDeReglas(0); $('reglas').hidden = false; son('abrir'); });
  $('otraHoja').addEventListener('click', () => { hojaDeReglas((hoja + 1) % HOJAS.length); son('hoja'); });
  $('cerrarReglas').addEventListener('click', () => { $('reglas').hidden = true; son('cerrar'); });

  // --- música, sonidos, animaciones rápidas y pantalla completa: los mismos botones redondos en la portada y en la pausa ---
  const puedeCompleta = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  const enCompleta = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  try { agil = localStorage.getItem('dados-agil') === '1'; } catch (e) {}
  ponerVelocidad();
  for (const c of document.querySelectorAll('[data-ajustes]')) {
    c.innerHTML = [['musica', 'musica', 'Música'], ['efectos', 'sonido', 'Sonidos'], ['agil', 'rapido', 'Animaciones rápidas'], ['completa', 'completa', 'Pantalla completa']]
      .map(([que, icono, nombre]) => `<button class="interruptor" type="button" data-que="${que}" aria-label="${nombre}" title="${nombre}">${svgIcono(icono)}</button>`).join('');
  }
  function pintarAjustes() {
    for (const b of document.querySelectorAll('.interruptor')) b.setAttribute('aria-pressed', String(b.dataset.que === 'musica' ? sonido.conMusica() : b.dataset.que === 'efectos' ? sonido.conEfectos() : b.dataset.que === 'agil' ? agil : enCompleta()));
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
    else if (b.dataset.que === 'agil') { agil = !agil; ponerVelocidad(); try { localStorage.setItem('dados-agil', agil ? '1' : '0'); } catch (err) {} if (agil) avisar('Animaciones rápidas. También puedes tocar la mesa para apurar una jugada.', 3200); }
    else pantallaCompleta();
    pintarAjustes();
  });
  for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => pintarAjustes());
  pintarAjustes();

  // --- lo que se guarda en el teléfono: la partida a medias (para «Continuar»), el récord y la colección. Si el
  //     teléfono no deja guardar (hay navegadores que no), el juego sigue igual: solo que no recuerda ---
  const guardado = {
    leer(clave) { try { return JSON.parse(localStorage.getItem(clave) || 'null'); } catch (e) { return null; } },
    poner(clave, v) { try { if (v === null) localStorage.removeItem(clave); else localStorage.setItem(clave, JSON.stringify(v)); } catch (e) {} },
  };
  const PARTIDA = 'dados-partida', RECORD = 'dados-record-d20';      // el récord es de estas reglas: el de las reglas anteriores (otra clave) ya no cuenta
  const coleccion = crearColeccion();
  // Una partida guardada solo sirve si está entera y es de esta versión del juego.
  function partidaGuardada() {
    const g = guardado.leer(PARTIDA), c = g && g.corrida;
    const bien = g && g.v === 6 && c && c.ronda >= 1 && c.ronda <= RONDAS && Array.isArray(c.dados) && c.dados.length >= MANO && Array.isArray(c.objetos) && c.objetos.every(o => OBJETOS[o]) && Array.isArray(c.fichas) && c.fichas.every(f => FICHAS[f]) && c.mano === MANO && c.vueltas >= VUELTAS
      && c.dados.every(d => d && DADOS[d.base] && Array.isArray(d.caras) && d.caras.length === DADOS[d.base].caras.length) && ['ronda', 'premio', 'tienda'].includes(g.donde);
    return bien ? g : null;
  }

  // --- cosas de la pantalla que siguen a un punto de la mesa ---
  // La línea de juego: mis dados caen a la izquierda del centro; los dados de la casilla de la rival que toca en esta
  // jugada bajan a la derecha; y en medio, EL CHOQUE: mi fuerza (lo que vale mi jugada) y, a su lado, su defensa.
  // Detrás queda su cuadro. En pantallas menos anchas los dados se juntan un poco para que quepan 5 por lado.
  const FILA = -0.5;
  const PRIMERO = 0.32, paso = () => Math.max(0.224, Math.min(0.235, (mundo.mitadVisible(0.22, FILA) - 0.13 - PRIMERO) / 4));
  // A qué tamaño quedan los dados en la línea de juego: un poco más pequeños que en su medida natural, para que no
  // tapen el cuadro de la rival (que con la jefa ocupa dos filas, la de delante muy cerca).
  const EN_LINEA = { cubo: 0.82, d20: 0.76 }, enLinea = d => EN_LINEA[d.regla.forma] || 0.82;
  const ANCLA = { x: -0.12, y: 0.08, z: FILA }, ANCLA_SUYA = { x: 0.12, y: 0.08, z: FILA };      // mi fuerza y su defensa: en medio de la línea de juego, un poco levantadas (para no tapar las fichas de mi mano)
  const marcas = { totalYo: null, totalRival: null, detalleYo: ANCLA, choque: null, dedoMano: null };
  const etiquetas = [];                        // lo que vale cada dado lanzado, las fichas de los dados de mi mano y la etiqueta de cada casilla de la rival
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
  const tiros = [], movs = [], giros = [];
  const soltar = malla => { for (const lista of [movs, giros]) for (let i = lista.length - 1; i >= 0; i--) if (lista[i].malla === malla) lista.splice(i, 1); };
  // «fin»: lo que se hace al llegar (si antes se suelta el dado para otra cosa, ya no se hace). «retraso»: cuánto espera para
  // salir (ms). «arco»: cuánto se levanta a mitad de camino (para pasar por encima de los otros dados, no a través).
  function mover(malla, a, dur = 0.25, escala = malla.scale.x, fin = null, retraso = 0, arco = 0) {
    soltar(malla);
    movs.push({ malla, de: malla.position.clone(), a: new T.Vector3(a.x, a.y, a.z), e0: malla.scale.x, e1: escala, t0: performance.now() + retraso / VEL, dur: dur * 1000, fin, arco });
  }
  // Un dado gira despacio hasta quedar en la postura «q» (sin moverse de su sitio).
  function girar(malla, q, ms = 170) {
    for (let i = giros.length - 1; i >= 0; i--) if (giros[i].malla === malla) giros.splice(i, 1);
    giros.push({ malla, de: malla.quaternion.clone(), a: q.clone(), t0: performance.now(), dur: ms });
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
    for (let i = giros.length - 1; i >= 0; i--) {
      const g = giros[i], s = Math.min(1, Math.max(0, (ahora - g.t0) * VEL / g.dur));
      g.malla.quaternion.copy(g.de).slerp(g.a, s * s * (3 - 2 * s));
      if (s >= 1) giros.splice(i, 1);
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
  // st: cómo va la ronda. «jugadas»: las que me quedan (de «tope»); «hechas»: las que ya hice (la casilla de ahora es
  // la número «hechas»); «roja»: gasté una ficha roja para esta jugada; «usados»: mis objetos de una vez por ronda que ya gasté; «fichaElegida»: la ficha que toqué una vez (falta
  // tocarla otra para usarla); «cuenta»: lo que llevo hecho en la ronda (para el resumen).
  const st = { fase: 'espera', turno: 0, partidas: 0, jugadas: 0, tope: 0, hechas: 0, roja: false, usados: {}, sigue: false, fichaElegida: -1, cuenta: null, resultado: null };
  const J = { yo: null };
  // El cuadro de la rival: el de las reglas («q»), sus objetos, sus dados dibujados, el sitio de cada casilla, el
  // tamaño de sus dados, los que bajaron a la línea de juego en esta jugada y la vida que se ve en su barra (la de
  // las reglas baja en el acto; la que se ve, cuando llega el golpe).
  const M = { q: null, objetos: [], vistos: 0, gastados: {}, dados: [], casillas: [], placas: [], e: 0.6, enLinea: [], vidaVista: 0, defensaVista: null, cerca: false };
  const sel = new Set();                       // los dados de mi mano que elegí, en el orden en que los toqué
  const historia = [];                         // todo lo que pasó en la ronda (lo revisan las pruebas automáticas)
  let enMesa = [], creados = [], conGuia = true, resolverAccion = null, tAyuda = 0;
  const enMano = () => J.yo.mano.filter(Boolean);
  const tengo = id => corrida.objetos.includes(id);
  const guiando = () => conGuia && corrida.ronda === 1 && st.hechas < 2;      // la guía, solo en las dos primeras jugadas de la primera partida
  const accion = () => new Promise(r => { resolverAccion = r; });       // espera a que toque un botón
  const responder = que => { if (resolverAccion) { const r = resolverAccion; resolverAccion = null; r(que); } };
  // Lo que se dice de un dado de mi mano al tocarlo: casi nada. Un número se explica solo; de una cara de habilidad o de
  // un dado especial, cuatro o cinco palabras (Edgar pidió poco texto).
  const textoDe = d => conNombre(d.candado ? 'Con candado: no se puede lanzar en esta jugada' : d.cara === VACIO ? 'Cara vacía: no vale nada. Dale la vuelta' : HABILIDADES_DE_CARA[d.cara] ? `${HABILIDADES_DE_CARA[d.cara].nombre}: ${HABILIDADES_DE_CARA[d.cara].corto.toLowerCase()}`
    : d.regla.carta ? '' : d.regla.breve ? `${nombreCorto(d.regla)}: ${d.regla.breve.toLowerCase()}` : '');
  // Lo que las reglas necesitan saber de mi jugada: mis objetos, lo que copiaría un espejo (el dado más alto que le
  // queda a la rival en su cuadro), si es la primera de la ronda y si gasté una ficha roja para ella.
  const contexto = () => ({ objetos: corrida.objetos, copia: M.q ? masAltoDeCuadro(M.q, st.hechas) : 0, primera: st.hechas === 0, roja: st.roja });
  const datosDe = grupo => grupo.map(d => ({ tipo: d.tipo, cara: d.cara }));
  // Dónde descansa cada dado de mi mano. Hasta 5 dados van a su medida; con más (la mano es de 7, y de 8 con el Bolso
  // de otra dimensión) se juntan y se encogen para caber en la misma bandeja.
  // Lo que ocupa mi mano de lado a lado. En pantallas menos anchas (16:9) se junta un poco, para no quedar debajo de los
  // letreros de las esquinas (mis jugadas, a la izquierda, y el botón de lanzar, a la derecha). Se mide al empezar la ronda.
  let anchoMano = 1.3;
  const medirMano = () => { anchoMano = Math.max(1, Math.min(1.3, 2 * mundo.mitadVisible(0.1, MESA.filaMano) * 0.52 - 0.27)); };
  const formaMano = n => ({ paso: n <= 1 ? 0 : Math.min(MESA.pasoMano, anchoMano / (n - 1)), e: n <= MESA.mano ? 1 : [0.88, 0.78, 0.68, 0.62][Math.min(3, n - MESA.mano - 1)] });
  const hueco = i => { const n = J.yo ? J.yo.mano.length : MANO, f = formaMano(n); return { x: (i - (n - 1) / 2) * f.paso, z: MESA.filaMano, e: f.e }; };

  // --- lo que se ve: mis jugadas, mi saco, mis vueltas, mi oro, los objetos, las fichas, los botones y las flechas de la guía ---
  function pintarEstado() {
    const el = $('misJugadas'), antes = [...el.children].filter(c => !c.classList.contains('gastada')).length;
    el.innerHTML = Array.from({ length: st.tope }, (_, i) => `<i${i < st.jugadas ? '' : ' class="gastada"'}>${svgIcono('jugada')}</i>`).join('');
    if (antes > st.jugadas && el.children[st.jugadas] && st.hechas > 0) el.children[st.jugadas].classList.add('rompe');      // la jugada que se acaba de gastar
    el.setAttribute('aria-label', `Te quedan ${plural(st.jugadas, 'jugada', 'jugadas')}`);
    pintarSaco();
    $('misVueltas').textContent = J.yo.vueltas;
    $('misMonedas').textContent = corrida.monedas;
  }
  // El saco: los dados que quedan dentro (los que todavía pueden llegar a mi mano en esta ronda). Lo lanzado no
  // vuelve hasta la ronda siguiente. Cuando quedan pocos, se pone rojo; cuando cambia, late.
  function pintarSaco() {
    const n = String(J.yo.saco.length);
    $('sacoYo').classList.toggle('poco', J.yo.saco.length <= 2);
    if ($('miSaco').textContent !== n) { $('miSaco').textContent = n; if (st.turno > 0) latir('sacoYo'); }
  }
  $('sacoYo').addEventListener('click', () => { if (J.yo) ayuda(`Quedan ${plural(J.yo.saco.length, 'dado', 'dados')} en tu saco. Lo que lanzas vuelve en la próxima ronda (${J.yo.usados.length} fuera)`); });
  // Dónde está mi saco: detrás de su letrero. Los dados salen de ahí al llegar a la mano.
  function saco3D() {
    const r = $('sacoYo').getBoundingClientRect(), c = pantalla.aLocal(r.left + r.width / 2, r.top + r.height / 2);
    return mundo.alFondoDe(c.x, c.y, 0, 0.1, MESA.filaMano);
  }
  const EN_SACO = 0.22;                        // lo pequeño que se ve un dado al salir del saco
  // Un dado usado se va de la mesa (no vuelve al saco hasta la otra ronda): sale deslizándose por la izquierda.
  function seVa(d, retraso = 0) {
    const p = d.malla.position;
    mover(d.malla, { x: -(mundo.mitadVisible(0.1, p.z) + 0.35), y: 0.12, z: p.z + 0.04 }, 0.42, d.malla.scale.x * 0.7, () => { d.malla.visible = false; }, retraso, 0.1);
  }
  // Un dado que desaparece donde está (uno de la rival que ya pasó): se encoge.
  function esfumar(d, retraso = 0) { const p = d.malla.position; mover(d.malla, { x: p.x, y: p.y + 0.12, z: p.z }, 0.3, 0.01, () => { d.malla.visible = false; }, retraso); }
  // Un dado de mi mano sale de ella (lo lancé, se gastó o me lo quitaron): deja libre su sitio.
  function sacarDeMano(d) {
    if (d.ranura >= 0 && J.yo.mano[d.ranura] === d) { J.yo.mano[d.ranura] = null; mundo.marcarRanura(d.ranura, false); }
    sinFicha(d); d.candado = false; d.elegido = false; d.ranura = -1; sel.delete(d);
  }

  // MIS OBJETOS van sobre el botón de lanzar, y encima de ellos MIS FICHAS; los de la jefa, junto a su nombre.
  // Cada objeto es su dibujo en pixel: se toca para saber lo que hace (y la Señorita mochi, para usarla).
  function pintarObjetos() {
    $('misObjetos').innerHTML = corrida.objetos.map(id => {
      const o = OBJETOS[id], clases = ['objeto', o.activo && !st.usados[id] && st.fase === 'elige' ? 'listo' : '', st.usados[id] ? 'gastado' : ''].filter(Boolean).join(' ');
      return `<button class="${clases}" type="button" data-id="${id}" aria-label="${o.nombre}: ${breveDe(o)}">${pix(o)}</button>`;
    }).join('');
    $('misObjetos').hidden = !corrida.objetos.length;
    $('susObjetos').innerHTML = M.objetos.slice(0, M.vistos).map(id => { const o = OBJETOS_RIVAL[id]; return `<button class="objeto${M.gastados[id] ? ' gastado' : ''}" type="button" data-id="${id}" aria-label="${o.nombre}: ${breveDe(o)}">${pix(o)}</button>`; }).join('');
    $('susObjetos').hidden = !M.vistos;
    pintarMisFichas();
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
    if (id === 'mochi' && !st.usados.mochi && st.fase === 'elige') {
      const no = noCambia('Señorita mochi');
      if (!no) responder('mochi'); else { ayuda(no); son('soltar'); }
      return;
    }
    ayuda(`${o.nombre}: ${breveDe(o)}`);
  });
  $('susObjetos').addEventListener('click', e => {
    const b = e.target.closest('.objeto');
    if (b) { const o = OBJETOS_RIVAL[b.dataset.id]; ayuda(`${o.nombre}: ${breveDe(o)}`); }
  });
  // MIS FICHAS: se toca una vez para ver lo que hace (se levanta y dice «Usar») y otra vez para usarla.
  function pintarMisFichas() {
    const el = $('misFichas');
    if (st.fichaElegida >= corrida.fichas.length) st.fichaElegida = -1;
    el.innerHTML = corrida.fichas.map((f, i) => `<button class="una-ficha${st.fichaElegida === i ? ' elegida' : ''}${st.fase === 'elige' ? '' : ' apagada'}" type="button" data-i="${i}" data-ficha="${f}" aria-label="${FICHAS[f].nombre}: ${conNombre(FICHAS[f].breve)}">${svgFicha(f)}</button>`).join('');
    el.hidden = !corrida.fichas.length;
  }
  // La ficha rosa y la Señorita mochi hacen que UN dado de mi mano muestre su cara más alta (la A; en el dado electro,
  // el rayo). Por qué no se puede ahora ('' si se puede): hay que elegir un solo dado, y que le sirva de algo.
  function noCambia(quien) {
    if (sel.size !== 1) return `${quien}: elige un solo dado de tu mano`;
    const d = [...sel][0], alta = caraAlta(d.regla.caras);
    return alta === null ? `${quien}: ese dado no tiene cartas` : d.cara === alta ? `${quien}: ese dado ya muestra su cara más alta` : '';
  }
  // Por qué no se puede usar ahora una ficha ('' si se puede).
  function noSePuede(f) {
    if (f === 'roja') return st.roja ? 'Ya hay una ficha roja en esta jugada' : '';
    if (f === 'rosa') return noCambia('Ficha rosa');
    if (f === 'verde') return J.yo.usados.length ? '' : 'Ficha verde: todavía no has usado ningún dado';
    if (f === 'negra') return M.enLinea.some(x => !x.ido && (x.d.clase === 'normal' || x.d.clase === 'escudo')) ? '' : 'Ficha negra: en esta casilla no hay nada que romper';
    return '';
  }
  $('misFichas').addEventListener('click', e => {
    const b = e.target.closest('.una-ficha');
    if (!b || !J.yo) return;
    const i = +b.dataset.i, f = corrida.fichas[i], texto = `${FICHAS[f].nombre}: ${conNombre(FICHAS[f].breve).toLowerCase()}`;
    if (st.fase !== 'elige') { ayuda(texto); return; }
    if (st.fichaElegida !== i) { st.fichaElegida = i; son('elegir'); ayuda(texto); pintarMisFichas(); return; }
    const no = noSePuede(f);
    if (no) { ayuda(no); son('soltar'); return; }
    st.fichaElegida = -1; responder('ficha:' + i);
  });

  function senalar(donde) {                    // las flechas de la guía: a mi mano o al botón de lanzar
    $('dedo').hidden = !(donde === 'boton' && guiando());
    const d = donde === 'mano' && guiando() ? enMano()[0] : null;
    $('dedoMano').hidden = !d;
    if (d) { marcas.dedoMano = { x: hueco(d.ranura).x, y: 0.42, z: MESA.filaMano }; colocar(); }
  }
  // Lo que haría mi jugada de ahora contra la casilla que toca, sin lanzar nada: lo que vale y el daño que haría.
  // «duda»: un trébol va a relanzar mis caras vacías, así que la cuenta puede cambiar.
  function previsto() {
    const g = [...sel];
    if (st.fase !== 'elige' || !M.q || !g.length || g.length > MAX_TIRO || g.some(d => d.candado)) return null;
    const cuenta = cuentaDeJugada(datosDe(g), contexto()), duda = aRelanzar(g.map(d => d.cara)).length > 0;
    return { cuenta, duda, p: preverGolpe(M.q, st.hechas, cuenta, { objetos: corrida.objetos }) };
  }
  const NOMBRE_CORTO = { escaleraColor: 'Esc. color' };
  function pintarBoton() {
    const n = sel.size, eligiendo = st.fase === 'elige', g = [...sel], candado = g.some(d => d.candado);
    let texto = '¡Dados al aire!', activo = false, bajo = '';
    if (eligiendo) {
      activo = n > 0 && n <= MAX_TIRO && !candado;
      texto = !n ? (enMano().length ? 'Elige tus dados' : 'Sin dados') : n > MAX_TIRO ? `Lanza hasta ${MAX_TIRO}` : candado ? 'Ese dado tiene candado' : `Lanzar ${plural(n, 'dado', 'dados')}`;
    }
    const p = eligiendo && activo ? previsto() : null;
    if (p) {
      // debajo, la jugada que arman los dados elegidos y su fuerza: así se ve al tocar si hay par, trío o escalera.
      // Lo que relance un trébol todavía no se sabe: se avisa con «?». El daño se ve en la barra de vida, con rayas.
      const c = p.cuenta, por = c.jugada ? Math.max(...Object.values(c.jugada.veces)) : 0;
      bajo = `${c.jugada ? `${c.jugada.nombre} ×${por} · ` : ''}fuerza ${c.total}${p.duda ? '?' : ''}`;
      if (p.p.vencida && !p.duda) texto = '¡Remata!';
    }
    else if (st.fase === 'gira') texto = 'Dando la vuelta…';
    else if (st.fase === 'roba') texto = 'Llegan dados…';
    else if (st.fase === 'imo') texto = `Juega ${IMO.nombre}…`;
    else if (st.fase === 'fin') texto = st.sigue ? '¡Ronda ganada!' : 'Fin de la partida';
    $('lanzar').textContent = texto; $('lanzar').disabled = !activo;
    if (bajo) {
      // en las pantallas menos anchas el combo de nombre más largo se escribe corto, para que el botón no tape la mano
      const s = document.createElement('small'), largo = p.cuenta.jugada && NOMBRE_CORTO[p.cuenta.jugada.id] ? p.cuenta.jugada.nombre : null;
      if (largo) {
        const a = document.createElement('span'), b = document.createElement('span');
        a.className = 'largo'; a.textContent = largo; b.className = 'corto'; b.textContent = NOMBRE_CORTO[p.cuenta.jugada.id];
        s.append(a, b, bajo.slice(largo.length));
      } else s.textContent = bajo;
      $('lanzar').append(s);
    }
    // dar la vuelta: los dados elegidos se lanzan otra vez en la mano. Si no hay ninguno elegido y en la mano hay caras
    // vacías, el botón late para avisar: al tocarlo, las elige todas de una vez.
    const gira = eligiendo && J.yo.vueltas > 0 && (n > 0 || vaciasEnMano().length > 0);
    $('vuelta').disabled = !gira; $('vuelta').classList.toggle('listo', gira && n > 0); $('vuelta').classList.toggle('pide', gira && !n);
    pintarVida(p ? p.p.dano : 0);
  }
  const vaciasEnMano = () => (J.yo ? enMano().filter(d => d.cara === VACIO) : []);
  function ayuda(texto) {                      // la nota de la izquierda: una línea corta con lo que hace un dado, una cara o un objeto
    const el = $('ayudaDado');
    clearTimeout(tAyuda);
    if (!texto) { el.hidden = true; return; }
    el.textContent = texto; el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    tAyuda = setTimeout(() => { el.hidden = true; }, 3600);
  }
  // LA VIDA de la rival: su barra y su número. «plan»: lo que le quitaría la jugada que tengo elegida (se ve con rayas).
  function pintarVida(plan = 0) {
    const q = M.q;
    if (!q) return;
    const v = Math.max(0, M.vidaVista), max = q.vidaMax, quita = Math.min(v, Math.max(0, plan));
    $('vidaQueda').style.transform = $('vidaGolpe').style.transform = `scaleX(${Math.min(1, v / max)})`;
    Object.assign($('vidaPlan').style, { left: (v - quita) / max * 100 + '%', width: quita / max * 100 + '%' });
    $('vidaNumero').innerHTML = quita ? `${v}<small> −${quita}</small>` : String(v);
    $('vidaRival').classList.toggle('baja', v > 0 && v <= max * 0.3);
    $('vidaRival').setAttribute('aria-label', `Vida de ${IMO.nombre}: ${v} de ${max}`);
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
  // Rayos que estallan detrás de algo (la fuerza que se duplica, un dado que se rompe).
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
  // MI FUERZA: lo que vale mi jugada, en medio de la línea de juego. Sube con cada dado que suma, y baja cuando choca
  // con la defensa de la rival (lo que queda es el daño). Cada vez que cambia, da un golpe.
  function ponerFuerza(n, golpe = 1.25) {
    const el = $('totalYo'), recien = el.hidden, k = 1 + Math.min(0.12, n / 1500);
    marcas.totalYo = ANCLA;
    el.textContent = n; el.hidden = false; el.style.setProperty('--k', k);
    colocar();
    if (!calma) el.animate([{ transform: `translate(-50%, -50%) scale(${recien ? 0.3 : k * golpe})` }, { transform: `translate(-50%, -50%) scale(${k})` }], { duration: dura(recien ? 300 : 280), easing: 'cubic-bezier(.3, 1.7, .5, 1)' });
  }
  const fuerzaVista = () => ($('totalYo').hidden ? null : +$('totalYo').textContent);
  function quitarFuerza() { $('totalYo').hidden = true; $('totalYo').classList.remove('doble', 'dano', 'cero'); marcas.totalYo = null; pintarDetalle(''); }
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
    d.etiqueta = { el, p: { x: d.malla.position.x, y: d.malla.position.y + (d.def.radio * 0.66 + 0.02) * d.e, z: d.malla.position.z } };
    etiquetas.push(d.etiqueta); colocar();
  }
  // LA ETIQUETA de un dado de mi mano, encima de él: lo que muestra (con el color y el símbolo de su palo) y lo que le
  // pasa: «×3» = es el que triplica el Calculabot; un candado = no se puede lanzar en esta jugada.
  function ficha(d) {
    if (d.ranura < 0) return;
    if (!d.ficha) { const el = document.createElement('div'); $('ui').appendChild(el); d.ficha = { el, p: { x: 0, y: 0, z: 0 } }; etiquetas.push(d.ficha); }
    // (una cara vacía enseña su aro de trazos y, pequeño, el palo del dado: para saber a cuál conviene dar la vuelta)
    const vacia = d.cara === VACIO, h = hueco(d.ranura), palo = infoDePalo(vacia ? d.regla.palo || (d.regla.neon ? NEON : null) : paloDe(d.tipo, d.cara)), hab = HABILIDADES_DE_CARA[d.cara];
    d.ficha.el.className = 'valor de-mano' + (vacia ? ' vacia' : '') + (d.candado ? ' con-candado' : '') + (d.elegido ? ' elegida' : '');
    d.ficha.el.style.color = palo ? palo.tinta : hab ? hab.tinta : '';
    d.ficha.el.innerHTML = `${marcaHtml(d.cara)}${palo ? svgIcono(palo.icono) : ''}${d.triple ? `<i class="x3">×${CALCULABOT}</i>` : ''}${d.candado ? `<i class="cerrado">${svgIcono('candado')}</i>` : ''}`;
    d.ficha.p = { x: h.x, y: (d.yMano + d.def.radio * 0.62 + (d.elegido ? 0.06 : 0)) * h.e + 0.03, z: h.z };      // (el dado va inclinado: su punta de arriba no es la cara que cuenta, y la etiqueta puede taparla un poco)
  }
  function sinFicha(d) { if (d.ficha) { quitarEtiqueta(d.ficha); d.ficha = null; } d.triple = false; }
  function pintarFichas() { for (const d of enMano()) ficha(d); colocar(); }
  // Se recoge la jugada: mis dados lanzados se van de la mesa (no vuelven al saco hasta la otra ronda) y los dados de
  // la casilla que ya pasó desaparecen.
  function limpiarMesa() {
    let van = 0;
    for (const d of enMesa) { quitarEtiqueta(d.etiqueta); d.etiqueta = null; if (!J.yo.usados.includes(d)) J.yo.usados.push(d); seVa(d, van++ * 45); }
    enMesa = [];
    for (const x of M.enLinea) { quitarEtiqueta(x.etiqueta); x.etiqueta = null; if (!x.ido) { x.ido = true; esfumar(x, van++ * 30); } }
    M.enLinea = [];
    $('choque').hidden = true; marcas.choque = null;
    quitarFuerza(); quitarDefensa();
  }

  // --- mi mano: cada dado ya muestra lo que vale ---
  function alHueco(d, i, tarda) {
    const h = hueco(i), y = d.yMano * h.e;
    J.yo.mano[i] = d; d.ranura = i; d.elegido = false; d.e = h.e;
    soltar(d.malla);
    for (let k = tiros.length - 1; k >= 0; k--) if (tiros[k].malla === d.malla) tiros.splice(k, 1);      // por si todavía se estaba recogiendo de la mesa
    d.malla.quaternion.copy(d.qMano);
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
    nuevos.forEach(([d, i], k) => { d.cara = caras[k]; d.candado = false; posar(d); alHueco(d, i, 0.3 + k * 0.05); });
    return nuevos.map(([d]) => d);
  }
  // La ficha verde: todo lo usado vuelve al saco, barajado.
  function volverAlSaco() { const j = J.yo; if (j.usados.length) { j.saco = mezclar([...j.saco, ...j.usados]); j.usados = []; } }      // ← lo baraja el servidor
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
      mover(d.malla, { x: h.x, y: (d.yMano + (si ? 0.075 : 0)) * h.e, z: h.z }, 0.14, h.e * (si ? 1.12 : 1));
      ficha(d);
    });
    marcarTriple(); colocar();
  }
  function alternar(d) {
    if (!d || st.fase !== 'elige') return;
    if (sel.has(d)) sel.delete(d); else sel.add(d);
    son(sel.has(d) ? 'elegir' : 'soltar');
    ayuda(sel.has(d) ? textoDe(d) : '');       // se pueden elegir todos para darles la vuelta, pero se lanzan 5 como mucho (lo dice el botón)
    pintarSeleccion(); pintarBoton();
    senalar(!sel.size ? 'mano' : 'boton');
  }
  // Tocar un dado de la rival (en su cuadro o ya en la línea de juego): da un salto y dice lo que es.
  const DICE_NEGATIVO = { candado: 'Candado: en esa jugada, un dado tuyo no se podrá lanzar', bajar: 'Flecha: tu dado más alto bajará a su carta más baja', fuera: 'Equis: un dado saldrá de tu mano' };
  function tocarSuyo(x) {
    const d = x.d, c = cuentaDeCasilla(M.q, x.c);
    latirDado(x, 1.25, 260); son('elegir');
    ayuda(d.clase === 'escudo' ? 'Escudo: en esa jugada solo le llega la mitad del daño' : d.clase === 'dorado' ? `Dado dorado: +${d.cara} de oro si le haces daño en esa jugada`
      : d.clase === 'negativo' ? `${DICE_NEGATIVO[d.cara]}. Un escudo en tu mano lo para` : `Casilla ${x.c + 1}: defensa ${c.total}${c.jugada ? ` (${c.jugada.nombre.toLowerCase()})` : ''}`);
  }
  // Tocar la mesa: un dado de mi mano, para elegirlo; un dado de la rival, para saber lo que es. Mientras corre una
  // animación, tocar la mesa la apura (hasta que me vuelve a tocar elegir).
  const CORRIENDO = ['lanzando', 'cuenta', 'imo', 'roba', 'gira'];
  $('juego').addEventListener('pointerdown', e => {
    if (!J.yo || e.target.closest('button, .fin, .portada')) return;
    if (CORRIENDO.includes(st.fase)) { if (!apurado) { apurado = true; ponerVelocidad(); } return; }
    const p = pantalla.aLocal(e.clientX, e.clientY);
    let mio = null, min = pantalla.est.h * 0.075;
    for (const d of enMano()) {
      const h = hueco(d.ranura), s = mundo.aPantalla(h.x, d.yMano * h.e, h.z), dist = Math.hypot(s.x - p.x, (s.y - p.y) * 0.7);      // el dedo acierta también un poco por encima y por debajo del dado
      if (dist < min) { min = dist; mio = d; }
    }
    if (mio) { if (st.fase === 'elige') alternar(mio); else ayuda(textoDe(mio)); return; }
    if (!M.q) return;
    let suyo = null; min = pantalla.est.h * 0.06;
    for (const x of M.dados) {
      if (x.ido || !x.malla.visible) continue;
      const m = x.malla.position, s = mundo.aPantalla(m.x, m.y, m.z), dist = Math.hypot(s.x - p.x, s.y - p.y);
      if (dist < min) { min = dist; suyo = x; }
    }
    if (suyo) tocarSuyo(suyo);
  });
  $('lanzar').addEventListener('click', () => { if (st.fase === 'elige' && sel.size && sel.size <= MAX_TIRO && ![...sel].some(d => d.candado)) responder('lanzar'); });
  // «Dar la vuelta»: con dados elegidos, les da la vuelta. Sin ninguno, elige de una vez todas las caras vacías de mi
  // mano (y con otro toque les da la vuelta).
  $('vuelta').addEventListener('click', () => {
    if (st.fase !== 'elige' || !J.yo || J.yo.vueltas < 1) return;
    if (sel.size) { responder('vuelta'); return; }
    const vacias = vaciasEnMano();
    if (!vacias.length) return;
    for (const d of vacias) sel.add(d);
    son('elegir'); ayuda('Tus caras vacías: toca otra vez para darles la vuelta'); pintarSeleccion(); pintarBoton(); senalar(null);
  });

  // --- LOS DADOS SE VOLTEAN EN LA MANO: se levantan, giran en el aire y caen en su sitio mostrando otra cara. Aquí
  //     solo se anima: lo que muestra cada uno al caer («caras») ya viene decidido ---
  async function voltear(grupo, caras) {
    son('girar');
    for (const d of grupo) { const h = hueco(d.ranura); sinFicha(d); mover(d.malla, { x: h.x, y: (d.yMano + 0.3) * h.e, z: h.z + 0.17 }, 0.2); }
    await espera(230);
    const ahora = performance.now();
    await Promise.all(grupo.map((d, i) => {
      const h = hueco(d.ranura), p = d.malla.position;
      d.cara = caras[i]; posar(d);
      return tirar(d, { desde: { x: p.x, z: p.z }, hasta: { x: h.x, z: h.z }, alto0: 0.3, arco: 0.06, cuando: ahora + i * 60 / VEL, e: h.e, giroInicial: d.malla.quaternion.clone() });
    }));
    for (const d of grupo) { alzar(d); ficha(d); }
    await espera(190);
  }
  // Un dado que acaba de caer plano en su hueco de mi mano se inclina hacia mí, como los demás.
  function alzar(d) { const h = hueco(d.ranura); mover(d.malla, { x: h.x, y: d.yMano * h.e, z: h.z }, 0.17, h.e); girar(d.malla, d.qMano, 170); }
  // --- DAR LA VUELTA (Edgar: «ya no hay descarte de dados, solo dar la vuelta y jugar»): los dados elegidos se lanzan
  //     otra vez ahí mismo, en la mano, y cambia lo que muestran. Gasta 1 vuelta, sean 1 o 7 dados ---
  async function darLaVuelta() {
    const grupo = [...sel].sort((a, b) => a.ranura - b.ranura), fase = st.fase, antes = grupo.map(d => d.cara);
    if (!grupo.length || J.yo.vueltas < 1) return;
    J.yo.vueltas--; st.cuenta.vueltas++; st.fase = 'gira'; sel.clear(); pintarSeleccion(); pintarBoton(); pintarEstado(); pintarObjetos(); senalar(null); ayuda('');
    latir('vuelta');
    const caras = sortear(grupo.map(d => d.tipo), unaVez('giro') && st.partidas === 1 ? guion.giro : null);     // ← el servidor decide
    historia.push({ turno: st.turno, que: 'vuelta', ids: grupo.map(d => d.id), tipos: grupo.map(d => d.tipo), antes, despues: caras, quedan: J.yo.vueltas });
    await voltear(grupo, caras);
    st.fase = fase; pintarSeleccion(); pintarBoton(); pintarObjetos(); senalar('mano');
  }
  // --- LA CARA MÁS ALTA (la ficha rosa y la Señorita mochi): el dado elegido se voltea y queda mostrando su cara más
  //     alta (la A; en el dado electro, el rayo). Aquí no se sortea nada ---
  async function mostrarAlta(porQue) {
    const d = [...sel][0], fase = st.fase, alta = d ? caraAlta(d.regla.caras) : null;
    if (!d || alta === null || d.cara === alta) return;
    const antes = d.cara;
    st.fase = 'gira'; sel.clear(); pintarSeleccion(); pintarBoton(); pintarObjetos(); senalar(null); ayuda('');
    historia.push({ turno: st.turno, que: 'alta', porQue, id: d.id, tipo: d.tipo, antes, despues: alta });
    await voltear([d], [alta]);
    const h = hueco(d.ranura);
    rayos(mundo.aPantalla(h.x, 0.2, h.z), 'rosa', 600); son('estrella');
    await espera(300);
    st.fase = fase; pintarSeleccion(); pintarBoton(); pintarObjetos(); senalar('mano');
  }
  // --- USAR UNA FICHA: vuela a donde actúa, hace lo suyo y se gasta ---
  async function usarFicha(i) {
    const f = corrida.fichas[i];
    if (!f || noSePuede(f)) return;
    const boton = $('misFichas').querySelector(`[data-i="${i}"]`), r = boton ? boton.getBoundingClientRect() : null, desde = r ? pantalla.aLocal(r.left + r.width / 2, r.top + r.height / 2) : centroDe('lanzar');
    corrida.fichas.splice(i, 1); st.fichaElegida = -1; st.cuenta.fichas++;
    historia.push({ turno: st.turno, que: 'ficha', ficha: f });
    const fase = st.fase;
    st.fase = 'gira'; pintarBoton(); pintarObjetos(); ayuda(''); senalar(null); son('ficha');
    const va = (hasta, ms = 480) => volar(dibujoFicha(f), 'grande', desde, hasta, ms);
    if (f === 'roja') {                                                // esta jugada vale el doble
      va(puntoFuerza()); await espera(440);
      st.roja = true; cartelon(`${dibujoFicha(f)} <b>×2</b>`, 'rosa', 1000, puntoFuerza()); son('estrella');
      await espera(380);
    } else if (f === 'azul') {                                         // una vuelta más
      va(centroDe('vuelta')); await espera(440);
      J.yo.vueltas++; pintarEstado(); latir('vuelta'); son('cura');
      await espera(220);
    } else if (f === 'dorada') {                                       // una jugada más en esta ronda
      va(centroDe('misJugadas')); await espera(440);
      st.jugadas++; st.tope++; pintarEstado(); latir('placaYo'); son('cura'); pintarUltima();
      await espera(220);
    } else if (f === 'verde') {                                        // lo usado vuelve al saco (y, si a mi mano le faltan dados, llegan)
      va(centroDe('sacoYo')); await espera(440);
      const n = J.yo.usados.length;
      volverAlSaco(); pintarEstado(); cartelon(`${svgIcono('saco')} <b>+${n}</b>`, 'verde chico', 1000, centroDe('sacoYo')); son('barajar');
      await espera(320);
      const llegan = llegar(); pintarEstado();
      if (llegan.length) { await espera(480 + llegan.length * 50); pintarFichas(); }
    } else if (f === 'negra') {                                        // rompe el dado más alto de la casilla (o su escudo)
      const res = fichaNegra(M.q, st.hechas);                          // ← lo resuelve el servidor
      const x = res ? dibujoDe(st.hechas, res.dado) : null, p = x ? puntoDado(x) : puntoDefensa();
      va(p); await espera(440);
      if (res) {
        velo('morado'); temblar(0.9); son('golpe', { fuerza: 1 }); son('calavera', { en: 0.05 });
        cartelon(res.clase === 'escudo' ? `${svgIcono('escudo')} <b>✕</b>` : `${svgIcono('calavera')} <b>−${res.baja}</b>`, 'morado', 1050, p);
        if (x) sacarDeMesa(x, 'rompe');
        await espera(320);
        ponerDefensa(defensaDe(M.q, st.hechas)); pintarCasillas(); reacciona('robada', 2000);
        await espera(300);
      }
    } else if (f === 'rosa') { st.fase = fase; await mostrarAlta('rosa'); }
    guardarPartida('ronda');                                           // la ficha ya se gastó
    st.fase = fase; pintarSeleccion(); pintarBoton(); pintarObjetos(); senalar(sel.size ? 'boton' : 'mano');
  }
  // Espera a que yo pulse «Lanzar». Si doy la vuelta, uso una ficha o la Señorita mochi, la mesa cambia y sigo decidiendo.
  async function decidir() {
    for (;;) {
      const que = await accion();
      if (que === 'vuelta') await darLaVuelta();
      else if (que === 'mochi') { st.usados.mochi = true; actua('mochi'); await mostrarAlta('mochi'); }
      else if (String(que).startsWith('ficha:')) await usarFicha(+que.slice(6));
      else return que;
    }
  }

  // ================================================================ el cuadro de la rival
  // Sus cinco casillas van en su lado de la mesa, en fila, una por cada jugada mía. Cada casilla es una placa con sus
  // dados encima (dos en una fila; a la jefa le caben cuatro, en dos filas) y, detrás, su etiqueta: el número de la
  // jugada, su defensa y lo que trae. La casilla de la jugada de ahora va en rosa, y sus dados bajan a la línea de juego.
  // El dibujo de un dado de su cuadro. «d» es el dado de las reglas (M.q.casillas[c].dados[k]).
  function dadoDeCuadro3D(d, c, k) {
    const x = crearDado('rival', tipoDe('rival', d.base, d.caras));
    x.cara = d.cara; posar(x); x.d = d; x.c = c; x.k = k; x.e = M.e;
    M.dados.push(x); creados.push(x);
    return x;
  }
  const LADO = 0.25;                           // lo que ocupa un dado a su tamaño natural
  function trazarCuadro() {
    const filas = cabenEn(corrida.ronda) > 2 ? 2 : 1, ancho = 2 * (mundo.mitadVisible(0.05, -0.8) - 0.2);
    const e = Math.min(filas > 1 ? 0.5 : 0.62, (ancho / CASILLAS - 0.05) / (2 * LADO + 0.06));
    const w = 2 * LADO * e + 0.06, sep = Math.min(0.08, Math.max(0.03, (ancho - CASILLAS * w) / (CASILLAS - 1)));
    M.e = e;
    M.casillas = Array.from({ length: CASILLAS }, (_, i) => ({ x: (i - (CASILLAS - 1) / 2) * (w + sep), z: filas > 1 ? -0.772 : -0.79, w, fondo: filas * LADO * e + 0.05, filas, visto: false, etiqueta: null }));
  }
  // El sitio del dado número «k» (de «n») de una casilla.
  function sitioEnCasilla(i, k, n) {
    const c = M.casillas[i], pasoDado = LADO * M.e;
    if (c.filas === 1) return { x: c.x + (k - (n - 1) / 2) * pasoDado, z: c.z };
    const fila = Math.floor(k / 2), enFila = Math.min(2, n - fila * 2), usadas = Math.ceil(n / 2);
    return { x: c.x + ((k % 2) - (enFila - 1) / 2) * pasoDado, z: c.z + (fila - (usadas - 1) / 2) * (pasoDado + 0.012) };
  }
  // Los dados dibujados de una casilla que siguen en la mesa, en su orden.
  const dibujosDe = i => M.dados.filter(x => x.c === i && !x.ido).sort((a, b) => a.k - b.k);
  const dibujoDe = (c, k) => M.dados.find(x => x.c === c && x.k === k && !x.ido);
  // La placa de una casilla: rosa si es la de esta jugada, celeste si está por venir y casi invisible si ya pasó.
  function ponerPlaca(i) {
    const s = M.casillas[i];
    if (!s) return;
    let m = M.placas[i];
    if (!m) {
      m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.renderOrder = 1;
      mundo.escena.add(m); M.placas[i] = m;
    }
    m.position.set(s.x, 0.003, s.z); m.scale.set(s.w, s.fondo, 1);
    const ahora = i === st.hechas && st.turno > 0 && st.fase !== 'fin', pasada = i < st.hechas;
    m.material.color.set(ahora ? '#EA5BA6' : '#2FB2E8'); m.material.opacity = ahora ? 0.85 : pasada ? 0.07 : 0.3;
  }
  function quitarPlaca(i) { const m = M.placas[i]; if (m) { mundo.escena.remove(m); m.geometry.dispose(); m.material.dispose(); M.placas[i] = null; } }
  // LA ETIQUETA de cada casilla, detrás de ella: el número de su jugada, su defensa y lo que trae además (½ = un
  // escudo; una moneda con lo que da su dado dorado; el símbolo de su dado negativo).
  function pintarCasillas() {
    if (!M.q) return;
    M.casillas.forEach((s, i) => {
      ponerPlaca(i);
      if (!s.visto) return;
      if (!s.etiqueta) { const el = document.createElement('div'); $('ui').appendChild(el); s.etiqueta = { el, p: { x: s.x, y: 0.02, z: s.z - s.fondo / 2 - 0.06 } }; etiquetas.push(s.etiqueta); }
      const def = defensaDe(M.q, i), escudo = escudosDe(M.q, i) > 0, oro = oroDe(M.q, i), negs = negativosDe(M.q, i);
      const ahora = i === st.hechas && st.turno > 0 && st.fase !== 'fin', pasada = i < st.hechas, libre = !def && !escudo && !oro && !negs.length;
      s.etiqueta.el.className = 'valor de-casilla' + (ahora ? ' ahora' : pasada ? ' pasada' : '') + (libre ? ' libre' : '');
      s.etiqueta.el.innerHTML = `<i class="n">${i + 1}</i>${def ? `<b>${def}</b>` : ''}${escudo ? '<i class="marca medio">½</i>' : ''}${oro ? `<i class="marca oro">${svgIcono('moneda')}${oro}</i>` : ''}${negs.map(d => `<i class="marca neg">${svgIcono(d.cara)}</i>`).join('')}`;
    });
    colocar();
  }
  // LA DEFENSA de la casilla de esta jugada: una pastilla amarilla en medio de la línea de juego, a la derecha de mi
  // fuerza. Si esa casilla tiene un escudo en pie, lleva su «½».
  function ponerDefensa(n, entra = false) {
    const el = $('totalRival'), escudo = !!M.q && escudosDe(M.q, st.hechas) > 0 && !tengo('guantes');
    marcas.totalRival = ANCLA_SUYA; M.defensaVista = n;
    el.innerHTML = `${n}${escudo ? '<i class="medio">½</i>' : ''}`; el.hidden = false;
    el.classList.toggle('sin', !n && !escudo); el.classList.remove('dano', 'cero');
    colocar();
    if (!calma) el.animate([{ transform: `translate(-50%, -50%) scale(${entra ? 0.3 : 1.35})` }, { transform: 'translate(-50%, -50%) scale(1)' }], { duration: dura(280), easing: 'cubic-bezier(.3, 1.7, .5, 1)' });
  }
  function quitarDefensa() { $('totalRival').hidden = true; marcas.totalRival = null; M.defensaVista = null; }
  const puntoDefensa = () => mundo.aPantalla(ANCLA_SUYA.x, ANCLA_SUYA.y, ANCLA_SUYA.z);
  const puntoVida = () => centroDe('vidaRival');
  // Lo que lleva encima un dado suyo en la línea de juego: lo que vale (uno normal), «½» (el escudo) o el oro que da (el dorado).
  function etiquetarSuyo(x) {
    if (x.d.clase === 'negativo') return;
    etiquetar(x, x.d.clase === 'normal' ? x.d.cara : 0, x.d.clase === 'escudo' ? 'medio' : x.d.clase === 'dorado' ? 'oro' : '');
    if (x.d.clase === 'escudo') x.etiqueta.el.textContent = '½';
    else if (x.d.clase === 'dorado') x.etiqueta.el.innerHTML = `+${x.d.cara}${svgIcono('moneda')}`;
  }
  // Lo que la rival explica la primera vez que aparece algo nuevo (una sola vez en la vida del jugador): así no hace
  // falta leer las reglas para entenderlo.
  function leccion(id, texto) {
    if (coleccion.tiene('lecciones', id)) return false;
    coleccion.visto('lecciones', id);
    reacciona('reto', 4600, texto);
    return true;
  }
  // A LA RIVAL LE CAEN LOS DADOS DE SU CUADRO, casilla por casilla; cada una enseña su etiqueta.
  async function caeElCuadro() {
    const q = M.q, ahora = performance.now();
    reacciona('tira', 1500); son('lanzar');
    await Promise.all(q.casillas.map((c, i) => {
      const dados = c.dados.map((d, k) => { const x = dadoDeCuadro3D(d, i, k); x.sitio = sitioEnCasilla(i, k, c.dados.length); return x; });
      const listo = () => { M.casillas[i].visto = true; pintarCasillas(); son('cuenta', { n: i }); for (const x of dados) if (x.d.clase !== 'normal') latirDado(x, 1.4, 400, 0.08); };
      if (!dados.length) return espera(i * 200 + 420).then(listo);
      return Promise.all(dados.map((x, k) => tirar(x, { desde: { x: x.sitio.x * 0.3, z: MESA.borde + 0.04 }, hasta: x.sitio, alto0: 0.22, arco: 0.12, cuando: ahora + (i * 200 + k * 55) / VEL, e: M.e, e0: M.e * 0.5, lejos: true }))).then(listo);
    }));
    await espera(350);
  }
  // LA CASILLA DE ESTA JUGADA BAJA A LA MESA: sus dados van a la línea de juego, a la derecha, a su tamaño; se ve su
  // defensa; y si traía dados negativos, saltan sobre mi mano. (Una jugada de más —el Reloj de arena, la ficha
  // dorada— no tiene casilla: ahí no hay defensa.)
  const ORDEN_CLASE = { normal: 0, escudo: 1, dorado: 2, negativo: 3 };
  async function bajaCasilla(i) {
    pintarCasillas();
    const orden = (i < CASILLAS ? dibujosDe(i) : []).sort((a, b) => ORDEN_CLASE[a.d.clase] - ORDEN_CLASE[b.d.clase] || a.k - b.k), separa = paso();
    if (orden.length) {
      son('empuja');
      orden.forEach((x, n) => {
        x.sitio = { x: PRIMERO + n * separa, z: FILA + (Math.random() - 0.5) * 0.03 }; x.e = enLinea(x);
        mover(x.malla, { x: x.sitio.x, y: x.y0 * x.e, z: x.sitio.z }, 0.42, x.e, () => son('dado', { fuerza: 0.45, junto: true }), n * 70, 0.24);
      });
      await espera(500 + orden.length * 70);
      for (const x of orden) etiquetarSuyo(x);
      colocar();
    }
    M.enLinea = orden;
    ponerDefensa(defensaDe(M.q, i), true);
    if (orden.some(x => x.d.clase === 'escudo')) leccion('escudo', 'Con mi escudo solo me llega la mitad. Guarda tus mejores dados para otra casilla.');
    else if (orden.some(x => x.d.clase === 'dorado')) leccion('dorado', 'Ese dado dorado es oro para ti… si me haces daño en esta jugada.');
    else if (!orden.length && i < CASILLAS && st.hechas > 0) leccion('vacia', 'Casilla vacía: sin defensa. Uy.');
    const negs = orden.filter(x => x.d.clase === 'negativo');
    if (negs.length) {
      st.fase = 'imo'; pintarBoton();
      if (!leccion('negativo', 'Dado negativo: va directo a tu mano. Un escudo en tu mano lo para.')) reacciona('negativo', 1800);
      for (const x of negs) await caeNegativo(x);
    }
  }
  // UN DADO NEGATIVO SALTA SOBRE MI MANO: si tengo un escudo en la mano, salta, lo para y se gasta; si no, el dado hace
  // lo que muestra: el candado cierra un dado (no se lanza en esta jugada), la flecha baja mi dado más alto a su carta
  // más baja y la equis saca un dado de mi mano.
  async function caeNegativo(x) {
    const mano = J.yo.mano.map(d => (d ? { tipo: d.tipo, cara: d.cara, candado: !!d.candado } : null));
    const res = golpeNegativo(mano, x.d.cara);                          // ← lo resuelve el servidor
    x.d.fuera = true;                                                    // ya saltó: no vuelve a actuar
    historia.push({ turno: st.turno, que: 'negativo', cara: x.d.cara, mano: mano.map(d => (d ? d.cara : null)), tipos: mano.map(d => (d ? d.tipo : null)), candados: mano.map(d => !!(d && d.candado)), res: { ...res } });
    const p = x.malla.position, seEsfuma = () => { x.ido = true; mover(x.malla, { x: p.x, y: p.y + 0.14, z: p.z }, 0.26, 0.01, () => { x.malla.visible = false; }); };
    latirDado(x, 1.45, 380, 0.14); son('lag');
    await espera(420);
    if (res.escudo !== undefined) {                                    // mi escudo salta hasta el dado negativo y lo para
      const d = J.yo.mano[res.escudo], donde = puntoDado(x);
      sacarDeMano(d);
      mover(d.malla, { x: x.sitio.x - 0.16, y: d.y0 + 0.12, z: x.sitio.z + 0.06 }, 0.3, 1, null, 0, 0.24);
      await espera(330);
      cartelon(svgIcono('escudo'), 'celeste grande', 1000, donde); rayos(donde, 'celeste', 700); son('escudo'); son('bloqueo', { en: 0.1 }); temblar(0.8);
      seEsfuma(); J.yo.usados.push(d); seVa(d, 260); reacciona('frenada', 2000);      // gastado: se va con los usados
      await espera(760);
    } else if (res.nada) { seEsfuma(); await espera(260); }
    else {
      const d = J.yo.mano[res.dado], h = hueco(d.ranura);
      volar(svgIcono(x.d.cara), 'morado grande', puntoDado(x), mundo.aPantalla(h.x, 0.2, h.z), 480);
      await espera(440);
      velo('morado', 380);
      if (res.que === 'candado') { d.candado = true; ficha(d); latirDado(d, 0.82, 300); son('encaja'); }       // el candado: ese dado no se lanza en esta jugada
      else if (res.que === 'bajar') {                                 // la flecha: mi dado más alto se voltea a su carta más baja
        sinFicha(d); son('menos');
        mover(d.malla, { x: h.x, y: (d.yMano + 0.3) * h.e, z: h.z + 0.17 }, 0.2);
        await espera(220);
        d.cara = res.cara; posar(d);
        const q = d.malla.position;
        await tirar(d, { desde: { x: q.x, z: q.z }, hasta: { x: h.x, z: h.z }, alto0: 0.3, arco: 0.06, e: h.e, giroInicial: d.malla.quaternion.clone() });
        alzar(d); ficha(d);
      } else { sacarDeMano(d); J.yo.usados.push(d); seVa(d); son('descartar'); }      // la equis: ese dado sale de mi mano
      seEsfuma(); colocar();
      await espera(460);
    }
    pintarEstado(); pintarCasillas();
  }
  // Un dado de la rival sale de la mesa: roto (tiembla y se deshace) o robado por el ladrón (viene a mi fuerza).
  function sacarDeMesa(x, como, retraso = 0) {
    x.ido = true;
    if (x.etiqueta) { const t = x.etiqueta; x.etiqueta = null; t.el.classList.add('roto'); luego(() => quitarEtiqueta(t), dura(420)); }
    const p = x.malla.position, e = x.e || M.e;
    if (como === 'roba') mover(x.malla, { x: ANCLA.x, y: 0.12, z: ANCLA.z }, 0.5, e * 0.4, () => { x.malla.visible = false; }, retraso, 0.32);
    else {
      mover(x.malla, { x: p.x, y: p.y + 0.05, z: p.z }, 0.12, e * 1.5, null, retraso);
      luego(() => mover(x.malla, { x: p.x, y: 0.01, z: p.z }, 0.22, 0.01, () => { x.malla.visible = false; }), dura(150 + retraso));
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
      J.yo.mano[d.ranura] = null; mundo.marcarRanura(d.ranura, false); sinFicha(d);
      d.ranura = -1; d.elegido = false; d.malla.visible = true;
      d.sitio = { x: -(PRIMERO + (n - 1 - i) * separa), z: FILA + (Math.random() - 0.5) * 0.04 };
      enMesa.push(d);
      return tirar(d, { desde: { x: p.x, z: p.z }, hasta: d.sitio, alto0: Math.max(0, p.y - d.y0), arco: 0.3, cuando: ahora + i * 70 / VEL, e: enLinea(d), e0, giroInicial: d.malla.quaternion.clone() });
    })).then(() => { for (const d of grupo) { d.cayo = caraArriba(d.def, d.malla.quaternion); etiquetar(d, d.cara, d.cara === VACIO ? 'vacia' : ''); } colocar(); });
  }
  // El trébol: mis caras vacías se levantan, vuelven hacia mí y se lanzan otra vez al mismo sitio.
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
    for (const [d] of pares) { d.cayo = caraArriba(d.def, d.malla.quaternion); etiquetar(d, d.cara, d.cara === VACIO ? 'vacia' : 'suerte'); }
    colocar();
  }
  // LA CUENTA, dado por dado: cada uno salta y manda lo que vale a mi fuerza, que crece. Después el combo (sus dados se
  // multiplican), lo que multiplica toda la jugada (la estrella, mis objetos, la ficha roja) y lo que se suma al final,
  // cada cosa con su movimiento. Sin frases: lo cuentan los dados. Devuelve mi fuerza.
  async function sumar(grupo, c) {
    const fuerza = puntoFuerza(), palito = d => { const p = infoDePalo(d.palo); return p ? `<span style="color:${p.tinta}">${svgIcono(p.icono)}</span>` : ''; };
    const donde = grupo.length ? mundo.aPantalla(grupo.reduce((s, d) => s + d.sitio.x, 0) / grupo.length, 0.36, FILA) : sobreMisDados();      // sobre los dados que se están contando
    let corre = 0, cuantos = 0;
    const sube = (n, golpe) => { corre += n; ponerFuerza(corre, golpe); };
    $('totalYo').classList.remove('dano', 'cero');
    if (fuerzaVista() === null) ponerFuerza(0);
    await espera(180);
    // mis objetos que cambian lo que vale un dado (el rey, el sol, la luna y el pan): dan un salto, y el dado enseña lo que vale ahora
    const tocan = { rey: d => ['J', 'Q', 'K'].includes(d.rango), sol: d => d.palo === 'corazones' || d.palo === 'diamantes', luna: d => d.palo === 'picas' || d.palo === 'treboles', pan: d => d.cara === VACIO };
    const suben = Object.keys(tocan).filter(id => tengo(id) && grupo.some((d, i) => c.mas[i] > 0 && tocan[id](d)));
    // lo que vale un dado antes de que lo doble el dado doble y lo triplique el Calculabot
    const esDoble = d => !!d.regla.doble && esNumero(d.cara), sinTriple = (d, i) => (i === c.triple ? d.vale / CALCULABOT : d.vale);
    if (suben.length) {
      for (const id of suben) actua(id);
      son('premio');
      grupo.forEach((d, i) => { if (c.mas[i] > 0) { etiquetar(d, sinTriple(d, i) / (esDoble(d) ? 2 : 1), 'mas'); latirDado(d, 1.2, 260); } });
      await espera(520);
    }
    // el dado doble: su carta vale el doble
    for (const [i, d] of grupo.entries()) {
      if (!esDoble(d)) continue;
      latirDado(d, 1.5, 420, 0.12); son('comodin');
      cartelon('<b>×2</b>', 'oro chico', 900, puntoDado(d));
      await espera(300);
      etiquetar(d, sinTriple(d, i), 'triple');
      await espera(300);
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
      if (d.cara === 'espejo') {                                      // el espejo copia el dado más alto que le queda a la rival en su cuadro: el número cruza la mesa hasta él
        const origen = M.dados.filter(x => !x.ido && x.c >= st.hechas && x.d.clase === 'normal' && x.d.vale === d.vale)[0];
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
      if (d.cara === 'rayo') {                                        // el rayo del dado electro: vale 20, y se nota
        latirDado(d, 1.7, 560, 0.2); son('rayo');
        cartelon(`${svgIcono('rayo')} <b>+${RAYO}</b>`, 'oro grande', 1250, donde); velo('amarillo', 420); temblar(1.5); rayos(puntoDado(d), 'oro', 800);
        etiquetar(d, d.vale, 'suerte');
        await espera(520);
      }
      if (typeof d.vale !== 'number') { latirDado(d, 1.16, 220); await espera(110); continue; }
      // el dado salta hacia mi fuerza y le manda lo que vale
      mover(d.malla, { x: d.sitio.x * 0.94, y: d.malla.position.y + 0.07, z: d.sitio.z }, 0.13, 1.28);
      luego(() => mover(d.malla, { x: d.sitio.x, y: d.y0, z: d.sitio.z }, 0.14, 1), dura(140));
      volar('+' + d.vale, 'suma', puntoDado(d), fuerza, 300);
      if (d.regla.icono === 'picante') son('fuego');                  // el dado picante suena a lo suyo
      await espera(210);
      sube(d.vale); son('cuenta', { n: cuantos++ });
      await espera(120);
    }
    let exacto = c.suma, formula = String(c.suma);
    if (c.jugada) {                                                   // el combo: sus dados saltan y se multiplican
      await espera(260);
      const por = Math.max(...Object.values(c.jugada.veces));
      for (const i of c.jugada.cuales) { const d = grupo[i]; latirDado(d, 1.42, 420, 0.1); etiquetar(d, d.vale * c.jugada.veces[i], 'combo'); }
      // mi objeto que lo hizo valer más: «Par», «Trío», «Familia» (el color) o «Número 3» (la escalera)
      const ayudan = { par: ['par', 'doblePar', 'full'], trio: ['trio', 'full', 'poker'], familia: ['color', 'escaleraColor'], numero3: ['escalera', 'escaleraColor'] };
      for (const [id, cuales] of Object.entries(ayudan)) if (tengo(id) && cuales.includes(c.jugada.id)) actua(id);
      cartelon(`${c.jugada.nombre} <b>×${por}</b>`, 'oro', 1150, donde); son('jugada', { nivel: JUGADAS.length - JUGADAS.findIndex(j => j.id === c.jugada.id) });
      await espera(330);
      sube(c.bono, 1.5); exacto += c.bono; formula += ` +${c.bono}`; pintarDetalle(formula);
      await espera(520);
    }
    // lo que multiplica toda la jugada, en orden: la estrella, el Despertador, el Número 2, el Guantelete y la ficha roja
    const QUIEN = {
      estrella: () => { for (const d of grupo) if (d.cara === 'estrella') latirDado(d, 1.6, 520, 0.18); return svgIcono('estrella'); },
      despertador: () => { actua('despertador'); return pix(OBJETOS.despertador, 'pix'); },
      numero2: () => { actua('numero2'); return pix(OBJETOS.numero2, 'pix'); },
      guantelete: () => { actua('guantelete'); return pix(OBJETOS.guantelete, 'pix'); },
      roja: () => dibujoFicha('roja'),
    };
    for (const [que, m] of c.multiplica) {
      const veces = '×' + String(m).replace('.', ',');
      await espera(220);
      cartelon(`${QUIEN[que]()} <b>${veces}</b>`, 'oro grande', 1300, donde); son('estrella');
      await espera(300);
      const el = $('totalYo'), k = +el.style.getPropertyValue('--k') || 1, de = corre;
      el.classList.add('doble');
      rayos(fuerza, 'oro', 900); temblar(1.2);
      if (!calma) el.animate([{ transform: `translate(-50%, -50%) scale(${k})` }, { transform: `translate(-50%, -50%) scale(${k * 2.1})`, offset: 0.3 }, { transform: `translate(-50%, -50%) scale(${k * 1.9})`, offset: 0.7 }, { transform: `translate(-50%, -50%) scale(${k})` }], { duration: dura(850), easing: 'ease-out' });
      exacto *= m; corre = Math.ceil(exacto);
      await contarHasta(de, corre, 480);
      formula += ` ${veces}`; pintarDetalle(formula);
      await espera(480);
      el.classList.remove('doble');
    }
    if (c.galletas) {                                                 // el Tarro de galletas: unos puntos de más en mi primera jugada
      await espera(200);
      actua('galletas'); volar(`+${c.galletas}`, 'suma', centroDeObjeto('galletas'), fuerza, 520);
      await espera(480);
      sube(c.galletas, 1.4); son('cuenta', { n: 3 }); formula += ` +${c.galletas}`;
    }
    if (formula !== String(c.suma)) pintarDetalle(formula);
    return corre;
  }
  // MIS PODERES sobre la casilla de esta jugada, uno tras otro, antes del choque: cada calavera rompe su dado más alto
  // (o, si no le quedan números, su escudo); el ladrón se trae el más bajo (y lo que valía se me suma); cada escudo mío
  // rompe un escudo suyo. «res»: lo que resolvió el servidor; «dados»: los míos. Devuelve mi fuerza después.
  async function poderes(res, dados, fuerza) {
    const calaveras = dados.filter(d => d.cara === 'calavera'), escudos = dados.filter(d => d.cara === 'escudo'), ladron = dados.find(d => d.regla.poder === 'ladron'), i = res.casilla;
    let nC = 0, nE = 0, defensa = M.defensaVista || 0;
    for (const x of res.poderes) {
      const mio = x.que === 'calavera' ? calaveras[nC++] : x.que === 'escudo' ? escudos[nE++] : ladron, suyo = dibujoDe(i, x.dado);
      const origen = mio ? puntoDado(mio) : sobreMisDados(), q = suyo ? puntoDado(suyo) : puntoDefensa();
      await espera(260);
      if (mio) latirDado(mio, 1.5, 460, 0.12);
      volar(svgIcono(x.que), x.que === 'calavera' ? 'morado grande' : x.que === 'escudo' ? 'celeste grande' : 'grande', origen, q, 480); son(x.que === 'calavera' ? 'calavera' : x.que === 'escudo' ? 'escudo' : 'robar');
      await espera(450);
      if (x.que === 'ladron') {                                       // el ladrón: su dado viene a mi fuerza, y lo que valía se me suma
        cartelon(`${svgIcono('ladron')} <b>+${x.vale}</b>`, 'noche', 1050, q);
        if (suyo) sacarDeMesa(suyo, 'roba');
        await espera(430);
        fuerza += x.vale; ponerFuerza(fuerza, 1.4); son('cuenta', { n: 4 });
      } else {
        if (x.que === 'calavera') velo('morado');
        temblar(0.9); son('golpe', { fuerza: 1 }); if (x.clase === 'escudo') son('bloqueo', { en: 0.08 });
        cartelon(x.clase === 'escudo' ? `${svgIcono('escudo')} <b>✕</b>` : `${svgIcono('calavera')} <b>−${x.baja}</b>`, x.que === 'calavera' ? 'morado' : 'celeste', 1050, q);
        if (suyo) sacarDeMesa(suyo, 'rompe');
      }
      defensa -= x.baja;
      await espera(280);
      ponerDefensa(defensa);
    }
    if (res.poderes.length) reacciona('robada', 2200);
    return fuerza;
  }
  // El número de su vida corre de «de» a «a».
  function contarVida(de, a, ms) {
    const t0 = performance.now(), v = vez;
    return new Promise(fin => {
      (function paso() {
        if (v !== vez) return;
        const s = Math.min(1, (performance.now() - t0) * VEL / ms);
        M.vidaVista = Math.round(de + (a - de) * s); pintarVida();
        if (s < 1) requestAnimationFrame(paso); else fin();
      })();
    });
  }
  // EL CHOQUE: mi fuerza contra la defensa de la casilla. Su defensa se le resta a mi fuerza; si le queda un escudo, lo
  // que pasa se parte a la mitad; lo que queda es el DAÑO: vuela hasta su barra de vida y se la quita. Si no pasa nada,
  // se dice por cuánto faltó.
  async function choque(res) {
    const yo = $('totalYo'), suya = $('totalRival');
    if (fuerzaVista() !== res.fuerza) ponerFuerza(res.fuerza);        // (no debería pasar: lo comprueban las pruebas)
    await espera(260);
    let corre = res.fuerza;
    if (res.defensa > 0) {                                            // su defensa choca con mi fuerza y se la resta
      for (const x of M.enLinea) if (!x.ido && x.d.clase === 'normal') latirDado(x, 1.2, 300, 0.06);
      volar(`−${res.defensa}`, 'rosa grande', puntoDefensa(), puntoFuerza(), 400); son('vuela');
      await espera(380);
      suya.classList.add('sin'); son('bloqueo'); temblar(0.5);
      await contarHasta(corre, res.pasa, 360); corre = res.pasa;
      pintarDetalle(`${res.fuerza} −${res.defensa}`);
      await espera(240);
    }
    if (res.escudo && res.pasa > 0) {                                 // su escudo: solo le llega la mitad
      const esc = M.enLinea.find(x => !x.ido && x.d.clase === 'escudo'), p = esc ? puntoDado(esc) : puntoDefensa();
      if (esc) latirDado(esc, 1.6, 460, 0.14);
      volar('½', 'celeste grande', p, puntoFuerza(), 420); son('escudo');
      await espera(400);
      cartelon(`${svgIcono('escudo')} <b>½</b>`, 'celeste', 1000, puntoFuerza()); son('bloqueo'); temblar(0.6);
      await contarHasta(corre, res.dano, 360); corre = res.dano;
      await espera(260);
    }
    if (res.dano > 0) {
      yo.classList.add('dano');
      await espera(160);
      volar(`−${res.dano}`, 'dano', puntoFuerza(), puntoVida(), 460); son('vuela');
      await espera(430);
      await golpeAVida(res);
    } else {                                                          // no pasó su defensa: se dice por cuánto
      yo.classList.add('cero');
      cartel(res.falta > 0 ? `Te faltaron ${res.falta}` : 'Sin daño', 'pierdo'); son('bloqueo'); temblar(0.6); reacciona('floja', 2000);
      await espera(1000);
      $('choque').hidden = true; marcas.choque = null;
    }
  }
  // EL GOLPE LLEGA A SU VIDA: la barra tiembla y baja (cuanto más fuerte, más se nota); un golpe brutal (media vida de
  // una vez) se celebra; y si se queda sin vida con su «Segunda oportunidad», revive con una parte.
  async function golpeAVida(res) {
    const barra = $('vidaRival'), antes = M.vidaVista, despues = Math.max(0, antes - res.dano), parte = res.dano / M.q.vidaMax;
    barra.classList.remove('duele'); void barra.offsetWidth; barra.classList.add('duele');
    velo('rojo', 420); temblar(Math.min(2.4, 0.8 + parte * 3)); son('golpeVida', { fuerza: Math.min(1, 0.35 + parte) });
    if (res.brutal) { cartelon('¡GOLPE BRUTAL!', 'brutal', 1500, mundo.aPantalla(0, 0.62, FILA)); rayos(puntoVida(), 'rosa', 900); velo('amarillo', 500); son('brutal', { en: 0.08 }); reacciona('brutal', 2400); st.cuenta.brutales++; }
    else if (despues > 0) reacciona(res.escudo ? 'escudo' : 'buena', 1900);
    await contarVida(antes, despues, res.brutal ? 620 : 420);
    await espera(res.brutal ? 620 : 300);
    if (res.revive > 0) {                                             // su segunda oportunidad: revive con una parte de su vida
      M.gastados.segunda = true; pintarObjetos(); actua('segunda', true);
      cartelon(`${pix(OBJETOS_RIVAL.segunda, 'pix grande')} <b>+${res.revive}</b>`, 'imo grande', 1500, mundo.aPantalla(0, 0.62, FILA)); son('revive'); reacciona('revive', 2600);
      await espera(700);
      await contarVida(0, res.revive, 620);
      await espera(500);
    }
    const queda = M.vidaVista;
    if (queda > 0 && queda <= M.q.vidaMax * 0.3 && !M.cerca) { M.cerca = true; if (!res.brutal && !res.revive) reacciona('cerca', 2000); }
    else if (queda > M.q.vidaMax * 0.3 && M.cerca) M.cerca = false;
    ponerTension();
  }
  // LA TENSIÓN: en mi ÚLTIMA JUGADA (si no la dejo sin vida ahora, se acaba la partida) la música aprieta, el corazón
  // late más rápido y mi última jugada late en rojo; cuando a ella le queda poca vida, un poco menos. No hay ningún
  // reloj: se puede pensar la jugada el tiempo que haga falta.
  const esLaUltima = () => !!M.q && M.q.vida > 0 && st.jugadas === 1 && st.fase !== 'fin';
  function ponerTension() { sonido.tension(!M.q || st.fase === 'fin' ? 0 : esLaUltima() ? 2 : M.cerca ? 1 : 0); }
  function pintarUltima() { $('juego').classList.toggle('ultima', esLaUltima()); ponerTension(); }


  // --- una jugada: baja la casilla que toca, elijo mis dados, lanzo, se cuenta, mis poderes, el choque y el golpe a su vida ---
  const GUIA = 'Déjame sin vida en 5 jugadas. Las caras vacías no valen nada: dales la vuelta.';        // la guía de la primera jugada: corta; lo demás lo enseñan las flechas y el botón que late
  async function turno() {
    st.turno++; st.roja = false; st.fichaElegida = -1;
    $('ronda').textContent = `Ronda ${corrida.ronda}/${RONDAS}`;
    st.fase = 'imo'; pintarEstado(); pintarBoton(); pintarObjetos();
    // 0. la casilla de esta jugada baja a la mesa (y sus dados negativos saltan sobre mi mano)
    await bajaCasilla(st.hechas);
    // ¿me quedé sin dados? (ni en la mano ni en el saco): solo una ficha verde me puede salvar
    const conVerde = J.yo.usados.length > 0 && corrida.fichas.includes('verde');
    if (!enMano().length && !conVerde) return fin(false, 'dados');
    // mi última jugada: se nota (y la primera vez, la rival lo explica)
    pintarUltima();
    if (esLaUltima() && st.hechas > 0) { son('ultima'); if (!leccion('ultima', 'Última jugada. Si no me dejas sin vida ahora, gano yo.')) reacciona('ultima', 2200); }
    // 1. elijo de 1 a 5 dados (antes puedo dar la vuelta, usar una ficha o la Señorita mochi)
    apurado = false; ponerVelocidad();
    st.fase = 'elige'; sel.clear(); pintarSeleccion(); pintarFichas(); pintarBoton(); pintarObjetos(); pintarCasillas(); senalar('mano');
    if (!enMano().length) ayuda('Sin dados: usa tu ficha verde para traerlos de vuelta');
    if (guiando() && st.hechas === 0) reacciona('reto', 0, GUIA);
    await decidir();
    senalar(null);
    const mios = [...sel], i = st.hechas, con = contexto();           // en el orden en que los elegí: el primero es «el primer dado lanzado»
    sel.clear(); st.fase = 'lanzando'; st.jugadas--; $('juego').classList.remove('ultima'); pintarBoton(); pintarObjetos(); pintarEstado(); son('corazon', { en: 0.1 });      // una jugada menos
    if (guiando()) rival.callar();
    // 2. lanzo: el servidor resuelve la cuenta (y lo que relanza el trébol); aquí solo se anima
    const t = lanzarEnServidor(datosDe(mios), con, st.partidas === 1 && unaVez('re') ? guion.re : null);      // ← la cuenta la hace el servidor
    const c = t.cuenta, SIGNO = { picas: '♠', corazones: '♥', diamantes: '♦', treboles: '♣', neon: '✺' }, carta = (x, k) => decir(x) + (c.palos[k] && esNumero(x) ? SIGNO[c.palos[k]] : '');
    $('decidido').textContent = `Lanzas: ${lista(t.primeras.map(carta))}`; $('decidido').classList.remove('ok');
    await lanzarDados(mios);
    if (t.relanzados.length) {
      for (const d of mios) if (d.cara === 'trebol') latirDado(d, 1.5, 460, 0.12);
      cartelon(svgIcono('trebol'), 'verde'); son('trebol');
      await espera(750);
      await relanzar(t.relanzados.map(k => [mios[k], t.finales[k]]));
    }
    mios.forEach((d, k) => { d.vale = c.valores[k]; d.rango = c.rangos[k]; d.palo = c.palos[k]; });
    const cayo = mios.map(d => d.cayo), igual = mios.every((d, k) => d.cayo === t.finales[k]);
    $('decidido').textContent = `Lanzaste: ${lista(t.finales.map(carta))} · ${igual ? 'cayó igual ✓' : 'no coincidió ✗'}`; $('decidido').classList.toggle('ok', igual);
    st.fase = 'cuenta';
    // 3. EL GOLPE lo resuelve el servidor: mis poderes sobre la casilla, el choque y el daño a su vida. Aquí se anima.
    const antes = { defensa: defensaDe(M.q, i), escudos: escudosDe(M.q, i), vida: M.q.vida, casilla: i < CASILLAS ? M.q.casillas[i].dados.map(d => ({ clase: d.clase, cara: d.cara, vale: d.vale, fuera: !!d.fuera })) : [] };
    const res = golpeEnServidor(M.q, i, c, { objetos: corrida.objetos });      // ← el servidor
    let fuerza = await sumar(mios, c);
    if (res.poderes.length) fuerza = await poderes(res, mios, fuerza);
    await choque(res);
    // 4. el oro de la jugada (su dado dorado, mis dados dorados y, con el Dado de la suerte, mis tréboles) y la vuelta del dulce
    if (res.oro > 0) {
      for (const x of M.enLinea) if (!x.ido && x.d.clase === 'dorado') { latirDado(x, 1.5, 420, 0.12); volar(`${svgIcono('moneda')} +${x.d.cara}`, 'suma', puntoDado(x), centroDe('monedasYo'), 560); }
      await espera(520);
      corrida.monedas += res.oro; pintarEstado(); latir('monedasYo'); son('moneda'); if (!res.brutal && !res.vencida) reacciona('oro', 1700);
      await espera(260);
    }
    const mias = res.monedas - res.oro;
    if (mias > 0) {
      await espera(160);
      if (tengo('trebol')) actua('trebol');
      for (const d of enMesa) if (d.malla.visible && (d.regla.poder === 'dorado' || (tengo('trebol') && d.palo === 'treboles'))) { latirDado(d, 1.3, 300, 0.08); volar(svgIcono('moneda'), 'suma', puntoDado(d), centroDe('monedasYo'), 520); }
      await espera(480);
      corrida.monedas += mias; pintarEstado(); latir('monedasYo'); son('moneda');
      await espera(220);
    }
    if (res.vueltas) {
      const d = enMesa.find(x => x.regla.poder === 'dulce');
      await espera(160);
      if (d && d.malla.visible) { latirDado(d, 1.5, 460, 0.12); volar(svgIcono('giro'), 'rosa grande', puntoDado(d), centroDe('vuelta'), 560); }
      await espera(500);
      J.yo.vueltas += res.vueltas; pintarEstado(); son('cura'); latir('vuelta');
      await espera(220);
    }
    st.hechas++;
    for (const d of enMano()) if (d.candado) { d.candado = false; ficha(d); }      // el candado dura una jugada: ya se abrió
    const k = st.cuenta;
    k.mejor = Math.max(k.mejor, c.total); k.golpe = Math.max(k.golpe, res.dano); k.dano += Math.min(res.dano, antes.vida); k.oro += res.monedas; k.dados += mios.length;
    historia.push({
      turno: st.turno, que: 'jugada', casilla: i, ids: mios.map(d => d.id), tipos: mios.map(d => d.tipo), primeras: t.primeras, relanzados: t.relanzados, finales: t.finales, cayo, igual,
      con: { objetos: [...con.objetos], copia: con.copia, primera: con.primera, roja: !!con.roja }, antes, cuenta: c,
      res: { ...res, poderes: res.poderes.map(x => ({ ...x })) }, vistas: { fuerza: fuerzaVista(), vida: M.vidaVista }, saco: J.yo.saco.length, usados: J.yo.usados.length + mios.length, monedas: corrida.monedas,
    });
    // los logros de la jugada
    if (c.total >= 100) lograr('cien');
    if (res.brutal) lograr('brutal');
    if (c.jugada && c.jugada.id === 'escaleraColor') lograr('color');
    if (c.jugada && c.jugada.id === 'poker') lograr('poker');
    if (corrida.monedas >= 20) lograr('ahorro');
    await espera(300);
    // 5. ¿se quedó sin vida? Gané la ronda. ¿Se me acabaron las jugadas? Se acabó la partida.
    if (res.vencida) return fin(true);
    if (st.jugadas <= 0) return fin(false, 'vida');
    // 6. se recoge la jugada y mi mano se llena con lo que quede en el saco
    limpiarMesa(); st.fase = 'roba'; pintarBoton(); pintarCasillas();
    await espera(520);
    const llegan = llegar(); pintarEstado();
    await espera(llegan.length ? 460 + llegan.length * 50 : 220);
    turno();
  }

  // ================================================================ el final de la ronda y de la partida
  // Un logro recién ganado pasa por arriba un momento (si llegan varios, uno detrás de otro).
  const porAnunciar = [];
  let anunciando = false;
  function anunciar() {
    if (anunciando || !porAnunciar.length) return;
    anunciando = true;
    const id = porAnunciar.shift(), el = $('logro');
    el.innerHTML = `${svgIcono('trofeo')}<span><small>Logro</small><b>${LOGROS[id].nombre}</b></span>`; el.hidden = false;
    el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    son('logro');
    setTimeout(() => { el.hidden = true; anunciando = false; anunciar(); }, calma ? 2400 : 3400);
  }
  function lograr(id) { if (coleccion.logro(id)) { porAnunciar.push(id); anunciar(); return true; } return false; }
  // La ronda termina cuando la rival se queda sin vida (gano) o cuando se me acaban las jugadas o los dados (pierdo).
  // Si la gano, veo lo que hice, cobro, elijo mi premio y paso por la tienda; si era la última, gané la partida.
  // Si la pierdo, se acaba la partida, y se dice por qué. «motivo»: 'vida' (le quedó vida) o 'dados' (me quedé sin dados).
  function fin(gano, motivo = '') {
    st.sigue = gano && corrida.ronda < RONDAS;                         // gané la ronda y quedan más: la partida sigue
    st.fase = 'fin'; apurado = false; ponerVelocidad(); sonido.tension(0); $('juego').classList.remove('ultima');
    sembrar(null);                                                     // la ronda terminó: el premio y la tienda se sortean de verdad
    pintarBoton(); pintarObjetos(); pintarCasillas(); senalar(null);
    const k = st.cuenta, m = corrida.marcas;
    m.jugadas += st.hechas; m.mejor = Math.max(m.mejor, k.mejor); m.golpe = Math.max(m.golpe, k.golpe); m.oro += k.oro; m.brutales += k.brutales; if (gano) m.rondas++;
    const nuevas = { jugada: coleccion.marca('jugada', k.mejor), golpe: coleccion.marca('golpe', k.golpe) };
    st.resultado = { ronda: corrida.ronda, gano, motivo, jugadas: st.hechas, sobran: st.jugadas, vida: M.q.vida, premio: 0, cuenta: { ...k }, nuevas };
    if (gano) { cartel('¡K.O.!', 'gano'); son('gana'); rayos(puntoVida(), 'oro', 900); reacciona(corrida.ronda === RONDAS ? 'pierde_todo' : 'pierde', 2800); }
    else { cartel(motivo === 'dados' ? 'Sin dados' : `Gana ${IMO.nombre}`, 'pierdo'); son('pierde'); velo('rosa'); temblar(1.4); reacciona('gana', 2800); }
    if (gano) { lograr('primera'); if (st.hechas === 1) lograr('unaMano'); if (esJefa(corrida.ronda)) lograr('jefa'); coleccion.marca('ronda', corrida.ronda); }
    else coleccion.marca('ronda', corrida.ronda - 1);
    if (st.sigue) return ganarRonda();
    return finDePartida(gano, motivo);
  }
  // Una cifra grande con su nombre debajo («mejor»: es una marca nueva del jugador).
  const cifra = (n, nombre, mejor = false) => `<div class="cifra${mejor ? ' mejor' : ''}"><b>${n}</b><span>${nombre}</span></div>`;
  // Gané la ronda: el resumen (lo que hice y lo que cobro), el premio de los tres y la tienda.
  async function ganarRonda() {
    const r = st.resultado, p = premioDeRonda(st.jugadas, corrida, corrida.ronda);
    r.premio = p.total;
    son('rondaGanada', { en: 0.35 });
    await espera(1300);
    await resumenDeRonda(p);
    corrida.monedas += p.total; corrida.marcas.oro += p.total;
    if (corrida.monedas >= 20) lograr('ahorro');
    corrida.ronda++;
    await premioDeLosTres();
    await tienda();
    nuevaRonda();
  }
  // EL RESUMEN DE LA RONDA: con cuántas jugadas la gané, mi mejor jugada, mi golpe más fuerte y el oro que cobro, parte por parte.
  let salirDelResumen = null;
  function resumenDeRonda(p) {
    const r = st.resultado, k = r.cuenta, jefa = esJefa(r.ronda);
    $('resTitulo').textContent = jefa ? '¡Jefa vencida!' : `¡Ronda ${r.ronda} ganada!`;
    $('resSub').textContent = `Con ${plural(r.jugadas, 'jugada', 'jugadas')}${r.sobran ? ` · te ${r.sobran === 1 ? 'sobró' : 'sobraron'} ${r.sobran}` : ''}`;
    $('resCifras').innerHTML = cifra(k.mejor, 'Mejor jugada', r.nuevas.jugada) + cifra(k.golpe, 'Golpe más fuerte', r.nuevas.golpe) + cifra(k.dados, 'Dados lanzados');
    const partes = [[jefa ? 'Jefa' : 'Ronda', p.base], [r.sobran === 1 ? '1 jugada que sobró' : `${r.sobran} jugadas que sobraron`, p.jugadas], ['Jarra de propinas', p.jarra], ['Gallina dorada', p.gallina]].filter(([, n]) => n > 0);
    $('resCobro').innerHTML = partes.map(([nombre, n], i) => `<span style="animation-delay:${(0.25 + i * 0.22).toFixed(2)}s">${nombre} +${n}</span>`).join('')
      + `<span class="suma" style="animation-delay:${(0.25 + partes.length * 0.22).toFixed(2)}s">${svgIcono('moneda')} +${p.total}</span>`;
    $('resumen').hidden = false; son('abrir');
    partes.forEach((_, i) => son('moneda', { en: (0.3 + i * 0.22) / 1, junto: true }));
    return new Promise(r2 => { salirDelResumen = r2; });
  }
  $('resSeguir').addEventListener('click', () => { if (!salirDelResumen) return; $('resumen').hidden = true; son('comprar'); const s = salirDelResumen; salirDelResumen = null; s(); });
  // SE ACABÓ LA PARTIDA: por qué terminó, lo que logré, un consejo (si perdí) y si es un récord.
  const CONSEJOS = {
    dados: 'Cada dado que lanzas no vuelve hasta la otra ronda: no gastes los buenos contra una defensa alta.',
    vueltas: 'Te sobraron vueltas: dale la vuelta a tus caras vacías antes de lanzar.',
    escudo: 'Contra un escudo solo llega la mitad: gasta ahí tus dados flojos y guarda los buenos.',
    defensa: 'Mira su cuadro antes de lanzar: tus mejores jugadas, contra las casillas con menos defensa.',
    combos: 'Los combos multiplican: junta pares, tríos, colores o escaleras antes de lanzar.',
  };
  function finDePartida(gano, motivo) {
    const r = st.resultado, m = corrida.marcas, seg = segundos(), duro = seg >= 60 ? `${Math.floor(seg / 60)} min ${String(seg % 60).padStart(2, '0')} s` : `${seg} s`;
    st.duro = seg;
    guardado.poner(PARTIDA, null);                                      // la partida terminó: ya no hay nada que continuar
    coleccion.cuenta('partidas'); if (gano) { coleccion.cuenta('victorias'); lograr('campeon'); }
    // el récord: la ronda más lejana a la que se llegó; y si se ganó la partida entera, el menor tiempo
    const previo = guardado.leer(RECORD), mejor = !previo || (gano ? !previo.gano || seg < previo.seg : !previo.gano && corrida.ronda > previo.ronda);
    if (mejor) guardado.poner(RECORD, { ronda: corrida.ronda, gano, seg });
    $('finTitulo').textContent = gano ? '¡Ganaste!' : 'Fin de la partida';
    $('finTexto').textContent = gano ? `Venciste a ${IMO.nombre} en las ${RONDAS} rondas` : motivo === 'dados' ? `Ronda ${corrida.ronda}: te quedaste sin dados y a ${IMO.nombre} le quedaban ${r.vida} de vida` : `Ronda ${corrida.ronda}: a ${IMO.nombre} le quedaron ${r.vida} de vida`;
    $('finCifras').innerHTML = cifra(`${gano ? RONDAS : corrida.ronda - 1}/${RONDAS}`, 'Rondas ganadas') + cifra(m.mejor, 'Mejor jugada', coleccion.datos().jugada === m.mejor && m.mejor > 0) + cifra(m.golpe, 'Golpe más fuerte', coleccion.datos().golpe === m.golpe && m.golpe > 0) + cifra(duro, 'Tiempo');
    // el consejo: según cómo se perdió
    const quedaban = M.q.casillas.slice(Math.min(CASILLAS, st.hechas)), pasadas = historia.filter(h => h.que === 'jugada');
    const consejo = gano ? '' : motivo === 'dados' ? CONSEJOS.dados : J.yo.vueltas > 0 ? CONSEJOS.vueltas : pasadas.some(h => h.res.escudo && h.cuenta.total >= k_medio(pasadas)) ? CONSEJOS.escudo : pasadas.some(h => h.res.falta > 0 || h.res.defensa > h.cuenta.total * 0.5) ? CONSEJOS.defensa : CONSEJOS.combos;
    $('finConsejo').hidden = !consejo; $('finConsejo').textContent = consejo ? `Consejo: ${consejo}` : '';
    $('finRecord').hidden = !(mejor && (gano || corrida.ronda > 1)); $('finRecord').innerHTML = `${svgIcono('trofeo')}¡Nuevo récord!`;
    void quedaban;
    son(gano ? 'victoria' : 'perder', { en: 0.45 });
    luego(() => { $('fin').hidden = false; }, 1300);
  }
  // La fuerza media de unas jugadas (para saber si se gastó una jugada buena contra un escudo).
  const k_medio = jugadas => (jugadas.length ? jugadas.reduce((s, h) => s + h.cuenta.total, 0) / jugadas.length : 0);


  // ================================================================ mis dados, en fichas pequeñas (para el premio y la tienda)
  // Un dado mío: su palo (o la marca de un dado especial), sus habilidades y, en un recuadro de rayitas, cuántas más
  // le caben. «clases»: cómo se ve ahora (valido, marcado, nuevo…).
  const dadito = (d, clases = '', toca = true) => {
    const def = DADOS[d.base], c = def.color || { cuerpo: '#ffffff', tinta: '#18244f' }, libres = libresDe(d);
    const cabeza = def.carta ? `<b>${svgIcono(PALOS[def.palo].icono)}</b>` : `<b>${def.emblema && !ICONOS[def.emblema] ? def.emblema : marcaHtml(def.icono || def.muestra)}</b>`;
    return `<button class="dadito${clases ? ' ' + clases : ''}" type="button" data-k="${d.k}" style="background:${c.cuerpo};color:${c.tinta}" aria-label="${def.nombre}${def.palo ? ' de ' + PALOS[def.palo].nombre : ''}"${toca ? '' : ' tabindex="-1"'}>${cabeza}`
      + `${habilidadesDe(d.caras).map(x => `<i class="hab" style="color:${HABILIDADES_DE_CARA[x].tinta}">${svgIcono(x)}</i>`).join('')}${libres ? `<i class="hueco">${libres}</i>` : ''}</button>`;
  };
  // Todos mis dados: los normales van por palo (de cada palo, primero los que llevan habilidades); los especiales, en una fila debajo.
  function misDadosHtml(clasesDe) {
    const mio = d => dadito(d, clasesDe(d)), normales = corrida.dados.filter(d => DADOS[d.base].carta), sumados = corrida.dados.filter(d => !DADOS[d.base].carta);
    const grupos = Object.keys(PALOS).map(palo => normales.filter(d => DADOS[d.base].palo === palo).sort((a, b) => habilidadesDe(b.caras).length - habilidadesDe(a.caras).length)).filter(g => g.length);
    return `<div class="palos">${grupos.map(g => `<div class="grupo">${g.map(mio).join('')}</div>`).join('')}</div>${sumados.length ? `<div class="sumados">${sumados.map(mio).join('')}</div>` : ''}`;
  }
  // Lo que se apunta en la colección cuando algo llega a mis manos (y los logros que salen de ahí).
  function descubrir() {
    for (const o of corrida.objetos) coleccion.visto('objetos', o);
    for (const f of corrida.fichas) coleccion.visto('fichas', f);
    for (const d of corrida.dados) { if (DADOS_CON_PODER.includes(d.base)) coleccion.visto('dados', d.base); if (habilidadesDe(d.caras).length >= 2) lograr('cargado'); }
    if (corrida.objetos.length >= MAX_OBJETOS) lograr('cinco');
    if (corrida.monedas >= 20) lograr('ahorro');
  }

  // ================================================================ el premio de los tres, antes de cada ronda
  // El ángel, el tío Johnny y el diablo ofrecen algo gratis… a cambio de dados de mi saco, que elijo yo y que no vuelven
  // (Edgar: «las 3 elecciones de bono te quitan x cantidad de dados al hacerte elegir»). Cada tarjeta dice lo que pide
  // y lo que da; también se puede pasar sin perder nada.
  let enPremio = null;                         // lo que ofrecen, a quién elegí, los dados que le doy, el que mejora el ángel y cómo se sale
  const marcaDeArticulo = id => {
    const a = TIENDA[id];
    return a.clase === 'objeto' ? `<span class="ficha pixel">${pix(OBJETOS[a.objeto])}</span>` : a.clase === 'ficha' ? dibujoFicha(a.ficha)
      : a.clase === 'normal' ? sello(`${DADOS[a.dado].lados}${svgIcono(PALOS[a.palo].icono, 'icono palito')}`, '#FAF6F0', PALOS[a.palo].tinta)
        : a.clase === 'dado' ? marcaDeDado(DADOS[a.dado]) : sello(svgIcono(a.icono), '#FAF6F0', a.tinta || '#18244f');
  };
  // Lo que da cada uno, con su dibujo y pocas palabras.
  function loQueDa(quien, o) {
    if (o.que === 'cara') { const h = HABILIDADES_DE_CARA[o.cara]; return `${sello(svgIcono(o.cara), '#FAF6F0', h.tinta)}<span><b>${h.nombre}</b> en el dado que elijas. ${conNombre(h.breve)}.</span>`; }
    if (o.que === 'oro') return `${sello(svgIcono('moneda'), '#FFC928', '#6E4300')}<span><b>+${o.oro} de oro.</b></span>`;
    if (o.que === 'fichas') return `<span class="regalos">${o.fichas.map(dibujoFicha).join('')}</span><span>${o.fichas.map(f => `<b>${nombreFicha(f)}:</b> ${conNombre(FICHAS[f].breve).toLowerCase()}`).join(' · ')} · <b>+${o.oro} de oro</b></span>`;
    if (o.que === 'objeto') { const x = OBJETOS[o.objeto]; return `<span class="ficha pixel">${pix(x)}</span><span><b>${x.nombre}.</b> ${breveDe(x)}.</span>`; }
    const d = DADOS[o.dado];
    return `<span class="regalos">${marcaDeDado(d)}${dibujoFicha(o.ficha)}</span><span><b>Dado ${nombreCorto(d).toLowerCase()}:</b> ${conNombre(d.breve).toLowerCase()} · <b>${nombreFicha(o.ficha)}:</b> ${conNombre(FICHAS[o.ficha].breve).toLowerCase()}</span>`;
  }
  function pintarPremio() {
    const t = enPremio, c = corrida, eligiendo = !!t.quien;
    $('premioTengo').innerHTML = `<span>${svgIcono('saco')}${c.dados.length}</span><span>${svgIcono('moneda')}${c.monedas}</span>`;
    $('tratos').hidden = eligiendo; $('pago').hidden = !eligiendo;
    $('premioPaso').hidden = eligiendo; $('pagoVolver').hidden = !eligiendo; $('pagoDar').hidden = !eligiendo;
    $('premioNota').textContent = eligiendo ? '' : `Tu saco tiene ${c.dados.length} dados. Nunca baja de ${MIN_SACO}.`;
    if (!eligiendo) {
      $('tratos').innerHTML = Object.entries(PERSONAJES).map(([q, p]) => {
        const puede = puedePagar(c, q);
        return `<div class="trato ${q}${puede ? '' : ' no'}"><span class="retrato">${retrato(q)}</span><h3>${p.nombre}</h3><span class="lema">«${p.lema}»</span><span class="pide">${svgIcono('jugada').repeat(p.pide)} Te pide ${plural(p.pide, 'dado', 'dados')}</span>`
          + `<div class="da">${loQueDa(q, t.ofertas[q])}</div><button class="boton" type="button" data-quien="${q}"${puede ? '' : ' disabled'}>${puede ? 'Aceptar' : `Tu saco bajaría de ${MIN_SACO}`}</button></div>`;
      }).join('');
      return;
    }
    // el pago: primero toco los dados que le doy; con el ángel, después toco el dado que mejora
    const p = PERSONAJES[t.quien], o = t.ofertas[t.quien], faltan = p.pide - t.pago.length, sirven = mejorables(c, o, t.pago), mejora = !faltan && !!sirven;
    $('pagoTitulo').innerHTML = `<span class="retrato">${retrato(t.quien)}</span>${mejora ? `¿A qué dado le pone ${o.cara === 'estrella' || o.cara === 'calavera' ? 'la' : 'el'} ${HABILIDADES_DE_CARA[o.cara].nombre.toLowerCase()}?` : `Elige ${plural(p.pide, 'dado', 'dados')} para ${p.nombre}`}`;
    $('pagoPista').textContent = mejora ? (t.k === null ? 'Toca uno de los dados que brillan.' : 'Listo. Puedes tocar otro para cambiar.') : faltan ? `Toca ${faltan === 1 ? 'el dado que le das' : `los ${faltan} dados que le das`}. No vuelven.` : 'Listo.';
    $('pagoDados').innerHTML = misDadosHtml(d => (t.pago.includes(d.k) ? 'marcado valido' : mejora ? (sirven.includes(d.k) ? (t.k === d.k ? 'valido mejora' : 'valido') : '') : 'valido'));
    $('pagoDados').classList.toggle('eligiendo', mejora);
    $('pagoDar').disabled = faltan > 0 || (!!sirven && t.k === null);
    $('pagoDar').textContent = sirven ? 'Dar y mejorar' : `Dar ${plural(p.pide, 'dado', 'dados')}`;
  }
  // «guardadas»: lo que ofrecían en una partida guardada (al continuar no se sortea otra cosa).
  function premioDeLosTres(guardadas = null) {
    const pedido = unaVez('trato') && consulta.has('trato') ? consulta.get('trato') : null;
    enPremio = { ofertas: guardadas || premiosDelServidor(corrida, pedido), quien: null, pago: [], k: null, hecho: null, salir: null };      // ← lo que ofrecen lo sortea el servidor
    pintarPremio(); $('premio').hidden = false; son('abrir');
    guardarPartida('premio');
    return new Promise(r => { enPremio.salir = r; });
  }
  function cerrarPremio() {
    if (!enPremio) return;
    $('premio').hidden = true;
    const salir = enPremio.salir; enPremio = null; salir();
  }
  $('tratos').addEventListener('click', e => {
    const b = e.target.closest('button[data-quien]');
    if (!b || !enPremio || !puedePagar(corrida, b.dataset.quien)) return;
    Object.assign(enPremio, { quien: b.dataset.quien, pago: [], k: null });
    son(b.dataset.quien === 'angel' ? 'angel' : b.dataset.quien === 'diablo' ? 'diablo' : 'johnny'); pintarPremio();
  });
  $('pagoDados').addEventListener('click', e => {
    const b = e.target.closest('.dadito'), t = enPremio;
    if (!b || !t || !t.quien) return;
    const k = +b.dataset.k, p = PERSONAJES[t.quien], sirven = mejorables(corrida, t.ofertas[t.quien], t.pago);
    if (t.pago.includes(k)) { t.pago.splice(t.pago.indexOf(k), 1); t.k = null; son('soltar'); }                    // lo quito del pago
    else if (t.pago.length < p.pide) { t.pago.push(k); if (t.k === k) t.k = null; son('elegir'); }                 // lo doy
    else if (sirven && sirven.includes(k)) { t.k = k; son('encaja'); }                                              // es el que mejora
    else { son('soltar'); return; }
    pintarPremio();
  });
  $('pagoVolver').addEventListener('click', () => { if (!enPremio) return; Object.assign(enPremio, { quien: null, pago: [], k: null }); pintarPremio(); });
  $('pagoDar').addEventListener('click', () => {
    const t = enPremio;
    if (!t || !t.quien) return;
    const res = aceptarPremio(corrida, t.quien, t.ofertas[t.quien], t.pago, t.k);      // ← lo resuelve el servidor
    if (!res) return;
    t.hecho = res; coleccion.visto('tratos', t.quien);
    if (['angel', 'johnny', 'diablo'].every(q => coleccion.tiene('tratos', q))) lograr('tres');
    descubrir();
    son(t.quien === 'angel' ? 'encaja' : t.quien === 'diablo' ? 'premioGrande' : 'comprar'); if (res.oro) son('moneda', { en: 0.2 });
    avisar(res.oro && res.fichas.length < (t.ofertas[t.quien].fichas || []).length + (t.ofertas[t.quien].ficha ? 1 : 0) ? `Trato hecho. Una ficha no te cabía: ${TRATO.porFicha} de oro más.` : 'Trato hecho.', 2200);
    cerrarPremio();
  });
  $('premioPaso').addEventListener('click', () => { if (enPremio) { son('toque'); cerrarPremio(); } });

  // ================================================================ la tienda, entre ronda y ronda
  // Un puesto con su toldo. En el mostrador cuelgan las tablillas con lo que se ofrece (dos objetos, dos fichas y tres
  // dados o mejoras de dados), cada una con su precio: se toca una para ver lo que hace, y se compra con el botón (o,
  // si pide un dado mío, tocando el dado). Debajo, mi mochila: mis objetos y mis fichas (se tocan para venderlos) y mi saco.
  let enTienda = null;                         // lo que se ofrece ahora, la tablilla elegida, lo mío elegido y cómo se sale
  const TITULO = { objeto: 'Objetos', ficha: 'Fichas', dado: 'Dados y habilidades' };
  const nombreDeArticulo = id => (TIENDA[id].clase === 'dado' ? nombreCorto(DADOS[TIENDA[id].dado]) : TIENDA[id].clase === 'ficha' ? nombreFicha(TIENDA[id].ficha) : TIENDA[id].nombre);
  const breveDeArticulo = id => (TIENDA[id].clase === 'objeto' ? breveDe(OBJETOS[TIENDA[id].objeto]) : conNombre(TIENDA[id].breve));
  function pintarTienda(nuevo = null) {
    const t = enTienda, c = corrida, id = t.elegido === null ? null : t.ofertas[t.elegido], validos = id ? objetivos(c, id) : null, puede = !!id && puedeComprar(c, id);
    $('tiendaMonedas').textContent = c.monedas;
    let n = 0;
    $('mostrador').innerHTML = MOSTRADOR.map(([seccion, cuantos]) => {
      const tablas = Array.from({ length: cuantos }, () => {
        const i = n++, x = t.ofertas[i];
        if (!x) return '<span class="tabla vendida" aria-hidden="true"></span>';
        const a = TIENDA[x], cuesta = precioDe(c, x);
        return `<button class="tabla${a.clase === 'objeto' ? ' de-objeto' : ''}${puedeComprar(c, x) ? '' : ' cara'}" type="button" data-i="${i}" data-id="${x}" aria-pressed="${t.elegido === i}">${marcaDeArticulo(x)}<b>${nombreDeArticulo(x)}</b><em class="precio${cuesta < a.precio ? ' rebajado' : ''}">${precio(cuesta)}</em></button>`;
      }).join('');
      return `<div class="estante"><h3>${TITULO[seccion]}</h3><div class="cuelgan">${tablas}</div></div>`;
    }).join('');
    // lo que hace lo que toqué, y el botón para comprarlo o venderlo
    let detalle = '<span class="pista">Toca una tablilla para ver lo que hace. Toca un objeto o una ficha tuya para venderla.</span>';
    if (id) {
      const a = TIENDA[id], d = a.clase === 'dado' ? DADOS[a.dado] : null, cuesta = precioDe(c, id);
      detalle = `${marcaDeArticulo(id)}<span><b>${nombreDeArticulo(id)}.</b> ${breveDeArticulo(id)}.${a.pide && puede ? ' <span class="pista">Toca el dado.</span>' : ''}</span>${d ? `<span class="caras" style="background:${d.color.cuerpo};color:${d.color.tinta}">${carasDe(d)}</span>` : ''}`
        + (a.pide && puede ? '' : `<button class="hacer" id="comprar" type="button"${puede ? '' : ' disabled'}>${puede ? `Comprar ${precio(cuesta)}` : c.monedas < cuesta ? `Te falta oro ${precio(cuesta)}` : 'No se puede'}</button>`);
    } else if (t.mio && t.mio.que === 'objeto') {
      const o = OBJETOS[t.mio.id];
      detalle = `<span class="ficha pixel">${pix(o)}</span><span><b>${o.nombre}.</b> ${breveDe(o)}.</span><button class="hacer vende" id="vender" type="button">Vender ${precio('+' + ventaDe(t.mio.id))}</button>`;
    } else if (t.mio && t.mio.que === 'ficha' && c.fichas[t.mio.i]) {
      const f = c.fichas[t.mio.i];
      detalle = `${dibujoFicha(f)}<span><b>${FICHAS[f].nombre}.</b> ${conNombre(FICHAS[f].breve)}.</span><button class="hacer vende" id="vender" type="button">Vender ${precio('+' + VENTA_DE_FICHA)}</button>`;
    }
    $('detalleTienda').innerHTML = detalle;
    // mi mochila: 5 sitios para objetos y 3 para fichas
    $('tiendaObjetos').innerHTML = c.objetos.map(o => `<button class="sitio${t.mio && t.mio.que === 'objeto' && t.mio.id === o ? ' elegido' : ''}${nuevo === 'objeto:' + o ? ' nuevo' : ''}" type="button" data-objeto="${o}" aria-label="${OBJETOS[o].nombre}">${pix(OBJETOS[o])}</button>`).join('')
      + '<i class="sitio vacio"></i>'.repeat(Math.max(0, MAX_OBJETOS - c.objetos.length));
    $('tiendaFichas').innerHTML = c.fichas.map((f, i) => `<button class="sitio de-ficha${t.mio && t.mio.que === 'ficha' && t.mio.i === i ? ' elegido' : ''}${nuevo === 'ficha:' + i ? ' nuevo' : ''}" type="button" data-ficha="${i}" aria-label="${FICHAS[f].nombre}">${svgFicha(f)}</button>`).join('')
      + '<i class="sitio de-ficha vacio"></i>'.repeat(Math.max(0, MAX_FICHAS - c.fichas.length));
    $('tituloSaco').textContent = `Tu saco · ${c.dados.length} dados`;
    $('misDados').innerHTML = misDadosHtml(d => [validos && validos.includes(d.k) && puede ? 'valido' : '', nuevo === 'dado:' + d.k ? 'nuevo' : ''].filter(Boolean).join(' '));
    $('misDados').classList.toggle('eligiendo', !!validos && puede);
    $('otrasOfertas').disabled = c.monedas < OTRAS_OFERTAS;
    $('sigRonda').textContent = esJefa(c.ronda) ? '¡Jefa! ›' : `Ronda ${c.ronda} ›`;
  }
  // «guardadas»: las ofertas con las que se quedó una partida guardada en la tienda (al continuar no se sortean otras gratis).
  function tienda(guardadas = null) {
    const pedidas = unaVez('oferta') && consulta.has('oferta') ? consulta.get('oferta').split(',') : null;
    enTienda = { ofertas: guardadas ? guardadas.map(x => (TIENDA[x] ? x : null)) : ofertasDelServidor(corrida, pedidas), elegido: null, mio: null, compras: [], ventas: [], cambios: 0, salir: null };      // ← las ofertas las sortea el servidor
    pintarTienda(); $('tienda').hidden = false; son('abrir');
    guardarPartida('tienda');
    return new Promise(r => { enTienda.salir = r; });
  }
  function comprarEnTienda(i, k) {
    const id = enTienda.ofertas[i], antes = corrida.n, a = TIENDA[id];
    if (!id || !comprar(corrida, id, k)) return false;
    enTienda.ofertas[i] = null; enTienda.elegido = null; enTienda.mio = null; enTienda.compras.push({ id, k });
    descubrir();
    pintarTienda(a.clase === 'objeto' ? 'objeto:' + a.objeto : a.clase === 'ficha' ? 'ficha:' + (corrida.fichas.length - 1) : k !== null ? 'dado:' + k : corrida.n > antes ? 'dado:' + (corrida.n - 1) : null);
    latir('tiendaTiene'); son(a.clase === 'cara' || a.clase === 'tinte' ? 'encaja' : a.clase === 'tijera' ? 'tijera' : a.clase === 'objeto' ? 'premio' : 'comprar');
    guardarPartida('tienda');
    return true;
  }
  function venderEnTienda() {
    const t = enTienda, m = t && t.mio;
    if (!m) return false;
    const pudo = m.que === 'objeto' ? vender(corrida, m.id) : venderFicha(corrida, m.i);
    if (!pudo) return false;
    t.ventas.push(m.que === 'objeto' ? m.id : 'ficha'); t.mio = null;
    pintarTienda(); latir('tiendaTiene'); son('moneda'); guardarPartida('tienda');
    return true;
  }
  $('mostrador').addEventListener('click', e => {
    const b = e.target.closest('.tabla[data-i]');
    if (!b || !enTienda) return;
    const i = +b.dataset.i;
    enTienda.elegido = enTienda.elegido === i ? null : i; enTienda.mio = null;
    son(enTienda.elegido === null ? 'soltar' : 'elegir'); pintarTienda();
  });
  $('detalleTienda').addEventListener('click', e => {
    if (!enTienda) return;
    if (e.target.closest('#vender')) { venderEnTienda(); return; }
    if (e.target.closest('#comprar') && enTienda.elegido !== null) comprarEnTienda(enTienda.elegido, null);
  });
  $('misDados').addEventListener('click', e => {
    const b = e.target.closest('.dadito'), t = enTienda;
    if (!b || !t || t.elegido === null) return;
    const id = t.ofertas[t.elegido];
    if (id && TIENDA[id].pide) comprarEnTienda(t.elegido, +b.dataset.k);
  });
  for (const [donde, que] of [['tiendaObjetos', 'objeto'], ['tiendaFichas', 'ficha']]) {
    $(donde).addEventListener('click', e => {
      const b = e.target.closest('.sitio[data-objeto], .sitio[data-ficha]'), t = enTienda;
      if (!b || !t) return;
      const m = que === 'objeto' ? { que, id: b.dataset.objeto } : { que, i: +b.dataset.ficha }, era = t.mio && t.mio.que === que && (que === 'objeto' ? t.mio.id === m.id : t.mio.i === m.i);
      t.mio = era ? null : m; t.elegido = null;
      son(t.mio ? 'elegir' : 'soltar'); pintarTienda();
    });
  }
  $('otrasOfertas').addEventListener('click', () => {
    if (!enTienda || corrida.monedas < OTRAS_OFERTAS) return;
    corrida.monedas -= OTRAS_OFERTAS; enTienda.cambios++; enTienda.elegido = null; enTienda.mio = null;
    enTienda.ofertas = ofertasDelServidor(corrida);                    // ← otras ofertas, también del servidor
    pintarTienda(); son('barajar'); guardarPartida('tienda');
  });
  $('sigRonda').addEventListener('click', () => {
    if (!enTienda) return;
    $('tienda').hidden = true;
    const salir = enTienda.salir; enTienda = null; salir();
  });


  // ================================================================ la partida: 9 rondas
  let corrida = nuevaCorrida();
  // Lo que se lleva la cuenta de toda la partida (para el final): jugadas hechas, la mejor jugada, el golpe más fuerte…
  const marcasNuevas = () => ({ jugadas: 0, mejor: 0, golpe: 0, oro: 0, brutales: 0, rondas: 0 });
  corrida.marcas = marcasNuevas();
  const segundos = () => Math.round((performance.now() - corrida.inicio) / 1000);
  // Se guarda al empezar cada ronda, en el premio y en la tienda: «Continuar» vuelve a ese punto.
  function guardarPartida(donde) {
    const { inicio, ...lleva } = corrida;
    guardado.poner(PARTIDA, { v: 6, donde, corrida: lleva, seg: segundos(), ofertas: donde === 'tienda' && enTienda ? enTienda.ofertas : null, premios: donde === 'premio' && enPremio ? enPremio.ofertas : null });
  }
  // Empieza una partida desde cero. (La primera vez se pueden pedir cosas por la dirección, para pruebas y capturas.)
  // «g»: una partida guardada, para continuarla donde quedó (su ronda, su oro, sus dados y lo que lleva).
  function nuevaPartida(g = null) {
    corrida = nuevaCorrida(); corrida.marcas = marcasNuevas();
    if (g) { Object.assign(corrida, g.corrida); corrida.marcas = { ...marcasNuevas(), ...(g.corrida.marcas || {}) }; corrida.inicio = performance.now() - (g.seg || 0) * 1000; return; }
    if (st.partidas === 0 && DIRECTO) {
      corrida.ronda = Math.max(1, Math.min(RONDAS, +consulta.get('ronda') || 1));
      // ?dados=picas20,corazones20,doble…  cambia los dados con los que se empieza (solo para capturas y pruebas)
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
    tiros.length = 0; movs.length = 0; giros.length = 0;
    for (const d of creados) mundo.escena.remove(d.malla);
    for (let i = 0; i < M.placas.length; i++) quitarPlaca(i);
    creados = []; M.placas = []; M.dados = []; M.casillas = []; M.enLinea = []; enMesa = []; sel.clear();
    for (const t of [...etiquetas]) quitarEtiqueta(t);
    for (let i = 0; i < MESA.maxMano; i++) mundo.marcarRanura(i, false);
    for (const id of ['totalYo', 'totalRival', 'choque']) { $(id).hidden = true; $(id).classList.remove('doble', 'dano', 'cero', 'sin'); marcas[id] = null; }
    pintarDetalle('');
    for (const el of [...$('ui').querySelectorAll('.vuela, .cartelon, .rayos, .velo, .valor')]) el.remove();
    for (const id of ['dedo', 'dedoMano', 'ayudaDado']) $(id).hidden = true;
    $('entrada').hidden = true; sonido.tension(0); $('juego').classList.remove('ultima');
  }
  // LA ENTRADA de la ronda: un letrero grande que pasa («Ronda 2», o «¡Jefa!» en las rondas 3, 6 y 9).
  async function entrada(ronda) {
    const el = $('entrada'), jefa = esJefa(ronda);
    $('entradaSobre').textContent = jefa ? `Ronda ${ronda} de ${RONDAS}` : `${IMO.nombre} · nivel ${ronda}`;
    $('entradaTitulo').textContent = jefa ? '¡Jefa!' : `Ronda ${ronda}`;
    $('entradaBajo').textContent = jefa ? 'ボス バトル' : 'ラウンド';
    el.classList.toggle('jefa', jefa); el.style.animationDuration = dura(1700) + 'ms';
    el.hidden = true; void el.offsetWidth; el.hidden = false;
    son(jefa ? 'jefa' : 'ronda'); if (jefa) temblar(1.2);
    await espera(1500);
    el.hidden = true;
  }
  // Empieza una ronda: mis dados son los de la partida (con lo comprado); a la rival le cae su cuadro.
  async function nuevaRonda() {
    quitarTodo();
    const primera = st.partidas === 0, ronda = corrida.ronda, jefa = esJefa(ronda);
    Object.assign(st, { fase: 'imo', turno: 0, hechas: 0, roja: false, usados: {}, sigue: false, resultado: null, fichaElegida: -1, cuenta: { mejor: 0, golpe: 0, dano: 0, oro: 0, dados: 0, brutales: 0, vueltas: 0, fichas: 0 } });
    st.tope = st.jugadas = jugadasDe(corrida);
    // LA SUERTE DE LA RONDA sale de una semilla que se guarda con la partida: si se cierra el juego y se pulsa
    // «Continuar», la ronda es la misma (el mismo cuadro, el saco barajado igual y las mismas caras). Así no sirve
    // salir y volver a entrar para que toque otra cosa.
    if (corrida.semillaDe !== ronda) { corrida.semilla = nuevaSemilla(); corrida.semillaDe = ronda; }      // ← la decide el servidor
    sembrar(corrida.semilla);
    // el Libro de magia: una ficha al azar al empezar la ronda (si cabe). Una sola por ronda, aunque se salga y se vuelva.
    const sorteada = tengo('libro') ? fichaAlAzar() : null;            // ← la sortea el servidor
    const regalo = sorteada && corrida.libroDe !== ronda && corrida.fichas.length < MAX_FICHAS ? sorteada : null;
    if (sorteada) corrida.libroDe = ronda;
    if (regalo) corrida.fichas.push(regalo);
    descubrir();
    // mis dados: cada uno con sus propias caras (los que son iguales comparten dibujo). Con ?mano=… (por el nombre de
    // su dado de origen) se fija el orden
    const mios = corrida.dados.map(d => ({ tipo: tipoDe('yo', d.base, d.caras), k: d.k }));
    soltarTipos(new Set(mios.map(x => x.tipo)));
    const enOrden = pedidos => {                                        // «picas20» = un dado de ese tipo; «#6» = mi dado número 6
      const quedan = mezclar([...mios]), delante = [];                  // ← el saco lo baraja el servidor
      for (const b of pedidos) { const k = quedan.findIndex(x => (b[0] === '#' ? x.k === +b.slice(1) : DADOS[x.tipo].base === b)); if (k >= 0) delante.push(quedan.splice(k, 1)[0]); }
      return [...delante, ...quedan];
    };
    const todos = enOrden(primera ? (consulta.get('mano') || '').split(',').filter(Boolean) : []).map(x => { const d = crearDado('yo', x.tipo); d.k = x.k; creados.push(d); return d; });
    medirMano();
    const tope = manoDe(corrida), f = formaMano(tope);
    J.yo = { saco: [...todos], usados: [], mano: Array(tope).fill(null), todos, vueltas: vueltasDe(corrida) };
    mundo.ponerMano(tope, f.paso, f.e);
    // la rival de esta ronda: su vida, su cuadro (lo decide el servidor) y, si es la jefa, sus objetos
    const pedidoCuadro = primera && (guion.cuadro !== null || guion.vida) ? { texto: guion.cuadro, vida: guion.vida } : null;
    M.q = cuadroDeLaRival(ronda, { extintor: tengo('extintor') }, pedidoCuadro);      // ← el servidor
    Object.assign(M, { objetos: [...NIVELES[ronda - 1].objetos], gastados: {}, vistos: 0, vidaVista: M.q.vida, defensaVista: null, cerca: false });
    trazarCuadro();
    guardarPartida('ronda');                                           // si se cierra el juego, «Continuar» vuelve al principio de esta ronda
    st.partidas++; historia.length = 0;
    $('decidido').textContent = 'Lo que muestra tu mano ya está decidido'; $('decidido').classList.remove('ok');
    $('suNivel').textContent = jefa ? 'JEFA' : `Nivel ${ronda}`; $('suNivel').classList.toggle('jefa', jefa); $('ronda').textContent = `Ronda ${ronda}/${RONDAS}`;
    pintarEstado(); pintarObjetos(); pintarBoton(); pintarVida();
    // el letrero de la ronda; después la rival saluda (o avisa de que es la jefa), enseña sus objetos y le cae su cuadro
    await entrada(ronda);
    rival.reposo(); reacciona(ronda === 1 ? 'inicio' : jefa ? 'jefa' : esJefa(ronda - 1) ? 'suave' : 'ronda', 2200);
    latir('ronda');
    await espera(900);
    for (const id of M.objetos) { M.vistos++; pintarObjetos(); actua(id, true); son('destapa'); await espera(300); }
    await caeElCuadro();
    if (tengo('extintor')) { actua('extintor'); cartelon(pix(OBJETOS.extintor, 'pix grande'), 'celeste chico', 1000, mundo.aPantalla(M.casillas[0].x, 0.2, M.casillas[0].z)); son('bloqueo'); await espera(420); }
    if (regalo) { actua('libro'); const b = $('misFichas').lastElementChild; if (b) b.classList.add('late'); son('premio'); await espera(320); }
    if (jefa) leccion('jefa', 'Soy la jefa: me caben cuatro dados por casilla y tengo mucha más vida.');
    else if (!(guiando() && conGuia)) reacciona('reto', 2600);
    // llega mi primera mano
    const llegan = llegar(primera ? guion.caras : null);
    pintarEstado();
    await espera(650 + llegan.length * 50);
    turno();
  }
  $('otraVez').addEventListener('click', () => { $('fin').hidden = true; conGuia = false; vez++; nuevaPartida(); nuevaRonda(); });
  $('alMenu').addEventListener('click', salirAlMenu);

  // ================================================================ la portada (el menú de inicio) y la colección
  // Detrás se ven la mesa vacía y la rival, que espera. «Jugar» empieza una partida desde cero; si hay una a medias
  // guardada en el teléfono, «Continuar» la sigue desde el principio de su ronda (o desde el premio o la tienda).
  function pintarPortada() {
    const g = partidaGuardada(), r = guardado.leer(RECORD);
    // con una partida a medias, lo primero es «Continuar»; «Partida nueva» queda debajo, en pequeño
    $('continuar').hidden = !g; if (g) $('continuar').innerHTML = `Continuar<small>Ronda ${g.corrida.ronda} de ${RONDAS}</small>`;
    $('jugar').textContent = g ? 'Partida nueva' : 'Jugar'; $('jugar').classList.toggle('claro', !!g);
    const hay = !!r && (r.gano || r.ronda > 1);
    $('record').hidden = !hay; if (hay) $('record').innerHTML = `${svgIcono('trofeo')}${r.gano ? `Récord: ¡${RONDAS} de ${RONDAS}!` : `Récord: ronda ${r.ronda}`}`;
    const d = coleccion.datos();
    $('verColeccion').textContent = d.logros.length ? `Colección · ${d.logros.length}/${Object.keys(LOGROS).length}` : 'Colección';
  }
  function abrirPortada() {
    pintarPortada(); pintarAjustes();
    st.fase = 'menu'; $('juego').classList.add('en-menu'); $('inicio').hidden = false;
    rival.reposo(); reacciona('menu', 0);
  }
  function empezar(g = null) {
    sonido.despertar(); son('empezar');
    $('inicio').hidden = true; $('juego').classList.remove('en-menu'); rival.callar();
    if (st.partidas > 0 || coleccion.datos().partidas > 0) conGuia = false;      // las flechas de la guía, solo la primera vez
    vez++;
    nuevaPartida(g);
    if (g && g.donde === 'premio') premioDeLosTres(g.premios).then(() => tienda()).then(nuevaRonda);
    else if (g && g.donde === 'tienda') tienda(g.ofertas).then(nuevaRonda);
    else nuevaRonda();
  }
  $('jugar').addEventListener('click', () => empezar());
  $('continuar').addEventListener('click', () => empezar(partidaGuardada()));
  // Salir al menú: lo que estaba a medias en la partida ya no sigue (la partida guardada se queda para «Continuar»).
  function salirAlMenu() {
    vez++;
    for (const id of ['tienda', 'premio', 'resumen', 'fin', 'reglas', 'menuPausa', 'coleccion']) $(id).hidden = true;
    resolverAccion = null; enTienda = null; enPremio = null; salirDelResumen = null; apurado = false; ponerVelocidad();
    sembrar(null);
    quitarTodo();
    J.yo = null; M.q = null; M.objetos = []; M.vistos = 0;
    abrirPortada();
  }
  // LA COLECCIÓN: los objetos, los dados especiales y las fichas que ya tuve (los demás se ven en sombra), mis logros y
  // mis marcas. Se toca un dibujo para ver lo que hace.
  function pintarColeccion() {
    const d = coleccion.datos(), tiene = (clase, id) => d[clase].includes(id);
    $('colObjetos').innerHTML = Object.entries(OBJETOS).map(([id, o]) => `<button class="sitio${tiene('objetos', id) ? '' : ' falta'}" type="button" data-que="objetos" data-id="${id}" aria-label="${o.nombre}">${pix(o)}</button>`).join('');
    $('colCuentaObjetos').textContent = `${Object.keys(OBJETOS).filter(id => tiene('objetos', id)).length}/${Object.keys(OBJETOS).length}`;
    $('colDados').innerHTML = DADOS_CON_PODER.map(id => { const x = DADOS[id]; return `<button class="sitio mini-dado${tiene('dados', id) ? '' : ' falta'}" type="button" data-que="dados" data-id="${id}" aria-label="${x.nombre}"${tiene('dados', id) ? ` style="background:${x.color.cuerpo};color:${x.color.tinta}"` : ''}>${x.emblema && !ICONOS[x.emblema] ? x.emblema : marcaHtml(x.icono || x.muestra)}</button>`; }).join('')
      + Object.keys(FICHAS).map(id => `<button class="sitio de-ficha${tiene('fichas', id) ? '' : ' falta'}" type="button" data-que="fichas" data-id="${id}" aria-label="${FICHAS[id].nombre}">${svgFicha(id)}</button>`).join('');
    $('colCuentaDados').textContent = `${DADOS_CON_PODER.filter(id => tiene('dados', id)).length + Object.keys(FICHAS).filter(id => tiene('fichas', id)).length}/${DADOS_CON_PODER.length + Object.keys(FICHAS).length}`;
    $('colLogros').innerHTML = Object.entries(LOGROS).map(([id, l]) => `<button class="insignia${tiene('logros', id) ? ' ganado' : ''}" type="button" data-que="logros" data-id="${id}">${svgIcono('trofeo')}${l.nombre}</button>`).join('');
    $('colCuentaLogros').textContent = `${d.logros.length}/${Object.keys(LOGROS).length}`;
    $('colMarcas').innerHTML = cifra(d.partidas, 'Partidas') + cifra(d.ronda ? `${d.ronda}/${RONDAS}` : '–', 'Rondas') + cifra(d.jugada || '–', 'Mejor jugada') + cifra(d.golpe || '–', 'Mejor golpe');
    $('colNota').textContent = 'Toca un dibujo o un logro para ver lo que es.';
  }
  $('verColeccion').addEventListener('click', () => { pintarColeccion(); $('coleccion').hidden = false; son('abrir'); });
  $('cerrarColeccion').addEventListener('click', () => { $('coleccion').hidden = true; son('cerrar'); });
  $('coleccion').addEventListener('click', e => {
    const b = e.target.closest('[data-que]');
    if (!b) return;
    const { que, id } = b.dataset, falta = b.classList.contains('falta') ? ' (todavía no lo has tenido)' : '';
    $('colNota').textContent = que === 'logros' ? `${LOGROS[id].nombre}: ${conNombre(LOGROS[id].como).toLowerCase()}${b.classList.contains('ganado') ? ' ✓' : ''}` : que === 'objetos' ? `${OBJETOS[id].nombre}: ${breveDe(OBJETOS[id])}${falta}` : que === 'dados' ? `${DADOS[id].nombre}: ${conNombre(DADOS[id].corto)}${falta}` : `${FICHAS[id].nombre}: ${conNombre(FICHAS[id].breve)}${falta}`;
    son('toque');
  });

  // Para las pruebas automáticas: tocar un dado de mi mano, usar una ficha y mirar cómo va la partida.
  window.__juego = {
    st, J, M, sel, mundo, rival, historia, coleccion,
    tocar: i => alternar(J.yo.mano[i]),
    usarFicha: i => { if (st.fase !== 'elige' || !corrida.fichas[i] || noSePuede(corrida.fichas[i])) return false; st.fichaElegida = -1; responder('ficha:' + i); return true; },
    usarMochi: () => { if (st.fase !== 'elige' || !tengo('mochi') || st.usados.mochi || noCambia('Señorita mochi')) return false; responder('mochi'); return true; },
    darLaVuelta: () => { if (st.fase !== 'elige' || !sel.size || J.yo.vueltas < 1) return false; responder('vuelta'); return true; },
    noSePuede: f => noSePuede(f), noCambia: () => noCambia('Ese dado'),
    mano: () => J.yo.mano.map(d => (d ? d.tipo : null)),
    caras: () => J.yo.mano.map(d => (d ? d.cara : null)),
    ids: () => J.yo.mano.map(d => (d ? d.id : null)),
    llaves: () => J.yo.mano.map(d => (d && d.k !== undefined ? d.k : null)),
    candados: () => J.yo.mano.map(d => !!(d && d.candado)),
    fichas: () => J.yo.mano.map(d => (d && d.ficha ? d.ficha.el.textContent : null)),
    saco: () => ({ dentro: J.yo.saco.length, usados: J.yo.usados.length, mano: enMano().length, todos: J.yo.todos.length, vueltas: J.yo.vueltas }),
    // mi fuerza y su defensa (lo que se ve en la mesa), y su vida (la de las reglas y la que se ve en la barra)
    vistas: () => ({ fuerza: fuerzaVista(), defensa: $('totalRival').hidden ? null : parseInt($('totalRival').textContent, 10), vida: M.vidaVista, vidaTexto: $('vidaNumero').textContent, vidaReal: M.q ? M.q.vida : null }),
    // lo que haría mi jugada de ahora: su fuerza y el daño
    prever: () => { const p = previsto(); return p ? { total: p.cuenta.total, jugada: p.cuenta.jugada ? p.cuenta.jugada.id : null, dano: p.p.dano, vencida: p.p.vencida, duda: p.duda } : null; },
    ultima: () => ({ es: esLaUltima(), clase: $('juego').classList.contains('ultima') }),
    // el cuadro de la rival: lo que dicen las reglas, lo que se ve en cada etiqueta y cuántos dados suyos hay dibujados
    cuadro: () => (M.q ? {
      vida: M.q.vida, vidaMax: M.q.vidaMax, jefa: !!M.q.jefa, pase: !!M.q.pase, segunda: !!M.q.segunda, ahora: st.hechas, objetos: [...M.objetos],
      casillas: M.q.casillas.map((c, i) => ({ defensa: defensaDe(M.q, i), escudos: escudosDe(M.q, i), oro: oroDe(M.q, i), negativos: negativosDe(M.q, i).map(d => d.cara),
        visto: M.casillas[i] && M.casillas[i].etiqueta ? M.casillas[i].etiqueta.el.textContent : null, dibujados: dibujosDe(i).length,
        dados: c.dados.map(d => ({ clase: d.clase, base: d.base, cara: d.cara, vale: d.vale, palo: d.palo, fuera: !!d.fuera })) })),
      enLinea: M.enLinea.filter(x => !x.ido).map(x => ({ clase: x.d.clase, cara: x.d.cara })), tamano: M.e,
      // cuántos de sus dados dibujados no muestran arriba la cara que les tocó (debe ser 0)
      malCaidos: M.dados.filter(x => !x.ido && caraArriba(x.def, x.malla.quaternion) !== x.d.cara).length,
    } : null),
    // la partida de 9 rondas, el premio y la tienda: lo que llevo, las caras de cada dado y lo que se ofrece
    corrida: () => JSON.parse(JSON.stringify(corrida)),
    dado: tipo => ({ base: DADOS[tipo].base || tipo, caras: [...DADOS[tipo].caras] }),
    enTienda: () => !$('tienda').hidden, enPremio: () => !$('premio').hidden, enResumen: () => !$('resumen').hidden, enFin: () => !$('fin').hidden,
    enPortada: () => !$('inicio').hidden,
    sonido, guardado: () => partidaGuardada(), record: () => guardado.leer(RECORD), vez: () => vez, velocidad: () => ({ VEL, agil, apurado }),
    tienda: () => (enTienda ? { ofertas: [...enTienda.ofertas], elegido: enTienda.elegido, mio: enTienda.mio ? { ...enTienda.mio } : null, compras: [...enTienda.compras], ventas: [...enTienda.ventas], cambios: enTienda.cambios } : null),
    premio: () => (enPremio ? { ofertas: JSON.parse(JSON.stringify(enPremio.ofertas)), quien: enPremio.quien, pago: [...enPremio.pago], k: enPremio.k } : null),
  };

  await rival.listo;
  requestAnimationFrame(cuadro);
  if (DIRECTO) {
    nuevaPartida();
    if (consulta.has('premio')) await premioDeLosTres();               // (para capturas) el premio de los tres, nada más empezar
    if (consulta.has('tienda')) await tienda();                        // (para capturas) la tienda, nada más empezar
    nuevaRonda();
  } else abrirPortada();
}

arrancar();
