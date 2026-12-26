// ---------------------------------------------------------------- Cambios de ingredientes entre maids (Edgar, 21/12)
// En la mochila, un ingrediente tiene «Cambiar»: se elige a una compañera y uno de sus ingredientes de la misma rareza (y el
// mismo brillo) y se manda la propuesta con el PIN. La carta queda reservada (en su espacio, apagada, «EN CAMBIO») hasta que
// la compañera responde, la que propuso la cancela o termina el día de turno. La compañera ve el aviso en Mi perfil (un
// puntito en la chapita y en «Mochila», y la propuesta en «Hoy» y arriba de su mochila) y la acepta con su PIN o la rechaza.
// Hasta 3 cambios hechos por día cada una y 3 propuestas esperando. Todo lo decide la base (trueques.sql): con una base sin
// esas funciones, mis_estado no manda «trueques» y nada de esto sale (ni el botón «Cambiar»).
var TRQ = { est: null, at: 0, err: "", pidiendo: null, op: null };
// ¿Hay cambios? (lo dice mis_estado, el aviso liviano de cada vuelta)
function trqActivo() { var t = typeof SHIBU !== "undefined" && SHIBU.est && SHIBU.est.trueques; return !!(t && t.activo); }
// Las propuestas que le llegaron hoy (del aviso de mis_estado)
function trqLlegan(e) { var t = e && e.trueques; return (t && t.activo && t.llegan) || []; }
function trqS(n, uno, varios) { return n + " " + (n === 1 ? uno : varios); }
// Lo de sus cambios para la mochila (drp_trueques): se pide junto con la mochila
function trqPide() {
  if (!U || !trqActivo()) return Promise.resolve();
  if (TRQ.pidiendo) return TRQ.pidiendo;
  var quien = U.id;
  TRQ.pidiendo = rpc("drp_trueques").then(function (v) {
    if (!U || U.id !== quien) return;
    TRQ.est = v; TRQ.at = Date.now(); TRQ.err = "";
    // el aviso de Mi perfil queda al día con lo que se acaba de ver (sin esperar la próxima vuelta de mis_estado)
    if (v && SHIBU.est && SHIBU.est.trueques && SHIBU.est.trueques.activo) SHIBU.est.trueques.llegan = (v.llegan || []).map(trqAviso);
  }, function (err) { if (U && U.id === quien) TRQ.err = errMsg(err) || "Sin conexión"; }).then(function () {
    TRQ.pidiendo = null;
    if (!U || U.id !== quien) return;
    trqAlDia();
  });
  return TRQ.pidiendo;
}
// Una propuesta completa, como la manda el aviso liviano
function trqAviso(t) {
  return { id: t.id, de: (t.de || {}).nombre, da: trqNom(t.da), da_item: (t.da || {}).item, pide: trqNom(t.pide), pide_item: (t.pide || {}).item, acabado: (t.da || {}).acabado || "",
    acabado_para: (t.pide || {}).acabado || "" };
}
// Lo que se ve de Mi perfil se pone al día: la chapita, las secciones y la abierta
function trqAlDia() {
  if (typeof shibuChip === "function") shibuChip();
  if (!$("perfilDlg") || !$("perfilDlg").open) return;
  if (typeof shibuHubLado === "function") shibuHubLado();
  if ((HUB.tab === "mochila" || HUB.tab === "hoy") && typeof shibuHubPanel === "function") shibuHubPanel(true);
}
function trqSalir() {
  TRQ.est = null; TRQ.at = 0; TRQ.err = ""; TRQ.pidiendo = null; TRQ.op = null;
  var d = $("trqDlg"); if (d && d.open) d.close();
}
function trqFirma() { return [TRQ.at, TRQ.err, JSON.stringify(trqLlegan(SHIBU.est).map(function (x) { return x.id; }))].join("|"); }

