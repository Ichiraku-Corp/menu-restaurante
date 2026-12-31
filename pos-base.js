// Sistema de ventas de Ichiraku (sala y caja). Funciona con supabase/pos.sql.
// El programa está en varias partes que se cargan en orden (pos.html) y comparten nombres:
// pos-base → pos-acceso → pos-mesas → pos-pedido → pos-cobro → pos-caja.
// Base: configuración, ayudantes y estado compartido
"use strict";
var C = window.MENU_CONFIG || {};
var $ = function (id) { return document.getElementById(id); };
// El sonido (pos-sonido.js). Si ese archivo no cargó (sin red, un puente sin él), todo sigue igual, solo que sin sonido.
var SON = window.SON || { tocar: function () { return false; }, abrir: function () { return null; }, ctx: function () { return null; },
  listo: function () { return false; }, nivel: function () { return "silencio"; }, poner: function () {}, siguiente: function () { return "silencio"; },
  alCambiar: function () {}, nombres: [] };
function show(id, on) { $(id).classList.toggle("hidden", !on); }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
// El token (Edgar, 10/12): la moneda de la máquina y los juegos (antes «puntos») es el token, una moneda dorada con la
// estrella de 4 puntas de Ichiraku. En los precios va la moneda y el número; en los textos, «tokens».
function tokTxt(n) { return n + (Number(n) === 1 ? " token" : " tokens"); }
function tokIco() { return '<i class="tok" aria-hidden="true"></i>'; }
// Montos como se escriben en Venezuela (revisión del 25/11: «15.000» se leía 15): con coma decimal, los puntos son de miles
// («253.550,56» = 253550,56); sin coma, un punto con grupos de 3 cifras también es de miles («15.000», «1.500.000») y si no,
// es el decimal («27.5»). Lo que ya es un número (lo que manda la base) se deja igual.
function num(v) {
  if (typeof v === "number") return isFinite(v) ? v : 0;
  var s = String(v == null ? "" : v).replace(/\s/g, "");
  if (s.indexOf(",") >= 0) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^[-+]?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  var n = parseFloat(s); return isFinite(n) ? n : 0;
}
// La tasa del euro (auditoría del 30/11, K7): ahí el punto y la coma son siempre el decimal («289.561» es 289,561 y no 289 mil,
// como en num()). Con más de un separador no se adivina: da NaN y se pide escribirla otra vez.
function numTasa(v) {
  var s = String(v == null ? "" : v).replace(/\s/g, "").replace(",", ".");
  return /^\d+(\.\d+)?$/.test(s) ? parseFloat(s) : NaN;
}
function tasaTxt(n) { return n.toLocaleString("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 4 }) + " Bs por cada €"; }
// Un id por operación (abono, mercancía): si la misma llega dos veces a la base (doble toque, o reintento después de perder
// la respuesta) se anota una sola vez. Se renueva cuando cambia lo que se manda y después de que salió bien (opListo).
var OPS = {};
function opId(kind, datos) {
  var k = JSON.stringify(datos);
  if (!OPS[kind] || OPS[kind].k !== k) OPS[kind] = { k: k, id: "op" + Date.now().toString(36) + Math.random().toString(36).slice(2, 12) };
  return OPS[kind].id;
}
function opListo(kind) { delete OPS[kind]; }
var nf2 = new Intl.NumberFormat("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function ref(n) { return "Ref " + nf2.format(n || 0); }
function bs(n) { return "Bs " + nf2.format(n || 0); }
// Ventanas abiertas, en el orden en que se abrieron (la última es la que está al frente)
var MODALS = [];
(function () {
  var P = window.HTMLDialogElement && HTMLDialogElement.prototype, sm = P && P.showModal;
  if (!sm) return;
  P.showModal = function () { sm.apply(this, arguments); var d = this; MODALS = MODALS.filter(function (x) { return x !== d && x.open; }); MODALS.push(d); };
})();
function topModal() { for (var i = MODALS.length - 1; i >= 0; i--) if (MODALS[i].open) return MODALS[i]; return null; }
// El teclado de la tablet tapa la mitad de abajo de la pantalla y, con ella, «Añadir», «Guardar» o «Aceptar» de la ventana
// abierta (revisión de la nota del plato, 15/12: en Sentry, tocaban la ventana para bajar el teclado y llegar a «Añadir»).
// Mientras el teclado está abierto, la ventana del frente se acomoda en la parte de la pantalla que se ve.
// Se acomoda una sola vez, cuando el teclado termina de abrirse, y después no se mueve mientras se escribe (Edgar, 16/12, en
// una Fire: «El teclado sale, y oprimo las teclas, pero no se escribe nada» en la nota; en «Buscar», fuera de una ventana, sí
// escribía). Antes se volvía a mover con cada cambio del teclado (la barra de sugerencias que aparece al escribir) y cada vez
// que el navegador corría la pantalla para mostrar el campo: ventana y navegador se corrían uno al otro y el teclado quedaba
// sin escribir en el campo. Solo un cambio grande (girar la tablet, otro teclado) la vuelve a acomodar.
(function () {
  var vv = window.visualViewport, puesta = null, alto = 0, t = 0;
  if (!vv) return;
  function soltar() {
    if (!puesta) return;
    ["max-height", "margin-top", "margin-bottom"].forEach(function (p) { puesta.style.removeProperty(p); });
    puesta = null; alto = 0;
  }
  function acomodar() {
    var d = topModal(), tapa = window.innerHeight - vv.height > 90;
    if (puesta && (puesta !== d || !tapa)) soltar();
    if (!d || !tapa) return;
    if (puesta === d && Math.abs(vv.height - alto) < 150) return;   // ya acomodada para este teclado
    d.style.maxHeight = Math.max(220, Math.floor(vv.height - 16)) + "px";
    d.style.marginTop = Math.max(0, Math.round(vv.offsetTop + 8)) + "px";
    d.style.marginBottom = "auto";
    puesta = d; alto = vv.height;
    var a = document.activeElement;
    if (a && a !== d && d.contains(a) && a.scrollIntoView) a.scrollIntoView({ block: "nearest" });
  }
  // El teclado se abre en varios pasos: se espera a que termine. Al cerrarse, la ventana vuelve en seguida a su lugar.
  function cambio() {
    clearTimeout(t);
    if (window.innerHeight - vv.height > 90) t = setTimeout(acomodar, 200); else soltar();
  }
  vv.addEventListener("resize", cambio);
  document.addEventListener("focusin", function () { clearTimeout(t); t = setTimeout(acomodar, 250); });
  document.addEventListener("close", function () { soltar(); acomodar(); }, true);   // «close» no sube: se escucha al bajar
})();
// Avisos importantes: quedan fijos arriba hasta tocar «Entendido» (los errores ya no desaparecen solos).
// Con una ventana abierta (cobro, caja…) el aviso sale arriba dentro de ella: por fuera quedaría detrás
// y no se podría tocar. Si esa ventana se cierra sin tocar «Entendido», el aviso sigue a la vista.
// «info»: el aviso solo repite algo que ya está a la vista (un letrero o el indicador de conexión que se tocó para leerlo):
// no es una falla y no va a Sentry (revisión de Sentry del 14/12)
function notice(msg, kind, info) {
  var n = $("notice");
  if (!n) {
    n = document.createElement("div"); n.id = "notice"; n.setAttribute("role", "alert");
    n.addEventListener("click", function (e) { if (e.target.closest("[data-nok]")) n.classList.remove("show"); });
  }
  // El mismo aviso que ya está a la vista (p. ej. la red caída, que se repite en cada revisión) no vuelve a sonar
  var repetido = n.classList.contains("show") && n._msg === msg && n._kind === kind;
  n._msg = msg; n._kind = kind;
  var dlg = topModal();
  if (n.parentNode !== (dlg || document.body)) {
    if (dlg) {
      dlg.insertBefore(n, dlg.firstChild);
      dlg.addEventListener("close", function () { if (n.parentNode === dlg && n.classList.contains("show")) notice(n._msg, n._kind); }, { once: true });
    } else document.body.appendChild(n);
  }
  // Fuera de una ventana: debajo de la barra de arriba, para que el indicador y «Caja» sigan a la vista
  var h = document.querySelector("header"), hb = h ? h.getBoundingClientRect().bottom : 0;
  n.style.top = dlg ? "" : (hb > 0 ? Math.round(hb) + 8 : 10) + "px";
  n.className = "notice show " + (kind || "err") + (dlg ? " inmodal" : "");
  if ((kind || "err") === "err" && !repetido) { SON.tocar("error"); if (!info) avisoSentry(msg); }
  n.innerHTML = '<span class="nmsg">' + esc(msg) + '</span><button type="button" data-nok>Entendido</button>';
  // Los verdes se van solos (propuesta del 14/12, B4): 6 s y un poco más si el texto es largo, con una barrita que se acorta.
  // Los errores quedan hasta tocar «Entendido».
  clearTimeout(n._t);
  if (kind === "ok") {
    var ms = Math.min(15000, 6000 + 40 * String(msg).length);
    n.style.setProperty("--auto", ms + "ms"); void n.offsetWidth; n.classList.add("auto");
    n._t = setTimeout(function () { if (n._kind === "ok" && n._msg === msg) n.classList.remove("show"); }, ms);
  }
}
// La laptop de caja (el equipo «Caja» en una computadora, no la tablet con ese nombre): ahí sobran la sección «Maids» y
// el botón de volumen, que maneja la propia laptop (Edgar, 6/12). Lo mismo en la segunda PC de caja, «Caja 2» (12/12):
// el nombre se reconoce igual que en la base (pos_es_caja)
function esNombreCaja(n) { return /^caja( [1-9])?$/i.test(String(n || "").trim()); }
function enLaptopCaja() {
  try {
    var ua = navigator.userAgent || "";
    return esNombreCaja(localStorage.getItem("pos-equipo")) && /Windows NT|Macintosh|X11/.test(ua) && !/Android|Mobile|iPad|iPhone/.test(ua);
  } catch (e) { return false; }
}
function sonVisible() { return SON.nombres.length > 0 && !enLaptopCaja(); }
// Los avisos rojos llegan a Sentry como advertencia (Edgar, 5/12), una vez por aviso y sin cifras ni nombres: los números
// pasan a «#» y las palabras con mayúscula (nombres de personas, clientes, áreas o platos) a «…», salvo las de siempre
// («La», «No», «Ref», «Caja», «PIN»…). Así se ve en qué falla la sala sin que salga nada de nadie.
var AVISO_OK = /^(La|El|Los|Las|Lo|No|Ni|Sin|Ya|Esta|Este|Esa|Ese|Eso|Es|Hay|Se|Si|Un|Una|Para|Con|Por|Primero|Todavía|Demasiados|Demasiadas|Escribe|Toca|Elige|Abre|Cierra|Revisa|Vuelve|Espera|Pide|Falta|Faltan|Quedan|Solo|Sin|Ref|Bs|PIN|Caja|Mesa|Cuenta|Cocina|WhatsApp|Yummy|Internet)$/;
// Los avisos que solo piden elegir algo o dicen que no se puede (tamaño, sabor, mesa ocupada, espacios llenos) no son fallas:
// no van a Sentry (revisión del 14/12: eran un tercio de los avisos y tapaban los de verdad)
var AVISO_NO_FALLA = /^(Elige (el|la|una|un) |Esa mesa está ocupada|Tus? (mochila|espacios de potenciador)|Los espacios de potenciador)/;
// Tampoco (14/12, segunda vuelta): que otra persona entró a la mesa y se guardó lo anotado (así funciona la atención), la base
// caída o saturada (de eso avisa baseSentry, una vez cada 10 min) y la tablet sin wifi (no es una falla del sistema)
var AVISO_NO_FALLA_2 = /entró a .+ y se te cerró la mesa\.|^La base (tardó demasiado|no responde)|statement timeout|schema cache|Failed to fetch|Load failed|NetworkError|Network request failed|Sin conexión con el servidor\. Revisa|El servidor no responde( \(error \d{3}\))?\. Espera|El servidor tardó demasiado en responder\. Espera|^El sistema (no responde|tarda demasiado)|^Sin conexión con el sistema|^Esta cuenta (ya se cobró sin internet|tiene platos pedidos sin internet)|^La laptop NO pudo subir|^En la base no había nada por soltar/i;
function avisoSentry(msg) {
  try {
    if (!window.Sentry || !window.Sentry.captureMessage) return;
    if (AVISO_NO_FALLA.test(String(msg == null ? "" : msg)) || AVISO_NO_FALLA_2.test(String(msg == null ? "" : msg))) return;
    var t = String(msg == null ? "" : msg).replace(/\d[\d.,]*/g, "#")
      .replace(/[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñü]*/g, function (w) { return AVISO_OK.test(w) ? w : "…"; }).slice(0, 160);
    window.Sentry.captureMessage("Aviso en la tablet: " + t, "warning");
  } catch (e) { /* sin monitoreo: sigue igual */ }
}
// Sonido corto de aviso (plato listo). El navegador solo deja sonar después de que alguien tocó la pantalla:
// el primer toque (el PIN) prepara el audio.
// (el audio lo abre pos-sonido.js con el primer toque; todo suena por SON, con el volumen de cada equipo)
function chime() {
  try { if (navigator.vibrate) navigator.vibrate([120, 80, 120]); } catch (e) { /* sin vibración */ }
  SON.tocar("listo");
}
// Campanita (Edgar, 25/11, sonido D): suena cuando un pedido sale a cocina, en caja y en sala
function campanita() { SON.tocar("enviado"); }
// Chispas de 4 puntas (las del aviso de logro) que saltan desde un elemento: para celebrar sin tapar nada ni frenar el toque.
// Pocas (8), solo transform y opacity (ligero en las Fire), se quitan solas en 0,9 s y no salen con «reducir movimiento».
function chispas(el, n) {
  if (BRILLO_QUIETO || !el) return;
  var r = el.getBoundingClientRect(); if (r.width < 4) return;
  var caja = document.createElement("div"); caja.className = "chispas-fx"; caja.setAttribute("aria-hidden", "true");
  var C = ["#FFC928", "#EA5BA6", "#2FB2E8", "#FFFFFF"]; n = n || 8;
  for (var i = 0; i < n; i++) {
    var c = document.createElement("i"), ang = Math.PI * (1 + (i + 0.5) / n), d = 46 + (i % 3) * 22;
    c.style.cssText = "left:" + (r.left + r.width * (0.12 + 0.76 * i / (n - 1))) + "px;top:" + (r.top + r.height / 2) + "px;--dx:" + Math.round(Math.cos(ang) * d * 0.6) + "px;--dy:" + Math.round(Math.sin(ang) * d) + "px;--c:" + C[i % 4] + ";animation-delay:" + (i % 4) * 45 + "ms";
    caja.appendChild(c);
  }
  (topModal() || document.body).appendChild(caja);
  setTimeout(function () { caja.remove(); }, 1100);
}
// Brillo al tocar un botón (Edgar, 25/11, opción 5: «solo ese»). Se dibuja encima del botón, en su mismo lugar y con sus
// mismas esquinas, sin cambiar su estilo; dentro de una ventana (dialog) va en la ventana para quedar por encima.
var BRILLO_QUIETO = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
document.addEventListener("pointerdown", function (ev) {
  if (BRILLO_QUIETO) return;
  var b = ev.target && ev.target.closest ? ev.target.closest("button") : null;
  if (!b || b.disabled || b.hasAttribute("data-sin-brillo")) return;
  var r = b.getBoundingClientRect(); if (r.width < 8 || r.height < 8) return;
  var fx = document.createElement("span"), cs = getComputedStyle(b);
  fx.className = "brillo-fx"; fx.setAttribute("aria-hidden", "true");
  fx.style.cssText = "left:" + r.left + "px;top:" + r.top + "px;width:" + r.width + "px;height:" + r.height + "px;border-radius:" + cs.borderRadius;
  fx.appendChild(document.createElement("i"));
  (b.closest("dialog[open]") || document.body).appendChild(fx);
  setTimeout(function () { fx.remove(); }, 700);
}, true);
function toast(msg, err) { if (err) { notice(msg, "err"); return; } var t = $("toast"); t.textContent = msg; t.classList.toggle("err", !!err); t.classList.add("show"); clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove("show"); }, err ? 4000 : 2200); }
// Cuando la base no responde (Sentry, 13/12 a las 19:11: tres minutos con «canceling statement due to statement timeout» y
// «Could not query the database for the schema cache. Retrying.», en inglés y sin decir qué hacer), el aviso va en castellano.
// errCrudo es el texto con el que la tablet decide qué hacer (¿se cortó la red?, ¿es el aviso de la laptop?): deja «Failed to
// fetch» y la página de error tal como llegan. errMsg es lo que se muestra (auditoría 31/12: con el aviso en castellano en esas
// decisiones, la máquina, los juegos y el paso a la laptop dejaban de notar el corte, y lo anotado sin internet se descartaba).
function errCrudo(e) {
  var m = (e && (e.message || e.error_description)) || String(e), c = e && e.code ? String(e.code) : "";
  if (c === "57014" || /statement timeout/i.test(m)) return "La base tardó demasiado en responder. Espera unos segundos y vuelve a intentar.";
  if (/^PGRST00[0-3]$/.test(c) || /schema cache/i.test(m)) return "La base no responde en este momento. Espera unos segundos y vuelve a intentar.";
  return m;
}
function errMsg(e) {
  var m = errCrudo(e);
  // (auditoría 31/12) Con el servidor caído llegaba la página de error entera de Cloudflare (522) o «TypeError: Failed to fetch»
  if (/<!DOCTYPE|<html/i.test(m)) { var n = /Error code (\d{3})|\|\s*(\d{3}):/i.exec(m); return "El servidor no responde" + (n ? " (error " + (n[1] || n[2]) + ")" : "") + ". Espera unos segundos y vuelve a intentar."; }
  if (/Failed to fetch|NetworkError|Load failed|Network request failed/i.test(m)) return "Sin conexión con el servidor. Revisa el wifi de la tablet, espera unos segundos y vuelve a intentar.";
  if (/TimeoutError|Tiempo de espera agotado/i.test(m)) return "El servidor tardó demasiado en responder. Espera unos segundos y vuelve a intentar.";
  return m;
}
// Por qué no respondió el servidor, con el texto original (auditoría 31/12): «red» la tablet no llegó (su wifi o el internet del
// local), «caido» el servidor respondió con un error suyo (5xx, statement timeout, schema cache), «lento» se cortó la espera.
function causaCaida(e) {
  var m = String((e && (e.message || e.error_description)) || e || ""), c = e && e.code ? String(e.code) : "";
  if (/TimeoutError|Tiempo de espera agotado/i.test(m)) return "lento";
  if (/Failed to fetch|NetworkError|Load failed|Network request failed|fetch failed/i.test(m)) return "red";
  if (/<!DOCTYPE|<html/i.test(m) || c === "57014" || /^PGRST00[0-3]$/.test(c) || /statement timeout|schema cache|Service Unavailable|Bad Gateway|Gateway Time-?out/i.test(m)) return "caido";
  return "";
}
// ¿La base no respondió? (tardó demasiado, se está reiniciando o no contesta): no se guardó nada y se puede volver a intentar
function baseCaida(e) {
  var m = (e && (e.message || e.error_description)) || String(e || ""), c = e && e.code ? String(e.code) : "";
  return c === "57014" || /^PGRST00[0-3]$/.test(c) || /statement timeout|schema cache|Service Unavailable|Bad Gateway|Gateway Time-?out/i.test(m);
}
function fail(e) { console.error(e); toast(errMsg(e), true); if (/PIN incorrecto/.test(errMsg(e))) lock(); }

if (!C.SUPABASE_URL || !C.SUPABASE_ANON_KEY) { show("noconfig", true); throw new Error("Falta configurar Supabase en config.js"); }
// Las preguntas que se repiten solas (mesas, pedido abierto, WhatsApp, Mi perfil, carta…) se cortan si en 12 s no volvió nada:
// la base corta a los 8 s, así que después ya no llega nada útil. El 16/12 en la cena quedaban colgadas hasta 2 minutos y
// cada tablet mandaba otra encima; se juntaron decenas y la base no pudo salir de la saturación (el sistema colapsó de 9:20 a
// 12:30 de la noche; Edgar, 17/12). Lo que hace la gente (abrir, enviar, cobrar) nunca se corta: pudo haberse guardado
// aunque la respuesta tarde.
var POLL_TOPE_MS = 12000;
var POLL_RUTAS = /\/rest\/v1\/(rpc\/(pos_state|pos_order|wa_pending|mis_estado|pos_meta|pos_carnets|pos_notas|pos_top_dishes|menu_promos|pos_announcements)|categories|dishes)(\?|$)/;
function fetchConTope(url, opts) {
  var u = String((url && url.url) || url);
  // La sesión del equipo no se borra porque el servidor esté caído: la librería de la sesión solo reintenta 502, 503 y 504, y
  // con un 500 o los 52x de Cloudflare borraba la sesión y la tablet volvía a pedir la cuenta de sala (auditoría 30/12)
  if (/\/auth\/v1\//.test(u)) return fetch(url, opts).then(function (r) {
    return r.status >= 500 && r.status !== 502 && r.status !== 503 && r.status !== 504
      ? new Response(r.body, { status: 503, statusText: "Service Unavailable", headers: r.headers }) : r;
  });
  if (!POLL_RUTAS.test(u) || typeof AbortController === "undefined") return fetch(url, opts);
  var ctl = new AbortController(), o = Object.assign({}, opts || {}), t = setTimeout(function () {
    // Con su propio nombre, para no confundirlo con algo que se cancela a propósito: el modo sin internet lo cuenta como caída
    try { ctl.abort(new DOMException("Tiempo de espera agotado", "TimeoutError")); } catch (e) { ctl.abort(); }
  }, POLL_TOPE_MS);
  if (o.signal) { if (o.signal.aborted) ctl.abort(); else o.signal.addEventListener("abort", function () { ctl.abort(); }); }
  o.signal = ctl.signal;
  return fetch(url, o).then(function (r) { clearTimeout(t); return r; }, function (e) { clearTimeout(t); throw e; });
}
var sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, { global: { fetch: fetchConTope } });
function q(p) { var t0 = Date.now(); return p.then(function (r) { basePausaVer(r, Date.now() - t0); if (r.error) { baseSentry(r); throw r.error; } return r.data; }); }
// Si la base está caída o saturada (respondió 500 o más, no contestó en 12 s o contestó pero tardó más de 3 s), lo que se
// pregunta solo cada pocos segundos (mesas, pedido abierto, atención, WhatsApp, Mi perfil, carta) espera antes de volver a
// preguntar: 5 s, 10, 20, 40 y hasta 60 s (si solo está lenta, hasta 20 s). Lo que toca la gente (abrir, enviar, cobrar) sale
// siempre. Sin wifi no cambia nada (eso lo maneja el modo sin internet). (Sentry, domingo 13/12 a las 19:11: la base se saturó
// 3 minutos en plena cena y cada tablet seguía preguntando cada 5 s, lo que la llenaba más.) Desde el colapso del 16/12: una
// respuesta buena suelta la pausa, pero la espera baja de a poco (si la base vuelve a fallar enseguida, espera más y no menos).
var BASE_PAUSA = { hasta: 0, paso: 0 }, BASE_LENTA_MS = 3000;
function basePausa() { return Date.now() < BASE_PAUSA.hasta; }
function basePausaVer(r, ms) {
  var st = Number(r && r.status) || 0, e = r && r.error, c = String((e && e.code) || ""), m = String((e && e.message) || ""), ahora = Date.now();
  if (e && (st >= 500 || c === "57014" || /^PGRST00[0-3]$/.test(c) || (st === 0 && /AbortError|TimeoutError/i.test(m)))) {
    BASE_PAUSA.paso = Math.min(60000, BASE_PAUSA.paso ? BASE_PAUSA.paso * 2 : 5000); BASE_PAUSA.hasta = ahora + BASE_PAUSA.paso;
  } else if (st > 0 && ms > BASE_LENTA_MS) {
    BASE_PAUSA.paso = Math.min(20000, Math.max(5000, BASE_PAUSA.paso)); BASE_PAUSA.hasta = Math.max(BASE_PAUSA.hasta, ahora + BASE_PAUSA.paso);
  } else if (st > 0) {
    var mitad = Math.round(BASE_PAUSA.paso / 2); BASE_PAUSA.hasta = 0; BASE_PAUSA.paso = mitad >= 5000 ? mitad : 0;
  }
}
// Cuando la base responde con un error suyo (500 o más: se cayó, tardó demasiado o se está reiniciando) se avisa a Sentry
// aunque la tablet no muestre nada; una vez cada 10 minutos por tipo de error. Solo va el número y el código, nunca el mensaje
// (podría traer nombres). La función que falló queda en el rastro del aviso (revisión de Sentry del 14/12).
var BASE_SENTRY = {};
function baseSentry(r) {
  try {
    var st = Number(r && r.status) || 0, c = String((r.error && r.error.code) || "");
    if (st < 500 || !window.Sentry || !window.Sentry.captureMessage) return;
    var k = st + " " + c, now = Date.now(); if (BASE_SENTRY[k] && now - BASE_SENTRY[k] < 600e3) return;
    BASE_SENTRY[k] = now;
    window.Sentry.captureMessage("La base respondió con error " + st + (c ? " (" + c + ")" : ""), "error");
  } catch (e) { /* sin monitoreo: sigue igual */ }
}
// Consultas que se repiten solas (estado, pedido abierto, WhatsApp, misiones): una a la vez. Una que no vuelve en 20 s
// (la base corta a los 8 s; lo demás sería la red colgada) ya no frena a las siguientes (día de mucha venta, Parte 1).
var PIDE_MAX_MS = 20000;
function pideEnCamino(m) { return !!(m && m.vuela && Date.now() - (m.desde || 0) < PIDE_MAX_MS); }

