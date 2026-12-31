// Lo que la base RECHAZÓ cuando la laptop lo subió (31/12, tarde). Un cobro hecho sin internet que la base no acepta («La caja
// está cerrada…») nunca sube solo: antes la cuenta (y su mesa) quedaba frenada todo el día con un «espera» sin fin.
//  · La mesera ve que la laptop NO pudo subirlo y qué hacer; no puede soltar la cuenta.
//  · La cajera, al cobrar, ve el aviso y, ya revisado, toca «Ya lo revisé: cobrar igual»: queda quién y se avisa al dueño.
//  · Los clientes que se sientan después en esa mesa se cobran sin freno.
// Uso: node pruebas-navegador/sinred-trabada.js   (necesita Playwright y Chromium)
"use strict";
const fs = require("fs"), path = require("path"), http = require("http"), vm = require("vm");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp" };
const PORT = 8868;
const FOTOS = process.env.FOTOS_DIR || "";
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }
function servir(req, res) {
  const u = new URL(req.url, "http://x");
  const f = path.join(ROOT, decodeURIComponent(u.pathname));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" });
  if (path.extname(f) === ".html") return res.end(fs.readFileSync(f, "utf8").replace(/;\s*upgrade-insecure-requests/g, ""));
  fs.createReadStream(f).pipe(res);
}
const CAJA = "La caja está cerrada: el cobro hecho sin internet se sube cuando la abran";
// Lo de la tablet que copia la lista de la laptop (la caja de la laptop y la pestaña de siempre): pos-sinred.js en un vm
function enLaTablet() {
  const store = {};
  const ctx = { console, Promise, JSON, Math, Date, Object, Array, String, Number, Error, location: { port: "8080", hostname: "192.168.0.10" },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    crypto: { getRandomValues: (a) => a }, setInterval: () => 0, setTimeout: () => 0,
    document: { body: { classList: { contains: () => false, toggle() {} }, insertBefore() {} }, createElement: () => ({ classList: { toggle() {} }, setAttribute() {} }) },
    $: () => null, esc: (x) => x, toast() {}, notice() {}, refreshState: () => Promise.resolve(), goTables() {}, loadOrder() {}, fail() {}, num: (x) => Number(x) || 0,
    sb: { rpc: () => Promise.resolve({ data: null, error: null }), from: () => ({}) }, fetch: () => Promise.reject(new Error("sin laptop")), MENU: { dishes: [] }, cur: { cart: [] } };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext("var U = { id: 2, name: 'Cajera', pin: '2222', charge: true }; var ST = { orders: [{ id: 55, table_id: 7 }, { id: 60, table_id: 9 }] };", ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "pos-sinred.js"), "utf8"), ctx);
  const r = (c) => vm.runInContext(c, ctx);
  r(`SR.remote = [{ uuid: 'srtrab-1', type: 'pago', trabada: true, error: ${JSON.stringify(CAJA)}, order: { id: 55, table_id: 7 } },
                  { uuid: 'srsube-2', type: 'comanda', order: { tmp: 'sr-x', table_id: 9 } }, { uuid: 'srtrab-3', type: 'comanda', trabada: true, order: { tmp: 'sr-y', table_id: 11 } }]`);
  ok(r("srSubiendo()") === 1 && /^<b>La laptop no pudo subir 2 cosas hechas sin internet<\/b> \(la base contestó: «La caja está cerrada/.test(r("srTrabadasTxt(2)")),
    "en la tablet, lo trabado no cuenta como «subiendo» (no se espera sin fin): se dice aparte, con lo que contestó la base");
  ok(r("srPorSubir(55)") === "" && r("srPorSubir(60)") === "comanda", "lo trabado no se frena aquí (lo frena la base, con su aviso); lo que se está subiendo sí");
  r("SR.liberadas[60] = ['srsube-2']");
  ok(r("srPorSubir(60)") === "", "lo que la cajera soltó para esa cuenta ya no se frena aquí tampoco");
  ok(r("srMesaPorSubir(11)") === false && r("srMesaPorSubir(9)") === true, "lo trabado no impide abrir la mesa a clientes nuevos; lo que se está subiendo sí");
  ok(r("srLiberarPuede('La laptop NO pudo subir el cobro')") && !r("srLiberarPuede('PIN incorrecto')") && (r("U.charge = false"), !r("srLiberarPuede('La laptop NO pudo subir el cobro')"))
     && (r("U.charge = true; SR.on = true"), !r("srLiberarPuede('Esta cuenta ya se cobró sin internet')")),
    "soltar se ofrece solo con el aviso de lo que frena la laptop, solo a quien puede cobrar y solo con conexión");
}

