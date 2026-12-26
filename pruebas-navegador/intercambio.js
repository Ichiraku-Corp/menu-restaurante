// Cambios de ingredientes entre maids (Edgar, 21/12; pos-trueque.js y supabase/trueques.sql) en la tablet, con el Supabase
// falso y las funciones falsas de recorrido-shibu.js y de drops.js, en la Fire parada (601×962), la Fire acostada (962×601) y el
// teléfono (390×844):
//  i1 con una base sin cambios (mis_estado no manda «trueques») la mochila sigue como antes, sin «Cambiar»
//  i2 Mei toca su Maíz: «Cambiar» al lado de «Vender»; la ventana trae a las compañeras (Luz no tiene comunes y Sol ya hizo
//     sus 3 cambios: apagadas, con el porqué), los comunes de Nami con cuántas tiene y, al elegir uno, las dos cartas y el PIN.
//     Un PIN equivocado no la saca de la tablet; con el suyo, la propuesta sale
//  i3 su Maíz queda reservado: en su espacio, apagado y «EN CAMBIO»; arriba de la mochila, «Esperando a Nami» y los topes de hoy
//  i4 entra Nami: el puntito rosa en «Mi perfil» y en «Mochila»; en «Hoy», «Mei te propone un cambio»; con su PIN lo acepta y
//     el Maíz le llega nuevo (el aviso se va)
//  i5 rechazar (Nami) y cancelar (Mei) devuelven la carta y quitan el aviso
//  i6 los topes: con 3 cambios hechos, «Cambiar» se apaga y dice por qué; la propuesta que ya no se puede aceptar lo dice sin
//     pedir el PIN; con 3 propuestas esperando, también
//  i7 Gestión › Equipo › Misiones: la lista «Intercambios» (cuándo, quién con quién, qué por qué y cómo quedó), solo para ver;
//     con una base sin cambios, la tarjeta no sale
//  y sin errores de JavaScript; en el teléfono nada se sale de la pantalla.
// Uso: node pruebas-navegador/intercambio.js (puerto 8987; CAPTURA=carpeta guarda las capturas, al doble de resolución)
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
const FALSO_GD = (fs.readFileSync(path.join(__dirname, "gestion-drops.js"), "utf8").match(/const EXTRA = `([\s\S]*?)`;\n/) || [])[1];
if (!FALSO_MIS || !FALSO_DRP || !FALSO_GD) { console.log("FALLÓ: no encontré las funciones falsas de recorrido-shibu.js, drops.js o gestion-drops.js"); process.exit(1); }
const FALSO = fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8");
const menu = fs.readFileSync(path.join(ROOT, "data/menu.json"), "utf8");