// Punto jurídico y punto natural (Edgar, 12/12): uno por cada punto de venta, con su propio cierre de lote. Débito y crédito
// ya no se ofrecen, pero lo cobrado antes con ellos se sigue viendo con su nombre (METODOS_VIEJOS).
var METHODS = [
  ["efectivo_usd", "Efectivo $", "REF"], ["efectivo_bs", "Efectivo Bs", "BS"], ["pago_movil", "Pago móvil", "BS"],
  ["punto_juridico", "Punto jurídico", "BS"], ["punto_natural", "Punto natural", "BS"], ["zelle", "Zelle", "REF"],
  ["binance", "Binance", "REF"], ["paypal", "PayPal", "REF"]];
var METODOS_VIEJOS = [["punto_debito", "Punto débito", "BS"], ["punto_credito", "Punto crédito", "BS"]];
var MNAME = {}; METHODS.concat(METODOS_VIEJOS).forEach(function (m) { MNAME[m[0]] = m[1]; });
// Logos: Zelle, Binance y PayPal de Simple Icons (CC0; las marcas son de sus dueños); los demás son iconos propios.
var LOGO = {"efectivo_usd": "<svg viewBox=\"0 0 32 32\" aria-hidden=\"true\"><rect width=\"32\" height=\"32\" rx=\"8\" fill=\"#15803d\"/><rect x=\"4.5\" y=\"9\" width=\"23\" height=\"14\" rx=\"2\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2\"/><text x=\"16\" y=\"19.8\" text-anchor=\"middle\" font-family=\"system-ui,sans-serif\" font-size=\"9.5\" font-weight=\"800\" fill=\"#fff\">$</text></svg>", "efectivo_bs": "<svg viewBox=\"0 0 32 32\" aria-hidden=\"true\"><rect width=\"32\" height=\"32\" rx=\"8\" fill=\"#166534\"/><rect x=\"4.5\" y=\"9\" width=\"23\" height=\"14\" rx=\"2\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2\"/><text x=\"16\" y=\"19.8\" text-anchor=\"middle\" font-family=\"system-ui,sans-serif\" font-size=\"7.5\" font-weight=\"800\" fill=\"#fff\">Bs</text></svg>", "pago_movil": "<svg viewBox=\"0 0 32 32\" aria-hidden=\"true\"><rect width=\"32\" height=\"32\" rx=\"8\" fill=\"#0f766e\"/><rect x=\"10.5\" y=\"5.5\" width=\"11\" height=\"21\" rx=\"2.5\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2\"/><circle cx=\"16\" cy=\"22.5\" r=\"1.3\" fill=\"#fff\"/><path d=\"M14 10.5h4.5M16.2 8.5l2.3 2-2.3 2\" fill=\"none\" stroke=\"#fff\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M18 16.5h-4.5M15.8 14.5l-2.3 2 2.3 2\" fill=\"none\" stroke=\"#fff\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>", "punto_debito": "<svg viewBox=\"0 0 32 32\" aria-hidden=\"true\"><rect width=\"32\" height=\"32\" rx=\"8\" fill=\"#1d4ed8\"/><rect x=\"5\" y=\"9\" width=\"22\" height=\"15\" rx=\"2.5\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2\"/><path d=\"M5 13.5h22\" stroke=\"#fff\" stroke-width=\"2.6\"/><text x=\"16\" y=\"21.6\" text-anchor=\"middle\" font-family=\"system-ui,sans-serif\" font-size=\"6.2\" font-weight=\"800\" fill=\"#fff\">DÉB</text></svg>", "punto_credito": "<svg viewBox=\"0 0 32 32\" aria-hidden=\"true\"><rect width=\"32\" height=\"32\" rx=\"8\" fill=\"#7c3aed\"/><rect x=\"5\" y=\"9\" width=\"22\" height=\"15\" rx=\"2.5\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2\"/><path d=\"M5 13.5h22\" stroke=\"#fff\" stroke-width=\"2.6\"/><text x=\"16\" y=\"21.6\" text-anchor=\"middle\" font-family=\"system-ui,sans-serif\" font-size=\"6.2\" font-weight=\"800\" fill=\"#fff\">CRÉ</text></svg>", "zelle": "<svg viewBox=\"0 0 32 32\" aria-hidden=\"true\"><rect width=\"32\" height=\"32\" rx=\"8\" fill=\"#6d1ed4\"/><g transform=\"translate(6 6) scale(.8333)\"><path fill=\"#fff\" d=\"M13.559 24h-2.841a.483.483 0 0 1-.483-.483v-2.765H5.638a.667.667 0 0 1-.666-.666v-2.234a.67.67 0 0 1 .142-.412l8.139-10.382h-7.25a.667.667 0 0 1-.667-.667V3.914c0-.367.299-.666.666-.666h4.23V.483c0-.266.217-.483.483-.483h2.841c.266 0 .483.217.483.483v2.765h4.323c.367 0 .666.299.666.666v2.137a.67.67 0 0 1-.141.41l-8.19 10.481h7.665c.367 0 .666.299.666.666v2.477a.667.667 0 0 1-.666.667h-4.32v2.765a.483.483 0 0 1-.483.483Z\"/></g></svg>", "binance": "<svg viewBox=\"0 0 32 32\" aria-hidden=\"true\"><rect width=\"32\" height=\"32\" rx=\"8\" fill=\"#181a20\"/><g transform=\"translate(6 6) scale(.8333)\"><path fill=\"#f0b90b\" d=\"M16.624 13.9202l2.7175 2.7154-7.353 7.353-7.353-7.352 2.7175-2.7164 4.6355 4.6595 4.6356-4.6595zm4.6366-4.6366L24 12l-2.7154 2.7164L18.5682 12l2.6924-2.7164zm-9.272.001l2.7163 2.6914-2.7164 2.7174v-.001L9.2721 12l2.7164-2.7154zm-9.2722-.001L5.4088 12l-2.6914 2.6924L0 12l2.7164-2.7164zM11.9885.0115l7.353 7.329-2.7174 2.7154-4.6356-4.6356-4.6355 4.6595-2.7174-2.7154 7.353-7.353z\"/></g></svg>", "paypal": "<svg viewBox=\"0 0 32 32\" aria-hidden=\"true\"><rect width=\"32\" height=\"32\" rx=\"8\" fill=\"#003087\"/><g transform=\"translate(6 6) scale(.8333)\"><path fill=\"#fff\" d=\"M7.016 19.198h-4.2a.562.562 0 0 1-.555-.65L5.093.584A.692.692 0 0 1 5.776 0h7.222c3.417 0 5.904 2.488 5.846 5.5-.006.25-.027.5-.066.747A6.794 6.794 0 0 1 12.071 12H8.743a.69.69 0 0 0-.682.583l-.325 2.056-.013.083-.692 4.39-.015.087zM19.79 6.142c-.01.087-.01.175-.023.261a7.76 7.76 0 0 1-7.695 6.598H9.007l-.283 1.795-.013.083-.692 4.39-.134.843-.014.088H6.86l-.497 3.15a.562.562 0 0 0 .555.65h3.612c.34 0 .63-.249.683-.585l.952-6.031a.692.692 0 0 1 .683-.584h2.126a6.793 6.793 0 0 0 6.707-5.752c.306-1.95-.466-3.744-1.89-4.906z\"/></g></svg>"};
LOGO.cuenta = '<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#9a3412"/><circle cx="16" cy="12" r="4.5" fill="none" stroke="#fff" stroke-width="2"/><path d="M8 25c1.3-4.3 4.4-6.5 8-6.5s6.7 2.2 8 6.5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>';
LOGO.propina = '<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#be185d"/><path d="M16 24s-7-4.3-7-9.2A3.8 3.8 0 0 1 16 12a3.8 3.8 0 0 1 7 2.8C23 19.7 16 24 16 24z" fill="#fff"/></svg>';
var MCUENTA = ["cuenta", "A cuenta (empleado)", "REF"], MYUMMY = ["yummy", "Yummy", "REF"];
function minfo(k) { return k === "cuenta" ? MCUENTA : k === "yummy" ? MYUMMY : METHODS.concat(METODOS_VIEJOS).find(function (x) { return x[0] === k; }); }
// Pedido de Yummy (delivery de Yummy): se cobra con Yummy y no pide datos del cliente
function esYummy(d) { return !!d && d.channel === "yummy"; }
// Yummy: una bolsa de delivery (icono propio, no es el logo de Yummy)
LOGO.yummy = '<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#a21caf"/><path d="M9 13h14l-1.4 11.5H10.4z" fill="#fff"/><path d="M12.5 13v-2.2a3.5 3.5 0 0 1 7 0V13" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>';
LOGO.punto_juridico = '<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#1d4ed8"/><rect x="5" y="9" width="22" height="15" rx="2.5" fill="none" stroke="#fff" stroke-width="2"/><path d="M5 13.5h22" stroke="#fff" stroke-width="2.6"/><text x="16" y="21.6" text-anchor="middle" font-family="system-ui,sans-serif" font-size="6.2" font-weight="800" fill="#fff">JUR</text></svg>';
LOGO.punto_natural = '<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#0e7490"/><rect x="5" y="9" width="22" height="15" rx="2.5" fill="none" stroke="#fff" stroke-width="2"/><path d="M5 13.5h22" stroke="#fff" stroke-width="2.6"/><text x="16" y="21.6" text-anchor="middle" font-family="system-ui,sans-serif" font-size="6.2" font-weight="800" fill="#fff">NAT</text></svg>';
function logo(k) { return '<span class="logo">' + (LOGO[k] || "") + "</span>"; }
var AREAS = ["Feria", "Tokio", "Edo"];
var IC = {
  send: '<path d="M4 12 20 4l-4 16-4-7-8-1z"/><path d="m12 13 8-9"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  cash: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9v.01M18 15v.01"/>',
  percent: '<path d="M19 5 5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
  move: '<path d="M7 7h11l-3-3M17 17H6l3 3"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  box: '<path d="M4 7h16v13H4zM2 4h20v3H2zM10 11h4"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  dots: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.6-5.5 6.5-5.5s5.5 2 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.6c2.4.2 4.2 2 5 4.9"/>'
};
function icon(n) { return '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC[n] + "</svg>"; }
function label(id, n, text) { $(id).innerHTML = icon(n) + "<span>" + esc(text) + "</span>"; }
var AV = ["#e5206b", "#2563c4", "#22784a", "#a85a00", "#7c3aed", "#0f766e", "#b3261e", "#4b5563"];
function avatar(name, id) { var t = String(name || "?").trim(); return '<span class="avatar" style="background:' + AV[(Number(id) || t.length) % AV.length] + '">' + esc(t.charAt(0).toUpperCase()) + "</span>"; }
label("precuenta", "receipt", "Precuenta"); label("pay", "cash", "Cobrar"); label("discount", "percent", "Descuento");
label("move", "move", "Mover"); label("cancel", "x", "Anular pedido"); label("back", "back", "Mesas"); label("btnCaja", "box", "Caja");

var U = null;              // { id, name, pin } persona que está usando el dispositivo
var ST = null;             // estado de sala (pos_state)
var MENU = { cats: [], dishes: [] };
var cur = { area: null, order: null, data: null, cart: [], cat: null };
try { cur.area = localStorage.getItem("pos-area") || "Tokio"; } catch (e) { cur.area = "Tokio"; }

// ---------------------------------------------------------------- Actualización automática
// Cada 5 minutos (y al volver a la pantalla) se compara la versión de los programas (los ?v= de pos.html) con la del
// servidor. Si hay una nueva, avisa y se recarga sola en un momento libre: en la pantalla del PIN tras 10 s sin tocarla,
// o en el mapa de mesas sin platos por enviar y 2 minutos sin tocarla. Nunca con una ventana abierta ni escribiendo.
var ACT = { nueva: false, toque: Date.now(), actual: "" };
function actFirma(html) { return (String(html).match(/(?:pos(?:-[a-z]+)?|reporte-cierre|monitoreo|juegos|shibu|tienda|logros|drops)\.(?:js|css)\?v=[0-9a-f]+/g) || []).sort().join(","); }
ACT.actual = actFirma(document.documentElement.innerHTML);
function actRevisar() {
  if (ACT.nueva || !ACT.actual) return Promise.resolve();
  return fetch(location.pathname + "?act=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) {
    var f = actFirma(t);
    if (f && f !== ACT.actual) { ACT.nueva = true; actAviso(); }
  }).catch(function () { /* sin red: se revisa en la próxima vuelta */ });
}
function actVisible(id) { var e = document.getElementById(id); return !!e && !e.classList.contains("hidden"); }
function actLibre() {
  if (document.querySelector("dialog[open]")) return false;
  var a = document.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return false;
  var quieto = Date.now() - ACT.toque;
  if (actVisible("pin")) return quieto > 10000;
  return actVisible("tablesView") && !(cur && cur.cart && cur.cart.length) && quieto > 120000;
}
function actRecargar() { location.replace(location.pathname + "?act=" + Date.now() + location.hash); }
function actQuizas() { if (ACT.nueva && actLibre()) actRecargar(); }
function actAviso() {
  if (document.getElementById("actAviso")) return;
  var el = document.createElement("div"); el.id = "actAviso"; el.className = "act-aviso"; el.setAttribute("role", "status");
  el.innerHTML = '<span>Hay una versión nueva del sistema: se actualiza sola en un momento libre.</span> <button type="button">Actualizar ahora</button>';
  el.querySelector("button").addEventListener("click", function () {
    if (cur && cur.cart && cur.cart.length) { toast("Primero envía o quita los platos que faltan por enviar"); return; }
    actRecargar();
  });
  document.body.appendChild(el);
}
["pointerdown", "keydown", "touchstart"].forEach(function (ev) { document.addEventListener(ev, function () { ACT.toque = Date.now(); }, { capture: true, passive: true }); });
document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") actRevisar(); });
setTimeout(actRevisar, 60000); setInterval(actRevisar, 5 * 60000); setInterval(actQuizas, 15000);


// ---------------------------------------------------------------- Sin internet al recargar (auditoría 31/12)
// Desde la página de internet, sin conexión, al recargar salía la página de error de Chrome y ya no se llegaba a «Seguir por la
// laptop». pos-sw.js guarda la caja para abrirla sin conexión: la página siempre de la red si contesta (5 s) y, si no, la última
// copia. Solo en https (la página de internet); la copia de la laptop es http y no lo usa. Solo atiende la caja («./pos…»).
if ("serviceWorker" in navigator && (location.protocol === "https:" || window.SW_PRUEBA)) {
  window.addEventListener("load", function () { navigator.serviceWorker.register("pos-sw.js", { scope: "./pos" }).catch(function () { /* sin él, todo sigue igual */ }); });
}
