// Fichas de póker (Parte 4, Edgar 12–13/12) en la tablet, con el Supabase falso y las funciones falsas de recorrido-shibu.js
// y drops.js, más las de las fichas de aquí:
//  f1 Mi perfil ya no tiene la sección «Jugar» (ni el atajo de «Hoy») y su menú no se desliza, tampoco en la Fire
//  f2 las 3 fichas en la mochila, con su dibujo; al tocar una: qué juego abre y el botón «Jugar»
//  f3 la ficha amarilla abre la tragamonedas sin cobrar tokens: «Girar con la ficha», los carretes con 2 caras de Shibu cada uno
//     (de adorno) y la moneda, el premio (dos cartas) y «Volver a la mochila», que vuelve a la mochila sin la ficha (y los
//     carretes de siempre)
//  f4 la ficha roja abre la ruleta de 12 casillas (con sus dibujos) y paga lo que dice la casilla
//  f5 la ficha negra da 3 manos de blackjack: ganar +2, el empate no da nada y después de la 3.ª, «Volver a la mochila»; si sale
//     después de la 1.ª, la ficha sigue en la mochila («quedan 2 manos») y al volver sigue en la mano 2 de 3
//  f6 el aviso cuando cae una ficha: «FICHA DE PÓKER · ¡Tokio 1 soltó una ficha de póker!»
//  y sin errores de JavaScript. Saca las capturas para la aprobación (CAPTURAS=carpeta).
// Uso: node pruebas-navegador/fichas.js (puerto 8971)
"use strict";
const fs = require("fs"), path = require("path"), http = require("http"), { chromium } = require("playwright");
const ROOT = process.env.RAIZ ? path.resolve(process.env.RAIZ) : path.join(__dirname, "..");
const CAPT = process.env.CAPTURAS ? path.resolve(process.env.CAPTURAS) : null;
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png",
            ".webp": "image/webp", ".woff2": "font/woff2", ".jpg": "image/jpeg" };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const FALSO_MIS = (fs.readFileSync(path.join(ROOT, "pruebas-navegador/recorrido-shibu.js"), "utf8").match(/const FALSO_MIS=`([\s\S]*?)`;\n/) || [])[1];
