// Cámaras sueltas (IMOU/Dahua) en una red que no es del local (30/12): la laptop pasó a 192.168.1.6 y 10.2.81.241, y la
// búsqueda probaba los códigos de las cámaras en cualquier aparato de esas redes que tuviera el puerto 554 abierto.
//  · A un aparato que no pide Digest no se le manda nada (ni Basic, que es el código tal cual) y no cuenta como intento fallido.
//  · El código solo se manda (como huella Digest) a quien se presenta como Dahua/IMOU: reino «Login to <serie>»; a una
//    Hikvision («IP Camera…») o a cualquier otro, nada.
//  · La serie de la cámara se guarda en camaras-red.json: si cambia de dirección se la reconoce por su serie, sin probar el
//    código en otras; y si en su dirección vieja aparece otro aparato, a ese no se le manda el código.
//  · Más de 6 Dahua/IMOU en una misma red /24: no es la del local; ahí no se prueba ningún código y se cuenta a la base.
//  · Solo se buscan solas en redes privadas (10/8, 172.16/12, 192.168/16).
//  · A la base se cuenta el reino de cada aparato encontrado (sin el nonce) y las redes saltadas; nunca un código.
// El modo grabador (NVR con su dirección fija) no cambia: lo prueba puente-camaras.js.
// Uso: node pruebas-navegador/puente-camaras-ajenas.js   (aparatos y base simulados; no usa internet ni la red del local)
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), net = require("net"), dns = require("dns"), crypto = require("crypto");
let fallos = 0;
function ok(c, m) { process.stdout.write((c ? "ok: " : "FALLÓ: ") + m + "\n"); if (!c) fallos++; }
const md5 = (t) => crypto.createHash("md5").update(t).digest("hex");
const COD = "EDOCOD77";   // el código de la etiqueta de Edo

// Sin internet ni red del local de verdad: ningún nombre se resuelve y las interfaces se esconden (se cambian en la prueba 7)
const lookup0 = dns.lookup;
dns.lookup = function (host, o, cb) {
  if (typeof o === "function") { cb = o; o = {}; }
  if (net.isIP(host) || host === "localhost") return lookup0.call(this, host, o, cb);
  process.nextTick(cb, Object.assign(new Error("getaddrinfo ENOTFOUND " + host), { code: "ENOTFOUND", hostname: host }));
};
let interfaces = { lo: [{ address: "127.0.0.1", family: "IPv4", internal: true }] };
os.networkInterfaces = () => interfaces;

// Aparato simulado: anota cada pedido (y si llevó «Authorization»). tipo: "basic", "digest" (con su reino) o "dahua" (reino
// «Login to <serie>», acepta su código y da la foto)
const FOTO = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(3000), Buffer.from([0xff, 0xd9])]);
async function aparato(tipo, reino, codigo, puerto) {
  const st = { pedidos: [], conClave: [] };
  st.srv = http.createServer((req, res) => {
    const a = req.headers.authorization || "";
    st.pedidos.push(req.url); if (a) st.conClave.push(a);
    if (tipo === "basic") { res.writeHead(401, { "WWW-Authenticate": 'Basic realm="' + reino + '"' }); return res.end(); }
    const reto = { "WWW-Authenticate": 'Digest realm="' + reino + '", qop="auth", nonce="' + crypto.randomBytes(8).toString("hex") + '", opaque="ff01"' };
    if (!/^Digest /.test(a)) { res.writeHead(401, reto); return res.end(); }
    const p = {}; a.slice(7).replace(/(\w+)=(?:"([^"]*)"|([^,\s]*))/g, (m, k, q, u) => { p[k] = q !== undefined ? q : u; return m; });
    if (tipo !== "dahua" || p.response !== md5(`${md5(`${p.username}:${p.realm}:${codigo}`)}:${p.nonce}:${p.nc}:${p.cnonce}:${p.qop}:${md5(`GET:${p.uri}`)}`)) { res.writeHead(401, reto); return res.end(); }
    res.writeHead(200, { "Content-Type": "image/jpeg" }); res.end(FOTO);
  });
  await new Promise((r) => st.srv.listen(puerto || 0, "127.0.0.1", r));
  st.dir = "127.0.0.1:" + st.srv.address().port;
  st.cerrar = () => new Promise((r) => st.srv.close(() => r()));
  return st;
}
const dahua = (serie, codigo, puerto) => aparato("dahua", "Login to " + serie, codigo, puerto);

