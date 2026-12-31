// Caja, avisos, uniformes, arqueo, agotados y diálogos
"use strict";
// ---------------------------------------------------------------- Caja
$("btnCaja").addEventListener("click", function () { openCash(); });
$("cashClose").addEventListener("click", function () { $("cashDlg").close(); });
// keep: lo escrito en el cierre (se vuelve a poner al redibujar, por ejemplo al llegar lo esperado tras guardar el conteo); si no
// viene, lo que quedó guardado en la tablet (K6). tab: la pestaña con que se abre («cierre» para una caja de un turno anterior).
function openCash(keep, tab) {
  return refreshState().then(function () { return Promise.all([q(sb.rpc("pos_cash_summary")), q(sb.rpc("pos_outside")).catch(function () { return []; })]); }).then(function (rr) {
    var sm = rr[0]; OUTS = rr[1] || [];
    var h = '<div class="card" style="margin:10px 0"><div class="row between"><div><b>Tasa euro BCV de hoy</b><div class="muted">' +
      (ST.rate ? nf2.format(ST.rate) + " Bs/€" + (ST.rate_vieja ? " (es de otro día)" : "") : "Sin tasa") +
      '</div></div>' + (U.charge ? '<button type="button" id="setRate">Escribir tasa</button>' : "") + '</div><p class="muted" style="margin-bottom:0">Se actualiza sola desde el BCV a través de la laptop de caja; aquí puedes corregirla.</p></div>';
    if (!U.charge) {
      h += '<div class="card"><p class="muted" style="margin:0">Abrir, cerrar y cobrar lo hace una cajera autorizada.</p></div>';
    } else if (!sm) {
      h += '<div class="card"><h3 style="margin-top:0">Abrir caja</h3><div class="row"><label class="grow">Fondo en efectivo $<input id="fUsd" inputmode="decimal" value="0"></label>' +
        '<label class="grow">Fondo en efectivo Bs<input id="fBs" inputmode="decimal" value="0"></label></div>' +
        '<p class="muted" style="margin:6px 0 0">Si hoy cobran en las dos cajas (Caja y Caja 2), escribe el fondo de las dos gavetas juntas.</p>' +
        '<p><button type="button" class="primary big" id="openCash" style="width:100%">Abrir caja</button></p></div>';
    } else {
      CASH = sm; EXPECTED = {};
      // Caja nueva (otro día, sin recargar la página): el cierre vuelve a empezar ciego, desde el efectivo. Si el primer conteo
      // ya está guardado en la base (en esta u otra tablet, o antes de recargar la página), ya se ve todo.
      if (BLIND.session !== sm.id) { BLIND = { session: sm.id, revealed: !!sm.blind_at }; CSTEP = 1; CASHTAB = "res"; }
      else if (sm.blind_at) BLIND.revealed = true;
      if (tab) CASHTAB = tab;
      var rows = cajaMetodos(sm).map(function (m) {
        var st = ' data-s="' + CSTEP_OF[m[0]] + '"';
        var v = sm.methods[m[0]] ? num(sm.methods[m[0]].amount) : 0, exp = v + (m[0] === "efectivo_usd" ? num(sm.opening_usd) : m[0] === "efectivo_bs" ? num(sm.opening_bs) : 0);
        EXPECTED[m[0]] = Math.round(exp * 100) / 100;
        var list = (sm.payments || []).filter(function (p) { return p.method === m[0]; });
        return '<tr data-row="' + m[0] + '"' + st + '><td><span class="mname">' + logo(m[0]) + m[1] + "</span>" + (list.length ? '<button type="button" class="seepay' + (CSTEP_OF[m[0]] === 1 ? " cashsee" : "") + '" data-see="' + m[0] + '">ver ' + list.length + " pago" + (list.length === 1 ? "" : "s") + "</button>" : "") +
          '</td><td class="r exp"><span class="ev">' + (m[2] === "REF" ? "$ " : "Bs ") + nf2.format(exp) + '</span><span class="eb">se ve al revisar</span></td><td><input class="cnt n" data-m="' + m[0] + '" inputmode="decimal" placeholder="Contado en ' + (m[2] === "REF" ? "$" : "Bs") + '" style="padding:6px 8px">' +
          (m[0] === "efectivo_usd" ? '<button type="button" class="seepay" data-bills="1">contar billetes</button>' : "") +
          '<div class="muted" style="font-size:12px" data-leido="' + m[0] + '"></div><div class="cdiff" data-diff="' + m[0] + '"></div></td></tr>' +
          (m[0] === "efectivo_usd" ? '<tr class="paylist hidden" data-billrow' + st + '><td colspan="3"><div class="billgrid">' + BILLS.map(function (d) {
            return '<label>' + (d ? "$" + d : "Monedas y otros $") + '<input class="bcnt n" data-den="' + d + '" inputmode="' + (d ? "numeric" : "decimal") + '" placeholder="' + (d ? "cuántos" : "$") + '"></label>'; }).join("") +
            '</div><p class="muted" style="margin:4px 0 0">Escribe cuántos billetes hay de cada uno; el total se pone solo.</p></td></tr>' : "") +
          '<tr class="paylist hidden" data-list="' + m[0] + '"' + st + '><td colspan="3">' + list.map(function (p) {
            return '<div class="pl"><span>' + new Date(p.at).toLocaleTimeString("es-VE", { hour: "2-digit", minute: "2-digit" }) + " · " + esc(p.label || "") + (p.ref ? " · ref. " + esc(p.ref) : "") + " · " + esc(p.by || "") + '</span><b class="n">' + (m[2] === "REF" ? "$ " : "Bs ") + nf2.format(num(p.amount)) + "</b></div>";
          }).join("") + "</td></tr>";
      }).join("");
      // Salidas (ya restadas del esperado): cada una se puede anular con motivo (K8); la anulada queda tachada con quién y por qué
      var outs = (sm.outs || []).length ? '<div><p class="muted" style="margin:6px 0 2px">Salidas (ya restadas del esperado):</p>' + sm.outs.map(function (o) {
          var t = esc(o.reason) + " · " + monto(o.method, num(o.amount)) + " · " + esc(o.by || "");
          return '<div class="row between" style="gap:8px;flex-wrap:nowrap;margin:2px 0"><span class="muted">' + (o.anulada ? "<s>" + t + "</s> · anulada por " + esc(o.anulada.por || "") + ": " + esc(o.anulada.motivo || "") : t) + "</span>" +
            (!o.anulada && U.charge ? '<button type="button" data-anular="' + o.id + '" style="min-height:34px;padding:2px 12px;font-size:13px;flex:none">Anular</button>' : "") + "</div>";
        }).join("") + "</div>" : "";
      // Pestaña 1: Resumen del turno
      var res = '<div class="card"><div class="row between"><b>Caja abierta</b><span class="muted">desde ' + cajaDesde(sm.opened_at) + " por " + esc(sm.opened_by || "") + "</span></div>" +
        '<div class="tot"><span>Pedidos cobrados</span><b>' + sm.orders + '</b></div><div class="tot"><span>Ventas (con IVA)</span><b>' + ciego(ref(num(sm.sales))) + '</b></div><div class="tot"><span>Servicio</span><b>' + ciego(ref(num(sm.service))) + "</b></div>" +
        // Cobros a clientes que no quisieron dar sus datos (K9)
        (num(sm.sin_datos) ? '<div class="tot"><span>Cobros sin datos del cliente</span><b>' + num(sm.sin_datos) + "</b></div>" : "") +
        // Yummy le paga al restaurante después por pago móvil: se ve aparte y no se cuenta en la gaveta
        (sm.methods && sm.methods.yummy && num(sm.methods.yummy.amount) ? '<div class="tot"><span>Yummy (por cobrar, no va en la gaveta)</span><b>' + ref(num(sm.methods.yummy.amount)) + "</b></div>" : "") +
        (sm.open_orders ? '<div class="banner warn">' + (sm.open_orders === 1 ? "Hay 1 pedido abierto: cóbralo o anúlalo" : "Hay " + sm.open_orders + " pedidos abiertos: cóbralos o anúlalos") + " antes de cerrar.</div>" : "") + '<div data-ciego="si">' + bsReminder() + "</div>" + outs +
        "<h3>Anulaciones (" + sm.voids.length + ")</h3>" + (sm.voids.length ? sm.voids.map(function (v) { return '<div class="muted">' + esc(v.order) + " · " + fmtQ(v.qty) + " " + esc(v.item) + " · " + ref(num(v.amount)) + " · " + esc(v.by || "") + "<br>Motivo: " + esc(v.reason) + "</div>"; }).join("<hr>") : '<p class="muted">Ninguna</p>') +
        "<h3>Descuentos (" + sm.discounts.length + ")</h3>" + (sm.discounts.length ? sm.discounts.map(function (v) { return '<div class="muted">' + esc(v.order) + " · " + ref(num(v.amount)) + " · " + esc(v.by || "") + " · " + esc(v.reason) + "</div>"; }).join("") : '<p class="muted">Ninguno</p>') +
        "<h3>Tarjeta de puntos</h3><p class=\"muted\">" + (sm.sellos || 0) + (sm.sellos === 1 ? " sello entregado" : " sellos entregados") + " · " +
          ((sm.canjes && sm.canjes.cuentas) || 0) + (((sm.canjes && sm.canjes.cuentas) || 0) === 1 ? " canje" : " canjes") +
          (sm.canjes && num(sm.canjes.valor) ? " (" + ref(num(sm.canjes.valor)) + " en premios)" : "") + "</p>" +
        // Lo que las maids compraron en la tienda de Shibu (salió a cocina en Ref 0)
        (sm.premios ? "<h3>Premios de misiones (" + sm.premios.length + ")</h3>" + (sm.premios.length ? sm.premios.map(function (v) {
          return '<div class="muted">' + esc(v.quien || "") + " · " + fmtQ(v.qty) + " " + esc(v.premio) + " · " + ref(num(v.valor)) + " en la carta</div>";
        }).join("") : '<p class="muted">Ninguno</p>') : "") +
        "</div>";
      // Pestaña 2: Cerrar caja, por pasos (efectivo → bolívares en banco → divisas digitales → afuera → revisar)
      var steps = CSTEPS.filter(function (x) { return x.k !== 4 || OUTS.length; });
      var cie = '<div class="card cierre">' +
        (sm.open_orders ? '<div class="banner warn">' + (sm.open_orders === 1 ? "Hay 1 pedido abierto: cóbralo o anúlalo" : "Hay " + sm.open_orders + " pedidos abiertos: cóbralos o anúlalos") + " antes de revisar y cerrar.</div>" : "") +
        '<div class="csteps" role="tablist">' + steps.map(function (x, i) { return '<button type="button" data-cstep="' + x.k + '"><b>' + (i + 1) + "</b><span>" + x.t + "</span></button>"; }).join("") + "</div>" +
        '<p class="muted cstephelp" id="cstepHelp"></p><div id="cstepErr" class="banner warn hidden" role="alert"></div>' +
        '<table class="tbl arqueo"><thead><tr><th>Método</th><th class="r">Esperado</th><th>Contado</th></tr></thead><tbody>' + rows + "</tbody></table>" +
        (OUTS.length ? '<div data-s="4"><table class="tbl"><thead><tr><th>Producto</th><th class="r">Según sistema</th><th>Contado</th></tr></thead><tbody>' +
          OUTS.map(function (r) { return "<tr><td>" + esc(r.name) + '</td><td class="r">' + (r.active ? fmtQ(r.stock) + " " + esc(r.unit) : '<span class="muted">primer conteo</span>') +
            '</td><td><input class="icnt n" data-ing="' + r.id + '" inputmode="decimal" placeholder="' + esc(r.unit) + '" style="padding:6px 8px"></td></tr>'; }).join("") + "</tbody></table></div>" : "") +
        '<div data-s="5"><textarea id="cashNotes" placeholder="Notas del cierre (obligatorias si la diferencia pasa de Ref 5)" style="margin-top:10px"></textarea>' +
        '<div id="closeErr" class="banner warn hidden" role="alert"></div></div>' +
        // Pie fijo: la diferencia siempre a la vista y los botones para avanzar
        '<div class="cashfoot"><div id="cashTotalDiff" class="tot big"></div><div class="row between">' +
        '<button type="button" id="cstepBack">Atrás</button><button type="button" class="primary" id="cstepNext">Siguiente</button>' +
        '<button type="button" class="primary big hidden" id="doClose"' + (sm.open_orders ? " disabled" : "") + ">Revisar el cierre y enviarlo</button></div></div></div>";
      // Pestaña 3: Herramientas del turno
      var tools = '<div class="card"><div class="toolgrid">' +
        '<button type="button" id="cashOutBtn">Salida de caja</button>' +
        (U.charge ? '<button type="button" id="adelantoBtn">Salida · adelanto de sueldo</button>' : "") +
        (U.charge ? '<button type="button" id="buyBtn">Llegó mercancía</button>' : "") + '<button type="button" id="soldOut">Platos agotados</button><button type="button" id="invCount">Conteo de inventario</button>' +
        (U.charge ? '<button type="button" id="tabsBtn">Cuentas del personal</button><button type="button" id="uniBtn">Uniformes de hoy</button><button type="button" id="annBtn">Publicar aviso</button>' : "") + "</div></div>";
      // K4: caja de un turno anterior: se dice de qué día es y que hay que cerrarla con el conteo antes de cobrar lo de hoy
      h = (sm.vieja ? '<div class="banner warn">⚠ Esta caja quedó abierta desde ' + esc(cajaDesde(sm.opened_at)) + " (" + esc(sm.opened_by || "") +
          "). Ciérrala con el conteo de la gaveta antes de cobrar; después abre la caja de hoy con tu fondo.</div>" : "") +
        '<div class="ctabs" role="tablist"><button type="button" data-ctab="res">Resumen</button><button type="button" data-ctab="cierre">Cerrar caja</button><button type="button" data-ctab="tools">Herramientas</button></div>' +
        '<div data-cpanel="res">' + h + res + '</div><div data-cpanel="cierre">' + cie + '</div><div data-cpanel="tools">' + tools + "</div>";
      $("cashBody").innerHTML = h;
      cashRestore(keep || cierreGuardado(sm.id));
      cashTab(CASHTAB || "res"); cashStep(CSTEP || 1); cashDiff();
      if (!$("cashDlg").open) $("cashDlg").showModal();
      return;
    }
    h += '<div class="card"><div class="row">' + (U.charge ? '<button type="button" id="buyBtn" class="grow">Llegó mercancía</button>' : "") + '<button type="button" id="soldOut" class="grow">Platos agotados</button><button type="button" id="invCount" class="grow">Conteo de inventario</button>' +
      (U.charge ? '<button type="button" id="tabsBtn" class="grow">Cuentas del personal</button><button type="button" id="uniBtn" class="grow">Uniformes de hoy</button><button type="button" id="annBtn" class="grow">Publicar aviso</button>' : "") + "</div></div>";
    $("cashBody").innerHTML = h;
    if (!$("cashDlg").open) $("cashDlg").showModal();
  }).catch(fail);
}
// ---- Pestañas de la caja y pasos del cierre
var CASHTAB = "res", CSTEP = 1;
var CSTEP_OF = { efectivo_usd: 1, efectivo_bs: 1, pago_movil: 2, punto_juridico: 2, punto_natural: 2, punto_debito: 2, punto_credito: 2, zelle: 3, binance: 3, paypal: 3 };
// Los métodos del cierre: los de hoy y, si en el turno hubo cobros con punto débito o crédito (antes del 12/12), también esos
function cajaMetodos(sm) {
  return METHODS.concat(METODOS_VIEJOS.filter(function (m) { var x = sm && sm.methods && sm.methods[m[0]]; return !!x && Math.abs(num(x.amount)) >= 0.01; }));
}
var CSTEPS = [
  { k: 1, t: "Efectivo", help: "Cuenta la gaveta <b>sin mirar el sistema</b>: lo esperado y la diferencia se ven al final, en «Revisar y enviar». En dólares toca «contar billetes» y escribe cuántos hay de cada uno. Escribe los dos: <b>0 si no hay</b>." },
  { k: 2, t: "Bolívares en banco", help: "Pago móvil: lo que llegó hoy a la cuenta. Punto jurídico y punto natural: el total del <b>cierre de lote</b> de cada uno. Todo en <b>bolívares</b>. Los tres son obligatorios: <b>0 si no hubo</b>." },
  { k: 3, t: "Divisas digitales", help: "Zelle, Binance y PayPal: lo que llegó hoy." },
  { k: 4, t: "Afuera", help: "Cuenta lo que queda de los productos de afuera." },
  { k: 5, t: "Revisar y enviar", help: "Revisa la diferencia total. Si pasa de Ref 5, explica en la nota qué pasó." }];