(async () => {
  try { enLaTablet(); } catch (e) { fallos++; console.log("FALLÓ: " + (e && e.message)); }
  const server = http.createServer(servir);
  await new Promise((r) => server.listen(PORT, r));
  const browser = await chromium.launch({ args: ["--no-proxy-server", "--host-resolver-rules=MAP publico.prueba 127.0.0.1"] });
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 900 }, deviceScaleFactor: FOTOS ? 2 : 1 });
  const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
  await ctx.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8") }));
  await ctx.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
  const pg = await ctx.newPage();
  const errores = [];
  pg.on("pageerror", (e) => errores.push(e.message)); pg.on("dialog", (d) => d.accept().catch(() => {}));
  pg.setDefaultTimeout(8000);
  const pin = async (code) => { for (const k of code) await pg.click(`#pad [data-k="${k}"]`); };
  const foto = async (nombre) => { if (FOTOS) await pg.screenshot({ path: path.join(FOTOS, nombre + ".png") }).catch(() => {}); };
  const texto = (id) => pg.evaluate((i) => (document.getElementById(i) || {}).textContent || "", id);
  const mesa = async (n) => {
    await pg.click('#areas [data-area="Tokio"]'); await pg.click(`#areaBody [data-table] .num:text-is("${n}")`); await pg.waitForSelector("#orderView:not(.hidden)");
  };
  const gyozas = async () => { await pg.click('#cats button:has-text("Entradas")'); await pg.click('#dishes button:has-text("Gyozas")'); await pg.click("#send"); await pg.waitForTimeout(600); };
  const cobrar = async (nombre, tel) => {
    await pg.click("#pay"); await pg.waitForTimeout(400);
    if (await pg.isVisible("#cliDlg")) {
      await pg.fill("#cQ", nombre); await pg.waitForSelector("#cRes [data-nuevo]"); await pg.click("#cRes [data-nuevo]");
      await pg.fill("#cPhone", tel); await pg.click("#cOk"); await pg.waitForSelector("#payDlg[open]");
    }
    await pg.click('#payMethods [data-m="efectivo_usd"]'); await pg.waitForTimeout(200);
    await pg.click("#payOk"); await pg.waitForTimeout(900);
  };
  try {
    await pg.goto("http://publico.prueba:" + PORT + "/pos.html");
    await pg.fill("#devEmail", "tablet@ejemplo.test"); await pg.fill("#devPass", "x"); await pg.click("#device button");

    // 1) La mesera: Tokio 3 con un plato; la laptop la cobró sin internet y la base rechazó subir ese cobro (caja cerrada)
    await pin("1111"); await pg.waitForSelector("#tablesView:not(.hidden)");
    await mesa(3); await gyozas();
    const oa = await pg.evaluate(() => cur.order);
    await pg.evaluate((id) => {
      window.__S.pendLaptop = [{ uuid: "srtrab-0001", type: "pago", order: { id: id, label: "Tokio 3" }, trabada: true,
        error: "La caja está cerrada: el cobro hecho sin internet se sube cuando la abran", made: Date.parse("2026-12-31T17:10:00Z"), visto: Date.now() - 3 * 3600e3, rep: Date.now() }];
    }, oa);
    await pg.click("#precuenta"); await pg.waitForTimeout(700);
    const t1 = await texto("notice");
    ok(/^La laptop NO pudo subir el cobro de «Tokio 3» hecho sin internet \(13:10\): la base lo rechazó \(«La caja está cerrada/.test(t1) && /«Ya lo revisé: cobrar igual»/.test(t1) && !/Espera a que/.test(t1),
      "la mesera ve que la laptop NO pudo subir ese cobro, lo que dijo la base y qué hacer (no «espera»)");
    ok(!(await pg.isVisible("#askDlg")), "la mesera no puede soltar la cuenta: solo ve el aviso");
    await foto("16-trabada-aviso-mesera");

    // 2) La cajera: al cobrar ve el aviso y, ya revisado, suelta la cuenta («Ya lo revisé: cobrar igual»)
    await pg.click("#back").catch(() => {}); await pg.waitForTimeout(300);
    await pg.click("#btnUser"); await pg.waitForSelector("#pin:not(.hidden)");
    await pin("2222"); await pg.waitForSelector("#tablesView:not(.hidden)"); await pg.waitForTimeout(400);
    if (await pg.isVisible("#annDlg")) await pg.keyboard.press("Escape");
    await pg.click("#btnCaja"); await pg.waitForTimeout(200); await pg.click("#openCash"); await pg.waitForTimeout(300); await pg.click("#cashClose").catch(() => {});   // abre la caja
    await mesa(3);
    await cobrar("Cliente Prueba", "0414-111.22.33");
    const aviso = await texto("payErr");
    ok(/^La laptop NO pudo subir el cobro de «Tokio 3»/.test(aviso) && await pg.isVisible("#payLiberar") && (await texto("payLiberar")) === "Cobrar igual…" && !(await pg.isVisible("#askDlg")),
      "la cajera, al cobrar, ve el aviso y un botón «Cobrar igual…» (no se abre nada solo)");
    ok(await pg.evaluate((id) => window.__S.payments.filter((p) => p.order_id === id).length === 0, oa), "mientras tanto no se cobró nada");
    await foto("17-trabada-cajera-aviso");
    await pg.click("#payLiberar"); await pg.waitForSelector("#askDlg[open]", { timeout: 4000 }).catch(() => null);
    const pregunta = await pg.evaluate(() => ({ abierta: !!document.querySelector("#askDlg[open]"), ayuda: (document.getElementById("askHelp") || {}).textContent || "",
      boton: (document.querySelector('#askBtns [data-askv="si"]') || {}).textContent || "" }));
    ok(pregunta.abierta && pregunta.boton === "Ya lo revisé: cobrar igual" && /La laptop NO pudo subir el cobro de «Tokio 3»/.test(pregunta.ayuda) && /se avisa al dueño/.test(pregunta.ayuda),
      "pide confirmarlo: «Ya lo revisé: cobrar igual» (" + pregunta.boton + ")");
    await foto("18-trabada-cajera-confirmar");
    await pg.click('#askBtns [data-askv="si"]'); await pg.waitForTimeout(700);
    const lib = await pg.evaluate((id) => ({ l: (window.__S.liberaciones || []).filter((x) => x.order_id === id), a: window.__S.alertas || [], toast: (document.getElementById("toast") || {}).textContent || "" }), oa);
    ok(lib.l.length === 1 && lib.l[0].emp === 2 && lib.l[0].uuids[0] === "srtrab-0001" && lib.a.some((x) => x.clave === "sinred-liberada-" + oa + "-srtrab-0001" && x.por === "Cajera")
       && /^Listo: ya puedes cobrar esta cuenta/.test(lib.toast) && !(await pg.isVisible("#payLiberar")), "se suelta con su nombre (queda quién y cuándo) y se avisa al dueño");
    await pg.click('#payMethods [data-m="efectivo_usd"]'); await pg.waitForTimeout(200);
    await pg.click("#payOk"); await pg.waitForTimeout(900);
    ok(await pg.evaluate((id) => window.__S.orders.find((o) => o.id === id).status === "cobrada", oa), "ya soltada, se cobra");

    // 3) Clientes nuevos en Tokio 3 (lo trabado sigue en la laptop): su cuenta se cobra sin freno ni pregunta
    await pg.waitForSelector("#tablesView:not(.hidden)").catch(() => {});
    await mesa(3); await gyozas();
    const ob = await pg.evaluate(() => cur.order);
    await pg.evaluate((id) => { window.__S.pendLaptop[0].order.table_id = window.__S.orders.find((o) => o.id === id).table_id; }, ob);   // (también de esa mesa)
    await cobrar("Cliente Nuevo", "0414-222.33.44");
    ok(ob !== oa && !(await pg.isVisible("#askDlg")) && !(await pg.isVisible("#payLiberar")) && await pg.evaluate((id) => window.__S.orders.find((o) => o.id === id).status === "cobrada", ob),
      "los clientes que se sientan después en esa mesa se cobran sin freno");
    ok(!errores.length, "sin errores en la página" + (errores.length ? ": " + errores.slice(0, 3).join(" | ") : ""));
  } catch (e) { fallos++; console.log("FALLÓ: " + (e && e.message)); }
  await browser.close(); server.close();
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE LO QUE LA BASE RECHAZÓ DE LA LAPTOP PASARON");
  process.exit(0);
})();
