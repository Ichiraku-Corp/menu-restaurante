// iPhone: nada que se toque queda debajo de la franja de arriba (la hora, la batería y la isla) ni de la de abajo (la rayita
// para salir). Edgar, 18/12 (WhatsApp, desde su iPhone «Caja 3»): «estuve allí un momento en top Maid y no podía salir
// presionando otros botones ni dándole cerrar». La página pide la pantalla entera (viewport-fit=cover), así que en el iPhone
// lo que va pegado arriba queda debajo de la hora, donde el iPhone se queda con el toque. Chromium no tiene esas franjas: aquí
// se simulan cambiando env(safe-area-inset-top) por 59 px y env(safe-area-inset-bottom) por 34 px (un iPhone con isla) en
// las hojas de estilo, y se mide que cada botón quede fuera de ellas.
// Uso: node pruebas-navegador/iphone-franjas.js   (CAPTURA=carpeta guarda las capturas)
"use strict";
const fs = require("fs"), path = require("path"), http = require("http"), { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const CAP = process.env.CAPTURA ? path.resolve(process.env.CAPTURA) : ""; if (CAP) fs.mkdirSync(CAP, { recursive: true });
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }
const ARRIBA = 59, ABAJO = 34, ANCHO = 390, ALTO = 844;
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml",
            ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".jpg": "image/jpeg" };
// Las hojas de estilo salen con las franjas del iPhone en lugar de env()
function conFranjas(css) {
  return css.replace(/env\(\s*safe-area-inset-top\s*(,\s*0(px)?\s*)?\)/g, ARRIBA + "px").replace(/env\(\s*safe-area-inset-bottom\s*(,\s*0(px)?\s*)?\)/g, ABAJO + "px");
}
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  const tipo = T[path.extname(f)] || "application/octet-stream";
  r.writeHead(200, { "Content-Type": tipo });
  if (path.extname(f) === ".css") return r.end(conFranjas(fs.readFileSync(f, "utf8")));
  fs.createReadStream(f).pipe(r);
});
const FALSO_MIS = (fs.readFileSync(path.join(__dirname, "recorrido-shibu.js"), "utf8").match(/const FALSO_MIS=`([\s\S]*?)`;\n/) || [])[1];
const FALSO_DRP = (fs.readFileSync(path.join(__dirname, "drops.js"), "utf8").match(/const EXTRA = `([\s\S]*?)`;\n/) || [])[1];
const EXTRA9C = (fs.readFileSync(path.join(__dirname, "parte9c.js"), "utf8").match(/const EXTRA9C = `([\s\S]*?)`;\n/) || [])[1];
const EXTRA_CN = (fs.readFileSync(path.join(__dirname, "carnet.js"), "utf8").match(/const EXTRA = `([\s\S]*?)`;\n/) || [])[1];
if (!FALSO_MIS || !FALSO_DRP || !EXTRA9C || !EXTRA_CN) { console.log("FALLÓ: no encontré las funciones falsas de recorrido-shibu.js, drops.js, parte9c.js o carnet.js"); process.exit(1); }
// (entra la cajera, que cobra; con carnet propio, como el de Edgar: color y plato)
const CN_MIO = "(function(){ var C=window.__CN, e=window.__S.staff[1]; C.mio[e.id]={id:e.id,nombre:e.name,corto:e.name,color:'noche',avatar:null,tema:null,fondo:null,titulo:null," +
  "titulo_txt:null,vitrina:[],dorado:false,cumple_hoy:false,frase:null,plato_id:28,plato:'Plato',celebracion:null,cumple_dia:null,cumple_mes:null}; })();";
const FALSO = fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8");
const menu = fs.readFileSync(path.join(ROOT, "data/menu.json"), "utf8");
const PORT = 8983, URL = "http://localhost:" + PORT;
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1";