// Con dos cajas (12/12) el cierre es uno solo: el efectivo de las dos gavetas se cuenta junto
function cashDosGavetas() {
  var cj = (CASH && CASH.cajas) || [];
  return cj.length > 1 ? " <b>Hoy se cobró en " + cj.map(esc).join(" y ") + ": cuenta el efectivo de las dos gavetas y escribe el total.</b>" : "";
}
function cashTab(t) {
  CASHTAB = t;
  document.querySelectorAll("#cashBody [data-ctab]").forEach(function (b) { b.classList.toggle("on", b.dataset.ctab === t); b.setAttribute("aria-selected", b.dataset.ctab === t ? "true" : "false"); });
  document.querySelectorAll("#cashBody [data-cpanel]").forEach(function (p) { p.classList.toggle("hidden", p.dataset.cpanel !== t); });
}
function cashSteps() { return Array.prototype.map.call(document.querySelectorAll("#cashBody [data-cstep]"), function (b) { return Number(b.dataset.cstep); }); }
// Conteo obligatorio (aprobado por Edgar el 3/12): efectivo $, efectivo Bs, punto débito y pago móvil se cuentan siempre (0 vale,
// vacío no). Antes de pasar del paso donde están, la tablet no avanza y dice qué falta; la base tampoco cierra sin ellos.
var CONTEO_OBLIGATORIO = ["efectivo_usd", "efectivo_bs", "punto_juridico", "punto_natural", "pago_movil"];
// Los que faltan por contar (de los pasos antes de «hasta», o todos)
function faltaContar(hasta) {
  return CONTEO_OBLIGATORIO.filter(function (k) {
    var i = document.querySelector('#cashBody .cnt[data-m="' + k + '"]');
    return i && (hasta == null || CSTEP_OF[k] < hasta) && i.value.trim() === "";
  });
}
function faltaTxt(lista) {
  var n = lista.map(function (k) { var m = minfo(k); return m ? m[1] : k; });
  return n.length === 1 ? n[0] : n.slice(0, -1).join(", ") + " y " + n[n.length - 1];
}
// Al escribir lo que faltaba, deja de estar marcado; si ya no falta nada, se van los avisos
function faltaRevisar(el) {
  if (!el.classList.contains("need") || el.value.trim() === "") return;
  el.classList.remove("need");
  var resto = Array.prototype.map.call(document.querySelectorAll("#cashBody .arqueo .cnt.need"), function (i) { return i.dataset.m; });
  faltaMarcar(resto);
  var ce = $("closeErr"); if (ce && !faltaContar().length && /Falta contar/.test(ce.textContent)) ce.classList.add("hidden");
}
// Marca lo que falta y lo dice junto a los pasos; con todo contado, lo quita
function faltaMarcar(lista) {
  document.querySelectorAll("#cashBody .arqueo .cnt").forEach(function (i) { i.classList.toggle("need", lista.indexOf(i.dataset.m) >= 0); });
  var be = $("cstepErr"); if (!be) return;
  be.innerHTML = lista.length ? "<b>Falta contar " + esc(faltaTxt(lista)) + ".</b> Escribe lo contado" + (lista.length === 1 ? "" : " en cada uno") + " (0 si no hay nada): no se puede dejar en blanco." : "";
  be.classList.toggle("hidden", !lista.length);
}
function cashStep(n) {
  var list = cashSteps(); if (!list.length) return;
  if (list.indexOf(n) < 0) n = list[0];
  // No se pasa de un paso con algo obligatorio sin contar: se queda (o vuelve) en el primero que falta y dice qué
  var falta = faltaContar(n);
  if (falta.length) {
    var donde = Math.min.apply(null, falta.map(function (k) { return CSTEP_OF[k]; }));
    if (n > donde) {
      if (CSTEP !== donde) cashStep(donde);
      faltaMarcar(falta);
      var f0 = document.querySelector('#cashBody .cnt[data-m="' + falta[0] + '"]'); if (f0) f0.focus();
      return;
    }
  }
  var be0 = $("cstepErr"); if (be0) be0.classList.add("hidden");
  // «Revisar y enviar»: primero se guarda en la base el conteo del efectivo y recién entonces llega lo esperado. Con pedidos
  // abiertos no (auditoría del 30/11, K3; la base tampoco): el conteo ciego se gastaba y todo lo cobrado después salía en rojo.
  if (n === list[list.length - 1] && !BLIND.revealed) {
    if (CASH && num(CASH.open_orders)) {
      notice((num(CASH.open_orders) === 1 ? "Hay 1 pedido abierto: cóbralo o anúlalo" : "Hay " + num(CASH.open_orders) + " pedidos abiertos: cóbralos o anúlalos") +
        " antes de revisar el cierre. Al revisar se guarda el conteo del efectivo y ya no se puede volver a contar a ciegas.", "err");
      return;
    }
    cashReveal(n); return;
  }
  CSTEP = n;
  document.querySelectorAll("#cashBody [data-s]").forEach(function (el) { el.classList.toggle("offstep", n !== 5 ? Number(el.dataset.s) !== n : el.dataset.s === "4"); });
  document.querySelectorAll("#cashBody [data-cstep]").forEach(function (b) { b.classList.toggle("on", Number(b.dataset.cstep) === n); });
  var st = CSTEPS.find(function (x) { return x.k === n; }); $("cstepHelp").innerHTML = st ? st.help + (n === 1 ? cashDosGavetas() : "") : "";
  var last = n === list[list.length - 1];
  var card = document.querySelector("#cashBody .cierre"); if (card) card.classList.toggle("blind", !BLIND.revealed);
  cashCiego();
  if (typeof cashDiff === "function" && $("cashTotalDiff")) cashDiff();
  $("cstepBack").classList.toggle("invisible", n === list[0]); $("cstepNext").classList.toggle("hidden", last); $("doClose").classList.toggle("hidden", !last);
  cashDoneMarks();
}
// Cierre ciego: el efectivo se cuenta sin ver lo esperado ni la diferencia; todo se ve al llegar a «Revisar y enviar».
// Desde el 29/11 la base no le da a la tablet el efectivo esperado hasta que se guarda ese primer conteo (pos_cash_blind);
// si después se cambia lo contado, el correo del cierre muestra los dos conteos (aunque se recargue la página).
var BLIND = { session: null, revealed: false };
// En el resumen tampoco se ven hasta entonces los totales con los que se deduce el efectivo (revisión del 25/11: «Bolívares
// de hoy» menos pago móvil y punto daba el efectivo en Bs; las ventas y el servicio, el efectivo en total)
function ciego(html) { return '<span data-ciego="si">' + html + '</span><span data-ciego="no" class="muted" style="font-size:13px">se ve al revisar</span>'; }
function cashCiego() {
  document.querySelectorAll("#cashBody [data-ciego]").forEach(function (el) { el.classList.toggle("hidden", (el.dataset.ciego === "si") !== BLIND.revealed); });
}
// Lo contado por método, tal como está escrito
function cashCounted() {
  var c = {}; document.querySelectorAll("#cashBody .cnt").forEach(function (i) { if (i.value.trim() !== "") c[i.dataset.m] = num(i.value); });
  return c;
}
function cashReveal(n) {
  if (BLIND.busy) return;
  if (!confirm("¿Terminaste de contar el efectivo? Al revisar se guarda este conteo y recién entonces se ve lo esperado. Si después lo cambias, en el correo salen los dos conteos.")) return;
  var keep = cashKeep(); BLIND.busy = true;
  rpc("pos_cash_blind", { p_counted: cashCounted() }).then(function () { BLIND.revealed = true; CSTEP = n; return openCash(keep); })
    .catch(fail).then(function () { BLIND.busy = false; });
}
// Lo escrito en el cierre (conteos, billetes, afuera y la nota), para no perderlo al redibujar
function cashKeyOf(i) { return i.id || i.className.split(" ")[0] + ":" + (i.dataset.m || i.dataset.den || i.dataset.ing); }
function cashKeep() {
  var k = {}; document.querySelectorAll("#cashBody .cnt, #cashBody .bcnt, #cashBody .icnt, #cashNotes").forEach(function (i) { if (i.value !== "") k[cashKeyOf(i)] = i.value; });
  return k;
}
// Lo escrito en el cierre también se guarda en la tablet (auditoría del 30/11, K6) y vuelve cada vez que se abre «Caja»: al
// cobrar a un cliente, registrar una salida, escribir la tasa, recargar la página o tras el bloqueo por inactividad ya no se borra
// lo contado. Se borra al cerrar la caja (y no sirve para otro turno).
function cierreGuardar() { if (CASH) try { localStorage.setItem("pos-cierre", JSON.stringify({ s: CASH.id, k: cashKeep(), at: Date.now() })); } catch (e) {} }
function cierreGuardado(sid) { try { var x = JSON.parse(localStorage.getItem("pos-cierre") || "null"); return x && x.s === sid ? x.k : null; } catch (e) { return null; } }
function cierreBorrar() { try { localStorage.removeItem("pos-cierre"); } catch (e) {} }
function cashRestore(k) {
  if (!k) return;
  document.querySelectorAll("#cashBody .cnt, #cashBody .bcnt, #cashBody .icnt, #cashNotes").forEach(function (i) { var key = cashKeyOf(i); if (key in k) i.value = k[key]; });
  var br = document.querySelector("#cashBody [data-billrow]");
  if (br && Array.prototype.some.call(br.querySelectorAll(".bcnt"), function (i) { return i.value !== ""; })) br.classList.remove("hidden");
}
// Un paso queda con ✓ cuando todo lo que tenía dinero esperado ya está contado
function cashDoneMarks() {
  document.querySelectorAll("#cashBody [data-cstep]").forEach(function (b) {
    var k = Number(b.dataset.cstep), ok;
    // En el cierre ciego no se sabe si hubo efectivo: se pide contarlo siempre
    // Lo obligatorio (efectivo $ y Bs, los dos puntos y pago móvil) se cuenta siempre, aunque no haya nada esperado
    if (k <= 3) ok = cajaMetodos(CASH).filter(function (m) { return CSTEP_OF[m[0]] === k; }).every(function (m) { var i = document.querySelector('#cashBody .cnt[data-m="' + m[0] + '"]');
      return !i || i.value.trim() !== "" || (CONTEO_OBLIGATORIO.indexOf(m[0]) < 0 && !(CASH && CASH.ciego && k === 1) && Math.abs(EXPECTED[m[0]] || 0) < 0.01); });
    else if (k === 4) ok = Array.prototype.every.call(document.querySelectorAll("#cashBody .icnt"), function (i) { return i.value.trim() !== ""; });
    else ok = false;
    b.classList.toggle("done", !!ok);
  });
}
$("cashBody").addEventListener("click", function (e) {
  var tb = e.target.closest("[data-ctab]"); if (tb) { cashTab(tb.dataset.ctab); return; }
  var sb2 = e.target.closest("[data-cstep]"); if (sb2) { cashStep(Number(sb2.dataset.cstep)); return; }
  if (e.target.closest("#cstepNext")) { var l = cashSteps(); cashStep(l[Math.min(l.length - 1, l.indexOf(CSTEP) + 1)]); $("cashDlg").scrollTop = 0; return; }
  if (e.target.closest("#cstepBack")) { var l2 = cashSteps(); cashStep(l2[Math.max(0, l2.indexOf(CSTEP) - 1)]); $("cashDlg").scrollTop = 0; return; }
  var id = e.target.id;
  if (id === "setRate") {
    // K7 (auditoría del 30/11): en la tasa el punto es siempre el decimal («289.561» es 289,561, no 289 mil) y el botón dice cómo
    // se leyó antes de guardar. La base no acepta una que se aleje más de 20 % de la última del BCV.
    ask({ title: "Tasa del euro BCV (Bs por 1 €)", help: "Escribe la tasa oficial de hoy. El punto o la coma es el decimal: 289.56 o 289,56.", value: ST.rate || "", type: "number",
          leer: function (v) { var r = numTasa(v); return String(v).trim() === "" ? { ok: false } : r > 0 ? { ok: true, texto: "Guardar " + tasaTxt(r) } : { ok: false, texto: "Escríbela con un solo decimal" }; }
    }).then(function (v) {
      if (v === null) return; var r = numTasa(v);
      if (!(r > 0)) { toast("Esa tasa no se entiende: escríbela con un solo separador decimal (ej.: 289,56)", true); return; }
      return rpc("pos_set_rate", { p_rate: r, p_source: "manual" }).then(function () { toast("Tasa guardada: " + tasaTxt(r)); openCash(); });
    }).catch(fail);
  } else if (id === "openCash") {
    rpc("pos_cash_open", { p_usd: num($("fUsd").value), p_bs: num($("fBs").value) }).then(function () { toast("Caja abierta"); openCash(); }).catch(fail);
  } else if (id === "uniBtn") { openUniforms();
  } else if (id === "annBtn") { publishAnnouncement();
  } else if (id === "tabsBtn") { openTabs();
  } else if (id === "buyBtn") { openPurchase();
  } else if (id === "cashOutBtn") { cashOut();
  } else if (id === "adelantoBtn") { adelanto();
  } else if (e.target.dataset.anular) { anularSalida(Number(e.target.dataset.anular));
  } else if (e.target.dataset.bills) { var br = document.querySelector("#cashBody [data-billrow]"); if (br) { br.classList.toggle("hidden"); var f = br.querySelector(".bcnt"); if (f && !br.classList.contains("hidden")) f.focus(); }
  } else if (e.target.dataset.see) { var lt = document.querySelector('#cashBody [data-list="' + e.target.dataset.see + '"]'); if (lt) lt.classList.toggle("hidden");
  } else if (id === "soldOut") { openSoldOut();
  } else if (id === "invCount") { openCount();
  } else if (id === "doClose") {
    var counted = cashCounted();
    var inv = {}, missing = 0; document.querySelectorAll("#cashBody .icnt").forEach(function (i) { if (i.value.trim() !== "") inv[i.dataset.ing] = num(i.value); else missing++; });
    if (missing && !confirm("Faltan " + missing + " productos de afuera por contar. ¿Seguir sin contarlos?")) return;
    var td = cashDiff();
    // Conteo obligatorio (3/12): sin efectivo $, efectivo Bs, punto débito y pago móvil no se cierra (antes: «¿Seguir así?»)
    var falta = faltaContar();
    if (falta.length) {
      var ce0 = $("closeErr");
      ce0.innerHTML = "<b>Falta contar " + esc(faltaTxt(falta)) + ".</b> Escribe lo contado" + (falta.length === 1 ? "" : " en cada uno") + " (0 si no hay nada) y vuelve a tocar el botón.";
      ce0.classList.remove("hidden"); faltaMarcar(falta);
      var f1 = document.querySelector('#cashBody .cnt[data-m="' + falta[0] + '"]'); if (f1) { f1.scrollIntoView({ block: "center" }); f1.focus(); }
      return;
    }
    // K5 (auditoría del 30/11): la nota se pide también si un solo método no cuadra por más de Ref 5 aunque la suma dé cero (un
    // faltante en efectivo tapado con bolívares de más en pago móvil)
    if ((Math.abs(td.total) > 5 || td.malos.length) && $("cashNotes").value.trim().length < 5) {
      // Antes era un aviso de 2 segundos y parecía que el botón no hacía nada: ahora queda escrito junto al botón
      var ce = $("closeErr");
      ce.innerHTML = "<b>Falta la nota para cerrar.</b> " + (Math.abs(td.total) > 5 ? "La caja no cuadra por " + esc(ref(Math.abs(td.total))) + " (" + (td.total > 0 ? "sobra" : "falta") + ")."
          : "Aunque la diferencia total da " + esc(ref(Math.abs(td.total))) + ", no cuadra " + esc(td.malos.map(function (x) { return x.txt; }).join(" ni ")) + ".") +
        " Escribe en «Notas del cierre» qué pasó (ej.: vuelto dado por pago móvil, propina, error al cobrar) y vuelve a tocar el botón.";
      ce.classList.remove("hidden"); $("cashNotes").classList.add("need");
      $("cashNotes").scrollIntoView({ block: "center" }); $("cashNotes").focus(); return;
    }
    $("closeErr").classList.add("hidden");
    counted._inv = inv; var bb = billBreakdown(); if (bb) counted._billetes = bb.detail;
    closing = { counted: counted, notes: $("cashNotes").value.trim() };
    rpc("pos_cash_preview", { p_counted: counted, p_notes: closing.notes }).then(function (d) {
      closing.recipients = d.recipients || "";
      $("repBody").innerHTML = window.IchirakuReporte ? window.IchirakuReporte.reportHtml(d) : "<pre>" + esc(JSON.stringify(d, null, 2)) + "</pre>";
      $("repSend").textContent = closing.recipients ? "Cerrar caja y enviar por correo" : "Cerrar caja e imprimir (no hay correos configurados)";
      $("repErr").textContent = ""; $("repDlg").showModal(); $("repBody").scrollTop = 0;
    }).catch(fail);
  }
});
// ---- Avisos del restaurante: se muestran al entrar o al llegar, y cada uno se confirma con «Entendido»
var annWho = null;
function showAnnouncements(who) {
  q(sb.rpc("pos_announcements", { p_emp: who.id, p_pin: who.pin })).then(function (list) {
    if (!list || !list.length) return;
    annWho = who; drawAnn(list); $("annDlg").showModal();
  }).catch(function () { /* sin avisos: no bloquea el trabajo */ });
}
function drawAnn(list) {
  $("annBody").innerHTML = list.map(function (a) {
    return '<div class="ann" data-ann="' + a.id + '"><h3>' + esc(a.title) + "</h3>" + (a.body ? "<p>" + esc(a.body) + "</p>" : "") +
      "<small>" + esc(a.by || "") + " · " + new Date(a.at).toLocaleDateString("es-VE", { day: "2-digit", month: "2-digit" }) + '</small><button type="button" class="primary" data-annok="' + a.id + '">Entendido ✓</button></div>';
  }).join("");
  $("annLeft").textContent = list.length + (list.length === 1 ? " aviso" : " avisos");
}
$("annBody").addEventListener("click", function (e) {
  var b = e.target.closest("[data-annok]"); if (!b || !annWho) return; b.disabled = true;
  q(sb.rpc("pos_announcement_read", { p_emp: annWho.id, p_pin: annWho.pin, p_id: Number(b.dataset.annok) })).then(function () {
    var card = b.closest(".ann"); card.remove(); var left = document.querySelectorAll("#annBody .ann").length;
    $("annLeft").textContent = left ? left + (left === 1 ? " aviso" : " avisos") : "";
    if (!left) { $("annDlg").close(); toast("Avisos leídos ✓"); }
  }).catch(function (err) { b.disabled = false; toast(errMsg(err), true); });
});
$("annLater").addEventListener("click", function () { $("annDlg").close(); });
function publishAnnouncement() {
  ask({ title: "Nuevo aviso: título", help: "Lo verá cada persona al entrar con su PIN o al marcar su llegada, y debe tocar «Entendido».", value: "" }).then(function (t) {
    if (t === null || t.trim().length < 2) return;
    ask({ title: "Detalle del aviso (opcional)", help: "Qué cambia, desde cuándo y qué hay que hacer.", value: "" }).then(function (body) {
      if (body === null) return;
      ask({ title: "¿Para quién?", help: "Escribe: todos, sala o cocina.", value: "todos" }).then(function (aud) {
        if (aud === null) return; aud = String(aud).trim().toLowerCase(); if (["todos", "sala", "cocina"].indexOf(aud) < 0) aud = "todos";
        rpc("pos_announcement_create", { p_title: t.trim(), p_body: body.trim(), p_audience: aud, p_days: 7 }).then(function () { toast("Aviso publicado para " + aud); }).catch(fail);
      });
    });
  });
}
// ---- Uniformes de hoy (cuentan para el servicio por rendimiento)
function openUniforms() {
  rpc("pos_uniform_list", {}).then(function (list) {
    $("uniBody").innerHTML = (list || []).length ? list.map(function (p) {
      return '<div class="unirow" data-uni="' + p.id + '"><b>' + esc(p.name) + '</b><button type="button" class="yes' + (p.ok === true ? " on" : "") + '" data-ok="1">✓ Con uniforme</button>' +
        '<button type="button" class="no' + (p.ok === false ? " on" : "") + '" data-ok="0">✗ Sin uniforme</button></div>';
    }).join("") : '<p class="muted">Nadie ha marcado llegada hoy todavía (botón «Marcar llegada o salida» en la pantalla de PIN).</p>';
    $("uniDlg").showModal();
  }).catch(fail);
}
$("uniBody").addEventListener("click", function (e) {
  var b = e.target.closest("[data-ok]"); if (!b) return; var row = b.closest("[data-uni]"), ok = b.dataset.ok === "1";
  var go = function (note) {
    rpc("pos_uniform_set", { p_target: Number(row.dataset.uni), p_ok: ok, p_note: note || "" }).then(function () {
      row.querySelectorAll("button").forEach(function (x) { x.classList.toggle("on", x === b); });
    }).catch(fail);
  };
  if (ok) go(""); else ask({ title: "¿Qué faltó del uniforme?", help: "Ej.: delantal, gorro, camisa.", value: "" }).then(function (n) { if (n !== null) go(n); });
});
$("uniClose").addEventListener("click", function () { $("uniDlg").close(); });
// Bolívares sin dormir: cuánto entró hoy en Bs, para cambiarlo o usarlo en compras antes de que pierda valor
function bsReminder() {
  var bsTot = ["efectivo_bs", "pago_movil", "punto_juridico", "punto_natural", "punto_debito", "punto_credito"].reduce(function (a, k) { return a + (EXPECTED[k] || 0); }, 0);
  if (bsTot < 1 || !ST.rate) return "";
  return '<div class="banner warn" style="margin-top:10px"><span><b>Bolívares de hoy: ' + bs(Math.round(bsTot * 100) / 100) + "</b> (≈ " + ref(bsTot / ST.rate) + " a la tasa de hoy). " +
    "Conviene cambiarlos a divisas o usarlos en compras hoy mismo para que no pierdan valor.</span></div>";
}
// ---- Arqueo inteligente: diferencia en vivo, moneda equivocada y total en Ref
var CASH = null, EXPECTED = {};
// Un monto con su moneda según el método («Bs 15.000,00» o «$ 20,00»)
function monto(method, n) { var m = minfo(method); return m && m[2] === "BS" ? bs(n) : "$ " + nf2.format(n || 0); }
function cashDiff() {
  var rate = ST && ST.rate, total = 0, uncounted = 0, malos = [];
  cajaMetodos(CASH).forEach(function (m) {
    var inp = document.querySelector('#cashBody .cnt[data-m="' + m[0] + '"]'), cell = document.querySelector('#cashBody [data-diff="' + m[0] + '"]');
    if (!inp || !cell) return;
    var exp = EXPECTED[m[0]] || 0, raw = inp.value.trim(), isBs = m[2] === "BS";
    // Cómo se leyó lo escrito («253.550,56» → Bs 253.550,56): se ve aun en el cierre ciego
    var li = document.querySelector('#cashBody [data-leido="' + m[0] + '"]'); if (li) li.textContent = raw === "" ? "" : "Se lee: " + (isBs ? "Bs " : "$ ") + nf2.format(num(raw));
    if (raw === "") { cell.innerHTML = ""; if (Math.abs(exp) > 0.009) uncounted++; return; }
    var c = num(raw), d = Math.round((c - exp) * 100) / 100, dRef = isBs ? (rate ? d / rate : 0) : d;
    total += dRef;
    if (Math.abs(dRef) > 5) malos.push({ m: m[0], txt: m[1] + " (" + (d > 0 ? "sobra " : "falta ") + (isBs ? "Bs " : "$ ") + nf2.format(Math.abs(d)) + ")" });
    var neg = exp < -0.009 ? '<div class="cwarn">⚠ El esperado es negativo: se registraron vueltos en efectivo ' + (isBs ? "en bolívares" : "en dólares") + ' que no salieron de esta gaveta. Si los diste por pago móvil o en otra moneda, explícalo en las notas.</div>' : "";
    var warn = neg + (isBs && exp > 1000 && c > 0 && c < exp / 50 ? '<div class="cwarn">⚠ ¿Lo escribiste en dólares? Este método se cuenta en <b>bolívares</b> (≈ Bs ' + nf2.format(rate ? c * rate : 0) + ").</div>" : "");
    cell.innerHTML = (Math.abs(d) < 0.01 ? '<span class="ok">✓ cuadra</span>' : '<span class="' + (d > 0 ? "plus" : "minus") + '">' + (d > 0 ? "sobra " : "falta ") + (isBs ? "Bs " : "$ ") + nf2.format(Math.abs(d)) +
      (isBs && rate ? " (≈ Ref " + nf2.format(Math.abs(dRef)) + ")" : "") + "</span>") + warn;
  });
  var box = $("cashTotalDiff");
  // Con un método que no cuadra, la suma en cero no sale en verde (K5)
  if (box) box.innerHTML = !BLIND.revealed ? '<span>Diferencia total</span><span class="muted" style="font-size:16px">se ve al revisar</span>'
    : '<span>Diferencia total</span><span class="' + (malos.length ? "minus" : Math.abs(total) < 0.5 ? "ok" : total > 0 ? "plus" : "minus") + '">' +
      (Math.abs(total) < 0.005 ? "Ref 0,00" + (malos.length ? " · no cuadra por método" : " ✓") : (total > 0 ? "+" : "−") + ref(Math.abs(total))) + "</span>";
  return { total: Math.round(total * 100) / 100, uncounted: uncounted, malos: malos };
}
// Arqueo por billetes: cuántos de cada uno → total del efectivo $ (y el detalle queda en el cierre)
var BILLS = [100, 50, 20, 10, 5, 1, 0];
function billBreakdown() {
  var out = {}, total = 0, any = false;
  document.querySelectorAll("#cashBody .bcnt").forEach(function (i) { if (i.value.trim() === "") return; any = true; var d = Number(i.dataset.den), v = num(i.value); out[d ? "$" + d : "otros"] = v; total += d ? d * v : v; });
  return any ? { total: Math.round(total * 100) / 100, detail: out } : null;
}
$("cashBody").addEventListener("input", function (e) {
  // Fondo de caja: el botón dice cómo se leyó lo escrito («15.000» → Bs 15.000,00)
  if (e.target.id === "fUsd" || e.target.id === "fBs") {
    var fu = num($("fUsd").value), fb = num($("fBs").value);
    $("openCash").textContent = fu || fb ? "Abrir caja con fondo de $ " + nf2.format(fu) + " y Bs " + nf2.format(fb) : "Abrir caja";
    return;
  }
  if (e.target.id === "cashNotes" && e.target.value.trim().length >= 5) { e.target.classList.remove("need"); var ce = $("closeErr"); if (ce) ce.classList.add("hidden"); }
  if (e.target.classList.contains("bcnt")) { var b = billBreakdown(), c = document.querySelector('#cashBody .cnt[data-m="efectivo_usd"]'); if (c) c.value = b ? b.total.toFixed(2) : ""; cashDiff(); cashDoneMarks(); if (c) faltaRevisar(c); cierreGuardar(); return; }
  if (e.target.classList.contains("cnt")) { cashDiff(); faltaRevisar(e.target); }
  if (e.target.classList.contains("cnt") || e.target.classList.contains("icnt") || e.target.classList.contains("bcnt")) cashDoneMarks();
  if (e.target.id === "cashNotes" || /\b(cnt|icnt|bcnt)\b/.test(e.target.className)) cierreGuardar();
});
// Salida de caja (auditoría del 30/11, K8): la moneda se elige con dos botones ($ / Bs) y no escrita a mano («bolos» se tomaba
// como dólares), y antes de guardar se pregunta «¿Registrar salida de Bs 500,00 por …?». Una salida mal hecha se anula con motivo.
// Un adelanto de sueldo va por «Salida · adelanto de sueldo» (D9); si el motivo lo parece, se pregunta y se pasa ahí.
function cashOut() {
  ask({ title: "Salida de caja: monto", help: "Dinero que sale del cajón (pago delivery semanal, compras). Un adelanto de sueldo va en «Salida · adelanto de sueldo». Escribe el monto; después eliges si es en $ o Bs.", value: "", type: "number" }).then(function (a) {
    if (a === null || !(num(a) > 0)) return;
    ask({ title: "¿En qué moneda salió?", help: "Monto: " + nf2.format(num(a)) + ". Toca si salió en dólares o en bolívares.",
          botones: [["efectivo_usd", "$ " + nf2.format(num(a)) + " (dólares)"], ["efectivo_bs", "Bs " + nf2.format(num(a)) + " (bolívares)"]] }).then(function (method) {
      if (method === null) return;
      ask({ title: "Motivo de la salida", help: "Ej.: Pago delivery semanal, compra de hielo.", value: "" }).then(function (why) {
        if (why === null) return;
        if (/adelant|quincena|sueldo|pr[eé]stamo/i.test(why)) {
          return ask({ title: "¿Es un adelanto de sueldo?", help: "Un adelanto queda en la cuenta de la persona para descontárselo del bono o de la quincena, y no cuenta como gasto.",
                       botones: [["si", "Sí: elegir a la persona"], ["no", "No, es otra salida"]] }).then(function (r) {
            if (r === "si") return adelanto({ amount: num(a), method: method });
            if (r === "no") return salidaFoto(a, method, why);
          });
        }
        salidaFoto(a, method, why);
      });
    });
  });
}
function salidaFoto(a, method, why) {
  askPhoto("Foto de la factura o recibo").then(function (ph) {
    if (ph === null) return; // canceló
    if (!confirm("¿Registrar salida de " + monto(method, num(a)) + " por " + why.trim() + "?")) return;
    uploadFactura(ph).then(function (path) {
      if (path === null) return;
      var args = { p_method: method, p_amount: num(a), p_reason: why }; if (path) args.p_photo = path;
      rpc("pos_cash_out", args).then(function () { toast("Salida registrada: " + monto(method, num(a)) + (path ? " con su foto" : "")); openCash(); }).catch(fail);
    });
  });
}
// Salida de caja · adelanto de sueldo (auditoría del 3/12, D9): se elige a la persona; el dinero sale de la gaveta y queda en su
// cuenta (se le descuenta del bono del servicio o de la quincena). No es un gasto: ya está dentro de la nómina.
// pre: {amount, method} si ya se escribieron en «Salida de caja».
function adelanto(pre) {
  return rpc("pos_tabs_list").then(function (list) {
    var gente = (list || []).filter(function (x) { return x.id; });
    if (!gente.length) { toast("No hay personal para elegir", true); return; }
    return ask({ title: "Adelanto de sueldo: ¿a quién?", help: "Sale de la gaveta y queda en su cuenta: se le descuenta del bono del servicio o de la quincena.",
                 botones: gente.map(function (x) { return [String(x.id), x.name + (num(x.balance) > 0 ? " · debe " + ref(x.balance) : "")]; }) }).then(function (v) {
      if (v === null) return;
      var quien = gente.find(function (x) { return String(x.id) === v; }); if (!quien) return;
      var pMonto = pre ? Promise.resolve(pre.amount) : ask({ title: "Adelanto a " + quien.name + ": monto", help: "Escribe el monto; después eliges si es en $ o Bs.", value: "", type: "number" });
      return pMonto.then(function (a) {
        if (a === null || !(num(a) > 0)) return;
        var pMet = pre ? Promise.resolve(pre.method) : ask({ title: "¿En qué moneda salió?", help: "Adelanto a " + quien.name + " de " + nf2.format(num(a)) + ". Toca si salió en dólares o en bolívares.",
          botones: [["efectivo_usd", "$ " + nf2.format(num(a)) + " (dólares)"], ["efectivo_bs", "Bs " + nf2.format(num(a)) + " (bolívares)"]] });
        return pMet.then(function (method) {
          if (method === null) return;
          if (!confirm("¿Dar un adelanto de " + monto(method, num(a)) + " a " + quien.name + "? Sale de la gaveta y queda en su cuenta para descontárselo.")) return;
          return rpc("pos_cash_out", { p_method: method, p_amount: num(a), p_reason: "Adelanto de sueldo a " + quien.name, p_adelanto_de: quien.id }).then(function () {
            toast("Adelanto registrado: " + monto(method, num(a)) + " a " + quien.name + " (queda en su cuenta)"); openCash();
          });
        });
      });
    });
  }).catch(fail);
}
// Anular una salida del turno con motivo: deja de restarse de lo esperado y queda en el registro y en el correo del cierre
function anularSalida(id) {
  var o = ((CASH && CASH.outs) || []).find(function (x) { return x.id === id; }); if (!o) return;
  var cual = monto(o.method, num(o.amount)) + " por " + o.reason;
  ask({ title: "Anular la salida", help: "Salida de " + cual + " (" + (o.by || "") + "). Deja de restarse de lo esperado; queda en el registro y en el cierre con el motivo." +
          (o.adelanto ? " El adelanto también se anula en su cuenta." : ""),
        chips: ["Se registró dos veces", "Era en otra moneda", "El monto estaba mal"], value: "", required: 3, max: 120 }).then(function (why) {
    if (why === null || !confirm("¿Anular la salida de " + cual + "?")) return;
    rpc("pos_cash_out_void", { p_payment: id, p_reason: why }).then(function () { toast("Salida anulada: " + monto(o.method, num(o.amount))); openCash(); }).catch(fail);
  });
}
// ---- Caja de un turno anterior (auditoría del 30/11, K4)
// Día del turno: como pos_dia_turno en la base (hora de Caracas; antes de las 6 a. m. cuenta el día anterior)
function diaTurno(ts) { return new Date(new Date(ts).getTime() - 10 * 3600e3).toISOString().slice(0, 10); }
function fechaCorta(ts) { var d = new Date(new Date(ts).getTime() - 4 * 3600e3).toISOString(); return d.slice(8, 10) + "/" + d.slice(5, 7); }
// La hora si se abrió hoy; si es de otro día, también el día («el sáb 28/11, 06:02 p. m.»). En hora de Caracas.
function cajaDesde(ts) {
  var t = new Date(ts), h = t.toLocaleTimeString("es-VE", { hour: "2-digit", minute: "2-digit", timeZone: "America/Caracas" });
  if (new Date(t.getTime() - 4 * 3600e3).toISOString().slice(0, 10) === today()) return h;
  return "el " + t.toLocaleDateString("es-VE", { weekday: "short", timeZone: "America/Caracas" }).replace(/\.$/, "") + " " + fechaCorta(ts) + ", " + h;
}
// Al entrar alguien que cobra con la caja de un turno anterior abierta, primero se le pide cerrarla con el conteo (se abre «Caja»
// en «Cerrar caja»). sinAviso: el que llama dice él mismo por qué (al intentar cobrar).
function cajaVieja(sinAviso) {
  return refreshState().then(function () {
    if (!U || !U.charge || !ST.session || !ST.session.vieja) return;
    return openCash(null, "cierre").then(function () {
      if (!sinAviso) toast("La caja quedó abierta desde " + cajaDesde(ST.session.opened_at) + ": ciérrala con el conteo antes de cobrar", true);
    });
  }).catch(function () { /* sin conexión: la base igual no deja cobrar lo de hoy en esa caja */ });
}

