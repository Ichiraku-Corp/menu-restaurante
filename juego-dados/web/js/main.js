// Mesa de dados 3D · prueba jugable: UNA PARTIDA DE 10 RONDAS de «Choque a la vez», con tienda entre ronda y ronda.
// (Idea de Edgar, 24/12/2026: «empezar desde 0 con dados normales, con espacios para agregar en esos huecos… en una
// tienda cada ronda de 3 de vida. Hazlo así para 10 rondas, en donde escala la dificultad».)
//   · Se empieza desde cero: la baraja de 12 dados (3 de cada palo, con las 52 cartas) solo con sus cartas y 20 HUECOS.
//   · Cada ronda es un duelo a 3 de vida contra la rival de ese nivel (rival.js). Si se pierde una ronda, se acaba la partida.
//   · Al ganar una ronda se cobran monedas y se abre la TIENDA: caras de habilidad para los huecos, dados especiales,
//     duplicadores y otras mejoras (reglas.js). Lo comprado se queda para el resto de la partida.
// La ronda, por dentro, es la de siempre:
//   0. Vuelven al saco los dados usados y los descartados, y llegan 2 dados a cada mano.
//      La cinta: el choque se juega por un premio que está a la vista (golpe, golpe doble o ladrón), y se ven los dos que vienen.
//   1. La rival elige primero, a escondidas: empuja sus dados tapados y ya no los cambia. Se ve cuántos son y CUÁLES son
//      (por su color y su marca), pero no lo que marcan.
//   2. Tú eliges de 1 a 3 dados de tu mano. Antes puedes «Girar» (se lanzan otra vez en tu mano) o «Descartar» (salen y
//      llegan otros del saco).
//   3. Los dos lanzan a la vez. Primero las sumas: lo que valen los dados + la jugada y, con estrella, ×2.
//   4. Luego el golpe: quien saca menos pierde la vida que diga el premio (1, o 2 con el golpe doble), y 1 más si quien gana
//      tiene una calavera. Un escudo guardado para el golpe entero. Con el premio ladrón, quien gana roba además un dado.
// Los dados de la mano YA muestran lo que valen (sale al azar cuando llegan) y se lanzan con ese mismo resultado.
// Habilidad de Imo (Lag, desde la ronda que diga su nivel): un dado de tu mano queda marcado con «−1» y vale 1 menos.
//
// POCO TEXTO (Edgar, 23/12/2026): «el juego debe entenderse por sí solo… todo debe ser más visual que texto». En la pantalla
// de juego no hay párrafos: lo que pasa lo cuentan los dados (se suman, se voltean, vuelan). Solo quedan nombres cortos.
import { puedeDibujar3D } from './compat.js';
import { crearPantalla } from './pantalla.js';
import { crearEscena, MESA, CALIDADES } from './escena.js';
import { TIPOS, formar, texturaDado, texturaTapa, planearTiro, caraArriba, orientacionFinal, apoyo } from './dados.js';
import { IMO, NIVELES, sacoDeNivel, juegaDeNivel, crearRival } from './rival.js';
import { ASPECTOS, ORDEN_ASPECTOS } from './aspectos.js';
import { DADOS, JUGADAS, HABILIDADES, HABILIDADES_DE_CARA, PREMIOS, PALOS, VE_CINTA, DADOS_CON_PODER, VIDA, RONDAS, MANO, MAX_TIRO, GIROS, DESCARTES, ROBA, RAYO, HUECO, TIENDA, OTRAS_OFERTAS, MONEDAS,
  esNumero, valorDe, sitios, contar, cartas, paloDe, aRelanzar, esFloja, decir, emblema, golpe as cuantoGolpea, definir, nuevaCorrida, comprar, puedeComprar, objetivos, premioDeRonda, aprecio, loQueVale, penaDeTerceros } from './reglas.js';
