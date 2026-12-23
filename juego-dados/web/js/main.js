// Mesa de dados 3D · prueba jugable.
// Cada jugador empieza con 5 de vida y una mano de 5 dados; el resto espera en su saco. Cada dado se usa una vez.
// Los dados de la mano YA muestran lo que valen (sale al azar cuando llegan) y se lanzan con ese mismo resultado.
// Si no te gustan, los descartas: se lanzan otra vez en tu mano. Hay 4 descartes por partida (1 por uso del botón).
// En tu turno eliges:
//   · ATACAR: tocas de 1 a 5 dados de tu mano y los lanzas. El otro ve tu total y responde con los suyos.
//   · SACAR DEL SACO: rellenas tu mano. Ese turno no atacas, y el rival ve esos dados nuevos con «?».
// Primero las sumas: números + jugada de póker (par +1, doble par +2…) y, con estrella, todo ×2.
// Luego los ataques: quien saca menos baja 1 de vida (2 si quien gana tiene una calavera), salvo que tenga escudo.
// Si gana quien atacaba, puede lanzar 1 dado más que muestre calavera o escudo, por su efecto, y después le toca al otro.
// Habilidad de Imo (Lag): en cada turno, un dado de tu mano queda marcado con «−1» y vale 1 menos si lo lanzas.
import { puedeDibujar3D } from './compat.js';
import { crearPantalla } from './pantalla.js';
import { crearEscena, MESA, CALIDADES } from './escena.js';
import { TIPOS, texturaDado, planearTiro, caraArriba, orientacionFinal, apoyo } from './dados.js';
import { IMO, crearRival } from './rival.js';
import { ASPECTOS, ORDEN_ASPECTOS } from './aspectos.js';
import { DADOS, JUGADAS, HABILIDADES, VIDA, MANO, MAX_TIRO, DESCARTES, contar, decir } from './reglas.js';
import { svgIcono } from './iconos.js';
import { sortear, lanzar as resolverTiro, elegir as alAzar } from './servidor-de-prueba.js';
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
const marcaHtml = cara => (typeof cara === 'number' ? String(cara) : cara === 'nada' ? '–' : svgIcono(cara));
// Mi saco de prueba: 12 dados (6 normales y 6 con efecto). En la primera partida sale en este orden:
// los 5 primeros forman la primera mano.
const SACO_MIO = ['d6', 'd6', 'd6', 'calavera', 'moneda', 'trebol', 'escudo', 'd6', 'd6', 'calavera', 'd6', 'escudo'];

