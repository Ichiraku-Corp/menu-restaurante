// Extras de los platos: en la ventanita del ramen se marcan los extras (con su precio) y quedan colgados del plato;
// un extra pedido después pregunta «¿Para cuál plato?»; anular el plato se lleva sus extras; la cocina los ve dentro del plato.
// También: el botón de pantalla completa está desde la pantalla del PIN.
// Uso: node pruebas-navegador/recorrido-extras.js
"use strict";
const fs = require("fs"), path = require("path"), http = require("http");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
});
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }
// Feria (Edgar, 12/12): al abrir un pedido nuevo en una mesa de la Feria se piden teléfono y nombre del cliente
async function feriaCliente(pg, tel, nombre) {
  if (!(await pg.waitForSelector("#cliDlg[open]", { timeout: 1500 }).catch(() => null))) return false;
  await pg.fill("#cQ", tel || "04140001122"); await pg.waitForSelector("#cName:visible, #cFicha:visible");
  if (await pg.isVisible("#cName")) await pg.fill("#cName", nombre || "Cliente Feria");
  await pg.click("#cOk"); await pg.waitForSelector("#cliDlg:not([open])", { timeout: 3000 }).catch(() => null); await pg.waitForTimeout(150);
  return true;
}
// La carta de prueba con la categoría «Extras» (es_extra) y Ramen/Especiales que los ofrecen (con_extras)
const M = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "menu.json"), "utf8"));
M.categories.forEach((c) => { if (c.name === "Ramen" || c.name === "Especiales") c.con_extras = true; });
M.categories.push({ id: 70, name: "Extras", subtitle: "トッピング", position: 3.5, es_extra: true });
M.categories.sort((a, b) => a.position - b.position);
M.dishes.push({ id: 701, category_id: 70, name: "Extra pollo", price: 4, variants: [], options: [], available: true, position: 1, tags: ["solo-caja"], attributes: { emoji: "🍗" } },
              { id: 702, category_id: 70, name: "Extra huevo", price: 1, variants: [], options: [], available: true, position: 2, tags: ["solo-caja"], attributes: { emoji: "🥚" } });