// ---- Cómo se dicen las cosas
var TRQ_BRILLO = { neon: "neón", dorado: "dorado", especial: "especial" };
function trqNom(c) { return c ? c.nombre + (TRQ_BRILLO[c.acabado] ? " " + TRQ_BRILLO[c.acabado] : "") : ""; }
// «tu Nori», «tus Fideos» (los nombres en plural llevan «tus»; el brillo no cuenta: «tus Fideos neón»)
function trqPlural(nombre) { return /s$/i.test(String(nombre || "").replace(/ (neón|dorado|especial)$/, "")); }
function trqTu(c) { return (trqPlural(c && c.nombre) ? "tus " : "tu ") + trqNom(c); }
function trqSu(c) { return (trqPlural(c && c.nombre) ? "sus " : "su ") + trqNom(c); }
function trqRareza(r) { return String((DRP_RAREZA[r] || "Común")).toLowerCase(); }
function trqRarezaPl(r) { return { comun: "comunes", poco: "poco comunes", raro: "raros", leg: "legendarios" }[r] || "comunes"; }
// La clase de lo que se puede pedir: la rareza y el brillo de su carta («comunes», «raros dorados»; en singular, «común neón»)
var TRQ_BRILLO_PL = { neon: "neón", dorado: "dorados", especial: "especiales" };
// Lo que se puede pedir por esta carta (Edgar, 26/12): si tiene brillo, el mismo brillo o normal; si es normal, de cualquier brillo
function trqClasePide(c, uno) {
  var base = trqClase(Object.assign({}, c, { acabado: "" }), uno), a = c && c.acabado;
  return TRQ_BRILLO[a] ? base + " " + (uno ? TRQ_BRILLO[a] + " o normal" : (TRQ_BRILLO_PL[a] || TRQ_BRILLO[a]) + " o normales") : base;
}
function trqClase(c, uno) { var a = c && c.acabado; return uno ? trqRareza(c.rareza) + (TRQ_BRILLO[a] ? " " + TRQ_BRILLO[a] : "") : trqRarezaPl(c.rareza) + (TRQ_BRILLO_PL[a] ? " " + TRQ_BRILLO_PL[a] : ""); }
// El dibujo chico de un ingrediente (el mismo pixel art de la mochila)
function trqArte(c) {
  if (!c) return "";
  var r = DRP_RAREZA[c.rareza] ? c.rareza : "comun", a = DRP_ACABADO[c.acabado] ? c.acabado : "";
  return '<span class="drp-ranura tq-mini r-' + r + (a ? " a-" + a : "") + (c.zona ? " z-" + esc(c.zona) : "") + '" aria-hidden="true">' +
    (drpPixel(c.item, c.acabado) || drpSvg(c.icono)) + "</span>";
}
var TRQ_FLECHAS = '<svg class="tq-flechas" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/></svg>';
function trqPar(a, b) { return '<span class="tq-par">' + trqArte(a) + TRQ_FLECHAS + trqArte(b) + "</span>"; }

// ---- Los topes de hoy
function trqHoy() { var t = TRQ.est || {}; return { hechos: Number(t.hoy) || 0, max: Number(t.por_dia) || 3, esperan: (t.mias || []).length, esperanMax: Number(t.esperando_max) || 3 }; }
// Por qué no puede proponer otro (o "" si puede)
function trqLimite() {
  if (!TRQ.est) return "";
  var h = trqHoy();
  if (h.hechos >= h.max) return "Ya hiciste tus " + h.max + " cambios de hoy: mañana puedes cambiar otra vez";
  if (h.esperan >= h.esperanMax) return "Tienes " + h.esperanMax + " propuestas esperando: cancela una o espera a que te respondan";
  return "";
}
function trqTopesTxt() {
  var h = trqHoy();
  return "Hoy: " + h.hechos + " de " + h.max + " cambios · " + h.esperan + " de " + h.esperanMax + " propuestas esperando";
}

