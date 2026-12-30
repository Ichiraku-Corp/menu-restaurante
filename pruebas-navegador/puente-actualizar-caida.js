// Actualización automática con el internet malo (30/12). La versión nueva llega dentro de la respuesta de pos_bridge_check
// (los archivos en base64): con internet lento tarda más que los 20 s que se espera a la base en todo lo demás, y antes se
// cortaba siempre (y se volvía a bajar entera cada 10 min). Ahora se le da más tiempo (9 veces: 3 min en la laptop).
// Además: si la descarga se corta, llega dañada, la base no contesta o da 500, puente.js queda intacto (ni a medias ni
// .nuevo), la versión no cambia, no se toca una actualización en prueba y el siguiente intento funciona.
// Uso: node pruebas-navegador/puente-actualizar-caida.js   (la base se simula; no usa internet)
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), crypto = require("crypto");
let fallos = 0;
function ok(c, m) { process.stdout.write((c ? "ok: " : "FALLÓ: ") + m + "\n"); if (!c) fallos++; }
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "puente-actualizar-"));
  const original = fs.readFileSync(path.join(__dirname, "..", "puente", "puente.js"));
  fs.writeFileSync(path.join(dir, "puente.js"), original);
  fs.mkdirSync(path.join(dir, "app")); fs.writeFileSync(path.join(dir, "app", "pos.html"), "<!DOCTYPE html><title>versión 7</title>");
  fs.writeFileSync(path.join(dir, "version.txt"), "7");
  // Una página nueva de 300 KB (en base64, 400 KB): con el internet lento tarda en llegar
  const pagina = Buffer.from("<!DOCTYPE html><title>versión 8</title>\n" + "<!-- " + "x".repeat(300e3) + " -->\n");
  const nuevoJs = Buffer.concat([original, Buffer.from("\n// versión 8\n")]);
  const archivo = (p, b, dañado) => ({ path: p, sha256: dañado ? sha(Buffer.from("otra cosa")) : sha(b), b64: b.toString("base64") });
  let modo = "lenta", pedidos = 0, colgados = [];
  const base = http.createServer((req, res) => {
    let b = ""; req.on("data", (d) => { b += d; });
    req.on("end", () => {
      if (req.url.startsWith("/auth/v1/token")) { res.setHeader("Content-Type", "application/json"); return res.end(JSON.stringify({ access_token: "t", refresh_token: "r", expires_in: 3600 })); }
      if (req.url !== "/rest/v1/rpc/pos_bridge_check") { res.statusCode = 404; return res.end("{}"); }
      pedidos++;
      if (modo === "colgada") return colgados.push(res);
      if (modo === "500") { res.statusCode = 500; return res.end("{}"); }
      const rel = modo === "lenta" ? { version: 8, notes: "página nueva", files: [archivo("app/pos.html", pagina)] }
        : { version: 8, notes: "puente nuevo", files: [archivo("app/pos.html", pagina), archivo("puente.js", nuevoJs, modo === "dañada")] };
      const cuerpo = Buffer.from(JSON.stringify(rel));
      res.writeHead(200, { "Content-Type": "application/json", "Content-Length": cuerpo.length });
      if (modo === "cortada") { res.write(cuerpo.subarray(0, cuerpo.length >> 1)); return setTimeout(() => res.socket.destroy(), 50); }
      if (modo !== "lenta") return res.end(cuerpo);
      // Internet lento: llega en 30 pedazos, uno cada 60 ms (1,8 s en total; la base suele tener 0,5 s en esta prueba)
      let i = 0; const n = 30, paso = Math.ceil(cuerpo.length / n);
      const t = setInterval(() => { if (res.destroyed) return clearInterval(t); res.write(cuerpo.subarray(i * paso, (i + 1) * paso)); if (++i >= n) { clearInterval(t); res.end(); } }, 60);
    });
  });
  await new Promise((r) => base.listen(0, "127.0.0.1", r));
  fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify({ supabase_url: "http://127.0.0.1:" + base.address().port, anon_key: "x", email: "x", password: "x", printers: {} }));
  process.env.PUENTE_CONFIG = path.join(dir, "config.json"); process.env.PUENTE_SIN_SENTRY = "1"; process.env.PUENTE_BASE_MS = "500";
  const sueltos = []; process.on("unhandledRejection", (e) => sueltos.push(e));
  const P = require(path.join(dir, "puente.js"));
  const registro = () => { try { return fs.readFileSync(path.join(dir, "puente.log"), "utf8"); } catch (e) { return ""; } };
  const nuevos = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((x) => x.isDirectory() ? nuevos(path.join(d, x.name)) : x.name.endsWith(".nuevo") ? [path.join(d, x.name)] : []);
  const intacto = () => fs.readFileSync(path.join(dir, "puente.js")).equals(original) && !fs.existsSync(path.join(dir, "puente.js.nuevo")) && fs.readFileSync(path.join(dir, "version.txt"), "utf8") === "7";
  const salida = process.exit; let salio = null;
  process.exit = (c) => { salio = c; };   // una actualización con puente.js reinicia el puente; aquí solo se anota

  try {
    // 1) Una actualización en prueba (la 7 recién instalada): las caídas de abajo no la tocan
    fs.writeFileSync(path.join(dir, "actualizacion-en-prueba.json"), JSON.stringify({ version: 7, from: 6, files: ["puente.js"], tries: 1 }));
    const prueba = fs.readFileSync(path.join(dir, "actualizacion-en-prueba.json"), "utf8");

    // 2) La descarga se corta a la mitad, llega dañada, la base no contesta o da 500: nada cambia
    for (const m of ["cortada", "dañada", "colgada", "500"]) {
      modo = m; const t0 = Date.now(), l0 = registro().length;
      await P.checkUpdate();
      ok(intacto(), `${m}: puente.js queda intacto (ni a medias ni .nuevo) y la versión sigue en 7`);
      ok(/No se pudo actualizar/.test(registro().slice(l0)) && registro().slice(l0).split("\n").filter(Boolean).length === 1, `${m}: lo anota una sola vez`);
      ok(Date.now() - t0 < 6000, `${m}: no se queda esperando (${Date.now() - t0} ms)`);
      colgados.forEach((r) => r.socket && r.socket.destroy()); colgados = [];
    }
    ok(fs.readFileSync(path.join(dir, "actualizacion-en-prueba.json"), "utf8") === prueba && salio === null, "la actualización en prueba no se tocó y el puente no se reinició");

    // 3) Internet lento: la versión nueva tarda casi 2 s en llegar (más que lo que se espera a la base para lo demás)
    modo = "lenta";
    const l1 = registro().length;
    await P.checkUpdate();
    ok(fs.readFileSync(path.join(dir, "app", "pos.html")).equals(pagina) && fs.readFileSync(path.join(dir, "version.txt"), "utf8") === "8",
      "con internet lento la versión nueva llega entera y se instala (" + registro().slice(l1).trim().replace(/^.*?  /, "") + ")");
    ok(fs.readFileSync(path.join(dir, "respaldo", "app", "pos.html"), "utf8").includes("versión 7"), "y lo anterior queda en el respaldo");
    ok(nuevos(dir).length === 0 || nuevos(dir).every((f) => !/puente\.js\.nuevo$/.test(f)), "sin puente.js.nuevo suelto");
    ok(pedidos >= 5, `cada intento pidió la versión a la base (${pedidos})`);
    ok(!sueltos.length, "ningún error suelto" + (sueltos.length ? ": " + sueltos.map((e) => e && e.message).join(" · ") : ""));
  } catch (e) {
    fallos++; console.log("FALLÓ: la prueba se cayó: " + (e && e.stack || e));
  } finally { process.exit = salida; colgados.forEach((r) => r.socket && r.socket.destroy()); base.close(); }
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log("LA ACTUALIZACIÓN AGUANTA EL INTERNET MALO");
  process.exit(0);
})();
