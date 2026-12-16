// Lo comprado en la tienda cae en la mochila (Edgar, 13/12: «al comprar, va automáticamente al inventario. Si no hay espacio
// en el inventario se equipa automáticamente en un espacio libre de potenciador, y si no hay espacio en ninguno, no deja
// comprarlo»), con el Supabase falso y las funciones falsas de recorrido-shibu.js y de drops.js, en la Fire acostada (962×601):
//  g1 la compra no pregunta nada: va a la mochila; la pantalla dice «A TU MOCHILA» y Shibu, que quedó en la mochila
//  g2 en la mochila se ve con las cartas y ocupa un espacio; en los espacios de potenciador queda solo lo puesto; desde la
//     mochila se pone en su espacio o se vende, y lo puesto se guarda con «Guardar en la mochila»
//  g3 con la mochila llena se pone solo en un espacio de potenciador libre (también con mesas abiertas)
//  g4 con la mochila y los espacios llenos no se compra («Sin lugar»)
//  g5 el que ya tiene en la mochila dice «En tu mochila»; el Regalo pregunta lo de siempre
//  g6 la Foto de equipo con los espacios llenos (Edgar, 16/12: «si no hay espacio en el lugar de los potenciadores, pasa al
//     inventario»): se compra y queda en la mochila; desde ahí se pone (con el aviso verde de qué pasa hoy) y, puesta, ya no se saca
//  y sin errores de JavaScript.
// Uso: node pruebas-navegador/tienda-guardar.js   (CAPTURA=carpeta guarda las capturas, al doble de resolución)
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
// Encima de las funciones falsas: la fila de potenciadores del día (Sello Hokage, Gallina dorada, Foto de equipo y el Regalo),
// 2 espacios de potenciador (el Gato puesto) y una compra que hace lo de la base: a la mochila si le queda lugar; si no, puesto
// en un espacio libre (aunque tenga mesas abiertas); si no hay en ninguno, no se compra
const EXTRA_TG = `(function () { var R = window.__R, D = window.__DRP, M = window.__MIS;
  var P = window.__TG = { compras: [], espacios: 2, seq: 950, llena: false,
    puestos: [{ id: 901, comodin: 32, nombre: 'Gato de la suerte', icono: '🐈', texto: 'Cada mesa tuya suma +7 % de botín, y al cocinar se te quema 10 % menos',
                efecto: 'drp_suerte', rareza: 'comun', venta: 8, dias: 27778, sin_fin: true, empieza: false, ocupa: true, fuera: false, movible: true }],
    cat: [{ id: 41, nombre: 'Sello Hokage', texto: 'Cada Hokage de tu mesa da +5 puntos de botín más', icono: '🔖', efecto: 'bt_hokage', nivel: 0, puntos: 19,
            dias: 3, rareza: 'comun', elige: null, movible: true },
          { id: 68, nombre: 'Gallina dorada', texto: '×1,5 la chance de botín; cada vez que te da botín, 1 de cada 5 veces se rompe', icono: '🐔',
            efecto: 'bt_gallina', nivel: 0, puntos: 4, dias: 3, rareza: 'poco', elige: null, movible: true },
          { id: 21, nombre: 'Foto de equipo', texto: 'Si hoy el local pasa la meta del día por 10 %, cada maid que trabajó hoy gana +1 token', icono: '📸',
            efecto: 'bandera', nivel: 0, puntos: 1, dias: 1, rareza: 'comun', elige: null, movible: false },
          { id: 22, nombre: 'Cupcake para una amiga', texto: 'Le regalas 3 tokens a otra maid', icono: '🧁', efecto: 'regalo', nivel: 0, puntos: 4, dias: null,
            rareza: 'comun', elige: 'companera', movible: false }] };
  P.todos = function () { return P.puestos.concat(P.compras); };
  P.ocupados = function () { return P.todos().filter(function (x) { return !x.fuera; }).length; };
  function bloqueos() { var lleno = P.ocupados() >= P.espacios;
    P.cat.forEach(function (k) { k.bloqueo = P.compras.some(function (c) { return c.comodin === k.id; }) ? 'activo'
      : k.movible || k.efecto === 'bandera' ? (lleno && P.llena ? 'activos' : null) : null; }); }
  var me = R.mis_estado;
  R.mis_estado = function (a) { var e = me(a); bloqueos();
    e.comodines = Object.assign({}, e.comodines, { catalogo: P.cat, espacios: P.espacios, ocupados: P.ocupados(), activos: JSON.parse(JSON.stringify(P.todos())) });
    return e; };
  var de = R.drp_estado;
  R.drp_estado = function (a) { var e = de(a);
    e.bolso = Object.assign({}, e.bolso, { espacios: P.espacios, ocupados: P.ocupados(), objetos: JSON.parse(JSON.stringify(P.todos())) });
    // (la mochila llena: tantos espacios como usa, con las cartas y los potenciadores guardados)
    if (P.llena) e.mochila = Object.assign({}, e.mochila, { espacios: drpGrupos(e.cartas).length
      + Object.keys(P.compras.filter(function (c) { return c.fuera; }).reduce(function (m, c) { m[c.comodin] = 1; return m; }, {})).length });
    return e; };
  R.com_comprar = function (a) { var k = P.cat.find(function (x) { return x.id === a.p_comodin; }), lleno = P.ocupados() >= P.espacios, fuera = false;
    if (k.movible) {
      if (P.llena && lleno) throw { message: 'Tu mochila y tus espacios de potenciador están llenos: haz lugar para comprarlo' };
      fuera = !P.llena; }
    // (16/12) la Foto de equipo se pone sola si hay un espacio libre; si no, espera en la mochila
    if (k.efecto === 'bandera') fuera = lleno;
    if (M.puntos[1] < k.puntos) throw { message: 'Te faltan tokens' };
    M.puntos[1] -= k.puntos; M.compras.push({ id: k.id, datos: a.p_datos });
    P.compras.push({ id: ++P.seq, comodin: k.id, nombre: k.nombre, icono: k.icono, texto: k.texto, efecto: k.efecto, rareza: k.rareza, venta: Math.ceil(k.puntos / 2),
                     dias: 27778, sin_fin: true, empieza: false, ocupa: true, fuera: fuera, movible: k.movible || fuera, un_dia: k.efecto === 'bandera' });
    return { id: P.seq, comodin: k.id, nombre: k.nombre, puntos: M.puntos[1], guardado: fuera,
             mensaje: fuera && k.efecto === 'bandera' ? 'Quedó en tu mochila: el día que la pongas en su espacio de potenciador, si el local pasa la meta por 10 %, todas ganan +1'
               : fuera ? 'Quedó en tu mochila: ponlo en su espacio de potenciador cuando quieras'
               : k.movible && P.llena ? 'Tu mochila está llena: quedó puesto en su espacio de potenciador' : 'No vence: funciona mientras ocupe su espacio de potenciador' }; };
  // Poner y sacar lo de esta prueba, como la base (drp_bolso_mover): la Foto de equipo puesta vale hoy y ya no se saca
  var mv = R.drp_bolso_mover;
  R.drp_bolso_mover = function (a) { var o = P.todos().find(function (x) { return x.id === a.p_compra; });
    if (!o) return mv(a);
    if (a.p_dentro && o.fuera && P.ocupados() >= P.espacios) throw { message: 'Tus espacios de potenciador están llenos: saca otro potenciador primero' };
    if (!a.p_dentro && !o.fuera && !o.movible) throw { message: 'Ese potenciador no se saca de su espacio' };
    o.fuera = !a.p_dentro; if (o.un_dia && !o.fuera) o.movible = false;
    return { id: o.id, fuera: o.fuera, ocupados: P.ocupados(), espacios: P.espacios,
             mensaje: o.un_dia && !o.fuera ? 'Foto de equipo puesta: si hoy el local pasa la meta por 10 %, todas ganan +1' : null }; };
})();`;
const PORT = 8974, URL = "http://localhost:" + PORT;

