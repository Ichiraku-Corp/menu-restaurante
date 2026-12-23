// Mesa de dados 3D · prueba jugable.
// Cada jugador empieza con 5 de vida y una mano de 5 dados; el resto espera en su saco. Cada dado se usa una vez.
// En tu turno eliges:
//   · ATACAR: tocas de 1 a 5 dados de tu mano y los lanzas. El otro ve tu total y responde con los suyos.
//   · SACAR DEL SACO: rellenas tu mano. Ese turno no atacas, y el rival ve esos dados nuevos con «?».
// Primero las sumas: números + jugada de póker (par +1, doble par +2…) y, con estrella, todo ×2.
// Luego los ataques: quien saca menos baja 1 de vida (2 si quien gana tiene una calavera), salvo que tenga escudo.
// Si gana quien atacaba, puede lanzar 1 dado más por su efecto (calavera o escudo), y después le toca al otro.
import { puedeDibujar3D } from './compat.js';
import { crearPantalla } from './pantalla.js';
import { crearEscena, MESA, CALIDADES } from './escena.js';
import { TIPOS, texturaDado, planearTiro, caraArriba, orientacionFinal, apoyo } from './dados.js';
import { IMO, crearRival } from './rival.js';
import { ASPECTOS, ORDEN_ASPECTOS } from './aspectos.js';
import { DADOS, JUGADAS, VIDA, MANO, MAX_TIRO, contar, decir } from './reglas.js';
import { svgIcono } from './iconos.js';
import { tirar } from './servidor-de-prueba.js';

