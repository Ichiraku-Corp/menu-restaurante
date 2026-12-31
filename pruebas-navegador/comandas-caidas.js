// Auditoría 31/12 (caídas del servidor): la pantalla de comandas (Cocina / Barra) y la de pedidos listos con la librería de
// Supabase de verdad (vendor/supabase-js) contra un servidor falso local que imita una caída como la del 29/12 (la sesión
// no se puede renovar: 522 de Cloudflare; las consultas tardan ~20 s y fallan) o una base lenta.
// No sale nada a internet: config.js apunta a este mismo servidor y cualquier otra dirección se corta.
// Uso: node pruebas-navegador/comandas-caidas.js   (necesita Playwright y Chromium)
"use strict";
const fs = require("fs"), path = require("path"), http = require("http");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const PORT = 18761, BASE = "http://127.0.0.1:" + PORT;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- Servidor falso (mismo origen que la página)
const M = { auth: 200, cocina: { ms: 0, st: 200 }, listo: 200, enVuelo: 0, maxEnVuelo: 0, pedidosCocina: 0, pedidosAuth: 0, ordenes: [], guardados: new Set() };
const HTML_522 = "<!DOCTYPE html><html><head><title>krjryvtnzgwwhanmbdrn.supabase.co | 522: Connection timed out</title></head><body>" +
  "<div id=\"cf-error-details\"><h1>Connection timed out</h1><p>Error code 522</p><p>Visit cloudflare.com for more information.</p>" + "x".repeat(2000) + "</div></body></html>";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
function sesion(segundos) {
  const exp = Math.floor(Date.now() / 1000) + segundos;
  return { access_token: b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: "u1", exp, role: "authenticated", email: "sala@prueba.local" }) + ".firma",
    refresh_token: "renovar-" + exp, token_type: "bearer", expires_in: segundos, expires_at: exp,
    user: { id: "u1", aud: "authenticated", role: "authenticated", email: "sala@prueba.local" } };
}
function cocina() {
  return { now: new Date().toISOString(), station: null, stations: [], recent: [], today: { count: 0, avg: 0 },
    orders: M.ordenes.filter((o) => !M.guardados.has(o.id * 10 + 1)).map((o) => ({ id: o.id, label: o.label, kind: "mesa", day_number: o.id, waiter: "Mesera Inventada", first_sent: o.at, sent: o.at, added: false, others: {}, pack: [],
      items: [{ id: o.id * 10 + 1, name: "Ramen de prueba", variant: "", option: "", notes: "", qty: 1, sent_at: o.at, extra_de: null, para: null }] })) };
}
const srv = http.createServer((req, res) => {
  const u = req.url.split("?")[0];
  let body = ""; req.on("data", (c) => (body += c));
  req.on("end", async () => {
    const cors = { "Access-Control-Allow-Origin": "*" };
    if (u === "/config.js") { res.writeHead(200, { "Content-Type": "text/javascript" }); return res.end("window.MENU_CONFIG={SUPABASE_URL:'" + BASE + "',SUPABASE_ANON_KEY:'anon-de-prueba'};"); }
    if (u.startsWith("/auth/v1/token")) {
      M.pedidosAuth++;
      if (M.auth !== 200) { res.writeHead(M.auth, Object.assign({ "Content-Type": "text/html" }, cors)); return res.end(HTML_522); }
      res.writeHead(200, Object.assign({ "Content-Type": "application/json" }, cors)); return res.end(JSON.stringify(sesion(3600)));
    }
    if (u.startsWith("/auth/v1/")) { res.writeHead(200, Object.assign({ "Content-Type": "application/json" }, cors)); return res.end("{}"); }
    if (u === "/rest/v1/rpc/pos_kitchen" || u === "/rest/v1/rpc/pos_listos") {
      M.pedidosCocina++; M.enVuelo++; M.maxEnVuelo = Math.max(M.maxEnVuelo, M.enVuelo);
      await espera(M.cocina.ms); M.enVuelo--;
      if (M.cocina.st !== 200) { res.writeHead(M.cocina.st, Object.assign({ "Content-Type": "text/html" }, cors)); return res.end(HTML_522); }
      res.writeHead(200, Object.assign({ "Content-Type": "application/json" }, cors));
      return res.end(JSON.stringify(u.endsWith("pos_listos") ? { now: new Date().toISOString(), preparando: [{ n: 7 }], listos: [] } : cocina()));
    }
    if (u === "/rest/v1/rpc/pos_kitchen_ready") {
      if (M.listo !== 200) { res.writeHead(M.listo, Object.assign({ "Content-Type": "text/html" }, cors)); return res.end(HTML_522); }
      try { const b = JSON.parse(body); if (b.p_ready !== false) (b.p_items || []).forEach((id) => M.guardados.add(id)); } catch (e) { /* nada */ }
      res.writeHead(200, Object.assign({ "Content-Type": "application/json" }, cors)); return res.end("1");
    }
    const f = path.join(ROOT, decodeURIComponent(u));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
  });
});

