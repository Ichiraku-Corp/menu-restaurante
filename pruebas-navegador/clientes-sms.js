// Edgar (20/12): «habilita que también pueda avisar por mensajes de texto a los clientes, WhatsApp me restringió las cuentas por
// 24 horas». En «Clientes», «SMS» va al lado de «WhatsApp»: en un teléfono abre Mensajes con el número y el texto escritos; en una
// PC o una tablet (que no mandan SMS) sale un QR que abre lo mismo en el teléfono. Nombres y teléfonos inventados.
// Uso: node pruebas-navegador/clientes-sms.js [carpeta para capturas]
//      (con JSQR=<ruta de jsQR.js> además lee el QR de verdad, como lo haría la cámara)
"use strict";
const fs = require("fs"), path = require("path"), http = require("http");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const CAPTURAS = process.argv[2] || null;
const JSQR = process.env.JSQR && fs.existsSync(process.env.JSQR) ? fs.readFileSync(process.env.JSQR, "utf8") : null;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2" };
let pedidosQr = 0;
const server = http.createServer((req, res) => {
  if (/qrcode-generator/.test(req.url)) pedidosQr++;
  const f = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
});
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }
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
const TEXTOS = {
  101: "Hola Dani! Ya puedes retirar tu pedido #3 de Ichiraku Ramen. Arigato!",
  102: "Hola Rosa! Ya puedes retirar tu pedido #5 (numero 12) de Ichiraku Ramen. Arigato!",
  104: "Hola Luis! Tu pedido #2 de Ichiraku Ramen ya va en camino. Arigato por preferirnos!",
  107: "Hola Maria! Ya puedes retirar tu pedido #2 de Ichiraku Ramen. Arigato!",
};
const UA = {
  iPhone: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
  Android: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  Fire: "Mozilla/5.0 (Linux; Android 9; KFMUWI) AppleWebKit/537.36 (KHTML, like Gecko) Silk/131.3.1 like Chrome/131.0.0.0 Safari/537.36",
};
(async () => {
  await new Promise((r) => server.listen(0, r)); const PORT = server.address().port;
  const browser = await chromium.launch();
  const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
  const extra = ";(function(){window.__CLIS=" + JSON.stringify(CLIS) + ";var cc=window.supabase.createClient;window.supabase.createClient=function(){var c=cc.apply(this,arguments),rpc=c.rpc;" +
    "c.rpc=function(n,a){" +
    "if(n==='pos_clientes_hoy'){ var e=window.__S.staff.find(function(x){return x.id===a.p_emp}); if(!e||!e.cc) return Promise.resolve({data:null,error:{message:'No tienes permiso para cobrar.'}}); return Promise.resolve({data:JSON.parse(JSON.stringify(window.__CLIS)),error:null}); }" +
    "return rpc.call(c,n,a);};return c;};})();";
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: CAPTURAS ? 2 : 1 });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: "http://localhost:" + PORT });
  await ctx.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8") + extra }));
  await ctx.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
  if (JSQR) await ctx.route("**/__lector-qr.js", (r) => r.fulfill({ contentType: "application/javascript", body: JSQR }));
  const page = await ctx.newPage(), errores = []; page.on("pageerror", (e) => errores.push(e.message));
  const foto = async (nombre) => { if (CAPTURAS) await page.screenshot({ path: path.join(CAPTURAS, nombre) }); };
  const entrar = async (pin) => {
    for (const k of pin) await page.click(`#pad [data-k="${k}"]`);
    await page.waitForSelector("#tablesView:not(.hidden)", { timeout: 6000 });
    await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
  };
  const comoEquipo = async (ua) => {
    await page.evaluate((u) => { Object.defineProperty(navigator, "userAgent", { get: () => u, configurable: true }); cliHtml = ""; }, ua);
    await page.click('#areas [data-area="Clientes"]'); await page.waitForSelector(".clis .cli"); await page.waitForTimeout(150);
  };
  try {
    await page.goto("http://localhost:" + PORT + "/pos.html");
    await page.fill("#devEmail", "tablet@ejemplo.test"); await page.fill("#devPass", "x"); await page.click("#device button");
    await entrar("2222");
    await page.click('#areas [data-area="Clientes"]');
    await page.waitForSelector(".clis-card .cli", { timeout: 6000 }); await page.waitForTimeout(200);

    // ---------------------------------------------------------------- 1) En la PC de caja
    const filas = await page.$$eval(".clis .cli", (ls) => ls.map((l) => l.innerText.replace(/\s+/g, " ").trim()));
    ok(/0424 000 0000 WhatsApp SMS Ir a cobrar$/.test(filas[0]), "«SMS» sale al lado de «WhatsApp» (" + filas[0] + ")");
    const botones = await page.$$eval(".cli .cli-sms", (bs) => bs.map((b) => ({ tag: b.tagName, id: b.dataset.cliSms, lbl: b.getAttribute("aria-label") })));
    ok(botones.length === 4 && botones.every((b) => b.tag === "BUTTON") && botones.map((b) => b.id).join() === "101,102,104,107",
      "solo los clientes con teléfono tienen «SMS» (4 de 7), y en la PC es un botón (" + botones.map((b) => b.tag + ":" + b.id).join(" ") + ")");
    ok(botones[0].lbl === "Mandarle un SMS a Dani", "el botón dice a quién le escribe (para lectores de pantalla)");
    ok(/«SMS» para escribirle/.test(await page.textContent(".clis-card .clis-top")), "la explicación de arriba menciona «SMS»");
    const textos = await page.evaluate(() => cliCache.filter((c) => c.wa).map((c) => ({ id: c.id, t: smsTexto(c) })));
    ok(textos.length === 4, "hay un texto por cliente con teléfono");
    for (const x of textos) ok(x.t === TEXTOS[x.id], "texto del SMS para " + x.id + ": «" + x.t + "»");
    ok(textos.every((x) => /^[\x20-\x7e]+$/.test(x.t) && x.t.length <= 160), "todos los textos son cortos y sin acentos ni emojis (caben en un solo SMS)");
    ok(await page.evaluate(() => !window.qrcode && !document.querySelector('script[src*="qrcode"]')) && pedidosQr === 0,
      "el generador de QR no se carga hasta que se toca «SMS» (la caja no carga nada de más)");
    await foto("clientes-sms-pc.png");

    // Si el generador no carga (sin internet), la ventana igual sirve: número y texto para copiar
    await ctx.route("**/vendor/qrcode-generator-*/**", (r) => r.abort());
    await page.click('.cli [data-cli-sms="101"]');
    await page.waitForSelector("#smsDlg[open]");
    await page.waitForSelector("#smsQr.sms-qr-err", { timeout: 6000 });
    ok(/No se pudo mostrar el código/.test(await page.textContent("#smsQr")) && (await page.textContent("#smsNum")) === "0424 000 0000",
      "sin el generador de QR, la ventana avisa y deja copiar el número y el texto");
    await page.click("#smsCerrar");
    await ctx.unroute("**/vendor/qrcode-generator-*/**");

    // Con el generador: el QR
    await page.click('.cli [data-cli-sms="101"]');
    await page.waitForSelector("#smsDlg[open] #smsQr svg path", { timeout: 6000 });
    const dlg = await page.evaluate(() => ({ tit: document.getElementById("smsTit").textContent, num: document.getElementById("smsNum").textContent,
      txt: document.getElementById("smsTexto").textContent, err: document.getElementById("smsQr").classList.contains("sms-qr-err") }));
    ok(dlg.tit === "SMS para Dani" && dlg.num === "0424 000 0000" && dlg.txt === TEXTOS[101] && !dlg.err,
      "al tocar «SMS» en la PC sale la ventana con el nombre, el número y el texto (" + dlg.tit + " · " + dlg.num + ")");
    ok(await page.evaluate(() => document.querySelectorAll('script[src*="qrcode"]').length === 1), "el generador se carga una sola vez (después de fallar, se reintenta)");
    const caja = await page.$eval("#smsQr", (el) => { const r = el.getBoundingClientRect(); return { w: r.width, h: r.height }; });
    ok(caja.w >= 240 && caja.h >= 240, "el QR se ve grande para la cámara (" + Math.round(caja.w) + " px)");
    await foto("sms-pc.png");

    // Lo que lleva el QR: SMSTO:<número>:<texto> (lo entienden las cámaras del iPhone y de Android)
    await page.evaluate(() => {
      const orig = window.qrcode;
      window.qrcode = function (t, e) { const q = orig(t, e), ad = q.addData; q.addData = function (d, m) { window.__qrDato = d; return ad.call(q, d, m); }; return q; };
      Object.keys(orig).forEach((k) => { window.qrcode[k] = orig[k]; });
    });
    await page.click("#smsCerrar");
    await page.click('.cli [data-cli-sms="102"]');
    await page.waitForFunction(() => window.__qrDato, null, { timeout: 6000 });
    ok(await page.evaluate(() => window.__qrDato) === "SMSTO:+584165550001:" + TEXTOS[102], "el QR lleva el número con +58 y el texto: «" + (await page.evaluate(() => window.__qrDato)) + "»");
    ok((await page.textContent("#smsTit")) === "SMS para Rosa Pérez", "el título dice el nombre completo del cliente");

    // Leer el QR de verdad (como la cámara): se dibuja la imagen y se lee con un lector aparte
    if (JSQR) {
      await page.addScriptTag({ url: "/__lector-qr.js" });
      const leido = await page.evaluate(async () => {
        const svg = document.querySelector("#smsQr svg").cloneNode(true);
        svg.setAttribute("width", "420"); svg.setAttribute("height", "420"); svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
        const img = new Image(); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg.outerHTML);
        await img.decode();
        const cv = document.createElement("canvas"); cv.width = 420; cv.height = 420;
        const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 420, 420); g.drawImage(img, 0, 0, 420, 420);
        const d = g.getImageData(0, 0, 420, 420), r = window.jsQR(d.data, 420, 420);
        return r ? r.data : null;
      });
      ok(leido === "SMSTO:+584165550001:" + TEXTOS[102], "un lector de QR aparte lee el código y da el número y el texto exactos («" + leido + "»)");
    } else console.log("(sin JSQR: no se lee el QR con un lector aparte)");

    // Copiar
    await page.click("#smsCopiaTexto");
    await page.waitForFunction(() => document.getElementById("toast").classList.contains("show"), null, { timeout: 4000 });
    const t1 = await page.textContent("#toast"), c1 = await page.evaluate(() => navigator.clipboard.readText());
    ok(t1 === "Texto copiado" && c1 === TEXTOS[102], "«Copiar texto» copia el mensaje (" + t1 + ")");
    await page.click("#smsCopiaNum");
    await page.waitForFunction(() => /Número copiado/.test(document.getElementById("toast").textContent), null, { timeout: 4000 });
    ok(await page.evaluate(() => navigator.clipboard.readText()) === "+584165550001", "«Copiar número» copia el número con +58");
    await page.keyboard.press("Escape");
    ok(!(await page.$("#smsDlg[open]")), "la ventana se cierra con Escape");
    await page.click('.cli [data-cli-sms="104"]'); await page.waitForSelector("#smsDlg[open] #smsQr svg");
    ok((await page.textContent("#smsTexto")) === TEXTOS[104], "el delivery dice «va en camino»");
    await page.click("#smsCerrar");
    ok(!(await page.$("#smsDlg[open]")), "«Cerrar» cierra la ventana");

    // La ventana en una tablet vertical (Fire): todo adentro
    await comoEquipo(UA.Fire);
    const fire = await page.$$eval(".cli .cli-sms", (bs) => bs.map((b) => b.tagName));
    ok(fire.length === 4 && fire.every((t) => t === "BUTTON"), "en la tablet Fire (no manda SMS), «SMS» abre la ventana con el QR");
    for (const [nombre, w, h] of [["tablet Fire vertical", 800, 1280], ["tablet chica vertical", 601, 962], ["PC chica", 1024, 640]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.click('.cli [data-cli-sms="107"]'); await page.waitForSelector("#smsDlg[open] #smsQr svg");
      const r = await page.evaluate(() => {
        const malos = [], d = document.getElementById("smsDlg").getBoundingClientRect(), vw = innerWidth, vh = innerHeight;
        if (d.left < 0 || d.right > vw + 1) malos.push("la ventana se sale a lo ancho");
        ["smsQr", "smsNum", "smsTexto", "smsCopiaNum", "smsCopiaTexto", "smsCerrar"].forEach((id) => {
          const e = document.getElementById(id).getBoundingClientRect();
          if (e.left < d.left - 1 || e.right > d.right + 1) malos.push(id + " se sale");
        });
        const q = document.getElementById("smsQr").getBoundingClientRect();
        if (q.top < 0 || q.bottom > vh + 1) malos.push("el QR no se ve entero sin bajar");
        return malos;
      });
      ok(r.length === 0, "en " + nombre + " (" + w + "×" + h + ") la ventana del SMS cabe y el QR se ve entero" + (r.length ? ": " + r.join(" | ") : ""));
      if (w === 800) await foto("sms-tablet.png");
      await page.click("#smsCerrar");
    }
    await page.setViewportSize({ width: 1280, height: 800 });

    // ---------------------------------------------------------------- 2) En un teléfono: Mensajes directo
    for (const eq of ["iPhone", "Android"]) {
      await comoEquipo(UA[eq]);
      const enl = await page.$$eval(".cli .cli-sms", (as) => as.map((x) => ({ tag: x.tagName, href: x.getAttribute("href") })));
      const cuerpo = (h) => decodeURIComponent((h || "").split("?&body=")[1] || "");
      ok(enl.length === 4 && enl.every((x) => x.tag === "A") && enl[0].href.indexOf("sms:+584240000000?&body=") === 0 && cuerpo(enl[0].href) === TEXTOS[101],
        "en " + eq + ", «SMS» abre Mensajes con el número y el texto escritos (" + (enl[0] && enl[0].href.slice(0, 40)) + "…)");
      ok(enl.every((x) => !/[#\s]/.test(x.href.split("?&body=")[1] || "#")), "el texto va codificado en el enlace (sin espacios ni # sueltos)");
    }
    // El dibujo en el teléfono: número, WhatsApp y SMS lado a lado; nada se sale
    for (const [nombre, w, h] of [["teléfono chico", 320, 640], ["teléfono", 360, 740], ["iPhone", 390, 844], ["teléfono grande", 430, 932], ["tablet vertical", 601, 962]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.click('#areas [data-area="Clientes"]'); await page.waitForSelector(".clis .cli"); await page.waitForTimeout(250);
      const r = await page.evaluate(() => {
        const malos = [], doc = document.documentElement;
        if (doc.scrollWidth > doc.clientWidth + 1) malos.push("la página se sale a lo ancho");
        document.querySelectorAll(".cli").forEach((li) => {
          const rl = li.getBoundingClientRect();
          li.querySelectorAll(".cli-tel, .cli-wa, .cli-sms, .cli-add, .cli-q b").forEach((el) => {
            const re = el.getBoundingClientRect();
            if (re.right > rl.right + 1 || re.left < rl.left - 1) malos.push("se sale «" + el.textContent.trim().slice(0, 20) + "»");
            if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).textOverflow !== "ellipsis") malos.push("no cabe el texto «" + el.textContent.trim().slice(0, 20) + "»");
          });
          const t = li.querySelector(".cli-tel"), wa = li.querySelector(".cli-wa"), sms = li.querySelector(".cli-sms");
          if (t && sms && Math.abs(t.getBoundingClientRect().top - sms.getBoundingClientRect().top) > 2) malos.push("el número y SMS no quedan lado a lado");
          if (wa && sms && Math.abs(wa.getBoundingClientRect().top - sms.getBoundingClientRect().top) > 2) malos.push("WhatsApp y SMS no quedan lado a lado");
          if (sms && (sms.getBoundingClientRect().width < 44 || sms.getBoundingClientRect().height < 44)) malos.push("SMS queda muy chico para tocarlo");
          if (sms && getComputedStyle(sms).visibility === "hidden") malos.push("SMS no se ve");
        });
        return malos;
      });
      ok(r.length === 0, "en " + nombre + " (" + w + "×" + h + ") el número, WhatsApp y SMS van lado a lado y nada se sale" + (r.length ? ": " + Array.from(new Set(r)).join(" | ") : ""));
      if (w === 390) { await page.evaluate(() => document.querySelector(".clis").scrollIntoView({ block: "center" })); await foto("clientes-sms-telefono.png"); }
      await page.evaluate(() => window.scrollTo(0, 0));
    }
    await page.setViewportSize({ width: 1280, height: 800 });

    // ---------------------------------------------------------------- 3) Una página vieja (sin la ventana) con el programa nuevo
    await comoEquipo("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36");
    await page.evaluate(() => document.getElementById("smsDlg").remove());
    await page.click('.cli [data-cli-sms="101"]');
    await page.waitForFunction(() => document.getElementById("toast").classList.contains("show"), null, { timeout: 4000 });
    ok(/Recarga la página/.test(await page.textContent("#toast")), "con una página vieja sin la ventana, «SMS» pide recargar (no se rompe)");
    ok(errores.length === 0, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
  } finally { await browser.close(); server.close(); }
  if (fallos) { console.log(fallos + " FALLARON"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DEL SMS EN «CLIENTES» PASARON");
})();
