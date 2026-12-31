// Carta, estado de sala y mesas
"use strict";
// ---------------------------------------------------------------- Carta
function loadMenu() {
  return Promise.all([
    q(sb.from("categories").select("id,name,position,es_extra,con_extras").order("position")),
    q(sb.from("dishes").select("id,category_id,name,price,variants,options,options_out,available,position,photo_url,attributes").order("position"))
  ]).then(function (r) { MENU.cats = r[0]; MENU.dishes = r[1]; MENU.at = Date.now(); if (!cur.cat && MENU.cats[0]) cur.cat = MENU.cats[0].id; if (cur.order) drawMenu(); }).catch(fail);
}
// La carta completa se vuelve a pedir cada 5 minutos (antes cada minuto, en cada tablet: tras el colapso del 16/12) y, además,
// al entrar a una mesa si la que hay tiene más de un minuto: así un sabor que se agotó se ve igual de rápido al tomar el pedido
function menuFresco() { if (U && !basePausa() && Date.now() - (MENU.at || 0) > 60000) loadMenu(); }
setInterval(function () { if (U && !basePausa()) loadMenu(); }, 300000);
function variantsOf(d) { return Array.isArray(d.variants) && d.variants.length ? d.variants : null; }
// Promociones de hoy (se crean en Gestión). La caja muestra el precio con la promo antes de enviar; el que vale es
// el que pone el servidor al anotar el plato (pos_add), con la misma regla.
var PROMOS = [];
function hhmmCaracas() { return new Date(Date.now() - 4 * 3600e3).toISOString().slice(11, 16); }
function promoOf(d) {
  if (!d || !PROMOS.length) return null;
  var t = hhmmCaracas(), best = null;
  PROMOS.forEach(function (p) {
    if (t < p.start || t >= p.end) return;
    if ((p.dish_ids || []).indexOf(d.id) < 0 && (p.category_ids || []).indexOf(d.category_id) < 0) return;
    if (!best || num(p.percent) > num(best.percent)) best = p;
  });
  return best;
}
function promoTxt(p) { return p ? p.name + " -" + nf2.format(num(p.percent)).replace(/,00$/, "") + " %" : ""; }
// El mismo redondeo que el servidor (round de Postgres): en centavos enteros, sin errores de coma flotante (1,50 −15 % = 1,28, no 1,27)
function promoPrice(d, base) { var p = promoOf(d); return p ? Math.round(Math.round(base * 100) * Math.round((100 - num(p.percent)) * 100) / 10000) / 100 : base; }
function priceOf(d, v) { var vs = variantsOf(d), x = vs && vs.find(function (y) { return y.label === v; }); return promoPrice(d, x ? num(x.price) : num(d.price)); }
function minPrice(d) { var vs = variantsOf(d); return promoPrice(d, vs ? Math.min.apply(null, vs.map(function (v) { return num(v.price); })) : num(d.price)); }
function loadPromos() { q(sb.rpc("menu_promos")).then(function (l) { PROMOS = l || []; if (cur.order) { drawMenu(); drawTicket(); } }).catch(function () { /* sin promociones: precios normales */ }); }

