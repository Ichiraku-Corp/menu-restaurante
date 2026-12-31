// Cámaras de solo video (IMOU sin web, 31/12): en el local la búsqueda encontró dos aparatos en el puerto del video (554),
// pero ninguno respondía en el 80 (no tienen web): ninguna cámara se reconocía y no salía ninguna foto.
//  · Al aparato que no responde por la web se le pregunta por el video (RTSP, sin mandar nada) quién es: el reino
//    «Login to <serie>», como por la web, y valen las mismas reglas.
//  · El código se prueba con un pedido de video con huella Digest: con el bueno se reconoce «por video» (sin sacar video);
//    con uno equivocado no, y no se vuelve a probar en esa dirección durante una hora.
//  · A un aparato que no se presenta como Dahua/IMOU (otro reino, solo Basic o sin clave) no se le manda ningún código.
//  · Más de 6 Dahua/IMOU de video en una red /24: ahí no se prueba ningún código.
//  · La foto la saca ffmpeg (aquí uno de mentira que entra al video como el de verdad, con el usuario y el código que van en
//    la dirección, y da un JPEG). Sin ffmpeg el estado dice «falta», no se le manda nada a la cámara y nada se cae; si
//    ffmpeg falla o se cuelga, el error llega sin la clave y a los 15 s se corta.
//  · ffmpeg se baja solo (aquí uno de mentira, de la misma forma): sigue donde quedó si se corta, comprueba la huella,
//    nunca dos bajadas a la vez.
//  · Ni el código ni la dirección con la clave salen al registro, a los errores ni a lo que se cuenta a la base.
// Uso: node pruebas-navegador/puente-camaras-video.js   (cámaras, ffmpeg y base simulados; no usa internet ni la red del local)
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), net = require("net"), dns = require("dns"), crypto = require("crypto"), zlib = require("zlib");
let fallos = 0;
function ok(c, m) { process.stdout.write((c ? "ok: " : "FALLÓ: ") + m + "\n"); if (!c) fallos++; }
const md5 = (t) => crypto.createHash("md5").update(t).digest("hex");
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
// Códigos inventados (con signos, para ver que la dirección que recibe ffmpeg los lleva bien)
const COD_KIOTO = "KIO@VIDEO:77", COD_SAPPORO = "SAPPORO-BUENO-2", MALO_SAPPORO = "SAPPORO-MALO-9";
const SECRETOS = [COD_KIOTO, encodeURIComponent(COD_KIOTO), COD_SAPPORO, MALO_SAPPORO, "NARA-111", "KANTO-123", "OSAKA-777", "VECINO-1"];

// Sin internet ni red del local de verdad; y sin el ffmpeg que pueda tener esta máquina en el PATH
const lookup0 = dns.lookup;
dns.lookup = function (host, o, cb) {
  if (typeof o === "function") { cb = o; o = {}; }
  if (net.isIP(host) || host === "localhost") return lookup0.call(this, host, o, cb);
  process.nextTick(cb, Object.assign(new Error("getaddrinfo ENOTFOUND " + host), { code: "ENOTFOUND", hostname: host }));
};
os.networkInterfaces = () => ({ lo: [{ address: "127.0.0.1", family: "IPv4", internal: true }] });
process.env.PATH = "";

