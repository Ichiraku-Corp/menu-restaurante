// Puente con el internet o la base caídos (30/12): el puente de verdad corre aparte, con el tiempo 20 veces más rápido, y
// pasa por cada caída: sin internet (DNS), la base apagada, la base respondiendo 500/502/503/504/52x, la base colgada, la
// sesión vencida (401/403), la clave rechazada, la respuesta cortada a la mitad, y luego la base que vuelve. En cada una:
//  · el puente no se cae ni se reinicia, no gira en vacío (CPU) ni llena el registro, y sigue preguntando a su ritmo;
//  · las tablets siguen mandando pedidos por la red del local y salen la comanda de cocina y la copia de caja;
//  · las cámaras (IMOU, cada una con su clave) esperan cada vez más y su clave no sale nunca (registro, Sentry, base);
//  · una actualización en prueba se confirma igual (la caída no la hace volver a la versión anterior);
//  · config.json con un error de escritura no tumba nada, ni una dirección mal escrita o un archivo que no se puede leer en la app.
// Cuando la base vuelve: lo hecho sin internet se sube una sola vez, sin repetir.
// Uso: node pruebas-navegador/puente-caidas.js   (todo se simula: no usa internet, ni la red del local, ni impresoras)
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), net = require("net"), { spawn } = require("child_process");
let fallos = 0;
function ok(c, m) { process.stdout.write((c ? "ok: " : "FALLÓ: ") + m + "\n"); if (!c) fallos++; }
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const K = 20;                       // el reloj del puente corre 20 veces más rápido: 1 minuto suyo son 3 s de verdad
const MIN = 60e3 / K;               // un minuto del puente, en milisegundos de verdad
const CLAVE_CAM = "CLAVE-EDO-9F0ABC";

// Lo que se carga antes del puente: reloj rápido, DNS falso (solo «base.prueba»; lo demás no existe), Sentry simulado
// (se anota lo que llegaría) y la red del local escondida (la búsqueda de cámaras no sale a ninguna red de verdad)
const PRELOAD = `
const K = ${K}, fs = require("fs"), net = require("net"), dns = require("dns"), https = require("https"), os = require("os");
const t0 = Date.now(), ahora = Date.now;
Date.now = () => t0 + (ahora() - t0) * K;
const st = global.setTimeout, si = global.setInterval;
global.setTimeout = (fn, ms, ...a) => st(fn, Math.max(0, (Number(ms) || 0) / K), ...a);
global.setInterval = (fn, ms, ...a) => si(fn, Math.max(1, (Number(ms) || 0) / K), ...a);
const real = dns.lookup;
dns.lookup = function (host, o, cb) {
  if (typeof o === "function") { cb = o; o = {}; }
  if (net.isIP(host) || host === "localhost") return real.call(this, host, o, cb);
  if (host === "base.prueba" && !fs.existsSync(process.env.PRUEBA_SIN_DNS)) return real.call(this, "127.0.0.1", o, cb);
  const e = Object.assign(new Error("getaddrinfo ENOTFOUND " + host), { code: "ENOTFOUND", hostname: host, syscall: "getaddrinfo" });
  process.nextTick(cb, e);
};
const req0 = https.request;
https.request = function (opts, cb) {
  if (!opts || !/sentry\\.io$/.test(opts.hostname || "")) return req0.apply(this, arguments);
  const { EventEmitter } = require("events"), req = new EventEmitter();
  req.end = (b) => { fs.appendFileSync(process.env.PRUEBA_SENTRY, Buffer.from(String(b || "")).toString("base64") + "\\n");
    st(() => { const res = new EventEmitter(); res.statusCode = 200; res.resume = () => {}; cb(res); }, 1); };
  req.destroy = () => {}; return req;
};
os.networkInterfaces = () => ({ lo: [{ address: "127.0.0.1", family: "IPv4", internal: true, netmask: "255.0.0.0" }] });
`;

