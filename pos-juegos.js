// Juegos del personal: tragamonedas, ruleta y blackjack (ventana #jgoDlg de pos.html; estilos en juegos.css).
// Una sola moneda (Edgar, 3/12 y 6/12): cada jugada cuesta 1 punto del saldo de la máquina y lo que se gana vuelve ahí,
// sin tope por día. Lo que sale lo decide SIEMPRE el servidor (jgo_tragamonedas, jgo_ruleta, jgo_bj_empezar y
// jgo_bj_accion): aquí solo se anima lo que devolvió y se muestra el premio. Cada respuesta trae los contadores al día
// (puntos y jugadas), lo que le quedó al pagar la jugada (puntos_jugando: es lo que se ve mientras gira) y el resultado
// en palabras (mensaje), que va debajo del juego. Lo que dice Shibu en su globito sale de data/shibu.json (shibuFrase, pos-shibu.js).
// Se abre con abrirJuegos(). Con «reducir movimiento» en el equipo no hay giros ni confeti: el resultado sale de una vez.
// Parte 4 (Edgar, 12–13/12): la sección «Jugar» salió de Mi perfil. Ahora los juegos se abren desde la mochila con una
// ficha de póker (abrirJuegos({carta, item, juego, nombre})): la roja da una tirada de ruleta, la negra 3 manos de blackjack
// y la amarilla una tirada de tragamonedas, sin cobrar tokens (jgo_ficha_* en drops.sql). Al terminar se vuelve a la mochila.
"use strict";
var JGO = {
  emp: null,          // de quién es lo que está en pantalla (si entra otra persona, todo vuelve a empezar)
  vista: "menu",      // menu · slot · rul · bj
  ocupado: false,     // hay una jugada en curso (esperando al servidor o animando): no se puede empezar otra
  st: { puntos: null, jugadas: null, activo: true },
  bjMostrado: null,   // blackjack: la última respuesta que ya terminó de verse en la mesa (los botones y el id van según esta)
  bjPend: null,       // blackjack: la jugada que espera a la base ({soltada: true} si se soltó al cerrar la ventana)
  ficha: null         // con ficha de póker: {carta, item, juego, nombre, usada, manos} (sin ficha, null)
};
var JGO_VISTAS = { menu: "jgoMenu", slot: "jgoSlot", rul: "jgoRul", bj: "jgoBj" };
// Cada símbolo es un sticker dibujado (Edgar, 6/12: «que no sean emojis»): el sprite #jgoIconos de pos.html (#js-ramen…)
var JGO_NOM = { shibu: "Shibu", ramen: "Ramen", sushi: "Sushi", taiyaki: "Taiyaki", dango: "Dango", estrella: "Estrella", moneda: "Moneda" };
function jgoIco(id, cls) { return '<svg class="' + (cls || "jgo-ico") + '" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><use href="#js-' + id + '"/></svg>'; }
// Orden de los símbolos en cada carrete (distinto en cada uno para que no giren parejos)
var JGO_ORDEN = [
  ["ramen", "shibu", "sushi", "estrella", "taiyaki", "dango"],
  ["sushi", "dango", "ramen", "taiyaki", "shibu", "estrella"],
  ["taiyaki", "estrella", "dango", "shibu", "ramen", "sushi"]];
// Con la ficha amarilla cada carrete lleva 2 caras de Shibu y la moneda de los tokens (Edgar, 12/12: «mete al menos unas
// 4 caras de Shibu que no dan nada»): son de adorno, nunca el premio (jgo_ficha_carretes decide dónde para cada carrete)
var JGO_ORDEN_FICHA = [
  ["ramen", "shibu", "moneda", "estrella", "shibu", "dango", "sushi", "taiyaki"],
  ["moneda", "dango", "shibu", "ramen", "taiyaki", "shibu", "estrella", "sushi"],
  ["taiyaki", "shibu", "moneda", "ramen", "shibu", "estrella", "dango", "sushi"]];
var JGO_QUIETO = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

function jgoPts(n) { return tokTxt(n); }
// ¿Girar ya, mientras responde el servidor? Solo si según los últimos contadores la jugada va a pasar; si no (sin
// puntos) se espera su respuesta para no girar en vano. Igual decide el servidor.
function jgoGiraYa() { var s = JGO.st; return s.puntos == null || s.puntos >= 1; }
// Una frase de Shibu (data/shibu.json); si el archivo no cargó, el texto de respaldo. Nunca decide un resultado.
// Una frase de Shibu (data/shibu.json) con la pose que Edgar eligió para ella: la imagen cambia cuando el globito la dice
var JGO_POSE = null;
function jgoFrase(tipo, resp) {
  var fp = typeof shibuFraseConPose === "function" ? shibuFraseConPose(tipo) : { t: "" };
  if (!fp.t) return resp || "";
  JGO_POSE = fp.pose || "cara";
  return fp.t;
}
function jgoAhora() { return performance.now() / 1000; }
function jgoMod(a) { return ((a % 360) + 360) % 360; }
// ¿Se anima? No con «reducir movimiento», ni con la ventana cerrada, ni si ese juego no está a la vista, ni mientras
// jgoAcabarYa() termina todo de golpe (así no queda un efecto a medias que se repita al volver a ese juego)
var jgoCortando = false;
function jgoAnima(vista) { return !jgoCortando && !(JGO_QUIETO && JGO_QUIETO.matches) && $("jgoDlg").open && !document.hidden && (!vista || JGO.vista === vista); }
// Arranca desde quieto hasta la velocidad v en A segundos y sigue a v
function jgoArranque(p0, v, A, t) { return t <= 0 ? p0 : t < A ? p0 + v * t * t / (2 * A) : p0 + v * (t - A / 2); }
// Curva de Hermite: sale de p0 con velocidad v0 y llega a p1 con velocidad v1 en T segundos (frenadas sin saltos)
function jgoHermite(p0, v0, p1, v1, T, t) {
  var s = Math.max(0, Math.min(1, t / T)), s2 = s * s, s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * p0 + (s3 - 2 * s2 + s) * T * v0 + (3 * s2 - 2 * s3) * p1 + (s3 - s2) * T * v1;
}

// ---------------------------------------------------------------- Animación: un solo bucle para lo que se mueve
// Cada animación tiene paso(t) (devuelve true al terminar) y fin() (salta al final). jgoAcabarYa() termina todo de una
// vez: al cambiar de juego o cerrar la ventana, lo que estaba girando queda en su resultado.
var JGO_ANIM = [], jgoRaf = 0;
function jgoAnimar(paso, fin) {
  var a = { paso: paso, fin: fin, hecho: false };
  JGO_ANIM.push(a); if (!jgoRaf) jgoRaf = requestAnimationFrame(jgoCuadro);
  return a;
}
function jgoCuadro() {
  jgoRaf = 0; var t = jgoAhora(), l = JGO_ANIM; JGO_ANIM = [];
  l.forEach(function (a) { if (a.hecho) return; if (a.paso(t)) a.hecho = true; else JGO_ANIM.push(a); });
  if (JGO_ANIM.length && !jgoRaf) jgoRaf = requestAnimationFrame(jgoCuadro);
}
function jgoAcabarYa() {
  var l = JGO_ANIM; JGO_ANIM = []; if (jgoRaf) cancelAnimationFrame(jgoRaf); jgoRaf = 0;
  jgoCortando = true;
  try { l.forEach(function (a) { if (!a.hecho) { a.hecho = true; a.fin(); } }); jgoColaYa(); } finally { jgoCortando = false; }
}
// Pasos con pausas (el reparto del blackjack); jgoColaYa() hace los que faltan sin esperar
var JGO_COLA = [], jgoColaT = 0;
function jgoCola(fn, espera) { JGO_COLA.push([fn, espera]); if (!jgoColaT) jgoColaSigue(); }
function jgoColaSigue() {
  jgoColaT = 0; var p = JGO_COLA.shift(); if (!p) return;
  try { p[0](); } catch (e) { console.error(e); }   // un paso que falla no deja la mesa trabada
  var ms = jgoAnima("bj") ? p[1] : 0;
  if (ms) jgoColaT = setTimeout(jgoColaSigue, ms); else jgoColaSigue();
}
function jgoColaYa() { clearTimeout(jgoColaT); jgoColaT = 0; while (JGO_COLA.length) try { JGO_COLA.shift()[0](); } catch (e) { console.error(e); } }

