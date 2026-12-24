// El sonido del juego: la música de fondo y los efectos.
//  · La MÚSICA es un archivo (audio/musica.mp3) que se repite. Empieza con el primer toque (los teléfonos no dejan sonar
//    nada antes) y se calla sola cuando se sale de la página.
//  · Los EFECTOS se fabrican aquí mismo, con osciladores y ruido: no hay archivos de efectos. Pesan cero, son nuestros
//    y suenan a sala de juegos, que es la mesa de Imo. Cada cosa que pasa en el juego tiene el suyo (ver EFECTOS).
// Música y efectos se apagan por separado, y lo elegido se recuerda en el teléfono.

const SEMI = n => Math.pow(2, n / 12);
const DO5 = 523.25;
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];      // la escala con la que «cuenta» la suma: siempre suena bien

export function crearSonido({ musica = 'audio/musica.mp3', volumenMusica = 0.75 } = {}) {
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null, salida = null, ruido = null, pista = null, despierto = false, oculto = false;
  let conMusica = true, conEfectos = true;
  const ultimo = {};                           // cuándo sonó cada efecto por última vez (para no amontonar el mismo)
  const cuenta = {};                           // cuántas veces sonó cada uno (lo miran las pruebas automáticas)
  try { const g = JSON.parse(localStorage.getItem('dados-sonido') || 'null'); if (g) { conMusica = g.musica !== false; conEfectos = g.efectos !== false; } } catch (e) {}
  const recordar = () => { try { localStorage.setItem('dados-sonido', JSON.stringify({ musica: conMusica, efectos: conEfectos })); } catch (e) {} };

  // ---------------------------------------------------------------- la música
  function sonarMusica() {
    if (!conMusica || !despierto || oculto) return;
    if (!pista) { pista = new Audio(); pista.loop = true; pista.preload = 'auto'; pista.src = musica; pista.volume = volumenMusica; }
    const p = pista.play(); if (p && p.catch) p.catch(() => {});
  }
  const callarMusica = () => { if (pista) pista.pause(); };

  // ---------------------------------------------------------------- despertar el sonido (hace falta un toque)
  function despertar() {
    despierto = true;
    if (AC && !ctx) {
      try {
        ctx = new AC();
        salida = ctx.createGain(); salida.gain.value = 0.85;
        const tope = ctx.createDynamicsCompressor();          // si suenan muchos a la vez, no satura
        tope.threshold.value = -14; tope.knee.value = 10; tope.ratio.value = 8; tope.attack.value = 0.003; tope.release.value = 0.12;
        salida.connect(tope); tope.connect(ctx.destination);
        const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        ruido = b;
      } catch (e) { ctx = null; }
    }
    if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
    sonarMusica();
  }
  // Al salir de la página (otra pestaña, el teléfono bloqueado) se calla todo; al volver, sigue.
  document.addEventListener('visibilitychange', () => {
    oculto = document.hidden;
    if (oculto) { callarMusica(); if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); }
    else if (despierto) { if (ctx) ctx.resume().catch(() => {}); sonarMusica(); }
  });

  // ---------------------------------------------------------------- las piezas con las que se arma cada efecto
  // Una nota: un oscilador que sube de golpe y se apaga. «f2» la hace resbalar hasta otra altura.
  function nota(t, f, dur = 0.12, { tipo = 'triangle', vol = 0.2, f2 = 0, ataque = 0.004, desafina = 0 } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = tipo; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    if (desafina) o.detune.value = desafina;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + ataque); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(salida); o.start(t); o.stop(t + dur + 0.03);
  }
  // Un soplo: ruido pasado por un filtro. Sirve para golpes secos, roces y silbidos. «f2» mueve el filtro.
  function soplo(t, f, dur = 0.1, { vol = 0.2, f2 = 0, q = 1, tipo = 'bandpass', ataque = 0.002 } = {}) {
    const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = ruido;
    fl.type = tipo; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (f2) fl.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + ataque); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(salida); s.start(t, Math.random() * 1.2); s.stop(t + dur + 0.03);
  }
  const azar = (a, b) => a + Math.random() * (b - a);
  // Varias notas seguidas (en semitonos desde el do): una melodía corta.
  const melodia = (t, semis, paso, dur, o) => semis.forEach((s, i) => nota(t + i * paso, DO5 * SEMI(s), dur, o));

  // ---------------------------------------------------------------- los efectos: uno por cada cosa que pasa
  const EFECTOS = {
    // --- botones y pantallas ---
    toque(t) { nota(t, 880, 0.05, { tipo: 'sine', vol: 0.12, f2: 1320 }); soplo(t, 3200, 0.02, { vol: 0.05, tipo: 'highpass' }); },
    abrir(t) { soplo(t, 420, 0.18, { vol: 0.13, f2: 1700, q: 0.8 }); nota(t + 0.04, 660, 0.1, { tipo: 'sine', vol: 0.07, f2: 990 }); },
    cerrar(t) { soplo(t, 1700, 0.16, { vol: 0.11, f2: 420, q: 0.8 }); nota(t, 880, 0.09, { tipo: 'sine', vol: 0.06, f2: 590 }); },
    hoja(t) { soplo(t, 2600, 0.09, { vol: 0.1, f2: 1200, q: 1.4 }); },
    empezar(t) {                               // «Jugar»: la partida arranca
      soplo(t, 300, 0.4, { vol: 0.12, f2: 3000, q: 0.7 });
      melodia(t, [0, 4, 7, 12], 0.07, 0.16, { tipo: 'square', vol: 0.09 });
      melodia(t + 0.3, [12, 16, 19], 0, 0.5, { tipo: 'triangle', vol: 0.12 });
    },
    // --- mis dados, en la mano ---
    elegir(t) { nota(t, DO5, 0.09, { vol: 0.2, f2: DO5 * SEMI(7) }); soplo(t, 2400, 0.025, { vol: 0.08, q: 2 }); },
    soltar(t) { nota(t, DO5 * SEMI(7), 0.09, { vol: 0.15, f2: DO5 }); },
    llega(t) { soplo(t, azar(700, 1000), 0.05, { vol: 0.2, tipo: 'lowpass' }); nota(t, azar(200, 240), 0.06, { tipo: 'sine', vol: 0.16, f2: 150 }); },
    girar(t) { for (let i = 0; i < 6; i++) EFECTOS.dado(t + i * 0.055 + azar(0, 0.02), { fuerza: azar(0.35, 0.6) }); soplo(t, 600, 0.3, { vol: 0.06, f2: 1800, q: 0.7 }); },
    descartar(t) { soplo(t, 1900, 0.22, { vol: 0.17, f2: 480, q: 0.9 }); nota(t + 0.16, 300, 0.07, { tipo: 'sine', vol: 0.1, f2: 180 }); },
    // --- el tiro ---
    lanzar(t) { soplo(t, 500, 0.3, { vol: 0.2, f2: 2400, q: 0.8 }); },
    // un dado pega en la mesa (fuerza de 0 a 1): un chasquido seco con un poco de madera
    dado(t, { fuerza = 0.7 } = {}) {
      soplo(t, azar(2100, 3300), 0.035, { vol: 0.34 * fuerza, q: 3 });
      nota(t, azar(380, 460), 0.045, { vol: 0.13 * fuerza, f2: 280 });
    },
    empuja(t) { soplo(t, 900, 0.14, { vol: 0.13, f2: 500, q: 1.2 }); nota(t + 0.1, 190, 0.07, { tipo: 'sine', vol: 0.15, f2: 130 }); },      // la rival empuja sus dados tapados
    destapa(t) { soplo(t, 2800, 0.06, { vol: 0.1, q: 2 }); nota(t, 700, 0.07, { tipo: 'sine', vol: 0.08, f2: 1050 }); },
    // --- la suma ---
    // cada dado manda lo que vale al total: una nota que sube con cada uno (n = 0, 1, 2…)
    cuenta(t, { n = 0 } = {}) { nota(t, DO5 * SEMI(PENTA[Math.min(n, PENTA.length - 1)]), 0.1, { vol: 0.17 }); soplo(t, 3000, 0.02, { vol: 0.05, q: 2 }); },
    // una jugada (par, color, escalera, trío, escalera de color): un arpegio más largo cuanto más vale (nivel de 1 a 5)
    jugada(t, { nivel = 1 } = {}) {
      const s = [0, 4, 7, 12, 16, 19, 24].slice(0, 2 + nivel);
      melodia(t, s, 0.06, 0.16, { tipo: 'square', vol: 0.08 });
      melodia(t, s, 0.06, 0.2, { tipo: 'triangle', vol: 0.13 });
    },
    estrella(t) {                              // la suma vale el doble
      melodia(t, [19, 24, 28, 31, 36], 0.05, 0.22, { tipo: 'sine', vol: 0.1 });
      soplo(t, 6000, 0.35, { vol: 0.06, tipo: 'highpass' });
    },
    comodin(t) { nota(t, 400, 0.3, { tipo: 'sine', vol: 0.14, f2: 1600 }); nota(t + 0.22, 1600, 0.2, { vol: 0.1 }); nota(t + 0.26, 2400, 0.22, { tipo: 'sine', vol: 0.07 }); },
    calavera(t) { nota(t, 220, 0.45, { tipo: 'sawtooth', vol: 0.1, f2: 62 }); soplo(t, 300, 0.35, { vol: 0.12, tipo: 'lowpass' }); nota(t + 0.05, 233, 0.4, { tipo: 'square', vol: 0.04, f2: 66 }); },
    trebol(t) { melodia(t, [16, 20, 23], 0.07, 0.2, { vol: 0.13 }); soplo(t, 5000, 0.2, { vol: 0.04, tipo: 'highpass' }); },
    espejo(t) { nota(t, 1200, 0.16, { tipo: 'sine', vol: 0.1, f2: 600 }); nota(t + 0.12, 600, 0.18, { tipo: 'sine', vol: 0.1, f2: 1200 }); },
    rayo(t) { nota(t, 1900, 0.22, { tipo: 'sawtooth', vol: 0.13, f2: 110 }); soplo(t, 4500, 0.1, { vol: 0.16, tipo: 'highpass' }); soplo(t + 0.08, 200, 0.2, { vol: 0.14, tipo: 'lowpass' }); },
    fuego(t) { soplo(t, 300, 0.45, { vol: 0.2, f2: 3200, q: 0.5 }); for (let i = 0; i < 4; i++) soplo(t + 0.1 + i * 0.07, azar(3000, 5000), 0.02, { vol: 0.1, q: 4 }); },
    menos(t) { nota(t, 330, 0.12, { tipo: 'square', vol: 0.08, f2: 200 }); },                  // un dado vale 1 menos
    lag(t) { [300, 760, 190, 520, 140].forEach((f, i) => nota(t + i * 0.035, f, 0.03, { tipo: 'square', vol: 0.08 })); },      // la habilidad de Imo marca un dado
    // --- el choque ---
    gana(t) { melodia(t, [0, 4, 7, 12], 0.07, 0.18, { vol: 0.18 }); melodia(t, [12, 16, 19, 24], 0.07, 0.14, { tipo: 'square', vol: 0.05 }); },
    pierde(t) { melodia(t, [7, 3, 0], 0.11, 0.2, { tipo: 'square', vol: 0.08 }); nota(t + 0.33, DO5 * SEMI(-5), 0.3, { vol: 0.14, f2: DO5 * SEMI(-9) }); },
    empate(t) { nota(t, DO5 * SEMI(9), 0.1, { vol: 0.14 }); nota(t + 0.13, DO5 * SEMI(9), 0.14, { vol: 0.14 }); },
    // el golpe que quita vida (fuerza 1 o 2)
    golpe(t, { fuerza = 1 } = {}) {
      nota(t, 165, 0.3, { tipo: 'sine', vol: 0.5, f2: 44 }); soplo(t, 520, 0.13, { vol: 0.34, tipo: 'lowpass' });
      nota(t, 110, 0.12, { tipo: 'square', vol: 0.07, f2: 50 });
      if (fuerza >= 2) { nota(t + 0.1, 150, 0.34, { tipo: 'sine', vol: 0.5, f2: 38 }); soplo(t + 0.1, 800, 0.16, { vol: 0.3, tipo: 'lowpass' }); nota(t + 0.1, 90, 0.2, { tipo: 'sawtooth', vol: 0.07, f2: 40 }); }
    },
    corazon(t) { nota(t, 392, 0.2, { tipo: 'square', vol: 0.07, f2: 196 }); soplo(t, 1500, 0.08, { vol: 0.12, q: 2 }); },      // se rompe un corazón
    cura(t) { melodia(t, [12, 16, 19], 0.08, 0.22, { tipo: 'sine', vol: 0.14 }); },
    escudo(t) { nota(t, 1400, 0.18, { tipo: 'sine', vol: 0.12, f2: 1900 }); soplo(t, 5200, 0.14, { vol: 0.1, tipo: 'highpass' }); },                 // gano un escudo
    bloqueo(t) { nota(t, 320, 0.26, { tipo: 'square', vol: 0.09 }); nota(t, 485, 0.26, { tipo: 'square', vol: 0.08 }); nota(t, 1210, 0.3, { tipo: 'sine', vol: 0.08 }); soplo(t, 3800, 0.05, { vol: 0.2, q: 2 }); },   // el escudo para el golpe
    robar(t) { nota(t, 300, 0.18, { tipo: 'sine', vol: 0.15, f2: 1000 }); nota(t + 0.18, 1250, 0.05, { vol: 0.14 }); soplo(t, 1400, 0.16, { vol: 0.07, f2: 3000, q: 1 }); },
    // --- la cinta de premios ---
    premio(t) { nota(t, 1320, 0.24, { tipo: 'sine', vol: 0.12 }); nota(t, 1980, 0.2, { tipo: 'sine', vol: 0.05 }); },
    premioGrande(t) { nota(t, 1320, 0.1, { tipo: 'sine', vol: 0.12 }); nota(t + 0.1, 1760, 0.28, { tipo: 'sine', vol: 0.13 }); nota(t + 0.1, 880, 0.28, { tipo: 'square', vol: 0.04 }); },
    vuela(t) { soplo(t, 800, 0.2, { vol: 0.1, f2: 3000, q: 1.2 }); },
    cinta(t) { soplo(t, 1500, 0.06, { vol: 0.07, q: 2 }); nota(t, 520, 0.05, { tipo: 'sine', vol: 0.06 }); },
    // --- la rival ---
    // su «voz»: unos pitidos cortos, tantos como palabras dice (n)
    habla(t, { n = 4, tono = 1 } = {}) { for (let i = 0; i < Math.min(n, 9); i++) nota(t + i * 0.062, azar(560, 800) * tono, 0.045, { tipo: i % 2 ? 'square' : 'triangle', vol: i % 2 ? 0.045 : 0.085 }); },
    // --- monedas y tienda ---
    moneda(t) { nota(t, 988, 0.07, { tipo: 'square', vol: 0.09 }); nota(t + 0.07, 1319, 0.32, { tipo: 'square', vol: 0.09 }); nota(t + 0.07, 1319, 0.32, { tipo: 'sine', vol: 0.08 }); },
    comprar(t) { soplo(t, 3000, 0.03, { vol: 0.14, q: 3 }); nota(t + 0.03, 1568, 0.09, { tipo: 'sine', vol: 0.13 }); nota(t + 0.11, 2093, 0.3, { tipo: 'sine', vol: 0.13 }); nota(t + 0.11, 1047, 0.2, { tipo: 'square', vol: 0.04 }); },
    encaja(t) { nota(t, 520, 0.06, { vol: 0.14, f2: 780 }); soplo(t + 0.04, 2500, 0.03, { vol: 0.16, q: 3 }); nota(t + 0.05, 1040, 0.16, { tipo: 'sine', vol: 0.1 }); },      // una cara entra en su hueco
    tijera(t) { soplo(t, 4200, 0.04, { vol: 0.16, q: 4 }); soplo(t + 0.09, 4600, 0.05, { vol: 0.18, q: 4 }); },
    barajar(t) { for (let i = 0; i < 7; i++) soplo(t + i * 0.04, azar(1800, 2800), 0.025, { vol: 0.1, q: 3 }); },
    // --- rondas y finales ---
    ronda(t) { nota(t, DO5 * SEMI(-5), 0.12, { tipo: 'square', vol: 0.08 }); nota(t + 0.13, DO5, 0.12, { tipo: 'square', vol: 0.08 }); nota(t + 0.26, DO5 * SEMI(7), 0.3, { vol: 0.16 }); soplo(t + 0.26, 4000, 0.06, { vol: 0.08, tipo: 'highpass' }); },
    rondaGanada(t) {
      melodia(t, [0, 4, 7, 12, 16], 0.09, 0.2, { vol: 0.16 });
      melodia(t, [0, 4, 7, 12, 16], 0.09, 0.14, { tipo: 'square', vol: 0.05 });
      melodia(t + 0.5, [0, 7, 12, 16], 0, 0.6, { vol: 0.11 });
    },
    perder(t) {
      melodia(t, [4, 2, 0, -1, -3], 0.17, 0.3, { tipo: 'square', vol: 0.07 });
      melodia(t, [4, 2, 0, -1, -3], 0.17, 0.3, { vol: 0.13 });
      nota(t + 0.85, DO5 * SEMI(-15), 0.9, { tipo: 'sine', vol: 0.2, f2: DO5 * SEMI(-20) });
    },
    victoria(t) {
      melodia(t, [0, 0, 0, 4, 7, 4, 7, 12], 0.1, 0.18, { vol: 0.16 });
      melodia(t, [0, 0, 0, 4, 7, 4, 7, 12], 0.1, 0.12, { tipo: 'square', vol: 0.05 });
      melodia(t + 0.85, [0, 4, 7, 12, 16, 19], 0, 0.9, { vol: 0.09 });
      melodia(t + 0.9, [24, 28, 31, 36, 31, 36], 0.07, 0.22, { tipo: 'sine', vol: 0.08 });
      soplo(t + 0.85, 6000, 0.6, { vol: 0.06, tipo: 'highpass' });
    },
  };

  // Hace sonar un efecto. «en» lo retrasa (segundos). Si el mismo acaba de sonar hace nada, no se repite.
  function tocar(nombre, o = {}) {
    const f = EFECTOS[nombre];
    if (!f) return false;
    cuenta[nombre] = (cuenta[nombre] || 0) + 1;                 // se apunta aunque esté en silencio: así las pruebas saben que se pidió
    if (!ctx || !conEfectos || oculto || ctx.state !== 'running') return false;
    const t = ctx.currentTime + (o.en || 0), minimo = o.junto ? 0 : 0.03;
    if (minimo && ultimo[nombre] !== undefined && Math.abs(t - ultimo[nombre]) < minimo) return false;
    ultimo[nombre] = t;
    try { f(t, o); } catch (e) { return false; }
    return true;
  }

  return {
    despertar, tocar,
    efectos: () => Object.keys(EFECTOS),
    cuenta: () => ({ ...cuenta }),
    estado: () => ({ musica: conMusica, efectos: conEfectos, despierto, contexto: ctx ? ctx.state : 'sin audio', sonando: !!(pista && !pista.paused) }),
    conMusica: () => conMusica, conEfectos: () => conEfectos,
    ponerMusica(si) { conMusica = !!si; recordar(); if (conMusica) sonarMusica(); else callarMusica(); },
    ponerEfectos(si) { conEfectos = !!si; recordar(); },
  };
}
