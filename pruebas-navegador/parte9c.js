// Parte 9 del plan, tanda C (Edgar, 13/12): los 11 potenciadores de cocina, espejos y objetos que se usan, en la tablet, con
// el Supabase falso y las funciones falsas de recorrido-shibu.js y de drops.js, en la Fire acostada (962×601):
//  c1 los 11 dibujos nuevos (obj-74 a obj-84, 32 × 32) cargan
//  c2 los espacios: el espejo muestra lo que copia (su dibujo en la esquina y «Copia: Gato de la suerte»); el Gato negro
//     michelin, «FIJO» y en su detalle hasta cuándo, con los botones apagados; el Extintor guardado, sus usos («1/2»)
//  c3 «Usar» la Moneda antimateria: elegir el ingrediente, cara o sello, la moneda que gira y «¡Salió cara! Acertaste»
//  c4 «Usar» la Máquina de jugo: la carta de Té pasa a ser de Leche y dice cuántos usos le quedan
//  c5 sacar el Bolso de otra dimensión: primero avisa cuántas cartas se pierden; al sacarlo, dice cuántas se perdieron
//  c6 al cocinar, si se quema y la Maid Gourmet salva 2: lo dice y muestra las 2 cartas que volvieron a la mochila
//  y sin errores de JavaScript.
// Uso: node pruebas-navegador/parte9c.js   (CAPTURA=carpeta guarda las capturas, al doble de resolución)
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
// Lo de la tanda C encima de las funciones falsas de drops.js: puestos, el Espejo de mano (copia al Gato de la suerte de su
// derecha), el Gato de la suerte y el Gato negro michelin (fijo hasta pasado mañana) o, con P.bolso, el Bolso de otra dimensión;
// guardados, el Extintor (1 de 2 usos), la Moneda antimateria y la Máquina de jugo (2 de 5 usos)
const EXTRA9C = `(function () { var R = window.__R, D = window.__DRP, M = window.__MIS, P = window.__P9C = { usar: [], mover: [], bolso: false };
  var f = new Date(Date.now() + 2 * 864e5);
  P.fijo = f.getFullYear() + '-' + ('0' + (f.getMonth() + 1)).slice(-2) + '-' + ('0' + f.getDate()).slice(-2);
  function obj(id, comodin, nombre, efecto, rareza, texto, extra) {
    return Object.assign({ id: id, comodin: comodin, nombre: nombre, icono: '✨', texto: texto, efecto: efecto, rareza: rareza, dias: 27778, sin_fin: true,
                           empieza: false, fuera: false, movible: true, venta: 3 }, extra || {}); }
  var de = R.drp_estado;
  R.drp_estado = function (a) { var e = de(a);
    e.bolso.objetos = [
      obj(921, 80, 'Espejo de mano', 'bt_espejo_der', 'raro', 'Hace lo mismo que el potenciador de su derecha', { copia: { comodin: 32, nombre: 'Gato de la suerte' }, venta: 9 }),
      obj(922, 32, 'Gato de la suerte', 'drp_suerte', 'poco', 'Cada mesa tuya suma +7 % de botín, y al cocinar se te quema 10 % menos', { venta: 6 }),
      P.bolso ? obj(926, 79, 'Bolso de otra dimensión', 'bt_bolso_dim', 'poco', '+5 espacios en la mochila. Si lo sacas y no caben, se pierden las cartas que sobran',
                    { pierde: { sacar: 3, vender: 2 }, venta: 5 })
              : obj(923, 78, 'Gato negro michelin', 'bt_gato_negro', 'raro', '+10 % de que la receta salga bien y −10 % de botín. Una vez puesto, no se saca en 3 días',
                    { fijo_hasta: P.fijo, venta: 4 }),
      obj(924, 77, 'Extintor', 'bt_extintor', 'comun', 'Si se te quema un plato, salvas todos sus ingredientes. 2 usos', { fuera: true, usos: 1, usos_max: 2, venta: 2 }),
      obj(925, 84, 'Moneda antimateria', 'bt_moneda', 'raro', 'Eliges un ingrediente de tu mochila y cara o sello. Si aciertas, se duplica; si fallas, se pierde',
          { fuera: true, usable: true, venta: 6 }),
      obj(927, 82, 'Máquina de jugo', 'bt_jugo', 'poco', 'Cambia 1 ingrediente por un líquido al azar de la misma rareza. 5 usos', { fuera: true, usable: true, usos: 2, usos_max: 5 })];
    e.bolso.espacios = 3; e.bolso.ocupados = 3;
    return e; };
  R.drp_usar_objeto = function (a) { P.usar.push(a);
    var c = D.cartas.find(function (x) { return x.id === a.p_carta; });
    if (!c) throw { message: 'Esa carta ya no está en tu mochila' };
    if (a.p_compra === 927) {
      var n = Object.assign({}, c, { id: ++D.seq, item: 'leche', nombre: 'Leche', icono: 'leche' });
      D.cartas = D.cartas.filter(function (x) { return x !== c; }).concat([n]);
      return { objeto: { id: 927, efecto: 'bt_jugo', nombre: 'Máquina de jugo', usos: 3, max: 5, gastado: false }, antes: c, lado: null, salio: null, gano: true, carta: n }; }
    var d = Object.assign({}, c, { id: ++D.seq }); D.cartas.push(d);
    return { objeto: { id: 925, efecto: 'bt_moneda', nombre: 'Moneda antimateria', gastado: false }, antes: c, lado: a.p_lado, salio: 'cara', gano: a.p_lado === 'cara', carta: d }; };
  var bm = R.drp_bolso_mover;
  R.drp_bolso_mover = function (a) { if (a.p_compra !== 926) return bm(a);
    P.mover.push(a); P.bolso = false; D.cartas = D.cartas.slice(0, D.cartas.length - 3);
    return { id: 926, fuera: true, ocupados: 2, espacios: 3, perdidas: { n: 3, cartas: [] } }; };
  var co = R.drp_cocinar;
  R.drp_cocinar = function (a) { var r = co(a);
    if (r.quemado) r.salvo = { n: 2, quienes: [{ efecto: 'bt_gourmet', nombre: 'Maid Gourmet', espejo: false, n: 2 }],
      cartas: [{ id: 9901, item: 'empanizado', tipo: 'ingrediente', nombre: 'Empanizado', icono: 'empanizado', acabado: '', rareza: 'comun', zona: 'edo' },
               { id: 9902, item: 'huevo', tipo: 'ingrediente', nombre: 'Huevo', icono: 'huevo', acabado: '', rareza: 'comun', zona: 'tokio' }] };
    return r; };
})();`;
const PORT = 8975, URL = "http://localhost:" + PORT;