// ---------------------------------------------------------------- Estado de sala
// Indicador Internet · Laptop · Impresora: verde si funciona, rojo si no (al tocarlo explica qué pasa)
var HEALTH = {};
function healthDraw(okNet, err) {
  var off = typeof SR !== "undefined" && SR.on, now = Date.now(), h = {};
  // Qué pasa, según cómo falló (auditoría 31/12): con el servidor caído decía «Revisa el wifi de la tablet»
  var causa = okNet ? "" : causaCaida(err) || (typeof SR !== "undefined" && SR.causa) || "";
  h.net = okNet && !off ? ["ok", "Internet: conectado."] : ["bad", off ? "Sin conexión con el sistema: los pedidos y los cobros siguen por la laptop (la comanda y el recibo salen ahí)."
    : causa === "red" ? "Sin conexión con el sistema: revisa el wifi de la tablet y el internet del local."
    : causa === "lento" ? "El sistema tarda demasiado en responder: el servidor está muy lento. Espera unos segundos."
    : causa === "caido" || causa === "medio" ? "El sistema no responde: el servidor está caído. No es el wifi de la tablet: espera unos minutos."
    : "El sistema no responde. Espera unos segundos."];
  var seen = ST && ST.bridge_seen ? now - new Date(ST.bridge_seen).getTime() : null;
  h.lap = off ? ["unk", "Laptop: sin internet no se puede comprobar desde aquí."] : seen === null ? ["unk", "Laptop: todavía sin datos."]
    : seen < 90000 ? ["ok", "Laptop de caja: encendida y conectada."] : ["bad", "La laptop de caja no se conecta desde hace " + Math.round(seen / 60000) + " min: no salen comandas ni tickets. Revisa que esté encendida, con internet y con el puente abierto."];
  var late = ST && ST.printer_oldest && now - new Date(ST.printer_oldest).getTime() > 60000;
  h.prn = off ? ["unk", "Impresora: sin internet no se puede comprobar desde aquí."] : ST && num(ST.printer_error) ? ["bad", "La impresora dio error: " + (ST.printer_error_msg || "revisa que esté encendida y con papel") + "."]
    : late ? ["bad", "Hay " + (ST.printer_backlog || "") + " tickets esperando más de un minuto: revisa la laptop y la impresora."] : ["ok", "Impresora: imprimiendo al día."];
  HEALTH = h;
  var el = $("health"); if (!el) return;
  el.classList.toggle("hidden", !U);
  Object.keys(h).forEach(function (k) { var s = el.querySelector('[data-h="' + k + '"]'); if (s) s.className = h[k][0]; });
  el.classList.toggle("alarm", Object.keys(h).some(function (k) { return h[k][0] === "bad"; }));
}
$("health").addEventListener("click", function () {
  var bad = Object.keys(HEALTH).filter(function (k) { return HEALTH[k][0] === "bad"; });
  if (bad.length) notice(bad.map(function (k) { return HEALTH[k][1]; }).join(" "), "err", true);   // lo que ya marca el indicador: no va a Sentry
  else notice(Object.keys(HEALTH).map(function (k) { return HEALTH[k][1]; }).join(" "), "ok");
});
// Una sola consulta del estado a la vez: quien pide mientras hay una en camino recibe la siguiente, que sale
// apenas vuelve la que va (así lo que se acaba de hacer ya sale en ella). Como máximo una en camino y una en
// espera: con el servidor lento las tablets no amontonan pedidos (día de mucha venta, Parte 1, 12/12).
var ST_PIDE = { vuela: null, desde: 0, cola: null, n: 0, puesto: 0 };
function refreshState() {
  if (pideEnCamino(ST_PIDE)) {
    if (!ST_PIDE.cola) {
      var c = ST_PIDE.vuela.then(seguir, seguir);
      ST_PIDE.cola = c;
    }
    return ST_PIDE.cola;
  }
  var p = refreshStateAhora(), fin = function () { if (ST_PIDE.vuela === p) ST_PIDE.vuela = null; };
  ST_PIDE.vuela = p; ST_PIDE.desde = Date.now(); ST_PIDE.cola = null; p.then(fin, fin);
  return p;
  function seguir() { if (ST_PIDE.cola === c) ST_PIDE.cola = null; return refreshState(); }
}
function refreshStateAhora() {
  var n = ++ST_PIDE.n;
  return q(sb.rpc("pos_state")).then(function (s) {
    if (n < ST_PIDE.puesto) return;   // una más nueva ya llegó (esta quedó colgada y volvió tarde)
    ST_PIDE.puesto = n;
    ST = s; healthDraw(true); readyCheck(s);
    $("rate").classList.toggle("bad", !s.rate);
    // La fecha solo si falta la tasa de un día hábil (auditoría del 30/11, K11: el fin de semana vale la del viernes)
    $("rate").textContent = s.rate ? "€ BCV " + nf2.format(s.rate) + (s.rate_date && s.rate_vieja ? " (de " + s.rate_date.slice(8, 10) + "/" + s.rate_date.slice(5, 7) + ")" : "") : "Sin tasa del día";
    if (!$("tablesView").classList.contains("hidden")) drawTables();
    drawBanners();
    solMesasPintar();   // (aceptando en «Mesa adentro»: una mesa que se acaba de ocupar sale «ocupada»)
  }, function (e) { healthDraw(false, e); throw e; });
}
// Plato listo: cuando cocina marca listo un plato de una mesa que abrí yo (o, si cobro, de un pedido para llevar
// o delivery), la tablet suena, vibra y avisa; tocar el aviso abre el pedido. Los extras cuentan aparte (S15).
// Si cobro, también avisa cuando sale de cocina un para llevar o un delivery ya cobrado (el de Yummy se cobra al enviarlo):
// tocar el aviso lleva a su pestaña, donde se marca entregado o despachado (auditoría 30/11, S7).
var READY = null, ENTREGAR = null;
function readyMine(o) {
  if (!U) return false;
  var mine = o.opened_by_id != null ? o.opened_by_id === U.id : o.opened_by === U.name;
  return mine || (o.kind !== "mesa" && !!U.charge);
}
function readyCheck(s) {
  var now = {}, news = [], ent = {}, entNews = [];
  (s.orders || []).forEach(function (o) {
    var r = num(o.ready) + num(o.ready_x); now[o.id] = r;
    if (READY && r > (READY[o.id] || 0) && readyMine(o)) news.push(o);
  });
  // (después de entrar, la primera lectura solo marca lo que ya estaba: READY vuelve a null al bloquear)
  (s.entregar || []).forEach(function (x) { ent[x.id] = true; if (READY && ENTREGAR && !ENTREGAR[x.id] && U && U.charge) entNews.push(x); });
  READY = now; ENTREGAR = ent;
  if (!news.length && !entNews.length) return;
  chime(); readyNote(news, entNews);
}
function entregarTxt(x) { return (x.kind === "delivery" ? x.label || "Delivery" : "Para llevar") + (x.n ? " #" + x.n : ""); }
function readyNote(list, ent) {
  ent = ent || [];
  var n = $("readyNote");
  if (!n) {
    n = document.createElement("button"); n.type = "button"; n.id = "readyNote"; document.body.appendChild(n);
    n.addEventListener("click", function () {
      readyNoteOff();
      var id = Number(n.dataset.order), area = n.dataset.area;
      if (!U) return;
      // Lo anotado sin enviar en la cuenta abierta queda guardado en la mesa antes de cambiar de pantalla (S2)
      guardarCarrito().then(function (ok) {
        if (!ok) return;
        if (area) { cur.area = area; if (cur.order) goTables(); else drawTables(); return; }
        if (id) openOrder(id);
      });
    });
  }
  var txt = list.map(function (o) { return o.label + ": " + platosTxt(num(o.ready), num(o.ready_x)); })
    .concat(ent.map(function (x) { return entregarTxt(x) + (x.kind === "delivery" ? " listo para despachar" : " listo para entregar"); }));
  n.innerHTML = '<span class="rn">🍜</span><span><b>Listo en cocina</b> · ' + esc(txt.join(" · ")) + '</span><span class="rv">Ver</span>';
  n.dataset.order = list.length ? list[0].id : "";
  n.dataset.area = list.length ? "" : ent[0].kind === "delivery" ? "Delivery" : "Para llevar";
  readyNoteOn(n);
}
// «Listo en cocina» (auditoría 30/11, S9): en la tablet y la caja va arriba, sobre la barra de arriba, y no mueve nada (antes,
// abajo, la pantalla le dejaba lugar y «Enviar a cocina», «Precuenta» y las mesas subían 50 px mientras se veía). Tapa el
// logo, la tasa y el indicador; los botones de la derecha (Caja, Salir…) siguen a la vista. En el teléfono va abajo, encima
// de su barra, como antes.
function readyNoteOn(n) {
  var h = document.querySelector("header");
  if (h && window.innerWidth > 860) {
    var r = h.getBoundingClientRect(), der = r.right;
    ["btnFull", "btnSon", "btnWa", "btnShibu", "btnCaja", "btnUser"].forEach(function (id) { var b = $(id); if (b && b.offsetParent) der = Math.min(der, b.getBoundingClientRect().left); });
    n.style.top = Math.max(0, Math.round(r.top)) + "px"; n.style.height = Math.round(r.height) + "px"; n.style.width = Math.max(320, Math.round(der) - 10) + "px";
  } else { n.style.top = n.style.height = n.style.width = ""; document.body.classList.add("rn-on"); }
  n.classList.add("show");
  clearTimeout(readyNote._t); readyNote._t = setTimeout(readyNoteOff, 12000);
}
function readyNoteOff() { var n = $("readyNote"); if (n) n.classList.remove("show"); document.body.classList.remove("rn-on"); }
function today() { return new Date(Date.now() - 4 * 3600e3).toISOString().slice(0, 10); }
// La vuelta de 5 s no pide si ya hay una consulta en camino (llega en un momento). Una tablet que nadie toca hace 2 minutos
// pide cada 10 s (tras el colapso del 16/12: casi la mitad del trabajo de la base era esta vuelta en tablets quietas); con el
// primer toque vuelve a ser cada 5 s.
var ST_VUELTA = 0;
setInterval(function () {
  if (!U || document.hidden || pideEnCamino(ST_PIDE) || basePausa()) return;
  if (Date.now() - ACT.toque > 120000 && Date.now() - ST_VUELTA < 9500) return;
  ST_VUELTA = Date.now(); refreshState().catch(function () {});
}, 5000);
function drawBanners() {
  var h = "";
  // Avisos cortos, en pastillas (d1). «Caja cerrada» solo a quien cobra: la mesera no puede resolverlo
  if (!ST.session && U && U.charge) h += '<div class="banner warn"><b>🔒 Caja cerrada</b> · ábrela en «Caja» para cobrar</div>';
  if (!ST.rate) h += '<div class="banner warn"><b>Sin tasa del euro BCV</b> · escríbela en «Caja» para cobrar en bolívares</div>';
  if (ST.printer_oldest && Date.now() - new Date(ST.printer_oldest).getTime() > 60000)
    h += '<div class="banner"><b>🖨 Impresión atrasada</b> (' + ST.printer_backlog + ' pendientes) · revisa la laptop de caja y su puente</div>';
  // Una impresora que falla no frena a las demás, y las comandas de cocina no se pierden: esperan en la cola y salen solas
  if (num(ST.printer_error)) h += '<div class="banner alert" id="prnBanner"><b>⚠ Impresora:</b> ' + esc(ST.printer_error_msg || "no imprime") +
    '. Revisa que esté encendida y con papel: las comandas de cocina esperan y salen solas cuando vuelva.<span class="grow"></span><button type="button" id="prnRetry">Reimprimir lo que no salió</button></div>';
  var unv = ST.unverified || [];
  // Solo el dueño los confirma a mano, en Gestión (29/11): aquí solo se avisa
  if (unv.length && U && U.charge) h += '<div class="banner alert"><b>⚠ Pagos sin confirmar (' + unv.length + "):</b> no aparecieron en la plataforma. Revísalos en el teléfono; si llegaron, avísale al dueño para que los confirme.<ul>" + unv.map(function (x) {
    return "<li>" + esc(x.label) + " · " + (x.method === "paypal" ? "PayPal" : "Binance") + " " + nf2.format(num(x.amount)) + (x.reference ? " · ref. " + esc(x.reference) : "") + " · " + esc(x.by || "") + " · " + ago(x.at) + "</li>";
  }).join("") + "</ul></div>";
  var low = ST.low_stock || [];
  if (low.length && U && U.charge) h += '<div class="banner warn"><b>📦 Queda poco:</b> ' + low.map(function (x) { return esc(x.name) + " (" + (num(x.stock) <= 0 ? "AGOTADO" : fmtQ(x.stock)) + ")"; }).join(" · ") + "</div>";
  var al = (ST.alerts || []);
  if (al.length && U && U.charge) h += '<div class="banner alert"><b>⚠ Cobros hechos fuera de la caja (' + al.length + ")</b><ul>" + al.map(function (a) {
    return "<li>" + new Date(a.at).toLocaleTimeString("es-VE", { hour: "2-digit", minute: "2-digit" }) + " · <b>" + esc(a.by || "") + "</b> cobró " + esc(a.label) + " · " + ref(num(a.amount_ref)) + " desde «" + esc(a.device) + "»</li>";
  }).join("") + '</ul><button type="button" id="alertsSeen">Visto</button></div>';
  // Mesas esperando: pidieron la cuenta hace 5 min o más sin cobrar, o abiertas más de 10 min sin ningún plato
  var wait = ST.orders.filter(function (o) { return waitInfo(o); });
  if (wait.length) h += '<div class="banner warn espera"><b>⏳ Mesas esperando (' + wait.length + "):</b> " + wait.map(function (o) { return esc(o.label) + " — " + waitInfo(o); }).join(" · ") + "</div>";
  if (typeof WA !== "undefined" && WA.data && WA.data.orders.length) h = '<div class="banner alert"><b>📱 WhatsApp: ' + WA.data.orders.length + " pedido" + (WA.data.orders.length > 1 ? "s" : "") +
    ' por aceptar</b><span class="grow"></span><button type="button" id="waBanner">Ver pedidos</button></div>' + h;
  $("banners").innerHTML = h; bannersMas();
  var wb = $("waBanner"); if (wb) wb.onclick = function () { waOpen("orders"); };
  var sbtn = $("alertsSeen"); if (sbtn) sbtn.onclick = function () { rpc("pos_alerts_seen").then(refreshState).catch(fail); };
  var pbtn = $("prnRetry"); if (pbtn) pbtn.onclick = function () {
    pbtn.disabled = true;
    rpc("pos_print_retry").then(function (n) { toast(n ? "Se vuelve a imprimir lo que no salió (" + n + ")" : "No hay nada por reimprimir"); return refreshState(); })
      .catch(function (e) { pbtn.disabled = false; fail(e); });
  };
}

// Los avisos del mapa van en una franja de alto fijo (auditoría 30/11, S9): cuando aparece uno («Mesas esperando»), las mesas
// ya no bajan. Cada aviso es una pastilla de una línea; si no caben, la franja se desliza y un degradado avisa que hay más. Al
// tocar un aviso se lee entero (con su lista). En el teléfono siguen uno debajo del otro, como antes. El botón de un aviso
// («Reimprimir lo que no salió», «Visto», «Ver pedidos») siempre queda a la vista: se corta el texto, no el botón.
function bannersMas() {
  var b = $("banners"); if (!b) return;
  if (window.innerWidth > 560) b.querySelectorAll(".banner").forEach(function (x) {
    if (x.classList.contains("cb") || !x.querySelector(":scope > button")) return;
    var t = document.createElement("span"); t.className = "bt";
    Array.prototype.slice.call(x.childNodes).forEach(function (n) { if (n.nodeName !== "BUTTON") t.appendChild(n); });
    x.insertBefore(t, x.firstChild); x.classList.add("cb");
  });
  b.classList.toggle("mas", b.scrollWidth - b.scrollLeft - b.clientWidth > 4);
}
$("banners").addEventListener("scroll", bannersMas, { passive: true });
window.addEventListener("resize", bannersMas);
$("banners").addEventListener("click", function (e) {
  var b = e.target.closest(".banner"); if (!b || e.target.closest("button") || window.innerWidth <= 560) return;
  var c = b.cloneNode(true);
  c.querySelectorAll("button").forEach(function (x) { x.remove(); });
  c.querySelectorAll("li").forEach(function (li) { li.textContent = " · " + li.textContent.trim(); });
  notice(c.textContent.replace(/\s+/g, " ").trim(), b.classList.contains("alert") ? "err" : "ok", true);   // el letrero, entero: no va a Sentry
});

