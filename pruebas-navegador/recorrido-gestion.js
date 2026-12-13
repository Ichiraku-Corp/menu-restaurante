// Recorre Gestión en un navegador real con un Supabase falso (gestion-falso.js).
// Uso: node pruebas-navegador/recorrido-gestion.js   (necesita Playwright y Chromium)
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

let fallos = 0;
function ok(cond, msg) { if (cond) console.log("ok: " + msg); else { fallos++; console.log("FALLÓ: " + msg); } }

(async () => {
  await new Promise((r) => server.listen(8798, r));
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true })).newPage();
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  page.on("dialog", (d) => d.accept().catch(() => {}));
  const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
  await page.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "gestion-falso.js"), "utf8") }));
  await page.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));

  try {
    await page.goto("http://localhost:8798/gestion.html");
    await page.waitForSelector("#app:not(.hidden)", { timeout: 8000 });
    ok(true, "entra a Gestión (sesión verificada)");

    // Cargar datos: plantilla, pegar desde Excel, revisar y cargar
    // Entra por «Inicio» y navega por secciones
    ok(await page.isVisible('#secs [data-sec="inicio"].on') && await page.isVisible("#iniKpis") && !(await page.isVisible("#tabs")), "Gestión abre en «Inicio», sin la fila de pestañas");
    ok(/Ventas de hoy/.test(await page.textContent("#iniKpis")) && /Laptop de caja/.test(await page.textContent("#iniEstado")), "Inicio muestra ventas de hoy y el estado de la laptop");
    await page.waitForSelector("#iniMeta:not([hidden])", { timeout: 3000 }).catch(() => {});
    const ini = await page.textContent("#iniMeta");
    ok(/Meta de hoy/.test(ini) && /Ref 320,45 de Ref 620,00 · 52 %/.test(ini) && /Faltan Ref 299,55/.test(ini) && /promedio de los últimos 8 (lunes|martes|miércoles|jueves|viernes|sábados|domingos) \(Ref 617,94\)/.test(ini),
      "Inicio muestra la meta del día: lo cobrado, la meta, cuánto falta y de dónde sale");
    // (Edgar, 13/12) Sin conexión un momento: Inicio pide de nuevo solo (2 veces) y no borra lo que mostraba; cuando vuelve, normal
    await page.evaluate(() => { window.__NRED = 0; window.__RPC = window.__RPC || {};
      window.__RPC.gestion_inicio = function () { window.__NRED++; throw { message: "TypeError: Failed to fetch (krjryvtnzgwwhanmbdrn.supabase.co)" }; }; });
    await page.click("#iniRefresh"); await page.waitForTimeout(5300);
    const red1 = await page.evaluate(() => ({ n: window.__NRED, kpis: document.getElementById("iniKpis").textContent, fecha: document.getElementById("iniFecha").textContent,
      meta: !document.getElementById("iniMeta").hidden, panel: /vuelve a ejecutar/.test(document.getElementById("indRango").textContent) }));
    ok(red1.n === 3 && /Ventas de hoy/.test(red1.kpis) && /sin conexión ahora: reintento solo en un minuto/.test(red1.fecha) && !/Failed to fetch/i.test(red1.kpis + red1.fecha)
       && red1.meta && !red1.panel, "sin conexión, Inicio lo intenta 3 veces, deja a la vista lo de hace un momento y avisa sin el error en inglés (" + JSON.stringify(red1) + ")");
    await page.evaluate(() => { delete window.__RPC.gestion_inicio; });
    await page.click("#iniRefresh"); await page.waitForTimeout(600);
    ok(/se actualiza solo cada minuto\.$/.test(await page.textContent("#iniFecha")) && /Ventas de hoy/.test(await page.textContent("#iniKpis")),
      "cuando vuelve la conexión, Inicio se ve normal otra vez");
    // Indicadores (KPI): cuatro grupos, cada número con su comparación (flecha y texto; verde si mejora, rojo si empeora)
    await page.waitForSelector("#indBody .indg", { state: "attached", timeout: 3000 });
    const ind = await page.evaluate(() => ({ grupos: [...document.querySelectorAll("#indBody .indg h3")].map((h) => h.textContent).join(","),
      texto: document.querySelector("#iniInd").textContent.replace(/\s+/g, " ") }));
    const ficha = (t) => page.locator("#indBody .kpi").filter({ has: page.locator("span", { hasText: new RegExp("^" + t + "$") }) }).first()
      .evaluate((k) => ({ valor: k.querySelector("b").textContent, b: k.querySelector("b").className, cmp: k.querySelector(".cmp").textContent, cls: k.querySelector(".cmp").className }));
    ok(ind.grupos === "Ventas,Costos y margen,Servicio,Control" && /contra los 7 días anteriores/.test(ind.texto), "Inicio tiene los indicadores de 7 días en cuatro grupos (" + ind.grupos + ")");
    const fv = await ficha("Ventas"), fi = await ficha("Insumos"), fc = await ficha("Cierres de caja"), fm = await ficha("Tiempo por mesa");
    ok(fv.valor === "Ref 3.520,40" && /▲ 10 % vs\. antes/.test(fv.cmp) && /good/.test(fv.cls), "ventas con su comparación: ▲ 10 % en verde (" + fv.cmp + ")");
    ok(fi.valor === "41 %" && /▼ 1,8 puntos vs\. antes/.test(fi.cmp) && /good/.test(fi.cls), "si el % de insumos baja es bueno: ▼ 1,8 puntos en verde (" + fi.cmp + ")");
    ok(fc.valor === "1 de 7 no cuadran" && /neg/.test(fc.b) && /▼ 1 vs\. antes/.test(fc.cmp), "cierres que no cuadran, en rojo, y que bajaron de 2 a 1 (" + fc.cmp + ")");
    ok(/▲ 2,0 min vs\. antes/.test(fm.cmp) && !/good|bad/.test(fm.cls), "el tiempo por mesa no se pinta: más largo no es bueno ni malo (" + fm.cmp + ")");
    ok(/con recetas para el 88 % de las ventas/.test(ind.texto) && /23 de 180 recibos con QR/.test(ind.texto) && /68 % mesa/.test(ind.texto), "dice de dónde sale cada número");
    // Panel: seis semáforos con su meta (cada estado con ícono y palabra), «Qué mirar», ventas contra el año pasado, cobros, canales, horas y platos
    await page.waitForSelector("#pnSem .s", { timeout: 3000 });
    const sem = await page.evaluate(() => [...document.querySelectorAll("#pnSem .s")].map((s) => ({ lb: s.querySelector(".lb").textContent, cls: s.className, st: s.querySelector(".st").textContent,
      txt: s.textContent.replace(/\s+/g, " ") })));
    ok(sem.map((x) => x.lb).join(",") === "Costo de insumos,Nómina,Comisiones del banco,Cierres de caja,Tiempo de cocina,Calificación", "el panel tiene seis semáforos (" + sem.map((x) => x.lb).join(", ") + ")");
    ok(/bad/.test(sem[0].cls) && sem[0].st === "✕ Fuera de meta" && /41 %/.test(sem[0].txt) && /meta: hasta 35 % de lo vendido/.test(sem[0].txt),
      "insumos en 41 % con meta de 35 %: en rojo, con «✕ Fuera de meta» y la meta al lado");
    ok(/good/.test(sem[1].cls) && sem[1].st === "✓ Bien" && /1,2 %/.test(sem[2].txt) && /good/.test(sem[2].cls), "nómina 16 % y comisiones 1,2 %: bien (meta 25 % y 2 %)");
    ok(/warn/.test(sem[3].cls) && sem[3].st === "! Atento" && /1 de 7 no cuadran/.test(sem[3].txt) && /faltan Ref 12,40/.test(sem[3].txt), "un cierre que no cuadra: ámbar, con lo que falta");
    ok(/good/.test(sem[4].cls) && /14,2 min/.test(sem[4].txt) && /good/.test(sem[5].cls) && /23 de 180 recibos con QR opinaron/.test(sem[5].txt), "cocina 14,2 min y calificación 4,6: bien");
    const mirar = await page.evaluate(() => [...document.querySelectorAll("#pnMirar li")].map((li) => li.textContent.replace(/\s+/g, " ").trim()));
    ok(mirar.length >= 3 && mirar.length <= 5 && /^✕ El costo de insumos va en 41 % de lo vendido \(meta 35 %\)\. Lo que más lo sube: Teuchi Peq \(68 %\), Luffy \(57 %\), Amaterasu Peq \(48 %\)\./.test(mirar[0]),
      "«Qué mirar» empieza por lo que está fuera de meta y nombra los platos que suben el costo (" + mirar[0] + ")");
    ok(mirar.some((t) => /Teuchi Peq, el que más vende, deja Ref 2,18 por plato \(68 % de costo\)\. Subirlo Ref 1,00 serían unos Ref 386,00 más al mes/.test(t)),
      "dice cuánto dejaría subir Ref 1 el plato que más vende (90 en 7 días → unos 386 al mes)");
    ok(mirar.some((t) => /^! 1 de 7 cierres no cuadraron \(faltan Ref 12,40 en total\)\.$/.test(t)) && mirar.some((t) => /Vendiste 9 % menos que los mismos días del año pasado/.test(t)),
      "también los cierres y la comparación con el año pasado (" + mirar.slice(2).join(" | ") + ")");
    const graf = await page.evaluate(() => ({ barras: document.querySelectorAll("#pnVentas path.real").length, linea: !!document.querySelector("#pnVentas path.ant"),
      puntos: document.querySelectorAll("#pnVentas circle.antdot").length, leyenda: document.querySelector("#pnVentas .legend").textContent, filas: document.querySelectorAll("#pnVentas .tview tbody tr").length }));
    ok(graf.barras === 6 && graf.linea && graf.puntos === 6 && /Este período/.test(graf.leyenda) && /Mismo día del año pasado/.test(graf.leyenda) && graf.filas === 7,
      "ventas por día: 6 barras (un día sin ventas queda vacío), la línea del año pasado con leyenda y la tabla de los 7 días");
    await page.hover('#pnVentas .hit[data-i="0"]');
    ok(/Año pasado: Ref 336,00 · ▼ 9 %/.test(await page.textContent("#pnVentas .tip")), "al pasar por un día dice lo vendido, lo del año pasado y el cambio (" + (await page.textContent("#pnVentas .tip")) + ")");
    const met = await page.evaluate(() => [...document.querySelectorAll("#pnMetodos .r")].map((r) => r.textContent.replace(/\s+/g, " ").trim()));
    ok(met.length === 4 && /^Punto débito\s*Ref 2\.311,50 · 65 %$/.test(met[0]) && /^Otros/.test(met[3]) && /Otros: Binance, PayPal, Zelle/.test(await page.textContent("#pnMetodos")),
      "cobros por método de mayor a menor, con monto y % (" + met[0] + ")");
    ok(/^Mesa\s*68 % · ticket Ref /.test(await page.textContent("#pnCanales .r")), "y por canal, con el ticket promedio de cada uno");
    const plt = await page.evaluate(() => [...document.querySelectorAll("#pnPlatos tbody tr")].map((tr) => ({ t: [...tr.cells].map((c) => c.textContent.trim()).join(" "), st: (tr.querySelector(".st") || {}).className || "" })));
    ok(plt.length === 10 && /^Teuchi Peq 90 Ref 720,00 ✕ 68 % Ref 2,18$/.test(plt[0].t) && /bad/.test(plt[0].st), "platos: el que más vende primero, con su costo en rojo y lo que deja (" + plt[0].t + ")");
    ok(/good/.test(plt[2].st) && /✓ 19 %/.test(plt[2].t) && /sin receta/.test(plt[9].t) && /warn/.test(plt[3].st), "verde, ámbar o rojo según la meta; sin receta no inventa un costo");
    await page.waitForSelector("#pnHoras .vh-grid", { timeout: 3000 }).catch(() => {});
    ok(await page.isVisible("#pnHoras .vh-grid") && await page.evaluate(() => window.__G.calls.some((c) => c.rpc === "gestion_ventas_hora" && c.args.p_weeks === 4)), "y el mapa de horas fuertes de las últimas 4 semanas");
    ok(!(await page.locator("#indBody .indg").first().isVisible()) && /Todos los números del período/.test(await page.textContent("#iniInd details.pn-det summary")), "los números de siempre quedan en «Todos los números del período»");
    await page.click('#indDias [data-d="30"]'); await page.waitForTimeout(400);
    ok(await page.evaluate(() => window.__G.calls.filter((c) => c.rpc === "gestion_panel").pop().args.p_dias) === 30 && await page.evaluate(() => document.querySelectorAll("#pnVentas .tview tbody tr").length) === 30,
      "con 30 días, el panel también cambia");
    ok(await page.evaluate(() => window.__G.calls.filter((c) => c.rpc === "gestion_kpis").pop().args.p_dias) === 30 && /contra los 30 días anteriores/.test(await page.textContent("#indRango")),
      "el selector cambia a los últimos 30 días");
    await page.click('#indDias [data-d="7"]'); await page.waitForTimeout(300);
    // Ventas por hora y día (Dinero › Histórico)
    await page.click('#secs [data-sec="dinero"]'); await page.click('#tabs [data-tab="historico"]');
    await page.waitForSelector("#vhMap .vh-grid", { timeout: 5000 });
    const vh = await page.evaluate(() => ({ celdas: document.querySelectorAll("#vhMap .vh-grid .c").length, fuerte: document.querySelectorAll("#vhMap .vh-grid .c.l5").length,
      top: document.querySelector("#vhMap .vh-top li").textContent, horas: [...document.querySelectorAll("#vhMap .vh-grid .hd")].map((x) => x.textContent).join(",") }));
    ok(vh.celdas === 7 * 10 && vh.horas === "12,13,14,15,16,17,18,19,20,21", "el mapa tiene los 7 días y las horas con ventas (12 a 21)");
    ok(/^Sábado 13:00 · Ref 85,20 · 6,5 pedidos$/.test(vh.top) && vh.fuerte >= 1, "la hora más fuerte sale primera y en el tono más oscuro (" + vh.top + ")");
    await page.hover('#vhMap .c[data-k="6-13"]');
    ok(/Sábado 13:00 a 14:00[\s\S]*Ref 85,20 de promedio[\s\S]*8 sábados con ventas/.test(await page.textContent("#vhMap .tip")), "al pasar o tocar un cuadro dice el promedio, los pedidos y cuántos días cuenta");
    await page.click('#vhWeeks [data-w="4"]'); await page.waitForTimeout(300);
    ok(await page.evaluate(() => window.__G.calls.filter((c) => c.rpc === "gestion_ventas_hora").pop().args.p_weeks) === 4, "se puede ver el promedio de 4 semanas");
    // Promociones (Carta › Promociones)
    await page.click('#secs [data-sec="carta"]'); await page.click('#tabs [data-tab="promos"]'); await page.waitForTimeout(200);
    ok(/Happy hour[\s\S]*20 %[\s\S]*Lun · Mar · Mié · Jue[\s\S]*3:00 p\. m\. a 6:00 p\. m\./.test(await page.textContent("#promoList")), "Promociones muestra la de happy hour con días y horario");
    await page.click("#addPromo"); await page.waitForSelector("#dlg[open]");
    await page.fill("#f_name", "Martes de ramen"); await page.fill("#f_percent", "15");
    await page.locator("#prDays input").evaluateAll((l) => l.forEach((i) => { i.checked = i.value === "2"; }));
    await page.click('#dlgForm button[type="submit"]'); await page.waitForTimeout(200);
    ok(/categorías o los platos/.test(await page.textContent("#dlgErr")), "pide elegir a qué platos o categorías aplica");
    await page.fill("#prDishQ", "gyo"); await page.waitForTimeout(100);
    ok(await page.locator("#prDishes label:not([hidden])").count() === 1, "el buscador de platos filtra la lista");
    await page.locator("#prDishes label:not([hidden]) input").check();
    await page.click('#dlgForm button[type="submit"]'); await page.waitForTimeout(300);
    const pg = await page.evaluate(() => window.__G.calls.filter((c) => c.rpc === "gestion_promo_guardar").pop());
    ok(pg && pg.args.p.name === "Martes de ramen" && pg.args.p.percent === 15 && JSON.stringify(pg.args.p.days) === "[2]" && pg.args.p.dish_ids.length === 1 && pg.args.p.start_time === "15:00",
      "guarda la promoción con nombre, %, días, horario y platos");
    // Alertas al correo (Ajustes › General)
    await page.click('#secs [data-sec="ajustes"]'); await page.click('#tabs [data-tab="general"]'); await page.waitForTimeout(200);
    ok(await page.isVisible("#sAlerts") && (await page.inputValue("#sAlertDiff")) === "5", "Ajustes tiene los correos de alertas y desde cuánto avisa un cierre (Ref 5)");
    await page.fill("#sAlerts", "dueno@ejemplo.test"); await page.fill("#sAlertDiff", "15"); await page.fill("#sMetaPct", "10"); await page.click("#saveSettings"); await page.waitForTimeout(300);
    ok(await page.evaluate(() => window.__G.calls.some((c) => c.table === "gestion_settings" && c.op === "update" && c.value.alert_emails === "dueno@ejemplo.test" && c.value.alert_cash_diff === 15)),
      "guarda a quién le llegan las alertas y el límite del cierre");
    ok(await page.evaluate(() => window.__G.calls.some((c) => c.table === "gestion_settings" && c.op === "update" && c.value.meta_pct === 10)), "guarda la meta del día como «promedio + 10 %»");
    ok(await page.inputValue("#sMetaIns") === "35" && await page.inputValue("#sMetaCal") === "4.5", "Ajustes muestra las metas del panel (las recomendadas)");
    await page.fill("#sMetaIns", "30"); await page.click("#saveSettings"); await page.waitForTimeout(300);
    ok(await page.evaluate(() => window.__G.calls.some((c) => c.table === "gestion_settings" && c.op === "update" && c.value.meta_insumos_pct === 30 && c.value.meta_calificacion === 4.5)),
      "y se pueden cambiar (insumos hasta 30 %)");
    await page.fill("#sMetaCal", "7"); await page.click("#saveSettings"); await page.waitForTimeout(300);
    ok(/La meta de calificación va de 1 a 5/.test(await page.textContent("#toast")), "una meta imposible no se guarda");
    await page.fill("#sMetaCal", "4.5");
    // Facturas de la caja (Dinero › Gastos)
    await page.click('#secs [data-sec="dinero"]'); await page.click('#tabs [data-tab="gastos"]'); await page.waitForSelector("#facList [data-fac]", { timeout: 5000 });
    ok(/Salida de caja[\s\S]*Compra de hielo · \$ 5,00/.test(await page.textContent("#facList")) && /Agua \(botella\) 12 unidades/.test(await page.textContent("#facList")), "Gastos muestra las facturas de la caja: salida con motivo y mercancía");
    ok(/Compra con factura[\s\S]*Compra a Distribuidora Oriente · factura 004512 · Ref 87,28/.test(await page.textContent("#facList")), "una compra con factura sale con su proveedor, factura y total");
    await page.click('#facList [data-fac="1"]'); await page.waitForSelector("#facDlg[open]", { timeout: 3000 });
    ok(await page.evaluate(() => { const c = window.__G.calls.filter((x) => x.storage).pop(); return c.storage === "facturas" && c.path === "2026-11/0123456789abcdef0123456789abcdef.jpg" && c.secs === 300; }) &&
       /^data:image/.test(await page.getAttribute("#facImg", "src")), "«Ver foto» abre la factura con un enlace privado que vence en 5 minutos");
    await page.click("#facClose");
    // Excel para el contador (Dinero › Ganancia): un .xlsx con resumen, ventas por día, cobros, gastos y nómina
    await page.click('#secs [data-sec="dinero"]'); await page.click('#tabs [data-tab="resumen"]'); await page.waitForTimeout(200);
    const [dlx] = await Promise.all([page.waitForEvent("download", { timeout: 8000 }), page.click("#xlsContador")]);
    const xb = fs.readFileSync(await dlx.path()), X = {};
    for (let i = 0; xb.readUInt32LE(i) === 0x04034b50;) {
      const sz = xb.readUInt32LE(i + 18), nl = xb.readUInt16LE(i + 26), el = xb.readUInt16LE(i + 28);
      X[xb.slice(i + 30, i + 30 + nl).toString()] = xb.slice(i + 30 + nl + el, i + 30 + nl + el + sz).toString(); i += 30 + nl + el + sz;
    }
    if (process.env.XLSX_OUT) fs.writeFileSync(process.env.XLSX_OUT, xb);
    const malos = await page.evaluate((docs) => docs.filter((s) => new DOMParser().parseFromString(s, "application/xml").getElementsByTagName("parsererror").length).length, Object.values(X));
    ok(/^ichiraku-contador-\d{4}-\d{2}\.xlsx$/.test(dlx.suggestedFilename()) && ["Resumen", "Ventas por día", "Cobros por día", "Gastos", "Nómina"].every((n) => X["xl/workbook.xml"].includes('name="' + n + '"')) && !malos,
      "descarga el Excel del mes con sus 5 hojas (XML válido)");
    const r1 = X["xl/worksheets/sheet1.xml"];
    ok(/<v>1544005.51<\/v>/.test(X["xl/worksheets/sheet2.xml"]) && /<v>1690930.85<\/v>/.test(X["xl/worksheets/sheet2.xml"]),
      "en Bs, los totales suman las casillas de cada día (sin diferencias de un céntimo)");
    ok(/IVA 16 %/.test(r1) && /<v>1535.79<\/v>/.test(r1) && /<v>1323.96<\/v>/.test(r1) && /<v>211.83<\/v>/.test(r1), "el resumen trae ventas, base imponible e IVA del mes (Ref 1.535,79 = 1.323,96 + 211,83)");
    ok(/base del IGTF/.test(r1) && /<v>588<\/v>/.test(r1) && /<v>17.64<\/v>/.test(r1) && /1 día viene de Syth/.test(r1), "suma lo cobrado en divisas (base del IGTF) y avisa los días de Syth sin métodos");
    ok(/Compra de hielo &amp; agua &lt;2&gt;/.test(X["xl/worksheets/sheet4.xml"]) && /<v>905<\/v>/.test(X["xl/worksheets/sheet4.xml"]) && /Ana Pérez/.test(X["xl/worksheets/sheet5.xml"]) && /<v>121120.96<\/v>/.test(X["xl/worksheets/sheet5.xml"]),
      "gastos (con caracteres especiales) y nómina pagada en su hoja");
    // Estaciones de cocina (Cocina › Estaciones): crear y decir qué va a cada una
    await page.click('#secs [data-sec="cocina"]'); await page.click('#tabs [data-tab="estaciones"]'); await page.waitForTimeout(200);
    ok(/Aún no hay estaciones/.test(await page.textContent("#stList")), "sin estaciones, invita a crearlas");
    for (const [n, pos] of [["Ramen", "1"], ["Sushi", "2"]]) {
      await page.click("#addStation"); await page.waitForSelector("#dlg[open]"); await page.fill("#f_name", n); await page.fill("#f_position", pos);
      await page.click('#dlgForm button[type="submit"]'); await page.waitForTimeout(350);
    }
    const sts = await page.evaluate(() => window.__G.tables.kitchen_stations.map((x) => ({ id: x.id, name: x.name, position: x.position })));
    ok(sts.length === 2 && sts[0].name === "Ramen" && sts[0].position === 1 && /Ramen[\s\S]*principal[\s\S]*Sushi/.test(await page.textContent("#stList")), "crea las estaciones; la primera es la principal");
    const catSushi = await page.evaluate(() => (window.__MENU.categories.find((c) => c.name === "Sushi") || {}).id);
    await page.selectOption(`#stCats [data-stcat="${catSushi}"]`, String(sts[1].id)); await page.waitForTimeout(300);
    ok(await page.evaluate((id) => window.__G.calls.some((c) => c.table === "categories" && c.op === "update" && c.value.station_id === id), sts[1].id), "la categoría Sushi queda en la estación Sushi");
    ok(/Principal \(Ramen\)/.test(await page.textContent("#stCats")), "lo que no tiene estación dice que va a la principal (Ramen)");
    await page.click("#stDishes >> xpath=.."); const dishId = await page.evaluate(() => window.__MENU.dishes[0].id);
    await page.selectOption(`#stDishes [data-stdish="${dishId}"]`, String(sts[1].id)); await page.waitForTimeout(300);
    ok(await page.evaluate((id) => window.__G.calls.some((c) => c.table === "dishes" && c.op === "update" && c.value.station_id === id), sts[1].id), "un plato puede ir a otra estación que su categoría");
    const catPost = await page.evaluate(() => (window.__MENU.categories.find((c) => c.name === "Postres") || {}).id);
    await page.selectOption(`#stCats [data-stcat="${catPost}"]`, "x"); await page.waitForTimeout(300);
    ok(await page.evaluate(() => window.__G.calls.some((c) => c.table === "categories" && c.op === "update" && c.value.station_id === null && c.value.no_kitchen === true)) &&
       /No pasan por cocina[\s\S]*Postres/.test(await page.textContent("#stList")), "una categoría puede marcarse «No pasa por cocina» (envases, bolsas…)");
    await page.selectOption(`#stCats [data-stcat="${catPost}"]`, ""); await page.waitForTimeout(300);
    ok(await page.evaluate(() => window.__G.calls.some((c) => c.table === "categories" && c.op === "update" && c.value.station_id === null && c.value.no_kitchen === false)) &&
       !/No pasan por cocina/.test(await page.textContent("#stList")), "y volver a la principal");
    // Nómina: tasa euro del día, faltas y descuentos de la quincena, a pagar en Bs y la casilla de pagado
    await page.click('#secs [data-sec="equipo"]'); await page.click('#tabs [data-tab="nomina"]'); await page.waitForTimeout(300);
    const tasa = await page.textContent("#nomTasa");
    ok(/Tasa euro BCV de hoy/.test(tasa) && /Bs 1\.009,34 por 1 €/.test(tasa) && /Desde el .*Bs 1\.010,56/.test(tasa), "Nómina muestra la tasa euro BCV de hoy (y la de mañana si ya salió): " + tasa.replace(/\s+/g, " "));
    const fila = (n) => page.locator("#empList tr", { hasText: n }).first();
    ok(/Ref 173,00/.test(await fila("Luis Gómez").textContent()) && /Bs 174\.616,04/.test(await fila("Luis Gómez").textContent()) && /cuenta/.test(await fila("Luis Gómez").textContent()),
      "a pagar = quincena − lo que su cuenta pasa a la quincena, también en Bs a la tasa de hoy");
    await page.click("#addAdj"); await page.waitForSelector("#dlg[open]");
    await page.selectOption("#f_employee_id", "11"); await page.selectOption("#f_kind", "falta"); await page.fill("#f_days", "1"); await page.dispatchEvent("#f_days", "input");
    ok((await page.inputValue("#f_amount")) === "10.00" && /quincena ÷ 15/.test(await page.textContent("#adjHint")), "una falta propone quincena ÷ 15 por día (Ref 10 de Ref 150)");
    await page.fill("#f_days", "2"); await page.dispatchEvent("#f_days", "input"); await page.fill("#f_reason", "No vino viernes y sábado");
    await page.click('#dlgForm button[type="submit"]'); await page.waitForTimeout(400);
    ok(await page.evaluate(() => { const a = window.__G.tables.payroll_adjustments[0]; return !!a && a.employee_id === 11 && a.kind === "falta" && a.days === 2 && a.amount_ref === 20 && /^\d{4}-\d{2}-(01|16)$/.test(a.period); }),
      "anota la falta de 2 días (Ref 20) en la quincena");
    ok(/−Ref 20,00/.test(await fila("Ana Pérez").textContent()) && /2 días de falta/.test(await fila("Ana Pérez").textContent()) && /Ref 130,00/.test(await fila("Ana Pérez").textContent()),
      "la fila muestra la falta y lo que queda a pagar (Ref 130)");
    await fila("Ana Pérez").locator(".adjcol [data-adj]").click(); await page.waitForSelector("#dlg[open]");
    ok(/No vino viernes y sábado/.test(await page.textContent("#dlgFields")) && /1 día = Ref 10,00/.test(await page.textContent("#dlgFields")), "tocar los descuentos muestra el detalle de la quincena");
    // los adelantos y daños van a su cuenta (auditoría del 30/11, G14): aquí, faltas, llegadas tarde, horas extra y bonos
    await page.click('#dlgFields [data-addadj="falta"]'); await page.waitForTimeout(150);
    await page.selectOption("#f_kind", "tarde"); await page.dispatchEvent("#f_kind", "input");
    ok((await page.inputValue("#f_employee_id")) === "11" && (await page.inputValue("#f_kind")) === "tarde" && !(await page.isVisible("#f_days")), "«+ Falta» abre el formulario de esa persona; una llegada tarde va sin días");
    await page.fill("#f_amount", "15.5"); await page.fill("#f_reason", "Llegó tarde el lunes"); await page.click('#dlgForm button[type="submit"]'); await page.waitForTimeout(400);
    ok(/Ref 114,50/.test(await fila("Ana Pérez").textContent()) && /tarde/.test(await fila("Ana Pérez").textContent()), "con la llegada tarde queda Ref 114,50 a pagar");
    await fila("Ana Pérez").locator(".paychk").check(); await page.waitForTimeout(400);
    // la fecha de «Pagado»: en es-VE los días 1 a 9 salen con un dígito («2/12»)
    ok(await page.evaluate(() => { const p = window.__G.tables.payroll_payments[0]; return !!p && p.employee_id === 11 && p.amount_ref === 114.5 && p.rate === 1009.3413 && p.amount_bs === 115569.58; }) &&
       /Pagado \d{1,2}\/\d{1,2}/.test(await fila("Ana Pérez").textContent()) && /Bs 115\.569,58/.test(await fila("Ana Pérez").textContent()),
      "la casilla marca el pago con el monto, la tasa del día y los Bs");
    ok(/Falta por pagar: Ref 173,00/.test(await page.textContent("#nomCosto")) && /1 de 2 pagados/.test(await fila("Total").textContent()), "dice cuánto falta por pagar y cuántos van pagados (los inactivos no cuentan)");
    ok(/sin pago por quincena/.test(await fila("Marta Socia").textContent()) && !(await fila("Marta Socia").locator(".paychk").count()),
      "quien no cobra por quincena (una socia con pago 0) no tiene casilla ni cuenta como «por pagar»");
    ok(/debe \(sin quincena\): Ref 12,00/.test(await fila("Rosa Díaz").textContent()) && !(await fila("Rosa Díaz").locator(".paychk").count()),
      "a una persona inactiva con una cuenta pendiente se le muestra lo que debe, sin casilla ni quincena por pagar");
    await fila("Ana Pérez").locator(".paychk").uncheck(); await page.waitForTimeout(400);
    ok(await page.evaluate(() => window.__G.tables.payroll_payments.length === 0) && !(await fila("Ana Pérez").locator(".paychk").isChecked()), "desmarcar la casilla (con confirmación) borra el pago");
    await fila("Ana Pérez").locator(".adjcol [data-adj]").click(); await page.waitForSelector("#dlg[open]");
    await page.locator("#dlgFields tr", { hasText: "Llegó tarde el lunes" }).locator("[data-deladj]").click(); await page.waitForTimeout(400);
    ok(await page.evaluate(() => window.__G.tables.payroll_adjustments.length === 1) && !/Llegó tarde el lunes/.test(await page.textContent("#dlgFields")) && /Ref 130,00/.test(await fila("Ana Pérez").textContent()),
      "se puede borrar algo mal anotado y la cuenta vuelve a Ref 130");
    await page.click("#dlgCancel");
    await page.click('#secs [data-sec="ajustes"]');
    ok(await page.isVisible('#tabs [data-tab="importar"]') && !(await page.isVisible('#tabs [data-tab="recetas"]')), "cada sección muestra solo sus pestañas");
    await page.click('#tabs [data-tab="importar"]');
    ok(/stock_minimo/.test(await page.textContent("#impCols")), "muestra los títulos de la plantilla de insumos");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#impTpl")]);
    const tpl = fs.readFileSync(await dl.path(), "utf8");
    ok(dl.suggestedFilename() === "plantilla-insumos.csv" && tpl.includes("nombre;unidad;cantidad_compra;precio_ref"), "descarga la plantilla en CSV");
    await page.fill("#impText", "Nombre\tUnidad\tPrecio REF\tColor\nHarina\tkg\t1,50\trojo\nSal\tbolsa\t1\tazul\n");
    await page.click("#impCheck"); await page.waitForSelector("#impSum .pill");
    ok(/1 nuevos[\s\S]*1 con error/.test(await page.textContent("#impSum")), "revisa: 1 nuevo y 1 con error");
    ok(/Unidad no reconocida/.test(await page.textContent("#impPrev")), "muestra el error de la fila");
    ok(/Color/.test(await page.textContent("#impSum")), "avisa las columnas que no se usan");
    const sent = await page.evaluate(() => window.__G.calls.filter((c) => c.rpc === "import_data")[0].args);
    ok(sent.p_dry === true && sent.p_rows[0].precio === "1,50" && sent.p_rows[0].nombre === "Harina", "entiende los títulos aunque estén escritos distinto");
    ok(!(await page.isDisabled("#impGo")) && (await page.textContent("#impGo")) === "Cargar 1 fila", "ofrece cargar solo las filas buenas");
    await page.click("#impGo"); await page.waitForTimeout(400);
    ok(await page.evaluate(() => window.__G.calls.some((c) => c.rpc === "import_data" && c.args.p_dry === false)), "carga de verdad al confirmar");
    await page.selectOption("#impKind", "clientes");
    ok(/cedula/.test(await page.textContent("#impCols")) && await page.isDisabled("#impGo"), "al cambiar de tipo, cambia la plantilla y pide revisar de nuevo");
    await page.fill("#impText", 'nombre,telefono\n"Pérez, Ana",0414-1234567\n');
    await page.click("#impCheck"); await page.waitForTimeout(300);
    const cli = await page.evaluate(() => window.__G.calls.filter((c) => c.rpc === "import_data").pop().args.p_rows[0]);
    ok(cli.nombre === "Pérez, Ana" && cli.telefono === "0414-1234567", "lee CSV con comas y comillas");

    // Clientes › Opiniones (QR del recibo)
    await page.click('#secs [data-sec="clientes"]'); await page.click('#tabs [data-tab="opiniones"]'); await page.waitForTimeout(300);
    ok(/4,2 ★/.test(await page.textContent("#opKpis")) && /15 %/.test(await page.textContent("#opKpis")) && /de 40 recibos/.test(await page.textContent("#opKpis")),
      "Opiniones: promedio 4,2 ★ y cuántos respondieron (6 de 40 recibos, 15 %)");
    ok(await page.isVisible("#opPuente"), "avisa si la laptop de caja todavía no imprime el QR");
    ok((await page.$$eval("#opStars .oprow", (x) => x.map((r) => r.textContent))).join("|") === "5 ★3 · 50 %|4 ★1 · 17 %|3 ★1 · 17 %|2 ★0 · 0 %|1 ★1 · 17 %",
      "reparto por estrellas, de 5 a 1, con cantidad y %");
    ok((await page.$$("#opList .op")).length === 3 && !(await page.$("#opList b b")) && /La sopa llegó fría <b>y tardó<\/b>/.test(await page.textContent("#opList")),
      "lista las opiniones (el comentario se muestra como texto, sin interpretar HTML)");
    ok(await page.getAttribute('#opList a[href^="https://wa.me/"]', "href") === "https://wa.me/584141234567", "botón para escribirle por WhatsApp a quien dejó su número (0414 → 58414)");
    await page.click('#opFiltro [data-f="bajas"]');
    ok((await page.$$("#opList .op")).length === 1 && (await page.$$("#opList .op.baja")).length === 1, "filtro 1–2 ★: solo las malas, marcadas en rojo");
    await page.click('#opFiltro [data-f="contacto"]');
    ok((await page.$$("#opList .op")).length === 1, "filtro «Con contacto»");
    await page.selectOption("#opDias", "90"); await page.waitForTimeout(200);
    ok(await page.evaluate(() => window.__G.calls.some((c) => c.rpc === "gestion_opiniones" && c.args.p_dias === 90)), "cambiar el período vuelve a pedir el resumen (90 días)");
    await page.click('#secs [data-sec="ajustes"]'); await page.click('#tabs [data-tab="general"]'); await page.waitForTimeout(200);
    ok(await page.isChecked("#opQr") && await page.isChecked("#opAlerta") && /Falta el correo/.test(await page.textContent("#opAlertaA")),
      "ajustes: QR y alerta encendidos, y avisa si falta el correo para las alertas");
    await page.fill("#opGoogle", "g.page/r/abc/review"); await page.click("#opSave"); await page.waitForTimeout(200);
    ok(!(await page.evaluate(() => window.__G.calls.some((c) => c.table === "gestion_settings" && c.op === "update" && "opinion_google" in c.value))), "un enlace de Google sin https:// no se guarda");
    await page.fill("#opGoogle", "https://g.page/r/abc/review"); await page.uncheck("#opAlerta"); await page.click("#opSave"); await page.waitForTimeout(300);
    ok(await page.evaluate(() => window.__G.calls.some((c) => c.table === "gestion_settings" && c.op === "update" && c.value.opinion_google === "https://g.page/r/abc/review"
      && c.value.opinion_alerta === false && c.value.opinion_qr === true)), "guarda el enlace de Google y apaga la alerta");

    // Cocina › Insumos: preparaciones (salsas, masas…) con su costo calculado por sus ingredientes
    await page.click('#secs [data-sec="cocina"]'); await page.click('#tabs [data-tab="insumos"]'); await page.waitForTimeout(300);
    const il = await page.textContent("#ingList");
    ok(!/Salsa de la casa/.test(il) && /Azúcar0 recetas · 1 preparación/.test(il) && /Cerdo molido1 receta/.test(il),
      "la lista de insumos no trae las preparaciones y dice dónde se usa cada insumo");
    const pl = await page.textContent("#prepList");
    ok(/Salsa de la casa2 ingredientes · en 1 receta1,5 LRef 2,00Ref 1,33por L/.test(pl), "Preparaciones: rinde 1,5 L, cuesta Ref 2,00 y sale a Ref 1,33 el litro");
    await page.click('#prepList [data-prep="5"]'); await page.waitForSelector("#prepDlg[open]");
    ok((await page.$$("#prepLines .line[data-i]")).length === 2 && /Ref 2,00/.test(await page.textContent("#prepKpis")) && /Se usa en 1 receta/.test(await page.textContent("#prepUses")),
      "el editor muestra sus 2 ingredientes, lo que cuesta y dónde se usa");
    ok(!(await page.$eval("#prepLines .li-ing", (s) => [...s.options].some((o) => o.textContent === "Salsa de la casa"))), "una preparación no puede llevarse a sí misma");
    await page.fill("#prepLines .line[data-i='0'] .li-qty", "800"); await page.waitForTimeout(100);
    ok(/Ref 2,80/.test(await page.textContent("#prepKpis")) && /Cambios sin guardar/.test(await page.textContent("#prepState")), "al cambiar una cantidad recalcula al momento (Ref 2,80)");
    await page.click("#prepSave"); await page.waitForTimeout(400);
    const ps = await page.evaluate(() => window.__G.calls.filter((c) => c.rpc === "prep_save").pop().args);
    ok(ps.p_id === 5 && ps.p_name === "Salsa de la casa" && ps.p_qty === 1.5 && ps.p_unit === "l" && ps.p_lines.length === 2 && ps.p_lines[0].qty === 800,
      "guarda la preparación completa de una vez");
    ok(/Ref 2,80/.test(await page.textContent("#prepList")) && await page.isVisible("#prepDlg[open]") && !/Cambios sin guardar/.test(await page.textContent("#prepState")),
      "la lista muestra el costo nuevo y el editor queda abierto, ya guardado");
    await page.click("#prepClose");
    await page.click("#addPrep"); await page.waitForSelector("#prepDlg[open]");
    await page.fill("#prepName", "Masa de prueba"); await page.fill("#prepQty", "10"); await page.selectOption("#prepUnit", "unidad");
    await page.selectOption("#prepLines .line[data-i='0'] .li-ing", "1"); await page.selectOption("#prepLines .line[data-i='0'] .li-unit", "kg");
    await page.fill("#prepLines .line[data-i='0'] .li-qty", "1"); await page.waitForTimeout(100);
    ok(/Ref 1,50[\s\S]*10 unidades[\s\S]*Ref 0,15[\s\S]*por unidad/.test(await page.textContent("#prepKpis")), "una masa con 1 kg de harina que rinde 10 unidades sale a Ref 0,15 cada una");
    await page.click("#prepSave"); await page.waitForTimeout(400);
    ok(/Masa de prueba1 ingrediente · sin usar todavía10 unidadesRef 1,50/.test(await page.textContent("#prepList")), "la preparación nueva aparece en la lista");
    await page.click("#prepClose");
    await page.click("#addPrep"); await page.waitForSelector("#prepDlg[open]");
    await page.fill("#prepName", "azúcar"); await page.fill("#prepQty", "1"); await page.fill("#prepLines .line[data-i='0'] .li-qty", "5");
    await page.click("#prepSave"); await page.waitForTimeout(300);
    ok(/Ya hay un insumo/.test(await page.textContent("#prepErr")) && await page.isVisible("#prepDlg[open]"), "si el nombre ya existe lo dice y no cierra");
    await page.click("#prepClose");
    await page.click('#tabs [data-tab="inventario"]'); await page.waitForTimeout(200);
    ok(!/Salsa de la casa|Masa de prueba/.test(await page.textContent("#invStock")) && /Azúcar/.test(await page.textContent("#invStock")),
      "el inventario no lleva preparaciones (se descuentan sus ingredientes)");

    // Carta › Recetas: una receta puede usar una preparación; Carta › Platos: lo que vende y lo que deja
    await page.click('#secs [data-sec="carta"]'); await page.click('#tabs [data-tab="recetas"]'); await page.waitForTimeout(400);
    await page.click('#recList tr[data-dish] >> text=Gyozas'); await page.waitForSelector("#recDlg[open]");
    const rl = await page.evaluate(() => [...document.querySelectorAll("#recLines .line[data-i]")].map((r) => r.querySelector(".li-ing").selectedOptions[0].textContent + " " + r.querySelector(".cost").textContent));
    ok(rl.join(" | ") === "Harina de trigo Ref 0,12 | Cerdo molido Ref 0,36 | Salsa de la casa Ref 0,06", "la receta usa la preparación con su costo (30 ml de salsa = Ref 0,06): " + rl.join(" | "));
    ok(await page.$eval("#recLines .li-ing", (s) => [...s.querySelectorAll("optgroup")].map((g) => g.label).join(",")) === "Insumos,Preparaciones", "al elegir ingrediente, las preparaciones salen aparte");
    await page.click("#recClose");
    ok(/Gyozas/.test(await page.textContent("#meList")) && /Ganancia de los platos/.test(await page.textContent("#meKpis")), "muestra la rentabilidad del menú con lo vendido");
    const filaMe = async (n) => (await page.locator("#meList tr[data-dish]", { hasText: n }).first().textContent()) || "";
    ok(/^Entradas · 50 vendidos/.test((await page.textContent("#meList tr.grp")).trim()) && /Estrella/.test(await filaMe("Gyozas")) && /Vende poco y deja poco/.test(await filaMe("Imo mochi")),
      "compara cada plato con los de su categoría: entre las entradas, Gyozas es estrella e Imo mochi vende poco y deja poco");
    ok(!/Agua/.test(await page.textContent("#meList")) && /30 de 80 platos/.test(await page.textContent("#meKpis")),
      "el agua no se clasifica: le falta el precio de compra (cuenta en «sin receta o sin precio»)");
    ok(/falta precio/.test(await page.locator("#recList tr[data-dish]", { hasText: "Agua" }).first().textContent()), "en el costo por receta, el agua dice «falta precio»");
    // Carta › Platos (antes el Panel de la carta): la lista con precio, % de costo y lo vendido
    await page.click('#tabs [data-tab="platos"]'); await page.waitForTimeout(300);
    const nPl = await page.evaluate(() => window.__MENU.dishes.length);
    ok((await page.$$("#plList .dish-row")).length === nPl, "Carta › Platos lista los " + nPl + " platos de la carta");
    const gyRow = page.locator("#plList .dish-row", { hasText: "Gyozas" }).first();
    ok(/12 %/.test(await gyRow.textContent()) && /40 vend\./.test(await gyRow.textContent()) && /sin receta/.test(await page.locator("#plList .dish-row", { hasText: "Asuka Corn Dog" }).first().textContent()),
      "al lado del precio: el % de costo de la receta (Gyozas 12 %), lo vendido (40) y «sin receta» donde falta");
    await gyRow.locator("input.price").fill("6"); await gyRow.locator("input.price").press("Tab"); await page.waitForTimeout(300);
    ok(await page.evaluate(() => window.__G.calls.some((c) => c.table === "dishes" && c.op === "update" && c.value.price === 6)) && /10 %/.test(await gyRow.textContent()) && !/12 %/.test(await gyRow.textContent()),
      "cambiar el precio lo guarda y recalcula el % de costo en la misma fila (a Ref 6: 10 %)");
    await gyRow.locator("input.avail").uncheck(); await page.waitForTimeout(300);
    ok(await page.evaluate(() => window.__G.calls.some((c) => c.table === "dishes" && c.op === "update" && c.value.available === false)), "desmarcar «Disponible» lo muestra agotado");
    await gyRow.locator("button.edit").click(); await page.waitForSelector("#plDlg[open]");
    ok(await page.inputValue("#plName") === "Gyozas" && await page.inputValue("#plPrice") === "6", "«Editar» abre el plato con su nombre y precio");
    await page.fill("#plDesc", "Empanaditas japonesas"); await page.click("#plSave"); await page.waitForTimeout(400);
    ok(await page.evaluate(() => window.__G.calls.some((c) => c.table === "dishes" && c.op === "update" && c.value.description === "Empanaditas japonesas" && c.value.name === "Gyozas")) && !(await page.isVisible("#plDlg")),
      "guardar el plato lo actualiza y cierra la ventana");
    await page.click("#plNew"); await page.waitForSelector("#plDlg[open]");
    await page.fill("#plName", "Ramen de prueba"); await page.click("#plAddPG");
    await page.locator("#plVars .vp").nth(0).fill("8"); await page.locator("#plVars .vp").nth(1).fill("12"); await page.click("#plSave"); await page.waitForTimeout(400);
    ok(await page.evaluate(() => window.__G.calls.some((c) => c.table === "dishes" && c.op === "insert" && c.value.name === "Ramen de prueba" && c.value.price === 8 && c.value.variants.length === 2)),
      "«+ Nuevo plato» con tamaños Peq / Gr guarda el plato con el precio menor (Ref 8)");
    ok((await page.$$("#plCats .cat-row")).length === (await page.evaluate(() => window.__MENU.categories.length)) && !!(await page.$("#qrBox svg")),
      "en la misma pestaña están las categorías y el código QR de la carta");
    await page.selectOption("#meDays", "hist"); await page.waitForTimeout(400);
    ok(/500 platos del sistema anterior \(hasta el 06\/11\/2026\) y 80 de la caja/.test(await page.textContent("#mePeriod")) && /Gyozas540/.test(await page.textContent("#meList")),
      "«2 años» suma lo vendido en el sistema anterior y en la caja (500 + 40 gyozas)");
    ok(await page.evaluate(() => window.__G.calls.filter((c) => c.rpc === "menu_sales").pop().args.p_from) === "2026-11-07",
      "de la caja solo pide lo vendido después del último día del sistema anterior (no cuenta dos veces)");
    ok(/540 vend\./.test(await page.locator("#plList .dish-row", { hasText: "Gyozas" }).first().textContent()), "lo vendido en la lista sigue el período elegido (2 años: 540 gyozas)");

    // Clientes › Clientes: posibles repetidos y unir en el marcado
    await page.click('#secs [data-sec="clientes"]'); await page.click('#tabs [data-tab="clientes"]'); await page.waitForSelector("#repList .rep", { timeout: 5000 });
    ok(/Misma cédula · 2 clientes/.test(await page.textContent("#repList")) && /Ana P\./.test(await page.textContent("#repList")), "Clientes muestra los posibles repetidos (misma cédula escrita distinto)");
    await page.click('#repList [data-unir="0"]'); await page.waitForTimeout(400);
    ok(await page.evaluate(() => { const c = window.__G.calls.filter((x) => x.rpc === "gestion_unir_clientes"); return c.length === 1 && c[0].args.p_queda === 21 && c[0].args.p_sale === 22; })
       && /No hay clientes repetidos/.test(await page.textContent("#repList")), "«Unir en el marcado» une a Ana P. en Ana Pérez (la que tiene más pedidos) y la lista queda limpia");
    // Las 7 secciones, cada dato en un solo lugar
    ok((await page.$$eval("#secs [data-sec]", (x) => x.map((b) => b.dataset.sec).join(","))) === "inicio,dinero,carta,cocina,equipo,clientes,ajustes", "Gestión tiene 7 secciones: Inicio, Dinero, Carta, Cocina, Equipo, Clientes y Ajustes");
    // Dinero › Ganancia: el estado de resultados, el costo por área, el punto de equilibrio y lo que se gana
    await page.click('#secs [data-sec="dinero"]'); await page.click('#tabs [data-tab="resumen"]'); await page.waitForTimeout(200);
    ok(await page.isVisible("#salesResult") && await page.isVisible("#byArea") && await page.isVisible("#breakeven") && !!(await page.$('[data-panel="resumen"] #histProfit')) && /Costo del mes/.test(await page.textContent("#kpis")),
      "Ganancia junta el estado de resultados, el costo por área, el punto de equilibrio y lo que se gana");
    // Dinero › Ventas: los pagos de Binance o PayPal sin comprobar
    await page.click('#tabs [data-tab="ventas"]'); await page.waitForTimeout(300);
    ok(await page.isVisible("#pagosCard") && /Binance[\s\S]*Ref 20,00[\s\S]*BN-778[\s\S]*Ana/.test(await page.textContent("#pagosList")) && !(await page.isVisible("#sIva")),
      "Ventas muestra el pago de Binance sin comprobar (Ref 20, ref. BN-778, cobró Ana) y ya no tiene los ajustes");
    // Solo el dueño lo da por bueno a mano, aquí (29/11): «Llegó» pregunta y lo confirma en la base
    await page.click('#pagosList [data-pago="1"]'); await page.waitForTimeout(300);
    ok(await page.evaluate(() => window.__G.calls.some((c) => c.rpc === "pos_payment_verify_owner" && c.args.p_payment === 1)),
      "«Llegó» confirma a mano el pago (solo la cuenta del dueño puede)");
    // Equipo › Servicio y bonos: calificación por mesonero; Equipo › Cuentas
    await page.click('#secs [data-sec="equipo"]'); await page.click('#tabs [data-tab="servicio"]'); await page.waitForTimeout(300);
    ok(await page.isVisible("#mesCard") && /Nami/.test(await page.textContent("#opMes")) && /3,5 ★/.test(await page.textContent("#opMes")), "Servicio y bonos muestra la calificación por mesonero");
    await page.click('#tabs [data-tab="cuentas"]'); await page.waitForTimeout(200);
    ok(await page.isVisible("#svcTabs") && !(await page.isVisible("#svcLiq")), "Cuentas del personal tiene su propia pestaña en Equipo");
    // Inicio › Panel: «Ver más →» lleva al detalle
    await page.click('#secs [data-sec="inicio"]'); await page.waitForTimeout(300);
    await page.click('#iniInd a[data-go="platos"]'); await page.waitForTimeout(300);
    ok(await page.isVisible('#tabs [data-tab="platos"].on') && await page.isVisible('#secs [data-sec="carta"].on'), "«Ver más →» de los platos lleva a Carta › Platos");
    // El enlace viejo del Panel de la carta lleva a Carta › Platos
    await page.goto("http://localhost:8798/admin.html"); await page.waitForURL(/gestion\.html#platos$/, { timeout: 5000 });
    await page.waitForSelector("#app:not(.hidden)", { timeout: 8000 }); await page.waitForTimeout(300);
    ok(await page.isVisible('#tabs [data-tab="platos"].on') && (await page.$$("#plList .dish-row")).length > 0, "admin.html (el Panel de la carta) lleva a Gestión › Carta › Platos");
  } catch (e) {
    fallos++; console.log("FALLÓ: " + e.message.split("\n")[0]);
  }
  ok(errores.length === 0, "sin errores de JavaScript" + (errores.length ? ": " + errores.join(" | ") : ""));
  await browser.close(); server.close();
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE GESTIÓN PASARON");
})();
