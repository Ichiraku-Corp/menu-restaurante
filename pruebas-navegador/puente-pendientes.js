// Puente (31/12): cuenta a la base lo que todavía tiene por subir (para que ninguna tablet cobre dos veces una cuenta que se
// cobró por la laptop, ni cobre una cuenta sin los platos pedidos por la laptop) y entrega el libro de la pestaña de la laptop
// abierta con «Seguir por la laptop», que no tiene la cuenta de sala.
// Uso: node pruebas-navegador/puente-pendientes.js   (no necesita internet ni impresora: base e impresora simuladas)
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), net = require("net"), http = require("http");
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const printer = net.createServer((s) => { s.on("data", () => {}); s.on("end", () => {}); });
  await new Promise((r) => printer.listen(0, "127.0.0.1", r));
  // Base simulada: anota cada función que se llama y lo que llega
  const base = { llamadas: [], sin: new Set(), rechaza: new Map() };   // rechaza: uuid → lo que contesta la base (400)
  const srvBase = http.createServer((req, res) => {
    const partes = []; req.on("data", (d) => partes.push(d));
    req.on("end", () => {
      const ruta = req.url.split("?")[0], fn = (ruta.match(/^\/rest\/v1\/rpc\/(\w+)/) || [])[1] || ruta;
      let a = {}; try { a = JSON.parse(Buffer.concat(partes).toString() || "{}"); } catch (e) { /* nada */ }
      base.llamadas.push({ fn, a });
      const json = (code, o) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(o === undefined ? "" : JSON.stringify(o)); };
      if (ruta.startsWith("/auth/v1/token")) return json(200, { access_token: "tk", refresh_token: "rf", expires_in: 3600 });
      if (base.sin.has(fn)) return json(404, { code: "PGRST202", message: "Could not find the function public." + fn });
      if (fn === "pos_print_next") return json(200, []);
      if (fn === "pos_offline_pendientes") return json(200, (a.p_items || []).length);
      if (fn === "pos_offline_report_puente") return json(200, (a.p_items || []).length);
      if ((fn === "pos_offline_sync" || fn === "pos_offline_pay") && base.rechaza.has(a.p_entry && a.p_entry.uuid))
        return json(400, { code: "P0001", details: null, hint: null, message: base.rechaza.get(a.p_entry.uuid) });
      if (fn === "pos_offline_sync" || fn === "pos_offline_pay") return json(200, { order_id: 55 });
      return json(200, null);
    });
  });
  await new Promise((r) => srvBase.listen(0, "127.0.0.1", r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "puente-pendientes-"));
  fs.copyFileSync(path.join(__dirname, "..", "puente", "puente.js"), path.join(dir, "puente.js"));
  fs.copyFileSync(path.join(__dirname, "..", "puente", "logo.pbm"), path.join(dir, "logo.pbm"));
  fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify({ supabase_url: "http://127.0.0.1:" + srvBase.address().port, anon_key: "x", email: "x", password: "x",
    printers: { cocina: { ip: "127.0.0.1", port: printer.address().port }, caja: { ip: "127.0.0.1", port: printer.address().port } } }));
  fs.writeFileSync(path.join(dir, "llave-red-local.txt"), "llave-prueba");
  process.env.PUENTE_CONFIG = path.join(dir, "config.json");
  const P = require(path.join(dir, "puente.js"));
  const srv = http.createServer((req, res) => P.srApi(req, res, req.url));
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const url = "http://127.0.0.1:" + srv.address().port;
  const call = (p, o = {}) => fetch(url + p, Object.assign({ headers: { "x-sinred": "llave-prueba", "Content-Type": "application/json" } }, o)).then(async (r) => ({ status: r.status, body: await r.json() }));
  const de = (fn) => base.llamadas.filter((x) => x.fn === fn);
  const ultimo = (fn) => { const l = de(fn); return l.length ? l[l.length - 1].a : null; };
  const comanda = { uuid: "srpend00001", device: "Tablet Tokio", emp: 1, emp_name: "Mesera", pin: "1111",
    order: { id: 55, kind: "mesa", table_id: 7, label: "Tokio 3" }, items: [{ dish_id: 4, name: "Gyozas", qty: 2, unit_price: 5 }] };
  const pago = { uuid: "srpend00002", device: "Caja", emp: 2, emp_name: "Cajera", pin: "2222", order: { id: 56, label: "Tokio 4" },
    lines: [{ method: "efectivo_usd", amount: 20 }], change_currency: "REF", total: 18, items: [{ name: "Ramen", qty: 1, unit_price: 18 }] };
  const pagoTmp = { uuid: "srpend00003", device: "Caja", emp: 2, emp_name: "Cajera", pin: "2222", order: { tmp: "sr-abc777", label: "Para llevar: Ana" },
    lines: [{ method: "zelle", amount: 9, reference: "77" }], total: 9, items: [{ name: "Taiyaki", qty: 1, unit_price: 9 }] };

  try {
    ok(typeof P.srReportar === "function", "el puente sabe contar lo que tiene por subir");
    // Llega a la base: con nada por subir cuenta la lista vacía (borra lo que quedara de antes)
    await P.tick(); await espera(300);
    ok(de("pos_offline_pendientes").length === 1 && ultimo("pos_offline_pendientes").p_items.length === 0 && ultimo("pos_offline_pendientes").p_puente === os.hostname().slice(0, 60),
      "al llegar a la base cuenta su lista (vacía) con el nombre de la laptop");
    await P.tick(); await espera(300);
    ok(de("pos_offline_pendientes").length === 1, "si la lista no cambió (y está vacía), no la repite en cada vuelta");
    // Una comanda y dos cobros hechos sin internet: se cuentan enseguida, con su cuenta y su mesa
    ok((await call("/api/sinred/enviar", { method: "POST", body: JSON.stringify(comanda) })).body.ok, "recibe la comanda");
    await espera(300);
    ok((await call("/api/sinred/cobrar", { method: "POST", body: JSON.stringify(pago) })).body.ok && (await call("/api/sinred/cobrar", { method: "POST", body: JSON.stringify(pagoTmp) })).body.ok,
      "recibe los cobros");
    await espera(300); await P.srReportar(true); await espera(100);
    const l = ultimo("pos_offline_pendientes").p_items;
    ok(l.length === 3 && l[0].uuid === "srpend00001" && l[0].type === "comanda" && l[0].order.id === 55 && l[0].order.table_id === 7
       && l[1].type === "pago" && l[1].order.id === 56 && l[2].order.tmp === "sr-abc777" && !JSON.stringify(l).includes("2222") && !JSON.stringify(l).includes("Gyozas"),
      "cuenta cada cosa por subir con su cuenta (o su «sr-…») y su mesa, sin el PIN ni los platos");
    ok(l.every((x) => typeof x.at === "string" && Math.abs(Date.parse(x.at) - Date.now()) < 60e3 && x.trabada === false),
      "cada cosa va con la hora en que se hizo en la laptop (y sin marcar: nada rechazado)");
    // Sube: antes de subir vuelve a contar (por si cambió) y, ya subido, la lista queda vacía
    const antes = de("pos_offline_pendientes").length;
    await P.tick(); await P.srSync();
    const orden = base.llamadas.map((x) => x.fn).filter((f) => /pos_offline_(pendientes|sync|pay)/.test(f));
    ok(de("pos_offline_sync").length === 1 && de("pos_offline_pay").length === 2, "sube la comanda y los dos cobros");
    ok(orden.lastIndexOf("pos_offline_pendientes", orden.indexOf("pos_offline_sync")) >= 0, "antes de subir ya había contado lo pendiente");
    await espera(5100); await P.tick(); await espera(300);
    ok(de("pos_offline_pendientes").length > antes && ultimo("pos_offline_pendientes").p_items.length === 0, "lo subido deja de contarse: la lista vuelve vacía");

    // El libro de la pestaña de la laptop sin cuenta de sala
    const libro = [{ uuid: "srpend00001", tipo: "comanda", at: "2026-12-31T01:00:00.000Z", label: "Tokio 3", n: 1, emp: 1 },
      { uuid: "srpend00002", tipo: "pago", at: "2026-12-31T01:05:00.000Z", label: "Tokio 4", total: 18, n: 1, emp: 2 }, { uuid: "x", tipo: "otro" }];
    ok((await call("/api/sinred/libro", { method: "POST", headers: { "x-sinred": "otra", "Content-Type": "application/json" }, body: JSON.stringify({ device: "Tablet Edo", items: libro }) })).status === 403,
      "sin la llave no se le deja nada a la laptop");
    const g1 = await call("/api/sinred/libro", { method: "POST", body: JSON.stringify({ device: "Tablet Edo", items: libro }) });
    ok(g1.body.ok && g1.body.guardados === 2 && g1.body.entregados.length === 0, "la laptop guarda el libro de la pestaña (lo que no es válido no)");
    const g2 = await call("/api/sinred/libro", { method: "POST", body: JSON.stringify({ device: "Tablet Edo", items: libro }) });
    ok(g2.body.guardados === 0, "si llega dos veces, no se guarda dos veces");
    await P.tick(); await espera(400);
    const rep = de("pos_offline_report_puente");
    ok(rep.length === 1 && rep[0].a.p_device === "Tablet Edo" && rep[0].a.p_items.length === 2 && rep[0].a.p_items[1].total === 18,
      "y lo entrega a la base con el nombre de la tablet que lo hizo");
    const g3 = await call("/api/sinred/libro", { method: "POST", body: JSON.stringify({ device: "Tablet Edo", items: libro.slice(0, 2) }) });
    ok(g3.body.entregados.length === 2, "la laptop le dice a la pestaña que ya se entregó (así lo borra de la tablet)");
    await P.tick(); await espera(400);
    ok(de("pos_offline_report").length === 0 && de("pos_offline_report_puente").length === 1, "lo entregado no se vuelve a entregar (y nunca como si fuera una tablet)");

    // La base RECHAZA un cobro (4xx: «La caja está cerrada…»): no sube solo nunca. Se cuenta enseguida marcado «trabado», con lo
    // que dijo la base (para que la tablet diga que hay que revisarlo y no frene a los clientes que se sientan después)
    const caja = "La caja está cerrada: el cobro hecho sin internet se sube cuando la abran";
    base.rechaza.set("srpend00006", caja);
    ok((await call("/api/sinred/cobrar", { method: "POST", body: JSON.stringify(Object.assign({}, pago, { uuid: "srpend00006", order: { id: 57, label: "Tokio 5" } })) })).body.ok,
      "recibe otro cobro sin internet");
    await espera(300); await P.tick(); await P.srSync(); await espera(200);
    const lt = ultimo("pos_offline_pendientes").p_items, t6 = lt.find((x) => x.uuid === "srpend00006");
    ok(t6 && t6.trabada === true && t6.error === caja && t6.order.id === 57 && t6.order.label === "Tokio 5",
      "lo que la base rechazó se cuenta enseguida como trabado, con lo que dijo la base (sin «pos_offline_pay: 400 {…}»)");
    const pd = (await call("/api/sinred/pedidos")).body.pedidos.find((x) => x.uuid === "srpend00006");
    ok(pd && pd.trabada === true && pd.error === caja, "y las tablets que le preguntan a la laptop también lo ven trabado");
    base.rechaza.delete("srpend00006");   // alguien abrió la caja: ahora la base lo acepta
    await P.tick(); await P.srSync(); await espera(200);
    ok(!ultimo("pos_offline_pendientes").p_items.some((x) => x.uuid === "srpend00006") && !(await call("/api/sinred/pedidos")).body.pedidos.length,
      "cuando la base lo acepta, sube y deja de contarse");

    // Base vieja, sin la función: no pregunta en cada vuelta
    base.sin.add("pos_offline_pendientes");
    const n0 = de("pos_offline_pendientes").length;
    ok((await call("/api/sinred/enviar", { method: "POST", body: JSON.stringify(Object.assign({}, comanda, { uuid: "srpend00009" })) })).body.ok, "con la base vieja sigue recibiendo comandas");
    await espera(300); await P.srReportar(true); await P.srReportar(true); await espera(100);
    ok(de("pos_offline_pendientes").length - n0 === 1, "si la base no tiene la función, no la vuelve a pedir enseguida");
    base.sin.add("pos_offline_report_puente");
    const n1 = de("pos_offline_report_puente").length, nuevo = [{ uuid: "srpend00010", tipo: "pago", label: "Edo 1", total: 7, n: 1 }];
    await call("/api/sinred/libro", { method: "POST", body: JSON.stringify({ device: "Tablet Edo", items: nuevo }) });
    await P.srLibroSubir(); await P.srLibroSubir();
    const g4 = await call("/api/sinred/libro", { method: "POST", body: JSON.stringify({ device: "Tablet Edo", items: nuevo }) });
    ok(de("pos_offline_report_puente").length - n1 === 1 && g4.body.entregados.length === 0,
      "el libro tampoco se pide enseguida otra vez a una base vieja, y queda guardado (la tablet no lo borra)");
  } catch (e) { fallos++; console.log("FALLÓ: " + (e && e.stack || e)); }
  srv.close(); srvBase.close(); printer.close();
  fs.rmSync(dir, { recursive: true, force: true });
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE LO PENDIENTE DEL PUENTE PASARON");
  process.exit(0);
})();