async function arrancar() {
  const pantalla = crearPantalla($('juego'));
  if (!puedeDibujar3D()) { $('sin3d').hidden = false; return; }
  await Promise.race([document.fonts.load('900 80px Poppins'), espera(1500)]).catch(() => {});

  // Solo para sacar capturas de una jugada concreta (en el juego normal no se usa nada de esto):
  //   ?limpio=1               esconde los datos de la prueba
  //   ?mano=d6,moneda,…       el orden de mi saco (los 5 primeros son mi mano); ?rival=… el de Imo
  //   ?caras=5.5.2.c.e-2.3.4.c.s   lo que muestran las dos primeras manos: la mía y, tras el guion, la de Imo
  //                           (un número, o c = calavera, e = estrella, t = trébol, s = escudo, n = nada)
  //   ?re=6.6-4               lo que sale al relanzar por el trébol (mis dados y los de Imo)
  //   ?descarte=6.6           lo que sale en mi primer descarte
  //   ?lag=2                  qué hueco de mi mano marca Imo en el primer turno (de 0 a 4)
  //   ?imo=2                  cuántos dados lanza Imo en el primer choque (los primeros de su mano)
  //   ?ia=saca                Imo saca del saco en su primer turno
  const consulta = new URLSearchParams(location.search);
  $('juego').classList.toggle('limpio', consulta.has('limpio'));
  const LETRA = { c: 'calavera', e: 'estrella', t: 'trebol', s: 'escudo', n: 'nada' };
  const leer = s => (s || '').split('.').filter(Boolean).map(p => LETRA[p] || +p);
  const porLado = clave => { const [a, b] = (consulta.get(clave) || '').split('-'); return { yo: leer(a), rival: leer(b) }; };
  const guion = { caras: porLado('caras'), re: porLado('re'), descarte: leer(consulta.get('descarte')), lag: consulta.get('lag'), imo: +consulta.get('imo') || 0, ia: consulta.get('ia'), usado: {} };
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
      const m = materiales[lado][id], color = DADOS[id].color || deLaMesa;     // los dados con efecto tienen su propio color
      if (m.map) m.map.dispose();
      m.map = texturaDado(TIPOS[id], color.cuerpo, color.tinta); m.needsUpdate = true;
    }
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

  // --- letreros fijos: corazones, escudos y la hoja de «Reglas» ---
  for (const id of ['vidaYo', 'vidaRival']) $(id).innerHTML = svgIcono('corazon').repeat(VIDA);
  for (const id of ['escudoYo', 'escudoRival']) $(id).innerHTML = svgIcono('escudo') + '<span></span>';
  const habilidad = HABILIDADES[IMO.habilidad] || null;
  $('suHabilidad').hidden = !habilidad;
  if (habilidad) { $('suHabilidad').textContent = `${habilidad.nombre}: ${habilidad.corto}`; $('reglaHabilidad').innerHTML = `<b>Habilidad de ${IMO.nombre}.</b> ${habilidad.regla || habilidad.texto}`; }
  $('reglaHabilidad').hidden = !habilidad;
  $('listaDados').innerHTML = ['d6', 'calavera', 'moneda', 'trebol', 'escudo'].map(id => {
    const d = DADOS[id], c = d.color || { cuerpo: '#ffffff', tinta: '#18244f' }, que = d.ayuda.slice(d.ayuda.indexOf(': ') + 2);
    return `<li class="dado"><span class="ficha" style="background:${c.cuerpo};color:${c.tinta}">${marcaHtml(d.muestra)}</span><span><b>${d.nombre}.</b> ${que[0].toUpperCase() + que.slice(1)}</span></li>`;
  }).join('');
  $('listaJugadas').innerHTML = [...JUGADAS].reverse().map(j => `<li class="jugada"><b>${j.nombre} +${j.bono}</b><span>${j.como}</span></li>`).join('')
    + '<li>La jugada se suma a tus números. Con estrella, todo vale el doble.</li>';
  $('como').addEventListener('click', () => { $('reglas').hidden = false; });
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
  }
  pantalla.alCambiar(colocar);
  ponerAspecto();
  if (pantalla.est.girado) { $('gira').hidden = false; setTimeout(() => { $('gira').hidden = true; }, 2800); }

  // --- movimiento: tiros (recorrido calculado) y traslados sencillos (entrar a la mano, levantarse al elegir) ---
  const tiros = [], movs = [];
  const soltar = malla => { for (let i = movs.length - 1; i >= 0; i--) if (movs[i].malla === malla) movs.splice(i, 1); };
  function mover(malla, a, dur = 0.25, escala = malla.scale.x) {
    soltar(malla);
    movs.push({ malla, de: malla.position.clone(), a: new T.Vector3(a.x, a.y, a.z), e0: malla.scale.x, e1: escala, t0: performance.now(), dur: dur * 1000 });
  }

  let cuadros = 0, tCuenta = performance.now(), tPrevio = 0, lentos = 0, medidos = 0, tInicio = 0, primero = true;
  function cuadro(ahora) {
    requestAnimationFrame(cuadro);
    for (let i = movs.length - 1; i >= 0; i--) {
      const m = movs[i], s = Math.min(1, Math.max(0, (ahora - m.t0) * VEL / m.dur)), k = 1 - Math.pow(1 - s, 3);
      m.malla.position.lerpVectors(m.de, m.a, k); m.malla.scale.setScalar(m.e0 + (m.e1 - m.e0) * k);
      if (s >= 1) movs.splice(i, 1);
    }
    for (let i = tiros.length - 1; i >= 0; i--) {
      const o = tiros[i], t = (ahora - o.t0) * VEL / 1000;
      if (t < 0) continue;
      if (o.encoge) {
        const s = Math.max(0, 1 - t / 0.22);
        o.malla.scale.setScalar(s || 0.001);
        if (s === 0) { o.malla.visible = false; tiros.splice(i, 1); }
        continue;
      }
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
  const st = { turno: 0, fase: 'espera', modo: 'ataque', atacaYo: true, partidas: 0 };
  const J = { yo: null, rival: null };
  const sel = new Set();                       // los dados de mi mano que elegí
  const historia = [];                         // todo lo que pasó en la partida (lo revisan las pruebas automáticas)
  const explicado = new Set();                 // cada efecto se explica la primera vez que aparece
  let enMesa = [], conGuia = true, resolverAccion = null, tAyuda = 0;
  const enMano = lado => J[lado].mano.filter(Boolean);
  const quedan = lado => enMano(lado).length + J[lado].saco.length;
  const guiando = () => conGuia && st.turno <= 4;
  const accion = () => new Promise(r => { resolverAccion = r; });       // espera a que toque un botón
  const responder = que => { if (resolverAccion) { const r = resolverAccion; resolverAccion = null; r(que); } };
  const conEfecto = d => d.cara === 'calavera' || d.cara === 'escudo';  // sirve como dado extra: ya muestra su efecto
  // lo que le pasa a un dado marcado por la habilidad de la rival, dicho con su número
  const conMarca = d => (typeof d.cara === 'number' ? `Lleva el «−1» de ${IMO.nombre}: si lo lanzas ahora, vale ${Math.max(0, d.cara - d.menos)}.` : `Lleva el «−1» de ${IMO.nombre}, pero no muestra un número: no le afecta.`);
  // Dónde descansa cada dado de la mano: la mía, grande y cerca; la de la rival, pequeña y frente a ella.
  const hueco = (lado, i) => (lado === 'yo'
    ? { x: (i - (MANO - 1) / 2) * MESA.pasoMano, z: MESA.filaMano, e: 1 }
    : { x: MESA.manoRival.x + (i - (MANO - 1) / 2) * MESA.manoRival.paso, z: MESA.manoRival.z, e: MESA.manoRival.escala });

  // --- lo que se ve: vidas, escudos, saco, descartes, botones y flechas de la guía ---
  function pintarEstado() {
    for (const [lado, v, e] of [['yo', 'vidaYo', 'escudoYo'], ['rival', 'vidaRival', 'escudoRival']]) {
      const j = J[lado];
      [...$(v).children].forEach((c, i) => {
        const perdida = i >= j.vida;
        if (perdida && !c.classList.contains('perdida') && st.turno > 0) { c.classList.remove('rompe'); void c.getBoundingClientRect(); c.classList.add('rompe'); }
        c.classList.toggle('perdida', perdida);
      });
      $(v).setAttribute('aria-label', `${j.vida} de vida`);
      $(e).hidden = !j.escudos; $(e).lastChild.textContent = j.escudos > 1 ? '×' + j.escudos : '';
    }
    $('miSaco').textContent = J.yo.saco.length; $('suSaco').textContent = J.rival.saco.length;
    $('misDescartes').textContent = J.yo.descartes;
  }
  function senalar(donde) {
    $('dedo').hidden = !((donde === 'boton' || donde === 'sacar') && guiando());
    $('dedo').classList.toggle('arriba', donde === 'sacar');
    // la flecha de la mano señala un dado que sirva: el primero de la mano o, para el dado extra, una calavera o un escudo
    const d = donde === 'mano' && guiando() ? enMano('yo').find(x => st.fase !== 'remate' || x.regla.extra) : null;
    $('dedoMano').hidden = !d;
    if (d) { marcas.dedoMano = { x: hueco('yo', d.ranura).x, y: 0.36, z: MESA.filaMano }; colocar(); }
  }
  function pintarBoton() {
    const n = sel.size, mano = enMano('yo').length, eligiendo = st.fase === 'elige' || st.fase === 'remate';
    let texto = '¡Dados al aire!', activo = false;
    if (st.fase === 'elige') { activo = n > 0; texto = n ? `Lanzar ${plural(n, 'dado', 'dados')}` : mano ? 'Elige tus dados' : 'Sin dados en la mano'; }
    else if (st.fase === 'remate') { const [d] = [...sel]; activo = n === 1 && conEfecto(d); texto = !n ? 'Elige 1 dado' : activo ? 'Lanzar dado extra' : 'No muestra su efecto'; }
    else if (st.fase === 'siguiente') { activo = true; texto = 'Siguiente turno'; }
    else if (st.fase === 'rival') texto = `Juega ${IMO.nombre}…`;
    else if (st.fase === 'descarta') texto = 'Descartando…';
    else if (st.fase === 'fin') texto = 'Fin de la partida';
    $('lanzar').textContent = texto; $('lanzar').disabled = !activo;
    $('sacar').hidden = !(st.fase === 'elige' && st.modo === 'ataque' && J.yo.saco.length > 0 && mano < MANO);
    $('guardar').hidden = st.fase !== 'remate';
    const puede = eligiendo && n > 0 && J.yo.descartes > 0;
    $('descartar').disabled = !puede; $('descartar').classList.toggle('listo', puede);
  }
  function ayuda(texto) {                      // la nota de la izquierda: qué hace un dado o qué acaba de pasar
    const el = $('ayudaDado');
    el.textContent = texto; el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    clearTimeout(tAyuda); tAyuda = setTimeout(() => { el.hidden = true; }, 6000);
  }
  const EXPLICA = {
    estrella: 'Estrella: esa suma vale el doble.', calavera: 'Calavera: si ese jugador gana el choque, quita 2 de vida.',
    escudo: 'Escudo: salva del próximo golpe.', trebol: 'Trébol: los dados con 1 o 2 se lanzan otra vez.',
  };
  function explicar(que, texto) { if (!explicado.has(que)) { explicado.add(que); ayuda(texto || EXPLICA[que]); } }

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
  function cartelon(lado, html, clase, ms = 1150) {
    const el = nuevo('cartelon ' + clase, html, sobreSusDados(lado));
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
    el.className = 'valor' + (d.lado === 'rival' ? ' de-rival' : '') + (clase ? ' ' + clase : ''); el.innerHTML = marcaHtml(valor);
    $('ui').appendChild(el);
    d.etiqueta = { el, p: { x: d.malla.position.x, y: d.malla.position.y + d.def.radio + 0.04, z: d.malla.position.z } };
    etiquetas.push(d.etiqueta);
  }
  function insignia(d, que) {                  // sobre un dado de mi mano: «?» = la rival no lo conoce; «−1» = su habilidad lo marcó
    const h = hueco('yo', d.ranura), el = document.createElement('div');
    el.className = 'valor ' + (que === 'lag' ? 'lag' : 'secreto'); el.textContent = que === 'lag' ? '−1' : '?';
    $('ui').appendChild(el);
    // van pegados a la cara de delante del dado, como una pegatina: así no tapan los totales del choque
    const t = { el, p: { x: h.x + (que === 'lag' ? -0.055 : 0.055), y: 0.085, z: h.z + 0.11 } };
    etiquetas.push(t); colocar();
    return t;
  }
  function limpiarMesa() {
    for (const d of enMesa) { tiros.push({ malla: d.malla, encoge: true, t0: performance.now() }); quitarEtiqueta(d.etiqueta); d.etiqueta = null; }
    enMesa = [];
    for (const id of ['totalYo', 'totalRival', 'choque']) { $(id).hidden = true; $(id).classList.remove('doble'); marcas[id] = null; }
    for (const lado of ['yo', 'rival']) { cuentaVista[lado] = { formula: '', calavera: false }; pintarDetalle(lado); }
  }

  // --- las manos: 5 huecos por jugador. Cada dado ya muestra lo que vale. De la rival, los que sacó del saco se ven como un cubo con «?» ---
  const tapas = Array.from({ length: MANO }, () => {
    const m = new T.Mesh(TIPOS.misterio.geometria, matMisterio);
    m.castShadow = true; m.visible = false; m.quaternion.copy(orientacionFinal(TIPOS.misterio, '?')); mundo.escena.add(m);
    return m;
  });
  function tapar(i, si) {
    const m = tapas[i], h = hueco('rival', i), y = apoyo(TIPOS.misterio, m.quaternion) * h.e;
    soltar(m);
    if (!si) { m.visible = false; return; }
    m.visible = true; m.scale.setScalar(0.01); m.position.set(h.x, y + 0.3, h.z);
    mover(m, { x: h.x, y, z: h.z }, 0.34, h.e);
  }
  function alHueco(d, i, tarda) {
    const j = J[d.lado], h = hueco(d.lado, i), y = d.y0 * h.e;
    j.mano[i] = d; d.ranura = i; d.elegido = false;
    soltar(d.malla);
    d.malla.quaternion.copy(d.q);
    if (d.lado === 'rival') {
      if (d.oculto) { d.malla.visible = false; tapar(i, true); return; }
      d.malla.visible = true; d.malla.scale.setScalar(0.01); d.malla.position.set(h.x, y + 0.3, h.z);      // cae a su hueco
      mover(d.malla, { x: h.x, y, z: h.z }, tarda, h.e);
    } else {
      d.malla.visible = true; d.malla.scale.setScalar(1); d.malla.position.set(h.x, y, h.z + 0.55);       // entra desde mi lado de la mesa
      mover(d.malla, { x: h.x, y, z: h.z }, tarda);
      if (d.oculto) d.insignia = insignia(d, 'secreto');
    }
  }
  // Llegan dados a la mano: el servidor decide qué muestra cada uno. «ocultos»: el otro jugador no los conoce.
  function llegar(lado, ocultos, forzar) {
    const j = J[lado], nuevos = [];
    for (let i = 0; i < MANO && j.saco.length; i++) if (!j.mano[i]) nuevos.push([j.saco.shift(), i]);
    const caras = sortear(nuevos.map(([d]) => d.tipo), forzar);          // ← el servidor decide lo que muestra cada dado
    nuevos.forEach(([d, i], k) => { d.cara = caras[k]; d.oculto = ocultos; posar(d); alHueco(d, i, 0.3 + k * 0.06); });
    return nuevos.length;
  }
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
    if (!d || (st.fase !== 'elige' && st.fase !== 'remate')) return;
    if (st.fase === 'remate' && !d.regla.extra) { ayuda('Ese dado no hace nada como dado extra. Solo sirven la calavera y el escudo.'); return; }
    ayuda(d.menos ? `${d.regla.ayuda} ${conMarca(d)}` : d.regla.ayuda);
    const max = st.fase === 'remate' ? 1 : MAX_TIRO;
    if (sel.has(d)) sel.delete(d);
    else { if (max === 1) sel.clear(); if (sel.size < max) sel.add(d); }
    pintarSeleccion(); pintarBoton();
    senalar(sel.size ? 'boton' : 'mano');
  }
  // Tocar un dado: de mi mano, para elegirlo; de la mano de la rival, para saber qué hace.
  $('juego').addEventListener('pointerdown', e => {
    if (e.target.closest('button, .fin')) return;
    const p = pantalla.aLocal(e.clientX, e.clientY);
    const masCerca = (lado, tope) => {
      let mejor = null, min = tope;
      for (const d of enMano(lado)) {
        const h = hueco(lado, d.ranura), s = mundo.aPantalla(h.x, d.y0 * h.e, h.z), dist = Math.hypot(s.x - p.x, s.y - p.y);
        if (dist < min) { min = dist; mejor = d; }
      }
      return mejor;
    };
    const mio = masCerca('yo', pantalla.est.h * 0.09);
    if (mio) { if (st.fase === 'elige' || st.fase === 'remate') alternar(mio); else ayuda(mio.menos ? `${mio.regla.ayuda} ${conMarca(mio)}` : mio.regla.ayuda); return; }
    const suyo = masCerca('rival', pantalla.est.h * 0.055);
    if (suyo) ayuda(suyo.oculto ? `Dado oculto: ${IMO.nombre} lo sacó de su saco. No sabrás cuál es hasta que lo lance.` : `De ${IMO.nombre} · ${suyo.regla.ayuda}`);
  });
  $('lanzar').addEventListener('click', () => { if (st.fase === 'siguiente' || sel.size) responder('lanzar'); });
  $('sacar').addEventListener('click', () => { if (st.fase === 'elige' && st.modo === 'ataque') responder('sacar'); });
  $('guardar').addEventListener('click', () => { if (st.fase === 'remate') responder('guardar'); });
  $('descartar').addEventListener('click', () => { if ((st.fase === 'elige' || st.fase === 'remate') && sel.size && J.yo.descartes > 0) responder('descartar'); });
  $('suHabilidad').addEventListener('click', () => { if (habilidad) ayuda(`Habilidad de ${IMO.nombre} · ${habilidad.texto}`); });

  // --- la habilidad de la rival: en cada turno marca un dado de mi mano, que vale 1 menos si lo lanzo ---
  function marcarDado() {
    for (const d of J.yo.todos) if (d.menos) { d.menos = 0; quitarEtiqueta(d.marca); d.marca = null; }
    if (!habilidad) return;
    const mano = enMano('yo'), numeros = mano.filter(d => typeof d.cara === 'number'), entre = numeros.length ? numeros : mano;
    if (!entre.length) return;
    const fijado = guion.lag !== null && st.partidas === 1 && unaVez('lag') ? J.yo.mano[+guion.lag] : null;
    const d = fijado || entre[alAzar(entre.length)];                 // ← lo elige el servidor
    d.menos = 1; d.marca = insignia(d, 'lag');
    if (!calma) volar('−1', 'rosa', mundo.aPantalla(0, 0.9, MESA.borde), mundo.aPantalla(hueco('yo', d.ranura).x, 0.3, MESA.filaMano), 520);
    explicar('lag', `Habilidad de ${IMO.nombre} · ${habilidad.texto}`);
  }

  // --- descartar: los dados elegidos se lanzan otra vez en la mano. Gasta 1 descarte, sean 1 o 5 dados ---
  async function descartar() {
    const grupo = [...sel].sort((a, b) => a.ranura - b.ranura), fase = st.fase, antes = grupo.map(d => d.cara);
    if (!grupo.length || J.yo.descartes < 1) return;
    J.yo.descartes--; st.fase = 'descarta'; sel.clear(); pintarSeleccion(); pintarBoton(); pintarEstado(); senalar(null);
    const caras = sortear(grupo.map(d => d.tipo), unaVez('descarte') && st.partidas === 1 ? guion.descarte : null);     // ← el servidor decide
    historia.push({ turno: st.turno, que: 'descarta', lado: 'yo', ids: grupo.map(d => d.id), antes, despues: caras, quedan: J.yo.descartes });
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
  // Espera a que yo decida: lanzar, sacar del saco o guardar. Si descarto, se lanza otra vez y sigo decidiendo.
  async function decidir() {
    for (;;) {
      const que = await accion();
      if (que !== 'descartar') return que;
      await descartar();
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
      else if (d.oculto) {                                           // el cubo con «?» se destapa: aparece el dado de verdad
        tapar(d.ranura, false);
        d.malla.position.set(h.x, d.y0 * h.e, h.z); d.malla.scale.setScalar(h.e); d.malla.quaternion.copy(d.q);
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
  // El trébol: los dados que mostraban 1 o 2 se levantan, vuelven hacia su dueño y se lanzan otra vez al mismo sitio.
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
  // La suma, dado por dado: cada uno late y manda su número al total, que crece. Después, la jugada, la estrella y los demás efectos,
  // cada uno con lo suyo. Primero las sumas.
  async function sumar(lado, grupo, t) {
    const c = t.cuenta, v = cuentaVista[lado], total = puntoTotal(lado);
    let corre = 0;
    ponerTotal(lado, 0);
    await espera(180);
    const orden = [...grupo].sort((a, b) => Math.abs(b.sitio.x) - Math.abs(a.sitio.x));      // de afuera hacia el centro, hacia el total
    for (const d of orden) {
      if (typeof d.vale !== 'number') { latirDado(d, 1.16, 220); await espera(110); continue; }
      if (d.menos && d.vale !== d.cara) {                             // la marca de la rival: el dado pierde 1 delante de todos
        etiquetar(d, d.vale, 'menos'); latirDado(d, 0.82, 260);
        const menos = nuevo('vuela rosa', '−1', puntoDado(d));
        menos.animate([{ transform: 'translate(-50%, -190%) scale(1.7)', opacity: 0 }, { transform: 'translate(-50%, -70%) scale(1.1)', opacity: 1, offset: 0.45 }, { transform: 'translate(-50%, -50%) scale(.6)', opacity: 0 }], { duration: dura(520) }).onfinish = () => menos.remove();
        await espera(420);
      }
      latirDado(d, 1.3, 260, 0.05);
      volar('+' + d.vale, 'suma', puntoDado(d), total, 300);
      await espera(210);
      corre += d.vale; ponerTotal(lado, corre);
      await espera(120);
    }
    if (c.jugada) {
      await espera(260);
      const veces = {}; for (const d of grupo) if (typeof d.vale === 'number') veces[d.vale] = (veces[d.vale] || 0) + 1;
      for (const d of grupo) if (typeof d.vale === 'number' && (c.jugada.id === 'escalera' || veces[d.vale] > 1)) latirDado(d, 1.42, 420, 0.1);
      cartelon(lado, `${c.jugada.nombre} <b>+${c.bono}</b>`, 'oro');
      await espera(330);
      corre += c.bono; ponerTotal(lado, corre, 1.5);
      v.formula = `${c.suma} +${c.bono}`; pintarDetalle(lado);
      explicar(c.jugada.id, `${c.jugada.nombre} (${c.jugada.como}): suma +${c.bono}.`);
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
      explicar('estrella');
      await espera(520);
    }
    if (c.calavera) {                                                 // la calavera: avisa de que su golpe vale 2
      for (const d of grupo) if (d.cara === 'calavera') latirDado(d, 1.5, 460, 0.1);
      cartelon(lado, `${svgIcono('calavera')} GOLPE DE <b>2</b>`, 'morado');
      velo('morado'); temblar(0.8);
      v.calavera = true; pintarDetalle(lado);
      explicar('calavera');
      await espera(620);
    }
    if (c.escudos) { await ganarEscudo(lado, c.escudos, grupo.filter(d => d.cara === 'escudo')); }
  }
  // El escudo: sale del dado, vuela hasta la placa de su dueño y se enciende.
  async function ganarEscudo(lado, n, dados = []) {
    const placa = $(lado === 'yo' ? 'placaYo' : 'placaRival').getBoundingClientRect();
    const destino = pantalla.aLocal(placa.left + placa.width * 0.7, placa.top + placa.height / 2);
    for (const d of dados) { latirDado(d, 1.45, 420, 0.1); volar(svgIcono('escudo'), 'celeste grande', puntoDado(d), destino, 520); }
    cartelon(lado, `${svgIcono('escudo')} ESCUDO`, 'celeste', 950);
    await espera(dados.length ? 460 : 150);
    J[lado].escudos += n; pintarEstado();
    rayos(destino, 'celeste', 700); latir(lado === 'yo' ? 'placaYo' : 'placaRival');
    explicar('escudo');
    await espera(300);
  }
  // Lanza un grupo de dados de un jugador y devuelve todo lo que pasó (lo que mostraban, lo que vale cada uno y dónde cayó).
  async function tirarGrupo(lado, grupo) {
    const forzar = st.partidas === 1 && unaVez('re-' + lado) ? guion.re[lado] : null;
    const menos = grupo.map(d => d.menos || 0);
    const t = resolverTiro(grupo.map(d => ({ tipo: d.tipo, cara: d.cara, menos: d.menos || 0 })), forzar);     // ← la cuenta la hace el servidor
    if (lado === 'yo') { $('decidido').textContent = `Lanzas: ${lista(t.primeras.map(decir))}`; $('decidido').classList.remove('ok'); }
    await lanzarDados(lado, grupo);
    if (t.relanzados.length) {
      for (const d of grupo) if (d.cara === 'trebol') latirDado(d, 1.5, 460, 0.12);
      cartelon(lado, `${svgIcono('trebol')} ¡OTRA VEZ!`, 'verde'); explicar('trebol');
      await espera(750);
      await relanzar(lado, t.relanzados.map(i => [grupo[i], t.finales[i]]));
    }
    grupo.forEach((d, i) => { d.vale = t.valores[i]; });
    const cayo = grupo.map(d => d.cayo), igual = grupo.every((d, i) => d.cayo === t.finales[i]);
    if (lado === 'yo') {
      $('decidido').textContent = `Lanzaste: ${lista(t.finales.map(decir))} · ${igual ? 'cayó igual ✓' : 'no coincidió ✗'}`;
      $('decidido').classList.toggle('ok', igual);
    }
    await sumar(lado, grupo, t);
    return { tipos: grupo.map(d => d.tipo), ids: grupo.map(d => d.id), ...t, menos, cayo, igual };
  }
  const sinDados = () => ({ tipos: [], ids: [], primeras: [], relanzados: [], finales: [], valores: [], menos: [], cuenta: contar([]), cayo: [], igual: true });

  // --- mi turno: atacar con los dados que elija, o sacar del saco ---
  const GUIA = {
    elige: {
      1: 'Tus dados ya muestran lo que valen. Toca los que quieras lanzar y luego «Lanzar». Gana la suma más alta: quien pierde baja 1 de vida.',
      3: '¿Un dado no te gusta? Tócalo y pulsa «Descartar»: se lanza otra vez. Tienes 4 descartes por partida.',
    },
    ataca: { 2: 'Ahora ataco yo. Mira mi total y responde con tus dados.' },
    saco: 'Te quedan pocos dados. «Sacar del saco» rellena tu mano: ese turno no atacas, pero yo no veré qué sacaste.',
  };
  async function tiroMio() {
    const grupo = [...sel].sort((a, b) => a.ranura - b.ranura);
    sel.clear(); st.fase = 'lanzando'; pintarBoton();
    return tirarGrupo('yo', grupo);
  }
  async function turnoMio() {                  // devuelve mi tiro, o null si saqué del saco o pasé
    const mano = enMano('yo');
    if (!mano.length && !J.yo.saco.length) {
      historia.push({ turno: st.turno, que: 'pasa', lado: 'yo' });
      rival.reaccion('espera', 2400, 'No te quedan dados: pasas el turno.'); await espera(1700);
      return null;
    }
    st.fase = 'elige'; st.modo = 'ataque'; sel.clear(); pintarSeleccion(); pintarBoton();
    let g = guiando() && GUIA.elige[st.turno];
    if (!g && conGuia && mano.length <= 2 && J.yo.saco.length && !explicado.has('saco')) { explicado.add('saco'); g = GUIA.saco; }
    rival.reaccion(st.turno === 1 ? 'inicio' : 'espera', g || !mano.length ? 0 : 3200, g || (mano.length ? '' : 'No tienes dados en la mano: saca del saco.'));
    senalar(mano.length ? 'mano' : 'sacar');
    const que = await decidir();
    senalar(null);
    if (que !== 'sacar') return tiroMio();
    sel.clear(); st.fase = 'lanzando'; pintarSeleccion(); pintarBoton();
    const n = llegar('yo', true); pintarEstado();
    historia.push({ turno: st.turno, que: 'saca', lado: 'yo', cuantos: n });
    rival.reaccion('piensa', 2600, `Sacaste ${plural(n, 'dado', 'dados')} y no los vi. Este turno no atacas.`);
    await espera(1500);
    return null;
  }
  async function respuestaMia(totalRival) {
    if (!enMano('yo').length) {
      rival.decir('No tienes dados en la mano: no puedes responder.', 2800); ponerTotal('yo', 0); await espera(1500);
      return sinDados();
    }
    st.fase = 'elige'; st.modo = 'respuesta'; sel.clear(); pintarSeleccion(); pintarBoton();
    rival.reaccion('responde', guiando() ? 0 : 3000, guiando() ? `Saqué ${totalRival}. Supéralo con tus dados.` : '');
    senalar('mano');
    await decidir();
    senalar(null);
    return tiroMio();
  }

  // --- el turno de la rival. Ella también ve lo que valen sus dados. Nivel 1: muchas veces juega sin pensar ---
  const cuantoSuma = grupo => contar(grupo.map(d => d.cara)).total;
  function grupos(mano, tope) {                // todos los grupos posibles de 1 a «tope» dados de su mano
    const todos = [];
    for (let m = 1; m < (1 << mano.length); m++) {
      const g = mano.filter((_, i) => m & (1 << i));
      if (g.length <= tope) todos.push(g);
    }
    return todos;
  }
  function iaSaca(mano) {
    if (!J.rival.saco.length || mano.length >= MANO) return false;
    if (guion.ia === 'saca') return unaVez('ia');
    if (conGuia && st.turno === 2) return false;                     // en la primera partida, su primer turno siempre es un ataque
    return mano.length <= 1 || (mano.length === 2 && Math.random() < 0.5);
  }
  function iaAtaca(mano) {                     // procura guardar un dado para defenderse; la mitad de las veces lanza al azar
    const tope = Math.max(1, Math.min(3, mano.length - 1));
    if (Math.random() < 0.5) return barajar([...mano]).slice(0, Math.min(tope, 1 + Math.floor(Math.random() * 2)));
    return grupos(mano, tope).sort((a, b) => cuantoSuma(b) - cuantoSuma(a) || a.length - b.length)[0];
  }
  function iaResponde(mano, totalMio) {
    if (Math.random() < 0.4) return barajar([...mano]).slice(0, Math.min(2, mano.length));       // muchas veces responde sin pensar
    const ganan = grupos(mano, 3).filter(g => cuantoSuma(g) > totalMio).sort((a, b) => a.length - b.length || cuantoSuma(a) - cuantoSuma(b));
    if (ganan.length) return ganan[0];                               // lo justo para ganar, con los menos dados posibles
    // no le alcanza: suelta un escudo si lo tiene a la vista, o el dado que menos vale, y guarda los buenos
    return [mano.find(d => d.cara === 'escudo') || [...mano].sort((a, b) => cuantoSuma([a]) - cuantoSuma([b]))[0]];
  }
  const elGuion = mano => (guion.imo && st.partidas === 1 && unaVez('imo') ? mano.slice(0, guion.imo) : null);
  async function turnoRival() {                // devuelve su tiro, o null si sacó del saco o pasó
    const mano = enMano('rival');
    st.fase = 'rival'; pintarBoton();
    if (!mano.length && !J.rival.saco.length) {
      historia.push({ turno: st.turno, que: 'pasa', lado: 'rival' });
      rival.reaccion('sin_dados', 2400, 'No me quedan dados: paso el turno.'); await espera(1700);
      return null;
    }
    if (iaSaca(mano)) {
      rival.reaccion('saca', 3200, explicado.has('saca') ? '' : 'Saco dados de mi saco. Este turno no ataco… y no sabrás cuáles son.');
      explicado.add('saca');
      await espera(700);
      const n = llegar('rival', true); pintarEstado();
      historia.push({ turno: st.turno, que: 'saca', lado: 'rival', cuantos: n });
      await espera(1700);
      return null;
    }
    rival.reaccion('ataca', 2200, guiando() ? GUIA.ataca[st.turno] : ''); await espera(guiando() ? 1900 : 1100);
    const grupo = elGuion(mano) || iaAtaca(mano);
    rival.reaccion('tira', 1400);
    return tirarGrupo('rival', grupo);
  }
  async function respuestaRival(totalMio) {
    const mano = enMano('rival');
    st.fase = 'rival'; pintarBoton();
    if (!mano.length) {
      rival.reaccion('sin_dados', 2800, '¡No tengo dados en la mano! No puedo responder.'); ponerTotal('rival', 0); await espera(1500);
      return sinDados();
    }
    rival.reaccion('piensa', 1500, guiando() ? `Sacaste ${totalMio}. A ver si lo supero…` : ''); await espera(guiando() ? 1500 : 1000);
    const grupo = elGuion(mano) || iaResponde(mano, totalMio);
    rival.reaccion('tira', 1400);
    return tirarGrupo('rival', grupo);
  }

  // --- el dado extra: solo para quien atacaba y ganó el choque. Un dado más que muestre calavera o escudo, y termina su turno ---
  async function tirarExtra(lado, d) {
    await lanzarDados(lado, [d]);
    if (d.cara === 'escudo') await ganarEscudo(lado, 1, [d]);
    else {
      latirDado(d, 1.5, 460, 0.1); cartelon(lado, `${svgIcono('calavera')} GOLPE DE <b>2</b>`, 'morado'); velo('morado'); temblar(0.8);
      cuentaVista[lado].calavera = true; pintarDetalle(lado); explicar('calavera');
      await espera(650);
    }
    return { lado, tipo: d.tipo, id: d.id, cara: d.cara, cayo: d.cayo };
  }
  async function extraMio() {
    const utiles = () => enMano('yo').filter(d => d.regla.extra);
    // se ofrece si un dado ya muestra calavera o escudo, o si queda algún descarte para buscarlo
    const sirve = () => utiles().some(conEfecto) || (utiles().length > 0 && J.yo.descartes > 0);
    if (!sirve()) return null;
    st.fase = 'remate'; sel.clear(); pintarSeleccion(); pintarBoton();
    rival.reaccion('pierde_choque', 0, utiles().some(conEfecto)
      ? 'Ganaste atacando: puedes lanzar 1 dado más que muestre calavera o escudo, por su efecto. O guardarlo.'
      : 'Ganaste atacando. Tu calavera o tu escudo no muestran su efecto: puedes descartarlos para probar suerte, o seguir.');
    senalar('mano');
    let que;
    for (;;) {
      que = await accion();
      if (que !== 'descartar') break;
      await descartar();
      if (!sirve()) { que = 'guardar'; ayuda('No salió calavera ni escudo. Sigue el juego.'); break; }      // ya no hay nada que lanzar ni descartes
    }
    senalar(null);
    const [d] = [...sel];
    sel.clear(); st.fase = 'lanzando'; pintarSeleccion(); pintarBoton();
    return que === 'guardar' || !d || !conEfecto(d) ? null : tirarExtra('yo', d);
  }
  async function extraRival() {
    const d = enMano('rival').find(conEfecto);
    if (!d || Math.random() > 0.8) return null;
    rival.reaccion('remate', 2400, guiando() ? 'Gané atacando: lanzo 1 dado más por su efecto.' : ''); await espera(900);
    return tirarExtra('rival', d);
  }

  async function turno() {
    st.turno++; st.atacaYo = st.turno % 2 === 1;
    limpiarMesa(); pintarEstado();
    if (!quedan('yo') && !quedan('rival')) return fin();
    $('ronda').textContent = `Turno ${st.turno} · ${st.atacaYo ? 'te toca a ti' : 'le toca a ' + IMO.nombre}`;
    marcarDado();
    const ataque = st.atacaYo ? await turnoMio() : await turnoRival();
    if (!ataque) return turno();                                     // sacó dados o pasó: no hay choque
    const defensa = st.atacaYo ? await respuestaRival(ataque.cuenta.total) : await respuestaMia(ataque.cuenta.total);
    const mio = st.atacaYo ? ataque : defensa, suyo = st.atacaYo ? defensa : ataque;

    // el choque: ya están las sumas; ahora, los ataques
    st.fase = 'choque'; pintarBoton();
    const tY = mio.cuenta.total, tR = suyo.cuenta.total, enGuia = guiando();
    const reg = { turno: st.turno, que: 'choque', atacaYo: st.atacaYo, yo: mio, rival: suyo, extra: null, gana: null, golpe: 0, bloqueado: false };
    await espera(450);
    if (tY === tR) { cartel('Empate', 'empate'); rival.reaccion('empate_choque', 3200, enGuia ? 'Empate: nadie pierde vida.' : ''); }
    else {
      const ganoYo = tY > tR, gana = ganoYo ? 'yo' : 'rival', pierde = ganoYo ? 'rival' : 'yo';
      let golpe = (ganoYo ? mio : suyo).cuenta.calavera ? 2 : 1;
      cartel(ganoYo ? '¡Ganas!' : `Gana ${IMO.nombre}`, ganoYo ? 'gano' : 'pierdo');
      latirTotal(gana);
      const yaEsElFin = !J[pierde].escudos && J[pierde].vida - golpe <= 0;
      if (ganoYo === st.atacaYo && !yaEsElFin) {
        reg.extra = ganoYo ? await extraMio() : await extraRival();
        if (reg.extra && reg.extra.cara === 'calavera') golpe = 2;
      }
      reg.gana = gana; reg.golpe = golpe;
      const placa = ganoYo ? 'placaRival' : 'placaYo';
      if (J[pierde].escudos > 0) {                                    // el escudo para el golpe entero
        J[pierde].escudos--; reg.bloqueado = true;
        const r = $(placa).getBoundingClientRect();
        rayos(pantalla.aLocal(r.left + r.width / 2, r.top + r.height / 2), 'celeste', 800);
        flotar('¡Escudo!', ganoYo ? 'en-rival' : 'en-mi', true);
      } else {
        J[pierde].vida = Math.max(0, J[pierde].vida - golpe);
        flotar('−' + golpe, ganoYo ? 'en-rival' : 'en-mi');
        temblar(golpe === 2 ? 2 : 1); if (!ganoYo) velo('rosa');
      }
      latir(placa);
      if (reg.bloqueado) rival.reaccion(ganoYo ? 'escudo' : 'pierde_choque', 3600, ganoYo ? 'Mi escudo paró tu golpe: no pierdo vida.' : 'Tu escudo paró mi golpe: no pierdes vida.');
      else if (ganoYo) rival.reaccion(J.rival.vida <= 0 ? 'pierde' : J.rival.vida <= 2 ? 'vida_baja' : 'pierde_choque', enGuia ? 4200 : 3200,
        enGuia && J.rival.vida > 0 ? `Tu ${tY} le gana a mi ${tR}: pierdo ${golpe} de vida.` : '');
      else rival.reaccion(J.yo.vida <= 0 ? 'gana' : 'gana_choque', enGuia ? 4200 : 3200,
        enGuia && J.yo.vida > 0 ? `Mi ${tR} le gana a tu ${tY}: pierdes ${golpe} de vida.` : '');
    }
    reg.vida = { yo: J.yo.vida, rival: J.rival.vida }; reg.escudos = { yo: J.yo.escudos, rival: J.rival.escudos };
    historia.push(reg);
    pintarEstado();
    await espera(900);
    if (J.yo.vida <= 0 || J.rival.vida <= 0) return fin();
    st.fase = 'siguiente'; pintarBoton(); senalar('boton');
    await accion();
    senalar(null);
    turno();
  }
  function latirTotal(lado) {                  // el total que gana el choque da un último golpe
    const el = $(lado === 'yo' ? 'totalYo' : 'totalRival'), k = +el.style.getPropertyValue('--k') || 1;
    if (!calma) el.animate([{ transform: `translate(-50%, -50%) scale(${k})` }, { transform: `translate(-50%, -50%) scale(${k * 1.45})`, offset: 0.35 }, { transform: `translate(-50%, -50%) scale(${k})` }], { duration: dura(520), easing: 'ease-out' });
  }

  function fin() {
    st.fase = 'fin'; pintarBoton(); senalar(null);
    for (const d of J.yo.todos) if (d.menos) { d.menos = 0; quitarEtiqueta(d.marca); d.marca = null; }
    const porDados = J.yo.vida > 0 && J.rival.vida > 0;
    const r = J.yo.vida > J.rival.vida ? 'gano' : J.rival.vida > J.yo.vida ? 'pierdo' : 'empate';
    if (porDados) rival.reaccion(r === 'gano' ? 'pierde' : r === 'pierdo' ? 'gana' : 'empate_choque', 0);
    $('finTitulo').textContent = r === 'gano' ? '¡Ganaste!' : r === 'pierdo' ? 'Perdiste' : 'Empate';
    const turnos = plural(st.turno, 'turno', 'turnos');
    $('finTexto').textContent = porDados
      ? `Se acabaron los dados. ${r === 'empate' ? 'Quedaron con la misma vida.' : `Gana quien tiene más vida: ${J.yo.vida} contra ${J.rival.vida}.`}`
      : r === 'gano' ? `Dejaste a ${IMO.nombre} sin vida en ${turnos}.` : `${IMO.nombre} te dejó sin vida en ${turnos}.`;
    setTimeout(() => { $('fin').hidden = false; }, 900);
  }

  function nuevaPartida() {
    for (const lado of ['yo', 'rival']) if (J[lado]) for (const d of J[lado].todos) { soltar(d.malla); mundo.escena.remove(d.malla); }
    for (let i = tiros.length - 1; i >= 0; i--) if (tiros[i].encoge) tiros.splice(i, 1);
    for (const t of [...etiquetas]) quitarEtiqueta(t);
    for (let i = 0; i < MANO; i++) { mundo.marcarRanura(i, false); tapar(i, false); }
    const primera = st.partidas === 0;
    const hacer = (lado, tipos) => { const todos = tipos.map(t => crearDado(lado, t)); return { vida: VIDA, escudos: 0, descartes: lado === 'yo' ? DESCARTES : 0, saco: [...todos], mano: Array(MANO).fill(null), todos }; };
    const mios = pedido('mano'), suyos = pedido('rival');
    J.yo = hacer('yo', mios.length ? mios : primera ? [...SACO_MIO] : barajar([...SACO_MIO]));
    J.rival = hacer('rival', suyos.length ? suyos : primera ? [...IMO.saco] : barajar([...IMO.saco]));
    st.partidas++; st.turno = 0; sel.clear(); enMesa = []; historia.length = 0;
    limpiarMesa(); $('decidido').textContent = 'Lo que muestra tu mano ya está decidido'; $('decidido').classList.remove('ok');
    // al empezar, los 5 primeros dados de cada saco, a la vista de los dos
    llegar('yo', false, primera ? guion.caras.yo : null); llegar('rival', false, primera ? guion.caras.rival : null);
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
    manoRival: () => J.rival.mano.map(d => (d ? (d.oculto ? '?' : d.tipo) : null)),
    carasRival: () => J.rival.mano.map(d => (d ? (d.oculto ? '?' : d.cara) : null)),
  };
}

arrancar();
