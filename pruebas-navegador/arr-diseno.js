// Revisión de diseño aprobada por el dueño («que todo se vea ordenado y en su lugar»), con los Supabase falsos:
// en la tablet, el mapa con las 20 mesas (d1) y lo urgente resaltado (d6), el pedido entero a la vista (d2), el cobro en una
// ventana ancha (d4), «Listo en cocina» sin tapar botones (d7), la caja a pantalla completa (d11), un mismo «× Cerrar» (d14) y
// el texto chico sobre rosa legible (d15); en Gestión, lo que pide acción arriba (d5) e interruptores grandes (d10).
// La ventanita del plato (d9) y el PIN de pie (d17) están en recorrido-extras.js. Mi perfil (Edgar, 2/12) en la tablet de pie
// y el teléfono: la expendedora entera (p1), la tira de secciones con margen (p2; con «Logros», 3/12, son seis), «Cerrar» fuera del carnet (p3), la inicial
// con aire (p4), los atajos de «Hoy» sin hueco (p5) y el Top maid legible (p6). Uso: node pruebas-navegador/arr-diseno.js (puerto 8941)
"use strict";
const fs = require("fs"), path = require("path"), http = require("http"), { chromium } = require("playwright");
const { medirContraste } = require("./contraste");
const ROOT = path.join(__dirname, "..");
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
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
const menu = fs.readFileSync(path.join(ROOT, "data/menu.json"), "utf8");
const FALSO_POS = "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8");
const FALSO_GES = "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "gestion-falso.js"), "utf8");
// Mi perfil: con las funciones falsas de misiones y tienda de recorrido-shibu.js (2.ª del Top maid, nivel 1 con marco de bronce)
const FALSO_MIS = (fs.readFileSync(path.join(__dirname, "recorrido-shibu.js"), "utf8").match(/const FALSO_MIS=`([\s\S]*?)`;\n/) || [])[1] || "";
const FALSO_PERFIL = FALSO_POS + "\n" + FALSO_MIS;
const ROSA_OSCURO = "rgb(200, 50, 127)";
// D12: los errores de Supabase al entrar (como los devuelve supabase-js 2.45) y lo que debe decir la pantalla
const ERR_ENTRAR = { mala: { name: "AuthApiError", message: "Invalid login credentials", status: 400, code: "invalid_credentials" },
  muchos: { name: "AuthApiError", message: "Request rate limit reached", status: 429, code: "over_request_rate_limit" },
  sinred: { name: "AuthRetryableFetchError", message: "Failed to fetch", status: 0 },
  otro: { name: "AuthApiError", message: "Database error querying schema", status: 500, code: "unexpected_failure" } };
const DICE_ENTRAR = { mala: ": el correo o la contraseña no son correctos.", muchos: ": demasiados intentos. Espera unos minutos y vuelve a intentarlo.",
  sinred: ": no hay conexión a internet. Revisa el wifi y vuelve a intentarlo.", otro: ". Vuelve a intentarlo en un momento." };
// Supabase falso que no deja entrar (con el error de window.__ERR_ENTRAR); __SIN_SESION: Gestión empieza sin sesión
const FALLA_ENTRAR = ";(function () { var cc = window.supabase.createClient; window.supabase.createClient = function () { var c = cc.apply(this, arguments);" +
  " c.auth.signInWithPassword = function () { return Promise.resolve({ data: { user: null, session: null }, error: window.__ERR_ENTRAR }); };" +
  " if (window.__SIN_SESION) { c.auth.onAuthStateChange = function (cb) { setTimeout(function () { cb('INITIAL_SESSION', null); }, 0); return { data: { subscription: { unsubscribe: function () {} } } }; };" +
  " c.auth.getSession = function () { return Promise.resolve({ data: { session: null }, error: null }); }; }" +
  " return c; }; })();";
// D8: AudioContext falso. Empieza «suspended» (el navegador pide un toque para sonar) o «running», según sessionStorage.
// Como el navegador, solo arranca con resume() durante un toque del usuario; sin toque, la promesa queda esperando.
function audioFalso() {
  window.__notas = 0;
  class A { constructor() { this.state = sessionStorage.getItem("audio-inicio") || "suspended"; this.currentTime = 0; this.destination = {}; this.onstatechange = null; }
    resume() { if (this.state === "running") return Promise.resolve(); if (!navigator.userActivation.isActive) return new Promise(() => {});
      this.state = "running"; const f = this.onstatechange; setTimeout(() => { if (f) f.call(this, new Event("statechange")); }, 0); return Promise.resolve(); }
    createOscillator() { return { frequency: {}, connect() {}, start() { window.__notas++; }, stop() {} }; }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; } }
  window.AudioContext = A; window.webkitAudioContext = A;
}

// Mesas de Feria con estados variados: comiendo, pidió la cuenta (hace 7 min), platos listos, sin enviar, más de 1 hora y
// alguien tomando el pedido (Rin)
function sembrarMesas() {
  const S = window.__S, ahora = Date.now(), iso = (m) => new Date(ahora - m * 60000).toISOString();
  let id = 5000;
  const mk = (table_id, min, platos, extra) => {
    const o = Object.assign({ id: ++id, kind: "mesa", table_id, label: "", status: "abierta", service_pct: 10, opened_at: iso(min), opened_by_id: 1 }, extra || {});
    S.orders.push(o);
    platos.forEach((x) => S.items.push({ id: ++id, order_id: o.id, dish_id: x[0], name: x[1], variant: x[2] || "", option: "", notes: "", qty: x[3], unit_price: x[4],
      status: x[5] === "p" ? "pendiente" : "enviado", sent_at: iso(Math.max(1, min - 2)), ready_at: x[5] === "l" || x[5] === "s" ? iso(1) : null, served_at: x[5] === "s" ? iso(0) : null }));
    return o;
  };
  mk(101, 25, [[11, "Tonkotsu", "Gr", 1, 15, "s"], [4, "Gyozas", "", 2, 5, "s"]]);
  mk(103, 48, [[10, "Hokage", "", 1, 25, "s"]], { precuenta_at: iso(7) });
  mk(104, 18, [[7, "Amaterasu", "Peq", 1, 10, "l"], [8, "Kyubi", "Gr", 1, 12, "l"]]);
  mk(106, 3, [[1, "Pollo Saiyan", "Peq", 1, 8, "p"]]);
  mk(108, 72, [[15, "Teuchi", "Gr", 1, 15, "s"]]);
  mk(110, 12, [[12, "Kakashi", "Peq", 1, 10, ""]]);
  mk(112, 35, [[17, "Luffy", "", 2, 6, "s"]], { precuenta_at: iso(2) });
  const t = mk(115, 1, []);
  window.__ATT = window.__ATT || {}; window.__ATT[t.id] = { id: 3, name: "Rin", dev: "Tablet Tokio" };
  mk(117, 40, [[16, "Sanji", "", 2, 6, "s"]]);
  mk(119, 15, [[21, "Roll Agatsuma", "", 1, 10, ""]]);
}

