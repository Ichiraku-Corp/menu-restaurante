// Carta pública: logo, tasa del día y precios también en bolívares (y que sin tasa todo siga igual).
// Uso: node pruebas-navegador/recorrido-carta.js
"use strict";
// Espera sondeando con page.evaluate: page.waitForFunction necesita 'unsafe-eval' para sondear y la política
// de seguridad de la página no lo permite (en GitHub, con Playwright 1.47, fallaba).
async function esperar(pg, fn, arg, ms) {
  const fin = Date.now() + (ms || 5000);
  while (!(await pg.evaluate(fn, arg))) { if (Date.now() > fin) throw new Error("tiempo agotado esperando: " + String(fn).slice(0, 90)); await pg.waitForTimeout(100); }
}
const fs = require("fs"), path = require("path"), http = require("http"), { chromium } = require("playwright");
const { medirContraste } = require("./contraste");
const ROOT = path.join(__dirname, ".."); let fallos = 0;
const ROSA = "rgb(234, 91, 166)", ROSA_OSCURO = "rgb(200, 50, 127)";
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp" };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]));
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const m = JSON.parse(fs.readFileSync(path.join(ROOT, "data/menu.json"), "utf8"));
const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Caracas" });

(async () => {
  await new Promise((r) => srv.listen(8799, r));
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 400, height: 820 } });
  const p = await ctx.newPage();
  const err = []; p.on("pageerror", (e) => err.push(e.message)); p.on("dialog", (d) => d.accept());
  await p.route("**/config.js", (r) => r.fulfill({ contentType: "application/javascript", body:
    'window.MENU_CONFIG={SUPABASE_URL:"https://krjryvtnzgwwhanmbdrn.supabase.co",SUPABASE_ANON_KEY:"anon",RESTAURANT_NAME:"Ichiraku Ramen",TAGLINE:"Ramen",PRICE_PREFIX:"Ref",CURRENCY:"USD",LOCALE:"es-VE",SERVICE_PERCENT:10,ORDER_ACTIONS:false};' }));
  // Misma dirección que la carta real, interceptada: nunca sale a internet.
  let tasa = { rate: 100, date: hoy }, promos = [];
  await p.route("https://krjryvtnzgwwhanmbdrn.supabase.co/**", (r) => {
    const u = r.request().url();
    if (u.includes("/rpc/menu_tasa")) return tasa ? r.fulfill({ contentType: "application/json", body: JSON.stringify(tasa) }) : r.fulfill({ status: 404, body: "" });
    if (u.includes("/rpc/menu_promos")) return r.fulfill({ contentType: "application/json", body: JSON.stringify(promos) });
    return r.fulfill({ contentType: "application/json", body: JSON.stringify(u.includes("/categories") ? m.categories : m.dishes) });
  });

  // Otro teléfono con la misma carta falsa (cada uno con su almacenamiento): para las pruebas de la auditoría del 30/11
  const URL = "http://localhost:8799/index.html";
  const otraCarta = async (w, h, op) => {
    const c = await b.newContext(Object.assign({ viewport: { width: w || 400, height: h || 820 } }, op || {}));
    const q = await c.newPage(); q.on("pageerror", (e) => err.push(e.message)); q.on("dialog", (d) => d.accept());
    await q.route("**/config.js", (r) => r.fulfill({ contentType: "application/javascript", body:
      'window.MENU_CONFIG={SUPABASE_URL:"https://krjryvtnzgwwhanmbdrn.supabase.co",SUPABASE_ANON_KEY:"anon",RESTAURANT_NAME:"Ichiraku Ramen",TAGLINE:"Ramen",PRICE_PREFIX:"Ref",CURRENCY:"USD",LOCALE:"es-VE",SERVICE_PERCENT:10,ORDER_ACTIONS:false};' }));
    await q.route("https://krjryvtnzgwwhanmbdrn.supabase.co/**", (r) => {
      const u = r.request().url();
      if (q.__sinRed) return r.abort("internetdisconnected");
      if (u.includes("/rpc/menu_tasa")) return r.fulfill({ contentType: "application/json", body: JSON.stringify({ rate: 100, date: hoy }) });
      if (u.includes("/rpc/menu_promos")) return r.fulfill({ contentType: "application/json", body: "[]" });
      return r.fulfill({ contentType: "application/json", body: JSON.stringify(u.includes("/categories") ? m.categories : m.dishes) });
    });
    return q;
  };

  await p.goto("http://localhost:8799/index.html"); await p.waitForSelector("#menu article");
  ok(await p.evaluate(() => { const i = document.querySelector("header .brandlogo"); return i && i.complete && i.naturalWidth > 0; }), "se ve el logo del gato arriba");
  ok((await p.textContent("#name")) === "Ichiraku Ramen", "con el nombre del restaurante");
  ok((await p.textContent("#tasa")) === "Tasa euro BCV de hoy: Bs 100,00 por 1 €", "muestra la tasa del día (" + (await p.textContent("#tasa")) + ")");
  const gyo = p.locator("article", { hasText: "Gyozas" }).first();
  ok(JSON.stringify(await gyo.locator(".pbs").allTextContents()) === '["Bs 500"]', "Gyozas (Ref 5) también dice Bs 500 al lado del precio");
  const pollo = p.locator("article", { hasText: "Pollo Kobayashi" }).first();
  // Cada precio en su esfera: el tamaño como etiqueta, «REF» pequeño, el número grande y debajo su equivalente en Bs
  const esferas = await pollo.locator(".prow").evaluateAll((rs) => rs.map((r) => ["b", "i", "em", ".pbs"].map((q) => r.querySelector(q).textContent).join(" ")));
  ok(JSON.stringify(esferas) === '["Peq REF 8 Bs 800","Gr REF 15 Bs 1.500"]', "los platos con tamaños dicen el precio de cada uno en su esfera y en Bs (" + esferas.join(" | ") + ")");
  ok(await p.evaluate(() => { const s = [...document.querySelectorAll("#menu section")], m = (t) => s.find((x) => x.querySelector("h2").textContent.startsWith(t)).dataset.maid;
    return m("Ramen") === "miso" && m("Bebidas") === "dango" && m("Postres") === "dango" && m("Entradas") === "imo" && m("Sushi") === "imo"; }),
    "cada categoría lleva el color de su maid: Ramen = Miso, Bebidas y Postres = Dango, Entradas y Sushi = Imo");
  ok(await p.evaluate(() => [...document.querySelectorAll("#menu .dish .photo")].every((i) => i.parentElement.classList.contains("plate"))), "cada foto va en su platito");

  // El total del pedido también en bolívares (Ref 5 + 10 % de servicio = Ref 5,50 = Bs 550)
  await p.click('.dish[data-id="4"] .add');
  await p.click("#orderbar"); await p.waitForSelector("#orderSheet[open]");
  ok(/Bs 550$/.test(await p.textContent("#osTotal")), "el total del pedido también sale en Bs (" + (await p.textContent("#osTotal")) + ")");
  // D3 (2/12): el «−» sobre la última unidad pregunta antes de quitar el plato; «Dejarlo» lo deja y «Quitar» lo quita
  await p.click('#osLines [data-dec="0"]');
  ok(/¿Quitar Gyozas de tu pedido\?/.test(await p.textContent("#osLines")) && await p.isVisible('#osLines [data-quitar="0"]') && await p.isVisible('#osLines [data-dejar="0"]'),
    "D3: el «−» sobre la última unidad pregunta «¿Quitar Gyozas de tu pedido?» con «Quitar» y «Dejarlo»");
  await p.click('#osLines [data-dejar="0"]');
  ok((await p.textContent("#osLines .stepper span")) === "1" && /Bs 550$/.test(await p.textContent("#osTotal")), "D3: con «Dejarlo» el plato sigue en el pedido");
  await p.click('#osLines [data-dec="0"]'); await p.click('#osLines [data-quitar="0"]'); await p.waitForTimeout(300);
  ok(!(await p.isVisible("#orderSheet[open]")) && !(await p.isVisible('.dish[data-id="4"] .qty-badge')), "D3: con «Quitar» se quita el plato y, sin platos, «Mi pedido» se cierra");
  await p.click('.dish[data-id="4"] .add');   // vuelve al pedido para lo que sigue
  await p.keyboard.press("Escape");

  // Al volver otro día con la misma carta, se actualiza la tasa (no se queda la guardada en el teléfono)
  tasa = { rate: 120, date: hoy };
  await p.reload(); await esperar(p, () => /120,00/.test(document.getElementById("tasa").textContent)).catch(() => {});
  ok((await p.textContent("#tasa")).includes("Bs 120,00") && /Bs 600/.test(await gyo.textContent()), "si cambia la tasa, la carta guardada en el teléfono se actualiza");

  // Fin de semana: la tasa del viernes sigue valiendo («vigente»). Si es más vieja, dice de qué día es.
  const antes = (n) => new Date(Date.parse(hoy) - n * 864e5).toISOString().slice(0, 10);
  tasa = { rate: 120, date: antes(2) };
  await p.reload(); await esperar(p, () => /vigente/.test(document.getElementById("tasa").textContent)).catch(() => {});
  ok((await p.textContent("#tasa")) === "Tasa euro BCV vigente: Bs 120,00 por 1 €", "en fin de semana dice «vigente» con la tasa del viernes");
  tasa = { rate: 120, date: antes(6) };
  const dm = antes(6).slice(8, 10) + "/" + antes(6).slice(5, 7);
  await p.reload(); await esperar(p, (x) => document.getElementById("tasa").textContent.includes("del " + x), dm).catch(() => {});
  ok((await p.textContent("#tasa")).startsWith("Tasa euro BCV del " + dm), "si la tasa es vieja, dice de qué día es (" + (await p.textContent("#tasa")) + ")");

  // Promoción de hoy: banner arriba, precio tachado con el nuevo (y su Bs) y el total del pedido con la promo
  promos = [{ id: 1, name: "Happy hour", percent: 20, start: "00:00", end: "23:59", dish_ids: [], category_ids: [1], ahora: true },
            { id: 2, name: "Noche", percent: 10, start: "00:00", end: "23:58", dish_ids: [], category_ids: [], ahora: true }];
  await p.reload(); await esperar(p, () => !document.getElementById("promoBar").hidden).catch(() => {});
  const barra = await p.textContent("#promoBar");
  ok(/Happy hour: 20 % menos en Entradas · todo el día[\s\S]*¡Ahora!/.test(barra), "arriba anuncia la promoción de hoy y que vale ahora (todo el día)");
  if (new Date(Date.now() - 4 * 3600e3).toISOString().slice(11, 16) < "23:58") ok(/Noche: 10 % menos en platos seleccionados · hoy de 12:00 a\. m\. a 11:58 p\. m\./.test(barra), "con horario, dice de qué hora a qué hora");
  const gyoP = p.locator("article", { hasText: "Gyozas" }).first();
  ok(/Happy hour -20 %/.test(await gyoP.textContent()) && (await gyoP.locator(".price s").textContent()) === "5" && (await gyoP.locator(".price em").textContent()) === "4" &&
     (await gyoP.locator(".pbs").textContent()) === "Bs 480", "el plato muestra la promo, el precio normal tachado, el nuevo y su Bs");
  await p.click("#orderbar"); await p.waitForSelector("#orderSheet[open]");
  ok(/Ref 4\.4 · Bs 528$/.test(await p.textContent("#osTotal")), "el total del pedido sale con la promoción (" + (await p.textContent("#osTotal")) + ")");
  await p.keyboard.press("Escape");
  promos = [];

  // Sin tasa (servidor sin la función o sin internet para eso): la carta sale igual, solo en Ref
  tasa = null;
  await p.reload(); await esperar(p, () => document.getElementById("tasa").hidden).catch(() => {});
  ok(await p.isHidden("#tasa") && !(await p.locator(".pbs").count()), "sin tasa no muestra bolívares");
  ok((await gyo.locator(".price i").textContent()) === "REF" && (await gyo.locator(".price em").textContent()) === "5", "y la carta se ve igual en Ref");
  const dibujos = await p.$$eval("main section > h2", (l) => l.map((h) => { const i = h.querySelector("img.dibujo"); return h.firstChild.textContent.trim() + ":" + (i && i.complete && i.naturalWidth > 0 ? i.getAttribute("src").split("/").pop() : "-"); }));
  ok(dibujos.length > 0 && dibujos.every((t) => !/:-$/.test(t)) && dibujos.some((t) => /^Entradas:gyoza\.svg$/.test(t)), "cada sección trae su dibujo (" + dibujos.join(", ") + ")");
  const bien = await p.evaluate(() => { const b = document.querySelector(".bienvenida"); if (!b) return null;
    const cargada = (i) => i.complete && i.naturalWidth > 0;
    return { imgs: [...b.querySelectorAll(".intro > img")].filter(cargada).length, cerca: [...b.querySelectorAll(".perfil .cerca")].filter(cargada).length,
      logo: [...b.querySelectorAll(".sello img")].filter(cargada).length,
      kanji: [...b.querySelectorAll(".nombres small[lang=ja]")].map((x) => x.textContent).join(" "),
      links: [...b.querySelectorAll(".nombres a")].map((a) => a.firstChild.textContent.trim() + ">" + (document.querySelector(a.getAttribute("href") + " > h2") || { firstChild: { textContent: "?" } }).firstChild.textContent.trim()) }; });
  ok(bien && bien.imgs === 3 && bien.cerca === 3 && bien.logo === 1 && bien.links.join(",") === "Miso>Ramen,Dango>Postres,Imo>Entradas" && bien.kanji === "味噌 団子 芋",
    "la bienvenida trae a las tres maids (juntas, con el logo, y de cerca), su kanji, y cada una lleva a su parte (" + (bien ? bien.links.join(", ") : "no está") + ")");
  // Presentación de las maids (25/11): las tres con el logo y después cada una con su ficha; vuelta de 15 s
  const est = () => p.evaluate(() => { const b = document.querySelector(".bienvenida");
    return { actual: b.getAttribute("data-actual"), quieta: b.classList.contains("quieta"), pausa: b.querySelector(".pausa").getAttribute("aria-pressed"),
      on: [...b.querySelectorAll(".escena.on")].map((e) => e.getAttribute("data-maid") || "intro").join(","),
      visibles: [...b.querySelectorAll(".escena:not([aria-hidden])")].map((e) => e.getAttribute("data-maid") || "intro").join(",") }; });
  const fichas = await p.$$eval(".bienvenida .perfil", (l) => l.map((e) => e.getAttribute("data-maid") + ": " + e.querySelector(".ficha").textContent));
  ok(fichas.length === 3 && /Maid atleta.*19 años.*1,62 m.*Maid capitana.*La número 1 de su clase.*Le gusta el ajedrez/.test(fichas[0]) && /Maid cantante.*18 años.*1,75 m.*Comer es su pasión/.test(fichas[1])
     && /Maid streamer.*19 años.*1,61 m.*PlayStation 1.*Ama el café.*Odia el calor/.test(fichas[2]), "cada maid tiene su ficha: rol, edad, estatura y sus tres datos");
  await p.evaluate(() => window.scrollTo(0, 0));
  const press = await p.evaluate(() => { const x = document.querySelector(".bienvenida .press"); return x && x.textContent + "|" + getComputedStyle(x).textTransform + "|" + x.getAttribute("aria-hidden"); });
  ok(press === "Ichiraku Ramen|uppercase|true", "en la intro, «ICHIRAKU RAMEN» en blanco parpadea como un PRESS START (los lectores de pantalla leen el logo una sola vez)");
  let e0 = await est();
  ok(e0.actual === "intro" && e0.on === "intro" && e0.visibles === "intro" && e0.pausa === "false", "empieza con las tres y el logo; las fichas quedan ocultas para los lectores de pantalla");
  // Sin tirones (25/11): las escenas de atrás quedan pintadas y en su capa (no se pintan de golpe al entrar cada maid)
  ok(await p.evaluate(() => [...document.querySelectorAll(".bienvenida .escena:not(.on)")].every((x) => { const c = getComputedStyle(x);
      return c.visibility === "visible" && c.zIndex === "0" && /transform/.test(c.willChange); })
    && /transform/.test(getComputedStyle(document.querySelector('.bienvenida .perfil[data-maid="miso"] .cerca')).willChange)),
    "las escenas de atrás quedan pintadas y listas en su capa: al cambiar de maid no se traba");
  await esperar(p, () => document.querySelector(".bienvenida").getAttribute("data-actual") === "miso", null, 7000);
  e0 = await est();
  ok(e0.actual === "miso" && e0.on === "miso" && e0.visibles === "miso", "a los 4 segundos entra Miso con su ficha");
  // La sombra del nombre no se pierde cuando termina de entrar (25/11: con text-shadow el borde la tapaba al segundo y medio)
  await esperar(p, () => document.querySelector('.perfil[data-maid="miso"] .nom').getAnimations().every((a) => a.playState === "finished"), null, 3000);
  const sombra = await p.evaluate(() => { const s = getComputedStyle(document.querySelector('.perfil[data-maid="miso"] .nom')); return s.filter + "|" + s.textShadow; });
  ok(/^drop-shadow\(.*3px 4px 0px\)\|none$/.test(sombra), "el nombre de la maid conserva su sombra cuando termina de entrar (" + sombra + ")");
  await p.click(".bienvenida .pausa");
  e0 = await est();
  ok(e0.quieta && e0.pausa === "true" && /Seguir/.test(await p.getAttribute(".bienvenida .pausa", "aria-label")), "el botón de pausa la detiene (y dice que ahora sirve para seguir)");
  await p.waitForTimeout(4600);
  ok((await est()).actual === "miso", "detenida, no cambia de maid");
  await p.click(".bienvenida .pausa");
  await esperar(p, () => document.querySelector(".bienvenida").getAttribute("data-actual") === "dango", null, 7000);
  ok((await est()).pausa === "false", "al seguir, pasa a Dango");
  // En su ficha, cada maid le dice al cliente una de sus frases aprobadas (29 y 30/11). El globo no tapa nada de la ficha.
  await esperar(p, () => document.querySelector('.perfil[data-maid="dango"] .burbuja').getAnimations().every((a) => a.playState === "finished"), null, 4000);
  const DICE = { miso: ["¡Okaerinasai! Hoy el caldo está en su punto. Lo revisé yo.", "¿Primera vez aquí? Empieza por un ramen. Confía en mí.", "Tu ramen ya viene. En esta cocina nadie se queda atrás."],
    dango: ["¡Okaerinasaiii! ¿Ya viste los postres? ¡Son mis favoritos!", "¿Un postre para cerrar? ¡Prometo que vale la pena!"], imo: ["Okaerinasai. Elige con calma… pero no tanta: el sushi no espera."] };
  const globos = await p.evaluate(() => [...document.querySelectorAll(".bienvenida .perfil")].map((e) => {
    const g = e.querySelector(".burbuja"); if (!g) return { k: e.getAttribute("data-maid"), texto: null };
    const r = g.getBoundingClientRect(), rg = document.createRange(), f = document.querySelector(".bienvenida .fondo").getBoundingClientRect();
    const tapa = [...e.querySelectorAll(".ficha .rol, .ficha .nom, .ficha .kj, .ficha .stats li, .ficha .datos li")].filter((x) => { rg.selectNodeContents(x);
      return [...rg.getClientRects()].some((q) => q.width && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top); }).map((x) => x.textContent);
    return { k: e.getAttribute("data-maid"), texto: g.textContent, tapa: tapa.join(" | "), dentro: r.left >= f.left && r.right <= f.right && r.top >= f.top && r.bottom <= f.bottom,
      se: !e.classList.contains("on") || getComputedStyle(g).opacity === "1" };
  }));
  ok(globos.length === 3 && globos.every((x) => DICE[x.k] && DICE[x.k].indexOf(x.texto) >= 0 && x.tapa === "" && x.dentro && x.se),
    "en su ficha, cada maid le dice al cliente una de sus frases sin tapar sus datos (" + globos.map((x) => x.k + ": " + x.texto + (x.tapa ? " [tapa " + x.tapa + "]" : "")).join(" · ") + ")");
  await p.fill("#q", "gyoza");
  await esperar(p, () => document.querySelector(".bienvenida").hidden, null, 3000);
  ok((await est()).quieta, "al buscar, la bienvenida se aparta y se detiene");
  await p.fill("#q", "");
  await esperar(p, () => !document.querySelector(".bienvenida").hidden, null, 3000);
  await p.evaluate(() => window.scrollTo(0, 0));
  await esperar(p, () => !document.querySelector(".bienvenida").classList.contains("quieta"), null, 3000).catch(() => {});
  ok(!(await est()).quieta, "al borrar la búsqueda y volver arriba, la presentación sigue");
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await esperar(p, () => document.querySelector(".bienvenida").classList.contains("quieta"), null, 3000).catch(() => {});
  ok((await est()).quieta, "si se baja por la carta y no se ve, se detiene (no gasta batería)");

  // ---------------------------------------------------------------- Auditoría de diseño del 30/11
  // D1: la letra chica rosada y las pastillas chicas con letra blanca van en el rosa oscuro de la tablet (#C8327F, 5:1);
  // los botones grandes («Añadir», «Ver mi pedido») siguen en el rosa de marca, con letra de 19 px. Nada rosado queda bajo el contraste.
  promos = [{ id: 1, name: "Happy hour", percent: 20, start: "00:00", end: "23:59", dish_ids: [], category_ids: [1], ahora: true }];
  await p.reload(); await p.waitForSelector("#menu article"); await esperar(p, () => !document.getElementById("promoBar").hidden);
  await p.click('.dish[data-id="4"] .add');   // Gyozas: sale su «×1» y la barra del pedido
  let rosa = await p.evaluate(medirContraste, { rosa: true });
  ok(!rosa.length, "D1: en la carta ningún texto rosado queda bajo el contraste (promo, «¡Ahora!», japonés, «×1», «Ver mi pedido»)" + (rosa.length ? ": " + rosa.join(" · ") : ""));
  await p.click('.dish[data-id="1"] .add'); await p.waitForSelector("#dishSheet[open]");
  rosa = await p.evaluate(medirContraste, { rosa: true });
  ok(!rosa.length, "D1: en la ficha tampoco («TAMAÑO», «NOTA (OPCIONAL)», «Añadir»)" + (rosa.length ? ": " + rosa.join(" · ") : ""));
  const tonos = await p.evaluate(() => { const c = (s, k) => getComputedStyle(document.querySelector(s))[k];
    return { jp: c(".dish .jp", "color"), h4: c("#dsBody h4", "color"), ahora: c(".promobar .now", "backgroundColor"), promo: c(".chip.promo", "backgroundColor"),
      x1: c(".qty-badge", "backgroundColor"), anadir: c("#dsAdd", "backgroundColor") + " " + c("#dsAdd", "fontSize"), barra: c("#orderbar", "backgroundColor") + " " + c("#orderbar", "fontSize") }; });
  ok([tonos.jp, tonos.h4, tonos.ahora, tonos.promo, tonos.x1].every((x) => x === ROSA_OSCURO), "D1: japonés, «TAMAÑO», «¡Ahora!», la promo del plato y «×1» en rosa oscuro (" + JSON.stringify(tonos) + ")");
  ok(tonos.anadir === ROSA + " 19px" && tonos.barra === ROSA + " 19px", "D1: «Añadir» y «Ver mi pedido» siguen en el rosa de marca, con letra de 19 px");
  await p.keyboard.press("Escape");
  promos = [];

  // D2: «Mi pedido» guarda la hora del último cambio y se descarta solo a las 6 horas: quien vuelve otro día (o escanea
  // el QR de otra mesa) no encuentra el pedido de la visita anterior
  {
    const q = await otraCarta();
    await q.clock.install();
    await q.goto(URL); await q.waitForSelector("#menu article");
    const barra = () => q.evaluate(() => document.body.classList.contains("has-order") ? "pedido de " + document.getElementById("obCount").textContent : "sin pedido");
    await q.click('.dish[data-id="4"] .add');
    await q.clock.fastForward("05:00:00"); await q.reload(); await q.waitForSelector("#menu article");
    ok((await barra()) === "pedido de 1", "D2: a las 5 horas el pedido sigue ahí (" + (await barra()) + ")");
    await q.click('.dish[data-id="4"] .add');
    await q.clock.fastForward("05:50:00"); await q.reload(); await q.waitForSelector("#menu article");
    ok((await barra()) === "pedido de 2", "D2: cada cambio vuelve a contar las 6 horas (" + (await barra()) + ")");
    await q.clock.fastForward("00:20:00"); await q.reload(); await q.waitForSelector("#menu article");
    ok((await barra()) === "sin pedido", "D2: pasadas 6 horas desde el último cambio, la carta abre sin el pedido anterior (" + (await barra()) + ")");
    // La carta quedó abierta en el teléfono (en segundo plano): al volver a verla también se vacía
    await q.click('.dish[data-id="4"] .add');
    await q.clock.fastForward("06:05:00");
    await q.evaluate(() => { window.dispatchEvent(new Event("pageshow")); document.dispatchEvent(new Event("visibilitychange")); });
    ok((await barra()) === "sin pedido" && !(await q.evaluate(() => document.querySelector(".qty-badge"))), "D2: con la carta abierta en el teléfono, al volver a verla después de 6 horas el pedido se vacía");
    // El pedido que guardó la versión anterior de la carta no tiene hora: no se sabe de cuándo es y no se muestra
    await q.evaluate(() => localStorage.setItem("menu-order-v1", JSON.stringify([{ id: 10, v: "", o: "", n: "", q: 1 }, { id: 31, v: "", o: "Taro", n: "", q: 2 }])));
    await q.reload(); await q.waitForSelector("#menu article");
    ok((await barra()) === "sin pedido" && await q.evaluate(() => localStorage.getItem("menu-order-v1")) === null, "D2: el pedido viejo, guardado sin hora por la versión anterior, no aparece");
    await q.context().close();
  }

  // D3: en el teléfono, lo que se toca mide 44 px: las secciones, la pausa de la presentación, la × de las hojas, los − y +
  // de «Mi pedido» (44×44) y «Vaciar pedido». Al tocar una sección, su título queda a la vista debajo de la barra.
  {
    const q = await otraCarta(360, 740, { hasTouch: true });
    await q.goto(URL); await q.waitForSelector("#menu article");
    const med = (sel) => q.$$eval(sel, (l) => l.map((x) => { const r = x.getBoundingClientRect(); return Math.round(r.width) + "×" + Math.round(r.height); }));
    const alto = (l) => l.every((x) => Number(x.split("×")[1]) >= 44), cuadrado = (l) => l.every((x) => x.split("×").every((n) => Number(n) >= 44));
    const pills = await med("nav a"), pausa = await med(".bienvenida .pausa");
    ok(pills.length > 3 && alto(pills), "D3: las pastillas de secciones miden 44 px de alto (" + [...new Set(pills.map((x) => x.split("×")[1]))].join(", ") + ")");
    ok(cuadrado(pausa), "D3: la pausa de la presentación mide 44×44 (" + pausa + ")");
    await q.click('nav a:text-is("Postres")');
    for (let y = -1, k = 0; k < 30; k++) { await q.waitForTimeout(250); const y2 = await q.evaluate(() => scrollY); if (y2 === y) break; y = y2; }   // espera a que termine de bajar
    const titulo = await q.evaluate(() => { const n = document.querySelector("nav").getBoundingClientRect().bottom, h = [...document.querySelectorAll("main section > h2")].find((x) => x.textContent.startsWith("Postres")).getBoundingClientRect();
      return Math.round(h.top - n); });
    ok(titulo >= 4 && titulo <= 30, "D3: al tocar «Postres», su título queda a la vista justo debajo de la barra (" + titulo + " px)");
    await q.evaluate(() => window.scrollTo(0, 0));
    await q.evaluate(() => document.querySelector('.dish[data-id="1"] .add').click()); await q.waitForSelector("#dishSheet[open]");
    const xFicha = await med("#dishSheet .close");
    await q.click("#dsAdd"); await q.evaluate(() => document.querySelector('.dish[data-id="4"] .add').click());
    await q.click("#orderbar"); await q.waitForSelector("#orderSheet[open]");
    const xPedido = await med("#orderSheet .close"), pasos = await med("#osLines .stepper button"), vaciar = await med("#osClear");
    ok(cuadrado(xFicha) && cuadrado(xPedido), "D3: la × de la ficha y de «Mi pedido» mide 44×44 (" + xFicha + " · " + xPedido + ")");
    ok(pasos.length === 4 && cuadrado(pasos), "D3: los − y + de «Mi pedido» miden 44×44 (" + pasos.join(" ") + ")");
    ok(alto(vaciar), "D3: «Vaciar pedido» mide 44 px de alto (" + vaciar + ")");
    await q.context().close();
  }

  // D7: en teléfonos de menos de 390 px, Peq y Gr van en una sola fila y el «+» pasa debajo de los precios; desde 390 px,
  // la carta sigue igual (el «+» al lado)
  for (const w of [360, 375, 390]) {
    const q = await otraCarta(w, 740);
    await q.goto(URL); await q.waitForSelector("#menu article");
    const r = await q.evaluate(() => [...document.querySelectorAll(".dish")].filter((d) => d.querySelectorAll(".price").length > 1).map((d) => {
      const pr = [...d.querySelectorAll(".prices > *")].map((x) => x.getBoundingClientRect()), add = d.querySelector(".add").getBoundingClientRect();
      const fondo = Math.max(...pr.map((x) => x.bottom)), der = Math.max(...pr.map((x) => x.right));
      return (Math.abs(pr[0].top - pr[1].top) < 2 ? "fila" : "apilados") + "/" + (add.top >= fondo - 1 ? "debajo" : add.left >= der ? "al lado" : "encima");
    }).concat(document.documentElement.scrollWidth > innerWidth ? ["se sale de la pantalla"] : []));
    const quiere = w < 390 ? "fila/debajo" : "fila/al lado";
    ok(r.length === 11 && r.every((x) => x === quiere), "D7: a " + w + " px los 11 platos con tamaño muestran Peq y Gr en una fila, con el «+» " + quiere.split("/")[1] + " (" + [...new Set(r)].join(", ") + ")");
    await q.context().close();
  }

  // D10: en «Mi pedido», el texto de arriba le deja su lugar a la ×, y el monto de cada línea tiene un ancho fijo alineado a
  // la derecha: los − y + quedan en columna aunque los montos tengan distinto largo («Ref 8», «Ref 1.5», «Ref 7.5», «Ref 25»)
  for (const [w, h] of [[360, 740], [390, 844]]) {
    const q = await otraCarta(w, h);
    await q.addInitScript(() => localStorage.setItem("menu-order-v2", JSON.stringify({ hora: Date.now(), lineas: [{ id: 1, v: "Peq", o: "", n: "", q: 1 },
      { id: 28, v: "", o: "", n: "", q: 1 }, { id: 24, v: "", o: "", n: "", q: 3 }, { id: 10, v: "", o: "", n: "", q: 1 }] })));
    await q.goto(URL); await q.waitForSelector("#menu article");
    await q.click("#orderbar"); await q.waitForSelector("#orderSheet[open]"); await q.waitForTimeout(400);
    const r = await q.evaluate(() => {
      const x = document.querySelector("#orderSheet .close").getBoundingClientRect(), rg = document.createRange();
      const tapa = [...document.querySelectorAll("#orderSheet h2, #orderSheet .body > .fine")].filter((e) => { rg.selectNodeContents(e);
        return [...rg.getClientRects()].some((q) => q.width && q.left < x.right && q.right > x.left && q.top < x.bottom && q.bottom > x.top); }).map((e) => e.textContent);
      const pasos = [...document.querySelectorAll("#osLines .stepper")].map((s) => Math.round(s.getBoundingClientRect().left));
      const montos = [...document.querySelectorAll("#osLines .amt")].map((a) => { rg.selectNodeContents(a); const t = rg.getBoundingClientRect(), c = a.getBoundingClientRect();
        return { txt: a.textContent, der: Math.round(t.right), caja: Math.round(c.right) }; });
      return { tapa, pasos, montos };
    });
    ok(!r.tapa.length, "D10: a " + w + " px la × no tapa el título ni «Revisa tu pedido…»" + (r.tapa.length ? " (tapa: " + r.tapa.join(" | ") + ")" : ""));
    ok(r.pasos.length === 4 && Math.max(...r.pasos) - Math.min(...r.pasos) <= 1, "D10: a " + w + " px los − y + quedan en columna (" + r.pasos.join(", ") + ")");
    ok(r.montos.length === 4 && r.montos.every((m) => Math.abs(m.der - m.caja) <= 1 && m.der === r.montos[0].der), "D10: a " + w + " px los montos van alineados a la derecha (" + r.montos.map((m) => m.txt + "→" + m.der).join(", ") + ")");
    await q.context().close();
  }

  // D9: sin la carta guardada y sin conexión, la carta ofrece «Intentar de nuevo», lo intenta sola cuando vuelve la señal y,
  // mientras tanto, esconde el buscador (no hay nada que buscar)
  {
    const q = await otraCarta(360, 740);
    const estado = () => q.evaluate(() => { const b = document.querySelector("#menu button");
      return { aviso: /No se pudo cargar el menú/.test(document.getElementById("menu").textContent), boton: b ? b.textContent : "", buscador: !!document.getElementById("q").offsetParent,
        platos: document.querySelectorAll("#menu article").length, secciones: document.querySelectorAll("nav a").length }; });
    const hasta = async (fn) => { for (let i = 0; i < 50; i++) { const e = await estado(); if (fn(e)) return e; await q.waitForTimeout(100); } return estado(); };
    q.__sinRed = true;
    await q.goto(URL);
    let e = await hasta((x) => x.aviso);
    ok(e.aviso && e.boton === "Intentar de nuevo" && !e.buscador, "D9: sin conexión lo dice, ofrece «Intentar de nuevo» y esconde el buscador (" + JSON.stringify(e) + ")");
    const reintentar = () => q.evaluate(() => { const b = document.querySelector("#menu button"); if (b) b.click(); return !!b; });
    await reintentar(); e = await hasta((x) => x.aviso && x.boton);
    ok(e.aviso && e.boton === "Intentar de nuevo" && !e.buscador, "D9: si sigue sin señal, «Intentar de nuevo» vuelve a avisar");
    q.__sinRed = false;
    await reintentar(); e = await hasta((x) => x.platos > 0);
    ok(e.platos > 30 && e.secciones > 3 && e.buscador && !e.aviso, "D9: con señal, «Intentar de nuevo» carga la carta con su buscador y sus secciones (" + e.platos + " platos)");
    await q.context().close();
    // Lo intenta sola cuando vuelve la señal (el teléfono avisa que hay conexión otra vez)
    const r = await otraCarta(360, 740);
    r.__sinRed = true;
    await r.goto(URL);
    const aviso = async () => { for (let i = 0; i < 50; i++) { if (await r.evaluate(() => /No se pudo cargar/.test(document.getElementById("menu").textContent))) return true; await r.waitForTimeout(100); } return false; };
    await aviso();
    r.__sinRed = false;
    await r.context().setOffline(true); await r.context().setOffline(false);
    let ya = false; for (let i = 0; i < 50 && !ya; i++) { ya = await r.evaluate(() => document.querySelectorAll("#menu article").length > 0 && !!document.getElementById("q").offsetParent); if (!ya) await r.waitForTimeout(100); }
    ok(ya, "D9: cuando vuelve la señal, la carta se carga sola (con el buscador)");
    await r.context().close();
  }

  ok(err.length === 0, "sin errores de JavaScript" + (err.length ? ": " + err.join(" | ") : ""));
  await b.close(); srv.close();
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE LA CARTA PASARON");
})();