const $ = id => document.getElementById(id);
// ?vel=4 hace que todo vaya 4 veces más rápido. Solo lo usan las pruebas automáticas, para jugar muchas partidas.
const VEL = Math.max(0.25, +new URLSearchParams(location.search).get('vel') || 1);
const espera = ms => new Promise(r => setTimeout(r, ms / VEL));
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
  //   ?tiro=5.5.e-2.3         lo que sale en el primer choque: mis dados y, tras el guion, los de Imo
  //                           (un número, o c = calavera, e = estrella, t = trébol, s = escudo, n = nada)
  //   ?re=6-4                 lo que sale al relanzar por el trébol; ?remate=c  lo que saca el dado extra
  //   ?ia=saca                Imo saca del saco en su primer turno
  const consulta = new URLSearchParams(location.search);
  $('juego').classList.toggle('limpio', consulta.has('limpio'));
  const LETRA = { c: 'calavera', e: 'estrella', t: 'trebol', s: 'escudo', n: 'nada' };
  const leer = s => (s || '').split('.').filter(Boolean).map(p => LETRA[p] || +p);
  const porLado = clave => { const [a, b] = (consulta.get(clave) || '').split('-'); return { yo: leer(a), rival: leer(b) }; };
  const guion = { tiro: consulta.has('tiro') ? porLado('tiro') : null, re: porLado('re'), extra: leer(consulta.get('remate'))[0], ia: consulta.get('ia'), usado: {} };
  const pedido = clave => (consulta.get(clave) || '').split(',').filter(t => DADOS[t]);
  const unaVez = clave => (guion.usado[clave] ? false : (guion.usado[clave] = true));

  const mundo = crearEscena($('lienzo'), $('fondo'), { nombreRival: IMO.nombre });
  const T = mundo.T;
  const rival = crearRival(IMO, { capa: $('capaRival'), img: $('rivalImg'), globo: $('globo'), emote: $('emote'), gota: $('gota') });

  // --- los dados: un material por tipo y por dueño; "reposo" es cómo descansa cada tipo en la mano ---
  const materiales = { yo: {}, rival: {} }, reposo = {};
  for (const id in DADOS) {
    for (const lado in materiales) materiales[lado][id] = new T.MeshStandardMaterial({ roughness: 0.36, metalness: 0 });
    const q = orientacionFinal(TIPOS[id], DADOS[id].muestra);            // en la mano enseñan su cara más reconocible
    reposo[id] = { q, y: apoyo(TIPOS[id], q) };
  }
  const matMisterio = new T.MeshStandardMaterial({ roughness: 0.4, metalness: 0, map: texturaDado(TIPOS.misterio, '#EA5BA6', '#ffffff') });
  let serie = 0;
  function crearDado(lado, tipo) {
    const malla = new T.Mesh(TIPOS[tipo].geometria, materiales[lado][tipo]);
    malla.castShadow = true; malla.visible = false; mundo.escena.add(malla);
    return { id: ++serie, lado, tipo, def: TIPOS[tipo], regla: DADOS[tipo], malla, ranura: -1, cara: null, oculto: false };
  }

  // --- el aspecto de la mesa: se elige con el botón o con #ramen, #cafe o #arcade al final de la dirección ---
  let iAspecto = Math.max(0, ORDEN_ASPECTOS.indexOf(location.hash.slice(1)));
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
  const etiquetas = [];                        // lo que sacó cada dado lanzado, y el «?» de mis dados ocultos
  function colocar() {
    const e = pantalla.est;
    mundo.ajustar(e.w, e.h);
    rival.colocar(mundo.aPantalla(0, 0.035, MESA.borde).y, e.h);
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
  // Dónde descansa cada dado de la mano: la mía, grande y cerca; la de la rival, pequeña y a su lado.
  const hueco = (lado, i) => (lado === 'yo'
    ? { x: (i - (MANO - 1) / 2) * MESA.pasoMano, z: MESA.filaMano, e: 1 }
    : { x: MESA.manoRival.x + (i - (MANO - 1) / 2) * MESA.manoRival.paso, z: MESA.manoRival.z, e: MESA.manoRival.escala });

  // --- lo que se ve: vidas, escudos, sacos, botones, flechas de la guía ---
  function pintarEstado() {
    for (const [lado, v, e] of [['yo', 'vidaYo', 'escudoYo'], ['rival', 'vidaRival', 'escudoRival']]) {
      const j = J[lado];
      [...$(v).children].forEach((c, i) => c.classList.toggle('perdida', i >= j.vida));
      $(v).setAttribute('aria-label', `${j.vida} de vida`);
      $(e).hidden = !j.escudos; $(e).lastChild.textContent = j.escudos > 1 ? '×' + j.escudos : '';
    }
    $('miSaco').textContent = J.yo.saco.length ? `En tu saco: ${plural(J.yo.saco.length, 'dado', 'dados')}` : 'Tu saco está vacío';
    $('suSaco').textContent = J.rival.saco.length ? `En su saco: ${plural(J.rival.saco.length, 'dado', 'dados')}` : 'Su saco está vacío';
  }
  function senalar(donde) {
    $('dedo').hidden = !((donde === 'boton' || donde === 'sacar') && guiando());
    $('dedo').classList.toggle('arriba', donde === 'sacar');
    // la flecha de la mano señala un dado que sirva: el primero de la mano o, en el dado extra, una calavera o un escudo
    const d = donde === 'mano' && guiando() ? enMano('yo').find(x => st.fase !== 'remate' || x.regla.extra) : null;
    $('dedoMano').hidden = !d;
    if (d) { marcas.dedoMano = { x: hueco('yo', d.ranura).x, y: 0.36, z: MESA.filaMano }; colocar(); }
  }
  function pintarBoton() {
    const n = sel.size, mano = enMano('yo').length; let texto = '¡Dados al aire!', activo = false;
    if (st.fase === 'elige') { activo = n > 0; texto = n ? `Lanzar ${plural(n, 'dado', 'dados')}` : mano ? 'Elige tus dados' : 'Sin dados en la mano'; }
    else if (st.fase === 'remate') { activo = n === 1; texto = n ? 'Lanzar dado extra' : 'Elige 1 dado'; }
    else if (st.fase === 'siguiente') { activo = true; texto = 'Siguiente turno'; }
    else if (st.fase === 'rival') texto = `Juega ${IMO.nombre}…`;
    else if (st.fase === 'fin') texto = 'Fin de la partida';
    $('lanzar').textContent = texto; $('lanzar').disabled = !activo;
    $('sacar').hidden = !(st.fase === 'elige' && st.modo === 'ataque' && J.yo.saco.length > 0 && mano < MANO);
    $('guardar').hidden = st.fase !== 'remate';
  }
  function ayuda(texto) {                      // la nota de la izquierda: qué hace un dado o qué acaba de pasar
    const el = $('ayudaDado');
    el.textContent = texto; el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    clearTimeout(tAyuda); tAyuda = setTimeout(() => { el.hidden = true; }, 6000);
  }
  const EXPLICA = {
    estrella: 'Salió estrella: esa suma vale el doble.', calavera: 'Salió calavera: si ese jugador gana el choque, quita 2 de vida.',
    escudo: 'Salió escudo: salva del próximo golpe.', trebol: 'Salió trébol: los dados con 1 o 2 se lanzan otra vez.',
  };
  function explicar(que, texto) { if (!explicado.has(que)) { explicado.add(que); ayuda(texto || EXPLICA[que]); } }
  function ponerTotal(lado, n) {
    const id = lado === 'yo' ? 'totalYo' : 'totalRival', el = $(id);
    marcas[id] = ANCLA[lado];
    el.textContent = n; el.hidden = false; el.classList.remove('entra'); void el.offsetWidth; el.classList.add('entra');
    colocar();
  }
  // Debajo de cada total, la cuenta en pequeño: «10 +1 ×2» (suma, jugada y estrella) y la calavera si la hay.
  const cuentaVista = { yo: { formula: '', calavera: false }, rival: { formula: '', calavera: false } };
  function pintarDetalle(lado) {
    const c = cuentaVista[lado];
    $(lado === 'yo' ? 'detalleYo' : 'detalleRival').innerHTML = (c.formula ? `<span class="chip">${c.formula}</span>` : '') + (c.calavera ? `<span class="chip golpe">${svgIcono('calavera')}</span>` : '');
  }
  // Un letrero que salta sobre los dados lanzados de un jugador: «Par +1», «×2», «¡Otra vez!».
  function saltar(lado, html, clase = '') {
    const suyos = enMesa.filter(d => d.lado === lado), x = suyos.length ? suyos.reduce((s, d) => s + d.sitio.x, 0) / suyos.length : ANCLA[lado].x;
    const el = document.createElement('div'), s = mundo.aPantalla(x, 0.32, MESA.fila);
    el.className = 'dano texto ' + clase; el.innerHTML = html; el.style.left = s.x + 'px'; el.style.top = s.y + 'px';
    $('ui').appendChild(el); setTimeout(() => el.remove(), 1400);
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
  function etiquetar(d) {                      // lo que sacó, encima del dado
    quitarEtiqueta(d.etiqueta);
    const el = document.createElement('div');
    el.className = 'valor' + (d.lado === 'rival' ? ' de-rival' : ''); el.innerHTML = marcaHtml(d.cara);
    $('ui').appendChild(el);
    d.etiqueta = { el, p: { x: d.malla.position.x, y: d.malla.position.y + d.def.radio + 0.04, z: d.malla.position.z } };
    etiquetas.push(d.etiqueta);
  }
  function limpiarMesa() {
    for (const d of enMesa) { tiros.push({ malla: d.malla, encoge: true, t0: performance.now() }); quitarEtiqueta(d.etiqueta); d.etiqueta = null; }
    enMesa = [];
    for (const id of ['totalYo', 'totalRival', 'choque']) { $(id).hidden = true; marcas[id] = null; }
    for (const lado of ['yo', 'rival']) { cuentaVista[lado] = { formula: '', calavera: false }; pintarDetalle(lado); }
  }

  // --- las manos: 5 huecos por jugador. La mía se ve entera; de la rival, los dados que sacó del saco se ven como un cubo con «?» ---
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
  function insignia(d) {                       // el «?» sobre un dado mío que la rival no conoce
    const el = document.createElement('div'), h = hueco('yo', d.ranura);
    el.className = 'valor secreto'; el.textContent = '?';
    $('ui').appendChild(el);
    d.insignia = { el, p: { x: h.x + 0.08, y: 0.31, z: h.z } };
    etiquetas.push(d.insignia); colocar();
  }
  function alHueco(d, i, tarda) {
    const j = J[d.lado], h = hueco(d.lado, i), y = reposo[d.tipo].y * h.e;
    j.mano[i] = d; d.ranura = i; d.elegido = false;
    soltar(d.malla);
    d.malla.quaternion.copy(reposo[d.tipo].q);
    if (d.lado === 'rival') {
      if (d.oculto) { d.malla.visible = false; tapar(i, true); return; }
      d.malla.visible = true; d.malla.scale.setScalar(0.01); d.malla.position.set(h.x, y + 0.3, h.z);      // cae a su hueco
      mover(d.malla, { x: h.x, y, z: h.z }, tarda, h.e);
    } else {
      d.malla.visible = true; d.malla.scale.setScalar(1); d.malla.position.set(h.x, y, h.z + 0.55);       // entra desde mi lado de la mesa
      mover(d.malla, { x: h.x, y, z: h.z }, tarda);
      if (d.oculto) insignia(d);
    }
  }
  // Al empezar: los 5 primeros dados del saco, a la vista de los dos.
  function repartir(lado) {
    for (let i = 0; i < MANO && J[lado].saco.length; i++) { const d = J[lado].saco.shift(); d.oculto = false; alHueco(d, i, 0.3 + i * 0.05); }
  }
  // Sacar del saco: se rellenan los huecos vacíos con dados que el otro no conoce. Devuelve cuántos salieron.
  function sacar(lado) {
    let n = 0;
    for (let i = 0; i < MANO && J[lado].saco.length; i++) if (!J[lado].mano[i]) { const d = J[lado].saco.shift(); d.oculto = true; alHueco(d, i, 0.3 + n * 0.07); n++; }
    return n;
  }
  function pintarSeleccion() {
    for (let i = 0; i < MANO; i++) {
      const d = J.yo.mano[i], si = !!d && sel.has(d);
      mundo.marcarRanura(i, si);
      if (!d || d.elegido === si) continue;
      d.elegido = si;
      const h = hueco('yo', i);
      mover(d.malla, { x: h.x, y: reposo[d.tipo].y + (si ? 0.075 : 0), z: h.z }, 0.14, si ? 1.12 : 1);
    }
  }
  function alternar(d) {
    if (!d || (st.fase !== 'elige' && st.fase !== 'remate')) return;
    if (st.fase === 'remate' && !d.regla.extra) { ayuda('Ese dado no hace nada como dado extra. Solo sirven la calavera y el escudo.'); return; }
    ayuda(d.regla.ayuda);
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
        const h = hueco(lado, d.ranura), s = mundo.aPantalla(h.x, reposo[d.tipo].y * h.e, h.z), dist = Math.hypot(s.x - p.x, s.y - p.y);
        if (dist < min) { min = dist; mejor = d; }
      }
      return mejor;
    };
    const mio = masCerca('yo', pantalla.est.h * 0.09);
    if (mio) { if (st.fase === 'elige' || st.fase === 'remate') alternar(mio); else ayuda(mio.regla.ayuda); return; }
    const suyo = masCerca('rival', pantalla.est.h * 0.055);
    if (suyo) ayuda(suyo.oculto ? `Dado oculto: ${IMO.nombre} lo sacó de su saco. No sabrás cuál es hasta que lo lance.` : `De ${IMO.nombre} · ${suyo.regla.ayuda}`);
  });
  $('lanzar').addEventListener('click', () => { if (st.fase === 'siguiente' || sel.size) responder('lanzar'); });
  $('sacar').addEventListener('click', () => { if (st.fase === 'elige' && st.modo === 'ataque') responder('sacar'); });
  $('guardar').addEventListener('click', () => { if (st.fase === 'remate') responder('guardar'); });

  // --- lanzar: lo que sale llega decidido y aquí solo se anima ---
  function lanzar(lado, grupo, caras) {
    const mios = lado === 'yo', n = grupo.length, ya = enMesa.filter(d => d.lado === lado).length, ahora = performance.now(), separa = paso();
    return Promise.all(grupo.map((d, i) => {
      const h = hueco(lado, d.ranura);
      d.cara = caras[i];
      J[lado].mano[d.ranura] = null;
      soltar(d.malla);
      if (mios) { mundo.marcarRanura(d.ranura, false); quitarEtiqueta(d.insignia); d.insignia = null; }
      else if (d.oculto) {                                           // el cubo con «?» se destapa: aparece el dado de verdad
        tapar(d.ranura, false);
        d.malla.position.set(h.x, reposo[d.tipo].y * h.e, h.z); d.malla.scale.setScalar(h.e); d.malla.quaternion.copy(reposo[d.tipo].q);
      }
      d.oculto = false; d.ranura = -1; d.malla.visible = true;
      // cada dado ocupa el siguiente lugar libre, del centro hacia afuera; el de más a la izquierda de mi mano cae más a la izquierda
      const lugar = ya + (mios ? n - 1 - i : i);
      d.sitio = { x: (mios ? -1 : 1) * (PRIMERO + lugar * separa), z: MESA.fila + (Math.random() - 0.5) * 0.07 };
      const p = d.malla.position, e0 = d.malla.scale.x;
      const plan = planearTiro(d.def, { desde: { x: p.x, z: p.z }, hasta: d.sitio, valor: d.cara, alto0: Math.max(0, p.y - reposo[d.tipo].y), arco: mios ? 0.3 : 0.24, giroInicial: d.malla.quaternion.clone() });
      enMesa.push(d);
      return new Promise(fin => tiros.push({ malla: d.malla, plan, t0: ahora + i * 70, e0, fin }));
    })).then(() => { for (const d of grupo) { d.cayo = caraArriba(d.def, d.malla.quaternion); etiquetar(d); } colocar(); });
  }
  // El trébol: los dados que sacaron 1 o 2 se levantan, vuelven hacia su dueño y se lanzan otra vez al mismo sitio.
  async function relanzar(lado, pares) {
    for (const [d] of pares) {
      quitarEtiqueta(d.etiqueta); d.etiqueta = null;
      mover(d.malla, { x: d.sitio.x, y: d.malla.position.y + 0.3, z: d.sitio.z + (lado === 'yo' ? 0.2 : -0.17) }, 0.26);
    }
    await espera(300);
    const ahora = performance.now();
    await Promise.all(pares.map(([d, cara], i) => {
      d.cara = cara; soltar(d.malla);
      const p = d.malla.position;
      const plan = planearTiro(d.def, { desde: { x: p.x, z: p.z }, hasta: d.sitio, valor: cara, alto0: 0.3, arco: 0.08, giroInicial: d.malla.quaternion.clone() });
      return new Promise(fin => tiros.push({ malla: d.malla, plan, t0: ahora + i * 60, e0: 1, fin }));
    }));
    for (const [d] of pares) { d.cayo = caraArriba(d.def, d.malla.quaternion); etiquetar(d); }
    colocar();
  }
  // Primero las sumas: los números, luego lo que añade la jugada y, si hay estrella, el doble.
  async function mostrarCuenta(lado, c) {
    const v = cuentaVista[lado];
    ponerTotal(lado, c.suma);
    if (c.jugada) {
      await espera(520);
      v.formula = `${c.suma} +${c.bono}`; pintarDetalle(lado); saltar(lado, `${c.jugada.nombre} +${c.bono}`, 'oro'); ponerTotal(lado, c.suma + c.bono);
      explicar(c.jugada.id, `${c.jugada.nombre} (${c.jugada.como}): suma +${c.bono}.`);
    }
    if (c.doble) {
      await espera(c.jugada ? 760 : 520);
      v.formula = `${v.formula || c.suma} ×2`; pintarDetalle(lado); saltar(lado, `${svgIcono('estrella')} ×2`, 'oro'); ponerTotal(lado, c.total);
      explicar('estrella');
    }
    if (c.calavera) { v.calavera = true; pintarDetalle(lado); explicar('calavera'); }
    if (c.escudos) ganarEscudo(lado, c.escudos);
  }
  function ganarEscudo(lado, n) {
    J[lado].escudos += n; pintarEstado();
    flotar('Escudo', lado === 'yo' ? 'en-mi' : 'en-rival', true); latir(lado === 'yo' ? 'placaYo' : 'placaRival');
    explicar('escudo');
  }
  // Lanza un grupo de dados de un jugador y devuelve todo lo que pasó (lo que se decidió y dónde cayó cada dado).
  async function tirarGrupo(lado, grupo) {
    const forzar = guion.tiro && st.partidas === 1 && unaVez('tiro-' + lado) ? { primeras: guion.tiro[lado], segundas: guion.re[lado] } : null;
    const t = tirar(grupo.map(d => d.tipo), forzar);                 // ← el servidor decide ANTES de que el dado se mueva
    if (lado === 'yo') { $('decidido').textContent = `Ya decidido: ${lista(t.finales.map(decir))}`; $('decidido').classList.remove('ok'); }
    await lanzar(lado, grupo, t.primeras);
    if (t.relanzados.length) {
      saltar(lado, `${svgIcono('trebol')} ¡Otra vez!`, 'suerte'); explicar('trebol');
      await espera(700);
      await relanzar(lado, t.relanzados.map(i => [grupo[i], t.finales[i]]));
    }
    const cayo = grupo.map(d => d.cayo), igual = grupo.every((d, i) => d.cayo === t.finales[i]);
    if (lado === 'yo') {
      $('decidido').textContent = `Ya decidido: ${lista(t.finales.map(decir))} · ${igual ? 'cayó igual ✓' : 'no coincidió ✗'}`;
      $('decidido').classList.toggle('ok', igual);
    }
    await mostrarCuenta(lado, t.cuenta);
    return { tipos: grupo.map(d => d.tipo), ids: grupo.map(d => d.id), ...t, cayo, igual };
  }
  const sinDados = () => ({ tipos: [], ids: [], primeras: [], relanzados: [], finales: [], cuenta: contar([]), cayo: [], igual: true });

  // --- mi turno: atacar con los dados que elija, o sacar del saco ---
  const GUIA = {
    elige: {
      1: 'Toca los dados que quieras lanzar y luego «Lanzar». Gana la suma más alta: quien pierde baja 1 de vida.',
      3: 'Los dados se gastan. Si te quedan pocos, toca «Sacar del saco»: ese turno no atacas, pero yo no veré qué dados sacaste.',
    },
    ataca: { 2: 'Ahora ataco yo. Mira mi total y responde con tus dados.' },
  };
  async function tiroMio() {
    const grupo = [...sel].sort((a, b) => a.ranura - b.ranura);
    sel.clear(); st.fase = 'lanzando'; pintarBoton();
    return tirarGrupo('yo', grupo);
  }
  async function turnoMio() {                  // devuelve mi tiro, o null si saqué del saco o pasé
    const mano = enMano('yo'), g = guiando() && GUIA.elige[st.turno];
    if (!mano.length && !J.yo.saco.length) {
      historia.push({ turno: st.turno, que: 'pasa', lado: 'yo' });
      rival.reaccion('espera', 2400, 'No te quedan dados: pasas el turno.'); await espera(1700);
      return null;
    }
    st.fase = 'elige'; st.modo = 'ataque'; sel.clear(); pintarSeleccion(); pintarBoton();
    rival.reaccion(st.turno === 1 ? 'inicio' : 'espera', g || !mano.length ? 0 : 3200, g || (mano.length ? '' : 'No tienes dados en la mano: saca del saco.'));
    senalar(mano.length ? 'mano' : 'sacar');
    const que = await accion();
    senalar(null);
    if (que !== 'sacar') return tiroMio();
    sel.clear(); st.fase = 'lanzando'; pintarSeleccion(); pintarBoton();
    const n = sacar('yo'); pintarEstado();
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
    await accion();
    senalar(null);
    return tiroMio();
  }

  // --- el turno de la rival. Nivel 1: juega sin pensar mucho ---
  const medio = d => d.regla.caras.reduce((s, c) => s + (typeof c === 'number' ? c : 0), 0) / d.regla.caras.length;
  function iaSaca(mano) {
    if (!J.rival.saco.length || mano.length >= MANO) return false;
    if (guion.ia === 'saca') return unaVez('ia');
    if (conGuia && st.turno === 2) return false;                     // en la primera partida, su primer turno siempre es un ataque
    return mano.length <= 1 || (mano.length === 2 && Math.random() < 0.5);
  }
  function iaAtaca(mano) {                     // casi siempre 2 dados, a veces 1 o 3, y procura guardar uno para defenderse
    const tope = Math.max(1, Math.min(3, mano.length - 1)), n = Math.random() < 0.6 ? 2 : Math.random() < 0.5 ? 1 : 3;
    return barajar([...mano]).slice(0, Math.min(tope, n));
  }
  function iaResponde(mano, totalMio) {
    if (Math.random() < 0.35) return barajar([...mano]).slice(0, Math.min(2, mano.length));      // muchas veces responde sin pensar
    const orden = [...mano].sort((a, b) => medio(b) - medio(a));
    for (let k = 0, s = 0; k < Math.min(3, orden.length); k++) { s += medio(orden[k]); if (s >= totalMio + 0.5) return orden.slice(0, k + 1); }
    // no le alcanza: suelta el dado que menos vale (mejor si es un escudo) y guarda los buenos
    return [mano.find(d => d.tipo === 'escudo') || orden[orden.length - 1]];
  }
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
      const n = sacar('rival'); pintarEstado();
      historia.push({ turno: st.turno, que: 'saca', lado: 'rival', cuantos: n });
      await espera(1700);
      return null;
    }
    rival.reaccion('ataca', 2200, guiando() ? GUIA.ataca[st.turno] : ''); await espera(guiando() ? 1900 : 1100);
    const grupo = guion.tiro && st.partidas === 1 && !guion.usado['tiro-rival'] && guion.tiro.rival.length ? mano.slice(0, guion.tiro.rival.length) : iaAtaca(mano);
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
    const grupo = guion.tiro && st.partidas === 1 && !guion.usado['tiro-rival'] && guion.tiro.rival.length ? mano.slice(0, guion.tiro.rival.length) : iaResponde(mano, totalMio);
    rival.reaccion('tira', 1400);
    return tirarGrupo('rival', grupo);
  }

  // --- el dado extra: solo para quien atacaba y ganó el choque. Un dado más, por su efecto, y termina su turno ---
  async function tirarExtra(lado, d) {
    const t = tirar([d.tipo], guion.extra !== undefined && st.partidas === 1 && unaVez('extra') ? { primeras: [guion.extra] } : null);
    await lanzar(lado, [d], t.primeras);
    const cara = t.primeras[0];
    if (cara === 'escudo') ganarEscudo(lado, 1);
    else if (cara === 'calavera') { cuentaVista[lado].calavera = true; pintarDetalle(lado); saltar(lado, `${svgIcono('calavera')} golpe de 2`); explicar('calavera'); }
    else ayuda('El dado extra no sacó su efecto.');
    await espera(700);
    return { lado, tipo: d.tipo, id: d.id, cara, cayo: d.cayo };
  }
  async function extraMio() {
    if (!enMano('yo').some(d => d.regla.extra)) return null;
    st.fase = 'remate'; sel.clear(); pintarSeleccion(); pintarBoton();
    rival.reaccion('pierde_choque', 0, 'Ganaste atacando: puedes lanzar 1 dado más por su efecto (calavera o escudo), o guardarlo.');
    senalar('mano');
    const que = await accion();
    senalar(null);
    const [d] = [...sel];
    sel.clear(); st.fase = 'lanzando'; pintarSeleccion(); pintarBoton();
    return que === 'guardar' || !d ? null : tirarExtra('yo', d);
  }
  async function extraRival() {
    const utiles = enMano('rival').filter(d => d.regla.extra);
    if (!utiles.length || Math.random() > 0.7) return null;
    rival.reaccion('remate', 2400, guiando() ? 'Gané atacando: lanzo 1 dado más por su efecto.' : ''); await espera(900);
    return tirarExtra('rival', utiles[0]);
  }

  async function turno() {
    st.turno++; st.atacaYo = st.turno % 2 === 1;
    limpiarMesa(); pintarEstado();
    if (!quedan('yo') && !quedan('rival')) return fin();
    $('ronda').textContent = `Turno ${st.turno} · ${st.atacaYo ? 'te toca a ti' : 'le toca a ' + IMO.nombre}`;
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
      const yaEsElFin = !J[pierde].escudos && J[pierde].vida - golpe <= 0;
      if (ganoYo === st.atacaYo && !yaEsElFin) {
        reg.extra = ganoYo ? await extraMio() : await extraRival();
        if (reg.extra && reg.extra.cara === 'calavera') golpe = 2;
      }
      reg.gana = gana; reg.golpe = golpe;
      if (J[pierde].escudos > 0) { J[pierde].escudos--; reg.bloqueado = true; }      // el escudo para el golpe entero
      else J[pierde].vida = Math.max(0, J[pierde].vida - golpe);
      flotar(reg.bloqueado ? '¡Escudo!' : '−' + golpe, ganoYo ? 'en-rival' : 'en-mi', reg.bloqueado); latir(ganoYo ? 'placaRival' : 'placaYo');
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

  function fin() {
    st.fase = 'fin'; pintarBoton(); senalar(null);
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
    const hacer = (lado, tipos) => { const todos = tipos.map(t => crearDado(lado, t)); return { vida: VIDA, escudos: 0, saco: [...todos], mano: Array(MANO).fill(null), todos }; };
    const mios = pedido('mano'), suyos = pedido('rival');
    J.yo = hacer('yo', mios.length ? mios : primera ? [...SACO_MIO] : barajar([...SACO_MIO]));
    J.rival = hacer('rival', suyos.length ? suyos : primera ? [...IMO.saco] : barajar([...IMO.saco]));
    st.partidas++; st.turno = 0; sel.clear(); enMesa = []; historia.length = 0;
    limpiarMesa(); $('decidido').textContent = 'Lo que sale se decide al lanzar'; $('decidido').classList.remove('ok');
    repartir('yo'); repartir('rival');
    turno();
  }
  $('otraVez').addEventListener('click', () => { $('fin').hidden = true; conGuia = false; nuevaPartida(); });

  await rival.listo;
  requestAnimationFrame(cuadro);
  nuevaPartida();

  // Para las pruebas automáticas: tocar un dado de mi mano y mirar cómo va la partida.
  window.__juego = {
    st, J, sel, mundo, historia, tocar: i => alternar(J.yo.mano[i]),
    mano: () => J.yo.mano.map(d => (d ? d.tipo : null)),
    manoRival: () => J.rival.mano.map(d => (d ? (d.oculto ? '?' : d.tipo) : null)),
  };
}

arrancar();
