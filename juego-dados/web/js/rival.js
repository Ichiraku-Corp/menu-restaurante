// La rival: una capa aparte, detrás de la mesa 3D.
// Hoy muestra la animación original de Imo (el sticker animado). Mañana, en este mismo lugar,
// puede ir un modelo Live2D sin tocar la mesa ni los dados.

export const IMO = {
  nombre: 'Imo', kana: 'イモ', nivel: 'Nivel 1', vida: 18, color: '#F5BE14',
  arte: { animada: 'arte/imo-saludo.webp', quieta: 'arte/imo-quieta.webp', ojosCerrados: 'arte/imo-ojos-cerrados.webp' },
  frases: {
    inicio: ['Cargando partida… GG en 3, 2, 1.', 'Nuevo retador detectado. Dificultad: fácil.'],
    espera: ['Tu turno. Sin presión…', 'Dale, lanza. Yo cuento los cuadros.'],
    piensa: ['Calculando probabilidades…', 'Lag mental… un segundo.'],
    tira: ['¡Combo!', 'Ejecutando jugada.'],
    gana_choque: ['¡Eso es habilidad, no suerte!', 'Resistencia a los dados +1.'],
    pierde_choque: ['Lag. Eso no cuenta… ¿o sí?', 'Ok, eso fue un buen golpe.'],
    empate_choque: ['Empate. Reintentando…'],
    vida_baja: ['Barra de vida en rojo. Modo serio activado.', '¡Necesito una poción!'],
    gana: ['GG. Tus dados ahora son de mi colección.'],
    pierde: ['Logro desbloqueado: vencer a Imo. GG, bien jugado.'],
  },
  // Cada momento tiene su cara: un gesto del cuerpo, una etiqueta y, a veces, los ojos cerrados.
  caras: {
    inicio: { gesto: 'saluda', emote: 'Start' },
    espera: { gesto: 'asiente', emote: '' },
    piensa: { gesto: 'ladea', emote: 'Cargando…', ojos: 900 },
    tira: { gesto: 'empuja', emote: '¡Combo!' },
    gana_choque: { gesto: 'salta', emote: 'GG' },
    pierde_choque: { gesto: 'tiembla', emote: 'Lag', ojos: 700, gota: true },
    empate_choque: { gesto: 'ladea', emote: 'Igual' },
    vida_baja: { gesto: 'tiembla', emote: '¡Poción!', ojos: 500, gota: true },
    gana: { gesto: 'salta', emote: 'GG' },
    pierde: { gesto: 'tiembla', emote: 'GG…', ojos: 1200, gota: true },
  },
};

const elegir = a => a[Math.floor(Math.random() * a.length)];

export function crearRival(quien, { capa, img, globo, emote, gota }) {
  const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const animada = calma ? quien.arte.quieta : quien.arte.animada;
  let tOjos = 0, tGlobo = 0, tEmote = 0, ultima = '';

  // Se cargan antes las tres imágenes para que el cambio de cara no parpadee.
  const listo = Promise.all([animada, quien.arte.ojosCerrados].map(src => new Promise(ok => {
    const i = new Image(); i.onload = i.onerror = ok; i.src = src;
  }))).then(() => { img.src = animada; });

  function gesto(nombre) {
    capa.classList.remove('saluda', 'asiente', 'ladea', 'empuja', 'salta', 'tiembla');
    if (!nombre || calma) return;
    void capa.offsetWidth;                     // reinicia la animación aunque sea el mismo gesto
    capa.classList.add(nombre);
  }
  function ojosCerrados(ms) {
    clearTimeout(tOjos);
    img.src = quien.arte.ojosCerrados;
    tOjos = setTimeout(() => { img.src = animada; }, ms);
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
    // Un momento del juego: cambia la cara, el gesto y la frase a la vez.
    reaccion(momento, ms, fraseFija) {
      const c = quien.caras[momento] || {};
      let frase = fraseFija || elegir(quien.frases[momento] || quien.frases.espera);
      if (!fraseFija && frase === ultima && (quien.frases[momento] || []).length > 1) frase = quien.frases[momento].find(f => f !== ultima);
      ultima = frase;
      gesto(c.gesto); etiqueta(c.emote); decir(frase, ms);
      if (c.ojos) ojosCerrados(c.ojos);
      gota.hidden = !c.gota;
      if (c.gota) { gota.classList.remove('cae'); void gota.offsetWidth; gota.classList.add('cae'); setTimeout(() => { gota.hidden = true; }, 1300); }
    },
    // Coloca a la rival: el borde lejano de la mesa la corta a la altura del pecho.
    colocar(yBorde, altoJuego) {
      const alto = altoJuego * 0.76;
      capa.style.height = alto + 'px';
      capa.style.top = (yBorde - alto * 0.62) + 'px';
    },
  };
}
