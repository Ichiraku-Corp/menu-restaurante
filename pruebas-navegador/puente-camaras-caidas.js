// Cámaras sueltas (IMOU) con el internet o la base caídos (30/12): {"camaras": {"marca": "imou", "claves": {"Edo": "…"}}}.
//  · Con la base caída, colgada, la sesión vencida o la clave de la cuenta rechazada, la laptop pregunta cada vez más
//    espaciado (6 s, 12, 24 y hasta cada minuto) en vez de cada 3 s; antes insistía 20 veces por minuto y, con la clave
//    rechazada, eran 20 entradas por minuto a la cuenta impresora (Supabase bloquea al que insiste).
//  · Una cámara que corta la foto a la mitad (el wifi que se cae) ya no deja trabadas las cámaras para siempre.
//  · La clave de una cámara solo viaja como huella (Digest), nunca tal cual: ni a otro aparato de la red que pida «Basic»,
//    ni al registro, ni a la base.
//  · Mientras tanto la laptop sigue tomando pedidos por la red del local.
// Uso: node pruebas-navegador/puente-camaras-caidas.js   (la base y las cámaras se simulan; no usa internet ni la red del local)
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), net = require("net"), dns = require("dns"), crypto = require("crypto");
let fallos = 0;
function ok(c, m) { process.stdout.write((c ? "ok: " : "FALLÓ: ") + m + "\n"); if (!c) fallos++; }
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const md5 = (t) => crypto.createHash("md5").update(t).digest("hex");
const CLAVE = "CLAVE-EDO-77";

// Sin internet de verdad: solo existe «base.prueba» (y se puede apagar); la red del local se esconde (no se buscan cámaras en ella)
let sinDns = false, buscadas = 0;
const lookup0 = dns.lookup;
dns.lookup = function (host, o, cb) {
  if (typeof o === "function") { cb = o; o = {}; }
  if (net.isIP(host) || host === "localhost") return lookup0.call(this, host, o, cb);
  if (host === "base.prueba") { buscadas++; if (!sinDns) return lookup0.call(this, "127.0.0.1", o, cb); }
  process.nextTick(cb, Object.assign(new Error("getaddrinfo ENOTFOUND " + host), { code: "ENOTFOUND", hostname: host }));
};
os.networkInterfaces = () => ({ lo: [{ address: "127.0.0.1", family: "IPv4", internal: true, netmask: "255.0.0.0" }] });

// Cámara IMOU simulada: pide Digest con su clave y da la foto; «cortar» la corta a la mitad
const FOTO = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(4000), Buffer.from([0xff, 0xd9])]);
async function camara(clave) {
  const st = { pedidos: [], cortar: false, srv: null };
  st.srv = http.createServer((req, res) => {
    st.pedidos.push({ url: req.url, auth: req.headers.authorization || "" });
    const a = req.headers.authorization || "", reto = { "WWW-Authenticate": 'Digest realm="Login to 9F0ABC", qop="auth", nonce="6e6f6e6365", opaque="ffee"' };
    if (!/^Digest /.test(a)) { res.writeHead(401, reto); return res.end(); }
    const p = {}; a.slice(7).replace(/(\w+)=(?:"([^"]*)"|([^,\s]*))/g, (m, k, q, u) => { p[k] = q !== undefined ? q : u; return m; });
    if (p.response !== md5(`${md5(`${p.username}:${p.realm}:${clave}`)}:${p.nonce}:${p.nc}:${p.cnonce}:${p.qop}:${md5(`GET:${p.uri}`)}`)) { res.writeHead(401, reto); return res.end(); }
    if (st.cortar) { res.writeHead(200, { "Content-Type": "image/jpeg", "Content-Length": FOTO.length }); res.write(FOTO.subarray(0, 300)); return setTimeout(() => req.socket.destroy(), 20); }
    res.writeHead(200, { "Content-Type": "image/jpeg" }); res.end(FOTO);
  });
  await new Promise((r) => st.srv.listen(0, "127.0.0.1", r));
  st.dir = "127.0.0.1:" + st.srv.address().port;
  return st;
}

