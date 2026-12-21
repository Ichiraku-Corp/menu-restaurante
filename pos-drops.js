// ---------------------------------------------------------------- Drops de las mesas (Edgar, 9/12; fase 1)
// Cada comanda cobrada suelta cartas en la mochila de quien abrió la mesa (lo decide la base: drops.sql). Aquí: el aviso
// del drop al cobrar (3 segundos, arriba, sin tapar la comanda), las secciones «Mochila» y «Libro» de Mi perfil (vender,
// cocinar, abrir packs, pegar páginas, activar especiales y el bolso), la bandeja para vender en la expendedora y la lista
// de cada mesa. La mochila, el libro, los packs, el bolso y los juegos se usan solo sin mesas propias abiertas.
var DRP = { est: null, at: 0, err: "", pidiendo: null, filtro: "todo", sel: null, ocupada: false, cola: [], anunciados: {},
            mostrando: false, t: 0, pack: null, arrastre: null };
var DRP_MS = 30000;   // la mochila se vuelve a pedir si pasó más de medio minuto (o si llegó algo nuevo)
var DRP_RAREZA = { comun: "Común", poco: "Poco común", raro: "Raro", leg: "Legendario" };
var DRP_ZONA = { tokio: "Tokio", feria: "Postres", edo: "Edo" };   // (la familia «feria» son los postres y bebidas: Edgar, 9/12)
var DRP_ACABADO = { neon: "NEÓN", dorado: "DORADO", especial: "ESPECIAL" };
var DRP_FILTROS = [{ id: "todo", txt: "Todo" }, { id: "ingredientes", txt: "Ingredientes" }, { id: "recetas", txt: "Recetas" }, { id: "platos", txt: "Platos" }, { id: "packs", txt: "Packs" }];
// Las fichas de póker (Parte 4, Edgar 12/12): cada una abre su juego gratis desde la mochila
var DRP_FICHA = { "ficha-roja": { juego: "rul", nombre: "Ruleta", linea: "Ruleta · 1 tirada", que: "Una tirada gratis en la ruleta: tokens, un ingrediente, una receta o un potenciador (5 de las 12 casillas son de Shibu y no dan nada)." },
                  "ficha-negra": { juego: "bj", nombre: "Blackjack", linea: "Blackjack · 3 manos", que: "3 manos gratis de blackjack: ganar una mano da +2 tokens y un blackjack, +3." },
                  "ficha-amarilla": { juego: "slot", nombre: "Tragamonedas", linea: "Tragamonedas · 1 tirada", que: "Una tirada gratis en la tragamonedas: siempre da algo (ingredientes, tokens y a veces algo valioso)." } };
// La ficha negra que ya empezó se queda en la mochila hasta su 3.ª mano (drp_mochila dice cuántas lleva)
function drpFichaManos(c) { return c && c.item === "ficha-negra" ? Math.max(0, Math.min(3, Number(c.manos) || 0)) : 0; }
function drpFichaQuedan(c) { var q = 3 - drpFichaManos(c); return q === 1 ? "queda 1 mano" : "quedan " + q + " manos"; }
function drpFichaImg(item, cls) { return '<img class="' + (cls || "dc-px") + '" src="assets/drops/' + esc(item) + '.png" alt="" draggable="false" decoding="async">'; }
var DRP_PACK_TXT = { "pack-tokio": "Tokio pack", "pack-dessert": "Dessert pack", "pack-edo": "Edo pack", "pack-chef": "Chef pack", "pack-special": "Special pack", "pack-idol": "Idol pack" };
// Los dibujos de los ingredientes (el mismo estilo de la maqueta aprobada: color plano y contorno azul noche)
var DRP_K = ' stroke="#1B2D6B" stroke-width="2"', DRP_KR = DRP_K + ' stroke-linecap="round"', DRP_KJ = DRP_K + ' stroke-linejoin="round"';
var DRP_SVG = {
  fideos: '<path d="M5 18h22a11 9 0 0 1-22 0z" fill="#FFC928"' + DRP_K + '/><path d="M9 17c1-6 3-6 4 0M14 17c1-7 3-7 4 0M19 17c1-6 3-6 4 0" fill="none" stroke="#1B2D6B" stroke-width="1.8" stroke-linecap="round"/>',
  caldo: '<path d="M4 16h24a12 10 0 0 1-24 0z" fill="#F6E2B5"' + DRP_K + '/><path d="M11 12c-2-3 2-4 0-7M16 12c-2-3 2-4 0-7M21 12c-2-3 2-4 0-7" fill="none" stroke="#1B2D6B" stroke-width="1.8" stroke-linecap="round"/>',
  huevo: '<ellipse cx="16" cy="17" rx="10" ry="12" fill="#fff"' + DRP_K + '/><circle cx="16" cy="19" r="5.5" fill="#FFB020" stroke="#1B2D6B" stroke-width="1.8"/>',
  cebollin: '<circle cx="11" cy="13" r="5" fill="#B8E986"' + DRP_K + '/><circle cx="21" cy="12" r="5" fill="#B8E986"' + DRP_K + '/><circle cx="16" cy="21" r="5" fill="#B8E986"' + DRP_K + '/><circle cx="11" cy="13" r="2" fill="#fff"/><circle cx="21" cy="12" r="2" fill="#fff"/><circle cx="16" cy="21" r="2" fill="#fff"/>',
  cerdo: '<ellipse cx="16" cy="16" rx="12" ry="9" fill="#F6A6A6"' + DRP_K + '/><path d="M8 14c5 3 11 3 16 0M9 19c4 2 10 2 14 0" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>',
  azucar: '<rect x="5" y="14" width="10" height="10" rx="2" fill="#fff"' + DRP_K + '/><rect x="17" y="14" width="10" height="10" rx="2" fill="#fff"' + DRP_K + '/><rect x="11" y="4" width="10" height="10" rx="2" fill="#fff"' + DRP_K + '/>',
  fruta: '<circle cx="16" cy="18" r="10" fill="#B03A8A"' + DRP_K + '/><path d="M16 8c0-3 3-5 6-5" fill="none"' + DRP_K + '/><circle cx="12" cy="15" r="2" fill="#fff" opacity=".6"/>',
  te: '<path d="M6 24C6 12 16 5 27 5c0 11-7 21-19 21z" fill="#6BC26B"' + DRP_K + '/><path d="M8 24L22 10" stroke="#1B2D6B" stroke-width="1.8"/>',
  taiyaki: '<path d="M4 16c5-8 15-8 20 0-5 8-15 8-20 0z" fill="#E8A54B"' + DRP_K + '/><path d="M24 16l5-5v10z" fill="#E8A54B"' + DRP_K + '/><circle cx="10" cy="14" r="1.6" fill="#1B2D6B"/>',
  maiz: '<ellipse cx="16" cy="17" rx="7" ry="12" fill="#FFD84D"' + DRP_K + '/><path d="M12 10h8M11 15h10M11 20h10M12 25h8" stroke="#E0A800" stroke-width="2"/>',
  naruto: '<circle cx="16" cy="16" r="11" fill="#fff"' + DRP_K + '/><path d="M16 16.5c0-2 3-2.2 3 .2 0 3-4 4.4-6.4 2.4-3-2.4-1.6-7.6 2.6-8.2 4.6-.6 8 3.4 6.8 7.8" fill="none" stroke="#EA5BA6" stroke-width="2.4" stroke-linecap="round"/>',
  leche: '<path d="M10 12l3-6h6l3 6v15H10z" fill="#fff"' + DRP_KJ + '/><path d="M10 12h12" stroke="#1B2D6B" stroke-width="2"/><rect x="13" y="16" width="6" height="6" rx="1.5" fill="#2FB2E8"/>',
  relleno: '<rect x="8" y="11" width="16" height="16" rx="3.5" fill="#8B4E2E"' + DRP_K + '/><rect x="9" y="6" width="14" height="6" rx="2" fill="#EA5BA6"' + DRP_K + '/><path d="M12 18c2 2 6 2 8 0" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>',
  harina: '<path d="M9 10h14l2 17H7z" fill="#F4EEE2"' + DRP_KJ + '/><path d="M11 10c1-4 9-4 10 0" fill="none"' + DRP_K + '/><path d="M12 19h8" stroke="#E8A54B" stroke-width="2.4" stroke-linecap="round"/>',
  arroz: '<path d="M5 17h22a11 9 0 0 1-22 0z" fill="#2FB2E8"' + DRP_K + '/><path d="M7 17c1-6 17-6 18 0z" fill="#fff"' + DRP_K + '/><path d="M12 14h1M16 13h1M20 14h1" stroke="#1B2D6B" stroke-width="1.6" stroke-linecap="round"/>',
  nori: '<rect x="7" y="6" width="18" height="20" rx="2.5" fill="#24553A"' + DRP_K + '/><path d="M10 11h12M10 16h12M10 21h12" stroke="#4E9A6C" stroke-width="1.8"/>',
  salsas: '<path d="M13 4h6v5l3 4v14H10V13l3-4z" fill="#E03A3A"' + DRP_KJ + '/><rect x="12" y="16" width="8" height="6" rx="1" fill="#fff"/>',
  pollo: '<ellipse cx="19" cy="13" rx="8" ry="7" fill="#E8A54B"' + DRP_K + '/><path d="M13 18l-6 6" stroke="#1B2D6B" stroke-width="5.5" stroke-linecap="round"/><path d="M13 18l-6 6" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>',
  verduras: '<path d="M8 24L20 10l3 3L11 27z" fill="#F38C32"' + DRP_KJ + '/><path d="M20 10c-1-3 1-6 4-6M22 12c3 1 6-1 6-4" fill="none" stroke="#2E9E5B" stroke-width="2.4" stroke-linecap="round"/>',
  queso: '<path d="M4 22L24 9l4 13z" fill="#FFD84D"' + DRP_KJ + '/><circle cx="15" cy="18" r="1.8" fill="#E0A800"/><circle cx="22" cy="19" r="1.4" fill="#E0A800"/><circle cx="20" cy="14" r="1.1" fill="#E0A800"/>',
  empanizado: '<path d="M5 25c2-9 20-9 22 0z" fill="#E8B85B"' + DRP_K + '/><circle cx="10" cy="11" r="1.6" fill="#E8B85B"/><circle cx="16" cy="8" r="1.4" fill="#E8B85B"/><circle cx="22" cy="12" r="1.6" fill="#E8B85B"/>',
  camaron: '<path d="M23 7a10 10 0 1 0 3 14l-5-3a4.5 4.5 0 1 1-1.5-6z" fill="#F58C6B"' + DRP_KJ + '/><path d="M12 13v8M16 11v11" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>',
  gyoza: '<path d="M4 21a12 11 0 0 1 24 0z" fill="#F6E2B5"' + DRP_KJ + '/><path d="M9 14l2 3M13 11.5l1 4M17 10.5v4M21 11.5l-1 4M25 14l-2 3" stroke="#1B2D6B" stroke-width="1.6" stroke-linecap="round"/>',
  pagina: '<path d="M8 4h12l5 5v19H8z" fill="#fff"' + DRP_KJ + '/><path d="M12 13h9M12 17h9M12 21h6" stroke="#1B2D6B" stroke-width="1.8" stroke-linecap="round"/>',
  plato: '<ellipse cx="16" cy="20" rx="13" ry="6" fill="#fff"' + DRP_K + '/><path d="M6 18h20a10 8 0 0 1-20 0z" fill="#F6E2B5"' + DRP_K + '/><path d="M11 17c1-5 3-5 4 0M16 17c1-6 3-6 4 0" fill="none" stroke="#1B2D6B" stroke-width="1.6"/>',
  reloj: '<circle cx="16" cy="16" r="11" fill="#fff" stroke="#1B2D6B" stroke-width="2.4"/><path d="M16 9v7.5l5 3" fill="none" stroke="#1B2D6B" stroke-width="2.4" stroke-linecap="round"/>',
  bolso: '<path d="M6 12h20l-2 15H8z" fill="#EA5BA6"' + DRP_KJ + '/><path d="M11 12c0-5 10-5 10 0" fill="none"' + DRP_K + '/><path d="M13 18l3 2.4 3-2.4" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>'
};
function drpSvg(ico) { return '<svg viewBox="0 0 32 32" aria-hidden="true">' + (DRP_SVG[ico] || DRP_SVG.plato) + "</svg>"; }
// Los ingredientes y la página de receta en pixel art, cada uno con su dibujo (Edgar, 9/12: assets/drops/ing-<id>.png, los
// dibuja scripts/ingredientes-pixel.py); si llega uno que no tiene dibujo, queda el de antes
var DRP_PIXEL = ["fideos", "cebollin", "huevo", "maiz", "tocineta", "caldo", "cerdo", "naruto", "caldo-12h", "chashu", "huevo-marinado", "caldo-eterno", "fideos-mano", "cerdo-iberico", "azucar", "fruta", "leche", "te", "relleno-dulce", "masa-taiyaki", "harina-arroz", "matcha", "mora-silvestre", "sakura-eterna", "arroz", "nori", "salsas", "pollo", "verduras", "queso", "empanizado", "camaron", "masa-gyoza", "camaron-tempura", "gyoza-artesanal", "arroz-koshihikari",
                 "papa", "platano", "cafe", "tapioca", "jamaica", "pagina"];
// Con neón, dorado o especial, la carta lleva su versión del dibujo (el especial además cambia de color en el CSS)
function drpPixel(id, acabado) {
  if (DRP_PIXEL.indexOf(id) < 0) return "";
  var v = id !== "pagina" && DRP_ACABADO[acabado] ? "-" + acabado : "";
  return '<img class="dc-px" src="assets/drops/ing-' + esc(id + v) + '.png" alt="" draggable="false" decoding="async">';
}
// Un porcentaje como se lee aquí (18 %, 0,5 %)
function drpPct(x) { x = Math.round((Number(x) || 0) * 10) / 10; return String(x).replace(".", ",") + " %"; }
// De cada cuántos botines sale algo (con los ajustes de Gestión; si todavía no llegaron, los de siempre)
function drpUnoDe(k, def) {
  var d = DRP.est && DRP.est.ajustes && DRP.est.ajustes.dist, x = d && Number(d[k]);
  return (x > 0 ? Math.round(1 / x) : def).toLocaleString("es-VE");
}
// El valor en la tienda: los comunes valen un tercio de punto
function drpValor(t) {
  t = Number(t) || 0;
  if (t <= 0) return "—";
  var p = Math.floor(t / 3), r = t % 3;
  return p === 0 ? r + "/3 token" : r === 0 ? tokTxt(p) : p + " " + r + "/3 tokens";
}
function drpValorLargo(t) {
  t = Number(t) || 0;
  var p = Math.floor(t / 3), r = t % 3;
  return (p ? tokTxt(p) : "") + (p && r ? " y " : "") + (r ? r + " tercio" + (r === 1 ? "" : "s") + " de token" : "");
}
// Lo que dice el pie de la carta: de qué zona y cuánto vale (o qué hace su característica)
// Lo que dice la carta abajo: su zona y lo que vale. Lo que hacen el neón, el dorado y el especial se ve solo al tocarla
// (Edgar, 9/12: «así la información está más compacta y precisa»)
// (Parte 9, Edgar 13/12: «solo saldrá el costo exacto»: la carta dice lo que vale al venderla; la página nueva y la ficha
// negra que ya empezó no se venden y dicen eso)
function drpLinea(c) {
  if (c.linea != null) return c.linea;   // (lo que diga quien la muestra: «En tu libro», «Nivel 3»; "" = nada)
  if (c.tipo === "ficha" && drpFichaManos(c)) return "Te " + drpFichaQuedan(c);
  if (c.tipo === "receta" && !c.en_libro) return "Página nueva";
  return c.tercios > 0 ? drpValor(c.tercios) : "";
}
var DRP_EFECTO = { neon: "Neón: al cocinar, reemplaza cualquier ingrediente que te falte.",
                   dorado: "Dorado: si lo usas al cocinar, el plato vale el triple y sale dorado.",
                   especial: "Especial: actívalo y se convierte en un ingrediente legendario al azar." };
// Cómo se lee una carta en voz alta (el lector de pantalla): nombre, rareza, característica, zona, valor y cuántas tiene
function drpEtiqueta(c, n) {
  if (c.tipo === "ficha") return (c.nombre || "Ficha") + ", " + (drpFichaManos(c) ? "blackjack · " + drpFichaQuedan(c)
    : ((DRP_FICHA[c.item] || {}).linea || "ficha de póker").toLowerCase() + " gratis") + (n > 1 ? ", tienes " + n : "");
  if (c.tipo === "pack") return (c.nombre || DRP_PACK_TXT[c.item] || "Pack") + (n > 1 ? ", " + n + " iguales" : "");
  if (c.tipo === "vale") return (c.nombre || "Vale de refresco") + ", canjéalo por un refresco gratis" + (n > 1 ? ", tienes " + n : "");
  var r = DRP_RAREZA[c.rareza] ? c.rareza : "comun", a = DRP_ACABADO[c.acabado] ? c.acabado : "";
  var nombre = c.tipo === "receta" ? String(c.nombre || "").replace(/^Receta:\s*/, "") : c.nombre;
  return (c.tipo === "receta" ? "Página de receta " : c.tipo === "plato" ? "Plato " : "") + nombre + ", " + DRP_RAREZA[r] + (a ? ", " + DRP_ACABADO[a].toLowerCase() : "") +
    (DRP_ZONA[c.zona] ? ", de " + DRP_ZONA[c.zona] : "") + (c.tercios > 0 ? ", vale " + drpValorLargo(c.tercios) : "") + (n > 1 ? ", tienes " + n : "");
}
function drpFotoPlato(dishId) {
  var d = dishId && typeof MENU !== "undefined" ? (MENU.dishes || []).find(function (x) { return x.id === dishId; }) : null, u = d && d.photo_url;
  return u && /^(assets\/|data:image\/|https:\/\/)/.test(u) ? '<img src="' + esc(u) + '" alt="" loading="lazy">' : "";
}
function drpRecetaDe(id) { return ((DRP.est && DRP.est.recetas) || []).find(function (r) { return r.id === id; }) || null; }
// Una carta. op: n (cuántas iguales), sel, nuevo, boton (se puede tocar), dorso, acciones (los botones de encima), clave
function drpCarta(c, op) {
  op = op || {};
  // (se toca como un botón, pero es un div: adentro van los botones de vender o abrir, y un botón no puede llevar otros)
  var tag = op.boton ? 'div role="button" tabindex="0"' : "div", cierre = "div";
  var attrs = (op.clave ? ' data-dclave="' + esc(op.clave) + '"' : "") + (c.id ? ' data-dcarta="' + esc(c.id) + '"' : "");
  if (op.dorso) {
    return "<" + tag + ' class="drp-carta dorso' + (op.extra || "") + '"' + attrs + ' aria-label="Carta tapada: toca para darla vuelta">' +
      '<span class="dc-marco"><span class="dc-arte"><span class="dc-q">?</span></span><span class="dc-pie"><span class="dc-z">Toca para verla</span></span></span></' + cierre + ">";
  }
  if (c.tipo === "pack") {
    return "<" + tag + ' class="drp-carta t-pack' + (op.sel ? " sel" : "") + (op.extra || "") + '"' + attrs + ' aria-label="' + esc(drpEtiqueta(c, op.n)) + '">' +
      drpPackHtml(c.item, op.precio) + (op.n > 1 ? '<span class="dc-cant">×' + op.n + "</span>" : "") + (op.nuevo ? '<span class="dc-nuevo">NUEVO</span>' : "") +
      (op.acciones || "") + "</" + cierre + ">";
  }
  var r = DRP_RAREZA[c.rareza] ? c.rareza : "comun", a = DRP_ACABADO[c.acabado] ? c.acabado : "";
  var arte = c.tipo === "plato" ? drpPlatoImg(drpRecetaDe(c.receta) || { id: c.receta }, "dc-px", c.acabado)
    : c.tipo === "ficha" || c.tipo === "vale" ? drpFichaImg(c.item)
    : c.tipo === "receta" ? (drpPixel("pagina") || drpSvg("pagina")) : (drpPixel(c.item, c.acabado) || drpSvg(c.icono));
  var nombre = c.tipo === "receta" ? String(c.nombre || "").replace(/^Receta:\s*/, "") : c.nombre, lab = drpEtiqueta(c, op.n);
  return "<" + tag + ' class="drp-carta r-' + r + (c.zona ? " z-" + esc(c.zona) : "") + (a ? " a-" + a : "") + " t-" + esc(c.tipo || "ingrediente") +
      (op.sel ? " sel" : "") + (op.extra || "") + '"' + attrs + ' aria-label="' + esc(lab) + '"' + (op.boton ? ' aria-pressed="' + !!op.sel + '"' : "") + ">" +
    (a ? '<span class="dc-cinta">' + DRP_ACABADO[a] + "</span>" : "") +
    '<span class="dc-marco"><span class="dc-arte">' + arte + '</span><span class="dc-pie"><span class="dc-n">' + esc(nombre) + "</span>" +
      '<span class="dc-z">' + esc(drpLinea(c)) + "</span></span></span>" +
    (op.n > 1 ? '<span class="dc-cant">×' + op.n + "</span>" : "") + (op.nuevo ? '<span class="dc-nuevo">NUEVA</span>' : "") + (op.acciones || "") +
    "</" + cierre + ">";
}
// El pack es un sobre en pixel art (assets/drops, scripts/packs-pixel.py); su nombre se ve abajo cuando es una carta de la mochila
function drpPackHtml(item, precio) {
  var cls = String(item || "").replace(/^pack-/, "");
  return '<span class="drp-pack p-' + esc(cls) + '"><img src="assets/drops/pack-' + esc(cls) + '.png" alt="" draggable="false" decoding="async">' +
    '<b class="dp-nom">' + esc(DRP_PACK_TXT[item] || "Pack") + "</b>" +
    (precio != null ? '<span class="dp-pc">' + tokIco() + precio + "</span>" : "") + "</span>";
}
function drpNombreChip(c) {
  // (15/12) los tokens directos del botín: no son carta, van al saldo
  if (c.tipo === "tokens") { var nt = Number(c.tokens) || 0; return '<span class="drp-nombre r-tokens">+' + nt + (nt === 1 ? " token" : " tokens") + "</span>"; }
  var r = DRP_RAREZA[c.rareza] ? c.rareza : "comun", a = DRP_ACABADO[c.acabado] ? " a-" + c.acabado : "";
  var nom = c.tipo === "pack" ? c.nombre : c.tipo === "receta" ? "Página: " + String(c.nombre || "").replace(/^Receta:\s*/, "") : c.nombre;
  return '<span class="drp-nombre r-' + r + a + (c.perdida ? " perdida" : "") + '">' + esc(nom + (c.acabado && DRP_ACABADO[c.acabado] ? " · " + DRP_ACABADO[c.acabado].toLowerCase() : "") +
    (c.por ? " · " + c.por : "")) + "</span>";
}