// ---------------------------------------------------------------- Ventana, contadores y Shibu
function abrirJuegos(ficha) {
  if (!U) return;
  // Solo sin mesas propias abiertas (drops, Edgar 9/12; la base también lo frena en jgo_cobrar)
  if (typeof drpJuegosBloqueados === "function" && drpJuegosBloqueados()) return;
  var f = ficha && ficha.carta && /^ficha-(roja|negra|amarilla)$/.test(ficha.item || "") && JGO_VISTAS[ficha.juego] ? ficha : null;
  if (JGO.emp !== U.id || f || JGO.ficha) jgoReiniciar();   // (cada ficha empieza con la mesa limpia)
  JGO.emp = U.id;
  // (la negra puede venir empezada: se queda en la mochila hasta su 3.ª mano y sigue donde iba)
  JGO.ficha = f ? { carta: Number(f.carta), item: f.item, juego: f.juego, nombre: f.nombre || "Ficha", usada: false,
                    manos: f.juego === "bj" ? Math.max(0, Math.min(3, Number(f.manos) || 0)) : 0 } : null;
  jgoFichaTextos();
  var d = $("jgoDlg");
  if (!d.open) d.showModal();
  jgoVista(f ? f.juego : "menu", true); jgoAjusta();
  JGO.pose = "cara"; JGO_POSE = null;
  jgoDice("Un momento…");
  // Las frases y la cara de Shibu (data/shibu.json) ya suelen estar cargadas desde que entró; si no, se esperan aquí
  var frases = typeof shibuFrases === "function" ? shibuFrases() : Promise.resolve();
  jgoShibuImg();
  rpc("jgo_estado").then(function (r) { return frases.then(function () { return r; }); }).then(function (r) {
    jgoTomar(r, true); jgoShibuImg(); jgoRulCasillas(r && r.casillas);
    if (JGO.vista === "menu" || JGO.ficha) jgoSaludo(r && r.mensaje);
  }).catch(function (e) { jgoError(e, true); });
}
// Toma los contadores de una respuesta. Con todo=false, los puntos que le quedaron al pagar la jugada (puntos_jugando):
// el punto se cobra al jugar, pero el premio se ve cuando termina la animación (si no, se sabría el resultado antes de que
// paren los carretes).
function jgoTomar(r, todo) {
  if (!r || !U || JGO.emp !== U.id) return;   // lo que conteste tarde de otra maid no se pinta
  var s = JGO.st;
  if (r.jugadas != null) s.jugadas = num(r.jugadas);
  if (todo) {
    if (r.puntos != null) s.puntos = num(r.puntos);
    if (r.activo != null) s.activo = r.activo !== false;
    if (r.casillas) jgoRulCasillas(r.casillas);
  } else if (r.puntos_jugando != null) s.puntos = num(r.puntos_jugando);
  jgoPintaCont(); jgoBotones();
}
function jgoPintaCont() {
  var s = JGO.st, f = JGO.ficha, box = $("jgoPuntosBox");
  // con ficha, la píldora muestra la ficha (y en el blackjack, qué mano es) en lugar del saldo
  // (la mano que está en la mesa o, si no hay ninguna, la que sigue)
  $("jgoPuntos").textContent = f ? f.nombre + (f.juego === "bj" ? " · mano " + Math.max(1, Math.min(3, JGO.bjMostrado ? f.manos : f.manos + 1)) + " de 3" : "")
                                 : "Tokens: " + (s.puntos == null ? "–" : s.puntos);
  box.classList.toggle("ficha", !!f);
  box.style.setProperty("--ficha", f ? 'url("assets/drops/' + f.item + '.png")' : "none");
  box.classList.toggle("cero", !f && s.puntos === 0);
  show("jgoApagado", !s.activo);
  $("jgoDlg").classList.toggle("apagado", !s.activo);
}
function jgoBotones() {
  var act = JGO.st.activo, oc = JGO.ocupado, bj = JGO.bjMostrado, jugando = !!bj && bj.estado === "jugando", f = JGO.ficha;
  // con ficha: la tirada se usa una vez y el blackjack da 3 manos; después, «Volver a la mochila»
  var usada = !!f && f.usada && f.juego !== "bj", acabo = !!f && f.juego === "bj" && f.manos >= 3 && !!bj && !jugando;
  document.querySelectorAll("#jgoMenu [data-jgo]").forEach(function (b) { b.disabled = !act; });
  show("jgoGirar", !usada); show("jgoRulGirar", !usada);
  $("jgoGirar").disabled = !act || oc;
  $("jgoRulGirar").disabled = !act || oc;
  show("jgoRepartir", !bj); show("jgoOtra", !!bj && !jugando && !acabo); show("jgoPedir", jugando); show("jgoPlantarse", jugando);
  $("jgoRepartir").disabled = $("jgoOtra").disabled = !act || oc;
  $("jgoPedir").disabled = $("jgoPlantarse").disabled = oc;
  if (f && f.juego === "bj" && bj && !jugando && !acabo) $("jgoOtra").textContent = "Siguiente mano (" + Math.min(3, f.manos + 1) + " de 3)";
  document.querySelectorAll("#jgoDlg .jgo-fvolver").forEach(function (b) { b.classList.toggle("hidden", !((usada || acabo) && !oc)); });
}
function jgoOcupado(juego) {
  JGO.ocupado = !!juego;
  ["slot", "rul", "bj"].forEach(function (k) { $(JGO_VISTAS[k]).classList.toggle("girando", juego === k); });
  jgoBotones();
}
function jgoVista(v, abriendo) {
  var antes = JGO.vista;
  if (antes !== v) { jgoAcabarYa(); jgoSinEfectos(); }   // lo que se estaba animando queda en su resultado
  JGO.vista = v;
  Object.keys(JGO_VISTAS).forEach(function (k) { show(JGO_VISTAS[k], k === v); });
  jgoBotones(); if (!abriendo) jgoSaludo();
  $("jgoDlg").scrollTop = 0; jgoAjusta();
  if (abriendo) return;
  // El foco no se queda en un botón escondido: al juego, en «Volver»; al menú, en la tarjeta del juego de antes
  var f = v === "menu" ? document.querySelector('#jgoMenu [data-jgo="' + antes + '"]') : document.querySelector("#" + JGO_VISTAS[v] + " [data-volver]");
  if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* sin foco */ }
}
// Al entrar a cada parte. En el menú habla Shibu (sus frases); dentro de cada juego, el globito da la instrucción.
function jgoSaludo(msg) {
  var s = JGO.st, f = JGO.ficha;
  if (!s.activo) return jgoDice("Los juegos están apagados por hoy", "info");
  if (f) {
    if (f.juego === "bj" && f.manos >= 3 && JGO.bjMostrado && JGO.bjMostrado.estado !== "jugando") return jgoDice(jgoFrase("ficha_ultima", "Esa fue tu última mano: vuelve con otra ficha."));
    if (f.juego === "bj" && JGO.bjMostrado && JGO.bjMostrado.estado === "jugando") return jgoDice("Tienes una mano en juego: ¿pides otra carta o te plantas?");
    if (f.usada && f.juego !== "bj") return jgoDice("Ya usaste esta ficha: vuelve a la mochila.");
    if (f.juego === "bj" && f.manos > 0 && !JGO.bjMostrado) return jgoDice("Sigues con tu ficha: te " + (f.manos === 2 ? "queda 1 mano." : "quedan " + (3 - f.manos) + " manos."));
    return jgoDice(jgoFrase("ficha_hola", f.juego === "bj" ? "3 manos gratis: acércate a 21 sin pasarte." : "Una tirada gratis: toca «Girar con la ficha»."));
  }
  if (JGO.vista === "slot") return jgoDice("Toca «Girar»: tres iguales pagan 3 tokens.");
  if (JGO.vista === "rul") return jgoDice("Toca «Girar»: si sale x1, x2 o x3, ganas esos tokens.");
  if (JGO.vista === "bj") return jgoDice(JGO.bjMostrado && JGO.bjMostrado.estado === "jugando" ? "Tienes una mano en juego: ¿pides otra carta o te plantas?" : "Pide cartas hasta acercarte a 21, sin pasarte.");
  if (msg) return jgoDice(msg);
  if (s.puntos === 0) return jgoDice(jgoFrase("sin_puntos", "Sin tokens por ahora: cada jugada cuesta 1 y las misiones del día te dan más."));
  jgoDice(jgoFrase("juego_hola", "¿A qué jugamos?"));
}
// Lo que dice Shibu cuando termina una jugada: premio mayor, premio, empate o sin premio
function jgoVozFin(r, mayor) {
  var p = num(r.premio);
  if (p > 0) return jgoFrase(mayor ? "juego_mayor" : "juego_gana", r.mensaje);
  if (r.estado === "empate") return jgoFrase("juego_empate", r.mensaje);
  return jgoFrase("juego_pierde", r.mensaje);
}
function jgoDice(txt, tipo) {
  var b = $("jgoBub");
  b.textContent = txt;
  if (JGO_POSE) { jgoShibuImg(JGO_POSE); JGO_POSE = null; }
  b.className = "shibu-bub" + (tipo ? " " + tipo : "");
  if (jgoAnima()) { void b.offsetWidth; b.classList.add("pop"); }
}
// Cuando el servidor no deja jugar. «No tienes tokens para jugar…» (antes «puntos») va debajo del juego tal como lo dice el servidor, y
// Shibu lo comenta con su frase; los demás errores los dice el globito. Todo sigue usable.
function jgoSinRed(e) { return !!(e && e.sinRespuesta) || /Failed to fetch|NetworkError|Load failed|network|ERR_/i.test(errCrudo(e)); }
// Si la base no contesta una jugada a tiempo (internet colgado), el juego se suelta con el mismo tope de la máquina de
// premios (VM_ESPERA_MS en pos-tienda.js: 20 s) y se le pregunta a la base si la jugada llegó; lo que conteste tarde ya
// no se pinta. Al cerrar la ventana también se suelta la jugada que esperaba (auditoría 30/11, E12).
var JGO_ESPERA_MS = 20000;
function jgoEspera(p) {
  var t;
  return Promise.race([p, new Promise(function (_, no) { t = setTimeout(function () { no({ sinRespuesta: true }); }, JGO_ESPERA_MS); })])
    .then(function (r) { clearTimeout(t); return r; }, function (e) { clearTimeout(t); throw e; });
}
// ¿La jugada llegó a la base? Se ve en las jugadas (cada una queda anotada al cobrar su punto). «tipo»: "jugada"
// (tragamonedas o ruleta), "mano" (repartir en el blackjack) o "accion" («Pedir» o «Plantarse», que no cobran); «antes»:
// las jugadas que llevaba al jugar. Los contadores quedan al día con lo que diga la base.
function jgoRevisa(tipo, antes, resId) {
  var quien = U && U.id, m0 = tipo === "accion" ? "Sin respuesta del sistema: reviso cómo quedó tu mano…" : "Sin respuesta del sistema: reviso si tu jugada llegó…";
  function di(m, cls) { if (resId) jgoRes(resId, m, "aviso"); jgoDice(m, cls || "info"); }
  di(m0);
  jgoEspera(Promise.resolve().then(function () { return rpc("jgo_estado"); })).then(function (r) {
    if (!U || U.id !== quien || JGO.emp !== quien) return;
    jgoTomar(r, true);
    if (tipo === "accion") { di("Tu mano sigue donde quedó: toca otra vez «Pedir» o «Plantarse»."); return; }
    if (JGO.ficha && antes != null && r && r.jugadas != null) {   // con ficha: si la jugada llegó, la ficha ya se usó
      var llego = num(r.jugadas) > antes;
      if (llego && JGO.ficha.juego !== "bj") { JGO.ficha.usada = true; jgoFichaGastada(); jgoBotones(); }
      di(llego ? "Sí llegó: la ficha se usó. Lo que te dio ya está en tu mochila o en tus tokens." + (tipo === "mano" ? " Si tu mano quedó abierta, «Repartir» te la muestra." : "")
               : "No llegó: tu ficha sigue en la mochila. Puedes volver a intentarlo.");
      return;
    }
    if (antes == null || !r || r.jugadas == null) { di("Mira tus tokens arriba antes de volver a jugar."); return; }   // (no se sabía cuántas llevaba)
    di(num(r.jugadas) > antes ? "Sí llegó: se cobró el token de la jugada. Mira tus tokens arriba." + (tipo === "mano" ? " Si tu mano quedó abierta, «" + (JGO.bjMostrado ? "Otra mano" : "Repartir") + "» te la muestra sin cobrar otro token." : "")
                              : "No llegó: no se cobró el token. Puedes volver a jugar.");
  }, function () {
    if (!U || U.id !== quien) return;
    di("Sin conexión: revisa tus tokens antes de volver a jugar.", "error");
  });
}
// La jugada que esperaba a la base se suelta (al cerrar la ventana): lo que conteste tarde ya no se pinta y, al volver a
// abrir, jgo_estado pone los puntos al día
function jgoSuelta() {
  var hubo = !!(JGO_SLOT || JGO_RJ || JGO.bjPend);
  JGO_SLOT = null; JGO_RJ = null;
  if (JGO.bjPend) { JGO.bjPend.soltada = true; JGO.bjPend = null; }
  if (hubo) jgoOcupado(null);
}
var JGO_RES = { slot: "jgoSlotRes", rul: "jgoRulRes", bj: "jgoBjRes" };
function jgoError(e, delEstado) {
  var m = errMsg(e);
  if (/PIN incorrecto/.test(m)) { fail(e); return; }   // vuelve a la pantalla del PIN
  var tipo = jgoSinRed(e) ? "" : /No tienes (tokens|puntos)/.test(m) ? "sin_puntos" : "";
  if (tipo && JGO_RES[JGO.vista]) { jgoRes(JGO_RES[JGO.vista], m, "aviso"); jgoDice(jgoFrase(tipo, m), "info"); }
  else jgoDice(jgoSinRed(e) ? "No hay conexión con el sistema. Revisa el internet y vuelve a intentarlo." : m, "error");
  // Los contadores, al día con el servidor (por si cambiaron en otro equipo)
  if (U && !delEstado && !jgoSinRed(e)) rpc("jgo_estado").then(function (r) { jgoTomar(r, true); }).catch(function () { /* se queda lo que había */ });
}
// Shibu en los juegos: la pose de la frase que está diciendo (o su cara, data/shibu.json → "imagen"). Mientras no esté,
// o si no carga, queda el círculo naranja con su nombre. Sin pose nueva se queda la que tenía.
function jgoShibuImg(pose) {
  if (pose) JGO.pose = pose;
  var img = document.querySelector("#jgoDlg .shibu-img"), badge = document.querySelector("#jgoDlg .shibu-badge");
  var cuerpo = !!JGO.pose && JGO.pose !== "cara" && typeof shibuPoseSrc === "function";
  var src = cuerpo ? shibuPoseSrc(JGO.pose) : typeof SHIBU !== "undefined" && SHIBU.frases && SHIBU.frases.imagen;
  if (!img || !badge) return;
  var fila = img.closest(".jgo-shibu"); if (fila) fila.classList.toggle("pose", cuerpo);
  if (!src) { img.hidden = true; img.removeAttribute("src"); badge.hidden = false; return; }
  if (img.getAttribute("src") === src) return;
  img.onload = function () { img.hidden = false; badge.hidden = true; };
  img.onerror = function () { img.hidden = true; badge.hidden = false; };
  img.src = src;
}
// Resultado debajo del juego: texto, el premio resaltado (si hay) y una nota chica (si hace falta)
function jgoRes(id, txt, cls, premio, nota) {
  var el = $(id);
  el.className = "jgo-res" + (cls ? " " + cls : "");
  el.innerHTML = txt ? '<span' + (cls === "gana" && jgoAnima() ? ' class="nuevo"' : "") + ">" + esc(txt) + (premio ? " <b>" + esc(premio) + "</b>" : "") +
    (nota ? " <small>(" + esc(nota) + ")</small>" : "") + "</span>" : "";
}
// Confeti con los colores de la marca cuando hay premio (nunca con «reducir movimiento»)
function jgoFiesta(vista) {
  if (!jgoAnima()) return;
  var box = document.createElement("div"), h = "", col = ["var(--accent)", "var(--jgo-celeste)", "var(--jgo-oro)", "var(--ink)", "#fff"];
  box.className = "jgo-confeti"; box.setAttribute("aria-hidden", "true");
  for (var i = 0; i < 42; i++) {
    h += '<i style="left:' + (Math.random() * 100).toFixed(1) + "%;background:" + col[i % col.length] + ";--d:" + (Math.random() * 0.35).toFixed(2) + "s;--t:" +
      (1.1 + Math.random() * 0.8).toFixed(2) + "s;--x:" + Math.round(Math.random() * 120 - 60) + "px;--r:" + Math.round(360 + Math.random() * 540) + 'deg"></i>';
  }
  box.innerHTML = h; vista.appendChild(box);
  setTimeout(function () { box.remove(); }, 2400);
}
// Fuera el confeti y los efectos de una sola vez (repartir, golpe del carrete, brinco del premio…): una animación CSS
// vuelve a empezar cada vez que su juego se muestra otra vez
var JGO_EFECTOS = ["entra", "tope", "nuevo", "late", "pop"];
function jgoSinEfectos() {
  document.querySelectorAll("#jgoDlg .jgo-confeti").forEach(function (x) { x.remove(); });
  document.querySelectorAll("#jgoDlg ." + JGO_EFECTOS.join(", #jgoDlg .")).forEach(function (x) { JGO_EFECTOS.forEach(function (k) { x.classList.remove(k); }); });
}
// Otra persona entró en la tablet: nada de lo que había queda a la vista
function jgoReiniciar() {
  jgoAcabarYa();
  JGO.st = { puntos: null, jugadas: null, activo: true };
  JGO.ocupado = false; JGO.bjMostrado = null;
  JGO_SLOT = null; JGO_RJ = null;
  if (JGO.bjPend) { JGO.bjPend.soltada = true; JGO.bjPend = null; }
  jgoRes("jgoSlotRes", ""); jgoRes("jgoRulRes", ""); jgoRes("jgoBjRes", "Toca «Repartir» para empezar", "pista");
  JGO_CAR.forEach(function (c) { c.el.classList.remove("gana"); });
  jgoHub(null);
  $("jgoBjJ").innerHTML = ""; $("jgoBjC").innerHTML = ""; $("jgoBjTotJ").textContent = ""; $("jgoBjTotC").textContent = ""; JGO_BJV = { j: [], c: [] };
  ["slot", "rul", "bj"].forEach(function (k) { $(JGO_VISTAS[k]).classList.remove("girando"); });
  jgoPintaCont(); jgoBotones();
}

