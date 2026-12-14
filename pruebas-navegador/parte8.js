// Parte 8 del plan (Edgar, 13/12) en la tablet: la experiencia en la bienvenida y en el carnet, la misión del día con lo que
// da además de los tokens (sin drops, solo los tokens), la tarjeta de la misión de la semana, las celebraciones (la del día
// y la de la semana) y la Carta del menú. Con el Supabase falso y las funciones falsas de recorrido-shibu.js, en la Fire
// acostada (962×601) y en un teléfono (390×844).
// Uso: node pruebas-navegador/parte8.js   (CAPTURA=carpeta guarda las capturas; ESCALA=2, al doble de resolución)
"use strict";
const fs = require("fs"), path = require("path"), http = require("http"), { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const CAP = process.env.CAPTURA || ""; if (CAP) fs.mkdirSync(CAP, { recursive: true });
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml",
            ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const FALSO_MIS = (fs.readFileSync(path.join(__dirname, "recorrido-shibu.js"), "utf8").match(/const FALSO_MIS=`([\s\S]*?)`;\n/) || [])[1];
if (!FALSO_MIS) { console.log("FALLÓ: no encontré las funciones falsas de recorrido-shibu.js"); process.exit(1); }
const FALSO = fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8");
const menu = fs.readFileSync(path.join(ROOT, "data/menu.json"), "utf8");
// Lo que manda la base en cada escena (window.__P8) reemplaza lo de mis_estado
const EXTRA = `(function(){ var R=window.__R, orig=R.mis_estado;
  R.mis_estado=function(a){ var r=orig(a), o=window.__P8||{}; Object.keys(o).forEach(function(k){ r[k]=o[k]; }); return r; };
})();`;
const PORT = 8958, URL = "http://localhost:" + PORT;
const NOMBRES = ["Debut", "Idol del local", "Estrella", "Superestrella", "Leyenda"];
const EST = { total: 12, mes: 4, xp: 186, xp_mes: 40, mesas: 126, nivel: 2, nombre: "Idol del local", siguiente: 450, siguiente_nombre: "Estrella",
              falta: 264, niveles: [25, 150, 450, 1000, 2000], nombres: NOMBRES, dias: 20, dias_mejoras: 30 };
const DIA = { nivel: 2, slot: 2, origen: "diaria", texto: "Atiende 15 comandas en el turno", puntos: 3, tipo: "atendidas", actual: 6, meta: 15,
              al_cierre: false, equipo: false, extra: false, hecha: false, comodin: 0, efecto: null, sorpresa: false };
const SEM = { tipo: "mesas", texto: "Atiende 30 mesas esta semana", meta: 30, base: 25, puntos: 10, actual: 12, hecha: false,
              lunes: "2026-12-14", domingo: "2026-12-20", quedan: 4 };
const DROPS = { activo: true, nuevos: [], sin_botin: [], mochila: 3, sin_ver: 0, legendarios: [] };
const base = (extra) => Object.assign({ estrellas: EST, misiones: [DIA], semana: SEM, drops: DROPS, nuevos: [], saludo_hoy: false }, extra || {});
const foto = async (p, n) => { if (CAP) await p.screenshot({ path: path.join(CAP, n) }); };

async function entra(b, p8, w, h) {
  const ctx = await b.newContext({ viewport: { width: w || 962, height: h || 601 }, hasTouch: true, deviceScaleFactor: Number(process.env.ESCALA) || 1 });
  const p = await ctx.newPage();
  const err = []; p.on("pageerror", (e) => err.push(e.message)); p.on("dialog", (d) => d.accept());
  await p.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: "window.__MENU=" + menu + ";" + FALSO + "\n" + FALSO_MIS + "\n" + EXTRA }));
  await p.addInitScript((a) => { window.__P8 = a; }, p8);
  await p.goto(URL + "/pos.html"); await p.fill("#devEmail", "a@b.c"); await p.fill("#devPass", "x"); await p.click("#device button");
  for (const c of "1111") await p.click(`#pad [data-k="${c}"]`);
  await p.waitForSelector("#tablesView:not(.hidden)"); await p.waitForTimeout(300);
  if (await p.isVisible("#annDlg")) await p.keyboard.press("Escape");
  return { ctx, p, err };
}
// Los premios van en dibujos (Edgar, 14/12: «más imágenes para menor texto»): para leerlos, cada dibujo pasa a [token],
// [pack-chef] o [fichas], y cada ingrediente a {su texto|su rareza}
const LEE_PREMIO = `(el) => { if (!el) return ""; const c = el.cloneNode(true);
  c.querySelectorAll(".pr-fichas").forEach((x) => x.replaceWith("[fichas]"));
  c.querySelectorAll("img").forEach((x) => x.replaceWith("[" + (x.getAttribute("src") || "").replace(/^.*\\//, "").replace(/\\.png$/, "") + "]"));
  c.querySelectorAll(".tok").forEach((x) => x.replaceWith("[token]"));
  c.querySelectorAll(".pr-ing").forEach((x) => x.replaceWith("{" + x.textContent + "|" + (([...x.classList].find((k) => /^r-/.test(k)) || "").slice(2)) + "}"));
  return c.textContent.replace(/\\s+/g, " ").trim(); }`;