// ---- En la mochila
// «Cambiar» debajo de un ingrediente (al lado de «Vender»)
function trqBoton(g) {
  if (!trqActivo() || !g || !g.carta || g.carta.tipo !== "ingrediente") return "";
  var lim = trqLimite();
  return '<button type="button" class="b3" data-daccion="cambiar"' + (lim || DRP.ocupada ? " disabled" : "") + "><b>Cambiar</b> <small>con una compañera</small></button>" +
    (lim ? '<span class="da-nota tq-lim">' + esc(lim) + "</span>" : "");
}
// Sus cartas reservadas que no tienen otra igual en la mochila: ocupan su propio espacio (apagado, «EN CAMBIO»)
function trqSueltas(grupos) {
  var hay = {};
  (grupos || []).forEach(function (g) { hay[g.carta.item + "|" + (g.carta.acabado || "")] = true; });
  return ((TRQ.est && TRQ.est.mias) || []).filter(function (t) { var k = t.da.item + "|" + (t.da.acabado || ""); if (hay[k]) return false; hay[k] = true; return true; });
}
function trqEspacios() { return trqActivo() ? trqSueltas(drpGrupos((DRP.est && DRP.est.cartas) || [])).length : 0; }
function trqRanuras(f) {
  if (!trqActivo() || (f !== "todo" && f !== "ingredientes")) return "";
  return trqSueltas(drpGrupos((DRP.est && DRP.est.cartas) || [])).map(function (t) {
    var c = t.da, r = DRP_RAREZA[c.rareza] ? c.rareza : "comun", a = DRP_ACABADO[c.acabado] ? c.acabado : "", sel = DRP.sel === "trq:" + t.id;
    return '<button type="button" class="drp-ranura tq-reservada r-' + r + (a ? " a-" + a : "") + (c.zona ? " z-" + esc(c.zona) : "") + (sel ? " sel" : "") +
      '" data-dtrq="' + esc(t.id) + '" aria-pressed="' + sel + '" aria-label="' + esc(trqNom(c) + ", reservada para tu cambio con " + t.para.nombre) + '">' +
      (drpPixel(c.item, c.acabado) || drpSvg(c.icono)) + '<span class="dr-trq">EN CAMBIO</span></button>';
  }).join("");
}
// Al tocar la reservada: lo que espera y «Cancelar»
function trqDetalleHtml(id) {
  var t = ((TRQ.est && TRQ.est.mias) || []).find(function (x) { return String(x.id) === String(id); });
  if (!t) return "";
  var c = t.da, r = DRP_RAREZA[c.rareza] ? c.rareza : "comun";
  return '<div class="drp-det tq-det" aria-live="polite">' + DRP_DET_CERRAR + drpCarta(Object.assign({ tipo: "ingrediente", linea: "En cambio" }, c), {}) +
    '<span class="drp-ranura dd-ficha tq-reservada r-' + r + (c.zona ? " z-" + esc(c.zona) : "") + '" aria-hidden="true">' + (drpPixel(c.item, c.acabado) || drpSvg(c.icono)) + "</span>" +
    '<div class="dd-txt"><h3>' + esc(trqNom(c)) + '</h3><p class="dd-chips"><span class="dd-r r-' + r + '">' + DRP_RAREZA[r] + '</span><span class="dd-cuenta tq-chip">En cambio</span></p>' +
    '<p class="dd-que">' + esc("Reservada para tu cambio con " + t.para.nombre + ": " + trqTu(c) + " por " + trqSu(t.pide) + ".") + "</p>" +
    '<p class="tq-vuelve">' + esc("Si " + t.para.nombre + " no acepta, si lo cancelas o al terminar el día, vuelve a tu mochila.") + "</p></div>" +
    '<span class="drp-acciones"><button type="button" class="b3" data-tqcancelar="' + esc(t.id) + '"' + (TRQ.op && TRQ.op.ocupada ? " disabled" : "") +
    "><b>Cancelar</b> <small>el cambio</small></button></span></div>";
}
// Arriba de la mochila: las propuestas que le llegaron (Ver), las suyas esperando (Cancelar) y lo que pasó hoy, con los topes
function trqMochilaHtml() {
  if (!trqActivo() || !TRQ.est || TRQ.est.activo === false) return "";
  var t = TRQ.est, llegan = t.llegan || [], mias = t.mias || [], cerrados = (t.cerrados || []).slice(0, 3), yo = U && U.id;
  if (!llegan.length && !mias.length && !cerrados.length && !(Number(t.hoy) > 0)) return "";
  var filas = llegan.map(function (x) {
    return '<div class="tq-fila llega">' + trqPar(x.da, x.pide) + '<span class="tq-txt"><b>' + esc(x.de.nombre + " te propone un cambio") + "</b><small>" +
      esc(trqSu(x.da).replace(/^./, function (m) { return m.toUpperCase(); }) + " por " + trqTu(x.pide)) + '</small></span><button type="button" class="si" data-tqver="' + esc(x.id) + '">Ver</button></div>';
  }).concat(mias.map(function (x) {
    return '<div class="tq-fila mia">' + trqPar(x.da, x.pide) + '<span class="tq-txt"><b>' + esc("Esperando a " + x.para.nombre) + "</b><small>" +
      esc(trqTu(x.da).replace(/^./, function (m) { return m.toUpperCase(); }) + " por " + trqSu(x.pide)) + '</small></span><button type="button" data-tqcancelar="' + esc(x.id) +
      '"' + (TRQ.op && TRQ.op.ocupada ? " disabled" : "") + ">Cancelar</button></div>";
  })).concat(cerrados.map(function (x) {
    var mia = x.de.id === yo, otra = mia ? x.para.nombre : x.de.nombre, txt;
    if (x.estado === "aceptado") txt = mia ? otra + " aceptó: " + trqTu(x.da) + " por " + trqSu(x.pide) : "Cambiaste con " + otra + ": " + trqTu(x.pide) + " por " + trqSu(x.da);
    else if (x.estado === "rechazado") txt = mia ? otra + " no aceptó: " + trqTu(x.da) + " volvió a tu mochila" : "No aceptaste el cambio de " + otra;
    else if (x.estado === "vencido") txt = mia ? "Tu propuesta a " + otra + " venció: " + trqTu(x.da) + " volvió a tu mochila" : "La propuesta de " + otra + " venció";
    else txt = mia ? (x.motivo === "sin_carta" ? "Tu propuesta a " + otra + " se canceló: la carta ya no estaba" : "Cancelaste tu propuesta a " + otra)
                   : otra + " canceló su propuesta";
    return '<div class="tq-fila cerrado e-' + esc(x.estado) + '"><span class="tq-punto" aria-hidden="true"></span><span class="tq-txt"><small>' + esc(txt) + "</small></span></div>";
  }));
  return '<section class="tq-caja" aria-label="Cambios con tus compañeras"><div class="tq-cab"><b>Cambios</b><span>' + esc(trqTopesTxt()) + "</span></div>" + filas.join("") + "</section>";
}
// En «Hoy»: las propuestas que le llegaron (del aviso de mis_estado, sin pedir nada más)
function trqHoyHtml(e) {
  return trqLlegan(e).map(function (x) {
    // (lo que pide puede tener otro brillo que lo que da: un neón por uno normal; sin «acabado_para», el aviso de antes del 26/12)
    var a = { item: x.da_item, acabado: x.acabado, rareza: null }, b = { item: x.pide_item, acabado: x.acabado_para != null ? x.acabado_para : x.acabado, rareza: null };
    return '<div class="tq-hoy">' + '<span class="tq-par">' + trqArteSolo(a) + TRQ_FLECHAS + trqArteSolo(b) + "</span>" +
      '<span class="tq-txt"><b>' + esc(x.de + " te propone un cambio") + "</b><small>" + esc((trqPlural(x.da) ? "Sus " : "Su ") + x.da + " por " + (trqPlural(x.pide) ? "tus " : "tu ") + x.pide + ".") + "</small></span>" +
      '<button type="button" class="si" data-tqver="' + esc(x.id) + '">Ver</button></div>';
  }).join("");
}
function trqArteSolo(c) { return '<span class="drp-ranura tq-mini" aria-hidden="true">' + (drpPixel(c.item, c.acabado) || drpSvg(c.item)) + "</span>"; }