// ---- Lo que llega de la base
// ¿Están prendidos? (lo dice mis_estado; sin drops.sql la tablet sigue como antes)
function drpActivo() { var d = SHIBU.est && SHIBU.est.drops; return !!(d && d.activo); }
// Mesas propias abiertas: con la regla prendida, la mochila, el libro, el bolso y los juegos esperan
function drpMesasAbiertas() {
  var e = SHIBU.est || {}, d = DRP.est || {};
  var sin = e.sin_mesas != null ? e.sin_mesas : d.sin_mesas;
  if (sin === false) return 0;
  return Number(e.mesas_abiertas != null ? e.mesas_abiertas : d.mesas_abiertas) || 0;
}
function drpPide(siempre) {
  if (!U) return Promise.resolve();
  if (DRP.pidiendo) return DRP.pidiendo;
  if (!siempre && DRP.est && Date.now() - DRP.at < DRP_MS) return Promise.resolve();
  var quien = U.id;
  DRP.err = "";
  if (typeof trqPide === "function") trqPide();   // (los cambios con las compañeras, pos-trueque.js: llegan aparte)
  DRP.pidiendo = rpc("drp_estado").then(function (v) {
    if (U && U.id === quien) { DRP.est = v; DRP.at = Date.now(); }
  }, function (err) { if (U && U.id === quien) DRP.err = errMsg(err) || "Sin conexión"; }).then(function () {
    DRP.pidiendo = null;
    if (!U || U.id !== quien) return;
    drpRedibuja();
  });
  return DRP.pidiendo;
}
// Lo que esté a la vista se pone al día: la sección abierta de Mi perfil y la bandeja de la expendedora
function drpRedibuja() {
  if (!$("perfilDlg") || !$("perfilDlg").open) return;
  if (HUB.tab === "mochila" || HUB.tab === "libro") shibuHubPanel(true);
  else if (HUB.tab === "tienda") { if (typeof vmAlDia === "function") vmAlDia(); drpBandejaPinta(); }
  if (typeof shibuHubLado === "function") shibuHubLado();
}
function drpSalir() {
  clearTimeout(DRP.t);
  DRP.est = null; DRP.at = 0; DRP.err = ""; DRP.pidiendo = null; DRP.filtro = "todo"; DRP.sel = null; DRP.ocupada = false;
  DRP.cola = []; DRP.anunciados = {}; DRP.mostrando = false; DRP.pack = null; DRP.arrastre = null;
  var el = $("drpAviso");
  if (el) { if (el.matches && el.matches(":popover-open")) { try { el.hidePopover(); } catch (err) { /* ya cerrado */ } } el.remove(); }
  var d = $("drpDlg"); if (d && d.open) d.close();
  if (typeof trqSalir === "function") trqSalir();   // (y sus cambios con las compañeras)
}

// ---- El aviso del drop: lo que soltó la mesa, 3 segundos, arriba, sin tapar la comanda y sin tocarlo
function drpLlegan(e) {
  var d = e && e.drops;
  if (!d || !d.activo) return;
  var grupos = {}, orden = [];
  (d.nuevos || []).forEach(function (x) {
    if (DRP.anunciados[x.id]) return;
    DRP.anunciados[x.id] = true;
    var k = x.origen + "|" + (x.order_id || "");
    if (!grupos[k]) { grupos[k] = { origen: x.origen, mesa: x.mesa, chance: x.chance, cartas: [] }; orden.push(k); }
    grupos[k].cartas.push(x);
  });
  orden.forEach(function (k) { DRP.cola.push(grupos[k]); });
  // Las mesas cobradas que no soltaron nada van juntas en un solo aviso («sin botín esta vez», Edgar 10/12)
  var sin = (d.sin_botin || []).filter(function (x) {
    if (DRP.anunciados["t" + x.tirada]) return false;
    DRP.anunciados["t" + x.tirada] = true; return true;
  });
  if (sin.length) DRP.cola.push({ sin: true, mesas: sin });
  // Si cambió lo que hay sin ver, la mochila se vuelve a pedir (y la abierta se pone al día)
  if (orden.length) { DRP.at = 0; if ($("perfilDlg").open && ["mochila", "libro", "tienda"].indexOf(HUB.tab) >= 0) drpPide(true); }
  drpSigue();
}
function drpAvisoCaja() {
  var el = $("drpAviso");
  if (!el) {
    el = document.createElement("div");
    el.id = "drpAviso"; el.className = "drp-aviso"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite");
    if (typeof el.showPopover === "function") el.setAttribute("popover", "manual");
    document.body.appendChild(el);
  }
  return el;
}
function drpSigue() {
  if (DRP.mostrando || !DRP.cola.length || !U) return;
  // Si está saliendo un logro, el drop espera su turno (no se tapan)
  if (typeof LOGROS !== "undefined" && LOGROS.mostrando) { clearTimeout(DRP.t); DRP.t = setTimeout(drpSigue, 900); return; }
  var g = DRP.cola.shift(), quien = U.id, ses = SHIBU.sesion, el = drpAvisoCaja(), popover = typeof el.showPopover === "function", dura = 3000;
  DRP.mostrando = true;
  if (g.sin) {
    // Sin botín: la mesa (o las mesas) y la chance que tenían
    var ms = g.mesas;
    SON.tocar("sinbotin");
    el.className = "drp-aviso sin";
    el.innerHTML = '<span class="dv-bol">' + drpSvg("bolso") + '</span><span><span class="dv-k">SIN BOTÍN ESTA VEZ</span><div class="dv-t">' +
      esc(ms.length > 1 ? ms.length + " mesas no soltaron nada" : (ms[0].mesa || "Tu pedido") + " no soltó nada") + "</div>" +
      '<span class="dv-items">' + ms.map(function (x) { return '<span class="drp-nombre">' + esc((x.mesa || "Para llevar") + " · " + drpPct(x.chance)) + "</span>"; }).join("") + "</span>" +
      '<span class="dv-nota">Los platos de más precio y los potenciadores de botín suben la chance.</span></span>';
    rpc("drp_botin_visto", { p_tiradas: ms.map(function (x) { return x.tirada; }) }).catch(function () {});
  } else {
    var maxR = g.cartas.reduce(function (m, c) { return Math.max(m, ["comun", "poco", "raro", "leg"].indexOf(c.rareza)); }, 0);
    var perdidas = g.cartas.filter(function (c) { return c.perdida; });
    var soloFicha = g.cartas.every(function (c) { return c.tipo === "ficha"; });   // (Parte 4: la ficha cae aparte del botín)
    // (15/12) el Secreto 77: la cuenta de la mesa quedó justo en $77,00 y la dueña ganó una ficha
    var secreto = g.origen === "especial" && g.cartas.some(function (c) { return c.secreto; });
    var leg = maxR === 3, k = secreto ? "SECRETO 77" : g.origen === "cofre" ? "COFRE DE MISIÓN" : g.origen === "cinco" ? "5 ESTRELLAS" : soloFicha ? "FICHA DE PÓKER"
      : "BOTÍN DE LA MESA" + (g.chance != null ? " · " + drpPct(g.chance) : "");
    // (15/12) los tokens directos van aparte de las cartas: «soltó 2 cartas y 3 tokens»
    var nCart = g.cartas.filter(function (c) { return c.tipo !== "tokens"; }).length;
    var nTok = g.cartas.reduce(function (s, c) { return s + (c.tipo === "tokens" ? Number(c.tokens) || 0 : 0); }, 0);
    var tokTxt = nTok ? nTok + (nTok === 1 ? " token" : " tokens") : "";
    var cartTxt = nCart === 1 ? "una carta" : nCart + " cartas";
    var tit = g.origen === "cofre" ? "¡Tu cofre trae " + g.cartas.length + (g.cartas.length === 1 ? " carta!" : " cartas!")
      : (g.mesa ? "¡" + g.mesa + " soltó " : "¡Tu pedido soltó ") + (soloFicha ? "una ficha de póker!" : !nCart && nTok ? tokTxt + "!" : cartTxt + (nTok ? " y " + tokTxt : "") + "!");
    if (secreto) tit = "¡La cuenta de " + (g.mesa || "tu pedido") + " dio $77,00!";
    if (leg) tit = "¡LEGENDARIO! " + tit;
    SON.tocar("drop", { rareza: secreto ? "raro" : ["comun", "poco", "raro", "leg"][maxR] });
    el.className = "drp-aviso" + (leg ? " leg" : "");
    el.innerHTML = '<span class="dv-bol">' + drpSvg("bolso") + '</span><span><span class="dv-k">' + esc(k) + '</span><div class="dv-t">' + esc(tit) + "</div>" +
      '<span class="dv-items">' + g.cartas.map(drpNombreChip).join("") + "</span>" +
      (perdidas.length ? '<span class="dv-perdida">Tu mochila está llena: se ' + (perdidas.length === 1 ? "perdió " : "perdieron ") +
        esc(perdidas.map(function (c) { return c.nombre; }).join(", ")) + ". Haz lugar vendiendo o cocinando.</span>" : "") + "</span>";
    rpc("drp_visto", { p_ids: g.cartas.map(function (c) { return c.id; }), p_aviso: true }).catch(function () {});
    if (leg || perdidas.length || secreto) dura = 4200;
  }
  if (popover) { try { if (!el.matches(":popover-open")) el.showPopover(); } catch (err) { /* ya estaba abierto */ } }
  else { var dl = document.querySelectorAll("dialog[open]"), host = dl.length ? dl[dl.length - 1] : document.body; if (el.parentNode !== host) host.appendChild(el); }
  void el.offsetWidth; el.classList.add("ve");
  clearTimeout(DRP.t);
  DRP.t = setTimeout(function () {
    el.classList.add("va");
    DRP.t = setTimeout(function () {
      el.classList.remove("ve", "va");
      if (popover) { try { el.hidePopover(); } catch (err) { /* ya cerrado */ } }
      DRP.mostrando = false;
      if (U && U.id === quien && SHIBU.sesion === ses) drpSigue();
    }, shibuQuieto() ? 120 : 360);
  }, dura);
}
// Los legendarios del día de todo el equipo, en «Hoy»
function drpHoyHtml(e) {
  var l = (e && e.drops && e.drops.activo && e.drops.legendarios) || [], tq = typeof trqHoyHtml === "function" ? trqHoyHtml(e) : "";   // (21/12: los cambios)
  if (!l.length) return tq;
  return tq + l.slice(-3).reverse().map(function (x) {
    return '<div class="drp-hoy-leg"><span class="dh-ico" aria-hidden="true">✦</span><span><b>' + esc(x.quien || "Una compañera") + " sacó " + esc(x.nombre) +
      "</b><small>Un legendario del botín de las mesas: sale en 1 de cada " + drpUnoDe("leg", 200) + ".</small></span></div>";
  }).join("");
}