// Cierre: primero se revisa el reporte completo; al confirmar se cierra y se envía al correo (sin papel)
var closing = null;
function repBack() { $("repDlg").close(); }
$("repBack").addEventListener("click", repBack); $("repBack2").addEventListener("click", repBack);
$("repSend").addEventListener("click", function () {
  if (!closing) return; $("repSend").disabled = true;
  rpc("pos_cash_close", { p_counted: closing.counted, p_notes: closing.notes }).then(function () {
    cierreBorrar();
    $("repDlg").close(); $("cashDlg").close();
    toast(closing.recipients ? "Caja cerrada. El cierre llegará al correo: " + closing.recipients : "Caja cerrada. Cierre enviado a la impresora.");
    refreshState();
  }).catch(function (e) { $("repErr").textContent = errMsg(e); }).then(function () { $("repSend").disabled = false; });
});

// ---------------------------------------------------------------- Cuentas del personal
var tabSel = null;
function openTabs() {
  rpc("pos_tabs_list").then(function (t) {   // con el PIN de quien cobra: sin él la base no da las deudas
    TABS = t || []; tabSel = null; show("tabPay", false);
    $("tabBody").innerHTML = TABS.map(function (x) {
      var over = num(x.balance) >= num(x.limit);
      return '<button type="button" data-tab="' + x.id + '"><span><b>' + esc(x.name) + "</b><small>" + esc(x.full_name) + " · tope " + ref(x.limit) + '</small></span><b class="n" style="color:' + (over ? "var(--danger)" : num(x.balance) > 0 ? "inherit" : "var(--ok)") + '">' + (num(x.balance) > 0 ? "debe " + ref(x.balance) : "al día") + "</b></button>";
    }).join("");
    $("tabMethod").innerHTML = METHODS.map(function (m) { return '<option value="' + m[0] + '"' + (m[2] === "BS" && !ST.rate ? " disabled" : "") + ">" + m[1] + "</option>"; }).join("");
    if (!$("tabDlg").open) $("tabDlg").showModal();
  }).catch(fail);
}
$("tabBody").addEventListener("click", function (e) {
  var b = e.target.closest("[data-tab]"); if (!b) return; tabSel = TABS.find(function (x) { return x.id === Number(b.dataset.tab); });
  $("tabWho").textContent = "Abono de " + tabSel.name + " · debe " + ref(tabSel.balance); $("tabAmt").value = ""; $("tabErr").textContent = "";
  show("tabPay", true); tabLeido(); $("tabAmt").focus();
});
// El botón dice cómo se leyó el monto («15.000» → Bs 15.000,00) antes de registrarlo
function tabLeido() { var v = $("tabAmt").value.trim(); $("tabOk").textContent = v ? "Registrar abono de " + monto($("tabMethod").value, num(v)) : "Registrar abono"; }
$("tabAmt").addEventListener("input", tabLeido); $("tabMethod").addEventListener("change", tabLeido);
$("tabOk").addEventListener("click", function () {
  var b = $("tabOk"); if (!tabSel || b.disabled) return; var amt = num($("tabAmt").value); if (!(amt > 0)) { $("tabErr").textContent = "Escribe el monto."; return; }
  var quien = tabSel, pago = [{ method: $("tabMethod").value, amount: amt, reference: "" }];
  // Mientras se guarda el botón queda apagado (revisión del 25/11: un doble toque anotaba dos abonos); y si el abono llega
  // dos veces a la base (reintento), el id de la operación hace que se anote una sola vez
  b.disabled = true; $("tabErr").textContent = "";
  rpc("pos_tab_pay", { p_tab: quien.id, p_payments: pago, p_device: devName() || "Sin nombre", p_op: opId("abono", [quien.id, pago]) }).then(function (r) {
    opListo("abono");
    toast("Abono de " + monto(pago[0].method, amt) + " registrado · " + quien.name + " ahora debe " + ref(r.balance)); openTabs();
  }).catch(function (e2) { $("tabErr").textContent = errMsg(e2); }).then(function () { b.disabled = false; });
});
$("tabClose").addEventListener("click", function () { $("tabDlg").close(); });

