// Arreglos de Gestión (revisión del 25/11) en un navegador real con el Supabase falso (gestion-falso.js): fechas de
// Caracas de noche, «Guardar» y «Eliminar» que no guardan dos veces, días de la caja solo para ver, faltas desde la
// fecha de ingreso, receta en un solo pedido, dos precios de tamaño seguidos con internet lento y la vista previa
// de la planilla con el número ya entendido. Y de la auditoría del 3/12 (P4 y P8): en Asistencia y Nómina las marcas
// cuentan por día de turno y el día que el local no abrió no es falta.
// Uso: node pruebas-navegador/arr-gestion.js   (necesita Playwright y Chromium; puerto 8923)
"use strict";
const fs = require("fs");
const path = require("path");
const http = require("http");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp" };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
});
const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
const falso = fs.readFileSync(path.join(__dirname, "gestion-falso.js"), "utf8");

let fallos = 0;
function ok(cond, msg) { if (cond) console.log("ok: " + msg); else { fallos++; console.log("FALLÓ: " + msg); } }

// extra: código que corre antes de la página (datos propios con window.__EXTRA, internet lento con window.__DELAY,
// respuestas o errores del servidor con window.__RPC). hora: reloj falso (hora de Caracas).
async function abrir(browser, extra, hora) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "America/Caracas", locale: "es-VE" });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  page.on("dialog", (d) => d.accept().catch(() => {}));
  if (hora) await page.clock.install({ time: new Date(hora) });
  await page.addInitScript(extra || "");
  await page.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript", body: "window.__MENU=" + menu + ";" + falso }));
  await page.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
  await page.goto("http://localhost:8923/gestion.html");
  await page.waitForSelector("#app:not(.hidden)", { timeout: 10000 });
  if (hora) await page.clock.runFor(1500); else await page.waitForTimeout(800);
  return { page, ctx, errores };
}
const tab = (page, t) => page.evaluate((t) => document.querySelector('#tabs [data-tab="' + t + '"]').click(), t);
const llamadas = (page, f) => page.evaluate(new Function("return window.__G.calls.filter(" + f + ")"));
// Cada caso corre aparte: si uno se cae, los demás se prueban igual
async function caso(browser, extra, hora, fn) {
  const v = await abrir(browser, extra, hora);
  try { await fn(v.page, v.errores); } catch (e) { fallos++; console.log("FALLÓ: " + String(e && e.message || e).split("\n")[0]); }
  finally { await v.ctx.close(); }
}