// ---------------------------------------------------------------- Tragamonedas
// Cada carrete dibuja solo las 4 casillas que se ven. La casilla k muestra orden[k mod 6], salvo las que el servidor
// manda poner («over»): al frenar, el símbolo que salió se pone en la casilla donde va a parar, que todavía no se ve.
var JGO_V = 18, JGO_A = 0.25, JGO_T = 0.5, JGO_ENTRE = 0.6;   // símbolos por segundo, arranque, frenada, entre paradas
var JGO_CAR = [], JGO_SLOT = null;
function jgoCarCrear() {
  var box = $("jgoCarretes");
  JGO_ORDEN.forEach(function (orden) {
    var el = document.createElement("div"), tira = document.createElement("div");
    el.className = "jgo-carrete"; el.setAttribute("role", "img"); tira.className = "jgo-tira"; el.appendChild(tira);
    var c = { el: el, orden: orden, p: 0, over: {}, celdas: [], plan: null, t0: 0, p0: 0, parado: true };
    for (var j = 0; j < 4; j++) {
      var s = document.createElement("span"); s.className = "jgo-sim"; s.setAttribute("aria-hidden", "true"); s.innerHTML = jgoIco("estrella");
      s._use = s.querySelector("use"); tira.appendChild(s); c.celdas.push(s);
    }
    box.appendChild(el); JGO_CAR.push(c); jgoCarPinta(c); jgoCarQuieto(c);
  });
}
function jgoCarSim(c, k) { var L = c.orden.length; return c.over[k] || c.orden[((k % L) + L) % L]; }
// La casilla k va en y = (1 + p − k) filas: con p entero, la casilla p queda en la fila del medio (la línea de premio)
function jgoCarPinta(c) {
  var b = Math.floor(c.p);
  for (var k = b - 1; k <= b + 2; k++) {
    var x = c.celdas[((k % 4) + 4) % 4];
    if (x._k !== k) { x._k = k; x._use.setAttribute("href", "#js-" + jgoCarSim(c, k)); x.classList.remove("centro"); }
    x.style.transform = "translateY(" + ((1 + c.p - k) * 100).toFixed(2) + "%)";
  }
}
// Carrete quieto: qué quedó en la línea del medio (data-sym y el nombre para lectores de pantalla)
function jgoCarQuieto(c) {
  var k = Math.round(c.p), s = jgoCarSim(c, k), o = {};
  c.el.dataset.sym = s; c.el.setAttribute("aria-label", JGO_NOM[s]);
  c.celdas.forEach(function (x) { x.classList.toggle("centro", x._k === k); });
  for (var i = k - 2; i <= k + 2; i++) if (c.over[i]) o[i] = c.over[i];
  c.over = o;
}
function jgoCarPos(c, t) {
  var P = c.plan;
  if (!P || t < P.s) return jgoArranque(c.p0, JGO_V, JGO_A, t - c.t0);
  return t >= P.s + JGO_T ? P.K : jgoHermite(P.ps, JGO_V, P.K, 0, JGO_T, t - P.s);
}
// Frena desde el segundo s y para en la casilla K, a 3 o 4 casillas (todavía fuera de la vista), donde se pone «sim»
// (sin sim, para en lo que toque). Con esa distancia la frenada sale suave y sin pasarse.
function jgoCarPlan(c, s, sim) {
  var ps = jgoArranque(c.p0, JGO_V, JGO_A, s - c.t0), K = Math.ceil(ps + 3);
  if (sim) c.over[K] = sim;
  c.plan = { s: s, ps: ps, K: K };
}
function jgoCarPara(c, golpe) {
  c.parado = true; c.el.classList.remove("gira"); jgoCarQuieto(c);
  if (golpe) { c.el.classList.remove("tope"); void c.el.offsetWidth; c.el.classList.add("tope"); }
}
function jgoSlotJugar() {
  var f = JGO.ficha;
  if (JGO.ocupado || !JGO.st.activo || (f && f.usada)) return;
  jgoAcabarYa();
  var jug = { res: null, sims: null, girando: false, cortado: false, visto: false, jugadas: JGO.st.jugadas };
  JGO_SLOT = jug; jgoOcupado("slot");
  jgoRes("jgoSlotRes", "");
  JGO_CAR.forEach(function (c) { c.el.classList.remove("gana", "late"); });
  jgoDice(jgoFrase("juego_suerte", "Girando…"));
  if (jgoAnima("slot") && (f || jgoGiraYa())) jgoSlotGira(jug);
  jgoEspera(f ? rpc("jgo_ficha_tragamonedas", { p_carta: f.carta }) : rpc("jgo_tragamonedas")).then(function (r) {
    if (JGO_SLOT !== jug) return;   // se soltó al cerrar la ventana: lo que llega tarde no se pinta
    var sims = (r && Array.isArray(r.carretes) ? r.carretes : []).map(function (s) { return String(s).toLowerCase(); });
    if (sims.length !== 3 || sims.some(function (s) { return !JGO_NOM[s]; })) throw new Error("El servidor no devolvió los carretes. Avisa al encargado.");
    if (f) { f.usada = true; jgoFichaGastada(); }
    jug.res = r; jug.sims = sims; jgoTomar(r, false);
    if (!jug.girando && !jug.cortado && jgoAnima("slot")) jgoSlotGira(jug);
    if (jug.girando) jgoSlotFrena(jug, sims);
    else { jgoSlotPon(sims); jgoSlotFin(jug); }
  }).catch(function (e) {
    if (JGO_SLOT !== jug) return;
    if (jug.girando && !JGO_CAR[0].plan) jgoSlotFrena(jug, null);   // paran sin premio
    jgoSlotListo(jug);
    if (e && e.sinRespuesta) jgoRevisa("jugada", jug.jugadas, "jgoSlotRes"); else jgoError(e);
  });
}
function jgoSlotGira(jug) {
  var t0 = jgoAhora(); jug.girando = true;
  JGO_CAR.forEach(function (c) {
    c.t0 = t0; c.p0 = c.p; c.plan = null; c.parado = false; c.el.classList.add("gira"); c.el.removeAttribute("data-sym");
    c.celdas.forEach(function (x) { x.classList.remove("centro"); });
  });
  $("jgoMaquina").classList.add("luces");
  jgoAnimar(function (t) { return jgoSlotPaso(jug, t); }, function () { jgoSlotCorta(jug); });
}
// Con resultado: gira al menos 0,8 s y paran uno tras otro (0,6 s entre cada uno). Sin resultado (error): paran ya.
function jgoSlotFrena(jug, sims) {
  var t = jgoAhora(), t0 = JGO_CAR[0].t0, s0 = Math.max(t, t0 + (sims ? 0.8 : JGO_A));
  JGO_CAR.forEach(function (c, i) { jgoCarPlan(c, s0 + (sims ? JGO_ENTRE * i : 0), sims ? sims[i] : null); });
}
function jgoSlotPaso(jug, t) {
  var todos = true;
  JGO_CAR.forEach(function (c) {
    if (c.parado) return;
    c.p = jgoCarPos(c, t); jgoCarPinta(c);
    if (c.plan && t >= c.plan.s + JGO_T) jgoCarPara(c, true);
    else { todos = false; if (c.plan && t >= c.plan.s) c.el.classList.remove("gira"); }   // sin desenfoque al frenar
  });
  if (!todos) return false;
  jug.girando = false; $("jgoMaquina").classList.remove("luces"); jgoSlotFin(jug);
  return true;
}
// Se cortó (cambio de juego o ventana cerrada): los carretes quedan ya en lo que salió
function jgoSlotCorta(jug) {
  jug.girando = false; jug.cortado = true; $("jgoMaquina").classList.remove("luces");
  JGO_CAR.forEach(function (c) { if (c.parado) return; c.p = c.plan ? c.plan.K : Math.round(c.p); jgoCarPinta(c); jgoCarPara(c, false); });
  if (jug.res) jgoSlotFin(jug);
}
// Sin animación: los carretes muestran de una vez lo que salió
function jgoSlotPon(sims) {
  JGO_CAR.forEach(function (c, i) {
    var k = Math.round(c.p); c.p = k; c.over[k] = sims[i];
    c.celdas.forEach(function (x) { x._k = null; }); jgoCarPinta(c); jgoCarPara(c, false);
  });
}
function jgoSlotFin(jug) {
  if (jug.visto) return;
  var r = jug.res; if (!r) { jgoSlotListo(jug); return; }
  jug.visto = true;
  jgoTomar(r, true);
  if (JGO.ficha && r.premio && typeof r.premio === "object") {   // con ficha: siempre da algo (tres estrellas = lo valioso)
    var nf = {}; jug.sims.forEach(function (s) { nf[s] = (nf[s] || 0) + 1; });
    JGO_CAR.forEach(function (c, i) { var g = nf[jug.sims[i]] > 1; c.el.classList.toggle("gana", g); c.el.classList.toggle("late", g && jgoAnima()); });
    var tres = jug.sims[0] === jug.sims[1] && jug.sims[1] === jug.sims[2];
    jgoFichaRes("jgoSlotRes", r); jgoFiesta($("jgoSlot"));
    jgoDice(jgoFrase(tres ? "ficha_valioso" : "ficha_premio", r.mensaje), "gana");
    jgoSlotListo(jug);
    return;
  }
  var p = num(r.premio);
  if (p > 0) {
    var n = {}; jug.sims.forEach(function (s) { n[s] = (n[s] || 0) + 1; });
    JGO_CAR.forEach(function (c, i) { var g = n[jug.sims[i]] > 1; c.el.classList.toggle("gana", g); c.el.classList.toggle("late", g && jgoAnima()); });
    jgoRes("jgoSlotRes", "¡Ganaste!", "gana", "+" + jgoPts(p));
    jgoFiesta($("jgoSlot"));
  } else jgoRes("jgoSlotRes", r.mensaje || "Sin premio esta vez", "casi");
  // Tres iguales es el premio mayor: Shibu tiene frases propias para eso
  jgoDice(jgoVozFin(r, jug.sims[0] === jug.sims[1] && jug.sims[1] === jug.sims[2]), p > 0 ? "gana" : "");
  jgoSlotListo(jug);
}
function jgoSlotListo(jug) { if (JGO_SLOT !== jug) return; JGO_SLOT = null; jgoOcupado(null); }

