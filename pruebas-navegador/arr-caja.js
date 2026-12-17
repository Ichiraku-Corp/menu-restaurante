// Arreglos de caja y cobro de la revisión del 25/11, en la tablet (Supabase falso):
// montos en formato venezolano (i1), doble toque en abonos y mercancía (u5), monto fijo del pago recibido (u2), cuenta
// dividida tras un error de cobro (u7), cuenta vacía con abono (u8), «quedó guardado» solo si se guardó (i20), cierre ciego
// (m2), notas de 120 letras (m4) y el id del equipo en cada cobro (m6).
// Uso: node pruebas-navegador/arr-caja.js   (puerto 8921)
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
  await new Promise((r) => srv.listen(8921, r));
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1000, height: 1000 }, hasTouch: true })).newPage();
  const err = []; p.on("pageerror", (e) => err.push(e.message));
  let dlgs = []; p.on("dialog", (d) => { dlgs.push(d.message()); d.accept().catch(() => {}); });
  const menu = fs.readFileSync(path.join(ROOT, "data/menu.json"), "utf8");
  await p.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8") }));
  const S = (fn, a) => p.evaluate(fn, a);
  const tap = async (sel) => { const box = await p.locator(sel).boundingBox(); await p.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); };
  const vis = (sel) => p.isVisible(sel).catch(() => false);
  const txt = (sel) => p.locator(sel).first().textContent({ timeout: 2000 }).catch(() => "");
  // Cada arreglo se prueba aparte: si uno falla, se anota y se sigue con los demás
  const paso = async (nombre, fn) => {
    try { await fn(); } catch (e) {
      fallos++; console.log("FALLÓ: " + nombre + " (" + e.message.split("\n")[0] + ")");
      for (let k = 0; k < 2; k++) await p.keyboard.press("Escape").catch(() => {});
    }
  };
  // Una mesa de Feria con unas Gyozas (enviadas o no) y el cliente puesto (para poder cobrar)
  const mesa = async (n, gyozas, enviar) => {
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
    if (enviar) { await p.click("#send"); await p.waitForTimeout(400); }
    await S(() => { const o = window.__S.orders.find((x) => x.id === cur.order); o.client = { id: 5, name: "Mei", phone: "04141112233", doc_id: "", email: "" }; return loadOrder(); });
  };

  try {
    await p.goto("http://localhost:8921/pos.html");
    await p.fill("#devEmail", "a@b.c"); await p.fill("#devPass", "x"); await p.click("#device button");
    for (const k of "2222") await p.click(`#pad [data-k="${k}"]`);
    await p.waitForSelector("#tablesView:not(.hidden)"); await p.waitForTimeout(400);
    if (await vis("#annDlg")) await p.keyboard.press("Escape");

    // ---------------------------------------------------------------- i1: montos en formato venezolano
    await paso("i1", async () => {
      const leidos = await S(() => ["15.000", "253.550,56", "1.500,00", "1500,50", "27.5", "12.50", "1.500.000", "0.500", "144.37", " 2 000 ", "abc"].map((t) => num(t)));
      ok(JSON.stringify(leidos) === JSON.stringify([15000, 253550.56, 1500, 1500.5, 27.5, 12.5, 1500000, 0.5, 144.37, 2000, 0]),
        "num() entiende el formato venezolano: «15.000» = 15000, «253.550,56» = 253550,56, y «27.5» sigue siendo 27,5 (" + leidos.join(" | ") + ")");
      ok(await S(() => num(254.123) === 254.123 && num(-66.903) === -66.903), "un número que ya es número (lo que manda la base) no se toca");
      // Fondo de caja: el botón dice cómo se leyó
      await p.click("#btnCaja"); await p.waitForTimeout(300);
      await S(() => { const f = window.__R.pos_cash_open; window.__R.pos_cash_open = function (a) { window.__fondo = a; return f(a); }; });
      await p.fill("#fBs", "15.000"); await p.locator("#fBs").dispatchEvent("input");
      ok((await p.textContent("#openCash")) === "Abrir caja con fondo de $ 0,00 y Bs 15.000,00", "al escribir el fondo, el botón dice cómo se leyó: «Bs 15.000,00»");
      await p.click("#openCash"); await p.waitForTimeout(400);
      ok(await S(() => window.__fondo && window.__fondo.p_bs === 15000), "la caja abre con fondo de Bs 15.000 (antes: Bs 15)");
      // Salida de caja de Bs 15.000 escrita como se lee en pantalla
      await p.click('#cashBody [data-ctab="tools"]'); await p.click("#cashOutBtn");
      await p.fill("#askInput", "15.000"); await p.click("#askOk"); await p.waitForTimeout(150);
      ok(/Monto: 15\.000,00/.test(await p.textContent("#askHelp")), "la salida de caja muestra el monto leído antes de elegir la moneda («Monto: 15.000,00»)");
      // La moneda se elige con dos botones (auditoría del 30/11, K8)
      await p.click('#askBtns [data-askv="efectivo_bs"]'); await p.waitForTimeout(150);
      await p.fill("#askInput", "Compra de hielo"); await p.click("#askOk"); await p.waitForTimeout(200);
      await p.click("#photoSkip"); await p.waitForTimeout(400);
      ok(await S(() => window.__out && window.__out.p_method === "efectivo_bs" && window.__out.p_amount === 15000), "la salida de caja de Bs 15.000 se registra por 15.000 (antes: 15)");
      ok(/Salida registrada: Bs 15\.000,00/.test(await p.textContent("#toast")), "y el aviso dice el monto registrado");
    });

    // ---------------------------------------------------------------- u5: doble toque en «Registrar abono» y «Registrar lo que llegó»
    await paso("u5", async () => {
      await S(() => { const f = window.__tabOrig = window.__R.pos_tab_pay; window.__tabCalls = []; window.__R.pos_tab_pay = function (a) { window.__tabCalls.push(a); const r = f(a); return new Promise((res) => setTimeout(() => res(r), 300)); }; });
      await p.click('#cashBody [data-ctab="tools"]'); await p.click("#tabsBtn"); await p.waitForSelector("#tabDlg[open]");
      await p.click('#tabBody [data-tab="11"]'); await p.selectOption("#tabMethod", "efectivo_bs"); await p.fill("#tabAmt", "15.000"); await p.locator("#tabAmt").dispatchEvent("input");
      ok((await p.textContent("#tabOk")) === "Registrar abono de Bs 15.000,00", "el botón del abono dice el monto leído («Registrar abono de Bs 15.000,00»)");
      await tap("#tabOk"); await p.waitForTimeout(120); await tap("#tabOk"); await p.waitForTimeout(900);
      const ab = await S(() => window.__tabCalls.map((a) => ({ op: a.p_op, monto: a.p_payments[0].amount })));
      ok(ab.length === 1 && ab[0].monto === 15000 && /^[A-Za-z0-9_-]{8,64}$/.test(ab[0].op || ""), "un doble toque en «Registrar abono» manda un solo abono, con su id de operación (" + ab.length + " llamadas)");
      // Si la respuesta se pierde, el reintento lleva el mismo id (la base no lo anota dos veces)
      await S(() => { const f = window.__tabOrig; window.__tabCalls = []; let n = 0; window.__R.pos_tab_pay = function (a) { window.__tabCalls.push(a); n++; if (n === 1) throw { message: "upstream request timeout" }; return f(a); }; });
      await p.click('#tabBody [data-tab="11"]'); await p.selectOption("#tabMethod", "efectivo_usd"); await p.fill("#tabAmt", "20"); await p.locator("#tabAmt").dispatchEvent("input");
      await p.click("#tabOk"); await p.waitForTimeout(300);
      ok(/timeout/.test(await p.textContent("#tabErr")) && !(await p.isDisabled("#tabOk")), "si falla, lo dice y el botón vuelve a quedar listo");
      await p.click("#tabOk"); await p.waitForTimeout(300);
      ok(await S(() => window.__tabCalls.length === 2 && !!window.__tabCalls[0].p_op && window.__tabCalls[0].p_op === window.__tabCalls[1].p_op), "el reintento del mismo abono lleva el mismo id de operación");
      await p.click("#tabClose");
      await S(() => { const f = window.__R.pos_purchase; window.__buyCalls = []; window.__R.pos_purchase = function (a) { window.__buyCalls.push(a); const r = f(a); return new Promise((res) => setTimeout(() => res(r), 300)); }; });
      await p.click('#cashBody [data-ctab="tools"]'); await p.click("#buyBtn"); await p.waitForSelector("#listDlg[open]");
      await p.fill('#listBody input[data-ing="3"]', "12"); await p.locator('#listBody input[data-ing="3"]').dispatchEvent("input");
      await tap("#savePurchase"); await p.waitForTimeout(120); await tap("#savePurchase").catch(() => {}); await p.waitForTimeout(900);
      ok(await S(() => window.__buyCalls.length === 1 && !!window.__buyCalls[0].p_op), "un doble toque en «Registrar lo que llegó» suma la mercancía una sola vez");
      if (await vis("#listDlg")) await p.click("#listClose");
    });

    // ---------------------------------------------------------------- m2: cierre ciego
    await paso("m2", async () => {
      await p.click('#cashBody [data-ctab="res"]'); await p.waitForTimeout(150);
      const bsBanner = p.locator("#cashBody .banner", { hasText: "Bolívares de hoy" });
      ok(await bsBanner.count() === 1 && !(await bsBanner.isVisible()) && /Ventas \(con IVA\)\s*se ve al revisar/.test(await p.innerText('#cashBody [data-cpanel="res"]')),
        "antes de «Revisar y enviar» no se ven «Bolívares de hoy» ni las ventas (con ellos se deducía el efectivo esperado)");
      await p.click('#cashBody [data-ctab="cierre"]');
      await p.locator('#cashBody .cnt[data-m="efectivo_bs"]').fill("253.550,56"); await p.locator('#cashBody .cnt[data-m="efectivo_bs"]').dispatchEvent("input");
      ok((await txt('#cashBody [data-leido="efectivo_bs"]')) === "Se lee: Bs 253.550,56" && await vis('#cashBody [data-leido="efectivo_bs"]')
         && !(await vis('#cashBody tr[data-row="efectivo_bs"] .ev')), "al contar, se ve cómo se leyó lo escrito («Bs 253.550,56») sin ver lo esperado");
      // Conteo obligatorio (3/12): para llegar a «Revisar y enviar» se cuentan también efectivo $, punto débito y pago móvil
      await S(() => ["efectivo_usd", "punto_juridico", "punto_natural", "pago_movil"].forEach((k) => { const i = document.querySelector('#cashBody .cnt[data-m="' + k + '"]'); i.value = "0"; i.dispatchEvent(new Event("input", { bubbles: true })); }));
      await p.click('#cashBody [data-cstep="5"]'); await p.waitForTimeout(150);
      await p.click('#cashBody [data-ctab="res"]'); await p.waitForTimeout(150);
      ok(await bsBanner.isVisible() && !/se ve al revisar/.test(await p.innerText('#cashBody [data-cpanel="res"]')), "al llegar a «Revisar y enviar» ya se ve todo");
      await p.click("#cashClose").catch(() => {});
    });

    // ---------------------------------------------------------------- u2 y m6: Binance con el pago recibido elegido
    await paso("u2 y m6", async () => {
      await mesa(8, 20, true);
      await p.click("#pay"); await p.waitForSelector("#payDlg[open]");
      await p.click('#payMethods [data-m="binance"]'); await p.waitForTimeout(150);
      await p.click("#payLines [data-ver]"); await p.waitForSelector("#incBody [data-k]"); await p.click('#incBody [data-k="0"]'); await p.waitForTimeout(150);
      const amt = p.locator("#payLines .pay").first().locator(".amt");
      ok((await amt.inputValue()) === "44.00" && await amt.evaluate((i) => i.readOnly) && await p.locator("#payLines .pay").first().locator(".eq").evaluate((i) => i.readOnly),
        "al elegir el pago recibido (44 USDT) el monto queda fijo: es lo que llegó");
      await amt.click(); await p.keyboard.press("End"); await p.keyboard.type("0"); await p.waitForTimeout(100);
      ok((await amt.inputValue()) === "44.00", "no se puede escribir otro monto encima");
      await p.click('#payMethods [data-m="efectivo_usd"]'); await p.waitForTimeout(150);
      await p.click("#payOk"); await p.waitForTimeout(500);
      const pago = await S(() => window.__lastPay && window.__lastPay.payments.map((x) => ({ m: x.method, a: x.amount, i: x.incoming_id, d: x.device_id })));
      const miId = await S(() => devId());
      ok(pago && pago[0].m === "binance" && pago[0].a === 44 && pago[0].i === 7, "se cobra con Binance por 44 (lo que llegó) y el resto en efectivo");
      ok(pago && pago.every((x) => x.d === miId), "cada cobro lleva el id del equipo (la base toma su nombre del registro, no del que escribe la tablet)");
    });

    // ---------------------------------------------------------------- PayPal con el recargo del cliente (Edgar 14/12)
    // El cliente manda 5 % más por PayPal: al elegir ese pago, el cobro queda por lo que vale la cuenta (la base anota lo de más
    // como «Recargo PayPal» al cerrarla) y no por lo que llegó, que daría un vuelto que nadie entrega.
    await paso("PayPal con recargo", async () => {
      await mesa(9, 2, true);
      await p.click("#pay"); await p.waitForSelector("#payDlg[open]");
      await p.click('#payMethods [data-m="paypal"]'); await p.waitForTimeout(150);
      const linea = p.locator("#payLines .pay").first(), amt = linea.locator(".amt");
      const cuenta = Number(await amt.inputValue()), llego = Math.round(cuenta * 105) / 100;
      await S((x) => { window.__PP = [{ id: 31, tx_id: "PP5RECARGO000001", amount: x, currency: "USD", payer: "Cliente PayPal", note: "", received_at: new Date().toISOString() }]; }, llego);
      await p.click("#payLines [data-ver]"); await p.waitForSelector("#incBody [data-k]"); await p.click('#incBody [data-k="0"]'); await p.waitForTimeout(150);
      ok(cuenta > 0 && Number(await amt.inputValue()) === cuenta && await amt.evaluate((i) => i.readOnly),
        "PayPal con 5 % de más: el cobro queda por la cuenta (" + cuenta + "), no por lo que llegó (" + llego + ")");
      ok(/✓/.test(await linea.locator(".vbtn.ver").innerText()) && !(await vis("#payLines [data-after] .vuelto")), "queda comprobado y sin vuelto");
      await p.click("#payOk"); await p.waitForTimeout(500);
      const pago = await S(() => window.__lastPay && window.__lastPay.payments.map((x) => ({ m: x.method, a: x.amount, i: x.incoming_id })));
      ok(pago && pago.length === 1 && pago[0].m === "paypal" && pago[0].a === cuenta && pago[0].i === 31,
        "se cobra por la cuenta con el pago de PayPal elegido (la base anota el recargo)");
      await S(() => { window.__PP = null; });
    });

    // ---------------------------------------------------------------- u7: cuenta dividida, el cobro de una persona da error
    await paso("u7", async () => {
      await mesa(7, 2, true);
      const o7 = await S(() => cur.order);
      await S(() => {
        const o = window.__S.orders.find((x) => x.id === cur.order), it = window.__S.items.find((i) => i.order_id === cur.order);
        o.split = { n: 2, units: { [it.id]: [1, 2] } };
        window.__payCalls = 0; const orig = window.__payOrig = window.__R.pos_pay;
        // La base guarda el cobro de la persona 1 pero la respuesta se pierde; si llega otra vez, la base lo rechaza
        window.__R.pos_pay = function (a) {
          window.__payCalls++;
          if (a.p_payments.some((x) => x.person === 1) && window.__S.payments.some((x) => x.order_id === a.p_order && x.person === 1)) throw { message: "Persona 1 ya pagó su parte: no se cobró otra vez" };
          const r = orig(a); if (window.__payCalls === 1) throw { message: "upstream request timeout" }; return r;
        };
        return loadOrder();
      });
      await p.click("#pay"); await p.waitForSelector("#payDlg[open]");
      ok(/Persona 1/.test(await p.textContent("#payOk")), "el cobro empieza por la persona 1");
      await p.click('#payMethods [data-m="punto_juridico"]'); await p.waitForTimeout(150);
      await p.click("#payOk"); await p.waitForTimeout(700);
      const tras = await S(() => ({ quien: payPerson, p1: (document.querySelector('#payPersons [data-pp="1"]') || {}).textContent, p1off: !!(document.querySelector('#payPersons [data-pp="1"]') || {}).disabled,
        pagos: window.__S.payments.filter((x) => x.order_id === cur.order).length, lineas: pays.length }));
      ok(/timeout/.test(await p.textContent("#payErr")) && tras.quien === 2 && /pagado ✓/.test(tras.p1) && tras.p1off && tras.lineas === 0 && tras.pagos === 1,
        "tras el error, la tablet vuelve a leer la cuenta: la persona 1 ya pagó (✓) y pasa a la persona 2, sin cobrarle otra vez a la 1");
      ok(/Persona 2/.test(await p.textContent("#payOk")), "el botón ahora dice «Cobrar a Persona 2»");
      await p.click('#payMethods [data-m="efectivo_usd"]'); await p.waitForTimeout(150);
      await p.click("#payOk"); await p.waitForTimeout(600);
      ok(await S((id) => window.__S.orders.find((o) => o.id === id).status === "cobrada" && window.__S.payments.filter((x) => x.order_id === id).length === 2, o7),
        "la persona 2 paga lo suyo y ahí se cierra la cuenta");
      await S(() => { window.__R.pos_pay = window.__payOrig; });
    });

    // ---------------------------------------------------------------- u8: cuenta con abono que se quedó sin platos
    await paso("u8", async () => {
      await S(() => {
        const S2 = window.__S, g = window.__MENU.dishes.find((d) => d.name === "Gyozas");
        S2.orders.push({ id: 950, kind: "delivery", table_id: null, label: "Kai", phone: "04140000001", address: "Calle 1", delivery_fee: 0, channel: "propio", status: "abierta", service_pct: 0, opened_at: new Date().toISOString(), paid: 10 });
        S2.items.push({ id: 951, order_id: 950, dish_id: g.id, name: g.name, variant: "", option: "", notes: "", qty: 2, unit_price: 5, status: "anulado", void_reason: "Se agotó" });
        S2.payments.push({ order_id: 950, method: "pago_movil", amount: 1000, amount_ref: 10, reference: "", device: "Caja" });
        const f = window.__R.pos_cancel; window.__R.pos_cancel = function (a) { window.__cancel = a; return f(a); };
      });
      if (await vis("#back")) { await p.click("#back"); await p.waitForTimeout(200); }
      await S(() => openOrder(950)); await p.waitForSelector("#orderView:not(.hidden)"); await p.waitForTimeout(300);
      await p.click("#moreBtn");
      ok(await vis("#cancel") && !(await p.isDisabled("#cancel")), "una cuenta sin platos que ya tenía un abono se puede anular (antes el botón quedaba apagado)");
      await p.click("#cancel"); await p.waitForSelector("#askDlg[open]");
      ok(/devolver/.test(await p.textContent("#askTitle")) && /Ya pagó Pago móvil Bs 1\.000,00/.test(await p.textContent("#askHelp")),
        "al anular dice cuánto pagó y por dónde se le devuelve (Pago móvil Bs 1.000,00)");
      await p.fill("#askInput", "Se agotó el plato"); await p.click("#askOk"); await p.waitForTimeout(400);
      ok(await S(() => window.__cancel && window.__cancel.p_order === 950 && window.__cancel.p_reason === "Se agotó el plato") && await vis("#tablesView"),
        "se anula con el motivo de la devolución y vuelve a las mesas");
    });

    // ---------------------------------------------------------------- m4: notas de 120 letras como en la base
    await paso("m4", async () => {
      await mesa(5, 1, false);
      await p.locator("#lines .line.new .t").last().click(); await p.waitForSelector("#askDlg[open]");
      ok(!(await p.getAttribute("#askInput", "maxlength")), "la nota no limita el teclado: el largo se corta al aceptar (en una Fire, con «maxlength» el teclado no escribía; Edgar, 16/12)");
      await p.fill("#askInput", "x".repeat(140)); await p.click("#askOk"); await p.waitForTimeout(150);
      ok(await S(() => cur.cart[cur.cart.length - 1].notes.length === 120), "si llega más larga, se guarda con 120 (lo mismo que imprime cocina)");
    });

    // ---------------------------------------------------------------- i20: otra persona toma la mesa y guardar lo anotado falla
    await paso("i20", async () => {
      await S(() => { cur.cart = []; drawTicket(); });
      await p.click('#dishes button:has-text("Gyozas")'); await p.click('#dishes button:has-text("Gyozas")');
      await S(() => {
        window.__ATT = window.__ATT || {}; window.__ATT[cur.order] = { id: 77, name: "Nami", dev: "Tablet 2 #x" };
        window.__addOrig = window.__R.pos_add; window.__R.pos_add = function () { throw { message: "Gyozas está agotado" }; };
      });
      await S(() => attBeat()); await p.waitForTimeout(800);
      const aviso = await S(() => { const n = document.getElementById("notice"); return n ? n.textContent : ""; });
      ok(/Nami entró a Feria 5/.test(aviso) && /NO se pudo guardar/.test(aviso) && /Gyozas está agotado/.test(aviso) && !/quedó guardado/.test(aviso),
        "si no se pudo guardar lo anotado, no dice «quedó guardado»: dice que no se guardó y por qué");
      ok(await vis("#orderView") && await S(() => cur.cart.length === 1 && cur.cart[0].qty === 2), "lo anotado (2 Gyozas) sigue en la pantalla para no perderlo");
      await S(() => attBeat()); await p.waitForTimeout(800);
      ok(await S(() => cur.cart.length === 1) && await vis("#orderView"), "no lo vuelve a intentar solo cada 8 segundos");
      await S(() => { window.__R.pos_add = window.__addOrig; });
      await p.click("#notice [data-nok]").catch(() => {});
    });
  } catch (e) {
    fallos++; console.log("FALLÓ: " + e.message.split("\n")[0]);
  }
  ok(err.length === 0, "sin errores de JavaScript" + (err.length ? ": " + err.join(" | ") : ""));
  await b.close(); srv.close();
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE LOS ARREGLOS DE CAJA EN LA TABLET PASARON");
})();
