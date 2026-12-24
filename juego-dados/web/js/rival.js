// La rival: una capa aparte, detrás de la mesa 3D, que se ve de la cintura para arriba
// (y, si su dibujo la trae, otra capa por encima de la mesa para lo que apoya o estira sobre ella).
// Imo va dibujada en el LIENZO DE PANTALLA COMPLETA (ver guia-personaje/): una espera animada y una postura por momento
// (feliz, apenada, pensando, lanzando, victoria, derrotada…). Son la primera entrega de «los jefes» (Edgar, 24/12/2026).
// Mañana, en este mismo lugar, puede ir un modelo Live2D sin tocar la mesa ni los dados.

import { DADOS, OBJETOS_RIVAL, barajaCon, esNumero, dadoDeMesa, cuentaDeGrupo, totalDeTablero, proteger } from './reglas.js';
import { ARTE_IMO } from './arte-imo.js';

// LA ESCALADA: lo que juega la rival en cada una de las 10 rondas de la partida. Al empezar la ronda pone en la mesa
// varios grupos de 3 dados de su baraja (su «tablero»): lo que suman es la puntuación que el jugador tiene que igualar
// o superar con sus jugadas. Después de cada jugada que no la alcanza, suelta un dado más. Ronda a ronda trae mejores
// dados, más puntos y más objetos.
//   grupos      cuántos grupos de 3 dados pone en la mesa, más o menos (si con esos no llega al objetivo, pone otro)
//   combos      cuántos de esos grupos, como poco, arman un combo (par, color, escalera…)
//   objetivo    entre cuánto y cuánto suma su tablero al empezar: se sortean sus dados hasta que cae ahí
//   llenos      cuántos de los 20 huecos de su baraja trae llenos (en su tablero solo actúan la estrella y el comodín)
//   especiales  los dados especiales que lleva en el saco (en su mesa solo suman: sus poderes no actúan)
//   suelta      lo menos que vale el dado que suelta después de cada jugada (cada vez suelta mejores dados);
//               «sueltaHasta»: lo más que vale (solo en las dos primeras rondas: ahí suelta dados bajos)
//   fijos       los objetos que trae siempre en esa ronda (el suyo: el Mando de Imo, que da el Lag)
//   alAzar      cuántos objetos más trae, sorteados entre los demás (ver OBJETOS_RIVAL en reglas.js)
// Los números se afinan con el laboratorio (herramientas/laboratorio-del-reto.mjs).
export const NIVELES = [
  { grupos: 4, combos: 1, objetivo: [80, 120], llenos: 0, especiales: [], suelta: 2, sueltaHasta: 6, fijos: [], alAzar: 0 },
  { grupos: 4, combos: 1, objetivo: [95, 130], llenos: 0, especiales: [], suelta: 2, sueltaHasta: 8, fijos: [], alAzar: 0 },
  { grupos: 5, combos: 1, objetivo: [115, 150], llenos: 4, especiales: [], suelta: 2, fijos: ['mando'], alAzar: 0 },
  { grupos: 5, combos: 2, objetivo: [130, 165], llenos: 4, especiales: ['picante'], suelta: 4, fijos: ['mando'], alAzar: 1 },
  { grupos: 5, combos: 2, objetivo: [145, 185], llenos: 8, especiales: ['picante'], suelta: 5, fijos: ['mando'], alAzar: 1 },
  { grupos: 6, combos: 2, objetivo: [165, 205], llenos: 8, especiales: ['picante', 'doble'], suelta: 6, fijos: ['mando'], alAzar: 1 },
  { grupos: 6, combos: 2, objetivo: [185, 230], llenos: 12, especiales: ['picante', 'doble'], suelta: 7, fijos: ['mando'], alAzar: 2 },
  { grupos: 6, combos: 3, objetivo: [205, 255], llenos: 12, especiales: ['picante', 'doble', 'critico'], suelta: 8, fijos: ['mando'], alAzar: 2 },
  { grupos: 7, combos: 3, objetivo: [230, 280], llenos: 16, especiales: ['picante', 'doble', 'critico'], suelta: 9, fijos: ['mando'], alAzar: 3 },
  { grupos: 7, combos: 3, objetivo: [255, 310], llenos: 20, especiales: ['picante', 'picante', 'doble', 'critico'], suelta: 10, fijos: ['mando'], alAzar: 3 },
];
export const MAX_GRUPOS = 9;        // los grupos de 3 que caben en su lado de la mesa
// El saco de la rival en una ronda: su baraja con los huecos que ya trae llenos y sus dados especiales.
const sacoDe = nivel => [...barajaCon(nivel.llenos), ...nivel.especiales.map(base => ({ base, caras: [...DADOS[base].caras] }))];
export const sacoDeNivel = ronda => sacoDe(NIVELES[ronda - 1]);

