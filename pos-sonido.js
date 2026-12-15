// ---------------------------------------------------------------- Sonido de la casa (auditoría de diseño; Edgar lo aprobó el 5/12)
// Un solo motor para todas las pantallas: todo se genera con Web Audio (ningún archivo, nada con licencia), pasa por un
// mismo volumen (Alto · Bajo · Silencio, guardado en cada equipo) y por un limitador para que nada salga de golpe.
// El navegador solo deja sonar después de un toque: el primer toque (el PIN) abre el audio. En silencio la tablet sigue
// vibrando. Cada sonido vive en su propio registro para reconocerlo sin mirar:
//   listo     (sala)  dos campanadas que suben: «tu plato está listo»            · agudo, brillante
//   enviado   (sala)  una campanita: «salió a cocina»                             · un solo golpe
//   whatsapp  (caja)  dos burbujas dobles: «llegó un pedido por WhatsApp»        · medio, redondo
//   cobro     (caja)  dos monedas: «cobrado»                                      · corto y seco
//   ventaza   (caja)  las monedas y un arpegio: una venta grande
//   mision    (perfil) tres notas que suben y el golpe del sello
//   logro     (perfil) arpegio con brillo; más largo cuanto más raro el logro
//   drop      (sala)  campanita corta al cobrar: lo que soltó la mesa; lo raro y lo legendario, más largo
//   botín     (sala)  al enviar a cocina: un «tic» por plato que sube de tono y un «pop» por potenciador; después, «enviado»
//   ruleta    (perfil) tics de la ruleta de cocinar, que frenan con la aguja
//   horno     (perfil) el «¡ding!» del horno: el plato salió
//   quemado   (perfil) un chisporroteo y tres notas que caen: el plato se quemó
//   error            dos notas que bajan, suaves: «eso no se pudo»
//   comanda   (cocina) dos golpes de madera y una campana: «llegó comanda»      · fuerte, corta el ruido de la cocina
//   demora    (cocina) un golpe grave: «esa comanda lleva rato»
var SON = (function () {
  var ctx = null, salida = null, CLAVE = "ichiraku-sonido", NIVELES = { alto: 1, bajo: 0.3, silencio: 0 }, ORDEN = ["alto", "bajo", "silencio"];
  // Por defecto (Edgar, 5/12): la caja y la cocina en Alto; las tablets de sala en Bajo. Después vale lo que se elija en cada equipo.
  var equipo = ""; try { equipo = localStorage.getItem("pos-equipo") || ""; } catch (e) { /* sin almacenamiento */ }
  var nivel = /comandas/.test(location.pathname) || /caja/i.test(equipo) ? "alto" : "bajo", ultimo = {}, oyentes = [];
  try { var g = localStorage.getItem(CLAVE); if (NIVELES[g] != null) nivel = g; } catch (e) { /* sin almacenamiento: el de por defecto */ }
  function abrir() {
    try {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        var lim = ctx.createDynamicsCompressor(); lim.threshold.value = -14; lim.knee.value = 10; lim.ratio.value = 8; lim.attack.value = 0.003; lim.release.value = 0.2;
        salida = ctx.createGain(); salida.gain.value = NIVELES[nivel]; salida.connect(lim); lim.connect(ctx.destination);
      }
      if (ctx.state === "suspended") ctx.resume();
    } catch (e) { ctx = null; }
    return ctx;
  }
  // El primer toque en cualquier parte abre el audio (política de autoplay)
  // (en pantallas táctiles el navegador da el permiso al levantar el dedo: por eso también pointerup, touchend y click;
  // abrir() no hace nada si el audio ya está abierto)
  ["pointerdown", "pointerup", "touchend", "click", "keydown"].forEach(function (t) { document.addEventListener(t, abrir, true); });
  // Una nota: frecuencia, cuándo empieza, cuánto dura, volumen, forma de onda y (opcional) a qué frecuencia se desliza
  function nota(f, t, dur, vol, forma, hasta) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = forma || "sine"; o.frequency.setValueAtTime(f, t); if (hasta) o.frequency.exponentialRampToValueAtTime(hasta, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(salida); o.start(t); o.stop(t + dur + 0.03);
  }
  // Un golpe seco (madera, sello): ruido corto por un filtro
  function golpe(f, t, dur, vol) {
    var n = Math.max(1, Math.floor(ctx.sampleRate * dur)), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    var s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = buf; fl.type = "bandpass"; fl.frequency.value = f; fl.Q.value = 6; g.gain.value = vol;
    s.connect(fl); fl.connect(g); g.connect(salida); s.start(t);
  }
  // Un chisporroteo (aceite, algo que se quema): ruido agudo con chasquidos sueltos que se apaga
  function chisporroteo(t, dur, vol) {
    var n = Math.max(1, Math.floor(ctx.sampleRate * dur)), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.006 ? 1 : 0.22) * Math.pow(1 - i / n, 1.4);
    var s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = buf; fl.type = "highpass"; fl.frequency.value = 2600; g.gain.value = vol;
    s.connect(fl); fl.connect(g); g.connect(salida); s.start(t);
  }
  var PALETA = {
    listo: function (t) { nota(880, t, 0.4, 0.4); nota(1318.5, t + 0.18, 0.42, 0.4); },
    enviado: function (t) { nota(880, t, 1.3, 0.36); nota(2429, t, 0.7, 0.14); nota(4752, t, 0.35, 0.07); },
    whatsapp: function (t) { [0, 0.42].forEach(function (d) { nota(520, t + d, 0.11, 0.34, "triangle", 700); nota(660, t + d + 0.12, 0.13, 0.34, "triangle", 880); }); },
    cobro: function (t) { nota(1568, t, 0.07, 0.2, "triangle"); nota(2093, t + 0.075, 0.28, 0.22, "triangle"); },
    ventaza: function (t) { PALETA.cobro(t); [784, 988, 1175, 1568].forEach(function (f, i) { nota(f, t + 0.3 + i * 0.075, 0.3, 0.2); }); nota(3136, t + 0.62, 0.5, 0.06); },
    mision: function (t) { [659, 784, 1047].forEach(function (f, i) { nota(f, t + i * 0.1, 0.24, 0.26, "triangle"); }); golpe(180, t + 0.36, 0.09, 0.9); nota(98, t + 0.36, 0.14, 0.3); },
    // Un drop de la mesa: una campanita corta; lo raro suena más largo y lo legendario con un brillo propio
    drop: function (t, o) {
      var r = (o && o.rareza) || "comun";
      if (r === "leg") { [523, 784, 1047, 1568, 2093].forEach(function (f, i) { nota(f, t + i * 0.09, 0.5, 0.22, "triangle"); }); nota(3136, t + 0.5, 0.9, 0.08); return; }
      if (r === "raro") { [659, 988, 1319].forEach(function (f, i) { nota(f, t + i * 0.08, 0.36, 0.24, "triangle"); }); return; }
      nota(r === "poco" ? 1175 : 988, t, 0.16, 0.22, "triangle"); nota(r === "poco" ? 1568 : 1319, t + 0.09, 0.26, 0.2, "triangle");
    },
    logro: function (t, o) {
      var r = (o && o.rareza) || "comun", N = r === "legendario" ? [523, 659, 784, 1047, 1319, 1568] : r === "raro" ? [523, 659, 784, 1047, 1319] : r === "poco" ? [523, 659, 784, 1047] : [523, 659, 784];
      N.forEach(function (f, i) { nota(f, t + i * 0.085, 0.34, 0.24); nota(f * 2, t + i * 0.085, 0.16, 0.05); });
      var fin = t + N.length * 0.085; nota(N[N.length - 1], fin, 0.7, 0.2); nota(N[N.length - 1] * 1.5, fin, 0.6, 0.07);
      if (r === "legendario") [2637, 3136, 3951].forEach(function (f, i) { nota(f, fin + 0.12 + i * 0.09, 0.3, 0.05); });
    },
    // La barra de botín al enviar (15/12): un «tic» por plato que sube de tono, y un «pop» por potenciador (más brillante el que multiplica)
    botin_tic: function (t, o) {
      var f = 784 * Math.pow(2, Math.min(Number(o.paso) || 0, 14) / 12);
      golpe(2800, t, 0.012, 0.2); nota(f, t, 0.09, 0.15, "triangle"); nota(f * 2, t, 0.05, 0.04);
    },
    botin_pop: function (t, o) {
      if (o.fuerte) { nota(523, t, 0.1, 0.22, "sine", 1046); nota(1568, t + 0.06, 0.36, 0.16); nota(2093, t + 0.12, 0.42, 0.1); return; }
      nota(440, t, 0.08, 0.22, "sine", 880); nota(1319, t + 0.035, 0.14, 0.08, "triangle");
    },
    sinbotin: function (t) { nota(659, t, 0.16, 0.16, "triangle"); nota(523, t + 0.17, 0.18, 0.14, "triangle"); nota(440, t + 0.36, 0.34, 0.12, "triangle"); },
    error: function (t) { nota(330, t, 0.13, 0.22, "triangle"); nota(247, t + 0.14, 0.2, 0.22, "triangle"); },
    // La ruleta de cocinar (Edgar, 9/12): un tic de madera en cada clavija que pasa la aguja (los tiempos los da la ruleta)
    ruleta: function (t, o) { (o.tics || []).forEach(function (s) { golpe(2300, t + s, 0.025, 0.6); nota(760, t + s, 0.035, 0.05, "triangle"); }); },
    // Salió el plato: el «¡ding!» del horno (el clic del reloj y una campana con su brillo, que suena largo)
    horno: function (t) {
      golpe(3200, t, 0.02, 0.7);
      nota(1760, t + 0.03, 1.5, 0.3); nota(3520, t + 0.03, 0.8, 0.08); nota(4858, t + 0.03, 0.45, 0.05); nota(9504, t + 0.03, 0.2, 0.02);
    },
    // Se quemó el plato: el chisporroteo y tres notas que caen
    quemado: function (t) {
      chisporroteo(t, 0.8, 0.5);
      nota(392, t + 0.02, 0.2, 0.22, "triangle", 370); nota(349, t + 0.23, 0.2, 0.22, "triangle", 330); nota(311, t + 0.45, 0.6, 0.24, "triangle", 247);
    },
    comanda: function (t) { [0, 0.16].forEach(function (d) { golpe(1100, t + d, 0.06, 1.6); nota(1100, t + d, 0.06, 0.25, "square"); }); nota(1175, t + 0.34, 0.7, 0.45); nota(2350, t + 0.34, 0.4, 0.12); },
    demora: function (t) { nota(196, t, 0.3, 0.4, "triangle"); nota(196, t + 0.36, 0.3, 0.4, "triangle"); }
  };
  // Toca un sonido de la paleta. El mismo sonido no se repite en menos de 0,6 s (varios avisos juntos suenan una vez), salvo
  // los que van seguidos a propósito (opc.repetir: los «tic» de la barra de botín)
  function tocar(nombre, opc) {
    var fn = PALETA[nombre]; if (!fn || nivel === "silencio" || !ctx || ctx.state !== "running") return false;
    var ahora = Date.now(); if (!(opc && opc.repetir) && ultimo[nombre] && ahora - ultimo[nombre] < 600) return false; ultimo[nombre] = ahora;
    try { fn(ctx.currentTime + 0.02, opc || {}); return true; } catch (e) { return false; }
  }
  function poner(n) {
    if (NIVELES[n] == null) return; nivel = n;
    try { localStorage.setItem(CLAVE, n); } catch (e) { /* sigue igual */ }
    if (salida) salida.gain.value = NIVELES[n];
    oyentes.forEach(function (f) { f(n); });
  }
  return { tocar: tocar, abrir: abrir, nivel: function () { return nivel; }, poner: poner, siguiente: function () { poner(ORDEN[(ORDEN.indexOf(nivel) + 1) % ORDEN.length]); return nivel; },
    alCambiar: function (f) { oyentes.push(f); }, listo: function () { return !!ctx && ctx.state === "running"; }, nombres: Object.keys(PALETA), ctx: function () { return ctx; } };
})();
// ---- El botón de volumen de la barra (tablets de sala y caja): un toque pasa de Alto a Bajo a Silencio, y suena la muestra
(function () {
  function pinta() {
    var b = document.getElementById("btnSon"); if (!b) return;
    var n = SON.nivel(), T = { alto: "Sonido: alto", bajo: "Sonido: bajo", silencio: "Sonido: en silencio (la tablet sigue vibrando)" };
    b.dataset.nivel = n; b.title = T[n]; b.setAttribute("aria-label", T[n] + ". Toca para cambiar.");
    b.innerHTML = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z"/>' +
      (n === "silencio" ? '<path d="M16 9.5l5 5M21 9.5l-5 5"/>' : '<path d="M15.5 9.5a3.5 3.5 0 0 1 0 5"/><path class="onda2" d="M18 7a7 7 0 0 1 0 10"/>') + "</svg>";
  }
  document.addEventListener("DOMContentLoaded", function () {
    var b = document.getElementById("btnSon"); if (!b) return;
    pinta(); SON.alCambiar(pinta);
    b.addEventListener("click", function () {
      var n = SON.siguiente(); SON.abrir(); SON.tocar("listo");
      if (typeof toast === "function") toast(n === "alto" ? "Sonido alto 🔔" : n === "bajo" ? "Sonido bajito 🔉" : "En silencio: solo vibra 🤫");
    });
  });
})();
