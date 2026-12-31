/* Pantalla de pedidos para llevar (TV o tablet de cara al cliente): «Preparando» y «¡Listo! Pasa a retirar»
   con el número del pedido del día. Suena cuando un pedido queda listo; sale al entregarlo en la caja. */
(function () {
  "use strict";
  var C = window.MENU_CONFIG || {}, $ = function (id) { return document.getElementById(id); };
  if (!C.SUPABASE_URL) { document.body.textContent = "Falta configurar Supabase en config.js."; return; }
  // Como en las tablets de sala (pos-base.js, fetchConTope): la sesión de esta pantalla no se borra porque el servidor esté caído
  // (la librería solo reintenta 502, 503 y 504; con un 500 o los 52x de Cloudflare la borraba y la pantalla volvía a pedir la
  // cuenta de sala), y la consulta de cada vuelta se corta a los 12 s (la base corta a los 8 s; lo demás es la red colgada)
  var TOPE_MS = 12000;
  function fetchSeguro(url, opts) {
    var u = String((url && url.url) || url);
    if (/\/auth\/v1\//.test(u)) return fetch(url, opts).then(function (r) {
      return r.status >= 500 && r.status !== 502 && r.status !== 503 && r.status !== 504
        ? new Response(r.body, { status: 503, statusText: "Service Unavailable", headers: r.headers }) : r;
    });
    if (!/\/rest\/v1\/rpc\/pos_listos(\?|$)/.test(u) || typeof AbortController === "undefined") return fetch(url, opts);
    var ctl = new AbortController(), o = Object.assign({}, opts || {}), t = setTimeout(function () { ctl.abort(); }, TOPE_MS);
    if (o.signal) { if (o.signal.aborted) ctl.abort(); else o.signal.addEventListener("abort", function () { ctl.abort(); }); }
    o.signal = ctl.signal;
    return fetch(url, o).then(function (r) { clearTimeout(t); return r; }, function (e) { clearTimeout(t); throw e; });
  }
  var sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, { global: { fetch: fetchSeguro } });
  var POLL_MS = 4000, NEW_MS = 60000, skew = 0, timer = null, soundOn = false, audio = null, seen = null, nuevos = {};
  var seq = 0, applied = 0;   // una respuesta lenta y vieja no pisa a una más nueva (ni vuelve a sonar)
  function q(p) { var t0 = Date.now(); return p.then(function (r) { pausaVer(r, Date.now() - t0); if (r.error) { baseSentry(r); throw r.error; } return r.data; }); }
  // La base caída o saturada (500 o más, no contestó en 12 s o contestó pero tardó más de 3 s): se vuelve a preguntar a los 5 s,
  // 10, 20, 40 y hasta 60 s (si solo está lenta, hasta 20 s); una respuesta buena suelta la pausa y la espera baja de a poco,
  // como en las tablets de sala (Sentry, 13/12, y colapso del 16/12: preguntar cada pocos segundos la llenaba más)
  var pausa = { hasta: 0, paso: 0 };
  function pausaVer(r, ms) {
    var st = Number(r && r.status) || 0, e = r && r.error, c = String((e && e.code) || ""), m = String((e && e.message) || ""), ahora = Date.now();
    if (e && (st >= 500 || c === "57014" || /^PGRST00[0-3]$/.test(c) || (st === 0 && /AbortError/i.test(m)))) { pausa.paso = Math.min(60000, pausa.paso ? pausa.paso * 2 : 5000); pausa.hasta = ahora + pausa.paso; }
    else if (st > 0 && ms > 3000) { pausa.paso = Math.min(20000, Math.max(5000, pausa.paso)); pausa.hasta = Math.max(pausa.hasta, ahora + pausa.paso); }
    else if (st > 0) { var mitad = Math.round(pausa.paso / 2); pausa.hasta = 0; pausa.paso = mitad >= 5000 ? mitad : 0; }
  }
  // Una consulta de la vuelta a la vez: con la base colgada, cada 4 s salía otra encima de las que no volvían (29/12)
  var vuela = 0;
  // La base respondió con un error suyo (500 o más): se avisa a Sentry una vez cada 10 min, solo con el número y el código
  var baseVisto = {};
  function baseSentry(r) {
    try {
      var st = Number(r && r.status) || 0, c = String((r.error && r.error.code) || ""), k = st + " " + c;
      if (st < 500 || !window.Sentry || !window.Sentry.captureMessage || (baseVisto[k] && Date.now() - baseVisto[k] < 600e3)) return;
      baseVisto[k] = Date.now(); window.Sentry.captureMessage("La base respondió con error " + st + (c ? " (" + c + ")" : ""), "error");
    } catch (e) { /* sin monitoreo: sigue igual */ }
  }

  // ---------------------------------------------------------------- Entrar (cuenta de sala, una sola vez)
  // Con la sesión todavía guardada (venció y el servidor caído no la deja renovar) la pantalla sigue a la vista, con su aviso,
  // y vuelve sola cuando la librería la renueva: «Entrar» solo sale si de verdad no hay sesión en este equipo
  function sesionGuardada() { try { return !!localStorage.getItem(sb.auth.storageKey); } catch (e) { return false; } }
  sb.auth.onAuthStateChange(function (_e, session) {
    var hay = !!session || sesionGuardada();
    $("login").classList.toggle("hidden", hay); $("app").classList.toggle("hidden", !hay);
    if (hay && !timer) { load(); timer = setInterval(function () { if (Date.now() >= pausa.hasta && !(vuela && Date.now() - vuela < 20000)) load(); }, POLL_MS); setInterval(tick, 1000); tick(); awake(); }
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
    var my = ++seq, t0 = vuela = Date.now();
    return q(sb.rpc("pos_listos")).then(function (d) {
      if (my < applied) return; applied = my;
      $("net").classList.add("hidden");
      skew = new Date(d.now).getTime() - Date.now();
      var ready = (d.listos || []).map(function (x) { return Number(x.n); });
      if (seen) {
        var fresh = ready.filter(function (n) { return seen.indexOf(n) < 0; });
        fresh.forEach(function (n) { nuevos[n] = Date.now(); });
        if (fresh.length) { chime(); globo(0); }
      }
      seen = ready; draw(d);
    }).catch(function (e) {
      $("net").classList.remove("hidden");
      $("net").textContent = /autorizado/.test(e.message || "") ? "Esta cuenta no puede ver los pedidos: entra con la cuenta de sala." : "Sin conexión: reintentando…";
    }).then(function () { if (vuela === t0) vuela = 0; });
  }
  function nums(list, isReady) {
    var now = Date.now();
    return list.length ? list.map(function (x) {
      var n = Number(x.n), isNew = isReady && nuevos[n] && now - nuevos[n] < NEW_MS;
      return '<span class="num' + (isNew ? " new" : "") + '">' + n + "</span>";
    }).join("") : '<p class="empty">—</p>';
  }
  function draw(d) {
    var hay = !!(d.listos || []).length, bub = $("readyBub");
    if (hay && bub.hidden) globo(0);   // al volver a salir, empieza por «¡Tu pedido está listo!»
    $("prep").innerHTML = nums(d.preparando || [], false); $("ready").innerHTML = nums(d.listos || [], true); bub.hidden = !hay; encajar();
  }
  // El globo: mientras hay pedidos listos, Dango, Imo y Miso se turnan cada 8 s con sus frases (las aprobó Edgar el 29
  // y el 30/11), cada una con su dibujo. Cuando un pedido queda listo vuelve a la primera.
  var GLOBOS = [
    { m: "dango-moto", w: 454, t: "¡Tu pedido está listo!" },
    { m: "imo", w: 390, t: "Pedido listo.", s: "Tiempo récord. De nada." },
    { m: "dango-moto", w: 454, t: "¡Gracias por venir!", s: "Vuelve pronto, ¿sí? Te voy a extrañar." },
    { m: "miso", w: 396, t: "¡Gracias por venir!", s: "La próxima vez te guardo la mejor mesa." },
    { m: "dango-moto", w: 454, t: "¡Tu pedido está listo!", s: "Huele tan rico que casi me lo como…" },
    { m: "imo", w: 390, t: "Gracias por venir.", s: "Vuelve y supera tu récord de ramen." }
  ], gNum = 0, gDesde = Date.now(), gTimer = 0;
  var quieto = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function globo(i) {
    var g = GLOBOS[i], bub = $("readyBub"), img = document.querySelector(".maidmoto"), zona = document.querySelector(".dango"), src = "assets/maids/" + g.m + ".webp";
    var poner = function () {
      bub.textContent = g.t;
      if (g.s) { var s = document.createElement("small"); s.textContent = g.s; bub.appendChild(s); }
      if (img.getAttribute("src") !== src) { img.setAttribute("width", g.w); img.setAttribute("src", src); }
      zona.classList.remove("cambia", "cambia-maid");
    };
    clearTimeout(gTimer); gNum = i; gDesde = Date.now();
    if (quieto || bub.hidden) return poner();
    zona.classList.add("cambia"); if (img.getAttribute("src") !== src) zona.classList.add("cambia-maid");
    gTimer = setTimeout(poner, 300);
  }
  setInterval(function () { if (!$("readyBub").hidden && !document.hidden && Date.now() - gDesde >= 8000) globo((gNum + 1) % GLOBOS.length); }, 1000);
  GLOBOS.forEach(function (g) { new Image().src = "assets/maids/" + g.m + ".webp"; });   // que ya estén cargadas cuando les toque
  // Cada columna tiene su zona fija (en «¡Listo!», Dango y su globo tienen la suya a la derecha). Si un día hay tantos
  // números que no caben, se achican un poco hasta que caben todos: ninguno queda cortado ni tapado.
  function encajar() {
    ["prep", "ready"].forEach(function (id) {
      var el = $(id), k = 1, sale = function () { var u = el.lastElementChild; return u && u.offsetTop + u.offsetHeight > el.clientHeight - 2; };
      el.style.removeProperty("--k");
      while (k > 0.4 && sale()) { k -= 0.06; el.style.setProperty("--k", k.toFixed(2)); }
    });
  }
  window.addEventListener("resize", encajar);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(encajar);
  function tick() { $("clock").textContent = new Date(Date.now() + skew).toLocaleTimeString("es-VE", { hour: "2-digit", minute: "2-digit" }); }

  // ---------------------------------------------------------------- Sonido, pantalla encendida y pantalla completa
  // La pantalla da al público: un minuto después de activar el sonido, «🔔 Sonido activo» y «⛶» se esconden (así un cliente
  // no apaga el aviso) y vuelven con un toque largo en cualquier parte. El «apagado» no se guarda: al recargar, el sonido
  // vuelve solo y, si el navegador pide un toque para sonar, la pantalla pide activarlo otra vez.
  var OCULTAR_MS = 60000, LARGO_MS = 800, ocultar = 0, largo = 0, x0 = 0, y0 = 0;
  function sonando() { return soundOn && !!audio && audio.state === "running"; }
  function abrirAudio() {
    try {
      if (!audio) { audio = new (window.AudioContext || window.webkitAudioContext)(); audio.onstatechange = mostrarSonido; }
      if (audio.state === "suspended") audio.resume().then(mostrarSonido, function () { /* el navegador pide un toque */ });
    } catch (e) { /* sin sonido */ }
    mostrarSonido();
  }
  function mostrarSonido() {
    var ok = sonando(); $("sound").classList.toggle("on", ok); $("sound").textContent = ok ? "🔔 Sonido activo" : "🔔 Activar sonido"; botones(true);
  }
  // Los botones quedan a la vista mientras falte activar el sonido; con el sonido andando, se esconden al minuto
  function botones(ver) {
    clearTimeout(ocultar); $("sound").hidden = $("full").hidden = !ver;
    if (ver && sonando()) ocultar = setTimeout(function () { botones(false); }, OCULTAR_MS);
  }
  function chime() {
    if (!soundOn) return;
    try {
      if (!audio) abrirAudio();
      [523, 659, 784].forEach(function (f, k) {
        var o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + k * 0.16;
        o.frequency.value = f; o.connect(g); g.connect(audio.destination);
        g.gain.setValueAtTime(0.3, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5); o.start(t); o.stop(t + 0.55);
      });
    } catch (e) { /* sin sonido */ }
  }
  function awake() { try { if (navigator.wakeLock) navigator.wakeLock.request("screen").catch(function () { /* no se pudo: sigue igual */ }); } catch (e) { /* sin wake lock */ } }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) awake(); });
  $("sound").addEventListener("click", function () {
    if (sonando()) { soundOn = false; mostrarSonido(); return; }   // apagado: no se guarda (al recargar vuelve)
    soundOn = true; try { localStorage.setItem("listos-sonido", "1"); } catch (e) { /* sigue igual */ }
    abrirAudio(); chime();
  });
  $("full").addEventListener("click", function () { if (document.fullscreenElement) document.exitFullscreen(); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen(); botones(true); });
  // Toque largo (casi un segundo) en cualquier parte: vuelven los botones de sonido y pantalla completa
  $("app").addEventListener("pointerdown", function (e) { x0 = e.clientX; y0 = e.clientY; clearTimeout(largo); largo = setTimeout(function () { botones(true); }, LARGO_MS); });
  $("app").addEventListener("pointermove", function (e) { if (Math.abs(e.clientX - x0) + Math.abs(e.clientY - y0) > 24) clearTimeout(largo); });
  ["pointerup", "pointercancel", "pointerleave"].forEach(function (t) { $("app").addEventListener(t, function () { clearTimeout(largo); }); });
  $("app").addEventListener("contextmenu", function (e) { e.preventDefault(); botones(true); });   // el toque largo del teléfono no abre su menú

  // ---------------------------------------------------------------- Pantalla fija (tablet en la pared, sin nadie que la recargue)
  // Si alguna vez se activó el sonido, vuelve a activarlo (el «apagado» no se guarda), no deja que la pantalla se apague y,
  // si se publica una versión nueva, se recarga sola.
  try { if (localStorage.getItem("listos-sonido") !== null) { soundOn = true; abrirAudio(); } } catch (e) { /* sin almacenamiento */ }
  // El navegador no deja sonar hasta el primer toque: cualquier toque en la pantalla lo vuelve a activar
  document.addEventListener("pointerdown", function () { try { if (audio && audio.state === "suspended") audio.resume().then(mostrarSonido, function () { /* sigue igual */ }); } catch (e) { /* nada */ } });
  function despierta() { try { if (navigator.wakeLock) navigator.wakeLock.request("screen").catch(function () { /* no se pudo: sigue igual */ }); } catch (e) { /* nada */ } }
  function firma(h) { return (String(h).match(/(?:listos|monitoreo)\.(?:js|css)\?v=[0-9a-f]+/g) || []).sort().join(","); }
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
