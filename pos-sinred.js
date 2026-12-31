// Modo sin internet: si se cae el internet, los pedidos y los cobros van por la laptop de caja.
// Funciona cuando la caja se abre desde la laptop (http://IP-DE-LA-LAPTOP:8080/pos.html), que está en el wifi del local.
// Cómo: se envuelve sb.rpc. Con internet todo va a Supabase como siempre (y se guarda una copia de mesas, carta,
// personal y de cada cuenta que se abre). Sin internet, las funciones de pedido se atienden aquí: cada envío a cocina
// y cada cobro se manda al puente, que imprime la comanda o el recibo y lo sube cuando vuelve la conexión.
// Todas las tablets ven lo de las demás leyendo la lista de la laptop. Sin internet se cobra la cuenta completa
// (sin abonos, partes ni cargos a cuenta de empleado); descontar y anular esperan al internet.
"use strict";
var SR = { on: false, token: "", url: "", urls: [], tmp: {}, pend: {}, tanda: {}, pinfo: {}, lidEnvio: {}, dudoso: null, sent: {}, mine: [], remote: [], paid: {}, checking: false, lastTry: 0, syncing: 0,
  causa: "", buenas: 0, intento: 0, libroGuardado: {}, liberadas: {} };
var SR_LOCAL = location.port === "8080" || /^(localhost|127\.0\.0\.1|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);
function srGet(k) { try { return JSON.parse(localStorage.getItem("sr-" + k) || "null"); } catch (e) { return null; } }
function srSet(k, v) { try { localStorage.setItem("sr-" + k, JSON.stringify(v)); } catch (e) { /* sin espacio: se sigue sin copia */ } }
SR.token = srGet("token") || ""; SR.url = srGet("url") || ""; SR.urls = srGet("urls") || (SR.url ? [SR.url] : []);
// pend: lo anotado sin internet que todavía no llegó a la laptop (también se guarda: no se pierde si se recarga la página);
// tanda: la parte de pend que ya se intentó mandar, con su número de envío; pinfo: los datos de la cuenta de cada pend;
// lidEnvio: en qué comanda (número y posición) salió cada plato anotado sin internet (un extra de después apunta a él, S6)
(function () { var s = srGet("orders"); if (s) { SR.tmp = s.tmp || {}; SR.sent = s.sent || {}; SR.mine = s.mine || []; SR.paid = s.paid || {};
  SR.pend = s.pend || {}; SR.tanda = s.tanda || {}; SR.pinfo = s.pinfo || {}; SR.lidEnvio = s.lidEnvio || {}; } })();
function srSaveOrders() { srSet("orders", { tmp: SR.tmp, sent: SR.sent, mine: SR.mine, paid: SR.paid, pend: SR.pend, tanda: SR.tanda, pinfo: SR.pinfo, lidEnvio: SR.lidEnvio }); }
// Libro de lo que esta tablet le dejó a la laptop sin internet (dueño, 29/11): cada comanda y cada cobro, con su número. Al volver
// el internet se entrega a la base, que lo compara con lo que sube la laptop y avisa al dueño si algo no llegó (antes, borrar una
// línea del archivo de la laptop no dejaba rastro). Se borra de aquí solo cuando la base confirma que lo recibió.
SR.libro = srGet("libro") || [];
function srLibro(e) {
  if (!e || !e.uuid || SR.libro.some(function (x) { return x.uuid === e.uuid; })) return;
  SR.libro.push(e); if (SR.libro.length > 500) SR.libro = SR.libro.slice(-500);
  srSet("libro", SR.libro);
}
function srLibroEntregar() {
  if (!SR.libro.length || SR.on || SR.entregando || typeof srRealRpc !== "function") return;
  SR.entregando = true; var lote = SR.libro.slice(0, 200);
  srRealRpc("pos_offline_report", { p_device: devName(), p_items: lote }).then(function (r) {
    if (!r || r.error) return;
    var ids = {}; lote.forEach(function (e) { ids[e.uuid] = 1; });
    SR.libro = SR.libro.filter(function (e) { return !ids[e.uuid]; }); srSet("libro", SR.libro);
  }).catch(function () { /* se reintenta en la próxima vuelta */ }).then(function () { SR.entregando = false; });
}

// SHA-256 (para recordar en esta tablet los PIN que ya entraron con internet; el servidor los vuelve a verificar al subir)
function srSha256(msg) {
  var K = [], H = [], i, j, p = 2;
  function frac(x) { return ((x - Math.floor(x)) * 4294967296) | 0; }
  for (i = 0; i < 64; p++) { for (j = 2; j * j <= p; j++) if (p % j === 0) break; if (j * j > p) { if (i < 8) H[i] = frac(Math.pow(p, 1 / 2)); K[i++] = frac(Math.pow(p, 1 / 3)); } }
  var bytes = unescape(encodeURIComponent(msg)), l = bytes.length, words = [];
  for (i = 0; i < l; i++) words[i >> 2] |= bytes.charCodeAt(i) << (24 - (i % 4) * 8);
  words[l >> 2] |= 0x80 << (24 - (l % 4) * 8); words[((l + 8) >> 6) * 16 + 15] = l * 8;
  function r(x, n) { return (x >>> n) | (x << (32 - n)); }
  for (j = 0; j < words.length; j += 16) {
    var w = [], a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
    for (i = 0; i < 64; i++) {
      w[i] = i < 16 ? words[j + i] | 0 : (r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10)) + w[i - 7] + (r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + w[i - 16] | 0;
      var t1 = h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i] | 0, t2 = (r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c)) | 0;
      h = g; g = f; f = e; e = d + t1 | 0; d = c; c = b; b = a; a = t1 + t2 | 0;
    }
    H = [H[0] + a | 0, H[1] + b | 0, H[2] + c | 0, H[3] + d | 0, H[4] + e | 0, H[5] + f | 0, H[6] + g | 0, H[7] + h | 0];
  }
  return H.map(function (x) { return ("00000000" + (x >>> 0).toString(16)).slice(-8); }).join("");
}
function srSalt() { var s = srGet("salt"); if (!s) { s = Array.from(crypto.getRandomValues(new Uint8Array(12)), function (b) { return b.toString(16); }).join(""); srSet("salt", s); } return s; }
function srPinKey(emp, pin) { return srSha256(srSalt() + ":" + emp + ":" + pin); }

// ---------------------------------------------------------------- Detección
// Sin conexión: el navegador no llegó (Failed to fetch…) o Supabase respondió que no está disponible (502, 503, 504 y los 52x de Cloudflare)
var SR_CAIDO = { 502: 1, 503: 1, 504: 1, 520: 1, 521: 1, 522: 1, 523: 1, 524: 1 };
// Cómo falló (auditoría 31/12). «red»: la tablet no llegó (el internet del local o su wifi); «caido»: el servidor dijo que no
// está. Esas cuentan enseguida. «lento»: se cortó la espera de 12 s; «medio»: el servidor responde pero no trabaja (500,
// statement timeout 57014, PGRST00x, como el 13/12 y el 16/12). Una sola puede ser casualidad: cuentan dos seguidas en 30 s.
// Antes el servidor medio roto nunca contaba (ni aviso ni botón) y con el lento la tablet entraba y salía cada pocos segundos.
function srFalla(r) {
  if (!r || !r.error) return "";
  var m = String(r.error.message || r.error), c = String(r.error.code || ""), st = Number(r.status) || 0;
  if (/TimeoutError|Tiempo de espera agotado/i.test(m)) return "lento";
  if (/Failed to fetch|NetworkError|Load failed|fetch failed|ERR_INTERNET|network/i.test(m)) return "red";
  if (SR_CAIDO[st]) return "caido";
  if (st === 500 || c === "57014" || /^PGRST00[0-3]$/.test(c)) return "medio";
  return "";
}
var SR_SEGUIDAS = { n: 0, at: 0 };
function srNetErr(r) {
  var f = srFalla(r);
  if (!f) { if (r) SR_SEGUIDAS.n = 0; return false; }   // el servidor respondió (aunque sea un error suyo de verdad): no está caído
  SR.causa = f;
  if (f === "red" || f === "caido") return true;
  var ahora = Date.now();
  SR_SEGUIDAS.n = ahora - SR_SEGUIDAS.at > 30000 ? 1 : SR_SEGUIDAS.n + 1; SR_SEGUIDAS.at = ahora;
  return SR_SEGUIDAS.n >= 2;
}
// Qué pasa, dicho según la causa (auditoría 31/12: con el servidor caído decía «Sin internet» o «Revisa el wifi de la tablet»).
// En la copia de la laptop la laptop sí contesta: el wifi de la tablet funciona.
function srCausaTxt() {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return "<b>La tablet no tiene wifi.</b>";
  if (SR.causa === "lento") return "<b>El sistema tarda demasiado en responder</b> (el servidor está muy lento).";
  if (SR.causa === "caido" || SR.causa === "medio") return "<b>El sistema no responde</b> (el servidor está caído" + (SR_LOCAL ? ")." : "; no es el wifi de la tablet).");
  if (SR.causa === "red") return SR_LOCAL ? "<b>Sin internet.</b>" : "<b>Sin conexión con el sistema</b> (el internet del local o el wifi de la tablet).";
  return "<b>Sin conexión con el sistema.</b>";
}
function srLaptopTxt() { return srCausaTxt() + " Los pedidos y los cobros van por la laptop (la comanda y el recibo salen ahí). Descontar y anular se hace cuando vuelva la conexión."; }
function srBridge(pathname, opts) {
  opts = opts || {}; opts.headers = Object.assign({ "x-sinred": SR.token, "Content-Type": "application/json" }, opts.headers || {});
  return fetch(pathname, opts).then(function (r) { return r.json().then(function (j) { if (!r.ok || !j.ok) throw new Error(j.error || "La laptop no respondió"); return j; }); });
}
function srBanner() {
  var el = $("srBar");
  if (!el) { el = document.createElement("div"); el.id = "srBar"; el.className = "srbar hidden"; el.setAttribute("role", "status"); document.body.insertBefore(el, document.body.firstChild); }
  return el;
}
function srShow(html) { var el = srBanner(); el.innerHTML = html; el.classList.toggle("hidden", !html); document.body.classList.toggle("sinred", !!html); }
// Se cayó el internet: ¿se puede seguir por la laptop?
function srGoOffline() {
  if (SR.on) return Promise.resolve(true);
  // (auditoría 31/12) Lo que falla mientras se revisa la laptop espera ESA revisión: al arrancar fallan juntos pos_device_hello y
  // pos_staff, y el segundo recibía «no» (la tablet quedaba en blanco, sin PIN, aunque la laptop sí respondía)
  if (SR.checking) return SR.checking;
  if (Date.now() - SR.lastTry < 5000) return Promise.resolve(false);
  SR.lastTry = Date.now();
  if (!SR_LOCAL) {
    if (SR.traspasado) srShow("<b>Sigue en la pestaña de la laptop.</b> Esta pestaña queda en pausa hasta que vuelva el servidor.");
    else if (!SR.abriendo) srBotonSeguir();
    return Promise.resolve(false);
  }
  return (SR.checking = srBridge("/api/sinred/estado").then(function () {
    SR.on = true; SR.checking = false; SR.buenas = 0;
    srShow(srLaptopTxt());
    toast(SR.causa === "red" ? "Sin internet: los pedidos y los cobros siguen por la laptop" : "El sistema no responde: los pedidos y los cobros siguen por la laptop");
    if (U) refreshState().catch(function () {});
    return true;
  }).catch(function (e) {
    SR.checking = false;
    srShow("<b>Sin internet y sin conexión con la laptop.</b> " + esc(e.message || ""));
    return false;
  }));
}
// ¿Volvió el internet? Hacen falta dos respuestas rápidas seguidas (auditoría 31/12): con el servidor lento (13 s) una respuesta
// suelta lo daba por vuelto, se borraba lo de sin internet, la mesera volvía al mapa y a los 12 s se caía otra vez.
var SR_RAPIDO_MS = 5000;
setInterval(function () {
  if (!SR_LOCAL && SR.syncing && Date.now() - (SR.pendAt || 0) > 120000) {
    SR.remote = []; SR.syncing = 0; srAvisoSubiendo();
    toast("La pestaña de la laptop dejó de avisar. Antes de cobrar, revisa las cuentas que se cobraron por la laptop.");
  }
  if (!SR.on && !document.body.classList.contains("sinred")) { SR.buenas = 0; srPasarPendientes(); srLibroEntregar(); return; }
  if (SR.sinSesion) srLibroLaptop();   // el libro de esta pestaña queda en la laptop, que lo entrega a la base
  var t0 = Date.now();
  srRealRpc("pos_staff").then(function (r) {
    var f = srFalla(r);
    if (f || Date.now() - t0 > SR_RAPIDO_MS) {
      SR.buenas = 0;
      if (f) SR.causa = f;
      if (f && SR.sinSesion && SR.volvio) { SR.volvio = false; srShow(srLaptopTxt()); }   // se volvió a caer: se sigue por la laptop
      return;
    }
    if (!(SR.sinSesion && SR.volvio) && (SR.buenas = (SR.buenas || 0) + 1) < 2) return;
    SR.buenas = 0;
    // Pestaña de la laptop abierta por traspaso (sin la cuenta de sala): el servidor volvió, pero aquí no se puede entrar a él.
    // Se sigue por la laptop (ella sube todo); esta pestaña dice cuánto le falta subir y no se cierra hasta «0 pendientes».
    if (SR.sinSesion) { SR.volvio = true; srDevolverLibro(); srDevolverPendientes(); return; }
    SR.traspasado = false; SR.noContesto = "";
    if (!r.error && r.data) { srSet("staff", r.data); srPinsPrune(r.data); }
    var was = SR.on; SR.on = false; srShow(""); srAvisoSubiendo();
    // Lo anotado sin enviar en una cuenta hecha sin internet que estaba abierta en pantalla tampoco se pierde
    if (was && cur.order && cur.order < 0 && cur.cart.length) { SRH.pos_add({ p_order: cur.order, p_items: cartItems() }); cur.cart = []; }
    // Lo que tiene la laptop lo sube ella; lo anotado que no le llegó (pend) no se borra: pasa a su cuenta (srPasarPendientes)
    SR.tmp = {}; SR.sent = {}; SR.mine = []; SR.paid = {}; SR.lidEnvio = {}; srSaveOrders();
    if (was) {
      toast("Volvió la conexión con el sistema. Lo hecho sin conexión se sube en unos segundos.");
      if (cur.order && cur.order < 0) goTables();
      if (U) refreshState().catch(function () {});
      srWaitSync();
    }
    srPasarPendientes(); srLibroEntregar();
  });
}, 8000);

