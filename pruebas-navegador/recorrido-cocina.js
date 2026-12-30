// Pantalla de cocina: la comanda llega con su nota, cocina la marca lista y la mesera la ve y la marca servida.
// Comparte el Supabase falso entre la tablet y la cocina guardando el estado en localStorage.
"use strict";
const fs = require("fs"), path = require("path"), http = require("http");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
});
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }
// Feria (Edgar, 12/12): al abrir un pedido nuevo en una mesa de la Feria se piden teléfono y nombre del cliente
async function feriaCliente(pg, tel, nombre) {
  if (!(await pg.waitForSelector("#cliDlg[open]", { timeout: 1500 }).catch(() => null))) return false;
  await pg.fill("#cQ", tel || "04140001122"); await pg.waitForSelector("#cName:visible, #cFicha:visible");
  if (await pg.isVisible("#cName")) await pg.fill("#cName", nombre || "Cliente Feria");
  await pg.click("#cOk"); await pg.waitForSelector("#cliDlg:not([open])", { timeout: 3000 }).catch(() => null); await pg.waitForTimeout(150);
  return true;
}
(async () => {
  await new Promise((r) => server.listen(8798, r));
  const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 1180, height: 900 } });
  const errores = [];
  const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
  await ctx.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8") }));
  const tablet = await ctx.newPage(); tablet.on("pageerror", (e) => errores.push(e.message)); tablet.on("dialog", (d) => d.accept().catch(() => {}));
  try {
    await tablet.goto("http://localhost:8798/pos.html");
    await tablet.fill("#devEmail", "t@e.test"); await tablet.fill("#devPass", "x"); await tablet.click("#device button");
    for (const k of "2222") await tablet.click(`#pad [data-k="${k}"]`);
    await tablet.waitForSelector("#tablesView:not(.hidden)");
    await tablet.click('#areas [data-area="Feria"]'); await tablet.click('#areaBody [data-table] .num:text-is("2")'); await tablet.waitForSelector("#orderView:not(.hidden)"); await feriaCliente(tablet);
    await tablet.click('#cats button:has-text("Entradas")'); await tablet.click('#dishes button:has-text("Gyozas")', { button: "right" }); await tablet.fill("#dishNote", "bien doradas"); await tablet.click("#dishAdd");
    await tablet.click("#send"); await tablet.waitForTimeout(300);
    // La cocina usa el mismo estado falso: se le pasa por evaluate
    const estado = await tablet.evaluate(() => JSON.stringify(window.__S));
    const cocina = await ctx.newPage(); cocina.on("pageerror", (e) => errores.push(e.message));
    await cocina.addInitScript((st) => { window.__INIT = st; }, estado);
    await cocina.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
      body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8") + ";(function(){var s=JSON.parse(window.__INIT);Object.assign(window.__S,s);" +
        // (Feria, 14/12: el cliente de la Feria 2 tiene el número 12)
        "(window.__S.orders||[]).forEach(function(o){ if(o.table_id===102) o.feria_num=12; });})();" }));
    await cocina.goto("http://localhost:8798/comandas.html");
    await cocina.fill("#email", "t@e.test"); await cocina.fill("#password", "x"); await cocina.click("#login button");
    await cocina.waitForSelector(".card", { timeout: 5000 });
    ok(/bien doradas/.test(await cocina.textContent("#board")), "la comanda llega a cocina con su nota");
    ok(/^N\.º 12$/.test(((await cocina.textContent(".card .head .fnum").catch(() => "")) || "").trim()),
      "en la pantalla de cocina, la comanda de la Feria lleva el número que tiene el cliente (N.º 12)");
    if (process.env.CAPTURA) await cocina.screenshot({ path: path.join(process.env.CAPTURA, "cocina-feria.png") });   // (CAPTURA=carpeta)
    // Una comanda que pasa a rojo (20 min) suena una vez con «demora» (paleta del 5/12); sin repetirse cada segundo
    await cocina.evaluate(() => { window.__son = []; const t = SON.tocar; SON.tocar = function (n, o) { window.__son.push(n); return t(n, o); }; });
    // (el primer segundo después de dibujar toma como base las que ya estaban en rojo: esas no suenan)
    await cocina.click("#sound"); await cocina.waitForTimeout(1300);
    await cocina.evaluate(() => { window.__son = []; document.querySelector(".card [data-since]").dataset.since = new Date(Date.now() - 21 * 60000).toISOString(); });
    await cocina.waitForTimeout(2300);
    const dem = await cocina.evaluate(() => ({ son: window.__son.filter((n) => n === "demora").length, roja: !!document.querySelector(".card.bad") }));
    ok(dem.son === 1, "una comanda que pasa a rojo suena una vez («demora»), no cada segundo (" + JSON.stringify(dem) + ")");
    await cocina.click("#sound"); await cocina.waitForTimeout(150);
    ok(/\d+:\d\d/.test(await cocina.textContent(".card .t")), "la comanda muestra su tiempo");
    await cocina.click(".card .item"); await cocina.waitForTimeout(300);
    ok(await cocina.locator(".card").count() === 0, "al tocar el plato sale de la pantalla");
    ok(/Gyozas/.test(await cocina.textContent("#recent")), "queda en «Listos» por si hay que deshacer");
    await cocina.waitForTimeout(400);
    ok(/^Hoy: 1 plato · promedio/.test(await cocina.textContent("#stats")), "el resumen dice «Hoy: 1 plato» (en singular)");
    ok(await cocina.evaluate(() => { const v = document.querySelector("#board .vacia"), i = v && v.querySelector("img");
      return !!i && i.complete && i.naturalWidth > 0 && /shibu/.test(i.src) && /Cocina al día/.test(v.textContent) && /No hay comandas pendientes/.test(v.textContent); }),
      "sin comandas, Shibu con el pulgar arriba dice «¡Cocina al día!»");
    // La tablet recibe el estado de cocina y muestra el aviso
    const listos = await cocina.evaluate(() => JSON.stringify(window.__S.items));
    await tablet.evaluate((it) => { window.__S.items = JSON.parse(it); }, listos);
    await tablet.evaluate(() => { window.__chimes = 0; const c = window.chime; window.chime = function () { window.__chimes++; c(); }; });
    await tablet.click("#back"); await tablet.waitForTimeout(5500);
    ok(/listo/.test(await tablet.textContent("#areaBody")), "la mesa muestra el plato listo en la tablet");
    ok(await tablet.evaluate(() => window.__chimes) === 1, "la tablet de quien abrió la mesa suena una vez");
    ok(await tablet.isVisible("#readyNote") && /Listo en cocina[\s\S]*Feria 2: 1 plato/.test(await tablet.textContent("#readyNote")), "y avisa abajo: «Listo en cocina · Feria 2: 1 plato»");
    await tablet.waitForTimeout(5500);
    ok(await tablet.evaluate(() => window.__chimes) === 1, "no vuelve a sonar por el mismo plato");
    await tablet.click("#readyNote"); await tablet.waitForSelector("#orderView:not(.hidden)", { timeout: 3000 });
    ok(true, "tocar el aviso abre el pedido de esa mesa");
    await tablet.click("#back"); await tablet.waitForTimeout(300);
    await tablet.click('#areaBody [data-table] .num:text-is("2")'); await tablet.waitForSelector("#orderView:not(.hidden)"); await feriaCliente(tablet); await tablet.waitForTimeout(400);
    ok(await tablet.isVisible("#served"), "la mesera ve «Ya lo serví»");
    await tablet.click("#served"); await tablet.waitForTimeout(300);
    ok(await tablet.evaluate(() => window.__S.items.every((i) => !i.ready_at || i.served_at)), "al tocarlo queda servido");
    // Estaciones: cada pantalla elige la suya y ve solo sus platos (con lo que el pedido lleva en otras)
    ok(!(await cocina.isVisible("#stations")), "sin estaciones creadas, la pantalla no muestra el selector");
    await cocina.evaluate(() => {
      const M = window.__MENU, cat = (n) => (M.categories.find((c) => c.name === n) || {}).id, dish = (c) => M.dishes.find((d) => d.category_id === c && !(d.variants && d.variants.length));
      window.__STATIONS = [{ id: 1, name: "Ramen" }, { id: 2, name: "Sushi" }, { id: 3, name: "Bebidas y postres" }];
      window.__STMAP = {}; window.__STMAP[cat("Sushi")] = 2; window.__STMAP[cat("Bebidas")] = 3;
      const S = window.__S, o = { id: 900, kind: "mesa", table_id: S.orders[0] ? S.orders[0].table_id : 1, label: "", status: "abierta", service_pct: 10, opened_at: new Date().toISOString() };
      S.orders.push(o);
      [dish(cat("Entradas")), dish(cat("Sushi")), dish(cat("Bebidas"))].forEach((d, k) => S.items.push({ id: 901 + k, order_id: 900, dish_id: d.id, name: d.name, variant: "", option: "", notes: "", qty: 1, unit_price: d.price, status: "enviado", sent_at: new Date().toISOString() }));
    });
    await cocina.waitForSelector("#stations:not(.hidden)", { timeout: 6000 });
    ok(/Cocina\s*3/.test(await cocina.textContent("#stations")) && /Ramen\s*1/.test(await cocina.textContent("#stations")) && /Sushi\s*1/.test(await cocina.textContent("#stations")),
      "con estaciones, arriba sale el selector con lo pendiente de cada una");
    await cocina.click('#stations [data-st="2"]'); await cocina.waitForTimeout(400);
    ok((await cocina.locator(".card .item").count()) === 1 && /· Sushi/.test(await cocina.textContent("#stName")) && /También lleva: Ramen 1 · Bebidas y postres 1/.test(await cocina.textContent("#board")),
      "Sushi ve solo su plato y qué más lleva el pedido en las otras estaciones");
    ok(await cocina.evaluate(() => localStorage.getItem("comandas-estacion")) === "2", "la estación queda guardada en esa pantalla");
    await cocina.click('#stations [data-st="1"]'); await cocina.waitForTimeout(400);
    ok((await cocina.locator(".card .item").count()) === 1 && /Ramen/.test(await cocina.textContent("#stName")), "lo que no tiene estación (Entradas) va a la principal: Ramen");
    await cocina.click('#stations [data-st="0"]'); await cocina.waitForTimeout(400);
    ok((await cocina.locator(".card .item").count()) === 3 && /· Cocina$/.test(await cocina.textContent("#stName")), "«Cocina» muestra el pedido completo");
    // Si apagan la estación de esta pantalla, se ven todas sin olvidarla; al encenderla de nuevo, vuelve sola a ella
    await cocina.click('#stations [data-st="2"]'); await cocina.waitForTimeout(400);
    await cocina.evaluate(() => { window.__STATIONS = window.__STATIONS.filter((s) => s.id !== 2); });
    for (let i = 0; i < 30 && !/apagada/.test(await cocina.textContent("#stName")); i++) await cocina.waitForTimeout(250);
    ok(/Cocina \(su estación está apagada\)/.test(await cocina.textContent("#stName")) && (await cocina.evaluate(() => localStorage.getItem("comandas-estacion"))) === "2",
      "si apagan su estación, la pantalla muestra todas sin olvidarla");
    await cocina.evaluate(() => { window.__STATIONS.splice(1, 0, { id: 2, name: "Sushi" }); });
    for (let i = 0; i < 30 && !/· Sushi/.test(await cocina.textContent("#stName")); i++) await cocina.waitForTimeout(250);
    ok(/· Sushi/.test(await cocina.textContent("#stName")), "al encenderla de nuevo, vuelve sola a su estación");
    await cocina.click('#stations [data-st="0"]'); await cocina.waitForTimeout(400);
    // Envases y bolsas (no pasan por cocina): la tarjeta dice qué empacar, sin botón para marcarlos
    await cocina.evaluate(() => { window.__PACK = { 900: ["2 × Bolsa", "1 × Envase grande"] }; });
    await cocina.click('#stations [data-st="1"]'); await cocina.waitForTimeout(400);
    ok(/Empacar: 2 × Bolsa · 1 × Envase grande/.test(await cocina.textContent("#board")) && (await cocina.locator(".card .item").count()) === 1,
      "la tarjeta dice qué empacar (envases y bolsas) sin pedir que se marquen");
    // Tablet fija en la pared: recuerda el sonido y, si se publica una versión nueva, se recarga sola
    await cocina.click("#sound"); await cocina.waitForTimeout(100);
    const htmlNuevo = fs.readFileSync(path.join(ROOT, "comandas.html"), "utf8").replace(/comandas\.js\?v=[0-9a-f]+/, "comandas.js?v=0000000001");
    await cocina.route(/comandas\.html\?act=/, (r) => r.request().isNavigationRequest() ? r.continue() : r.fulfill({ contentType: "text/html; charset=utf-8", body: htmlNuevo }));
    await Promise.all([cocina.waitForURL(/comandas\.html\?act=/, { timeout: 5000 }), cocina.evaluate(() => window.revisarVersion())]);
    await cocina.waitForTimeout(600);
    // Recargada sola no hay toque: el botón dice la verdad del audio («Toca la pantalla…» si el navegador lo bloquea)
    const tras = await cocina.evaluate(() => { const b = document.getElementById("sound"), c = window.SON && SON.ctx(); return { txt: b.textContent, on: b.classList.contains("on"), estado: c ? c.state : "sin audio" }; });
    ok(/act=/.test(cocina.url()) && tras.on && tras.estado !== "sin audio" && (tras.estado === "running" ? /Sonido activo/ : /Toca la pantalla para el sonido/).test(tras.txt),
      "con una versión nueva la pantalla de cocina se recarga sola, recuerda el sonido y dice si hace falta un toque (audio " + tras.estado + ": «" + tras.txt + "»)");
    // (la sesión falsa de la prueba no sobrevive a la recarga: el toque cae en la pantalla de entrada, que también vale)
    await cocina.mouse.click(10, 10); await cocina.waitForTimeout(300);
    const toque = await cocina.evaluate(() => ({ txt: document.getElementById("sound").textContent, estado: SON.ctx().state }));
    ok(/Sonido activo/.test(toque.txt) && toque.estado === "running", "un toque en la pantalla vuelve a activar el sonido de cocina (" + toque.estado + ")");
  } catch (e) { fallos++; console.log("FALLÓ: " + e.message.split("\n")[0]); }
  // Audio bloqueado (la tablet se recargó sola y nadie la ha tocado): el letrero «Toca la pantalla…» invita a tocar el botón,
  // y ese toque solo activa el sonido, no lo apaga. El bloqueo del navegador se simula (en la prueba el audio siempre suena),
  // y el desbloqueo es inmediato, el peor caso para saber si el toque llegó con el audio bloqueado.
  try {
    const ctx2 = await browser.newContext({ viewport: { width: 1180, height: 900 } });
    await ctx2.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
      body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8") }));
    await ctx2.addInitScript(() => {
      localStorage.setItem("comandas-sonido", "1");
      const Real = window.AudioContext;
      window.AudioContext = class extends Real {
        constructor() { super(); this._s = "suspended"; }
        get state() { return this._s; }
        resume() { if (navigator.userActivation.isActive && this._s !== "running") { this._s = "running"; this.dispatchEvent(new Event("statechange")); } return Promise.resolve(); }
      };
    });
    const bl = await ctx2.newPage(); bl.on("pageerror", (e) => errores.push(e.message));
    await bl.goto("http://localhost:8798/comandas.html");
    await bl.evaluate(() => { document.getElementById("email").value = "t@e.test"; document.getElementById("password").value = "x"; document.getElementById("login").requestSubmit(); });
    await bl.waitForSelector("#app:not(.hidden)", { timeout: 5000 });
    const est = () => bl.evaluate(() => ({ txt: document.getElementById("sound").textContent, on: document.getElementById("sound").classList.contains("on"),
      ls: localStorage.getItem("comandas-sonido"), audio: SON.ctx() ? SON.ctx().state : "sin audio" }));
    const e1 = await est();
    ok(e1.on && /Toca la pantalla para el sonido/.test(e1.txt) && e1.audio === "suspended", "con el audio bloqueado el botón de cocina pide un toque (" + JSON.stringify(e1) + ")");
    await bl.click("#sound"); await bl.waitForTimeout(300);
    const e2 = await est();
    ok(e2.on && e2.ls === "1" && /Sonido activo/.test(e2.txt) && e2.audio === "running", "tocar ese botón activa el sonido y no lo apaga (" + JSON.stringify(e2) + ")");
    await bl.click("#sound"); await bl.waitForTimeout(200);
    const e3 = await est();
    ok(!e3.on && !e3.ls && e3.txt.trim() === "🔔 Sonido", "con el sonido ya activo, el botón sí lo apaga (" + JSON.stringify(e3) + ")");
    await ctx2.close();
  } catch (e) { fallos++; console.log("FALLÓ (audio bloqueado): " + e.message.split("\n")[0]); }
  ok(errores.length === 0, "sin errores de JavaScript" + (errores.length ? ": " + errores.join(" | ") : ""));
  await browser.close(); server.close();
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE COCINA EN NAVEGADOR PASARON");
})();
