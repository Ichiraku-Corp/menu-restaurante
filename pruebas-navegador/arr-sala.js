// Arreglos de sala, cocina y sin internet (auditoría del 25/11): la cola del puente, los envíos sin internet, el PIN y la tablet.
// Uso: node pruebas-navegador/arr-sala.js   (puertos 8922 y 8932; la parte de la tablet necesita Playwright y Chromium)
//      ARR_SOLO=puente|cuentas|navegador corre solo una parte; ARR_DEBUG=1 muestra dónde falló cada caso de la tablet.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), net = require("net"), http = require("http"), vm = require("vm");
const ROOT = path.join(__dirname, "..");
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- 1) Puente: cola de impresión y delivery sin internet
// (14/12, B2) «Mesas» con platos sin enviar pregunta qué hacer: estas pruebas los siguen guardando sin enviar, como antes
async function atras(pg) {
  await pg.click("#back");
  if (await pg.isVisible('#askDlg[open] [data-askv="guardar"]').catch(() => false)) await pg.click('#askBtns [data-askv="guardar"]');
}
async function puente() {
  // Impresoras falsas: la de cocina se puede apagar y volver a encender en el mismo puerto; la de caja está apagada (puerto 1)
  const impreso = [];
  let cocina = null, cocinaPort = 0;
  const encender = () => new Promise((r) => {
    cocina = net.createServer((s) => { const ch = []; s.on("data", (d) => ch.push(d)); s.on("end", () => impreso.push(Buffer.concat(ch).toString("latin1"))); });
    cocina.listen(cocinaPort, "127.0.0.1", () => { cocinaPort = cocina.address().port; r(); });
  });
  const apagar = () => new Promise((r) => cocina.close(() => r()));
  await encender();
  // Supabase falso: la cola como la de pos.sql (cada impresora con su fila; cocina nunca se da por perdida)
  const jobs = []; let doneCalls = 0, pierdeDone = 0;
  const add = (printer, body) => { const j = { id: jobs.length + 1, printer, body, status: "pendiente", attempts: 0, error: "" }; jobs.push(j); return j; };
  const supa = http.createServer((req, res) => {
    let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
      const send = (code, obj) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(obj === undefined ? "" : JSON.stringify(obj)); };
      if (req.url.startsWith("/auth/v1/token")) return send(200, { access_token: "t", refresh_token: "r", expires_in: 3600 });
      const m = /^\/rest\/v1\/rpc\/(\w+)/.exec(req.url), a = b ? JSON.parse(b) : {};
      if (!m) return send(404, {});
      if (m[1] === "pos_print_next") {
        const n = {}; return send(200, jobs.filter((j) => j.status === "pendiente" || (j.status === "error" && (j.printer === "cocina" || j.attempts < 20)))
          .filter((j) => (n[j.printer] = (n[j.printer] || 0) + 1) <= (a.p_limit || 10)));
      }
      if (m[1] === "pos_print_done") {
        doneCalls++;
        const j = jobs.find((x) => x.id === a.p_id); j.status = a.p_ok ? "impreso" : "error"; j.attempts++; j.error = a.p_error || "";
        if (pierdeDone > 0) { pierdeDone--; res.destroy(); return; }   // Supabase lo anotó, pero la respuesta se perdió
        return send(200, null);
      }
      return send(200, null);
    });
  });
  await new Promise((r) => supa.listen(8932, "127.0.0.1", r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "arr-sala-puente-"));
  fs.copyFileSync(path.join(ROOT, "puente", "puente.js"), path.join(dir, "puente.js"));
  fs.copyFileSync(path.join(ROOT, "puente", "logo.pbm"), path.join(dir, "logo.pbm"));
  fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify({ supabase_url: "http://127.0.0.1:8932", anon_key: "x", email: "x", password: "x", sentry: false,
    printers: { cocina: { ip: "127.0.0.1", port: cocinaPort }, caja: { ip: "127.0.0.1", port: 1 } } }));
  fs.writeFileSync(path.join(dir, "llave-red-local.txt"), "llave-prueba");
  process.env.PUENTE_CONFIG = path.join(dir, "config.json"); process.env.PUENTE_SIN_SENTRY = "1";
  const P = require(path.join(dir, "puente.js"));
  const comandas = () => impreso.map((t) => (/COMANDA-\d+/.exec(t) || [""])[0]).filter(Boolean);
  try {
    // u9: con la impresora de caja apagada, las comandas de cocina que vienen detrás salen en la misma vuelta
    add("cocina", "^Feria 1\n=\n^1 Ramen COMANDA-1"); add("caja", "^ORDEN #1\n^Feria 1"); add("cocina", "^Feria 2\n=\n^2 Gyozas COMANDA-2");
    add("caja", "^ORDEN #2\n^Feria 2"); add("cocina", "^Tokio 3\n=\n^1 Sushi COMANDA-3");
    await P.tick(); await espera(50);
    ok(JSON.stringify(comandas()) === '["COMANDA-1","COMANDA-2","COMANDA-3"]', "con la impresora de caja apagada, las tres comandas de cocina salen en la primera vuelta (antes la 2 y la 3 esperaban 20 intentos)");
    ok(jobs[1].status === "error" && jobs[1].attempts === 1 && jobs[3].attempts === 0 && /^Caja: /.test(jobs[1].error),
      "de la impresora que falla solo se intenta un ticket por vuelta (los demás esperan en orden) y el error dice cuál impresora es");
    await P.tick(); await espera(50);
    ok(jobs[1].attempts === 2 && jobs[3].attempts === 0 && comandas().length === 3, "en la vuelta siguiente se reintenta en orden, sin repetir comandas");
    jobs[1].status = jobs[3].status = "impreso";
    // u9: la impresora de cocina apagada mucho rato (25 vueltas): las comandas no se pierden y salen al volver, en orden
    await apagar();
    add("cocina", "^Feria 4\n=\n^1 Ramen COMANDA-4"); add("cocina", "^Feria 5\n=\n^1 Ramen COMANDA-5");
    for (let v = 1; v <= 25; v++) await P.tick();
    ok(jobs[5].status === "error" && jobs[5].attempts === 25 && jobs[6].attempts === 0, "con la cocina apagada se reintenta la primera comanda y la segunda espera detrás");
    await encender();
    await P.tick(); await espera(50);
    ok(JSON.stringify(comandas().slice(3)) === '["COMANDA-4","COMANDA-5"]' && jobs[5].status === "impreso" && jobs[6].status === "impreso",
      "al volver la impresora salen las comandas que esperaban (ninguna se descartó)");
    // i6: si se pierde la confirmación después de imprimir, la comanda no sale dos veces: solo se reintenta la confirmación
    const j8 = add("cocina", "^Edo 1\n=\n^1 Ramen COMANDA-8");
    pierdeDone = 1; await P.tick(); await espera(50);
    ok(comandas().filter((c) => c === "COMANDA-8").length === 1, "la comanda sale aunque la confirmación se pierda");
    j8.status = "pendiente";   // Supabase no se enteró: el trabajo vuelve en la próxima vuelta
    await P.tick(); await P.tick(); await espera(50);
    ok(comandas().filter((c) => c === "COMANDA-8").length === 1 && j8.status === "impreso", "y en la vuelta siguiente solo se confirma: no se imprime otra vez");
    ok(fs.readFileSync(path.join(dir, "impresos.txt"), "utf8").split("\n").some((l) => l.split(" ")[0] === String(j8.id)), "el puente recuerda en un archivo lo que ya imprimió");
    // u12: un delivery sin internet guarda lo que cobra el delivery y el canal, y las tablets lo ven en la lista
    const api = http.createServer((req, res) => P.srApi(req, res, req.url));
    await new Promise((r) => api.listen(0, "127.0.0.1", r));
    const call = (p, o = {}) => fetch("http://127.0.0.1:" + api.address().port + p, Object.assign({ headers: { "x-sinred": "llave-prueba", "Content-Type": "application/json" } }, o)).then((r) => r.json());
    const env = { uuid: "srArrDeliv001", device: "Caja", emp: 2, emp_name: "Sol", pin: "2222", added: false,
      order: { tmp: "sr-777001", kind: "delivery", table_id: null, label: "Yummy: Ana", phone: "0414", address: "Centro", delivery_fee: 3, channel: "yummy" },
      items: [{ dish_id: 4, name: "Gyozas", qty: 2, unit_price: 5 }] };
    await call("/api/sinred/enviar", { method: "POST", body: JSON.stringify(env) });
    const guardado = JSON.parse(fs.readFileSync(path.join(dir, "sin-internet.jsonl"), "utf8").trim().split("\n")[0]);
    ok(guardado.order.delivery_fee === 3 && guardado.order.channel === "yummy", "la laptop guarda lo que cobra el delivery y el canal para subirlos con el pedido");
    const lista = (await call("/api/sinred/pedidos")).pedidos;
    ok(lista[0].order.delivery_fee === 3 && lista[0].order.channel === "yummy", "y los devuelve en la lista de pedidos (las demás tablets cobran el delivery)");
    await call("/api/sinred/enviar", { method: "POST", body: JSON.stringify(Object.assign({}, env, { uuid: "srArrDeliv002", order: Object.assign({}, env.order, { delivery_fee: 500 }) })) });
    ok(JSON.parse(fs.readFileSync(path.join(dir, "sin-internet.jsonl"), "utf8").trim().split("\n")[1]).order.delivery_fee === 100, "el costo del delivery queda entre 0 y 100");
    api.close();
  } catch (e) { fallos++; console.log("FALLÓ: " + (e.stack || e.message)); }
  supa.close(); cocina.close();
  fs.rmSync(dir, { recursive: true, force: true });
}