// ---- La ventana del cambio
function trqDlgEl() {
  var d = $("trqDlg");
  if (!d) {
    d = document.createElement("dialog"); d.id = "trqDlg"; d.className = "drp-dlg tq-dlg"; d.setAttribute("aria-labelledby", "trqTit");
    d.addEventListener("close", function () { if (TRQ.op && !TRQ.op.ocupada) TRQ.op = null; });
    document.body.appendChild(d);
  }
  return d;
}
function trqCerrar() { var d = $("trqDlg"); TRQ.op = null; if (d && d.open) d.close(); }
var TRQ_X = '<button type="button" class="dd-cerrar" data-tqcerrar="1" aria-label="Cerrar">×</button>';
function trqAvatar(nombre, i) {
  return '<span class="tq-ava c' + (i % 4) + '" aria-hidden="true">' + esc(String(nombre || "?").charAt(0).toUpperCase()) + "</span>";
}
// El teclado del PIN (como el de entrar): 4 números
function trqPinHtml(o, txt) {
  var n = o.pin.length, k = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "borrar"];
  return '<div class="tq-pin"><b>' + esc(txt) + '</b><span class="tq-puntos" role="img" aria-label="' + n + ' de 4 números">' +
    [0, 1, 2, 3].map(function (i) { return "<i" + (i < n ? ' class="on"' : "") + "></i>"; }).join("") + "</span>" +
    '<p class="tq-err" role="alert">' + esc(o.error || "") + "</p>" +
    '<div class="tq-teclas">' + k.map(function (x) {
      if (!x) return "<span></span>";
      if (x === "borrar") return '<button type="button" data-tqtecla="borrar" aria-label="Borrar">⌫</button>';
      return '<button type="button" data-tqtecla="' + x + '">' + x + "</button>";
    }).join("") + "</div></div>";
}
function trqCartaDe(c, linea, n) { return drpCarta(Object.assign({ tipo: "ingrediente" }, c, { linea: linea }), { n: n || 0 }); }
function trqPinta() {
  var o = TRQ.op, d = trqDlgEl(); if (!o) return;
  var h = "", bot = "";
  if (o.paso === "cargando") {
    h = "<h2 id=\"trqTit\">" + esc(o.titulo || "Cambiar") + '</h2><div class="hub-cargando" role="status" aria-label="Cargando"><i></i><i></i><i></i></div>';
    bot = '<button type="button" data-tqcerrar="1">Cerrar</button>';
  } else if (o.paso === "error") {
    h = "<h2 id=\"trqTit\">" + esc(o.titulo || "Cambiar") + '</h2><p class="tq-aviso">' + esc(o.error) + "</p>";
    bot = '<button type="button" class="si" data-tqcerrar="1">Entendido</button>';
  } else if (o.paso === "companera") {
    var op = o.datos, hoy = Number(op.hoy) || 0, max = Number(op.por_dia) || 3;
    h = TRQ_X + '<h2 id="trqTit">' + esc("Cambiar " + trqNom(op.carta)) + '</h2><p class="dd-sub">' +
      esc("1 por 1: elige a una compañera y uno de sus ingredientes " + trqClasePide(op.carta) + ".") + "</p>" +
      '<div class="tq-comps">' + (op.companeras || []).map(function (x, i) {
        var n = (x.ingredientes || []).length, lleno = Number(x.hoy) >= max;
        var sub = lleno ? "Ya hizo sus " + max + " cambios de hoy" : n ? trqS(n, "ingrediente " + trqClasePide(op.carta, true), "ingredientes " + trqClasePide(op.carta))
          : "No tiene " + trqClasePide(op.carta) + " para cambiar";
        return '<button type="button" class="tq-comp" data-tqcomp="' + esc(x.id) + '"' + (lleno || !n ? " disabled" : "") + ">" + trqAvatar(x.nombre, i) +
          "<span><b>" + esc(x.nombre) + "</b><small>" + esc(sub) + "</small></span></button>";
      }).join("") + "</div>" +
      (!(op.companeras || []).length ? '<p class="tq-aviso">Todavía no hay compañeras que jueguen.</p>' : "") +
      '<p class="tq-nota">' + esc("Hoy llevas " + hoy + " de " + max + " cambios. Tu carta queda guardada hasta que te respondan o termine el día.") + "</p>";
    bot = '<button type="button" data-tqcerrar="1">Cerrar</button>';
  } else if (o.paso === "ingrediente") {
    var cp = o.comp;
    h = TRQ_X + '<h2 id="trqTit">' + esc("Los " + trqClasePide(o.datos.carta) + " de " + cp.nombre) + '</h2><p class="dd-sub">' +
      esc("¿Qué quieres por " + trqTu(o.datos.carta) + "? Toca uno.") + "</p>" +
      '<div class="drp-cartas tq-ings">' + (cp.ingredientes || []).map(function (x) {
        return drpCarta(Object.assign({ tipo: "ingrediente", linea: x.n === 1 ? "Tiene 1" : "Tiene " + x.n }, x), { n: x.n, boton: true, clave: "tq:" + x.item + "|" + (x.acabado || "") });
      }).join("") + "</div>";
    bot = '<button type="button" data-tqatras="1">Atrás</button>';
  } else if (o.paso === "pin") {
    var cp2 = o.comp, it = o.item;
    h = TRQ_X + '<h2 id="trqTit">' + esc("Tu propuesta para " + cp2.nombre) + "</h2>" +
      '<div class="tq-conf"><div class="tq-lados"><div class="tq-lado">' + trqCartaDe(o.datos.carta, "Das") + "</div>" + TRQ_FLECHAS +
      '<div class="tq-lado">' + trqCartaDe(it, "Recibes") + "</div>" +
      '<p class="tq-nota">' + esc(trqTu(o.datos.carta).replace(/^./, function (m) { return m.toUpperCase(); }) + " queda guardado para este cambio hasta que " + cp2.nombre +
        " responda o termine el día. " + cp2.nombre + " lo acepta con su PIN.") + "</p></div>" +
      trqPinHtml(o, "Escribe tu PIN para mandarla") + "</div>";
    bot = '<button type="button" data-tqatras="1"' + (o.ocupada ? " disabled" : "") + '>Atrás</button><button type="button" class="si" data-tqmandar="1"' +
      (o.pin.length < 4 || o.ocupada ? " disabled" : "") + ">" + (o.ocupada ? "Mandando…" : "Mandar propuesta") + "</button>";
  } else if (o.paso === "ver") {
    var t = o.trueque, hh = trqHoy(), tiene = Number(t.tiene) || 0, no = "";
    if (!tiene) no = "Ya no tienes " + trqNom(t.pide) + ": puedes rechazarlo.";
    else if (hh.hechos >= hh.max) no = "Ya hiciste tus " + hh.max + " cambios de hoy: mañana puedes cambiar otra vez.";
    else if (Number(t.hoy_de) >= hh.max) no = t.de.nombre + " ya hizo sus " + hh.max + " cambios de hoy: este cambio no se puede hacer.";
    h = TRQ_X + '<h2 id="trqTit">' + esc(t.de.nombre + " te propone un cambio") + '</h2><p class="dd-sub">' +
      esc("1 por 1: " + trqSu(t.da) + " por " + trqTu(t.pide) + ".") + "</p>" +
      '<div class="tq-conf"><div class="tq-lados"><div class="tq-lado">' + trqCartaDe(t.da, "Recibes") + "</div>" + TRQ_FLECHAS +
      '<div class="tq-lado">' + trqCartaDe(t.pide, tiene === 1 ? "Das · tienes 1" : "Das · tienes " + tiene) + "</div>" +
      '<p class="tq-nota' + (no ? " no" : "") + '">' + esc(no || "Hoy llevas " + hh.hechos + " de " + hh.max + " cambios. Si lo aceptas, se cambian las dos cartas al momento.") + "</p></div>" +
      (no ? "" : trqPinHtml(o, "Escribe tu PIN para aceptar")) + "</div>";
    bot = '<button type="button" data-tqrechazar="' + esc(t.id) + '"' + (o.ocupada ? " disabled" : "") + ">Rechazar</button>" +
      (no ? "" : '<button type="button" class="si" data-tqaceptar="' + esc(t.id) + '"' + (o.pin.length < 4 || o.ocupada ? " disabled" : "") + ">" +
        (o.ocupada ? "Cambiando…" : "Aceptar cambio") + "</button>");
  } else if (o.paso === "listo") {
    h = '<h2 id="trqTit">' + esc(o.titulo) + '</h2><p class="dd-sub">' + esc(o.sub) + "</p>" + (o.cuerpo || "");
    bot = '<button type="button" class="si" data-tqcerrar="1">Listo</button>';
  }
  d.className = "drp-dlg tq-dlg paso-" + o.paso;
  d.innerHTML = h + '<div class="dd-bot">' + bot + "</div>";
  if (!d.open) d.showModal();
}

