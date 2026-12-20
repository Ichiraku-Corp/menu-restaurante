// Con la red lenta, los toques de más en el teclado del PIN no vuelven a mandar la entrada (sábado 5/12: una persona quedó
// con 14 entradas en 2 s; cada una volvía a pedir todo y sus misiones hacían fila hasta que la base las cortaba).
// Uso: node pruebas-navegador/pin-toques.js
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
  const port = server.address().port, browser = await chromium.launch();
  const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8"), falso = fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8");
  const ctx = await browser.newContext({ viewport: { width: 962, height: 601 }, hasTouch: true });
  await ctx.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript", body: "window.__MENU=" + menu + ";" + falso }));
  await ctx.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
  const p = await ctx.newPage(), errores = [];
  p.on("pageerror", (e) => errores.push(e.message));
  await p.goto("http://localhost:" + port + "/pos.html");
  await p.fill("#devEmail", "tablet@ejemplo.test"); await p.fill("#devPass", "x"); await p.click("#device button");
  await p.waitForSelector("#pad [data-k]");
  // La red va lenta: cada llamada tarda 3 s; se cuentan las entradas y lo que cada una dispara
  await p.evaluate(() => {
    window.__n = {}; const real = sb.rpc.bind(sb);
    sb.rpc = function (name, args) { window.__n[name] = (window.__n[name] || 0) + 1; return new Promise((listo) => setTimeout(() => listo(real(name, args)), 3000)); };
  });
  const entradas = () => p.evaluate(() => (window.__n.pos_pin_login || 0) + (window.__n.pos_check_pin || 0));

  // 1) Un PIN equivocado: dice «PIN incorrecto» y se puede volver a escribir
  for (const k of "9876") await p.click(`#pad [data-k="${k}"]`);
  for (let i = 0; i < 3; i++) await p.click('#pad [data-k="1"]');   // toques de más mientras no responde
  await p.waitForFunction(() => document.getElementById("pinErr").textContent.trim() !== "", null, { timeout: 10000 });
  ok(await entradas() === 1, "un PIN equivocado con 3 toques de más manda una sola entrada (" + await entradas() + ")");
  ok(/incorrecto/i.test(await p.textContent("#pinErr")), "y dice que el PIN es incorrecto");

  // 2) El PIN bueno, impaciente: 5 toques más mientras no responde → una sola entrada y entra normal
  for (const k of "1111") await p.click(`#pad [data-k="${k}"]`);
  for (let i = 0; i < 5; i++) await p.click('#pad [data-k="1"]');
  await p.click('#pad [data-k="✓"]');
  await p.waitForSelector("#tablesView:not(.hidden)", { timeout: 15000 });
  await p.waitForTimeout(8000);
  const n = await p.evaluate(() => window.__n);
  ok(await entradas() === 2, "después de equivocarse puede volver a escribir, y el PIN bueno con 6 toques de más manda una sola entrada (" + (await entradas() - 1) + ")");
  ok((n.pos_announcements || 0) === 1 && (n.pos_top_dishes || 0) === 1, "y la tablet pide todo una sola vez (" + JSON.stringify({ avisos: n.pos_announcements, platos: n.pos_top_dishes, mis_estado: n.mis_estado }) + ")");
  // En la laptop de caja (equipo «Caja» en una computadora) no van la sección «Maids» ni el botón de volumen (Edgar, 6/12)
  const lap = await p.evaluate(() => { const antes = localStorage.getItem("pos-equipo"), r = {};
    localStorage.setItem("pos-equipo", "Caja"); r.lap = enLaptopCaja(); r.sonLap = sonVisible(); drawTables(); r.maidsLap = !!document.querySelector('#areas [data-area="Maids"]');
    localStorage.setItem("pos-equipo", "Tablet Tokio"); r.tab = enLaptopCaja(); r.sonTab = sonVisible(); drawTables(); r.maidsTab = !!document.querySelector('#areas [data-area="Maids"]');
    r.juega = !!(SHIBU.est && SHIBU.est.juega); localStorage.setItem("pos-equipo", antes || ""); drawTables(); return r; });
  // (19/12) «Maids» ya no sale en ningún equipo (Edgar: «No debe de estar ahí»); el volumen sí, en las tablets
  ok(lap.lap && !lap.sonLap && !lap.maidsLap && !lap.tab && lap.sonTab && !lap.maidsTab,
    "en la laptop de caja no salen «Maids» ni el volumen; en una tablet sale el volumen y tampoco «Maids» (" + JSON.stringify(lap) + ")");
  // Los avisos rojos llegan a Sentry una vez y sin cifras ni nombres (Edgar, 5/12)
  const sentry = await p.evaluate(() => { const m = []; window.Sentry = { captureMessage: (t, n) => m.push(n + " · " + t) };
    notice("Sol no puede cobrar la cuenta de Kai en Tokio 4: faltan Ref 12,50", "err"); notice("Sol no puede cobrar la cuenta de Kai en Tokio 4: faltan Ref 12,50", "err");
    return m; });
  ok(sentry.length === 1 && sentry[0] === "warning · Aviso en la tablet: … no puede cobrar la cuenta de … en … #: faltan Ref #", "un aviso rojo llega a Sentry una vez y sin cifras ni nombres (" + JSON.stringify(sentry) + ")");
  ok(errores.length === 0, "sin errores de JavaScript" + (errores.length ? ": " + errores.join(" | ") : ""));
  await browser.close(); server.close();
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DEL TECLADO DEL PIN PASARON");
})().catch((e) => { console.log("ERROR: " + e.message); process.exit(1); });
