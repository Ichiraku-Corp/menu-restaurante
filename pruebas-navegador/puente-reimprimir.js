// Comandas sin internet que la impresora no tomó (30/12): antes se probaba una sola vez, solo la tablet que la mandó veía el
// aviso y los platos se subían como ya enviados a cocina, aunque cocina nunca recibió el papel. Ahora la laptop las guarda
// en sin-internet-reimprimir.jsonl y las vuelve a mandar sola, cada vez más espaciadas, en orden y una sola vez; las tablets
// ven cuántas faltan en /api/sinred/estado. Las de cocina se intentan hasta 3 h y salen con «ATRASADA»; lo demás (copia de
// caja, recibo) se deja tras 20 intentos.
// Uso: node pruebas-navegador/puente-reimprimir.js   (las impresoras se simulan; no usa internet)
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), net = require("net"), http = require("http");
let fallos = 0;
function ok(c, m) { process.stdout.write((c ? "ok: " : "FALLÓ: ") + m + "\n"); if (!c) fallos++; }
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// Impresora simulada: «bien» junta lo que recibe; «mal» corta cada conexión (como sin papel o apagándose)
async function impresora() {
  const st = { modo: "bien", recibido: [], intentos: 0 };
  st.srv = net.createServer((s) => {
    st.intentos++;
    if (st.modo === "mal") return s.resetAndDestroy();
    const ch = []; s.on("data", (d) => ch.push(d)); s.on("end", () => st.recibido.push(Buffer.concat(ch).toString("latin1"))); s.on("error", () => {});
  });
  await new Promise((r) => st.srv.listen(0, "127.0.0.1", r));
  st.puerto = st.srv.address().port;
  return st;
}

