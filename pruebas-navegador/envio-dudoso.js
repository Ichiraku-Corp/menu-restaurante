// Envío a cocina sin respuesta y lo anotado después (auditoría 31/12). Un 524 escondía un envío que sí llegó; la mesera anotaba
// otro plato y volvía a tocar «Enviar»: como la lista ya no era igual, salía todo con otro número y lo del primer envío se
// repetía (dos veces en la cuenta y en cocina). Ahora primero sale otra vez ese envío con su número (si ya había llegado, no se
// repite) y lo anotado después, aparte. Igual al guardar «sin enviar» al salir de la mesa.
// Uso: node pruebas-navegador/envio-dudoso.js   (necesita Playwright y Chromium)
"use strict";
const fs = require("fs"), path = require("path"), http = require("http");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp" };
const PUB = 8846;
const FOTOS = process.env.FOTOS_DIR || "";
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }
function servir(req, res) {
  const f = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" });
  // Como en GitHub la página es https: aquí (http) no se pide «upgrade-insecure-requests»
  if (path.extname(f) === ".html") return res.end(fs.readFileSync(f, "utf8").replace(/;\s*upgrade-insecure-requests/g, ""));
  fs.createReadStream(f).pipe(res);
}
const pin = async (pg, code) => { for (const k of code) await pg.click(`#pad [data-k="${k}"]`); };