(async () => {
  // Base simulada: pide las fotos que se le digan y anota lo que cuenta la laptop
  const B = { fotos: [], listas: [], estados: [], cuerpos: [] };
  const base = http.createServer((req, res) => {
    const partes = []; req.on("data", (d) => partes.push(d));
    req.on("end", () => {
      const b = Buffer.concat(partes).toString(), rpc = (req.url.match(/^\/rest\/v1\/rpc\/(\w+)/) || [])[1];
      B.cuerpos.push(b);
      const json = (o) => { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
      if (req.url.startsWith("/auth/v1/token")) return json({ access_token: "tk", refresh_token: "rf", expires_in: 3600 });
      if (rpc === "cam_pendientes") { const a = JSON.parse(b || "{}"); if (a.p_estado) B.estados.push(a.p_estado); const l = B.fotos; B.fotos = []; return json(l); }
      if (rpc === "cam_foto_lista") { B.listas.push(JSON.parse(b)); return json(null); }
      json(null);
    });
  });
  await new Promise((r) => base.listen(0, "127.0.0.1", r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "puente-camaras-ajenas-"));
  fs.copyFileSync(path.join(__dirname, "..", "puente", "puente.js"), path.join(dir, "puente.js"));
  const CFG = path.join(dir, "config.json");
  const config = (camaras) => {
    fs.writeFileSync(CFG, JSON.stringify({ supabase_url: "http://127.0.0.1:" + base.address().port, anon_key: "x", email: "x", password: "x", printers: {}, camaras }));
    const t = new Date(Date.now() + Math.floor(Math.random() * 1e6)); fs.utimesSync(CFG, t, t);
  };
  config({ marca: "imou", claves: { Edo: COD }, buscar: ["127.0.0.1:9"] });
  process.env.PUENTE_CONFIG = CFG; process.env.PUENTE_SIN_SENTRY = "1"; process.env.PUENTE_BASE_MS = "2000";
  const sueltos = []; process.on("unhandledRejection", (e) => sueltos.push(e));
  const P = require(path.join(dir, "puente.js"));
  const t0 = Date.now(), ahora = Date.now; let dt = 0; Date.now = () => t0 + dt;
  const registro = () => { try { return fs.readFileSync(path.join(dir, "puente.log"), "utf8"); } catch (e) { return ""; } };
  const red = () => { try { return JSON.parse(fs.readFileSync(path.join(dir, "camaras-red.json"), "utf8")); } catch (e) { return {}; } };
  // Una vuelta de cámaras con una foto pedida de Edo; devuelve lo que la laptop contestó de esa foto
  let idFoto = 100;
  const foto = async () => { const id = ++idFoto; B.fotos = [{ id, canal: 1, detalle: "normal", camara: "Edo" }]; dt += 61e3; await P.camTick(); return B.listas.find((x) => x.p_id === id) || null; };
  const buscarEn = (lista, extra) => { config(Object.assign({ marca: "imou", claves: { Edo: COD }, buscar: lista.map((x) => x.dir) }, extra || {})); P.reloadConfig(); };
  const nadieMas = (lista) => lista.every((x) => x.conClave.length === 0);

  try {
    // 1) La red tiene un aparato que pide Basic, una Hikvision (Digest «IP Camera…»), otra Dahua (de otro) y Edo
    const basico = await aparato("basic", "NVR"), hik = await aparato("digest", "IP Camera(C1234)"), otra = await dahua("7B0OTRA999", "OTRO1234"), edo = await dahua("9F0EDO1234", COD);
    buscarEn([basico, hik, otra, edo]);
    const r1 = await foto();
    ok(r1 && r1.p_error === "" && r1.p_bytes === FOTO.length, "la cámara Dahua con su código se encuentra y da su foto (" + JSON.stringify(r1) + ")");
    ok(basico.pedidos.length > 0 && basico.conClave.length === 0, `al aparato que pide Basic no se le manda ninguna clave (${basico.pedidos.length} pedidos, ${basico.conClave.length} con clave)`);
    ok(hik.pedidos.length > 0 && hik.conClave.length === 0, `a la Hikvision («IP Camera…») no se le manda ninguna clave (${hik.pedidos.length} pedidos, ${hik.conClave.length} con clave)`);
    ok(red().edo && red().edo.host === edo.dir && red().edo.serie === "9F0EDO1234", "camaras-red.json guarda su dirección y su serie (" + JSON.stringify(red().edo) + ")");
    const e1 = B.estados.filter(Boolean).pop() || {};
    ok(e1.realms && e1.realms[basico.dir] === "Basic NVR" && e1.realms[hik.dir] === "IP Camera(C1234)" && e1.realms[otra.dir] === "Login to 7B0OTRA999" && e1.realms[edo.dir] === "Login to 9F0EDO1234",
      "a la base se cuenta el reino de cada aparato encontrado (" + JSON.stringify(e1.realms) + ")");
    ok(e1.camaras && e1.camaras.Edo && e1.camaras.Edo.serie === "9F0EDO1234" && Array.isArray(e1.saltadas) && e1.saltadas.length === 0, "y la serie de Edo, sin redes saltadas");

    // 2) Edo cambia de dirección; aparece otra Dahua antes en la lista: se la reconoce por su serie, sin probar el código en otras
    await edo.cerrar();
    const r2 = await foto();
    ok(r2 && /no se llega a la cámara «Edo»/.test(r2.p_error), "si Edo ya no está en su dirección, lo avisa");
    ok(red().edo && !red().edo.host && red().edo.serie === "9F0EDO1234", "y olvida la dirección, no la serie");
    const tercera = await dahua("5C0TERCERA1", "TERC1234"), edo2 = await dahua("9F0EDO1234", COD);
    const c0 = [otra, tercera].map((x) => x.conClave.length);
    buscarEn([basico, hik, otra, tercera, edo2]);
    const r3 = await foto();
    ok(r3 && r3.p_error === "" && red().edo.host === edo2.dir, "en la vuelta siguiente la encuentra en su dirección nueva, por su serie (" + JSON.stringify(r3 && r3.p_error) + ")");
    ok(otra.conClave.length === c0[0] && tercera.conClave.length === c0[1], `sin probar el código de Edo en las otras Dahua (otra: ${otra.conClave.length - c0[0]}, tercera: ${tercera.conClave.length - c0[1]})`);
    ok(/Cámara Edo: encontrada en .*serie 9F0EDO1234/.test(registro()), "puente.log dice dónde y con qué serie la encontró");

    // 3) En la dirección de Edo aparece otro aparato Dahua (otra serie): a ese no se le manda el código
    const puertoEdo2 = edo2.srv.address().port;
    await edo2.cerrar();
    const intruso = await dahua("6D0INTRUSO1", COD, puertoEdo2);
    const r4 = await foto();
    ok(r4 && r4.p_error !== "" && intruso.conClave.length === 0, "si en la dirección de Edo hay otra cámara (otra serie), no se le manda el código (" + JSON.stringify(r4 && r4.p_error) + ")");
    await intruso.cerrar();

    // 4) Muchas Dahua/IMOU en una misma red /24 (una red compartida): con 6 todavía se busca (puede ser el local con varias
    //    cámaras); con 7 no se prueba ningún código ahí, ni a ciegas ni en la cámara que ya se conocía, y se cuenta a la base
    const vecinas = []; for (let i = 0; i < 5; i++) vecinas.push(await dahua("8E0VECINO" + i, "VECI" + i + "234"));
    const edo3 = await dahua("9F0EDO1234", COD), tokio = await dahua("4A0TOKIO77", "TOKIO123");
    config({ marca: "imou", claves: { Edo: COD }, buscar: vecinas.concat([edo3]).map((x) => x.dir) }); P.reloadConfig();
    const r5 = await foto();
    ok(r5 && r5.p_error === "" && red().edo && red().edo.host === edo3.dir, "con 6 Dahua en la red sí se busca y se encuentra (" + JSON.stringify(r5 && r5.p_error) + ")");
    const siete = vecinas.concat([edo3, tokio]), antes = siete.map((x) => x.conClave.length);
    config({ marca: "imou", claves: { Edo: COD, Tokio: "TOKIO123" }, buscar: siete.map((x) => x.dir) }); P.reloadConfig();
    const r6 = await foto();
    ok(r6 && /no parece la del local/.test(r6.p_error), "con 7 Dahua no se le manda el código ni a la cámara que ya se conocía (" + JSON.stringify(r6 && r6.p_error) + ")");
    ok(siete.every((x, i) => x.conClave.length === antes[i]), "ninguna de las 7 recibe un código, ni el de Edo ni, a ciegas, el de Tokio (" + siete.map((x, i) => x.conClave.length - antes[i]).join(",") + ")");
    const e5 = B.estados.filter(Boolean).pop() || {};
    ok(Array.isArray(e5.saltadas) && e5.saltadas.length === 1 && e5.saltadas[0].red === "127.0.0.0/24" && e5.saltadas[0].dahua === 7 && e5.camaras.Tokio && e5.camaras.Tokio.host === null,
      "a la base se cuenta la red saltada (" + JSON.stringify(e5.saltadas) + ")");
    ok((registro().match(/no se prueban los códigos/g) || []).length === 1, "y puente.log lo dice una vez");
    for (const x of siete) await x.cerrar();

    // 5) Un aparato que pedía Basic no cuenta como intento fallido: si luego en esa dirección está Edo, se la encuentra enseguida
    const raro = await aparato("basic", "Router");
    buscarEn([raro]);
    await foto();   // (Edo ya no está donde estaba: la olvida y la busca de nuevo)
    const r7 = await foto();
    ok(r7 && /no encontré/.test(r7.p_error) && raro.conClave.length === 0, "un aparato que pide Basic no es Edo y no recibe nada");
    const puertoRaro = raro.srv.address().port; await raro.cerrar();
    const edo4 = await dahua("9F0EDO1234", COD, puertoRaro);
    config({ marca: "imou", claves: { Edo: COD }, buscar: [edo4.dir, "127.0.0.1:9"] }); P.reloadConfig();
    const r8 = await foto();
    ok(r8 && r8.p_error === "", "si en esa dirección aparece Edo, se la encuentra enseguida (no quedó bloqueada una hora)");
    await edo4.cerrar(); await basico.cerrar(); await hik.cerrar(); await otra.cerrar(); await tercera.cerrar();

    // 6) Nunca sale un código: ni a la base ni al registro
    ok(!B.cuerpos.some((b) => /EDOCOD77|OTRO1234|TERC1234|VECI\d234/.test(b)) && !/EDOCOD77/.test(registro()), "ningún código llega a la base ni al registro");
    ok(!B.estados.some((e) => /nonce/.test(JSON.stringify(e))), "los reinos van sin el nonce");

    // 7) Búsqueda sola: solo en redes privadas (RFC 1918), como mucho 4
    interfaces = { wifi: [{ address: "192.168.1.6", family: "IPv4" }, { address: "fe80::1", family: "IPv6" }], isp: [{ address: "10.2.81.241", family: "IPv4" }],
      cgnat: [{ address: "100.64.3.4", family: "IPv4" }], publica: [{ address: "8.8.4.4", family: "IPv4" }], docker: [{ address: "172.20.1.1", family: "IPv4" }],
      casi: [{ address: "172.32.0.1", family: "IPv4" }], otra: [{ address: "172.15.9.9", family: "IPv4" }], lo: [{ address: "127.0.0.1", family: "IPv4", internal: true }],
      apipa: [{ address: "169.254.3.3", family: "IPv4" }], mas: [{ address: "192.168.7.2", family: "IPv4" }, { address: "10.9.9.9", family: "IPv4" }] };
    const redes = P.camRedes();
    ok(JSON.stringify(redes) === JSON.stringify(["192.168.1", "10.2.81", "172.20.1", "192.168.7"]), "se busca sola solo en redes privadas, como mucho 4 (" + JSON.stringify(redes) + ")");
    ok(!sueltos.length, "ningún error suelto" + (sueltos.length ? ": " + sueltos.map((e) => e && e.message).join(" · ") : ""));
  } catch (e) {
    fallos++; console.log("FALLÓ: la prueba se cayó: " + (e && e.stack || e));
  } finally { Date.now = ahora; base.close(); }
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log("LAS CÁMARAS SOLO RECIBEN SU CÓDIGO EN LA RED DEL LOCAL");
  process.exit(0);
})();
