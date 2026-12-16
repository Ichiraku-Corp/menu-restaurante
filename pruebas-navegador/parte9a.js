// Parte 9 del plan, tanda A (Edgar, 13/12): los 15 potenciadores nuevos en la tablet, con el Supabase falso y las funciones
// falsas de recorrido-shibu.js y de drops.js, en la Fire acostada (962×601):
//  a1 los 15 dibujos nuevos (obj-45 a obj-59, 32 × 32) cargan y la expendedora los usa (los de las tandas B y C llegan al 84)
//  a2 la expendedora: el potenciador de botín del día sale con su rareza arriba a la derecha de su casilla, sin tapar el
//     código ni el precio, y en su tarjeta al tocarlo; los que no son de botín no tienen rareza
//  a3 el potenciador que salió en un pack queda guardado en la mochila (Edgar, 13/12) y su detalle dice su rareza y lo que hace
//  a4 el pack que trae un potenciador (1 de cada 10): al final, debajo de las cartas, el potenciador con su dibujo, su rareza
//     y dónde quedó
//  a5 el botín de la mesa: cada potenciador dice lo suyo: «+2 % · Par», «+12 puntos · Full house», «×1,25 · Familia» y
//     «Botín seguro · El rey de los juegos»
//  y sin errores de JavaScript.
// Uso: node pruebas-navegador/parte9a.js   (CAPTURA=carpeta guarda las capturas, al doble de resolución)
"use strict";
const fs = require("fs"), path = require("path"), http = require("http"), { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const CAP = process.env.CAPTURA ? path.resolve(process.env.CAPTURA) : ""; if (CAP) fs.mkdirSync(CAP, { recursive: true });
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml",
            ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".jpg": "image/jpeg" };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const FALSO_MIS = (fs.readFileSync(path.join(__dirname, "recorrido-shibu.js"), "utf8").match(/const FALSO_MIS=`([\s\S]*?)`;\n/) || [])[1];
const FALSO_DRP = (fs.readFileSync(path.join(__dirname, "drops.js"), "utf8").match(/const EXTRA = `([\s\S]*?)`;\n/) || [])[1];
if (!FALSO_MIS || !FALSO_DRP) { console.log("FALLÓ: no encontré las funciones falsas de recorrido-shibu.js o de drops.js"); process.exit(1); }
const FALSO = fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8");
const menu = fs.readFileSync(path.join(ROOT, "data/menu.json"), "utf8");
// Lo de la tanda A encima de las funciones falsas de drops.js: El sol (raro) es el de botín de la máquina, El rey de los juegos
// (legendario) salió en un pack y está guardado, el pack trae La luna (rara) y el botín de la mesa trae los efectos nuevos
const EXTRA9 = `(function () { var R = window.__R, P = window.__P9 = { lista: 'tres' };
  var est = R.mis_estado;
  R.mis_estado = function (a) { var e = est(a), c = (e.comodines || {}).catalogo;
    if (c) e.comodines.catalogo = c.map(function (k) { return k.id !== 41 ? k : { id: 56, nombre: 'El sol', texto: '+9 a las mesas que se cobran de 11:30 a. m. a 5 p. m.',
      icono: '☀️', efecto: 'bt_sol', nivel: 0, puntos: 15, dias: 3, rareza: 'raro', bloqueo: null, elige: null }; });
    return e; };
  var de = R.drp_estado;
  R.drp_estado = function (a) { var e = de(a);
    e.bolso.objetos = e.bolso.objetos.map(function (o) { return Object.assign({ rareza: 'comun' }, o); }).concat([{ id: 903, comodin: 53, nombre: 'El rey de los juegos',
      icono: '👑', texto: 'Si tu mesa pide 2 Hokage o más, el botín es seguro (100 %)', efecto: 'bt_rey', rareza: 'leg', de_pack: true, dias: 27778, sin_fin: true,
      empieza: false, fuera: true, movible: true }]);
    return e; };
  var ab = R.drp_abrir;
  R.drp_abrir = function (a) { var r = ab(a);
    r.potenciador = { id: 904, comodin: 57, nombre: 'La luna', texto: '+10 a las mesas que se cobran de 5 p. m. a 10:30 p. m.', icono: '🌙', rareza: 'raro' };
    return r; };
  var li = R.drp_lista;
  R.drp_lista = function (a) { var l = li(a);
    if (P.lista === 'rey') {
      l.puntos = 11; l.extra = 0; l.chance = 100;
      l.detalle = [{ nombre: 'Hokage', n: 2, puntos: 10 }, { nombre: 'Té verde', n: 1, puntos: 1 }];
      l.extras = [{ efecto: 'bt_rey', nombre: 'El rey de los juegos', seguro: true }]; l.objetos = ['El rey de los juegos'];
    } else {
      // 21 puntos de los platos + 12 del Full house = 33; +2 % del Par; ×1,25 de la Familia: (33 + 2) × 1,25 = 43,8 %
      l.puntos = 33; l.extra = 2; l.chance = 43.8;
      l.detalle = [{ nombre: 'Ramen de la casa', n: 3, puntos: 9 }, { nombre: 'Hokage', n: 1, puntos: 5 }, { nombre: 'Dangos', n: 2, puntos: 4 },
                   { nombre: 'Gyozas', n: 1, puntos: 2 }, { nombre: 'Té verde', n: 1, puntos: 1 }];
      l.extras = [{ efecto: 'bt_par', nombre: 'Par', pct: 2 }, { efecto: 'bt_full', nombre: 'Full house', puntos: 12 }, { efecto: 'bt_familia', nombre: 'Familia', mult: 1.25 }];
      l.objetos = ['Par', 'Full house', 'Familia'];
    }
    return l; };
})();`;
const PORT = 8971, URL = "http://localhost:" + PORT;