async function abrir(browser, pagina, ses) {
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 800 } });
  // Nada sale de esta máquina
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));
  await ctx.addInitScript((s) => { if (s && !sessionStorage.getItem("ya")) { localStorage.setItem("sb-127-auth-token", s); sessionStorage.setItem("ya", "1"); } }, ses ? JSON.stringify(ses) : "");
  const pg = await ctx.newPage();
  await pg.goto(BASE + "/" + pagina);
  return { ctx, pg };
}
const visible = (pg, sel) => pg.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.classList.contains("hidden") && !e.hidden && getComputedStyle(e).display !== "none"; }, sel);
const guardada = (pg) => pg.evaluate(() => !!localStorage.getItem("sb-127-auth-token"));

(async () => {
  await new Promise((r) => srv.listen(PORT, "127.0.0.1", r));
  const browser = await chromium.launch(), P = process.env.PARTE || "1234";   // PARTE=24 corre solo la 2 y la 4
  try {
    // 1) La sesión de la pantalla vence durante la caída y el servidor responde 522 (29/12) o 500 al renovarla.
    //    [pantalla, código, segundos que le quedan a la sesión]: con 60 s la renueva el reloj de la librería (cada 30 s, como en
    //    la tablet de verdad); con 5 s, al abrir la página (como tras la recarga sola por versión nueva)
    if (P.includes("1")) for (const [pagina, st, quedan] of [["comandas.html", 522, 60], ["comandas.html", 500, 5], ["listos.html", 522, 5], ["comandas.html", 503, 5]]) {
      M.auth = st; M.pedidosAuth = 0; M.cocina = { ms: 0, st: 200 }; M.ordenes = [{ id: 1, label: "Mesa inventada 1", at: new Date().toISOString() }];
      const { ctx, pg } = await abrir(browser, pagina, sesion(quedan));
      const t0 = Date.now();
      while (Date.now() - t0 < 75000 && !(!(await guardada(pg)) && (await visible(pg, "#login")))) await espera(1000);
      const login = await visible(pg, "#login"), ses = await guardada(pg), seg = Math.round((Date.now() - t0) / 1000);
      if (st === 503) ok(ses, pagina + ": con un 503 al renovar, la sesión queda guardada (control; " + M.pedidosAuth + " intentos de renovar)");
      else ok(ses && !login, pagina + ": un " + st + " al renovar la sesión NO debería borrarla ni pedir la cuenta de sala (a los " + seg + " s: «Entrar» visible=" + login + ", sesión guardada=" + ses + ", " + M.pedidosAuth + " intentos de renovar)");
      // El servidor vuelve: ¿se recupera sola, sin que nadie escriba la contraseña de sala?
      M.auth = 200; const t1 = Date.now();
      while (Date.now() - t1 < 45000 && !(await visible(pg, "#app"))) await espera(1000);
      ok(await visible(pg, "#app"), pagina + " (" + st + "): cuando el servidor vuelve, la pantalla se recupera sola sin escribir la contraseña (app visible=" + (await visible(pg, "#app")) + " a los " + Math.round((Date.now() - t1) / 1000) + " s)");
      await ctx.close();
    }

    // 2) Base colgada como el 29/12: cada consulta tarda 20 s y termina en 522. ¿Cuántas consultas a la vez deja colgadas?
    M.auth = 200; M.cocina = { ms: 0, st: 200 }; M.ordenes = [{ id: 1, label: "Mesa inventada 1", at: new Date().toISOString() }];
    if (P.includes("2")) {
      const { ctx, pg } = await abrir(browser, "comandas.html", sesion(3600));
      await espera(2500);
      M.cocina = { ms: 20000, st: 522 }; M.maxEnVuelo = 0; M.pedidosCocina = 0;
      await espera(45000);
      const n45 = M.pedidosCocina, max45 = M.maxEnVuelo;
      // (el servidor falso cuenta como «colgada» también la que la pantalla ya cortó a los 12 s: por eso se aceptan 2)
      ok(max45 <= 2 && n45 <= 3, "base colgada: la pantalla de cocina no junta consultas colgadas (hubo hasta " + max45 + " a la vez en el servidor; " + n45 + " consultas en 45 s)");
      await ctx.close();
    }
    // 3) Base lenta pero contestando (6 s por consulta, 200): ¿afloja o sigue preguntando cada 4 s, con varias a la vez?
    M.cocina = { ms: 0, st: 200 };
    if (P.includes("3")) {
      const { ctx, pg } = await abrir(browser, "comandas.html", sesion(3600));
      await espera(2500);
      M.cocina = { ms: 6000, st: 200 }; M.maxEnVuelo = 0; M.pedidosCocina = 0;
      await espera(40000);
      ok(M.pedidosCocina <= 5 && M.maxEnVuelo <= 1, "base lenta (6 s por consulta): la pantalla afloja (hubo " + M.pedidosCocina + " consultas en 40 s, hasta " + M.maxEnVuelo + " a la vez)");
      await ctx.close();
    }

    // 4) Un toque en un plato con el servidor caído (522): ¿la pantalla sigue andando, no se pierde el toque y lo guarda sola?
    M.auth = 200; M.cocina = { ms: 0, st: 200 }; M.listo = 522; M.guardados = new Set(); M.ordenes = [{ id: 1, label: "Mesa inventada 1", at: new Date().toISOString() }];
    if (P.includes("4")) {
      const { ctx, pg } = await abrir(browser, "comandas.html", sesion(3600));
      let dialogo = null; pg.on("dialog", (d) => { dialogo = d; });   // si sale un aviso, nadie lo cierra todavía (la cocinera está ocupada)
      for (let i = 0; i < 40 && !(await pg.$(".card .item")); i++) await espera(200);
      await pg.click(".card .item");
      await espera(3000);
      M.pedidosCocina = 0; M.ordenes.push({ id: 2, label: "Mesa inventada 2", at: new Date().toISOString() });
      await espera(15000);
      if (dialogo) ok(dialogo.message().length < 300 && !/<html|<!DOCTYPE/i.test(dialogo.message()), "el aviso es corto y en español, no la página HTML del error 522 (largo " + dialogo.message().length + ": «" + dialogo.message().slice(0, 70).replace(/\n/g, " ") + "…»)");
      ok(!dialogo, "el toque que falla no abre un alert() que bloquea la pantalla" + (dialogo ? " (salió uno)" : ""));
      ok(M.pedidosCocina > 0, "con el toque sin guardar, la pantalla sigue preguntando por comandas nuevas (" + M.pedidosCocina + " consultas en 15 s)");
      ok(!dialogo && /Mesa inventada 2/.test(await pg.textContent("#board")), "y la comanda nueva llega sin que nadie cierre nada");
      ok(!dialogo && !/Mesa inventada 1/.test(await pg.textContent("#board")), "el plato tocado no vuelve a salir como pendiente mientras se reintenta");
      if (!dialogo) console.log("   aviso arriba: «" + ((await pg.textContent("#net")) || "").trim() + "»");
      M.listo = 200; await espera(10000);
      ok(M.guardados.has(11), "cuando el servidor vuelve, el plato tocado sin conexión se guarda solo como listo");
      if (dialogo) await dialogo.accept().catch(() => {});
      await ctx.close();
    }
  } catch (e) { fallos++; console.log("FALLÓ: " + (e && e.stack || e)); }
  await browser.close(); srv.close();
  console.log(fallos ? fallos + " prueba(s) fallaron" : "TODAS LAS PRUEBAS PASARON");
  process.exit(fallos ? 1 : 0);
})();