(async () => {
  const cocina = await impresora(), caja = await impresora();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "puente-reimprimir-"));
  const P0 = path.join(dir, "puente.js");
  fs.copyFileSync(path.join(__dirname, "..", "puente", "puente.js"), P0);
  fs.copyFileSync(path.join(__dirname, "..", "puente", "logo.pbm"), path.join(dir, "logo.pbm"));
  fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify({ supabase_url: "http://127.0.0.1:9", anon_key: "x", email: "x", password: "x",
    printers: { cocina: { ip: "127.0.0.1", port: cocina.puerto }, caja: { ip: "127.0.0.1", port: caja.puerto } } }));
  fs.writeFileSync(path.join(dir, "llave-red-local.txt"), "llave-prueba");
  process.env.PUENTE_CONFIG = path.join(dir, "config.json");
  process.env.PUENTE_SIN_SENTRY = "1";
  const t0 = Date.now(), ahora = Date.now; let dt = 0; Date.now = () => t0 + dt;
  let P = require(P0);
  const srv = http.createServer((req, res) => P.srApi(req, res, req.url));
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const call = (p, body) => fetch("http://127.0.0.1:" + srv.address().port + p, { method: body ? "POST" : "GET", headers: { "x-sinred": "llave-prueba", "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined }).then(async (r) => ({ status: r.status, body: await r.json() }));
  const pedido = (uuid, mesa, plato) => ({ uuid, device: "Tablet Feria", emp: 1, emp_name: "Nami", pin: "1111", added: false,
    order: { tmp: "sr-" + uuid.slice(-6), kind: "mesa", table_id: 7, label: mesa }, items: [{ dish_id: 4, name: plato, qty: 2, notes: "", unit_price: 5 }] });
  const cola = () => { try { return fs.readFileSync(path.join(dir, "sin-internet-reimprimir.jsonl"), "utf8").trim().split("\n").filter(Boolean); } catch (e) { return []; } };
  const estado = async () => (await call("/api/sinred/estado")).body;
  const de = (imp, texto) => imp.recibido.filter((t) => t.includes(texto));

  try {
    // 1) Cocina sin papel: el pedido se guarda, la copia de caja sale y la comanda de cocina queda para reimprimir
    cocina.modo = "mal";
    const r1 = await call("/api/sinred/enviar", pedido("srreimp00001", "Feria 4", "Gyozas"));
    ok(r1.status === 200 && r1.body.ok && r1.body.impreso === false && /se reimprime sola/.test(r1.body.error),
      "la tablet sabe que la comanda no salió y que la laptop la reimprime sola (" + JSON.stringify(r1.body) + ")");
    ok(de(caja, "ORDEN SIN INTERNET").length === 1, "la copia de caja sí sale");
    ok(cola().length === 1 && JSON.parse(cola()[0]).printer === "cocina", "la comanda de cocina queda guardada en sin-internet-reimprimir.jsonl");
    const e1 = await estado();
    ok(e1.ok && e1.reimprimir && e1.reimprimir.pendientes === 1 && e1.reimprimir.fallidas === 0, "/api/sinred/estado dice que falta 1 por imprimir (" + JSON.stringify(e1.reimprimir) + ")");
    ok(P.srPending().length === 1, "el pedido sigue pendiente de subir, como siempre");

    // 2) Se reintenta cada vez más espaciado: a los 5 s, luego a los 10, 20 y hasta cada 30 s (no en cada vuelta)
    const i0 = cocina.intentos;
    await P.srReimprimir();
    ok(cocina.intentos === i0, "no reintenta enseguida");
    dt += 5100; await P.srReimprimir();
    ok(cocina.intentos === i0 + 1, "a los 5 s lo vuelve a intentar");
    dt += 5100; await P.srReimprimir();
    ok(cocina.intentos === i0 + 1, "el siguiente intento espera más (10 s)");
    dt += 5100; await P.srReimprimir();
    ok(cocina.intentos === i0 + 2, "y a los 10 s lo intenta otra vez");
    for (let i = 0; i < 40; i++) { dt += 1000; await P.srReimprimir(); }
    ok(cocina.intentos <= i0 + 4, `en 40 s más lo intenta pocas veces (${cocina.intentos - i0 - 2}), no cada vuelta`);

    // 3) Otra comanda mientras sigue sin papel: espera detrás de la primera
    dt += 60e3;
    const r2 = await call("/api/sinred/enviar", pedido("srreimp00002", "Tokio 2", "Ramen"));
    ok(r2.body.impreso === false && cola().length === 2, "la segunda comanda también queda guardada");
    ok((await estado()).reimprimir.pendientes === 2, "y el estado dice 2 por imprimir");

    // 4) Pusieron papel: salen las dos, en orden, una sola vez, y la que lleva rato dice «ATRASADA»
    cocina.modo = "bien"; dt += 30e3;
    await P.srReimprimir(); await espera(100);
    const f4 = de(cocina, "Feria 4"), t2 = de(cocina, "Tokio 2");
    ok(f4.length === 1 && t2.length === 1 && cocina.recibido.indexOf(f4[0]) < cocina.recibido.indexOf(t2[0]), "al volver la impresora salen las dos comandas, en el orden en que se pidieron");
    ok(/ATRASADA: enviada hace\s+2\s+min/.test(f4[0]) && /Gyozas/.test(f4[0]) && /SIN INTERNET/.test(f4[0]),
      "la que lleva más de 2 minutos sale con «ATRASADA: enviada hace 2 min» (cocina sabe que no es un pedido nuevo)");
    ok(!/ATRASADA/.test(t2[0]), "la reciente sale normal");
    ok((await estado()).reimprimir.pendientes === 0, "el estado ya no tiene nada por imprimir");
    dt += 60e3; await P.srReimprimir(); await espera(50);
    ok(de(cocina, "Feria 4").length === 1 && de(cocina, "Tokio 2").length === 1, "no se vuelven a imprimir en las vueltas siguientes");
    ok(/Reimpresa .*Feria 4/.test(fs.readFileSync(path.join(dir, "puente.log"), "utf8")), "puente.log dice que se reimprimió");

    // 5) La laptop se reinicia: lo ya reimpreso no sale otra vez, y lo pendiente sigue pendiente
    cocina.modo = "mal";
    await call("/api/sinred/enviar", pedido("srreimp00003", "Edo 1", "Takoyaki"));
    delete require.cache[require.resolve(P0)]; P = require(P0);
    ok((await estado()).reimprimir.pendientes === 1, "tras reiniciar, lo que faltaba sigue por imprimir");
    cocina.modo = "bien"; dt += 10e3;
    await P.srReimprimir(); await espera(100);
    ok(de(cocina, "Edo 1").length === 1 && de(cocina, "Feria 4").length === 1 && de(cocina, "Tokio 2").length === 1,
      "y sale; lo que ya se había reimpreso no se repite");

    // 6) El recibo de un cobro sin internet también se reimprime (sin «ATRASADA»)
    caja.modo = "mal";
    const pago = { uuid: "srreimppago1", device: "Caja", emp: 2, emp_name: "Cajera", pin: "2222", order: { tmp: "sr-ago1", label: "Feria 4" },
      lines: [{ method: "efectivo_usd", amount: 11 }], change_currency: "REF", change: null, total: 11, service: 1, rate: 100, items: [{ name: "Gyozas", qty: 2, unit_price: 5 }] };
    const c1 = await call("/api/sinred/cobrar", pago);
    ok(c1.body.ok && c1.body.impreso === false && /se reimprime solo/.test(c1.body.error), "un recibo que no salió también queda para reimprimir");
    caja.modo = "bien"; dt += 10e3;
    await P.srReimprimir(); await espera(100);
    const rec = de(caja, "RECIBO SIN INTERNET");
    ok(rec.length === 1 && !/ATRASADA/.test(rec[0]), "y sale cuando vuelve la impresora de caja");

    // 7) Lo que no es de cocina se deja tras 20 intentos (un recibo de hace media hora ya no sirve); las tablets lo ven
    caja.modo = "mal";
    await call("/api/sinred/cobrar", Object.assign({}, pago, { uuid: "srreimppago2", order: { tmp: "sr-ago2", label: "Tokio 2" } }));
    for (let i = 0; i < 60; i++) { dt += 31e3; await P.srReimprimir(); }
    const e7 = await estado();
    ok(e7.reimprimir.pendientes === 0 && e7.reimprimir.fallidas === 1, "un recibo que no sale tras 20 intentos se deja, y el estado lo cuenta (" + JSON.stringify(e7.reimprimir) + ")");
    ok(caja.intentos < 30, "sin seguir intentando para siempre");
    ok(/No se pudo reimprimir .*Tokio 2/.test(fs.readFileSync(path.join(dir, "puente.log"), "utf8")), "y queda en puente.log");

    // 8) Una comanda de cocina se sigue intentando hasta 3 h (no se deja tras 20 intentos); pasadas las 3 h se deja: si la
    //    impresora estuvo rota toda la noche, al abrir no salen las comandas de anoche (a esa hora ya se atendieron a mano)
    cocina.modo = "mal"; caja.modo = "bien";
    await call("/api/sinred/enviar", pedido("srreimp00004", "Feria 9", "Mochi"));
    for (let i = 0; i < 40; i++) { dt += 31e3; await P.srReimprimir(); }
    ok((await estado()).reimprimir.pendientes === 1, "una comanda de cocina no se deja tras 20 intentos");
    dt += 3 * 3600e3 - 40 * 31e3 - 60e3; await P.srReimprimir();
    ok((await estado()).reimprimir.pendientes === 1, "a las 2 h 59 min todavía se intenta");
    dt += 2 * 60e3; await P.srReimprimir(); dt += 60e3; await P.srReimprimir();
    const e8 = await estado();
    ok(e8.reimprimir.pendientes === 0 && e8.reimprimir.fallidas === 2, "pasadas las 3 h se deja; el estado la cuenta con el recibo del paso 7 (" + JSON.stringify(e8.reimprimir) + ")");
    ok(fs.readFileSync(path.join(dir, "puente.log"), "utf8").split("\n").filter((l) => /No se pudo reimprimir la comanda sin internet de Feria 9 \(Cocina\)/.test(l)).length === 1,
      "y queda en puente.log una sola vez");
    dt += 86400e3;
    ok((await estado()).reimprimir.fallidas === 0, "lo dejado hace más de 24 h ya no se cuenta");
    ok(P.srPending().length === 6 && P.srPending().filter((x) => x.type === "pago").length === 2, "los 4 pedidos y los 2 cobros siguen pendientes de subir, igual que siempre");

    // 9) Una línea dañada en el archivo (la laptop se apagó escribiendo) no traba lo demás ni se cuenta
    fs.appendFileSync(path.join(dir, "sin-internet-reimprimir.jsonl"), '{"key":"srroto000001:cocina","printer":"cocina"\n{"key":"srroto000002:cocina","printer":"cocina","que":"comanda"}\n');
    cocina.modo = "mal";
    await call("/api/sinred/enviar", pedido("srreimp00005", "Edo 5", "Gyozas"));
    cocina.modo = "bien"; dt += 10e3;
    let lanzo = null; try { await P.srReimprimir(); } catch (e) { lanzo = e; } await espera(100);
    ok(!lanzo && de(cocina, "Edo 5").length === 1 && !cocina.recibido.some((t) => t.includes("undefined")) && (await estado()).reimprimir.pendientes === 0,
      "una línea dañada no traba la reimpresión, no se imprime ni se cuenta como pendiente");
  } catch (e) {
    fallos++; console.log("FALLÓ: la prueba se cayó: " + (e && e.stack || e));
  } finally {
    Date.now = ahora;
    srv.close(); cocina.srv.close(); caja.srv.close();
  }
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log("LAS COMANDAS SIN INTERNET QUE NO SALIERON SE REIMPRIMEN SOLAS");
  process.exit(0);
})();