// ---- Lo que hace la maid
// «Cambiar» en un ingrediente: trae a las compañeras con lo que tienen de esa rareza
function trqAbre(g) {
  if (!U || !g || !g.ids.length || (TRQ.op && TRQ.op.ocupada)) return;
  var lim = trqLimite(); if (lim) { toast(lim, true); return; }
  var quien = U.id, id = g.ids[0];
  TRQ.op = { modo: "proponer", paso: "cargando", titulo: "Cambiar " + trqNom(g.carta), carta: id, pin: "", error: "" };
  trqPinta();
  rpc("drp_trueque_opciones", { p_carta: Number(id) }).then(function (v) {
    if (!U || U.id !== quien || !TRQ.op || TRQ.op.carta !== id) return;
    TRQ.op.datos = v; TRQ.op.paso = "companera"; trqPinta();
  }, function (err) {
    if (!U || U.id !== quien || !TRQ.op) return;
    TRQ.op.paso = "error"; TRQ.op.error = errMsg(err) || "No se pudo"; trqPinta();
  });
}
function trqMandar() {
  var o = TRQ.op; if (!U || !o || o.ocupada || o.pin.length < 4) return;
  var quien = U.id;
  o.ocupada = true; o.error = ""; trqPinta();
  rpc("drp_trueque_proponer", { p_carta: Number(o.carta), p_para: Number(o.comp.id), p_item: o.item.item, p_acabado: o.item.acabado || "", p_pin: o.pin }).then(function (r) {
    if (!U || U.id !== quien) return;
    o.ocupada = false; o.pin = ""; o.paso = "listo"; o.titulo = "¡Propuesta enviada!";
    o.sub = o.comp.nombre + " la ve en su Mi perfil. Si la acepta, " + trqNom(o.item) + " llega a tu mochila; mientras, " + trqTu(o.datos.carta) + " queda guardado.";
    o.cuerpo = '<div class="tq-lados tq-listo"><div class="tq-lado">' + trqCartaDe(o.datos.carta, "Guardada") + "</div>" + TRQ_FLECHAS +
      '<div class="tq-lado">' + trqCartaDe(o.item, "De " + o.comp.nombre) + "</div></div>";
    SON.tocar("enviado");
    trqPinta();
    if (TRQ.est) TRQ.est.mias = (TRQ.est.mias || []).concat([r]);
    if (typeof drpPide === "function") drpPide(true);
  }, function (err) {
    if (!U || U.id !== quien || !TRQ.op) return;
    o.ocupada = false; o.pin = "";
    o.error = /PIN incorrecto/.test(errMsg(err)) ? "Ese no es tu PIN: escríbelo otra vez." : errMsg(err) || "No se pudo";
    trqPinta();
  });
}
// Ver una propuesta que le llegó (desde «Hoy» o la mochila): con su PIN la acepta; o la rechaza
function trqVer(id) {
  if (!U) return;
  var quien = U.id;
  var abre = function () {
    var t = ((TRQ.est && TRQ.est.llegan) || []).find(function (x) { return String(x.id) === String(id); });
    if (!t) { TRQ.op = { modo: "ver", paso: "error", titulo: "Cambio", error: TRQ.err || "Esa propuesta ya no está: la cancelaron o venció." }; trqPinta(); return; }
    TRQ.op = { modo: "ver", paso: "ver", trueque: t, pin: "", error: "" }; trqPinta();
  };
  if (TRQ.est && Date.now() - TRQ.at < 15000) { abre(); return; }
  TRQ.op = { modo: "ver", paso: "cargando", titulo: "Cambio", pin: "" }; trqPinta();
  trqPide().then(function () { if (U && U.id === quien && TRQ.op && TRQ.op.modo === "ver") abre(); });
}
function trqAceptar(id) {
  var o = TRQ.op; if (!U || !o || o.ocupada || o.pin.length < 4) return;
  var quien = U.id, t = o.trueque;
  o.ocupada = true; o.error = ""; trqPinta();
  rpc("drp_trueque_aceptar", { p_trueque: Number(id), p_pin: o.pin }).then(function (r) {
    if (!U || U.id !== quien) return;
    o.ocupada = false; o.pin = ""; o.paso = "listo"; o.titulo = "¡Cambio hecho!";
    o.sub = "Ya está en tu mochila y " + t.de.nombre + " recibió " + trqTu(t.pide) + ".";
    o.cuerpo = r && r.recibes ? '<div class="drp-cartas tq-listo">' + drpCarta(Object.assign({ tipo: "ingrediente" }, r.recibes), { nuevo: true }) + "</div>" : "";
    SON.tocar("logro");
    trqPinta();
    trqQuita(id);
    if (typeof drpPide === "function") drpPide(true);
  }, function (err) {
    if (!U || U.id !== quien || !TRQ.op) return;
    o.ocupada = false; o.pin = "";
    o.error = /PIN incorrecto/.test(errMsg(err)) ? "Ese no es tu PIN: escríbelo otra vez." : errMsg(err) || "No se pudo";
    trqPinta();
  });
}
// Rechazar (ella) o cancelar (la que propuso): con el PIN de la tablet, sin preguntar otra vez
function trqCerrarCambio(id, rechazar) {
  if (!U || (TRQ.op && TRQ.op.ocupada)) return;
  var quien = U.id, t = (((TRQ.est || {})[rechazar ? "llegan" : "mias"]) || []).find(function (x) { return String(x.id) === String(id); });
  var o = TRQ.op; if (o) { o.ocupada = true; trqPinta(); }
  rpc(rechazar ? "drp_trueque_rechazar" : "drp_trueque_cancelar", { p_trueque: Number(id) }).then(function () {
    if (!U || U.id !== quien) return;
    if (rechazar) toast(t ? "No aceptaste el cambio de " + t.de.nombre : "No aceptaste el cambio");
    else toast(t ? "Cancelaste tu propuesta: " + trqTu(t.da) + " volvió a tu mochila" : "Cancelaste tu propuesta");
    trqCerrar();
    trqQuita(id);
    if (DRP.sel === "trq:" + id) DRP.sel = null;
    if (typeof drpPide === "function") drpPide(true);
  }, function (err) {
    if (!U || U.id !== quien) return;
    if (TRQ.op) { TRQ.op.ocupada = false; TRQ.op.error = errMsg(err) || "No se pudo"; trqPinta(); }
    else drpFalla(err);
  });
}
// Lo que ya se respondió sale del aviso enseguida
function trqQuita(id) {
  var t = SHIBU.est && SHIBU.est.trueques;
  if (t && t.llegan) t.llegan = t.llegan.filter(function (x) { return String(x.id) !== String(id); });
  if (TRQ.est) ["llegan", "mias"].forEach(function (k) { TRQ.est[k] = (TRQ.est[k] || []).filter(function (x) { return String(x.id) !== String(id); }); });
  TRQ.at = Date.now();
  trqAlDia();
}
function trqTecla(k) {
  var o = TRQ.op; if (!o || o.ocupada || (o.paso !== "pin" && o.paso !== "ver")) return;
  if (k === "borrar") o.pin = o.pin.slice(0, -1);
  else if (/^\d$/.test(k) && o.pin.length < 4) o.pin += k;
  o.error = "";
  trqPinta();
}
document.addEventListener("click", function (ev) {
  var t = ev.target; if (!t.closest) return;
  var dlg = t.closest("#trqDlg");
  if (dlg) {
    if (t.closest("[data-tqcerrar]")) { trqCerrar(); return; }
    var tk = t.closest("[data-tqtecla]"); if (tk) { trqTecla(tk.dataset.tqtecla); return; }
    var o = TRQ.op; if (!o) return;
    if (t.closest("[data-tqatras]")) { if (o.ocupada) return; o.paso = o.paso === "pin" ? "ingrediente" : "companera"; o.pin = ""; o.error = ""; trqPinta(); return; }
    var cp = t.closest("[data-tqcomp]");
    if (cp && o.paso === "companera") {
      o.comp = ((o.datos || {}).companeras || []).find(function (x) { return String(x.id) === cp.dataset.tqcomp; });
      if (o.comp) { o.paso = "ingrediente"; trqPinta(); }
      return;
    }
    var ig = t.closest('.drp-carta[data-dclave^="tq:"]');
    if (ig && o.paso === "ingrediente" && o.comp) {
      // («tq:item|brillo»: de un mismo ingrediente puede tener uno normal y uno con brillo)
      var k = ig.dataset.dclave.slice(3), bar = k.lastIndexOf("|"), item = bar >= 0 ? k.slice(0, bar) : k, br = bar >= 0 ? k.slice(bar + 1) : null;
      o.item = (o.comp.ingredientes || []).find(function (x) { return x.item === item && (br === null || (x.acabado || "") === br); });
      if (o.item) { o.paso = "pin"; o.pin = ""; o.error = ""; trqPinta(); }
      return;
    }
    if (t.closest("[data-tqmandar]")) { trqMandar(); return; }
    var ac = t.closest("[data-tqaceptar]"); if (ac) { trqAceptar(ac.dataset.tqaceptar); return; }
    var re = t.closest("[data-tqrechazar]"); if (re) { trqCerrarCambio(re.dataset.tqrechazar, true); return; }
    return;
  }
  if (!t.closest("#perfilDlg")) return;
  var v = t.closest("[data-tqver]"); if (v) { trqVer(v.dataset.tqver); return; }
  var cc = t.closest("[data-tqcancelar]"); if (cc) { trqCerrarCambio(cc.dataset.tqcancelar, false); return; }
  var rs = t.closest("[data-dtrq]");
  if (rs) { var k = "trq:" + rs.dataset.dtrq; DRP.sel = DRP.sel === k ? null : k; shibuHubPanel(true); }
});
// Con teclado, los números y el borrar escriben el PIN
document.addEventListener("keydown", function (ev) {
  var d = $("trqDlg"); if (!d || !d.open || !TRQ.op) return;
  if (/^\d$/.test(ev.key)) { ev.preventDefault(); trqTecla(ev.key); }
  else if (ev.key === "Backspace") { ev.preventDefault(); trqTecla("borrar"); }
});
