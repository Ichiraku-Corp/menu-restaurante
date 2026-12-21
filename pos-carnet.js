// El carnet crece con los niveles (Edgar, 3/12: aprobó «El carnet crece con las estrellas» tal cual; desde la Parte 8 los
// niveles salen de la experiencia). Cada maid personaliza su carnet de Mi perfil con su PIN: lo que todavía no abrió sale
// con candado y dice cuánta experiencia le falta. Desde el primer día: el color de su inicial y su cumpleaños; nivel 1, una
// frase y su plato favorito; nivel 2, avatar y colores; nivel 3, fondo; nivel 4, vitrina y celebración; nivel 5, avatar y
// fondo dorados. El equipo ve el avatar y los colores en el carnet, el Top maid y los Tops, y quién cumple años hoy (pestaña
// Maids). Los clientes no ven nada de esto. Los títulos por logros están hechos pero apagados (Edgar, 14/12: «Quitar los
// títulos»): solo salen si la base los prende (pos_carnet → con_titulos).
// Funciona con supabase/carnet.sql. Si la base todavía no lo tiene (o el puente de la laptop es de antes), todo sigue como
// antes: sin avatar ni «Personalizar».
// Desde el 21/12 (Edgar eligió la «A · Portada de idol»), si la base manda la portada (pos_carnets → yo.portada), Mi perfil
// muestra la portada (pos-portada.js) en vez de este carnet, y «Personalizar» es el de la portada. Sin ella, este carnet.
"use strict";
var CARNET = { hay: false, todas: {}, yo: null, at: 0, pide: null, quien: null, ver: 0,
               det: null, detPide: null, detErr: "", sub: "carnet", guardando: 0, nuevosVistos: {}, portada: null };
var CARNET_MS = 5 * 60000;   // lo del equipo se vuelve a pedir cada 5 minutos (o al guardar)

// ---------------------------------------------------------------- Lo que se puede elegir
var CN_TINTA = "#1B2D6B";
var CN_COLOR = { rosa: ["Rosa", "#EA5BA6", "#fff"], miso: ["Miso", "#F38C32", "#fff"], dango: ["Dango", "#EC6EA0", "#fff"],
                 imo: ["Imo", "#F5BE14", CN_TINTA], celeste: ["Celeste", "#2FB2E8", "#fff"], noche: ["Noche", CN_TINTA, "#fff"] };
