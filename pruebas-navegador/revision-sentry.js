// Arreglos de la revisión de Sentry del 14/12 en la caja y las tablets:
//  · tocar «−» en una línea que ya no está en lo anotado no traba la caja (12/12);
//  · tocar una línea de la cuenta mientras todavía carga no traba la caja (22/11);
//  · si el pedido se cerró con platos anotados sin enviar, se ofrece pasarlos a otra cuenta del mismo lugar;
//  · los avisos que solo piden elegir algo no van a Sentry, y los errores de la base (500 o más) sí, una vez.
// Uso: node pruebas-navegador/revision-sentry.js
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
    const ctx = await browser.newContext({ viewport: { width: 962, height: 601 }, hasTouch: true });
    await ctx.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript", body: "window.__MENU=" + menu + ";" + falso }));
    await ctx.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
    const p = await ctx.newPage(); p.on("pageerror", (e) => errores.push(e.message));
    await p.goto("http://localhost:" + port + "/pos.html");
    await p.fill("#devEmail", "tablet@ejemplo.test"); await p.fill("#devPass", "x"); await p.click("#device button");
    for (const k of "1111") await p.click(`#pad [data-k="${k}"]`);
    await p.waitForSelector("#tablesView:not(.hidden)", { timeout: 8000 });
    await p.evaluate(() => { const d = document.querySelector("dialog[open]"); if (d) d.close(); });
    await p.click("#tablesView [data-table]");
    await p.waitForSelector("#orderView:not(.hidden)", { timeout: 8000 });
    await p.waitForFunction(() => cur.data && cur.data.id === cur.order, null, { timeout: 8000 });
    // Un plato sin tamaños ni opciones, anotado sin enviar
    const anotar = () => p.evaluate(() => {
      const d = MENU.dishes.find((x) => !variantsOf(x) && !(x.options || []).length && !x.extra);
      cur.cart.push({ dish: d, variant: "", option: "", qty: 2, notes: "", extras: [] }); drawTicket(); return d.name;
    });

    // 1) «−» en una línea que ya no está en lo anotado (la mesa se cerró mientras tanto): no se traba
    await anotar();
    await p.evaluate(() => { cur.cart = []; });   // lo anotado se vació, pero la pantalla todavía muestra la línea
    await p.evaluate(() => document.querySelector('#lines [data-dec]').click());
    ok(!errores.length, "«Uno menos» en una línea que ya no existe no da error" + (errores.length ? ": " + errores.join(" | ") : ""));
    ok(!(await p.$("#lines [data-cart]")), "y la línea vieja sale de la pantalla");

    // 2) Tocar una línea de la cuenta mientras la cuenta todavía carga: no se traba
    await p.evaluate(() => {
      const guardado = cur.data; cur.data = null;
      const l = document.createElement("div"); l.className = "line"; l.dataset.item = "999"; document.getElementById("lines").appendChild(l); l.click(); l.remove();
      cur.data = guardado;
    });
    ok(!errores.length, "tocar la cuenta mientras carga no da error" + (errores.length ? ": " + errores.join(" | ") : ""));

    // 3) Se le cerró la mesa (la cobraron) con 2 platos anotados: se ofrece una cuenta nueva en la misma mesa con lo anotado
    const plato = await anotar();
    const r3 = await p.evaluate(() => new Promise((listo) => {
      const vieja = cur.order, mesa = cur.data.table_id, preguntas = [];
      window.__S.orders.find((o) => o.id === vieja).status = "cobrada";
      const real = sb.rpc.bind(sb);
      sb.rpc = function (n, a) { return n === "pos_add" && a.p_order === vieja ? Promise.resolve({ data: null, error: { message: "El pedido ya está cerrado" }, status: 400 }) : real(n, a); };
      window.confirm = (t) => { preguntas.push(t); return true; };
      attLost = { ok: false, por: "Sol" }; attClose();
      setTimeout(() => { sb.rpc = real; listo({ vieja, nueva: cur.order, mesa, mesaNueva: cur.data && cur.data.table_id, cart: cur.cart.map((c) => c.qty + " " + c.dish.name), preguntas, aviso: document.getElementById("notice") ? document.getElementById("notice").textContent : "" }); }, 1500);
    }));
    ok(r3.preguntas.length === 1 && /ya se cerró/.test(r3.preguntas[0]) && /cuenta nueva/.test(r3.preguntas[0]), "pregunta si abre una cuenta nueva con lo anotado (" + JSON.stringify(r3.preguntas) + ")");
    ok(r3.nueva && r3.nueva !== r3.vieja && r3.mesaNueva === r3.mesa, "abre otra cuenta en la misma mesa (" + r3.vieja + " → " + r3.nueva + ")");
    ok(r3.cart.length === 1 && r3.cart[0] === "2 " + plato, "y lo anotado sigue en la pantalla, listo para enviar (" + r3.cart.join(", ") + ")");
    ok(/pasó a una cuenta nueva/.test(r3.aviso), "avisa que lo anotado pasó a la cuenta nueva");

    // 4) Si dice que no, lo anotado se descarta y vuelve al mapa (no queda colgado en una cuenta cerrada)
    await anotar();
    const r4 = await p.evaluate(() => new Promise((listo) => {
      const vieja = cur.order; window.__S.orders.find((o) => o.id === vieja).status = "anulada";
      const real = sb.rpc.bind(sb);
      sb.rpc = function (n, a) { return n === "pos_add" && a.p_order === vieja ? Promise.resolve({ data: null, error: { message: "El pedido ya está cerrado" }, status: 400 }) : real(n, a); };
      window.confirm = () => false;
      guardarCarrito().then((r) => { sb.rpc = real; listo({ r, orden: cur.order, mapa: !document.getElementById("tablesView").classList.contains("hidden"), toast: document.getElementById("toast").textContent }); });
    }));
    ok(r4.orden === null && r4.mapa && /descartó/.test(r4.toast), "si dice que no, vuelve al mapa y avisa que se descartó (" + JSON.stringify(r4) + ")");

    // 5) Sentry: los avisos que solo piden elegir no van; los demás sí; los errores de la base van una vez
    const s5 = await p.evaluate(() => {
      const m = []; window.Sentry = { captureMessage: (t, n) => m.push(n + " · " + t) };
      notice("Elige el tamaño", "err"); notice("Elige una opción (Picante / Suave)", "err"); notice("Esa mesa está ocupada", "err");
      notice("Tus espacios de potenciador están llenos: saca otro potenciador primero", "err");
      notice("No se pudo guardar lo anotado en Tokio 3: El pedido ya está cerrado", "err");
      const malo = () => q(Promise.resolve({ data: null, error: { code: "PGRST002", message: "Could not query the database for the schema cache" }, status: 503 })).catch(() => {});
      return Promise.all([malo(), malo(), q(Promise.resolve({ data: null, error: { message: "Esa mesa está ocupada" }, status: 400 })).catch(() => {})]).then(() => m);
    });
    ok(s5.length === 2, "solo 2 avisos a Sentry de 8 (" + JSON.stringify(s5) + ")");
    ok(s5[0] === "warning · Aviso en la tablet: No se pudo guardar lo anotado en … #: El pedido ya está cerrado", "el aviso de verdad sí va, sin nombres ni cifras");
    ok(s5[1] === "error · La base respondió con error 503 (PGRST002)", "la base caída va una vez, con el número y el código");
    ok(!errores.length, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
  } finally { await browser.close(); server.close(); }
  if (fallos) { console.log(fallos + " FALLARON"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE LA REVISIÓN DE SENTRY PASARON");
})().catch((e) => { console.log("ERROR: " + e.message); process.exit(1); });
