// Pestaña Tops de la tablet: en vertical va una tarjeta por fila y en ningún tamaño se encima un texto (nombre, platos,
// barra o monto). El 2/12/2026 en la tablet vertical salían 2 tarjetas por fila y los nombres se montaban sobre la barra.
// El 19/12 «Tops» salió de la fila de arriba y esa misma noche volvió (Edgar: «Devuelve el botón de tops para la interfaz»):
// la prueba también revisa que esté al final de la fila y en la barra de abajo del teléfono (Mesas, Por cobrar, Tops, Caja).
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
// Nombres inventados; uno muy largo y montos de miles para el peor caso
const hoy = new Date(Date.now() - 4 * 3600e3).toISOString().slice(0, 10), mes = hoy.slice(0, 8) + "01";
const fila = (id, name, sales, items, orders) => ({ id, name, sales, items, orders });
const TOPS = {
  day: { from: hoy, to: hoy, rows: [fila(7, "Nami", 101, 20, 5), fila(8, "Luz", 38.5, 7, 1)] },
  week: { from: mes, to: hoy, rows: [fila(9, "Zoe Nombre Muy Largo", 412.5, 88, 31), fila(7, "Nami", 389, 80, 27), fila(10, "Sol", 251.75, 51, 19), fila(8, "Luz", 120, 25, 9)] },
  month: { from: mes, to: hoy, rows: [fila(9, "Zoe Nombre Muy Largo", 4123.5, 812, 301), fila(7, "Nami", 3890, 790, 270), fila(10, "Sol", 2517.75, 511, 190), fila(12, "Kai", 98, 17, 6)] } };
// Lo que se encima: dos piezas de una misma fila que se tocan, o un texto que se sale de su caja
function revisar() {
  const choca = (a, b) => a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5, malos = [];
  const sale = (el) => el.clientWidth && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === "visible";
  document.querySelectorAll(".topcard").forEach((c, k) => {
    if (c.scrollWidth > c.clientWidth + 1) malos.push("la tarjeta " + (k + 1) + " es más ancha que su lugar");
    c.querySelectorAll(".winner, .rank li").forEach((f) => {
      const hijos = Array.from(f.children), quien = f.textContent.trim().slice(0, 24);
      for (let i = 0; i < hijos.length; i++) for (let j = i + 1; j < hijos.length; j++)
        if (choca(hijos[i].getBoundingClientRect(), hijos[j].getBoundingClientRect())) malos.push("se tocan dos piezas en «" + quien + "»");
      f.querySelectorAll("b, small, span").forEach((t) => { if (sale(t)) malos.push("se sale «" + t.textContent.trim().slice(0, 24) + "»"); });
    });
  });
  return { malos: Array.from(new Set(malos)), columnas: new Set(Array.from(document.querySelectorAll(".topcard")).map((c) => Math.round(c.getBoundingClientRect().left))).size,
           tarjetas: document.querySelectorAll(".topcard").length };
}
(async () => {
  await new Promise((r) => server.listen(0, r)); const PORT = server.address().port;
  const browser = await chromium.launch();
  const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
  const ctx = await browser.newContext({ viewport: { width: 601, height: 962 } });
  await ctx.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8") +
      // pos_tops con los datos de esta prueba (el resto de la base falsa queda igual)
      ";(function(){var cc=window.supabase.createClient;window.supabase.createClient=function(){var c=cc.apply(this,arguments),rpc=c.rpc;" +
      "c.rpc=function(n,a){return n==='pos_tops'?Promise.resolve({data:" + JSON.stringify(TOPS) + ",error:null}):rpc.call(c,n,a);};return c;};})();" }));
  await ctx.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
  const page = await ctx.newPage(), errores = []; page.on("pageerror", (e) => errores.push(e.message));
  try {
    await page.goto("http://localhost:" + PORT + "/pos.html");
    await page.fill("#devEmail", "tablet@ejemplo.test"); await page.fill("#devPass", "x"); await page.click("#device button");
    for (const k of "2222") await page.click(`#pad [data-k="${k}"]`);
    await page.waitForSelector("#tablesView:not(.hidden)", { timeout: 6000 });
    await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
    const fila = await page.$$eval("#areas [data-area]", (bs) => bs.map((b) => b.dataset.area));
    ok(fila.slice(-2).join(",") === "Por cobrar,Tops", "la fila de arriba termina en «Por cobrar» y «Tops» (" + fila.join(", ") + ")");
    await page.click('#areas [data-area="Tops"]'); await page.waitForSelector(".topcard", { timeout: 6000 }); await page.waitForTimeout(300);
    const txt = await page.textContent("#areaBody");
    ok(/Hoy/.test(txt) && /Esta semana/.test(txt) && /Este mes/.test(txt) && /Ref 4\.123,50/.test(txt) && /812 platos · 301 pedidos/.test(txt),
      "Tops muestra hoy, la semana y el mes con nombres, platos, pedidos y montos");
    for (const [nombre, w, h, unaPorFila] of [["tablet vertical", 601, 962, true], ["tablet horizontal", 962, 601, false], ["teléfono", 360, 740, true], ["laptop", 1280, 800, false]]) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(300);
      const r = await page.evaluate(revisar);
      ok(r.tarjetas === 3 && r.malos.length === 0, "en " + nombre + " (" + w + "×" + h + ") nada se encima" + (r.malos.length ? ": " + r.malos.join(" | ") : ""));
      if (unaPorFila) ok(r.columnas === 1, "en " + nombre + " va una tarjeta por fila (columnas: " + r.columnas + ")");
    }
    // En el teléfono: la barra de abajo con 4 botones del mismo ancho, y «Tops» abre el ranking
    await page.setViewportSize({ width: 390, height: 844 }); await page.click('#bottomNav [data-go="mesas"]'); await page.waitForTimeout(300);
    const barra = await page.evaluate(() => {
      const bs = Array.from(document.querySelectorAll("#bottomNav [data-go]")), nav = document.querySelector("#bottomNav").getBoundingClientRect();
      return { gos: bs.map((b) => b.dataset.go), anchos: bs.map((b) => Math.round(b.getBoundingClientRect().width)), nav: Math.round(nav.width),
               visible: !document.querySelector("#bottomNav").classList.contains("hidden") };
    });
    ok(barra.visible && barra.gos.join(",") === "mesas,Por cobrar,Tops,caja", "en el teléfono la barra de abajo tiene Mesas, Por cobrar, Tops y Caja (" + barra.gos.join(", ") + ")");
    ok(barra.anchos.every((w) => w >= barra.nav / 4 - 12), "los 4 botones de la barra se reparten el ancho (" + barra.anchos.join(" / ") + " de " + barra.nav + ")");
    ok((await page.$$("#areaBody .topcard")).length === 0, "con «Mesas» se ven las mesas, no el ranking");
    await page.click('#bottomNav [data-go="Tops"]'); await page.waitForTimeout(400);
    ok((await page.$$("#areaBody .topcard")).length === 3 && /\bon\b/.test(await page.getAttribute('#bottomNav [data-go="Tops"]', "class") || ""),
      "«Tops» de la barra de abajo abre el ranking y queda marcado");
    ok(errores.length === 0, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
  } catch (e) { fallos++; console.log("FALLÓ (error): " + (e && e.stack || e)); }
  finally { await browser.close(); server.close(); }
  if (fallos) { console.log(fallos + " FALLARON"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE TOPS PASARON");
})();