import { svgIcono } from './iconos.js';
import { sortear, chocar, elegir as alAzar, mezclar, premio as premioAlAzar, ofertas as ofertasDelServidor } from './servidor-de-prueba.js';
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
  //   ?mano=picas1,espejo,…   el orden de mi saco en la primera ronda (los 5 primeros son mi mano); ?rival=… el de Imo
  //   ?caras=5.k.2.c.e-2.3.q.c.s   lo que muestran las dos primeras manos: la mía y, tras el guion, la de Imo
  //                           (un número; a, j, q, k = esas cartas; c = calavera, e = estrella, t = trébol, s = escudo,
  //                           w = comodín, h = hueco, n = nada, m = espejo, r = rayo)
  //   ?re=6.6-4               lo que sale al relanzar por el trébol (mis dados y los de Imo)
  //   ?giro=6.k               lo que sale la primera vez que giro dados; ?llegan=5.a  lo que muestran los dados que llegan en mi primer descarte
  //   ?lag=2                  qué hueco de mi mano marca Imo en el primer choque (de 0 a 4)
  //   ?imo=2                  cuántos dados lanza Imo en el primer choque (los primeros de su mano)
  //   ?vida=3-3  ?escudos=0-1 con cuánta vida y cuántos escudos empieza cada uno la primera ronda (yo-rival)
  //   ?cinta=doble,golpe,ladron    los premios de la cinta en la primera ronda, en orden
  //   ?ronda=5                la ronda (y el nivel de Imo) en que empieza la partida; ?monedas=12  con cuántas monedas
  //   ?compras=cara-escudo:0,dado-picante,duplicador:12   lo que ya traigo comprado (artículo y, tras «:», a qué dado mío se le aplica)
  //   ?tienda=1               abre la tienda nada más empezar; ?oferta=cara-estrella,dado-doble,…  lo que ofrece la primera tienda
  const consulta = new URLSearchParams(location.search);
  // Si la dirección pide algo de esto (o «?jugar=1»), se entra directo a jugar, sin pasar por la portada: lo usan las pruebas.
  const DIRECTO = ['jugar', 'ronda', 'tienda', 'mano', 'rival', 'caras', 'compras', 'vida', 'escudos', 'cinta', 'imo', 'lag', 'pose', 'plantilla', 'limpio', 're', 'giro', 'llegan', 'monedas', 'oferta'].some(k => consulta.has(k));
  $('juego').classList.toggle('limpio', consulta.has('limpio'));
  const LETRA = { c: 'calavera', e: 'estrella', t: 'trebol', s: 'escudo', n: 'nada', h: HUECO, m: 'espejo', r: 'rayo', w: 'comodin', a: 'A', j: 'J', q: 'Q', k: 'K' };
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
  const matMisterio = new T.MeshStandardMaterial({ roughness: 0.4, metalness: 0, map: texturaDado(TIPOS.misterio, '#EA5BA6', '#ffffff') });
  // La tapa de un dado que la rival ya empujó: del color de ese dado y con su marca. Se ve cuál es, no lo que marca.
  const tapasDeTipo = {};
  function tapaDe(tipo) {
    const clave = DADOS[tipo].base || tipo;
    if (!tapasDeTipo[clave]) {
      const color = DADOS[clave].colorRival || DADOS[clave].color || ASPECTOS[ORDEN_ASPECTOS[iAspecto]].dadoRival;
      tapasDeTipo[clave] = new T.MeshStandardMaterial({ roughness: 0.4, metalness: 0, map: texturaTapa(color.cuerpo, color.tinta, emblema(clave)) });
    }
    return tapasDeTipo[clave];
  }
  let serie = 0;
  function crearDado(lado, tipo) {
    const malla = new T.Mesh(TIPOS[tipo].geometria, materialDe(lado, tipo));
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
    for (const lado in materiales) for (const id in materiales[lado]) pintarMaterial(lado, id);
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
  for (const id of ['misMonedas', 'tiendaMonedas']) $(id).insertAdjacentHTML('beforebegin', svgIcono('moneda'));
  $('otrasOfertas').innerHTML = `${svgIcono('giro')}<span>${svgIcono('moneda')}${OTRAS_OFERTAS}</span>`;
  const lagDef = HABILIDADES[IMO.habilidad] || null;
  let habilidad = null;                        // la habilidad de la rival en esta ronda (en las primeras rondas todavía no la usa)
  if (lagDef) $('suHabilidad').textContent = `${lagDef.nombre} ${lagDef.marca || ''}`.trim();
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
  const precio = n => `${svgIcono('moneda')}${n}`;
  $('listaPartida').innerHTML = fila(ficha(RONDAS), `${RONDAS} rondas, cada vez más difíciles`) + fila(ficha(svgIcono('corazon'), '#FAF6F0', '#EA5BA6'), `Cada ronda, a ${VIDA} de vida`)
    + fila(ficha(svgIcono('moneda'), '#FFC928'), 'Al ganar: monedas y tienda');
  $('listaChoque').innerHTML = fila(ficha('?', '#EA5BA6', '#fff'), `${IMO.nombre} elige primero, tapada`) + fila(ficha(MAX_TIRO), `Lanza hasta ${MAX_TIRO} dados`) + fila(ficha('+'), 'Gana la suma más alta')
    + (lagDef ? fila(ficha(lagDef.marca, '#7a2f9e', '#fff'), `<b>${lagDef.nombre}.</b> ${lagDef.breve}`) : '');
  $('listaPremios').innerHTML = Object.entries(PREMIOS).map(([id, pr]) => fila(fichaPremio(id), pr.breve, '', 'con-premio')).join('');
  $('listaValores').innerHTML = `<li class="valen"><span>${naipe(2)}–${naipe(10)} <b>= su número</b></span><span>${naipe('J')}${naipe('Q')}${naipe('K')} <b>= 10</b></span><span>${naipe('A')} <b>= 11</b></span></li>`
    + fila(ficha(svgIcono('hueco'), '#FAF6F0', '#8a93b8'), '<b>Hueco.</b> Se llena en la tienda');
  $('listaJugadas').innerHTML = JUGADAS.filter(j => j.dados <= MAX_TIRO).reverse().map(j => `<li class="jugada"><span class="ejemplo">${EJEMPLO[j.id].map(([c, palo]) => naipe(c, palo)).join('')}</span><b>${j.nombre}</b><em>+${j.bono}</em></li>`).join('');
  $('listaCambios').innerHTML = fila(ficha(svgIcono('giro')), '<b>Girar.</b> Lanza otra vez', '×' + GIROS) + fila(ficha(svgIcono('cambio')), '<b>Descartar.</b> Trae otros dados', '×' + DESCARTES)
    + fila(ficha(svgIcono('saco')), `Cada turno llegan ${ROBA} dados`);
  // La segunda página: lo que se vende en la tienda, con su precio.
  const marcaDeArticulo = id => {
    const a = TIENDA[id], d = a.clase === 'dado' ? DADOS[a.dado] : null;
    return d ? ficha(marcaHtml(d.icono || d.muestra), d.color.cuerpo, d.color.tinta) : ficha(svgIcono(a.icono), '#FAF6F0', a.tinta || '#18244f');
  };
  const nombreDeArticulo = id => (TIENDA[id].clase === 'dado' ? nombreCorto(DADOS[TIENDA[id].dado]) : TIENDA[id].nombre);
  for (const [lista, clases] of [['tiendaCaras', ['cara']], ['tiendaDados', ['dado']], ['tiendaMejoras', ['duplicador', 'tijera', 'mejora']]]) {
    $(lista).innerHTML = Object.keys(TIENDA).filter(id => clases.includes(TIENDA[id].clase)).map(id => fila(marcaDeArticulo(id), `<b>${nombreDeArticulo(id)}.</b> ${TIENDA[id].breve}`, precio(TIENDA[id].precio))).join('');
  }
  // --- el menú de pausa: sonido, pantalla completa, reglas y salir. Al pie quedan los botones de la prueba técnica
  //     (calidad, rival de medidas y aspecto de la mesa), pequeños, para que no estorben ---
  $('pausa').innerHTML = svgIcono('pausa');
  $('pausa').addEventListener('click', () => { pintarAjustes(); $('menuPausa').hidden = false; son('abrir'); });
  $('seguir').addEventListener('click', () => { $('menuPausa').hidden = true; son('cerrar'); });
  $('salir').addEventListener('click', () => { $('menuPausa').hidden = true; salirAlMenu(); });
  // La hoja de reglas tiene dos páginas: cómo se juega (la partida, el choque, las cartas y las jugadas) y lo que vende la tienda.
  const hojaDeReglas = dos => { $('reglas1').hidden = dos; $('reglas2').hidden = !dos; $('otraHoja').textContent = dos ? '‹ Cómo se juega' : 'La tienda ›'; };
  for (const id of ['como', 'comoInicio', 'reglasPausa']) $(id).addEventListener('click', () => { hojaDeReglas(false); $('reglas').hidden = false; son('abrir'); });
  $('otraHoja').addEventListener('click', () => { hojaDeReglas($('reglas2').hidden); son('hoja'); });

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
    const bien = g && g.v === 2 && c && c.ronda >= 1 && c.ronda <= RONDAS && Array.isArray(c.dados) && c.dados.length >= 1
      && c.dados.every(d => d && DADOS[d.base] && Array.isArray(d.caras) && d.caras.length === DADOS[d.base].caras.length) && ['ronda', 'tienda'].includes(g.donde);
    return bien ? g : null;
  }
  $('cerrarReglas').addEventListener('click', () => { $('reglas').hidden = true; son('cerrar'); });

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
      for (o.g = o.g || 0; o.g < o.plan.golpes.length && t >= o.plan.golpes[o.g].t; o.g++) son('dado', { fuerza: o.plan.golpes[o.g].f * (o.lejos ? 0.55 : 1), junto: true });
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
  const guiando = () => conGuia && corrida.ronda === 1 && st.turno <= 4;      // la guía, solo en la primera ronda de la primera partida
  const accion = () => new Promise(r => { resolverAccion = r; });       // espera a que toque un botón
  const responder = que => { if (resolverAccion) { const r = resolverAccion; resolverAccion = null; r(que); } };
  // Lo que se dice de un dado de mi mano al tocarlo: casi nada. Una carta se explica sola; de una cara de habilidad o de
  // un dado especial, cuatro o cinco palabras (Edgar pidió poco texto).
  const textoDe = d => (d.cara === HUECO ? 'Hueco: se llena en la tienda' : HABILIDADES_DE_CARA[d.cara] ? `${HABILIDADES_DE_CARA[d.cara].nombre}: ${HABILIDADES_DE_CARA[d.cara].corto.toLowerCase()}` : d.regla.breve ? `${nombreCorto(d.regla)}: ${d.regla.breve.toLowerCase()}` : '');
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
    $('misMonedas').textContent = corrida.monedas;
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
    else if (st.fase === 'fin') texto = st.sigue ? '¡Ronda ganada!' : 'Fin de la partida';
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
    luego(() => mover(d.malla, { x: p.x, y, z: p.z }, ms / 2000, 1), dura(ms / 2));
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
    son(PREMIOS[id].golpe >= 2 || PREMIOS[id].roba ? 'premioGrande' : 'premio');
    el.animate(calma ? [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }]
      : [{ transform: 'translate(-50%, -50%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%, -50%) scale(1.1)', opacity: 1, offset: 0.13 }, { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.2 },
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.74 }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.28)`, opacity: 0.25 }],
    { duration: dura(1750), easing: 'ease-in-out' }).onfinish = () => { el.remove(); latir('cinta'); };
  }
  // El premio sale de la cinta y cae sobre quien perdió el choque.
  function premioVuela(hasta, ms = 480) { $('cinta').classList.add('vacia'); son('vuela'); volar(fichaPremio(st.cinta[0]), 'grande', centroDe('premio0'), hasta, ms); }
  // La cinta avanza: el premio jugado se fue, los otros dos bajan un puesto y entra uno nuevo.
  function avanzarCinta() { st.cinta.shift(); st.cinta.push(sigPremio()); pintarCinta(VE_CINTA - 1); son('cinta'); }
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
      son('llega', { en: (tarda + 0.1) / VEL, junto: true });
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
    son(sel.has(d) ? 'elegir' : 'soltar');
    ayuda(sel.has(d) ? textoDe(d) : '');       // se pueden elegir los 5 para girar o descartar, pero al choque van 3 como mucho (lo dice el botón)
    pintarSeleccion(); pintarBoton();
    senalar(sel.size ? 'boton' : 'mano');
  }
  // Tocar un dado: de mi mano, para elegirlo; de la mano de la rival, para saber qué es.
  $('juego').addEventListener('pointerdown', e => {
    if (!J.yo || e.target.closest('button, .fin, .portada')) return;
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
    d.menos = 1; d.marca = insignia(d, 'lag'); son('lag');
    if (!calma) volar('−1', 'rosa', mundo.aPantalla(0, 0.9, MESA.borde), mundo.aPantalla(hueco('yo', d.ranura).x, 0.3, MESA.filaMano), 520);
  }

  // --- girar: los dados elegidos se lanzan otra vez en la mano: se voltean y cambia lo que muestran. Gasta 1 giro, sean 1 o 5 dados ---
  async function girar() {
    const grupo = [...sel].sort((a, b) => a.ranura - b.ranura), fase = st.fase, antes = grupo.map(d => d.cara);
    if (!grupo.length || J.yo.giros < 1) return;
    J.yo.giros--; st.fase = 'gira'; sel.clear(); pintarSeleccion(); pintarBoton(); pintarEstado(); senalar(null); ayuda('');
    const caras = sortear(grupo.map(d => d.tipo), unaVez('giro') && st.partidas === 1 ? guion.giro : null);     // ← el servidor decide
    historia.push({ turno: st.turno, que: 'gira', lado: 'yo', ids: grupo.map(d => d.id), antes, despues: caras, quedan: J.yo.giros });
    latir('placaYo'); son('girar');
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
    latir('placaYo'); son('descartar');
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
    son('lanzar');
    return Promise.all(grupo.map((d, i) => {
      const h = hueco(lado, d.ranura);
      J[lado].mano[d.ranura] = null;
      soltar(d.malla);
      if (mios) { mundo.marcarRanura(d.ranura, false); quitarEtiqueta(d.insignia); quitarEtiqueta(d.marca); d.insignia = d.marca = null; }
      else if (d.oculto) {                                           // el cubo con «?» se destapa donde lo dejó al empujarlo: aparece el dado de verdad
        const tapa = tapas[d.ranura], e = tapa.scale.x;
        d.malla.position.set(tapa.position.x, d.y0 * e, tapa.position.z); d.malla.scale.setScalar(e); d.malla.quaternion.copy(d.q);
        tapar(d.ranura, false); son('destapa');
      }
      d.oculto = false; d.ranura = -1; d.malla.visible = true;
      // cada dado ocupa el siguiente lugar libre, del centro hacia afuera; el de más a la izquierda de mi mano cae más a la izquierda
      const lugar = ya + (mios ? n - 1 - i : i);
      d.sitio = { x: (mios ? -1 : 1) * (PRIMERO + lugar * separa), z: MESA.fila + (Math.random() - 0.5) * 0.07 };
      const p = d.malla.position, e0 = d.malla.scale.x;
      const plan = planearTiro(d.def, { desde: { x: p.x, z: p.z }, hasta: d.sitio, valor: d.cara, alto0: Math.max(0, p.y - d.y0), arco: mios ? 0.3 : 0.24, giroInicial: d.malla.quaternion.clone() });
      enMesa.push(d);
      return new Promise(fin => tiros.push({ malla: d.malla, plan, t0: ahora + i * 70, e0, fin, lejos: !mios }));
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
    let corre = 0, cuantos = 0;
    ponerTotal(lado, 0);
    await espera(180);
    const orden = [...grupo].sort((a, b) => Math.abs(b.sitio.x) - Math.abs(a.sitio.x));      // de afuera hacia el centro, hacia el total
    for (const d of orden) {
      if (d.cara === 'espejo') {                                      // el espejo copia lo más alto del rival: el número cruza la mesa hasta él
        const origen = enMesa.filter(x => x.lado !== lado && typeof x.vale === 'number').sort((a, b) => b.vale - a.vale)[0];
        latirDado(d, 1.4, 460, 0.1); son('espejo');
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
        latirDado(d, 1.4, 460, 0.1); son('comodin');
        if (origen) { latirDado(origen, 1.25, 360); volar(`${decir(d.rango)}${palito(d)}`, 'rosa', puntoDado(origen), puntoDado(d), 460); await espera(400); }
        etiquetar(d, d.vale, 'comodin');
        await espera(330);
      }
      if (d.cara === 'rayo') {                                        // el rayo del dado crítico: vale 20, y se nota
        latirDado(d, 1.7, 560, 0.2); son('rayo');
        cartelon(lado, `${svgIcono('rayo')} <b>+${RAYO}</b>`, 'oro grande', 1250); velo('amarillo', 420); temblar(1.5); rayos(puntoDado(d), 'oro', 800);
        etiquetar(d, RAYO, 'suerte');
        await espera(520);
      }
      if (typeof d.vale !== 'number') { latirDado(d, 1.16, 220); await espera(110); continue; }
      if (d.menos && esNumero(d.cara) && d.vale !== valorDe(d.cara)) {      // la marca de la rival: el dado pierde 1 delante de todos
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
      corre += d.vale; ponerTotal(lado, corre); son('cuenta', { n: cuantos++ });
      await espera(120);
    }
    if (c.jugada) {
      await espera(260);
      const veces = {}; for (const d of grupo) if (typeof d.vale === 'number' && d.rango !== null && d.rango !== undefined) veces[d.rango] = (veces[d.rango] || 0) + 1;
      const iguales = c.jugada.id === 'par' || c.jugada.id === 'trio';      // en el par y el trío saltan las cartas iguales; en la escalera y el color, todas
      for (const d of grupo) if (typeof d.vale === 'number' && (!iguales || veces[d.rango] > 1)) latirDado(d, 1.42, 420, 0.1);
      cartelon(lado, `${c.jugada.nombre} <b>+${c.bono}</b>`, 'oro'); son('jugada', { nivel: [...JUGADAS].sort((a, b) => a.bono - b.bono).findIndex(j => j.id === c.jugada.id) + 1 });
      await espera(330);
      corre += c.bono; ponerTotal(lado, corre, 1.5);
      v.formula = `${c.suma} +${c.bono}`; pintarDetalle(lado);
      await espera(520);
    }
    if (c.doble) {                                                    // la estrella: el total se dispara al doble
      await espera(220);
      for (const d of grupo) if (d.cara === 'estrella') latirDado(d, 1.6, 520, 0.18);
      cartelon(lado, `${svgIcono('estrella')} <b>×2</b>`, 'oro grande', 1300); son('estrella');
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
      cartelon(lado, `${svgIcono('calavera')} <b>+1</b>`, 'morado'); son('calavera');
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
    J[lado].escudos += n; pintarEstado(); son('escudo');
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
      cartelon(lado, svgIcono('trebol'), 'verde'); son('trebol');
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
    cartelon(gana, svgIcono('ladron'), 'noche', 1150); son('robar');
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
    reacciona(gana === 'yo' ? 'robada' : 'roba', 2600);
  }

  // --- el choque: la rival elige primero, a escondidas; después elijo yo; y lanzamos a la vez ---
  // La guía del primer choque es una sola frase corta; lo demás lo enseñan las flechas y los dados.
  const GUIA = { 1: 'Toca tus dados y lanza.' };
  // Lo que elige la rival. Ella sí ve lo que valen sus dados, pero no lo que voy a lanzar yo.
  const cuantoSuma = grupo => { const c = cartas(grupo.map(d => d.tipo), grupo.map(d => d.cara), [], 8); return contar(c.valores, c.palos, c.rangos).total; };      // a ojo: su espejo copiará un 8
  function grupos(mano, tope) {                // todos los grupos posibles de 1 a «tope» dados de su mano
    const todos = [];
    for (let m = 1; m < (1 << mano.length); m++) {
      const g = mano.filter((_, i) => m & (1 << i));
      if (g.length <= tope) todos.push(g);
    }
    return todos;
  }
  // Cómo juega: mira la cinta. Con un golpe doble en juego se lanza más («grande»); si el golpe doble es el premio que
  // viene, suelta poco y guarda («guarda»). Los números de cada modo están en rival.js, y su nivel dice cuántas veces se
  // descuida y juega sin pensar. Usa sus caras de habilidad con sentido común (ver «aprecio» en reglas.js).
  function iaElige(mano) {
    if (guion.imo && st.partidas === 1 && unaVez('imo')) return mano.slice(0, guion.imo);
    const grande = id => PREMIOS[id].golpe >= 2, modo = grande(st.cinta[0]) ? 'grande' : grande(st.cinta[1]) ? 'guarda' : 'normal';
    const e = st.juega[modo], r = Math.random(), todos = grupos(mano, MAX_TIRO), conEsc = J.rival.escudos > 0;
    const aprecia = g => aprecio(g.map(d => d.tipo), g.map(d => d.cara), [], 8, { conEscudo: conEsc });
    st.modoRival = modo;
    if (r < e.todo) return todos.filter(g => g.length === Math.min(MAX_TIRO, mano.length)).sort((a, b) => aprecia(b) - aprecia(a))[0];      // va con todo
    if (r < e.todo + e.suelta) return [mano.find(d => d.cara === 'escudo' && Math.random() < 0.5) || [...mano].sort((a, b) => loQueVale(a.cara, conEsc) - loQueVale(b.cara, conEsc))[0]];   // suelta poco y guarda lo bueno
    if (r < e.todo + e.suelta + e.azar) return barajar([...mano]).slice(0, 1 + Math.floor(Math.random() * Math.min(2, mano.length)));       // un descuido: juega sin pensar
    // lo sensato: sus dos mejores dados; un tercero bueno solo si de verdad suma, y los que no valen nada, de paso, para hacer sitio
    return todos.map(g => ({ g, v: aprecia(g) - (g.length < 2 && mano.length >= 2 ? 99 : penaDeTerceros(g.map(d => d.cara), e.tercero, conEsc)) })).sort((a, b) => b.v - a.v)[0].g;
  }
  // La rival también gira sus dados (si su nivel le da giros): con dos o más dados flojos en la mano, los lanza otra vez.
  // Se ve que lo hace y cuántos gira; no lo que le sale.
  const esFlojo = d => esFloja(d.cara);
  const brincar = (m, alto = 0.14, ms = 380) => { const p = m.position.clone(); mover(m, { x: p.x, y: p.y + alto, z: p.z }, ms / 2000); luego(() => mover(m, p, ms / 2000), dura(ms / 2)); };
  async function giraRival() {
    const j = J.rival, flojos = enMano('rival').filter(esFlojo);
    if (j.giros < 1 || flojos.length < 2) return;
    if (guion.imo && st.partidas === 1 && st.turno === 1) return;      // en las capturas de una jugada concreta (?imo=…) no cambia su mano
    j.giros--;
    const antes = flojos.map(d => d.cara), caras = sortear(flojos.map(d => d.tipo));      // ← el servidor decide lo que sale
    historia.push({ turno: st.turno, que: 'gira', lado: 'rival', ids: flojos.map(d => d.id), antes, despues: caras, quedan: j.giros });
    reacciona('descarta', 2200); latir('placaRival'); pintarEstado();
    cartelon('rival', `↻ <b>${flojos.length}</b>`, 'noche', 1000, mundo.aPantalla(MESA.manoRival.x, 0.42, MESA.manoRival.z));
    for (const d of flojos) brincar(d.oculto ? tapas[d.ranura] : d.malla);
    son('girar');
    await espera(480);
    flojos.forEach((d, i) => {
      d.cara = caras[i]; posar(d);
      if (!d.oculto) { const h = hueco('rival', d.ranura); soltar(d.malla); d.malla.quaternion.copy(d.q); d.malla.position.set(h.x, d.y0 * h.e, h.z); }      // un dado mío que me robó: se ve lo que le salió
    });
    await espera(240);
  }
  // La cara que pone al elegir es una pista: confiada si va fuerte para los dados que empujó, preocupada si va floja
  // (los números, en su nivel). Casi siempre es verdad; a veces finge.
  function pista(grupo) {
    const t = cuantoSuma(grupo), k = Math.max(0, Math.min(MAX_TIRO, grupo.length) - 1), de = t >= st.pista.confia[k] ? 'confia' : t <= st.pista.duda[k] ? 'duda' : 'elige';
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
      luego(() => {
        if (J.rival.mano[d.ranura] !== d) return;
        if (d.oculto) m.material = tapaDe(d.tipo);
        mover(m, { x: MESA.manoRival.x + (k - (grupo.length - 1) / 2) * EMPUJE.paso, y, z: h.z + EMPUJE.z }, 0.32, e);
        son('empuja', { junto: true });
      }, dura(460 + k * 90));
    });
  }

  async function turno() {
    st.turno++;
    limpiarMesa(); pintarEstado();
    $('ronda').textContent = `Ronda ${corrida.ronda}/${RONDAS}`;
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
    luego(() => { if (st.fase === 'elige') reacciona(momento, g ? 0 : 3400, g || ''); }, dura(400));
    // 2. yo elijo de 1 a 3 dados (antes puedo girar o descartar)
    st.fase = 'elige'; sel.clear(); pintarSeleccion(); pintarBoton(); senalar('mano');
    await decidir();
    senalar(null);
    const mios = [...sel].sort((a, b) => a.ranura - b.ranura);
    sel.clear(); st.fase = 'lanzando'; pintarBoton();
    // 3. los dos lanzan a la vez. El servidor resuelve el choque entero (el espejo de uno copia el dado más alto del otro)
    reacciona('tira', 1400);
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
      cartel('Empate', 'empate'); son('empate'); reacciona('empate_choque', 3000);
      $('premio0').classList.add('sale');
    } else {
      const ganoYo = tY > tR, gana = ganoYo ? 'yo' : 'rival', pierde = ganoYo ? 'rival' : 'yo';
      const cuanto = cuantoGolpea((ganoYo ? mio : suyo).cuenta, premio);
      cartel(ganoYo ? '¡Ganas!' : `Gana ${IMO.nombre}`, ganoYo ? 'gano' : 'pierdo'); son(ganoYo ? 'gana' : 'pierde');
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
        cartelon(gana, `${svgIcono('fuego')}${svgIcono('escudo')}`, 'fuego', 1150); son('fuego'); rayos(centroDe(placa), 'rojo', 800); temblar(1.1);
        pintarEstado();
        await espera(680);
      }
      if (J[pierde].escudos > 0 && !reg.quemado) {                    // el escudo para el golpe entero
        J[pierde].escudos--; reg.bloqueado = true; son('bloqueo');
        rayos(centroDe(placa), 'celeste', 800);
        flotar('0', ganoYo ? 'en-rival' : 'en-mi');
      } else {
        J[pierde].vida = Math.max(0, J[pierde].vida - cuanto); son('golpe', { fuerza: cuanto }); son('corazon', { en: 0.12 });
        flotar('−' + cuanto, ganoYo ? 'en-rival' : 'en-mi');
        temblar(cuanto >= 2 ? 2 : 1); if (!ganoYo) velo('rosa');
      }
      latir(placa);
      if (reg.bloqueado) reacciona(ganoYo ? 'escudo' : 'pierde_choque', 3200);
      else if (ganoYo) reacciona(J.rival.vida <= 0 ? (corrida.ronda === RONDAS ? 'pierde_todo' : 'pierde') : J.rival.vida <= 1 ? 'vida_baja' : 'pierde_choque', 2800);
      else reacciona(J.yo.vida <= 0 ? 'gana' : 'gana_choque', 2800);
      // lo demás que se lleva quien ganó, si la partida sigue: el dulce cura, y el ladrón (el dado o el premio) roba un dado
      if (J[pierde].vida > 0 && pod.includes('dulce') && J[gana].vida < J[gana].tope) {
        await espera(560);
        const d = dadosGana.find(x => x.regla.poder === 'dulce');
        latirDado(d, 1.5, 460, 0.12); cartelon(gana, `${svgIcono('corazon')} <b>+1</b>`, 'dulce', 1150);
        volar(svgIcono('corazon'), 'rosa grande', puntoDado(d), centroDe(miPlaca), 560);
        await espera(520);
        J[gana].vida++; reg.cura = true; pintarEstado(); son('cura'); latir(miPlaca); rayos(centroDe(miPlaca), 'rosa', 700);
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

  // La ronda termina cuando alguien se queda sin vida. Si la gano, cobro y paso por la tienda; si era la última, gané la
  // partida. Si la pierdo, se acaba la partida.
  function fin() {
    const gano = J.yo.vida > J.rival.vida;
    st.sigue = gano && corrida.ronda < RONDAS;                         // gané la ronda y quedan más: la partida sigue
    st.fase = 'fin'; pintarBoton(); senalar(null);
    for (const d of [...J.yo.todos, ...J.rival.todos]) if (d.menos) { d.menos = 0; quitarEtiqueta(d.marca); d.marca = null; }
    st.resultado = { ronda: corrida.ronda, gano, choques: st.turno, premio: 0 };
    if (gano && corrida.ronda < RONDAS) return ganarRonda();
    const seg = segundos(), duro = seg >= 60 ? `${Math.floor(seg / 60)} min ${seg % 60} s` : `${seg} s`;
    st.duro = seg;
    guardado.poner(PARTIDA, null);                                      // la partida terminó: ya no hay nada que continuar
    // el récord: la ronda más lejana a la que se llegó; y si se ganó la partida entera, el menor tiempo
    const antes = guardado.leer(RECORD), mejor = !antes || (gano ? !antes.gano || seg < antes.seg : !antes.gano && corrida.ronda > antes.ronda);
    if (mejor) guardado.poner(RECORD, { ronda: corrida.ronda, gano, seg });
    $('finTitulo').textContent = gano ? '¡Ganaste!' : 'Perdiste';
    $('finTexto').textContent = `${gano ? `${RONDAS} de ${RONDAS}` : `Ronda ${corrida.ronda} de ${RONDAS}`} · ${duro}`;
    $('finRecord').hidden = !(mejor && (gano || corrida.ronda > 1)); $('finRecord').innerHTML = `${svgIcono('trofeo')}¡Nuevo récord!`;
    son(gano ? 'victoria' : 'perder', { en: 0.45 });
    luego(() => { $('fin').hidden = false; }, 900);
  }
  // Gané la ronda: las monedas vuelan a mi placa (4, y 1 más por cada corazón que me queda), y se abre la tienda.
  async function ganarRonda() {
    const premio = premioDeRonda(J.yo.vida);
    st.resultado.premio = premio;
    son('rondaGanada', { en: 0.35 });
    await espera(900);
    volar(`${svgIcono('moneda')} +${premio}`, 'suma grande', mundo.aPantalla(0, 0.5, MESA.fila), centroDe('monedasYo'), 700);
    await espera(640);
    corrida.monedas += premio; pintarEstado(); latir('monedasYo'); son('moneda');
    await espera(700);
    corrida.ronda++;
    await tienda();
    nuevaRonda();
  }

  // ================================================================ la tienda, entre ronda y ronda
  // Arriba, las ofertas (las sortea el servidor). Abajo, mis dados, cada uno con sus caras: los huecos se ven vacíos.
  // Un artículo que pide un dado (una cara para un hueco, el duplicador, la tijera) se toca primero y después se toca el dado.
  let enTienda = null;                         // lo que se ofrece ahora, el artículo elegido y cómo se sale
  const DE_INICIO = nuevaCorrida().n;          // los dados con los que se empieza (los que se compran después llevan un número mayor)
  const cartaDeTienda = (id, i) => {
    const a = TIENDA[id], d = a.clase === 'dado' ? DADOS[a.dado] : null, elegida = enTienda.elegido === i;
    return `<button class="carta" type="button" data-i="${i}" data-id="${id}" aria-pressed="${elegida}"${puedeComprar(corrida, id) ? '' : ' disabled'}>${marcaDeArticulo(id)}<b>${nombreDeArticulo(id)}</b>`
      + `${d ? `<span class="caras" style="background:${d.color.cuerpo};color:${d.color.tinta}">${carasDe(d)}</span>` : ''}<span>${a.breve}</span><em class="precio">${precio(a.precio)}</em></button>`;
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
    $('tiendaTengo').innerHTML = `<span>${svgIcono('corazon')}${corrida.vida}</span><span>${svgIcono('giro')}${corrida.giros}</span><span>${svgIcono('cambio')}${corrida.descartes}</span>${corrida.escudo ? `<span>${svgIcono('escudo')}${corrida.escudo}</span>` : ''}`;
    $('ofertas').innerHTML = t.ofertas.map((x, i) => (x ? cartaDeTienda(x, i) : '<span class="carta vendida" aria-hidden="true"></span>')).join('');
    // los 12 dados con los que se empieza van por palo, en columnas; los que se suman después (especiales y copias), en una fila debajo
    const mios = d => dadito(d, validos.includes(d.k)), deInicio = corrida.dados.filter(d => d.k < DE_INICIO), sumados = corrida.dados.filter(d => d.k >= DE_INICIO);
    const grupos = Object.keys(PALOS).map(palo => deInicio.filter(d => DADOS[d.base].palo === palo)).filter(g => g.length);
    $('misDados').innerHTML = `<div class="palos">${grupos.map(g => `<div class="grupo">${g.map(mios).join('')}</div>`).join('')}</div>${sumados.length ? `<div class="sumados">${sumados.map(mios).join('')}</div>` : ''}`;
    $('misDados').classList.toggle('eligiendo', !!id);
    if (nuevo !== null) { const el = $('misDados').querySelector(`[data-k="${nuevo}"]`); if (el) el.classList.add('nuevo'); }
    $('otrasOfertas').disabled = corrida.monedas < OTRAS_OFERTAS;
    $('sigRonda').textContent = `Ronda ${corrida.ronda} ›`;
  }
  // «guardadas»: las ofertas con las que se quedó una partida guardada en la tienda (al continuar no se sortean otras gratis).
  function tienda(guardadas = null) {
    const pedidas = unaVez('oferta') && consulta.has('oferta') ? consulta.get('oferta').split(',') : null;
    enTienda = { ofertas: guardadas ? guardadas.map(x => (TIENDA[x] ? x : null)) : ofertasDelServidor(corrida, pedidas), elegido: null, compras: [], cambios: 0, salir: null };      // ← las ofertas las sortea el servidor
    pintarTienda(); $('tienda').hidden = false; son('abrir');
    guardarPartida('tienda');
    return new Promise(r => { enTienda.salir = r; });
  }
  function comprarEnTienda(i, k) {
    const id = enTienda.ofertas[i], antes = corrida.n;
    if (!id || !comprar(corrida, id, k)) return false;
    enTienda.ofertas[i] = null; enTienda.elegido = null; enTienda.compras.push({ id, k });
    pintarTienda(TIENDA[id].clase === 'cara' ? k : corrida.n > antes ? corrida.n - 1 : null);
    latir('tiendaTiene'); son(TIENDA[id].clase === 'cara' ? 'encaja' : TIENDA[id].clase === 'tijera' ? 'tijera' : 'comprar');
    guardarPartida('tienda');
    return true;
  }
  $('ofertas').addEventListener('click', e => {
    const c = e.target.closest('.carta[data-i]');
    if (!c || !enTienda) return;
    const i = +c.dataset.i, id = enTienda.ofertas[i];
    if (!id || !puedeComprar(corrida, id)) return;
    if (TIENDA[id].pide) { enTienda.elegido = enTienda.elegido === i ? null : i; son(enTienda.elegido === null ? 'soltar' : 'elegir'); pintarTienda(); }      // falta tocar el dado
    else comprarEnTienda(i, null);
  });
  $('misDados').addEventListener('click', e => {
    const b = e.target.closest('.dadito');
    if (b && enTienda && enTienda.elegido !== null) comprarEnTienda(enTienda.elegido, +b.dataset.k);
  });
  $('otrasOfertas').addEventListener('click', () => {
    if (!enTienda || corrida.monedas < OTRAS_OFERTAS) return;
    corrida.monedas -= OTRAS_OFERTAS; enTienda.cambios++; enTienda.elegido = null;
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
    guardado.poner(PARTIDA, { v: 2, donde, corrida: lleva, seg: segundos(), ofertas: donde === 'tienda' && enTienda ? enTienda.ofertas : null });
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
  // Empieza una ronda: mis dados son los de la partida (con lo comprado) y la rival trae los de su nivel.
  function nuevaRonda() {
    for (const lado of ['yo', 'rival']) if (J[lado]) for (const d of J[lado].todos) { soltar(d.malla); mundo.escena.remove(d.malla); }
    for (const t of [...etiquetas]) quitarEtiqueta(t);
    for (let i = 0; i < MANO; i++) { mundo.marcarRanura(i, false); tapar(i, false); }
    const primera = st.partidas === 0, ronda = corrida.ronda, nivel = NIVELES[ronda - 1];
    st.fase = 'espera'; st.cinta = []; sel.clear(); $('cinta').classList.add('vacia');
    if (J.yo) { limpiarMesa(); pintarBoton(); }                        // se recoge lo que quedó del último choque
    // la rival de esta ronda: cómo juega, cuándo pone cada cara, si usa su habilidad y si gira
    st.juega = juegaDeNivel(ronda); st.pista = nivel.pista;
    habilidad = nivel.lag ? lagDef : null;
    $('suHabilidad').hidden = !habilidad; $('suNivel').textContent = `Nivel ${ronda}`; $('suGiro').hidden = !nivel.giros;
    // los dados: cada uno con sus propias caras. Con ?mano=… y ?rival=… (por el nombre de su dado de origen) se fija el orden
    const mios = corrida.dados.map(d => fabricar('yo', 'yo' + d.k, d.base, d.caras)), suyos = sacoDeNivel(ronda).map((d, i) => fabricar('rival', 'su' + i, d.base, d.caras));
    const enOrden = (tipos, pedidos) => {
      const quedan = barajar([...tipos]), primero = [];
      for (const b of pedidos) { const k = quedan.findIndex(t => DADOS[t].base === b); if (k >= 0) primero.push(quedan.splice(k, 1)[0]); }
      return [...primero, ...quedan];
    };
    const hacer = (lado, tipos, con) => {
      const todos = tipos.map(t => crearDado(lado, t));
      return { ...con, tope: con.vida, saco: [...todos], usados: [], mano: Array(MANO).fill(null), todos };
    };
    J.yo = hacer('yo', enOrden(mios, primera ? pedido('mano') : []), { vida: corrida.vida, escudos: corrida.escudo, giros: corrida.giros, descartes: corrida.descartes });
    J.rival = hacer('rival', enOrden(suyos, primera ? pedido('rival') : []), { vida: VIDA, escudos: nivel.escudos, giros: nivel.giros, descartes: 0 });
    guardarPartida('ronda');                                           // si se cierra el juego, «Continuar» vuelve al principio de esta ronda
    corrida.escudo = 0;                                                // el escudo comprado para esta ronda ya está puesto
    st.partidas++; st.turno = 0; enMesa = []; historia.length = 0;
    limpiarMesa(); $('decidido').textContent = 'Lo que muestra tu mano ya está decidido'; $('decidido').classList.remove('ok');
    // la cinta: tres premios a la vista. En la primera ronda, con la guía, salen en orden: golpe, golpe doble y ladrón
    const deGuia = primera && conGuia && ronda === 1 && !guion.cinta.length ? ['golpe', 'doble', 'ladron'] : null;
    st.cinta = Array.from({ length: VE_CINTA }, (_, i) => (deGuia ? deGuia[i] : sigPremio()));
    pintarCinta();
    if (primera) for (const [lado, j] of Object.entries(J)) { if (guion.vida[lado].length) j.vida = j.tope = Math.max(1, guion.vida[lado][0]); if (guion.escudos[lado].length) j.escudos = guion.escudos[lado][0]; }
    $('vidaYo').innerHTML = svgIcono('corazon').repeat(J.yo.tope); $('vidaRival').innerHTML = svgIcono('corazon').repeat(J.rival.tope);
    // al empezar, los 5 primeros dados de cada saco: los míos a la vista, los de la rival tapados
    llegar('yo', false, primera ? guion.caras.yo : null); llegar('rival', true, primera ? guion.caras.rival : null);
    latir('ronda'); son('ronda');
    $('ronda').textContent = `Ronda ${ronda}/${RONDAS}`; pintarEstado();
    // la rival saluda (o avisa de que subió de nivel) y, un momento después, empieza el primer choque
    rival.reposo(); reacciona(ronda === 1 ? 'inicio' : 'ronda', 2400);
    espera(1150).then(turno);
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
  // Deja la mesa vacía: sin dados, sin letreros y sin nada a medias.
  function vaciarMesa() {
    tiros.length = 0; movs.length = 0; resolverAccion = null; enTienda = null;
    for (const lado of ['yo', 'rival']) if (J[lado]) for (const d of J[lado].todos) mundo.escena.remove(d.malla);
    for (const t of [...etiquetas]) quitarEtiqueta(t);
    for (let i = 0; i < MANO; i++) { mundo.marcarRanura(i, false); tapar(i, false); }
    for (const id of ['totalYo', 'totalRival', 'choque']) { $(id).hidden = true; marcas[id] = null; }
    for (const el of [...$('ui').querySelectorAll('.vuela, .cartelon, .rayos, .velo, .anuncio, .dano, .valor')]) el.remove();
    for (const id of ['dedo', 'dedoMano', 'ayudaDado']) $(id).hidden = true;
    J.yo = J.rival = null; enMesa = []; sel.clear();
  }
  // Salir al menú: lo que estaba a medias en la partida ya no sigue (la partida guardada se queda para «Continuar»).
  function salirAlMenu() {
    vez++;
    for (const id of ['tienda', 'fin', 'reglas', 'menuPausa']) $(id).hidden = true;
    vaciarMesa();
    abrirPortada();
  }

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
    // la cinta y lo que se ve de los dados que la rival empujó (cuáles son)
    cinta: () => [...st.cinta],
    empujados: () => J.rival.mano.filter(d => d && st.elegidosRival.includes(d.id)).map(d => d.tipo),
    // la partida de 10 rondas y la tienda: lo que llevo, las caras de cada dado y lo que se ofrece
    corrida: () => JSON.parse(JSON.stringify(corrida)),
    dado: tipo => ({ base: DADOS[tipo].base || tipo, caras: [...DADOS[tipo].caras] }),
    enTienda: () => !$('tienda').hidden,
    enPortada: () => !$('inicio').hidden,
    sonido, guardado: () => partidaGuardada(), record: () => guardado.leer(RECORD), vez: () => vez,
    tienda: () => (enTienda ? { ofertas: [...enTienda.ofertas], elegido: enTienda.elegido, compras: [...enTienda.compras], cambios: enTienda.cambios } : null),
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