// Los cambios, como trueques.sql: cada maid con su mochila (Mei la de drops.js), las propuestas y los topes (3 cambios por día,
// 3 propuestas esperando). Nombres inventados: Mei (PIN 1111), Sol (2222), Luz (3333), Nami (4444) y Rin (5555).
const EXTRA = `(function () { var R = window.__R, S = window.__S, M = window.__MIS, D = window.__DRP;
  S.staff[0].name = 'Mei'; S.staff[1].name = 'Sol'; S.staff[2].name = 'Luz';
  S.staff.push({ id: 4, name: 'Nami', pin: '4444', cc: false }, { id: 5, name: 'Rin', pin: '5555', cc: false });
  M.puntos[3] = 11; M.puntos[4] = 15; M.puntos[5] = 9;
  M.comodines.companeras = [{ id: 4, nombre: 'Nami' }, { id: 3, nombre: 'Luz' }, { id: 2, nombre: 'Sol' }, { id: 5, nombre: 'Rin' }];
  var I = { nori: ['Nori', 'comun', 'edo'], arroz: ['Arroz', 'comun', 'edo'], salsas: ['Salsas', 'comun', 'edo'], pollo: ['Pollo', 'comun', 'edo'],
            empanizado: ['Empanizado', 'comun', 'edo'], verduras: ['Verduras', 'comun', 'edo'], camaron: ['Camarón', 'poco', 'edo'], te: ['Té', 'comun', 'feria'],
            fruta: ['Fruta', 'comun', 'feria'], leche: ['Leche', 'comun', 'feria'], maiz: ['Maíz', 'comun', 'tokio'], fideos: ['Fideos', 'comun', 'tokio'],
            huevo: ['Huevo', 'comun', 'tokio'], cebollin: ['Cebollín', 'comun', 'tokio'], azucar: ['Azúcar', 'comun', 'feria'], chashu: ['Chashu flameado', 'raro', 'tokio'], matcha: ['Matcha ceremonial', 'raro', 'feria'] };
  var Q = window.__TRQ = { activo: true, seq: 600, lista: [], hechos: {}, cartas: {}, llamadas: [] };
  function cosa(item, acabado) { var x = I[item]; return { item: item, tipo: 'ingrediente', nombre: x[0], rareza: x[1], zona: x[2], icono: item, base: null,
    tercios: x[1] === 'poco' ? 6 : x[1] === 'raro' ? 12 : 3, acabado: acabado || '' }; }
  function carta(item, acabado, extra) { return Object.assign(cosa(item, acabado), { id: ++D.seq, origen: 'mesa', visto: true, at: new Date().toISOString() }, extra || {}); }
  Q.carta = carta;
  Q.cartas[1] = D.cartas;   // (Mei: la mochila de drops.js)
  Q.cartas[4] = [carta('nori'), carta('nori'), carta('arroz'), carta('salsas'), carta('te'), carta('camaron'), carta('chashu')];
  Q.cartas[3] = [carta('camaron'), carta('matcha')];
  Q.cartas[2] = [carta('pollo'), carta('verduras')];
  Q.cartas[5] = [carta('fruta'), carta('empanizado')];
  Q.hechos[2] = 3;   // (Sol ya hizo sus 3 cambios hoy)
  function nombre(id) { return (S.staff.find(function (x) { return x.id === id; }) || {}).name; }
  function quien(a) { var e = S.staff.find(function (x) { return x.id === a.p_emp; }); if (!e || e.pin !== a.p_pin) throw { message: 'PIN incorrecto. Vuelve a entrar.' }; return e; }
  // Cada llamada de drops ve la mochila de quien llama
  Object.keys(R).forEach(function (k) {
    if (!/^drp_/.test(k) && k !== 'mis_estado') return;
    var f = R[k];
    R[k] = function (a) { var id = a && a.p_emp; if (id != null) D.cartas = Q.cartas[id] || (Q.cartas[id] = []);
      try { return f(a); } finally { if (id != null) Q.cartas[id] = D.cartas; } };
  });
  var me = R.mis_estado;
  R.mis_estado = function (a) { var e = me(a);
    if (Q.activo) e.trueques = { activo: true, llegan: Q.lista.filter(function (t) { return t.para.id === a.p_emp && t.estado === 'pendiente'; }).map(function (t) {
      return { id: t.id, de: t.de.nombre, da: t.da.nombre, da_item: t.da.item, pide: t.pide.nombre, pide_item: t.pide.item, acabado: t.da.acabado }; }) };
    return e; };
  function hechos(id) { return Q.hechos[id] || 0; }
  function tiene(id, item, acabado) { return (Q.cartas[id] || []).filter(function (c) { return c.item === item && (c.acabado || '') === (acabado || ''); }).length; }
  function json(t) { return JSON.parse(JSON.stringify(t)); }
  R.drp_trueques = function (a) { quien(a); Q.llamadas.push(['drp_trueques', a.p_emp]);
    return { activo: true, fecha: '2026-12-21', hoy: hechos(a.p_emp), por_dia: 3, esperando_max: 3,
      mias: Q.lista.filter(function (t) { return t.de.id === a.p_emp && t.estado === 'pendiente'; }).map(json),
      llegan: Q.lista.filter(function (t) { return t.para.id === a.p_emp && t.estado === 'pendiente'; }).map(function (t) {
        return Object.assign(json(t), { tiene: tiene(a.p_emp, t.pide.item, t.pide.acabado), hoy_de: hechos(t.de.id) }); }),
      cerrados: Q.lista.filter(function (t) { return (t.de.id === a.p_emp || t.para.id === a.p_emp) && t.estado !== 'pendiente'; }).reverse().slice(0, 6).map(json) }; };
  R.drp_trueque_opciones = function (a) { quien(a); Q.llamadas.push(['drp_trueque_opciones', a]);
    var c = (Q.cartas[a.p_emp] || []).find(function (x) { return x.id === a.p_carta; });
    if (!c) throw { message: 'Esa carta ya no está en tu mochila' };
    if (c.tipo !== 'ingrediente') throw { message: 'Solo se cambian ingredientes' };
    return { carta: Object.assign(cosa(c.item, c.acabado), { id: c.id }), hoy: hechos(a.p_emp), por_dia: 3, esperando: Q.lista.filter(function (t) { return t.de.id === a.p_emp && t.estado === 'pendiente'; }).length, esperando_max: 3,
      companeras: S.staff.filter(function (x) { return x.id !== a.p_emp; }).sort(function (x, y) { return x.name.localeCompare(y.name); }).map(function (x) {
        // (como drp_trueque_brillo_ok: el mismo brillo o una de las dos normal; cada brillo aparte)
        var m = {}; (Q.cartas[x.id] || []).forEach(function (y) { var a = y.acabado || '', b = c.acabado || '';
          if (y.tipo === 'ingrediente' && y.rareza === c.rareza && (a === b || !a || !b) && y.item !== c.item) m[y.item + '|' + a] = (m[y.item + '|' + a] || 0) + 1; });
        return { id: x.id, nombre: x.name, hoy: hechos(x.id), ingredientes: Object.keys(m).map(function (k) { var i = k.split('|'); return Object.assign(cosa(i[0], i[1]), { n: m[k] }); }) }; }) }; };
  R.drp_trueque_proponer = function (a) { quien(a); Q.llamadas.push(['drp_trueque_proponer', a]);
    var mis = Q.cartas[a.p_emp], c = mis.find(function (x) { return x.id === a.p_carta; });
    if (!c) throw { message: 'Esa carta ya no está en tu mochila' };
    if (Q.lista.filter(function (t) { return t.de.id === a.p_emp && t.estado === 'pendiente'; }).length >= 3) throw { message: 'Ya tienes 3 propuestas esperando: cancela una o espera a que te respondan' };
    if (hechos(a.p_emp) >= 3) throw { message: 'Ya hiciste tus 3 cambios de hoy: mañana puedes cambiar otra vez' };
    if (hechos(a.p_para) >= 3) throw { message: nombre(a.p_para) + ' ya hizo sus 3 cambios de hoy: prueba mañana' };
    Q.cartas[a.p_emp] = mis.filter(function (x) { return x !== c; }); D.cartas = Q.cartas[a.p_emp];
    var t = { id: ++Q.seq, estado: 'pendiente', fecha: '2026-12-21', at: new Date().toISOString(), cerrado_at: null, motivo: null,
      de: { id: a.p_emp, nombre: nombre(a.p_emp) }, para: { id: a.p_para, nombre: nombre(a.p_para) },
      da: Object.assign(cosa(c.item, c.acabado), { carta: c.id }), pide: cosa(a.p_item, a.p_acabado != null ? a.p_acabado : c.acabado), _carta: c };
    Q.lista.push(t); return Object.assign(json(t), { esperando: 1, esperando_max: 3 }); };
  R.drp_trueque_aceptar = function (a) { quien(a); Q.llamadas.push(['drp_trueque_aceptar', a]);
    var t = Q.lista.find(function (x) { return x.id === a.p_trueque; });
    if (!t || t.para.id !== a.p_emp) throw { message: 'Ese cambio no es para ti' };
    if (t.estado === 'aceptado') throw { message: 'Ese cambio ya se hizo' };
    if (t.estado !== 'pendiente') throw { message: t.de.nombre + ' canceló ese cambio' };
    if (hechos(a.p_emp) >= 3) throw { message: 'Ya hiciste tus 3 cambios de hoy: mañana puedes cambiar otra vez' };
    if (hechos(t.de.id) >= 3) throw { message: t.de.nombre + ' ya hizo sus 3 cambios de hoy: este cambio no se puede hacer' };
    var mias = Q.cartas[a.p_emp], cp = mias.find(function (x) { return x.item === t.pide.item && (x.acabado || '') === t.pide.acabado; });
    if (!cp) throw { message: 'Ya no tienes ' + t.pide.nombre + ' para este cambio: puedes rechazarlo' };
    var nueva = carta(t.da.item, t.da.acabado, { origen: 'trueque', visto: false });
    Q.cartas[a.p_emp] = mias.filter(function (x) { return x !== cp; }).concat([nueva]); D.cartas = Q.cartas[a.p_emp];
    Q.cartas[t.de.id] = (Q.cartas[t.de.id] || []).concat([carta(t.pide.item, t.pide.acabado, { origen: 'trueque', visto: false })]);
    Q.hechos[a.p_emp] = hechos(a.p_emp) + 1; Q.hechos[t.de.id] = hechos(t.de.id) + 1;
    t.estado = 'aceptado'; t.cerrado_at = new Date().toISOString();
    return Object.assign(json(t), { recibes: nueva, hoy: hechos(a.p_emp), por_dia: 3 }); };
  function cerrar(a, estado) { quien(a); Q.llamadas.push(['drp_trueque_' + (estado === 'rechazado' ? 'rechazar' : 'cancelar'), a]);
    var t = Q.lista.find(function (x) { return x.id === a.p_trueque; });
    if (!t || (estado === 'rechazado' ? t.para.id : t.de.id) !== a.p_emp) throw { message: 'Ese cambio no es tuyo' };
    if (t.estado === 'pendiente') { t.estado = estado; t.cerrado_at = new Date().toISOString(); Q.cartas[t.de.id] = (Q.cartas[t.de.id] || []).concat([t._carta]); }
    if (t.de.id === a.p_emp) D.cartas = Q.cartas[a.p_emp];
    return json(t); }
  R.drp_trueque_rechazar = function (a) { return cerrar(a, 'rechazado'); };
  R.drp_trueque_cancelar = function (a) { return cerrar(a, 'cancelado'); };
})();`;
// Gestión › Equipo › Misiones: la lista de los cambios (gestion_trueques), encima de las funciones falsas de gestion-drops.js
const EXTRA_G = `(function () { var hace = function (h) { return new Date(Date.now() - h * 3600e3).toISOString(); };
  function c(nombre, rareza, acabado) { return { nombre: nombre, rareza: rareza, acabado: acabado || '' }; }
  var G = window.__TRQG = { falta: false, llamadas: [] };
  window.__RPC.gestion_trueques = function (a) { G.llamadas.push(a);
    if (G.falta) throw { message: 'Could not find the function public.gestion_trueques(p_desde) in the schema cache' };
    return { desde: '2026-12-21', hoy: '2026-12-21', reglas: { activo: true, por_dia: 3, esperando: 3 }, lista: [
      { id: 9, estado: 'pendiente', at: hace(0.3), cerrado_at: null, de: { nombre: 'Luz' }, para: { nombre: 'Rin' }, da: c('Matcha ceremonial', 'raro'), pide: c('Chashu flameado', 'raro') },
      { id: 8, estado: 'aceptado', at: hace(1.2), cerrado_at: hace(1), de: { nombre: 'Mei' }, para: { nombre: 'Nami' }, da: c('Maíz', 'comun'), pide: c('Nori', 'comun') },
      { id: 7, estado: 'rechazado', at: hace(2), cerrado_at: hace(1.8), de: { nombre: 'Sol' }, para: { nombre: 'Mei' }, da: c('Pollo', 'comun'), pide: c('Huevo', 'comun') },
      { id: 6, estado: 'cancelado', at: hace(3), cerrado_at: hace(2.5), de: { nombre: 'Zoe' }, para: { nombre: 'Kai' }, da: c('Té', 'comun', 'neon'), pide: c('Leche', 'comun', 'neon') },
      { id: 5, estado: 'cancelado', motivo: 'sin_carta', at: hace(4), cerrado_at: hace(3.5), de: { nombre: 'Nami' }, para: { nombre: 'Luz' }, da: c('Camarón', 'poco'), pide: c('Masa de gyoza', 'poco') },
      { id: 4, estado: 'vencido', at: hace(26), cerrado_at: hace(18), de: { nombre: 'Rin' }, para: { nombre: 'Sol' }, da: c('Fruta', 'comun'), pide: c('Verduras', 'comun') }] }; };
})();`;
const PORT = 8987, URL = "http://localhost:" + PORT;

