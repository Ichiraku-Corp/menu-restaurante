// Arreglos de la revisión de Sentry del 14/12 en la caja y las tablets:
//  · tocar «−» en una línea que ya no está en lo anotado no traba la caja (12/12);
//  · tocar una línea de la cuenta mientras todavía carga no traba la caja (22/11);
//  · si el pedido se cerró con platos anotados sin enviar, se ofrece pasarlos a otra cuenta del mismo lugar;
//  · los avisos que solo piden elegir algo no van a Sentry, y los errores de la base (500 o más) sí, una vez.
// Segunda vuelta (14/12):
//  · tampoco van los letreros y el indicador de conexión que se tocan para leerlos, que otra persona entró a la mesa (si lo
//    anotado se guardó), la base caída (ya avisa baseSentry) ni la tablet sin wifi;
//  · con la base caída o saturada, lo que se pregunta solo espera (5 s, 10, 20… hasta 60 s); sin wifi no cambia nada.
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

    // 6) Más avisos que no son fallas (segunda vuelta)
    const s6 = await p.evaluate(() => {
      const m = []; window.Sentry = { captureMessage: (t, n) => m.push(n + " · " + t) };
      notice("Sol entró a Tokio 3 y se te cerró la mesa.", "err");
      notice("Sol entró a Tokio 3 y se te cerró la mesa. Lo que tenías anotado (2 platos) quedó guardado en la mesa como «sin enviar».", "err");
      notice("La base tardó demasiado en responder. Espera unos segundos y vuelve a intentar.", "err");
      notice("canceling statement due to statement timeout", "err");
      notice("Could not query the database for the schema cache. Retrying.", "err");
      notice("TypeError: Failed to fetch (krjryvtnzgwwhanmbdrn.supabase.co)", "err");
      notice("TypeError: Load failed", "err");
      // un letrero de la caja, tocado para leerlo entero
      const b = document.createElement("div"); b.className = "banner alert"; b.innerHTML = "<b>⚠ Pagos sin confirmar (1):</b> no aparecieron en la plataforma.<ul><li>Tokio 3 · Binance 10,00</li></ul>";
      document.getElementById("banners").appendChild(b); b.click(); const letrero = document.getElementById("notice").textContent; b.remove();
      // el indicador de conexión en rojo, tocado para leerlo
      HEALTH = { net: ["ok", "Internet: conectado."], lap: ["bad", "La laptop de caja no se conecta desde hace 5 min: no salen comandas ni tickets."], prn: ["ok", "Impresora: imprimiendo al día."] };
      document.getElementById("health").click(); const salud = document.getElementById("notice").textContent;
      // y uno de verdad: lo anotado no se pudo guardar
      notice("Sol entró a Tokio 3, pero lo que tenías anotado (2 Ramen) NO se pudo guardar en la mesa: sin permiso. Sigue en tu pantalla: revísalo y envíalo.", "err");
      return { m, letrero, salud };
    });
    ok(/Pagos sin confirmar/.test(s6.letrero) && /laptop de caja no se conecta/.test(s6.salud), "el letrero y el indicador se siguen viendo al tocarlos");
    ok(s6.m.length === 1 && /se pudo guardar en la mesa: sin permiso/.test(s6.m[0]), "de 10 avisos, a Sentry solo va el de verdad (" + JSON.stringify(s6.m) + ")");

    // 7) La base caída o saturada: las consultas que se repiten solas esperan, cada vez más; la primera respuesta buena lo deja como antes
    const s7 = await p.evaluate(() => {
      const caida = () => q(Promise.resolve({ data: null, error: { code: "PGRST002", message: "Could not query the database for the schema cache" }, status: 503 })).catch(() => {});
      const lenta = () => q(Promise.resolve({ data: null, error: { code: "57014", message: "canceling statement due to statement timeout" }, status: 500 })).catch(() => {});
      const sinWifi = () => q(Promise.resolve({ data: null, error: { message: "TypeError: Failed to fetch" }, status: 0 })).catch(() => {});
      const bien = () => q(Promise.resolve({ data: 1, error: null, status: 200 }));
      const r = {};
      BASE_PAUSA.paso = 0; BASE_PAUSA.hasta = 0;   // lo que dejaron las secciones anteriores no cuenta
      return sinWifi().then(() => { r.sinWifi = basePausa(); return caida(); })
        .then(() => { r.p1 = BASE_PAUSA.paso; return lenta(); }).then(() => { r.p2 = BASE_PAUSA.paso; return caida(); })
        .then(() => caida()).then(() => caida()).then(() => caida()).then(() => { r.tope = BASE_PAUSA.paso; r.pausa = basePausa(); return bien(); })
        .then(() => { r.despues = basePausa(); r.paso = BASE_PAUSA.paso; return r; });
    });
    ok(s7.sinWifi === false, "sin wifi no hay pausa (eso lo maneja el modo sin internet)");
    ok(s7.p1 === 5000 && s7.p2 === 10000 && s7.tope === 60000 && s7.pausa, "con la base caída espera 5 s, 10 s… hasta 60 s (" + [s7.p1, s7.p2, s7.tope].join(", ") + ")");
    ok(s7.despues === false && s7.paso === 30000, "la primera respuesta buena suelta la pausa, pero la espera baja de a poco (" + s7.paso + ")");
    // Desde el colapso del 16/12: también espera si la base contesta pero lenta, o si una vuelta no volvió en 12 s; la espera
    // baja a la mitad con cada respuesta buena y rápida
    const s7b = await p.evaluate(() => {
      const r = {};
      BASE_PAUSA.paso = 0; BASE_PAUSA.hasta = 0;
      basePausaVer({ data: 1, error: null, status: 200 }, 4500); r.lenta = basePausa(); r.lentaPaso = BASE_PAUSA.paso;
      basePausaVer({ data: 1, error: null, status: 200 }, 300); r.rapida = basePausa();
      BASE_PAUSA.paso = 0; BASE_PAUSA.hasta = 0;
      basePausaVer({ data: null, error: { message: "AbortError: signal is aborted without reason" }, status: 0 }, 12000); r.corte = basePausa(); r.cortePaso = BASE_PAUSA.paso;
      BASE_PAUSA.paso = 60000; const pasos = [];
      for (let i = 0; i < 4; i++) { basePausaVer({ data: 1, error: null, status: 200 }, 200); pasos.push(BASE_PAUSA.paso); }
      r.pasos = pasos; BASE_PAUSA.paso = 0; BASE_PAUSA.hasta = 0;
      return r;
    });
    ok(s7b.lenta && s7b.lentaPaso === 5000 && !s7b.rapida, "si contesta pero tarda más de 3 s, espera 5 s; una respuesta rápida la suelta");
    ok(s7b.corte && s7b.cortePaso === 5000, "una vuelta cortada a los 12 s cuenta como base saturada");
    ok(JSON.stringify(s7b.pasos) === "[30000,15000,7500,0]", "la espera baja a la mitad con cada respuesta buena (" + s7b.pasos.join(", ") + ")");
    // Las vueltas automáticas se cortan a los 12 s (aquí 80 ms); lo que hace la gente (cobrar) nunca
    const s7c = await p.evaluate(() => new Promise((listo) => {
      const real = window.fetch, tope = POLL_TOPE_MS; POLL_TOPE_MS = 80;
      window.fetch = (u, o) => new Promise((res, rej) => { o && o.signal && o.signal.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError"))); setTimeout(() => res(new Response("[]", { status: 200 })), 300); });
      const t0 = Date.now(), r = {};
      Promise.all([
        fetchConTope("https://x.supabase.co/rest/v1/rpc/pos_state", { method: "POST" }).then(() => "llegó", (e) => e.name + " " + (Date.now() - t0)),
        fetchConTope("https://x.supabase.co/rest/v1/rpc/pos_pay", { method: "POST" }).then(() => "llegó", (e) => e.name),
        fetchConTope("https://x.supabase.co/rest/v1/dishes?select=id", {}).then(() => "llegó", (e) => e.name)
      ]).then((v) => { window.fetch = real; POLL_TOPE_MS = tope; listo(v); });
    }));
    ok(/^AbortError \d+$/.test(s7c[0]) && Number(s7c[0].split(" ")[1]) < 250 && s7c[1] === "llegó" && s7c[2] === "AbortError",
      "las vueltas (mesas, carta) se cortan a los 12 s; el cobro no se corta (" + s7c.join(" · ") + ")");
    // mientras dura la pausa, las mesas no se vuelven a pedir solas; al terminar, sí
    const cuenta = (ms) => p.evaluate((ms) => new Promise((listo) => {
      let n = 0; const real = sb.rpc.bind(sb);
      sb.rpc = function (nom, a) { if (nom === "pos_state") n++; return real(nom, a); };
      setTimeout(() => { sb.rpc = real; listo(n); }, ms);
    }), ms);
    await p.evaluate(() => { BASE_PAUSA.paso = 60000; BASE_PAUSA.hasta = Date.now() + 60000; ST_PIDE.vuela = false; });
    const enPausa = await cuenta(5600);
    await p.evaluate(() => { BASE_PAUSA.paso = 0; BASE_PAUSA.hasta = 0; ST_PIDE.vuela = false; ACT.toque = Date.now(); });
    const sinPausa = await cuenta(5600);
    ok(enPausa === 0 && sinPausa >= 1, "en pausa no se piden las mesas; sin pausa, cada 5 s (" + enPausa + " y " + sinPausa + ")");
    // Una tablet que nadie toca hace más de 2 minutos pide las mesas cada 10 s, no cada 5 (colapso del 16/12)
    await p.evaluate(() => { ACT.toque = Date.now() - 200000; ST_VUELTA = Date.now(); ST_PIDE.vuela = false; });
    const quieta = await cuenta(5600);
    await p.evaluate(() => { ST_VUELTA = 0; ST_PIDE.vuela = false; });
    const quietaLuego = await cuenta(5600);
    await p.evaluate(() => { ACT.toque = Date.now(); });
    ok(quieta === 0 && quietaLuego >= 1, "una tablet quieta pide las mesas cada 10 s (" + quieta + " y " + quietaLuego + ")");

    ok(!errores.length, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
  } finally { await browser.close(); server.close(); }
  if (fallos) { console.log(fallos + " FALLARON"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE LA REVISIÓN DE SENTRY PASARON");
})().catch((e) => { console.log("ERROR: " + e.message); process.exit(1); });
