// Edgar (19/12): «alojemos ese número en una sección de la tablet, junto a las demás zonas… así yo puedo llamar fácilmente desde
// el teléfono al solo presionar el número, ya sea normal o WhatsApp». Y al abrir un para llevar se pide el teléfono.
// Nombres y teléfonos inventados. Uso: node pruebas-navegador/clientes-telefono.js [carpeta para capturas]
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
// Hora de Caracas de hoy (UTC−4) → instante ISO
const hoy = new Date(Date.now() - 4 * 3600e3).toISOString().slice(0, 10);
const a = (hhmm) => new Date(hoy + "T" + hhmm + ":00-04:00").toISOString();
const CLIS = [
  { id: 101, kind: "llevar", n: 3, feria: null, abierta: true, at: a("14:45"), label: "Para llevar: Dani", name: "Dani", tel: "0424 000 0000", wa: "584240000000", maid: "Euka", sin_datos: false },
  { id: 102, kind: "mesa", n: 5, feria: 12, abierta: true, at: a("14:30"), label: "Feria 4", name: "Rosa Pérez", tel: "0416 555 0001", wa: "584165550001", maid: "Yiyi", sin_datos: false },
  { id: 103, kind: "llevar", n: 6, feria: null, abierta: true, at: a("14:20"), label: "Para llevar: Carlos", name: "Carlos", tel: null, wa: null, maid: "Euka", sin_datos: false },
  { id: 104, kind: "delivery", n: 2, feria: null, abierta: true, at: a("13:50"), label: "Delivery: Luis Contreras", name: "Luis Contreras", tel: "0412 222 0002", wa: "584122220002", maid: "Cajera", sin_datos: false },
  { id: 105, kind: "delivery", n: 4, feria: null, abierta: true, at: a("14:05"), label: "Yummy 2", name: null, tel: null, wa: null, maid: "Cajera", sin_datos: false },
  { id: 106, kind: "mesa", n: 1, feria: 7, abierta: false, at: a("12:10"), label: "Feria 2", name: null, tel: null, wa: null, maid: "Alex", sin_datos: true },
  { id: 107, kind: "llevar", n: 2, feria: null, abierta: false, at: a("12:35"), label: "Para llevar: María Fernanda Rodríguez", name: "María Fernanda Rodríguez", tel: "0414 123 4567", wa: "584141234567", maid: "Alex", sin_datos: false },
];
(async () => {
  await new Promise((r) => server.listen(0, r)); const PORT = server.address().port;
  const browser = await chromium.launch();
  const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
  // La base falsa de siempre, con «Clientes» y el teléfono del para llevar de esta prueba
  const extra = ";(function(){window.__CLIS=" + JSON.stringify(CLIS) + ";window.__llamadas=[];var cc=window.supabase.createClient;window.supabase.createClient=function(){var c=cc.apply(this,arguments),rpc=c.rpc;" +
    "c.rpc=function(n,a){window.__llamadas.push(n);" +
    "if(n==='pos_clientes_hoy'){ var e=window.__S.staff.find(function(x){return x.id===a.p_emp}); if(!e||!e.cc) return Promise.resolve({data:null,error:{message:'No tienes permiso para cobrar. Pídele a una cajera autorizada.'}}); return Promise.resolve({data:JSON.parse(JSON.stringify(window.__CLIS)),error:null}); }" +
    "if(n==='pos_set_phone'){ window.__tel=a; var d=String(a.p_phone).replace(/\\D/g,''); if(d.length<10) return Promise.resolve({data:null,error:{message:'Ese teléfono está incompleto'}});" +
    " var o=window.__S.orders.find(function(x){return x.id===a.p_order}); if(o) o.phone=d; var c2=window.__CLIS.find(function(x){return x.id===a.p_order}); var t=d.slice(0,4)+' '+d.slice(4,7)+' '+d.slice(7); if(c2){c2.tel=t;c2.wa='58'+d.slice(1);}" +
    " return Promise.resolve({data:t,error:null}); }" +
    "return rpc.call(c,n,a);};return c;};})();";
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: CAPTURAS ? 2 : 1 });
  await ctx.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8") + extra }));
  await ctx.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
  // WhatsApp Web de mentira (la prueba no sale a internet)
  await ctx.route("https://web.whatsapp.com/**", (r) => r.fulfill({ contentType: "text/html", body: "<!doctype html><title>WhatsApp</title><p>chat</p>" }));
  const page = await ctx.newPage(), errores = []; page.on("pageerror", (e) => errores.push(e.message));
  const foto = async (nombre) => { if (CAPTURAS) await page.screenshot({ path: path.join(CAPTURAS, nombre) }); };
  const entrar = async (pin) => {
    for (const k of pin) await page.click(`#pad [data-k="${k}"]`);
    await page.waitForSelector("#tablesView:not(.hidden)", { timeout: 6000 });
    await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
  };
  try {
    await page.goto("http://localhost:" + PORT + "/pos.html");
    await page.fill("#devEmail", "tablet@ejemplo.test"); await page.fill("#devPass", "x"); await page.click("#device button");

    // ---------------------------------------------------------------- 1) Quien no cobra no ve «Clientes»
    await entrar("1111");
    ok(!(await page.$('#areas [data-area="Clientes"]')), "una mesera que no cobra no ve la pestaña «Clientes» (los teléfonos van completos)");
    await page.evaluate(() => lock());
    await page.waitForSelector("#pad", { state: "visible", timeout: 6000 });

    // ---------------------------------------------------------------- 2) La cajera sí, junto a las demás zonas
    await entrar("2222");
    const zonas = await page.$$eval("#areas [data-area]", (bs) => bs.map((b) => b.dataset.area));
    ok(zonas.indexOf("Clientes") === zonas.indexOf("Delivery") + 1 && zonas.indexOf("Clientes") < zonas.indexOf("Por cobrar"),
      "quien cobra ve «Clientes» junto a las zonas, después de Delivery (" + zonas.join(", ") + ")");
    await page.click('#areas [data-area="Clientes"]');
    await page.waitForSelector(".clis-card .cli", { timeout: 6000 }); await page.waitForTimeout(200);
    const filas = await page.$$eval(".clis .cli", (ls) => ls.map((l) => l.innerText.replace(/\s+/g, " ").trim()));
    ok(filas.length === 7 && /^#3 Dani Para llevar · pidió a las 2:45 pm · Euka 0424 000 0000 WhatsApp Ir a cobrar$/.test(filas[0]),
      "cada pedido sale como Edgar lo pidió: «#3 · Dani · pidió a las 2:45 pm · 0424 000 0000» (" + filas[0] + ")");
    // (Edgar, 19/12: se confundían la «Orden #» y el número que se le entrega al cliente: en la Feria va en grande solo el N.º)
    ok(/^N\.º 12 Rosa Pérez Feria 4 · pidió a las 2:30 pm · Yiyi 0416 555 0001/.test(filas[1]) && !/#\d/.test(filas[1]),
      "la Feria con el número que tiene el cliente (N.º 12) en grande, sin la «Orden #», y la maid (" + filas[1] + ")");
    ok(/Yummy/.test(filas.join("|")) && /No dejó sus datos/.test(filas.join("|")) && /cobrado/.test(filas[6]), "Yummy, la Feria sin datos y lo ya cobrado también salen");
    const tel = await page.$eval(".cli .cli-tel", (el) => ({ href: el.getAttribute("href"), txt: el.textContent.trim() }));
    const wa = await page.$eval(".cli .cli-wa", (el) => ({ href: el.getAttribute("href"), target: el.getAttribute("target"), rel: el.getAttribute("rel") }));
    ok(tel.href === "tel:+584240000000" && tel.txt === "0424 000 0000", "tocar el número llama (tel:+58 424…)");
    const frase = (h) => decodeURIComponent((h.split(/[?&]text=/)[1] || "").replace(/&.*$/, ""));
    ok(wa.href.indexOf("https://web.whatsapp.com/send?phone=584240000000&text=") === 0 && wa.target === "ichiraku-whatsapp" && !wa.rel,
      "en una PC, «WhatsApp» abre el chat directo en WhatsApp Web (" + wa.href.slice(0, 60) + "…)");
    ok(frase(wa.href) === "¡Hola, Dani! 🍜 Tu pedido #3 de Ichiraku Ramen ya está listo. Puedes pasar a retirarlo cuando quieras. ¡Arigato!",
      "el chat abre con la frase ya escrita, con el nombre y el número de orden: «" + frase(wa.href) + "»");
    const otras = await page.$$eval(".cli .cli-wa", (as) => as.map((x) => decodeURIComponent((x.getAttribute("href").split(/[?&]text=/)[1] || "").replace(/&.*$/, ""))));
    ok(otras.some((t) => t === "¡Hola, Rosa! 🍜 Tu pedido #5 (número 12) de Ichiraku Ramen ya está listo. Puedes pasar a retirarlo cuando quieras. ¡Arigato!")
       && otras.some((t) => t === "¡Hola, Luis! 🛵 Tu pedido #2 de Ichiraku Ramen ya va en camino. ¡Arigato por preferirnos!")
       && otras.some((t) => /^¡Hola, María! 🍜 Tu pedido #2 de/.test(t)),
      "la Feria lleva su número, el delivery dice «va en camino» y de un nombre largo solo va el primero");
    await page.evaluate(() => { WA_FRASE = "corta"; cliHtml = ""; pintarClientes(); });
    ok(frase(await page.$eval(".cli .cli-wa", (el) => el.getAttribute("href"))) === "Hola Dani, tu pedido #3 de Ichiraku Ramen está listo para retirar.", "la frase corta también sale bien");
    await page.evaluate(() => { WA_FRASE = "calida"; cliHtml = ""; pintarClientes(); });
    // Dos clientes seguidos: la misma pestaña de WhatsApp Web, no una por cliente
    const antesPag = ctx.pages().length;
    await page.click(".cli:nth-child(1) .cli-wa"); await page.waitForTimeout(400);
    await page.click(".cli:nth-child(2) .cli-wa"); await page.waitForTimeout(400);
    const pags = ctx.pages(), waPag = pags[pags.length - 1];
    ok(pags.length === antesPag + 1 && /phone=584165550001/.test(waPag.url()), "dos clientes seguidos usan la misma pestaña de WhatsApp Web (va al chat del segundo)");
    await waPag.close(); await page.bringToFront();
    const tam = await page.$eval(".cli .cli-tel", (el) => { const r = el.getBoundingClientRect(); return { w: r.width, h: r.height }; });
    ok(tam.h >= 44, "el botón del número es fácil de tocar (" + Math.round(tam.h) + " px de alto)");
    await foto("clientes-pc.png");
    // La PC que usa la app de escritorio: se elige una vez y queda guardado en esa PC
    await page.click('.wa-pc [data-wapc="app"]');
    const app = await page.$eval(".cli .cli-wa", (el) => ({ href: el.getAttribute("href"), target: el.getAttribute("target") }));
    await page.evaluate(() => { cliHtml = ""; pintarClientes(); });
    const guardado = await page.evaluate(() => localStorage.getItem("pos-wa-pc") === "app" && document.querySelector('.wa-pc [data-wapc="app"]').classList.contains("on"));
    ok(app.href.indexOf("whatsapp://send?phone=584240000000&text=%C2%A1Hola") === 0 && !app.target && guardado, "con «App de escritorio», WhatsApp abre la app de la PC directo en ese chat, y la PC lo recuerda");
    await page.click('.wa-pc [data-wapc="web"]');
    // La caja principal (el equipo «Caja», Edgar 20/12): abre la app de escritorio sin que nadie la elija, aunque antes quedara
    // guardado WhatsApp Web; si después eligen WhatsApp Web en esa PC, se queda así. Otra PC (Caja 2) sigue con WhatsApp Web.
    const nombreAntes = await page.evaluate(() => localStorage.getItem("pos-equipo"));
    await page.evaluate(() => { localStorage.setItem("pos-equipo", "Caja"); localStorage.setItem("pos-wa-pc", "web"); localStorage.removeItem("pos-wa-pc-v2"); cliHtml = ""; pintarClientes(); });
    const caja = await page.evaluate(() => ({ href: document.querySelector(".cli .cli-wa").getAttribute("href"), on: document.querySelector('.wa-pc [data-wapc="app"]').classList.contains("on") }));
    ok(caja.href.indexOf("whatsapp://send?phone=584240000000&text=%C2%A1Hola") === 0 && caja.on,
      "en la caja principal, «WhatsApp» abre la app de escritorio sin tocar nada, aunque antes quedara WhatsApp Web");
    await page.click('.wa-pc [data-wapc="web"]');
    await page.evaluate(() => { cliHtml = ""; pintarClientes(); });
    ok((await page.$eval(".cli .cli-wa", (el) => el.getAttribute("href"))).indexOf("https://web.whatsapp.com/send?phone=584240000000") === 0,
      "si en la caja principal eligen «WhatsApp Web», se queda así");
    await page.evaluate(() => { localStorage.setItem("pos-equipo", "Caja 2"); localStorage.removeItem("pos-wa-pc"); localStorage.removeItem("pos-wa-pc-v2"); cliHtml = ""; pintarClientes(); });
    ok((await page.$eval(".cli .cli-wa", (el) => el.getAttribute("href"))).indexOf("https://web.whatsapp.com/send?phone=584240000000") === 0,
      "otra PC (Caja 2) sigue con WhatsApp Web hasta que elija");
    await page.evaluate((n) => { if (n == null) localStorage.removeItem("pos-equipo"); else localStorage.setItem("pos-equipo", n); localStorage.removeItem("pos-wa-pc"); cliHtml = ""; pintarClientes(); }, nombreAntes);

    // La lista no se vuelve a dibujar si no cambió (así no se pierde un toque mientras la tablet se actualiza)
    await page.evaluate(() => { document.querySelector(".cli-tel").__marca = 1; drawTables(); drawTables(); });
    ok(await page.evaluate(() => document.querySelector(".cli-tel").__marca === 1), "al actualizarse la pantalla, la lista no se redibuja si nada cambió");

    // ---------------------------------------------------------------- 3) Anotar el teléfono de un para llevar sin teléfono
    await page.click('.cli [data-cli-tel="103"]');
    await page.waitForSelector("#askDlg[open]"); await page.fill("#askInput", "0414 987 6543"); await page.click("#askOk");
    await page.waitForFunction(() => /0414 987 6543/.test(document.querySelector(".clis").innerText), null, { timeout: 6000 });
    ok(await page.evaluate(() => window.__tel && window.__tel.p_order === 103), "«Anotar teléfono» lo guarda en ese pedido y la lista se actualiza");

    // ---------------------------------------------------------------- 4) Nuevo para llevar: nombre y teléfono
    await page.click('#areas [data-area="Para llevar"]'); await page.click("#newTogo");
    await page.waitForSelector("#togoDlg[open]");
    await page.fill("#tgName", "Pedro"); await page.fill("#tgPhone", "0424 12");
    await page.click("#tgOk");
    ok(/incompleto/.test(await page.textContent("#tgErr")) && await page.$("#togoDlg[open]"), "un teléfono incompleto no deja abrir el pedido (avisa)");
    await page.fill("#tgPhone", "0424-555.1234");
    ok((await page.textContent("#tgErr")) === "", "al corregir el teléfono, el aviso se borra");
    await page.click("#tgOk");
    await page.waitForSelector("#orderView:not(.hidden)", { timeout: 6000 });
    const abierto = await page.evaluate(() => { const o = window.__S.orders[window.__S.orders.length - 1]; return { label: o.label, phone: o.phone, tel: window.__tel }; });
    ok(abierto.label === "Pedro" && abierto.phone === "04245551234" && abierto.tel.p_phone === "0424-555.1234", "al abrir el para llevar queda el nombre y el teléfono en el pedido");
    const orden = await page.evaluate(() => window.__llamadas.filter((n) => n === "pos_open" || n === "pos_set_phone" || n === "pos_order").slice(-3).join(","));
    ok(/^pos_open,pos_set_phone,pos_order/.test(orden), "primero se guarda el teléfono y después se abre el pedido (al cobrar ya está): " + orden);
    // Sin teléfono también se abre (como antes)
    await page.click("#back"); await page.waitForSelector("#tablesView:not(.hidden)");
    await page.click('#areas [data-area="Para llevar"]'); await page.click("#newTogo"); await page.waitForSelector("#togoDlg[open]");
    const antes = await page.evaluate(() => window.__llamadas.filter((n) => n === "pos_set_phone").length);
    await page.fill("#tgName", "Sin teléfono"); await page.click("#tgOk");
    await page.waitForSelector("#orderView:not(.hidden)", { timeout: 6000 });
    ok(await page.evaluate((n) => window.__llamadas.filter((x) => x === "pos_set_phone").length === n, antes), "sin teléfono el pedido se abre igual, sin pedir nada más");
    await page.click("#back"); await page.waitForSelector("#tablesView:not(.hidden)");

    // ---------------------------------------------------------------- 5) En el teléfono (iPhone de Edgar) y la tablet vertical
    await page.waitForFunction(() => !document.getElementById("toast").classList.contains("show"), null, { timeout: 6000 });
    // (desde aquí, el navegador se presenta como un teléfono: así lo ve el iPhone de Edgar o una tablet)
    await page.evaluate(() => { Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" }); cliHtml = ""; });
    await page.click('#areas [data-area="Clientes"]'); await page.waitForSelector(".clis .cli");
    const waTel = await page.$eval(".cli .cli-wa", (el) => ({ href: el.getAttribute("href"), target: el.getAttribute("target") }));
    ok(waTel.href.indexOf("https://wa.me/584240000000?text=%C2%A1Hola%2C%20Dani") === 0 && waTel.target === "_blank" && !(await page.$(".wa-pc")), "en el teléfono, «WhatsApp» abre la app (wa.me) y no sale la opción de la PC");
    for (const [nombre, w, h] of [["teléfono chico", 320, 640], ["teléfono", 360, 740], ["iPhone", 390, 844], ["teléfono grande", 430, 932], ["tablet vertical", 601, 962]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.click('#areas [data-area="Clientes"]'); await page.waitForSelector(".clis .cli"); await page.waitForTimeout(250);
      const r = await page.evaluate(() => {
        const malos = [], doc = document.documentElement;
        if (doc.scrollWidth > doc.clientWidth + 1) malos.push("la página se sale a lo ancho");
        document.querySelectorAll(".cli").forEach((li) => {
          const rl = li.getBoundingClientRect();
          li.querySelectorAll(".cli-tel, .cli-wa, .cli-add, .cli-q b").forEach((el) => {
            const re = el.getBoundingClientRect();
            if (re.right > rl.right + 1 || re.left < rl.left - 1) malos.push("se sale «" + el.textContent.trim().slice(0, 20) + "»");
            if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).textOverflow !== "ellipsis") malos.push("no cabe el texto «" + el.textContent.trim().slice(0, 20) + "»");
          });
          const t = li.querySelector(".cli-tel"), wa = li.querySelector(".cli-wa");
          if (t && wa && Math.abs(t.getBoundingClientRect().top - wa.getBoundingClientRect().top) > 2) malos.push("el número y WhatsApp no quedan lado a lado");
          if (wa && wa.getBoundingClientRect().width < 44) malos.push("WhatsApp queda muy chico para tocarlo");
        });
        return malos;
      });
      ok(r.length === 0, "en " + nombre + " (" + w + "×" + h + ") el número y WhatsApp van lado a lado y nada se sale" + (r.length ? ": " + Array.from(new Set(r)).join(" | ") : ""));
      await page.evaluate(() => window.scrollTo(0, 0));
      if (w === 390) await foto("clientes-telefono.png");
      if (w === 601) await foto("clientes-tablet-vertical.png");
    }
    // La ventana de para llevar, limpia, para la captura
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.click('#areas [data-area="Para llevar"]'); await page.click("#newTogo"); await page.waitForSelector("#togoDlg[open]");
    await page.fill("#tgName", "Dani"); await page.fill("#tgPhone", "0424 000 0000"); await foto("para-llevar-telefono.png");
    await page.click("#tgCancel");
    // Una pos.html vieja (sin la ventana nueva) con el programa nuevo: se pide el nombre como antes y nada se rompe
    await page.evaluate(() => document.getElementById("togoDlg").remove());
    await page.click("#newTogo"); await page.waitForSelector("#askDlg[open]");
    ok((await page.textContent("#askTitle")) === "Nuevo pedido para llevar", "con una página vieja sin la ventana nueva, «Nuevo para llevar» pide el nombre como antes");
    await page.click("#askCancel");
    ok(errores.length === 0, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
  } finally { await browser.close(); server.close(); }
  if (fallos) { console.log(fallos + " FALLARON"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE «CLIENTES» Y EL TELÉFONO DEL PARA LLEVAR PASARON");
})();