(async () => {
  await new Promise((r) => srv.listen(8941, r));
  const b = await chromium.launch();
  const err = [];
  const nueva = async (w, h, falso) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true });
    await ctx.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript", body: falso || FALSO_POS }));
    await ctx.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
    const p = await ctx.newPage(); p.on("pageerror", (e) => err.push(e.message)); p.on("dialog", (d) => d.accept().catch(() => {}));
    return p;
  };
  const vis = (p, sel) => p.isVisible(sel).catch(() => false);
  const entrar = async (p, pin) => {
    await p.goto("http://localhost:8941/pos.html");
    await p.fill("#devEmail", "a@b.c"); await p.fill("#devPass", "x"); await p.click("#device button");
    for (const k of pin) await p.click(`#pad [data-k="${k}"]`);
    await p.waitForSelector("#tablesView:not(.hidden)"); await p.waitForTimeout(400);
    if (await vis(p, "#annDlg")) await p.keyboard.press("Escape");
    if (await vis(p, "#shibuDlg")) { await p.click("#shibuOk").catch(() => {}); await p.waitForTimeout(300); }
    await p.evaluate(sembrarMesas); await p.evaluate(() => refreshState()); await p.waitForTimeout(500);
    await p.click('#areas [data-area="Feria"]'); await p.waitForTimeout(300);
    await p.evaluate(() => window.scrollTo(0, 0));
  };
  const abrirCaja = async (p) => {
    await p.click("#btnCaja"); await p.waitForSelector("#cashDlg[open]");
    if (await vis(p, "#openCash")) { await p.click("#openCash"); await p.waitForTimeout(500); }
    await p.click("#cashClose"); await p.waitForTimeout(300);
  };
  const veinte = (p) => p.evaluate(() => { const L = [...document.querySelectorAll("#areaBody .tables [data-table]")];
    return L.length + "/" + L.filter((x) => { const r = x.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth; }).length; });
  const paso = async (nombre, fn) => { try { await fn(); } catch (e) { fallos++; console.log("FALLÓ: " + nombre + " (" + e.message.split("\n")[0] + ")"); } };

  try {
    // ---------------------------------------------------------------- d1 y d6: el mapa en la Fire acostada (962×601)
    const m = await nueva(962, 601);
    await entrar(m, "1111");
    await paso("d1 mesera", async () => {
      ok((await veinte(m)) === "20/20", "d1: la mesera ve las 20 mesas de Feria en la Fire acostada (" + (await veinte(m)) + ")");
      ok(!/Caja cerrada|caja está cerrada/.test(await m.textContent("#banners")), "d1: a la mesera no le sale «Caja cerrada» (no puede resolverlo)");
      const pild = await m.evaluate(() => [...document.querySelectorAll("#banners .banner")].map((x) => parseFloat(getComputedStyle(x).borderTopLeftRadius)));
      ok(pild.length > 0 && pild.every((r) => r > 100), "d1: los avisos van en pastillas cortas (" + pild.join(", ") + ")");
    });
    await paso("d6 colores", async () => {
      const t = (n) => m.locator('#areaBody [data-table]:has(.num:text-is("' + n + '"))');
      const css = (n, p) => t(n).evaluate((x, p) => getComputedStyle(x)[p], p);
      ok((await css(1, "backgroundColor")) === "rgb(255, 255, 255)", "d6: «Comiendo» va en blanco (" + (await css(1, "backgroundColor")) + ")");
      const cuenta = await t(3).evaluate((x) => { const c = x.querySelector(".cuenta"); return { bg: getComputedStyle(x).backgroundColor, fs: c ? parseFloat(getComputedStyle(c).fontSize) : 0, txt: x.textContent.replace(/\s+/g, " ") }; });
      ok(cuenta.bg === "rgb(255, 201, 40)" && cuenta.fs >= 18 && /cuenta hace 7 min/.test(cuenta.txt), "d6: «Pidió la cuenta» va en Oro con los minutos grandes (" + JSON.stringify(cuenta) + ")");
      ok(/inset/.test(await css(4, "boxShadow")) && /rgb\(34, 120, 74\)/.test(await css(4, "boxShadow")) && (await t(4).evaluate((x) => x.classList.contains("has-ready"))), "d6: los platos listos llevan su franja verde");
      // El borde de la mesa cambia con una transición (border-color .15s): se lee hasta que termina (máx. 3 s), no a mitad
      const naranja = "rgb(243, 140, 50)", fin = Date.now() + 3000; let borde = await css(6, "borderTopColor");
      while (borde !== naranja && Date.now() < fin) { await m.waitForTimeout(150); borde = await css(6, "borderTopColor"); }
      ok(borde === naranja, "d6: los platos sin enviar llevan borde naranja (" + borde + ")");
      ok(/Platos listos/.test(await m.textContent("#areaBody .legend")), "d6: la leyenda explica la franja de «Platos listos»");
    });
    await paso("d15 pestañas", async () => {
      ok((await m.locator(".tabs button.on .cnt").evaluate((x) => getComputedStyle(x).backgroundColor)) === ROSA_OSCURO, "d15: el número de la pestaña elegida (13 px) va sobre rosa oscuro");
    });
    // ---------------------------------------------------------------- d2: el pedido entero a la vista mientras se toma
    await paso("d2", async () => {
      await m.click('#areaBody [data-table] .num:text-is("2")'); await m.waitForSelector("#orderView:not(.hidden)"); await feriaCliente(m); await m.waitForTimeout(300);
      const toca = async (cat, plato) => { await m.click(`#cats button:has-text("${cat}")`); await m.click(`#dishes button:has-text("${plato}")`); await m.waitForTimeout(150); };
      await toca("Entradas", "Gyozas");
      await toca("Ramen", "Tonkotsu"); await m.click('#dishVariants button:has-text("Gr")'); await m.click("#dishAdd");
      await m.click('#dishes button:has-text("Kakashi")'); await m.click('#dishVariants button:has-text("Peq")'); await m.click("#dishAdd");
      await toca("Bebidas", "Bubble Tea"); if (await vis(m, "#dishDlg")) { await m.click('#dishOptions button:has-text("Taro")').catch(() => {}); await m.click("#dishAdd"); }
      await m.click('#dishes button:has-text("Limonada rosa")');
      await toca("Postres", "Mochi");
      // (sin el aviso «Listo en cocina» de las mesas sembradas: mientras se ve, el pedido le deja su lugar abajo; ver d7)
      await m.evaluate(() => { const n = document.getElementById("readyNote"); if (n) n.classList.remove("show"); document.body.classList.remove("rn-on");
        document.getElementById("lines").scrollTop = 0; window.scrollTo(0, 0); }); await m.waitForTimeout(200);
      const ver = () => m.evaluate(() => { const box = document.getElementById("lines").getBoundingClientRect(), L = [...document.querySelectorAll("#lines .line")];
        const c = document.getElementById("cats").getBoundingClientRect();
        return { lineas: L.filter((x) => { const r = x.getBoundingClientRect(); return r.top >= box.top - 1 && r.bottom <= box.bottom + 1 && r.bottom <= innerHeight; }).length, total: L.length,
          secciones: [...document.querySelectorAll("#cats button")].filter((x) => { const r = x.getBoundingClientRect(); return r.left >= c.left - 1 && r.right <= c.right + 1 && r.bottom <= innerHeight; }).length + "/" + document.querySelectorAll("#cats button").length,
          columnas: getComputedStyle(document.getElementById("dishes")).gridTemplateColumns.split(" ").length,
          totales: !!document.querySelector("#totals .tot.mini") && !!document.querySelector("#totals .tot.big small") }; });
      let v = await ver();
      ok(v.total === 6 && v.lineas >= 5, "d2: con 6 platos anotados se ven al menos 5 líneas enteras (" + v.lineas + " de " + v.total + ")");
      ok(/^(\d+)\/\1$/.test(v.secciones) && v.columnas === 3, "d2: la carta muestra todas sus secciones (" + v.secciones + ") y los platos en 3 columnas");
      ok(v.totales, "d2: los totales van en 2 renglones (el detalle chico y el total grande con sus Bs)");
      await m.click("#moreBtn"); await m.waitForTimeout(200); v = await ver();
      ok(v.lineas >= 3, "d2: con «Más opciones» abierto siguen a la vista " + v.lineas + " líneas (antes, ninguna)");
      await m.click("#moreBtn");
      // d15: el tamaño elegido en la ventanita del plato va sobre rosa oscuro
      await m.click(`#cats button:has-text("Ramen")`); await m.click('#dishes button:has-text("Kisame")'); await m.click('#dishVariants button:has-text("Gr")');
      await m.waitForTimeout(400);   // los botones cambian de color con una transición corta
      ok((await m.locator("#dishVariants button.on").evaluate((x) => getComputedStyle(x).backgroundColor)) === ROSA_OSCURO, "d15: el chip elegido (tamaño, extras, notas) va sobre rosa oscuro");
      await m.click("#dishCancel");
      // «Mesas» guarda lo anotado en la mesa como «sin enviar» y lo avisa (auditoría 30/11, S2): se cierra el aviso
      await m.click("#back"); await m.waitForTimeout(300);
      // Flujo de sala (Edgar, 14/12): con platos sin enviar, salir pregunta «Enviar a cocina y salir» o «Guardar sin enviar»
      if (await vis(m, '#askDlg[open] [data-askv="guardar"]')) { await m.click('#askBtns [data-askv="guardar"]'); await m.waitForTimeout(300); }
      await m.click("#notice.show [data-nok]").catch(() => {});
    });
    // ---------------------------------------------------------------- d7: «Listo en cocina» sin tapar botones. Desde la auditoría del
    // 30/11 (S9) va arriba, sobre la barra de arriba, y no mueve nada (abajo, la pantalla subía 50 px mientras se veía)
    await paso("d7", async () => {
      await m.evaluate(() => { const S = window.__S, o = S.orders.find((x) => x.table_id === 110); S.items.find((i) => i.order_id === o.id).ready_at = new Date().toISOString(); return refreshState(); });
      await m.waitForSelector("#readyNote.show", { timeout: 4000 });
      await m.waitForTimeout(400);
      const barra = await m.evaluate(() => { const r = document.getElementById("readyNote").getBoundingClientRect(), h = document.querySelector("header").getBoundingClientRect();
        const der = ["btnCaja", "btnUser"].map((id) => document.getElementById(id)).filter((b) => b && b.offsetParent).every((b) => b.getBoundingClientRect().left >= r.right);
        return { t: Math.round(r.top), b: Math.round(r.bottom), hb: Math.round(h.bottom), der, rn: document.body.classList.contains("rn-on") }; });
      ok(barra.t === 0 && barra.b <= barra.hb + 1 && barra.der && !barra.rn, "d7: el aviso va arriba, sobre la barra de arriba, sin tapar sus botones ni mover la pantalla (" + JSON.stringify(barra) + ")");
      await m.click('#areaBody [data-table] .num:text-is("4")'); await m.waitForSelector("#orderView:not(.hidden)"); await feriaCliente(m); await m.waitForTimeout(300);
      const tapa = await m.evaluate(() => { const n = document.getElementById("readyNote"); if (!n.classList.contains("show")) return "sin aviso";
        const a = n.getBoundingClientRect(); return ["send", "precuenta", "pay", "moreBtn", "back", "served"].filter((id) => { const e = document.getElementById(id); if (!e || !e.offsetParent) return false;
          const r = e.getBoundingClientRect(); return r.left < a.right && r.right > a.left && r.top < a.bottom && r.bottom > a.top; }).join(",") || "nada"; });
      ok(tapa === "nada", "d7: con el aviso a la vista, no tapa ningún botón del pedido (tapa: " + tapa + ")");
      await m.click("#back"); await m.waitForTimeout(300);
    });
    // ---------------------------------------------------------------- d14: el mismo «× Cerrar» arriba a la derecha
    await paso("d14", async () => {
      const ids = await m.evaluate(() => ["waClose", "waImgClose", "markClose", "uniClose", "listClose", "incClose", "tabClose", "cashClose", "perfilClose", "jgoCerrar"]
        .filter((id) => { const e = document.getElementById(id); return !e || !e.classList.contains("xcerrar") || e.textContent.trim() !== "Cerrar"; }));
      ok(!ids.length, "d14: las diez ventanas que se cierran usan el mismo botón «× Cerrar»" + (ids.length ? " (faltan: " + ids.join(", ") + ")" : ""));
      const enSuLugar = async (abrir, id) => { await abrir(); await m.waitForTimeout(400);
        return m.evaluate((id) => { const x = document.getElementById(id), r = x.getBoundingClientRect(), d = x.closest("dialog").getBoundingClientRect();
          return r.height >= 44 && r.top - d.top < 70 && d.right - r.right < 60 ? "ok" : JSON.stringify({ h: r.height, top: r.top - d.top, der: d.right - r.right }); }, id); };
      ok((await enSuLugar(() => m.evaluate(() => abrirJuegos()), "jgoCerrar")) === "ok", "d14: en Juegos va arriba a la derecha y mide 44 px"); await m.click("#jgoCerrar");
      ok((await enSuLugar(() => m.evaluate(() => document.getElementById("perfilDlg").showModal()), "perfilClose")) === "ok", "d14: en Mi perfil va arriba a la derecha y mide 44 px");
      await m.evaluate(() => document.getElementById("perfilDlg").close());
      await m.evaluate(() => lock()); await m.waitForSelector("#pad [data-k]"); await m.click("#markMode");
      ok((await enSuLugar(async () => { for (const k of "1111") await m.click(`#pad [data-k="${k}"]`); await m.waitForSelector("#markDlg[open]"); }, "markClose")) === "ok",
        "d14: en Asistencia (antes abajo) va arriba a la derecha y mide 44 px");
      await m.click("#markClose");
    });
    await m.context().close();

    // ---------------------------------------------------------------- d1 cajera (con avisos y el resumen de caja), d4 y d11
    const c = await nueva(962, 601);
    await entrar(c, "2222");
    await paso("d1 cajera", async () => {
      ok(/Caja cerrada/.test(await c.textContent("#banners")), "d1: a quien cobra sí le sale «Caja cerrada»");
      await abrirCaja(c); await c.click('#areas [data-area="Feria"]'); await c.waitForTimeout(300); await c.evaluate(() => window.scrollTo(0, 0));
      ok((await veinte(c)) === "20/20", "d1: la cajera, con los avisos y el resumen de caja arriba, también ve las 20 mesas (" + (await veinte(c)) + ")");
      const franja = await c.evaluate(() => { const L = [...document.querySelectorAll("#summary .s")]; return L.length >= 4 && new Set(L.map((x) => Math.round(x.getBoundingClientRect().top))).size === 1; });
      ok(franja, "d1: el resumen de caja va en una sola franja");
      ok(/Meta de hoy · 71 %/.test(await c.textContent("#summary .s.meta")), "d1: la meta del día sigue en la franja");
    });
    await paso("d4", async () => {
      await c.click('#areaBody [data-table] .num:text-is("3")'); await c.waitForSelector("#orderView:not(.hidden)"); await feriaCliente(c);
      await c.click("#pay"); await c.waitForTimeout(300);
      if (await vis(c, "#cliDlg")) { await c.fill("#cQ", "04141234567"); await c.waitForSelector("#cName:visible, #cFicha:visible"); if (await vis(c, "#cName")) await c.fill("#cName", "Nami Sol"); await c.click("#cOk"); }
      await c.waitForSelector("#payDlg[open]"); await c.waitForTimeout(300);
      await c.click('#payMethods [data-m="efectivo_usd"]'); await c.$eval('#payLines [data-bill="50"]', (x) => x.click()); await c.waitForTimeout(400);
      const v = await c.evaluate(() => { const d = document.getElementById("payDlg"), dr = d.getBoundingClientRect();
        const ve = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); let n = el.parentElement, ok = r.height > 0 && r.top >= dr.top - 1 && r.bottom <= Math.min(dr.bottom, innerHeight) + 1;
          while (n && n !== d) { const s = getComputedStyle(n); if (/(auto|scroll|hidden)/.test(s.overflowY)) { const z = n.getBoundingClientRect(); if (r.top < z.top - 1 || r.bottom > z.bottom + 1) ok = false; } n = n.parentElement; } return ok; };
        const q = (s) => document.querySelector(s);
        return { ancho: Math.round(dr.width), izq: Math.round(q(".pay-izq").getBoundingClientRect().left), der: Math.round(q(".pay-der").getBoundingClientRect().left),
          faltan: [["total", "#payTotal"], ["métodos", '#payMethods [data-m="punto_juridico"]'], ["pago", "#payLines .pay"], ["vuelto", "#payRest"], ["cómo dar el vuelto", '#changeCur [data-cur="MIX"]'], ["confirmar", "#payOk"]]
            .filter((x) => !ve(q(x[1]))).map((x) => x[0]) }; });
      ok(v.ancho >= 900 && v.der > v.izq + 400, "d4: el cobro es una ventana ancha en dos columnas (" + v.ancho + " px)");
      ok(!v.faltan.length, "d4: con un billete puesto se ven a la vez el total, los métodos, el pago, el vuelto, cómo darlo y «Confirmar cobro»" + (v.faltan.length ? " (no se ven: " + v.faltan.join(", ") + ")" : ""));
      // D13 (auditoría 30/11): «A cuenta» y debajo «empleado» en letra chica, sin paréntesis; ningún método se sale de su botón
      const m13 = await c.evaluate(() => { const b = document.querySelector('#payMethods [data-m="cuenta"]'), s = b && b.querySelector("small");
        return { texto: b ? b.innerText.trim().replace(/\s*\n+\s*/g, " / ") : "no está", chica: !!s && parseFloat(getComputedStyle(s).fontSize) < parseFloat(getComputedStyle(b).fontSize),
          salen: [...document.querySelectorAll("#payMethods button")].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.innerText.trim().replace(/\s+/g, " ") + " " + x.scrollWidth + ">" + x.clientWidth) }; });
      ok(m13.texto === "A cuenta / empleado" && m13.chica, "D13: el botón dice «A cuenta» y debajo «empleado» en letra chica, sin paréntesis (" + m13.texto + ")");
      ok(!m13.salen.length, "D13: en la Fire acostada ningún método de pago se sale de su botón" + (m13.salen.length ? " (" + m13.salen.join(", ") + ")" : ""));
      await c.click("#payCancel"); await c.waitForTimeout(200); await c.click("#back"); await c.waitForTimeout(300);
    });
    await paso("d11", async () => {
      await c.click("#btnCaja"); await c.waitForSelector("#cashDlg[open]"); await c.waitForTimeout(400);
      const d = await c.evaluate(() => { const r = document.getElementById("cashDlg").getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)].join(","); });
      ok(d === "0,0,962,601", "d11: la caja ocupa la pantalla completa (" + d + ")");
      await c.click('#cashBody [data-ctab="cierre"]'); await c.waitForTimeout(300);
      const l = await c.evaluate(() => { const s = document.querySelector("#cashBody .csteps").getBoundingClientRect(), t = document.querySelector("#cashBody .arqueo").getBoundingClientRect(), f = document.querySelector("#cashBody .cashfoot").getBoundingClientRect();
        return { pasosDer: Math.round(s.right), conteoIzq: Math.round(t.left), pie: f.bottom <= innerHeight + 1 && f.top > t.top }; });
      ok(l.pasosDer < 300 && l.conteoIzq > l.pasosDer && l.pie, "d11: en «Cerrar caja» los pasos van a la izquierda, el conteo a la derecha y la diferencia abajo (" + JSON.stringify(l) + ")");
      ok(await c.evaluate(() => { const x = document.getElementById("cashClose"), r = x.getBoundingClientRect(); return r.height >= 44 && r.right > innerWidth - 60 && r.top < 70; }), "d14: «× Cerrar» de la caja arriba a la derecha");
      await c.click("#cashClose");
    });
    await c.context().close();

    // ---------------------------------------------------------------- d6 en el teléfono: 3 columnas y nada se sale de su tarjeta
    const t = await nueva(390, 844);
    await entrar(t, "1111");
    await paso("d6 teléfono", async () => {
      const r = await t.evaluate(() => { const g = document.querySelector("#areaBody .tables"), cols = getComputedStyle(g).gridTemplateColumns.split(" ").length;
        const fuera = [...document.querySelectorAll("#areaBody .tables [data-table] .pill, #areaBody .tables [data-table] .pend")].filter((x) => { const a = x.getBoundingClientRect(), z = x.closest("button").getBoundingClientRect(); return a.right > z.right + 0.5; }).length;
        return { cols, fuera, ancho: document.documentElement.scrollWidth <= innerWidth }; });
      ok(r.cols === 3 && r.fuera === 0 && r.ancho, "d6: en el teléfono las mesas van en 3 columnas y «esperando» no se sale de la tarjeta (" + JSON.stringify(r) + ")");
    });
    await paso("d7 teléfono", async () => {
      await t.evaluate(() => { const S = window.__S, o = S.orders.find((x) => x.table_id === 110); S.items.find((i) => i.order_id === o.id).ready_at = new Date().toISOString(); return refreshState(); });
      await t.waitForSelector("#readyNote.show", { timeout: 4000 }); await t.waitForTimeout(400);
      // justo encima de la barra de abajo: sin hueco y sin taparla (si la barra crece, ella queda encima del aviso)
      const pegada = (id) => t.evaluate((id) => { const n = document.getElementById("readyNote"), bar = document.getElementById(id), r = n.getBoundingClientRect(), q = bar.getBoundingClientRect();
        if (!n.classList.contains("show")) return "sin aviso";
        const arriba = bar.contains(document.elementFromPoint(q.left + 12, q.top + 1)), dot = bar.querySelector(".dot"), d = dot && dot.getBoundingClientRect();
        const numero = !d || !d.width || dot.contains(document.elementFromPoint(d.left + d.width / 2, d.top + d.height / 2));
        return r.bottom >= q.top - 1 && arriba && numero && Math.round(r.width) === innerWidth ? "pegada" : JSON.stringify({ aviso: Math.round(r.bottom), barra: Math.round(q.top), arriba, numero }); }, id);
      const alto = await t.evaluate(() => Math.round(document.getElementById("bottomNav").getBoundingClientRect().height));
      ok((await pegada("bottomNav")) === "pegada" && alto <= 80, "d7: en el teléfono el aviso va justo encima de la barra de abajo, de una línea, sin tapar el número de «Por cobrar» (" + alto + " px)");
      await t.click('#areaBody [data-table] .num:text-is("1")'); await t.waitForSelector("#orderView:not(.hidden)"); await feriaCliente(t); await t.waitForTimeout(300);
      const enPedido = await pegada("orderBar");
      ok(enPedido === "pegada", "d7: dentro del pedido, el aviso va justo encima de la barra del pedido (" + enPedido + ")");
      await t.click("#back"); await t.waitForTimeout(300);
    });
    await paso("d4 teléfono", async () => {
      ok(await t.evaluate(() => { const a = document.getElementById("payTotal"), b = document.getElementById("payMethods"); return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? true : getComputedStyle(document.querySelector("#payDlg .pay-total")).order < getComputedStyle(b).order; }),
        "d4: en el teléfono el cobro sigue en una columna, con el total arriba de los métodos");
    });
    await t.context().close();

    // ---------------------------------------------------------------- d5 y d10: Gestión en el teléfono
    const g = await nueva(390, 844, FALSO_GES);
    await g.goto("http://localhost:8941/gestion.html");
    await g.waitForSelector("#app:not(.hidden)", { timeout: 8000 });
    await g.waitForSelector("#iniAlertas .alerta", { timeout: 6000 }).catch(() => {});
    await g.waitForSelector("#pnSem .s", { timeout: 6000 }).catch(() => {});
    await paso("d5", async () => {
      const r = await g.evaluate(() => { const y = (s) => Math.round(document.querySelector(s).getBoundingClientRect().top + scrollY);
        return { alertas: y("#iniAlertas"), panel: y("#iniInd"), n: document.querySelectorAll("#iniAlertas .alerta").length, cuantas: document.getElementById("iniCuantas").textContent,
          titulo: document.querySelector(".card.revisar h2").textContent, estadoCols: getComputedStyle(document.getElementById("iniEstado")).gridTemplateColumns.split(" ").length,
          semCols: getComputedStyle(document.getElementById("pnSem")).gridTemplateColumns.split(" ").length }; });
      ok(r.alertas < r.panel && r.alertas < 900, "d5: «Para revisar» está en la primera pantalla, antes del panel (" + r.alertas + " px)");
      ok(/^Para revisar/.test(r.titulo) && r.n > 0 && r.cuantas === String(r.n), "d5: «Para revisar» dice cuántas cosas hay (" + r.cuantas + ")");
      ok(r.estadoCols === 2 && r.semCols === 2, "d5: el estado del local en pastillas de a dos y los semáforos de dos en dos");
      ok(/Laptop de caja/.test(await g.textContent("#iniEstado")), "d5: el estado sigue diciendo cómo está la laptop de caja");
    });
    await paso("d10 disponible", async () => {
      await g.click('#secs [data-sec="carta"]'); await g.click('#tabs [data-tab="platos"]'); await g.waitForTimeout(800);
      const fila = g.locator(".dish-row", { hasText: "Gyozas" }).first();
      const r = await fila.evaluate((x) => { const i = x.querySelector("input.avail"), l = i.closest("label"), a = i.getBoundingClientRect(), b = l.getBoundingClientRect();
        return { i: Math.round(a.width) + "×" + Math.round(a.height), alto: Math.round(b.height), dice: [...l.querySelectorAll("span")].filter((s) => s.offsetParent).map((s) => s.textContent).join() }; });
      ok(r.i === "52×30" && r.alto >= 44 && r.dice === "Disponible", "d10: «Disponible» es un interruptor grande (" + JSON.stringify(r) + ")");
      await fila.locator("input.avail").uncheck(); await g.waitForTimeout(300);
      const dice = await fila.evaluate((x) => [...x.querySelectorAll(".avl span")].filter((s) => s.offsetParent).map((s) => s.textContent).join());
      ok(dice === "Agotado" && await g.evaluate(() => window.__G.calls.some((c) => c.table === "dishes" && c.op === "update" && c.value.available === false)), "d10: al tocarlo dice «Agotado» y guarda lo mismo que antes");
    });
    await paso("d10 pagar", async () => {
      await g.click('#secs [data-sec="equipo"]'); await g.click('#tabs [data-tab="nomina"]'); await g.waitForTimeout(1000);
      const chk = g.locator("input.paychk").first();
      const antes = await chk.evaluate((x) => ({ alto: Math.round(x.getBoundingClientRect().height), dice: getComputedStyle(x, "::before").content }));
      ok(antes.alto >= 44 && antes.dice === '"Pagar"', "d10: en Nómina hay un botón «Pagar» de 44 px (" + JSON.stringify(antes) + ")");
      await chk.check(); await g.waitForTimeout(500);
      const despues = await g.locator("input.paychk").first().evaluate((x) => getComputedStyle(x, "::before").content);
      ok(despues === '"✓ Pagado"' && await g.evaluate(() => window.__G.tables.payroll_payments.length === 1), "d10: al tocarlo pasa a «✓ Pagado» y guarda el pago");
    });
    await g.context().close();

    // ---------------------------------------------------------------- Auditoría de diseño del 30/11
    // D1 · Gestión en la computadora: los títulos de 12 px, las fichas rosadas («Ventas de hoy»…) y los botones con letra blanca
    // van en el rosa oscuro de la tablet (#C8327F); el título «Gestión» sigue en el rosa de marca. Nada rosado queda bajo el contraste.
    const gd = await nueva(1280, 800, FALSO_GES);
    await gd.goto("http://localhost:8941/gestion.html");
    await gd.waitForSelector("#app:not(.hidden)", { timeout: 8000 });
    await gd.waitForSelector("#pnSem .s", { timeout: 6000 }).catch(() => {});
    await paso("D1 Gestión", async () => {
      const malos = [];
      const medir = async (donde) => { (await gd.evaluate(medirContraste, { rosa: true })).forEach((x) => malos.push(donde + ": " + x)); };
      await medir("Inicio");
      for (const [sec, tab] of [["dinero", "ventas"], ["dinero", "resumen"], ["carta", "platos"], ["cocina", "inventario"], ["equipo", "nomina"], ["clientes", "clientes"], ["clientes", "opiniones"], ["ajustes", "general"]]) {
        await gd.click('#secs [data-sec="' + sec + '"]'); await gd.click('#tabs [data-tab="' + tab + '"]'); await gd.waitForTimeout(700); await medir(tab);
      }
      ok(!malos.length, "D1: en Gestión ningún texto rosado queda bajo el contraste (títulos, «Ventas de hoy», botones)" + (malos.length ? ": " + malos.slice(0, 12).join(" · ") : ""));
      const t = await gd.evaluate(() => { const c = (s, k) => { const e = document.querySelector(s); return e ? getComputedStyle(e)[k] : "no está"; };
        return { titulo: c("header.top h1", "color"), boton: c("#addCli", "backgroundColor") }; });
      ok(t.titulo === "rgb(234, 91, 166)" && t.boton === ROSA_OSCURO, "D1: el título «Gestión» sigue en el rosa de marca y los botones van en rosa oscuro (" + JSON.stringify(t) + ")");
    });
    await gd.context().close();

    // D12 · Los errores al entrar, en español (contraseña incorrecta, demasiados intentos, sin conexión); el texto original
    // de Supabase va solo al registro de errores. En la pantalla de listos, la tablet, Gestión, comandas y cocina (Nex).
    await paso("D12", async () => {
      const config = fs.readFileSync(path.join(ROOT, "config.js"), "utf8").replace(/NEX_ENABLED:\s*false/, "NEX_ENABLED: true").replace(/SENTRY_DSN:\s*"[^"]*"/, 'SENTRY_DSN: ""');
      for (const [pagina, falso, email, clave, boton, aviso, verbo, casos] of [
        ["listos.html", FALSO_POS, "#email", "#password", "#login button", "#loginErr", "entrar", ["mala", "muchos", "sinred", "otro"]],
        ["pos.html", FALSO_POS, "#devEmail", "#devPass", "#device button", "#devErr", "activar", ["mala", "sinred"]],
        ["gestion.html", FALSO_GES, "#email", "#password", '#login button[type="submit"]', "#loginErr", "entrar", ["mala", "muchos"]],
        ["comandas.html", FALSO_POS, "#email", "#password", "#login button", "#loginErr", "entrar", ["mala"]],
        ["cocina.html", FALSO_POS, "#email", "#password", "#loginForm button", "#loginErr", "entrar", ["mala"]]]) {
        const x = await nueva(962, 601, falso + FALLA_ENTRAR);
        await x.addInitScript(() => { window.__SIN_SESION = true; window.__registro = []; window.Sentry = { captureMessage: (m) => window.__registro.push(String(m)) }; });
        if (pagina === "cocina.html") await x.route("**/config.js", (r) => r.fulfill({ contentType: "application/javascript", body: config }));
        await x.goto("http://localhost:8941/" + pagina);
        await x.waitForSelector(email, { state: "visible", timeout: 6000 });
        for (const k of casos) {
          await x.evaluate((e) => { window.__ERR_ENTRAR = e; window.__registro.length = 0; }, ERR_ENTRAR[k]);
          await x.evaluate((s) => { document.querySelector(s).textContent = ""; }, aviso);
          await x.fill(email, "sala@ejemplo.test"); await x.fill(clave, "clave-mala"); await x.click(boton);
          for (let i = 0; i < 30 && !(await x.textContent(aviso)).trim(); i++) await x.waitForTimeout(100);
          const dice = (await x.textContent(aviso)).trim(), reg = await x.evaluate(() => window.__registro.join(" | "));
          const quiere = "No se pudo " + verbo + DICE_ENTRAR[k];
          ok(dice === quiere, "D12: " + pagina + " (" + ERR_ENTRAR[k].message + ") dice «" + dice + "»");
          ok(pagina === "cocina.html" || reg.includes(ERR_ENTRAR[k].message), "D12: " + pagina + ": el texto original solo va al registro de errores (" + (reg || "nada") + ")");
        }
        await x.context().close();
      }
    });

    // D8 · Pantalla de pedidos listos (de cara al cliente): un minuto después de activar el sonido, «🔔 Sonido activo» y «⛶»
    // se esconden (un cliente ya no puede apagar el aviso) y vuelven con un toque largo. El «apagado» no se guarda: al
    // recargar el sonido vuelve y, si el navegador pide un toque para sonar, la pantalla pide activarlo otra vez.
    await paso("D8", async () => {
      const l = await nueva(962, 601);
      await l.addInitScript(audioFalso);
      await l.clock.install();
      await l.goto("http://localhost:8941/listos.html");
      // (con Enter y sin tocar la pantalla: en la pantalla real la sesión queda guardada y al recargar nadie toca nada)
      const entrar = async () => { await l.waitForSelector("#email", { state: "visible" }); await l.fill("#email", "sala@ejemplo.test"); await l.fill("#password", "x"); await l.press("#password", "Enter");
        await l.waitForSelector("#app:not(.hidden)"); await l.waitForTimeout(300); };
      const ver = async () => ({ sonido: await l.isVisible("#sound"), full: await l.isVisible("#full"), dice: (await l.textContent("#sound")).trim() });
      const toque = async (ms) => { await l.mouse.move(300, 420); await l.mouse.down(); await l.waitForTimeout(ms); await l.mouse.up(); await l.waitForTimeout(150); };
      await entrar();
      let v = await ver();
      ok(v.sonido && v.full && v.dice === "🔔 Activar sonido", "D8: al entrar pide activar el sonido (" + JSON.stringify(v) + ")");
      await l.click("#sound"); await l.waitForTimeout(150);
      await l.clock.fastForward(59000); v = await ver();
      ok(v.sonido && v.full && v.dice === "🔔 Sonido activo", "D8: con el sonido activo, los botones siguen a la vista casi un minuto (" + JSON.stringify(v) + ")");
      await l.clock.fastForward(2000); v = await ver();
      ok(!v.sonido && !v.full, "D8: al minuto de activar el sonido, «Sonido activo» y «⛶» se esconden (" + JSON.stringify(v) + ")");
      await toque(100); v = await ver();
      ok(!v.sonido && !v.full, "D8: un toque corto (un cliente) no los muestra");
      await toque(1000); v = await ver();
      ok(v.sonido && v.full && v.dice === "🔔 Sonido activo", "D8: con un toque largo vuelven (" + JSON.stringify(v) + ")");
      await l.clock.fastForward(61000); v = await ver();
      ok(!v.sonido && !v.full, "D8: y al minuto se esconden otra vez");
      await toque(1000); await l.click("#sound"); await l.waitForTimeout(150);
      await l.clock.fastForward(61000); v = await ver();
      const guardado = await l.evaluate(() => localStorage.getItem("listos-sonido"));
      ok(v.sonido && v.full && v.dice === "🔔 Activar sonido" && guardado === "1", "D8: apagado, los botones quedan a la vista pidiendo activarlo y el «apagado» no se guarda (" + JSON.stringify(v) + ", guardado: " + guardado + ")");
      // Al recargar (por ejemplo, con una versión nueva) el sonido vuelve. Si el navegador pide un toque para sonar, lo pide
      await l.reload(); await entrar(); v = await ver();
      ok(v.sonido && v.full && v.dice === "🔔 Activar sonido", "D8: al recargar, si el navegador pide un toque, la pantalla pide activar el sonido otra vez (" + JSON.stringify(v) + ")");
      await l.mouse.click(300, 420); await l.waitForTimeout(200); v = await ver();
      ok(v.dice === "🔔 Sonido activo", "D8: con un toque en cualquier parte el sonido queda activo (" + v.dice + ")");
      await l.clock.fastForward(61000); v = await ver();
      ok(!v.sonido && !v.full, "D8: y al minuto los botones se esconden");
      await l.evaluate(() => sessionStorage.setItem("audio-inicio", "running"));
      await l.reload(); await entrar(); v = await ver();
      ok(v.dice === "🔔 Sonido activo", "D8: si el navegador deja sonar sin tocar (recarga sola con la versión nueva), el sonido sigue activo (" + v.dice + ")");
      await l.clock.fastForward(61000); v = await ver();
      ok(!v.sonido && !v.full, "D8: y los botones se esconden al minuto");
      await l.context().close();
    });

    // ---------------------------------------------------------------- Mi perfil (Edgar, 2/12: arreglos de Mi perfil), en la tablet de
    // pie (601×962) y el teléfono (390×844)
    ok(!!FALSO_MIS, "Mi perfil: están las funciones falsas de misiones de recorrido-shibu.js");
    for (const [w, h] of [[601, 962], [390, 844]]) {
      const k = w + "×" + h, f = await nueva(w, h, FALSO_PERFIL), tablet = w > 600;
      // Se mide con las letras ya cargadas (Poppins): lo que se ve en la tablet, no el primer dibujo con la letra de reemplazo
      const letras = async () => { await f.evaluate(() => document.fonts.ready.then(() => true)); await f.waitForTimeout(100); };
      const seccion = async (t, modo) => { await f.evaluate(([t, m]) => { if (m) VM.modo = m; document.querySelector('#perfilLado [data-hub="' + t + '"]').click(); }, [t, modo]); await f.waitForTimeout(600); await letras(); };
      await paso("Mi perfil " + k, async () => {
        await f.goto("http://localhost:8941/pos.html");
        await f.fill("#devEmail", "a@b.c"); await f.fill("#devPass", "x"); await f.click("#device button");
        for (const c of "1111") await f.click(`#pad [data-k="${c}"]`);
        await f.waitForSelector("#tablesView:not(.hidden)"); await f.waitForTimeout(300);
        if (await vis(f, "#annDlg")) await f.keyboard.press("Escape");
        await f.waitForSelector("#shibuDlg[open]", { timeout: 6000 }).catch(() => {});
        if (await vis(f, "#shibuDlg")) await f.evaluate(() => document.getElementById("shibuOk").click());
        await f.waitForTimeout(300);
        await f.evaluate(() => document.getElementById("btnShibu").click()); await f.waitForSelector("#perfilDlg[open]"); await f.waitForTimeout(700); await letras();
        // p3) «Cerrar» fuera del carnet y de su marco (el de bronce va 6 px por fuera)
        const c3 = await f.evaluate(() => { const c = document.querySelector("#perfilLado .carnet").getBoundingClientRect(), x = document.getElementById("perfilClose").getBoundingClientRect(), m = 6;
          return { toca: x.left < c.right + m && x.right > c.left - m && x.top < c.bottom + m && x.bottom > c.top - m, aire: Math.round(x.left - c.right - m) }; });
        ok(!c3.toca, "p3: " + k + ": «Cerrar» va fuera del carnet y de su marco (" + c3.aire + " px de aire)");
        // p4) El carnet compacto (Edgar, 13/12): el nombre y los tokens no se enciman, y nada se sale del carnet
        const c4 = await f.evaluate(() => { const c = document.querySelector("#perfilLado .carnet").getBoundingClientRect();
          const n = document.querySelector("#perfilLado .carnet-nombre").getBoundingClientRect(), t = document.querySelector("#perfilLado .perfil-saldos .pts").getBoundingClientRect();
          const es = document.querySelector("#perfilLado .carnet-estrellas"), e = es.getBoundingClientRect();
          const dentro = (r) => r.left >= c.left - 0.5 && r.right <= c.right + 0.5 && r.top >= c.top - 0.5 && r.bottom <= c.bottom + 0.5;
          const piezas = [...es.querySelectorAll(".ce-nv, .ce-barra, .ce-num")].map((x) => x.getBoundingClientRect());
          return { encima: n.right > t.left + 0.5 && n.left < t.right && n.bottom > t.top + 0.5 && n.top < t.bottom - 0.5, dentro: dentro(n) && dentro(t) && dentro(e) && piezas.every(dentro) }; });
        ok(!c4.encima && c4.dentro, "p4: " + k + ": el carnet compacto: el nombre y los tokens no se enciman y nada se sale (" + JSON.stringify(c4) + ")");
        // p2) La tira de secciones: margen a los dos lados; en la tablet caben las cinco enteras (con «Logros», Edgar 3/12; sin «Jugar», Parte 4) sin
        // encimarse; en el teléfono se desliza y el borde por donde siguen más se desvanece
        const tira = () => f.evaluate(() => { const nav = document.querySelector("#perfilLado .hub-nav"), n = nav.getBoundingClientRect(), L = [...nav.querySelectorAll(".hub-tab")].map((b) => b.getBoundingClientRect());
          return { tabs: L.length, enteras: L.filter((r) => r.left >= Math.max(n.left, 0) - 0.5 && r.right <= Math.min(n.right, innerWidth) + 0.5).length, izq: Math.round(L[0].left),
            encima: L.some((a, i) => L.some((c, j) => j > i && a.right > c.left + 0.5 && c.right > a.left + 0.5)),
            der: Math.round(innerWidth - L[L.length - 1].right), desliza: nav.scrollWidth > nav.clientWidth + 1, aviso: ["mas-izq", "mas-der"].filter((c) => nav.classList.contains(c)).join(",") }; });
        let c2 = await tira();
        if (tablet) ok(c2.tabs === 5 && c2.enteras === 5 && !c2.desliza && !c2.encima && c2.izq >= 8 && c2.der >= 8, "p2: " + k + ": las cinco secciones (con Logros) caben enteras, sin encimarse y con margen a los dos lados (" + JSON.stringify(c2) + ")");
        else {
          ok(c2.desliza && c2.izq >= 8 && c2.aviso === "mas-der", "p2: " + k + ": la tira empieza con margen y, como se desliza, se desvanece por la derecha (" + JSON.stringify(c2) + ")");
          await f.evaluate(() => { const n = document.querySelector("#perfilLado .hub-nav"); n.scrollLeft = n.scrollWidth; }); await f.waitForTimeout(300);
          c2 = await tira();
          ok(c2.der >= 8 && c2.aviso === "mas-izq", "p2: " + k + ": deslizada hasta el final, «Expendedora» queda entera con margen y se desvanece por la izquierda (" + JSON.stringify(c2) + ")");
        }
        // p5) (Edgar, 14/12: en «Hoy» solo la información de las misiones) sin los botones de Expendedora y Potenciadores abajo
        const c5 = await f.evaluate(() => document.querySelectorAll("#perfilBody .hub-atajos, #perfilBody .hub-atajo, #perfilBody .hub-premios").length);
        ok(c5 === 0, "p5: " + k + ": «Hoy» ya no tiene los botones de Expendedora y Potenciadores ni «Mis premios» (" + c5 + ")");
        // p6) El Top maid (Parte 5: la tabla arcade): en la tablet los tokens y el premio de la 1.ª se leen (15 y 12 px o más) y la
        // tabla cabe en la sección sin que nada se corte (el nombre largo termina en «…»)
        await seccion("top");
        const c6 = await f.evaluate(() => { const s = document.querySelector("#perfilBody .tp-arc"), fs = (t) => Math.round(parseFloat(getComputedStyle(t).fontSize) * 10) / 10;
          const pts = [...s.querySelectorAll(".tp-fila .tp-pts")], pie = s.querySelector(".tp-arc-pie"), caja = document.getElementById("perfilBody").getBoundingClientRect(), r = s.getBoundingClientRect();
          const cortadas = [...s.querySelectorAll(".tp-fila > span:not(.tp-nom), .tp-arc-cab > span, .tp-arc-pie")].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.className || x.textContent);
          return { pts: pts.map(fs), pie: fs(pie), cortadas: cortadas, caben: r.left >= caja.left - 1 && r.right <= caja.right + 1 && !cortadas.length && pie.getBoundingClientRect().right <= r.right + 0.5 }; });
        if (tablet) ok(c6.pie >= 12 && Math.min(...c6.pts) >= 15 && c6.caben, "p6: " + k + ": en la tabla del Top maid los tokens y el premio se leen y todo cabe (" + JSON.stringify(c6) + ")");
        else ok(c6.caben, "p6: " + k + ": en el teléfono la tabla del Top maid también cabe (" + JSON.stringify(c6) + ")");
        // p1) En la tablet de pie la expendedora entra entera y el botón MANTÉN se ve, sin nada encima (antes el panel pegado
        // abajo tapaba la segunda fila y cortaba el botón). Desde los drops el vidrio se desliza por sus 4 filas: el primer
        // estante se lee entero y nada tapa los precios ni los nombres que quedan a la vista
        if (tablet) {
          await seccion("tienda", "premios");
          const maquina = () => f.evaluate(() => { const ve = (el) => { const r = el.getBoundingClientRect(); if (r.top < -0.5 || r.left < -0.5 || r.bottom > innerHeight + 0.5 || r.right > innerWidth + 0.5) return false;
              const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!t && (t === el || el.contains(t)); };
            const v = document.querySelector("#perfilBody .vm").getBoundingClientRect(), L = (s) => [...document.querySelectorAll(s)], vid = document.getElementById("vmSlots").getBoundingClientRect();
            const vista = (el) => { const r = el.getBoundingClientRect(); return r.top >= vid.top - 0.5 && r.bottom <= vid.bottom + 0.5; };
            // (Parte 5: el código y el precio son pegatinas sobre el dibujo; la etiqueta ya no es una caja)
            const et = L("#vmSlots .vm-etiqueta b, #vmSlots .vm-etiqueta > span").filter(vista), no = L("#vmSlots .vm-nombre").filter(vista);
            return { entera: v.top >= 0 && v.left >= 0 && v.bottom <= innerHeight + 0.5 && v.right <= innerWidth + 0.5, boton: ve(document.getElementById("vmComprar")),
              precios: et.filter(ve).length + "/" + et.length, nombres: no.filter(ve).length + "/" + no.length,
              primera: L("#vmSlots .vm-slot").slice(0, 3).every((s) => [".vm-etiqueta b", ".vm-etiqueta > span", ".vm-nombre"].every((q) => { const e = s.querySelector(q); return !e || ve(e); })),
              elegido: (() => { const s = document.querySelector("#vmSlots .vm-slot.sel"); return !s || [".vm-etiqueta b", ".vm-etiqueta > span", ".vm-nombre"].every((q) => { const e = s.querySelector(q); return !e || ve(e); }); })(),
              scroll: document.getElementById("vmSlots").scrollHeight - document.getElementById("vmSlots").clientHeight }; });
          const todos = (x) => { const [a, n] = x.split("/").map(Number); return n >= 3 && a === n; };
          // (Edgar, 9/12: la máquina entera a la vista sin deslizar; el botón MANTÉN sale en el globo de lo que se toca, al lado)
          let c1 = await maquina();
          ok(c1.entera && c1.scroll <= 1 && c1.primera && todos(c1.precios) && todos(c1.nombres), "p1: " + k + ": la expendedora entra entera y sin deslizar, con todos los precios y nombres a la vista sin nada encima (" + JSON.stringify(c1) + ")");
          await f.click('#vmSlots .vm-slot[data-i="1"]'); await f.waitForTimeout(300);
          c1 = await maquina();
          ok(c1.boton && c1.elegido && await f.isEnabled("#vmComprar"), "p1: " + k + ": con el Taiyaki elegido su globo sale al lado con el botón prendido y a la vista, sin tapar su precio ni su nombre (" + JSON.stringify(c1) + ")");
        }
      });
      await f.context().close();
    }
  } catch (e) { fallos++; console.log("FALLÓ: " + e.message.split("\n")[0]); }
  ok(err.length === 0, "sin errores de JavaScript" + (err.length ? ": " + err.slice(0, 3).join(" | ") : ""));
  await b.close(); srv.close();
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE LA REVISIÓN DE DISEÑO PASARON");
})();
