// ---------------------------------------------------------------- Tienda de Shibu: la máquina expendedora de Mi perfil
// Pedido de Edgar (24/11): la tienda es una máquina expendedora grande. Vive en la sección «Expendedora» de Mi perfil.
// La maid elige el premio en el vidrio (o con el teclado: A1, B2…), mantiene presionado el botón grande y el premio
// cae a la bandeja. La compra la hace la base (tienda_canjear): el premio sale a cocina en Ref 0 y queda en el cierre.
// Las casillas sin premio dicen «Pronto». Comodines (Edgar, 25/11): la máquina tiene una segunda vitrina con los
// comodines, que se compran igual (se elige y se mantiene el botón); los que piden algo (a quién, qué misión, qué
// insignia) lo preguntan antes en el panel.
var VM = { sel: null, tecla: "", ocupada: false, t: 0, modo: "premios", datos: null };
var VM_COLS = 3, VM_MANTENER_MS = 1200, VM_ESPERA_MS = 20000;
// Las filas de la máquina (drops, Edgar 9/12), de arriba hacia abajo, con 3 ofertas cada una que cambian cada día: la
// comida para canjear, los objetos para el bolso, los ingredientes sueltos y los packs de cartas; abajo, las mejoras que
// agrandan la mochila y el bolso para siempre. Cada estante tiene su letra (A, B, C, D, E) y cada casilla su número (A1,
// A2, A3…). Sin drops, la máquina tiene solo las dos primeras filas.
// (VM.modo ya no cambia la vitrina: dice a qué fila ir al abrir, «premios» o «comodines», desde los atajos de «Hoy»)
var VM_FILAS = [{ id: "comida", txt: "Comida", sub: "se canjea por tokens y va a cocina" }, { id: "objetos", txt: "Potenciadores", sub: "van a tus espacios" },
                { id: "ingredientes", txt: "Ingredientes", sub: "cartas sueltas para cocinar" }, { id: "packs", txt: "Packs", sub: "se abren en tu mochila" },
                { id: "mejoras", txt: "Mejoras", sub: "más espacio, para siempre" }];
function vmEsCom(t) { return !!t && t.fila === "objetos"; }
function vmEsDrop(t) { return !!t && (t.fila === "ingredientes" || t.fila === "packs"); }
function vmEsMejora(t) { return !!t && t.fila === "mejoras"; }
// Lo que se paga con su precio de siempre (sin el Cupón ni el premio gratis): los objetos, las cartas y las mejoras
function vmPorPuntos(t) { return vmEsCom(t) || vmEsDrop(t) || vmEsMejora(t); }
function vmClave(t) { return t ? t.fila + ":" + t.id : null; }
function vmHayDrops() { return typeof drpActivo === "function" && drpActivo(); }
// Lo de una fila: la comida de hoy (tienda_hoy), los objetos del sorteo y, con drops, lo de drp_estado
function vmFilaItems(f) {
  var e = SHIBU.est || {};
  if (f === "comida") return e.tienda || [];
  if (f === "objetos") return vmComInfo().catalogo || null;
  if (!vmHayDrops()) return null;
  if (f === "mejoras") return vmMejoras();
  var x = typeof DRP !== "undefined" && DRP.est ? (DRP.est.expendedora || {})[f] : null;
  if (!x) return [];
  return x.map(function (o) {
    return Object.assign({}, o, { id: o.slot, puntos: o.precio, bloqueo: o.comprado ? "comprado" : null });
  });
}
// Las mejoras (Edgar, 9/12): la «Mochila más grande» (+4 espacios, hasta 3 veces: 15, 30 y 50 tokens; Edgar 10/12) y un espacio más en
// el bolso (empieza con 1; 20 y 40 tokens). Son para siempre; la base cobra lo que toque (drp_ampliar). Sin más para
// comprar, dicen «Al máximo».
function vmMejoras() {
  var d = typeof DRP !== "undefined" && DRP.est ? DRP.est : null; if (!d) return [];
  var m = d.mochila, b = d.bolso, out = [];
  if (m) out.push({ id: "mochila", tipo: "mejora", nombre: "Mochila más grande", puntos: m.precio, mas: Number(m.mejora) || 4, lleva: Number(m.mejoras) || 0,
                    max: Number(m.max_mejoras) || 3, espacios: m.espacios, bloqueo: m.precio == null ? "maximo" : null });
  if (b) out.push({ id: "bolso", tipo: "mejora", nombre: "Espacio de potenciador", puntos: b.precio, mas: 1, lleva: Number(b.espacios) || 1, max: Number(b.max) || 3,
                    espacios: b.espacios, bloqueo: b.precio == null ? "bolso_max" : null });
  // La «Sartén de chef» (Edgar, 9/12): sale 1 de cada 3 días (el mismo para todas); ese día se sube un nivel (−10 % de quemar)
  var c = d.cocina;
  if (c && c.sale) out.push({ id: "cocina", tipo: "mejora", nombre: "Sartén de chef", puntos: c.precio, mas: Number(c.mejora) || 10, lleva: Number(c.nivel) || 0,
                    max: Number(c.max) || 3, quema: Number(c.quema), piso: Number(c.piso),
                    bloqueo: c.precio == null ? "maximo_cocina" : c.hoy ? "cocina_hoy" : null });
  return out;
}
function vmMejoraQue(t) {
  if (t.id === "mochila") return "+" + t.mas + " espacios en tu mochila, para siempre. Llevas " + t.lleva + " de " + t.max + "; cada una cuesta más que la anterior.";
  if (t.id === "cocina") {
    var luego = Math.max(t.piso || 0, (t.quema || 0) - t.mas);
    return "Cada nivel baja " + t.mas + " % lo que se quema al cocinar, para siempre. Hoy, un plato de nivel 1 se te quema el " + t.quema + " %" +
      (t.puntos != null ? "; con este nivel, el " + luego + " %" : "") + ". Llevas " + t.lleva + " de " + t.max + " niveles; sale 1 de cada 3 días.";
  }
  return "+1 espacio de potenciador, para siempre. Tienes " + t.lleva + " de " + t.max + " espacios.";
}
function vmMejoraArte(t) {
  return '<span class="vm-mejora"><img src="assets/drops/mejora-' + esc(t.id) + '.png" alt="" draggable="false" decoding="async"><b>' +
    (t.id === "cocina" ? "−" + esc(t.mas) + "%" : "+" + esc(t.mas)) + "</b></span>";
}
// Los estantes: cada fila en estantes de 3 (la comida puede llenar más de uno si Gestión muestra toda la semana)
function vmEstantes() {
  var out = [];
  VM_FILAS.forEach(function (f) {
    var l = vmFilaItems(f.id);
    if (l == null) return;
    var n = Math.max(1, Math.ceil(l.length / VM_COLS));
    for (var k = 0; k < n; k++) out.push({ fila: f, items: l.slice(k * VM_COLS, k * VM_COLS + VM_COLS), primero: k === 0 });
  });
  return out;
}
function vmVeFila(f) {
  var h = document.querySelector('#vmSlots [data-fila="' + f + '"]');
  if (h && h.scrollIntoView) h.scrollIntoView({ block: "start", behavior: shibuQuieto() ? "auto" : "smooth" });
}
// Si la base no contesta a tiempo (internet colgado), la máquina se libera: la maid puede cerrar Mi perfil y seguir
// trabajando. Lo que conteste después ya no se pinta; los puntos se ven bien en la próxima revisión.
function vmEspera(p) {
  var t;
  return Promise.race([p, new Promise(function (_, no) { t = setTimeout(function () { no({ sinRespuesta: true }); }, VM_ESPERA_MS); })])
    .then(function (r) { clearTimeout(t); return r; }, function (e) { clearTimeout(t); throw e; });
}
// La compra sigue siendo de la maid que la empezó: si entró otra, no se le pinta nada
function vmDeQuien(quien) { if (!U || U.id !== quien) throw { otraMaid: true }; }
function vmRed(err) { return !!(err && (err.sinRespuesta || /Failed to fetch|NetworkError|Load failed|network|ERR_|timeout/i.test(errMsg(err)))); }
// Lo que dice si una compra llegó: el último premio pedido o cuántos comodines lleva esta semana
function vmHuella() {
  var e = SHIBU.est || {};
  return JSON.stringify([((e.canjes || [])[0] || {}).id || null, (e.comodines || {}).semana || 0,
                         typeof DRP !== "undefined" && DRP.est ? [DRP.est.expendedora || null, (DRP.est.mochila || {}).mejoras, (DRP.est.bolso || {}).espacios, (DRP.est.cocina || {}).nivel] : null]);
}
// Sin respuesta o sin internet no se sabe si la compra llegó: Mi perfil se puede cerrar, pero la máquina no vende otra
// vez hasta ver en la base si se compró (así no se paga dos veces)
// Lo que pasó también va en la tarjeta de la explicación (VM.aviso): la pantalla verde no se ve en el teléfono acostado
// (auditoría 25/11, s6)
function vmFalla(err, huella) {
  if (err && err.otraMaid) return;
  VM.ocupada = false;
  if (!vmRed(err)) { var m = String(errMsg(err) || "No se pudo comprar"); VM.aviso = { txt: m, tipo: "falta" }; vmBoton(); vmMensaje(m.toUpperCase(), "falta"); return; }
  VM.revisando = true; VM.aviso = { txt: "Sin respuesta: revisando si se compró…", tipo: "falta" }; vmBoton();
  vmMensaje("SIN RESPUESTA · REVISANDO SI SE COMPRÓ…", "falta");
  var quien = U && U.id;
  vmEspera(Promise.resolve().then(function () {
    return Promise.all([shibuEstado(), vmHayDrops() && typeof drpPide === "function" ? drpPide(true) : null]).then(function (x) { return x[0]; });
  })).then(function (e) {
    if (!U || U.id !== quien) return;
    SHIBU.est = e; shibuChip();
    var paso = huella != null && vmHuella() !== huella;
    VM.aviso = paso ? { txt: "Sí se compró.", tipo: "ok" } : { txt: "No se compró: puedes intentar de nuevo.", tipo: "falta" };
    // Si no se compró, lo elegido sigue elegido y su globo dice qué pasó (para volver a intentar); si se compró, se suelta
    var l = vmItems(), idx = -1;
    if (!paso && VM.selClave) for (var k = 0; k < l.length; k++) if (l[k] && vmClave(l[k]) === VM.selClave) { idx = k; break; }
    VM.revisando = false; VM.sel = idx >= 0 ? idx : null;
    if (idx < 0) { VM.selClave = null; VM.datos = null; }
    VM.firma = vmFirma(); vmPintaSlots(); vmSaldo(); vmRecibo();
    if (idx >= 0) { vmEligeMuestra(vmEsCom(l[idx]) && !l[idx].bloqueo ? l[idx] : null); vmEligePinta(); vmBoton(); } else vmEligeMuestra(null);
    vmMensaje(paso ? "SÍ SE COMPRÓ · MIRA EL RECIBO" : "NO SE COMPRÓ · PUEDES INTENTAR DE NUEVO", paso ? "ok" : "falta");
    if (typeof shibuHubLado === "function" && $("perfilDlg").open) shibuHubLado();
  }, function () {
    if (!U || U.id !== quien) return;
    VM.revisando = false; VM.aviso = { txt: "Sin conexión: revisa tus tokens antes de volver a comprar.", tipo: "falta" }; vmBoton();
    vmMensaje("SIN CONEXIÓN · REVISA TUS TOKENS ANTES DE VOLVER A COMPRAR", "falta");
  });
}

