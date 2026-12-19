// «Tops» salió de la fila de arriba (Edgar, 19/12: «Elimina el botón de tops de allí, ahora solo sale en perfil»): el ranking
// queda en Mi perfil → «Top maid». Esta prueba revisa que no quede en la fila ni en la barra de abajo del teléfono, que una
// tablet que lo tenía abierto (guardado de antes) entre a la Feria sin errores, y que en Mi perfil siga el Top maid.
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
  await new Promise((r) => server.listen(0, r)); const PORT = server.address().port;
  const browser = await chromium.launch();
  const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8") }));
  await ctx.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
  // Una tablet que la última vez quedó en «Tops» (así lo guardaba antes)
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem("__puesto")) { localStorage.setItem("pos-area", "Tops"); sessionStorage.setItem("__puesto", "1"); } } catch (e) {} });
  const page = await ctx.newPage(), errores = []; page.on("pageerror", (e) => errores.push(e.message));
  try {
    await page.goto("http://localhost:" + PORT + "/pos.html");
    await page.fill("#devEmail", "tablet@ejemplo.test"); await page.fill("#devPass", "x"); await page.click("#device button");
    for (const k of "2222") await page.click(`#pad [data-k="${k}"]`);
    await page.waitForSelector("#tablesView:not(.hidden)", { timeout: 6000 });
    await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
    await page.waitForTimeout(300);
    const fila = await page.$$eval("#areas [data-area]", (bs) => bs.map((b) => b.dataset.area));
    ok(fila.indexOf("Tops") < 0 && fila.indexOf("Por cobrar") === fila.length - 1, "la fila de arriba ya no tiene «Tops»: termina en «Por cobrar» (" + fila.join(", ") + ")");
    ok((await page.evaluate(() => cur.area)) === "Feria" && /\bon\b/.test(await page.getAttribute('#areas [data-area="Feria"]', "class")),
      "una tablet que había quedado en «Tops» entra a la Feria");
    ok((await page.$$("#areaBody .topcard")).length === 0 && (await page.$$("#areaBody .tables button")).length > 0, "y se ven las mesas, no el ranking");
    // En el teléfono: la barra de abajo con 3 botones del mismo ancho
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
    const barra = await page.evaluate(() => {
      const bs = Array.from(document.querySelectorAll("#bottomNav [data-go]")), nav = document.querySelector("#bottomNav").getBoundingClientRect();
      return { gos: bs.map((b) => b.dataset.go), anchos: bs.map((b) => Math.round(b.getBoundingClientRect().width)), nav: Math.round(nav.width),
               visible: !document.querySelector("#bottomNav").classList.contains("hidden") };
    });
    ok(barra.visible && barra.gos.join(",") === "mesas,Por cobrar,caja", "en el teléfono la barra de abajo tiene Mesas, Por cobrar y Caja, sin «Tops» (" + barra.gos.join(", ") + ")");
    ok(barra.anchos.every((w) => w >= barra.nav / 3 - 12), "los 3 botones de la barra se reparten el ancho (" + barra.anchos.join(" / ") + " de " + barra.nav + ")");
    await page.setViewportSize({ width: 1280, height: 800 }); await page.waitForTimeout(200);
    // El ranking sigue en Mi perfil → «Top maid» (la pantalla con sus datos la revisa carnet.js)
    ok(await page.evaluate(() => typeof HUB_TABS !== "undefined" && HUB_TABS.some((t) => t.id === "top" && t.txt === "Top maid")), "en Mi perfil sigue la pestaña «Top maid»");
    ok(errores.length === 0, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
  } catch (e) { fallos++; console.log("FALLÓ (error): " + (e && e.stack || e)); }
  finally { await browser.close(); server.close(); }
  if (fallos) { console.log(fallos + " FALLARON"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE TOPS PASARON");
})();
