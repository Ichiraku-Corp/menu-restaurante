// La barra de botín de la comanda (Edgar, 14/12: eligió la «A · Barra»; pos-barra.js), con el Supabase falso y una
// drp_botin_mesa falsa que calcula como la base (puntos por precio, la Cinta de Miso +1 por ramen, el Par +2 % y la Gallina
// dorada ×1,5). En la tablet de sala (1280 × 800), la Fire acostada (962 × 601) y el teléfono (390 × 844):
//  - la barra va arriba de los platos con la chance, la barra y los dibujos de los potenciadores; tocarla abre el botín;
//  - los platos sin enviar muestran sus «+N»;
//  - al enviar: los puntos vuelan a la barra («tic» por plato), los potenciadores que suman reaccionan («pop») y la
//    campanita suena al final; la barra queda con la chance de la base;
//  - un toque salta el efecto (la campanita suena ya); salir de la mesa en medio no la pierde;
//  - sin efecto en esta tablet (Gestión), la campanita suena enseguida y no vuela nada; con la barra apagada no se ve;
//    Yummy dice «Sin botín»;
//  - la cuenta cabe: «Enviar a cocina» sigue a la vista; sin errores de JavaScript.
// Uso: node pruebas-navegador/barra-botin.js   (CAPTURA=carpeta guarda capturas; VIDEO=carpeta graba la de 1280 × 800)
"use strict";
const fs = require("fs"), path = require("path"), http = require("http"), { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const CAP = process.env.CAPTURA ? path.resolve(process.env.CAPTURA) : ""; if (CAP) fs.mkdirSync(CAP, { recursive: true });
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml",
            ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".jpg": "image/jpeg" };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const FALSO_MIS = (fs.readFileSync(path.join(__dirname, "recorrido-shibu.js"), "utf8").match(/const FALSO_MIS=`([\s\S]*?)`;\n/) || [])[1];
const FALSO_DRP = (fs.readFileSync(path.join(__dirname, "drops.js"), "utf8").match(/const EXTRA = `([\s\S]*?)`;\n/) || [])[1];
if (!FALSO_MIS || !FALSO_DRP) { console.log("FALLÓ: no encontré las funciones falsas de recorrido-shibu.js o drops.js"); process.exit(1); }
const FALSO = fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8");
const menu = fs.readFileSync(path.join(ROOT, "data/menu.json"), "utf8");
const PORT = 8983, URL = "http://localhost:" + PORT;
// La barra falsa: lo mismo que haría la base con la Cinta de Miso, el Par y la Gallina dorada puestos (window.__BB cambia lo demás)
const BARRA = `(function () {
  var R = window.__R, M = window.__MENU;
  var cat = function (id) { var d = (M.dishes || []).find(function (x) { return x.id === id; }), c = d && (M.categories || []).find(function (x) { return x.id === d.category_id; }); return c ? c.name : ''; };
  var tier = function (p) { return p <= 0 ? 0 : p < 5 ? 1 : p < 10 ? 2 : p < 16 ? 3 : 5; };
  R.drp_botin_mesa = function (a) {
    var cfg = window.__BB || {}; window.__BBN = (window.__BBN || 0) + 1; (window.__BBDEV = window.__BBDEV || []).push(a.p_dev || null);
    if (cfg.barra === false) return { activo: true, barra: false, order: a.p_order };
    var its = window.__S.items.filter(function (i) { return i.order_id === a.p_order && i.status !== 'anulado' && i.unit_price > 0; });
    var pts = 0, det = [], cuenta = {};
    its.forEach(function (i) { var u = tier(i.unit_price); if (cat(i.dish_id) === 'Ramen') u += 1; pts += u * i.qty; det.push({ nombre: i.name, n: i.qty, puntos: u * i.qty }); cuenta[i.dish_id] = (cuenta[i.dish_id] || 0) + i.qty; });
    var par = Object.keys(cuenta).some(function (k) { return cuenta[k] >= 2; }), pct = par ? 2 : 0, ext = [];
    if (par) ext.push({ efecto: 'bt_par', nombre: 'Par', pct: 2, id: 45 });
    ext.push({ efecto: 'bt_gallina', nombre: 'Gallina dorada', mult: 1.5, id: 68 });
    var r = { activo: true, barra: true, order: a.p_order, efecto: cfg.efecto !== false, chance: Math.min(Math.round((pts + pct) * 1.5 * 10) / 10, 200), puntos: pts, extra: pct,
      detalle: det, bento: false, por_punto: 1, tope: 200, extras: ext, no_cuenta: !!cfg.no_cuenta,
      puestos: [{ id: 38, efecto: 'bt_miso', nombre: 'Cinta de Miso', espejo: false }, { id: 45, efecto: 'bt_par', nombre: 'Par', espejo: false },
                { id: 68, efecto: 'bt_gallina', nombre: 'Gallina dorada', espejo: false }] };
    if (cfg.lento) return new Promise(function (ok) { setTimeout(function () { ok(r); }, cfg.lento); });
    return r;
  };
})();`;

