// Parte 9 del plan, tanda B (Edgar, 13/12): los 14 potenciadores de contadores y azar en la tablet, con el Supabase falso y
// las funciones falsas de recorrido-shibu.js y de drops.js, en la Fire acostada (962×601):
//  b1 los 14 dibujos nuevos (obj-60 a obj-73, 32 × 32) y el del vale de refresco cargan
//  b2 los espacios de potenciador: cada contador en su casilla («12/30» del Reloj de arena, «+5» de la Señorita mochi) y en
//     su detalle («Lleva 12 de 30»)
//  b3 el vale de refresco en la mochila: dice solo lo que hace, no tiene precio y se canjea; al canjear se llama a la base y
//     sale de la mochila
//  b4 con la Membresía, «Cambiar» dice «Gratis» y pregunta «Cambiar gratis»; después de usarla vuelve a costar 5
//  b5 el botín de la mesa: «−10 % · Jarra de propinas», «+1 a 6 % · Dado de pan», «Se tira al cobrar · Dado d20»,
//     «×1,5 · Gallina dorada», «+5 puntos · Señorita mochi» y «5 % de 1 ítem más · Guantes mágicos»
//  y sin errores de JavaScript.
// Uso: node pruebas-navegador/parte9b.js   (CAPTURA=carpeta guarda las capturas, al doble de resolución)
"use strict";
const fs = require("fs"), path = require("path"), http = require("http"), { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const CAP = process.env.CAPTURA ? path.resolve(process.env.CAPTURA) : ""; if (CAP) fs.mkdirSync(CAP, { recursive: true });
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
if (!FALSO_MIS || !FALSO_DRP) { console.log("FALLÓ: no encontré las funciones falsas de recorrido-shibu.js o de drops.js"); process.exit(1); }
const FALSO = fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8");
const menu = fs.readFileSync(path.join(ROOT, "data/menu.json"), "utf8");
// Lo de la tanda B encima de las funciones falsas de drops.js: en los espacios, el Reloj de arena (12 de 30), la Señorita mochi
// (+5) y la Membresía; en la mochila, un vale de refresco; «Cambiar» gratis hasta usarlo; el botín de la mesa con los nuevos
const EXTRA9B = `(function () { var R = window.__R, D = window.__DRP, M = window.__MIS, P = window.__P9B = { canje: [], gratis: true };
  D.cartas.push({ id: 995, item: 'vale-refresco', tipo: 'vale', nombre: 'Vale de refresco', rareza: 'poco', acabado: '', icono: 'vale-refresco', tercios: 0,
                  visto: true, origen: 'mesa' });
  var de = R.drp_estado;
  R.drp_estado = function (a) { var e = de(a);
    e.bolso.objetos = e.bolso.objetos.concat([
      { id: 911, comodin: 60, nombre: 'Reloj de arena', icono: '⏳', texto: 'Cada 30 mesas tuyas te da 1 pack al azar y vuelve a empezar', efecto: 'bt_reloj',
        rareza: 'leg', cuenta: 12, meta: 30, dias: 27778, sin_fin: true, empieza: false, fuera: false, movible: true },
      { id: 912, comodin: 64, nombre: 'Señorita mochi', icono: '🍡', texto: 'Cada mesa tuya sin botín le suma +1 de botín; cuando sale botín, vuelve a 0',
        efecto: 'bt_mochi', rareza: 'raro', bono: 5, dias: 27778, sin_fin: true, empieza: false, fuera: false, movible: true },
      { id: 913, comodin: 73, nombre: 'Membresía', icono: '💳', texto: '«Cambiar» la expendedora gratis 1 vez al día', efecto: 'bt_membresia',
        rareza: 'raro', dias: 27778, sin_fin: true, empieza: false, fuera: false, movible: true }]);
    e.bolso.espacios = Math.max(e.bolso.espacios || 0, e.bolso.objetos.filter(function (o) { return !o.fuera; }).length);
    e.cambio = Object.assign({}, e.cambio, { gratis: P.gratis });
    return e; };
  R.drp_canjear = function (a) { P.canje.push(a.p_carta); D.cartas = D.cartas.filter(function (c) { return c.id !== a.p_carta; });
    return { carta: a.p_carta, nombre: 'Vale de refresco', premio: 'Refresco', order_id: 777 }; };
  var cm = R.drp_cambiar_maquina;
  R.drp_cambiar_maquina = function (a) { if (!P.gratis) return cm(a); P.gratis = false; D.vuelta++;
    return { vuelta: D.vuelta, pagado: 0, puntos: M.puntos[1], precio: 5, gratis: false }; };
  var li = R.drp_lista;
  R.drp_lista = function (a) { var l = li(a);
    l.puntos = 14; l.extra = -10; l.chance = 14.3;
    l.detalle = [{ nombre: 'Ramen de la casa', n: 3, puntos: 9 }, { nombre: 'Té verde', n: 1, puntos: 1 }];
    l.extras = [{ efecto: 'bt_jarra', nombre: 'Jarra de propinas', pct: -10, texto: '−10 %' },
                { efecto: 'bt_dado_pan', nombre: 'Dado de pan', texto: '+1 a 6 %' },
                { efecto: 'bt_d20', nombre: 'Dado d20', texto: 'Se tira al cobrar' },
                { efecto: 'bt_gallina', nombre: 'Gallina dorada', mult: 1.5 },
                { efecto: 'bt_mochi', nombre: 'Señorita mochi', puntos: 5 },
                { efecto: 'bt_guantes', nombre: 'Guantes mágicos', texto: '5 % de 1 ítem más' }];
    l.objetos = ['Jarra de propinas', 'Dado de pan', 'Dado d20', 'Gallina dorada', 'Señorita mochi', 'Guantes mágicos'];
    return l; };
})();`;
const PORT = 8973, URL = "http://localhost:" + PORT;

(async () => {
  await new Promise((r) => srv.listen(PORT, r)); const b = await chromium.launch();
  try {
    const ctx = await b.newContext({ viewport: { width: 962, height: 601 }, hasTouch: true, deviceScaleFactor: CAP ? 2 : 1 });
    const p = await ctx.newPage(); const err = []; p.on("pageerror", (e) => err.push(e.message)); p.on("dialog", (d) => d.accept());
    await p.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
      body: "window.__MENU=" + menu + ";" + FALSO + "\n" + FALSO_MIS + "\n" + FALSO_DRP + "\n" + EXTRA9B }));
    await p.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
    await p.goto(URL + "/pos.html"); await p.fill("#devEmail", "a@b.c"); await p.fill("#devPass", "x"); await p.click("#device button");
    for (const c of "1111") await p.click(`#pad [data-k="${c}"]`);
    await p.waitForSelector("#tablesView:not(.hidden)"); await p.waitForTimeout(300);
    if (await p.isVisible("#annDlg")) await p.keyboard.press("Escape");
    await p.waitForSelector("#shibuDlg[open]", { timeout: 6000 }).catch(() => {});
    if (await p.isVisible("#shibuDlg")) await p.evaluate(() => document.getElementById("shibuOk").click());
    await p.waitForTimeout(300);
    const letras = () => p.evaluate(() => document.fonts.ready.then(() => true));
    const foto = async (n) => { if (CAP) await p.screenshot({ path: path.join(CAP, n + ".png") }); };
    const seccion = async (t) => { await p.evaluate((t) => document.querySelector('#perfilLado [data-hub="' + t + '"]').click(), t); await p.waitForTimeout(700); await letras(); };

    // ------------------------------------------------------------ b1 Los 14 dibujos nuevos y el vale
    const px = await p.evaluate(async () => {
      const r = [], carga = async (src) => { const i = new Image(); i.src = src; await new Promise((ok) => { i.onload = i.onerror = ok; }); return i; };
      for (let id = 60; id <= 73; id++) { const src = vmObjPx(id), i = await carga(src); r.push(src && i.naturalWidth === 32 && i.naturalHeight === 32 ? "ok" : id + ":" + src + ":" + i.naturalWidth); }
      const v = await carga("assets/drops/vale-refresco.png");
      return { mal: r.filter((x) => x !== "ok"), vale: v.naturalWidth + "×" + v.naturalHeight, fuera: vmObjPx(85) };
    });
    ok(px.mal.length === 0 && px.vale === "32×32" && px.fuera === "",
      "b1: los 14 dibujos nuevos (obj-60 a obj-73) y el vale de refresco cargan en 32 × 32 (" + px.mal.join(", ") + ")");

    // ------------------------------------------------------------ b2 Los contadores en los espacios
    await p.evaluate(() => document.getElementById("btnShibu").click()); await p.waitForSelector("#perfilDlg[open]"); await p.waitForTimeout(700); await letras();
    await seccion("mochila");
    const ranura = (id) => p.evaluate((id) => { const s = document.querySelector('#perfilBody .drp-bo [data-dobj="' + id + '"]');
      return s ? { cuenta: (s.querySelector(".dr-cuenta") || {}).textContent || "", aria: s.getAttribute("aria-label") } : null; }, id);
    const reloj = await ranura(911), mochi = await ranura(912), memb = await ranura(913);
    ok(!!reloj && reloj.cuenta === "12/30" && /lleva 12 de 30$/.test(reloj.aria) && !!mochi && mochi.cuenta === "+5" && /suma \+5 de botín$/.test(mochi.aria)
      && !!memb && memb.cuenta === "",
      "b2: cada contador en su casilla: «12/30» del Reloj de arena, «+5» de la Señorita mochi; la Membresía no tiene (" +
      JSON.stringify([reloj && reloj.cuenta, mochi && mochi.cuenta, memb && memb.cuenta]) + ")");
    await p.evaluate(() => document.querySelector('#perfilBody .drp-bo [data-dobj="911"]').click()); await p.waitForTimeout(350);
    const dr = await p.evaluate(() => { const d = document.querySelector("#perfilBody .drp-det.obj");
      return d ? { chip: (d.querySelector(".dd-cuenta") || {}).textContent || "", que: (d.querySelector(".dd-que") || {}).textContent || "" } : null; });
    ok(!!dr && dr.chip === "Lleva 12 de 30" && dr.que === "Cada 30 mesas tuyas te da 1 pack al azar y vuelve a empezar",
      "b2: en su detalle, «Lleva 12 de 30» y solo lo que hace (" + JSON.stringify(dr) + ")");
    await p.evaluate(() => document.querySelector("#perfilBody .drp-det.obj").scrollIntoView({ block: "end" })); await p.waitForTimeout(200);
    await foto("p9b-1-espacios");

    // ------------------------------------------------------------ b3 El vale de refresco
    const tocar = async (re) => { await p.evaluate((re) => { const x = [...document.querySelectorAll("#perfilBody .drp-ranuras > .drp-ranura[data-dclave]")]
      .find((r) => new RegExp(re).test(r.getAttribute("aria-label") || "")); if (x) x.click(); }, re); await p.waitForTimeout(300); };
    await tocar("^Vale de refresco");
    const vl = await p.evaluate(() => { const d = document.querySelector("#perfilBody .drp-det"); return d ? { txt: d.textContent,
      botones: [...d.querySelectorAll("[data-daccion]")].map((x) => x.dataset.daccion + ":" + x.textContent.replace(/\s+/g, " ").trim()).join(" | "),
      linea: (d.querySelector(".drp-carta .dc-z") || {}).textContent || "", img: (d.querySelector(".drp-carta img") || {}).src || "" } : null; });
    ok(!!vl && vl.botones === "canjear:Canjear refresco gratis" && /Canjéalo por un refresco gratis\./.test(vl.txt) && vl.linea === "" && /vale-refresco\.png$/.test(vl.img),
      "b3: el vale dice solo lo que hace, no tiene precio y se canjea (" + JSON.stringify(vl) + ")");
    await p.evaluate(() => document.querySelector("#perfilBody .drp-det").scrollIntoView({ block: "end" })); await p.waitForTimeout(200);
    await foto("p9b-2-vale");
    await p.evaluate(() => document.querySelector('#perfilBody .drp-det [data-daccion="canjear"]').click()); await p.waitForTimeout(900);
    const vc = await p.evaluate(() => ({ canje: window.__P9B.canje.join(","),
      queda: [...document.querySelectorAll("#perfilBody .drp-ranura[data-dclave]")].some((x) => /^Vale de refresco/.test(x.getAttribute("aria-label") || "")) }));
    ok(vc.canje === "995" && !vc.queda, "b3: al canjearlo se llama a la base y sale de la mochila (" + JSON.stringify(vc) + ")");

    // ------------------------------------------------------------ b4 «Cambiar» gratis con la Membresía
    await seccion("tienda"); await p.waitForTimeout(400);
    const cb0 = await p.evaluate(() => { const c = document.getElementById("vmCambiar"); return c ? { b: c.querySelector("b").textContent, aria: c.getAttribute("aria-label") } : null; });
    ok(!!cb0 && cb0.b === "Gratis" && cb0.aria === "Cambiar la máquina gratis", "b4: con la Membresía, «Cambiar» dice «Gratis» (" + JSON.stringify(cb0) + ")");
    await foto("p9b-3-cambiar");
    await p.evaluate(() => document.getElementById("vmCambiar").click()); await p.waitForSelector("#drpDlg[open]"); await p.waitForTimeout(400);
    const dlg = await p.evaluate(() => ({ txt: document.querySelector("#drpDlg").textContent,
      si: [...document.querySelectorAll("#drpDlg button")].map((x) => x.textContent.trim()).join(" | ") }));
    ok(/Gratis con tu Membresía/.test(dlg.txt) && /Cambiar gratis/.test(dlg.si), "b4: pregunta «Cambiar gratis» (" + dlg.si + ")");
    await p.evaluate(() => { const x = [...document.querySelectorAll("#drpDlg button")].find((b) => /Cambiar gratis/.test(b.textContent)); if (x) x.click(); });
    await p.waitForTimeout(1500);
    const cb1 = await p.evaluate(() => { const c = document.getElementById("vmCambiar"); return c ? { b: c.querySelector("b").textContent, aria: c.getAttribute("aria-label") } : null; });
    ok(!!cb1 && cb1.aria === "Cambiar la máquina por 5 tokens" && /5/.test(cb1.b), "b4: después de usarla, vuelve a costar 5 (" + JSON.stringify(cb1) + ")");

    // ------------------------------------------------------------ b5 El botín de la mesa
    await p.evaluate(() => { const d = document.getElementById("perfilDlg"); if (d.open) d.close(); });
    await p.waitForTimeout(300);
    await p.click("#tablesView [data-table]");
    await p.waitForSelector("#orderView:not(.hidden)", { timeout: 8000 }); await p.waitForTimeout(400);
    await p.evaluate(() => drpListaAbre(cur.order)); await p.waitForSelector("#drpDlg[open]"); await p.waitForTimeout(600); await letras();
    const ex = await p.evaluate(() => [...document.querySelectorAll("#drpDlg .dbt-extra")].map((x) => x.textContent + "|" + x.className).join(" / "));
    ok(ex === "−10 % · Jarra de propinas|dbt-extra menos / +1 a 6 % · Dado de pan|dbt-extra / Se tira al cobrar · Dado d20|dbt-extra dado / " +
              "×1,5 · Gallina dorada|dbt-extra mult / +5 puntos · Señorita mochi|dbt-extra pts / 5 % de 1 ítem más · Guantes mágicos|dbt-extra",
      "b5: el botín dice lo de cada potenciador nuevo (" + ex + ")");
    await foto("p9b-4-botin");
    ok(err.length === 0, "sin errores de JavaScript" + (err.length ? ": " + err.join(" | ") : ""));
    await ctx.close();
  } finally { await b.close(); srv.close(); }
  console.log(fallos ? "FALLARON " + fallos : "TODAS LAS PRUEBAS DE LA TANDA B DE LA PARTE 9 PASARON");
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.log("FALLÓ: " + e.message); process.exit(1); });