const tarjetas = (p, sel) => p.evaluate(([s, lee]) => { const L = eval(lee); return [...document.querySelectorAll(s + " .mis-card")].map((c) => ({
  cls: c.className, cab: L(c.querySelector(".mis-nivel")),
  av: c.querySelector(".mis-avance").textContent.replace(/\s+/g, " ").trim() })); }, [sel, LEE_PREMIO]);
// Al salir el premio, la ventana baja hasta él: se ve entero dentro de la celebración
function premioVisible(p) {
  return p.waitForFunction(() => {
    const b = document.getElementById("shibuBody"), q = b && b.querySelector(".fiesta-premio"); if (!q) return false;
    const rb = b.getBoundingClientRect(), rq = q.getBoundingClientRect(); return rq.top >= rb.top - 1 && rq.bottom <= rb.bottom + 1;
  }, null, { timeout: 4000 }).then(() => true, () => false);
}
async function fiesta(p, misiones, semana, nuevos) {
  // (primero se cierra lo que esté abierto y se espera a que terminen las monedas que vuelan de la celebración anterior)
  await p.evaluate(() => {
    const d = document.getElementById("shibuDlg"); if (d.open) document.getElementById("shibuOk").click();
    const pf = document.getElementById("perfilDlg"); if (pf.open) pf.close();
  });
  await p.waitForTimeout(3000);
  await p.evaluate(([m, s, n]) => { window.__P8.misiones = m; window.__P8.semana = s; window.__P8.nuevos = n; shibuPoll(false); }, [misiones, semana, nuevos]);
  await p.waitForSelector('#shibuDlg[open][data-modo="fiesta"]', { timeout: 8000 }); await p.waitForTimeout(2600);
  return p.evaluate((lee) => { const L = eval(lee); return { tit: document.querySelector("#shibuBody .fiesta-titulo").textContent.trim(),
    prem: L(document.querySelector("#shibuBody .fiesta-premio")),
    pose: (document.querySelector("#shibuBody .shibu-pose") || {}).className || "",
    cards: [...document.querySelectorAll("#shibuBody .mis-card")].map((c) => c.className) }; }, LEE_PREMIO);
}

