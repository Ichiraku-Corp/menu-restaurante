// Sabores agotados (Edgar, 9/12): en «Platos agotados» la caja toca un plato con sabores (Milk Tea, Bubble Tea, Jugo
// Natural…) y marca cuáles no hay, o «NINGUNO» (el plato entero queda agotado). La tablet y la carta ya no los ofrecen.
// Uso: node pruebas-navegador/sabores.js   (puerto 8977; Supabase falso)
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
// Feria (Edgar, 12/12): al abrir un pedido nuevo en una mesa de la Feria se piden teléfono y nombre del cliente
async function feriaCliente(pg, tel, nombre) {
  if (!(await pg.waitForSelector("#cliDlg[open]", { timeout: 1500 }).catch(() => null))) return false;
  await pg.fill("#cQ", tel || "04140001122"); await pg.waitForSelector("#cName:visible, #cFicha:visible");
  if (await pg.isVisible("#cName")) await pg.fill("#cName", nombre || "Cliente Feria");
  await pg.click("#cOk"); await pg.waitForSelector("#cliDlg:not([open])", { timeout: 3000 }).catch(() => null); await pg.waitForTimeout(150);
  return true;
}

(async () => {
  await new Promise((r) => srv.listen(8977, r));
  const b = await chromium.launch();
  const err = [];
  const menu = fs.readFileSync(path.join(ROOT, "data/menu.json"), "utf8");
  try {
    // ---------------------------------------------------------------- La caja
    const p = await (await b.newContext({ viewport: { width: 1180, height: 820 } })).newPage();
    p.on("pageerror", (e) => err.push(e.message)); p.on("dialog", (d) => d.accept().catch(() => {}));
    await p.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
      body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8") }));
    const S = (fn, a) => p.evaluate(fn, a);
    const txt = (sel) => p.locator(sel).first().textContent({ timeout: 2000 }).catch(() => "");
    await p.goto("http://localhost:8977/pos.html");
    await p.fill("#devEmail", "tablet@ejemplo.test"); await p.fill("#devPass", "x"); await p.click("#device button");
    for (const k of "2222") await p.click(`#pad [data-k="${k}"]`);
    await p.waitForSelector("#tablesView:not(.hidden)", { timeout: 5000 });
    await p.click("#btnCaja"); await p.waitForSelector("#cashDlg[open]");
    if (await p.isVisible("#openCash")) { await p.click("#openCash"); await p.waitForTimeout(400); }
    await p.click('#cashBody [data-ctab="tools"]'); await p.click("#soldOut"); await p.waitForSelector("#listDlg[open]");
    ok(/Sabores ›/.test(await txt('#listBody [data-av="32"]')) && !/Sabores/.test(await txt('#listBody [data-av="2"]')),
      "en «Platos agotados», los platos con sabores (Milk Tea) dicen «Sabores ›»; los demás no");
    // Las secciones (Edgar, 9/12: «secciona por entradas, ramen, postres etc.»): botones arriba, junto al buscador
    const secs = await p.$$eval("#listCats [data-agcat]", (l) => l.map((b) => b.textContent));
    ok(secs[0] === "Todas" && secs.includes("Entradas") && secs.includes("Ramen") && secs.includes("Postres") && secs.includes("Bebidas") &&
      (await p.locator("#listBody .ag-sec").count()) === secs.length - 1, "arriba, los botones de sección (Todas, Entradas, Ramen, Postres, Bebidas…) y abajo todas las secciones con sus platos");
    await p.click('#listCats button:has-text("Bebidas")'); await p.waitForTimeout(150);
    ok((await p.locator("#listBody .ag-sec").count()) === 1 && /Bebidas/.test(await txt("#listBody .ag-cat")) && (await p.locator('#listBody [data-av="32"] img').count()) === 1 &&
      await p.locator('#listCats button.on:has-text("Bebidas")').count() === 1, "al tocar «Bebidas» se ve solo esa sección, cada plato con su dibujo");
    await p.fill("#listSearch", "gyo"); await p.locator("#listSearch").dispatchEvent("input"); await p.waitForTimeout(150);
    ok((await p.locator("#listBody [data-av]").count()) >= 1 && /Gyozas/.test(await txt("#listBody")) && await p.locator('#listCats button.on[data-agcat="todas"]').count() === 1,
      "el buscador busca en todas las secciones (y vuelve a «Todas»)");
    await p.fill("#listSearch", ""); await p.locator("#listSearch").dispatchEvent("input"); await p.waitForTimeout(150);
    // Milk Tea → la pantalla de sabores
    await p.click('#listBody [data-av="32"]'); await p.waitForTimeout(150);
    ok((await txt("#listTitle")) === "Sabores · Milk Tea" && !(await p.isVisible("#listBuscar")) && !(await p.isVisible("#listCats")) && (await p.locator("#listBody [data-sab]").count()) === 6,
      "al tocar Milk Tea sale la pantalla siguiente con sus 6 sabores (sin el buscador)");
    ok(await p.isVisible("#sabNinguno") && /NINGUNO/.test(await txt("#sabNinguno")) && await p.isVisible("#sabGuardar") && await p.isVisible("#sabVolver"),
      "con «NINGUNO», «Guardar» y «← Volver»");
    await p.click('#listBody [data-sab="Fresa"]'); await p.click('#listBody [data-sab="Taro"]'); await p.waitForTimeout(100);
    ok(await p.locator('#listBody [data-sab="Fresa"].no').count() === 1 && /No hay/.test(await txt('#listBody [data-sab="Taro"]')) &&
      await p.locator('#listBody [data-sab="Mora"].si').count() === 1, "al tocar Fresa y Taro quedan en rojo («No hay»); los demás dicen «Hay»");
    await p.click("#sabGuardar"); await p.waitForTimeout(400);
    ok(await S(() => { const x = window.__S.sabores || []; return x.length === 1 && x[0].dish === 32 && x[0].out.join() === "Fresa,Taro"; }),
      "«Guardar» manda Fresa y Taro (pos_set_options_out)");
    ok((await txt("#listTitle")) === "Platos agotados" && /No hay: Fresa, Taro/.test(await txt('#listBody [data-av="32"]')) &&
      await p.locator('#listBody [data-av="32"].parcial').count() === 1, "vuelve a la lista y Milk Tea dice «No hay: Fresa, Taro»");
    // NINGUNO: el plato entero queda agotado
    await p.click('#listBody [data-av="32"]'); await p.waitForTimeout(150);
    ok(await p.locator("#listBody [data-sab].no").count() === 2, "al volver a entrar, Fresa y Taro siguen marcados");
    await p.click("#sabNinguno"); await p.waitForTimeout(400);
    ok(/AGOTADO/.test(await txt('#listBody [data-av="32"]')) && await S(() => { const d = MENU.dishes.find((x) => x.id === 32); return d.available === false; }),
      "«NINGUNO»: Milk Tea queda AGOTADO entero");
    // Vuelve solo con Mora: al entrar, todos salen marcados; se desmarca Mora y se guarda
    await p.click('#listBody [data-av="32"]'); await p.waitForTimeout(150);
    ok(await p.locator("#listBody [data-sab].no").count() === 6, "agotado entero: al entrar, los 6 sabores salen en «No hay»");
    await p.click('#listBody [data-sab="Mora"]'); await p.click("#sabGuardar"); await p.waitForTimeout(400);
    ok(/No hay: Fresa, Matcha, Nutella, Choco café, Taro/.test(await txt('#listBody [data-av="32"]')) &&
      await S(() => MENU.dishes.find((x) => x.id === 32).available === true), "al dejar solo Mora, vuelve Milk Tea con Mora (y los demás «No hay»)");
    // Un plato sin sabores se marca como siempre, con un toque
    await p.click('#listBody [data-av="2"]'); await p.waitForTimeout(300);
    ok(/AGOTADO/.test(await txt('#listBody [data-av="2"]')) && (await txt("#listTitle")) === "Platos agotados", "un plato sin sabores se agota con un toque, como antes");
    await p.click('#listBody [data-av="2"]'); await p.waitForTimeout(300);
    await p.click("#listClose"); await p.keyboard.press("Escape").catch(() => {}); await p.waitForTimeout(200);
    // La tablet: al anotar Milk Tea, los sabores que no hay salen tachados y no se eligen
    if (await p.isVisible("#cashDlg[open]")) await p.keyboard.press("Escape");
    await p.click('#areas [data-area="Feria"]'); await p.click('#areaBody [data-table] .num:text-is("3")'); await p.waitForSelector("#orderView:not(.hidden)"); await feriaCliente(p);
    const cat = await S(() => { const d = MENU.dishes.find((x) => x.id === 32); return (MENU.cats.find((c) => c.id === d.category_id) || {}).name; });
    await p.click('#cats button:has-text("' + cat + '")'); await p.waitForTimeout(200);
    await p.click('#dishes [data-dish="32"]'); await p.waitForSelector("#dishDlg[open]");
    ok(await p.locator('#dishOptions [data-o="Fresa"].agotado[disabled]').count() === 1 && /agotado/.test(await txt('#dishOptions [data-o="Fresa"]')) &&
      await p.locator('#dishOptions [data-o="Mora"]:not([disabled])').count() === 1, "al anotar Milk Tea, Fresa sale tachada («agotado») y Mora se puede elegir");
    await p.click('#dishOptions [data-o="Mora"]'); await p.waitForTimeout(100);
    ok(await p.locator('#dishOptions [data-o="Mora"].on').count() === 1, "Mora se elige normal");
    await p.keyboard.press("Escape").catch(() => {});

    // ---------------------------------------------------------------- La carta
    const m = JSON.parse(menu); m.dishes.forEach((d) => { if (d.id === 32) d.options_out = ["Fresa", "Taro"]; });
    const c = await (await b.newContext({ viewport: { width: 400, height: 820 } })).newPage();
    c.on("pageerror", (e) => err.push(e.message)); c.on("dialog", (d) => d.accept());
    await c.route("**/config.js", (r) => r.fulfill({ contentType: "application/javascript", body:
      'window.MENU_CONFIG={SUPABASE_URL:"https://krjryvtnzgwwhanmbdrn.supabase.co",SUPABASE_ANON_KEY:"anon",RESTAURANT_NAME:"Ichiraku Ramen",TAGLINE:"Ramen",PRICE_PREFIX:"Ref",CURRENCY:"USD",LOCALE:"es-VE",SERVICE_PERCENT:10,ORDER_ACTIONS:false};' }));
    await c.route("https://krjryvtnzgwwhanmbdrn.supabase.co/**", (r) => {
      const u = r.request().url();
      if (u.includes("/rpc/menu_tasa")) return r.fulfill({ contentType: "application/json", body: JSON.stringify({ rate: 100, date: new Date().toLocaleDateString("en-CA", { timeZone: "America/Caracas" }) }) });
      if (u.includes("/rpc/menu_promos")) return r.fulfill({ contentType: "application/json", body: "[]" });
      return r.fulfill({ contentType: "application/json", body: JSON.stringify(u.includes("/categories") ? m.categories : m.dishes) });
    });
    await c.goto("http://localhost:8977/index.html"); await c.waitForSelector("#menu article");
    const chips = await c.$$eval('#menu .dish[data-id="32"] .chip', (l) => l.map((x) => (x.classList.contains("off") ? "-" : "") + x.textContent));
    ok(chips.includes("-Fresa (agotado)") && chips.includes("-Taro (agotado)") && chips.includes("Mora"), "en la carta, Fresa y Taro salen tachados en la tarjeta de Milk Tea (" + chips.join(" | ") + ")");
    await c.click('#menu .dish[data-id="32"] [data-add]'); await c.waitForTimeout(400);
    ok(await c.locator('#dsBody input[name="o"][value="Fresa"]:disabled').count() === 1 && await c.locator('#dsBody input[name="o"][value="Mora"]:not(:disabled)').count() === 1,
      "en la ficha, Fresa no se puede elegir y Mora sí");
    ok(/agotado/.test(await c.locator('#dsBody input[name="o"][value="Taro"] + span').textContent()), "y dice «agotado»");
    ok(!err.length, "sin errores en la página" + (err.length ? ": " + err.join(" | ") : ""));
  } catch (e) { fallos++; console.log("FALLÓ: " + e.message.split("\n")[0]); }
  await b.close(); srv.close();
  console.log(fallos ? fallos + " fallaron" : "TODO BIEN");
  process.exit(fallos ? 1 : 0);
})();