// Al volver el internet, lo anotado sin internet que no llegó a la laptop pasa a su cuenta:
//  · la tanda que se mandó a la laptop y no tuvo respuesta se vuelve a mandar con su mismo número (si la laptop ya la tenía,
//    no la repite; si no, sale en cocina y la laptop la sube);
//  · lo que nunca salió de la tablet queda en la cuenta como «sin enviar» (pos_add), con un aviso.
// Hace falta una persona dentro (el PIN): si la tablet está bloqueada, se hace cuando alguien entre.
var srPasando = false;
function srHayPend() { return Object.keys(SR.pend).some(function (k) { return (SR.pend[k] || []).length; }); }
function srPasarPendientes() {
  if (srPasando || SR.on || !U || !srHayPend()) return Promise.resolve();
  srPasando = true;
  var avisos = [];
  return Object.keys(SR.pend).reduce(function (p, k) {
    return p.then(function () { if (!SR.on && U) return srPasarUno(k).then(function (t) { if (t) avisos.push(t); }); });
  }, Promise.resolve()).catch(function (e) { console.error(e); }).then(function () {
    srPasando = false; srSaveOrders();
    if (!avisos.length) return;
    notice("Volvió el internet. " + avisos.join(" "), "ok");
    if (U) refreshState().catch(function () {});
    if (cur.order > 0) loadOrder();
  });
}
function srNombre(label) { return String(label || "").replace(/^(Para llevar|Delivery|Yummy)(: *)?/, "").trim(); }
function srPasarUno(k) {
  var id = Number(k), t = SR.tanda[k], info = SR.pinfo[k] || srOrderInfo(id) || {}, lugar = info.label || "la cuenta";
  if (!(SR.pend[k] || []).length) { delete SR.pend[k]; delete SR.tanda[k]; delete SR.pinfo[k]; return Promise.resolve(""); }
  var paso = t && t.n > 0 ? srBridge("/api/sinred/enviar", { method: "POST", body: JSON.stringify(srCuerpo(k, t, info)) }).then(function () { srTandaHecha(k, t, null); return true; })
    : Promise.resolve(false);
  return paso.then(function (mando) {
    // Lo que ya estaba «sin enviar» en la cuenta (item_id) sigue allí: no se anota otra vez (S3)
    if (SR.pend[k]) SR.pend[k] = SR.pend[k].filter(function (i) { return !i.item_id; });
    var rest = SR.pend[k] || [], n = rest.reduce(function (a, i) { return a + num(i.qty); }, 0);
    if (!rest.length) { delete SR.pinfo[k]; return mando ? "La comanda de " + lugar + " que no tuvo respuesta de la laptop ya está en cocina." : ""; }
    if (SR.on || !U) return "";
    var cuenta = id > 0 ? Promise.resolve(id) : info.oid ? Promise.resolve(info.oid)   // (la cuenta que se abrió en un intento anterior)
      : info.kind === "mesa" && info.table_id ? rpc("pos_open", { p_table: info.table_id })
      : info.kind === "delivery" ? rpc("pos_open_delivery", { p_name: srNombre(info.label) || "Sin internet", p_phone: info.phone || "", p_address: info.address || "",
                                                              p_fee: num(info.delivery_fee), p_channel: info.channel === "yummy" ? "yummy" : "propio" })
      : rpc("pos_open", { p_table: null, p_label: srNombre(info.label) });
    return cuenta.then(function (oid) {
      if (id < 0 && SR.pinfo[k]) { SR.pinfo[k].oid = oid; srSaveOrders(); }
      // Cada tanda con su número de envío: el que ya traía (un envío sin respuesta) o uno nuevo, guardado antes de mandarla. Si se
      // corta a la mitad, al reintentar el servidor no anota dos veces lo que ya le había llegado (auditoría 31/12)
      var grupos = [];
      rest.forEach(function (i) { var g = grupos[grupos.length - 1]; if (!g || (g[0].envio || "") !== (i.envio || "")) grupos.push(g = []); g.push(i); });
      grupos.forEach(function (g) { if (!g[0].envio) { var e = srEnvioId(); g.forEach(function (i) { i.envio = e; }); } });
      srSaveOrders();
      return grupos.reduce(function (p, g) {
        return p.then(function () {
          var lids = g.map(function (i) { return i.lid; });
          return rpc("pos_add", { p_order: oid, p_items: g.map(function (i, j) {
            var w = { dish_id: i.dish_id, variant: i.variant || "", option: i.option || "", notes: i.notes || "", qty: num(i.qty), envio: i.envio }, ix = i.de_lid ? lids.indexOf(i.de_lid) : -1;
            if (ix >= 0 && ix < j) w.extra_de = ix;   // el extra con su plato (S6)
            return w; }) }).then(function () { SR.pend[k] = (SR.pend[k] || []).filter(function (x) { return g.indexOf(x) < 0; }); srSaveOrders(); });
        });
      }, Promise.resolve());
    }).then(function () {
      delete SR.pend[k]; delete SR.tanda[k]; delete SR.pinfo[k];
      return "Lo anotado sin internet en " + lugar + " (" + fmtQ(n) + (n === 1 ? " plato" : " platos") + ") que no llegó a la laptop quedó en la cuenta como «sin enviar»: revísalo y envíalo.";
    }, function (e) {
      var m = errMsg(e), mc = errCrudo(e);   // (auditoría 31/12) se decide con el texto original; m es solo para mostrar
      if (SR.on || mc === SR_CORTE || /PIN incorrecto|Failed to fetch|NetworkError|Load failed|fetch failed|network/i.test(mc)) return "";   // se reintenta después
      delete SR.pend[k]; delete SR.tanda[k]; delete SR.pinfo[k];
      return "No se pudo pasar a " + lugar + " lo anotado sin internet (" + rest.map(function (i) { return fmtQ(i.qty) + " " + i.name + (i.variant ? " " + i.variant : ""); }).join(", ") + "): anótalo de nuevo. " + m;
    });
  }, function () { return ""; });   // la laptop no respondió: se reintenta en la próxima vuelta
}