function vmCodigo(i) { return String.fromCharCode(65 + Math.floor(i / VM_COLS)) + (i % VM_COLS + 1); }   // A1, A2… B1
function vmCom() { var t = VM.sel == null ? null : vmItems()[VM.sel]; return vmEsCom(t); }
function vmComInfo() { return (SHIBU.est && SHIBU.est.comodines) || {}; }
// El sorteo del día (Edgar, 25/11): cada maid ve sus propios comodines (3); se muestran grandes y al centro
function vmSorteo() { return false; }   // (el sorteo de 3 objetos ya es la fila B de la máquina)
function vmItems() {
  var out = [];
  vmEstantes().forEach(function (s) {
    for (var j = 0; j < VM_COLS; j++) { var t = s.items[j]; out.push(t ? Object.assign({}, t, { fila: s.fila.id }) : null); }
  });
  return out;
}
// Lo que cuesta ahora: con el Cupón de Shibu (comodín), los premios cuestan 30 % menos
function vmPrecio(t) { return !vmPorPuntos(t) && t.precio != null ? t.precio : t.puntos; }
function vmPuntos() { return (SHIBU.est && SHIBU.est.puntos) || 0; }
// Economía (Edgar, 25/11): el nivel 4 de estrellas regala un premio; cada premio dice por qué no se puede pedir ahora
// (la base lo decide: tope del mes, 2 al día, 1 grande por semana, nivel de la ventana premium o unidades de la semana)
function vmRegalo() { return !!(SHIBU.est && SHIBU.est.regalo); }
// En qué nivel de estrellas se abre: el comodín dice el suyo; la premium y la ventana extra, el de su mejora
function vmNivelAbre(t) {
  var e = SHIBU.est || {}, niv = (e.estrellas && e.estrellas.niveles) || [3, 8, 15, 30, 50];
  var n = vmEsCom(t) ? t.nivel : t.abre || e.premium_nivel || 2;
  return { n: n, estrellas: niv[n - 1] };
}
// Hasta qué hora se compra el Control de consola (la base lo manda en las reglas; si no, 6 p. m.) y la hora en palabras
function vmDueloHasta() { var h = (vmComInfo().reglas || {}).duelo_hasta; return /^\d{1,2}$/.test(String(h)) && Number(h) <= 24 ? Number(h) : 18; }
function vmHora(h) { return ((h + 11) % 12 + 1) + (h >= 12 && h < 24 ? " p. m." : " a. m."); }
function vmBloqueoLcd(t) {
  var p = vmNivelAbre(t), r = vmComInfo().reglas || {};
  return { recarga: "RECARGANDO · VUELVE EL DÍA 1", hoy: "YA PEDISTE TUS PREMIOS DE HOY · VUELVE MAÑANA", grande: "1 PREMIO GRANDE POR SEMANA · VUELVE EL LUNES",
           nivel: "SE ABRE CON EL NIVEL " + p.n + " DE ESTRELLAS (" + p.estrellas + " ⭐)", agotado: "AGOTADO ESTA SEMANA · VUELVE EL LUNES",
           semana: "YA COMPRASTE " + (r.semana || 3) + " CARTAS ESTA SEMANA · VUELVE EL LUNES", uno_semana: "ES UNA POR SEMANA · VUELVE EL LUNES",
           activo: "YA LO TIENES PUESTO", activos: "TUS ESPACIOS DE POTENCIADOR ESTÁN LLENOS · SACA UNO O ESPERA A QUE SE ACABE UNO" + (vmHayDrops() ? " · O COMPRA UN ESPACIO EN MEJORAS" : ""),
          
           maximo: "TU MOCHILA YA ESTÁ AL MÁXIMO", bolso_max: "TU BOLSO YA TIENE TODOS SUS ESPACIOS",
           maximo_cocina: "TU SARTÉN DE CHEF YA ESTÁ AL MÁXIMO", cocina_hoy: "HOY YA SUBISTE TU SARTÉN · EL PRÓXIMO NIVEL, CUANDO VUELVA A SALIR",
           receta: "SE DESBLOQUEA COCINANDO " + vmFaltaTxt(t).toUpperCase() + " DEL LIBRO",
           bandera: "HOY YA HAY FOTO DE EQUIPO", insignias: "YA TIENES LAS 3 INSIGNIAS", sin_misiones: "NO TE QUEDAN MISIONES POR CAMBIAR HOY",
           comprado: "YA LA COMPRASTE HOY · MAÑANA SALEN OTRAS", sorteo: "NO TE SALIÓ HOY",
           tarde: "SE COMPRA HASTA LAS " + vmHora(vmDueloHasta()).toUpperCase() + " · VUELVE MAÑANA", meta: "EL LOCAL YA PASÓ LA META DE HOY POR 10 % · VUELVE MAÑANA" }[t.bloqueo] || "";
}
// Cuántas recetas nuevas le faltan para desbloquear un objeto (Edgar, 9/12): «1 receta nueva», «3 recetas nuevas»
function vmFaltaTxt(t) { var n = Number(t && t.falta) || 1; return n === 1 ? "1 receta nueva" : n + " recetas nuevas"; }
function vmBloqueoCorto(t) {
  var r = vmComInfo().reglas || {};
  return { recarga: "Recargando", hoy: "Mañana", grande: "1 por semana", nivel: "Nivel " + vmNivelAbre(t).n, agotado: "Agotado",
           semana: (r.semana || 3) + " por semana", uno_semana: "1 por semana", activo: "Ya puesto", activos: "Sin espacio", maximo: "Al máximo", bolso_max: "Al máximo",
           maximo_cocina: "Al máximo", cocina_hoy: "Ya subió hoy", receta: (Number(t.falta) || 1) === 1 ? "1 receta" : t.falta + " recetas",
           bandera: "Ya hay hoy", insignias: "Completas", sin_misiones: "Sin misiones", comprado: "Comprado", sorteo: "Mañana",
           tarde: "Hasta las " + vmHora(vmDueloHasta()), meta: "Meta lograda" }[t.bloqueo] || "";
}
// Cuánto dura un comodín, en palabras (para el globo de Shibu)
function vmComDura(t) {
  var e = t.efecto;
  // El Control de consola cuenta lo vendido desde que se compra y tiene hora límite (auditoría 25/11, s5)
  if (e === "duelo") return "Vale hoy: cuenta lo que vendan desde que la compras. Se compra hasta las " + vmHora(vmDueloHasta()) + ".";
  // Sin fecha límite (Parte 3, Edgar 12/12): lo del bolso funciona mientras esté adentro y lo que espera a usarse se queda
  if (["sorpresa", "bandera"].indexOf(e) >= 0) return "Vale hoy.";
  if (["x3_proxima", "ficha_dorada", "carta"].indexOf(e) >= 0) return "Vale para la próxima y no vence: se queda hasta que lo uses.";
  if (e === "x2_finde") return "Duplica cada sábado y domingo. No vence: funciona mientras ocupe su espacio de potenciador.";
  if (e === "doble_media" || e === "mapa") return "Vale para mañana.";
  if (e === "reloj") return "No ocupa lugar.";
  if (e === "cupon") return "Vale para tu próximo premio de la máquina y no vence.";
  if (["fichas3", "regalo", "premio_sorpresa", "insignia", "cambio"].indexOf(e) >= 0) return "Es al momento y no ocupa lugar.";
  return "No vence: funciona mientras ocupe su espacio de potenciador.";
}
// (las recetas del libro van en la firma: cuando llegan, la fila de comida cambia la foto por el dibujo del plato)
function vmFirma() {
  return JSON.stringify([vmItems(), vmPuntos(), ((SHIBU.est && SHIBU.est.canjes) || []).length, vmRegalo(), vmComInfo().activos,
                         typeof DRP !== "undefined" && DRP.est ? (DRP.est.recetas || []).length : 0]);
}
// Las cartas que multiplican se juntan, pero una misión nunca vale más de ×3 (Edgar, 1/12; auditoría 30/11, E10)
var VM_TOPE = "Juntas, una misión vale como máximo ×3.";
// Lo primero que dice la pantalla: si la máquina se recarga, si ya pidió lo del día o si tiene un premio gratis
function vmMensajeInicial() {
  var e = SHIBU.est || {}, comida = e.tienda || [];
  if (comida.length && comida.every(function (x) { return x.bloqueo === "recarga"; })) {
    vmMensaje("LA COMIDA SE RECARGA · VUELVE EL DÍA 1", "falta"); vmGlobo("La comida se está recargando: vuelve el día 1. Lo demás de la máquina sigue abierto."); return;
  }
  if (e.canjes_dia && e.canjes_hoy >= e.canjes_dia) {
    vmMensaje("YA PEDISTE TUS " + e.canjes_dia + " PREMIOS DE COMIDA DE HOY", "falta"); vmGlobo("Por hoy ya pediste tu comida. Lo demás de la máquina sigue abierto."); return;
  }
  if (vmRegalo()) { vmMensaje("🎁 TIENES 1 PREMIO GRATIS", "ok"); vmGlobo("¡Llegaste al nivel 4 de estrellas! Elige la comida que quieras: va por la casa."); return; }
  // Con el nivel pero sin los días trabajados que piden el premio gratis y el premio extra del día (auditoría 30/11, E3):
  // la pantalla lo dice (en la Fire el globo de Shibu no se ve)
  var dias = typeof shibuDiasRegalo === "function" ? shibuDiasRegalo(e, ["gratis", "canje"]) : null;
  if (dias) {
    vmMensaje("🎁 PREMIO GRATIS Y PREMIO EXTRA: CON " + dias.pide + " DÍAS TRABAJADOS · LLEVAS " + dias.lleva);
    vmGlobo("Tu premio gratis y el premio extra del día se abren con " + dias.pide + " días trabajados: llevas " + dias.lleva + ".");
    return;
  }
  vmMensaje("ELIGE ALGO DE LA MÁQUINA"); vmGlobo("");
}
// Lo del bolso, debajo de lo que hace cada objeto: cuántos lleva y cuántos compró esta semana (y el tope de las que multiplican)
function vmBolsoLinea() {
  var c = vmComInfo(), r = c.reglas || {};
  return c.catalogo ? "Espacios de potenciador: " + (c.ocupados || 0) + " de " + (c.espacios || 1) + " · esta semana: " + (c.semana || 0) + " de " + (r.semana || 3) + ". " + VM_TOPE : "";
}
// Los objetos del día: cuántos caben en el bolso, cuántos se compran por semana y el tope de los que multiplican (E10)
function vmGloboObjetos() {
  var c = vmComInfo(), r = c.reglas || {};
  if (!c.catalogo || !c.catalogo.length) return;
  vmGlobo("Hoy te salieron estos " + c.catalogo.length + " potenciadores; mañana salen otros. Tienes " + shibuS(c.espacios || 3, "espacio de potenciador", "espacios de potenciador") +
    " y puedes comprar " + (r.semana || 3) + " por semana (llevas " + (c.semana || 0) + "). " + VM_TOPE);
}
// Abrir la tienda es abrir Mi perfil en la expendedora
function abrirTienda() { if (typeof shibuPerfil === "function") shibuPerfil("tienda"); }
// Mi perfil dibuja la máquina al entrar a la sección; lo nuevo de la base la pone al día sin reiniciarla
function vmAbre(cont) {
  if (!cont) return;
  vmSuelta(false);
  VM.sel = null; VM.selClave = null; VM.tecla = ""; VM.ocupada = false; VM.datos = null; VM.aviso = null;
  VM.firma = vmFirma();
  vmDibuja(cont);
  vmMensajeInicial();
  // Desde «Hoy»: «Cartas» lleva a la fila de los objetos y Shibu explica sus reglas
  if (VM.modo === "comodines") { setTimeout(function () { vmVeFila("objetos"); }, 60); vmGloboObjetos(); }
  VM.modo = "premios";
  if (vmHayDrops() && typeof drpPide === "function") { drpBandejaPinta(); drpPide(false); }
}
function vmAlDia() {
  if (!$("vmSlots") || VM.ocupada || VM.t) return;
  // Solo si cambió algo (premios, saldo o compras): así no parpadean las fotos cada minuto
  var firma = vmFirma();
  if (firma === VM.firma) return;
  VM.firma = firma;
  var datos = VM.datos, aviso = VM.aviso;
  vmPintaSlots(); vmSaldo(); vmRecibo(); vmModos(); vmTeclado();
  // Lo elegido se vuelve a buscar por su fila y su número (si la máquina cambió de orden, no queda elegido otro)
  var ya = -1, l = vmItems();
  if (VM.sel != null) for (var k = 0; k < l.length; k++) if (l[k] && vmClave(l[k]) === VM.selClave) { ya = k; break; }
  if (ya >= 0) { vmElige(ya); VM.datos = datos; VM.aviso = aviso; vmEligePinta(); vmBoton(); }
  else { VM.sel = null; VM.selClave = null; vmEligeMuestra(null); vmMensajeInicial(); }
}
// ---- Dibujo de la máquina
// La máquina entera a la vista, sin deslizar (Edgar, 9/12: «que se vea todo sin necesidad de scroll… cada efecto se explica
// al presionar, así ahorramos el espacio de la derecha»). Arriba el letrero; en el vidrio, cada fila de la máquina es una
// columna con sus 3 casillas; al tocar una, su explicación sale en un globo a su lado, con el botón MANTÉN para comprarla.
// Abajo, el tablero: Shibu, la pantalla con el saldo, la bandeja donde cae lo comprado, el recibo y «Vender cartas» (la
// bandeja de las cartas sube por encima de la máquina, sin salir de la pantalla).
function vmDibuja(cont) {
  var focos = "";
  for (var i = 0; i < 22; i++) focos += "<i></i>";
  cont.innerHTML =
    '<div class="vm-sala v2">' +
    '<div class="vm" role="group" aria-label="Máquina de premios de Shibu">' +
      '<div class="vm-letrero"><span class="vm-focos" aria-hidden="true">' + focos + '</span>' + vmCambiarHtml() +
        '<span class="vm-marca"><b>SHIBU MART</b><small>' + (vmHayDrops() ? 'Comida, potenciadores, ingredientes, packs y mejoras<span class="vm-marca-pt"> · se pagan con tokens</span>' : "Premios para maids · se pagan con tokens") + "</small></span></div>" +
      '<div class="vm-cuerpo">' +
        '<div class="vm-vidrio" id="vmVidrio"><div class="vm-modos" id="vmModos" role="tablist" aria-label="Vitrinas de la máquina"></div>' +
          '<div class="vm-estantes" id="vmSlots"></div><i class="vm-reflejo" aria-hidden="true"></i></div>' +
        '<div class="vm-pop" id="vmPop" role="group" aria-label="Lo que elegiste" hidden>' +
          '<button type="button" class="vm-pop-x" id="vmPopX" aria-label="Cerrar">×</button>' +
          '<div class="vm-info" id="vmInfo"></div><div class="vm-elige" id="vmElige" hidden></div>' +
          '<div class="vm-boton-caja"><button type="button" class="vm-comprar" id="vmComprar" disabled aria-label="Mantén presionado para comprar">' +
            '<span class="vm-carga" aria-hidden="true"></span><span class="vm-comprar-txt"><b>MANTÉN</b><small>para comprar</small></span></button></div>' +
        "</div>" +
      "</div>" +
      '<div class="vm-tablero">' +
        '<div class="vm-shibu">' + shibuCara("media") + '<p class="vm-globo" id="vmGlobo" hidden></p></div>' +
        '<div class="vm-lcd" role="status" aria-live="polite"><div class="lcd-fila"><small>SALDO</small><b><span id="vmSaldo">0</span> TOKENS</b></div>' +
          '<div class="lcd-msg" id="vmMsg"></div></div>' +
        '<div class="vm-bandeja"><div class="vm-hueco" id="vmHueco"><span class="vm-hueco-txt">RETIRA AQUÍ</span></div><span class="vm-tapa" id="vmTapa" aria-hidden="true"></span></div>' +
        '<div class="vm-acc"><button type="button" class="vm-acc-b" id="vmVerRecibo" aria-expanded="false" aria-controls="vmRecibo">Recibo</button>' +
          (vmHayDrops() ? '<button type="button" class="vm-acc-b rosa" id="vmIrVender" aria-expanded="false" aria-controls="drpBandejaCaja">Vender cartas</button>' : "") +
        "</div>" +
        '<div class="vm-recibo" id="vmRecibo" hidden></div>' +
      "</div>" +
    "</div>" +
    (vmHayDrops() ? '<div class="drp-bandeja-caja" id="drpBandejaCaja" hidden></div>' : "") + "</div>";
  cont.classList.remove("con-bandeja");
  var pb = cont.closest(".hub-panel"); if (pb) pb.classList.remove("con-bandeja");
  vmModos(); vmPintaSlots(); vmSaldo(); vmRecibo();
}
// El globo de la explicación va al lado de la casilla elegida (a la derecha si cabe; si no, a la izquierda) y sin salirse del
// vidrio. En el teléfono es una hoja pegada abajo (lo decide el CSS: ahí no es «absolute»).
function vmPopUbica() {
  var pop = $("vmPop"); if (!pop) return;
  var s = VM.sel == null || VM.ocupada ? null : document.querySelector('#vmSlots .vm-slot[data-i="' + VM.sel + '"]');
  pop.hidden = !s;
  if (!s) return;
  if (getComputedStyle(pop).position !== "absolute") { pop.style.left = pop.style.top = ""; return; }
  var cu = pop.parentNode.getBoundingClientRect(), r = s.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight, x, y;
  if (r.right - cu.left + 8 + w <= cu.width - 4) { x = r.right - cu.left + 8; pop.dataset.lado = "der"; }
  else if (r.left - cu.left - 8 - w >= 4) { x = r.left - cu.left - 8 - w; pop.dataset.lado = "izq"; }
  else { x = Math.max(4, Math.min(cu.width - w - 4, r.left - cu.left + (r.width - w) / 2)); pop.dataset.lado = "sobre"; }
  y = Math.max(4, Math.min(cu.height - h - 4, r.top - cu.top));
  pop.style.left = Math.round(x) + "px"; pop.style.top = Math.round(y) + "px";
}
// Cerrar el globo: no queda nada elegido
function vmSuelto() {
  if (VM.ocupada || VM.revisando) return;
  vmSuelta(false);
  VM.sel = null; VM.selClave = null; VM.tecla = ""; VM.datos = null; VM.aviso = null;
  Array.prototype.forEach.call(document.querySelectorAll("#vmSlots .vm-slot.sel"), function (x) { x.classList.remove("sel"); });
  vmEligeMuestra(null); vmBoton(); vmMensajeInicial();
}
// Las dos vitrinas: Premios y Comodines (la de comodines sale cuando la base los manda)
function vmModos() {
  var m = $("vmModos"); if (m) { m.hidden = true; m.innerHTML = ""; }
  if ($("vmVidrio")) { $("vmVidrio").classList.add("filas"); $("vmVidrio").classList.remove("com", "sorteo"); }
}
function vmCambiaModo(m) { vmVeFila(m === "comodines" ? "objetos" : m === "premios" ? "comida" : m); }
function vmPintaSlots() {
  var pts = vmPuntos(), h = "", i = 0;
  vmEstantes().forEach(function (s) {
    h += '<div class="vm-col" data-col="' + s.fila.id + '">' + (s.primero
      ? '<div class="vm-fila-tit" data-fila="' + s.fila.id + '">' + esc(vmCodigo(i).charAt(0) + " · " + s.fila.txt) + " <small>" + esc(s.fila.sub) + "</small></div>"
      : '<div class="vm-col-tit" aria-hidden="true">' + esc(vmCodigo(i).charAt(0) + " · " + s.fila.txt) + "</div>");
    for (var j = 0; j < VM_COLS; j++, i++) {
      var t = s.items[j] ? Object.assign({}, s.items[j], { fila: s.fila.id }) : null, cod = vmCodigo(i);
      if (!t) {
        h += '<div class="vm-slot vacio" aria-hidden="true"><span class="vm-prod"><svg viewBox="0 0 24 24"><path d="M7 11V8a5 5 0 0 1 10 0v3"/><rect x="5" y="11" width="14" height="10" rx="2.5"/></svg></span>' +
          '<span class="vm-espiral"></span><span class="vm-etiqueta"><b>' + cod + "</b><span>" + (s.fila.id === "comida" ? "Pronto" : "—") + "</span></span></div>";
        continue;
      }
      h += vmEsCom(t) ? vmSlotCom(t, i, cod, pts) : vmEsDrop(t) ? vmSlotDrop(t, i, cod, pts) : vmEsMejora(t) ? vmSlotMejora(t, i, cod, pts) : vmSlotPremio(t, i, cod, pts);
    }
    h += "</div>";
  });
  $("vmSlots").innerHTML = h;
  vmBoton();
}
// Un premio de comida: su foto, el nombre y en la etiqueta el código y el precio (con el Cupón, tachado)
function vmSlotPremio(t, i, cod, pts) {
  var gratis = vmRegalo(), alcanza = !t.bloqueo && (gratis || pts >= vmPrecio(t));
  var precio = gratis ? "GRATIS" : vmPrecio(t) < t.puntos ? tokIco() + "<s>" + t.puntos + "</s> " + vmPrecio(t) : tokIco() + t.puntos;
  var quedan = t.ventana === "rota" && t.quedan != null && !t.bloqueo ? '<span class="vm-quedan' + (t.quedan <= 2 ? " poco" : "") + '">' +
    (t.quedan <= 2 ? "¡Quedan " + t.quedan + "!" : "Quedan " + t.quedan) + "</span>" : "";
  return '<button type="button" class="vm-slot ' + (alcanza ? "alcanza" : "falta") + (t.bloqueo ? " bloq b-" + t.bloqueo : "") + (t.ventana ? " v-" + t.ventana : "") +
    (VM.sel === i ? " sel" : "") + '" data-i="' + i + '" aria-label="' +
    esc(cod + ", " + t.nombre + ", " + (gratis ? "gratis" : tokTxt(vmPrecio(t))) + (t.bloqueo ? ", " + vmBloqueoCorto(t) : "")) + '">' +
    (t.ventana === "premium" ? '<span class="vm-cinta-premium">PREMIUM</span>' : t.extra ? '<span class="vm-cinta-premium extra">EXTRA</span>' : "") + quedan +
    '<span class="vm-prod">' + shibuFoto(t) + '</span><span class="vm-espiral"></span>' +
    (t.bloqueo ? '<span class="vm-bloq">' + (t.bloqueo === "nivel" ? "🔒 " : "") + esc(vmBloqueoCorto(t)) + "</span>" : "") +
    '<span class="vm-nombre">' + esc(t.nombre) + '</span><span class="vm-etiqueta"><b>' + cod + "</b><span>" + precio + "</span></span></button>";
}
// Un ingrediente o un pack (drops): la carta, el nombre y en la etiqueta el código y el precio
function vmDropArte(t) {
  return t.tipo === "pack" ? drpPackHtml(t.ref) : drpCarta({ tipo: "ingrediente", item: t.ref, nombre: t.nombre, rareza: t.rareza, zona: t.zona, icono: t.icono, tercios: t.tercios }, {});
}
function vmDropFicha(t) {
  if (t.tipo === "pack") return drpPackHtml(t.ref);
  var r = typeof DRP_RAREZA !== "undefined" && DRP_RAREZA[t.rareza] ? t.rareza : "comun";
  return '<span class="drp-ranura vm-ficha r-' + r + (t.zona ? " z-" + esc(t.zona) : "") + ' t-ingrediente">' + (drpPixel(t.ref) || drpSvg(t.icono)) + "</span>";
}
function vmSlotDrop(t, i, cod, pts) {
  var ok = !t.bloqueo && pts >= t.puntos;
  return '<button type="button" class="vm-slot drp ' + (ok ? "alcanza" : "falta") + (t.bloqueo ? " bloq b-" + esc(t.bloqueo) : "") + (VM.sel === i ? " sel" : "") +
    '" data-i="' + i + '" aria-label="' + esc(cod + ", " + t.nombre + ", " + tokTxt(t.puntos) + (t.bloqueo ? ", " + vmBloqueoCorto(t) : "")) + '">' +
    '<span class="vm-prod">' + vmDropFicha(t) + '</span><span class="vm-espiral"></span>' +
    (t.bloqueo ? '<span class="vm-bloq">' + (t.bloqueo === "comprado" ? "✓ " : "") + esc(vmBloqueoCorto(t)) + "</span>" : "") +
    '<span class="vm-nombre">' + esc(t.nombre) + '</span><span class="vm-etiqueta"><b>' + cod + "</b><span>" + tokIco() + t.puntos + "</span></span></button>";
}
// Una mejora: su dibujo (la mochila o el bolso) con cuánto agranda, y en la etiqueta el código y el precio («MÁX» si ya no hay más)
function vmSlotMejora(t, i, cod, pts) {
  var ok = !t.bloqueo && t.puntos != null && pts >= t.puntos, tope = t.bloqueo === "maximo" || t.bloqueo === "bolso_max" || t.bloqueo === "maximo_cocina";
  return '<button type="button" class="vm-slot mejora ' + (ok ? "alcanza" : "falta") + (t.bloqueo ? " bloq b-" + esc(t.bloqueo) : "") + (VM.sel === i ? " sel" : "") +
    '" data-i="' + i + '" aria-label="' + esc(cod + ", " + t.nombre + ", " + (t.puntos == null ? "al máximo" : tokTxt(t.puntos)) + (t.bloqueo && !tope ? ", " + vmBloqueoCorto(t) : "")) + '">' +
    '<span class="vm-prod">' + vmMejoraArte(t) + '</span><span class="vm-espiral"></span>' +
    (t.bloqueo ? '<span class="vm-bloq">' + (tope ? "✓ " : "") + esc(vmBloqueoCorto(t)) + "</span>" : "") +
    '<span class="vm-nombre">' + esc(t.nombre) + '</span><span class="vm-etiqueta"><b>' + cod + "</b><span>" + (t.puntos == null ? "MÁX" : tokIco() + t.puntos) + "</span></span></button>";
}
// Un comodín es una carta (Edgar, 25/11): arriba su código y su precio, el dibujo, el nombre y lo que hace; si no se puede
// comprar, dice por qué. Los dibujos se ponen en VM_ARTE (id del comodín → imagen) a medida que llegan.
var VM_ARTE = {};
// Los objetos en pixel art (Edgar, 9/12: «actualiza los iconos de objetos en el mart a pixel art»): assets/objetos/obj-<id>.png,
// 32 × 32, los dibuja scripts/objetos-pixel.py. Un objeto nuevo que todavía no tiene dibujo sigue con su ícono.
var VM_OBJ_PX = 44;   // los 35 del 9/12 y los 9 de botín del 10/12
function vmObjPx(id) { id = Number(id); return id >= 1 && id <= VM_OBJ_PX ? "assets/objetos/obj-" + id + ".png" : ""; }
function vmObjIcono(id, icono, cls) {
  var px = vmObjPx(id);
  return px ? '<img class="obj-px' + (cls ? " " + cls : "") + '" src="' + px + '" alt="" draggable="false" decoding="async">' : '<i aria-hidden="true">' + esc(icono || "✨") + "</i>";
}
function vmArte(t) {
  var a = VM_ARTE[t.id];
  return a ? '<img src="' + esc(a) + '" alt="" loading="lazy">' : vmObjIcono(t.id, t.icono);
}
function vmSlotCom(t, i, cod, pts) {
  var ok = !t.bloqueo && pts >= t.puntos;
  // (Parte 5, propuesta: el potenciador como lo demás de la máquina: su dibujo grande, el nombre y abajo el código y el precio)
  if (document.querySelector(".vm-sala.v2")) return '<button type="button" class="vm-slot com v3 n' + (Number(t.nivel) || 0) + " " + (ok ? "alcanza" : "falta") +
    (t.bloqueo ? " bloq b-" + esc(t.bloqueo) : "") + (VM.sel === i ? " sel" : "") + '" data-i="' + i + '" aria-label="' +
    esc(cod + ", " + t.nombre + ", " + tokTxt(t.puntos) + (t.bloqueo ? ", " + vmBloqueoCorto(t) : "")) + '">' +
    '<span class="vm-prod"><span class="vm-obj">' + vmArte(t) + "</span></span>" +
    (t.bloqueo ? '<span class="vm-bloq">' + (t.bloqueo === "nivel" || t.bloqueo === "receta" ? "🔒 " : t.bloqueo === "comprado" ? "✓ " : "") + esc(vmBloqueoCorto(t)) + "</span>" : "") +
    '<span class="vm-nombre">' + esc(t.nombre) + '</span><span class="vm-etiqueta"><b>' + cod + "</b><span>" + tokIco() + t.puntos + "</span></span></button>";
  return '<button type="button" class="vm-slot com carta-c n' + (Number(t.nivel) || 0) + " " + (ok ? "alcanza" : "falta") + (t.bloqueo ? " bloq b-" + esc(t.bloqueo) : "") +
    (VM.sel === i ? " sel" : "") + '" data-i="' + i + '" aria-label="' + esc(cod + ", potenciador " + t.nombre + ", " + tokTxt(t.puntos) + (t.bloqueo ? ", " + vmBloqueoCorto(t) : "")) + '">' +
    '<span class="cc-cab"><b>' + cod + "</b><span>" + tokIco() + t.puntos + "</span></span>" +
    '<span class="vm-prod cc-arte">' + vmArte(t) + "</span>" +
    (t.bloqueo ? '<span class="vm-bloq">' + (t.bloqueo === "nivel" || t.bloqueo === "receta" ? "🔒 " : t.bloqueo === "comprado" ? "✓ " : "") + esc(vmBloqueoCorto(t)) + "</span>" : "") +
    '<span class="vm-nombre">' + esc(t.nombre) + '</span><span class="cc-texto">' + esc(t.texto || "") + "</span></button>";
}
// La carta chiquita que cae a la bandeja
function vmCartaMini(t) {
  return '<span class="cc-mini n' + (Number(t.nivel) || 0) + '" aria-hidden="true"><span class="cc-arte">' + vmArte(t) + "</span></span>";
}
function vmCapsula(t) { return '<span class="vm-capsula" aria-hidden="true">' + vmObjIcono(t.id, t.icono) + "</span>"; }
function vmTeclado() {
  var filas = Math.max(1, Math.ceil(vmItems().length / VM_COLS)), k = "";
  // Arriba las letras (estantes) y el borrar; abajo los números (columnas)
  for (var f = 0; f < Math.min(filas, 7); f++) k += '<button type="button" data-k="' + String.fromCharCode(65 + f) + '">' + String.fromCharCode(65 + f) + "</button>";
  k += '<button type="button" class="vm-borrar" data-k="borrar">Borrar</button>';
  for (var c = 1; c <= VM_COLS; c++) k += '<button type="button" data-k="' + c + '">' + c + "</button>";
  if ($("vmTeclado")) $("vmTeclado").innerHTML = k;
}
function vmSaldo(desde) {
  var b = $("vmSaldo"); if (!b) return;
  if (desde != null) shibuCuentaEn(b, desde, vmPuntos(), 900); else b.textContent = vmPuntos();
  // (el precio de «Cambiar» llega con el estado de los drops, que puede venir después de dibujar la máquina)
  var c = $("vmCambiar"), n = vmCambioPrecio(), pb = c && c.querySelector("b");
  if (pb && c.getAttribute("aria-label") !== "Cambiar la máquina por " + n + " tokens") { pb.innerHTML = tokIco() + n; c.setAttribute("aria-label", "Cambiar la máquina por " + n + " tokens"); }
}
function vmRecibo() {
  if (!$("vmRecibo")) return;
  var c = ((SHIBU.est && SHIBU.est.canjes) || []).slice(0, 3), est = { entregado: "A cocina", pendiente: "Esperando", rechazado: "No salió" }, com = vmComInfo();
  $("vmRecibo").innerHTML = '<b class="rec-tit">MIS PREMIOS</b>' + (c.length ? "<ol>" + c.map(function (x) {
    return '<li><span>' + esc(x.nombre) + "</span><span>" + (x.regalo ? "Gratis" : tokTxt(x.puntos)) + " · " + esc(est[x.estado] || x.estado) + "</span></li>";
  }).join("") + "</ol>" : '<p>Todavía no compras comida.</p>') +
    (com.catalogo ? vmReciboBolso(com) : "");
}
// Lo que lleva en el bolso (lo que sacó del bolso no cuenta): el objeto y hasta cuándo vale
function vmReciboBolso(com) {
  var a = (com.activos || []).filter(function (x) { return !x.fuera; });
  return '<b class="rec-tit">ESPACIOS DE POTENCIADOR · ' + (com.ocupados || 0) + " DE " + (com.espacios || 3) + "</b>" + (a.length ? "<ol>" + a.slice(0, 5).map(function (x) {
    return "<li><span>" + (vmObjPx(x.comodin) ? vmObjIcono(x.comodin, x.icono, "rec-ico") + " " : esc((x.icono || "") + " ")) + esc(x.nombre) + "</span><span>" +
      esc(typeof shibuComCuando === "function" ? shibuComCuando(x) : "") + "</span></li>";
  }).join("") + "</ol>" : "<p>Vacío: compra un potenciador en la máquina.</p>");
}
function vmMensaje(txt, tipo) {
  var m = $("vmMsg"); if (!m) return;
  m.textContent = txt; m.className = "lcd-msg" + (tipo ? " " + tipo : "");
}
// ---- Cambiar la máquina (Parte 5, Edgar 12/12: «roll de 5 tokens: cambia todo menos la comida, solo para esa maid»): salen
// otros potenciadores, ingredientes y packs para ella sola; la comida y las mejoras quedan como están. Lo cobra la base.
// Lo que cuesta «Cambiar» lo manda la base (drp_estado → cambio.precio; 5 tokens si una base vieja no lo manda)
var VM_CAMBIO = 5;
function vmCambioPrecio() { var c = typeof DRP !== "undefined" && DRP.est && DRP.est.cambio, n = c && Number(c.precio); return n > 0 ? n : VM_CAMBIO; }
function vmCambiarHtml() {
  var n = vmCambioPrecio();
  return vmHayDrops() ? '<button type="button" class="vm-cambiar" id="vmCambiar" aria-label="Cambiar la máquina por ' + n + ' tokens">' +
    '<span class="vc-ico" aria-hidden="true">↻</span><span class="vc-txt">Cambiar</span><b>' + tokIco() + n + "</b></button>" : "";
}
function vmCambiarPide() {
  if (VM.ocupada || !U) return;
  var n = vmCambioPrecio();
  if (vmPuntos() < n) { vmGlobo("Cambiar la máquina cuesta " + tokTxt(n) + ": te faltan tokens."); return; }
  if (typeof drpDlg !== "function") return;
  drpDlg("¿Cambiar la máquina?", "Por " + tokTxt(n) + " salen otros potenciadores, ingredientes y packs de hoy, solo para ti. La comida y las mejoras no cambian.",
    '<div class="vm-cambio-ej" aria-hidden="true"><span>B</span><span>C</span><span>D</span><i>↻</i></div>',
    [{ txt: "Cambiar por " + tokTxt(n), si: true, accion: "vmcambiar" }, { txt: "No" }]);
}
function vmCambiar() {
  if (VM.ocupada || !U) return;
  var quien = U.id; VM.ocupada = true;
  vmMensaje("CAMBIANDO LA MÁQUINA…", "ok");
  var vid = $("vmVidrio"); if (vid) vid.classList.add("cambiando");
  vmEspera(rpc("drp_cambiar_maquina", {})).then(function () {
    return Promise.all([shibuEstado(), typeof drpPide === "function" ? drpPide(true) : null]).then(function (x) { return x[0]; });
  }).then(function (e) {
    if (!U || U.id !== quien) return;
    SHIBU.est = e; shibuChip(); VM.ocupada = false; VM.sel = null; VM.selClave = null;
    VM.firma = vmFirma(); vmPintaSlots(); vmSaldo();
    if (vid) { vid.classList.remove("cambiando"); void vid.offsetWidth; vid.classList.add("cambio"); setTimeout(function () { vid.classList.remove("cambio"); }, 900); }
    vmMensaje("¡LISTO! MIRA LO NUEVO DE HOY", "ok"); vmGlobo("¡Cambié la máquina! Lo nuevo es solo para ti, hasta mañana.");
    if (typeof shibuHubLado === "function" && $("perfilDlg").open) shibuHubLado();
  }, function (err) {
    VM.ocupada = false; if (vid) vid.classList.remove("cambiando");
    var m = String(errMsg(err) || "No se pudo cambiar la máquina"); vmMensaje(m.toUpperCase(), "falta"); vmGlobo(m);
  });
}
document.addEventListener("click", function (ev) { if (ev.target.closest && ev.target.closest("#vmCambiar")) vmCambiarPide(); });
function vmGlobo(txt) {
  var g = $("vmGlobo"); if (!g) return;
  clearTimeout(VM.globoT);
  g.hidden = !txt;
  if (!txt) return;
  shibuEscribe(g, txt);
  VM.globoT = setTimeout(function () { g.hidden = true; }, 7000 + txt.length * 45);
}
// El botón grande se prende cuando lo elegido alcanza
function vmBoton() {
  var b = $("vmComprar"); if (!b) return;
  var t = VM.sel == null ? null : vmItems()[VM.sel];
  b.disabled = VM.ocupada || VM.revisando || !t || !!t.bloqueo ||
    (vmEsCom(t) ? vmPuntos() < t.puntos || (!!t.elige && !VM.datos) : vmEsDrop(t) || vmEsMejora(t) ? t.puntos == null || vmPuntos() < t.puntos : !vmRegalo() && vmPuntos() < vmPrecio(t));
  vmInfoPinta();
}
// La tarjeta de la explicación. VM.aviso: lo que acaba de pasar (lo que dio la compra, por qué no se pudo o que está
// revisando si llegó); la pantalla verde y el globo de Shibu no se ven en todos los tamaños y esta tarjeta sí (auditoría
// 25/11, s4 y s6). Se borra al elegir otra cosa.
var VM_GUIA = "Elige abajo y luego mantén el botón rosado.";
function vmDropQue(t) {
  if (t.tipo === "pack") {
    var z = { "pack-tokio": "ramen, postres y bebidas", "pack-dessert": "postres y bebidas", "pack-edo": "Edo" }[t.ref];
    return z ? "5 cartas de " + z + ": 3 comunes, 1 poco común y 1 sorpresa. Se abre en tu mochila." :
      { "pack-chef": "1 página de receta que no tienes (si ya las tienes todas, una repetida) y 4 ingredientes de cualquier zona.", "pack-special": "5 cartas de cualquier zona; una trae neón, dorado o especial.",
        "pack-idol": "3 cartas: 2 poco comunes y 1 rara asegurada, que 1 de cada 4 veces es legendaria." }[t.ref] || "Un pack de cartas.";
  }
  return "Ingrediente " + ((typeof DRP_RAREZA !== "undefined" && DRP_RAREZA[t.rareza]) || "").toLowerCase() + (t.zona ? " de " + ((typeof DRP_ZONA !== "undefined" && DRP_ZONA[t.zona]) || t.zona) : "") +
    ". Sirve para cocinar las recetas de tu libro; vendido vale " + drpValor(t.tercios) + ".";
}
function vmInfoIcono(t) {
  return vmEsCom(t) ? '<span class="vi-ico cc-arte">' + vmArte(t) + "</span>" : vmEsDrop(t) ? '<span class="vi-ico vi-drp">' + vmDropArte(t) + "</span>"
    : vmEsMejora(t) ? '<span class="vi-ico vi-drp">' + vmMejoraArte(t) + "</span>"
    : '<span class="vi-foto">' + shibuFoto(t) + "</span>";
}
function vmInfoPinta() {
  var box = $("vmInfo"); if (!box) return;
  vmPopUbica();
  var t = VM.sel == null ? null : vmItems()[VM.sel], com = vmEsCom(t), drop = vmEsDrop(t), mej = vmEsMejora(t), av = VM.aviso, cls = av ? (av.tipo === "ok" ? " si" : " no") : "";
  // (sin nada elegido el globo no se ve: lo que pasó lo dice la pantalla verde del tablero)
  if (!t) { box.className = "vm-info"; box.innerHTML = ""; return; }
  var precio = com || drop || mej ? t.puntos : vmRegalo() ? 0 : vmPrecio(t), falta = precio == null ? 0 : precio - vmPuntos();
  var listo = !t.bloqueo && falta <= 0 && !(com && t.elige && !VM.datos);
  var estado = VM.ocupada ? "Comprando…" : av ? av.txt : t.bloqueo ? vmBloqueoLcd(t).charAt(0) + vmBloqueoLcd(t).slice(1).toLowerCase() :
    falta > 0 ? "Te faltan " + tokTxt(falta) + "." : com && t.elige && !VM.datos ? VM_GUIA :
    "Mantén presionado el botón rosado para " + (com || mej || (drop && t.tipo !== "pack") ? "comprarla." : "comprarlo.");
  if (estado.indexOf("Mantén presionado") === 0) estado = "";   // (el botón de abajo ya lo dice)
  box.className = "vm-info " + (av && !VM.ocupada ? cls.trim() : listo ? "si" : "no");
  box.innerHTML = '<div class="vi-cab">' + vmInfoIcono(t) +
      '<span class="vi-tit"><b>' + esc(t.nombre) + "</b><small>" + vmCodigo(VM.sel) + " · " + (precio == null ? "Al máximo" : precio === 0 ? "Gratis" : tokTxt(precio)) + "</small></span></div>" +
    (com ? '<p class="vi-que"><b>Qué hace:</b> ' + esc(t.texto || "") + '</p><p class="vi-cuando">' + esc(vmComDura(t)) + " " + esc(vmBolsoLinea()) + "</p>" :
      drop ? '<p class="vi-que">' + esc(vmDropQue(t)) + "</p>" :
      mej ? '<p class="vi-que">' + esc(vmMejoraQue(t)) + "</p>" :
      '<p class="vi-que">Se canjea por tokens y te lo preparan en cocina.</p>' +
      (t.ventana === "rota" && t.quedan != null && !t.bloqueo ? '<p class="vi-cuando">' + (t.quedan === 1 ? "Queda 1" : "Quedan " + t.quedan) + " esta semana.</p>" :
       t.ventana === "premium" ? '<p class="vi-cuando">Premio premium.</p>' : "")) +
    (estado ? '<p class="vi-estado' + (estado === VM_GUIA ? " vi-guia" : "") + '">' + esc(estado) + "</p>" : "");
  vmPopUbica();
}
// ---- Elegir (tocando el vidrio o con el teclado)
function vmElige(i) {
  if (VM.ocupada) return;
  var t = vmItems()[i]; if (!t) return;
  VM.sel = i; VM.tecla = ""; VM.aviso = null;
  // Se compra lo que se eligió, al precio que se vio (si la máquina se refresca, se busca por su fila y su número)
  VM.selClave = vmClave(t); VM.selPrecio = vmPorPuntos(t) ? t.puntos : vmRegalo() ? 0 : vmPrecio(t);
  Array.prototype.forEach.call(document.querySelectorAll("#vmSlots .vm-slot"), function (s) { s.classList.toggle("sel", Number(s.dataset.i) === i); });
  if (vmPorPuntos(t)) {
    var fc = t.puntos == null ? 0 : t.puntos - vmPuntos();
    VM.datos = null;
    if (t.bloqueo) vmMensaje(vmCodigo(i) + " · " + t.nombre.toUpperCase() + " · " + vmBloqueoLcd(t), "falta");
    else vmMensaje(vmCodigo(i) + " · " + t.nombre.toUpperCase() + " · " + (fc > 0 ? "TE FALTAN " + tokTxt(fc).toUpperCase() : tokTxt(t.puntos).toUpperCase()), fc > 0 ? "falta" : "");
    vmGlobo("");
    vmEligeMuestra(vmEsCom(t) && !t.bloqueo ? t : null);
    vmBoton();
    return;
  }
  var falta = vmRegalo() ? 0 : vmPrecio(t) - vmPuntos();
  vmEligeMuestra(null);
  if (t.bloqueo) vmMensaje(vmCodigo(i) + " · " + t.nombre.toUpperCase() + " · " + vmBloqueoLcd(t), "falta");
  else vmMensaje(vmCodigo(i) + " · " + t.nombre.toUpperCase() + " · " + (vmRegalo() ? "GRATIS" : falta > 0 ? "TE FALTAN " + tokTxt(falta).toUpperCase() :
    tokTxt(vmPrecio(t)).toUpperCase() + (vmPrecio(t) < t.puntos ? " CON CUPÓN" : "")), falta > 0 ? "falta" : "");
  vmBoton();
}
// Antes de comprar: a quién (Regalo, Duelo), qué misión cambiar (Ficha de cambio) o qué insignia
function vmEligeOpciones(t) {
  var e = SHIBU.est || {}, c = vmComInfo();
  // Al Control de consola solo se reta a quien anota pedidos (las cajeras que solo cobran no; auditoría 25/11, s5)
  if (t.elige === "companera") return (c.companeras || []).filter(function (x) { return t.efecto !== "duelo" || x.anota !== false; })
    .map(function (x) { return { k: "para", v: x.id, txt: x.nombre }; });
  if (t.elige === "insignia") return [["estrella", "⭐ Estrella"], ["ramen", "🍜 Ramen"], ["taiyaki", "🐟 Taiyaki"]].map(function (x) {
    return { k: "insignia", v: x[0], txt: x[1], off: (c.insignias || []).indexOf(x[0]) >= 0 };
  });
  if (t.elige === "mision") return (e.misiones || []).filter(function (m) { return m.slot >= 1 && m.slot <= 3; }).map(function (m) {
    return { k: "nivel", v: m.slot, txt: (NIVEL_TXT[m.slot] || "") + ": " + m.texto, off: !!m.hecha };
  });
  return [];
}
function vmEligeMuestra(t) {
  var box = $("vmElige"); if (!box) return;
  VM.eligiendo = t && t.elige ? t : null;
  box.hidden = !VM.eligiendo;
  // Mientras elige, el botón MANTÉN queda siempre a la vista y las opciones se deslizan (tienda.css, auditoría 25/11, s3)
  var pn = box.closest(".vm-panel"); if (pn) pn.classList.toggle("eligiendo", !!VM.eligiendo);
  if (!VM.eligiendo) { box.innerHTML = ""; return; }
  var tit = { companera: t.efecto === "duelo" ? "¿A quién retas?" : "¿A quién le regalas?", insignia: "¿Qué insignia quieres?", mision: "¿Qué misión cambias?" }[t.elige];
  box.innerHTML = "<b>" + esc(tit || "Elige") + '</b><div class="vm-ops">' + vmEligeOpciones(t).map(function (o) {
    return '<button type="button" data-k="' + esc(o.k) + '" data-v="' + esc(o.v) + '"' + (o.off ? " disabled" : "") + ">" + esc(o.txt) + "</button>";
  }).join("") + "</div>";
  vmEligePinta();
}
function vmEligePinta() {
  var box = $("vmElige"); if (!box) return;
  Array.prototype.forEach.call(box.querySelectorAll("button[data-k]"), function (b) {
    var on = !!VM.datos && String(VM.datos[b.dataset.k]) === b.dataset.v;
    b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
  });
}
function vmTecla(k) {
  if (VM.ocupada) return;
  if (k === "borrar") { VM.tecla = ""; VM.sel = null; VM.selClave = null; VM.aviso = null; vmEligeMuestra(null); vmPintaSlots(); vmMensajeInicial(); return; }
  if (/^[A-Z]$/.test(k)) { VM.tecla = k; vmMensaje(k + "_"); return; }
  if (!VM.tecla) { vmMensaje("PRIMERO LA LETRA", "falta"); return; }
  var i = (VM.tecla.charCodeAt(0) - 65) * VM_COLS + Number(k) - 1;
  if (!vmItems()[i]) { VM.tecla = ""; vmMensaje(String.fromCharCode(65 + Math.floor(i / VM_COLS)) + k + " · VACÍO", "falta"); return; }
  vmElige(i);
}

