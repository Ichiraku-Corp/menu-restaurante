// Auditoría 31/12 (caídas del servidor): la carta del QR (index.html) para quien la abre por primera vez con el servidor caído
// o muy lento. Antes salía «No se pudo cargar el menú» o «Cargando menú…» para siempre; ahora sale la copia de respaldo que se
// publica con la página (data/carta-respaldo.json) con su aviso, sin poder enviar pedidos con esos precios, y la carta en vivo
// en cuanto el servidor contesta, sin recargar. Con el servidor bien, la carta sigue igual.
// Supabase interceptado (nunca sale a internet); la copia de respaldo y la carta en vivo de la prueba son inventadas (una
// parte final prueba también la copia de verdad del repositorio, sin capturas).
// Uso: node pruebas-navegador/carta-respaldo.js   (CAPTURAS=carpeta guarda las capturas)
"use strict";
const fs = require("fs"), path = require("path"), http = require("http"), { chromium } = require("playwright");
const { medirContraste } = require("./contraste");
const respaldoJs = require("../scripts/carta-respaldo.js");
const ROOT = path.join(__dirname, ".."), PORT = 8805, URL = "http://localhost:" + PORT + "/index.html";
const SUPA = "https://krjryvtnzgwwhanmbdrn.supabase.co";
const CAPTURAS = process.env.CAPTURAS || "";
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const AVISO = "Sin conexión con el sistema: estos son los platos y precios de referencia; tu maid te confirma el pedido.";
const AVISO_PEDIDO = "Sin conexión con el sistema: por ahora el pedido no se puede enviar desde aquí. Muéstraselo a tu maid y ella te lo confirma con los precios del día.";
const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Caracas" });

// ---------------------------------------------------------------- Datos inventados
const plato = (id, cat, name, price, extra) => Object.assign({ id, category_id: cat, name, subtitle: "", description: "Inventado para la prueba.", price,
  variants: [], options: [], tags: [], photo_url: null, available: true, position: id }, extra || {});
const RESPALDO = { generada: "2026-12-01T12:00:00Z", nota: "Copia de prueba", categories: [
  { id: 1, name: "Entradas", subtitle: "アペタイザー", position: 1 }, { id: 3, name: "Ramen", subtitle: "ラーメン", position: 2 }, { id: 6, name: "Bebidas", subtitle: "ドリンク", position: 3 }],
  dishes: [plato(101, 1, "Gyozas de prueba", 4, { photo_url: "assets/dishes/gyozas.webp" }),
    plato(102, 3, "Ramen Inventado", 9, { variants: [{ label: "Peq", price: 9 }, { label: "Gr", price: 14 }], photo_url: "assets/dishes/kakashi.webp" }),
    plato(103, 6, "Té de prueba", 2, { options: ["Frío", "Caliente"], photo_url: "assets/dishes/te-verde.webp" })] };
// La carta en vivo: otros precios y un plato más (así se ve que cambió)
const VIVO = { categories: RESPALDO.categories, dishes: [plato(101, 1, "Gyozas de prueba", 5, { photo_url: "assets/dishes/gyozas.webp", options_out: [] }),
  plato(102, 3, "Ramen Inventado", 10, { variants: [{ label: "Peq", price: 10 }, { label: "Gr", price: 16 }], photo_url: "assets/dishes/kakashi.webp", options_out: [] }),
  plato(103, 6, "Té de prueba", 2.5, { options: ["Frío", "Caliente"], photo_url: "assets/dishes/te-verde.webp", options_out: [] }),
  plato(104, 1, "Mochi de prueba", 3, { options_out: [] })] };
const CONFIG = { SUPABASE_URL: SUPA, SUPABASE_ANON_KEY: "anon", RESTAURANT_NAME: "Ichiraku Ramen", TAGLINE: "Ramen", PRICE_PREFIX: "Ref", CURRENCY: "USD", LOCALE: "es-VE", SERVICE_PERCENT: 10, ORDER_ACTIONS: false };