// ---------------------------------------------------------------- Agotados e inventario
var listMode = null, invRows = [];
function openSoldOut() {
  AGCAT = "todas"; agotadosLista(); $("listSearch").value = ""; drawList(); $("listDlg").showModal();
}
var AGCAT = "todas";   // la sección que se ve en «Platos agotados» («todas» o el id de la categoría)
function agotadosLista() {
  listMode = "agotados"; SAB = null; $("listTitle").textContent = "Platos agotados";
  $("listHelp").textContent = "Toca un plato para marcarlo agotado o disponible. Se oculta en la carta y nadie puede pedirlo. En los que tienen sabores (Milk Tea, Bubble Tea, Jugo Natural…) eliges cuáles no hay.";
  $("listBuscar").classList.remove("hidden"); $("listFoot").innerHTML = "";
}
// ---- Sabores agotados (Edgar, 9/12): de un plato con opciones se marcan las que no hay; «NINGUNO» = no hay ningún sabor y
// el plato entero queda agotado. Lo guarda pos_set_options_out; la tablet, la carta y el WhatsApp ya no ofrecen esos sabores.
var SAB = null;   // { d: el plato, out: los sabores que no hay (mientras elige) }
function sinSabores(d) { return d.available ? (d.options_out || []).filter(function (o) { return (d.options || []).indexOf(o) >= 0; }) : []; }
function abrirSabores(d) {
  listMode = "sabores";
  SAB = { d: d, out: d.available ? sinSabores(d) : (d.options || []).slice() };
  $("listTitle").textContent = "Sabores · " + d.name;
  $("listHelp").textContent = "Toca los sabores que no hay (quedan en rojo) y después «Guardar». Si no hay ninguno, toca «NINGUNO»: " + d.name + " queda agotado.";
  $("listBuscar").classList.add("hidden");
  drawList();
  $("listFoot").innerHTML = '<span class="sab-bot"><button type="button" id="sabVolver">← Volver</button>' +
    '<button type="button" class="danger" id="sabNinguno">NINGUNO</button><button type="button" class="primary" id="sabGuardar">Guardar</button></span>';
}
function guardarSabores(out) {
  var d = SAB && SAB.d; if (!d) return;
  var bs = document.querySelectorAll("#sabVolver, #sabNinguno, #sabGuardar"); bs.forEach(function (b) { b.disabled = true; });
  rpc("pos_set_options_out", { p_dish: d.id, p_out: out }).then(function (r) {
    d.available = !!(r && r.available); d.options_out = (r && r.options_out) || [];
    var sin = sinSabores(d);
    toast(!d.available ? d.name + " AGOTADO (no hay ningún sabor)" : sin.length ? d.name + ": no hay " + sin.join(", ") : d.name + ": hay todos los sabores");
    agotadosLista(); drawList(); drawMenu();
  }).catch(function (e) { bs.forEach(function (b) { b.disabled = false; }); fail(e); });
}
var OUTS = [];
function openPurchase() {
  q(sb.rpc("pos_outside")).then(function (rows) {
    invRows = rows || []; listMode = "compra"; $("listTitle").textContent = "Llegó mercancía"; $("listBuscar").classList.remove("hidden");
    $("listHelp").textContent = invRows.length ? "Escribe cuánto llegó de cada producto (en su unidad). Se suma al inventario y lo agotado vuelve solo a la carta." : "Todavía no hay productos de afuera. Se cargan en Gestión → Insumos (zona Afuera).";
    $("listSearch").value = ""; drawList();
    buyPhoto = null;
    $("listFoot").innerHTML = invRows.length ? '<button type="button" id="buyPhoto" style="width:100%;margin-bottom:8px">' + icon("camera") + "<span>Foto de la factura (opcional)</span></button>" +
      '<button type="button" class="primary big" id="savePurchase" style="width:100%">Registrar lo que llegó</button>' : "";
    $("listDlg").showModal();
  }).catch(fail);
}
function drawList() {
  var term = $("listSearch").value.trim().toLowerCase();
  if (listMode !== "agotados") { $("listCats").hidden = true; $("listCats").innerHTML = ""; }
  if (listMode === "sabores") {
    var sd = SAB.d;
    $("listBody").innerHTML = '<div class="sabores" role="group" aria-label="Sabores de ' + esc(sd.name) + '">' + (sd.options || []).map(function (o) {
      var no = SAB.out.indexOf(o) >= 0;
      return '<button type="button" data-sab="' + esc(o) + '" class="' + (no ? "no" : "si") + '" aria-pressed="' + no + '"><b>' + esc(o) + "</b><span>" + (no ? "No hay" : "Hay") + "</span></button>";
    }).join("") + "</div>";
  } else if (listMode === "agotados") {
    // Como la carta (Edgar, 9/12): por secciones (Entradas, Ramen, Postres…, con sus botones arriba, junto al buscador), en
    // su orden, y cada plato con su dibujo; el buscador busca en todas. Cada plato: el nombre y debajo cómo está; los que
    // tienen sabores dicen «Sabores ›» (abren la pantalla siguiente).
    if (term) AGCAT = "todas";
    if (AGCAT !== "todas" && !(MENU.cats || []).some(function (c) { return c.id === AGCAT; })) AGCAT = "todas";
    $("listCats").hidden = false;
    $("listCats").innerHTML = '<button type="button" data-agcat="todas"' + (AGCAT === "todas" ? ' class="on"' : "") + ">Todas</button>" +
      (MENU.cats || []).filter(function (c) { return MENU.dishes.some(function (d) { return d.category_id === c.id; }); }).map(function (c) {
        return '<button type="button" data-agcat="' + c.id + '" data-maid="' + maidOf(c.id) + '"' + (AGCAT === c.id ? ' class="on"' : "") + ">" + esc(c.name) + "</button>";
      }).join("");
    var secs = (MENU.cats || []).filter(function (c) { return AGCAT === "todas" || c.id === AGCAT; }).map(function (c) {
      var ds = MENU.dishes.filter(function (d) { return d.category_id === c.id && (!term || d.name.toLowerCase().indexOf(term) >= 0); });
      if (!ds.length) return "";
      var nAg = ds.filter(function (d) { return !d.available; }).length, nSin = ds.filter(function (d) { return sinSabores(d).length; }).length;
      var cuenta = [nAg ? nAg + (nAg === 1 ? " agotado" : " agotados") : "", nSin ? nSin + " sin algún sabor" : ""].filter(Boolean).join(" · ");
      return '<section class="ag-sec"><h3 class="ag-cat" data-maid="' + maidOf(c.id) + '">' + esc(c.name) + (cuenta ? " <small>" + cuenta + "</small>" : "") + "</h3>" +
        '<div class="dishes ag">' + ds.map(function (d) {
          var sin = sinSabores(d), conOpc = (d.options || []).length > 0;
          return '<button type="button" data-av="' + d.id + '" data-maid="' + maidOf(d.category_id) + '"' + (platoBlanco(d.category_id) ? ' data-plato="blanco"' : "") +
            ' class="' + (!d.available ? "agot" : sin.length ? "parcial" : "") + '">' + platoImg(d) + '<span class="tx"><b>' + esc(d.name) + "</b>" +
            "<span>" + (!d.available ? "AGOTADO" : sin.length ? "No hay: " + esc(sin.join(", ")) : "Disponible") + "</span>" +
            (conOpc ? "<small>Sabores ›</small>" : "") + "</span></button>";
        }).join("") + "</div></section>";
    }).join("");
    $("listBody").innerHTML = secs || '<p class="muted">Sin resultados.</p>';
  } else {
    $("listBody").innerHTML = '<table class="tbl"><thead><tr><th>' + (listMode === "compra" ? "Producto" : "Insumo") + '</th><th class="r">Hay</th><th>' + (listMode === "compra" ? "Llegó" : "Contado") + '</th></tr></thead><tbody>' + invRows.filter(function (r) { return !term || r.name.toLowerCase().indexOf(term) >= 0; }).map(function (r) {
      var low = num(r.stock) <= num(r.min) && num(r.min) > 0;
      return "<tr><td>" + esc(r.name) + (low ? ' <span class="pend" style="background:var(--warn);color:#fff;border-radius:999px;padding:0 8px;font-size:12px">bajo</span>' : "") + '</td><td class="r">' + nf2.format(num(r.stock)) + " " + esc(r.unit) +
        '</td><td><input class="cnt n" data-ing="' + r.id + '" inputmode="decimal" placeholder="' + esc(r.unit) + '" style="padding:6px 8px" value="' + esc(r._c || "") + '"></td></tr>';
    }).join("") + "</tbody></table>";
  }
}
$("listSearch").addEventListener("input", function () {
  document.querySelectorAll("#listBody [data-ing]").forEach(function (i) { var r = invRows.find(function (x) { return String(x.id) === i.dataset.ing; }); if (r) r._c = i.value; });
  drawList();
});
$("listBody").addEventListener("input", function (e) { var i = e.target.closest("[data-ing]"); if (!i) return; var r = invRows.find(function (x) { return String(x.id) === i.dataset.ing; }); if (r) r._c = i.value; });
$("listCats").addEventListener("click", function (e) {
  var b = e.target.closest("[data-agcat]"); if (!b) return;
  AGCAT = b.dataset.agcat === "todas" ? "todas" : Number(b.dataset.agcat);
  $("listSearch").value = ""; drawList(); $("listDlg").scrollTop = 0;
});
$("listBody").addEventListener("click", function (e) {
  var s = e.target.closest("[data-sab]");
  if (s && SAB) {
    var o = s.dataset.sab, i = SAB.out.indexOf(o);
    if (i >= 0) SAB.out.splice(i, 1); else SAB.out.push(o);
    drawList(); return;
  }
  var b = e.target.closest("[data-av]"); if (!b) return;
  var d = MENU.dishes.find(function (x) { return x.id === Number(b.dataset.av); });
  if ((d.options || []).length) return abrirSabores(d);
  rpc("pos_set_available", { p_dish: d.id, p_available: !d.available }).then(function () { d.available = !d.available; toast(d.name + (d.available ? " disponible" : " AGOTADO")); drawList(); drawMenu(); }).catch(fail);
});
var buyPhoto = null;
$("listFoot").addEventListener("click", function (e) {
  if (e.target.closest("#sabVolver")) { agotadosLista(); drawList(); return; }
  if (e.target.closest("#sabNinguno")) { if (SAB) guardarSabores((SAB.d.options || []).slice()); return; }
  if (e.target.closest("#sabGuardar")) { if (SAB) guardarSabores(SAB.out.slice()); return; }
  if (e.target.closest("#buyPhoto")) {
    askPhoto("Foto de la factura de la mercancía").then(function (ph) {
      if (!ph || ph.skip) return;
      buyPhoto = ph; $("buyPhoto").innerHTML = icon("camera") + "<span>Foto lista ✓ (tocar para cambiarla)</span>"; $("buyPhoto").classList.add("on");
    });
    return;
  }
  if (e.target.id === "savePurchase") {
    var sp = e.target; if (sp.disabled) return;
    var items = invRows.filter(function (r) { return r._c != null && num(r._c) > 0; }).map(function (r) { return { id: r.id, qty: num(r._c) }; });
    if (!items.length) return toast("No escribiste ninguna cantidad", true);
    // Apagado mientras se guarda (revisión del 25/11: un doble toque sumaba la mercancía dos veces); la base ignora la repetida
    sp.disabled = true;
    var op = opId("mercancia", items);
    uploadFactura(buyPhoto).then(function (path) {
      if (path === null) return;
      var args = { p_items: items, p_op: op }; if (path) args.p_photo = path;
      return rpc("pos_purchase", args).then(function (n) { opListo("mercancia"); buyPhoto = null; toast("Mercancía registrada (" + n + " productos)" + (path ? " con su foto" : "")); $("listDlg").close(); loadMenu(); refreshState(); });
    }).catch(fail).then(function () { sp.disabled = false; });
    return;
  }
});
$("listClose").addEventListener("click", function () { $("listDlg").close(); });

