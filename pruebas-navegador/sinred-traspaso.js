// Traspaso a la laptop (30/12): con el servidor caído, la tablet abierta desde internet pasa con un toque a la caja de la
// laptop (otra pestaña, otro origen) con la llave, la carta, el personal y los PIN ya usados; allá se sigue sin internet y,
// cuando vuelve el servidor, el libro de esa pestaña vuelve a la de siempre, que lo entrega a la base.
// La noche del 29/12 el servidor estuvo caído 3 h 14 min y ninguna tablet pudo seguir: todas estaban abiertas desde internet.
// Uso: node pruebas-navegador/sinred-traspaso.js   (necesita Playwright y Chromium)
"use strict";
async function esperar(pg, fn, arg, ms) {
  const fin = Date.now() + (ms || 5000);
  while (!(await pg.evaluate(fn, arg))) { if (Date.now() > fin) throw new Error("tiempo agotado esperando: " + String(fn).slice(0, 90)); await pg.waitForTimeout(100); }
}
const fs = require("fs");
const path = require("path");
const http = require("http");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp" };
const PUB = 8833, LAP = 8834, OTRO = 8835;
const enviados = [], cobros = [], pagosExtra = [];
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
    json(404, {});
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

(async () => {
  const servers = [http.createServer(estatico), http.createServer(laptop), http.createServer(estatico)];
  await Promise.all([[servers[0], PUB], [servers[1], LAP], [servers[2], OTRO]].map(([s, p]) => new Promise((r) => s.listen(p, r))));
  // «publico.prueba» hace de la página de internet (no es una dirección local); 127.0.0.1 es la laptop
  const browser = await chromium.launch({ args: ["--no-proxy-server", "--host-resolver-rules=MAP publico.prueba 127.0.0.1, MAP otro.prueba 127.0.0.1"] });
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 900 } });
  const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
  const falso = fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8").replace("ips:['192.168.0.122'], port:8080", "ips:['127.0.0.1'], port:" + LAP);
  if (falso.indexOf("ips:['127.0.0.1']") < 0) { console.log("FALLÓ: no se pudo ajustar la dirección de la laptop en el Supabase simulado"); process.exit(1); }
  await ctx.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript", body: "window.__MENU=" + menu + ";" + falso }));
  await ctx.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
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

    // El servidor se tranca (cada pedido se corta por tiempo, como el 29/12): también cuenta como caído y trae el botón
    await page.evaluate(() => { window.__LENTO = true; refreshState().catch(() => {}); });
    await page.waitForSelector("#srSeguir", { timeout: 5000 });
    ok(true, "con el servidor trancado (las esperas se cortan) también sale el botón «Seguir por la laptop»");
    // Y después se cae del todo
    await page.evaluate(() => { window.__LENTO = false; window.__OFFLINE = true; refreshState().catch(() => {}); });
    await page.waitForSelector("#srSeguir", { timeout: 5000 });
    const aviso = await page.textContent("#srBar");
    ok(/Sin conexión con el servidor/.test(aviso) && /Plan B/.test(aviso), "sin servidor, la página de internet avisa y ofrece «Seguir por la laptop» (o el Plan B)");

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
    ok(/Sin internet/.test(await pop.textContent("#srBar")), "en la laptop entra con su PIN y sigue sin internet por la laptop");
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

    // Vuelve el servidor: la pestaña de la laptop (sin cuenta de sala) devuelve el libro a la de siempre, que lo entrega
    await pop.evaluate(() => { window.__OFFLINE = false; });
    await esperar(pop, () => /Volvió el servidor/.test(document.getElementById("srBar").textContent), null, 12000);
    ok(true, "en la laptop avisa que volvió el servidor y que se vuelve a la pestaña de siempre");
    const errLap = await pop.evaluate(() => sb.rpc("pos_send", { p_order: -1 }).then((r) => r.error && r.error.message));
    ok(/Volvió el servidor/.test(errLap || "") && enviados.length === 1, "la pestaña de la laptop ya no anota nada: dice que se siga en la de siempre");
    await esperar(page, () => SR.syncing === 2, null, 12000);
    ok(true, "la pestaña de siempre recibe lo que la laptop todavía no subió (1 comanda y 1 cobro)");
    await esperar(page, () => JSON.parse(localStorage.getItem("sr-libro") || "[]").length === 1, null, 5000);
    ok(true, "el libro pasa a la pestaña de siempre");
    await esperar(pop, () => JSON.parse(localStorage.getItem("sr-libro") || "[]").length === 0, null, 5000);
    ok(true, "y se borra de la pestaña de la laptop cuando la otra lo confirma");
    await page.evaluate(() => { window.__OFFLINE = false; });
    await esperar(page, () => (window.__libro || []).length === 1 && !document.body.classList.contains("sinred"), null, 12000);
    ok(true, "la pestaña de siempre sale de la pausa y entrega el libro a la base");
    ok(/La laptop está subiendo/.test(await page.textContent("#srBar")), "y avisa que la laptop está subiendo lo hecho sin internet");
    const errPago = await page.evaluate(() => sb.rpc("pos_pay", { p_order: 501, p_method: "efectivo", p_amount: 1 }).then((r) => r.error && r.error.message));
    ok(/ya se cobró sin internet/.test(errPago || ""), "no deja cobrar otra vez una cuenta que se cobró por la laptop mientras se sube");
    const errMesa = await page.evaluate((t) => sb.rpc("pos_open", { p_table: t }).then((r) => r.error && r.error.message), mesaFeria);
    ok(/se atendió por la laptop/.test(errMesa || ""), "ni abre otra cuenta en la mesa que se atendió por la laptop");
    enviados.length = 0; pagosExtra.length = 0;   // la laptop terminó de subir
    await esperar(page, () => SR.syncing === 0 && !/La laptop está subiendo/.test(document.getElementById("srBar").textContent), null, 15000);
    ok(true, "cuando la laptop termina de subir, el aviso se quita y ya se puede cobrar");

    // 5) Se vuelve a caer: un segundo toque vuelve a pasar los datos (antes la pestaña ya abierta no se recargaba)
    const antes = Number(await ls(pop, "sr-traspaso")) || 0;
    await page.evaluate(() => { window.__OFFLINE = true; refreshState().catch(() => {}); });
    await page.waitForSelector("#srSeguir", { timeout: 15000 });
    await page.click("#srSeguir");
    // La pestaña de la laptop se recarga dos veces (al llegar y al guardar): se pregunta tolerando la recarga
    for (let fin = Date.now() + 20000, listo = false; !listo; ) {
      listo = await pop.evaluate((a) => Number(localStorage.getItem("sr-traspaso")) > a, antes).catch(() => false);
      if (!listo) { if (Date.now() > fin) throw new Error("tiempo agotado esperando el segundo traspaso"); await new Promise((r) => setTimeout(r, 150)); }
    }
    await pop.waitForLoadState("load");
    await pop.waitForSelector("#pin:not(.hidden)", { timeout: 15000 });
    ok(true, "un segundo toque del botón vuelve a abrir la caja de la laptop con lo guardado");
    ok(!errores.length, "sin errores en las páginas" + (errores.length ? ": " + errores.slice(0, 3).join(" | ") : ""));
  } catch (e) { fallos++; console.log("FALLÓ: " + e.message); }
  await browser.close(); servers.forEach((s) => s.close());
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DEL TRASPASO A LA LAPTOP PASARON");
  process.exit(0);
})();
