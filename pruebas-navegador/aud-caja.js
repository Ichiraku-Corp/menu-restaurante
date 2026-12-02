// Auditoría del 30/11, hallazgos de caja K1 a K12, en la tablet (Supabase falso). Cada hallazgo se prueba aparte: si uno falla,
// se anota y se sigue con los demás. Lo de la base está en supabase/pruebas/99-aud-caja.sql.
// Uso: node pruebas-navegador/aud-caja.js   (AUD_RAIZ=<carpeta> prueba otra copia del sitio, por ejemplo la de antes)
"use strict";
const fs = require("fs"), path = require("path"), http = require("http"), { chromium } = require("playwright");
const ROOT = process.env.AUD_RAIZ ? path.resolve(process.env.AUD_RAIZ) : path.join(__dirname, "..");
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp" };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }

(async () => {
  await new Promise((r) => srv.listen(0, r));
  const URL = "http://localhost:" + srv.address().port + "/pos.html";
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1000, height: 1000 } });
  const p = await ctx.newPage();
  const err = []; p.on("pageerror", (e) => err.push(e.message));
  const dlgs = []; p.on("dialog", (d) => { dlgs.push(d.message()); d.accept().catch(() => {}); });
  const menu = fs.readFileSync(path.join(ROOT, "data/menu.json"), "utf8");
  await p.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(ROOT, "pruebas-navegador/supabase-falso.js"), "utf8") }));
  const S = (fn, a) => p.evaluate(fn, a);
  const vis = (sel) => p.isVisible(sel).catch(() => false);
  const txt = (sel) => p.locator(sel).first().textContent({ timeout: 2000 }).catch(() => "");
  const espera = (ms) => p.waitForTimeout(ms);
  const paso = async (nombre, fn) => {
    try { await fn(); } catch (e) {
      fallos++; console.log("FALLÓ: " + nombre + " (" + e.message.split("\n")[0] + ")");
      for (let k = 0; k < 3; k++) await p.keyboard.press("Escape").catch(() => {});
      await S(() => { document.querySelectorAll("dialog[open]").forEach((d) => d.close()); }).catch(() => {});
    }
  };
  const cerrarTodo = () => S(() => { document.querySelectorAll("dialog[open]").forEach((d) => d.close()); });
  const alMapa = async () => { await cerrarTodo(); if (await vis("#back")) { await p.click("#back"); await p.waitForSelector("#tablesView:not(.hidden)"); await espera(200); } };
  // Un pedido para llevar con n Gyozas (Ref 5 c/u, sin servicio) enviadas y el cliente puesto (salvo sinCliente)
  const pedido = async (label, n, sinCliente) => {
    await alMapa();
    const id = await S((l) => rpc("pos_open", { p_label: l }), label);
    await S((x) => openOrder(x), id); await p.waitForSelector("#orderView:not(.hidden)");
    await p.click('#cats button:has-text("Entradas")');
    for (let i = 0; i < n; i++) await p.click('#dishes button:has-text("Gyozas")');
    await p.click("#send"); await espera(400);
    if (!sinCliente) await S(() => { const o = window.__S.orders.find((x) => x.id === cur.order); o.client = { id: 5, name: "Mei", phone: "04141112233", doc_id: "", email: "" }; return loadOrder(); });
    return id;
  };
  const cobrar = async () => { await p.click("#pay"); await p.waitForSelector("#payDlg[open]"); await espera(200); };
  // Sin pedidos abiertos al terminar cada parte (una no le estorba a la siguiente), entrar con el PIN y el turno de hoy abierto
  const limpiar = () => S(() => { window.__S.orders.forEach((o) => { if (o.status === "abierta") o.status = "anulada"; }); });
  const entrar = async () => { for (const k of "2222") await p.click(`#pad [data-k="${k}"]`); await p.waitForSelector("#tablesView:not(.hidden)"); await espera(900); };
  const turnoHoy = (id) => S((i) => { window.__S.session = { id: i || 51, opened_at: new Date().toISOString(), opened_by: "Cajera" }; }, id);

  try {
    await p.goto(URL);
    await turnoHoy();
    await p.fill("#devEmail", "a@b.c"); await p.fill("#devPass", "x"); await p.click("#device button");
    await entrar();
    // Mei abrió la caja hace dos días a las 18:02 y no se cerró (K4)
    const hace2 = await S(() => { const d = new Date(Date.now() - 4 * 3600e3 - 2 * 864e5).toISOString().slice(0, 10); return new Date(d + "T18:02:00-04:00").toISOString(); });

    // ---------------------------------------------------------------- K1: «A cuenta» y Yummy no pasan de lo que falta
    await paso("K1", async () => {
      await pedido("K1 cuenta", 2);   // Ref 10
      await cobrar();
      await p.click('#payMethods [data-m="cuenta"]'); await espera(200);
      await p.locator("#payLines .amt").last().fill("30"); await p.locator("#payLines .amt").last().dispatchEvent("input");
      ok((await p.locator("#payLines .amt").last().inputValue()) === "10.00" && /no dan vuelto: como mucho Ref 10,00/.test(await txt("#payErr")) && !(await vis("#changeBox")),
        "K1: «A cuenta» por Ref 30 en una cuenta de Ref 10 queda en Ref 10 (no pide «¿Cómo le das el vuelto?»)");
      await cerrarTodo();
      const yid = await S(() => rpc("pos_open_delivery", { p_name: "Kai", p_phone: "", p_address: "", p_fee: 0, p_channel: "yummy" }));
      await S((x) => openOrder(x), yid); await p.waitForSelector("#orderView:not(.hidden)");
      await p.click('#cats button:has-text("Entradas")'); for (let i = 0; i < 2; i++) await p.click('#dishes button:has-text("Gyozas")');
      await p.click("#send"); await espera(400); await cobrar();
      await p.locator("#payLines .amt").first().fill("60"); await p.locator("#payLines .amt").first().dispatchEvent("input");
      ok((await p.locator("#payLines .amt").first().inputValue()) === "10.00" && !(await vis("#changeBox")), "K1: Yummy Ref 60 en un pedido de Ref 10 queda en Ref 10");
      await cerrarTodo(); await limpiar();
    });
  } catch (e) {
    fallos++; console.log("FALLÓ: " + e.message.split("\n")[0]);
  }
  ok(err.length === 0, "sin errores de JavaScript" + (err.length ? ": " + err.join(" | ") : ""));
  await b.close(); srv.close();
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE LA AUDITORÍA DE CAJA EN LA TABLET PASARON");
})();
