// Arreglos de sala y cocina (auditoría del 30/11): S1 a S10, S12, S14 y S15 en la tablet, la cocina y la laptop; y S16 (14/12):
// si la base no responde al enviar a cocina, lo anotado se queda, se reenvía solo y el aviso va en castellano.
// Uso: node pruebas-navegador/aud-sala.js   (puertos 8962 y 8972; la parte del navegador necesita Playwright y Chromium)
//      AUD_SOLO=puente|cuentas|navegador corre una parte; AUD_CASOS=S1,S3 solo esos casos del navegador; AUD_DEBUG=1 muestra dónde falló.
//      AUD_ROOT=<carpeta> corre las mismas pruebas contra otra copia del sistema (para ver que antes fallaban).
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), net = require("net"), http = require("http"), vm = require("vm");
const ROOT = process.env.AUD_ROOT ? path.resolve(process.env.AUD_ROOT) : path.join(__dirname, "..");
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- 1) La laptop: comandas y recibos sin internet
// (14/12, B2) «Mesas» con platos sin enviar pregunta qué hacer: estas pruebas los siguen guardando sin enviar, como antes
async function atras(pg) {
  await pg.click("#back");
  if (await pg.isVisible('#askDlg[open] [data-askv="guardar"]').catch(() => false)) await pg.click('#askBtns [data-askv="guardar"]');
}
async function puente() {
  const impreso = [];
  const printer = net.createServer((s) => { const ch = []; s.on("data", (d) => ch.push(d)); s.on("end", () => impreso.push(Buffer.concat(ch).toString("latin1"))); });
  await new Promise((r) => printer.listen(0, "127.0.0.1", r));
  // Supabase de mentira para la laptop (S3): en la cola hay una comanda que ya salió por la laptop sin internet, hasta que se sube
  const supa = { llamadas: [], subido: false };
  const nube = http.createServer((req, res) => {
    req.resume(); req.on("end", () => {
      res.writeHead(200, { "Content-Type": "application/json" });
      if (req.url.startsWith("/auth/v1/token")) return res.end(JSON.stringify({ access_token: "t", refresh_token: "r", expires_in: 3600 }));
      const n = (req.url.match(/\/rpc\/([a-z_]+)/) || [])[1] || req.url; supa.llamadas.push(n);
      if (n === "pos_offline_sync") supa.subido = true;
      res.end(n === "pos_print_next" ? JSON.stringify(supa.subido ? [] : [{ id: 77, printer: "cocina", body: "^Feria 4\nCOMANDA DE LA COLA" }]) : "{}");
    });
  });
  await new Promise((r) => nube.listen(0, "127.0.0.1", r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aud-sala-puente-"));
  fs.copyFileSync(path.join(ROOT, "puente", "puente.js"), path.join(dir, "puente.js"));
  fs.copyFileSync(path.join(ROOT, "puente", "logo.pbm"), path.join(dir, "logo.pbm"));
  fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify({ supabase_url: "http://127.0.0.1:" + nube.address().port, anon_key: "x", email: "x", password: "x", sentry: false,
    printers: { cocina: { ip: "127.0.0.1", port: printer.address().port }, caja: { ip: "127.0.0.1", port: printer.address().port } } }));
  fs.writeFileSync(path.join(dir, "llave-red-local.txt"), "llave-prueba");
  process.env.PUENTE_CONFIG = path.join(dir, "config.json"); process.env.PUENTE_SIN_SENTRY = "1";
  const P = require(path.join(dir, "puente.js"));
  const api = http.createServer((req, res) => P.srApi(req, res, req.url));
  await new Promise((r) => api.listen(0, "127.0.0.1", r));
  const call = (p, o = {}) => fetch("http://127.0.0.1:" + api.address().port + p, Object.assign({ headers: { "x-sinred": "llave-prueba", "Content-Type": "application/json" } }, o)).then((r) => r.json());
  try {
    // S6: un ramen con huevo y pollo, y otro con pollo; después, un huevo más para el primer ramen (salió en la comanda de antes)
    const c1 = { uuid: "srAudExtras01", device: "Tablet", emp: 1, emp_name: "Mei", pin: "1111", added: false,
      order: { tmp: "sr-445566", kind: "mesa", table_id: 7, label: "Feria 4" },
      items: [{ dish_id: 10, name: "Teuchi", variant: "Gr", qty: 1, unit_price: 15 }, { dish_id: 702, name: "Extra huevo", qty: 1, unit_price: 1, extra_de: 0 },
        { dish_id: 11, name: "Kakashi", variant: "Peq", qty: 1, unit_price: 10 }, { dish_id: 701, name: "Extra pollo", qty: 1, unit_price: 4, extra_de: 2 },
        { dish_id: 701, name: "Extra pollo", qty: 1, unit_price: 4, extra_de: 0 }] };
    await call("/api/sinred/enviar", { method: "POST", body: JSON.stringify(c1) });
    await espera(300);
    const limpio = (x) => x.replace(/\x1b[!a]./g, "");   // sin las órdenes de letra grande y centrado de la impresora
    const com1 = limpio(impreso.find((t) => t.includes("Feria 4") && t.includes("SIN INTERNET")) || "");
    ok(/1 Teuchi Gr\n  \+ Extra huevo\n  \+ Extra pollo\n/.test(com1) && /1 Kakashi Peq\n  \+ Extra pollo\n/.test(com1) && !/\n1 Extra/.test(com1),
      "S6: sin internet, la comanda de la laptop pone cada extra debajo de su plato («  + Extra huevo»), como con internet (antes: «1 Extra huevo» suelto)");
    const g1 = JSON.parse(fs.readFileSync(path.join(dir, "sin-internet.jsonl"), "utf8").trim().split("\n")[0]);
    ok(g1.items[1].extra_de === 0 && g1.items[3].extra_de === 2 && g1.items[4].extra_de === 0, "S6: la laptop guarda de qué plato es cada extra, para subirlo así");
    const c2 = { uuid: "srAudExtras02", device: "Tablet", emp: 1, emp_name: "Mei", pin: "1111", added: true, order: c1.order,
      items: [{ dish_id: 702, name: "Extra huevo", qty: 1, unit_price: 1, extra_de_envio: "srAudExtras01", extra_de_pos: 0, para: "1 Teuchi Gr" },
        { dish_id: 702, name: "Extra huevo", qty: 1, unit_price: 1, extra_de: 7, extra_de_item: -3, extra_de_envio: "x", extra_de_pos: 1, item_id: "9" }] };
    impreso.length = 0;
    await call("/api/sinred/enviar", { method: "POST", body: JSON.stringify(c2) });
    await espera(300);
    const com2 = limpio(impreso.find((t) => t.includes("SIN INTERNET")) || ""), g2 = JSON.parse(fs.readFileSync(path.join(dir, "sin-internet.jsonl"), "utf8").trim().split("\n")[1]);
    ok(/1 Extra huevo\n  >> para 1 Teuchi Gr/.test(com2) && g2.items[0].extra_de_envio === "srAudExtras01" && g2.items[0].extra_de_pos === 0,
      "S6: un extra para un plato que salió antes sale solo y dice para cuál es («>> para 1 Teuchi Gr»), y se guarda su comanda y posición");
    ok(!("extra_de" in g2.items[1]) && !("extra_de_item" in g2.items[1]) && !("extra_de_envio" in g2.items[1]) && !("item_id" in g2.items[1]),
      "S6: lo que no cuadra (una posición que no existe, ids raros) no se guarda");
    // S10: el recibo sin internet de un para llevar dice «ORDEN #12» en grande; el de una mesa no
    const pago = { uuid: "spAudRecibo01", device: "Caja", emp: 2, emp_name: "Sol", pin: "2222", order: { id: 501, label: "Para llevar: Zoe", kind: "llevar", n: 12 },
      lines: [{ method: "efectivo_usd", amount: 20 }], change_currency: "REF", change: null, total: 20, service: 0, rate: 100, items: [{ name: "Gyozas", qty: 4, unit_price: 5 }] };
    impreso.length = 0;
    await call("/api/sinred/cobrar", { method: "POST", body: JSON.stringify(pago) });
    await espera(300);
    const rec = impreso.find((t) => t.includes("RECIBO SIN INTERNET")) || "";
    ok(/ORDEN #12/.test(rec) && rec.indexOf("ORDEN #12") < rec.indexOf("Para llevar: Zoe") && rec.indexOf("\x1b!\x38", rec.indexOf("RECIBO SIN INTERNET")) < rec.indexOf("ORDEN #12"),
      "S10: el recibo sin internet de un para llevar dice «ORDEN #12» en grande, arriba");
    ok(!/ORDEN #/.test(P.srRecibo(Object.assign({}, pago, { at: new Date().toISOString(), order: { id: 502, label: "Feria 3", kind: "mesa", n: 13 } }))),
      "S10: el de una mesa no lleva el número");
    const lista = (await call("/api/sinred/pedidos")).pedidos;
    ok(lista.some((p) => p.type === "pago" && p.order.n === 12 && p.order.kind === "llevar"), "S10: la laptop guarda el número y el tipo del pedido con el cobro");
    // S3: vuelve el internet con comandas hechas sin internet sin subir y una comanda esperando en la cola: primero se sube lo
    // de la laptop (si esa comanda ya había salido por aquí, la base la saca de la cola) y después se imprime la cola
    impreso.length = 0;
    await P.tick(); await espera(300);
    const ll = supa.llamadas, i1 = ll.indexOf("pos_print_next"), is = ll.indexOf("pos_offline_sync");
    ok(i1 >= 0 && is > i1 && ll.lastIndexOf("pos_print_next") > is && !impreso.some((t) => t.includes("COMANDA DE LA COLA")),
      "S3: al volver el internet, la laptop sube primero lo hecho sin internet y después imprime la cola (no sale repetido lo que ya salió por ella)");
  } catch (e) { fallos++; console.log("FALLÓ: " + (e.stack || e.message)); }
  api.close(); printer.close(); nube.close();
  fs.rmSync(dir, { recursive: true, force: true });
}

// ---------------------------------------------------------------- 2) pos-sinred.js en una máquina virtual (sin navegador)
function tablet(guardado, red) {
  const SRC = fs.readFileSync(path.join(ROOT, "pos-sinred.js"), "utf8");
  const store = {}, llamadas = [];
  Object.keys(guardado || {}).forEach((k) => { store["sr-" + k] = JSON.stringify(guardado[k]); });
  red = Object.assign({ supa: () => ({ data: null, error: null }), laptop: () => ({ ok: true }) }, red || {});
  const ctx = {
    console, Promise, JSON, Math, Date, Object, Array, String, Number, Error,
    location: { port: "8080", hostname: "192.168.0.10" },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    crypto: { getRandomValues: (a) => a }, setInterval: () => 0, setTimeout: () => 0,
    document: { body: { classList: { contains: () => false, toggle() {} }, insertBefore() {} }, createElement: () => ({ classList: { toggle() {} }, setAttribute() {} }) },
    $: () => null, esc: (s) => s, toast: () => {}, notice: () => {}, refreshState: () => Promise.resolve(), goTables() {}, loadOrder() {},
    tableById: (id) => ({ area: "Feria", number: id }), devName: () => "Tablet", minfo: (k) => [k, k, ["efectivo_usd", "zelle", "binance", "paypal"].includes(k) ? "REF" : "BS"],
    ref: (n) => "Ref " + n.toFixed(2), chgTxt: () => "", priceOf: (d) => d.price, num: (x) => Number(x) || 0, fail() {}, drawMenu() {}, cartItems: () => [],
    errMsg: (e) => (e && e.message) || String(e), fmtQ: (n) => String(n),
    MENU: { dishes: [{ id: 10, name: "Teuchi", price: 15 }, { id: 4, name: "Gyozas", price: 5 }, { id: 702, name: "Extra huevo", price: 1 }, { id: 701, name: "Extra pollo", price: 4 }] },
    cur: { cart: [], order: null, data: null },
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
  return { run: (code) => vm.runInContext(code, ctx), llamadas, store };
}
const enviados = (t) => t.llamadas.filter((x) => /enviar$/.test(x.url)).map((x) => x.body);
// Feria 42 abierta con internet: un ramen ya en cocina y, guardado «sin enviar» (al salir), unas gyozas con su nota
const lista42 = (saved) => ({ rate: 100, service_pct: 10, session: { id: 1 }, _saved: saved, tables: [{ id: 42, area: "Feria", number: 42 }],
  orders: [{ id: 42, kind: "mesa", table_id: 42, label: "Feria 42", day_number: 9, total: 27.5, paid: 0, items: 2, pending: 1 }] });
const copia42 = (saved) => ({ 42: { id: 42, kind: "mesa", status: "abierta", service_pct: 10, day_number: 9, _saved: saved,
  totals: { subtotal: 25, discount: 0, service: 2.5, delivery: 0, total: 27.5, paid: 0 },
  items: [{ id: 101, dish_id: 10, name: "Teuchi", variant: "Gr", qty: 1, unit_price: 15, status: "enviado" },
          { id: 102, dish_id: 4, name: "Gyozas", variant: "", qty: 2, unit_price: 5, notes: "bien doradas", status: "pendiente" }] } });
async function cuentas() {
  try {
    // S3: sin internet, lo guardado «sin enviar» en la cuenta se ve y sale por la laptop (con su id: al subirse no se repite)
    let t = tablet({ st: lista42(2000), ords: copia42(1000) });
    t.run("SR.on = true; SR.token = 't'; cur.order = 42;");
    let d = t.run("SRH.pos_order({ p_order: 42 })");
    ok(d.items.some((i) => i.name === "Gyozas" && i.status === "pendiente") && d.totals.total === 27.5,
      "S3: sin internet, la cuenta muestra lo guardado «sin enviar» (antes quedaba escondido) y el total no cambia");
    let err = null; try { await t.run("SRH.pos_pay({ p_order: 42, p_payments: [{ method: 'efectivo_usd', amount: 27.5 }] })"); } catch (e) { err = e.message; }
    ok(/sin enviar/.test(err || ""), "S3: como con internet, no se cobra con platos sin enviar (antes se cobraban sin verse ni salir a cocina)");
    const r1 = await t.run("SRH.pos_enviar({ p_order: 42, p_items: [{ dish_id: 702, qty: 1, extra_de_item: 101, para: '1 Teuchi Gr' }] })");
    const e1 = enviados(t);
    ok(e1.length === 1 && e1[0].items.length === 2 && e1[0].items.some((i) => i.item_id === 102 && i.name === "Gyozas" && i.notes === "bien doradas")
       && e1[0].items.some((i) => i.dish_id === 702 && i.extra_de_item === 101 && i.para === "1 Teuchi Gr") && r1.n === 2 && r1.platos === 1 && r1.extras === 1,
      "S3: al enviar sin internet salen por la laptop lo nuevo (un huevo para el ramen) y lo guardado «sin enviar» (con su id)");
    t.run("SR.remote = " + JSON.stringify(e1.map((b) => ({ type: "comanda", uuid: b.uuid, at: new Date().toISOString(), emp_name: "Mei", order: b.order, items: b.items }))));
    const st = await t.run("SRH.pos_state()");
    t.run("ST = " + JSON.stringify(st));   // el mapa se refresca cada 5 s con lo de la laptop
    d = t.run("SRH.pos_order({ p_order: 42 })");
    ok(d.items.filter((i) => i.name === "Gyozas").length === 1 && !d.items.some((i) => i.status === "pendiente") && d.totals.subtotal === 26,
      "S3: después ya no sale «sin enviar», no se repite en la cuenta y el total solo suma el huevo (25 + 1)");
    const huevo = d.items.find((i) => i.dish_id === 702), teu = d.items.find((i) => i.name === "Teuchi");
    ok(huevo && teu && huevo.extra_de === teu.id, "S6: el huevo enviado sin internet sale debajo de su ramen en la cuenta");
    ok(st.orders[0].total === 28.6 && st.orders[0].pending === 0, "S3: en el mapa, el total suma solo lo nuevo (27,50 + 1,10) y ya no dice «sin enviar»");
    // S1 sin internet: lo guardado en la cuenta no se cambia ni se quita sin conexión; lo anotado sin internet sí (sin borrarlo de un toque)
    t = tablet({ st: lista42(2000), ords: copia42(1000) });
    t.run("SR.on = true; SR.token = 't'; cur.order = 42; cur.data = SRH.pos_order({ p_order: 42 });");
    err = null; try { t.run("SRH.pos_void({ p_item: 102, p_reason: '' })"); } catch (e) { err = e.message; }
    ok(/guardado en la mesa/.test(err || ""), "S1: sin internet, lo guardado en la mesa no se quita (avisa por qué)");
    t.run("SRH.pos_add({ p_order: 42, p_items: [{ dish_id: 10, variant: 'Gr', qty: 2 }, { dish_id: 702, qty: 2, extra_de: 0 }] })");
    t.run("SRH.pos_item_edit({ p_item: -100, p_qty: 3, p_notes: ' sin cebollín ' })");
    const pend = JSON.parse(t.store["sr-orders"]).pend["42"];
    ok(pend[0].qty === 3 && pend[0].notes === "sin cebollín" && pend[1].qty === 3, "S1: lo anotado sin internet se cambia (cantidad y nota) y su extra uno por plato lo sigue");
    t.run("SRH.pos_void({ p_item: -100, p_reason: '' })");
    ok(!(JSON.parse(t.store["sr-orders"]).pend["42"] || []).length, "S1: y al quitarlo se va con su extra");
    // S6: la tanda lleva de qué plato es cada extra (en la misma comanda, la posición; si salió antes, su comanda y posición)
    t = tablet({ st: lista42(2000), ords: {} });
    t.run("SR.on = true; SR.token = 't'");
    const mesa = t.run("SRH.pos_open({ p_table: 7 })");
    t.run("SRH.pos_add({ p_order: " + mesa + ", p_items: [{ dish_id: 10, variant: 'Gr', qty: 1 }, { dish_id: 702, qty: 1, extra_de: 0 }, { dish_id: 4, qty: 1 }] })");
    await t.run("SRH.pos_send({ p_order: " + mesa + " })");
    const lid = JSON.parse(t.store["sr-orders"]).lidEnvio;
    const primero = enviados(t)[0], ramenLid = Object.keys(lid).find((k) => lid[k].pos === 0);
    t.run("SRH.pos_add({ p_order: " + mesa + ", p_items: [{ dish_id: 701, qty: 1, extra_de_lid: '" + ramenLid + "', para: '1 Teuchi Gr' }] })");
    await t.run("SRH.pos_send({ p_order: " + mesa + " })");
    const segundo = enviados(t)[1];
    ok(primero.items[1].extra_de === 0 && segundo.items[0].extra_de_envio === primero.uuid && segundo.items[0].extra_de_pos === 0 && segundo.items[0].para === "1 Teuchi Gr",
      "S6: sin internet, cada extra va a la laptop con su plato (antes iban sueltos): el de la misma comanda por posición; el de después, por la comanda en que salió");
    // S3: si la laptop no responde, lo anotado queda en la tablet una sola vez (la pantalla no lo repite al volver a tocar)
    t = tablet({ st: lista42(2000), ords: {} }, { laptop: (url) => (/enviar$/.test(url) ? new Error("Failed to fetch") : { ok: true }) });
    t.run("SR.on = true; SR.token = 't'");
    const m2 = t.run("SRH.pos_open({ p_table: 8 })");
    err = null; try { await t.run("SRH.pos_enviar({ p_order: " + m2 + ", p_items: [{ dish_id: 4, qty: 2 }] })"); } catch (e) { err = e; }
    ok(err && err.anotado === true && JSON.parse(t.store["sr-orders"]).pend[String(m2)].length === 1,
      "S3: si la laptop no responde, lo anotado queda en la tablet (una vez) y el error lo dice para que la pantalla no lo vuelva a mandar");
    // S10: el cobro sin internet lleva el número del día y el tipo (el recibo de la laptop dice «ORDEN #9» si es para llevar o delivery)
    t = tablet({ st: lista42(2000), ords: copia42(1000) });
    t.run("SR.on = true; SR.token = 't'; cur.order = 42;");
    t.run("SR.pend = {}; var c = JSON.parse(localStorage.getItem('sr-ords')); c[42].items = c[42].items.filter(function (i) { return i.status !== 'pendiente'; }); localStorage.setItem('sr-ords', JSON.stringify(c));");
    await t.run("SRH.pos_pay({ p_order: 42, p_payments: [{ method: 'efectivo_usd', amount: 30 }], p_change_currency: 'REF' })").catch(() => {});
    const cobro = t.llamadas.filter((x) => /cobrar$/.test(x.url)).map((x) => x.body)[0];
    ok(cobro && cobro.order.n === 9 && cobro.order.kind === "mesa", "S10: el cobro sin internet le pasa a la laptop el número del día y el tipo del pedido");
  } catch (e) { fallos++; console.log("FALLÓ: " + (e.stack || e.message)); }
}

// ---------------------------------------------------------------- 3) La tablet y la cocina en el navegador
async function navegador() {
  let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("(sin Playwright: se salta la parte del navegador)"); return; }
  const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2" };
  const server = http.createServer((req, res) => {
    const f = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
  });
  await new Promise((r) => server.listen(8962, r));
  const browser = await chromium.launch();
  // La carta con la categoría «Extras» (es_extra) y el ramen que los ofrece (con_extras), como en el local
  const M = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8"));
  M.categories.forEach((c) => { if (c.name === "Ramen" || c.name === "Especiales") c.con_extras = true; });
  M.categories.push({ id: 70, name: "Extras", subtitle: "トッピング", position: 3.5, es_extra: true });
  M.categories.sort((a, b) => a.position - b.position);
  M.dishes.push({ id: 701, category_id: 70, name: "Extra pollo", price: 4, variants: [], options: [], available: true, position: 1, tags: ["solo-caja"], attributes: { emoji: "🍗" } },
                { id: 702, category_id: 70, name: "Extra huevo", price: 1, variants: [], options: [], available: true, position: 2, tags: ["solo-caja"], attributes: { emoji: "🥚" } });
  const menu = JSON.stringify(M);
  // window.__CORTE = [nombres]: la próxima de esas llamadas no llega al servidor y se cae el internet; window.__DEMORA = {nombre: ms}
  // la hace lenta; window.__ENVIOS guarda el número de envío de cada pos_add y pos_enviar; window.__FALLA = {nombre: [errores]}:
  // las próximas de esa llamada responden esos errores de la base (S16), sin anotar nada
  const PARCHE = `(function(){ var cc = window.supabase.createClient; window.supabase.createClient = function(){ var c = cc.apply(this, arguments), r = c.rpc.bind(c);
    c.rpc = function(n, a){ if ((n === "pos_add" || n === "pos_enviar") && a && a.p_items && a.p_items[0]) (window.__ENVIOS = window.__ENVIOS || []).push(a.p_items[0].envio);
      if ((window.__CORTE || []).indexOf(n) >= 0) { window.__CORTE = []; window.__OFFLINE = true; return Promise.resolve({ data: null, error: { message: "TypeError: Failed to fetch" } }); }
      var fl = (window.__FALLA || {})[n]; if (fl && fl.length) return Promise.resolve({ data: null, error: fl.shift() });
      var ms = (window.__DEMORA || {})[n]; if (ms) return new Promise(function(ok){ setTimeout(ok, ms); }).then(function(){ return r(n, a); });
      return r(n, a); };
    return c; }; })();`;
  async function abrir(w, h) {
    const ctx = await browser.newContext({ viewport: { width: w || 962, height: h || 601 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errores = [], dialogos = [], bridge = { entradas: [] };
    page.on("pageerror", (e) => errores.push(e.message));
    page.on("dialog", (d) => { dialogos.push(d.message()); d.accept().catch(() => {}); });
    await page.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
      body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(ROOT, "pruebas-navegador", "supabase-falso.js"), "utf8") + PARCHE }));
    await page.route("**/api/sinred/**", async (r) => {
      const u = new URL(r.request().url());
      if (r.request().headers()["x-sinred"] !== "llave-de-prueba") return r.fulfill({ status: 403, contentType: "application/json", body: '{"ok":false,"error":"sin llave"}' });
      if (u.pathname.endsWith("/estado")) return r.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true, online: false, pendientes: bridge.entradas.length }) });
      if (u.pathname.endsWith("/enviar")) {
        const b = JSON.parse(r.request().postData()), rep = bridge.entradas.some((x) => x.uuid === b.uuid);
        if (!rep) bridge.entradas.push(b);
        return r.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true, impreso: true, repetido: rep }) });
      }
      if (u.pathname.endsWith("/pedidos")) return r.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true,
        pedidos: bridge.entradas.map((x) => ({ type: "comanda", uuid: x.uuid, at: new Date().toISOString(), emp_name: x.emp_name, order: x.order, items: x.items })) }) });
      r.fulfill({ status: 404, body: "{}" });
    });
    const S = (fn, arg) => page.evaluate(fn, arg);
    const entrar = async (code) => { for (const k of code) await page.click(`#pad [data-k="${k}"]`); await page.waitForSelector("#tablesView:not(.hidden)", { timeout: 8000 }); await page.waitForTimeout(400); if (await page.isVisible("#annDlg")) await page.keyboard.press("Escape"); };
    const mesa = async (n, area) => {
      await page.click(`#areas [data-area="${area || "Feria"}"]`);
      // Feria (12/12): al abrir una mesa libre con internet se piden teléfono y nombre del cliente
      const pide = await page.evaluate((a) => { const tb = ST.tables.find((x) => x.area === a.area && x.number === a.n);
        return a.area === "Feria" && !!tb && !ST.orders.some((o) => o.table_id === tb.id) && !SR.on; }, { n, area: area || "Feria" });
      await page.click(`#areaBody [data-table] .num:text-is("${n}")`); await page.waitForSelector("#orderView:not(.hidden)"); await page.waitForTimeout(300);
      if (pide && await page.waitForSelector("#cliDlg[open]", { timeout: 3000 }).catch(() => null)) {
        await page.fill("#cQ", "04140001122"); await page.waitForSelector("#cName:visible, #cFicha:visible");
        if (await page.isVisible("#cName")) await page.fill("#cName", "Cliente Feria");
        await page.click("#cOk"); await page.waitForSelector("#cliDlg:not([open])", { timeout: 3000 }).catch(() => null); await page.waitForTimeout(150);
      } };
    const plato = async (cat, nombre, opt) => { await page.click(`#cats button:has-text("${cat}")`); await page.click(`#dishes button:has-text("${nombre}")`, opt || {}); await page.waitForTimeout(120); };
    const ramen = async (nombre, tam, extras) => { await plato("Ramen", nombre); await page.click(`#dishVariants [data-v="${tam}"]`); for (const x of extras || []) await page.click(`#dishExtras button:has-text("${x}")`); await page.click("#dishAdd"); await page.waitForTimeout(120); };
    const entendido = () => page.click("#notice.show [data-nok]").catch(() => {});
    const sinInternet = async () => { await S(() => { window.__OFFLINE = true; }); for (let i = 0; i < 80 && !(await S(() => SR.on)); i++) await page.waitForTimeout(100); };
    const deMesa = (n) => S((n) => { var tb = ST.tables.find(function (x) { return x.area === "Feria" && x.number === n; }), o = tb && window.__S.orders.find(function (x) { return x.status === "abierta" && x.table_id === tb.id; }); return o ? o.id : null; }, n);
    const platosDe = (id) => S((id) => window.__S.items.filter((i) => i.order_id === id).map((i) => ({ id: i.id, name: i.name, qty: i.qty, notes: i.notes, status: i.status, extra_de: i.extra_de || null })), id);
    const lineas = () => S(() => document.getElementById("lines").innerText.replace(/\s+/g, " "));
    await page.goto("http://localhost:8962/pos.html");
    await page.fill("#devEmail", "tablet@ejemplo.test"); await page.fill("#devPass", "x"); await page.click("#device button");
    await page.waitForSelector("#pin:not(.hidden)");
    return { ctx, page, errores, dialogos, bridge, S, entrar, mesa, plato, ramen, entendido, sinInternet, deMesa, platosDe, lineas };
  }
  const casos = {};
  // S1: tocar un plato «sin enviar» abre sus opciones; no lo borra
  casos.S1 = async (t) => {
    await t.entrar("1111"); await t.mesa(3);
    await t.plato("Entradas", "Gyozas"); await t.plato("Entradas", "Gyozas"); await t.ramen("Teuchi", "Gr", ["Huevo"]);
    await t.page.click("#btnUser"); await t.page.waitForTimeout(500); await t.entendido();   // «Salir»: queda guardado «sin enviar»
    await t.entrar("1111"); await t.mesa(3);
    const id = await t.deMesa(3), antes = await t.platosDe(id), gy = antes.find((i) => i.name === "Gyozas");
    await t.page.click('#lines .line[data-item="' + gy.id + '"]'); await t.page.waitForTimeout(400);
    const despues = await t.platosDe(id);
    ok(await t.page.isVisible("#pendDlg") && despues.some((i) => i.id === gy.id),
      "S1: tocar un plato «sin enviar» abre sus opciones (cantidad, nota, quitar) y no lo borra (antes se borraba al instante, sin preguntar)");
    await t.page.click("#pendPlus"); await t.page.fill("#pendNote", "bien doradas"); await t.page.click("#pendOk"); await t.page.waitForTimeout(400);
    const g2 = (await t.platosDe(id)).find((i) => i.id === gy.id);
    ok(g2 && g2.qty === 3 && g2.notes === "bien doradas" && g2.status === "pendiente" && !(await t.page.isVisible("#pendDlg")), "S1: «Guardar» le cambia la cantidad y la nota; sigue «sin enviar»");
    const teu = (await t.platosDe(id)).find((i) => i.name === "Teuchi");
    await t.page.click('#lines .line[data-item="' + teu.id + '"]'); await t.page.waitForSelector("#pendDlg[open]");
    const nd = t.dialogos.length;
    await t.page.click("#pendDel"); await t.page.waitForTimeout(400);
    ok(t.dialogos.length === nd + 1 && /¿Quitar 1 Teuchi Gr y su extra/.test(t.dialogos[nd]) && !(await t.platosDe(id)).some((i) => i.name === "Teuchi" || i.name === "Extra huevo"),
      "S1: «Quitar» es un botón aparte que pregunta antes; al aceptar se va con su extra");
  };
  // S2: «Mesas» guarda lo anotado como «sin enviar», como «Salir»
  casos.S2 = async (t) => {
    await t.entrar("1111"); await t.mesa(4);
    await t.plato("Entradas", "Gyozas"); await t.plato("Postres", "Taiyaki");
    const nd = t.dialogos.length;
    await atras(t.page); await t.page.waitForTimeout(600);
    const id = await t.deMesa(4), its = id ? await t.platosDe(id) : [];
    ok(t.dialogos.length === nd && its.length === 2 && its.every((i) => i.status === "pendiente") && await t.page.isVisible("#tablesView"),
      "S2: «Mesas» con platos anotados los deja guardados en la mesa como «sin enviar» (antes preguntaba y los descartaba)");
    ok(/quedó guardado en la mesa como «sin enviar»/.test(await t.S(() => (document.getElementById("notice") || {}).textContent || "")), "S2: con un aviso, como al «Salir»");
    await t.entendido();
    ok(await t.page.locator('#areaBody [data-table]:has(.num:text-is("4"))').evaluate((b) => /sin enviar/.test(b.textContent)), "S2: la mesa no queda «Abierta» vacía: dice «sin enviar»");
  };
  // S3: si se corta el internet al enviar, lo anotado sigue en la pantalla; sin internet se ve y sale lo guardado «sin enviar»
  casos.S3 = async (t) => {
    await t.entrar("1111"); await t.mesa(7);
    await t.plato("Entradas", "Gyozas"); await t.plato("Entradas", "Gyozas");
    await t.S(() => { window.__CORTE = ["pos_send", "pos_enviar"]; });   // el internet se cae justo al mandar a cocina
    await t.page.click("#send"); await t.page.waitForTimeout(1200);
    ok(/Gyozas/.test(await t.lineas()) && !(await t.page.isDisabled("#send")), "S3: si el internet se corta al enviar, lo anotado sigue en la pantalla y «Enviar» sigue activo (antes desaparecía)");
    await t.entendido();
    await t.page.click("#send"); await t.page.waitForTimeout(1200);
    const envios = await t.S(() => window.__ENVIOS || []), e = t.bridge.entradas[0];
    ok(t.bridge.entradas.length === 1 && e.items.length === 1 && e.items[0].qty === 2 && e.uuid === envios[envios.length - 1],
      "S3: al volver a tocar sale por la laptop una sola vez, con el mismo número de envío (al subirlo no se repite)");
    ok(!(await t.S(() => cur.cart.length)) && /Gyozas/.test(await t.lineas()) && !/sin enviar/.test(await t.lineas()), "S3: y ya no queda en la pantalla como anotado");
    // Lo guardado «sin enviar» con internet (al salir) también se ve y sale por la laptop sin internet
    await t.S(() => { window.__OFFLINE = false; SR.on = false; srShow(""); });
    await atras(t.page); await t.page.waitForTimeout(400);
    await t.mesa(8); await t.plato("Entradas", "Gyozas");
    await atras(t.page); await t.page.waitForTimeout(500); await t.entendido();
    await t.mesa(8); await atras(t.page); await t.page.waitForTimeout(300);   // la tablet guarda la copia de la cuenta
    const id8 = await t.deMesa(8), g8 = (await t.platosDe(id8))[0];
    await t.sinInternet();
    await t.mesa(8);
    ok(/Gyozas/.test(await t.lineas()) && /sin enviar/.test(await t.lineas()), "S3: sin internet, la cuenta muestra lo guardado «sin enviar» (antes no se veía)");
    await t.page.click("#send"); await t.page.waitForTimeout(1200);
    const e8 = t.bridge.entradas[t.bridge.entradas.length - 1];
    ok(e8 && e8.items.length === 1 && e8.items[0].item_id === g8.id && !/sin enviar/.test(await t.lineas()), "S3: y sale por la laptop con su id (al subirse queda enviado, sin repetirse)");
  };
  // S4: en cocina, lo agregado después sale en su propia tarjeta, con su hora, y la fila va por la hora de cada envío
  casos.S4 = async (t) => {
    await t.entrar("1111");
    await t.mesa(2); await t.plato("Entradas", "Gyozas"); await t.page.click("#send"); await t.page.waitForTimeout(400); await atras(t.page); await t.page.waitForTimeout(300);
    await t.S(() => { window.__S.items.forEach((i) => { i.sent_at = new Date(Date.now() - 15 * 60000).toISOString(); }); });   // hace 15 minutos
    await t.mesa(6); await t.plato("Entradas", "Gyozas"); await t.page.click("#send"); await t.page.waitForTimeout(400); await atras(t.page); await t.page.waitForTimeout(300);
    await t.S(() => { const f6 = window.__S.items[window.__S.items.length - 1]; f6.sent_at = new Date(Date.now() - 10 * 60000).toISOString(); });
    await t.mesa(2); await t.plato("Postres", "Taiyaki"); await t.page.click("#send"); await t.page.waitForTimeout(400);
    const estado = await t.S(() => JSON.stringify(window.__S));
    const cocina = await t.ctx.newPage(); cocina.on("pageerror", (e) => t.errores.push(e.message));
    await cocina.setViewportSize({ width: 1180, height: 800 });
    await cocina.addInitScript((st) => { window.__INIT = st; }, estado);
    await cocina.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
      body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(ROOT, "pruebas-navegador", "supabase-falso.js"), "utf8") + ";(function(){var s=JSON.parse(window.__INIT);Object.assign(window.__S,s);})();" }));
    await cocina.goto("http://localhost:8962/comandas.html");
    await cocina.fill("#email", "t@e.test"); await cocina.fill("#password", "x"); await cocina.click("#login button");
    await cocina.waitForSelector(".card", { timeout: 5000 });
    const cards = await cocina.$$eval(".card", (l) => l.map((c) => ({ head: c.querySelector(".head").textContent.replace(/\s+/g, " "), items: c.querySelectorAll(".item").length, t: c.querySelector(".t").textContent })));
    ok(cards.length === 3 && /Feria 2/.test(cards[0].head) && /Feria 6/.test(cards[1].head) && /Feria 2.*\+ AGREGADO/.test(cards[2].head) && cards[2].items === 1,
      "S4: lo que la mesa agrega después sale en su propia tarjeta «+ AGREGADO», detrás de la mesa que pidió antes (" + cards.map((c) => c.head).join(" | ") + ")");
    ok(/^1[45]:\d\d$/.test(cards[0].t) && /^[01]:\d\d$/.test(cards[2].t), "S4: cada tarjeta con su hora: la vieja lleva 15 min y la agregada recién sale (" + cards.map((c) => c.t).join(", ") + ")");
    t.cocina = cocina;
  };
  // S6: sin internet, el extra pregunta para cuál plato y la comanda de la laptop lo pone debajo de él
  casos.S6 = async (t) => {
    await t.entrar("1111"); await t.sinInternet();
    await t.mesa(9); await t.ramen("Teuchi", "Gr", ["Huevo"]); await t.ramen("Kakashi", "Peq");
    await t.plato("Extras", "Extra pollo"); await t.page.waitForTimeout(200);
    ok(await t.page.isVisible("#paraDlg"), "S6: sin internet, un extra tocado en «Extras» pregunta para cuál plato es (antes iba suelto sin preguntar)");
    await t.page.click('#paraList button:has-text("Kakashi")'); await t.page.waitForTimeout(150);
    await t.page.click("#send"); await t.page.waitForTimeout(1000);
    const e = t.bridge.entradas[t.bridge.entradas.length - 1] || { items: [] }, nom = (k) => e.items[k] && e.items[k].name;
    const ix = (n) => e.items.findIndex((i) => i.name === n);
    ok(e.items.length === 4 && e.items[ix("Extra huevo")].extra_de === ix("Teuchi") && e.items[ix("Extra pollo")].extra_de === ix("Kakashi"),
      "S6: cada extra va a la laptop con su plato (" + e.items.map((i, k) => k + ":" + i.name + (i.extra_de != null ? "→" + i.extra_de : "")).join(", ") + ")");
    await t.plato("Extras", "Extra huevo"); await t.page.waitForSelector("#paraDlg[open]");
    await t.page.click('#paraList button:has-text("Teuchi")'); await t.page.click("#send"); await t.page.waitForTimeout(1000);
    const e2 = t.bridge.entradas[t.bridge.entradas.length - 1];
    ok(e2 && e2.uuid !== e.uuid && e2.items[0].extra_de_envio === e.uuid && e2.items[0].extra_de_pos === ix("Teuchi") && e2.items[0].para === "1 Teuchi Gr",
      "S6: el extra de un plato que ya salió sin internet dice para cuál es («para 1 Teuchi Gr») y de qué comanda");
    const subs = await t.S(() => [...document.querySelectorAll("#lines .line.sub")].map((l) => l.textContent));
    ok(subs.length === 3 && subs.filter((x) => /Extra huevo/.test(x)).length === 2, "S6: en la cuenta, los extras enviados sin internet salen debajo de su plato");
  };
  // S7: un delivery ya cobrado (Yummy) avisa en la caja cuando sale de cocina y se marca «Despachado»
  casos.S7 = async (t) => {
    await t.entrar("2222");
    const id = await t.S(() => { const S = window.__S, g = window.__MENU.dishes.find((d) => d.name === "Gyozas");
      S.orders.push({ id: 960, kind: "delivery", table_id: null, label: "3", phone: "", address: "", delivery_fee: 0, channel: "yummy", status: "cobrada", service_pct: 0, opened_at: new Date().toISOString(), paid: 10, day_number: 31 });
      S.items.push({ id: 961, order_id: 960, dish_id: g.id, name: g.name, variant: "", option: "", notes: "", qty: 2, unit_price: 5, status: "enviado", sent_at: new Date().toISOString() });
      window.__chimes = 0; const c = window.chime; window.chime = function () { window.__chimes++; c(); }; return 960; });
    await t.page.waitForTimeout(5500);
    await t.S(() => { window.__S.items.find((i) => i.id === 961).ready_at = new Date().toISOString(); });
    await t.page.waitForTimeout(5500);
    ok(await t.S(() => window.__chimes) === 1 && /Yummy 3 #31 listo para despachar/.test(await t.S(() => (document.getElementById("readyNote") || {}).textContent || "")),
      "S7: cuando cocina marca listo un delivery ya cobrado, la caja suena y avisa «listo para despachar» (antes ninguna tablet sonaba)");
    await t.page.click('#areas [data-area="Delivery"]'); await t.page.waitForTimeout(300);
    ok(/Listos para despachar[\s\S]*Yummy 3 #31 · Despachado ✓/.test(await t.page.textContent("#areaBody")), "S7: en la pestaña Delivery sale en «Listos para despachar» con su botón");
    await t.page.click('[data-entregar="' + id + '"]'); await t.page.waitForTimeout(500);
    ok(await t.S(() => window.__S.items.find((i) => i.id === 961).served_at) && !/Listos para despachar/.test(await t.page.textContent("#areaBody")), "S7: «Despachado» lo saca de la lista");
  };
  // S8: si piden más después de la precuenta, la mesa deja de estar en «pidió la cuenta» y la precuenta nueva no se frena
  casos.S8 = async (t) => {
    await t.entrar("1111"); await t.mesa(10);
    await t.plato("Entradas", "Gyozas"); await t.page.click("#send"); await t.page.waitForTimeout(400);
    await t.page.click("#precuenta"); await t.page.waitForTimeout(400);
    await atras(t.page); await t.page.waitForTimeout(400);
    const card10 = () => t.page.locator('#areaBody [data-table]:has(.num:text-is("10"))').textContent();
    ok(/Pidió la cuenta/.test(await card10()), "S8: tras la precuenta, la mesa sale «Pidió la cuenta»");
    await t.mesa(10); await t.plato("Postres", "Mochi"); await t.page.click("#send"); await t.page.waitForTimeout(500);
    ok(/ya no vale: pidieron más después/.test(await t.page.textContent("#totals")), "S8: la cuenta avisa que la precuenta de antes ya no vale (antes seguía «Precuenta impresa a las…»)");
    await atras(t.page); await t.page.waitForTimeout(500);
    ok(/Comiendo/.test(await card10()) && !/Pidió la cuenta/.test(await card10()),
      "S8: con platos nuevos después de la precuenta, la mesa vuelve a «Comiendo» (no sale en «Mesas esperando»)");
    await t.mesa(10);
    const nd = t.dialogos.length, np = await t.S(() => window.__precuentas || 0);
    await t.page.click("#precuenta"); await t.page.waitForTimeout(500);
    ok(t.dialogos.length === nd && (await t.S(() => window.__precuentas || 0)) === np + 1, "S8: la precuenta nueva sale sin preguntar «Si el cliente ya la tiene…» (cambió el total)");
  };
  // S9: nada se corre solo: el aviso de listo, «Ya lo serví» y los avisos del mapa tienen su lugar fijo
  casos.S9 = async (t) => {
    await t.entrar("1111");
    await t.mesa(2); await t.plato("Entradas", "Gyozas"); await t.page.click("#send"); await t.page.waitForTimeout(400); await atras(t.page); await t.page.waitForTimeout(300);
    await t.mesa(5);
    for (const [c, p] of [["Ramen", "Hokage"], ["Entradas", "Gyozas"], ["Postres", "Taiyaki"], ["Postres", "Mochi"], ["Postres", "Dangos"], ["Bebidas", "Limonada rosa"], ["Postres", "Dorayaki"], ["Postres", "Japan Cake"]]) await t.plato(c, p);
    await t.page.waitForTimeout(2500);
    const pos = () => t.S(() => ["send", "precuenta", "lines", "moreBtn"].map((id) => Math.round(document.getElementById(id).getBoundingClientRect().top)).join(","));
    const p0 = await pos();
    await t.S(() => { const o = window.__S.orders.find((x) => window.__S.items.some((i) => i.order_id === x.id && i.status === "enviado")); window.__S.items.filter((i) => i.order_id === o.id).forEach((i) => { i.ready_at = new Date().toISOString(); }); return refreshState(); });
    await t.page.waitForSelector("#readyNote.show"); await t.page.waitForTimeout(500);
    const p1 = await pos(), note = await t.S(() => { const r = document.getElementById("readyNote").getBoundingClientRect(), h = document.querySelector("header").getBoundingClientRect(), c = document.getElementById("btnUser").getBoundingClientRect();
      return { arriba: Math.round(r.top) === Math.round(h.top) && Math.round(r.bottom) <= Math.round(h.bottom) + 1, libre: r.right <= c.left }; });
    ok(p0 === p1 && note.arriba && note.libre, "S9: el aviso «Listo en cocina» sale arriba, sobre la barra de arriba, y no mueve «Enviar a cocina» ni «Precuenta» (" + p0 + " → " + p1 + ")");
    await atras(t.page); await t.page.waitForTimeout(500); await t.entendido();
    await t.mesa(2);
    const conBoton = await t.S(() => ({ ve: !document.getElementById("served").classList.contains("hidden"), lines: Math.round(document.getElementById("lines").getBoundingClientRect().top) }));
    await t.page.click("#served"); await t.page.waitForTimeout(400);
    const sinBoton = await t.S(() => ({ ve: !document.getElementById("served").classList.contains("hidden"), lines: Math.round(document.getElementById("lines").getBoundingClientRect().top) }));
    ok(conBoton.ve && !sinBoton.ve && conBoton.lines === sinBoton.lines, "S9: «Ya lo serví» aparece sin bajar la lista de platos (" + conBoton.lines + " → " + sinBoton.lines + ")");
    await atras(t.page); await t.page.waitForTimeout(500); await t.entendido();
    await t.page.click('#areas [data-area="Feria"]'); await t.page.waitForTimeout(300);
    const mesa1 = () => t.S(() => Math.round(document.querySelector('#areaBody [data-table]').getBoundingClientRect().top));
    const m0 = await mesa1();
    await t.S(() => { window.__S.orders.forEach((o) => { o.opened_at = new Date(Date.now() - 30 * 60000).toISOString(); o.precuenta_at = new Date(Date.now() - 8 * 60000).toISOString(); }); return refreshState(); });
    await t.page.waitForTimeout(400);
    const m1 = await mesa1(), aviso = await t.page.textContent("#banners");
    ok(/Mesas esperando/.test(aviso) && m0 === m1, "S9: cuando aparece «Mesas esperando», las mesas no bajan: los avisos tienen su franja fija (" + m0 + " → " + m1 + ")");
  };
  // S12: dos toques en «Guardar» con el wifi lento crean un solo delivery
  casos.S12 = async (t) => {
    await t.entrar("2222");
    await t.page.click('#areas [data-area="Delivery"]'); await t.page.click("#newDeliv"); await t.page.waitForSelector("#delivDlg[open]");
    await t.page.fill("#dName", "Luz"); await t.page.fill("#dAddr", "Calle 3");
    await t.S(() => { window.__DEMORA = { pos_open_delivery: 900 }; });
    await t.page.click("#dOk"); await t.page.click("#dOk", { force: true }).catch(() => {}); await t.page.click("#dOk", { force: true }).catch(() => {});
    await t.page.waitForTimeout(1800);
    ok((await t.S(() => window.__S.orders.filter((o) => o.kind === "delivery" && o.label === "Luz").length)) === 1, "S12: tocar «Guardar» varias veces con el wifi lento crea un solo delivery (antes, uno por toque)");
  };
  // S14: anular una cuenta con platos sin enviar dice cuántos y pide el motivo
  casos.S14 = async (t) => {
    await t.entrar("2222"); await t.mesa(11);
    await t.plato("Entradas", "Gyozas"); await t.ramen("Teuchi", "Gr", ["Huevo", "Pollo"]);
    const nd = t.dialogos.length;
    await t.page.click("#moreBtn"); await t.page.click("#cancel"); await t.page.waitForTimeout(400);
    ok(t.dialogos.length === nd && await t.page.isVisible("#askDlg") && /Tiene 2 platos \+ 2 extras sin enviar/.test(await t.page.textContent("#askHelp")),
      "S14: con platos sin enviar no pregunta «¿Anular este pedido vacío?»: dice cuántos tiene y pide el motivo (" + (t.dialogos[nd] || "") + ")");
    await t.page.click("#askOk"); await t.page.waitForTimeout(200);
    ok(await t.page.isVisible("#askDlg") && /al menos 3/.test(await t.page.textContent("#askErr")), "S14: sin motivo no se anula");
    await t.S(() => { const f = window.__R.pos_cancel; window.__R.pos_cancel = function (a) { window.__cancel = a; return f(a); }; });
    await t.page.fill("#askInput", "Se fueron"); await t.page.click("#askOk"); await t.page.waitForTimeout(400);
    ok(await t.S(() => window.__cancel && window.__cancel.p_reason === "Se fueron") && await t.page.isVisible("#tablesView"), "S14: con el motivo se anula y queda en el cierre");
  };
  // S15: los extras no cuentan como platos
  casos.S15 = async (t) => {
    await t.entrar("1111"); await t.mesa(12);
    await t.ramen("Teuchi", "Gr", ["Huevo", "Pollo"]);
    ok(/Enviar a cocina \(1 plato \+ 2 extras\)/.test(await t.page.textContent("#send")), "S15: «Enviar a cocina (1 plato + 2 extras)» (antes «(3)»)");
    await t.page.click("#send"); await t.page.waitForTimeout(300);
    ok(/Enviado a cocina: 1 plato \+ 2 extras/.test(await t.page.textContent("#toast")), "S15: «Enviado a cocina: 1 plato + 2 extras»");
    await atras(t.page); await t.page.waitForTimeout(300);
    await t.S(() => { const id = window.__S.items.find((i) => i.name === "Teuchi").order_id; window.__S.items.filter((i) => i.order_id === id).forEach((i) => { i.ready_at = new Date().toISOString(); }); return refreshState(); });
    await t.page.waitForSelector("#readyNote.show"); await t.page.waitForTimeout(300);
    ok(/Feria 12: 1 plato \+ 2 extras/.test(await t.page.textContent("#readyNote")), "S15: «Listo en cocina · Feria 12: 1 plato + 2 extras» (antes «3 platos»)");
    ok(/🍜 1 listo \+2 extras/.test(await t.page.locator('#areaBody [data-table]:has(.num:text-is("12"))').textContent()), "S15: en la mesa «🍜 1 listo +2 extras» (antes «🍜 3 listos»)");
    await t.mesa(12);
    ok(/1 plato \+ 2 extras listos en cocina/.test(await t.page.textContent("#served")), "S15: «Ya lo serví» también dice «1 plato + 2 extras»");
  };
  // S16 (14/12): la base no responde al enviar (el corte del 13/12 a las 19:11): lo anotado se queda, el aviso lo dice en
  // castellano, se reenvía solo y, cuando sale, el aviso se va; al dejar la cuenta, deja de reintentar
  casos.S16 = async (t) => {
    await t.entrar("1111"); await t.mesa(5);
    await t.plato("Entradas", "Gyozas"); await t.plato("Entradas", "Gyozas");
    // (31/12) Un error suelto: dos seguidos ya cuentan como servidor caído y el envío sigue solo por la laptop (servidor-medio.js)
    await t.S(() => { REENVIO_MS = 300; window.__ENVIOS = [];
      window.__FALLA = { pos_enviar: [{ code: "PGRST002", message: "Could not query the database for the schema cache. Retrying." }] }; });
    await t.page.click("#send"); await t.page.waitForTimeout(120);
    const a1 = await t.S(() => ({ aviso: (document.getElementById("notice") || {}).textContent || "", visible: !!document.querySelector("#notice.show"),
      cart: cur.cart.reduce((s, c) => s + c.qty, 0), reenvio: REENVIO.id === cur.order }));
    ok(a1.visible && /^NO salió a cocina: la base no responde\. Se vuelve a enviar sola/.test(a1.aviso) && a1.cart === 2 && a1.reenvio && /Gyozas/.test(await t.lineas()),
      "S16: si la base no responde al enviar, lo anotado se queda en la pantalla y el aviso dice en castellano que no salió y que se reenvía solo (" + a1.aviso.slice(0, 60) + ")");
    await t.page.waitForTimeout(1200);
    const id = await t.deMesa(5), its = id ? await t.platosDe(id) : [];
    const a2 = await t.S(() => ({ aviso: !!document.querySelector("#notice.show"), toast: (document.getElementById("toast") || {}).textContent || "", cart: cur.cart.length,
      reenvio: REENVIO.id, envios: (window.__ENVIOS || []).length }));
    ok(its.length === 1 && its[0].name === "Gyozas" && its[0].qty === 2 && its[0].status === "enviado" && a2.cart === 0 && !a2.aviso && a2.reenvio === null && a2.envios === 2
      && /^Enviado a cocina: 1 plato/.test(a2.toast),
      "S16: se reenvía sola hasta que sale (2 intentos), una sola vez en la cuenta; el aviso rojo se va y dice «Enviado a cocina» (" + JSON.stringify(a2) + ")");
    // Al dejar la cuenta deja de reintentar (lo anotado queda en la mesa «sin enviar», como siempre)
    await t.plato("Postres", "Taiyaki");
    await t.S(() => { window.__ENVIOS = []; window.__FALLA = { pos_enviar: [{ code: "57014", message: "canceling statement due to statement timeout" }] }; });
    await t.page.click("#send"); await t.page.waitForTimeout(100);
    await atras(t.page); await t.page.waitForTimeout(1000);
    const a3 = await t.S(() => ({ envios: (window.__ENVIOS || []).length, reenvio: REENVIO.id }));
    const its2 = await t.platosDe(id);
    ok(a3.reenvio === null && its2.some((i) => i.name === "Taiyaki" && i.status === "pendiente") && !its2.some((i) => i.name === "Taiyaki" && i.status === "enviado"),
      "S16: al dejar la cuenta deja de reintentar y lo anotado queda en la mesa «sin enviar» (" + JSON.stringify(a3) + ")");
    // Los errores de la base, en castellano en cualquier pantalla
    const m = await t.S(() => [errMsg({ code: "57014", message: "canceling statement due to statement timeout" }),
                                errMsg({ code: "PGRST002", message: "Could not query the database for the schema cache. Retrying." }), errMsg({ message: "PIN incorrecto" })]);
    ok(m[0] === "La base tardó demasiado en responder. Espera unos segundos y vuelve a intentar." && m[1] === "La base no responde en este momento. Espera unos segundos y vuelve a intentar."
      && m[2] === "PIN incorrecto", "S16: los errores de la base salen en castellano; los demás, igual que antes");
  };
  const quiero = (process.env.AUD_CASOS || "").split(",").filter(Boolean);
  for (const k of Object.keys(casos)) {
    if (quiero.length && quiero.indexOf(k) < 0) continue;
    let t = null;
    try { t = await abrir(); await casos[k](t); ok(!t.errores.length, k + ": sin errores de JavaScript" + (t.errores.length ? ": " + t.errores.join(" | ") : "")); }
    catch (err) { fallos++; console.log("FALLÓ: " + k + ": " + err.message.split("\n")[0] + (process.env.AUD_DEBUG ? "\n" + err.stack : "")); }
    if (t) await t.ctx.close().catch(() => {});
  }
  await browser.close(); server.close();
}

(async () => {
  const solo = process.env.AUD_SOLO || "";
  if (!solo || solo === "puente") await puente();
  if (!solo || solo === "cuentas") await cuentas();
  if (!solo || solo === "navegador") await navegador();
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE LOS ARREGLOS DE SALA DEL 30/11 PASARON");
  process.exit(0);
})();