// Base (Supabase) simulada; «modo» cambia en vivo
async function baseFalsa() {
  const st = { modo: "ok", login: "ok", pedidos: [], cola: [], subidos: [], hechos: [], colgados: [], sockets: new Set(), token: 0, checks: [] };
  const json = (res, code, o) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(o === undefined ? "" : JSON.stringify(o)); };
  const srv = http.createServer((req, res) => {
    const partes = []; req.on("data", (d) => partes.push(d));
    req.on("end", () => {
      const b = Buffer.concat(partes).toString(), ruta = req.url.split("?")[0], rpc = (ruta.match(/^\/rest\/v1\/rpc\/(\w+)/) || [])[1] || ruta;
      st.pedidos.push({ at: Date.now(), rpc, modo: st.modo, cuerpo: b, auth: String(req.headers.authorization || "") });
      const m = st.modo;
      if (m === "colgada") { st.colgados.push(res); return; }
      if (/^5\d\d$/.test(m)) { res.writeHead(Number(m), { "Content-Type": "text/html" }); return res.end("<!DOCTYPE html><title>" + m + "</title>"); }
      if (m === "cortada") { res.writeHead(200, { "Content-Type": "application/json", "Content-Length": "4000" }); res.write('[{"id":'); return setTimeout(() => res.socket && res.socket.destroy(), 5); }
      if (ruta.startsWith("/auth/v1/token")) {
        if (st.login === "mal") return json(res, 400, { error: "invalid_grant", error_description: "Invalid login credentials" });
        st.token++; return json(res, 200, { access_token: "tk" + st.token, refresh_token: "rf" + st.token, expires_in: 3600 });
      }
      if (m === "401") return json(res, 401, { code: "PGRST301", message: "JWT expired" });
      if (m === "403") return json(res, 403, { code: "42501", message: "permission denied for function " + rpc });
      let a = {}; try { a = b ? JSON.parse(b) : {}; } catch (e) { /* nada */ }
      if (rpc === "pos_print_next") return json(res, 200, st.cola);   // como la de verdad: el trabajo vuelve hasta que se confirma
      if (rpc === "pos_print_done") { st.hechos.push(a); st.cola = st.cola.filter((j) => j.id !== a.p_id); return json(res, 204); }
      if (rpc === "pos_offline_sync" || rpc === "pos_offline_pay") {
        if (st.subida === "503") { res.writeHead(503, { "Content-Type": "application/json" }); return res.end('{"message":"canceling statement due to statement timeout"}'); }
        st.subidos.push(a.p_entry); return json(res, 200, { order_id: 77, platos: 1 });
      }
      if (rpc === "pos_lan_token") return json(res, 200, { token: "llave-prueba" });
      if (rpc === "pos_bridge_check") { st.checks.push(a); return json(res, 200, null); }
      if (rpc === "pos_bridge_printers" || rpc === "pos_bridge_menu") return json(res, 200, {});
      if (rpc === "cam_pendientes" || rpc === "pos_report_next" || rpc === "cam_viejas") return json(res, 200, []);
      return json(res, 200, null);
    });
  });
  srv.on("connection", (s) => { st.sockets.add(s); s.on("close", () => st.sockets.delete(s)); });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  st.puerto = srv.address().port;
  st.cortarTodo = () => { for (const s of st.sockets) s.destroy(); st.colgados = []; };
  st.cerrar = () => new Promise((r) => { srv.close(() => r()); st.cortarTodo(); });
  st.abrir = () => new Promise((r) => srv.listen(st.puerto, "127.0.0.1", r));
  st.srv = srv;
  return st;
}
// Impresora simulada (puerto 9100 de otra máquina): junta lo que recibe
async function impresoraFalsa() {
  const st = { recibido: [] };
  st.srv = net.createServer((s) => { const ch = []; s.on("data", (d) => ch.push(d)); s.on("end", () => st.recibido.push(Buffer.concat(ch).toString("latin1"))); s.on("error", () => {}); });
  await new Promise((r) => st.srv.listen(0, "127.0.0.1", r));
  st.puerto = st.srv.address().port;
  return st;
}
const puertoLibre = () => new Promise((r) => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => r(p)); }); });
// CPU que usó el proceso (Linux: /proc/<pid>/stat, en centésimas de segundo); en otros sistemas no se mide
function cpu(pid) { try { const f = fs.readFileSync("/proc/" + pid + "/stat", "utf8").split(") ")[1].split(" "); return (Number(f[11]) + Number(f[12])) * 10; } catch (e) { return null; } }

