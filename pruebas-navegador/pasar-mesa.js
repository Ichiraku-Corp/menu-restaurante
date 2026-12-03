// «Pasar a otra mesera» (Edgar, 3/12): toda la mesa cuenta para quien la tiene, así que quien la abrió (o quien cobra)
// la puede pasar desde «Más opciones». En la lista no sale quien ya la tiene, y al pasarla el botón se le va a quien
// ya no la tiene (si no cobra). Uso: node pruebas-navegador/pasar-mesa.js
"use strict";
const fs = require("fs"), path = require("path"), http = require("http");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp" };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
});
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }
(async () => {
  await new Promise((r) => server.listen(0, r));
  const port = server.address().port, browser = await chromium.launch(), errores = [];
  const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
  const falso = fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8");
  try {
    const ctx = await browser.newContext({ viewport: { width: 601, height: 962 }, hasTouch: true });
    await ctx.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript", body: "window.__MENU=" + menu + ";" + falso }));
    await ctx.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
    const p = await ctx.newPage(); p.on("pageerror", (e) => errores.push(e.message));
    await p.goto("http://localhost:" + port + "/pos.html");
    await p.fill("#devEmail", "tablet@ejemplo.test"); await p.fill("#devPass", "x"); await p.click("#device button");
    for (const k of "1111") await p.click(`#pad [data-k="${k}"]`);   // la mesera (no cobra)
    await p.waitForSelector("#tablesView:not(.hidden)", { timeout: 8000 });
    await p.evaluate(() => { const d = document.querySelector("dialog[open]"); if (d) d.close(); });
    await p.click("#tablesView [data-table]");
    await p.waitForSelector("#orderView:not(.hidden)", { timeout: 8000 });
    if (!(await p.isVisible("#moreBtn"))) {   // en vertical el pedido abre en la carta
      if (await p.isVisible("#obToggle")) await p.click("#obToggle"); else await p.click("#toggleMenu");
      await p.waitForSelector("#moreBtn", { state: "visible", timeout: 5000 });
    }
    await p.click("#moreBtn");
    ok(await p.isVisible("#pasar"), "quien abrió la mesa ve «Pasar a otra mesera» en «Más opciones», enseguida");
    await p.click("#pasar"); await p.waitForSelector("#pasarDlg[open]");
    const lista = await p.$$eval("#pasarLista [data-a]", (bs) => bs.map((b) => b.dataset.n));
    ok(lista.length === 2 && !lista.includes("Mesera") && lista.includes("Ayudante"), "la lista trae al resto del personal con PIN, sin quien ya la tiene (" + lista.join(", ") + ")");
    ok(/la tiene Mesera/.test(await p.textContent("#pasarTxt")), "dice quién la tiene ahora");
    const id = await p.evaluate(() => window.__S.orders[window.__S.orders.length - 1].id);
    await p.click('#pasarLista [data-n="Ayudante"]');
    await p.waitForSelector("#pasarDlg[open]", { state: "detached", timeout: 5000 });
    ok(await p.evaluate((oid) => window.__S.orders.find((o) => o.id === oid).opened_by_id === 3, id), "la mesa queda de Ayudante");
    ok(/pasada a Ayudante/.test(await p.textContent("#toast")), "avisa «Mesa pasada a Ayudante»");
    await p.waitForTimeout(500);
    ok(!(await p.isVisible("#pasar")), "a quien ya no la tiene (y no cobra) se le va el botón");
    ok(!errores.length, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
  } finally { await browser.close(); server.close(); }
  if (fallos) { console.log(fallos + " FALLARON"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE PASAR LA MESA PASARON");
})();
