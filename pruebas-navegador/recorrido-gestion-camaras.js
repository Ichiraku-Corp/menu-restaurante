// Recorre Gestión › Ajustes › Cámaras («Lo que ven las cámaras») en un navegador real con el Supabase falso (gestion-falso.js):
// sin la función en la base, sin lecturas, con una semana de lecturas inventadas (fichas, mesas ocupadas por hora en Edo y Tokio,
// platos en el pase por hora y las mesas ocupadas sin cuenta, con su foto), y sin permiso.
// Uso: node pruebas-navegador/recorrido-gestion-camaras.js   (CAPTURAS=carpeta guarda las capturas para aprobar)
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
// Captura de un elemento con la página arriba del todo (así la barra fija de pestañas no lo tapa)
async function foto(page, sel, nombre) {
  if (!CAPTURAS) return;
  await page.evaluate(() => window.scrollTo(0, 0));
  const b = await page.locator(sel).boundingBox();
  await page.screenshot({ path: path.join(CAPTURAS, nombre), fullPage: true, clip: { x: Math.max(0, b.x - 6), y: Math.max(0, b.y - 6), width: b.width + 12, height: b.height + 12 } });
}

// Una semana inventada: Tokio (8 mesas) se llena a la 1 y a las 8; Edo (5 mesas) más tranquilo y sin lecturas a las 4;
// el pase se llena a la 1 y a las 8. Las horas son de Venezuela.
const DATOS = `
(function () {
  var hoy = new Date(Date.now() - 10 * 3600e3).toISOString().slice(0, 10);
  var dia = function (k) { return new Date(Date.parse(hoy + "T12:00:00Z") - k * 864e5).toISOString().slice(0, 10); };
  var r1 = function (x) { return Math.round(x * 10) / 10; };
  var TOKIO = { 11: 1.2, 12: 3.5, 13: 6.8, 14: 5.1, 15: 2.0, 16: 1.4, 17: 2.2, 18: 3.9, 19: 6.1, 20: 7.4, 21: 5.0, 22: 2.1 };
  var EDO = { 11: 0.4, 12: 1.6, 13: 3.9, 14: 2.8, 15: 1.0, 17: 0.8, 18: 1.9, 19: 3.2, 20: 4.1, 21: 2.6, 22: 0.9 };
  var PASE = { 11: 0.3, 12: 1.1, 13: 3.2, 14: 2.0, 15: 0.6, 16: 0.2, 17: 0.4, 18: 1.2, 19: 2.6, 20: 4.1, 21: 2.2, 22: 0.7 };
  function salon(m, tot) { return Object.keys(m).map(Number).map(function (h) { var v = m[h];
    return { hora: h, lecturas: 7, mesas_ocupadas: v, mesas_ocupadas_max: Math.min(tot, Math.ceil(v + 1)), personas: r1(v * 2.6), personas_max: Math.ceil(v * 2.6 + 3),
             clientes_esperando: r1(v >= tot * 0.8 ? 1.4 : 0.1), clientes_esperando_max: v >= tot * 0.8 ? 3 : 1, mesas_con_cuenta: r1(Math.max(0, v - (h === 13 || h === 20 ? 0.6 : 0.1))),
             veces_sin_cuenta: h === 13 || h === 20 ? 1 : 0 }; }); }
  window.__CAM = {
    vacio: { hoy: hoy, desde: dia(6), hasta: hoy, dias: 7, lecturas: 0, sin_cuenta: [], sin_cuenta_total: 0, camaras: [
      { id: 1, nombre: "Edo", area: "salon", salon: "Edo", revisar_cada_min: null, mesas_total: 5, lecturas: 0, veces_sin_cuenta: 0, horas: [], mas_lleno: null, mas_esperando: null },
      { id: 2, nombre: "Tokio", area: "salon", salon: "Tokio", revisar_cada_min: null, mesas_total: 8, lecturas: 0, veces_sin_cuenta: 0, horas: [], mas_lleno: null, mas_esperando: null },
      { id: 3, nombre: "Cocina", area: "cocina", salon: null, revisar_cada_min: null, mesas_total: null, lecturas: 0, veces_sin_cuenta: null, horas: [], mas_lleno: null, mas_esperando: null }] },
    semana: { hoy: hoy, desde: dia(6), hasta: hoy, dias: 7, lecturas: 245, sin_cuenta_total: 4, camaras: [
      { id: 1, nombre: "Edo", area: "salon", salon: "Edo", revisar_cada_min: null, mesas_total: 5, lecturas: 77, veces_sin_cuenta: 2, horas: salon(EDO, 5),
        mas_lleno: { at: dia(1) + "T00:10:00Z", dia: dia(1), hora: "20:10", mesas_ocupadas: 5, personas: 14, clientes_esperando: 1 }, mas_esperando: { at: "x", dia: dia(1), hora: "20:10", clientes_esperando: 1 } },
      { id: 2, nombre: "Tokio", area: "salon", salon: "Tokio", revisar_cada_min: null, mesas_total: 8, lecturas: 84, veces_sin_cuenta: 2, horas: salon(TOKIO, 8),
        mas_lleno: { at: "x", dia: dia(2), hora: "13:20", mesas_ocupadas: 8, personas: 23, clientes_esperando: 3 }, mas_esperando: { at: "x", dia: dia(2), hora: "13:20", clientes_esperando: 3 } },
      { id: 3, nombre: "Cocina", area: "cocina", salon: null, revisar_cada_min: null, mesas_total: null, lecturas: 84, veces_sin_cuenta: null,
        horas: Object.keys(PASE).map(Number).map(function (h) { return { hora: h, lecturas: 7, platos_en_pase: PASE[h], platos_en_pase_max: Math.ceil(PASE[h] + 2), personas_trabajando: 3.0 }; }),
        mas_lleno: { at: "x", dia: dia(3), hora: "20:40", platos_en_pase: 6 }, mas_esperando: null }],
      sin_cuenta: [
        { at: "x", dia: dia(1), hora: "20:10", camara: "Tokio", salon: "Tokio", mesas_ocupadas: 8, mesas_con_cuenta: 6, diferencia: 2, resumen: "Las ocho mesas con clientes; en una todavía no hay platos ni vasos.", foto: "2026-12/911-0a1b2c3d4e5f6a7b.jpg" },
        { at: "x", dia: dia(1), hora: "13:30", camara: "Edo", salon: "Edo", mesas_ocupadas: 4, mesas_con_cuenta: 3, diferencia: 1, resumen: "Cuatro mesas ocupadas y una pareja recién sentada junto a la ventana.", foto: "2026-12/905-1a2b3c4d5e6f7a8b.jpg" },
        { at: "x", dia: dia(2), hora: "13:20", camara: "Tokio", salon: "Tokio", mesas_ocupadas: 8, mesas_con_cuenta: 7, diferencia: 1, resumen: "Salón lleno y tres clientes esperando en la puerta.", foto: null },
        { at: "x", dia: dia(4), hora: "20:00", camara: "Edo", salon: "Edo", mesas_ocupadas: 5, mesas_con_cuenta: 4, diferencia: 1, resumen: "Todas las mesas ocupadas.", foto: null }] }
  };
  // La foto: un JPEG liso hecho aquí mismo (mesas de colores, sin personas)
  var cv = document.createElement("canvas"); cv.width = 640; cv.height = 360;
  var g = cv.getContext("2d"); g.fillStyle = "#e9dfd3"; g.fillRect(0, 0, 640, 360); g.fillStyle = "#8a6a4f";
  [[60, 80], [250, 80], [440, 80], [60, 220], [250, 220], [440, 220]].forEach(function (p) { g.fillRect(p[0], p[1], 140, 70); });
  window.__JPEG = cv.toDataURL("image/jpeg", 0.8);
})();`;