const menu = JSON.stringify(M);
const falso = () => "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8");
(async () => {
  await new Promise((r) => server.listen(8801, r));
  const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 1180, height: 900 } });
  const errores = [];
  await ctx.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript", body: falso() }));
  const p = await ctx.newPage(); p.on("pageerror", (e) => errores.push(e.message)); p.on("dialog", (d) => d.accept().catch(() => {}));
  const items = () => p.evaluate(() => window.__S.items.map((i) => ({ id: i.id, name: i.name, variant: i.variant, qty: i.qty, unit_price: i.unit_price, status: i.status, extra_de: i.extra_de || null })));
  try {
    await p.goto("http://localhost:8801/pos.html");
    await p.fill("#devEmail", "t@e.test"); await p.fill("#devPass", "x"); await p.click("#device button");
    await p.waitForSelector("#pin:not(.hidden)");
    // 0) Pantalla completa: el botón ya está en la pantalla del PIN (antes, solo después de entrar)
    ok(await p.isVisible("#btnFull"), "el botón de pantalla completa está en la pantalla del PIN");
    // Sin nombres: se entra solo con el PIN; los nombres salen solo si dos personas comparten el PIN
    ok(!(await p.isVisible("#people")) && !(await p.isVisible("#pinWho")), "la pantalla del PIN no muestra los nombres");
    await p.waitForFunction(() => !document.getElementById("maidPin").hidden, null, { timeout: 4000 }).catch(() => {});
    ok(await p.evaluate(() => { const i = document.getElementById("maidPin"); return !i.hidden && i.complete && i.naturalWidth > 0 && /assets\/maids\/(miso|dango-moto|imo)\.webp$/.test(i.src); })
      && /Okaerinasai/.test(await p.textContent("#maidBub")), "la maid del día saluda en la pantalla del PIN");
    // La maid nunca tapa textos ni botones: ni cuando salen los nombres (PIN compartido), ni en la Fire HD 8 acostada o parada
    const maid = () => p.evaluate(() => {
      const rg = document.createRange(), cajas = [];
      document.getElementById("pin").querySelectorAll("h2, p, button").forEach((el) => {
        let r; if (el.tagName === "BUTTON") r = el.getBoundingClientRect(); else { rg.selectNodeContents(el); r = rg.getBoundingClientRect(); }
        if (r.width && r.height) cajas.push(r);
      });
      const i = document.getElementById("maidPin"), b = document.getElementById("maidBub"), m = i.getBoundingClientRect(), g = b.getBoundingClientRect();
      const sil = MAID_SILUETA[i.src.split("/").pop().replace(".webp", "")], fh = m.height / sil.length, bandas = [];
      sil.forEach((f, k) => { if (f[1] > f[0] && m.top + k * fh < innerHeight) bandas.push({ left: m.left + m.width * f[0] / 100, right: m.left + m.width * f[1] / 100, top: m.top + k * fh, bottom: m.top + (k + 1) * fh }); });
      const choca = (a) => cajas.some((c) => a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top);
      return { ve: !i.hidden && m.width > 0, choca: bandas.some(choca) || (!b.hidden && choca(g)), alto: Math.round(m.height) };
    });
    let mm = await maid();
    ok(mm.ve && !mm.choca && mm.alto > 400, "en la tablet grande sale grande y sin tapar nada (" + JSON.stringify(mm) + ")");
    await p.evaluate(() => { show("pinSide", true); for (let i = 0; i < 6; i++) document.getElementById("people").insertAdjacentHTML("beforeend", '<button type="button" class="relleno">Persona ' + i + "</button>"); });
    await p.setViewportSize({ width: 1180, height: 760 }); await p.waitForTimeout(200); mm = await maid();
    ok(!mm.choca, "con los nombres a la vista (9) y la pantalla más baja no tapa nada (" + JSON.stringify(mm) + ")");
    await p.evaluate(() => { document.querySelectorAll("#people .relleno").forEach((b) => b.remove()); show("pinSide", false); });
    for (const [w, h] of [[960, 600], [600, 960]]) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(200); mm = await maid();
      ok(mm.ve && !mm.choca, "en la Fire HD 8 " + (w > h ? "acostada" : "parada") + " sale sin tapar nada (" + JSON.stringify(mm) + ")");
    }
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(200);
    ok(!(await p.isVisible("#maidPin")), "en el teléfono no sale");
    await p.setViewportSize({ width: 1180, height: 900 }); await p.waitForTimeout(200);
    await p.evaluate(() => { window.__S.staff.push({ id: 4, name: "Mesera Dos", pin: "1111", cc: false }); staffList.push({ id: 4, name: "Mesera Dos" }); lock(); });
    for (const k of "1111") await p.click(`#pad [data-k="${k}"]`);
    await p.waitForTimeout(200);
    ok(await p.isVisible('#people [data-emp="1"]') && /toca tu nombre/i.test(await p.textContent("#pinWho")), "si dos personas comparten el PIN, salen los nombres para tocar el suyo");
    await p.click('#people [data-emp="1"]'); for (const k of "1111") await p.click(`#pad [data-k="${k}"]`);
    await p.waitForSelector("#tablesView:not(.hidden)");
    if (await p.isVisible("#annDlg")) await p.keyboard.press("Escape");
    // Con la sesión abierta, hasta 1330 px el volumen ocupa el lugar de «pantalla completa» (diseño del 5/12: la barra no
    // pasa a dos filas); en una pantalla más ancha se ven los dos
    ok(await p.isVisible("#btnSon") && !(await p.isVisible("#btnFull")), "con la sesión abierta, el volumen ocupa el lugar de «pantalla completa» (1180 px)");
    await p.setViewportSize({ width: 1440, height: 900 }); await p.waitForTimeout(150);
    ok(await p.isVisible("#btnFull") && await p.isVisible("#btnSon"), "y en una pantalla ancha siguen los dos arriba");
    await p.setViewportSize({ width: 1180, height: 900 }); await p.waitForTimeout(150);
    ok((await p.textContent("#btnUser .quien")) === "Mesera" && await p.isVisible("#btnUser .quien"), "dentro de la sesión, arriba sale el nombre de quien entró");
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(150);
    ok(await p.isVisible("#btnUser .quien") && !(await p.isVisible("#btnUser .salir")), "en el teléfono también se ve el nombre (sin «Salir»)");
    await p.setViewportSize({ width: 1180, height: 900 }); await p.waitForTimeout(150);
    await p.click('#areas [data-area="Feria"]'); await p.click('#areaBody [data-table] .num:text-is("2")'); await p.waitForSelector("#orderView:not(.hidden)"); await feriaCliente(p);

    // 0b) Las secciones del pedido: en pantalla ancha (la caja) se ven todas, Bebidas incluida; en la tablet avisa que hay más
    const secciones = () => p.evaluate(() => { const c = document.getElementById("cats"), cr = c.getBoundingClientRect();
      return { ocultas: [...c.querySelectorAll("button")].filter((b) => { const r = b.getBoundingClientRect(); return r.right > cr.right + 1 || r.left < cr.left - 1; }).map((b) => b.textContent.trim()),
               mas: c.classList.contains("mas"), desborda: c.scrollWidth > c.clientWidth + 4 }; });
    let sec = await secciones();
    ok(!sec.ocultas.length && /Bebidas/.test(await p.textContent("#cats")), "en pantalla ancha se ven todas las secciones, Bebidas incluida (" + sec.ocultas.join(", ") + ")");
    await p.setViewportSize({ width: 960, height: 600 }); await p.waitForTimeout(200); sec = await secciones();
    ok(!sec.desborda || sec.mas, "en la tablet, si no caben, un degradado avisa que hay más secciones");
    await p.setViewportSize({ width: 1180, height: 900 }); await p.waitForTimeout(200);

    // 0c) Con muchos extras (13, como en el local) en la Fire acostada: «Añadir» queda siempre a la vista abajo y los extras van en 3 columnas
    await p.setViewportSize({ width: 962, height: 601 }); await p.waitForTimeout(200);
    await p.evaluate(() => { ["cerdo", "panceta", "camarón", "lomito", "maíz", "cebollín", "naruto maki", "champiñón", "caldo", "tempura", "fideo"].forEach((n, k) =>
      MENU.dishes.push({ id: 720 + k, category_id: 70, name: "Extra " + n, price: 2, variants: [], options: [], available: true, position: 3 + k, tags: ["solo-caja"], attributes: {}, prueba13: true })); });
    await p.click('#cats button:has-text("Ramen")'); await p.click('#dishes button:has-text("Teuchi")'); await p.waitForSelector("#dishDlg[open]"); await p.waitForTimeout(250);
    const v13 = await p.evaluate(() => { const d = document.getElementById("dishDlg"), r = d.getBoundingClientRect(), a = document.getElementById("dishAdd").getBoundingClientRect();
      const xs = [...document.querySelectorAll("#dishExtras [data-x]")], fila1 = xs.filter((x) => Math.abs(x.getBoundingClientRect().top - xs[0].getBoundingClientRect().top) < 2).length;
      return { extras: xs.length, columnas: fila1, desliza: d.scrollHeight > d.clientHeight + 1, aLaVista: a.top >= r.top && a.bottom <= Math.min(r.bottom, innerHeight) && r.right <= innerWidth }; });
    ok(v13.extras === 13 && v13.columnas === 3 && v13.aLaVista, "con 13 extras en la Fire acostada, «Añadir» queda a la vista abajo y los extras van en 3 columnas (" + JSON.stringify(v13) + ")");
    await p.click("#dishCancel");
    await p.evaluate(() => { MENU.dishes = MENU.dishes.filter((d) => !d.prueba13); });
    await p.setViewportSize({ width: 1180, height: 900 }); await p.waitForTimeout(200);

    // 1) Teuchi Gr con pollo y huevo desde la ventanita
    await p.click('#cats button:has-text("Ramen")'); await p.click('#dishes button:has-text("Teuchi")');
    await p.waitForSelector("#dishDlg[open]");
    const chips = await p.textContent("#dishExtras");
    ok(/Pollo/.test(chips) && /\+Ref 4,00/.test(chips) && /Huevo/.test(chips) && /\+Ref 1,00/.test(chips), "la ventanita del ramen trae los extras con su precio");
    ok(/🍗\s*Pollo/.test(chips) && /🥚\s*Huevo/.test(chips), "cada extra lleva su emoji (🍗 Pollo, 🥚 Huevo)");
    await p.click('#dishVariants [data-v="Gr"]'); await p.click('#dishExtras button:has-text("Pollo")'); await p.click('#dishExtras button:has-text("Huevo")');
    ok((await p.textContent("#dishAdd")) === "Añadir con 2 extras", "el botón dice «Añadir con 2 extras»");
    await p.click("#dishAdd"); await p.waitForTimeout(150);
    const subs = await p.$$eval("#lines .line.new.sub", (l) => l.map((x) => x.textContent));
    ok(subs.length === 2 && /\+ 🍗 Extra pollo/.test(subs[0]) && /\+ 🥚 Extra huevo/.test(subs[1]), "en la cuenta, los extras salen debajo del ramen, con su emoji (" + subs.length + ")");
    ok(/Ref 20,00/.test(await p.textContent("#totals")), "el total suma los extras: 15 + 4 + 1 = Ref 20");
    await p.click("#send"); await p.waitForTimeout(400);
    let it = await items();
    const teu = it.find((i) => i.name === "Teuchi");
    ok(teu && it.filter((i) => i.extra_de === teu.id).length === 2 && it.find((i) => i.name === "Extra pollo").unit_price === 4, "al enviar, los dos extras quedan colgados del ramen en el servidor");
    ok((await p.$$("#lines .line.sub")).length === 2, "después de enviar, la cuenta los sigue mostrando debajo del ramen");

    // 2) Un huevo más después: hay un solo plato con extras → va a ese, sin preguntar
    await p.click('#cats button:has-text("Extras")'); await p.waitForTimeout(100);
    ok((await p.textContent('#dishes button:has-text("Extra pollo") .plate')).trim() === "🍗", "en la sección «Extras» cada extra muestra su emoji en el platito");
    await p.click('#dishes button:has-text("Extra huevo")'); await p.waitForTimeout(150);
    ok(!(await p.isVisible("#paraDlg")) && /para 1 Teuchi Gr/.test(await p.textContent("#lines .line.new")), "con un solo plato, el extra va a ese y lo dice («para 1 Teuchi Gr»)");
    await p.click("#send"); await p.waitForTimeout(400);
    it = await items();
    ok(it.filter((i) => i.extra_de === teu.id).length === 3, "el huevo de después también queda colgado del ramen");

    // 3) Con dos platos, pregunta para cuál
    await p.click('#cats button:has-text("Ramen")'); await p.click('#dishes button:has-text("Kakashi")'); await p.click('#dishVariants [data-v="Peq"]'); await p.click("#dishAdd");
    await p.click('#cats button:has-text("Extras")'); await p.click('#dishes button:has-text("Extra pollo")');
    await p.waitForSelector("#paraDlg[open]");
    const opciones = await p.$$eval("#paraList button", (l) => l.map((x) => x.textContent));
    ok(opciones.length === 2 && opciones.some((t) => /Kakashi Peq/.test(t) && /sin enviar/.test(t)) && opciones.some((t) => /Teuchi Gr/.test(t) && /en cocina/.test(t)),
      "con dos platos pregunta «¿Para cuál plato?» (" + opciones.join(" | ") + ")");
    await p.click('#paraList button:has-text("Kakashi")'); await p.waitForTimeout(150);
    ok((await p.$$("#lines .line.new.sub")).length === 1, "el pollo queda debajo del Kakashi sin enviar");
    await p.click("#send"); await p.waitForTimeout(400);
    it = await items();
    const kak = it.find((i) => i.name === "Kakashi");
    ok(kak && it.some((i) => i.name === "Extra pollo" && i.extra_de === kak.id), "al enviar, el pollo queda colgado del Kakashi");

    // 4) La cocina ve los extras dentro de su plato; el huevo que se pidió después sale en su propia tarjeta «+ AGREGADO», con su
    //    hora, y dice para cuál plato es (auditoría 30/11, S4: antes se sumaba a la comanda vieja)
    const estado = await p.evaluate(() => JSON.stringify(window.__S));
    const cocina = await ctx.newPage(); cocina.on("pageerror", (e) => errores.push(e.message));
    await cocina.addInitScript((st) => { window.__INIT = st; }, estado);
    await cocina.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript", body: falso() + ";(function(){var s=JSON.parse(window.__INIT);Object.assign(window.__S,s);})();" }));
    await cocina.goto("http://localhost:8801/comandas.html");
    await cocina.fill("#email", "t@e.test"); await cocina.fill("#password", "x"); await cocina.click("#login button");
    await cocina.waitForSelector(".card", { timeout: 5000 });
    const botones = await cocina.$$eval(".card .item", (l) => l.map((x) => x.textContent));
    const bTeu = botones.find((t) => /Teuchi/.test(t) && !/para/.test(t)) || "", bKak = botones.find((t) => /Kakashi/.test(t)) || "";
    const huevo = await cocina.$$eval(".card.agregado", (l) => l.map((x) => x.textContent)).then((l) => l.find((t) => /Extra huevo/.test(t)) || "");
    ok(botones.length === 3 && /\+ Extra pollo/.test(bTeu) && /\+ Extra huevo/.test(bTeu) && /\+ Extra pollo/.test(bKak) && /\+ AGREGADO/.test(huevo) && /para 1 Teuchi Gr/.test(huevo),
      "en cocina cada ramen trae sus extras adentro y el huevo de después va en su tarjeta «+ AGREGADO», para el Teuchi (3 botones, no 6)");
    await cocina.click('.card:not(.agregado) .item:has-text("Teuchi")'); await cocina.waitForTimeout(300);
    const listos = await cocina.evaluate(() => window.__S.items.filter((i) => i.ready_at).map((i) => i.name));
    ok(listos.length === 3 && listos.filter((n) => /Extra/.test(n)).length === 2, "al tocar el ramen listo, los dos extras que salieron con él quedan listos (el huevo de después, en su tarjeta)");
    await cocina.close();

    // 5) Anular el Teuchi se lleva sus extras
    await p.click('#lines .line.click:not(.sub):has-text("Teuchi")');
    await p.waitForSelector("#askDlg[open]");
    ok(/y sus 3 extras/.test(await p.textContent("#askTitle")) && /Sus extras también se anulan/.test(await p.textContent("#askHelp")), "al anular el ramen avisa que se van sus 3 extras");
    await p.fill("#askInput", "Se equivocó de ramen"); await p.click("#askOk"); await p.waitForTimeout(400);
    it = await items();
    ok(it.filter((i) => i.extra_de === teu.id).every((i) => i.status === "anulado") && it.find((i) => i.id === teu.id).status === "anulado", "el ramen y sus extras quedan anulados");
    ok(/Ref 14,00/.test(await p.textContent("#totals")), "la cuenta queda con el Kakashi y su pollo: 10 + 4 = Ref 14");

    // 6) Quitar un extra marcado antes de enviar (tocarlo en la cuenta)
    await p.click('#cats button:has-text("Ramen")'); await p.click('#dishes button:has-text("Tonkotsu")'); await p.click('#dishVariants [data-v="Peq"]');
    await p.click('#dishExtras button:has-text("Huevo")'); await p.click("#dishAdd"); await p.waitForTimeout(100);
    await p.click("#lines .line.new.sub"); await p.waitForTimeout(100);
    ok((await p.$$("#lines .line.new.sub")).length === 0 && /Tonkotsu/.test(await p.textContent("#lines")), "tocar el extra sin enviar lo quita y el ramen queda");
    // 7) Postres y bebidas: el platito es blanco, como en la carta; el resto sigue con el color de su maid
    const fondosDe = async (cat) => { await p.click('#cats button:has-text("' + cat + '")'); await p.waitForTimeout(100);
      return p.$$eval("#dishes button .plate", (l) => l.map((x) => getComputedStyle(x).backgroundColor)); };
    const postres = await fondosDe("Postres"), bebidas = await fondosDe("Bebidas"), ramen = await fondosDe("Ramen");
    ok(postres.length > 0 && bebidas.length > 0 && postres.concat(bebidas).every((c) => c === "rgb(255, 255, 255)") && ramen.length > 0 && ramen.every((c) => c !== "rgb(255, 255, 255)"),
      "postres y bebidas tienen el platito blanco; el ramen sigue con el color de su maid");
    // 8) Fire de pie recién encendida: si el dibujo de la maid carga antes que la letra Poppins, al cargar la letra la pantalla
    //    no se corre y la maid y su globo siguen sin tapar «Desactivar este dispositivo» (pasaba en la revisión de diseño)
    const ctx2 = await browser.newContext({ viewport: { width: 601, height: 962 } });
    await ctx2.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript", body: falso() }));
    await ctx2.route("**/*.woff2", (r) => setTimeout(() => r.continue().catch(() => {}), 1200));
    const q = await ctx2.newPage(); q.on("pageerror", (e) => errores.push(e.message));
    await q.goto("http://localhost:8801/pos.html");
    await q.fill("#devEmail", "t@e.test"); await q.fill("#devPass", "x"); await q.click("#device button");
    await q.waitForSelector("#pin:not(.hidden)");
    // (sondeando con evaluate: waitForFunction necesita 'unsafe-eval', que la política de la página no permite)
    for (let t = 0; t < 60 && !(await q.evaluate(() => !document.getElementById("maidPin").hidden && document.fonts.status === "loaded")); t++) await q.waitForTimeout(150);
    await q.waitForTimeout(900);
    const deDia = await q.evaluate(() => {
      const rg = document.createRange(), cajas = [];
      document.getElementById("pin").querySelectorAll("h2, p, button").forEach((el) => {
        let r; if (el.tagName === "BUTTON") r = el.getBoundingClientRect(); else { rg.selectNodeContents(el); r = rg.getBoundingClientRect(); }
        if (r.width && r.height) cajas.push(r);
      });
      const i = document.getElementById("maidPin"), b = document.getElementById("maidBub"), m = i.getBoundingClientRect(), g = b.getBoundingClientRect();
      const sil = MAID_SILUETA[i.src.split("/").pop().replace(".webp", "")], fh = m.height / sil.length, bandas = [];
      sil.forEach((f, k) => { if (f[1] > f[0] && m.top + k * fh < innerHeight) bandas.push({ left: m.left + m.width * f[0] / 100, right: m.left + m.width * f[1] / 100, top: m.top + k * fh, bottom: m.top + (k + 1) * fh }); });
      const choca = (a) => cajas.some((c) => a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top);
      return { ve: !i.hidden && m.width > 0, letra: document.fonts.status, choca: bandas.some(choca) || (!b.hidden && choca(g)) };
    });
    ok(deDia.ve && deDia.letra === "loaded" && !deDia.choca, "en la Fire de pie, aunque la letra cargue después que la maid, ni ella ni su globo tapan nada (" + JSON.stringify(deDia) + ")");
    await ctx2.close();
    ok(errores.length === 0, "sin errores en la página" + (errores.length ? ": " + errores.join(" | ") : ""));
  } catch (e) { fallos++; console.log("FALLÓ: " + e.message); }
  await browser.close(); server.close();
  console.log(fallos ? fallos + " FALLARON" : "PASARON TODAS"); process.exit(fallos ? 1 : 0);
})();
