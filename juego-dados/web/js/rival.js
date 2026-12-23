// La rival: una capa aparte, detrás de la mesa 3D, que se ve de la cintura para arriba
// (y, si su dibujo la trae, otra capa por encima de la mesa para lo que apoya o estira sobre ella).
// Hoy muestra los dibujos originales de Imo (su sticker animado con la bandeja y su dibujo con la consola).
// Mañana, en este mismo lugar, puede ir un modelo Live2D sin tocar la mesa ni los dados.

import { BARAJA, DADOS } from './reglas.js';

// El saco de Imo: su baraja (los mismos 9 dados que el jugador, con el reparto que esté puesto) y los 7 dados con poder
// (ningún dado de símbolo). En la primera partida sale en este orden: carta par, picante, carta impar, doble, carta impar,
// reyes, espejo, carta par, crítico… (los 5 primeros son su primera mano).
const deCartas = mitad => BARAJA.filter(id => DADOS[id].mitad === mitad), [P, I] = [deCartas('par'), deCartas('impar')];
const SACO_IMO = [P[0], 'picante', I[0], 'doble', I[1], 'reyes', 'espejo', P[1], 'critico', I[2], 'ladron', P[2], 'fuego', I[3], 'dulce', P[3]];

export const IMO = {
  nombre: 'Imo', kana: 'イモ', nivel: 'Nivel 3', color: '#F5BE14',
  mesa: 'arcade',                                    // cada rival juega en su mesa: la de Imo es la sala de juegos
  habilidad: 'lag',                                  // cada rival tiene una habilidad (ver HABILIDADES en reglas.js)
  // Edgar pidió una prueba «más difícil» (23/12/2026): jugando en automático se pierde casi siempre; hay que pensar para ganar.
  // Su saco para la partida: los 9 dados de su baraja y sus dados especiales. En la primera partida sale en este orden:
  // los 5 primeros son su primera mano. (Cuáles especiales lleva se afinó con el laboratorio para que siga igual de difícil.)
  saco: SACO_IMO,
  escudos: 1,                                        // empieza la partida con un escudo guardado
  descartes: 2,                                      // ella también descarta: vuelve a lanzar sus dados flojos (si tiene 2 o más)
  // Cómo elige sus dados. De cada 100 choques: «todo» va con sus tres mejores; «suelta» lanza su peor dado (o un escudo) y
  // guarda los buenos; «azar» juega sin pensar (ya nunca); el resto, sus dos mejores y un tercero solo si suma «tercero» o más.
  // Mira la cinta: si el premio de ahora es grande (golpe doble) juega «grande»; si el grande es el que viene, «guarda».
  juega: {
    normal: { todo: 0.2, suelta: 0.08, azar: 0, tercero: 6 },
    grande: { todo: 0.45, suelta: 0.04, azar: 0, tercero: 4 },
    guarda: { todo: 0.08, suelta: 0.3, azar: 0, tercero: 6 },
  },
  // Cada dibujo dice cuánto mide (parte del alto de la pantalla) y cuánto queda tapado por la mesa.
  arte: {
    animada: { src: 'arte/imo-bandeja.webp', alto: 0.6, tapado: 0.07 },
    quieta: { src: 'arte/imo-bandeja-quieta.webp', alto: 0.6, tapado: 0.07 },
    ojos: { src: 'arte/imo-bandeja-ojos.webp', alto: 0.6, tapado: 0.07 },
    gana: { src: 'arte/imo-gana.webp', alto: 0.57, tapado: 0 },
  },
  // Cuánto se le nota la mano (de 0 a 1): al elegir sus dados pone cara de confiada o de preocupada, y casi siempre es verdad.
  sincera: 0.8,
  // Cuándo pone cada cara, según cuántos dados empujó (1, 2 o 3): confiada si cree que suman eso o más (va fuerte para esa
  // cantidad de dados); preocupada si suman eso o menos. Salen de medir lo que suele sumar: más o menos 1 de cada 4 veces cada una.
  pista: { confia: [10, 20, 33], duda: [3, 12, 23] },
  frases: {
    inicio: ['Cargando partida… GG en 3, 2, 1.', 'Nuevo retador detectado. Dificultad: la mía.'],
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
    pierde: ['Logro desbloqueado: vencer a Imo. GG, bien jugado.'],
  },
  // Cada momento tiene su cara: un gesto del cuerpo, una etiqueta y, a veces, otro dibujo por un rato.
  caras: {
    inicio: { gesto: 'saluda', emote: 'Start' },
    espera: { gesto: 'asiente', emote: '' },
    elige: { gesto: 'empuja', emote: 'Listo' },
    elige_doble: { gesto: 'empuja', emote: '×2' },
    elige_ladron: { gesto: 'empuja', emote: 'Listo' },
    descarta: { gesto: 'ladea', emote: 'Re-roll' },
    confia: { gesto: 'salta', emote: '¡Je, je!' },
    duda: { gesto: 'tiembla', emote: 'Ehh…', arte: 'ojos', ms: 1100, gota: true },
    tira: { gesto: 'empuja', emote: '¡Combo!' },
    escudo: { gesto: 'salta', emote: '¡Escudo!' },
    roba: { gesto: 'salta', emote: '¡Mío!' },
    robada: { gesto: 'tiembla', emote: '¡Oye!', arte: 'ojos', ms: 900, gota: true },
    gana_choque: { gesto: 'salta', emote: 'GG', arte: 'gana', ms: 2400 },
    pierde_choque: { gesto: 'tiembla', emote: '¡Ay!', arte: 'ojos', ms: 700, gota: true },
    empate_choque: { gesto: 'ladea', emote: 'Igual' },
    vida_baja: { gesto: 'tiembla', emote: '¡Poción!', arte: 'ojos', ms: 500, gota: true },
    gana: { gesto: 'salta', emote: 'GG', arte: 'gana', ms: 60000 },
    pierde: { gesto: 'tiembla', emote: 'GG…', arte: 'ojos', ms: 1200, gota: true },
  },
};

