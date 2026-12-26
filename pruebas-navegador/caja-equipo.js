// Parte 2 del plan (Edgar, 12/12): caja y equipo, en un navegador real con los Supabase falsos.
// Feria con teléfono y nombre al abrir (o «sin datos»), Yummy sin datos y numerado, punto jurídico y punto natural (cobro y
// cierre) y el rol fijo en Gestión › Equipo. («Pasar» la mesa ya no está: Edgar, 15/12.)
// Uso: node pruebas-navegador/caja-equipo.js   (CAPTURAS=carpeta guarda las capturas para aprobar)
"use strict";
const fs = require("fs");
const path = require("path");
const http = require("http");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const CAPTURAS = process.env.CAPTURAS || "";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp" };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
});
let fallos = 0;
function ok(cond, msg) { if (cond) console.log("ok: " + msg); else { fallos++; console.log("FALLÓ: " + msg); } }
async function foto(loc, nombre) { if (CAPTURAS) await loc.screenshot({ path: path.join(CAPTURAS, nombre) }); }

(async () => {
  await new Promise((r) => server.listen(8813, r));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 900 }, deviceScaleFactor: CAPTURAS ? 2 : 1 });
  const page = await ctx.newPage();
  const errores = []; page.on("pageerror", (e) => errores.push(e.message));
  page.on("dialog", (d) => d.accept().catch(() => {}));
  const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
  await page.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8") }));
  const S = (fn, a) => page.evaluate(fn, a);
  const pin = async (code) => { for (const k of code) await page.click(`#pad [data-k="${k}"]`); };
  // (en el falso, la mesa n de la Feria tiene el id 100 + n)
  const orden = (mesa) => S((n) => window.__S.orders.find((o) => o.table_id === 100 + n && o.status === "abierta") || null, mesa);
  try {
    await page.goto("http://localhost:8813/pos.html");
    await page.fill("#devEmail", "caja@ejemplo.test"); await page.fill("#devPass", "x"); await page.click("#device button");
    await pin("2222"); await page.waitForSelector("#tablesView:not(.hidden)", { timeout: 5000 }); await page.waitForTimeout(300);
    if (await page.isVisible("#annDlg")) await page.keyboard.press("Escape");
    ok(await S(() => !!(U && U.caja)), "al entrar, la tablet sabe que la cajera es de Caja");
    await page.click("#btnCaja"); await page.waitForSelector("#openCash"); await page.click("#openCash"); await page.waitForTimeout(500);
    await page.click("#cashClose");

    // ---- Feria: al abrir se piden teléfono y nombre (o «sin datos» con el motivo)
    await page.click('#areas [data-area="Feria"]'); await page.click('#areaBody [data-table] .num:text-is("5")');
    await page.waitForSelector("#cliDlg[open]", { timeout: 4000 });
    ok(/Cliente de la Feria/.test(await page.textContent("#cTitle")) && await page.isVisible("#cSkipNoDatos")
       && !(await page.isVisible("#cSkip")) && !(await page.isVisible("#cSkipYummy")),
      "al abrir una mesa de la Feria se piden teléfono y nombre; solo se ofrece «El cliente no quiere dar datos»");
    // Feria (Edgar, 14/12): junto al teléfono y el nombre, el número del 1 al 30 para ubicar al cliente
    ok(await page.isVisible("#cFeriaRow") && (await page.inputValue("#cFeriaNum")) === "", "en la Feria, la ventana del cliente trae el campo del número para ubicarlo (vacío)");
    await page.fill("#cFeriaNum", "31"); await page.click("#cSkipNoDatos"); await page.waitForTimeout(200);
    ok(await page.isVisible("#cliDlg") && /del 1 al 30/.test(await page.textContent("#cErr")), "un número fuera del 1 al 30 no se acepta y lo dice");
    // Campo de texto con teclado de números, sin límite de largo (Edgar, 21/12: «aunque escribía, no salía nada»); se leen solo
    // los números («#7» o «07» son el 7)
    ok(await page.evaluate(() => { const i = document.getElementById("cFeriaNum"); return i.type === "text" && i.inputMode === "numeric" && !i.hasAttribute("maxlength"); }),
      "el número para ubicarlo es un campo de texto con teclado de números, sin «maxlength»");
    ok(await page.evaluate(() => { const i = document.getElementById("cFeriaNum"), v = i.value;
      const r = ["#7", "07", " 7 ", "\uFF17", "7a", "31", "0", "123"].map((t) => { i.value = t; return String(feriaNumLeido()); }); i.value = v; return r.join(","); }) === "7,7,7,7,7,NaN,NaN,NaN",
      "se leen solo los números: «#7», «07», « 7 », el 7 ancho y «7a» son el 7; 31, 0 y 123 no van");
    await page.fill("#cFeriaNum", ""); await page.click("#cFeriaNum"); await page.keyboard.type("12");
    ok((await page.inputValue("#cFeriaNum")) === "12" && (await page.textContent("#cErr")) === "", "lo que se escribe con el teclado se ve y el aviso se borra");
    await foto(page.locator("#cliDlg"), "1-feria.png");
    await page.click("#cSkipNoDatos"); await page.waitForSelector("#askDlg[open]");
    await page.fill("#askInput", "No quiso dar sus datos"); await page.click("#askOk"); await page.waitForTimeout(500);
    ok((await orden(5) || {}).sin_datos === "No quiso dar sus datos" && !(await page.isVisible("#cliDlg")), "«sin datos» deja el motivo en el pedido y sigue");
    await foto(page.locator("#orderView"), "1a-feria-pedido.png");
    ok((await orden(5) || {}).feria_num === 12 && /N\.º 12/.test(await page.textContent("#orderTitle")),
      "el número queda en el pedido y se ve arriba, junto a la mesa («" + (await page.textContent("#orderTitle")).trim() + "»)");
    await page.click('#cats button:has-text("Entradas")'); await page.click('#dishes button:has-text("Gyozas")'); await page.click("#send"); await page.waitForTimeout(500);
    await page.click("#pay"); await page.waitForTimeout(400);
    ok(await page.isVisible("#payDlg") && !(await page.isVisible("#cliDlg")), "al cobrar ya no vuelve a pedir los datos: se cobra «sin datos» con el motivo de la Feria");
    const metodos = await S(() => [...document.querySelectorAll("#payMethods [data-m]")].slice(0, 3).map((b) => b.dataset.m + (b.classList.contains("top") ? "*" : "")).join(","));
    ok(metodos === "punto_juridico*,punto_natural*,pago_movil", "al cobrar salen primero y grandes el punto jurídico y el natural (" + metodos + ")");
    ok(!(await page.isVisible('#payMethods [data-m="punto_debito"]')) && !(await page.isVisible('#payMethods [data-m="punto_credito"]')), "ya no se ofrecen punto débito ni crédito");
    await foto(page.locator("#payDlg"), "2-cobrar.png");
    await page.click("#payCancel"); await page.waitForTimeout(200);

    // ---- «Pasar» ya no está (Edgar, 15/12: «no trae ninguna utilidad»): ni el botón ni su ventana
    ok(!(await page.$("#pasar")) && !(await page.$("#pasarDlg")), "en la cuenta ya no está «Pasar» (ni su ventana)");
    // Se cobra con el punto jurídico (así el cierre no queda con pedidos abiertos)
    await page.click("#pay"); await page.waitForSelector("#payDlg[open]");
    await page.click('#payMethods [data-m="punto_juridico"]'); await page.waitForTimeout(200);
    await page.click("#payOk"); await page.waitForSelector("#tablesView:not(.hidden)", { timeout: 5000 }); await page.waitForTimeout(300);
    ok(await S(() => window.__S.payments.some((p) => p.order_id === (window.__S.orders.find((o) => o.table_id === 105) || {}).id && p.method === "punto_juridico")
         && window.__S.orders.some((o) => o.table_id === 105 && o.status === "cobrada")),
      "la mesa de la Feria «sin datos» se cobra con el punto jurídico");

    // ---- Feria: «Cancelar» no abre el pedido
    await page.click('#areaBody [data-table] .num:text-is("6")'); await page.waitForSelector("#cliDlg[open]", { timeout: 4000 });
    await page.click("#cCancel"); await page.waitForSelector("#tablesView:not(.hidden)", { timeout: 4000 }); await page.waitForTimeout(400);
    ok(!(await orden(6)), "en la Feria, «Cancelar» no deja el pedido abierto");

    // ---- Feria: el número (cobrada la mesa 5, su 12 quedó libre); no se repite; se ve en la mesa; se cambia con «Cliente»
    const abreFeria = async (n, num) => {
      await page.click('#areaBody [data-table] .num:text-is("' + n + '")'); await page.waitForSelector("#cliDlg[open]", { timeout: 4000 });
      await page.fill("#cFeriaNum", String(num)); await page.click("#cSkipNoDatos"); await page.waitForSelector("#askDlg[open]");
      await page.fill("#askInput", "Está de paso"); await page.click("#askOk"); await page.waitForTimeout(500);
    };
    // (con un plato enviado, para que el pedido siga abierto al volver a las mesas)
    const unPlato = async () => { await page.click('#cats button:has-text("Entradas")'); await page.click('#dishes button:has-text("Gyozas")'); await page.click("#send"); await page.waitForTimeout(500); };
    await abreFeria(7, 12);
    ok((await orden(7) || {}).feria_num === 12, "cobrado el pedido que lo tenía, el número queda libre para otro cliente");
    await unPlato(); await page.click("#back"); await page.waitForSelector("#tablesView:not(.hidden)"); await page.waitForTimeout(300);
    await abreFeria(8, 12);
    ok((await orden(8) || {}).feria_num == null && await page.isVisible("#cliDlg") && /ya lo tiene Feria 7/.test(await page.textContent("#cErr"))
       && (await page.inputValue("#cFeriaNum")) === "12",
      "el mismo número no se le da a dos pedidos abiertos: lo dice en la ventana y deja elegir otro");
    await page.fill("#cFeriaNum", "4"); await page.click("#cSkipNoDatos"); await page.waitForSelector("#askDlg[open]");
    await page.fill("#askInput", "Está de paso"); await page.click("#askOk"); await page.waitForTimeout(500);
    ok((await orden(8) || {}).feria_num === 4, "con otro número sí se guarda");
    await unPlato(); await page.click("#back"); await page.waitForSelector("#tablesView:not(.hidden)"); await page.waitForTimeout(400);
    const enMesas = await S(() => [...document.querySelectorAll("#areaBody [data-table]")].map((b) => (b.querySelector(".fnum") || {}).textContent || "").filter(Boolean).join(","));
    ok(enMesas === "N.º 12,N.º 4", "en las mesas de la Feria se ve el número de cada cliente (" + enMesas + ")");
    await foto(page.locator("#tablesView"), "1b-feria-mesas.png");
    await page.click('#areaBody [data-table] .num:text-is("8")'); await page.waitForSelector("#orderView:not(.hidden)"); await page.waitForTimeout(300);
    await page.click("#btnClient"); await page.waitForSelector("#cliDlg[open]");
    ok(await page.isVisible("#cFeriaRow") && (await page.inputValue("#cFeriaNum")) === "4", "con «Cliente» se ve su número y se puede cambiar");
    await page.click("#cCancel"); await page.waitForTimeout(200);
    await page.click("#back"); await page.waitForSelector("#tablesView:not(.hidden)"); await page.waitForTimeout(300);

    // ---- Yummy: sin datos del cliente, se numera solo
    await page.click('#areas [data-area="Delivery"]'); await page.click("#newDeliv"); await page.waitForSelector("#delivDlg[open]");
    await page.selectOption("#dChan", "yummy");
    ok(!(await page.isVisible("#dPhone")) && !(await page.isVisible("#dName")) && !(await page.isVisible("#dAddr")) && !(await page.isVisible("#dFee"))
       && /Yummy 1, 2, 3/.test(await page.textContent("#dYummyNota")), "un Yummy no pide teléfono, nombre, dirección ni costo: se numera solo");
    await foto(page.locator("#delivDlg"), "4-yummy.png");
    await page.click("#dOk"); await page.waitForSelector("#orderView:not(.hidden)", { timeout: 4000 });
    ok(/Yummy 1/.test(await page.textContent("#orderView")) && await S(() => window.__yummyArgs && window.__yummyArgs.p_name === ""), "queda como «Yummy 1» sin datos del cliente");
    await page.click("#back"); await page.waitForSelector("#tablesView:not(.hidden)");

    // ---- Cierre: el lote de cada punto por separado
    await page.click("#btnCaja"); await page.waitForTimeout(600);
    await page.click('#cashBody [data-ctab="cierre"]'); await page.waitForTimeout(200);
    for (const k of ["efectivo_usd", "efectivo_bs"]) { await page.locator('#cashBody .cnt[data-m="' + k + '"]').fill("0"); await page.locator('#cashBody .cnt[data-m="' + k + '"]').dispatchEvent("input"); }
    await page.click("#cstepNext"); await page.waitForTimeout(250);
    ok(await page.isVisible('#cashBody .cnt[data-m="punto_juridico"]') && await page.isVisible('#cashBody .cnt[data-m="punto_natural"]')
       && /Punto jurídico y punto natural: el total del cierre de lote de cada uno/.test(await page.textContent("#cstepHelp")),
      "en el cierre se anota el lote del punto jurídico y el del natural por separado");
    if (CAPTURAS) { // solo la parte con contenido (hasta «Siguiente»)
      const caja = await page.locator("#cashBody .csteps").locator("xpath=..").boundingBox(), sig = await page.locator("#cstepNext").boundingBox();
      await page.screenshot({ path: path.join(CAPTURAS, "5-cierre.png"), clip: { x: caja.x, y: caja.y, width: caja.width, height: Math.min(caja.height, sig.y + sig.height + 20 - caja.y) } });
    }
    await page.click("#cashClose");
    ok(errores.length === 0, "sin errores en la tablet" + (errores.length ? ": " + errores.join(" | ") : ""));

    // ---- Gestión › Equipo: el rol fijo
    const g = await ctx.newPage(); const gerr = []; g.on("pageerror", (e) => gerr.push(e.message)); g.on("dialog", (d) => d.accept().catch(() => {}));
    await g.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
      body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "gestion-falso.js"), "utf8") }));
    await g.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
    await g.goto("http://localhost:8813/gestion.html"); await g.waitForSelector("#app:not(.hidden)", { timeout: 8000 });
    await g.click('#secs [data-sec="equipo"]'); await g.click('#tabs [data-tab="nomina"]'); await g.waitForTimeout(300);
    await g.locator("#empList tr", { hasText: "Ana Pérez" }).first().locator("td").nth(1).click(); await g.waitForSelector("#dlg[open]");
    const ops = await g.$$eval("#f_rol_juego option", (os) => os.map((o) => o.value));
    ok(ops.join(",") === ",maid,caja,ninguno", "la ficha del empleado tiene el rol en el juego: Maid, Caja o Sin misiones");
    await g.selectOption("#f_rol_juego", "maid"); await foto(g.locator("#dlg"), "6-rol.png");
    await g.selectOption("#f_rol_juego", "");
    const guardados = () => g.evaluate(() => window.__G.calls.filter((c) => c.table === "employees" && (c.op === "update" || c.op === "insert")).map((c) => c.value));
    await g.click('#dlgForm button[type="submit"]'); await g.waitForTimeout(300);
    ok(/Elige su rol en el juego/.test(await g.textContent("#dlg")) && !(await guardados()).length, "sin rol no se guarda la ficha");
    await g.selectOption("#f_rol_juego", "maid");
    await g.click('#dlgForm button[type="submit"]'); await g.waitForTimeout(400);
    const gv = await guardados();
    ok(gv.length === 1 && gv[0].rol_juego === "maid", "con el rol elegido se guarda (" + JSON.stringify(gv.map((v) => v.rol_juego)) + ")");
    ok(gerr.length === 0, "sin errores en Gestión" + (gerr.length ? ": " + gerr.join(" | ") : ""));
  } catch (e) { fallos++; console.log("FALLÓ: " + e.message); }
  await browser.close(); server.close();
  console.log(fallos ? "HUBO " + fallos + " FALLAS" : "TODAS LAS PRUEBAS DE CAJA Y EQUIPO PASARON");
  process.exit(fallos ? 1 : 0);
})();