// ---------------------------------------------------------------- Ruleta (rueda de premios)
// Una rueda de 15 casillas que gira; arriba, una flecha marca la que sale. 12 casillas tienen la cara de Shibu (sin
// premio) y 3 pagan x1, x2 y x3 (1, 2 o 3 puntos): se gana 3 de cada 15 veces (20 %). La casilla la decide el servidor
// (jgo_ruleta): la rueda gira mientras responde y frena justo en esa casilla. La lista de casillas también la manda el
// servidor (jgo_estado → casillas); esta es la de respaldo.
var JGO_CASILLAS = [3, 0, 0, 0, 0, 1, 0, 0, 0, 0, 2, 0, 0, 0, 0];
var JGO_WV = 420, JGO_WA = 0.35, JGO_WF = 2.6;   // grados por segundo, arranque y frenada
var JGO_RUL = { w: 0, cara: "", tramo: null, flecha: 0 }, JGO_RJ = null;
function jgoPaso() { return 360 / JGO_CASILLAS.length; }
function jgoCuna(r1, r2, a1, a2) {
  function pt(r, a) { a = a * Math.PI / 180; return (r * Math.sin(a)).toFixed(2) + " " + (-r * Math.cos(a)).toFixed(2); }
  return "M" + pt(r2, a1) + "A" + r2 + " " + r2 + " 0 0 1 " + pt(r2, a2) + "L" + pt(r1, a2) + "A" + r1 + " " + r1 + " 0 0 0 " + pt(r1, a1) + "Z";
}
// Rueda de feria (Edgar, 6/12: «iconos más vistosos»): borde Azul Noche con focos que parpadean mientras gira, casillas con
// brillo, Shibu como sticker en las 12 sin premio, monedas de puntos (1, 2 o 3) y «x1/x2/x3» en las de premio, el centro
// con la estrella dorada de la marca y una flecha que salta con cada casilla que pasa
var JGO_MONEDAS = { 1: [[0, 0]], 2: [[-7.5, 0], [7.5, 0]], 3: [[-7.5, -3], [7.5, -3], [0, 9]] };
function jgoRuedaCrear() {
  var P = jgoPaso(), i, h = '<svg viewBox="-112 -124 224 236" aria-hidden="true"><defs>' +
    '<radialGradient id="jr-a" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="92"><stop offset=".33" stop-color="#FFF5FA"/><stop offset="1" stop-color="#F9BCD8"/></radialGradient>' +
    '<radialGradient id="jr-b" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="92"><stop offset=".33" stop-color="#F3FBFF"/><stop offset="1" stop-color="#B3E4F8"/></radialGradient>' +
    '<radialGradient id="jr-p" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="92"><stop offset=".33" stop-color="#FFF8D2"/><stop offset=".75" stop-color="#FFCF3A"/><stop offset="1" stop-color="#F4A60C"/></radialGradient>' +
    '<radialGradient id="jr-c" cx=".5" cy=".4" r=".6"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#FFF0BC"/></radialGradient>' +
    '<linearGradient id="jr-f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF8CC6"/><stop offset="1" stop-color="#D93E8E"/></linearGradient>' +
    '</defs><circle r="103" class="r-borde"/><circle r="94" class="r-oro"/><g id="jgoRueda">';
  JGO_CASILLAS.forEach(function (m, i) {
    var a = i * P, nombre = typeof m === "string", tok = nombre && /^tok(\d)$/.test(m) ? Number(m.slice(3)) : 0, premio = nombre ? m !== "shibu" : m > 0;
    h += '<path class="r-cas ' + (premio ? "c-premio" : "c-" + (i % 2 ? "a" : "b")) + '" d="' + jgoCuna(30, 92, a - P / 2, a + P / 2) + '"/>';
    if (nombre && premio && !tok) h += '<g transform="rotate(' + a.toFixed(2) + ') translate(0 -68)">' + jgoCasArte(m) + "</g>";   // ficha: ingrediente, receta o potenciador
    else if (premio) h += '<g transform="rotate(' + a.toFixed(2) + ')"><g transform="translate(0 -79)">' + (JGO_MONEDAS[Math.min(tok || m, 3)] || JGO_MONEDAS[3]).map(function (c) {
        return '<use href="#js-moneda" x="' + (c[0] - 7.5) + '" y="' + (c[1] - 7.5) + '" width="15" height="15"/>';
      }).join("") + '</g><text class="r-mult" y="-56">' + (tok ? "+" + tok : "x" + m) + "</text></g>";
    else h += '<g transform="rotate(' + a.toFixed(2) + ') translate(0 -66)"><use href="#js-shibu" x="-14" y="-14" width="28" height="28"/></g>';
  });
  h += "</g>";
  for (i = 0; i < JGO_CASILLAS.length; i++) {
    var b = (i * P + P / 2) * Math.PI / 180;
    h += '<circle class="r-foco f-' + (i % 2 ? "a" : "b") + '" r="3.3" cx="' + (98.5 * Math.sin(b)).toFixed(2) + '" cy="' + (-98.5 * Math.cos(b)).toFixed(2) + '"/>';
  }
  h += '<circle r="31" class="r-centro"/><use id="jgoHubEst" href="#js-estrella" x="-27" y="-27" width="54" height="54"/>' +
    '<text id="jgoHubN" class="r-hubn">?</text><use id="jgoHubShibu" href="#js-shibu" x="-25" y="-25" width="50" height="50" visibility="hidden"/>' +
    '<g id="jgoFlecha"><path class="r-flecha" d="M0 -90 C-5 -97 -12 -103 -12 -110 A12 12 0 0 1 12 -110 C12 -103 5 -97 0 -90 Z"/><circle class="r-brillo" cx="-4" cy="-112" r="3"/></g></svg>';
  $("jgoRuedaBox").innerHTML = h;
  JGO_RUL.tramo = null; JGO_RUL.flecha = 0;
  jgoRulPinta();
}
// La lista de casillas que manda el servidor: si cambió, se vuelve a dibujar (nunca mientras gira). La cara de Shibu
// (data/shibu.json → «imagen») va en su sticker del sprite: si cambia, se cambia ahí y la toman todos los que lo usan.
function jgoRulCasillas(l) {
  var img = (typeof SHIBU !== "undefined" && SHIBU.frases && SHIBU.frases.imagen) || "";
  if (img && img !== JGO_RUL.cara) { JGO_RUL.cara = img; document.querySelectorAll("#jgoIconos .js-cara").forEach(function (x) { x.setAttribute("href", img); }); }
  var ok = Array.isArray(l) && l.length >= 2 && l.every(function (x) { return x >= 0 && x <= 3; });
  if (!ok) return;
  JGO_CAS_PAGO = l.map(Number);
  if (JGO.ficha || JGO_RJ || l.join() === JGO_CASILLAS.join()) return;   // (con ficha se queda la rueda de la ficha)
  JGO_CASILLAS = l.map(Number); jgoRuedaCrear(); jgoPremiosRul();
}
function jgoPremiosRul() {
  if (JGO.ficha) { $("jgoRulPremios").innerHTML = "<b>Premios:</b> +1, +2 o +5 tokens · un ingrediente · una receta · un potenciador · Shibu = nada"; return; }
  var ms = JGO_CASILLAS.filter(function (m) { return m > 0; }).sort();
  $("jgoRulPremios").innerHTML = "<b>Premios:</b> " + ms.map(function (m) { return "x" + m + " = " + jgoPts(m); }).join(" · ") + " · Shibu = nada";
}
// La flecha salta con cada casilla que pasa debajo y vuelve sola (cuanto más rápido gira, más tiempo queda corrida)
function jgoRulPinta(gira) {
  $("jgoRueda").setAttribute("transform", "rotate(" + jgoMod(JGO_RUL.w).toFixed(2) + ")");
  var P = jgoPaso(), tramo = Math.floor((JGO_RUL.w + P / 2) / P);
  if (gira && JGO_RUL.tramo != null && tramo !== JGO_RUL.tramo) JGO_RUL.flecha = -16;
  else JGO_RUL.flecha = gira ? JGO_RUL.flecha * 0.8 : 0;
  JGO_RUL.tramo = tramo;
  $("jgoFlecha").setAttribute("transform", Math.abs(JGO_RUL.flecha) < 0.3 ? "" : "rotate(" + JGO_RUL.flecha.toFixed(2) + " 0 -110)");
}
// El centro de la rueda: «?» sobre la estrella mientras gira; después lo que salió (x1, x2, x3 o el sticker de Shibu)
function jgoHub(m) {
  // (con ficha, m es el nombre de la casilla: «+N» en las de tokens, la estrella en las demás que dan algo)
  var el = $("jgoHubN"), shibu = m === 0 || m === "shibu", nombre = typeof m === "string";
  el.textContent = m == null ? "?" : nombre ? (/^tok\d$/.test(m) ? "+" + m.slice(3) : "") : m ? "x" + m : "";
  el.setAttribute("class", "r-hubn" + (m && !shibu ? " gana" : ""));
  $("jgoHubEst").setAttribute("visibility", shibu ? "hidden" : "visible");
  $("jgoHubShibu").setAttribute("visibility", shibu ? "visible" : "hidden");
  document.querySelectorAll("#jgoRueda .r-cas").forEach(function (x) { x.classList.remove("sale"); });
}
function jgoRulJugar() {
  var f = JGO.ficha;
  if (JGO.ocupado || !JGO.st.activo || (f && f.usada)) return;
  jgoAcabarYa();
  var jug = { res: null, k: null, girando: false, cortado: false, visto: false, plan: null, t0: 0, w0: 0, jugadas: JGO.st.jugadas };
  JGO_RJ = jug; jgoOcupado("rul");
  jgoRes("jgoRulRes", ""); jgoHub(null);
  jgoDice(jgoFrase("juego_suerte", "Girando…"));
  jgoALaVista($("jgoRuedaBox"));
  if (jgoAnima("rul") && (f || jgoGiraYa())) jgoRulGira(jug);
  jgoEspera(f ? rpc("jgo_ficha_ruleta", { p_carta: f.carta }) : rpc("jgo_ruleta")).then(function (r) {
    if (JGO_RJ !== jug) return;   // se soltó al cerrar la ventana
    var k = r ? parseInt(r.casilla, 10) : NaN;
    if (!(k >= 0 && k < JGO_CASILLAS.length)) throw new Error("El servidor no devolvió la casilla. Avisa al encargado.");
    if (f) { f.usada = true; jgoFichaGastada(); }
    jug.res = r; jug.k = k; jgoTomar(r, false);
    if (!jug.girando && !jug.cortado && jgoAnima("rul")) jgoRulGira(jug);
    if (jug.girando) jgoRulFrena(jug, k);
    else { jgoRulPon(k); jgoRulFin(jug); }
  }).catch(function (e) {
    if (JGO_RJ !== jug) return;
    if (jug.girando && !jug.plan) jgoRulFrena(jug, null);   // frena donde caiga, sin premio
    jgoRulListo(jug);
    if (e && e.sinRespuesta) jgoRevisa("jugada", jug.jugadas, "jgoRulRes"); else jgoError(e);
  });
}
// En el teléfono la rueda puede quedar fuera de la vista: al girar, la ventana sube hasta ella
function jgoALaVista(el) {
  if ($("jgoDlg").scrollHeight <= $("jgoDlg").clientHeight + 1) return;   // a pantalla completa todo cabe: no se mueve
  var d = $("jgoDlg").getBoundingClientRect(), r = el.getBoundingClientRect(), pie = $("jgoRul").querySelector(".jgo-jugar").offsetHeight;
  if (r.top >= d.top && r.bottom <= d.bottom - pie) return;
  try { el.scrollIntoView({ block: "center", behavior: jgoAnima() ? "smooth" : "auto" }); } catch (e) { el.scrollIntoView(); }
}
function jgoRulGira(jug) {
  jug.girando = true; jug.t0 = jgoAhora(); jug.w0 = JGO_RUL.w; jug.plan = null;
  $("jgoRuedaBox").classList.add("gira");
  jgoAnimar(function (t) { return jgoRulPaso(jug, t); }, function () { jgoRulCorta(jug); });
}
function jgoRulW(jug, t) {   // ángulo de la rueda: arranca, gira parejo y frena (curva de Hermite) hasta la casilla
  var P = jug.plan;
  if (!P || t < P.s) return jgoArranque(jug.w0, JGO_WV, JGO_WA, t - jug.t0);
  return t >= P.s + JGO_WF ? P.W : jgoHermite(P.ws, JGO_WV, P.W, 0, JGO_WF, t - P.s);
}
// Frena para que la casilla k quede bajo la flecha (arriba). Gira al menos 0,8 s. Con una frenada de entre un tercio y dos
// tercios de lo que recorrería a toda velocidad, la rueda va siempre más lenta, sin saltos ni vueltas atrás.
function jgoRulFrena(jug, k) {
  var s = Math.max(jgoAhora(), jug.t0 + (k != null ? 0.8 : JGO_WA)), ws = jgoRulW(jug, s), d0 = JGO_WV * JGO_WF / 3 + 1;
  jug.plan = { s: s, ws: ws, W: ws + d0 + (k != null ? jgoMod(-k * jgoPaso() - (ws + d0)) : 0) };
}
function jgoRulPaso(jug, t) {
  JGO_RUL.w = jgoRulW(jug, t); jgoRulPinta(true);
  if (!jug.plan || t < jug.plan.s + JGO_WF) return false;
  jug.girando = false; $("jgoRuedaBox").classList.remove("gira"); jgoRulPinta(); jgoRulFin(jug);   // la flecha queda derecha
  return true;
}
// Se cortó (cambio de juego o ventana cerrada): la rueda queda ya en lo que salió
function jgoRulCorta(jug) {
  jug.girando = false; jug.cortado = true; $("jgoRuedaBox").classList.remove("gira");
  if (jug.plan) { JGO_RUL.w = jug.plan.W; jgoRulPinta(); }
  if (jug.res) jgoRulFin(jug);
}
// Sin animación: la rueda queda de una vez con la casilla bajo la flecha
function jgoRulPon(k) { JGO_RUL.w = jgoMod(-k * jgoPaso()); jgoRulPinta(); }
function jgoRulFin(jug) {
  if (jug.visto) return;
  var r = jug.res; if (!r) { jgoRulListo(jug); return; }
  jug.visto = true;
  jgoTomar(r, true);
  if (JGO.ficha && r.premio && typeof r.premio === "object") {   // con ficha: lo que dice la casilla
    var cf = document.querySelectorAll("#jgoRueda .r-cas")[jug.k], nada = r.premio.tipo === "nada";
    jgoHub(JGO_CASILLAS[jug.k]); if (cf) cf.classList.add("sale");
    jgoFichaRes("jgoRulRes", r);
    if (!nada) jgoFiesta($("jgoRul"));
    jgoDice(jgoFrase(nada ? "ficha_nada" : "ficha_premio", r.mensaje), nada ? "" : "gana");
    jgoRulListo(jug);
    return;
  }
  var k = jug.k, m = r.mult != null ? num(r.mult) : (JGO_CASILLAS[k] || 0), p = num(r.premio), cas = document.querySelectorAll("#jgoRueda .r-cas")[k];
  jgoHub(m);
  if (cas) cas.classList.add("sale");
  if (p > 0) { jgoRes("jgoRulRes", "¡x" + m + "!", "gana", "+" + jgoPts(p)); jgoFiesta($("jgoRul")); }
  else jgoRes("jgoRulRes", "Salió Shibu: sin premio esta vez", "casi");
  jgoDice(jgoVozFin(r, false), p > 0 ? "gana" : "");
  jgoRulListo(jug);
}
function jgoRulListo(jug) { if (JGO_RJ !== jug) return; JGO_RJ = null; jgoOcupado(null); }

