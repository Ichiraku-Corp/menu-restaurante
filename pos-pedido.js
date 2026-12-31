// Pedido, cliente, delivery y cuenta dividida
"use strict";
// ---------------------------------------------------------------- Mesa ocupada
// Quien tiene una mesa abierta queda «tomando el pedido» (el mapa lo muestra en las demás tablets). Si otra persona entra,
// se le pregunta; si entra igual, a la primera se le cierra la mesa y lo que tenía anotado queda en la mesa «sin enviar».
var ATT_ID = (function () {
  try { var k = sessionStorage.getItem("pos-att"); if (!k) { k = Math.random().toString(36).slice(2, 10); sessionStorage.setItem("pos-att", k); } return k; }
  catch (e) { return Math.random().toString(36).slice(2, 10); }
})();
function attDev() { return ((devName() || "Tablet") + " #" + ATT_ID).slice(0, 60); }
function attOff() { return typeof SR !== "undefined" && SR.on; }  // sin internet no aplica
function attMine(a) { return !!a && !!U && a.id === U.id && a.dev === attDev(); }
function attCall(id, tomar) { return attOff() || !U ? Promise.resolve({ ok: true }) : rpc("pos_atender", { p_order: id, p_device: attDev(), p_tomar: !!tomar }); }
// Lo anotado, listo para pos_add. Cada extra va detrás de su plato: "extra_de" es la posición del plato en esta lista
// (los marcados en la ventanita, uno por plato; y los que se agregan después desde «Extras») o "extra_de_item" si el plato ya estaba en la cuenta.
function cartItems() {
  var out = [];
  cur.cart.forEach(function (c) {
    if (c.para && c.para.cart) return;   // van detrás de su plato
    var it = { dish_id: c.dish.id, variant: c.variant, option: c.option, notes: c.notes, qty: c.qty };
    if (c.para && c.para.item) it.extra_de_item = c.para.item;
    // Sin internet (auditoría 30/11, S6): un plato anotado o enviado sin internet se identifica en la tablet (lid) o por su
    // comanda en la laptop (envío y posición); «para» es lo que imprime la comanda de la laptop
    if (c.para && c.para.lid) it.extra_de_lid = c.para.lid;
    if (c.para && c.para.envio) { it.extra_de_envio = c.para.envio; it.extra_de_pos = c.para.pos; }
    if (c.para && !c.para.cart && attOff()) it.para = c.para.label;
    out.push(it);
    var ix = out.length - 1;
    (c.extras || []).forEach(function (x) { out.push({ dish_id: x.id, variant: "", option: "", notes: "", qty: c.qty, extra_de: ix }); });
    cur.cart.forEach(function (e) { if (e.para && e.para.cart === c) out.push({ dish_id: e.dish.id, variant: "", option: "", notes: e.notes, qty: e.qty, extra_de: ix }); });
  });
  return out;
}
// Platos y extras por separado (auditoría 30/11, S15): un ramen con huevo y pollo es «1 plato + 2 extras», no «3 platos»
function platosTxt(p, x) {
  p = num(p); x = num(x);
  var a = p ? p + (p === 1 ? " plato" : " platos") : "", b = x ? x + (x === 1 ? " extra" : " extras") : "";
  return a && b ? a + " + " + b : a || b;
}
// Lo anotado en la pantalla (cada extra es su línea, como en el servidor)
function carritoCuenta(cart) {
  var p = 0, x = 0;
  (cart || cur.cart).forEach(function (c) { if (c.para) x++; else p++; x += (c.extras || []).length; });
  return { p: p, x: x, n: p + x };
}
// Lo que falta enviar a cocina: lo anotado en la pantalla y lo guardado «sin enviar» en la cuenta
function sinEnviar() {
  var c = carritoCuenta(), p = c.p, x = c.x;
  ((cur.data && cur.data.items) || []).forEach(function (i) { if (i.status === "pendiente") { if (i.extra_de) x++; else p++; } });
  return { p: p, x: x, n: p + x };
}
function quitarCarrito(c) { cur.cart = cur.cart.filter(function (e) { return e !== c && !(e.para && e.para.cart === c); }); }
// Un envío a cocina que quedó sin respuesta (pudo haber llegado: un 524 lo escondía) y después se anotó algo más (auditoría 31/12):
// antes salía todo junto con otro número y lo del primer envío se repetía. Ahora primero sale otra vez ese envío, con su mismo
// número (si ya había llegado, el servidor no lo repite) y solo con lo que sigue en la pantalla; lo anotado después, aparte.
// Devuelve { dd, items: ese envío con su número, lineas: [{ c, qty }] } o null (no hay envío dudoso, o es igual a la pantalla).
function carritoDe(lineas) {
  // Lo anotado de esas líneas con esas cantidades, como lo arma cartItems (cada extra detrás de su plato)
  var copia = new Map();
  lineas.forEach(function (x) { if (x.qty > 0) copia.set(x.c, Object.assign({}, x.c, { qty: x.qty })); });
  copia.forEach(function (k) { if (k.para && k.para.cart) k.para = Object.assign({}, k.para, { cart: copia.get(k.para.cart) || null }); });
  var guardado = cur.cart, out;
  cur.cart = Array.from(copia.values());
  try { out = cartItems(); } finally { cur.cart = guardado; }
  return out;
}
function dudosoPartir(id) {
  var dd = typeof SR !== "undefined" && SR.dudoso;
  if (!dd || dd.order !== id || !dd.envia || !dd.lineas || dd.items === srItemsKey(cartItems())) return null;
  var lineas = dd.lineas.filter(function (x) { return cur.cart.indexOf(x.c) >= 0 && x.c.qty > 0; })
    .map(function (x) { return { c: x.c, qty: Math.min(x.qty, x.c.qty) }; });
  if (!lineas.length) return null;
  return { dd: dd, items: carritoDe(lineas).map(function (i) { return Object.assign({}, i, { envio: dd.envio }); }), lineas: lineas };
}
// Lo anotado en la pantalla sin esas cantidades (lo que se anotó después del envío dudoso)
function carritoSin(lineas) {
  return carritoDe(cur.cart.map(function (c) {
    var x = lineas.find(function (y) { return y.c === c; });
    return { c: c, qty: x ? c.qty - x.qty : c.qty };
  }));
}
// Ese envío ya salió (o ya estaba): sale de la pantalla
function dudosoQuitar(p) {
  p.lineas.forEach(function (x) { x.c.qty -= x.qty; });
  cur.cart = cur.cart.filter(function (c) { return c.qty > 0 || !p.lineas.some(function (x) { return x.c === c; }); });
  if (SR.dudoso === p.dd) SR.dudoso = null;
}
// Lo anotado sin enviar no se pierde al dejar la cuenta («Mesas», el aviso de «Listo en cocina»): queda guardado en la mesa
// como «sin enviar», igual que al «Salir» (auditoría 30/11, S2: «Mesas» lo descartaba). Sin conexión queda en esta tablet y
// pasa a la mesa cuando vuelva. Si no se pudo guardar, vuelve a la pantalla. Devuelve si se guardó.
function guardarCarrito() {
  if (!U || !cur.order || !cur.cart.length) return Promise.resolve(true);
  // Si está saliendo a cocina, se espera a que termine (lo que salió ya no se guarda otra vez)
  if (sending) return new Promise(function (res) { var t = setInterval(function () { if (!sending) { clearInterval(t); res(guardarCarrito()); } }, 150); });
  var id = cur.order, lugar = cur.data ? cur.data.label : "la mesa", cart = cur.cart, items = cartItems(), cc = carritoCuenta(), cuanto = platosTxt(cc.p, cc.x), mesa = mesaInfo()();
  // Un envío a cocina que se cortó antes (mismo pedido y mismos platos) se reintenta con su número; si no, este guardado no es un envío
  var previo = typeof SR !== "undefined" && SR.dudoso && SR.dudoso.order === id && SR.dudoso.items === srItemsKey(items) && SR.dudoso.envia;
  // (31/12) Si después de ese envío se anotó algo más: lo de ese envío se guarda con su número (si ya había llegado, no se anota
  // otra vez) y lo demás aparte
  var rep = previo ? null : dudosoPartir(id), grupos = rep ? [rep.items, carritoSin(rep.lineas)].filter(function (g) { return g.length; }) : [items], hechos = 0;
  cur.cart = [];
  return grupos.reduce(function (p, g) { return p.then(function () { return rpc("pos_add", { p_order: id, p_items: g }).then(function () { hechos++; }); }); }, Promise.resolve()).then(function () {
    if (rep && SR.dudoso === rep.dd) SR.dudoso = null;
    notice("Lo que estaba anotado en " + lugar + " (" + cuanto + ") quedó guardado en la mesa como «sin enviar».", "ok");
    return true;
  }, function (e) {
    if (typeof SRH !== "undefined" && (errCrudo(e) === SR_CORTE || /Failed to fetch|NetworkError|Load failed|network/i.test(errCrudo(e)))) {
      if (!previo && !rep) SR.dudoso = null;   // se guarda «sin enviar»: no sale por la laptop como comanda
      grupos.slice(hechos).forEach(function (g) { SRH.pos_add({ p_order: id, p_items: g }); });
      notice("Sin conexión: lo que estaba anotado en " + lugar + " quedó guardado en esta tablet y pasa a la mesa cuando vuelva.", "ok");
      return true;
    }
    if (pedidoCerrado(e) && rescatarAnotado(id, mesa, lugar, cart)) return false;
    if (cur.order === id) { cur.cart = cart.concat(cur.cart); drawTicket(); }
    notice("No se pudo guardar lo anotado en " + lugar + " (" + cuanto + "): " + errMsg(e) + ". Sigue en tu pantalla: revísalo y envíalo.", "err");
    return false;
  });
}
// El pedido se cerró (lo cobraron, lo anularon o lo juntaron) mientras alguien tenía platos anotados sin enviar: en vez de
// dejarlos colgados en una cuenta que ya no acepta nada, se ofrece pasarlos a una cuenta nueva del mismo lugar
// (revisión de Sentry del 14/12: «No se pudo guardar lo anotado… El pedido ya está cerrado»).
function pedidoCerrado(e) { return /pedido ya está cerrado/i.test(errMsg(e)); }
// La mesa o el nombre de la cuenta abierta, leído ahora (al cerrarse, cur.data ya no sirve)
function mesaInfo() {
  var d = cur.data, info = d ? { table_id: d.table_id || null, label: d.label || "", kind: d.kind || "" } : null;
  return function () { return info; };
}
function rescatarAnotado(id, mesaDe, lugar, cart) {
  var info = typeof mesaDe === "function" ? mesaDe() : mesaDe, cc = carritoCuenta(cart), cuanto = platosTxt(cc.p, cc.x);
  if (!cart.length || !info || !U) return false;
  // Solo mesas y «para llevar» se pueden reabrir aquí; un delivery necesita sus datos
  if (!info.table_id && (info.kind === "delivery" || /^(Delivery|Yummy)/.test(info.label))) return false;
  var abierta = info.table_id && ST && ST.orders.find(function (x) { return x.table_id === info.table_id && x.id !== id; });
  var pregunta = "El pedido de " + lugar + " ya se cerró (lo cobraron o lo anularon), y tenías " + cuanto +
    " anotado sin enviar.\n\n" + (abierta ? "¿Pasarlo a la cuenta que está abierta ahora en " + lugar + "?" : "¿Abrir una cuenta nueva en " + lugar + " con lo anotado?") +
    "\n\nSi dices que no, se descarta.";
  if (!confirm(pregunta)) { if (cur.order === id) goTables(true); toast("Lo anotado (" + cuanto + ") se descartó"); return true; }
  var nueva = abierta ? Promise.resolve(abierta.id)
    : info.table_id ? rpc("pos_open", { p_table: info.table_id })
    : rpc("pos_open", { p_table: null, p_label: String(info.label || "").replace(/^Para llevar(: *)?/, "").trim() });
  nueva.then(function (oid) {
    return openOrder(oid).then(function () {
      if (cur.order !== oid) return;
      cur.cart = cart.concat(cur.cart); drawTicket();
      notice("Lo anotado pasó a " + (abierta ? "la cuenta abierta" : "una cuenta nueva") + " de " + lugar + ". Revísalo y envíalo a cocina.", "ok");
    });
  }).catch(function (e) {
    notice("No se pudo abrir otra cuenta en " + lugar + ": " + errMsg(e) + ". Anota de nuevo: " +
      cart.map(function (c) { return fmtQ(c.qty) + " " + c.dish.name + (c.variant ? " " + c.variant : ""); }).join(", ") + ".", "err");
  });
  return true;
}
var attLost = null;
// El aviso de «estoy en esta mesa» (cada 8 s) va de a uno (inicios de sesión lentos, Edgar 14/12): con la base lenta, el
// siguiente ya no sale mientras el anterior no haya vuelto. Antes se sumaban y hacían fila en la base (13/12 a las 21:41).
var ATT_PIDE = { vuela: null, desde: 0 };
function attBeat() {
  if (!U || !cur.order || document.hidden || attOff()) return;
  if (attLost) { attClose(); return; }
  if (pideEnCamino(ATT_PIDE)) return;
  var id = cur.order, u = U, p = attCall(id, false);
  ATT_PIDE.vuela = p; ATT_PIDE.desde = Date.now();
  var fin = function () { if (ATT_PIDE.vuela === p) ATT_PIDE.vuela = null; };
  p.then(fin, fin);
  p.then(function (r) { if (r && r.ok === false && cur.order === id) { attLost = r; attClose(); } }).catch(function (e) { pinViejo(e, u); /* sin señal: se reintenta */ });
}
function attClose() {
  if (!attLost || !cur.order) { attLost = null; return; }
  if (anyDialogOpen() || sending) return;  // en medio de un cobro, una anulación o un envío a cocina: se cierra al terminar
  var r = attLost, id = cur.order, lugar = cur.data ? cur.data.label : "la mesa", cart = cur.cart, items = cartItems(), n = items.reduce(function (s2, i) { return s2 + num(i.qty); }, 0), mesaDe = mesaInfo();
  // Ya se avisó que no se pudo guardar: mientras lo anotado siga en la pantalla no se reintenta solo (al enviarlo, se cierra)
  if (attFalla && attFalla.id === id && attFalla.por === r.por && cur.cart.length) { attLost = null; return; }
  attLost = null; cur.cart = []; drawTicket();   // lo anotado sale ya de la pantalla: no quedan botones de líneas que no existen
  (items.length ? rpc("pos_add", { p_order: id, p_items: items }) : Promise.resolve()).then(function () {
    goTables(true);
    notice(r.por + " entró a " + lugar + " y se te cerró la mesa." + (items.length ? " Lo que tenías anotado (" + fmtQ(n) + (n === 1 ? " plato" : " platos") + ") quedó guardado en la mesa como «sin enviar»." : ""), "err");
  }, function (e) {
    // No se pudo guardar (revisión del 25/11: igual decía «quedó guardado»): lo anotado sigue en la pantalla para no perderlo
    attFalla = { id: id, por: r.por };
    if (pedidoCerrado(e) && rescatarAnotado(id, mesaDe(), lugar, cart)) return;
    if (cur.order === id) { cur.cart = cart.concat(cur.cart); drawTicket(); }
    notice(r.por + " entró a " + lugar + ", pero lo que tenías anotado (" + cart.map(function (c) { return fmtQ(c.qty) + " " + c.dish.name + (c.variant ? " " + c.variant : ""); }).join(", ") +
      ") NO se pudo guardar en la mesa: " + errMsg(e) + ". Sigue en tu pantalla: revísalo y envíalo.", "err");
  });
}
var attFalla = null;   // {id, por}: mesa en la que no se pudo guardar lo anotado al cerrársela
setInterval(function () { if (!basePausa()) attBeat(); }, 8000);
document.addEventListener("visibilitychange", function () { if (!document.hidden) attBeat(); });

