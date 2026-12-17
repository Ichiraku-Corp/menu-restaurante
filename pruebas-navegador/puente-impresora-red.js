// Impresoras por la red dichas desde la base (17/12): la impresora de cocina quedó con otra dirección y Windows le mandaba las
// comandas a la vieja. Ahora la base puede decir que «cocina» se use directo por su IP (puerto 9100) y pedir que la laptop
// busque dónde responde una impresora. Uso: node pruebas-navegador/puente-impresora-red.js   (la base y la impresora se simulan)
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), net = require("net");
let fallos = 0;
function ok(c, m) { process.stdout.write((c ? "ok: " : "FALLÓ: ") + m + "\n"); if (!c) fallos++; }

(async () => {
  // Impresora de red simulada: junta lo que recibe
  const recibido = [];
  const impresora = net.createServer((s) => { const partes = []; s.on("data", (d) => partes.push(d)); s.on("end", () => recibido.push(Buffer.concat(partes))); });
  await new Promise((r) => impresora.listen(0, "127.0.0.1", r));
  const puertoImp = impresora.address().port;
  // Un puerto cerrado para la búsqueda
  const cerrado = net.createServer(); await new Promise((r) => cerrado.listen(0, "127.0.0.1", r));
  const puertoCerrado = cerrado.address().port; await new Promise((r) => cerrado.close(r));

  let red = {}, informes = [], cola = [], hechos = [], tieneFuncion = true;
  const base = http.createServer((req, res) => {
    let b = ""; req.on("data", (d) => { b += d; });
    req.on("end", () => {
      res.setHeader("Content-Type", "application/json");
      if (req.url.startsWith("/auth/v1/token")) return res.end(JSON.stringify({ access_token: "t", refresh_token: "r", expires_in: 3600 }));
      if (req.url === "/rest/v1/rpc/pos_bridge_printers") {
        if (!tieneFuncion) { res.statusCode = 404; return res.end("{}"); }
        const a = JSON.parse(b || "{}"); if (a.p_report) informes.push(a.p_report);
        return res.end(JSON.stringify(red));
      }
      if (req.url === "/rest/v1/rpc/pos_print_next") { const c = cola; cola = []; return res.end(JSON.stringify(c)); }
      if (req.url === "/rest/v1/rpc/pos_print_done") { hechos.push(JSON.parse(b)); res.statusCode = 204; return res.end(); }
      res.statusCode = 404; res.end("{}");
    });
  });
  await new Promise((r) => base.listen(0, "127.0.0.1", r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "puente-impresora-red-"));
  fs.copyFileSync(path.join(__dirname, "..", "puente", "puente.js"), path.join(dir, "puente.js"));
  // En config.json la de cocina es la de Windows («COCINA»): aquí no hay Windows, así que por ese camino falla
  fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify({ supabase_url: "http://127.0.0.1:" + base.address().port, anon_key: "x", email: "x", password: "x",
    printers: { cocina: { windows: "COCINA" }, caja: { windows: "CAJA" } } }));
  process.env.PUENTE_CONFIG = path.join(dir, "config.json");
  process.env.PUENTE_SIN_SENTRY = "1";
  process.env.PUENTE_BASE_MS = "3000";
  const P = require(path.join(dir, "puente.js"));
  const trabajo = (id, printer) => ({ id, printer, body: "^Tokio 1\n=\n^1 Luffy\n=", status: "pendiente", attempts: 0, items: null });
  try {
    ok(P.mantenerDespierta() === (process.platform === "win32"), "lo de no dormirse solo corre en Windows (aquí no hace nada)");
    // 1) La base vieja no tiene la función: todo sigue como antes (config.json)
    tieneFuncion = false;
    await P.redSync();
    ok(P.printerFor("cocina").windows === "COCINA", "si la base no tiene la función, la cocina sigue siendo la de config.json");
    tieneFuncion = true;
    // 2) Sin nada dicho en la base: config.json
    await P.redSync();
    ok(P.printerFor("cocina").windows === "COCINA" && !fs.existsSync(path.join(dir, "impresoras-red.json")) || P.printerFor("cocina").windows === "COCINA", "sin nada dicho en la base, la cocina es la de config.json");
    // 3) La base pide buscar: responde la impresora, no el puerto cerrado, y una dirección mala se ignora
    red = { buscar: ["127.0.0.1:" + puertoImp, "127.0.0.1:" + puertoCerrado, "999.1.1.1", "no es ip"] };
    await P.redSync();
    ok(informes.length === 1 && informes[0].probadas === 4, "la laptop cuenta a la base cuántas direcciones probó");
    ok(JSON.stringify(informes[0].responden) === JSON.stringify(["127.0.0.1:" + puertoImp]), "y solo responde la impresora (el puerto cerrado y las direcciones malas no)");
    ok(recibido.length === 1 && recibido[0].length === 0, "buscar solo abre y cierra la conexión: no imprime nada");
    await P.redSync();
    ok(informes.length === 1, "no vuelve a buscar cada 30 s si la lista no cambió");
    // 4) La base dice que cocina va por la red
    red = { cocina: { ip: "127.0.0.1", port: puertoImp } };
    await P.redSync();
    const p = P.printerFor("cocina");
    ok(p.ip === "127.0.0.1" && p.port === puertoImp && !p.windows, "ahora la cocina va directo por su IP, sin Windows");
    ok(P.printerFor("caja").windows === "CAJA", "la de caja sigue igual (config.json)");
    ok(JSON.parse(fs.readFileSync(path.join(dir, "impresoras-red.json"), "utf8")).cocina.ip === "127.0.0.1", "queda guardado en impresoras-red.json para cuando no haya internet");
    ok(/Impresoras según la base: Cocina por la red \(127\.0\.0\.1\)/.test(fs.readFileSync(path.join(dir, "puente.log"), "utf8")), "puente.log dice que la cocina va por la red");
    // 5) Una comanda de cocina sale por la red y se confirma
    cola = [trabajo(501, "cocina")];
    const antes = recibido.length;
    await P.tick();
    await new Promise((r) => setTimeout(r, 300));
    ok(recibido.length === antes + 1 && recibido[recibido.length - 1].includes(Buffer.from("Luffy")), "la comanda llega a la impresora de red");
    ok(hechos.some((h) => h.p_id === 501 && h.p_ok === true), "y se marca impresa");
    // 6) Una dirección mala en la base no se usa
    red = { cocina: { ip: "300.1.1.1", port: 9100 } };
    await P.redSync();
    ok(P.printerFor("cocina").windows === "COCINA", "una dirección que no es válida no se usa: vuelve a la de config.json");
    red = { cocina: { ip: "127.0.0.1", port: 70000 } };
    await P.redSync();
    ok(P.printerFor("cocina").windows === "COCINA", "un puerto que no es válido tampoco");
    // 7) Si la impresora de red no responde, la comanda queda con error (se reintenta) y no se da por impresa
    red = { cocina: { ip: "127.0.0.1", port: puertoCerrado } };
    await P.redSync();
    cola = [trabajo(502, "cocina")];
    await P.tick();
    const h = hechos.find((x) => x.p_id === 502);
    ok(h && h.p_ok === false && /127\.0\.0\.1/.test(h.p_error), "si la impresora de red no contesta, la comanda queda con error y se reintenta (no se pierde)");
  } catch (e) {
    fallos++; console.log("FALLÓ: " + (e && e.stack || e));
  } finally {
    base.close(); impresora.close();
  }
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("LAS IMPRESORAS POR LA RED FUNCIONAN");
  process.exit(0);
})();