(async () => {
  await new Promise((r) => srv.listen(PORT, r)); const b = await chromium.launch();
  try {
    const ctx = await b.newContext({ viewport: { width: 962, height: 601 }, hasTouch: true, deviceScaleFactor: CAP ? 2 : 1 });
    const p = await ctx.newPage(); const err = []; p.on("pageerror", (e) => err.push(e.message)); p.on("dialog", (d) => d.accept());
    await p.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
      body: "window.__MENU=" + menu + ";" + FALSO + "\n" + FALSO_MIS + "\n" + FALSO_DRP + "\n" + EXTRA9 }));
    await p.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
    await p.goto(URL + "/pos.html"); await p.fill("#devEmail", "a@b.c"); await p.fill("#devPass", "x"); await p.click("#device button");
    for (const c of "1111") await p.click(`#pad [data-k="${c}"]`);
    await p.waitForSelector("#tablesView:not(.hidden)"); await p.waitForTimeout(300);
    if (await p.isVisible("#annDlg")) await p.keyboard.press("Escape");
    await p.waitForSelector("#shibuDlg[open]", { timeout: 6000 }).catch(() => {});
    if (await p.isVisible("#shibuDlg")) await p.evaluate(() => document.getElementById("shibuOk").click());
    await p.waitForTimeout(300);
    const letras = () => p.evaluate(() => document.fonts.ready.then(() => true));
    const foto = async (n) => { if (CAP) await p.screenshot({ path: path.join(CAP, n + ".png") }); };
    const perfil = async () => { await p.evaluate(() => document.getElementById("btnShibu").click()); await p.waitForSelector("#perfilDlg[open]"); await p.waitForTimeout(700); await letras(); };
    const seccion = async (t) => { await p.evaluate((t) => document.querySelector('#perfilLado [data-hub="' + t + '"]').click(), t); await p.waitForTimeout(700); await letras(); };

    // ------------------------------------------------------------ a1 Los 15 dibujos nuevos
    const px = await p.evaluate(async () => {
      const r = [];
      for (let id = 45; id <= 59; id++) {
        const src = vmObjPx(id), i = new Image(); i.src = src;
        await new Promise((ok) => { i.onload = i.onerror = ok; });
        r.push(src && i.naturalWidth === 32 && i.naturalHeight === 32 ? "ok" : id + ":" + src + ":" + i.naturalWidth);
      }
      return { mal: r.filter((x) => x !== "ok"), fuera: vmObjPx(85), uno: vmObjPx(1) };
    });
    ok(px.mal.length === 0 && px.fuera === "" && px.uno === "assets/objetos/obj-1.png",
      "a1: los 15 dibujos nuevos (obj-45 a obj-59) cargan en 32 × 32; el 85 todavía no tiene (" + px.mal.join(", ") + ")");

    // ------------------------------------------------------------ a2 La expendedora
    await perfil(); await seccion("tienda"); await p.waitForTimeout(500);
    const filaB = await p.evaluate(() => [...document.querySelectorAll("#vmSlots .vm-slot")].filter((s) => /^B/.test((s.querySelector(".vm-etiqueta b") || {}).textContent || "")).map((s) => {
      const chip = s.querySelector(":scope > .vm-r"), img = s.querySelector(".vm-obj img");
      return { cod: s.querySelector(".vm-etiqueta b").textContent, nom: s.querySelector(".vm-nombre").textContent, chip: chip ? chip.textContent + "|" + chip.className : "",
               img: img ? img.getAttribute("src") + ":" + img.naturalWidth : "", aria: s.getAttribute("aria-label"), cls: s.className };
    }));
    const sol = filaB.find((x) => x.nom === "El sol");
    ok(!!sol && sol.chip === "Raro|vm-r r-raro" && / r-raro\b/.test(sol.cls) && sol.img === "assets/objetos/obj-56.png:32" && /El sol, raro, /.test(sol.aria),
      "a2: el de botín del día (El sol) sale con su dibujo y «Raro» en su casilla (" + JSON.stringify(sol || filaB) + ")");
    ok(filaB.length === 3 && filaB.filter((x) => x !== sol).every((x) => !x.chip), "a2: los otros potenciadores de la fila no tienen rareza (" + filaB.map((x) => x.nom + ":" + (x.chip || "—")).join(", ") + ")");
    // La rareza no tapa el código ni el precio, y lo de arriba en su centro es la pegatina
    const tapa = await p.evaluate(() => {
      const s = [...document.querySelectorAll("#vmSlots .vm-slot")].find((x) => x.querySelector(":scope > .vm-r")); if (!s) return "sin casilla";
      s.scrollIntoView({ block: "center" });
      const cruza = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      const c = s.querySelector(":scope > .vm-r").getBoundingClientRect(), mal = [], sr = s.getBoundingClientRect();
      for (const sel of [".vm-etiqueta b", ".vm-etiqueta > span", ".vm-nombre"]) { const e = s.querySelector(sel); if (e && cruza(c, e.getBoundingClientRect())) mal.push(sel); }
      const t = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2);
      if (!t || !s.querySelector(":scope > .vm-r").contains(t)) mal.push("tapada");
      if (c.left < sr.left - 1 || c.right > sr.right + 1 || c.top < sr.top - 1) mal.push("fuera de la casilla");
      return mal.join(",");
    });
    ok(tapa === "", "a2: «Raro» va arriba a la derecha, dentro de la casilla, sin tapar el código, el precio ni el nombre (" + tapa + ")");
    await p.evaluate(() => [...document.querySelectorAll("#vmSlots .vm-slot")].find((x) => x.querySelector(":scope > .vm-r")).click()); await p.waitForTimeout(500);
    const info = await p.evaluate(() => { const i = document.getElementById("vmInfo"), c = i && i.querySelector(".vi-tit .vm-r");
      return { tit: i ? (i.querySelector(".vi-tit b") || {}).textContent : "", chip: c ? c.textContent + "|" + c.className : "", que: i ? (i.querySelector(".vi-que") || {}).textContent : "" }; });
    ok(info.tit === "El sol" && info.chip === "Raro|vm-r r-raro" && /11:30 a\. m\. a 5 p\. m\./.test(info.que),
      "a2: al tocarlo, su tarjeta dice «Raro» junto al código y el precio, y qué hace (" + JSON.stringify(info) + ")");
    await foto("p9a-1-expendedora");

    // ------------------------------------------------------------ a3 Los espacios de potenciador
    await seccion("mochila");
    const bo = await p.evaluate(() => ({ bo: [...document.querySelectorAll("#perfilBody .drp-bo .drp-ranura[data-dobj]")].map((x) => x.dataset.dobj).join(","),
      mo: [...document.querySelectorAll("#perfilBody .drp-ranuras > .drp-ranura.t-potenciador[data-dobj]")].map((x) => x.dataset.dobj).join(",") }));
    ok(bo.bo === "901,902" && bo.mo === "903",
      "a3: El rey de los juegos que salió en un pack está guardado en la mochila; en los espacios de potenciador, los 2 puestos (" + JSON.stringify(bo) + ")");
    const det = async (id) => { await p.evaluate((id) => document.querySelector('#perfilBody [data-dobj="' + id + '"]').click(), id); await p.waitForTimeout(350);
      return p.evaluate(() => { const d = document.querySelector("#perfilBody .drp-det.obj"); return d ? { h: d.querySelector("h3").textContent,
        chips: [...d.querySelectorAll(".dd-chips span")].map((x) => x.textContent + "|" + x.className).join(","), txt: d.textContent } : null; }); };
    const rey = await det(903);
    ok(!!rey && rey.h === "El rey de los juegos" && rey.chips === "Legendario|dd-r r-leg" && /2 Hokage o más/.test(rey.txt)
      && !/Guardado|No vence/.test(rey.txt) && /Poner en su espacio/.test(rey.txt),
      "a3: su detalle dice «Legendario», solo lo que hace (Edgar, 13/12) y «Poner en su espacio» (" + JSON.stringify(rey) + ")");
    await p.evaluate(() => document.querySelector("#perfilBody .drp-det.obj").scrollIntoView({ block: "end" })); await p.waitForTimeout(200);
    await foto("p9a-2-espacios");
    const gato = await det(901), trebol = await det(902);
    ok(!!gato && gato.chips === "Común|dd-r r-comun" && !!trebol && trebol.chips === "",
      "a3: el Gato de la suerte (de botín) dice «Común»; el Trébol de packs (no es de botín) no tiene rareza (" + (gato || {}).chips + " / " + (trebol || {}).chips + ")");

    // ------------------------------------------------------------ a4 El pack que trae un potenciador
    await p.evaluate(() => document.querySelector('#perfilBody [data-dfiltro="packs"]').click()); await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelector("#perfilBody .drp-ranura.t-pack").click()); await p.waitForTimeout(250);
    await p.evaluate(() => document.querySelector('#perfilBody .drp-det [data-daccion="abrir"]').click());
    await p.waitForSelector("#drpDlg[open]"); await p.waitForTimeout(400);
    ok(await p.evaluate(() => !document.querySelector("#drpDlg .drp-pot")), "a4: mientras el pack está cerrado no se ve el potenciador (es la sorpresa del final)");
    await p.evaluate(() => document.querySelector("#drpDlg [data-dpack]").click());
    await p.waitForSelector("#drpDlg .drp-carta.dorso.siguiente.espera", { timeout: 8000 }); await p.waitForTimeout(150);
    ok(await p.evaluate(() => !document.querySelector("#drpDlg .drp-pot")), "a4: tampoco mientras falta dar vuelta la última carta");
    await p.evaluate(() => document.querySelector("#drpDlg .drp-carta.dorso.siguiente").click()); await p.waitForTimeout(800);
    const pot = await p.evaluate(() => { const d = document.querySelector("#drpDlg .drp-pot"), dlg = document.getElementById("drpDlg"); if (!d) return null;
      d.scrollIntoView({ block: "nearest" });
      const r = d.getBoundingClientRect(), dr = dlg.getBoundingClientRect(), img = d.querySelector(".dp-ico img");
      return { nom: d.querySelector("b").textContent, chip: (d.querySelector(".dd-r") || {}).className || "", txt: d.textContent, sub: (dlg.querySelector(".dd-sub") || {}).textContent,
               img: img ? img.getAttribute("src") + ":" + img.naturalWidth : "", dentro: r.top >= dr.top - 1 && r.bottom <= dr.bottom + 1 && r.bottom <= innerHeight,
               cls: d.className, listo: [...dlg.querySelectorAll("[data-dboton]")].map((x) => x.textContent).join(",") }; });
    ok(!!pot && pot.nom === "La luna" && pot.chip === "dd-r r-raro" && /Raro/.test(pot.txt) && pot.img === "assets/objetos/obj-57.png:32"
      && !/Quedó guardado|No vence/.test(pot.txt) && /¡Y trajo un potenciador! Tus espacios de potenciador están llenos: quedó en tu mochila\./.test(pot.sub) && pot.listo === "Listo",
      "a4: al dar vuelta la última carta sale el potenciador del pack (La luna, rara) con su dibujo y lo que hace; dónde quedó lo dice el título (" + JSON.stringify(pot) + ")");
    ok(!!pot && pot.dentro, "a4: el potenciador se ve entero dentro de la ventana del pack");
    await foto("p9a-3-pack");
    await p.evaluate(() => document.querySelector('#drpDlg [data-dboton]').click()); await p.waitForTimeout(300);

    // ------------------------------------------------------------ a5 El botín de la mesa
    await p.evaluate(() => { const d = document.getElementById("perfilDlg"); if (d.open) d.close(); });
    await p.waitForTimeout(300);
    await p.click("#tablesView [data-table]");
    await p.waitForSelector("#orderView:not(.hidden)", { timeout: 8000 }); await p.waitForTimeout(400);
    const lista = async () => { await p.evaluate(() => drpListaAbre(cur.order)); await p.waitForSelector("#drpDlg[open]"); await p.waitForTimeout(600); await letras();
      return p.evaluate(() => ({ ch: document.querySelector("#drpDlg .dbt-chance").textContent, sub: document.querySelector("#drpDlg .dbt-sub").textContent,
        ext: [...document.querySelectorAll("#drpDlg .dbt-extra")].map((x) => x.textContent + "|" + x.className).join(" / ") })); };
    const l3 = await lista();
    ok(l3.ext === "+2 % · Par|dbt-extra / +12 puntos · Full house|dbt-extra pts / ×1,25 · Familia|dbt-extra mult",
      "a5: el botín dice lo de cada potenciador: «+2 % · Par», «+12 puntos · Full house» y «×1,25 · Familia» (" + l3.ext + ")");
    ok(/^43,8 %de botín al cobrar$/.test(l3.ch) && /^33 puntos y 2 % de tus potenciadores$/.test(l3.sub), "a5: y la chance que da todo junto: 43,8 % (" + l3.ch + " · " + l3.sub + ")");
    await foto("p9a-4-botin");
    await p.evaluate(() => { document.getElementById("drpDlg").close(); window.__P9.lista = "rey"; });
    const lr = await lista();
    ok(lr.ext === "Botín seguro · El rey de los juegos|dbt-extra seguro" && /^100 %Botín seguro$/.test(lr.ch),
      "a5: con El rey de los juegos y 2 Hokage: «Botín seguro · El rey de los juegos» y 100 % (" + lr.ext + " · " + lr.ch + ")");
    await foto("p9a-5-botin-rey");
    ok(err.length === 0, "sin errores de JavaScript" + (err.length ? ": " + err.join(" | ") : ""));
    await ctx.close();
  } finally { await b.close(); srv.close(); }
  console.log(fallos ? "FALLARON " + fallos : "TODAS LAS PRUEBAS DE LA TANDA A DE LA PARTE 9 PASARON");
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.log("FALLÓ: " + e.message); process.exit(1); });
