// Avisos del puente a Sentry, según la revisión del 14/12:
//  · lo que no sale por falta de internet se guarda y se manda cuando vuelve;
//  · los cortes de red de los primeros 3 minutos (al prender la laptop) no van;
//  · una impresora que lleva 2 minutos sin imprimir se avisa una vez, con cuántos tickets esperan;
//  · Binance o PayPal una hora sin poder revisar pagos se avisa una vez.
// Segunda vuelta (14/12): lo que se arregla solo (cortes de red, la base que no contestó, un ticket que la impresora no tomó)
// queda en puente.log y no va a Sentry; la cola 3 min sin conectarse se avisa una vez; los avisos que juntan fallas van siempre.
// Uso: node pruebas-navegador/puente-sentry.js   (sin internet: Sentry se simula)
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), https = require("https"), { EventEmitter } = require("events");
let fallos = 0;
function ok(c, m) { process.stdout.write((c ? "ok: " : "FALLÓ: ") + m + "\n"); if (!c) fallos++; }

// Sentry simulado: cada envío se anota; con «caido» no responde, como sin internet
const enviados = []; let caido = false;
https.request = function (opts, cb) {
  const req = new EventEmitter(); let body = "";
  req.end = (b) => { body = b || ""; setImmediate(() => {
    if (caido) return req.emit("error", new Error("getaddrinfo ENOTFOUND " + opts.hostname));
    enviados.push(body); const res = new EventEmitter(); res.statusCode = 200; res.resume = () => {}; cb(res);
  }); };
  req.destroy = () => {}; return req;
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const mensajes = () => enviados.map((b) => { const ev = JSON.parse(b.split("\n")[2]); return ev.message ? ev.message.formatted : ev.exception.values[0].value; });

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "puente-sentry-"));
  fs.copyFileSync(path.join(__dirname, "..", "puente", "puente.js"), path.join(dir, "puente.js"));
  fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify({ supabase_url: "http://127.0.0.1:9", anon_key: "x", email: "x", password: "x", printers: {} }));
  process.env.PUENTE_CONFIG = path.join(dir, "config.json"); delete process.env.PUENTE_SIN_SENTRY;
  const P = require(path.join(dir, "puente.js"));
  const pend = path.join(dir, "sentry-pendientes.txt");
  const logs = []; const real = console.log; console.log = (...a) => { logs.push(a.join(" ")); };
  try {
    // 1) Al prender (menos de 3 min): un corte de red no va; un error de impresora sí
    P.sentryReport("ERROR (cola de impresión): fetch failed", "error");
    P.sentryReport("ERROR #12 (caja): Impresora «CAJA»: tenía un documento trabado", "error");
    await espera(50);
    ok(enviados.length === 1 && /Impresora/.test(mensajes()[0]), "al prender, el corte de red no va a Sentry y la impresora sí (" + JSON.stringify(mensajes()) + ")");

    // 2) Sin internet: el aviso se guarda en el archivo y sale cuando vuelve
    caido = true;
    P.sentryReport("ERROR al enviar el cierre por correo: El servidor de correo no responde", "error");
    await espera(50);
    ok(fs.existsSync(pend) && fs.readFileSync(pend, "utf8").trim().split("\n").length === 1, "sin internet el aviso queda guardado");
    ok((await P.sentryVaciar()) === 0 && fs.existsSync(pend), "mientras siga sin internet, sigue guardado");
    caido = false;
    ok((await P.sentryVaciar()) === 1 && !fs.existsSync(pend), "al volver el internet sale y el archivo se borra");
    ok(/correo no responde/.test(mensajes().pop()), "y llega a Sentry tal cual");
    for (let i = 0; i < 205; i++) P.sentryGuardar("aviso " + i + "\n");
    ok(fs.readFileSync(pend, "utf8").trim().split("\n").length === 200, "se guardan como mucho 200 (los más viejos se descartan)");
    fs.unlinkSync(pend);

    // 3) La impresora de caja falla: a los 2 minutos se avisa una vez cuántos tickets esperan
    const t0 = Date.now(), ahora = Date.now; let dt = 0; Date.now = () => t0 + dt;
    const cola = [{ id: 1, printer: "caja" }, { id: 2, printer: "caja" }, { id: 3, printer: "cocina" }];
    const papel = "Impresora «CAJA»: revisa papel y cable; se reintenta solo.";
    P.printerFalla("caja", cola, papel); dt = 60e3; P.printerFalla("caja", cola, papel);
    ok(!logs.some((l) => /lleva .* sin imprimir/.test(l)), "al minuto todavía no avisa");
    const antesImp = enviados.length;
    dt = 130e3; P.printerFalla("caja", cola, papel); dt = 200e3; P.printerFalla("caja", cola, papel);
    const imp = logs.filter((l) => /sin imprimir/.test(l));
    ok(imp.length === 1 && /Impresora «Caja» lleva 2 min sin imprimir \(2 tickets esperando\): Impresora «CAJA»: revisa papel/.test(imp[0]), "a los 2 min avisa una vez, con los tickets que esperan y el motivo (" + imp.join(" | ") + ")");
    await espera(30);
    ok(enviados.length === antesImp + 1 && /lleva 2 min sin imprimir/.test(mensajes().pop()), "y ese aviso llega a Sentry");

    // 4) Binance una hora sin poder revisar: se avisa una vez que los pagos quedan sin confirmar
    dt = 0; const e = new Error("getaddrinfo ENOTFOUND api.binance.com");
    await P.reportCheck("binance", e); dt = 30 * 60e3; await P.reportCheck("binance", e);
    ok(!logs.some((l) => /sin poder revisar pagos/.test(l)), "a la media hora todavía no avisa");
    dt = 61 * 60e3; await P.reportCheck("binance", e); dt = 70 * 60e3; await P.reportCheck("binance", e);
    const bn = logs.filter((l) => /sin poder revisar pagos/.test(l));
    ok(bn.length === 1 && /binance lleva 61 min sin poder revisar pagos/.test(bn[0]) && /quedan sin confirmar/.test(bn[0]), "a la hora avisa una vez (" + bn.join(" | ") + ")");
    dt = 80 * 60e3; await P.reportCheck("binance", null); dt = 90 * 60e3; await P.reportCheck("binance", e); dt = 100 * 60e3; await P.reportCheck("binance", e);
    ok(logs.filter((l) => /sin poder revisar pagos/.test(l)).length === 1, "si se conecta, la cuenta empieza de nuevo");
    await espera(30);
    ok(mensajes().some((m) => /binance lleva 61 min sin poder revisar pagos/.test(m)), "el aviso de la hora llega a Sentry aunque el motivo sea un corte de red");

    // 5) Lo que se arregla solo no va a Sentry (queda en puente.log); lo demás sí
    const pasajeros = ["ERROR binance: getaddrinfo ENOTFOUND api.binance.com", "ERROR binance: read ECONNRESET", "ERROR binance: no respondió a tiempo",
      "ERROR binance: Client network socket disconnected before secure TLS connection was established", "ERROR paypal: fetch failed (UND_ERR_HEADERS_TIMEOUT)",
      "ERROR (correo): fetch failed", "ERROR (cola de impresión): pos_print_next: 520 <!DOCTYPE html>",
      "ERROR (cola de impresión): pos_print_next: 503 {\"code\":\"PGRST002\",\"message\":\"Could not query the database for the schema cache. Retrying.\"}",
      "ERROR #6287 (caja): Impresora «CAJA»: revisa papel y cable; se reintenta solo.", "ERROR #3371 (cocina): fetch failed"];
    const deVerdad = ["ERROR binance: 400 Signature for this request is not valid.", "ERROR al enviar el cierre por correo: Sin destinatarios",
      "ERROR (cola de impresión): pos_print_next: 401 JWT expired", "ERROR: no se pudo anotar el trabajo impreso #5: EACCES"];
    const antes5 = enviados.length;
    for (const l of pasajeros.concat(deVerdad)) P.log(l);
    await espera(50);
    const nuevos5 = mensajes().slice(antes5);
    ok(pasajeros.every((l) => P.pasajero(l)) && !deVerdad.some((l) => P.pasajero(l)), "reconoce cuáles se arreglan solos");
    ok(nuevos5.length === deVerdad.length && deVerdad.every((l) => nuevos5.includes(l)), "a Sentry solo van los " + deVerdad.length + " de verdad (" + JSON.stringify(nuevos5) + ")");
    ok(pasajeros.every((l) => logs.some((x) => x.endsWith(l))), "y todos quedan en el log");

    // 6) La cola sin conectarse con la base: a los 3 min avisa una vez (aunque la laptop recién prenda); al volver, solo el log
    dt = 0; const antes6 = enviados.length;
    P.colaFalla("pos_print_next: 503 {}"); dt = 120e3; P.colaFalla("pos_print_next: 503 {}");
    ok(!logs.some((l) => /cola de impresión lleva/.test(l)), "a los 2 min todavía no avisa");
    dt = 185e3; P.colaFalla("fetch failed"); dt = 300e3; P.colaFalla("fetch failed");
    const col = logs.filter((l) => /cola de impresión lleva/.test(l));
    ok(col.length === 1 && /lleva 3 min sin conectarse con la base \(fetch failed\): no salen comandas ni tickets/.test(col[0]), "a los 3 min avisa una vez (" + col.join(" | ") + ")");
    await espera(30);
    ok(enviados.length === antes6 + 1, "y ese aviso llega a Sentry");
    dt = 360e3; P.colaBien();
    ok(logs.some((l) => /cola de impresión volvió a conectarse tras 6 min/.test(l)), "al volver queda en el log cuánto duró");
    dt = 400e3; P.colaFalla("fetch failed"); dt = 500e3; P.colaFalla("fetch failed");
    ok(logs.filter((l) => /cola de impresión lleva/.test(l)).length === 1, "un corte nuevo empieza la cuenta de cero");
    Date.now = ahora;
  } finally { console.log = real; }
  if (fallos) { console.log(fallos + " FALLARON"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE LOS AVISOS DEL PUENTE PASARON");
  process.exit(0);
})().catch((e) => { console.log("ERROR: " + e.stack); process.exit(1); });