(async () => {
  const srv = http.createServer(servir);
  await new Promise((r) => srv.listen(PUB, r));
  const browser = await chromium.launch({ args: ["--no-proxy-server", "--host-resolver-rules=MAP publico.prueba 127.0.0.1"] });
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 900 }, deviceScaleFactor: FOTOS ? 2 : 1 });
  const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
  await ctx.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript", body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8") }));
  await ctx.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
  const errores = [];
  const pg = await ctx.newPage();
  pg.on("pageerror", (e) => errores.push(e.message)); pg.on("dialog", (d) => d.accept().catch(() => {}));
  // Los platos de la cuenta abierta en la pantalla, en el servidor (simulado): «nombre estado» por plato
  const enServidor = () => pg.evaluate(() => window.__S.items.filter((i) => i.order_id === cur.order).map((i) => i.name + " " + i.status).sort().join(", "));
  const mesa = async (n) => { await pg.click('#areas [data-area="Tokio"]'); await pg.click('#areaBody [data-table] .num:text-is("' + n + '")'); await pg.waitForSelector("#orderView:not(.hidden)"); await pg.waitForTimeout(300); };
  const plato = async (nombre) => { await pg.click('#cats button:has-text("Entradas")'); await pg.click('#dishes button:has-text("' + nombre + '")'); };
  const enviar = async () => { await pg.waitForFunction(() => !document.getElementById("send").disabled, null, { timeout: 5000 }).catch(() => {}); await pg.click("#send"); await pg.waitForTimeout(700); };
  try {
    await pg.goto("http://publico.prueba:" + PUB + "/pos.html");
    await pg.fill("#devEmail", "tablet@ejemplo.test"); await pg.fill("#devPass", "x"); await pg.click("#device button");
    await pin(pg, "1111"); await pg.waitForSelector("#tablesView:not(.hidden)", { timeout: 5000 });

    // 1) El envío llegó pero la respuesta se perdió (524); se anota otro plato y se vuelve a tocar «Enviar»
    await mesa(2); await plato("Gyozas");
    const e0 = await pg.evaluate(() => (window.__ENVIAR || []).length);
    await pg.evaluate(() => { window.__PERDER = ["pos_enviar"]; });
    await enviar();
    ok(await enServidor() === "Gyozas enviado" && await pg.evaluate(() => cur.cart.length === 1), "el envío llegó a cocina, pero la tablet no lo sabe (el 524 escondió la respuesta): Gyozas sigue en la pantalla");
    await pg.evaluate(() => { window.__PERDER = []; const n = document.getElementById("notice"); if (n) n.classList.remove("show"); });
    await plato("Imo mochi");
    await enviar();
    ok(await enServidor() === "Gyozas enviado, Imo mochi enviado", "al volver a tocar «Enviar», Gyozas no se repite y sale Imo mochi (" + (await enServidor()) + ")");
    ok(await pg.evaluate(() => !cur.cart.length && !SR.dudoso), "la pantalla queda sin nada por enviar");
    ok(/lo del envío anterior ya estaba en cocina/.test(await pg.evaluate(() => document.getElementById("toast").textContent)), "y avisa que lo del envío anterior ya estaba en cocina");
    if (FOTOS) await pg.screenshot({ path: path.join(FOTOS, "10-envio-dudoso-ya-estaba.png") });
    ok(await pg.evaluate((n) => { const l = window.__ENVIAR.slice(n); return l.length === 3 && l[1].p_items.length === 1 && l[1].p_items[0].envio === l[0].p_items[0].envio && l[2].p_items[0].envio !== l[0].p_items[0].envio; }, e0),
      "lo del primer envío salió otra vez con su mismo número, y lo nuevo con otro");
    await pg.click("#back"); await pg.waitForTimeout(500);

    // 2) El envío no llegó (sin conexión); se anota más y se vuelve a tocar: sale todo una sola vez
    await mesa(4); await plato("Gyozas");
    await pg.evaluate(() => { window.__OFFLINE = true; });
    await enviar();
    ok(await enServidor() === "", "sin conexión el envío no llegó");
    await pg.evaluate(() => { window.__OFFLINE = false; const n = document.getElementById("notice"); if (n) n.classList.remove("show"); });
    await plato("Gyozas"); await plato("Imo mochi");
    await enviar();
    const cuanto = await pg.evaluate(() => { const c = {}; window.__S.items.filter((i) => i.order_id === cur.order).forEach((i) => { c[i.name + " " + i.status] = (c[i.name + " " + i.status] || 0) + i.qty; }); return JSON.stringify(c); });
    ok(cuanto === '{"Gyozas enviado":2,"Imo mochi enviado":1}',
      "al volver a tocar, sale el primer envío con su número y lo anotado después aparte: 2 Gyozas y 1 Imo mochi, una vez (" + cuanto + ")");
    await pg.click("#back"); await pg.waitForTimeout(500);

    // 3) Igual al salir de la mesa con «Guardar sin enviar»
    await mesa(6); await plato("Gyozas");
    await pg.evaluate(() => { window.__PERDER = ["pos_enviar"]; });
    await enviar();
    await pg.evaluate(() => { window.__PERDER = []; const n = document.getElementById("notice"); if (n) n.classList.remove("show"); });
    await plato("Imo mochi");
    await pg.click("#back"); await pg.waitForSelector("#askDlg[open]", { timeout: 3000 });
    await pg.click('#askBtns [data-askv="guardar"]'); await pg.waitForTimeout(800);
    ok(await pg.evaluate(() => window.__S.items.filter((i) => i.name === "Gyozas" && i.order_id === window.__S.orders.filter((o) => o.status === "abierta").slice(-1)[0].id).length) === 1 &&
       await pg.evaluate(() => { const o = window.__S.orders.filter((x) => x.status === "abierta").slice(-1)[0]; return window.__S.items.filter((i) => i.order_id === o.id).map((i) => i.name + " " + i.status).sort().join(", "); }) === "Gyozas enviado, Imo mochi pendiente",
      "al guardar «sin enviar», lo del envío que ya había llegado no se anota otra vez y lo nuevo queda «sin enviar»");
    ok(!errores.length, "sin errores en la página" + (errores.length ? ": " + errores.slice(0, 3).join(" | ") : ""));
  } catch (e) { fallos++; console.log("FALLÓ: " + (e && e.message)); }
  await browser.close(); srv.close();
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DEL ENVÍO SIN RESPUESTA PASARON");
  process.exit(0);
})();
