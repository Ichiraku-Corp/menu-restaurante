// ---------------------------------------------------------------- La barra de botín de la comanda (Edgar, 14/12 por WhatsApp)
// «Hagamos unos efectos de sumatoria estilo Balatro al momento de enviar a cocina»: eligió la «A · Barra» (WhatsApp #220).
// En la cuenta de cada mesa (y para llevar), arriba de los platos: la chance de botín al cobrar, una barra que se llena hasta
// el 100 % (botín seguro) y los potenciadores de botín que tiene puestos quien abrió la mesa. Los platos sin enviar muestran
// los puntos que van a sumar («+3»). Al «Enviar a cocina», con lo que dice la base (drp_botin_mesa, lo mismo que se tira al
// cobrar): los puntos de cada plato vuelan a la barra con un «tic» que sube de tono, los potenciadores que suman reaccionan
// con un «pop» y al final suena la campanita de siempre. No frena nada: lo de encima no se toca, y un toque en cualquier
// parte lo salta. La barra y el efecto se apagan en Gestión › Drops (el efecto, también solo en algunas tablets).
var BARRA = { order: null, d: null, pide: null, firma: null, envio: null };
var BARRA_CAT = { bt_miso: ["ramen"], bt_dango: ["bebidas", "postres"], bt_imo: ["entradas", "sushi", "especiales"] };

function barraNum(x) { x = Math.round((Number(x) || 0) * 10) / 10; return String(x).replace(".", ","); }
function barraPct(x) { return barraNum(x) + " %"; }
function barraEsMesa(d) { return !!d && (d.kind === "mesa" || d.kind === "llevar"); }
// ¿Va la barra en esta cuenta? (drops prendidos, mesa o para llevar, y que Gestión no la haya apagado)
function barraOn(d) { return !!U && typeof drpActivo === "function" && drpActivo() && barraEsMesa(d) && !(BARRA.d && BARRA.d.order === d.id && BARRA.d.barra === false); }
function barraQuieto() { try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }
// Los puntos de botín de una unidad por su precio, como drp_puntos_item: menos de Ref 5, 1; de 5 a 9, 2; de 10 a 15, 3; desde
// 16, 5; los empaques, 0 (sin los niveles de las recetas ni los potenciadores: esos los suma la base al enviar)
function barraPuntos(dish, precio) {
  var c = typeof catOf === "function" ? catOf(dish) : null;
  if (c && /^para llevar$/i.test(String(c.name || "").trim())) return 0;
  if (dish && dish.botin != null) return Number(dish.botin) || 0;
  var p = Number(precio) || 0;
  return p <= 0 ? 0 : p < 5 ? 1 : p < 10 ? 2 : p < 16 ? 3 : 5;
}
// Lo que hay enviado (para pedir la barra de nuevo si otra tablet anotó o se anuló algo)
function barraFirma(d) { return (d.items || []).filter(function (i) { return i.status !== "anulado"; }).map(function (i) { return i.id + ":" + i.qty; }).join(","); }