// ---------------------------------------------------------------- Diálogo de texto
var askResolve = null, askCfg = null;
// cfg.leer(texto) → {ok, texto}: el botón «Aceptar» dice cómo se leyó lo escrito (y se apaga si no se entiende).
// cfg.botones [[valor, texto], …]: en vez de escribir, se toca uno (responde su valor).
function ask(cfg) {
  askCfg = cfg; $("askTitle").textContent = cfg.title; $("askHelp").textContent = cfg.help || ""; $("askErr").textContent = "";
  // Un número que ya venía (la tasa, el descuento) se pone con coma decimal: así num() lo lee igual («254,123» y no 254.123 = miles)
  var i = $("askInput"); i.value = cfg.value == null ? "" : typeof cfg.value === "number" ? String(cfg.value).replace(".", ",") : cfg.value; i.setAttribute("inputmode", cfg.type === "number" ? "decimal" : "text");
  // El largo máximo se corta al aceptar, no con «maxlength»: con ese límite, en una Fire el teclado no escribía nada (las
  // frases frecuentes sí, porque las pone el programa) (Edgar, 16/12)
  i.removeAttribute("maxlength");
  // Con notas rápidas no se abre el teclado: se toca una nota (o el campo, para escribir otra)
  var chips = cfg.chips || []; noteChips($("askChips"), chips, i);
  var btns = cfg.botones || [];
  $("askBtns").innerHTML = btns.map(function (b) { return '<button type="button"' + (b[2] === "sec" ? "" : ' class="primary"') + ' data-askv="' + esc(b[0]) + '">' + esc(b[1]) + "</button>"; }).join("");
  show("askBtns", btns.length > 0); show("askOk", !btns.length); i.classList.toggle("hidden", btns.length > 0);
  $("askOk").textContent = "Aceptar"; $("askOk").disabled = false;
  if (cfg.leer) {
    var antes = i.oninput, leer = function () { var r = cfg.leer(i.value) || {}; $("askOk").textContent = r.texto || "Aceptar"; $("askOk").disabled = !r.ok; };
    i.oninput = function (e) { if (antes) antes.call(this, e); leer(); }; leer();
  }
  $("askDlg").showModal(); if (!chips.length && !btns.length) setTimeout(function () { i.focus(); i.select(); }, 50);
  return new Promise(function (res) { askResolve = res; });
}
$("askBtns").addEventListener("click", function (e) { var b = e.target.closest("[data-askv]"); if (b) askDone(b.dataset.askv); });
function askDone(v) { var r = askResolve; askResolve = null; $("askDlg").close(); if (r) r(v); }
$("askOk").addEventListener("click", function () {
  if ($("askOk").disabled || $("askOk").classList.contains("hidden")) return;
  var v = $("askInput").value.trim();
  if (askCfg.max) v = v.slice(0, askCfg.max).trim();
  if (askCfg.required && v.length < askCfg.required) { $("askErr").textContent = "Escribe al menos " + askCfg.required + " letras."; return; }
  askDone(v);
});
$("askInput").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); $("askOk").click(); } });
$("askCancel").addEventListener("click", function () { askDone(null); });
$("askDlg").addEventListener("cancel", function () { if (askResolve) { var r = askResolve; askResolve = null; r(null); } });

