// La caja abierta desde la página de internet, recargada sin conexión (auditoría 31/12): antes salía la página de error de Chrome
// y ya no se llegaba a «Seguir por la laptop». pos-sw.js guarda la caja:
//  · sin red (o la red trancada), al recargar abre la última copia;
//  · con red, siempre la versión que da la red (nunca una copia vieja);
//  · los programas con versión (?v=…) salen de la copia sin pedirlos otra vez;
//  · la copia de la laptop (http) no lo usa.
// Uso: node pruebas-navegador/caja-sin-red.js   (necesita Playwright y Chromium)
"use strict";
const fs = require("fs"), path = require("path"), http = require("http");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml",
  ".png": "image/png", ".webp": "image/webp", ".webmanifest": "application/manifest+json" };
const PORT = 8857;
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }
async function esperar(pg, fn, arg, ms) {
  const fin = Date.now() + (ms || 5000);
  for (;;) {
    let v = false; try { v = await pg.evaluate(fn, arg); } catch (e) { v = false; }
    if (v) return v;
    if (Date.now() > fin) throw new Error("tiempo agotado esperando: " + String(fn).slice(0, 90));
    await new Promise((r) => setTimeout(r, 150));
  }
}
const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
const falso = "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8");
const red = { modo: "ok", marca: "", pedidos: [], colgados: [] };   // modo: ok · cortada (sin red) · trancada (no contesta)
// Vuelve la red: lo que quedó colgado se corta (como cuando se recupera la conexión)
function volver() { red.modo = "ok"; red.colgados.splice(0).forEach((s) => s.destroy()); }
const srv = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  red.pedidos.push(u.pathname + u.search);
  if (red.modo === "cortada") { req.socket.destroy(); return; }
  if (red.modo === "trancada") { red.colgados.push(req.socket); return; }   // nunca contesta
  if (/^\/vendor\/supabase-js-[^/]+\/supabase\.js$/.test(u.pathname)) { res.writeHead(200, { "Content-Type": "text/javascript" }); return res.end(falso); }
  if (/^\/vendor\/sentry-/.test(u.pathname)) { res.writeHead(200, { "Content-Type": "text/javascript" }); return res.end(""); }
  const f = path.join(ROOT, decodeURIComponent(u.pathname));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" });
  if (path.basename(f) === "pos.html") return res.end(fs.readFileSync(f, "utf8").replace("<title>", red.marca + "<title>"));
  fs.createReadStream(f).pipe(res);
});
const vista = (pg) => pg.evaluate(() => ({ caja: !!document.getElementById("device") && !!document.getElementById("pin"), titulo: document.title, url: location.href })).catch((e) => ({ error: e.message }));

(async () => {
  await new Promise((r) => srv.listen(PORT, r));
  const browser = await chromium.launch({ args: ["--no-proxy-server"] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1180, height: 900 }, deviceScaleFactor: process.env.FOTOS_DIR ? 2 : 1 });
    await ctx.addInitScript(() => { window.SW_PRUEBA = true; });   // (aquí es http://localhost; en GitHub es https)
    const pg = await ctx.newPage();
    pg.on("dialog", (d) => d.accept().catch(() => {}));
    await pg.goto("http://localhost:" + PORT + "/pos.html");
    await esperar(pg, () => !!navigator.serviceWorker && !!navigator.serviceWorker.controller, null, 15000);
    ok(true, "la caja queda atendida por su service worker");
    const guardado = await esperar(pg, async () => {
      const c = await caches.open("caja-v1"), ks = (await c.keys()).map((r) => r.url);
      return ks.some((u) => /\/pos\.html$/.test(u)) && ks.some((u) => /pos-base\.js\?v=[0-9a-f]+$/.test(u)) && ks.some((u) => /supabase\.js$/.test(u)) ? ks.length : 0;
    }, null, 10000);
    ok(guardado > 20, "guarda la página, sus programas y estilos (" + guardado + " archivos)");
    const alcance = await pg.evaluate(async () => (await navigator.serviceWorker.getRegistration()).scope);
    ok(/\/pos$/.test(alcance), "solo atiende la caja (alcance «" + alcance + "»), no la carta ni gestión");

    // Sin red: al recargar abre la caja guardada (no la página de error de Chrome)
    red.modo = "cortada";
    await pg.reload({ waitUntil: "load" }).catch(() => {});
    let v = await vista(pg);
    ok(v.caja && /Ichiraku/.test(v.titulo), "sin red, al recargar abre la caja guardada (" + JSON.stringify(v).slice(0, 120) + ")");
    ok(await pg.evaluate(() => typeof sb !== "undefined" && typeof srTraspaso === "function").catch(() => false), "con sus programas (y el botón «Seguir por la laptop» a mano)");
    if (process.env.FOTOS_DIR) await pg.screenshot({ path: path.join(process.env.FOTOS_DIR, "11-recarga-sin-red-abre-la-caja.png") }).catch(() => {});
    // La red trancada (no contesta): a los 5 s, la copia
    red.modo = "trancada"; red.pedidos = [];
    const t0 = Date.now();
    await pg.reload({ waitUntil: "load", timeout: 20000 }).catch(() => {});
    v = await vista(pg);
    ok(v.caja && Date.now() - t0 < 15000, "con la red trancada, a los pocos segundos abre la copia (" + Math.round((Date.now() - t0) / 1000) + " s)");

    // Vuelve la red con una versión nueva de la página: con red manda la red (nunca la copia vieja)
    volver(); red.marca = '<meta name="version-prueba" content="2">'; red.pedidos = [];
    await pg.reload({ waitUntil: "load" });
    ok(await pg.evaluate(() => !!document.querySelector('meta[name="version-prueba"]')), "con red, al recargar sale la versión nueva de la página (no la copia vieja)");
    ok(!red.pedidos.some((p) => /^\/pos-base\.js\?v=/.test(p)), "y los programas con versión salen de la copia (no se vuelven a pedir)");
    red.modo = "cortada";
    await pg.reload({ waitUntil: "load" }).catch(() => {});
    ok(await pg.evaluate(() => !!document.querySelector('meta[name="version-prueba"]')).catch(() => false), "sin red otra vez, la copia ya es la versión nueva");
    red.modo = "ok";
    await ctx.close();

    // La copia de la laptop (http, sin la marca de prueba) no lo usa
    const ctx2 = await browser.newContext();
    const lp = await ctx2.newPage();
    await lp.goto("http://127.0.0.1:" + PORT + "/pos.html");
    await lp.waitForTimeout(1500);
    ok((await lp.evaluate(async () => navigator.serviceWorker ? (await navigator.serviceWorker.getRegistrations()).length : 0)) === 0, "la copia de la laptop (http) no registra el service worker");
    await ctx2.close();
  } catch (e) { fallos++; console.log("FALLÓ: " + (e && e.message)); }
  await browser.close(); srv.close();
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE LA CAJA SIN RED AL RECARGAR PASARON");
  process.exit(0);
})();
