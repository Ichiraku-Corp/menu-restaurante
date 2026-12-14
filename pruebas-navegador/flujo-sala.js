// Propuestas de flujo de la revisión del 14/12 en la tablet de sala:
//  B2 · «Mesas» con platos sin enviar pregunta: «Enviar a cocina y salir» (lo principal), «Guardar sin enviar» o seguir aquí.
//  B3 · el «−» de la última unidad pregunta antes de quitar el plato (y sus extras); el toque del «+» y «−» es más grande.
//  B4 · los avisos verdes se van solos (con una barrita); los rojos quedan hasta «Entendido».
// Uso: node pruebas-navegador/flujo-sala.js
"use strict";
const fs = require("fs"), path = require("path"), http = require("http"), { chromium } = require("playwright");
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
  await new Promise((r) => server.listen(8813, r));
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true })).newPage();
  const errores = []; page.on("pageerror", (e) => errores.push(e.message));
  const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
  await page.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8") }));
  await page.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
  const S = (fn, a) => page.evaluate(fn, a);
  const lineas = () => page.locator("#lines .line.new").count();
  const abrirMesa = async (n) => {
    await page.click(`#areaBody [data-table] .num:text-is("${n}")`); await page.waitForSelector("#orderView:not(.hidden)");
    if (await page.waitForSelector("#cliDlg[open]", { timeout: 1200 }).catch(() => null)) {
      await page.fill("#cQ", "04140001122"); await page.waitForSelector("#cName:visible, #cFicha:visible");
      if (await page.isVisible("#cName")) await page.fill("#cName", "Cliente Sol"); await page.click("#cOk"); await page.waitForTimeout(250);
    }
  };
  try {
    await page.goto("http://localhost:8813/pos.html");
    await page.fill("#devEmail", "tablet@ejemplo.test"); await page.fill("#devPass", "x"); await page.click("#device button");
    for (const k of "2222") await page.click(`#pad [data-k="${k}"]`);
    await page.waitForSelector("#tablesView:not(.hidden)", { timeout: 8000 }); await page.waitForTimeout(300);
    for (let i = 0; i < 3; i++) { if (await page.isVisible("#annDlg")) await page.click("#annBody [data-annok]").catch(() => {}); await page.waitForTimeout(150); }

    // B3: el «−» de la última unidad
    await abrirMesa(8);
    await page.click('#cats button:has-text("Entradas")'); await page.click('#dishes button:has-text("Gyozas")'); await page.click('#dishes button:has-text("Gyozas")');
    await page.click('#dishes button:has-text("Imo mochi")');
    const caja = await page.locator("#lines .line.new [data-dec]").first().evaluate((b) => { const r = b.getBoundingClientRect(), a = getComputedStyle(b, "::before");
      return { w: r.width, before: a.content !== "none" && a.position === "absolute" }; });
    ok(caja.before && caja.w >= 30, "el «−» y el «+» tienen un área de toque más grande que el botón que se ve");
    await page.locator("#lines .line.new [data-dec]").first().click(); await page.waitForTimeout(150);
    ok(!(await page.isVisible("#askDlg")) && await lineas() === 2, "con 2 unidades, el «−» baja a 1 sin preguntar");
    await page.locator("#lines .line.new [data-dec]").first().click(); await page.waitForSelector("#askDlg[open]", { timeout: 3000 });
    ok(/Quitar Gyozas/.test(await page.textContent("#askTitle")) && await lineas() === 2, "con 1 unidad, el «−» pregunta antes de quitar el plato");
    await page.click("#askCancel"); await page.waitForTimeout(150);
    ok(await lineas() === 2, "«Cancelar» lo deja como estaba");
    await page.locator("#lines .line.new [data-dec]").first().click(); await page.waitForSelector("#askDlg[open]");
    await page.click('#askBtns [data-askv="quitar"]'); await page.waitForTimeout(150);
    ok(await lineas() === 1 && /Imo mochi/.test(await page.textContent("#lines")), "«Quitar» lo quita y deja lo demás");

    // B2: «Mesas» con platos sin enviar
    await page.click("#back"); await page.waitForSelector("#askDlg[open]", { timeout: 3000 });
    ok(/Tienes 1 plato sin enviar/.test(await page.textContent("#askTitle")) && /no lo ve/.test(await page.textContent("#askHelp")),
      "«Mesas» con platos sin enviar pregunta (en singular si es uno)");
    ok(await page.isVisible('#askBtns [data-askv="enviar"].primary') && await page.isVisible('#askBtns [data-askv="guardar"]:not(.primary)'),
      "lo principal es «Enviar a cocina y salir»; «Guardar sin enviar» va aparte");
    await page.click("#askCancel"); await page.waitForTimeout(200);
    ok(await page.isVisible("#orderView") && await lineas() === 1, "«Cancelar» sigue en la cuenta con lo anotado");
    await page.click("#back"); await page.waitForSelector("#askDlg[open]");
    await page.click('#askBtns [data-askv="enviar"]'); await page.waitForSelector("#tablesView:not(.hidden)", { timeout: 6000 });
    ok(await S(() => window.__S.items.some((i) => i.name === "Imo mochi" && i.status === "enviado")), "«Enviar a cocina y salir» lo manda a cocina y vuelve a las mesas");

    await abrirMesa(7);
    await page.click('#cats button:has-text("Entradas")'); await page.click('#dishes button:has-text("Gyozas")');
    await page.click("#back"); await page.waitForSelector("#askDlg[open]");
    await page.click('#askBtns [data-askv="guardar"]'); await page.waitForSelector("#tablesView:not(.hidden)", { timeout: 6000 });
    ok(await S(() => window.__S.items.some((i) => i.name === "Gyozas" && i.status === "pendiente")), "«Guardar sin enviar» lo deja en la mesa como «sin enviar», como antes");

    // B4: el aviso verde se va solo; el rojo no
    await page.waitForTimeout(400);
    ok(await page.isVisible("#notice.ok.auto"), "el aviso verde de «quedó guardado» sale con su barrita");
    await page.waitForFunction(() => !document.querySelector("#notice.show"), null, { timeout: 16000 });
    ok(true, "y se va solo");
    await S(() => notice("Prueba de error que debe quedar", "err", true)); await page.waitForTimeout(7000);
    ok(await page.isVisible("#notice.err") && !(await page.isVisible("#notice.auto")), "un aviso rojo queda hasta tocar «Entendido»");
    await page.click("#notice [data-nok]");
    ok(errores.length === 0, "sin errores de JavaScript" + (errores.length ? ": " + errores.join(" | ") : ""));
  } catch (e) {
    fallos++; console.log("FALLÓ: " + (e && e.message || e));
  } finally {
    await browser.close(); server.close();
  }
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DEL FLUJO DE SALA PASARON");
})();
