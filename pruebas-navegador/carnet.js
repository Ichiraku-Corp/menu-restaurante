// El carnet crece con los niveles (Edgar, 3/12; pos-carnet.js) en la tablet: sin la función en la base todo sigue como antes;
// con ella, el carnet de Mi perfil lleva su avatar (o su inicial con su color), sus colores, su fondo, su título, su frase, su
// plato y su vitrina, y tocarlo abre «Personalizar»: lo que no abrió sale con candado, lo que elige se guarda al momento (y
// vuelve como estaba si la base dice que no), los títulos con lo que lleva, la vitrina de 3, su celebración al cumplir una
// misión, el saludo de Shibu en su cumpleaños, «Hoy cumple…» en la pestaña Maids y los avatares y títulos en el Top maid y
// los Tops. Con el Supabase falso y las funciones falsas de recorrido-shibu.js, en la tablet grande (1280×800), la Fire
// acostada (962×601) y un teléfono (390×844).
// Uso: node pruebas-navegador/carnet.js   (CAPTURA=carpeta guarda las capturas; ESCALA=2, al doble de resolución)
"use strict";
const fs = require("fs"), path = require("path"), http = require("http"), { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const CAP = process.env.CAPTURA || ""; if (CAP) fs.mkdirSync(CAP, { recursive: true });
let fallos = 0;
function ok(c, m) { if (c) console.log("ok: " + m); else { fallos++; console.log("FALLÓ: " + m); } }
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml",
            ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": T[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});
const FALSO_MIS = (fs.readFileSync(path.join(__dirname, "recorrido-shibu.js"), "utf8").match(/const FALSO_MIS=`([\s\S]*?)`;\n/) || [])[1];
if (!FALSO_MIS) { console.log("FALLÓ: no encontré las funciones falsas de recorrido-shibu.js"); process.exit(1); }
const FALSO = fs.readFileSync(path.join(__dirname, "supabase-falso.js"), "utf8");
const menu = fs.readFileSync(path.join(ROOT, "data/menu.json"), "utf8");
// El carnet en la base falsa (window.__CN): el nivel, los títulos, los pines y el carnet de cada una (nombres inventados)
const EXTRA = `(function(){ var R=window.__R, S=window.__S, M=window.__MIS;
  S.staff[0].name='Rin';
  var C=window.__CN={nivel:2, xp:186, sinFuncion:false, llamadas:[], pedidos:0, pines:['estrella'], conTitulos:true,
    titulos:[{clave:'ramen',nombre:'Reina del ramen',como:'300 ramen en tus mesas',lleva:300,meta:300,ganado:true,nuevo:true},
      {clave:'dulce',nombre:'Dulce como Dango',como:'400 postres o bebidas en tus mesas',lleva:212,meta:400,ganado:false,nuevo:false},
      {clave:'mesa_llena',nombre:'Mesa llena',como:'25 mesas cobradas en un mismo día',lleva:25,meta:25,ganado:true,nuevo:false},
      {clave:'cinco',nombre:'Cinco estrellas',como:'50 opiniones de 5 estrellas en tus mesas',lleva:22,meta:50,ganado:false,nuevo:false},
      {clave:'racha',nombre:'Racha de fuego',como:'7 días de trabajo seguidos cumpliendo tu misión del día',lleva:2,meta:7,ganado:false,nuevo:false},
      {clave:'top_2026-11',nombre:'Top maid de noviembre',como:'Ser la 1.ª del Top maid de un mes',lleva:1,meta:1,ganado:true,nuevo:false},
      {clave:'veterana',nombre:'Veterana',como:'100 días trabajados',lleva:27,meta:100,ganado:false,nuevo:false},
      {clave:'leyenda',nombre:'Leyenda del local',como:'Llegar al nivel 5 (Leyenda)',lleva:2,meta:5,ganado:false,nuevo:false}],
    otras:{10:{id:10,nombre:'Sakura Prueba',corto:'Sakura',color:null,avatar:'dango',tema:'dango',fondo:'sakura',titulo:'ramen',titulo_txt:'Reina del ramen',vitrina:['tit_ramen'],dorado:true,cumple_hoy:false},
           11:{id:11,nombre:'Hana Prueba',corto:'Hana',color:'celeste',avatar:null,tema:null,fondo:null,titulo:null,titulo_txt:null,vitrina:[],dorado:false,cumple_hoy:true}},
    mio:{}};
  var PIDE={color:0,cumple:0,frase:1,plato:1,avatar:2,tema:2,fondo:3,titulo:3,vitrina:4,celebracion:4,dorado:5};
  var NOM=['Debut','Idol del local','Estrella','Superestrella','Leyenda'];
  function quien(a){ var e=S.staff.find(function(x){return x.id===a.p_emp}); if(!e||e.pin!==a.p_pin) throw {message:'PIN incorrecto. Vuelve a entrar.'}; return e; }
  function yo(e){ return C.mio[e.id]||(C.mio[e.id]={id:e.id,nombre:e.name,corto:e.name,color:null,avatar:null,tema:null,fondo:null,titulo:null,titulo_txt:null,vitrina:[],
    dorado:false,cumple_hoy:false,frase:null,plato_id:null,plato:null,celebracion:null,cumple_dia:null,cumple_mes:null}); }
  function publico(c){ var o=JSON.parse(JSON.stringify(c)); ['frase','plato_id','plato','celebracion','cumple_dia','cumple_mes'].forEach(function(k){ delete o[k]; }); return o; }
  R.pos_carnets=function(a){ if(C.sinFuncion) throw {message:'Could not find the function public.pos_carnets(p_emp, p_pin) in the schema cache',code:'PGRST202'};
    var e=quien(a); C.pedidos++; var y=yo(e);
    return {fecha:'2026-12-15',todas:Object.keys(C.otras).map(function(k){return C.otras[k];}).concat([publico(y)]),yo:JSON.parse(JSON.stringify(y))}; };
  R.pos_carnet=function(a){ if(C.sinFuncion) throw {message:'Could not find the function',code:'PGRST202'}; var e=quien(a);
    return {nivel:C.nivel,xp:C.xp,niveles:[25,150,450,1000,2000],nombres:NOM,pide:PIDE,frase_max:40,con_titulos:C.conTitulos,
      titulos:C.conTitulos?JSON.parse(JSON.stringify(C.titulos)):[],pines:C.pines.slice(),carnet:JSON.parse(JSON.stringify(yo(e)))}; };
  R.pos_carnet_guardar=function(a){ var e=quien(a), y=yo(e), c=a.p_cambios||{}; C.llamadas.push(JSON.parse(JSON.stringify(c)));
    Object.keys(c).forEach(function(k){ if(C.nivel<PIDE[k]) throw {message:'Se abre en el nivel '+PIDE[k]+' ('+NOM[PIDE[k]-1]+')'};
      if(k==='frase'&&c[k]&&/(\\.com|https?:|@)/i.test(c[k])) throw {message:'Sin enlaces ni correos en la frase'}; });
    Object.keys(c).forEach(function(k){ var v=c[k];
      if(k==='cumple'){ y.cumple_dia=v?v.dia:null; y.cumple_mes=v?v.mes:null; }
      else if(k==='plato'){ y.plato_id=v; var d=window.__MENU.dishes.find(function(x){return x.id===v;}); y.plato=d?d.name:null; }
      else if(k==='titulo'){ y.titulo=v; var t=C.titulos.find(function(x){return x.clave===v;}); y.titulo_txt=t?t.nombre:null; }
      else y[k]=v; });
    return JSON.parse(JSON.stringify(y)); };
  // Los Tops: Rin, Sakura y Hana
  R.pos_tops=function(){ var rows=[{id:10,name:'Sakura',sales:320,items:41,orders:18},{id:1,name:'Rin',sales:210,items:30,orders:12},{id:11,name:'Hana',sales:150,items:22,orders:9},{id:2,name:'Cajera',sales:40,items:5,orders:3}];
    return {day:{from:'2026-12-15',to:'2026-12-15',rows:rows},week:{from:'2026-12-14',to:'2026-12-15',rows:rows},month:{from:'2026-12-01',to:'2026-12-15',rows:rows}}; };
})();`;
const PORT = 8961, URL = "http://localhost:" + PORT;
const foto = async (p, n) => { if (CAP) await p.screenshot({ path: path.join(CAP, n) }); };

async function entra(b, w, h, antes) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: Number(process.env.ESCALA) || 1 });
  const p = await ctx.newPage();
  const err = []; p.on("pageerror", (e) => err.push(e.message)); p.on("dialog", (d) => d.accept());
  await p.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
    body: "window.__MENU=" + menu + ";" + FALSO + "\n" + FALSO_MIS + "\n" + EXTRA + "\n" + (antes || "") }));
  await p.goto(URL + "/pos.html"); await p.fill("#devEmail", "a@b.c"); await p.fill("#devPass", "x"); await p.click("#device button");
  for (const c of "1111") await p.click(`#pad [data-k="${c}"]`);
  await p.waitForSelector("#tablesView:not(.hidden)"); await p.waitForTimeout(400);
  if (await p.isVisible("#annDlg")) await p.keyboard.press("Escape");
  // (la bienvenida de Shibu: se espera y se cierra)
  if (await p.waitForSelector('#shibuDlg[open][data-modo="saludo"]', { timeout: 6000 }).then(() => true, () => false)) { await p.click("#shibuOk"); await p.waitForTimeout(300); }
  return { ctx, p, err };
}
// El nivel de la maid, en Mi perfil y en la base falsa
const nivel = (p, n, xp) => p.evaluate(([n, xp]) => { window.__MIS.estrellas.nivel = n; window.__MIS.estrellas.xp = xp; window.__CN.nivel = n; window.__CN.xp = xp; }, [n, xp]);
async function perfil(p) {
  await p.evaluate(() => { const d = document.getElementById("shibuDlg"); if (d.open) document.getElementById("shibuOk").click(); });
  await p.evaluate(() => shibuPerfil("hoy")); await p.waitForSelector("#perfilDlg[open]"); await p.waitForTimeout(500);
}
async function personaliza(p, sub) {
  if (!(await p.isVisible("#perfilBody .cn-panel"))) { await p.click("#perfilLado [data-carnet-abrir]"); await p.waitForSelector("#perfilBody .cn-panel"); }
  if (sub) { await p.click(`[data-cn-sub="${sub}"]`); await p.waitForSelector(`[data-cn-sub="${sub}"].on`); }
  await p.waitForTimeout(250);
}
const sinDesborde = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