// ---- Foto de la factura: se achica a JPG (máx. 1600 px, ~200 KB) y se sube al bucket privado «facturas».
// askPhoto() devuelve { blob } si tomaron la foto, { skip: true } si siguen sin foto, o null si cancelan.
var photoResolve = null, photoBlob = null;
function askPhoto(title) {
  photoBlob = null; $("photoTitle").textContent = title || "Foto de la factura"; $("photoErr").textContent = "";
  var img = $("photoPrev"); img.hidden = true; img.removeAttribute("src"); $("photoOk").disabled = true; $("photoFile").value = "";
  $("photoPickTxt").innerHTML = icon("camera") + "<span>Tomar foto</span>";
  $("photoDlg").showModal();
  return new Promise(function (res) { photoResolve = res; });
}
function photoDone(v) { var r = photoResolve; photoResolve = null; if ($("photoDlg").open) $("photoDlg").close(); if (r) r(v); }
$("photoFile").addEventListener("change", function () {
  var f = this.files && this.files[0]; if (!f) return;
  $("photoErr").textContent = ""; $("photoPickTxt").textContent = "Preparando la foto…";
  shrinkPhoto(f).then(function (b) {
    photoBlob = b; var img = $("photoPrev"), u = URL.createObjectURL(b);
    if (img.dataset.url) URL.revokeObjectURL(img.dataset.url);
    img.dataset.url = u; img.src = u; img.hidden = false;
    $("photoOk").disabled = false; $("photoPickTxt").innerHTML = icon("camera") + "<span>Tomar otra</span>";
  }).catch(function (e) { $("photoErr").textContent = errMsg(e); $("photoPickTxt").innerHTML = icon("camera") + "<span>Tomar foto</span>"; });
});
$("photoOk").addEventListener("click", function () { if (photoBlob) photoDone({ blob: photoBlob }); });
$("photoSkip").addEventListener("click", function () { photoDone({ skip: true }); });
$("photoDlg").addEventListener("cancel", function () { if (photoResolve) { var r = photoResolve; photoResolve = null; r(null); } });
function shrinkPhoto(file) {
  return new Promise(function (res, rej) {
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      var s = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      c.toBlob(function (b) { if (b) res(b); else rej(new Error("No se pudo preparar la foto")); }, "image/jpeg", 0.72);
    };
    img.onerror = function () { URL.revokeObjectURL(url); rej(new Error("Esa imagen no se pudo abrir. Toma la foto otra vez.")); };
    img.src = url;
  });
}
// Ruta «AAAA-MM/32 letras.jpg» (mes de Venezuela); crypto.getRandomValues funciona también en la copia de la laptop
function newPhotoPath() {
  var a = new Uint8Array(16); crypto.getRandomValues(a);
  var hex = Array.prototype.map.call(a, function (x) { return (x < 16 ? "0" : "") + x.toString(16); }).join("");
  return new Date(Date.now() - 4 * 3600e3).toISOString().slice(0, 7) + "/" + hex + ".jpg";
}
// Sube la foto. Devuelve la ruta, "" (sin foto) o null (canceló porque no se pudo subir)
function uploadFactura(ph) {
  if (!ph || ph.skip || !ph.blob) return Promise.resolve("");
  var path = newPhotoPath();
  return sb.storage.from("facturas").upload(path, ph.blob, { contentType: "image/jpeg", upsert: false }).then(function (r) {
    if (r.error) throw r.error;
    return path;
  }).catch(function (e) { return confirm("No se pudo subir la foto (" + errMsg(e) + "). ¿Registrar sin la foto?") ? "" : null; });
}
function anyDialogOpen() { return Array.prototype.some.call(document.querySelectorAll("dialog"), function (d) { return d.open; }); }
function closeDialogs() { document.querySelectorAll("dialog").forEach(function (d) { if (d.open) d.close(); }); if (askResolve) { var r = askResolve; askResolve = null; r(null); } }