// Lo que la rival pone en la mesa siempre vale algo: de cada dado solo salen sus cartas y sus números (y el rayo); en
// los grupos del principio, además, la estrella y el comodín si ese dado los trae. Nunca un hueco.
const enMesa = (c, conPoder) => esNumero(c) || c === 'rayo' || (conPoder && (c === 'estrella' || c === 'comodin'));
function dadoAlAzar(d, azar, conPoder) {
  const caras = d.caras.filter(c => enMesa(c, conPoder));
  return dadoDeMesa(d.base, d.caras, caras[Math.floor(azar() * caras.length)]);
}
// Un grupo de su tablero: 3 dados distintos de su saco. El comodín copia su dado más alto del grupo, como los del jugador.
function grupoAlAzar(saco, azar) {
  const quedan = [...saco], dados = [];
  for (let i = 0; i < 3 && quedan.length; i++) dados.push(dadoAlAzar(quedan.splice(Math.floor(azar() * quedan.length), 1)[0], azar, true));
  const numeros = dados.filter(d => typeof d.vale === 'number' && d.cara !== 'comodin');
  for (const d of dados) if (d.cara === 'comodin' && numeros.length) { const alto = numeros.reduce((m, x) => (x.vale > m.vale ? x : m)); d.vale = alto.vale; d.rango = alto.rango; d.palo = alto.palo; }
  return { dados, quemado: false };
}
// El tablero de una ronda: se sortean sus grupos hasta que el total cae en el objetivo del nivel y hay los combos que
// pide. Si con sus grupos no llega (o se pasa), prueba con uno más (o uno menos). «azar()» da un número entre 0 y 1: en
// el juego real lo sortea el servidor del local. «objetos»: los que trae la rival en esta ronda (cambian la cuenta).
export function tableroDe(nivel, azar = Math.random, objetos = []) {
  const s = sacoDe(nivel), [min, max] = nivel.objetivo;
  let mejor = null, falta = Infinity, grupos = nivel.grupos;
  for (let vuelta = 0; vuelta < 6 && falta > 0; vuelta++) {
    let bajo = 0, alto = 0;
    for (let intento = 0; intento < 200; intento++) {
      const t = { grupos: Array.from({ length: grupos }, () => grupoAlAzar(s, azar)) }, total = totalDeTablero(t);
      const combos = t.grupos.filter(g => cuentaDeGrupo(g, t).bono > 0).length;
      if (total < min) bajo++; else if (total > max) alto++;
      const lejos = (total < min ? min - total : total > max ? total - max : 0) + Math.max(0, nivel.combos - combos) * 1000;
      if (lejos < falta) { mejor = t; falta = lejos; }
      if (!lejos) break;
    }
    if (falta > 0) grupos = Math.max(2, Math.min(MAX_GRUPOS, grupos + (bajo > alto ? 1 : -1)));
  }
  // sus objetos van encima: el Pase de arcade dobla sus combos (su total sube por encima del objetivo)
  mejor.pase = objetos.includes('pase'); mejor.paraguas = objetos.includes('paraguas'); mejor.segunda = objetos.includes('segunda');
  if (objetos.includes('omamori')) proteger(mejor);
  return mejor;
}
// Los objetos que trae la rival en una ronda: los fijos de su nivel y otros tantos al azar.
export function objetosDeNivel(nivel, azar = Math.random) {
  const quedan = Object.keys(OBJETOS_RIVAL).filter(o => !nivel.fijos.includes(o)), trae = [...nivel.fijos];
  for (let i = 0; i < nivel.alAzar && quedan.length; i++) trae.push(quedan.splice(Math.floor(azar() * quedan.length), 1)[0]);
  return trae;
}
// Los dados con los que responde a una jugada: de su saco, cada uno con uno de sus números. Ronda a ronda suelta
// mejores dados: «suelta» es lo menos que vale el dado que suelta en ese nivel y «sueltaHasta», lo más (en las
// primeras rondas suelta dados bajos, para que la primera partida no se pierda nada más empezar).
export function respuestaDe(nivel, azar = Math.random, cuantos = 1) {
  const s = sacoDe(nivel);
  return Array.from({ length: cuantos }, () => {
    for (let i = 0; ; i++) { const d = dadoAlAzar(s[Math.floor(azar() * s.length)], azar, false); if ((d.vale >= (nivel.suelta || 0) && d.vale <= (nivel.sueltaHasta || 99)) || i > 80) return d; }
  });
}

