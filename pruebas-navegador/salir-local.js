// «Salir» (Gestión y cocina) y «Desactivar este dispositivo» (tablet) cierran la sesión SOLO de ese equipo.
// El 1/12/2026 un «Salir» en un teléfono con la cuenta de sala cerró la sesión de esa cuenta en todos los equipos: la laptop
// de caja se quedó sin sesión justo en el cierre y la caja no se pudo cerrar.
"use strict";
const fs = require("fs"), path = require("path"), http = require("http");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
});
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }
(async () => {
  await new Promise((r) => server.listen(8812, r));
  const browser = await chromium.launch();
  const menu = fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8");
  const casos = [
    ["pos.html", "devOut", "supabase-falso.js", "la tablet («Desactivar este dispositivo»)"],
    ["gestion.html", "logout", "gestion-falso.js", "Gestión («Salir»)"],
    ["cocina.html", "logout", "supabase-falso.js", "la pantalla de cocina («Salir»)"],
  ];
  try {
    for (const [pagina, boton, falso, nombre] of casos) {
      const ctx = await browser.newContext();
      await ctx.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
        body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, falso), "utf8") }));
      await ctx.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
      // Nex (cocina.html) está apagado en producción: para probar su «Salir» se prende solo aquí
      await ctx.route("**/config.js", (r) => r.fulfill({ contentType: "application/javascript",
        body: fs.readFileSync(path.join(ROOT, "config.js"), "utf8") + ";window.MENU_CONFIG.NEX_ENABLED=true;" }));
      const p = await ctx.newPage(); p.on("dialog", (d) => d.accept().catch(() => {}));
      await p.goto("http://localhost:8812/" + pagina); await p.waitForTimeout(600);
      await p.evaluate((b) => document.getElementById(b).click(), boton); await p.waitForTimeout(300);
      const alcance = await p.evaluate(() => window.__salir);
      ok(alcance === "local", nombre + " cierra la sesión solo de ese equipo (alcance: " + alcance + ")");
      await ctx.close();
    }
  } finally { await browser.close(); server.close(); }
  if (fallos) { console.log(fallos + " FALLARON"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE SALIR PASARON");
})();