// ---------------------------------------------------------------- Blackjack
// Las cartas llegan como «A♠», «10♥»…; una carta boca abajo llega como null. La mesa se pone al día con cada respuesta:
// primero las cartas nuevas del jugador, después se voltea la del crupier y luego las que él sacó, con pausas.
var JGO_BJV = { j: [], c: [] };   // lo que ya está en la mesa (null = boca abajo)
var JGO_PALO = { "♠": "picas", "♥": "corazones", "♦": "diamantes", "♣": "tréboles" };
function jgoBjEmpezar() {
  var f = JGO.ficha;
  if (JGO.ocupado || !JGO.st.activo || (f && f.manos >= 3 && !(JGO.bjMostrado && JGO.bjMostrado.estado === "jugando"))) return;
  jgoAcabarYa(); jgoOcupado("bj");
  var pend = JGO.bjPend = { jugadas: JGO.st.jugadas };
  jgoDice(jgoFrase("juego_suerte", "Barajando…"));
  jgoEspera(f ? rpc("jgo_ficha_bj", { p_carta: f.carta }) : rpc("jgo_bj_empezar")).then(function (r) {
    if (pend.soltada) return;   // se soltó al cerrar la ventana
    jgoBjValida(r); JGO.bjPend = null;
    if (f && r.ficha) { f.usada = true; f.manos = num(r.ficha.mano) || f.manos + 1; jgoFichaGastada(); jgoPintaCont(); }
    jgoBjMostrar(r, true);   // los contadores, al terminar de repartir (jgoBjFin)
  }).catch(function (e) {
    if (pend.soltada) return;
    JGO.bjPend = null; jgoOcupado(null);
    if (e && e.sinRespuesta) jgoRevisa("mano", pend.jugadas, "jgoBjRes"); else jgoError(e);
  });
}
// La tablet dice cuántas cartas ve en su mano (p_cartas): si un «Pedir» llegó pero su respuesta se perdió y se vuelve a
// tocar, la base no reparte otra vez y devuelve la mano como está, y aquí se pone al día (auditoría 25/11, s8)
function jgoBjAccion(acc) {
  var bj = JGO.bjMostrado;
  if (JGO.ocupado || !bj || bj.estado !== "jugando") return;
  jgoAcabarYa(); jgoOcupado("bj");
  var pend = JGO.bjPend = {};
  jgoEspera(rpc("jgo_bj_accion", { p_id: bj.id, p_accion: acc, p_cartas: (bj.jugador || []).length })).then(function (r) {
    if (pend.soltada) return;
    jgoBjValida(r); JGO.bjPend = null; jgoBjMostrar(r, false);
  }).catch(function (e) {
    if (pend.soltada) return;
    JGO.bjPend = null; jgoOcupado(null);
    // Sin conexión (o sin respuesta) la mano sigue (se puede volver a intentar); si el servidor la rechazó, se reparte otra
    if (!jgoSinRed(e)) { JGO.bjMostrado = null; jgoBotones(); }
    if (e && e.sinRespuesta) jgoRevisa("accion", null, "jgoBjRes"); else jgoError(e);
  });
}
function jgoBjValida(r) { if (!r || !Array.isArray(r.jugador) || !Array.isArray(r.crupier) || !r.estado) throw new Error("El servidor no devolvió la mano. Avisa al encargado."); }
function jgoBjMostrar(r, nueva) {
  var J = r.jugador, Cr = r.crupier, sim = nueva ? { j: [], c: [] } : { j: JGO_BJV.j.slice(), c: JGO_BJV.c.slice() }, i;
  function da(lado, carta, espera) { sim[lado].push(carta); jgoCola(function () { jgoBjDa(lado, carta); }, espera); }
  if (nueva) {
    jgoCola(function () {
      $("jgoBjJ").innerHTML = ""; $("jgoBjC").innerHTML = ""; JGO_BJV = { j: [], c: [] };
      $("jgoBjTotJ").textContent = ""; $("jgoBjTotC").textContent = ""; jgoRes("jgoBjRes", "");
    }, 150);
    // Reparto: jugador, crupier, jugador y la segunda del crupier boca abajo
    if (J.length) da("j", J[0], 300);
    if (Cr.length) da("c", Cr[0], 300);
    if (J.length > 1) da("j", J[1], 300);
    if (Cr.length > 1) da("c", null, 300);
  }
  while (sim.j.length < J.length) da("j", J[sim.j.length], 380);
  jgoCola(function () { $("jgoBjTotJ").textContent = r.total != null ? r.total : ""; }, 0);
  for (i = 0; i < sim.c.length && i < Cr.length; i++) {
    if (sim.c[i] == null && Cr[i] != null) (function (k, carta) { sim.c[k] = carta; jgoCola(function () { jgoBjVoltea(k, carta); }, 650); })(i, Cr[i]);
  }
  while (sim.c.length < Cr.length) da("c", Cr[sim.c.length], 650);
  jgoCola(function () { jgoBjFin(r); }, 0);
}
function jgoBjDa(lado, carta) {
  var d = document.createElement("div");
  d.className = "jgo-carta" + (jgoAnima("bj") ? " entra" : ""); d.setAttribute("role", "img");
  d.innerHTML = '<div class="jgo-carta-in"><div class="cara"></div><div class="dorso"></div></div>';
  if (carta == null) { d.classList.add("tapada"); d.setAttribute("aria-label", "Carta boca abajo"); } else jgoCartaCara(d, carta);
  $(lado === "j" ? "jgoBjJ" : "jgoBjC").appendChild(d); JGO_BJV[lado].push(carta);
}
function jgoCartaCara(d, carta) {
  var t = String(carta).replace(/[\uFE0E\uFE0F]/g, "").trim(), palo = t.slice(-1), rango = t.slice(0, -1), P = esc(palo) + "\uFE0E";
  d.classList.toggle("roja", palo === "♥" || palo === "♦");
  d.dataset.carta = t;
  d.setAttribute("aria-label", (rango === "A" ? "As" : rango) + " de " + (JGO_PALO[palo] || palo));
  d.querySelector(".cara").innerHTML = '<span class="esq">' + esc(rango) + "<i>" + P + '</i></span><span class="pinta">' + P + '</span><span class="esq abajo">' + esc(rango) + "<i>" + P + "</i></span>";
}
function jgoBjVoltea(i, carta) {
  var d = $("jgoBjC").children[i];
  if (!d) { jgoBjDa("c", carta); return; }
  jgoCartaCara(d, carta); d.classList.remove("tapada"); JGO_BJV.c[i] = carta;
}
// La mesa ya muestra la respuesta. Los contadores se ponen al día recién aquí, también el punto de la mano: así no se
// adelanta nada (una mano que terminó al repartir, o un empate que devuelve el punto).
function jgoBjFin(r) {
  JGO.bjMostrado = r;
  var fin = r.estado !== "jugando";
  jgoTomar(r, fin);
  $("jgoBjTotC").textContent = fin ? (r.total_crupier != null ? r.total_crupier : "") : JGO_BJV.c.indexOf(null) >= 0 ? "?" : "";
  if (fin) {
    var p = num(r.premio), e = r.estado;
    var f = JGO.ficha;
    var t = e === "blackjack" ? "¡Blackjack!" : e === "gano" ? "¡Ganaste la mano!" : e === "empate" ? (f ? "Empate: esta mano no da premio" : "Empate: te devolvemos el token")
      : num(r.total) > 21 ? "Te pasaste de 21" : "Gana el crupier";
    jgoRes("jgoBjRes", t, p > 0 ? "gana" : e === "empate" ? "empate" : "casi", p > 0 ? "+" + jgoPts(p) : "");
    // con ficha, después de la 3.ª mano Shibu lo dice (y sale «Volver a la mochila»)
    jgoDice(f && f.manos >= 3 ? jgoFrase("ficha_ultima", "Esa fue tu última mano: vuelve con otra ficha.") : jgoVozFin(r, false), p > 0 ? "gana" : "");
    if (p > 0) jgoFiesta($("jgoBj"));
  } else {
    jgoRes("jgoBjRes", "");
    // Espejito de bolsillo (carta): ve la carta tapada del crupier
    jgoDice((r.espia ? "🪞 Con tu Espejito de bolsillo ves la carta tapada del crupier. " : "") + (r.mensaje || "Tienes " + r.total + ". ¿Pides otra carta o te plantas?"));
  }
  jgoOcupado(null);
}

