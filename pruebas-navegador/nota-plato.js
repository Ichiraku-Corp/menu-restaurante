// La nota del plato en la tablet de sala (Edgar, 15/12: «verifica que al tomar un plato se pueda escribir algo en nota… me han
// dicho que ha dado error»). En Sentry: escribían la nota en un plato con tamaño, tocaban «Añadir» y salía el aviso rojo «Elige el
// tamaño» con sonido de error; con el teclado abierto «Añadir» quedaba tapado; y en la tablet de 10" la ventana del toque largo se
// cerraba sola al soltar el dedo (el toque caía en «Cancelar»). Se prueban todas las formas de poner la nota, en la tablet de 10",
// la Fire acostada y el teléfono:
//  A · tocar el nombre de la línea nueva («Nota para cocina»)      B · mantener presionado el plato (la ventana no se cierra sola)
//  C · plato con tamaño: «Añadir» dice lo que falta, sin aviso rojo; «Enter» añade   K · con el teclado abierto, «Añadir» se ve
//  D · al enviar, las notas llegan a la base   E · un plato «sin enviar»: se cambia su nota («Enter» guarda)
// Uso: node pruebas-navegador/nota-plato.js   (NOTA_CAP=<carpeta> guarda capturas)
"use strict";
const fs = require("fs"), path = require("path"), http = require("http"), { chromium } = require("playwright");
const ROOT = process.env.NOTA_ROOT ? path.resolve(process.env.NOTA_ROOT) : path.join(__dirname, "..");
const CAP = process.env.NOTA_CAP || "";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp" };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
});
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }

async function escena(browser, nombre, vp, puerto) {
  console.log("\n== " + nombre + " (" + vp.width + "×" + vp.height + ")");
  const ctx = await browser.newContext({ viewport: vp, hasTouch: true, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => {
    const vv = new EventTarget(); let alto = 0, arriba = 0;
    Object.defineProperty(vv, "height", { get: () => innerHeight - alto }); Object.defineProperty(vv, "width", { get: () => innerWidth });
    Object.defineProperty(vv, "offsetTop", { get: () => arriba }); Object.defineProperty(vv, "offsetLeft", { get: () => 0 }); Object.defineProperty(vv, "scale", { get: () => 1 });
    Object.defineProperty(window, "visualViewport", { get: () => vv, configurable: true });
    window.__teclado = (a, o) => { alto = a; arriba = o || 0; vv.dispatchEvent(new Event("resize")); };
    // Cuántas veces se corre un campo a la vista (K) y la pantalla completa, contada sin ponerla de verdad (G)
    window.__siv = 0; const siv = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function () { window.__siv++; return siv.apply(this, arguments); };
    window.__fullPedidos = 0;
    Element.prototype.requestFullscreen = function () { window.__fullPedidos++; return Promise.resolve(); };
  });
  const page = await ctx.newPage();
  const errores = []; page.on("pageerror", (e) => errores.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errores.push("console: " + m.text()); });
  const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
  await page.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(ROOT, "pruebas-navegador", "supabase-falso.js"), "utf8") }));
  await page.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
  const S = (fn, a) => page.evaluate(fn, a);
  const visibleEntero = (sel) => page.locator(sel).first().evaluate((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; });
  const cap = async (n) => { if (CAP) await page.screenshot({ path: path.join(CAP, nombre + "-" + n + ".png") }); };
  const abrirMesa = async (n) => {
    await page.click(`#areaBody [data-table] .num:text-is("${n}")`); await page.waitForSelector("#orderView:not(.hidden)");
    if (await page.waitForSelector("#cliDlg[open]", { timeout: 1200 }).catch(() => null)) {
      await page.fill("#cQ", "04140001122"); await page.waitForSelector("#cName:visible, #cFicha:visible");
      if (await page.isVisible("#cName")) await page.fill("#cName", "Cliente Sol"); await page.click("#cOk"); await page.waitForTimeout(250);
    }
  };
  const angosta = () => page.evaluate(() => innerWidth <= 860);
  const verPlatos = async () => { if (await angosta() && !(await page.evaluate(() => document.getElementById("orderGrid").classList.contains("show-menu")))) await page.click((await page.isVisible("#obToggle")) ? "#obToggle" : "#toggleMenu"); };
  const verCuenta = async () => { if (await angosta() && await page.evaluate(() => document.getElementById("orderGrid").classList.contains("show-menu"))) await page.click((await page.isVisible("#obToggle")) ? "#obToggle" : "#toggleMenu"); };
  const toqueLargo = async (sel) => {
    const b = await page.locator(sel).first().boundingBox();
    const cdp = await ctx.newCDPSession(page);
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await page.waitForTimeout(700);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  try {
    await page.goto(`http://localhost:${puerto}/pos.html`);
    await page.fill("#devEmail", "tablet@ejemplo.test"); await page.fill("#devPass", "x"); await page.click("#device button");
    for (const k of "2222") await page.click(`#pad [data-k="${k}"]`);
    await page.waitForSelector("#tablesView:not(.hidden)", { timeout: 8000 }); await page.waitForTimeout(300);
    for (let i = 0; i < 3; i++) { if (await page.isVisible("#annDlg")) await page.click("#annBody [data-annok]").catch(() => {}); await page.waitForTimeout(150); }

    await abrirMesa(8); await verPlatos();
    await page.click('#cats button:has-text("Entradas")');

    // A) Toque rápido y luego tocar el nombre de la línea nueva: «Nota para cocina»
    await page.click('#dishes button:has-text("Gyozas")'); await page.waitForTimeout(200);
    await verCuenta();
    await page.locator("#lines .line.new .t").first().click();
    const abrio = await page.waitForSelector("#askDlg[open]", { timeout: 2500 }).catch(() => null);
    ok(!!abrio && /Nota para cocina/.test(await page.textContent("#askTitle")), "A · tocar el nombre de la línea nueva abre «Nota para cocina»");
    if (abrio) {
      await cap("A-nota");
      ok(await visibleEntero("#askOk") && await visibleEntero("#askInput"), "A · el campo y «Aceptar» se ven enteros");
      const chips = await page.locator("#askChips [data-nota]").count();
      ok(chips > 0, "A · salen las notas rápidas (" + chips + ")");
      await page.fill("#askInput", "sin salsa, bien doradas"); await page.click("#askOk"); await page.waitForTimeout(200);
      ok(/» sin salsa, bien doradas/.test(await page.textContent("#lines")), "A · la nota queda en la línea");
    }

    // B) Toque largo (dedo) sobre un plato: ventana completa con nota
    await verPlatos();
    await toqueLargo('#dishes button:has-text("Imo mochi")');
    const abrioB = await page.waitForSelector("#dishDlg[open]", { timeout: 2500 }).catch(() => null);
    await page.waitForTimeout(300);
    ok(!!abrioB && await page.isVisible("#dishDlg"), "B · el toque largo abre la ventana del plato y no se cierra al soltar el dedo");
    if (abrioB) {
      await cap("B-plato");
      ok(await visibleEntero("#dishAdd") && await visibleEntero("#dishNote"), "B · la nota y «Añadir» se ven enteros");
      await page.fill("#dishNote", "para compartir"); await page.click("#dishAdd"); await page.waitForTimeout(250);
      ok(!(await page.isVisible("#dishDlg")), "B · «Añadir» cierra la ventana");
      await verCuenta();
      ok(/» para compartir/.test(await page.textContent("#lines")), "B · la nota queda en la línea nueva");
    }
    const nNuevo = await page.locator("#lines .line.new").count();
    ok(nNuevo >= 2, "hay " + nNuevo + " líneas nuevas antes de enviar");

    // C) Plato con tamaño: tocarlo abre la ventana, se elige el tamaño, se escribe la nota y se añade
    await verPlatos();
    const conTam = await S(() => { const d = (window.__MENU.dishes || []).find((x) => x.available !== false && Array.isArray(x.variants) && x.variants.length > 1); return d ? d.name : null; });
    if (conTam) {
      const cat = await S((n) => { const d = window.__MENU.dishes.find((x) => x.name === n), c = (window.__MENU.categories || window.__MENU.cats).find((y) => y.id === d.category_id); return c ? c.name : ""; }, conTam);
      await page.click(`#cats button:has-text("${cat}")`).catch(() => {});
      await page.locator(`#dishes button:has-text("${conTam}")`).first().click();
      const abrioC = await page.waitForSelector("#dishDlg[open]", { timeout: 2500 }).catch(() => null);
      ok(!!abrioC, "C · " + conTam + " (con tamaño) abre la ventana");
      if (abrioC) {
        ok(/Elige el tamaño/.test(await page.textContent("#dishAdd")) && await page.locator("#dishAdd.falta").count() === 1, "C · antes de elegir, el botón dice «Elige el tamaño» («" + (await page.textContent("#dishAdd")) + "»)");
        await page.fill("#dishNote", "sin cebollín"); await page.click("#dishAdd"); await page.waitForTimeout(250);
        const aviso = await page.isVisible("#dishDlg #notice.show").catch(() => false);
        ok(!aviso && await page.locator("#dishVariants.pide").count() === 1 && await page.isVisible("#dishDlg") && (await page.inputValue("#dishNote")) === "sin cebollín",
          "C · tocarlo sin tamaño no da aviso rojo: marca los tamaños y la nota sigue escrita");
        await cap("C-falta");
        // K) Con el teclado abierto (la mitad de abajo tapada), la ventana se acomoda arriba y «Añadir» se ve
        await page.focus("#dishNote");
        const tapa = await S(() => Math.round(innerHeight * 0.48)); await S((a) => window.__teclado(a), tapa); await page.waitForTimeout(350);
        const k = await S(() => { const vis = innerHeight - (innerHeight - window.visualViewport.height), d = document.getElementById("dishDlg").getBoundingClientRect(), a = document.getElementById("dishAdd").getBoundingClientRect(), n = document.getElementById("dishNote").getBoundingClientRect();
          return { vis: Math.round(vis), dlg: Math.round(d.bottom), add: Math.round(a.bottom), nota: Math.round(n.bottom), addTop: Math.round(a.top) }; });
        ok(k.dlg <= k.vis && k.add <= k.vis && k.nota <= k.vis && k.addTop >= 0, "K · con el teclado abierto, la ventana, la nota y «Añadir» quedan en la parte que se ve (" + JSON.stringify(k) + ")");
        await cap("K-teclado");
        // Mientras se escribe, la ventana ya no se mueve: ni con un cambio chico del teclado (la barra de sugerencias) ni
        // cuando el navegador corre la pantalla (Edgar, 16/12, en una Fire: «El teclado sale, y oprimo las teclas, pero no
        // se escribe nada»)
        const quieta = () => S(() => { const d = document.getElementById("dishDlg"); return d.style.marginTop + "|" + d.style.maxHeight + "|" + window.__siv; });
        const k0 = await quieta();
        await S((a) => window.__teclado(a + 40, 30), tapa); await page.waitForTimeout(350);
        await S(() => window.visualViewport.dispatchEvent(new Event("scroll"))); await page.waitForTimeout(300);
        await S(() => document.getElementById("dishNote").dispatchEvent(new Event("focusin", { bubbles: true }))); await page.waitForTimeout(350);
        const k1 = await quieta();
        ok(k0 === k1, "K · mientras se escribe la ventana no se mueve (" + k0 + " → " + k1 + ")");
        await S(() => window.__teclado(0)); await page.waitForTimeout(150);
        ok(await S(() => !document.getElementById("dishDlg").style.maxHeight), "K · al cerrar el teclado, la ventana vuelve a su lugar");
        await page.locator("#dishVariants [data-v]").first().click();
        ok((await page.textContent("#dishAdd")).trim() === "Añadir" && await page.locator("#dishVariants.pide").count() === 0, "C · al elegir el tamaño, el botón vuelve a decir «Añadir»");
        await cap("C-tamano");
        await page.focus("#dishNote"); await page.keyboard.press("Enter"); await page.waitForTimeout(250);
        ok(!(await page.isVisible("#dishDlg")), "C · «Enter» en la nota añade el plato");
        await verCuenta();
        ok(/» sin cebollín/.test(await page.textContent("#lines")), "C · con tamaño elegido, la nota queda en la línea");
      }
    } else console.log("(sin platos con tamaño en la carta de prueba)");

    // D) Enviar: las notas salen a cocina
    await verCuenta();
    await page.click((await page.isVisible("#send")) ? "#send" : "#obSend");
    await page.waitForTimeout(900);
    const enviados = await S(() => window.__S.items.filter((i) => i.order_id && i.notes).map((i) => i.name + ":" + i.notes + ":" + i.status));
    ok(enviados.some((x) => /Gyozas:sin salsa, bien doradas:enviado/.test(x)) && enviados.some((x) => /para compartir:enviado/.test(x)), "D · al enviar, las notas llegan a la base (" + enviados.join(" | ") + ")");

    // E) Un plato «sin enviar» de la cuenta: se cambia su nota
    await verPlatos();
    await page.click('#cats button:has-text("Entradas")').catch(() => {});
    await page.click('#dishes button:has-text("Gyozas")'); await page.waitForTimeout(150);
    await page.click("#back"); await page.waitForSelector("#askDlg[open]", { timeout: 3000 });
    await page.click('#askBtns [data-askv="guardar"]'); await page.waitForSelector("#tablesView:not(.hidden)", { timeout: 6000 });
    await page.waitForTimeout(400);
    if (await page.isVisible("#notice")) await page.click("#notice button").catch(() => {});
    await abrirMesa(8); await verCuenta();
    const pend = page.locator("#lines .line.click:has-text('sin enviar')").first();
    ok(await pend.count() > 0, "E · el plato guardado sale «sin enviar» en la cuenta");
    if (await pend.count()) {
      await pend.click();
      const abrioE = await page.waitForSelector("#pendDlg[open]", { timeout: 2500 }).catch(() => null);
      ok(!!abrioE, "E · tocarlo abre su ventana (cantidad y nota)");
      if (abrioE) {
        await cap("E-pendiente");
        ok(await visibleEntero("#pendOk") && await visibleEntero("#pendNote"), "E · la nota y «Guardar» se ven enteros");
        await page.fill("#pendNote", "bien doradas"); await page.keyboard.press("Enter"); await page.waitForTimeout(500);
        const ed = await S(() => window.__edit || null);
        ok(ed && ed.p_notes === "bien doradas" && !(await page.isVisible("#pendDlg")), "E · «Enter» en la nota guarda (pos_item_edit) y cierra");
        ok(/» bien doradas/.test(await page.textContent("#lines")), "E · la nota se ve en la cuenta");
      }
    }

    // F) Un plato ya enviado: tocarlo pregunta «Anular» (no hay nota para lo que ya salió)
    const env = page.locator("#lines .line.click:not(:has-text('sin enviar'))").first();
    if (await env.count()) {
      await env.click(); const abrioF = await page.waitForSelector("#askDlg[open]", { timeout: 2000 }).catch(() => null);
      console.log("F · tocar un plato ya enviado abre: «" + (abrioF ? await page.textContent("#askTitle") : "nada") + "»");
      if (abrioF) await page.click("#askCancel");
    }

    // G) Pantalla completa elegida y la tablet fuera de ella (el teclado la saca): tocar un campo para escribir, o tocar con
    // un campo con el foco o con el teclado abierto, no la vuelve a poner (Edgar, 16/12, en una Fire: «El teclado sale, y
    // oprimo las teclas, pero no se escribe nada»); ya sin teclado, el primer toque fuera sí
    await verPlatos();
    await S(() => { localStorage.setItem("pos-full", "1"); window.__fullPedidos = 0; });
    await page.click("#search"); const g1 = await S(() => window.__fullPedidos);
    await page.locator("#cats button").first().click(); const g2 = await S(() => window.__fullPedidos);
    await S(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); window.__teclado(320); });
    await page.locator("#cats button").first().click(); const g3 = await S(() => window.__fullPedidos);
    await S(() => window.__teclado(0));
    await page.locator("#cats button").first().click(); const g4 = await S(() => window.__fullPedidos);
    ok(g1 === 0, "G · tocar un campo para escribir no vuelve a poner la pantalla completa (" + g1 + ")");
    ok(g2 === 0, "G · con un campo con el foco, tocar otro botón tampoco (" + g2 + ")");
    ok(g3 === 0, "G · con el teclado abierto, tampoco (" + g3 + ")");
    ok(g4 === 1, "G · ya sin teclado, el primer toque fuera la vuelve a poner (" + g4 + ")");
    await S(() => localStorage.removeItem("pos-full"));

    // H) Las notas no tienen «maxlength» (en una Fire el teclado no escribía con ese límite; las frases frecuentes sí, porque
    // las pone el programa: Edgar, 16/12). Y si se tocan teclas y no entra ninguna letra, se avisa a Sentry; si entran, no
    ok(await S(() => ["dishNote", "pendNote", "askInput"].every((id) => !document.getElementById(id).hasAttribute("maxlength"))), "H · las notas no tienen «maxlength»");
    ok(await S(() => ["cPhone", "cName", "cEmail", "dPhone", "dName", "dAddr"].every((id) => { var e = document.getElementById(id); return e && !e.hasAttribute("maxlength"); })),
      "H · los datos del cliente y del delivery tampoco (la base corta el largo al guardar)");
    await S(() => { window.__sentry = []; window.Sentry = { captureMessage: (m) => window.__sentry.push(m) }; });
    await S(() => { ask({ title: "Nota de prueba", value: "", chips: ["sin hielo"], max: 120 }); });
    await page.waitForSelector("#askDlg[open]");
    await S(() => { const i = document.getElementById("askInput"); i.focus(); for (let n = 0; n < 4; n++) i.dispatchEvent(new KeyboardEvent("keydown", { key: "Unidentified", bubbles: true })); });
    await page.click("#askCancel"); await page.waitForTimeout(150);
    const h1 = await S(() => window.__sentry.slice());
    ok(h1.length === 1 && /Nota: el teclado no escribe · askInput · teclas 4/.test(h1[0]), "H · teclas sin letras: se avisa a Sentry (" + (h1[0] || "nada") + ")");
    await S(() => { ask({ title: "Nota de prueba", value: "", chips: ["sin hielo"], max: 120 }); });
    await page.waitForSelector("#askDlg[open]");
    await page.click("#askInput"); await page.keyboard.type("bien frío");
    await page.click("#askCancel"); await page.waitForTimeout(150);
    ok(await S(() => window.__sentry.length === 1), "H · si las letras entran, no se avisa");
    // Los demás campos de las ventanas avisan igual, contando solo las teclas tocadas con ese campo elegido (Edgar, 21/12: «una
    // mesa a la que no pude poner número porque aunque escribía, no salía nada»)
    ok(await S(() => ["cFeriaNum", "solNum"].every((id) => { var e = document.getElementById(id); return e && e.type === "text" && !e.hasAttribute("maxlength"); })),
      "H · el número de la Feria y el carnet al aceptar son campos de texto sin «maxlength»");
    await S(() => { const d = document.getElementById("cliDlg"); document.getElementById("cFeriaRow").classList.remove("hidden"); d.showModal();
      const i = document.getElementById("cFeriaNum"); i.value = ""; i.focus();
      for (let n = 0; n < 4; n++) i.dispatchEvent(new KeyboardEvent("keydown", { key: "Unidentified", bubbles: true })); d.close(); });
    await page.waitForTimeout(150);
    const h2 = await S(() => window.__sentry.slice());
    ok(h2.length === 2 && /^Campo: el teclado no escribe · cFeriaNum · teclas 4 .* tipo text/.test(h2[1]), "H · también avisa el número de la Feria (" + (h2[1] || "nada") + ")");
    await S(() => { const d = document.getElementById("cliDlg"); d.showModal(); const i = document.getElementById("cFeriaNum"); i.value = ""; i.focus();
      for (const key of ["Backspace", "Backspace", "Enter", "ArrowLeft", "Tab"]) i.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      document.getElementById("cQ").focus();
      for (let n = 0; n < 4; n++) document.getElementById("cQ").dispatchEvent(new KeyboardEvent("keydown", { key: "Unidentified", bubbles: true }));
      d.close(); document.getElementById("cFeriaRow").classList.add("hidden"); });
    await page.waitForTimeout(150);
    const h3 = await S(() => window.__sentry.slice());
    ok(h3.length === 3 && /^Campo: el teclado no escribe · cQ · teclas 4 .* tipo search/.test(h3[2]),
      "H · borrar, Enter o las flechas no cuentan, y cada campo cuenta solo sus teclas (" + (h3.slice(2).join(" | ") || "nada") + ")");
    ok(errores.length === 0, "sin errores de JavaScript" + (errores.length ? ": " + errores.join(" | ") : ""));
  } catch (e) { fallos++; console.log("FALLÓ (excepción): " + e.message); await cap("excepcion"); }
  await ctx.close();
}

(async () => {
  const puerto = 8834;
  await new Promise((r) => server.listen(puerto, r));
  const browser = await chromium.launch();
  await escena(browser, "tablet", { width: 1280, height: 800 }, puerto);
  await escena(browser, "fire", { width: 962, height: 601 }, puerto);
  await escena(browser, "telefono", { width: 390, height: 844 }, puerto);
  await browser.close(); server.close();
  console.log(fallos ? "\nFALLARON " + fallos : "\nPASARON");
  process.exit(fallos ? 1 : 0);
})();
