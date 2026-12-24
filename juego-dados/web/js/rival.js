// La rival: una capa aparte, detrás de la mesa 3D, que se ve de la cintura para arriba
// (y, si su dibujo la trae, otra capa por encima de la mesa para lo que apoya o estira sobre ella).
// Imo va dibujada en el LIENZO DE PANTALLA COMPLETA (ver guia-personaje/): una espera animada y una postura por momento
// (feliz, apenada, pensando, lanzando, victoria, derrotada…). Son la primera entrega de «los jefes» (Edgar, 24/12/2026).
// Mañana, en este mismo lugar, puede ir un modelo Live2D sin tocar la mesa ni los dados.

import { DADOS, barajaCon } from './reglas.js';
import { ARTE_IMO } from './arte-imo.js';

// LA ESCALADA: la rival en cada una de las 10 rondas de la partida. En la ronda 1 empieza como el jugador, desde cero:
// su baraja con todos los huecos vacíos, sin dados especiales, sin escudo y jugando a veces sin pensar. Ronda a ronda
// trae más huecos llenos, más dados especiales, giros, escudos y menos descuidos.
//   llenos      cuántos de los 20 huecos de su baraja trae ya con su cara de habilidad
//   especiales  los dados especiales que lleva en el saco
//   escudos     con cuántos escudos empieza la ronda          giros   cuántas veces puede girar sus dados flojos
//   lag         si usa su habilidad (marcar un dado tuyo con «−1»)
//   azar        de cada 100 choques, cuántos juega sin pensar (un descuido)
// Los números se afinan con el laboratorio (herramientas/laboratorio-de-decisiones.mjs corrida).
// Cuándo pone cada cara, según cuántos dados empujó (1, 2 o 3): confiada si cree que suman eso o más; preocupada si
// suman eso o menos. Salen de medir lo que suele sumar en cada nivel (laboratorio, «pista»): más o menos 1 de cada 4
// veces cada cara. Con la baraja llena de huecos suma menos, así que en las primeras rondas los números son más bajos.
const PISTA_BAJA = { confia: [8, 15, 28], duda: [0, 5, 14] }, PISTA_ALTA = { confia: [8, 18, 32], duda: [0, 9, 20] };
export const NIVELES = [
  { llenos: 0, especiales: [], escudos: 0, giros: 0, lag: false, azar: 0.5, pista: PISTA_BAJA },
  { llenos: 1, especiales: [], escudos: 0, giros: 0, lag: false, azar: 0.45, pista: PISTA_BAJA },
  { llenos: 2, especiales: [], escudos: 0, giros: 0, lag: true, azar: 0.4, pista: PISTA_BAJA },
  { llenos: 3, especiales: [], escudos: 0, giros: 0, lag: true, azar: 0.35, pista: PISTA_BAJA },
  { llenos: 4, especiales: ['picante'], escudos: 0, giros: 1, lag: true, azar: 0.3, pista: PISTA_ALTA },
  { llenos: 6, especiales: ['picante'], escudos: 0, giros: 1, lag: true, azar: 0.25, pista: PISTA_ALTA },
  { llenos: 7, especiales: ['picante', 'doble'], escudos: 0, giros: 1, lag: true, azar: 0.2, pista: PISTA_ALTA },
  { llenos: 8, especiales: ['picante', 'doble'], escudos: 0, giros: 2, lag: true, azar: 0.15, pista: PISTA_ALTA },
  { llenos: 10, especiales: ['picante', 'doble', 'critico'], escudos: 1, giros: 2, lag: true, azar: 0.1, pista: PISTA_ALTA },
  { llenos: 12, especiales: ['picante', 'doble', 'critico', 'espejo'], escudos: 1, giros: 2, lag: true, azar: 0.05, pista: PISTA_ALTA },
];
// El saco de la rival en una ronda: su baraja con los huecos que ya trae llenos y sus dados especiales.
export const sacoDeNivel = ronda => { const n = NIVELES[ronda - 1]; return [...barajaCon(n.llenos), ...n.especiales.map(base => ({ base, caras: [...DADOS[base].caras] }))]; };