const EXTRA = (fs.readFileSync(path.join(ROOT, "pruebas-navegador/drops.js"), "utf8").match(/const EXTRA = `([\s\S]*?)`;\n/) || [])[1];
if (!FALSO_MIS || !EXTRA) { console.log("FALLÓ: no encontré las funciones falsas de recorrido-shibu.js y drops.js"); process.exit(1); }
const menu = fs.readFileSync(path.join(ROOT, "data/menu.json"), "utf8");
// Las fichas falsas (como drops.sql): 3 en la mochila y sus juegos. window.__FICHA fuerza lo que sale.
const FICHAS = `(function () { var R = window.__R, S = window.__S, M = window.__MIS, D = window.__DRP;
  function ficha(item, nombre) { return { id: ++D.seq, item: item, tipo: 'ficha', nombre: nombre, rareza: 'poco', zona: null, tercios: 0, base: null, icono: item,
    receta: null, acabado: '', origen: 'mesa', visto: true, at: new Date().toISOString(), en_libro: null }; }
  // (se hace lugar para las 3 fichas: salen 3 ingredientes que están solos en su espacio, y la mochila queda en 18 de 20)
  var solos = {}; D.cartas.forEach(function (c) { var k = c.item + '|' + (c.acabado || ''); solos[k] = (solos[k] || 0) + 1; });
  var fuera = D.cartas.filter(function (c) { return c.tipo === 'ingrediente' && !c.acabado && c.visto && solos[c.item + '|'] === 1; }).slice(0, 3);
  D.cartas = D.cartas.filter(function (c) { return fuera.indexOf(c) < 0; });
  D.cartas.unshift(ficha('ficha-amarilla', 'Ficha amarilla'), ficha('ficha-roja', 'Ficha roja'), ficha('ficha-negra', 'Ficha negra'));
  var F = window.__FICHAS = { usadas: [], llamadas: [], manos: {}, seq: 50000 };
  function quien(a) { var e = S.staff.find(function (x) { return x.id === a.p_emp; }); if (!e || e.pin !== a.p_pin) throw { message: 'PIN incorrecto. Vuelve a entrar.' }; return e; }
  function usar(a, item) { quien(a); if (D.mesas > 0) throw { message: 'Termina tus mesas y vuelve: te queda 1 abierta' };
    var c = D.cartas.find(function (x) { return x.id === a.p_carta; });
    if (!c || c.item !== item) throw { message: 'Esa ficha no está en tu mochila' };
    D.cartas = D.cartas.filter(function (x) { return x !== c; }); F.usadas.push(c.id); S.jgo.jugadas++; }
  function premio(pr) {
    if (pr.tipo === 'cartas') pr.cartas.forEach(function (c) { D.cartas.push(Object.assign({ origen: 'ficha', visto: false, tercios: 1, at: new Date().toISOString() }, c)); });
    if (pr.tipo === 'tokens') M.puntos[1] += pr.n;
    return pr; }
  function cuenta(o) { return Object.assign(o, { puntos: M.puntos[1], jugadas: S.jgo.jugadas }); }
  R.jgo_ficha_tragamonedas = function (a) { F.llamadas.push('slot'); usar(a, 'ficha-amarilla'); var f = window.__FICHA || {};
    var pr = premio(f.premio || { tipo: 'cartas', cartas: [1, 2].map(function () { return { id: ++D.seq, item: 'cebollin', tipo: 'ingrediente', nombre: 'Cebollín', rareza: 'comun', zona: 'tokio', acabado: '', icono: 'cebollin' }; }) });
    return cuenta({ ficha: a.p_carta, carretes: f.carretes || ['ramen', 'shibu', 'ramen'], premio: pr, mensaje: f.mensaje || '¡2 × Cebollín para tu mochila!' }); };
  var CAS = ['shibu', 'ingrediente', 'tok1', 'shibu', 'receta', 'tok2', 'shibu', 'ingrediente', 'potenciador', 'shibu', 'tok5', 'shibu'];
  R.jgo_ficha_ruleta = function (a) { F.llamadas.push('rul'); usar(a, 'ficha-roja'); var f = window.__FICHA || {}, k = f.casilla != null ? f.casilla : 10;
    var pr = premio(f.premio || { tipo: 'tokens', n: 5 });
    return cuenta({ ficha: a.p_carta, casilla: k, casillas: CAS.slice(), premio: pr, mensaje: f.mensaje || '¡+5 tokens!' }); };
  function valor(c) { var r = c.slice(0, -1); return r === 'A' ? 11 : (r === 'J' || r === 'Q' || r === 'K') ? 10 : +r; }
  function total(m) { var t = 0, ases = 0; m.forEach(function (c) { var v = valor(c); t += v; if (v === 11) ases++; }); while (t > 21 && ases) { t -= 10; ases--; } return t; }
  function vista(m) { var fin = m.estado !== 'jugando';
    return cuenta({ id: m.id, jugador: m.j.slice(), crupier: fin ? m.c.slice() : [m.c[0], null], total: total(m.j), estado: m.estado, premio: m.premio || 0,
      total_crupier: fin ? total(m.c) : undefined, puntos_jugando: M.puntos[1], ficha: { carta: m.ficha, mano: m.mano, de: 3 },
      mensaje: m.estado === 'jugando' ? '¿Pides otra carta o te plantas?' : m.estado === 'gano' ? '¡Le ganaste al crupier! +2 tokens' : m.estado === 'blackjack' ? '¡Blackjack! +3 tokens'
        : m.estado === 'empate' ? 'Empate: esta mano no da premio' : 'Ganó la casa: sin premio esta vez' }); }
  function termina(m, e) { m.estado = e; m.premio = e === 'blackjack' ? 3 : e === 'gano' ? 2 : 0; M.puntos[1] += m.premio; }
  // (como drops.sql: la negra se queda en la mochila, con las manos que lleva, hasta que se reparte la 3.ª)
  R.jgo_ficha_bj = function (a) { F.llamadas.push('bj'); var n = F.manos[a.p_carta] || 0; quien(a);
    if (D.mesas > 0) throw { message: 'Termina tus mesas y vuelve: te queda 1 abierta' };
    if (n >= 3) throw { message: 'Ya jugaste las 3 manos de esta ficha' };
    var fc = D.cartas.find(function (x) { return x.id === a.p_carta; });
    if (!fc || fc.item !== 'ficha-negra') throw { message: 'Esa ficha no está en tu mochila' };
    fc.manos = n + 1; fc.visto = true; S.jgo.jugadas++;
    if (n === 2) { D.cartas = D.cartas.filter(function (x) { return x !== fc; }); F.usadas.push(fc.id); }
    var mazos = (window.__FICHA || {}).mazos || [], d = (mazos[n] || ['10♠', '10♣', 'Q♥', '7♦', '5♠']).slice();
    var m = { id: ++F.seq, emp: a.p_emp, mazo: d, j: [], c: [], estado: 'jugando', ficha: a.p_carta, mano: n + 1 };
    m.j.push(m.mazo.shift()); m.c.push(m.mazo.shift()); m.j.push(m.mazo.shift()); m.c.push(m.mazo.shift());
    F.manos[a.p_carta] = n + 1; F[m.id] = m;
    if (total(m.j) === 21) termina(m, total(m.c) === 21 ? 'empate' : 'blackjack');
    return vista(m); };
  var accion = R.jgo_bj_accion;
  R.jgo_bj_accion = function (a) { var m = F[a.p_id]; if (!m) return accion(a); quien(a);
    if (a.p_accion === 'pedir') { m.j.push(m.mazo.shift()); if (total(m.j) > 21) termina(m, 'perdio'); }
    if (a.p_accion === 'plantarse' || (m.estado === 'jugando' && total(m.j) >= 21)) {
      while (total(m.c) < 17) m.c.push(m.mazo.shift());
      var tj = total(m.j), tc = total(m.c); termina(m, tc > 21 || tj > tc ? 'gano' : tj === tc ? 'empate' : 'perdio'); }
    return vista(m); };
})();`;

