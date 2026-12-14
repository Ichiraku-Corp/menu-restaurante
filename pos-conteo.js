// Conteo guiado de inventario (Inventario parte 2, hito B; Edgar, 14/12). Caja › «Conteo de inventario»:
//  1) se elige la zona (Cocina o Afuera);
//  2) se cuenta uno por uno, por lugar y por nombre: paquetes cerrados más lo abierto o suelto, con un teclado grande.
//     «No hay» es 0 y «No lo encuentro» lo deja como estaba. Cada uno se anota en la base al tocar «Siguiente»: si
//     interrumpen, otra tablet (o esta, después de recargar) sigue donde quedó;
//  3) al final, el resumen (lo que no encontraron y las diferencias grandes con el sistema) y «Guardar conteo», que es
//     cuando cambia el stock. A ciegas: mientras se cuenta, la tablet no recibe lo que dice el sistema.
// La base: pos_conteo_inicio, pos_conteo_abrir, pos_conteo_anotar, pos_conteo_resumen, pos_conteo_guardar y
// pos_conteo_descartar (supabase/inventario.sql).
var CNT = { ini: null, id: null, zona: null, items: [], i: 0, campo: "suelto", cerr: null, suel: "", lugar: null, ocupado: false, res: null, repaso: false };
var CNT_LUGARES = [["nevera", "Nevera"], ["congelador", "Congelador"], ["despensa", "Despensa"], ["barra", "Barra"], ["otro", "Otro"]];
var CNT_ZONAS = { cocina: ["Cocina", "Neveras, congelador y despensa"], afuera: ["Afuera", "Barra, bebidas, postres y envases"] };

function cntLugarTxt(l) { var x = CNT_LUGARES.find(function (p) { return p[0] === l; }); return x ? x[1] : "Sin lugar"; }
function cntUni(u, n) { return u === "unidad" ? (n === 1 ? "unidad" : "unidades") : u; }
var CNT_NF = new Intl.NumberFormat("es-VE", { maximumFractionDigits: 3 });
function cntQ(n) { return CNT_NF.format(Math.round(num(n) * 1000) / 1000); }   // 1,2 · 950 · 1.250 (sin ceros de más)
// Un solo campo cuando el insumo se compra por unidad suelta (paquete de 1 unidad): «¿Cuántas hay?»
function cntUnCampo(it) { return it.unidad === "unidad" && num(it.paquete) === 1; }
function cntTotal(it) {
  var c = CNT.cerr == null ? 0 : CNT.cerr, s = CNT.suel === "" ? 0 : num(CNT.suel);
  return cntUnCampo(it) ? s : c * num(it.paquete) + s;
}
function cntHayAlgo() { return CNT.cerr != null || CNT.suel !== ""; }
function cntDlg() { return $("cntDlg"); }
function cntPinta(h) { $("cntCuerpo").innerHTML = h; }
// El próximo por anotar: el siguiente sin anotar (y si no queda, uno de antes que falte). En el repaso de «Contar los N» del
// resumen, solo los que no encontraron. -1: no queda ninguno (se va al resumen)
function cntProximo() {
  var it = CNT.items, i;
  if (CNT.repaso) { for (i = CNT.i + 1; i < it.length; i++) if (it[i].estado === "no_encontrado") return i; return -1; }
  for (i = CNT.i + 1; i < it.length; i++) if (!it[i].estado) return i;
  for (i = 0; i < CNT.i; i++) if (!it[i].estado) return i;
  return -1;
}
function cntAvanza() { var j = cntProximo(); if (j < 0) { CNT.repaso = false; cntResumen(); } else cntIr(j); }