// ---- Mi perfil: las secciones Mochila y Libro
function drpInfo(e, tab) {
  var d = e && e.drops; if (!d || !d.activo) return "";
  var tq = tab === "mochila" && typeof trqLlegan === "function" ? trqLlegan(e).length : 0;   // (21/12: un cambio que le proponen)
  if (tq) return tq === 1 ? "Te proponen un cambio" : "Te proponen " + tq + " cambios";
  if (tab === "mochila") return d.sin_ver > 0 ? "Nuevo" : shibuS(Number(d.mochila) || 0, "carta", "cartas");
  var l = DRP.est && DRP.est.libro;
  return l ? l.paginas + " de " + l.total : "";
}
function drpFirma(tab) {
  // (14/12) también los de un solo uso (sin usar o activos) y lo que se eligió para usar uno
  return [tab, DRP.at, DRP.local || 0, DRP.err, DRP.filtro, DRP.sel, !!DRP.est, drpMesasAbiertas(), DRP.ocupada,
          drpEsperan().map(function (x) { return x.id + (x.espera ? "e" : "a"); }).join(","), JSON.stringify(DRP.usoDatos || null),
          typeof trqFirma === "function" ? trqFirma() : ""].join("|");
}
function drpPanel(tab) {
  var cab = tab === "libro" ? shibuHubCab("Libro de recetas", DRP.est && DRP.est.libro ? DRP.est.libro.paginas + " de " + DRP.est.libro.total +
      " páginas. Solo puedes cocinar lo que está en tu libro." : "Solo puedes cocinar lo que está en tu libro.")
    : shibuHubCab("Mochila", "Tus cartas. Vende, cocina, abre packs o activa un especial.");
  if (!DRP.est) {
    if (DRP.err) return cab + '<div class="hub-vacio"><b>No se pudo abrir tu mochila.</b><span>' + esc(DRP.err) + '</span><button type="button" id="drpReintentar">Reintentar</button></div>';
    return cab + '<div class="hub-cargando" role="status" aria-label="Abriendo tu mochila"><i></i><i></i><i></i></div>';
  }
  if (DRP.est.activo === false) return cab + '<div class="drp-vacio"><b>Los drops están en pausa.</b>Vuelven cuando Gestión los prenda.</div>';
  // (con mesas propias abiertas también se ve y se usa todo: Edgar 13/12; solo los potenciadores puestos no se cambian)
  return cab + (tab === "libro" ? drpLibroHtml() : drpMochilaHtml());
}
// Las cartas iguales se juntan en una pila (×4)
function drpGrupos(cartas) {
  var m = {}, orden = [];
  (cartas || []).forEach(function (c) {
    var k = [c.item, c.acabado || "", c.rareza, c.tercios, c.tipo === "receta" ? !!c.en_libro : ""].join("|");
    if (!m[k]) { m[k] = { clave: k, carta: c, ids: [], nuevo: false }; orden.push(k); }
    m[k].ids.push(c.id);
    if (!c.visto) m[k].nuevo = true;
  });
  return orden.map(function (k) { return m[k]; });
}
function drpDeFiltro(c, f) {
  return f === "todo" ? true : f === "recetas" ? c.tipo === "receta" : f === "platos" ? c.tipo === "plato" : f === "packs" ? c.tipo === "pack" : c.tipo === "ingrediente";
}
// ---- La mochila clara y compacta (Edgar, 9/12): cada pila de cartas iguales ocupa un espacio. Empieza con 10; +2 en cada
// nivel y +4 con cada «Mochila más grande» de la expendedora (hasta 3). Si se llena, lo que suelten las mesas
// se pierde. Arriba: cuántos espacios usa y el bolso de objetos (empieza con 1 espacio; se compran hasta 3). Abajo, la
// grilla de espacios (los libres, y los que se abren con el próximo nivel o la próxima mejora) y, al lado, lo de la carta o
// el objeto que tocó, con sus botones. Lo que hacen el neón, el dorado y el especial se lee solo ahí, al tocarlo.
var DRP_TIPOS = ["ficha", "ingrediente", "receta", "plato", "pack"];
// Los potenciadores guardados van en la mochila (Edgar, 13/12: «al comprar, va automáticamente al inventario»): cada uno ocupa
// un espacio y los iguales van juntos, como las cartas
function drpGuardados() {
  var m = {}, out = [];
  ((((DRP.est && DRP.est.bolso) || {}).objetos) || []).forEach(function (o) {
    if (!o.fuera) return;
    if (!m[o.comodin]) { m[o.comodin] = { o: o, ids: [] }; out.push(m[o.comodin]); }
    m[o.comodin].ids.push(o.id);
  });
  return out;
}
// Los de un solo uso (Edgar, 14/12: «los items que se compren, salgan en el inventario»; «se usan desde el inventario, con un
// botón de usar»; «al activar se consumen y desaparecen apenas se cumple el efecto»). Comprados, esperan en la mochila y
// ocupan 1 espacio; al tocarlos sale «Usar» (con la compañera, la insignia o la misión, si piden elegir). Usados quedan con
// «activo» hasta que hacen efecto y desaparecen. Lo que hacen viene de la base (texto); esto es por si falta.
var DRP_SOLO_TXT = {
  x3_proxima: "Triplica los tokens de la próxima misión que cumplas (×3 es el tope, aunque tengas otro potenciador que duplica).",
  doble_media: "Mañana tienes dos misiones medias más (2 tokens cada una).",
  sorpresa: "Te da una misión extra hoy, con premio sorpresa de 1 a 5 tokens.",
  mapa: "Mañana eliges tu misión del día entre 3.",
  reloj: "Si un día no cumples, tu racha no se corta.",
  segunda: "La misión que quedó a menos del 20 % de la meta al cerrar la caja cuenta como cumplida.",
  fichas3: "Te da 3 fichas para jugar.",
  ficha_dorada: "Si pierdes tu próxima jugada, te devuelve el token.",
  carta: "En tu próxima mano de blackjack ves la carta tapada del crupier.",
  cupon: "Tu próxima comida de la máquina (fila A) cuesta 30 % menos.",
  corona: "Tu nombre sale con corona en «Tops».",
  marco: "Tu tarjeta de Shibu y tu chapita se ven doradas.",
  nombre: "Shibu te llama por tu nombre en vez de «novata»."
};
function drpEsperan() {
  var e = typeof SHIBU !== "undefined" ? SHIBU.est : null;
  return ((((e && e.comodines) || {}).activos) || []).filter(function (x) { return x && !x.ocupa; });
}
// Los espacios que usan (los iguales juntos, como en la base: drp_pilas)
function drpEsperanEspacios() {
  var v = {}; drpEsperan().forEach(function (x) { v[x.comodin] = 1; }); return Object.keys(v).length;
}
function drpEsperaCuando(o) { return typeof shibuComCuando === "function" ? shibuComCuando(o) : ""; }
function drpEsperaRanura(o) {
  var sel = DRP.sel === "esp:" + o.id, rz = typeof vmComRareza === "function" ? vmComRareza(o) : "", act = !o.espera;
  return '<button type="button" class="drp-ranura t-potenciador solo' + (act ? " activo" : "") + (rz && rz !== "comun" ? " r-" + rz : "") + (sel ? " sel" : "") +
    '" data-desp="' + esc(o.id) + '" aria-pressed="' + sel + '" aria-label="' + esc(o.nombre + (act ? ", activo: " + drpEsperaCuando(o) : ", sin usar: tócalo para usarlo")) + '">' +
    '<span class="dr-emoji" aria-hidden="true">' + drpObjIcono(o) + "</span>" + (act ? '<span class="dr-activo" aria-hidden="true">activo</span>' : "") + "</button>";
}
// Qué pasa al tocar «Usar»
function drpUsarNota(x) {
  if (/^(regalo|premio_sorpresa|insignia|cambio)$/.test(x.efecto)) return "Al usarlo hace efecto en el momento.";
  if (x.efecto === "doble_media" || x.efecto === "mapa") return "Al usarlo vale para mañana y desaparece apenas hace efecto.";
  if (x.efecto === "reloj") return "Al usarlo cuida tu racha desde ayer hasta 6 días después.";
  if (x.efecto === "sorpresa") return "Al usarlo te da hoy tu misión extra y desaparece cuando la cumples.";
  return "Al usarlo queda activo y desaparece apenas hace efecto.";
}
// Lo que se elige para usarlo: a quién (Cupcake), qué insignia (Pin) o qué misión (Comandera)
function drpUsarOpciones(x) {
  var e = (typeof SHIBU !== "undefined" && SHIBU.est) || {}, c = e.comodines || {};
  if (x.elige === "companera") return (c.companeras || []).map(function (o) { return { k: "para", v: o.id, txt: o.nombre }; });
  if (x.elige === "insignia") return [["estrella", "⭐ Estrella"], ["ramen", "🍜 Ramen"], ["taiyaki", "🐟 Taiyaki"]].map(function (o) {
    return { k: "insignia", v: o[0], txt: o[1], off: (c.insignias || []).indexOf(o[0]) >= 0 };
  });
  if (x.elige === "mision") return (e.misiones || []).filter(function (m) { return m.slot >= 1 && m.slot <= 3; }).map(function (m) {
    return { k: "nivel", v: m.slot, txt: ((typeof NIVEL_TXT !== "undefined" && NIVEL_TXT[m.slot]) || "") + ": " + m.texto, off: !!m.hecha };
  });
  return [];
}
function drpUsarElegido(x) { var d = DRP.usoDatos; return d && String(d.id) === String(x.id) ? d : null; }
function drpUsarElige(x) {
  if (!x.elige) return "";
  var d = drpUsarElegido(x), tit = { companera: "¿A quién le regalas?", insignia: "¿Qué insignia quieres?", mision: "¿Qué misión cambias?" }[x.elige] || "Elige";
  return '<div class="dd-elige"><b>' + esc(tit) + '</b><span class="dd-ops">' + drpUsarOpciones(x).map(function (o) {
    var on = !!d && d.k === o.k && String(d.v) === String(o.v);
    return '<button type="button" data-dusop="' + esc(o.k) + '" data-v="' + esc(o.v) + '" aria-pressed="' + on + '"' + (on ? ' class="on"' : "") + (o.off ? " disabled" : "") + ">" + esc(o.txt) + "</button>";
  }).join("") + "</span></div>";
}
function drpGuardadoRanura(g) {
  var o = g.o, sel = DRP.sel === "obj:" + o.id, rz = typeof vmComRareza === "function" ? vmComRareza(o) : "", cu = drpObjCuenta(o);
  return '<button type="button" class="drp-ranura t-potenciador' + (rz && rz !== "comun" ? " r-" + rz : "") + (sel ? " sel" : "") + '" data-dobj="' + esc(o.id) +
    '" aria-pressed="' + sel + '" aria-label="' + esc(o.nombre + ", potenciador guardado" + (g.ids.length > 1 ? ", " + g.ids.length : "") + (cu ? ", " + cu.largo : "")) + '">' +
    '<span class="dr-emoji" aria-hidden="true">' + drpObjIcono(o) + "</span>" + (cu ? '<span class="dr-cuenta">' + esc(cu.corto) + "</span>" : "") +
    (g.ids.length > 1 ? '<span class="dr-cant">×' + g.ids.length + "</span>" : "") + "</button>";
}
function drpMochilaInfo() {
  var m = (DRP.est && DRP.est.mochila) || null, usados = drpGrupos((DRP.est && DRP.est.cartas) || []).length + drpGuardados().length + drpEsperanEspacios() +
      (typeof trqEspacios === "function" ? trqEspacios() : 0);   // (21/12: la reservada para un cambio sigue en su espacio)
  var esp = m && m.espacios != null ? Number(m.espacios) : null;
  return { m: m || {}, usados: usados, espacios: esp, llena: esp != null && usados >= esp, sobran: esp != null ? Math.max(0, usados - esp) : 0 };
}
function drpCapacidadHtml(inf) {
  if (inf.espacios == null) return "";
  var pct = Math.min(100, Math.round(inf.usados / Math.max(inf.espacios, 1) * 100));
  var nota = inf.sobran > 0 ? "Usas " + shibuS(inf.sobran, "espacio", "espacios") + " de más: vende, cocina o abre un pack para volver a tener lugar."
    : inf.llena ? "Está llena: lo que suelten tus mesas se pierde. Vende, cocina o abre un pack para hacer lugar."
    : "Las cartas iguales van juntas en un espacio.";
  return '<div class="drp-cap' + (inf.llena ? " llena" : "") + '"><img class="dcap-ico" src="assets/drops/mejora-mochila.png" alt="" draggable="false">' +
    '<span class="dcap-txt"><b>' + inf.usados + " de " + inf.espacios + " espacios</b><small>" + esc(nota) + "</small></span>" +
    '<span class="dcap-barra" role="progressbar" aria-label="Espacios usados" aria-valuemin="0" aria-valuemax="' + inf.espacios + '" aria-valuenow="' +
      Math.min(inf.usados, inf.espacios) + '"><i style="width:' + pct + '%"></i></span></div>';
}
// El dibujo de la carta en su espacio: el mismo pixel art de la carta, sin el marco
function drpRanuraArte(c) {
  if (c.tipo === "pack") return '<img class="dr-pack" src="assets/drops/pack-' + esc(String(c.item || "").replace(/^pack-/, "")) + '.png" alt="" draggable="false" decoding="async">';
  if (c.tipo === "plato") return drpPlatoImg(drpRecetaDe(c.receta) || { id: c.receta }, "dc-px", c.acabado);
  if (c.tipo === "ficha" || c.tipo === "vale") return drpFichaImg(c.item);   // (el vale de refresco, tanda B)
  if (c.tipo === "receta") return drpPixel("pagina") || drpSvg("pagina");
  return drpPixel(c.item, c.acabado) || drpSvg(c.icono);
}
function drpRanura(g) {
  var c = g.carta, r = DRP_RAREZA[c.rareza] ? c.rareza : "comun", a = DRP_ACABADO[c.acabado] ? c.acabado : "", sel = DRP.sel === g.clave;
  return '<button type="button" class="drp-ranura r-' + r + (a ? " a-" + a : "") + " t-" + esc(c.tipo || "ingrediente") + (c.zona ? " z-" + esc(c.zona) : "") + (sel ? " sel" : "") +
    '" data-dclave="' + esc(g.clave) + '" aria-pressed="' + sel + '" aria-label="' + esc(drpEtiqueta(c, g.ids.length)) + '">' + drpRanuraArte(c) +
    (g.ids.length > 1 ? '<span class="dr-cant">×' + g.ids.length + "</span>" : "") + (g.nuevo ? '<span class="dr-nuevo">NUEVA</span>' : "") + "</button>";
}
// Los espacios libres y los que vienen con el próximo nivel (+2). La «Mochila más grande» se compra solo en la
// expendedora (Parte 5, Edgar 12/12: «las mejoras de espacio solo en la tienda»)
function drpRanurasMas(inf) {
  if (inf.espacios == null) return "";
  var m = inf.m, h = "", libres = Math.max(0, inf.espacios - inf.usados);
  for (var i = 0; i < libres; i++) h += '<span class="drp-ranura libre" aria-hidden="true"></span>';
  var es = (SHIBU.est && SHIBU.est.estrellas) || {}, niv = es.niveles || [25, 150, 450, 1000, 2000], n = Number(m.nivel) || 0, pn = Number(m.por_nivel) || 0;
  if (n < niv.length && pn > 0) {
    h += '<span class="drp-ranura cerrada nivel" role="img" aria-label="' + esc("+" + pn + " espacios al llegar al nivel " + (n + 1) + " (" + niv[n] + " de experiencia)") +
      '"><b>Nivel ' + (n + 1) + "</b><small>" + niv[n] + " XP</small></span>";
    for (var k = 1; k < pn; k++) h += '<span class="drp-ranura cerrada nivel" aria-hidden="true"></span>';
  }
  return h;
}
// El dibujo del potenciador (el mismo pixel art de la expendedora) o, si no tiene, su ícono
function drpObjIcono(o) { return typeof vmObjIcono === "function" ? vmObjIcono(o.comodin, o.icono) : esc(o.icono || "✨"); }
// Los espacios de potenciador (antes «bolso», Edgar 13/12): los potenciadores puestos hacen efecto (empieza con 1 espacio; los
// otros 2 se compran solo en la expendedora)
function drpObjRanura(o) {
  // (sin fecha límite, Parte 3: «∞» en vez de los días que le quedan)
  var sel = DRP.sel === "obj:" + o.id, dias = o.sin_fin ? "∞" : o.empieza ? "Luego" : (Number(o.dias) || 1) + " d", cu = drpObjCuenta(o);
  return '<button type="button" class="drp-ranura obj' + (o.fuera ? " fuera" : "") + (sel ? " sel" : "") + '" data-dobj="' + esc(o.id) + '" aria-pressed="' + sel + '" aria-label="' +
    esc(o.nombre + (o.fuera ? ", guardado" : "") + ", " + (o.sin_fin ? "no vence" : o.empieza ? "empieza después" : shibuS(Number(o.dias) || 1, "día", "días")) +
        (cu ? ", " + cu.largo : "") + (o.fijo_hasta ? ", no se saca hasta el " + drpDiaSig(o.fijo_hasta) : "") +
        (o.copia ? ", copia a " + o.copia.nombre : "")) + '">' +
    '<span class="dr-emoji" aria-hidden="true">' + drpObjIcono(o) + "</span>" + (cu ? '<span class="dr-cuenta">' + esc(cu.corto) + "</span>" : "") +
    (o.fijo_hasta ? '<span class="dr-fijo" aria-hidden="true">FIJO</span>' : "") +
    (o.copia ? '<span class="dr-copia" aria-hidden="true">' + drpObjIcono({ comodin: o.copia.comodin, icono: "" }) + "</span>" : "") +
    '<span class="dr-dias">' + esc(dias) + "</span></button>";
}
// Los contadores de la tanda B (Parte 9): «12/30» (Reloj, tarjetas, Tarro, Neko cola, Jarra) o «+5» (Señorita mochi y Ensayo y
// error: lo que suma hoy a la próxima mesa)
function drpObjCuenta(o) {
  if (o.meta != null) { var n = Number(o.cuenta) || 0; return { corto: n + "/" + o.meta, largo: "lleva " + n + " de " + o.meta }; }
  if (Number(o.bono) > 0) return { corto: "+" + o.bono, largo: "suma +" + o.bono + " de botín" };
  // (tanda C) los usos que le quedan al Extintor y a la Máquina de jugo
  if (o.usos_max != null) {
    var q = Math.max(0, Number(o.usos_max) - (Number(o.usos) || 0));
    return { corto: q + "/" + o.usos_max, largo: (q === 1 ? "le queda 1 uso" : "le quedan " + q + " usos") + " de " + o.usos_max };
  }
  return null;
}
// (tanda C) el día desde el que se puede sacar el Gato negro michelin: el siguiente a su último día fijo
function drpDiaSig(f) {
  var d = new Date(String(f).slice(0, 10) + "T12:00:00"); d.setDate(d.getDate() + 1);
  return ("0" + d.getDate()).slice(-2) + "/" + ("0" + (d.getMonth() + 1)).slice(-2);
}
// La Foto de equipo y el Control de consola (Edgar, 16/12: «si no hay espacio en el lugar de los potenciadores, pasa al
// inventario»): guardados, esperan en la mochila y valen el día que se ponen; puestos, valen ese día y no se sacan
function drpUnDiaNota(o) {
  var duelo = o.efecto === "duelo";
  if (!o.fuera) return "Vale solo hoy: " + (duelo ? "puesto" : "puesta") + ", ya no se saca de su espacio.";
  if (!duelo) return "Vale el día que la pongas en su espacio. Puesta, ya no se saca.";
  var h = typeof vmDueloHasta === "function" ? vmDueloHasta() : 18;
  return "El reto con " + (o.con || "tu compañera") + " empieza cuando lo pongas en su espacio" +
    (h < 24 && typeof vmHora === "function" ? " (se pone hasta las " + vmHora(h) + ")" : "") + ". Puesto, ya no se saca.";
}
function drpObjDe(id) { return ((((DRP.est && DRP.est.bolso) || {}).objetos) || []).find(function (x) { return String(x.id) === String(id); }) || null; }
function drpBolsoHtml() {
  // (lo guardado va en la mochila, con las cartas: Edgar, 13/12)
  var b = (DRP.est && DRP.est.bolso) || {}, objs = b.objetos || [], dentro = objs.filter(function (o) { return !o.fuera; });
  var esp = Math.max(Number(b.espacios) || 1, 1), h = "";
  dentro.forEach(function (o) { h += drpObjRanura(o); });
  for (var i = dentro.length; i < esp; i++) {
    h += '<button type="button" class="drp-ranura obj libre" data-dir="objetos" aria-label="Espacio de potenciador libre: pon uno de la expendedora"><span class="dr-mas" aria-hidden="true">+</span></button>';
  }
  // «1/1»: los puestos de los espacios que tiene desbloqueados, para que se vea con qué capacidad cuenta (Edgar, 14/12)
  var pasa = dentro.length > esp, sub = pasa ? "Saca uno para que quepan"
    // (con mesas abiertas, el aviso va en el detalle del potenciador, junto al botón apagado: aquí no cabe en la Fire)
    : "Solo hacen efecto los puestos";
  return '<div class="drp-bo"><div class="dbo-tit"><b>Espacios de potenciador</b><em class="dbo-cuenta' + (pasa ? " pasa" : "") + '" aria-label="' +
    esc(dentro.length + " de " + shibuS(esp, "espacio ocupado", "espacios ocupados")) + '">' + dentro.length + "/" + esp + "</em><span>" + esc(sub) + '</span></div>' +
    '<div class="dbo-fila">' + h + "</div></div>";
}
function drpAccionesHtml(g) {
  var c = g.carta, s = (DRP.est && DRP.est.semana) || {}, b = [], cerrada = !!s.cerrada, ocup = DRP.ocupada ? " disabled" : "";
  var vender = function (cls) {
    return '<button type="button" class="' + (cls || "") + '" data-daccion="vender"' + (cerrada ? " disabled" : ocup) + "><b>Vender</b> <small>por " + drpValor(c.tercios) + "</small></button>";
  };
  if (c.tipo === "ficha") {
    b.push('<button type="button" class="b2" data-daccion="jugar"' + ocup + "><b>Jugar</b> <small>" + esc((DRP_FICHA[c.item] || {}).nombre || "") + "</small></button>");
    if (c.tercios > 0 && !drpFichaManos(c)) b.push(vender("b3"));   // (Parte 9: se vende en 1 token si no empezó)
  } else if (c.tipo === "pack") {
    b.push('<button type="button" class="b2" data-daccion="abrir"' + ocup + "><b>Abrir</b> <small>pack</small></button>");
    if (c.tercios > 0) b.push(vender("b3"));   // (Parte 9: el pack se vende a la mitad de lo que cuesta)
  }
  else if (c.tipo === "vale") b.push('<button type="button" class="b2" data-daccion="canjear"' + ocup + "><b>Canjear</b> <small>refresco gratis</small></button>");
  else if (c.tipo === "receta" && !c.en_libro) b.push('<button type="button" class="b2" data-daccion="pegar"' + ocup + "><b>Pegar</b> <small>en el libro</small></button>");
  else if (c.tipo === "receta" && drpNivel(c) < 5) {
    b.push('<button type="button" class="b2" data-daccion="subir"' + ocup + "><b>Subir</b> <small>al nivel " + (drpNivel(c) + 1) + "</small></button>");
    if (c.tercios > 0) b.push(vender("b3"));
  } else {
    if (c.acabado === "especial") b.push('<button type="button" class="b2" data-daccion="activar"' + ocup + "><b>Activar</b> <small>especial</small></button>");
    if (c.tercios > 0) b.push(vender(c.acabado === "especial" ? "b3" : ""));
    if (c.tipo === "ingrediente" && typeof trqBoton === "function") b.push(trqBoton(g));   // (21/12: cambiarlo con una compañera)
  }
  if (cerrada && c.tipo !== "pack" && c.tipo !== "ficha" && !(c.tipo === "receta" && !c.en_libro)) b.push('<span class="da-nota">Semana cerrada: se vende otra vez el lunes</span>');
  return b.length ? '<span class="drp-acciones">' + b.join("") + "</span>" : "";
}
// Lo que se lee de la carta que tocó: qué es y para qué sirve
function drpQueHace(c) {
  if (c.tipo === "ficha") {
    var m = drpFichaManos(c);
    return ((DRP_FICHA[c.item] || {}).que || "Abre un juego gratis.") + (m ? " Te " + drpFichaQuedan(c) + "." : "");
  }
  if (c.tipo === "pack") return typeof vmDropQue === "function" ? vmDropQue({ tipo: "pack", ref: c.item }).replace(/\s*Se abre en tu mochila\.$/, "") : "Ábrelo para ver qué cartas trae.";
  if (c.tipo === "receta") {
    if (c.en_libro) return drpNivel(c) >= 5 ? "Tu receta ya está en nivel 5, el máximo: esta se vende."
      : "Sube tu receta al nivel " + (drpNivel(c) + 1) + ".";
    return "Pégala en tu libro y podrás cocinar " + String(c.nombre || "").replace(/^Receta:\s*/, "") + ".";
  }
  if (c.tipo === "plato") return "Se vende por " + drpValor(c.tercios) + ".";
  if (c.tipo === "vale") return "Canjéalo por un refresco gratis.";
  if (DRP_EFECTO[c.acabado]) return DRP_EFECTO[c.acabado];
  var k = c.base || c.item, en = ((DRP.est && DRP.est.recetas) || []).filter(function (r) {
    return r.tiene && (r.ingredientes || []).some(function (x) { return x.item === k; });
  }).map(function (r) { return r.nombre; });
  return en.length ? "Va en " + (en.length === 1 ? "tu receta " : "tus recetas ") + en.join(", ") + "." : "Sirve para cocinar: todavía no va en ninguna receta de tu libro.";
}
// Al lado de la grilla: lo de la carta (o el potenciador) que tocó, con sus botones. En la Fire acostada sale abajo, encima de la
// grilla, con su «×» (Edgar, 14/12: que ningún botón obligue a bajar la pantalla)
var DRP_DET_CERRAR = '<button type="button" class="dd-cerrar" data-dcerrar="1" aria-label="Cerrar">×</button>';
function drpDetalleHtml(g) {
  if (DRP.sel && /^esp:/.test(DRP.sel)) {   // (14/12) uno de un solo uso: qué hace y «Usar»; activo, cuándo hace efecto
    var eid = DRP.sel.slice(4), x = drpEsperan().find(function (y) { return String(y.id) === eid; });
    if (x) {
      var xrz = typeof vmComRareza === "function" ? vmComRareza(x) : "", xt = x.texto || DRP_SOLO_TXT[x.efecto] || "";
      var hx = '<div class="drp-det obj" aria-live="polite">' + DRP_DET_CERRAR + '<span class="dd-emoji" aria-hidden="true">' + drpObjIcono(x) + '</span><div class="dd-txt"><h3>' + esc(x.nombre) + "</h3>" +
        '<p class="dd-chips">' + (xrz ? '<span class="dd-r r-' + xrz + '">' + DRP_RAREZA[xrz] + "</span>" : "") + (x.espera ? "" : '<span class="dd-cuenta">Activo</span>') + "</p>" +
        (xt ? '<p class="dd-que">' + esc(xt.replace(/\.?$/, ".")) + "</p>" : "");
      if (!x.espera) return hx + '<p class="dd-mesas">' + esc(drpEsperaCuando(x)) + ". Desaparece apenas hace efecto.</p></div></div>";
      return hx + '<p class="dd-mesas">' + esc(drpUsarNota(x)) + "</p>" + drpUsarElige(x) + "</div>" +
        '<span class="drp-acciones"><button type="button" class="b2" data-dusoesp="' + esc(x.id) + '"' + (DRP.ocupada || (x.elige && !drpUsarElegido(x)) ? " disabled" : "") +
        "><b>Usar</b></button></span></div>";
    }
  }
  if (DRP.sel && /^obj:/.test(DRP.sel)) {
    var oid = DRP.sel.slice(4), o = ((((DRP.est && DRP.est.bolso) || {}).objetos) || []).find(function (x) { return String(x.id) === oid; });
    if (o) {
      var orz = typeof vmComRareza === "function" ? vmComRareza(o) : "", cu = drpObjCuenta(o), fijo = !!o.fijo_hasta && !o.fuera;
      return '<div class="drp-det obj" aria-live="polite">' + DRP_DET_CERRAR + '<span class="dd-emoji" aria-hidden="true">' + drpObjIcono(o) + '</span><div class="dd-txt"><h3>' + esc(o.nombre) + "</h3>" +
        (orz || cu ? '<p class="dd-chips">' + (orz ? '<span class="dd-r r-' + orz + '">' + DRP_RAREZA[orz] + "</span>" : "") +
          (cu ? '<span class="dd-cuenta">' + esc(cu.largo.charAt(0).toUpperCase() + cu.largo.slice(1)) + "</span>" : "") + "</p>" : "") +
        // (Edgar, 13/12: solo lo que hace; si vence o no ya lo dice su espacio, «∞» o los días)
        '<p class="dd-que">' + esc(o.texto || "") + "</p>" +
        // (tanda C) lo que copia el espejo puesto, hasta cuándo no se saca el Gato negro y el Libro de magia guardado
        (/^bt_espejo_/.test(o.efecto) && !o.fuera ? '<p class="dd-copia">' + (o.copia ? "Copia: <b>" + esc(o.copia.nombre) + "</b>"
          : "No copia nada: al lado no hay un potenciador de botín o de cocina") + "</p>" : "") +
        (fijo ? '<p class="dd-mesas">No se puede sacar ni vender hasta el ' + drpDiaSig(o.fijo_hasta) + ".</p>" : "") +
        // (Edgar, 16/12) la Foto de equipo y el Control de consola valen el día que se ponen; puestos, ya no se sacan
        (o.un_dia ? '<p class="dd-mesas">' + esc(drpUnDiaNota(o)) + "</p>" : "") +
        (o.usable && o.efecto === "bt_libro_magia" && o.fuera ? '<p class="dd-mesas">Ponlo en un espacio de potenciador para usarlo.</p>' : "") +
        // (con mesas propias abiertas lo puesto no se cambia: Edgar 13/12)
        (o.movible && drpMesasAbiertas() > 0 ? '<p class="dd-mesas">Con mesas abiertas no se ponen ni se sacan potenciadores: termina tus mesas para cambiarlo.</p>' : "") +
        "</div>" +
        (o.movible ? '<span class="drp-acciones">' +
          (o.usable ? '<button type="button" class="b2" data-dusar="' + esc(o.id) + '"' + (DRP.ocupada || (o.efecto === "bt_libro_magia" && o.fuera) ? " disabled" : "") +
            "><b>Usar</b> <small>en un ingrediente</small></button>" : "") +
          '<button type="button" class="b3" data-dbolso="' + esc(o.id) + '" data-dentro="' + (o.fuera ? "1" : "0") + '"' +
          (DRP.ocupada || drpMesasAbiertas() > 0 || fijo ? " disabled" : "") +
          "><b>" + (o.fuera ? "Poner en su espacio" : "Guardar en la mochila") + "</b></button>" +
          // (Parte 9: se vende a la mitad de lo que cuesta; puesto y con mesas abiertas, no)
          (Number(o.venta) > 0 ? '<button type="button" class="b3" data-dvobj="' + esc(o.id) + '"' + (DRP.ocupada || fijo || (!o.fuera && drpMesasAbiertas() > 0) ? " disabled" : "") +
            "><b>Vender</b> <small>por " + esc(tokTxt(Number(o.venta))) + "</small></button>" : "") + "</span>" : "") + "</div>";
    }
  }
  if (DRP.sel && /^trq:/.test(DRP.sel) && typeof trqDetalleHtml === "function") {   // (21/12) la reservada para un cambio
    var td = trqDetalleHtml(DRP.sel.slice(4)); if (td) return td;
  }
  if (!g) return '<div class="drp-det vacio"><p><b>Toca un espacio</b> para ver qué es la carta y venderla, abrirla, pegarla en tu libro o activarla.</p></div>';
  var c = g.carta, n = g.ids.length, r = DRP_RAREZA[c.rareza] ? c.rareza : "comun", a = DRP_ACABADO[c.acabado] ? c.acabado : "";
  var nom = c.tipo === "receta" ? "Página: " + String(c.nombre || "").replace(/^Receta:\s*/, "") : c.nombre;
  var chips = (c.tipo !== "pack" && c.tipo !== "ficha" ? '<span class="dd-r r-' + r + '">' + DRP_RAREZA[r] + "</span>" : "") + (a ? '<span class="dd-a a-' + a + '">' + DRP_ACABADO[a] + "</span>" : "") +
    (DRP_ZONA[c.zona] ? '<span class="dd-z">' + esc(DRP_ZONA[c.zona]) + "</span>" : "");
  // (la carta grande al lado de la grilla; en la franja de la Fire, su dibujo en el cuadrito de la mochila)
  var ficha = '<span class="drp-ranura dd-ficha r-' + r + (a ? " a-" + a : "") + " t-" + esc(c.tipo || "ingrediente") + (c.zona ? " z-" + esc(c.zona) : "") + '" aria-hidden="true">' +
    drpRanuraArte(c) + (n > 1 ? '<span class="dr-cant">×' + n + "</span>" : "") + "</span>";
  return '<div class="drp-det" aria-live="polite">' + DRP_DET_CERRAR + drpCarta(c, { n: n }) + ficha + '<div class="dd-txt"><h3>' + esc(nom) + "</h3>" + (chips ? '<p class="dd-chips">' + chips + "</p>" : "") +
    '<p class="dd-que">' + esc(drpQueHace(c)) + "</p></div>" + drpAccionesHtml(g) + "</div>";
}
function drpMochilaHtml() {
  var cartas = DRP.est.cartas || [], inf = drpMochilaInfo(), cuenta = {};
  if (!DRP_FILTROS.some(function (x) { return x.id === DRP.filtro; })) DRP.filtro = "todo";
  var f = DRP.filtro;
  DRP_FILTROS.forEach(function (x) { cuenta[x.id] = cartas.filter(function (c) { return drpDeFiltro(c, x.id); }).length; });
  var guard = drpGuardados(), esperan = drpEsperan();
  cuenta.todo += guard.reduce(function (n, g) { return n + g.ids.length; }, 0) + esperan.length;
  var grupos = drpGrupos(cartas.filter(function (c) { return drpDeFiltro(c, f); }));
  if (f === "todo") grupos.sort(function (a, b) { return DRP_TIPOS.indexOf(a.carta.tipo) - DRP_TIPOS.indexOf(b.carta.tipo); });
  var esObj = !!DRP.sel && /^(obj|esp|trq):/.test(DRP.sel);
  if (DRP.sel && !esObj && !grupos.some(function (g) { return g.clave === DRP.sel; })) DRP.sel = null;
  var gsel = DRP.sel && !esObj ? grupos.find(function (g) { return g.clave === DRP.sel; }) : null;
  var vacio = { ingredientes: "Todavía no tienes ingredientes: tus mesas cobradas los sueltan.", recetas: "Las páginas salen en el botín de las mesas (1 de cada " + drpUnoDe("pagina", 14) + ") y en el Chef pack.",
                platos: "Cocina una receta de tu libro y el plato aparece aquí.", packs: "Los packs salen en 1 de cada " + drpUnoDe("pack", 20) + " botines y en la expendedora." }[f];
  var grilla = f === "todo" || grupos.length
    ? '<div class="drp-ranuras">' + grupos.map(drpRanura).join("") + (typeof trqRanuras === "function" ? trqRanuras(f) : "") +
      (f === "todo" ? guard.map(drpGuardadoRanura).join("") + esperan.map(drpEsperaRanura).join("") + drpRanurasMas(inf) : "") + "</div>"
    : '<p class="drp-vacio">' + esc(vacio) + "</p>";
  return (typeof trqMochilaHtml === "function" ? trqMochilaHtml() : "") +   // (21/12: los cambios con las compañeras)
    '<div class="drp-mo-cab">' + drpCapacidadHtml(inf) + drpBolsoHtml() + "</div>" +
    '<div class="drp-filtros" role="group" aria-label="Qué cartas ver">' + DRP_FILTROS.map(function (x) {
      return '<button type="button" data-dfiltro="' + x.id + '" aria-pressed="' + (f === x.id) + '">' + x.txt + " <span>" + cuenta[x.id] + "</span></button>";
    }).join("") + "</div>" +
    '<div class="drp-mo"><div class="drp-mo-grilla">' + grilla + "</div>" + drpDetalleHtml(gsel) + "</div>";
}
// El libro: lo que tiene de cada receta (las normales, las premium y, si falta, el neón)
function drpCuenta() {
  var normal = {}, neon = 0;
  ((DRP.est && DRP.est.cartas) || []).forEach(function (c) {
    if (c.tipo !== "ingrediente") return;
    if (c.acabado === "neon") { neon++; return; }
    if (c.acabado === "especial") return;
    var k = c.base || c.item; normal[k] = (normal[k] || 0) + 1;
  });
  return { normal: normal, neon: neon };
}
function drpRecetaEstado(r, cu) {
  var neon = cu.neon, filas = [], ok = true;
  (r.ingredientes || []).forEach(function (x) {
    var n = Number(x.n) || 1, tiene = Math.min(n, cu.normal[x.item] || 0), falta = n - tiene, conNeon = Math.min(falta, neon);
    neon -= conNeon; if (falta - conNeon > 0) ok = false;
    filas.push({ x: x, n: n, tiene: tiene, neon: conNeon, falta: falta - conNeon });
  });
  return { filas: filas, ok: ok };
}
// El Libro de recetas es un recetario de verdad, en pixel art (Edgar, 9/12: «el libro no parece un libro»): el libro
// abierto está dibujado (assets/drops/libro.png, 190 × 120, agrandado sin suavizar) y el texto va encima. Las primeras
// páginas son el índice (con más de 16 recetas, el índice ocupa más de una hoja); después, dos páginas por receta: a la
// izquierda el plato, a la derecha lo que lleva. Las hojas se pasan con las esquinas de abajo (o deslizando, o con las
// flechas del teclado) y se dan vuelta como una hoja de verdad; la cinta «Índice» vuelve al principio. El buscador
// encuentra por nombre o ingrediente, solo entre las recetas que ya tiene.
// Los platos del libro, cada uno con su dibujo en pixel art (assets/drops/plato-<id>.png y su versión dorada): los 16
// genéricos y, desde la Parte 6 (Edgar, 13/12), los 31 platos del menú, que también se ven en la fila de comida de la máquina
var DRP_PLATOS_PX = ["ramen-shoyu", "ramen-miso", "yakisoba", "onigiri", "maki-roll", "oyakodon", "katsudon", "gyozas", "karaage", "ebi-tempura",
                     "okonomiyaki", "taiyaki", "dango", "mochi-fresa", "matcha-latte", "purin",
                     "ramen-hokage", "ramen-tonkotsu", "ramen-kakashi", "ramen-kisame", "ramen-chilly", "ramen-teuchi", "ramen-sanji", "ramen-luffy", "ramen-rengoku",
                     "pollo-saiyan", "pollo-kobayashi", "pollo-kyojuro", "imo-mochi", "asuka-corn-dog", "amaterasu", "kyubi", "tteokbokki",
                     "gompachiroll", "all-blue-roll", "roll-agatsuma", "tokyo-tiramisu", "fruit-sandu", "dorayaki", "japan-cake", "mochi",
                     "limonada-rosa", "jugo-natural", "bubble-tea", "milk-tea", "te-verde", "jugo-sakura"];