(async () => {
  await new Promise((r) => srv.listen(PORT, r)); const b = await chromium.launch();
  try {
    for (const [nom, w, h] of [["sala", 1280, 800], ["fire", 962, 601], ["telefono", 390, 844]]) {
      const vid = process.env.VIDEO && w === 1280 ? { recordVideo: { dir: path.resolve(process.env.VIDEO), size: { width: w, height: h } } } : {};
      const ctx = await b.newContext(Object.assign({ viewport: { width: w, height: h }, hasTouch: true, isMobile: w < 600, deviceScaleFactor: CAP ? 2 : 1 }, vid));
      const p = await ctx.newPage(); const err = []; p.on("pageerror", (e) => err.push(e.message)); p.on("dialog", (d) => d.accept());
      await p.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
        body: "window.__MENU=" + menu + ";" + FALSO + "\n" + FALSO_MIS + "\n" + FALSO_DRP + "\n" + BARRA }));
      await p.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
      await p.goto(URL + "/pos.html"); await p.fill("#devEmail", "a@b.c"); await p.fill("#devPass", "x"); await p.click("#device button");
      for (const c of "1111") await p.click(`#pad [data-k="${c}"]`);
      await p.waitForSelector("#tablesView:not(.hidden)"); await p.waitForTimeout(300);
      if (await p.isVisible("#annDlg")) await p.keyboard.press("Escape");
      await p.waitForSelector("#shibuDlg[open]", { timeout: 6000 }).catch(() => {});
      if (await p.isVisible("#shibuDlg")) await p.evaluate(() => document.getElementById("shibuOk").click());
      await p.waitForTimeout(400);
      // Los sonidos quedan anotados (en la prueba no hay audio)
      await p.evaluate(() => { window.__SON = []; SON.tocar = function (n, o) { window.__SON.push([n, performance.now(), (o && o.paso != null) ? o.paso : null]); return true; }; });
      const cap = async (n) => { if (CAP) await p.screenshot({ path: path.join(CAP, nom + "-" + n + ".png") }); };
      const clic = (sel) => p.evaluate((s) => { const x = document.querySelector(s); if (x) x.click(); return !!x; }, sel);
      const plato = async (cat, pl) => { if (w < 600 && !(await p.evaluate(() => document.getElementById("orderGrid").classList.contains("show-menu")))) await clic("#toggleMenu");
        await p.click('#cats button:has-text("' + cat + '")'); await p.click('#dishes button:has-text("' + pl + '")'); await p.waitForTimeout(120); };
      const enviar = () => p.click(w < 600 ? "#obSend" : "#send");
      const verCuenta = async () => { if (w < 600 && await p.evaluate(() => document.getElementById("orderGrid").classList.contains("show-menu"))) { await clic("#toggleMenu"); await p.waitForTimeout(250); } };

      // ---- La mesa 3 de Tokio, vacía: la barra en 0 % con los 3 potenciadores
      await clic('#areas [data-area="Tokio"]'); await p.waitForTimeout(300);
      await p.click('#areaBody [data-table] .num:text-is("3")'); await p.waitForSelector("#orderView:not(.hidden)"); await p.waitForTimeout(700);
      await verCuenta();
      ok(await p.isVisible("#barraBotin") && /0 %/.test(await p.textContent("#bbNum")) && (await p.$$("#bbPots [data-bbpot] img")).length === 3,
        nom + ": la barra arriba de los platos, en 0 %, con los dibujos de los 3 potenciadores");
      const dev = await p.evaluate(() => (window.__BBDEV || []).slice(-1)[0]);
      ok(/^[a-z0-9]{8,40}$/.test(dev || ""), nom + ": la tablet manda su código (para el efecto apagado por tablet)");
      // ---- Platos sin enviar: sus «+N» (Luffy, ramen de Ref 6: 2; Gyozas ×2, Ref 5: 2 cada una; Imo mochi, Ref 4: 1)
      await plato("Ramen", "Luffy"); await plato("Entradas", "Gyozas"); await plato("Entradas", "Gyozas"); await plato("Entradas", "Imo mochi");
      await verCuenta(); await p.waitForTimeout(300);
      const minis = await p.$$eval("#lines .line.new .bb-mini", (xs) => xs.map((x) => x.textContent).join(" "));
      ok(minis === "+2 +4 +1", nom + ": los platos sin enviar muestran los puntos que van a sumar: «" + minis + "»");
      await cap("1-antes");
      const enVista = await p.evaluate((tel) => { const s = document.getElementById(tel ? "obSend" : "send").getBoundingClientRect(); return s.width > 0 && s.bottom <= innerHeight + 1 && s.top >= 0; }, w < 600);
      ok(enVista, nom + ": «Enviar a cocina» sigue a la vista con la barra");
      // ---- Enviar: vuelan los puntos, reaccionan los potenciadores y la campanita suena al final
      const n0 = await p.evaluate(() => window.__BBN);
      await p.evaluate(() => { window.__SON = []; window.__T0 = performance.now(); });
      await enviar();
      await p.waitForSelector(".bb-capa .bb-chip", { timeout: 3000 }).catch(() => {});
      ok(await p.$(".bb-capa .bb-chip") !== null, nom + ": al enviar, los puntos de los platos vuelan a la barra");
      await p.waitForTimeout(350); await cap("2-volando");
      await p.waitForFunction(() => !document.querySelector(".bb-capa") && window.__SON.some((s) => s[0] === "enviado"), null, { timeout: 7000 }).catch(() => {});
      const son = await p.evaluate(() => window.__SON.map((s) => s[0] + (s[2] != null ? s[2] : "")).join(" "));
      ok(/^botin_tic0 botin_tic1 botin_tic2 botin_pop botin_pop enviado$/.test(son), nom + ": un «tic» por plato que sube, un «pop» del Par y otro de la Gallina, y al final la campanita: " + son);
      // (Luffy 2 + 1 de la Cinta = 3, Gyozas 4, Imo mochi 1 = 8 puntos; +2 % del Par; ×1,5 = 15 %)
      ok((await p.textContent("#bbNum")).trim() === "15 %" && (await p.evaluate(() => window.__BBN)) > n0, nom + ": la barra queda con la chance de la base (15 %)");
      const tEnv = await p.evaluate(() => { const e = window.__SON.find((s) => s[0] === "enviado"); return e ? Math.round(e[1] - window.__T0) : -1; });
      ok(tEnv > 900 && tEnv < 4500, nom + ": la campanita suena al final del efecto (" + tEnv + " ms)");
      await cap("3-despues");
      ok(!(await p.$("#lines .bb-mini")), nom + ": ya enviados, los platos no tienen «+N»");
      // ---- Tocar la barra abre la lista del botín de la mesa
      await clic("#barraBotin"); await p.waitForSelector("#drpDlg[open]", { timeout: 3000 }).catch(() => {});
      ok(await p.isVisible("#drpDlg"), nom + ": tocar la barra abre el botín de la mesa");
      await p.evaluate(() => { const d = document.getElementById("drpDlg"); if (d.open) d.close(); }); await p.waitForTimeout(200);
      // ---- Un toque salta el efecto: la campanita suena ya y la barra queda con lo de la base
      await plato("Ramen", "Sanji"); await verCuenta();
      await p.evaluate(() => { window.__SON = []; });
      await enviar();
      await p.waitForSelector(".bb-capa .bb-chip", { timeout: 3000 }).catch(() => {});
      await p.mouse.click(Math.round(w / 2), 30); await p.waitForTimeout(250);
      const salto = await p.evaluate(() => ({ capa: !!document.querySelector(".bb-capa"), son: window.__SON.map((s) => s[0]) }));
      ok(!salto.capa && salto.son.filter((s) => s === "enviado").length === 1, nom + ": un toque salta el efecto y la campanita suena una vez (" + salto.son.join(" ") + ")");
      // (más Sanji, ramen de Ref 6: 2 + 1 = 3 → 11 puntos; +2 %; ×1,5 = 19,5 %)
      ok((await p.textContent("#bbNum")).trim() === "19,5 %", nom + ": saltado, la barra queda con la chance de la base (19,5 %)");
      // ---- Salir de la mesa en medio del efecto: la campanita no se pierde
      await plato("Entradas", "Imo mochi"); await verCuenta();
      await p.evaluate(() => { window.__SON = []; });
      await enviar(); await p.waitForSelector(".bb-capa .bb-chip", { timeout: 3000 }).catch(() => {});
      await p.evaluate(() => { if (typeof goTables === "function") goTables(); }); await p.waitForTimeout(900);
      const sal = await p.evaluate(() => ({ capa: !!document.querySelector(".bb-capa"), n: window.__SON.filter((s) => s[0] === "enviado").length }));
      ok(!sal.capa && sal.n === 1, nom + ": al salir de la mesa en medio, el efecto se va y la campanita suena una vez");
      // ---- Sin efecto en esta tablet (Gestión): la campanita suena enseguida y no vuela nada
      await p.evaluate(() => { window.__BB = { efecto: false }; });
      await clic('#areas [data-area="Tokio"]'); await p.waitForTimeout(300);
      await p.click('#areaBody [data-table] .num:text-is("4")'); await p.waitForSelector("#orderView:not(.hidden)"); await p.waitForTimeout(700);
      await plato("Entradas", "Gyozas"); await verCuenta();
      await p.evaluate(() => { window.__SON = []; window.__T0 = performance.now(); });
      await enviar(); await p.waitForTimeout(500);
      const sinEf = await p.evaluate(() => ({ chips: !!document.querySelector(".bb-capa"), env: window.__SON.filter((s) => s[0] === "enviado").map((s) => Math.round(s[1] - window.__T0)) }));
      ok(!sinEf.chips && sinEf.env.length === 1 && sinEf.env[0] < 450, nom + ": sin efecto en esta tablet, la campanita suena enseguida (" + sinEf.env.join(",") + " ms) y no vuela nada");
      await p.waitForTimeout(400);
      ok((await p.textContent("#bbNum")).trim() === "3 %", nom + ": sin efecto, la barra igual se pone al día (Gyozas 2 puntos ×1,5 = 3 %)");
      // ---- Yummy: «Sin botín»; con la barra apagada en Gestión: no se ve
      await p.evaluate(() => { window.__BB = { no_cuenta: true }; BARRA.firma = ""; drawTicket(); }); await p.waitForTimeout(500);
      ok(/Sin botín/.test(await p.textContent("#bbNum")), nom + ": una cuenta que no da botín (Yummy, premios) dice «Sin botín»");
      await cap("4-sin-botin");
      await p.evaluate(() => { window.__BB = { barra: false }; BARRA.firma = ""; drawTicket(); }); await p.waitForTimeout(500);
      await p.evaluate(() => drawTicket()); await p.waitForTimeout(200);
      ok(!(await p.isVisible("#barraBotin")), nom + ": con la barra apagada en Gestión, no se ve");
      await p.evaluate(() => { window.__BB = {}; });
      ok(err.length === 0, nom + ": sin errores de JavaScript" + (err.length ? ": " + err.join(" | ") : ""));
      await ctx.close();
    }
  } catch (e) { fallos++; console.log("FALLÓ: la prueba se detuvo: " + (e && e.stack || e)); }
  finally { await b.close(); srv.close(); }
  console.log(fallos ? fallos + " prueba(s) fallaron" : "TODAS LAS PRUEBAS DE LA BARRA DE BOTÍN PASARON");
  process.exit(fallos ? 1 : 0);
})();