// ---------------------------------------------------------------- Con ficha de póker (Parte 4, Edgar 12–13/12)
// La rueda de la ficha roja: 12 casillas (la misma lista que jgo_ficha_casillas en drops.sql). La de antes queda para cuando
// se juega pagando (solo lo usan las pruebas: la sección «Jugar» ya no está en Mi perfil).
var JGO_CAS_PAGO = JGO_CASILLAS.slice();
var JGO_CAS_FICHA = ["shibu", "ingrediente", "tok1", "shibu", "receta", "tok2", "shibu", "ingrediente", "potenciador", "shibu", "tok5", "shibu"];
// El dibujo de una casilla de la ficha que no da tokens (los de la mochila, en pixel art)
function jgoCasArte(m) {
  if (m === "potenciador") return typeof DRP_SVG !== "undefined" && DRP_SVG.bolso
    ? '<g transform="translate(-15 -15) scale(.94)">' + DRP_SVG.bolso + "</g>" : '<use href="#js-estrella" x="-14" y="-14" width="28" height="28"/>';
  var src = m === "receta" ? "assets/drops/ing-pagina.png" : "assets/drops/ing-huevo.png";
  return '<image class="r-px" href="' + src + '" x="-15" y="-15" width="30" height="30"/>';
}
var JGO_TXT = null;   // los textos de siempre, para volver a ellos sin ficha
function jgoFichaTextos() {
  var f = JGO.ficha, d = $("jgoDlg");
  if (!JGO_TXT) JGO_TXT = { hoy: d.querySelector(".jgo-hoy").textContent, slot: d.querySelector("#jgoSlot .jgo-premios").innerHTML,
    bj: d.querySelector("#jgoBj .jgo-premios").innerHTML, girar: $("jgoGirar").textContent, rul: $("jgoRulGirar").textContent,
    repartir: $("jgoRepartir").textContent, otra: $("jgoOtra").textContent };
  d.classList.toggle("con-ficha", !!f);
  d.querySelector(".jgo-hoy").textContent = f ? (f.juego === "bj" ? "3 manos gratis" : "1 tirada gratis") : JGO_TXT.hoy;
  d.querySelector("#jgoSlot .jgo-premios").innerHTML = f ? "<b>Premios:</b> ingredientes, de +1 a +3 tokens y, a veces, algo valioso · siempre da algo" : JGO_TXT.slot;
  d.querySelector("#jgoBj .jgo-premios").innerHTML = f ? "<b>Premios:</b> ganar = 2 tokens · blackjack = 3 tokens · empate = nada" : JGO_TXT.bj;
  $("jgoGirar").textContent = f ? "Girar con la ficha" : JGO_TXT.girar;
  $("jgoRulGirar").textContent = f ? "Girar con la ficha" : JGO_TXT.rul;
  $("jgoRepartir").textContent = f ? "Repartir (mano " + Math.min(3, (f.manos || 0) + 1) + " de 3)" : JGO_TXT.repartir;
  $("jgoOtra").textContent = f ? "Siguiente mano" : JGO_TXT.otra;
  var lista = f ? JGO_CAS_FICHA : JGO_CAS_PAGO;
  if (JGO_CASILLAS.join() !== lista.join()) { JGO_CASILLAS = lista.slice(); jgoRuedaCrear(); }
  var tiras = f && f.juego === "slot" ? JGO_ORDEN_FICHA : JGO_ORDEN;   // (los carretes de la ficha amarilla)
  JGO_CAR.forEach(function (c, i) {
    if (c.orden === tiras[i]) return;
    c.orden = tiras[i]; c.over = {}; c.celdas.forEach(function (x) { x._k = null; }); jgoCarPinta(c); jgoCarQuieto(c);
  });
  jgoPremiosRul(); jgoPintaCont(); jgoBotones();
}
// La ficha ya se usó: la mochila se vuelve a pedir (así no se ve la ficha que ya no está)
function jgoFichaGastada() { if (typeof drpPide === "function") try { drpPide(true); } catch (e) { /* se pide al volver */ } }
// El premio de la ficha, debajo del juego: los tokens, las cartas que van a la mochila o el objeto que va al bolso
function jgoFichaRes(id, r) {
  var p = r.premio || {}, el = $(id), h;
  if (p.tipo === "tokens") h = "<span>¡Ganaste! <b>+" + esc(jgoPts(num(p.n))) + "</b></span>";
  else if (p.tipo === "cartas") h = '<span class="jgo-fcartas">' + (p.cartas || []).map(function (c) {
      var arte = typeof drpRanuraArte === "function" ? drpRanuraArte(c) : "";
      return '<span class="jgo-fcarta r-' + esc(c.rareza || "comun") + '">' + arte + "</span>";
    }).join("") + "</span><span>" + esc(r.mensaje || "") + "</span>";
  else if (p.tipo === "objeto") h = '<span class="jgo-fcartas"><span class="jgo-fcarta obj">' + (typeof vmObjIcono === "function" ? vmObjIcono((p.objeto || {}).comodin, (p.objeto || {}).icono) : "") +
      "</span></span><span>" + esc(r.mensaje || "") + "</span>";
  else h = "<span>" + esc(r.mensaje || "Salió Shibu: sin premio esta vez") + "</span>";
  el.className = "jgo-res" + (p.tipo === "nada" ? " casi" : " gana");
  el.innerHTML = h;
}
// Se cerró la ventana con una ficha: se vuelve a la mochila (y los juegos quedan como estaban, sin ficha)
function jgoFichaSalir() {
  var quien = JGO.emp;
  JGO.ficha = null; jgoReiniciar(); jgoFichaTextos();
  if (U && U.id === quien && typeof shibuPerfil === "function") shibuPerfil("mochila");
}