(async () => {
  // Base simulada: «modo» ok, 503, colgada, 401, mal (clave de la cuenta rechazada)
  const B = { modo: "ok", pedidos: [], fotos: [], listas: [], colgados: [], sockets: new Set() };
  const srv = http.createServer((req, res) => {
    const partes = []; req.on("data", (d) => partes.push(d));
    req.on("end", () => {
      const b = Buffer.concat(partes).toString(), rpc = (req.url.match(/^\/rest\/v1\/rpc\/(\w+)/) || [])[1] || req.url.split("?")[0];
      B.pedidos.push({ rpc, cuerpo: b });
      const json = (code, o) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
      if (B.modo === "colgada") return B.colgados.push(res);
      if (B.modo === "503") { res.writeHead(503, { "Content-Type": "text/html" }); return res.end("<html>503</html>"); }
      if (rpc === "/auth/v1/token") return B.modo === "mal" ? json(400, { error: "invalid_grant", error_description: "Invalid login credentials" }) : json(200, { access_token: "tk", refresh_token: "rf", expires_in: 3600 });
      if (B.modo === "401") return json(401, { message: "JWT expired" });
      if (rpc === "cam_pendientes") { const l = B.fotos; B.fotos = []; return json(200, l); }
      if (rpc === "cam_foto_lista") { B.listas.push(JSON.parse(b)); return json(200, null); }
      if (req.url.startsWith("/storage/v1/object/camaras/")) return json(200, { Key: "ok" });
      json(200, null);
    });
  });
  srv.on("connection", (s) => { B.sockets.add(s); s.on("close", () => B.sockets.delete(s)); });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const puerto = srv.address().port;
  const cortarTodo = () => { for (const s of B.sockets) s.destroy(); B.colgados = []; };

  const cocina = { recibido: [] };
  cocina.srv = net.createServer((s) => { const ch = []; s.on("data", (d) => ch.push(d)); s.on("end", () => cocina.recibido.push(Buffer.concat(ch).toString("latin1"))); });
  await new Promise((r) => cocina.srv.listen(0, "127.0.0.1", r));

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "puente-camaras-caidas-"));
  const CFG = path.join(dir, "config.json");
  fs.copyFileSync(path.join(__dirname, "..", "puente", "puente.js"), path.join(dir, "puente.js"));
  fs.copyFileSync(path.join(__dirname, "..", "puente", "logo.pbm"), path.join(dir, "logo.pbm"));
  const config = (camaras) => {
    fs.writeFileSync(CFG, JSON.stringify({ supabase_url: "http://base.prueba:" + puerto, anon_key: "x", email: "x", password: "x",
      printers: { cocina: { ip: "127.0.0.1", port: cocina.srv.address().port }, caja: { ip: "127.0.0.1", port: cocina.srv.address().port } }, camaras }));
    const t = new Date(Date.now() + Math.floor(Math.random() * 1e6)); fs.utimesSync(CFG, t, t);
  };
  config({ marca: "imou", claves: { Edo: CLAVE } });   // tal cual el ejemplo: sin «hosts» ni «buscar»
  fs.writeFileSync(path.join(dir, "llave-red-local.txt"), "llave-prueba");
  process.env.PUENTE_CONFIG = CFG; process.env.PUENTE_SIN_SENTRY = "1"; process.env.PUENTE_BASE_MS = "300";
  const sueltos = []; process.on("unhandledRejection", (e) => sueltos.push(e)); process.on("uncaughtException", (e) => sueltos.push(e));
  const P = require(path.join(dir, "puente.js"));
  const lan = http.createServer((req, res) => P.srApi(req, res, req.url));
  await new Promise((r) => lan.listen(0, "127.0.0.1", r));
  const registro = () => { try { return fs.readFileSync(path.join(dir, "puente.log"), "utf8"); } catch (e) { return ""; } };
  const t0 = Date.now(), ahora = Date.now; let dt = 0; Date.now = () => t0 + dt;
  // Un minuto de cámaras: camTick cada 3 s (como en la laptop); cuenta cuántas veces se intentó llegar a la base
  const unMinuto = async () => {
    const p0 = B.pedidos.length, d0 = buscadas, l0 = registro().length;
    let errores = 0;
    for (let i = 0; i < 20; i++) { dt += 3000; try { await P.camTick(); } catch (e) { errores++; } }
    const nuevos = B.pedidos.slice(p0);
    return { cam: nuevos.filter((p) => p.rpc === "cam_pendientes").length, entrar: nuevos.filter((p) => p.rpc === "/auth/v1/token").length,
      dns: buscadas - d0, errores, lineas: registro().slice(l0).split("\n").filter(Boolean).length };
  };

  try {
    // 0) Con la base bien pregunta cada 3 s
    const a = await unMinuto();
    ok(a.cam === 20, `con la base bien pregunta cada 3 s (${a.cam} veces en un minuto)`);

    // 1) Cada caída: espera cada vez más, no lanza errores, no escribe en el registro
    const caidas = [
      ["sin internet (DNS)", () => { sinDns = true; cortarTodo(); }, (m) => m.dns],
      ["base apagada", () => { sinDns = false; return new Promise((r) => { srv.close(() => r()); cortarTodo(); }); }, (m) => m.dns],
      ["base con 503", () => new Promise((r) => srv.listen(puerto, "127.0.0.1", () => { B.modo = "503"; r(); })), (m) => m.cam],
      ["base colgada", () => { B.modo = "colgada"; }, (m) => m.cam],
      ["sesión vencida (401)", () => { cortarTodo(); B.modo = "401"; }, (m) => m.cam],
      ["clave de la cuenta impresora rechazada", () => { B.modo = "mal"; }, (m) => m.entrar],
    ];
    for (const [nombre, poner, intentos] of caidas) {
      await poner();
      const m = await unMinuto();
      ok(intentos(m) <= 5, `${nombre}: en un minuto intenta llegar a la base ${intentos(m)} veces (antes 20)`);
      ok(m.entrar <= 5, `${nombre}: entra a la cuenta impresora ${m.entrar} veces por minuto como mucho`);
      ok(m.errores === 0 && m.lineas === 0, `${nombre}: sin errores sueltos ni líneas en el registro (${m.errores} errores, ${m.lineas} líneas)`);
    }

    // 2) Con la base colgada, la laptop sigue tomando pedidos por la red del local enseguida
    B.modo = "colgada"; dt += 120e3;
    const colgado = P.camTick();
    const t1 = ahora();
    const r = await fetch("http://127.0.0.1:" + lan.address().port + "/api/sinred/enviar", { method: "POST", headers: { "x-sinred": "llave-prueba", "Content-Type": "application/json" },
      body: JSON.stringify({ uuid: "srcamcaida01", device: "Tablet", emp: 1, emp_name: "Nami", pin: "1111", order: { tmp: "sr-12345", kind: "mesa", table_id: 3, label: "Edo 3" },
        items: [{ dish_id: 4, name: "Gyozas", qty: 1, unit_price: 5 }] }) }).then((x) => x.json());
    ok(r.ok && r.impreso && ahora() - t1 < 1500, `mientras las cámaras esperan a la base colgada, un pedido por la red del local sale enseguida (${ahora() - t1} ms)`);
    await colgado;

    // 3) Vuelve la base: en un par de minutos vuelve a preguntar cada 3 s (la espera llega a un minuto como mucho; el primer
    //    intento puede caer en una conexión vieja que la base ya cerró)
    B.modo = "ok"; cortarTodo();
    await unMinuto(); await unMinuto();
    const b = await unMinuto();
    ok(b.cam === 20, `al volver la base, a los 2 minutos ya pregunta cada 3 s otra vez (${b.cam} veces en el tercer minuto)`);

    // 4) Una cámara que corta la foto a la mitad: se avisa el error y las cámaras no quedan trabadas
    const edo = await camara(CLAVE);
    config({ marca: "imou", claves: { Edo: CLAVE }, hosts: { Edo: edo.dir } }); P.reloadConfig();
    edo.cortar = true; B.fotos = [{ id: 51, canal: 1, detalle: "normal", camara: "Edo" }];
    dt += 3000;
    const fin = await Promise.race([P.camTick().then(() => "terminó"), espera(5000).then(() => "trabada")]);
    ok(fin === "terminó", "una cámara que corta la foto a la mitad no deja trabadas las cámaras (" + fin + ")");
    ok(B.listas.some((x) => x.p_id === 51 && /cort/.test(x.p_error || "")), "y la base sabe que la foto se cortó (" + JSON.stringify(B.listas.map((x) => x.p_error)) + ")");
    edo.cortar = false; B.listas = []; B.fotos = [{ id: 52, canal: 1, detalle: "normal", camara: "Edo" }];
    dt += 3000; await Promise.race([P.camTick(), espera(5000)]);
    ok(B.listas.some((x) => x.p_id === 52 && x.p_error === ""), "y la foto siguiente sale bien");

    // 5) Otro aparato de la red que pide la clave «Basic» (tal cual) no la recibe nunca; la cámara de verdad sí se encuentra
    const basicos = [];
    const basico = http.createServer((req, res) => { basicos.push(req.headers.authorization || ""); res.writeHead(401, { "WWW-Authenticate": 'Basic realm="NVR"' }); res.end(); });
    await new Promise((x) => basico.listen(0, "127.0.0.1", x));
    // (la cámara se cambió de dirección: la vieja ya no está y la laptop la busca entre lo que responde en la red)
    await new Promise((x) => edo.srv.close(x));
    const edo2 = await camara(CLAVE);
    config({ marca: "imou", claves: { Edo: CLAVE }, buscar: ["127.0.0.1:" + basico.address().port, edo2.dir] }); P.reloadConfig();
    B.listas = []; B.fotos = [{ id: 53, canal: 1, detalle: "normal", camara: "Edo" }];
    dt += 3000; await Promise.race([P.camTick(), espera(8000)]);
    ok(B.listas.some((x) => x.p_id === 53 && /no se llega/.test(x.p_error)), "si la cámara ya no está en su dirección, lo avisa (" + JSON.stringify(B.listas.map((x) => x.p_error)) + ")");
    B.listas = []; B.fotos = [{ id: 54, canal: 1, detalle: "normal", camara: "Edo" }];
    dt += 3000; await Promise.race([P.camTick(), espera(8000)]);
    const b64 = Buffer.from("admin:" + CLAVE).toString("base64");
    ok(basicos.length > 0 && !basicos.some((h) => h.includes(b64) || /^Basic /i.test(h)), "al buscarla, a un aparato que pide «Basic» no se le manda la clave (" + JSON.stringify(basicos) + ")");
    ok(B.listas.some((x) => x.p_id === 54 && x.p_error === ""), "y la cámara de verdad se encuentra igual y da su foto (" + JSON.stringify(B.listas.map((x) => x.p_error)) + ")");
    basico.close(); edo2.srv.close();

    // 6) La clave no sale nunca: ni a la base ni al registro
    ok(!B.pedidos.some((p) => p.cuerpo.includes(CLAVE)) && !registro().includes(CLAVE), "la clave de la cámara no llega a la base ni al registro");
    ok(!sueltos.length, "ningún error suelto (promesa sin atrapar o excepción) en toda la prueba" + (sueltos.length ? ": " + sueltos.map((e) => e && e.message).join(" · ") : ""));
  } catch (e) {
    fallos++; console.log("FALLÓ: la prueba se cayó: " + (e && e.stack || e));
  } finally {
    Date.now = ahora;
    cortarTodo(); srv.close(); lan.close(); cocina.srv.close();
  }
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log("LAS CÁMARAS AGUANTAN LAS CAÍDAS SIN INSISTIR NI TRABARSE");
  process.exit(0);
})();
