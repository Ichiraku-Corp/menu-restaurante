/* Pantalla de cocina: muestra cada comanda enviada con su tiempo; un toque en un plato lo marca listo
   (la mesera lo ve en su tablet) y así se mide el tiempo real de cada plato. */
(function () {
  "use strict";
  var C = window.MENU_CONFIG || {}, $ = function (id) { return document.getElementById(id); };
  if (!C.SUPABASE_URL) { document.body.textContent = "Falta configurar Supabase en config.js."; return; }
  var sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY);
  var WARN_MIN = 10, BAD_MIN = 20, POLL_MS = 4000;
  var data = null, skew = 0, known = {}, first = true, timer = null, soundOn = false, audio = null;
  // Estación de esta pantalla (vacío = todas); se guarda en este equipo
  // SAVED es la que eligió esta pantalla: si la apagan un rato se ven todas, y al volver a encenderla regresa a ella
  var STATION = 0, SAVED = 0, seq = 0, applied = 0;
  try { SAVED = STATION = Number(localStorage.getItem("comandas-estacion")) || 0; } catch (e) { /* sin almacenamiento: todas */ }
  function setStation(id) {
    demoras = null;   // las tarjetas de la otra estación que ya estaban en rojo no suenan al cambiar
    STATION = SAVED = id || 0; known = {}; first = true;
    try { if (STATION) localStorage.setItem("comandas-estacion", String(STATION)); else localStorage.removeItem("comandas-estacion"); } catch (e) { /* sigue igual */ }
    load();
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function q(p) { return p.then(function (r) { pausaVer(r); if (r.error) { baseSentry(r); throw r.error; } return r.data; }); }
  // La base caída o saturada (500 o más, o no contestó a tiempo): se vuelve a preguntar a los 5 s, 10, 20, 40 y hasta 60 s;
  // la primera respuesta buena lo deja como antes (Sentry, 13/12: preguntar cada pocos segundos la llenaba más)
  var pausa = { hasta: 0, paso: 0 };
  function pausaVer(r) {
    var st = Number(r && r.status) || 0, c = String((r && r.error && r.error.code) || "");
    if (r && r.error && (st >= 500 || c === "57014" || /^PGRST00[0-3]$/.test(c))) { pausa.paso = Math.min(60000, pausa.paso ? pausa.paso * 2 : 5000); pausa.hasta = Date.now() + pausa.paso; }
    else if (st > 0) { pausa.paso = 0; pausa.hasta = 0; }
  }
  // La base respondió con un error suyo (500 o más): se avisa a Sentry una vez cada 10 min, solo con el número y el código
  var baseVisto = {};
  function baseSentry(r) {
    try {
      var st = Number(r && r.status) || 0, c = String((r.error && r.error.code) || ""), k = st + " " + c;
      if (st < 500 || !window.Sentry || !window.Sentry.captureMessage || (baseVisto[k] && Date.now() - baseVisto[k] < 600e3)) return;
      baseVisto[k] = Date.now(); window.Sentry.captureMessage("La base respondió con error " + st + (c ? " (" + c + ")" : ""), "error");
    } catch (e) { /* sin monitoreo: sigue igual */ }
  }
  function fmtQ(n) { n = Number(n); return n % 1 ? String(n).replace(".", ",") : String(n); }
  function elapsed(t) { return Math.max(0, Math.floor((Date.now() + skew - new Date(t).getTime()) / 1000)); }
  function mmss(s) { var m = Math.floor(s / 60); return (m >= 60 ? Math.floor(m / 60) + "h " + String(m % 60).padStart(2, "0") : m) + ":" + String(s % 60).padStart(2, "0"); }

  // ---------------------------------------------------------------- Entrar
  sb.auth.onAuthStateChange(function (_e, session) {
    $("login").classList.toggle("hidden", !!session); $("app").classList.toggle("hidden", !session);
    if (session && !timer) { load(); timer = setInterval(function () { if (Date.now() >= pausa.hasta) load(); }, POLL_MS); setInterval(tick, 1000); }
  });
  $("login").addEventListener("submit", function (e) {
    e.preventDefault(); $("loginErr").textContent = "";
    sb.auth.signInWithPassword({ email: $("email").value, password: $("password").value })
      .then(function (r) { if (r.error) $("loginErr").textContent = errorAlEntrar(r.error, "entrar"); });
  });
  // Error al entrar, en español (contraseña incorrecta, demasiados intentos, sin conexión): el texto original de Supabase
  // va solo al registro de errores
  function errorAlEntrar(e, que) {
    var m = String((e && e.message) || e || ""), st = e && e.status;
    try { if (window.Sentry && window.Sentry.captureMessage) window.Sentry.captureMessage("No se pudo " + que + ": " + m, "warning"); } catch (x) { /* sin registro */ }
    var t = st === 0 || (e && e.name === "AuthRetryableFetchError" && !st) || /failed to fetch|networkerror|load failed/i.test(m) ? "no hay conexión a internet. Revisa el wifi y vuelve a intentarlo."
      : st === 429 || /rate limit|too many/i.test(m) ? "demasiados intentos. Espera unos minutos y vuelve a intentarlo."
      : (e && e.code === "invalid_credentials") || /invalid login credentials/i.test(m) ? "el correo o la contraseña no son correctos." : "";
    return t ? "No se pudo " + que + ": " + t : "No se pudo " + que + ". Vuelve a intentarlo en un momento.";
  }

  // ---------------------------------------------------------------- Datos
  function load() {
    var st = STATION, my = ++seq;
    return q(sb.rpc("pos_kitchen", st ? { p_station: st } : {})).then(function (d) {
      if (st !== STATION || my < applied) return;   // cambió de estación, o llegó tarde (después de otra lectura o de un toque)
      applied = my;
      var has = function (id) { return (d.stations || []).some(function (s) { return s.id === id; }); };
      // La estación de esta pantalla se apagó (o se borró): se ven todas, sin olvidarla; al volver, regresa a ella
      if (st && !has(st)) { STATION = 0; known = {}; first = true; load(); return; }
      if (!st && SAVED && has(SAVED)) { STATION = SAVED; known = {}; first = true; load(); return; }
      $("net").classList.add("hidden");
      skew = new Date(d.now).getTime() - Date.now();
      var fresh = (d.orders || []).some(function (o) { return o.items.some(function (i) { return !known[i.id]; }); });
      (d.orders || []).forEach(function (o) { o.items.forEach(function (i) { known[i.id] = true; }); });
      if (fresh && !first) beep();
      first = false; data = d; draw();
    }).catch(function (e) {
      $("net").classList.remove("hidden");
      $("net").textContent = /autorizado/.test(e.message || "") ? "Esta cuenta no puede ver la cocina: entra con la cuenta de sala." : "Sin conexión: reintentando…";
    });
  }
  function drawStations() {
    var list = (data && data.stations) || [], el = $("stations"), cur = list.find(function (s) { return s.id === STATION; });
    el.classList.toggle("hidden", !list.length);
    // Sin estación elegida se ve toda la cocina (Edgar, 29/12: «Cocina» y «Barra», para no confundir las pantallas)
    $("stName").textContent = cur ? " · " + cur.name : SAVED ? " · Cocina (su estación está apagada)" : list.length ? " · Cocina" : "";
    // «Cocina» no lleva lo de la barra (postres y bebidas de afuera): se suma lo que cada estación pone en «Cocina»
    var all = list.reduce(function (t, s) { return t + Number((s.todas != null ? s.todas : s.pending) || 0); }, 0);
    el.innerHTML = list.length ? '<button type="button" data-st="0"' + (STATION ? "" : ' class="on"') + ">Cocina<b>" + all + "</b></button>" + list.map(function (s) {
      return '<button type="button" data-st="' + s.id + '"' + (s.id === STATION ? ' class="on"' : "") + ">" + esc(s.name) + "<b>" + Number(s.pending || 0) + "</b></button>";
    }).join("") : "";
  }
  function draw() {
    drawStations();
    var orders = (data && data.orders) || [];
    // Una tarjeta por envío: lo que una mesa agrega después sale aparte, marcado «+ AGREGADO» y con su propia hora (auditoría
    // 30/11, S4: antes se sumaba al final de la comanda vieja, con el reloj de la primera)
    $("board").innerHTML = orders.length ? orders.map(function (o) {
      var t0 = o.sent || o.first_sent, s = elapsed(t0), m = s / 60, cls = m >= BAD_MIN ? " bad" : m >= WARN_MIN ? " warn" : "";
      return '<section class="card' + cls + (o.added ? " agregado" : "") + '" data-order="' + o.id + '"><div class="head"><b>' + esc(o.label) +
        // (Feria, 14/12: el número que tiene el cliente, para llevarle el plato)
        (o.feria_num ? ' <span class="fnum">N.º ' + Number(o.feria_num) + "</span>" : "") +
        (o.added ? ' <span class="agr">+ AGREGADO</span>' : "") + '</b><span class="t" data-since="' + esc(t0) + '">' + mmss(s) + "</span></div>" +
        // (Feria: sin la «Orden #», que se confundía con el número del cliente: Edgar, 19/12)
        '<div class="sub">' + [o.feria_num ? "" : "#" + esc(o.day_number || ""), o.waiter ? esc(o.waiter) : ""].filter(Boolean).join(" · ") + "</div>" +
        (function () {
          // Los extras (proteína, huevo…) van dentro de su plato; si el plato ya salió antes, el extra va solo y dice para cuál es
          var ids = {}, kids = {};
          o.items.forEach(function (i) { ids[i.id] = i; });
          o.items.forEach(function (i) { if (i.extra_de && ids[i.extra_de]) (kids[i.extra_de] = kids[i.extra_de] || []).push(i); });
          return o.items.filter(function (i) { return !(i.extra_de && ids[i.extra_de]); }).map(function (i) {
            return '<button type="button" class="item" data-item="' + i.id + '" title="Tocar cuando esté listo"><span class="q">' + fmtQ(i.qty) + '</span><span><span class="n">' + esc(i.name) + "</span>" +
              (i.variant || i.option ? '<span class="v">' + esc([i.variant, i.option].filter(Boolean).join(" · ")) + "</span>" : "") +
              (i.extra_de && i.para ? '<span class="para">para ' + esc(i.para) + "</span>" : "") +
              (kids[i.id] || []).map(function (k) {
                return '<span class="x">+ ' + (Number(k.qty) !== Number(i.qty) ? fmtQ(k.qty) + " " : "") + esc(k.name) + (k.notes ? " · " + esc(k.notes) : "") + "</span>";
              }).join("") +
              (i.notes ? '<span class="note">' + esc(i.notes) + "</span>" : "") + "</span></button>";
          }).join("");
        })() +
        (o.others && Object.keys(o.others).length ? '<div class="others">También lleva: ' + Object.keys(o.others).map(function (k) { return esc(k) + " <b>" + Number(o.others[k]) + "</b>"; }).join(" · ") + "</div>" : "") +
        (o.pack && o.pack.length ? '<div class="others pack">Empacar: ' + o.pack.map(esc).join(" · ") + "</div>" : "") +
        (o.items.length > 1 ? '<button type="button" class="allready" data-all="' + o.id + '">Todo listo ✓</button>' : "") + "</section>";
    }).join("") : '<div class="vacia"><img src="assets/shibu/pequeno-06-pulgar-arriba.webp" alt="" width="310" height="560">' +
      "<p><b>¡Cocina al día!</b>No hay comandas pendientes. Las nuevas salen aquí apenas las envíen desde la sala.</p></div>";
    var t = (data && data.today) || {};
    $("stats").textContent = (t.count ? "Hoy: " + t.count + (Number(t.count) === 1 ? " plato" : " platos") + " · promedio " + String(t.avg).replace(".", ",") + " min" : "Hoy: sin platos listos todavía") +
      (orders.length ? " · " + orders.length + " comanda" + (orders.length === 1 ? "" : "s") + " en cola" : "");
    var rec = (data && data.recent) || [];
    $("recent").innerHTML = rec.length ? "Listos: " + rec.map(function (r) {
      return '<button type="button" data-undo="' + r.id + '" title="Tocar para deshacer">' + fmtQ(r.qty) + " " + esc(r.name) + " · " + esc(r.label) + " · " + String(r.minutes).replace(".", ",") + " min ↺</button>";
    }).join("") : "";
  }
  function tick() {
    $("clock").textContent = new Date(Date.now() + skew).toLocaleTimeString("es-VE", { hour: "2-digit", minute: "2-digit" });
    document.querySelectorAll("[data-since]").forEach(function (el) {
      var s = elapsed(el.dataset.since), m = s / 60, card = el.closest(".card");
      el.textContent = mmss(s);
      card.classList.toggle("warn", m >= WARN_MIN && m < BAD_MIN); card.classList.toggle("bad", m >= BAD_MIN);
    });
    avisaDemoras();
  }
  // Una comanda que pasa a rojo (20 min) suena una vez, con dos golpes graves distintos de «llegó comanda» (paleta del 5/12,
  // «demora»). Las que ya estaban en rojo al abrir la pantalla o al cambiar de estación no suenan.
  var demoras = null;
  function avisaDemoras() {
    if (!data) return;
    var ahora = {}, nueva = false;
    document.querySelectorAll(".card.bad[data-order]").forEach(function (c) {
      var t = c.querySelector("[data-since]"), k = c.dataset.order + "|" + (t ? t.dataset.since : "");
      ahora[k] = 1; if (demoras && !demoras[k]) nueva = true;
    });
    demoras = ahora;
    if (nueva && soundOn && window.SON) SON.tocar("demora");
  }

  // ---------------------------------------------------------------- Marcar listo / deshacer
  function ready(ids, on) {
    // Se quita de la pantalla al instante; si falla, vuelve con la próxima lectura
    applied = ++seq;   // lo que se estaba leyendo antes del toque ya no vale (si no, el plato volvería un momento)
    if (on) ids.forEach(function (id) { var b = document.querySelector('[data-item="' + id + '"]'); if (b) b.remove(); });
    document.querySelectorAll(".card").forEach(function (c) { if (!c.querySelector(".item")) c.remove(); });
    return q(sb.rpc("pos_kitchen_ready", { p_items: ids, p_ready: on })).then(load).catch(function (e) { alert("No se pudo guardar: " + (e.message || e)); load(); });
  }
  $("board").addEventListener("click", function (e) {
    var it = e.target.closest("[data-item]"); if (it) { ready([Number(it.dataset.item)], true); return; }
    var all = e.target.closest("[data-all]");
    if (all) { var ids = Array.prototype.map.call(all.closest(".card").querySelectorAll("[data-item]"), function (b) { return Number(b.dataset.item); }); ready(ids, true); }
  });
  $("recent").addEventListener("click", function (e) { var b = e.target.closest("[data-undo]"); if (b) ready([Number(b.dataset.undo)], false); });
  $("stations").addEventListener("click", function (e) { var b = e.target.closest("[data-st]"); if (b) setStation(Number(b.dataset.st)); });

  // ---------------------------------------------------------------- Sonido y pantalla completa
  function beep() {
    if (!soundOn) return;
    // El sonido de la casa (pos-sonido.js, Edgar 5/12): dos golpes de madera y una campana, que se oyen sobre la cocina
    if (window.SON) {
      if (SON.tocar("comanda")) return;
      // El audio se durmió o se abrió antes del permiso: se despierta (con un toque previo el navegador lo deja) y suena
      var c = SON.abrir(); if (c && c.resume) { c.resume().then(function () { SON.tocar("comanda"); }, function () { /* sin sonido */ }); return; }
    }
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.22].forEach(function (d) { var o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 880; o.connect(g); g.connect(audio.destination);
        g.gain.setValueAtTime(0.25, audio.currentTime + d); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + d + 0.18); o.start(audio.currentTime + d); o.stop(audio.currentTime + d + 0.2); });
    } catch (e) { /* sin sonido */ }
  }
  // El toque que desbloquea el audio no apaga el sonido aunque caiga en el botón (el botón decía «Toca la pantalla…»)
  var toqueActiva = false;
  $("sound").addEventListener("click", function () {
    if (toqueActiva) { toqueActiva = false; vigilaAudio(); pintaSonido(); beep(); return; }
    soundOn = !soundOn; try { localStorage.setItem("comandas-sonido", soundOn ? "1" : ""); } catch (e) { /* sigue igual */ } this.classList.toggle("on", soundOn); this.textContent = soundOn ? "🔔 Sonido activo" : "🔔 Sonido"; if (soundOn) { vigilaAudio(); beep(); } });
  $("full").addEventListener("click", function () { if (document.fullscreenElement) document.exitFullscreen(); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen(); });

  // ---------------------------------------------------------------- Pantalla fija (tablet en la pared, sin nadie que la recargue)
  // Recuerda el sonido, no deja que la pantalla se apague y, si se publica una versión nueva, se recarga sola.
  // Si se recargó sola, el navegador puede no dejar sonar hasta el primer toque: el botón dice cuál es el caso
  // («Toca la pantalla para el sonido» mientras el audio está bloqueado) y cambia solo cuando el audio arranca.
  function sonando() { var c = window.SON ? SON.ctx() : audio; return !!c && c.state === "running"; }
  function pintaSonido() { if (soundOn) $("sound").textContent = sonando() ? "🔔 Sonido activo" : "🔔 Toca la pantalla para el sonido"; }
  // Cuando el audio arranca (o el sistema lo duerme), el botón se pinta solo
  var vigilado = null;
  function vigilaAudio() { var c = window.SON ? SON.abrir() : null; if (c && c !== vigilado) { vigilado = c; c.addEventListener("statechange", pintaSonido); } }
  try {
    if (localStorage.getItem("comandas-sonido") === "1") { soundOn = true; $("sound").classList.add("on"); vigilaAudio(); pintaSonido(); }
  } catch (e) { /* sin almacenamiento */ }
  // Antes que nada (captura en window, antes de que pos-sonido.js abra el audio): ¿este toque llega con el audio bloqueado?
  // Entonces, si cae en el botón, solo lo activa
  window.addEventListener("pointerdown", function () { toqueActiva = soundOn && !sonando(); }, true);
  document.addEventListener("click", function () { toqueActiva = false; });
  // El navegador no deja sonar hasta el primer toque: cualquier toque en la pantalla lo vuelve a activar
  document.addEventListener("pointerdown", function () {
    try { if (audio && audio.state === "suspended") audio.resume(); } catch (e) { /* nada */ }
    if (soundOn) { vigilaAudio(); pintaSonido(); }
  });
  function despierta() { try { if (navigator.wakeLock) navigator.wakeLock.request("screen").catch(function () { /* no se pudo: sigue igual */ }); } catch (e) { /* nada */ } }
  function firma(h) { return (String(h).match(/(?:comandas|monitoreo|pos-sonido)\.(?:js|css)\?v=[0-9a-f]+/g) || []).sort().join(","); }
  var FIRMA = firma(document.documentElement.innerHTML);
  function revisarVersion() {
    fetch(location.pathname + "?act=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (h) {
      var f = firma(h);
      if (f && FIRMA && f !== FIRMA) location.replace(location.pathname + "?act=" + Date.now() + location.hash);
    }).catch(function () { /* sin internet: se revisa en la próxima vuelta */ });
  }
  window.revisarVersion = revisarVersion;
  document.addEventListener("visibilitychange", function () { if (!document.hidden) { despierta(); revisarVersion(); } });
  setInterval(revisarVersion, 5 * 60e3);
  despierta();
})();