// ---------------------------------------------------------------- Pantalla completa sin deslizar (Edgar, 28/11)
// Cada juego (la máquina, la rueda, la mesa y las tres cartas) se dibuja a su tamaño natural dentro de .jgo-escena y aquí
// se escala para que quepa entero en lo que queda de pantalla; en las tablets grandes crece hasta 1,5 veces. Las
// animaciones no cambian: la escala va por fuera (transform), así que los carretes y las cartas usan sus medidas de siempre.
var JGO_ESCALA_MAX = 1.5;
function jgoAjusta() {
  var d = $("jgoDlg"); if (!d || !d.open) return;
  d.querySelectorAll(".jgo-escena").forEach(function (e) {
    var x = e.firstElementChild;
    if (!x || !e.clientWidth || !e.clientHeight || !x.offsetWidth || !x.offsetHeight) return;   // vista escondida
    var s = Math.min(e.clientWidth / x.offsetWidth, e.clientHeight / x.offsetHeight, JGO_ESCALA_MAX);
    x.style.setProperty("--s", Math.max(0.2, s).toFixed(3));
  });
}
if (window.ResizeObserver) {
  var jgoMide = new ResizeObserver(function () { jgoAjusta(); });
  document.querySelectorAll("#jgoDlg .jgo-escena").forEach(function (e) { jgoMide.observe(e); if (e.firstElementChild) jgoMide.observe(e.firstElementChild); });
} else window.addEventListener("resize", jgoAjusta);