// ---------------------------------------------------------------- 1) Elegir la zona
function openCount() {
  if (CNT.ocupado) return;
  CNT.ocupado = true;
  rpc("pos_conteo_inicio").then(function (r) {
    CNT.ini = r || { zonas: [] }; cntInicio();
    if (!cntDlg().open) cntDlg().showModal();
  }).catch(fail).then(function () { CNT.ocupado = false; });
}
function cntEstadoZona(z) {
  if (z.abierto) return '<span class="cnt-pill info"><i></i>Sigue donde quedaron: ' + z.abierto.anotados + " de " + z.total + "</span>";
  if (!z.ultimo && !z.activos) return '<span class="cnt-pill bad"><i></i>Nunca se contó</span>';
  return '<span class="cnt-pill ' + (z.activos < z.total ? "warn" : "ok") + '"><i></i>Contado: ' + z.activos + " de " + z.total +
    (z.ultimo ? " (" + fechaCorta(z.ultimo) + ")" : "") + "</span>";
}
function cntInicio() {
  var zs = (CNT.ini && CNT.ini.zonas) || [];
  cntPinta('<div class="cnt-top"><h2 id="cntTitulo">Conteo de inventario</h2><button type="button" class="xcerrar" data-cnt="cerrar">Cerrar</button></div>' +
    '<p class="muted cnt-sub">Elige qué vas a contar. Mejor cuando no se esté vendiendo: antes de abrir o después del cierre.</p>' +
    (CNT.ini && CNT.ini.ventas_hoy ? '<div class="cnt-aviso warn" role="note">La caja está abierta y ya hubo ventas: lo vendido hoy se descuenta del inventario al cierre, ' +
      "así que contar ahora lo descontaría dos veces. Cuenta después del cierre o antes de abrir.</div>" : "") +
    '<div class="cnt-zonas">' + zs.map(function (z) {
      var n = CNT_ZONAS[z.zona] || [z.zona, ""];
      return '<div class="cnt-zona ' + esc(z.zona) + '"><h3>' + esc(n[0]) + '</h3><div class="n">' + z.total + (z.zona === "afuera" ? " productos" : " insumos") +
        '</div><div class="sub">' + esc(n[1]) + "</div>" + cntEstadoZona(z) +
        '<div><button type="button" class="cnt-btn' + (z.abierto || (!z.ultimo && !z.activos) ? " pri" : "") + '" data-cnt="zona" data-zona="' + esc(z.zona) + '"' +
        (z.total ? "" : " disabled") + ">" + (z.abierto ? "Seguir" : "Empezar") + "</button></div></div>";
    }).join("") + "</div>" +
    '<div class="cnt-pasos"><div class="cnt-paso"><b>1</b><span><strong>Elige la zona</strong>Cocina o Afuera</span></div>' +
    '<div class="cnt-paso"><b>2</b><span><strong>Cuenta uno por uno</strong>Cerrados más lo abierto, con el teclado grande</span></div>' +
    '<div class="cnt-paso"><b>3</b><span><strong>Revisa y guarda</strong>Lo que no encontraste y las diferencias</span></div></div>' +
    '<div class="cnt-aviso info">Cada cantidad se guarda al tocar <b>Siguiente</b>: si te interrumpen, al volver sigues donde quedaste. ' +
    "El stock cambia solo al final, con <b>Guardar conteo</b>.</div>");
}

