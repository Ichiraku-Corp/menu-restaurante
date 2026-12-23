// La rival: una capa aparte, detrás de la mesa 3D, que se ve de la cintura para arriba.
// Hoy muestra los dibujos originales de Imo (su sticker animado con la bandeja y su dibujo con la consola).
// Mañana, en este mismo lugar, puede ir un modelo Live2D sin tocar la mesa ni los dados.

export const IMO = {
  nombre: 'Imo', kana: 'イモ', nivel: 'Nivel 1', color: '#F5BE14',
  // Su saco para la partida: 10 dados. En la primera partida sale en este orden: los 5 primeros son su primera mano.
  saco: ['d6', 'd6', 'd6', 'calavera', 'escudo', 'd6', 'moneda', 'd6', 'trebol', 'd6'],
  estilo: 'casual',                                  // nivel 1: juega sin pensar mucho
  // Cada dibujo dice cuánto mide (parte del alto de la pantalla) y cuánto queda tapado por la mesa.
  arte: {
    animada: { src: 'arte/imo-bandeja.webp', alto: 0.6, tapado: 0.07 },
    quieta: { src: 'arte/imo-bandeja-quieta.webp', alto: 0.6, tapado: 0.07 },
    ojos: { src: 'arte/imo-bandeja-ojos.webp', alto: 0.6, tapado: 0.07 },
    gana: { src: 'arte/imo-gana.webp', alto: 0.57, tapado: 0 },
  },
  frases: {
    inicio: ['Cargando partida… GG en 3, 2, 1.', 'Nuevo retador detectado. Dificultad: fácil.'],
    espera: ['Tu turno. Sin presión…', 'Dale, lanza. Yo cuento los cuadros.'],
    ataca: ['Me toca atacar. Mira y aprende.', 'Turno de Imo. Cargando ataque…'],
    responde: ['Responde si puedes.', 'Tu jugada. Yo ya subí el marcador.'],
    piensa: ['Calculando probabilidades…', 'Lag mental… un segundo.'],
    tira: ['¡Combo!', 'Ejecutando jugada.'],
    remate: ['¡Combo final!', 'Golpe extra desbloqueado.'],
    saca: ['Recargando dados… no mires.', 'Saco dados. Contenido secreto.'],
    sin_dados: ['¡Sin dados en la mano! Error de cálculo.', 'Inventario vacío…'],
    escudo: ['¡Escudo activado!', 'Bloqueado. Sin daño.'],
    gana_choque: ['¡Eso es habilidad, no suerte!', 'Resistencia a los dados +1.'],
    pierde_choque: ['Lag. Eso no cuenta… ¿o sí?', 'Ok, eso fue un buen golpe.'],
    empate_choque: ['Empate. Reintentando…'],
    vida_baja: ['Barra de vida en rojo. Modo serio activado.', '¡Necesito una poción!'],
    gana: ['GG. Tus dados ahora son de mi colección.'],
    pierde: ['Logro desbloqueado: vencer a Imo. GG, bien jugado.'],
  },
  // Cada momento tiene su cara: un gesto del cuerpo, una etiqueta y, a veces, otro dibujo por un rato.
  caras: {
    inicio: { gesto: 'saluda', emote: 'Start' },
    espera: { gesto: 'asiente', emote: '' },
    ataca: { gesto: 'empuja', emote: 'Mi turno' },
    responde: { gesto: 'asiente', emote: '' },
    piensa: { gesto: 'ladea', emote: 'Cargando…', arte: 'ojos', ms: 900 },
    tira: { gesto: 'empuja', emote: '¡Combo!' },
    remate: { gesto: 'empuja', emote: '¡Extra!' },
    saca: { gesto: 'asiente', emote: 'Recarga' },
    sin_dados: { gesto: 'tiembla', emote: '¡Ups!', arte: 'ojos', ms: 700, gota: true },
    escudo: { gesto: 'salta', emote: '¡Escudo!' },
    gana_choque: { gesto: 'salta', emote: 'GG', arte: 'gana', ms: 2400 },
    pierde_choque: { gesto: 'tiembla', emote: 'Lag', arte: 'ojos', ms: 700, gota: true },
    empate_choque: { gesto: 'ladea', emote: 'Igual' },
    vida_baja: { gesto: 'tiembla', emote: '¡Poción!', arte: 'ojos', ms: 500, gota: true },
    gana: { gesto: 'salta', emote: 'GG', arte: 'gana', ms: 60000 },
    pierde: { gesto: 'tiembla', emote: 'GG…', arte: 'ojos', ms: 1200, gota: true },
  },
};

const elegir = a => a[Math.floor(Math.random() * a.length)];

export function crearRival(quien, { capa, img, globo, emote, gota }) {
  const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const normal = calma ? 'quieta' : 'animada';
  let tArte = 0, tGlobo = 0, tEmote = 0, ultima = '', actual = 'quieta', yBorde = 0, altoJuego = 0;

  function encuadrar() {
    const a = quien.arte[actual], alto = altoJuego * a.alto;
    capa.style.height = alto + 'px';
    capa.style.top = (yBorde - alto * (1 - a.tapado)) + 'px';
  }
  function mostrar(nombre) {
    if (nombre === actual) return;
    actual = nombre; img.src = quien.arte[nombre].src; encuadrar();
  }
  // Se cargan antes todos los dibujos para que el cambio de cara no parpadee.
  const listo = Promise.all(Object.values(quien.arte).map(a => new Promise(ok => {
    const i = new Image(); i.onload = i.onerror = ok; i.src = a.src;
  }))).then(() => mostrar(normal));

  function gesto(nombre) {
    capa.classList.remove('saluda', 'asiente', 'ladea', 'empuja', 'salta', 'tiembla');
    if (!nombre || calma) return;
    void capa.offsetWidth;                     // reinicia la animación aunque sea el mismo gesto
    capa.classList.add(nombre);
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
    // Coloca a la rival: el borde lejano de la mesa la corta a la altura de la cintura.
    colocar(y, alto) { yBorde = y; altoJuego = alto; encuadrar(); },
  };
}