(async () => {
  await new Promise((r) => server.listen(8826, r));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: CAPTURAS ? 2 : 1 });
  const page = await ctx.newPage();
  const errores = []; page.on("pageerror", (e) => errores.push(e.message));
  const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
  await page.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "gestion-falso.js"), "utf8") }));
  await page.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
  const S = (fn, a) => page.evaluate(fn, a);
  const usar = async (k) => {   // lo que devuelve cam_indicadores desde ahora (y se vuelve a pedir)
    await S((kk) => { window.__RPC = window.__RPC || {}; window.__G.calls = window.__G.calls.filter((c) => c.rpc !== "cam_indicadores");
      window.__RPC.cam_indicadores = function (a) { window.__G.calls.push({ rpc: "cam_indicadores", args: a });
        if (kk === "permiso") throw { message: "Sin permiso" };
        return JSON.parse(JSON.stringify(window.__CAM[kk])); }; }, k);
    await page.click("#camRefresh"); await page.waitForTimeout(250);
  };

  try {
    await page.goto("http://localhost:8826/gestion.html");
    await page.waitForSelector("#app:not(.hidden)", { timeout: 8000 });
    await S(new Function(DATOS));
    await page.click('#secs [data-sec="ajustes"]');
    ok(await page.isVisible('#tabs [data-tab="camaras"]') && !(await page.isVisible('#tabs [data-tab="ventas"]')), "«Cámaras» es una pestaña de Ajustes");
    await page.click('#tabs [data-tab="camaras"]');
    await page.waitForFunction(() => !/Cargando/.test(document.getElementById("camRango").textContent), null, { timeout: 4000 });
    ok(/ejecuta supabase\/camaras\.sql/.test(await page.textContent("#camRango")), "sin la función en la base: dice qué ejecutar");

    // Sin lecturas: un mensaje corto y amable, y que la revisión automática está apagada
    await usar("vacio");
    const vacio = (await page.textContent("#camBody")).replace(/\s+/g, " ");
    ok(/Todavía no hay lecturas\. Cuando Nex mire el salón o la cocina/.test(vacio) && !(await page.locator("#camBody .vh-grid").count()),
      "sin lecturas: lo dice con calma y no dibuja gráficos vacíos");
    ok(/Edo \(salón Edo, 5 mesas\)/.test(vacio) && /Tokio \(salón Tokio, 8 mesas\)/.test(vacio) && /Cocina \(pase de cocina\)/.test(vacio)
      && /La revisión automática está apagada en todas/.test(vacio), "y qué cámaras entran y que nada se revisa solo (" + vacio.slice(-160) + ")");
    ok(/los últimos 7 días, con hoy\) · 0 lecturas de Nex/.test(await page.textContent("#camRango")), "el rango de días arriba");
    ok((await S(() => window.__G.calls.filter((c) => c.rpc === "cam_indicadores").length)) === 1, "pide los números una vez por toque");
    await foto(page, "#camInd", "camaras-sin-lecturas.png");

    // Con una semana de lecturas inventadas
    await usar("semana");
    await page.waitForSelector("#camSalon .vh-grid", { timeout: 3000 });
    const fichas = await S(() => [...document.querySelectorAll("#camBody .indg .kpi")].map((k) => ({ lb: k.querySelector("span").textContent, v: k.querySelector("b").textContent,
      neg: k.querySelector("b").classList.contains("neg"), s: (k.querySelector("small") || { textContent: "" }).textContent })));
    ok(fichas.map((f) => f.lb).join(",") === "Más lleno,Clientes esperando,Pase de cocina,Mesas sin cuenta", "cuatro fichas como las de Inicio (" + fichas.map((f) => f.lb).join(", ") + ")");
    ok(fichas[0].v === "8 de 8" && /^mesas ocupadas · Tokio, (dom|lun|mar|mié|jue|vie|sáb) \d\d\/\d\d a las 13:20$/.test(fichas[0].s), "lo más lleno: Tokio con 8 de 8 mesas (" + fichas[0].s + ")");
    ok(fichas[1].v === "3" && /Tokio/.test(fichas[1].s) && fichas[2].v === "6 platos" && /20:40/.test(fichas[2].s), "3 clientes esperando y 6 platos en el pase, con cuándo");
    ok(fichas[3].v === "4 veces" && fichas[3].neg, "4 veces con mesas sin cuenta, en rojo");
    const mapa = await S(() => ({ filas: [...document.querySelectorAll("#camSalon .vh-grid .dy")].map((x) => x.textContent),
      horas: [...document.querySelectorAll("#camSalon .vh-grid .hd")].map((x) => x.textContent).join(","),
      celdas: document.querySelectorAll("#camSalon .vh-grid .c").length,
      tokio20: document.querySelector('#camSalon .c[data-k="1-20"]').className, tokio11: document.querySelector('#camSalon .c[data-k="1-11"]').className,
      edo16: document.querySelector('#camSalon .c[data-k="0-16"]').className }));
    ok(mapa.filas.join(",") === "Edo,Tokio" && mapa.horas === "11,12,13,14,15,16,17,18,19,20,21,22" && mapa.celdas === 24,
      "mesas ocupadas por hora: Edo y Tokio, de las 11 a las 22 (" + mapa.horas + ")");
    ok(/\bl5\b/.test(mapa.tokio20) && /\bl1\b/.test(mapa.tokio11) && /\bnd\b/.test(mapa.edo16),
      "más oscuro cuanto más lleno (Tokio a las 8: 7,4 de 8) y una hora sin lecturas se ve distinta (Edo a las 4)");
    await foto(page, "#camInd", "camaras-con-lecturas.png");
    await page.hover('#camSalon .c[data-k="1-13"]');
    const tip = await page.textContent("#camSalon .tip");
    ok(/Tokio · 13:00 a 14:00/.test(tip) && /6,8 de 8 mesas ocupadas en promedio \(hasta 8\)/.test(tip) && /En la caja: 6,2 con cuenta abierta/.test(tip) && /7 lecturas/.test(tip),
      "al pasar por un cuadro dice el promedio, lo máximo, la caja y cuántas lecturas (" + tip + ")");
    await foto(page, "#camInd", "camaras-con-lecturas-tooltip.png");
    await page.mouse.move(0, 0);
    ok((await page.locator("#camPase0 svg path.real").count()) === 12, "el pase: una barra por hora");
    await page.hover('#camPase0 .hit[data-i="9"]');
    ok(/20:00 a 21:00/.test(await page.textContent("#camPase0 .tip")) && /4,1 platos esperando en promedio \(hasta 7\)/.test(await page.textContent("#camPase0 .tip")),
      "al pasar por una barra dice cuántos platos esperaron a esa hora");
    await page.mouse.move(0, 0);
    await page.click("#camSalon details.tview summary");
    ok(/Tokio \(8 mesas\)/.test(await page.textContent("#camSalon .tbl")) && /6,8/.test(await page.textContent("#camSalon .tbl")), "los números también en tabla (sin depender del color)");
    const filas = await S(() => [...document.querySelectorAll("#camSin tbody tr")].map((tr) => [...tr.cells].map((td) => td.textContent.trim()).join(" ").replace(/\s+/g, " ")));
    ok(filas.length === 4 && /20:10 Tokio 8 6 ! 2 ?8 ocupadas, 6 con cuenta/.test(filas[0]) && /Ver foto/.test(filas[0]) && !/Ver foto/.test(filas[2]),
      "las mesas sin cuenta: cuándo, salón, ocupadas, con cuenta y cuántas sin cuenta; con foto si todavía está (" + filas[0] + ")");
    ok(/Puede ser normal si se acaban de sentar/.test(await page.textContent("#camSin")), "avisa que puede ser normal y que se compare con la foto");
    await S(() => { var c = window.supabase.createClient(), f0 = c.storage.from;
      c.storage.from = function (b) { var x = f0(b), u0 = x.createSignedUrl; x.createSignedUrl = function (p, s) { return u0(p, s).then(function () { return { data: { signedUrl: window.__JPEG }, error: null }; }); }; return x; }; });
    await page.click('#camSin [data-camfoto="0"]');
    await page.waitForSelector("#camFotoDlg[open]", { timeout: 3000 });
    const dlg = await S(() => ({ tit: document.getElementById("camFotoTit").textContent, src: document.getElementById("camFotoImg").src.slice(0, 23),
      pedida: window.__G.calls.filter((c) => c.storage === "camaras").map((c) => [c.path, c.secs]) }));
    ok(/^Tokio · (dom|lun|mar|mié|jue|vie|sáb) \d\d\/\d\d 20:10$/.test(dlg.tit) && dlg.src === "data:image/jpeg;base64," && JSON.stringify(dlg.pedida) === '[["2026-12/911-0a1b2c3d4e5f6a7b.jpg",300]]',
      "«Ver foto» abre la foto de ese momento con un enlace de 5 minutos del bucket privado (" + dlg.tit + ")");
    await foto(page, "#camFotoDlg", "camaras-foto.png");
    await page.click("#camFotoX");

    // En el teléfono
    await page.setViewportSize({ width: 390, height: 844 });
    await usar("semana");
    const ancho = await S(() => ({ doc: document.documentElement.scrollWidth, vista: window.innerWidth }));
    ok(ancho.doc <= ancho.vista + 1, "en el teléfono la página no se sale de lado (" + ancho.doc + " de " + ancho.vista + ")");
    const sinTapar = await S(() => [...document.querySelectorAll("#camSin tbody tr")][0].querySelector(".pill").getBoundingClientRect().right <= document.querySelector("#camSin .scroll").getBoundingClientRect().right);
    ok(sinTapar, "en el teléfono se ve cuántas mesas sin cuenta sin deslizar la tabla");
    ok((await S(() => document.querySelector("#camSalon .vh-scroll").scrollWidth <= document.querySelector("#camSalon .vh-scroll").clientWidth)), "y las 12 horas del salón caben sin deslizar");
    await foto(page, "#camInd", "camaras-telefono.png");

    // Sin permiso (la base lo comprueba): lo dice y no muestra números
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.reload(); await page.waitForSelector("#app:not(.hidden)", { timeout: 8000 }); await S(new Function(DATOS));
    await page.waitForFunction(() => !/Cargando/.test(document.getElementById("camRango").textContent), null, { timeout: 4000 });
    await usar("permiso");
    ok(/No se pudo cargar: Sin permiso/.test(await page.textContent("#camRango")) && !(await page.locator("#camBody .kpi").count()), "sin permiso: lo dice y no hay números");
    ok(errores.length === 0, "sin errores de JavaScript" + (errores.length ? ": " + errores.join(" | ") : ""));
  } catch (e) {
    fallos++; console.log("FALLÓ: " + e.message);
  } finally {
    await browser.close(); server.close();
  }
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODO EL RECORRIDO DE LAS CÁMARAS EN GESTIÓN PASÓ");
})();
