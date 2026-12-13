// ---------------------------------------------------------------- Logros de las maids (Edgar, 3/12: «100 logros de las maids»)
// La sección «Logros» de Mi perfil (cuántos lleva, los ganados con su fecha, lo que piden los que se ven y cuánto lleva; los
// misteriosos como «???» con su pista) y el aviso «LOGRO DESBLOQUEADO» del video de Edgar: una tarjeta azul noche que entra
// desde la izquierda con un rebote, la copa dorada, dos destellos y un brillo que la cruza; dura unos 4 segundos y los que
// llegan juntos salen uno detrás de otro. Solo en la tablet de la maid que lo ganó (la que tiene la sesión abierta), encima
// de lo que esté haciendo, sin tapar ningún toque. Todo lo decide la base (logros.sql): mis_estado trae los nuevos y
// log_lista la sección; log_visto marca los ya anunciados.
var LOGROS = { lista: null, at: 0, err: "", pidiendo: null, filtro: "todos", cola: [], anunciados: {}, mostrando: false, t: 0, ganados: null };
var LOGROS_MS = 60000;   // la sección se vuelve a pedir si pasó más de un minuto (o si llegó uno nuevo)
var LOGRO_RAREZA = { comun: "Común", poco: "Poco común", raro: "Raro", legendario: "Legendario" };
// La copa en pixel art del video (azul noche sobre el círculo dorado)
var LOGRO_COPA = '<svg viewBox="0 0 16 16" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" ' +
  'd="M4 2h8v1h2v3h-1v1h-1v1h-1v1H9v2h2v2H5v-2h2V9H5V8H4V7H3V6H2V3h2zm-1 2v1h1v1h1V4zm8 0v2h1V5h1V4z"/></svg>';
var LOGRO_DESTELLO = '<svg viewBox="0 0 12 12" aria-hidden="true"><path fill="#fff" d="M6 0l1.4 4.6L12 6l-4.6 1.4L6 12 4.6 7.4 0 6l4.6-1.4z"/></svg>';
function logroPts(n) { n = Number(n) || 0; return "+" + tokTxt(n); }

