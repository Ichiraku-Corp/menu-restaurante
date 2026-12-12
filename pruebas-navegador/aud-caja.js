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

    // ---------------------------------------------------------------- K2: el abono repetido tras un corte
    await paso("K2", async () => {
      await pedido("K2 entre dos", 8);   // Ref 40
      await S(() => { const f = window.__payOrigK2 = window.__R.pos_pay; window.__payK2 = []; let n = 0;
        // 1ª: no llega a la base (corte); 2ª: la base la anota pero la respuesta se pierde; después, normal
        window.__R.pos_pay = function (a) { window.__payK2.push(a); n++; if (n === 1) throw { message: "upstream request timeout" }; const r = f(a); if (n === 2) throw { message: "upstream request timeout" }; return r; }; });
      await cobrar();
      await p.click('#payMethods [data-m="punto_juridico"]'); await espera(150);
      await p.locator("#payLines .amt").last().fill("1050"); await p.locator("#payLines .amt").last().dispatchEvent("input");   // Bs 1.050 = Ref 20
      await p.click("#payPartial"); await espera(700);
      ok(await S(() => pays.length === 0) && /En esta cuenta todavía no hay ningún pago anotado/.test(await txt("#payErr")),
        "K2: tras un error se vacían los pagos y dice que todavía no quedó nada anotado");
      await p.click('#payMethods [data-m="punto_juridico"]'); await espera(150);
      await p.locator("#payLines .amt").last().fill("1050"); await p.locator("#payLines .amt").last().dispatchEvent("input");
      await p.click("#payPartial"); await espera(700);
      const ops = await S(() => window.__payK2.map((a) => a.p_op));
      ok(ops.length === 2 && /^[A-Za-z0-9_-]{8,64}$/.test(ops[0] || "") && ops[0] === ops[1], "K2: el mismo cobro repetido lleva el mismo número de operación (la base lo anota una sola vez)");
      ok(await S(() => pays.length === 0) && /Ya quedó anotado: Punto jurídico Bs 1\.050,00\. Falta Ref 20,00: añade solo lo que falta/.test(await txt("#payErr")) && /Ref 20,00/.test(await txt("#payTotal")),
        "K2: si la respuesta se perdió, se vacían los pagos y dice lo que ya quedó anotado y lo que falta (" + (await txt("#payErr")).slice(-90) + ")");
      await p.click('#payMethods [data-m="punto_juridico"]'); await espera(150);
      ok((await p.locator("#payLines .amt").last().inputValue()) === "1050.00", "K2: el siguiente pago propone solo lo que falta");
      await p.click("#payOk"); await espera(700);
      const ops2 = await S(() => window.__payK2.map((a) => a.p_op));
      ok(ops2.length === 3 && ops2[2] !== ops2[1] && await S(() => window.__S.payments.filter((x) => x.order_id === cur.order || x.order_id === window.__payK2[0].p_order).length === 2),
        "K2: la segunda persona es otra operación: se cobra y la cuenta queda con los dos pagos");
      await S(() => { window.__R.pos_pay = window.__payOrigK2; });
      await alMapa();
    });

    // ---------------------------------------------------------------- K3: «Revisar» con pedidos abiertos
    await paso("K3", async () => {
      await pedido("K3 abierta", 1);
      await alMapa();
      await p.click("#btnCaja"); await espera(300); await p.click('#cashBody [data-ctab="cierre"]');
      await p.fill('#cashBody .cnt[data-m="efectivo_usd"]', "10"); await p.locator('#cashBody .cnt[data-m="efectivo_usd"]').dispatchEvent("input");
      await S(() => ["efectivo_bs", "punto_juridico", "punto_natural", "pago_movil"].forEach((k) => { const i = document.querySelector('#cashBody .cnt[data-m="' + k + '"]'); i.value = "0"; i.dispatchEvent(new Event("input", { bubbles: true })); }));   // conteo obligatorio (3/12)
      dlgs.length = 0;
      await p.click('#cashBody [data-cstep="5"]'); await espera(400);
      ok(await S(() => !window.__blindArgs && !BLIND.revealed) && !dlgs.length && /Hay 1 pedido abierto: cóbralo o anúlalo antes de revisar el cierre/.test(await S(() => (document.getElementById("notice") || {}).textContent || "")),
        "K3: con un pedido abierto no deja «Revisar y enviar» (ni pregunta ni gasta el conteo ciego)");
      await S(() => { const n = document.getElementById("notice"); if (n) n.classList.remove("show"); });
      ok(!(await vis('#cashBody tr[data-row="efectivo_usd"] .ev')), "K3: lo esperado sigue sin verse");
      await limpiar(); await cerrarTodo();
    });

    // ---------------------------------------------------------------- K4: caja de un turno anterior
    await paso("K4", async () => {
      await alMapa(); await S((t) => { window.__S.session = { id: 50, opened_at: t, opened_by: "Mei", vieja: true }; }, hace2);
      await S(() => lock()); await entrar();
      const ddmm = await S((t) => { const d = new Date(new Date(t).getTime() - 4 * 3600e3).toISOString(); return d.slice(8, 10) + "/" + d.slice(5, 7); }, hace2);
      const hora = (await S((t) => new Date(t).toLocaleTimeString("es-VE", { hour: "2-digit", minute: "2-digit", timeZone: "America/Caracas" }), hace2)).replace(/[.]/g, "\\.");
      ok(await vis("#cashDlg") && await vis('#cashBody [data-ctab="cierre"].on'), "K4: al entrar quien cobra con la caja de hace dos días abierta, «Caja» se abre en «Cerrar caja»");
      const ban = await txt("#cashBody .banner.warn");
      ok(new RegExp("Esta caja quedó abierta desde el \\S+ " + ddmm + ", " + hora + " \\(Mei\\)").test(ban) && /Ciérrala con el conteo/.test(ban),
        "K4: arriba dice desde qué día está abierta y que hay que cerrarla con el conteo (" + ban.slice(0, 80) + ")");
      await p.click('#cashBody [data-ctab="res"]');
      ok(new RegExp("desde el \\S+ " + ddmm + ", " + hora + " por Mei").test(await txt('#cashBody [data-cpanel="res"]')), "K4: el resumen dice la fecha, no solo la hora");
      await cerrarTodo();
      // Un pedido de hoy no se cobra en esa caja
      await pedido("K4 hoy", 2);
      await p.click("#pay"); await espera(600);
      ok(!(await vis("#payDlg")) && /es del turno del \d\d\/\d\d: ciérrala con el conteo/.test(await S(() => (document.getElementById("notice") || {}).textContent || "")),
        "K4: lo de hoy no se cobra dentro del turno de ayer: avisa que primero hay que cerrarla");
      await S(() => { const n = document.getElementById("notice"); if (n) n.classList.remove("show"); });
      // Cerrada esa caja (en la base), se abre la de hoy
      await limpiar(); await turnoHoy(); await alMapa(); await S(() => refreshState());
    });

    // ---------------------------------------------------------------- K4 en Gestión: «Inicio» dice de qué día es la caja abierta
    await paso("K4 Gestión", async () => {
      const g = await b.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: "America/Caracas", locale: "es-VE" });
      const pg = await g.newPage(); const errG = []; pg.on("pageerror", (e) => errG.push(e.message)); pg.on("dialog", (d) => d.accept().catch(() => {}));
      const inicio = (desde) => "window.__RPC = { gestion_inicio: function () { return { hoy: new Date(Date.now() - 4 * 3600e3).toISOString().slice(0, 10), ventas: 120, pedidos: 9," +
        " ventas_semana_pasada: 100, pedidos_semana_pasada: 8, abiertas: 1, abiertas_monto: 10, caja: { abierta_desde: " + desde + ", por: 'Mei' }, ultimo_cierre: null," +
        " laptop: new Date().toISOString(), impresion_atrasada: 0, poco_afuera: [], precios_por_aprobar: 0, pagos_por_comprobar: 0, top_hoy: [] }; } };";
      await pg.addInitScript(inicio(JSON.stringify(hace2)));
      await pg.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript", body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(ROOT, "pruebas-navegador/gestion-falso.js"), "utf8") }));
      await pg.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
      await pg.goto(URL.replace("pos.html", "gestion.html")); await pg.waitForSelector("#app:not(.hidden)", { timeout: 10000 }); await pg.waitForTimeout(800);
      const fila = pg.locator("#iniEstado .estado", { hasText: "Caja" }).first();
      const ft = (await fila.textContent()) || "";
      ok(/Abierta desde el \S+ \d\d\/\d\d, /.test(ft) && /turno anterior: hay que cerrarla con el conteo/.test(ft) && await fila.evaluate((e) => e.classList.contains("bad")),
        "K4: en Gestión, la caja de hace dos días dice de qué día es y sale en rojo (" + ft.replace(/\s+/g, " ").slice(0, 90) + ")");
      await pg.addInitScript(inicio("new Date(Date.now() - 3 * 3600e3).toISOString()")); await pg.reload(); await pg.waitForSelector("#app:not(.hidden)"); await pg.waitForTimeout(800);
      const f2 = (await pg.locator("#iniEstado .estado", { hasText: "Caja" }).first().textContent()) || "";
      ok(/Abierta desde (las|el)/.test(f2) && !/turno anterior/.test(f2), "K4: la de hoy sigue normal (" + f2.replace(/\s+/g, " ").slice(0, 60) + ")");
      ok(!errG.length, "K4: Gestión sin errores de JavaScript" + (errG.length ? ": " + errG.join(" | ") : ""));
      await g.close();
    });

    // ---------------------------------------------------------------- K5: un faltante en efectivo tapado con un sobrante en pago móvil
    await paso("K5", async () => {
      await p.click("#btnCaja"); await espera(300); await p.click('#cashBody [data-ctab="cierre"]');
      // Conteo obligatorio (3/12): lo esperado en los cuatro (efectivo $ 20 de fondo, sin Bs, punto y pago móvil del Supabase falso)
      await S(() => [["efectivo_usd", "20"], ["efectivo_bs", "0"], ["punto_juridico", "419655,43"], ["punto_natural", "0"], ["pago_movil", "253550,56"]].forEach((x) => {
        const i = document.querySelector('#cashBody .cnt[data-m="' + x[0] + '"]'); i.value = x[1]; i.dispatchEvent(new Event("input", { bubbles: true })); }));
      await p.click('#cashBody [data-cstep="5"]'); await espera(600);   // «¿Terminaste de contar?» se acepta solo
      ok(await S(() => BLIND.revealed), "K5: (sin pedidos abiertos, «Revisar» sí guarda el conteo y muestra lo esperado)");
      // Esperado: efectivo $ 20 (fondo) y pago móvil Bs 253.550,56. Faltan $50 y sobran Bs 2.625 (Ref 50 a 52,50): la suma da 0
      await p.click('#cashBody [data-bills="1"]').catch(() => {});
      await S(() => { document.querySelectorAll("#cashBody .bcnt").forEach((i) => { i.value = ""; }); const u = document.querySelector('#cashBody .cnt[data-m="efectivo_usd"]'); u.value = "-30"; u.dispatchEvent(new Event("input", { bubbles: true }));
        const pm = document.querySelector('#cashBody .cnt[data-m="pago_movil"]'); pm.value = "256175,56"; pm.dispatchEvent(new Event("input", { bubbles: true })); });
      const pie = await txt("#cashTotalDiff");
      ok(/Ref 0,00 · no cuadra por método/.test(pie) && !/✓/.test(pie), "K5: la diferencia total ya no sale «Ref 0,00 ✓» en verde (" + pie.replace(/\s+/g, " ") + ")");
      await p.fill("#cashNotes", ""); await p.click("#doClose"); await espera(400);
      const ce = await txt("#closeErr");
      ok(await vis("#closeErr") && /Falta la nota para cerrar/.test(ce) && /Efectivo \$ \(falta \$ 50,00\)/.test(ce) && /Pago móvil \(sobra Bs 2\.625,00\)/.test(ce) && !(await vis("#repDlg")),
        "K5: aunque la suma dé cero, pide la nota y dice qué métodos no cuadran (" + ce.slice(0, 120) + ")");
      await cerrarTodo();
    });

    // ---------------------------------------------------------------- K6: lo escrito en el cierre no se borra
    await paso("K6", async () => {
      await turnoHoy(52);   // una caja nueva: K5 ya reveló el conteo de la anterior
      await p.click("#btnCaja"); await espera(300); await p.click('#cashBody [data-ctab="cierre"]');
      await p.click('#cashBody [data-bills="1"]');
      await p.fill('#cashBody .bcnt[data-den="20"]', "3"); await p.locator('#cashBody .bcnt[data-den="20"]').dispatchEvent("input");
      await p.fill('#cashBody .cnt[data-m="efectivo_bs"]', "0"); await p.locator('#cashBody .cnt[data-m="efectivo_bs"]').dispatchEvent("input");   // conteo obligatorio (3/12)
      await p.click("#cstepNext");
      await p.fill('#cashBody .cnt[data-m="pago_movil"]', "253.550,56"); await p.locator('#cashBody .cnt[data-m="pago_movil"]').dispatchEvent("input");
      await cerrarTodo();
      // Llega un cliente, se registra una salida, se escribe la tasa: al volver, todo sigue
      await p.click("#btnCaja"); await espera(300); await p.click('#cashBody [data-ctab="cierre"]');
      const v1 = await S(() => ({ u: document.querySelector('#cashBody .cnt[data-m="efectivo_usd"]').value, b: document.querySelector('#cashBody .bcnt[data-den="20"]').value, pm: document.querySelector('#cashBody .cnt[data-m="pago_movil"]').value }));
      ok(v1.u === "60.00" && v1.b === "3" && v1.pm === "253.550,56", "K6: al cerrar y volver a abrir «Caja», lo contado sigue (" + JSON.stringify(v1) + ")");
      await S(() => openCash()); await espera(300);
      // Bloqueo por inactividad y página recargada
      await S(() => salir(true)); await espera(300);
      await p.reload(); await p.waitForSelector("#pin:not(.hidden), #device:not(.hidden)");
      if (await vis("#device")) { await p.fill("#devEmail", "a@b.c"); await p.fill("#devPass", "x"); await p.click("#device button"); }
      await turnoHoy(52); await entrar(); await cerrarTodo();
      await p.click("#btnCaja"); await espera(300); await p.click('#cashBody [data-ctab="cierre"]');
      const v2 = await S(() => ({ u: document.querySelector('#cashBody .cnt[data-m="efectivo_usd"]').value, pm: document.querySelector('#cashBody .cnt[data-m="pago_movil"]').value,
        billetes: !document.querySelector("#cashBody [data-billrow]").classList.contains("hidden") }));
      ok(v2.u === "60.00" && v2.pm === "253.550,56" && v2.billetes, "K6: tras el bloqueo y con la página recargada, lo contado sigue ahí (" + JSON.stringify(v2) + ")");
      await cerrarTodo();
    });

    // ---------------------------------------------------------------- K7: «Escribir tasa»
    await paso("K7", async () => {
      await S(() => { window.__S.bcv = 289.56; window.__S.rate = 289.56; return refreshState(); });
      await p.click("#btnCaja"); await espera(300); await p.click('#cashBody [data-ctab="res"]');
      await p.click("#setRate"); await p.waitForSelector("#askDlg[open]");
      await p.fill("#askInput", "289.561"); await p.locator("#askInput").dispatchEvent("input");
      ok((await txt("#askOk")) === "Guardar 289,561 Bs por cada €" && !(await p.isDisabled("#askOk")), "K7: antes de guardar dice cómo se leyó: «Guardar 289,561 Bs por cada €» (el punto es decimal)");
      await p.fill("#askInput", "1.289,5"); await p.locator("#askInput").dispatchEvent("input");
      ok(await p.isDisabled("#askOk"), "K7: con dos separadores no adivina: no deja guardar");
      await p.fill("#askInput", "289.561"); await p.locator("#askInput").dispatchEvent("input");
      await p.click("#askOk"); await espera(500);
      ok(await S(() => window.__rateArgs && window.__rateArgs.p_rate === 289.561), "K7: se guarda 289,561 (antes 289.561 = 289 mil)");
      ok(/Tasa guardada: 289,561 Bs por cada €/.test(await txt("#toast")), "K7: el aviso dice la tasa como se guardó (" + (await txt("#toast")) + ")");
      await p.click("#setRate"); await p.waitForSelector("#askDlg[open]");
      await p.fill("#askInput", "289561"); await p.locator("#askInput").dispatchEvent("input");
      ok((await txt("#askOk")) === "Guardar 289.561,00 Bs por cada €", "K7: un número mil veces más grande se ve como tal antes de guardar");
      await p.click("#askOk"); await espera(500);
      ok(/20 %/.test(await S(() => (document.getElementById("notice") || {}).textContent || "")) && await S(() => window.__S.rate === 289.561),
        "K7: y si igual se guarda, la base lo rechaza (más de 20 % de la del BCV)");
      await S(() => { const n = document.getElementById("notice"); if (n) n.classList.remove("show"); window.__S.rate = 52.5; delete window.__S.bcv; return refreshState(); });
      await cerrarTodo();
    });

    // ---------------------------------------------------------------- K8: salida de caja
    await paso("K8", async () => {
      await p.click("#btnCaja"); await espera(300);
      await p.click('#cashBody [data-ctab="tools"]'); await p.click("#cashOutBtn");
      await p.fill("#askInput", "500"); await p.click("#askOk"); await espera(200);
      const bot = await S(() => [...document.querySelectorAll("#askBtns [data-askv]")].map((x) => x.dataset.askv + "=" + x.textContent));
      ok(!(await vis("#askInput")) && bot.join("|") === "efectivo_usd=$ 500,00 (dólares)|efectivo_bs=Bs 500,00 (bolívares)", "K8: la moneda se elige con dos botones ($ / Bs), no se escribe (" + bot.join(" · ") + ")");
      await p.click('#askBtns [data-askv="efectivo_bs"]'); await espera(200);
      await p.fill("#askInput", "Pago del delivery"); await p.click("#askOk"); await espera(200);
      dlgs.length = 0;
      await p.click("#photoSkip"); await espera(500);
      ok(dlgs.some((m) => m === "¿Registrar salida de Bs 500,00 por Pago del delivery?"), "K8: antes de guardar pregunta «¿Registrar salida de Bs 500,00 por Pago del delivery?»");
      ok(await S(() => window.__out && window.__out.p_method === "efectivo_bs" && window.__out.p_amount === 500), "K8: se registra en bolívares");
      // Anular con motivo
      await p.click('#cashBody [data-ctab="res"]'); await espera(200);
      ok(await vis("#cashBody [data-anular]"), "K8: en el resumen la salida tiene «Anular»");
      dlgs.length = 0;
      await p.click("#cashBody [data-anular]"); await p.waitForSelector("#askDlg[open]");
      await p.click('#askChips [data-nota="Era en otra moneda"]'); await p.click("#askOk"); await espera(500);
      ok(dlgs.some((m) => m === "¿Anular la salida de Bs 500,00 por Pago del delivery?") && await S(() => window.__anulada && window.__anulada.p_reason === "Era en otra moneda"),
        "K8: pide el motivo, confirma y la anula");
      const linea = await txt('#cashBody [data-cpanel="res"] s');
      ok(/Pago del delivery · Bs 500,00/.test(linea) && /anulada por Cajera: Era en otra moneda/.test(await txt('#cashBody [data-cpanel="res"]')) && !(await vis("#cashBody [data-anular]")),
        "K8: queda tachada, con quién y por qué, y ya no se puede anular otra vez");
      await cerrarTodo();
    });

    // ---------------------------------------------------------------- K9: el cliente no quiere dar sus datos
    await paso("K9", async () => {
      const id9 = await pedido("K9", 1, true);
      await p.click("#pay"); await p.waitForSelector("#cliDlg[open]");
      ok(await vis("#cSkipNoDatos") && (await txt("#cSkipNoDatos")) === "El cliente no quiere dar datos", "K9: en los datos del cliente está «El cliente no quiere dar datos»");
      await p.click("#cSkipNoDatos"); await p.waitForSelector("#askDlg[open]");
      await p.click("#askOk"); await espera(150);
      ok(/al menos 3 letras/.test(await txt("#askErr")), "K9: el motivo es obligatorio");
      await p.click('#askChips [data-nota="No quiso dar sus datos"]'); await p.click("#askOk"); await p.waitForSelector("#payDlg[open]"); await espera(200);
      ok(/no quiere dar sus datos \(«No quiso dar sus datos»\)/.test(await txt("#payErr")), "K9: el cobro se abre y dice que sale contado en el cierre");
      await p.click('#payMethods [data-m="punto_juridico"]'); await espera(150); await p.click("#payOk"); await espera(600);
      ok(await S((x) => window.__S.orders.find((o) => o.id === x).status === "cobrada" && window.__lastPay && (window.__payArgs || []).slice(-1)[0].p_sin_datos === "No quiso dar sus datos", id9),
        "K9: se cobra con punto (antes solo «a cuenta» o Yummy) y el motivo va a la base");
      await alMapa(); await p.click("#btnCaja"); await espera(400);
      ok(/Cobros sin datos del cliente\s*1/.test(await txt('#cashBody [data-cpanel="res"]')), "K9: el resumen de «Caja» lo cuenta");
      await cerrarTodo();
    });

    // ---------------------------------------------------------------- K10: la cuenta o la tasa cambian durante el cobro
    await paso("K10", async () => {
      await pedido("K10", 2);   // Ref 10
      await cobrar();
      // Otra tablet le agrega 2 Gyozas mientras tanto
      await S(() => { const it = window.__S.items.find((i) => i.order_id === cur.order); window.__S.items.push(Object.assign({}, it, { id: 9901, qty: 2 })); });
      await p.click('#payMethods [data-m="punto_juridico"]'); await espera(150);
      await p.click("#payOk"); await espera(700);
      ok(/La cuenta cambió: revísala/.test(await txt("#payErr")) && await S(() => pays.length === 0) && /Ref 20,00/.test(await txt("#payTotal")) && await vis("#payDlg"),
        "K10: si le agregaron un plato, «La cuenta cambió: revísala» y la ventana se refresca con el total nuevo");
      // A medianoche entra otra tasa
      await S(() => { window.__S.rate = 55; });
      await p.click('#payMethods [data-m="punto_juridico"]'); await espera(150);
      await p.click("#payOk"); await espera(700);
      ok(/La cuenta cambió/.test(await txt("#payErr")) && /55,00/.test(await txt("#payRateTxt")), "K10: si cambió la tasa, también avisa y la ventana trae la tasa nueva");
      await p.click('#payMethods [data-m="punto_juridico"]'); await espera(150);
      await p.click("#payOk"); await espera(700);
      ok(await S(() => window.__lastPay && window.__lastPay.payments[0].amount === 1100), "K10: con la cuenta y la tasa al día se cobra (Bs 1.100 = Ref 20 a 55)");
      await S(() => { window.__S.rate = 52.5; return refreshState(); });
      await alMapa();
    });

    // ---------------------------------------------------------------- K11: la tasa del viernes vale el fin de semana
    await paso("K11", async () => {
      await S(() => { window.__S.rate_date = new Date(Date.now() - 4 * 3600e3 - 864e5).toISOString().slice(0, 10); window.__S.rate_vieja = false; return refreshState(); });
      await p.click("#btnCaja"); await espera(400);
      ok(!/es de otro día/.test(await txt("#cashBody")) && !/\(de /.test(await txt("#rate")), "K11: con la tasa del último día hábil no dice «es de otro día» ni pone la fecha arriba (" + (await txt("#rate")) + ")");
      await S(() => { window.__S.rate_vieja = true; return refreshState(); }); await S(() => openCash()); await espera(300);
      ok(/es de otro día/.test(await txt("#cashBody")) && /\(de \d\d\/\d\d\)/.test(await txt("#rate")), "K11: si falta la de un día hábil, sí lo dice");
      await S(() => { delete window.__S.rate_date; window.__S.rate_vieja = false; return refreshState(); });
      await cerrarTodo();
    });

    // ---------------------------------------------------------------- K12: partes iguales entre abonos
    await paso("K12", async () => {
      await pedido("K12 entre tres", 6);   // Ref 30
      await cobrar();
      await p.click("#paySplit"); await p.waitForSelector("#askDlg[open]"); await p.fill("#askInput", "3"); await p.click("#askOk"); await espera(200);
      ok((await txt("#paySplit")) === "Parte 1 de 3 · Ref 10,00", "K12: dice qué parte se cobra («Parte 1 de 3 · Ref 10,00»)");
      await p.click('#payMethods [data-m="efectivo_usd"]'); await espera(150);
      ok((await p.locator("#payLines .amt").last().inputValue()) === "10.00" && /parte 1 de 3/.test(await txt("#payPartial")), "K12: el pago pone Ref 10 y el botón dice «Cobrar solo Ref 10,00 (parte 1 de 3)»");
      await p.click("#payPartial"); await espera(700);
      await cobrar();
      ok((await txt("#paySplit")) === "Parte 2 de 3 · Ref 10,00", "K12: al volver a abrir el cobro, la división sigue: «Parte 2 de 3» (antes se borraba)");
      await p.click('#payMethods [data-m="efectivo_usd"]'); await espera(150);
      ok((await p.locator("#payLines .amt").last().inputValue()) === "10.00", "K12: la segunda parte también es Ref 10 (antes Ref 6,67)");
      await p.click("#payPartial"); await espera(700);
      await cobrar();
      ok((await txt("#paySplit")) === "Parte 3 de 3 · Ref 10,00", "K12: la tercera");
      await p.click('#payMethods [data-m="efectivo_usd"]'); await espera(150); await p.click("#payOk"); await espera(700);
      ok(await S(() => !document.getElementById("payDlg").open) && await vis("#tablesView"), "K12: con la tercera parte se cierra la cuenta");
      // Si ya pagó alguien antes de dividir, se pregunta por las personas que faltan
      await pedido("K12 faltan", 6);
      await cobrar(); await p.click('#payMethods [data-m="efectivo_usd"]'); await espera(150);
      await p.locator("#payLines .amt").last().fill("12"); await p.locator("#payLines .amt").last().dispatchEvent("input");
      await p.click("#payPartial"); await espera(700); await cobrar();
      await p.click("#paySplit"); await p.waitForSelector("#askDlg[open]");
      ok(/¿Cuántas personas faltan por pagar\? Se divide lo que falta \(Ref 18,00\)/.test(await txt("#askHelp")), "K12: si ya pagó alguien, pregunta cuántas personas faltan por pagar");
      await p.fill("#askInput", "2"); await p.click("#askOk"); await espera(200);
      ok((await txt("#paySplit")) === "Parte 1 de 2 · Ref 9,00", "K12: y divide lo que falta (Ref 9 cada una)");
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
