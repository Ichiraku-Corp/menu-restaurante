// Puente de la laptop sin internet: recibe pedidos de las tablets, los guarda, imprime la comanda y no repite.
// Uso: node pruebas-navegador/puente-sinred.js   (no necesita internet ni impresora: se simula una)
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), net = require("net"), http = require("http");
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }

(async () => {
  // Impresora simulada (puerto 9100 de otra máquina)
  const impreso = [];
  const printer = net.createServer((s) => { const ch = []; s.on("data", (d) => ch.push(d)); s.on("end", () => impreso.push(Buffer.concat(ch).toString("latin1"))); });
  await new Promise((r) => printer.listen(0, "127.0.0.1", r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "puente-prueba-"));
  fs.copyFileSync(path.join(__dirname, "..", "puente", "puente.js"), path.join(dir, "puente.js"));
  fs.copyFileSync(path.join(__dirname, "..", "puente", "logo.pbm"), path.join(dir, "logo.pbm"));
  fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify({ supabase_url: "http://127.0.0.1:9", anon_key: "x", email: "x", password: "x",
    printers: { cocina: { ip: "127.0.0.1", port: printer.address().port }, caja: { ip: "127.0.0.1", port: printer.address().port } } }));
  fs.writeFileSync(path.join(dir, "llave-red-local.txt"), "llave-prueba");
  process.env.PUENTE_CONFIG = path.join(dir, "config.json");
  const P = require(path.join(dir, "puente.js"));
  const srv = http.createServer((req, res) => P.srApi(req, res, req.url));
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + srv.address().port;
  const call = (p, o = {}) => fetch(base + p, Object.assign({ headers: { "x-sinred": "llave-prueba", "Content-Type": "application/json" } }, o)).then(async (r) => ({ status: r.status, body: await r.json() }));
  const entry = { uuid: "srprueba0001", device: "Tablet Feria", emp: 1, emp_name: "Nami", pin: "1111", added: false,
    order: { tmp: "sr-123456", kind: "mesa", table_id: 7, label: "Feria 4" }, items: [{ dish_id: 4, name: "Gyozas", qty: 2, notes: "sin salsa", unit_price: 5 }] };

  try {
    ok((await call("/api/sinred/hola", { headers: {} })).body.ok, "la tablet ve que la laptop está (sin llave)");
    ok((await call("/api/sinred/estado", { headers: { "x-sinred": "otra" } })).status === 403, "sin la llave correcta no se aceptan pedidos");
    ok((await call("/api/sinred/enviar", { method: "POST", body: JSON.stringify(Object.assign({}, entry, { items: [] })) })).status === 400, "rechaza un envío sin platos");
    const r1 = await call("/api/sinred/enviar", { method: "POST", body: JSON.stringify(entry) });
    ok(r1.status === 200 && r1.body.impreso, "recibe el pedido y lo imprime");
    await new Promise((r) => setTimeout(r, 300));
    const coc = impreso.find((t) => t.includes("SIN INTERNET")) || "";
    ok(/Feria 4/.test(coc) && /2 Gyozas/.test(coc) && />> sin salsa/.test(coc), "la comanda de cocina lleva mesa, plato y nota, marcada SIN INTERNET");
    ok(impreso.some((t) => /ORDEN SIN INTERNET/.test(t)), "también sale la copia de caja");
    // Para llevar y delivery terminan con «PARA LLEVAR» en grande, como las del sistema (Edgar, 9/12); la mesa no
    const at = new Date().toISOString();
    const cl = P.srComandas(Object.assign({}, entry, { at, order: Object.assign({}, entry.order, { kind: "llevar", table_id: null, label: "Para llevar: Ana" }) }));
    const cd = P.srComandas(Object.assign({}, entry, { at, order: Object.assign({}, entry.order, { kind: "delivery", table_id: null, label: "Yummy: Kai" }) }));
    ok(/\n=\n~\^PARA LLEVAR$/.test(cl.cocina) && /~\^PARA LLEVAR$/.test(cd.cocina) && !/PARA LLEVAR/.test(cl.caja),
      "sin internet, la comanda de cocina de un para llevar o delivery también termina con PARA LLEVAR (la copia de caja no)");
    ok(!/PARA LLEVAR/.test(P.srComandas(Object.assign({}, entry, { at })).cocina), "la de una mesa no");
    const r2 = await call("/api/sinred/enviar", { method: "POST", body: JSON.stringify(entry) });
    ok(r2.body.repetido && impreso.length === 2, "si la tablet reintenta el mismo envío, no se imprime dos veces");
    const saved = fs.readFileSync(path.join(dir, "sin-internet.jsonl"), "utf8").trim().split("\n");
    ok(saved.length === 1 && JSON.parse(saved[0]).items[0].notes === "sin salsa", "queda guardado en la laptop para subirlo después");
    const list = await call("/api/sinred/pedidos");
    ok(list.body.pedidos.length === 1 && !("pin" in list.body.pedidos[0]), "lista lo pendiente por subir sin mostrar el PIN");
    ok(P.srPending().length === 1, "queda pendiente hasta que vuelva el internet");
    // Parte 2: cobro sin internet
    const pago = { uuid: "srpago000001", device: "Caja", emp: 2, emp_name: "Cajera", pin: "2222", order: { tmp: "sr-123456", label: "Feria 4" },
      lines: [{ method: "efectivo_usd", amount: 20 }], change_currency: "REF", change: { currency: "REF", amount: 9, text: "$ 9,00" }, total: 11, service: 1, rate: 100,
      items: [{ name: "Gyozas", qty: 2, unit_price: 5 }] };
    ok((await call("/api/sinred/cobrar", { method: "POST", body: JSON.stringify(Object.assign({}, pago, { lines: [] })) })).status === 400, "rechaza un cobro sin pagos");
    ok((await call("/api/sinred/cobrar", { method: "POST", body: JSON.stringify(Object.assign({}, pago, { lines: [{ method: "cuenta", amount: 5 }] })) })).status === 400, "sin internet no se carga a cuenta de empleado");
    const c1 = await call("/api/sinred/cobrar", { method: "POST", body: JSON.stringify(pago) });
    ok(c1.status === 200 && c1.body.impreso, "recibe el cobro y lo imprime");
    await new Promise((r) => setTimeout(r, 300));
    const rec = impreso.find((x) => x.includes("RECIBO SIN INTERNET")) || "";
    ok(/Feria 4/.test(rec) && /2 Gyozas\s+10\.00/.test(rec) && /TOTAL Ref 11\.00/.test(rec) && /Efectivo \$\s+Ref 20\.00/.test(rec) && /Vuelto\s+Ref 9\.00/.test(rec) && /Bs 1,100\.00/.test(rec),
      "el recibo lleva mesa, platos, total (y en Bs), cómo pagó y el vuelto");
    ok(rec.indexOf("\x1d\x76\x30") >= 0 && rec.indexOf("\x1d\x76\x30") < rec.indexOf("RECIBO SIN INTERNET"), "el recibo sin internet también lleva el shiba arriba");
    const com = impreso.find((x) => x.includes("Gyozas") && !x.includes("RECIBO")) || "";
    ok(com && com.indexOf("\x1d\x76\x30") < 0, "la comanda de cocina sale sin el shiba");
    const py = Object.assign({}, pago, { lines: [{ method: "yummy", amount: 11 }], change_currency: "", change: null, at: new Date().toISOString() });
    ok(P.srValidPago(py) === "" && /Yummy\s+Ref 11\.00/.test(P.srRecibo(py)), "un pedido de Yummy también se cobra sin internet (el recibo dice Yummy)");
    const rx = (c) => P.srRecibo(Object.assign({}, pago, { at: new Date().toISOString(), change_currency: c.currency, change: c }));
    ok(/Vuelto\s+\$ 9\.00 \+ Bs 50\.00/.test(rx({ currency: "MIX", amount: 9.5, usd: 9, bs: 50 })) && /Vuelto\s+Bs 950\.00 p\. movil/.test(rx({ currency: "MOVIL", amount: 950 })) &&
       /Propina \(vuelto\)\s+Ref 9\.00/.test(rx({ currency: "PROPINA", amount: 9 })), "el vuelto sale como en el ticket del sistema (mixto, pago móvil, propina)");
    const c2 = await call("/api/sinred/cobrar", { method: "POST", body: JSON.stringify(Object.assign({}, pago, { uuid: "srpago000002" })) });
    ok(c2.status === 409, "la misma cuenta no se cobra dos veces sin internet");
    ok((await call("/api/sinred/cobrar", { method: "POST", body: JSON.stringify(pago) })).body.repetido, "si la caja reintenta el mismo cobro, no se repite");
    const l2 = (await call("/api/sinred/pedidos")).body.pedidos;
    ok(l2.length === 2 && l2[1].type === "pago" && l2[1].lines[0].amount === 20 && !("pin" in l2[1]), "las tablets ven el cobro (para dar la mesa por cobrada), sin el PIN");
    const lines = fs.readFileSync(path.join(dir, "sin-internet.jsonl"), "utf8").trim().split("\n").map((x) => JSON.parse(x));
    ok(lines.length === 2 && lines[0].type === undefined && lines[1].type === "pago", "se guarda en orden: primero los platos, después el cobro (así se suben)");
    // La dirección por donde la laptop sale a internet (la red de las tablets) va primero en la lista que se informa (30/12)
    const osm = require("os"), orig = osm.networkInterfaces;
    osm.networkInterfaces = () => ({ cable: [{ family: "IPv4", internal: false, address: "192.168.1.6" }], wifi: [{ family: "IPv4", internal: false, address: "10.2.82.188" }],
      lo: [{ family: "IPv4", internal: true, address: "127.0.0.1" }] });
    P.ipSalidaPrueba("10.2.82.188");
    ok(JSON.stringify(P.localIps()) === '["10.2.82.188","192.168.1.6"]', "la laptop informa primero la dirección por donde sale a internet (la de las tablets)");
    P.ipSalidaPrueba("");
    ok(JSON.stringify(P.localIps()) === '["192.168.1.6","10.2.82.188"]', "si no se sabe por dónde sale, la lista queda como estaba");
    osm.networkInterfaces = orig;
  } catch (e) { fallos++; console.log("FALLÓ: " + e.message); }
  srv.close(); printer.close();
  fs.rmSync(dir, { recursive: true, force: true });
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DEL PUENTE SIN INTERNET PASARON");
  process.exit(0);
})();
