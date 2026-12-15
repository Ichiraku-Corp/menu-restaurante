// Gestión › Equipo › Misiones: los drops de las mesas (Edgar, 9/12; fase 1), con el Supabase falso de gestion-falso.js y
// gestion_drops, gestion_drops_ajustes y gestion_drops_precios falsas:
//  g1 el resumen: tiradas, drops, raros y legendarios, lo cocinado y el botín vendido; una fila por maid (la semana en
//     tercios: «2 1/3 de 15»; la que llegó al tope lleva ✓)
//  g2 lo más raro: la carta con el color de su rareza (y neón, dorado o especial), de dónde salió y dónde está
//  g3 probabilidades y topes: el formulario trae lo guardado, dice cuánto es por tirada (raro 1 en 500, legendario 1 en
//     1.000), no guarda si lo que sale no suma 100 % y guarda en fracciones (20 % → 0,2); la chance de las fichas de póker
//     (Parte 4: 15 % si no se guardó otra; de 0 a 100)
//  g4 precios: lo que cuesta por rareza y cada pack; al lado, en cuánto se vende (la mitad, hacia arriba: Parte 9, Edgar
//     13/12), que cambia al escribir; un precio malo no se manda y «vende» ya no se manda
//  g5 sin drops.sql en la base sale el aviso de ejecutarlo; en el teléfono la página no se sale; sin errores de JavaScript
// Uso: node pruebas-navegador/gestion-drops.js (puerto 8965; CAPTURAS=carpeta saca las capturas)
"use strict";
const fs = require("fs"), path = require("path"), http = require("http"), { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const CAPT = process.env.CAPTURAS ? path.resolve(process.env.CAPTURAS) : null;
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp" };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }

// Lo que devuelve la base (como drops.sql), con las maids de prueba
const EXTRA = `(function () {
  var A = { activo: true, base: 0.2, tope_suerte: 0.4, tope_tiradas_dia: 30, minimo: 8, cada: 20, max_monto: 4, botin: { por_punto: 1, tope: 200 },
    dist: { comun: 0.7, poco: 0.22, pack: 0.05, pagina: 0.015, raro: 0.01, leg: 0.005 }, neon: 50, dorado: 100, especial: 200,
    tope_semana: 15, factor_plato: 1.5, pack_mesa: { zona: 90, chef: 6, brillante: 3, legendario: 1 }, cofre_pack: 20, tienda_por_fila: 3, dias_cinco: 2,
    barra: { activa: true, efecto: true, sin_efecto: ['firetokio0003'] } };
  var P = { vende: { comun: 3, poco: 6, raro: 12, leg: 39 }, cuesta: { comun: 2, poco: 3, raro: 8, leg: 25 },
    packs: [{ id: 'pack-tokio', nombre: 'Tokio pack', precio: 15 }, { id: 'pack-dessert', nombre: 'Dessert pack', precio: 15 }, { id: 'pack-edo', nombre: 'Edo pack', precio: 15 },
            { id: 'pack-chef', nombre: 'Chef pack', precio: 20 }, { id: 'pack-special', nombre: 'Special pack', precio: 25 }, { id: 'pack-idol', nombre: 'Idol pack', precio: 30 }] };
  var D = window.__DRPG = { llamadas: [], falta: false };
  var hace = function (h) { return new Date(Date.now() - h * 3600e3).toISOString(); };
  window.__RPC = {
    gestion_drops: function (a) {
      D.llamadas.push(['gestion_drops', a]);
      if (D.falta) throw { message: 'Could not find the function public.gestion_drops(p_desde) in the schema cache' };
      return { ajustes: JSON.parse(JSON.stringify(A)), precios: JSON.parse(JSON.stringify(P)), desde: '2026-12-07', hoy: '2026-12-09', recetas: 6,
        maids: [{ id: 1, nombre: 'Luz', tiradas: 9, con_botin: 2, drops: 2, raros: 0, legendarios: 0, packs: 0, cocinadas: 0, vendido: 0, gastado: 0, semana: 0, mochila: 2, libro: 0 },
                { id: 2, nombre: 'Mei', tiradas: 31, con_botin: 6, drops: 7, raros: 1, legendarios: 1, packs: 1, cocinadas: 2, vendido: 6, gastado: 9, semana: 7, mochila: 11, libro: 3 },
                { id: 3, nombre: 'Nami', tiradas: 24, con_botin: 4, drops: 5, raros: 1, legendarios: 0, packs: 0, cocinadas: 1, vendido: 15, gastado: 12, semana: 45, mochila: 4, libro: 2 }],
        ultimos: [{ quien: 'Mei', nombre: 'Caldo eterno', rareza: 'leg', tipo: 'ingrediente', acabado: '', origen: 'mesa', order_id: 4521, estado: 'mochila', at: hace(2) },
                  { quien: 'Nami', nombre: 'Receta: Luffy', rareza: 'poco', tipo: 'receta', acabado: '', origen: 'cofre', order_id: null, estado: 'usada', at: hace(5) },
                  { quien: 'Mei', nombre: 'Fideos', rareza: 'comun', tipo: 'ingrediente', acabado: 'neon', origen: 'mesa', order_id: 4517, estado: 'vendida', at: hace(7) },
                  { quien: 'Nami', nombre: 'Chashu flameado', rareza: 'raro', tipo: 'ingrediente', acabado: 'dorado', origen: 'cinco', order_id: 4490, estado: 'mochila', at: hace(26) }] };
    },
    // las tablets que entraron (la barra de botín: sin el efecto en algunas)
    gestion_drops_equipos: function () { D.llamadas.push(['gestion_drops_equipos', {}]);
      return [{ id: 'tabletcaja001', nombre: 'Caja 1', visto: hace(1) }, { id: 'firetokio0003', nombre: 'Fire Tokio', visto: hace(30) }]; },
    gestion_drops_ajustes: function (a) { D.llamadas.push(['gestion_drops_ajustes', a]); A = Object.assign({}, A, a.p_ajustes); return JSON.parse(JSON.stringify(A)); },
    gestion_drops_precios: function (a) { D.llamadas.push(['gestion_drops_precios', a]);
      var x = a.p_precios; Object.assign(P.vende, x.vende || {}); Object.assign(P.cuesta, x.cuesta || {});
      (x.packs || []).forEach(function (q) { P.packs.forEach(function (k) { if (k.id === q.id) k.precio = q.precio; }); });
      return JSON.parse(JSON.stringify(P)); }
  };
})();`;

(async () => {
  await new Promise((r) => srv.listen(8965, r));
  const b = await chromium.launch();
  const abrir = async (w, h) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: CAPT ? 2 : 1 });
    const p = await ctx.newPage(); p.err = []; p.on("pageerror", (e) => p.err.push(e.message)); p.on("dialog", (d) => d.accept().catch(() => {}));
    const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
    await p.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
      body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "gestion-falso.js"), "utf8") + "\n" + EXTRA }));
    await p.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
    await p.goto("http://localhost:8965/gestion.html");
    await p.waitForSelector("#app:not(.hidden)", { timeout: 8000 });
    await p.click('#secs [data-sec="equipo"]'); await p.click('#tabs [data-tab="misiones"]');
    await p.waitForSelector("#drpMaids table", { timeout: 6000 }); await p.waitForTimeout(300);
    return p;
  };
  const foto = async (p, n, sel) => { if (!CAPT) return; fs.mkdirSync(CAPT, { recursive: true });
    if (sel) await (await p.$(sel)).screenshot({ path: path.join(CAPT, n + ".png") }); else await p.screenshot({ path: path.join(CAPT, n + ".png"), fullPage: false }); };
  const toast = (p) => p.evaluate(() => { const t = document.getElementById("toast"); return t && t.classList.contains("show") ? t.textContent : ""; });
  const llamadas = (p, n) => p.evaluate((n) => window.__DRPG.llamadas.filter((x) => x[0] === n).map((x) => x[1]), n);
  try {
    const p = await abrir(1280, 900);
    // ---- g1 El resumen
    ok(await p.isVisible('#tabs [data-tab="misiones"].on') && await p.isVisible('#secs [data-sec="equipo"].on'), "«Misiones» está en Equipo, junto a Avisos");
    const kp = (await p.$$eval("#drpKpis .kpi", (l) => l.map((k) => [...k.children].map((x) => x.textContent.trim()).join(" ")))).join(" | ");
    ok(/Mesas con botín 12 de 64 mesas cobradas/.test(kp) && /Drops 14/.test(kp) && /Raros y legendarios 3 1 legendario$|Raros y legendarios 3 1 legendario \|/.test(kp) && /Recetas cocinadas 3/.test(kp) && /Botín vendido 21 tokens gastaron 21 tokens/.test(kp),
      "el resumen suma lo de todas: 12 mesas con botín de 64, 14 drops, 3 raros y legendarios, 3 recetas, 21 tokens vendidos (" + kp + ")");
    const filas = await p.$$eval("#drpMaids tbody tr", (l) => l.map((tr) => [...tr.children].map((td) => td.textContent.trim())));
    ok(filas.length === 3 && filas[1][0] === "Mei" && filas[1][1] === "31" && filas[1][2] === "6" && filas[1][9] === "2 1/3 de 15" && filas[1][12] === "3 de 6"
      && filas[2][9] === "15 de 15 ✓" && filas[0][9] === "0 de 15",
      "una fila por maid: sus mesas y las que dieron botín (Mei 31 y 6), la semana en tercios (Mei «2 1/3 de 15»), Nami llegó al tope (✓) y el libro «3 de 6» (" + JSON.stringify(filas.map((f) => [f[0], f[1], f[2], f[9], f[12]])) + ")");
    const dt = await p.textContent("#drpDesdeTxt");
    ok(/Desde el 7 dic/.test(dt) && !/\.\./.test(dt), "dice desde cuándo cuenta (el lunes): «" + dt + "»");
    await p.selectOption("#drpDesde", "14"); await p.waitForTimeout(300);
    const des = (await llamadas(p, "gestion_drops")).map((a) => a.p_desde);
    ok(des[0] === null && /^\d{4}-\d{2}-\d{2}$/.test(des[1] || ""), "«hace 14 días» pide desde esa fecha; «el lunes» lo deja a la base (" + JSON.stringify(des) + ")");
    // ---- g2 Lo más raro
    const ul = await p.$$eval("#drpUltimos tbody tr", (l) => l.map((tr) => ({ t: [...tr.children].map((td) => td.textContent.trim()), c: tr.querySelector(".drp-r").className })));
    ok(ul.length === 4 && /r-leg/.test(ul[0].c) && ul[0].t[2] === "Caldo eterno" && ul[0].t[3] === "Mesa · comanda 4521" && ul[0].t[4] === "En la mochila",
      "el legendario va en morado, con la mesa y la comanda que lo dio (" + ul[0].t.join(" | ") + ")");
    ok(ul[1].t[2] === "Página: Luffy" && /r-poco/.test(ul[1].c) && ul[1].t[3] === "Cofre de misión" && /a-neon/.test(ul[2].c) && ul[2].t[2] === "Fideos · neón"
      && /a-dorado/.test(ul[3].c) && ul[3].t[3] === "5 estrellas · comanda 4490", "las páginas, el neón, el dorado y de dónde salió cada una (cofre, 5 estrellas)");
    await foto(p, "13-gestion-drops");
    if (CAPT) { await p.addStyleTag({ content: ".tabs { position:static !important; }" }); await foto(p, "14-gestion-ajustes", "#drpAjustes"); await foto(p, "15-gestion-precios", "#drpPrecios"); }
    // ---- g3 Probabilidades y topes
    const f = await p.evaluate(() => ({ por: document.getElementById("drpPorPunto").value, topeB: document.getElementById("drpTopeBotin").value, leg: document.getElementById("drpDist_leg").value, pag: document.getElementById("drpDist_pagina").value,
      pack: document.getElementById("drpPack_zona").value, tope: document.getElementById("drpTopeSemana").value, act: document.getElementById("drpActivo").checked,
      suma: document.getElementById("drpDistSuma").textContent, fichas: document.getElementById("drpFichas").value }));
    ok(f.fichas === "15", "las fichas de póker: 15 % por mesa si no se guardó otra (" + f.fichas + ")");
    ok(f.por === "1" && f.topeB === "200" && f.leg === "0.5" && f.pag === "1.5" && f.pack === "90" && f.tope === "15" && f.act,
      "el formulario trae lo guardado (1 % por punto, hasta 200 %, legendario 0,5 %, página 1,5 %, 90 de la zona, tope 15)");
    ok(/Suman 100 %/.test(f.suma) && /raro 1 en 100/.test(f.suma) && /legendario 1 en 200/.test(f.suma) && /página 1 en 67/.test(f.suma) && /pack 1 en 20/.test(f.suma),
      "y dice cuánto es en botines: pack 1 en 20, página 1 en 67, raro 1 en 100, legendario 1 en 200 (" + f.suma + ")");
    await p.fill("#drpDist_comun", "60"); await p.waitForTimeout(100);
    ok(/Suman 90,0 %: tienen que sumar 100/.test(await p.textContent("#drpDistSuma")), "si no suman 100, lo dice al escribir");
    await p.click("#drpGuardar"); await p.waitForTimeout(200);
    ok(/tiene que sumar 100 %/.test(await toast(p)) && (await llamadas(p, "gestion_drops_ajustes")).length === 0, "y no se guarda");
    await p.fill("#drpDist_comun", "69"); await p.fill("#drpDist_raro", "2"); await p.fill("#drpPorPunto", "1.5"); await p.fill("#drpTopeSemana", "20");
    await p.fill("#drpFichas", "120"); await p.click("#drpGuardar"); await p.waitForTimeout(200);
    ok(/fichas de póker va de 0 a 100 %/.test(await toast(p)) && (await llamadas(p, "gestion_drops_ajustes")).length === 0, "la chance de las fichas va de 0 a 100: 120 no se manda");
    await p.fill("#drpFichas", "20");
    // ---- La barra de botín de la comanda: prendida, con el efecto, y la lista de tablets con la Fire sin el efecto
    const bb = await p.evaluate(() => ({ barra: document.getElementById("drpBarra").checked, efecto: document.getElementById("drpBarraEfecto").checked,
      eq: Array.prototype.map.call(document.querySelectorAll("#drpBarraEquipos [data-drpsinef]"), (i) => i.dataset.drpsinef + (i.checked ? ":sin" : ":con") + ":" + i.parentNode.textContent.trim().split(" (")[0]).join(",") }));
    ok(bb.barra && bb.efecto && bb.eq === "tabletcaja001:con:Caja 1,firetokio0003:sin:Fire Tokio",
      "la barra de botín: prendida, con el efecto, y las tablets que entraron con la Fire sin el efecto (" + bb.eq + ")");
    ok((await p.inputValue("#drpDist_tokens")) === "0", "los tokens directos tienen su lugar en lo que sale (los ajustes guardados de antes no los traen: 0)");
    await p.check('#drpBarraEquipos [data-drpsinef="tabletcaja001"]');
    await p.waitForTimeout(100);
    ok(/raro 1 en 50/.test(await p.textContent("#drpDistSuma")), "con el raro en 2 %, sale en 1 de cada 50 botines");
    await p.click("#drpGuardar"); await p.waitForTimeout(300);
    const aj = (await llamadas(p, "gestion_drops_ajustes"))[0] || {};
    const pa = aj.p_ajustes || {};
    ok(pa.botin && pa.botin.por_punto === 1.5 && pa.botin.tope === 200 && pa.dist && pa.dist.comun === 0.69 && pa.dist.raro === 0.02 && pa.dist.leg === 0.005
      && pa.tope_semana === 20 && pa.activo === true && pa.pack_mesa.zona === 90 && pa.fichas && pa.fichas.chance === 20 && !("base" in pa) && !("cofre_pack" in pa) && !("bono_mision" in pa)
      && pa.dist.tokens === 0,
      "guarda el botín (1,5 % por punto, hasta 200 %) y lo que sale en fracciones: común 0,69, raro 0,02, legendario 0,005, tope 20 (" + JSON.stringify(pa).slice(0, 160) + "…)");
    ok(JSON.stringify(pa.barra) === JSON.stringify({ activa: true, efecto: true, sin_efecto: ["tabletcaja001", "firetokio0003"] }),
      "y la barra: prendida, con el efecto, sin él en la Caja 1 y la Fire (" + JSON.stringify(pa.barra) + ")");
    ok(/Probabilidades y topes guardados/.test(await toast(p)), "y lo confirma");
    await p.fill("#drpPorPunto", "20"); await p.click("#drpGuardar"); await p.waitForTimeout(200);
    ok(/vale de 0,1 a 10 %/.test(await toast(p)) && (await llamadas(p, "gestion_drops_ajustes")).length === 1, "cada punto de botín vale de 0,1 a 10 %: 20 no se manda");
    await p.fill("#drpPorPunto", "1.5");
    // ---- g4 Precios
    const pr = await p.evaluate(() => ({ v: ["comun", "poco", "raro", "leg"].map((k) => document.getElementById("drpMitad_" + k).textContent),
      c: ["comun", "poco", "raro", "leg"].map((k) => document.getElementById("drpCuesta_" + k).value), k: [...document.querySelectorAll("#drpPrecios [data-drppack]")].map((i) => i.value),
      kv: [...document.querySelectorAll("#drpPrecios [data-drppack]")].map((i) => document.getElementById(i.dataset.drpmitad).textContent),
      sinVende: !document.querySelector("[id^=drpVende_]") }));
    ok(pr.c.join(",") === "2,3,8,25" && pr.v.join(",") === "1,2,4,13" && pr.k.join(",") === "15,15,15,20,25,30" && pr.kv.join(",") === "8,8,8,10,13,15" && pr.sinVende,
      "los precios: en la máquina 2, 3, 8 y 25 y al venderla la mitad hacia arriba (1, 2, 4 y 13), que no se escribe; los packs 15 a 30 (se venden en 8 a 15) (" + JSON.stringify(pr) + ")");
    await p.fill("#drpCuesta_raro", "0"); await p.click("#drpPreciosGuardar"); await p.waitForTimeout(200);
    ok(/un número entero de 1 a 1000/.test(await toast(p)) && (await llamadas(p, "gestion_drops_precios")).length === 0, "un precio de 0 en la máquina no se manda");
    await p.fill("#drpCuesta_raro", "9");
    ok((await p.textContent("#drpMitad_raro")) === "5", "al escribir 9 en el raro, al lado ya dice que se vende en 5");
    await p.fill('#drpPrecios [data-drppack="pack-tokio"]', "8");
    await p.click("#drpPreciosGuardar"); await p.waitForTimeout(300);
    const pg = ((await llamadas(p, "gestion_drops_precios"))[0] || {}).p_precios || {};
    ok(!("vende" in pg) && pg.cuesta.raro === 9 && pg.cuesta.comun === 2 && pg.packs.find((x) => x.id === "pack-tokio").precio === 8 && pg.packs.length === 6,
      "guarda lo que cuesta (el raro a 9 y el Tokio pack a 8), sin «vende» (" + JSON.stringify(pg).slice(0, 150) + "…)");
    ok(/Precios guardados/.test(await toast(p)) && (await p.inputValue("#drpCuesta_raro")) === "9", "y lo confirma, con los precios nuevos en el formulario");
    ok(p.err.length === 0, "sin errores de JavaScript" + (p.err.length ? ": " + p.err.join(" | ") : ""));
    // ---- g5 Sin drops.sql y en el teléfono
    await p.evaluate(() => { window.__DRPG.falta = true; }); await p.click('#tabs [data-tab="avisos"]'); await p.click('#tabs [data-tab="misiones"]'); await p.waitForTimeout(400);
    ok(await p.isVisible("#drpSetup") && !(await p.isVisible("#drpMain")) && /drops\.sql/.test(await p.textContent("#drpSetup")), "sin drops.sql en la base, dice que hay que ejecutarlo");
    const t = await abrir(390, 844);
    ok(!(await t.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), "en el teléfono la página no se sale de la pantalla (las tablas se deslizan)");
    ok(t.err.length === 0, "en el teléfono, sin errores de JavaScript" + (t.err.length ? ": " + t.err.join(" | ") : ""));
  } catch (e) { fallos++; console.log("FALLÓ: " + e.message.split("\n")[0]); }
  await b.close(); srv.close();
  console.log(fallos ? fallos + " FALLARON" : "TODAS LAS PRUEBAS DE DROPS EN GESTIÓN PASARON");
  process.exit(fallos ? 1 : 0);
})();