// La llamita de «Se quema» (pixel art, en el color del texto)
var DRP_LLAMA = '<svg class="db-llama" viewBox="0 0 8 10" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="M4 0h1v1h1v2h1v1h1v4H7v1H6v1H2V9H1V8H0V5h1V4h1v1h1V2h1z"/></svg>';
function drpNorm(t) { return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
// El dibujo del plato (si ya lo tiene) o, si no, la foto o el ícono de siempre. cls: la clase de la imagen; acabado: «dorado»
function drpPlatoImg(r, cls, acabado) {
  if (r && DRP_PLATOS_PX.indexOf(r.id) >= 0) {
    return '<img class="' + (cls || "db-plato-px") + '" src="assets/drops/plato-' + esc(r.id) + (acabado === "dorado" ? "-dorado" : "") + '.png" alt="" draggable="false" decoding="async">';
  }
  return drpFotoPlato(r && r.dish_id) || drpSvg("plato");
}
// El dibujo de un plato del menú (por su dish_id) si una receta del libro es ese plato y tiene dibujo; si no, "".
// Lo usa la fila de comida de la máquina (shibuFoto): sin drops (o antes de que lleguen), queda la foto del menú
function drpPlatoPx(dishId) {
  var r = dishId ? ((DRP.est && DRP.est.recetas) || []).find(function (x) { return x.dish_id === dishId && DRP_PLATOS_PX.indexOf(x.id) >= 0; }) : null;
  return r ? '<img class="px-plato" src="assets/drops/plato-' + esc(r.id) + '.png" alt="" draggable="false" decoding="async">' : "";
}
function drpLibroLista() {
  var rs = (DRP.est && DRP.est.recetas) || [], q = drpNorm(DRP.libroQ || "").trim(), out = [];
  rs.forEach(function (r, i) {
    if (!q) { out.push(i); return; }
    if (!r.tiene) return;
    var txt = drpNorm(r.nombre + " " + (r.ingredientes || []).map(function (x) { return x.nombre; }).join(" "));
    if (txt.indexOf(q) >= 0) out.push(i);
  });
  return out;
}
// Cuántas hojas (de dos páginas) ocupa el índice: la página 1 lleva el título, la cuenta y 7 recetas; las demás, 9.
// Hasta 16 recetas cabe en una hoja, como antes; con más sigue en la hoja siguiente (Parte 6: 47 recetas, 3 hojas)
function drpLibroK() {
  var n = ((DRP.est && DRP.est.recetas) || []).length;
  return n <= 16 ? 1 : 1 + Math.ceil((n - 16) / 18);
}
// El orden de las hojas al pasarlas: las del índice (-1, -2… -K) y después las recetas (0, 1, 2…)
function drpLibroPos(i) { return i < 0 ? -i - 1 : drpLibroK() + i; }
// Dónde termina cada página del índice: las recetas de la página p son las de corte[p - 1] a corte[p]
function drpLibroCortes() {
  var n = ((DRP.est && DRP.est.recetas) || []).length, K = drpLibroK(), c = [0];
  if (K === 1) return [0, Math.min(n, Math.max(4, Math.ceil(n / 2) - 1)), n];
  for (var p = 1; p <= 2 * K; p++) c.push(Math.min(n, 7 + 9 * (p - 1)));
  return c;
}
// En qué hoja del índice está la receta k (-1, -2…)
function drpLibroHojaDe(k) {
  var c = drpLibroCortes();
  for (var p = 1; p < c.length; p++) if (k < c[p]) return -Math.ceil(p / 2);
  return -1;
}
// Las dos páginas de una hoja del índice (i = -1, -2…): en la primera, el título y cuántas tiene; la lista con su número de página
function drpLibroIndiceHojas(i) {
  var rs = (DRP.est && DRP.est.recetas) || [], lista = drpLibroLista(), tiene = rs.filter(function (r) { return r.tiene; }).length;
  var K = drpLibroK(), j = Math.min(K, Math.max(1, -(i || -1))), c = drpLibroCortes(), a = 2 * j - 1, b = 2 * j;
  var fila = function (r, k) {
    return '<li><button type="button" data-dlibro="i:' + k + '" class="' + (r.tiene ? "" : "falta") + (lista.indexOf(k) < 0 ? " fuera" : "") + '">' +
      '<span class="db-i-nom">' + (r.tiene ? esc(r.nombre) : "???") + "</span>" +
      (r.tiene ? '<span class="db-i-nv" title="Nivel ' + drpNivel(r) + '">Nv ' + drpNivel(r) + "</span>" : "") +
      '<span class="db-i-pag">' + (2 * K + 2 * k + 1) + "</span></button></li>";
  };
  var filas = function (p) { return rs.slice(c[p - 1], c[p]).map(function (r, k) { return fila(r, k + c[p - 1]); }).join(""); };
  return ['<section class="db-hoja izq db-ind" aria-label="Página ' + a + ': índice">' +
      (a === 1 ? '<h3 class="db-tit">Recetario</h3><p class="db-cuenta">' + tiene + " de " + rs.length + " recetas</p>" : "") +
      "<ol>" + filas(a) + '</ol><span class="db-num">' + a + "</span></section>",
    '<section class="db-hoja der db-ind" aria-label="Página ' + b + ': índice"><ol>' + filas(b) + '</ol><span class="db-num">' + b + "</span></section>"];
}
// El nivel de la receta (Parte 7, Edgar 13/12): del 1 (al pegar la página) al 5; sube 1 cada vez que el plato sale bien o con
// una página repetida. Cada nivel suma 1 % de que salga y, si es un plato de la carta, 10 % de sus puntos de botín al venderlo
function drpNivel(r) { return Math.max(1, Math.min(5, Number(r && r.nivel) || 1)); }
function drpRayas(n, cls) {
  var h = ""; for (var i = 1; i <= 5; i++) h += "<i" + (i <= n ? ' class="si"' : "") + "></i>";
  return '<span class="' + (cls || "db-rayas") + '" aria-hidden="true">' + h + "</span>";
}
function drpNivelHtml(r) {
  var n = drpNivel(r);
  return '<p class="db-nivel" title="Sube 1 nivel cada vez que te sale bien o con una página repetida, hasta el 5. Cada nivel suma 1 % de que salga' +
    (r.dish_id ? " y 10 % de los puntos de botín de este plato cuando lo vendes" : "") + '.">' + drpRayas(n) + "<b>Nivel " + n + "</b>" +
    (r.dish_id ? "<span>· +" + n * 10 + " % de botín</span>" : "") + "</p>";
}
// Las dos páginas de una receta (i ≥ 0) o de una hoja del índice (i = -1, -2…)
function drpLibroHojas(i) {
  var rs = (DRP.est && DRP.est.recetas) || [];
  if (i < 0 || !rs.length) return drpLibroIndiceHojas(i < 0 ? i : -1);
  var r = rs[Math.min(rs.length - 1, i)], n1 = 2 * drpLibroK() + 2 * i + 1, n2 = n1 + 1;
  if (!r.tiene) {
    return ['<section class="db-hoja izq falta" aria-label="Página ' + n1 + ': por descubrir"><div class="db-misterio" aria-hidden="true">?</div><h3>???</h3>' +
        '<p class="db-vale">Página por descubrir</p><span class="db-num">' + n1 + "</span></section>",
      '<section class="db-hoja der falta" aria-label="Página ' + n2 + '"><h4>¿Dónde está?</h4><p>Sale en el botín de las mesas (1 de cada ' + drpUnoDe("pagina", 14) + ') o en el Chef pack de la expendedora.</p>' +
        '<span class="db-num">' + n2 + "</span></section>"];
  }
  var est = drpRecetaEstado(r, drpCuenta()), faltan = est.filas.reduce(function (t, f) { return t + f.falta; }, 0);
  // Cuánto se quema hoy (Edgar, 9/12) y, si todavía no le salió nunca, qué objetos de la máquina desbloquea al salirle
  var co = DRP.est.cocina, ob = DRP.est.objetos, prox = ob && ob.activo && !r.cocinadas ? (ob.proximos || []) : [];
  var pq = r.quema != null ? Number(r.quema) : co ? Number(co.quema) : null;
  var quema = pq != null ? '<p class="db-quema" title="Baja con el nivel del plato, tu nivel, la Sartén de chef (en la máquina) y el Gato de la suerte o el Olfato de chef puestos en tus espacios de potenciador">' +
      DRP_LLAMA + "Se quema el " + (pq || 0) + " %</p>" : "";
  var desb = prox.length ? '<p class="db-desb">' + prox.map(function (o) { return typeof vmObjIcono === "function" ? vmObjIcono(o.id, o.icono, "db-obj") : ""; }).join("") +
      "<span>Si te sale, desbloquea " + esc(prox.map(function (o) { return o.nombre; }).join(" y ")) + "</span></p>" : "";
  return ['<section class="db-hoja izq" aria-label="Página ' + n1 + ": " + esc(r.nombre) + '"><div class="db-plato">' + drpPlatoImg(r) + "</div><h3>" + esc(r.nombre) + "</h3>" + drpNivelHtml(r) +
      '<p class="db-vale">El plato vale ' + tokTxt(Number(r.valor) || 0) + "</p>" +
      (r.cocinadas || r.quemadas ? '<p class="db-veces">' + (r.cocinadas ? "Cocinado " + shibuS(r.cocinadas, "vez", "veces") : "") +
        (r.quemadas ? (r.cocinadas ? " · " : "") + shibuS(r.quemadas, "quemado", "quemados") : "") + "</p>" : "") + quema + desb +
      '<span class="db-num">' + n1 + "</span></section>",
    // (con 5 o más ingredientes, las filas se achican para que los botones quepan en la hoja: Parte 6, el Hokage lleva 6)
    '<section class="db-hoja der' + (est.filas.length >= 6 ? " n6" : est.filas.length === 5 ? " n5" : "") + '" aria-label="Página ' + n2 + ': lo que lleva"><h4>Lo que lleva</h4><ul>' + est.filas.map(function (f) {
      return "<li>" + (drpPixel(f.x.item) ? drpPixel(f.x.item).replace('class="dc-px"', 'class="db-ing"') : '<span class="db-ing"></span>') +
        '<span class="db-nom">' + esc(f.x.nombre) + (f.n > 1 ? " ×" + f.n : "") + "</span>" +
        (f.falta > 0 ? '<span class="no">Falta' + (f.falta > 1 ? " " + f.falta : "") + "</span>" : f.neon > 0 ? '<span class="neon">Neón</span>' : '<span class="ok">✓</span>') + "</li>";
    }).join("") + "</ul>" +
    '<div class="dl-bot"><button type="button" data-dcocinar="' + esc(r.id) + '"' + (est.ok && !DRP.ocupada ? "" : " disabled") + ">" + (est.ok ? "Cocinar" : "Faltan " + faltan) + "</button>" +
      // (en la tablet chica dice solo «Olfato», para que los dos botones vayan en una línea)
      '<button type="button" class="olfato" data-dmarcar="' + esc(r.id) + '" aria-pressed="' + !!r.marcada + '"><span class="db-largo">' + (r.marcada ? "Marcada para el" : "Marcar para el") +
        "</span>Olfato</button></div>" +
    '<span class="db-num">' + n2 + "</span></section>"];
}
// Adónde llevan las esquinas: primero las hojas del índice; después, las recetas (solo las del buscador, si busca)
function drpLibroVecinas() {
  var lista = drpLibroLista(), i = DRP.libroI == null ? -1 : DRP.libroI, K = drpLibroK();
  if (i < 0) return { prev: i < -1 ? i + 1 : null, next: i > -K ? i - 1 : (lista.length ? lista[0] : null) };
  var ant = lista.filter(function (k) { return k < i; }).pop(), sig = lista.filter(function (k) { return k > i; })[0];
  return { prev: ant == null ? -K : ant, next: sig == null ? null : sig };
}
function drpLibroHtml() {
  var rs = DRP.est.recetas || [];
  if (DRP.libroI == null || DRP.libroI >= rs.length || DRP.libroI < -drpLibroK()) DRP.libroI = -1;   // el libro abre en el índice
  var lista = drpLibroLista(), q = DRP.libroQ || "", v = drpLibroVecinas(), h = drpLibroHojas(DRP.libroI);
  return '<div class="drp-book">' +
    '<div class="db-barra"><label class="db-buscar"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M13 13l4.5 4.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>' +
      '<input id="drpLibroBuscar" type="search" autocomplete="off" placeholder="Buscar receta o ingrediente" aria-label="Buscar receta o ingrediente" value="' + esc(q) + '"></label>' +
      '<button type="button" class="db-ayuda" data-dlibroayuda="1">¿Cómo funciona?</button>' +
      '<span class="db-res" id="drpLibroRes" aria-live="polite">' + (q ? (lista.length ? shibuS(lista.length, "receta", "recetas") : "Ninguna receta tuya con «" + esc(q) + "»") : "") + "</span></div>" +
    '<div class="db-libro">' +
      '<button type="button" class="db-marca" data-dlibro="indice" aria-label="Ir al índice"' + (DRP.libroI < 0 ? ' aria-current="true"' : "") + ">Índice</button>" +
      '<div class="db-abierto" id="drpLibroPag" tabindex="0" aria-roledescription="libro">' + h[0] + h[1] + "</div>" +
      '<button type="button" class="db-esq izq" data-dlibro="prev" aria-label="Página anterior"' + (v.prev == null ? " disabled" : "") + ">‹</button>" +
      '<button type="button" class="db-esq der" data-dlibro="next" aria-label="Página siguiente"' + (v.next == null ? " disabled" : "") + ">›</button></div>" +
    "</div>";
}
// Cómo funciona el libro (Edgar, 14/12: el texto ya no va debajo del libro, así entra sin bajar; sale al tocar «¿Cómo funciona?»)
function drpLibroAyuda() {
  var olfato = !!(DRP.est && DRP.est.efectos && DRP.est.efectos.olfato);
  drpDlg("Cómo funciona el libro", "", '<p class="dd-texto">El plato vale el doble de lo que valen sus ingredientes al venderlos. Un ingrediente raro o legendario sirve en lugar del normal y sube el valor; con uno dorado, el plato vale el triple; el neón tapa cualquier ingrediente.</p>' +
    '<p class="dd-texto">Cada vez que te sale bien (o con una página repetida), la receta sube 1 nivel, hasta el 5: +1 % de que salga y, en los platos de la carta, +10 % de su botín al venderlo.</p>' +
    '<p class="dd-texto">' + (olfato ? "Tu Olfato de chef está activo: los ingredientes de la receta marcada salen más." : "Con el Olfato de chef puesto en un espacio de potenciador, los ingredientes de la receta marcada salen más.") + "</p>",
    [{ txt: "Listo", si: true }]);
}
// Pasar la hoja: «prev», «next», «indice» o «i:<n>» (desde el índice)
function drpLibroIr(que) {
  var actual = DRP.libroI == null ? -1 : DRP.libroI, v = drpLibroVecinas(), nuevo;
  if (que === "prev") nuevo = v.prev;
  else if (que === "next") nuevo = v.next;
  else if (que === "indice") nuevo = -1;
  else nuevo = Number(String(que).replace("i:", ""));
  if (nuevo == null || !isFinite(nuevo) || nuevo === actual) return;
  DRP.libroI = nuevo;
  drpLibroPinta(drpLibroPos(nuevo) > drpLibroPos(actual) ? "der" : "izq");
}
// La hoja que se da vuelta: hacia adelante, la de la derecha se levanta y cae a la izquierda (al revés para volver).
// Mientras gira, debajo ya está la página nueva del otro lado; al final se pinta todo de nuevo.
function drpLibroPinta(dir) {
  var box = document.getElementById("drpLibroPag"); if (!box) return;
  var h = drpLibroHojas(DRP.libroI), v = drpLibroVecinas(), libro = box.parentNode;
  var bs = libro.querySelectorAll(".db-esq");
  if (bs[0]) bs[0].disabled = v.prev == null; if (bs[1]) bs[1].disabled = v.next == null;
  var marca = libro.querySelector(".db-marca"); if (marca) { if (DRP.libroI < 0) marca.setAttribute("aria-current", "true"); else marca.removeAttribute("aria-current"); }
  var quieto = !dir || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) || (window.matchMedia && matchMedia("(max-width: 460px)").matches);
  var izqV = box.querySelector(".db-hoja.izq"), derV = box.querySelector(".db-hoja.der");
  clearTimeout(drpLibroPinta.t);
  if (quieto || !izqV || !derV) { box.innerHTML = h[0] + h[1]; return; }
  var hoja = document.createElement("div");
  hoja.className = "db-vuelta " + dir;
  hoja.setAttribute("aria-hidden", "true");
  if (dir === "der") {
    hoja.innerHTML = '<div class="db-cara frente">' + derV.outerHTML + '</div><div class="db-cara dorso">' + h[0] + "</div>";
    box.innerHTML = izqV.outerHTML + h[1];
  } else {
    hoja.innerHTML = '<div class="db-cara frente">' + izqV.outerHTML + '</div><div class="db-cara dorso">' + h[1] + "</div>";
    box.innerHTML = h[0] + derV.outerHTML;
  }
  box.appendChild(hoja);
  drpLibroPinta.t = setTimeout(function () { box.innerHTML = h[0] + h[1]; }, 560);
}
document.addEventListener("input", function (ev) {
  if (!ev.target || ev.target.id !== "drpLibroBuscar") return;
  DRP.libroQ = ev.target.value;
  var lista = drpLibroLista(), res = document.getElementById("drpLibroRes");
  if (res) res.textContent = DRP.libroQ ? (lista.length ? shibuS(lista.length, "receta", "recetas") : "Ninguna receta tuya con «" + DRP.libroQ + "»") : "";
  if (lista.length && DRP.libroI >= 0 && lista.indexOf(DRP.libroI) < 0) DRP.libroI = lista[0];
  // En el índice: si en esta hoja no hay ninguna de las que encontró, va a la hoja de la primera
  else if (lista.length && DRP.libroQ && DRP.libroI < 0 && !lista.some(function (k) { return drpLibroHojaDe(k) === DRP.libroI; })) DRP.libroI = drpLibroHojaDe(lista[0]);
  drpLibroPinta("");
});
document.addEventListener("keydown", function (ev) {
  if (!ev.target || !ev.target.closest || !ev.target.closest(".drp-book") || ev.target.id === "drpLibroBuscar") return;
  if (ev.key === "ArrowLeft") { ev.preventDefault(); drpLibroIr("prev"); }
  if (ev.key === "ArrowRight") { ev.preventDefault(); drpLibroIr("next"); }
});
// Deslizar el libro con el dedo también pasa las hojas
(function () {
  var x0 = null, y0 = 0;
  document.addEventListener("pointerdown", function (ev) {
    if (ev.target.closest && ev.target.closest("#drpLibroPag") && !ev.target.closest("button")) { x0 = ev.clientX; y0 = ev.clientY; } else x0 = null;
  });
  document.addEventListener("pointerup", function (ev) {
    if (x0 == null) return;
    var dx = ev.clientX - x0, dy = ev.clientY - y0; x0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) drpLibroIr(dx < 0 ? "next" : "prev");
  });
})();