(async () => {
  await new Promise((r) => srv.listen(PORT, r)); const b = await chromium.launch();
  const err = [];
  try {
    for (const [w, h, cual] of [[962, 601, "acostada"], [601, 962, "parada"], [390, 844, "telefono"]]) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: CAP ? 2 : 1 });
      const p = await ctx.newPage(); p.on("pageerror", (e) => err.push(cual + ": " + e.message)); p.on("dialog", (d) => d.accept());
      await p.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
        body: "window.__MENU=" + menu + ";" + FALSO + "\n" + FALSO_MIS + "\n" + FALSO_DRP + "\n" + EXTRA }));
      await p.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
      await p.goto(URL + "/pos.html"); await p.fill("#devEmail", "a@b.c"); await p.fill("#devPass", "x"); await p.click("#device button");
      const letras = () => p.evaluate(() => document.fonts.ready.then(() => true));
      const foto = async (n) => { if (CAP) await p.screenshot({ path: path.join(CAP, n + "-" + cual + ".png") }); };
      const entrar = async (pin) => {
        for (const c of pin) await p.click(`#pad [data-k="${c}"]`);
        await p.waitForSelector("#tablesView:not(.hidden)"); await p.waitForTimeout(300);
        if (await p.isVisible("#annDlg")) await p.keyboard.press("Escape");
        await p.waitForSelector("#shibuDlg[open]", { timeout: 6000 }).catch(() => {});
        if (await p.isVisible("#shibuDlg")) await p.evaluate(() => document.getElementById("shibuOk").click());
        await p.waitForTimeout(300);
      };
      const salir = async () => { await p.evaluate(() => lock()); await p.waitForTimeout(250); };
      const perfil = async (tab) => {
        await p.evaluate(() => document.getElementById("btnShibu").click()); await p.waitForSelector("#perfilDlg[open]"); await p.waitForTimeout(600);
        if (tab) { await p.evaluate((t) => document.querySelector('#perfilLado [data-hub="' + t + '"]').click(), tab); await p.waitForTimeout(700); }
        await letras();
      };
      const ranura = (item) => p.evaluate((item) => { const s = [...document.querySelectorAll("#perfilBody .drp-ranuras [data-dclave]")].find((x) => x.dataset.dclave.split("|")[0] === item);
        if (s) s.click(); return !!s; }, item);
      const dlg = () => p.evaluate(() => { const d = document.getElementById("trqDlg"); if (!d || !d.open) return null;
        return { h: (d.querySelector("h2") || {}).textContent || "", sub: (d.querySelector(".dd-sub") || {}).textContent || "", paso: d.className,
          bot: [...d.querySelectorAll(".dd-bot button")].map((x) => x.textContent.trim() + (x.disabled ? "(apagado)" : "")).join(" | "),
          err: (d.querySelector(".tq-err") || {}).textContent || "", nota: [...d.querySelectorAll(".tq-nota")].map((x) => x.textContent).join(" "),
          cabe: d.scrollHeight <= d.clientHeight + 1 && d.getBoundingClientRect().bottom <= innerHeight + 1 && d.getBoundingClientRect().right <= innerWidth + 1 }; });
      const pin = async (n) => { for (const c of n) await p.evaluate((c) => document.querySelector('#trqDlg [data-tqtecla="' + c + '"]').click(), c); await p.waitForTimeout(80); };
      const enDlg = (sel) => p.evaluate((sel) => { const x = document.querySelector("#trqDlg " + sel); if (x) x.click(); return !!x; }, sel);
      const acciones = () => p.evaluate(() => [...document.querySelectorAll("#perfilBody .drp-det .drp-acciones button, #perfilBody .drp-det .drp-acciones .da-nota")]
        .map((x) => x.textContent.replace(/\s+/g, " ").trim() + (x.disabled ? "(apagado)" : "")).join(" | "));
      const sinDesborde = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

      // ------------------------------------------------------------ i1 Una base sin cambios: nada de esto sale
      await p.evaluate(() => { window.__TRQ.activo = false; });
      await entrar("1111");
      await perfil("mochila");
      await ranura("maiz"); await p.waitForTimeout(300);
      const a0 = await acciones();
      ok(a0 === "Vender por 1/3" || /^Vender/.test(a0) && a0.indexOf("Cambiar") < 0, "i1 (" + cual + "): sin «trueques» en mis_estado, el Maíz solo tiene «Vender» (" + a0 + ")");
      ok(await p.evaluate(() => !document.querySelector("#perfilBody .tq-caja") && !document.querySelector("#btnShibu .pf-punto")) &&
         (await p.evaluate(() => window.__TRQ.llamadas.length)) === 0, "i1 (" + cual + "): ni la caja de cambios ni llamadas a las funciones nuevas");
      await p.evaluate(() => { document.getElementById("perfilDlg").close(); window.__TRQ.activo = true; });
      await salir();

      // ------------------------------------------------------------ i2 Mei propone: elige a Nami y su Nori, con su PIN
      await entrar("1111");
      await perfil("mochila");
      ok(await ranura("maiz"), "i2 (" + cual + "): Mei toca su Maíz");
      await p.waitForTimeout(300);
      const a1 = await acciones();
      ok(/Vender/.test(a1) && /Cambiar con una compañera/.test(a1) && !/apagado/.test(a1), "i2 (" + cual + "): «Cambiar» al lado de «Vender» (" + a1 + ")");
      await p.evaluate(() => document.querySelector('#perfilBody .drp-det [data-daccion="cambiar"]').click());
      await p.waitForSelector("#trqDlg[open].paso-companera"); await p.waitForTimeout(250); await letras();
      const comps = await p.evaluate(() => [...document.querySelectorAll("#trqDlg .tq-comp")].map((x) => x.querySelector("b").textContent + ": " + x.querySelector("small").textContent + (x.disabled ? "(apagada)" : "")));
      const d1 = await dlg();
      ok(d1.h === "Cambiar Maíz" && /comunes/.test(d1.sub) && comps.join(" | ") ===
           "Luz: No tiene comunes para cambiar(apagada) | Nami: 4 ingredientes comunes | Rin: 2 ingredientes comunes | Sol: Ya hizo sus 3 cambios de hoy(apagada)",
         "i2 (" + cual + "): las compañeras, con cuántos comunes tiene cada una; Luz (sin comunes) y Sol (con sus 3 cambios) apagadas (" + comps.join(" | ") + ")");
      ok(d1.cabe, "i2 (" + cual + "): la ventana cabe en la pantalla");
      await foto("1-elegir-companera");
      await enDlg('[data-tqcomp="4"]'); await p.waitForSelector("#trqDlg[open].paso-ingrediente"); await p.waitForTimeout(300); await letras();
      const ings = await p.evaluate(() => [...document.querySelectorAll("#trqDlg .tq-ings .drp-carta")].map((x) => (x.querySelector(".dc-n") || {}).textContent + ":" + (x.querySelector(".dc-z") || {}).textContent));
      const d2 = await dlg();
      ok(d2.h === "Los comunes de Nami" && ings.join(",") === "Nori:Tiene 2,Arroz:Tiene 1,Salsas:Tiene 1,Té:Tiene 1" && /tu Maíz/.test(d2.sub),
         "i2 (" + cual + "): solo los comunes de Nami, con cuántas tiene (sin el Camarón poco común ni el Chashu raro) (" + ings.join(",") + ")");
      await foto("2-elegir-ingrediente");
      await enDlg('.drp-carta[data-dclave="tq:nori|"]'); await p.waitForSelector("#trqDlg[open].paso-pin"); await p.waitForTimeout(300); await letras();
      const d3 = await dlg();
      ok(d3.h === "Tu propuesta para Nami" && /Das/.test(await p.evaluate(() => document.querySelector("#trqDlg .tq-lados").textContent)) && /Mandar propuesta\(apagado\)/.test(d3.bot)
         && /Tu Maíz queda guardado/.test(d3.nota) && d3.cabe,
         "i2 (" + cual + "): las dos cartas (das tu Maíz, recibes su Nori), lo que pasa con tu carta y el PIN; «Mandar» espera los 4 números (" + d3.bot + ")");
      await pin("9999"); await enDlg("[data-tqmandar]"); await p.waitForTimeout(400);
      const d4 = await dlg();
      ok(d4 && d4.err === "Ese no es tu PIN: escríbelo otra vez." && await p.evaluate(() => !!U && U.id === 1 && !document.getElementById("pin").offsetParent),
         "i2 (" + cual + "): un PIN equivocado lo dice ahí mismo y no la saca de la tablet (" + (d4 && d4.err) + ")");
      await pin("1111"); await foto("3-pin-propuesta"); await enDlg("[data-tqmandar]");
      await p.waitForSelector("#trqDlg[open].paso-listo"); await p.waitForTimeout(300);
      const d5 = await dlg();
      const prop = await p.evaluate(() => window.__TRQ.llamadas.filter((x) => x[0] === "drp_trueque_proponer").map((x) => x[1]));
      ok(d5.h === "¡Propuesta enviada!" && /Nami la ve en su Mi perfil/.test(d5.sub) && prop.length === 1 && prop[0].p_para === 4 && prop[0].p_item === "nori" && prop[0].p_acabado === "" && prop[0].p_pin === "1111",
         "i2 (" + cual + "): la propuesta sale con su PIN (Maíz por el Nori de Nami, normal) (" + d5.sub + ")");
      await foto("4-propuesta-enviada");
      await enDlg("[data-tqcerrar]"); await p.waitForTimeout(900); await letras();

      // ------------------------------------------------------------ i3 La carta reservada y la caja de cambios
      const res = await p.evaluate(() => { const r = document.querySelector("#perfilBody .drp-ranura.tq-reservada");
        const caja = document.querySelector("#perfilBody .tq-caja");
        return { r: r ? r.getAttribute("aria-label") + "|" + (r.querySelector(".dr-trq") || {}).textContent : "", caja: caja ? caja.innerText.replace(/\s+/g, " ").trim() : "",
                 maiz: [...document.querySelectorAll("#perfilBody .drp-ranuras [data-dclave]")].some((x) => x.dataset.dclave.split("|")[0] === "maiz") }; });
      ok(res.r === "Maíz, reservada para tu cambio con Nami|EN CAMBIO" && !res.maiz, "i3 (" + cual + "): el Maíz sigue en su espacio, apagado y «EN CAMBIO» (" + res.r + ")");
      ok(/Esperando a Nami/.test(res.caja) && /Tu Maíz por su Nori/.test(res.caja) && /Hoy: 0 de 3 cambios · 1 de 3 propuestas esperando/.test(res.caja),
         "i3 (" + cual + "): arriba, «Esperando a Nami» y los topes de hoy (" + res.caja + ")");
      await p.evaluate(() => document.querySelector("#perfilBody .drp-ranura.tq-reservada").scrollIntoView({ block: "nearest" }));
      await foto("5-mochila-reservada");
      await p.evaluate(() => document.querySelector("#perfilBody .drp-ranura.tq-reservada").click()); await p.waitForTimeout(300);
      const det = await p.evaluate(() => ((document.querySelector("#perfilBody .drp-det.tq-det") || {}).innerText || "").replace(/\s+/g, " "));
      ok(/Reservada para tu cambio con Nami: tu Maíz por su Nori/.test(det) && /Cancelar el cambio/.test(det), "i3 (" + cual + "): al tocarla, para qué está guardada y «Cancelar»");
      await p.evaluate(() => { const d = document.querySelector("#perfilBody .drp-det"); if (d) d.scrollIntoView({ block: "nearest" }); });
      await foto("5b-reservada-detalle");
      ok(await sinDesborde(), "i3 (" + cual + "): nada se sale de la pantalla");
      await p.evaluate(() => document.getElementById("perfilDlg").close());
      await salir();

      // ------------------------------------------------------------ i4 Nami: el aviso y aceptar con su PIN
      await entrar("4444");
      const chip = await p.evaluate(() => ({ punto: !!document.querySelector("#btnShibu .pf-punto"), aria: document.getElementById("btnShibu").getAttribute("aria-label") }));
      ok(chip.punto && /te proponen un cambio$/.test(chip.aria), "i4 (" + cual + "): Nami ve el puntito rosa en «Mi perfil» (" + chip.aria + ")");
      await perfil(null);
      const hoy = await p.evaluate(() => ({ aviso: ((document.querySelector("#perfilBody .tq-hoy") || {}).innerText || "").replace(/\s+/g, " ").trim(),
        tab: !!document.querySelector('#perfilLado [data-hub="mochila"] .ht-punto'), info: (document.querySelector('#perfilLado [data-hub="mochila"] small') || {}).textContent }));
      ok(hoy.aviso === "Mei te propone un cambio Su Maíz por tu Nori. Ver" && hoy.tab && hoy.info === "Te proponen un cambio",
         "i4 (" + cual + "): en «Hoy», «Mei te propone un cambio»; la sección Mochila con su puntito y «Te proponen un cambio» (" + hoy.aviso + " / " + hoy.info + ")");
      await foto("6-aviso-hoy");
      await p.evaluate(() => document.querySelector("#perfilBody .tq-hoy [data-tqver]").click());
      await p.waitForSelector("#trqDlg[open].paso-ver"); await p.waitForTimeout(300); await letras();
      const v1 = await dlg();
      ok(v1.h === "Mei te propone un cambio" && v1.sub === "1 por 1: su Maíz por tu Nori." && /Rechazar/.test(v1.bot) && /Aceptar cambio\(apagado\)/.test(v1.bot) &&
         /Das · tienes 2/.test(await p.evaluate(() => document.querySelector("#trqDlg .tq-lados").innerText)) && v1.cabe,
         "i4 (" + cual + "): la propuesta: recibe el Maíz, da uno de sus 2 Nori; «Aceptar» espera su PIN (" + v1.bot + ")");
      await pin("4444"); await foto("7-aceptar-con-pin"); await enDlg("[data-tqaceptar]");
      await p.waitForSelector("#trqDlg[open].paso-listo"); await p.waitForTimeout(300);
      const v2 = await dlg();
      const ac = await p.evaluate(() => window.__TRQ.llamadas.filter((x) => x[0] === "drp_trueque_aceptar").map((x) => x[1]));
      ok(v2.h === "¡Cambio hecho!" && v2.sub === "Ya está en tu mochila y Mei recibió tu Nori." && ac.length === 1 && ac[0].p_pin === "4444" && ac[0].p_emp === 4,
         "i4 (" + cual + "): acepta con su PIN y «¡Cambio hecho!» (" + v2.sub + ")");
      await foto("8-cambio-hecho");
      await enDlg("[data-tqcerrar]"); await p.waitForTimeout(500);
      ok(await p.evaluate(() => !document.querySelector("#perfilBody .tq-hoy") && !document.querySelector("#btnShibu .pf-punto") &&
                               !document.querySelector('#perfilLado [data-hub="mochila"] .ht-punto')), "i4 (" + cual + "): el aviso se va de «Hoy», de la chapita y de la Mochila");
      await p.evaluate(() => document.querySelector('#perfilLado [data-hub="mochila"]').click()); await p.waitForTimeout(800);
      const nueva = await p.evaluate(() => { const s = [...document.querySelectorAll("#perfilBody .drp-ranuras [data-dclave]")].find((x) => x.dataset.dclave.split("|")[0] === "maiz");
        return s ? !!s.querySelector(".dr-nuevo") : null; });
      ok(nueva === true, "i4 (" + cual + "): el Maíz le llegó a la mochila como nuevo");
      ok(await sinDesborde(), "i4 (" + cual + "): nada se sale de la pantalla");
      await p.evaluate(() => document.getElementById("perfilDlg").close());
      await salir();

      // ------------------------------------------------------------ i5 Rechazar y cancelar devuelven la carta
      await p.evaluate(() => { const Q = window.__TRQ;
        [[1, 4, 'leche', 'te'], [1, 4, 'huevo', 'arroz']].forEach(function (x) { const c = Q.cartas[x[0]].find((y) => y.item === x[2]);
          window.__R.drp_trueque_proponer({ p_emp: x[0], p_pin: '1111', p_carta: c.id, p_para: x[1], p_item: x[3] }); }); });
      await entrar("4444");
      await perfil("mochila");
      const caja2 = await p.evaluate(() => ((document.querySelector("#perfilBody .tq-caja") || {}).innerText || "").replace(/\s+/g, " "));
      ok(/Mei te propone un cambio Su Leche por tu Té/.test(caja2) && /Mei te propone un cambio Sus Huevo por tu Arroz|Mei te propone un cambio Su Huevo por tu Arroz/.test(caja2) &&
         /Cambiaste con Mei: tu Nori por su Maíz/.test(caja2), "i5 (" + cual + "): arriba de su mochila, las 2 propuestas nuevas y el cambio de hoy (" + caja2.trim() + ")");
      await foto("9-mochila-propuestas");
      await p.evaluate(() => document.querySelector("#perfilBody .tq-caja [data-tqver]").click()); await p.waitForSelector("#trqDlg[open].paso-ver"); await p.waitForTimeout(200);
      await enDlg("[data-tqrechazar]"); await p.waitForTimeout(500);
      const rz = await p.evaluate(() => ({ abierto: document.getElementById("trqDlg").open, toast: document.getElementById("toast").textContent,
        t: window.__TRQ.lista.find((x) => x.pide.item === "te").estado, leche: window.__TRQ.cartas[1].some((c) => c.item === "leche") }));
      ok(!rz.abierto && rz.toast === "No aceptaste el cambio de Mei" && rz.t === "rechazado" && rz.leche, "i5 (" + cual + "): Nami rechaza: se cierra, lo dice y la Leche vuelve a Mei (" + rz.toast + ")");
      await p.evaluate(() => document.getElementById("perfilDlg").close());
      await salir();
      await entrar("1111");
      await perfil("mochila");
      await p.evaluate(() => document.querySelector("#perfilBody .tq-caja .tq-fila.mia [data-tqcancelar]").click()); await p.waitForTimeout(700);
      const cz = await p.evaluate(() => ({ toast: document.getElementById("toast").textContent, t: window.__TRQ.lista.find((x) => x.pide.item === "arroz").estado,
        caja: ((document.querySelector("#perfilBody .tq-caja") || {}).innerText || "").replace(/\s+/g, " ") }));
      ok(cz.t === "cancelado" && /Cancelaste tu propuesta: tus? Huevo volvió a tu mochila/.test(cz.toast) && !/Esperando a Nami/.test(cz.caja) && /Nami no aceptó: tu Leche volvió a tu mochila/.test(cz.caja),
         "i5 (" + cual + "): Mei cancela la suya (el Huevo vuelve) y ve que Nami no aceptó la de la Leche (" + cz.toast + ")");

      // ------------------------------------------------------------ i6 Los topes, claros
      await p.evaluate(() => { window.__TRQ.hechos[1] = 3; TRQ.at = 0; drpPide(true); }); await p.waitForTimeout(800);
      await ranura("leche"); await p.waitForTimeout(300);
      const a2 = await acciones();
      ok(/Cambiar con una compañera\(apagado\)/.test(a2) && /Ya hiciste tus 3 cambios de hoy: mañana puedes cambiar otra vez/.test(a2),
         "i6 (" + cual + "): con 3 cambios hechos, «Cambiar» se apaga y dice por qué (" + a2 + ")");
      await p.evaluate(() => { const d = document.querySelector("#perfilBody .drp-det"); if (d) d.scrollIntoView({ block: "nearest" }); });
      await foto("10-tope-del-dia");
      await p.evaluate(() => document.getElementById("perfilDlg").close());
      await salir();
      // Rin le propone a Nami, que ya hizo sus 3: la ventana lo dice y no pide el PIN
      await p.evaluate(() => { const Q = window.__TRQ; Q.hechos[4] = 3; const c = Q.cartas[5].find((y) => y.item === "fruta");
        Q.hechos[5] = 0; const h = Q.hechos[4]; Q.hechos[4] = 0; window.__R.drp_trueque_proponer({ p_emp: 5, p_pin: '5555', p_carta: c.id, p_para: 4, p_item: 'salsas' }); Q.hechos[4] = h; });
      await entrar("4444");
      await perfil(null);
      await p.evaluate(() => document.querySelector("#perfilBody .tq-hoy [data-tqver]").click());
      await p.waitForSelector("#trqDlg[open].paso-ver"); await p.waitForTimeout(400); await letras();
      const v3 = await dlg();
      ok(/Ya hiciste tus 3 cambios de hoy: mañana puedes cambiar otra vez/.test(v3.nota) && v3.bot === "Rechazar" &&
         !(await p.evaluate(() => !!document.querySelector("#trqDlg .tq-teclas"))),
         "i6 (" + cual + "): con sus 3 cambios hechos, la propuesta de Rin lo dice, sin PIN ni «Aceptar» (" + v3.nota + ")");
      await foto("11-tope-al-aceptar");
      await enDlg("[data-tqcerrar]");
      await p.evaluate(() => document.getElementById("perfilDlg").close());
      await salir();
      // Mei con 3 propuestas esperando
      await p.evaluate(() => { const Q = window.__TRQ; Q.hechos[1] = 0;
        ['fideos', 'cebollin', 'azucar'].forEach(function (it, i) { const c = Q.cartas[1].find((y) => y.item === it);
          window.__R.drp_trueque_proponer({ p_emp: 1, p_pin: '1111', p_carta: c.id, p_para: 5, p_item: ['fruta', 'empanizado', 'fruta'][i] }); }); });
      await entrar("1111");
      await perfil("mochila");
      await ranura("huevo"); await p.waitForTimeout(300);
      const a3 = await acciones();
      ok(/Cambiar con una compañera\(apagado\)/.test(a3) && /Tienes 3 propuestas esperando: cancela una o espera a que te respondan/.test(a3),
         "i6 (" + cual + "): con 3 propuestas esperando, «Cambiar» se apaga y dice por qué (" + a3 + ")");
      ok(await sinDesborde(), "i6 (" + cual + "): nada se sale de la pantalla");
      await ctx.close();
    }

    // ------------------------------------------------------------ i7 Gestión: la lista, solo para ver
    for (const [w, h, cual] of [[1280, 800, "pc"], [390, 844, "telefono"]]) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: CAP ? 2 : 1 });
      const p = await ctx.newPage(); p.on("pageerror", (e) => err.push("gestión " + cual + ": " + e.message)); p.on("dialog", (d) => d.accept().catch(() => {}));
      await p.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
        body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "gestion-falso.js"), "utf8") + "\n" + FALSO_GD + "\n" + EXTRA_G }));
      await p.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
      await p.goto(URL + "/gestion.html");
      await p.waitForSelector("#app:not(.hidden)", { timeout: 8000 });
      await p.click('#secs [data-sec="equipo"]'); await p.click('#tabs [data-tab="misiones"]');
      await p.waitForSelector("#trqLista table", { timeout: 6000 }); await p.waitForTimeout(300);
      const g = await p.evaluate(() => ({ filas: [...document.querySelectorAll("#trqLista tbody tr")].map((r) => [...r.cells].slice(1).map((c) => c.textContent.trim()).join(" / ")),
        topes: document.getElementById("trqTopes").textContent, botones: document.querySelectorAll("#trqCard button, #trqCard input").length }));
      ok(g.filas.length === 6 && /^Mei → Nami \/ Maíz por Nori \/ Hecho · /.test(g.filas[1]) && /^Luz → Rin \/ Matcha ceremonial por Chashu flameado \/ Esperando respuesta$/.test(g.filas[0])
         && /Sol → Mei \/ Pollo por Huevo \/ Mei no lo aceptó/.test(g.filas[2]) && /Té · neón por Leche · neón \/ Zoe lo canceló/.test(g.filas[3])
         && /Se canceló: se anuló la comanda de la carta/.test(g.filas[4]) && /Venció \(nadie respondió\)$/.test(g.filas[5]) && g.botones === 0,
         "i7 (" + cual + "): «Intercambios»: cuándo, quién con quién, qué por qué y cómo quedó, sin botones (" + g.filas.join(" | ") + ")");
      ok(/hasta 3 por día/.test(g.topes) && /1 cambio hecho de 6 propuestas/.test(g.topes), "i7 (" + cual + "): dice los topes y cuántos se hicieron (" + g.topes + ")");
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "i7 (" + cual + "): la página no se sale de la pantalla");
      if (CAP && cual === "pc") { const el = await p.$("#trqCard"); await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: path.join(CAP, "12-gestion-intercambios.png") }); }
      if (cual === "pc") {
        await p.evaluate(() => { window.__TRQG.falta = true; }); await p.selectOption("#drpDesde", "14"); await p.waitForTimeout(600);
        ok(await p.evaluate(() => document.getElementById("trqCard").classList.contains("hidden") && !document.getElementById("drpMain").classList.contains("hidden")),
           "i7: con una base sin cambios, la tarjeta no sale y lo demás de los drops sigue");
      }
      await ctx.close();
    }
  } catch (e) { fallos++; console.log("FALLÓ: " + (e && e.stack || e)); }
  ok(err.length === 0, "sin errores de JavaScript" + (err.length ? ": " + err.join(" | ") : ""));
  await b.close(); srv.close();
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE CAMBIOS DE INGREDIENTES PASARON");
})();
