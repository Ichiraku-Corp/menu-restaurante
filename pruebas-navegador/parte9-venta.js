// Parte 9 · precios de venta (Edgar, 13/12) en la tablet, con el Supabase falso y las funciones falsas de recorrido-shibu.js
// y de drops.js, en la Fire acostada (962×601):
//  w1 la carta dice solo lo que vale al venderla («1 token», «4 tokens»), sin la zona
//  w2 el pack y la ficha de póker se venden: «Abrir» o «Jugar» y «Vender por 8 tokens» o «por 1 token»; vender el pack da 8
//  w3 el potenciador de los espacios se vende a la mitad de lo que cuesta: «Vender por 6 tokens»; sale de los espacios
//  w4 la bandeja de la expendedora trae también los packs y las fichas, sin el conteo de la semana (no hay tope)
//  y sin errores de JavaScript.
// Uso: node pruebas-navegador/parte9-venta.js   (CAPTURA=carpeta guarda las capturas, al doble de resolución)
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
// Los precios nuevos encima de las funciones falsas de drops.js: cada carta vale la mitad de lo que cuesta (en tercios: común 3,
// poco común 6, raro 12, legendario 39; Tokio pack 24, Chef 30; fichas 3), sin tope semanal, una ficha roja en la mochila, y
// los potenciadores dicen en cuánto se venden (el Gato 8, el Trébol 10 y El rey, guardado, 6)
const EXTRAV = `(function () { var R = window.__R, D = window.__DRP, M = window.__MIS, V = window.__PV = { vobj: [], fuera: [903] };
  var vale = function (c) {
    if (c.tipo === 'ingrediente') return { comun: 3, poco: 6, raro: 12, leg: 39 }[c.rareza] || c.tercios;
    if (c.tipo === 'pack') return { 'pack-tokio': 24, 'pack-dessert': 24, 'pack-edo': 24, 'pack-chef': 30, 'pack-special': 39, 'pack-idol': 45 }[c.item] || 24;
    if (c.tipo === 'ficha') return 3;
    return c.tercios; };
  D.cartas.push({ id: 990, item: 'ficha-roja', tipo: 'ficha', nombre: 'Ficha roja', rareza: 'poco', acabado: '', icono: 'ficha-roja', tercios: 3, visto: true, origen: 'ficha' });
  var de = R.drp_estado;
  R.drp_estado = function (a) { D.cartas.forEach(function (c) { c.tercios = vale(c); }); var e = de(a);
    e.semana = { tercios: 0, tope: 0, cerrada: false, abre: '2026-12-14' };
    e.bolso.objetos = e.bolso.objetos.map(function (o) { return Object.assign({ venta: { 32: 8, 35: 10 }[o.comodin] || 0 }, o); });
    if (V.fuera.indexOf(903) >= 0) e.bolso.objetos.push({ id: 903, comodin: 53, nombre: 'El rey de los juegos', icono: '👑', texto: 'Si tu mesa pide 2 Hokage o más, el botín es seguro (100 %)',
      efecto: 'bt_rey', rareza: 'leg', de_pack: true, venta: 6, dias: 27778, sin_fin: true, empieza: false, fuera: true, movible: true });
    return e; };
  var ab = R.drp_abrir;
  R.drp_abrir = function (a) { var r = ab(a); (r.cartas || []).forEach(function (c) { c.tercios = vale(c); }); return r; };
  R.drp_vender_objeto = function (a) { V.vobj.push(a.p_compra); V.fuera = V.fuera.filter(function (x) { return x !== a.p_compra; });
    M.puntos[1] += 6; return { compra: a.p_compra, nombre: 'El rey de los juegos', ganados: 6, puntos: M.puntos[1], ocupados: 2, espacios: 2 }; };
})();`;
const PORT = 8972, URL = "http://localhost:" + PORT;

