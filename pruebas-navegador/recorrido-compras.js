// Recorre en el navegador las compras con la foto de la factura (Gestión › Cocina › Inventario), con un Supabase falso:
// foto → la IA la lee → revisar (vista previa con el precio que sube y los platos que pierden margen) → confirmar; y la compra a
// mano, descartar y anular. Uso: node pruebas-navegador/recorrido-compras.js   (necesita Playwright y Chromium)
// CAPTURAS=carpeta guarda capturas para la aprobación de Edgar.
"use strict";
const fs = require("fs");
const path = require("path");
const http = require("http");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const CAP = process.env.CAPTURAS || "";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp" };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
});
let fallos = 0;
function ok(cond, msg) { if (cond) console.log("ok: " + msg); else { fallos++; console.log("FALLÓ: " + msg); } }

// Lo que añade esta prueba al Supabase falso de Gestión: subir la foto, la función «factura» y las compras (como la base)
const EXTRA = String.raw`
(function () {
  var G = window.__G, c = window.supabase.createClient();
  G.tables.suppliers = [{ id: 1, name: "Distribuidora Oriente", rif: "J123456789" }];
  G.tables.ingredients.push({ id: 7, name: "Pechuga de pollo", buy_unit: "kg", buy_qty: 1, buy_price: 4.4, waste_pct: 0, stock_qty: 2.1, min_qty: 5 },
                           { id: 8, name: "Huevos", buy_unit: "unidad", buy_qty: 30, buy_price: 5.1, waste_pct: 0, stock_qty: 24, min_qty: 30 });
  var C = G.compras = [], sig = 40;
  var sf = c.storage.from;
  c.storage.from = function (b) { var o = sf(b); o.upload = function (p, blob, op) { G.calls.push({ upload: b, path: p, type: op && op.contentType, size: blob.size }); return Promise.resolve({ data: { path: p }, error: null }); }; return o; };
  c.functions = { invoke: function (n, o) {
    G.calls.push({ fn: n, body: o.body });
    if (window.__IA_FALLA) return Promise.resolve({ data: null, error: { message: "Edge Function returned a non-2xx status code", context: { json: function () { return Promise.resolve({ error: "La foto no parece una factura de compra", dudas: "Es la foto de un plato" }); } } } });
    var id = ++sig;
    C.push({ id: id, estado: "borrador", supplier_id: 1, proveedor: "Distribuidora Oriente", rif: "J123456789", numero: "004512", fecha: "2026-12-05", moneda: "Bs", tasa: 380, tasa_fuente: "bcv",
             foto: o.body.foto, descuento: 0, igtf: 0, subtotal: 39444, iva: 5926.4, total: 45370.4, notas: "", dudas: "La línea del fideo se lee mal.",
             lineas: [{ texto: "PECHUGA DE POLLO KG", cantidad: 10, unidad: "KG", precio: 1580, iva_pct: 16, total: 15800, ingredient_id: 7, factor: 1, omitir: false, sugerido: { por: "ia" } },
                      { texto: "HUEVOS CART 30", cantidad: 2, unidad: "CART", precio: 2052, iva_pct: 16, total: 4104, ingredient_id: 8, factor: 30, omitir: false, sugerido: { por: "alias" } },
                      { texto: "FIDEO TIPO RAMEN 500G", cantidad: 8, unidad: "PAQ", precio: 1045, iva_pct: 16, total: 8360, ingredient_id: null, factor: null, omitir: false, sugerido: { revisar: true } },
                      { texto: "FLETE", cantidad: 1, unidad: "", precio: 380, iva_pct: 0, total: 380, ingredient_id: null, factor: null, omitir: false, sugerido: { revisar: true } }] });
    return Promise.resolve({ data: { id: id, lineas: 4, dudas: "", modelo: "claude-sonnet-5-5", respaldo: false }, error: null });
  } };
  function ver(id) { return C.find(function (x) { return x.id === id; }); }
  function ing(id) { return G.tables.ingredients.find(function (i) { return i.id === id; }); }
  window.__RPC = {
    gestion_compras: function (a) { G.calls.push({ rpc: "gestion_compras", args: a });
      return C.map(function (x) { return { id: x.id, estado: x.estado, proveedor: x.proveedor, numero: x.numero, fecha: x.fecha, moneda: x.moneda, total: x.total, total_ref: x.total_ref == null ? null : x.total_ref, lineas: x.lineas.length, foto: x.foto }; }).reverse(); },
    inv_compra_leida: function (a) { G.calls.push({ rpc: "inv_compra_leida", args: a }); var id = ++sig;
      C.push({ id: id, estado: "borrador", supplier_id: null, proveedor: "", rif: "", numero: "", fecha: null, moneda: "Bs", tasa: 390, tasa_fuente: "bcv", foto: a.p_foto, descuento: 0, igtf: 0, lineas: [], notas: "" }); return id; },
    inv_compra_ver: function (a) { G.calls.push({ rpc: "inv_compra_ver", args: a }); var x = ver(a.p_id);
      return Object.assign({}, x, { tasa_bcv: 380, proveedor_ficha: x.supplier_id ? { id: 1, nombre: "Distribuidora Oriente", rif: "J123456789" } : null,
        lineas: x.lineas.map(function (l) { var g = ing(l.ingredient_id); return Object.assign({}, l, { insumo: g ? { id: g.id, nombre: g.name, unidad: g.buy_unit, paquete: g.buy_qty, precio: g.buy_price } : null }); }) }); },
    inv_compra_confirmar: function (a) {
      G.calls.push({ rpc: "inv_compra_confirmar", args: a });
      var x = ver(a.p_id), d = a.p_datos, div = d.moneda === "Bs" ? d.tasa : 1, tot = 0;
      d.lineas.forEach(function (l) { if (!l.omitir && !l.ingredient_id) throw new Error("La línea «" + l.texto + "» no tiene insumo: elige uno o márcala «no es inventario»"); });
      var ls = d.lineas.map(function (l, i) {
        var cref = Math.round(l.total * (1 + l.iva_pct / 100) / div * 100) / 100; tot += cref;
        if (l.omitir) return { n: i + 1, texto: l.texto, omitir: true, costo_ref: cref };
        var g = ing(l.ingredient_id), qs = l.cantidad * l.factor, cu = cref / qs, pk = Math.round(cu * g.buy_qty * 100) / 100, old = g.buy_price / g.buy_qty, chg = Math.round((cu - old) / old * 10000) / 100;
        return { n: i + 1, texto: l.texto, omitir: false, ingredient_id: g.id, insumo: g.name, unidad: g.buy_unit, qty_stock: qs, costo_ref: cref, paquete: g.buy_qty, precio_antes: g.buy_price, precio_nuevo: pk,
                 cambio_pct: chg, pide_aprobacion: Math.abs(chg) > 5, stock_despues: g.stock_qty + qs,
                 platos: Math.abs(chg) > 5 ? [{ plato: "Pollo Saiyan", tamano: "Gr", margen_antes: 64, margen_despues: 61.2 }, { plato: "Ramen de pollo", tamano: "", margen_antes: 70.1, margen_despues: 68.4 }] : null };
      });
      if (a.p_probar) return { probar: true, id: x.id, proveedor: d.proveedor, proveedor_nuevo: false, moneda: d.moneda, tasa: d.tasa, total: 45370.4, total_ref: Math.round(tot * 100) / 100, igtf_ref: 0, limite_pct: 5, lineas: ls, avisos: [] };
      x.estado = "confirmada"; x.total_ref = Math.round(tot * 100) / 100; x.lineas = ls.map(function (l, i) { return Object.assign({}, d.lineas[i], { qty_stock: l.qty_stock, costo_ref: l.costo_ref, cambio_pct: l.cambio_pct }); });
      return { id: x.id, estado: "confirmada", total_ref: x.total_ref, igtf_ref: 0, lineas: ls.length, precios: { aplicados: 1, pendientes: 0, aprobados: 1 }, avisos: [] };
    },
    inv_compra_descartar: function (a) { G.calls.push({ rpc: "inv_compra_descartar", args: a }); var i = C.findIndex(function (x) { return x.id === a.p_id; }); C.splice(i, 1); },
    inv_compra_anular: function (a) { G.calls.push({ rpc: "inv_compra_anular", args: a }); ver(a.p_id).estado = "anulada"; return { id: a.p_id, estado: "anulada", lineas: 3 }; }
  };
})();`;