// ffmpeg de mentira: entra al video como el de verdad (DESCRIBE, desafío y huella Digest con el usuario y el código que
// vienen en la dirección) y da un JPEG. Modos: ok · falla (repite la dirección con la clave, como el de verdad) · lento
function ffmpegFalso() {
  const net = require("net"), fs = require("fs"), crypto = require("crypto");
  const md5 = (t) => crypto.createHash("md5").update(t).digest("hex");
  const args = process.argv.slice(2), modo = process.env.FFMPEG_FALSO_MODO || "ok", url = args[args.indexOf("-i") + 1];
  fs.appendFileSync(process.env.FFMPEG_FALSO_ARGS, JSON.stringify({ args, pid: process.pid }) + "\n");
  const u = new URL(url), usuario = decodeURIComponent(u.username), clave = decodeURIComponent(u.password), pedido = "rtsp://" + u.host + u.pathname + u.search;
  const fallar = (m) => { process.stderr.write("[in#0 @ 000002a1] Error opening input: " + m + "\nError opening input file " + url + " (" + clave + ").\n"); process.exit(1); };
  if (modo === "lento") { setTimeout(() => {}, 120000); return; }
  if (modo === "falla") return fallar("Server returned 404 Not Found");
  const s = net.createConnection({ host: u.hostname, port: Number(u.port) });
  let buf = "", paso = 0;
  const describe = (cseq, auth) => s.write("DESCRIBE " + pedido + " RTSP/1.0\r\nCSeq: " + cseq + "\r\n" + (auth ? "Authorization: " + auth + "\r\n" : "") + "\r\n");
  s.on("connect", () => describe(1));
  s.on("data", (d) => {
    buf += d.toString("latin1"); const i = buf.indexOf("\r\n\r\n"); if (i < 0) return;
    const cab = buf.slice(0, i), st = Number(cab.split(" ")[1]); buf = "";
    if (st === 401 && paso++ === 0) {
      const p = {}; (/WWW-Authenticate: Digest ([^\r\n]*)/i.exec(cab) || ["", ""])[1].replace(/(\w+)="([^"]*)"/g, (m, k, v) => { p[k] = v; return m; });
      const r = md5(md5(usuario + ":" + p.realm + ":" + clave) + ":" + p.nonce + ":" + md5("DESCRIBE:" + pedido));
      return describe(2, 'Digest username="' + usuario + '", realm="' + p.realm + '", nonce="' + p.nonce + '", uri="' + pedido + '", response="' + r + '"');
    }
    s.destroy();
    if (st !== 200) return fallar("Server returned " + st);
    process.stdout.write(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 7), Buffer.from([0xff, 0xd9])]));
  });
  s.on("error", (e) => fallar(e.message));
}
const JPEG_FALSO = 4 + 300 + 2;

// Aparato de video simulado en ip:P. tipo: "dahua" (desafío Digest «Login to <serie>» —y también Basic, como las Dahua— y
// acepta su código), "corta" (igual, pero corta la conexión al recibir una huella), "digest" (otro reino), "basic" o
// "abierta" (da el video sin pedir nada). Anota cada «Authorization».
const SDP = "v=0\r\no=- 0 0 IN IP4 127.0.0.1\r\ns=Media Server\r\nt=0 0\r\nm=video 0 RTP/AVP 96\r\na=rtpmap:96 H264/90000\r\na=control:trackID=0\r\n";
function digestBueno(a, metodo, url, reino, nonces, codigo) {
  if (!/^Digest /i.test(a || "")) return false;
  const p = {}; a.slice(7).replace(/(\w+)=(?:"([^"]*)"|([^,\s]*))/g, (m, k, q, u) => { p[k] = q !== undefined ? q : u; return m; });
  if (p.username !== "admin" || p.realm !== reino || !nonces.has(p.nonce) || p.uri !== url) return false;
  const ha1 = md5(p.username + ":" + p.realm + ":" + codigo), ha2 = md5(metodo + ":" + p.uri);
  return p.response === (p.qop ? md5([ha1, p.nonce, p.nc, p.cnonce, p.qop, ha2].join(":")) : md5([ha1, p.nonce, ha2].join(":")));
}
let P = 0;
async function video(ip, tipo, reino, codigo) {
  const st = { ip, dir: ip + ":" + P, pedidos: [], conClave: [], aceptados: 0, rechazados: 0, nonces: new Set(), sockets: new Set() };
  st.srv = net.createServer((s) => {
    st.sockets.add(s); s.on("close", () => st.sockets.delete(s)); s.on("error", () => {});
    let buf = "";
    s.on("data", (d) => {
      buf += d.toString("latin1");
      for (let i; (i = buf.indexOf("\r\n\r\n")) >= 0;) {
        const lineas = buf.slice(0, i).split("\r\n"); buf = buf.slice(i + 4);
        const [metodo, url] = lineas[0].split(" "), h = {};
        for (const l of lineas.slice(1)) { const k = l.indexOf(":"); if (k > 0) h[l.slice(0, k).trim().toLowerCase()] = l.slice(k + 1).trim(); }
        st.pedidos.push({ metodo, url }); if (h.authorization) st.conClave.push(h.authorization);
        const responder = (linea, extra, cuerpo) => s.write("RTSP/1.0 " + linea + "\r\nCSeq: " + (h.cseq || 0) + "\r\n" + (extra || "") +
          (cuerpo ? "Content-Type: application/sdp\r\nContent-Length: " + Buffer.byteLength(cuerpo) + "\r\n" : "") + "\r\n" + (cuerpo || ""));
        if (metodo === "OPTIONS") { responder("200 OK", "Public: OPTIONS, DESCRIBE, SETUP, PLAY, TEARDOWN\r\n"); continue; }
        if (tipo === "corta" && h.authorization) return s.destroy();
        if (tipo === "abierta") { responder("200 OK", "", SDP); continue; }
        if (tipo === "basic") { responder("401 Unauthorized", 'WWW-Authenticate: Basic realm="' + reino + '"\r\n'); continue; }
        if (tipo === "dahua" && digestBueno(h.authorization, metodo, url, reino, st.nonces, codigo)) { st.aceptados++; responder("200 OK", "", SDP); continue; }
        if (h.authorization) st.rechazados++;
        const nonce = crypto.randomBytes(8).toString("hex"); st.nonces.add(nonce);
        responder("401 Unauthorized", 'WWW-Authenticate: Digest realm="' + reino + '", nonce="' + nonce + '"\r\n' + (tipo === "dahua" ? 'WWW-Authenticate: Basic realm="' + reino + '"\r\n' : ""));
      }
    });
  });
  await new Promise((r, rej) => { st.srv.once("error", rej); st.srv.listen(P, ip, r); });
  st.cerrar = () => new Promise((r) => { st.srv.close(() => r()); for (const s of st.sockets) s.destroy(); });
  return st;
}
const dahua = (ip, serie, codigo) => video(ip, "dahua", "Login to " + serie, codigo);