// La barra (una sola, arriba de los platos; tocarla abre la lista del botín de la mesa)
function barraEl() {
  var b = document.getElementById("barraBotin"); if (b) return b;
  var L = document.getElementById("lines"); if (!L) return null;
  b = document.createElement("div"); b.id = "barraBotin"; b.className = "bb hidden"; b.setAttribute("role", "button"); b.tabIndex = 0;
  b.innerHTML = '<span class="bb-num"><small>BOTÍN</small><b id="bbNum">0 %</b></span><span class="bb-med" aria-hidden="true"><i id="bbRelleno"></i></span><span class="bb-pots" id="bbPots"></span>';
  L.parentNode.insertBefore(b, L);
  var abre = function () { if (cur.order && typeof drpListaAbre === "function") drpListaAbre(cur.order); };
  b.addEventListener("click", abre);
  b.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); abre(); } });
  return b;
}
function barraPone(chance, dorada) {
  var n = document.getElementById("bbNum"), r = document.getElementById("bbRelleno"), b = document.getElementById("barraBotin"); if (!n || !r || !b) return;
  n.textContent = barraPct(chance);
  r.style.width = Math.max(0, Math.min(100, Number(chance) || 0)) + "%";
  b.classList.toggle("seguro", dorada != null ? !!dorada : (Number(chance) || 0) >= 100);
}
function barraAria(d) {
  var b = document.getElementById("barraBotin"); if (!b) return;
  b.setAttribute("aria-label", d && d.no_cuenta ? "Esta cuenta no da botín. Toca para ver la lista." :
    "Botín de la mesa: " + barraPct(d ? d.chance : 0) + " al cobrar" + (d && (d.puestos || []).length ? ", con " + d.puestos.map(function (p) { return p.nombre; }).join(", ") : "") + ". Toca para ver la lista.");
}
// Los potenciadores de botín puestos de la dueña de la mesa, con su dibujo (el espejo, con el suyo)
function barraPots(d) {
  var el = document.getElementById("bbPots"); if (!el) return;
  var ps = (d && d.puestos) || [], max = window.innerWidth <= 600 ? 3 : 5, sobra = ps.length - max;
  var clave = max + "|" + ps.map(function (p) { return p.id + ":" + p.efecto; }).join(",");
  if (el.dataset.clave === clave) return;   // (igual que antes: no se redibuja, así los dibujos no parpadean)
  el.dataset.clave = clave;
  el.innerHTML = ps.slice(0, sobra > 0 ? max - 1 : max).map(function (p, i) {
    return '<span class="bb-pot" data-bbpot="' + i + '" data-efecto="' + esc(p.efecto) + '" title="' + esc(p.nombre + (p.espejo ? " (copia)" : "")) + '">' +
      (typeof vmObjIcono === "function" ? vmObjIcono(p.id, "✨") : "✨") + "</span>";
  }).join("") + (sobra > 0 ? '<span class="bb-pot bb-mas" title="' + esc(ps.slice(max - 1).map(function (p) { return p.nombre; }).join(", ")) + '">+' + (sobra + 1) + "</span>" : "");
}
// Los «+N» de los platos sin enviar
function barraMinis(d) {
  var no = !d || d.no_cuenta;
  document.querySelectorAll("#lines .line.new").forEach(function (el) {
    var v = el.querySelector(".bb-mini"); if (v) v.remove();
    if (no) return;
    var c = cur.cart[Number(el.dataset.cart)]; if (!c) return;
    var dish = c.dish, precio = typeof priceOf === "function" ? priceOf(dish, c.variant) : 0;
    if (el.dataset.xrm) { dish = (MENU.dishes || []).find(function (x) { return x.id === Number(el.dataset.xrm); }); precio = dish && typeof priceOf === "function" ? priceOf(dish, "") : 0; }
    var pts = barraPuntos(dish, precio) * (Number(c.qty) || 1); if (!(pts > 0)) return;
    var m = document.createElement("span"); m.className = "bb-mini"; m.textContent = "+" + barraNum(pts); m.title = "Puntos de botín al enviar";
    var t = el.querySelector(".t > span") || el.querySelector(".t"); if (t) t.appendChild(m);
  });
}
// La pide a la base (una a la vez; una respuesta de otra mesa no se pone)
function barraPide(id, nuevo) {
  if (!nuevo && BARRA.pide && BARRA.pide.id === id) return BARRA.pide.p;
  var p = rpc("drp_botin_mesa", { p_order: id, p_dev: typeof devId === "function" ? devId() : null }).then(function (r) {
    if (BARRA.pide && BARRA.pide.p === p) BARRA.pide = null;
    return r;
  }, function (e) { if (BARRA.pide && BARRA.pide.p === p) BARRA.pide = null; throw e; });
  BARRA.pide = { id: id, p: p };
  return p;
}
// Se llama al dibujar la cuenta (drawTicket): muestra la barra, sus potenciadores y los «+N»; la pide si cambió lo enviado
function barraPinta(d) {
  var b = barraEl(); if (!b) return;
  if (!d || !barraOn(d)) { b.classList.add("hidden"); document.querySelectorAll("#lines .bb-mini").forEach(function (x) { x.remove(); }); return; }
  if (BARRA.order !== d.id) { BARRA.order = d.id; BARRA.d = null; BARRA.firma = null; barraFin(true); }   // (null: la primera vez siempre se pide)
  var x = BARRA.d && BARRA.d.order === d.id ? BARRA.d : null;
  b.classList.remove("hidden"); b.classList.toggle("no-cuenta", !!(x && x.no_cuenta)); b.classList.toggle("cargando", !x);
  if (!BARRA.envio) {
    if (x) { if (x.no_cuenta) { barraPone(0, false); document.getElementById("bbNum").textContent = "Sin botín"; } else barraPone(x.chance); barraPots(x); barraAria(x); }
    else { document.getElementById("bbNum").textContent = "…"; barraPone(0, false); }
  }
  barraMinis(x || {});
  var f = barraFirma(d);
  if (f !== BARRA.firma && !BARRA.envio && !(typeof sending !== "undefined" && sending)) {
    BARRA.firma = f;
    var id = d.id;
    barraPide(id).then(function (r) {
      if (!r || cur.order !== id || BARRA.envio) return;
      BARRA.d = r;
      if (cur.data && cur.data.id === id) barraPinta(cur.data);
    }).catch(function (e) { console.error(e); if (cur.order === id) BARRA.firma = null; });
  }
}