(async () => {
  await new Promise((r) => srv.listen(PORT, r)); const b = await chromium.launch();
  try {
    const ctx = await b.newContext({ viewport: { width: 962, height: 601 }, hasTouch: true, deviceScaleFactor: CAP ? 2 : 1 });
    const p = await ctx.newPage(); const err = []; p.on("pageerror", (e) => err.push(e.message)); p.on("dialog", (d) => d.accept());
    await p.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
      body: "window.__MENU=" + menu + ";" + FALSO + "\n" + FALSO_MIS + "\n" + FALSO_DRP + "\n" + EXTRAV }));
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
    await p.evaluate(() => document.getElementById("btnShibu").click()); await p.waitForSelector("#perfilDlg[open]"); await p.waitForTimeout(700); await letras();
    await seccion("mochila");
    const tocar = async (re) => { await p.evaluate((re) => { const x = [...document.querySelectorAll("#perfilBody .drp-ranuras > .drp-ranura[data-dclave]")]
      .find((r) => new RegExp(re).test(r.getAttribute("aria-label") || "")); if (x) x.click(); }, re); await p.waitForTimeout(300); };
    const detalle = () => p.evaluate(() => { const d = document.querySelector("#perfilBody .drp-det"); return d ? { txt: d.textContent,
      botones: [...d.querySelectorAll("[data-daccion]")].map((x) => x.dataset.daccion + ":" + x.textContent.replace(/\s+/g, " ").trim()).join(" | "),
      linea: (d.querySelector(".drp-carta .dc-z") || {}).textContent || "" } : null; });

    // ------------------------------------------------------------ w1 La carta dice solo lo que vale
    await tocar("^Fideos"); const fi = await detalle();
    await tocar("^Chashu"); const ch = await detalle();
    ok(!!fi && fi.linea === "1 token" && !!ch && ch.linea === "4 tokens" && /vender:Vender por 1 token/.test(fi.botones),
      "w1: la carta dice solo lo que vale al venderla, sin la zona: fideos «1 token», chashu «4 tokens» (" + (fi || {}).linea + " / " + (ch || {}).linea + ")");

    // ------------------------------------------------------------ w2 El pack y la ficha se venden
    await tocar("^Tokio pack"); const pk = await detalle();
    ok(!!pk && pk.botones === "abrir:Abrir pack | vender:Vender por 8 tokens", "w2: el Tokio pack (15) se abre o se vende por 8 tokens (" + (pk || {}).botones + ")");
    await p.evaluate(() => document.querySelector("#perfilBody .drp-det").scrollIntoView({ block: "end" })); await p.waitForTimeout(200);
    await foto("p9v-1-pack");
    await tocar("^Ficha roja"); const fr = await detalle();
    ok(!!fr && fr.botones === "jugar:Jugar Ruleta | vender:Vender por 1 token", "w2: la ficha roja se juega o se vende por 1 token (" + (fr || {}).botones + ")");
    await tocar("^Tokio pack");
    const s0 = await p.evaluate(() => window.__MIS.puntos[1]);
    await p.evaluate(() => document.querySelector('#perfilBody .drp-det [data-daccion="vender"]').click()); await p.waitForTimeout(900);
    const v = await p.evaluate(() => ({ saldo: window.__MIS.puntos[1], vendidas: window.__DRP.vendidas.length,
      packs: [...document.querySelectorAll("#perfilBody .drp-ranura[data-dclave]")].filter((x) => /^Tokio pack/.test(x.getAttribute("aria-label") || "")).length }));
    ok(v.saldo === s0 + 8 && v.vendidas === 1, "w2: vender el Tokio pack da 8 tokens (" + s0 + " → " + v.saldo + ")");

    // ------------------------------------------------------------ w3 El potenciador se vende
    await p.evaluate(() => document.querySelector('#perfilBody .drp-bo [data-dobj="903"]').click()); await p.waitForTimeout(350);
    const ob = await p.evaluate(() => { const d = document.querySelector("#perfilBody .drp-det.obj"); const b = d && d.querySelector("[data-dvobj]");
      return { boton: b ? b.textContent.replace(/\s+/g, " ").trim() : "", activo: !!b && !b.disabled }; });
    ok(ob.boton === "Vender por 6 tokens" && ob.activo, "w3: El rey de los juegos guardado se vende por 6 tokens, la mitad de lo que cuesta (12) (" + ob.boton + ")");
    await p.evaluate(() => document.querySelector("#perfilBody .drp-det.obj").scrollIntoView({ block: "end" })); await p.waitForTimeout(200);
    await foto("p9v-2-potenciador");
    await p.evaluate(() => document.querySelector("#perfilBody .drp-det.obj [data-dvobj]").click()); await p.waitForTimeout(900);
    const ob2 = await p.evaluate(() => ({ llamada: window.__PV.vobj.join(","), queda: !!document.querySelector('#perfilBody .drp-bo [data-dobj="903"]') }));
    ok(ob2.llamada === "903" && !ob2.queda, "w3: al venderlo se llama a la base y sale de los espacios (" + JSON.stringify(ob2) + ")");
    await p.evaluate(() => document.querySelector('#perfilBody .drp-bo [data-dobj="901"]').click()); await p.waitForTimeout(350);
    const gato = await p.evaluate(() => { const b = document.querySelector("#perfilBody .drp-det.obj [data-dvobj]"); return b ? b.textContent.replace(/\s+/g, " ").trim() : ""; });
    ok(gato === "Vender por 8 tokens", "w3: el Gato de la suerte puesto (16) se vende por 8 (" + gato + ")");

    // ------------------------------------------------------------ w4 La bandeja de la expendedora
    await seccion("tienda"); await p.waitForTimeout(400);
    await p.evaluate(() => document.getElementById("vmIrVender").click()); await p.waitForTimeout(600);
    const bj = await p.evaluate(() => ({ cab: (document.querySelector("#drpBandejaCaja .drp-bandeja-cab span") || {}).textContent || "",
      cartas: [...document.querySelectorAll("#drpBandejaCartas .drp-carta")].map((x) => x.getAttribute("aria-label") || "") }));
    ok(bj.cab === "Toca una carta y «Vender», o arrástrala a la máquina" && bj.cartas.some((x) => /^Chef pack/.test(x)) && bj.cartas.some((x) => /^Ficha roja/.test(x)),
      "w4: la bandeja trae también los packs y las fichas, sin el conteo de la semana (" + bj.cab + " · " + bj.cartas.length + " pilas)");
    await foto("p9v-3-bandeja");
    ok(err.length === 0, "sin errores de JavaScript" + (err.length ? ": " + err.join(" | ") : ""));
    await ctx.close();
  } finally { await b.close(); srv.close(); }
  console.log(fallos ? "FALLARON " + fallos : "TODAS LAS PRUEBAS DE LOS PRECIOS DE VENTA DE LA PARTE 9 PASARON");
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.log("FALLÓ: " + e.message); process.exit(1); });