// Al volver el internet, la laptop tarda unos segundos en subir lo hecho sin internet: mientras tanto se avisa y no se
// deja cobrar de nuevo una cuenta que ya se cobró sin internet.
function srWaitSync() {
  if (!SR_LOCAL || !SR.token) return;
  srBridge("/api/sinred/pedidos").then(function (j) {
    SR.remote = j.pedidos || []; SR.syncing = srSubiendo();
    var trab = SR.remote.length - SR.syncing;
    if (SR.syncing) {
      srShow("<b>Subiendo lo hecho sin internet</b> (" + SR.syncing + " pendiente" + (SR.syncing === 1 ? "" : "s") + "). Espera antes de cobrar las cuentas que se cobraron sin internet.");
      setTimeout(srWaitSync, 5000);
    } else if (trab) {
      // (31/12, tarde) Lo que la base rechazó no sube solo: no es «subiendo» (no se espera sin fin). Hay que revisarlo.
      srShow(srTrabadasTxt(trab));
      setTimeout(srWaitSync, 30000);
    } else { srShow(""); if (U) refreshState().catch(function () {}); }
  }).catch(function () { SR.syncing = 0; srShow(""); });
}
// Lo que la laptop está subiendo de verdad (lo que la base rechazó no: eso hay que revisarlo, no esperarlo)
function srSubiendo() { return SR.remote.filter(function (e) { return e && !e.trabada; }).length; }
function srTrabadasTxt(n) {
  var t = SR.remote.find(function (e) { return e && e.trabada; }) || {};
  return "<b>La laptop no pudo subir " + n + (n === 1 ? " cosa hecha" : " cosas hechas") + " sin internet</b>" + (t.error ? " (la base contestó: «" + esc(t.error) + "»)" : "") +
    ". Hay que revisarlo: esas cuentas no se cobran hasta arreglarlo o hasta que la cajera, al cobrar, toque «Ya lo revisé: cobrar igual».";
}
// ¿Tiene esa cuenta algo que la laptop todavía no subió? «pago» (se cobró por la laptop) o «comanda» (platos pedidos por la laptop,
// de esa cuenta o de su mesa: al subirlos van a ella). Así no se cobra dos veces ni se cobra sin esos platos (auditoría 31/12).
function srPorSubir(orderId) {
  var o = ST && ST.orders ? ST.orders.find(function (x) { return x.id === orderId; }) : null, mesa = o && o.table_id, hay = "", libre = SR.liberadas[orderId] || [];
  SR.remote.forEach(function (e) {
    var x = e && e.order; if (!x || e.trabada || libre.indexOf(e.uuid) >= 0) return;   // (31/12, tarde) lo trabado lo frena la base, con su aviso
    if (x.id === orderId || (mesa && x.table_id === mesa)) hay = e.type === "pago" ? "pago" : hay || "comanda";
  });
  return hay;
}
function srPorSubirTxt(por, precuenta) {
  return por === "pago" ? "Esta cuenta ya se cobró sin internet, por la laptop, y la laptop todavía no lo sube: no la cobres otra vez. Espera a que la laptop termine de subirlo."
    : "Esta cuenta tiene platos pedidos sin internet, por la laptop, que todavía no se suben: " + (precuenta ? "la precuenta saldría sin ellos." : "si se cobra ahora, quedarían sin cobrar.") +
      " Espera a que la laptop termine de subirlos.";
}

// (31/12, tarde) «Ya lo revisé: cobrar igual». Lo que la laptop no subió frena esta cuenta (en la base o aquí): quien puede cobrar,
// ya revisado, la suelta (con su PIN, como al cobrar); queda quién y cuándo y se avisa al dueño. Los demás solo ven el aviso.
var SR_FRENO = /^(Esta cuenta (ya se cobró sin internet|tiene platos pedidos sin internet)|La laptop NO pudo subir)/;
function srLiberarPuede(msg) { return SR_FRENO.test(String(msg || "")) && !!U && !!U.charge && !SR.on; }
function srLiberarOfrecer(id, msg) {
  if (!srLiberarPuede(msg)) return Promise.resolve(false);
  return ask({ title: "¿Cobrar igual?", help: msg + " Cóbrala solo si ya revisaste qué pasó (en la laptop y con el cliente). Queda anotado con tu nombre y se avisa al dueño.",
    botones: [["si", "Ya lo revisé: cobrar igual"]] }).then(function (v) {
    if (v !== "si") return false;
    return rpc("pos_offline_liberar", { p_order: id }).then(function (r) {
      var l = (r && r.uuids) || [];
      SR.liberadas[id] = (SR.liberadas[id] || []).concat(l);
      if (!num(r && r.liberadas)) { notice("En la base no había nada por soltar de esta cuenta: si la laptop la está subiendo, espera unos segundos y vuelve a cobrar.", "err"); return false; }
      toast("Listo: ya puedes cobrar esta cuenta. Quedó anotado con tu nombre y se avisó al dueño.");
      return true;
    }, function (e) { fail(e); return false; });
  });
}

