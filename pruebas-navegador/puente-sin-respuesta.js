// Puente con una conexión trabada (revisión del 14/12): la base acepta la conexión pero nunca contesta, como cuando el wifi
// se cae a mitad de un pedido. Antes la cola de impresión esperaba hasta 5 minutos; ahora corta a tiempo y sigue sola.
// Uso: node pruebas-navegador/puente-sin-respuesta.js   (sin internet: la base se simula)
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
let fallos = 0;
function ok(c, m) { process.stdout.write((c ? "ok: " : "FALLÓ: ") + m + "\n"); if (!c) fallos++; }
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  // Base simulada: entrar funciona; la cola de impresión no contesta mientras «trabada» esté en true
  let trabada = true, pedidos = 0;
  const colgados = [];
  const base = http.createServer((req, res) => {
    let b = ""; req.on("data", (d) => { b += d; });
    req.on("end", () => {
      if (req.url.startsWith("/auth/v1/token")) { res.setHeader("Content-Type", "application/json"); return res.end(JSON.stringify({ access_token: "t", refresh_token: "r", expires_in: 3600 })); }
      if (req.url === "/rest/v1/rpc/pos_print_next") {
        pedidos++;
        if (trabada) { colgados.push(res); return; }   // nunca contesta
        res.setHeader("Content-Type", "application/json"); return res.end("[]");
      }
      res.statusCode = 404; res.end("{}");
    });
  });
  await new Promise((r) => base.listen(0, "127.0.0.1", r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "puente-sin-respuesta-"));
  fs.copyFileSync(path.join(__dirname, "..", "puente", "puente.js"), path.join(dir, "puente.js"));
  fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify({ supabase_url: "http://127.0.0.1:" + base.address().port, anon_key: "x", email: "x", password: "x", printers: {} }));
  process.env.PUENTE_CONFIG = path.join(dir, "config.json");
  process.env.PUENTE_SIN_SENTRY = "1";
  process.env.PUENTE_BASE_MS = "1500";   // en la laptop son 20 s
  const P = require(path.join(dir, "puente.js"));
  try {
    const t0 = Date.now();
    await P.tick();
    const tardo = Date.now() - t0;
    ok(pedidos === 1 && tardo >= 1400 && tardo < 5000, `con la base trabada, la vuelta de la cola se corta a tiempo (${tardo} ms) en vez de quedarse esperando`);
    const registro = fs.readFileSync(path.join(dir, "puente.log"), "utf8");
    ok(/ERROR \(cola de impresión\): pos_print_next: la base no respondió a tiempo/.test(registro), "puente.log dice que la base no respondió a tiempo");
    ok(P.pasajero("ERROR (cola de impresión): pos_print_next: la base no respondió a tiempo (20 s)"), "es un corte de red pasajero: no va a Sentry (si dura 3 min, avisa colaFalla una vez)");
    const pausa = P.colaPausa();
    ok(pausa.paso === 4000 && pausa.espera > Date.now(), "con la base fallando, la cola se vuelve a pedir en 4 s y no en 2 (colapso del 16/12)");
    trabada = false;
    await P.tick();
    ok(pedidos === 2, "la vuelta siguiente vuelve a pedir la cola (no quedó «ocupada» para siempre)");
    ok(/Conexión recuperada/.test(fs.readFileSync(path.join(dir, "puente.log"), "utf8")), "y cuando la base contesta, anota «Conexión recuperada»");
    ok(P.colaPausa().paso === 0 && P.colaPausa().espera === 0, "y vuelve a pedirla cada 2 s");
  } catch (e) {
    fallos++; console.log("FALLÓ: " + (e && e.stack || e));
  } finally {
    colgados.forEach((r) => { try { r.destroy(); } catch (e) { /* nada */ } });
    base.close();
  }
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("EL PUENTE NO SE QUEDA TRABADO SI LA BASE NO CONTESTA");
  process.exit(0);
})();