// Meta del día (solo quien cobra): promedio de ese día de la semana en las últimas 8 semanas contra lo cobrado hoy
var META = null;
function loadMeta() {
  if (!U || !U.charge) { META = null; return; }
  var u = U;
  rpc("pos_meta").then(function (m) { META = m; if (ST && !$("tablesView").classList.contains("hidden")) drawTables(); }).catch(function (e) { pinViejo(e, u); /* sin la meta, la caja sigue igual */ });
}
setInterval(function () { if (U && U.charge && !document.hidden && !basePausa()) loadMeta(); }, 60000);
function metaTile() {
  if (!U || !U.charge || !META || !num(META.meta)) return "";
  var meta = num(META.meta), v = num(META.vendido), p = Math.round(v / meta * 100), r0 = function (n) { return "Ref " + Math.round(n).toLocaleString("es-VE"); };
  return '<div class="s meta' + (v >= meta ? " done" : "") + '"><span>Meta de hoy · ' + p + " %" + (v >= meta ? " ✓" : "") + "</span><b>" + r0(v) + ' <small>de ' + r0(meta) + "</small></b>" +
    '<i class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.min(p, 100) + '"><i style="width:' + Math.min(p, 100) + '%"></i></i></div>';
}

// ---------------------------------------------------------------- Mesas
function goTables(noSoltar) {
  // Al volver al mapa, la mesa queda libre de inmediato (salvo que ya la haya tomado otra persona)
  if (cur.order && noSoltar !== true && U && !attOff()) rpc("pos_soltar", { p_order: cur.order, p_device: attDev() }).catch(function () {});
  if (typeof SR !== "undefined") SR.dudoso = null;   // un envío sin respuesta solo se reintenta con el mismo número desde la misma mesa
  cur.order = null; cur.data = null; cur.cart = [];
  show("orderView", false); show("tablesView", true); syncBars();
  window.scrollTo(0, 0);   // el mapa empieza arriba: así se ven los avisos (mesas esperando, impresora…)
  refreshState().then(drawTables).catch(fail);
}
function drawTables() {
  if (!ST) return;
  if (AREAS.indexOf(cur.area) >= 0) { try { localStorage.setItem("pos-last-area", cur.area); } catch (e) {} }
  setTimeout(syncBars, 0);
  var maids = typeof shibuTabVisible === "function" && shibuTabVisible();
  if (cur.area === "Maids" && !maids) cur.area = AREAS[0];
  // «Clientes» (Edgar, 19/12): los teléfonos van completos, así que solo para quien cobra
  var clientes = !!(U && U.charge);
  if (cur.area === "Clientes" && !clientes) cur.area = AREAS[0];
  // «Tops» volvió a esta fila y a la barra del teléfono (Edgar, 19/12 noche: «Devuelve el botón de tops para la interfaz»)
  $("areas").innerHTML = AREAS.concat(maids ? ["Maids"] : [], ["Para llevar", "Delivery"], clientes ? ["Clientes"] : [], ["Por cobrar", "Tops"]).map(function (a) {
    var n = a === "Maids" ? shibuTabCount() : a === "Para llevar" ? ST.orders.filter(function (o) { return o.kind === "llevar"; }).length + entregarDe("llevar").length
      : a === "Delivery" ? ST.orders.filter(function (o) { return o.kind === "delivery"; }).length + entregarDe("delivery").length
      : a === "Por cobrar" ? ST.orders.length
      : a === "Tops" || a === "Clientes" ? 0
      : ST.orders.filter(function (o) { var t = tableById(o.table_id); return t && t.area === a; }).length;
    var nsol = a === "Feria" ? SOL.lista.length : solDeZona(a).length;
    var sol = nsol ? ' <span class="solcnt" title="Pedidos desde el QR por aceptar">' + nsol + "</span>" : "";
    return '<button type="button" data-area="' + esc(a) + '"' + (cur.area === a ? ' class="on"' : "") + ">" + esc(a) + (n ? ' <span class="cnt">' + n + "</span>" : "") + sol + "</button>";
  }).join("");
  var due = ST.orders.reduce(function (s, o) { return s + num(o.total) - num(o.paid); }, 0), asked = ST.orders.filter(function (o) { return o.precuenta_at; }).length,
    busyT = ST.orders.filter(function (o) { return o.kind === "mesa"; }).length;
  // Las cifras de caja (por cobrar, meta…) son para quien cobra; a quien atiende mesas el mapa le queda entero
  $("summary").innerHTML = !(U && U.charge) ? "" : '<div class="s"><span>Ocupadas</span><b>' + busyT + " / " + ST.tables.length + '</b></div><div class="s"><span>Por cobrar</span><b>' + ref(due) + "</b></div>" +
    '<div class="s"><span>Cuentas pedidas</span><b>' + asked + "</b></div>" + '<div class="s"><span>Caja</span><b style="color:' + (ST.session ? "var(--ok)" : "var(--warn)") + '">' + (ST.session ? "Abierta" : "Cerrada") + "</b></div>" + metaTile();
  if (cur.area === "Para llevar" || cur.area === "Delivery") {
    var kind = cur.area === "Delivery" ? "delivery" : "llevar", list = ST.orders.filter(function (o) { return o.kind === kind; }), ent = entregarDe(kind);
    // Ya cobrados y listos en cocina: al entregarlos salen de la pantalla de pedidos listos. El delivery ya cobrado (Yummy) se
    // marca «Despachado» cuando sale con el motorizado (S7)
    $("areaBody").innerHTML = (ent.length ? '<div class="card entregar"><b>' + (kind === "delivery" ? "Listos para despachar" : "Listos para entregar") +
      '</b> <span class="muted">(ya cobrados)</span><div class="row" style="margin-top:8px">' +
      ent.map(function (x) { return '<button type="button" class="readybtn" data-entregar="' + Number(x.id) + '" data-kind="' + kind + '">' +
        (kind === "delivery" ? "🛵 " + esc(entregarTxt(x)) + " · Despachado ✓" : "🍜 #" + esc(String(x.n)) + " · Entregado ✓") + "</button>"; }).join("") + "</div></div>" : "") +
      '<div class="tables">' + '<button type="button" id="' + (kind === "delivery" ? "newDeliv" : "newTogo") + '" class="new"><span class="num">+</span><small>Nuevo ' + (kind === "delivery" ? "delivery" : "para llevar") + "</small></button>" +
      list.map(function (o) { return tableCard(o, esc(o.label.replace(/^(Para llevar|Delivery): /, "") || cur.area), 'data-order="' + o.id + '"'); }).join("") + "</div>";
    return;
  }
  if (cur.area === "Tops") { drawTops(); return; }
  if (cur.area === "Clientes") { drawClientes(); return; }
  if (cur.area === "Maids") { shibuTabMaids($("areaBody")); return; }
  if (cur.area === "Por cobrar") {
    // Primero quien pidió la cuenta (el que más espera arriba), después el resto por orden de llegada
    var all = ST.orders.slice().sort(function (a, b) { return (b.precuenta_at ? 1 : 0) - (a.precuenta_at ? 1 : 0) || new Date(a.precuenta_at || a.opened_at) - new Date(b.precuenta_at || b.opened_at); });
    var due = all.reduce(function (s, o) { return s + num(o.total) - num(o.paid); }, 0), asked = all.filter(function (o) { return o.precuenta_at; }).length;
    $("areaBody").innerHTML = '<div class="card"><div class="row between"><b style="font-size:20px">' + all.length + (all.length === 1 ? " pedido abierto · " : " pedidos abiertos · ") + ref(due) + " por cobrar</b>" +
      '<span class="muted">' + asked + " pidieron la cuenta</span></div>" + (all.length && window.innerWidth <= 560 ? '<div class="duecards">' + all.map(function (o) {
        return '<button type="button" data-order="' + o.id + '"><b>' + esc(o.label + feriaNumTxt(o)) + '</b><b class="n">' + ref(num(o.total) - num(o.paid)) + "</b><small>" + esc(o.opened_by || "") + " · " + mins(o.opened_at) + "</small><small style=\"text-align:right\">" +
          (o.precuenta_at ? '<span class="pill bill">pidió la cuenta</span>' : '<span class="pill eat">comiendo</span>') + (num(o.paid) > 0 ? ' <span class="pill paid">abonó</span>' : "") + "</small></button>";
      }).join("") + "</div>" : all.length ? '<table class="tbl" style="margin-top:8px"><thead><tr><th>Pedido</th><th>Tiempo</th><th>Estado</th><th class="r">Total</th><th class="r">Falta</th></tr></thead><tbody>' +
      all.map(function (o) { return '<tr data-order="' + o.id + '" style="cursor:pointer"><td><b>' + esc(o.label + feriaNumTxt(o)) + '</b><div class="muted">' + esc(o.opened_by || "") + "</div></td><td>" + mins(o.opened_at) + "</td><td>" +
        (o.precuenta_at ? '<span class="pill bill">pidió la cuenta</span>' : '<span class="pill eat">comiendo</span>') +
        (num(o.paid) > 0 ? ' <span class="pill paid">abonó ' + ref(num(o.paid)) + "</span>" : "") + '</td><td class="r">' + ref(o.total) + '</td><td class="r"><b>' + ref(num(o.total) - num(o.paid)) + "</b></td></tr>"; }).join("") +
      "</tbody></table>" : '<p class="muted">No hay mesas por cobrar.</p>') + "</div>";
    return;
  }
  var tables = ST.tables.filter(function (t) { return t.area === cur.area; });
  $("areaBody").innerHTML = (cur.area === "Feria" ? solCard() : solCard(cur.area)) + '<div class="legend"><span><i></i>Libre</span><span><i class="busy"></i>Comiendo</span><span><i class="bill"></i>Pidió la cuenta</span><span><i class="ready"></i>Platos listos</span><span><i class="pend"></i>Platos sin enviar</span><span><i class="att"></i>Tomando pedido</span><span>Tiempo en naranja: más de 1 hora</span></div>' +
    '<div class="tables">' + tables.map(function (t) {
    var o = ST.orders.find(function (x) { return x.table_id === t.id; });
    return o ? tableCard(o, String(t.number), 'data-table="' + t.id + '"')
      : '<button type="button" data-table="' + t.id + '"><span class="st">Libre</span><span class="num">' + t.number + "</span><small>&nbsp;</small></button>";
  }).join("") + "</div>";
}
var topsCache = null, topsAt = 0;
// El avatar que eligió en su carnet (pos-carnet.js, Edgar 3/12); si no eligió, la inicial de siempre
function carnetAva(id, name) { return typeof carnetAvatarDe === "function" ? carnetAvatarDe(id, name) : null; }
function drawTops() {
  if (typeof carnetPide === "function") carnetPide(false);
  if (!topsCache || Date.now() - topsAt > 30000) {
    topsAt = Date.now();
    q(sb.rpc("pos_tops")).then(function (t) { topsCache = t; if (cur.area === "Tops") drawTops(); }).catch(fail);
    if (!topsCache) { $("areaBody").innerHTML = '<p class="muted">Cargando…</p>'; return; }
  }
  var medals = ["#d4a017", "#9aa3ad", "#b8733a"];
  function block(title, sub, rows) {
    var max = rows.length ? num(rows[0].sales) : 0;
    return '<div class="card topcard"><div class="row between"><h3>' + title + '</h3><span class="muted">' + sub + "</span></div>" +
      (rows.length ? (function () {
        var w = rows[0];
        return '<div class="winner">' + (carnetAva(w.id, w.name) || avatar(w.name, w.id)) + '<div><span class="muted">Mejor vendedor</span><b>' + esc(w.name) + "</b></div><b class=\"n big\">" + ref(num(w.sales)) + "</b></div>" +
          '<ol class="rank">' + rows.map(function (r, i) {
            return '<li><span class="pos" style="background:' + (medals[i] || "var(--chip)") + ";color:" + (i < 3 ? "#fff" : "var(--text)") + '">' + (i + 1) + "</span>" + (carnetAva(r.id, r.name) || avatar(r.name, r.id)) +
              '<span class="nm">' + esc(r.name) + '<small>' + fmtQ(r.items) + (num(r.items) === 1 ? " plato · " : " platos · ") + r.orders + (r.orders === 1 ? " pedido" : " pedidos") + '</small></span><span class="br"><i style="width:' + (max ? num(r.sales) / max * 100 : 0).toFixed(1) + '%"></i></span><b class="n">' + ref(num(r.sales)) + "</b></li>";
          }).join("") + "</ol>";
      })() : '<p class="muted">Todavía no hay ventas cobradas.</p>') + "</div>";
  }
  function dm(s) { return s ? s.slice(8, 10) + "/" + s.slice(5, 7) : ""; }
  var t = topsCache;
  $("areaBody").innerHTML = '<p class="muted" style="margin:6px 2px 0">Cada plato cuenta para quien lo pidió. Solo lo cobrado, sin anulaciones ni el 10 % de servicio.</p><div class="tops">' +
    block("Hoy", dm(t.day.from), t.day.rows) + block("Esta semana", dm(t.week.from) + " al " + dm(t.week.to), t.week.rows) + block("Este mes", dm(t.month.from) + " al " + dm(t.month.to), t.month.rows) + "</div>";
}
// ---------------------------------------------------------------- Clientes (Edgar, 19/12)
// «Alojemos ese número en una sección de la tablet… así yo puedo llamar fácilmente desde el teléfono al solo presionar el
// número, ya sea normal o WhatsApp»: los para llevar, delivery y Feria de hoy, los abiertos arriba. Se pide cada 20 s mientras
// está abierta (pos_clientes_hoy) y la lista solo se vuelve a dibujar si cambió (así no se pierde un toque en el número).
IC.tel = '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>';
IC.chat = '<path d="M3 20l1.3-3.9A9 8 0 1 1 7.7 19L3 20"/><path d="M9 10.5h.01M12 10.5h.01M15 10.5h.01"/>';
IC.sms = '<path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-4.5 3.5V17H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M7.5 9h9M7.5 12.5h6"/>';
var cliCache = null, cliAt = 0, cliErr = "", cliHtml = "";
// En una PC (Edgar, 19/12: «si está WhatsApp Web o escritorio… ¿podría la chica de caja ser redirigida a ese chat al presionar?»),
// «WhatsApp» abre el chat directo en WhatsApp Web (siempre en la misma pestaña, para no abrir una por cliente) o en la app de
// escritorio; cada PC recuerda cuál usa. En teléfonos y tablets, wa.me abre la app de WhatsApp.
var WA_PC_DEFECTO = "web";
function esPC() {
  var ua = navigator.userAgent || "";
  if (/Android|iPhone|iPad|iPod|Silk|Kindle|Mobile/i.test(ua)) return false;
  return !(/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);   // (un iPad se presenta como Mac)
}
function waModo() { var m = null; try { m = localStorage.getItem("pos-wa-pc"); } catch (e) {} return m === "app" || m === "web" ? m : WA_PC_DEFECTO; }
// Frase automática (Edgar, 19/12: «estaría genial una frase automática»): el chat abre con el mensaje ya escrito; la chica
// solo le da a enviar (o lo cambia antes). El nombre (solo el primero) y el número de orden salen solos.
var WA_FRASE = "calida";   // "calida" o "corta"
function waTexto(c) {
  var nom = String(c.name || "").replace(/^WA\s+/i, "").trim().split(/\s+/)[0] || "";
  nom = nom ? nom.charAt(0).toUpperCase() + nom.slice(1) : "";
  var ped = "Tu pedido" + (c.n ? " #" + Number(c.n) : "") + (c.feria ? " (número " + Number(c.feria) + ")" : "") + " de Ichiraku Ramen", camino = c.kind === "delivery";
  if (WA_FRASE === "corta") return "Hola" + (nom ? " " + nom : "") + ", " + ped.charAt(0).toLowerCase() + ped.slice(1) + (camino ? " va en camino." : " está listo para retirar.");
  return "¡Hola" + (nom ? ", " + nom : "") + "! " + (camino ? "🛵 " + ped + " ya va en camino. ¡Arigato por preferirnos!"
    : "🍜 " + ped + " ya está listo. Puedes pasar a retirarlo cuando quieras. ¡Arigato!");
}
function waEnlace(c, nom) {
  var n = String(c.wa).replace(/\D/g, ""), t = encodeURIComponent(waTexto(c)), lbl = ' aria-label="Escribirle a ' + esc(nom) + ' por WhatsApp"';
  if (!esPC()) return '<a class="cli-wa" href="https://wa.me/' + n + "?text=" + t + '" target="_blank" rel="noopener"' + lbl + ">";
  // (sin «noopener»: con él, el navegador no reusa la pestaña con nombre y abriría una nueva cada vez)
  return waModo() === "app" ? '<a class="cli-wa" href="whatsapp://send?phone=' + n + "&amp;text=" + t + '"' + lbl + ">"
    : '<a class="cli-wa" href="https://web.whatsapp.com/send?phone=' + n + "&amp;text=" + t + '" target="ichiraku-whatsapp"' + lbl + ">";
}
// SMS (Edgar, 20/12: «habilita que también pueda avisar por mensajes de texto a los clientes, WhatsApp me restringió las
// cuentas por 24 horas»): va al lado de «WhatsApp». En un teléfono abre Mensajes con el número y el texto ya escritos; en una PC
// o una tablet (que no mandan SMS) muestra un código QR: con la cámara del teléfono se abre lo mismo. El texto va sin acentos
// ni emojis y es corto: así cabe en un solo SMS y el QR lo leen todos los teléfonos.
function smsDirecto() { var ua = navigator.userAgent || ""; return /iPhone|iPod/.test(ua) || (/Android/.test(ua) && /Mobile/.test(ua) && !/Silk|Kindle/.test(ua)); }
function smsTexto(c) {
  var nom = String(c.name || "").replace(/^WA\s+/i, "").trim().split(/\s+/)[0] || "";
  nom = nom ? nom.charAt(0).toUpperCase() + nom.slice(1) : "";
  var ped = "tu pedido" + (c.n ? " #" + Number(c.n) : "") + (c.feria ? " (numero " + Number(c.feria) + ")" : "") + " de Ichiraku Ramen";
  var t = "Hola" + (nom ? " " + nom : "") + "! " + (c.kind === "delivery" ? ped.charAt(0).toUpperCase() + ped.slice(1) + " ya va en camino. Arigato por preferirnos!"
    : "Ya puedes retirar " + ped + ". Arigato!");
  return t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7e]/g, "");   // («María» → «Maria»)
}
function smsBoton(c, nom) {
  var lbl = ' aria-label="Mandarle un SMS a ' + esc(nom) + '"', cuerpo = icon("sms") + "<span>SMS</span>";
  if (!smsDirecto()) return '<button type="button" class="cli-sms" data-cli-sms="' + Number(c.id) + '"' + lbl + ">" + cuerpo + "</button>";
  return '<a class="cli-sms" href="sms:+' + String(c.wa).replace(/\D/g, "") + "?&amp;body=" + encodeURIComponent(smsTexto(c)) + '"' + lbl + ">" + cuerpo + "</a>";
}
// PC o tablet: el QR (formato SMSTO, el que entienden las cámaras del iPhone y de Android) más el número y el texto para copiar
var smsActual = null, smsLib = null;
function smsCargarQr() {
  if (window.qrcode) return Promise.resolve();
  if (!smsLib) smsLib = new Promise(function (ok, no) {
    var s = document.createElement("script"); s.src = "vendor/qrcode-generator-1.4.4/qrcode.js";
    s.onload = function () { if (window.qrcode) ok(); else { smsLib = null; no(new Error("qr")); } };
    s.onerror = function () { s.remove(); smsLib = null; no(new Error("qr")); };   // (se reintenta al volver a tocar «SMS»)
    document.head.appendChild(s);
  });
  return smsLib;
}
function smsSvg(dato) {
  var qr = window.qrcode(0, "M"); qr.addData(dato); qr.make();
  var n = qr.getModuleCount(), q = 4, t = n + q * 2, d = "";
  for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) if (qr.isDark(r, k)) d += "M" + (k + q) + " " + (r + q) + "h1v1h-1z";
  return '<svg viewBox="0 0 ' + t + " " + t + '" aria-hidden="true"><rect width="' + t + '" height="' + t + '" fill="#fff"/><path d="' + d + '" fill="#000" shape-rendering="crispEdges"/></svg>';
}
function smsAbrir(id) {
  var c = (cliCache || []).find(function (x) { return Number(x.id) === id; });
  if (!c || !c.wa) return;
  if (!$("smsDlg")) { toast("Recarga la página para usar el SMS."); return; }
  var num = "+" + String(c.wa).replace(/\D/g, ""), txt = smsTexto(c), quien = String(c.name || "").trim();
  smsActual = { num: num, txt: txt };
  $("smsTit").textContent = quien ? "SMS para " + quien : "SMS al cliente";
  $("smsNum").textContent = c.tel || num;
  $("smsTexto").textContent = txt;
  var box = $("smsQr"); box.textContent = "Preparando el código…"; box.classList.remove("sms-qr-err");
  if (!$("smsDlg").open) $("smsDlg").showModal();
  smsCargarQr().then(function () {
    if (!smsActual || smsActual.txt !== txt) return;
    box.innerHTML = smsSvg("SMSTO:" + num + ":" + txt);
  }).catch(function () { box.textContent = "No se pudo mostrar el código. Copia el número y el texto."; box.classList.add("sms-qr-err"); });
}
function smsCopiar(t, que) {
  var listo = function () { toast(que + " copiado"); }, viejo = function () {
    var a = document.createElement("textarea"); a.value = t; a.setAttribute("readonly", ""); a.style.position = "fixed"; a.style.opacity = "0";
    ($("smsDlg") || document.body).appendChild(a); a.select(); var bien = false; try { bien = document.execCommand("copy"); } catch (e) { /* nada */ }
    a.remove(); if (bien) listo(); else toast("No se pudo copiar: escríbelo a mano.", true);
  };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(listo, viejo); else viejo();
}
if ($("smsDlg")) {
  $("smsCerrar").addEventListener("click", function () { $("smsDlg").close(); });
  $("smsDlg").addEventListener("close", function () { smsActual = null; });
  $("smsCopiaNum").addEventListener("click", function () { if (smsActual) smsCopiar(smsActual.num, "Número"); });
  $("smsCopiaTexto").addEventListener("click", function () { if (smsActual) smsCopiar(smsActual.txt, "Texto"); });
}
function hora12(ts) {   // la hora de Caracas (UTC−4, sin horario de verano), «2:45 pm»
  var d = new Date(new Date(ts).getTime() - 4 * 3600000), h = d.getUTCHours(), m = d.getUTCMinutes();
  return (h % 12 || 12) + ":" + (m < 10 ? "0" : "") + m + (h < 12 ? " am" : " pm");
}
function drawClientes(forzar) {
  if (forzar || !cliCache || Date.now() - cliAt > 20000) {
    cliAt = Date.now();
    rpc("pos_clientes_hoy").then(function (l) { cliCache = l || []; cliErr = ""; if (cur.area === "Clientes") pintarClientes(); })
      .catch(function (e) { cliErr = "No se pudo cargar la lista" + (e && e.message ? ": " + e.message : "") + ". Se vuelve a intentar sola."; if (cur.area === "Clientes") pintarClientes(); });
  }
  pintarClientes();
}
function cliTipo(c) {
  var l = String(c.label || "");
  return c.kind === "llevar" ? "Para llevar" : c.kind === "delivery" ? (l.indexOf("Yummy") === 0 ? "Yummy" : "Delivery") : l.replace(/^Feria\s*/, "Feria ");
}
function cliFila(c) {
  var nom = c.name || (c.kind === "delivery" ? String(c.label || "") : "") || "Sin nombre", tel = "";
  if (c.tel) tel = '<a class="cli-tel" href="tel:' + (c.wa ? "+" + esc(c.wa) : esc(String(c.tel).replace(/[^0-9+]/g, ""))) + '" aria-label="Llamar a ' + esc(nom) + '">' + icon("tel") + "<span>" + esc(c.tel) + "</span></a>" +
    (c.wa ? waEnlace(c, nom) + icon("chat") + "<span>WhatsApp</span></a>" + smsBoton(c, nom) : "");
  else if (c.abierta && c.kind === "llevar") tel = '<button type="button" class="cli-add" data-cli-tel="' + Number(c.id) + '">' + icon("tel") + "<span>Anotar teléfono</span></button>";
  else tel = '<span class="cli-sin">' + (c.sin_datos ? "No dejó sus datos" : "Sin teléfono") + "</span>";
  // Modo evento (Edgar, 19/12): «fila 2, por pagar»: la caja lo busca por su carnet o su nombre y lo abre para cobrarle
  var cobrar = c.abierta ? '<button type="button" class="cli-cobrar" data-cli-cobrar="' + Number(c.id) + '">' + icon("cash") + "<span>Ir a cobrar</span></button>" : "";
  // Feria (Edgar, 19/12: se confundían la «Orden #» y el número que se le entrega al cliente): en grande va solo el N.º del
  // cliente y la orden no se muestra
  var cn = c.feria ? '<small>N.º</small>' + Number(c.feria) : c.n ? "#" + Number(c.n) : "—";
  return '<li class="cli' + (c.abierta ? "" : " cerrada") + '"><span class="cli-n' + (c.feria ? " cli-nf" : "") + '">' + cn + '</span><span class="cli-q"><b>' + esc(nom) + "</b><small>" +
    esc(cliTipo(c)) + " · pidió a las " + hora12(c.at) + (c.maid ? " · " + esc(c.maid) : "") + (c.abierta ? "" : " · cobrado") +
    '</small></span><span class="cli-acc">' + tel + "</span>" + cobrar + "</li>";
}
function pintarClientes() {
  var l = cliCache, body = $("areaBody");
  if (!l) {
    var h0 = '<p class="muted" data-clis="1">' + (cliErr ? esc(cliErr) : "Cargando…") + "</p>";
    if (h0 !== cliHtml || !cliPuesta()) { cliHtml = h0; body.innerHTML = h0; }
    return;
  }
  // La tarjeta con el buscador se pone una sola vez: las vueltas solo cambian la lista (así no se pierde lo que se escribe)
  if (!cliPuesta() || !$("cliBusca")) {
    body.innerHTML = '<div class="card clis-card" data-clis="1"><div class="row between clis-top"><div><h3>Clientes de hoy</h3><span class="muted">Para llevar, delivery y Feria. Toca el número para llamar, o «WhatsApp» o «SMS» para escribirle.</span></div>' +
      '<span class="clis-cuenta" id="clisCuenta"></span></div>' +
      '<input type="search" id="cliBusca" class="cli-busca" placeholder="Busca por carnet o nombre" autocomplete="off" aria-label="Buscar por carnet, número de pedido o nombre">' +
      '<div id="clisLista"></div></div>';
    $("cliBusca").value = cliBusca; cliHtml = "";
  }
  var f = cliFiltra(l), con = l.filter(function (c) { return c.tel; }).length;
  $("clisCuenta").textContent = l.length + (l.length === 1 ? " pedido · " : " pedidos · ") + con + " con teléfono";
  // Modo evento: quien cobra lo enciende o lo apaga aquí (encendido, también arriba en la Feria)
  var h = '<div class="sol-cli"><span>Pedidos desde el QR (modo evento): <b>' + (SOL.on ? "encendidos" : "apagados") + "</b></span>" +
        '<button type="button" data-sol-modo="1"' + (SOL.on ? "" : ' class="primary"') + ">" + (SOL.on ? "Apagar" : "Encender") + "</button></div>" +
      (esPC() ? '<div class="wa-pc"><span>WhatsApp en esta PC:</span><button type="button" data-wapc="web"' + (waModo() === "web" ? ' class="on"' : "") +
        '>WhatsApp Web</button><button type="button" data-wapc="app"' + (waModo() === "app" ? ' class="on"' : "") + ">App de escritorio</button></div>" : "") +
      (cliErr ? '<p class="muted" style="color:var(--danger)">' + esc(cliErr) + "</p>" : "") +
      (f.length ? '<ul class="clis">' + f.map(cliFila).join("") + "</ul>"
        : l.length ? '<p class="muted cli-nada">Nadie con «' + esc(cliBusca.trim()) + "» hoy. Prueba con el número del carnet o el nombre.</p>"
        : '<p class="muted">Todavía no hay pedidos para llevar, delivery ni de la Feria hoy.</p>');
  // (otra zona dibuja encima: entonces la lista ya no está y se vuelve a poner)
  if (h === cliHtml) return;
  cliHtml = h; $("clisLista").innerHTML = h;
}
function cliPuesta() { var b = $("areaBody").firstElementChild; return !!b && b.hasAttribute("data-clis"); }
// Buscar (modo evento): un número solo es el del carnet de la Feria o el del pedido; si no, el nombre (sin acentos) o el teléfono
var cliBusca = "";
function cliNorm(t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
function cliFiltra(l) {
  var t = cliNorm(cliBusca).trim();
  if (!t) return l;
  if (/^#?\d{1,3}$/.test(t)) {
    var n = Number(t.replace("#", ""));
    return l.filter(function (c) { return Number(c.feria) === n || Number(c.n) === n; })
      .sort(function (a, b) { return (Number(b.feria) === n ? 1 : 0) - (Number(a.feria) === n ? 1 : 0); });   // el carnet primero
  }
  var dig = t.replace(/\D/g, "");
  return l.filter(function (c) {
    return cliNorm(c.name || c.label).indexOf(t) >= 0 || (dig.length >= 4 && String(c.tel || "").replace(/\D/g, "").indexOf(dig) >= 0);
  });
}
$("areaBody").addEventListener("input", function (e) {
  if (e.target.id !== "cliBusca") return;
  cliBusca = e.target.value; pintarClientes();
});
// Anotar el teléfono de un para llevar abierto desde «Clientes»
function cliAnotarTel(id) {
  ask({ title: "Teléfono del cliente", help: "Para llamarlo o escribirle cuando su pedido esté listo (por ejemplo 0414 1234567).", value: "", type: "tel" }).then(function (t) {
    if (t === null || !t.trim()) return;
    return rpc("pos_set_phone", { p_order: id, p_phone: t }).then(function (r) { toast("Teléfono anotado: " + r); drawClientes(true); });
  }).catch(fail);
}
// Nuevo pedido para llevar: el nombre y, si lo da, el teléfono (Edgar, 19/12). Sin internet el teléfono no se guarda: se anota al cobrar.
function togoForm() {
  if (!$("togoDlg")) {   // (una pos.html vieja, sin la ventana nueva: el nombre solo, como antes)
    ask({ title: "Nuevo pedido para llevar", help: "Nombre del cliente (opcional)", value: "" }).then(function (name) {
      if (name === null) return;
      return rpc("pos_open", { p_table: null, p_label: name }).then(openOrder);
    }).catch(fail);
    return;
  }
  $("tgName").value = ""; $("tgPhone").value = ""; $("tgErr").textContent = ""; $("tgOk").disabled = false;
  $("togoDlg").showModal(); setTimeout(function () { $("tgName").focus(); }, 50);
}
if ($("togoDlg")) {
$("tgCancel").addEventListener("click", function () { $("togoDlg").close(); });
["tgName", "tgPhone"].forEach(function (id) { $(id).addEventListener("input", function () { $("tgErr").textContent = ""; }); });
$("tgName").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); $("tgPhone").focus(); } });
$("tgPhone").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); $("tgOk").click(); } });
$("tgOk").addEventListener("click", function () {
  if ($("tgOk").disabled) return;
  var name = $("tgName").value.trim(), tel = $("tgPhone").value.trim(), dig = tel.replace(/\D/g, "");
  if (dig && dig.length < 10) { $("tgErr").textContent = "Ese teléfono está incompleto: escribe los 11 números (por ejemplo 0414 1234567)."; return; }
  if (dig.length > 15) { $("tgErr").textContent = "Ese teléfono tiene demasiados números."; return; }
  $("tgOk").disabled = true; $("togoDlg").close();
  rpc("pos_open", { p_table: null, p_label: name }).then(function (id) {
    var sinRed = typeof SR !== "undefined" && SR.on;
    var p = dig && !sinRed ? rpc("pos_set_phone", { p_order: id, p_phone: tel }).catch(function (e) { toast("El pedido se abrió, pero el teléfono no se guardó" + (e && e.message ? ": " + e.message : "")); }) : Promise.resolve();
    return p.then(function () { return openOrder(id); });
  }).catch(fail);
});
}
function tableCard(o, title, attr) {
  var at = o.atiende && !attMine(o.atiende) ? o.atiende : null;  // alguien está tomando el pedido ahora mismo
  var m = Math.round((Date.now() - new Date(o.opened_at).getTime()) / 60000), cls = (o.precuenta_at ? "bill" : "busy") + (o.pending ? " has-pend" : "") + (num(o.ready) + num(o.ready_x) ? " has-ready" : "") + (at ? " att" : "");
  // Pidió la cuenta: los minutos que lleva esperando van grandes (d6)
  return '<button type="button" class="' + cls + '" ' + attr + '><span class="st">' + (at ? "Tomando pedido" : o.precuenta_at ? "Pidió la cuenta" : o.items ? "Comiendo" : "Abierta") + '</span><span class="num">' + title + feriaNumHtml(o) + "</span>" +
    clienteMesaHtml(o) + (at ? '<span class="pill att">' + esc(at.name || "Alguien") + "</span>" : "") +
    '<span class="amt">' + ref(num(o.total) - num(o.paid)) + "</span>" +
    (o.precuenta_at ? "<small>" + esc(o.opened_by || "") + '</small><span class="cuenta' + (minsSince(o.precuenta_at) >= CUENTA_AVISO_MIN ? " late" : "") + '"><span class="vh">cuenta hace </span>' + mins(o.precuenta_at) + "</span>"
                    : "<small>" + esc(o.opened_by || "") + " · " + '<span class="' + (m >= 60 ? "late" : "") + '">' + mins(o.opened_at) + "</span></small>") + badges(o) + "</button>";
}
function minsSince(t) { return Math.round((Date.now() - new Date(t).getTime()) / 60000); }
// Pedir la cuenta y pagar tomaba 8 minutos en promedio (semana del 14/11): a los 5 ya se avisa
var CUENTA_AVISO_MIN = 5;
function waitInfo(o) {
  if (o.precuenta_at && num(o.total) - num(o.paid) > 0.02 && minsSince(o.precuenta_at) >= CUENTA_AVISO_MIN) return "pidió la cuenta hace " + minsSince(o.precuenta_at) + " min";
  if (!o.items && minsSince(o.opened_at) >= 10) return "sin pedido hace " + minsSince(o.opened_at) + " min";
  return "";
}
$("areaBody").addEventListener("click", function (e) {
  var b = e.target.closest("[data-entregar]"); if (!b) return;
  b.disabled = true;
  rpc("pos_served", { p_order: Number(b.dataset.entregar) }).then(function () { toast(b.dataset.kind === "delivery" ? "Despachado" : "Entregado: sale de la pantalla de pedidos listos"); return refreshState(); })
    .catch(function (er) { b.disabled = false; fail(er); });
});
$("served").addEventListener("click", function () {
  rpc("pos_served", { p_order: cur.order }).then(function (n) { toast(n ? "Listo: " + n + " servido" + (n === 1 ? "" : "s") : "Nada pendiente"); show("served", false); return refreshState(); }).catch(fail);
});
// Platos listos en la mesa: los extras aparte (S15: un ramen con dos extras decía «3 listos»)
function listosTxt(o) {
  var p = num(o.ready), x = num(o.ready_x);
  return p ? p + (p === 1 ? " listo" : " listos") + (x ? " +" + x + (x === 1 ? " extra" : " extras") : "") : x ? x + (x === 1 ? " extra listo" : " extras listos") : "";
}
// Feria (Edgar, 14/12): el número que tiene el cliente para ubicarlo
function feriaNumHtml(o) { return o && o.feria_num ? '<span class="fnum" title="Número que tiene el cliente">N.º ' + Number(o.feria_num) + "</span>" : ""; }
function feriaNumTxt(o) { return o && o.feria_num ? " · N.º " + Number(o.feria_num) : ""; }
// Mesa de adentro aceptada desde el QR (Edgar, 21/12): el nombre que el cliente escribió en la carta, debajo del número de la
// mesa (en la Feria lo ubica su carnet)
function clienteMesaHtml(o) {
  var t = o && o.kind === "mesa" && o.customer ? tableById(o.table_id) : null;
  return t && t.area !== "Feria" ? '<span class="tnom" title="Cliente del pedido desde el QR">' + esc(o.customer) + "</span>" : "";
}
function badges(o) {
  return (listosTxt(o) ? '<span class="pill ready">🍜 ' + listosTxt(o) + "</span>" : "") + (waitInfo(o) ? '<span class="pill wait">esperando</span>' : "") + (o.pending ? '<span class="pend">sin enviar</span>' : "") + (num(o.paid) > 0 ? '<span class="pill paid">abonó ' + ref(num(o.paid)) + "</span>" : "");
}
function tableById(id) { return ST && ST.tables.find(function (t) { return t.id === id; }); }
function entregarDe(kind) { return ((ST && ST.entregar) || []).filter(function (x) { return (x.kind || "llevar") === kind; }); }
function mins(ts) { var m = Math.max(0, Math.round((Date.now() - new Date(ts).getTime()) / 60000)); return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + (m % 60) + " min"; }
$("areas").addEventListener("click", function (e) {
  var b = e.target.closest("[data-area]"); if (!b) return;
  cur.area = b.dataset.area; try { localStorage.setItem("pos-area", cur.area); } catch (e2) {}
  drawTables();
});
$("areaBody").addEventListener("click", function (e) {
  var b = e.target.closest("button, tr[data-order]"); if (!b) return;
  if (b.id === "newDeliv") { delivForm(null); return; }
  if (b.id === "newTogo") { togoForm(); return; }
  if (b.dataset.cliTel) { cliAnotarTel(Number(b.dataset.cliTel)); return; }
  if (b.dataset.cliSms) { smsAbrir(Number(b.dataset.cliSms)); return; }
  if (b.dataset.cliCobrar) { cliBusca = ""; cliHtml = ""; if ($("cliBusca")) $("cliBusca").value = ""; openOrder(Number(b.dataset.cliCobrar)); return; }
  if (b.dataset.solOk) { solAceptar(Number(b.dataset.solOk)); return; }
  if (b.dataset.solNo) { solDescartar(Number(b.dataset.solNo)); return; }
  if (b.dataset.solModo) { solModo(); return; }
  if (b.dataset.wapc) { try { localStorage.setItem("pos-wa-pc", b.dataset.wapc); } catch (e2) {} cliHtml = ""; pintarClientes(); return; }
  if (b.dataset.order) openOrder(Number(b.dataset.order));
  else if (b.dataset.table) {
    var t = tableById(Number(b.dataset.table)), o = ST.orders.find(function (x) { return x.table_id === t.id; });
    if (o) openOrder(o.id);
    // Feria (Edgar, 12/12): al abrir se piden teléfono y nombre del cliente (o «sin datos» con el motivo)
    else rpc("pos_open", { p_table: t.id }).then(function (id) {
      // (sin internet no se piden: no se pueden guardar, como al cobrar)
      return openOrder(id).then(function () {
        if (t.area === "Feria" && cur.order === id && cur.data && !cur.data.client && !(typeof SR !== "undefined" && SR.on)) clientForm("feria");
      });
    }).catch(fail);
  }
});