// ---- El efecto al enviar
// Antes de enviar (con los platos todavía en pantalla): dónde está cada uno y lo que es
function barraAntes(orderId) {
  var d = cur.data; if (!d || d.id !== orderId || !barraOn(d) || !document.getElementById("barraBotin")) return null;
  var lineas = Array.prototype.map.call(document.querySelectorAll("#lines .line.new"), function (el) {
    var c = cur.cart[Number(el.dataset.cart)], dish = c && c.dish;
    if (el.dataset.xrm) dish = (MENU.dishes || []).find(function (x) { return x.id === Number(el.dataset.xrm); });
    var m = el.querySelector(".bb-mini"), r = (m || el).getBoundingClientRect(), cat = dish && typeof catOf === "function" ? catOf(dish) : null;
    return { x: m ? r.left + r.width / 2 : r.right - 60, y: r.top + r.height / 2, ve: r.width > 0, nombre: dish ? String(dish.name || "") : "", cat: cat ? String(cat.name || "").toLowerCase() : "" };
  });
  // (en el teléfono, con la carta abierta, los platos no se ven: salen del botón de enviar que se tocó)
  var b = ["send", "obSend"].map(function (id) { return document.getElementById(id); }).filter(function (x) { return x && x.getBoundingClientRect().width > 0; })[0];
  var rb = b ? b.getBoundingClientRect() : null;
  lineas.forEach(function (l) { if (!l.ve && rb) { l.x = rb.left + rb.width / 2; l.y = rb.top + rb.height / 2; } });
  return { order: orderId, prev: BARRA.d && BARRA.d.order === orderId ? BARRA.d : null, lineas: lineas };
}
// Después de que salió a cocina. Devuelve true si la campanita la toca el efecto (al final); false: que suene ya.
function barraEnvio(fx) {
  if (!fx || cur.order !== fx.order) return false;
  var bb = document.getElementById("barraBotin"), ve = !!bb && bb.getBoundingClientRect().width > 0;   // (la barra a la vista)
  var id = fx.order, sin = barraQuieto() || (fx.prev && fx.prev.efecto === false) || !fx.prev || !ve;
  var trae = barraPide(id, true);   // (una nueva: la que estaba en camino es de antes de enviar)
  if (sin) {   // sin efecto (apagado, poca animación o sin la barra de antes): la barra se pone al día y suena ya
    trae.then(function (r) { if (r && cur.order === id) { BARRA.d = r; BARRA.firma = cur.data && cur.data.id === id ? barraFirma(cur.data) : null; barraPinta(cur.data); barraSalta(); } }).catch(function (e) { console.error(e); });
    return false;
  }
  var e = BARRA.envio = { order: id, fx: fx, sono: false, listo: false, cancelado: false, timers: [], capa: null };
  // Si la base tarda, la campanita no espera
  e.timers.push(setTimeout(function () { if (BARRA.envio === e && !e.listo) { barraCampana(e); } }, 2500));
  trae.then(function (r) {
    if (BARRA.envio !== e || e.cancelado) return;
    if (!r || cur.order !== id || r.barra === false || r.efecto === false || r.no_cuenta) {
      if (r && cur.order === id) BARRA.d = r;
      barraCampana(e); barraFin(false); if (cur.data && cur.order === id) barraPinta(cur.data); return;
    }
    e.listo = true; barraAnima(e, fx, r);
  }).catch(function (err) { console.error(err); if (BARRA.envio === e) { barraCampana(e); barraFin(false); } });
  return true;
}
function barraCampana(e) { if (e && !e.sono) { e.sono = true; if (typeof campanita === "function") campanita(); } }
// Termina el efecto: con «sin», en silencio (cambió la mesa); si no, con la campanita si todavía no sonó
function barraFin(sinCampana) {
  var e = BARRA.envio; if (!e) return;
  e.cancelado = true; e.timers.forEach(clearTimeout);
  if (e.capa) e.capa.remove();
  document.removeEventListener("pointerdown", barraSaltar, true);
  var b = document.getElementById("barraBotin"); if (b) b.classList.remove("brilla");
  BARRA.envio = null;
  if (!sinCampana) barraCampana(e);
  else if (!e.sono) { e.sono = true; if (typeof campanita === "function") campanita(); }   // la campanita nunca se pierde
}
// Un toque en cualquier parte salta el efecto (lo tocado funciona igual)
function barraSaltar() {
  var e = BARRA.envio; if (!e || !e.final) return;
  e.final(true);
}
function barraSalta(fuerte) {
  var n = document.getElementById("bbNum"); if (!n || !n.animate) return;
  n.animate(fuerte ? [{ transform: "scale(1) rotate(0)" }, { transform: "scale(1.35) rotate(-4deg)" }, { transform: "scale(1.18) rotate(4deg)" }, { transform: "scale(1) rotate(0)" }]
                   : [{ transform: "scale(1)" }, { transform: "scale(1.22)" }, { transform: "scale(1)" }], { duration: fuerte ? 360 : 200, easing: "ease-out" });
}
// La secuencia, como en el video que eligió Edgar: 1) los puntos de cada plato nuevo vuelan a la barra (el número sube lo que
// suman, sin multiplicar), 2) lo que cambió de cada potenciador de «+%» o «+puntos» sale de su dibujo y suma, 3) cada
// multiplicador (Gallina, Familia…) y el botín seguro reaccionan y llevan el número a la chance que dijo la base.
function barraAnima(e, fx, r) {
  var prev = fx.prev, x = Number(r.por_punto) || 1;
  var num = document.getElementById("bbNum"), barra = document.getElementById("barraBotin");
  if (!num || !barra || barra.classList.contains("hidden")) { BARRA.d = r; barraFin(false); return; }
  var capa = e.capa = document.createElement("div"); capa.className = "bb-capa"; document.body.appendChild(capa);
  document.addEventListener("pointerdown", barraSaltar, true);
  var mostrado = Number(prev.chance) || 0, fin = Number(r.chance) || 0;
  var lleva = function (a) { a = Math.max(0, Math.round(a * 10) / 10); var de = mostrado; mostrado = a; barraPone(a); num.textContent = barraPct(de); barraCuenta(num, de, a, 160); };
  // Lo nuevo: los platos que se agregaron (los de antes siguen igual y en el mismo orden) y lo que cambió de cada potenciador
  var pd = prev.detalle || [], nd = r.detalle || [], nuevos = [];
  if (nd.length >= pd.length && pd.every(function (z, i) { return nd[i] && nd[i].nombre === z.nombre; })) nuevos = nd.slice(pd.length);
  var suma = [], mults = [];
  (r.extras || []).forEach(function (z) {
    var a = (prev.extras || []).filter(function (w) { return w.efecto === z.efecto; })[0] || {};
    if (z.pct != null && Number(z.pct) !== Number(a.pct || 0)) {
      var dp = Math.round((Number(z.pct) - Number(a.pct || 0)) * 100) / 100;
      suma.push({ z: z, cls: dp < 0 ? "menos" : "pct", txt: (dp > 0 ? "+" : "−") + barraPct(Math.abs(dp)), v: dp });
    } else if (z.puntos != null && Number(z.puntos) !== Number(a.puntos || 0)) {
      var dq = Number(z.puntos) - Number(a.puntos || 0);
      suma.push({ z: z, cls: "pts", txt: (dq > 0 ? "+" : "−") + barraNum(Math.abs(dq)), v: dq * x });
    } else if (z.mult != null) mults.push({ z: z, txt: "×" + barraNum(z.mult) });
    else if (z.seguro) mults.push({ z: z, txt: "¡Seguro!" });
  });
  var pot = function (efecto) { return document.querySelector('#bbPots [data-efecto="' + efecto + '"]'); };
  var dest = barraCentro(num), timers = e.timers, t = 120, paso = 0;
  var sigue = function (fn, ms) { timers.push(setTimeout(function () { if (BARRA.envio === e && !e.cancelado && cur.order === e.order) fn(); else if (BARRA.envio === e) barraFin(true); }, ms)); };
  // Al terminar (o al tocar la pantalla): la chance que dijo la base, el brillo si quedó seguro y la campanita
  e.final = function (saltado) {
    if (e.terminado) return; e.terminado = true;
    BARRA.d = r; BARRA.firma = cur.data && cur.data.id === e.order ? barraFirma(cur.data) : null;
    barraPone(fin); num.textContent = barraPct(fin); num._c = { de: fin, a: fin, t0: 0, ms: 1 };
    barraPots(r); barraAria(r);
    if (!saltado) { barraSalta(true); if (fin >= 100 && (Number(prev.chance) || 0) < 100) { barra.classList.add("brilla"); barraChispas(capa, dest.x, dest.y, 12); } }
    barraCampana(e);
    var cierra = function () { if (BARRA.envio === e) barraFin(false); if (cur.data && cur.data.id === e.order) barraPinta(cur.data); };
    if (saltado) cierra(); else timers.push(setTimeout(cierra, 650));
  };
  // 1) Los puntos de cada plato vuelan desde donde estaba el plato
  nuevos.forEach(function (z, k) {
    var l = fx.lineas[Math.min(k, fx.lineas.length - 1)] || { x: dest.x - 140, y: dest.y + 60, cat: "", nombre: "" };
    var pts = Number(z.puntos) || 0; if (!(pts > 0)) return;
    var p0 = paso++;
    sigue(function () {
      var c = barraChip(capa, "+" + barraNum(pts), "pts", l.x, l.y);
      barraVuela(c, l.x, l.y, dest.x, dest.y, 420, function () {
        if (BARRA.envio !== e || e.terminado) return;
        lleva(mostrado + pts * x); barraSalta();
        SON.tocar("botin_tic", { paso: p0, repetir: true });
        // los potenciadores de cada plato reaccionan con él (Cinta de Miso con el ramen, Moño de Dango con bebidas y postres…)
        Object.keys(BARRA_CAT).forEach(function (ef) { if (BARRA_CAT[ef].indexOf(l.cat) >= 0) barraLate(pot(ef)); });
        if (/^hokage/i.test(l.nombre)) barraLate(pot("bt_hokage"));
        if (/^dango/i.test(l.nombre)) barraLate(pot("bt_mazo"));
        if (k === 0 && !pd.length) barraLate(pot("bt_calc"));
      });
    }, t);
    t += Math.max(60, 110 - nuevos.length * 6);
  });
  if (paso) t += 460;
  var hubo = paso > 0;
  // 2) Lo que cambió de cada potenciador de «+%» o «+puntos» sale de su dibujo y suma
  suma.forEach(function (dl) {
    hubo = true;
    sigue(function () {
      var pe = pot(dl.z.efecto) || document.querySelector("#bbPots .bb-mas") || num, c0 = barraCentro(pe);
      barraLate(pe, true); SON.tocar("botin_pop", { repetir: true });
      var c = barraChip(capa, dl.txt, dl.cls, c0.x, c0.y - 26);
      barraVuela(c, c0.x, c0.y - 26, dest.x, dest.y, 340, function () { if (BARRA.envio !== e || e.terminado) return; lleva(mostrado + dl.v); barraSalta(); });
    }, t);
    t += 430;
  });
  // 3) Los multiplicadores y el botín seguro: reaccionan en cada envío y llevan el número a la chance de la base
  if (hubo) mults.forEach(function (m, k) {
    sigue(function () {
      var pe = pot(m.z.efecto) || document.querySelector("#bbPots .bb-mas") || num, c0 = barraCentro(pe), base = mostrado;
      barraLate(pe, true); SON.tocar("botin_pop", { fuerte: true, repetir: true });
      var c = barraChip(capa, m.txt, "mult", c0.x, c0.y - 26);
      barraVuela(c, c0.x, c0.y - 26, dest.x, dest.y, 340, function () {
        if (BARRA.envio !== e || e.terminado) return;
        lleva(base + (fin - base) / (mults.length - k)); barraSalta(true);
        barra.classList.add("brilla"); barraChispas(capa, dest.x, dest.y, 10);
      });
    }, t);
    t += 470;
  });
  if (!hubo) t = 260;
  sigue(function () { e.final(false); }, t + 200);
}
// (helpers de la animación: posición, fichas que vuelan, latidos y chispas; todo encima, sin tocar la cuenta)
function barraCentro(el) { var r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
function barraChip(capa, txt, cls, x, y) {
  var c = document.createElement("div"); c.className = "bb-chip " + cls; c.textContent = txt; capa.appendChild(c);
  c._w = c.offsetWidth; c._h = c.offsetHeight; c.style.transform = "translate(" + (x - c._w / 2) + "px," + (y - c._h / 2) + "px)";
  return c;
}
function barraVuela(c, x0, y0, x1, y1, ms, alLlegar) {
  if (!c.animate) { c.remove(); if (alLlegar) alLlegar(); return; }
  var a = c.animate([
    { transform: "translate(" + (x0 - c._w / 2) + "px," + (y0 - c._h / 2) + "px) scale(.4)", opacity: 0 },
    { transform: "translate(" + (x0 - c._w / 2) + "px," + (y0 - c._h / 2 - 14) + "px) scale(1.25)", opacity: 1, offset: .28 },
    { transform: "translate(" + (x0 - c._w / 2) + "px," + (y0 - c._h / 2 - 10) + "px) scale(1)", opacity: 1, offset: .45 },
    { transform: "translate(" + (x1 - c._w / 2) + "px," + (y1 - c._h / 2) + "px) scale(.55)", opacity: .9 }],
    { duration: ms, easing: "cubic-bezier(.45,0,.75,.4)", fill: "forwards" });
  a.onfinish = function () { c.remove(); if (alLlegar) alLlegar(); };
}
function barraLate(el, fuerte) {
  if (!el || !el.animate) return;
  el.animate(fuerte ? [{ transform: "scale(1) rotate(0)" }, { transform: "scale(1.35) rotate(-6deg)" }, { transform: "scale(1.15) rotate(5deg)" }, { transform: "scale(1) rotate(0)" }]
                    : [{ transform: "scale(1)" }, { transform: "scale(1.25)" }, { transform: "scale(1)" }], { duration: fuerte ? 380 : 240, easing: "ease-out" });
}
function barraChispas(capa, x, y, n) {
  for (var i = 0; i < n; i++) {
    var s = document.createElement("div"); s.className = "bb-chispa"; capa.appendChild(s);
    var ang = (Math.PI * 2 * i) / n + Math.random() * 0.4, d = 34 + Math.random() * 26;
    if (!s.animate) { s.remove(); continue; }
    s.animate([{ transform: "translate(" + (x - 5) + "px," + (y - 5) + "px) scale(.4)", opacity: 1 },
               { transform: "translate(" + (x - 5 + Math.cos(ang) * d) + "px," + (y - 5 + Math.sin(ang) * d) + "px) scale(1.2) rotate(90deg)", opacity: 0 }],
              { duration: 520, easing: "ease-out", fill: "forwards" }).onfinish = function () { this.effect && this.effect.target && this.effect.target.remove(); };
  }
}
// El número cuenta de a poco (como una máquina): de lo que había a lo nuevo
// (una sola cuenta a la vez: si llega otra, sigue desde ahí hacia la nueva)
function barraCuenta(el, de, a, ms) {
  el._c = { de: de, a: a, t0: performance.now(), ms: ms };
  if (el._corre) return; el._corre = true;
  (function paso(t) {
    var c = el._c, k = Math.min(1, Math.max(0, (t - c.t0) / c.ms));
    el.textContent = barraPct(c.de + (c.a - c.de) * k);
    if (k < 1 && document.body.contains(el)) requestAnimationFrame(paso); else el._corre = false;
  })(performance.now());
}