const elegir = a => a[Math.floor(Math.random() * a.length)];

// Hay dos maneras de dibujar a una rival:
//  · un sticker (como la Imo de hoy): dice cuánto mide («alto», parte del alto de la pantalla) y cuánto le tapa la mesa («tapado»);
//  · un LIENZO DE PANTALLA COMPLETA (ver guia-personaje/): un dibujo de 1920 × 1080 px que ocupa toda la pantalla, con el borde
//    de la mesa en y = 623. Se marca con «lienzo: true». Puede traer una segunda capa, «encima», con todo lo que pasa por
//    delante del borde de la mesa (manos apoyadas, un brazo que señala al jugador…): esa se dibuja SOBRE la mesa 3D.
//    «cabeza» dice dónde va la etiqueta de su gesto (parte del ancho y del alto del lienzo).
export const LIENZO = { ancho: 1920, alto: 1080, mesa: 623 };

export function crearRival(quien, { capa, img, globo, emote, gota, capaEncima, imgEncima }) {
  const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const normal = calma ? 'quieta' : 'animada';
  const capas = [capa, capaEncima].filter(Boolean);
  let tArte = 0, tGlobo = 0, tEmote = 0, ultima = '', actual = '', yBorde = 0, altoJuego = 0, escala = 1;

  function encuadrar() {
    const a = quien.arte[actual];
    if (!a) return;
    capa.classList.toggle('lienzo', !!a.lienzo);
    if (capaEncima) capaEncima.hidden = !(a.lienzo && a.encima);
    if (a.lienzo) {
      // el lienzo mide lo mismo que la pantalla y su línea de la mesa cae justo en el borde de la mesa 3D
      const alto = altoJuego * escala, arriba = yBorde - alto * LIENZO.mesa / LIENZO.alto;
      for (const c of capas) { c.style.height = alto + 'px'; c.style.top = arriba + 'px'; }
      const [x, y] = a.cabeza || [0.56, 0.05];
      emote.style.left = x * 100 + '%'; emote.style.top = y * 100 + '%';
      gota.style.left = (x + 0.012) * 100 + '%'; gota.style.top = (y + 0.09) * 100 + '%';
    } else {
      const alto = altoJuego * a.alto;
      capa.style.height = alto + 'px';
      capa.style.top = (yBorde - alto * (1 - a.tapado)) + 'px';
      emote.style.left = emote.style.top = gota.style.left = gota.style.top = '';
    }
  }
  function mostrar(nombre) {
    if (nombre === actual) return;
    actual = nombre;
    const a = quien.arte[nombre];
    img.src = a.src;
    if (imgEncima && a.encima) imgEncima.src = a.encima;
    encuadrar();
  }
  // Se cargan antes todos los dibujos para que el cambio de cara no parpadee.
  const cargar = () => Promise.all(Object.values(quien.arte).flatMap(a => [a.src, a.encima]).filter(Boolean).map(src => new Promise(ok => {
    const i = new Image(); i.onload = i.onerror = ok; i.src = src;
  })));
  const listo = cargar().then(() => mostrar(normal));

  function gesto(nombre) {
    for (const c of capas) c.classList.remove('saluda', 'asiente', 'ladea', 'empuja', 'salta', 'tiembla');
    if (!nombre || calma) return;
    void capa.offsetWidth;                     // reinicia la animación aunque sea el mismo gesto
    for (const c of capas) c.classList.add(nombre);
  }
  function otraCara(nombre, ms) {
    clearTimeout(tArte);
    mostrar(nombre);
    tArte = setTimeout(() => mostrar(normal), ms);
  }
  function decir(texto, ms = 2600) {
    clearTimeout(tGlobo);
    globo.textContent = texto; globo.hidden = false;
    globo.classList.remove('entra'); void globo.offsetWidth; globo.classList.add('entra');
    if (ms) tGlobo = setTimeout(() => { globo.hidden = true; }, ms);
  }
  function etiqueta(texto, ms = 1500) {
    clearTimeout(tEmote);
    emote.hidden = !texto; emote.textContent = texto || '';
    if (texto) { emote.classList.remove('entra'); void emote.offsetWidth; emote.classList.add('entra'); tEmote = setTimeout(() => { emote.hidden = true; }, ms); }
  }

  return {
    quien, listo, decir, gesto,
    // Un momento del juego: cambia la cara, el gesto y la frase a la vez. Con fraseFija, dice justo eso.
    reaccion(momento, ms, fraseFija) {
      const c = quien.caras[momento] || {};
      let frase = fraseFija || elegir(quien.frases[momento] || quien.frases.espera);
      if (!fraseFija && frase === ultima && (quien.frases[momento] || []).length > 1) frase = quien.frases[momento].find(f => f !== ultima);
      ultima = frase;
      gesto(c.gesto); etiqueta(c.emote); decir(frase, ms);
      if (c.arte) otraCara(c.arte, c.ms); else if (actual !== normal) { clearTimeout(tArte); mostrar(normal); }
      gota.hidden = !c.gota;
      if (c.gota) { gota.classList.remove('cae'); void gota.offsetWidth; gota.classList.add('cae'); setTimeout(() => { gota.hidden = true; }, 1300); }
    },
    // Cambia todos sus dibujos de una vez (lo usa el botón de prueba que pone el maniquí de medidas).
    ponerArte(arte) { clearTimeout(tArte); quien.arte = arte; actual = ''; return cargar().then(() => mostrar(normal)); },
    // Coloca a la rival: el borde lejano de la mesa la corta a la altura de la cintura.
    // «k» es 1 en las pantallas 16:9 o más anchas; en las menos anchas la mesa se ve más pequeña y el lienzo se encoge igual.
    colocar(y, alto, k = 1) { yBorde = y; altoJuego = alto; escala = k; encuadrar(); },
  };
}