export const IMO = {
  nombre: 'Imo', kana: 'イモ', color: '#F5BE14',
  mesa: 'arcade',                                    // cada rival juega en su mesa: la de Imo es la sala de juegos
  habilidad: 'lag',                                  // cada rival tiene una habilidad (ver HABILIDADES en reglas.js)
  // Su saco, sus escudos, sus giros y sus descuidos cambian con la ronda: están en NIVELES, aquí arriba.
  // Cómo elige sus dados. De cada 100 choques: «todo» va con sus tres mejores; «suelta» lanza su peor dado (o un escudo) y
  // guarda los buenos; «azar» juega sin pensar (lo dice su nivel); el resto, sus dos mejores y un tercero solo si suma «tercero» o más.
  // Mira la cinta: si el premio de ahora es grande (golpe doble) juega «grande»; si el grande es el que viene, «guarda».
  juega: {
    normal: { todo: 0.2, suelta: 0.08, azar: 0, tercero: 6 },
    grande: { todo: 0.45, suelta: 0.04, azar: 0, tercero: 4 },
    guarda: { todo: 0.08, suelta: 0.3, azar: 0, tercero: 6 },
  },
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
  // Cuánto se le nota la mano (de 0 a 1): al elegir sus dados pone cara de confiada o de preocupada, y casi siempre es verdad.
  sincera: 0.8,
  // Cuándo pone cada cara (los números de «confiada» y «preocupada») lo dice su nivel: ver NIVELES, arriba.
  frases: {
    menu: ['¿Una partida? Diez rondas, cero piedad.', 'Pulsa «Jugar». Te estoy esperando.', '¿Listo para perder con estilo?'],      // en la portada
    inicio: ['Cargando partida… GG en 3, 2, 1.', 'Nuevo retador detectado. Dificultad: la mía.'],
    ronda: ['Siguiente nivel cargado.', 'Subí de nivel. ¿Y tú?', 'Otra ronda. Ahora voy en serio.', 'Nuevo nivel, nuevos trucos.'],      // al empezar las rondas 2 a 10
    espera: ['Tu turno. Sin presión…', 'Dale, lanza. Yo cuento los cuadros.'],
    // al elegir sus dados: neutra, confiada (va fuerte) o preocupada (va floja)
    elige: ['Listo: ya elegí. Te toca.', 'Dados elegidos. Sin mirar, ¿eh?', 'Yo ya estoy. ¿Y tú?'],
    // lo mismo, cuando el premio de la cinta no es un golpe normal (no dice si va fuerte o floja: eso lo dice su cara)
    elige_doble: ['Este vale doble. Yo ya elegí.', 'Golpe doble en la cinta. ¿Lo peleas?', 'Premio grande. Piénsalo bien.'],
    elige_ladron: ['El premio es un dado tuyo. Ya elegí.', 'Hoy se roba. ¿Qué dado me das?'],
    descarta: ['Re-roll. Está en las reglas.', 'Estos no me sirven. Cambio.'],
    confia: ['Je, je… esto va a doler.', 'Combo cargado al máximo.', 'Con estos dados no pierdo ni queriendo.'],
    duda: ['Ehh… tú tranquilo, lanza.', 'No mires mucho estos dados…', 'Mmm. Podría ser peor… creo.'],
    tira: ['¡Combo!', 'Ejecutando jugada.'],
    escudo: ['¡Escudo activado!', 'Bloqueado. Sin daño.'],
    roba: ['Ese dado me lo llevo. Gracias.', 'Inventario +1. No lo vas a extrañar… mucho.'],
    robada: ['¡Oye, ese dado es mío!', '¡Ladrón! Reportado.'],
    gana_choque: ['¡Eso es habilidad, no suerte!', 'Resistencia a los dados +1.'],
    pierde_choque: ['Eso no cuenta… ¿o sí?', 'Ok, eso fue un buen golpe.'],
    empate_choque: ['Empate. El premio pasa de largo.', 'Empate. Reintentando…'],
    vida_baja: ['Barra de vida en rojo. Modo serio activado.', '¡Necesito una poción!'],
    gana: ['GG. Tus dados ahora son de mi colección.'],
    pierde: ['GG. Esta ronda es tuya.', 'Ronda perdida… cargando revancha.', 'Bien jugado. La próxima va en serio.'],      // pierde una ronda
    pierde_todo: ['Logro desbloqueado: vencer a Imo. GG, bien jugado.'],                                                     // pierde la última: se acabó la partida
  },
  // Cada momento tiene su cara: un gesto del cuerpo, una etiqueta y, casi siempre, otro dibujo por un rato («ms»).
  caras: {
    menu: { gesto: 'saluda', emote: '', arte: 'feliz', ms: 1700 },
    inicio: { gesto: 'saluda', emote: 'Start', arte: 'feliz', ms: 1500 },
    ronda: { gesto: 'saluda', emote: 'Nivel +1', arte: 'guino', ms: 1300 },
    espera: { gesto: 'asiente', emote: '' },
    elige: { gesto: 'empuja', emote: 'Listo', arte: 'guino', ms: 1200 },
    elige_doble: { gesto: 'empuja', emote: '×2', arte: 'guino', ms: 1200 },
    elige_ladron: { gesto: 'empuja', emote: 'Listo', arte: 'guino', ms: 1200 },
    descarta: { gesto: 'ladea', emote: 'Re-roll', arte: 'pensando', ms: 1500 },
    confia: { gesto: 'salta', emote: '¡Je, je!', arte: 'feliz', ms: 2400 },
    duda: { gesto: 'tiembla', emote: 'Ehh…', arte: 'apenada', ms: 2400, gota: true },
    tira: { gesto: 'empuja', emote: '¡Va!', arte: 'lanza', ms: 1150 },
    escudo: { gesto: 'salta', emote: '¡Escudo!', arte: 'feliz', ms: 1700 },
    roba: { gesto: 'salta', emote: '¡Mío!', arte: 'feliz', ms: 1900 },
    robada: { gesto: 'tiembla', emote: '¡Oye!', arte: 'apenada', ms: 1700, gota: true },
    gana_choque: { gesto: 'salta', emote: 'GG', arte: 'victoria', ms: 2300 },
    pierde_choque: { gesto: 'tiembla', emote: '¡Ay!', arte: 'apenada', ms: 1700, gota: true },
    empate_choque: { gesto: 'ladea', emote: 'Igual', arte: 'pensando', ms: 1700 },
    vida_baja: { gesto: 'tiembla', emote: '¡Poción!', arte: 'apenada', ms: 2000, gota: true },
    gana: { gesto: 'salta', emote: 'GG', arte: 'victoria', ms: 600000 },
    pierde: { gesto: 'tiembla', emote: 'GG…', arte: 'derrotada', ms: 600000 },           // se queda rendida sobre la mesa hasta la ronda siguiente
    pierde_todo: { gesto: 'tiembla', emote: 'GG…', arte: 'derrotada', ms: 600000 },
  },
};

// Cómo elige sus dados en una ronda: lo de siempre (IMO.juega), con los descuidos de su nivel («azar»: con un premio
// grande en juego se descuida la mitad).
export function juegaDeNivel(ronda) {
  const a = NIVELES[ronda - 1].azar, J = IMO.juega;
  return { normal: { ...J.normal, azar: a }, grande: { ...J.grande, azar: a / 2 }, guarda: { ...J.guarda, azar: a } };
}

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