// ---------------------------------------------------------------- 2) pos-sinred.js en una máquina virtual (sin navegador)
const SRC = fs.readFileSync(path.join(ROOT, "pos-sinred.js"), "utf8");
// Una tablet con lo que tenía guardado. red.supa(nombre, args) responde por Supabase; red.laptop(url, cuerpo) por la laptop
// (un Error = la respuesta no llega)
function tablet(guardado, red) {
  const store = {}, llamadas = [], avisos = [];
  Object.keys(guardado || {}).forEach((k) => { store["sr-" + k] = JSON.stringify(guardado[k]); });
  red = Object.assign({ supa: () => ({ data: null, error: null }), laptop: () => ({ ok: true }) }, red || {});
  const ctx = {
    console, Promise, JSON, Math, Date, Object, Array, String, Number, Error,
    location: { port: "8080", hostname: "192.168.0.10" },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    crypto: { getRandomValues: (a) => a }, setInterval: () => 0, setTimeout: () => 0,
    document: { body: { classList: { contains: () => false, toggle() {} }, insertBefore() {} }, createElement: () => ({ classList: { toggle() {} }, setAttribute() {} }) },
    $: () => null, esc: (s) => s, toast: () => {}, notice: (m) => avisos.push(m), refreshState: () => Promise.resolve(), goTables() {}, loadOrder() {},
    tableById: (id) => ({ area: "Feria", number: id }), devName: () => "Caja", minfo: (k) => [k, k, ["efectivo_usd", "zelle", "binance", "paypal"].includes(k) ? "REF" : "BS"],
    ref: (n) => "Ref " + n.toFixed(2), chgTxt: () => "", priceOf: (d) => d.price, num: (x) => Number(x) || 0, fail() {}, drawMenu() {}, cartItems: () => [],
    errMsg: (e) => (e && e.message) || String(e), fmtQ: (n) => String(n),
    MENU: { dishes: [{ id: 7, name: "Ramen", price: 10 }, { id: 4, name: "Gyozas", price: 5 }] }, cur: { cart: [] },
    sb: { rpc: (n, a) => Promise.resolve(red.supa(n, a)), from: () => ({}) },
    fetch: (url, o) => {
      const body = o && o.body ? JSON.parse(o.body) : null; llamadas.push({ url, body });
      return Promise.resolve(red.laptop(url, body)).then((r) => (r instanceof Error ? Promise.reject(r) : { ok: r.ok !== false, json: () => Promise.resolve(r) }));
    },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext("var U = { id: 1, name: 'Mei', pin: '1111', charge: true }; var ST = JSON.parse(localStorage.getItem('sr-st') || 'null');" +
    "function q(p) { return p.then(function (r) { if (r.error) throw r.error; return r.data; }); }" +
    "function rpc(n, a) { return q(sb.rpc(n, Object.assign({ p_emp: U.id, p_pin: U.pin }, a || {}))); }", ctx);
  vm.runInContext(SRC, ctx);
  return { run: (code) => vm.runInContext(code, ctx), llamadas, store, avisos, red };
}
const enviados = (t) => t.llamadas.filter((x) => /enviar$/.test(x.url)).map((x) => x.body);
const lista = (orders) => ({ rate: 100, service_pct: 10, session: { id: 1 }, tables: [{ id: 42, area: "Feria", number: 42 }], _saved: 1, orders: orders || [] });
async function cuentas() {
  try {
    // u10: sin internet, la laptop guarda la tanda pero la respuesta no llega; al reintentar va con el mismo número
    let laptop = [], pierde = 1;
    let t = tablet({ st: lista() }, { laptop: (url, b) => { if (/enviar$/.test(url)) { if (!laptop.some((x) => x.uuid === b.uuid)) laptop.push(b); if (pierde-- > 0) return new Error("Failed to fetch"); } return { ok: true }; } });
    t.run("SR.on = true; SR.token = 't'");
    const mesa = t.run("SRH.pos_open({ p_table: 42 })");
    t.run("SRH.pos_add({ p_order: " + mesa + ", p_items: [{ dish_id: 4, qty: 2 }] })");
    let err = null; try { await t.run("SRH.pos_send({ p_order: " + mesa + " })"); } catch (e) { err = e.message; }
    ok(err && laptop.length === 1, "sin internet, la laptop guardó la tanda pero la tablet no recibió la respuesta");
    const n2 = await t.run("SRH.pos_send({ p_order: " + mesa + " })");
    const e1 = enviados(t);
    ok(n2 === 1 && e1.length === 2 && e1[0].uuid === e1[1].uuid && laptop.length === 1, "al volver a tocar «Enviar» va con el mismo número y la laptop no la repite (2 Gyozas, no 4)");
    ok(!t.run("JSON.stringify(SR.pend)").includes("Gyozas"), "y ya no queda pendiente en la tablet");
    // lo que se anota después de una tanda sin respuesta sale en otra tanda (la primera conserva su número)
    pierde = 1; laptop = [];
    t.run("SRH.pos_add({ p_order: " + mesa + ", p_items: [{ dish_id: 7, qty: 1 }] })");
    try { await t.run("SRH.pos_send({ p_order: " + mesa + " })"); } catch (e) { /* sin respuesta */ }
    t.run("SRH.pos_add({ p_order: " + mesa + ", p_items: [{ dish_id: 4, qty: 1 }] })");
    await t.run("SRH.pos_send({ p_order: " + mesa + " })");
    const e2 = enviados(t).slice(2);
    ok(e2.length === 3 && e2[0].uuid === e2[1].uuid && e2[1].items.length === 1 && e2[1].items[0].name === "Ramen" && e2[2].uuid !== e2[1].uuid && e2[2].items[0].name === "Gyozas"
       && laptop.length === 2, "lo anotado después de una tanda sin respuesta sale en otra: la primera con su mismo número");
    ok(JSON.parse(t.store["sr-orders"]).pend !== undefined, "lo pendiente se guarda en la tablet (sobrevive a una recarga)");

    // u11: con internet, se pierde la respuesta de pos_add (el servidor sí lo anotó) y se cae el internet
    let servidor = [];
    t = tablet({ st: lista([{ id: 42, kind: "mesa", table_id: 42, label: "Feria 42", total: 0, paid: 0, items: 0 }]) },
      { supa: (n, a) => { if (n === "pos_add") { servidor = servidor.concat(a.p_items); return { data: null, error: { message: "TypeError: Failed to fetch" } }; } return { data: null, error: null }; } });
    t.run("SR.token = 't'");
    const r1 = await t.run("sb.rpc('pos_add', { p_emp: 1, p_pin: '1111', p_order: 42, p_items: [{ dish_id: 4, qty: 2, variant: '', option: '', notes: '' }] })");
    ok(t.run("SR.on") && /Se cortó la conexión con el sistema/.test(r1.error && r1.error.message) && !enviados(t).length,
      "si el internet se cae justo al anotar, no se repite solo por la laptop (pudo haber llegado): avisa que se vuelva a tocar");
    ok(servidor.length === 1 && /^sr[0-9a-z]{6,}$/.test(servidor[0].envio || ""), "cada envío al servidor lleva su número");
    await t.run("sb.rpc('pos_add', { p_emp: 1, p_pin: '1111', p_order: 42, p_items: [{ dish_id: 4, qty: 2, variant: '', option: '', notes: '' }] })");
    await t.run("sb.rpc('pos_send', { p_emp: 1, p_pin: '1111', p_order: 42 })");
    const e3 = enviados(t);
    ok(e3.length === 1 && e3[0].uuid === servidor[0].envio && e3[0].order.id === 42, "al volver a tocar sale por la laptop con el mismo número: al subirlo el servidor no lo repite");
    // u11: la mesa se abrió segundos antes del corte (todavía no está en la lista de mesas): se usa la copia guardada de la cuenta
    t = tablet({ st: lista(), ords: { 77: { id: 77, kind: "mesa", table_id: 42, label: "Feria 42", status: "abierta", service_pct: 10, totals: { subtotal: 0, discount: 0, service: 0, delivery: 0, total: 0, paid: 0 }, items: [] } } });
    t.run("SR.on = true; SR.token = 't'");
    t.run("SRH.pos_add({ p_order: 77, p_items: [{ dish_id: 4, qty: 1 }] })");
    err = null; try { await t.run("SRH.pos_send({ p_order: 77 })"); } catch (e) { err = e.message; }
    ok(!err && enviados(t).length === 1 && enviados(t)[0].order.id === 77, "una mesa abierta segundos antes del corte se envía sin error (antes: «Cannot read properties of null»)" + (err ? ": " + err : ""));

    // u12: un delivery abierto sin internet en otra tablet se cobra con el delivery (viene en la lista de la laptop)
    t = tablet({ st: lista() }, { laptop: (url) => (/pedidos$/.test(url) ? { ok: true, pedidos: [{ type: "comanda", uuid: "srOtra0001", at: new Date().toISOString(), emp_name: "Nami",
      order: { tmp: "sr-555", kind: "delivery", label: "Delivery: Ana", delivery_fee: 3, channel: "propio" }, items: [{ dish_id: 7, name: "Ramen", qty: 1, unit_price: 10 }] }] } : { ok: true }) });
    t.run("SR.on = true; SR.token = 't'");
    const st = await t.run("SRH.pos_state()");
    const o = st.orders.find((x) => x.id === -555);
    ok(o && o.total === 13, "otra tablet ve el delivery hecho sin internet con lo que cobra el delivery (Ref 10 + Ref 3)");
    t.run("ST = " + JSON.stringify(st));
    const d = t.run("SRH.pos_order({ p_order: -555 })");
    ok(d.totals.delivery === 3 && d.totals.total === 13, "y lo cobra con el delivery");
    t.run("SRH.pos_open_delivery({ p_name: 'Bea', p_fee: 2, p_channel: 'yummy' })");
    t.run("var _id = Object.keys(SR.tmp)[0]; SRH.pos_add({ p_order: Number(_id), p_items: [{ dish_id: 7, qty: 1 }] })");
    await t.run("SRH.pos_send({ p_order: Number(Object.keys(SR.tmp)[0]) })");
    const e4 = enviados(t).pop();
    ok(e4 && e4.order.channel === "yummy" && e4.order.delivery_fee === 2, "un delivery de Yummy hecho sin internet manda su canal y su costo a la laptop");

    // i3: la copia de los PIN se limpia de quien ya no está o cambió de PIN; sin internet hay tope de intentos
    const ahora = Date.now();
    t = tablet({ st: lista(), pins: { 1: { h: "x", name: "Mei", v: "aaaa1111" }, 2: { h: "y", name: "Nami", v: "bbbb2222" }, 3: { h: "z", name: "Luz", v: "cccc3333" }, 4: { h: "w", name: "Sol" } } },
      { supa: (n) => (n === "pos_staff" ? { data: [{ id: 1, name: "Mei", pin_v: "aaaa1111" }, { id: 2, name: "Nami", pin_v: "dddd4444" }, { id: 4, name: "Sol", pin_v: "eeee5555" }], error: null } : { data: null, error: null }) });
    await t.run("sb.rpc('pos_staff')");
    const pins = JSON.parse(t.store["sr-pins"]);
    ok(pins[1] && !pins[2] && !pins[3] && !pins[4], "la copia de los PIN se borra de quien cambió de PIN, de quien ya no está y de las copias viejas sin versión (queda la de quien sigue igual)");
    t = tablet({ st: lista(), staff: [{ id: 1, name: "Mei" }] }, { supa: (n) => (n === "pos_check_pin" ? { data: { ok: true, name: "Mei", can_charge: true }, error: null }
      : n === "pos_staff" ? { data: [{ id: 1, name: "Mei", pin_v: "ffff6666" }], error: null } : { data: null, error: null }) });
    await t.run("sb.rpc('pos_check_pin', { p_emp: 1, p_pin: '4321' })");
    await espera(20);
    ok(JSON.parse(t.store["sr-pins"])[1].v === "ffff6666", "al entrar con internet la copia queda con la versión del PIN");
    t.run("SR.on = true");
    // Evento del 19/12: como con internet, el PIN correcto entra; solo 10 equivocados SEGUIDOS frenan, y 30 sin dueño
    for (let i = 0; i < 5; i++) t.run("SRH.pos_check_pin({ p_emp: 1, p_pin: '0000' })");
    ok(t.run("SRH.pos_check_pin({ p_emp: 1, p_pin: '4321' })").ok === true, "sin internet, 5 PIN equivocados ya no frenan a quien después escribe el suyo");
    for (let i = 0; i < 10; i++) t.run("SRH.pos_pin_login({ p_pin: '9999' })");
    ok(t.run("SRH.pos_pin_login({ p_pin: '4321' })").ok === true, "con 10 PIN sin dueño todavía entra con solo el PIN");
    for (let i = 0; i < 20; i++) t.run("SRH.pos_pin_login({ p_pin: '9999' })");
    const r30 = t.run("SRH.pos_pin_login({ p_pin: '4321' })");
    ok(r30.ok === false && r30.elegir, "tras 30 PIN sin dueño hay que tocar el nombre");
    for (let i = 0; i < 10; i++) t.run("SRH.pos_check_pin({ p_emp: 1, p_pin: '0000' })");
    ok(/Demasiados intentos/.test(t.run("SRH.pos_check_pin({ p_emp: 1, p_pin: '4321' })").error || ""), "y 10 PIN equivocados seguidos de una persona sí la frenan (aunque luego acierte)");

    // i22: si Supabase responde 503 (no disponible), la tablet sigue por la laptop
    t = tablet({ st: lista() }, { supa: () => ({ data: null, error: { message: "<html>503 Service Unavailable</html>" }, status: 503 }) });
    t.run("SR.token = 't'");
    await t.run("sb.rpc('pos_state')");
    ok(t.run("SR.on") === true, "un 503 de Supabase cuenta como sin conexión: sigue por la laptop");
  } catch (e) { fallos++; console.log("FALLÓ: " + (e.stack || e.message)); }
}

// ---------------------------------------------------------------- 3) La tablet en el navegador
async function navegador() {
  let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("(sin Playwright: se salta la parte del navegador)"); return; }
  const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp" };
  const server = http.createServer((req, res) => {
    const f = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
  });
  await new Promise((r) => server.listen(8922, r));
  const browser = await chromium.launch();
  const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
  // La respuesta de una llamada se puede perder (window.__PIERDE = nombre: el servidor la hace, a la tablet le llega «Failed to fetch»
  // y se cae el internet) o tardar (window.__LENTO = pedido); window.__ENVIOS guarda el número de envío de cada pos_add y pos_enviar
  const PARCHE = `(function(){ var cc = window.supabase.createClient; window.supabase.createClient = function(){ var c = cc.apply(this, arguments), r = c.rpc.bind(c);
    c.rpc = function(n, a){ if (n === "pos_add" || n === "pos_enviar") (window.__ENVIOS = window.__ENVIOS || []).push(a && a.p_items && a.p_items[0] && a.p_items[0].envio);
      if (window.__LENTO && n === "pos_order" && a && a.p_order === window.__LENTO) { window.__LENTO = null; return new Promise(function(ok){ setTimeout(ok, 1500); }).then(function(){ return r(n, a); }); }
      if (window.__PIERDE === n) { window.__PIERDE = null; return r(n, a).then(function(res){ window.__OFFLINE = true; return { data: null, error: { message: "TypeError: Failed to fetch" } }; }); } return r(n, a); };
    return c; }; })();`;
  async function abrir() {
    const ctx = await browser.newContext({ viewport: { width: 962, height: 601 } });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errores = [], bridge = { entradas: [], fallaEnviar: 0, pierdeEnviar: 0 };
    page.on("pageerror", (e) => errores.push(e.message));
    page.on("dialog", (d) => d.accept().catch(() => {}));
    await page.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
      body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8") + PARCHE }));
    await page.route("**/api/sinred/**", async (r) => {
      const u = new URL(r.request().url());
      if (r.request().headers()["x-sinred"] !== "llave-de-prueba") return r.fulfill({ status: 403, contentType: "application/json", body: '{"ok":false,"error":"sin llave"}' });
      if (u.pathname.endsWith("/estado")) return r.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true, online: false, pendientes: bridge.entradas.length }) });
      if (u.pathname.endsWith("/enviar")) {
        const b = JSON.parse(r.request().postData());
        if (bridge.fallaEnviar > 0) { bridge.fallaEnviar--; return r.fulfill({ status: 500, contentType: "application/json", body: '{"ok":false,"error":"La laptop no respondió"}' }); }
        const rep = bridge.entradas.some((x) => x.uuid === b.uuid);
        if (!rep) bridge.entradas.push(b);
        if (bridge.pierdeEnviar > 0) { bridge.pierdeEnviar--; return r.abort("failed"); }
        return r.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true, impreso: true, repetido: rep }) });
      }
      if (u.pathname.endsWith("/pedidos")) return r.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true,
        pedidos: bridge.entradas.map((x) => ({ type: "comanda", uuid: x.uuid, at: new Date().toISOString(), emp_name: x.emp_name, order: x.order, items: x.items })) }) });
      r.fulfill({ status: 404, body: "{}" });
    });
    const S = (fn, arg) => page.evaluate(fn, arg);
    const pin = async (code) => { for (const k of code) await page.click(`#pad [data-k="${k}"]`); };
    const entrar = async (code) => { await pin(code); await page.waitForSelector("#tablesView:not(.hidden)", { timeout: 8000 }); await page.waitForTimeout(400); if (await page.isVisible("#annDlg")) await page.keyboard.press("Escape"); };
    const mesa = async (n, area) => {
      await page.click(`#areas [data-area="${area || "Feria"}"]`);
      // Feria (12/12): al abrir una mesa libre con internet se piden teléfono y nombre del cliente
      const pide = await page.evaluate((a) => { const tb = ST.tables.find((x) => x.area === a.area && x.number === a.n);
        return a.area === "Feria" && !!tb && !ST.orders.some((o) => o.table_id === tb.id) && !SR.on; }, { n: Number(n), area: area || "Feria" });
      await page.click(`#areaBody [data-table] .num:text-is("${n}")`); await page.waitForSelector("#orderView:not(.hidden)"); await page.waitForTimeout(300);
      if (pide && await page.waitForSelector("#cliDlg[open]", { timeout: 3000 }).catch(() => null)) {
        await page.fill("#cQ", "04140001122"); await page.waitForSelector("#cName:visible, #cFicha:visible");
        if (await page.isVisible("#cName")) await page.fill("#cName", "Cliente Feria");
        await page.click("#cOk"); await page.waitForSelector("#cliDlg:not([open])", { timeout: 3000 }).catch(() => null); await page.waitForTimeout(150);
      } };
    const plato = async (cat, nombre) => { await page.click(`#cats button:has-text("${cat}")`); await page.click(`#dishes button:has-text("${nombre}")`); };
    // Se cae el internet: la tablet se da cuenta con la próxima consulta del mapa (cada 5 s) y sigue por la laptop
    const sinInternet = async () => {
      await page.evaluate(() => { window.__OFFLINE = true; });
      for (let i = 0; i < 80 && !(await page.evaluate(() => SR.on)); i++) await page.waitForTimeout(100);
    };
    await page.goto("http://localhost:8922/pos.html");
    await page.fill("#devEmail", "tablet@ejemplo.test"); await page.fill("#devPass", "x"); await page.click("#device button");
    return { ctx, page, errores, bridge, S, pin, entrar, mesa, plato, sinInternet };
  }
  const lineas = (t) => t.S(() => document.getElementById("lines").innerText.replace(/\s+/g, " "));
  // Cada caso por su cuenta: si uno falla, los demás igual se prueban
  const casos = [];
  // u10 en la tablet: sin internet, la respuesta de la laptop se pierde y la mesera vuelve a tocar «Enviar»
  casos.push(async (pon) => {
    const t = await abrir();
    pon(t);
    await t.entrar("1111");
    await t.sinInternet();
    await t.mesa(6); await t.plato("Entradas", "Gyozas"); await t.plato("Entradas", "Gyozas");
    t.bridge.pierdeEnviar = 1;
    await t.page.click("#send"); await t.page.waitForTimeout(800);
    await t.page.click("[data-nok]").catch(() => {});
    await t.page.click("#send"); await t.page.waitForTimeout(800);
    ok(t.bridge.entradas.length === 1 && t.bridge.entradas[0].items.reduce((s, i) => s + i.qty, 0) === 2,
      "sin internet, si se pierde la respuesta de la laptop y se vuelve a tocar «Enviar», la laptop no la repite (2 Gyozas, no 4)");
    ok(!/sin enviar/.test(await lineas(t)), "y la cuenta ya no la muestra «sin enviar»");
    ok(!t.errores.length, "sin errores de JavaScript" + (t.errores.length ? ": " + t.errores.join(" | ") : ""));
  });
  // u11 en la tablet: con internet se pierde la respuesta del envío (pos_enviar: anota y envía en un paso, auditoría 30/11 S3)
  // y se cae el internet (mesa abierta hace un instante)
  casos.push(async (pon) => {
    const t = await abrir();
    pon(t);
    await t.entrar("1111");
    await t.mesa(7); await t.plato("Entradas", "Gyozas"); await t.plato("Entradas", "Gyozas");
    await t.S(() => { window.__PIERDE = "pos_enviar"; });
    await t.page.click("#send"); await t.page.waitForTimeout(1200);
    const srv = await t.S(() => window.__S.items.filter((i) => i.order_id === cur.order).map((i) => i.name + " x" + i.qty + " " + i.status));
    ok(srv.length === 1 && t.bridge.entradas.length === 0 && /Se cortó la conexión con el sistema/.test(await t.S(() => (document.getElementById("notice") || {}).textContent || "")),
      "si se cae el internet justo al enviar, no se repite solo por la laptop (el servidor ya lo tenía): avisa que se vuelva a tocar");
    await t.page.click("[data-nok]").catch(() => {});
    await t.page.click("#send"); await t.page.waitForTimeout(1000);
    const envios = await t.S(() => window.__ENVIOS);
    ok(t.bridge.entradas.length === 1 && t.bridge.entradas[0].uuid === envios[0] && t.bridge.entradas[0].order.id > 0,
      "al volver a tocar sale por la laptop con el número del envío que recibió el servidor (al subirlo no se duplica)");
    ok(!t.errores.length, "una mesa abierta un instante antes del corte se envía sin errores" + (t.errores.length ? ": " + t.errores.join(" | ") : ""));
  });
  // i5: «Salir» (y el bloqueo a los 10 min) con platos anotados sin enviar: quedan en la mesa
  casos.push(async (pon) => {
    const t = await abrir();
    pon(t);
    await t.entrar("1111");
    await t.mesa(8); await t.plato("Entradas", "Gyozas"); await t.plato("Entradas", "Gyozas");
    await t.page.click("#btnUser"); await t.page.waitForTimeout(500);
    const pend8 = await t.S(() => window.__S.items.filter((i) => i.status === "pendiente").length);
    ok(pend8 === 1 && /quedó guardado en la mesa/.test(await t.S(() => (document.getElementById("notice") || {}).textContent || "")),
      "«Salir» con platos sin enviar los deja en la mesa como «sin enviar», con un aviso");
    await t.page.click("[data-nok]").catch(() => {});
    await t.entrar("1111"); await t.mesa(8);
    ok(/Gyozas/.test(await lineas(t)) && /sin enviar/.test(await lineas(t)), "al volver a la mesa están ahí para enviarlos");
    await t.plato("Entradas", "Imo mochi");
    await t.S(() => { salir(true); }); await t.page.waitForTimeout(500);   // lo que hace el bloqueo a los 10 min
    ok(await t.S(() => window.__S.items.some((i) => i.name === "Imo mochi" && i.status === "pendiente")) && await t.page.isVisible("#pin"),
      "el bloqueo por inactividad también los guarda en la mesa");
  });
  // i4: sin internet, lo que no llegó a la laptop no se borra al volver el internet: pasa a la mesa
  casos.push(async (pon) => {
    const t = await abrir();
    pon(t);
    await t.entrar("1111");
    await t.sinInternet();
    await t.mesa(9); await t.plato("Entradas", "Gyozas");
    t.bridge.fallaEnviar = 1;
    await t.page.click("#send"); await t.page.waitForTimeout(800);
    await t.page.click("[data-nok]").catch(() => {});
    ok(/sin enviar/.test(await lineas(t)) && JSON.parse(await t.S(() => localStorage.getItem("sr-orders"))).pend, "lo que la laptop no recibió queda pendiente y guardado en la tablet");
    await atras(t.page); await t.page.waitForTimeout(300);
    await t.mesa(10); await t.plato("Entradas", "Imo mochi");
    await t.page.click("#btnUser"); await t.page.waitForTimeout(400);   // «Salir» sin internet: queda guardado en la tablet
    await t.page.click("[data-nok]").catch(() => {});
    await t.page.reload();   // y se recarga la página
    await t.page.waitForSelector("#device:not(.hidden), #pin:not(.hidden)", { timeout: 8000 });
    if (await t.page.isVisible("#device")) { await t.page.fill("#devEmail", "tablet@ejemplo.test"); await t.page.fill("#devPass", "x"); await t.page.click("#device button"); }
    await t.page.waitForSelector("#pin:not(.hidden)", { timeout: 8000 });
    await t.S(() => { window.__OFFLINE = true; });
    await t.entrar("1111");
    await t.S(() => { window.__OFFLINE = false; });   // vuelve el internet
    // (31/12) para volver hacen falta dos respuestas rápidas seguidas (una cada 8 s): hasta unos 16 s
    for (let i = 0; i < 300 && await t.S(() => SR.on); i++) await t.page.waitForTimeout(100);
    await t.page.waitForTimeout(3000);
    const tanda = t.bridge.entradas.find((x) => x.items.some((i) => i.name === "Gyozas"));
    const enMesa10 = await t.S(() => {
      var tb = ST.tables.find(function (x) { return x.area === "Feria" && x.number === 10; }), o = tb && window.__S.orders.find(function (x) { return x.status === "abierta" && x.table_id === tb.id; });
      return o ? window.__S.items.filter(function (i) { return i.order_id === o.id; }).map(function (i) { return i.name + " " + i.status; }) : [];
    });
    ok(tanda && t.bridge.entradas.length === 1, "al volver el internet, la comanda que la laptop no había recibido se manda (una vez) y sale en cocina");
    ok(JSON.stringify(enMesa10) === '["Imo mochi pendiente"]', "lo anotado sin internet que no llegó a la laptop pasa a su mesa como «sin enviar» (aunque se haya recargado la página)");
    ok(/Volvió el internet/.test(await t.S(() => (document.getElementById("notice") || {}).textContent || "")), "con un aviso");
    ok(await t.S(() => !Object.keys(SR.pend).length), "y ya no queda nada pendiente en la tablet");
  });
  // i21: la respuesta lenta de la mesa anterior no aparece en la mesa nueva
  casos.push(async (pon) => {
    const t = await abrir();
    pon(t);
    await t.entrar("1111");
    await t.mesa(3); await t.plato("Entradas", "Gyozas"); await t.page.click("#send"); await t.page.waitForTimeout(500);
    const A = await t.S(() => cur.order);
    await t.S((a) => { window.__LENTO = a; loadOrder(); }, A);
    await atras(t.page); await t.page.waitForTimeout(150);
    await t.mesa(5);
    await t.page.waitForTimeout(2000);
    ok(await t.S(() => cur.data && cur.data.id === cur.order) && /Feria 5/.test(await t.S(() => document.getElementById("orderTitle").textContent)) && !/Gyozas/.test(await lineas(t)),
      "una respuesta lenta de la mesa anterior no se muestra en la mesa nueva");
  });
  // i2: PIN cambiado mientras la tablet sigue dentro: la primera llamada automática que da «PIN incorrecto» la bloquea
  casos.push(async (pon) => {
    const t = await abrir();
    pon(t);
    await t.entrar("1111");
    await t.mesa(11);
    await t.S(() => { window.__S.staff[0].pin = "7777"; attBeat(); }); await t.page.waitForTimeout(500);
    ok(await t.page.isVisible("#pin") && await t.S(() => U === null), "mesa ocupada (cada 8 s): con el PIN viejo la tablet se bloquea sola");
    await t.page.click("[data-nok]").catch(() => {});
    await t.entrar("2222");
    await t.S(() => { window.__S.staff[1].pin = "6666"; loadMeta(); }); await t.page.waitForTimeout(500);
    ok(await t.page.isVisible("#pin") && await t.S(() => U === null), "meta del día (cada minuto): también");
    await t.page.click("[data-nok]").catch(() => {});
    await t.entrar("7777");
    await t.S(() => { window.__R.mis_estado = function (a) { var e = window.__S.staff.find(function (x) { return x.id === a.p_emp; }); if (!e || e.pin !== a.p_pin) throw { message: "PIN incorrecto. Vuelve a entrar." }; return { juega: false }; };
      window.__S.staff[0].pin = "5555"; shibuPoll(false); });
    await t.page.waitForTimeout(500);
    ok(await t.page.isVisible("#pin") && await t.S(() => U === null), "Shibu (cada 30 s): también");
  });
  // e7: al enviar una comanda con ramen y sin postre, un recordatorio corto
  casos.push(async (pon) => {
    const t = await abrir();
    pon(t);
    await t.entrar("1111");
    await t.mesa(12); await t.plato("Ramen", "Hokage");
    await t.page.click("#send"); await t.page.waitForTimeout(300);
    ok(/¿Le ofreciste postre\? 🍮/.test(await t.page.textContent("#toast")), "comanda con ramen y sin postre: «¿Le ofreciste postre? 🍮»");
    ok(!(await t.page.isVisible("dialog[open]")), "sin ventanas ni toques extra");
    await t.page.waitForTimeout(2500);
    await t.plato("Ramen", "Hokage"); await t.plato("Postres", "Taiyaki");
    await t.page.click("#send"); await t.page.waitForTimeout(300);
    ok(!/postre/.test(await t.page.textContent("#toast")), "si la comanda lleva postre, no se recuerda");
    await t.page.waitForTimeout(2500);
    await atras(t.page); await t.page.waitForTimeout(300);
    await t.mesa(13); await t.plato("Entradas", "Gyozas");
    await t.page.click("#send"); await t.page.waitForTimeout(300);
    ok(!/postre/.test(await t.page.textContent("#toast")), "ni si no lleva ramen");
  });
  // u9: el aviso de la impresora en la tablet
  casos.push(async (pon) => {
    const t = await abrir();
    pon(t);
    await t.S(() => { var f = window.__R.pos_state; window.__R.pos_state = function (a) { var s = f(a); s.printer_error = 1; s.printer_error_msg = "Cocina: La impresora 192.168.0.50 no responde"; return s; }; });
    await t.entrar("1111");
    ok(/Cocina: La impresora 192\.168\.0\.50 no responde/.test(await t.page.textContent("#banners")) && /salen solas/.test(await t.page.textContent("#banners")),
      "si una impresora falla, las tablets avisan cuál y que las comandas esperan y salen solas");
    await t.S(() => { window.__R.pos_print_retry = function (a) { window.__retry = a; return 2; }; });
    await t.page.click("#prnRetry"); await t.page.waitForTimeout(300);
    ok(await t.S(() => !!window.__retry && window.__retry.p_emp === 1) && /Se vuelve a imprimir lo que no salió \(2\)/.test(await t.page.textContent("#toast")),
      "y con «Reimprimir lo que no salió» vuelve a la cola lo que no se imprimió");
  });
  for (const caso of casos) {
    let t = null;
    try { await caso((x) => { t = x; }); }
    catch (err) { fallos++; console.log("FALLÓ: " + err.message.split("\n")[0] + (process.env.ARR_DEBUG ? "\n" + err.stack : "")); }
    if (t) await t.ctx.close().catch(() => {});
  }
  await browser.close(); server.close();
}

(async () => {
  const solo = process.env.ARR_SOLO || "";   // p. ej. ARR_SOLO=navegador para correr solo una parte
  if (!solo || solo === "puente") await puente();
  if (!solo || solo === "cuentas") await cuentas();
  if (!solo || solo === "navegador") await navegador();
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE LOS ARREGLOS DE SALA PASARON");
  process.exit(0);
})();