// ---------------------------------------------------------------- Pedido
function openOrder(id) {
  // Si la está atendiendo otra persona, se pregunta antes de entrar (si la función o la red fallan, se entra igual)
  return attCall(id, false).catch(function () { return { ok: true }; }).then(function (r) {
    if (!r || r.ok !== false) return showOrder(id);
    var o = ST && ST.orders.find(function (x) { return x.id === id; }), lugar = o ? o.label : "esta mesa";
    if (!confirm(r.por + " está tomando el pedido en " + lugar + ".\n\n¿Entrar igual? A " + r.por + " se le cerrará la mesa en su tablet; lo que anotó sin enviar queda guardado en la mesa.")) {
      refreshState().catch(function () {}); return null;
    }
    return attCall(id, true).catch(function () { return {}; }).then(function (r2) {
      if (r2 && r2.quitada_a) toast("Entraste a " + lugar + ": a " + r2.quitada_a + " se le cerró la mesa");
      return showOrder(id);
    });
  });
}
function showOrder(id) {
  if (typeof menuFresco === "function") menuFresco();
  cur.order = id; cur.cart = []; attLost = null; $("search").value = ""; moreOpen(false);
  if (MENU.top && MENU.top.length) cur.cat = "top";
  show("tablesView", false); show("orderView", true); syncBars(); $("orderGrid").classList.remove("show-menu");
  if (window.innerWidth <= 820) $("orderGrid").classList.add("show-menu");
  $("toggleMenu").textContent = $("orderGrid").classList.contains("show-menu") ? "Ver cuenta" : "Carta";
  drawMenu(); $("cats").scrollLeft = 0; return loadOrder(); // cada mesa empieza con las categorías al inicio («Lo más pedido»)
}
// La vuelta de 6 s no pide si ya va una consulta del pedido; y una respuesta que llega tarde no tapa a una más nueva
// (con el servidor lento, la de la vuelta podía llegar después de la de lo que se acaba de hacer: Parte 1, 12/12)
var ORD_PIDE = { vuela: null, desde: 0, n: 0, puesto: 0 };
function loadOrder() {
  if (!cur.order) return Promise.resolve();
  var id = cur.order, n = ++ORD_PIDE.n;
  var p = q(sb.rpc("pos_order", { p_order: id })), fin = function () { if (ORD_PIDE.vuela === p) ORD_PIDE.vuela = null; };
  ORD_PIDE.vuela = p; ORD_PIDE.desde = Date.now(); p.then(fin, fin);
  return p.then(function (d) {
    if (cur.order !== id) return;   // ya se pasó a otra mesa: esta respuesta (lenta) es de la anterior
    if (n < ORD_PIDE.puesto) return;   // ya se puso una respuesta más nueva
    ORD_PIDE.puesto = n;
    if (!d || d.status !== "abierta") { toast(d ? "Este pedido ya se cerró" : "Pedido no encontrado"); goTables(); return; }
    cur.data = d; drawTicket();
  }).catch(function (e) { if (cur.order === id) fail(e); });
}
setInterval(function () { if (U && cur.order && !document.hidden && !anyDialogOpen() && !pideEnCamino(ORD_PIDE) && !basePausa()) loadOrder(); }, 6000);
// «Enviar a cocina y salir»: el mismo «Enviar» de siempre y, cuando salió, a las mesas. Si no salió (sin respuesta de la base,
// el pedido cerrado…), se queda en la cuenta con su aviso, como al tocar «Enviar».
function enviarYSalir() {
  var id = cur.order, t0 = Date.now();
  $("send").click();
  var t = setInterval(function () {
    if (sending && Date.now() - t0 < 30000) return;
    clearInterval(t);
    if (cur.order === id && !cur.cart.length && !REENVIO.t) goTables();
  }, 150);
}
$("back").addEventListener("click", function () {
  var b = this;
  // Con platos anotados sin enviar (propuesta del 14/12, B2): se pregunta. Lo principal es enviarlos a cocina y salir; «Guardar
  // sin enviar» los deja en la mesa como «sin enviar», como antes (auditoría 30/11, S2: nunca se descartan). «Cancelar» sigue aquí.
  if (cur.cart.length) {
    if (b.disabled) return;
    var cc = carritoCuenta(), cuanto = platosTxt(cc.p, cc.x);
    var uno = cc.p + cc.x === 1;
    ask({ title: "Tienes " + cuanto + " sin enviar", help: uno ? "Cocina todavía no lo ve. Si lo guardas sin enviar, queda en la mesa en naranja hasta que alguien lo envíe."
                                                           : "Cocina todavía no los ve. Si los guardas sin enviar, quedan en la mesa en naranja hasta que alguien los envíe.",
          botones: [["enviar", "Enviar a cocina y salir"], ["guardar", "Guardar sin enviar", "sec"]] }).then(function (v) {
      if (v === "enviar") { enviarYSalir(); return; }
      if (v !== "guardar" || !cur.cart.length) return;
      b.disabled = true;
      guardarCarrito().then(function (ok) { b.disabled = false; if (ok) goTables(); });
    });
    return;
  }
  // mesa abierta por error: se borra sola al salir si no tiene platos
  if (cur.data && !cur.data.items.length) rpc("pos_drop_empty", { p_order: cur.order }).then(refreshState).catch(function () {});
  goTables();
});
$("toggleMenu").addEventListener("click", function () {
  var g = $("orderGrid"); g.classList.toggle("show-menu");
  this.textContent = g.classList.contains("show-menu") ? "Ver cuenta (" + (cur.cart.length + (cur.data ? cur.data.items.filter(function (i) { return i.status !== "anulado"; }).length : 0)) + ")" : "Carta";
});