export const IMO = {
  nombre: 'Imo', kana: 'イモ', color: '#F5BE14',
  mesa: 'arcade',                                    // cada rival juega en su mesa: la de Imo es la sala de juegos
  habilidad: 'lag',                                  // cada rival tiene una habilidad (ver HABILIDADES en reglas.js)
  // Lo que pone en la mesa, sus dados y sus objetos cambian con la ronda: están en NIVELES, aquí arriba.
  // Sus dibujos: cada uno ocupa toda la pantalla (lienzo) y trae dónde va su recorte (arte-imo.js, que escribe
  // herramientas/preparar-arte.py). «cabeza» es dónde va la etiqueta de su gesto y «globo», dónde va lo que dice (en
  // centésimas del alto de la pantalla: cuánto a la derecha del centro y cuánto desde arriba). «animada» es la espera (respira y parpadea; pesa, así que llega después de lo demás) y
  // «quieta», la misma postura sin moverse. «lanza» y «derrotada» traen además la capa que va por encima de la mesa.
  arte: {
    animada: { ...ARTE_IMO.espera, lienzo: true },
    quieta: { ...ARTE_IMO.base, lienzo: true },
    guino: { ...ARTE_IMO['ojos-cerrados'], lienzo: true },
    feliz: { ...ARTE_IMO.feliz, lienzo: true },
    apenada: { ...ARTE_IMO.apenada, lienzo: true },
    pensando: { ...ARTE_IMO.pensando, lienzo: true, cabeza: [0.6, 0.03] },
    lanza: { ...ARTE_IMO.lanzando, lienzo: true },
    victoria: { ...ARTE_IMO.victoria, lienzo: true, cabeza: [0.725, 0.02], globo: [38, 27] },
    derrotada: { ...ARTE_IMO.derrotada, lienzo: true, cabeza: [0.3, 0.33], globo: [27, 14] },
  },
  frases: {
    menu: ['¿Una partida? Diez rondas, cero piedad.', 'Pulsa «Jugar». Te estoy esperando.', '¿Listo para perder con estilo?'],      // en la portada
    inicio: ['Cargando partida… GG en 3, 2, 1.', 'Nuevo retador detectado. Dificultad: la mía.'],
    ronda: ['Siguiente nivel cargado.', 'Subí de nivel. ¿Y tú?', 'Otra ronda. Ahora voy en serio.', 'Nuevo nivel, nuevos trucos.'],      // al empezar las rondas 2 a 10
    espera: ['Tu turno. Sin presión…', 'Dale, lanza. Yo cuento los cuadros.'],
    tira: ['¡Combo!', 'Ejecutando jugada.', 'Mira y aprende.'],                                     // pone sus dados en la mesa
    reto: ['Ese es mi puntaje. Supéralo… si puedes.', 'Te toca. Tienes pocas jugadas.', 'A ver si llegas, retador.'],      // ya jugó: ahora me toca alcanzarla
    responde: ['Y sumo uno más.', 'Toma: otro dado.', '+1 para mí. Sigue intentando.', 'No tan rápido.'],      // suelta un dado después de mi jugada
    buena: ['Ok, eso fue una buena jugada.', 'Eso no cuenta… ¿o sí?', '¡Oye, eso es mucho!'],          // mi jugada sumó mucho
    floja: ['¿Eso es todo? Je, je.', 'Con eso no me alcanzas.', 'Jugada de tutorial.'],              // mi jugada sumó poco
    cerca: ['Barra de vida en rojo. Modo serio activado.', '¡Necesito una poción!', 'Me estás alcanzando…'],      // ya casi la alcanzo
    robada: ['¡Oye, ese dado es mío!', '¡Ladrón! Reportado.', '¡Mi combo no!'],                      // uno de mis poderes le quitó puntos
    bloquea: ['¡Bloqueado! Sin daño.', 'Paraguas arriba. Sigue intentando.'],                        // su paraguas paró mi ataque
    frenada: ['¡Oye! Mi dado…', 'Lag… pero para mí.', 'Eso es trampa. Bueno, no. Pero casi.'],      // mi escudo o mi extintor no la dejan soltar su dado
    segunda: ['¡Segunda oportunidad!', 'Aún no. ¡Continue!'],                                         // la alcancé, pero traía su segunda oportunidad
    gana: ['GG. Tus dados ahora son de mi colección.', 'Game over. ¿Otra moneda?'],
    pierde: ['GG. Esta ronda es tuya.', 'Ronda perdida… cargando revancha.', 'Bien jugado. La próxima va en serio.'],      // pierde una ronda
    pierde_todo: ['Logro desbloqueado: vencer a Imo. GG, bien jugado.'],                                                     // pierde la última: se acabó la partida
  },
  // Cada momento tiene su cara: un gesto del cuerpo, una etiqueta y, casi siempre, otro dibujo por un rato («ms»).
  caras: {
    menu: { gesto: 'saluda', emote: '', arte: 'feliz', ms: 1700 },
    inicio: { gesto: 'saluda', emote: 'Start', arte: 'feliz', ms: 1500 },
    ronda: { gesto: 'saluda', emote: 'Nivel +1', arte: 'guino', ms: 1300 },
    espera: { gesto: 'asiente', emote: '' },
    tira: { gesto: 'empuja', emote: '¡Va!', arte: 'lanza', ms: 1150 },
    reto: { gesto: 'asiente', emote: 'Tu turno', arte: 'guino', ms: 1400 },
    responde: { gesto: 'empuja', emote: '+1', arte: 'lanza', ms: 1150 },
    buena: { gesto: 'tiembla', emote: '¡Ay!', arte: 'apenada', ms: 1700, gota: true },
    floja: { gesto: 'salta', emote: '¡Je, je!', arte: 'feliz', ms: 1900 },
    cerca: { gesto: 'tiembla', emote: '¡Poción!', arte: 'apenada', ms: 2000, gota: true },
    robada: { gesto: 'tiembla', emote: '¡Oye!', arte: 'apenada', ms: 1700, gota: true },
    bloquea: { gesto: 'salta', emote: '¡Bloqueo!', arte: 'feliz', ms: 1700 },
    frenada: { gesto: 'ladea', emote: 'Lag…', arte: 'pensando', ms: 1700 },
    segunda: { gesto: 'salta', emote: 'Continue', arte: 'feliz', ms: 1900 },
    gana: { gesto: 'salta', emote: 'GG', arte: 'victoria', ms: 600000 },
    pierde: { gesto: 'tiembla', emote: 'GG…', arte: 'derrotada', ms: 600000 },           // se queda rendida sobre la mesa hasta la ronda siguiente
    pierde_todo: { gesto: 'tiembla', emote: 'GG…', arte: 'derrotada', ms: 600000 },
  },
};