(async () => {
  await new Promise((r) => server.listen(8923, r));
  const browser = await chromium.launch();
  try {
    // ---- i9: de noche (30/11 9:30 p. m. en Caracas, que en UTC ya es el 1/12) las fechas que propone Gestión son las de Caracas
    {
      await caso(browser, "", "2026-11-30T21:30:00-04:00", async (page, errores) => {
        await tab(page, "gastos"); await page.click("#addExp");
        const gasto = await page.inputValue("#f_expense_date"); await page.click("#dlgCancel");
        await tab(page, "ventas"); await page.click("#addSale");
        const dia = await page.inputValue("#f_sale_date"); await page.click("#dlgCancel");
        await tab(page, "clientes"); await page.click("#addCli");
        const cli = await page.inputValue("#f_registered_at"); await page.click("#dlgCancel");
        ok(gasto === "2026-11-30" && dia === "2026-11-30" && cli === "2026-11-30",
          "a las 9:30 p. m. del 30/11 «+ Gasto», «+ Día» y «+ Cliente» proponen el 30/11, no mañana (" + [gasto, dia, cli].join(", ") + ")");
        ok(await page.inputValue("#expMonth") === "2026-11" && await page.inputValue("#attHalf") === "2", "el mes y la quincena que muestra son los de Caracas");
        ok(!errores.length, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
      });
    }

    // ---- u6: con internet lento, dos toques en «Guardar» (o en «Eliminar») guardan una sola vez; si falla, se puede volver a guardar
    {
      const hoy = new Date(Date.now() - 4 * 3600e3).toISOString().slice(0, 10);
      const extra = "window.__DELAY = { payroll_adjustments: 1500, expenses: 1500 };" +
        "window.__EXTRA = function (G) { G.tables.employees = [{ id: 31, name: 'Mei', job_title: 'Maid', area_id: null, pay_quincena: 150, monthly_extra: 0, active: true, rol_juego: 'maid' }];" +
        " G.tables.expenses = [{ id: 7, concept: 'Gas Mei', amount: 30, kind: 'variable', expense_date: '" + hoy + "', area_id: null, notes: '' }]; };";
      await caso(browser, extra, null, async (page, errores) => {
        await page.waitForTimeout(2500);   // la carga inicial también espera a los gastos (internet lento)
        const btn = page.locator('#dlgForm button[type="submit"]');
        await page.click('#secs [data-sec="equipo"]'); await tab(page, "nomina"); await page.waitForTimeout(300);
        await page.click("#addAdj"); await page.waitForSelector("#dlg[open]");
        await page.selectOption("#f_kind", "bono"); await page.fill("#f_amount", "20"); await page.fill("#f_reason", "Bono de alimentación");
        await btn.click(); await page.waitForTimeout(200);
        const apagado = await btn.isDisabled();
        await btn.click({ force: true, timeout: 1000 }).catch(() => {});
        await page.press("#f_reason", "Enter").catch(() => {});
        await page.waitForTimeout(2500);
        const adj = (await llamadas(page, 'function (c) { return c.table === "payroll_adjustments" && c.op === "insert"; }')).length;
        ok(apagado && adj === 1, "mientras guarda, «Guardar» queda apagado: dos toques (y Enter) en un bono guardan uno solo (" + adj + ")");
        await page.click('#secs [data-sec="dinero"]'); await tab(page, "gastos"); await page.waitForTimeout(300);
        await page.click("#addExp"); await page.waitForSelector("#dlg[open]");
        await page.fill("#f_concept", "Hielo Mei"); await page.fill("#f_amount", "15");
        await btn.click(); await page.waitForTimeout(200); await btn.click({ force: true, timeout: 1000 }).catch(() => {});
        await page.waitForTimeout(2500);
        const gas = (await llamadas(page, 'function (c) { return c.table === "expenses" && c.op === "insert"; }')).length;
        ok(gas === 1 && !(await page.isVisible("#dlg[open]")), "un gasto con dos toques se guarda una vez y la ventana se cierra (" + gas + ")");
        await page.click('#expVar [data-exp="7"]'); await page.waitForSelector("#dlg[open]");
        ok(!(await btn.isDisabled()), "el siguiente formulario abre con «Guardar» encendido");
        await page.click("#dlgDelete"); await page.waitForTimeout(200);
        const delApagado = await page.isDisabled("#dlgDelete");
        await page.click("#dlgDelete", { force: true, timeout: 1000 }).catch(() => {});
        await page.waitForTimeout(2500);
        const del = (await llamadas(page, 'function (c) { return c.table === "expenses" && c.op === "delete"; }')).length;
        ok(delApagado && del === 1, "«Eliminar» también se apaga mientras borra: dos toques borran una vez (" + del + ")");
        // si el servidor falla, el error se ve y «Guardar» vuelve a encenderse
        await page.evaluate(() => { window.__RPC = { upsert_daily_sales: function () { throw new Error("Sin internet: no se guardó"); } }; });
        await tab(page, "ventas"); await page.click("#addSale"); await page.waitForSelector("#dlg[open]");
        await page.fill("#f_m_efectivo", "50"); await btn.click(); await page.waitForTimeout(600);
        ok(/Sin internet/.test(await page.textContent("#dlgErr")) && !(await btn.isDisabled()) && await page.isVisible("#dlg[open]"),
          "si no se pudo guardar, lo dice y «Guardar» queda encendido para intentar otra vez");
        await page.evaluate(() => { window.__RPC = {}; });
        await btn.click(); await page.waitForTimeout(600);
        ok((await llamadas(page, 'function (c) { return c.rpc === "upsert_daily_sales"; }')).length === 1 && !(await page.isVisible("#dlg[open]")), "y el segundo intento guarda");
        ok(!errores.length, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
      });
    }

    // ---- u13: un día que llenó la caja (con Yummy) se abre solo para ver; uno cargado a mano se sigue editando
    {
      const hoy = new Date(Date.now() - 4 * 3600e3).toISOString().slice(0, 10), otro = hoy.slice(0, 8) + (hoy.slice(8) === "01" ? "02" : "01");
      const extra = "window.__EXTRA = function (G) { G.tables.daily_sales = [" +
        "{ sale_date: '" + hoy + "', total: 100, service_amount: 10, tickets: 8, source: 'pos', notes: 'Sistema de ventas propio', by_method: { efectivo: 40, pago_movil: 45, yummy: 25 } }," +
        "{ sale_date: '" + otro + "', total: 50, service_amount: 5, tickets: 3, source: 'manual', notes: 'día sin caja', by_method: { efectivo: 50 } }]; G.tables.sales_items = []; };";
      await caso(browser, extra, null, async (page, errores) => {
        await tab(page, "ventas"); await page.waitForTimeout(300);
        await page.click('#salesDays tr[data-sale="' + hoy + '"]'); await page.waitForSelector("#dlg[open]");
        const ro = await page.evaluate(() => ({
          dis: [...document.querySelectorAll("#dlgFields input, #dlgFields select, #dlgFields textarea")].every((x) => x.disabled),
          cerrar: document.getElementById("dlgCancel").textContent, vista: document.getElementById("salePreview").textContent,
          yummy: document.getElementById("f_m_yummy") ? document.getElementById("f_m_yummy").value : null, txt: document.getElementById("dlgFields").textContent }));
        ro.guardar = await page.isVisible('#dlgForm button[type="submit"]'); ro.eliminar = await page.isVisible("#dlgDelete");
        ok(ro.dis && !ro.guardar && !ro.eliminar && ro.cerrar === "Cerrar", "un día de la caja se abre solo para ver: sin «Guardar» ni «Eliminar», con «Cerrar»");
        ok(/Ref 100,00/.test(ro.vista) && ro.yummy === "25" && /viene de la caja/.test(ro.txt), "muestra el total de la caja (Ref 100,00) y lo de Yummy, y dice que viene de la caja: " + ro.vista);
        await page.evaluate(() => document.getElementById("dlgForm").requestSubmit());
        await page.waitForTimeout(400);
        ok((await llamadas(page, 'function (c) { return c.rpc === "upsert_daily_sales"; }')).length === 0, "ni enviando el formulario se pisa el día de la caja");
        await page.click("#dlgCancel");
        await page.click('#salesDays tr[data-sale="' + otro + '"]'); await page.waitForSelector("#dlg[open]");
        ok(!(await page.isDisabled("#f_m_efectivo")) && await page.isVisible('#dlgForm button[type="submit"]') && await page.textContent("#dlgCancel") === "Cancelar",
          "un día cargado a mano se sigue editando");
        await page.fill("#f_notes", "llovió"); await page.click('#dlgForm button[type="submit"]'); await page.waitForTimeout(400);
        const up = (await llamadas(page, 'function (c) { return c.rpc === "upsert_daily_sales"; }')).map((c) => c.args);
        ok(up.length === 1 && up[0].p_date === otro && up[0].p_total === 50 && up[0].p_source === "manual", "y se guarda como siempre");
        ok(!errores.length, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
      });
    }

    // ---- i10: entra el 23/11 (lun–sáb 12:00–22:00) y marca puntual: en Asistencia no tiene faltas por los días de antes
    {
      const ev = [];
      for (let d = 23; d <= 28; d++) { ev.push({ id: 900 + d, employee_id: 41, event_time: `2026-11-${d}T11:58:00-04:00`, kind: "in" }); ev.push({ id: 950 + d, employee_id: 41, event_time: `2026-11-${d}T22:01:00-04:00`, kind: "out" }); }
      const sc = {}; for (let k = 1; k <= 6; k++) sc[k] = { in: "12:00", out: "22:00" };
      const extra = "window.__EXTRA = function (G) { G.tables.employees = [{ id: 41, name: 'Sol', job_title: 'Mesonera', area_id: null, pay_quincena: 150, monthly_extra: 0, active: true, rol_juego: 'maid'," +
        " start_date: '2026-11-23', device_user_id: '41', schedule: " + JSON.stringify(sc) + " }]; G.tables.attendance_events = " + JSON.stringify(ev) + "; };";
      await caso(browser, extra, "2026-11-29T20:00:00-04:00", async (page, errores) => {
        await tab(page, "asistencia"); await page.clock.runFor(500);
        const celdas = await page.$$eval('#attList tr[data-att="41"] td', (tds) => tds.map((t) => t.textContent.trim()));
        ok(celdas[2] === "0", "quien entró el 23/11 no tiene faltas por los días antes de su ingreso (faltas: " + celdas[2] + ")");
        await page.click('#attList tr[data-att="41"]'); await page.waitForSelector("#dlg[open]");
        const det = await page.textContent("#dlgFields");
        ok(/antes de su ingreso/.test(det) && !/falta/.test(det), "el detalle marca esos días «antes de su ingreso», no «falta»");
        ok(!errores.length, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
      });
    }

    // ---- i12: la receta se guarda en un solo pedido (recipe_save), sin borrar primero
    {
      await caso(browser, "", null, async (page, errores) => {
        await page.click('#secs [data-sec="carta"]'); await tab(page, "recetas"); await page.waitForTimeout(400);
        await page.click('#recList tr[data-dish] >> text=Gyozas'); await page.waitForSelector("#recDlg[open]");
        await page.fill("#recLines .line[data-i='0'] .li-qty", "90"); await page.dispatchEvent("#recLines .line[data-i='0'] .li-qty", "input");
        await page.click("#recSave"); await page.waitForTimeout(600);
        const rs = await llamadas(page, 'function (c) { return c.rpc === "recipe_save"; }');
        const directas = await llamadas(page, 'function (c) { return c.table === "recipe_items"; }');
        ok(rs.length === 1 && rs[0].args.p_variant === "" && rs[0].args.p_lines.length === 3 && rs[0].args.p_lines[0].qty === 90 && directas.length === 0,
          "«Guardar» de la receta es un solo pedido con las 3 líneas (si falla, la receta queda como estaba)");
        ok(!errores.length, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
      });
    }

    // ---- i13: dos precios de tamaño cambiados seguidos con internet lento: no vuelve el precio viejo
    {
      await caso(browser, "window.__DELAY = { dishes: 1500 };", null, async (page, errores) => {
        await page.click('#secs [data-sec="carta"]'); await tab(page, "platos"); await page.waitForTimeout(400);
        const row = page.locator('#plList .dish-row[data-pl="1"]');
        // como la dueña: escribe el precio del Peq, pasa al del Gr, lo escribe y sale (cada salida guarda)
        await row.locator('input.vprice[data-i="0"]').fill("11.5"); await row.locator('input.vprice[data-i="1"]').focus();
        await page.waitForTimeout(300);
        await row.locator('input.vprice[data-i="1"]').fill("15.5"); await row.locator('input.vprice[data-i="1"]').blur();
        await page.waitForTimeout(400);
        const enCamino = (await llamadas(page, 'function (c) { return c.table === "dishes" && c.op === "update"; }')).length;
        await page.waitForTimeout(3500);
        const env = (await llamadas(page, 'function (c) { return c.table === "dishes" && c.op === "update"; }')).map((c) => c.value);
        const ult = env[env.length - 1] || {};
        ok(env.length === 2 && JSON.stringify((ult.variants || []).map((v) => v.price)) === "[11.5,15.5]" && ult.price === 11.5,
          "Peq a 11,50 y Gr a 15,50 seguidos: el último guardado lleva los dos (" + env.map((p) => JSON.stringify((p.variants || []).map((v) => v.price))).join(" → ") + ")");
        ok(enCamino === 1, "el segundo guardado del mismo plato espera a que termine el primero");
        ok(!errores.length, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
      });
    }

    // ---- i1: la vista previa de la planilla muestra lo que se entendió («1.000» es mil)
    {
      const extra = "window.__RPC = { import_data: function (a) { return { dry: a.p_dry, nuevo: 2, actualiza: 0, error: 0, rows: [" +
        "{ n: 1, st: 'nuevo', msg: 'Harina Mei · 1.000 g a Ref 1,20' }, { n: 2, st: 'nuevo', msg: 'Sal Mei' }] }; } };";
      await caso(browser, extra, null, async (page, errores) => {
        await page.click('#secs [data-sec="ajustes"]'); await tab(page, "importar"); await page.waitForTimeout(300);
        await page.fill("#impText", "nombre;unidad;cantidad_compra;precio_ref\nHarina Mei;g;1.000;1,20\nSal Mei;kg;1;1\n");
        await page.click("#impCheck"); await page.waitForSelector("#impSum .pill");
        const prev = await page.textContent("#impPrev");
        ok(/1\.000 g a Ref 1,20/.test(prev), "la vista previa dice cómo se leyó cada fila (Harina Mei · 1.000 g a Ref 1,20)");
        ok((prev.match(/Sal Mei/g) || []).length === 1, "y no repite el nombre cuando no hay nada más que decir");
        ok(!errores.length, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
      });
    }

    // ================================================================ Auditoría del 30/11 (G1–G15). Hoy: martes 1/12, día de pago
    const PAGO = "2026-12-01T10:00:00-04:00";
    const quincena = (page, ym, half) => page.evaluate(([ym, half]) => {
      const m = document.getElementById("nomMonth"), h = document.getElementById("nomHalf");
      m.value = ym; m.dispatchEvent(new Event("change")); h.value = half; h.dispatchEvent(new Event("change"));
    }, [ym, half]);
    const quiero = (id) => !process.env.CASOS || process.env.CASOS.split(",").includes(id);
    // (desde la Parte 2 todos tienen su rol en el juego: datos-roles.sql se lo pone al publicar)
    const emp = (o) => Object.assign({ area_id: null, monthly_extra: 0, active: true, job_title: "Mesonera", rol_juego: "maid" }, o);

    // ---- G1 y G2: la quincena por los días trabajados; quien se fue sigue en su quincena con su «Pagar»
    if (quiero("G1")) {
      const extra = "window.__EXTRA = function (G) { G.tables.employees = " + JSON.stringify([
        emp({ id: 51, name: "Sol", pay_quincena: 150, start_date: "2026-11-23" }), emp({ id: 52, name: "Luz", pay_quincena: 150, active: false, end_date: "2026-11-25" }),
        emp({ id: 53, name: "Nami", pay_quincena: 150 })]) + "; G.tables.pos_tab_moves = []; };";
      await caso(browser, extra, PAGO, async (page, errores) => {
        await page.click('#secs [data-sec="equipo"]'); await tab(page, "nomina"); await quincena(page, "2026-11", "2"); await page.waitForTimeout(600);
        const fila = (n) => page.locator("#empList tr", { hasText: n }).first();
        const sol = await fila("Sol").textContent(), luz = await fila("Luz").textContent();
        ok(/Ref 80,00/.test(sol) && /entró el 23\/11: 8 de 15 días/.test(sol), "G1: quien entró el 23/11 cobra 8 de 15 días: Ref 80 (antes Ref 150) · " + sol.replace(/\s+/g, " ").slice(0, 120));
        ok(/Ref 100,00/.test(luz) && /salió el 25\/11: 10 de 15 días/.test(luz) && await fila("Luz").locator(".paychk").count() === 1,
          "G2: quien se fue el 25/11 sigue en su quincena con sus 10 días (Ref 100) y su «Pagar»");
        await fila("Luz").locator(".paychk").check(); await page.waitForTimeout(500);
        const pg = (await llamadas(page, 'function (c) { return c.rpc === "gestion_nomina_pagar"; }')).map((c) => c.args);
        ok(pg.length === 1 && pg[0].p_emp === 52 && pg[0].p_visto === 100 && String(pg[0].p_desde).slice(0, 10) === "2026-11-16", "G2: «Pagar» guarda su última quincena (Ref 100)");
        ok(/Falta por pagar: Ref 230,00/.test(await page.textContent("#nomCosto")), "G2: «Falta por pagar» cuenta a quien se fue (Sol 80 + Nami 150 = Ref 230 después de pagarle a Luz)");
        // Asistencia dice lo mismo para quien entró a mitad de quincena
        await tab(page, "asistencia"); await page.evaluate(() => { const m = document.getElementById("attMonth"), h = document.getElementById("attHalf");
          m.value = "2026-11"; h.value = "2"; h.dispatchEvent(new Event("change")); }); await page.waitForTimeout(500);
        ok(/Ref 80,00/.test(await page.locator("#attList tr", { hasText: "Sol" }).first().textContent()) && await page.locator("#attList tr", { hasText: "Luz" }).count() === 1,
          "G1: Asistencia da lo mismo (Ref 80) y también lista a quien se fue en esa quincena");
        // Al quitar «Activo» pide la fecha de salida y avisa la quincena sin pagar
        await tab(page, "nomina"); await page.waitForTimeout(300);
        await fila("Nami").locator("td").nth(1).click(); await page.waitForSelector("#dlg[open]");
        await page.uncheck("#f_active"); await page.dispatchEvent("#f_active", "input");
        ok(/sin pagar/.test(await page.textContent("#dlgFields")), "G2: al quitar «Activo» avisa que tiene la quincena sin pagar");
        await page.click('#dlgForm button[type="submit"]'); await page.waitForTimeout(300);
        ok(/fecha de salida/.test(await page.textContent("#dlgErr")), "G2: y pide la fecha de salida");
        await page.fill("#f_end_date", "2026-11-28"); await page.click('#dlgForm button[type="submit"]'); await page.waitForTimeout(500);
        ok((await llamadas(page, 'function (c) { return c.table === "employees" && c.op === "update"; }')).some((c) => c.value.end_date === "2026-11-28" && c.value.active === false),
          "G2: guarda la fecha de salida con la ficha");
        ok(!errores.length, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
      });
    }

    // ---- G3: lo que un adelanto no alcanza a restar vuelve a la cuenta (antes «descuentos de más» y se perdía)
    if (quiero("G3")) {
      const extra = "window.__EXTRA = function (G) { G.tables.employees = " + JSON.stringify([emp({ id: 61, name: "Kai", job_title: "Mesonero", pay_quincena: 150 })]) +
        "; G.tables.pos_tab_moves = []; G.tables.payroll_adjustments = [{ id: 1, employee_id: 61, period: '2026-11-16', kind: 'descuento', days: 0, amount_ref: 200, reason: 'Adelanto', source: 'manual', created_at: '2026-11-20T15:00:00Z' }]; };";
      await caso(browser, extra, PAGO, async (page, errores) => {
        await page.click('#secs [data-sec="equipo"]'); await tab(page, "nomina"); await quincena(page, "2026-11", "2"); await page.waitForTimeout(600);
        const kai = await page.locator("#empList tr", { hasText: "Kai" }).first().textContent();
        ok(/Ref 0,00/.test(kai) && /no alcanzan Ref 50,00: vuelven a su cuenta/.test(kai), "G3: un adelanto de Ref 200 en una quincena de Ref 150 avisa que los Ref 50 vuelven a su cuenta · " + kai.replace(/\s+/g, " ").slice(0, 140));
        ok(!errores.length, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
      });
    }

    // ---- G4: Nómina trae las faltas, tardanzas y extras de Asistencia para aceptar, y «+ Extra o bono»
    if (quiero("G4")) {
      const sc = {}; for (let k = 1; k <= 6; k++) sc[k] = { in: "12:00", out: "22:00" };
      const ev = []; let n = 1;
      // faltó el martes 24 (el local abrió: se abrió la caja); el 25 llegó 12:30; el 26 se quedó hasta las 23:00
      for (const d of [16, 17, 18, 19, 20, 21, 23, 25, 26, 27, 28, 30]) {
        const dd = String(d).padStart(2, "0");
        ev.push({ id: n++, employee_id: 71, event_time: `2026-11-${dd}T${d === 25 ? "12:30" : "11:58"}:00-04:00`, kind: "in" });
        ev.push({ id: n++, employee_id: 71, event_time: `2026-11-${dd}T${d === 26 ? "23:00" : "22:01"}:00-04:00`, kind: "out" });
      }
      const extra = "window.__EXTRA = function (G) { G.tables.employees = " + JSON.stringify([emp({ id: 71, name: "Mei", job_title: "Maid", pay_quincena: 150, monthly_extra: 40,
        device_user_id: "71", schedule: sc })]) + "; G.tables.attendance_events = " + JSON.stringify(ev) + "; G.tables.pos_tab_moves = [];" +
        " G.tables.pos_sessions = [{ id: 1, opened_at: '2026-11-24T11:00:00-04:00' }]; };";
      await caso(browser, extra, PAGO, async (page, errores) => {
        await page.click('#secs [data-sec="equipo"]'); await tab(page, "nomina"); await quincena(page, "2026-11", "2"); await page.waitForTimeout(800);
        const fila = () => page.locator("#empList tr", { hasText: "Mei" }).first();
        ok(/Asistencia/.test(await fila().textContent()), "G4: la fila avisa que Asistencia tiene algo que proponer");
        await fila().locator(".adjcol [data-adj]").click(); await page.waitForSelector("#dlg[open]");
        const prop = (await page.textContent("#dlgFields")).replace(/\s+/g, " ");
        ok(/1 día de falta \(mar 24\/11\)[^R]*−Ref 11,54/.test(prop) && /tarde[^R]*30 min[^R]*−Ref 0,58/.test(prop) && /extra[^R]*1 h 00 min[^R]*\+Ref 1,73/.test(prop),
          "G4: propone la falta del 24/11 (Ref 11,54, como Asistencia), 30 min tarde (Ref 0,58) y 1 h extra a 1,5× (Ref 1,73) · " + prop.slice(0, 200));
        ok(/Bono de la ficha[^R]*\+Ref 20,00/.test(prop), "G4: y el bono de la ficha de la quincena (Ref 20 de Ref 40 al mes)");
        await page.click("#dlgFields [data-aceptar='todo']"); await page.waitForTimeout(600);
        const adj = await page.evaluate(() => window.__G.tables.payroll_adjustments.map((a) => a.kind + ":" + a.amount_ref + ":" + a.source).sort().join(","));
        ok(adj === "extra:1.73:asistencia,falta:11.54:asistencia,tarde:0.58:asistencia", "G4: «Aceptar todo» anota la falta, la tardanza y las horas extra (" + adj + ")");
        ok(/Ref 139,61/.test(await fila().textContent()), "G4: A pagar = 150 − 11,54 − 0,58 + 1,73 = Ref 139,61");
        await page.click("#dlgFields [data-addadj='bono']"); await page.waitForSelector("#f_amount");
        await page.fill("#f_amount", "20"); await page.fill("#f_reason", "Bono de alimentación"); await page.click('#dlgForm button[type="submit"]'); await page.waitForTimeout(600);
        ok(/Ref 159,61/.test(await fila().textContent()), "G4: «+ Extra o bono» suma (Ref 159,61)");
        await page.click("#dlgCancel").catch(() => {});
        await tab(page, "asistencia"); await page.evaluate(() => { const m = document.getElementById("attMonth"), h = document.getElementById("attHalf");
          m.value = "2026-11"; h.value = "2"; h.dispatchEvent(new Event("change")); }); await page.waitForTimeout(500);
        ok(/Ref 139,61/.test(await page.locator("#attList tr", { hasText: "Mei" }).first().textContent()) && /referencia/.test(await page.textContent('[data-panel="asistencia"]')),
          "G4: Asistencia da la misma cifra (Ref 139,61) y dice que es una referencia: lo que se paga se decide en Nómina");
        ok(!errores.length, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
      });
    }

    // ---- Auditoría 3/12 (P4 y P8): las marcas cuentan por día de turno (lo de antes de las 6 a. m. es del día anterior) y
    // el día que el local no abrió (nadie marcó ni se abrió la caja) no es falta ni descuento, en Asistencia y en Nómina
    if (quiero("P4")) {
      const sc = {}; for (let k = 1; k <= 7; k++) sc[k] = { in: "12:00", out: "23:00" };
      const ev = []; let n = 1;
      // Kai: el martes 17 se fue a las 00:30; el 18 faltó (Mei sí marcó); el 24 nadie marcó ni se abrió la caja; el 26 faltó
      // y se abrió la caja aunque nadie marcó
      for (let d = 16; d <= 30; d++) {
        if (d === 18 || d === 24 || d === 26) continue;
        const dd = String(d).padStart(2, "0");
        ev.push({ id: n++, employee_id: 131, event_time: `2026-11-${dd}T11:58:00-04:00`, kind: "in" });
        ev.push({ id: n++, employee_id: 131, event_time: d === 17 ? "2026-11-18T00:30:00-04:00" : `2026-11-${dd}T22:01:00-04:00`, kind: "out" });
      }
      ev.push({ id: n++, employee_id: 132, event_time: "2026-11-18T11:50:00-04:00", kind: "in" });
      const extra = "window.__EXTRA = function (G) { G.tables.employees = " + JSON.stringify([emp({ id: 131, name: "Kai", job_title: "Maid", pay_quincena: 150, device_user_id: "131", schedule: sc }),
        emp({ id: 132, name: "Mei", pay_quincena: 150, device_user_id: "132" })]) + "; G.tables.attendance_events = " + JSON.stringify(ev) +
        "; G.tables.pos_sessions = [{ id: 1, opened_at: '2026-11-26T11:00:00-04:00' }]; G.tables.pos_tab_moves = []; };";
      await caso(browser, extra, PAGO, async (page, errores) => {
        await page.click('#secs [data-sec="equipo"]'); await tab(page, "asistencia");
        await page.evaluate(() => { const m = document.getElementById("attMonth"), h = document.getElementById("attHalf");
          m.value = "2026-11"; h.value = "2"; h.dispatchEvent(new Event("change")); }); await page.waitForTimeout(600);
        await page.click('#attList tr[data-att="131"]'); await page.waitForSelector("#dlg[open]");
        const dia = await page.$$eval("#dlgFields tbody tr", (trs) => Object.fromEntries(trs.map((tr) => {
          const td = tr.querySelectorAll("td"); return [td[0].textContent.trim(), { marcas: td[2].textContent.trim(), estado: td[3].textContent.trim(), ajuste: td[4].textContent.trim() }]; })));
        ok(/^11:58 · 00:30 \(madrugada\)$/.test(dia["17/11"].marcas) && /a tiempo/.test(dia["17/11"].estado) && /\+1 h 30 min/.test(dia["17/11"].estado)
          && dia["18/11"].marcas === "—" && dia["18/11"].estado === "falta",
          "P4: la salida de las 00:30 es del turno del 17 (a tiempo, 1 h 30 min extra) y el 18, sin marcas, es falta (antes el 17 y el 18 salían «sin salida»): "
          + JSON.stringify([dia["17/11"], dia["18/11"]]));
        ok(dia["24/11"].estado === "el local no abrió" && dia["24/11"].ajuste === "" && dia["26/11"].estado === "falta" && /Ref 9,89/.test(dia["26/11"].ajuste),
          "P8: el 24 (nadie marcó ni se abrió la caja) dice «el local no abrió» y no descuenta; el 26 se abrió la caja: es falta (Ref 9,89)");
        await page.click("#dlgCancel");
        await tab(page, "nomina"); await quincena(page, "2026-11", "2"); await page.waitForTimeout(800);
        await page.locator("#empList tr", { hasText: "Kai" }).first().locator(".adjcol [data-adj]").click(); await page.waitForSelector("#dlg[open]");
        const prop = (await page.textContent("#dlgFields")).replace(/\s+/g, " ");
        ok(/2 días de falta \(mié 18\/11, jue 26\/11\)[^R]*−Ref 19,78/.test(prop) && !/24\/11/.test(prop) && /Horas extra: 1 h 30 min[^R]*\+Ref 2,02/.test(prop),
          "P4 y P8: Nómina propone las faltas del 18 y el 26 (no la del 24, que el local no abrió; antes «mar 24/11, jue 26/11») y la hora y media extra del 17 · " + prop.slice(0, 220));
        ok(!errores.length, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
      });
    }

    // ---- G5, G7 y G8: el mes en curso no se liquida; «+ Persona»; quien se fue queda marcado
    if (quiero("G5")) {
      const lineas = (st) => [{ id: 1, kind: "gasto", label: "Alcaldía", pct: 20 }, { id: 2, kind: "persona", employee_id: 81, label: "Kai", alias: "Kai", active: false, salio: "2026-11-25", pct: 10, debt_now: 0 },
                              { id: 3, kind: "persona", employee_id: 82, label: "Nami", alias: "Nami", active: true, pct: 10, debt_now: 0 }];
      const extra = "window.__EXTRA = function (G) { G.tables.employees = " + JSON.stringify([emp({ id: 81, name: "Kai", pay_quincena: 150, active: false, end_date: "2026-11-25" }),
        emp({ id: 82, name: "Nami", pay_quincena: 150 }), emp({ id: 83, name: "Sol", pay_quincena: 150, start_date: "2026-11-28" })]) + "; };" +
        "window.__RPC = { svc_month: function (a) { return { month: a.p_month, info: { status: 'borrador', rate: 100, max_from_bonus: 40 }, service_pos: 500, tips_pos: 0, service_hist: 0," +
        " lines: " + JSON.stringify(lineas()) + ", employees: [{ id: 81, name: 'Kai', active: false }, { id: 82, name: 'Nami', active: true }, { id: 83, name: 'Sol', active: true }] }; } };";
      await caso(browser, extra, PAGO, async (page, errores) => {
        await page.click('#secs [data-sec="equipo"]'); await tab(page, "servicio"); await page.waitForTimeout(400);
        await page.evaluate(() => { const m = document.getElementById("svcMonth"); m.value = "2026-12"; m.dispatchEvent(new Event("change")); }); await page.waitForTimeout(500);
        ok(!(await page.isVisible("#svcClose")) && /cuando termine el mes/.test(await page.textContent("#svcActions")), "G5: diciembre (en curso) no se puede liquidar: dice que se liquida cuando termine");
        await page.evaluate(() => { const m = document.getElementById("svcMonth"); m.value = "2026-11"; m.dispatchEvent(new Event("change")); }); await page.waitForTimeout(500);
        ok(await page.isVisible("#svcClose"), "noviembre (ya terminó) sí se liquida");
        const kai = await page.locator("#svcPersonas tr", { hasText: "Kai" }).first().textContent();
        ok(/salió el 25\/11/.test(kai), "G8: quien se fue después de abrir el mes queda marcado (salió el 25/11)");
        ok(await page.isVisible("#svcAddPersona"), "G8: hay «+ Persona»");
        await page.click("#svcAddPersona"); await page.waitForSelector("#dlg[open]");
        await page.selectOption("#f_employee_id", "83"); await page.click('#dlgForm button[type="submit"]'); await page.waitForTimeout(300);
        ok(/Sol/.test(await page.textContent("#svcPersonas")), "G8: «+ Persona» agrega a quien faltaba (Sol) con 0 %");
        ok(!errores.length, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
      });
    }

    // ---- G6 y G14: en Cuentas se anula un movimiento con su motivo, el ajuste resta y daños y adelantos van ahí
    if (quiero("G6")) {
      const extra = "window.__EXTRA = function (G) { G.tables.employees = " + JSON.stringify([emp({ id: 91, name: "Luz", pay_quincena: 150 })]) +
        "; G.tables.pos_tab_moves = [{ id: 1, employee_id: 91, kind: 'consumo', amount_ref: 60, note: 'Almuerzos', created_by: 'caja', created_at: '2026-11-28T18:00:00Z' }," +
        " { id: 2, employee_id: 91, kind: 'descuento_nomina', amount_ref: -50, note: 'Era 5', period: '2026-12-01', created_by: 'dueno', created_at: '2026-12-01T13:00:00Z' }]; };";
      await caso(browser, extra, PAGO, async (page, errores) => {
        page.removeAllListeners("dialog");
        page.on("dialog", (d) => (d.type() === "prompt" ? d.accept("Se anotó Ref 50 en vez de Ref 5") : d.accept()).catch(() => {}));
        await page.click('#secs [data-sec="equipo"]'); await tab(page, "nomina"); await page.waitForTimeout(500);
        await page.locator("#empList tr", { hasText: "Luz" }).first().locator(".adjcol [data-adj]").click(); await page.waitForSelector("#dlg[open]");
        ok(/Equipo › Cuentas/.test(await page.textContent("#dlgFields")) && !/Dinero › Servicio/.test(await page.textContent("#dlgFields")), "G6: Nómina dice que se cambia en Equipo › Cuentas (antes «Dinero › Servicio»)");
        await page.click("#dlgCancel");
        await page.click("#addAdj"); await page.waitForSelector("#dlg[open]");
        const kinds = await page.$$eval("#f_kind option", (o) => o.map((x) => x.textContent).join(" | "));
        ok(!/[Dd]escuento|[Aa]delanto/.test(kinds) && /su cuenta/.test(await page.textContent("#dlgFields")), "G14: Nómina ya no anota adelantos ni daños: manda a su cuenta (" + kinds + ")");
        await page.click("#dlgCancel");
        await tab(page, "cuentas"); await page.waitForTimeout(300);
        await page.click('#svcTabs [data-tabver="91"]'); await page.waitForSelector("#dlg[open]");
        await page.click('#dlgFields [data-anular="2"]'); await page.waitForTimeout(500);
        const an = (await llamadas(page, 'function (c) { return c.rpc === "svc_tab_anular"; }')).map((c) => c.args);
        ok(an.length === 1 && an[0].p_move === 2 && an[0].p_reason === "Se anotó Ref 50 en vez de Ref 5", "G6: «Anular» pide el motivo y anula el movimiento");
        await page.click("#dlgCancel").catch(() => {});
        await page.click('#svcTabs [data-tabmove="91"]'); await page.waitForSelector("#dlg[open]");
        const tipos = await page.$$eval("#f_kind option", (o) => o.map((x) => x.textContent).join(" | "));
        ok(/Adelanto/.test(tipos) && /Daño/.test(tipos) && /A la quincena/.test(tipos) && !/Descontado en nómina/.test(tipos), "G14: en la cuenta se anotan adelantos y daños, y «A la quincena» se llama igual que en Servicio y Nómina");
        await page.selectOption("#f_kind", "ajuste"); await page.fill("#f_amount", "-5"); await page.fill("#f_note", "Corrección");
        await page.click('#dlgForm button[type="submit"]'); await page.waitForTimeout(500);
        const mv = (await llamadas(page, 'function (c) { return c.rpc === "svc_tab_move"; }')).map((c) => c.args);
        ok(mv.length === 1 && mv[0].p_kind === "ajuste" && mv[0].p_amount === -5, "G6: un ajuste de −5 se guarda (antes el navegador no dejaba: mínimo 0)");
        // Inventario: el ajuste también puede restar
        await page.click('#secs [data-sec="cocina"]'); await tab(page, "inventario"); await page.waitForTimeout(300);
        await page.click("#addMov"); await page.waitForSelector("#dlg[open]"); await page.selectOption("#f_kind", "ajuste"); await page.fill("#f_qty", "-2");
        await page.click('#dlgForm button[type="submit"]'); await page.waitForTimeout(400);
        ok((await llamadas(page, 'function (c) { return c.rpc === "register_movement"; }')).some((c) => c.args.p_kind === "ajuste" && c.args.p_qty === -2), "G6: en Inventario el «Ajuste (+ o −)» acepta −2");
        ok(!errores.length, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
      });
    }

    // ---- G9: el sueldo nuevo pide desde qué quincena; un gasto fijo nuevo no cambia los meses de antes
    if (quiero("G9")) {
      const extra = "window.__EXTRA = function (G) { G.tables.employees = " + JSON.stringify([emp({ id: 101, name: "Rin", job_title: "Cocinero", pay_quincena: 150 })]) +
        "; G.tables.expenses = [{ id: 1, concept: 'Alquiler', amount: 900, kind: 'fijo', expense_date: '2026-01-05', area_id: null, notes: '' }," +
        " { id: 2, concept: 'Internet nuevo', amount: 40, kind: 'fijo', expense_date: '2026-12-01', since: '2026-12-01', area_id: null, notes: '' }]; };";
      await caso(browser, extra, PAGO, async (page, errores) => {
        await page.click('#secs [data-sec="equipo"]'); await tab(page, "nomina"); await page.waitForTimeout(500);
        await page.locator("#empList tr", { hasText: "Rin" }).first().locator("td").nth(1).click(); await page.waitForSelector("#dlg[open]");
        ok(!(await page.isVisible("#f_pay_since")), "el «desde» del sueldo solo aparece si se cambia el sueldo");
        await page.fill("#f_pay_quincena", "180"); await page.dispatchEvent("#f_pay_quincena", "input");
        ok(await page.isVisible("#f_pay_since"), "G9: al cambiar el sueldo pregunta desde qué quincena vale");
        await page.click('#dlgForm button[type="submit"]'); await page.waitForTimeout(300);
        ok(/desde qué quincena/.test(await page.textContent("#dlgErr")), "G9: no lo guarda sin elegir la quincena");
        await page.selectOption("#f_pay_since", "2026-12-16"); await page.click('#dlgForm button[type="submit"]'); await page.waitForTimeout(500);
        ok((await llamadas(page, 'function (c) { return c.table === "employees" && c.op === "update"; }')).some((c) => c.value.pay_quincena === 180 && c.value.pay_since === "2026-12-16"),
          "G9: guarda el sueldo con su fecha «desde»");
        await page.click('#secs [data-sec="dinero"]'); await tab(page, "resumen");
        await page.evaluate(() => { const m = document.getElementById("month"); m.value = "2026-10"; m.dispatchEvent(new Event("change")); }); await page.waitForTimeout(500);
        const fijos = () => page.locator("#kpis .kpi", { has: page.locator("span", { hasText: /^Gastos fijos$/ }) }).first().textContent();
        ok(/Ref 900,00/.test(await fijos()), "G9: la Ganancia de octubre no cuenta el internet que empezó en diciembre (Ref 900)");
        await page.evaluate(() => { const m = document.getElementById("month"); m.value = "2026-12"; m.dispatchEvent(new Event("change")); }); await page.waitForTimeout(500);
        ok(/Ref 940,00/.test(await fijos()), "y la de diciembre sí (Ref 940)");
        await tab(page, "gastos"); await page.click("#addExp"); await page.waitForSelector("#dlg[open]"); await page.selectOption("#f_kind", "fijo"); await page.dispatchEvent("#f_kind", "input");
        ok(await page.isVisible("#f_since") && await page.isVisible("#f_until"), "G9: un gasto fijo tiene «Desde» y «Hasta»");
        ok(!errores.length, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
      });
    }

    // ---- G10 y G15: eliminar a un empleado o un plato con historia
    if (quiero("G10")) {
      const extra = "window.__REFUSE = { employees: 'No se puede eliminar a Kai: tiene movimientos en su cuenta (debe Ref 30,00). Quita «Activo» y pon su fecha de salida.' };" +
        "window.__EXTRA = function (G) { G.tables.employees = " + JSON.stringify([emp({ id: 111, name: "Kai", job_title: "Mesonero", pay_quincena: 150 })]) + "; };";
      await caso(browser, extra, PAGO, async (page, errores) => {
        const dlgs = []; page.removeAllListeners("dialog"); page.on("dialog", (d) => { dlgs.push(d.message()); d.accept().catch(() => {}); });
        await page.click('#secs [data-sec="equipo"]'); await tab(page, "nomina"); await page.waitForTimeout(500);
        await page.locator("#empList tr", { hasText: "Kai" }).first().locator("td").nth(1).click(); await page.waitForSelector("#dlg[open]");
        await page.click("#dlgDelete"); await page.waitForTimeout(500);
        ok(/fecha de salida/.test(dlgs.join(" ")) && /No se puede eliminar a Kai/.test(await page.textContent("#dlgErr")),
          "G10: antes de eliminar dice que solo se puede sin historial y, si la base lo frena, muestra por qué (" + dlgs.join(" | ").slice(0, 120) + ")");
        // Un plato con receta: ofrece «Agotado» en vez de borrarlo
        await page.click("#dlgCancel"); dlgs.length = 0;
        await page.click('#secs [data-sec="carta"]'); await tab(page, "platos"); await page.waitForTimeout(400);
        await page.locator("#plList .dish-row", { hasText: "Gyozas" }).first().locator("button.edit").click(); await page.waitForSelector("#plDlg[open]");
        await page.click("#plDelete"); await page.waitForTimeout(500);
        const del = await llamadas(page, 'function (c) { return c.table === "dishes" && c.op === "delete"; }');
        const agot = await llamadas(page, 'function (c) { return c.table === "dishes" && c.op === "update" && c.value.available === false; }');
        ok(/Agotado/.test(dlgs.join(" ")) && del.length === 0 && agot.length === 1, "G15: un plato con receta no se elimina: se marca «Agotado» (" + dlgs.join(" | ").slice(0, 120) + ")");
        ok(!errores.length, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
      });
    }

    // ---- G11 y G12: Ganancia resta las salidas de caja y toma la parte del personal de la liquidación; el Excel dice lo mismo
    if (quiero("G11")) {
      const extra = "window.__EXTRA = function (G) { G.tables.employees = []; G.tables.expenses = [];" +
        " G.tables.daily_sales = [{ sale_date: '2026-11-10', total: 1160, service_amount: 100, tickets: 40, source: 'pos', notes: '', by_method: { efectivo: 1160 } }];" +
        " G.tables.pos_payments = G.tables.pos_payments.concat([{ id: 7, order_id: null, method: 'efectivo_usd', amount: -30, amount_ref: -30, cash_out_reason: 'Hielo y gas', created_at: '2026-11-10T18:00:00Z' }]); };" +
        "window.__RPC = { svc_monthly: function () { return [{ month: '2026-11-01', status: 'liquidado', staff_pct: 23, staff_ref: 23, service_pos: 100, service_hist: 0, tips_pos: 0, sales: 1160, sales_hist: 0 }]; } };";
      await caso(browser, extra, PAGO, async (page, errores) => {
        await page.click('#secs [data-sec="dinero"]'); await tab(page, "resumen");
        await page.evaluate(() => { const m = document.getElementById("month"); m.value = "2026-11"; m.dispatchEvent(new Event("change")); }); await page.waitForTimeout(600);
        const r = (await page.textContent("#salesResult")).replace(/\s+/g, " ");
        ok(/Salidas de caja[^R]*Ref 30,00/.test(r), "G11: Ganancia resta las salidas de caja del mes en una línea aparte (Ref 30) · " + r.slice(0, 60));
        ok(/Servicio para el local \(77 %\)[^R]*Ref 77,00/.test(r) && /liquidación/.test(r), "G12: la parte del local sale de la liquidación de noviembre (77 % = Ref 77), no del 85 % de Ajustes");
        const [dlx] = await Promise.all([page.waitForEvent("download", { timeout: 8000 }), page.click("#xlsContador")]);
        const xb = fs.readFileSync(await dlx.path()); let res = "";
        for (let i = 0; xb.readUInt32LE(i) === 0x04034b50;) {
          const sz = xb.readUInt32LE(i + 18), nl = xb.readUInt16LE(i + 26), el = xb.readUInt16LE(i + 28);
          if (xb.slice(i + 30, i + 30 + nl).toString() === "xl/worksheets/sheet1.xml") res = xb.slice(i + 30 + nl + el, i + 30 + nl + el + sz).toString();
          i += 30 + nl + el + sz;
        }
        ok(/Salidas de caja/.test(res) && /Servicio para el personal/.test(res) && /Servicio para el local/.test(res) && !/Servicio 10 % \(para el personal\)/.test(res),
          "G11 y G12: el Excel separa las salidas de caja y reparte el servicio con las mismas palabras que Ganancia");
        ok(!errores.length, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
      });
    }

    // ---- G13: los porcentajes del servicio sin guardar no se pierden al guardar o recargar otra cosa
    if (quiero("G13")) {
      const extra = "window.__EXTRA = function (G) { G.tables.employees = " + JSON.stringify([emp({ id: 121, name: "Nami", pay_quincena: 150 })]) + "; };" +
        "window.__RPC = { svc_month: function (a) { return { month: a.p_month, info: { status: 'borrador', rate: 100, max_from_bonus: 40 }, service_pos: 500, tips_pos: 0, service_hist: 0," +
        " lines: [{ id: 1, kind: 'gasto', label: 'Alcaldía', pct: 20 }, { id: 2, kind: 'persona', employee_id: 121, label: 'Nami', alias: 'Nami', active: true, pct: 10, debt_now: 0 }], employees: [] }; } };";
      await caso(browser, extra, PAGO, async (page, errores) => {
        await page.click('#secs [data-sec="equipo"]'); await tab(page, "servicio"); await page.waitForTimeout(500);
        const pct = page.locator('#svcPersonas tr', { hasText: "Nami" }).first().locator("input.pct");
        await pct.fill("15"); await pct.dispatchEvent("input"); await page.waitForTimeout(200);
        ok(/Cambios sin guardar/.test(await page.textContent("#svcActions")), "G13: dice «Cambios sin guardar»");
        await tab(page, "asistencia"); await page.evaluate(() => { const h = document.getElementById("attHalf"); h.value = h.value === "1" ? "2" : "1"; h.dispatchEvent(new Event("change")); });
        await page.waitForTimeout(600); await tab(page, "servicio"); await page.waitForTimeout(300);
        ok(await page.locator('#svcPersonas tr', { hasText: "Nami" }).first().locator("input.pct").inputValue() === "15", "G13: cambiar el mes de Asistencia no borra el 15 % escrito (antes volvía a 10 %)");
        ok(!(await page.$("#svcPersonas input.dmg")) && /A la quincena/.test(await page.textContent("#svcPersonas thead")), "G14: en el servicio ya no se anotan daños y la columna se llama «A la quincena»");
        ok(!errores.length, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
      });
    }
  } catch (e) {
    fallos++; console.log("FALLÓ: " + (e && e.stack || e));
  } finally {
    await browser.close(); server.close();
  }
  console.log(fallos ? fallos + " FALLARON" : "TODOS LOS ARREGLOS DE GESTIÓN PASARON EN EL NAVEGADOR");
  process.exit(fallos ? 1 : 0);
})();