// ---------------------------------------------------------------- Lo que se atiende sin internet
function srTableLabel(t) { return t ? t.area + " " + t.number : "Mesa"; }
function srNewId() { return -(Date.now() % 1e9 * 10 + Math.floor(Math.random() * 10)); }
function srTmpOf(id) { return "sr-" + Math.abs(id); }
function srIdOfTmp(tmp) { return -Number(String(tmp).slice(3)); }
function srKeyOf(id) { return id > 0 ? "id:" + id : "tmp:" + srTmpOf(id); }
function srKey(o) { return o.id ? "id:" + o.id : "tmp:" + o.tmp; }
function srSvcPct() { var s = srGet("st") || ST || {}; return s.service_pct != null ? num(s.service_pct) : 10; }
function srSum(list) { return list.reduce(function (a, i) { return a + num(i.qty) * num(i.unit_price); }, 0); }
// Lo que está en la laptop (de todas las tablets) más lo que esta tablet mandó y la laptop aún no listó
function srRemote() { return srBridge("/api/sinred/pedidos").then(function (j) { SR.remote = j.pedidos || []; }, function () { /* se usa la última lista */ }); }
function srEntriesAll() { var seen = {}, all = SR.remote.concat(SR.mine); return all.filter(function (e) { if (seen[e.uuid]) return false; seen[e.uuid] = true; return true; }); }
function srPaidKeys() { var k = {}; srEntriesAll().forEach(function (e) { if (e.type === "pago") k[srKey(e.order)] = true; }); Object.keys(SR.paid).forEach(function (x) { k[x] = true; }); return k; }
function srItemsOf(key) {
  var out = [];
  srEntriesAll().forEach(function (e) { if (e.type !== "pago" && srKey(e.order) === key) (e.items || []).forEach(function (i, k) {
    var o = { dish_id: i.dish_id, name: i.name, variant: i.variant || "", option: i.option || "", notes: i.notes || "", qty: num(i.qty), unit_price: num(i.unit_price),
              envio: e.uuid, pos: k };
    ["item_id", "extra_de_item", "extra_de_envio", "extra_de_pos", "para"].forEach(function (f) { if (i[f] != null && i[f] !== "") o[f] = i[f]; });
    if (i.extra_de != null) o.de_ix = i.extra_de;   // su plato es el de esa posición en la misma comanda
    out.push(o); }); });
  return out;
}
// Lo que se suma a la cuenta: lo que ya estaba «sin enviar» en la cuenta (item_id) ya está en su total
function srNuevos(list) { return (list || []).filter(function (i) { return !i.item_id; }); }
function srOrderInfo(id) {
  if (SR.tmp[id]) return SR.tmp[id];
  var o = ST && ST.orders.find(function (x) { return x.id === id; });
  // Una cuenta abierta segundos antes del corte todavía no sale en la lista de mesas (se refresca cada 5 s): vale su copia guardada
  if (!o && id > 0) o = (srGet("ords") || {})[id] || (cur.data && cur.data.id === id ? cur.data : null);
  if (!o) return SR.pinfo[id] || null;
  return { id: o.id, kind: o.kind, table_id: o.table_id, label: o.kind === "mesa" && tableById(o.table_id) ? srTableLabel(tableById(o.table_id)) : o.label,
           opened_at: o.opened_at, opened_by: o.opened_by, phone: o.phone || "", address: o.address || "", delivery_fee: num(o.delivery_fee), channel: o.channel || "",
           day_number: o.day_number || null, existing: id > 0 };
}
function srSentItems(id) { return srItemsOf(srKeyOf(id)); }
// El vuelto, igual que lo calcula el servidor (pos_give_change / pos_change_to_tip)
function srChange(over, cc, rate) {
  if (cc === "PROPINA") return { currency: "PROPINA", amount: over };
  if (cc === "MIX" && rate && Math.floor(over) >= 1 && over - Math.floor(over) > 0.009) { var usd = Math.floor(over); return { currency: "MIX", amount: over, usd: usd, bs: Math.round((over - usd) * rate * 100) / 100 }; }
  if (cc === "MOVIL" && rate) return { currency: "MOVIL", amount: Math.round(over * rate * 100) / 100 };
  if ((cc === "BS" || cc === "MIX") && rate && !(cc === "MIX" && over - Math.floor(over) <= 0.009)) return { currency: "BS", amount: Math.round(over * rate * 100) / 100 };
  return { currency: "REF", amount: over };
}
var SRH = {
  pos_staff: function () { return srGet("staff") || []; },
  // Mesas y cuentas: la copia de cuando había internet, más lo pedido y cobrado sin internet en todas las tablets
  pos_state: function () {
    return srRemote().then(function () {
      var s = JSON.parse(JSON.stringify(srGet("st") || ST || { tables: [], orders: [] })), paid = srPaidKeys(), pct = srSvcPct(), tmps = {};
      s.orders = (s.orders || []).filter(function (o) { return o.id > 0 && !paid["id:" + o.id]; });
      s.orders.forEach(function (o) {
        var its = srItemsOf("id:" + o.id); if (!its.length) return;
        var nuevos = srNuevos(its);
        o.total = Math.round((num(o.total) + srSum(nuevos) * (100 + (o.kind === "mesa" ? pct : 0)) / 100) * 100) / 100; o.items = num(o.items) + nuevos.length;
        o.pending = Math.max(0, num(o.pending) - (its.length - nuevos.length));   // lo «sin enviar» que ya salió por la laptop
      });
      srEntriesAll().forEach(function (e) {
        if (e.type === "pago" || !e.order || !e.order.tmp || paid["tmp:" + e.order.tmp] || tmps[e.order.tmp]) return;
        tmps[e.order.tmp] = { order: e.order, at: e.at, by: e.emp_name || "" };
      });
      Object.keys(SR.tmp).forEach(function (id) {
        var t = SR.tmp[id], tmp = srTmpOf(t.id);
        if (!paid["tmp:" + tmp] && !tmps[tmp]) tmps[tmp] = { order: { tmp: tmp, kind: t.kind, table_id: t.table_id, label: t.label, phone: t.phone, address: t.address,
                                                                       delivery_fee: t.delivery_fee, channel: t.channel }, at: t.opened_at, by: t.opened_by };
      });
      Object.keys(tmps).forEach(function (tmp) {
        // Un delivery abierto sin internet en otra tablet: lo que cobra el delivery viene en la lista de la laptop
        var x = tmps[tmp], its = srItemsOf("tmp:" + tmp), svc = x.order.kind === "mesa" ? pct : 0, dl = x.order.kind === "delivery" ? num(x.order.delivery_fee) : 0;
        s.orders.push({ id: srIdOfTmp(tmp), kind: x.order.kind, table_id: x.order.table_id, label: x.order.label, phone: x.order.phone || "", address: x.order.address || "",
                        delivery_fee: dl, channel: x.order.channel || "",
                        opened_at: x.at, opened_by: x.by, total: Math.round(srSum(its) * (100 + svc) + dl * 100) / 100, paid: 0, items: its.length, ready: 0, offline: true });
      });
      srTandasLlegaron();
      return s;
    });
  },
  // Sin internet, el mismo tope que con internet (evento del 19/12): el PIN correcto entra; solo 10 PIN equivocados
  // SEGUIDOS de una persona la frenan (10 minutos), y 30 PIN sin dueño piden tocar el nombre
  pos_pin_login: function (a) {
    if (srFallos(null) >= 30) return { ok: false, elegir: true, error: "Demasiados intentos: toca tu nombre y escribe tu PIN" };
    var pins = srGet("pins") || {}, hits = Object.keys(pins).filter(function (k) { return pins[k].h === srPinKey(Number(k), a.p_pin); });
    if (hits.length === 1) {
      if (srFallos(Number(hits[0])) >= 10) return { ok: false, error: "Demasiados intentos. Espera 10 minutos." };
      srFallosLimpiar(Number(hits[0]));
      var x = pins[hits[0]]; srAvisoPedido(); return { ok: true, id: Number(hits[0]), name: x.name, can_charge: !!x.charge };
    }
    if (hits.length > 1) return { ok: false, elegir: true, error: "Ese PIN lo tienen dos personas: toca tu nombre" };
    srFallo(null);
    // Solo con el PIN no se distingue un PIN mal escrito de alguien que nunca entró aquí: el aviso dice las dos cosas
    return { ok: false, error: "PIN incorrecto. Sin internet, en esta tablet solo entra quien ya entró antes con internet" };
  },
  pos_check_pin: function (a) {
    var known = (srGet("pins") || {})[a.p_emp];
    if (known && srFallos(a.p_emp) >= 10) return { ok: false, error: "Demasiados intentos. Espera 10 minutos." };
    if (known && known.h === srPinKey(a.p_emp, a.p_pin)) { srFallosLimpiar(a.p_emp); srAvisoPedido(); return { ok: true, name: known.name, can_charge: !!known.charge }; }
    if (known) srFallo(a.p_emp);
    return { ok: false, error: known ? "PIN incorrecto" : "Sin internet: en esta tablet solo entra quien ya entró antes con internet" };
  },
  pos_open: function (a) {
    if (a.p_table) {
      var o = ST && ST.orders.find(function (x) { return x.table_id === a.p_table; });
      if (o) return o.id;
    }
    var id = srNewId(), t = a.p_table ? tableById(a.p_table) : null;
    SR.tmp[id] = { id: id, kind: a.p_table ? "mesa" : "llevar", table_id: a.p_table || null, label: a.p_table ? srTableLabel(t) : "Para llevar" + (a.p_label ? ": " + a.p_label : ""),
                   opened_at: new Date().toISOString(), opened_by: U ? U.name : "" };
    srSaveOrders(); return id;
  },
  pos_open_delivery: function (a) {
    var id = srNewId();
    SR.tmp[id] = { id: id, kind: "delivery", table_id: null, label: a.p_channel === "yummy" ? "Yummy (sin internet)" : "Delivery: " + (a.p_name || ""), phone: a.p_phone || "", address: a.p_address || "",   // (Yummy toma su número al volver el internet)
                   delivery_fee: Math.max(0, Math.min(100, num(a.p_fee))), channel: a.p_channel === "yummy" ? "yummy" : "propio", opened_at: new Date().toISOString(), opened_by: U ? U.name : "" };
    srSaveOrders(); return id;
  },
  // Una cuenta: lo que se guardó de ella con internet (o su total, si esta tablet no la abrió) más lo de sin internet
  pos_order: function (a) {
    srTandasLlegaron();
    var id = a.p_order, info = srOrderInfo(id); if (!info) throw new Error("Pedido no encontrado");
    var cached = srCopia(id), so = id > 0 && ST ? ST.orders.find(function (x) { return x.id === id; }) : null;
    var sent = srSentItems(id), pl = SR.pend[id] || [], offNuevos = srNuevos(sent), pendNuevos = srNuevos(pl);
    // Lo que estaba guardado «sin enviar» en la cuenta también se ve sin internet, y se manda por la laptop (auditoría 30/11,
    // S3; antes quedaba escondido): si ya salió por la laptop o va en lo pendiente de esta tablet, se ve allí
    var fuera = {}; sent.concat(pl).forEach(function (i) { if (i.item_id) fuera[i.item_id] = true; });
    var base = cached ? (cached.items || []).filter(function (i) { return !(i.status === "pendiente" && fuera[i.id]); }) : [];
    // Cada extra debajo de su plato, también sin internet (S6): ids de la pantalla de lo enviado y lo anotado sin internet
    var porEnvio = {}, porItem = {}, porLid = {};
    sent.forEach(function (i, k) { porEnvio[i.envio + ":" + i.pos] = -1 - k; if (i.item_id) porItem[i.item_id] = -1 - k; });
    pl.forEach(function (i, k) { if (i.lid) porLid[i.lid] = -100 - k; if (i.item_id) porItem[i.item_id] = -100 - k; });
    var padre = function (i) {
      var x = i.de_ix != null && i.envio ? porEnvio[i.envio + ":" + i.de_ix] : i.de_lid ? porLid[i.de_lid] : i.extra_de_envio ? porEnvio[i.extra_de_envio + ":" + i.extra_de_pos] : null;
      if (!x && i.extra_de_item) x = porItem[i.extra_de_item] || i.extra_de_item;
      return x || null;
    };
    var off = sent.map(function (i, k) { return Object.assign({}, i, { id: -1 - k, status: "enviado", offline: true, extra_de: padre(i) }); });
    var pend = pl.map(function (i, k) { return Object.assign({}, i, { id: -100 - k, status: "pendiente", extra_de: padre(i) }); });
    var pct = cached ? num(cached.service_pct) : info.kind === "mesa" ? srSvcPct() : 0, ct = cached && cached.totals, prev = null, items, tt;
    if (ct) {
      var sub = num(ct.subtotal) + srSum(offNuevos) + srSum(pendNuevos), disc = Math.min(num(ct.discount), sub), svc = Math.round((sub - disc) * pct) / 100;
      tt = { subtotal: sub, discount: disc, service: svc, delivery: num(ct.delivery), total: Math.round((sub - disc + svc + num(ct.delivery)) * 100) / 100, paid: num(ct.paid) };
      items = base.concat(off, pend); prev = num(ct.paid) ? { total: 0, paid: num(ct.paid) } : null;
    } else {
      // Cuenta abierta con internet en otra tablet: se conoce su total, no sus platos
      var pt = so ? num(so.total) - srSum(offNuevos) * (100 + (info.kind === "mesa" ? srSvcPct() : 0)) / 100 : 0, pp = so ? num(so.paid) : 0;
      var s2 = srSum(offNuevos) + srSum(pendNuevos), v2 = Math.round(s2 * pct) / 100, dl = id < 0 ? num(info.delivery_fee) : 0;   // delivery abierto sin internet
      items = (pt > 0.009 ? [{ id: -999, name: "Consumo anterior (con internet)", qty: 1, unit_price: Math.round(pt * 100) / 100, status: "enviado", synthetic: true }] : []).concat(off, pend);
      tt = { subtotal: Math.round((pt + s2) * 100) / 100, discount: 0, service: v2, delivery: dl, total: Math.round((pt + s2 + v2 + dl) * 100) / 100, paid: pp };
      prev = pt > 0.009 || pp ? { total: Math.round(pt * 100) / 100, paid: pp } : null;
    }
    return { id: info.id, kind: info.kind, table_id: info.table_id, label: info.label + (info.existing ? " (sin internet)" : ""), status: "abierta", items: items,
             phone: info.phone || "", address: info.address || "", opened_by: info.opened_by || "", opened_at: info.opened_at, service_pct: pct, payments: [], split: null,
             day_number: info.day_number || null, totals: tt, prev: prev, offline: true };
  },
  // Cobrar sin internet: la cuenta completa; la laptop imprime el recibo y lo sube al volver la conexión
  pos_pay: function (a) {
    if (!U || !U.charge) throw new Error("Sin internet cobra solo quien tiene permiso de cobrar y ya entró antes con internet en esta tablet");
    if (a.p_partial) throw new Error("Sin internet se cobra la cuenta completa (sin abonos ni partes)");
    var id = a.p_order, d = SRH.pos_order({ p_order: id }), rate = num(ST && ST.rate);
    var lines = (a.p_payments || []).filter(function (p) { return num(p.amount) > 0; });
    if (lines.some(function (p) { return p.method === "cuenta"; })) throw new Error("Sin internet no se carga a cuenta de empleado");
    if (d.items.some(function (i) { return i.status === "pendiente"; })) throw new Error("Hay platos sin enviar a cocina: envíalos o quítalos antes de cobrar");
    var due = Math.round((num(d.totals.total) - num(d.totals.paid)) * 100) / 100, paid = 0;
    lines.forEach(function (p) { if (!p.tip) paid += minfo(p.method)[2] === "REF" ? num(p.amount) : rate ? num(p.amount) / rate : 0; });
    paid = Math.round(paid * 100) / 100;
    if (paid < due - 0.02) throw new Error("Falta por cobrar " + ref(due - paid));
    var over = Math.round((paid - due) * 100) / 100, cc = a.p_change_currency || "REF", ch = over > 0.02 ? srChange(over, cc, rate) : null;
    var key = id > 0 ? { id: id } : { tmp: srTmpOf(id) }, inf = srOrderInfo(id) || {};
    var body = { uuid: "sp" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10), device: devName(), emp: U.id, emp_name: U.name, pin: U.pin,
                 // el tipo y el número del día: el recibo de para llevar y delivery dice «ORDEN #12» (auditoría 30/11, S10)
                 order: Object.assign({ label: d.label.replace(/ \(sin internet\)$/, ""), kind: inf.kind || "", n: inf.day_number || null }, key),
                 lines: lines.map(function (p) { return { method: p.method, amount: num(p.amount), reference: p.reference || "", tip: !!p.tip }; }),
                 change_currency: ch ? cc : "", change: ch ? Object.assign({ text: chgTxt(ch) }, ch) : null, total: due, service: num(d.totals.service), rate: rate || null, prev: d.prev,
                 sello: a.p_sello === true,
                 items: d.items.filter(function (i) { return !i.synthetic && i.status !== "anulado"; }).map(function (i) { return { name: i.name, variant: i.variant || "", qty: num(i.qty), unit_price: num(i.unit_price) }; }) };
    return srBridge("/api/sinred/cobrar", { method: "POST", body: JSON.stringify(body) }).then(function (r) {
      SR.paid[srKey(key)] = true; SR.mine.push({ type: "pago", uuid: body.uuid, order: key, lines: body.lines, total: due }); delete SR.pend[id]; if (id < 0) delete SR.tmp[id]; srSaveOrders();
      srLibro({ uuid: body.uuid, tipo: "pago", at: new Date().toISOString(), label: body.order.label, total: due, n: body.items.length, emp: U.id });
      if (r.impreso === false) toast("Cobrado y guardado en la laptop, pero el recibo no salió: " + (r.error || ""), true);
      return { total: num(d.totals.total), paid: due, rest: 0, change: ch, closed: true, offline: true };
    });
  },
  pos_add: function (a) {
    var k = a.p_order, list = SR.pend[k] = SR.pend[k] || [], antes = list.length, d0 = SR.dudoso, lids = [];
    // Un envío que ya trae su número (el envío a cocina sin respuesta que se vuelve a mandar, o el que pasó desde la otra pestaña:
    // auditoría 31/12) sale por la laptop con ese mismo número, aparte de lo demás: al subirlo, el servidor no lo repite
    var fijo = (a.p_items || []).length && /^[A-Za-z0-9_-]{8,64}$/.test(String(a.p_items[0].envio || "")) ? String(a.p_items[0].envio) : "";
    (a.p_items || []).forEach(function (it) {
      var d = (MENU.dishes || []).find(function (x) { return x.id === it.dish_id; }), lid = srLid();
      lids.push(lid);
      if (!d) return;
      var o = { lid: lid, dish_id: d.id, name: d.name, variant: it.variant || "", option: it.option || "", notes: it.notes || "", qty: num(it.qty), unit_price: priceOf(d, it.variant) };
      if (fijo) o.envio = fijo;
      // El plato de cada extra, también sin internet (auditoría 30/11, S6): uno de esta misma lista, uno anotado sin internet
      // (lid), uno de la cuenta (id) o uno que ya salió por la laptop (su comanda y posición). «para» va impreso en la comanda.
      if (it.extra_de != null && lids[it.extra_de] && it.extra_de < lids.length - 1) o.de_lid = lids[it.extra_de];
      else if (it.extra_de_lid) o.de_lid = it.extra_de_lid;
      else if (it.extra_de_item) o.extra_de_item = it.extra_de_item;
      else if (it.extra_de_envio) { o.extra_de_envio = it.extra_de_envio; o.extra_de_pos = num(it.extra_de_pos); }
      if (it.para) o.para = String(it.para).slice(0, 60);
      list.push(o);
    });
    if (!SR.pinfo[k]) { var inf = srOrderInfo(k); if (inf) SR.pinfo[k] = JSON.parse(JSON.stringify(inf)); }
    // Reintento de un envío cuya respuesta se perdió con internet: va a la laptop con el mismo número (al subirlo, el servidor
    // reconoce los platos que sí le habían llegado y no los repite)
    SR.dudoso = null;
    if (!fijo && d0 && d0.order === k && !antes && !SR.tanda[k] && d0.items === srItemsKey(a.p_items)) SR.tanda[k] = { uuid: d0.envio, n: list.length };
    srSaveOrders();
    return list.length;
  },
  pos_void: function (a) {
    // Solo se puede quitar lo que aún no salió a cocina (los pendientes llevan id -100, -101…)
    var it0 = cur.data && (cur.data.items || []).find(function (x) { return x.id === a.p_item; });
    if (a.p_item > 0 && it0 && it0.status === "pendiente") throw new Error(SR_GUARDADO);
    if (a.p_item > -100) throw new Error("Sin internet no se puede anular lo que ya salió a cocina");
    var k = cur.order, list = SR.pend[k] || [], ix = -100 - a.p_item, it = list[ix], t = SR.tanda[k];
    if (!it) return "quitado";
    if (it.item_id) throw new Error(SR_GUARDADO);
    // Sus extras anotados se van con él, como con internet
    var quitar = [ix]; list.forEach(function (x, j) { if (x.de_lid && x.de_lid === it.lid) quitar.push(j); });
    quitar.sort(function (p, q2) { return q2 - p; }).forEach(function (j) { list.splice(j, 1); if (t && j < t.n) t.n--; });
    if (t && t.n <= 0) delete SR.tanda[k];
    srSaveOrders();
    return "quitado";
  },
  // Cambiar la cantidad o la nota de lo anotado sin internet que todavía no salió (auditoría 30/11, S1)
  pos_item_edit: function (a) {
    var k = cur.order, list = SR.pend[k] || [], ix = -100 - a.p_item, it = a.p_item <= -100 ? list[ix] : null, t = SR.tanda[k];
    if (!it || it.item_id) throw new Error(a.p_item > 0 || (it && it.item_id) ? "Sin internet no se puede cambiar un plato guardado en la mesa: envíalo así o cámbialo cuando vuelva la conexión" : "Plato no encontrado");
    if (t && ix < t.n) throw new Error("Ese plato ya se mandó a la laptop: vuelve a tocar «Enviar a cocina»");
    var q = num(a.p_qty); if (!(q > 0 && q <= 99)) throw new Error("Cantidad no válida");
    list.forEach(function (x) { if (x.de_lid && x.de_lid === it.lid && num(x.qty) === num(it.qty)) x.qty = q; });   // los extras uno por plato
    it.qty = q; it.notes = String(a.p_notes || "").trim().slice(0, 120);
    srSaveOrders();
    return 1;
  },
  // Cada tanda lleva su número desde el primer intento y lo conserva en los reintentos: si la laptop ya la tenía (se perdió la
  // respuesta), no la repite. Lo que se anotó después de un intento sin respuesta sale en otra tanda.
  pos_send: function (a) {
    srAdoptar(a.p_order);
    var k = a.p_order, list = SR.pend[k] || [], info = srOrderInfo(k);
    if (!list.length) return 0;
    if (!info) throw new Error("Pedido no encontrado");
    var t = SR.tanda[k] || (SR.tanda[k] = srTandaNueva(list));
    t.n = Math.min(t.n, list.length); srSaveOrders();
    var body = srCuerpo(k, t, info);
    return srBridge("/api/sinred/enviar", { method: "POST", body: JSON.stringify(body) }).then(function (r) {
      srTandaHecha(k, t, body);
      if (r.impreso === false) toast("Guardado en la laptop, pero la impresora falló: " + (r.error || ""), true);
      if (!(SR.pend[k] || []).length) return body.items.length;
      return Promise.resolve(SRH.pos_send(a)).then(function (m) { return body.items.length + num(m); });
    });
  },
  // Anotar y enviar en un solo paso, como pos_enviar con internet (S3). Si la laptop no responde, lo anotado ya quedó en esta
  // tablet para mandarlo (sale en la cuenta «sin enviar»): el error lo dice («anotado») y la pantalla no lo repite.
  pos_enviar: function (a) {
    var k = a.p_order;
    if ((a.p_items || []).length) SRH.pos_add({ p_order: k, p_items: a.p_items });
    srAdoptar(k);
    var c = { p: 0, x: 0 }; (SR.pend[k] || []).forEach(function (i) { if (i.de_lid || i.extra_de_item || i.extra_de_envio) c.x++; else c.p++; });
    return Promise.resolve().then(function () { return SRH.pos_send({ p_order: k }); }).then(function (n) {
      return { n: n, platos: n ? c.p : 0, extras: n ? c.x : 0, ya: false };
    }, function (e) { var err = new Error(e.message || String(e)); err.anotado = true; throw err; });
  },
  // Lo que no hace falta sin internet: se responde vacío
  pos_device_hello: function () { return null; }, pos_announcements: function () { return []; }, pos_tops: function () { return []; }
};