// El zip de mentira de ffmpeg: lo de antes, la entrada de ffmpeg.exe (cabecera, nombre y datos con deflate) y lo de después
function armarZip(contenido) {
  const nombre = Buffer.from("ffmpeg-9.9.9-prueba/bin/ffmpeg.exe"), datos = zlib.deflateRawSync(contenido), cab = Buffer.alloc(30);
  cab.writeUInt32LE(0x04034b50, 0); cab.writeUInt16LE(20, 4); cab.writeUInt16LE(8, 8); cab.writeUInt32LE(datos.length, 18); cab.writeUInt32LE(contenido.length, 22); cab.writeUInt16LE(nombre.length, 26);
  const entrada = Buffer.concat([cab, nombre, datos]), antes = crypto.randomBytes(124);
  return { buf: Buffer.concat([antes, entrada, crypto.randomBytes(5000)]), desde: antes.length, largo: entrada.length, sha: sha(entrada) };
}

(async () => {
  P = await new Promise((r) => { const s = net.createServer().listen(0, "0.0.0.0", () => { const p = s.address().port; s.close(() => r(p)); }); });
  // Base simulada: pide las fotos que se le digan y anota todo lo que le llega
  const B = { fotos: [], listas: [], estados: [], cuerpos: [], subidas: [] };
  const base = http.createServer((req, res) => {
    const partes = []; req.on("data", (d) => partes.push(d));
    req.on("end", () => {
      const cuerpo = Buffer.concat(partes), b = cuerpo.toString(), rpc = (req.url.match(/^\/rest\/v1\/rpc\/(\w+)/) || [])[1];
      B.cuerpos.push(req.url + " " + b);
      const json = (o) => { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
      if (req.url.startsWith("/auth/v1/token")) return json({ access_token: "tk", refresh_token: "rf", expires_in: 3600 });
      if (rpc === "cam_pendientes") { const a = JSON.parse(b || "{}"); if (a.p_estado) B.estados.push(a.p_estado); const l = B.fotos; B.fotos = []; return json(l); }
      if (rpc === "cam_foto_lista") { B.listas.push(JSON.parse(b)); return json(null); }
      if (req.method === "POST" && req.url.startsWith("/storage/v1/object/camaras/")) { B.subidas.push(cuerpo); return json({ Key: "ok" }); }
      json(null);
    });
  });
  await new Promise((r) => base.listen(0, "127.0.0.1", r));

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "puente-camaras-video-"));
  fs.copyFileSync(path.join(__dirname, "..", "puente", "puente.js"), path.join(dir, "puente.js"));
  const FALSO = path.join(dir, "ffmpeg-falso.js"), ARGS = path.join(dir, "ffmpeg-falso-args.jsonl");
  fs.writeFileSync(FALSO, "(" + ffmpegFalso.toString() + ")();\n");
  process.env.FFMPEG_FALSO_ARGS = ARGS;
  const llamadas = () => { try { return fs.readFileSync(ARGS, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)); } catch (e) { return []; } };

  // Descarga de ffmpeg simulada, como la de GitHub: /descarga/… redirige a /objeto/…, que da tramos (Range). Modos: ok,
  // cortar (manda el 40 % despacio y corta), danar (un byte cambiado) y entero (no da tramos: manda todo el archivo)
  const EXE = Buffer.from("#!/bin/sh\nexec '" + process.execPath + "' '" + FALSO + "' \"$@\"\n# " + crypto.randomBytes(150000).toString("base64") + "\n");
  const Z = armarZip(EXE);
  const D = { modo: "ok", pedidos: [], activos: 0, maxActivos: 0 };
  const bajadas = http.createServer((req, res) => {
    D.pedidos.push({ url: req.url, range: req.headers.range || "" });
    if (req.url.startsWith("/descarga/")) { res.writeHead(302, { Location: "/objeto/ffmpeg.zip?firma=prueba" }); return res.end(); }
    D.activos++; D.maxActivos = Math.max(D.maxActivos, D.activos); res.on("close", () => D.activos--);
    const m = /^bytes=(\d+)-(\d+)?$/.exec(req.headers.range || ""), parcial = !!m && D.modo !== "entero";
    const ini = parcial ? Number(m[1]) : 0, fin = parcial && m[2] ? Number(m[2]) : Z.buf.length - 1, trozo = Buffer.from(Z.buf.subarray(ini, fin + 1));
    if (D.modo === "danar") trozo[Math.floor(trozo.length / 2)] ^= 0xff;
    res.writeHead(parcial ? 206 : 200, Object.assign({ "Content-Type": "application/octet-stream", "Content-Length": trozo.length, "Accept-Ranges": "bytes" },
      parcial ? { "Content-Range": `bytes ${ini}-${fin}/${Z.buf.length}` } : {}));
    if (D.modo !== "cortar") return res.end(trozo);
    const hasta = Math.floor(trozo.length * 0.4); let i = 0;
    const paso = () => { if (i >= hasta) return res.socket.destroy(); res.write(trozo.subarray(i, Math.min(hasta, i + 8192))); i += 8192; setTimeout(paso, 15); };
    paso();
  });
  await new Promise((r) => bajadas.listen(0, "127.0.0.1", r));
  const FUENTE = JSON.stringify({ url: "http://127.0.0.1:" + bajadas.address().port + "/descarga/ffmpeg.zip", desde: Z.desde, largo: Z.largo, sha: Z.sha, exe: sha(EXE), kbps: 100000 });

  const CFG = path.join(dir, "config.json");
  const config = (camaras) => {
    fs.writeFileSync(CFG, JSON.stringify({ supabase_url: "http://127.0.0.1:" + base.address().port, anon_key: "x", email: "x", password: "x", printers: {}, camaras }));
    const t = new Date(Date.now() + Math.floor(Math.random() * 1e6)); fs.utimesSync(CFG, t, t);
  };
  // Como en el local: sin «hosts»; la web (aquí el puerto 9) no responde y el video está en P (en el local, 554)
  const camaras = (claves, ips) => ({ marca: "imou", claves, buscar: ips, puerto: 9, puerto_rtsp: P });
  config(camaras({ Kioto: COD_KIOTO }, ["127.0.0.21"]));
  process.env.PUENTE_CONFIG = CFG; process.env.PUENTE_SIN_SENTRY = "1"; process.env.PUENTE_BASE_MS = "3000";
  process.env.PUENTE_FFMPEG = FALSO;
  const sueltos = []; process.on("unhandledRejection", (e) => sueltos.push(e)); process.on("uncaughtException", (e) => sueltos.push(e));
  const P_ = require(path.join(dir, "puente.js"));
  const t0 = Date.now(), ahora = Date.now; let dt = 0; Date.now = () => t0 + dt;
  const registro = () => { try { return fs.readFileSync(path.join(dir, "puente.log"), "utf8"); } catch (e) { return ""; } };
  const red = () => { try { return JSON.parse(fs.readFileSync(path.join(dir, "camaras-red.json"), "utf8")); } catch (e) { return {}; } };
  const estado = () => B.estados.filter(Boolean).pop() || {};
  let idFoto = 500;
  const foto = async (camara, detalle) => { const id = ++idFoto; B.fotos = [{ id, canal: 1, detalle: detalle || "normal", camara }]; dt += 61e3; await P_.camTick(); return B.listas.find((x) => x.p_id === id) || null; };
  const cambiar = (claves, ips) => { config(camaras(claves, ips)); P_.reloadConfig(); };
  const todos = [];
  const nuevo = async (x) => { todos.push(x); return x; };

  try {
    // 1) Kioto solo da video: se la reconoce por el video con su código, y la foto la saca ffmpeg
    let kioto = await nuevo(await dahua("127.0.0.21", "SERIEPRUEBA1", COD_KIOTO));
    const r1 = await foto("Kioto");
    ok(r1 && r1.p_error === "" && r1.p_bytes === JPEG_FALSO && B.subidas.length === 1 && B.subidas[0].length === JPEG_FALSO,
      "una cámara de solo video se reconoce con su código y da su foto (" + JSON.stringify(r1) + ")");
    ok(red().kioto && red().kioto.host === kioto.dir && red().kioto.via === "rtsp" && red().kioto.serie === "SERIEPRUEBA1", "camaras-red.json la guarda por video, con su serie (" + JSON.stringify(red().kioto) + ")");
    ok(registro().includes("Cámara Kioto: encontrada en 127.0.0.21 por video (serie SERIEPRUEBA1)"), "puente.log: «Cámara Kioto: encontrada en 127.0.0.21 por video (serie SERIEPRUEBA1)»");
    const l1 = llamadas();
    ok(l1.length === 1, "para reconocerla no se saca video: ffmpeg solo se usó para la foto (" + l1.length + " vez)");
    const a1 = (l1[0] || {}).args || [];
    ok(JSON.stringify(a1.slice(0, a1.indexOf("-i"))) === JSON.stringify(["-hide_banner", "-loglevel", "error", "-nostdin", "-rtsp_transport", "tcp"])
       && JSON.stringify(a1.slice(a1.indexOf("-i") + 2)) === JSON.stringify(["-frames:v", "1", "-f", "image2pipe", "-vcodec", "mjpeg", "-q:v", "4", "-"]),
      "ffmpeg: por TCP, un solo cuadro en JPEG a la salida (" + a1.filter((x) => !/^rtsp:/.test(x)).join(" ") + ")");
    const u1 = new URL(a1[a1.indexOf("-i") + 1]);
    ok(u1.host === kioto.dir && u1.pathname + u1.search === "/cam/realmonitor?channel=1&subtype=1" && decodeURIComponent(u1.username) === "admin" && decodeURIComponent(u1.password) === COD_KIOTO,
      "la dirección del video lleva el usuario «admin» y el código (con sus signos bien escritos) y la imagen chica (subtype=1)");
    ok(kioto.aceptados === 3 && kioto.rechazados === 0 && kioto.conClave.every((x) => /^Digest /.test(x)),
      `la cámara recibe solo huellas Digest, todas buenas (${kioto.aceptados} aceptadas: reconocerla, la foto y ffmpeg; ${kioto.rechazados} rechazadas)`);
    const e1 = estado();
    ok(e1.camaras && e1.camaras.Kioto && e1.camaras.Kioto.host === kioto.dir && e1.camaras.Kioto.via === "rtsp" && e1.camaras.Kioto.serie === "SERIEPRUEBA1",
      "a la base se cuenta dónde está Kioto, que va por video, y su serie (" + JSON.stringify(e1.camaras) + ")");
    ok(e1.realms && e1.realms[kioto.dir] === "Login to SERIEPRUEBA1" && e1.vias && e1.vias[kioto.dir] === "rtsp" && e1.ffmpeg === "listo",
      "y el reino del video, que se encontró por video y que ffmpeg está listo (" + JSON.stringify({ realms: e1.realms, vias: e1.vias, ffmpeg: e1.ffmpeg }) + ")");
    const r1b = await foto("Kioto", "alto");
    const u1b = new URL(((llamadas().pop() || {}).args || []).find((x) => /^rtsp:/.test(x)) || "rtsp://x");
    ok(r1b && r1b.p_error === "" && u1b.search === "?channel=1&subtype=0", "con detalle alto pide la imagen grande (subtype=0)");

    // 1b) En la dirección de Kioto aparece otra cámara IMOU (otra serie) que hasta aceptaría el código: no se le manda
    await kioto.cerrar();
    const intrusa = await nuevo(await dahua("127.0.0.21", "SERIEINTRUSA", COD_KIOTO));
    const r1c = await foto("Kioto");
    ok(r1c && /no está la cámara «Kioto»/.test(r1c.p_error) && intrusa.conClave.length === 0, "a otra cámara de video (otra serie) en la dirección de Kioto no se le manda el código (" + JSON.stringify(r1c && r1c.p_error) + ")");
    ok(red().kioto && !red().kioto.host && red().kioto.serie === "SERIEPRUEBA1", "y Kioto queda sin dirección, con su serie");
    await intrusa.cerrar();
    kioto = await nuevo(await dahua("127.0.0.21", "SERIEPRUEBA1", COD_KIOTO));
    dt += 120e3;
    const r1d = await foto("Kioto");
    ok(r1d && r1d.p_error === "" && red().kioto.host === kioto.dir && intrusa.conClave.length === 0, "cuando Kioto vuelve, se la reconoce otra vez por su serie (" + JSON.stringify(r1d && r1d.p_error) + ")");

    // 2) Sapporo con el código equivocado: no se reconoce y no se vuelve a probar en esa dirección durante una hora
    const sapporo = await nuevo(await dahua("127.0.0.22", "SERIEPRUEBA2", COD_SAPPORO));
    const kioto0 = kioto.conClave.length;
    cambiar({ Kioto: COD_KIOTO, Sapporo: MALO_SAPPORO }, ["127.0.0.21", "127.0.0.22"]);
    const r2 = await foto("Sapporo");
    ok(r2 && /no encontré la cámara «Sapporo»/.test(r2.p_error) && sapporo.conClave.length === 1 && sapporo.rechazados === 1, "con el código equivocado no se reconoce (una sola huella, rechazada) (" + JSON.stringify(r2 && r2.p_error) + ")");
    for (let i = 0; i < 9; i++) { dt += 5 * 60e3; await foto("Sapporo"); }   // (cada vuelta: 6 min; la búsqueda se repite)
    ok(sapporo.conClave.length === 1, `en la hora siguiente no se vuelve a probar en esa cámara aunque se la busque de nuevo (${sapporo.conClave.length} huella(s) en 54 min)`);
    dt += 5 * 60e3; await foto("Sapporo");
    ok(sapporo.conClave.length === 2, `pasada la hora se prueba otra vez, una sola (${sapporo.conClave.length} en total)`);
    ok(kioto.conClave.length === kioto0, "y a Kioto no le llegó el código de Sapporo");

    // 2b) Una que corta la conexión justo al recibir la huella: cuenta como un intento (no se insiste en esa hora)
    const corta = await nuevo(await video("127.0.0.26", "corta", "Login to SERIECORTA", "NARA-111"));
    cambiar({ Nara: "NARA-111" }, ["127.0.0.26"]);
    const r2b = await foto("Nara");
    for (let i = 0; i < 3; i++) { dt += 5 * 60e3; await foto("Nara"); }
    ok(r2b && /no encontré la cámara «Nara»/.test(r2b.p_error) && corta.conClave.length === 1, `si la cámara corta al recibir la huella, no se le vuelve a mandar en la hora (${corta.conClave.length} huella(s) en 18 min)`);
    await corta.cerrar();

    // 3) Aparatos de video que no se presentan como Dahua/IMOU: ninguno recibe un código
    const hik = await nuevo(await video("127.0.0.23", "digest", "IP Camera(FALSA01)")), bas = await nuevo(await video("127.0.0.24", "basic", "Login to SERIEBASICA")),
      abierta = await nuevo(await video("127.0.0.25", "abierta"));
    cambiar({ Kanto: "KANTO-123" }, ["127.0.0.23", "127.0.0.24", "127.0.0.25"]);
    const r3 = await foto("Kanto");
    ok(r3 && /no encontré la cámara «Kanto»/.test(r3.p_error), "una cámara que no está entre ellos no se encuentra (" + JSON.stringify(r3 && r3.p_error) + ")");
    ok([hik, bas, abierta].every((x) => x.pedidos.length > 0 && x.conClave.length === 0),
      `ni el que pide Digest con otro reino, ni el que pide Basic, ni el que no pide nada reciben un código (${[hik, bas, abierta].map((x) => x.pedidos.length + " pedidos/" + x.conClave.length + " con clave").join(", ")})`);
    const e3 = estado();
    ok(e3.realms && e3.realms[hik.dir] === "IP Camera(FALSA01)" && e3.realms[bas.dir] === "Basic Login to SERIEBASICA" && e3.realms[abierta.dir] === "(respondió 200)" && [hik, bas, abierta].every((x) => e3.vias[x.dir] === "rtsp"),
      "a la base se cuenta cómo se presenta cada uno por el video (" + JSON.stringify(e3.realms) + ")");

    // 4) Más de 6 Dahua/IMOU de video en una misma red /24: ahí no se prueba ningún código, ni a la que ya se conocía
    const vecinas = []; for (let i = 1; i <= 7; i++) vecinas.push(await nuevo(await dahua("127.0.0.3" + i, "SERIEVECINA" + i, "VECINO-" + i)));
    const kioto4 = kioto.conClave.length;
    cambiar({ Kioto: COD_KIOTO, Osaka: "OSAKA-777" }, vecinas.map((x) => x.ip));
    const r4 = await foto("Kioto"), r4b = await foto("Osaka");
    ok(r4 && /no parece la del local/.test(r4.p_error) && r4b && /no encontré la cámara «Osaka»/.test(r4b.p_error), "con 7 Dahua de video en la red no se le manda el código ni a Kioto ni, a ciegas, a Osaka (" + JSON.stringify([r4 && r4.p_error, r4b && r4b.p_error]) + ")");
    ok(vecinas.every((x) => x.conClave.length === 0) && kioto.conClave.length === kioto4, "ninguna de las 7 recibe un código (" + vecinas.map((x) => x.conClave.length).join(",") + ")");
    const e4 = estado();
    ok(Array.isArray(e4.saltadas) && e4.saltadas.length === 1 && e4.saltadas[0].red === "127.0.0.0/24" && e4.saltadas[0].dahua === 7, "a la base se cuenta la red saltada (" + JSON.stringify(e4.saltadas) + ")");
    for (const x of vecinas.concat([hik, bas, abierta, sapporo])) await x.cerrar();

    // 5) Sin ffmpeg: el estado dice «falta», no se le manda nada a la cámara y nada se cae
    delete process.env.PUENTE_FFMPEG;
    cambiar({ Kioto: COD_KIOTO }, ["127.0.0.21"]);
    const kioto5 = kioto.conClave.length, n5 = llamadas().length;
    const r5 = await foto("Kioto");
    ok(r5 && /falta el programa que saca la foto del video \(ffmpeg\)/.test(r5.p_error) && r5.p_error.length <= 200, "sin ffmpeg la foto no sale y se dice por qué (" + JSON.stringify(r5 && r5.p_error) + ")");
    ok(kioto.conClave.length === kioto5 && llamadas().length === n5, "y no se le manda el código a la cámara para nada");
    ok(estado().ffmpeg === "falta" && D.pedidos.length === 0, "a la base: ffmpeg «falta» (y aquí no se baja: no es Windows) (" + JSON.stringify(estado().ffmpeg) + ")");
    ok(red().kioto && red().kioto.host === kioto.dir, "la cámara sigue reconocida para cuando haya ffmpeg");

    // 6) ffmpeg falla (y repite la dirección con la clave, como el de verdad) o se cuelga
    process.env.PUENTE_FFMPEG = FALSO; process.env.FFMPEG_FALSO_MODO = "falla";
    const r6 = await foto("Kioto");
    ok(r6 && /^ffmpeg no sacó la foto: Error opening input file rtsp:\/\/127\.0\.0\.21:\d+\/cam\/realmonitor\?channel=1&subtype=1 \(\*\*\*\)\.$/.test(r6.p_error),
      "si ffmpeg falla, el error llega sin el usuario ni el código (" + JSON.stringify(r6 && r6.p_error) + ")");
    process.env.FFMPEG_FALSO_MODO = "lento";
    const t6 = ahora(), r6b = await foto("Kioto"), tardo = ahora() - t6, colgado = (llamadas().pop() || {}).pid;
    await espera(300);
    let vivo = true; try { process.kill(colgado, 0); } catch (e) { vivo = false; }
    ok(r6b && /no mandó la imagen a tiempo/.test(r6b.p_error) && tardo >= 14e3 && tardo < 25e3 && !vivo, `un ffmpeg colgado se corta a los 15 s y las cámaras siguen (${tardo} ms, ${JSON.stringify(r6b && r6b.p_error)})`);
    delete process.env.FFMPEG_FALSO_MODO;

    // 7) Bajar ffmpeg: sigue donde quedó, comprueba la huella y nunca baja dos veces a la vez
    delete process.env.PUENTE_FFMPEG; process.env.PUENTE_FFMPEG_BAJAR = FUENTE;
    const PARTE = path.join(dir, "ffmpeg", "ffmpeg-bajando.parte"), FF = path.join(dir, "ffmpeg", "ffmpeg.exe");
    D.modo = "cortar"; dt += 61e3; await P_.camTick();
    const enCurso = P_.ffmpegEstado();
    await P_.camTick(); await P_.camTick();
    ok(enCurso.estado === "bajando" && estado().ffmpeg === "bajando", "con una cámara de solo video y sin ffmpeg, se empieza a bajar en segundo plano (a la base: «bajando»)");
    await enCurso.promesa;
    const tengo = fs.statSync(PARTE).size, objetos = () => D.pedidos.filter((x) => x.url.startsWith("/objeto/"));
    ok(D.pedidos.filter((x) => x.url.startsWith("/descarga/")).length === 1 && objetos().length === 1 && D.maxActivos === 1, `mientras baja no se empieza otra bajada (${D.pedidos.length} pedidos, ${D.maxActivos} a la vez)`);
    ok(objetos()[0].range === `bytes=${Z.desde}-${Z.desde + Z.largo - 1}`, "solo se pide el tramo de ffmpeg.exe, no el zip entero (" + objetos()[0].range + ")");
    ok(/^no se pudo bajar ffmpeg/.test(P_.ffmpegEstado().estado) && tengo > 0 && tengo < Z.largo, `si se corta, queda lo bajado (${tengo} de ${Z.largo} bytes) y el error (${JSON.stringify(P_.ffmpegEstado().estado)})`);
    D.modo = "danar"; dt += 30e3; await P_.camTick();
    ok(objetos().length === 1 && /^no se pudo bajar ffmpeg/.test(P_.ffmpegEstado().estado), "no se reintenta antes de 1 minuto");
    dt += 31e3; await P_.camTick(); await P_.ffmpegEstado().promesa;
    ok(objetos().length === 2 && objetos()[1].range === `bytes=${Z.desde + tengo}-${Z.desde + Z.largo - 1}`, "al minuto sigue donde quedó (" + (objetos()[1] || {}).range + ")");
    ok(/llegó dañado/.test(P_.ffmpegEstado().estado) && !fs.existsSync(PARTE) && !fs.existsSync(FF), "si lo bajado no tiene la huella esperada, se borra y no se usa (" + JSON.stringify(P_.ffmpegEstado().estado) + ")");
    D.modo = "entero"; dt += 121e3; await P_.camTick(); await P_.ffmpegEstado().promesa;
    ok(P_.ffmpegEstado().estado === "listo" && fs.existsSync(FF) && fs.readFileSync(FF).equals(EXE) && !fs.existsSync(PARTE) && !fs.existsSync(FF + ".nuevo"),
      "a los 2 minutos se baja de nuevo (aunque el servidor no dé tramos), se comprueba y queda ffmpeg\\ffmpeg.exe (" + JSON.stringify(P_.ffmpegEstado().estado) + ")");
    const r7 = await foto("Kioto");
    ok(r7 && r7.p_error === "" && r7.p_bytes === JPEG_FALSO && estado().ffmpeg === "listo", "y con el ffmpeg bajado sale la foto (" + JSON.stringify(r7 && r7.p_error) + ")");
    const reg = registro();
    ok((reg.match(/se baja una sola vez el programa que saca la foto del video/g) || []).length === 1 && /Cámaras: ffmpeg listo/.test(reg) && /no se pudo bajar ffmpeg.*Se reintenta en 1 min/.test(reg),
      "puente.log cuenta la bajada una vez, los reintentos y cuando quedó lista");

    // 8) Nunca sale un código: ni a la base, ni al registro, ni en camaras-red.json
    const todo = B.cuerpos.join("\n") + registro() + fs.readFileSync(path.join(dir, "camaras-red.json"), "utf8");
    ok(!SECRETOS.some((x) => todo.includes(x)) && !/rtsp:\/\/[^\s/"]*@/.test(todo), "ningún código (ni la dirección con la clave) llega a la base, al registro o a camaras-red.json");
    ok(!B.estados.some((e) => /nonce/.test(JSON.stringify(e))), "los reinos van sin el nonce");
    ok(!sueltos.length, "ningún error suelto" + (sueltos.length ? ": " + sueltos.map((e) => e && e.message).join(" · ") : ""));
  } catch (e) {
    fallos++; console.log("FALLÓ: la prueba se cayó: " + (e && e.stack || e));
  } finally {
    Date.now = ahora;
    for (const x of todos) await x.cerrar().catch(() => {});
    base.close(); bajadas.close();
  }
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log("LAS CÁMARAS DE SOLO VIDEO SE RECONOCEN Y DAN SU FOTO SIN QUE SALGA SU CÓDIGO");
  process.exit(0);
})();