// ---- El aviso «LOGRO DESBLOQUEADO»
// Llega lo nuevo de la base (cada minuto): los que su tablet todavía no anunció van a la fila
function logrosLlegan(e) {
  var lg = e && e.logros;
  if (!lg) return;
  (lg.nuevos || []).forEach(function (x) {
    if (LOGROS.anunciados[x.id]) return;
    LOGROS.anunciados[x.id] = true;
    LOGROS.cola.push(x);
  });
  // Si ganó uno nuevo, la sección se vuelve a pedir (y la abierta se pone al día)
  if (LOGROS.ganados != null && lg.ganados !== LOGROS.ganados) { LOGROS.at = 0; if (HUB.tab === "logros" && $("perfilDlg").open) logrosPide(true); }
  LOGROS.ganados = lg.ganados;
  logrosSigue();
}
// Encima de todo: en la capa de arriba del navegador (popover), por encima de Mi perfil, del cobro o de cualquier ventana
// abierta. Sin popover (un navegador viejo), dentro de la ventana abierta o, si no hay, en la página.
function logroAvisoCaja() {
  var el = $("logroAviso");
  if (!el) {
    el = document.createElement("div");
    el.id = "logroAviso"; el.className = "logro-aviso"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite");
    if (typeof el.showPopover === "function") el.setAttribute("popover", "manual");
    document.body.appendChild(el);
  }
  return el;
}
// Objetos desbloqueados cocinando (Edgar, 9/12: «objeto desbloqueado!, similar a la que ya tenemos para los logros»): van a
// la misma fila, uno detrás de otro, con el dibujo del objeto en vez de la copa
function objetosDesbloqueados(lista) {
  (lista || []).forEach(function (o) { if (o && o.nombre) LOGROS.cola.push({ objeto: true, id: o.id, nombre: o.nombre, icono: o.icono }); });
  logrosSigue();
}
function logrosSigue() {
  if (LOGROS.mostrando || !LOGROS.cola.length || !U) return;
  // Con un aviso del sistema a la vista (un error, «ábrela en Caja»…) el logro espera a que se cierre: nunca lo tapa
  var aviso = document.getElementById("notice");
  // (uno escondido dentro de una ventana que se cerró no cuenta: no se ve)
  if (aviso && aviso.classList.contains("show") && aviso.getClientRects().length) { clearTimeout(LOGROS.espera); LOGROS.espera = setTimeout(logrosSigue, 1000); return; }
  var x = LOGROS.cola.shift(), quien = U.id, ses = SHIBU.sesion;
  var el = logroAvisoCaja(), popover = typeof el.showPopover === "function";
  // Si quedan varios en la fila, cada uno dura un poco menos (salen todos, uno detrás de otro)
  var ms = LOGROS.cola.length >= 3 ? 2800 : 4000, r = LOGRO_RAREZA[x.rareza] ? x.rareza : "comun";
  LOGROS.mostrando = true;
  var chispas = '<span class="la-brillo" aria-hidden="true"></span>' +
    '<span class="la-chispa c1" aria-hidden="true">' + LOGRO_DESTELLO + '</span><span class="la-chispa c2" aria-hidden="true">' + LOGRO_DESTELLO + "</span>";
  if (x.objeto) {
    SON.tocar("logro", { rareza: "raro" });
    el.className = "logro-aviso obj r-raro";
    el.innerHTML = '<div class="la-tarjeta"><span class="la-copa la-obj">' + (typeof vmObjIcono === "function" ? vmObjIcono(x.id, x.icono) : esc(x.icono || "")) + "</span>" +
      '<span class="la-txt"><small>POTENCIADOR DESBLOQUEADO</small><b>' + esc(x.nombre) + "</b></span>" +
      '<span class="la-pts">En la máquina</span>' + chispas + "</div>";
    el.setAttribute("aria-label", "Potenciador desbloqueado: " + x.nombre + ". Ya lo puedes comprar en la máquina.");
  } else {
    SON.tocar("logro", { rareza: r });
    el.className = "logro-aviso r-" + r;
    el.innerHTML = '<div class="la-tarjeta"><span class="la-copa">' + LOGRO_COPA + "</span>" +
      '<span class="la-txt"><small>LOGRO DESBLOQUEADO</small><b>' + esc(x.nombre) + "</b></span>" +
      '<span class="la-pts">' + logroPts(x.puntos) + (x.puntos > 0 ? "<small>Reclámalo en Logros</small>" : "") + "</span>" + chispas + "</div>";
    el.setAttribute("aria-label", "Logro desbloqueado: " + x.nombre + ", " + logroPts(x.puntos) + " (" + LOGRO_RAREZA[r] + ")" +
                    (x.puntos > 0 ? ". Reclama sus tokens en la sección Logros." : ""));
  }
  if (popover) { try { if (!el.matches(":popover-open")) el.showPopover(); } catch (err) { /* ya estaba abierto */ } }
  else {
    // (sin popover: dentro de la ventana abierta de más arriba, para que se vea encima de ella)
    var dl = document.querySelectorAll("dialog[open]"), host = dl.length ? dl[dl.length - 1] : document.body;
    if (el.parentNode !== host) host.appendChild(el);
    el.classList.add("abierto");
  }
  void el.offsetWidth; el.classList.add("ve");
  // La base anota que ya se anunció (si no llega, en esta sesión igual no se repite)
  if (!x.objeto) rpc("log_visto", { p_ids: [x.id] }).catch(function () {});
  clearTimeout(LOGROS.t);
  LOGROS.t = setTimeout(function () {
    el.classList.add("va");
    LOGROS.t = setTimeout(function () {
      el.classList.remove("ve", "va", "abierto");
      if (popover) { try { el.hidePopover(); } catch (err) { /* ya cerrado */ } }
      LOGROS.mostrando = false;
      if (U && U.id === quien && SHIBU.sesion === ses) logrosSigue();
    }, shibuQuieto() ? 150 : 420);
  }, ms);
}
// Al salir la maid, lo suyo no lo ve la que entra
function logrosSalir() {
  clearTimeout(LOGROS.t);
  clearTimeout(LOGROS.espera); LOGROS.cola = []; LOGROS.anunciados = {}; LOGROS.mostrando = false; LOGROS.lista = null; LOGROS.at = 0; LOGROS.err = ""; LOGROS.pidiendo = null;
  LOGROS.filtro = "todos"; LOGROS.ganados = null;
  var el = $("logroAviso");
  if (el) { if (el.matches && el.matches(":popover-open")) { try { el.hidePopover(); } catch (err) { /* ya cerrado */ } } el.remove(); }
}

