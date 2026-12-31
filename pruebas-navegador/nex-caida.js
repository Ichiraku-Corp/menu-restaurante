// Auditoría 31/12 (caídas del servidor): la tablet de Nex (cocina.html) cuando Nex o el servidor no contestan. Antes se quedaba
// «Pensando…» hasta que Supabase cortaba la función (150 s); ahora corta a los 45 s con «Nex no responde ahora…», no manda
// nada dos veces mientras espera y la caja de texto sigue para escribir.
// Servidor falso local (mismo origen que la página) con la librería de Supabase de verdad (vendor/supabase-js); la función
// «nex» falsa cuelga, falla o contesta según la prueba. No sale nada a internet. Nombres inventados.
// Uso: node pruebas-navegador/nex-caida.js   (CAPTURAS=carpeta guarda las capturas)
"use strict";
const fs = require("fs"), path = require("path"), http = require("http");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const PORT = 18773, BASE = "http://127.0.0.1:" + PORT;
const CAPTURAS = process.env.CAPTURAS || "";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
const NO_RESPONDE = "Nex no responde ahora. Intenta de nuevo en un momento.";
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }

// ---------------------------------------------------------------- Servidor falso
// M.modo: lo que hace la función con la conversación; M.lista: con la lista de quién habla
const M = { modo: "ok", lista: "ok", pedidos: [], colgados: [], cortados: 0 };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const exp = Math.floor(Date.now() / 1000) + 3600;
const SESION = { access_token: b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: "u1", exp, role: "authenticated", email: "cocina@prueba.local" }) + ".firma",
  refresh_token: "renovar-1", token_type: "bearer", expires_in: 3600, expires_at: exp, user: { id: "u1", aud: "authenticated", role: "authenticated", email: "cocina@prueba.local" } };
const EMPLEADOS = [{ id: 7, name: "Rosa Inventada", job_title: "Cocinera" }, { id: 8, name: "Tito Prueba", job_title: "Parrillero" }];
const RESPUESTA = { added: [{ role: "assistant", content: [{ type: "text", text: "Listo, anotado." }] }], reply: "Listo, anoté la merma de prueba." };
function contestar(res, st, obj, tipo) {
  res.writeHead(st, { "Content-Type": tipo || "application/json" });
  res.end(typeof obj === "string" ? obj : JSON.stringify(obj));
}
function nex(req, res, body) {
  const modo = body.action === "empleados" ? M.lista : M.modo;
  M.pedidos.push(body);
  if (modo === "cuelga") { M.colgados.push(res); res.on("close", () => { if (!res.writableEnded) M.cortados++; }); return; }
  if (modo === "corta") return req.socket.destroy();
  if (modo === "504") return contestar(res, 504, { error: "nex_no_responde", mensaje: NO_RESPONDE, retry: true });
  if (modo === "hechos") return contestar(res, 504, { error: "nex_no_responde", retry: true, hechos: ["merma de 2 kg de Pollo de prueba"],
    mensaje: "Nex no responde ahora, pero alcanzó a anotar: merma de 2 kg de Pollo de prueba. No hace falta repetirlo." });
  if (modo === "html502") return contestar(res, 502, "<html><body>502 Bad Gateway</body></html>", "text/html");
  if (modo === "429") return contestar(res, 429, { error: "Nex está ocupada, intenta en un momento", retry: true });
  if (modo === "403") return contestar(res, 403, { error: "Sin acceso a Nex" });
  return contestar(res, 200, body.action === "empleados" ? { empleados: EMPLEADOS } : RESPUESTA);
}
const srv = http.createServer((req, res) => {
  const u = req.url.split("?")[0];
  let body = ""; req.on("data", (c) => (body += c));
  req.on("end", () => {
    if (u === "/config.js") { res.writeHead(200, { "Content-Type": "text/javascript" }); return res.end("window.MENU_CONFIG={SUPABASE_URL:'" + BASE + "',SUPABASE_ANON_KEY:'anon-de-prueba',NEX_ENABLED:true};"); }
    if (u.startsWith("/auth/v1/")) return contestar(res, 200, {});
    if (u === "/functions/v1/nex") { let b = {}; try { b = JSON.parse(body || "{}"); } catch (e) { /* vacío */ } return nex(req, res, b); }
    const f = path.join(ROOT, decodeURIComponent(u));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
  });
});