(async () => {
  await new Promise((r) => srv.listen(PORT, r)); const b = await chromium.launch();
  try {
    const ctx = await b.newContext({ viewport: { width: 962, height: 601 }, hasTouch: true, deviceScaleFactor: CAP ? 2 : 1 });
    const p = await ctx.newPage(); const err = []; p.on("pageerror", (e) => err.push(e.message)); p.on("dialog", (d) => d.accept());
    await p.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
      body: "window.__MENU=" + menu + ";" + FALSO + "\n" + FALSO_MIS + "\n" + FALSO_DRP + "\n" + EXTRA_TG }));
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
    // La máquina se pone al día con la base (como cada 30 s en la tablet)
    const alDia = async () => { await p.evaluate(() => shibuEstado().then((e) => { SHIBU.est = e; if (typeof drpPide === "function") return drpPide(true); }));
      await p.waitForTimeout(300); await p.evaluate(() => { VM.firma = ""; vmAlDia(); }); await p.waitForTimeout(300); };
    const elegir = async (re) => { await p.evaluate((re) => { const s = [...document.querySelectorAll("#vmSlots .vm-slot.com")]
      .find((x) => new RegExp(re).test(x.getAttribute("aria-label") || "")); if (s) s.click(); }, re); await p.waitForTimeout(350); };
    const caja = () => p.evaluate(() => { const e = document.getElementById("vmElige");
      return { ve: !!e && !e.hidden && e.getClientRects().length > 0, tit: e ? (e.querySelector("b") || {}).textContent || "" : "",
        boton: !document.getElementById("vmComprar").disabled }; });
    const comprar = async () => { await p.hover("#vmComprar"); await p.mouse.down(); await p.waitForTimeout(1500); await p.mouse.up();
      await p.waitForFunction(() => /¡LISTO!/.test(document.getElementById("vmMsg").textContent), null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(900); };
    const ultima = () => p.evaluate(() => { const c = window.__MIS.compras; return JSON.stringify(c[c.length - 1] || null); });
    // (Shibu lo escribe letra por letra en su globo)
    const globo = (re) => p.waitForFunction((re) => new RegExp(re).test(document.getElementById("vmGlobo").textContent), re, { timeout: 15000 }).then(() => true, () => false);
    const bloq = (re) => p.evaluate((re) => { const s = [...document.querySelectorAll("#vmSlots .vm-slot.com")].find((x) => new RegExp(re).test(x.getAttribute("aria-label") || ""));
      return s ? (s.querySelector(".vm-bloq") || {}).textContent || "" : "no está"; }, re);

    await p.evaluate(() => document.getElementById("btnShibu").click()); await p.waitForSelector("#perfilDlg[open]"); await p.waitForTimeout(700); await letras();
    await seccion("tienda"); await p.waitForTimeout(400);

    // ------------------------------------------------------------ g1 Comprar: a la mochila, sin preguntar
    await elegir("Gallina dorada");
    const c1 = await caja();
    ok(!c1.ve && c1.boton, "g1: al elegir la Gallina no pregunta nada y el botón se prende (" + JSON.stringify(c1) + ")");
    await comprar();
    const u1 = await ultima(), m1 = await p.textContent("#vmMsg"), g1 = await globo("Quedó en tu mochila: ponlo en su espacio de potenciador cuando quieras");
    ok(u1 === '{"id":68,"datos":{}}' && /¡LISTO! GALLINA DORADA · A TU MOCHILA/.test(m1) && g1,
      "g1: la compra va a la mochila: la pantalla dice «A TU MOCHILA» y Shibu, que quedó en la mochila (" + u1 + " · " + m1 + ")");
    await foto("tg-1-compra");

    // ------------------------------------------------------------ g2 En la mochila, con las cartas
    await seccion("mochila");
    const mo = await p.evaluate(() => {
      const g = [...document.querySelectorAll("#perfilBody .drp-ranuras > .drp-ranura")], pot = g.filter((x) => x.classList.contains("t-potenciador"));
      const cartas = g.filter((x) => x.hasAttribute("data-dclave")).length, cap = (document.querySelector("#perfilBody .dcap-txt b") || {}).textContent || "";
      const bo = [...document.querySelectorAll("#perfilBody .drp-bo .dbo-fila > *")].map((x) => (x.getAttribute("aria-label") || "").split(",")[0] || x.className).join(" · ");
      return { pot: pot.map((x) => x.getAttribute("aria-label")).join(" | "), cartas, cap, bo, sep: !!document.querySelector("#perfilBody .drp-bo .dbo-sep") }; });
    ok(mo.pot === "Gallina dorada, potenciador guardado" && mo.cap === (mo.cartas + 1) + " de 20 espacios"
      && mo.bo === "Gato de la suerte · Espacio de potenciador libre: pon uno de la expendedora" && !mo.sep,
      "g2: la Gallina se ve en la mochila con las cartas y ocupa un espacio; en los espacios de potenciador queda solo lo puesto (" + JSON.stringify(mo) + ")");
    await p.evaluate(() => { const s = document.querySelector('#perfilBody .drp-ranuras > .drp-ranura.t-potenciador'); if (s) s.click(); }); await p.waitForTimeout(350);
    const det = await p.evaluate(() => { const d = document.querySelector("#perfilBody .drp-det.obj");
      return d ? { tit: (d.querySelector("h3") || {}).textContent || "", bot: [...d.querySelectorAll("button:not(.dd-cerrar)")].map((x) => x.textContent.replace(/\s+/g, " ").trim()).join(" | ") } : null; });
    ok(!!det && det.tit === "Gallina dorada" && det.bot === "Poner en su espacio | Vender por 2 tokens",
      "g2: desde la mochila se pone en su espacio o se vende (" + JSON.stringify(det) + ")");
    await p.evaluate(() => document.querySelector("#perfilBody .drp-det.obj").scrollIntoView({ block: "end" })); await p.waitForTimeout(200);
    await foto("tg-2-mochila");
    await p.evaluate(() => { const s = document.querySelector('#perfilBody .drp-bo [data-dobj="901"]'); if (s) s.click(); }); await p.waitForTimeout(350);
    const det2 = await p.evaluate(() => { const d = document.querySelector("#perfilBody .drp-det.obj");
      return d ? [...d.querySelectorAll("button:not(.dd-cerrar)")].map((x) => x.textContent.replace(/\s+/g, " ").trim()).join(" | ") : ""; });
    ok(/^Guardar en la mochila \| Vender por/.test(det2), "g2: lo puesto se guarda con «Guardar en la mochila» (" + det2 + ")");

    // ------------------------------------------------------------ g3 Con la mochila llena, se pone solo
    await seccion("tienda"); await p.waitForTimeout(300);
    await p.evaluate(() => { window.__TG.llena = true; }); await alDia();
    await elegir("Sello Hokage");
    await comprar();
    const u3 = await ultima(), m3 = await p.textContent("#vmMsg"), g3 = await globo("Tu mochila está llena: quedó puesto en su espacio de potenciador");
    ok(u3 === '{"id":41,"datos":{}}' && /¡LISTO! SELLO HOKAGE$/.test(m3.trim()) && g3,
      "g3: con la mochila llena, el Sello Hokage se pone solo en el espacio libre (" + m3 + ")");

    // ------------------------------------------------------------ g4 Sin lugar en ninguno: no se compra
    await p.evaluate(() => { window.__TG.cat.push({ id: 64, nombre: 'Señorita mochi', texto: 'Cada mesa tuya sin botín le suma +1 de botín; cuando sale botín, vuelve a 0',
      icono: '🍡', efecto: 'bt_mochi', nivel: 0, puntos: 16, dias: 3, rareza: 'raro', elige: null, movible: true }); }); await alDia();
    await elegir("Señorita mochi");
    const g4 = { bloq: await bloq("Señorita mochi"), lcd: await p.textContent("#vmMsg"), boton: !(await p.isDisabled("#vmComprar")), foto: await bloq("Foto de equipo") };
    ok(g4.bloq === "Sin lugar" && /TU MOCHILA Y TUS ESPACIOS ESTÁN LLENOS · HAZ LUGAR PARA COMPRARLO/.test(g4.lcd) && !g4.boton && g4.foto === "Sin lugar",
      "g4: con la mochila y los espacios llenos no se compra (tampoco la Foto de equipo): «Sin lugar» y la pantalla dice que haga lugar (" + JSON.stringify(g4) + ")");
    await foto("tg-3-sin-lugar");
    await p.evaluate(() => { window.__TG.compras = window.__TG.compras.filter((c) => c.comodin !== 41); window.__TG.cat.forEach((k) => { if (k.id === 41) k.bloqueo = null; });
      window.__DRP.mesas = 1; window.__MIS.puntos[1] = 60; }); await alDia();
    await elegir("Señorita mochi");
    const g4b = { bloq: await bloq("Señorita mochi"), boton: !(await p.isDisabled("#vmComprar")) };
    await comprar();
    const m4 = await p.textContent("#vmMsg"), g4c = await globo("Tu mochila está llena: quedó puesto en su espacio de potenciador");
    ok(g4b.bloq === "" && g4b.boton && /¡LISTO! SEÑORITA MOCHI$/.test(m4.trim()) && g4c,
      "g3: con la mochila llena y una mesa abierta se pone igual en el espacio libre (" + JSON.stringify(g4b) + " · " + m4 + ")");
    await p.evaluate(() => { window.__DRP.mesas = 0; window.__TG.llena = false; }); await alDia();

    // ------------------------------------------------------------ g5 «En tu mochila» y el Regalo
    await elegir("Gallina dorada");
    const g5 = { bloq: await bloq("Gallina dorada"), lcd: await p.textContent("#vmMsg") };
    ok(g5.bloq === "En tu mochila" && /YA LO TIENES EN TU MOCHILA/.test(g5.lcd), "g5: la Gallina que ya tiene en la mochila dice «En tu mochila» (" + JSON.stringify(g5) + ")");
    await elegir("Cupcake para una amiga");
    const c5 = await caja();
    ok(c5.ve && c5.tit === "¿A quién le regalas?" && !c5.boton, "g5: el Regalo pregunta a quién, como siempre (" + JSON.stringify(c5) + ")");

    // ------------------------------------------------------------ g6 La Foto de equipo con los espacios llenos: a la mochila
    const g6a = { ocup: await p.evaluate(() => window.__TG.ocupados() + "/" + window.__TG.espacios), bloq: await bloq("Foto de equipo") };
    await elegir("Foto de equipo");
    const c6 = await caja();
    await comprar();
    const m6 = await p.textContent("#vmMsg"), g6 = await globo("Quedó en tu mochila: el día que la pongas en su espacio de potenciador, si el local pasa la meta por 10 %, todas ganan \\+1");
    ok(g6a.ocup === "2/2" && g6a.bloq === "" && c6.boton && /¡LISTO! FOTO DE EQUIPO · A TU MOCHILA/.test(m6) && g6,
      "g6: con los espacios llenos, la Foto de equipo se compra y queda en la mochila (" + JSON.stringify(g6a) + " · " + m6 + ")");
    await seccion("mochila");
    const fid = await p.evaluate(() => { const c = window.__TG.compras.find((x) => x.comodin === 21); return c ? c.id : 0; });
    await p.evaluate((id) => { const s = document.querySelector('#perfilBody .drp-ranuras [data-dobj="' + id + '"]'); if (s) s.click(); }, fid); await p.waitForTimeout(350);
    const det6 = await p.evaluate(() => { const d = document.querySelector("#perfilBody .drp-det.obj");
      return d ? { tit: (d.querySelector("h3") || {}).textContent || "", nota: [...d.querySelectorAll(".dd-mesas")].map((x) => x.textContent).join(" | "),
                   bot: [...d.querySelectorAll("button:not(.dd-cerrar)")].map((x) => x.textContent.replace(/\s+/g, " ").trim()).join(" | ") } : null; });
    ok(!!det6 && det6.tit === "Foto de equipo" && det6.nota === "Vale el día que la pongas en su espacio. Puesta, ya no se saca."
      && det6.bot === "Poner en su espacio | Vender por 1 token",
      "g6: en la mochila dice que vale el día que se pone, y se pone o se vende (" + JSON.stringify(det6) + ")");
    await p.evaluate(() => { const d = document.querySelector("#perfilBody .drp-det.obj"); if (d) d.scrollIntoView({ block: "end" }); }); await p.waitForTimeout(200);
    await foto("tg-4-foto-mochila");
    // (con los espacios llenos, la base no la deja poner: aviso rojo)
    await p.evaluate(() => document.querySelector("#perfilBody .drp-det.obj [data-dbolso]").click()); await p.waitForTimeout(500);
    const r6 = await p.evaluate(() => { const n = document.getElementById("notice"); return n && n.classList.contains("show") ? n.className + " · " + n.textContent : ""; });
    await p.evaluate(() => { const n = document.querySelector("#notice [data-nok]"); if (n) n.click(); });
    // Saca el Gato y la pone: el aviso verde dice qué pasa hoy; puesta, ya no se mueve
    await p.evaluate(() => drpBolsoMover(901, false, true)); await p.waitForTimeout(600);
    await p.evaluate((id) => { const s = document.querySelector('#perfilBody .drp-ranuras [data-dobj="' + id + '"]');
      if (s && s.getAttribute("aria-pressed") !== "true") s.click(); }, fid); await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelector("#perfilBody .drp-det.obj [data-dbolso]").click()); await p.waitForTimeout(600);
    const p6 = await p.evaluate((id) => { const n = document.getElementById("notice"), d = document.querySelector("#perfilBody .drp-det.obj");
      return { aviso: n && n.classList.contains("show") && n.closest("#perfilDlg") ? n.className + " · " + n.querySelector(".nmsg").textContent : "",
        puesta: !!document.querySelector('#perfilBody .drp-bo [data-dobj="' + id + '"]'),
        nota: d ? [...d.querySelectorAll(".dd-mesas")].map((x) => x.textContent).join(" | ") : "", bot: d ? d.querySelectorAll("button:not(.dd-cerrar)").length : -1 }; }, fid);
    ok(/espacios de potenciador están llenos/.test(r6) && /\berr\b/.test(r6), "g6: con los espacios llenos no se pone: aviso rojo (" + r6 + ")");
    ok(/\bok\b/.test(p6.aviso) && /Foto de equipo puesta: si hoy el local pasa la meta por 10 %, todas ganan \+1$/.test(p6.aviso) && p6.puesta
      && p6.nota === "Vale solo hoy: puesta, ya no se saca de su espacio." && p6.bot === 0,
      "g6: puesta, el aviso verde (dentro de Mi perfil) dice qué pasa hoy y ya no tiene botones para sacarla ni venderla (" + JSON.stringify(p6) + ")");
    await foto("tg-5-foto-puesta");
    ok(err.length === 0, "sin errores de JavaScript" + (err.length ? ": " + err.join(" | ") : ""));
    await ctx.close();
  } finally { await b.close(); srv.close(); }
  console.log(fallos ? "FALLARON " + fallos : "TODAS LAS PRUEBAS DE LA TIENDA QUE GUARDA EN LA MOCHILA PASARON");
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.log("FALLÓ: " + e.message); process.exit(1); });