// Cada categoría con el color de su maid, como en la carta: Miso (naranja) el ramen; Dango (rosa) bebidas y postres; Imo (amarillo) lo demás
function maidOf(catId) {
  var c = MENU.cats.find(function (x) { return x.id === catId; });
  var n = c ? c.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() : "";
  return /ramen/.test(n) ? "miso" : /bebida|postre|dulce|drink|jugo|batido|cafe/.test(n) ? "dango" : "imo";
}
// Postres y bebidas: el platito va blanco (sus fotos tienen fondo blanco y con el color de la maid se veían teñidas), igual que en la carta
function platoBlanco(catId) {
  var c = MENU.cats.find(function (x) { return x.id === catId; });
  return !!c && /postre|bebida/.test(c.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase());
}
// Emoji del plato (se guarda en dishes.attributes.emoji; por ahora los extras: 🍗 pollo, 🥓 panceta…)
function emojiOf(d) { var e = d && d.attributes && d.attributes.emoji; return typeof e === "string" ? e : ""; }
function drawMenu() {
  var term = $("search").value.trim().toLowerCase(), tops = (MENU.top || []).map(function (id) { return MENU.dishes.find(function (d) { return d.id === id; }); }).filter(Boolean);
  if (cur.cat === "top" && !tops.length) cur.cat = MENU.cats[0] && MENU.cats[0].id;
  $("cats").innerHTML = (tops.length ? '<button type="button" data-cat="top" class="topcat' + (!term && cur.cat === "top" ? " on" : "") + '">' + icon("star") + "<span>Lo más pedido</span></button>" : "") +
    MENU.cats.map(function (c) { return '<button type="button" data-cat="' + c.id + '" data-maid="' + maidOf(c.id) + '"' + (!term && cur.cat === c.id ? ' class="on"' : "") + ">" + esc(c.name) + "</button>"; }).join("");
  catsMas();
  var list = term ? MENU.dishes.filter(function (d) { return d.name.toLowerCase().indexOf(term) >= 0; })
    : cur.cat === "top" ? tops : MENU.dishes.filter(function (d) { return d.category_id === cur.cat; });
  $("dishes").innerHTML = list.map(function (d) {
    var img = platoImg(d), pr = d.available && promoOf(d);
    return '<button type="button" data-dish="' + d.id + '" data-maid="' + maidOf(d.category_id) + '"' + (platoBlanco(d.category_id) ? ' data-plato="blanco"' : "") + (d.available ? "" : " disabled") + (pr ? ' class="haspromo"' : "") + ">" + img + '<span class="tx"><b>' + esc(d.name) + "</b>" +
      "<span>" + (d.available ? (variantsOf(d) ? "desde " : "") + ref(minPrice(d)) : "Agotado") + "</span>" +
      (pr ? '<em class="promo">' + esc(promoTxt(pr)) + "</em>" : "") + "</span></button>";
  }).join("") || '<p class="muted">Sin resultados.</p>';
}
// La foto del plato en un platito del color de la maid de su categoría (también en «Platos agotados» de la caja)
function platoImg(d) {
  return '<span class="plate">' + (d.photo_url && /^(assets\/|data:image\/|https:\/\/)/.test(d.photo_url) ? '<img src="' + esc(d.photo_url) + '" alt="" loading="lazy">'
    : emojiOf(d) ? '<span class="ph emo" aria-hidden="true">' + esc(emojiOf(d)) + "</span>" : '<span class="ph">' + esc((isExtra(d) ? extraLabel(d) : d.name).charAt(0)) + "</span>") + "</span>";
}
$("search").addEventListener("input", drawMenu);
// Secciones que no caben: en la caja (pantalla ancha) van en dos filas; en la tablet se deslizan y un degradado a la
// derecha avisa que hay más. La rueda del mouse también las desliza.
function catsMas() { var c = $("cats"); c.classList.toggle("mas", c.scrollWidth - c.scrollLeft - c.clientWidth > 4); }
$("cats").addEventListener("scroll", catsMas, { passive: true });
window.addEventListener("resize", catsMas);
$("cats").addEventListener("wheel", function (e) {
  var c = $("cats");
  if (c.scrollWidth > c.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { c.scrollLeft += e.deltaY; e.preventDefault(); }
}, { passive: false });
$("cats").addEventListener("click", function (e) { var b = e.target.closest("[data-cat]"); if (!b) return; cur.cat = b.dataset.cat === "top" ? "top" : Number(b.dataset.cat); $("search").value = ""; drawMenu(); });
// Los platos más pedidos (últimos 30 días): se piden al entrar y cada 10 minutos
// Notas rápidas: las más usadas de cada plato y de toda la carta (pos_notas); se tocan en vez de escribirlas
var NOTAS = { platos: {}, todas: [] };
function loadNotas() { q(sb.rpc("pos_notas", { p_days: 60 })).then(function (r) { if (r) NOTAS = r; }).catch(function () { /* sin notas rápidas: se escriben */ }); }
function notasDe(dishId) {
  var out = [], seen = {};
  ((NOTAS.platos || {})[dishId] || []).concat(NOTAS.todas || []).forEach(function (t) { var k = String(t).toLowerCase(); if (!seen[k] && out.length < 8) { seen[k] = 1; out.push(t); } });
  return out;
}
// Dibuja las notas como botones; tocar una la agrega al campo (separada por coma) y tocarla otra vez la quita
function noteChips(box, list, input) {
  var parts = function () { return input.value.split(",").map(function (x) { return x.trim(); }).filter(Boolean); };
  var mark = function () { var on = parts().map(function (x) { return x.toLowerCase(); });
    Array.prototype.forEach.call(box.querySelectorAll("[data-nota]"), function (b) { b.classList.toggle("on", on.indexOf(b.dataset.nota.toLowerCase()) >= 0); }); };
  box.innerHTML = list.map(function (t) { return '<button type="button" data-nota="' + esc(t) + '">' + esc(t) + "</button>"; }).join("");
  box.onclick = function (e) {
    var b = e.target.closest("[data-nota]"); if (!b) return;
    var t = b.dataset.nota, ps = parts(), i = ps.map(function (x) { return x.toLowerCase(); }).indexOf(t.toLowerCase());
    if (i >= 0) ps.splice(i, 1); else ps.push(t);
    input.value = ps.join(", ").slice(0, 120); mark();
  };
  input.oninput = mark; mark();
}
function loadTopDishes() { q(sb.rpc("pos_top_dishes", { p_days: 30 })).then(function (ids) { MENU.top = ids || []; if (cur.order) drawMenu(); }).catch(function () { /* sin la lista: la carta funciona igual */ }); }
setInterval(function () { if (U) { loadTopDishes(); loadPromos(); loadNotas(); } }, 600000);
// «Más opciones»: dividir, descuento, mover y anular, plegados para que no estorben ni se toquen sin querer
function moreOpen(on) { $("moreBox").classList.toggle("hidden", !on); $("moreBtn").setAttribute("aria-expanded", on ? "true" : "false"); $("moreBtn").classList.toggle("on", !!on); }
$("moreBtn").addEventListener("click", function () {
  var on = $("moreBox").classList.contains("hidden"); moreOpen(on);
  if (on) $("moreBox").scrollIntoView({ block: "nearest" }); // en la tablet, «Anular» quedaba por debajo de la pantalla
});
$("moreBox").addEventListener("click", function (e) { if (e.target.closest("button")) setTimeout(function () { moreOpen(false); }, 0); });
// Toque rápido: un toque añade 1 del plato. Si el plato pide tamaño u opción, abre la ventana para elegir.
// Mantener presionado (o clic derecho en la laptop) abre la ventana completa: cantidad, opciones y nota.
// La nota también se agrega después tocando la línea en la cuenta.
var LONG = { t: 0, fired: false };
// ---------------------------------------------------------------- Extras (proteína, huevo, maíz…)
// Son platos de la categoría marcada «es_extra». Los platos de las categorías «con_extras» (Ramen, Especiales) los ofrecen en su
// ventanita; tocar un extra en la carta pregunta para cuál plato es. Cada extra va en su propia línea, colgada de su plato.
function catOf(d) { return d && (MENU.cats || []).find(function (c) { return c.id === d.category_id; }); }
function isExtra(d) { var c = catOf(d); return !!(c && c.es_extra); }
function takesExtras(d) { var c = catOf(d); return !!(c && c.con_extras); }
function extrasMenu() { return (MENU.dishes || []).filter(function (x) { return x.available && isExtra(x); }); }
function extraLabel(x) { var t = String(x.name).replace(/^extra\s+/i, ""); return t.charAt(0).toUpperCase() + t.slice(1); }
function sameExtras(a, b) {
  var k = function (l) { return (l || []).map(function (x) { return x.id; }).sort(function (p, q2) { return p - q2; }).join(","); };
  return k(a) === k(b);
}
function platosParaExtra() {
  var L = [];
  cur.cart.forEach(function (c) { if (!c.para && takesExtras(c.dish)) L.push({ cart: c, label: fmtQ(c.qty) + " " + c.dish.name + (c.variant ? " " + c.variant : ""), estado: "nuevo, sin enviar" }); });
  ((cur.data && cur.data.items) || []).forEach(function (i) {
    // Sin internet también (S6): lo enviado o anotado sin internet tiene su referencia (lid, o envío y posición)
    if (i.status === "anulado" || i.extra_de || i.synthetic || !(i.id > 0 || i.lid || i.envio)) return;
    var d = (MENU.dishes || []).find(function (x) { return x.id === i.dish_id; });
    if (d && takesExtras(d)) L.push({ item: i, label: fmtQ(i.qty) + " " + i.name + (i.variant ? " " + i.variant : ""), estado: i.status === "pendiente" ? "sin enviar" : "ya en cocina" });
  });
  return L;
}
var PARA = null;
// Sin internet también pregunta para cuál plato es: antes iba suelto y la comanda de la laptop no decía de qué plato era (S6)
function pedirExtra(x) {
  var L = platosParaExtra();
  if (!L.length) return addToCart({ dish: x, variant: "", option: "", qty: 1, notes: "" });
  if (L.length === 1) return ponerExtra(x, L[0]);
  PARA = { x: x, L: L };
  $("paraTitle").textContent = "¿Para cuál plato es " + x.name + "?";
  $("paraList").innerHTML = L.map(function (p, k) { return '<button type="button" data-k="' + k + '"><span>' + esc(p.label) + "</span><small>" + esc(p.estado) + "</small></button>"; }).join("");
  $("paraDlg").showModal();
}
function ponerExtra(x, p) {
  // A qué plato va: uno nuevo de la pantalla, uno de la cuenta (id) o, sin internet, uno anotado (lid) o enviado (envío y posición)
  var ref = p.cart ? { cart: p.cart } : p.item.id > 0 ? { item: p.item.id } : p.item.lid ? { lid: p.item.lid } : { envio: p.item.envio, pos: p.item.pos };
  var mismo = function (a) { return a && (ref.cart ? a.cart === ref.cart : ref.item ? a.item === ref.item : ref.lid ? a.lid === ref.lid : a.envio === ref.envio && a.pos === ref.pos); };
  var same = cur.cart.find(function (e) { return e.para && e.dish.id === x.id && mismo(e.para); });
  if (same) same.qty += 1;
  else cur.cart.push({ dish: x, variant: "", option: "", qty: 1, notes: "", extras: [], para: Object.assign({ label: p.label }, ref) });
  toast("+ " + x.name + " para " + p.label);
  try { if (navigator.vibrate) navigator.vibrate(15); } catch (e) {}
  drawTicket();
  var Ls = $("lines"); if (Ls) Ls.scrollTop = Ls.scrollHeight;
}
$("paraList").addEventListener("click", function (e) {
  var b = e.target.closest("[data-k]"); if (!b || !PARA) return;
  var p = PARA; PARA = null; $("paraDlg").close(); ponerExtra(p.x, p.L[Number(b.dataset.k)]);
});
$("paraSuelto").addEventListener("click", function () { var p = PARA; PARA = null; $("paraDlg").close(); if (p) addToCart({ dish: p.x, variant: "", option: "", qty: 1, notes: "" }); });
$("paraCancel").addEventListener("click", function () { PARA = null; $("paraDlg").close(); });
function dishOf(b) { return b && MENU.dishes.find(function (x) { return x.id === Number(b.dataset.dish); }); }
function needsChoice(d) { var vs = variantsOf(d); return (vs && vs.length > 1) || (d.options || []).length > 0; }
// Al mantener presionado, la ventana se abre debajo del dedo, y al soltarlo ese toque caía en ella: en la tablet de 10"
// justo en «Cancelar», y la ventana se cerraba sola (revisión de la nota del plato, 15/12). Ese toque no cuenta: solo los
// que empiezan dentro de la ventana ya abierta.
var FANTASMA = null;
function abrirConToqueLargo(d) {
  if (isExtra(d)) pedirExtra(d); else pickDish(d);
  var m = topModal(); FANTASMA = m ? { dlg: m, t: Date.now() } : null;
}
document.addEventListener("pointerdown", function (e) { if (FANTASMA && FANTASMA.dlg.contains(e.target)) FANTASMA = null; }, true);
document.addEventListener("click", function (e) {
  var f = FANTASMA; if (!f) return; FANTASMA = null;
  if (f.dlg.open && f.dlg.contains(e.target) && Date.now() - f.t < 2000) { e.preventDefault(); e.stopPropagation(); }
}, true);
$("dishes").addEventListener("pointerdown", function (e) {
  var b = e.target.closest("[data-dish]"); LONG.fired = false; clearTimeout(LONG.t);
  if (!b || b.disabled) return;
  LONG.t = setTimeout(function () {
    var d = dishOf(b); if (!d) return;
    LONG.fired = true; try { if (navigator.vibrate) navigator.vibrate(25); } catch (x) {}
    abrirConToqueLargo(d);
  }, 450);
});
["pointerup", "pointercancel", "pointerleave"].forEach(function (ev) { $("dishes").addEventListener(ev, function () { clearTimeout(LONG.t); }); });
$("dishes").addEventListener("contextmenu", function (e) {
  var b = e.target.closest("[data-dish]"); if (!b) return;
  e.preventDefault(); clearTimeout(LONG.t);
  if (!LONG.fired && !b.disabled) { var d = dishOf(b); if (d) { LONG.fired = true; abrirConToqueLargo(d); } }
});
$("dishes").addEventListener("click", function (e) {
  var b = e.target.closest("[data-dish]"); if (!b) return;
  if (LONG.fired) { LONG.fired = false; return; } // ya se abrió la ventana con el toque largo
  var d = dishOf(b); if (!d) return;
  if (isExtra(d)) return pedirExtra(d);
  if (needsChoice(d)) return pickDish(d);
  var vs = variantsOf(d);
  addToCart({ dish: d, variant: vs && vs.length === 1 ? vs[0].label : "", option: "", qty: 1, notes: "" });
});
var pick = null;
function pickDish(d) {
  pick = { dish: d, variant: "", option: "", qty: 1, extras: [] };
  var vs = variantsOf(d), ops = d.options || [], xs = takesExtras(d) ? extrasMenu() : [];
  $("dishTitle").textContent = d.name;
  $("dishVariants").innerHTML = vs ? '<div class="muted">Tamaño' + (promoOf(d) ? " · " + esc(promoTxt(promoOf(d))) : "") + '</div><div class="chips">' + vs.map(function (v) { return '<button type="button" data-v="' + esc(v.label) + '">' + esc(v.label) + " · " + ref(promoPrice(d, num(v.price))) + "</button>"; }).join("") + "</div>" : "";
  // Los sabores que hoy no hay (la caja los marca en «Platos agotados») salen tachados y no se pueden elegir
  var sinOp = d.options_out || [];
  $("dishOptions").innerHTML = ops.length ? '<div class="muted">Elige una opción</div><div class="chips">' + ops.map(function (o) {
    var no = sinOp.indexOf(o) >= 0;
    return no ? '<button type="button" data-o="' + esc(o) + '" class="agotado" disabled aria-label="' + esc(o) + ', agotado"><span class="tach">' + esc(o) + "</span><small>agotado</small></button>"
      : '<button type="button" data-o="' + esc(o) + '">' + esc(o) + "</button>";
  }).join("") + "</div>" : "";
  $("dishExtras").innerHTML = xs.length ? '<div class="muted">Extras <small>(uno por plato)</small></div><div class="chips xchips">' + xs.map(function (x) {
    return '<button type="button" data-x="' + x.id + '">' + (emojiOf(x) ? '<span class="emo" aria-hidden="true">' + esc(emojiOf(x)) + "</span> " : "") + esc(extraLabel(x)) + " <small>+" + esc(ref(priceOf(x, ""))) + "</small></button>"; }).join("") + "</div>" : "";
  if (vs && vs.length === 1) pick.variant = vs[0].label;
  $("dishVariants").classList.remove("pide"); $("dishOptions").classList.remove("pide");
  $("qVal").textContent = "1"; $("dishNote").value = ""; noteChips($("dishNotes"), notasDe(d.id), $("dishNote")); markPick();
  $("dishDlg").showModal();
}
function markPick() {
  document.querySelectorAll("#dishVariants [data-v]").forEach(function (b) { b.classList.toggle("on", b.dataset.v === pick.variant); });
  document.querySelectorAll("#dishOptions [data-o]").forEach(function (b) { b.classList.toggle("on", b.dataset.o === pick.option); });
  document.querySelectorAll("#dishExtras [data-x]").forEach(function (b) { b.classList.toggle("on", pick.extras.some(function (x) { return x.id === Number(b.dataset.x); })); });
  // «Añadir» dice lo que falta elegir (15/12): antes se escribía la nota, se tocaba «Añadir» y salía el aviso rojo «Elige el
  // tamaño», con sonido de error (las maids lo contaban como «la nota da error»)
  var nx = pick.extras.length, f = faltaElegir(), b = $("dishAdd");
  b.textContent = f === "tamano" ? "Elige el tamaño" : f === "opcion" ? "Elige una opción" : nx ? "Añadir con " + nx + (nx === 1 ? " extra" : " extras") : "Añadir";
  b.classList.toggle("falta", !!f);
  if (pick.variant) $("dishVariants").classList.remove("pide");
  if (pick.option) $("dishOptions").classList.remove("pide");
}
// Lo que falta elegir antes de añadir el plato: "tamano", "opcion" o ""
function faltaElegir() {
  if (!pick) return "";
  if (variantsOf(pick.dish) && !pick.variant) return "tamano";
  if ((pick.dish.options || []).length && !pick.option) return "opcion";
  return "";
}
// Sin aviso rojo ni sonido: se baja el teclado y se marcan los botones del tamaño o de la opción, a la vista
function pedirEleccion(f) {
  var box = $(f === "tamano" ? "dishVariants" : "dishOptions"), a = document.activeElement;
  if (a && a.blur && $("dishDlg").contains(a)) a.blur();
  box.classList.remove("pide"); void box.offsetWidth; box.classList.add("pide");
  try { box.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (e) { box.scrollIntoView(false); }
}
$("dishExtras").addEventListener("click", function (e) {
  var b = e.target.closest("[data-x]"); if (!b || !pick) return;
  var id = Number(b.dataset.x), had = pick.extras.some(function (x) { return x.id === id; });
  pick.extras = had ? pick.extras.filter(function (x) { return x.id !== id; }) : pick.extras.concat((MENU.dishes || []).filter(function (x) { return x.id === id; }));
  markPick();
});
$("dishVariants").addEventListener("click", function (e) { var b = e.target.closest("[data-v]"); if (b) { pick.variant = b.dataset.v; markPick(); } });
$("dishOptions").addEventListener("click", function (e) { var b = e.target.closest("[data-o]"); if (b && !b.disabled) { pick.option = b.dataset.o; markPick(); } });
$("qMinus").addEventListener("click", function () { pick.qty = Math.max(1, pick.qty - 1); $("qVal").textContent = pick.qty; });
$("qPlus").addEventListener("click", function () { pick.qty = Math.min(50, pick.qty + 1); $("qVal").textContent = pick.qty; });
$("dishCancel").addEventListener("click", function () { $("dishDlg").close(); });
$("dishAdd").addEventListener("click", function () {
  if (!pick) return;
  var f = faltaElegir(); if (f) return pedirEleccion(f);
  if ((pick.dish.options_out || []).indexOf(pick.option) >= 0) return toast(pick.option + " está agotado: elige otro", true);
  pick.notes = $("dishNote").value.trim().slice(0, 120).trim(); addToCart(pick); $("dishDlg").close();   // 120 letras, como en la base
});
// «Enter» del teclado de la tablet: en la nota del plato es «Añadir»; en la de un plato sin enviar, «Guardar» (antes no hacía
// nada y el teclado tapaba los botones)
$("dishNote").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); this.blur(); $("dishAdd").click(); } });
$("pendNote").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); this.blur(); $("pendOk").click(); } });
// Si en una nota se tocan teclas y no entra ninguna letra, se avisa a Sentry con lo que llegó, para ver la causa en esa
// tablet (Edgar, 16/12, en una Fire: «si deja escribir las frases frecuentes, pero no lo que yo pongo con el teclado»)
// conFoco: en las ventanas con varios campos solo cuentan las teclas tocadas con ESE campo elegido (Edgar, 21/12: «una mesa a la
// que no pude poner número porque aunque escribía, no salía nada»), y el aviso dice «Campo» en vez de «Nota»
function vigilarTeclas(input, conFoco) {
  var dlg = input.closest("dialog"), r = null;
  if (!dlg) return;
  var nuevo = function () { r = { teclas: 0, cods: [], antes: [], comp: 0, inp: 0, foco: "" }; };
  nuevo();
  document.addEventListener("keydown", function (e) {
    if (!dlg.open) return;
    var a = document.activeElement;
    if (conFoco && a !== input) return;
    // Solo las teclas que escriben (letras, números, signos o las «sin nombre» de los teclados de pantalla); borrar, Enter o las
    // flechas no cuentan
    var k = e.key || "";
    if (!(k.length === 1 || k === "Unidentified" || k === "Process" || e.keyCode === 229)) return;
    r.teclas++; if (r.cods.length < 6) r.cods.push((e.key || "?") + ":" + (e.keyCode || 0) + (e.defaultPrevented ? "!" : ""));
    r.foco = a ? (a.id || a.tagName) : "";
  }, true);
  input.addEventListener("beforeinput", function (e) { if (r.antes.length < 6) r.antes.push((e.inputType || "?") + (e.defaultPrevented ? "!" : "")); });
  input.addEventListener("compositionstart", function () { r.comp++; });
  input.addEventListener("input", function () { r.inp++; });
  dlg.addEventListener("close", function () {
    var x = r, vv = window.visualViewport; nuevo();
    if (x.teclas < 3 || x.inp > 0 || (!conFoco && dlg.querySelector("input:not(.hidden)") !== input)) return;
    try {
      if (window.Sentry && window.Sentry.captureMessage) window.Sentry.captureMessage((conFoco ? "Campo" : "Nota") + ": el teclado no escribe · " + input.id + " · teclas " + x.teclas +
        " [" + x.cods.join(" ") + "] · beforeinput [" + x.antes.join(" ") + "] · composición " + x.comp + " · foco " + x.foco +
        " · tipo " + (input.type || "?") + " · maxlength " + (input.getAttribute("maxlength") || "no") + (vv ? " · " + Math.round(vv.height) + "/" + window.innerHeight : ""), "warning");
    } catch (e) { /* sin registro */ }
  });
}
["dishNote", "pendNote", "askInput"].forEach(function (id) { var i = $(id); if (i) vigilarTeclas(i); });
// Los demás campos de las ventanas de la tablet: número de la Feria, carnet al aceptar, cliente, delivery, para llevar y cuentas
["cFeriaNum", "solNum", "cQ", "cPhone", "cName", "cDoc", "cEmail", "tgPhone", "dPhone", "dName", "dAddr", "dFee", "tabAmt"]
  .forEach(function (id) { var i = $(id); if (i) vigilarTeclas(i, true); });
