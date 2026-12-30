// Sesión del equipo con el servidor caído (auditoría 30/12): la librería de la sesión solo reintenta los 502, 503 y 504; con un
// 500 o los 52x de Cloudflare borraba la sesión guardada y la tablet volvía a pedir la cuenta de sala (y ya no ofrecía
// «Seguir por la laptop»). fetchConTope (pos-base.js) los pasa como 503: la sesión queda y se reintenta sola.
// Se prueba con la librería de verdad (vendor/supabase-js) y la función tal cual está en pos-base.js.
// Uso: node pruebas-navegador/sesion-caida.js   (necesita Playwright y Chromium)
"use strict";
const fs = require("fs"), path = require("path"), http = require("http");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const PORT = 8851;
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }

// La función, tal cual está en pos-base.js (desde «var POLL_TOPE_MS» hasta el final de fetchConTope)
const base = fs.readFileSync(path.join(ROOT, "pos-base.js"), "utf8");
const ini = base.indexOf("var POLL_TOPE_MS"), fin = base.indexOf("\n}\n", base.indexOf("function fetchConTope")) + 3;
if (ini < 0 || fin < 3) { console.log("FALLÓ: no se encontró fetchConTope en pos-base.js"); process.exit(1); }
const codigo = base.slice(ini, fin);
const lib = fs.readdirSync(path.join(ROOT, "vendor")).find((d) => /^supabase-js-/.test(d));

let estadoAuth = 522, pedidos = 0;
const srv = http.createServer((req, res) => {
  if (req.url === "/") { res.writeHead(200, { "Content-Type": "text/html" }); return res.end("<!doctype html><script src=\"/lib.js\"></script>"); }
  if (req.url === "/lib.js") { res.writeHead(200, { "Content-Type": "text/javascript" }); return res.end(fs.readFileSync(path.join(ROOT, "vendor", lib, "supabase.js"))); }
  if (req.url.startsWith("/auth/v1/token")) {
    pedidos++;
    res.writeHead(estadoAuth, { "Content-Type": "text/html", "Access-Control-Allow-Origin": "*" });
    return res.end("<html><body>Error " + estadoAuth + ": el servidor de origen no contesta</body></html>");
  }
  res.writeHead(404); res.end();
});

(async () => {
  await new Promise((r) => srv.listen(PORT, r));
  const browser = await chromium.launch();
  try {
    // Una sesión ya vencida, para que al pedirla la librería tenga que renovarla con el servidor (que está caído)
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const vencida = Math.floor(Date.now() / 1000) - 600;
    const sesion = { access_token: b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub: "u1", exp: vencida, role: "authenticated" }) + ".firma",
      refresh_token: "renovar-1", token_type: "bearer", expires_in: 3600, expires_at: vencida, user: { id: "u1", aud: "authenticated", role: "authenticated" } };
    const probar = async (conArreglo, estado) => {
      estadoAuth = estado;
      const pg = await browser.newPage();
      await pg.goto("http://127.0.0.1:" + PORT + "/");
      return pg.evaluate(async (a) => {
        localStorage.setItem("prueba-sesion", JSON.stringify(a.sesion));
        // eslint-disable-next-line no-eval
        const fc = (0, eval)(a.codigo + "; fetchConTope");
        const cli = window.supabase.createClient("http://127.0.0.1:" + a.port, "anon",
          { auth: { storageKey: "prueba-sesion", autoRefreshToken: false, persistSession: true, detectSessionInUrl: false }, global: { fetch: a.con ? fc : fetch } });
        await cli.auth.getSession().catch(() => null);
        await new Promise((r) => setTimeout(r, 300));
        const quedo = localStorage.getItem("prueba-sesion");
        return !!quedo && JSON.parse(quedo).refresh_token === "renovar-1";
      }, { sesion, codigo, port: PORT, con: conArreglo }).finally(() => pg.close());
    };
    for (const estado of [522, 500]) {
      ok(!(await probar(false, estado)), "sin el arreglo, un " + estado + " al renovar borra la sesión del equipo (el problema que había)");
      ok(await probar(true, estado), "con el arreglo, un " + estado + " al renovar deja la sesión del equipo guardada");
    }
    ok(await probar(true, 503), "un 503 sigue dejando la sesión (como siempre)");
    ok(pedidos >= 5, "la librería sí intentó renovar con el servidor (" + pedidos + " pedidos)");
  } catch (e) { fallos++; console.log("FALLÓ: " + (e && e.stack || e)); }
  await browser.close(); srv.close();
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE LA SESIÓN CON EL SERVIDOR CAÍDO PASARON");
  process.exit(0);
})();