// ---------------------------------------------------------------- 2) Uno por uno
function cntAbrirZona(zona) {
  if (CNT.ocupado) return;
  CNT.ocupado = true;
  rpc("pos_conteo_abrir", { p_zona: zona }).then(function (r) {
    CNT.id = r.id; CNT.zona = r.zona; CNT.items = r.items || []; CNT.res = null; CNT.repaso = false;
    if (!CNT.items.length) { toast("No hay insumos en esta zona. Se cargan en Gestión › Insumos.", true); return; }
    var i = CNT.items.findIndex(function (x) { return !x.estado; });
    if (i < 0) { cntResumen(); return; }
    cntIr(i);
  }).catch(fail).then(function () { CNT.ocupado = false; });
}
function cntIr(i) {
  CNT.i = Math.max(0, Math.min(i, CNT.items.length - 1));
  var it = CNT.items[CNT.i];
  CNT.cerr = it.estado === "contado" && it.cerrados != null ? num(it.cerrados) : null;
  CNT.suel = it.estado === "contado" && it.suelto != null ? cntQ(it.suelto) : "";
  if (it.estado === "contado" && cntUnCampo(it) && it.suelto == null && it.total != null) CNT.suel = cntQ(it.total);
  CNT.lugar = it.lugar || null;
  CNT.campo = cntUnCampo(it) ? "suelto" : (CNT.cerr == null && CNT.suel === "" ? "cerr" : "suelto");
  cntItem();
}
function cntItem() {
  var it = CNT.items[CNT.i], n = CNT.items.length, hechos = CNT.items.filter(function (x) { return x.estado; }).length;
  var u = it.unidad, paq = cntQ(it.paquete), uno = cntUnCampo(it), tot = cntTotal(it);
  var estadoTxt = it.estado === "no_encontrado" ? '<span class="cnt-pill warn"><i></i>No lo encontraron</span>' :
    it.estado === "contado" ? '<span class="cnt-pill ok"><i></i>Ya anotado</span>' : "";
  cntPinta('<div class="cnt-top"><div class="cnt-prog"><span class="lugar">' + esc((CNT_ZONAS[CNT.zona] || [CNT.zona])[0]) + " · " + esc(cntLugarTxt(it.lugar)) + "</span>" +
      '<div class="cnt-bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + n + '" aria-valuenow="' + hechos + '"><span style="width:' + Math.round(hechos * 100 / n) + '%"></span></div>' +
      '<span class="cnt-n">' + (CNT.i + 1) + " de " + n + "</span></div>" +
      '<button type="button" class="xcerrar" data-cnt="pausa">Pausar</button></div>' +
    '<div class="cnt-dos"><div class="cnt-izq">' +
      '<div class="cnt-item"><h1 id="cntTitulo">' + esc(it.nombre) + "</h1>" +
      '<div class="como">' + (uno ? "Se compra por unidad" : "Se compra en paquetes de " + esc(paq) + " " + esc(cntUni(u, num(it.paquete)))) + " " + estadoTxt + "</div></div>" +
      '<div class="cnt-campos' + (uno ? " uno" : "") + '">' +
        (uno ? "" : '<div class="cnt-campo' + (CNT.campo === "cerr" ? " sel" : "") + '" data-cnt="campo" data-campo="cerr"><label>Paquetes cerrados (de ' + esc(paq) + " " + esc(cntUni(u, num(it.paquete))) + ")</label>" +
          '<div class="cnt-step"><button type="button" data-cnt="menos" aria-label="Un paquete menos">−</button><span class="v" aria-live="polite">' + (CNT.cerr == null ? "–" : CNT.cerr) + "</span>" +
          '<button type="button" data-cnt="mas" aria-label="Un paquete más">+</button></div></div>') +
        '<div class="cnt-campo' + (CNT.campo === "suelto" ? " sel" : "") + '" data-cnt="campo" data-campo="suelto"><label>' + (uno ? "¿Cuántas unidades hay?" : "Abierto o suelto (en " + esc(u === "unidad" ? "unidades" : u) + ")") + "</label>" +
          '<div class="cnt-inp"><div class="box" aria-live="polite">' + (CNT.suel === "" ? '<span class="ph">0</span>' : esc(CNT.suel)) + (CNT.campo === "suelto" ? '<i class="cur"></i>' : "") + "</div>" +
          '<span class="u">' + esc(u === "unidad" ? "und" : u) + "</span></div></div>" +
      "</div>" +
      '<div class="cnt-tot' + (cntHayAlgo() ? "" : " vacio") + '"><small>Hay en total</small><b>' + (cntHayAlgo() ? esc(cntQ(tot)) + " " + esc(cntUni(u, tot)) : "–") + "</b>" +
        (!uno && cntHayAlgo() ? "<span>" + (CNT.cerr || 0) + " × " + esc(paq) + " " + esc(u === "unidad" ? "und" : u) + " + " + esc(CNT.suel === "" ? "0" : CNT.suel) + " " + esc(u === "unidad" ? "und" : u) + "</span>" : "") + "</div>" +
      '<div class="cnt-donde"><span class="t">¿Dónde está?</span>' + CNT_LUGARES.map(function (l) {
        return '<button type="button" class="cnt-chip' + (CNT.lugar === l[0] ? " on" : "") + '" data-cnt="lugar" data-lugar="' + l[0] + '" aria-pressed="' + (CNT.lugar === l[0]) + '">' + l[1] + "</button>";
      }).join("") + "</div>" +
    "</div>" +
    '<div class="cnt-pad" role="group" aria-label="Teclado">' + ["7", "8", "9", "4", "5", "6", "1", "2", "3", ",", "0", "⌫"].map(function (k) {
      return '<button type="button" data-cnt="tecla" data-k="' + k + '"' + (k === "⌫" ? ' class="del" aria-label="Borrar"' : "") + ">" + k + "</button>";
    }).join("") + "</div></div>" +
    '<p class="cnt-err" id="cntErr" role="alert"></p>' +
    '<div class="cnt-acc"><button type="button" class="cnt-btn soft" data-cnt="nohay">No hay (0)</button><button type="button" class="cnt-btn soft" data-cnt="noesta">No lo encuentro</button>' +
      '<span class="sp"></span><button type="button" class="cnt-btn" data-cnt="atras"' + (CNT.i ? "" : " disabled") + ">‹ Anterior</button>" +
      '<button type="button" class="cnt-btn pri big" data-cnt="sig">' + (cntProximo() < 0 ? "Terminar ›" : "Siguiente ›") + "</button></div>");
}
function cntErr(m) { var e = $("cntErr"); if (e) e.textContent = m || ""; }
function cntTecla(k) {
  var it = CNT.items[CNT.i];
  if (CNT.campo === "cerr") {
    if (k === ",") return;
    var s = CNT.cerr == null ? "" : String(CNT.cerr);
    s = k === "⌫" ? s.slice(0, -1) : (s === "0" ? k : s + k);
    CNT.cerr = s === "" ? null : Math.min(parseInt(s, 10), 99999);
  } else {
    var t = CNT.suel;
    if (k === "⌫") t = t.slice(0, -1);
    else if (k === ",") { if (t.indexOf(",") < 0) t = (t === "" ? "0" : t) + ","; }
    else if (t.length < 9) t = t === "0" ? k : t + k;
    CNT.suel = t;
  }
  if (it) cntItem();
}
// Anota en la base lo que está en pantalla (si hay algo) y después sigue con «luego»
function cntAnotar(estado, luego) {
  var it = CNT.items[CNT.i];
  if (CNT.ocupado) return;
  var args = { p_conteo: CNT.id, p_ing: it.id, p_estado: estado, p_lugar: CNT.lugar || null };
  if (estado === "contado") {
    var uno = cntUnCampo(it);
    args.p_cerrados = uno ? null : (CNT.cerr == null ? 0 : CNT.cerr);
    args.p_suelto = CNT.suel === "" ? 0 : num(CNT.suel);
  }
  CNT.ocupado = true; cntErr("");
  document.querySelectorAll("#cntCuerpo .cnt-acc button").forEach(function (b) { b.disabled = true; });
  rpc("pos_conteo_anotar", args).then(function (r) {
    it.estado = estado; it.lugar = CNT.lugar || it.lugar;
    if (estado === "contado") { it.cerrados = args.p_cerrados; it.suelto = args.p_suelto; it.total = r && r.total; }
    else { it.cerrados = it.suelto = it.total = null; }
    CNT.ocupado = false; luego();
  }).catch(function (e) { CNT.ocupado = false; cntItem(); cntErr(errMsg(e)); if (/PIN incorrecto/.test(errMsg(e))) fail(e); });
}
function cntSiguiente() {
  var it = CNT.items[CNT.i];
  var sigue = cntAvanza;
  if (!cntHayAlgo()) {
    if (it.estado) {   // ya estaba anotado y no lo cambiaron: solo el lugar, si lo tocaron
      if ((CNT.lugar || null) !== (it.lugar || null)) cntAnotar(it.estado, sigue); else sigue();
      return;
    }
    cntErr("Escribe cuánto hay, o toca «No hay (0)» o «No lo encuentro».");
    return;
  }
  cntAnotar("contado", sigue);
}