function addToCart(p) {
  var same = cur.cart.find(function (c) { return !c.para && c.dish.id === p.dish.id && c.variant === p.variant && c.option === p.option && c.notes === p.notes && !p.notes && sameExtras(c.extras, p.extras); });
  if (same) same.qty += p.qty; else cur.cart.push({ dish: p.dish, variant: p.variant, option: p.option, qty: p.qty, notes: p.notes || "", extras: (p.extras || []).slice() });
  toast("+" + p.qty + " " + p.dish.name + (p.variant ? " " + p.variant : "") + ((p.extras || []).length ? " con " + p.extras.map(extraLabel).join(", ").toLowerCase() : ""));
  try { if (navigator.vibrate) navigator.vibrate(15); } catch (e) {}
  var btn = document.querySelector('#dishes [data-dish="' + p.dish.id + '"]'); if (btn) { btn.classList.remove("flash"); void btn.offsetWidth; btn.classList.add("flash"); }
  drawTicket();
  // Lo recién anotado va al final de la lista: en pantallas bajas la lista se desplaza, así que se baja hasta ahí
  var L = $("lines"); if (L) L.scrollTop = L.scrollHeight;
}

function drawTicket() {
  var d = cur.data; if (!d) return;
  // (Feria: solo el N.º del cliente, sin la «Orden #», para no confundirlos: Edgar, 19/12)
  $("orderTitle").innerHTML = esc(d.label) + feriaNumHtml(d) + (d.day_number && !d.feria_num ? "<small>Orden #" + d.day_number + "</small>" : "");
  $("btnClient").innerHTML = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg><span>' +
    (d.client ? esc(d.client.name) : "Cliente") + "</span>";
  $("btnClient").classList.toggle("has", !!d.client);
  var so = ST && ST.orders.find(function (x) { return x.id === d.id; }), rd = so ? num(so.ready) : 0, rx = so ? num(so.ready_x) : 0;
  // Para llevar se «entrega» (y sale de la pantalla de pedidos listos); en mesa se «sirve». Los extras van aparte (S15)
  show("served", rd + rx > 0); $("servedTxt").textContent = platosTxt(rd, rx) + (rd + rx === 1 ? " listo" : " listos") + " en cocina" + (d.kind === "llevar" ? " · Ya lo entregué" : " · Ya lo serví");
  $("orderMeta").innerHTML = d.kind === "mesa" ? "Servicio " + num(d.service_pct) + " %" : d.kind === "delivery"
    ? 'Delivery · ' + esc(d.phone || "sin teléfono") + ' <button type="button" id="editDeliv" style="min-height:32px;padding:4px 10px;font-size:13px">Editar datos</button><div class="muted" style="font-weight:400">' + esc(d.address || "Sin dirección") + "</div>"
    : "Para llevar (sin servicio)";
  $("orderBy").textContent = "Abrió " + (d.opened_by || "") + " · " + mins(d.opened_at);
  var h = "", ids = {}, kids = {};
  d.items.forEach(function (i) { ids[i.id] = true; });
  d.items.forEach(function (i) { if (i.extra_de && ids[i.extra_de]) (kids[i.extra_de] = kids[i.extra_de] || []).push(i); });
  function itemLine(i, sub) {
    var cls = i.status === "anulado" ? "void" : "click";
    var em = sub ? emojiOf((MENU.dishes || []).find(function (x) { return x.id === i.dish_id; })) : "";
    return '<div class="line ' + cls + (sub ? " sub" : "") + '" data-item="' + i.id + '"><span class="q">' + fmtQ(i.qty) + '</span><span class="t">' + (sub ? "+ " + (em ? em + " " : "") : "") + esc(i.name) + (i.variant ? " " + esc(i.variant) : "") +
      (i.option ? "<small>" + esc(i.option) + "</small>" : "") + (i.notes ? "<small>» " + esc(i.notes) + "</small>" : "") + (i.promo ? '<small class="promo">' + esc(i.promo) + "</small>" : "") +
      (i.status === "anulado" ? "<small>Anulado: " + esc(i.void_reason) + "</small>" : i.status === "pendiente" ? "<small>sin enviar</small>" : "") +
      '</span><span class="p">' + ref(num(i.qty) * num(i.unit_price)) + personDots(d, i) + "</span></div>";
  }
  d.items.forEach(function (i) {
    if (i.extra_de && ids[i.extra_de]) return;   // va debajo de su plato
    h += itemLine(i, false);
    (kids[i.id] || []).forEach(function (k) { h += itemLine(k, true); });
  });
  function cartLine(c, ix, sub) {
    var aparte = c.para && !c.para.cart;   // extra de un plato que ya está en la cuenta
    return '<div class="line new' + (sub ? " sub" : "") + '" data-cart="' + ix + '"><span class="qty"><button type="button" data-dec aria-label="Uno menos">−</button><b>' + c.qty + '</b><button type="button" data-inc aria-label="Uno más">+</button></span><span class="t"><span>' + (sub || aparte ? "+ " + (emojiOf(c.dish) ? emojiOf(c.dish) + " " : "") : "") + esc(c.dish.name) + (c.variant ? " " + esc(c.variant) : "") + "</span>" +
      (aparte ? '<small class="para">para ' + esc(c.para.label) + "</small>" : "") +
      (c.option ? "<small>" + esc(c.option) + "</small>" : "") + (c.notes ? "<small>» " + esc(c.notes) + "</small>" : "") + (promoOf(c.dish) ? '<small class="promo">' + esc(promoTxt(promoOf(c.dish))) + "</small>" : "") + '<small>nuevo · toca para ' + (c.notes ? "cambiar la nota" : "poner nota") + '</small></span><span class="p">' +
      ref(c.qty * priceOf(c.dish, c.variant)) + "</span></div>";
  }
  cur.cart.forEach(function (c, ix) {
    if (c.para && c.para.cart) return;   // va debajo de su plato
    h += cartLine(c, ix, false);
    (c.extras || []).forEach(function (x) {
      h += '<div class="line new sub" data-cart="' + ix + '" data-xrm="' + x.id + '"><span class="q">' + fmtQ(c.qty) + '</span><span class="t"><span>+ ' + (emojiOf(x) ? esc(emojiOf(x)) + " " : "") + esc(x.name) + "</span>" +
        "<small>" + (c.qty > 1 ? "uno por plato · " : "") + "toca para quitarlo</small></span><span class=\"p\">" + ref(c.qty * priceOf(x, "")) + "</span></div>";
    });
    cur.cart.forEach(function (e, k) { if (e.para && e.para.cart === c) h += cartLine(e, k, true); });
  });
  $("lines").innerHTML = h || '<p class="emptyline">Sin platos todavía.<br>Elige de la carta.</p>';
  var t = d.totals, cartSum = cur.cart.reduce(function (s, c) { return s + c.qty * (priceOf(c.dish, c.variant) + (c.extras || []).reduce(function (s2, x) { return s2 + priceOf(x, ""); }, 0)); }, 0), rate = ST && ST.rate;
  var sub = num(t.subtotal) + cartSum, disc = Math.min(num(t.discount), sub), svc = Math.round((sub - disc) * num(d.service_pct)) / 100, dl = num(t.delivery), tot = sub - disc + svc + dl, paid = num(t.paid);
  cur.due = tot - paid;
  // Totales en 2 renglones (d2): el detalle chico en uno y lo que se cobra, grande, con su equivalente en Bs al lado
  var mini = ["<span>Subtotal <b>" + ref(sub) + "</b></span>"];
  if (disc) mini.push("<span>Descuento" + (d.discount_reason ? " (" + esc(d.discount_reason) + ")" : "") + " <b>−" + ref(disc) + "</b></span>");
  if (svc) mini.push("<span>Servicio " + num(d.service_pct) + " % <b>" + ref(svc) + "</b></span>");
  if (dl) mini.push("<span>Delivery <b>" + ref(dl) + "</b></span>");
  if (paid) mini.push("<span>Total <b>" + ref(tot) + "</b></span>", "<span>Abonado <b>−" + ref(paid) + "</b></span>");
  $("totals").innerHTML = '<div class="tot mini">' + mini.join("") + "</div>" +
    '<div class="tot big"><span>' + (paid ? "Falta" : "Total") + "</span><span>" + ref(tot - paid) +
    (rate ? '<small title="En bolívares">' + bs(Math.round((tot - paid) * rate * 100) / 100) + "</small>" : "") + "</span></div>" +
    (splitN(d) ? '<div class="psum">' + (d.split_totals || []).map(function (x) {
      var okp = x.person > 0 && num(x.paid) >= num(x.total) - 0.02 && num(x.total) > 0;
      return '<span style="--pc:' + pcol(x.person) + '"><i class="pdot' + (x.person ? "" : " none") + '"></i>' + (x.person ? "P" + x.person : "Sin asignar") + " " + ref(x.total) + (okp ? " ✓" : "") + "</span>";
    }).join("") + "</div>" : "") +
    (d.precuenta_at ? '<div class="muted">Precuenta impresa a las ' + hhmm(d.precuenta_at) + "</div>"
      // Pidieron más después de la precuenta: la que tiene el cliente ya no cuadra (auditoría 30/11, S8)
      : d.precuenta_vieja ? '<div class="muted vieja" style="color:var(--warn);font-weight:700">La precuenta de las ' + hhmm(d.precuenta_vieja) +
        " ya no vale: pidieron más después. Imprime otra.</div>" : "");
  var se = sinEnviar(), pending = se.n;
  label("send", "send", pending ? "Enviar a cocina (" + platosTxt(se.p, se.x) + ")" : "Enviar a cocina");
  $("send").disabled = !pending || sending;   // mientras sale a cocina no se vuelve a tocar
  var hasItems = d.items.some(function (i) { return i.status !== "anulado"; });
  $("pay").disabled = !hasItems || pending > 0; $("precuenta").disabled = !hasItems || pending > 0;
  // Solo quien tiene permiso cobra, descuenta y anula (el servidor también lo exige)
  ["pay", "discount", "cancel"].forEach(function (id) { show(id, !!(U && U.charge)); });
  $("move").classList.toggle("hidden", d.kind !== "mesa");
  // El «?» con solo la tabla de lo que puede salir en cada botín (Edgar 15/12: reemplaza a «🎁 Botín» y a «Pasar», que ya
  // no están; cada mesa queda para quien la abre). El botín de la mesa (sus puntos y la chance al cobrar) se abre tocando la
  // barra de botín (pos-barra.js).
  show("drpTablaBtn", !!U && typeof drpActivo === "function" && drpActivo() && (d.kind === "mesa" || d.kind === "llevar"));
  // (15/12) la barra de botín arriba de los platos y los «+N» de los platos sin enviar (pos-barra.js)
  if (typeof barraPinta === "function") { try { barraPinta(d); } catch (e) { console.error(e); } }
  $("splitBtn").disabled = !hasItems || pending > 0;
  label("splitBtn", "users", splitN(d) ? "Dividida entre " + splitN(d) + " · cambiar" : "Dividir por persona");
  label("moreBtn", "dots", "Más opciones" + (splitN(d) ? " · dividida entre " + splitN(d) : "") + (num(d.totals.discount) ? " · con descuento" : ""));
  // Con pagos solo se anula si ya no le quedan platos: se registra la devolución (revisión del 25/11; antes quedaba trabada)
  $("cancel").disabled = paid > 0 && hasItems;
  var ed = $("editDeliv"); if (ed) ed.onclick = function () { delivForm(d); };
  syncOrderBar();
}
function fmtQ(n) { n = num(n); return n % 1 ? nf2.format(n) : String(n); }
function hhmm(t) { return new Date(t).toLocaleTimeString("es-VE", { hour: "2-digit", minute: "2-digit" }); }

