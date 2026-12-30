// Puente: copia buena de config.json (30/12). Si al editar config.json queda un error de escritura, el puente sigue con lo
// que tenía y, al reiniciarse, arranca con la última copia buena en vez de caerse una y otra vez sin imprimir.
// Del error solo dice la línea, nunca el texto (config.json tiene claves).
// Uso: node pruebas-navegador/puente-config.js   (no necesita internet ni impresora)
"use strict";
const fs = require("fs"), os = require("os"), path = require("path");
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }

const BASE = { supabase_url: "http://127.0.0.1:9", anon_key: "x", email: "x", password: "x",
  printers: { cocina: { ip: "127.0.0.1", port: 9101 }, caja: { ip: "127.0.0.1", port: 9102 } } };
const conCamaras = (claves) => JSON.stringify(Object.assign({}, BASE, { camaras: { marca: "imou", claves } }), null, 2);

function carpeta() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "puente-config-"));
  fs.copyFileSync(path.join(__dirname, "..", "puente", "puente.js"), path.join(dir, "puente.js"));
  fs.copyFileSync(path.join(__dirname, "..", "puente", "logo.pbm"), path.join(dir, "logo.pbm"));
  return dir;
}
function cargar(dir) { process.env.PUENTE_CONFIG = path.join(dir, "config.json"); return require(path.join(dir, "puente.js")); }
// Escribe el archivo con otra hora de modificación, para que el puente note el cambio aunque pase en el mismo milisegundo
let paso = 0;
function editar(f, texto) { fs.writeFileSync(f, texto); const t = new Date(Date.now() + 60000 * ++paso); fs.utimesSync(f, t, t); }

try {
  // 1) Arranque normal: guarda la copia buena
  const a = carpeta(), fa = path.join(a, "config.json"), ba = path.join(a, "config.bueno.json");
  const bueno = conCamaras({ Edo: "CODIGO-SECRETO-1" });
  fs.writeFileSync(fa, bueno);
  const A = cargar(a);
  ok(A.cfgEstado() === "", "con config.json bien escrito no hay aviso");
  ok(fs.existsSync(ba) && fs.readFileSync(ba, "utf8") === bueno, "guarda la copia buena (config.bueno.json)");

  // 2) Se edita con un error (falta una coma): sigue con lo anterior, avisa la línea y no copia nada del texto
  const roto = bueno.replace('"marca": "imou",', '"marca": "imou"');
  editar(fa, roto);
  A.reloadConfig();
  const linea = roto.slice(0, roto.indexOf('"claves"')).split("\n").length;
  ok(new RegExp("error de escritura \\(línea " + linea + ", columna \\d+\\)").test(A.cfgEstado()), "avisa el error con su línea (la " + linea + "): «" + A.cfgEstado() + "»");
  ok(!/CODIGO|imou|marca|claves/.test(A.cfgEstado()), "el aviso no copia nada del archivo (puede tener claves)");
  ok(fs.readFileSync(ba, "utf8") === bueno, "la copia buena no se pisa con la versión rota");
  ok(A.printerFor("cocina") && A.printerFor("cocina").port === 9101, "el puente sigue con las impresoras de antes");

  // 3) La laptop se reinicia con el archivo roto: arranca con la copia buena en vez de caerse
  const b = carpeta(), fb = path.join(b, "config.json");
  fs.writeFileSync(fb, roto); fs.writeFileSync(path.join(b, "config.bueno.json"), bueno);
  let B = null, err = null;
  try { B = cargar(b); } catch (e) { err = e; }
  ok(!err && B, "con config.json roto y la copia buena al lado, el puente arranca" + (err ? " (falló: " + err.message + ")" : ""));
  if (B) {
    ok(/error de escritura \(línea \d+/.test(B.cfgEstado()), "y avisa que usa la copia buena por un error en config.json");
    ok(B.printerFor("cocina") && B.printerFor("cocina").port === 9101, "con las impresoras de la copia buena");
    ok(fs.readFileSync(path.join(b, "config.bueno.json"), "utf8") === bueno, "la copia buena sigue intacta");
  }

  // 4) Sin copia buena no hay de dónde sacar los datos: se detiene como antes, sin mostrar el texto del archivo
  const c = carpeta();
  fs.writeFileSync(path.join(c, "config.json"), roto);
  let errC = null;
  try { cargar(c); } catch (e) { errC = e; }
  ok(errC && /error de escritura/.test(errC.message) && !/CODIGO|imou/.test(errC.message), "sin copia buena se detiene y el error no muestra el texto del archivo");

  // 5) El Bloc de notas a veces guarda con una marca invisible al principio (BOM): igual se lee
  const d = carpeta();
  fs.writeFileSync(path.join(d, "config.json"), "\uFEFF" + bueno);
  let D = null, errD = null;
  try { D = cargar(d); } catch (e) { errD = e; }
  ok(!errD && D && D.cfgEstado() === "", "un config.json guardado con BOM se lee bien");
  ok(fs.readFileSync(path.join(d, "config.bueno.json"), "utf8") === bueno, "y su copia buena queda sin la marca");

  // 6) Se corrige el archivo: se vuelve a leer solo, se quita el aviso y se renueva la copia buena
  const corregido = conCamaras({ Edo: "CODIGO-SECRETO-1", Tokio: "CODIGO-SECRETO-2" });
  editar(fa, corregido);
  A.reloadConfig();
  ok(A.cfgEstado() === "", "al corregirlo se quita el aviso");
  ok(fs.readFileSync(ba, "utf8") === corregido, "y la copia buena pasa a ser la corregida");

  // 7) Si alguien borra config.json con el puente andando, sigue con lo que tenía y lo avisa
  fs.unlinkSync(fa);
  A.reloadConfig();
  ok(A.cfgEstado() === "no se encontró config.json", "sin config.json sigue andando y lo avisa");
  ok(A.printerFor("cocina") && A.printerFor("cocina").port === 9101, "con las mismas impresoras");
} catch (e) {
  fallos++; console.log("FALLÓ: la prueba se cayó: " + (e && e.stack || e));
}
console.log(fallos ? `\n${fallos} prueba(s) fallaron` : "\nTodo bien");
process.exit(fallos ? 1 : 0);
