// Arreglos de la auditoría del 3/12 (dinero) en la tablet, con el Supabase falso: la persona de una cuenta dividida que paga
// con un billete grande (D1), la salida de caja · adelanto de sueldo (D9) y el cierre con conteo obligatorio.
// Uso: node pruebas-navegador/arr-3dic-dinero.js
"use strict";
const fs = require("fs"), path = require("path"), http = require("http"), { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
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
  const port = srv.address().port;
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1000, height: 1000 }, hasTouch: true })).newPage();
  const err = []; p.on("pageerror", (e) => err.push(e.message));
  const dlgs = []; p.on("dialog", (d) => { dlgs.push(d.message()); d.accept().catch(() => {}); });
  const menu = fs.readFileSync(path.join(ROOT, "data/menu.json"), "utf8");
  await p.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8") }));
  const S = (fn, a) => p.evaluate(fn, a);
  const vis = (sel) => p.isVisible(sel).catch(() => false);
  // Cada arreglo se prueba aparte: si uno falla, se anota y se sigue con los demás
  const paso = async (nombre, fn) => {
    try { await fn(); } catch (e) {
      fallos++; console.log("FALLÓ: " + nombre + " (" + e.message.split("\n")[0] + ")");
      for (let k = 0; k < 2; k++) await p.keyboard.press("Escape").catch(() => {});
    }
  };
  // Una mesa de Feria con unas Gyozas enviadas y el cliente puesto (para poder cobrar)
  const mesa = async (n, gyozas) => {
    if (await vis("#back")) { await p.click("#back"); await p.waitForSelector("#tablesView:not(.hidden)"); await p.waitForTimeout(200); }
    await p.click('#areas [data-area="Feria"]');
    // Feria (12/12): al abrir una mesa libre se piden teléfono y nombre; se responden y después se pone la clienta de prueba
    const libre = await S((x) => { const tb = ST.tables.find((t) => t.area === "Feria" && t.number === x); return !!tb && !ST.orders.some((o) => o.table_id === tb.id) && !SR.on; }, Number(n));
    await p.click('#areaBody [data-table] .num:text-is("' + n + '")'); await p.waitForSelector("#orderView:not(.hidden)");
    if (libre && await p.waitForSelector("#cliDlg[open]", { timeout: 3000 }).catch(() => null)) {
      await p.fill("#cQ", "04141112233"); await p.waitForSelector("#cName:visible, #cFicha:visible");
      if (await p.isVisible("#cName")) await p.fill("#cName", "Mei");
      await p.click("#cOk"); await p.waitForSelector("#cliDlg:not([open])", { timeout: 3000 }).catch(() => null); await p.waitForTimeout(150);
    }
    await p.click('#cats button:has-text("Entradas")');
    for (let i = 0; i < gyozas; i++) await p.click('#dishes button:has-text("Gyozas")');
    await p.click("#send"); await p.waitForTimeout(400);
    await S(() => { const o = window.__S.orders.find((x) => x.id === cur.order); o.client = { id: 5, name: "Mei", phone: "04141112233", doc_id: "", email: "" }; return loadOrder(); });
  };

  try {
    await p.goto("http://localhost:" + port + "/pos.html");
    await p.fill("#devEmail", "a@b.c"); await p.fill("#devPass", "x"); await p.click("#device button");
    for (const k of "2222") await p.click(`#pad [data-k="${k}"]`);
    await p.waitForSelector("#tablesView:not(.hidden)"); await p.waitForTimeout(400);
    if (await vis("#annDlg")) await p.keyboard.press("Escape");
    await p.click("#btnCaja"); await p.waitForTimeout(300); await p.click("#openCash"); await p.waitForTimeout(400); await p.keyboard.press("Escape");

    // ---------------------------------------------------------------- D1: cuenta dividida, la persona paga con un billete grande
    await paso("D1", async () => {
      await mesa(9, 2);
      await S(() => { const o = window.__S.orders.find((x) => x.id === cur.order), it = window.__S.items.find((i) => i.order_id === cur.order);
        o.split = { n: 2, units: { [it.id]: [1, 2] } }; return loadOrder(); });
      await p.click("#pay"); await p.waitForSelector("#payDlg[open]");
      ok(/Persona 1/.test(await p.textContent("#payOk")), "el cobro empieza por la persona 1");
      const debe = await S(() => personDue(1));
      await p.click('#payMethods [data-m="efectivo_usd"]'); await p.waitForTimeout(150);
      await p.click('#payLines [data-bill="20"]'); await p.waitForTimeout(150);
      await p.click('#changeCur [data-cur="REF"]'); await p.waitForTimeout(100);
      const vuelto = (await p.textContent("#payRest")).trim();
      dlgs.length = 0;
      await p.click("#payOk"); await p.waitForTimeout(700);
      const args = await S(() => (window.__payArgs || []).slice(-1)[0]);
      ok(args && args.p_partial === true && args.p_payments[0].person === 1 && args.p_payments[0].amount === 20,
        "la persona 1 paga sus Ref " + debe + " con $20: se manda como su parte (abono), no como el cobro de toda la mesa");
      ok(dlgs.some((m) => m === "Entrega de vuelto: $ " + vuelto.replace(/^\$ /, "")) && /14,50/.test(vuelto),
        "el vuelto que se entrega es el que mostraba la ventana: " + vuelto + " (" + dlgs.join(" | ") + ")");
      ok(await S(() => window.__S.orders.find((o) => o.id === cur.order).status === "abierta"), "la mesa sigue abierta: falta la persona 2");
      await p.click("#pay"); await p.waitForSelector("#payDlg[open]");
      ok(/Persona 2/.test(await p.textContent("#payOk")), "al volver a cobrar sigue la persona 2");
      await p.click('#payMethods [data-m="efectivo_usd"]'); await p.waitForTimeout(150);
      await p.click("#payOk"); await p.waitForTimeout(700);
      const a2 = await S(() => (window.__payArgs || []).slice(-1)[0]);
      ok(a2 && a2.p_partial === false && a2.p_payments[0].person === 2, "la última persona paga lo suyo y ahí se cierra la mesa (ya no es abono)");
    });

    // ---------------------------------------------------------------- D9: salida de caja · adelanto de sueldo
    await paso("D9", async () => {
      if (await vis("#back")) { await p.click("#back"); await p.waitForTimeout(200); }
      await p.click("#btnCaja"); await p.waitForSelector("#cashDlg[open]"); await p.click('#cashBody [data-ctab="tools"]');
      ok(await vis("#adelantoBtn") && /adelanto de sueldo/i.test(await p.textContent("#adelantoBtn")), "en Herramientas está «Salida · adelanto de sueldo»");
      await S(() => { window.__out = null; });
      await p.click("#adelantoBtn"); await p.waitForSelector('#askBtns [data-askv="11"]');
      ok(/a quién/.test(await p.textContent("#askTitle")) && await p.locator("#askBtns [data-askv]").count() === 2, "primero se elige a la persona (de la lista del personal)");
      await p.click('#askBtns [data-askv="11"]'); await p.waitForTimeout(150);
      ok(/Adelanto a Ana/.test(await p.textContent("#askTitle")), "después el monto del adelanto de esa persona");
      await p.fill("#askInput", "20"); await p.click("#askOk"); await p.waitForTimeout(150);
      dlgs.length = 0;
      await p.click('#askBtns [data-askv="efectivo_usd"]'); await p.waitForTimeout(500);
      const out = await S(() => window.__out);
      ok(out && out.p_adelanto_de === 11 && out.p_amount === 20 && out.p_method === "efectivo_usd" && out.p_reason === "Adelanto de sueldo a Ana",
        "se registra como adelanto de Ana: sale de la gaveta y queda en su cuenta (" + JSON.stringify(out) + ")");
      ok(dlgs.some((m) => /adelanto de \$ 20,00 a Ana/.test(m) && /queda en su cuenta/.test(m)), "antes de registrar pregunta «¿Dar un adelanto de $ 20,00 a Ana? …»");
      ok(!(await vis("#photoDlg")), "el adelanto no pide la foto de la factura");
      // Si en «Salida de caja» el motivo dice adelanto, pregunta y lo pasa a la salida de adelanto (con el monto y la moneda ya escritos)
      await S(() => { window.__out = null; });
      await p.click('#cashBody [data-ctab="tools"]'); await p.click("#cashOutBtn");
      await p.fill("#askInput", "15"); await p.click("#askOk"); await p.waitForTimeout(150);
      await p.click('#askBtns [data-askv="efectivo_usd"]'); await p.waitForTimeout(150);
      await p.fill("#askInput", "adelanto quincena Mesera"); await p.click("#askOk"); await p.waitForTimeout(200);
      ok(/adelanto de sueldo/i.test(await p.textContent("#askTitle")), "si el motivo dice adelanto, pregunta si es un adelanto de sueldo");
      await p.click('#askBtns [data-askv="si"]'); await p.waitForSelector('#askBtns [data-askv="1"]');
      await p.click('#askBtns [data-askv="1"]'); await p.waitForTimeout(500);
      const out2 = await S(() => window.__out);
      ok(out2 && out2.p_adelanto_de === 1 && out2.p_amount === 15 && out2.p_method === "efectivo_usd", "y queda como adelanto de esa persona, con el monto y la moneda que ya se habían escrito");
      await p.keyboard.press("Escape").catch(() => {});
    });

    // ---------------------------------------------------------------- Conteo obligatorio (aprobado por Edgar el 3/12)
    await paso("Conteo obligatorio", async () => {
      const fill = async (k, v) => { await p.fill('#cashBody .cnt[data-m="' + k + '"]', v); await p.locator('#cashBody .cnt[data-m="' + k + '"]').dispatchEvent("input"); };
      if (!(await vis("#cashDlg[open]"))) { await p.click("#btnCaja"); await p.waitForSelector("#cashDlg[open]"); }
      await p.click('#cashBody [data-ctab="cierre"]');
      await fill("efectivo_usd", "20");
      await p.click("#cstepNext"); await p.waitForTimeout(150);
      ok(/Falta contar Efectivo Bs\./.test(await p.textContent("#cstepErr")) && !(await vis('#cashBody .cnt[data-m="pago_movil"]')), "sin el efectivo en Bs el paso del efectivo no avanza y dice qué falta");
      await fill("efectivo_bs", "0");
      await p.click("#cstepNext"); await p.waitForTimeout(150);
      ok(await vis('#cashBody .cnt[data-m="pago_movil"]'), "con 0 en bolívares sí avanza (0 vale, vacío no)");
      await p.click('#cashBody [data-cstep="3"]'); await p.waitForTimeout(150);
      ok(/Falta contar Punto jurídico, Punto natural y Pago móvil\./.test(await p.textContent("#cstepErr")) && await p.locator("#cashBody .cnt.need").count() === 3,
        "el paso de los bolívares en banco tampoco avanza sin los dos puntos y pago móvil, y los marca");
      await fill("punto_juridico", "419655,43"); await fill("punto_natural", "0"); await fill("pago_movil", "253550,56");
      dlgs.length = 0;
      await p.click('#cashBody [data-cstep="5"]'); await p.waitForTimeout(700);
      ok(await vis("#doClose"), "con los cinco contados llega a «Revisar y enviar»");
      // En «Revisar y enviar» se borra uno: el cierre no sigue (ya no pregunta «¿Seguir así?») y dice qué falta
      await p.fill("#cashNotes", "Conteo de la prueba"); await p.locator("#cashNotes").dispatchEvent("input");   // por si no cuadra
      await fill("pago_movil", ""); dlgs.length = 0;
      await p.click("#doClose"); await p.waitForTimeout(400);
      ok(/Falta contar Pago móvil\./.test(await p.textContent("#closeErr")) && await vis("#closeErr") && !(await vis("#repDlg")) && !dlgs.some((m) => /Seguir así/.test(m)),
        "sin contar el pago móvil no se cierra ni pregunta «¿Seguir así?»: dice qué falta (" + (await p.textContent("#closeErr")).slice(0, 80) + ")");
      await fill("pago_movil", "253550,56");
      ok(!(await vis("#closeErr")), "al escribirlo se quita el aviso");
      await p.click("#doClose"); await p.waitForSelector("#repDlg[open]", { timeout: 5000 });
      const c = await S(() => (window.__R && window.__closeArgs) || null);
      ok(await vis("#repDlg") && !c, "con todo contado pasa a la vista previa del cierre");
      await p.click("#repSend"); await p.waitForTimeout(500);
      const ca = await S(() => window.__closeArgs && window.__closeArgs.p_counted);
      ok(ca && ["efectivo_usd", "efectivo_bs", "punto_juridico", "punto_natural", "pago_movil"].every((k) => typeof ca[k] === "number"), "el cierre se manda con los cinco contados");
    });
  } catch (e) {
    fallos++; console.log("FALLÓ: " + e.message.split("\n")[0]);
  }
  ok(err.length === 0, "sin errores de JavaScript" + (err.length ? ": " + err.join(" | ") : ""));
  await b.close(); srv.close();
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE LOS ARREGLOS DEL 3/12 (DINERO) EN LA TABLET PASARON");
})();