(async () => {
  await new Promise((r) => srv.listen(PORT, "127.0.0.1", r));
  const browser = await chromium.launch();
  const err = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1180, height: 800 }, deviceScaleFactor: 2 });
    await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));   // nada sale de esta máquina
    await ctx.addInitScript((s) => { localStorage.setItem("sb-127-auth-token", s); }, JSON.stringify(SESION));
    const pg = await ctx.newPage();
    pg.on("pageerror", (e) => err.push(e.message));
    await pg.clock.install();   // el reloj de la página: se adelanta en vez de esperar 45 s de verdad
    const hasta = async (fn, arg, ms) => { const fin = Date.now() + (ms || 5000); while (!(await pg.evaluate(fn, arg))) { if (Date.now() > fin) return false; await pg.waitForTimeout(50); } return true; };
    const esperarPedidos = async (n) => { const fin = Date.now() + 5000; while (M.pedidos.length < n && Date.now() < fin) await pg.waitForTimeout(30); return M.pedidos.length >= n; };
    const vista = () => pg.evaluate(() => ({
      estado: document.getElementById("state").textContent, pensando: !!document.querySelector(".msg.dots"),
      error: [...document.querySelectorAll(".msg.err")].map((m) => m.textContent).pop() || "",
      nex: [...document.querySelectorAll(".msg.nex")].map((m) => m.textContent).pop() || "",
      mic: document.getElementById("mic").disabled, enviar: document.getElementById("typeSend").disabled,
      caja: document.getElementById("typeIn").disabled, texto: document.getElementById("typeIn").value }));
    const mandar = async (t) => { await pg.fill("#typeIn", t); await pg.press("#typeIn", "Enter"); };

    await pg.goto(BASE + "/cocina.html");
    await pg.waitForSelector(".person");
    ok((await pg.locator(".person").count()) === 2, "con la sesión guardada, la tablet muestra quién habla");
    await pg.click('.person[data-id="7"]'); await pg.waitForSelector("#sNex:not([hidden])");

    // 1) Nex no contesta: «Pensando…», nada se manda dos veces, la caja sigue para escribir y a los 45 s el aviso
    M.modo = "cuelga";
    const n0 = M.pedidos.length, frase = "se quemaron dos kilos de pollo de prueba";
    await mandar(frase);
    await esperarPedidos(n0 + 1);
    let v = await vista();
    ok(v.pensando && v.estado === "Pensando…" && v.mic && v.enviar && !v.caja && v.texto === "",
      "mientras espera: «Pensando…», el micrófono y «Enviar» quietos, la caja libre para escribir (" + JSON.stringify(v) + ")");
    await mandar("y también un litro de aceite");
    await pg.evaluate(() => document.getElementById("typeForm").requestSubmit());
    await pg.evaluate(() => document.getElementById("mic").click());
    await pg.waitForTimeout(400);
    v = await vista();
    ok(M.pedidos.length === n0 + 1, "mientras espera no se manda nada más: ni con Enter, ni con «Enviar», ni con el micrófono (" + (M.pedidos.length - n0) + " pedido)");
    ok(v.texto === "y también un litro de aceite", "lo que se escribe mientras espera no se borra");
    await pg.fill("#typeIn", "");
    await pg.clock.fastForward(44000); await pg.waitForTimeout(200);
    ok((await vista()).pensando && !(await vista()).error, "a los 44 s sigue esperando (todavía no se rinde)");
    await pg.clock.fastForward(1500);
    await hasta(() => !!document.querySelector(".msg.err"));
    v = await vista();
    ok(v.error === NO_RESPONDE && !v.pensando && v.estado === "Lista", "a los 45 s: «" + NO_RESPONDE + "» (" + JSON.stringify(v) + ")");
    ok(!v.mic && !v.enviar && !v.caja, "y la tablet queda lista: micrófono, «Enviar» y caja de texto otra vez disponibles");
    ok(v.texto === frase, "lo que no se pudo mandar vuelve a la caja, para mandarlo otra vez con un toque");
    await pg.waitForTimeout(200);
    ok(M.cortados === 1, "el pedido colgado se corta (no queda abierto en la tablet)");
    if (CAPTURAS) { fs.mkdirSync(CAPTURAS, { recursive: true }); await pg.screenshot({ path: path.join(CAPTURAS, "cocina-nex-no-responde.png"), animations: "disabled" }); }

    // 2) Con Nex de vuelta, «Enviar» lo manda otra vez; lo que falló no quedó en la conversación
    M.modo = "ok";
    await pg.click("#typeSend");
    await esperarPedidos(n0 + 2);
    await hasta(() => !document.querySelector(".msg.dots"));
    let ult = M.pedidos[M.pedidos.length - 1];
    v = await vista();
    ok(v.nex === RESPUESTA.reply && ult.messages.length === 1 && ult.messages[0].content === "[Habla: Rosa Inventada] " + frase && ult.employee_id === 7,
      "con un toque en «Enviar» va otra vez y Nex contesta; la conversación no arrastra el intento fallido (" + ult.messages.length + " mensaje)");
    await mandar("gracias");
    await esperarPedidos(n0 + 3); await hasta(() => !document.querySelector(".msg.dots"));
    ult = M.pedidos[M.pedidos.length - 1];
    ok(ult.messages.length === 3 && ult.messages[2].content === "[Habla: Rosa Inventada] gracias", "lo siguiente va con lo ya conversado (" + ult.messages.length + " mensajes)");

    // 3) La función avisa que Nex no responde (Claude o la base colgadas), el servidor da un 502 sin explicación o se corta la conexión
    for (const [modo, que] of [["504", "la función dice «nex_no_responde»"], ["html502", "un 502 del servidor sin explicación"], ["corta", "se corta la conexión"]]) {
      M.modo = modo;
      const antes = await pg.locator(".msg.err").count();
      await mandar("cuánto aceite queda");
      await hasta((n) => document.querySelectorAll(".msg.err").length > n, antes);
      v = await vista();
      ok(v.error === NO_RESPONDE && !v.mic && !v.enviar && v.texto === "cuánto aceite queda", que + ": el mismo aviso y la tablet lista para intentarlo otra vez");
      await pg.fill("#typeIn", "");
    }

    // 4) Si Nex alcanzó a anotar algo antes de colgarse, el aviso lo dice y no se devuelve a la caja (así no queda repetido)
    M.modo = "hechos";
    await mandar("se cayeron dos kilos de pollo de prueba");
    await hasta(() => /anotar/.test([...document.querySelectorAll(".msg.err")].map((m) => m.textContent).pop() || ""));
    v = await vista();
    ok(v.error === "Nex no responde ahora, pero alcanzó a anotar: merma de 2 kg de Pollo de prueba. No hace falta repetirlo." && v.texto === "",
      "si ya anotó la merma: lo dice y no devuelve la frase a la caja (" + JSON.stringify(v.error) + ")");

    // 5) Nex ocupada (429): su mensaje, como antes
    M.modo = "429";
    await mandar("hola");
    await hasta(() => /ocupada/.test([...document.querySelectorAll(".msg.err")].map((m) => m.textContent).pop() || ""));
    ok((await vista()).error === "No pude responder: Nex está ocupada, intenta en un momento", "Nex ocupada: «No pude responder: Nex está ocupada…»");
    await pg.fill("#typeIn", "");

    // 6) Cambiar de persona mientras Nex piensa: la nueva persona puede hablar ya, y la respuesta vieja no se mezcla
    M.modo = "cuelga"; M.colgados = [];
    const n6 = M.pedidos.length;
    await mandar("respuesta que llega tarde");
    await esperarPedidos(n6 + 1);
    await pg.click("#change"); await pg.waitForSelector(".person");
    await pg.click('.person[data-id="8"]'); await pg.waitForSelector("#sNex:not([hidden])");
    v = await vista();
    ok(!v.mic && !v.enviar && !v.pensando, "al cambiar de persona, la nueva puede hablar enseguida (no espera la respuesta de la anterior)");
    M.colgados.forEach((res) => contestar(res, 200, { added: [], reply: "Esto era para Rosa" }));
    await pg.waitForTimeout(400);
    ok(!(await pg.evaluate(() => /Esto era para Rosa/.test(document.getElementById("chat").textContent))), "la respuesta que llegó tarde no aparece en la conversación de Tito");
    M.modo = "ok";
    await mandar("hola Nex");
    await hasta(() => [...document.querySelectorAll(".msg.nex")].some((m) => m.textContent === "Listo, anoté la merma de prueba."));
    ult = M.pedidos[M.pedidos.length - 1];
    ok(ult.employee_id === 8 && ult.messages.length === 1 && ult.messages[0].content === "[Habla: Tito Prueba] hola Nex", "y Tito conversa desde cero, con su nombre");

    // 7) La lista de quién habla: si Nex no responde, el aviso y «Intentar de nuevo»; sin acceso, como antes
    M.lista = "cuelga";
    await pg.click("#change");
    await hasta(() => /Cargando/.test(document.getElementById("people").textContent));
    await pg.clock.fastForward(45500);
    await hasta(() => !!document.getElementById("peopleRetry"));
    const lista = await pg.evaluate(() => document.getElementById("people").textContent);
    ok(lista.includes(NO_RESPONDE) && /Intentar de nuevo/.test(lista), "la lista de quién habla, sin respuesta: el aviso y «Intentar de nuevo» (" + lista + ")");
    if (CAPTURAS) await pg.screenshot({ path: path.join(CAPTURAS, "cocina-lista-no-responde.png"), animations: "disabled" });
    M.lista = "ok";
    await pg.click("#peopleRetry"); await pg.waitForSelector(".person");
    ok((await pg.locator(".person").count()) === 2, "con «Intentar de nuevo» vuelve la lista");
    M.lista = "403";
    await pg.click('.person[data-id="7"]'); await pg.waitForSelector("#sNex:not([hidden])");
    await pg.click("#change");
    await hasta(() => /autorizada/.test(document.getElementById("people").textContent));
    const sin = await pg.evaluate(() => ({ t: document.getElementById("people").textContent, b: !!document.getElementById("peopleRetry") }));
    ok(/Sin acceso a Nex/.test(sin.t) && /no está autorizada/.test(sin.t) && !sin.b, "una cuenta sin acceso sigue viendo «Esta cuenta no está autorizada para Nex»");
    await ctx.close();
  } catch (e) { fallos++; console.log("FALLÓ: " + (e && e.stack || e)); }
  ok(err.length === 0, "sin errores de JavaScript" + (err.length ? ": " + err.join(" | ") : ""));
  M.colgados.forEach((res) => { try { res.destroy(); } catch (e) { /* ya cerrado */ } });
  await browser.close(); srv.close();
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE NEX CON EL SERVIDOR CAÍDO PASARON");
  process.exit(0);
})();
