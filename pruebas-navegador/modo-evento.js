// Modo evento (Edgar, 19/12): en las akibas el cliente manda su pedido desde el QR de la carta con su nombre; en la tablet sale
// arriba en la Feria («fila 1, por aceptar»); la mesera le da su carnet y lo acepta, y su pedido queda copiado y sale a cocina (si
// ya se sentó adentro, elige «Mesa adentro» y toca su mesa: Edgar, 21/12). En caja lo buscan por el carnet o el nombre en
// «Clientes» y «Ir a cobrar».
// Nombres y teléfonos inventados. Uso: node pruebas-navegador/modo-evento.js [carpeta para capturas]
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
// Lo que mandaron los clientes (dish_id solo lo usa la base falsa para copiar el pedido)
const SOLS = [
  { id: 1, codigo: "K7MX", nombre: "Dani", tel: true, telefono: "04240000000", subtotal: 23, at: hace(6), items: [
    { dish_id: 11, name: "Tonkotsu", variant: "Gr", option: "", notes: "sin cebollín", qty: 1 },
    { dish_id: 31, name: "Bubble Tea", variant: "", option: "Taro", notes: "", qty: 2 }] },
  { id: 2, codigo: "PQ3R", nombre: "Ana Lucía", tel: false, telefono: "", subtotal: 5, at: hace(3), items: [
    { dish_id: 4, name: "Gyozas", variant: "", option: "", notes: "", qty: 1 }] },
];
const CLIS = [
  { id: 201, kind: "mesa", n: 9, feria: 7, abierta: true, at: hace(20), label: "Feria 7", name: "Rosa Pérez", tel: "0416 555 0001", wa: "584165550001", maid: "Yiyi", sin_datos: false },
  { id: 202, kind: "mesa", n: 7, feria: 3, abierta: true, at: hace(15), label: "Feria 3", name: "Luis", tel: null, wa: null, maid: "Euka", sin_datos: false },
  { id: 203, kind: "llevar", n: 4, feria: null, abierta: false, at: hace(40), label: "Para llevar: Carla", name: "Carla", tel: "0414 123 4567", wa: "584141234567", maid: "Alex", sin_datos: false },
];