// ---------------------------------------------------------------- Modo evento: pedidos desde el QR (Edgar, 19/12)
// «Fila 1, por aceptar»: el cliente arma su pedido en la carta y lo manda con su nombre; sale arriba en la Feria, el primero que
// llegó primero. La mesera lo llama por su nombre, le da el carnet (del 1 al 30) y lo acepta: se abre su pedido con lo que pidió y
// sale a cocina en el mismo paso (Edgar, 19/12); lo que le venda de más (entrada, bebida, postre) lo agrega y toca «Enviar».
// Después paga en caja con su carnet («Clientes» → buscar → «Ir a cobrar»). Si ya se sentó adentro (Tokio o Edo), la mesera
// elige «Mesa adentro» y toca su mesa: sin carnet, y paga en su mesa como cualquier mesa (Edgar, 21/12). Se pregunta cada 8 s
// con el modo evento encendido y cada minuto apagado; nunca con la pantalla apagada, sin internet ni con el servidor en pausa.
// Lo enciende o apaga quien cobra.
// Mesa del QR (Edgar, 22/12 y 23/12): cada mesa de Tokio y Edo tiene su propio QR. El pedido que llega de ahí trae su mesa: sale con
// la mesa en la lista (también arriba de Tokio o Edo, y suena en las tablets que están en esa zona) y al aceptarlo la ventana se abre
// con su mesa ya elegida (un toque). Si esa mesa ya tiene su cuenta abierta, se suma a esa cuenta.
// donde: «feria» o «mesa» (lo que eligió en la ventana de aceptar); mesa: la mesa de adentro que tocó; mesasHtml: lo último
// que se dibujó (solo se vuelve a dibujar si cambió: así no se pierde un toque)
var SOL = { on: false, lista: [], at: 0, vuela: false, firma: "", vistos: null, dlg: null, donde: "feria", mesa: null, mesasHtml: "" };
function solPedir() {
  if (SOL.vuela || !U) return;
  SOL.vuela = true;
  var falta = false;
  q(sb.rpc("pos_solicitudes")).then(function (r) {
    var lista = (r && Array.isArray(r.lista)) ? r.lista : [], firma = JSON.stringify([!!(r && r.on), lista]);
    // Las que llegan suenan en las tablets que están en la Feria (no las que ya estaban al abrir la tablet)
    var nuevas = SOL.vistos ? lista.filter(function (x) { return !SOL.vistos[x.id]; }) : [];
    SOL.vistos = {}; lista.forEach(function (x) { SOL.vistos[x.id] = 1; });
    SOL.on = !!(r && r.on); SOL.lista = lista;
    var oir = nuevas.filter(function (x) { return cur.area === "Feria" || (x.mesa && x.mesa.area === cur.area); });
    if (oir.length) {
      if (typeof SON !== "undefined") SON.tocar("whatsapp");
      if (navigator.vibrate) try { navigator.vibrate(150); } catch (e) {}
      toast(oir.length === 1 ? "Pedido nuevo desde el QR" + (oir[0].mesa ? " de " + oir[0].mesa.nombre : "") + ": " + oir[0].nombre : oir.length + " pedidos nuevos desde el QR");
    }
    if (firma !== SOL.firma) { SOL.firma = firma; if (ST && !$("tablesView").classList.contains("hidden")) drawTables(); }
  }).catch(function (e) {
    // (sin la función en la base todavía: no se vuelve a preguntar en una hora)
    falta = !!e && (e.code === "PGRST202" || /could not find the function/i.test(String(e.message || "")));
  }).then(function () { SOL.vuela = false; SOL.at = Date.now() + (falta ? 3600000 : 0); });
}
// Cada 8 s mirando la Feria (ahí se aceptan); en otra pantalla, cada 20 s (la pestaña Feria igual avisa cuántos esperan);
// apagado y sin nada esperando, cada minuto. Así las tablets no le preguntan de más a la base (Edgar, 19/12: «optimiza»)
setInterval(function () {
  if (!U || document.hidden || basePausa() || (typeof SR !== "undefined" && SR.on)) return;
  var cada = !(SOL.on || SOL.lista.length) ? 60000 : cur.area === "Feria" && $("orderView").classList.contains("hidden") ? 8000 : 20000;
  if (Date.now() - SOL.at >= cada) solPedir();
}, 2000);
function solDeZona(z) { return SOL.lista.filter(function (x) { return x.mesa && x.mesa.area === z; }); }
function solCard(zona) {
  if (!U) return "";
  var l = zona ? solDeZona(zona) : SOL.lista, caja = !!U.charge && !zona;
  // Apagado y sin nada esperando, la Feria queda como siempre (las 20 mesas a la vista): se enciende en «Clientes», que es de quien cobra.
  // En Tokio y Edo solo sale si hay pedidos del QR de sus mesas
  if (zona ? !l.length : !SOL.on && !l.length) return "";
  return '<div class="card sol-card"><div class="sol-top"><div><h3>Pedidos desde el QR' + (zona ? " · " + esc(zona) : "") + (l.length ? ' <span class="solcnt">' + l.length + "</span>" : "") + "</h3>" +
    '<span class="muted">' + (zona ? "Llegan con su mesa: tócalo, revísalo y acéptalo. Si la mesa ya tiene su cuenta, se suma a esa cuenta."
                             : SOL.on ? "Fila 1 · por aceptar. Llama al cliente por su nombre y acepta su pedido: dale su carnet o, si ya se sentó adentro, elige su mesa."
                                      : "Apagado: ya no llegan pedidos nuevos. Atiende los que quedan.") + "</span></div>" +
    (caja ? '<button type="button" class="sol-modo" data-sol-modo="1">' + (SOL.on ? "Apagar" : "Encender") + "</button>" : "") + "</div>" +
    (l.length ? '<ul class="sols">' + l.map(solFila).join("") + "</ul>" : '<p class="muted sol-vacio">No hay pedidos esperando. Los nuevos aparecen aquí solos.</p>') + "</div>";
}
function solPlato(x) { return fmtQ(x.qty) + "× " + x.name + (x.variant ? " " + x.variant : "") + (x.option ? " (" + x.option + ")" : ""); }
function solFila(s) {
  var it = s.items || [], res = it.slice(0, 3).map(solPlato).join(" · ") + (it.length > 3 ? " y " + (it.length - 3) + " más" : "");
  return '<li class="sol"><div class="sol-q"><b>' + (s.mesa ? '<span class="sol-qr">' + esc(s.mesa.nombre) + "</span>" : "") + esc(s.nombre) + "</b><small>Código " + esc(s.codigo) + " · hace " + mins(s.at) + (s.tel ? " · dejó su teléfono" : "") + "</small>" +
    '<span class="sol-it">' + esc(res) + "</span></div>" +
    '<div class="sol-acc"><b class="sol-amt">' + ref(s.subtotal) + '</b><button type="button" class="primary sol-ok" data-sol-ok="' + Number(s.id) + '">Aceptar</button>' +
    '<button type="button" class="sol-no" data-sol-no="' + Number(s.id) + '">Descartar</button></div></li>';
}
// Aceptar: el número del carnet que la mesera le da (el que tiene en la mano: no se sugiere uno, porque los carnets de los que ya
// pagaron siguen afuera hasta que reciben su comida). Se abre su pedido y, como en toda la Feria, se piden su teléfono y nombre.
// Arriba elige dónde está el cliente: «Feria (carnet)», como siempre (así empieza), o «Mesa adentro» (Edgar, 21/12).
function solAceptar(id) {
  var s = SOL.lista.find(function (x) { return x.id === id; });
  if (!s || !$("solDlg")) return;
  SOL.dlg = s; SOL.mesa = null; solDonde("feria", false);
  $("solTit").textContent = "Pedido de " + s.nombre;
  $("solSub").textContent = "Código " + s.codigo + " · llegó hace " + mins(s.at) + " · " + ref(s.subtotal) + " sin el servicio";
  $("solItems").innerHTML = (s.items || []).map(function (x) {
    var det = [x.variant, x.option].filter(Boolean).join(" · ");
    return '<li><b class="q">' + esc(fmtQ(x.qty)) + "×</b><span>" + esc(x.name) + (det ? "<small>" + esc(det) + "</small>" : "") +
      (x.notes ? '<small class="nota">Nota: ' + esc(x.notes) + "</small>" : "") + "</span></li>";
  }).join("");
  $("solNum").value = ""; $("solErr").textContent = ""; $("solOk").disabled = false;
  var us = solUsados();
  $("solUsados").textContent = us.length ? "Ya tienen carnet: " + us.map(function (u) { return u.n; }).join(" · ") : "";
  $("solDlg").showModal();
  // Pedido del QR de una mesa de adentro (Edgar, 23/12): la ventana se abre en «Mesa adentro» con su mesa ya elegida (un toque)
  var qr = solMesaQR(s);
  if (qr) { SOL.mesa = qr.id; solDonde("mesa", false); return; }
  // En el mismo toque, para que la Fire abra el teclado; y otra vez enseguida por si el navegador movió el foco
  $("solNum").focus();
  setTimeout(function () { if (document.activeElement !== $("solNum")) $("solNum").focus(); }, 60);
}
// La mesa de adentro de la que vino el pedido (su QR), si sigue en el mapa
function solMesaQR(s) {
  var t = s && s.mesa && tableById(Number(s.mesa.id));
  return t && t.area !== "Feria" && $("solMesa") ? t : null;
}
// Los carnets que ya tienen los pedidos abiertos (la base no deja repetirlos): se muestran para no darlos
function solUsados() {
  return ((ST && ST.orders) || []).filter(function (o) { return o.feria_num; })
    .map(function (o) { return { n: Number(o.feria_num), label: o.label || "" }; }).sort(function (a, b) { return a.n - b.n; });
}
// Lo que escribió, solo los números («07», «#7» o «7 » son el 7; también los números anchos de algunos teclados).
// NaN si no va del 1 al 30
function solNumLeido() {
  var v = String($("solNum").value || "").replace(/[\uFF10-\uFF19]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
    .replace(/\D+/g, "").replace(/^0+(?=\d)/, "");
  var n = v.length >= 1 && v.length <= 2 ? Number(v) : NaN;
  return n >= 1 && n <= 30 ? n : NaN;
}
// «Feria (carnet)» o «Mesa adentro». En la Feria, el cursor vuelve al número en el mismo toque (así la Fire abre el teclado);
// adentro el teclado se cierra y salen las mesas
function solDonde(d, enfocar) {
  if (!$("solMesa")) return;   // (una pos.html vieja, sin «Mesa adentro»: solo la Feria, como antes)
  var m = d === "mesa";
  SOL.donde = m ? "mesa" : "feria";
  [["solDondeFeria", !m], ["solDondeMesa", m]].forEach(function (x) { $(x[0]).classList.toggle("on", x[1]); $(x[0]).setAttribute("aria-checked", String(x[1])); });
  $("solFeria").hidden = m; $("solMesa").hidden = !m; $("solErr").textContent = "";
  if (m) { if (document.activeElement === $("solNum")) $("solNum").blur(); SOL.mesasHtml = ""; solMesasPintar(); }
  else if (enfocar) $("solNum").focus();
}
function solMesaNombre(t) { return t.area + " " + t.number; }
// Las mesas de adentro (las que no son de la Feria), por zona y en el orden del mapa. Las que tienen un pedido abierto salen
// «ocupada» y no se pueden tocar; si la que había tocado se ocupa mientras tanto (otra tablet), se suelta y lo dice.
function solMesasPintar() {
  if (!SOL || SOL.donde !== "mesa" || !$("solMesas") || !$("solDlg").open) return;
  var ts = ((ST && ST.tables) || []).filter(function (t) { return t.area !== "Feria"; }), zonas = [];
  var ocupada = function (t) { return ((ST && ST.orders) || []).some(function (o) { return o.table_id === t.id; }); };
  // (la mesa del QR del pedido se puede tocar aunque ya tenga su cuenta abierta: el pedido se suma a esa cuenta)
  var qr = SOL.dlg && solMesaQR(SOL.dlg), suya = qr ? qr.id : 0;
  var bloqueada = function (t) { return ocupada(t) && t.id !== suya; };
  ts.forEach(function (t) { if (zonas.indexOf(t.area) < 0) zonas.push(t.area); });
  var elegida = SOL.mesa && tableById(SOL.mesa);
  if (SOL.mesa && (!elegida || elegida.area === "Feria" || bloqueada(elegida))) {
    SOL.mesa = null;
    if (elegida) $("solErr").textContent = "La mesa " + solMesaNombre(elegida) + " se acaba de ocupar: elige otra.";
  }
  var txt = $("solMesa").querySelector(".sol-mesa-txt");
  if (txt) txt.textContent = qr ? "Este pedido vino del QR de " + solMesaNombre(qr) + (ocupada(qr) ? ": ya tiene su cuenta abierta y el pedido se suma a esa cuenta." : ": su mesa ya está elegida.") +
                                  " Si se cambió de mesa, toca la nueva."
                                : "Toca la mesa donde se sentó. No lleva carnet: paga en su mesa.";
  var h = zonas.length ? zonas.map(function (z) {
    return '<div class="sol-zona"><b>' + esc(z) + '</b><div class="sol-mesas">' + ts.filter(function (t) { return t.area === z; }).map(function (t) {
      var oc = bloqueada(t), on = SOL.mesa === t.id, esQR = t.id === suya;
      return '<button type="button" data-sol-mesa="' + Number(t.id) + '"' + (oc ? " disabled" : "") + (on ? ' class="on"' : esQR ? ' class="qr"' : "") + ' aria-pressed="' + on + '"' +
        ' aria-label="' + esc(solMesaNombre(t)) + (oc ? ", ocupada" : esQR ? ", la del QR" : "") + '"><b>' + Number(t.number) + "</b><small>" +
        (on ? (esQR && ocupada(t) ? "se suma" : "elegida") : oc ? "ocupada" : esQR ? "del QR" : "libre") + "</small></button>";
    }).join("") + "</div></div>";
  }).join("") : '<p class="muted">No hay mesas de adentro en el mapa.</p>';
  if (h !== SOL.mesasHtml) { SOL.mesasHtml = h; $("solMesas").innerHTML = h; }
}
// «Mesa adentro»: se abre en la mesa que tocó, con su nombre y su teléfono, y sale a cocina en el mismo paso (como en la Feria).
// Paga en su mesa como cualquier mesa: sus datos no se piden ahora (al abrir una mesa de adentro tampoco), sino al cobrar.
function solAceptarMesa(s) {
  var t = SOL.mesa && tableById(SOL.mesa);
  if (!t) { $("solErr").textContent = "Toca la mesa donde se sentó el cliente."; return; }
  var mesa = solMesaNombre(t), suma = ((ST && ST.orders) || []).some(function (o) { return o.table_id === t.id; });
  $("solOk").disabled = true;
  rpc("pos_solicitud_aceptar_mesa", { p_id: s.id, p_table: t.id }).then(function (pid) {
    $("solDlg").close();
    SOL.lista = SOL.lista.filter(function (x) { return x.id !== s.id; }); SOL.firma = ""; SOL.at = 0;
    return openOrder(pid).then(function () {
      if (cur.order !== pid) return;
      toast(mesa + (suma ? ": se sumó a su cuenta y ya salió a cocina" : ": ya salió a cocina") + ". Si pide algo más, agrégalo y toca «Enviar»");
    });
  }).catch(function (e) {
    var m = errMsg(e);
    $("solOk").disabled = false;
    if (/ya la atendió/.test(m)) { $("solDlg").close(); toast(m, true); SOL.firma = ""; SOL.at = 0; return; }
    $("solErr").textContent = m;
    // (otra tablet la acaba de abrir: el mapa se pone al día y esa mesa queda «ocupada» para elegir otra)
    if (/ocupada|no existe/.test(m)) { SOL.mesa = null; SOL.mesasHtml = ""; solMesasPintar(); refreshState().catch(function () {}); }
  });
}
if ($("solDlg")) {
$("solCancel").addEventListener("click", function () { $("solDlg").close(); });
$("solNum").addEventListener("input", function () { $("solErr").textContent = ""; });
$("solNum").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); $("solOk").click(); } });
if ($("solMesa")) {
  ["solDondeFeria", "solDondeMesa"].forEach(function (id) {
    $(id).addEventListener("click", function () { if (SOL.donde !== this.dataset.solDonde) solDonde(this.dataset.solDonde, true); });
  });
  $("solMesas").addEventListener("click", function (e) {
    var b = e.target.closest("[data-sol-mesa]"); if (!b || b.disabled) return;
    SOL.mesa = Number(b.dataset.solMesa); $("solErr").textContent = ""; solMesasPintar();
  });
}
$("solOk").addEventListener("click", function () {
  var s = SOL.dlg, n = solNumLeido();
  if (!s || $("solOk").disabled) return;
  if (SOL.donde === "mesa") { solAceptarMesa(s); return; }
  if (isNaN(n)) { $("solErr").textContent = "Escribe el número del carnet que le das: del 1 al 30."; $("solNum").focus(); return; }
  var usado = solUsados().find(function (u) { return u.n === n; });
  if (usado) { $("solErr").textContent = "El número " + n + " ya lo tiene " + (usado.label || "otro pedido abierto") + ": elige otro."; $("solNum").focus(); $("solNum").select(); return; }
  $("solNum").value = String(n);
  $("solOk").disabled = true;
  rpc("pos_solicitud_aceptar", { p_id: s.id, p_num: n }).then(function (pid) {
    $("solDlg").close();
    SOL.lista = SOL.lista.filter(function (x) { return x.id !== s.id; }); SOL.firma = ""; SOL.at = 0;
    return openOrder(pid).then(function () {
      if (cur.order !== pid) return;
      // (ya salió a cocina al aceptarlo: Edgar, 19/12; lo que pida de más sale como «+ AGREGADO»)
      toast("Carnet " + n + ": ya salió a cocina. Si pide algo más, agrégalo y toca «Enviar»");
      if (cur.data && !cur.data.client && !(typeof SR !== "undefined" && SR.on)) clientForm("feria");
    });
  }).catch(function (e) {
    var m = errMsg(e);
    $("solOk").disabled = false;
    if (/ya la atendió/.test(m)) { $("solDlg").close(); toast(m, true); SOL.firma = ""; SOL.at = 0; return; }
    $("solErr").textContent = m;
    if (/número/.test(m)) { $("solNum").focus(); $("solNum").select(); }
  });
});
}
function solDescartar(id) {
  var s = SOL.lista.find(function (x) { return x.id === id; });
  if (!s) return;
  if (!confirm("¿Descartar el pedido de " + s.nombre + " (código " + s.codigo + ")?\n\nÚsalo si está repetido o si el cliente ya no está.")) return;
  rpc("pos_solicitud_descartar", { p_id: id }).then(function () {
    toast("Descartado: " + s.nombre);
    SOL.lista = SOL.lista.filter(function (x) { return x.id !== id; }); SOL.firma = ""; SOL.at = 0; drawTables();
  }).catch(function (e) { SOL.firma = ""; SOL.at = 0; fail(e); });
}
function solModo() {
  var on = !SOL.on;
  if (!confirm(on ? "¿Encender los pedidos desde el QR?\n\nLos clientes van a poder mandar su pedido desde la carta; llega aquí, a la Feria, para que una mesera lo acepte."
                  : "¿Apagar los pedidos desde el QR?\n\nLa carta deja de recibir pedidos. Los que ya llegaron siguen aquí hasta que se acepten o se descarten.")) return;
  rpc("pos_modo_evento", { p_on: on }).then(function (r) {
    SOL.on = !!r; SOL.firma = ""; SOL.at = 0;
    toast(SOL.on ? "Pedidos desde el QR: encendidos" : "Pedidos desde el QR: apagados"); drawTables();
  }).catch(fail);
}