(async () => {
  await new Promise((r) => srv.listen(PORT, r)); const b = await chromium.launch();
  try {
    // ------------------------------------------------------------ La bienvenida, el carnet y «Hoy» (con drops)
    {
      const { ctx, p, err } = await entra(b, base());
      await p.waitForSelector('#shibuDlg[open][data-modo="saludo"]', { timeout: 8000 }); await p.waitForTimeout(1500);
      const est = await p.evaluate(() => (document.querySelector("#shibuBody .shibu-estrellas") || {}).textContent || "");
      ok(/✨\s*186\s*de experiencia/.test(est) && /este mes \+40/.test(est) && /Nivel 2 · Idol del local/.test(est),
        "bienvenida: su experiencia (186), la del mes (+40) y su nivel («" + est.replace(/\s+/g, " ").trim() + "»)");
      const t = await tarjetas(p, "#shibuBody");
      ok(t.length === 2 && /n2/.test(t[0].cls) && t[0].cab === "★★ Regular · [token]3{Ingrediente poco común|poco}" && t[0].av === "6 de 15",
        "bienvenida: la misión del día dice su dificultad («Regular»), sus tokens con su dibujo y el ingrediente en verde (poco común) («" + (t[0] || {}).cab + "»)");
      ok(t.length === 2 && /semana/.test(t[1].cls) && t[1].cab === "📅 Misión de la semana · [token]10[pack-chef][fichas]"
        && t[1].av === "12 de 30 · termina el domingo",
        "bienvenida: la tarjeta de la misión de la semana, con su premio y cuánto lleva («" + (t[1] || {}).av + "»)");
      // Con una frase corta de Shibu (el globo en una línea) el pie se ve entero; con la más larga (dos líneas) se ve entero o
      // se llega bajando un poco. Se mide con las letras de la tablet ya cargadas (antes de cargar, la de reserva es más ancha).
      await p.evaluate(() => document.fonts.ready.then(() => 0)); await p.waitForTimeout(150);
      const pie = await p.evaluate(() => { const b = document.getElementById("shibuBody"), q = b.querySelector(".shibu-pie"), g = document.getElementById("shibuTxt");
        // con Shibu de cuerpo entero, la pose más alta de la bienvenida (sale al azar según la frase): el peor caso
        b.querySelector(".shibu-top").firstElementChild.outerHTML = shibuPose("bienvenida", "", null);
        const mide = (t) => { clearInterval(g._t); g.textContent = t; const rb = b.getBoundingClientRect(), rq = q.getBoundingClientRect();
          return { sobra: Math.floor(rb.bottom - rq.bottom), baja: b.scrollHeight > b.clientHeight }; };
        const corta = mide("No toques mi taza de café. Ni la mires."), larga = mide("Si un cliente se va enojado, me entero. Siempre me entero.");
        return { t: q.textContent.trim(), corta, larga }; });
      ok(pie.t === "Los tokens son para la expendedora y las fichas de póker abren los juegos." && pie.corta.sobra >= 0 && (pie.larga.sobra >= 0 || pie.larga.baja),
        "bienvenida: el pie, corto, se ve entero en la tablet aun con Shibu de cuerpo entero (sobran " + pie.corta.sobra + " px con una frase corta y " + pie.larga.sobra + " px con la más larga)");
      await foto(p, "p8-bienvenida.png");
      await p.evaluate(() => document.getElementById("shibuOk").click()); await p.waitForTimeout(400);
      await p.evaluate(() => document.getElementById("btnShibu").click()); await p.waitForSelector("#perfilDlg[open]"); await p.waitForTimeout(600);
      const car = await p.evaluate(() => ({
        num: document.querySelector("#perfilLado .ce-num").textContent.replace(/\s+/g, " ").trim(),
        nv: document.querySelector("#perfilLado .ce-nv").textContent.trim(),
        ancho: document.querySelector("#perfilLado .ce-barra i").style.width,
        aria: document.querySelector("#perfilLado .carnet-estrellas").getAttribute("aria-label"),
        cab: (document.querySelector("#perfilBody .hub-cab p") || {}).textContent || "",
        chip: (document.querySelector("#btnShibu .pf-mis") || {}).textContent || "" }));
      ok(car.num === "186/450 XP" && car.nv === "Nv 2" && car.ancho === "41%" && /186 de 450 de experiencia para el nivel 3/.test(car.aria),
        "carnet: «Nv 2» y la barra de experiencia «186/450 XP» (41 %) hacia el nivel 3 («" + car.num + "»)");
      ok((await tarjetas(p, "#perfilBody")).length === 2 && /Llevas 0 de 2 misiones/.test(car.cab) && /★ 0\/2/.test(car.chip),
        "«Hoy» y el botón de Mi perfil cuentan la del día y la de la semana (0 de 2)");
      await foto(p, "p8-hoy.png");
      // La Carta del menú: elige su misión del día (ya no «la media»)
      const mapa = await p.evaluate(() => {
        SHIBU.est.comodines = Object.assign({}, SHIBU.est.comodines, { mapa: { compra: 9, slot: 2, actual: "Atiende 15 comandas en el turno", hecha: false,
          opciones: [{ id: 902, texto: "Vende 2 postres" }, { id: 903, texto: "Atiende 3 mesas para llevar" }] } });
        HUB.firma = ""; shibuHubPanel(false);
        const m = document.querySelector("#perfilBody .mapa-box"); return m ? m.textContent.replace(/\s+/g, " ").trim() : ""; });
      ok(/Carta del menú: elige tu misión del día/.test(mapa) && /La de hoy: Atiende 15 comandas/.test(mapa) && !/media/.test(mapa),
        "la Carta del menú dice «elige tu misión del día» («" + mapa.slice(0, 60) + "…»)");
      // Las celebraciones: la del día y la de la semana juntas; después, solo la del día
      const f1 = await fiesta(p, [Object.assign({}, DIA, { hecha: true, actual: 15 })], Object.assign({}, SEM, { hecha: true, actual: 30 }),
        [{ id: 991, nivel: 2, slot: 2, texto: DIA.texto, puntos: 3, comodin: 0, origen: null },
         { id: 992, nivel: 20, slot: 20, texto: SEM.texto, puntos: 10, comodin: 0, origen: null }]);
      ok(f1.tit === "¡Misiones cumplidas!" && /\+13 tokens/.test(f1.prem)
        && /\{Ingrediente poco común\|poco\}\[pack-chef\]\[fichas\]a tu mochila/.test(f1.prem) && f1.cards.length === 2 && /semana/.test(f1.cards[1])
        && /dia_completo/.test(f1.pose),
        "la del día y la de la semana juntas: «¡Misiones cumplidas!», +13 tokens, lo que va a la mochila y el Shibu grande («" + f1.prem + "»)");
      ok(await premioVisible(p), "la del día y la de la semana juntas: al salir el premio, la ventana baja hasta él y se ve entero en la tablet");
      await p.waitForTimeout(400);
      await foto(p, "p8-fiesta-semana.png");
      const DIA1 = Object.assign({}, DIA, { nivel: 1, slot: 1, texto: "Vende 3 postres", puntos: 2, hecha: true, actual: 3, meta: 3 });
      const f2 = await fiesta(p, [DIA1], Object.assign({}, SEM, { hecha: true, actual: 30 }),
        [{ id: 993, nivel: 1, slot: 1, texto: "Vende 3 postres", puntos: 2, comodin: 0, origen: null }]);
      ok(f2.tit === "¡Misión del día cumplida!" && /\+2 tokens/.test(f2.prem) && /\{Ingrediente común\|comun\}a tu mochila/.test(f2.prem) && /mision/.test(f2.pose),
        "solo la del día: «¡Misión del día cumplida!», +2 tokens y 1 ingrediente común («" + f2.prem + "»)");
      ok(await premioVisible(p), "solo la del día: el premio se ve entero en la tablet");
      await foto(p, "p8-fiesta-dia.png");
      const f3 = await fiesta(p, [DIA1], Object.assign({}, SEM, { hecha: true, actual: 30 }),
        [{ id: 994, nivel: 20, slot: 20, texto: SEM.texto, puntos: 10, comodin: 0, origen: null }]);
      ok(f3.tit === "¡Misión de la semana cumplida!" && /\+10 tokens/.test(f3.prem) && /\[pack-chef\]\[fichas\]a tu mochila/.test(f3.prem),
        "solo la de la semana: «¡Misión de la semana cumplida!» con su premio («" + f3.prem + "»)");
      ok(await premioVisible(p), "solo la de la semana: con el Shibu grande, el premio también se ve entero");
      ok(err.length === 0, "sin errores de JavaScript" + (err.length ? ": " + err.join(" | ") : ""));
      await ctx.close();
    }
    // ------------------------------------------------------------ Sin drops: solo los tokens
    {
      const { ctx, p, err } = await entra(b, base({ drops: { activo: false }, saludo_hoy: true }));
      await p.waitForTimeout(800);
      await p.evaluate(() => document.getElementById("btnShibu").click()); await p.waitForSelector("#perfilDlg[open]"); await p.waitForTimeout(600);
      const t = await tarjetas(p, "#perfilBody");
      ok(t.length === 2 && t[0].cab === "★★ Regular · [token]3" && t[1].cab === "📅 Misión de la semana · [token]10",
        "sin drops, las misiones dicen solo sus tokens («" + t.map((x) => x.cab).join(" | ") + "»)");
      ok(err.length === 0, "sin drops: sin errores de JavaScript" + (err.length ? ": " + err.join(" | ") : ""));
      await ctx.close();
    }
    // ------------------------------------------------------------ En el teléfono: todo cabe (sin desplazarse de lado)
    {
      const { ctx, p, err } = await entra(b, base({ saludo_hoy: true }), 390, 844);
      await p.waitForTimeout(800);
      await p.evaluate(() => document.getElementById("btnShibu").click()); await p.waitForSelector("#perfilDlg[open]"); await p.waitForTimeout(700);
      const cabe = await p.evaluate(() => {
        const panel = document.getElementById("perfilBody").getBoundingClientRect();
        const cards = [...document.querySelectorAll("#perfilBody .mis-card")];
        return { n: cards.length, dentro: cards.every((c) => { const r = c.getBoundingClientRect(); return r.left >= panel.left - 1 && r.right <= panel.right + 1; }),
                 lado: document.documentElement.scrollWidth <= window.innerWidth + 1 };
      });
      ok(cabe.n === 2 && cabe.dentro && cabe.lado, "en el teléfono, la misión del día y la de la semana caben enteras, sin desplazarse de lado");
      await foto(p, "p8-telefono.png");
      ok(err.length === 0, "teléfono: sin errores de JavaScript" + (err.length ? ": " + err.join(" | ") : ""));
      await ctx.close();
    }
  } catch (e) { fallos++; console.log("FALLÓ: " + (e && e.stack || e)); }
  finally { await b.close(); srv.close(); }
  console.log(fallos ? "\n" + fallos + " FALLARON" : "\nTODAS LAS PRUEBAS DE LA PARTE 8 EN LA TABLET PASARON");
  process.exit(fallos ? 1 : 0);
})();
