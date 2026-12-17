// Comanda de cocina en orden y sin lo que se entrega afuera (Edgar, 17/12), también en las comandas «SIN INTERNET» de la
// laptop: la base le dice, por plato, [lugar de su categoría, si va a cocina]; la laptop lo guarda para cuando no haya internet.
// Uso: node pruebas-navegador/puente-comanda-orden.js   (la base y la impresora se simulan)
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), net = require("net");
let fallos = 0;
function ok(c, m) { process.stdout.write((c ? "ok: " : "FALLÓ: ") + m + "\n"); if (!c) fallos++; }

(async () => {
  const impreso = [];
  const impresora = net.createServer((s) => { const ch = []; s.on("data", (d) => ch.push(d)); s.on("end", () => impreso.push(Buffer.concat(ch).toString("latin1"))); });
  await new Promise((r) => impresora.listen(0, "127.0.0.1", r));
  // Platos: 1 Gyozas (Entradas), 2 Ramen, 3 Sushi, 4 Especial, 5 Milk Tea, 6 Agua (afuera), 7 Mochi (postre), 8 Extra huevo
  const MENU = { 1: [1, true], 2: [2, true], 3: [4, true], 4: [3, true], 5: [5, true], 6: [5, false], 7: [6, false], 8: [1007, true] };
  let menu = MENU, tieneFuncion = true;
  const base = http.createServer((req, res) => {
    let b = ""; req.on("data", (d) => { b += d; });
    req.on("end", () => {
      res.setHeader("Content-Type", "application/json");
      if (req.url.startsWith("/auth/v1/token")) return res.end(JSON.stringify({ access_token: "t", refresh_token: "r", expires_in: 3600 }));
      if (req.url === "/rest/v1/rpc/pos_bridge_menu") {
        if (!tieneFuncion) { res.statusCode = 404; return res.end("{}"); }
        return res.end(JSON.stringify(menu));
      }
      res.statusCode = 404; res.end("{}");
    });
  });
  await new Promise((r) => base.listen(0, "127.0.0.1", r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "puente-comanda-orden-"));
  fs.copyFileSync(path.join(__dirname, "..", "puente", "puente.js"), path.join(dir, "puente.js"));
  fs.copyFileSync(path.join(__dirname, "..", "puente", "logo.pbm"), path.join(dir, "logo.pbm"));
  fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify({ supabase_url: "http://127.0.0.1:" + base.address().port, anon_key: "x", email: "x", password: "x",
    printers: { cocina: { ip: "127.0.0.1", port: impresora.address().port }, caja: { ip: "127.0.0.1", port: impresora.address().port } } }));
  fs.writeFileSync(path.join(dir, "llave-red-local.txt"), "llave-prueba");
  process.env.PUENTE_CONFIG = path.join(dir, "config.json");
  process.env.PUENTE_SIN_SENTRY = "1";
  const P = require(path.join(dir, "puente.js"));
  const at = new Date().toISOString();
  const plato = (dish_id, name, qty, extra) => Object.assign({ dish_id, name, qty, unit_price: 1, variant: "", option: "", notes: "" }, extra || {});
  const pedido = (items, kind) => ({ uuid: "co" + Math.random().toString(36).slice(2, 12), at, device: "Tablet", emp: 1, emp_name: "Nami", pin: "1111", added: false,
    order: { tmp: "sr-co1234", kind: kind || "mesa", table_id: 3, label: "Mesa 3" }, items });
  const entre = (t) => t.split("\n=\n")[1].split("\n=")[0];
  try {
    // 1. Anotado en desorden; con el menú de la base
    const e = pedido([plato(5, "Milk Tea", 1), plato(3, "Sushi", 1), plato(6, "Agua", 2), plato(2, "Ramen", 1), plato(8, "Extra huevo", 1, { extra_de: 3 }),
      plato(7, "Mochi", 1), plato(1, "Gyozas", 1), plato(4, "Especial", 1)]);
    const c = P.srComandas(e, MENU);
    ok(entre(c.cocina) === "^1 Gyozas\n^1 Ramen\n  + Extra huevo\n^1 Especial\n^1 Sushi\n^1 Milk Tea",
      "sin internet, la de cocina sale Entradas, Ramen (con su extra), Especiales, Sushi y Bebidas, sin el agua ni el postre");
    ok(entre(c.caja) === "^1 Gyozas\n^1 Ramen\n  + Extra huevo\n^1 Especial\n^1 Sushi\n^1 Milk Tea\n^2 Agua\n^1 Mochi", "la copia de caja lleva todo en el mismo orden");
    ok(P.srComandas(pedido([plato(6, "Agua", 1), plato(7, "Mochi", 1)]), MENU).cocina === null, "solo agua y postre: no hay comanda de cocina");
    ok(/~\^PARA LLEVAR$/.test(P.srComandas(pedido([plato(2, "Ramen", 1), plato(6, "Agua", 1)], "llevar"), MENU).cocina), "un para llevar sigue terminando con PARA LLEVAR");
    // Un extra marcado «no pasa por cocina» no sale en cocina aunque su plato sí
    ok(entre(P.srComandas(pedido([plato(2, "Ramen", 1), plato(8, "Extra huevo", 1, { extra_de: 0 })]), Object.assign({}, MENU, { 8: [1007, false] })).cocina) === "^1 Ramen",
      "un extra que no pasa por cocina no sale debajo de su plato en la de cocina");
    // 2. Sin lo que dice la base (nunca respondió): todo, como se anotó
    const s = P.srComandas(e, {});
    ok(entre(s.cocina) === "^1 Milk Tea\n^1 Sushi\n^2 Agua\n^1 Ramen\n  + Extra huevo\n^1 Mochi\n^1 Gyozas\n^1 Especial", "sin menú guardado sale todo, como antes");
    // 3. La laptop pide el menú a la base y lo guarda; si la base no tiene la función, se queda con lo último
    ok(Object.keys(P.menuCocinaHoy()).length === 0, "al empezar no sabe nada");
    await P.menuSync();
    ok(JSON.stringify(P.menuCocinaHoy()) === JSON.stringify(MENU) && fs.existsSync(path.join(dir, "menu-cocina.json")), "lo pide a la base y lo guarda en menu-cocina.json");
    tieneFuncion = false; await P.menuSync();
    ok(JSON.stringify(P.menuCocinaHoy()) === JSON.stringify(MENU), "si la base no tiene la función, sigue con lo último que supo");
    // 4. Por la tablet (sin internet): un envío de solo bebidas de afuera imprime solo la copia de caja
    const srv = http.createServer((req, res) => P.srApi(req, res, req.url));
    await new Promise((r) => srv.listen(0, "127.0.0.1", r));
    const call = (p, o) => fetch("http://127.0.0.1:" + srv.address().port + p, Object.assign({ headers: { "x-sinred": "llave-prueba", "Content-Type": "application/json" } }, o))
      .then(async (r) => ({ status: r.status, body: await r.json() }));
    const solo = pedido([plato(6, "Agua", 1)]);
    const r1 = await call("/api/sinred/enviar", { method: "POST", body: JSON.stringify(solo) });
    await new Promise((r) => setTimeout(r, 400));
    ok(r1.status === 200 && r1.body.impreso && impreso.length === 1 && /ORDEN SIN INTERNET/.test(impreso[0]), "solo agua: sale la copia de caja y nada en cocina");
    const r2 = await call("/api/sinred/enviar", { method: "POST", body: JSON.stringify(pedido([plato(6, "Agua", 1), plato(2, "Ramen", 1)])) });
    await new Promise((r) => setTimeout(r, 400));
    const coc = impreso.find((t) => /SIN INTERNET/.test(t) && !/ORDEN SIN INTERNET/.test(t)) || "";
    ok(r2.body.impreso && impreso.length === 3 && /1 Ramen/.test(coc) && !/Agua/.test(coc), "ramen y agua: en cocina solo el ramen (el menú guardado vale sin internet)");
    srv.close();
  } catch (err) { fallos++; console.log("FALLÓ: " + (err && err.stack || err)); }
  base.close(); impresora.close();
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* nada */ }
  console.log(fallos ? `${fallos} prueba(s) fallaron` : "Todas las pruebas pasaron");
  process.exit(fallos ? 1 : 0);
})();
