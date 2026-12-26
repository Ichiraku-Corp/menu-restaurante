// Mesa del QR (Edgar, 22/12 y 23/12): cada mesa de Tokio y Edo tiene su propio QR (la carta con ?mesa=T4 o ?mesa=E2; la Feria no).
// Con el modo evento, el pedido que el cliente manda desde ese QR llega a la tablet con su mesa: sale con la mesa en la lista (también
// arriba de Tokio o Edo, y suena en las tablets de esa zona) y al aceptarlo la ventana se abre con su mesa ya elegida. Si esa mesa ya
// tiene su cuenta abierta, se suma a esa cuenta.
// Nombres inventados. Uso: node pruebas-navegador/qr-mesa.js [carpeta para capturas]
"use strict";
const fs = require("fs"), path = require("path"), http = require("http");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const CAPTURAS = process.argv[2] || null;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
});
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }
// La carta no deja usar page.waitForFunction (su política no permite eval): se espera preguntando
async function esperar(pg, fn, arg, ms) {
  const fin = Date.now() + (ms || 6000);
  while (!(await pg.evaluate(fn, arg))) { if (Date.now() > fin) throw new Error("tiempo agotado esperando: " + String(fn).slice(0, 90)); await pg.waitForTimeout(100); }
}
const hace = (min) => new Date(Date.now() - min * 60000).toISOString();
// (las mesas de la base falsa: Feria 101–120, Tokio 121–128, Edo 129–133)
const T4 = { id: 124, area: "Tokio", nombre: "Tokio 4" }, T6 = { id: 126, area: "Tokio", nombre: "Tokio 6" };
const SOLS = [
  { id: 1, codigo: "K7MX", nombre: "Luz", tel: false, telefono: "", subtotal: 10, at: hace(4), mesa: T4, items: [
    { dish_id: 11, name: "Tonkotsu", variant: "Gr", option: "", notes: "", qty: 1 }] },
  { id: 2, codigo: "PQ3R", nombre: "Kai", tel: false, telefono: "", subtotal: 5, at: hace(2), mesa: null, items: [
    { dish_id: 4, name: "Gyozas", variant: "", option: "", notes: "", qty: 1 }] },
];