// ---------------------------------------------------------------- 3) Resumen y guardar
function cntResumen() {
  if (CNT.ocupado) return;
  CNT.ocupado = true;
  rpc("pos_conteo_resumen", { p_conteo: CNT.id }).then(function (r) {
    CNT.res = r; CNT.ocupado = false; cntPintaResumen();
  }).catch(function (e) { CNT.ocupado = false; fail(e); });
}
function cntLista(xs, extra) {
  return '<ul class="cnt-lista">' + xs.map(function (x) { return "<li><b>" + esc(x.nombre) + "</b><span>" + esc(extra(x)) + "</span></li>"; }).join("") + "</ul>";
}
function cntPintaResumen() {
  var r = CNT.res || {}, zn = (CNT_ZONAS[r.zona] || [r.zona])[0], ne = r.no_encontrados || [], sa = r.sin_anotar || [], di = r.diferencias || [];
  var hayAlgo = (r.contados || 0) > 0;
  cntPinta('<div class="cnt-top"><h2 id="cntTitulo">' + esc(zn) + ": " + (sa.length ? "faltan " + sa.length + " por anotar" : "listo para guardar") + "</h2>" +
      '<button type="button" class="xcerrar" data-cnt="seguir">Seguir contando</button></div>' +
    '<div class="cnt-res"><div class="cnt-col">' +
      '<div class="cnt-big"><span class="num">' + (r.contados || 0) + '</span><span class="txt">de ' + (r.total || 0) + " contados<br><small>" +
        (r.en_cero || 0) + " en cero · " + (r.minutos || 0) + " min contando</small></span></div>" +
      (ne.length ? '<div class="cnt-caja"><h4><span class="cnt-pill warn"><i></i>' + ne.length + "</span>No los encontraron</h4>" +
        cntLista(ne.slice(0, 6), function (x) { return cntLugarTxt(x.lugar); }) + (ne.length > 6 ? '<p class="muted">y ' + (ne.length - 6) + " más</p>" : "") +
        '<p class="muted">Quedan con lo que dice el sistema.</p></div>' : "") +
      (sa.length ? '<div class="cnt-caja"><h4><span class="cnt-pill bad"><i></i>' + sa.length + "</span>Sin anotar</h4>" +
        cntLista(sa.slice(0, 6), function (x) { return cntLugarTxt(x.lugar); }) + (sa.length > 6 ? '<p class="muted">y ' + (sa.length - 6) + " más</p>" : "") +
        '<p class="muted">Si guardas así, quedan con lo que dice el sistema.</p></div>' : "") +
    '</div><div class="cnt-caja">' +
      (di.length ? '<h4><span class="cnt-pill info"><i></i>' + di.length + "</span>Diferencias grandes con el sistema</h4>" +
        cntLista(di, function (x) { return "sistema " + cntQ(x.sistema) + " " + cntUni(x.unidad, num(x.sistema)) + " · contado " + cntQ(x.contado) + " " + cntUni(x.unidad, num(x.contado)); }) +
        '<p class="muted">Revisa estos antes de guardar: puede ser un error al contar o algo que se perdió.</p>'
        : '<h4>Diferencias con el sistema</h4><p class="muted">' + ((r.primer_conteo || 0) >= (r.contados || 0) ? "Es el primer conteo: todavía no hay con qué comparar. Desde el próximo, las diferencias grandes salen aquí."
          : "Ninguna diferencia grande con lo que dice el sistema.") + "</p>") +
    "</div></div>" +
    '<p class="cnt-err" id="cntErr" role="alert"></p>' +
    '<div class="cnt-acc"><button type="button" class="cnt-link" data-cnt="descartar">Descartar este conteo</button><span class="sp"></span>' +
      (ne.length ? '<button type="button" class="cnt-btn soft" data-cnt="buscar">' + (ne.length === 1 ? "Contar ese ahora" : "Contar esos " + ne.length) + "</button>" : "") +
      '<button type="button" class="cnt-btn pri big" data-cnt="guardar"' + (hayAlgo ? "" : " disabled") + ">Guardar conteo</button></div>");
}
function cntGuardar() {
  if (CNT.ocupado) return;
  var r = CNT.res || {}, faltan = (r.sin_anotar || []).length;
  if (faltan && !confirm("Faltan " + faltan + " por anotar: quedan con lo que dice el sistema. ¿Guardar así?")) return;
  CNT.ocupado = true; cntErr("");
  rpc("pos_conteo_guardar", { p_conteo: CNT.id }).then(function (g) {
    CNT.ocupado = false; CNT.id = null; cntDlg().close();
    toast("Conteo guardado: " + ((g && g.guardados) || 0) + " insumos al día");
  }).catch(function (e) { CNT.ocupado = false; cntErr(errMsg(e)); if (/PIN incorrecto/.test(errMsg(e))) fail(e); });
}
function cntDescartar() {
  if (CNT.ocupado || !confirm("¿Descartar este conteo? Se borra lo anotado y el stock no cambia.")) return;
  CNT.ocupado = true;
  rpc("pos_conteo_descartar", { p_conteo: CNT.id }).then(function () {
    CNT.ocupado = false; CNT.id = null; toast("Conteo descartado"); openCount();
  }).catch(function (e) { CNT.ocupado = false; fail(e); });
}