// ---- La sección «Logros» de Mi perfil
// Se pide al entrar a la sección (si pasó un minuto o si ganó uno nuevo)
function logrosPide(siempre) {
  if (!U || LOGROS.pidiendo || (!siempre && LOGROS.lista && Date.now() - LOGROS.at < LOGROS_MS)) return;
  var quien = U.id;
  LOGROS.err = "";
  LOGROS.pidiendo = rpc("log_lista").then(function (v) {
    if (U && U.id === quien) { LOGROS.lista = v; LOGROS.at = Date.now(); }
  }, function (err) { if (U && U.id === quien) LOGROS.err = errMsg(err) || "Sin conexión"; }).then(function () {
    LOGROS.pidiendo = null;
    if (U && U.id === quien && $("perfilDlg").open && HUB.tab === "logros") shibuHubPanel(true);
  });
}
// Lo que dice la pestaña: «23 de 87»
// (con logros por reclamar, eso: Parte 3, Edgar 12/12)
function logrosInfo(e) {
  var lg = e && e.logros; if (!lg) return "";
  return lg.ganados + " de " + lg.total;   // (con premios por reclamar, la estrellita del botón lo avisa: Edgar, 13/12)
}
function logrosFirma() { return LOGROS.at + "|" + LOGROS.err + "|" + LOGROS.filtro + "|" + !!LOGROS.lista + "|" + (LOGROS.cobrando || ""); }
var LOGRO_MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"];
// «4 dic» (con el año si no es este); «largo»: «4 de diciembre», para quien escucha la pantalla
function logroFecha(at, largo) {
  var d = new Date(at); if (isNaN(d)) return "";
  var otro = d.getFullYear() !== new Date().getFullYear();
  return largo ? d.getDate() + " de " + (SHIBU_MESES[d.getMonth()] || "") + (otro ? " de " + d.getFullYear() : "")
    : d.getDate() + " " + LOGRO_MES[d.getMonth()] + (otro ? " " + d.getFullYear() : "");
}
function logroTarjeta(x) {
  var r = LOGRO_RAREZA[x.rareza] ? x.rareza : "comun", ok = !!x.ganado, mist = !ok && x.misterioso;
  var cuenta = !ok && x.meta > 1 && x.actual != null, pct = cuenta ? Math.max(0, Math.min(100, Math.round(x.actual / x.meta * 100))) : 0;
  var nombre = mist ? "???" : x.nombre;
  var cobrar = ok && x.cobrar && x.id;
  return '<article class="lg-card r-' + r + (ok ? " ganado" : "") + (cobrar ? " por-cobrar" : "") + (mist ? " misterio" : "") + '" aria-label="' +
      esc((mist ? "Logro misterioso" : x.nombre) + ", " + LOGRO_RAREZA[r] + ", " + tokTxt(x.puntos) +
          (ok ? ", ganado el " + logroFecha(x.at, true) + (cobrar ? ", tokens por reclamar" : "") : ", por ganar")) + '">' +
    '<span class="lg-ico" aria-hidden="true">' + (mist ? "?" : LOGRO_COPA) + "</span>" +
    '<div class="lg-txt">' +
      '<span class="lg-chip">' + LOGRO_RAREZA[r] + " · " + logroPts(x.puntos).slice(1) + '</span><b class="lg-nom">' + esc(nombre) + "</b>" +
      (mist ? '<p class="lg-pista"><span>Pista:</span> ' + esc(x.pista || "Sigue jugando y lo descubres.") + "</p>" : '<p class="lg-cond">' + esc(x.texto || "") + "</p>") +
      (cuenta ? '<div class="lg-avance"><span class="lg-barra"><i style="width:' + pct + '%"></i></span><small>' + (x.mejor ? "Tu mejor marca: " : "") +
        nf0(Math.min(x.actual, x.meta)) + " de " + nf0(x.meta) + "</small></div>" : "") +
      (ok ? '<p class="lg-fecha">✓ Ganado el ' + esc(logroFecha(x.at)) + "</p>" : "") +
      (cobrar ? '<button type="button" class="lg-cobrar" data-lgcobrar="' + esc(String(x.id)) + '"' + (LOGROS.cobrando ? " disabled" : "") + ">Reclamar <b>" +
        logroPts(x.puntos) + "</b></button>" : "") +
    "</div></article>";
}
function nf0(n) { return new Intl.NumberFormat("es-VE", { maximumFractionDigits: 0 }).format(Number(n) || 0); }
function logrosPanel() {
  var v = LOGROS.lista, cab = shibuHubCab("Logros", "Cada logro te da tokens para la máquina: Común 1, Poco común 2, Raro 3 y Legendario 5.");
  if (!v) {
    if (LOGROS.err) return cab + '<div class="hub-vacio"><b>No se pudieron cargar tus logros.</b><span>' + esc(LOGROS.err) +
      '</span><button type="button" id="lgReintentar">Reintentar</button></div>';
    return cab + '<div class="hub-cargando" role="status" aria-label="Cargando tus logros"><i></i><i></i><i></i></div>';
  }
  var l = v.lista || [], ganados = l.filter(function (x) { return x.ganado; }), faltan = l.length - ganados.length;
  var total = Number(v.total) || l.length, n = ganados.length, pct = total ? Math.round(n / total * 100) : 0;
  var ver = LOGROS.filtro === "ganados" ? ganados.slice().sort(function (a, b) { return String(b.at).localeCompare(String(a.at)) || b.n - a.n; })
    : LOGROS.filtro === "faltan" ? l.filter(function (x) { return !x.ganado; }) : l;
  var boton = function (k, txt, cuantos) {
    return '<button type="button" data-lgfiltro="' + k + '" aria-pressed="' + (LOGROS.filtro === k) + '">' + txt + " <span>" + cuantos + "</span></button>";
  };
  return cab +
    '<div class="lg-resumen"><span class="lg-copa" aria-hidden="true">' + LOGRO_COPA + "</span>" +
      '<div class="lg-cuenta"><b>' + n + '</b> <span>de ' + total + ' logros</span><span class="lg-barra" aria-hidden="true"><i style="width:' + pct + '%"></i></span></div>' +
      '<div class="lg-ganado"><b>' + logroPts(v.puntos) + "</b><small>ganados con logros</small></div></div>" +
    (Number(v.por_cobrar) > 0 ? '<div class="lg-reclamar" role="status"><span class="lg-r-txt"><b>' + shibuS(Number(v.por_cobrar), "logro", "logros") +
      ' por reclamar</b><small>' + logroPts(v.pendientes) + " para la máquina</small></span>" +
      '<button type="button" data-lgcobrar="todos"' + (LOGROS.cobrando ? " disabled" : "") + ">Reclamar todo</button></div>" : "") +
    '<div class="lg-filtros" role="group" aria-label="Qué logros ver">' + boton("todos", "Todos", l.length) + boton("ganados", "Ganados", n) +
      boton("faltan", "Por ganar", faltan) + "</div>" +
    (ver.length ? '<div class="lg-lista">' + ver.map(logroTarjeta).join("") + "</div>"
      : '<p class="hub-vacio lg-nada">' + (LOGROS.filtro === "ganados" ? "Todavía no tienes logros: el primero llega con tu primera comanda cobrada." : "¡Los tienes todos!") + "</p>") +
    '<p class="hub-nota">Cuentan desde que se estrenaron los logros. Los «???» son misteriosos: cuando lo ganas, ves cuál era. Sus tokens se reclaman aquí, tocando «Reclamar», y no cuentan para el Top maid.</p>';
}
$("perfilDlg").addEventListener("click", function (ev) {
  var f = ev.target.closest("[data-lgfiltro]");
  if (f) { LOGROS.filtro = f.dataset.lgfiltro; shibuHubPanel(false); var b = document.querySelector('#perfilBody [data-lgfiltro="' + LOGROS.filtro + '"]'); if (b && HUB.teclado) b.focus(); return; }
  if (ev.target.closest("#lgReintentar")) logrosPide(true);
  var c = ev.target.closest("[data-lgcobrar]");
  if (c && !c.disabled) logrosReclamar(c.dataset.lgcobrar === "todos" ? null : Number(c.dataset.lgcobrar), c);
});
// Reclamar los tokens de un logro (o todos): van a la máquina y se ve cuántos llegaron (Parte 3, Edgar 12/12)
function logrosReclamar(id, boton) {
  if (!U || LOGROS.cobrando) return;
  var quien = U.id;
  LOGROS.cobrando = id == null ? "todos" : String(id); shibuHubPanel(false);
  rpc("log_reclamar", { p_id: id }).then(function (r) {
    if (!U || U.id !== quien) return;
    var t = Number(r && r.tokens) || 0;
    if (SHIBU.est && r && r.saldo != null) SHIBU.est.puntos = r.saldo;
    if (SHIBU.est && SHIBU.est.logros) SHIBU.est.logros.por_cobrar = Math.max(0, (Number(SHIBU.est.logros.por_cobrar) || 0) - (Number(r && r.reclamados) || 0));
    if (t > 0) { SON.tocar("cobro"); toast(logroPts(t) + " para la máquina"); var b = document.querySelector(".lg-resumen .lg-ganado b"); if (b && typeof chispas === "function") chispas(b, 6); }
    if (typeof shibuHubLado === "function") shibuHubLado();
  }, function (err) { if (U && U.id === quien) toast(errMsg(err) || "No se pudo reclamar: prueba otra vez"); }).then(function () {
    LOGROS.cobrando = null;
    if (U && U.id === quien) logrosPide(true);
  });
}