// Lo que se manda a la laptop por una tanda: el número, quién, la cuenta y los platos (los primeros t.n de lo pendiente).
// Cada extra lleva su plato (S6): si va en esta misma comanda, su posición (sale debajo de él); si no, el plato de la cuenta,
// o la comanda y posición en que salió sin internet, y «para» (lo que imprime la laptop).
function srCuerpo(k, t, info) {
  var list = (SR.pend[k] || []).slice(0, t.n), lids = list.map(function (i) { return i.lid; }), ids = list.map(function (i) { return i.item_id; });
  list.forEach(function (i, j) { if (i.lid) SR.lidEnvio[i.lid] = { envio: t.uuid, pos: j }; });
  return { uuid: t.uuid, device: devName(), emp: U.id, emp_name: U.name, pin: U.pin,
           added: !!(info.existing || srSentItems(Number(k)).length),
           order: info.existing ? { id: info.id, kind: info.kind, table_id: info.table_id, label: info.label }
                                : { tmp: srTmpOf(info.id), kind: info.kind, table_id: info.table_id, label: info.label, phone: info.phone, address: info.address,
                                    delivery_fee: num(info.delivery_fee), channel: info.channel || "" },
           items: list.map(function (i, j) {
             var w = { dish_id: i.dish_id, name: i.name, variant: i.variant, option: i.option, notes: i.notes, qty: i.qty, unit_price: i.unit_price };
             if (i.item_id) w.item_id = i.item_id;
             var ix = i.de_lid ? lids.indexOf(i.de_lid) : i.extra_de_item ? ids.indexOf(i.extra_de_item) : -1;
             if (ix >= 0 && ix < j) w.extra_de = ix;
             else if (i.de_lid && SR.lidEnvio[i.de_lid]) { w.extra_de_envio = SR.lidEnvio[i.de_lid].envio; w.extra_de_pos = SR.lidEnvio[i.de_lid].pos; }
             else if (i.extra_de_item) w.extra_de_item = i.extra_de_item;
             else if (i.extra_de_envio) { w.extra_de_envio = i.extra_de_envio; w.extra_de_pos = i.extra_de_pos; }
             if (i.para && w.extra_de == null) w.para = i.para;
             return w;
           }) };
}
function srLid() { return "l" + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 8); }
function srQ(n) { n = num(n); return n % 1 ? String(n).replace(".", ",") : String(n); }
var SR_GUARDADO = "Sin internet no se puede quitar un plato guardado en la mesa: envíalo así o quítalo cuando vuelva la conexión";
// La copia de una cuenta guardada con internet, si todavía vale: la lista de cuentas se refresca cada 5 s; si es más nueva y no
// cuadra (otra tablet le agregó platos, un abono o un descuento), la copia ya no vale (se cobra con el total de la lista)
function srCopia(id) {
  var cached = id > 0 ? (srGet("ords") || {})[id] : null, so = id > 0 && ST ? ST.orders.find(function (x) { return x.id === id; }) : null;
  if (cached && so && cached.totals && num((srGet("st") || {})._saved) >= num(cached._saved)) {
    var info = srOrderInfo(id) || {}, lt = num(so.total) - srSum(srNuevos(srSentItems(id))) * (100 + (info.kind === "mesa" ? srSvcPct() : 0)) / 100;
    if (Math.abs(lt - num(cached.totals.total)) > 0.05 || Math.abs(num(so.paid) - num(cached.totals.paid)) > 0.05) cached = null;
  }
  return cached;
}
// Sin internet, lo guardado «sin enviar» en la cuenta (la copia de cuando había internet) también sale por la laptop: va con
// su id (item_id) y al subirse queda enviado, sin anotarse otra vez (auditoría 30/11, S3). Va después de la tanda que ya se
// intentó mandar (esa no cambia).
function srAdoptar(k) {
  var id = Number(k), c = srCopia(id); if (!c) return;
  var ya = {}; srSentItems(id).concat(SR.pend[k] || []).forEach(function (i) { if (i.item_id) ya[i.item_id] = 1; });
  var its = (c.items || []).filter(function (i) { return i.status === "pendiente" && !ya[i.id]; }); if (!its.length) return;
  var byId = {}; (c.items || []).forEach(function (i) { byId[i.id] = i; });
  var list = SR.pend[k] = SR.pend[k] || [], t = SR.tanda[k];
  var nuevos = its.map(function (i) {
    var o = { lid: srLid(), item_id: i.id, dish_id: i.dish_id, name: i.name, variant: i.variant || "", option: i.option || "", notes: i.notes || "", qty: num(i.qty), unit_price: num(i.unit_price) };
    if (i.extra_de) { o.extra_de_item = i.extra_de; var pp = byId[i.extra_de]; if (pp) o.para = srQ(pp.qty) + " " + pp.name + (pp.variant ? " " + pp.variant : ""); }
    return o;
  });
  list.splice.apply(list, [t ? Math.min(t.n, list.length) : 0, 0].concat(nuevos));
  if (!SR.pinfo[k]) { var inf = srOrderInfo(id); if (inf) SR.pinfo[k] = JSON.parse(JSON.stringify(inf)); }
  srSaveOrders();
}
// La laptop ya tiene la tanda: sale de lo pendiente
function srTandaHecha(k, t, body) {
  var inf = body ? body.order : (SR.pinfo[k] || srOrderInfo(Number(k)) || {});
  srLibro({ uuid: t.uuid, tipo: "comanda", at: new Date().toISOString(), label: (inf && inf.label) || "", n: body ? body.items.length : t.n, emp: U ? U.id : null });
  var list = SR.pend[k] || [];
  if (SR.tanda[k] === t) { list.splice(0, t.n); delete SR.tanda[k]; }
  if (!list.length) { delete SR.pend[k]; delete SR.pinfo[k]; }
  if (body) SR.mine.push({ type: "comanda", uuid: t.uuid, at: new Date().toISOString(), emp_name: body.emp_name, order: body.order, items: body.items });
  srSaveOrders();
}
// Una tanda sin respuesta que la laptop sí guardó (sale en su lista): ya salió en cocina, no está pendiente
function srTandasLlegaron() {
  var ids = {}; (SR.remote || []).forEach(function (e) { ids[e.uuid] = true; });
  Object.keys(SR.tanda).forEach(function (k) { var t = SR.tanda[k]; if (t && ids[t.uuid]) srTandaHecha(k, t, null); });
}
function srEnvioId() { return "sr" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
// La próxima tanda: lo pendiente del principio que lleva el mismo número de envío puesto (o ninguno, y entonces uno nuevo)
function srTandaNueva(list) {
  var e0 = list[0].envio || "", n = 0;
  while (n < list.length && (list[n].envio || "") === e0) n++;
  return { uuid: e0 || srEnvioId(), n: n };
}
function srItemsKey(items) {
  return JSON.stringify((items || []).map(function (i) { return [i.dish_id, i.variant || "", i.option || "", i.notes || "", num(i.qty), i.extra_de == null ? null : i.extra_de, i.extra_de_item || null]; }));
}
// Copia de los PIN para entrar sin internet: solo de quien sigue en el personal con el mismo PIN. pos_staff manda la versión de
// cada PIN: a quien se lo cambiaron o ya no está, se le borra la copia (vuelve a entrar una vez con internet).
function srPinsPrune(list) {
  var pins = srGet("pins") || {}, by = {}, ch = false;
  (list || []).forEach(function (x) { by[x.id] = x; });
  Object.keys(pins).forEach(function (k) {
    var x = by[k], c = pins[k];
    if (!x || (x.pin_v && c.v && c.v !== x.pin_v)) { delete pins[k]; ch = true; }
    else if (x.pin_v && !c.v) {
      // Recién guardada (al entrar con internet): queda con la versión del PIN con que entró. Una copia sin versión que no es de
      // ahora (de antes de este cambio) no se sabe si es del PIN de hoy: se borra
      if (c.at && Date.now() - c.at < 120000) c.v = x.pin_v; else delete pins[k];
      ch = true;
    }
  });
  if (ch) srSet("pins", pins);
}
var srStaffAt = 0;
function srStaffRefresh() {
  srStaffAt = Date.now();
  srRealRpc("pos_staff").then(function (r) { if (r && !r.error && r.data) { srSet("staff", r.data); srPinsPrune(r.data); } });
}
setInterval(function () { if (!SR.on && U && Date.now() - srStaffAt > 300000) srStaffRefresh(); }, 60000);
function srFallos(emp) { var t = Date.now() - 600000; return (srGet("fallos") || []).filter(function (f) { return f.at > t && f.emp === (emp == null ? null : emp); }).length; }
function srFallo(emp) { var t = Date.now() - 600000, l = (srGet("fallos") || []).filter(function (f) { return f.at > t; }); l.push({ emp: emp == null ? null : emp, at: Date.now() }); srSet("fallos", l.slice(-60)); }
// Al acertar, sus errores dejan de contar: el tope es de PIN equivocados SEGUIDOS, como con internet
function srFallosLimpiar(emp) { var l = srGet("fallos") || []; if (l.some(function (f) { return f.emp === emp; })) srSet("fallos", l.filter(function (f) { return f.emp !== emp; })); }

// ---------------------------------------------------------------- Envoltura de sb.rpc
var srRealRpc = sb.rpc.bind(sb);
function srAnswer(name, args) {
  return Promise.resolve().then(function () { return SRH[name](args || {}); })
    .then(function (d) { return { data: d, error: null }; }, function (e) { return { data: null, error: { message: e.message || String(e), anotado: !!(e && e.anotado) } }; });
}
// Lo que cambia algo en el servidor: si se corta el internet en medio, pudo haber llegado aunque la respuesta se perdió
var SR_ESCRIBE = { pos_open: 1, pos_open_delivery: 1, pos_add: 1, pos_send: 1, pos_enviar: 1, pos_void: 1, pos_pay: 1, pos_item_edit: 1 };
// (31/12) «la conexión con el sistema»: también sale con el servidor caído o medio roto, no solo sin internet
var SR_CORTE = "Se cortó la conexión con el sistema. Vuelve a tocar: ahora sigue por la laptop.";
sb.rpc = function (name, args) {
  // La pestaña de la laptop, con el servidor de vuelta, ya no anota nada: se sigue en la pestaña de siempre (auditoría 30/12).
  // Solo manda a cocina lo que quedó anotado aquí sin enviar (si no, se quedaba en esta pestaña).
  if (SR.sinSesion && SR.volvio && SR_ESCRIBE[name] && !((name === "pos_send" || (name === "pos_enviar" && !(args && args.p_items && args.p_items.length))) && srHayPend()))
    return Promise.resolve({ data: null, error: { message: "Volvió el servidor: sigue en la pestaña de siempre (no cierres esta hasta que diga «0 pendientes»)." } });
  // Mesa atendida por la laptop que todavía no subió: no se abre otra cuenta encima (quedarían dos)
  if (name === "pos_open" && args && args.p_table && SR.syncing && srMesaPorSubir(args.p_table))
    return Promise.resolve({ data: null, error: { message: "Esa mesa se atendió por la laptop y todavía se está subiendo. Espera unos segundos." } });
  if (SR.on) return SRH[name] ? srAnswer(name, args) : Promise.resolve({ data: null, error: { message: "Sin conexión con el sistema: esto se hace cuando vuelva" } });
  // Lo que la laptop todavía no sube de esa cuenta (un cobro, o platos pedidos por la laptop): no se cobra ni se saca la precuenta
  // (la base también lo frena, para todas las tablets; aquí se dice antes)
  var por = (name === "pos_pay" || name === "pos_precuenta") && args && SR.syncing ? srPorSubir(args.p_order) : "";
  if (por) return Promise.resolve({ data: null, error: { message: srPorSubirTxt(por, name === "pos_precuenta") } });
  if (name === "pos_order" && args && SR.dudoso && SR.dudoso.order !== args.p_order) SR.dudoso = null;   // ya se pasó a otra cuenta
  var env = null;
  if ((name === "pos_add" || name === "pos_enviar") && args && Array.isArray(args.p_items) && args.p_items.length && !args.p_items[0].envio) {
    // Cada envío lleva su número: si se pierde la respuesta, el reintento (con internet o por la laptop) lleva el mismo y el
    // servidor no anota los platos dos veces. «envia»: era un envío a cocina (no solo guardar «sin enviar»). «lista»: lo que se
    // mandó con ese número (si se pasa a la laptop sin respuesta, va allá con el mismo número)
    var key = srItemsKey(args.p_items), d = SR.dudoso;
    env = d && d.order === args.p_order && d.items === key ? d.envio : srEnvioId();
    args = Object.assign({}, args, { p_items: args.p_items.map(function (it) { return Object.assign({}, it, { envio: env }); }) });
    SR.dudoso = { order: args.p_order, envio: env, items: key, envia: name === "pos_enviar" || !!(d && d.envio === env && d.envia), lista: args.p_items };
  }
  return Promise.resolve(srRealRpc(name, args)).then(function (r) {
    if (srNetErr(r)) {   // (sin conexión, o el servidor lento o medio roto dos veces seguidas)
      var medio = srFalla(r) === "medio" && name === "pos_enviar" && args && Array.isArray(args.p_items) && args.p_items.length > 0 && !!args.p_items[0].envio;
      return srGoOffline().then(function (on) {
        if (!on || !SRH[name]) return r;
        // Lo que cambia algo no se repite solo por la laptop (pudo haber llegado): se avisa y, al volver a tocar, sigue por la
        // laptop (un envío a cocina va con el mismo número, que el servidor reconoce al subirlo). (31/12) Un envío a cocina al
        // que el servidor contestó con un error suyo (500, statement timeout) no llegó: sigue solo por la laptop, con su número.
        // Si no, el reenvío solo (14/12) se cortaba ahí y el aviso seguía diciendo «se vuelve a enviar sola».
        if (medio) return srAnswer(name, args);
        return SR_ESCRIBE[name] ? { data: null, error: { message: SR_CORTE } } : srAnswer(name, args);
      });
    }
    if (env && SR.dudoso && SR.dudoso.envio === env) SR.dudoso = null;   // el servidor respondió: ya no hay duda
    // Con internet: se guarda lo necesario para seguir sin él
    if (!r.error) {
      if (name === "pos_state" && r.data) srSet("st", Object.assign({}, r.data, { _saved: Date.now() }));   // _saved: para saber qué copia es más nueva
      else if (name === "pos_staff" && r.data) { srSet("staff", r.data); srPinsPrune(r.data); }
      else if (name === "pos_check_pin" && r.data && r.data.ok && args) { var p = srGet("pins") || {}; p[args.p_emp] = { h: srPinKey(args.p_emp, args.p_pin), name: r.data.name, charge: !!r.data.can_charge, at: Date.now() }; srSet("pins", p); srLanToken(); srStaffRefresh(); }
      else if (name === "pos_pin_login" && r.data && r.data.ok && args && args.p_entrar !== false) { var p2 = srGet("pins") || {}; p2[r.data.id] = { h: srPinKey(r.data.id, args.p_pin), name: r.data.name, charge: !!r.data.can_charge, at: Date.now() }; srSet("pins", p2); srLanToken(); srStaffRefresh(); }
      else if (name === "pos_order" && r.data && args) {
        // Copia de cada cuenta abierta (para cobrarla sin internet con sus platos); se quitan las que ya se cerraron
        var m = srGet("ords") || {}, open = {}; (ST && ST.orders || []).forEach(function (o) { open[o.id] = true; });
        Object.keys(m).forEach(function (k) { if (!open[k]) delete m[k]; });
        if (r.data.status === "abierta") m[args.p_order] = Object.assign({}, r.data, { _saved: Date.now() }); else delete m[args.p_order];
        srSet("ords", m);
      }
    }
    return r;
  });
};
// La llave de la red local y las direcciones de la laptop (se piden con internet, una vez por sesión). Se guardan todas (auditoría
// 31/12): la laptop está en el wifi de las tablets y en otra red, y el botón prueba una y, si no contesta, la siguiente. Primero la
// que funcionó la última vez, después las del wifi de las tablets (192.168.0.x) y después en el orden del puente (primero por
// donde la laptop sale a internet).
var srTokenAt = 0;
function srLanToken() {
  if (Date.now() - srTokenAt < 600000) return; srTokenAt = Date.now();
  srRealRpc("pos_lan_token").then(function (r) {
    if (!r || r.error || !r.data) return;
    SR.token = r.data.token; srSet("token", SR.token);
    var port = Number(r.data.port) || 8080, ips = (r.data.ips || []).filter(function (x) { return /^[A-Za-z0-9.-]{1,80}$/.test(String(x)); });
    var urls = ips.map(function (ip, i) { return { u: "http://" + ip + ":" + port + "/pos.html", k: (/^192\.168\.0\./.test(ip) ? 0 : 100) + i }; })
      .sort(function (a, b) { return a.k - b.k; }).map(function (x) { return x.u; });
    var buena = srGet("url-buena");
    if (buena && urls.indexOf(buena) > 0) { urls.splice(urls.indexOf(buena), 1); urls.unshift(buena); }
    if (urls.length) { SR.urls = urls.slice(0, 6); SR.url = SR.urls[0]; SR.intento = 0; srSet("urls", SR.urls); srSet("url", SR.url); }
  });
}
// Carta: se guarda una copia; sin internet se usa la copia
loadMenu = function () {
  return Promise.all([
    q(sb.from("categories").select("id,name,position,es_extra,con_extras").order("position")),
    q(sb.from("dishes").select("id,category_id,name,price,variants,options,options_out,available,position,photo_url,attributes").order("position"))
  ]).then(function (r) { MENU.cats = r[0]; MENU.dishes = r[1]; srSet("menu", { cats: r[0], dishes: r[1] }); },
    function (e) { var m = srGet("menu"); if (!m) throw e; if (!(MENU.dishes || []).length) { MENU.cats = m.cats; MENU.dishes = m.dishes; } })
    .then(function () { if (!cur.cat && MENU.cats[0]) cur.cat = MENU.cats[0].id; if (cur.order) drawMenu(); srTraspasoPedido(); }).catch(fail);
};

// ---------------------------------------------------------------- Traspaso a la laptop (30/12)
// Con el servidor caído, una tablet abierta desde internet (https) no puede hablarle a la laptop (http en la red local).
// Con un toque se abre la caja de la laptop en otra pestaña y se le pasa, de pestaña a pestaña (nunca en la dirección),
// lo que esta tablet guardó con internet: la llave de la caja, la carta, el personal, los PIN ya usados aquí (cifrados),
// las mesas abiertas y el nombre del equipo. El PIN no viaja: se vuelve a escribir allá.
var SR_PUB = window.SR_PUB || ["https://ichiraku-corp.github.io"];
var SR_TRASPASO = ["token", "url", "urls", "staff", "pins", "salt", "menu", "st", "ords"];
function srHost(u) { var m = /^https?:\/\/([^\/:]+)/.exec(u || ""); return m ? m[1] : ""; }
function srOrigen(u) { var m = /^(https?:\/\/[^\/]+)/.exec(u || ""); return m ? m[1] : ""; }
function srUrls() { var l = (SR.urls || []).filter(Boolean); if (SR.url && l.indexOf(SR.url) < 0) l.unshift(SR.url); return l; }
function srUrlAhora() { var l = srUrls(); return l.length ? l[(SR.intento || 0) % l.length] : ""; }
function srEsLaptop(origen) { return srUrls().some(function (u) { return srOrigen(u) === origen; }); }
function srBotonLaptop(texto, boton) {
  var u = srUrlAhora();
  if (!(u && SR.token)) { srShow(texto.replace(/:$/, ".") + " Esta tablet todavía no sabe llegar a la laptop (hace falta abrirla una vez con internet). Si sigue así, usa el Plan B en papel."); return; }
  srShow(texto + ' <button type="button" id="srSeguir" class="srgo">' + esc(boton) + "</button>" +
    "<small>Laptop de caja: " + esc(srHost(u)) + ". La tablet tiene que estar en el mismo wifi que la laptop. Si no funciona, usa el Plan B en papel.</small>");
  var bt = $("srSeguir"); if (bt) bt.onclick = srTraspaso;
}
// El aviso con el botón: qué pasa y, si la laptop no contestó en una dirección, cuál y con cuál se prueba ahora
function srBotonSeguir() {
  var otra = SR.noContesto && srUrls().length > 1;
  srBotonLaptop((SR.noContesto ? "<b>La laptop no contestó en " + esc(SR.noContesto) + ".</b> " : "") + srCausaTxt() + " Para seguir tomando pedidos y cobrando:",
    otra ? "Probar con " + srHost(srUrlAhora()) : SR.noContesto ? "Probar otra vez" : "Seguir por la laptop");
}
function srTraspasoDatos() {
  var d = { sr: {}, equipo: devName(), equipoId: devId(), causa: SR.causa || "" };
  SR_TRASPASO.forEach(function (k) { var v = srGet(k); if (v != null) d.sr[k] = v; });
  d.pedido = srPedidoEnPantalla();
  // La cuenta abierta en la pantalla va en la copia de las mesas aunque se haya abierto después de la última lectura: si no, allá
  // la mesa salía libre, se abría otra cuenta y lo que pasó a la laptop no se veía
  var c = cur.order > 0 && cur.data && cur.data.id === cur.order ? cur.data : null;
  if (c && d.sr.st && !(d.sr.st.orders || []).some(function (o) { return o.id === c.id; })) {
    var tt = c.totals || {};
    d.sr.st = Object.assign({}, d.sr.st, { orders: (d.sr.st.orders || []).concat([{ id: c.id, kind: c.kind, table_id: c.table_id, label: c.label, total: num(tt.total), paid: num(tt.paid),
      items: (c.items || []).filter(function (i) { return i.status !== "anulado"; }).length, ready: 0, opened_at: c.opened_at, opened_by: c.opened_by }]) });
  }
  return d;
}
// Lo anotado en la pantalla y un envío a cocina sin respuesta (aún en camino o con la respuesta perdida) también pasan a la laptop
// (auditoría 31/12): antes se quedaban aquí y, al anotarlos otra vez allá, salían dos veces si ese envío llegaba al servidor. El
// envío sin respuesta va con su número (al subirlo, el servidor reconoce lo que ya le había llegado); lo anotado después, aparte.
function srPedidoEnPantalla() {
  if (!U || !(cur.order > 0) || typeof cartItems !== "function") return null;
  var dd = SR.dudoso && SR.dudoso.order === cur.order && SR.dudoso.envia && SR.dudoso.lista ? SR.dudoso : null, todo = cartItems(), grupos = [];
  var p = dd && typeof dudosoPartir === "function" ? dudosoPartir(cur.order) : null;
  if (p) grupos.push(p.items, carritoSin(p.lineas));
  else if (dd && dd.items === srItemsKey(todo)) grupos.push(dd.lista);
  else grupos.push(todo);
  grupos = grupos.filter(function (g) { return g && g.length; });
  return grupos.length ? { order: cur.order, grupos: grupos } : null;
}
// Lo que pasó a la laptop sale de esta pestaña (si no, al volver aquí se podía mandar otra vez)
function srTraspasoListo(datos) {
  if (!datos.pedido || cur.order !== datos.pedido.order) return;
  if (typeof reenvioParar === "function") reenvioParar();
  SR.dudoso = null; cur.order = null; cur.data = null; cur.cart = [];
  show("orderView", false); show("tablesView", true); if (typeof syncBars === "function") syncBars();
}
// Un traspaso a la vez (SR.tr): la pestaña que se abrió, lo que se le pasa y hasta cuándo se espera. Contesta la dirección de la
// laptop que sea (si se tocó «Probar con…» dos veces, o la primera tardó, igual vale), siempre desde esa misma pestaña.
function srTraspaso() {
  var url = srUrlAhora(), l = srUrls(), w = null;
  if (!srOrigen(url)) return;
  try { w = window.open(url + (url.indexOf("?") < 0 ? "?" : "&") + "t=" + Date.now() + "#traspaso", "ichiraku-laptop"); } catch (e) { w = null; }
  if (!w) { location.href = url; return; }   // sin pestañas nuevas: se va igual (allá entra quien ya entró antes ahí)
  if (SR.tr) clearTimeout(SR.tr.t);
  SR.tr = { w: w, datos: srTraspasoDatos(), url: url, at: Date.now() };
  SR.abriendo = true;
  // Se dice qué dirección se está probando; con otra dirección de la laptop, se puede probar esa sin esperar
  var otra = l.length > 1 ? l[((SR.intento || 0) + 1) % l.length] : "";
  srShow("<b>Abriendo la caja de la laptop (" + esc(srHost(url)) + ")…</b>" +
    (otra ? ' <button type="button" id="srOtra" class="srgo">Probar con ' + esc(srHost(otra)) + "</button><small>Si la otra pestaña no abre o da error, prueba con la otra dirección de la laptop.</small>" : ""));
  var bo = $("srOtra"); if (bo) bo.onclick = function () {
    if (SR.tr && Date.now() - SR.tr.at < 2500) return;   // un doble toque no vuelve a cambiar la dirección
    SR.intento = (SR.intento || 0) + 1; srTraspaso();
  };
  SR.tr.t = setTimeout(function () {
    if (!SR.tr || SR.tr.w !== w) return;
    SR.tr = null; SR.abriendo = false; SR.intento = (SR.intento || 0) + 1; SR.noContesto = srHost(url);
    srBotonSeguir();
  }, 30000);
}
if (typeof window.addEventListener === "function") window.addEventListener("message", function (ev) {
  var tr = SR.tr;
  if (!tr || ev.source !== tr.w || !ev.data || SR_LOCAL || !srEsLaptop(ev.origin)) return;
  if (ev.data.tipo === "listo") { try { tr.w.postMessage({ tipo: "traspaso", datos: tr.datos }, ev.origin); } catch (e) { /* se reintenta con el próximo «listo» */ } }
  else if (ev.data.tipo === "recibido") {
    clearTimeout(tr.t); SR.tr = null; SR.abriendo = false; SR.traspasado = true; SR.noContesto = "";
    var url = srUrls().find(function (u) { return srOrigen(u) === ev.origin; }) || tr.url;
    SR.url = url; SR.intento = Math.max(0, srUrls().indexOf(url)); srSet("url", url); srSet("url-buena", url);   // la próxima vez se prueba primero esta
    srTraspasoListo(tr.datos);
    srShow("<b>Sigue en la pestaña de la laptop.</b> Esta pestaña queda en pausa hasta que vuelva el servidor.");
  }
});
// La pestaña de la laptop recibe el traspaso: solo de la página oficial y solo si fue ella quien la abrió
(function () {
  if (!SR_LOCAL || location.hash !== "#traspaso" || !window.opener) return;
  window.addEventListener("message", function (ev) {
    if (SR_PUB.indexOf(ev.origin) < 0 || ev.source !== window.opener || !ev.data || ev.data.tipo !== "traspaso" || !ev.data.datos) return;
    SR.recargando = true; srTraspasoGuardar(ev.data.datos);
    try { ev.source.postMessage({ tipo: "recibido" }, ev.origin); } catch (e) { /* la otra pestaña se cerró */ }
    location.replace(location.pathname + location.search);   // se vuelve a cargar con lo recibido (y sin «#traspaso»)
  });
  var avisar = function () { SR_PUB.forEach(function (o) { try { window.opener.postMessage({ tipo: "listo" }, o); } catch (e) { /* cerrada */ } }); };
  avisar(); setTimeout(avisar, 1500); setTimeout(avisar, 5000);
})();
function srTraspasoGuardar(d) {
  var sr = d.sr || {};
  // Los PIN van cifrados con la sal de la tablet: si aquí ya había otros con la misma sal se juntan; si no, se toman los que llegan
  if (sr.pins && sr.salt) {
    var mios = srGet("pins") || {};
    srSet("pins", srGet("salt") === sr.salt ? Object.assign({}, mios, sr.pins) : sr.pins);
    srSet("salt", sr.salt);
  }
  ["token", "url", "urls", "staff", "menu", "ords"].forEach(function (k) { if (sr[k] != null) srSet(k, sr[k]); });
  var st = srGet("st"); if (sr.st && (!st || (sr.st._saved || 0) > (st._saved || 0))) srSet("st", sr.st);   // queda la copia más nueva
  // Lo anotado en la pantalla de la otra pestaña (se pone en su cuenta al cargar la carta)
  var p = d.pedido, bien = p && p.order > 0 && Array.isArray(p.grupos) && p.grupos.length <= 3 && p.grupos.every(function (g) { return Array.isArray(g) && g.length <= 80; });
  srSet("traspaso-pedido", bien ? { order: p.order, grupos: p.grupos, at: Date.now() } : null);
  srSet("causa", /^(red|caido|medio|lento)$/.test(d.causa || "") ? d.causa : "");
  srSet("traspaso", Date.now());
  try {
    if (/^[a-z0-9]{8,40}$/.test(d.equipoId || "")) localStorage.setItem("pos-equipo-id", d.equipoId);
    if (d.equipo) localStorage.setItem("pos-equipo", String(d.equipo).slice(0, 60));
  } catch (e) { /* sin espacio: sigue con lo que hay */ }
}
// En la pestaña de la laptop: lo anotado que llegó queda en su cuenta «sin enviar», para mandarlo a cocina por la laptop (el envío
// sin respuesta, con su número). Se avisa al entrar con el PIN.
function srTraspasoPedido() {
  var p = SR_LOCAL && !SR.recargando ? srGet("traspaso-pedido") : null; if (!p) return;   // (no en la carga que se va a recargar)
  srSet("traspaso-pedido", null);
  if (!(MENU.dishes || []).length || Date.now() - (p.at || 0) > 12 * 3600e3) return;
  var n = 0;
  p.grupos.forEach(function (g) {
    var it = g.filter(function (i) { return i && Number.isInteger(i.dish_id) && num(i.qty) > 0 && num(i.qty) <= 99; });
    if (it.length) { SRH.pos_add({ p_order: p.order, p_items: it }); n += it.length; }
  });
  var inf = n ? srOrderInfo(p.order) : null;
  if (n) srSet("aviso-pedido", "Lo anotado en " + ((inf && inf.label) || "la mesa") + " (" + n + (n === 1 ? " plato" : " platos") + ") pasó a esta pestaña como «sin enviar»: entra a la mesa y envíalo a cocina.");
}
function srAvisoPedido() { var m = srGet("aviso-pedido"); if (m) { srSet("aviso-pedido", null); setTimeout(function () { notice(m, "ok"); }, 600); } }
// ¿Arranca esta pestaña sin la cuenta de sala? Solo la de la laptop, recién traspasada (12 horas) y con lo necesario
function srSinSesion() {
  var ok = SR_LOCAL && !!SR.token && !!srGet("staff") && Date.now() - (srGet("traspaso") || 0) < 12 * 3600e3;
  if (ok && !SR.sinSesion) {
    // Sin la cuenta de sala esta pestaña solo puede trabajar por la laptop (que la sirvió): entra directo, sin esperar a
    // que falle el servidor (al arrancar salen dos pedidos juntos y el segundo no esperaba la revisión del primero)
    SR.sinSesion = true; SR.on = true; SR.causa = srGet("causa") || "";
    srShow(srLaptopTxt());
  }
  return ok;
}
// Lo que la laptop todavía no subió pasa a la pestaña de siempre (que no puede preguntarle a la laptop: es https y ella http):
// mientras tanto allá no se cobran esas cuentas ni se abre otra en esas mesas (la base también lo frena, para todas las tablets).
// Se repite en cada vuelta. Esta pestaña dice cuánto falta y no se cierra hasta «0 pendientes» (auditoría 31/12).
function srDevolverPendientes() {
  if (!SR.token) return;
  srBridge("/api/sinred/pedidos").then(function (j) {
    var lista = (j && j.pedidos) || [], p = lista.slice(0, 500).map(function (e) {
      var o = e.order || {};
      return { uuid: e.uuid, type: e.type, at: e.at, trabada: !!e.trabada, error: String(e.error || "").slice(0, 200), order: { id: o.id, tmp: o.tmp, table_id: o.table_id, label: o.label } };
    });
    if (window.opener) SR_PUB.forEach(function (o) { try { window.opener.postMessage({ tipo: "pendientes", pedidos: p }, o); } catch (e) { /* cerrada */ } });
    if (!SR.volvio) return;
    // (31/12, tarde) Lo que la base rechazó no cuenta como pendiente (no sube solo: no se espera sin fin); se dice aparte
    var trab = lista.filter(function (e) { return e && e.trabada; }).length;
    var n = lista.length - trab + srLibroSinGuardar(), sinEnviar = srHayPend();
    srShow((n ? "<b>Volvió el servidor.</b> La laptop está subiendo lo hecho aquí: <b>" + n + " pendiente" + (n === 1 ? "" : "s") + "</b>. " +
        "No cierres esta pestaña hasta que diga «0 pendientes»; mientras tanto sigue en la pestaña de siempre."
      : "<b>Volvió el servidor y la laptop ya subió todo (0 pendientes).</b> " + (sinEnviar ? "" : "Ya puedes cerrar esta pestaña y seguir en la de siempre.")) +
      (trab ? " <b>La laptop no pudo subir " + trab + (trab === 1 ? " cosa" : " cosas") + ":</b> la base " + (trab === 1 ? "la" : "las") + " rechazó; hay que revisarlo (está guardado en la laptop: no depende de esta pestaña)." : "") +
      (sinEnviar ? " <b>Aquí quedó algo anotado sin enviar:</b> entra a esa mesa y envíalo a cocina desde aquí (sale por la laptop)." : ""));
  }, function () { /* la laptop no contestó: en la próxima vuelta */ });
}
// En la pestaña de siempre: «subiendo» con su número; al llegar a 0 se quita y se recarga el estado
function srAvisoSubiendo() {
  if (SR_LOCAL) return;
  var el = srBanner();
  if (SR.syncing && !SR.on && !SR.traspasado) {
    el.innerHTML = "<b>La laptop está subiendo lo hecho sin internet</b> (" + SR.syncing + " pendiente" + (SR.syncing === 1 ? "" : "s") +
      "). Espera antes de cobrar las cuentas que se atendieron por la laptop.";
    el.classList.remove("hidden"); el.setAttribute("data-subiendo", "1");
  } else if (el.getAttribute("data-subiendo")) {
    el.removeAttribute("data-subiendo");
    if (!document.body.classList.contains("sinred")) { el.innerHTML = ""; el.classList.add("hidden"); }
    if (!SR.syncing && U) refreshState().catch(function () {});
  }
}
function srMesaPorSubir(tableId) {
  return SR.remote.some(function (e) { return e.order && e.order.table_id === tableId && !(e.order.id > 0) && !e.trabada; });   // lo trabado no sube solo: no frena la mesa
}
// El libro de esta pestaña (lo que le dejó a la laptop) queda en la laptop, que lo entrega a la base (auditoría 31/12: antes solo
// volvía por la pestaña de siempre y, si esa se había cerrado o era la app instalada, se quedaba para siempre aquí). Se borra de
// aquí cuando la laptop dice que la base ya lo recibió.
function srLibroLaptop() {
  if (!SR.libro.length || !SR.token || SR.libroVa) return;
  SR.libroVa = true;
  var lote = SR.libro.slice(0, 500);
  srBridge("/api/sinred/libro", { method: "POST", body: JSON.stringify({ device: devName(), items: lote }) }).then(function (j) {
    lote.forEach(function (e) { SR.libroGuardado[e.uuid] = 1; });
    var ids = {}; (j.entregados || []).forEach(function (u) { ids[u] = 1; });
    if (Object.keys(ids).length) { SR.libro = SR.libro.filter(function (e) { return !ids[e.uuid]; }); srSet("libro", SR.libro); }
  }, function () { /* la laptop no contestó (o es un puente viejo: el libro vuelve por la pestaña de siempre) */ }).then(function () { SR.libroVa = false; });
}
function srLibroSinGuardar() { return SR.libro.filter(function (e) { return !SR.libroGuardado[e.uuid]; }).length; }
// Con un puente viejo (sin /api/sinred/libro), el libro vuelve a la pestaña de siempre, que sí puede entregarlo a la base
function srDevolverLibro() {
  if (!SR.libro.length || !window.opener) return;
  SR_PUB.forEach(function (o) { try { window.opener.postMessage({ tipo: "libro", libro: SR.libro.slice(0, 500) }, o); } catch (e) { /* cerrada */ } });
}
if (typeof window.addEventListener === "function") window.addEventListener("message", function (ev) {
  if (!ev.data || !ev.data.tipo) return;
  var deLaptop = !SR_LOCAL && srEsLaptop(ev.origin);
  // En la pestaña de siempre: llega el libro de la pestaña de la laptop
  if (ev.data.tipo === "libro" && deLaptop && Array.isArray(ev.data.libro)) {
    ev.data.libro.forEach(function (e) { if (e && typeof e.uuid === "string") srLibro(e); });
    try { ev.source.postMessage({ tipo: "libro-ok", uuids: ev.data.libro.map(function (e) { return e && e.uuid; }) }, ev.origin); } catch (e) { /* cerrada */ }
    srLibroEntregar();
  }
  // En la pestaña de siempre: lo que la laptop todavía no subió (llega en cada vuelta desde la pestaña de la laptop)
  if (ev.data.tipo === "pendientes" && deLaptop && Array.isArray(ev.data.pedidos)) {
    SR.remote = ev.data.pedidos.filter(function (e) { return e && typeof e.uuid === "string"; }).slice(0, 500);
    SR.syncing = srSubiendo(); SR.pendAt = Date.now();
    srAvisoSubiendo();
  }
  // En la pestaña de la laptop: la de siempre confirma que guardó el libro
  if (ev.data.tipo === "libro-ok" && SR_LOCAL && SR_PUB.indexOf(ev.origin) >= 0 && Array.isArray(ev.data.uuids)) {
    var ids = {}; ev.data.uuids.forEach(function (u) { ids[u] = 1; });
    SR.libro = SR.libro.filter(function (e) { return !ids[e.uuid]; }); srSet("libro", SR.libro);
  }
});