// ---- Lo que hace la maid
function drpGrupoSel() {
  if (!DRP.sel || !DRP.est) return null;
  var gs = drpGrupos((DRP.est.cartas || []).filter(function (c) { return drpDeFiltro(c, DRP.filtro); }));
  return gs.find(function (g) { return g.clave === DRP.sel; }) || null;
}
function drpQuien(quien) { if (!U || U.id !== quien) throw { otraMaid: true }; }
function drpFalla(err) {
  if (err && err.otraMaid) return;
  notice(errMsg(err) || "No se pudo", "err");
}
// Después de algo que mueve puntos, la chapita y la expendedora se ponen al día
function drpPuntos(p) {
  if (p == null || !SHIBU.est) return;
  SHIBU.est.puntos = p; if (typeof shibuChip === "function") shibuChip();
  if (DRP.est) DRP.est.puntos = p;
}
function drpMoneda(el, txt) {
  if (!el || !el.getBoundingClientRect) return;
  var r = el.getBoundingClientRect(), m = document.createElement("span");
  m.className = "drp-moneda"; m.textContent = txt;
  m.style.left = (r.left + r.width / 2) + "px"; m.style.top = (r.top + 10) + "px";
  var host = document.querySelector("dialog[open]") || document.body; host.appendChild(m);
  setTimeout(function () { m.remove(); }, 1200);
}
function drpVender(id, el) {
  if (!U || DRP.ocupada || !id) return Promise.resolve();
  var quien = U.id;
  DRP.ocupada = true;
  if (el) el.classList.add("vendiendo");
  return rpc("drp_vender", { p_carta: Number(id) }).then(function (r) {
    drpQuien(quien);
    drpMoneda(el, r.ganados > 0 ? "+" + tokTxt(r.ganados) : "+" + r.tercios + "/3 guardado");
    SON.tocar("cobro");
    drpPuntos(r.puntos);
    if (r.cerrada) toast("Semana cerrada: vendiste tus " + tokTxt(Math.round((r.tope || 45) / 3)) + ". Vuelve el lunes.");
    DRP.sel = null;
  }).catch(drpFalla).then(function () {
    DRP.ocupada = false;
    if (U && U.id === quien) return drpPide(true);
  });
}
function drpAbrir(id) {
  if (!U || DRP.ocupada) return;
  var quien = U.id;
  DRP.ocupada = true;
  rpc("drp_abrir", { p_carta: Number(id) }).then(function (r) {
    drpQuien(quien);
    var pk = ((DRP.est && DRP.est.cartas) || []).find(function (x) { return x.id === Number(id); });
    DRP.pack = { r: r, vistas: 0, fase: "pack", item: pk && pk.item };
    DRP.sel = null;
    drpDlgPack();
    SON.tocar("mision");
  }).catch(drpFalla).then(function () { DRP.ocupada = false; if (U && U.id === quien) drpPide(true); });
}
// Jugar con una ficha (Parte 4): se cierra Mi perfil, se abre su juego gratis y, al cerrar el juego, se vuelve a la mochila
// De una pila de fichas iguales se juega primero la negra que ya empezó
function drpFichaDe(g) {
  var cs = ((DRP.est && DRP.est.cartas) || []).filter(function (x) { return g.ids.indexOf(x.id) >= 0; });
  cs.sort(function (a, b) { return drpFichaManos(b) - drpFichaManos(a); });
  return cs[0] || g.carta;
}
function drpJugarFicha(c, id) {
  if (!U || DRP.ocupada || !c || !DRP_FICHA[c.item] || typeof abrirJuegos !== "function") return;
  if (drpJuegosBloqueados()) return;
  DRP.sel = null;
  if ($("perfilDlg").open) $("perfilDlg").close();
  abrirJuegos({ carta: Number(id), item: c.item, juego: DRP_FICHA[c.item].juego, nombre: c.nombre, manos: drpFichaManos(c) });
}
function drpActivar(id) {
  if (!U || DRP.ocupada) return;
  var quien = U.id;
  DRP.ocupada = true;
  rpc("drp_activar", { p_carta: Number(id) }).then(function (r) {
    drpQuien(quien);
    DRP.sel = null;
    if (r.subio) {
      var rr = r.receta || {}, n = Math.max(1, Math.min(5, Number(r.nivel) || 2));
      SON.tocar("logro");
      drpDlg("¡Subió de nivel!", "Tu receta " + (rr.nombre || "") + " pasó al nivel " + n + (n >= 5 ? ", el máximo." : "."),
        '<div class="drp-cartas">' + drpCarta({ tipo: "receta", nombre: rr.nombre, rareza: "poco", en_libro: true, linea: "Nivel " + n }, {}) + "</div>" +
        '<p class="dd-nivel">' + drpRayas(n, "db-rayas dd-rayas") + "<b>Nivel " + n + "</b><span>+" + n + " % de que salga" +
          (rr.dish_id ? " · +" + n * 10 + " % de botín al venderlo" : "") + "</span></p>",
        [{ txt: "Ver el libro", si: true, accion: "libro" }, { txt: "Listo" }]);
    } else if (r.libro) {
      drpDlg("¡Página nueva!", "La receta " + ((r.receta || {}).nombre || "") + " pasó a tu libro (" + r.paginas + " de " + r.total + ").",
        '<div class="drp-cartas">' + drpCarta({ tipo: "receta", nombre: (r.receta || {}).nombre, rareza: "poco", en_libro: true, linea: "En tu libro · nivel 1" }, {}) + "</div>",
        [{ txt: "Ver el libro", si: true, accion: "libro" }, { txt: "Listo" }]);
    } else if (r.carta) {
      SON.tocar("drop", { rareza: "leg" });
      drpDlg("¡Se volvió legendario!", "Tu especial se transformó en " + r.carta.nombre + ".", '<div class="drp-cartas">' + drpCarta(r.carta, { extra: " ultima" }) + "</div>", [{ txt: "Listo", si: true }]);
    }
  }).catch(drpFalla).then(function () { DRP.ocupada = false; if (U && U.id === quien) drpPide(true); });
}
function drpCocinar(receta) {
  if (!U || DRP.ocupada) return;
  var quien = U.id;
  DRP.ocupada = true;
  if ($("perfilDlg").open && HUB.tab === "libro") shibuHubPanel(true);
  rpc("drp_cocinar", { p_receta: receta }).then(function (r) {
    drpQuien(quien);
    var rec = r.receta || {}, pq = Math.max(0, Math.min(100, Math.round(Number(r.quema) || 0)));
    // Primero la ruleta (Edgar, 9/12); al frenar, lo que salió
    drpRuleta(rec, pq, !!r.quemado, function () {
      if (!U || U.id !== quien) return;
      if (r.quemado) drpRuletaQuemado(rec, pq, r.salvo); else drpRuletaListo(r, quien);
    }, Number(r.quemado ? r.nivel : r.nivel_antes) || null, Number(r.dado_pan) > 0 ? "Dado de pan +" + r.dado_pan + " %" : "");
    // La misión «Cocina 1 receta» ya se revisó en la base: la celebración sale en la próxima revisión
    if (typeof shibuPronto === "function") shibuPronto();
  }).catch(drpFalla).then(function () { DRP.ocupada = false; if (U && U.id === quien) drpPide(true); });
}
// ---- La ruleta de cocinar (Edgar, 9/12): las dos chances juntas en un círculo (verde: sale; rojo: se quema) y una aguja
// que da una vuelta entera y frena en lo que ya decidió la base. Tics mientras gira; si sale, el «¡ding!» del horno y la
// ventana del plato; si se quema, el chisporroteo, el plato quemado y Shibu riéndose. Sin la explicación larga.
var DRP_RULETA_MS = 2400;
function drpQuieto() { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
// Edgar eligió el «Reloj del horno» (diseño 3 de 6, 9/12): un timer de cocina de metal con sus rayitas; la banda dorada es
// lo que sale y la de fuego lo que se quema; la perilla azul gira como un timer y su flecha marca el resultado
function drpArcoAnillo(r0, r1, a0, a1) {
  var P = function (r, a) { var t = a * Math.PI / 180; return (100 + r * Math.sin(t)).toFixed(2) + " " + (100 - r * Math.cos(t)).toFixed(2); }, g = a1 - a0 > 180 ? 1 : 0;
  return "M" + P(r1, a0) + " A" + r1 + " " + r1 + " 0 " + g + " 1 " + P(r1, a1) + " L" + P(r0, a1) + " A" + r0 + " " + r0 + " 0 " + g + " 0 " + P(r0, a0) + " Z";
}
function drpRuletaHtml(rec, pq) {
  var ps = 100 - pq, S = ps * 3.6, rayas = "";
  for (var i = 0; i < 60; i++) {
    var l = i % 5 ? 4 : 9, t = i * 6 * Math.PI / 180, sn = Math.sin(t), cs = Math.cos(t);
    rayas += '<line x1="' + (100 + 83 * sn).toFixed(2) + '" y1="' + (100 - 83 * cs).toFixed(2) + '" x2="' + (100 + (83 - l) * sn).toFixed(2) + '" y2="' + (100 - (83 - l) * cs).toFixed(2) +
      '" stroke-width="' + (i % 5 ? 1.2 : 2.2) + '"/>';
  }
  var banda = ps >= 100 ? '<circle class="ok" cx="100" cy="100" r="63" fill="none" stroke="#FFC928" stroke-width="14"/>' :
    ps <= 0 ? '<circle class="mal" cx="100" cy="100" r="63" fill="none" stroke="url(#drpFuego)" stroke-width="14"/>' :
    '<path class="ok" d="' + drpArcoAnillo(56, 70, 0, S) + '" fill="#FFC928"/><path class="mal" d="' + drpArcoAnillo(56, 70, S, 360) + '" fill="url(#drpFuego)"/>';
  return '<div class="dd-ruleta-caja"><span class="dd-r-plato">' + drpPlatoImg(rec, "dd-plato-px") + "</span>" +
    '<figure class="dd-ruleta" role="img" aria-label="Sale ' + ps + ' %, se quema ' + pq + ' %"><svg viewBox="0 0 200 200" aria-hidden="true">' +
      '<defs><linearGradient id="drpMetal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F6F7FB"/><stop offset=".5" stop-color="#C9CEDA"/><stop offset="1" stop-color="#8E95A8"/></linearGradient>' +
      '<linearGradient id="drpFuego" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F38C32"/><stop offset="1" stop-color="#D9442B"/></linearGradient></defs>' +
      '<circle cx="100" cy="100" r="96" fill="url(#drpMetal)" stroke="#1B2D6B" stroke-width="3.5"/><circle cx="100" cy="100" r="86" fill="#FFF8EC" stroke="#B9BFCD" stroke-width="2"/>' +
      '<g stroke="#1B2D6B" stroke-linecap="round">' + rayas + "</g>" + banda +
      '<g class="dd-aguja"><circle cx="100" cy="100" r="44" fill="#1B2D6B"/><circle cx="100" cy="100" r="38" fill="#24398A"/>' +
        '<rect x="93" y="64" width="14" height="72" rx="7" fill="#33499B" stroke="#1B2D6B" stroke-width="2"/>' +
        '<path d="M100 28 L108 48 L92 48 Z" fill="#FFFFFF" stroke="#1B2D6B" stroke-width="2" stroke-linejoin="round"/><rect x="98" y="47" width="4" height="22" rx="2" fill="#FFFFFF"/></g>' +
      '<circle cx="100" cy="100" r="6" fill="#C9CEDA" stroke="#1B2D6B" stroke-width="2"/>' +
    '</svg><span class="dd-sello"></span></figure>' +
    '<p class="dd-leyenda"><span class="ok"><i></i>Sale ' + ps + ' %</span><span class="mal"><i></i>Se quema ' + pq + " %</span></p></div>";
}
function drpRuleta(rec, pq, quemado, fin, nivel, extra) {
  var ps = 100 - pq, T = drpQuieto() ? 0 : DRP_RULETA_MS;
  drpDlg("Cocinando " + (rec.nombre || "") + "…", (nivel ? "Nivel " + nivel + " · " : "") + (extra ? extra + " · " : "") + "¿Sale o se quema?", drpRuletaHtml(rec, pq), []);
  // Dónde frena: dentro de su color, lejos de los bordes (la base ya decidió; la ruleta solo lo muestra)
  var desde = quemado ? ps * 3.6 : 0, hasta = quemado ? 360 : ps * 3.6;
  var meta = desde + (hasta - desde) * (0.2 + Math.random() * 0.6), total = 360 + meta;
  var g = document.querySelector("#drpDlg .dd-aguja"), t0 = performance.now(), listo = false;
  function pon(th) { if (g) g.setAttribute("transform", "rotate(" + (th % 360).toFixed(2) + " 100 100)"); }
  function frena() { if (listo) return; listo = true; pon(meta); fin(); }
  if (!T) { pon(meta); setTimeout(frena, 120); return; }
  // Un tic cada 30° de vuelta: con la misma curva que la aguja (rápido al principio, frena al final)
  var tics = []; for (var a = 30; a < total; a += 30) tics.push(T / 1000 * (1 - Math.cbrt(1 - a / total)));
  SON.tocar("ruleta", { tics: tics });
  requestAnimationFrame(function paso(ahora) {
    var k = Math.min(1, Math.max(0, (ahora - t0) / T));
    pon(total * (1 - Math.pow(1 - k, 3)));
    if (k < 1 && g && g.isConnected && !listo) requestAnimationFrame(paso); else if (k >= 1) frena();
  });
  setTimeout(frena, T + 200);   // por si la pestaña no dibuja (en segundo plano), igual sale el resultado
}
// (tanda C) lo que salvaron el Extintor, la Maid Gourmet o las manoplas
function drpSalvoTxt(s) {
  var q = s.quienes || [], ext = q.find(function (x) { return x.efecto === "bt_extintor"; });
  if (ext) return "¡El Extintor salvó tus " + s.n + " ingredientes! Volvieron a tu mochila." + (ext.gastado ? " El Extintor se gastó." : " Le queda 1 uso.");
  var quien = q.map(function (x) { return x.nombre + (x.espejo ? " (copiada por un espejo)" : ""); }).filter(function (v, i, a) { return a.indexOf(v) === i; });
  return "Se " + (s.n === 1 ? "salvó 1 ingrediente" : "salvaron " + s.n + " ingredientes") + " gracias a " + quien.join(" y ") + ": volvieron a tu mochila.";
}
function drpRuletaQuemado(rec, pq, salvo) {
  var d = $("drpDlg"); if (!d) return;
  // Si mientras giraba otra ventana tomó su lugar, la ruleta vuelve a salir, ya frenada en el rojo
  if (!d.querySelector(".dd-ruleta-caja")) { drpDlg("", "", drpRuletaHtml(rec, pq), []); var g = d.querySelector(".dd-aguja"); if (g) g.setAttribute("transform", "rotate(" + (360 - pq * 1.8).toFixed(1) + " 100 100)"); }
  var caja = d.querySelector(".dd-ruleta-caja");
  SON.tocar("quemado");
  d.querySelector("h2").textContent = "¡Se quemó!";
  var sub = d.querySelector(".dd-sub");
  if (sub) sub.textContent = salvo && salvo.n > 0 ? drpSalvoTxt(salvo) : "Se gastaron los ingredientes y no salió nada. Igual cuenta para «Cocina 1 receta».";
  caja.classList.add("quemado");
  caja.querySelector(".dd-r-plato").innerHTML = '<img src="assets/drops/plato-quemado.png" alt="" draggable="false">';
  caja.querySelector(".dd-sello").textContent = "¡SE QUEMÓ!";
  caja.insertAdjacentHTML("beforeend", '<span class="dd-q-shibu" aria-hidden="true"><img src="assets/shibu/pequeno-10-gafas-riendo.webp" alt="" draggable="false"><b class="dd-jaja">¡JAJAJA!</b></span>');
  if (salvo && salvo.n > 0 && (salvo.cartas || []).length) {
    caja.insertAdjacentHTML("afterend", '<div class="dd-salvadas">' + salvo.cartas.map(function (c) {
      var rz = DRP_RAREZA[c.rareza] ? c.rareza : "comun", ac = DRP_ACABADO[c.acabado] ? c.acabado : "";
      return '<span class="drp-ranura r-' + rz + (ac ? " a-" + ac : "") + " t-ingrediente" + (c.zona ? " z-" + esc(c.zona) : "") + '" role="img" aria-label="' + esc(c.nombre) + '">' +
        drpRanuraArte(c) + "</span>";
    }).join("") + "</div>");
  }
  d.querySelector(".dd-bot").innerHTML = '<button type="button" class="si" data-dboton="0">Listo</button>';
  if (!d.open) d.showModal();
}
function drpRuletaListo(r, quien) {
  var d = $("drpDlg"), caja = d && d.querySelector(".dd-ruleta-caja");
  SON.tocar("horno");
  if (caja) {
    caja.classList.add("listo"); caja.querySelector(".dd-sello").textContent = "¡LISTO!"; d.querySelector("h2").textContent = "¡Te salió!";
    var sub = d.querySelector(".dd-sub"); if (sub) sub.textContent = "Saliendo del horno…";
  }
  setTimeout(function () {
    if (!U || U.id !== quien) return;
    var rec = r.receta || {}, nom = rec.nombre || "", art = /s$/i.test(nom) ? "las" : "el", plato = r.plato || {};
    var foto = drpPlatoImg(rec, "dd-plato-px", plato.acabado);
    var lleva = '<ul class="dd-lleva">' + (rec.ingredientes || []).map(function (x) {
      return "<li><b>" + esc(x.nombre) + (x.n > 1 ? " ×" + x.n : "") + "</b>" + (x.insumos ? " <small>· en la cocina: " + esc(x.insumos) + "</small>" : "") + "</li>";
    }).join("") + "</ul>";
    drpDlg(r.primera ? "¡Aprendiste " + art + " " + nom + "!" : "Cocinaste " + nom,
      "Tu plato vale " + tokTxt(Number(r.vale) || 0) + (plato.acabado === "dorado" ? " (dorado: el triple)" : "") + ". Véndelo o guárdalo en tu mochila.",
      '<div class="dd-receta"><span class="dd-foto">' + foto + "</span><div><b>Lo que lleva:</b>" + lleva + "</div></div>" +
      // Parte 7: cada plato que sale bien sube 1 nivel su receta (hasta el 5)
      (r.subio ? '<p class="dd-nivel">' + drpRayas(Number(r.nivel) || 1, "db-rayas dd-rayas") + "<b>¡Subió a nivel " + (Number(r.nivel) || 1) +
        (Number(r.nivel) >= 5 ? ", el máximo!" : "!") + "</b>" + (rec.dish_id ? "<span>+" + (Number(r.nivel) || 1) * 10 + " % de botín al venderlo</span>" : "") + "</p>" : "") +
      '<div class="drp-cartas">' + drpCarta(Object.assign({}, plato, { tipo: "plato", receta: rec.id, nombre: nom }), { extra: " ultima" }) + "</div>",
      [{ txt: "Vender por " + drpValor(Number(r.vale) * 3), si: true, accion: "vender", id: plato.id }, { txt: "Guardar" }]);
    // Los objetos que desbloqueó esta receta nueva: el aviso de los logros, enseguida (encima de la ventana del plato)
    if ((r.desbloqueados || []).length && typeof objetosDesbloqueados === "function") setTimeout(function () { if (U && U.id === quien) objetosDesbloqueados(r.desbloqueados); }, 900);
  }, drpQuieto() ? 0 : 1000);
}
function drpMarcar(receta) {
  var r = drpRecetaDe(receta); if (!r || !U || DRP.ocupada) return;
  var quien = U.id, nueva = r.marcada ? null : receta;
  rpc("drp_marcar", { p_receta: nueva }).then(function () {
    drpQuien(quien);
    (DRP.est.recetas || []).forEach(function (x) { x.marcada = x.id === nueva; });
    DRP.at = Date.now(); shibuHubPanel(true);
  }).catch(drpFalla);
}
// Vender un potenciador (Parte 9): la moneda sale del botón y los espacios y la máquina se ponen al día
// (tanda C) sin el Bolso de otra dimensión la mochila tiene 5 espacios menos: lo que no cabe se pierde
function drpPerdidas(r) {
  var n = r && r.perdidas ? Number(r.perdidas.n) || 0 : 0;
  if (n > 0) toast("Se " + (n === 1 ? "perdió 1 carta" : "perdieron " + n + " cartas") + ": no cabían en tu mochila sin el Bolso.");
}
function drpBolsoAviso(o, vender) {
  var n = o && !o.fuera && o.pierde ? Number(vender ? o.pierde.vender : o.pierde.sacar) || 0 : 0;
  if (n <= 0) return false;
  drpDlg((vender ? "¿Vender el " : "¿Sacar el ") + o.nombre + "?",
    "Sin él tu mochila tiene 5 espacios menos: se " + (n === 1 ? "pierde 1 carta" : "pierden " + n + " cartas") + ", las últimas que entraron.", "",
    [{ txt: vender ? "Sí, venderlo" : "Sí, sacarlo", si: true, accion: vender ? "bolsovender" : "bolsosacar", id: o.id }, { txt: "No" }]);
  return true;
}
function drpVenderObjeto(id, el, ya) {
  if (!U || DRP.ocupada || !id) return;
  if (!ya && drpBolsoAviso(drpObjDe(id), true)) return;
  var quien = U.id;
  DRP.ocupada = true;
  rpc("drp_vender_objeto", { p_compra: Number(id) }).then(function (r) {
    drpQuien(quien);
    drpPerdidas(r);
    if (el) drpMoneda(el, "+" + tokTxt(r.ganados));
    SON.tocar("cobro");
    drpPuntos(r.puntos);
    DRP.sel = null;
    return shibuEstado().then(function (e) { drpQuien(quien); SHIBU.est = e; shibuChip(); });
  }).catch(drpFalla).then(function () { DRP.ocupada = false; if (U && U.id === quien) drpPide(true); });
}
// «Usar» uno de un solo uso (Edgar, 14/12). La Cápsula pregunta antes: su premio sale a cocina en el momento.
function drpUsarEsp(id, ya) {
  var x = drpEsperan().find(function (y) { return String(y.id) === String(id); });
  if (!x || !x.espera || !U || DRP.ocupada) return;
  var d = drpUsarElegido(x); if (x.elige && !d) return;
  if (!ya && x.efecto === "premio_sorpresa") {
    drpDlg("¿Usar la " + x.nombre + " ahora?", "Tu premio de comida sale a cocina en este momento.", "",
      [{ txt: "Sí, usarla", si: true, accion: "usoesp", id: x.id }, { txt: "No" }]);
    return;
  }
  var quien = U.id, datos = {};
  if (d) datos[d.k] = d.k === "para" || d.k === "nivel" ? Number(d.v) : d.v;
  DRP.ocupada = true; shibuHubPanel(true);
  rpc("com_usar", { p_compra: Number(x.id), p_datos: datos }).then(function (r) {
    drpQuien(quien);
    SON.tocar("logro");
    toast((r && r.mensaje) || "¡Listo!");
    if (r && r.puntos != null) drpPuntos(r.puntos);
    DRP.usoDatos = null;
    if (r && r.gastado) DRP.sel = null;
    return shibuEstado().then(function (e) { drpQuien(quien); SHIBU.est = e; shibuChip(); });
  }).catch(drpFalla).then(function () { DRP.ocupada = false; if (U && U.id === quien) drpPide(true); });
}
// El vale de la Neko cola (Parte 9, tanda B): se canjea por un refresco que sale a cocina como premio (con la caja abierta)
function drpCanjear(id) {
  if (!U || DRP.ocupada || !id) return;
  var quien = U.id;
  DRP.ocupada = true;
  rpc("drp_canjear", { p_carta: Number(id) }).then(function () {
    drpQuien(quien);
    SON.tocar("cobro");
    toast("¡Listo! Tu refresco sale a cocina.");
    DRP.sel = null;
  }).catch(drpFalla).then(function () { DRP.ocupada = false; if (U && U.id === quien) drpPide(true); });
}
// Poner un potenciador en su espacio o guardarlo en la mochila (Edgar, 16/12: «el tiempo de demora para colocar o quitar un
// item del inventario es muy alto»). Antes, después de moverlo se esperaba a Mi perfil (mis_estado, ~1 s) y recién después a
// la mochila (drp_estado, ~0,6 s), una detrás de otra. Ahora el potenciador cambia de lugar apenas responde la base y las dos
// se ponen al día por detrás, a la vez y sin trabar la pantalla.
function drpBolsoMover(id, dentro, ya) {
  if (!U || DRP.ocupada) return;
  if (!ya && !dentro && drpBolsoAviso(drpObjDe(id), false)) return;
  var quien = U.id;
  DRP.ocupada = true;
  rpc("drp_bolso_mover", { p_compra: Number(id), p_dentro: !!dentro }).then(function (r) {
    drpQuien(quien);
    drpMovido(id, r);
    drpPerdidas(r);
    DRP.ocupada = false;
    drpRedibuja();
    // (la Foto de equipo y el Control de consola puestos: qué pasa hoy, en el aviso verde que se ve dentro de Mi perfil)
    if (r && r.mensaje) notice(r.mensaje, "ok", true);
    drpPide(true);
    shibuEstado().then(function (e) { if (U && U.id === quien) { SHIBU.est = e; shibuChip(); } }).catch(function () {});
  }).catch(function (err) {
    drpFalla(err);
    DRP.ocupada = false;
    if (U && U.id === quien) drpPide(true);
  });
}
// Lo que cambió, a la vista enseguida: el potenciador queda puesto o guardado (con la cuenta de espacios que manda la base)
// y la tienda ya lo sabe. Lo demás (las cartas que se pierdan, por ejemplo) llega con drp_estado un momento después.
function drpMovido(id, r) {
  if (!r || r.fuera == null) return;
  var fuera = !!r.fuera, o = drpObjDe(id), b = DRP.est && DRP.est.bolso;
  DRP.local = (DRP.local || 0) + 1;   // (la firma de la mochila cambia y se vuelve a dibujar ya, sin esperar a drp_estado)
  if (o) { o.fuera = fuera; if (o.un_dia && !fuera) o.movible = false; }   // (la Foto y el Control puestos ya no se sacan)
  if (b) { if (r.ocupados != null) b.ocupados = r.ocupados; if (r.espacios != null) b.espacios = r.espacios; }
  (((SHIBU.est && SHIBU.est.comodines) || {}).activos || []).forEach(function (x) { if (String(x.id) === String(id)) x.fuera = fuera; });
}

// ---- «Usar» (Parte 9, tanda C, Edgar 13/12): la Máquina de jugo, el Libro de magia y la Moneda antimateria. Primero se elige
// el ingrediente de la mochila; el libro y la moneda piden cara o sello, y la moneda gira hasta que la base dice qué salió.
function drpMonedaCara(l, cls) {
  return '<svg class="' + (cls || "") + '" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" fill="#FFC928" stroke="#1B2D6B" stroke-width="4"/>' +
    '<circle cx="50" cy="50" r="37" fill="none" stroke="#C99A0E" stroke-width="3"/>' +
    (l === "cara" ? '<path d="M50 20 L57.5 42.5 L80 50 L57.5 57.5 L50 80 L42.5 57.5 L20 50 L42.5 42.5 Z" fill="#FFFFFF" stroke="#1B2D6B" stroke-width="3" stroke-linejoin="round"/>'
      : '<rect x="29" y="29" width="42" height="42" rx="9" fill="#FFFFFF" stroke="#1B2D6B" stroke-width="3"/>' +
        '<text x="50" y="63" text-anchor="middle" font-family="Poppins, sans-serif" font-weight="900" font-size="34" fill="#EA5BA6">S</text>') + "</svg>";
}
function drpRanuraElige(g) {
  var c = g.carta, r = DRP_RAREZA[c.rareza] ? c.rareza : "comun", a = DRP_ACABADO[c.acabado] ? c.acabado : "";
  return '<button type="button" class="drp-ranura r-' + r + (a ? " a-" + a : "") + " t-ingrediente" + (c.zona ? " z-" + esc(c.zona) : "") + '" data-dusarcarta="' + esc(g.ids[0]) +
    '" aria-label="' + esc(drpEtiqueta(c, g.ids.length)) + '">' + drpRanuraArte(c) + (g.ids.length > 1 ? '<span class="dr-cant">×' + g.ids.length + "</span>" : "") + "</button>";
}
function drpUsar(id) {
  var o = drpObjDe(id); if (!o || !U || DRP.ocupada) return;
  var libro = o.efecto === "bt_libro_magia";
  var gs = drpGrupos(((DRP.est && DRP.est.cartas) || []).filter(function (c) { return c.tipo === "ingrediente" && (!libro || !c.acabado); }));
  if (!gs.length) { notice(libro ? "No tienes ingredientes sin neón, dorado ni especial" : "No tienes ingredientes en tu mochila", "err"); return; }
  DRP.usar = { o: o, carta: null };
  drpDlg(o.nombre, libro ? "Elige un ingrediente sin neón, dorado ni especial" : o.efecto === "bt_jugo" ? "Elige el ingrediente que cambias por un líquido" : "Elige el ingrediente que quieres duplicar",
    '<div class="drp-ranuras dd-elige">' + gs.map(drpRanuraElige).join("") + "</div>", [{ txt: "Cancelar" }]);
}
function drpUsarCarta(cid) {
  var u = DRP.usar; if (!u || !U) return;
  u.carta = ((DRP.est && DRP.est.cartas) || []).find(function (c) { return String(c.id) === String(cid); }) || null;
  if (!u.carta) return;
  if (u.o.efecto === "bt_jugo") { drpUsarTira(null); return; }
  drpDlg("¿Cara o sello?", "Si aciertas, tu carta de " + u.carta.nombre + (u.o.efecto === "bt_moneda" ? " se duplica" : " se vuelve neón, dorada o especial") + "; si fallas, se pierde.",
    '<div class="dd-lados">' + ["cara", "sello"].map(function (l) {
      return '<button type="button" class="dd-lado" data-dlado="' + l + '">' + drpMonedaCara(l) + "<b>" + (l === "cara" ? "Cara" : "Sello") + "</b></button>";
    }).join("") + "</div>", [{ txt: "Cancelar" }]);
}
function drpUsarTira(lado) {
  var u = DRP.usar; if (!u || !u.carta || !U || DRP.ocupada) return;
  var quien = U.id, moneda = u.o.efecto !== "bt_jugo", t0 = Date.now();
  DRP.ocupada = true;
  if (moneda) drpDlg("¡Lanzando la moneda!", "Pediste " + lado + ".", '<div class="dd-moneda-caja"><div class="dd-moneda gira">' + drpMonedaCara("cara", "f") + drpMonedaCara("sello", "b") + "</div></div>", []);
  rpc("drp_usar_objeto", { p_compra: Number(u.o.id), p_carta: Number(u.carta.id), p_lado: lado }).then(function (r) {
    drpQuien(quien);
    var espera = moneda ? Math.max(0, (drpQuieto() ? 150 : 1500) - (Date.now() - t0)) : 0;
    setTimeout(function () { if (U && U.id === quien) drpUsarFin(u, r); }, espera);
  }).catch(function (e) { var d = $("drpDlg"); if (d && d.open) d.close(); drpFalla(e); })
    .then(function () { DRP.ocupada = false; DRP.usar = null; DRP.sel = null; if (U && U.id === quien) drpPide(true); });
}
function drpUsarFin(u, r) {
  var o = r.objeto || {}, antes = r.antes || u.carta, nueva = r.carta;
  if (u.o.efecto === "bt_jugo") {
    SON.tocar("listo");
    var q = Math.max(0, (Number(o.max) || 5) - (Number(o.usos) || 0));
    drpDlg("¡Listo!", "Cambiaste tu carta de " + antes.nombre + " por " + ((nueva && nueva.nombre) || "otro líquido") + "." +
      (o.gastado ? " La Máquina de jugo se gastó." : " A la Máquina de jugo " + (q === 1 ? "le queda 1 uso." : "le quedan " + q + " usos.")),
      nueva ? '<div class="drp-cartas">' + drpCarta(nueva, { extra: " ultima" }) + "</div>" : "");
    return;
  }
  var mon = '<div class="dd-moneda-caja"><div class="dd-moneda ' + (r.salio === "sello" ? "es-sello" : "es-cara") + '">' + drpMonedaCara("cara", "f") + drpMonedaCara("sello", "b") + "</div></div>";
  if (r.gano) {
    SON.tocar("logro");
    drpDlg("¡Salió " + r.salio + "! Acertaste",
      u.o.efecto === "bt_moneda" ? "Ganaste otra carta de " + antes.nombre + "."
        : "Tu carta de " + antes.nombre + " ahora es " + ({ neon: "neón", dorado: "dorada", especial: "especial" }[nueva && nueva.acabado] || "otra") + ".",
      mon + (nueva ? '<div class="drp-cartas">' + drpCarta(nueva, { extra: " ultima" }) + "</div>" : ""));
    return;
  }
  SON.tocar("sinbotin");
  drpDlg("Salió " + r.salio + ": fallaste", "Se perdió tu carta de " + antes.nombre + ".", mon);
}

// ---- La ventana de drops (lo que salió del pack, de la cocina, una página nueva, la lista de la mesa)
// clase: un estilo propio de esa ventana (el botín de la mesa va en dos columnas, con «Cerrar» arriba: Edgar, 14/12)
function drpDlg(titulo, sub, cuerpo, botones, clase) {
  var d = $("drpDlg"); if (!d) return;
  d.className = "drp-dlg" + (clase ? " " + clase : "");
  d.innerHTML = "<h2>" + esc(titulo) + "</h2>" + (sub ? '<p class="dd-sub">' + esc(sub) + "</p>" : "") + (cuerpo || "") +
    '<div class="dd-bot">' + (botones || [{ txt: "Listo", si: true }]).map(function (b, i) {
      return '<button type="button" class="' + (b.si ? "si" : "") + '" data-dboton="' + i + '"' + (b.id ? ' data-did="' + esc(b.id) + '"' : "") + (b.accion ? ' data-dacc="' + esc(b.accion) + '"' : "") + ">" + esc(b.txt) + "</button>";
    }).join("") + "</div>";
  if (!d.open) d.showModal();
}
// El pack (Parte 5, propuesta de animación nueva): primero el pack solo, con rayos, y se toca para abrirlo; tiembla, se rompe
// con un destello y salen las cartas tapadas; se dan vuelta solas una por una y la última (la más rara) espera brillando a
// que la toquen: sale con un estallido del color de su rareza. «Ver todas» lo salta.
function drpDlgPack() {
  var p = DRP.pack; if (!p) return;
  var cartas = p.r.cartas || [], n = cartas.length, todas = p.vistas >= n;
  if (p.fase === "pack" || p.fase === "abre") {
    var abre = p.fase === "abre";
    drpDlg(p.r.nombre || "Pack", shibuS(n, "carta", "cartas") + " adentro. La más rara sale al final.",
      '<div class="drp-abre' + (abre ? " abriendo" : "") + '"><button type="button" class="drp-abre-pack" data-dpack="1" aria-label="Abrir el pack"' + (abre ? " disabled" : "") + ">" +
      '<span class="dap-rayos" aria-hidden="true"></span>' + drpPackHtml(p.item || "pack-tokio") + '</button><p class="dap-txt">' + (abre ? "¡Abriendo…!" : "Toca el pack para abrirlo") + "</p></div>",
      [{ txt: "Ver todas", accion: "todas" }]);
    return;
  }
  var espera = !todas && p.vistas === n - 1;
  var cuerpo = '<div class="drp-cartas' + (p.salio ? "" : " sale") + '">' + cartas.map(function (c, i) {
    var ultima = i === n - 1;
    if (i >= p.vistas) return drpCarta({}, { dorso: true, boton: ultima && espera, extra: (ultima && espera ? " siguiente espera" : "") + " e" + i });
    return drpCarta(c, { extra: (i === p.vistas - 1 ? " gira" : "") + (ultima ? " ultima" : "") + " e" + i });
  }).join("") + "</div>";
  p.salio = true;
  var pot = todas && p.r.potenciador;
  if (pot) {
    cuerpo += drpPackPotHtml(pot, !p.potVisto);
    if (!p.potVisto) { p.potVisto = true; SON.tocar("drop", { rareza: pot.rareza === "comun" ? "poco" : pot.rareza }); }
  }
  drpDlg(p.r.nombre || "Pack", todas ? (pot ? (pot.fuera === false ? "¡Y trajo un potenciador! Quedó puesto en un espacio libre: ya funciona." : "¡Y trajo un potenciador! Tus espacios de potenciador están llenos: quedó en tu mochila.") : "Todo pasó a tu mochila.") : espera ? "¡La última es la más rara! Tócala para verla." : "Dándose vuelta…", cuerpo,
    todas ? [{ txt: "Listo", si: true }] : [{ txt: "Ver todas", accion: "todas" }]);
}
// El potenciador del pack (Parte 9, Edgar 13/12: «1 de cada 10 packs trae un potenciador»): su dibujo, su rareza y dónde quedó
function drpPackPotHtml(o, sale) {
  var t = { comodin: o.comodin, icono: o.icono, rareza: o.rareza, efecto: "bt_" }, r = typeof vmComRareza === "function" ? vmComRareza(t) : "";
  return '<div class="drp-pot' + (sale ? " sale" : "") + (r ? " r-" + r : "") + '" role="status"><span class="dp-ico" aria-hidden="true">' + drpObjIcono(t) + "</span>" +
    '<div class="dp-txt"><small>Potenciador de regalo</small><b>' + esc(o.nombre || "") + "</b>" + (r ? ' <span class="dd-r r-' + r + '">' + DRP_RAREZA[r] + "</span>" : "") +
    "<p>" + esc(o.texto || "") + "</p></div></div>";
}
function drpPackAbre() {
  var p = DRP.pack; if (!p || p.fase !== "pack") return;
  p.fase = "abre"; drpDlgPack(); SON.tocar("mision");
  setTimeout(function () {
    if (DRP.pack !== p || p.fase !== "abre") return;
    p.fase = "cartas"; p.vistas = 0; drpDlgPack(); drpPackAuto(p);
  }, shibuQuieto() ? 50 : 1150);
}
function drpPackAuto(p) {
  setTimeout(function () {
    if (DRP.pack !== p || p.fase !== "cartas" || p.vistas >= (p.r.cartas || []).length - 1) return;
    drpPackSigue(false); drpPackAuto(p);
  }, shibuQuieto() ? 60 : 560);
}
function drpPackSigue(todas) {
  var p = DRP.pack; if (!p) return;
  if (todas) p.fase = "cartas";
  var n = (p.r.cartas || []).length;
  p.vistas = todas ? n : Math.min(n, p.vistas + 1);
  var c = (p.r.cartas || [])[p.vistas - 1];
  if (c && !todas) SON.tocar(p.vistas === n && ["raro", "leg"].indexOf(c.rareza) >= 0 ? "drop" : "cobro", { rareza: c.rareza });
  drpDlgPack();
}
// El botín de la mesa (Edgar, 10/12): los puntos de cada plato, lo que suman los objetos del bolso, la chance al cobrar y
// lo que puede salir de cada botín. Si ya se cobró, también con qué chance tiró y qué salió.
// En dos columnas y sin bajar (Edgar, 14/12): a la izquierda la mesa, a la derecha lo que puede salir; «Cerrar» arriba y
// la explicación de los puntos en «¿Cómo se cuentan los puntos?», que la muestra en el lugar de la tabla. Con muchos platos
// distintos, los de menos puntos van juntos en una línea («y 4 platos más»).
var DRP_BOTIN_PLATOS = 8;
// Todo lo demás que puede salir, con su dibujo y poco texto (Edgar, 14/12: «que se vea siempre todo lo que puede salir»):
// cada pack con lo que sale de cada botín, la página de receta y las fichas de póker, que tienen su propia tirada en cada
// mesa cobrada (con o sin botín). Con la base de antes (sin «packs»), el pack de la zona con todo lo de los packs.
function drpOtrosHtml(l, pb, deCada) {
  var cel = function (img, nombre, cuanto, cls) {
    return '<span class="do-it"><span class="dt-px' + (cls ? " " + cls : "") + '">' + img + "</span><small>" + esc(nombre) + "</small>" + (cuanto ? "<em>" + cuanto + "</em>" : "") + "</span>";
  };
  var zp = l.zona === "edo" ? "pack-edo" : "pack-tokio";
  var packs = l.packs || [{ id: zp, nombre: DRP_PACK_TXT[zp], de_botin: pb.pack }];
  var fichas = l.fichas && (l.fichas.items || []).length ? l.fichas : null;
  return '<div class="drp-otros"><div class="do-grupos"><div class="do-grupo"><b>Packs</b><div class="do-fila">' + packs.map(function (p) {
      return cel('<img class="dr-pack" src="assets/drops/' + esc(p.id) + '.png" alt="" draggable="false" decoding="async">',
                 String(p.nombre || DRP_PACK_TXT[p.id] || "Pack").replace(/ pack$/i, ""), deCada(p.de_botin), "pk");
    }).join("") + "</div></div>" +
    '<div class="do-grupo"><b>Receta</b><div class="do-fila">' + cel(drpPixel("pagina") || drpSvg("pagina"), "Página", deCada(pb.pagina)) + "</div></div>" +
    // (15/12) los tokens directos, de «min» a «max», al saldo
    (Number(pb.tokens) > 0 ? '<div class="do-grupo"><b>Tokens</b><div class="do-fila">' +
      cel('<img class="dr-tok" src="assets/token.svg" alt="" draggable="false" decoding="async">',
          (l.tokens_botin ? l.tokens_botin.min + " a " + l.tokens_botin.max : "1 a 5"), deCada(pb.tokens), "tk") + "</div></div>" : "") +
    // (las fichas tienen su propia tirada en cada mesa cobrada, aparte del botín)
    (fichas ? '<div class="do-grupo fichas"><b>Fichas · ' + esc(drpPct(Number(fichas.chance) * 100)) + " en cada mesa</b>" + '<div class="do-fila">' +
      fichas.items.map(function (f) { return cel(drpFichaImg(f.id), (DRP_FICHA[f.id] && DRP_FICHA[f.id].nombre) || f.nombre, ""); }).join("") + "</div></div>" : "") +
    '</div><p class="do-nota">Neón, dorada o especial: a veces, sobre cualquier carta.</p></div>';
}
// (en la tabla: lo común en %, lo raro como «1 de cada N botines»)
function drpDeCada(x) { x = Number(x) || 0; return x >= 0.1 ? esc(drpPct(x * 100)) : x > 0 ? "1 de cada " + Math.round(1 / x).toLocaleString("es-VE") : "nunca"; }
// La tabla de drops (Parte 5, Edgar 12/12: «clara e intuitiva»): una columna por rareza con cuántas veces sale, una fila
// por zona con el dibujo de cada ingrediente, y abajo los packs, la página, los tokens y las fichas. Va a la derecha en el
// botín de la mesa (al tocar la barra de botín) y sola en el «?» de la comanda (Edgar, 15/12).
function drpTablaHtml(l) {
  var pb = l.por_botin || {};
  // Tokio, Feria, para llevar y delivery comparten la lista (ramen, postres y bebidas); Edo tiene la suya (Edgar, 9/12)
  var zonas = l.zonas || (l.zona ? [l.zona] : ["tokio", "feria", "edo"]), items = l.items || [];
  var titulo = { tokio: "Ramen", feria: "Postres y bebidas", edo: "Edo" };
  return '<div class="drp-tabla-caja"><table class="drp-tabla"><thead><tr><th scope="col"><span class="dt-ver">Zona</span></th>' + ["comun", "poco", "raro", "leg"].map(function (r) {
      return '<th scope="col" class="r-' + r + '"><b>' + DRP_RAREZA[r] + "</b><small>" + drpDeCada(pb[r]) + "</small></th>";
    }).join("") + "</tr></thead><tbody>" + zonas.map(function (z) {
      return '<tr><th scope="row">' + esc(titulo[z] || DRP_ZONA[z] || z) + "</th>" + ["comun", "poco", "raro", "leg"].map(function (r) {
        var de = items.filter(function (i) { return i.zona === z && i.rareza === r; });
        return '<td class="r-' + r + '">' + (de.length ? de.map(function (i) {
          return '<span class="dt-ing"><span class="dt-px">' + (drpPixel(i.id) || drpSvg(i.icono)) + "</span><small>" + esc(i.nombre) + "</small></span>";
        }).join("") : '<span class="dt-nada">—</span>') + "</td>";
      }).join("") + "</tr>";
    }).join("") + "</tbody></table></div>" +
    drpOtrosHtml(l, pb, drpDeCada);
}
// El «?» de la comanda (Edgar, 15/12: reemplaza a «🎁 Botín»; «Pasar» tampoco está): solo la tabla de lo que puede salir,
// sin el % de botín de la mesa (ese ya sale en la barra de botín, que al tocarla abre el botín de la mesa)
var DRP_TABLA_TIT = "Lo que puede salir en cada botín";
function drpTablaAbre(orderId) {
  if (!U || !orderId) return;
  var quien = U.id;
  drpDlg(DRP_TABLA_TIT, "Cargando…", '<div class="hub-cargando"><i></i><i></i><i></i></div>', [{ txt: "Cerrar" }], "dd-botin dd-tabla");
  rpc("drp_lista", { p_order: Number(orderId) }).then(function (l) {
    drpQuien(quien);
    drpDlg(DRP_TABLA_TIT, l.activo === false ? "Los drops están en pausa." : "", '<div class="dbt-der dtb-sola">' + drpTablaHtml(l) + "</div>", [{ txt: "Cerrar" }], "dd-botin dd-tabla");
  }).catch(function (err) { if (!(err && err.otraMaid)) drpDlg("No se pudo ver la tabla", errMsg(err), "", [{ txt: "Cerrar" }]); });
}
function drpListaAbre(orderId) {
  if (!U || !orderId) return;
  var quien = U.id;
  drpDlg("Botín de la mesa", "Cargando…", '<div class="hub-cargando"><i></i><i></i><i></i></div>', [{ txt: "Cerrar" }], "dd-botin");
  rpc("drp_lista", { p_order: Number(orderId) }).then(function (l) {
    drpQuien(quien);
    var ch = Number(l.chance) || 0, h = l.hecha, num1 = function (x) { return String(Number(x) || 0).replace(".", ","); };
    // (las líneas de la columna: con más potenciadores o avisos, menos platos sueltos, para que todo entre)
    var lineas = (l.extras || []).length + (l.bento ? 1 : 0) + (h ? 2 : 0) + (l.no_cuenta ? 2 : 0);
    var maxP = Math.max(4, Math.min(DRP_BOTIN_PLATOS, 12 - lineas));
    var det = (l.detalle || []).slice(), resto = null;
    if (det.length > maxP) {
      det.sort(function (a, b) { return (Number(b.puntos) || 0) - (Number(a.puntos) || 0); });
      var quedan = det.splice(maxP - 1);
      resto = { n: quedan.length, puntos: Math.round(quedan.reduce(function (s, x) { return s + (Number(x.puntos) || 0); }, 0) * 10) / 10 };
    }
    var platos = det.map(function (x) {
      return "<li><span>" + esc(x.nombre) + (Number(x.n) !== 1 ? " <small>×" + esc(num1(x.n)) + "</small>" : "") +
        (x.nivel ? ' <small class="dbt-nv" title="Su receta está en nivel ' + esc(String(x.nivel)) + '">Nv ' + esc(String(x.nivel)) + "</small>" : "") +
        "</span><b>+" + esc(num1(x.puntos)) + "</b></li>";
    }).join("") + (resto ? '<li class="dbt-resto"><span>y ' + resto.n + " platos más</span><b>+" + esc(num1(resto.puntos)) + "</b></li>" : "");
    // (Parte 9: los nuevos también suman puntos, multiplican la chance de la mesa o aseguran el botín)
    var extras = (l.extras || []).map(function (x) {
      var cls = x.seguro ? " seguro" : x.efecto === "bt_d20" ? " dado" : Number(x.pct) < 0 ? " menos" : x.mult != null ? " mult" : x.puntos != null ? " pts" : "";
      var cuanto = x.texto ? x.texto : x.seguro ? "Botín seguro" : x.mult != null ? "×" + num1(x.mult) : x.puntos != null ? "+" + num1(x.puntos) + (Number(x.puntos) === 1 ? " punto" : " puntos") : "+" + drpPct(x.pct);
      return '<span class="dbt-extra' + cls + '">' + esc(cuanto) + " · " + esc(x.nombre) + "</span>";
    }).join("") +
      (l.bento ? '<span class="dbt-extra">×1,5 · Bento completo</span>' : "");
    var cuerpo = '<div class="dbt-dos"><div class="drp-botin">' +
      '<div class="dbt-chance"><b>' + esc(drpPct(ch)) + "</b><span>" + esc(ch >= 100 ? "Botín seguro" + (ch > 100 ? " y " + drpPct(ch - 100) + " de un 2.º" : "") : "de botín al cobrar") + "</span></div>" +
      '<div class="dbt-barra" aria-hidden="true"><i style="width:' + Math.min(ch, 100) + '%"></i></div>' +
      (ch > 100 ? '<div class="dbt-barra dos" aria-hidden="true"><i style="width:' + Math.min(ch - 100, 100) + '%"></i></div>' : "") +
      '<p class="dbt-sub">' + esc(num1(l.puntos) + (Number(l.puntos) === 1 ? " punto" : " puntos") + (Number(l.extra) ? " y " + drpPct(l.extra).replace(/^-/, "−") + " de tus potenciadores" : "")) + "</p>" +
      (platos ? '<ul class="dbt-platos">' + platos + "</ul>" : '<p class="dbt-vacio">Todavía no hay platos que sumen puntos.</p>') +
      (extras ? '<div class="dbt-extras">' + extras + "</div>" : "") +
      (l.no_cuenta ? '<p class="dbt-no">' + (l.pasada_caja ? "Esta mesa te la pasó la caja: cuenta en tus ventas, pero no da botín ni misiones."
                                                            : "Los pedidos de Yummy y los premios de la tienda no dan botín.") + "</p>" : "") +
      (h ? '<p class="dbt-hecha">Ya se cobró: tenía ' + esc(drpPct(h.chance)) + " y " + (h.cartas > 0 ? "soltó " + esc(shibuS(h.cartas, "carta", "cartas")) : "no soltó nada") + ".</p>" : "") +
      "</div>" +
      // La tabla de drops (drpTablaHtml), con su título
      '<div class="dbt-der"><h3 class="dbt-h">' + DRP_TABLA_TIT + "</h3>" + drpTablaHtml(l) +
      '<button type="button" class="dbt-como-btn" data-dbtcomo="1" aria-expanded="false">¿Cómo se cuentan los puntos?</button>' +
      '<p class="hub-nota dbt-como">Cada plato suma por su precio: menos de Ref 5, 1 punto; de Ref 5 a 9, 2; de Ref 10 a 15, 3; de Ref 16 en adelante, 5. ' +
      "Cada punto es " + esc(drpPct(l.por_punto)) + " de botín. Al cobrar la mesa se tira una vez; pasando de 100 %, el botín es seguro y lo que sobra es la chance de un 2.º. " +
      "Si la receta del plato está en el libro de quien abrió la mesa, suma 10 % más de sus puntos por cada nivel (Nv).</p></div></div>";
    drpDlg("Botín de la mesa", l.activo === false ? "Los drops están en pausa." : "", cuerpo, [{ txt: "Cerrar" }], "dd-botin");
  }).catch(function (err) { if (!(err && err.otraMaid)) drpDlg("No se pudo ver el botín", errMsg(err), "", [{ txt: "Cerrar" }]); });
}
// Los juegos ya no esperan a que termine sus mesas (Edgar 13/12): se juega también con mesas propias abiertas
function drpJuegosBloqueados() { return false; }

// ---- La bandeja de la expendedora: sus cartas abajo, para venderlas ahí mismo (con el botón o arrastrándolas a la máquina)
function drpBandejaHtml() {
  if (!drpActivo()) return "";
  if (!DRP.est) return '<div class="drp-bandeja" id="drpBandeja"><div class="drp-bandeja-cab"><b>Vender cartas</b><span>Abriendo tu mochila…</span>' +
    '<button type="button" class="drp-bandeja-x" id="drpBandejaX">Cerrar</button></div></div>';
  var vende = (DRP.est.cartas || []).filter(drpSeVende);
  var gs = drpGrupos(vende), s = DRP.est.semana || {};
  if (DRP.sel && !gs.some(function (g) { return g.clave === DRP.sel; })) DRP.sel = null;
  var cab = '<div class="drp-bandeja-cab"><b>Vender cartas</b><span>' + (s.cerrada ? "Semana cerrada: se vende otra vez el lunes" :
    "Toca una carta y «Vender», o arrástrala a la máquina" + (Number(s.tope) > 0 ? " · vendiste " + drpValor(s.tercios || 0).replace(/ tokens?$/, "") + " de " +
      tokTxt(Math.round(Number(s.tope) / 3)) + " esta semana" : "")) + "</span>" +
    '<button type="button" class="drp-bandeja-x" id="drpBandejaX">Cerrar</button></div>';
  return '<div class="drp-bandeja" id="drpBandeja">' + cab + (gs.length ? '<div class="drp-cartas" id="drpBandejaCartas">' + gs.map(function (g) {
    var sel = DRP.sel === g.clave;
    return drpCarta(g.carta, { n: g.ids.length, sel: sel, boton: true, clave: g.clave,
      acciones: sel ? '<span class="drp-acciones"><button type="button" data-daccion="vender"' + (s.cerrada || DRP.ocupada ? " disabled" : "") + "><b>Vender</b> <small>por " + drpValor(g.carta.tercios) + "</small></button>" +
        (DRP_EFECTO[g.carta.acabado] && g.carta.tipo === "ingrediente" ? '<span class="da-nota">' + esc(DRP_EFECTO[g.carta.acabado]) + "</span>" : "") + "</span>" : "" });
  }).join("") + "</div>" : '<p class="drp-vacio">No tienes cartas para vender. Las mesas cobradas las sueltan.</p>') + "</div>";
}
function drpBandejaPinta() {
  var cont = $("drpBandejaCaja"); if (!cont) return;
  var x = $("drpBandejaCartas"), sx = x ? x.scrollLeft : 0;
  cont.innerHTML = drpBandejaHtml();
  x = $("drpBandejaCartas"); if (x) x.scrollLeft = sx;
  drpUbicaAcciones(cont);
}
// La pestaña de la carta elegida sale por la derecha (como en Balatro); si ahí se sale de su fila o del panel, sale por la izquierda
function drpUbicaAcciones(raiz) {
  var a = raiz && raiz.querySelector(".drp-carta.sel .drp-acciones"); if (!a) return;
  a.classList.remove("izq");
  var caja = a.closest(".drp-cartas") || raiz, r = a.getBoundingClientRect(), c = caja.getBoundingClientRect();
  if (r.right > c.right - 4) a.classList.add("izq");
}
// Lo que se vende (Parte 9): todo lo que vale algo, menos la página que todavía no está en el libro y la ficha negra que ya empezó
function drpSeVende(c) { return c.tercios > 0 && (c.tipo !== "receta" || c.en_libro) && !(c.tipo === "ficha" && drpFichaManos(c)); }
function drpGrupoBandeja(clave) {
  var vende = ((DRP.est && DRP.est.cartas) || []).filter(drpSeVende);
  return drpGrupos(vende).find(function (g) { return g.clave === clave; }) || null;
}

// ---- Eventos
document.addEventListener("click", function (ev) {
  var t = ev.target;
  if (!t.closest) return;
  // La ventana de drops
  var dd = t.closest("#drpDlg");
  if (dd) {
    if (t.closest("[data-dpack]")) { drpPackAbre(); return; }   // (el pack se toca para abrirlo, Parte 5)
    var dorso = t.closest(".drp-carta.dorso.siguiente"); if (dorso) { drpPackSigue(false); return; }
    var uc = t.closest("[data-dusarcarta]"); if (uc) { drpUsarCarta(uc.dataset.dusarcarta); return; }   // (tanda C: «Usar»)
    var ul = t.closest("[data-dlado]"); if (ul) { drpUsarTira(ul.dataset.dlado); return; }
    // (el botín de la mesa: la explicación de los puntos se ve en el lugar de la tabla, y vuelve con el mismo botón)
    var co = t.closest("[data-dbtcomo]");
    if (co) { var der = co.closest(".dbt-der"), ve = der && der.classList.toggle("ver-como"); co.setAttribute("aria-expanded", ve ? "true" : "false");
              co.textContent = ve ? "Ver lo que puede salir" : "¿Cómo se cuentan los puntos?"; return; }
    var bt = t.closest("[data-dboton]"); if (!bt) return;
    if (bt.dataset.dacc === "todas") { drpPackSigue(true); return; }
    dd.close();
    if (bt.dataset.dacc === "vender" && bt.dataset.did) { drpVender(bt.dataset.did, null); return; }
    if (bt.dataset.dacc === "bolsosacar" && bt.dataset.did) { drpBolsoMover(bt.dataset.did, false, true); return; }   // (tanda C: el Bolso)
    if (bt.dataset.dacc === "bolsovender" && bt.dataset.did) { drpVenderObjeto(bt.dataset.did, null, true); return; }
    if (bt.dataset.dacc === "usoesp" && bt.dataset.did) { drpUsarEsp(bt.dataset.did, true); return; }   // (la Cápsula, 14/12)
    if (DRP.usar && !DRP.ocupada) DRP.usar = null;
    if (bt.dataset.dacc === "libro" && typeof shibuHubVe === "function" && $("perfilDlg").open) shibuHubVe("libro");
    DRP.pack = null;
    return;
  }
  if (!t.closest("#perfilDlg")) return;
  if (t.closest("#drpReintentar")) { drpPide(true); return; }
  var f = t.closest("[data-dfiltro]"); if (f) { DRP.filtro = f.dataset.dfiltro; DRP.sel = null; shibuHubPanel(false); return; }
  var ac = t.closest("[data-daccion]");
  if (ac) {
    var enBandeja = !!ac.closest("#drpBandeja"), g = enBandeja ? drpGrupoBandeja(DRP.sel) : drpGrupoSel();
    if (!g) return;
    // (en el panel de la mochila los botones van debajo de la carta grande: la moneda sale de ella)
    var det = ac.closest(".drp-det"), id = g.ids[0], el = ac.closest(".drp-carta") || (det && det.querySelector(".drp-carta"));
    if (ac.dataset.daccion === "vender") drpVender(id, el);
    else if (ac.dataset.daccion === "abrir") drpAbrir(id);
    else if (ac.dataset.daccion === "pegar" || ac.dataset.daccion === "activar" || ac.dataset.daccion === "subir") drpActivar(id);
    else if (ac.dataset.daccion === "jugar") { var fc = drpFichaDe(g); drpJugarFicha(fc, fc.id); }
    else if (ac.dataset.daccion === "canjear") drpCanjear(id);
    else if (ac.dataset.daccion === "cambiar" && typeof trqAbre === "function") trqAbre(g);
    return;
  }
  if (t.closest("[data-dcerrar]")) { DRP.sel = null; shibuHubPanel(true); return; }
  var c = t.closest(".drp-carta[data-dclave], .drp-ranura[data-dclave]");
  if (c) {
    DRP.sel = DRP.sel === c.dataset.dclave ? null : c.dataset.dclave;
    // Lo que se ve ya no es nuevo: se marca visto en la base (las de esa pila)
    var g2 = c.closest("#drpBandeja") ? drpGrupoBandeja(c.dataset.dclave) : drpGrupoSel();
    if (g2 && g2.nuevo) {
      rpc("drp_visto", { p_ids: g2.ids }).catch(function () {});
      (DRP.est.cartas || []).forEach(function (x) { if (g2.ids.indexOf(x.id) >= 0) x.visto = true; });
    }
    if (c.closest("#drpBandeja")) drpBandejaPinta(); else shibuHubPanel(true);
    return;
  }
  if (t.closest("[data-dlibroayuda]")) { drpLibroAyuda(); return; }
  var lb = t.closest("[data-dlibro]"); if (lb) { drpLibroIr(lb.dataset.dlibro); return; }
  var cc = t.closest("[data-dcocinar]"); if (cc) { drpCocinar(cc.dataset.dcocinar); return; }
  var mk = t.closest("[data-dmarcar]"); if (mk) { drpMarcar(mk.dataset.dmarcar); return; }
  var bo = t.closest("[data-dbolso]"); if (bo) { drpBolsoMover(bo.dataset.dbolso, bo.dataset.dentro === "1"); return; }
  var vo = t.closest("[data-dvobj]"); if (vo) { drpVenderObjeto(vo.dataset.dvobj, vo); return; }
  var us = t.closest("[data-dusar]"); if (us) { drpUsar(us.dataset.dusar); return; }   // (tanda C)
  // Un objeto del bolso: se ve al lado, con su botón para sacarlo o ponerlo
  var ob = t.closest("[data-dobj]");
  if (ob) { var k = "obj:" + ob.dataset.dobj; DRP.sel = DRP.sel === k ? null : k; shibuHubPanel(true); return; }
  var es = t.closest("[data-desp]");   // (14/12) uno de un solo uso: se ve al lado, con «Usar»
  if (es) { var ke = "esp:" + es.dataset.desp; DRP.sel = DRP.sel === ke ? null : ke; DRP.usoDatos = null; shibuHubPanel(true); return; }
  var uo = t.closest("[data-dusop]");   // (lo que se elige para usarlo)
  if (uo && DRP.sel && /^esp:/.test(DRP.sel)) { DRP.usoDatos = { id: DRP.sel.slice(4), k: uo.dataset.dusop, v: uo.dataset.v }; shibuHubPanel(true); return; }
  var ue = t.closest("[data-dusoesp]"); if (ue) { drpUsarEsp(ue.dataset.dusoesp); return; }
  // Un espacio libre del bolso lleva a los objetos de la expendedora; uno cerrado, a sus mejoras
  var dir = t.closest(".drp-ranura[data-dir]");
  if (dir && typeof shibuHubVe === "function") {
    // (14/12: sin los botones de «Hoy», el espacio libre abre la máquina en los potenciadores, con la explicación de Shibu)
    var fila = dir.dataset.dir; if (fila === "objetos" && typeof VM !== "undefined") VM.modo = "comodines";
    shibuHubVe("tienda");
    if (typeof vmVeFila === "function") setTimeout(function () { vmVeFila(fila); }, 60);
  }
});
// Con el teclado, Enter o la barra eligen la carta (como un botón)
document.addEventListener("keydown", function (ev) {
  var c = ev.target.closest && ev.target.closest('.drp-carta[role="button"]');
  if (!c || ev.target !== c || (ev.key !== "Enter" && ev.key !== " ")) return;
  ev.preventDefault(); c.click();
});
// Arrastrar una carta de la bandeja a la máquina la vende (como el botón)
document.addEventListener("pointerdown", function (ev) {
  var c = ev.target.closest && ev.target.closest("#drpBandeja .drp-carta[data-dclave]");
  if (!c || DRP.ocupada || ev.button > 0) return;
  DRP.arrastre = { clave: c.dataset.dclave, el: c, x: ev.clientX, y: ev.clientY, moviendo: false, fant: null, id: ev.pointerId };
});
document.addEventListener("pointermove", function (ev) {
  var a = DRP.arrastre; if (!a || ev.pointerId !== a.id) return;
  if (!a.moviendo) {
    // Solo hacia arriba y con decisión: deslizar a los lados sigue siendo pasar las cartas
    if (a.y - ev.clientY < 24 || Math.abs(ev.clientX - a.x) > Math.abs(a.y - ev.clientY)) return;
    a.moviendo = true;
    a.fant = document.createElement("div"); a.fant.className = "drp-fantasma"; a.fant.innerHTML = a.el.outerHTML.replace(/<span class="drp-acciones">[\s\S]*?<\/span><\/(button|div)>$/, "</$1>");
    (document.querySelector("dialog[open]") || document.body).appendChild(a.fant);
    var vid = document.querySelector("#perfilBody #vmVidrio"); if (vid) vid.classList.add("recibe");
  }
  ev.preventDefault();
  a.fant.style.left = ev.clientX + "px"; a.fant.style.top = ev.clientY + "px";
}, { passive: false });
function drpSueltaArrastre(ev) {
  var a = DRP.arrastre; if (!a || (ev && ev.pointerId !== a.id)) return;
  DRP.arrastre = null;
  // (se suelta sobre el vidrio de la máquina: la bandeja abierta tapa la parte de abajo)
  var sala = document.querySelector("#perfilBody #vmVidrio");
  if (sala) sala.classList.remove("recibe");
  if (!a.moviendo) return;
  if (a.fant) a.fant.remove();
  var r = sala && sala.getBoundingClientRect();
  if (ev && ev.type === "pointerup" && r && ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) {
    var g = drpGrupoBandeja(a.clave);
    if (g && !((DRP.est || {}).semana || {}).cerrada) { DRP.sel = a.clave; drpVender(g.ids[0], a.el); }
    else if (g) toast("Semana cerrada: se vende otra vez el lunes");
  }
  // (el clic que sigue al soltar no elige la carta)
  DRP.sinClic = Date.now();
}
document.addEventListener("pointerup", drpSueltaArrastre);
document.addEventListener("pointercancel", drpSueltaArrastre);
document.addEventListener("click", function (ev) {
  if (DRP.sinClic && Date.now() - DRP.sinClic < 350 && ev.target.closest && ev.target.closest("#drpBandeja")) { ev.stopPropagation(); ev.preventDefault(); }
  DRP.sinClic = 0;
}, true);
// El «?» del ticket, con la tabla (el botín de la mesa se abre tocando la barra de botín: pos-barra.js)
(function () {
  var t = $("drpTablaBtn");
  if (t) t.addEventListener("click", function () { if (typeof cur !== "undefined" && cur.order) drpTablaAbre(cur.order); });
})();