// ---- Comprar: se mantiene presionado el botón grande hasta que el anillo se llena
function vmMantener() {
  var b = $("vmComprar");
  if (!b || b.disabled || VM.t) return;
  b.classList.add("cargando");
  vmMensaje("SIGUE PRESIONANDO…");
  VM.t = setTimeout(function () { VM.t = 0; b.classList.remove("cargando"); vmComprar(); }, VM_MANTENER_MS);
}
function vmSuelta(avisar) {
  if (!VM.t) return;
  clearTimeout(VM.t); VM.t = 0;
  var b = $("vmComprar"); if (b) b.classList.remove("cargando");
  if (avisar) vmMensaje("MANTÉN HASTA QUE SE LLENE", "falta");
}
function vmComprar() {
  if (!U || VM.ocupada || VM.revisando) return;
  var items = vmItems(), i = -1;
  for (var k = 0; k < items.length; k++) if (items[k] && vmClave(items[k]) === VM.selClave) { i = k; break; }
  var t = items[i];
  if (!t) { VM.sel = null; VM.aviso = { txt: "Ese ya no está en la máquina: elige otro.", tipo: "falta" }; vmPintaSlots(); vmMensaje("ESE YA NO ESTÁ EN LA MÁQUINA · ELIGE OTRO", "falta"); return; }
  var precio = vmPorPuntos(t) ? t.puntos : vmRegalo() ? 0 : vmPrecio(t);
  if (precio !== VM.selPrecio) {
    vmElige(i); VM.aviso = { txt: "El precio cambió: ahora " + tokTxt(precio) + ". Mantén de nuevo si lo quieres.", tipo: "falta" }; vmInfoPinta();
    vmMensaje("EL PRECIO CAMBIÓ: AHORA " + tokTxt(precio).toUpperCase() + " · MANTÉN DE NUEVO SI LO QUIERES", "falta"); return;
  }
  VM.aviso = null;
  if (vmEsCom(t)) { vmComprarCom(i, t); return; }
  if (vmEsDrop(t)) { vmComprarDrop(i, t); return; }
  if (vmEsMejora(t)) { vmComprarMejora(i, t); return; }
  var antes = vmPuntos(), quien = U.id, huella = vmHuella();
  VM.ocupada = true; vmBoton();
  vmMensaje("PREPARANDO TU PREMIO…");
  vmEspera(Promise.resolve().then(function () { return rpc("tienda_canjear", { p_item: t.id }); })).then(function () {
    vmDeQuien(quien);
    return vmEspera(shibuEstado()).then(function (e) { vmDeQuien(quien); SHIBU.est = e; shibuChip(); }, function (e) { if (e && e.otraMaid) throw e; });
  }).then(function () {
    vmCae(i, t, function () {
      vmSaldo(antes); vmRecibo();
      vmMensaje("¡LISTO! " + t.nombre.toUpperCase() + " VA A COCINA", "ok");
      vmGlobo(shibuFrase("canje_aprobado") || "Tu premio va a cocina.");
      VM.aviso = { txt: "Va a cocina.", tipo: "ok", item: t, com: false };
      VM.ocupada = false; VM.sel = null; VM.firma = vmFirma(); vmPintaSlots();
      if (typeof shibuHubLado === "function" && $("perfilDlg").open) shibuHubLado();
      if (typeof shibuTabRedibuja === "function") shibuTabRedibuja();
    });
  }).catch(function (err) { vmFalla(err, huella); });
}
// Un ingrediente o un pack de la máquina (drops): va a la mochila
function vmComprarDrop(i, t) {
  var antes = vmPuntos(), quien = U.id, huella = vmHuella();
  VM.ocupada = true; vmBoton();
  vmMensaje(t.tipo === "pack" ? "SACANDO TU PACK…" : "SACANDO TU CARTA…");
  vmEspera(Promise.resolve().then(function () { return rpc("drp_comprar", { p_fila: t.fila, p_slot: t.slot }); })).then(function (r) {
    vmDeQuien(quien);
    if (SHIBU.est && r && r.puntos != null) { SHIBU.est.puntos = r.puntos; shibuChip(); }
    return typeof drpPide === "function" ? drpPide(true) : null;
  }).then(function () {
    vmDeQuien(quien);
    vmCae(i, t, function () {
      vmSaldo(antes); vmRecibo();
      vmMensaje("¡LISTO! " + t.nombre.toUpperCase() + " VA A TU MOCHILA", "ok");
      vmGlobo(t.tipo === "pack" ? "Ábrelo en tu mochila, cuando no tengas mesas abiertas." : "Ya está en tu mochila: úsala para cocinar.");
      VM.aviso = { txt: "Va a tu mochila.", tipo: "ok", item: t };
      VM.ocupada = false; VM.sel = null; VM.selClave = null; VM.firma = vmFirma(); vmPintaSlots();
      if (typeof shibuHubLado === "function" && $("perfilDlg").open) shibuHubLado();
      if (typeof drpBandejaPinta === "function") drpBandejaPinta();
    });
  }).catch(function (err) { vmFalla(err, huella); });
}
// Una mejora (Edgar, 9/12): la base la cobra y agranda la mochila o suma un espacio de potenciador, para siempre
function vmComprarMejora(i, t) {
  var antes = vmPuntos(), quien = U.id, huella = vmHuella(), mochila = t.id === "mochila", sarten = t.id === "cocina";
  VM.ocupada = true; vmBoton();
  vmMensaje(sarten ? "MEJORANDO TU SARTÉN…" : mochila ? "AGRANDANDO TU MOCHILA…" : "SUMANDO UN ESPACIO DE POTENCIADOR…");
  vmEspera(Promise.resolve().then(function () { return rpc("drp_ampliar", { p_tipo: t.id }); })).then(function (r) {
    vmDeQuien(quien);
    if (SHIBU.est && r && r.puntos != null) { SHIBU.est.puntos = r.puntos; shibuChip(); }
    // (con un espacio más en el bolso cambia lo que dice la fila de los objetos: también se pide mis_estado)
    return Promise.all([typeof drpPide === "function" ? drpPide(true) : null,
      mochila || sarten ? null : vmEspera(shibuEstado()).then(function (e) { vmDeQuien(quien); SHIBU.est = e; shibuChip(); }, function (e) { if (e && e.otraMaid) throw e; })])
      .then(function () { return r || {}; });
  }).then(function (r) {
    vmDeQuien(quien);
    vmCae(i, t, function () {
      var esp = Number(r.espacios) || 0, txt = sarten ? "Tu Sartén de chef subió al nivel " + (Number(r.nivel) || 1) + ": ahora se te quema un " + ((t && t.mas) || 10) + " % menos."
        : mochila ? "Tu mochila" + (esp ? " ahora tiene " + esp + " espacios." : " es más grande.")
        : (esp ? "Ahora tienes " + esp + " espacios de potenciador." : "Tienes un espacio de potenciador más.");
      vmSaldo(antes); vmRecibo();
      vmMensaje("¡LISTO! " + txt.toUpperCase().replace(/\.$/, ""), "ok");
      vmGlobo(sarten ? "¡Sartén de chef nivel " + (Number(r.nivel) || 1) + "! Se te queman menos platos." : mochila ? "¡Mochila más grande! Ahora te caben más cartas." : "¡Un espacio de potenciador más! Ahora puedes tener un potenciador más puesto.");
      VM.aviso = { txt: txt, tipo: "ok", item: t };
      VM.ocupada = false; VM.sel = null; VM.selClave = null; VM.firma = vmFirma(); vmPintaSlots();
      if (typeof shibuHubLado === "function" && $("perfilDlg").open) shibuHubLado();
    });
  }).catch(function (err) { vmFalla(err, huella); });
}
function vmComprarCom(i, t) {
  var antes = vmPuntos(), datos = VM.datos || {}, quien = U.id, huella = vmHuella();
  VM.ocupada = true; vmBoton();
  vmMensaje("SACANDO TU CARTA…");
  vmEspera(Promise.resolve().then(function () { return rpc("com_comprar", { p_comodin: t.id, p_datos: datos }); })).then(function (r) {
    vmDeQuien(quien);
    return vmEspera(shibuEstado()).then(function (e) { vmDeQuien(quien); SHIBU.est = e; shibuChip(); }, function (e) { if (e && e.otraMaid) throw e; })
      .then(function () { return r || {}; });
  }).then(function (r) {
    var premio = r.premio && r.premio.dish_id ? shibuFoto({ dish_id: r.premio.dish_id, nombre: r.premio.nombre }) : null;
    vmCae(i, t, function () {
      vmSaldo(antes); vmRecibo();
      vmMensaje("¡LISTO! " + t.nombre.toUpperCase(), "ok");
      vmGlobo(r.mensaje || "");
      // Lo que dio la carta (la Cápsula gachapón, la Comandera nueva…) también en la tarjeta: el globo no se ve en todos los tamaños
      VM.aviso = { txt: r.mensaje || "Ya es tuya.", tipo: "ok", item: t, com: true };
      VM.ocupada = false; VM.sel = null; VM.datos = null; VM.firma = vmFirma(); vmPintaSlots(); vmEligeMuestra(null);
      if (vmHayDrops() && typeof drpPide === "function") drpPide(true);   // (el objeto nuevo también se ve en el bolso de la mochila)
      if (typeof shibuHubLado === "function" && $("perfilDlg").open) shibuHubLado();
      if (typeof shibuTabRedibuja === "function") shibuTabRedibuja();
    }, premio);
  }).catch(function (err) { vmFalla(err, huella); });
}
// La espiral gira, el premio (o la cápsula del comodín) sale hacia adelante, cae a la bandeja y rebota; la tapa se mueve.
// «bandeja»: lo que queda en la bandeja si no es lo mismo que cayó (el premio del Premio sorpresa)
function vmCae(i, t, fin, bandeja) {
  var cosa = vmEsCom(t) ? vmCartaMini(t) : vmEsDrop(t) ? '<span class="cc-mini drp-mini" aria-hidden="true">' + vmDropArte(t) + "</span>"
    : vmEsMejora(t) ? '<span class="cc-mini drp-mini" aria-hidden="true">' + vmMejoraArte(t) + "</span>" : shibuFoto(t);
  var slot = document.querySelector('#vmSlots .vm-slot[data-i="' + i + '"]'), sala = document.querySelector("#perfilBody .vm-sala");
  var hueco = $("vmHueco"), prod = slot && slot.querySelector(".vm-prod");
  function enBandeja() {
    hueco.querySelectorAll(".vm-premio").forEach(function (x) { x.remove(); });
    var p = document.createElement("span"); p.className = "vm-premio"; p.innerHTML = bandeja || cosa;
    hueco.appendChild(p);
    $("vmTapa").classList.remove("golpe"); void hueco.offsetWidth; $("vmTapa").classList.add("golpe");
    fin();
  }
  var seVe = !!hueco && hueco.getClientRects().length > 0;
  if (!slot || !prod || !sala || !seVe || shibuQuieto() || !sala.animate) { if (seVe) enBandeja(); else fin(); return; }
  slot.classList.add("cae");
  var rs = sala.getBoundingClientRect(), r0 = prod.getBoundingClientRect(), r1 = hueco.getBoundingClientRect();
  var c = document.createElement("span");
  c.className = "vm-cayendo"; c.innerHTML = cosa;
  c.style.left = (r0.left - rs.left) + "px"; c.style.top = (r0.top - rs.top) + "px"; c.style.width = r0.width + "px"; c.style.height = r0.height + "px";
  sala.appendChild(c);
  var dx = (r1.left + r1.width / 2) - (r0.left + r0.width / 2), dy = (r1.top + r1.height * 0.42) - (r0.top + r0.height / 2);
  setTimeout(function () {
    prod.style.visibility = "hidden";
    var a = c.animate([
      { transform: "translate(0,0) scale(1)" },
      { transform: "translate(0,10px) scale(1.06)", offset: 0.22 },
      { transform: "translate(" + dx * 0.55 + "px," + dy * 0.45 + "px) rotate(14deg) scale(.92)", offset: 0.6, easing: "cubic-bezier(.5,0,1,.6)" },
      { transform: "translate(" + dx + "px," + dy + "px) rotate(24deg) scale(.82)", offset: 0.84 },
      { transform: "translate(" + dx + "px," + (dy - 16) + "px) rotate(10deg) scale(.82)", offset: 0.93 },
      { transform: "translate(" + dx + "px," + dy + "px) rotate(4deg) scale(.82)" }
    ], { duration: 1100, fill: "forwards" });
    a.onfinish = function () {
      c.remove(); slot.classList.remove("cae");
      // La casilla se vuelve a llenar (las que rotan bajan una unidad: lo dice su etiqueta)
      prod.style.visibility = ""; prod.classList.add("repone"); setTimeout(function () { prod.classList.remove("repone"); }, 700);
      enBandeja();
    };
  }, 700);
}