$("lines").addEventListener("click", function (e) {
  var c = e.target.closest("[data-cart]");
  if (c) {
    var ci = Number(c.dataset.cart), it0 = cur.cart[ci];
    // La línea ya no está en lo anotado (se cerró la mesa o se guardó mientras tanto): solo se redibuja (Sentry, 12/12)
    if (!it0) { drawTicket(); return; }
    if (c.dataset.xrm) {   // un extra marcado en la ventanita: tocarlo lo quita
      var xid = Number(c.dataset.xrm), xq = (it0.extras || []).find(function (x) { return x.id === xid; });
      it0.extras = (it0.extras || []).filter(function (x) { return x.id !== xid; });
      if (xq) toast("Sin " + xq.name.toLowerCase());
      drawTicket(); return;
    }
    if (e.target.closest("[data-inc]")) it0.qty = Math.min(50, it0.qty + 1);
    else if (e.target.closest("[data-dec]")) {
      if (it0.qty > 1) it0.qty -= 1;
      else {   // la última unidad (propuesta del 14/12, B3): se pregunta, porque con ella se van sus extras
        var nx = cur.cart.filter(function (x) { return x.para && x.para.cart === it0; }).length + (it0.extras || []).length;
        ask({ title: "¿Quitar " + it0.dish.name + (it0.variant ? " " + it0.variant : "") + "?",
              help: nx ? (nx === 1 ? "También se quita su extra." : "También se quitan sus " + nx + " extras.") : "Todavía no salió a cocina.",
              botones: [["quitar", nx ? "Quitar con " + (nx === 1 ? "su extra" : "sus " + nx + " extras") : "Quitar"]] }).then(function (v) {
          if (v === "quitar" && cur.cart.indexOf(it0) >= 0) { quitarCarrito(it0); drawTicket(); }
        });
        return;
      }
    }
    else if (e.target.closest(".t")) { // tocar el nombre: poner o cambiar la nota para cocina
      var ch = notasDe(it0.dish.id);
      ask({ title: "Nota para cocina · " + it0.dish.name, help: ch.length ? "Toca una nota o escribe otra. Déjalo vacío para quitarla." : "Ej.: sin cebollín, bien cocido, para compartir. Déjalo vacío para quitarla.",
            value: it0.notes || "", chips: ch, max: 120 }).then(function (v) {
        if (v === null) return; it0.notes = String(v).trim().slice(0, 120); drawTicket();   // 120 letras, como en la base
      });
      return;
    }
    drawTicket(); return;
  }
  var l = e.target.closest("[data-item]"); if (!l || l.classList.contains("void")) return;
  if (!cur.data || cur.data.id !== cur.order) return;   // la cuenta todavía está cargando (Sentry, 22/11)
  var it = cur.data.items.find(function (i) { return i.id === Number(l.dataset.item); });
  if (!it || it.synthetic) return;
  if (it.status === "pendiente") { pendEditar(it); return; }   // sus opciones, sin borrarlo (S1)
  var nk = cur.data.items.filter(function (x) { return x.extra_de === it.id && x.status !== "anulado"; }).length;
  ask({ title: "Anular " + fmtQ(it.qty) + " " + it.name + (it.variant ? " " + it.variant : "") + (nk ? (nk === 1 ? " y su extra" : " y sus " + nk + " extras") : ""),
        help: "Ya está en cocina. " + (nk ? (nk === 1 ? "Su extra también se anula. " : "Sus extras también se anulan. ") : "") + "Escribe el motivo: quedará en el cierre de caja.", value: "", required: 3 })
    .then(function (r) { if (r === null) return; return rpc("pos_void", { p_item: it.id, p_reason: r }).then(function () { toast("Anulado y avisado a cocina"); return loadOrder(); }); }).catch(fail);
});

// Un plato «sin enviar» de la cuenta (guardado al salir, al tomar la mesa otra persona o al volver el internet): tocarlo abre
// sus opciones, como una línea nueva (cantidad y nota), y «Quitar» va aparte y pregunta antes (auditoría 30/11, S1: antes se
// borraba al instante, sin ventana ni mensaje, y nunca llegaba a cocina).
var PEND = null;
function pendNombre(it) { return fmtQ(it.qty) + " " + it.name + (it.variant ? " " + it.variant : ""); }
function pendExtras(it) { return cur.data.items.filter(function (x) { return x.extra_de === it.id && x.status === "pendiente"; }).length; }
function pendEditar(it) {
  PEND = { it: it, qty: num(it.qty) };
  var nk = pendExtras(it);
  $("pendTitle").textContent = pendNombre(it);
  $("pendHelp").textContent = "Sin enviar: todavía no salió a cocina." + (nk ? (nk === 1 ? " Lleva un extra." : " Lleva " + nk + " extras.") : "") +
    " Cambia la cantidad o la nota y toca «Guardar»; para enviarlo, «Enviar a cocina».";
  $("pendQty").textContent = fmtQ(PEND.qty); $("pendNote").value = it.notes || ""; $("pendErr").textContent = "";
  // Un premio de la tarjeta de puntos no cambia de cantidad (revisión del 14/12): la nota sí
  $("pendMinus").disabled = $("pendPlus").disabled = !!it.canje;
  if (it.canje) $("pendHelp").textContent += " Es un premio de la tarjeta de puntos: la cantidad no se cambia (para más, anota otro plato).";
  noteChips($("pendNotes"), notasDe(it.dish_id), $("pendNote"));
  $("pendOk").disabled = false; $("pendDel").disabled = false;
  $("pendDlg").showModal();
}
function pendCerrar() { PEND = null; if ($("pendDlg").open) $("pendDlg").close(); }
$("pendMinus").addEventListener("click", function () { if (PEND && PEND.qty > 1) { PEND.qty = Math.max(1, PEND.qty - 1); $("pendQty").textContent = fmtQ(PEND.qty); } });
$("pendPlus").addEventListener("click", function () { if (PEND && PEND.qty < 50) { PEND.qty = Math.min(50, PEND.qty + 1); $("pendQty").textContent = fmtQ(PEND.qty); } });
$("pendCancel").addEventListener("click", pendCerrar);
$("pendDlg").addEventListener("cancel", function () { PEND = null; });
$("pendOk").addEventListener("click", function () {
  var p = PEND, b = this; if (!p || b.disabled) return;
  var notes = $("pendNote").value.trim().slice(0, 120);   // 120 letras, como en la base
  if (p.qty === num(p.it.qty) && notes === (p.it.notes || "")) { pendCerrar(); return; }
  b.disabled = true;
  rpc("pos_item_edit", { p_item: p.it.id, p_qty: p.qty, p_notes: notes }).then(function () {
    pendCerrar(); toast("Cambiado: " + fmtQ(p.qty) + " " + p.it.name + (p.it.variant ? " " + p.it.variant : "") + " (sin enviar)"); return loadOrder();
  }).catch(function (e) { $("pendErr").textContent = errMsg(e); }).then(function () { b.disabled = false; });
});
$("pendDel").addEventListener("click", function () {
  var p = PEND, b = this; if (!p || b.disabled) return;
  var nk = pendExtras(p.it);
  if (!confirm("¿Quitar " + pendNombre(p.it) + (nk ? (nk === 1 ? " y su extra" : " y sus " + nk + " extras") : "") + " de la cuenta?\n\nTodavía no salió a cocina.")) return;
  b.disabled = true;
  rpc("pos_void", { p_item: p.it.id, p_reason: "" }).then(function () {   // sus extras sin enviar se van con él
    pendCerrar(); toast("Quitado: " + pendNombre(p.it)); return loadOrder();
  }).catch(function (e) { $("pendErr").textContent = errMsg(e); }).then(function () { b.disabled = false; });
});

