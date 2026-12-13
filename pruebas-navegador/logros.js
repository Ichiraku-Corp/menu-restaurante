// Logros de las maids (Edgar, 3/12) en la tablet, con el Supabase falso y las funciones falsas de recorrido-shibu.js:
//  l1 la pestaña «Logros» de Mi perfil, después del Top maid, y la tira entera: en la tablet de pie caben las cinco con margen;
//     en el teléfono se desliza y se desvanece; en la caja acostada (962×601) la barra lleva las cinco a la vista (sin «Jugar», Parte 4)
//  l2 la sección: «3 de 87», los filtros Todos / Ganados / Por ganar, el ganado con su fecha, lo que lleva de uno visible y el
//     misterioso como «???» con su pista (sin lo que pide); nada se sale ni se encima
//  l3 el Top maid con el total de logros de cada una (en el podio y en la lista)
//  l4 el aviso «LOGRO DESBLOQUEADO»: sale encima de lo que esté haciendo (también de Mi perfil), no tapa ningún toque, se va
//     solo en unos 4 segundos, la base lo marca visto, no se repite y varios salen uno detrás de otro
//  l5 solo en la tablet de la maid que lo ganó: al salir se va, y la que entra no lo ve
//  l6 sin movimiento (prefers-reduced-motion) aparece y se va sin deslizarse ni brillar
// Uso: node pruebas-navegador/logros.js (puerto 8963; RAIZ=otra/carpeta prueba otra copia)
"use strict";
const fs = require("fs"), path = require("path"), http = require("http"), { chromium } = require("playwright");
const ROOT = process.env.RAIZ ? path.resolve(process.env.RAIZ) : path.join(__dirname, "..");
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const FALSO_MIS = (fs.readFileSync(path.join(ROOT, "pruebas-navegador/recorrido-shibu.js"), "utf8").match(/const FALSO_MIS=`([\s\S]*?)`;\n/) || [])[1];
if (!FALSO_MIS) { console.log("FALLÓ: no encontré las funciones falsas de recorrido-shibu.js"); process.exit(1); }
const menu = fs.readFileSync(path.join(ROOT, "data/menu.json"), "utf8");
// Los logros nuevos son de la maid 1 (Mesera): a las demás la base no les manda los suyos
const EXTRA = `(function () { var R = window.__R, M = window.__MIS, o = R.mis_estado;
  R.mis_estado = function (a) { var e = o(a); if (a.p_emp !== 1 && e.logros) e.logros = Object.assign({}, e.logros, { nuevos: [] }); return e; };
})();`;
const desc = (x) => JSON.stringify(x);