(async () => {
  await new Promise((r) => server.listen(0, r)); const PORT = server.address().port;
  const browser = await chromium.launch();
  const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
  // ================================================================ 1) La tablet
  // La base falsa de siempre con las funciones del modo evento (como en supabase/pos.sql)
  const extra = ";(function(){window.__SOL={on:true,lista:" + JSON.stringify(SOLS) + "};window.__CLIS=" + JSON.stringify(CLIS) + ";window.__ll=[];" +
    "var cc=window.supabase.createClient;window.supabase.createClient=function(){var c=cc.apply(this,arguments),rpc=c.rpc;" +
    "function emp(a){var e=window.__S.staff.find(function(x){return x.id===a.p_emp});if(!e||e.pin!==a.p_pin)throw{message:'PIN incorrecto. Vuelve a entrar.'};return e;}" +
    "function hazlo(n,a){" +
    " if(n==='pos_solicitudes') return {on:window.__SOL.on,lista:window.__SOL.lista.map(function(s){return {id:s.id,codigo:s.codigo,nombre:s.nombre,tel:s.tel,subtotal:s.subtotal,at:s.at," +
    "   items:s.items.map(function(x){return {name:x.name,variant:x.variant,option:x.option,notes:x.notes,qty:x.qty}})}})};" +
    " if(n==='pos_solicitud_aceptar'){ emp(a); var s=window.__SOL.lista.find(function(x){return x.id===a.p_id});" +
    "   if(!s||window.__yaAtendida===a.p_id){window.__SOL.lista=window.__SOL.lista.filter(function(x){return x.id!==a.p_id});throw{message:'Esta solicitud ya la atendió otra persona'};}" +
    "   if(!(a.p_num>=1&&a.p_num<=30))throw{message:'El número del carnet va del 1 al 30'};" +
    "   if(window.__S.orders.some(function(o){return o.status==='abierta'&&o.feria_num===a.p_num}))throw{message:'El número '+a.p_num+' ya lo tiene Feria 2, que sigue abierta: elige otro'};" +
    "   var libres=[];for(var t=1;t<=20;t++){var tid=100+t;if(!window.__S.orders.some(function(o){return o.status==='abierta'&&o.table_id===tid}))libres.push(tid);}" +
    "   libres.sort(function(x,y){return (y===100+a.p_num)-(x===100+a.p_num)});" +
    "   var o={id:9000+a.p_id,kind:'mesa',table_id:libres[0],label:s.nombre,phone:s.telefono,status:'abierta',service_pct:10,opened_at:new Date().toISOString(),opened_by_id:a.p_emp,feria_num:a.p_num};" +
    "   window.__S.orders.push(o); s.items.forEach(function(x,i){window.__S.items.push({id:9500+a.p_id*10+i,order_id:o.id,dish_id:x.dish_id,name:x.name,variant:x.variant,option:x.option,notes:x.notes,qty:x.qty,unit_price:5,list_price:5,promo:'',status:'pendiente',extra_de:null,envio:null});});" +
    "   window.__SOL.lista=window.__SOL.lista.filter(function(x){return x.id!==a.p_id}); window.__acept=a; return o.id; }" +
    // Mesa adentro (Edgar, 21/12): como pos_solicitud_aceptar_mesa, sin carnet, en la mesa que tocó y ya enviado a cocina.
    // (las mesas de la base falsa: Feria 101–120, Tokio 121–128, Edo 129–133; __ocupar: otra tablet abre esa mesa justo antes)
    " if(n==='pos_solicitud_aceptar_mesa'){ emp(a); window.__aceptMesaN=(window.__aceptMesaN||0)+1; var sm=window.__SOL.lista.find(function(x){return x.id===a.p_id});" +
    "   if(!sm||window.__yaAtendida===a.p_id){window.__SOL.lista=window.__SOL.lista.filter(function(x){return x.id!==a.p_id});throw{message:'Esta solicitud ya la atendió otra persona'};}" +
    "   var tm=a.p_table>=101&&a.p_table<=120?['Feria',a.p_table-100]:a.p_table>=121&&a.p_table<=128?['Tokio',a.p_table-120]:a.p_table>=129&&a.p_table<=133?['Edo',a.p_table-128]:null;" +
    "   if(!tm)throw{message:'Esa mesa no existe o ya no se usa: elige otra'}; if(tm[0]==='Feria')throw{message:'Ese lugar es de la Feria: en la Feria se acepta con el número del carnet'};" +
    "   if(window.__ocupar===a.p_table){window.__ocupar=null;window.__S.orders.push({id:8800+a.p_table,kind:'mesa',table_id:a.p_table,label:'',status:'abierta',service_pct:10,opened_at:new Date().toISOString(),feria_num:null});}" +
    "   if(window.__S.orders.some(function(o){return o.status==='abierta'&&o.table_id===a.p_table}))throw{message:'La mesa '+tm[0]+' '+tm[1]+' ya está ocupada: elige otra'};" +
    "   var om={id:9100+a.p_id,kind:'mesa',table_id:a.p_table,label:sm.nombre,phone:sm.telefono,status:'abierta',service_pct:10,opened_at:new Date().toISOString(),opened_by_id:a.p_emp,feria_num:null};" +
    "   window.__S.orders.push(om); sm.items.forEach(function(x,i){window.__S.items.push({id:9700+a.p_id*10+i,order_id:om.id,dish_id:x.dish_id,name:x.name,variant:x.variant,option:x.option,notes:x.notes,qty:x.qty,unit_price:5,list_price:5,promo:'',status:'enviado',sent_at:new Date().toISOString(),extra_de:null,envio:null});});" +
    "   window.__SOL.lista=window.__SOL.lista.filter(function(x){return x.id!==a.p_id}); window.__aceptMesa=a; return om.id; }" +
    " if(n==='pos_solicitud_descartar'){ emp(a); window.__desc=a; window.__SOL.lista=window.__SOL.lista.filter(function(x){return x.id!==a.p_id}); return null; }" +
    " if(n==='pos_modo_evento'){ var e=emp(a); if(!e.cc)throw{message:'No tienes permiso para cobrar. Pídele a una cajera autorizada.'}; window.__SOL.on=!!a.p_on; window.__modo=a; return !!a.p_on; }" +
    " if(n==='pos_clientes_hoy'){ var e2=emp(a); if(!e2.cc)throw{message:'No tienes permiso para cobrar.'}; return JSON.parse(JSON.stringify(window.__CLIS)); }" +
    " return undefined; }" +
    "c.rpc=function(n,a){window.__ll.push(n);var r;try{r=hazlo(n,a||{});}catch(e){return Promise.resolve({data:null,error:e});}" +
    " if(r!==undefined||/^pos_solicitud|^pos_modo_evento/.test(n))return Promise.resolve({data:r===undefined?null:r,error:null});return rpc.call(c,n,a);};return c;};})();";
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: CAPTURAS ? 2 : 1 });
  await ctx.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8") + extra }));
  await ctx.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
  const page = await ctx.newPage(), errores = []; page.on("pageerror", (e) => errores.push(e.message));
  const dialogos = []; page.on("dialog", (d) => { dialogos.push(d.message()); d.accept(); });
  const foto = async (pg, nombre) => { if (CAPTURAS) await pg.screenshot({ path: path.join(CAPTURAS, nombre) }); };
  // (las de «Mesa adentro»: después del brillo del botón que se tocó)
  const fotoQuieta = async (pg, nombre) => { if (CAPTURAS) { await pg.waitForTimeout(700); await foto(pg, nombre); } };
  const entrar = async (pin) => {
    for (const k of pin) await page.click(`#pad [data-k="${k}"]`);
    await page.waitForSelector("#tablesView:not(.hidden)", { timeout: 6000 });
    await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
  };
  const pedirYa = async () => { await page.evaluate(() => { SOL.at = 0; solPedir(); }); await page.waitForTimeout(300); };
  try {
    await page.goto("http://localhost:" + PORT + "/pos.html");
    await page.fill("#devEmail", "tablet@ejemplo.test"); await page.fill("#devPass", "x"); await page.click("#device button");

    // ---------------------------------------------------------------- 1) La mesera ve la fila 1 arriba en la Feria
    await entrar("1111");
    await page.click('#areas [data-area="Feria"]'); await pedirYa();
    await page.waitForSelector(".sol-card .sol", { timeout: 6000 });
    const filas = await page.$$eval(".sols .sol", (ls) => ls.map((l) => l.innerText.replace(/\s+/g, " ").trim()));
    ok(filas.length === 2 && /^Dani Código K7MX · hace 6 min · dejó su teléfono 1× Tonkotsu Gr · 2× Bubble Tea \(Taro\) Ref 23,00 Aceptar Descartar$/.test(filas[0]),
      "cada pedido del QR sale con el nombre, el código, hace cuánto llegó, lo que pidió y el monto (" + filas[0] + ")");
    ok(/^Ana Lucía/.test(filas[1]), "el primero que llegó va arriba, como la fila");
    ok((await page.textContent('#areas [data-area="Feria"] .solcnt')).trim() === "2", "la pestaña Feria dice cuántos esperan");
    ok(!(await page.$(".sol-card [data-sol-modo]")), "la mesera no ve el botón de encender o apagar (es de quien cobra)");
    ok(await page.evaluate(() => { const c = document.querySelector("#areaBody").firstElementChild; return c && c.classList.contains("sol-card"); }), "la tarjeta va arriba de las mesas de la Feria");
    await page.click('#areas [data-area="Tokio"]');
    ok(!(await page.$(".sol-card")) && (await page.textContent('#areas [data-area="Feria"] .solcnt')).trim() === "2", "en otra zona no sale la lista, pero la pestaña Feria sigue avisando");
    await page.click('#areas [data-area="Feria"]');
    await foto(page, "evento-feria-tablet.png");

    // ---------------------------------------------------------------- 2) Llega uno nuevo: suena y avisa
    await page.evaluate(() => { window.__SOL.lista.push({ id: 3, codigo: "ZZ9A", nombre: "Mario", tel: false, telefono: "", subtotal: 4, at: new Date().toISOString(), items: [{ dish_id: 36, name: "Mochi", variant: "", option: "", notes: "", qty: 1 }] }); });
    await pedirYa(); await page.waitForTimeout(200);
    ok(/Pedido nuevo desde el QR: Mario/.test(await page.textContent("#toast")), "cuando llega uno nuevo, la tablet de la Feria avisa con su nombre");
    ok((await page.$$(".sols .sol")).length === 3 && (await page.textContent('#areas [data-area="Feria"] .solcnt')).trim() === "3", "y aparece solo, al final de la fila");

    // ---------------------------------------------------------------- 3) Aceptar con el número del carnet
    // otro pedido abierto de la Feria ya tiene el carnet 12 (la tablet lo sabe por su lista de pedidos)
    await page.evaluate(() => { window.__S.orders.push({ id: 8888, kind: "mesa", table_id: 102, label: "", status: "abierta", service_pct: 10, opened_at: new Date().toISOString(), feria_num: 12 }); return refreshState(); });
    await page.click('.sol [data-sol-ok="1"]');
    await page.waitForSelector("#solDlg[open]");
    const dlg = await page.evaluate(() => ({ tit: document.querySelector("#solTit").textContent, sub: document.querySelector("#solSub").textContent,
      items: document.querySelector("#solItems").innerText.replace(/\s+/g, " ").trim(), num: document.querySelector("#solNum").value, foco: document.activeElement && document.activeElement.id,
      usados: document.querySelector("#solUsados").textContent, arriba: document.querySelector("#solNum").getBoundingClientRect().bottom < document.querySelector("#solItems").getBoundingClientRect().top }));
    ok(dlg.tit === "Pedido de Dani" && /Código K7MX/.test(dlg.sub), "la ventana dice de quién es y su código (" + dlg.sub + ")");
    ok(/1× Tonkotsu Gr Nota: sin cebollín 2× Bubble Tea Taro/.test(dlg.items), "y lo que pidió, con su tamaño, su sabor y su nota (" + dlg.items + ")");
    ok(dlg.num === "" && dlg.foco === "solNum", "el número del carnet empieza vacío y listo para escribir (el que tiene en la mano)");
    ok(dlg.usados === "Ya tienen carnet: 12", "dice qué carnets ya están dados, para no repetirlos (" + dlg.usados + ")");
    ok(dlg.arriba, "el número va arriba de lo que pidió: con el teclado abierto sigue a la vista");
    await foto(page, "evento-aceptar.png");
    await page.click("#solOk");
    ok(/del 1 al 30/.test(await page.textContent("#solErr")) && !(await page.evaluate(() => window.__acept)), "sin número no acepta (pide el del carnet)");
    await page.fill("#solNum", "31"); await page.click("#solOk");
    ok(/del 1 al 30/.test(await page.textContent("#solErr")), "un número fuera del 1 al 30 tampoco");
    await page.fill("#solNum", "5");
    ok((await page.textContent("#solErr")) === "", "al escribir se borra el aviso");
    // el 12 ya lo tiene otro pedido abierto: lo avisa sin preguntarle a la base y la ventana sigue abierta para elegir otro
    const aceptarN = () => page.evaluate(() => window.__ll.filter((n) => n === "pos_solicitud_aceptar").length), antes = await aceptarN();
    await page.fill("#solNum", "12"); await page.click("#solOk"); await page.waitForTimeout(300);
    ok(/El número 12 ya lo tiene/.test(await page.textContent("#solErr")) && await page.evaluate(() => document.querySelector("#solDlg").open) && (await aceptarN()) === antes,
      "si el número ya lo tiene otro, lo avisa ahí mismo para elegir otro");
    // si otra tablet lo acaba de dar (esta todavía no lo sabe), lo dice la base: la ventana sigue abierta y el cursor en el número
    await page.evaluate(() => window.__S.orders.push({ id: 8889, kind: "mesa", table_id: 103, label: "", status: "abierta", service_pct: 10, opened_at: new Date().toISOString(), feria_num: 15 }));
    await page.fill("#solNum", "15"); await page.click("#solOk"); await page.waitForTimeout(300);
    ok(/El número 15 ya lo tiene/.test(await page.textContent("#solErr")) && await page.evaluate(() => document.querySelector("#solDlg").open && document.activeElement.id === "solNum"),
      "si la base dice que ya lo tiene otro, también lo avisa ahí y deja el cursor en el número");
    // con ceros o espacios se lee igual: « 07 » es el carnet 7
    await page.fill("#solNum", " 07 "); await page.click("#solOk");
    await page.waitForSelector("#orderView:not(.hidden)", { timeout: 6000 });
    const acept = await page.evaluate(() => window.__acept);
    ok(acept && acept.p_id === 1 && acept.p_num === 7 && acept.p_emp === 1 && acept.p_pin === "1111", "acepta con el carnet 7, a nombre de quien lo aceptó");
    await page.waitForTimeout(400);
    const ord = await page.evaluate(() => ({ id: cur.order, n: cur.data && cur.data.feria_num, items: document.querySelector("#orderView").innerText }));
    ok(ord.id === 9001 && ord.n === 7 && /Tonkotsu/.test(ord.items) && /Bubble Tea/.test(ord.items), "se abre su pedido con lo que pidió y su carnet");
    ok(/Carnet 7: ya salió a cocina/.test(await page.textContent("#toast")), "y le avisa que ya salió a cocina (Edgar, 19/12: lo aceptado se envía solo)");
    const cli = await page.evaluate(() => ({ open: document.querySelector("#cliDlg").open, q: document.querySelector("#cQ").value, tit: document.querySelector("#cTitle").textContent }));
    ok(cli.open && cli.q === "04240000000" && /Feria/.test(cli.tit), "como en toda la Feria, se piden sus datos, con el teléfono que dejó ya escrito (" + cli.q + ")");
    await page.evaluate(() => document.querySelector("#cliDlg").close());
    await foto(page, "evento-pedido-abierto.png");
    await page.evaluate(() => goTables());
    await page.waitForSelector("#tablesView:not(.hidden)"); await pedirYa();
    ok((await page.$$(".sols .sol")).length === 2 && !(await page.$('.sol [data-sol-ok="1"]')), "el aceptado sale de la fila");

    // sin teléfono: el nombre que escribió queda para registrarlo
    await page.click('.sol [data-sol-ok="2"]'); await page.waitForSelector("#solDlg[open]");
    await page.fill("#solNum", "8"); await page.press("#solNum", "Enter");
    await page.waitForSelector("#orderView:not(.hidden)", { timeout: 6000 }); await page.waitForTimeout(400);
    ok(await page.evaluate(() => document.querySelector("#cliDlg").open && document.querySelector("#cQ").value === "Ana Lucía"), "si no dejó teléfono, se busca por el nombre que escribió en la carta");
    await page.evaluate(() => { document.querySelector("#cliDlg").close(); goTables(); });
    await page.waitForSelector("#tablesView:not(.hidden)");

    // ---------------------------------------------------------------- 3b) Mesa adentro (Edgar, 21/12): el cliente ya se sentó en Tokio o en Edo
    // Arriba de la ventana la mesera elige dónde está: «Feria (carnet)», como siempre, o «Mesa adentro» y toca su mesa (sin carnet).
    // Se abre ahí, ya enviado a cocina, y paga en su mesa. Nombres y teléfonos inventados.
    await page.evaluate(() => {
      window.__S.orders.push({ id: 8891, kind: "mesa", table_id: 123, label: "", status: "abierta", service_pct: 10, opened_at: new Date().toISOString(), feria_num: null });   // Tokio 3, ocupada
      window.__SOL.lista.push({ id: 6, codigo: "MEI6", nombre: "Mei", tel: true, telefono: "04240000000", subtotal: 12, at: new Date().toISOString(),
        items: [{ dish_id: 11, name: "Tonkotsu", variant: "Gr", option: "", notes: "sin cebollín", qty: 1 }, { dish_id: 33, name: "Té Verde", variant: "", option: "", notes: "", qty: 2 }] });
      return refreshState();
    });
    await pedirYa();
    ok(/dale su carnet o, si ya se sentó adentro, elige su mesa/.test(await page.textContent(".sol-card")), "la tarjeta de la Feria dice que también se puede aceptar en una mesa de adentro");
    await page.click('.sol [data-sol-ok="6"]'); await page.waitForSelector("#solDlg[open]");
    const d0 = await page.evaluate(() => {
      const bs = Array.from(document.querySelectorAll(".sol-donde button"));
      return { txt: bs.map((b) => b.textContent.trim()).join(" | "), feria: document.querySelector("#solDondeFeria").getAttribute("aria-checked"), mesa: document.querySelector("#solDondeMesa").getAttribute("aria-checked"),
        num: !document.querySelector("#solFeria").hidden && document.querySelector("#solMesa").hidden, foco: document.activeElement && document.activeElement.id,
        alto: Math.min.apply(null, bs.map((b) => b.getBoundingClientRect().height)), arriba: document.querySelector(".sol-donde").getBoundingClientRect().bottom <= document.querySelector("#solNum").getBoundingClientRect().top,
        ayuda: document.querySelector(".sol-ayuda").textContent };
    });
    ok(d0.txt === "Feria (carnet) | Mesa adentro" && d0.feria === "true" && d0.mesa === "false" && d0.num && d0.foco === "solNum",
      "arriba se elige dónde está el cliente: empieza en «Feria (carnet)», con el número del carnet listo para escribir, como siempre");
    ok(d0.alto >= 52 && d0.arriba, "los dos botones son grandes y van arriba de todo (" + Math.round(d0.alto) + " px de alto)");
    ok(d0.ayuda === "Al aceptar, su pedido sale a cocina. Si pide algo más, agrégalo y toca «Enviar».", "la ayuda ya no dice que se abre sin enviar («" + d0.ayuda + "»)");
    await fotoQuieta(page, "mesas-1-feria.png");
    await page.click("#solDondeMesa");
    const d1 = await page.evaluate(() => ({ feria: document.querySelector("#solFeria").hidden, mesa: !document.querySelector("#solMesa").hidden, foco: document.activeElement && document.activeElement.id,
      checked: document.querySelector("#solDondeMesa").getAttribute("aria-checked") + "/" + document.querySelector("#solDondeFeria").getAttribute("aria-checked"),
      zonas: Array.from(document.querySelectorAll("#solMesas .sol-zona")).map((z) => z.querySelector(":scope > b").textContent + ":" +
        Array.from(z.querySelectorAll("button")).map((b) => b.querySelector("b").textContent + (b.disabled ? "x" : "")).join(",")).join(" / "),
      t3: document.querySelector('#solMesas [data-sol-mesa="123"]').textContent }));
    ok(d1.feria && d1.mesa && d1.checked === "true/false" && d1.foco !== "solNum", "con «Mesa adentro» se va el número del carnet (y el teclado) y salen las mesas");
    ok(d1.zonas === "Tokio:1,2,3x,4,5,6,7,8 / Edo:1,2,3,4,5", "salen las mesas de adentro por zona, Tokio y Edo, sin los lugares de la Feria (" + d1.zonas + ")");
    ok(/ocupada/.test(d1.t3), "la que tiene un pedido abierto sale «ocupada» y no se puede tocar (Tokio 3: «" + d1.t3 + "»)");
    const mesaN = () => page.evaluate(() => window.__aceptMesaN || 0), antesMesa = await mesaN();
    await page.click("#solOk");
    ok(/Toca la mesa donde se sentó el cliente/.test(await page.textContent("#solErr")) && (await mesaN()) === antesMesa, "sin tocar una mesa no acepta: lo pide");
    await page.click('#solMesas [data-sol-mesa="123"]', { force: true });
    ok((await page.evaluate(() => SOL.mesa)) === null, "tocar la ocupada no la elige");
    await page.click('#solMesas [data-sol-mesa="122"]');
    const d2 = await page.evaluate(() => {
      const b = document.querySelector('#solMesas [data-sol-mesa="122"]'), bs = Array.from(document.querySelectorAll("#solMesas button")), dl = document.querySelector("#solDlg");
      return { on: b.classList.contains("on") && b.getAttribute("aria-pressed") === "true", txt: b.textContent, err: document.querySelector("#solErr").textContent,
        alto: Math.min.apply(null, bs.map((x) => x.getBoundingClientRect().height)), ancho: Math.min.apply(null, bs.map((x) => x.getBoundingClientRect().width)),
        cabe: dl.scrollHeight <= dl.clientHeight + 1 && dl.scrollWidth <= dl.clientWidth + 1,
        corta: bs.filter((x) => { const t = x.querySelector("small").getBoundingClientRect(), r = x.getBoundingClientRect(); return t.left < r.left + 2 || t.right > r.right - 2; })
          .map((x) => x.getAttribute("aria-label") + " (" + Math.round(x.querySelector("small").getBoundingClientRect().width) + "/" + Math.round(x.getBoundingClientRect().width) + " px)") };
    });
    ok(d2.on && /elegida/.test(d2.txt) && d2.err === "", "al tocar Tokio 2 queda marcada («elegida») y se borra el aviso");
    ok(d2.alto >= 52 && d2.ancho >= 48, "las mesas se tocan fácil con el dedo (" + Math.round(d2.ancho) + "×" + Math.round(d2.alto) + " px)");
    ok(d2.cabe, "la ventana cabe entera en la tablet (1280×800), sin desplazarse");
    ok(d2.corta.length === 0, "«libre», «ocupada» y «elegida» se leen enteros dentro de cada mesa" + (d2.corta.length ? ": se cortan " + d2.corta.join(", ") : ""));
    await fotoQuieta(page, "mesas-2-adentro.png");
    await page.click("#solOk");
    await page.waitForSelector("#orderView:not(.hidden)", { timeout: 6000 }); await page.waitForTimeout(400);
    const am = await page.evaluate(() => window.__aceptMesa);
    ok(am && am.p_id === 6 && am.p_table === 122 && am.p_emp === 1 && am.p_pin === "1111" && !("p_num" in am),
      "llama a pos_solicitud_aceptar_mesa con Tokio 2 (la mesa que tocó), sin carnet, a nombre de quien lo aceptó");
    const om = await page.evaluate(() => ({ id: cur.order, mesa: cur.data && cur.data.table_id, n: cur.data && cur.data.feria_num, tit: document.querySelector("#orderTitle").textContent,
      items: document.querySelector("#orderView").innerText, cli: document.querySelector("#cliDlg").open, toast: document.querySelector("#toast").textContent }));
    ok(om.id === 9106 && om.mesa === 122 && !om.n && /^Tokio 2/.test(om.tit) && /Tonkotsu/.test(om.items) && /Té Verde/.test(om.items), "se abre su pedido en Tokio 2 con lo que pidió («" + om.tit + "»)");
    ok(om.toast === "Tokio 2: ya salió a cocina. Si pide algo más, agrégalo y toca «Enviar»", "y avisa que ya salió a cocina («" + om.toast + "»)");
    ok(!om.cli, "adentro no se piden sus datos al aceptar: como en cualquier mesa de adentro, se piden al cobrar");
    await page.evaluate(() => goTables()); await page.waitForSelector("#tablesView:not(.hidden)");
    await page.click('#areas [data-area="Tokio"]'); await page.waitForTimeout(300);
    const t2 = await page.evaluate(() => { const b = document.querySelector('#areaBody [data-table="122"]'); return b && { cls: b.className, nom: (b.querySelector(".tnom") || {}).textContent, num: b.querySelector(".num").textContent }; });
    ok(t2 && /busy/.test(t2.cls) && t2.nom === "Mei" && t2.num === "2", "en el mapa de Tokio, la mesa 2 sale ocupada y con el nombre del cliente (Mei)");
    ok(!(await page.$('#areaBody [data-table="123"] .tnom')), "una mesa de siempre no lleva nombre");
    await page.evaluate(() => { document.querySelectorAll("#toast, #notice").forEach((n) => n.classList.remove("show")); });
    await fotoQuieta(page, "mesas-3-tokio.png");
    await page.click('#areas [data-area="Feria"]');

    // otra tablet abrió esa mesa justo antes: lo dice ahí, la mesa queda «ocupada» y se elige otra
    await page.evaluate(() => { window.__SOL.lista.push({ id: 8, codigo: "NAM8", nombre: "Nami", tel: false, telefono: "", subtotal: 5, at: new Date().toISOString(), items: [{ dish_id: 4, name: "Gyozas", variant: "", option: "", notes: "", qty: 1 }] }); window.__ocupar = 124; });
    await pedirYa();
    await page.click('.sol [data-sol-ok="8"]'); await page.waitForSelector("#solDlg[open]");
    ok((await page.evaluate(() => document.querySelector("#solDondeFeria").getAttribute("aria-checked") === "true" && !document.querySelector("#solFeria").hidden)),
      "la ventana siguiente vuelve a empezar en «Feria (carnet)»");
    await page.click("#solDondeMesa");
    ok(await page.evaluate(() => document.querySelector('#solMesas [data-sol-mesa="122"]').disabled), "Tokio 2, donde está Mei, ya sale ocupada");
    await page.click("#solDondeFeria");
    ok(await page.evaluate(() => !document.querySelector("#solFeria").hidden && document.querySelector("#solMesa").hidden && document.activeElement.id === "solNum"), "al volver a «Feria (carnet)», el cursor vuelve al número");
    await page.click("#solDondeMesa"); await page.click('#solMesas [data-sol-mesa="124"]'); await page.click("#solOk"); await page.waitForTimeout(500);
    const oc = await page.evaluate(() => ({ open: document.querySelector("#solDlg").open, err: document.querySelector("#solErr").textContent, sel: SOL.mesa,
      b4: document.querySelector('#solMesas [data-sol-mesa="124"]').disabled && /ocupada/.test(document.querySelector('#solMesas [data-sol-mesa="124"]').textContent) }));
    ok(oc.open && oc.err === "La mesa Tokio 4 ya está ocupada: elige otra" && oc.sel === null, "si otra tablet la abrió justo antes, lo dice ahí y la ventana sigue abierta («" + oc.err + "»)");
    ok(oc.b4, "y Tokio 4 ya sale «ocupada» para elegir otra");
    await page.click('#solMesas [data-sol-mesa="129"]'); await page.click("#solOk");
    await page.waitForSelector("#orderView:not(.hidden)", { timeout: 6000 }); await page.waitForTimeout(300);
    ok((await page.evaluate(() => window.__aceptMesa.p_table)) === 129 && /^Edo 1: ya salió a cocina/.test(await page.textContent("#toast")), "con otra mesa (Edo 1) se acepta");
    await page.evaluate(() => goTables()); await page.waitForSelector("#tablesView:not(.hidden)");
    // otra tablet ya lo aceptó: la ventana se cierra y lo avisa
    await page.evaluate(() => { window.__SOL.lista.push({ id: 9, codigo: "RIN9", nombre: "Rin", tel: false, telefono: "", subtotal: 1, at: new Date().toISOString(), items: [{ dish_id: 33, name: "Té Verde", variant: "", option: "", notes: "", qty: 1 }] }); window.__yaAtendida = 9; });
    await pedirYa();
    await page.click('.sol [data-sol-ok="9"]'); await page.waitForSelector("#solDlg[open]");
    await page.click("#solDondeMesa"); await page.click('#solMesas [data-sol-mesa="125"]'); await page.click("#solOk"); await page.waitForTimeout(500);
    ok(!(await page.evaluate(() => document.querySelector("#solDlg").open)) && /ya la atendió otra persona/.test(await page.evaluate(() => document.body.innerText)),
      "en «Mesa adentro» también: si otra tablet ya lo aceptó, la ventana se cierra y lo avisa");
    // (el aviso se quita para que la prueba de la Feria de más abajo vea el suyo)
    await page.evaluate(() => { const n = document.querySelector("#notice"); if (n) { n.classList.remove("show"); n.innerHTML = ""; n._msg = null; } });

    // ---------------------------------------------------------------- 4) Descartar y «ya la atendió otra persona»
    await pedirYa();
    await page.click('.sol [data-sol-no="3"]'); await page.waitForTimeout(300);
    ok(/Descartar el pedido de Mario \(código ZZ9A\)/.test(dialogos.join("|")) && (await page.evaluate(() => window.__desc && window.__desc.p_id)) === 3, "«Descartar» pregunta antes y lo saca de la fila");
    ok(!(await page.$(".sols .sol")) && /No hay pedidos esperando/.test(await page.textContent(".sol-card")), "sin pedidos esperando, lo dice");
    ok(!(await page.$('#areas [data-area="Feria"] .solcnt')), "y la pestaña ya no avisa");
    await page.evaluate(() => { window.__SOL.lista.push({ id: 4, codigo: "MM22", nombre: "Pedro", tel: false, telefono: "", subtotal: 1, at: new Date().toISOString(), items: [{ dish_id: 33, name: "Té Verde", variant: "", option: "", notes: "", qty: 1 }] }); window.__yaAtendida = 4; });
    await pedirYa();
    await page.click('.sol [data-sol-ok="4"]'); await page.fill("#solNum", "9"); await page.click("#solOk"); await page.waitForTimeout(500);
    ok(!(await page.evaluate(() => document.querySelector("#solDlg").open)) && /ya la atendió otra persona/.test(await page.evaluate(() => document.body.innerText)),
      "si otra tablet ya lo aceptó, la ventana se cierra y lo avisa");

    // ---------------------------------------------------------------- 5) Quien cobra lo enciende o lo apaga
    await page.evaluate(() => lock()); await page.waitForSelector("#pad", { state: "visible", timeout: 6000 });
    await entrar("2222");
    await page.click('#areas [data-area="Feria"]'); await pedirYa();
    ok(/Apagar/.test(await page.textContent(".sol-card [data-sol-modo]")), "quien cobra ve «Apagar» arriba en la Feria con el modo encendido");
    await page.click(".sol-card [data-sol-modo]"); await page.waitForTimeout(300);
    ok(/Apagar los pedidos desde el QR/.test(dialogos.join("|")) && (await page.evaluate(() => window.__modo && window.__modo.p_on)) === false, "pregunta y lo apaga");
    ok(!(await page.$(".sol-card")), "apagado y sin pedidos esperando, la Feria queda como siempre (todas las mesas a la vista)");
    await page.click('#areas [data-area="Clientes"]'); await page.waitForSelector(".sol-cli");
    ok(/apagados/.test(await page.textContent(".sol-cli")) && (await page.textContent(".sol-cli [data-sol-modo]")) === "Encender", "en «Clientes» dice que está apagado y ofrece «Encender»");
    await page.click(".sol-cli [data-sol-modo]"); await page.waitForTimeout(300);
    ok((await page.evaluate(() => window.__modo.p_on)) === true && /encendidos/.test(await page.textContent(".sol-cli")) && (await page.textContent(".sol-cli [data-sol-modo]")) === "Apagar",
      "y lo vuelve a encender desde ahí");
    await page.click('#areas [data-area="Feria"]');
    ok(/Fila 1/.test(await page.textContent(".sol-card")), "encendido, la tarjeta vuelve arriba en la Feria");
    await page.evaluate(() => lock()); await page.waitForSelector("#pad", { state: "visible", timeout: 6000 });
    await page.evaluate(() => { window.__SOL.on = false; });
    await entrar("1111"); await page.click('#areas [data-area="Feria"]'); await pedirYa();
    ok(!(await page.$(".sol-card")), "con el modo apagado y sin pedidos, la mesera ve la Feria como siempre");
    await page.evaluate(() => lock()); await page.waitForSelector("#pad", { state: "visible", timeout: 6000 });
    await page.evaluate(() => { window.__SOL.on = true; });

    // ---------------------------------------------------------------- 6) Caja: buscar por carnet o nombre e «Ir a cobrar»
    await entrar("2222");
    await page.click('#areas [data-area="Clientes"]'); await page.waitForSelector(".clis .cli");
    await page.click("#cliBusca"); await page.keyboard.type("7");
    let vis = await page.$$eval(".clis .cli", (ls) => ls.map((l) => l.innerText.replace(/\s+/g, " ").trim()));
    ok(vis.length === 2 && /Rosa Pérez/.test(vis[0]) && /Luis/.test(vis[1]), "con «7» sale primero quien tiene el carnet 7 y después el pedido #7 (" + vis.map((v) => v.slice(0, 18)).join(" | ") + ")");
    await page.evaluate(() => drawClientes(true)); await page.waitForTimeout(300);
    await page.keyboard.press("Backspace"); await page.keyboard.type("perez");
    vis = await page.$$eval(".clis .cli", (ls) => ls.map((l) => l.innerText.replace(/\s+/g, " ").trim()));
    ok(vis.length === 1 && /Rosa Pérez/.test(vis[0]) && (await page.inputValue("#cliBusca")) === "perez", "por el nombre, sin acentos; y lo escrito no se pierde cuando la lista se actualiza sola");
    await page.fill("#cliBusca", "zzz"); await page.dispatchEvent("#cliBusca", "input");
    ok(/Nadie con «zzz» hoy/.test(await page.textContent("#clisLista")), "si no hay nadie, lo dice");
    await page.fill("#cliBusca", ""); await page.dispatchEvent("#cliBusca", "input");
    ok((await page.$$(".clis .cli")).length === 3 && (await page.$$(".clis .cli-cobrar")).length === 2, "sin buscar están todos; «Ir a cobrar» solo en los abiertos");
    await page.fill("#cliBusca", "rosa"); await page.dispatchEvent("#cliBusca", "input");
    await page.evaluate(() => { const n = document.querySelector("#notice"); if (n) n.classList.remove("show"); });   // (el aviso de la prueba anterior)
    await page.waitForTimeout(600);
    await foto(page, "evento-clientes-buscar.png");
    await page.evaluate(() => { window.__S.orders.push({ id: 201, kind: "mesa", table_id: 107, label: "Rosa Pérez", status: "abierta", service_pct: 10, opened_at: new Date().toISOString(), feria_num: 7 }); });
    await page.click('.cli [data-cli-cobrar="201"]');
    await page.waitForSelector("#orderView:not(.hidden)", { timeout: 6000 });
    ok((await page.evaluate(() => cur.order)) === 201, "«Ir a cobrar» abre su pedido para cobrarle");
    await page.evaluate(() => goTables()); await page.waitForSelector("#tablesView:not(.hidden)");
    await page.click('#areas [data-area="Clientes"]'); await page.waitForSelector(".clis .cli");
    ok((await page.inputValue("#cliBusca")) === "" && (await page.$$(".clis .cli")).length === 3, "al volver, la búsqueda empieza limpia");

    // ---------------------------------------------------------------- 7) En el teléfono (Caja 3) y la tablet vertical, nada se sale
    for (const [nombre, w, h] of [["teléfono chico", 320, 640], ["iPhone", 390, 844], ["tablet vertical", 601, 962]]) {
      await page.setViewportSize({ width: w, height: h });
      for (const zona of ["Feria", "Clientes"]) {
        await page.click('#areas [data-area="' + zona + '"]');
        if (zona === "Feria") { await page.evaluate(() => { window.__SOL.lista = [{ id: 5, codigo: "AB12", nombre: "María Fernanda Rodríguez", tel: true, telefono: "04141234567", subtotal: 38.5, at: new Date().toISOString(), items: [{ dish_id: 11, name: "Tonkotsu", variant: "Gr", option: "", notes: "", qty: 2 }, { dish_id: 31, name: "Bubble Tea", variant: "", option: "Matcha", notes: "", qty: 2 }, { dish_id: 4, name: "Gyozas", variant: "", option: "", notes: "", qty: 1 }, { dish_id: 36, name: "Mochi", variant: "", option: "", notes: "", qty: 3 }] }]; }); await pedirYa(); }
        await page.waitForTimeout(250);
        const r = await page.evaluate(() => {
          const malos = [], doc = document.documentElement;
          if (doc.scrollWidth > doc.clientWidth + 1) malos.push("la página se sale a lo ancho");
          document.querySelectorAll(".sol, .cli").forEach((li) => {
            const rl = li.getBoundingClientRect();
            li.querySelectorAll("button, a, b").forEach((el) => {
              const re = el.getBoundingClientRect();
              if (re.width && (re.right > rl.right + 1 || re.left < rl.left - 1)) malos.push("se sale «" + el.textContent.trim().slice(0, 20) + "»");
            });
            li.querySelectorAll(".sol-ok, .sol-no, .cli-cobrar").forEach((el) => { if (el.getBoundingClientRect().height < 44) malos.push("«" + el.textContent.trim() + "» muy chico para tocarlo"); });
          });
          return malos;
        });
        ok(r.length === 0, "en " + nombre + " (" + w + "×" + h + "), " + zona + ": nada se sale y los botones se tocan fácil" + (r.length ? ": " + Array.from(new Set(r)).join(" | ") : ""));
        if (w === 390) { await page.evaluate(() => window.scrollTo(0, 0)); await foto(page, "evento-" + zona.toLowerCase() + "-telefono.png"); }
      }
    }
    // «Mesa adentro» en el teléfono (Caja 3): la ventana sale como hoja desde abajo y las mesas caben sin salirse
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('#areas [data-area="Feria"]');
    await page.evaluate(() => { window.__SOL.lista = [{ id: 10, codigo: "LUZ1", nombre: "Luz", tel: true, telefono: "04240000000", subtotal: 9, at: new Date().toISOString(),
      items: [{ dish_id: 11, name: "Tonkotsu", variant: "Peq", option: "", notes: "", qty: 1 }, { dish_id: 31, name: "Bubble Tea", variant: "", option: "Taro", notes: "", qty: 1 }] }]; });
    await pedirYa();
    await page.click('.sol [data-sol-ok="10"]'); await page.waitForSelector("#solDlg[open]");
    await page.click("#solDondeMesa"); await page.click('#solMesas [data-sol-mesa="125"]');
    const telf = await page.evaluate(() => {
      const dl = document.querySelector("#solDlg"), r = dl.getBoundingClientRect(), malos = [];
      if (dl.scrollWidth > dl.clientWidth + 1) malos.push("la ventana se sale a lo ancho");
      if (r.top < 0 || r.bottom > window.innerHeight + 1) malos.push("la ventana no cabe en la pantalla");
      dl.querySelectorAll(".sol-donde button, #solMesas button, #solOk, #solCancel").forEach((b) => {
        const e = b.getBoundingClientRect();
        if (e.right > r.right + 1 || e.left < r.left - 1) malos.push("se sale «" + b.textContent.trim().slice(0, 14) + "»");
        if (e.height < 44) malos.push("«" + b.textContent.trim().slice(0, 14) + "» muy chico para tocarlo");
        const t = b.matches("#solMesas button") && b.querySelector("small").getBoundingClientRect();
        if (t && (t.left < e.left + 2 || t.right > e.right - 2)) malos.push("se corta «" + b.textContent.trim() + "» (" + Math.round(t.width) + "/" + Math.round(e.width) + " px)");
      });
      return malos;
    });
    ok(telf.length === 0, "en el iPhone (390×844), «Mesa adentro» cabe y las mesas se tocan fácil" + (telf.length ? ": " + Array.from(new Set(telf)).join(" | ") : ""));
    await fotoQuieta(page, "mesas-4-telefono.png");
    await page.click("#solCancel");
    // ---------------------------------------------------------------- 7b) Lo que escribe el cliente nunca se ejecuta en la tablet
    await page.setViewportSize({ width: 1280, height: 800 });
    const malo = '<img src=x onerror="window.__xss=1">Eve';
    await page.evaluate((m) => {
      window.__SOL.on = true;
      window.__SOL.lista = [{ id: 7, codigo: "XS55", nombre: m, tel: false, telefono: "", subtotal: 3, at: new Date().toISOString(),
        items: [{ dish_id: 4, name: "Gyozas", variant: "", option: "", notes: '<script>window.__xss=2</script><img src=y onerror="window.__xss=3">', qty: 1 }] }];
      window.__CLIS.push({ id: 204, kind: "mesa", n: 12, feria: 25, abierta: false, at: new Date().toISOString(), label: "Feria 9", name: m, tel: null, wa: null, maid: "Yiyi", sin_datos: false });
    }, malo);
    await page.click('#areas [data-area="Feria"]'); await pedirYa(); await page.waitForTimeout(300);
    ok(await page.evaluate(() => !window.__xss && /<img src=x/.test(document.querySelector(".sols .sol").textContent) && !document.querySelector(".sols .sol img")),
      "un nombre con código se ve como texto en la lista y no se ejecuta");
    await page.click('.sol [data-sol-ok="7"]'); await page.waitForSelector("#solDlg[open]");
    ok(await page.evaluate(() => !window.__xss && /<img src=x/.test(document.querySelector("#solTit").textContent) && /<script>/.test(document.querySelector("#solItems").textContent) && !document.querySelector("#solDlg img, #solDlg script")),
      "ni en la ventana de aceptar (nombre y nota)");
    await page.fill("#solNum", "25"); await page.click("#solOk");
    await page.waitForSelector("#orderView:not(.hidden)", { timeout: 6000 }); await page.waitForTimeout(600);
    ok(await page.evaluate(() => !window.__xss && !document.querySelector("#orderView img[src='x'], #orderView img[src='y'], #cliDlg img[src='x']")),
      "ni en su pedido abierto ni en la ventana de sus datos");
    await page.evaluate(() => { document.querySelector("#cliDlg").close(); goTables(); });
    await page.waitForSelector("#tablesView:not(.hidden)");
    await page.click('#areas [data-area="Por cobrar"]'); await page.waitForTimeout(300);
    await page.click('#areas [data-area="Clientes"]'); await page.waitForSelector(".clis .cli");
    await page.evaluate(() => drawClientes(true)); await page.waitForTimeout(500);
    ok(await page.evaluate(() => !window.__xss && /<img src=x/.test(document.querySelector("#clisLista").textContent) && !document.querySelector("#clisLista img[src='x']")),
      "ni en «Por cobrar» ni en «Clientes»: se ve tal cual, como texto");
    ok(errores.length === 0, "sin errores en la tablet" + (errores.length ? ": " + errores.join(" | ") : ""));
  } catch (e) { fallos++; console.log("FALLÓ (error): " + (e && e.stack || e)); }
  await ctx.close();

  // ================================================================ 2) La carta (el teléfono del cliente)
  const carta = async (op) => {
    const c = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 }, deviceScaleFactor: CAPTURAS ? 2 : 1, hasTouch: true, isMobile: true }, op.ctx || {}));
    const q = await c.newPage(), err = [], envios = [];
    q.on("pageerror", (e) => err.push(e.message)); q.on("dialog", (d) => d.accept());
    await q.route("**/config.js", (r) => r.fulfill({ contentType: "application/javascript", body:
      'window.MENU_CONFIG={SUPABASE_URL:"https://krjryvtnzgwwhanmbdrn.supabase.co",SUPABASE_ANON_KEY:"anon",RESTAURANT_NAME:"Ichiraku Ramen",TAGLINE:"Ramen",PRICE_PREFIX:"Ref",CURRENCY:"USD",LOCALE:"es-VE",SERVICE_PERCENT:10,ORDER_ACTIONS:false,WHATSAPP_ORDERS:false,WHATSAPP_NUMBER:""};' }));
    const m = JSON.parse(menu);
    await q.route("https://krjryvtnzgwwhanmbdrn.supabase.co/**", (r) => {
      const u = r.request().url();
      if (u.includes("/rpc/menu_evento")) return r.fulfill({ contentType: "application/json", body: JSON.stringify(op.evento) });
      if (u.includes("/rpc/feria_solicitud_crear")) {
        envios.push(JSON.parse(r.request().postData() || "{}"));
        const resp = op.resp ? op.resp(envios.length) : { status: 200, body: { codigo: "K7MX", nombre: "Dani", subtotal: 23 } };
        if (resp === "red") return r.abort("internetdisconnected");
        if (resp === "colgado") return;   // nunca contesta
        return r.fulfill({ status: resp.status, contentType: "application/json", body: JSON.stringify(resp.body) });
      }
      if (u.includes("/rpc/menu_tasa")) return r.fulfill({ contentType: "application/json", body: JSON.stringify({ rate: 100, date: new Date().toLocaleDateString("en-CA", { timeZone: "America/Caracas" }) }) });
      if (u.includes("/rpc/menu_promos")) return r.fulfill({ contentType: "application/json", body: "[]" });
      return r.fulfill({ contentType: "application/json", body: JSON.stringify(u.includes("/categories") ? m.categories : m.dishes) });
    });
    // un pedido ya armado en el carrito (como lo guarda la carta)
    await q.addInitScript((lineas) => { try { if (!sessionStorage.getItem("__puesto")) { localStorage.setItem("menu-order-v2", JSON.stringify({ hora: Date.now(), lineas: lineas })); sessionStorage.setItem("__puesto", "1"); } } catch (e) {} },
      [{ id: 11, v: "Gr", o: "", n: "sin cebollín", q: 1 }, { id: 31, v: "", o: "Taro", n: "", q: 2 }, { id: 4, v: "", o: "", n: "", q: 1 }]);
    await q.goto("http://localhost:" + PORT + "/index.html"); await q.waitForSelector("#menu article");
    return { c, q, err, envios };
  };
  try {
    // ---------------------------------------------------------------- 8) Encendido: el botón en el carrito, el nombre y la confirmación
    let { c, q, err, envios } = await carta({ evento: true });
    await q.click("#orderbar"); await esperar(q, () => !document.querySelector("#osEvento").hidden);
    ok(/envíaselo a la mesera/.test(await q.textContent("#osFine")), "con el modo evento, el carrito dice que se envía a la mesera");
    await q.evaluate(() => document.querySelector("#orderSheet .body").scrollTo(0, 9999));
    await q.waitForTimeout(450); await foto(q, "evento-carta-carrito.png");
    await q.click("#osEvEnviar"); await esperar(q, () => document.querySelector("#evSheet").open);
    ok(/^4 productos · Ref /.test(await q.textContent("#evResumen")), "la ventana dice cuántos productos y el total (" + await q.textContent("#evResumen") + ")");
    // (26/12) A1 · Imo conversa (Edgar, WhatsApp #726): su carita quieta en el botón del carrito; en la ventana se asoma saludando y
    // celebra con su bandeja (se piden al abrir); el retrato, la barra y la carta de la ventana de juego de antes ya no se piden
    const imos = await q.evaluate(() => ({ prop: document.body.getAttribute("data-prop"), boton: document.querySelector("#osEvEnviar img").getAttribute("src"),
      asoma: document.querySelector(".pa-asoma img").getAttribute("src"), espera: document.querySelector(".pa-espera img").getAttribute("src"),
      fiesta: document.querySelector(".pa-fiesta img").getAttribute("src"),
      viejas: Array.from(document.querySelectorAll(".ev-jugador img, #evCarga .ev-retrato img, #evListo > .ev-fiesta img")).filter((i) => i.getAttribute("src")).length }));
    ok(imos.prop === "a1" && imos.boton === "assets/imo/imo-cara-quieta.webp" && imos.asoma === "assets/imo/imo-saludo.webp" && imos.espera === "assets/imo/imo-bandeja.webp" &&
      imos.fiesta === "assets/imo/imo-bandeja.webp" && imos.viejas === 0,
      "Imo: su carita quieta en el botón; en la ventana se asoma saludando y celebra con su bandeja; lo de antes no se pide (" + JSON.stringify(imos) + ")");
    ok(await q.evaluate(() => getComputedStyle(document.querySelector(".pa-asoma")).display === "block" && /^¡Hola! ¿Cómo te llamo\?$/.test(document.querySelector("#paGlobo").textContent) &&
      getComputedStyle(document.querySelector("#evForm .ev-jugador")).display === "none" && getComputedStyle(document.querySelector(".ev-barra-juego")).display === "none"),
      "Imo se asoma por el borde y pregunta «¡Hola! ¿Cómo te llamo?» (sin la barra ni el retrato de la ventana de juego)");
    ok(await q.evaluate(() => document.activeElement && document.activeElement.id === "evNombre"), "el cursor queda en «Tu nombre»");
    await q.waitForTimeout(450); await foto(q, "evento-carta-nombre.png");
    await q.click("#evEnviar");
    ok(/Escribe tu nombre/.test(await q.textContent("#evErr")) && envios.length === 0 && /me falta tu nombre/.test(await q.textContent("#paGlobo")),
      "sin nombre no se envía (lo pide, e Imo: «Psst… me falta tu nombre»)");
    await q.fill("#evNombre", "  Dani  "); await esperar(q, () => /^¡Mucho gusto, Dani! ✦$/.test(document.querySelector("#paGlobo").textContent));
    ok(true, "al escribir su nombre, Imo le contesta «¡Mucho gusto, Dani! ✦»");
    await q.fill("#evTel", "0414 12"); await q.click("#evEnviar");
    ok(/incompleto/.test(await q.textContent("#evErr")) && envios.length === 0, "un teléfono incompleto tampoco");
    await q.waitForTimeout(700);
    ok((await q.textContent("#paGlobo")) === "Revisa tu número, porfa.", "e Imo dice «Revisa tu número, porfa.» (lo que iba a contestar al teclear no lo tapa)");
    await q.fill("#evTel", "0414 1234567");
    ok((await q.textContent("#evErr")) === "", "al corregir se borra el aviso");
    await esperar(q, () => /^¡Anotado! Te escribo por WhatsApp/.test(document.querySelector("#paGlobo").textContent));
    ok(true, "con el teléfono completo, Imo dice «¡Anotado! Te escribo por WhatsApp cuando esté listo.»");
    await q.waitForTimeout(450); await foto(q, "evento-carta-imo-contesta.png");
    await q.fill("#evTel", "0414 1234567 "); await q.click("#evEnviar");
    ok((await q.textContent("#paGlobo")) === "¡Voy volando con la mesera!", "al enviar, Imo dice «¡Voy volando con la mesera!»");
    await esperar(q, () => !document.querySelector("#evCarga").hidden);
    ok(await q.evaluate(() => document.querySelector("#evForm").hidden && document.querySelector("#paEsperaTxt").textContent === "Imo va volando con la mesera…" &&
      document.querySelector(".pa-asoma").classList.contains("agacha") && getComputedStyle(document.querySelector("#evCarga .ev-barra")).display === "none" &&
      getComputedStyle(document.querySelector(".pa-espera")).display === "block"),
      "se agacha y sale la tarjetita «Imo va volando con la mesera…» (sin la barra de antes)");
    await foto(q, "evento-carta-imo-enviando.png");
    await esperar(q, () => !document.querySelector("#evListo").hidden);
    ok(await q.evaluate(() => { const i = document.querySelector(".pa-fiesta img"); return i.complete && i.naturalWidth > 0 && document.querySelector("#evCarga").hidden &&
      getComputedStyle(document.querySelector("#evListo .ev-cinta")).display === "none" && (document.querySelector("#paGlobo").textContent === "¡Voy volando con la mesera!"); }),
      "y después Imo celebra con su bandeja (sin la cinta «¡Pedido entregado!» de antes; lo que iba a contestar al teclear no la tapó)");
    const e0 = envios[0] || {};
    ok(envios.length === 1 && e0.p_nombre === "Dani" && e0.p_telefono === "0414 1234567" &&
      JSON.stringify(e0.p_items) === JSON.stringify([{ dish_id: 11, variant: "Gr", option: "", notes: "sin cebollín", qty: 1 }, { dish_id: 31, variant: "", option: "Taro", notes: "", qty: 2 }, { dish_id: 4, variant: "", option: "", notes: "", qty: 1 }]),
      "manda el pedido con el plato, el tamaño, el sabor, la nota y la cantidad, el nombre y el teléfono");
    ok((await q.textContent("#evListoTit")) === "¡Listo, Dani!" && (await q.textContent("#evCodigo")) === "K7MX" && (await q.textContent("#evListo .ev-cod-txt")) === "Tu código",
      "confirma con su nombre y su código («¡Listo, Dani!» · «Tu código»)");
    ok((await q.textContent("#pa1Dice")) === "¡Listo, Dani! La mesera ya tiene tu pedido.", "e Imo le dice «¡Listo, Dani! La mesera ya tiene tu pedido.»");
    ok(/Tonkotsu/.test(await q.textContent("#evLineas")) && /Taro/.test(await q.textContent("#evLineas")), "y le muestra lo que mandó");
    ok(await q.evaluate(() => !document.body.classList.contains("has-order") && !localStorage.getItem("menu-order-v2")), "el carrito queda vacío (no se manda dos veces)");
    ok(await q.evaluate(() => { const y = JSON.parse(localStorage.getItem("menu-ev-yo") || "null"); return !!y && y.n === "Dani" && y.t === "0414 1234567" &&
      y.d === new Date(Date.now() - 9 * 36e5).toISOString().slice(0, 10) && localStorage.getItem("menu-ev-nombre") === null && localStorage.getItem("menu-ev-tel") === null; }),
      "este teléfono recuerda su nombre y su teléfono, con la fecha de hoy (solo vale ese día)");
    await q.waitForTimeout(450); await foto(q, "evento-carta-listo.png");
    await esperar(q, () => document.querySelector("#pa1Dice").textContent === "Quédate cerca: te va a llamar por tu nombre.", null, 6000);
    ok(true, "y después Imo le va diciendo lo que sigue («Quédate cerca: te va a llamar por tu nombre.»)");
    await q.click("#evEnviar");
    ok(await q.evaluate(() => !document.querySelector("#evSheet").open), "«Volver a la carta» cierra");
    const dice = await q.textContent("#pa1Dice"); await q.waitForTimeout(4200);
    ok((await q.textContent("#pa1Dice")) === dice, "con la ventana cerrada, Imo deja de cambiar lo que dice");
    ok(err.length === 0, "sin errores en la carta" + (err.length ? ": " + err.join(" | ") : ""));
    await c.close();

    // el nombre queda recordado en ese teléfono; el servidor frena y la carta lo dice; sin red también
    ({ c, q, err, envios } = await carta({ evento: true, resp: (n) => n === 1 ? { status: 400, body: { message: "Hay muchos pedidos en este momento: intenta en un minuto o pídelo con la mesera" } } : "red" }));
    await q.evaluate(() => localStorage.setItem("menu-ev-yo", JSON.stringify({ n: "Dani", t: "", d: new Date(Date.now() - 9 * 36e5).toISOString().slice(0, 10) })));
    await q.click("#orderbar"); await esperar(q, () => !document.querySelector("#osEvento").hidden);
    await q.click("#osEvEnviar"); await esperar(q, () => document.querySelector("#evSheet").open);
    ok((await q.inputValue("#evNombre")) === "Dani", "en el mismo teléfono, su nombre ya viene escrito");
    ok(await q.evaluate(() => !document.querySelector("#evNoSoy").hidden && getComputedStyle(document.querySelector("#evNoSoy")).display !== "none" &&
      document.querySelector("#paGlobo").textContent === "¡Hola otra vez, Dani! ¿Lo enviamos?"), "con el nombre del mismo día: «¡Hola otra vez, Dani!» y el botón «No soy yo»");
    await q.click("#evEnviar"); await esperar(q, () => document.querySelector("#evErr").textContent !== "");
    ok(/Hay muchos pedidos/.test(await q.textContent("#evErr")) && await q.evaluate(() => document.body.classList.contains("has-order")), "si el servidor frena, lo dice y el pedido sigue en el carrito");
    ok(await q.evaluate(() => document.querySelector("#paGlobo").textContent === "¡Cuánta gente! Probemos en un minuto." && !document.querySelector(".pa-asoma").classList.contains("agacha") &&
      !document.querySelector("#paGlobo").classList.contains("fuera") && !document.querySelector("#evForm").hidden), "e Imo sigue asomada: «¡Cuánta gente! Probemos en un minuto.»");
    await q.click("#evEnviar"); await esperar(q, () => /conexión/.test(document.querySelector("#evErr").textContent));
    ok((await q.textContent("#paGlobo")) === "Uy, no salió. ¿Probamos otra vez?", "sin internet: «No se pudo enviar: revisa tu conexión» (e Imo: «Uy, no salió. ¿Probamos otra vez?»)");
    ok(err.length === 0, "sin errores en la carta (con fallas)" + (err.length ? ": " + err.join(" | ") : ""));
    await c.close();

    // (26/12) lo recordado vale solo ese día (Edgar, WhatsApp #745: en un teléfono que usan varios salían los datos del anterior)
    // · lo guardado antes, sin fecha, no aparece y se borra
    ({ c, q, err, envios } = await carta({ evento: true }));
    await q.evaluate(() => { localStorage.setItem("menu-ev-nombre", "Sol"); localStorage.setItem("menu-ev-tel", "0414 7654321"); });
    await q.click("#orderbar"); await esperar(q, () => !document.querySelector("#osEvento").hidden);
    await q.click("#osEvEnviar"); await esperar(q, () => document.querySelector("#evSheet").open);
    ok(await q.evaluate(() => document.querySelector("#evNombre").value === "" && document.querySelector("#evTel").value === "" && document.querySelector("#evNoSoy").hidden &&
      localStorage.getItem("menu-ev-nombre") === null && localStorage.getItem("menu-ev-tel") === null && /^¡Hola! ¿Cómo te llamo\?$/.test(document.querySelector("#paGlobo").textContent)),
      "lo guardado antes (sin fecha) no aparece y se borra; Imo pregunta «¡Hola! ¿Cómo te llamo?»");
    ok(err.length === 0, "sin errores en la carta (lo de antes)" + (err.length ? ": " + err.join(" | ") : ""));
    await c.close();
    // · lo de otro día tampoco
    ({ c, q, err, envios } = await carta({ evento: true }));
    await q.evaluate(() => localStorage.setItem("menu-ev-yo", JSON.stringify({ n: "Sol", t: "0414 7654321", d: new Date(Date.now() - 33 * 36e5).toISOString().slice(0, 10) })));
    await q.click("#orderbar"); await esperar(q, () => !document.querySelector("#osEvento").hidden);
    await q.click("#osEvEnviar"); await esperar(q, () => document.querySelector("#evSheet").open);
    ok(await q.evaluate(() => document.querySelector("#evNombre").value === "" && document.querySelector("#evTel").value === "" && document.querySelector("#evNoSoy").hidden &&
      localStorage.getItem("menu-ev-yo") === null), "lo recordado de otro día no aparece y se borra");
    await c.close();
    // · «No soy yo» lo borra al momento y deja el formulario en blanco
    ({ c, q, err, envios } = await carta({ evento: true }));
    await q.evaluate(() => localStorage.setItem("menu-ev-yo", JSON.stringify({ n: "Sol", t: "0414 7654321", d: new Date(Date.now() - 9 * 36e5).toISOString().slice(0, 10) })));
    await q.click("#orderbar"); await esperar(q, () => !document.querySelector("#osEvento").hidden);
    await q.click("#osEvEnviar"); await esperar(q, () => document.querySelector("#evSheet").open);
    ok((await q.inputValue("#evNombre")) === "Sol" && (await q.inputValue("#evTel")) === "0414 7654321", "lo del mismo día sí viene escrito (nombre y teléfono)");
    await q.waitForTimeout(450); await foto(q, "evento-carta-no-soy-yo.png");
    await q.click("#evNoSoy");
    ok(await q.evaluate(() => document.querySelector("#evNombre").value === "" && document.querySelector("#evTel").value === "" && document.querySelector("#evNoSoy").hidden &&
      localStorage.getItem("menu-ev-yo") === null && /^¡Hola! ¿Cómo te llamo\?$/.test(document.querySelector("#paGlobo").textContent) &&
      document.activeElement && document.activeElement.id === "evNombre"), "«No soy yo» borra el nombre y el teléfono, Imo pregunta «¡Hola! ¿Cómo te llamo?» y el cursor va a «Tu nombre»");
    await q.fill("#evNombre", "Rin");
    ok(await q.evaluate(() => document.querySelector("#evNoSoy").hidden), "al escribir, «No soy yo» no vuelve");
    ok(err.length === 0, "sin errores en la carta («No soy yo»)" + (err.length ? ": " + err.join(" | ") : ""));
    await c.close();

    // apagado en la caja mientras el cliente arma su pedido: lo dice y el botón se va
    ({ c, q, err, envios } = await carta({ evento: true, resp: () => ({ status: 400, body: { message: "Por ahora el pedido se hace con la mesera" } }) }));
    await q.click("#orderbar"); await esperar(q, () => !document.querySelector("#osEvento").hidden);
    await q.click("#osEvEnviar"); await esperar(q, () => document.querySelector("#evSheet").open);
    await q.fill("#evNombre", "Dani"); await q.click("#evEnviar"); await esperar(q, () => document.querySelector("#evErr").textContent !== "");
    ok(/se hace con la mesera/.test(await q.textContent("#evErr")) && await q.evaluate(() => document.querySelector("#osEvento").hidden), "si lo apagaron, lo dice y el carrito vuelve a ser como siempre");
    ok((await q.textContent("#paGlobo")) === "¡Llama a la mesera! Ella te lo anota.", "e Imo: «¡Llama a la mesera! Ella te lo anota.»");
    await c.close();

    // un nombre muy largo no da error: se manda hasta la palabra que cabe (como lo guarda la base, 40 letras)
    ({ c, q, err, envios } = await carta({ evento: true }));
    await q.click("#orderbar"); await esperar(q, () => !document.querySelector("#osEvento").hidden);
    await q.click("#osEvEnviar"); await esperar(q, () => document.querySelector("#evSheet").open);
    await q.fill("#evNombre", "María Alejandra de los Ángeles Rodríguez Pérez"); await q.click("#evEnviar");
    await esperar(q, () => !document.querySelector("#evListo").hidden);
    ok(envios.length === 1 && envios[0].p_nombre === "María Alejandra de los Ángeles Rodríguez", "un nombre muy largo no da error: se manda hasta la palabra que cabe (" + (envios[0] || {}).p_nombre + ")");
    await c.close();
    // si la red se cuelga, no se queda en «Enviando…»: avisa, el botón vuelve y el pedido sigue en el carrito
    ({ c, q, err, envios } = await carta({ evento: true, resp: () => "colgado" }));
    await q.click("#orderbar"); await esperar(q, () => !document.querySelector("#osEvento").hidden);
    await q.click("#osEvEnviar"); await esperar(q, () => document.querySelector("#evSheet").open);
    // (los 25 s de espera, en 0,4 s para la prueba)
    await q.evaluate(() => { const st = window.setTimeout; window.setTimeout = function (f, ms) { return st.call(window, f, ms === 25000 ? 400 : ms); }; });
    await q.fill("#evNombre", "Dani"); await q.click("#evEnviar");
    await esperar(q, () => /conexión/.test(document.querySelector("#evErr").textContent), null, 6000);
    ok(await q.evaluate(() => { const b = document.querySelector("#evEnviar"); return !b.disabled && b.textContent === "Enviar pedido" && document.body.classList.contains("has-order") &&
      !document.querySelector("#evForm").hidden && !document.querySelector(".pa-asoma").classList.contains("agacha"); }),
      "si la red se cuelga, avisa «revisa tu conexión», el botón vuelve, Imo se vuelve a asomar y el pedido sigue en el carrito");
    ok(err.length === 0, "sin errores en la carta (nombre largo y red colgada)" + (err.length ? ": " + err.join(" | ") : ""));
    await c.close();

    // ---------------------------------------------------------------- 9) Apagado: el carrito como siempre
    ({ c, q, err, envios } = await carta({ evento: false }));
    await q.click("#orderbar"); await q.waitForTimeout(600);
    ok(await q.evaluate(() => document.querySelector("#osEvento").hidden && /díselo al mesonero/.test(document.querySelector("#osFine").textContent)), "con el modo evento apagado, el carrito queda como siempre");
    await c.close();

    // si el teléfono pide menos movimiento, Imo sale quieta (y el pedido llega igual)
    ({ c, q, err, envios } = await carta({ evento: true, ctx: { reducedMotion: "reduce" } }));
    await q.click("#orderbar"); await esperar(q, () => !document.querySelector("#osEvento").hidden);
    await q.click("#osEvEnviar"); await esperar(q, () => document.querySelector("#evSheet").open);
    await q.fill("#evNombre", "Dani"); await q.click("#evEnviar"); await esperar(q, () => !document.querySelector("#evListo").hidden);
    const quietas = await q.evaluate(() => Array.from(document.querySelectorAll("#evSheet img[data-imo]")).map((i) => i.getAttribute("src")).filter(Boolean));
    ok(quietas.length === 3 && quietas.every((s) => /-quieta\.webp$/.test(s)) && envios.length === 1, "con «menos movimiento» Imo sale quieta y el pedido llega (" + quietas.join(", ") + ")");
    ok(err.length === 0, "sin errores en la carta (menos movimiento)" + (err.length ? ": " + err.join(" | ") : ""));
    await c.close();

    // ---------------------------------------------------------------- 10) De noche (modo oscuro) se lee bien
    ({ c, q, err, envios } = await carta({ evento: true, ctx: { colorScheme: "dark" } }));
    await q.click("#orderbar"); await esperar(q, () => !document.querySelector("#osEvento").hidden);
    await q.click("#osEvEnviar"); await esperar(q, () => document.querySelector("#evSheet").open);
    const oscuro = await q.evaluate(() => { const i = document.querySelector("#evNombre"), s = getComputedStyle(i); return [s.backgroundColor, s.color, getComputedStyle(document.querySelector("#evTitle")).color]; });
    ok(oscuro[0] !== "rgb(255, 255, 255)" && /^rgb\(2[0-9]{2}/.test(oscuro[1]) && oscuro[2] === "rgb(243, 240, 255)",
      "en modo oscuro la casilla del nombre es oscura con letra clara, y el título también se lee (" + oscuro.join(" / ") + ")");
    await q.waitForTimeout(450); await foto(q, "evento-carta-oscuro.png");
    await q.fill("#evNombre", "Dani"); await q.click("#evEnviar"); await esperar(q, () => !document.querySelector("#evListo").hidden);
    const tit = await q.evaluate(() => [getComputedStyle(document.querySelector("#evListoTit")).color, getComputedStyle(document.querySelector("#evTxt")).color,
      getComputedStyle(document.querySelector("#evSheet")).backgroundColor, getComputedStyle(document.querySelector("#pa1Dice")).backgroundColor]);
    ok(tit[0] === "rgb(243, 240, 255)" && tit[1] === "rgb(243, 240, 255)" && tit[2] === "rgb(18, 28, 69)" && tit[3] === "rgb(255, 255, 255)",
      "de noche la confirmación va en letra clara sobre la hoja azul noche, y el globo de Imo sigue blanco (" + tit.join(" / ") + ")");
    await q.waitForTimeout(1200); await foto(q, "evento-carta-oscuro-listo.png");
    await c.close();
  } catch (e) { fallos++; console.log("FALLÓ (error): " + (e && e.stack || e)); }

  await browser.close(); server.close();
  console.log(fallos ? fallos + " FALLARON" : "TODAS LAS PRUEBAS DEL MODO EVENTO (TABLET Y CARTA) PASARON");
  process.exit(fallos ? 1 : 0);
})();
