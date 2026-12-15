// Ninguna pantalla del juego obliga a bajar (Edgar, 14/12: «asegúrate de optimizar los botones, de modo que ninguno provoque
// scrollear la pantalla en ningún momento; esto va también para la sección de botín»). En la Fire acostada (962 × 601), con el
// Supabase falso y las funciones falsas de recorrido-shibu.js, drops.js y parte9c.js, se abre cada pantalla y cada ventana del
// juego (Mi perfil con sus 7 secciones, lo que sale al tocar una carta o un potenciador, el libro y cocinar, la expendedora,
// abrir un pack, «Usar», los juegos y el botín de la mesa) y se mide que:
//  - la página no sea más alta ni más ancha que la pantalla;
//  - ninguna ventana se salga de la pantalla;
//  - nada dentro de la ventana tenga que bajarse ni correrse de lado (ninguna caja con barra);
//  - ningún botón quede fuera de la pantalla.
// Pueden bajar solo Logros y Mis ventas (Edgar, 14/12: «la única excepción es la sesión de logros, y mis ventas»).
// Uso: node pruebas-navegador/sin-scroll.js   (CAPTURA=carpeta guarda las capturas; MEDIR=1 solo lista lo que se pasa, sin fallar)
"use strict";
const fs = require("fs"), path = require("path"), http = require("http"), { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const CAP = process.env.CAPTURA ? path.resolve(process.env.CAPTURA) : ""; if (CAP) fs.mkdirSync(CAP, { recursive: true });
const SOLO_MEDIR = !!process.env.MEDIR;
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml",
            ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".jpg": "image/jpeg" };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const FALSO_MIS = (fs.readFileSync(path.join(__dirname, "recorrido-shibu.js"), "utf8").match(/const FALSO_MIS=`([\s\S]*?)`;\n/) || [])[1];
const FALSO_DRP = (fs.readFileSync(path.join(__dirname, "drops.js"), "utf8").match(/const EXTRA = `([\s\S]*?)`;\n/) || [])[1];
const EXTRA9C = (fs.readFileSync(path.join(__dirname, "parte9c.js"), "utf8").match(/const EXTRA9C = `([\s\S]*?)`;\n/) || [])[1];
if (!FALSO_MIS || !FALSO_DRP || !EXTRA9C) { console.log("FALLÓ: no encontré las funciones falsas de recorrido-shibu.js, drops.js o parte9c.js"); process.exit(1); }
const FALSO = fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8");
const menu = fs.readFileSync(path.join(ROOT, "data/menu.json"), "utf8");
const PORT = 8979, URL = "http://localhost:" + PORT;
const PUEDE_BAJAR = ["Mi perfil · ventas", "Mi perfil · logros"];

// Lo que se pasa de la pantalla, medido en la página: la página, cada ventana abierta y todo lo que tiene adentro
const MEDIR = `(function () {
  var vh = window.innerHeight, vw = window.innerWidth, out = [];
  function nom(el) {
    if (el.id) return "#" + el.id;
    var c = typeof el.className === "string" ? el.className.trim().split(/\\s+/).filter(Boolean).slice(0, 2).join(".") : "";
    return el.tagName.toLowerCase() + (c ? "." + c : "");
  }
  function ruta(el) { var p = el.parentElement, a = []; while (p && a.length < 2 && p !== document.body) { a.unshift(nom(p)); if (p.id) break; p = p.parentElement; } return a.concat(nom(el)).join(" > "); }
  function visible(el) { var cs = getComputedStyle(el); if (cs.display === "none" || cs.visibility === "hidden") return false; var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
  var se = document.scrollingElement || document.documentElement, dl = Array.prototype.slice.call(document.querySelectorAll("dialog[open]"));
  if (se.scrollHeight > vh + 1) out.push("la página mide " + se.scrollHeight + " px de alto (la pantalla, " + vh + ")");
  if (se.scrollWidth > vw + 1) out.push("la página mide " + se.scrollWidth + " px de ancho (la pantalla, " + vw + ")");
  var raices = dl.length ? dl : [document.body];
  raices.forEach(function (d) {
    if (d.tagName === "DIALOG") { var r = d.getBoundingClientRect(); if (r.top < -1 || r.bottom > vh + 1) out.push(nom(d) + " se sale de la pantalla (" + Math.round(r.top) + " a " + Math.round(r.bottom) + ")");
      // (una ventana que no deja bajar pero corta lo que no entra)
      if (d.scrollHeight > d.clientHeight + 1) out.push(nom(d) + " se corta: " + d.scrollHeight + " px en " + d.clientHeight); }
    [d].concat(Array.prototype.slice.call(d.querySelectorAll("*"))).forEach(function (el) {
      if (!visible(el)) return;
      var cs = getComputedStyle(el);
      if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) out.push(ruta(el) + " hay que bajarla: " + el.scrollHeight + " px en " + el.clientHeight);
      if (/(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1) out.push(ruta(el) + " hay que correrla de lado: " + el.scrollWidth + " px en " + el.clientWidth);
    });
    Array.prototype.slice.call(d.querySelectorAll("button, a[href], [role=button], input, select")).forEach(function (b) {
      if (!visible(b)) return;
      var r = b.getBoundingClientRect();
      if (r.bottom > vh + 1 || r.top < -1 || r.right > vw + 1 || r.left < -1)
        out.push("botón fuera de la pantalla: «" + (b.textContent || b.getAttribute("aria-label") || b.value || "").replace(/\\s+/g, " ").trim().slice(0, 40) + "» (" + Math.round(r.top) + " a " + Math.round(r.bottom) + ")");
    });
  });
  return out.filter(function (x, i, a) { return a.indexOf(x) === i; });
})()`;

