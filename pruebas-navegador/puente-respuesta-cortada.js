// El internet se corta a mitad de una respuesta (30/12): llegan las cabeceras y parte del cuerpo, y la conexión se cierra.
//  · La tasa del BCV: la página se esperaba para siempre y la tasa no se volvía a pedir hasta reiniciar el puente.
//  · Binance y PayPal: cada vuelta cortada quedaba esperando para siempre.
//  · La base: fetch solo decía «terminated»; ahora dice qué se pedía y que se cortó la conexión, y es un corte de red
//    pasajero (queda en puente.log, no va a Sentry), como «fetch failed».
// Uso: node pruebas-navegador/puente-respuesta-cortada.js   (todo se simula: no usa internet)
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), https = require("https"), net = require("net"), dns = require("dns");
let fallos = 0;
function ok(c, m) { process.stdout.write((c ? "ok: " : "FALLÓ: ") + m + "\n"); if (!c) fallos++; }
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const aTiempo = (p, ms) => Promise.race([Promise.resolve(p).then(() => "terminó", () => "terminó con error"), espera(ms).then(() => "trabada")]);

// Sin internet de verdad: ningún nombre se resuelve (los servidores simulados van por IP)
const lookup0 = dns.lookup;
dns.lookup = function (host, o, cb) {
  if (typeof o === "function") { cb = o; o = {}; }
  if (net.isIP(host) || host === "localhost") return lookup0.call(this, host, o, cb);
  process.nextTick(cb, Object.assign(new Error("getaddrinfo ENOTFOUND " + host), { code: "ENOTFOUND", hostname: host }));
};

(async () => {
  // Servidor que manda las cabeceras y un pedazo del cuerpo, y corta
  let pedidosCortados = 0;
  const cortador = net.createServer((c) => { c.on("data", () => { pedidosCortados++;
    c.write("HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 5000\r\n\r\n[{\"id\":1,"); setTimeout(() => c.destroy(), 30); }); c.on("error", () => {}); });
  await new Promise((r) => cortador.listen(0, "127.0.0.1", r));
  const P_CORTA = cortador.address().port;
  // La página del BCV, Binance y PayPal (https) se mandan a ese servidor
  const get0 = https.get, request0 = https.request;
  const aLocal = (o) => Object.assign({}, typeof o === "object" ? o : {}, { hostname: "127.0.0.1", host: "127.0.0.1", port: P_CORTA, ca: undefined, servername: undefined });
  https.get = function (url, opts, cb) { if (typeof opts === "function") { cb = opts; opts = {}; } const u = new URL(url); return http.get(Object.assign(aLocal(opts), { path: u.pathname + u.search }), cb); };
  https.request = function (opts, cb) { return http.request(aLocal(opts), cb); };

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "puente-cortada-"));
  fs.copyFileSync(path.join(__dirname, "..", "puente", "puente.js"), path.join(dir, "puente.js"));
  fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify({ supabase_url: "http://127.0.0.1:" + P_CORTA, anon_key: "x", email: "x", password: "x", printers: {},
    binance: { api_key: "k", api_secret: "s" }, paypal: { client_id: "c", client_secret: "s" } }));
  process.env.PUENTE_CONFIG = path.join(dir, "config.json"); process.env.PUENTE_SIN_SENTRY = "1"; process.env.PUENTE_BASE_MS = "2000";
  const sueltos = []; process.on("unhandledRejection", (e) => sueltos.push(e));
  const P = require(path.join(dir, "puente.js"));
  const registro = () => { try { return fs.readFileSync(path.join(dir, "puente.log"), "utf8"); } catch (e) { return ""; } };

  try {
    // 1) La tasa del BCV: se corta la página a la mitad → no queda esperando, se anota y se reintenta en 5 min
    const r1 = await aTiempo(P.updateRate(), 6000);
    ok(r1 === "terminó", "la página del BCV cortada a la mitad no deja la tasa esperando para siempre (" + r1 + ")");
    ok(/No se pudo leer la tasa del BCV, se reintenta en 5 min.*BCV: .*cort/.test(registro()), "puente.log dice que se cortó y que se reintenta en 5 min");

    // 2) Binance y PayPal: tampoco quedan esperando para siempre
    const r2 = await aTiempo(P.checkBinance(), 6000), r3 = await aTiempo(P.checkPaypal(), 6000);
    ok(r2 === "terminó" && r3 === "terminó", `Binance (${r2}) y PayPal (${r3}) con la respuesta cortada no quedan esperando para siempre`);
    const lineas = registro().split("\n").filter((l) => /ERROR (binance|paypal):/.test(l));
    ok(lineas.length === 2 && lineas.every((l) => P.pasajero(l.replace(/^.*?  /, ""))), "y lo anotan como un corte de red pasajero (" + lineas.map((l) => l.replace(/^.*?  /, "")).join(" | ") + ")");

    // 3) La cola de impresión: la base corta la respuesta → se dice qué se pedía y es un corte pasajero
    await P.tick();
    const cola = registro().split("\n").map((l) => l.replace(/^.*?  /, "")).filter((l) => /^ERROR \(cola de impresión\)/.test(l)).pop() || "";
    ok(/entrar con la cuenta impresora|pos_print_next/.test(cola) && /cort/.test(cola), "la cola dice qué se pedía cuando se cortó la respuesta («" + cola + "»)");
    ok(P.pasajero(cola), "y es un corte pasajero: no va a Sentry (si dura 3 min avisa colaFalla una vez)");
    ok(pedidosCortados >= 4, `todo pasó por el servidor que corta (${pedidosCortados} pedidos)`);
    ok(!sueltos.length, "ningún error suelto" + (sueltos.length ? ": " + sueltos.map((e) => e && e.message).join(" · ") : ""));
  } catch (e) {
    fallos++; console.log("FALLÓ: la prueba se cayó: " + (e && e.stack || e));
  } finally { https.get = get0; https.request = request0; cortador.close(); }
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log("UNA RESPUESTA CORTADA A LA MITAD NO TRABA NADA");
  process.exit(0);
})();