var CN_TEMA = { clasico: "Clásico", miso: "Miso", dango: "Dango", imo: "Imo", celeste: "Celeste", noche: "Noche" };
var CN_FONDO = { puntos: "Puntos", rayas: "Rayas", cuadros: "Cuadros", estrellas: "Estrellas", sakura: "Sakura", olas: "Olas" };
var CN_FIESTA = { confeti: "Confeti", sakura: "Pétalos de sakura", estrellas: "Estrellas doradas", corazones: "Corazones", fuegos: "Fuegos artificiales" };
var CN_NIVELES = ["Debut", "Idol del local", "Estrella", "Superestrella", "Leyenda"];
// Los 8 avatares (los dibujos de la propuesta del 3/12). En Leyenda, dorados.
var CN_AVA = {
  ramen: '<path d="M31 5L17 26M36 7L22 27" stroke="#1B2D6B" stroke-width="2.4" stroke-linecap="round"/><path d="M5 24h38a19 15 0 0 1-38 0z" fill="#F38C32" stroke="#1B2D6B" stroke-width="2.4"/><path d="M8 28h32" stroke="#fff" stroke-width="2.4"/><path d="M8 23c3-3 5 3 8 0s5 3 8 0 5 3 8 0 5 3 8 0" fill="none" stroke="#FFC928" stroke-width="2.6"/><ellipse cx="32" cy="21" rx="5" ry="3.4" fill="#fff" stroke="#1B2D6B" stroke-width="1.8"/><circle cx="32" cy="21" r="1.8" fill="#FFC928"/>',
  gyoza: '<path d="M6 32c0-11 8-17 18-17s18 6 18 17z" fill="#F7E3C0" stroke="#1B2D6B" stroke-width="2.4"/><path d="M14 18l2 5M20 15.6l1 5M27 15.6l-1 5M34 18l-2 5" stroke="#1B2D6B" stroke-width="2" stroke-linecap="round"/><path d="M8 32h32" stroke="#E9A85B" stroke-width="3"/>',
  onigiri: '<path d="M24 7c3 0 17 23 17 28 0 4-5 6-17 6S7 39 7 35c0-5 14-28 17-28z" fill="#fff" stroke="#1B2D6B" stroke-width="2.4"/><rect x="16" y="29" width="16" height="12" rx="2" fill="#1B2D6B"/>',
  dango: '<path d="M12 42L36 8" stroke="#C99A5B" stroke-width="2.6" stroke-linecap="round"/><circle cx="17" cy="33" r="6.5" fill="#9BD08A" stroke="#1B2D6B" stroke-width="2.2"/><circle cx="24" cy="23.5" r="6.5" fill="#fff" stroke="#1B2D6B" stroke-width="2.2"/><circle cx="31" cy="14" r="6.5" fill="#F6A6C6" stroke="#1B2D6B" stroke-width="2.2"/>',
  boba: '<path d="M27 4l-3 12" stroke="#1B2D6B" stroke-width="2.4" stroke-linecap="round"/><path d="M11 15h26l-3 27H14z" fill="#F3D8B8" stroke="#1B2D6B" stroke-width="2.4" stroke-linejoin="round"/><path d="M9 15h30" stroke="#1B2D6B" stroke-width="2.4" stroke-linecap="round"/><g fill="#1B2D6B"><circle cx="18" cy="37" r="2"/><circle cx="24" cy="38" r="2"/><circle cx="30" cy="37" r="2"/><circle cx="21" cy="33" r="2"/><circle cx="27" cy="33" r="2"/></g>',
  sushi: '<rect x="8" y="24" width="32" height="13" rx="6" fill="#fff" stroke="#1B2D6B" stroke-width="2.4"/><path d="M7 25c4-9 30-9 34 0-8 3-26 3-34 0z" fill="#F38C32" stroke="#1B2D6B" stroke-width="2.4" stroke-linejoin="round"/><path d="M15 20l3 4M22 18.5l2 4.5M29 19l1 4.6" stroke="#fff" stroke-width="2" stroke-linecap="round"/>',
  taiyaki: '<path d="M8 24c3-9 14-12 23-8l9-6-2 14 2 14-9-6c-9 4-20 1-23-8z" fill="#E9A85B" stroke="#1B2D6B" stroke-width="2.4" stroke-linejoin="round"/><circle cx="15" cy="21" r="1.8" fill="#1B2D6B"/><path d="M21 22c2 2 2 4 0 6M26 21c2 2.5 2 5.5 0 8" fill="none" stroke="#1B2D6B" stroke-width="1.8" stroke-linecap="round"/>',
  gato: '<path d="M10 20L12 6l9 8M38 20L36 6l-9 8" fill="#fff" stroke="#1B2D6B" stroke-width="2.4" stroke-linejoin="round"/><circle cx="24" cy="26" r="15" fill="#fff" stroke="#1B2D6B" stroke-width="2.4"/><path d="M17 25q2-2 4 0M27 25q2-2 4 0" fill="none" stroke="#1B2D6B" stroke-width="2.2" stroke-linecap="round"/><path d="M22 30q2 2 4 0" fill="none" stroke="#1B2D6B" stroke-width="2" stroke-linecap="round"/><path d="M13 38q11 6 22 0" fill="none" stroke="#EA5BA6" stroke-width="3.4" stroke-linecap="round"/><circle cx="24" cy="41" r="2.6" fill="#FFC928" stroke="#1B2D6B" stroke-width="1.6"/>'
};
var CN_AVA_TXT = { ramen: "Ramen", gyoza: "Gyoza", onigiri: "Onigiri", dango: "Dango", boba: "Boba", sushi: "Sushi", taiyaki: "Taiyaki", gato: "Gato" };
// Las insignias de la vitrina: los pines del «Pin de honor» y una por cada título
var CN_INS = {
  estrella: '<path d="M12 2.5l2.7 6.1 6.6.6-5 4.4 1.5 6.5L12 16.7l-5.8 3.4 1.5-6.5-5-4.4 6.6-.6z" fill="#FFC928"/>',
  ramen: '<path d="M3 12h18a9 7.5 0 0 1-18 0z" fill="#F38C32"/><path d="M15 3l-6 9M18 4l-6 8.6" fill="none"/>',
  taiyaki: '<path d="M2.5 12c1.5-4.5 7-6 11.5-4l5-3.2-1.2 7.2 1.2 7.2-5-3.2c-4.5 2-10 .5-11.5-4z" fill="#E9A85B"/><circle cx="6.8" cy="10.8" r="1" fill="#1B2D6B" stroke="none"/>',
  reina: '<path d="M3 14h18a9 6.5 0 0 1-18 0z" fill="#F38C32"/><path d="M7.5 11l1-5 2.3 2.4L12 4.5l1.2 3.9L15.5 6l1 5z" fill="#FFC928"/>',
  dulce: '<path d="M5.5 21L19 4" fill="none" stroke="#C99A5B"/><circle cx="8.6" cy="16.6" r="3.2" fill="#9BD08A"/><circle cx="12.2" cy="12" r="3.2" fill="#fff"/><circle cx="15.8" cy="7.4" r="3.2" fill="#F6A6C6"/>',
  mesa: '<ellipse cx="12" cy="10" rx="9.5" ry="3.6" fill="#fff"/><path d="M6 12.6v7.4M18 12.6v7.4M12 13.6v6.4" fill="none"/><circle cx="8.6" cy="9.6" r="1.7" fill="#EA5BA6"/><circle cx="15.4" cy="9.6" r="1.7" fill="#2FB2E8"/>',
  cinco: '<path d="M12 2l2.9 6.2 6.8.7-5.1 4.6 1.5 6.7L12 16.8l-6.1 3.4 1.5-6.7-5.1-4.6 6.8-.7z" fill="#FFC928"/><text x="12" y="15.2" text-anchor="middle" font-family="Poppins,system-ui,sans-serif" font-size="7.5" font-weight="900" fill="#1B2D6B" stroke="none">5</text>',
  racha: '<path d="M12 22c-4.4 0-7-2.9-7-6.4 0-3.6 2.6-5.6 3.6-8.6 1.4 2 2 3 2 4.6 1-2.1 2.4-5.1 1.9-9.1 3.6 2.5 6.5 7 6.5 12.6 0 4-2.6 6.9-7 6.9z" fill="#F38C32"/><path d="M12 21c-1.9 0-3-1.4-3-2.9 0-2 1.5-3 2-4.6 1 1.5 1.5 2 1.5 3.1.5-1 1-2 1-3.1 1.5 1.5 2.5 3 2.5 4.6 0 1.8-1.5 2.9-4 2.9z" fill="#FFC928" stroke="none"/>',
  top: '<path d="M7 3h10v5a5 5 0 0 1-10 0z" fill="#FFC928"/><path d="M7 5H4.5a2.5 2.5 0 0 0 3 3.6M17 5h2.5a2.5 2.5 0 0 1-3 3.6M12 13v4" fill="none"/><path d="M9.5 17h5v4h-5z" fill="#FFC928"/>',
  caja: '<rect x="3" y="9" width="18" height="11.5" rx="2" fill="#fff"/><path d="M6 9V4.5h8V9" fill="#2FB2E8"/><path d="M7.8 14.6l2.6 2.6 5.4-5.4" fill="none" stroke="#22784a" stroke-width="2.2"/>',
  veterana: '<path d="M7.5 2l4.5 7.5L16.5 2" fill="#EA5BA6"/><circle cx="12" cy="15.4" r="6.6" fill="#FFC928"/><text x="12" y="17.6" text-anchor="middle" font-family="Poppins,system-ui,sans-serif" font-size="6" font-weight="900" fill="#1B2D6B" stroke="none">100</text>',
  corona: '<path d="M3 18l1.5-10 5 5L12 5l2.5 8 5-5L21 18z" fill="#FFC928"/><path d="M3.5 20.5h17" fill="none"/>'
};
var CN_INS_TIT = { ramen: "reina", dulce: "dulce", mesa_llena: "mesa", cinco: "cinco", racha: "racha", top: "top", caja: "caja", veterana: "veterana", leyenda: "corona" };
var CN_PIN_TXT = { estrella: "Pin estrella", ramen: "Pin ramen", taiyaki: "Pin taiyaki" };
var CN_IC = {
  candado: '<rect x="5" y="10.5" width="14" height="10" rx="2.2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  lapiz: '<path d="M4 20l4.4-1 10.4-10.4-3.4-3.4L5 15.6zM13.8 6.8l3.4 3.4"/>',
  torta: '<path d="M12 2.6c1.1 1.4 1.1 2.5 0 3.2-1.1-.7-1.1-1.8 0-3.2z" fill="#F38C32" stroke="none"/><path d="M11.3 6.2h1.4v3.6h-1.4z" fill="#2FB2E8" stroke="none"/><rect x="4" y="10" width="16" height="10" rx="2" fill="#FBD6E5"/><path d="M4 13.6c2 1.5 4 1.5 5.4 0s4 1.5 5.3 0 3.3-1.5 5.3 0" fill="none" stroke="#EA5BA6"/>',
  ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>'
};
function cnSvg(d, vb, cls) {
  return '<svg class="' + (cls || "") + '" viewBox="' + (vb || "0 0 24 24") + '" aria-hidden="true">' + d + "</svg>";
}
function cnIc(k) { return '<svg class="cn-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + CN_IC[k] + "</svg>"; }
function cnOro(s) { return s.replace(/fill="#(fff|F38C32|F7E3C0|F3D8B8|E9A85B|9BD08A|F6A6C6|EA5BA6)"/g, 'fill="#FFC928"'); }
// La insignia de una clave de la vitrina («pin_estrella», «tit_ramen», «tit_top_2026-11»)
function cnInsKey(k) {
  k = String(k || "");
  if (k.indexOf("pin_") === 0) return CN_INS[k.slice(4)] ? k.slice(4) : "";
  if (k.indexOf("tit_top_") === 0) return "top";
  return CN_INS_TIT[k.slice(4)] || "";
}
function cnInsHtml(k, txt) {
  var d = CN_INS[cnInsKey(k)]; if (!d) return "";
  return '<span class="cn-ins" title="' + esc(txt || "") + '"><svg viewBox="0 0 24 24" fill="none" stroke="#1B2D6B" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' + d + "</svg></span>";
}
function cnInsNombre(k, titulos) {
  k = String(k || "");
  if (k.indexOf("pin_") === 0) return CN_PIN_TXT[k.slice(4)] || "Pin";
  var t = (titulos || []).find(function (x) { return "tit_" + x.clave === k; });
  return t ? t.nombre : "Título";
}

// ---------------------------------------------------------------- Lo que manda la base
function carnetEntrar() { carnetSalir(); carnetPide(true); }
function carnetSalir() {
  CARNET.hay = false; CARNET.todas = {}; CARNET.yo = null; CARNET.at = 0; CARNET.pide = null; CARNET.quien = null;
  CARNET.det = null; CARNET.detPide = null; CARNET.detErr = ""; CARNET.sub = "carnet"; CARNET.ver++; CARNET.portada = null;
  if (typeof portadaSalir === "function") portadaSalir();
}
// Lo del equipo y lo suyo (pos_carnets). Sin la función en la base (o sin red) queda apagado, sin avisos.
function carnetPide(siempre) {
  if (!U || (typeof SR !== "undefined" && SR.on)) return Promise.resolve();
  if (CARNET.pide && CARNET.quien === U.id) return CARNET.pide;
  if (!siempre && CARNET.at && Date.now() - CARNET.at < CARNET_MS) return Promise.resolve();
  var quien = U.id, p;
  p = q(sb.rpc("pos_carnets", { p_emp: U.id, p_pin: U.pin })).then(function (r) {
    if (!U || U.id !== quien) return;
    carnetRecibe(r);
  }, function () { CARNET.at = Date.now(); /* sin la función o sin red: todo sigue como antes (se vuelve a probar en 5 min) */ }).then(function () {
    if (CARNET.pide === p) CARNET.pide = null;
  });
  CARNET.pide = p; CARNET.quien = quien;
  return p;
}
function carnetRecibe(r) {
  if (!r || typeof r !== "object") return;
  var m = {};
  (r.todas || []).forEach(function (x) { if (x && x.id != null) m[x.id] = x; });
  if (r.yo && r.yo.id != null) m[r.yo.id] = Object.assign({}, m[r.yo.id] || {}, r.yo);
  CARNET.todas = m; CARNET.yo = r.yo || null; CARNET.hay = true; CARNET.at = Date.now(); CARNET.ver++;
  // (la portada de idol: sus corazones, sus regalos y sus datos; una base de antes no la manda)
  CARNET.portada = r.yo && r.yo.portada && typeof r.yo.portada === "object" ? r.yo.portada : null;
  carnetRedibuja();
}
// Lo que se ve con el carnet: Mi perfil, la pestaña Maids, los Tops
function carnetRedibuja() {
  if (typeof shibuHubAlDia === "function" && $("perfilDlg") && $("perfilDlg").open) { HUB.firmaLado = ""; shibuHubAlDia(); }
  if (typeof shibuTabRedibuja === "function") shibuTabRedibuja();
  if (typeof cur !== "undefined" && cur.area === "Tops" && typeof drawTops === "function" && !$("tablesView").classList.contains("hidden")) drawTops();
}
function carnetDe(id) { return CARNET.hay ? CARNET.todas[id] || null : null; }
function carnetPorCorto(nombre) {
  if (!CARNET.hay) return null;
  var n = String(nombre || "").toLowerCase(), k;
  for (k in CARNET.todas) if (String(CARNET.todas[k].corto || "").toLowerCase() === n) return CARNET.todas[k];
  return null;
}
function carnetMio() { return CARNET.hay && U ? CARNET.todas[U.id] || CARNET.yo : null; }
function carnetCumpleHoy() { var c = carnetMio(); return !!(c && c.cumple_hoy); }
// El nivel que dice qué está abierto (el de Mi perfil; el de «Personalizar» cuando ya llegó)
function carnetNivel() {
  var e = typeof SHIBU !== "undefined" ? SHIBU.est : null;
  return Math.max(Number(CARNET.det && CARNET.det.nivel) || 0, Number(e && e.estrellas && e.estrellas.nivel) || 0);
}

// ---------------------------------------------------------------- El avatar (o la inicial con su color)
function carnetAvatarHtml(c, nombre, cls) {
  var t = String(nombre || (c && c.nombre) || "?").trim(), ini = esc(t.charAt(0).toUpperCase() || "?");
  if (c && c.avatar && CN_AVA[c.avatar]) {
    return '<span class="cn-ava con-dibujo' + (c.dorado ? " dorado" : "") + (cls ? " " + cls : "") + '">' + cnSvg(c.dorado ? cnOro(CN_AVA[c.avatar]) : CN_AVA[c.avatar], "0 0 48 48") + "</span>";
  }
  var col = CN_COLOR[(c && c.color) || "rosa"] || CN_COLOR.rosa;
  return '<span class="cn-ava' + (cls ? " " + cls : "") + '" style="background:' + col[1] + ";color:" + col[2] + '">' + ini + "</span>";
}
// Para los Tops: el avatar personalizado de esa persona, o null (se queda la inicial de siempre)
function carnetAvatarDe(id, nombre) {
  var c = carnetDe(id);
  return c && (c.avatar || c.color) ? carnetAvatarHtml(c, nombre, "chico") : null;
}
// Lo que va en la fila del Top maid: su avatar chico y su título debajo del nombre
function carnetTopMaid(nombre) {
  var c = carnetPorCorto(nombre);
  return c ? { ava: c.avatar || c.color ? carnetAvatarHtml(c, nombre, "mini") : "", titulo: c.titulo_txt || "" } : null;
}

// ---------------------------------------------------------------- El carnet de Mi perfil
// Las clases del carnet (colores, fondo, dorado y cumpleaños)
function carnetClases(c) {
  if (!c) return " cn";
  return " cn" + (c.tema && CN_TEMA[c.tema] ? " cn-tema-" + c.tema : "") + (c.fondo && CN_FONDO[c.fondo] ? " cn-fondo-" + c.fondo : "") +
    (c.dorado ? " cn-dorado" : "") + (c.cumple_hoy ? " cn-cumple" : "");
}
// La vitrina: lo que eligió (nivel 4) o, si no eligió, los pines que compró (como antes)
function carnetVitrina(c, e) {
  var v = c && c.vitrina && c.vitrina.length ? c.vitrina : null;
  if (!v) return "";
  return '<div class="carnet-insignias cn-vitrina" aria-label="Su vitrina">' + v.map(function (k) { return cnInsHtml(k, cnInsNombre(k, CARNET.det && CARNET.det.titulos)); }).join("") + "</div>";
}
// El carnet completo de Mi perfil (pos-shibu.js lo pide si la base manda el carnet). «vista»: el grande de «Personalizar».
function carnetHtml(e, nombre, pts, estrellasHtml, insigniasHtml, vista) {
  // (21/12) con la portada de idol en la base, va la portada (pos-portada.js)
  if (!vista && typeof portadaHay === "function" && portadaHay()) return portadaPropiaHtml();
  if ($("perfilDlg")) $("perfilDlg").classList.remove("con-portada");
  var c = carnetMio(), marco = typeof shibuMarco === "function" ? shibuMarco(((e && e.estrellas) || {}).nivel || 0) : "base";
  var tit = c && c.titulo_txt ? '<small class="cn-titulo">' + esc(c.titulo_txt) + "</small>" : "";
  var torta = c && c.cumple_hoy ? '<span class="cn-torta" title="¡Hoy es tu cumpleaños!">' + cnSvg(CN_IC.torta, "0 0 24 24") + "</span>" : "";
  var extra = "";
  if (c && (c.frase || c.plato)) {
    extra = '<div class="cn-sobre">' + (c.frase ? '<p class="cn-frase">«' + esc(c.frase) + "»</p>" : "") +
      (c.plato ? '<p class="cn-plato"><span class="cn-plato-foto">' + (typeof shibuFoto === "function" ? shibuFoto({ dish_id: c.plato_id }) : "") + "</span>" +
        "<span><small>Plato favorito</small> " + esc(c.plato) + "</span></p>" : "") + "</div>";
  }
  var pie = carnetVitrina(c, e) || insigniasHtml, editar = vista ? "" : '<span class="cn-editar">' + cnIc("lapiz") + "<span>Personalizar</span></span>";
  return '<div class="carnet marco-' + marco + carnetClases(c) + (vista ? " cn-grande" : "") + '"' +
      (vista ? "" : ' role="button" tabindex="0" data-carnet-abrir aria-label="Tu carnet: tócalo para personalizarlo"') + ">" +
    (c && c.dorado ? '<i class="cn-brillo" aria-hidden="true"></i>' : "") +
    // (el avatar a la izquierda; el nombre y los tokens arriba; el título debajo, a todo lo ancho; la torta, sobre el avatar)
    '<div class="carnet-fila cn-fila"><span class="cn-ava-caja">' + carnetAvatarHtml(c, nombre) + torta + "</span>" +
      '<b class="carnet-nombre">' + esc(nombre) + "</b>" +
      '<div class="perfil-saldos"><span class="pts">' + tokIco() + "<b" + (vista ? "" : ' id="hubPts"') + ">" + pts + "</b> token" + (pts === 1 ? "" : "s") + "</span></div>" +
      tit + "</div>" +
    extra + estrellasHtml +
    (pie || editar ? '<div class="cn-pie">' + pie + editar + "</div>" : "") +
  "</div>";
}

// ---------------------------------------------------------------- «Personalizar» (una sección de Mi perfil)
function carnetAbre() {
  if (!CARNET.hay || typeof shibuHubVe !== "function") return;
  CARNET.sub = CARNET.sub || "carnet";
  shibuHubVe("personalizar");
  carnetDetalle(false);
}
// Su carnet con los títulos medidos (pos_carnet): se pide al abrir «Personalizar»
function carnetDetalle(siempre) {
  if (!U) return Promise.resolve();
  if (CARNET.detPide) return CARNET.detPide;
  if (!siempre && CARNET.det && CARNET.det.quien === U.id && Date.now() - CARNET.det.at < 60000) return Promise.resolve();
  var quien = U.id;
  CARNET.detErr = "";
  var p = rpc("pos_carnet").then(function (d) {
    if (!U || U.id !== quien) return;
    d.quien = quien; d.at = Date.now(); CARNET.det = d;
    if (d.carnet) { CARNET.yo = d.carnet; CARNET.todas[quien] = Object.assign({}, CARNET.todas[quien] || {}, d.carnet); CARNET.ver++; }
    if (d.portada && typeof d.portada === "object" && CARNET.portada) CARNET.portada = d.portada;
  }, function (err) { if (U && U.id === quien) CARNET.detErr = errMsg(err) || "Sin conexión"; }).then(function () {
    if (CARNET.detPide === p) CARNET.detPide = null;
    if (U && U.id === quien && HUB.tab === "personalizar" && $("perfilDlg").open) { HUB.firmaLado = ""; shibuHubLado(); shibuHubPanel(false); }
  });
  CARNET.detPide = p;
  return p;
}
function carnetFirma() {
  if (typeof portadaHay === "function" && portadaHay()) return portadaFirma();
  return [CARNET.ver, CARNET.sub, !!CARNET.det, CARNET.detErr, CARNET.guardando].join("|");
}
var CN_SUBS = [["carnet", "Carnet"], ["sobre", "Sobre ti"], ["titulos", "Títulos"], ["vitrina", "Vitrina y fiesta"]];
// Las partes de «Personalizar»: «Títulos» solo con los títulos prendidos en la base
function carnetSubs() { var d = CARNET.det || {}; return CN_SUBS.filter(function (s) { return s[0] !== "titulos" || !!d.con_titulos; }); }
function carnetPanel() {
  if (typeof portadaHay === "function" && portadaHay()) return portadaEditor();   // (21/12) el de la portada de idol
  var cab = typeof shibuHubCab === "function" ? shibuHubCab("Tu carnet", "Elige cómo se ve. Lo que tiene candado se abre al subir de nivel.") : "";
  var d = CARNET.det;
  if (!d) {
    if (CARNET.detErr) return cab + '<div class="hub-vacio"><b>No se pudo cargar tu carnet.</b><span>' + esc(CARNET.detErr) +
      '</span><button type="button" id="cnReintentar">Reintentar</button></div>';
    return cab + '<div class="hub-cargando" role="status" aria-label="Cargando tu carnet"><i></i><i></i><i></i></div>';
  }
  var e = SHIBU.est || {}, nombre = String(e.nombre || (U && U.name) || ""), subs = carnetSubs();
  if (!subs.some(function (s) { return s[0] === CARNET.sub; })) CARNET.sub = "carnet";
  var vista = carnetHtml(e, nombre, e.puntos || 0, typeof shibuEstrellasCarnet === "function" ? shibuEstrellasCarnet(e.estrellas || {}) : "", "", true);
  return cab + '<div class="cn-panel"><div class="cn-vista">' + vista + carnetNivelTxt() + "</div>" +
    '<div class="cn-opciones"><div class="cn-subs" role="tablist">' + subs.map(function (s) {
      return '<button type="button" role="tab" class="cn-sub' + (CARNET.sub === s[0] ? " on" : "") + '" aria-selected="' + (CARNET.sub === s[0]) + '" data-cn-sub="' + s[0] + '">' + s[1] + "</button>";
    }).join("") + "</div>" + '<div class="cn-grupo">' + carnetSub(CARNET.sub) + "</div></div></div>";
}
function carnetNivelTxt() {
  var d = CARNET.det || {}, n = carnetNivel(), niv = d.niveles || [25, 150, 450, 1000, 2000], sig = niv[n];
  return '<p class="cn-nivel">' + (n ? "Nivel " + n + " · " + esc(CN_NIVELES[n - 1] || "") : "Todavía sin nivel") +
    (sig != null ? " · te faltan " + Math.max(1, sig - (Number(d.xp) || 0)) + " de experiencia para el " + (n + 1) : " · el nivel más alto") + "</p>";
}
// ¿Está abierto? Si no: el candado con el nivel y la experiencia que faltan
function carnetPideNivel(k) { var d = CARNET.det || {}; return Number((d.pide || {})[k]) || 0; }
function carnetAbierto(k) { return carnetNivel() >= carnetPideNivel(k); }
function carnetCandado(k) {
  if (carnetAbierto(k)) return "";
  var n = carnetPideNivel(k), d = CARNET.det || {}, niv = d.niveles || [25, 150, 450, 1000, 2000], falta = Math.max(1, (niv[n - 1] || 0) - (Number(d.xp) || 0));
  return '<span class="cn-candado">' + cnIc("candado") + "Nivel " + n + " · " + esc(CN_NIVELES[n - 1] || "") + " · te faltan " + falta + " XP</span>";
}
function carnetSeccion(k, titulo, cuerpo, ayuda) {
  var cerrado = !carnetAbierto(k);
  return '<section class="cn-sec' + (cerrado ? " cerrado" : "") + '" data-cn-sec="' + k + '"><h3>' + titulo + carnetCandado(k) + "</h3>" +
    (ayuda ? '<p class="cn-ayuda">' + ayuda + "</p>" : "") + cuerpo + "</section>";
}
function carnetOpc(k, v, on, html, txt) {
  return '<button type="button" class="cn-opc' + (on ? " on" : "") + '" data-cn-k="' + k + '" data-cn-v="' + esc(v) + '"' + (carnetAbierto(k) ? "" : " disabled") +
    ' aria-pressed="' + !!on + '" title="' + esc(txt) + '">' + html + "<small>" + esc(txt) + "</small></button>";
}
function carnetSub(sub) {
  var c = carnetMio() || {}, d = CARNET.det || {}, nombre = String((SHIBU.est && SHIBU.est.nombre) || (U && U.name) || ""), ini = esc(nombre.charAt(0).toUpperCase() || "?");
  if (sub === "carnet") {
    return carnetSeccion("color", "Tu inicial", '<div class="cn-fila-opc">' + Object.keys(CN_COLOR).map(function (k) {
        var col = CN_COLOR[k];
        return carnetOpc("color", k, (c.color || "rosa") === k, '<span class="cn-ava" style="background:' + col[1] + ";color:" + col[2] + '">' + ini + "</span>", col[0]);
      }).join("") + "</div>") +
      carnetSeccion("avatar", "Avatar", '<div class="cn-fila-opc">' + carnetOpc("avatar", "", !c.avatar, '<span class="cn-ava cn-sin">' + ini + "</span>", "Tu inicial") +
        Object.keys(CN_AVA).map(function (k) {
          return carnetOpc("avatar", k, c.avatar === k, '<span class="cn-ava con-dibujo">' + cnSvg(CN_AVA[k], "0 0 48 48") + "</span>", CN_AVA_TXT[k]);
        }).join("") + "</div>") +
      carnetSeccion("tema", "Colores del carnet", '<div class="cn-fila-opc">' + Object.keys(CN_TEMA).map(function (k) {
        return carnetOpc("tema", k === "clasico" ? "" : k, (c.tema || "clasico") === k, '<span class="cn-mues cn-tema-' + k + '"><i></i></span>', CN_TEMA[k]);
      }).join("") + "</div>") +
      carnetSeccion("fondo", "Fondo", '<div class="cn-fila-opc">' + carnetOpc("fondo", "", !c.fondo, '<span class="cn-mues liso"></span>', "Liso") +
        Object.keys(CN_FONDO).map(function (k) {
          return carnetOpc("fondo", k, c.fondo === k, '<span class="cn-mues cn-fondo-' + k + '"></span>', CN_FONDO[k]);
        }).join("") + "</div>") +
      carnetSeccion("dorado", "Avatar y fondo dorados", '<div class="cn-fila-opc">' +
        carnetOpc("dorado", c.dorado ? "no" : "si", !!c.dorado, '<span class="cn-mues cn-oro"></span>', c.dorado ? "Puestos (tócalo para quitarlos)" : "Ponerlos") + "</div>");
  }
  if (sub === "sobre") {
    var mx = Number(d.frase_max) || 40, abFr = carnetAbierto("frase"), abPl = carnetAbierto("plato"), abCu = carnetAbierto("cumple");
    var dias = "", meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
    for (var i = 1; i <= 31; i++) dias += '<option value="' + i + '"' + (Number(c.cumple_dia) === i ? " selected" : "") + ">" + i + "</option>";
    return carnetSeccion("frase", "Tu frase", '<div class="cn-frase-caja"><input type="text" id="cnFrase" data-max="' + mx + '" autocomplete="off" spellcheck="true" value="' + esc(c.frase || "") +
        '" placeholder="Por ejemplo: ¡Okaerinasai!"' + (abFr ? "" : " disabled") + '><span class="cn-cuenta" id="cnFraseN">' + String(c.frase || "").length + "/" + mx + "</span>" +
        '<button type="button" class="primary" id="cnFraseOk"' + (abFr ? "" : " disabled") + ">Guardar</button>" +
        (c.frase ? '<button type="button" id="cnFraseQuitar"' + (abFr ? "" : " disabled") + ">Quitar</button>" : "") + "</div>", "Hasta " + mx + " letras, sin enlaces ni teléfonos.") +
      carnetSeccion("plato", "Plato favorito", '<div class="cn-plato-caja">' + (c.plato_id ? '<span class="cn-plato-foto">' + shibuFoto({ dish_id: c.plato_id }) + "</span>" : "") +
        '<select id="cnPlato"' + (abPl ? "" : " disabled") + '><option value="">Sin plato favorito</option>' + carnetPlatosOpc(c.plato_id) + "</select></div>") +
      carnetSeccion("cumple", "Tu cumpleaños", '<div class="cn-cumple-caja"><select id="cnDia"' + (abCu ? "" : " disabled") + '><option value="">Día</option>' + dias + "</select>" +
        '<select id="cnMes"' + (abCu ? "" : " disabled") + '><option value="">Mes</option>' + meses.map(function (m, k) {
          return '<option value="' + (k + 1) + '"' + (Number(c.cumple_mes) === k + 1 ? " selected" : "") + ">" + m + "</option>"; }).join("") + "</select>" +
        '<button type="button" class="primary" id="cnCumpleOk"' + (abCu ? "" : " disabled") + ">Guardar</button>" +
        (c.cumple_dia ? '<button type="button" id="cnCumpleQuitar">Quitar</button>' : "") + "</div>",
        "Solo el día y el mes, si quieres. Ese día Shibu te saluda y el equipo lo ve en la pestaña Maids.");
  }
  if (sub === "titulos") {
    var tits = d.titulos || [], abT = carnetAbierto("titulo");
    return carnetSeccion("titulo", "Tus títulos", '<div class="cn-titulos">' + tits.map(function (t) {
      var elegido = c.titulo === t.clave, pct = Math.max(0, Math.min(100, Math.round((Number(t.lleva) || 0) / (Number(t.meta) || 1) * 100)));
      return '<div class="cn-tit' + (t.ganado ? " ganado" : "") + (elegido ? " on" : "") + (t.nuevo && !CARNET.nuevosVistos[t.clave] ? " nuevo" : "") + '">' +
        cnInsHtml("tit_" + t.clave, t.nombre) + '<span class="cn-tit-txt"><b>' + esc(t.nombre) + (t.nuevo && !CARNET.nuevosVistos[t.clave] ? ' <em>¡Nuevo!</em>' : "") + "</b><small>" + esc(t.como) + "</small>" +
        (t.ganado ? "" : '<span class="cn-barra"><i style="width:' + pct + '%"></i></span><small class="cn-lleva">' + (Number(t.lleva) || 0) + " de " + (Number(t.meta) || 0) + "</small>") + "</span>" +
        (t.ganado ? '<button type="button" class="cn-elegir' + (elegido ? " on" : "") + '" data-cn-k="titulo" data-cn-v="' + (elegido ? "" : esc(t.clave)) + '"' + (abT ? "" : " disabled") + ">" +
          (elegido ? cnIc("ok") + "En tu carnet" : "Ponerlo") + "</button>" : "") + "</div>";
    }).join("") + "</div>", "Se ganan con lo que de verdad pasó en la caja y quedan para siempre. Uno va debajo de tu nombre.");
  }
  // vitrina y fiesta
  var tienes = (d.pines || []).map(function (p) { return "pin_" + p; }).concat((d.titulos || []).filter(function (t) { return t.ganado; }).map(function (t) { return "tit_" + t.clave; }));
  var vit = c.vitrina || [], abV = carnetAbierto("vitrina"), abC = carnetAbierto("celebracion");
  return carnetSeccion("vitrina", "Vitrina", (tienes.length ? '<div class="cn-fila-opc">' + tienes.map(function (k) {
        var on = vit.indexOf(k) >= 0;
        return '<button type="button" class="cn-opc cn-opc-ins' + (on ? " on" : "") + '" data-cn-vit="' + esc(k) + '"' + (abV ? "" : " disabled") + ' aria-pressed="' + on + '">' +
          cnInsHtml(k, cnInsNombre(k, d.titulos)) + "<small>" + esc(cnInsNombre(k, d.titulos)) + "</small></button>";
      }).join("") + "</div>" : '<p class="cn-vacio">Todavía no tienes insignias: salen con el «Pin de honor» de la expendedora' + (d.con_titulos ? " y con tus títulos" : "") + ".</p>"),
      d.con_titulos ? "Elige hasta 3 para lucir en tu carnet: tus pines y las insignias de tus títulos." : "Elige cuáles de tus pines lucen en tu carnet (hasta 3).") +
    carnetSeccion("celebracion", "Tu celebración", '<div class="cn-fila-opc">' + Object.keys(CN_FIESTA).map(function (k) {
        return carnetOpc("celebracion", k === "confeti" ? "" : k, (c.celebracion || "confeti") === k, '<span class="cn-mues cn-fiesta-' + k + '"></span>', CN_FIESTA[k]);
      }).join("") + "</div>" + '<button type="button" id="cnFiestaVer"' + (abC ? "" : " disabled") + ">Verla</button>",
      "Lo que sale en tu tablet cuando cumples una misión.");
}
// Los platos de la carta para elegir el favorito (por categoría, sin extras, tienda ni para llevar)
function carnetPlatosOpc(sel) {
  if (typeof MENU === "undefined") return "";
  var NO = /^(tienda|extras|para llevar)$/i;
  return (MENU.cats || MENU.categories || []).filter(function (k) { return !NO.test(k.name || "") && !k.es_extra; }).map(function (k) {
    var ds = (MENU.dishes || []).filter(function (x) { return x.category_id === k.id; });
    if (!ds.length) return "";
    return '<optgroup label="' + esc(k.name) + '">' + ds.map(function (x) {
      return '<option value="' + x.id + '"' + (Number(sel) === x.id ? " selected" : "") + ">" + esc(x.name) + "</option>"; }).join("") + "</optgroup>";
  }).join("");
}

// ---------------------------------------------------------------- Guardar
// Se ve enseguida; si la base dice que no, vuelve como estaba y avisa
function carnetGuarda(cambios, aviso) {
  if (!U || !CARNET.hay) return Promise.resolve();
  var quien = U.id, antes = CARNET.yo ? Object.assign({}, CARNET.yo) : null, local = Object.assign({}, CARNET.yo || {});
  Object.keys(cambios).forEach(function (k) {
    var v = cambios[k];
    if (k === "cumple") { local.cumple_dia = v ? v.dia : null; local.cumple_mes = v ? v.mes : null; }
    else if (k === "plato") { local.plato_id = v; local.plato = v ? carnetPlatoNombre(v) : null; }
    else if (k === "titulo") { local.titulo = v; local.titulo_txt = v ? ((CARNET.det && CARNET.det.titulos) || []).reduce(function (s, t) { return t.clave === v ? t.nombre : s; }, null) : null; }
    // (la portada: el estado vale hoy y en su cumpleaños sale «De cumple»; lo elegido se ve al momento)
    else if (k === "estado") { local.estado_elegido = v; if (!local.cumple_hoy) local.estado = v; }
    else if (k === "fondo" || k === "accesorio") { local[k + "_elegido"] = v; local[k] = v; }
    else local[k] = v;
  });
  CARNET.yo = local; CARNET.todas[quien] = Object.assign({}, CARNET.todas[quien] || {}, local); CARNET.ver++; CARNET.guardando++;
  carnetPinta();
  return rpc("pos_carnet_guardar", { p_cambios: cambios }).then(function (r) {
    if (!U || U.id !== quien) return;
    CARNET.yo = r; CARNET.todas[quien] = Object.assign({}, CARNET.todas[quien] || {}, r); CARNET.ver++;
    if (aviso) toast(aviso);
  }, function (err) {
    if (!U || U.id !== quien) return;
    CARNET.yo = antes; if (antes) CARNET.todas[quien] = Object.assign({}, CARNET.todas[quien] || {}, antes); CARNET.ver++;
    notice(errMsg(err) || "No se pudo guardar", "err");
  }).then(function () { CARNET.guardando = Math.max(0, CARNET.guardando - 1); carnetPinta(); });
}
function carnetPlatoNombre(id) {
  var d = typeof MENU !== "undefined" ? (MENU.dishes || []).find(function (x) { return x.id === Number(id); }) : null;
  return d ? d.name : "";
}
// Redibuja el carnet y «Personalizar» sin perder lo que se está escribiendo
function carnetPinta() {
  if (!$("perfilDlg") || !$("perfilDlg").open) return;
  HUB.firmaLado = ""; shibuHubLado();
  if (HUB.tab === "personalizar") {
    var fr = $("cnFrase"), escribiendo = fr && document.activeElement === fr ? { v: fr.value, s: fr.selectionStart } : null;
    var g = document.querySelector("#perfilBody .cn-grupo, #perfilBody .pt-grupo"), y = g ? g.scrollTop : 0, yp = $("perfilBody").scrollTop;
    shibuHubPanel(false);
    var g2 = document.querySelector("#perfilBody .cn-grupo, #perfilBody .pt-grupo"); if (g2) g2.scrollTop = y;
    $("perfilBody").scrollTop = yp;
    if (escribiendo && $("cnFrase")) { var f2 = $("cnFrase"); f2.value = escribiendo.v; f2.focus(); try { f2.setSelectionRange(escribiendo.s, escribiendo.s); } catch (e) { /* */ } }
  }
}

// ---------------------------------------------------------------- Toques
document.addEventListener("click", function (ev) {
  var t = ev.target;
  if (!t.closest) return;
  if (t.closest("#perfilLado [data-carnet-abrir]")) { carnetAbre(); return; }
  if (!t.closest("#perfilBody")) return;
  var b;
  if ((b = t.closest("[data-cn-sub]"))) { CARNET.sub = b.dataset.cnSub; shibuHubPanel(false); return; }
  if (t.closest("#cnReintentar")) { carnetDetalle(true); shibuHubPanel(false); return; }
  if ((b = t.closest("[data-cn-k]"))) {
    if (b.disabled) return;
    var k = b.dataset.cnK, v = b.dataset.cnV;
    var c = carnetMio() || {};
    if (k === "dorado") { carnetGuarda({ dorado: v === "si" }); return; }
    if (k === "titulo") { carnetGuarda({ titulo: v || null }); return; }
    if ((c[k] || "") === (v || "") && k !== "color") return;
    if (k === "color" && (c.color || "rosa") === v) return;
    var o = {}; o[k] = v || null; carnetGuarda(o);
    return;
  }
  if ((b = t.closest("[data-cn-vit]"))) {
    if (b.disabled) return;
    var vit = ((carnetMio() || {}).vitrina || []).slice(), key = b.dataset.cnVit, i = vit.indexOf(key);
    if (i >= 0) vit.splice(i, 1);
    else { if (vit.length >= 3) { toast("En la vitrina caben 3: quita una primero"); return; } vit.push(key); }
    carnetGuarda({ vitrina: vit });
    return;
  }
  if (t.closest("#cnFraseOk")) { var f = $("cnFrase"), fm = f ? Number(f.dataset.max) || 40 : 40; carnetGuarda({ frase: f ? f.value.trim().slice(0, fm).trim() || null : null }, "Frase guardada"); return; }
  if (t.closest("#cnFraseQuitar")) { carnetGuarda({ frase: null }, "Frase quitada"); return; }
  if (t.closest("#cnCumpleOk")) {
    var dd = Number(($("cnDia") || {}).value), mm = Number(($("cnMes") || {}).value);
    if (!dd || !mm) { toast("Elige el día y el mes"); return; }
    carnetGuarda({ cumple: { dia: dd, mes: mm } }, "Cumpleaños guardado");
    return;
  }
  if (t.closest("#cnCumpleQuitar")) { carnetGuarda({ cumple: null }, "Cumpleaños quitado"); return; }
  if (t.closest("#cnFiestaVer")) { carnetFiestaVer(); return; }
});
document.addEventListener("keydown", function (ev) {
  if ((ev.key === "Enter" || ev.key === " ") && ev.target && ev.target.matches && ev.target.matches("#perfilLado [data-carnet-abrir]")) { ev.preventDefault(); carnetAbre(); }
  if (ev.key === "Enter" && ev.target && ev.target.id === "cnFrase") { ev.preventDefault(); var ok = $("cnFraseOk"); if (ok) ok.click(); }
});
document.addEventListener("input", function (ev) {
  // Sin «maxlength»: en una Fire el teclado no escribía en los campos con ese límite (Edgar, 16/12, en la nota del plato).
  // El contador se pone rojo al pasarse y al guardar se queda con las primeras letras.
  if (ev.target && ev.target.id === "cnFrase") { var n = $("cnFraseN"), mx = Number(ev.target.dataset.max) || 40; if (n) { n.textContent = ev.target.value.length + "/" + mx; n.classList.toggle("pasa", ev.target.value.length > mx); } }
});
document.addEventListener("change", function (ev) {
  if (ev.target && ev.target.id === "cnPlato") { var v = Number(ev.target.value) || null; carnetGuarda({ plato: v }, v ? "Plato favorito guardado" : "Plato favorito quitado"); }
});

// ---------------------------------------------------------------- Su celebración (al cumplir una misión)
// Confeti (el de siempre), pétalos de sakura, estrellas doradas, corazones o fuegos artificiales. Pocas piezas, solo
// transform y opacity (ligero en las Fire), y nada con «reducir movimiento».
function carnetFiestaHtml(quieto, tipo, sinMascota) {
  var c = carnetMio(), k = tipo || (c && c.celebracion) || "confeti", h = "", i;
  // (21/12) su mascota de la portada salta en la celebración (y después, en su portada)
  var mascota = !sinMascota && typeof portadaFiestaMascota === "function" ? portadaFiestaMascota(quieto) : "";
  if (!CN_FIESTA[k]) k = "confeti";
  if (!quieto) {
    if (k === "fuegos") {
      for (i = 0; i < 5; i++) {
        h += '<b class="cn-fw" style="left:' + (12 + i * 19) + "%;top:" + (18 + (i % 3) * 16) + "%;animation-delay:" + (i * 0.28).toFixed(2) + 's">';
        for (var j = 0; j < 10; j++) { var a = j / 10 * Math.PI * 2; h += '<i style="--dx:' + Math.round(Math.cos(a) * 46) + "px;--dy:" + Math.round(Math.sin(a) * 46) + 'px"></i>'; }
        h += "</b>";
      }
    } else {
      for (i = 0; i < 18; i++) h += '<i style="left:' + (5 + i * 5.2).toFixed(1) + "%;animation-delay:" + (i % 6 * 0.12).toFixed(2) + 's">' + (k === "corazones" ? "♥" : "") + "</i>";
    }
  }
  return '<div class="shibu-confeti' + (k === "confeti" ? "" : " cel-" + k) + '" aria-hidden="true">' + h + mascota + "</div>";
}
function carnetFiestaVer() {
  // (con la portada, la celebración sale sobre su portada)
  var caja = document.querySelector("#perfilBody .cn-vista") || document.querySelector("#perfilLado .pt-portada"); if (!caja) return;
  var quieto = typeof shibuQuieto === "function" && shibuQuieto();
  if (quieto) { toast("Con «reducir movimiento» la tablet no muestra animaciones"); return; }
  var old = caja.querySelector(".shibu-confeti"); if (old) old.remove();
  caja.insertAdjacentHTML("beforeend", carnetFiestaHtml(false, null, true));
  var n = caja.lastElementChild;
  setTimeout(function () { if (n && n.parentNode) n.remove(); }, 2600);
}

// ---------------------------------------------------------------- Cumpleaños
// El saludo de Shibu en su día (la bienvenida espera un momento a que llegue el carnet)
function carnetSaludoCumple(nombre) {
  return "¡Feliz cumpleaños, " + String(nombre || "").split(" ")[0] + "! Shibu y el equipo te saludan.";
}
// Quiénes cumplen hoy (para la pestaña Maids): solo lo ve el equipo
function carnetCumplenHoy() {
  if (!CARNET.hay) return [];
  return Object.keys(CARNET.todas).map(function (k) { return CARNET.todas[k]; }).filter(function (c) { return c && c.cumple_hoy; })
    .map(function (c) { return c.corto || String(c.nombre || "").split(" ")[0]; });
}
function carnetCumpleBanner() {
  var l = carnetCumplenHoy(); if (!l.length) return "";
  var quien = l.length === 1 ? l[0] : l.slice(0, -1).join(", ") + " y " + l[l.length - 1];
  return '<div class="card cn-cumple-hoy"><span class="cn-torta">' + cnSvg(CN_IC.torta, "0 0 24 24") + "</span><b>" + (l.length === 1 ? "Hoy cumple " : "Hoy cumplen ") + esc(quien) + "</b></div>";
}
// Si el carnet está por llegar, la bienvenida espera (como mucho 2,5 s) para saber si hoy es su cumpleaños
function carnetEspera(fn) {
  if (!CARNET.pide || !U) return false;
  var hecho = false, una = function () { if (hecho) return; hecho = true; fn(); };
  CARNET.pide.then(una, una); setTimeout(una, 2500);
  return true;
}
// Cada 5 minutos, lo del equipo (los cumpleaños cambian a medianoche, los títulos al ganarlos)
setInterval(function () { if (U && document.visibilityState !== "hidden" && !(typeof basePausa === "function" && basePausa())) carnetPide(false); }, 180000);   // cada 3 min (antes 1; colapso del 16/12)
