// Servidor medio roto o lento (auditoría 31/12). El 13/12 y el 16/12 el servidor respondía pero no trabajaba (500, «statement
// timeout»): la tablet nunca lo daba por caído (ni aviso ni «Seguir por la laptop»). Con el servidor lento (13 s por respuesta),
// la caja abierta desde la laptop entraba y salía del modo sin internet cada pocos segundos y cada «volvió» la mandaba al mapa.
//  · Una respuesta 500 suelta no cuenta; dos seguidas en 30 s sí: aviso y botón, diciendo que es el servidor y no el wifi.
//  · Para salir hacen falta dos respuestas rápidas seguidas.
//  · Con el servidor lento, la copia de la laptop pasa una sola vez a la laptop y no vuelve hasta que el servidor responda rápido.
//  · Un envío a cocina que se reenvía solo (el servidor no trabaja) sigue solo por la laptop cuando el servidor cuenta como caído.
// Uso: node pruebas-navegador/servidor-medio.js   (necesita Playwright y Chromium)
"use strict";
const fs = require("fs"), path = require("path"), http = require("http");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp" };
const PUB = 8841, LAP = 8842;
const FOTOS = process.env.FOTOS_DIR || "";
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
const laptop = [];   // las comandas que le llegan a la laptop
function servir(req, res) {
  const u = new URL(req.url, "http://x");
  if (u.pathname.startsWith("/api/sinred/")) {   // el puente de la laptop, simulado: contesta
    const partes = []; req.on("data", (d) => partes.push(d));
    return req.on("end", () => {
      if (u.pathname === "/api/sinred/enviar") { try { laptop.push(JSON.parse(Buffer.concat(partes).toString())); } catch (e) { /* nada */ } }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(u.pathname === "/api/sinred/pedidos" ? { ok: true, pedidos: [] } : { ok: true, online: false, pendientes: 0 }));
    });
  }
  const f = path.join(ROOT, decodeURIComponent(u.pathname));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" });
  if (path.extname(f) === ".html") return res.end(fs.readFileSync(f, "utf8").replace(/;\s*upgrade-insecure-requests/g, ""));
  fs.createReadStream(f).pipe(res);
}
const pin = async (pg, code) => { for (const k of code) await pg.click(`#pad [data-k="${k}"]`); };
const barra = (pg) => pg.evaluate(() => (document.getElementById("srBar") || {}).textContent || "");
async function foto(pg, nombre) { if (FOTOS) await pg.screenshot({ path: path.join(FOTOS, nombre + ".png") }).catch(() => {}); }