// Los botones a la vista (en la página o en la ventana de más arriba) que quedan debajo de una franja: se mide la parte que se
// ve (recortada por las cajas que se deslizan y por la pantalla) y cuenta como tapado si su centro cae en la franja. Los que
// asoman al borde de una lista que se desliza no cuentan: se tocan después de deslizar.
const MIDE = `(function (sel) {
  var vh = window.innerHeight, vw = window.innerWidth, out = [];
  function visible(b) {
    var r = b.getBoundingClientRect(), t = r.top, bo = r.bottom, l = r.left, ri = r.right;
    for (var p = b.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      var cs = getComputedStyle(p);
      if (/(hidden|auto|scroll|clip)/.test(cs.overflowY + " " + cs.overflowX)) {
        var q = p.getBoundingClientRect(); t = Math.max(t, q.top); bo = Math.min(bo, q.bottom); l = Math.max(l, q.left); ri = Math.min(ri, q.right);
      }
    }
    return { top: Math.max(t, 0), bottom: Math.min(bo, vh), left: Math.max(l, 0), right: Math.min(ri, vw) };
  }
  // (si la caja que se desliza todavía baja, lo de abajo se alcanza deslizando: la franja de abajo no cuenta)
  function bajaMas(b) {
    for (var p = b.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p.scrollHeight - p.clientHeight - p.scrollTop > 2) return true;
    }
    return false;
  }
  document.querySelectorAll(sel).forEach(function (b) {
    var cs = getComputedStyle(b); if (cs.display === "none" || cs.visibility === "hidden" || b.closest("[hidden], .hidden")) return;
    var r = visible(b); if (r.bottom - r.top < 2 || r.right - r.left < 2) return;
    var c = (r.top + r.bottom) / 2, dentro = c < ${ARRIBA} ? "arriba" : c > vh - ${ABAJO} && !bajaMas(b) ? "abajo" : "";
    if (dentro) out.push((b.id ? "#" + b.id : "«" + (b.textContent || b.getAttribute("aria-label") || "").replace(/\\s+/g, " ").trim().slice(0, 24) + "»") +
      " debajo de la franja de " + dentro + " (se ve de " + Math.round(r.top) + " a " + Math.round(r.bottom) + " px)");
  });
  return out;
})`;