$("cntCuerpo").addEventListener("click", function (e) {
  var b = e.target.closest("[data-cnt]"); if (!b || b.disabled) return;
  var a = b.dataset.cnt, it = CNT.items[CNT.i];
  if (a === "cerrar") cntDlg().close();
  else if (a === "zona") cntAbrirZona(b.dataset.zona);
  else if (a === "pausa") { cntDlg().close(); toast("Quedó anotado: sigue cuando quieras desde «Conteo de inventario»"); }
  else if (a === "campo") { if (b.dataset.campo !== CNT.campo) { CNT.campo = b.dataset.campo; cntItem(); } }
  else if (a === "mas") { CNT.cerr = Math.min((CNT.cerr || 0) + 1, 99999); CNT.campo = "cerr"; cntItem(); }
  else if (a === "menos") { CNT.cerr = Math.max((CNT.cerr || 0) - 1, 0); CNT.campo = "cerr"; cntItem(); }
  else if (a === "tecla") cntTecla(b.dataset.k);
  else if (a === "lugar") { CNT.lugar = CNT.lugar === b.dataset.lugar ? null : b.dataset.lugar; cntItem(); }
  else if (a === "nohay") { CNT.cerr = cntUnCampo(it) ? null : 0; CNT.suel = "0"; cntAnotar("contado", cntAvanza); }
  else if (a === "noesta") cntAnotar("no_encontrado", cntAvanza);
  else if (a === "atras") {
    if (cntHayAlgo()) cntAnotar("contado", function () { cntIr(CNT.i - 1); }); else cntIr(CNT.i - 1);
  }
  else if (a === "sig") cntSiguiente();
  else if (a === "seguir") {
    CNT.repaso = false;
    var i = CNT.items.findIndex(function (x) { return !x.estado; });
    cntIr(i < 0 ? CNT.items.length - 1 : i);
  }
  else if (a === "buscar") {
    var j = CNT.items.findIndex(function (x) { return x.estado === "no_encontrado"; });
    if (j >= 0) { CNT.repaso = true; cntIr(j); }
  }
  else if (a === "guardar") cntGuardar();
  else if (a === "descartar") cntDescartar();
});
// Teclado físico (la laptop de caja): números, coma o punto, borrar y Enter = Siguiente
cntDlg().addEventListener("keydown", function (e) {
  if (!CNT.items.length || !$("cntCuerpo").querySelector(".cnt-pad")) return;
  if (/^[0-9]$/.test(e.key)) { cntTecla(e.key); e.preventDefault(); }
  else if (e.key === "," || e.key === ".") { cntTecla(","); e.preventDefault(); }
  else if (e.key === "Backspace") { cntTecla("⌫"); e.preventDefault(); }
  else if (e.key === "Enter") { cntSiguiente(); e.preventDefault(); }
});