// ---------------------------------------------------------------- Arranque (al final: todas las partes ya están cargadas)
// Supabase avisa «SIGNED_IN» cada vez que la pestaña vuelve a verse (pantalla que se enciende, volver de otra app)
// y «TOKEN_REFRESHED» cada hora. Eso no debe cerrar la sesión de quien usa la tablet: el equipo se activa una sola
// vez y solo vuelve a la pantalla de la cuenta de sala si de verdad se cerró la cuenta.
var deviceOn = false;
function sesionGuardada() { try { var k = sb.auth.storageKey; return !!(k && localStorage.getItem(k)); } catch (e) { return false; } }
// (auditoría 31/12) Con la sesión vencida y el servidor caído, la librería tarda más de un minuto en avisar (reintenta la renovación):
// mientras, la pantalla quedaba en blanco. A los 5 s, si hay sesión guardada, se muestra el PIN con el personal guardado y se arranca.
function arrancarConLoGuardado() {
  var g = typeof srGet === "function" ? srGet("staff") : null;
  if (Array.isArray(g) && g.length && !staffList.length) { staffList = g; show("device", false); lock(); }
  // En la copia de la laptop, con la sesión vencida, cada pedido al servidor espera antes su renovación (~25 s sin internet, más con
  // el servidor caído): se pasa ya por la laptop. Si el servidor sí estaba, la vuelta de cada 8 s lo detecta y se vuelve a él.
  var vencida = false; try { var s = JSON.parse(localStorage.getItem(sb.auth.storageKey) || "null"); vencida = !!(s && s.expires_at && s.expires_at * 1000 < Date.now()); } catch (e) { /* sin datos */ }
  (vencida && typeof srGoOffline === "function" && SR_LOCAL ? srGoOffline().catch(function () {}) : Promise.resolve()).then(startDevice);
}
setTimeout(function () { if (!deviceOn && sesionGuardada()) { deviceOn = true; arrancarConLoGuardado(); } }, 5000);
sb.auth.onAuthStateChange(function (_e, session) {
  setTimeout(function () {
    if (!session) {
      // (auditoría 31/12) La sesión sigue guardada pero no se pudo renovar (servidor caído o sin internet: la librería la guarda y
      // reintenta sola): no se pide la cuenta de sala. Se sigue con lo guardado (sin internet, por la laptop) y, cuando vuelve el
      // servidor, la librería la renueva sola. «Desactivar» o una sesión de verdad inválida la borran: entonces sí se pide.
      if (sesionGuardada()) {
        if (!deviceOn) { deviceOn = true; (typeof srGoOffline === "function" && SR_LOCAL ? srGoOffline().catch(function () {}) : Promise.resolve()).then(startDevice); }
        return;
      }
      // Traspaso sin internet (30/12): la pestaña de la laptop no tiene la cuenta de sala, pero trae lo guardado de la tablet
      if (typeof srSinSesion === "function" && srSinSesion()) { if (!deviceOn) { deviceOn = true; startDevice(); } return; }
      deviceOn = false; deviceLogin(); return;
    }
    if (deviceOn) return;
    deviceOn = true; startDevice();
  }, 0);
});