(async () => {
  await new Promise((r) => srv.listen(PORT, r)); const b = await chromium.launch();
  try {
    const ctx = await b.newContext({ viewport: { width: ANCHO, height: ALTO }, isMobile: true, hasTouch: true, deviceScaleFactor: CAP ? 2 : 1, userAgent: UA });
    const p = await ctx.newPage(); const err = []; p.on("pageerror", (e) => err.push(e.message)); p.on("dialog", (d) => d.accept());
    await p.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
      body: "window.__MENU=" + menu + ";" + FALSO + "\n" + FALSO_MIS + "\n" + FALSO_DRP + "\n" + EXTRA9C + "\n" + EXTRA_CN + "\n" + CN_MIO }));
    await p.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
    await p.goto(URL + "/pos.html"); await p.fill("#devEmail", "a@b.c"); await p.fill("#devPass", "x"); await p.click("#device button");
    for (const c of "2222") await p.tap(`#pad [data-k="${c}"]`);
    await p.waitForSelector("#tablesView:not(.hidden)"); await p.waitForTimeout(300);
    if (await p.isVisible("#annDlg")) await p.keyboard.press("Escape");
    await p.waitForSelector("#shibuDlg[open]", { timeout: 6000 }).catch(() => {});
    if (await p.isVisible("#shibuDlg")) await p.evaluate(() => document.getElementById("shibuOk").click());
    await p.waitForTimeout(500);
    const foto = async (n) => { if (CAP) await p.screenshot({ path: path.join(CAP, n + ".png") }); };
    const fuera = (sel) => p.evaluate(MIDE + "(" + JSON.stringify(sel) + ")");

    // ---- La pantalla de mesas: la barra de arriba (Mi perfil, quien entró, la conexión…) y la de abajo
    await foto("1-mesas");
    let m = await fuera("header button, header a, #bottomNav button");
    ok(m.length === 0, "mesas: los botones de arriba y de abajo quedan fuera de las franjas" + (m.length ? " (" + m.join("; ") + ")" : ""));

    // ---- Mi perfil › Top maid: «Cerrar» y las secciones
    await p.tap("#btnShibu"); await p.waitForSelector("#perfilDlg[open]"); await p.waitForTimeout(700);
    await p.tap('#perfilLado [data-hub="top"]'); await p.waitForTimeout(700);
    await foto("2-mi-perfil-top");
    m = await fuera("#perfilDlg button");
    ok(m.length === 0, "Mi perfil › Top maid: «Cerrar» y las secciones quedan fuera de las franjas" + (m.length ? " (" + m.join("; ") + ")" : ""));
    const cerrar = await p.evaluate(() => { const r = document.getElementById("perfilClose").getBoundingClientRect(); return Math.round(r.top); });
    ok(cerrar >= ARRIBA + 4, "«Cerrar» empieza debajo de la hora (" + cerrar + " px; la franja llega a " + ARRIBA + ")");
    await p.tap('#perfilLado [data-hub="hoy"]'); await p.waitForTimeout(500);
    ok(await p.evaluate(() => HUB.tab === "hoy"), "en Mi perfil se cambia de sección tocando");
    await p.tap("#perfilClose"); await p.waitForTimeout(500);
    ok(await p.evaluate(() => !document.getElementById("perfilDlg").open), "«Cerrar» cierra Mi perfil");

    // ---- La caja (hoja que sube desde abajo): se abre para poder cobrar
    await p.tap("#btnCaja"); await p.waitForSelector("#cashDlg[open]"); await p.waitForTimeout(300);
    await foto("3-caja");
    m = await fuera("#cashDlg button");
    ok(m.length === 0, "la caja: sus botones quedan fuera de las franjas" + (m.length ? " (" + m.join("; ") + ")" : ""));
    // (deslizada hasta el final: lo último también queda fuera de la franja de abajo)
    await p.evaluate(() => { const d = document.getElementById("cashDlg"); d.scrollTop = d.scrollHeight; d.querySelectorAll("*").forEach((x) => { if (x.scrollHeight > x.clientHeight + 1) x.scrollTop = x.scrollHeight; }); });
    await p.waitForTimeout(200);
    m = await fuera("#cashDlg button");
    ok(m.length === 0, "la caja deslizada hasta el final: sus botones quedan fuera de las franjas" + (m.length ? " (" + m.join("; ") + ")" : ""));
    await p.evaluate(() => { const d = document.getElementById("cashDlg"); d.scrollTop = 0; });
    await p.click("#openCash"); await p.waitForTimeout(600);
    await p.click("#cashClose").catch(() => {}); await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close())); await p.waitForTimeout(200);

    // ---- Una comanda y el cobro: la hoja que sube desde abajo no se mete debajo de la hora
    await p.evaluate(() => { const x = document.querySelector('#areas [data-area="Tokio"]'); if (x) x.click(); }); await p.waitForTimeout(300);
    await p.tap('#areaBody [data-table] .num:text-is("3")'); await p.waitForSelector("#orderView:not(.hidden)"); await p.waitForTimeout(400);
    for (const pl of ["Gyozas", "Imo mochi"]) { await p.click('#cats button:has-text("Entradas")'); await p.click('#dishes button:has-text("' + pl + '")'); await p.waitForTimeout(120); }
    await foto("3-comanda");
    m = await fuera("header button, #orderBar button");
    ok(m.length === 0, "comanda: los botones de arriba y la barra de abajo quedan fuera de las franjas" + (m.length ? " (" + m.join("; ") + ")" : ""));
    // El botín de la mesa: su «Cerrar» va arriba (Edgar, 14/12)
    if (await p.evaluate(() => typeof drpListaAbre === "function")) {
      await p.evaluate(() => drpListaAbre(cur.order)); await p.waitForSelector("#drpDlg[open]"); await p.waitForTimeout(400);
      await foto("4-botin");
      m = await fuera("#drpDlg button");
      ok(m.length === 0, "el botín de la mesa: sus botones quedan fuera de las franjas" + (m.length ? " (" + m.join("; ") + ")" : ""));
      await p.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
    }
    // Cobrar: la ventana más alta del teléfono (antes, los datos del cliente)
    await p.evaluate(() => { const s = document.getElementById("send"); if (s) s.click(); }); await p.waitForTimeout(600);
    if (await p.isVisible('#askDlg[open]').catch(() => false)) await p.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
    await p.evaluate(() => { const x = document.getElementById("pay"); if (x) x.click(); }); await p.waitForTimeout(700);
    if (await p.isVisible("#cliDlg").catch(() => false)) {
      await foto("5-cliente");
      m = await fuera("#cliDlg button");
      ok(m.length === 0, "los datos del cliente: sus botones quedan fuera de las franjas" + (m.length ? " (" + m.join("; ") + ")" : ""));
      await p.fill("#cQ", "04141112233"); await p.waitForSelector("#cName:visible, #cFicha:visible");
      if (await p.isVisible("#cName")) await p.fill("#cName", "Cliente Prueba");
      await p.click("#cOk"); await p.waitForSelector("#payDlg[open]", { timeout: 4000 }).catch(() => {}); await p.waitForTimeout(400);
    }
    if (await p.isVisible("#payDlg").catch(() => false)) {
      await foto("6-cobrar");
      m = await fuera("#payDlg button");
      ok(m.length === 0, "Cobrar: sus botones quedan fuera de las franjas" + (m.length ? " (" + m.join("; ") + ")" : ""));
      const tope = await p.evaluate(() => Math.round(document.getElementById("payDlg").getBoundingClientRect().top));
      ok(tope >= ARRIBA, "Cobrar empieza debajo de la hora (" + tope + " px)");
      await p.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
    } else ok(false, "se abre Cobrar");
    ok(err.length === 0, "sin errores de JavaScript" + (err.length ? ": " + err.slice(0, 3).join(" | ") : ""));
  } finally { await b.close(); srv.close(); }
  console.log(fallos ? fallos + " FALLARON" : "TODO BIEN");
  process.exit(fallos ? 1 : 0);
})();
