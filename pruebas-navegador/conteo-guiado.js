// Conteo guiado de inventario (Inventario parte 2, hito B; Edgar, 14/12) en la tablet de caja, con el Supabase falso.
// Caja › «Conteo de inventario»: la zona, uno por uno (paquetes cerrados + lo abierto, con el teclado grande; «No hay»,
// «No lo encuentro», el lugar), el resumen (no encontrados y diferencias) y «Guardar conteo». También: seguir un conteo
// que quedó a medias, el aviso de ventas con la caja abierta y el teléfono (Caja 3).
// Uso: node pruebas-navegador/conteo-guiado.js   (CAPTURA=<carpeta> guarda las capturas)
"use strict";
const fs = require("fs");
const path = require("path");
const http = require("http");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const CAP = process.env.CAPTURA || "";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
});

let fallos = 0;
function ok(cond, msg) { if (cond) console.log("ok: " + msg); else { fallos++; console.log("FALLÓ: " + msg); } }

(async () => {
  await new Promise((r) => server.listen(8811, r));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  page.on("dialog", (d) => d.accept().catch(() => {}));
  const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
  await page.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8") }));
  const S = (fn, arg) => page.evaluate(fn, arg);
  const pin = async (code) => { for (const k of code) await page.click(`#pad [data-k="${k}"]`); };
  const cap = async (nombre) => { if (CAP) await page.screenshot({ path: path.join(CAP, nombre + ".png") }); };
  const txt = (sel) => page.textContent(sel).catch(() => "");
  const tecla = async (k) => { await page.click(`#cntCuerpo [data-cnt="tecla"][data-k="${k}"]`); };
  const boton = async (a) => { await page.click(`#cntCuerpo [data-cnt="${a}"]`); await page.waitForTimeout(120); };
  const titulo = () => txt("#cntCuerpo h1");
  const abrirConteo = async () => {
    await page.click("#btnCaja"); await page.waitForSelector("#cashDlg[open]", { timeout: 4000 });
    await page.click("#invCount"); await page.waitForSelector("#cntDlg[open] .cnt-zonas", { timeout: 4000 });
  };
  const cerrarTodo = async () => {
    await page.evaluate(() => { ["cntDlg", "cashDlg"].forEach((id) => { const d = document.getElementById(id); if (d && d.open) d.close(); }); });
  };

  try {
    if (CAP) fs.mkdirSync(CAP, { recursive: true });
    await page.goto("http://localhost:8811/pos.html");
    await page.fill("#devEmail", "tablet@ejemplo.test"); await page.fill("#devPass", "x"); await page.click("#device button");
    await pin("2222"); await page.waitForSelector("#tablesView:not(.hidden)", { timeout: 5000 });

    // ---------------------------------------------------------------- 1) Elegir la zona
    await abrirConteo();
    const zonas = await txt("#cntCuerpo .cnt-zonas");
    ok(/Cocina/.test(zonas) && /6 insumos/.test(zonas) && /Contado: 2 de 6/.test(zonas) && /Afuera/.test(zonas) && /2 productos/.test(zonas) && /Contado: 1 de 2/.test(zonas),
      "la tablet muestra las dos zonas, con cuántos hay y cuántos ya se llevan");
    ok(!(await page.isVisible("#cntCuerpo .cnt-aviso.warn")), "con la caja cerrada no avisa de ventas");
    ok(!(await page.isVisible("#listDlg[open]")), "ya no abre la lista larga de antes");
    await cap("1-zonas");

    // ---------------------------------------------------------------- 2) Uno por uno
    await page.click('#cntCuerpo [data-cnt="zona"][data-zona="cocina"]'); await page.waitForSelector("#cntCuerpo .cnt-pad", { timeout: 4000 });
    ok((await titulo()) === "Aceite de sésamo" && /1 de 6/.test(await txt("#cntCuerpo .cnt-n")) && /Nevera/.test(await txt("#cntCuerpo .cnt-prog .lugar")),
      "empieza por el primero de la nevera, «1 de 6»");
    ok(/Paquetes cerrados \(de 400 ml\)/.test(await txt("#cntCuerpo .cnt-campos")) && /Abierto o suelto \(en ml\)/.test(await txt("#cntCuerpo .cnt-campos")),
      "pide paquetes cerrados (de 400 ml) y lo abierto en ml");
    ok(!(await S(() => document.getElementById("cntCuerpo").textContent.match(/sistema/i))), "a ciegas: mientras cuenta no ve lo que dice el sistema");
    await boton("mas"); await boton("mas");
    await page.click('#cntCuerpo [data-cnt="campo"][data-campo="suelto"]'); await tecla("1"); await tecla("5"); await tecla("0");
    ok(/950 ml/.test(await txt("#cntCuerpo .cnt-tot")) && /2 × 400 ml \+ 150 ml/.test(await txt("#cntCuerpo .cnt-tot")),
      "2 paquetes con el «+» y 150 con el teclado: «Hay en total 950 ml»");
    await cap("2-uno-por-uno");
    await boton("sig"); await page.waitForTimeout(150);
    ok(await S(() => { const a = window.__anotados[0]; return a.ing === 11 && a.estado === "contado" && a.cerrados === 2 && a.suelto === 150 && a.total === 950; }),
      "«Siguiente» lo anota en la base al momento (2 cerrados + 150 = 950)");
    ok((await titulo()) === "Queso crema", "y pasa al siguiente");
    // Queso: 1 kg cerrado y 0,2 abierto con la coma
    await tecla("1"); await page.click('#cntCuerpo [data-cnt="campo"][data-campo="suelto"]'); await tecla(","); await tecla("2");
    ok(/1,2 kg/.test(await txt("#cntCuerpo .cnt-tot")), "con la coma: 1 cerrado + 0,2 = 1,2 kg");
    await boton("sig");
    ok((await titulo()) === "Mozarrela" && /Congelador/.test(await txt("#cntCuerpo .cnt-prog .lugar")), "la ronda sigue por lugar: después de la nevera, el congelador");
    await boton("noesta");
    ok((await titulo()) === "Wakame" && await S(() => window.__anotados.slice(-1)[0].estado === "no_encontrado"), "«No lo encuentro» lo anota así y sigue");
    await boton("nohay");
    ok(await S(() => { const a = window.__anotados.slice(-1)[0]; return a.ing === 14 && a.estado === "contado" && a.total === 0; }), "«No hay (0)» lo anota en 0");
    ok((await titulo()) === "Huevos" && /¿Cuántas unidades hay\?/.test(await txt("#cntCuerpo .cnt-campos")) && !(await page.isVisible('#cntCuerpo [data-cnt="mas"]')),
      "lo que se compra por unidad suelta pide un solo número");
    await tecla("3"); await tecla("0"); await page.click('#cntCuerpo [data-cnt="lugar"][data-lugar="nevera"]');
    ok(await page.isVisible('#cntCuerpo .cnt-chip.on[data-lugar="nevera"]'), "se le puede decir dónde está");
    await boton("sig");
    ok(await S(() => { const a = window.__anotados.slice(-1)[0]; return a.ing === 16 && a.total === 30 && a.lugar === "nevera"; }), "30 huevos, y el lugar queda para la próxima ronda");
    ok((await titulo()) === "Palillo de banderilla" && /Terminar/.test(await txt('#cntCuerpo [data-cnt="sig"]')), "en el último, el botón dice «Terminar»");
    await boton("sig");
    ok(/Escribe cuánto hay/.test(await txt("#cntErr")) && (await titulo()) === "Palillo de banderilla", "sin escribir nada no avanza: pide cuánto hay o «No hay»");
    await boton("atras");
    ok((await titulo()) === "Huevos" && /30/.test(await txt("#cntCuerpo .cnt-inp .box")), "«Anterior» vuelve con lo que ya se anotó");
    await boton("sig");
    ok((await titulo()) === "Palillo de banderilla", "y «Siguiente» vuelve al que faltaba");
    await boton("mas"); await boton("sig"); await page.waitForSelector("#cntCuerpo .cnt-res", { timeout: 4000 });

    // ---------------------------------------------------------------- 3) Resumen
    const res = await txt("#cntCuerpo");
    ok(/listo para guardar/.test(res) && /5\s*de 6 contados/.test(res.replace(/\s+/g, " ")) && /No los encontraron/.test(res) && /Mozarrela/.test(res),
      "el resumen: 5 de 6 contados y el que no encontraron");
    ok(/Diferencias grandes/.test(res) && /Queso crema/.test(res) && /sistema 3 kg · contado 1,2 kg/.test(res),
      "las diferencias grandes con el sistema, solo de lo que ya se llevaba (queso: sistema 3 kg, contado 1,2)");
    await cap("3-resumen");
    await boton("buscar");
    ok((await titulo()) === "Mozarrela", "«Contar ese ahora» lleva al que no encontraron");
    await boton("mas"); await boton("mas");
    ok(/Terminar/.test(await txt('#cntCuerpo [data-cnt="sig"]')), "en ese repaso, el último que faltaba dice «Terminar»");
    await boton("sig"); await page.waitForSelector("#cntCuerpo .cnt-res", { timeout: 4000 });
    ok(/6\s*de 6 contados/.test((await txt("#cntCuerpo")).replace(/\s+/g, " ")) && !/No los encontraron/.test(await txt("#cntCuerpo")),
      "contado lo que faltaba, el resumen queda en 6 de 6");
    await boton("guardar"); await page.waitForFunction(() => !document.getElementById("cntDlg").open, null, { timeout: 4000 });
    ok(await S(() => window.__conteoGuardado && window.__conteoGuardado.n === 6 && window.__conteoGuardado.por === 2), "«Guardar conteo» lo guarda (6 insumos, por quien está en la tablet)");
    ok(/Conteo guardado: 6 insumos/.test(await txt("#toast")), "y avisa cuántos quedaron al día");

    // ---------------------------------------------------------------- 4) Seguir donde quedó, y el aviso de ventas
    await cerrarTodo(); await abrirConteo();
    ok(/Contado: 6 de 6/.test(await txt("#cntCuerpo .cnt-zona.cocina")), "después de guardar, Cocina sale contada (6 de 6)");
    await page.click('#cntCuerpo [data-cnt="zona"][data-zona="afuera"]'); await page.waitForSelector("#cntCuerpo .cnt-pad");
    ok((await titulo()) === "Vaso 16 oz" && /Barra/.test(await txt("#cntCuerpo .cnt-prog .lugar")), "Afuera empieza por la barra");
    await tecla("2"); await boton("sig"); await boton("pausa");
    ok(!(await S(() => document.getElementById("cntDlg").open)), "«Pausar» cierra sin perder lo anotado");
    await cerrarTodo(); await abrirConteo();
    ok(/Sigue donde quedaron: 1 de 2/.test(await txt("#cntCuerpo .cnt-zona.afuera")) && /Seguir/.test(await txt('#cntCuerpo [data-zona="afuera"]')),
      "al volver, Afuera dice «Sigue donde quedaron: 1 de 2»");
    await page.click('#cntCuerpo [data-cnt="zona"][data-zona="afuera"]'); await page.waitForSelector("#cntCuerpo .cnt-pad");
    ok((await titulo()) === "Envase bambú gr", "y sigue por el que faltaba");
    await cerrarTodo();
    await S(() => { window.__S.ventasHoy = true; });
    await abrirConteo();
    ok(/ya hubo ventas/.test(await txt("#cntCuerpo .cnt-aviso.warn")), "con la caja abierta y ventas, avisa que lo vendido se descontaría dos veces");
    await cap("4-aviso-ventas");
    await cerrarTodo(); await S(() => { window.__S.ventasHoy = false; });

    // ---------------------------------------------------------------- 5) Teléfono (Caja 3)
    await page.setViewportSize({ width: 390, height: 844 });
    await abrirConteo();
    await page.click('#cntCuerpo [data-cnt="zona"][data-zona="afuera"]'); await page.waitForSelector("#cntCuerpo .cnt-pad");
    const medidas = await S(() => {
      const d = document.getElementById("cntDlg"), b = document.querySelector('#cntCuerpo [data-cnt="sig"]').getBoundingClientRect();
      return { ancho: document.documentElement.scrollWidth <= window.innerWidth + 1, dlg: d.scrollWidth <= d.clientWidth + 1, abajo: b.bottom <= window.innerHeight };
    });
    ok(medidas.ancho && medidas.dlg, "en el teléfono no se sale de lado");
    ok(medidas.abajo, "en el teléfono «Siguiente» se ve sin bajar");
    await cap("5-telefono");
    ok(!errores.length, "sin errores de JavaScript" + (errores.length ? ": " + errores.join(" | ") : ""));
  } catch (e) {
    fallos++; console.log("FALLÓ: " + (e && e.stack || e));
  } finally {
    await browser.close(); server.close();
    if (fallos) { console.log(fallos + " FALLARON"); process.exit(1); }
    console.log("TODAS LAS PRUEBAS DEL CONTEO GUIADO (TABLET) PASARON");
  }
})();