var sending = false;
// Recordatorio: si la comanda lleva ramen y en la cuenta no hay postre, al enviarla se recuerda ofrecerlo (sin preguntar nada)
function catDe(dishId) {
  var d = (MENU.dishes || []).find(function (x) { return x.id === dishId; }), c = d && (MENU.cats || []).find(function (x) { return x.id === d.category_id; });
  return c ? c.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() : "";
}
function postreAviso(items) {
  var ya = cur.data ? cur.data.items.filter(function (i) { return i.status !== "anulado"; }) : [];
  var comanda = items.concat(ya.filter(function (i) { return i.status === "pendiente"; }));
  return comanda.some(function (i) { return /ramen/.test(catDe(i.dish_id)); }) && !items.concat(ya).some(function (i) { return /postre|dulce/.test(catDe(i.dish_id)); });
}
// Si la base no responde al enviar (Edgar, 14/12, tras el corte del 13/12 a las 19:11: un envío no salió y nadie se dio
// cuenta), lo anotado sigue en la pantalla y se vuelve a enviar solo cada 5 s mientras esa cuenta siga abierta en esta tablet,
// hasta 10 minutos. El aviso lo dice en castellano y suena aunque ya hubiera otro aviso de la base a la vista (y otra vez cada
// 30 s mientras no salga). Cada envío lleva su número (pos-sinred.js): si una tanda sí había llegado, no se anota dos veces.
var REENVIO_MS = 5000, REENVIO_MAX_MS = 600000, REENVIO_AVISO_MS = 30000;
var REENVIO = { id: null, t: null, desde: 0, n: 0, aviso: 0 };
var REENVIO_TXT = /^(NO salió a cocina|Sigue sin salir a cocina)/;
function reenvioParar() { clearTimeout(REENVIO.t); REENVIO.id = null; REENVIO.t = null; REENVIO.n = 0; REENVIO.aviso = 0; }
function reenvioAviso(msg) {
  var n = $("notice");
  if (n && n.classList.contains("show")) n.classList.remove("show");   // así suena aunque el texto sea el mismo
  notice(msg, "err");
}
function reenvioQuitarAviso() {
  var n = $("notice");
  if (n && n.classList.contains("show") && REENVIO_TXT.test(n._msg || "")) n.classList.remove("show");
}
function reenvioProgramar(id) {
  clearTimeout(REENVIO.t);
  if (REENVIO.id !== id) { REENVIO.id = id; REENVIO.desde = Date.now(); REENVIO.n = 0; REENVIO.aviso = 0; }
  REENVIO.n++;
  if (Date.now() - REENVIO.desde > REENVIO_MAX_MS) {
    reenvioParar();
    reenvioAviso("No se pudo enviar a cocina: la base sigue sin responder. Lo anotado sigue en tu pantalla: vuelve a tocar «Enviar» en un momento.");
    return;
  }
  if (Date.now() - REENVIO.aviso >= REENVIO_AVISO_MS) {
    REENVIO.aviso = Date.now();
    reenvioAviso(REENVIO.n === 1 ? "NO salió a cocina: la base no responde. Se vuelve a enviar sola en unos segundos; no cierres la cuenta."
                                 : "Sigue sin salir a cocina: la base no responde. Se reintenta sola; no cierres la cuenta.");
  }
  REENVIO.t = setTimeout(function () {
    REENVIO.t = null;
    if (!U || cur.order !== id || !cur.cart.length) { reenvioParar(); return; }
    if (sending) { REENVIO.n--; reenvioProgramar(id); return; }
    $("send").click();
  }, REENVIO_MS);
}
// Anotar y enviar en un solo paso (pos_enviar). Lo anotado sigue en la pantalla hasta que sale a cocina: si el internet se
// corta en medio, no queda escondido en la base como «sin enviar» y, al volver a tocar, sale por la laptop con el mismo
// número de envío (al subirlo no se repite) (auditoría 30/11, S3).
$("send").addEventListener("click", function () {
  if (sending || !cur.order) return;
  var id = cur.order, items = cartItems(), postre = postreAviso(items);
  if (!items.length && !sinEnviar().n) return;
  // (31/12) Un envío anterior quedó sin respuesta y después se anotó más: primero sale otra vez ese envío con su número (si ya
  // había llegado, no se repite) y después lo demás, con otro número (dudosoPartir)
  var rep = dudosoPartir(id), paso = rep ? 1 : 2, r0 = null;
  var enviados = cur.cart.map(function (c) { return { c: c, qty: c.qty }; });
  sending = true; $("send").disabled = true;
  // (15/12) dónde estaba cada plato en la pantalla, para el efecto de la barra de botín al salir
  var fx = null; try { fx = typeof barraAntes === "function" ? barraAntes(id) : null; } catch (e) { console.error(e); }
  // Lo enviado sale de la pantalla (lo que se anotó mientras tanto se queda)
  var quitarEnviados = function () {
    if (cur.order !== id) return;
    enviados.forEach(function (x) { x.c.qty -= x.qty; });
    cur.cart = cur.cart.filter(function (c) { return c.qty > 0 || !enviados.some(function (x) { return x.c === c; }); });
  };
  (rep ? rpc("pos_enviar", { p_order: id, p_items: rep.items }).then(function (r) {
    r0 = r || {}; paso = 2;
    if (cur.order === id) dudosoQuitar(rep);
    items = cur.order === id ? cartItems() : []; enviados = cur.cart.map(function (c) { return { c: c, qty: c.qty }; });
  }) : Promise.resolve())
    .then(function () {
      if (rep && !items.length) return r0;
      var p = rpc("pos_enviar", { p_order: id, p_items: items });
      // Qué líneas de la pantalla van en este envío (si queda sin respuesta y se anota más, se separan al reintentar)
      if (typeof SR !== "undefined" && SR.dudoso && SR.dudoso.order === id && !SR.dudoso.lineas) SR.dudoso.lineas = enviados;
      return p.then(function (r) { r = r || {}; return r0 ? { n: num(r0.n) + num(r.n), platos: num(r0.platos) + num(r.platos), extras: num(r0.extras) + num(r.extras), ya: !!r0.ya && !num(r.n), antes: !!r0.ya } : r; });
    })
    .then(function (r) {
      r = r || {};
      quitarEnviados();   // ya salió: recién ahora se quita de la pantalla
      if (REENVIO.id === id) { reenvioParar(); reenvioQuitarAviso(); }   // (14/12) salió en un reintento: el aviso rojo se va
      var n = num(r.n), que = platosTxt(r.platos, r.extras);
      // (15/12) con la barra de botín, la campanita suena al final del efecto (los puntos vuelan a la barra y reaccionan los
      // potenciadores); sin barra o sin efecto, ya
      if (n && !r.ya) { var conFx = false; try { conFx = !!fx && typeof barraEnvio === "function" && barraEnvio(fx); } catch (e) { console.error(e); } if (!conFx) campanita(); }
      toast(r.ya ? "Ya estaba en cocina (" + que + ")" : n ? "Enviado a cocina: " + que + (r.antes ? " (lo del envío anterior ya estaba en cocina)" : "") + (postre ? " · ¿Le ofreciste postre? 🍮" : "") : "Nada que enviar");
      try { if (n && !r.ya && typeof shibuPronto === "function") shibuPronto(); } catch (e) { console.error(e); }   // las misiones avanzan: Shibu avisa enseguida
      return cur.order === id ? loadOrder() : null;
    })
    .catch(function (e) {
      // (31/12) Se estaba reenviando solo y ahora falló de otra forma (se cortó la conexión, la laptop no contestó…): ya no se
      // reenvía solo, y el aviso rojo no puede seguir diciendo «se vuelve a enviar sola»
      if (REENVIO.id === id && !(baseCaida(e) && U && cur.order === id)) {
        reenvioParar(); reenvioQuitarAviso();
        if (!(e && e.anotado) && !pedidoCerrado(e) && cur.order === id) reenvioAviso("NO salió a cocina: " + errMsg(e));
      }
      // Sin internet la laptop no respondió, pero lo anotado ya quedó en esta tablet: sale en la cuenta «sin enviar» (no se repite)
      if (e && e.anotado) { if (paso === 1) { if (cur.order === id) dudosoQuitar(rep); } else quitarEnviados(); if (cur.order === id) loadOrder(); }
      // (14/12) La base no respondió: lo anotado sigue en la pantalla y se reenvía solo
      else if (baseCaida(e) && U && cur.order === id) { console.error(e); reenvioProgramar(id); return; }
      // El pedido se cerró mientras se anotaba: lo anotado se ofrece en otra cuenta del mismo lugar
      else if (pedidoCerrado(e) && cur.order === id && cur.cart.length) {
        var lugar = cur.data ? cur.data.label : "la mesa", cart = cur.cart, mesa = mesaInfo()();
        cur.cart = []; drawTicket();
        if (rescatarAnotado(id, mesa, lugar, cart)) return;
        cur.cart = cart; drawTicket();
      }
      fail(e);
    }).then(function () { sending = false; if (cur.order && cur.data) drawTicket(); });
});
// Precuenta: una a la vez, y si ya salió hace menos de 5 minutos se pregunta antes de imprimir otra
// (en caja se juntaban 2 o 3 iguales de la misma mesa). Vale la más reciente: la de esta cuenta o la del mapa (otra tablet).
var billBusy = false, BILL_AGAIN_S = 300;
function billLastAt() {
  var so = ST && ST.orders.find(function (x) { return x.id === cur.order; });
  // Una precuenta que quedó vieja (pidieron más después) no frena la nueva: el total cambió (auditoría 30/11, S8)
  var vieja = cur.data && cur.data.precuenta_vieja ? new Date(cur.data.precuenta_vieja).getTime() : 0;
  return [cur.data && cur.data.precuenta_at, so && so.precuenta_at].reduce(function (m, t) { var v = t ? new Date(t).getTime() : 0; return v > vieja ? Math.max(m, v) : m; }, 0);
}
function billAgo(secs) {
  if (secs < 60) { var s = Math.max(1, Math.round(secs)); return s + (s === 1 ? " segundo" : " segundos"); }
  var m = Math.round(secs / 60); return m + (m === 1 ? " minuto" : " minutos");
}
$("precuenta").addEventListener("click", function () {
  if (billBusy || !cur.data) return;
  var at = billLastAt(), secs = at ? (Date.now() - at) / 1000 : Infinity;
  if (secs < BILL_AGAIN_S && !confirm("La precuenta de " + cur.data.label + " ya salió a las " +
      new Date(at).toLocaleTimeString("es-VE", { hour: "2-digit", minute: "2-digit" }) + " (hace " + billAgo(secs) + ").\n\n" +
      "Si el cliente ya la tiene, no hace falta otra. ¿Imprimir otra de todos modos?")) return;
  billBusy = true;
  rpc("pos_precuenta", { p_order: cur.order }).then(function () {
    var t = tableById(cur.data.table_id); toast(t && t.area === "Edo" ? "Precuenta enviada a la impresora de Edo" : "Precuenta enviada a caja");
    cur.data.precuenta_at = new Date().toISOString(); return loadOrder();
  }).catch(fail).then(function () { billBusy = false; });
});
// El descuento va sobre lo enviado a cocina, sin el servicio (A2, 5/12): la ventanita dice hasta cuánto y, si se escribió más,
// avisa cuánto se aplicó (así se regala una cuenta entera sin sacar la cuenta). Con nada enviado, la base pide enviarlo primero.
$("discount").addEventListener("click", function () {
  var sub = num(cur.data.totals.subtotal), carrito = cur.cart.length > 0;
  ask({ title: "Descuento (Ref)", help: "Sobre lo enviado a cocina, sin el servicio: hasta " + ref(sub) + ". 0 para quitarlo." +
    (carrito ? " Lo que está en el carrito todavía no cuenta: envíalo primero." : ""), value: cur.data.totals.discount || "", type: "number" }).then(function (a) {
    if (a === null) return;
    var amount = num(a);
    return (amount > 0 ? ask({ title: "Motivo del descuento", help: "Quedará en el cierre de caja.", value: cur.data.discount_reason || "", required: 3 }) : Promise.resolve(""))
      .then(function (reason) {
        if (reason === null) return;
        return rpc("pos_discount", { p_order: cur.order, p_amount: amount, p_reason: reason }).then(loadOrder).then(function () {
          var ap = num(cur.data && cur.data.totals.discount);
          if (amount > 0 && ap + 0.004 < amount) toast("Se aplicó " + ref(ap) + ": el descuento no pasa de lo enviado a cocina (sin el servicio)");
        });
      });
  }).catch(fail);
});
$("cancel").addEventListener("click", function () {
  var sent = cur.data.items.some(function (i) { return i.status === "enviado"; }), dev = devolucionTxt(cur.data), id = cur.order;
  // Platos que todavía no salieron a cocina (guardados «sin enviar» o recién anotados): no es un pedido vacío, y se pide el
  // motivo (auditoría 30/11, S14: antes preguntaba «¿Anular este pedido vacío?» y se anulaba sin motivo)
  var se = sinEnviar(), sinEnv = se.n ? platosTxt(se.p, se.x) : "";
  (dev ? ask({ title: "Anular el pedido y devolver lo pagado", help: "Ya pagó " + dev + ". Al anular queda registrada la devolución por el mismo medio: entrégale ese dinero al cliente. Escribe el motivo: quedará en el cierre de caja.", value: "", required: 3 })
    : sent ? ask({ title: "Anular todo el pedido", help: "Hay platos en cocina" + (sinEnv ? " y " + sinEnv + " sin enviar" : "") + ". Escribe el motivo: quedará en el cierre de caja.", value: "", required: 3 })
      : sinEnv ? ask({ title: "Anular el pedido", help: "Tiene " + sinEnv + " sin enviar: ¿anular? Escribe el motivo: quedará en el cierre de caja.", value: "", required: 3 })
        : Promise.resolve(confirm("¿Anular este pedido vacío?") ? "" : null))
    .then(function (r) {
      if (r === null) return;
      return rpc("pos_cancel", { p_order: id, p_reason: r }).then(function () {
        if (cur.order === id) cur.cart = [];   // lo anotado se va con el pedido anulado
        toast(dev ? "Pedido anulado · devolución registrada: " + dev : "Pedido anulado"); goTables();
      });
    }).catch(fail);
});

// Mover mesa
var moveArea = "Tokio";
$("move").addEventListener("click", function () { moveArea = (tableById(cur.data.table_id) || {}).area || "Tokio"; drawMove(); $("moveDlg").showModal(); });
function drawMove() {
  $("moveAreas").innerHTML = AREAS.map(function (a) { return '<button type="button" data-area="' + a + '"' + (a === moveArea ? ' class="on"' : "") + ">" + a + "</button>"; }).join("");
  $("moveTables").innerHTML = ST.tables.filter(function (t) { return t.area === moveArea; }).map(function (t) {
    var busy = ST.orders.some(function (o) { return o.table_id === t.id; });
    return '<button type="button" data-table="' + t.id + '"' + (busy ? " disabled" : "") + ">" + t.number + "<small>" + (busy ? "ocupada" : "libre") + "</small></button>";
  }).join("");
}
$("moveAreas").addEventListener("click", function (e) { var b = e.target.closest("[data-area]"); if (b) { moveArea = b.dataset.area; drawMove(); } });
$("moveTables").addEventListener("click", function (e) {
  var b = e.target.closest("[data-table]"); if (!b || b.disabled) return;
  rpc("pos_move", { p_order: cur.order, p_table: Number(b.dataset.table) }).then(function () { $("moveDlg").close(); toast("Mesa cambiada"); return refreshState().then(loadOrder); }).catch(fail);
});
$("moveCancel").addEventListener("click", function () { $("moveDlg").close(); });