(async () => {
  await new Promise((r) => srv.listen(PORT, r));
  const b = await chromium.launch();
  try {
    // ---------------------------------------------------------------- 0) La base todavía sin el carnet: como antes
    {
      const { ctx, p, err } = await entra(b, 1280, 800, "window.__CN && (window.__CN.sinFuncion = true);");
      await p.evaluate(() => { window.__CN.sinFuncion = true; carnetEntrar(); });
      await p.waitForTimeout(300);
      await perfil(p);
      ok(!(await p.isVisible("#perfilLado [data-carnet-abrir]")) && await p.isVisible("#perfilLado .carnet .carnet-nombre")
         && !(await p.isVisible("#perfilLado .cn-ava")) && !(await p.isVisible("#notice.show")),
        "sin la función en la base: el carnet de siempre, sin «Personalizar» y sin avisos");
      ok(!err.length, "sin errores de la página (sin carnet en la base)" + (err.length ? ": " + err.join(" | ") : ""));
      await ctx.close();
    }
    // ---------------------------------------------------------------- 1) El carnet de Mi perfil y «Personalizar» (tablet grande)
    {
      const { ctx, p, err } = await entra(b, 1280, 800);
      await nivel(p, 2, 186);
      await perfil(p);
      ok(await p.isVisible("#perfilLado .carnet.cn [data-carnet-abrir], #perfilLado .carnet.cn[data-carnet-abrir]") || await p.isVisible("#perfilLado [data-carnet-abrir]"),
        "con el carnet en la base: el carnet se toca para personalizarlo");
      ok(/^R$/.test((await p.textContent("#perfilLado .cn-ava")).trim()) && await p.isVisible("#perfilLado .cn-editar"),
        "lleva su inicial (todavía sin avatar) y «Personalizar»");
      await foto(p, "0-carnet-nuevo.png");
      await personaliza(p);
      ok(await p.isVisible("#perfilBody .cn-vista .carnet.cn-grande") && (await p.locator("#perfilBody [data-cn-sub]").count()) === 4,
        "«Personalizar»: su carnet en grande y las 4 partes (Carnet, Sobre ti, Títulos, Vitrina y fiesta)");
      const cand = await p.evaluate(() => [...document.querySelectorAll("#perfilBody .cn-sec")].map((s) => [s.dataset.cnSec, !!s.querySelector(".cn-candado"), s.querySelector(".cn-candado") ? s.querySelector(".cn-candado").textContent : ""]));
      ok(JSON.stringify(cand.map((x) => [x[0], x[1]])) === JSON.stringify([["color", false], ["avatar", false], ["tema", false], ["fondo", true], ["dorado", true]])
         && /Nivel 3 · Estrella · te faltan 264 XP/.test(cand[3][2]) && /Nivel 5 · Leyenda · te faltan 1814 XP/.test(cand[4][2]),
        "con nivel 2: inicial, avatar y colores abiertos; fondo (nivel 3) y dorado (nivel 5) con candado y la experiencia que falta");
      ok(await p.locator('#perfilBody [data-cn-k="fondo"]:disabled').count() === 7, "lo que tiene candado no se puede tocar");
      await foto(p, "1-personalizar-carnet.png");
      // Elegir: el avatar y los colores se guardan al momento
      await p.click('#perfilBody [data-cn-k="avatar"][data-cn-v="ramen"]'); await p.waitForTimeout(300);
      await p.click('#perfilBody [data-cn-k="tema"][data-cn-v="celeste"]'); await p.waitForTimeout(300);
      const ll = await p.evaluate(() => window.__CN.llamadas);
      ok(JSON.stringify(ll) === JSON.stringify([{ avatar: "ramen" }, { tema: "celeste" }]), "se guarda cada cambio (avatar y colores)");
      ok(await p.isVisible("#perfilLado .carnet.cn-tema-celeste .cn-ava.con-dibujo svg") && await p.isVisible("#perfilBody .cn-vista .carnet.cn-tema-celeste"),
        "el carnet de al lado y el grande cambian enseguida");
      // Sobre ti: la frase, el plato y el cumpleaños
      await personaliza(p, "sobre");
      await p.fill("#cnFrase", "Mira ichiraku.com"); await p.click("#cnFraseOk"); await p.waitForTimeout(400);
      ok(/Sin enlaces ni correos/.test(await p.textContent("#notice")) && await p.inputValue("#cnFrase") === "",
        "si la base no acepta la frase, avisa y vuelve como estaba");
      await foto(p, "x-aviso-frase.png");
      await p.evaluate(() => document.querySelector("#notice [data-nok]").click());
      await p.fill("#cnFrase", "¡Okaerinasai! Prueba el Tonkotsu."); await p.click("#cnFraseOk"); await p.waitForTimeout(400);
      const tonk = await p.evaluate(() => (MENU.dishes.find((d) => d.name === "Tonkotsu") || {}).id);
      await p.selectOption("#cnPlato", String(tonk)); await p.waitForTimeout(400);
      await p.selectOption("#cnDia", "15"); await p.selectOption("#cnMes", "3"); await p.click("#cnCumpleOk"); await p.waitForTimeout(400);
      const ll2 = await p.evaluate(() => window.__CN.llamadas.slice(2));
      ok(JSON.stringify(ll2) === JSON.stringify([{ frase: "Mira ichiraku.com" }, { frase: "¡Okaerinasai! Prueba el Tonkotsu." }, { plato: tonk }, { cumple: { dia: 15, mes: 3 } }]),
        "la frase, el plato de la carta y el cumpleaños (día y mes)");
      ok(/«¡Okaerinasai! Prueba el Tonkotsu\.»/.test(await p.textContent("#perfilLado .cn-sobre")) && /Tonkotsu/.test(await p.textContent("#perfilLado .cn-plato")),
        "en la tablet grande, el carnet lleva su frase y su plato favorito");
      await foto(p, "2-personalizar-sobre.png");
      // Sin «maxlength» (en una Fire el teclado no escribía con ese límite; Edgar, 16/12): el contador avisa en rojo y al guardar
      // se queda con las primeras 40 letras
      ok(!(await p.getAttribute("#cnFrase", "maxlength")) && (await p.getAttribute("#cnFrase", "data-max")) === "40", "la frase no limita el teclado (sin «maxlength»)");
      const larga = "Bienvenidos a Ichiraku, prueben el ramen de hoy";
      await p.fill("#cnFrase", larga); await p.waitForTimeout(150);
      ok(await p.textContent("#cnFraseN") === larga.length + "/40" && await p.evaluate(() => document.getElementById("cnFraseN").classList.contains("pasa")),
        "al pasarse de 40 letras, el contador lo muestra en rojo");
      await p.click("#cnFraseOk"); await p.waitForTimeout(400);
      ok((await p.evaluate(() => window.__CN.llamadas.slice(-1)[0].frase)) === larga.slice(0, 40).trim(), "al guardar, la frase se queda con las primeras 40 letras");
      // Títulos: con nivel 2 todavía no se ponen; con nivel 3, sí
      await personaliza(p, "titulos");
      ok(await p.locator("#perfilBody .cn-tit").count() === 8 && await p.locator("#perfilBody .cn-tit.ganado").count() === 3
         && /212 de 400/.test(await p.textContent("#perfilBody .cn-titulos")) && await p.isVisible("#perfilBody .cn-tit.nuevo em"),
        "sus títulos: los 3 ganados, lo que lleva de los demás y el nuevo marcado");
      ok(await p.locator('#perfilBody .cn-elegir:disabled').count() === 3, "con nivel 2 todavía no se pone un título (se abre en el 3)");
      await nivel(p, 4, 640); await p.evaluate(() => carnetDetalle(true)); await p.waitForTimeout(400);
      await p.click('#perfilBody .cn-elegir[data-cn-v="top_2026-11"]'); await p.waitForTimeout(400);
      ok(/Top maid de noviembre/.test(await p.textContent("#perfilLado .cn-titulo")) && /En tu carnet/.test(await p.textContent("#perfilBody .cn-tit.on")),
        "con nivel 3 o más: pone un título y sale debajo de su nombre");
      await foto(p, "3-personalizar-titulos.png");
      // Vitrina y fiesta (nivel 4)
      await personaliza(p, "vitrina");
      for (const k of ["pin_estrella", "tit_ramen", "tit_top_2026-11"]) { await p.click(`#perfilBody [data-cn-vit="${k}"]`); await p.waitForTimeout(250); }
      await p.click('#perfilBody [data-cn-vit="tit_mesa_llena"]'); await p.waitForTimeout(250);
      ok(/caben 3/.test(await p.textContent("#toast")) && (await p.evaluate(() => (carnetMio() || {}).vitrina.length)) === 3,
        "la vitrina lleva 3: la cuarta pide quitar una");
      ok(await p.locator("#perfilLado .cn-vitrina .cn-ins").count() === 3, "y salen en el carnet");
      await p.click('#perfilBody [data-cn-k="celebracion"][data-cn-v="sakura"]'); await p.waitForTimeout(300);
      await p.click("#cnFiestaVer"); await p.waitForTimeout(700);
      ok(await p.isVisible("#perfilBody .cn-vista .shibu-confeti.cel-sakura"), "«Verla» muestra su celebración");
      await foto(p, "4-personalizar-vitrina.png");
      ok(await sinDesborde(p), "nada se sale de la pantalla");
      ok(await p.evaluate(() => { const g = document.querySelector("#perfilBody .cn-grupo"); return g.scrollHeight <= g.clientHeight + 2; }),
        "«Vitrina y fiesta» entra sin bajar en la tablet grande");
      await personaliza(p, "carnet");
      ok(await p.evaluate(() => { const g = document.querySelector("#perfilBody .cn-grupo"); return g.scrollHeight <= g.clientHeight + 2; }),
        "«Carnet» entra sin bajar en la tablet grande");
      // Leyenda: lo dorado
      await nivel(p, 5, 2100); await p.evaluate(() => carnetDetalle(true)); await p.waitForTimeout(400);
      await p.click('#perfilBody [data-cn-k="fondo"][data-cn-v="estrellas"]'); await p.waitForTimeout(300);
      await p.click('#perfilBody [data-cn-k="dorado"]'); await p.waitForTimeout(400);
      ok(await p.isVisible("#perfilLado .carnet.cn-dorado .cn-ava.dorado") && await p.isVisible("#perfilLado .carnet.cn-dorado .cn-brillo"),
        "nivel 5: avatar y fondo dorados que brillan");
      await p.click('#perfilLado [data-hub="hoy"]'); await p.waitForTimeout(300);
      await foto(p, "5-carnet-leyenda.png");
      // Su celebración al cumplir una misión
      await p.evaluate(() => { document.getElementById("perfilDlg").close();
        window.__MIS.nuevos[1] = [{ id: 77, nivel: 1, slot: 1, texto: "Vende 3 postres", puntos: 2, comodin: 0, origen: "diaria" }]; shibuPoll(false); });
      await p.waitForSelector('#shibuDlg[open][data-modo="fiesta"]', { timeout: 8000 }).catch(async (e) => {
        console.log("abiertos:", await p.evaluate(() => [...document.querySelectorAll("dialog[open]")].map((d) => d.id + ":" + (d.dataset.modo || "")).join(",")),
          await p.evaluate(() => JSON.stringify((SHIBU.est || {}).nuevos)));
        throw e; });
      await p.waitForTimeout(500);
      ok(await p.isVisible("#shibuBody .shibu-confeti.cel-sakura"), "al cumplir una misión sale su celebración (pétalos de sakura)");
      await foto(p, "6-celebracion-sakura.png");
      await p.click("#shibuOk"); await p.waitForTimeout(2500);
      ok(!err.length, "sin errores de la página" + (err.length ? ": " + err.join(" | ") : ""));
      await ctx.close();
    }
    // ---------------------------------------------------------------- 2) Su cumpleaños, el Top maid y los Tops
    {
      const antes = "window.__CUMPLE = true;";
      const { ctx, p, err } = await entra(b, 1280, 800, `(function(){ var o=window.__R.pos_carnets; window.__R.pos_carnets=function(a){ var r=o(a); r.yo.cumple_hoy=true; r.yo.cumple_dia=15; r.yo.cumple_mes=12;
        r.todas.forEach(function(x){ if(x.id===1) x.cumple_hoy=true; }); return r; }; })();`);
      // (la bienvenida ya se cerró al entrar: se vuelve a mostrar para verla)
      await p.evaluate(() => { SHIBU.saludado = false; SHIBU.carnetEsperado = false; shibuBienvenida(); });
      await p.waitForSelector('#shibuDlg[open][data-modo="saludo"]'); await p.waitForTimeout(2200);
      ok(/¡Feliz cumpleaños, Rin! Shibu y el equipo te saludan\./.test(await p.textContent("#shibuTxt")), "en su cumpleaños Shibu la felicita");
      await foto(p, "7-cumple-shibu.png");
      await p.click("#shibuOk"); await p.waitForTimeout(300);
      await perfil(p);
      // (19/12) la pestaña «Maids» ya no existe: quién cumple hoy sale en Mi perfil › Hoy
      ok(/Hoy cumplen Hana y Rin|Hoy cumplen Rin y Hana/.test(await p.textContent("#perfilBody .cn-cumple-hoy")), "Mi perfil › Hoy dice quién cumple hoy");
      await foto(p, "8-perfil-cumple.png");
      ok(await p.isVisible("#perfilLado .cn-torta"), "y su carnet lleva la torta");
      await p.click('#perfilLado [data-hub="top"]'); await p.waitForTimeout(500);
      const sak = await p.evaluate(() => { const f = [...document.querySelectorAll("#perfilBody .tp-fila")].find((x) => /SAKURA/.test(x.textContent)); return f ? { ava: !!f.querySelector(".cn-ava.mini.dorado svg"), tit: (f.querySelector(".tp-titulo") || {}).textContent } : null; });
      ok(sak && sak.ava && sak.tit === "Reina del ramen", "en el Top maid: el avatar y el título de cada una");
      await foto(p, "9-top-maid.png");
      await p.evaluate(() => document.getElementById("perfilDlg").close());
      // (19/12 noche) «Tops» volvió a la fila de arriba (Edgar: «Devuelve el botón de tops para la interfaz»)
      await p.click('#areas [data-area="Tops"]'); await p.waitForTimeout(600);
      ok(await p.locator("#areaBody .winner .cn-ava.con-dibujo").count() === 3 && await p.locator('#areaBody .rank li .cn-ava[style*="#2FB2E8"]').count() === 3,
        "en los Tops: el avatar que eligió cada una (o su inicial con su color)");
      await foto(p, "10-tops.png");
      ok(!err.length, "sin errores de la página (cumpleaños, Top maid y Tops)" + (err.length ? ": " + err.join(" | ") : ""));
      await ctx.close();
    }
    // ---------------------------------------------------------------- 3) La Fire acostada y el teléfono
    for (const [w, h, n] of [[962, 601, "fire"], [390, 844, "telefono"]]) {
      // (como en producción: sin títulos, Edgar 14/12)
      const { ctx, p, err } = await entra(b, w, h, `(function(){ var C=window.__CN; C.nivel=4; C.conTitulos=false; C.pines=['estrella','ramen'];
        C.mio[1]={id:1,nombre:'Rin',corto:'Rin',color:null,avatar:'ramen',tema:'celeste',fondo:'estrellas',
        titulo:null,titulo_txt:null,vitrina:['pin_estrella','pin_ramen'],dorado:false,cumple_hoy:false,frase:'¡Okaerinasai!',plato_id:null,plato:null,celebracion:'sakura',cumple_dia:null,cumple_mes:null}; })();`);
      await nivel(p, 4, 640);
      await perfil(p);
      ok(await p.isVisible("#perfilLado .cn-ava.con-dibujo") && await sinDesborde(p), n + ": el carnet con su avatar, sin salirse de la pantalla");
      await foto(p, "11-" + n + "-perfil.png");
      await personaliza(p);
      ok(await p.isVisible("#perfilBody .cn-panel") && await sinDesborde(p), n + ": «Personalizar» entra en la pantalla");
      ok(await p.locator("#perfilBody [data-cn-sub]").count() === 3 && await p.locator('#perfilBody [data-cn-sub="titulos"]').count() === 0
         && !(await p.isVisible("#perfilLado .cn-titulo")),
        n + ": sin títulos (Edgar, 14/12): «Personalizar» tiene 3 partes y el carnet no lleva título");
      await personaliza(p, "vitrina");
      ok(/Elige cuáles de tus pines/.test(await p.textContent("#perfilBody .cn-grupo")) && await p.locator("#perfilBody [data-cn-vit]").count() === 2,
        n + ": la vitrina, solo con sus pines");
      await personaliza(p, "carnet");
      await foto(p, "12-" + n + "-personalizar.png");
      ok(!err.length, n + ": sin errores de la página" + (err.length ? ": " + err.join(" | ") : ""));
      await ctx.close();
    }
    // ---------------------------------------------------------------- 4) Gestión › Equipo: ver y borrar la frase de una maid
    {
      const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "America/Caracas", locale: "es-VE" });
      const p = await ctx.newPage(); const err = [];
      p.on("pageerror", (e) => err.push(e.message)); p.on("dialog", (d) => d.accept().catch(() => {}));
      await p.addInitScript(() => { window.__borradas = []; window.__RPC = {
        gestion_carnet: (a) => (a.p_emp === 11 ? { frase: "Cada mesa es una partida nueva.", frase_at: "2026-12-14T20:00:00Z" } : null),
        gestion_carnet_borrar_frase: (a) => { window.__borradas.push(a.p_emp); return null; } }; });
      await p.route("**/vendor/supabase-js-*/supabase.js", (r) => r.fulfill({ contentType: "application/javascript",
        body: "window.__MENU=" + menu + ";" + fs.readFileSync(path.join(__dirname, "gestion-falso.js"), "utf8") }));
      await p.route("**/vendor/sentry-*/**", (r) => r.fulfill({ contentType: "application/javascript", body: "" }));
      await p.goto(URL + "/gestion.html"); await p.waitForSelector("#app:not(.hidden)", { timeout: 10000 }); await p.waitForTimeout(800);
      await p.click('#secs [data-sec="equipo"]'); await p.evaluate(() => document.querySelector('#tabs [data-tab="nomina"]').click()); await p.waitForTimeout(600);
      await p.locator("#empList tr", { hasText: "Luis Gómez" }).first().locator("td").nth(1).click(); await p.waitForSelector("#dlg[open]"); await p.waitForTimeout(400);
      ok(!(await p.isVisible("#empCarnet")), "Gestión: quien no tiene frase no muestra nada");
      await p.click("#dlgCancel");
      await p.locator("#empList tr", { hasText: "Ana Pérez" }).first().locator("td").nth(1).click(); await p.waitForSelector("#dlg[open]"); await p.waitForTimeout(400);
      ok(/Cada mesa es una partida nueva/.test(await p.textContent("#empCarnet")), "Gestión: la ficha de la maid muestra la frase de su carnet");
      await foto(p, "13-gestion-frase.png");
      await p.click("#empFraseBorrar"); await p.waitForTimeout(400);
      ok(JSON.stringify(await p.evaluate(() => window.__borradas)) === "[11]" && !(await p.isVisible("#empCarnet")), "y se borra con «Borrar frase»");
      ok(!err.length, "Gestión: sin errores de la página" + (err.length ? ": " + err.join(" | ") : ""));
      await ctx.close();
    }
  } catch (e) { fallos++; console.log("FALLÓ: " + (e && e.stack || e)); }
  await b.close(); srv.close();
  console.log(fallos ? fallos + " FALLARON" : "PASARON todas las pruebas del carnet");
  process.exit(fallos ? 1 : 0);
})();
