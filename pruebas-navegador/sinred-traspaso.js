// Traspaso a la laptop (30/12): con el servidor caído, la tablet abierta desde internet pasa con un toque a la caja de la
// laptop (otra pestaña, otro origen) con la llave, la carta, el personal y los PIN ya usados; allá se sigue sin internet y,
// cuando vuelve el servidor, el libro de esa pestaña vuelve a la de siempre, que lo entrega a la base.
// La noche del 29/12 el servidor estuvo caído 3 h 14 min y ninguna tablet pudo seguir: todas estaban abiertas desde internet.
// Auditoría del 31/12: la pestaña de la laptop dice cuánto le falta subir y que no se cierre hasta «0 pendientes»; una cuenta
// con algo por subir no se cobra ni saca precuenta (aquí y, con el aviso de la base, desde otra tablet); el botón prueba cada
// dirección de la laptop y dice cuál; lo anotado en la pantalla y un envío a cocina sin respuesta pasan a la laptop con su número;
// y el libro de la pestaña de la laptop queda en la laptop (no depende de la pestaña de siempre).
// Uso: node pruebas-navegador/sinred-traspaso.js   (necesita Playwright y Chromium)
"use strict";
async function esperar(pg, fn, arg, ms) {
  const fin = Date.now() + (ms || 5000);
  for (;;) {
    let v = false; try { v = await pg.evaluate(fn, arg); } catch (e) { v = false; }   // (tolera que la página se esté recargando)
    if (v) return v;
    if (Date.now() > fin) throw new Error("tiempo agotado esperando: " + String(fn).slice(0, 90));
    await new Promise((r) => setTimeout(r, 120));
  }
}
const fs = require("fs");
const path = require("path");
const http = require("http");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp" };
const PUB = 8833, LAP = 8834, OTRO = 8835;
const enviados = [], cobros = [], pagosExtra = [], libroLaptop = [], libroEntregado = new Set();
let libroActivo = false;   // al principio, un puente viejo (sin /api/sinred/libro): el libro vuelve por la pestaña de siempre
const FOTOS = process.env.FOTOS_DIR || "";
function estatico(req, res) {
  const f = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" });
  // Como hace el puente: en http no se pide «upgrade-insecure-requests» (en GitHub la página ya es https)
  if (path.extname(f) === ".html") return res.end(fs.readFileSync(f, "utf8").replace(/;\s*upgrade-insecure-requests/g, ""));
  fs.createReadStream(f).pipe(res);
}
// La laptop: sirve la caja y el puente sin internet (simulado)
function laptop(req, res) {
  const u = new URL(req.url, "http://x");
  if (!u.pathname.startsWith("/api/sinred/")) return estatico(req, res);
  const json = (st, o) => { res.writeHead(st, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
  if (u.pathname === "/api/sinred/hola") return json(200, { ok: true });
  if (req.headers["x-sinred"] !== "llave-de-prueba") return json(403, { ok: false, error: "sin llave" });
  let body = ""; req.on("data", (d) => { body += d; });
  req.on("end", () => {
    if (u.pathname === "/api/sinred/estado") return json(200, { ok: true, online: false, pendientes: enviados.length + cobros.length });
    if (u.pathname === "/api/sinred/enviar") { enviados.push(JSON.parse(body)); return json(200, { ok: true, impreso: true }); }
    if (u.pathname === "/api/sinred/cobrar") { cobros.push(JSON.parse(body)); return json(200, { ok: true, impreso: true }); }
    if (u.pathname === "/api/sinred/pedidos") return json(200, { ok: true,
      pedidos: enviados.map((x) => ({ type: "comanda", uuid: x.uuid, at: new Date().toISOString(), emp_name: x.emp_name, order: x.order, items: x.items }))
        .concat(pagosExtra.map((x) => ({ type: "pago", uuid: x.uuid, at: new Date().toISOString(), order: x.order }))) });
    if (u.pathname === "/api/sinred/libro" && libroActivo) {
      const b = JSON.parse(body), ent = [];
      (b.items || []).forEach((i) => { if (libroEntregado.has(i.uuid)) ent.push(i.uuid); else if (!libroLaptop.some((x) => x.uuid === i.uuid)) libroLaptop.push(Object.assign({ device: b.device }, i)); });
      return json(200, { ok: true, guardados: 0, entregados: ent });
    }
    json(404, { ok: false, error: "No encontrado" });
  });
}
let fallos = 0;
function ok(cond, msg) { if (cond) console.log("ok: " + msg); else { fallos++; console.log("FALLÓ: " + msg); } }
async function feriaCliente(pg) {
  if (!(await pg.waitForSelector("#cliDlg[open]", { timeout: 1500 }).catch(() => null))) return false;
  await pg.fill("#cQ", "04140001122"); await pg.waitForSelector("#cName:visible, #cFicha:visible");
  if (await pg.isVisible("#cName")) await pg.fill("#cName", "Cliente Feria");
  await pg.click("#cOk"); await pg.waitForSelector("#cliDlg:not([open])", { timeout: 3000 }).catch(() => null); await pg.waitForTimeout(150);
  return true;
}
const pin = async (pg, code) => { for (const k of code) await pg.click(`#pad [data-k="${k}"]`); };
const ls = (pg, k) => pg.evaluate((x) => localStorage.getItem(x), k);
const barra = (pg) => pg.evaluate(() => (document.getElementById("srBar") || {}).textContent || "");
async function foto(pg, nombre) { if (FOTOS) await pg.screenshot({ path: path.join(FOTOS, nombre + ".png") }).catch(() => {}); }

(async () => {
  const servers = [http.createServer(estatico), http.createServer(laptop), http.createServer(estatico)];
  await Promise.all([[servers[0], PUB], [servers[1], LAP], [servers[2], OTRO]].map(([s, p]) => new Promise((r) => s.listen(p, r))));
  // «publico.prueba» hace de la página de internet (no es una dirección local); 127.0.0.1 es la laptop; «laptop-apagada.prueba»
  // es otra dirección de la laptop que no contesta
  const browser = await chromium.launch({ args: ["--no-proxy-server", "--host-resolver-rules=MAP publico.prueba 127.0.0.1, MAP otro.prueba 127.0.0.1, MAP laptop-apagada.prueba ~NOTFOUND"] });
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 900 }, deviceScaleFactor: FOTOS ? 2 : 1 });
  const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
  const falso = fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8").replace("ips:['192.168.0.122'], port:8080", "ips:['127.0.0.1'], port:" + LAP);
  if (falso.indexOf("ips:['127.0.0.1']") < 0) { console.log("FALLÓ: no se pudo ajustar la dirección de la laptop en el Supabase simulado"); process.exit(1); }
  const rutas = async (c) => {
    await c.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript", body: "window.__MENU=" + menu + ";" + falso }));
    await c.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
  };
  await rutas(ctx);
  // En la laptop el servidor sigue caído y la página oficial (aquí) es «publico.prueba»
  await ctx.addInitScript((a) => { if (location.port === String(a.lap)) { window.__OFFLINE = true; window.SR_PUB = [a.pub]; } }, { lap: LAP, pub: "http://publico.prueba:" + PUB });
  const errores = [];
  ctx.on("page", (p) => { p.on("pageerror", (e) => errores.push(e.message)); p.on("dialog", (d) => d.accept().catch(() => {})); });
  const page = await ctx.newPage();

  try {
    // Con internet, desde la página de internet
    await page.goto("http://publico.prueba:" + PUB + "/pos.html");
    await page.fill("#devEmail", "tablet@ejemplo.test"); await page.fill("#devPass", "x"); await page.click("#device button");
    await pin(page, "1111"); await page.waitForSelector("#tablesView:not(.hidden)", { timeout: 5000 });
    await esperar(page, () => !!localStorage.getItem("sr-url"), null, 5000);
    ok(JSON.parse(await ls(page, "sr-url")) === "http://127.0.0.1:" + LAP + "/pos.html", "con internet, la tablet guarda la dirección de la laptop (la primera que informa el puente)");
    const equipoId = await ls(page, "pos-equipo-id");

    // El servidor se tranca (cada pedido se corta por tiempo, como el 29/12): dos esperas cortadas seguidas cuentan como caído
    await page.evaluate(() => { window.__LENTO = true; refreshState().catch(() => {}); });
    await page.waitForTimeout(300);
    await page.evaluate(() => { refreshState().catch(() => {}); });
    await page.waitForSelector("#srSeguir", { timeout: 5000 });
    ok(/tarda demasiado en responder/.test(await barra(page)), "con el servidor trancado (dos esperas cortadas seguidas) sale el botón «Seguir por la laptop» y dice que el sistema tarda demasiado");
    // Y después se cae del todo
    await page.evaluate(() => { window.__LENTO = false; window.__OFFLINE = true; SR.lastTry = 0; refreshState().catch(() => {}); });
    await esperar(page, () => /Sin conexión con el sistema/.test(document.getElementById("srBar").textContent), null, 5000);
    const aviso = await barra(page);
    ok(/Sin conexión con el sistema/.test(aviso) && /Plan B/.test(aviso) && /Laptop de caja: 127\.0\.0\.1/.test(aviso), "sin servidor, la página de internet avisa, ofrece «Seguir por la laptop» (o el Plan B) y dice qué dirección de la laptop usa");
    await foto(page, "01-boton-seguir-por-la-laptop");

    // Un toque: se abre la caja de la laptop con lo guardado
    const [pop] = await Promise.all([ctx.waitForEvent("page"), page.click("#srSeguir")]);
    await pop.waitForURL(new RegExp("^http://127\\.0\\.0\\.1:" + LAP + "/pos\\.html\\?t=\\d+$"), { timeout: 20000 });   // sin «#traspaso»
    await pop.waitForSelector("#pin:not(.hidden)", { timeout: 15000 });
    ok(true, "la pestaña de la laptop se vuelve a cargar sin «#traspaso» y muestra el teclado del PIN (sin pedir la cuenta de sala)");
    ok(await ls(pop, "sr-token") === '"llave-de-prueba"', "la pestaña de la laptop recibe la llave de la caja");
    ok(await ls(pop, "pos-equipo-id") === equipoId, "el equipo sigue siendo el mismo (mismo nombre y número en el sistema)");
    ok(!!JSON.parse(await ls(pop, "sr-pins") || "{}")["1"], "recibe el PIN de quien ya entró en la tablet (cifrado)");
    await esperar(page, () => /Sigue en la pestaña de la laptop/.test(document.getElementById("srBar").textContent), null, 5000);
    ok(true, "la pestaña de internet queda en pausa y lo dice");

    // Allá se trabaja sin internet: PIN, pedido a cocina por la laptop
    await pin(pop, "1111"); await pop.waitForSelector("#tablesView:not(.hidden)", { timeout: 8000 });
    ok(/Sin internet/.test(await barra(pop)), "en la laptop entra con su PIN y sigue sin internet por la laptop");
    await pop.click('#areas [data-area="Feria"]'); await pop.click('#areaBody [data-table] .num:text-is("4")'); await pop.waitForSelector("#orderView:not(.hidden)"); await feriaCliente(pop);
    await pop.click('#cats button:has-text("Entradas")'); await pop.click('#dishes button:has-text("Gyozas")'); await pop.click("#send"); await pop.waitForTimeout(600);
    ok(enviados.length === 1 && enviados[0].items[0].name === "Gyozas" && enviados[0].emp === 1, "el pedido llega a la laptop (sale en cocina) con quién lo pidió");
    ok(JSON.parse(await ls(pop, "sr-libro") || "[]").length === 1, "queda anotado en el libro de la pestaña de la laptop");
    const mesaFeria = enviados[0].order.table_id;
    pagosExtra.push({ uuid: "srprueba-pago-501", order: { id: 501, table_id: 999, label: "Edo 9" } });   // un cobro sin internet que la laptop aún no sube

    // Otra página no puede meterle datos a la caja de la laptop
    const otra = await ctx.newPage();
    await otra.goto("http://otro.prueba:" + OTRO + "/data/menu.json");
    const [pop2] = await Promise.all([ctx.waitForEvent("page"), otra.evaluate((u) => { window.__w = window.open(u + "#traspaso", "intruso"); }, "http://127.0.0.1:" + LAP + "/pos.html")]);
    await pop2.waitForLoadState("load"); await otra.waitForTimeout(1500);
    await otra.evaluate(() => window.__w.postMessage({ tipo: "traspaso", datos: { sr: { token: "llave-falsa" }, equipoId: "intruso0001" } }, "*"));
    await otra.waitForTimeout(800);
    ok(await ls(pop, "sr-token") === '"llave-de-prueba"' && await ls(pop, "pos-equipo-id") === equipoId, "un traspaso desde otra página se ignora (la llave y el equipo no cambian)");
    await pop2.close(); await otra.close();

    // Vuelve el servidor (dos respuestas rápidas seguidas): la pestaña de la laptop dice cuánto le falta subir y que no se cierre
    await pop.evaluate(() => { window.__OFFLINE = false; });
    await esperar(pop, () => /Volvió el servidor/.test(document.getElementById("srBar").textContent), null, 25000);
    const bl = await barra(pop);
    ok(/2 pendientes/.test(bl) && /No cierres esta pestaña hasta que diga «0 pendientes»/.test(bl), "en la laptop avisa que volvió el servidor, cuánto falta subir (2 pendientes) y que no se cierre hasta «0 pendientes»");
    await foto(pop, "02-laptop-volvio-2-pendientes");
    const errLap = await pop.evaluate(() => sb.rpc("pos_send", { p_order: -1 }).then((r) => r.error && r.error.message));
    ok(/Volvió el servidor/.test(errLap || "") && /0 pendientes/.test(errLap || "") && enviados.length === 1, "la pestaña de la laptop ya no anota nada: dice que se siga en la de siempre");
    await esperar(page, () => SR.syncing === 2, null, 12000);
    ok(true, "la pestaña de siempre recibe lo que la laptop todavía no subió (1 comanda y 1 cobro)");
    await esperar(page, () => JSON.parse(localStorage.getItem("sr-libro") || "[]").length === 1, null, 5000);
    ok(true, "con un puente viejo, el libro pasa a la pestaña de siempre");
    await esperar(pop, () => JSON.parse(localStorage.getItem("sr-libro") || "[]").length === 0, null, 5000);
    ok(true, "y se borra de la pestaña de la laptop cuando la otra lo confirma");
    await page.evaluate(() => { window.__OFFLINE = false; });
    await esperar(page, () => (window.__libro || []).length === 1 && !document.body.classList.contains("sinred"), null, 25000);
    ok(true, "la pestaña de siempre sale de la pausa y entrega el libro a la base");
    ok(/La laptop está subiendo/.test(await barra(page)), "y avisa que la laptop está subiendo lo hecho sin internet");
    const errPago = await page.evaluate(() => sb.rpc("pos_pay", { p_order: 501, p_method: "efectivo", p_amount: 1 }).then((r) => r.error && r.error.message));
    ok(/ya se cobró sin internet/.test(errPago || "") && /no la cobres otra vez/.test(errPago || ""), "no deja cobrar otra vez una cuenta que se cobró por la laptop mientras se sube");
    const errMesa = await page.evaluate((t) => sb.rpc("pos_open", { p_table: t }).then((r) => r.error && r.error.message), mesaFeria);
    ok(/se atendió por la laptop/.test(errMesa || ""), "ni abre otra cuenta en la mesa que se atendió por la laptop");
    // Una cuenta abierta con internet en esa mesa (la abrió otra tablet): no se cobra ni sale su precuenta hasta que suban los platos
    await page.evaluate((t) => { ST.orders.push({ id: 777, table_id: t, kind: "mesa", label: "Feria 4", total: 10, paid: 0 }); }, mesaFeria);
    const errCob = await page.evaluate(() => sb.rpc("pos_pay", { p_order: 777 }).then((r) => r.error && r.error.message));
    const errPre = await page.evaluate(() => sb.rpc("pos_precuenta", { p_order: 777 }).then((r) => r.error && r.error.message));
    ok(/platos pedidos sin internet/.test(errCob || "") && /quedarían sin cobrar/.test(errCob || "") && /la precuenta saldría sin ellos/.test(errPre || ""),
      "una cuenta de esa mesa no se cobra (quedarían platos sin cobrar) ni saca la precuenta mientras la laptop sube sus platos");
    await page.evaluate(() => { ST.orders = ST.orders.filter((o) => o.id !== 777); });
    enviados.length = 0; pagosExtra.length = 0;   // la laptop terminó de subir
    await esperar(page, () => SR.syncing === 0 && !/La laptop está subiendo/.test(document.getElementById("srBar").textContent), null, 15000);
    ok(true, "cuando la laptop termina de subir, el aviso se quita y ya se puede cobrar");
    await esperar(pop, () => /0 pendientes/.test(document.getElementById("srBar").textContent), null, 12000);
    ok(/Ya puedes cerrar esta pestaña/.test(await barra(pop)), "y la pestaña de la laptop dice «0 pendientes»: ya se puede cerrar");
    await foto(pop, "03-laptop-0-pendientes");

    // Otra tablet (que no hizo el traspaso) intenta cobrar una cuenta que la laptop cobró y todavía no sube: la base no la deja
    const ctx2 = await browser.newContext({ viewport: { width: 1180, height: 900 }, deviceScaleFactor: FOTOS ? 2 : 1 });
    await rutas(ctx2); ctx2.on("page", (p) => { p.on("pageerror", (e) => errores.push(e.message)); p.on("dialog", (d) => d.accept().catch(() => {})); });
    const t2 = await ctx2.newPage();
    await t2.goto("http://publico.prueba:" + PUB + "/pos.html");
    await t2.fill("#devEmail", "tablet@ejemplo.test"); await t2.fill("#devPass", "x"); await t2.click("#device button");
    await pin(t2, "2222"); await t2.waitForSelector("#tablesView:not(.hidden)", { timeout: 5000 });
    await t2.evaluate(() => { window.__S.session = { id: 1, opened_at: new Date().toISOString(), opened_by: "Cajera" }; });
    await t2.click('#areas [data-area="Tokio"]'); await t2.click('#areaBody [data-table] .num:text-is("5")'); await t2.waitForSelector("#orderView:not(.hidden)");
    await t2.click('#cats button:has-text("Entradas")'); await t2.click('#dishes button:has-text("Gyozas")'); await t2.click("#send"); await t2.waitForTimeout(700);
    const o5 = await t2.evaluate(() => cur.order);
    await t2.evaluate((id) => { window.__S.pendLaptop = [{ uuid: "srprueba-pago-777", type: "pago", order: { id: id, label: "Tokio 5" } }]; }, o5);
    await t2.click("#pay"); await t2.waitForTimeout(500);
    if (await t2.isVisible("#cliDlg")) { await t2.fill("#cQ", "04241112233"); await t2.waitForSelector("#cName:visible, #cFicha:visible"); if (await t2.isVisible("#cName")) await t2.fill("#cName", "Cliente Inventado"); await t2.click("#cOk"); }
    await t2.waitForSelector("#payDlg[open]", { timeout: 8000 });
    await t2.click('#payMethods [data-m="efectivo_usd"]'); await t2.click('#payLines [data-bill="20"]').catch(() => {}); await t2.click('#changeCur [data-cur="REF"]').catch(() => {});
    await t2.click("#payOk"); await t2.waitForTimeout(1200);
    const errT2 = await t2.evaluate(() => (document.getElementById("payErr") || {}).textContent || "");
    ok(/ya se cobró sin internet/.test(errT2) && await t2.evaluate(() => window.__S.payments.length === 0),
      "otra tablet no cobra otra vez una cuenta que la laptop cobró y todavía no subió: la base lo frena y la tablet lo dice");
    await foto(t2, "04-otra-tablet-cobro-frenado");
    await ctx2.close();

    // 5) Se vuelve a caer, ahora con algo en camino a cocina: la mesera tenía Tokio 3 abierta y tocó «Enviar» (sin respuesta) y
    // después anotó otro plato. Además la laptop tiene otra dirección que no contesta y un puente nuevo (con el libro).
    libroActivo = true;
    await page.evaluate((lap) => {
      localStorage.removeItem("sr-url-buena");
      window.__R.pos_lan_token = function () { return { token: "llave-de-prueba", ips: ["laptop-apagada.prueba", "127.0.0.1"], port: lap }; };
      srTokenAt = 0; srLanToken();
    }, LAP);
    await esperar(page, () => (JSON.parse(localStorage.getItem("sr-urls") || "[]") || []).length === 2, null, 5000);
    ok(true, "guarda las dos direcciones de la laptop");
    await page.click('#areas [data-area="Tokio"]'); await page.click('#areaBody [data-table] .num:text-is("3")'); await page.waitForSelector("#orderView:not(.hidden)");
    await page.click('#cats button:has-text("Entradas")'); await page.click('#dishes button:has-text("Gyozas")');
    await page.evaluate(() => { window.__COLGAR = ["pos_enviar"]; });
    await page.click("#send"); await page.waitForTimeout(300);
    const e1 = await page.evaluate(() => SR.dudoso && SR.dudoso.envio);
    await page.click('#dishes button:has-text("Imo mochi")'); await page.waitForTimeout(200);
    await page.evaluate(() => { window.__OFFLINE = true; SR.lastTry = 0; refreshState().catch(() => {}); });
    await page.waitForSelector("#srSeguir", { timeout: 15000 });
    ok(/Laptop de caja: laptop-apagada\.prueba/.test(await barra(page)), "el botón dice con qué dirección de la laptop va a probar");
    const antes = Number(await ls(pop, "sr-traspaso")) || 0;
    await page.click("#srSeguir");
    await esperar(page, () => !!document.getElementById("srOtra"), null, 5000);
    ok(/Abriendo la caja de la laptop \(laptop-apagada\.prueba\)/.test(await barra(page)), "mientras abre, dice qué dirección está probando y ofrece la otra");
    await foto(page, "05-probando-direccion");
    await page.waitForTimeout(2600);   // (un doble toque enseguida no cambia la dirección)
    await page.click("#srOtra");
    // La pestaña de la laptop se recarga dos veces (al llegar y al guardar): se pregunta tolerando la recarga
    await esperar(pop, (a) => Number(localStorage.getItem("sr-traspaso")) > a, antes, 20000);
    await pop.waitForLoadState("load");
    await pop.waitForSelector("#pin:not(.hidden)", { timeout: 15000 });
    ok(true, "con la otra dirección, el segundo toque vuelve a abrir la caja de la laptop con lo guardado");
    // (la respuesta de la laptop llega a esta pestaña un momento después: se espera, no se mira una sola vez)
    ok(await esperar(page, (u) => JSON.parse(localStorage.getItem("sr-url-buena") || "null") === u, "http://127.0.0.1:" + LAP + "/pos.html", 10000).catch(() => false),
      "y la próxima vez prueba primero la que funcionó");
    await esperar(page, () => !cur.order && !cur.cart.length && !SR.dudoso, null, 10000);
    ok(true, "lo anotado y el envío sin respuesta salen de la pestaña de siempre (pasaron a la laptop)");
    await pin(pop, "1111"); await pop.waitForSelector("#tablesView:not(.hidden)", { timeout: 8000 });
    await esperar(pop, () => /pasó a esta pestaña como «sin enviar»/.test((document.getElementById("notice") || {}).textContent || ""), null, 5000);
    ok(true, "al entrar en la laptop, avisa que lo anotado en la otra pestaña está aquí «sin enviar»");
    await foto(pop, "06-laptop-recibe-lo-anotado");
    await pop.click('#areas [data-area="Tokio"]'); await pop.click('#areaBody [data-table] .num:text-is("3")'); await pop.waitForSelector("#orderView:not(.hidden)");
    await pop.waitForTimeout(500);
    const pend = await pop.evaluate(() => (cur.data.items || []).filter((i) => i.status === "pendiente").map((i) => i.name).join(","));
    ok(pend === "Gyozas,Imo mochi", "en la mesa están los dos platos «sin enviar» (" + pend + ")");
    const n0 = enviados.length;
    await pop.click("#send"); await pop.waitForTimeout(900);
    const nuevos = enviados.slice(n0);
    ok(nuevos.length === 2 && nuevos[0].uuid === e1 && nuevos[0].items.map((i) => i.name).join() === "Gyozas" && nuevos[1].uuid !== e1 && nuevos[1].items.map((i) => i.name).join() === "Imo mochi",
      "el envío sin respuesta sale por la laptop con su mismo número (si había llegado, al subirlo no se repite) y lo anotado después, aparte");
    // El envío que estaba en camino llega tarde al servidor: con el mismo número que el de la laptop
    await page.evaluate(() => { window.__OFFLINE = false; window.__COLGAR = []; window.__soltar(); });
    await page.waitForTimeout(400);
    ok(await page.evaluate((e) => window.__S.items.filter((i) => i.envio === e).map((i) => i.name).join(), e1) === "Gyozas", "el envío que estaba en camino llega tarde con ese mismo número");
    // El libro de la pestaña de la laptop queda en la laptop, aunque la pestaña de siempre ya no esté
    await pop.evaluate(() => { window.opener = null; });
    for (let fin = Date.now() + 20000; !libroLaptop.some((x) => x.uuid === e1) && Date.now() < fin; ) await new Promise((r) => setTimeout(r, 200));
    ok(libroLaptop.some((x) => x.uuid === e1) && libroLaptop.some((x) => x.uuid === nuevos[1].uuid), "la pestaña de la laptop le deja su libro a la laptop (sin depender de la pestaña de siempre)");
    libroLaptop.forEach((x) => libroEntregado.add(x.uuid));   // la laptop lo entregó a la base
    await esperar(pop, () => JSON.parse(localStorage.getItem("sr-libro") || "[]").length === 0, null, 20000);
    ok(true, "cuando la laptop lo entrega a la base, se borra de la tablet");
    ok(!errores.length, "sin errores en las páginas" + (errores.length ? ": " + errores.slice(0, 3).join(" | ") : ""));
  } catch (e) { fallos++; console.log("FALLÓ: " + e.message); }
  await browser.close(); servers.forEach((s) => s.close());
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DEL TRASPASO A LA LAPTOP PASARON");
  process.exit(0);
})();