// ---------------------------------------------------------------- Cliente del pedido (para factura y registro)
// Para cobrar hacen falta el nombre y el teléfono del cliente (Edgar, 23/11); la cédula y el correo son opcionales.
// Un solo buscador (teléfono, cédula o nombre): se elige al cliente de la lista y aparece su ficha (visitas, gasto,
// lo que suele pedir y su tarjeta de puntos). Teléfono y cédula salen tapados: se confirman con el cliente sin ver
// los datos de otros. Si no está, se registra; antes de crear otro, la base avisa si el teléfono o la cédula ya son
// de alguien («¿es la misma persona?»), para no repetir clientes.
var CLI = { cobro: false, feria: false, modo: "buscar", elegido: null, corregir: false, res: [], timer: null, conflicto: null, sugerido: {} };
function clienteListo(d) {
  var c = d && d.client;
  return !!(c && String(c.name || "").trim().length >= 2 && String(c.phone || "").replace(/\D/g, "").length >= 10);
}
function cliModo(m) {
  var e = CLI.elegido, form = m === "nuevo" || (m === "elegido" && CLI.corregir), falta = m === "elegido" && (CLI.cobro || CLI.feria) && e && !e.tel;
  CLI.modo = m;
  show("cBuscar", m === "buscar"); show("cFicha", m === "elegido" || m === "conflicto"); show("cConf", m === "conflicto");
  show("cForm", form || falta); show("cRowPhone", form || falta); show("cRowName", form); show("cRowDoc", form);
  show("cConsentRow", m === "nuevo" || (m === "elegido" && e && !e.acepta));
  $("cOk").disabled = m === "buscar" || m === "conflicto";
  $("cHelp").textContent = m === "buscar" ? "Busca por teléfono, cédula o nombre: si ya vino, aparece en la lista."
    : m === "nuevo" ? "Cliente nuevo: " + (CLI.cobro || CLI.feria ? "el nombre y el teléfono son obligatorios." : "escribe sus datos.")
    : falta ? "Falta su teléfono: pídeselo" + (CLI.feria ? "." : " para cobrar.") : CLI.corregir ? "Escribe solo lo que cambia: lo que quede vacío se mantiene." : "";
  $("cErr").textContent = "";
}
// Feria (Edgar, 14/12): junto al teléfono y el nombre, el número del 1 al 30 que se le da al cliente para ubicarlo (se puede
// dejar vacío y cambiarlo después con «Cliente»). La base no deja darle el mismo número a dos pedidos abiertos.
function esPedidoFeria(d) { var t = d && d.kind === "mesa" && d.table_id ? tableById(d.table_id) : null; return !!t && t.area === "Feria"; }
// null = vacío; NaN = no es un número del 1 al 30. Se leen solo los números, como en el carnet de «Aceptar»: «07», «#7» o «7 »
// son el 7 (también los números anchos de algunos teclados)
function feriaNumLeido() {
  if ($("cFeriaRow").classList.contains("hidden")) return null;
  var t = String($("cFeriaNum").value || "").trim(); if (!t) return null;
  var v = t.replace(/[\uFF10-\uFF19]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
    .replace(/\D+/g, "").replace(/^0+(?=\d)/, "");
  var n = v.length >= 1 && v.length <= 2 ? Number(v) : NaN;
  return n >= 1 && n <= 30 ? n : NaN;
}
// Guarda el número si cambió (promesa). Con un número que no va, avisa en la ventana y no sigue.
function feriaNumGuardar(id) {
  var n = feriaNumLeido(), d = cur.data || {};
  if (isNaN(n)) return Promise.reject(new Error("El número para ubicarlo va del 1 al 30."));
  if ($("cFeriaRow").classList.contains("hidden") || (d.feria_num == null ? null : Number(d.feria_num)) === n) return Promise.resolve(false);
  return rpc("pos_feria_num", { p_order: id, p_num: n }).then(function () { return true; });
}
$("cFeriaNum").addEventListener("input", function () { $("cErr").textContent = ""; });
// paraCobrar: true = para cobrar; "feria" = al abrir un pedido en la Feria (Edgar, 12/12: teléfono y nombre, o «sin datos»)
function clientForm(paraCobrar) {
  var d = cur.data || {}, c = d.client || {};
  CLI.cobro = paraCobrar === true; CLI.feria = paraCobrar === "feria"; CLI.elegido = null; CLI.corregir = false; CLI.res = []; CLI.conflicto = null;
  ["cQ", "cDoc", "cName", "cPhone", "cEmail"].forEach(function (id) { $(id).value = ""; });
  $("cConsent").checked = false; $("cRes").innerHTML = "";
  show("cFeriaRow", (CLI.feria || esPedidoFeria(d)) && !CLI.cobro); $("cFeriaNum").value = d.feria_num ? String(d.feria_num) : "";
  $("cTitle").textContent = CLI.cobro ? "Datos del cliente para cobrar" : CLI.feria ? "Cliente de la Feria: teléfono y nombre" : "Datos del cliente";
  $("cOk").textContent = CLI.cobro ? "Guardar y cobrar" : CLI.feria ? "Guardar y seguir" : "Guardar en el pedido";
  show("cSkipBox", CLI.cobro || CLI.feria); show("cSkip", CLI.cobro); show("cSkipYummy", CLI.cobro);
  // Lo que ya trae el pedido: el teléfono del delivery o de WhatsApp, el nombre de «para llevar»
  // (y el nombre que el cliente escribió en la carta, en los pedidos que llegaron desde el QR: modo evento, en la Feria desde el
  // 19/12 y en las mesas de adentro desde el 21/12; las demás mesas no traen nombre)
  CLI.sugerido = { phone: d.phone || "", name: d.kind && d.customer ? String(d.customer) : "" };
  $("cliDlg").showModal();
  if (c.id) {   // el pedido ya tiene cliente: se abre su ficha
    cliModo("elegido"); $("cFicha").innerHTML = '<p class="muted" style="margin:0">Cargando su ficha…</p>';
    rpc("pos_customer_ficha", { p_id: c.id }).then(function (f) { if (f) cliElegir(f); else cliModo("buscar"); }).catch(function () { cliModo("buscar"); });
    return;
  }
  cliModo("buscar");
  if (CLI.sugerido.phone || CLI.sugerido.name) { $("cQ").value = CLI.sugerido.phone || CLI.sugerido.name; cliBuscar(); }
  setTimeout(function () { $("cQ").focus(); }, 50);
}
function cliDatos(c) {
  var v = num(c.visitas);
  return [c.tel, c.doc, v ? v + (v === 1 ? " visita" : " visitas") : "sin visitas en la caja"].filter(Boolean).join(" · ");
}
function cliBuscar() {
  var q = $("cQ").value.trim(), dig = q.replace(/\D/g, "");
  if (q.length < 3) { CLI.res = []; $("cRes").innerHTML = ""; return; }
  $("cRes").innerHTML = '<p class="muted" style="margin:4px 0">Buscando…</p>';
  rpc("pos_customer_search", { p_q: q }).then(function (l) {
    if (q !== $("cQ").value.trim() || CLI.modo !== "buscar") return;   // ya escribieron otra cosa
    CLI.res = l || [];
    if (CLI.res.length === 1 && dig.length >= 10) return cliElegir(CLI.res[0]);   // teléfono completo y una sola persona
    if (!CLI.res.length && dig.length >= 10) return cliNuevo();                   // teléfono completo que no está: a registrarlo
    $("cRes").innerHTML = CLI.res.map(function (c, i) {
      return '<button type="button" class="cres-it" data-i="' + i + '"><b>' + esc(c.name) + '</b><span class="muted">' + esc(cliDatos(c)) + "</span></button>";
    }).join("") + '<button type="button" class="cres-nuevo" data-nuevo="1">' + (CLI.res.length ? "No es ninguno: registrar cliente nuevo" : "No está registrado: registrar cliente nuevo") + "</button>";
  }).catch(function () {
    if (CLI.modo !== "buscar") return;
    $("cRes").innerHTML = '<p class="muted" style="margin:4px 0">No se pudo buscar (¿sin internet?).</p><button type="button" class="cres-nuevo" data-nuevo="1">Escribir los datos</button>';
  });
}
$("cQ").addEventListener("input", function () { clearTimeout(CLI.timer); CLI.timer = setTimeout(cliBuscar, 350); });
$("cQ").addEventListener("keydown", function (e) {
  if (e.key !== "Enter") return; e.preventDefault();
  if (CLI.res.length) cliElegir(CLI.res[0]); else if ($("cQ").value.trim().length >= 3) cliNuevo();
});
$("cRes").addEventListener("click", function (e) {
  var b = e.target.closest("[data-i]"); if (b) return cliElegir(CLI.res[Number(b.dataset.i)]);
  if (e.target.closest("[data-nuevo]")) cliNuevo();
});
function cliNuevo() {
  var q = $("cQ").value.trim(), dig = q.replace(/\D/g, ""), s = CLI.sugerido || {};
  var esDoc = /^[VEJGP][\s.\-]*\d/i.test(q) || (dig.length >= 5 && dig.length <= 9 && dig.length === q.replace(/[\s.\-]/g, "").length);
  CLI.elegido = null; CLI.corregir = false;
  $("cPhone").value = !esDoc && dig.length >= 10 ? q : (s.phone || "");
  $("cDoc").value = esDoc ? q : "";
  $("cName").value = /[a-záéíóúñü]{2}/i.test(q) && !esDoc ? q : (s.name || "");
  $("cEmail").value = ""; $("cConsent").checked = false;
  $("cPhone").placeholder = "0414 1234567"; $("cDoc").placeholder = "Cédula o RIF (opcional)"; $("cEmail").placeholder = "Correo (opcional)";
  cliModo("nuevo");
  setTimeout(function () { $(!$("cPhone").value ? "cPhone" : !$("cName").value ? "cName" : "cDoc").focus(); }, 30);
}
function cliElegir(c) {
  CLI.elegido = c; CLI.corregir = false;
  $("cName").value = c.name || ""; $("cPhone").value = ""; $("cDoc").value = ""; $("cEmail").value = "";
  $("cPhone").placeholder = c.tel ? "Nuevo teléfono (vacío: se queda " + c.tel + ")" : "0414 1234567";
  $("cDoc").placeholder = c.doc ? "Cédula: se queda " + c.doc : "Cédula o RIF (opcional)";
  $("cEmail").placeholder = c.correo ? "Correo nuevo (vacío: se queda)" : "Correo (opcional)";
  $("cConsent").checked = !!c.acepta;
  $("cFicha").innerHTML = cliFicha(c, false);
  cliModo("elegido");
  setTimeout(function () { $(CLI.cobro && !c.tel ? "cPhone" : "cOk").focus(); }, 30);
}
// La ficha: visitas, gasto, última visita, lo que suele pedir y la tarjeta de puntos (sellos desde el último canje)
function cliFicha(c, soloVer) {
  var v = num(c.visitas), dias = c.ultima ? Math.floor((Date.now() - new Date(c.ultima).getTime()) / 864e5) : null;
  var pend = Math.max(0, num(c.sellos) - 3 * num(c.canjes)), llenos = Math.min(pend, 3), faltan = 3 - llenos;
  return '<div class="row between" style="flex-wrap:nowrap"><span class="cnom">' + esc(c.name) + "</span>" +
      (soloVer ? "" : '<button type="button" class="clink" data-cli="cambiar">Cambiar</button>') + "</div>" +
    '<div class="muted">' + esc([c.tel || "sin teléfono", c.doc].filter(Boolean).join(" · ")) + "</div>" +
    (v ? '<div class="cstats"><span><b>' + v + "</b> " + (v === 1 ? "visita" : "visitas") + "</span><span><b>" + ref(num(c.gastado)) + "</b> en total</span>" +
           (dias != null ? "<span>última: " + (dias < 1 ? "hoy" : dias === 1 ? "ayer" : "hace " + dias + " días") + "</span>" : "") + "</div>" +
         ((c.suele || []).length ? '<div class="muted">Suele pedir: ' + esc(c.suele.join(", ")) + "</div>" : "")
       : '<div class="muted">Todavía sin visitas cobradas en la caja.</div>') +
    '<div class="csellos" title="Sellos registrados en la caja desde el último canje">Tarjeta de puntos: <span class="dots">' +
      [0, 1, 2].map(function (i) { return '<i class="' + (i < llenos ? "on" : "") + '"></i>'; }).join("") + "</span>" +
      (faltan ? "<span>" + llenos + " de 3 sellos · " + (faltan === 1 ? "le falta 1" : "le faltan " + faltan) + " para el canje</span>" : "<b>¡ya tiene el canje!</b>") + "</div>" +
    (soloVer ? "" : '<button type="button" class="clink" data-cli="corregir">Corregir sus datos</button>');
}
$("cFicha").addEventListener("click", function (e) {
  var b = e.target.closest("[data-cli]"); if (!b) return;
  if (b.dataset.cli === "cambiar") { CLI.elegido = null; cliModo("buscar"); setTimeout(function () { $("cQ").focus(); }, 30); return; }
  CLI.corregir = true; cliModo("elegido"); setTimeout(function () { $("cName").focus(); }, 30);
});
function cliGuardar(modo) {
  var e = CLI.elegido, name = (e && !CLI.corregir ? e.name : $("cName").value).trim(), tel = $("cPhone").value.replace(/\D/g, ""), seguir = CLI.cobro;
  if (name.length < 2) { $("cErr").textContent = "Escribe el nombre o la razón social."; return; }
  if (tel && tel.length < 10) { $("cErr").textContent = "El teléfono está incompleto (por ejemplo 0414 1234567)."; return; }
  if ((CLI.cobro || CLI.feria) && !tel && !(e && e.tel)) { $("cErr").textContent = "Escribe el teléfono del cliente (por ejemplo 0414 1234567)."; return; }
  if (isNaN(feriaNumLeido())) { $("cErr").textContent = "El número para ubicarlo va del 1 al 30."; return; }
  var args = { p_order: cur.order, p_doc: $("cDoc").value, p_name: name, p_phone: $("cPhone").value, p_email: $("cEmail").value, p_consent: $("cConsent").checked };
  if (e) args.p_customer = e.id; else args.p_modo = modo || "revisar";
  $("cOk").disabled = true;
  // (primero el número: si ya lo tiene otro pedido, se avisa aquí y no se guarda nada)
  feriaNumGuardar(cur.order).then(function () { return rpc("pos_set_customer", args); }).then(function (r) {
    if (r && r.conflicto) { cliConflicto(r); return; }
    $("cliDlg").close(); toast("Cliente guardado en el pedido");
    return loadOrder().then(function () { if (seguir) abrirCobro(false); });
  }).catch(function (err) { $("cErr").textContent = errMsg(err); $("cOk").disabled = false; });
}
// El teléfono o la cédula ya son de un cliente: ¿es la misma persona?
function cliConflicto(r) {
  var c = r.conflicto, porCed = r.por === "cedula";
  CLI.conflicto = r;
  $("cFicha").innerHTML = cliFicha(c, true);
  $("cConfTxt").textContent = (porCed ? "Esa cédula ya es de " : "Ese teléfono ya es de ") + c.name + ". ¿Es la misma persona?";
  $("cConfNo").textContent = porCed ? "No: corregir la cédula" : "No, es otra persona";
  cliModo("conflicto");
}
$("cConfSi").addEventListener("click", function () { CLI.elegido = CLI.conflicto.conflicto; CLI.corregir = false; cliGuardar(""); });
$("cConfNo").addEventListener("click", function () {
  if (CLI.conflicto.por === "cedula") { cliModo("nuevo"); setTimeout(function () { $("cDoc").focus(); $("cDoc").select(); }, 30); return; }
  cliModo("nuevo"); cliGuardar("nuevo");
});
$("cOk").addEventListener("click", function () { cliGuardar(""); });
$("cCancel").addEventListener("click", function () {
  $("cliDlg").close();
  if (CLI.feria && cur.order && cur.data && !cur.data.items.length && !cur.cart.length) $("back").click();   // Feria: sin datos no se abre
});
$("cSkip").addEventListener("click", function () { $("cliDlg").close(); abrirCobro(true); });
$("cSkipYummy").addEventListener("click", function () { $("cliDlg").close(); abrirCobro("yummy"); });
$("btnClient").addEventListener("click", clientForm);

// ---------------------------------------------------------------- Delivery
var delivEdit = null;
function delivForm(d) {
  delivEdit = d; $("delivTitle").textContent = d ? "Datos del delivery" : "Nuevo delivery"; $("dErr").textContent = "";
  $("dName").value = d && d.channel !== "yummy" ? d.customer : "";   // (el de Yummy es su número)
  // Revisión del 14/12: estas tres quedaron dentro del comentario de arriba desde la Parte 2, y un delivery nuevo traía el
  // teléfono, la dirección y el costo del anterior; al editar no se cargaban y al guardar se borraban
  $("dPhone").value = d && d.phone || ""; $("dAddr").value = d && d.address || ""; $("dFee").value = d ? num(d.delivery_fee) : "0";
  $("dChan").value = d && d.channel === "yummy" ? "yummy" : "propio"; delivChan();
  $("dCard").classList.add("hidden"); delivPhoneKey = "";
  $("delivDlg").showModal(); setTimeout(function () { if ($("dChan").value !== "yummy") $(d ? "dName" : "dPhone").focus(); }, 50);
  if (d && d.phone) delivLookup();
}
// Ficha del cliente: con el teléfono se llenan nombre y dirección y se ve qué suele pedir
var delivPhoneKey = "", delivTimer = null;
function delivLookup() {
  var digits = $("dPhone").value.replace(/\D/g, ""), key = digits.length >= 10 ? digits.slice(-10) : "";
  if (key === delivPhoneKey) return;
  delivPhoneKey = key;
  if (!key) { $("dCard").classList.add("hidden"); return; }
  rpc("pos_customer_by_phone", { p_phone: $("dPhone").value }).then(function (c) {
    if (key !== delivPhoneKey) return;
    if (!c) { $("dCard").innerHTML = "Cliente nuevo: se guardará al crear el pedido."; $("dCard").classList.remove("hidden"); return; }
    if (!$("dName").value.trim() && c.name) $("dName").value = c.name;
    if (!$("dAddr").value.trim() && c.address) $("dAddr").value = c.address;
    var n = num(c.orders), last = c.last_at ? Math.round((Date.now() - new Date(c.last_at).getTime()) / 86400000) : null;
    $("dCard").innerHTML = "<b>" + esc(c.name || "Cliente") + "</b> · " + (n ? n + (n === 1 ? " pedido" : " pedidos") + " · " + ref(c.spent) +
      (last != null ? " · último " + (last < 1 ? "hoy" : last === 1 ? "ayer" : "hace " + last + " días") : "") : "sin pedidos cobrados todavía") +
      (c.top && c.top.length ? '<div class="muted">Suele pedir: ' + esc(c.top.join(", ")) + "</div>" : "") +
      (c.notes ? '<div class="muted">Nota: ' + esc(c.notes) + "</div>" : "");
    $("dCard").classList.remove("hidden");
  }).catch(function () { $("dCard").classList.add("hidden"); });
}
$("dPhone").addEventListener("input", function () { clearTimeout(delivTimer); delivTimer = setTimeout(delivLookup, 350); });
// Yummy cobra su envío en su app: aquí no lleva costo de delivery. Y no se anotan datos del cliente (Edgar, 12/12): el pedido
// se numera solo («Yummy 1, 2, 3…»); los datos son solo para el delivery propio
function delivChan() {
  var y = $("dChan").value === "yummy";
  ["dFeeBox", "dPhone", "dName", "dAddr"].forEach(function (id) { $(id).classList.toggle("hidden", y); });
  if (y) { $("dFee").value = "0"; $("dCard").classList.add("hidden"); }
  show("dYummyNota", y);
}
$("dChan").addEventListener("change", delivChan);
$("dCancel").addEventListener("click", function () { $("delivDlg").close(); });
$("dOk").addEventListener("click", function () {
  var b = this; if (b.disabled) return;
  var yummy = $("dChan").value === "yummy";
  var a = yummy ? { p_name: "", p_phone: "", p_address: "", p_fee: 0, p_channel: "yummy" }
                : { p_name: $("dName").value.trim(), p_phone: $("dPhone").value.trim(), p_address: $("dAddr").value.trim(), p_fee: num($("dFee").value), p_channel: "propio" };
  if (!yummy && a.p_name.length < 2) { $("dErr").textContent = "Escribe el nombre del cliente."; return; }
  // Apagado hasta que responda el servidor, como «Enviar a cocina»: con el wifi lento, un segundo toque creaba otro delivery
  // igual con otro número del día (auditoría 30/11, S12)
  b.disabled = true;
  (delivEdit ? rpc("pos_set_delivery", Object.assign({ p_order: delivEdit.id }, a)).then(function () { return delivEdit.id; }) : rpc("pos_open_delivery", a))
    .then(function (id) { $("delivDlg").close(); return openOrder(id); }).catch(function (e) { $("dErr").textContent = errMsg(e); })
    .then(function () { b.disabled = false; });
});

// ---------------------------------------------------------------- Cuenta dividida por persona (colores)
var PCOL = ["#2563eb", "#dc2626", "#16a34a", "#ea580c", "#7c3aed", "#db2777", "#0d9488", "#ca8a04"];
var PNAME = ["Azul", "Rojo", "Verde", "Naranja", "Morado", "Rosado", "Turquesa", "Amarillo"];
function pcol(p) { return p > 0 ? PCOL[p - 1] : "#888"; }
function pname(p) { return p > 0 ? "Persona " + p + " · " + PNAME[p - 1] : "Sin asignar"; }
function splitN(d) { return d && d.split && num(d.split.n) >= 2 ? num(d.split.n) : 0; }
function unitsOf(d) { // cada unidad de cada plato (2 Gyozas = 2 unidades)
  var out = [];
  d.items.forEach(function (i) {
    if (i.status === "anulado") return;
    var q2 = num(i.qty), n = Math.ceil(q2), saved = d.split && d.split.units && d.split.units[i.id];
    for (var k = 0; k < n; k++) out.push({ item: i.id, k: k, name: i.name + (i.variant ? " " + i.variant : ""), price: Math.round(num(i.unit_price) * Math.min(1, q2 - k) * 100) / 100, person: saved ? num(saved[k]) : 0 });
  });
  return out;
}
function personDots(d, i) {
  var n = splitN(d), u = n && d.split.units && d.split.units[i.id]; if (!u || i.status === "anulado") return "";
  return '<span class="pdots">' + u.map(function (p) { return '<i class="pdot' + (p ? "" : " none") + '" style="--pc:' + pcol(p) + '" title="' + pname(p) + '"></i>'; }).join("") + "</span>";
}
function paidBy(d, p) { return (d.payments || []).reduce(function (s2, x) { return s2 + (num(x.person) === p ? num(x.amount_ref) : 0); }, 0); }
// Mismo cálculo que el servidor (pos_split): platos + parte proporcional de descuento y servicio + delivery en partes iguales
function splitCalc(d, units, n) {
  var t = d.totals, sub = num(t.subtotal), anyFree = units.some(function (u) { return !u.person; }), rows = [], acc = 0, last = 0;
  units.forEach(function (u) { if (u.person > last) last = u.person; });
  var list = []; for (var p = 1; p <= n; p++) list.push(p); if (anyFree) list.push(0);
  list.forEach(function (p) {
    var s2 = Math.round(units.reduce(function (a, u) { return a + (u.person === p ? u.price : 0); }, 0) * 100) / 100;
    var disc = sub > 0 ? Math.round(num(t.discount) * s2 / sub * 100) / 100 : 0, svc = Math.round((s2 - disc) * num(d.service_pct)) / 100,
      dl = p > 0 ? Math.round(num(t.delivery) / n * 100) / 100 : 0, tot = Math.round((s2 - disc + svc + dl) * 100) / 100;
    if (p === last && p > 0 && !anyFree) tot = Math.round((num(t.total) - acc) * 100) / 100;
    acc += tot; rows.push({ person: p, total: tot, paid: paidBy(d, p), count: units.filter(function (u) { return u.person === p; }).length });
  });
  return rows;
}
var sp = { n: 2, sel: 1, units: [], thenPay: false };
function openSplit(thenPay) {
  var d = cur.data; sp.thenPay = !!thenPay; sp.units = unitsOf(d);
  sp.n = splitN(d) || Math.max(2, Math.min(8, d.kind === "mesa" ? 2 : 2)); sp.sel = 1; $("spErr").textContent = "";
  drawSplit(); $("splitDlg").showModal();
}
function lockedP(p) { return p > 0 && paidBy(cur.data, p) > 0.009; } // quien ya pagó no se puede cambiar
function drawSplit() {
  var d = cur.data, rows = splitCalc(d, sp.units, sp.n);
  $("spN").textContent = sp.n;
  $("spPersons").innerHTML = rows.filter(function (r) { return r.person > 0; }).map(function (r) {
    var done = r.paid >= r.total - 0.02 && r.total > 0;
    return '<button type="button" data-p="' + r.person + '" style="--pc:' + pcol(r.person) + '"' + (r.person === sp.sel ? ' class="on' + (done ? " done" : "") + '"' : done ? ' class="done"' : "") + ">" +
      '<b><i class="pdot"></i>' + esc(pname(r.person)) + "</b><small>" + r.count + " plato" + (r.count === 1 ? "" : "s") + " · " + ref(r.total) + (done ? " · pagado ✓" : lockedP(r.person) ? " · abonó" : "") + "</small></button>";
  }).join("");
  var free = sp.units.filter(function (u) { return !u.person; }).length;
  $("spLeft").textContent = free ? "Faltan " + free + " plato" + (free === 1 ? "" : "s") + " por asignar" : "Todos los platos tienen dueño ✓";
  $("spLeft").style.color = free ? "var(--warn)" : "var(--ok)";
  $("spRest").disabled = !free || lockedP(sp.sel);
  $("spRest").innerHTML = '<i class="pdot" style="--pc:' + pcol(sp.sel) + '"></i> Lo que falta → ' + esc(pname(sp.sel));
  $("spUnits").innerHTML = sp.units.map(function (u, ix) {
    return '<button type="button" data-u="' + ix + '" style="--pc:' + (u.person ? pcol(u.person) : "transparent") + '"' + (u.person ? ' class="set"' : "") + (lockedP(u.person) ? " disabled" : "") + ">" +
      "<span>" + esc(u.name) + "<small>" + ref(u.price) + "</small></span>" + (u.person ? '<b class="tag">P' + u.person + "</b>" : "") + "</button>";
  }).join("") || '<p class="muted">No hay platos.</p>';
  var maxPaid = 0; for (var p = 1; p <= 8; p++) if (lockedP(p)) maxPaid = p;
  $("spMinus").disabled = sp.n <= Math.max(2, maxPaid); $("spPlus").disabled = sp.n >= 8;
}
$("spPersons").addEventListener("click", function (e) { var b = e.target.closest("[data-p]"); if (b) { sp.sel = Number(b.dataset.p); drawSplit(); } });
$("spUnits").addEventListener("click", function (e) {
  var b = e.target.closest("[data-u]"); if (!b || b.disabled) return;
  if (lockedP(sp.sel)) { $("spErr").textContent = pname(sp.sel) + " ya pagó: elige otra persona."; return; }
  var u = sp.units[Number(b.dataset.u)]; u.person = u.person === sp.sel ? 0 : sp.sel; $("spErr").textContent = ""; drawSplit();
});
$("spRest").addEventListener("click", function () { sp.units.forEach(function (u) { if (!u.person) u.person = sp.sel; }); drawSplit(); });
$("spMinus").addEventListener("click", function () {
  sp.n = Math.max(2, sp.n - 1); sp.units.forEach(function (u) { if (u.person > sp.n) u.person = 0; }); if (sp.sel > sp.n) sp.sel = sp.n; drawSplit();
});
$("spPlus").addEventListener("click", function () { sp.n = Math.min(8, sp.n + 1); sp.sel = sp.n; drawSplit(); });
$("spCancel").addEventListener("click", function () { $("splitDlg").close(); if (sp.thenPay) $("pay").click(); });
function saveSplit(clear) {
  var units = {}; sp.units.forEach(function (u) { (units[u.item] = units[u.item] || [])[u.k] = u.person; });
  return rpc("pos_set_split", { p_order: cur.order, p_split: clear ? null : { n: sp.n, units: units } }).then(loadOrder);
}
$("spClear").addEventListener("click", function () {
  if (sp.units.some(function (u) { return lockedP(u.person); })) { $("spErr").textContent = "Alguien ya pagó su parte: no se puede quitar la división."; return; }
  if (!confirm("¿Quitar la división? La cuenta vuelve a ser una sola.")) return;
  saveSplit(true).then(function () { $("splitDlg").close(); toast("División quitada"); if (sp.thenPay) $("pay").click(); }).catch(function (e) { $("spErr").textContent = errMsg(e); });
});
$("spSave").addEventListener("click", function () {
  saveSplit(false).then(function () { $("splitDlg").close(); toast("Cuenta dividida entre " + sp.n); if (sp.thenPay) $("pay").click(); }).catch(function (e) { $("spErr").textContent = errMsg(e); });
});
$("spPrint").addEventListener("click", function () {
  var free = sp.units.filter(function (u) { return !u.person; }).length;
  if (free && !confirm("Quedan " + free + " platos sin asignar. ¿Imprimir igual?")) return;
  saveSplit(false).then(function () { return rpc("pos_precuenta", { p_order: cur.order }); }).then(function () {
    $("splitDlg").close(); var t = tableById(cur.data.table_id); toast(t && t.area === "Edo" ? "Precuenta por persona enviada a Edo" : "Precuenta por persona enviada a caja"); return loadOrder();
  }).catch(function (e) { $("spErr").textContent = errMsg(e); });
});
$("splitBtn").addEventListener("click", function () { openSplit(false); });