(async () => {
  await new Promise((r) => srv.listen(8963, r));
  const b = await chromium.launch();
  const abrir = async (w, h, opc) => {
    const ctx = await b.newContext(Object.assign({ viewport: { width: w, height: h }, hasTouch: true, isMobile: Math.min(w, h) < 600 }, opc || {}));
    const p = await ctx.newPage(); p.err = []; p.on("pageerror", (e) => p.err.push(e.message));
    await p.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
      body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(ROOT, "pruebas-navegador/supabase-falso.js"), "utf8") + "\n" + FALSO_MIS + "\n" + EXTRA }));
    await p.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
    await p.goto("http://localhost:8963/pos.html");
    await p.fill("#devEmail", "a@b.c"); await p.fill("#devPass", "x"); await p.click("#device button");
    await entrar(p, "1111");
    return p;
  };
  const entrar = async (p, pin) => {
    for (const c of pin) await p.click(`#pad [data-k="${c}"]`);
    await p.waitForSelector("#tablesView:not(.hidden)"); await p.waitForTimeout(300);
    if (await p.isVisible("#annDlg")) await p.keyboard.press("Escape");
    await p.waitForSelector("#shibuDlg[open]", { timeout: 6000 }).catch(() => {});
    if (await p.isVisible("#shibuDlg")) await p.evaluate(() => document.getElementById("shibuOk").click());
    await p.waitForTimeout(300);
  };
  const letras = (p) => p.evaluate(() => document.fonts.ready.then(() => true));
  const perfil = async (p) => { await p.evaluate(() => document.getElementById("btnShibu").click()); await p.waitForSelector("#perfilDlg[open]"); await p.waitForTimeout(600); await letras(p); };
  const seccion = async (p, t) => { await p.evaluate((t) => document.querySelector('#perfilLado [data-hub="' + t + '"]').click(), t); await p.waitForTimeout(600); await letras(p); };
  // El aviso: si está abierto, su caja, su texto y qué hay debajo de su centro (lo que recibe el toque)
  const aviso = (p) => p.evaluate(() => {
    const el = document.getElementById("logroAviso"), t = el && el.querySelector(".la-tarjeta");
    const abierto = !!el && (el.matches(":popover-open") || el.classList.contains("abierto"));
    if (!abierto || !t) return { abierto: false };
    const r = t.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    // ¿Está encima de todo? Por un momento recibe toques: lo de su centro tiene que ser él
    el.style.setProperty("pointer-events", "auto", "important"); t.style.setProperty("pointer-events", "auto", "important");
    const arriba = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    el.style.removeProperty("pointer-events"); t.style.removeProperty("pointer-events");
    return { abierto, texto: t.innerText.replace(/\s+/g, " ").trim(), clase: el.className, r: [r.left, r.top, r.right, r.bottom].map(Math.round),
      dentro: r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5,
      deja: !!h && !el.contains(h), toca: !!arriba && el.contains(arriba), anim: getComputedStyle(t).animationName, opacidad: getComputedStyle(t).opacity,
      mueve: getComputedStyle(t).transform, brillo: getComputedStyle(el.querySelector(".la-brillo")).display };
  });
  // ¿Se ve encima de todo? La foto de su lugar cambia si se esconde (debajo de una ventana a pantalla completa, no cambiaría)
  const seVe = async (p) => {
    const r = await p.evaluate(() => { const t = document.querySelector("#logroAviso .la-tarjeta"), q = t.getBoundingClientRect();
      document.getElementById("logroAviso").style.animationPlayState = "paused";
      [].forEach.call(document.querySelectorAll("#logroAviso, #logroAviso *"), (x) => { x.style.animationPlayState = "paused"; });
      return { x: Math.max(0, q.left), y: Math.max(0, q.top), width: Math.min(innerWidth, q.right) - Math.max(0, q.left), height: Math.min(innerHeight, q.bottom) - Math.max(0, q.top) }; });
    const con = await p.screenshot({ clip: r });
    await p.evaluate(() => { document.getElementById("logroAviso").style.visibility = "hidden"; });
    const sin = await p.screenshot({ clip: r });
    await p.evaluate(() => { const el = document.getElementById("logroAviso"); el.style.visibility = "";
      [].forEach.call(document.querySelectorAll("#logroAviso, #logroAviso *"), (x) => { x.style.animationPlayState = ""; }); });
    return !con.equals(sin);
  };
  const nuevo = (p, l) => p.evaluate((l) => { window.__MIS.logros.nuevos = window.__MIS.logros.nuevos.concat(l); return shibuPoll(false); }, l);
  try {
    // ---------------------------------------------------------------- l1, l2 y l3 en los tres tamaños
    for (const [w, h] of [[962, 601], [601, 962], [390, 844]]) {
      const k = w + "×" + h, p = await abrir(w, h);
      await perfil(p);
      const tira = await p.evaluate(() => {
        const nav = document.querySelector("#perfilLado .hub-nav"), n = nav.getBoundingClientRect(), L = [...nav.querySelectorAll(".hub-tab")];
        const R = L.map((b) => b.getBoundingClientRect());
        const encima = R.some((a, i) => R.some((c, j) => j > i && a.left < c.right - 0.5 && c.left < a.right - 0.5 && a.top < c.bottom - 0.5 && c.top < a.bottom - 0.5));
        return { tabs: L.map((b) => b.dataset.hub || b.id), enteras: R.filter((r) => r.left >= Math.max(n.left, 0) - 0.5 && r.right <= Math.min(n.right, innerWidth) + 0.5
                   && r.top >= -0.5 && r.bottom <= innerHeight + 0.5).length,
          izq: Math.round(R[0].left - Math.max(n.left, 0)), der: Math.round(Math.min(n.right, innerWidth) - R[R.length - 1].right), desliza: nav.scrollWidth > nav.clientWidth + 1,
          aviso: ["mas-izq", "mas-der"].filter((c) => nav.classList.contains(c)).join(","), encima };
      });
      ok(tira.tabs.join(",") === "hoy,ventas,top,logros,tienda", "l1: " + k + ": «Logros» va después del Top maid (" + tira.tabs.join(",") + ")");
      if (w === 601) ok(tira.enteras === 5 && !tira.desliza && tira.izq >= 8 && tira.der >= 8 && !tira.encima, "l1: " + k + ": en la tablet de pie caben las cinco enteras, con margen y sin encimarse (" + desc(tira) + ")");
      else if (w === 390) ok(tira.desliza && tira.aviso === "mas-der" && !tira.encima, "l1: " + k + ": en el teléfono la tira se desliza y se desvanece por la derecha (" + desc(tira) + ")");
      else ok(tira.enteras === 5 && !tira.encima, "l1: " + k + ": en la caja acostada las cinco se ven enteras en la barra (" + desc(tira) + ")");
      ok(await p.evaluate(() => /Logros\s*3 de 87/.test(document.querySelector('#perfilLado [data-hub="logros"]').textContent)), "l1: " + k + ": la pestaña dice cuántos lleva («3 de 87»)");
      await seccion(p, "logros");
      const s = await p.evaluate(() => {
        const b = document.getElementById("perfilBody"), cards = [...b.querySelectorAll(".lg-card")], R = cards.map((c) => c.getBoundingClientRect()), pb = b.getBoundingClientRect();
        const txt = (c) => c.querySelector(".lg-txt").innerText.replace(/\s+/g, " ").trim();
        const t = (n) => { const c = cards.find((x) => x.querySelector(".lg-nom") && x.querySelector(".lg-nom").textContent === n); return c ? txt(c) : ""; };
        const mist = cards.filter((c) => c.classList.contains("misterio"));
        return { cuenta: b.querySelector(".lg-cuenta").innerText.replace(/\s+/g, " ").trim(), tarjetas: cards.length,
          filtros: [...b.querySelectorAll("[data-lgfiltro]")].map((x) => x.innerText.replace(/\s+/g, " ").trim()).join("|"),
          ganado: t("Primer bocado"), visible: t("¡Itadakimasu!"), mejor: t("Noche de ramen"),
          misterios: mist.map(txt), sinTexto: mist.every((c) => !c.querySelector(".lg-cond")),
          encima: R.some((a, i) => R.some((c, j) => j > i && a.left < c.right - 0.5 && c.left < a.right - 0.5 && a.top < c.bottom - 0.5 && c.top < a.bottom - 0.5)),
          ancho: b.scrollWidth <= b.clientWidth + 1 && R.every((r) => r.left >= pb.left - 0.5 && r.right <= pb.right + 0.5) };
      });
      ok(/^3 de 87 logros/.test(s.cuenta) && s.tarjetas === 7 && s.filtros === "Todos 7|Ganados 3|Por ganar 4", "l2: " + k + ": «3 de 87», los 3 filtros y las 7 tarjetas (" + s.cuenta + " · " + s.filtros + ")");
      ok(/Ganado el 24 nov/.test(s.ganado) && /Común · 1 token/.test(s.ganado) && /57 de 150/.test(s.visible) && /Vende 150 ramen/.test(s.visible) && /Tu mejor marca: 12 de 30/.test(s.mejor),
        "l2: " + k + ": el ganado con su fecha, lo que lleva de uno visible (57 de 150) y la mejor marca de «en un mismo turno»");
      ok(s.misterios.length === 2 && s.misterios.every((x) => /^Común · 1 token \?\?\? Pista: Lo dulce|^Legendario · 5 tokens \?\?\? Pista: El sombrero/.test(x)) && s.sinTexto
        && !s.misterios.some((x) => /Vende|Hokage\./.test(x)), "l2: " + k + ": los misteriosos sin ganar: «???» y su pista, sin lo que piden (" + s.misterios.join(" | ") + ")");
      ok(!s.encima && s.ancho, "l2: " + k + ": las tarjetas no se encima ni se salen de la sección");
      await p.evaluate(() => document.querySelector('[data-lgfiltro="ganados"]').click()); await p.waitForTimeout(200);
      const g = await p.evaluate(() => [...document.querySelectorAll("#perfilBody .lg-card")].map((c) => c.classList.contains("ganado")));
      await p.evaluate(() => document.querySelector('[data-lgfiltro="faltan"]').click()); await p.waitForTimeout(200);
      const f = await p.evaluate(() => [...document.querySelectorAll("#perfilBody .lg-card")].map((c) => c.classList.contains("ganado")));
      ok(g.length === 3 && g.every(Boolean) && f.length === 4 && !f.some(Boolean), "l2: " + k + ": «Ganados» muestra los 3 y «Por ganar» los 4 que faltan");
      await seccion(p, "top");
      const t = await p.evaluate(() => ({ podio: [...document.querySelectorAll("#perfilBody svg.olimpo .ol-logros text")].map((x) => x.textContent),
        lista: [...document.querySelectorAll("#perfilBody .olimpo-resto .ol-lg")].map((x) => x.textContent.trim()),
        aria: document.querySelector("#perfilBody svg.olimpo").getAttribute("aria-label") }));
      ok(t.podio.join(",") === "3,5,12" && t.lista.join(",") === "2 logros" && /1\.ª Sakura con 34 tokens y 12 logros/.test(t.aria),
        "l3: " + k + ": el Top maid lleva el total de logros de cada una: en el podio (" + t.podio.join(",") + ") y en la lista (" + t.lista.join(",") + ")");
      // ---------------------------------------------------------------- l4: el aviso, con Mi perfil abierto (encima de la ventana)
      await nuevo(p, [{ id: 501, n: 66, nombre: "Mil tazones", rareza: "raro", puntos: 3 }]); await p.waitForTimeout(800);
      let a = await aviso(p);
      ok(a.abierto && /LOGRO DESBLOQUEADO Mil tazones \+3 tokens/.test(a.texto) && /r-raro/.test(a.clase) && a.dentro,
        "l4: " + k + ": sale «LOGRO DESBLOQUEADO · Mil tazones · +3 tokens» (raro), entero en la pantalla (" + desc(a) + ")");
      ok(await seVe(p) && a.deja, "l4: " + k + ": se ve encima de Mi perfil (en la capa de arriba) y deja pasar los toques a lo de abajo");
      await p.waitForTimeout(4200);
      a = await aviso(p);
      ok(!a.abierto && (await p.evaluate(() => window.__MIS.logrosVistos.indexOf(501) >= 0)), "l4: " + k + ": a los 4 segundos ya no está, y la base lo marcó visto");
      await p.evaluate(() => shibuPoll(false)); await p.waitForTimeout(500);
      ok(!(await aviso(p)).abierto, "l4: " + k + ": en la vuelta siguiente no se repite");
      if (p.err.length) ok(false, "l: " + k + ": errores de JavaScript: " + p.err.slice(0, 3).join(" | "));
      await p.context().close();
    }

    // ---------------------------------------------------------------- l4 y l5: varios seguidos, sobre el mapa; al salir se van
    {
      const p = await abrir(601, 962);
      await nuevo(p, [{ id: 601, n: 1, nombre: "Primer bocado", rareza: "comun", puntos: 1 }, { id: 602, n: 91, nombre: "Sé la Top maid del mes", rareza: "legendario", puntos: 5 }]);
      await p.waitForTimeout(800);
      const a1 = await aviso(p);
      await p.waitForTimeout(4300);
      const a2 = await aviso(p);
      ok(/Primer bocado \+1 token/.test(a1.texto || "") && /r-comun/.test(a1.clase) && /Sé la Top maid del mes \+5 tokens/.test(a2.texto || "") && /r-legendario/.test(a2.clase),
        "l4: dos juntos salen uno detrás de otro: primero el común y después el legendario (" + (a1.texto || "-") + " → " + (a2.texto || "-") + ")");
      const tapa = await p.evaluate(() => { const r = document.querySelector("#logroAviso .la-tarjeta").getBoundingClientRect(), h = document.elementFromPoint(r.left + 20, r.top + r.height / 2);
        return h ? (h.id || h.className || h.tagName) : ""; });
      ok(a2.deja && !/la-|logro/.test(String(tapa)), "l4: encima del mapa de mesas, el toque llega a lo de abajo (" + tapa + ")");
      await p.waitForTimeout(4300);
      // Le llega otro y sale; en ese momento ella sale de la tablet: el aviso se va y la que entra no lo ve
      await nuevo(p, [{ id: 603, n: 2, nombre: "Vende tu primer Hokage", rareza: "comun", puntos: 1 }, { id: 604, n: 3, nombre: "¡Itadakimasu!", rareza: "comun", puntos: 1 }]);
      await p.waitForTimeout(700);
      const antes = await aviso(p);
      await p.evaluate(() => document.getElementById("btnUser").click()); await p.waitForTimeout(400);
      const fuera = await aviso(p);
      await entrar(p, "2222"); await p.waitForTimeout(800);
      await p.evaluate(() => shibuPoll(false)); await p.waitForTimeout(4800);
      const otra = await aviso(p);
      ok(antes.abierto && !fuera.abierto && !otra.abierto && !(await p.evaluate(() => !!document.querySelector("#logroAviso"))),
        "l5: al salir la maid su aviso se va y la compañera que entra en esa tablet no ve los suyos");
      if (p.err.length) ok(false, "l5: errores de JavaScript: " + p.err.slice(0, 3).join(" | "));
      await p.context().close();
    }

    // ---------------------------------------------------------------- l7: los tokens se reclaman tocando (Parte 3, Edgar 12/12)
    {
      const p = await abrir(1280, 800);
      await p.evaluate(() => { const M = window.__MIS, L = M.logrosLista;
        L[0].cobrar = true; L[0].id = 501; L[4].cobrar = true; L[4].id = 502; M.logros.por_cobrar = 2; M.logros.puntos = 1; });
      await p.evaluate(() => shibuPoll(false)); await p.waitForTimeout(500);
      await perfil(p);
      ok(await p.evaluate(() => /^Logros\s*3 de 87$/.test(document.querySelector('#perfilLado [data-hub="logros"]').textContent.trim())),
        "l7: la pestaña no dice «por reclamar»: lo avisa la estrellita (Edgar, 13/12)");
      // (Edgar, 13/12) con premios por reclamar, el botón de Logros lleva una estrellita dorada sobre su ícono, y solo ese botón
      const est0 = await p.evaluate(() => { const b = document.querySelector('#perfilLado [data-hub="logros"]'), s = b.querySelector(".ht-ic .ht-estrella");
        const r = s && s.getBoundingClientRect(), ic = b.querySelector(".ht-ic .ic").getBoundingClientRect();
        return { clase: b.classList.contains("premio"), estrella: !!s, cerca: !!r && r.width >= 12 && r.left >= ic.left && r.top <= ic.top + 2 && r.right <= ic.right + 14,
                 otras: document.querySelectorAll("#perfilLado .ht-estrella").length }; });
      ok(est0.clase && est0.estrella && est0.cerca && est0.otras === 1, "l7: el botón de Logros lleva la estrellita sobre el ícono (" + desc(est0) + ")");
      if (process.env.CAPTURAS) { fs.mkdirSync(process.env.CAPTURAS, { recursive: true }); await p.locator("#perfilLado").screenshot({ path: path.join(process.env.CAPTURAS, "logros-estrella.png") }); }
      await seccion(p, "logros");
      const r0 = await p.evaluate(() => { const b = document.getElementById("perfilBody");
        return { banda: (b.querySelector(".lg-reclamar") || {}).innerText || "", botones: [...b.querySelectorAll(".lg-card.por-cobrar .lg-cobrar")].map((x) => x.innerText.replace(/\s+/g, " ").trim()),
                 saldo: window.__MIS.puntos[1] }; });
      ok(/2 logros por reclamar/.test(r0.banda) && /\+3 tokens para la máquina/.test(r0.banda) && /Reclamar todo/.test(r0.banda)
         && r0.botones.join("|") === "Reclamar +1 token|Reclamar +2 tokens", "l7: arriba «2 logros por reclamar · +3 tokens» con «Reclamar todo», y cada ganado sin reclamar su botón (" + desc(r0) + ")");
      if (process.env.CAPTURAS) { fs.mkdirSync(process.env.CAPTURAS, { recursive: true }); await p.screenshot({ path: path.join(process.env.CAPTURAS, "logros-reclamar.png") }); }
      await p.click('#perfilBody .lg-cobrar[data-lgcobrar="501"]'); await p.waitForTimeout(700);
      const r1 = await p.evaluate(() => { const b = document.getElementById("perfilBody");
        return { reclamos: window.__MIS.reclamos, saldo: window.__MIS.puntos[1], botones: b.querySelectorAll(".lg-cobrar").length, banda: (b.querySelector(".lg-reclamar") || {}).innerText || "",
                 carnet: SHIBU.est.puntos, aviso: document.getElementById("toast").textContent }; });
      ok(r1.reclamos.join(",") === "501" && r1.saldo === r0.saldo + 1 && r1.carnet === r1.saldo && r1.botones === 1 && /1 logro por reclamar/.test(r1.banda) && /\+1 token para la máquina/.test(r1.aviso),
        "l7: al tocar «Reclamar» llega su token a la máquina y se ve; queda 1 por reclamar (" + desc(r1) + ")");
      await p.click('#perfilBody .lg-reclamar button'); await p.waitForTimeout(700);
      const r2 = await p.evaluate(() => ({ reclamos: window.__MIS.reclamos, saldo: window.__MIS.puntos[1], quedan: document.querySelectorAll("#perfilBody .lg-cobrar, #perfilBody .lg-reclamar").length,
        pestana: document.querySelector('#perfilLado [data-hub="logros"]').textContent.replace(/\s+/g, " ").trim(),
        estrella: document.querySelectorAll("#perfilLado .ht-estrella, #perfilLado .hub-tab.premio").length }));
      ok(r2.reclamos.join(",") === "501,todos" && r2.saldo === r0.saldo + 3 && r2.quedan === 0 && /3 de 87/.test(r2.pestana) && r2.estrella === 0,
        "l7: «Reclamar todo» cobra el que faltaba, ya no queda nada por reclamar y se va la estrellita (" + desc(r2) + ")");
      if (p.err.length) ok(false, "l7: errores de JavaScript: " + p.err.slice(0, 3).join(" | "));
      await p.context().close();
    }

    // ---------------------------------------------------------------- l6: sin movimiento
    {
      const p = await abrir(390, 844, { reducedMotion: "reduce" });
      await nuevo(p, [{ id: 701, n: 40, nombre: "Pilar de la llama", rareza: "comun", puntos: 1 }]); await p.waitForTimeout(500);
      const a = await aviso(p);
      ok(a.abierto && a.anim === "none" && a.opacidad === "1" && a.mueve === "none" && a.brillo === "none" && a.dentro && await seVe(p),
        "l6: con «reducir movimiento» aparece de una vez, sin deslizarse ni brillar (" + desc(a) + ")");
      await p.waitForTimeout(4300);
      ok(!(await aviso(p)).abierto, "l6: y se va solo");
      await p.context().close();
    }
  } catch (e) { fallos++; console.log("FALLÓ: " + e.message.split("\n")[0]); }
  await b.close(); srv.close();
  if (fallos) { console.log(fallos + " prueba(s) fallaron"); process.exit(1); }
  console.log("TODAS LAS PRUEBAS DE LOGROS EN LA TABLET PASARON");
})();