(async () => {
  await new Promise((r) => srv.listen(8971, r));
  const b = await chromium.launch();
  const abrir = async (w, h) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: Math.min(w, h) < 600, deviceScaleFactor: CAPT ? 2 : 1 });
    const p = await ctx.newPage(); p.err = []; p.on("pageerror", (e) => p.err.push(e.message));
    await p.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
      body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(ROOT, "pruebas-navegador/supabase-falso.js"), "utf8") + "\n" + FALSO_MIS + "\n" + EXTRA + "\n" + FICHAS }));
    await p.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
    await p.goto("http://localhost:8971/pos.html");
    await p.fill("#devEmail", "a@b.c"); await p.fill("#devPass", "x"); await p.click("#device button");
    for (const c of "1111") await p.click(`#pad [data-k="${c}"]`);
    await p.waitForSelector("#tablesView:not(.hidden)"); await p.waitForTimeout(300);
    if (await p.isVisible("#annDlg")) await p.keyboard.press("Escape");
    await p.waitForSelector("#shibuDlg[open]", { timeout: 6000 }).catch(() => {});
    if (await p.isVisible("#shibuDlg")) await p.evaluate(() => document.getElementById("shibuOk").click());
    await p.waitForTimeout(300);
    return p;
  };
  const letras = (p) => p.evaluate(() => document.fonts.ready.then(() => true));
  const perfil = async (p) => { await p.evaluate(() => document.getElementById("btnShibu").click());
    await p.waitForSelector("#perfilDlg[open]", { timeout: 8000 }).catch((e) => { throw new Error("no se abrió Mi perfil; errores: " + p.err.join(" | ")); });
    await p.waitForTimeout(700); await letras(p); };
  const seccion = async (p, t) => { await p.evaluate((t) => document.querySelector('#perfilLado [data-hub="' + t + '"]').click(), t); await p.waitForTimeout(700); await letras(p); };
  const foto = async (p, n) => { if (CAPT) { fs.mkdirSync(CAPT, { recursive: true }); await p.screenshot({ path: path.join(CAPT, n + ".png") }); } };
  const ranura = (p, item) => p.evaluate((it) => { const r = [...document.querySelectorAll("#perfilBody .drp-ranura[data-dclave]")].find((x) => (x.querySelector("img") || {}).src && x.querySelector("img").src.indexOf("/" + it + ".png") >= 0);
    if (r) r.click(); return !!r; }, item);
  const jugar = (p) => p.evaluate(() => { const b = document.querySelector('#perfilBody .drp-det [data-daccion="jugar"]'); if (b) b.click(); return !!b; });
  const sinDesliz = (p) => p.evaluate(() => { const n = document.getElementById("perfilLado"); return !n || n.scrollHeight <= n.clientHeight + 1; });

  // ---- f1 Sin «Jugar» en Mi perfil
  const p = await abrir(1280, 800);
  await perfil(p);
  const f1 = await p.evaluate(() => ({ jugar: !!document.querySelector("#perfilJugar, #perfilJugar2, #perfilLado .hub-tab.jugar"),
    texto: /Jugar|por jugada|Cada jugada cuesta/.test(document.getElementById("perfilDlg").textContent) }));
  ok(!f1.jugar && !f1.texto, "f1: Mi perfil ya no tiene la sección «Jugar» ni el atajo de «Hoy»");
  ok(await sinDesliz(p), "f1: el menú de Mi perfil no se desliza (1280 × 800)");
  await foto(p, "f0-perfil-sin-jugar");

  // ---- f2 Las fichas en la mochila
  await seccion(p, "mochila");
  const f2 = await p.evaluate(() => [...document.querySelectorAll("#perfilBody .drp-ranura[data-dclave]")].filter((x) => /assets\/drops\/ficha-/.test((x.querySelector("img") || {}).src || ""))
    .map((x) => x.getAttribute("aria-label")));
  const cap2 = await p.textContent("#perfilBody .drp-cap");
  ok(/18 de 20 espacios/.test(cap2), "f2: la mochila de la prueba tiene lugar: «" + cap2.trim().split("\n")[0] + "»");
  ok(f2.length === 3 && f2.some((t) => /^Ficha amarilla, tragamonedas · 1 tirada gratis/.test(t)) && f2.some((t) => /^Ficha negra, blackjack · 3 manos gratis/.test(t)),
    "f2: las 3 fichas están en la mochila, con su dibujo y lo que dan (" + f2.join(" / ") + ")");
  ok(await ranura(p, "ficha-amarilla"), "f2: (toco la ficha amarilla)");
  await p.waitForTimeout(300);
  const det = await p.evaluate(() => ({ txt: (document.querySelector("#perfilBody .drp-det") || {}).textContent || "",
    boton: (document.querySelector('#perfilBody .drp-det [data-daccion="jugar"]') || {}).textContent || "" }));
  ok(/Una tirada gratis en la tragamonedas: siempre da algo/.test(det.txt) && /Jugar\s*Tragamonedas/.test(det.boton) && !/Vender/.test(det.txt),
    "f2: la ficha dice qué juego abre y trae el botón «Jugar» (no se vende): «" + det.boton.trim() + "»");
  await foto(p, "f1-mochila-ficha");

  // ---- f3 La tragaperras con la ficha amarilla
  const saldo0 = await p.evaluate(() => window.__MIS.puntos[1]);
  ok(await jugar(p), "f3: (toco «Jugar»)");
  await p.waitForSelector("#jgoDlg[open]"); await p.waitForTimeout(900);
  const f3 = await p.evaluate(() => ({ perfil: document.getElementById("perfilDlg").open, slot: !document.getElementById("jgoSlot").classList.contains("hidden"),
    ficha: document.getElementById("jgoDlg").classList.contains("con-ficha"), pill: document.getElementById("jgoPuntos").textContent,
    girar: document.getElementById("jgoGirar").textContent, premios: document.querySelector("#jgoSlot .jgo-premios").textContent,
    hoy: document.querySelector("#jgoDlg .jgo-hoy").textContent, img: getComputedStyle(document.querySelector("#jgoPuntosBox .jgo-moneda")).backgroundImage,
    shibus: JGO_CAR.reduce((n, c) => n + c.orden.filter((s) => s === "shibu").length, 0), moneda: JGO_CAR.every((c) => c.orden.indexOf("moneda") >= 0) }));
  ok(f3.shibus >= 4 && f3.moneda, "f3: con la ficha, los carretes llevan " + f3.shibus + " caras de Shibu de adorno (Edgar: «al menos unas 4») y la moneda");
  ok(!f3.perfil && f3.slot && f3.ficha && f3.pill === "Ficha amarilla" && f3.girar === "Girar con la ficha" && /siempre da algo/.test(f3.premios) && f3.hoy === "1 tirada gratis"
     && /ficha-amarilla\.png/.test(f3.img),
    "f3: se abre la tragaperras con la ficha: «" + f3.pill + "», «" + f3.girar + "», «" + f3.hoy + "»");
  await foto(p, "f2-tragaperras-ficha");
  await p.click("#jgoGirar");
  await p.waitForFunction(() => /Cebollín/.test(document.getElementById("jgoSlotRes").textContent), null, { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(400);
  const r3 = await p.evaluate(() => ({ res: document.getElementById("jgoSlotRes").textContent, cartas: document.querySelectorAll("#jgoSlotRes .jgo-fcarta img").length,
    girar: !document.getElementById("jgoGirar").classList.contains("hidden"), volver: !document.querySelector("#jgoSlot .jgo-fvolver").classList.contains("hidden"),
    usadas: window.__FICHAS.usadas.length, saldo: window.__MIS.puntos[1], gana: [...document.querySelectorAll("#jgoCarretes .jgo-carrete.gana")].length }));
  ok(/¡2 × Cebollín para tu mochila!/.test(r3.res) && r3.cartas === 2 && !r3.girar && r3.volver && r3.usadas === 1 && r3.saldo === saldo0 && r3.gana === 2,
    "f3: gira una vez sin cobrar tokens, muestra el premio con sus 2 cartas y ofrece «Volver a la mochila» («" + r3.res.trim() + "»)");
  await foto(p, "f3-tragaperras-premio");
  await p.click("#jgoSlot .jgo-fvolver");
  await p.waitForSelector("#perfilDlg[open]", { timeout: 4000 }).catch(() => {});
  await p.waitForTimeout(900);
  const v3 = await p.evaluate(() => ({ jgo: document.getElementById("jgoDlg").open, perfil: document.getElementById("perfilDlg").open, tab: HUB.tab,
    tiras: JGO_CAR.every((c, i) => c.orden === JGO_ORDEN[i]),
    amarilla: [...document.querySelectorAll("#perfilBody .drp-ranura img")].some((x) => /ficha-amarilla/.test(x.src)) }));
  ok(!v3.jgo && v3.perfil && v3.tab === "mochila" && !v3.amarilla && v3.tiras, "f3: «Volver a la mochila» vuelve a la mochila, ya sin la ficha amarilla (y los carretes de siempre)");

  // ---- f4 La ruleta con la ficha roja
  ok(await ranura(p, "ficha-roja"), "f4: (toco la ficha roja)"); await p.waitForTimeout(300);
  await jugar(p); await p.waitForSelector("#jgoDlg[open]"); await p.waitForTimeout(900);
  const f4 = await p.evaluate(() => ({ rul: !document.getElementById("jgoRul").classList.contains("hidden"), cas: document.querySelectorAll("#jgoRueda .r-cas").length,
    premio: document.querySelectorAll("#jgoRueda .r-cas.c-premio").length, px: document.querySelectorAll("#jgoRueda image.r-px").length,
    textos: [...document.querySelectorAll("#jgoRueda .r-mult")].map((x) => x.textContent).join(","), premios: document.getElementById("jgoRulPremios").textContent }));
  ok(f4.rul && f4.cas === 12 && f4.premio === 7 && f4.px === 3 && f4.textos === "+1,+2,+5" && /\+1, \+2 o \+5 tokens · un ingrediente · una receta · un potenciador · Shibu = nada/.test(f4.premios),
    "f4: la rueda de la ficha: 12 casillas, 5 de Shibu, los dibujos del ingrediente y la receta y «+1, +2, +5» (" + f4.textos + ")");
  await p.evaluate(() => { window.__FICHA = { casilla: 10 }; });
  await p.click("#jgoRulGirar");
  await p.waitForFunction(() => /\+5 tokens/.test(document.getElementById("jgoRulRes").textContent), null, { timeout: 9000 }).catch(() => {});
  await p.waitForTimeout(400);
  const r4 = await p.evaluate(() => ({ res: document.getElementById("jgoRulRes").textContent, hub: document.getElementById("jgoHubN").textContent,
    volver: !document.querySelector("#jgoRul .jgo-fvolver").classList.contains("hidden"), girar: !document.getElementById("jgoRulGirar").classList.contains("hidden") }));
  ok(/¡Ganaste! \+5 tokens/.test(r4.res) && r4.hub === "+5" && r4.volver && !r4.girar, "f4: salió +5: el centro dice «+5» y abajo «" + r4.res.trim() + "»");
  await foto(p, "f4-ruleta-ficha");
  await p.evaluate(() => document.querySelector("#jgoRul [data-volver]").click());   // «Volver» también vuelve a la mochila
  await p.waitForSelector("#perfilDlg[open]", { timeout: 4000 }).catch(() => {}); await p.waitForTimeout(900);

  // ---- f5 El blackjack con la ficha negra: 3 manos
  ok(await ranura(p, "ficha-negra"), "f5: (toco la ficha negra)"); await p.waitForTimeout(300);
  await p.evaluate(() => { window.__FICHA = { mazos: [["10♠", "10♣", "Q♥", "7♦", "5♠"], ["10♠", "10♣", "7♥", "7♦", "5♠"], ["10♠", "10♣", "6♥", "7♦", "K♠", "5♣"]] }; });
  await jugar(p); await p.waitForSelector("#jgoDlg[open]"); await p.waitForTimeout(900);
  ok((await p.textContent("#jgoRepartir")) === "Repartir (mano 1 de 3)" && /ganar = 2 tokens · blackjack = 3 tokens · empate = nada/.test(await p.textContent("#jgoBj .jgo-premios")),
    "f5: el blackjack con ficha: «Repartir (mano 1 de 3)» y sus premios");
  const mano = async (acc) => {
    await p.click("#jgoRepartir:not(.hidden), #jgoOtra:not(.hidden)");
    await p.waitForFunction(() => !document.getElementById("jgoPedir").classList.contains("hidden") || /Empate|Ganaste|crupier|Blackjack|pasaste/.test(document.getElementById("jgoBjRes").textContent), null, { timeout: 8000 });
    await p.waitForTimeout(300);
    if (!(await p.isHidden("#jgoPedir"))) { await p.click(acc === "pedir" ? "#jgoPedir" : "#jgoPlantarse"); }
    await p.waitForFunction(() => document.getElementById("jgoPedir").classList.contains("hidden") && document.getElementById("jgoBjRes").textContent.trim() !== "", null, { timeout: 8000 });
    await p.waitForTimeout(500);
    return p.evaluate(() => ({ res: document.getElementById("jgoBjRes").textContent.trim(), otra: !document.getElementById("jgoOtra").classList.contains("hidden") ? document.getElementById("jgoOtra").textContent : "",
      pill: document.getElementById("jgoPuntos").textContent, volver: !document.querySelector("#jgoBj .jgo-fvolver").classList.contains("hidden"), saldo: window.__MIS.puntos[1] }));
  };
  const s5 = await p.evaluate(() => window.__MIS.puntos[1]);
  const m1 = await mano("plantarse");
  ok(/¡Ganaste la mano! \+2 tokens/.test(m1.res) && m1.otra === "Siguiente mano (2 de 3)" && m1.pill === "Ficha negra · mano 1 de 3" && m1.saldo === s5 + 2,
    "f5: 1.ª mano: 20 contra 17 da +2 y ofrece «" + m1.otra + "»");
  // Sale a atender: la ficha sigue en la mochila con sus 2 manos y, al volver, sigue en la 2.ª
  await p.click("#jgoCerrar"); await p.waitForSelector("#perfilDlg[open]", { timeout: 4000 }).catch(() => {}); await p.waitForTimeout(900);
  const sigue = await p.evaluate(() => { const r = [...document.querySelectorAll("#perfilBody .drp-ranura[data-dclave]")].find((x) => /ficha-negra/.test((x.querySelector("img") || {}).src || ""));
    return r ? r.getAttribute("aria-label") : ""; });
  ok(/^Ficha negra, blackjack · quedan 2 manos/.test(sigue), "f5: si sale después de la 1.ª mano, la ficha negra sigue en la mochila: «" + sigue + "»");
  await ranura(p, "ficha-negra"); await p.waitForTimeout(300);
  const det5 = await p.textContent("#perfilBody .drp-det .dd-que");
  ok(/Ya jugaste 1 de sus 3 manos: te quedan 2 manos/.test(det5), "f5: al tocarla dice «" + det5 + "»");
  await foto(p, "f5a-ficha-negra-empezada");
  await jugar(p); await p.waitForSelector("#jgoDlg[open]"); await p.waitForTimeout(900);
  const vuelve = await p.evaluate(() => ({ rep: document.getElementById("jgoRepartir").textContent, pill: document.getElementById("jgoPuntos").textContent, bub: document.getElementById("jgoBub").textContent }));
  ok(vuelve.rep === "Repartir (mano 2 de 3)" && vuelve.pill === "Ficha negra · mano 2 de 3" && /te quedan 2 manos/.test(vuelve.bub),
    "f5: al volver sigue en la mano 2 de 3 («" + vuelve.rep + "», «" + vuelve.pill + "», Shibu: «" + vuelve.bub + "»)");
  const m2 = await mano("plantarse");
  ok(/Empate: esta mano no da premio/.test(m2.res) && m2.otra === "Siguiente mano (3 de 3)" && m2.saldo === s5 + 2, "f5: 2.ª mano: el empate no da nada («" + m2.res + "»)");
  const m3 = await mano("pedir");
  ok(/Te pasaste de 21|Gana el crupier/.test(m3.res) && !m3.otra && m3.volver && m3.pill === "Ficha negra · mano 3 de 3",
    "f5: después de la 3.ª mano se acaba la ficha y sale «Volver a la mochila»");
  const ultima = await p.textContent("#jgoBub");
  ok(/última mano|Se acabó la ficha/.test(ultima), "f5: Shibu lo dice: «" + ultima + "»");
  await foto(p, "f5-blackjack-ficha");
  await p.click("#jgoBj .jgo-fvolver"); await p.waitForSelector("#perfilDlg[open]", { timeout: 4000 }).catch(() => {}); await p.waitForTimeout(600);
  await p.evaluate(() => document.getElementById("perfilDlg").close());

  // ---- f6 El aviso cuando cae una ficha
  await p.evaluate(() => { const D = window.__DRP; D.nuevos.push({ id: 99901, item: "ficha-roja", tipo: "ficha", nombre: "Ficha roja", rareza: "poco", zona: null, acabado: "",
    icono: "ficha-roja", origen: "mesa", order_id: 777, mesa: "Tokio 1", chance: 0, perdida: false }); });
  await p.evaluate(() => shibuPoll(false)); await p.waitForTimeout(800);
  const av = await p.evaluate(() => (document.getElementById("drpAviso") || {}).textContent || "");
  ok(/FICHA DE PÓKER/.test(av) && /¡Tokio 1 soltó una ficha de póker!/.test(av) && /Ficha roja/.test(av), "f6: el aviso: «" + av.replace(/\s+/g, " ").trim() + "»");
  await foto(p, "f6-aviso-ficha");
  ok(p.err.length === 0, "sin errores de JavaScript (1280 × 800)" + (p.err.length ? ": " + p.err.join(" | ") : ""));

  // ---- En la Fire (962 × 601): Mi perfil sin deslizar y la tragaperras con ficha cabe
  const q = await abrir(962, 601);
  await perfil(q);
  ok(await sinDesliz(q), "f1: el menú de Mi perfil no se desliza en la Fire (962 × 601)");
  await foto(q, "f0b-fire-perfil-sin-jugar");
  await seccion(q, "mochila");
  await ranura(q, "ficha-amarilla"); await q.waitForTimeout(300); await jugar(q); await q.waitForSelector("#jgoDlg[open]"); await q.waitForTimeout(900);
  const fire = await q.evaluate(() => { const d = document.getElementById("jgoDlg"), g = document.getElementById("jgoGirar").getBoundingClientRect();
    return { ancho: d.scrollWidth <= d.clientWidth + 1, boton: g.bottom <= innerHeight && g.top >= 0 }; });
  ok(fire.ancho && fire.boton, "f3: en la Fire la tragaperras con ficha cabe y «Girar con la ficha» se ve");
  await foto(q, "f7-fire-tragaperras-ficha");
  ok(q.err.length === 0, "sin errores de JavaScript (Fire)" + (q.err.length ? ": " + q.err.join(" | ") : ""));

  await b.close(); srv.close();
  console.log(fallos ? fallos + " FALLAS" : "TODO BIEN");
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.log("FALLÓ: " + (e && e.stack || e)); process.exit(1); });