async function abrir(browser, viewport) {
  const page = await (await browser.newContext({ viewport, deviceScaleFactor: CAP ? 2 : 1, locale: "es-VE", timezoneId: "America/Caracas" })).newPage();
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
  await page.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "gestion-falso.js"), "utf8") + EXTRA }));
  await page.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
  await page.goto("http://localhost:8799/gestion.html");
  await page.waitForSelector("#app:not(.hidden)", { timeout: 8000 });
  await page.click('#secs [data-sec="cocina"]'); await page.click('#tabs [data-tab="inventario"]');
  await page.waitForSelector("#cmpList .empty, #cmpList table", { timeout: 5000 });
  return { page, errores };
}
const foto = async (page, nombre) => { if (CAP) await page.screenshot({ path: path.join(CAP, nombre + ".png"), fullPage: false }); };
// Una foto de prueba para el selector de archivos (cualquier imagen del sitio sirve: la página la pasa a JPG)
const PNG = fs.readFileSync(path.join(ROOT, "assets", "nex", "perfil-whatsapp.jpg"));

(async () => {
  await new Promise((r) => server.listen(8799, r));
  const browser = await chromium.launch();
  try {
    // ---- Computadora
    const { page, errores } = await abrir(browser, { width: 1280, height: 900 });
    ok(/Todavía no hay compras/.test(await page.textContent("#cmpList")), "sin compras: la tarjeta invita a tomar la foto de la factura");
    if (CAP) await page.locator("#cmpCard").screenshot({ path: path.join(CAP, "1-tarjeta-vacia.png") });

    // Foto → IA → revisar
    const [fc] = await Promise.all([page.waitForEvent("filechooser"), page.click("#cmpNueva")]);
    await fc.setFiles({ name: "factura.jpg", mimeType: "image/jpeg", buffer: PNG });
    await page.waitForSelector("#cmpDlg[open] #cmpLineas", { timeout: 8000 });
    const llamadas = await page.evaluate(() => window.__G.calls);
    const sub = llamadas.find((c) => c.upload), fn = llamadas.find((c) => c.fn);
    ok(sub && sub.upload === "facturas" && /^\d{4}-\d{2}\/[0-9a-f]{32}\.jpg$/.test(sub.path) && sub.type === "image/jpeg", "la foto se sube en JPG al bucket «facturas» con la ruta que acepta la base");
    ok(fn && fn.fn === "factura" && fn.body.foto === sub.path, "la función «factura» lee esa misma foto");
    ok(await page.locator("#cmpLineas .cmp-l").count() === 4 && await page.locator("#cmpLineas .cmp-l.falta").count() === 2, "4 líneas; las 2 sin insumo quedan punteadas para elegirlo");
    ok(/La línea del fideo se lee mal/.test(await page.textContent("#cmpBody")), "lo que la IA no leyó bien se muestra arriba");
    ok(await page.inputValue("#cmpProv") === "Distribuidora Oriente" && await page.inputValue("#cmpTasa") === "380", "cabecera: proveedor y tasa del BCV de ese día");
    ok(/BCV de ese día: 380,00/.test(await page.textContent("#cmpTasaBox")), "dice de dónde sale la tasa");
    await foto(page, "2-revisar-compu");

    // Revisar sin elegir insumo: error de la base, sin cerrar
    await page.click("#cmpRevisar");
    await page.waitForFunction(() => document.getElementById("cmpErr").textContent.length > 0);
    ok(/no tiene insumo/.test(await page.textContent("#cmpErr")), "sin insumo no deja revisar y dice por qué");
    // El fideo es «Harina de trigo» (en la prueba) con 0,5 kg por paquete; el flete no es inventario
    await page.selectOption('#cmpLineas [data-i="2"] select[data-k="insumo"]', "1");
    await page.fill('#cmpLineas [data-i="2"] input[data-k="factor"]', "0.5");
    ok(/= 4 kg al stock/.test(await page.textContent('#cmpLineas [data-i="2"]')), "al poner cuántos kg trae cada paquete, dice cuánto sube el stock");
    await page.selectOption('#cmpLineas [data-i="3"] select[data-k="insumo"]', "omitir");
    ok(!(await page.isVisible('#cmpLineas [data-i="3"] input[data-k="factor"]')), "una línea que no es inventario no pide factor");
    await page.click("#cmpRevisar");
    await page.waitForSelector("#cmpConfirmar", { timeout: 5000 });
    const prev = await page.textContent("#cmpPrev");
    ok(/Lo que pasará al confirmar/.test(prev) && /Sube 9,61 %/.test(prev) && /Pollo Saiyan Gr 64 % → 61,2 %/.test(prev), "vista previa: el pollo sube 9,61 % y dice qué platos pierden margen");
    ok(/\+10 kg al stock \(queda en 12,1 kg\)/.test(prev), "y cuánto sube el stock");
    ok(/a 380,00 Bs por \$/.test(prev), "el total en Bs y la tasa usada");
    await page.check('#cmpPrev input[data-aprobar="0"]');
    await foto(page, "3-vista-previa-compu");
    await page.locator("#cmpPrev").scrollIntoViewIfNeeded();
    if (CAP) await page.locator("#cmpDlg").screenshot({ path: path.join(CAP, "3b-vista-previa-ventana.png") });

    // Un cambio invalida la vista previa
    await page.fill('#cmpLineas [data-i="1"] input[data-k="cantidad"]', "3");
    ok(await page.isVisible("#cmpRevisar") && !(await page.isVisible("#cmpConfirmar")) && (await page.textContent("#cmpPrev")) === "", "si se cambia algo, hay que revisar de nuevo");
    await page.fill('#cmpLineas [data-i="1"] input[data-k="cantidad"]', "2");
    await page.click("#cmpRevisar"); await page.waitForSelector("#cmpConfirmar");
    await page.check('#cmpPrev input[data-aprobar="0"]');
    await page.click("#cmpConfirmar");
    await page.waitForFunction(() => !document.getElementById("cmpDlg").open, null, { timeout: 5000 });
    const conf = (await page.evaluate(() => window.__G.calls)).filter((c) => c.rpc === "inv_compra_confirmar");
    const fin = conf[conf.length - 1].args;
    ok(fin.p_probar === false && fin.p_datos.lineas[0].aprobar === true && fin.p_datos.lineas[2].ingredient_id === 1 && fin.p_datos.lineas[2].factor === 0.5 && fin.p_datos.lineas[3].omitir === true,
      "al confirmar manda lo revisado: el precio aprobado, el insumo elegido con su factor y el flete fuera del inventario");
    ok(fin.p_datos.supplier_id === 1 && fin.p_datos.tasa === 380 && fin.p_datos.tasa_fuente === "bcv", "con el proveedor y la tasa tal como estaban");
    await page.waitForSelector('#cmpList [data-cmp] .pill.ok', { timeout: 5000 });
    ok(/Confirmada/.test(await page.textContent("#cmpList")), "la compra queda «Confirmada» en la lista");
    await foto(page, "4-lista-compu");

    // Ver la confirmada y anularla
    await page.click("#cmpList [data-cmp]");
    await page.waitForSelector("#cmpDlg[open] #cmpAnular");
    ok(/Distribuidora Oriente · RIF J123456789 · factura 004512/.test(await page.textContent("#cmpBody")), "la compra confirmada se ve con su proveedor y factura");
    page.once("dialog", (d) => d.accept("era de otro local"));
    await page.click("#cmpAnular");
    await page.waitForFunction(() => !document.getElementById("cmpDlg").open, null, { timeout: 5000 });
    const anu = (await page.evaluate(() => window.__G.calls)).find((c) => c.rpc === "inv_compra_anular");
    ok(anu && anu.args.p_motivo === "era de otro local", "anular pide el motivo");

    // A mano, y descartar
    await page.click("#cmpManual");
    await page.waitForSelector("#cmpDlg[open] #cmpDescartar");
    ok(await page.locator("#cmpLineas .cmp-l").count() === 1 && await page.inputValue("#cmpTasa") === "390", "a mano: una línea vacía y la tasa del día");
    page.once("dialog", (d) => d.accept());
    await page.click("#cmpDescartar");
    await page.waitForFunction(() => !document.getElementById("cmpDlg").open, null, { timeout: 5000 });
    ok((await page.evaluate(() => window.__G.calls)).some((c) => c.rpc === "inv_compra_descartar"), "un borrador se descarta");

    // Si la IA dice que no es una factura: lo explica y deja cargarla a mano con esa foto
    await page.evaluate(() => { window.__IA_FALLA = true; });
    const [fc2] = await Promise.all([page.waitForEvent("filechooser"), page.click("#cmpNueva")]);
    await fc2.setFiles({ name: "plato.jpg", mimeType: "image/jpeg", buffer: PNG });
    await page.waitForSelector("#cmpConFoto", { timeout: 5000 });
    ok(/no parece una factura de compra \(Es la foto de un plato\)/.test(await page.textContent("#cmpEstado")), "si la IA no la puede leer, dice por qué");
    await page.click("#cmpConFoto");
    await page.waitForSelector("#cmpDlg[open]");
    const mano = (await page.evaluate(() => window.__G.calls)).filter((c) => c.rpc === "inv_compra_leida").pop();
    ok(mano && /^\d{4}-\d{2}\/[0-9a-f]{32}\.jpg$/.test(mano.args.p_foto), "y la carga a mano con la misma foto");
    ok(errores.length === 0, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));

    // ---- Teléfono: la revisión cabe sin desbordar
    const t = await abrir(browser, { width: 390, height: 844 });
    const [fc3] = await Promise.all([t.page.waitForEvent("filechooser"), t.page.click("#cmpNueva")]);
    await fc3.setFiles({ name: "factura.jpg", mimeType: "image/jpeg", buffer: PNG });
    await t.page.waitForSelector("#cmpDlg[open] #cmpLineas");
    const ancho = await t.page.evaluate(() => { const d = document.getElementById("cmpDlg"); return { sw: d.scrollWidth, cw: d.clientWidth }; });
    ok(ancho.sw <= ancho.cw + 1, "en el teléfono la ventana de la compra no se sale de lado (" + ancho.sw + " ≤ " + ancho.cw + ")");
    await foto(t.page, "5-revisar-telefono");
    await t.page.selectOption('#cmpLineas [data-i="2"] select[data-k="insumo"]', "1");
    await t.page.fill('#cmpLineas [data-i="2"] input[data-k="factor"]', "0.5");
    await t.page.selectOption('#cmpLineas [data-i="3"] select[data-k="insumo"]', "omitir");
    await t.page.click("#cmpRevisar"); await t.page.waitForSelector("#cmpConfirmar");
    await t.page.locator("#cmpPrev").scrollIntoViewIfNeeded();
    await foto(t.page, "6-vista-previa-telefono");
    ok(t.errores.length === 0, "teléfono: sin errores en la página");
  } catch (e) {
    fallos++; console.log("FALLÓ: " + (e && e.stack || e));
  } finally {
    await browser.close(); server.close();
  }
  if (fallos) { console.log(fallos + " FALLARON"); process.exit(1); }
  console.log("TODO EL RECORRIDO DE LAS COMPRAS CON FACTURA PASÓ");
})();