(async () => {
  const B = await baseFalsa(), cocina = await impresoraFalsa(), caja = await impresoraFalsa(), appPort = await puertoLibre();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "puente-caidas-"));
  fs.copyFileSync(path.join(__dirname, "..", "puente", "puente.js"), path.join(dir, "puente.js"));
  fs.copyFileSync(path.join(__dirname, "..", "puente", "logo.pbm"), path.join(dir, "logo.pbm"));
  fs.mkdirSync(path.join(dir, "app")); fs.writeFileSync(path.join(dir, "app", "pos.html"), "<!DOCTYPE html><title>Caja</title>");
  fs.writeFileSync(path.join(dir, "llave-red-local.txt"), "llave-prueba");
  let roto = false; try { fs.symlinkSync("/proc/self/mem", path.join(dir, "app", "roto.js")); roto = process.platform === "linux"; } catch (e) { /* aquí no se puede */ }
  // Una actualización en prueba: la 8 recién instalada sobre la 7 (si no arrancara bien 3 veces, volvería sola a la 7)
  fs.writeFileSync(path.join(dir, "version.txt"), "8");
  fs.mkdirSync(path.join(dir, "respaldo")); fs.writeFileSync(path.join(dir, "respaldo", "puente.js"), "// versión 7\n");
  fs.writeFileSync(path.join(dir, "actualizacion-en-prueba.json"), JSON.stringify({ version: 8, from: 7, files: ["puente.js"], tries: 0 }));
  const CFG = path.join(dir, "config.json");
  const config = { supabase_url: "http://base.prueba:" + B.puerto, anon_key: "x", email: "impresora@x", password: "x", app_port: appPort,
    printers: { cocina: { ip: "127.0.0.1", port: cocina.puerto }, caja: { ip: "127.0.0.1", port: caja.puerto } },
    correo: { host: "127.0.0.1", port: 9, secure: false, user: "caja@x", password: "x" },
    binance: { api_key: "k", api_secret: "s" },
    camaras: { marca: "imou", claves: { Edo: CLAVE_CAM } } };
  fs.writeFileSync(CFG, JSON.stringify(config, null, 2));
  const SIN_DNS = path.join(dir, "prueba-sin-dns"), SENTRY = path.join(dir, "prueba-sentry.txt"), PRE = path.join(dir, "prueba-reloj.js");
  fs.writeFileSync(PRE, PRELOAD);
  const env = Object.assign({}, process.env, { PUENTE_CONFIG: CFG, PUENTE_BASE_MS: String(Math.round(20e3 / K)), PRUEBA_SIN_DNS: SIN_DNS, PRUEBA_SENTRY: SENTRY });
  delete env.PUENTE_SIN_SENTRY;
  const hijo = spawn(process.execPath, ["--require", PRE, path.join(dir, "puente.js")], { cwd: dir, env, stdio: ["ignore", "pipe", "pipe"] });
  let salida = "", salio = null;
  hijo.stdout.on("data", (d) => { salida += d; }); hijo.stderr.on("data", (d) => { salida += d; });
  hijo.on("exit", (code, sig) => { salio = { code, sig, at: Date.now() }; });
  process.on("exit", () => { try { hijo.kill(); } catch (e) { /* ya salió */ } });   // que no quede un puente suelto con el puerto 47811
  const registro = () => { try { return fs.readFileSync(path.join(dir, "puente.log"), "utf8").split("\n").filter(Boolean); } catch (e) { return []; } };
  const lan = (p, cuerpo) => fetch("http://127.0.0.1:" + appPort + p, { method: cuerpo ? "POST" : "GET", headers: { "x-sinred": "llave-prueba", "Content-Type": "application/json" },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined, signal: AbortSignal.timeout(15000) }).then(async (r) => ({ status: r.status, body: await r.json() }), (e) => ({ status: 0, body: { error: e.message } }));
  let n = 0;
  const pedido = (mesa) => ({ uuid: "srcaida" + String(++n).padStart(4, "0"), device: "Tablet Feria", emp: 1, emp_name: "Nami", pin: "1111", added: false,
    order: { tmp: "sr-" + (5000 + n), kind: "mesa", table_id: 7, label: mesa }, items: [{ dish_id: 4, name: "Gyozas", qty: 2, notes: "", unit_price: 5 }] });
  const enviados = [];

  try {
    // Arranque con la base bien (saca su sesión)
    for (let i = 0; i < 100 && !registro().some((l) => /Puente iniciado/.test(l)); i++) await espera(50);
    ok(registro().some((l) => /Puente iniciado/.test(l)), "el puente arranca (" + (salio ? "salió: " + salida.slice(-400) : "corriendo") + ")");
    await espera(MIN);

    const fases = [
      { nombre: "sin internet (DNS)", min: 4, largo: true, antes: () => { fs.writeFileSync(SIN_DNS, "1"); B.cortarTodo(); } },
      { nombre: "base apagada (conexión rechazada)", min: 1, antes: () => { fs.rmSync(SIN_DNS, { force: true }); return B.cerrar(); } },
      { nombre: "base con 500/502/503/504/520/522/524", min: 2.5, antes: () => B.abrir(), codigos: ["500", "502", "503", "504", "520", "522", "524"] },
      { nombre: "base colgada (acepta y nunca contesta)", min: 2, antes: () => { B.modo = "colgada"; } },
      { nombre: "sesión vencida (401)", min: 1, antes: () => { B.modo = "401"; } },
      { nombre: "sin permiso (403)", min: 1, antes: () => { B.modo = "403"; } },
      { nombre: "clave de la cuenta impresora rechazada", min: 1, antes: () => { B.modo = "401"; B.login = "mal"; } },
      { nombre: "respuesta cortada a la mitad", min: 1, antes: () => { B.modo = "cortada"; B.login = "ok"; } },
      // La base vuelve a medias: la cola de impresión ya contesta, pero subir lo hecho sin internet sigue fallando (saturada)
      { nombre: "la base vuelve a medias (la subida falla)", min: 2, medias: true, antes: () => { B.modo = "ok"; B.subida = "503"; B.cortarTodo(); } },
    ];
    for (const f of fases) {
      const p0 = B.pedidos.length, l0 = registro().length, c0 = cpu(hijo.pid), t0 = Date.now();
      await f.antes();
      if (f.codigos) {
        for (const c of f.codigos) { B.modo = c; await espera((f.min * MIN) / f.codigos.length); }
      } else {
        if (f.medias) f.desde = registro().length;
        if (f.largo) { await espera(MIN); f.desde = registro().length; await espera(f.min * MIN / 2 - MIN); } else await espera(f.min * MIN / 2);
        if (f.largo) {
          // Una dirección mal escrita y un archivo de la app que no se puede leer: responde con un error y sigue funcionando
          const raro = (ruta) => new Promise((r) => { const q = http.get({ host: "127.0.0.1", port: appPort, path: ruta, timeout: 3000 }, (x) => { x.resume(); x.on("end", () => r(x.statusCode)); x.on("error", () => r("cortada")); });
            q.on("error", () => r("cortada")); q.on("timeout", () => { q.destroy(); r("sin respuesta"); }); });
          const r1 = await raro("/%E0%A4%A"), r2 = roto ? await raro("/roto.js") : "no se prueba";
          await espera(200);
          ok(!salio && (await lan("/api/sinred/hola")).body.ok, `una dirección mal escrita (${r1}) y un archivo que no se puede leer (${r2}) no tumban el puente` + (salio ? ": " + salida.slice(-500) : ""));
        }
        // A media caída, una tablet manda un pedido por la red del local: sale en cocina y en caja
        const e = pedido("Feria " + n), k0 = cocina.recibido.length, j0 = caja.recibido.length;
        const r = await lan("/api/sinred/enviar", e);
        enviados.push(e.uuid);
        for (let i = 0; i < 80 && (cocina.recibido.length === k0 || caja.recibido.length === j0); i++) await espera(25);
        ok(r.status === 200 && r.body.ok && r.body.impreso, f.nombre + ": la tablet manda el pedido por la laptop y se imprime (" + JSON.stringify(r.body) + ")");
        ok(cocina.recibido.slice(k0).some((t) => t.includes(e.order.label) && t.includes("SIN INTERNET")) && caja.recibido.slice(j0).some((t) => /ORDEN SIN INTERNET/.test(t)),
          f.nombre + ": salen la comanda de cocina y la copia de caja");
        await espera(f.min * MIN / 2);
      }
      const dt = (Date.now() - t0) / MIN, nuevos = B.pedidos.slice(p0), lineas = registro().slice(l0).filter((l) => !/  Sin internet: /.test(l)), porRpc = {};
      nuevos.forEach((p) => { porRpc[p.rpc] = (porRpc[p.rpc] || 0) + 1; });
      const porMin = (k) => (porRpc[k] || 0) / dt, c1 = cpu(hijo.pid);
      const uso = c0 == null || c1 == null ? null : (c1 - c0) / (Date.now() - t0);
      console.log(`   ${f.nombre}: ${dt.toFixed(1)} min · ${(lineas.length / dt).toFixed(1)} líneas/min · ${(nuevos.length / dt).toFixed(1)} pedidos a la base/min ${JSON.stringify(porRpc)}` +
        (uso == null ? "" : ` · CPU ${(uso * 100).toFixed(0)} %`));
      ok(!salio, f.nombre + ": el puente sigue corriendo" + (salio ? " (salió con " + salio.code + "): " + salida.slice(-600) : ""));
      ok(lineas.length / dt <= 6, f.nombre + `: no llena el registro (${(lineas.length / dt).toFixed(1)} líneas por minuto)` + (lineas.length / dt > 6 ? "\n      " + lineas.slice(-8).join("\n      ") : ""));
      if (f.largo || f.medias) {   // pasado el primer minuto ya se dijo todo: lo que se repite cada minuto es lo que llena el registro en una noche
        // (quedan avisos de una vez: la actualización confirmada, la cola 3 min sin base, la tasa cada 5 min…; antes, además,
        //  «ERROR (correo): fetch failed» cada minuto, toda la noche)
        const resto = registro().slice(f.desde).filter((l) => !/  Sin internet: /.test(l)), veces = {};
        resto.forEach((l) => { const k = l.replace(/^.*?  /, "").replace(/\d+/g, "#"); veces[k] = (veces[k] || 0) + 1; });
        const repetidas = Object.keys(veces).filter((k) => veces[k] > 1);
        const mins = f.largo ? dt - 1 : dt;
        ok(!repetidas.length && resto.length / mins <= 2, f.nombre + `: ${f.largo ? "después del primer minuto " : ""}nada se repite en el registro (${(resto.length / mins).toFixed(1)} líneas por minuto)` +
          (repetidas.length ? "\n      se repite: " + repetidas.join("\n      se repite: ") : ""));
      }
      if (!f.medias) ok(porMin("cam_pendientes") <= 6, f.nombre + `: las cámaras esperan cada vez más para volver a preguntar (${porMin("cam_pendientes").toFixed(1)} por minuto; sin caída, 20)`);
      // (cada vuelta que necesita la base lo intenta a su ritmo, de 20 s o más; antes las cámaras lo hacían cada 3 s: 27-31 por minuto)
      if (!f.medias) ok(porMin("/auth/v1/token") <= 15, f.nombre + `: no insiste con la entrada de la cuenta impresora (${porMin("/auth/v1/token").toFixed(1)} por minuto)`);
      if (!f.medias) ok(porMin("pos_print_next") <= 8, f.nombre + `: la cola de impresión espera cada vez más (${porMin("pos_print_next").toFixed(1)} por minuto; sin caída, 30)`);
      if (uso != null) ok(uso < 0.5, f.nombre + `: no gira en vacío (CPU ${(uso * 100).toFixed(0)} % con el reloj 20 veces más rápido)`);
    }

    // config.json con un error de escritura en plena caída: sigue igual y avisa la línea; al corregirlo se vuelve a leer
    const textoCfg = fs.readFileSync(CFG, "utf8");
    fs.writeFileSync(CFG, textoCfg.replace('"marca": "imou",', '"marca": "imou"'));
    await espera(1.2 * MIN);
    const eCfg = pedido("Edo " + n), r0 = await lan("/api/sinred/enviar", eCfg); enviados.push(eCfg.uuid);
    ok(r0.body.ok && r0.body.impreso && registro().some((l) => /config\.json tiene un error de escritura \(línea \d+/.test(l)) && !salio,
      "config.json roto en plena caída: avisa la línea del error y la laptop sigue tomando e imprimiendo pedidos");
    fs.writeFileSync(CFG, textoCfg);
    await espera(1.2 * MIN);
    ok(fs.readFileSync(path.join(dir, "config.bueno.json"), "utf8") === textoCfg, "y la copia buena de config.json sigue siendo la buena");

    // La impresora de cocina se apaga en plena caída: la comanda queda guardada y sale sola cuando vuelve (antes se perdía)
    await new Promise((r) => cocina.srv.close(r));
    const eImp = pedido("Tokio " + n), rImp = await lan("/api/sinred/enviar", eImp); enviados.push(eImp.uuid);
    const est1 = await lan("/api/sinred/estado");
    ok(rImp.body.ok && rImp.body.impreso === false && /se reimprime sola/.test(rImp.body.error) && est1.body.reimprimir && est1.body.reimprimir.pendientes === 1,
      "con la impresora de cocina apagada, la comanda queda por reimprimir y las tablets lo ven (" + JSON.stringify(est1.body.reimprimir) + ")");
    await new Promise((r) => cocina.srv.listen(cocina.puerto, "127.0.0.1", r));
    for (let i = 0; i < 60 && !cocina.recibido.some((t) => t.includes(eImp.order.label)); i++) await espera(100);
    // La impresora recibe el papel un momento antes de que el puente anote la reimpresión como hecha (30/12: 1 de 3 corridas
    // miraba justo en medio): se espera a que lo anote, hasta 3 s
    let est2 = await lan("/api/sinred/estado");
    for (let i = 0; i < 30 && est2.body.reimprimir && est2.body.reimprimir.pendientes !== 0; i++) { await espera(100); est2 = await lan("/api/sinred/estado"); }
    ok(cocina.recibido.filter((t) => t.includes(eImp.order.label)).length === 1 && est2.body.reimprimir.pendientes === 0,
      "al volver la impresora, la comanda sale sola una vez (" + JSON.stringify(est2.body.reimprimir) + ")");
    ok(registro().filter((l) => /No se pudo leer la tasa del BCV, se reintenta en 5 min/.test(l)).length >= 3, "la tasa del BCV se siguió reintentando cada 5 min durante toda la caída");

    // La actualización en prueba se confirmó aunque la base estuvo caída todo el tiempo
    ok(!fs.existsSync(path.join(dir, "actualizacion-en-prueba.json")) && registro().some((l) => /Actualización confirmada/.test(l)),
      "una actualización en prueba se confirma aunque la base esté caída (a los 2 min de funcionar)");
    ok(fs.readFileSync(path.join(dir, "version.txt"), "utf8") === "8" && !fs.existsSync(path.join(dir, "version-fallida.txt")) && fs.readFileSync(path.join(dir, "puente.js"), "utf8").length > 1000,
      "y la caída no la hace volver a la versión anterior");

    // Vuelve la base: lo hecho sin internet se sube una sola vez, la cola imprime y las cámaras vuelven a preguntar
    B.modo = "ok"; B.subida = "ok"; B.cortarTodo();
    B.cola = [{ id: 901, printer: "cocina", body: "^Tokio 2\n=\n^1 Ramen\n=", status: "pendiente", attempts: 0, items: null }];
    const p0 = B.pedidos.length;
    await espera(2.5 * MIN);
    const subidos = B.subidos.map((e) => e.uuid);
    ok(enviados.every((u) => subidos.filter((x) => x === u).length === 1) && subidos.length === enviados.length,
      `al volver la base se sube cada pedido hecho sin internet una sola vez (${subidos.length} subidos de ${enviados.length})`);
    await espera(1.5 * MIN);
    ok(B.subidos.length === enviados.length, "y no se vuelven a subir en las vueltas siguientes");
    ok(B.hechos.some((h) => h.p_id === 901 && h.p_ok) && cocina.recibido.some((t) => t.includes("Ramen")), "la cola de impresión vuelve a imprimir");
    const tras = B.pedidos.slice(p0).filter((p) => p.rpc === "cam_pendientes").length;
    ok(tras >= 10, `las cámaras vuelven a preguntar seguido (${tras} veces en 4 min)`);
    ok(B.checks.some((c) => c.p_version === 8), "y el puente cuenta a la base que está en la versión 8");
    const est = await lan("/api/sinred/estado");
    ok(est.body.ok && est.body.online === true && est.body.pendientes === 0, "la laptop dice a las tablets que hay internet y nada por subir (" + JSON.stringify(est.body) + ")");

    // La clave de la cámara no sale nunca: ni al registro, ni a Sentry, ni a la base
    const sentry = fs.existsSync(SENTRY) ? fs.readFileSync(SENTRY, "utf8").split("\n").filter(Boolean).map((x) => Buffer.from(x, "base64").toString()) : [];
    const todo = registro().join("\n") + salida + sentry.join("\n") + B.pedidos.map((p) => p.cuerpo + p.auth).join("\n");
    ok(!todo.includes(CLAVE_CAM), "la clave de la cámara no aparece en el registro, en Sentry ni en lo que se manda a la base");
    const avisos = sentry.map((b) => { try { const ev = JSON.parse(b.split("\n")[2]); return ev.message ? ev.message.formatted : ev.exception.values[0].value; } catch (e) { return "?"; } });
    console.log("   avisos a Sentry: " + JSON.stringify(avisos));
    ok(avisos.length <= 10 && !avisos.some((a) => /terminated|se cortó|5\d\d <|fetch failed/.test(a) && !/lleva \d+ min/.test(a)),
      `a Sentry solo van avisos de verdad, no los cortes que se arreglan solos (${avisos.length})`);
    ok(!salio, "el puente nunca se cayó ni se reinició" + (salio ? ": " + salida.slice(-600) : ""));
  } catch (e) {
    fallos++; console.log("FALLÓ: la prueba se cayó: " + (e && e.stack || e));
  } finally {
    try { hijo.kill(); } catch (e) { /* nada */ }
    B.cortarTodo(); B.srv.close(); cocina.srv.close(); caja.srv.close();
  }
  if (fallos) { console.log("\n" + fallos + " prueba(s) fallaron\n--- últimas líneas del puente ---\n" + registro().slice(-25).join("\n")); process.exit(1); }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log("\nEL PUENTE AGUANTA LAS CAÍDAS DEL INTERNET Y DE LA BASE");
  process.exit(0);
})();