// ---- Eventos
// Al girar la tablet o el teléfono la máquina se acomoda sola (es CSS); lo elegido vuelve a quedar a la vista
window.addEventListener("resize", function () {
  clearTimeout(VM.giro);
  VM.giro = setTimeout(function () {
    var s = document.querySelector("#vmSlots .vm-slot.sel");
    if (s && s.scrollIntoView) s.scrollIntoView({ block: "nearest", inline: "nearest" });
    vmPopUbica();
  }, 300);
});
// La bandeja de las cartas para vender sube sobre la máquina (y baja con «Cerrar» o el mismo botón)
function vmBandejaAbre(abrir) {
  var c = $("drpBandejaCaja"), b = $("vmIrVender"); if (!c) return;
  c.hidden = !abrir;
  if (b) b.setAttribute("aria-expanded", String(!!abrir));
  if (abrir) { vmSuelto(); if (typeof drpBandejaPinta === "function") drpBandejaPinta(); }
}
document.addEventListener("click", function (ev) {
  if (!ev.target.closest(".vm-sala")) return;
  var iv = ev.target.closest("#vmIrVender, #drpBandejaX");
  if (iv) { vmBandejaAbre($("drpBandejaCaja") && $("drpBandejaCaja").hidden); return; }
  if (ev.target.closest("#vmPopX")) { vmSuelto(); return; }
  var vr = ev.target.closest("#vmVerRecibo");
  if (vr) { var rc = $("vmRecibo"); if (rc) { rc.hidden = !rc.hidden; vr.setAttribute("aria-expanded", String(!rc.hidden)); } return; }
  var m = ev.target.closest("[data-vmodo]"); if (m) { vmCambiaModo(m.dataset.vmodo); return; }
  var o = ev.target.closest("#vmElige button[data-k]");
  if (o && !VM.ocupada) { VM.datos = {}; VM.datos[o.dataset.k] = o.dataset.k === "insignia" ? o.dataset.v : Number(o.dataset.v); vmEligePinta(); vmBoton(); return; }
  var s = ev.target.closest(".vm-slot[data-i]"); if (s) { vmElige(Number(s.dataset.i)); return; }
  // Tocar el vidrio fuera de las casillas cierra el globo
  if (ev.target.closest("#vmVidrio") && !ev.target.closest(".vm-slot")) { vmSuelto(); return; }
  var k = ev.target.closest("#vmTeclado [data-k]"); if (k) vmTecla(k.dataset.k);
});
document.addEventListener("pointerdown", function (ev) {
  var b = ev.target.closest("#vmComprar"); if (!b) return;
  ev.preventDefault();
  try { b.setPointerCapture(ev.pointerId); } catch (e) { /* sin captura igual funciona */ }
  vmMantener();
});
document.addEventListener("pointerup", function (ev) { if (ev.target.closest("#vmComprar")) vmSuelta(true); });
document.addEventListener("pointercancel", function (ev) { if (ev.target.closest("#vmComprar")) vmSuelta(false); });
document.addEventListener("keydown", function (ev) {
  if (!ev.target.closest || !ev.target.closest("#vmComprar") || (ev.key !== " " && ev.key !== "Enter")) return;
  ev.preventDefault(); if (!ev.repeat) vmMantener();
});
document.addEventListener("keyup", function (ev) {
  if (ev.target.closest && ev.target.closest("#vmComprar") && (ev.key === " " || ev.key === "Enter")) vmSuelta(true);
});
document.addEventListener("contextmenu", function (ev) { if (ev.target.closest && ev.target.closest("#vmComprar")) ev.preventDefault(); });