(async () => {
  await new Promise((r) => server.listen(0, r)); const PORT = server.address().port;
  const browser = await chromium.launch();
  const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
  // ================================================================ 1) La tablet
  // La base falsa de siempre con las funciones del modo evento y la mesa del QR (como en supabase/pos.sql)
  const extra = ";(function(){window.__SOL={on:true,lista:" + JSON.stringify(SOLS) + "};window.__ll=[];window.__acepts=[];" +
    "var cc=window.supabase.createClient;window.supabase.createClient=function(){var c=cc.apply(this,arguments),rpc=c.rpc;" +
    "function emp(a){var e=window.__S.staff.find(function(x){return x.id===a.p_emp});if(!e||e.pin!==a.p_pin)throw{message:'PIN incorrecto. Vuelve a entrar.'};return e;}" +
    "function hazlo(n,a){" +
    " if(n==='pos_solicitudes') return {on:window.__SOL.on,lista:window.__SOL.lista.map(function(s){return {id:s.id,codigo:s.codigo,nombre:s.nombre,tel:s.tel,subtotal:s.subtotal,at:s.at,mesa:s.mesa," +
    "   items:s.items.map(function(x){return {name:x.name,variant:x.variant,option:x.option,notes:x.notes,qty:x.qty}})}})};" +
    // Como pos_solicitud_aceptar_mesa: en una mesa ocupada solo se suma si el pedido vino del QR de esa misma mesa
    " if(n==='pos_solicitud_aceptar_mesa'){ emp(a); var s=window.__SOL.lista.find(function(x){return x.id===a.p_id}); if(!s)throw{message:'Esta solicitud ya la atendió otra persona'};" +
    "   var tm=a.p_table>=121&&a.p_table<=128?['Tokio',a.p_table-120]:a.p_table>=129&&a.p_table<=133?['Edo',a.p_table-128]:null; if(!tm)throw{message:'Esa mesa no existe o ya no se usa: elige otra'};" +
    "   var o=window.__S.orders.find(function(x){return x.status==='abierta'&&x.table_id===a.p_table}), suma=!!o;" +
    "   if(o&&!(s.mesa&&s.mesa.id===a.p_table))throw{message:'La mesa '+tm[0]+' '+tm[1]+' ya está ocupada: elige otra'};" +
    "   if(!o){o={id:9100+a.p_id,kind:'mesa',table_id:a.p_table,label:s.nombre,phone:'',status:'abierta',service_pct:10,opened_at:new Date().toISOString(),opened_by_id:a.p_emp,feria_num:null};window.__S.orders.push(o);}" +
    "   s.items.forEach(function(x,i){window.__S.items.push({id:9700+a.p_id*10+i,order_id:o.id,dish_id:x.dish_id,name:x.name,variant:x.variant,option:x.option,notes:x.notes,qty:x.qty,unit_price:5,list_price:5,promo:'',status:'enviado',sent_at:new Date().toISOString(),extra_de:null,envio:null});});" +
    "   window.__SOL.lista=window.__SOL.lista.filter(function(x){return x.id!==a.p_id}); window.__acepts.push({p_id:a.p_id,p_table:a.p_table,suma:suma,order:o.id}); return o.id; }" +
    " return undefined; }" +
    "c.rpc=function(n,a){window.__ll.push(n);var r;try{r=hazlo(n,a||{});}catch(e){return Promise.resolve({data:null,error:e});}" +
    " if(r!==undefined||/^pos_solicitud/.test(n))return Promise.resolve({data:r===undefined?null:r,error:null});return rpc.call(c,n,a);};return c;};})();";
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: CAPTURAS ? 2 : 1 });
  await ctx.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8") + extra }));
  await ctx.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
  const page = await ctx.newPage(), errores = []; page.on("pageerror", (e) => errores.push(e.message));
  page.on("dialog", (d) => d.accept());
  const foto = async (pg, nombre) => { if (CAPTURAS) { await pg.waitForTimeout(700); await pg.screenshot({ path: path.join(CAPTURAS, nombre) }); } };
  const pedirYa = async () => { await page.evaluate(() => { SOL.at = 0; solPedir(); }); await page.waitForTimeout(300); };
  try {
    await page.goto("http://localhost:" + PORT + "/pos.html");
    await page.fill("#devEmail", "tablet@ejemplo.test"); await page.fill("#devPass", "x"); await page.click("#device button");
    for (const k of "1111") await page.click(`#pad [data-k="${k}"]`);
    await page.waitForSelector("#tablesView:not(.hidden)", { timeout: 6000 });
    await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
    // Tokio 4 ya tiene su cuenta abierta (el mismo grupo pide otra ronda desde su QR)
    await page.evaluate(() => { window.__S.orders.push({ id: 8124, kind: "mesa", table_id: 124, label: "", status: "abierta", service_pct: 10, opened_at: new Date().toISOString(), feria_num: null }); return refreshState(); });

    // ---------------------------------------------------------------- 1) En la Feria: la lista de siempre, con la mesa del QR delante del nombre
    await page.click('#areas [data-area="Feria"]'); await pedirYa();
    await page.waitForSelector(".sol-card .sol", { timeout: 6000 });
    const filas = await page.$$eval(".sols .sol .sol-q b", (bs) => bs.map((b) => { const q = b.querySelector(".sol-qr");
      return (q ? "[" + q.textContent + "] " : "") + Array.from(b.childNodes).filter((n) => n !== q).map((n) => n.textContent).join("").trim(); }));
    ok(filas.length === 2 && filas[0] === "[Tokio 4] Luz" && filas[1] === "Kai", "en la Feria salen todos, y el del QR de una mesa lleva su mesa delante del nombre (" + filas.join(" | ") + ")");
    ok(await page.evaluate(() => { const q = document.querySelector(".sol .sol-qr"); return !!q && q.textContent === "Tokio 4" && getComputedStyle(q).backgroundColor !== "rgba(0, 0, 0, 0)"; }),
      "la mesa sale como una etiqueta de color");
    await foto(page, "qr-mesa-feria.png");

    // ---------------------------------------------------------------- 2) En Tokio: arriba, solo los del QR de sus mesas
    await page.click('#areas [data-area="Tokio"]'); await page.waitForTimeout(200);
    const tok = await page.evaluate(() => { const c = document.querySelector("#areaBody").firstElementChild;
      return { arriba: !!c && c.classList.contains("sol-card"), tit: c && c.querySelector("h3").innerText.replace(/\s+/g, " ").trim(), filas: Array.from(document.querySelectorAll(".sols .sol")).length,
               modo: !!document.querySelector(".sol-card [data-sol-modo]"), tab: (document.querySelector('#areas [data-area="Tokio"] .solcnt') || {}).textContent }; });
    ok(tok.arriba && /^Pedidos desde el QR · Tokio 1$/.test(tok.tit) && tok.filas === 1, "en Tokio sale arriba la tarjeta con los pedidos del QR de sus mesas (" + tok.tit + ")");
    ok(tok.tab === "1" && !tok.modo, "la pestaña Tokio dice cuántos esperan, y el botón de encender o apagar sigue solo en la Feria");
    await page.click('#areas [data-area="Edo"]'); await page.waitForTimeout(200);
    ok(!(await page.$(".sol-card")) && !(await page.$('#areas [data-area="Edo"] .solcnt')), "en Edo, sin pedidos de sus mesas, no sale nada (como siempre)");
    await page.click('#areas [data-area="Tokio"]'); await page.waitForTimeout(200);

    // ---------------------------------------------------------------- 3) Llega uno del QR de Tokio 6: en Tokio suena y avisa con la mesa
    await page.evaluate((t6) => { window.__SOL.lista.push({ id: 3, codigo: "ZZ9A", nombre: "Sol", tel: false, telefono: "", subtotal: 4, at: new Date().toISOString(), mesa: t6,
      items: [{ dish_id: 36, name: "Mochi", variant: "", option: "", notes: "", qty: 1 }] }); }, T6);
    await pedirYa(); await page.waitForTimeout(200);
    ok(/Pedido nuevo desde el QR de Tokio 6: Sol/.test(await page.textContent("#toast")), "en Tokio, el nuevo del QR de Tokio 6 avisa con su mesa y su nombre");
    ok((await page.$$(".sols .sol")).length === 2 && (await page.textContent('#areas [data-area="Tokio"] .solcnt')).trim() === "2", "y aparece solo en la tarjeta de Tokio");
    await foto(page, "qr-mesa-tokio.png");

    // ---------------------------------------------------------------- 4) Aceptar el de Tokio 4: ya elegida, y se suma a su cuenta
    await page.click('.sol [data-sol-ok="1"]');
    await page.waitForSelector("#solDlg[open]");
    const d4 = await page.evaluate(() => ({ mesa: !document.querySelector("#solMesa").hidden, feria: !document.querySelector("#solFeria").hidden,
      on: (document.querySelector("#solMesas button.on") || {}).getAttribute ? document.querySelector("#solMesas button.on").getAttribute("aria-label") : null,
      etiqueta: (document.querySelector("#solMesas button.on small") || {}).textContent, disabled: document.querySelector('#solMesas [data-sol-mesa="124"]').disabled,
      txt: document.querySelector("#solMesa .sol-mesa-txt").textContent, err: document.querySelector("#solErr").textContent }));
    ok(d4.mesa && !d4.feria && d4.on === "Tokio 4, la del QR" && d4.etiqueta === "se suma" && !d4.disabled,
      "la ventana se abre en «Mesa adentro» con Tokio 4 ya elegida aunque tenga su cuenta («se suma») (" + JSON.stringify(d4) + ")");
    ok(/vino del QR de Tokio 4: ya tiene su cuenta abierta y el pedido se suma a esa cuenta/.test(d4.txt) && d4.err === "", "y explica que se suma a la cuenta de esa mesa");
    ok(await page.evaluate(() => document.querySelector('#solMesas [data-sol-mesa="123"]').disabled === false && document.querySelector('#solMesas [data-sol-mesa="126"]').disabled === false),
      "las otras mesas libres se pueden tocar (por si se cambió de mesa)");
    await foto(page, "qr-mesa-aceptar.png");
    await page.click("#solOk"); await page.waitForTimeout(400);
    const a1 = await page.evaluate(() => window.__acepts[0]);
    ok(a1 && a1.p_id === 1 && a1.p_table === 124 && a1.suma && a1.order === 8124, "con un toque se acepta en Tokio 4 y se suma a su cuenta abierta (" + JSON.stringify(a1) + ")");
    ok(/Tokio 4: se sumó a su cuenta y ya salió a cocina/.test(await page.textContent("#toast")), "y lo dice: «Tokio 4: se sumó a su cuenta y ya salió a cocina»");
    await page.evaluate(() => { document.querySelectorAll("dialog[open]").forEach((d) => d.close()); goTables(); });
    await page.waitForSelector("#tablesView:not(.hidden)"); await page.click('#areas [data-area="Tokio"]'); await pedirYa();

    // ---------------------------------------------------------------- 5) El de Tokio 6 (libre): elegida y se abre ahí
    await page.click('.sol [data-sol-ok="3"]'); await page.waitForSelector("#solDlg[open]");
    const d6 = await page.evaluate(() => ({ on: document.querySelector("#solMesas button.on") && document.querySelector("#solMesas button.on").getAttribute("aria-label"),
      etiqueta: (document.querySelector("#solMesas button.on small") || {}).textContent, txt: document.querySelector("#solMesa .sol-mesa-txt").textContent,
      t4: document.querySelector('#solMesas [data-sol-mesa="124"]').disabled }));
    ok(d6.on === "Tokio 6, la del QR" && d6.etiqueta === "elegida" && /vino del QR de Tokio 6: su mesa ya está elegida/.test(d6.txt),
      "el de Tokio 6 (libre) se abre con Tokio 6 elegida (" + JSON.stringify(d6) + ")");
    ok(d6.t4 === true, "y Tokio 4, ocupada y que no es su mesa, no se puede tocar");
    await page.click("#solOk"); await page.waitForTimeout(400);
    const a2 = await page.evaluate(() => window.__acepts[1]);
    ok(a2 && a2.p_table === 126 && !a2.suma && /Tokio 6: ya salió a cocina/.test(await page.textContent("#toast")), "se acepta en Tokio 6 y se abre ahí (" + JSON.stringify(a2) + ")");
    await page.evaluate(() => { document.querySelectorAll("dialog[open]").forEach((d) => d.close()); goTables(); });
    await page.waitForSelector("#tablesView:not(.hidden)");

    // ---------------------------------------------------------------- 6) El que no trae mesa: como siempre (empieza en la Feria con el carnet)
    await page.click('#areas [data-area="Feria"]'); await pedirYa();
    await page.click('.sol [data-sol-ok="2"]'); await page.waitForSelector("#solDlg[open]");
    const d2 = await page.evaluate(() => ({ feria: !document.querySelector("#solFeria").hidden, foco: document.activeElement && document.activeElement.id }));
    ok(d2.feria && d2.foco === "solNum", "el pedido sin mesa empieza en la Feria con el número del carnet, como siempre");
    await page.click("#solDondeMesa"); await page.waitForTimeout(200);
    ok(await page.evaluate(() => !document.querySelector("#solMesas button.on") && document.querySelector('#solMesas [data-sol-mesa="124"]').disabled &&
      /^Toca la mesa donde se sentó/.test(document.querySelector("#solMesa .sol-mesa-txt").textContent)), "y en «Mesa adentro» no hay mesa elegida y las ocupadas no se tocan (como antes)");
    ok(errores.length === 0, "sin errores en la tablet" + (errores.length ? ": " + errores.join(" | ") : ""));
  } catch (e) { fallos++; console.log("FALLÓ (error): " + (e && e.stack || e)); }
  await ctx.close();

  // ================================================================ 2) La carta (el teléfono del cliente)
  const carta = async (op) => {
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: CAPTURAS ? 2 : 1, hasTouch: true, isMobile: true });
    const q = await c.newPage(), err = [], envios = [];
    q.on("pageerror", (e) => err.push(e.message)); q.on("dialog", (d) => d.accept());
    await q.route("**/config.js", (r) => r.fulfill({ contentType: "application/javascript", body:
      'window.MENU_CONFIG={SUPABASE_URL:"https://krjryvtnzgwwhanmbdrn.supabase.co",SUPABASE_ANON_KEY:"anon",RESTAURANT_NAME:"Ichiraku Ramen",TAGLINE:"Ramen",PRICE_PREFIX:"Ref",CURRENCY:"USD",LOCALE:"es-VE",SERVICE_PERCENT:10,ORDER_ACTIONS:false,WHATSAPP_ORDERS:false,WHATSAPP_NUMBER:""};' }));
    const m = JSON.parse(menu);
    await q.route("https://krjryvtnzgwwhanmbdrn.supabase.co/**", (r) => {
      const u = r.request().url();
      if (u.includes("/rpc/menu_evento")) return r.fulfill({ contentType: "application/json", body: "true" });
      if (u.includes("/rpc/feria_solicitud_crear")) {
        const b = JSON.parse(r.request().postData() || "{}"); envios.push(b);
        // (la base vieja, sin la mesa del QR: no conoce la función con p_mesa)
        if (op.baseVieja && "p_mesa" in b) return r.fulfill({ status: 404, contentType: "application/json",
          body: JSON.stringify({ code: "PGRST202", message: "Could not find the function public.feria_solicitud_crear(p_items, p_mesa, p_nombre, p_telefono) in the schema cache" }) });
        const mesa = b.p_mesa === "T4" ? "Tokio 4" : b.p_mesa === "E2" ? "Edo 2" : null;
        return r.fulfill({ contentType: "application/json", body: JSON.stringify({ codigo: "K7MX", nombre: b.p_nombre, subtotal: 23, mesa: mesa }) });
      }
      if (u.includes("/rpc/menu_tasa")) return r.fulfill({ contentType: "application/json", body: JSON.stringify({ rate: 100, date: new Date().toLocaleDateString("en-CA", { timeZone: "America/Caracas" }) }) });
      if (u.includes("/rpc/menu_promos")) return r.fulfill({ contentType: "application/json", body: "[]" });
      return r.fulfill({ contentType: "application/json", body: JSON.stringify(u.includes("/categories") ? m.categories : m.dishes) });
    });
    await q.addInitScript((lineas) => { try { if (!sessionStorage.getItem("__puesto")) { localStorage.setItem("menu-order-v2", JSON.stringify({ hora: Date.now(), lineas: lineas })); sessionStorage.setItem("__puesto", "1"); } } catch (e) {} },
      [{ id: 11, v: "Gr", o: "", n: "", q: 1 }, { id: 4, v: "", o: "", n: "", q: 1 }]);
    await q.goto("http://localhost:" + PORT + "/index.html" + (op.mesa ? "?mesa=" + op.mesa : "")); await q.waitForSelector("#menu article");
    return { c, q, err, envios };
  };
  const enviar = async (q, nombre) => {
    await q.click("#orderbar"); await esperar(q, () => !document.querySelector("#osEvento").hidden);
    await q.click("#osEvEnviar"); await esperar(q, () => document.querySelector("#evSheet").open);
    const forma = await q.evaluate(() => ({ visible: !document.querySelector("#evMesa").hidden, txt: document.querySelector("#evMesa").textContent }));
    await q.fill("#evNombre", nombre);
    return forma;
  };
  try {
    // ---------------------------------------------------------------- 7) Desde el QR de Tokio 4: la ventana lo dice y el pedido lleva la mesa
    let { c, q, err, envios } = await carta({ mesa: "T4" });
    const f1 = await enviar(q, "Luz");
    ok(f1.visible && f1.txt === "Tu mesa: Tokio 4", "desde el QR de Tokio 4, la ventana de enviar dice «Tu mesa: Tokio 4» (" + f1.txt + ")");
    await q.waitForTimeout(450); if (CAPTURAS) await q.screenshot({ path: path.join(CAPTURAS, "qr-mesa-carta-enviar.png") });
    await q.click("#evEnviar"); await esperar(q, () => !document.querySelector("#evListo").hidden);
    ok(envios.length === 1 && envios[0].p_mesa === "T4" && envios[0].p_nombre === "Luz", "el pedido se manda con la mesa del QR (p_mesa = T4)");
    ok(/con tu mesa: Tokio 4\. Ella lo confirma y te lo lleva a la mesa/.test(await q.textContent("#evTxt")), "y al final: «Tu pedido le llegó a la mesera con tu mesa: Tokio 4»");
    await esperar(q, () => document.querySelector("#pa1Dice").textContent === "Quédate en tu mesa: la mesera te lo lleva a Tokio 4.", null, 6000);
    ok(true, "e Imo le dice «Quédate en tu mesa: la mesera te lo lleva a Tokio 4.»");
    await q.waitForTimeout(500); if (CAPTURAS) await q.screenshot({ path: path.join(CAPTURAS, "qr-mesa-carta-listo.png") });
    ok(err.length === 0, "sin errores en la carta" + (err.length ? ": " + err.join(" | ") : ""));
    await c.close();

    // ---------------------------------------------------------------- 8) Sin QR de mesa (y con el de la Feria): como siempre
    ({ c, q, err, envios } = await carta({}));
    const f2 = await enviar(q, "Kai");
    await q.click("#evEnviar"); await esperar(q, () => !document.querySelector("#evListo").hidden);
    ok(!f2.visible && envios.length === 1 && !("p_mesa" in envios[0]) && /Quédate cerca: te va a llamar por tu nombre/.test(await q.textContent("#evTxt")),
      "sin QR de mesa, la ventana no dice mesa, el pedido va sin mesa y el final es el de siempre");
    await c.close();
    ({ c, q, err, envios } = await carta({ mesa: "F3" }));
    const f3 = await enviar(q, "Rin");
    await q.click("#evEnviar"); await esperar(q, () => !document.querySelector("#evListo").hidden);
    ok(!f3.visible && !("p_mesa" in envios[0]), "un código que no es de Tokio ni de Edo (la Feria no tiene QR por mesa) se ignora");
    await c.close();

    // ---------------------------------------------------------------- 9) La base todavía sin la mesa del QR: el pedido llega igual, sin mesa
    ({ c, q, err, envios } = await carta({ mesa: "E2", baseVieja: true }));
    const f4 = await enviar(q, "Zoe");
    ok(f4.visible && f4.txt === "Tu mesa: Edo 2", "desde el QR de Edo 2 dice «Tu mesa: Edo 2»");
    await q.click("#evEnviar"); await esperar(q, () => !document.querySelector("#evListo").hidden);
    ok(envios.length === 2 && envios[0].p_mesa === "E2" && !("p_mesa" in envios[1]) && (await q.textContent("#evCodigo")) === "K7MX",
      "si la base no conoce la mesa del QR, la carta lo manda otra vez sin mesa y el pedido llega igual");
    ok(err.length === 0, "sin errores en la carta" + (err.length ? ": " + err.join(" | ") : ""));
    await c.close();
  } catch (e) { fallos++; console.log("FALLÓ (error): " + (e && e.stack || e)); }

  await browser.close(); server.close();
  console.log(fallos ? fallos + " FALLARON" : "TODAS LAS PRUEBAS DE LA MESA DEL QR PASARON");
  process.exit(fallos ? 1 : 0);
})();