(async () => {
  const servers = [http.createServer(servir), http.createServer(servir)];
  await Promise.all([[servers[0], PUB], [servers[1], LAP]].map(([s, p]) => new Promise((r) => s.listen(p, r))));
  const browser = await chromium.launch({ args: ["--no-proxy-server", "--host-resolver-rules=MAP publico.prueba 127.0.0.1"] });
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 900 }, deviceScaleFactor: FOTOS ? 2 : 1 });
  const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
  const falso = fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8").replace("ips:['192.168.0.122'], port:8080", "ips:['127.0.0.1'], port:" + LAP);
  await ctx.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript", body: "window.__MENU=" + menu + ";" + falso }));
  await ctx.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
  const errores = [];
  ctx.on("page", (p) => { p.on("pageerror", (e) => errores.push(e.message)); p.on("dialog", (d) => d.accept().catch(() => {})); });
  try {
    // 1) Tablet abierta desde internet; el servidor responde 500 con «statement timeout»
    const pg = await ctx.newPage();
    await pg.goto("http://publico.prueba:" + PUB + "/pos.html");
    await pg.fill("#devEmail", "tablet@ejemplo.test"); await pg.fill("#devPass", "x"); await pg.click("#device button");
    await pin(pg, "1111"); await pg.waitForSelector("#tablesView:not(.hidden)", { timeout: 5000 });
    await esperar(pg, () => !!localStorage.getItem("sr-url"), null, 5000);
    await pg.evaluate(() => { window.__MEDIO = true; return refreshState().catch(() => {}); });
    await pg.waitForTimeout(300);
    ok(!(await pg.isVisible("#srSeguir").catch(() => false)) && !(await pg.evaluate(() => document.body.classList.contains("sinred"))),
      "una sola respuesta 500 (statement timeout) no se toma como caída");
    await pg.evaluate(() => { BASE_PAUSA.hasta = 0; return refreshState().catch(() => {}); });
    await pg.waitForSelector("#srSeguir", { timeout: 5000 }).catch(() => null);
    const b1 = await barra(pg);
    ok(await pg.isVisible("#srSeguir").catch(() => false) && /El sistema no responde/.test(b1) && /no es el wifi de la tablet/.test(b1),
      "dos seguidas sí: sale el aviso con «Seguir por la laptop» y dice que es el servidor, no el wifi de la tablet");
    await foto(pg, "07-servidor-medio-roto-boton");
    await pg.click("#health");
    const sal = await pg.evaluate(() => (document.getElementById("notice") || {}).textContent || "");
    ok(/El sistema no responde: el servidor está caído\. No es el wifi de la tablet/.test(sal) && !/Revisa el wifi/.test(sal), "el indicador de conexión también dice que es el servidor (antes: «Revisa el wifi de la tablet»)");
    await foto(pg, "08-indicador-servidor-caido");
    await pg.evaluate(() => { const n = document.getElementById("notice"); if (n) n.classList.remove("show"); });
    // Vuelve: con una sola respuesta rápida no basta, con dos seguidas sí
    await pg.evaluate(() => { window.__MEDIO = false; window.__vio1 = false; window.__t = setInterval(() => { if (SR.buenas === 1 && document.body.classList.contains("sinred")) window.__vio1 = true; }, 100); });
    await esperar(pg, () => !document.body.classList.contains("sinred"), null, 30000);
    ok(await pg.evaluate(() => window.__vio1), "al volver, con la primera respuesta buena el aviso sigue; se quita con la segunda");

    // 2) La caja abierta desde la laptop, con el servidor lento (cada respuesta tarda 13 s)
    const lp = await ctx.newPage();
    await lp.goto("http://127.0.0.1:" + LAP + "/pos.html");
    await lp.fill("#devEmail", "tablet@ejemplo.test"); await lp.fill("#devPass", "x"); await lp.click("#device button");
    await pin(lp, "1111"); await lp.waitForSelector("#tablesView:not(.hidden)", { timeout: 5000 });
    await lp.click('#areas [data-area="Tokio"]'); await lp.click('#areaBody [data-table] .num:text-is("2")'); await lp.waitForSelector("#orderView:not(.hidden)");
    await lp.evaluate(() => {
      window.__cambios = []; let antes = SR.on;
      setInterval(() => { if (SR.on !== antes) { window.__cambios.push((SR.on ? "laptop" : "servidor") + "@" + Math.round(performance.now() / 1000)); antes = SR.on; } }, 100);
      window.__DEMORA = 13000;
    });
    await lp.waitForTimeout(70000);
    const c1 = await lp.evaluate(() => window.__cambios.slice());
    ok(c1.length === 1 && /^laptop/.test(c1[0]), "con el servidor lento pasa una sola vez a la laptop y no vuelve con respuestas lentas (" + c1.join(", ") + ")");
    ok(/tarda demasiado en responder/.test(await barra(lp)), "y dice que el sistema tarda demasiado en responder");
    ok(await lp.isVisible("#orderView"), "la mesera sigue en su mesa (no la mandó al mapa)");
    await foto(lp, "09-laptop-servidor-lento");
    await lp.evaluate(() => { window.__DEMORA = 0; window.__vio1 = false; window.__t2 = setInterval(() => { if (SR.buenas === 1 && SR.on) window.__vio1 = true; }, 100); });
    await esperar(lp, () => !SR.on, null, 40000);
    await lp.waitForTimeout(400);   // (lo anota cada 100 ms)
    const c2 = await lp.evaluate(() => window.__cambios.slice());
    ok(c2.length === 2 && await lp.evaluate(() => window.__vio1), "cuando el servidor responde rápido vuelve una vez, después de dos respuestas rápidas seguidas (" + c2.join(", ") + ")");

    // 3) El servidor se pone medio roto justo al enviar a cocina: el envío se reenvía solo (14/12) y, con el segundo error seguido,
    //    sigue solo por la laptop, una vez y con su número. Antes el reenvío se cortaba ahí y el aviso seguía diciendo «se vuelve
    //    a enviar sola» (nadie lo mandaba).
    //    (en otra pestaña: en la de antes pueden quedar respuestas lentas en camino)
    await lp.close();
    const lp3 = await ctx.newPage();
    await lp3.goto("http://127.0.0.1:" + LAP + "/pos.html");
    await lp3.waitForSelector("#pin:not(.hidden), #device:not(.hidden)", { timeout: 8000 });
    if (await lp3.isVisible("#device")) { await lp3.fill("#devEmail", "tablet@ejemplo.test"); await lp3.fill("#devPass", "x"); await lp3.click("#device button"); }
    await pin(lp3, "1111"); await lp3.waitForSelector("#tablesView:not(.hidden)", { timeout: 5000 });
    await lp3.click('#areas [data-area="Tokio"]'); await lp3.click('#areaBody [data-table] .num:text-is("3")'); await lp3.waitForSelector("#orderView:not(.hidden)");
    await lp3.click('#cats button:has-text("Entradas")'); await lp3.click('#dishes button:has-text("Gyozas")');
    const orden = await lp3.evaluate(() => cur.order), antes3 = laptop.length;
    await lp3.evaluate(() => { REENVIO_MS = 300; window.__MEDIO = true; });
    await lp3.click("#send");
    await esperar(lp3, () => !cur.cart.length && SR.on, null, 8000).catch(() => null);
    await lp3.waitForTimeout(800);
    const s3 = await lp3.evaluate(() => ({ aviso: document.querySelector("#notice.show") ? document.getElementById("notice").textContent : "",
      toast: (document.getElementById("toast") || {}).textContent || "", reenvio: REENVIO.id, srv: window.__S.items.filter((i) => i.order_id === cur.order).length }));
    const l3 = laptop.slice(antes3);
    ok(l3.length === 1 && l3[0].order.id === orden && l3[0].items.length === 1 && l3[0].items[0].name === "Gyozas" && /^sr/.test(l3[0].uuid)
       && s3.srv === 0 && s3.reenvio === null && !/enviar sola|reintenta sola/.test(s3.aviso) && /Enviado a cocina/.test(s3.toast),
      "con el servidor medio roto al enviar, el reenvío sigue solo por la laptop (una vez, con su número) y el aviso se va (" + JSON.stringify(Object.assign({ laptop: l3.length }, s3)) + ")");
    ok(!errores.length, "sin errores en las páginas" + (errores.length ? ": " + errores.slice(0, 3).join(" | ") : ""));
  } catch (e) { fallos++; console.log("FALLÓ: " + (e && e.message)); }
  await browser.close(); servers.forEach((s) => s.close());
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DEL SERVIDOR MEDIO ROTO O LENTO PASARON");
  process.exit(0);
})();