// ---------------------------------------------------------------- Arranque: se arma todo una vez y se conectan los botones
jgoCarCrear(); jgoRuedaCrear(); jgoPremiosRul(); jgoPintaCont();
jgoRes("jgoBjRes", "Toca «Repartir» para empezar", "pista");
$("jgoCerrar").innerHTML = icon("x") + "<span>Cerrar</span>";
document.querySelectorAll("#jgoDlg [data-volver]").forEach(function (b) {
  b.innerHTML = icon("back") + "<span>Volver</span>";
  b.addEventListener("click", function () { if (JGO.ficha) { $("jgoDlg").close(); return; } jgoVista("menu"); });   // (con ficha, a la mochila)
});
// Con ficha, al terminar: «Volver a la mochila» debajo de cada juego
["jgoSlot", "jgoRul", "jgoBj"].forEach(function (id) {
  var b = document.createElement("button");
  b.type = "button"; b.className = "big hidden jgo-fvolver"; b.textContent = "Volver a la mochila";
  b.addEventListener("click", function () { $("jgoDlg").close(); });
  $(id).querySelector(".jgo-jugar").appendChild(b);
});
$("jgoCerrar").addEventListener("click", function () { $("jgoDlg").close(); });
// Lo que giraba queda en su resultado; la jugada que todavía esperaba a la base se suelta (E12). Con ficha, a la mochila.
$("jgoDlg").addEventListener("close", function () { jgoAcabarYa(); jgoSinEfectos(); jgoSuelta(); if (JGO.ficha) jgoFichaSalir(); });
["animationend", "animationcancel"].forEach(function (ev) {
  $("jgoDlg").addEventListener(ev, function (e) {
    var t = e.target; if (!t.classList) return;
    JGO_EFECTOS.forEach(function (k) { if (k !== "late") t.classList.remove(k); });
    if (t.classList.contains("centro") && t.closest(".jgo-carrete")) t.closest(".jgo-carrete").classList.remove("late");
  });
});
// Al elegir, la carta «se usa»: salta un poco antes de abrir su juego
$("jgoMenu").addEventListener("click", function (e) {
  var b = e.target.closest("[data-jgo]"); if (!b || b.disabled || b.classList.contains("usando")) return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) { jgoVista(b.dataset.jgo); return; }
  b.classList.add("usando");
  setTimeout(function () { b.classList.remove("usando"); jgoVista(b.dataset.jgo); }, 300);
});
$("jgoGirar").addEventListener("click", jgoSlotJugar);
$("jgoRulGirar").addEventListener("click", jgoRulJugar);
$("jgoRepartir").addEventListener("click", jgoBjEmpezar);
$("jgoOtra").addEventListener("click", jgoBjEmpezar);
$("jgoPedir").addEventListener("click", function () { jgoBjAccion("pedir"); });
$("jgoPlantarse").addEventListener("click", function () { jgoBjAccion("plantarse"); });
jgoBotones();