const elegir = a => a[Math.floor(Math.random() * a.length)];

// Hay dos maneras de dibujar a una rival:
//  · un sticker: dice cuánto mide («alto», parte del alto de la pantalla) y cuánto le tapa la mesa («tapado»);
//  · un LIENZO DE PANTALLA COMPLETA (ver guia-personaje/): un dibujo de 1920 × 1080 px que ocupa toda la pantalla, con el borde
//    de la mesa en y = 623. Se marca con «lienzo: true». Puede traer una segunda capa, «encima», con todo lo que pasa por
//    delante del borde de la mesa (manos apoyadas, un brazo que señala al jugador…): esa se dibuja SOBRE la mesa 3D.
//    Si el dibujo viene recortado, «caja» (y «cajaEncima») dicen dónde va el recorte dentro del lienzo: [x, y, ancho, alto].
//    «cabeza» dice dónde va la etiqueta de su gesto (parte del ancho y del alto del lienzo).
export const LIENZO = { ancho: 1920, alto: 1080, mesa: 623 };

export function crearRival(quien, { capa, img, globo, emote, gota, capaEncima, imgEncima }) {
  const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const capas = [capa, capaEncima].filter(Boolean);
  const cuerpo = img.parentNode, cuerpoEncima = imgEncima ? imgEncima.parentNode : null;
  img.remove(); if (imgEncima) imgEncima.remove();      // cada dibujo lleva su propia imagen (ver «montar»)
  let tArte = 0, tGlobo = 0, tEmote = 0, ultima = '', actual = '', yBorde = 0, altoJuego = 0, escala = 1;
  let piezas = {}, serie = 0, alCambiar = null, pedido = '';
  // La postura de siempre: la espera animada cuando ya llegó (y si no se pidió menos movimiento); si no, la quieta.
  const normal = () => (!calma && piezas.animada ? 'animada' : 'quieta');

  function encuadrar() {
    const a = quien.arte[actual], p = piezas[actual];
    if (!a || !p) return;
    capa.classList.toggle('lienzo', !!a.lienzo);
    if (capaEncima) capaEncima.hidden = !(a.lienzo && p.encima);
    if (a.lienzo) {
      // el lienzo mide lo mismo que la pantalla y su línea de la mesa cae justo en el borde de la mesa 3D
      const alto = altoJuego * escala, arriba = yBorde - alto * LIENZO.mesa / LIENZO.alto;
      for (const c of capas) { c.style.height = alto + 'px'; c.style.width = alto * LIENZO.ancho / LIENZO.alto + 'px'; c.style.top = arriba + 'px'; }
      const [x, y] = a.cabeza || [0.6, 0.03];
      emote.style.left = x * 100 + '%'; emote.style.top = y * 100 + '%';
      gota.style.left = (x - 0.028) * 100 + '%'; gota.style.top = (y + 0.1) * 100 + '%';
    } else {
      const alto = altoJuego * a.alto, el = p.detras;
      capa.style.height = alto + 'px';
      capa.style.width = alto * (el.naturalWidth || 1) / (el.naturalHeight || 1) + 'px';
      capa.style.top = (yBorde - alto * (1 - a.tapado)) + 'px';
      emote.style.left = emote.style.top = gota.style.left = gota.style.top = '';
    }
  }
  // Cambia de dibujo. El cambio se hace cuando el dibujo nuevo ya está listo para pintarse (un instante después, casi
  // siempre): mientras tanto sigue el anterior, y así nunca se ve un hueco. Si entre tanto se pide otro, gana el último.
  function mostrar(nombre) {
    const p = piezas[nombre];
    if (!p) return;
    pedido = nombre;
    if (nombre === actual) return;
    const cambiar = () => {
      if (pedido !== nombre || piezas[nombre] !== p || nombre === actual) return;
      const antes = piezas[actual];
      actual = nombre;
      if (antes && antes !== p) { antes.detras.classList.remove('ver'); if (antes.encima) antes.encima.classList.remove('ver'); }
      p.detras.classList.add('ver'); if (p.encima) p.encima.classList.add('ver');
      encuadrar();
      const g = quien.arte[nombre].globo;      // lo que dice va al lado de la postura, sin taparla
      globo.style.setProperty('--gx', g ? g[0] : ''); globo.style.setProperty('--gy', g ? g[1] : '');
      if (alCambiar) alCambiar(nombre);
    };
    if (!actual) cambiar(); else Promise.all([p.detras, p.encima].map(lista)).then(cambiar);
  }
  // Un dibujo está listo cuando el navegador ya lo tiene descifrado (no solo descargado).
  const lista = el => (el && el.decode ? el.decode().catch(() => {}) : Promise.resolve());
  // Una imagen por dibujo, todas puestas en su sitio y ya cargadas: así el cambio de cara es instantáneo y no parpadea.
  function imagen(src, donde, caja) {
    const el = new Image();
    el.alt = ''; el.draggable = false; el.decoding = 'async';
    if (caja) Object.assign(el.style, { left: caja[0] / LIENZO.ancho * 100 + '%', top: caja[1] / LIENZO.alto * 100 + '%', width: caja[2] / LIENZO.ancho * 100 + '%', height: caja[3] / LIENZO.alto * 100 + '%' });
    const cargada = new Promise(ok => { el.onload = el.onerror = () => ok(el); }).then(() => lista(el));      // descargada y descifrada
    el.src = src; donde.appendChild(el);
    return { el, lista: cargada };
  }
  function pieza(a, porSrc, esperas) {
    if (!porSrc.has(a.src)) {
      const d = imagen(a.src, cuerpo, a.lienzo ? a.caja || [0, 0, LIENZO.ancho, LIENZO.alto] : null);
      const e = a.lienzo && a.encima && cuerpoEncima ? imagen(a.encima, cuerpoEncima, a.cajaEncima || [0, 0, LIENZO.ancho, LIENZO.alto]) : null;
      esperas.push(d.lista); if (e) esperas.push(e.lista);
      porSrc.set(a.src, { detras: d.el, encima: e ? e.el : null });
    }
    return porSrc.get(a.src);
  }
  // Monta todos los dibujos de la rival. La espera animada pesa bastante más que el resto: mientras llega se ve la
  // postura quieta, y cuando termina de cargar la reemplaza sola.
  function montar() {
    const mia = ++serie;
    for (const p of new Set(Object.values(piezas))) { p.detras.remove(); if (p.encima) p.encima.remove(); }
    piezas = {}; actual = ''; pedido = ''; clearTimeout(tArte);
    const porSrc = new Map(), esperas = [];
    for (const [nombre, a] of Object.entries(quien.arte)) if (nombre !== 'animada' || a.src === (quien.arte.quieta || {}).src) piezas[nombre] = pieza(a, porSrc, esperas);
    return Promise.all(esperas).then(() => {
      if (mia !== serie) return;
      mostrar(normal());
      const a = quien.arte.animada;
      if (a && !piezas.animada && !calma) {
        const tarde = [], p = pieza(a, porSrc, tarde);
        Promise.all(tarde).then(() => { if (mia !== serie) return; piezas.animada = p; if (actual === 'quieta') mostrar('animada'); });
      }
    });
  }
  const listo = montar();

  function gesto(nombre) {
    for (const c of capas) c.classList.remove('saluda', 'asiente', 'ladea', 'empuja', 'salta', 'tiembla');
    if (!nombre || calma) return;
    void capa.offsetWidth;                     // reinicia la animación aunque sea el mismo gesto
    for (const c of capas) c.classList.add(nombre);
  }
  function otraCara(nombre, ms) {
    clearTimeout(tArte);
    mostrar(nombre);
    tArte = setTimeout(() => mostrar(normal()), ms);
  }
  function decir(texto, ms = 2600) {
    clearTimeout(tGlobo);
    globo.textContent = texto; globo.hidden = false;
    globo.classList.remove('entra'); void globo.offsetWidth; globo.classList.add('entra');
    if (ms) tGlobo = setTimeout(() => { globo.hidden = true; }, ms);
  }
  function callar() { clearTimeout(tGlobo); globo.hidden = true; clearTimeout(tEmote); emote.hidden = true; gota.hidden = true; }
  function etiqueta(texto, ms = 1500) {
    clearTimeout(tEmote);
    emote.hidden = !texto; emote.textContent = texto || '';
    if (texto) { emote.classList.remove('entra'); void emote.offsetWidth; emote.classList.add('entra'); tEmote = setTimeout(() => { emote.hidden = true; }, ms); }
  }

  return {
    quien, listo, decir, callar, gesto,
    // Un momento del juego: cambia la cara, el gesto y la frase a la vez. Con fraseFija, dice justo eso.
    reaccion(momento, ms, fraseFija) {
      const c = quien.caras[momento] || {};
      let frase = fraseFija || elegir(quien.frases[momento] || quien.frases.espera);
      if (!fraseFija && frase === ultima && (quien.frases[momento] || []).length > 1) frase = quien.frases[momento].find(f => f !== ultima);
      ultima = frase;
      gesto(c.gesto); etiqueta(c.emote); decir(frase, ms);
      if (c.arte && piezas[c.arte]) otraCara(c.arte, c.ms); else { clearTimeout(tArte); mostrar(normal()); }
      gota.hidden = !c.gota;
      if (c.gota) { gota.classList.remove('cae'); void gota.offsetWidth; gota.classList.add('cae'); setTimeout(() => { gota.hidden = true; }, 1300); }
      return frase;
    },
    // Vuelve a su postura de siempre (lo usa el juego al empezar una ronda o al volver al menú).
    reposo() { clearTimeout(tArte); mostrar(normal()); gesto(''); },
    // Qué dibujo se ve ahora (para las pruebas) y un aviso cada vez que cambia.
    viendo: () => actual, alCambiar(f) { alCambiar = f; },
    // Cambia todos sus dibujos de una vez (lo usa el botón de prueba que pone el maniquí de medidas).
    ponerArte(arte) { quien.arte = arte; return montar(); },
    // Coloca a la rival: el borde lejano de la mesa la corta a la altura de la cintura.
    // «k» es 1 en las pantallas 16:9 o más anchas; en las menos anchas la mesa se ve más pequeña y el lienzo se encoge igual.
    colocar(y, alto, k = 1) { yBorde = y; altoJuego = alto; escala = k; encuadrar(); },
  };
}