(async () => {
  await new Promise((r) => srv.listen(PORT, r)); const b = await chromium.launch();
  const informe = [];
  try {
    // (ALTO=571: con 30 px menos, para ver que no queda al límite: la letra puede salir un poco más alta en otra máquina)
    const ctx = await b.newContext({ viewport: { width: 962, height: Number(process.env.ALTO) || 601 }, hasTouch: true, deviceScaleFactor: CAP ? 2 : 1 });
    const p = await ctx.newPage(); const err = []; p.on("pageerror", (e) => err.push(e.message)); p.on("dialog", (d) => d.accept());
    await p.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
      body: "window.__MENU=" + menu + ";" + FALSO + "\n" + FALSO_MIS + "\n" + FALSO_DRP + "\n" + EXTRA9C }));
    await p.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
    await p.goto(URL + "/pos.html"); await p.fill("#devEmail", "a@b.c"); await p.fill("#devPass", "x"); await p.click("#device button");
    for (const c of "1111") await p.click(`#pad [data-k="${c}"]`);
    await p.waitForSelector("#tablesView:not(.hidden)"); await p.waitForTimeout(300);
    if (await p.isVisible("#annDlg")) await p.keyboard.press("Escape");
    await p.waitForSelector("#shibuDlg[open]", { timeout: 6000 }).catch(() => {});
    if (await p.isVisible("#shibuDlg")) await p.evaluate(() => document.getElementById("shibuOk").click());
    await p.waitForTimeout(300);
    const letras = () => p.evaluate(() => document.fonts.ready.then(() => true));
    let n = 0;
    const mide = async (nombre) => {
      await p.waitForTimeout(450); await letras();
      const m = await p.evaluate(MEDIR); n++;
      if (CAP) await p.screenshot({ path: path.join(CAP, String(n).padStart(2, "0") + "-" + nombre.replace(/[^a-z0-9áéíóúñ]+/gi, "-").toLowerCase() + ".png") });
      if (CAP && process.env.ABAJO && m.length) {   // (para ver lo que queda abajo: cada caja con barra, hasta el fondo)
        await p.evaluate(() => { document.querySelectorAll("dialog[open], dialog[open] *").forEach((el) => { if (el.scrollHeight > el.clientHeight + 1) el.scrollTop = el.scrollHeight; }); });
        await p.waitForTimeout(150);
        await p.screenshot({ path: path.join(CAP, String(n).padStart(2, "0") + "-" + nombre.replace(/[^a-z0-9áéíóúñ]+/gi, "-").toLowerCase() + "-abajo.png") });
        await p.evaluate(() => { document.querySelectorAll("dialog[open], dialog[open] *").forEach((el) => { el.scrollTop = 0; }); });
      }
      informe.push({ nombre, m });
      if (SOLO_MEDIR) console.log((m.length ? "SE PASA" : "cabe") + ": " + nombre + (m.length ? "\n   - " + m.join("\n   - ") : ""));
      else if (PUEDE_BAJAR.indexOf(nombre) >= 0) console.log("ok: " + nombre + " puede bajar (Edgar, 14/12)");
      else ok(m.length === 0, nombre + " cabe en la pantalla, sin bajar" + (m.length ? " (" + m.join("; ") + ")" : ""));
    };
    const clic = (sel) => p.evaluate((sel) => { const x = document.querySelector(sel); if (x) x.click(); return !!x; }, sel);
    const cerrarTodo = () => p.evaluate(() => { document.querySelectorAll("dialog[open]").forEach((d) => d.close()); });
    const seccion = async (t) => { await clic('#perfilLado [data-hub="' + t + '"]'); await p.waitForTimeout(700); };

    // ---------------------------------------------------------------- Las mesas y la comanda
    const areas = await p.$$eval("#areas [data-area]", (bs) => bs.map((x) => x.dataset.area));
    for (const a of areas) { await clic('#areas [data-area="' + a + '"]'); await mide("Mesas · " + a); }
    await clic('#areas [data-area="Tokio"]'); await p.waitForTimeout(300);
    await p.click('#areaBody [data-table] .num:text-is("3")'); await p.waitForSelector("#orderView:not(.hidden)"); await p.waitForTimeout(400);
    for (const pl of ["Gyozas", "Imo mochi", "Asuka Corn Dog"]) { await p.click('#cats button:has-text("Entradas")'); await p.click('#dishes button:has-text("' + pl + '")'); await p.waitForTimeout(120); }
    await mide("Comanda con 3 platos");
    if (await p.isVisible("#drpTablaBtn")) {
      // (el botín de la mesa se abre tocando la barra de botín: pos-barra.js)
      await p.evaluate(() => drpListaAbre(cur.order)); await p.waitForSelector("#drpDlg[open]"); await mide("Botín de la mesa");
      const arriba = await p.evaluate(() => { const b = document.querySelector("#drpDlg .dd-bot button"), h = document.querySelector("#drpDlg h2");
        return !!b && !!h && b.textContent === "Cerrar" && Math.abs(b.getBoundingClientRect().top - h.getBoundingClientRect().top) < 30; });
      ok(arriba, "el botín: «Cerrar» va arriba, a la altura del título");
      await clic("#drpDlg [data-dbtcomo]");
      const como = await p.evaluate(() => ({ nota: getComputedStyle(document.querySelector("#drpDlg .dbt-como")).display !== "none",
        tabla: getComputedStyle(document.querySelector("#drpDlg .drp-tabla-caja")).display !== "none", btn: document.querySelector("#drpDlg [data-dbtcomo]").textContent }));
      ok(como.nota && !como.tabla && como.btn === "Ver lo que puede salir", "«¿Cómo se cuentan los puntos?» muestra la explicación en el lugar de la tabla (" + JSON.stringify(como) + ")");
      await mide("Botín de la mesa · cómo se cuentan los puntos");
      await clic("#drpDlg [data-dbtcomo]"); await cerrarTodo();
      // El «?» (Edgar, 15/12): solo la tabla de lo que puede salir, también sin bajar
      await p.click("#drpTablaBtn"); await p.waitForSelector("#drpDlg[open]"); await mide("Lo que puede salir en cada botín (el «?»)");
      await cerrarTodo();
      // Una mesa grande: 14 platos distintos y 6 potenciadores (los de menos puntos van juntos en «y 7 platos más»)
      await p.evaluate(() => { const R = window.__R, o = R.drp_lista; R.drp_lista = function (a) { const l = o(a);
        l.detalle = []; for (let i = 0; i < 14; i++) l.detalle.push({ nombre: ["Hokage", "Ramen de la casa", "Tonkotsu", "Gyozas", "Takoyaki", "Dangos", "Mochi", "Té verde", "Matcha latte",
          "Okonomiyaki", "Onigiri", "Taiyaki", "Neko cola", "Ramune"][i], n: 1 + (i % 3), puntos: 14 - i });
        l.extras = [{ efecto: "drp_suerte", nombre: "Gato de la suerte", pct: 7 }, { efecto: "bt_jarra", nombre: "Jarra de la abundancia", puntos: 3 },
          { efecto: "bt_mult", nombre: "Abanico dorado", mult: 1.5 }, { efecto: "bt_d20", nombre: "Dado de 20", texto: "×2 si sale 20" },
          { efecto: "bt_gato_negro", nombre: "Gato negro michelin", pct: -10, texto: "−10 %" }, { efecto: "bt_seguro", nombre: "Trébol dorado", seguro: true }];
        return l; }; });
      await p.evaluate(() => drpListaAbre(cur.order)); await p.waitForSelector("#drpDlg[open]"); await mide("Botín de la mesa · 14 platos y 6 potenciadores");
      const resto = await p.evaluate(() => ({ filas: document.querySelectorAll("#drpDlg .dbt-platos li").length, ult: (document.querySelector("#drpDlg .dbt-resto") || {}).textContent || "" }));
      ok(resto.filas === 6 && /^y 9 platos más\+/.test(resto.ult), "con 14 platos y 6 potenciadores: 5 y «y 9 platos más» con sus puntos (" + JSON.stringify(resto) + ")");
    }
    else ok(false, "en la comanda está el «?»");
    await cerrarTodo(); await clic("#back"); await p.waitForTimeout(250);
    // Flujo de sala (Edgar, 14/12): con platos sin enviar, salir pregunta «Enviar a cocina y salir» o «Guardar sin enviar»
    if (await p.isVisible('#askDlg[open] [data-askv="guardar"]').catch(() => false)) await p.click('#askBtns [data-askv="guardar"]');
    await p.waitForSelector("#tablesView:not(.hidden)"); await p.waitForTimeout(400);

    // ---------------------------------------------------------------- Mi perfil: las 7 secciones
    // (el premio del Top maid como en la base desde el 14/12: 20, 6 y 3 tokens; y desde el 15/12 el ticket, las mesas y las 5
    // partes de cada una, con «MEZCLA» = 1 como en enero: el puesto por el puntaje)
    await p.evaluate(() => { const o = window.__R.mis_estado; window.__R.mis_estado = function (a) { const r = o(a); r.premios_top = [20, 6, 3];
      const tk = [[118, 22.47, 90.1], [89, 21.19, 85.4], [111, 25.59, 85.1], [18, 25.36, 9.8], [49, 26.51, 83.7]];
      r.top_regla = { mezcla: !!window.MEZCLA, desde: "2027-01-01", min_mesas: 30, pesos: { misiones: 15, ticket: 60, nivel: 0, tokens: 0, logros: 5, estrellas: 20 } };
      // (6 maids, como el diciembre real)
      const filas = (r.ranking || []).concat([{ puesto: 5, nombre: "Rei", puntos: 6, yo: false, estrellas: 1, logros: 1 }, { puesto: 6, nombre: "Nana", puntos: 5, yo: false, estrellas: 3, logros: 0 }]);
      r.ranking = filas.map((x, i) => Object.assign({}, x, { mesas: tk[i % 5][0], ticket: tk[i % 5][1], puntaje: tk[i % 5][2], nivel: 2, tokens: 58,
        mezcla: !!window.MEZCLA, partes: { ticket: 50.9, misiones: 15, logros: 3.6, estrellas: 17.8, nivel: 0, tokens: 0 } }));
      return r; }; shibuPoll(false); });
    await p.waitForTimeout(600);
    await clic("#btnShibu"); await p.waitForSelector("#perfilDlg[open]"); await p.waitForTimeout(700);
    const tabs = await p.$$eval("#perfilLado [data-hub]", (bs) => bs.map((x) => x.dataset.hub).filter((x, i, a) => a.indexOf(x) === i));
    for (const t of tabs) { await seccion(t); await mide("Mi perfil · " + t); }
    // El Top maid de enero (con la mezcla: PUNTOS y el desglose de la suya)
    if (tabs.indexOf("top") >= 0) {
      await p.evaluate(() => { window.MEZCLA = 1; shibuPoll(false); }); await p.waitForTimeout(700); await seccion("top");
      ok(await p.$eval("#perfilBody", (b) => /PUNTOS/.test(b.textContent) && /TICKET/.test(b.textContent) && !!b.querySelector(".olimpo-tuyo")),
        "Top maid de enero: PUNTOS, TICKET y de dónde salen sus puntos");
      await mide("Mi perfil · top (enero)");
      await p.evaluate(() => { window.MEZCLA = 0; shibuPoll(false); }); await p.waitForTimeout(500);
    }

    // La mochila: tocar una carta, un pack, un potenciador puesto y uno guardado
    await seccion("mochila");
    if (await clic("#perfilBody .drp-ranuras > .drp-ranura[data-dclave]")) await mide("Mochila · carta tocada");
    if (await clic('#perfilBody [data-dfiltro="packs"]')) { await p.waitForTimeout(250); if (await clic("#perfilBody .drp-ranura.t-pack")) await mide("Mochila · pack tocado"); }
    await clic('#perfilBody [data-dfiltro="todo"]'); await p.waitForTimeout(250);
    if (await clic('#perfilBody .drp-bo [data-dobj="921"]')) await mide("Mochila · potenciador puesto tocado (Espejo de mano)");
    if (await clic('#perfilBody .drp-bo [data-dobj="923"]')) await mide("Mochila · potenciador fijo tocado (Gato negro)");
    if (await clic('#perfilBody .drp-ranuras [data-dobj="925"]')) await mide("Mochila · potenciador guardado tocado (Moneda)");
    if (await clic('#perfilBody .drp-det.obj [data-dusar="925"]')) { await p.waitForSelector("#drpDlg[open]"); await mide("Usar la Moneda · elegir el ingrediente"); }
    await p.evaluate(() => { const d = document.getElementById("drpDlg"); if (d.open) d.close(); });

    // Abrir un pack
    await seccion("mochila");
    if (await clic('#perfilBody [data-dfiltro="packs"]')) {
      await p.waitForTimeout(250);
      if (await clic("#perfilBody .drp-ranura.t-pack") && await clic('#perfilBody .drp-det [data-daccion="abrir"]')) {
        await p.waitForSelector("#drpDlg[open]"); await p.waitForTimeout(3500); await mide("Abrir un pack · las 5 cartas");
        await p.evaluate(() => { const d = document.getElementById("drpDlg"); if (d.open) d.close(); });
      }
    }

    // El libro: el índice, una receta y cocinar
    await seccion("libro");
    await mide("Libro · índice");
    for (let i = 0; i < 2; i++) await clic('#perfilBody .db-esq[data-dlibro="next"]');
    await mide("Libro · una receta");
    if (await clic("#perfilBody [data-dlibroayuda]")) {
      await p.waitForSelector("#drpDlg[open]"); await mide("Libro · ¿Cómo funciona?");
      ok(/El plato vale el doble/.test(await p.textContent("#drpDlg")), "«¿Cómo funciona?» explica el libro en una ventana");
      await p.evaluate(() => { const d = document.getElementById("drpDlg"); if (d.open) d.close(); });
    } else ok(false, "el libro tiene «¿Cómo funciona?»");
    const cocina = await p.evaluate(() => { const x = [...document.querySelectorAll("#perfilBody [data-dcocinar]")].find((b) => !b.disabled); if (x) x.click(); return !!x; });
    if (cocina) { await p.waitForSelector("#drpDlg[open]"); await mide("Cocinar · la ruleta"); await p.waitForTimeout(6000); await mide("Cocinar · el resultado"); }
    await p.evaluate(() => { const d = document.getElementById("drpDlg"); if (d.open) d.close(); });

    // La expendedora: la máquina, tocar un premio y los potenciadores
    await seccion("tienda");
    if (await clic("#perfilBody .vm-estantes [data-vm]") || await clic("#perfilBody .vm-estantes button")) await mide("Expendedora · premio tocado");
    if (await clic('#perfilBody [data-vmodo="comodines"]') || await clic('[data-hub="tienda"][data-vmodo="comodines"]')) {
      await p.waitForTimeout(500); await mide("Expendedora · potenciadores");
      if (await clic("#perfilBody .vm-estantes button")) await mide("Expendedora · potenciador tocado");
    }
    await cerrarTodo(); await p.waitForTimeout(300);

    // ---------------------------------------------------------------- Hoy con todo: 5 misiones, 2 premios, un legendario
    await p.evaluate(() => { const M = window.__MIS, D = window.__DRP;
      M.misiones = M.misiones.concat([Object.assign({}, M.misiones[1], { id: 991, texto: "Vende 2 ramen de la casa con postre (mínimo 4 comandas)" })]);
      M.canjes = M.canjes.concat([{ id: 81, emp: U.id, nombre: "Neko cola", puntos: 3, estado: "entregado" }, { id: 82, emp: U.id, nombre: "Taiyaki", puntos: 5, estado: "pendiente" }]);
      D.legendarios = [{ quien: "Rin", nombre: "Caldo eterno" }, { quien: "Sol", nombre: "Chashu flameado" }]; });
    await p.evaluate(() => shibuPoll(false)); await p.waitForTimeout(600);
    await clic("#btnShibu"); await p.waitForSelector("#perfilDlg[open]"); await seccion("hoy");
    ok(await p.evaluate(() => document.querySelectorAll("#perfilBody .mis-card").length >= 5), "Hoy con 5 misiones");
    await mide("Hoy · 5 misiones y un legendario");
    await p.evaluate(() => { VM.modo = "comodines"; });   // (como desde el espacio libre de potenciador de la mochila)
    if (await clic('#perfilLado [data-hub="tienda"]')) {
      await p.waitForTimeout(700); await mide("Expendedora · potenciadores");
      if (await clic("#perfilBody .vm-estantes button")) await mide("Expendedora · potenciador tocado");
    }
    // La mochila llena: 14 cartas doradas más (35 espacios a la vista)
    await p.evaluate(() => { const D = window.__DRP; D.cartas.slice(0, 14).forEach((c) => D.cartas.push(Object.assign({}, c, { id: ++D.seq, acabado: "dorado", visto: true }))); });
    await p.evaluate(() => drpPide(true)); await p.waitForTimeout(800); await seccion("mochila");
    await mide("Mochila · llena");
    await clic("#perfilClose"); await p.waitForTimeout(400);   // (con su «Cerrar», como la maid)
    // El premio del Top maid del mes (sale solo, en la ventana de Shibu)
    // (Edgar, 14/12: la 1.ª se lleva 20 tokens, 1 potenciador y 1 pack, que ya están en su mochila)
    await p.evaluate(() => { window.__MIS.top = { id: 77, mes: "2026-11-01", puesto: 1, puntos: 20, datos: {
      potenciador: { id: 501, comodin: 32, nombre: "Gato de la suerte", icono: "🐈", rareza: "poco" }, pack: { id: 9001, item: "pack-chef", nombre: "Chef pack" } } }; shibuPoll(false); });
    if (await p.waitForSelector("#shibuDlg[open]", { timeout: 9000 }).then(() => true, () => false)) {
      await p.waitForTimeout(1200); await mide("Top maid · el premio del mes");
      const fi = await p.evaluate(() => ({ txt: document.getElementById("shibuBody").textContent.replace(/\s+/g, " "),
        pack: !!document.querySelector("#shibuBody .fiesta-cosa.pack img.fc-pack[src$='pack-chef.png']") }));
      ok(/\+20 tokens para la tienda/.test(fi.txt) && /Gato de la suerte\s*Poco común/.test(fi.txt) && /Chef pack\s*Pack/.test(fi.txt) && /Ya están en tu mochila/.test(fi.txt) && fi.pack,
        "el premio del Top maid: +20 tokens, el potenciador y el pack que salieron, que ya están en su mochila (" + fi.txt.slice(0, 160) + ")");
      await clic("#shibuOk"); await p.waitForTimeout(300);
    } else ok(false, "sale el premio del Top maid");
    await cerrarTodo();

    // ---------------------------------------------------------------- Los juegos
    if (await p.evaluate(() => typeof abrirJuegos === "function")) {
      await p.evaluate(() => abrirJuegos()); await p.waitForSelector("#jgoDlg[open]"); await mide("Juegos · menú");
      const juegos = await p.$$eval('#jgoMenu [data-jgo]', (bs) => bs.map((x) => x.dataset.jgo));
      for (const j of juegos) {
        await clic('#jgoMenu [data-jgo="' + j + '"]'); await mide("Juegos · " + j);
        await clic("#jgoDlg .jgo-vista:not([hidden]) [data-volver]") || await p.evaluate(() => { if (typeof jgoVer === "function") jgoVer("menu"); });
        await p.waitForTimeout(300);
      }
      await cerrarTodo();
    }

    const pasan = informe.filter((x) => x.m.length && PUEDE_BAJAR.indexOf(x.nombre) < 0);
    console.log("\nResumen: " + informe.length + " pantallas medidas, " + pasan.length + " se pasan de la pantalla" + (pasan.length ? ": " + pasan.map((x) => x.nombre).join(" | ") : ""));
    ok(err.length === 0, "sin errores de JavaScript (" + err.join(" | ") + ")");
  } catch (e) { fallos++; console.log("FALLÓ: " + (e && e.stack || e)); }
  finally { await b.close(); srv.close(); }
  if (fallos && !SOLO_MEDIR) { console.log(fallos + " FALLÓ"); process.exit(1); }
})();