// Una carta en un teléfono: S.modo decide qué hace el servidor ("cuelga", "falla", "ok", "sinred" = el teléfono sin señal);
// S.evento: el modo evento encendido (la base contesta eso aunque la carta falle)
async function telefono(b, op) {
  op = op || {};
  const S = { modo: op.modo || "ok", evento: !!op.evento, pedidos: [], colgados: [], respaldo: op.respaldo === undefined ? RESPALDO : op.respaldo };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  const err = []; p.on("pageerror", (e) => err.push(e.message)); p.on("dialog", (d) => d.accept());
  await p.route("**/config.js", (r) => r.fulfill({ contentType: "application/javascript", body: "window.MENU_CONFIG=" + JSON.stringify(Object.assign({}, CONFIG, op.config || {})) + ";" }));
  await p.route("**/data/carta-respaldo.json", (r) => S.modo === "sinred" ? r.abort("internetdisconnected")
    : S.respaldo === "real" ? r.continue() : r.fulfill({ contentType: "application/json", body: JSON.stringify(S.respaldo) }));
  await p.route(SUPA + "/**", (r) => {
    const u = r.request().url(); S.pedidos.push(u.replace(SUPA, ""));
    if (u.includes("/rpc/menu_evento")) return S.modo === "sinred" ? r.abort("internetdisconnected") : r.fulfill({ contentType: "application/json", body: String(S.evento) });
    if (S.modo === "cuelga") { S.colgados.push(r); return; }   // nunca contesta
    if (S.modo === "sinred") return r.abort("internetdisconnected");
    if (S.modo === "falla") return r.fulfill({ status: 503, contentType: "text/html", body: "<html>503</html>" });
    if (u.includes("/rpc/menu_tasa")) return r.fulfill({ contentType: "application/json", body: JSON.stringify({ rate: 100, date: hoy }) });
    if (u.includes("/rpc/menu_promos")) return r.fulfill({ contentType: "application/json", body: "[]" });
    if (/\/rpc\//.test(u)) return r.fulfill({ contentType: "application/json", body: '{"codigo":"X1"}' });
    return r.fulfill({ contentType: "application/json", body: JSON.stringify(u.includes("/categories") ? VIVO.categories : VIVO.dishes) });
  });
  if (op.cache) await p.addInitScript((c) => { if (!sessionStorage.getItem("ya")) { localStorage.setItem("menu-cache-v2", c); sessionStorage.setItem("ya", "1"); } }, JSON.stringify(op.cache));
  if (op.reloj) await p.clock.install();
  return { p, S, err, cerrar: async () => { S.colgados.forEach((r) => r.abort().catch(() => {})); await ctx.close(); } };
}
const vista = (p) => p.evaluate(() => ({
  aviso: document.getElementById("respaldo").hidden ? "" : document.getElementById("respaldo").textContent,
  platos: [...document.querySelectorAll("#menu article h3")].map((h) => h.firstChild.textContent),
  cargando: /Cargando menú/.test(document.getElementById("menu").textContent),
  sinCarta: /No se pudo cargar el menú/.test(document.getElementById("menu").textContent),
  tasa: !document.getElementById("tasa").hidden, buscador: !!document.getElementById("q").offsetParent,
  cache: localStorage.getItem("menu-cache-v2"), total: document.getElementById("obTotal").textContent }));
const hasta = async (p, fn, ms) => { const fin = Date.now() + (ms || 6000); for (;;) { const v = await vista(p); if (fn(v) || Date.now() > fin) return v; await p.waitForTimeout(80); } };
const pedido = (p) => p.evaluate(() => ({
  sinred: document.getElementById("osSinRed").hidden ? "" : document.getElementById("osSinRed").textContent,
  evento: !document.getElementById("osEvento").hidden, wa: !document.getElementById("osWa").hidden, waPedido: !document.getElementById("osWaOrder").hidden,
  fine: document.getElementById("osFine").textContent, total: document.getElementById("osTotal").textContent }));
const cuantos = (S, re) => S.pedidos.filter((u) => re.test(u)).length;

(async () => {
  // ---------------------------------------------------------------- El programa que arma la copia (sin navegador)
  {
    const crudo = [{ carta: JSON.stringify({ categories: [{ id: 1, name: "Entradas", subtitle: null, position: 1 }, { id: 7, name: "Para llevar", subtitle: "", position: 8 }],
      dishes: [{ id: 5, category_id: 1, name: "Plato Inventado", subtitle: null, description: null, price: "8.50", variants: [{ label: "Peq", price: "8.5" }], options: null, tags: ["Picante"], photo_url: null, position: 2, costo: 3, attributes: {} },
        { id: 6, category_id: 7, name: "Envase", subtitle: "", description: "", price: "0.5", variants: [], options: [], tags: ["solo-caja"], photo_url: null, position: 1 }] }) }];
    const c = respaldoJs.armar(respaldoJs.leerCarta(JSON.stringify(crudo)), "2026-12-31T00:00:00Z");
    ok(c.dishes.length === 1 && c.categories.length === 1 && c.categories[0].name === "Entradas", "el programa deja fuera lo «solo-caja» y las categorías sin platos públicos");
    ok(JSON.stringify(Object.keys(c.dishes[0])) === JSON.stringify(["id", "category_id", "name", "subtitle", "description", "price", "variants", "options", "tags", "photo_url", "available", "position"]) &&
      c.dishes[0].price === 8.5 && c.dishes[0].variants[0].price === 8.5 && c.dishes[0].available === true,
      "solo copia los campos públicos de la carta (no «costo» ni nada interno), con precios en número y todo disponible");
    ok(respaldoJs.revisar(c).length === 0, "y lo que arma pasa su propia revisión");
    const con = (cambio) => { const x = JSON.parse(JSON.stringify(c)); cambio(x.dishes[0], x); return respaldoJs.revisar(x).join(" | "); };
    const quejas = [con((d) => { d.costo = 3; }), con((d) => { d.tags.push("solo-caja"); }), con((d) => { d.photo_url = "assets/dishes/no-existe.webp"; }),
      con((d) => { d.category_id = 99; }), con((d) => { d.price = "8,50"; }), con((d, x) => { x.clientes = []; })];
    ok(/campos que no van en la carta pública \(costo\)/.test(quejas[0]) && /solo-caja/.test(quejas[1]) && /falta la foto/.test(quejas[2]) &&
      /categoría no está/.test(quejas[3]) && /precio no válido/.test(quejas[4]) && /campos que no van en la carta pública \(clientes\)/.test(quejas[5]),
      "la revisión de GitHub (--check) rechaza campos de más, lo «solo-caja», fotos que no existen, categorías que no están y precios mal escritos (" + quejas.join(" ¦ ") + ")");
    const real = JSON.parse(fs.readFileSync(path.join(ROOT, "data/carta-respaldo.json"), "utf8"));
    ok(respaldoJs.revisar(real).length === 0 && real.dishes.length > 10, "la copia de verdad del repositorio está bien formada (" + real.dishes.length + " platos)");
  }

  await new Promise((r) => srv.listen(PORT, r));
  const b = await chromium.launch();
  const errores = [];
  try {
    // ---------------------------------------------------------------- 1) Primera vez, el servidor no contesta
    {
      const { p, S, err, cerrar } = await telefono(b, { modo: "cuelga", reloj: true });
      await p.goto(URL);
      await p.evaluate(() => { window.__sinRecargar = true; });
      await p.waitForTimeout(300);
      let v = await vista(p);
      ok(v.cargando && !v.aviso, "al abrir con el servidor colgado: «Cargando menú…» (todavía sin aviso)");
      await p.clock.fastForward(5000); await p.waitForTimeout(200);
      v = await vista(p);
      ok(v.cargando && !v.platos.length, "a los 5 s sigue esperando la carta en vivo");
      await p.clock.fastForward(3500);
      v = await hasta(p, (x) => x.platos.length > 0);
      ok(v.platos.join(",") === "Gyozas de prueba,Ramen Inventado,Té de prueba", "a los 8 s sale la copia de respaldo (" + v.platos.join(", ") + ")");
      ok(v.aviso === AVISO, "con el aviso arriba: «" + AVISO + "»");
      ok(!v.tasa && v.buscador && v.cache === null, "sin tasa ni bolívares, con el buscador, y la copia no se guarda como la carta del teléfono");
      if (CAPTURAS) { fs.mkdirSync(CAPTURAS, { recursive: true }); await p.screenshot({ path: path.join(CAPTURAS, "carta-respaldo-aviso.png"), animations: "disabled" }); }
      const contraste = (await p.evaluate(medirContraste, {})).filter((t) => /Sin conexión|platos y precios/.test(t));
      ok(!contraste.length, "el aviso se lee bien (contraste)" + (contraste.length ? ": " + contraste.join(" · ") : ""));
      // Se puede armar la lista para enseñársela a la maid, pero no enviarla
      await p.click('.dish[data-id="101"] .add');
      v = await vista(p);
      ok(v.total === "Ref 4.4", "con la copia se puede armar «Mi pedido» (Ref 4 + 10 % = " + v.total + ")");
      await p.click("#orderbar"); await p.waitForSelector("#orderSheet[open]");
      let o = await pedido(p);
      ok(o.sinred === AVISO_PEDIDO && !o.evento && !o.wa && !o.waPedido, "en «Mi pedido»: «" + AVISO_PEDIDO + "», sin botones para enviar");
      if (CAPTURAS) await p.screenshot({ path: path.join(CAPTURAS, "carta-respaldo-pedido.png"), animations: "disabled" });
      await p.keyboard.press("Escape");
      // Sigue preguntando sin molestar
      const antes = cuantos(S, /\/categories/);
      await p.clock.fastForward(10500); await p.waitForTimeout(300);
      v = await vista(p);
      ok(cuantos(S, /\/categories/) === antes + 1 && v.aviso === AVISO && v.platos.length === 3, "a los 10 s vuelve a preguntar, sin cambiar nada en pantalla mientras no contesta");
      // Con algo ya en pantalla, cada intento espera más (un servidor lento, no caído, alcanza a contestar): a los 9 s sigue esperando
      await p.clock.fastForward(9000); await p.waitForTimeout(200);
      ok(S.colgados.filter((r) => /\/categories/.test(r.request().url())).length === 2 && cuantos(S, /\/categories/) === antes + 1,
        "los intentos de fondo tienen más paciencia (a los 9 s el segundo intento sigue esperando, sin otro encima)");
      // El servidor vuelve: la carta en vivo, sin recargar
      S.modo = "ok";
      await p.clock.fastForward(16500); await p.waitForTimeout(200);   // (vence el intento colgado, a los 25 s)
      await p.clock.fastForward(20500);
      v = await hasta(p, (x) => !x.aviso);
      ok(!v.aviso && v.platos.length === 4 && v.platos.indexOf("Mochi de prueba") >= 0, "cuando el servidor contesta, la carta pasa a la de verdad y el aviso se va (" + v.platos.join(", ") + ")");
      ok(await p.evaluate(() => window.__sinRecargar === true), "sin recargar la página");
      ok(v.tasa && v.total === "Ref 5.5", "con la tasa del día y «Mi pedido» con el precio de verdad (Ref 5 + 10 % = " + v.total + ")");
      ok(JSON.parse(v.cache || "{}").dishes.length === 4, "y ahora sí queda guardada en el teléfono (la carta en vivo)");
      await p.click("#orderbar"); await p.waitForSelector("#orderSheet[open]");
      o = await pedido(p);
      ok(!o.sinred && /Ref 5\.5/.test(o.total), "«Mi pedido» ya no tiene el aviso y suma con los precios de verdad (" + o.total + ")");
      errores.push(...err); await cerrar();
    }

    // ---------------------------------------------------------------- 2) El servidor falla rápido (503): la copia enseguida
    {
      const { p, err, cerrar } = await telefono(b, { modo: "falla" });
      const t0 = Date.now();
      await p.goto(URL);
      const v = await hasta(p, (x) => x.platos.length > 0, 4000);
      ok(v.aviso === AVISO && v.platos.length === 3 && Date.now() - t0 < 4000, "si el servidor falla enseguida, la copia sale enseguida (" + (Date.now() - t0) + " ms)");
      errores.push(...err); await cerrar();
    }

    // ---------------------------------------------------------------- 3) Modo evento y WhatsApp: con la copia no se envía nada
    {
      const { p, S, err, cerrar } = await telefono(b, { modo: "falla", evento: true, config: { ORDER_ACTIONS: true, WHATSAPP_NUMBER: "+58 412 0000000", WHATSAPP_ORDERS: true } });
      await p.goto(URL);
      await hasta(p, (x) => x.platos.length > 0);
      await p.evaluate(() => { window.__abiertos = []; window.open = function (u) { window.__abiertos.push(u); return null; }; });
      await p.click('.dish[data-id="101"] .add');
      await p.click("#orderbar"); await p.waitForSelector("#orderSheet[open]");
      await p.waitForTimeout(400);   // (la base contestó que el modo evento está encendido)
      let o = await pedido(p);
      ok(cuantos(S, /menu_evento/) >= 1 && !o.evento && !o.wa && !o.waPedido && o.sinred === AVISO_PEDIDO && /díselo al mesonero/.test(o.fine),
        "con el modo evento encendido y WhatsApp configurado: ni «Enviar a la mesera» ni WhatsApp, y el aviso (" + JSON.stringify(o) + ")");
      // Aunque se tocaran los botones escondidos, no se envía nada
      await p.evaluate(() => { ["osEvEnviar", "osWa", "osWaOrder"].forEach((id) => document.getElementById(id).click()); });
      await p.waitForTimeout(400);
      ok(!(await p.evaluate(() => document.getElementById("evSheet").open)) && cuantos(S, /feria_solicitud_crear|wa_cart_create/) === 0 && !(await p.evaluate(() => window.__abiertos.length)),
        "tocando los botones escondidos tampoco se envía nada (ni a la mesera ni por WhatsApp)");
      ok(/Sin conexión con el sistema/.test(await p.textContent("#toast")), "y lo explica en un aviso corto");
      // Vuelve el servidor (el teléfono vuelve a mostrar la carta): todo como siempre
      S.modo = "ok";
      await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await hasta(p, (x) => !x.aviso);
      o = await pedido(p);
      ok(o.evento && o.wa && o.waPedido && !o.sinred, "con la carta en vivo vuelven «Enviar mi pedido a la mesera» y WhatsApp");
      errores.push(...err); await cerrar();
    }

    // ---------------------------------------------------------------- 4) Lo de antes sigue igual
    {
      // Quien ya abrió la carta antes tiene su copia en el teléfono: esa se ve, sin aviso, aunque el servidor no conteste
      const { p, err, cerrar } = await telefono(b, { modo: "cuelga", reloj: true, cache: { categories: VIVO.categories, dishes: VIVO.dishes, tasa: null, promos: [], promos_dia: "" } });
      await p.goto(URL); await p.waitForSelector("#menu article");
      await p.clock.fastForward(9000); await p.waitForTimeout(300);
      const v = await vista(p);
      ok(v.platos.length === 4 && !v.aviso, "con su propia copia en el teléfono se ve esa, sin aviso, aunque el servidor no conteste");
      errores.push(...err); await cerrar();
    }
    {
      // El teléfono sin señal (tampoco llega la copia del propio sitio): «Intentar de nuevo», como antes
      const { p, S, err, cerrar } = await telefono(b, { modo: "sinred" });
      await p.goto(URL);
      let v = await hasta(p, (x) => x.sinCarta);
      ok(v.sinCarta && !v.aviso && !v.buscador && (await p.textContent("#reintentar")) === "Intentar de nuevo", "sin señal en el teléfono: «No se pudo cargar el menú» con «Intentar de nuevo»");
      S.modo = "ok";
      await p.click("#reintentar");
      v = await hasta(p, (x) => x.platos.length === 4);
      ok(v.platos.length === 4 && !v.aviso && v.buscador, "y con señal, «Intentar de nuevo» trae la carta en vivo");
      errores.push(...err); await cerrar();
    }
    {
      // Con el servidor bien: la carta de siempre, sin aviso, con sus botones
      const { p, err, cerrar } = await telefono(b, { modo: "ok", evento: true });
      await p.goto(URL); await p.waitForSelector("#menu article");
      const v = await vista(p);
      await p.click('.dish[data-id="101"] .add');
      await p.click("#orderbar"); await p.waitForSelector("#orderSheet[open]"); await p.waitForTimeout(300);
      const o = await pedido(p);
      ok(v.platos.length === 4 && !v.aviso && v.tasa && o.evento && !o.sinred, "con el servidor bien, la carta de siempre: sin aviso, con la tasa y con «Enviar mi pedido a la mesera»");
      errores.push(...err); await cerrar();
    }

    // ---------------------------------------------------------------- 5) La copia de verdad del repositorio
    {
      const real = JSON.parse(fs.readFileSync(path.join(ROOT, "data/carta-respaldo.json"), "utf8"));
      const { p, err, cerrar } = await telefono(b, { modo: "falla", respaldo: "real" });
      await p.goto(URL);
      const v = await hasta(p, (x) => x.platos.length > 0);
      for (let i = 0; i < 40 && !(await p.evaluate(() => [...document.querySelectorAll("#menu img.photo")].every((im) => im.complete))); i++) await p.waitForTimeout(100);
      const fotos = await p.evaluate(() => { const l = [...document.querySelectorAll("#menu img.photo")]; return { n: l.length, rotas: l.filter((i) => i.complete && !i.naturalWidth).length }; });
      ok(v.aviso === AVISO && v.platos.length === real.dishes.length, "la copia de verdad (data/carta-respaldo.json) se muestra entera con el aviso (" + v.platos.length + " platos)");
      ok(fotos.rotas === 0, "sin fotos rotas (" + fotos.n + " fotos)");
      errores.push(...err); await cerrar();
    }
  } catch (e) { fallos++; console.log("FALLÓ: " + (e && e.stack || e)); }
  ok(errores.length === 0, "sin errores de JavaScript" + (errores.length ? ": " + errores.join(" | ") : ""));
  await b.close(); srv.close();
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE LA CARTA DE RESPALDO PASARON");
})();