(async () => {
  await new Promise((r) => srv.listen(PORT, r)); const b = await chromium.launch();
  try {
    const ctx = await b.newContext({ viewport: { width: 962, height: 601 }, hasTouch: true, deviceScaleFactor: CAP ? 2 : 1 });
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
    const foto = async (n) => { if (CAP) await p.screenshot({ path: path.join(CAP, n + ".png") }); };
    const seccion = async (t) => { await p.evaluate((t) => document.querySelector('#perfilLado [data-hub="' + t + '"]').click(), t); await p.waitForTimeout(700); await letras(); };
    const dlg = () => p.evaluate(() => { const d = document.getElementById("drpDlg"); return d && d.open ? { h: (d.querySelector("h2") || {}).textContent || "",
      sub: (d.querySelector(".dd-sub") || {}).textContent || "", bot: [...d.querySelectorAll(".dd-bot button")].map((x) => x.textContent.trim()).join(" | ") } : null; });
    const boton = (re) => p.evaluate((re) => { const x = [...document.querySelectorAll("#drpDlg .dd-bot button")].find((b) => new RegExp(re).test(b.textContent)); if (x) x.click(); return !!x; }, re);

    // ------------------------------------------------------------ c1 Los 11 dibujos nuevos
    const px = await p.evaluate(async () => {
      const r = [];
      for (let id = 74; id <= 84; id++) {
        const src = vmObjPx(id), i = new Image(); i.src = src;
        await new Promise((ok) => { i.onload = i.onerror = ok; });
        r.push(src && i.naturalWidth === 32 && i.naturalHeight === 32 ? "ok" : id + ":" + src + ":" + i.naturalWidth);
      }
      return { mal: r.filter((x) => x !== "ok"), fuera: vmObjPx(85) };
    });
    ok(px.mal.length === 0 && px.fuera === "", "c1: los 11 dibujos nuevos (obj-74 a obj-84) cargan en 32 × 32 (" + px.mal.join(", ") + ")");

    // ------------------------------------------------------------ c2 Los espacios: espejo, Gato negro fijo y usos
    await p.evaluate(() => document.getElementById("btnShibu").click()); await p.waitForSelector("#perfilDlg[open]"); await p.waitForTimeout(700); await letras();
    await seccion("mochila");
    const casilla = (id, donde) => p.evaluate(([id, donde]) => { const s = document.querySelector("#perfilBody " + donde + ' [data-dobj="' + id + '"]');
      return s ? { aria: s.getAttribute("aria-label"), cuenta: (s.querySelector(".dr-cuenta") || {}).textContent || "", fijo: (s.querySelector(".dr-fijo") || {}).textContent || "",
                   copia: ((s.querySelector(".dr-copia img") || {}).src || "").replace(/^.*\//, "") } : null; }, [id, donde]);
    const esp = await casilla(921, ".drp-bo"), negro = await casilla(923, ".drp-bo"), ext = await casilla(924, ".drp-ranuras");
    const dia = await p.evaluate(() => drpDiaSig(window.__P9C.fijo));
    ok(!!esp && esp.copia === "obj-32.png" && /copia a Gato de la suerte$/.test(esp.aria) && !!negro && negro.fijo === "FIJO" && negro.aria.indexOf("no se saca hasta el " + dia) > 0
      && !!ext && ext.cuenta === "1/2",
      "c2: el espejo lleva el dibujo de lo que copia, el Gato negro dice «FIJO» y el Extintor guardado «1/2» (" + JSON.stringify([esp, negro, ext]) + ")");
    await p.evaluate(() => document.querySelector('#perfilBody .drp-bo [data-dobj="923"]').click()); await p.waitForTimeout(350);
    const dn = await p.evaluate(() => { const d = document.querySelector("#perfilBody .drp-det.obj");
      return d ? { nota: [...d.querySelectorAll(".dd-mesas")].map((x) => x.textContent).join(" "), apagados: [...d.querySelectorAll(".drp-acciones button")].map((x) => x.disabled).join(",") } : null; });
    ok(!!dn && dn.nota.indexOf("No se puede sacar ni vender hasta el " + dia + ".") >= 0 && dn.apagados === "true,true",
      "c2: en su detalle dice hasta cuándo no se saca ni se vende y los 2 botones están apagados (" + JSON.stringify(dn) + ")");
    await p.evaluate(() => document.querySelector("#perfilBody .drp-det.obj").scrollIntoView({ block: "end" })); await p.waitForTimeout(200);
    await foto("p9c-1-gato-fijo");
    await p.evaluate(() => document.querySelector('#perfilBody .drp-bo [data-dobj="921"]').click()); await p.waitForTimeout(350);
    const de = await p.evaluate(() => (document.querySelector("#perfilBody .drp-det.obj .dd-copia") || {}).textContent || "");
    ok(de === "Copia: Gato de la suerte", "c2: el espejo dice qué copia (" + de + ")");
    await p.evaluate(() => document.querySelector("#perfilBody .drp-det.obj").scrollIntoView({ block: "end" })); await p.waitForTimeout(200);
    await foto("p9c-2-espejo");

    // ------------------------------------------------------------ c3 «Usar» la Moneda antimateria
    await p.evaluate(() => document.querySelector('#perfilBody .drp-ranuras [data-dobj="925"]').click()); await p.waitForTimeout(350);
    const us = await p.evaluate(() => { const x = document.querySelector('#perfilBody .drp-det.obj [data-dusar="925"]'); return x ? { txt: x.textContent.replace(/\s+/g, " ").trim(), off: x.disabled } : null; });
    ok(!!us && us.txt === "Usar en un ingrediente" && !us.off, "c3: la Moneda guardada tiene «Usar» (" + JSON.stringify(us) + ")");
    await p.evaluate(() => document.querySelector('#perfilBody .drp-det.obj [data-dusar="925"]').click()); await p.waitForSelector("#drpDlg[open]"); await p.waitForTimeout(400); await letras();
    const el = await p.evaluate(() => ({ n: document.querySelectorAll("#drpDlg .dd-elige [data-dusarcarta]").length,
      ings: [...document.querySelectorAll("#drpDlg .dd-elige [data-dusarcarta]")].map((x) => (x.getAttribute("aria-label") || "").split(",")[0]).join(" | "),
      h: document.querySelector("#drpDlg h2").textContent, sub: document.querySelector("#drpDlg .dd-sub").textContent }));
    ok(el.n >= 5 && el.h === "Moneda antimateria" && el.sub === "Elige el ingrediente que quieres duplicar" && !/Receta|pack/i.test(el.ings),
      "c3: primero se elige uno de los ingredientes de la mochila (" + el.n + ": " + el.ings + ")");
    await foto("p9c-3-elige");
    await p.evaluate(() => { const x = [...document.querySelectorAll("#drpDlg .dd-elige [data-dusarcarta]")].find((b) => /^Fideos/.test(b.getAttribute("aria-label") || "")); x.click(); });
    await p.waitForTimeout(400);
    const ld = await dlg();
    ok(!!ld && ld.h === "¿Cara o sello?" && ld.sub === "Si aciertas, tu carta de Fideos se duplica; si fallas, se pierde."
      && (await p.evaluate(() => [...document.querySelectorAll("#drpDlg [data-dlado] b")].map((x) => x.textContent.trim()).join(","))) === "Cara,Sello",
      "c3: después, cara o sello (" + JSON.stringify(ld) + ")");
    await foto("p9c-4-cara-o-sello");
    await p.evaluate(() => document.querySelector('#drpDlg [data-dlado="cara"]').click()); await p.waitForTimeout(250);
    const gira = await p.evaluate(() => ({ h: document.querySelector("#drpDlg h2").textContent, gira: !!document.querySelector("#drpDlg .dd-moneda.gira") }));
    ok(gira.h === "¡Lanzando la moneda!" && gira.gira, "c3: la moneda gira mientras la base decide (" + JSON.stringify(gira) + ")");
    await p.waitForTimeout(1900);
    const fin = await dlg(), llamada = await p.evaluate(() => JSON.stringify(window.__P9C.usar[0] || null));
    ok(!!fin && fin.h === "¡Salió cara! Acertaste" && fin.sub === "Ganaste otra carta de Fideos." &&
       (await p.evaluate(() => !!document.querySelector("#drpDlg .dd-moneda.es-cara") && !!document.querySelector("#drpDlg .drp-carta"))) &&
       /"p_compra":925/.test(llamada) && /"p_lado":"cara"/.test(llamada),
      "c3: «¡Salió cara! Acertaste»: la moneda queda en cara y se ve la carta duplicada (" + JSON.stringify(fin) + " " + llamada + ")");
    await p.waitForTimeout(500);
    await foto("p9c-5-moneda");
    await boton("Listo"); await p.waitForTimeout(500);

    // ------------------------------------------------------------ c4 «Usar» la Máquina de jugo
    await p.evaluate(() => document.querySelector('#perfilBody .drp-ranuras [data-dobj="927"]').click()); await p.waitForTimeout(350);
    await p.evaluate(() => document.querySelector('#perfilBody .drp-det.obj [data-dusar="927"]').click()); await p.waitForSelector("#drpDlg[open]"); await p.waitForTimeout(400);
    await p.evaluate(() => { const x = [...document.querySelectorAll("#drpDlg .dd-elige [data-dusarcarta]")].find((b) => /^Té/.test(b.getAttribute("aria-label") || "")); x.click(); });
    await p.waitForTimeout(700);
    const jg = await dlg();
    ok(!!jg && jg.h === "¡Listo!" && jg.sub === "Cambiaste tu carta de Té por Leche. A la Máquina de jugo le quedan 2 usos." && /"p_compra":927/.test(await p.evaluate(() => JSON.stringify(window.__P9C.usar[1] || null))),
      "c4: la Máquina de jugo cambia el Té por Leche y dice cuántos usos le quedan (" + JSON.stringify(jg) + ")");
    await foto("p9c-6-jugo");
    await boton("Listo"); await p.waitForTimeout(400);

    // ------------------------------------------------------------ c5 Sacar el Bolso de otra dimensión
    await p.evaluate(() => { window.__P9C.bolso = true; return drpPide(true); }); await p.waitForTimeout(700);
    await p.evaluate(() => document.querySelector('#perfilBody .drp-bo [data-dobj="926"]').click()); await p.waitForTimeout(350);
    await p.evaluate(() => document.querySelector('#perfilBody .drp-det.obj [data-dbolso="926"]').click()); await p.waitForSelector("#drpDlg[open]"); await p.waitForTimeout(400);
    const bo = await dlg();
    ok(!!bo && bo.h === "¿Sacar el Bolso de otra dimensión?" && bo.sub === "Sin él tu mochila tiene 5 espacios menos: se pierden 3 cartas, las últimas que entraron."
      && bo.bot === "Sí, sacarlo | No" && (await p.evaluate(() => window.__P9C.mover.length)) === 0,
      "c5: antes de sacar el Bolso, avisa cuántas cartas se pierden (" + JSON.stringify(bo) + ")");
    await foto("p9c-7-bolso");
    await boton("Sí, sacarlo"); await p.waitForTimeout(600);
    const sa = await p.evaluate(() => ({ mover: JSON.stringify(window.__P9C.mover), toast: document.getElementById("toast").textContent }));
    ok(/"p_compra":926/.test(sa.mover) && /"p_dentro":false/.test(sa.mover) && sa.toast === "Se perdieron 3 cartas: no cabían en tu mochila sin el Bolso.",
      "c5: al confirmar se saca y dice cuántas cartas se perdieron (" + JSON.stringify(sa) + ")");

    // ------------------------------------------------------------ c6 Se quema y la Maid Gourmet salva 2
    await p.evaluate(() => { window.__DRP.quemar = true; drpCocinar("okonomiyaki"); });
    await p.waitForTimeout(3600); await letras();
    const qm = await p.evaluate(() => ({ h: document.querySelector("#drpDlg h2").textContent, sub: (document.querySelector("#drpDlg .dd-sub") || {}).textContent,
      cartas: document.querySelectorAll("#drpDlg .dd-salvadas .drp-ranura").length,
      listo: (() => { const b = document.querySelector("#drpDlg .dd-bot button"), d = document.getElementById("drpDlg"); if (!b) return false;
        const r = b.getBoundingClientRect(), q = d.getBoundingClientRect(); return r.bottom <= q.bottom && r.bottom <= innerHeight; })() }));
    ok(qm.h === "¡Se quemó!" && qm.sub === "Se salvaron 2 ingredientes gracias a Maid Gourmet: volvieron a tu mochila." && qm.cartas === 2 && qm.listo,
      "c6: si se quema y la Maid Gourmet salva 2, lo dice, muestra las 2 cartas y «Listo» se ve entero (" + JSON.stringify(qm) + ")");
    await foto("p9c-8-salvadas");
    ok(err.length === 0, "sin errores de JavaScript" + (err.length ? ": " + err.join(" | ") : ""));
    await ctx.close();
  } finally { await b.close(); srv.close(); }
  console.log(fallos ? "FALLARON " + fallos : "TODAS LAS PRUEBAS DE LA TANDA C DE LA PARTE 9 PASARON");
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.log("FALLÓ: " + e.message); process.exit(1); });
