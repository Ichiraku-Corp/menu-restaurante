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
const ROOT = path.join(__dirname, ".."); let fallos = 0;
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

  await p.goto("http://localhost:8799/index.html"); await p.waitForSelector("#menu article");
  ok(await p.evaluate(() => { const i = document.querySelector("header .brandlogo"); return i && i.complete && i.naturalWidth > 0; }), "se ve el logo del gato arriba");
  ok((await p.textContent("#name")) === "Ichiraku Ramen", "con el nombre del restaurante");
  ok((await p.textContent("#tasa")) === "Tasa euro BCV de hoy: Bs 100,00 por 1 €", "muestra la tasa del día (" + (await p.textContent("#tasa")) + ")");
  const gyo = p.locator("article", { hasText: "Gyozas" }).first();
  ok(JSON.stringify(await gyo.locator(".pbs").allTextContents()) === '["Bs 500,00"]', "Gyozas (Ref 5) también dice Bs 500,00 al lado del precio (formato venezolano)");
  const pollo = p.locator("article", { hasText: "Pollo Kobayashi" }).first();
  // Cada precio en su esfera: el tamaño como etiqueta, «REF» pequeño, el número grande y debajo su equivalente en Bs
  const esferas = await pollo.locator(".prow").evaluateAll((rs) => rs.map((r) => ["b", "i", "em", ".pbs"].map((q) => r.querySelector(q).textContent).join(" ")));
  ok(JSON.stringify(esferas) === '["Peq REF 8,00 Bs 800,00","Gr REF 15,00 Bs 1.500,00"]', "los platos con tamaños dicen el precio de cada uno en su esfera y en Bs, con coma decimal y punto de miles (" + esferas.join(" | ") + ")");
  ok(await p.evaluate(() => { const s = [...document.querySelectorAll("#menu section")], m = (t) => s.find((x) => x.querySelector("h2").textContent.startsWith(t)).dataset.maid;
    return m("Ramen") === "miso" && m("Bebidas") === "dango" && m("Postres") === "dango" && m("Entradas") === "imo" && m("Sushi") === "imo"; }),
    "cada categoría lleva el color de su maid: Ramen = Miso, Bebidas y Postres = Dango, Entradas y Sushi = Imo");
  ok(await p.evaluate(() => [...document.querySelectorAll("#menu .dish .photo")].every((i) => i.parentElement.classList.contains("plate"))), "cada foto va en su platito");

  // El total del pedido también en bolívares (Ref 5 + 10 % de servicio = Ref 5,50 = Bs 550,00)
  await p.evaluate(() => localStorage.setItem("menu-order-v1", JSON.stringify([{ id: 4, v: "", o: "", n: "", q: 1 }])));
  await p.reload(); await p.waitForSelector("#menu article");
  ok((await p.textContent("#obTotal")) === "Ref 5,50", "la barra del pedido dice Ref 5,50 (" + (await p.textContent("#obTotal")) + ")");
  await p.click("#orderbar"); await p.waitForSelector("#orderSheet[open]");
  ok((await p.textContent("#osTotal")) === "Ref 5,50 · Bs 550,00", "el total del pedido también sale en Bs, en el mismo formato (" + (await p.textContent("#osTotal")) + ")");
  // El final de «Mi pedido»: «Mostrar a la maid» abre la vista grande; «Vaciar pedido» queda discreto
  ok(await p.isVisible("#osShow") && (await p.textContent("#osShow")) === "Mostrar a la maid" && await p.isVisible("#osClear") &&
     await p.evaluate(() => document.getElementById("osShow").getBoundingClientRect().height > document.getElementById("osClear").getBoundingClientRect().height),
    "«Mi pedido» termina con el botón principal «Mostrar a la maid» y «Vaciar pedido» más discreto");
  await p.click("#osShow"); await p.waitForSelector("#waiter.show");
  ok(/1×\s*Gyozas/.test(await p.textContent("#wLines")) && /1 producto$/.test(await p.textContent("#wTime")) && /Total Ref 5,50/.test(await p.textContent("#wTotal")) &&
     /Bs 550,00/.test(await p.textContent("#wTotal")) && !(await p.isVisible("#orderSheet")), "la vista grande para la maid muestra el pedido y el total (" + (await p.textContent("#wTime")) + ")");
  await p.click("#wBack"); ok(!(await p.isVisible("#waiter")), "y «Volver a la carta» la cierra");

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
  ok(/Happy hour -20 %/.test(await gyoP.textContent()) && (await gyoP.locator(".price s").textContent()) === "5,00" && (await gyoP.locator(".price em").textContent()) === "4,00" &&
     (await gyoP.locator(".pbs").textContent()) === "Bs 480,00", "el plato muestra la promo, el precio normal tachado, el nuevo y su Bs");
  // El texto pequeño sobre rosa usa el rosa oscuro (#C8327F, 5:1 con el blanco)
  ok(await gyoP.locator(".chip.promo").evaluate((x) => getComputedStyle(x).backgroundColor) === "rgb(200, 50, 127)", "la etiqueta de la promo (11 px) va en rosa oscuro para que se lea");
  await p.click("#orderbar"); await p.waitForSelector("#orderSheet[open]");
  ok((await p.textContent("#osTotal")) === "Ref 4,40 · Bs 528,00", "el total del pedido sale con la promoción (" + (await p.textContent("#osTotal")) + ")");
  await p.keyboard.press("Escape");
  promos = [];

  // Sin tasa (servidor sin la función o sin internet para eso): la carta sale igual, solo en Ref
  tasa = null;
  await p.reload(); await esperar(p, () => document.getElementById("tasa").hidden).catch(() => {});
  ok(await p.isHidden("#tasa") && !(await p.locator(".pbs").count()), "sin tasa no muestra bolívares");
  ok((await gyo.locator(".price i").textContent()) === "REF" && (await gyo.locator(".price em").textContent()) === "5,00", "y la carta se ve igual en Ref");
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
  // En un teléfono de 390×844 la primera pantalla ya muestra comida: asoma el primer plato
  await p.setViewportSize({ width: 390, height: 844 }); tasa = { rate: 100, date: hoy };
  await p.reload(); await p.waitForSelector("#menu article"); await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" })); await p.waitForTimeout(300);
  const asoma = await p.evaluate(() => { const a = document.querySelector("#menu article"), f = a.querySelector(".plate"); return { plato: Math.round(innerHeight - a.getBoundingClientRect().top), foto: Math.round(innerHeight - f.getBoundingClientRect().top) }; });
  ok(asoma.foto > 80, "en 390×844 la primera pantalla ya muestra el primer plato con su foto (asoman " + asoma.plato + " px)");
  ok(err.length === 0, "sin errores de JavaScript" + (err.length ? ": " + err.join(" | ") : ""));
  await b.close(); srv.close();
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE LA CARTA PASARON");
})();
